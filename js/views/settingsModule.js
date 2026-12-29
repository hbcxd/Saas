// ============================================================================
// js/views/settingsModule.js
// Ajustes del Negocio: Branding, Storage, Horarios, Servicios, Inventario y Personal
// ============================================================================

import { escapeHtml, sanitizeHexColor, sanitizeSlug, sanitizeUrl } from '../utils/security.js';
import { icon } from '../utils/icons.js';
import { DAY_NAMES_ES, formatMoney } from '../utils/formatters.js';
import {
    adjustInventoryStock,
    createWorkerWithCredentials,
    deleteInventoryItem,
    deleteService,
    deleteWorker,
    saveInventoryItem,
    saveService,
    updateBusinessSettings,
    updateWorker,
} from '../services/dashboardService.js';
import { uploadTenantImage } from '../services/storageService.js';
import { buildPublicBookingUrl } from '../router.js';
import { closeModal, openModal, showToast } from '../utils/ui.js';

export function renderSettingsModule(container, state, reloadData) {
    const subTab = state.settingsTab || 'branding';
    state.settingsTab = subTab;

    container.innerHTML = `
        <div class="space-y-6 animate-fade-up">
            <div>
                <h2 class="font-display text-2xl font-bold text-slate-900 dark:text-white">Ajustes y Configuración</h2>
                <p class="text-sm text-slate-500 dark:text-slate-400">Personaliza tu marca, horarios, catálogo de servicios, inventario y equipo de trabajo.</p>
            </div>

            <!-- Sub-tabs -->
            <div class="flex gap-1.5 overflow-x-auto max-w-full p-1.5 rounded-2xl bg-slate-200/70 dark:bg-slate-800/80 sm:w-fit">
                ${[
                    { id: 'branding', label: 'Branding & Enlace' },
                    { id: 'services', label: 'Horarios & Servicios' },
                    { id: 'inventory', label: 'Inventario' },
                    { id: 'workers', label: 'Personal & Accesos' },
                ]
                    .map(
                        (t) => `<button type="button" data-settings-tab="${t.id}" class="whitespace-nowrap px-3.5 sm:px-4 py-2 rounded-xl text-xs font-semibold transition-all ${subTab === t.id ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'}">${t.label}</button>`
                    )
                    .join('')}
            </div>

            <div id="settings-subview"></div>
        </div>
    `;

    container.querySelectorAll('[data-settings-tab]').forEach((btn) => {
        btn.addEventListener('click', () => {
            state.settingsTab = btn.dataset.settingsTab;
            renderSettingsModule(container, state, reloadData);
        });
    });

    const target = container.querySelector('#settings-subview');
    if (subTab === 'branding') renderBrandingSection(target, state, reloadData);
    if (subTab === 'services') renderScheduleAndServicesSection(target, state, reloadData);
    if (subTab === 'inventory') renderInventorySection(target, state, reloadData);
    if (subTab === 'workers') renderWorkersSection(target, state, reloadData);
}

// ----------------------------------------------------------------------------
// 1. BRANDING & ENLACE PÚBLICO
// ----------------------------------------------------------------------------
function renderBrandingSection(container, state, reloadData) {
    const biz = state.business;
    const publicUrl = buildPublicBookingUrl(biz.slug);
    const primary = sanitizeHexColor(biz.branding?.primaryColor, '#4f46e5');
    const logoUrl = sanitizeUrl(biz.branding?.logoUrl, '');
    const bannerUrl = sanitizeUrl(biz.branding?.bannerUrl, '');

    container.innerHTML = `
        <form id="branding-settings-form" class="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            <div class="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-soft space-y-5">
                <div class="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div class="min-w-0">
                        <span class="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">Tu página pública de reservas</span>
                        <p class="text-xs font-mono text-slate-700 dark:text-slate-200 truncate mt-0.5">${escapeHtml(publicUrl)}</p>
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                        <button type="button" id="btn-copy-pub-url" class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold">${icon('copy', 'w-3.5 h-3.5')} Copiar</button>
                        <a href="${escapeHtml(publicUrl)}" target="_blank" rel="noopener noreferrer" class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold">${icon('externalLink', 'w-3.5 h-3.5')} Ver</a>
                    </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label class="block text-xs font-semibold mb-1.5">Nombre comercial</label>
                        <input type="text" name="name" required value="${escapeHtml(biz.name)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1.5">Slug (/book/slug)</label>
                        <input type="text" name="slug" id="set-biz-slug" required value="${escapeHtml(biz.slug)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-mono" />
                    </div>
                </div>

                <div>
                    <label class="block text-xs font-semibold mb-1.5">Eslogan / Descripción corta</label>
                    <input type="text" name="tagline" value="${escapeHtml(biz.tagline)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                        <label class="block text-xs font-semibold mb-1.5">Teléfono de contacto</label>
                        <input type="tel" name="owner_phone" value="${escapeHtml(biz.owner_phone)}" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1.5">Moneda</label>
                        <select name="currency" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">
                            ${['USD', 'EUR', 'VES', 'COP', 'MXN', 'ARS', 'CLP', 'PEN']
                                .map((c) => `<option value="${c}" ${biz.currency === c ? 'selected' : ''}>${c}</option>`)
                                .join('')}
                        </select>
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1.5">Color de acento</label>
                        <div class="flex items-center gap-2">
                            <input type="color" name="primaryColor" value="${escapeHtml(primary)}" class="w-11 h-10 rounded-xl border border-slate-200 dark:border-slate-700 cursor-pointer bg-transparent" />
                            <span class="text-xs font-mono text-slate-500">${escapeHtml(primary)}</span>
                        </div>
                    </div>
                </div>

                <div>
                    <label class="block text-xs font-semibold mb-1.5">Dirección física</label>
                    <input type="text" name="address" value="${escapeHtml(biz.address)}" placeholder="Av. Principal, Local 4..." class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                </div>

                <button type="submit" id="btn-save-branding" class="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm">
                    Guardar cambios de marca
                </button>
            </div>

            <!-- Subida de Logo y Portada a Supabase Storage -->
            <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-soft space-y-5">
                <h3 class="font-display font-bold text-base text-slate-900 dark:text-white">Imágenes (Supabase Storage)</h3>

                <div>
                    <label class="block text-xs font-semibold mb-2">Logotipo del negocio</label>
                    <div class="flex items-center gap-3">
                        ${
                            logoUrl
                                ? `<img src="${escapeHtml(logoUrl)}" alt="Logo" class="w-16 h-16 rounded-2xl object-cover border border-slate-200 dark:border-slate-700" />`
                                : `<div class="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 text-xs font-bold">Sin logo</div>`
                        }
                        <label class="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold">
                            ${icon('upload', 'w-3.5 h-3.5')}
                            <span>Subir logo</span>
                            <input type="file" id="upload-logo-input" accept="image/jpeg,image/png,image/webp" class="hidden" />
                        </label>
                    </div>
                    <input type="hidden" name="logoUrl" id="hidden-logo-url" value="${escapeHtml(logoUrl)}" />
                </div>

                <div>
                    <label class="block text-xs font-semibold mb-2">Imagen de portada</label>
                    ${
                        bannerUrl
                            ? `<img src="${escapeHtml(bannerUrl)}" alt="Portada" class="w-full h-28 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 mb-2.5" />`
                            : `<div class="w-full h-24 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 text-xs mb-2.5">Sin portada</div>`
                    }
                    <label class="cursor-pointer w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold">
                        ${icon('upload', 'w-3.5 h-3.5')}
                        <span>Subir nueva portada (máx 3MB)</span>
                        <input type="file" id="upload-banner-input" accept="image/jpeg,image/png,image/webp" class="hidden" />
                    </label>
                    <input type="hidden" name="bannerUrl" id="hidden-banner-url" value="${escapeHtml(bannerUrl)}" />
                </div>
            </div>
        </form>
    `;

    container.querySelector('#btn-copy-pub-url')?.addEventListener('click', async () => {
        await navigator.clipboard?.writeText(publicUrl);
        showToast('Enlace público copiado.', 'success');
    });

    container.querySelector('#set-biz-slug')?.addEventListener('input', (e) => {
        e.target.value = sanitizeSlug(e.target.value);
    });

    container.querySelector('#upload-logo-input')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            showToast('Subiendo logotipo...', 'info');
            const url = await uploadTenantImage({
                file,
                bucket: 'business-assets',
                businessId: biz.id,
                prefix: 'logo',
            });
            await updateBusinessSettings(biz.id, {
                ...biz,
                branding: { ...biz.branding, logoUrl: url },
            });
            showToast('Logotipo actualizado.', 'success');
            await reloadData();
        } catch (err) {
            showToast(err.message, 'error');
        }
    });

    container.querySelector('#upload-banner-input')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            showToast('Subiendo portada...', 'info');
            const url = await uploadTenantImage({
                file,
                bucket: 'business-assets',
                businessId: biz.id,
                prefix: 'banner',
            });
            await updateBusinessSettings(biz.id, {
                ...biz,
                branding: { ...biz.branding, bannerUrl: url },
            });
            showToast('Portada actualizada.', 'success');
            await reloadData();
        } catch (err) {
            showToast(err.message, 'error');
        }
    });

    const form = container.querySelector('#branding-settings-form');
    form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        try {
            await updateBusinessSettings(biz.id, {
                name: fd.get('name'),
                slug: fd.get('slug'),
                tagline: fd.get('tagline'),
                owner_phone: fd.get('owner_phone'),
                address: fd.get('address'),
                currency: fd.get('currency'),
                branding: {
                    ...biz.branding,
                    primaryColor: fd.get('primaryColor'),
                    logoUrl: fd.get('logoUrl'),
                    bannerUrl: fd.get('bannerUrl'),
                },
            });
            showToast('Configuración de marca guardada.', 'success');
            await reloadData();
        } catch (err) {
            showToast(err.message, 'error');
        }
    });
}

// ----------------------------------------------------------------------------
// 2. HORARIOS LABORALES & SERVICIOS
// ----------------------------------------------------------------------------
function renderScheduleAndServicesSection(container, state, reloadData) {
    const biz = state.business;

    container.innerHTML = `
        <div class="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
            <!-- Horarios -->
            <form id="schedule-form" class="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-soft space-y-4">
                <h3 class="font-display font-bold text-base text-slate-900 dark:text-white">Horarios de Atención</h3>
                <p class="text-xs text-slate-500">Define los días laborales y de descanso para tu calendario público.</p>

                <div class="space-y-2.5">
                    ${DAY_NAMES_ES.map(({ key, label }) => {
                        const cfg = biz.schedule?.[key] || { active: false, open: '09:00', close: '18:00' };
                        return `
                            <div class="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800">
                                <label class="inline-flex items-center gap-2 text-xs font-semibold min-w-[95px] cursor-pointer">
                                    <input type="checkbox" name="active_${key}" ${cfg.active ? 'checked' : ''} class="rounded text-indigo-600" />
                                    <span>${label}</span>
                                </label>
                                <div class="flex items-center gap-1.5 text-xs ml-auto">
                                    <input type="time" name="open_${key}" value="${escapeHtml(cfg.open || '09:00')}" class="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                                    <span class="text-slate-400">a</span>
                                    <input type="time" name="close_${key}" value="${escapeHtml(cfg.close || '18:00')}" class="px-2 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>

                <button type="submit" class="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">Guardar horarios</button>
            </form>

            <!-- Catálogo de Servicios -->
            <div class="lg:col-span-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-soft space-y-4">
                <div class="flex items-center justify-between gap-3">
                    <div>
                        <h3 class="font-display font-bold text-base text-slate-900 dark:text-white">Servicios (${state.services.length})</h3>
                        <p class="text-xs text-slate-500">Duración, tarifas y fotografías para el portal de reservas.</p>
                    </div>
                    <button type="button" id="btn-add-service" class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">
                        ${icon('plus', 'w-3.5 h-3.5')} Nuevo servicio
                    </button>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    ${state.services
                        .map((s) => {
                            const img = sanitizeUrl(s.image_url, '');
                            return `
                            <div class="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 flex gap-3 items-start">
                                ${
                                    img
                                        ? `<img src="${escapeHtml(img)}" alt="${escapeHtml(s.name)}" class="w-14 h-14 rounded-xl object-cover shrink-0 border border-slate-200 dark:border-slate-700" />`
                                        : `<div class="w-14 h-14 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-400 shrink-0">${icon('sparkles', 'w-5 h-5')}</div>`
                                }
                                <div class="flex-1 min-w-0">
                                    <div class="flex items-center justify-between gap-2">
                                        <h4 class="font-bold text-sm text-slate-900 dark:text-white truncate">${escapeHtml(s.name)}</h4>
                                        <span class="font-bold text-xs text-indigo-600 dark:text-indigo-400">${formatMoney(s.price, biz.currency)}</span>
                                    </div>
                                    <p class="text-[11px] text-slate-500 mt-0.5">${Number(s.duration_minutes)} min · ${s.is_active ? 'Activo' : 'Pausado'}</p>
                                    <div class="mt-2 flex items-center gap-3 text-xs">
                                        <button type="button" data-edit-service="${escapeHtml(s.id)}" class="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline">Editar</button>
                                        <button type="button" data-del-service="${escapeHtml(s.id)}" class="text-rose-500 font-semibold hover:underline">Eliminar</button>
                                    </div>
                                </div>
                            </div>
                        `;
                        })
                        .join('')}
                </div>
            </div>
        </div>
    `;

    const schedForm = container.querySelector('#schedule-form');
    schedForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(schedForm);
        const nextSchedule = {};
        DAY_NAMES_ES.forEach(({ key }) => {
            nextSchedule[key] = {
                active: fd.get(`active_${key}`) === 'on',
                open: fd.get(`open_${key}`) || '09:00',
                close: fd.get(`close_${key}`) || '18:00',
            };
        });
        try {
            await updateBusinessSettings(biz.id, { ...biz, schedule: nextSchedule });
            showToast('Horarios actualizados.', 'success');
            await reloadData();
        } catch (err) {
            showToast(err.message, 'error');
        }
    });

    container.querySelector('#btn-add-service')?.addEventListener('click', () => openServiceModal(null, state, reloadData));
    container.querySelectorAll('[data-edit-service]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const svc = state.services.find((s) => s.id === btn.dataset.editService);
            if (svc) openServiceModal(svc, state, reloadData);
        });
    });
    container.querySelectorAll('[data-del-service]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            if (!confirm('¿Eliminar este servicio?')) return;
            try {
                await deleteService(biz.id, btn.dataset.delService);
                showToast('Servicio eliminado.', 'success');
                await reloadData();
            } catch (err) {
                showToast(err.message, 'error');
            }
        });
    });
}

function openServiceModal(service, state, reloadData) {
    let uploadedUrl = service?.image_url || '';

    openModal({
        title: service ? 'Editar servicio' : 'Nuevo servicio',
        bodyHtml: `
            <form id="service-modal-form" class="space-y-4">
                <div>
                    <label class="block text-xs font-semibold mb-1">Nombre del servicio</label>
                    <input type="text" name="name" required value="${escapeHtml(service?.name || '')}" placeholder="Ej. Corte Degradado + Barba" class="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                </div>
                <div class="grid grid-cols-3 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1">Categoría</label>
                        <input type="text" name="category" value="${escapeHtml(service?.category || 'General')}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1">Duración (min)</label>
                        <input type="number" name="duration_minutes" min="5" max="480" required value="${Number(service?.duration_minutes) || 45}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1">Precio (${escapeHtml(state.business.currency)})</label>
                        <input type="number" name="price" step="0.01" min="0" required value="${Number(service?.price) || 0}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1">Descripción</label>
                    <textarea name="description" rows="2" class="w-full px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm">${escapeHtml(service?.description || '')}</textarea>
                </div>
                <div>
                    <label class="block text-xs font-semibold mb-1.5">Fotografía del servicio</label>
                    <div class="flex items-center gap-3">
                        <img id="svc-photo-preview" src="${escapeHtml(sanitizeUrl(uploadedUrl, ''))}" class="${uploadedUrl ? '' : 'hidden'} w-14 h-14 rounded-xl object-cover border border-slate-200 dark:border-slate-700" />
                        <label class="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800">
                            ${icon('upload', 'w-3.5 h-3.5')}
                            <span id="svc-upload-label">${uploadedUrl ? 'Cambiar foto' : 'Subir foto'}</span>
                            <input type="file" id="svc-photo-input" accept="image/jpeg,image/png,image/webp" class="hidden" />
                        </label>
                    </div>
                </div>
                <label class="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                    <input type="checkbox" name="is_active" ${service?.is_active !== false ? 'checked' : ''} class="rounded text-indigo-600" />
                    <span>Servicio visible en página pública</span>
                </label>
                <button type="submit" class="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">Guardar servicio</button>
            </form>
        `,
        onMount: (backdrop) => {
            backdrop.querySelector('#svc-photo-input')?.addEventListener('change', async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const lbl = backdrop.querySelector('#svc-upload-label');
                lbl.textContent = 'Subiendo...';
                try {
                    uploadedUrl = await uploadTenantImage({
                        file,
                        bucket: 'service-photos',
                        businessId: state.business.id,
                        prefix: 'svc',
                    });
                    const prev = backdrop.querySelector('#svc-photo-preview');
                    prev.src = uploadedUrl;
                    prev.classList.remove('hidden');
                    lbl.textContent = 'Foto lista';
                } catch (err) {
                    showToast(err.message, 'error');
                    lbl.textContent = 'Reintentar subida';
                }
            });

            const form = backdrop.querySelector('#service-modal-form');
            form?.addEventListener('submit', async (e) => {
                e.preventDefault();
                const fd = new FormData(form);
                try {
                    await saveService(state.business.id, {
                        id: service?.id,
                        name: fd.get('name'),
                        category: fd.get('category'),
                        duration_minutes: fd.get('duration_minutes'),
                        price: fd.get('price'),
                        description: fd.get('description'),
                        image_url: uploadedUrl,
                        is_active: fd.get('is_active') === 'on',
                    });
                    closeModal();
                    showToast('Servicio guardado.', 'success');
                    await reloadData();
                } catch (err) {
                    showToast(err.message, 'error');
                }
            });
        },
    });
}

// ----------------------------------------------------------------------------
// 3. INVENTARIO Y RECARGA DE STOCK
// ----------------------------------------------------------------------------
function renderInventorySection(container, state, reloadData) {
    const currency = state.business.currency;
    container.innerHTML = `
        <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-soft space-y-5">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h3 class="font-display font-bold text-base text-slate-900 dark:text-white">Control de Inventario y Suministros</h3>
                    <p class="text-xs text-slate-500">Controla existencias, alertas de stock mínimo y recargas rápidas.</p>
                </div>
                <button type="button" id="btn-add-inv" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">
                    ${icon('plus', 'w-3.5 h-3.5')} Añadir producto
                </button>
            </div>

            ${
                state.inventory.length === 0
                    ? `<div class="py-10 text-center text-sm text-slate-500">Tu inventario está vacío.</div>`
                    : `<div class="overflow-x-auto">
                        <table class="w-full text-left border-collapse text-sm">
                            <thead>
                                <tr class="border-b border-slate-100 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                                    <th class="py-3 px-4">Producto / SKU</th>
                                    <th class="py-3 px-4">Costo / Venta</th>
                                    <th class="py-3 px-4">Stock Actual</th>
                                    <th class="py-3 px-4 text-right">Recarga Rápida</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-slate-100 dark:divide-slate-800">
                                ${state.inventory
                                    .map((item) => {
                                        const low = Number(item.stock_quantity) <= Number(item.min_stock_alert);
                                        return `
                                        <tr>
                                            <td class="py-3.5 px-4">
                                                <div class="font-semibold text-slate-900 dark:text-white">${escapeHtml(item.name)}</div>
                                                <div class="text-xs text-slate-500">${escapeHtml(item.category)}${item.sku ? ` · SKU ${escapeHtml(item.sku)}` : ''}</div>
                                            </td>
                                            <td class="py-3.5 px-4 text-xs">
                                                <div>Costo: <strong>${formatMoney(item.unit_cost, currency)}</strong></div>
                                                <div class="text-slate-500">Venta: ${formatMoney(item.sale_price, currency)}</div>
                                            </td>
                                            <td class="py-3.5 px-4">
                                                <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${low ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300' : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'}">
                                                    ${Number(item.stock_quantity)} ${escapeHtml(item.unit_label)}
                                                    ${low ? '· Bajo' : ''}
                                                </span>
                                            </td>
                                            <td class="py-3.5 px-4 text-right whitespace-nowrap">
                                                <div class="inline-flex items-center gap-1.5">
                                                    <button type="button" data-inv-delta="-1" data-inv-id="${escapeHtml(item.id)}" data-inv-qty="${item.stock_quantity}" class="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800">-1</button>
                                                    <button type="button" data-inv-delta="5" data-inv-id="${escapeHtml(item.id)}" data-inv-qty="${item.stock_quantity}" class="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700">+5</button>
                                                    <button type="button" data-del-inv="${escapeHtml(item.id)}" class="p-1.5 text-slate-400 hover:text-rose-600">${icon('trash', 'w-3.5 h-3.5')}</button>
                                                </div>
                                            </td>
                                        </tr>
                                    `;
                                    })
                                    .join('')}
                            </tbody>
                        </table>
                    </div>`
            }
        </div>
    `;

    container.querySelector('#btn-add-inv')?.addEventListener('click', () => openInventoryModal(state, reloadData));

    container.querySelectorAll('[data-inv-delta]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            const next = Math.max(0, Number(btn.dataset.invQty) + Number(btn.dataset.invDelta));
            try {
                await adjustInventoryStock(state.business.id, btn.dataset.invId, next);
                showToast('Stock actualizado.', 'success');
                await reloadData();
            } catch (err) {
                showToast(err.message, 'error');
            }
        });
    });

    container.querySelectorAll('[data-del-inv]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            if (!confirm('¿Eliminar este producto del inventario?')) return;
            try {
                await deleteInventoryItem(state.business.id, btn.dataset.delInv);
                showToast('Producto eliminado.', 'success');
                await reloadData();
            } catch (err) {
                showToast(err.message, 'error');
            }
        });
    });
}

function openInventoryModal(state, reloadData) {
    openModal({
        title: 'Añadir producto al inventario',
        bodyHtml: `
            <form id="inv-modal-form" class="space-y-4">
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1">Nombre</label>
                        <input type="text" name="name" required placeholder="Ej. Cera Mate 150g" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1">Categoría</label>
                        <input type="text" name="category" value="Insumos" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                </div>
                <div class="grid grid-cols-3 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1">Stock inicial</label>
                        <input type="number" name="stock_quantity" min="0" value="10" required class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1">Alerta mínimo</label>
                        <input type="number" name="min_stock_alert" min="0" value="3" required class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1">Unidad</label>
                        <input type="text" name="unit_label" value="unid." class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1">Costo unitario</label>
                        <input type="number" name="unit_cost" step="0.01" min="0" value="0" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1">Precio venta</label>
                        <input type="number" name="sale_price" step="0.01" min="0" value="0" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                </div>
                <button type="submit" class="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">Guardar producto</button>
            </form>
        `,
        onMount: (backdrop) => {
            const form = backdrop.querySelector('#inv-modal-form');
            form?.addEventListener('submit', async (e) => {
                e.preventDefault();
                const fd = new FormData(form);
                try {
                    await saveInventoryItem(state.business.id, Object.fromEntries(fd.entries()));
                    closeModal();
                    showToast('Producto guardado en inventario.', 'success');
                    await reloadData();
                } catch (err) {
                    showToast(err.message, 'error');
                }
            });
        },
    });
}

// ----------------------------------------------------------------------------
// 4. GESTIÓN DE PERSONAL Y CREDENCIALES DE TRABAJADOR
// ----------------------------------------------------------------------------
function renderWorkersSection(container, state, reloadData) {
    container.innerHTML = `
        <div class="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-soft space-y-5">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h3 class="font-display font-bold text-base text-slate-900 dark:text-white">Equipo de Trabajo y Portal Individual</h3>
                    <p class="text-xs text-slate-500">Cada trabajador recibe sus credenciales propias para visualizar exclusivamente sus citas asignadas.</p>
                </div>
                <button type="button" id="btn-add-worker" class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold">
                    ${icon('plus', 'w-3.5 h-3.5')} Registrar trabajador
                </button>
            </div>

            ${
                state.workers.length === 0
                    ? `<div class="py-10 text-center text-sm text-slate-500">No has agregado trabajadores todavía.</div>`
                    : `<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        ${state.workers
                            .map((w) => {
                                const avatar = sanitizeUrl(w.avatar_url, '');
                                return `
                                <article class="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-4">
                                    <div class="flex items-start gap-3">
                                        ${
                                            avatar
                                                ? `<img src="${escapeHtml(avatar)}" alt="${escapeHtml(w.display_name)}" class="w-12 h-12 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0" />`
                                                : `<div class="w-12 h-12 rounded-full bg-indigo-600 text-white font-bold text-sm flex items-center justify-center shrink-0">${escapeHtml(w.display_name.slice(0, 2).toUpperCase())}</div>`
                                        }
                                        <div class="min-w-0 flex-1">
                                            <div class="flex items-center justify-between gap-2">
                                                <h4 class="font-bold text-sm text-slate-900 dark:text-white truncate">${escapeHtml(w.display_name)}</h4>
                                                <span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300">${Number(w.commission_rate)}%</span>
                                            </div>
                                            <p class="text-xs text-slate-500 truncate">${escapeHtml(w.specialty)}</p>
                                            <p class="text-[11px] text-slate-400 truncate mt-1">${escapeHtml(w.email)}</p>
                                        </div>
                                    </div>
                                    <div class="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                                        <span class="${w.auth_user_id ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600'} font-semibold">
                                            ${w.auth_user_id ? 'Portal vinculado' : 'Acceso pendiente'}
                                        </span>
                                        <div class="flex items-center gap-3">
                                            <button type="button" data-edit-worker="${escapeHtml(w.id)}" class="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline">Editar</button>
                                            <button type="button" data-del-worker="${escapeHtml(w.id)}" class="text-rose-500 font-semibold hover:underline">Eliminar</button>
                                        </div>
                                    </div>
                                </article>
                            `;
                            })
                            .join('')}
                    </div>`
            }
        </div>
    `;

    container.querySelector('#btn-add-worker')?.addEventListener('click', () => openWorkerModal(null, state, reloadData));
    container.querySelectorAll('[data-edit-worker]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const w = state.workers.find((x) => x.id === btn.dataset.editWorker);
            if (w) openWorkerModal(w, state, reloadData);
        });
    });
    container.querySelectorAll('[data-del-worker]').forEach((btn) => {
        btn.addEventListener('click', async () => {
            if (!confirm('¿Eliminar este trabajador?')) return;
            try {
                await deleteWorker(state.business.id, btn.dataset.delWorker);
                showToast('Trabajador eliminado.', 'success');
                await reloadData();
            } catch (err) {
                showToast(err.message, 'error');
            }
        });
    });
}

function openWorkerModal(worker, state, reloadData) {
    let avatarUrl = worker?.avatar_url || '';
    const isEdit = Boolean(worker);

    openModal({
        title: isEdit ? `Editar a ${worker.display_name}` : 'Registrar nuevo trabajador',
        subtitle: isEdit ? 'Actualiza perfil, fotografía o porcentaje de comisión.' : 'Se creará un acceso único con correo y contraseña para su Portal del Trabajador.',
        bodyHtml: `
            <form id="worker-modal-form" class="space-y-4">
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1">Nombre completo</label>
                        <input type="text" name="display_name" required value="${escapeHtml(worker?.display_name || '')}" placeholder="Ej. Carlos Mendoza" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1">Especialidad</label>
                        <input type="text" name="specialty" value="${escapeHtml(worker?.specialty || 'Estilista')}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                </div>
                <div class="grid grid-cols-2 gap-3">
                    <div>
                        <label class="block text-xs font-semibold mb-1">Comisión (%)</label>
                        <input type="number" name="commission_rate" step="0.5" min="0" max="100" required value="${Number(worker?.commission_rate ?? 40)}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                    <div>
                        <label class="block text-xs font-semibold mb-1">Teléfono</label>
                        <input type="tel" name="phone" value="${escapeHtml(worker?.phone || '')}" class="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm" />
                    </div>
                </div>

                ${
                    !isEdit
                        ? `
                    <div class="p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/50 space-y-3">
                        <span class="block text-xs font-bold text-indigo-700 dark:text-indigo-300">Credenciales de acceso al Portal del Trabajador</span>
                        <div>
                            <label class="block text-xs font-semibold mb-1">Correo de acceso</label>
                            <input type="email" name="email" required placeholder="carlos@tunegocio.com" class="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
                        </div>
                        <div>
                            <label class="block text-xs font-semibold mb-1">Contraseña inicial (mín. 8 caracteres)</label>
                            <input type="password" name="password" required minlength="8" placeholder="••••••••" class="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm" />
                        </div>
                    </div>
                `
                        : ''
                }

                <div>
                    <label class="block text-xs font-semibold mb-1.5">Foto de perfil (Storage)</label>
                    <div class="flex items-center gap-3">
                        <img id="wrk-avatar-preview" src="${escapeHtml(sanitizeUrl(avatarUrl, ''))}" class="${avatarUrl ? '' : 'hidden'} w-12 h-12 rounded-full object-cover border border-slate-200 dark:border-slate-700" />
                        <label class="cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800">
                            ${icon('upload', 'w-3.5 h-3.5')}
                            <span id="wrk-upload-label">${avatarUrl ? 'Cambiar foto' : 'Subir foto'}</span>
                            <input type="file" id="wrk-avatar-input" accept="image/jpeg,image/png,image/webp" class="hidden" />
                        </label>
                    </div>
                </div>

                <button type="submit" id="btn-save-worker" class="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold">
                    ${isEdit ? 'Guardar cambios' : 'Crear trabajador y credenciales'}
                </button>
            </form>
        `,
        onMount: (backdrop) => {
            backdrop.querySelector('#wrk-avatar-input')?.addEventListener('change', async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const lbl = backdrop.querySelector('#wrk-upload-label');
                lbl.textContent = 'Subiendo...';
                try {
                    avatarUrl = await uploadTenantImage({
                        file,
                        bucket: 'worker-avatars',
                        businessId: state.business.id,
                        prefix: 'worker',
                    });
                    const prev = backdrop.querySelector('#wrk-avatar-preview');
                    prev.src = avatarUrl;
                    prev.classList.remove('hidden');
                    lbl.textContent = 'Foto lista';
                } catch (err) {
                    showToast(err.message, 'error');
                    lbl.textContent = 'Reintentar';
                }
            });

            const form = backdrop.querySelector('#worker-modal-form');
            form?.addEventListener('submit', async (e) => {
                e.preventDefault();
                const fd = new FormData(form);
                const btn = backdrop.querySelector('#btn-save-worker');
                btn.disabled = true;
                try {
                    if (isEdit) {
                        await updateWorker(state.business.id, worker.id, {
                            display_name: fd.get('display_name'),
                            specialty: fd.get('specialty'),
                            commission_rate: fd.get('commission_rate'),
                            phone: fd.get('phone'),
                            avatar_url: avatarUrl,
                            is_active: true,
                        });
                        showToast('Trabajador actualizado.', 'success');
                    } else {
                        const res = await createWorkerWithCredentials({
                            businessId: state.business.id,
                            displayName: fd.get('display_name'),
                            specialty: fd.get('specialty'),
                            commissionRate: fd.get('commission_rate'),
                            phone: fd.get('phone'),
                            email: fd.get('email'),
                            password: fd.get('password'),
                            avatarUrl,
                        });
                        showToast(
                            res.needsEmailConfirmation
                                ? 'Trabajador creado. Debe confirmar su correo antes de entrar al portal.'
                                : 'Trabajador creado con acceso inmediato al portal.',
                            'success'
                        );
                    }
                    closeModal();
                    await reloadData();
                } catch (err) {
                    showToast(err.message, 'error');
                    btn.disabled = false;
                }
            });
        },
    });
}
