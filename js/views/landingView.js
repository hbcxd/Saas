// ============================================================================
// js/views/landingView.js
// Página de inicio SaaS minimalista estilo Apple / Stripe
// ============================================================================

import { escapeHtml } from '../utils/security.js';
import { icon } from '../utils/icons.js';
import { navigateTo } from '../router.js';
import { bindThemeToggleButtons, renderThemeToggleButton } from '../utils/ui.js';
import { isSupabaseConfigured } from '../config/supabaseClient.js';

export function renderLandingView(container, sessionCtx) {
    const isLoggedIn = Boolean(sessionCtx?.profile);
    const configured = isSupabaseConfigured();

    container.innerHTML = `
        <div class="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
            <!-- Navbar -->
            <header class="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/80 dark:bg-slate-950/80 glass-surface">
                <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
                    <div class="flex items-center gap-2.5">
                        <div class="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-glow">
                            ${icon('sparkles', 'w-5 h-5')}
                        </div>
                        <div>
                            <span class="font-display font-bold text-lg tracking-tight text-slate-900 dark:text-white">VeloBook</span>
                            <span class="hidden sm:inline-block ml-1.5 text-[11px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">SaaS</span>
                        </div>
                    </div>

                    <nav class="flex items-center gap-2 sm:gap-3">
                        ${renderThemeToggleButton()}
                        ${
                            isLoggedIn
                                ? `<button type="button" id="btn-go-panel" class="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition-all">
                                        <span>Ir a mi panel</span>
                                        ${icon('arrowRight', 'w-4 h-4')}
                                   </button>`
                                : `<button type="button" id="btn-nav-login" class="px-3.5 py-2 rounded-xl text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                                        Iniciar sesión
                                   </button>
                                   <button type="button" id="btn-nav-register" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition-all">
                                        <span>Crear negocio</span>
                                        ${icon('arrowRight', 'w-4 h-4')}
                                   </button>`
                        }
                    </nav>
                </div>
            </header>

            ${
                !configured
                    ? `<div class="bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800/60 px-4 py-2.5 text-center text-xs sm:text-sm text-amber-800 dark:text-amber-200">
                            <strong>Configuración pendiente:</strong> Agrega tu <code>SUPABASE_URL</code> y <code>SUPABASE_ANON_KEY</code> en <code>js/config/supabaseClient.js</code> y ejecuta los scripts SQL en Supabase.
                       </div>`
                    : ''
            }

            <!-- Hero -->
            <main class="flex-1">
                <section class="relative overflow-hidden pt-16 pb-20 sm:pt-24 sm:pb-28">
                    <div class="absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-100/70 via-transparent to-transparent dark:from-indigo-950/40"></div>
                    <div class="max-w-5xl mx-auto px-4 sm:px-6 text-center animate-fade-up">
                        <div class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-indigo-200 dark:border-indigo-800/60 bg-white/80 dark:bg-slate-900/80 text-xs font-semibold text-indigo-600 dark:text-indigo-300 mb-6 shadow-sm">
                            ${icon('shield', 'w-3.5 h-3.5')}
                            <span>Arquitectura Multi-Tenant Aislada con Supabase RLS</span>
                        </div>
                        <h1 class="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.08]">
                            Gestiona citas, personal y finanzas desde una sola plataforma.
                        </h1>
                        <p class="mt-6 text-base sm:text-lg text-slate-600 dark:text-slate-400 max-w-2xl mx-auto leading-relaxed">
                            Diseñada para barberías, spas, salones y estudios modernos. Obtén tu propio enlace de reservas <code class="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-xs font-mono">/book/tu-negocio</code>, CRM de clientes, control de comisiones y portal exclusivo para cada trabajador.
                        </p>

                        <div class="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3.5">
                            <button type="button" id="btn-hero-start" class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow-glow transition-all hover:-translate-y-0.5">
                                <span>Registrar mi negocio gratis</span>
                                ${icon('arrowRight', 'w-4 h-4')}
                            </button>
                            <button type="button" id="btn-hero-login" class="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-800 dark:text-slate-100 font-semibold text-sm shadow-soft transition-all">
                                <span>Acceso Negocio / Trabajador</span>
                            </button>
                        </div>

                        <!-- Buscador rápido de portal público -->
                        <form id="quick-slug-form" class="mt-10 max-w-md mx-auto flex items-center gap-2 p-1.5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-soft">
                            <span class="pl-3 text-xs font-mono text-slate-400">/book/</span>
                            <input type="text" id="quick-slug-input" placeholder="nombre-del-negocio" class="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none py-2" />
                            <button type="submit" class="px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 transition-opacity">
                                Abrir reservas
                            </button>
                        </form>
                    </div>
                </section>

                <!-- Features Grid -->
                <section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-24">
                    <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                        ${[
                            {
                                ic: 'calendar',
                                title: 'Agenda Inteligente',
                                desc: 'Calendario semanal y por lista con portal público personalizado y bloqueo anti-doble reserva.',
                            },
                            {
                                ic: 'users',
                                title: 'CRM & Personal',
                                desc: 'Historial de visitas, notas por cliente y portal individual sincronizado para cada especialista.',
                            },
                            {
                                ic: 'dollar',
                                title: 'Finanzas & Comisiones',
                                desc: 'Ingresos automáticos al completar citas, registro rápido de gastos y cálculo transparente de comisiones.',
                            },
                            {
                                ic: 'package',
                                title: 'Branding & Stock',
                                desc: 'Logo, colores de acento, horarios laborales, fotos en Supabase Storage e inventario con alertas.',
                            },
                        ]
                            .map(
                                (f) => `
                            <article class="p-6 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-soft hover:shadow-md transition-all">
                                <div class="w-10 h-10 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-4">
                                    ${icon(f.ic, 'w-5 h-5')}
                                </div>
                                <h3 class="font-display font-bold text-base text-slate-900 dark:text-white">${escapeHtml(f.title)}</h3>
                                <p class="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">${escapeHtml(f.desc)}</p>
                            </article>
                        `
                            )
                            .join('')}
                    </div>
                </section>
            </main>

            <footer class="border-t border-slate-200/80 dark:border-slate-800/80 py-6 px-4 text-center text-xs text-slate-500 dark:text-slate-400 flex flex-col sm:flex-row items-center justify-between max-w-7xl w-full mx-auto gap-3">
                <span>VeloBook SaaS — Plataforma Multi-Negocio Segura</span>
                <button type="button" id="btn-master-entry" class="inline-flex items-center gap-1.5 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
                    ${icon('lock', 'w-3.5 h-3.5')}
                    <span>Consola Master</span>
                </button>
            </footer>
        </div>
    `;

    bindThemeToggleButtons(container);

    container.querySelector('#btn-go-panel')?.addEventListener('click', () => {
        navigateTo(sessionCtx.profile.role === 'worker' ? '/worker' : '/dashboard');
    });
    container.querySelector('#btn-nav-login')?.addEventListener('click', () => navigateTo('/login'));
    container.querySelector('#btn-nav-register')?.addEventListener('click', () => navigateTo('/register'));
    container.querySelector('#btn-hero-start')?.addEventListener('click', () => navigateTo('/register'));
    container.querySelector('#btn-hero-login')?.addEventListener('click', () => navigateTo('/login'));
    container.querySelector('#btn-master-entry')?.addEventListener('click', () => navigateTo('/master-access'));

    container.querySelector('#quick-slug-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const val = container.querySelector('#quick-slug-input')?.value?.trim().toLowerCase();
        if (val) navigateTo(`/book/${encodeURIComponent(val)}`);
    });
}
