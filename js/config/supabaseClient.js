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
    url: window.__ENV__?.SUPABASE_URL || 'https://xxvbsfzfvutayriptxdo.supabase.co',
    anonKey: window.__ENV__?.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Inh4dmJzZnpmdnV0YXlyaXB0eGRvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg1MTA3MDUsImV4cCI6MjExNDA4NjcwNX0.tyInStEiF9OgKbs6fNFf1fwBgFHtK8ryYcFyFJzXAhw',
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
