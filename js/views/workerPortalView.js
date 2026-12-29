// ============================================================================
// js/views/workerPortalView.js
// Portal exclusivo del Trabajador: solo visualiza sus propias citas
// sincronizadas en calendario y alineadas con el branding del negocio
// ============================================================================

import { escapeHtml, sanitizeUrl } from '../utils/security.js';
import { icon } from '../utils/icons.js';
import { formatDateES, formatMoney, formatTime12h, getTodayISO } from '../utils/formatters.js';
import { fetchWorkerPortalContext } from '../services/dashboardService.js';
import { signOutUser } from '../services/authService.js';
import { applyBusinessBranding } from '../utils/theme.js';
import { bindThemeToggleButtons, renderThemeToggleButton, showToast } from '../utils/ui.js';
import { navigateTo } from '../router.js';

export async function renderWorkerPortalView(container) {
    container.innerHTML = `
        <div class="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
            <div class="flex flex-col items-center gap-3 text-slate-500">
                <div class="w-8 h-8 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin"></div>
                <p class="text-sm font-medium">Cargando tu agenda personal...</p>
            </div>
        </div>
    `;

    let ctx;
    try {
        ctx = await fetchWorkerPortalContext();
    } catch (err) {
        showToast(err.message || 'No se pudo cargar tu portal.', 'error');
        container.innerHTML = `<div class="p-10 text-center text-sm text-rose-500">${escapeHtml(err.message)}</div>`;
        return;
    }

    const { business, worker, appointments } = ctx;
    applyBusinessBranding(business.branding);

    let refDate = getTodayISO();

    const render = () => {
        const logoUrl = sanitizeUrl(business.branding?.logoUrl, '');
        const avatarUrl = sanitizeUrl(worker.avatar_url, '');

        const [ry, rm, rd] = refDate.split('-').map(Number);
        const refDt = new Date(ry, rm - 1, rd);
        const dow = refDt.getDay();
        const diffToMon = dow === 0 ? -6 : 1 - dow;
        const monday = new Date(refDt);
        monday.setDate(refDt.getDate() + diffToMon);

        const weekDays = [];
        for (let i = 0; i < 7; i++) {
            const dt = new Date(monday);
            dt.setDate(monday.getDate() + i);
            const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
            weekDays.push({
                iso,
                label: dt.toLocaleDateString('es-ES', { weekday: 'short', day: '2-digit' }),
                items: appointments.filter((a) => a.appointment_date === iso),
            });
        }

        const upcoming = appointments.filter((a) => a.appointment_date >= getTodayISO() && a.status !== 'cancelled');

        container.innerHTML = `
            <div class="min-h-screen bg-slate-50 dark:bg-slate-950 pb-12">
                <!-- Header con Branding del Negocio -->
                <header class="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-20">
                    <div class="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
                        <div class="flex items-center gap-3 min-w-0">
                            ${
                                logoUrl
                                    ? `<img src="${escapeHtml(logoUrl)}" alt="Logo" class="w-9 h-9 rounded-xl object-cover border border-slate-200 dark:border-slate-700" />`
                                    : `<div class="w-9 h-9 rounded-xl bg-brand text-white font-display font-bold text-xs flex items-center justify-center">${escapeHtml(business.name.slice(0, 2).toUpperCase())}</div>`
                            }
                            <div class="min-w-0">
                                <h1 class="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">${escapeHtml(business.name)}</h1>
                                <p class="text-[11px] text-brand font-semibold">Portal del Trabajador</p>
                            </div>
                        </div>

                        <div class="flex items-center gap-2.5">
                            <div class="hidden sm:flex items-center gap-2 pr-2 border-r border-slate-200 dark:border-slate-800">
                                ${
                                    avatarUrl
                                        ? `<img src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(worker.display_name)}" class="w-8 h-8 rounded-full object-cover" />`
                                        : `<div class="w-8 h-8 rounded-full bg-brand text-white text-xs font-bold flex items-center justify-center">${escapeHtml(worker.display_name.slice(0, 2).toUpperCase())}</div>`
                                }
                                <div class="text-xs">
                                    <div class="font-bold text-slate-900 dark:text-white">${escapeHtml(worker.display_name)}</div>
                                    <div class="text-[10px] text-slate-500">${escapeHtml(worker.specialty)}</div>
                                </div>
                            </div>
                            ${renderThemeToggleButton()}
                            <button type="button" id="btn-worker-refresh" class="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800" title="Sincronizar agenda">
                                ${icon('refresh', 'w-4 h-4')}
                            </button>
                            <button type="button" id="btn-worker-logout" class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40">
                                ${icon('logout', 'w-4 h-4')}
                                <span class="hidden sm:inline">Salir</span>
                            </button>
                        </div>
                    </div>
                </header>

                <main class="max-w-6xl mx-auto px-4 sm:px-6 mt-6 space-y-6 animate-fade-up">
                    <!-- Resumen -->
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-soft">
                            <span class="text-xs font-semibold text-slate-500">Citas próximas</span>
                            <div class="mt-2 font-display text-2xl font-extrabold text-brand">${upcoming.length}</div>
                        </div>
                        <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-soft">
                            <span class="text-xs font-semibold text-slate-500">Citas para hoy</span>
                            <div class="mt-2 font-display text-2xl font-extrabold text-slate-900 dark:text-white">${appointments.filter((a) => a.appointment_date === getTodayISO() && a.status !== 'cancelled').length}</div>
                        </div>
                        <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-soft">
                            <span class="text-xs font-semibold text-slate-500">Tu tarifa de comisión</span>
                            <div class="mt-2 font-display text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">${Number(worker.commission_rate)}%</div>
                        </div>
                    </div>

                    <!-- Calendario semanal sincronizado -->
                    <section class="space-y-3">
                        <div class="flex flex-wrap items-center justify-between gap-3">
                            <h2 class="font-display text-lg font-bold text-slate-900 dark:text-white">Mi Calendario Semanal</h2>
                            <input type="date" id="worker-cal-date" value="${escapeHtml(refDate)}" class="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold" />
                        </div>

                        <div class="grid grid-cols-1 md:grid-cols-7 gap-3">
                            ${weekDays
                                .map((day) => {
                                    const isToday = day.iso === getTodayISO();
                                    return `
                                    <div class="bg-white dark:bg-slate-900 border ${isToday ? 'border-brand ring-1 ring-indigo-500/30' : 'border-slate-200 dark:border-slate-800'} rounded-2xl p-3 min-h-[210px] flex flex-col">
                                        <div class="flex items-center justify-between pb-2 mb-2 border-b border-slate-100 dark:border-slate-800">
                                            <span class="text-xs font-bold uppercase ${isToday ? 'text-brand' : 'text-slate-600 dark:text-slate-300'}">${escapeHtml(day.label)}</span>
                                            <span class="text-[11px] font-semibold text-slate-400">${day.items.length}</span>
                                        </div>
                                        <div class="space-y-2 flex-1">
                                            ${
                                                day.items.length === 0
                                                    ? `<p class="text-[11px] text-slate-400 text-center py-6">Sin citas</p>`
                                                    : day.items
                                                          .map(
                                                              (a) => `
                                                        <div class="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700 text-xs space-y-1">
                                                            <div class="font-bold text-brand">${escapeHtml(formatTime12h(a.start_time))}</div>
                                                            <div class="font-semibold text-slate-900 dark:text-white truncate">${escapeHtml(a.client_name)}</div>
                                                            <div class="text-[11px] text-slate-500 truncate">${escapeHtml(a.service_name)}</div>
                                                            <div class="text-[10px] uppercase font-bold text-slate-400">${escapeHtml(a.status)}</div>
                                                        </div>
                                                    `
                                                          )
                                                          .join('')
                                            }
                                        </div>
                                    </div>
                                `;
                                })
                                .join('')}
                        </div>
                    </section>

                    <!-- Próximas citas detalladas -->
                    <section class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-soft overflow-hidden">
                        <div class="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                            <h3 class="font-display font-bold text-base text-slate-900 dark:text-white">Listado de mis citas asignadas</h3>
                        </div>
                        ${
                            appointments.length === 0
                                ? `<p class="p-8 text-center text-sm text-slate-500">Aún no tienes citas asignadas.</p>`
                                : `<div class="divide-y divide-slate-100 dark:divide-slate-800">
                                    ${appointments
                                        .map(
                                            (a) => `
                                        <div class="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
                                            <div>
                                                <span class="font-bold text-slate-900 dark:text-white">${escapeHtml(a.client_name)}</span>
                                                <span class="text-slate-400 mx-1.5">·</span>
                                                <span class="text-slate-600 dark:text-slate-300">${escapeHtml(a.service_name)}</span>
                                                ${a.notes ? `<p class="text-xs text-slate-500 mt-0.5">Nota: ${escapeHtml(a.notes)}</p>` : ''}
                                            </div>
                                            <div class="flex items-center gap-4 text-xs">
                                                <span class="text-slate-500">${escapeHtml(formatDateES(a.appointment_date))} · <strong class="text-brand">${escapeHtml(formatTime12h(a.start_time))}</strong></span>
                                                <span class="font-bold text-emerald-600 dark:text-emerald-400">${formatMoney(a.commission_amount, business.currency)}</span>
                                            </div>
                                        </div>
                                    `
                                        )
                                        .join('')}
                                </div>`
                        }
                    </section>
                </main>
            </div>
        `;

        bindThemeToggleButtons(container);

        container.querySelector('#worker-cal-date')?.addEventListener('change', (e) => {
            if (e.target.value) {
                refDate = e.target.value;
                render();
            }
        });

        container.querySelector('#btn-worker-refresh')?.addEventListener('click', () => {
            renderWorkerPortalView(container);
        });

        container.querySelector('#btn-worker-logout')?.addEventListener('click', async () => {
            await signOutUser();
            navigateTo('/login');
        });
    };

    render();
}
