// ============================================================================
// js/utils/ui.js
// Toasts elegantes, modales accesibles y helpers reutilizables de interfaz
// ============================================================================

import { escapeHtml } from './security.js';
import { icon } from './icons.js';
import { isDarkMode, toggleTheme } from './theme.js';

export function showToast(message, type = 'info') {
    const root = document.getElementById('toast-root');
    if (!root) return;

    const palette = {
        success: 'bg-emerald-600 text-white border-emerald-500/40',
        error: 'bg-rose-600 text-white border-rose-500/40',
        warning: 'bg-amber-500 text-slate-950 border-amber-400/50',
        info: 'bg-slate-900 dark:bg-slate-800 text-white border-slate-700/60',
    };

    const iconName = type === 'success' ? 'checkCircle' : type === 'error' ? 'alert' : 'sparkles';
    const el = document.createElement('div');
    el.className = `pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-2xl border shadow-xl text-sm font-medium animate-fade-up ${palette[type] || palette.info}`;
    el.innerHTML = `
        ${icon(iconName, 'w-4 h-4')}
        <span class="flex-1 leading-snug">${escapeHtml(message)}</span>
    `;
    root.appendChild(el);

    setTimeout(() => {
        el.classList.add('opacity-0', 'translate-y-2', 'transition-all', 'duration-200');
        setTimeout(() => el.remove(), 220);
    }, 3600);
}

export function openModal({ title, subtitle = '', bodyHtml, maxWidth = 'max-w-lg', onMount }) {
    const root = document.getElementById('modal-root');
    if (!root) return;

    root.innerHTML = `
        <div id="active-modal-backdrop" class="fixed inset-0 z-[80] bg-slate-950/60 glass-surface flex items-center justify-center p-4 overflow-y-auto">
            <div class="w-full ${maxWidth} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl overflow-hidden animate-pop-in my-auto" role="dialog" aria-modal="true">
                <div class="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-100 dark:border-slate-800">
                    <div>
                        <h3 class="font-display text-lg font-bold text-slate-900 dark:text-white">${escapeHtml(title)}</h3>
                        ${subtitle ? `<p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">${escapeHtml(subtitle)}</p>` : ''}
                    </div>
                    <button type="button" data-close-modal class="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" aria-label="Cerrar">
                        ${icon('x', 'w-4 h-4')}
                    </button>
                </div>
                <div id="active-modal-body" class="p-6 max-h-[80vh] overflow-y-auto">
                    ${bodyHtml}
                </div>
            </div>
        </div>
    `;

    const backdrop = document.getElementById('active-modal-backdrop');
    backdrop?.querySelectorAll('[data-close-modal]').forEach((btn) => {
        btn.addEventListener('click', closeModal);
    });
    backdrop?.addEventListener('click', (e) => {
        if (e.target === backdrop) closeModal();
    });

    if (typeof onMount === 'function') {
        onMount(backdrop);
    }
}

export function closeModal() {
    const root = document.getElementById('modal-root');
    if (root) root.innerHTML = '';
}

export function renderThemeToggleButton(extraClass = '') {
    const dark = isDarkMode();
    return `
        <button type="button" data-action="toggle-theme" class="inline-flex items-center justify-center p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all ${extraClass}" title="Cambiar tema claro/oscuro">
            ${icon(dark ? 'sun' : 'moon', 'w-4 h-4')}
        </button>
    `;
}

export function bindThemeToggleButtons(container = document) {
    container.querySelectorAll('[data-action="toggle-theme"]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const dark = toggleTheme();
            container.querySelectorAll('[data-action="toggle-theme"]').forEach((b) => {
                b.innerHTML = icon(dark ? 'sun' : 'moon', 'w-4 h-4');
            });
        });
    });
}
