// ============================================================================
// js/utils/theme.js
// Gestión de Modo Oscuro / Claro + Branding dinámico por negocio
// ============================================================================

import { sanitizeHexColor } from './security.js';

const THEME_STORAGE_KEY = 'velobook_theme_mode';

export function initTheme() {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    const isDark = saved ? saved === 'dark' : prefersDark;
    document.documentElement.classList.toggle('dark', isDark);
    return isDark;
}

export function isDarkMode() {
    return document.documentElement.classList.contains('dark');
}

export function toggleTheme() {
    const nextDark = !isDarkMode();
    document.documentElement.classList.toggle('dark', nextDark);
    localStorage.setItem(THEME_STORAGE_KEY, nextDark ? 'dark' : 'light');
    return nextDark;
}

export function applyBusinessBranding(branding = {}) {
    const primary = sanitizeHexColor(branding?.primaryColor, '#4f46e5');
    const secondary = sanitizeHexColor(branding?.secondaryColor, '#0f172a');
    document.documentElement.style.setProperty('--brand-primary', primary);
    document.documentElement.style.setProperty('--brand-secondary', secondary);
}

export function resetDefaultBranding() {
    document.documentElement.style.setProperty('--brand-primary', '#4f46e5');
    document.documentElement.style.setProperty('--brand-secondary', '#0f172a');
}
