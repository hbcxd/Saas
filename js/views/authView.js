// ============================================================================
// js/views/authView.js
// Autenticación diferenciada: Negocios, Trabajadores y Superusuario Master
// ============================================================================

import { escapeHtml, sanitizeSlug } from '../utils/security.js';
import { icon } from '../utils/icons.js';
import { navigateTo } from '../router.js';
import { registerBusinessOwner, signInWithEmail } from '../services/authService.js';
import { masterLogin } from '../services/masterService.js';
import { bindThemeToggleButtons, renderThemeToggleButton, showToast } from '../utils/ui.js';

export function renderAuthView(container, mode = 'login', onAuthSuccess) {
    const isMaster = mode === 'master';
    const isRegister = mode === 'register';

    container.innerHTML = `
        <div class="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 px-4 py-8">
            <div class="max-w-md w-full mx-auto flex items-center justify-between mb-8">
                <button type="button" id="auth-back-home" class="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors">
                    ${icon('chevronLeft', 'w-4 h-4')}
                    <span>Inicio</span>
                </button>
                ${renderThemeToggleButton()}
            </div>

            <div class="max-w-md w-full mx-auto my-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-soft p-7 sm:p-8 animate-fade-up">
                ${
                    isMaster
                        ? renderMasterLoginForm()
                        : renderStandardAuthForm(isRegister)
                }
            </div>
        </div>
    `;

    bindThemeToggleButtons(container);
    container.querySelector('#auth-back-home')?.addEventListener('click', () => navigateTo('/'));

    if (isMaster) {
        bindMasterAuthEvents(container, onAuthSuccess);
    } else {
        bindStandardAuthEvents(container, isRegister, onAuthSuccess);
    }
}

function renderStandardAuthForm(isRegister) {
    return `
        <div class="flex items-center gap-3 mb-6">
            <div class="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-glow">
                ${icon('store', 'w-5 h-5')}
            </div>
            <div>
                <h1 class="font-display text-xl font-bold text-slate-900 dark:text-white">
                    ${isRegister ? 'Crea tu espacio SaaS' : 'Bienvenido de nuevo'}
                </h1>
                <p class="text-xs text-slate-500 dark:text-slate-400">
                    ${isRegister ? 'Aprovisiona tu negocio aislado en segundos' : 'Acceso para Propietarios y Trabajadores'}
                </p>
            </div>
        </div>

        <!-- Tabs Login / Registro -->
        <div class="grid grid-cols-2 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800/80 mb-6">
            <button type="button" data-auth-tab="login" class="py-2 rounded-xl text-xs font-semibold transition-all ${!isRegister ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 dark:text-slate-400'}">
                Iniciar sesión
            </button>
            <button type="button" data-auth-tab="register" class="py-2 rounded-xl text-xs font-semibold transition-all ${isRegister ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 dark:text-slate-400'}">
                Registrar negocio
            </button>
        </div>

        ${
            isRegister
                ? `
            <form id="register-business-form" class="space-y-4">
                <div>
                    <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Nombre del negocio</label>
                    <input type="text" name="businessName" id="reg-biz-name" required placeholder="Ej. Studio Aura Barbería" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">URL pública (/book/slug)</label>
                    <div class="flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 overflow-hidden focus-within:ring-2 focus-within:ring-indigo-500">
                        <span class="px-3 text-xs font-mono text-slate-400 border-r border-slate-200 dark:border-slate-700">/book/</span>
                        <input type="text" name="slug" id="reg-biz-slug" required placeholder="studio-aura" class="flex-1 px-3 py-2.5 bg-transparent text-sm focus:outline-none" />
                    </div>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Tu nombre</label>
                        <input type="text" name="fullName" required placeholder="Nombre completo" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                    </div>
                    <div>
                        <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Teléfono</label>
                        <input type="tel" name="phone" required placeholder="+58 412 0000000" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                    </div>
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Correo electrónico</label>
                    <input type="email" name="email" required placeholder="dueno@tunegocio.com" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Contraseña (mín. 8 caracteres)</label>
                    <input type="password" name="password" required minlength="8" placeholder="••••••••" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                </div>
                <button type="submit" id="btn-submit-register" class="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-glow transition-all">
                    Crear mi negocio ahora
                </button>
            </form>
        `
                : `
            <form id="login-user-form" class="space-y-4">
                <div>
                    <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Correo electrónico</label>
                    <input type="email" name="email" required placeholder="correo@ejemplo.com" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                </div>
                <div>
                    <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Contraseña</label>
                    <input type="password" name="password" required placeholder="••••••••" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
                </div>
                <div class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                    El sistema detecta automáticamente si ingresas como <strong>Propietario</strong> (Dashboard completo) o como <strong>Trabajador</strong> (Portal de citas sincronizado).
                </div>
                <button type="submit" id="btn-submit-login" class="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-glow transition-all">
                    Entrar a la plataforma
                </button>
            </form>
        `
        }
    `;
}

function renderMasterLoginForm() {
    return `
        <div class="flex items-center gap-3 mb-6">
            <div class="w-10 h-10 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 flex items-center justify-center">
                ${icon('shield', 'w-5 h-5')}
            </div>
            <div>
                <h1 class="font-display text-xl font-bold text-slate-900 dark:text-white">Acceso Superusuario Master</h1>
                <p class="text-xs text-slate-500 dark:text-slate-400">Zona exclusiva de administración global SaaS</p>
            </div>
        </div>

        <form id="master-login-form" class="space-y-4">
            <div>
                <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Usuario Master</label>
                <input type="text" name="username" required autocomplete="username" placeholder="Usuario maestro" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            </div>
            <div>
                <label class="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Contraseña</label>
                <input type="password" name="password" required autocomplete="current-password" placeholder="••••••••••••" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            </div>
            <button type="submit" id="btn-submit-master" class="w-full py-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-semibold hover:opacity-90 transition-opacity">
                Verificar y acceder
            </button>
        </form>
    `;
}

function bindStandardAuthEvents(container, isRegister, onAuthSuccess) {
    container.querySelectorAll('[data-auth-tab]').forEach((tab) => {
        tab.addEventListener('click', () => {
            const target = tab.dataset.authTab;
            navigateTo(target === 'register' ? '/register' : '/login');
        });
    });

    if (isRegister) {
        const nameInput = container.querySelector('#reg-biz-name');
        const slugInput = container.querySelector('#reg-biz-slug');
        let manualSlug = false;
        slugInput?.addEventListener('input', () => {
            manualSlug = true;
            slugInput.value = sanitizeSlug(slugInput.value);
        });
        nameInput?.addEventListener('input', () => {
            if (!manualSlug && slugInput) {
                slugInput.value = sanitizeSlug(nameInput.value);
            }
        });

        const form = container.querySelector('#register-business-form');
        form?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = container.querySelector('#btn-submit-register');
            const fd = new FormData(form);
            btn.disabled = true;
            btn.textContent = 'Creando espacio aislado...';
            try {
                const res = await registerBusinessOwner({
                    businessName: fd.get('businessName'),
                    slug: fd.get('slug'),
                    fullName: fd.get('fullName'),
                    phone: fd.get('phone'),
                    email: fd.get('email'),
                    password: fd.get('password'),
                });
                if (res.needsEmailConfirmation) {
                    showToast('¡Negocio creado! Revisa tu correo para confirmar la cuenta antes de iniciar sesión.', 'success');
                    navigateTo('/login');
                } else {
                    showToast('¡Bienvenido! Tu negocio ha sido aprovisionado.', 'success');
                    await onAuthSuccess();
                }
            } catch (err) {
                showToast(err.message || 'No se pudo completar el registro.', 'error');
            } finally {
                btn.disabled = false;
                btn.textContent = 'Crear mi negocio ahora';
            }
        });
    } else {
        const form = container.querySelector('#login-user-form');
        form?.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = container.querySelector('#btn-submit-login');
            const fd = new FormData(form);
            btn.disabled = true;
            btn.textContent = 'Verificando credenciales...';
            try {
                await signInWithEmail({
                    email: fd.get('email'),
                    password: fd.get('password'),
                });
                showToast('Sesión iniciada correctamente.', 'success');
                await onAuthSuccess();
            } catch (err) {
                showToast(err.message || 'Credenciales incorrectas.', 'error');
            } finally {
                btn.disabled = false;
                btn.textContent = 'Entrar a la plataforma';
            }
        });
    }
}

function bindMasterAuthEvents(container, onAuthSuccess) {
    const form = container.querySelector('#master-login-form');
    form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = container.querySelector('#btn-submit-master');
        const fd = new FormData(form);
        btn.disabled = true;
        btn.textContent = 'Validando acceso Master...';
        try {
            await masterLogin(fd.get('username'), fd.get('password'));
            showToast('Acceso Master concedido.', 'success');
            if (typeof onAuthSuccess === 'function') {
                navigateTo('/master');
            }
        } catch (err) {
            showToast(err.message || 'Acceso denegado.', 'error');
        } finally {
            btn.disabled = false;
            btn.textContent = 'Verificar y acceder';
        }
    });
}
