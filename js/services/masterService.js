// ============================================================================
// js/services/masterService.js
// Servicio exclusivo del Superusuario Master (Vicsebar99)
// ============================================================================

import { supabase } from '../config/supabaseClient.js';
import { clearMasterToken, getMasterToken, setMasterToken } from './authService.js';

export async function masterLogin(username, password) {
    const { data, error } = await supabase.rpc('master_login', {
        p_username: String(username || '').trim(),
        p_password: String(password || ''),
    });
    if (error) throw error;
    setMasterToken(data.token);
    return data;
}

export async function masterVerifySession() {
    const token = getMasterToken();
    if (!token) return null;
    try {
        const { data, error } = await supabase.rpc('master_verify_session', {
            p_token: token,
        });
        if (error || !data?.valid) {
            clearMasterToken();
            return null;
        }
        return data;
    } catch {
        clearMasterToken();
        return null;
    }
}

export async function masterLogout() {
    const token = getMasterToken();
    if (token) {
        await supabase.rpc('master_logout', { p_token: token }).catch(() => {});
    }
    clearMasterToken();
}

export async function masterListBusinesses() {
    const token = getMasterToken();
    if (!token) throw new Error('Sesión Master no iniciada.');
    const { data, error } = await supabase.rpc('master_list_businesses', {
        p_token: token,
    });
    if (error) throw error;
    return data || [];
}

export async function masterUpdateBusinessMembership({
    businessId,
    plan,
    status,
    isActive,
    expiresAt,
}) {
    const token = getMasterToken();
    if (!token) throw new Error('Sesión Master no iniciada.');
    const { data, error } = await supabase.rpc('master_update_business_membership', {
        p_token: token,
        p_business_id: businessId,
        p_plan: plan,
        p_status: status,
        p_is_active: isActive,
        p_expires_at: expiresAt,
    });
    if (error) throw error;
    return data;
}

export async function masterUpdateCredentials({
    currentPassword,
    newUsername,
    newPassword,
}) {
    const token = getMasterToken();
    if (!token) throw new Error('Sesión Master no iniciada.');
    const { data, error } = await supabase.rpc('master_update_credentials', {
        p_token: token,
        p_current_password: currentPassword,
        p_new_username: newUsername,
        p_new_password: newPassword || '',
    });
    if (error) throw error;
    return data;
}
