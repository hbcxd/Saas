-- =============================================================================
-- 03_functions_and_rpcs.sql
-- Triggers de aprovisionamiento multi-tenant, RPCs de reservas públicas,
-- automatización financiera y RPCs exclusivos del Superusuario Master.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. GENERADOR SEGURO DE SLUG ÚNICO
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.generate_unique_business_slug(p_name TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    base_slug TEXT;
    candidate TEXT;
    counter INTEGER := 0;
BEGIN
    base_slug := lower(regexp_replace(
        translate(trim(p_name), 'áéíóúÁÉÍÓÚñÑüÜ', 'aeiouAEIOUnNuU'),
        '[^a-zA-Z0-9]+', '-', 'g'
    ));
    base_slug := trim(both '-' from base_slug);
    IF char_length(base_slug) < 2 THEN
        base_slug := 'negocio';
    END IF;
    base_slug := left(base_slug, 60);

    candidate := base_slug;
    WHILE EXISTS (SELECT 1 FROM public.businesses WHERE slug = candidate) LOOP
        counter := counter + 1;
        candidate := base_slug || '-' || substr(md5(gen_random_uuid()::text), 1, 4);
        EXIT WHEN counter > 20;
    END LOOP;

    RETURN candidate;
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. TRIGGER DE APROVISIONAMIENTO AUTOMÁTICO AL REGISTRARSE EN AUTH.USERS
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_signup_type TEXT;
    v_business_name TEXT;
    v_owner_name TEXT;
    v_phone TEXT;
    v_slug TEXT;
    v_new_business_id UUID;
    v_invite_code UUID;
    v_worker RECORD;
BEGIN
    v_signup_type := COALESCE(NEW.raw_user_meta_data->>'signup_type', '');

    -- CASO A: Registro de nuevo negocio (Propietario)
    IF v_signup_type = 'business_owner' THEN
        v_business_name := NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'business_name', '')), '');
        IF v_business_name IS NULL THEN
            v_business_name := split_part(COALESCE(NEW.email, 'Mi Negocio'), '@', 1);
        END IF;

        v_owner_name := NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'full_name', '')), '');
        IF v_owner_name IS NULL THEN
            v_owner_name := v_business_name;
        END IF;

        v_phone := trim(COALESCE(NEW.raw_user_meta_data->>'phone', ''));
        v_slug := NULLIF(trim(lower(COALESCE(NEW.raw_user_meta_data->>'slug', ''))), '');
        IF v_slug IS NULL OR v_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' OR EXISTS (SELECT 1 FROM public.businesses WHERE slug = v_slug) THEN
            v_slug := public.generate_unique_business_slug(v_business_name);
        END IF;

        INSERT INTO public.businesses (
            owner_id, name, slug, owner_email, owner_phone
        ) VALUES (
            NEW.id, left(v_business_name, 120), v_slug, COALESCE(NEW.email, ''), left(v_phone, 30)
        )
        RETURNING id INTO v_new_business_id;

        INSERT INTO public.profiles (
            id, business_id, role, full_name, email, phone
        ) VALUES (
            NEW.id, v_new_business_id, 'owner', left(v_owner_name, 120), COALESCE(NEW.email, ''), left(v_phone, 30)
        );

        -- Servicios iniciales de ejemplo para que el portal público quede funcional de inmediato
        INSERT INTO public.services (business_id, name, description, category, duration_minutes, price)
        VALUES
            (v_new_business_id, 'Servicio Estándar', 'Atención personalizada profesional.', 'General', 45, 25.00),
            (v_new_business_id, 'Sesión Premium', 'Experiencia completa con asesoría y cuidado especial.', 'Premium', 60, 45.00);

        RETURN NEW;
    END IF;

    -- CASO B: Alta segura de trabajador con invite_code válido emitido por un Dueño
    IF v_signup_type = 'worker' THEN
        BEGIN
            v_invite_code := (NEW.raw_user_meta_data->>'invite_code')::uuid;
        EXCEPTION WHEN OTHERS THEN
            RAISE EXCEPTION 'Código de invitación de trabajador inválido.';
        END;

        SELECT * INTO v_worker
        FROM public.workers
        WHERE invite_code = v_invite_code
          AND lower(email) = lower(COALESCE(NEW.email, ''))
          AND auth_user_id IS NULL
        LIMIT 1
        FOR UPDATE;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'Invitación de trabajador inválida o ya utilizada.';
        END IF;

        UPDATE public.workers
        SET auth_user_id = NEW.id
        WHERE id = v_worker.id;

        INSERT INTO public.profiles (
            id, business_id, role, full_name, email, phone
        ) VALUES (
            NEW.id, v_worker.business_id, 'worker', v_worker.display_name, lower(COALESCE(NEW.email, '')), v_worker.phone
        );

        RETURN NEW;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_saas ON auth.users;
CREATE TRIGGER on_auth_user_created_saas
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_auth_user();

-- -----------------------------------------------------------------------------
-- 3. PORTAL PÚBLICO DE RESERVAS (/book/[slug]) - SIN EXPONER DATOS SENSIBLES
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_public_booking_context(p_slug TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_biz RECORD;
    v_services JSONB;
    v_workers JSONB;
    v_busy JSONB;
BEGIN
    SELECT id, name, slug, tagline, address, owner_phone, currency, timezone,
           branding, schedule, membership_status, is_active
    INTO v_biz
    FROM public.businesses
    WHERE slug = lower(trim(p_slug))
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('found', false, 'reason', 'not_found');
    END IF;

    IF NOT v_biz.is_active OR v_biz.membership_status = 'suspended' THEN
        RETURN jsonb_build_object(
            'found', true,
            'available', false,
            'reason', 'suspended',
            'business', jsonb_build_object('name', v_biz.name, 'slug', v_biz.slug, 'branding', v_biz.branding)
        );
    END IF;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'id', s.id,
            'name', s.name,
            'description', s.description,
            'category', s.category,
            'duration_minutes', s.duration_minutes,
            'price', s.price,
            'image_url', s.image_url
        ) ORDER BY s.category, s.name
    ), '[]'::jsonb)
    INTO v_services
    FROM public.services s
    WHERE s.business_id = v_biz.id AND s.is_active = true;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'id', w.id,
            'display_name', w.display_name,
            'specialty', w.specialty,
            'bio', w.bio,
            'avatar_url', w.avatar_url
        ) ORDER BY w.display_name
    ), '[]'::jsonb)
    INTO v_workers
    FROM public.workers w
    WHERE w.business_id = v_biz.id AND w.is_active = true;

    -- Solo devolvemos rangos ocupados (sin datos personales de ningún cliente)
    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'worker_id', a.worker_id,
            'appointment_date', a.appointment_date,
            'start_time', to_char(a.start_time, 'HH24:MI'),
            'end_time', to_char(a.end_time, 'HH24:MI')
        )
    ), '[]'::jsonb)
    INTO v_busy
    FROM public.appointments a
    WHERE a.business_id = v_biz.id
      AND a.status IN ('pending', 'confirmed')
      AND a.appointment_date >= CURRENT_DATE
      AND a.appointment_date <= (CURRENT_DATE + interval '60 days')::date;

    RETURN jsonb_build_object(
        'found', true,
        'available', true,
        'business', jsonb_build_object(
            'id', v_biz.id,
            'name', v_biz.name,
            'slug', v_biz.slug,
            'tagline', v_biz.tagline,
            'address', v_biz.address,
            'phone', v_biz.owner_phone,
            'currency', v_biz.currency,
            'timezone', v_biz.timezone,
            'branding', v_biz.branding,
            'schedule', v_biz.schedule
        ),
        'services', v_services,
        'workers', v_workers,
        'busy_slots', v_busy
    );
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_booking_context(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_booking_context(TEXT) TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 4. CREACIÓN SEGURA DE CITA PÚBLICA (CON VALIDACIÓN ANTI-SOLAPAMIENTO Y CRM)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_public_booking(
    p_slug TEXT,
    p_service_id UUID,
    p_worker_id UUID,
    p_date DATE,
    p_start_time TIME,
    p_client_name TEXT,
    p_client_email TEXT,
    p_client_phone TEXT,
    p_notes TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_biz RECORD;
    v_service RECORD;
    v_worker RECORD;
    v_day_key TEXT;
    v_day_cfg JSONB;
    v_open_time TIME;
    v_close_time TIME;
    v_end_time TIME;
    v_client_id UUID;
    v_app_id UUID;
    v_booking_code TEXT;
    v_clean_name TEXT;
    v_clean_email TEXT;
    v_clean_phone TEXT;
    v_comm_rate NUMERIC(5,2) := 0;
    v_comm_amt NUMERIC(12,2) := 0;
BEGIN
    v_clean_name := trim(COALESCE(p_client_name, ''));
    v_clean_email := lower(trim(COALESCE(p_client_email, '')));
    v_clean_phone := trim(COALESCE(p_client_phone, ''));

    IF char_length(v_clean_name) < 2 THEN
        RAISE EXCEPTION 'Ingresa un nombre válido.';
    END IF;
    IF v_clean_email = '' OR position('@' in v_clean_email) = 0 THEN
        RAISE EXCEPTION 'Ingresa un correo electrónico válido.';
    END IF;
    IF char_length(v_clean_phone) < 6 THEN
        RAISE EXCEPTION 'Ingresa un número de teléfono válido.';
    END IF;
    IF p_date < CURRENT_DATE THEN
        RAISE EXCEPTION 'No puedes agendar citas en fechas pasadas.';
    END IF;

    SELECT * INTO v_biz
    FROM public.businesses
    WHERE slug = lower(trim(p_slug))
    LIMIT 1;

    IF NOT FOUND OR NOT v_biz.is_active OR v_biz.membership_status = 'suspended' THEN
        RAISE EXCEPTION 'Este negocio no está disponible para reservas en este momento.';
    END IF;

    SELECT * INTO v_service
    FROM public.services
    WHERE id = p_service_id AND business_id = v_biz.id AND is_active = true
    LIMIT 1;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'El servicio seleccionado no existe o está inactivo.';
    END IF;

    -- Validar horario laboral del día (0=Dom .. 6=Sab)
    v_day_key := EXTRACT(DOW FROM p_date)::int::text;
    v_day_cfg := v_biz.schedule->v_day_key;
    IF v_day_cfg IS NULL OR COALESCE((v_day_cfg->>'active')::boolean, false) = false THEN
        RAISE EXCEPTION 'El negocio permanece cerrado el día seleccionado.';
    END IF;

    v_open_time := (v_day_cfg->>'open')::time;
    v_close_time := (v_day_cfg->>'close')::time;
    v_end_time := p_start_time + (v_service.duration_minutes || ' minutes')::interval;

    IF p_start_time < v_open_time OR v_end_time > v_close_time THEN
        RAISE EXCEPTION 'El horario seleccionado está fuera de la jornada laboral.';
    END IF;

    -- Selección o validación de trabajador con bloqueo anti-doble-reserva
    IF p_worker_id IS NOT NULL THEN
        SELECT * INTO v_worker
        FROM public.workers
        WHERE id = p_worker_id AND business_id = v_biz.id AND is_active = true
        LIMIT 1;

        IF NOT FOUND THEN
            RAISE EXCEPTION 'El especialista seleccionado no está disponible.';
        END IF;

        IF EXISTS (
            SELECT 1 FROM public.appointments a
            WHERE a.business_id = v_biz.id
              AND a.worker_id = v_worker.id
              AND a.appointment_date = p_date
              AND a.status IN ('pending', 'confirmed')
              AND (p_start_time < a.end_time AND v_end_time > a.start_time)
        ) THEN
            RAISE EXCEPTION 'Lo sentimos, ese horario acaba de ser reservado. Elige otra hora.';
        END IF;
    ELSE
        -- Asignación automática del primer especialista libre si existen especialistas
        SELECT w.* INTO v_worker
        FROM public.workers w
        WHERE w.business_id = v_biz.id
          AND w.is_active = true
          AND NOT EXISTS (
              SELECT 1 FROM public.appointments a
              WHERE a.business_id = v_biz.id
                AND a.worker_id = w.id
                AND a.appointment_date = p_date
                AND a.status IN ('pending', 'confirmed')
                AND (p_start_time < a.end_time AND v_end_time > a.start_time)
          )
        ORDER BY w.created_at
        LIMIT 1;

        -- Si hay trabajadores registrados pero todos ocupados en ese bloque:
        IF NOT FOUND AND EXISTS (SELECT 1 FROM public.workers WHERE business_id = v_biz.id AND is_active = true) THEN
            RAISE EXCEPTION 'Todos los especialistas están ocupados en ese horario. Selecciona otro bloque.';
        END IF;
    END IF;

    IF v_worker.id IS NOT NULL THEN
        v_comm_rate := v_worker.commission_rate;
        v_comm_amt := round((v_service.price * v_comm_rate) / 100.0, 2);
    END IF;

    -- Upsert automático en CRM de Clientes del negocio
    SELECT id INTO v_client_id
    FROM public.clients
    WHERE business_id = v_biz.id AND lower(email) = v_clean_email
    LIMIT 1;

    IF v_client_id IS NULL THEN
        INSERT INTO public.clients (business_id, full_name, email, phone, preferred_service_id)
        VALUES (v_biz.id, left(v_clean_name, 120), v_clean_email, left(v_clean_phone, 30), v_service.id)
        RETURNING id INTO v_client_id;
    ELSE
        UPDATE public.clients
        SET full_name = left(v_clean_name, 120),
            phone = left(v_clean_phone, 30)
        WHERE id = v_client_id;
    END IF;

    INSERT INTO public.appointments (
        business_id, client_id, service_id, worker_id,
        client_name, client_email, client_phone,
        service_name, service_price, duration_minutes,
        appointment_date, start_time, end_time,
        status, commission_rate_snapshot, commission_amount, notes
    ) VALUES (
        v_biz.id, v_client_id, v_service.id, v_worker.id,
        left(v_clean_name, 120), v_clean_email, left(v_clean_phone, 30),
        v_service.name, v_service.price, v_service.duration_minutes,
        p_date, p_start_time, v_end_time,
        'pending', v_comm_rate, v_comm_amt, left(trim(COALESCE(p_notes, '')), 500)
    )
    RETURNING id, booking_code INTO v_app_id, v_booking_code;

    RETURN jsonb_build_object(
        'appointment_id', v_app_id,
        'booking_code', v_booking_code,
        'business_name', v_biz.name,
        'service_name', v_service.name,
        'service_price', v_service.price,
        'currency', v_biz.currency,
        'worker_name', COALESCE(v_worker.display_name, 'Equipo del negocio'),
        'appointment_date', p_date,
        'start_time', to_char(p_start_time, 'HH24:MI'),
        'end_time', to_char(v_end_time, 'HH24:MI')
    );
END;
$$;

REVOKE ALL ON FUNCTION public.create_public_booking(TEXT, UUID, UUID, DATE, TIME, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_public_booking(TEXT, UUID, UUID, DATE, TIME, TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;

-- -----------------------------------------------------------------------------
-- 5. CAMBIO DE ESTADO DE CITA + REGISTRO AUTOMÁTICO DE INGRESOS Y CRM
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_appointment_status(
    p_appointment_id UUID,
    p_new_status TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_app RECORD;
    v_biz_id UUID;
    v_role TEXT;
BEGIN
    v_biz_id := public.auth_business_id();
    v_role := public.auth_role();

    IF v_role <> 'owner' THEN
        RAISE EXCEPTION 'Solo el propietario del negocio puede actualizar el estado de las citas.';
    END IF;

    IF p_new_status NOT IN ('pending', 'confirmed', 'completed', 'cancelled') THEN
        RAISE EXCEPTION 'Estado de cita inválido.';
    END IF;

    SELECT * INTO v_app
    FROM public.appointments
    WHERE id = p_appointment_id AND business_id = v_biz_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Cita no encontrada.';
    END IF;

    UPDATE public.appointments
    SET status = p_new_status
    WHERE id = v_app.id;

    -- Al completar la cita, se registra ingreso automático (idempotente) y se actualiza CRM
    IF p_new_status = 'completed' AND v_app.status <> 'completed' THEN
        INSERT INTO public.transactions (
            business_id, appointment_id, worker_id, type, category,
            description, amount, payment_method, transaction_date
        ) VALUES (
            v_app.business_id, v_app.id, v_app.worker_id, 'income', 'Servicios',
            'Cita #' || v_app.booking_code || ' - ' || v_app.service_name || ' (' || v_app.client_name || ')',
            v_app.service_price, 'Cita Completada', v_app.appointment_date
        )
        ON CONFLICT (appointment_id) DO NOTHING;

        IF v_app.client_id IS NOT NULL THEN
            UPDATE public.clients
            SET total_visits = total_visits + 1,
                total_spent = total_spent + v_app.service_price,
                last_visit_at = now(),
                preferred_service_id = COALESCE(v_app.service_id, preferred_service_id)
            WHERE id = v_app.client_id AND business_id = v_app.business_id;
        END IF;
    END IF;

    RETURN jsonb_build_object('ok', true, 'id', v_app.id, 'status', p_new_status);
END;
$$;

REVOKE ALL ON FUNCTION public.set_appointment_status(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_appointment_status(UUID, TEXT) TO authenticated;

-- -----------------------------------------------------------------------------
-- 6. PORTAL DEL TRABAJADOR (SOLO SUS CITAS + BRANDING DEL NEGOCIO)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_worker_portal_context()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_worker RECORD;
    v_biz RECORD;
    v_apps JSONB;
BEGIN
    SELECT * INTO v_worker
    FROM public.workers
    WHERE auth_user_id = auth.uid()
    LIMIT 1;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No tienes un perfil de trabajador vinculado.';
    END IF;

    SELECT id, name, slug, tagline, currency, timezone, branding, schedule
    INTO v_biz
    FROM public.businesses
    WHERE id = v_worker.business_id;

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'id', a.id,
            'booking_code', a.booking_code,
            'client_name', a.client_name,
            'client_phone', a.client_phone,
            'service_name', a.service_name,
            'service_price', a.service_price,
            'duration_minutes', a.duration_minutes,
            'appointment_date', a.appointment_date,
            'start_time', to_char(a.start_time, 'HH24:MI'),
            'end_time', to_char(a.end_time, 'HH24:MI'),
            'status', a.status,
            'commission_amount', a.commission_amount,
            'notes', a.notes
        ) ORDER BY a.appointment_date ASC, a.start_time ASC
    ), '[]'::jsonb)
    INTO v_apps
    FROM public.appointments a
    WHERE a.business_id = v_worker.business_id
      AND a.worker_id = v_worker.id;

    RETURN jsonb_build_object(
        'business', to_jsonb(v_biz),
        'worker', jsonb_build_object(
            'id', v_worker.id,
            'display_name', v_worker.display_name,
            'specialty', v_worker.specialty,
            'avatar_url', v_worker.avatar_url,
            'commission_rate', v_worker.commission_rate
        ),
        'appointments', v_apps
    );
END;
$$;

REVOKE ALL ON FUNCTION public.get_worker_portal_context() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_worker_portal_context() TO authenticated;

-- -----------------------------------------------------------------------------
-- 7. SISTEMA EXCLUSIVO DE SUPERUSUARIO MASTER (Vicsebar99)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public._assert_master_session(p_token TEXT)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_master_id UUID;
BEGIN
    IF p_token IS NULL OR char_length(trim(p_token)) < 16 THEN
        RAISE EXCEPTION 'Sesión de superusuario inválida o ausente.';
    END IF;

    DELETE FROM public.master_sessions WHERE expires_at <= now();

    SELECT master_id INTO v_master_id
    FROM public.master_sessions
    WHERE token = p_token AND expires_at > now()
    LIMIT 1;

    IF v_master_id IS NULL THEN
        RAISE EXCEPTION 'Sesión Master expirada o no autorizada.';
    END IF;

    RETURN v_master_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.master_login(p_username TEXT, p_password TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_acc RECORD;
    v_token TEXT;
    v_expires TIMESTAMPTZ;
BEGIN
    SELECT * INTO v_acc
    FROM public.master_accounts
    WHERE username = trim(COALESCE(p_username, ''))
    LIMIT 1;

    IF NOT FOUND OR v_acc.password_hash <> crypt(COALESCE(p_password, ''), v_acc.password_hash) THEN
        RAISE EXCEPTION 'Credenciales de acceso Master incorrectas.';
    END IF;

    DELETE FROM public.master_sessions WHERE expires_at <= now();

    v_token := encode(gen_random_bytes(32), 'hex');
    v_expires := now() + interval '12 hours';

    INSERT INTO public.master_sessions (token, master_id, expires_at)
    VALUES (v_token, v_acc.id, v_expires);

    RETURN jsonb_build_object(
        'token', v_token,
        'username', v_acc.username,
        'expires_at', v_expires
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.master_verify_session(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_master_id UUID;
    v_username TEXT;
    v_expires TIMESTAMPTZ;
BEGIN
    v_master_id := public._assert_master_session(p_token);

    SELECT m.username, s.expires_at
    INTO v_username, v_expires
    FROM public.master_accounts m
    JOIN public.master_sessions s ON s.master_id = m.id
    WHERE m.id = v_master_id AND s.token = p_token
    LIMIT 1;

    RETURN jsonb_build_object(
        'valid', true,
        'username', v_username,
        'expires_at', v_expires
    );
END;
$$;

CREATE OR REPLACE FUNCTION public.master_logout(p_token TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    DELETE FROM public.master_sessions WHERE token = p_token;
END;
$$;

CREATE OR REPLACE FUNCTION public.master_list_businesses(p_token TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_rows JSONB;
BEGIN
    PERFORM public._assert_master_session(p_token);

    SELECT COALESCE(jsonb_agg(
        jsonb_build_object(
            'id', b.id,
            'name', b.name,
            'slug', b.slug,
            'owner_email', b.owner_email,
            'owner_phone', b.owner_phone,
            'currency', b.currency,
            'membership_plan', b.membership_plan,
            'membership_status', b.membership_status,
            'membership_expires_at', b.membership_expires_at,
            'is_active', b.is_active,
            'created_at', b.created_at,
            'workers_count', (SELECT count(*) FROM public.workers w WHERE w.business_id = b.id),
            'services_count', (SELECT count(*) FROM public.services sv WHERE sv.business_id = b.id),
            'appointments_count', (SELECT count(*) FROM public.appointments ap WHERE ap.business_id = b.id)
        ) ORDER BY b.created_at DESC
    ), '[]'::jsonb)
    INTO v_rows
    FROM public.businesses b;

    RETURN v_rows;
END;
$$;

CREATE OR REPLACE FUNCTION public.master_update_business_membership(
    p_token TEXT,
    p_business_id UUID,
    p_plan TEXT,
    p_status TEXT,
    p_is_active BOOLEAN,
    p_expires_at TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    PERFORM public._assert_master_session(p_token);

    IF p_plan NOT IN ('starter', 'pro', 'enterprise') THEN
        RAISE EXCEPTION 'Plan inválido.';
    END IF;
    IF p_status NOT IN ('trial', 'active', 'past_due', 'suspended') THEN
        RAISE EXCEPTION 'Estado de membresía inválido.';
    END IF;

    PERFORM set_config('app.master_bypass', 'on', true);

    UPDATE public.businesses
    SET membership_plan = p_plan,
        membership_status = p_status,
        is_active = p_is_active,
        membership_expires_at = COALESCE(p_expires_at, membership_expires_at)
    WHERE id = p_business_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Negocio no encontrado.';
    END IF;

    RETURN jsonb_build_object('ok', true, 'business_id', p_business_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.master_update_credentials(
    p_token TEXT,
    p_current_password TEXT,
    p_new_username TEXT,
    p_new_password TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_master_id UUID;
    v_acc RECORD;
    v_clean_user TEXT;
BEGIN
    v_master_id := public._assert_master_session(p_token);

    SELECT * INTO v_acc
    FROM public.master_accounts
    WHERE id = v_master_id
    FOR UPDATE;

    IF v_acc.password_hash <> crypt(COALESCE(p_current_password, ''), v_acc.password_hash) THEN
        RAISE EXCEPTION 'La contraseña actual del Master es incorrecta.';
    END IF;

    v_clean_user := trim(COALESCE(p_new_username, ''));
    IF char_length(v_clean_user) < 3 THEN
        RAISE EXCEPTION 'El nuevo usuario debe tener al menos 3 caracteres.';
    END IF;

    IF p_new_password IS NOT NULL AND char_length(p_new_password) > 0 THEN
        IF char_length(p_new_password) < 8 THEN
            RAISE EXCEPTION 'La nueva contraseña debe tener al menos 8 caracteres.';
        END IF;

        UPDATE public.master_accounts
        SET username = v_clean_user,
            password_hash = crypt(p_new_password, gen_salt('bf', 12))
        WHERE id = v_master_id;
    ELSE
        UPDATE public.master_accounts
        SET username = v_clean_user
        WHERE id = v_master_id;
    END IF;

    RETURN jsonb_build_object('ok', true, 'username', v_clean_user);
END;
$$;

REVOKE ALL ON FUNCTION public._assert_master_session(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.master_login(TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.master_verify_session(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.master_logout(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.master_list_businesses(TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.master_update_business_membership(TEXT, UUID, TEXT, TEXT, BOOLEAN, TIMESTAMPTZ) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.master_update_credentials(TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.master_login(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.master_verify_session(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.master_logout(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.master_list_businesses(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.master_update_business_membership(TEXT, UUID, TEXT, TEXT, BOOLEAN, TIMESTAMPTZ) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.master_update_credentials(TEXT, TEXT, TEXT, TEXT) TO anon, authenticated;
