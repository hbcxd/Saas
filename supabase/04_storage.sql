-- =============================================================================
-- 04_storage.sql
-- Configuración de Buckets de Supabase Storage y políticas RLS por tenant
-- =============================================================================

-- 1. Creación de buckets públicos de lectura (imágenes servidas en /book/[slug])
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
    ('business-assets', 'business-assets', true, 3145728, ARRAY['image/jpeg', 'image/png', 'image/webp']),
    ('service-photos',  'service-photos',  true, 3145728, ARRAY['image/jpeg', 'image/png', 'image/webp']),
    ('worker-avatars',  'worker-avatars',  true, 3145728, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE SET
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Lectura pública de imágenes para el catálogo y branding
DROP POLICY IF EXISTS "public_read_saas_media" ON storage.objects;
CREATE POLICY "public_read_saas_media"
    ON storage.objects
    FOR SELECT
    TO public
    USING (bucket_id IN ('business-assets', 'service-photos', 'worker-avatars'));

-- 3. Subida exclusiva por propietarios en su carpeta <business_id>/...
DROP POLICY IF EXISTS "owner_insert_tenant_media" ON storage.objects;
CREATE POLICY "owner_insert_tenant_media"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id IN ('business-assets', 'service-photos', 'worker-avatars')
        AND public.auth_role() = 'owner'
        AND (storage.foldername(name))[1] = public.auth_business_id()::text
    );

-- 4. Actualización exclusiva por propietarios dentro de su carpeta tenant
DROP POLICY IF EXISTS "owner_update_tenant_media" ON storage.objects;
CREATE POLICY "owner_update_tenant_media"
    ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (
        bucket_id IN ('business-assets', 'service-photos', 'worker-avatars')
        AND public.auth_role() = 'owner'
        AND (storage.foldername(name))[1] = public.auth_business_id()::text
    )
    WITH CHECK (
        bucket_id IN ('business-assets', 'service-photos', 'worker-avatars')
        AND public.auth_role() = 'owner'
        AND (storage.foldername(name))[1] = public.auth_business_id()::text
    );

-- 5. Eliminación exclusiva por propietarios dentro de su carpeta tenant
DROP POLICY IF EXISTS "owner_delete_tenant_media" ON storage.objects;
CREATE POLICY "owner_delete_tenant_media"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id IN ('business-assets', 'service-photos', 'worker-avatars')
        AND public.auth_role() = 'owner'
        AND (storage.foldername(name))[1] = public.auth_business_id()::text
    );
