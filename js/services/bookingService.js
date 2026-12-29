// ============================================================================
// js/services/bookingService.js
// Consumo seguro de RPCs públicas para /book/[slug]
// ============================================================================

import { supabase } from '../config/supabaseClient.js';
import { cleanText, isValidEmail, isValidPhone, sanitizeSlug } from '../utils/security.js';

export async function fetchPublicBookingContext(slug) {
    const cleanSlug = sanitizeSlug(slug);
    if (!cleanSlug) throw new Error('Slug de negocio inválido.');

    const { data, error } = await supabase.rpc('get_public_booking_context', {
        p_slug: cleanSlug,
    });
    if (error) throw error;
    return data;
}

export async function submitPublicBooking({
    slug,
    serviceId,
    workerId,
    dateStr,
    startTime,
    clientName,
    clientEmail,
    clientPhone,
    notes = '',
}) {
    const cleanName = cleanText(clientName, 120);
    const cleanEmail = cleanText(clientEmail, 160).toLowerCase();
    const cleanPhone = cleanText(clientPhone, 30);
    const cleanNotes = cleanText(notes, 500);

    if (cleanName.length < 2) throw new Error('Ingresa tu nombre completo.');
    if (!isValidEmail(cleanEmail)) throw new Error('Ingresa un correo electrónico válido.');
    if (!isValidPhone(cleanPhone)) throw new Error('Ingresa un número de teléfono válido.');
    if (!serviceId) throw new Error('Selecciona un servicio.');
    if (!dateStr || !startTime) throw new Error('Selecciona una fecha y hora disponible.');

    const { data, error } = await supabase.rpc('create_public_booking', {
        p_slug: sanitizeSlug(slug),
        p_service_id: serviceId,
        p_worker_id: workerId || null,
        p_date: dateStr,
        p_start_time: startTime,
        p_client_name: cleanName,
        p_client_email: cleanEmail,
        p_client_phone: cleanPhone,
        p_notes: cleanNotes,
    });

    if (error) throw error;
    return data;
}
