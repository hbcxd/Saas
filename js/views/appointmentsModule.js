// ============================================================================
// js/views/appointmentsModule.js
// Gestión de Citas: Vista Calendario semanal/mensual + Lista con filtros
// ============================================================================

import { escapeHtml } from '../utils/security.js';
import { icon } from '../utils/icons.js';
import { formatDateES, formatMoney, formatTime12h, getTodayISO } from '../utils/formatters.js';
import { changeAppointmentStatus, createOwnerAppointment } from '../services/dashboardService.js';
import { closeModal, openModal, showToast } from '../utils/ui.js';

const STATUS_BADGES = {
    pending: { label: 'Pendiente', cls: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border-amber-200 dark:border-amber-800/60' },
    confirmed: { label: 'Confirmada', cls: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border-sky-200 dark:border-sky-800/60' },
    completed: { label: 'Completada', cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60' },
    cancelled: { label: 'Cancelada', cls: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border-rose-200 dark:border-rose-800/60' },
};

export function renderAppointmentsModule(container, state, reloadData) {
    const ui = state.appointmentsUi || {
        viewMode: 'list', // 'list' | 'calendar'
        period: 'week',   // 'day' | 'week' | 'month' | 'all'
        status: 'all',
        serviceId: 'all',
        refDate: getTodayISO(),
    };
    state.appointmentsUi = ui;

    const filtered = filterAppointments(state.appointments, ui);
    const workersMap = new Map(state.workers.map((w) => [w.id, w]));
    const todayISO = getTodayISO();
    const todayCount = state.appointments.filter((a) => a.appointment_date === todayISO && a.status !== 'cancelled').length;
    const pendingCount = filtered.filter((a) => a.status === 'pending' || a.status === 'confirmed').length;
    const completedCount = filtered.filter((a) => a.status === 'completed').length;
    const projectedRevenue = filtered
        .filter((a) => a.status !== 'cancelled')
        .reduce((acc, a) => acc + (Number(a.service_price) || 0), 0);

    container.innerHTML = `
        <div class="space-y-5 sm:space-y-6 animate-fade-up">
            <!-- Header + Acciones -->
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 class="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">Gestión de Citas</h2>
                    <p class="text-xs sm:text-sm text-slate-500 dark:text-slate-400">Administra reservas por calendario o lista, filtra y registra ingresos al completar.</p>
                </div>
                <div class="flex items-center gap-2.5 self-start sm:self-auto">
                    <div class="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800">
                        <button type="button" data-view-mode="list" class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${ui.viewMode === 'list' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'}">Lista</button>
                        <button type="button" data-view-mode="calendar" class="px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${ui.viewMode === 'calendar' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'}">Calendario</button>
                    </div>
                    <button type="button" id="btn-new-manual-app" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition-all">
                        ${icon('plus', 'w-4 h-4')}
                        <span>Nueva cita</span>
                    </button>
                </div>
            </div>

            <!-- KPIs rápidos -->
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div class="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-soft">
                    <span class="text-[11px] font-semibold text-slate-500">Para hoy</span>
                    <div class="mt-1 font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">${todayCount}</div>
                </div>
                <div class="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-soft">
                    <span class="text-[11px] font-semibold text-slate-500">Por atender</span>
                    <div class="mt-1 font-display text-xl sm:text-2xl font-extrabold text-amber-600 dark:text-amber-400">${pendingCount}</div>
                </div>
                <div class="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-soft">
                    <span class="text-[11px] font-semibold text-slate-500">Completadas</span>
                    <div class="mt-1 font-display text-xl sm:text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">${completedCount}</div>
                </div>
                <div class="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-2xl p-4 shadow-soft">
                    <span class="text-[11px] font-semibold text-slate-500">Valor del periodo</span>
                    <div class="mt-1 font-display text-xl sm:text-2xl font-extrabold text-brand truncate">${formatMoney(projectedRevenue, state.business.currency)}</div>
                </div>
            </div>

            <!-- Barra de Filtros -->
            <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-4 flex flex-wrap items-center gap-2.5 sm:gap-3 shadow-soft">
                <div class="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 w-full sm:w-auto justify-between sm:justify-start">
                    ${[
                        { id: 'day', label: 'Día' },
                        { id: 'week', label: 'Semana' },
                        { id: 'month', label: 'Mes' },
                        { id: 'all', label: 'Todas' },
                    ]
                        .map(
                            (p) => `
                        <button type="button" data-filter-period="${p.id}" class="flex-1 sm:flex-none px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${ui.period === p.id ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-sm' : 'text-slate-500'}">${p.label}</button>
                    `
                        )
                        .join('')}
                </div>

                <input type="date" id="app-ref-date" value="${escapeHtml(ui.refDate)}" class="flex-1 sm:flex-none px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium" />

                <select id="app-filter-status" class="flex-1 sm:flex-none px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium">
                    <option value="all" ${ui.status === 'all' ? 'selected' : ''}>Todos los estados</option>
                    <option value="pending" ${ui.status === 'pending' ? 'selected' : ''}>Pendiente</option>
                    <option value="confirmed" ${ui.status === 'confirmed' ? 'selected' : ''}>Confirmada</option>
                    <option value="completed" ${ui.status === 'completed' ? 'selected' : ''}>Completada</option>
                    <option value="cancelled" ${ui.status === 'cancelled' ? 'selected' : ''}>Cancelada</option>
                </select>

                <select id="app-filter-service" class="w-full sm:w-auto px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-medium">
                    <option value="all">Todos los servicios</option>
                    ${state.services
                        .map(
                            (s) => `<option value="${escapeHtml(s.id)}" ${ui.serviceId === s.id ? 'selected' : ''}>${escapeHtml(s.name)}</option>`
                        )
                        .join('')}
                </select>

                <span class="ml-auto text-xs font-semibold text-slate-500 hidden sm:inline">${filtered.length} cita(s)</span>
            </div>

            <!-- Contenido Principal: Lista o Calendario -->
            ${
                ui.viewMode === 'calendar'
                    ? renderCalendarGrid(filtered, ui, state.business.currency, workersMap)
                    : renderListTable(filtered, state.business.currency, workersMap)
            }
        </div>
    `;

    container.querySelectorAll('[data-view-mode]').forEach((btn) => {
        btn.addEventListener('click', () => {
            ui.viewMode = btn.dataset.viewMode;
            renderAppointmentsModule(container, state, reloadData);
        });
    });

    container.querySelectorAll('[data-filter-period]').forEach((btn) => {
        btn.addEventListener('click', () => {
            ui.period = btn.dataset.filterPeriod;
            renderAppointmentsModule(container, state, reloadData);
        });
    });

    container.querySelector('#app-ref-date')?.addEventListener('change', (e) => {
        if (e.target.value) {
            ui.refDate = e.target.value;
            renderAppointmentsModule(container, state, reloadData);
        }
    });

    container.querySelector('#app-filter-status')?.addEventListener('change', (e) => {
        ui.status = e.target.value;
        renderAppointmentsModule(container, state, reloadData);
    });

    container.querySelector('#app-filter-service')?.addEventListener('change', (e) => {
        ui.serviceId = e.target.value;
        renderAppointmentsModule(container, state, reloadData);
    });

    container.querySelectorAll('[data-app-status]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const appId = btn.dataset.appId;
            const nextStatus = btn.dataset.appStatus;
            btn.disabled = true;
            try {
                await changeAppointmentStatus(appId, nextStatus);
                showToast(
                    nextStatus === 'completed'
                        ? 'Cita completada e ingreso registrado en Finanzas.'
                        : 'Estado de la cita actualizado.',
                    'success'
                );
                await reloadData();
            } catch (err) {
                showToast(err.message || 'Error al actualizar la cita.', 'error');
                btn.disabled = false;
            }
        });
    });

    container.querySelector('#btn-new-manual-app')?.addEventListener('click', () => {
        openNewAppointmentModal(state, reloadData);
    });
}

function filterAppointments(list, ui) {
    const [ry, rm, rd] = (ui.refDate || getTodayISO()).split('-').map(Number);
    const refDt = new Date(ry, rm - 1, rd);

    // Inicio y fin de semana (Lunes a Domingo)
    const dow = refDt.getDay();
    const diffToMon = dow === 0 ? -6 : 1 - dow;
    const weekStart = new Date(refDt);
    weekStart.setDate(refDt.getDate() + diffToMon);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);

    const toISO = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const wsISO = toISO(weekStart);
    const weISO = toISO(weekEnd);
    const monthPrefix = `${ry}-${String(rm).padStart(2, '0')}`;

    return list.filter((a) => {
        if (ui.status !== 'all' && a.status !== ui.status) return false;
        if (ui.serviceId !== 'all' && a.service_id !== ui.serviceId) return false;
        if (ui.period === 'day' && a.appointment_date !== ui.refDate) return false;
        if (ui.period === 'week' && (a.appointment_date < wsISO || a.appointment_date > weISO)) return false;
        if (ui.period === 'month' && !String(a.appointment_date).startsWith(monthPrefix)) return false;
        return true;
    });
}

function renderListTable(rows, currency, workersMap) {
    if (rows.length === 0) {
        return `
            <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center shadow-soft">
                <p class="text-sm font-medium text-slate-500 dark:text-slate-400">No hay citas que coincidan con los filtros seleccionados.</p>
            </div>
        `;
    }

    return `
        <!-- Tarjetas en Teléfono -->
        <div class="md:hidden space-y-3">
            ${rows
                .map((a) => {
                    const badge = STATUS_BADGES[a.status] || STATUS_BADGES.pending;
                    const worker = workersMap.get(a.worker_id);
                    return `
                    <article class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-soft space-y-3">
                        <div class="flex items-start justify-between gap-2">
                            <div class="min-w-0">
                                <h3 class="font-bold text-sm text-slate-900 dark:text-white truncate">${escapeHtml(a.client_name)}</h3>
                                <p class="text-xs text-slate-500 truncate">${escapeHtml(a.service_name)} · ${escapeHtml(worker?.display_name || 'Sin asignar')}</p>
                            </div>
                            <span class="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border shrink-0 ${badge.cls}">
                                ${badge.label}
                            </span>
                        </div>
                        <div class="flex items-center justify-between text-xs pt-2 border-t border-slate-100 dark:border-slate-800">
                            <span class="text-slate-500">${escapeHtml(formatDateES(a.appointment_date))} · <strong class="text-slate-800 dark:text-slate-200">${escapeHtml(formatTime12h(a.start_time))}</strong></span>
                            <strong class="text-sm text-slate-900 dark:text-white">${formatMoney(a.service_price, currency)}</strong>
                        </div>
                        ${
                            a.status === 'pending' || a.status === 'confirmed'
                                ? `<div class="flex items-center gap-2 pt-1">
                                        ${
                                            a.status === 'pending'
                                                ? `<button type="button" data-app-id="${escapeHtml(a.id)}" data-app-status="confirmed" class="flex-1 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 text-xs font-semibold">Confirmar</button>`
                                                : ''
                                        }
                                        <button type="button" data-app-id="${escapeHtml(a.id)}" data-app-status="completed" class="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold">Completar</button>
                                        <button type="button" data-app-id="${escapeHtml(a.id)}" data-app-status="cancelled" class="py-2 px-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 text-xs font-semibold">Cancelar</button>
                                   </div>`
                                : ''
                        }
                    </article>
                `;
                })
                .join('')}
        </div>

        <!-- Tabla en PC / Tablet -->
        <div class="hidden md:block bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-soft overflow-hidden">
            <div class="overflow-x-auto">
                <table class="w-full text-left border-collapse">
                    <thead>
                        <tr class="border-b border-slate-100 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                            <th class="py-3.5 px-5 font-semibold">Fecha y Hora</th>
                            <th class="py-3.5 px-5 font-semibold">Cliente</th>
                            <th class="py-3.5 px-5 font-semibold">Servicio / Especialista</th>
                            <th class="py-3.5 px-5 font-semibold">Precio</th>
                            <th class="py-3.5 px-5 font-semibold">Estado</th>
                            <th class="py-3.5 px-5 font-semibold text-right">Acciones</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                        ${rows
                            .map((a) => {
                                const badge = STATUS_BADGES[a.status] || STATUS_BADGES.pending;
                                const worker = workersMap.get(a.worker_id);
                                return `
                                <tr class="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                                    <td class="py-4 px-5 whitespace-nowrap">
                                        <div class="font-semibold text-slate-900 dark:text-white">${escapeHtml(formatDateES(a.appointment_date))}</div>
                                        <div class="text-xs text-slate-500">${escapeHtml(formatTime12h(a.start_time))} · ${Number(a.duration_minutes)} min</div>
                                    </td>
                                    <td class="py-4 px-5">
                                        <div class="font-semibold text-slate-900 dark:text-white">${escapeHtml(a.client_name)}</div>
                                        <div class="text-xs text-slate-500">${escapeHtml(a.client_phone || a.client_email || 'Sin contacto')}</div>
                                    </td>
                                    <td class="py-4 px-5">
                                        <div class="font-medium text-slate-900 dark:text-white">${escapeHtml(a.service_name)}</div>
                                        <div class="text-xs text-slate-500">${escapeHtml(worker?.display_name || 'Sin asignar')}</div>
                                    </td>
                                    <td class="py-4 px-5 font-bold text-slate-900 dark:text-white whitespace-nowrap">
                                        ${formatMoney(a.service_price, currency)}
                                    </td>
                                    <td class="py-4 px-5 whitespace-nowrap">
                                        <span class="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${badge.cls}">
                                            ${badge.label}
                                        </span>
                                    </td>
                                    <td class="py-4 px-5 text-right whitespace-nowrap">
                                        <div class="inline-flex items-center gap-1.5">
                                            ${
                                                a.status === 'pending'
                                                    ? `<button type="button" data-app-id="${escapeHtml(a.id)}" data-app-status="confirmed" class="px-2.5 py-1.5 rounded-lg bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 text-xs font-semibold hover:opacity-80">Confirmar</button>`
                                                    : ''
                                            }
                                            ${
                                                a.status === 'pending' || a.status === 'confirmed'
                                                    ? `<button type="button" data-app-id="${escapeHtml(a.id)}" data-app-status="completed" class="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700">Completar</button>
                                                       <button type="button" data-app-id="${escapeHtml(a.id)}" data-app-status="cancelled" class="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 text-xs font-semibold hover:opacity-80">Cancelar</button>`
                                                    : '<span class="text-xs text-slate-400">Cerrada</span>'
                                            }
                                        </div>
                                    </td>
                                </tr>
                            `;
                            })
                            .join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;
}

function renderCalendarGrid(rows, ui, currency, workersMap) {
    const [ry, rm, rd] = (ui.refDate || getTodayISO()).split('-').map(Number);
    const refDt = new Date(ry, rm - 1, rd);
    const dow = refDt.getDay();
    const diffToMon = dow === 0 ? -6 : 1 - dow;
    const monday = new Date(refDt);
    monday.setDate(refDt.getDate() + diffToMon);

    const days = [];
    for (let i = 0; i < 7; i++) {
        const dt = new Date(monday);
        dt.setDate(monday.getDate() + i);
        const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        const dayApps = rows
            .filter((a) => a.appointment_date === iso)
            .sort((a, b) => String(a.start_time).localeCompare(String(b.start_time)));

        days.push({ dt, iso, dayApps });
    }

    return `
        <div class="grid grid-cols-1 md:grid-cols-7 gap-3">
            ${days
                .map(({ dt, iso, dayApps }) => {
                    const isToday = iso === getTodayISO();
                    const dayTitle = dt.toLocaleDateString('es-ES', { weekday: 'short', day: '2-digit' });
                    return `
                    <div class="bg-white dark:bg-slate-900 border ${isToday ? 'border-indigo-500 ring-1 ring-indigo-500/30' : 'border-slate-200 dark:border-slate-800'} rounded-2xl p-3 flex flex-col min-h-[240px]">
                        <div class="flex items-center justify-between pb-2 mb-2 border-b border-slate-100 dark:border-slate-800">
                            <span class="text-xs font-bold uppercase tracking-wide ${isToday ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-600 dark:text-slate-300'}">${escapeHtml(dayTitle)}</span>
                            <span class="text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500">${dayApps.length}</span>
                        </div>
                        <div class="space-y-2 flex-1">
                            ${
                                dayApps.length === 0
                                    ? `<p class="text-[11px] text-slate-400 text-center py-8">Libre</p>`
                                    : dayApps
                                          .map((a) => {
                                              const badge = STATUS_BADGES[a.status] || STATUS_BADGES.pending;
                                              const worker = workersMap.get(a.worker_id);
                                              return `
                                                <div class="p-2.5 rounded-xl border ${badge.cls} text-xs space-y-1">
                                                    <div class="flex items-center justify-between font-bold">
                                                        <span>${escapeHtml(formatTime12h(a.start_time))}</span>
                                                        <span>${formatMoney(a.service_price, currency)}</span>
                                                    </div>
                                                    <div class="font-semibold truncate">${escapeHtml(a.client_name)}</div>
                                                    <div class="text-[11px] opacity-80 truncate">${escapeHtml(a.service_name)}</div>
                                                    <div class="text-[10px] opacity-75 truncate">${escapeHtml(worker?.display_name || 'Sin asignar')}</div>
                                                    ${
                                                        a.status === 'pending' || a.status === 'confirmed'
                                                            ? `<div class="pt-1 flex gap-1">
                                                                    <button type="button" data-app-id="${escapeHtml(a.id)}" data-app-status="completed" class="flex-1 py-1 rounded bg-emerald-600 text-white text-[10px] font-bold">Completar</button>
                                                               </div>`
                                                            : ''
                                                    }
                                                </div>
                                            `;
                                          })
                                          .join('')
                            }
                        </div>
                    </div>
                `;
                })
                .join('')}
        </div>
    `;
}

function openNewAppointmentModal(state, reloadData) {
    if (state.services.length === 0) {
        showToast('Primero crea al menos un servicio en Ajustes.', 'warning');
        return;
    }

    openModal({
        title: 'Agendar cita manual',
        subtitle: 'Registra una cita presencial o telefónica directamente en tu agenda.',
        bodyHtml: `
            <form id="manual-app-form" class="space-y-4">
                <div>
                    <label class="block text-xs font-semibold mb-1">Servicio</label>
                    <select name="serviceId" required class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
                        ${state.services.filter((s) => s.is_active).map((s) => `<option value="${escapeHtml(s.id)}">${escapeHtml(s.name)} (${formatMoney(s.price, state.business.currency)})</option>`).join('')}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1">Especialista</label>
                    <select name="workerId" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
                        <option value="">Sin asignar</option>
                        ${state.workers.filter((w) => w.is_active).map((w) => `<option value="${escapeHtml(w.id)}">${escapeHtml(w.display_name)}</option>`).join('')}
                    </select>
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1">Fecha</label>
                        <input type="date" name="date" required value="${getTodayISO()}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1">Hora inicio</label>
                        <input type="time" name="time" required value="10:00" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1">Nombre del cliente</label>
                    <input type="text" name="clientName" required placeholder="Nombre completo" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1">Teléfono</label>
                        <input type="tel" name="clientPhone" placeholder="+58..." class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1">Correo (opcional)</label>
                        <input type="email" name="clientEmail" placeholder="cliente@mail.com" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                </div>
                <button type="submit" class="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">Guardar cita</button>
            </form>
        `,
        onMount: (backdrop) => {
            const form = backdrop.querySelector('#manual-app-form');
            form?.addEventListener('submit', async (e) => {
                e.preventDefault();
                const fd = new FormData(form);
                const service = state.services.find((s) => s.id === fd.get('serviceId'));
                const worker = state.workers.find((w) => w.id === fd.get('workerId')) || null;
                try {
                    await createOwnerAppointment({
                        businessId: state.business.id,
                        service,
                        worker,
                        dateStr: fd.get('date'),
                        startTime: fd.get('time'),
                        clientName: fd.get('clientName'),
                        clientEmail: fd.get('clientEmail'),
                        clientPhone: fd.get('clientPhone'),
                        notes: '',
                    });
                    closeModal();
                    showToast('Cita agregada correctamente.', 'success');
                    await reloadData();
                } catch (err) {
                    showToast(err.message || 'No se pudo crear la cita.', 'error');
                }
            });
        },
    });
}
