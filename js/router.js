// ============================================================================
// js/router.js
// Enrutador SPA compatible con /book/[slug], #/book/[slug] y ?slug=...
// ============================================================================

export function parseRoute() {
    const url = new URL(window.location.href);
    const querySlug = url.searchParams.get('slug');
    if (querySlug) {
        return { name: 'public_booking', slug: querySlug };
    }

    const hashPath = (window.location.hash || '').replace(/^#/, '');
    const pathname = url.pathname || '/';
    const rawPath = hashPath || pathname;
    const cleanPath = rawPath.replace(/\/+$/, '') || '/';

    const bookMatch = cleanPath.match(/^\/book\/([a-zA-Z0-9-]+)$/);
    if (bookMatch) {
        return { name: 'public_booking', slug: bookMatch[1].toLowerCase() };
    }

    if (cleanPath === '/login') return { name: 'auth', mode: 'login' };
    if (cleanPath === '/register') return { name: 'auth', mode: 'register' };
    if (cleanPath === '/master-access') return { name: 'auth', mode: 'master' };
    if (cleanPath === '/master') return { name: 'master' };
    if (cleanPath === '/worker') return { name: 'worker' };

    const dashMatch = cleanPath.match(/^\/dashboard(?:\/([a-z-]+))?$/);
    if (dashMatch) {
        return { name: 'dashboard', tab: dashMatch[1] || 'appointments' };
    }

    return { name: 'landing' };
}

export function navigateTo(path) {
    const normalized = path.startsWith('/') ? path : `/${path}`;
    const targetHash = `#${normalized}`;
    if (window.location.hash === targetHash) {
        window.dispatchEvent(new HashChangeEvent('hashchange'));
    } else {
        window.location.hash = targetHash;
    }
}

export function buildPublicBookingUrl(slug) {
    const base = `${window.location.origin}${window.location.pathname.replace(/index\.html$/, '')}`.replace(/\/+$/, '');
    return `${base}/#/book/${encodeURIComponent(slug)}`;
}
