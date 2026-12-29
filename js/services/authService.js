// ============================================================================
// js/services/authService.js
// Autenticación multi-rol (Propietario, Trabajador y sesión Master aislada)
// ============================================================================

import { supabase } from '../config/supabaseClient.js';
import { cleanText, isValidEmail, isValidPhone, sanitizeSlug } from '../utils/security.js';

const MASTER_TOKEN_KEY = 'velobook_master_token';

export function getMasterToken() {
    return sessionStorage.getItem(MASTER_TOKEN_KEY) || '';
}

export function setMasterToken(token) {
    if (token) {
        sessionStorage.setItem(MASTER_TOKEN_KEY, token);
    }
}

export function clearMasterToken() {
    sessionStorage.removeItem(MASTER_TOKEN_KEY);
}

/**
 * Registra un nuevo negocio y aprovisiona automáticamente su tenant aislado
 * mediante el trigger PostgreSQL `handle_new_auth_user`.
 */
export async function registerBusinessOwner({ businessName, fullName, email, phone, password, slug }) {
    const cleanBiz = cleanText(businessName, 120);
    const cleanOwner = cleanText(fullName || businessName, 120);
    const cleanEmail = cleanText(email, 160).toLowerCase();
    const cleanPhone = cleanText(phone, 30);
    const cleanSlug = sanitizeSlug(slug || businessName);

    if (cleanBiz.length < 2) throw new Error('Ingresa el nombre de tu negocio (mínimo 2 caracteres).');
    if (!isValidEmail(cleanEmail)) throw new Error('Ingresa un correo electrónico válido.');
    if (!isValidPhone(cleanPhone)) throw new Error('Ingresa un número de teléfono válido.');
    if (!password || password.length < 8) throw new Error('La contraseña debe tener al menos 8 caracteres.');

    const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
            data: {
                signup_type: 'business_owner',
                business_name: cleanBiz,
                full_name: cleanOwner,
                phone: cleanPhone,
                slug: cleanSlug,
            },
        },
    });

    if (error) throw error;

    return {
        user: data.user,
        session: data.session,
        needsEmailConfirmation: !data.session,
    };
}

/**
 * Inicia sesión para Propietarios de negocio o Trabajadores.
 */
export async function signInWithEmail({ email, password }) {
    const cleanEmail = cleanText(email, 160).toLowerCase();
    if (!isValidEmail(cleanEmail)) throw new Error('Correo electrónico inválido.');
    if (!password) throw new Error('Ingresa tu contraseña.');

    const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
    });
    if (error) throw error;
    return data;
}

export async function signOutUser() {
    await supabase.auth.signOut();
}

/**
 * Obtiene el perfil, rol y negocio del usuario autenticado actual.
 */
export async function getActiveSessionContext() {
    const { data: sessionRes, error: sessErr } = await supabase.auth.getSession();
    if (sessErr || !sessionRes?.session?.user) {
        return { session: null, user: null, profile: null, business: null };
    }

    const user = sessionRes.session.user;

    const { data: profile, error: profErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

    if (profErr || !profile) {
        return { session: sessionRes.session, user, profile: null, business: null };
    }

    const { data: business } = await supabase
        .from('businesses')
        .select('*')
        .eq('id', profile.business_id)
        .maybeSingle();

    return {
        session: sessionRes.session,
        user,
        profile,
        business: business || null,
    };
}
