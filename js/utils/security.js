// ============================================================================
// js/utils/security.js
// Sanitización XSS, validación estricta de entradas y protección anti-sabotaje
// ============================================================================

const HTML_ESCAPE_MAP = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
    '`': '&#96;',
};

/**
 * Escapa cualquier texto proveniente de usuarios o BD antes de insertarlo en HTML.
 */
export function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value).replace(/[&<>"'`]/g, (ch) => HTML_ESCAPE_MAP[ch] || ch);
}

/**
 * Valida que una URL sea segura (solo http/https o rutas relativas seguras).
 * Bloquea vectores XSS como `javascript:`, `data:text/html`, `vbscript:`.
 */
export function sanitizeUrl(url, fallback = '') {
    if (typeof url !== 'string') return fallback;
    const trimmed = url.trim();
    if (!trimmed) return fallback;
    if (trimmed.startsWith('/')) return trimmed;
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
            return parsed.href;
        }
    } catch {
        return fallback;
    }
    return fallback;
}

/**
 * Valida un color hexadecimal (#RGB o #RRGGBB) para prevenir inyección CSS.
 */
export function sanitizeHexColor(color, fallback = '#4f46e5') {
    if (typeof color !== 'string') return fallback;
    const clean = color.trim();
    if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(clean)) {
        return clean;
    }
    return fallback;
}

export function cleanText(value, maxLength = 250) {
    if (typeof value !== 'string') return '';
    return value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLength);
}

export function isValidEmail(email) {
    if (typeof email !== 'string') return false;
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function isValidPhone(phone) {
    if (typeof phone !== 'string') return false;
    const digits = phone.replace(/[^\d+]/g, '');
    return digits.length >= 7 && digits.length <= 20;
}

export function sanitizeSlug(input) {
    return String(input || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 60);
}
