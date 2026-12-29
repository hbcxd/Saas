// ============================================================================
// js/main.js
// Bootstrap principal de la SPA: tema, sesión, guardas de rol y enrutado
// ============================================================================

import { supabase } from './config/supabaseClient.js';
import { initTheme, resetDefaultBranding } from './utils/theme.js';
import { navigateTo, parseRoute } from './router.js';
import { getActiveSessionContext } from './services/authService.js';
import { renderLandingView } from './views/landingView.js';
import { renderAuthView } from './views/authView.js';
import { renderPublicBookingView } from './views/publicBookingView.js';
import { renderOwnerDashboardView } from './views/ownerDashboardView.js';
import { renderWorkerPortalView } from './views/workerPortalView.js';
import { renderMasterPortalView } from './views/masterPortalView.js';
import { showToast } from './utils/ui.js';

const appRoot = document.getElementById('app');

async function resolveAndRender() {
    const route = parseRoute();

    if (route.name === 'public_booking') {
        await renderPublicBookingView(appRoot, route.slug);
        return;
    }

    if (route.name === 'master') {
        await renderMasterPortalView(appRoot);
        return;
    }

    if (route.name === 'auth' && route.mode === 'master') {
        resetDefaultBranding();
        renderAuthView(appRoot, 'master', async () => {
            navigateTo('/master');
        });
        return;
    }

    const sessionCtx = await getActiveSessionContext();
    const role = sessionCtx?.profile?.role || null;

    if (route.name === 'dashboard') {
        if (!role) {
            navigateTo('/login');
            return;
        }
        if (role === 'worker') {
            navigateTo('/worker');
            return;
        }
        await renderOwnerDashboardView(appRoot, sessionCtx, route.tab);
        return;
    }

    if (route.name === 'worker') {
        if (!role) {
            navigateTo('/login');
            return;
        }
        if (role === 'owner') {
            navigateTo('/dashboard');
            return;
        }
        await renderWorkerPortalView(appRoot);
        return;
    }

    if (route.name === 'auth') {
        if (role === 'owner') {
            navigateTo('/dashboard');
            return;
        }
        if (role === 'worker') {
            navigateTo('/worker');
            return;
        }
        resetDefaultBranding();
        renderAuthView(appRoot, route.mode, async () => {
            const fresh = await getActiveSessionContext();
            if (fresh?.profile?.role === 'worker') {
                navigateTo('/worker');
            } else if (fresh?.profile?.role === 'owner') {
                navigateTo('/dashboard');
            } else {
                showToast(
                    fresh?.profileError || 'No se pudo cargar tu perfil de negocio. Revisa los scripts SQL en Supabase.',
                    'error'
                );
            }
        });
        return;
    }

    resetDefaultBranding();
    renderLandingView(appRoot, sessionCtx);
}

initTheme();
window.addEventListener('hashchange', resolveAndRender);
window.addEventListener('popstate', resolveAndRender);

supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') {
        const route = parseRoute();
        if (route.name === 'dashboard' || route.name === 'worker') {
            navigateTo('/login');
        }
    }
});

resolveAndRender();
