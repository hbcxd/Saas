// ============================================================================
// js/views/financeModule.js
// Módulo de Finanzas Completo: Entradas, Salidas Rápidas y Tarjetas de Comisiones
// ============================================================================

import { escapeHtml, sanitizeUrl } from '../utils/security.js';
import { icon } from '../utils/icons.js';
import { formatDateES, formatMoney, getTodayISO } from '../utils/formatters.js';
import { createTransaction, deleteTransaction } from '../services/dashboardService.js';
import { showToast } from '../utils/ui.js';

export function renderFinanceModule(container, state, reloadData) {
    const ui = state.financeUi || {
        txFilter: 'all', // 'all' | 'income' | 'expense'
        commPeriod: 'month', // 'month' | 'all'
    };
    state.financeUi = ui;

    const currency = state.business.currency;
    const totalIncome = state.transactions
        .filter((t) => t.type === 'income')
        .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
    const totalExpense = state.transactions
        .filter((t) => t.type === 'expense')
        .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);
    const netBalance = totalIncome - totalExpense;

    // Cálculo transparente de comisiones por trabajador sobre citas completadas
    const monthPrefix = getTodayISO().slice(0, 7);
    const completedApps = state.appointments.filter((a) => {
        if (a.status !== 'completed') return false;
        if (ui.commPeriod === 'month') return String(a.appointment_date).startsWith(monthPrefix);
        return true;
    });

    const workerCards = state.workers.map((w) => {
        const wApps = completedApps.filter((a) => a.worker_id === w.id);
        const grossRevenue = wApps.reduce((acc, a) => acc + (Number(a.service_price) || 0), 0);
        const commissionEarned = wApps.reduce((acc, a) => {
            const amt = Number(a.commission_amount);
            if (amt > 0) return acc + amt;
            return acc + ((Number(a.service_price) || 0) * (Number(w.commission_rate) || 0)) / 100;
        }, 0);
        const paidOut = state.transactions
            .filter(
                (t) =>
                    t.type === 'expense' &&
                    t.worker_id === w.id &&
                    (ui.commPeriod === 'all' || String(t.transaction_date).startsWith(monthPrefix))
            )
            .reduce((acc, t) => acc + (Number(t.amount) || 0), 0);

        return {
            worker: w,
            servicesCount: wApps.length,
            grossRevenue,
            commissionEarned,
            paidOut,
            pendingPay: Math.max(0, commissionEarned - paidOut),
        };
    });

    const totalCommissions = workerCards.reduce((acc, c) => acc + c.commissionEarned, 0);

    const visibleTx = state.transactions.filter((t) => ui.txFilter === 'all' || t.type === ui.txFilter);

    container.innerHTML = `
        <div class="space-y-7 animate-fade-up">
            <div>
                <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">Finanzas y Comisiones</h2>
                <p class="text-sm text-slate-500 dark:text-slate-400">Control en tiempo real de ingresos por servicios, gastos operativos y liquidación de personal.</p>
            </div>

            <!-- KPIs -->
            <div class="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
                <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-soft">
                    <div class="flex items-center justify-between text-xs font-semibold text-slate-500">
                        <span>Total Entradas</span>
                        <span class="p-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600">${icon('trendingUp', 'w-4 h-4')}</span>
                    </div>
                    <div class="mt-3 font-display text-2xl font-extrabold text-emerald-600 dark:text-emerald-400">${formatMoney(totalIncome, currency)}</div>
                </div>

                <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-soft">
                    <div class="flex items-center justify-between text-xs font-semibold text-slate-500">
                        <span>Total Salidas</span>
                        <span class="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 text-rose-600">${icon('trendingDown', 'w-4 h-4')}</span>
                    </div>
                    <div class="mt-3 font-display text-2xl font-extrabold text-rose-600 dark:text-rose-400">${formatMoney(totalExpense, currency)}</div>
                </div>

                <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-soft">
                    <div class="flex items-center justify-between text-xs font-semibold text-slate-500">
                        <span>Balance Neto</span>
                        <span class="p-2 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600">${icon('dollar', 'w-4 h-4')}</span>
                    </div>
                    <div class="mt-3 font-display text-2xl font-extrabold ${netBalance >= 0 ? 'text-slate-900 dark:text-white' : 'text-rose-600'}">${formatMoney(netBalance, currency)}</div>
                </div>

                <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-soft">
                    <div class="flex items-center justify-between text-xs font-semibold text-slate-500">
                        <span>Comisiones (${ui.commPeriod === 'month' ? 'Mes actual' : 'Histórico'})</span>
                        <span class="p-2 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600">${icon('users', 'w-4 h-4')}</span>
                    </div>
                    <div class="mt-3 font-display text-2xl font-extrabold text-amber-600 dark:text-amber-400">${formatMoney(totalCommissions, currency)}</div>
                </div>
            </div>

            <!-- Tarjetas de Pago de Trabajadores (Comisiones) -->
            <section class="space-y-4">
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h3 class="font-display text-lg font-bold text-slate-900 dark:text-white">Tarjetas de Pago de Trabajadores</h3>
                        <p class="text-xs text-slate-500">Cálculo transparente basado en el porcentaje de comisión de cada cita completada.</p>
                    </div>
                    <div class="inline-flex p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800 self-start">
                        <button type="button" data-comm-period="month" class="px-3 py-1.5 rounded-lg text-xs font-semibold ${ui.commPeriod === 'month' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'}">Este mes</button>
                        <button type="button" data-comm-period="all" class="px-3 py-1.5 rounded-lg text-xs font-semibold ${ui.commPeriod === 'all' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'}">Histórico</button>
                    </div>
                </div>

                ${
                    workerCards.length === 0
                        ? `<div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center text-sm text-slate-500">
                                Registra trabajadores en <strong>Ajustes → Personal</strong> para calcular sus comisiones automáticamente.
                           </div>`
                        : `<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                            ${workerCards
                                .map(({ worker, servicesCount, grossRevenue, commissionEarned, paidOut, pendingPay }) => {
                                    const avatar = sanitizeUrl(worker.avatar_url, '');
                                    return `
                                    <article class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-soft flex flex-col justify-between gap-4">
                                        <div class="flex items-center justify-between gap-3">
                                            <div class="flex items-center gap-3 min-w-0">
                                                ${
                                                    avatar
                                                        ? `<img src="${escapeHtml(avatar)}" alt="${escapeHtml(worker.display_name)}" class="w-11 h-11 rounded-full object-cover border border-slate-200 dark:border-slate-700" />`
                                                        : `<div class="w-11 h-11 rounded-full bg-indigo-600 text-white font-bold text-sm flex items-center justify-center shrink-0">${escapeHtml(worker.display_name.slice(0, 2).toUpperCase())}</div>`
                                                }
                                                <div class="min-w-0">
                                                    <h4 class="font-bold text-slate-900 dark:text-white truncate">${escapeHtml(worker.display_name)}</h4>
                                                    <p class="text-xs text-slate-500 truncate">${escapeHtml(worker.specialty)} · ${Number(worker.commission_rate)}% comisión</p>
                                                </div>
                                            </div>
                                            <span class="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300">
                                                ${servicesCount} citas
                                            </span>
                                        </div>

                                        <div class="grid grid-cols-2 gap-2.5 p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-xs">
                                            <div>
                                                <span class="text-slate-500 block">Facturado</span>
                                                <strong class="text-sm text-slate-900 dark:text-white">${formatMoney(grossRevenue, currency)}</strong>
                                            </div>
                                            <div>
                                                <span class="text-slate-500 block">Comisión ganada</span>
                                                <strong class="text-sm text-emerald-600 dark:text-emerald-400">${formatMoney(commissionEarned, currency)}</strong>
                                            </div>
                                            <div>
                                                <span class="text-slate-500 block">Pagado</span>
                                                <strong class="text-sm text-slate-700 dark:text-slate-300">${formatMoney(paidOut, currency)}</strong>
                                            </div>
                                            <div>
                                                <span class="text-slate-500 block">Saldo pendiente</span>
                                                <strong class="text-sm text-amber-600 dark:text-amber-400">${formatMoney(pendingPay, currency)}</strong>
                                            </div>
                                        </div>

                                        <button type="button" data-pay-worker="${escapeHtml(worker.id)}" data-pay-amount="${pendingPay.toFixed(2)}" data-pay-name="${escapeHtml(worker.display_name)}" ${pendingPay <= 0 ? 'disabled' : ''} class="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all">
                                            ${pendingPay > 0 ? `Registrar pago (${formatMoney(pendingPay, currency)})` : 'Sin saldo pendiente'}
                                        </button>
                                    </article>
                                `;
                                })
                                .join('')}
                        </div>`
                }
            </section>

            <!-- Formulario rápido de Salidas / Entradas + Libro de Movimientos -->
            <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
                <form id="quick-tx-form" class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-soft space-y-4">
                    <h3 class="font-display text-lg font-bold text-slate-900 dark:text-white">Registrar movimiento</h3>
                    <div class="grid grid-cols-2 gap-2">
                        <label class="cursor-pointer">
                            <input type="radio" name="type" value="expense" checked class="peer sr-only" />
                            <div class="py-2 text-center rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold peer-checked:bg-rose-600 peer-checked:text-white peer-checked:border-rose-600 transition-all">Salida / Gasto</div>
                        </label>
                        <label class="cursor-pointer">
                            <input type="radio" name="type" value="income" class="peer sr-only" />
                            <div class="py-2 text-center rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold peer-checked:bg-emerald-600 peer-checked:text-white peer-checked:border-emerald-600 transition-all">Entrada extra</div>
                        </label>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1">Categoría</label>
                        <select name="category" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
                            <option value="Insumos">Insumos / Productos</option>
                            <option value="Operativo">Gastos Operativos</option>
                            <option value="Alquiler y Servicios">Alquiler y Servicios</option>
                            <option value="Nómina">Nómina / Comisiones</option>
                            <option value="Marketing">Marketing</option>
                            <option value="Otros">Otros</option>
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1">Descripción</label>
                        <input type="text" name="description" required placeholder="Ej. Compra de cuchillas y tónicos" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                    <div class="grid grid-cols-2 gap-3">
                        <div>
                            <label class="block text-xs font-semibold mb-1">Monto (${escapeHtml(currency)})</label>
                            <input type="number" name="amount" step="0.01" min="0.01" required placeholder="0.00" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                        </div>
                        <div>
                            <label class="block text-xs font-semibold mb-1">Fecha</label>
                            <input type="date" name="transaction_date" required value="${getTodayISO()}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                        </div>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1">Método de pago</label>
                        <select name="payment_method" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
                            <option value="Efectivo">Efectivo</option>
                            <option value="Transferencia">Transferencia</option>
                            <option value="Tarjeta POS">Tarjeta POS</option>
                            <option value="Pago Móvil / Zelle">Pago Móvil / Zelle</option>
                        </select>
                    </div>
                    <button type="submit" id="btn-save-tx" class="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm">
                        Registrar movimiento
                    </button>
                </form>

                <!-- Libro de Movimientos -->
                <div class="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-soft overflow-hidden">
                    <div class="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                        <h3 class="font-display font-bold text-base text-slate-900 dark:text-white">Historial de Movimientos</h3>
                        <div class="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                            ${[
                                { id: 'all', label: 'Todos' },
                                { id: 'income', label: 'Entradas' },
                                { id: 'expense', label: 'Salidas' },
                            ]
                                .map(
                                    (f) => `<button type="button" data-tx-filter="${f.id}" class="px-3 py-1 rounded-lg text-xs font-semibold ${ui.txFilter === f.id ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500'}">${f.label}</button>`
                                )
                                .join('')}
                        </div>
                    </div>

                    ${
                        visibleTx.length === 0
                            ? `<div class="p-10 text-center text-sm text-slate-500">Sin movimientos registrados aún.</div>`
                            : `
                            <div class="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                                ${visibleTx
                                    .map(
                                        (tx) => `
                                    <div class="p-4 flex items-center justify-between gap-3">
                                        <div class="min-w-0">
                                            <div class="font-semibold text-sm text-slate-900 dark:text-white truncate">${escapeHtml(tx.description)}</div>
                                            <div class="text-[11px] text-slate-400 mt-0.5">${escapeHtml(formatDateES(tx.transaction_date))} · ${escapeHtml(tx.category)}</div>
                                        </div>
                                        <div class="flex items-center gap-2 shrink-0">
                                            <span class="font-bold text-sm ${tx.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">
                                                ${tx.type === 'income' ? '+' : '-'}${formatMoney(tx.amount, currency)}
                                            </span>
                                            ${
                                                !tx.appointment_id
                                                    ? `<button type="button" data-del-tx="${escapeHtml(tx.id)}" class="p-1.5 text-slate-400 hover:text-rose-600" title="Eliminar">${icon('trash', 'w-3.5 h-3.5')}</button>`
                                                    : ''
                                            }
                                        </div>
                                    </div>
                                `
                                    )
                                    .join('')}
                            </div>
                            <div class="hidden md:block overflow-x-auto">
                                <table class="w-full text-left border-collapse">
                                    <thead>
                                        <tr class="border-b border-slate-100 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                                            <th class="py-3 px-5">Fecha</th>
                                            <th class="py-3 px-5">Detalle</th>
                                            <th class="py-3 px-5">Método</th>
                                            <th class="py-3 px-5 text-right">Monto</th>
                                            <th class="py-3 px-4"></th>
                                        </tr>
                                    </thead>
                                    <tbody class="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                                        ${visibleTx
                                            .map(
                                                (tx) => `
                                            <tr class="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                                                <td class="py-3.5 px-5 text-xs text-slate-500 whitespace-nowrap">${escapeHtml(formatDateES(tx.transaction_date))}</td>
                                                <td class="py-3.5 px-5">
                                                    <div class="font-medium text-slate-900 dark:text-white">${escapeHtml(tx.description)}</div>
                                                    <div class="text-[11px] text-slate-400">${escapeHtml(tx.category)}</div>
                                                </td>
                                                <td class="py-3.5 px-5 text-xs text-slate-500 whitespace-nowrap">${escapeHtml(tx.payment_method)}</td>
                                                <td class="py-3.5 px-5 text-right font-bold whitespace-nowrap ${tx.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}">
                                                    ${tx.type === 'income' ? '+' : '-'}${formatMoney(tx.amount, currency)}
                                                </td>
                                                <td class="py-3.5 px-4 text-right">
                                                    ${
                                                        !tx.appointment_id
                                                            ? `<button type="button" data-del-tx="${escapeHtml(tx.id)}" class="p-1.5 text-slate-400 hover:text-rose-600" title="Eliminar">${icon('trash', 'w-3.5 h-3.5')}</button>`
                                                            : ''
                                                    }
                                                </td>
                                            </tr>
                                        `
                                            )
                                            .join('')}
                                    </tbody>
                                </table>
                            </div>`
                    }
                </div>
            </div>
        </div>
    `;

    container.querySelectorAll('[data-comm-period]').forEach((btn) => {
        btn.addEventListener('click', () => {
            ui.commPeriod = btn.dataset.commPeriod;
            renderFinanceModule(container, state, reloadData);
        });
    });

    container.querySelectorAll('[data-tx-filter]').forEach((btn) => {
        btn.addEventListener('click', () => {
            ui.txFilter = btn.dataset.txFilter;
            renderFinanceModule(container, state, reloadData);
        });
    });

    container.querySelectorAll('[data-pay-worker]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const amt = Number(btn.dataset.payAmount);
            const name = btn.dataset.payName;
            if (!amt || amt <= 0) return;
            if (!confirm(`¿Registrar pago de comisión de ${formatMoney(amt, currency)} para ${name}?`)) return;
            try {
                await createTransaction(state.business.id, {
                    worker_id: btn.dataset.payWorker,
                    type: 'expense',
                    category: 'Nómina',
                    description: `Pago de comisiones a ${name}`,
                    amount: amt,
                    payment_method: 'Transferencia / Efectivo',
                    transaction_date: getTodayISO(),
                });
                showToast(`Pago registrado para ${name}.`, 'success');
                await reloadData();
            } catch (err) {
                showToast(err.message, 'error');
            }
        });
    });

    const txForm = container.querySelector('#quick-tx-form');
    txForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(txForm);
        const btn = container.querySelector('#btn-save-tx');
        btn.disabled = true;
        try {
            await createTransaction(state.business.id, {
                type: fd.get('type'),
                category: fd.get('category'),
                description: fd.get('description'),
                amount: fd.get('amount'),
                transaction_date: fd.get('transaction_date'),
                payment_method: fd.get('payment_method'),
            });
            showToast('Movimiento registrado.', 'success');
            await reloadData();
        } catch (err) {
            showToast(err.message, 'error');
            btn.disabled = false;
        }
    });

    container.querySelectorAll('[data-del-tx]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            if (!confirm('¿Eliminar este movimiento financiero?')) return;
            try {
                await deleteTransaction(state.business.id, btn.dataset.delTx);
                showToast('Movimiento eliminado.', 'success');
                await reloadData();
            } catch (err) {
                showToast(err.message, 'error');
            }
        });
    });
}
