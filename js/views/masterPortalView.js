// ============================================================================
// js/views/masterPortalView.js
// Panel exclusivo del Superusuario Master (Vicsebar99)
// Monitoreo en tiempo real de negocios, contacto, membresías y cambio de claves
// ============================================================================

import { escapeHtml } from '../utils/security.js';
import { icon } from '../utils/icons.js';
import { formatDateES } from '../utils/formatters.js';
import {
    masterListBusinesses,
    masterLogout,
    masterUpdateBusinessMembership,
    masterUpdateCredentials,
    masterVerifySession,
} from '../services/masterService.js';
import { bindThemeToggleButtons, closeModal, openModal, renderThemeToggleButton, showToast } from '../utils/ui.js';
import { navigateTo } from '../router.js';
import { resetDefaultBranding } from '../utils/theme.js';

export async function renderMasterPortalView(container) {
    resetDefaultBranding();

    const session = await masterVerifySession();
    if (!session?.valid) {
        navigateTo('/master-access');
        return;
    }

    let businesses = [];
    let searchQuery = '';
    let statusFilter = 'all';
    let pollTimer = null;

    const loadBusinesses = async (silent = false) => {
        try {
            businesses = await masterListBusinesses();
            render();
        } catch (err) {
            if (!silent) showToast(err.message || 'Sesión Master expirada.', 'error');
            if (pollTimer) clearInterval(pollTimer);
            navigateTo('/master-access');
        }
    };

    const render = () => {
        const filtered = businesses.filter((b) => {
            if (statusFilter !== 'all' && b.membership_status !== statusFilter) return false;
            if (!searchQuery) return true;
            const q = searchQuery.toLowerCase();
            return (
                String(b.name).toLowerCase().includes(q) ||
                String(b.owner_email).toLowerCase().includes(q) ||
                String(b.owner_phone).toLowerCase().includes(q) ||
                String(b.slug).toLowerCase().includes(q)
            );
        });

        const counts = {
            total: businesses.length,
            active: businesses.filter((b) => b.membership_status === 'active').length,
            trial: businesses.filter((b) => b.membership_status === 'trial').length,
            risk: businesses.filter((b) => ['past_due', 'suspended'].includes(b.membership_status)).length,
        };

        container.innerHTML = `
            <div class="min-h-screen bg-slate-50 dark:bg-slate-950 pb-16">
                <header class="sticky top-0 z-20 bg-white/90 dark:bg-slate-900/90 glass-surface border-b border-slate-200 dark:border-slate-800">
                    <div class="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
                        <div class="flex items-center gap-3">
                            <div class="w-9 h-9 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center">
                                ${icon('shield', 'w-5 h-5')}
                            </div>
                            <div>
                                <h1 class="font-display font-bold text-base text-slate-900 dark:text-white">Consola Superusuario Master</h1>
                                <p class="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1.5">
                                    <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                    Sesión: ${escapeHtml(session.username)} · Monitoreo activo
                                </p>
                            </div>
                        </div>

                        <div class="flex items-center gap-2">
                            ${renderThemeToggleButton()}
                            <button type="button" id="btn-master-refresh" class="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800" title="Actualizar ahora">
                                ${icon('refresh', 'w-4 h-4')}
                            </button>
                            <button type="button" id="btn-master-creds" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800">
                                ${icon('lock', 'w-3.5 h-3.5')}
                                <span class="hidden sm:inline">Cambiar credenciales</span>
                            </button>
                            <button type="button" id="btn-master-logout" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold">
                                ${icon('logout', 'w-3.5 h-3.5')}
                                <span>Salir</span>
                            </button>
                        </div>
                    </div>
                </header>

                <main class="max-w-7xl mx-auto px-4 sm:px-6 mt-7 space-y-6 animate-fade-up">
                    <!-- Métricas Globales -->
                    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-soft">
                            <span class="text-xs font-semibold text-slate-500">Negocios Registrados</span>
                            <div class="mt-2 font-display text-3xl font-extrabold text-slate-900 dark:text-white">${counts.total}</div>
                        </div>
                        <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-soft">
                            <span class="text-xs font-semibold text-slate-500">Membresías Activas</span>
                            <div class="mt-2 font-display text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">${counts.active}</div>
                        </div>
                        <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-soft">
                            <span class="text-xs font-semibold text-slate-500">En Prueba (Trial)</span>
                            <div class="mt-2 font-display text-3xl font-extrabold text-indigo-600 dark:text-indigo-400">${counts.trial}</div>
                        </div>
                        <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-soft">
                            <span class="text-xs font-semibold text-slate-500">Mora / Suspendidos</span>
                            <div class="mt-2 font-display text-3xl font-extrabold text-rose-600 dark:text-rose-400">${counts.risk}</div>
                        </div>
                    </div>

                    <!-- Filtros -->
                    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div class="relative flex-1 max-w-md">
                            <span class="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">${icon('search', 'w-4 h-4')}</span>
                            <input type="search" id="master-search" value="${escapeHtml(searchQuery)}" placeholder="Buscar negocio, correo o teléfono..." class="w-full pl-10 pr-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm" />
                        </div>
                        <select id="master-status-filter" class="px-4 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold">
                            <option value="all" ${statusFilter === 'all' ? 'selected' : ''}>Todos los estados</option>
                            <option value="active" ${statusFilter === 'active' ? 'selected' : ''}>Activos</option>
                            <option value="trial" ${statusFilter === 'trial' ? 'selected' : ''}>Prueba (Trial)</option>
                            <option value="past_due" ${statusFilter === 'past_due' ? 'selected' : ''}>Pago Pendiente</option>
                            <option value="suspended" ${statusFilter === 'suspended' ? 'selected' : ''}>Suspendidos</option>
                        </select>
                    </div>

                    <!-- Tabla de Negocios y Membresías -->
                    <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-soft overflow-hidden">
                        <div class="overflow-x-auto">
                            <table class="w-full text-left border-collapse text-sm">
                                <thead>
                                    <tr class="border-b border-slate-100 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                                        <th class="py-3.5 px-5">Negocio</th>
                                        <th class="py-3.5 px-5">Contacto (Correo / Teléfono)</th>
                                        <th class="py-3.5 px-5">Actividad</th>
                                        <th class="py-3.5 px-5">Plan & Vencimiento</th>
                                        <th class="py-3.5 px-5">Estado de Pago</th>
                                        <th class="py-3.5 px-5 text-right">Gestión</th>
                                    </tr>
                                </thead>
                                <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                                    ${
                                        filtered.length === 0
                                            ? `<tr><td colspan="6" class="py-10 text-center text-slate-500">No hay negocios registrados que coincidan.</td></tr>`
                                            : filtered
                                                  .map((b) => {
                                                      const badgeMap = {
                                                          active: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
                                                          trial: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
                                                          past_due: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
                                                          suspended: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
                                                      };
                                                      return `
                                                    <tr class="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                                        <td class="py-4 px-5">
                                                            <div class="font-bold text-slate-900 dark:text-white">${escapeHtml(b.name)}</div>
                                                            <div class="text-xs font-mono text-slate-400">/book/${escapeHtml(b.slug)}</div>
                                                        </td>
                                                        <td class="py-4 px-5 text-xs">
                                                            <div class="font-medium text-slate-800 dark:text-slate-200">${escapeHtml(b.owner_email)}</div>
                                                            <div class="text-slate-500 mt-0.5">${escapeHtml(b.owner_phone || 'Sin teléfono')}</div>
                                                        </td>
                                                        <td class="py-4 px-5 text-xs text-slate-500">
                                                            ${Number(b.appointments_count)} citas · ${Number(b.workers_count)} staff
                                                        </td>
                                                        <td class="py-4 px-5 text-xs">
                                                            <span class="font-bold uppercase text-slate-800 dark:text-slate-200">${escapeHtml(b.membership_plan)}</span>
                                                            <div class="text-slate-400 mt-0.5">Vence: ${escapeHtml(formatDateES(b.membership_expires_at))}</div>
                                                        </td>
                                                        <td class="py-4 px-5">
                                                            <span class="inline-flex px-2.5 py-1 rounded-full text-xs font-bold ${badgeMap[b.membership_status] || ''}">
                                                                ${escapeHtml(b.membership_status)}
                                                            </span>
                                                        </td>
                                                        <td class="py-4 px-5 text-right">
                                                            <button type="button" data-manage-biz="${escapeHtml(b.id)}" class="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90">
                                                                Gestionar
                                                            </button>
                                                        </td>
                                                    </tr>
                                                `;
                                                  })
                                                  .join('')
                                    }
                                </tbody>
                            </table>
                        </div>
                    </div>
                </main>
            </div>
        `;

        bindThemeToggleButtons(container);

        container.querySelector('#master-search')?.addEventListener('input', (e) => {
            searchQuery = e.target.value;
            render();
            const inp = container.querySelector('#master-search');
            inp?.focus();
            inp?.setSelectionRange(inp.value.length, inp.value.length);
        });

        container.querySelector('#master-status-filter')?.addEventListener('change', (e) => {
            statusFilter = e.target.value;
            render();
        });

        container.querySelector('#btn-master-refresh')?.addEventListener('click', () => loadBusinesses(false));
        container.querySelector('#btn-master-creds')?.addEventListener('click', () => openMasterCredentialsModal(session, loadBusinesses));
        container.querySelector('#btn-master-logout')?.addEventListener('click', async () => {
            if (pollTimer) clearInterval(pollTimer);
            await masterLogout();
            navigateTo('/');
        });

        container.querySelectorAll('[data-manage-biz]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const biz = businesses.find((b) => b.id === btn.dataset.manageBiz);
                if (biz) openMembershipModal(biz, () => loadBusinesses(false));
            });
        });
    };

    await loadBusinesses(false);
    // Sincronización periódica en tiempo real cada 12s mientras permanezca en el panel
    pollTimer = setInterval(() => {
        if (!document.getElementById('master-search')) {
            clearInterval(pollTimer);
            return;
        }
        loadBusinesses(true);
    }, 12000);
}

function openMembershipModal(biz, onSaved) {
    const expDate = String(biz.membership_expires_at || '').slice(0, 10);

    openModal({
        title: `Membresía: ${biz.name}`,
        subtitle: `Propietario: ${biz.owner_email} · ${biz.owner_phone}`,
        bodyHtml: `
            <form id="master-biz-form" class="space-y-4">
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1">Plan SaaS</label>
                        <select name="plan" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
                            <option value="starter" ${biz.membership_plan === 'starter' ? 'selected' : ''}>Starter</option>
                            <option value="pro" ${biz.membership_plan === 'pro' ? 'selected' : ''}>Pro</option>
                            <option value="enterprise" ${biz.membership_plan === 'enterprise' ? 'selected' : ''}>Enterprise</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1">Estado de pago</label>
                        <select name="status" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
                            <option value="trial" ${biz.membership_status === 'trial' ? 'selected' : ''}>Prueba (trial)</option>
                            <option value="active" ${biz.membership_status === 'active' ? 'selected' : ''}>Activa (al día)</option>
                            <option value="past_due" ${biz.membership_status === 'past_due' ? 'selected' : ''}>Pago pendiente (past_due)</option>
                            <option value="suspended" ${biz.membership_status === 'suspended' ? 'selected' : ''}>Suspendida</option>
                        </select>
                    </div>
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1">Fecha de vencimiento</label>
                    <input type="date" name="expires_at" value="${escapeHtml(expDate)}" required class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                </div>
                <label class="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input type="checkbox" name="is_active" ${biz.is_active ? 'checked' : ''} class="rounded text-indigo-600" />
                    <span>Negocio habilitado para operar y recibir reservas</span>
                </label>
                <button type="submit" class="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">Guardar estado de membresía</button>
            </form>
        `,
        onMount: (backdrop) => {
            const form = backdrop.querySelector('#master-biz-form');
            form?.addEventListener('submit', async (e) => {
                e.preventDefault();
                const fd = new FormData(form);
                try {
                    await masterUpdateBusinessMembership({
                        businessId: biz.id,
                        plan: fd.get('plan'),
                        status: fd.get('status'),
                        isActive: fd.get('is_active') === 'on',
                        expiresAt: `${fd.get('expires_at')}T23:59:59Z`,
                    });
                    closeModal();
                    showToast('Membresía actualizada en tiempo real.', 'success');
                    await onSaved();
                } catch (err) {
                    showToast(err.message, 'error');
                }
            });
        },
    });
}

function openMasterCredentialsModal(session, onUpdated) {
    openModal({
        title: 'Configuración de Seguridad Master',
        subtitle: 'Actualiza el usuario o contraseña del Superusuario Master.',
        bodyHtml: `
            <form id="master-creds-form" class="space-y-4">
                <div>
                    <label class="block text-xs font-semibold mb-1">Contraseña actual (obligatoria)</label>
                    <input type="password" name="current_password" required class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1">Nuevo usuario Master</label>
                    <input type="text" name="new_username" required minlength="3" value="${escapeHtml(session.username)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1">Nueva contraseña (dejar vacío para conservar la actual)</label>
                    <input type="password" name="new_password" minlength="8" placeholder="Mínimo 8 caracteres" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                </div>
                <button type="submit" class="w-full py-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold">Actualizar credenciales</button>
            </form>
        `,
        onMount: (backdrop) => {
            const form = backdrop.querySelector('#master-creds-form');
            form?.addEventListener('submit', async (e) => {
                e.preventDefault();
                const fd = new FormData(form);
                try {
                    const res = await masterUpdateCredentials({
                        currentPassword: fd.get('current_password'),
                        newUsername: fd.get('new_username'),
                        newPassword: fd.get('new_password'),
                    });
                    session.username = res.username;
                    closeModal();
                    showToast('Credenciales Master actualizadas de forma segura.', 'success');
                    await onUpdated(true);
                } catch (err) {
                    showToast(err.message, 'error');
                }
            });
        },
    });
}
