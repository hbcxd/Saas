// ============================================================================
// js/services/storageService.js
// Subida segura de imágenes a Supabase Storage con validación MIME y tamaño
// ============================================================================

import { supabase } from '../config/supabaseClient.js';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BYTES = 3 * 1024 * 1024; // 3 MB

export async function uploadTenantImage({ file, bucket, businessId, prefix = 'img' }) {
    if (!file) throw new Error('Selecciona un archivo de imagen.');
    if (!businessId) throw new Error('Identificador de negocio requerido para Storage.');

    if (!ALLOWED_TYPES.has(file.type)) {
        throw new Error('Formato no permitido. Usa JPG, PNG o WebP.');
    }
    if (file.size > MAX_BYTES) {
        throw new Error('La imagen supera el límite permitido de 3 MB.');
    }

    const extMap = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
    };
    const ext = extMap[file.type] || 'jpg';
    const safePrefix = String(prefix).replace(/[^a-z0-9-_]/gi, '').toLowerCase() || 'asset';
    const filePath = `${businessId}/${safePrefix}-${crypto.randomUUID()}.${ext}`;

    const { error: uploadError } = await supabase.storage
        .from(bucket)
        .upload(filePath, file, {
            cacheControl: '3600',
            upsert: false,
            contentType: file.type,
        });

    if (uploadError) throw uploadError;

    const { data } = supabase.storage.from(bucket).getPublicUrl(filePath);
    if (!data?.publicUrl) {
        throw new Error('No se pudo obtener la URL pública de la imagen.');
    }

    return data.publicUrl;
}
