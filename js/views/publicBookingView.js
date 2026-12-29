// ============================================================================
// js/views/publicBookingView.js
// Página pública de reservas (/book/[slug]) con branding dinámico del negocio
// ============================================================================

import { escapeHtml, sanitizeUrl } from '../utils/security.js';
import { icon } from '../utils/icons.js';
import {
    computeAvailableSlots,
    formatDateES,
    formatMoney,
    formatTime12h,
    getTodayISO,
} from '../utils/formatters.js';
import { fetchPublicBookingContext, submitPublicBooking } from '../services/bookingService.js';
import { applyBusinessBranding, resetDefaultBranding } from '../utils/theme.js';
import { bindThemeToggleButtons, renderThemeToggleButton, showToast } from '../utils/ui.js';
import { navigateTo } from '../router.js';

export async function renderPublicBookingView(container, slug) {
    container.innerHTML = `
        <div class="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
            <div class="flex flex-col items-center gap-3 text-slate-500">
                <div class="w-8 h-8 rounded-full border-2 border-indigo-600 border-t-transparent animate-spin"></div>
                <p class="text-sm font-medium">Cargando portal de reservas...</p>
            </div>
        </div>
    `;

    let ctx;
    try {
        ctx = await fetchPublicBookingContext(slug);
    } catch (err) {
        resetDefaultBranding();
        container.innerHTML = renderErrorState('No pudimos cargar este negocio', err.message || 'Verifica tu conexión o configuración de Supabase.');
        bindBackHome(container);
        return;
    }

    if (!ctx?.found) {
        resetDefaultBranding();
        container.innerHTML = renderErrorState('Negocio no encontrado', `No existe ningún negocio registrado con el enlace "/book/${slug}".`);
        bindBackHome(container);
        return;
    }

    const biz = ctx.business;
    applyBusinessBranding(biz.branding);

    if (!ctx.available) {
        container.innerHTML = renderErrorState(
            `${biz.name} no acepta reservas en este momento`,
            'Este establecimiento se encuentra temporalmente pausado o inactivo.'
        );
        bindBackHome(container);
        return;
    }

    const state = {
        ctx,
        selectedServiceId: ctx.services?.[0]?.id || null,
        selectedWorkerId: null, // null = cualquier disponible
        selectedDate: getFirstOpenDateISO(biz.schedule),
        selectedTime: null,
        confirmation: null,
    };

    const renderPage = () => {
        const services = state.ctx.services || [];
        const workers = state.ctx.workers || [];
        const selectedService = services.find((s) => s.id === state.selectedServiceId) || null;
        const selectedWorker = workers.find((w) => w.id === state.selectedWorkerId) || null;
        const slots = selectedService
            ? computeAvailableSlots({
                  dateStr: state.selectedDate,
                  durationMinutes: selectedService.duration_minutes,
                  schedule: biz.schedule,
                  busySlots: state.ctx.busy_slots || [],
                  workers,
                  selectedWorkerId: state.selectedWorkerId,
              })
            : [];

        if (state.selectedTime && !slots.some((s) => s.hhmm === state.selectedTime)) {
            state.selectedTime = null;
        }

        const bannerUrl = sanitizeUrl(biz.branding?.bannerUrl, '');
        const logoUrl = sanitizeUrl(biz.branding?.logoUrl, '');

        container.innerHTML = `
            <div class="min-h-screen bg-slate-50 dark:bg-slate-950 pb-16">
                <!-- Portada / Hero del Negocio -->
                <header class="relative">
                    <div class="h-44 sm:h-56 w-full overflow-hidden relative bg-slate-900">
                        ${
                            bannerUrl
                                ? `<img src="${escapeHtml(bannerUrl)}" alt="Portada de ${escapeHtml(biz.name)}" class="w-full h-full object-cover opacity-85" />`
                                : `<div class="w-full h-full bg-brand opacity-90"></div>`
                        }
                        <div class="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/25 to-transparent"></div>
                        <div class="absolute top-4 right-4 flex items-center gap-2">
                            ${renderThemeToggleButton('!bg-white/90 dark:!bg-slate-900/90 !border-white/20')}
                        </div>
                    </div>

                    <div class="max-w-5xl mx-auto px-4 sm:px-6 -mt-12 relative z-10">
                        <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-soft flex flex-col sm:flex-row sm:items-center gap-4 justify-between">
                            <div class="flex items-center gap-4">
                                ${
                                    logoUrl
                                        ? `<img src="${escapeHtml(logoUrl)}" alt="Logo ${escapeHtml(biz.name)}" class="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 bg-white shrink-0" />`
                                        : `<div class="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-brand text-white font-display font-bold text-2xl flex items-center justify-center shrink-0 shadow-md">${escapeHtml(biz.name.slice(0, 2).toUpperCase())}</div>`
                                }
                                <div>
                                    <h1 class="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
                                        ${escapeHtml(biz.name)}
                                    </h1>
                                    <p class="text-sm text-slate-500 dark:text-slate-400 mt-0.5">${escapeHtml(biz.tagline || 'Reserva tu cita en línea')}</p>
                                    <div class="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs text-slate-500 dark:text-slate-400">
                                        ${biz.address ? `<span class="inline-flex items-center gap-1">${icon('mapPin', 'w-3.5 h-3.5 text-brand')} ${escapeHtml(biz.address)}</span>` : ''}
                                        ${biz.phone ? `<span class="inline-flex items-center gap-1">${icon('phone', 'w-3.5 h-3.5 text-brand')} ${escapeHtml(biz.phone)}</span>` : ''}
                                    </div>
                                </div>
                            </div>
                            <span class="inline-flex items-center self-start sm:self-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/50">
                                <span class="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                                Agenda abierta
                            </span>
                        </div>
                    </div>
                </header>

                <main class="max-w-5xl mx-auto px-4 sm:px-6 mt-8">
                    ${
                        state.confirmation
                            ? renderConfirmationCard(state.confirmation, biz)
                            : `
                        <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                            <!-- Columna Izquierda: Pasos interactivos -->
                            <div class="lg:col-span-2 space-y-6">
                                <!-- PASO 1: Servicios -->
                                <section class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-soft">
                                    <div class="flex items-center justify-between mb-4">
                                        <h2 class="font-display font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
                                            <span class="w-6 h-6 rounded-full bg-brand text-white text-xs flex items-center justify-center font-bold">1</span>
                                            Selecciona un servicio
                                        </h2>
                                        <span class="text-xs text-slate-400">${services.length} disponibles</span>
                                    </div>

                                    ${
                                        services.length === 0
                                            ? `<p class="text-sm text-slate-500 py-6 text-center">Este negocio aún no ha publicado servicios.</p>`
                                            : `<div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                                ${services
                                                    .map((s) => {
                                                        const active = s.id === state.selectedServiceId;
                                                        const img = sanitizeUrl(s.image_url, '');
                                                        return `
                                                        <button type="button" data-pick-service="${escapeHtml(s.id)}" class="text-left group rounded-2xl border p-3.5 transition-all flex gap-3.5 items-start ${
                                                            active
                                                                ? 'border-brand ring-2 ring-indigo-500/20 bg-indigo-50/40 dark:bg-indigo-950/20'
                                                                : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                                                        }">
                                                            ${
                                                                img
                                                                    ? `<img src="${escapeHtml(img)}" alt="${escapeHtml(s.name)}" class="w-16 h-16 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700" />`
                                                                    : `<div class="w-16 h-16 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">${icon('sparkles', 'w-5 h-5')}</div>`
                                                            }
                                                            <div class="flex-1 min-w-0">
                                                                <div class="flex items-start justify-between gap-2">
                                                                    <p class="font-semibold text-sm text-slate-900 dark:text-white truncate">${escapeHtml(s.name)}</p>
                                                                    <span class="text-sm font-bold text-brand shrink-0">${formatMoney(s.price, biz.currency)}</span>
                                                                </div>
                                                                <p class="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">${escapeHtml(s.description || s.category)}</p>
                                                                <div class="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                                                    ${icon('clock', 'w-3 h-3')}
                                                                    <span>${Number(s.duration_minutes)} min</span>
                                                                </div>
                                                            </div>
                                                        </button>
                                                    `;
                                                    })
                                                    .join('')}
                                            </div>`
                                    }
                                </section>

                                <!-- PASO 2: Trabajador -->
                                ${
                                    workers.length > 0
                                        ? `
                                    <section class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-soft">
                                        <h2 class="font-display font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2 mb-4">
                                            <span class="w-6 h-6 rounded-full bg-brand text-white text-xs flex items-center justify-center font-bold">2</span>
                                            Elige especialista
                                        </h2>
                                        <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
                                            <button type="button" data-pick-worker="" class="p-3.5 rounded-2xl border text-left transition-all flex flex-col items-center text-center gap-2 ${
                                                state.selectedWorkerId === null
                                                    ? 'border-brand ring-2 ring-indigo-500/20 bg-indigo-50/40 dark:bg-indigo-950/20'
                                                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                                            }">
                                                <div class="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-brand">
                                                    ${icon('users', 'w-5 h-5')}
                                                </div>
                                                <div>
                                                    <p class="text-xs font-bold text-slate-900 dark:text-white">Cualquier disponible</p>
                                                    <p class="text-[11px] text-slate-500">Asignación rápida</p>
                                                </div>
                                            </button>
                                            ${workers
                                                .map((w) => {
                                                    const active = w.id === state.selectedWorkerId;
                                                    const avatar = sanitizeUrl(w.avatar_url, '');
                                                    return `
                                                    <button type="button" data-pick-worker="${escapeHtml(w.id)}" class="p-3.5 rounded-2xl border text-left transition-all flex flex-col items-center text-center gap-2 ${
                                                        active
                                                            ? 'border-brand ring-2 ring-indigo-500/20 bg-indigo-50/40 dark:bg-indigo-950/20'
                                                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                                                    }">
                                                        ${
                                                            avatar
                                                                ? `<img src="${escapeHtml(avatar)}" alt="${escapeHtml(w.display_name)}" class="w-12 h-12 rounded-full object-cover border border-slate-200 dark:border-slate-700" />`
                                                                : `<div class="w-12 h-12 rounded-full bg-brand text-white text-sm font-bold flex items-center justify-center">${escapeHtml(w.display_name.slice(0, 2).toUpperCase())}</div>`
                                                        }
                                                        <div class="min-w-0 w-full">
                                                            <p class="text-xs font-bold text-slate-900 dark:text-white truncate">${escapeHtml(w.display_name)}</p>
                                                            <p class="text-[11px] text-slate-500 truncate">${escapeHtml(w.specialty || 'Especialista')}</p>
                                                        </div>
                                                    </button>
                                                `;
                                                })
                                                .join('')}
                                        </div>
                                    </section>
                                `
                                        : ''
                                }

                                <!-- PASO 3: Calendario y Hora -->
                                <section class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-soft">
                                    <h2 class="font-display font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2 mb-4">
                                        <span class="w-6 h-6 rounded-full bg-brand text-white text-xs flex items-center justify-center font-bold">${workers.length > 0 ? '3' : '2'}</span>
                                        Fecha y hora disponible
                                    </h2>

                                    <!-- Tira de días próximos -->
                                    <div class="flex gap-2 overflow-x-auto pb-2 mb-5">
                                        ${renderUpcomingDaysButtons(biz.schedule, state.selectedDate)}
                                    </div>

                                    <!-- Selector manual de fecha -->
                                    <div class="flex items-center justify-between gap-3 mb-4">
                                        <span class="text-xs font-semibold text-slate-600 dark:text-slate-300">
                                            Horarios para <span class="text-brand">${escapeHtml(formatDateES(state.selectedDate))}</span>
                                        </span>
                                        <input type="date" id="pub-date-picker" min="${getTodayISO()}" value="${escapeHtml(state.selectedDate)}" class="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium" />
                                    </div>

                                    ${
                                        slots.length === 0
                                            ? `<div class="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/50 text-center text-sm text-slate-500 dark:text-slate-400">
                                                    No hay bloques disponibles para esta fecha. Prueba seleccionando otro día.
                                               </div>`
                                            : `<div class="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                                                ${slots
                                                    .map((slot) => {
                                                        const active = state.selectedTime === slot.hhmm;
                                                        return `
                                                        <button type="button" data-pick-time="${escapeHtml(slot.hhmm)}" class="py-2.5 px-2 rounded-xl text-xs font-semibold border transition-all ${
                                                            active
                                                                ? 'bg-brand text-white border-brand shadow-sm'
                                                                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-brand'
                                                        }">
                                                            ${escapeHtml(slot.label)}
                                                        </button>
                                                    `;
                                                    })
                                                    .join('')}
                                            </div>`
                                    }
                                </section>
                            </div>

                            <!-- Columna Derecha: Resumen & Formulario del Cliente -->
                            <aside class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-soft lg:sticky lg:top-6">
                                <h2 class="font-display font-bold text-lg text-slate-900 dark:text-white mb-4">Confirmar reserva</h2>

                                <div class="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 space-y-2.5 text-xs mb-5">
                                    <div class="flex justify-between gap-2">
                                        <span class="text-slate-500">Servicio</span>
                                        <span class="font-semibold text-slate-900 dark:text-white text-right">${escapeHtml(selectedService?.name || 'Por elegir')}</span>
                                    </div>
                                    <div class="flex justify-between gap-2">
                                        <span class="text-slate-500">Especialista</span>
                                        <span class="font-semibold text-slate-900 dark:text-white text-right">${escapeHtml(selectedWorker?.display_name || 'Cualquier disponible')}</span>
                                    </div>
                                    <div class="flex justify-between gap-2">
                                        <span class="text-slate-500">Fecha</span>
                                        <span class="font-semibold text-slate-900 dark:text-white text-right">${escapeHtml(formatDateES(state.selectedDate))}</span>
                                    </div>
                                    <div class="flex justify-between gap-2">
                                        <span class="text-slate-500">Hora</span>
                                        <span class="font-semibold text-brand text-right">${state.selectedTime ? escapeHtml(formatTime12h(state.selectedTime)) : 'Elige un bloque'}</span>
                                    </div>
                                    <div class="pt-2 border-t border-slate-200 dark:border-slate-700 flex justify-between items-center">
                                        <span class="font-semibold text-slate-700 dark:text-slate-300">Total estimado</span>
                                        <span class="text-base font-extrabold text-slate-900 dark:text-white">${selectedService ? formatMoney(selectedService.price, biz.currency) : '—'}</span>
                                    </div>
                                </div>

                                <form id="public-booking-form" class="space-y-3.5">
                                    <div>
                                        <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Tu nombre completo</label>
                                        <input type="text" name="clientName" required placeholder="Ej. Sofía Martínez" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                                    </div>
                                    <div>
                                        <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Correo electrónico</label>
                                        <input type="email" name="clientEmail" required placeholder="sofia@correo.com" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                                    </div>
                                    <div>
                                        <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Teléfono / WhatsApp</label>
                                        <input type="tel" name="clientPhone" required placeholder="+58 412 1234567" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                                    </div>
                                    <div>
                                        <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Notas (opcional)</label>
                                        <textarea name="notes" rows="2" placeholder="Preferencias o comentarios..." class="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"></textarea>
                                    </div>
                                    <button type="submit" id="btn-confirm-booking" ${!selectedService || !state.selectedTime ? 'disabled' : ''} class="w-full py-3.5 rounded-xl bg-brand text-white text-sm font-bold shadow-md hover:opacity-95 disabled:opacity-45 disabled:cursor-not-allowed transition-all">
                                        Agendar mi cita
                                    </button>
                                </form>
                            </aside>
                        </div>
                    `
                    }
                </main>
            </div>
        `;

        bindThemeToggleButtons(container);

        if (state.confirmation) {
            container.querySelector('#btn-book-another')?.addEventListener('click', async () => {
                state.confirmation = null;
                state.selectedTime = null;
                state.ctx = await fetchPublicBookingContext(slug);
                renderPage();
            });
            return;
        }

        container.querySelectorAll('[data-pick-service]').forEach((btn) => {
            btn.addEventListener('click', () => {
                state.selectedServiceId = btn.dataset.pickService;
                renderPage();
            });
        });

        container.querySelectorAll('[data-pick-worker]').forEach((btn) => {
            btn.addEventListener('click', () => {
                state.selectedWorkerId = btn.dataset.pickWorker || null;
                renderPage();
            });
        });

        container.querySelectorAll('[data-pick-date]').forEach((btn) => {
            btn.addEventListener('click', () => {
                state.selectedDate = btn.dataset.pickDate;
                state.selectedTime = null;
                renderPage();
            });
        });

        container.querySelector('#pub-date-picker')?.addEventListener('change', (e) => {
            if (e.target.value) {
                state.selectedDate = e.target.value;
                state.selectedTime = null;
                renderPage();
            }
        });

        container.querySelectorAll('[data-pick-time]').forEach((btn) => {
            btn.addEventListener('click', () => {
                state.selectedTime = btn.dataset.pickTime;
                renderPage();
            });
        });

        const form = container.querySelector('#public-booking-form');
        form?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = container.querySelector('#btn-confirm-booking');
            const fd = new FormData(form);
            btn.disabled = true;
            btn.textContent = 'Confirmando reserva...';

            try {
                const res = await submitPublicBooking({
                    slug: biz.slug,
                    serviceId: state.selectedServiceId,
                    workerId: state.selectedWorkerId,
                    dateStr: state.selectedDate,
                    startTime: state.selectedTime,
                    clientName: fd.get('clientName'),
                    clientEmail: fd.get('clientEmail'),
                    clientPhone: fd.get('clientPhone'),
                    notes: fd.get('notes'),
                });
                state.confirmation = res;
                showToast('¡Cita agendada con éxito!', 'success');
                renderPage();
            } catch (err) {
                showToast(err.message || 'No se pudo completar la reserva.', 'error');
                btn.disabled = false;
                btn.textContent = 'Agendar mi cita';
            }
        });
    };

    renderPage();
}

function getFirstOpenDateISO(schedule = {}) {
    const base = new Date();
    for (let i = 0; i < 14; i++) {
        const dt = new Date(base);
        dt.setDate(base.getDate() + i);
        const dow = String(dt.getDay());
        if (schedule[dow]?.active) {
            const y = dt.getFullYear();
            const m = String(dt.getMonth() + 1).padStart(2, '0');
            const d = String(dt.getDate()).padStart(2, '0');
            return `${y}-${m}-${d}`;
        }
    }
    return getTodayISO();
}

function renderUpcomingDaysButtons(schedule = {}, selectedDate) {
    const base = new Date();
    const out = [];
    for (let i = 0; i < 14; i++) {
        const dt = new Date(base);
        dt.setDate(base.getDate() + i);
        const y = dt.getFullYear();
        const m = String(dt.getMonth() + 1).padStart(2, '0');
        const d = String(dt.getDate()).padStart(2, '0');
        const iso = `${y}-${m}-${d}`;
        const dow = String(dt.getDay());
        const isOpen = Boolean(schedule[dow]?.active);
        const active = iso === selectedDate;
        const dayShort = dt.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '');
        const monthShort = dt.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '');

        out.push(`
            <button type="button" data-pick-date="${iso}" ${!isOpen ? 'disabled' : ''} class="min-w-[68px] px-3 py-2.5 rounded-2xl border text-center transition-all shrink-0 ${
                active
                    ? 'bg-brand text-white border-brand shadow-sm'
                    : isOpen
                    ? 'border-slate-200 dark:border-slate-700 hover:border-brand bg-white dark:bg-slate-900'
                    : 'border-slate-100 dark:border-slate-800/60 opacity-40 cursor-not-allowed'
            }">
                <div class="text-[10px] uppercase font-bold tracking-wider opacity-80">${escapeHtml(dayShort)}</div>
                <div class="text-base font-extrabold leading-tight my-0.5">${d}</div>
                <div class="text-[10px] opacity-75">${escapeHtml(monthShort)}</div>
            </button>
        `);
    }
    return out.join('');
}

function renderConfirmationCard(conf, biz) {
    return `
        <div class="max-w-lg mx-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center shadow-soft animate-pop-in">
            <div class="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-4">
                ${icon('checkCircle', 'w-8 h-8')}
            </div>
            <span class="inline-block px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 font-mono text-xs font-bold text-slate-700 dark:text-slate-200 mb-3">
                Código #${escapeHtml(conf.booking_code)}
            </span>
            <h2 class="font-display text-2xl font-extrabold text-slate-900 dark:text-white">¡Tu cita está confirmada!</h2>
            <p class="text-sm text-slate-500 dark:text-slate-400 mt-1">Te esperamos en ${escapeHtml(biz.name)}.</p>

            <div class="mt-6 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 text-left space-y-2.5 text-sm">
                <div class="flex justify-between"><span class="text-slate-500">Servicio</span><strong class="text-slate-900 dark:text-white">${escapeHtml(conf.service_name)}</strong></div>
                <div class="flex justify-between"><span class="text-slate-500">Especialista</span><strong class="text-slate-900 dark:text-white">${escapeHtml(conf.worker_name)}</strong></div>
                <div class="flex justify-between"><span class="text-slate-500">Fecha</span><strong class="text-slate-900 dark:text-white">${escapeHtml(formatDateES(conf.appointment_date))}</strong></div>
                <div class="flex justify-between"><span class="text-slate-500">Hora</span><strong class="text-brand">${escapeHtml(formatTime12h(conf.start_time))}</strong></div>
                <div class="flex justify-between pt-2 border-t border-slate-200 dark:border-slate-700"><span class="text-slate-500">Valor</span><strong class="text-slate-900 dark:text-white">${formatMoney(conf.service_price, conf.currency)}</strong></div>
            </div>

            <button type="button" id="btn-book-another" class="mt-6 w-full py-3 rounded-xl bg-brand text-white text-sm font-semibold hover:opacity-95 transition-opacity">
                Agendar otra cita
            </button>
        </div>
    `;
}

function renderErrorState(title, msg) {
    return `
        <div class="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6">
            <div class="max-w-md w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center shadow-soft">
                <div class="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 mx-auto flex items-center justify-center mb-4">
                    ${icon('alert', 'w-6 h-6')}
                </div>
                <h1 class="font-display text-xl font-bold text-slate-900 dark:text-white">${escapeHtml(title)}</h1>
                <p class="text-sm text-slate-500 dark:text-slate-400 mt-2">${escapeHtml(msg)}</p>
                <button type="button" id="err-back-home" class="mt-6 px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold">
                    Volver al inicio
                </button>
            </div>
        </div>
    `;
}

function bindBackHome(container) {
    container.querySelector('#err-back-home')?.addEventListener('click', () => navigateTo('/'));
}
