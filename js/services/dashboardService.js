// ============================================================================
// js/services/dashboardService.js
// Operaciones CRUD multi-tenant para Propietarios y carga del Portal Trabajador
// ============================================================================

import { supabase, createEphemeralSupabaseClient } from '../config/supabaseClient.js';
import { cleanText, isValidEmail, sanitizeHexColor, sanitizeSlug, sanitizeUrl } from '../utils/security.js';
import { minutesToHHMM, timeToMinutes } from '../utils/formatters.js';

export async function fetchDashboardBundle(businessId) {
    const [
        servicesRes,
        workersRes,
        clientsRes,
        appointmentsRes,
        transactionsRes,
        inventoryRes,
    ] = await Promise.all([
        supabase.from('services').select('*').eq('business_id', businessId).order('created_at', { ascending: false }),
        supabase.from('workers').select('*').eq('business_id', businessId).order('created_at', { ascending: false }),
        supabase.from('clients').select('*').eq('business_id', businessId).order('last_visit_at', { ascending: false, nullsFirst: false }),
        supabase.from('appointments').select('*').eq('business_id', businessId).order('appointment_date', { ascending: false }).order('start_time', { ascending: false }),
        supabase.from('transactions').select('*').eq('business_id', businessId).order('transaction_date', { ascending: false }).order('created_at', { ascending: false }),
        supabase.from('inventory').select('*').eq('business_id', businessId).order('name', { ascending: true }),
    ]);

    const firstError = [servicesRes, workersRes, clientsRes, appointmentsRes, transactionsRes, inventoryRes].find((r) => r.error)?.error;
    if (firstError) throw firstError;

    return {
        services: servicesRes.data || [],
        workers: workersRes.data || [],
        clients: clientsRes.data || [],
        appointments: appointmentsRes.data || [],
        transactions: transactionsRes.data || [],
        inventory: inventoryRes.data || [],
    };
}

// ----------------------------------------------------------------------------
// AJUSTES DEL NEGOCIO Y BRANDING
// ----------------------------------------------------------------------------
export async function updateBusinessSettings(businessId, payload) {
    const cleanName = cleanText(payload.name, 120);
    const cleanSlug = sanitizeSlug(payload.slug);
    if (cleanName.length < 2) throw new Error('Nombre comercial inválido.');
    if (cleanSlug.length < 2) throw new Error('El slug público debe tener al menos 2 caracteres.');

    const branding = {
        primaryColor: sanitizeHexColor(payload.branding?.primaryColor, '#4f46e5'),
        secondaryColor: sanitizeHexColor(payload.branding?.secondaryColor, '#0f172a'),
        logoUrl: sanitizeUrl(payload.branding?.logoUrl, ''),
        bannerUrl: sanitizeUrl(payload.branding?.bannerUrl, ''),
    };

    const updateObj = {
        name: cleanName,
        slug: cleanSlug,
        tagline: cleanText(payload.tagline, 160),
        address: cleanText(payload.address, 200),
        owner_phone: cleanText(payload.owner_phone, 30),
        currency: payload.currency || 'USD',
        branding,
    };

    if (payload.schedule) {
        updateObj.schedule = payload.schedule;
    }

    const { data, error } = await supabase
        .from('businesses')
        .update(updateObj)
        .eq('id', businessId)
        .select()
        .single();

    if (error) throw error;
    return data;
}

// ----------------------------------------------------------------------------
// SERVICIOS
// ----------------------------------------------------------------------------
export async function saveService(businessId, service) {
    const row = {
        business_id: businessId,
        name: cleanText(service.name, 120),
        description: cleanText(service.description, 400),
        category: cleanText(service.category || 'General', 60),
        duration_minutes: Math.max(5, Math.min(480, Number(service.duration_minutes) || 30)),
        price: Math.max(0, Number(service.price) || 0),
        image_url: sanitizeUrl(service.image_url, ''),
        is_active: service.is_active !== false,
    };

    if (row.name.length < 2) throw new Error('Ingresa un nombre válido para el servicio.');

    if (service.id) {
        const { data, error } = await supabase
            .from('services')
            .update(row)
            .eq('id', service.id)
            .eq('business_id', businessId)
            .select()
            .single();
        if (error) throw error;
        return data;
    }

    const { data, error } = await supabase.from('services').insert(row).select().single();
    if (error) throw error;
    return data;
}

export async function deleteService(businessId, serviceId) {
    const { error } = await supabase
        .from('services')
        .delete()
        .eq('id', serviceId)
        .eq('business_id', businessId);
    if (error) throw error;
}

// ----------------------------------------------------------------------------
// PERSONAL / TRABAJADORES + PROVISIONAMIENTO DE CREDENCIALES ÚNICAS
// ----------------------------------------------------------------------------
export async function createWorkerWithCredentials({
    businessId,
    displayName,
    email,
    phone,
    specialty,
    bio,
    commissionRate,
    avatarUrl,
    password,
}) {
    const cleanEmail = cleanText(email, 160).toLowerCase();
    const cleanName = cleanText(displayName, 120);
    if (cleanName.length < 2) throw new Error('Ingresa el nombre del trabajador.');
    if (!isValidEmail(cleanEmail)) throw new Error('Ingresa un correo electrónico válido para el trabajador.');
    if (!password || password.length < 8) {
        throw new Error('Define una contraseña inicial de al menos 8 caracteres para su portal.');
    }

    const row = {
        business_id: businessId,
        display_name: cleanName,
        email: cleanEmail,
        phone: cleanText(phone, 30),
        specialty: cleanText(specialty || 'Especialista', 80),
        bio: cleanText(bio, 300),
        commission_rate: Math.max(0, Math.min(100, Number(commissionRate) || 0)),
        avatar_url: sanitizeUrl(avatarUrl, ''),
        is_active: true,
    };

    const { data: worker, error: insertErr } = await supabase
        .from('workers')
        .insert(row)
        .select()
        .single();

    if (insertErr) throw insertErr;

    // Aprovisionar cuenta Auth con cliente efímero sin cerrar la sesión del Propietario
    const ephemeral = createEphemeralSupabaseClient();
    const { data: signUpData, error: authErr } = await ephemeral.auth.signUp({
        email: cleanEmail,
        password,
        options: {
            data: {
                signup_type: 'worker',
                invite_code: worker.invite_code,
            },
        },
    });

    if (authErr) {
        // Si falla el signUp, revertimos la fila para mantener consistencia
        await supabase.from('workers').delete().eq('id', worker.id).eq('business_id', businessId);
        throw new Error(`No se pudo crear el acceso del trabajador: ${authErr.message}`);
    }

    return {
        worker,
        needsEmailConfirmation: !signUpData?.session,
    };
}

export async function updateWorker(businessId, workerId, patch) {
    const row = {
        display_name: cleanText(patch.display_name, 120),
        phone: cleanText(patch.phone, 30),
        specialty: cleanText(patch.specialty, 80),
        bio: cleanText(patch.bio, 300),
        commission_rate: Math.max(0, Math.min(100, Number(patch.commission_rate) || 0)),
        avatar_url: sanitizeUrl(patch.avatar_url, ''),
        is_active: patch.is_active !== false,
    };
    const { data, error } = await supabase
        .from('workers')
        .update(row)
        .eq('id', workerId)
        .eq('business_id', businessId)
        .select()
        .single();
    if (error) throw error;
    return data;
}

export async function deleteWorker(businessId, workerId) {
    const { error } = await supabase
        .from('workers')
        .delete()
        .eq('id', workerId)
        .eq('business_id', businessId);
    if (error) throw error;
}

// ----------------------------------------------------------------------------
// CITAS (OWNER)
// ----------------------------------------------------------------------------
export async function createOwnerAppointment({
    businessId,
    service,
    worker,
    dateStr,
    startTime,
    clientName,
    clientEmail,
    clientPhone,
    notes,
}) {
    const startMin = timeToMinutes(startTime);
    const dur = Number(service.duration_minutes) || 30;
    const endTime = minutesToHHMM(startMin + dur);
    const commRate = worker ? Number(worker.commission_rate) || 0 : 0;
    const commAmt = Number((((Number(service.price) || 0) * commRate) / 100).toFixed(2));

    const { data, error } = await supabase
        .from('appointments')
        .insert({
            business_id: businessId,
            service_id: service.id,
            worker_id: worker ? worker.id : null,
            client_name: cleanText(clientName, 120),
            client_email: cleanText(clientEmail, 160).toLowerCase(),
            client_phone: cleanText(clientPhone, 30),
            service_name: service.name,
            service_price: service.price,
            duration_minutes: dur,
            appointment_date: dateStr,
            start_time: startTime,
            end_time: endTime,
            status: 'confirmed',
            commission_rate_snapshot: commRate,
            commission_amount: commAmt,
            notes: cleanText(notes, 500),
        })
        .select()
        .single();

    if (error) throw error;
    return data;
}

export async function changeAppointmentStatus(appointmentId, newStatus) {
    const { data, error } = await supabase.rpc('set_appointment_status', {
        p_appointment_id: appointmentId,
        p_new_status: newStatus,
    });
    if (error) throw error;
    return data;
}

// ----------------------------------------------------------------------------
// CLIENTES (CRM)
// ----------------------------------------------------------------------------
export async function saveClient(businessId, client) {
    const row = {
        business_id: businessId,
        full_name: cleanText(client.full_name, 120),
        email: cleanText(client.email, 160).toLowerCase(),
        phone: cleanText(client.phone, 30),
        notes: cleanText(client.notes, 1000),
        preferred_service_id: client.preferred_service_id || null,
    };
    if (row.full_name.length < 2) throw new Error('Ingresa el nombre del cliente.');

    if (client.id) {
        const { data, error } = await supabase
            .from('clients')
            .update(row)
            .eq('id', client.id)
            .eq('business_id', businessId)
            .select()
            .single();
        if (error) throw error;
        return data;
    }

    const { data, error } = await supabase.from('clients').insert(row).select().single();
    if (error) throw error;
    return data;
}

export async function deleteClient(businessId, clientId) {
    const { error } = await supabase
        .from('clients')
        .delete()
        .eq('id', clientId)
        .eq('business_id', businessId);
    if (error) throw error;
}

// ----------------------------------------------------------------------------
// FINANZAS (ENTRADAS / SALIDAS)
// ----------------------------------------------------------------------------
export async function createTransaction(businessId, tx) {
    const row = {
        business_id: businessId,
        worker_id: tx.worker_id || null,
        type: tx.type === 'income' ? 'income' : 'expense',
        category: cleanText(tx.category || 'Operativo', 80),
        description: cleanText(tx.description, 250),
        amount: Math.max(0, Number(tx.amount) || 0),
        payment_method: cleanText(tx.payment_method || 'Efectivo', 60),
        transaction_date: tx.transaction_date,
    };
    if (row.description.length < 2) throw new Error('Agrega una descripción válida.');
    if (row.amount <= 0) throw new Error('El monto debe ser mayor a cero.');

    const { data, error } = await supabase.from('transactions').insert(row).select().single();
    if (error) throw error;
    return data;
}

export async function deleteTransaction(businessId, txId) {
    const { error } = await supabase
        .from('transactions')
        .delete()
        .eq('id', txId)
        .eq('business_id', businessId);
    if (error) throw error;
}

// ----------------------------------------------------------------------------
// INVENTARIO
// ----------------------------------------------------------------------------
export async function saveInventoryItem(businessId, item) {
    const row = {
        business_id: businessId,
        name: cleanText(item.name, 120),
        sku: cleanText(item.sku, 50),
        category: cleanText(item.category || 'Insumos', 60),
        stock_quantity: Math.max(0, parseInt(item.stock_quantity, 10) || 0),
        min_stock_alert: Math.max(0, parseInt(item.min_stock_alert, 10) || 5),
        unit_cost: Math.max(0, Number(item.unit_cost) || 0),
        sale_price: Math.max(0, Number(item.sale_price) || 0),
        unit_label: cleanText(item.unit_label || 'unid.', 20),
        last_restocked_at: new Date().toISOString(),
    };
    if (row.name.length < 2) throw new Error('Nombre del producto inválido.');

    if (item.id) {
        const { data, error } = await supabase
            .from('inventory')
            .update(row)
            .eq('id', item.id)
            .eq('business_id', businessId)
            .select()
            .single();
        if (error) throw error;
        return data;
    }

    const { data, error } = await supabase.from('inventory').insert(row).select().single();
    if (error) throw error;
    return data;
}

export async function adjustInventoryStock(businessId, itemId, nextStock) {
    const safeQty = Math.max(0, parseInt(nextStock, 10) || 0);
    const { data, error } = await supabase
        .from('inventory')
        .update({
            stock_quantity: safeQty,
            last_restocked_at: new Date().toISOString(),
        })
        .eq('id', itemId)
        .eq('business_id', businessId)
        .select()
        .single();
    if (error) throw error;
    return data;
}

export async function deleteInventoryItem(businessId, itemId) {
    const { error } = await supabase
        .from('inventory')
        .delete()
        .eq('id', itemId)
        .eq('business_id', businessId);
    if (error) throw error;
}

// ----------------------------------------------------------------------------
// PORTAL DEL TRABAJADOR
// ----------------------------------------------------------------------------
export async function fetchWorkerPortalContext() {
    const { data, error } = await supabase.rpc('get_worker_portal_context');
    if (error) throw error;
    return data;
}
