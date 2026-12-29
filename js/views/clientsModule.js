// ============================================================================
// js/views/clientsModule.js
// Centro de Control de Clientes (CRM): historial, frecuencia, notas y preferencias
// ============================================================================

import { escapeHtml } from '../utils/security.js';
import { icon } from '../utils/icons.js';
import { formatDateES, formatMoney } from '../utils/formatters.js';
import { deleteClient, saveClient } from '../services/dashboardService.js';
import { closeModal, openModal, showToast } from '../utils/ui.js';

export function renderClientsModule(container, state, reloadData) {
    const query = (state.clientSearch || '').toLowerCase();
    const servicesMap = new Map(state.services.map((s) => [s.id, s.name]));

    const filtered = state.clients.filter((c) => {
        if (!query) return true;
        return (
            String(c.full_name).toLowerCase().includes(query) ||
            String(c.email).toLowerCase().includes(query) ||
            String(c.phone).toLowerCase().includes(query)
        );
    });

    container.innerHTML = `
        <div class="space-y-6 animate-fade-up">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">Centro de Clientes (CRM)</h2>
                    <p class="text-sm text-slate-500 dark:text-slate-400">Historial de consumo, frecuencia de visitas, servicios preferidos y notas personalizadas.</p>
                </div>
                <button type="button" id="btn-add-client" class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm">
                    ${icon('plus', 'w-4 h-4')}
                    <span>Nuevo cliente</span>
                </button>
            </div>

            <!-- Buscador -->
            <div class="relative max-w-md">
                <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">${icon('search', 'w-4 h-4')}</span>
                <input type="search" id="crm-search" value="${escapeHtml(state.clientSearch || '')}" placeholder="Buscar por nombre, teléfono o correo..." class="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            </div>

            ${
                filtered.length === 0
                    ? `<div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-12 text-center shadow-soft text-sm text-slate-500">
                            Aún no hay clientes registrados. Se añaden automáticamente al recibir reservas o puedes crear uno manualmente.
                       </div>`
                    : `<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        ${filtered
                            .map((c) => {
                                const clientApps = state.appointments.filter((a) => a.client_id === c.id);
                                const prefName = servicesMap.get(c.preferred_service_id) || clientApps[0]?.service_name || 'Sin definir';
                                return `
                                <article class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-soft flex flex-col justify-between gap-4">
                                    <div>
                                        <div class="flex items-start justify-between gap-3">
                                            <div class="flex items-center gap-3 min-w-0">
                                                <div class="w-11 h-11 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-display font-bold flex items-center justify-center shrink-0">
                                                    ${escapeHtml(c.full_name.slice(0, 2).toUpperCase())}
                                                </div>
                                                <div class="min-w-0">
                                                    <h3 class="font-bold text-slate-900 dark:text-white truncate">${escapeHtml(c.full_name)}</h3>
                                                    <p class="text-xs text-slate-500 truncate">${escapeHtml(c.phone || c.email || 'Sin contacto')}</p>
                                                </div>
                                            </div>
                                            <button type="button" data-edit-client="${escapeHtml(c.id)}" class="p-2 rounded-xl text-slate-400 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors" title="Ver ficha y editar notas">
                                                ${icon('edit', 'w-4 h-4')}
                                            </button>
                                        </div>

                                        <div class="grid grid-cols-3 gap-2 mt-4 p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-center">
                                            <div>
                                                <div class="text-[11px] text-slate-500">Visitas</div>
                                                <div class="font-bold text-sm text-slate-900 dark:text-white">${Number(c.total_visits) || clientApps.length}</div>
                                            </div>
                                            <div>
                                                <div class="text-[11px] text-slate-500">Consumo</div>
                                                <div class="font-bold text-sm text-emerald-600 dark:text-emerald-400">${formatMoney(c.total_spent, state.business.currency)}</div>
                                            </div>
                                            <div>
                                                <div class="text-[11px] text-slate-500">Última</div>
                                                <div class="font-bold text-[11px] text-slate-700 dark:text-slate-300 mt-0.5">${c.last_visit_at ? escapeHtml(formatDateES(c.last_visit_at)) : '—'}</div>
                                            </div>
                                        </div>

                                        <div class="mt-3 text-xs space-y-1">
                                            <div class="text-slate-500">Servicio preferido: <strong class="text-slate-800 dark:text-slate-200">${escapeHtml(prefName)}</strong></div>
                                            ${c.notes ? `<p class="text-slate-600 dark:text-slate-400 italic bg-amber-50/70 dark:bg-amber-950/30 px-3 py-2 rounded-xl mt-2">“${escapeHtml(c.notes)}”</p>` : ''}
                                        </div>
                                    </div>

                                    <div class="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                                        <span class="text-slate-400 truncate">${escapeHtml(c.email || 'Sin correo')}</span>
                                        <button type="button" data-del-client="${escapeHtml(c.id)}" class="text-rose-500 hover:underline font-medium">Eliminar</button>
                                    </div>
                                </article>
                            `;
                            })
                            .join('')}
                    </div>`
            }
        </div>
    `;

    container.querySelector('#crm-search')?.addEventListener('input', (e) => {
        state.clientSearch = e.target.value;
        renderClientsModule(container, state, reloadData);
        const inp = container.querySelector('#crm-search');
        inp?.focus();
        inp?.setSelectionRange(inp.value.length, inp.value.length);
    });

    container.querySelector('#btn-add-client')?.addEventListener('click', () => openClientModal(null, state, reloadData));

    container.querySelectorAll('[data-edit-client]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const client = state.clients.find((c) => c.id === btn.dataset.editClient);
            if (client) openClientModal(client, state, reloadData);
        });
    });

    container.querySelectorAll('[data-del-client]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            if (!confirm('¿Eliminar este cliente del directorio CRM?')) return;
            try {
                await deleteClient(state.business.id, btn.dataset.delClient);
                showToast('Cliente eliminado.', 'success');
                await reloadData();
            } catch (err) {
                showToast(err.message, 'error');
            }
        });
    });
}

function openClientModal(client, state, reloadData) {
    const history = client ? state.appointments.filter((a) => a.client_id === client.id).slice(0, 8) : [];

    openModal({
        title: client ? `Ficha de ${client.full_name}` : 'Registrar cliente',
        subtitle: 'Actualiza datos de contacto, servicio preferido y notas internas.',
        bodyHtml: `
            <form id="crm-client-form" class="space-y-4">
                <div>
                    <label class="block text-xs font-semibold mb-1">Nombre completo</label>
                    <input type="text" name="full_name" required value="${escapeHtml(client?.full_name || '')}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1">Teléfono</label>
                        <input type="tel" name="phone" value="${escapeHtml(client?.phone || '')}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1">Correo electrónico</label>
                        <input type="email" name="email" value="${escapeHtml(client?.email || '')}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1">Servicio preferido</label>
                    <select name="preferred_service_id" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
                        <option value="">Ninguno especificado</option>
                        ${state.services
                            .map(
                                (s) => `<option value="${escapeHtml(s.id)}" ${client?.preferred_service_id === s.id ? 'selected' : ''}>${escapeHtml(s.name)}</option>`
                            )
                            .join('')}
                    </select>
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1">Notas personalizadas</label>
                    <textarea name="notes" rows="3" placeholder="Alergias, estilo preferido, bebidas..." class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">${escapeHtml(client?.notes || '')}</textarea>
                </div>

                ${
                    history.length > 0
                        ? `<div class="pt-3 border-t border-slate-100 dark:border-slate-800">
                                <h4 class="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">Últimas citas</h4>
                                <div class="space-y-1.5 max-h-36 overflow-y-auto text-xs">
                                    ${history
                                        .map(
                                            (h) => `
                                        <div class="flex justify-between items-center px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                                            <span>${escapeHtml(formatDateES(h.appointment_date))} · ${escapeHtml(h.service_name)}</span>
                                            <strong class="text-slate-900 dark:text-white">${formatMoney(h.service_price, state.business.currency)}</strong>
                                        </div>
                                    `
                                        )
                                        .join('')}
                                </div>
                           </div>`
                        : ''
                }

                <button type="submit" class="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">Guardar ficha</button>
            </form>
        `,
        onMount: (backdrop) => {
            const form = backdrop.querySelector('#crm-client-form');
            form?.addEventListener('submit', async (e) => {
                e.preventDefault();
                const fd = new FormData(form);
                try {
                    await saveClient(state.business.id, {
                        id: client?.id,
                        full_name: fd.get('full_name'),
                        phone: fd.get('phone'),
                        email: fd.get('email'),
                        preferred_service_id: fd.get('preferred_service_id') || null,
                        notes: fd.get('notes'),
                    });
                    closeModal();
                    showToast('Cliente guardado en CRM.', 'success');
                    await reloadData();
                } catch (err) {
                    showToast(err.message, 'error');
                }
            });
        },
    });
}
