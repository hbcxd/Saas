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

        container.innerHTML = `
            <div class="min-h-screen flex flex-col lg:flex-row bg-slate-50 dark:bg-slate-950">
                <!-- Sidebar -->
                <aside class="w-full lg:w-68 lg:min-h-screen bg-white dark:bg-slate-900 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col justify-between shrink-0">
                    <div class="p-4 sm:p-5 space-y-5">
                        <div class="flex items-center justify-between gap-3">
                            <div class="flex items-center gap-3 min-w-0">
                                ${
                                    logoUrl
                                        ? `<img src="${escapeHtml(logoUrl)}" alt="Logo" class="w-10 h-10 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0" />`
                                        : `<div class="w-10 h-10 rounded-xl bg-brand text-white font-display font-bold text-sm flex items-center justify-center shrink-0">${escapeHtml(state.business.name.slice(0, 2).toUpperCase())}</div>`
                                }
                                <div class="min-w-0">
                                    <h1 class="font-display font-bold text-sm text-slate-900 dark:text-white truncate">${escapeHtml(state.business.name)}</h1>
                                    <span class="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[10px] font-bold ${mBadge.cls}">${mBadge.text}</span>
                                </div>
                            </div>
                        </div>

                        <nav class="flex lg:flex-col gap-1.5 overflow-x-auto pb-1 lg:pb-0">
                            ${navItems
                                .map((item) => {
                                    const active = state.activeTab === item.id;
                                    return `
                                    <button type="button" data-dash-nav="${item.id}" class="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all ${
                                        active
                                            ? 'bg-brand text-white shadow-sm'
                                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                    }">
                                        ${icon(item.ic, 'w-4 h-4')}
                                        <span>${item.label}</span>
                                    </button>
                                `;
                                })
                                .join('')}
                        </nav>
                    </div>

                    <div class="hidden lg:block p-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                        <a href="${escapeHtml(publicUrl)}" target="_blank" rel="noopener noreferrer" class="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors">
                            ${icon('externalLink', 'w-3.5 h-3.5 text-brand')}
                            <span>Abrir portal /book/${escapeHtml(state.business.slug)}</span>
                        </a>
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
                    <!-- Topbar móvil / acciones -->
                    <header class="lg:hidden flex items-center justify-between gap-2 px-4 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                        <a href="${escapeHtml(publicUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 text-xs font-semibold text-brand">
                            ${icon('externalLink', 'w-3.5 h-3.5')}
                            <span>/book/${escapeHtml(state.business.slug)}</span>
                        </a>
                        <div class="flex items-center gap-2">
                            ${renderThemeToggleButton('!p-2')}
                            <button type="button" id="btn-owner-logout-mob" class="p-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40">${icon('logout', 'w-4 h-4')}</button>
                        </div>
                    </header>

                    ${
                        state.business.membership_status === 'suspended'
                            ? `<div class="bg-rose-600 text-white px-4 py-2.5 text-xs font-semibold text-center">
                                    Tu suscripción está suspendida temporalmente. Tu página pública de reservas permanecerá pausada hasta regularizar tu membresía.
                               </div>`
                            : ''
                    }

                    <main id="dashboard-module-root" class="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto"></main>
                </div>
            </div>
        `;

        bindThemeToggleButtons(container);

        container.querySelectorAll('[data-dash-nav]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const nextTab = btn.dataset.dashNav;
                state.activeTab = nextTab;
                window.location.hash = `#/dashboard/${nextTab}`;
                renderShell();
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
