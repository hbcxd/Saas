-- =============================================================================
-- 01_schema.sql
-- Esquema relacional multi-tenant para Plataforma SaaS de Reservas y Gestión
-- Compatible con PostgreSQL 15+ / Supabase
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- 1. NEGOCIOS (TENANTS)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.businesses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 120),
    slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' AND char_length(slug) BETWEEN 2 AND 80),
    tagline TEXT NOT NULL DEFAULT 'Reserva tu experiencia en segundos',
    owner_email TEXT NOT NULL,
    owner_phone TEXT NOT NULL DEFAULT '',
    address TEXT NOT NULL DEFAULT '',
    currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency IN ('USD', 'EUR', 'VES', 'COP', 'MXN', 'ARS', 'CLP', 'PEN')),
    timezone TEXT NOT NULL DEFAULT 'America/Caracas',
    branding JSONB NOT NULL DEFAULT '{
        "primaryColor": "#4f46e5",
        "secondaryColor": "#0f172a",
        "logoUrl": "",
        "bannerUrl": ""
    }'::jsonb,
    schedule JSONB NOT NULL DEFAULT '{
        "0": {"active": false, "open": "09:00", "close": "17:00"},
        "1": {"active": true,  "open": "09:00", "close": "19:00"},
        "2": {"active": true,  "open": "09:00", "close": "19:00"},
        "3": {"active": true,  "open": "09:00", "close": "19:00"},
        "4": {"active": true,  "open": "09:00", "close": "19:00"},
        "5": {"active": true,  "open": "09:00", "close": "20:00"},
        "6": {"active": true,  "open": "09:00", "close": "16:00"}
    }'::jsonb,
    membership_plan TEXT NOT NULL DEFAULT 'pro' CHECK (membership_plan IN ('starter', 'pro', 'enterprise')),
    membership_status TEXT NOT NULL DEFAULT 'trial' CHECK (membership_status IN ('trial', 'active', 'past_due', 'suspended')),
    membership_expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '14 days'),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_businesses_slug ON public.businesses (slug);
CREATE INDEX IF NOT EXISTS idx_businesses_owner_id ON public.businesses (owner_id);
CREATE INDEX IF NOT EXISTS idx_businesses_membership_status ON public.businesses (membership_status);

-- -----------------------------------------------------------------------------
-- 2. PERFILES DE USUARIO (OWNER / WORKER)
-- Nota: El rol 'master' NO reside en esta tabla por seguridad estricta.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('owner', 'worker')),
    full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) BETWEEN 2 AND 120),
    email TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profiles_business_id ON public.profiles (business_id);

-- -----------------------------------------------------------------------------
-- 3. PERSONAL / TRABAJADORES
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
    invite_code UUID NOT NULL DEFAULT gen_random_uuid(),
    display_name TEXT NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 2 AND 120),
    email TEXT NOT NULL,
    phone TEXT NOT NULL DEFAULT '',
    specialty TEXT NOT NULL DEFAULT 'Especialista',
    bio TEXT NOT NULL DEFAULT '',
    avatar_url TEXT NOT NULL DEFAULT '',
    commission_rate NUMERIC(5,2) NOT NULL DEFAULT 40.00 CHECK (commission_rate >= 0 AND commission_rate <= 100),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (business_id, email)
);

CREATE INDEX IF NOT EXISTS idx_workers_business_id ON public.workers (business_id);
CREATE INDEX IF NOT EXISTS idx_workers_auth_user_id ON public.workers (auth_user_id);

-- -----------------------------------------------------------------------------
-- 4. SERVICIOS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.services (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 120),
    description TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'General',
    duration_minutes INTEGER NOT NULL DEFAULT 30 CHECK (duration_minutes BETWEEN 5 AND 480),
    price NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (price >= 0),
    image_url TEXT NOT NULL DEFAULT '',
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_services_business_id ON public.services (business_id);

-- -----------------------------------------------------------------------------
-- 5. CLIENTES (CRM POR NEGOCIO)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.clients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    full_name TEXT NOT NULL CHECK (char_length(trim(full_name)) BETWEEN 2 AND 120),
    email TEXT NOT NULL DEFAULT '',
    phone TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    preferred_service_id UUID REFERENCES public.services(id) ON DELETE SET NULL,
    total_visits INTEGER NOT NULL DEFAULT 0 CHECK (total_visits >= 0),
    total_spent NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (total_spent >= 0),
    last_visit_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_clients_business_id ON public.clients (business_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_clients_business_email
    ON public.clients (business_id, lower(email))
    WHERE email <> '';

-- -----------------------------------------------------------------------------
-- 6. CITAS / RESERVAS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.appointments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    client_id UUID REFERENCES public.clients(id) ON DELETE SET NULL,
    service_id UUID REFERENCES public.services(id) ON DELETE SET NULL,
    worker_id UUID REFERENCES public.workers(id) ON DELETE SET NULL,
    booking_code TEXT NOT NULL DEFAULT upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
    client_name TEXT NOT NULL CHECK (char_length(trim(client_name)) BETWEEN 2 AND 120),
    client_email TEXT NOT NULL DEFAULT '',
    client_phone TEXT NOT NULL DEFAULT '',
    service_name TEXT NOT NULL,
    service_price NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (service_price >= 0),
    duration_minutes INTEGER NOT NULL DEFAULT 30 CHECK (duration_minutes BETWEEN 5 AND 480),
    appointment_date DATE NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'confirmed', 'completed', 'cancelled')),
    commission_rate_snapshot NUMERIC(5,2) NOT NULL DEFAULT 0.00 CHECK (commission_rate_snapshot >= 0 AND commission_rate_snapshot <= 100),
    commission_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (commission_amount >= 0),
    notes TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_appointments_business_date ON public.appointments (business_id, appointment_date);
CREATE INDEX IF NOT EXISTS idx_appointments_worker_date ON public.appointments (worker_id, appointment_date);
CREATE INDEX IF NOT EXISTS idx_appointments_client_id ON public.appointments (client_id);

-- -----------------------------------------------------------------------------
-- 7. TRANSACCIONES FINANCIERAS (ENTRADAS Y SALIDAS)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    appointment_id UUID UNIQUE REFERENCES public.appointments(id) ON DELETE SET NULL,
    worker_id UUID REFERENCES public.workers(id) ON DELETE SET NULL,
    type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
    category TEXT NOT NULL DEFAULT 'Servicios',
    description TEXT NOT NULL CHECK (char_length(trim(description)) BETWEEN 2 AND 250),
    amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
    payment_method TEXT NOT NULL DEFAULT 'Efectivo',
    transaction_date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_transactions_business_date ON public.transactions (business_id, transaction_date DESC);

-- -----------------------------------------------------------------------------
-- 8. INVENTARIO Y SUMINISTROS
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inventory (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 2 AND 120),
    sku TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'Insumos',
    stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
    min_stock_alert INTEGER NOT NULL DEFAULT 5 CHECK (min_stock_alert >= 0),
    unit_cost NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (unit_cost >= 0),
    sale_price NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (sale_price >= 0),
    unit_label TEXT NOT NULL DEFAULT 'unid.',
    last_restocked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inventory_business_id ON public.inventory (business_id);

-- -----------------------------------------------------------------------------
-- 9. TABLAS EXCLUSIVAS DE SUPERUSUARIO MASTER (AISLADAS POR COMPLETO)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.master_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username TEXT NOT NULL UNIQUE CHECK (char_length(trim(username)) BETWEEN 3 AND 60),
    password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.master_sessions (
    token TEXT PRIMARY KEY,
    master_id UUID NOT NULL REFERENCES public.master_accounts(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_master_sessions_expires ON public.master_sessions (expires_at);

-- Semilla inicial del único Superusuario Master (Vicsebar99 / Ve-20092024)
-- La contraseña se almacena exclusivamente con hash bcrypt (cost 12).
INSERT INTO public.master_accounts (username, password_hash)
VALUES ('Vicsebar99', crypt('Ve-20092024', gen_salt('bf', 12)))
ON CONFLICT (username) DO NOTHING;

-- -----------------------------------------------------------------------------
-- TRIGGER GLOBAL DE UPDATED_AT
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'businesses', 'profiles', 'workers', 'services',
        'clients', 'appointments', 'transactions', 'inventory', 'master_accounts'
    ]
    LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_updated_at_%I ON public.%I;', tbl, tbl);
        EXECUTE format('CREATE TRIGGER trg_updated_at_%I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();', tbl, tbl);
    END LOOP;
END $$;
