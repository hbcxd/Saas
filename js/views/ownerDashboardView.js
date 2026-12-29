// ============================================================================
// js/views/ownerDashboardView.js
// Shell privado del Propietario: Sidebar, Topbar y carga multi-módulo
// ============================================================================

import { escapeHtml, sanitizeUrl } from '../utils/security.js';
import { icon } from '../utils/icons.js';
import { buildPublicBookingUrl, navigateTo } from '../router.js';
import { fetchDashboardBundle } from '../services/dashboardService.js';
import { signOutUser } from '../services/authService.js';
import { applyBusinessBranding } from '../utils/theme.js';
import { bindThemeToggleButtons, renderThemeToggleButton, showToast } from '../utils/ui.js';
import { renderAppointmentsModule } from './appointmentsModule.js';
import { renderClientsModule } from './clientsModule.js';
import { renderFinanceModule } from './financeModule.js';
import { renderSettingsModule } from './settingsModule.js';

export async function renderOwnerDashboardView(container, sessionCtx, activeTab = 'appointments') {
    const business = sessionCtx.business;
    if (!business) {
        container.innerHTML = `<div class="p-10 text-center text-sm text-slate-500">No se encontró un negocio vinculado a tu cuenta.</div>`;
        return;
    }

    applyBusinessBranding(business.branding);

    container.innerHTML = `
        <div class="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
            <div class="flex flex-col items-center gap-3 text-slate-500">
                <div class="w-8 h-8 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin"></div>
                <p class="text-sm font-medium">Cargando espacio de ${escapeHtml(business.name)}...</p>
            </div>
        </div>
    `;

    const state = {
        business,
        profile: sessionCtx.profile,
        services: [],
        workers: [],
        clients: [],
        appointments: [],
        transactions: [],
        inventory: [],
        activeTab,
    };

    const reloadData = async () => {
        try {
            const { getActiveSessionContext } = await import('../services/authService.js');
            const freshCtx = await getActiveSessionContext();
            if (freshCtx.business) {
                state.business = freshCtx.business;
                applyBusinessBranding(state.business.branding);
            }
            const bundle = await fetchDashboardBundle(state.business.id);
            Object.assign(state, bundle);
            renderShell();
        } catch (err) {
            showToast(err.message || 'Error al cargar datos del negocio.', 'error');
        }
    };

    const renderShell = () => {
        const logoUrl = sanitizeUrl(state.business.branding?.logoUrl, '');
        const publicUrl = buildPublicBookingUrl(state.business.slug);
        const navItems = [
            { id: 'appointments', label: 'Citas y Agenda', ic: 'calendar' },
            { id: 'clients', label: 'Clientes (CRM)', ic: 'users' },
            { id: 'finance', label: 'Finanzas y Nómina', ic: 'dollar' },
            { id: 'settings', label: 'Ajustes y Marca', ic: 'settings' },
        ];

        const statusBadgeMap = {
            active: { text: 'Membresía Activa', cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' },
            trial: { text: 'Prueba Gratuita', cls: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300' },
            past_due: { text: 'Pago Pendiente', cls: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300' },
            suspended: { text: 'Suspendida', cls: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' },
        };
        const mBadge = statusBadgeMap[state.business.membership_status] || statusBadgeMap.trial;

        const activeNavMeta = navItems.find((n) => n.id === state.activeTab) || navItems[0];

        container.innerHTML = `
            <div class="min-h-screen flex flex-col lg:flex-row overflow-x-hidden bg-slate-50 dark:bg-slate-950">
                <!-- Sidebar Desktop -->
                <aside class="hidden lg:flex lg:w-64 lg:sticky lg:top-0 lg:h-screen lg:overflow-y-auto bg-white dark:bg-slate-900 border-r border-slate-200/80 dark:border-slate-800 flex-col justify-between shrink-0">
                    <div class="p-5 space-y-6">
                        <div class="flex items-center gap-3 min-w-0">
                            ${
                                logoUrl
                                    ? `<img src="${escapeHtml(logoUrl)}" alt="Logo" class="w-11 h-11 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0" />`
                                    : `<div class="w-11 h-11 rounded-2xl bg-brand text-white font-display font-bold text-sm flex items-center justify-center shrink-0 shadow-sm">${escapeHtml(state.business.name.slice(0, 2).toUpperCase())}</div>`
                            }
                            <div class="min-w-0">
                                <h1 class="font-display font-bold text-sm text-slate-900 dark:text-white truncate">${escapeHtml(state.business.name)}</h1>
                                <span class="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${mBadge.cls}">${mBadge.text}</span>
                            </div>
                        </div>

                        <div class="space-y-1">
                            <p class="px-3 text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">Panel de Gestión</p>
                            <nav class="flex flex-col gap-1">
                                ${navItems
                                    .map((item) => {
                                        const active = state.activeTab === item.id;
                                        return `
                                        <button type="button" data-dash-nav="${item.id}" class="flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                                            active
                                                ? 'bg-brand text-white shadow-sm'
                                                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                                        }">
                                            ${icon(item.ic, 'w-4 h-4')}
                                            <span>${item.label}</span>
                                        </button>
                                    `;
                                    })
                                    .join('')}
                            </nav>
                        </div>
                    </div>

                    <div class="p-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                        <div class="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 space-y-2">
                            <span class="block text-[10px] font-bold uppercase tracking-wider text-slate-400">Enlace de reservas</span>
                            <p class="text-[11px] font-mono text-slate-600 dark:text-slate-300 truncate">/book/${escapeHtml(state.business.slug)}</p>
                            <div class="flex gap-1.5">
                                <button type="button" data-copy-booking class="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800">
                                    ${icon('copy', 'w-3 h-3')} Copiar
                                </button>
                                <a href="${escapeHtml(publicUrl)}" target="_blank" rel="noopener noreferrer" class="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-brand text-white text-[11px] font-semibold hover:opacity-90">
                                    ${icon('externalLink', 'w-3 h-3')} Abrir
                                </a>
                            </div>
                        </div>
                        <div class="flex items-center justify-between gap-2">
                            ${renderThemeToggleButton()}
                            <button type="button" id="btn-owner-logout" class="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors">
                                ${icon('logout', 'w-4 h-4')}
                                <span>Cerrar sesión</span>
                            </button>
                        </div>
                    </div>
                </aside>

                <!-- Main Content -->
                <div class="flex-1 flex flex-col min-w-0">
                    <!-- Topbar Móvil -->
                    <header class="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-3 px-4 py-3 bg-white/90 dark:bg-slate-900/90 glass-surface border-b border-slate-200/80 dark:border-slate-800">
                        <div class="flex items-center gap-2.5 min-w-0">
                            ${
                                logoUrl
                                    ? `<img src="${escapeHtml(logoUrl)}" alt="Logo" class="w-9 h-9 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0" />`
                                    : `<div class="w-9 h-9 rounded-xl bg-brand text-white font-display font-bold text-xs flex items-center justify-center shrink-0">${escapeHtml(state.business.name.slice(0, 2).toUpperCase())}</div>`
                            }
                            <div class="min-w-0">
                                <div class="font-display font-bold text-sm text-slate-900 dark:text-white truncate">${escapeHtml(state.business.name)}</div>
                                <span class="inline-block px-1.5 py-0.5 rounded-full text-[9px] font-bold ${mBadge.cls}">${mBadge.text}</span>
                            </div>
                        </div>
                        <div class="flex items-center gap-1.5 shrink-0">
                            <button type="button" data-copy-booking class="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300" title="Copiar enlace de reservas">
                                ${icon('copy', 'w-4 h-4')}
                            </button>
                            <a href="${escapeHtml(publicUrl)}" target="_blank" rel="noopener noreferrer" class="p-2 rounded-xl bg-brand text-white" title="Ver portal público">
                                ${icon('externalLink', 'w-4 h-4')}
                            </a>
                            ${renderThemeToggleButton('!p-2')}
                            <button type="button" id="btn-owner-logout-mob" class="p-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40" title="Cerrar sesión">${icon('logout', 'w-4 h-4')}</button>
                        </div>
                    </header>

                    <!-- Topbar Desktop -->
                    <header class="hidden lg:flex sticky top-0 z-20 h-16 px-8 items-center justify-between bg-slate-50/85 dark:bg-slate-950/85 glass-surface border-b border-slate-200/70 dark:border-slate-800/70">
                        <div class="flex items-center gap-2 text-xs text-slate-500">
                            <span>${escapeHtml(state.business.name)}</span>
                            <span>/</span>
                            <span class="font-semibold text-slate-900 dark:text-white">${escapeHtml(activeNavMeta.label)}</span>
                        </div>
                        <div class="flex items-center gap-2.5">
                            <button type="button" data-copy-booking class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                                ${icon('copy', 'w-3.5 h-3.5 text-brand')}
                                <span>Copiar enlace público</span>
                            </button>
                            <a href="${escapeHtml(publicUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-brand text-white text-xs font-semibold hover:opacity-90 transition-opacity shadow-sm">
                                ${icon('externalLink', 'w-3.5 h-3.5')}
                                <span>Ver página de reservas</span>
                            </a>
                        </div>
                    </header>

                    ${
                        state.business.membership_status === 'suspended'
                            ? `<div class="bg-rose-600 text-white px-4 py-2.5 text-xs font-semibold text-center">
                                    Tu suscripción está suspendida temporalmente. Tu página pública de reservas permanecerá pausada hasta regularizar tu membresía.
                               </div>`
                            : ''
                    }

                    <main id="dashboard-module-root" class="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto"></main>
                </div>

                <!-- Barra de navegación inferior fija para Teléfono -->
                <nav class="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-900/95 glass-surface border-t border-slate-200 dark:border-slate-800 px-2 py-1.5 grid grid-cols-4 gap-1 shadow-[0_-8px_24px_rgba(15,23,42,0.06)]">
                    ${[
                        { id: 'appointments', label: 'Citas', ic: 'calendar' },
                        { id: 'clients', label: 'Clientes', ic: 'users' },
                        { id: 'finance', label: 'Finanzas', ic: 'dollar' },
                        { id: 'settings', label: 'Ajustes', ic: 'settings' },
                    ]
                        .map((item) => {
                            const active = state.activeTab === item.id;
                            return `
                            <button type="button" data-dash-nav="${item.id}" class="flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl text-[10px] font-semibold transition-all ${
                                active
                                    ? 'text-brand bg-indigo-50/80 dark:bg-indigo-950/50'
                                    : 'text-slate-500 dark:text-slate-400'
                            }">
                                ${icon(item.ic, 'w-4 h-4')}
                                <span>${item.label}</span>
                            </button>
                        `;
                        })
                        .join('')}
                </nav>
            </div>
        `;

        bindThemeToggleButtons(container);

        container.querySelectorAll('[data-copy-booking]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                await navigator.clipboard?.writeText(publicUrl);
                showToast('Enlace público /book/' + state.business.slug + ' copiado.', 'success');
            });
        });

        container.querySelectorAll('[data-dash-nav]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const nextTab = btn.dataset.dashNav;
                state.activeTab = nextTab;
                window.location.hash = `#/dashboard/${nextTab}`;
                renderShell();
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });
        });

        const handleLogout = async () => {
            await signOutUser();
            navigateTo('/login');
        };
        container.querySelector('#btn-owner-logout')?.addEventListener('click', handleLogout);
        container.querySelector('#btn-owner-logout-mob')?.addEventListener('click', handleLogout);

        const modRoot = container.querySelector('#dashboard-module-root');
        if (state.activeTab === 'appointments') renderAppointmentsModule(modRoot, state, reloadData);
        else if (state.activeTab === 'clients') renderClientsModule(modRoot, state, reloadData);
        else if (state.activeTab === 'finance') renderFinanceModule(modRoot, state, reloadData);
        else if (state.activeTab === 'settings') renderSettingsModule(modRoot, state, reloadData);
        else renderAppointmentsModule(modRoot, state, reloadData);
    };

    await reloadData();
}
