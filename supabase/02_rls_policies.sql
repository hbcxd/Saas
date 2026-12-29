-- =============================================================================
-- 02_rls_policies.sql
-- Políticas estrictas de Row Level Security (RLS) multi-tenant y anti-sabotaje
-- =============================================================================

-- -----------------------------------------------------------------------------
-- FUNCIONES AUXILIARES DE IDENTIDAD DE INQUILINO (SECURITY DEFINER)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.auth_business_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT business_id FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.auth_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.auth_worker_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT id FROM public.workers WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

REVOKE ALL ON FUNCTION public.auth_business_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.auth_business_id() TO authenticated;

REVOKE ALL ON FUNCTION public.auth_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.auth_role() TO authenticated;

REVOKE ALL ON FUNCTION public.auth_worker_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.auth_worker_id() TO authenticated;

-- -----------------------------------------------------------------------------
-- ACTIVAR RLS EN TODAS LAS TABLAS
-- -----------------------------------------------------------------------------
ALTER TABLE public.businesses      ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workers         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.services        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clients         ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.master_sessions ENABLE ROW LEVEL SECURITY;

-- Nota: master_accounts y master_sessions NO tienen políticas públicas ni para authenticated.
-- Ningún usuario normal ni negocio puede leerlas o escribirlas directamente;
-- solo son accesibles mediante RPCs SECURITY DEFINER verificadas.

-- -----------------------------------------------------------------------------
-- POLÍTICAS: BUSINESSES
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "businesses_select_own" ON public.businesses;
CREATE POLICY "businesses_select_own"
    ON public.businesses
    FOR SELECT
    TO authenticated
    USING (id = public.auth_business_id());

DROP POLICY IF EXISTS "businesses_update_owner" ON public.businesses;
CREATE POLICY "businesses_update_owner"
    ON public.businesses
    FOR UPDATE
    TO authenticated
    USING (id = public.auth_business_id() AND public.auth_role() = 'owner')
    WITH CHECK (id = public.auth_business_id() AND public.auth_role() = 'owner');

-- -----------------------------------------------------------------------------
-- PROTECCIÓN ANTI-ESCALACIÓN EN BUSINESSES Y PROFILES
-- Impide que un dueño altere su propia membresía o que un usuario cambie su rol/tenant.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.guard_business_billing_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF current_setting('app.master_bypass', true) = 'on' THEN
        RETURN NEW;
    END IF;

    IF auth.uid() IS NOT NULL THEN
        IF NEW.membership_plan IS DISTINCT FROM OLD.membership_plan
           OR NEW.membership_status IS DISTINCT FROM OLD.membership_status
           OR NEW.membership_expires_at IS DISTINCT FROM OLD.membership_expires_at
           OR NEW.is_active IS DISTINCT FROM OLD.is_active
           OR NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
            RAISE EXCEPTION 'Operación no autorizada: los datos de membresía solo pueden ser modificados por el administrador maestro.';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_business_billing ON public.businesses;
CREATE TRIGGER trg_guard_business_billing
    BEFORE UPDATE ON public.businesses
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_business_billing_columns();

CREATE OR REPLACE FUNCTION public.guard_profile_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.business_id IS DISTINCT FROM OLD.business_id THEN
        RAISE EXCEPTION 'Operación no autorizada: no puedes modificar tu rol ni cambiar de negocio.';
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profile_escalation ON public.profiles;
CREATE TRIGGER trg_guard_profile_escalation
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_profile_escalation();

-- -----------------------------------------------------------------------------
-- POLÍTICAS: PROFILES
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_select_self" ON public.profiles;
CREATE POLICY "profiles_select_self"
    ON public.profiles
    FOR SELECT
    TO authenticated
    USING (id = auth.uid());

DROP POLICY IF EXISTS "profiles_update_self" ON public.profiles;
CREATE POLICY "profiles_update_self"
    ON public.profiles
    FOR UPDATE
    TO authenticated
    USING (id = auth.uid())
    WITH CHECK (id = auth.uid());

-- -----------------------------------------------------------------------------
-- POLÍTICAS: WORKERS
-- Dueño: CRUD completo en su negocio.
-- Trabajador: solo lectura de su propio registro.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "workers_select_tenant" ON public.workers;
CREATE POLICY "workers_select_tenant"
    ON public.workers
    FOR SELECT
    TO authenticated
    USING (
        business_id = public.auth_business_id()
        AND (public.auth_role() = 'owner' OR auth_user_id = auth.uid())
    );

DROP POLICY IF EXISTS "workers_insert_owner" ON public.workers;
CREATE POLICY "workers_insert_owner"
    ON public.workers
    FOR INSERT
    TO authenticated
    WITH CHECK (
        business_id = public.auth_business_id()
        AND public.auth_role() = 'owner'
    );

DROP POLICY IF EXISTS "workers_update_owner" ON public.workers;
CREATE POLICY "workers_update_owner"
    ON public.workers
    FOR UPDATE
    TO authenticated
    USING (
        business_id = public.auth_business_id()
        AND public.auth_role() = 'owner'
    )
    WITH CHECK (
        business_id = public.auth_business_id()
        AND public.auth_role() = 'owner'
    );

DROP POLICY IF EXISTS "workers_delete_owner" ON public.workers;
CREATE POLICY "workers_delete_owner"
    ON public.workers
    FOR DELETE
    TO authenticated
    USING (
        business_id = public.auth_business_id()
        AND public.auth_role() = 'owner'
    );

-- -----------------------------------------------------------------------------
-- POLÍTICAS: SERVICES
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "services_select_tenant" ON public.services;
CREATE POLICY "services_select_tenant"
    ON public.services
    FOR SELECT
    TO authenticated
    USING (business_id = public.auth_business_id());

DROP POLICY IF EXISTS "services_manage_owner" ON public.services;
CREATE POLICY "services_manage_owner"
    ON public.services
    FOR ALL
    TO authenticated
    USING (business_id = public.auth_business_id() AND public.auth_role() = 'owner')
    WITH CHECK (business_id = public.auth_business_id() AND public.auth_role() = 'owner');

-- -----------------------------------------------------------------------------
-- POLÍTICAS: CLIENTS (CRM) - Exclusivo del propietario
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "clients_manage_owner" ON public.clients;
CREATE POLICY "clients_manage_owner"
    ON public.clients
    FOR ALL
    TO authenticated
    USING (business_id = public.auth_business_id() AND public.auth_role() = 'owner')
    WITH CHECK (business_id = public.auth_business_id() AND public.auth_role() = 'owner');

-- -----------------------------------------------------------------------------
-- POLÍTICAS: APPOINTMENTS
-- Dueño: CRUD completo en su negocio.
-- Trabajador: SOLO puede ver las citas asignadas a su propio worker_id.
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "appointments_select_role_scoped" ON public.appointments;
CREATE POLICY "appointments_select_role_scoped"
    ON public.appointments
    FOR SELECT
    TO authenticated
    USING (
        business_id = public.auth_business_id()
        AND (
            public.auth_role() = 'owner'
            OR (public.auth_role() = 'worker' AND worker_id = public.auth_worker_id())
        )
    );

DROP POLICY IF EXISTS "appointments_manage_owner" ON public.appointments;
CREATE POLICY "appointments_manage_owner"
    ON public.appointments
    FOR INSERT
    TO authenticated
    WITH CHECK (business_id = public.auth_business_id() AND public.auth_role() = 'owner');

DROP POLICY IF EXISTS "appointments_update_owner" ON public.appointments;
CREATE POLICY "appointments_update_owner"
    ON public.appointments
    FOR UPDATE
    TO authenticated
    USING (business_id = public.auth_business_id() AND public.auth_role() = 'owner')
    WITH CHECK (business_id = public.auth_business_id() AND public.auth_role() = 'owner');

DROP POLICY IF EXISTS "appointments_delete_owner" ON public.appointments;
CREATE POLICY "appointments_delete_owner"
    ON public.appointments
    FOR DELETE
    TO authenticated
    USING (business_id = public.auth_business_id() AND public.auth_role() = 'owner');

-- -----------------------------------------------------------------------------
-- POLÍTICAS: TRANSACTIONS (FINANZAS) - Exclusivo del propietario
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "transactions_manage_owner" ON public.transactions;
CREATE POLICY "transactions_manage_owner"
    ON public.transactions
    FOR ALL
    TO authenticated
    USING (business_id = public.auth_business_id() AND public.auth_role() = 'owner')
    WITH CHECK (business_id = public.auth_business_id() AND public.auth_role() = 'owner');

-- -----------------------------------------------------------------------------
-- POLÍTICAS: INVENTORY - Exclusivo del propietario
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "inventory_manage_owner" ON public.inventory;
CREATE POLICY "inventory_manage_owner"
    ON public.inventory
    FOR ALL
    TO authenticated
    USING (business_id = public.auth_business_id() AND public.auth_role() = 'owner')
    WITH CHECK (business_id = public.auth_business_id() AND public.auth_role() = 'owner');
