# VeloBook SaaS — Plataforma Multi-Negocio de Reservas, CRM, Finanzas y Personal

Plataforma SaaS multi-tenant diseñada para barberías, spas, salones de belleza y negocios de servicios. Construida con **HTML5 semántico**, **Tailwind CSS**, **JavaScript ES6+ modular** y **Supabase** (PostgreSQL + RLS estricto + Auth + Storage).

---

## 1. Estructura del Proyecto

```
Saas/
├── index.html                      # Entrypoint SPA (Tailwind CDN + SDK Supabase + ES6 Module)
├── README.md                       # Guía de arquitectura y despliegue
├── assets/
│   └── styles.css                  # Variables CSS de branding dinámico y micro-animaciones
├── supabase/
│   ├── 01_schema.sql               # Tablas, relaciones FK, constraints e índices
│   ├── 02_rls_policies.sql         # Políticas estrictas RLS y triggers anti-escalación
│   ├── 03_functions_and_rpcs.sql   # Aprovisionamiento automático, reservas públicas y sistema Master
│   └── 04_storage.sql              # Buckets de Storage y políticas por carpeta tenant
└── js/
    ├── main.js                     # Bootstrap, guardas de sesión/rol y montaje de vistas
    ├── router.js                   # Enrutador SPA (/book/[slug], #/book/[slug], ?slug=...)
    ├── config/
    │   └── supabaseClient.js       # Inicialización de Supabase JS Client (principal + efímero)
    ├── services/
    │   ├── authService.js          # Registro multi-negocio, login y manejo seguro de sesión
    │   ├── bookingService.js       # Consumo de RPCs públicas para /book/[slug]
    │   ├── dashboardService.js     # CRUD aislado del Propietario y contexto del Trabajador
    │   ├── masterService.js        # RPCs exclusivos del Superusuario Master
    │   └── storageService.js       # Subida validada de imágenes a Supabase Storage
    ├── utils/
    │   ├── formatters.js           # Monedas, fechas, horas y cálculo de bloques disponibles
    │   ├── icons.js                # Íconos SVG integrados
    │   ├── security.js             # Escapado XSS, validación URL/HEX/Email/Teléfono/Slug
    │   ├── theme.js                # Modo claro/oscuro y variables CSS de marca por negocio
    │   └── ui.js                   # Modales accesibles y notificaciones Toast
    └── views/
        ├── landingView.js          # Landing page SaaS
        ├── authView.js             # Login/Registro de Negocios, Trabajadores y Acceso Master
        ├── publicBookingView.js    # Portal público de reservas (/book/[slug])
        ├── ownerDashboardView.js   # Shell del Dashboard privado del Propietario
        ├── appointmentsModule.js   # Citas (Calendario + Lista + Filtros + Completar cita)
        ├── clientsModule.js        # CRM de Clientes (historial, frecuencia y notas)
        ├── financeModule.js        # Entradas, salidas rápidas y tarjetas de comisiones
        ├── settingsModule.js       # Branding, horarios, servicios, inventario y personal
        ├── workerPortalView.js     # Portal exclusivo del Trabajador (solo sus citas)
        └── masterPortalView.js     # Consola Master (Vicsebar99) de monitoreo global
```

---

## 2. Guía de Despliegue paso a paso

### Paso 1: Crear proyecto en Supabase y ejecutar los scripts SQL
1. Ingresa a [Supabase](https://supabase.com/) y crea un nuevo proyecto.
2. Ve a **SQL Editor → New Query** y ejecuta los archivos en este orden estricto:
   1. `supabase/01_schema.sql`
   2. `supabase/02_rls_policies.sql`
   3. `supabase/03_functions_and_rpcs.sql`
   4. `supabase/04_storage.sql`

> **Nota sobre confirmación de correo en Auth:**
> Para pruebas inmediatas en desarrollo, puedes desactivar temporalmente *Confirm email* en **Authentication → Providers → Email**. Con la opción activada también funciona sin errores porque el trigger `handle_new_auth_user` aprovisiona el tenant atómicamente en PostgreSQL al crearse el usuario.

### Paso 2: Conectar credenciales en el Frontend
1. En tu panel de Supabase ve a **Project Settings → API**.
2. Copia el **Project URL** y la clave pública **anon / public** (nunca uses `service_role` en frontend).
3. Edita `js/config/supabaseClient.js`:
   ```js
   export const SUPABASE_CONFIG = {
       url: 'https://TU-PROYECTO-REAL.supabase.co',
       anonKey: 'TU-ANON-KEY-REAL',
   };
   ```

### Paso 3: Ejecutar localmente o publicar en producción
Los módulos ES6 (`<script type="module">`) requieren servirse por HTTP/HTTPS (no abrir directamente como `file://`).

- **Localmente:**
  ```bash
  npx serve .
  # o con Python:
  python -m http.server 5500
  ```
- **Producción (Vercel / Netlify / Cloudflare Pages):**
  Sube la raíz del proyecto como sitio estático. Si deseas usar URLs limpias `/book/[slug]` sin `#`, agrega una regla de rewrite SPA hacia `/index.html`. Tanto `/book/tu-negocio` como `/#/book/tu-negocio` funcionan automáticamente.

---

## 3. Credenciales Iniciales del Superusuario Master

- **Ruta de acceso:** `/#/master-access` (o botón **Consola Master** en el pie de página de inicio).
- **Usuario inicial:** `Vicsebar99`
- **Contraseña inicial:** `Ve-20092024`

> Por seguridad, estas credenciales se almacenan con hash **bcrypt** (`pgcrypto`) en la tabla aislada `public.master_accounts` sin políticas públicas RLS. Desde el botón **Cambiar credenciales** dentro del Panel Master puedes actualizar tanto el usuario como la contraseña en cualquier momento.
