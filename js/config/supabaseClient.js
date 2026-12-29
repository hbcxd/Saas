// ============================================================================
// js/config/supabaseClient.js
// Configuración centralizada de Supabase JS Client (Principal + Efímero)
// ============================================================================

/**
 * Reemplaza estos valores con las credenciales públicas de tu proyecto Supabase
 * (Project Settings -> API -> Project URL y anon/public key).
 * IMPORTANTE: Nunca coloques la `service_role` key en código frontend.
 */
export const SUPABASE_CONFIG = {
    url: window.__ENV__?.SUPABASE_URL || 'https://TU-PROYECTO.supabase.co',
    anonKey: window.__ENV__?.SUPABASE_ANON_KEY || 'TU-SUPABASE-ANON-PUBLIC-KEY',
};

export function isSupabaseConfigured() {
    return (
        SUPABASE_CONFIG.url.startsWith('https://') &&
        !SUPABASE_CONFIG.url.includes('TU-PROYECTO') &&
        SUPABASE_CONFIG.anonKey.length > 20 &&
        !SUPABASE_CONFIG.anonKey.includes('TU-SUPABASE')
    );
}

if (!window.supabase?.createClient) {
    throw new Error('Supabase JS SDK no se cargó correctamente.');
}

// Cliente principal persistente para la sesión activa del usuario
export const supabase = window.supabase.createClient(
    SUPABASE_CONFIG.url,
    SUPABASE_CONFIG.anonKey,
    {
        auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true,
        },
    }
);

/**
 * Crea un cliente efímero sin persistencia de sesión.
 * Se utiliza exclusivamente cuando un Propietario crea credenciales de un Trabajador
 * sin cerrar ni sobrescribir la sesión activa del Propietario.
 */
export function createEphemeralSupabaseClient() {
    return window.supabase.createClient(
        SUPABASE_CONFIG.url,
        SUPABASE_CONFIG.anonKey,
        {
            auth: {
                persistSession: false,
                autoRefreshToken: false,
                detectSessionInUrl: false,
            },
        }
    );
}
