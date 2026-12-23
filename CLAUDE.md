# Metanoia SMX — Panel de Gestión Interno

## Contexto del proyecto

Panel web interno para **Metanoia SMX**, empresa de capacitación médica en simulación de Salta, Argentina. Tiene dos sociedades: **SUDES** (cursos de simulación médica) y **POINTERS** (logística/servicios).

**Stack:** HTML/CSS/JS monolítico (sin framework) + Supabase (PostgreSQL + Auth + Edge Functions) + GitHub Pages (hosting).

**URL producción:** https://panel.metanoiasme.com/ (desde el 4 Dic 2026; la vieja https://tomaslarran.github.io/METANOIASMX/ redirige)
**Repo:** https://github.com/tomaslarran/METANOIASMX  
**Supabase project:** jppxmdvddvbsvymogvcp.supabase.co

**Cierre de balance:** El balance se cierra el **30 de junio** de cada año. Las facturas (`comprobantes_compra`) con fecha ≤ 30/06 de cada ejercicio se marcan con `estado = 'cerrado'` — quedan archivadas sin generar movimiento de caja ni aparecer como pendientes de pago. El ejercicio limpio arranca el 01/07.

---

## Arquitectura

### Frontend
- **Un solo archivo:** `index.html` (~800KB) — todo el HTML, CSS y JS en un archivo
- **Sin framework** — vanilla JS, sin React/Vue/etc.
- **PWA** — service worker (`sw.js`) + manifest (`manifest.json`)
- **Supabase REST API** via función `sb(path, opts)` — wrapper con auto-refresh de token JWT
- **Auth:** Supabase Auth con email/password. Session en `sessionStorage` como `smx_session`

### Backend
- **Supabase PostgreSQL** — base de datos principal
- **Supabase Edge Functions** (Deno/TypeScript) en `supabase/functions/`
- **GitHub Pages** — hosting estático del frontend

### Librerías CDN (cargadas dinámicamente)
- `xlsx` — parseo de archivos Excel
- `jsPDF` — generación de PDFs
- `qrcode-generator` — QR codes
- `Chart.js` — gráficos
- `marked` — markdown rendering
- `mammoth` — extracción de texto de archivos .docx (cargado dinámicamente en chat IA de cursos)

---

## Módulos del panel

| Módulo | ID | Descripción |
|---|---|---|
| Alertas | `pg-alertas` | Dashboard principal con KPIs |
| Tareas | `pg-tareas` | Kanban de tareas del equipo |
| Reuniones | `pg-reuniones` | Gestión de reuniones |
| Comunicaciones | `pg-comunicaciones` | RRSS, métricas, agente IA, videos |
| Cursos | `pg-cursos` | Gestión de cursos de simulación |
| Alumnos | `pg-alumnos` | Base de alumnos |
| Proveedores | `pg-proveedores` | Proveedores externos |
| Instructores | `pg-instructores` | Equipo de instructores |
| Inventario | `pg-inventario` | Control de stock |
| Calendario | `pg-calendario` | Calendario unificado |
| Gráficos | `pg-graficos` | Analytics y reportes |
| Cash Flow | `pg-cashflow` | Finanzas: resumen, préstamos, cobranzas, inversiones, conciliación bancaria, caja |
| Sueldos | `pg-sueldos` | Gestión de honorarios |
| Impuestos | `pg-impuestos` | IVA, IIBB, autónomos, ganancias |
| Comprobantes | `pg-comprobantes` | Facturas de proveedores |
| Cuentas Corrientes | `pg-cuentas` | Cuentas de proveedores |
| Notificaciones | `pg-notif` | Preferencias de notificaciones + 2FA TOTP |
| Usuarios | `pg-usuarios` | Gestión de roles |
| Rutinas | `pg-rutinas` | Tareas recurrentes |
| Oportunidades | `pg-oportunidades` | Intake de oportunidades: Mario carga ideas, Amparo procesa con estados PEV |

---

## Roles de usuario

| Rol | Acceso |
|---|---|
| `admin` | Todo |
| `comunicaciones` | Tareas propias + Comunicaciones + Cursos + Calendario (solo cursos) + Notificaciones |
| `instructor` | Tareas propias + Cursos + Calendario (solo cursos) + Alumnos + Notificaciones |
| `logistica` | Tareas propias + Comprobantes (solo propios) + Cuentas + Notificaciones |
| `proveedor` | Portal externo propio |

**Implementación:** CSS classes en `body` (`rol-comunicaciones`, `rol-instructor`, `rol-logistica`). Los nav items tienen clases `comu-visible`, `inst-visible`, `logi-visible`.

**Página inicial por rol** (función `enterPanel`): admin→alertas, comunicaciones→comunicaciones, instructor→cursos, logistica→comprobantes.

---

## Edge Functions

| Función | Descripción |
|---|---|
| `agente-comunicaciones` | Agente IA para RRSS: analiza métricas, valida captions, genera prompts de video, busca tendencias (Tavily API) |
| `agente-financiero` | Agente IA financiero: lee todas las tablas de CF y responde preguntas |
| `agente-cursos` | Agente IA para gestión de cursos (reglas calendario, feriados 2026) |
| `agente-tareas` | Agente IA para gestión de tareas |
| `agente-ejecutivo` | Agente ejecutivo general |
| `agente-mensajes` | Bot 24/7 para Instagram DM / Facebook Messenger / WhatsApp: responde con Claude Haiku, escala al equipo, ignora autorespuestas, lee reglas aprobadas de `agente_mejoras` |
| `agente-oportunidades` | Agente IA analista de oportunidades con contexto multi-dominio |
| `analizar-feedback` | Lee feedback semanal de `mensajes_publico` con comentario, genera reglas con Claude y las guarda en `agente_mejoras` como pendientes |
| `sync-instagram` | Sincroniza posts de Instagram (@metanoiasmx) y Facebook (Metanoiasme.ok, ID: 478694861999786) con Supabase |
| `sync-linkedin` | Sincroniza posts de LinkedIn (org ID: 105737703) — **pendiente aprobación Community Management API** |
| `iniciar-reunion` | Inicia reunión con agente IA (AssemblyAI transcripción) |
| `verificar-reunion` | Verifica estado de reunión y analiza con Claude |
| `leer-factura` | Lee facturas con visión de Claude |
| `whatsapp-agente` | Carga de facturas por WhatsApp via Twilio (flujo conversacional multi-paso) |
| `enviar-diplomas` | Envío automático de diplomas por email (SMTP) al finalizar curso |
| `agente-promociones` | Busca promociones de medios de pago (Viumi, Payway, Banco Macro, Mercado Pago, ICBC) con Tavily + Claude, semanal via pg_cron, requiere aprobación manual antes de contar como vigente |

**Secrets de Supabase:**
- `ANTHROPIC_API_KEY` — Claude API
- `META_ACCESS_TOKEN` — Instagram (@metanoiasmx, ID: 17841470857318268)
- `META_FB_PAGE_TOKEN` — Facebook Page (Metanoiasme.ok, ID: 478694861999786) — **token permanente via Usuario del Sistema** (ver nota técnica #1)
- `META_APP_SECRET` — para verificación firma webhook `X-Hub-Signature-256`
- `META_WH_VERIFY_TOKEN` — token verificación webhook Meta (agente-mensajes)
- `META_WA_TOKEN` — WhatsApp Business API token
- `WA_PHONE_NUMBER_ID` — ID del número de WhatsApp Business
- `WA_AMPARO`, `WA_VALENTINA`, `WA_DANI`, `WA_FLOR` — números WA del equipo para escalación
- `TAVILY_API_KEY` — búsqueda web para agente comunicaciones (reutilizado también por `agente-promociones`)
- `CRON_SECRET` — autentica llamadas programadas (pg_cron) a edge functions sin sesión de usuario (`check-alertas-pagos`, `agente-promociones`)
- `LINKEDIN_ACCESS_TOKEN` — LinkedIn OAuth token (app "Panel Metanoia", vence cada 2 meses)
- `GROQ_API_KEY` — transcripción de audio (Whisper) en agente-mensajes
- `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` — integración WhatsApp via Twilio (whatsapp-agente)
- `ASSEMBLYAI_API_KEY` — transcripción de reuniones

---

## Tablas principales de Supabase

### Core
- `usuarios` — equipo interno (id, nombre, email, rol, activo)
- `tareas` — kanban (nombre, status, prioridad, assignees[], fecha_vencimiento, categoria)
- `notificaciones` — bell notifications (usuario_id, tipo, mensaje, leida, tarea_id)
- `notificaciones_config` — preferencias por usuario

### Cursos
- `cursos` — (nombre, estado, fecha_inicio, fecha_fin, arancel, cupos_max, certificado, etc.)
- `curso_tareas` — checklist de tareas por curso
- `curso_costos` — ítems de costo por curso
- `inscripciones` — alumnos inscriptos (alumno_id, curso_id, estado, monto, cuotas)
- `alumnos` — base de alumnos (nombre, apellido, dni, email, institucion)
- `instructores` — equipo instructores
- `plantillas_curso` — templates de cursos

### Finanzas
- `cf_conceptos` — conceptos del cash flow
- `cf_valores` — valores proyectados/reales por período
- `cf_prestamos` — préstamos activos
- `cf_cobranzas` — cobranzas/cheques
- `cf_inversiones` — inversiones
- `cf_inversiones_movimientos` — movimientos de inversiones
- `cf_empleados` — empleados/honorarios
- `cf_pagos_empleados` — pagos realizados
- `rendimientos_diarios` — rendimientos diarios de inversiones
- `inflacion_mensual` — inflación mensual
- `banco_movimientos` — movimientos del Banco Macro para conciliación (sociedad, fecha, concepto, importe, saldo, conciliado, match_*)
- `caja_movimientos` — movimientos diarios de caja (sociedad, fecha, tipo, concepto, categoria, monto, observaciones)
- `promociones_pago` — promociones de medios de pago (fuente, título, descuento/cuotas, vigencia, estado pendiente/aprobada/rechazada)
- `comprobantes_compra` — facturas de proveedores (cargado_por, proveedor, total, fecha, sociedad, estado)
- `cuenta_corriente` — cuentas corrientes de proveedores

### Comunicaciones
- `publicaciones` — posts de RRSS (plataforma, tipo, fecha_publicacion, likes, alcance, guardados, comentarios, ig_media_id)
- `videos_ia` — videos generados con IA
- `mensajes_publico` — conversaciones del agente de mensajes (plataforma, from_id, from_name, mensaje, respuesta, estado, feedback, feedback_comentario, escalado, motivo_escalado, wa_message_id)
- `agente_mejoras` — reglas aprobadas/pendientes/rechazadas para el agente de mensajes (regla, motivo, estado, feedback_count)

### Oportunidades
- `oportunidades` — intake de oportunidades con 12 campos PEV (idea_cruda, definicion, linea_negocio, ejecutor, estado, fit_estrategico, etc.)

### Otros
- `proveedores` — proveedores externos
- `inventario` — control de stock
- `reuniones` — reuniones del equipo (transcripcion, transcripcion_diarizada, resumen, decisiones, tareas_extraidas, assembly_job_id)
- `rutinas` — tareas recurrentes
- `wpp_sesiones` — sesiones activas de carga de facturas por WhatsApp (telefono, tipo, paso, datos)
- `panel_errores` — errores del panel logueados automáticamente por `sb()` (modulo, path, mensaje, pagina_activa)

---

## Patrones de código importantes

### Llamadas a Supabase
```javascript
// GET
const data = await sb("tabla?select=*&order=created_at.desc");

// POST
const [created] = await sb("tabla", {method:"POST", body: JSON.stringify(obj)});

// PATCH
await sb(`tabla?id=eq.${id}`, {method:"PATCH", body: JSON.stringify(updates)});

// DELETE
await sb(`tabla?id=eq.${id}`, {method:"DELETE"});
```

### Navegación entre páginas
```javascript
goPage('nombre_pagina', document.getElementById('nav-nombre_pagina'));
```

### Toast notifications
```javascript
toast("Mensaje", "ok");  // verde
toast("Mensaje", "err"); // rojo
toast("Mensaje", "inf"); // info
```

### Modales
```javascript
openModal("modal-id");
closeModal("modal-id");
```

### Deploy
```bash
# Todo se hace con git push - GitHub Pages sirve automáticamente
git add index.html
git commit -m "descripción"
git push
# Edge functions se deployán desde Supabase dashboard (Code tab)
```

---

## Equipo

- **Tomás Larran** (tlarran@metanoiasmx.com) — Admin/desarrollador
- **Mario Larran** (mlarran@metanoiasmx.com) — Admin, relaciones y cursos
- **Valentina** (vlarran@metanoiasmx.com) — Admin, redes sociales
- **Amparo** (avirasoro@metanoiasmx.com) — Admin
- **Flor** (florencia.i.bustamante@gmail.com) — Comunicaciones
- **Dani** (danielaspostigo@gmail.com) — Comunicaciones
- **Octavio Marquez** (octavio.marquez@getdarwin.ai) — Comunicaciones (Darwin AI)
- **Derlin** (derlinjmuas@gmail.com) — Instructor

---

## Estrategia y modelo de negocio (Documento Base v4)

### Estructura legal
- **SUDES S.A.S.** (fundada 19/10/2020, Salta) → Proyecto Metanoia SMX → COFRADIA EMC
- HQ: España 1440 (propiedad Colmedsa, comodato acoplado al convenio — perder uno = perder el otro)

### Misión aprobada
Formar profesionales de salud via simulación médica con rigor académico certificable, construyendo autoridad académica regional + negocio sostenible (ninguna fuente de ingresos > 40% del total).

### 4 Líneas de negocio
| Línea | Descripción | Estado |
|---|---|---|
| **A — MSP Convenio** | $80M/mes contrato gobierno (ancla, genera dependencia) | Activo — firmar 1/7/2026 |
| **B — Colmedsa** | Sin pago directo; da espacio, certificación y legitimidad | Activo hasta 16/12/2029 |
| **C — Cursos** | Cursos comerciales (motor real de autonomía) | Escalar a 4 cursos/mes en 2027 |
| **D — COFRADIA** | Comunidad de suscripción médica (3 capas, 5 planes: Free → Expert) | En desarrollo |

### Metodología PEV (Kaizen-PDCA)
PEV1 → PEV2 → PEV3 → aprobación plenaria. Solo PROTOTIPO/APROBADO puede comercializarse.

### Roles
| Rol | Función |
|---|---|
| **Mario** | Visión y originación de oportunidades |
| **Amparo** | Puente humano: decodifica a Mario, coordina ejecución |
| **Tomás** | Puente sistemas: procesos, herramientas, APIs |
| **Valentina** | Coordinación de instructores |
| **Director Médico** | Autoridad clínica/editorial (independiente) |

### Flujo operativo
Mario (ideas crudas) → Amparo (decodifica con Plantilla Intake) → Ejecución / Tomás (sistematiza)
- Sync semanal 30min coordinado por Amparo
- Revisión mensual vs targets por línea de negocio

### Plantilla Intake de oportunidades
12 campos para filtrar ideas antes de llegar al equipo ejecutor:
idea cruda → definición concreta → línea de negocio → a quién sirve → fit estratégico → primer paso testeable → ejecutor → recursos/costo → criterio de éxito → riesgos → estado → metadata

### Modelo financiero (4 años, pesos constantes TC $1.450)
- Dependencia MSP: 76% Año1 → 62% Año2 → 52% Año3 → 50% Año4 (objetivo <40%)
- **COFRADIA sola no alcanza autonomía** — escalar cursos (Línea C) es el driver real
- Con 4 cursos/mes desde 2027: dependencia MSP baja a ~23% Año4
- **Dato crítico pendiente:** costo real de entrega MSP (hoy 50% placeholder — AUREN debe confirmar)

### Instrumentos legales clave
- Acta constitutiva SUDES S.A.S.
- Convenio Colmedsa (hasta 16/12/2029)
- Comodato España 1440 (acoplado al convenio — riesgo crítico)
- Decreto 447
- Contrato MSP (a firmar 1/7/2026)

### Riesgos principales
1. Pagador estatal único con horizonte contractual corto
2. Costo real MSP desconocido (mueve la rentabilidad más que cualquier otro factor)
3. Dependencia del par Mario+Amparo
4. Tomás como segundo cuello de botella (sistemas + procesos + admin)

---

## Pendientes / Roadmap

### Pendiente de decisión (esperando reunión con Auren)
- [ ] **Rol `contable` de solo lectura** — propuesta armada el 1 Oct 2026 (ver `resumen_auren.html` / artefacto "Automatizaciones Auren") para ofrecerle a Auren acceso directo al panel en vez de mandarles archivos por mail: solo lectura a Comprobantes, Cuentas Corrientes, Impuestos (incl. calendario Auren) y Libro Diario/Plan de Cuentas; sin acceso a Cursos/Alumnos/Comunicaciones ni a ninguna acción de carga/edición. Mismo mecanismo que `instructor`/`logistica` (clase CSS + rol en `usuarios`). **Diferido a propósito** hasta la próxima reunión con Auren — confirmar con ellos si les sirve este acceso antes de construirlo, y de paso consultarles qué formato de archivos necesitan (Libro IVA ARCA, padrón de retenciones, numeración estilo Tango) — preguntas completas en el resumen.

### Plan priorizado de lo que falta (armado el 2 Oct 2026)

**A. Urgente / con fecha**
1. **Certificado MiPyME de SUDES vence el 31/10/2026** — renovarlo y subir el nuevo en Cash Flow → 🗂 Resúmenes (la alerta del dashboard ya avisa). Consultar a Estela si el 100% de la ley 25.413 se prorratea por la vigencia desde el 08/08 (agosto 1–7 quedó fuera).
2. **Correr una línea de SQL:** `ALTER TABLE datos_fiscales_sociedad ADD COLUMN IF NOT EXISTS mipyme_archivo_path text;` y re-subir el PDF del certificado.
3. **Correr 🔄 Generar históricos** (Impuestos → Libro Diario): genera 9 cuotas de préstamo jul–sep y las 2 facturas de POINTERS pagadas con Visa. Revisar a mano las 16 cuotas viejas del "Plan de cuotas de tu préstamo" (1–16) marcadas pagadas sin fecha de pago.
4. **Importar extractos jul/ago/sep de SUDES y POINTERS** (los hace Tomás) y mandar los conceptos que no se clasifiquen bien. Después cerrar julio, agosto y septiembre en 🔒 Cierre de mes.
5. **Revisar datos dudosos:** dos retiros de $15.050.000 iguales el 24/07 (posible duplicado), dos depósitos de USD 300 el 03/08 (un solo ingreso real en el extracto), pago de septiembre pendiente de Oscar Farah (SUDES).
6. **Verificar deploys de Supabase que figuran como pendientes** en este archivo: `agente-mensajes` (fechas y fix de NPS `pidiendo_nota` + SQL del estado), las 9 funciones con caching/conteo de tokens (+ SQL de `ia_uso`), `enviar-pago-proveedor` y `enviar-circularizacion`.

**B. Siguiente bloque (en este orden)**
1. **Fase 3 — Ventas e ingresos:** token Sanctum del técnico (`ELEARNING_API_TOKEN`) → SQL `elearning_*` → estado de cuenta en la ficha del alumno → asientos `devengado_venta` / `cobro_venta` por CUIT → control "ingresos" en el cierre de mes (hoy el resultado sale solo con egresos).
2. **Cuenta en dólares:** cuenta contable USD (banco y caja) e importación de esa cuenta del extracto (hoy se lee pero no se importa); incluye el pago de tarjeta en USD.
3. **Reunión con Auren:** rol `contable` de solo lectura, formato de archivos que necesitan (Libro IVA ARCA, padrón de retenciones) y numeración estilo Tango.
4. **Primer cierre completo validado por la contadora** (un mes de punta a punta) antes de depender del panel.

**C. Más adelante**
- Cierre de balance del 30/06/2027 con el módulo actual (la vista del ejercicio ya exporta a Excel).
- Libro IVA digital, facturación electrónica ARCA (CAE) y balance / estado de resultados desde asientos → reemplazo de Finnegans.
- Producto SaaS (multi-organización), biblioteca de PDFs con búsqueda para los agentes, módulo COFRADIA.

**Documento para presentar el sistema:** `resumen_para_presentacion.md` (se le pasa a Claude Chat para armar la presentación).

### Bloqueados por externos
- [ ] LinkedIn sync — esperando aprobación Community Management API (app "Metanoia CMS", enviado 2 Jun 2026)
- [ ] **Meta Business — Human Agent (Instagram DM)** — Revisión del 27 Jul 2026: 3/4 aprobados (`instagram_business_basic`, `manage_messages`, `manage_insights` ✅). `Human Agent` rechazado: Meta no pudo acceder al panel (requiere login — faltaron credenciales de prueba). Para resubmitir: crear usuario rol `comunicaciones` para revisores + instrucciones paso a paso (URL → Login → Comunicaciones → tab Mensajes). Impacto bajo: escalación ya va por WhatsApp. **Diferido.**

### Pendiente de prueba (implementado, validar esta tarde)
- [ ] Integración E-learning + Finnegans — transmisión automática de cursos a plataforma.metanoiasmx.com + facturación vía Finnegans API. Implementado en teoría. Probar a la tarde del 7 Jul 2026.

### Alumnos / Integración Finnegans (próxima prioridad)
- [ ] Interceptar comunicación E-learning ↔ Finnegans — cuando un alumno se inscribe en la plataforma E-learning, Finnegans crea el cliente y gestiona la cuenta contable. El panel debe interceptar ese evento (vía webhook o polling de Finnegans) para capturar el estado de cuenta, factura y recibo. CUIT es el identificador maestro. La comunicación E-learning ↔ Finnegans ya está resuelta; el panel debe sumarse como observador/consumidor de esos eventos.

### Contabilidad y finanzas (baja prioridad)
- [ ] Importador Finnegans — leer archivos exportados de Finnegans (semanal/mensual) y conciliar con comprobantes, cobranzas y caja del panel
- [ ] Resumen mensual ejecutivo — agente IA que lee todos los módulos y genera balance en lenguaje natural (financiero + cursos + comunicaciones)

### Proyecto a largo plazo: reemplazar Finnegans con sistema contable propio
**Decisión (Jul 2026):** construir de a poco un módulo contable dentro del panel con el objetivo de reemplazar Finnegans a futuro. No hacerlo de golpe — cada feature nueva de finanzas debe ir en esa dirección.

**Criterio de diseño:** cada cosa que construyamos en finanzas debe dejar los datos suficientemente estructurados para soportar contabilidad real (doble entrada, plan de cuentas, asientos). No es prioridad inmediata pero es el norte.

**Spec contable completo en:** `plan_modulo_contable_metanoia.md` (generado 16/07/2026 con Claude chat — incluye plan de cuentas SQL, asientos automáticos, cuenta corriente alumnos, parametros impositivos, auditoría de tasas hardcodeadas y estrategia de migración de proveedores).

**ARCA:** AFIP pasó a llamarse ARCA (Agencia de Recaudación y Control Aduanero). Los endpoints de facturación electrónica (CAE), Libro IVA y SICORE corren bajo `arca.gob.ar`.

**Hoja de ruta contable (4 fases, acumulativa):**
1. ✅ `medios_pago` — catálogo de cuentas bancarias y tarjetas por sociedad (Jul 2026)
2. ✅ **Fase 0** — Reporte exportable Excel: facturas pagadas (bruto/neto/retenciones SICORE+IIBB), sueldos, cuotas préstamos, resumen. Botón "📄 Exportar Excel" en Historial de pagos (Jul 2026)
3. ✅ **Fase 1** — `plan_cuentas` (44 cuentas, jerarquía 4 niveles), `parametros_impositivos` (IVA 21/10,5/27%, SICORE 029/031). Implementado y poblado desde 17/07/2026 — **este roadmap no lo reflejaba, ver sección "Auditoría módulo contable (21 Sep 2026)" para el detalle completo y los bugs encontrados/corregidos**. Pendiente real: `proveedor_id`/CUIT/condición fiscal en `proveedores` (sección 8 del spec) — eso sí sigue sin hacerse.
4. ✅ **Fase 2** — Asientos automáticos doble entrada (`asientos_contables` + `asientos_movimientos`), disparados al revisar comprobante (devengado) y al pagar (OP o pago directo). Implementado desde 17/07/2026, mismo caso que arriba — ver auditoría del 21 Sep 2026. 110 asientos generados a la fecha, todos balanceados.
5. [ ] **Fase 3** — `cuenta_corriente_alumnos` + importador Finnegans (cruce por CUIT). Conecta inscripciones con facturación real.
6. [ ] **Fase 4** — Libro IVA ARCA, balance/estado de resultados desde asientos, reemplazo Finnegans (bloqueado por facturación electrónica CAE).

**Bloqueantes antes de reemplazar Finnegans:**
- Facturación electrónica ARCA (CAE) — requiere integración web services
- Libro IVA digital en formato legal
- Validación con contador externo (al menos un cierre mensual completo con el sistema nuevo)

### Convertir el panel en producto SaaS vendible (visión, surgida en congreso, 10 Sep 2026)
- [x] **Análisis de costo de tokens de IA por organización/curso** — arrancado 11 Sep 2026: logging real de tokens por función (`ia_uso`, ver sección "Implementado (11 Sep 2026) — Logging de uso de IA"). Falta el análisis con datos reales (recién arranca a acumular desde el deploy) y decidir el modelo de precios; ver `estrategia_comercial_claude.md` para el marco de la conversación.
- [ ] Definir el modelo comercial (planes, precios, qué incluye cada uno)
- [ ] Onboarding de una organización nueva (alta de org + admin inicial) — Fase 3 del plan de abajo
- [ ] Extender multi-tenancy real a Finanzas y Comunicaciones (hoy solo Cursos, ver abajo)

#### Multi-tenancy real — en progreso (27 Nov 2026)

**Motivación concreta:** interés real (sin fecha todavía) de un centro de simulación en La Plata en contratar licencia/acceso al panel. Decisión de Tomás: no esperar a tener el modelo comercial cerrado — arrancar la base técnica real de una vez (no la versión cosmética que había arrancado el 3 Sep 2026, donde las tablas tenían `organizacion_id` pero las policies seguían siendo `{authenticated} USING(true)` para todos). Alcance de hoy: **solo el módulo Cursos y gestión académica** (lo único que La Plata necesitaría) — Finanzas y Comunicaciones quedan fuera por ahora, pero el patrón queda armado para extenderlos después sin rediseñar nada.

- ✅ **Fase 1 (27 Nov 2026) — base de datos y RLS real**: `sql_multitenancy_cursos_fase1.sql` (**pendiente de correr en Supabase**). Agrega:
  - Función `current_organizacion_id()` — resuelve la organización del usuario logueado por su email contra `usuarios` (vía `auth.jwt()->>'email'`), `SECURITY DEFINER` para no pisarse con la RLS de `usuarios`.
  - **Backfill crítico de `usuarios.organizacion_id`** — la columna se agregó el 3 Sep 2026 pero **nunca se pobló**; sin este paso `current_organizacion_id()` devolvía `NULL` para todo el mundo y la Fase 1 habría dejado a todo el equipo sin ver nada de Cursos.
  - `organizacion_id` (con `DEFAULT current_organizacion_id()` — una fila nueva se autoasigna sola, **sin tocar ninguna función de creación del frontend**) + backfill a Metanoia SMX + policy RLS real por organización en: `cursos`, `curso_tareas`, `curso_costos`, `curso_instructores`, `curso_materiales`, `curso_archivos`, `inscripciones`, `alumnos`, `instructores`, `plantillas_curso`, `evaluaciones_alumno`, `debriefings`, `nps_respuestas`, `nps_envios`, `video_cola`.
  - `instrumentos_evaluacion` con tratamiento especial: los 4 instrumentos estándar (OSATS, GOALS, Mini-CEX, DOPS) quedan **compartidos** (`organizacion_id = NULL`, visibles para cualquier organización nueva sin tener que recrearlos); los que el equipo cree después quedan de su propia organización. ⚠️ Verificar los nombres exactos en la tabla real antes de correr (el filtro `nombre NOT IN (...)` puede necesitar ajuste de mayúsculas/acentos).
  - Es **aditivo y seguro de correr ya**: hoy toda la data es de Metanoia SMX y todos los usuarios actuales quedan backfilleados a esa misma organización, así que el comportamiento del panel no cambia en nada para el equipo — solo deja la separación real lista para cuando entre un segundo cliente.
  - **Patrón reusable documentado en el script** para cuando se quiera extender a Finanzas/Comunicaciones: mismo recipe de 3 pasos (ALTER + DEFAULT, backfill, policy por organización) tabla por tabla.
- [ ] **Fase 2** — filtrado explícito en el frontend de las pantallas de Cursos (hoy RLS ya separa los datos del lado del servidor, así que no es bloqueante, pero conviene no depender solo de RLS para la UX en pantallas que asumen "todo lo que veo es mío").
- [ ] **Fase 3** — onboarding de una organización nueva (alta de org + primer usuario admin) sin tener que hacerlo a mano por SQL.
- [ ] **Fase 4 (más adelante, sin fecha)** — repetir el mismo patrón en Finanzas y Comunicaciones si se decide vender también ese alcance.

### Producto (baja prioridad)
- [ ] Módulo COFRADIA — gestión de planes, suscriptores y contenido (Línea D)
- [ ] Agentes cloud autónomos para automatizaciones (gstack instalado en `~/.claude/skills/gstack/`)

### Cancelado
- ~~Darwin integration~~ — reemplazado por respuesta manual desde el panel (tab Mensajes)
- ~~Importador masivo Excel → Supabase + Finnegans~~ — reemplazado por interceptación directa de eventos E-learning ↔ Finnegans
- ~~Palmier Pro / edición de video~~ — lo gestiona Flor directamente

## Implementado (4 Jun 2026)
- ✅ Sistema de diplomas: Canvas + envío automático por email (SMTP) al finalizar curso
- ✅ Modo claro/oscuro con toggle en topbar (guarda preferencia en localStorage)
- ✅ Búsqueda de alumnos al agregar inscripto (dropdown filtrable)
- ✅ Alertas de tokens API (META_FB_PAGE_TOKEN, META_ACCESS_TOKEN, LINKEDIN_ACCESS_TOKEN) — badge en topbar + alertas en dashboard
- ✅ Tabla `tokens_api` en Supabase para trackear vencimientos
- ✅ Tab "Resumen semanal" en Cash Flow con posición de caja, movimientos, cobranzas, préstamos e inversiones
- ✅ Script CLI `resumen_cashflow.py` instalado en `~/.claude/skills/cashflow/`
- ✅ Script `cashflow.ps1` en carpeta Metanoia para uso rápido en PowerShell
- ✅ Skill de emails institucionales instalado en `~/.claude/skills/emails/`
- ✅ CLAUDE.md actualizado con estrategia, modelo de negocio y roles (Documento Base v4)

## Implementado (9 Jun 2026)
- ✅ Fix login: cada rol redirige a su página inicial accesible (instructor→cursos, logistica→comprobantes)
- ✅ Dropdown "Cambiar estado" en cursos con los 6 estados y badge de color
- ✅ Soporte .docx en chat IA de cursos (mammoth.js extrae texto en browser, edge function lo procesa)
- ✅ agente-cursos: reglas de calendario (feriados 2026, fines de semana, superposición de cursos)
- ✅ agente-cursos: resumen compacto de cursos para ahorrar tokens
- ✅ Facebook sync funcionando con token permanente via Usuario del Sistema en Meta Business Suite
- ✅ sync-instagram: alcance Instagram funcionando (reach,saved); Facebook trae likes+comentarios sin insights

## Implementado (Jun 2026) — Finanzas, Oportunidades, Reuniones
- ✅ Cotizador PEV — bloques de costo por actividad, PDF con secciones, vinculación a cursos, lista de cards
- ✅ Módulo Intake de Oportunidades — 12 campos PEV, estados, agente IA analista con contexto multi-dominio
- ✅ Agente reuniones — transcripción con AssemblyAI, análisis con Claude, vinculación a oportunidades
- ✅ Dashboard de autonomía MSP — KPI dependencia por línea de negocio en tiempo real
- ✅ Gráficos Cash Flow — evolución de caja e ingresos/egresos con Chart.js
- ✅ Conciliación bancaria POINTERS — filtro sociedad en inscripciones + texto extracto bancario genérico
- ✅ Impuestos — etapa "presentado no pagado" en IVA/IIBB + botón Pagar en Autónomos
- ✅ Logging de errores — `sb()` loguea errores automáticamente a `panel_errores` + skill `/panel-debugger`
- ✅ Tab Mensajes en Comunicaciones — historial WhatsApp/IG/FB agrupado por conversación, burbujas, feedback 👍/👎

## Implementado (22 Jun 2026) — Seguridad
- ✅ RLS habilitado en 21 tablas + políticas `{public}` eliminadas (solo `authenticated` puede leer/escribir)
- ✅ XSS sanitizado en módulo mensajes externos (Instagram/FB/WA) — todos los campos de usuario externo pasan por `esc()`
- ✅ XSS sanitizado en módulos tareas, cursos, rutinas, oportunidades, cotizaciones
- ✅ JWT validation en 11 Edge Functions (todas excepto webhooks Meta/Twilio)
- ✅ CORS restringido de `*` a `https://tomaslarran.github.io` en todas las Edge Functions
- ✅ Frontend usa `authToken` (JWT de sesión del usuario) en lugar de anon key al llamar Edge Functions
- ✅ Valores hardcodeados en agente-mensajes (números WA, VERIFY_TOKEN) movidos a Supabase Secrets
- ✅ Verificación de firma webhook Meta (`X-Hub-Signature-256`) en agente-mensajes
- ✅ Verificación de firma webhook Twilio (`X-Twilio-Signature`) en whatsapp-agente
- ✅ Backup mensual automatizado (`backup_mensual.ps1`) programado el día 20 de cada mes a las 9AM

## Implementado (25 Jun 2026) — Alumnos, Cierre mensual, Agente cursos
- ✅ Cierre mensual asistido — Edge Function `cierre-mensual` con checklist de 7 áreas + análisis IA (Claude Haiku); botón "Cerrar mes" en Cash Flow
- ✅ agente-cursos: incorpora Código de Ética y Marco de Buenas Prácticas como referencia normativa (PEARLS, OSATS, Kirkpatrick, conflicto de interés, consentimiento grabación)
- ✅ Limpieza periodo de prueba — alumnos e inscripciones borradas (SQL: DELETE FROM inscripciones; DELETE FROM alumnos)
- ✅ Campo `cuit` en tabla `alumnos` — obligatorio, identificador maestro para integración Finnegans + e-learning
- ✅ Plantilla Excel importación alumnos — 9 columnas (nombre*, apellido*, dni*, cuit*, email, telefono, matricula, especialidad, institucion); DNI y CUIT formateados como texto
- ✅ CUIT en modal, búsqueda y filtros del módulo Alumnos
- ✅ check-alertas-pagos acepta CRON_SECRET como autenticación alternativa (para llamadas programadas sin sesión de usuario)

## Implementado (29 Jun 2026) — Cursos y fixes
- ✅ `linea_negocio` en cursos — 4 categorías: MSP/Convenio, Colmedsa, Comercial, EMC/Gratuito; badge de color en cards, select en modal de creación y en panel de detalle inline, filtro por línea en grilla
- ✅ Estado "Educación médica continua" en cursos — badge teal + dropdown "Cambiar estado" + fix constraint `cursos_estado_check`
- ✅ Fix "Cambiar estado" botón desaparecía — selector `:not([id^='estado-dd-wrap-'])` para no ocultar el wrapper
- ✅ Fix dark dropdowns — `color-scheme: dark/light` en `.sel`, `.mini-sel`, `.fs` (light mode compatible)
- ✅ Cards cursos clickeables — navegan a filtro correspondiente al clickear stat card
- ✅ Sort cursos — selector Fecha/Estado/Nombre/Inscriptos encima de la grilla
- ✅ Fix Benchmark vs Inflación vacío — `getCapActivo` redefinido en scope de `renderBenchmark`
- ✅ Fix `leer-factura` model error — hardcodeado `claude-sonnet-4-6` (eliminada detección dinámica que elegía claude-fable-5)
- ✅ Fix `leer-factura` + `analizarConIA` + `apAnalizar` Unauthorized — usar `authToken||KEY` en lugar de anon key hardcodeada
- ✅ Edge Function `eliminar-usuario` — elimina usuario de Supabase Auth + tabla `usuarios`, solo admins, con guard de auto-eliminación (deployada)
- ✅ Botón "Eliminar" en módulo Usuarios — llama a `eliminar-usuario` con confirmación

**SQL pendiente (correr en Supabase SQL editor):**
```sql
ALTER TABLE cursos ADD COLUMN IF NOT EXISTS linea_negocio text
  CHECK (linea_negocio IN ('MSP / Convenio','Colmedsa','Comercial','EMC / Gratuito'));
ALTER TABLE alumnos ADD COLUMN IF NOT EXISTS cuit text;
-- Fix constraint estado cursos:
ALTER TABLE cursos DROP CONSTRAINT IF EXISTS cursos_estado_check;
ALTER TABLE cursos ADD CONSTRAINT cursos_estado_check CHECK (estado IN ('Borrador','Convocatoria','Inscripciones','En curso','Educación médica continua','Completado','Cancelado'));
```

## Implementado (5 Jul 2026) — Archivos de cursos, cola de video, system prompts, planes plataforma

### Tab Archivos en Cursos
- ✅ Tab "📁 Archivos" en detalle de curso — visible para instructores (`cd-tab-archivos`)
- ✅ Bucket Supabase Storage `curso-archivos` + tabla `curso_archivos` (tipo, nombre, storage_path, size_bytes, generado_ia)
- ✅ Upload de archivos por tipo (programa, examen, presentacion, pdf, otro) con validación 45MB
- ✅ Videos van a YouTube: si supera 45MB el bot sugiere subir a YouTube y pegar el link
- ✅ Links de YouTube almacenados directamente en `storage_path`
- ✅ Auto-guardado de PDFs y PPTs generados por IA al curso correspondiente
- ✅ Auto-apertura del tab Archivos al crear un curso desde IA

### Cola de edición de video
- ✅ Sección "🎬 Cola de edición" dentro del tab Archivos
- ✅ Modal para solicitar edición: nombre, URL del video (opcional), instrucciones en lenguaje natural
- ✅ Tabla `video_cola` con estado machine: pendiente → transcribiendo → con_spec → en_edicion → listo
- ✅ Edge Function `procesar-video`: transcripción con AssemblyAI + spec técnica con Claude Haiku
- ✅ Admin puede gestionar cola, generar spec, marcar como listo y agregar el video final al curso

### System prompts — framework 6 bloques
- ✅ `agente-mensajes`: reescritura completa con ROL/CONTEXTO/INSTRUCCIÓN/FORMATO/RESTRICCIONES/EJEMPLOS
- ✅ `agente-mensajes`: FAQ ampliado con info de Darwin AI (tecnología, especialidades, modalidades, quiénes pueden participar)
- ✅ `agente-mensajes`: 5 ejemplos de conversación reales (consulta inicial, cursos, planes, autorespuesta, escalación)
- ✅ `agente-cursos`: ROL y CONTEXTO explícitos al inicio, RESTRICCIONES unificadas, EJEMPLOS de intake guiado

### Planes plataforma
- ✅ Tabla `plataforma_planes` en Supabase — nombre, descripcion, precio_mensual, precio_anual, sin_costo, requisito, activo, orden
- ✅ 5 planes cargados: Médico COLMEDSA, Médico Externo, Residente MSP, PEMCS, Personal No Médico
- ✅ `agente-mensajes` lee los planes dinámicamente en cada request — precios actualizables sin redeploy
- ✅ Módulo `pg-planes` en el panel (nav Cursos → Planes plataforma): CRUD de planes con modal, toggle sin costo

## Implementado (5 Ago 2026) — Programa MSP: integración en agentes IA

- ✅ `agente-cursos`: constante `PROGRAMA_MSP` con contenido operativo completo del convenio MSP Salta — estaciones E1–E7 con instrumentos (OSATS/GOALS/FLS/checklists), fases A–D con fechas y supervisión UNT/SASIM, instructores (Juárez Muas + Parraga como vanguardia, 32 certificándose), distribución por institución, segmentación Ola 1/Ola 2/Incorporados, mapeo de familias de entrenamiento, pendientes priorizados, reglas de evaluación formativa. Modo "PROGRAMA MSP" añadido como modo 2 de operación.
- ✅ `agente-mensajes` (WA/IG/FB): sección "Programa MSP Salta" con descripción del programa, 7 estaciones, cronograma de fases y regla de escalación para residentes que consulten por horarios o avance.
- Fuente: `files_mario/manual de operaciones/Metanoia_SMX_Documento_Unico_Consolidado.docx` (5/8/2026)

**Pendientes operativos del programa MSP (no técnicos):**
- Ajustar columna "Horas objetivo" de la planilla `Metanoia_Planilla_Registro_Seguimientos_PSR.xlsx` de 48 h → 24 h (período vigente; 48 h es horizonte de renovación)
- Incorporar Codimg (checklists digitales) durante agosto para trazabilidad desde el arranque
- Formar instructores en métricas quirúrgicas GOALS/FLS/OSATS (habilitador crítico de E2)
- Confirmar sensores vía aérea (E3) y transductor lineal ecógrafo (E4)

## Implementado (27 Ago 2026) — Competency Tracker + Debriefing PEARLS + NPS post-curso

### Competency Tracker
- ✅ Tab **"📊 Evaluar"** en detalle de curso — selector de instrumento, pill-buttons 1–N por ítem, total dinámico con color según aprobación, textarea de observaciones, botón "Guardar evaluación"
- ✅ Sección **evaluaciones en modal Alumno** — sparkline SVG de evolución de porcentaje + historial cronológico con score y %
- ✅ **Panel gestión de instrumentos** en Usuarios (admin-only): activar/desactivar, eliminar personalizados, crear nuevos con ítems dinámicos y escala configurable
- ✅ 4 instrumentos estándar precargados: **OSATS, GOALS, Mini-CEX, DOPS** (ítems y escala completos en BD)
- ✅ Tablas `instrumentos_evaluacion` + `evaluaciones_alumno` en Supabase con RLS

### Debriefing PEARLS
- ✅ Tab **"📝 Debriefing"** en detalle de curso — lista de debriefings con dots de color indicando secciones completadas
- ✅ Formulario con **6 secciones acordeón**: Partnership / Empathy / Acknowledgment / Reflection / Learning / Supporting
- ✅ Cada sección: guías de preguntas para el instructor + textarea libre de notas
- ✅ Vista de detalle inline + **export Word** (.doc) con estructura por secciones
- ✅ Tabla `debriefings` en Supabase con RLS

### NPS post-curso
- ✅ Tab **"⭐ NPS"** en detalle de curso — NPS score grande con color (verde ≥50, amarillo 0-49, rojo <0)
- ✅ Barra horizontal proporcional Promotores (9-10) / Pasivos (7-8) / Detractores (≤6)
- ✅ Registro manual por alumno inscripto + entrada anónima adicional
- ✅ Tabla `nps_respuestas` en Supabase con RLS
- ✅ Compatible con futura integración WhatsApp (cuando se apruebe el template Meta `nps_post_curso`)

### NPS WhatsApp (integración completa)
- ✅ Edge function `enviar-nps-wpp` — envía template `nps_post_curso` a inscriptos con teléfono (normalización automática formato argentino), registra en `nps_envios`
- ✅ `agente-mensajes` actualizado — detecta respuesta numérica 0-10 de un número con envío pendiente, guarda en `nps_respuestas` (`canal='whatsapp'`), marca `nps_envios.estado='respondido'`, responde con agradecimiento. No pasa a Claude.
- ✅ Tabla `nps_envios` — seguimiento de encuestas enviadas (telefono, wa_message_id, estado: enviado/respondido/fallido)
- ✅ Template Meta `nps_post_curso` — **aprobada** (estado "Activa" en WhatsApp Manager desde el 28/08/2026, idioma **"Spanish" genérico, código `es`** — no `es_AR`).

**✅ Fix (10 Sep 2026):** el envío fallaba con error Meta `#132001 Template name does not exist in the translation` — la edge function pedía la plantilla en idioma `es_AR` pero en WhatsApp Manager quedó aprobada como `es` (Spanish genérico, no Spanish ARG). Corregido `language.code` en `enviar-nps-wpp` de `es_AR` → `es` y deployado. Probado end-to-end: envío funcionando. De paso se mejoró el frontend (`enviarNPSWhatsApp` en `index.html`) para mostrar el error real de Meta en el toast en vez de solo loguearlo en consola — útil si aparece un error parecido en otra plantilla a futuro.

**SQL corrido (Supabase):** `instrumentos_evaluacion`, `evaluaciones_alumno`, `debriefings`, `nps_respuestas`, `nps_envios` + 4 INSERT instrumentos estándar

**⚠️ Corrección (10 Sep 2026):** pese a lo anotado arriba, la tabla `debriefings` en realidad **nunca había quedado creada** en la base — el tab Debriefing de un curso tiraba `PGRST205: Could not find the table 'public.debriefings'`. Se re-creó vía SQL Editor (columnas `curso_id`, `titulo`, `fecha`, `instructor`, `duracion_min`, `escenario_desc`, `observaciones_generales`, `pearls_p/e/a/r/l/s`, RLS `authenticated`) y quedó funcionando. Verificado en producción (10 Sep 2026) que `instrumentos_evaluacion`, `evaluaciones_alumno`, `nps_respuestas` y `nps_envios` sí existen y funcionan (tabs Evaluar y NPS probados sin errores) — el problema fue exclusivo de `debriefings`.

## Implementado (27 Ago 2026) — Agente cursos: Excel, guardar/retomar chats, escenarios clínicos proyectables

- ✅ **Leer Excel en chat IA** — soporte `.xlsx`/`.xls` en `adjuntarArchivoCursoIA`: carga xlsx.js dinámicamente, convierte cada hoja a CSV y lo envía como texto plano al agente
- ✅ **Guardar/retomar chats** — botones 💾 Guardar y 📂 Retomar en modal IA cursos; tabla `agente_cursos_chats` en Supabase; auto-save silencioso en cada respuesta; eliminar desde lista
- ✅ **Escenarios clínicos proyectables** — modo 5 en `agente-cursos` edge function: genera `<ESCENARIO_JSON>` estructurado; frontend parsea y muestra card compacto (urgencia, signos vitales, botón 🖥 Proyectar)
- ✅ **Proyector fullscreen** — modal oscuro con signos vitales grandes (monitor style), presentación clínica, hallazgos, antecedentes, preguntas para el grupo; codificado por urgencia (roja/amarilla/verde)
- ✅ **Audio sintético Web Audio API** — heartbeat normal/S3 galope/soplo sistólico, sibilancias, crepitantes; master gain + slider de volumen en card y proyector; toggle play/stop
- ✅ **Escenarios persistidos en historial** — campo `escenario` en entrada assistant del historial; `cargarChatCurso` reconstruye las cards al retomar; `_cursoEscenarios` se limpia en reset/carga

**SQL corrido:**
```sql
CREATE TABLE IF NOT EXISTS agente_cursos_chats (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  nombre text NOT NULL,
  historial jsonb DEFAULT '[]',
  archivos_meta jsonb DEFAULT '[]',
  usuario text,
  updated_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);
ALTER TABLE agente_cursos_chats ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Solo autenticados" ON agente_cursos_chats FOR ALL TO authenticated USING (true) WITH CHECK (true);
```

**Deploy realizado:** `agente-cursos` (modo 5 escenarios + programa MSP)

**Pendiente — Sonidos reales (Opción A, a implementar cuando haya archivos):**
- Bucket Supabase Storage `auscultacion` (público)
- Subir 5-6 archivos `.mp3`: corazón normal, S3 galope, soplo sistólico, sibilancias, crepitantes
- Reemplazar síntesis Web Audio por `fetch + decodeAudioData + loop` en `_toggleSonidoEsc`
- Fuente sugerida: PhysioNet.org (licencia abierta) o grabaciones propias con estetoscopio digital

## Implementado (24 Ago 2026) — VEPs + Exportación NC Finnegans + Mobile fixes

- ✅ **Tab VEPs** en módulo Impuestos — lista de VEPs pendientes/pagados, upload PDF, extracción IA automática con Claude visión
- ✅ `leer-factura` edge function: soporte `tipo=vep` — prompt ARCA especializado para extraer tipo_impuesto, periodo, fecha_vencimiento, monto, sociedad
- ✅ Calendario: VEPs pendientes aparecen bajo filtro Finanzas con dot naranja/rojo según urgencia
- ✅ Dashboard alertas: VEPs vencidos o próximos (≤30 días) se suman a alertas de impuestos
- ✅ Botón **"💳 OP"** desde VEP — pre-carga modal de Orden de Pago en CF con datos del VEP
- ✅ Marcar VEP como pagado / eliminar
- ✅ Exportación NC Finnegans — botón "Exportar XLS" en Comprobantes convertido a dropdown: **Facturas** (comportamiento anterior) / **Notas de crédito** (nuevo); archivo `notas_credito_finnegans_FECHA.xls`
- ✅ Mobile fixes — scroll horizontal en todas las tablas JS-generadas (caja, historial, historial pagos, cuotas préstamos, sueldos pendientes, ap-tabla-cuotas)

**SQL corrido (31 Ago 2026):**
```sql
-- Tabla VEPs
CREATE TABLE IF NOT EXISTS impuestos_vep (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  sociedad text,
  tipo_impuesto text NOT NULL,
  periodo text,
  fecha_vencimiento date NOT NULL,
  monto numeric NOT NULL,
  numero_vep text,
  estado text DEFAULT 'pendiente',
  fecha_pago date,
  observaciones text,
  storage_path text,
  cargado_por text,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE impuestos_vep ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Solo autenticados" ON impuestos_vep FOR ALL TO authenticated USING (true) WITH CHECK (true);
```

**Storage creado (31 Ago 2026):**
- ✅ Bucket: `impuestos-vep` → Public

**Deploy realizado (31 Ago 2026) — Supabase Dashboard → Edge Functions:**
- ✅ `leer-factura` — deployado con soporte tipo=vep
- ✅ `agente-mensajes` — deployado con programa MSP Salta

## Implementado (24 Jul 2026) — Caja: cambio de moneda, historial, transferencias inter-sociedad

- ✅ Transferencias entre cuentas (caja, banco, inversiones) con trazabilidad — referencia "Desde → Hacia" en `observaciones`, campo `moneda` en `caja_movimientos`
- ✅ 4 cajas independientes: ARS/USD × SUDES/POINTERS — selector de sociedad y moneda en toggle buttons; cada combinación tiene su propia vista y KPIs
- ✅ Tipo **"💱 Cambio de moneda"** en formulario de caja — selecciona cuenta origen ARS (caja o banco) y cuenta destino USD, ingresa monto ARS + cotización (ARS/USD), calcula monto USD automáticamente. Crea egreso ARS + ingreso USD en una sola operación. Observaciones registran la tasa usada.
- ✅ **Historial de caja** — botón "📋 Historial" en la barra de controles. Modal con filtros: sociedad, moneda, fecha desde/hasta (default: mes actual). Resumen de ingresos/egresos/balance neto por sociedad+moneda. Tabla completa paginable. Botón "📥 Exportar Excel" genera `.xlsx` con todos los campos.
- ✅ Auto-crear cuenta contable al agregar medio de pago — `autoCrearCuentaContable()` busca el padre correcto en `plan_cuentas` por tipo (activo/pasivo) y genera el siguiente código. PATCH al medio con `cuenta_contable_id`.
- ✅ Cambiar contraseña desde topbar — dropdown usuario → 🔑 Cambiar contraseña → modal con validación, llama a `PUT /auth/v1/user` con el JWT del usuario.
- ✅ Fix OP modal — `abrirOrdenPago` es async y lazy-carga `medios_pago` si no fueron cargados (cuando se abre CF sin visitar la tab Cuentas primero).

**SQL corrido (31 Ago 2026):**
```sql
ALTER TABLE caja_movimientos ADD COLUMN IF NOT EXISTS moneda text DEFAULT 'ARS';
ALTER TABLE medios_pago ADD COLUMN IF NOT EXISTS cuenta_contable_id uuid REFERENCES plan_cuentas(id);
```

## Implementado (16 Jul 2026) — Finanzas: KPIs, cierre balance, historial integrado, reporte contable

- ✅ Historial de pagos integrado como sub-tab dentro de "Pendientes de pago" — eliminado tab separado. Muestra facturas pagadas con retenciones Ganancias/IIBB desglosadas, cuotas con capital+intereses, sueldos. `ordenes_pago` se carga en `loadCF`.
- ✅ 6 bugs de KPIs corregidos: `saldo_pendiente` → `saldo_actual`, filtros cobranzas case-sensitive (`"cobrado"` → `"Pendiente"`), `fecha_vencimiento` inexistente en cuotas proyección caja → `fecha`, inversiones filtradas solo activas, sueldos variables excluidos del badge pendiente.
- ✅ Estado `cerrado` en `comprobantes_compra` — facturas pre-30/06/2026 (198 registros vía SQL). No aparecen en Pendientes, alertas ni calendario. Badge gris "🗂 Cierre balance". Sin botones Pagar/OP.
- ✅ Tab Caja unificado dentro de "🏦 Cuentas & Caja" — sub-tabs: "💳 Cuentas y tarjetas" / "💵 Caja". Tab bar con un tab menos.
- ✅ **Fase 0 contable** — Reporte exportable Excel (4 hojas: Facturas pagadas, Sueldos, Cuotas préstamos, Resumen con totales y retenciones SICORE+IIBB practicadas). Respeta filtros de sociedad y mes activos. Botón en sub-tab Historial.
- ✅ CLAUDE.md actualizado con spec contable completo (`plan_modulo_contable_metanoia.md`), roadmap 4 fases y nota ARCA.

## Implementado (3 Sep 2026) — Colaboración de chats + Mensajería interna + Multi-tenancy foundation

- ✅ **Tab "💬 Mensajes"** en pg-instructores — tab bar "👥 Instructores" | "💬 Mensajes (N)" con badge de no leídos
- ✅ **Mensajería interna** — conversaciones entre usuarios del panel (panel izquierdo con lista, panel derecho con burbujas), notificación automática al destinatario
- ✅ **Colaboración de chats IA** — botón "👥 Invitar" en modal agente-cursos; al guardar un chat el dueño puede invitar a colaboradores; lista de chats muestra sección "COMPARTIDOS CONMIGO" con badge "compartido"
- ✅ **Privacy de chats** — `listarChatsCurso()` filtra por `user_id` del usuario logueado (con fallback por email)
- ✅ **`_updateChatLabel()`** actualizado para mostrar/ocultar botón Invitar según si hay chat guardado
- ✅ **Multi-tenancy foundation** — tablas nuevas incluyen `organizacion_id`; `guardarChatCurso()` persiste `user_id` y `organizacion_id`; arquitectura lista para escalar a FASGO/SASIM
- ✅ **Tipos de notif nuevos** — `colaboracion_chat` (👥) y `mensaje_interno` (💬) en `tipoNotifLabel` / `tipoNotifIcon`; `clickNotif()` navega al chat o a mensajes según tipo
- ✅ **pg-mensajes como página standalone** — eliminado de pg-instructores, movido a ítem propio en sidebar visible para todos los roles (comu/inst/logi); badge de no leídos actualizado cada 60s
- ✅ **Búsqueda en modal de invitación** — input de búsqueda con auto-focus que filtra usuarios en tiempo real por nombre
- ✅ **Aceptar/rechazar desde notificaciones** — botones ✅/❌ en el panel de notificaciones para invitaciones de colaboración; meta del chat guardado en `bellNotifs` y recuperado por ID (evita problemas de serialización JSON en onclick attrs)
- ✅ **Aceptar/rechazar desde listado de chats** — sección "INVITACIONES PENDIENTES" en modal de chats con botones inline
- ✅ **Nombre de usuario sobre burbujas** — en chat IA de cursos, el nombre del usuario aparece en gris pequeño encima de cada burbuja enviada (tiempo real y al retomar chats guardados); historial persiste campo `nombre` por mensaje
- ✅ **Ideas en colaboración en Borradores** — `loadColabIdeasSection()` muestra cards con borde punteado morado en filtro Borradores de Cursos para cada chat colaborativo aceptado; click abre el chat directo
- ✅ sw.js v42 → v44

**SQL a correr en Supabase (3 Sep 2026):**
```sql
-- Multi-tenancy: tabla de organizaciones
CREATE TABLE IF NOT EXISTS organizaciones (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  nombre text NOT NULL,
  slug text UNIQUE,
  activo boolean DEFAULT true,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE organizaciones ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Solo autenticados" ON organizaciones FOR ALL TO authenticated USING (true) WITH CHECK (true);
INSERT INTO organizaciones (nombre, slug) VALUES ('Metanoia SMX', 'metanoia-smx') ON CONFLICT (slug) DO NOTHING;

-- Agregar organizacion_id a usuarios (para multi-tenancy futuro)
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS organizacion_id uuid REFERENCES organizaciones(id);

-- Agregar user_id y organizacion_id a chats (para privacidad y multi-tenancy)
ALTER TABLE agente_cursos_chats ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES usuarios(id);
ALTER TABLE agente_cursos_chats ADD COLUMN IF NOT EXISTS organizacion_id uuid REFERENCES organizaciones(id);

-- Tabla colaboradores de chat
CREATE TABLE IF NOT EXISTS chat_colaboradores (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  chat_id uuid NOT NULL REFERENCES agente_cursos_chats(id) ON DELETE CASCADE,
  usuario_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  invitado_por uuid REFERENCES usuarios(id),
  estado text DEFAULT 'pendiente' CHECK (estado IN ('pendiente','aceptado','rechazado')),
  organizacion_id uuid REFERENCES organizaciones(id),
  created_at timestamptz DEFAULT now(),
  UNIQUE(chat_id, usuario_id)
);
ALTER TABLE chat_colaboradores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Solo autenticados" ON chat_colaboradores FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Tabla mensajes internos entre usuarios del panel
CREATE TABLE IF NOT EXISTS mensajes_internos (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  from_user_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  from_nombre text NOT NULL,
  to_user_id uuid NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  to_nombre text NOT NULL,
  contenido text NOT NULL,
  leido boolean DEFAULT false,
  organizacion_id uuid REFERENCES organizaciones(id),
  created_at timestamptz DEFAULT now()
);
ALTER TABLE mensajes_internos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Solo autenticados" ON mensajes_internos FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Agregar campo meta a notificaciones (para datos extras como chatId)
ALTER TABLE notificaciones ADD COLUMN IF NOT EXISTS meta jsonb;
```

**Deploy realizado (3 Sep 2026):** `git push` — solo frontend.

## Implementado (3 Sep 2026) — Agente mensajes: fixes, promo anual, imágenes en panel

### agente-mensajes (edge function)
- ✅ **Descripción de curso ampliada** — campo ampliado a 1200 chars; agente lee descripción completa para responder preguntas de fecha, arancel, formato sin pedir datos al usuario
- ✅ **REGLA GLOBAL promo** — hasta el 31/10/2026 suscripción anual SIN CARGO; bot lo menciona proactivamente en conversaciones sobre cursos/precios
- ✅ **REGLA respuesta directa** — responde con info del curso disponible sin pedir datos de contacto primero
- ✅ **Fix escalación CRÍTICO** — al recibir datos del usuario (nombre/email/tel), retorna `{"escalar":true,...}` directo sin confirmar en texto; ejemplos explícitos en system prompt
- ✅ **Link wa.me en notificación** — notificación al equipo incluye `https://wa.me/NUMERO` del cliente para contactar directo desde el celular
- ✅ **Imágenes en Storage** — imagen de cliente (WA/IG/FB) se sube al bucket `mensajes-media` (público) y URL guardada en `imagen_url` de `mensajes_publico`

### Panel — Tab Chats (antes "Mensajes")
- ✅ **Renombrado Mensajes → Chats** — sidebar y tab interno de Comunicaciones
- ✅ **Sección "💬 En proceso"** — conversaciones donde bot respondió pero no cerradas/escaladas
- ✅ **Fix Terminados** — solo muestra `estado = 'cerrado'` explícito
- ✅ **Detección histórica de escalados** — por frases en respuesta del bot para clasificar conversaciones viejas sin flag
- ✅ **Botón "📤 Escalar" manual** — en sección En proceso
- ✅ **Visualización de imágenes** — miniatura dentro de burbuja del cliente si `imagen_url` existe
- ✅ **Préstamos finalizados colapsables** — en CF, sin cuotas pendientes van a sección plegada

### Eliminado
- ✅ Exportación Pixelio eliminada de Cursos, Alumnos e Instructores (botones + funciones JS)

**SQL corrido (3 Sep 2026):**
```sql
ALTER TABLE mensajes_publico ADD COLUMN IF NOT EXISTS imagen_url text;
```

**Storage creado (3 Sep 2026):** Bucket `mensajes-media` → Public

**Deploy realizado (3 Sep 2026):** `agente-mensajes` deployado + `index.html` vía `git push`

---

## En desarrollo (7 Sep 2026) — Integración E-learning bidireccional

**Plataforma e-learning:** https://plataforma.metanoiasmx.com — Laravel + Livewire + Flux, desarrollada por técnico externo con acceso al código.

**Arquitectura:** Panel ↔ e-learning bidireccional vía API REST (Sanctum) + webhook de inscripciones en tiempo real.

**Spec para el técnico Laravel:** `spec_api_elearning_laravel.md` — 5 endpoints + webhook + variables de entorno.

**Edge Function `sync-elearning`** creada en `supabase/functions/sync-elearning/index.ts`:
- `action=sync_cursos` — trae cursos de e-learning → `elearning_cursos`
- `action=sync_inscripciones` — trae inscripciones → `elearning_inscripciones`
- `action=sync_all` — ambas en una sola llamada
- `action=publish_curso` — envía un curso del panel → e-learning (POST /api/cursos)
- `source=webhook&action=webhook_inscripcion` — recibe notificación de nueva inscripción en tiempo real (sin JWT, con X-Webhook-Secret)

**Secrets a agregar en Supabase:**
- `ELEARNING_URL` = `https://plataforma.metanoiasmx.com`
- `ELEARNING_API_TOKEN` = personal access token de Sanctum (el técnico lo genera)
- `ELEARNING_WEBHOOK_SECRET` = secreto compartido para validar webhooks (acordar con el técnico)

**SQL a correr en Supabase:**
```sql
-- Tabla espejo de cursos del e-learning
CREATE TABLE IF NOT EXISTS elearning_cursos (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  elearning_id text UNIQUE NOT NULL,
  nombre text,
  descripcion text,
  estado text,
  fecha_inicio date,
  fecha_fin date,
  cupos_max int,
  cupos_inscriptos int DEFAULT 0,
  precio numeric,
  panel_curso_id uuid REFERENCES cursos(id),
  raw jsonb,
  synced_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);
ALTER TABLE elearning_cursos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Solo autenticados" ON elearning_cursos FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Tabla espejo de inscripciones del e-learning
CREATE TABLE IF NOT EXISTS elearning_inscripciones (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  elearning_id text UNIQUE NOT NULL,
  elearning_curso_id text,
  alumno_nombre text,
  alumno_email text,
  alumno_cuit text,
  alumno_telefono text,
  fecha_inscripcion timestamptz,
  estado text DEFAULT 'inscripto',
  monto_pagado numeric,
  raw jsonb,
  synced_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);
ALTER TABLE elearning_inscripciones ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Solo autenticados" ON elearning_inscripciones FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Log de sincronizaciones
CREATE TABLE IF NOT EXISTS elearning_sync_log (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  tipo text,
  registros_synced int DEFAULT 0,
  errores int DEFAULT 0,
  detalle text,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE elearning_sync_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Solo autenticados" ON elearning_sync_log FOR ALL TO authenticated USING (true) WITH CHECK (true);
```

**Pendiente:**
- [ ] Técnico Laravel implementa los 5 endpoints + webhook (entregar `spec_api_elearning_laravel.md`)
- [ ] Correr SQL en Supabase
- [ ] Deployar `sync-elearning` en Supabase Dashboard
- [ ] Agregar secrets `ELEARNING_URL`, `ELEARNING_API_TOKEN`, `ELEARNING_WEBHOOK_SECRET`
- [x] **Pantalla "E-learning" en el panel** (2 Oct 2026, menú Cursos → E-learning, solo admin): botón 🔄 Sincronizar ahora (`sync_all`, con pistas si falla el token o la ruta), estado de la última sincronización y último evento recibido, KPIs, y pestañas Resumen · Pagos y facturas · Suscripciones · Clientes · Cursos · Inscripciones · Eventos. El resumen lista: facturas con error, pagos pendientes con contacto (seguimiento), registrados que no pagaron (con botón *Copiar mails*) y suscripciones por vencer en 30 días. Sin datos muestra la guía de conexión. Probada en vacío contra la base real y con datos simulados. **Falta probar con datos reales** cuando el técnico entregue el token (el 2 Oct las 7 tablas `elearning_*` existen pero están vacías).
- [x] ~~Botón "Publicar en e-learning" en detalle de curso del panel~~ — hecho 14 Dic 2026, ver sección "Integración Agustín: botón Publicar en e-learning + fix facturación SUDES".
- [ ] `agente-mensajes` lee `elearning_cursos` para responder preguntas de fechas/cupos/precios en tiempo real

### Estado de cuenta de clientes vía e-learning (29 Sep 2026)

**Contexto:** reunión con Agustín (técnico de la plataforma). La plataforma ya trae el plugin de Finnegans (credenciales configuradas, catálogos cargados, factura automática al aprobar pago). Decisiones: se agrega `condicion_fiscal` al registro de alumnos → **Factura A solo a responsables inscriptos, B al resto**; Viumi se suma como medio de pago alternativo a MercadoPago; Agustín prueba en sandbox si "provincia de destino" es obligatoria. Tomás quedó en completar la spec de la API con el módulo de estado de cuenta.

- ✅ `spec_api_elearning_laravel.md` sección 6 — eventos al panel por el mismo webhook (`action: "webhook_evento"`): `cliente.creado/actualizado`, `pago.aprobado/rechazado`, `factura.emitida/error`, `suscripcion.por_vencer` (7 días antes)/`vencida`/`renovada`. Idempotencia por `evento.id`, reintentos con backoff, endpoint `GET /api/alumnos/{cuit}/estado-cuenta` para reconciliar, `GET /api/eventos` opcional
- ✅ `sync-elearning` — procesa `webhook_evento`: upsert en `elearning_clientes` (por CUIT normalizado a 11 dígitos), `elearning_pagos` (pago + factura en la misma fila), `elearning_suscripciones`; log en `elearning_eventos`. Suscripción por vencer/vencida y factura con error → notificación de campanita a todos los admins activos
- 🐛 **Fix seguridad:** el webhook nunca validaba `X-Webhook-Secret` — cualquiera con la URL podía cargar inscripciones. Ahora compara contra `ELEARNING_WEBHOOK_SECRET` (comparación en tiempo constante, falla cerrado si el secret no está cargado) y las acciones `webhook_*` solo se aceptan por webhook y las de sync solo desde el panel con JWT
- ✅ Tipos de notificación nuevos en `tipoNotifLabel`/`tipoNotifIcon`
- ✅ **Ficha completa del registro del campus** (pedido de Tomás: que el panel quede con los mismos datos que la plataforma): `nombre_completo`, email, DNI/cédula, CUIT, matrícula, profesión y documentos legales aceptados (versión + fecha, evidencia de consentimiento). La spec le pide a Agustín **sumar al formulario**: `condicion_fiscal`, `tipo_persona` (+ `razon_social` para empresas/laboratorios), `provincia` (completa "provincia de destino" de la factura) y `telefono` (no aparece en el formulario actual — necesario para seguimiento por WhatsApp)
- ✅ `elearning_clientes.alumno_id` se vincula solo si ya existe un alumno en el panel con ese CUIT (con o sin guiones). **No crea alumnos nuevos** en `alumnos`: la plataforma manda "nombre completo" en un solo campo y `alumnos` exige nombre y apellido por separado — partirlo automático falla con apellidos compuestos. Decidir más adelante si se pide a Agustín separar los campos o se crea el alumno a mano desde la ficha
- ✅ Evento `pago.pendiente` (orden de pago creada sin pagar) — mismo `pago_id` que el aprobado que lo resuelve; un pendiente que llega tarde por reintento no pisa un pago ya aprobado. Base para el seguimiento de "se registraron y no pagaron" (casos reales de la reunión: Agostina Sarmiento, Giovanna Massaglia, Nicolás Pérez)
- ✅ Avisos de vencimiento **agrupados por fecha** — la promo "Nivel 11 sin cargo" vence para todos el 30/10/2026, así que el 23/10 llegarían decenas de `suscripcion.por_vencer` juntos. En vez de una notificación por alumno, se mantiene una sola por fecha (en `notificaciones.meta.clave`) y se actualiza el texto con el conteo ("N suscripciones vencen el 30/10")
- Del resto de la reunión (fuera del alcance del panel): Agustín prueba en sandbox si "provincia de destino" es obligatoria en Finnegans, evalúa Viumi (3-6 cuotas sin interés con Macro, acredita directo en la cuenta Macro), hace el botón de actualizar cursos sin duplicar (el panel ya actualiza por `elearning_id`), y revisa Wix para dejar solo el registro del dominio

**SQL pendiente (correr junto con el SQL de arriba de `elearning_*`):**
```sql
CREATE TABLE IF NOT EXISTS elearning_eventos (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  evento_id text UNIQUE NOT NULL,
  tipo text NOT NULL,
  alumno_cuit text,
  ocurrido_en timestamptz,
  payload jsonb,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE elearning_eventos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Solo autenticados" ON elearning_eventos FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS elearning_clientes (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  cuit text UNIQUE NOT NULL,
  elearning_alumno_id text,
  nombre_completo text, email text, dni text, telefono text,
  matricula text, profesion text,
  condicion_fiscal text,            -- responsable_inscripto | monotributista | exento | consumidor_final
  tipo_persona text,                -- fisica | juridica
  razon_social text,
  provincia text,
  documentos_aceptados jsonb,       -- [{documento, version, aceptado_en}] evidencia de consentimiento
  registrado_en timestamptz,
  finnegans_cliente_codigo text,
  alumno_id uuid REFERENCES alumnos(id),
  raw jsonb,
  updated_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);
ALTER TABLE elearning_clientes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Solo autenticados" ON elearning_clientes FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS elearning_pagos (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  pago_id text UNIQUE NOT NULL,
  cuit text,
  concepto text, elearning_curso_id text, suscripcion_id text,
  monto numeric, moneda text DEFAULT 'ARS', medio_pago text, referencia_externa text,
  fecha_pago timestamptz, estado text,
  factura_estado text, factura_tipo text, factura_punto_venta text, factura_numero text, factura_fecha date,
  factura_neto numeric, factura_iva numeric, factura_total numeric,
  cae text, cae_vencimiento date, finnegans_comprobante_id text, factura_pdf_url text, factura_error text,
  updated_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);
ALTER TABLE elearning_pagos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Solo autenticados" ON elearning_pagos FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE TABLE IF NOT EXISTS elearning_suscripciones (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  suscripcion_id text UNIQUE NOT NULL,
  cuit text,
  plan text, periodicidad text, monto numeric,
  fecha_inicio date, fecha_vencimiento date,
  renovacion_automatica boolean,
  estado text,
  aviso_por_vencer_en timestamptz,
  updated_at timestamptz DEFAULT now(),
  created_at timestamptz DEFAULT now()
);
ALTER TABLE elearning_suscripciones ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Solo autenticados" ON elearning_suscripciones FOR ALL TO authenticated USING (true) WITH CHECK (true);
```

**Pendiente:**
- [x] Spec v2 lista para mandar a Agustín (29 Sep 2026); el secret va por WhatsApp
- [x] Secrets `ELEARNING_WEBHOOK_SECRET` y `ELEARNING_URL` cargados, `sync-elearning` deployada (29 Sep 2026)
- [x] Secret `ELEARNING_API_TOKEN` cargado (5 Oct 2026) — "🔄 Sincronizar ahora" funciona: trajo 6 cursos y 17 inscripciones. Las rutas `/api/cursos`, `/api/inscripciones`, `/api/alumnos`, `/api/eventos` existen (401 sin token)
- [x] SQL de las 7 tablas `elearning_*` corrido (29 Sep 2026); `sync-elearning` con "Verify JWT" desactivado en el dashboard (necesario para que el webhook de Laravel llegue a la función)
- [x] **Enganche `pago.aprobado` → ARCA + email al alumno** (19 Oct 2026): `sync-elearning` ahora procesa `pago.aprobado` con `procesarPagoAprobado()` — (1) busca al cliente por CUIT en `elearning_clientes`, (2) si `arca_config` de POINTERS está en producción y activo emite la factura vía `arca-facturacion` con `x-cron-secret`, (3) actualiza `elearning_pagos` con CAE y datos de la factura si ARCA aceptó, (4) notifica a los admins del cobro, (5) envía email al alumno (SMTP) con confirmación del pago + detalle de la factura si se emitió. Si ARCA no está en producción todavía, el email sale igual sin la sección de comprobante. Falla silenciosa en `catch` — nunca rompe el webhook.
- ⚠️ **IVA al 21% — confirmar con Estela**: `procesarPagoAprobado` usa `alicuota: 21` por defecto. Si los cursos de capacitación médica son IVA-exento (art. 7 ley 23.349), hay que cambiar a `alicuota: 0` o `neto: d.monto, alicuota: 0` en esa función.
- [ ] Primer evento real del webhook — al 5 Oct 2026 todavía no llegó ninguno: **no hubo ningún pago todavía** (las 17 inscripciones son registros sin cobro). Cuando entre el primer pago, revisar la pestaña Eventos de Cursos → E-learning
- [ ] Vista en el panel: estado de cuenta en la ficha del alumno (pagos, facturas, suscripción) + listado de suscripciones por vencer + listado de pagos pendientes para seguimiento
- [ ] Mail de seguimiento a los que se registraron y no pagaron (Agostina Sarmiento, Giovanna Massaglia, Nicolás Pérez y otros) — tarea de Tomás de la reunión del 29/09
- [ ] Mensaje automático de renovación (WhatsApp template o email) al recibir `suscripcion.por_vencer` — hoy solo avisa al equipo por campanita
- [ ] Cruce `elearning_clientes.alumno_id` ↔ `alumnos` por CUIT (base de la Fase 3 contable: `devengado_venta`/`cobro_venta`)

---

## Implementado (23 Jun 2026) — Agente mensajes y mejoras continuas
- ✅ agente-mensajes: bot 24/7 para IG DM / FB Messenger / WhatsApp — Claude Haiku, escalación al equipo vía WA, transcripción de audio con Groq/Whisper, visión para imágenes
- ✅ agente-mensajes: detecta y descarta respuestas automáticas (`{"ignorar":true}`), manejo de etiquetas/shares, tono mejorado
- ✅ Feedback con comentario en mensajes — campo `feedback_comentario` en `mensajes_publico`, textarea inline
- ✅ Sistema de mejoras del agente — Edge Function `analizar-feedback` analiza feedback semanal con Claude, propone reglas, equipo aprueba/rechaza en tab Agente IA, reglas aprobadas se inyectan en el system prompt
- ✅ 2FA TOTP en Notificaciones — enroll/verify/unenroll via Supabase Auth MFA API, QR con qrcode-generator

---

## Implementado (7 Sep 2026) — Audio en agente de cursos, mobile, tareas multi-día, permisos

### Agente de cursos — audio
- ✅ Botón 🎤 en el chat "Crear curso con IA" — graba audio con MediaRecorder y lo transcribe
- ✅ Edge Function `transcribir-audio` — usa AssemblyAI (mismo proveedor y secret `ASSEMBLYAI_API_KEY` que Reuniones, no depende de Groq)
- ✅ Extracción de nombre de curso más robusta al crear desde IA — si la charla no definió un nombre explícito, el agente infiere uno siguiendo la nomenclatura estándar; fallback al nombre del chat guardado; parseo de JSON tolerante a texto extra
- ✅ Archivos adjuntados durante la charla con el agente se suben automáticamente a la tab Archivos del curso al crearlo (bucket `curso-archivos`)
- ✅ Wording: agente de cursos ya no usa "comercializarse/comercialización" — usa "implementarse/implementación"

### Mobile
- ✅ Modal de detalle de reunión — fila de botones (PDF/Word/Agregar audio/Re-analizar/Eliminar) hace wrap en vez de desbordar la pantalla
- ✅ Mensajes internos — en mobile se muestra una pantalla a la vez (lista o conversación) con botón "←" para volver, en vez de layout de 2 columnas fijas

### Tareas
- ✅ Campo `fecha_inicio` en tareas — permite que una tarea abarque varios días (ej. un congreso). Se edita en el modal de creación y en la tarjeta expandida. En el Kanban se muestra como rango "dd/mm → dd/mm"; en Calendario aparece un evento de inicio además del de vencimiento
- ✅ Filtro "solo mis tareas" (antes solo `instructor`/`logistica`) ahora también aplica a `comunicaciones`, según el cuadro de roles de este documento

### Permisos — Cursos para instructores
- ✅ El módulo Cursos filtra la grilla y los KPIs para el rol `instructor`: solo ve cursos donde está asignado en `curso_instructores` (match por `instructores.email` = email de su usuario) o donde su nombre coincide con el campo legado `instructor_nombre`
- ⚠️ **Es un filtro de frontend, no una política RLS** — las tablas `cursos`/`curso_instructores` siguen con policy `{authenticated} USING (true)`, por lo que un instructor que inspeccione las llamadas REST podría seguir leyendo cursos ajenos. Si se necesita un límite real a nivel de datos, hay que sumar una policy RLS específica para el rol instructor (pendiente, requiere decidir cómo exponer el rol al motor de RLS — hoy el rol vive en la tabla `usuarios`, no en un claim de JWT).
- ⚠️ **Riesgo de datos:** si el registro del instructor en la tabla `instructores` no tiene cargado el mismo email que su usuario de login, o el curso no está vinculado ni por `curso_instructores` ni por `instructor_nombre`, ese instructor va a ver la grilla de Cursos vacía. Antes de dar por cerrado este punto, verificar/completar el email en Instructores y los vínculos en `curso_instructores` para Derlin (único instructor activo al momento de este cambio).

**SQL corrido.** **Deploy realizado (15 Sep 2026):** `transcribir-audio` y `agente-cursos` (wording + extracción de nombre) deployados.

---

## Implementado (8 Sep 2026) — Diploma: coordenadas, fecha, y firma digital de instructores

### Fixes de layout (arrastraban desde que se actualizó diploma-fondo.png)
- ✅ Recalculadas a mano todas las coordenadas de texto del diploma (nombre, DNI, curso, instructor, fecha) contra el fondo actual — antes quedaban superpuestas con las etiquetas del molde
- ✅ Unificado el generador de impresión (botón "Generar diploma") con el de email — antes tenía su propio layout en mm, desincronizado
- ✅ Nombre del alumno e instructor: `textBaseline` cambiado de `middle` a `alphabetic` — antes la línea en blanco atravesaba el texto por el medio en vez de quedar como un renglón normal
- ✅ Fecha del certificado: ahora usa `fecha_fin` del curso (o `fecha_inicio` si no hay fin) en vez de la fecha del día en que se genera/envía el diploma — función `fechaCertificadoCurso(curso)`

### Firma de Mario (CEO)
- ✅ `firma-mario.png` — firma procesada desde una foto (fondo de papel eliminado con máscara de alpha por diferencia de luminosidad local + limpieza de ruido por componentes conexas, tinta coloreada para matchear el resto del texto)
- ✅ Se dibuja apoyada sobre la línea de firma derecha, con "MARIO LARRÁN – CEO METANOIA" debajo

### Firma digital de instructores ("Mi firma")
- ✅ Botón **"🖊️ Mi firma"** en el dropdown del usuario (topbar) — visible solo para roles `instructor` y `admin`
- ✅ Modal con **pad de firma** (canvas + eventos pointer, dibuja con mouse/dedo) + opción de subir una imagen en su lugar
- ✅ Al guardar: sube la firma a Storage (`firmas-instructores/<instructor_id>.png`, upsert) y actualiza `instructores.firma_url`. Matchea al instructor por email (mismo criterio que el filtro de Cursos para el rol instructor)
- ✅ La firma se dibuja automáticamente en el diploma (línea izquierda, con "{NOMBRE} – INSTRUCTOR" debajo) cuando se genera o envía el certificado — se trae el `firma_url` en las 3 funciones de diploma (`generarCertificado`, `enviarDiplomaEmail`, `enviarTodosLosDiplomas`) vía el join `curso_instructores→instructores`
- ✅ Si el instructor no cargó firma todavía, el diploma sigue funcionando igual — solo queda el renglón en blanco con su nombre debajo, sin romper nada

Todo validado con Playwright (renderizando el canvas real contra el fondo real) antes de subir, en varios escenarios: con firma de instructor, sin firma de instructor, título de curso a 1 y 2 líneas.

**SQL corrido** (`instructores.firma_url`). **Storage:** bucket `firmas-instructores` creado como Public.

---

## Implementado (8 Sep 2026) — Perfil unificado + fix fecha diploma + Dr./Dra.

### Botón "👤 Mi Perfil"
- ✅ Unifica en un solo modal (`modal-perfil`, 4 tabs) lo que antes eran 2 modales sueltos (Cambiar contraseña, Mi firma) + agrega edición de datos personales y preferencias
- ✅ Tabs: **Datos** (nombre, teléfono, y si es instructor: especialidad/matrícula/institución/género) · **🖊️ Firma** (mismo pad de firma de antes) · **🔑 Seguridad** (cambio de contraseña + 2FA, mismo flujo de antes) · **⚙️ Preferencias** (tema claro/oscuro, acceso directo a Notificaciones)
- ✅ `abrirPerfil()` precarga los datos del usuario logueado y de su ficha de instructor (si existe, por email); `guardarPerfilDatos()` hace PATCH a `usuarios` y, si corresponde, a `instructores`
- ✅ Reemplazadas las 2 entradas del dropdown del topbar por una sola: "👤 Mi Perfil"

### Fix fecha del diploma
- ✅ La fecha larga en español ("08 de septiembre de 2026") se salía del margen derecho de la página en algunos casos — ahora tiene auto-ajuste de tamaño de fuente igual que el título del curso

### Dr. / Dra. en el diploma según género del instructor
- ✅ Nuevo campo **Género** en la ficha de instructor (modal Instructores y tab Datos de Mi Perfil) — Masculino/Femenino/Sin especificar
- ✅ Si está cargado, el diploma antepone automáticamente "Dr." o "Dra." al nombre del instructor (línea "dictada por" y línea de firma) en las 3 funciones de diploma

**SQL corrido** (`instructores.genero`).

**Fix RLS bucket `firmas-instructores` (8 Sep 2026):** marcar el bucket como Public solo habilita lectura pública — hacía falta política explícita para que un `authenticated` pueda subir/actualizar su firma (daba `403 new row violates row-level security policy`):
```sql
CREATE POLICY "Autenticados pueden subir firmas" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'firmas-instructores');

CREATE POLICY "Autenticados pueden actualizar firmas" ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'firmas-instructores');
```

**⚠️ Bug de plataforma sin resolver (9 Sep 2026) — uploads directos del navegador a Storage rechazados por RLS pese a policy y JWT correctos:** con Derlin (instructor) el upload de la firma seguía dando `403/400 "new row violates row-level security policy"` incluso después de: confirmar por SQL (`pg_policies`) que las policies de `firmas-instructores` son correctas y sin restrictivas en conflicto, agregar el header `apikey`, y verificar el JWT del usuario decodificado (`role: "authenticated"`, `aud: "authenticated"`, no vencido). Es decir: policy bien, token bien, y aun así falla — algo en cómo el servicio de Storage de este proyecto resuelve el rol no está funcionando como debería. **No investigar más por ese lado sin soporte de Supabase.**

**Workaround aplicado:** subir la firma vía Edge Function `subir-firma-instructor` (usa `service_role`, que no depende de esa RLS) en vez de `fetch()` directo del navegador a `/storage/v1/object/...`. Mismo patrón de JWT validation que el resto de las funciones.

**Riesgo:** los demás uploads directos a Storage desde el frontend (`curso-archivos`, `Facturas`, `impuestos-vep`, `oportunidades`) usan el mismo mecanismo roto y podrían fallar igual en cualquier momento para cualquier usuario no-admin. Si aparece el mismo error en esos módulos, aplicar el mismo workaround (Edge Function + service_role) en vez de perder tiempo con las policies.

**Deploy realizado (15 Sep 2026):** `subir-firma-instructor` deployada.

---

## Implementado (9 Sep 2026) — Agente de cursos: panel de progreso del proyecto

**Motivación:** el chat de "Crear curso con IA" ya genera el contenido y arma el curso completo (no es un simple auxiliar), pero al vivir como un chat genérico sin indicador de avance, el equipo no lo estaba tomando en serio como herramienta de trabajo. Se rediseñó el modal para que se sienta como el espacio donde se arma el proyecto del curso, no una conversación descartable.

- ✅ Modal renombrado "✨ Crear curso con IA" → **"🎓 Proyecto de curso — Asistente IA"**, ensanchado a `max-width:920px` con layout de dos columnas: chat a la izquierda, panel **"📋 Proyecto del curso"** fijo a la derecha
- ✅ Panel de progreso muestra en vivo los 10 bloques (A→J) de la Plantilla de Diseño Guiado ya existente en `agente-cursos` (necesidad educativa, destinatarios, objetivos, nivel/modalidad, recursos, estructura, evaluación, consideraciones especiales, ética/datos, ruta PEV) — cada uno con ⚪ pendiente / 🟡 en curso / ✅ completo + resumen de una línea con el dato confirmado
- ✅ Edge function `agente-cursos`: nueva sección "7. PROGRESO DEL PROYECTO" en el system prompt — durante el modo INTAKE GUIADO, el agente emite `<PROGRESO_JSON>` en cada respuesta (acumulativo) con el estado de los bloques tocados hasta el momento
- ✅ Frontend parsea `<PROGRESO_JSON>` igual que `<ESCENARIO_JSON>`/`<DOCUMENTO_JSON>`; el progreso queda guardado por mensaje en `agente_cursos_chats.historial` y se reconstruye al retomar un chat guardado (`cargarChatCurso`)
- ✅ Botón "📋 Progreso" en el header para mostrar/ocultar el panel; en mobile el panel pasa a overlay a pantalla completa con su propio botón de cierre (sin depender del ancho de ventana para volver al chat)
- ✅ Probado con Playwright contra el archivo real (bypaseando el login solo para inspección visual, sin credenciales): layout desktop de dos columnas, panel oculto por defecto en mobile, overlay fullscreen y su cierre — todo verificado antes de este commit
- ✅ Backup de `index.html` y `agente-cursos/index.ts` previos al cambio en `backups/pre_rediseno_cursos_ia_20260909/` (también recuperable con `git checkout 094d5dd -- index.html supabase/functions/agente-cursos/index.ts`)

**Deploy realizado (9 Sep 2026):** `agente-cursos` (nueva sección PROGRESO_JSON en el system prompt) — deployado en Supabase Dashboard.

**Pendiente de decisión (no bloqueante):** si el panel de progreso resulta útil en la práctica, evaluar extraerlo de la ficha `ficha_diseno` en vez de un JSON paralelo, y unificar el render de burbujas (hoy sigue duplicado en 3 lugares: `sendCursoIA`, `cargarChatCurso`, mensaje de bienvenida) — no se tocó en este cambio para no ampliar el alcance.

---

## Implementado (9 Sep 2026) — Fix: no se podía cambiar el nombre de un curso ya creado

**Motivación:** el modal de curso (`modal-curso`) solo tenía flujo de creación (`createCurso()`) — no existía ningún `editCurso()` ni forma de hacer PATCH del campo `nombre` una vez creado el curso. Detectado al pedir cambiar el nombre de un curso ya cargado (REPA).

- ✅ Ícono ✎ al lado del título en el detalle de curso (`.cd-title`, `selectCurso()`) — click activa edición inline
- ✅ `renombrarCurso(id)` reemplaza el título por un input pre-cargado con el nombre actual (autoseleccionado) + botones "✓ Guardar" / "Cancelar"; Enter guarda, Escape cancela
- ✅ `guardarNombreCurso(id)` hace `PATCH cursos?id=eq.${id}` con el nombre nuevo, actualiza el array `cursos` en memoria y refresca el detalle + la grilla
- ✅ Probado con Playwright contra el archivo real (sin login): el input aparece con el texto completo seleccionado y los botones funcionan

---

## Implementado (9 Sep 2026) — Diploma: firma en 2 líneas, Coordinador, carga horaria + permisos instructor + aprobación de certificados

### Diploma
- ✅ Nombre y cargo bajo cada firma separados en dos renglones (antes "NOMBRE – CARGO" en una sola línea)
- ✅ "INSTRUCTOR" renombrado a "COORDINADOR"
- ✅ Nueva línea "Carga horaria: X hs cátedra" en el espacio libre junto a "Fecha", usando `cursos.duracion_horas` (se omite si no está cargada)

### Permisos — más tabs de curso visibles para el rol instructor
- ✅ El rol `instructor` ahora también ve las tabs **Instructores y materiales**, **Inscriptos**, **Evaluar**, **Debriefing** y **NPS** del detalle de curso (antes solo veía Información y Archivos) — mismo mecanismo CSS que ya se usaba para desbloquear Archivos/Clases (`body.rol-instructor .cd-tab-adm[onclick*="cd-..."]`). Checklist, Presupuesto y Cotizaciones siguen ocultos (son de gestión interna/admin).
- ⚠️ Sigue siendo un desbloqueo de frontend, no una policy RLS nueva — mismo caveat ya documentado para el filtro de "mis cursos" del rol instructor.

### Aprobación de certificados por el instructor (nuevo)
- ✅ Antes de emitir/enviar diplomas de un curso, si el curso tiene un instructor vinculado (`curso_instructores`) y todavía no aprobó, aparece un banner en la tab Inscriptos: **"⏳ Pendiente de aprobación de {instructor}"** con botón **"✅ Aprobar y firmar certificados"**, visible solo para ese instructor (matcheado por email, mismo criterio que el resto del panel) o un admin
- ✅ Al aprobar, se graban `cursos.certificados_aprobados=true`, `certificados_aprobados_por`, `certificados_aprobados_en`, y recién ahí se habilitan los botones de Imprimir/Enviar/Enviar a todos (antes muestran "🔒 Pendiente")
- ✅ Doble gate: además de ocultar los botones, `generarCertificado`/`enviarDiplomaEmail`/`enviarTodosLosDiplomas` verifican la aprobación del lado del cliente antes de ejecutar (`_certificadosAprobadosOk`) — sigue siendo un chequeo de frontend, no reemplaza una policy RLS
- ✅ Si el curso no tiene instructor vinculado en `curso_instructores`, no aplica el gate (se puede emitir igual, no hay firma de terceros en juego)
- ✅ **Backfill obligatorio en el SQL de abajo:** los cursos ya existentes se marcan como aprobados automáticamente para no bloquear diplomas de cursos ya cerrados/en curso — el gate rige desde ahora en adelante para certificados nuevos

**SQL corrido (9 Sep 2026):**
```sql
ALTER TABLE cursos ADD COLUMN IF NOT EXISTS certificados_aprobados boolean DEFAULT false;
ALTER TABLE cursos ADD COLUMN IF NOT EXISTS certificados_aprobados_por text;
ALTER TABLE cursos ADD COLUMN IF NOT EXISTS certificados_aprobados_en timestamptz;
-- Backfill: no bloquear cursos que ya venían funcionando antes de este cambio
UPDATE cursos SET certificados_aprobados = true WHERE certificados_aprobados IS NOT true;
```

---

## Implementado (9 Sep 2026) — Agente de promociones de medios de pago

**Motivación:** pedido de Tomás para tener un radar semanal de promociones de tarjetas/bancos (cuotas sin interés, descuentos) para ofrecer a los clientes al cobrar cursos.

**Diseño acordado:** búsqueda web automática (Tavily) + revisión manual antes de que la promo cuente como vigente (mismo patrón que `agente_mejoras` en Comunicaciones) — no se publica nada sin que un admin la apruebe. Frecuencia: semanal.

- ✅ Edge Function `agente-promociones` — busca con Tavily promociones de **Viumi, Payway, Banco Macro, Mercado Pago e ICBC**, le pasa los resultados a Claude Haiku para estructurarlos, borra los pendientes previos (evita acumulación de duplicados semana a semana) y carga los hallazgos nuevos como `estado='pendiente'`
- ✅ Acepta autenticación por JWT de usuario (disparo manual) O por header `x-cron-secret` (disparo programado) — mismo patrón que `check-alertas-pagos`
- ✅ Tabla `promociones_pago` — fuente, título, descripción, % descuento, cuotas sin interés, vigencia, url, estado (pendiente/aprobada/rechazada)
- ✅ Nuevo tab **"🎁 Promociones"** en Cash Flow — sección "⏳ Pendientes de revisión" con botones Aprobar/Rechazar, sección "✅ Vigentes" con las aprobadas, botón "🔄 Buscar ahora" para disparo manual sin esperar al cron
- ✅ Probado con Playwright contra el archivo real (datos simulados, sin backend): layout de dos secciones, botones funcionando

**⚠️ Hallazgo importante durante la implementación:** `check-alertas-pagos` (función existente) tiene el soporte de `CRON_SECRET` en el código pero **nunca tuvo un disparador automático real** — ni pg_cron, ni GitHub Action, ni tarea programada. Hoy solo se ejecuta si alguien aprieta el botón manual del panel. Para que "semanal" sea real acá, se agrega `pg_cron` + `pg_net` (ver SQL abajo) — es la primera vez que este proyecto tiene un cron real corriendo del lado de Supabase.

**Secret agregado en Supabase → Edge Functions → Secrets:**
- `CRON_SECRET` = `<valor guardado en Supabase → Edge Functions → Secrets; NO escribirlo en este archivo, el repositorio es público>`
  (ya existe `TAVILY_API_KEY` de agente-comunicaciones, se reutiliza)

**SQL corrido (9 Sep 2026)** — tabla creada, extensiones `pg_cron`/`pg_net` activadas, job `agente-promociones-semanal` registrado (id 5, corre lunes 09:00 hora Salta):
```sql
-- Tabla de promociones
CREATE TABLE IF NOT EXISTS promociones_pago (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  fuente text NOT NULL,
  titulo text NOT NULL,
  descripcion text,
  descuento_pct numeric,
  cuotas_sin_interes int,
  vigencia_desde date,
  vigencia_hasta date,
  url_fuente text,
  estado text DEFAULT 'pendiente' CHECK (estado IN ('pendiente','aprobada','rechazada')),
  revisado_por text,
  revisado_en timestamptz,
  raw jsonb,
  created_at timestamptz DEFAULT now()
);
ALTER TABLE promociones_pago ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Solo autenticados" ON promociones_pago FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Cron semanal (lunes 09:00 hora Salta = 12:00 UTC)
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

SELECT cron.schedule(
  'agente-promociones-semanal',
  '0 12 * * 1',
  $$
  SELECT net.http_post(
    url := 'https://jppxmdvddvbsvymogvcp.supabase.co/functions/v1/agente-promociones',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret','<valor guardado en Supabase → Edge Functions → Secrets; NO escribirlo en este archivo, el repositorio es público>'),
    body := '{}'::jsonb
  );
  $$
);
```
**Deploy realizado (9 Sep 2026):** `agente-promociones` deployado en Supabase Dashboard. Los 3 pasos (SQL + cron, secret, deploy) están completos — el flujo automático semanal ya está activo. Pendiente: probar "🔄 Buscar ahora" en el panel para validar el circuito end-to-end antes de esperar al primer disparo del cron.

**Pendiente de decisión (no bloqueante):** si Viumi/Payway/ICBC no tienen suficiente presencia web indexada, la búsqueda puede volver vacía seguido para esas fuentes — si pasa varias semanas, evaluar si conviene cargar esas promos a mano en vez de por búsqueda.

---

## Implementado (10 Sep 2026) — Simuladores/materiales: auto-detección desde el agente IA + disponibilidad en calendario

**Motivación:** surgido en congreso — el agente de cursos ya menciona qué simulador hace falta durante la charla de diseño, pero eso quedaba solo como texto de conversación; nunca bajaba como ítem real a la tab "Instructores y materiales", y no había forma de ver si ese simulador ya estaba comprometido por otro curso en fechas superpuestas.

### Auto-detección al crear curso con IA
- ✅ El prompt de extracción de `crearCursoDesdeIA()` ahora también pide `materiales_necesarios: []` — simuladores/maniquíes/equipos mencionados en la charla
- ✅ Cada nombre se matchea contra `inventario` (comparación normalizada sin tildes/mayúsculas, mismo criterio que el match de instructor por nombre — `_normTxt`)
- ✅ Si matchea: se guarda en `_cursoIAMaterialesDetectados` y al confirmar el curso (`createCurso()`) se inserta solo en `curso_materiales` (cantidad estimada 1, editable después a mano)
- ✅ Si NO matchea contra ningún ítem del Inventario: aviso `🔧 Mencionaron "X" pero no está en el Inventario` — no bloquea la creación, solo informa
- ✅ Si matchea y hay otro(s) curso(s) en fechas superpuestas usando el mismo ítem: suma las cantidades de todos (este curso + los demás) y compara contra `inventario.stock_actual` — si no alcanza, aviso `❌ no alcanza el stock en estas fechas` con el detalle de cuánto pide cada curso; si alcanza, aviso informativo (no bloqueante) **antes** de crear el curso

### Disponibilidad persistente en "Instructores y materiales"
- ✅ `loadInstMat()` cruza cada material ya asignado al curso contra `curso_materiales` de TODOS los demás cursos (mismo `item_id`) con fechas superpuestas (excluye cursos Cancelados), **sumando** `cantidad_estimada` de todos ellos + la de este curso y comparando el total contra `inventario.stock_actual` — no es un chequeo binario "¿lo usa alguien más?", sino "¿la demanda simultánea supera el stock físico?" (ej: ítem con 3 unidades, un curso pide 3 y otro pide 2 en la misma fecha → `❌ No alcanza el stock: se necesitan 5 pero hay 3`). Si hay superposición pero el stock sí alcanza, el aviso es informativo (ámbar), no de error. Aplica a cualquier curso, no solo a los creados por IA
- ✅ Se muestra también el campo `inventario.observaciones` (si tiene algo cargado) como nota de condición/mantenimiento del equipo debajo del ítem — reutiliza el campo existente en vez de agregar uno nuevo
- ⚠️ No hay campo dedicado de "condición del equipo" en `inventario` — por ahora se resuelve con `observaciones` (texto libre). Si hace falta algo más estructurado (ej. estado operativo/en mantenimiento con opciones fijas), es un paso siguiente, no incluido acá.

**Sin SQL pendiente** — usa columnas y tablas que ya existían (`inventario.observaciones`, `inventario.stock_actual`, `curso_materiales`).

---

## Implementado (11 Sep 2026) — Logging de uso de IA (tokens por función)

**Motivación:** paso previo indispensable para poder vender el panel como SaaS con licencia mensual (ver "Convertir el panel en producto SaaS vendible") — antes de fijar un precio hay que saber cuánto cuesta realmente en tokens de Claude operar el panel. Hasta ahora no había ningún registro de consumo real, solo estimaciones.

- ✅ Tabla `ia_uso` — cada llamada a la API de Claude que ya hace una edge function ahora también inserta una fila con `funcion`, `modelo` (leído en vivo de la respuesta de la API, no hardcodeado, para que no se desactualice si cambia el modelo pedido), `input_tokens`, `output_tokens`
- ✅ Instrumentadas las **9 funciones de mayor volumen**: `agente-cursos`, `agente-mensajes`, `agente-financiero`, `leer-factura`, `agente-comunicaciones`, `verificar-reunion`, `agente-reuniones`, `agente-promociones`, `cierre-mensual`
- ✅ Insert con `await` + `try/catch` silencioso (no bloquea la respuesta al usuario si falla el logging) — se descartó fire-and-forget porque el runtime de Deno no garantiza que una promesa sin awaitear termine de correr después de devuelta la respuesta
- ✅ Las funciones sin cliente `service_role` propio (`leer-factura`, `agente-comunicaciones`) loguean con `supabaseAuth` (JWT del usuario) en vez de `supabase` — funciona por la policy `{authenticated} USING (true) WITH CHECK (true)` ya estándar en el proyecto
- ⏸️ **Deliberadamente sin instrumentar** (bajo volumen, no aportan al análisis de costo por curso/organización): `agente-tareas`, `agente-ejecutivo`, `agente-oportunidades`, `analizar-feedback`, `cofradia-borrador`, `cofradia-clasificar`, `leer-prestamo`, `procesar-video`, `whatsapp-agente`, `agente-plataforma`. Sumar cuando se necesite afinar el análisis.
- ⏸️ **Sin costo en $ calculado al insertar** — se guardan tokens crudos + modelo; la conversión a $ queda para una vista futura con una tabla de precios en JS fácil de actualizar (Sonnet 5 $2/$10 por MTok in/out, Sonnet 4.6 $3/$15, Haiku 4.5 $1/$5, Opus 5 $5/$25 — precios de referencia al 11 Sep 2026, la mayoría de las funciones de este proyecto todavía corre en `claude-sonnet-4-6`, no en Sonnet 5)
- 🐛 **Bug preexistente encontrado y corregido de paso:** `agente-comunicaciones` usaba `createClient` sin importarlo — el chequeo de JWT (`const supabaseAuth = createClient(...)`) iba a tirar `ReferenceError` en cada llamada. Se agregó el import. Si el dashboard de Supabase tenía una versión distinta ya deployada (posible, dado el flujo de deploy manual), redeployar con el código actualizado del repo.

**SQL corrido** (tabla `ia_uso`). **Deploy realizado (15 Sep 2026):** las 9 funciones de arriba redeployadas — el logging ya está en efecto.

**Ver también:** `estrategia_comercial_claude.md` en la raíz del repo — documento para llevar a una sesión aparte de Claude chat y trabajar la estrategia de comercialización/pricing del panel como SaaS.

---

## Implementado (11 Sep 2026) — Límites de tokens de IA: aviso, bloqueo duro y pedido de aumento

**Motivación:** pedido explícito de Tomás — no alcanza con medir el consumo de tokens (ver sección anterior), hace falta poder **restringir** cuánto puede gastar cada usuario/organización en IA, para poder contabilizar y cobrar por uso u ofrecer planes más altos cuando se venda el panel como SaaS. Decisión de diseño acordada: avisar al acercarse al límite, bloquear duro al alcanzarlo, y dejar la puerta abierta a "pagar por más" (sin pasarela de pago real todavía — hoy es un admin editando el límite a mano). Granularidad: por organización **y** por usuario, ambos límites independientes.

### Esquema
- `organizaciones.limite_tokens_mensual` (bigint, null = sin límite) + `alerta_pct_tokens` (int, default 80 — a qué % avisar)
- `usuarios.limite_tokens_mensual` (bigint, null = sin tope individual — solo aplica el de la organización)
- `ia_uso.usuario_id` — se agregó desde el arranque de la tabla (ver sección anterior) para poder sumar consumo por usuario, no solo por organización

### Backend — bloqueo duro
- Las mismas 9 edge functions instrumentadas para logging ahora también **chequean el límite antes de llamar a Claude** (`chequearLimiteIA()`, duplicada inline en cada función por la misma razón que el logging: el deploy es copy-paste de un solo archivo, no hay bundler compartido). Suma tokens del mes en curso (`ia_uso` desde el día 1) contra el límite de organización y, si el usuario tiene uno propio, también contra el de usuario — el primero que se pase corta.
- Al bloquear, cada función devuelve el mensaje de bloqueo respetando su propio contrato de respuesta para que se vea bien en el lugar donde ya se muestra (no un error genérico): `agente-cursos`/`agente-financiero`/`agente-comunicaciones`/`agente-reuniones` devuelven `{respuesta: mensaje}` (se ve como una respuesta más del chat); `verificar-reunion` devuelve el objeto de análisis con `resumen` = mensaje y el resto de los campos vacíos; `cierre-mensual` deja `resumen.analisis` = mensaje sin llamar a Claude; `leer-factura` devuelve HTTP 402 con `{error: mensaje}` (su convención de error ya existente); `agente-promociones` devuelve `{encontradas:0, bloqueado:true, error: mensaje}` sin gastar en Tavily.
- `agente-mensajes` (el bot de WhatsApp/IG/FB, sin JWT/usuario interno) es un caso especial: al bloquear, **no se queda mudo** — responde al cliente "en este momento no puedo responder automáticamente, el equipo se va a comunicar" y dispara la misma escalación por WhatsApp al equipo que ya existe para errores de Claude, marcando la conversación como pendiente. Como no hay usuario JWT en un webhook, el chequeo ahí es solo a nivel organización (asume la única organización activa — a revisar cuando haya multi-tenant real y cada línea de WhatsApp pertenezca a una org distinta).
- El mensaje de bloqueo siempre incluye la fecha de renovación (primer día del mes siguiente) para que quede claro cuándo se resetea el conteo.

### Frontend
- **Módulo Usuarios** — nueva card "🎚️ Uso de IA — organización" arriba de la lista: barra de progreso con color (verde <80%, ámbar 80-99%, rojo ≥100% bloqueado), tokens usados/límite/%, fecha de renovación, y botón "Editar límite" para fijarlo (vacío = sin límite)
- **Modal Editar usuario** — nuevo campo "Límite mensual de tokens de IA (personal)"; si está cargado, se ve un badge `🎚️ Xk tok/mes` en la card del usuario en el listado
- **Dashboard de Alertas** — si el uso de la organización llega al `alerta_pct_tokens` (80% por defecto), aparece una alerta (🟡 aviso / 🔴 crítica si ya llegó al 100%) con el % actual y la fecha de renovación, que lleva al módulo Usuarios al clickearla
- **"Pedir aumento" (v1):** hoy Tomás es admin y dueño de la única organización, así que "pedir aumento" es directamente editar el límite desde esa misma card — no hay pasarela de pago ni flujo de aprobación separado todavía. Cuando haya organizaciones-cliente reales pagando una licencia, ahí sí va a hacer falta un flujo real (ej: botón que abra un pedido de upgrade de plan en vez de un input editable a mano).

**SQL corrido** (`organizaciones.limite_tokens_mensual`/`alerta_pct_tokens`, `usuarios.limite_tokens_mensual` — verificado 15 Sep 2026 contra la API real, no solo asumido).

**Deploy realizado (15 Sep 2026):** las mismas 9 funciones de la sección de logging (`agente-cursos`, `agente-mensajes`, `agente-financiero`, `leer-factura`, `agente-comunicaciones`, `verificar-reunion`, `agente-reuniones`, `agente-promociones`, `cierre-mensual`) — el bloqueo por límite ya está activo.

**Sin límite cargado hoy = sin cambio de comportamiento** — tanto `organizaciones.limite_tokens_mensual` como `usuarios.limite_tokens_mensual` arrancan en `null`, así que nada se bloquea hasta que se cargue un número a propósito desde el panel.

---

## Fix (14 Sep 2026) — Bugs en `agente-mensajes` que podían dejar conversaciones sin ninguna respuesta

**Motivación:** Tomás reportó que la sección de Comunicaciones "estaba fallando en la parte de respuestas automáticas". No había errores nuevos en `panel_errores` (tabla RLS-protegida, solo legible por `authenticated` — no se pudo auditar con la anon key), así que el diagnóstico fue por revisión de código y del historial de commits del archivo.

- ✅ **Race condition en el debounce de mensajes en ráfaga** — cuando un cliente mandaba 2+ mensajes seguidos muy rápido (algo común: preguntar en dos globos separados), CADA invocación de la función esperaba 2s y después contaba cuántos mensajes "pendientes" había; si había 2 o más, esa invocación abortaba sin responder. Con 2+ invocaciones corriendo casi en paralelo, **todas** se veían a sí mismas + a las otras como "2+ pendientes" y **todas** abortaban — la conversación quedaba sin ninguna respuesta, ni del bot ni de alerta al equipo. Fix: cada invocación ahora guarda el `id` de la fila que insertó y, tras el debounce, chequea si esa fila sigue siendo la más reciente pendiente; si no lo es, deja que la invocación del mensaje más nuevo sea la que procese y combine todo.
- ✅ **Filtro de historial de conversación silenciosamente vacío** — `.eq("es_respuesta_manual", false)` es estricto en Postgres (`NULL != false`), así que excluía también las filas viejas donde esa columna nunca se seteó explícitamente (quedó en `NULL`). Efecto: el bot podía perder el contexto de mensajes previos de la misma conversación al armar la respuesta. Cambiado a `.or("es_respuesta_manual.eq.false,es_respuesta_manual.is.null")`.
- ✅ **`responder-mensaje`** (botón "Responder" manual del panel, en Chats de Comunicaciones): las respuestas a Instagram DM se mandaban con el endpoint, page ID y token de **Facebook** (`graph.facebook.com` + `FB_PAGE_ID` + `META_FB_PAGE_TOKEN`) en vez de los de Instagram (`graph.instagram.com` + `IG_PAGE_ID` + `META_ACCESS_TOKEN`) — mismo criterio que ya usa correctamente `agente-mensajes` para el envío automático. Esto rompía cualquier respuesta manual a un DM de Instagram.

**No confirmado como causa única** — no se pudo verificar contra `panel_errores` ni `mensajes_publico` en vivo (RLS bloqueó la lectura con la anon key), así que estos son los bugs reales encontrados en el código, pero puede haber otro factor puntual del incidente que reportó Tomás sin que quedara evidencia en el repo.

**Deploy realizado (15 Sep 2026):** `agente-mensajes`, `responder-mensaje`.

---

## Fix (15 Sep 2026) — Agente de promociones: búsqueda poco certera

**Motivación:** Tomás probó "🔄 Buscar ahora" y el agente traía ruido — promos genéricas de cualquier tarjeta/comercio en vez de lo que realmente sirve: planes de cuotas sin interés que ofrecen los procesadores/posnet (Viumi, Payway) al cobrar con tarjetas de determinado banco. Ejemplo real que dio Tomás: "en Viumi a veces ofrecen pagos en cuotas con tarjetas Macro... y cosas así en su posnet". Además el agente confundía **Banco Macro** con **Makro** (cadena de supermercados mayoristas, sin relación).

- ✅ Reescritas las 5 queries de Tavily en `agente-promociones` para apuntar específicamente a "posnet + planes de cuotas sin interés + comercios adheridos" en vez de "promociones [fuente] Argentina" genérico
- ✅ Reescrito el system prompt de Claude: sección explícita "QUÉ BUSCAR" (financiación para comercios que cobran con tarjeta, no ofertas de compra al público) y "QUÉ DESCARTAR" (promos de una cadena/local específico no relacionado, y regla explícita para no confundir Banco Macro con Makro supermercados)
**Deploy realizado (15 Sep 2026):** `agente-promociones` (queries + system prompt reescritos). Pendiente: correr "🔄 Buscar ahora" de nuevo y confirmar que el ruido bajó.

---

## Implementado (14 Sep 2026) — Chat IA de cursos vinculado a un curso existente + contexto automático

**Qué hace hoy** (resumen — el detalle bug-por-bug de cómo se llegó acá se podó del historial el 15 Sep, ver commit `389e5dc`):

- `agente_cursos_chats.curso_id` — un chat guardado puede quedar vinculado a un curso ya existente. Botón **"🔗 Vincular curso"** en el header del modal de chat (buscador por nombre); se restaura solo al retomar (`cargarChatCurso`) un chat que ya tiene `curso_id`.
- Botón **"🤖 Colaborar con IA"** en el detalle de cada curso (`abrirChatIAParaCurso()`) — abre directo el chat vinculado a ese curso: retoma el guardado si existe, o arranca uno nuevo ya vinculado. Con un chat vinculado, el botón "💾 Crear curso" se oculta (evita duplicar el curso por error).
- Los documentos generados (`_descargarDocumentoIA()`) se guardan en la tab Archivos del curso vinculado del chat — ya no dependen de `_cursoDetalleId` (variable ajena que podía apuntar a cualquier otro curso visitado antes).
- **Contexto automático:** al abrir "Colaborar con IA", `_cargarArchivosCursoComoContexto(cursoId)` trae los archivos ya subidos a la tab Archivos (mismo pipeline de extracción que `adjuntarArchivoCursoIA`: mammoth para `.docx`, xlsx.js para `.xlsx`/`.xls`, base64 directo para PDF/imágenes — tope `MAX_ARCHIVOS=6`/`MAX_MB=8`). Además, `agente-cursos` recibe `curso_id` en cada mensaje y arma un bloque `## CURSO EN CONTEXTO` en el system prompt con la ficha del curso (`cursos.*`), instructores (`curso_instructores`), inscriptos activos (`inscripciones`) y materiales (`curso_materiales`) — el agente no necesita que le repitas fechas/cupos/instructor si ya están cargados.

**Estado:** confirmado funcionando end-to-end en producción (14-15 Sep 2026).

---

## Implementado (16-17 Sep 2026) — Estandarizar respuestas: sacar de la IA lo que es puro dato

**Motivación:** conversación con Tomás — con el técnico están viendo cómo reducir el uso de tokens/IA en `agente-mensajes` y `agente-cursos` estandarizando las respuestas que son datos puros (cantidad de inscriptos, calendario, público objetivo, precio) en vez de hacer que la IA las razone cada vez. Arrancado por `agente-cursos` a pedido de Tomás. Motivo real no es el costo en dólares (a este volumen es marginal, ver sección de límites de IA) sino velocidad, consistencia y evitar que la IA alucine un dato que ya está en la base.

### Paso 1 — Calendario 100% en JS, sin IA
- Modal "Nuevo Curso" — al tocar fecha inicio/fin (`oninput`), `checkFechaCursoNuevo()` valida al instante: fin de semana, feriado nacional 2026 (mismo listado que antes vivía en el system prompt de `agente-cursos`), y superposición con otro curso ya cargado (contra el array `cursos` en memoria, sin ninguna llamada a IA)
- Pendiente (no incluido en este cambio): el chequeo de fecha *conversacional* dentro del chat ("¿podemos dar el curso el 25 de mayo?") sigue pasando por el LLM — interceptarlo requiere reconocer la pregunta en lenguaje natural, que es más complejo que un campo de formulario

### Paso 2 — Respuesta directa para preguntas puntuales sobre un curso vinculado
- `_tryRespuestaDirectaCurso(texto, cursoId)` en `sendCursoIA()` — si el chat está vinculado a un curso y el mensaje es corto (≤80 caracteres) y matchea un patrón conocido (inscriptos, cupos, precio/arancel, público objetivo), responde directo desde `cursos` (ya en memoria) + una consulta liviana a `inscripciones` para el conteo real — sin llamar a `agente-cursos`
- La respuesta se marca visualmente "⚡ Respuesta directa — no se usó IA" para que quede claro que no pasó por Claude
- Cualquier mensaje que no matchee ningún patrón (o supere los 80 caracteres) sigue el camino normal hacia la IA — ante la duda, no se intercepta

### Paso 3 — `publico_objetivo` como columna real + ciclo de vida completo
- Nueva columna editable `cursos.publico_objetivo` (modal de creación + vista de detalle, mismo patrón que `respaldo_institucional`)
- `crearCursoDesdeIA()` la extrae como campo propio (antes quedaba mezclada dentro del texto libre de `descripcion`)
- **Regla clave del interceptor:** si la columna está cargada → respuesta directa (como inscriptos/cupos/precio). Si está vacía → se deja pasar a la IA, porque ahí no hay un dato para buscar — es una decisión de diseño todavía no tomada (Bloque B del Intake Guiado). Interceptar ahí sería inventarle una respuesta al usuario en vez de responder un lookup real
- **Cierre del círculo:** cuando el agente genera una `ficha_diseno` con `publico_objetivo` definido, aparece un botón "💾 Guardar público objetivo" en la card del documento (`_guardarPublicoObjetivoDesdeFicha()`) que lo escribe directo en el curso vinculado — la próxima vez que alguien pregunte, ya es un lookup puro

**SQL corrido** (`cursos.publico_objetivo` — verificado 17 Sep 2026 contra la API real).

**Sin deploy de Edge Functions** — todo este cambio es frontend puro (`index.html`), no tocó ninguna función.

### Paso 4 — Lo mismo en `agente-mensajes` (el bot de cara al cliente, el que más consume)
- `_tryRespuestaDirectaCurso()` + `_matchCursoEnTexto()` en la edge function — antes de traer `publicaciones`/`mejoras`/`planes` y de llamar a Claude, intenta responder directo si el mensaje pregunta por **cupos** o **precio/arancel** de un curso que identifica sin ambigüedad (matcheo de palabras distintivas del nombre contra `cursos`, exige que el mejor candidato le gane claro al segundo)
- Mucho más conservador que en el panel por ser un canal externo con clientes reales: no intercepta fechas ni público objetivo (solo cupos/precio), mensajes >150 caracteres siempre van a la IA, imágenes siempre van a la IA, y ante cualquier ambigüedad de curso no intercepta
- Si intercepta: ahorra las 3 queries de contexto (`publicaciones`/`mejoras`/`planes`) + el llamado completo a Claude; el mensaje queda igual registrado en `mensajes_publico` como `estado='respondido'` para no romper el historial ni las vistas de Chats del panel

**Deploy realizado (17 Sep 2026):** `agente-mensajes`.

### Paso 5 — Fechas como cuarto patrón (panel + agente-mensajes)
- Misma lógica replicada en los dos lugares donde ya vivían cupos/precio: "¿cuándo es/empieza/termina el curso X?", "fecha de inicio/fin" → responde `fecha_inicio`/`fecha_fin` de `cursos` sin pasar por la IA
- En el panel: patrón agregado a `_tryRespuestaDirectaCurso()` (chat vinculado a un curso)
- En `agente-mensajes`: mismo patrón + requiere identificar sin ambigüedad el curso mencionado (`_matchCursoEnTexto`), igual que cupos/precio — mismas reglas de seguridad (mensaje corto, curso sin ambigüedad, dato cargado)

**Deploy pendiente (Supabase Dashboard → Edge Functions):** `agente-mensajes` (nuevo patrón de fechas).

### Paso 6 — Stock de inventario como lookup, no como razonamiento de IA
- Motivación: `agente-cursos` manda el `INVENTARIO_EQUIPOS` completo (tabla de 12 ítems) en cada mensaje y le pide a la IA que razone disponibilidad — el mismo problema que cupos/precio/fecha, aplicado a stock
- Nuevo interceptor `_tryRespuestaDirectaStock(texto)` en `sendCursoIA()`, probado después de `_tryRespuestaDirectaCurso` en la misma llamada
- Matchea el ítem de inventario por nombre (`_matchInventarioEnTexto`, mismo criterio de palabras distintivas que el matcheo de cursos)
- **Sin fecha mencionada:** responde `stock_disponible`/`stock_actual` directo
- **Con fecha mencionada** (`_parseFechaDeTexto` soporta "10 de mayo", "10/05", "10-05-2026"): calcula disponibilidad real para ese día sumando `cantidad_estimada` de TODOS los cursos no cancelados que usan ese ítem en fechas superpuestas — **misma lógica exacta que ya usa `loadInstMat()`** en la tab "Instructores y materiales" de un curso (no es una regla nueva, es la lógica determinista ya validada de la sección "Implementado 10 Sep 2026", ahora expuesta también por chat)
- Ante cualquier duda (ítem ambiguo, mensaje largo) no intercepta, sigue a la IA

**Sin deploy de Edge Functions** — frontend puro (`index.html`).

**Próximos candidatos (a definir con Tomás cuando se retome):** evaluar si conviene el mismo tratamiento en otros agentes (`agente-financiero`, `agente-comunicaciones`); replicar el interceptor de stock también en `agente-mensajes` si algún cliente externo llega a preguntar por equipamiento (poco probable, es más un caso de uso interno).

### Paso 7 — Prompt caching en `agente-cursos` (Lever #1 de reducción de tokens)

**Motivación:** después de cerrar el paso 6, Tomás preguntó si había formas de reducir el gasto de prompts además de los interceptores. Se propusieron 4 palancas (caching, armado condicional del prompt, downgrade de modelo para consultas simples, recorte de `agente-mensajes`); se arrancó por la de mayor impacto y menor riesgo.

- `agente-cursos` — el `system` se partió en dos bloques: `sistemaEstatico` (SKILL_CURSOS + PROGRAMA_MSP + DOCS_NORMATIVOS + INVENTARIO_EQUIPOS + ESTRATEGIA_OFERTA + PLANTILLA_DISENO — miles de tokens que nunca cambian) con `cache_control: {type:"ephemeral"}`, y `sistemaDinamico` (fecha de hoy, modo conciso, cursos/instructores en vivo, curso en contexto) sin cache, siempre después del bloque cacheado para no invalidarlo
- Anthropic GA, sin beta header — el bloque estático supera de sobra el mínimo cacheable de Sonnet (1024 tokens)
- **Hallazgo propio durante la implementación:** con caching activo, `response.usage.input_tokens` pasa a ser solo el remanente sin cachear — los tokens reales quedan repartidos en `cache_creation_input_tokens` (escritura, ~1.25×) y `cache_read_input_tokens` (lectura, ~0.1×), dos campos que `ia_uso` y `chequearLimiteIA()` nunca sumaban. Sin corregirlo, el límite de tokens y el desglose de uso por función iban a **subestimar el consumo real** apenas se activara el cache en cualquier función
- Corregido en las **9 funciones instrumentadas** (`agente-cursos`, `agente-mensajes`, `agente-financiero`, `agente-comunicaciones`, `verificar-reunion`, `agente-reuniones`, `agente-promociones`, `cierre-mensual`, `leer-factura`) y en **3 lugares del panel** que también sumaban `ia_uso`: `loadDetalleUsoIA()` (modal "Ver detalle" de Usuarios), la KPI de alertas del dashboard (línea ~5285) y `loadLimiteIAOrg()` (card "🎚️ Uso de IA — organización", línea ~20305) — los tres ahora incluyen `cache_creation_input_tokens`/`cache_read_input_tokens` en el `select` y en la suma
- Solo `agente-cursos` tiene la restructuración real de caching (bloque estático/dinámico separado); las otras 8 funciones solo recibieron el fix de conteo, para que el agregado compartido de `ia_uso` no quede mal apenas se sume caching en cualquiera de ellas más adelante

**SQL pendiente (correr en Supabase SQL editor):**
```sql
ALTER TABLE ia_uso ADD COLUMN IF NOT EXISTS cache_creation_input_tokens int DEFAULT 0;
ALTER TABLE ia_uso ADD COLUMN IF NOT EXISTS cache_read_input_tokens int DEFAULT 0;
```

**Deploy pendiente (Supabase Dashboard → Edge Functions):** las 9 funciones de arriba — ninguna de estas ediciones está en efecto hasta redeployarlas (y correr el SQL antes, si no el INSERT con los campos nuevos puede fallar).

**Pendiente (fase 2, no arrancada):** aplicar el mismo split estático/dinámico de caching a `agente-mensajes` — ahí `buildSistema()` entrelaza texto estático (FAQ, reglas, ejemplos) con datos dinámicos (`cursosTexto`, `pubTexto`, `mejorasTexto`, `planesTexto`, `siteContent`) en un solo string, así que requiere reordenar la función, no es un split mecánico como en `agente-cursos`. Quedan también sin explorar las otras 3 palancas propuestas (armado condicional del prompt, downgrade a Haiku para consultas simples, recorte de `agente-mensajes`).

### Fix crítico (17 Sep 2026) — `agente-mensajes` llevaba tiempo respondiendo sin datos reales de cursos

**Motivación:** Tomás reportó un caso real (curso de cirugía mínimamente invasiva de Derlin Juárez Muas) donde el bot gastó ~10.000 tokens en 3 llamadas y aun así contestó evasivo ("no tengo el arancel publicado... prefiero conectarte con el equipo") pese a que el curso **sí tenía arancel cargado ($850.000) y cupo (100)**.

- **Causa raíz:** la consulta `supabase.from("cursos").select(...)` en `procesarMensaje()` pedía una columna `instructor` que **no existe** en la tabla (el campo real es `instructor_nombre`) — Postgres devuelve error 42703 en el `select` completo, así que `cursos` volvía `null`/vacío en **absolutamente todos los mensajes**, sin ninguna señal de error visible (el catch silencioso de Supabase JS no tira excepción, solo deja `data:null`)
- Efecto doble: (1) el interceptor `_tryRespuestaDirectaCurso()` nunca tenía datos contra los que matchear, así que cupos/precio/fecha de CUALQUIER curso siempre caían a la IA; (2) la IA tampoco tenía contexto real de cursos (`cursosTexto` quedaba en "No hay cursos próximos publicados"), así que improvisaba respuestas evasivas en vez de alucinar o de admitir que no tenía nada — el prompt completo (FAQ, reglas, ejemplos, programa MSP, fetch del sitio web) se seguía gastando igual, por nada
- **Fix:** `instructor` → `instructor_nombre` en el `select` y en el armado de `cursosTexto` (`buildSistema`)
- Verificado contra la API real: con la columna corregida, el curso de Derlin Juárez Muas trae `arancel:850000, cupos_max:100` — el interceptor ahora sí lo va a resolver sin IA

**No se sabe hace cuánto estaba roto** — no hay forma de saber desde cuándo (no quedó registrado en `panel_errores`, que es de errores del panel, no de edge functions). Cualquier respuesta histórica del bot sobre cupos/precio/fecha de un curso específico pudo haber sido una improvisación de la IA sin datos reales de por medio, no una alucinación aislada.

**Deploy pendiente (Supabase Dashboard → Edge Functions):** `agente-mensajes`.

---

## Auditoría módulo contable (21 Sep 2026) — Fase 1 y 2 ya existían, sin documentar

**Motivación:** Tomás quería evaluar orientar el plan de cuentas a la numeración de Tango Gestión (el nuevo equipo de contadores usa Tango, más simple que Finnegans) y pidió analizar a fondo el estado real de la contabilidad de partida doble antes de seguir. Al revisar la base directamente se descubrió que **la Fase 1 y la Fase 2 del roadmap contable (`plan_modulo_contable_metanoia.md`) ya estaban implementadas y funcionando desde el 17/07/2026** — 44 cuentas en `plan_cuentas`, `parametros_impositivos` cargado, 110 asientos contables reales generados automáticamente. Ninguna sesión anterior lo dejó anotado acá, así que el roadmap decía "pendiente" hace más de dos meses.

**Lo que funciona bien:** los 110 asientos existentes están **perfectamente balanceados** (debe=haber sin excepción, verificado sumando todos los `asientos_movimientos` por asiento). El motor de partida doble (`generarAsiento()`) en sí es correcto.

**Bugs reales encontrados y corregidos (commit `c5d0a6b`):**

1. **Los asientos de pago de sueldo fallaban el 100% de las veces, en silencio.** El código mandaba `tipo:"pago_sueldo"` pero el `CHECK` constraint de `asientos_contables.tipo` solo acepta `'sueldo'` (verificado con inserts de prueba directos contra Supabase). El `.catch(()=>{})` que envolvía la llamada se tragaba el error sin ningún aviso — **0 asientos de sueldo existían en la base** pese a que se pagan sueldos regularmente.

2. **Causa raíz de fondo:** `_MCF_META` (el catálogo de cuentas sugeridas cuando el modal de "cuenta faltante" se dispara) tenía el eje 4/5 **invertido** respecto al `plan_cuentas` real — asumía 4=Egresos/5=Ingresos, cuando el plan poblado en julio es al revés (4=Ingresos, 5=Egresos). Esto hizo que el código de sueldo (`4.2.01.001`) y el de intereses de préstamo (`4.2.03.001`) apuntaran a cuentas de **Ingresos** en vez de Egresos. Corregidos a los códigos reales (`5.1.01.001` Sueldos y cargas sociales, `5.3.01.001` Intereses pagados) en los 4 lugares que generan estos asientos. `_MCF_META`/`_mcfTipoByCode` reescritos para coincidir con la numeración real.

3. **12 de 18 comprobantes marcados "pagado" nunca generaban su asiento de pago.** Existe un botón "Pagar" directo (`confirmarPagoComp`, sin Orden de Pago formal) que solo movía `caja_movimientos`, nunca la contabilidad — a diferencia del flujo de OP formal, que sí genera el asiento. Resultado: la cuenta "Proveedores" en los libros estaba sobreestimada (mostraba deuda de facturas ya pagadas). Agregado el asiento también en ese camino, con `origen:"comprobante_pago"` (distinto de `"comprobante"`, que ya usa el devengado del mismo comprobante) para no colisionar en la deduplicación del backfill.

4. **`mcfConfirmar()` no creaba los niveles intermedios faltantes del plan de cuentas.** Si una cuenta nueva necesitaba un padre que no existía todavía, quedaba huérfana (`cuenta_padre_id: null`), rompiendo la jerarquía y los subtotales. Encontrado en producción: la cuenta `4.2.03.001 "Intereses y gastos financieros"` (creada 15/09/2026) estaba huérfana por este motivo — verificado que no tenía movimientos asociados y se borró. Nuevo helper `_mcfAsegurarPadres()` crea la cadena completa de ancestros antes de crear la cuenta imputable.

**SQL pendiente (correr en Supabase SQL editor)** — el código ya usa `'pago_cuota_prestamo'` y `'ajuste_manual'` como tipos legítimos y distintos (con su propio label/color en el Libro Diario), pero nunca se agregaron al constraint original:
```sql
ALTER TABLE asientos_contables DROP CONSTRAINT IF EXISTS asientos_contables_tipo_check;
ALTER TABLE asientos_contables ADD CONSTRAINT asientos_contables_tipo_check
  CHECK (tipo IN ('devengado_compra','pago_compra','devengado_venta','cobro_venta','sueldo','ajuste','apertura','pago_cuota_prestamo','ajuste_manual'));
```

**Pendiente — correr backfill después del SQL:** botón admin "🔄 Generar históricos" (tab Libro Diario, dentro de Impuestos) — ahora también cubre los 12 pagos directos sin OP y debería poder generar los asientos de sueldo que fallaban. Todavía no se corrió después de este fix.

**Sin hacer todavía (no es bug, es alcance):** el lado de ingresos (ventas/cursos/alumnos) — `devengado_venta`/`cobro_venta` — nunca se implementó. Coincide con la Fase 3 del roadmap (`cuenta_corriente_alumnos` + importador Finnegans), que sigue pendiente. Hoy los libros contables solo tienen la mitad de la película: compras sí, ventas no.

**Decisión pendiente de Tomás — numeración estilo Tango:** todavía no se tocó el plan de cuentas para alinearlo a Tango Gestión. Paso siguiente sugerido: pedirle al equipo de contadores el export/pantallazo del plan de cuentas real que usan en su instancia de Tango, para calcarlo en vez de aproximarlo — cada instalación personaliza su propia numeración.

**SQL corrido (21 Sep 2026):** el ALTER del constraint de arriba ya se ejecutó en Supabase.

**Pendiente para la próxima sesión:** después de correr "🔄 Generar históricos" (Libro Diario), quedaron algunos asientos de **cuotas de préstamos sin generar** — Tomás lo notó al revisar, todavía no se investigó la causa (podría ser cuotas sin `prestamo_id` válido, sin `capital`/`intereses` cargados, u otra cosa). Retomar desde ahí.

---

## Implementado (24 Sep 2026) — Aprobación de cursos + escalación bot por email dinámica

### Aprobación de cursos para publicar
- ✅ **Cursos creados por no-admins** siempre se crean en `Borrador` con `publicacion_aprobada=false`
- ✅ **Admins que crean cursos**: auto-aprobados (sin fricción para el flujo habitual de Tomás/Mario/Amparo)
- ✅ **Banner de estado de aprobación** en el detalle de curso (entre cd-header y cd-tabs):
  - 🟡 Ámbar para admins: "⏳ Borrador pendiente..." + botón "✅ Aprobar para publicar"
  - 🟡 Ámbar para no-admins: "⏳ Borrador pendiente de aprobación de un administrador" (sin botón)
  - 🟢 Verde: "✅ Aprobado para publicar por [nombre] · [fecha]"
- ✅ **`setEstadoCurso` bloqueado** para no-admins: no pueden pasar a Convocatoria/Inscripciones/En curso/Educación médica continua si `publicacion_aprobada=false`
- ✅ **Edge function `aprobar-publicacion-curso`**: PATCH + email SMTP a todos los admins activos + al creador del curso (match por `usuarios.nombre`)
- ✅ **SQL corrido (24 Sep 2026)**: 3 columnas + backfill (`publicacion_aprobada=true` para cursos que ya no son Borrador)

```sql
ALTER TABLE cursos ADD COLUMN IF NOT EXISTS publicacion_aprobada boolean DEFAULT false;
ALTER TABLE cursos ADD COLUMN IF NOT EXISTS aprobado_para_publicar_por text;
ALTER TABLE cursos ADD COLUMN IF NOT EXISTS aprobado_para_publicar_en timestamptz;
UPDATE cursos SET publicacion_aprobada = true WHERE estado != 'Borrador';
```

### Escalación bot por email — destinatarios dinámicos
- ✅ `sendEmailEscalacion` en `agente-mensajes` ya no usa emails hardcodeados — lee `notificaciones_config.escal_bot_email=true` y envía a esos usuarios
- ✅ Toggle "📨 Escalaciones del bot (email)" en pg-notif, visible solo para admins y comunicaciones
- Fallback: si nadie tiene el toggle activado, envía a `tlarran@metanoiasmx.com`

### Estándar de documentos del agente de cursos (4 entregables)
- ✅ `ESTANDAR_DOCUMENTOS` en `agente-cursos` — calidad mínima basada en los 4 documentos presentados en el congreso (ficha PEV1, contenido teórico, manual de facilitador, cronograma)
- ✅ Tipo `contenido_teorico` — módulos con secciones en prosa + examen por módulo, renderer Word
- ✅ Sistema de aprobación de cursos agendado para cuando se incorporen instructores SASIM

### Pendiente agendado
- [ ] **Biblioteca de PDFs + búsqueda semántica para agentes** — ver discusión del 24 Sep 2026. Opción B (texto full-text search en PostgreSQL sin embeddings) como primera iteración. Cuando la biblioteca de material médico crezca y la búsqueda quede corta, migrar a pgvector.

---

## Implementado (1 Oct 2026) — Automatizaciones Auren (A-F), Centro de Control, fixes NPS/diploma/permisos

**Motivación:** Tomás compartió el "DIAGNOSTICO CONTABLE ACTUAL ND.pdf" de Auren (estudio contable externo) — primera evaluación formal de los circuitos administrativo-contables. Se construyeron las 6 automatizaciones propuestas, de más simple a más compleja, y de paso se resolvieron varios pedidos sueltos del mismo día (cuenta puente de socios, Centro de Control semanal, fixes de NPS/diploma/permisos). Detalle completo en memoria (`project_diagnostico_auren_automatizaciones.md`).

### Automatizaciones Auren A-F (todas implementadas y deployadas)
- **A — Calendario impositivo**: tabla `calendario_impositivo` con fechas tope Auren (SUDES/POINTERS), tab en Impuestos, alertas en dashboard, **y ahora integrado también al Calendario unificado** (filtro Finanzas, dot naranja/rojo según urgencia)
- **E — "📢 Avisar compra nueva"**: botón en dropdown de usuario (hoy restringido solo a `admin`, ver más abajo) → card pendiente en Comprobantes + notificación al responsable de pagos
- **F — Medios de pago personales**: toggle "personal" en `medios_pago` + badge + alerta mensual de gasto con plata personal (apoya independencia patrimonial)
- **B — Checklist semanal "Circuito de pagos (jueves)"**: rutina recurrente con sub-tareas (tabla `rutinas` existente) + alertas de rutinas en dashboard. De paso se encontró y corrigió un bug: el generador de tareas desde rutinas usaba el campo `notas` en vez de `descripcion` para el contenido del checklist.
- **C — Email automático al proveedor**: edge function `enviar-pago-proveedor` — comprobante de pago + certificado de retención al marcar "pagado" vía OP formal
- **D — Circularización de saldos**: botón "Circularización" en Comprobantes, edge function `enviar-circularizacion`, email a proveedores con mayor saldo pendiente

### De paso (pedido explícito, no parte del diagnóstico original)
- ✅ **OP con logo y datos fiscales reales** — `generarPDFOrdenPago` (ahora async) carga `logo-sudes.png`/`logo-pointers.png` + `getFiscalSociedad()` (razón social, CUIT, domicilio, condición IVA) en vez del texto genérico "Metanoia SMX · SUDES"
- ✅ **Cuenta puente de socios** — para facturas pagadas con plata personal de los socios, con detalle **por socio individual** (no un pozo común): medios de pago nuevos tipo `cuenta_socio` ("Aporte Socios SUDES"/"POINTERS"), tabla `aportes_socios` (socio_id, sociedad, tipo aporte/devolución), cuentas `2.1.05.001`/`002` en plan de cuentas, tab "🤝 Socios" en Cuentas Corrientes con botón de devolución. Se encontró de paso que `medios_pago.cuenta_contable_id` estaba documentado como corrido en julio pero nunca se había ejecutado, y que `getBancoCodigoPorMedio()` adivinaba la cuenta contable por nombre en vez de usar el vínculo real — ambos corregidos.

### Centro de Control semanal (nueva página, `pg-control`)
- ✅ 5 secciones: reuniones sin convertir a tareas, tareas vencidas por persona (con botón eliminar), promociones por aprobar, NPS pendiente, próximas visitas
- 🐛 **Bug real encontrado y corregido**: los action items extraídos de transcripciones de reuniones (`reuniones.tareas_extraidas`, JSONB) nunca se convertían en tareas reales del Kanban — quedaban como texto muerto para siempre. Ahora cada ítem tiene botón "✓ Crear tarea" que inserta en `tareas` y marca `convertida:true` in-place en el JSONB.

### Fix NPS — feedback sin nota numérica se perdía
- 🐛 Alumnos que respondían con comentario cualitativo sin enviar nunca un número 0-10 (caso real: Bryanna Ortiz) nunca generaban fila en `nps_respuestas` — el flujo solo actuaba si podía parsear un número. Nuevo estado `pidiendo_nota` en `nps_envios`: si llega comentario sustantivo sin número, el bot lo guarda y vuelve a pedir la nota; si el alumno nunca la manda, **Tomás puede pedirle a Claude que interprete una nota según el comentario** (criterio explícito del usuario) en vez de dejarlo sin puntuar.

### Fixes de permisos y diploma (1 Oct 2026)
- ✅ **"📢 Avisar compra nueva"** ahora oculto para `comunicaciones`/`instructor`/`logistica`/`proveedor` (mismo patrón CSS `body.rol-X`) — queda solo para `admin`, preparado para el futuro rol `contable`
- ✅ **Diploma — solo firman los instructores `rol=titular`** de `curso_instructores` (no asistentes/invitados) — confirmado que la columna `rol` ya existe en producción con valores `titular`/`asistente`/`invitado`

**Pendiente de cierre:** armar el resumen final de todo lo automatizado + propuesta para elevar a los contadores de Auren, y preguntarles qué archivos/exports les sirven (rol `contable` sigue diferido hasta esa reunión, ver sección de arriba).

---

## Implementado (2 Oct 2026) — Extractos bancarios (PDF Macro), resúmenes guardados y cierre de tarjeta

**Motivación:** preparar el cierre de mes y de balance (30/06). Los gastos bancarios nunca se contabilizaban y no había archivo de resúmenes. Criterios contables **confirmados por la contadora (Estela, 2 Oct 2026)**.

- ✅ **Importar extracto PDF del Macro** (Cash Flow → Conciliación → 📄): lee el PDF en el navegador con pdf.js (lectura por coordenadas, sin IA). El signo de cada movimiento sale de la variación del saldo. Detecta la sociedad por CUIT (`datos_fiscales_sociedad`). **Controles contra el propio banco**: el saldo debe cerrar, y la suma de DBCR 25413 y de SIRCREB debe coincidir con los totales que imprime el extracto; si no cierra, no deja importar. Probado con agosto 2026 de SUDES: 0 errores, asiento balanceado al centavo.
- ✅ **Pantalla de revisión** antes de confirmar: controles, totales por categoría, asiento propuesto y reclasificación manual de cualquier movimiento. La cuenta en dólares se lee pero **no se importa todavía** (falta cuenta contable USD).
- ✅ **Asiento mensual `gastos_bancarios`** (un asiento por extracto): comisiones/mantenimiento → 5.3.01.002; intereses → 5.3.01.001; IVA de comisiones/intereses → 1.1.03.001; percepciones IVA → 1.1.03.003; SIRCREB → 1.1.03.004 (activo a favor, no gasto); **ley 25.413**: 33% informado por el banco → 1.1.03.002 (crédito a computar) y el resto → 5.3.02.001 (gasto); **con certificado MiPyME vigente computa el 100%** (checkbox en la revisión, se recuerda en `datos_fiscales_sociedad.mipyme_vigente`). Comisión de transferencia de $121 = $100 neto + $21 IVA.
- ✅ **🗂 Resúmenes** (nueva pestaña de Cash Flow): archivo de todos los extractos con el PDF original (bucket privado `extractos-bancarios`, enlace firmado), saldos, totales por concepto, asiento generado, cobertura de los 12 meses del ejercicio (1/07–30/06) por sociedad, exportación a Excel y anulación de una importación.
- ✅ **Cierre de tarjeta**: en el extracto, el débito "VISA PESOS" tiene botón 💳 *Cerrar tarjeta*. Asiento `liquidacion_tarjeta`: Debe tarjeta (pasivo 2.1.06.xxx) / Haber banco; los cargos financieros (intereses, sellos) van a gasto. Marca las facturas pagadas con esa Visa (`comprobantes_compra.liquidacion_tarjeta_id`). El saldo de la tarjeta puede quedar negativo si hay consumos sin factura cargada; se corrige solo al cargarlas.
- 🐛 **Bug corregido**: las 2 Visa y las 2 cuentas Macro no tenían `cuenta_contable_id` y `getBancoCodigoPorMedio` caía en "banco" por el nombre: una compra con Visa figuraba como salida de banco. Se crearon 2.1.06.001/002 (Visa SUDES/POINTERS), se vincularon los 4 medios y se corrigió el asiento de Signal Seguridad. Las 2 facturas de POINTERS pagadas con Visa siguen sin asiento de pago: correr 🔄 Generar históricos.
- Cuentas nuevas en el plan: 1.1.03.002/003/004, 2.1.06 (+.001/.002), 5.3.01.002, 5.3.02 (+.001).

- ✅ **Certificado MiPyME con alerta de vencimiento** (🗂 Resúmenes, tarjeta por sociedad): se sube el PDF, el panel lee el CUIT (verifica que sea de SUDES o POINTERS) y la fecha de vencimiento ("Hasta: dd-mm-aaaa"), pide confirmarla y la guarda en `datos_fiscales_sociedad.mipyme_vencimiento`. Alerta en el dashboard desde 60 días antes (crítica si venció). El importador de extractos solo aplica el 100% si el certificado sigue vigente al fin del período; si venció, usa 33% y avisa. **Certificado de SUDES cargado el 2/10/2026: vigencia 08-08-2026 → 31-10-2026** (renovar antes del 31/10). ⚠️ Arranca el 08/08: del extracto de agosto, los movimientos del 1 al 7 quedan fuera de la vigencia; consultar a la contadora si se prorratea.

- ✅ **Cruce panel ↔ banco** (Conciliación): los movimientos que carga el panel (sin saldo) se cruzan contra el extracto importado: mismo signo, mismo importe y fecha a ±5 días (primero exacto, después ±0,5% marcado como "aproximado"). Corre solo al importar y con el botón 🔗 *Cruzar con el banco*. El par se muestra como una sola fila del lado del banco. **Resaltado**: rojo = está en el panel y no aparece en el banco (solo dentro de meses con extracto importado); ámbar = está en el banco y falta en el panel; filtro "Solo diferencias". Anular un match libera ambos lados. **Cruce ampliado (2 Oct 2026, a partir del extracto de julio de POINTERS):** además del cruce panel↔banco, el botón 🔗 y la importación ahora (a) **unifican duplicados del panel** — un mismo pago anotado por varios caminos (orden de pago + Cash Flow + pago directo, caso Finnegans ×3) se reconoce por número de factura + importe, o por concepto contenido en otro del mismo día e importe; los duplicados quedan marcados `match_tipo='duplicado'` y ocultos (no se borra nada); (b) cruzan los débitos del banco contra **cuotas de préstamos y planes de pago** (AFIP/Rentas se cargan como préstamos; importe exacto, fecha de pago o vencimiento ±6 días), **órdenes de pago** (neto a pagar), **facturas pagadas** y **inversiones** (suscripción, aportes y rescates). Importe exacto primero, después tolerancia de $1. Lo que sigue sin contrapartida queda resaltado en ámbar. **Fondos comunes:** los créditos del CUIT 30693657977 ("ROSARIO VALORE", "GC2") son **rescates de fondos** (Avantia, etc.), no cobros → categoría `rescate_fci`; los débitos "Liq.Susc" son `suscripcion_fci`. Se cruzan con los rescates/aportes cargados en Inversiones (importe exacto, ±6 días). Reclasificados los ya importados de POINTERS jul. **Caso POINTERS jul — resuelto el 2/10/2026 (datos corregidos en Inversiones, AXIS Avantia):** (1) el rescate de $374.945 del 07/07 era en realidad $374.000 pedido a Avantia por mail el 13/07 → corregido monto y fecha (y devueltos $945 al valor del fondo); (2) el cheque Fenix Jul-26 POINTERS de $20.000.000 se depositó directo en la inversión (la cobranza dice "📈 AXIS AVANTIA", cobrado 21/07) pero solo se había registrado el neto de $6.000.000 → aporte corregido a $20.000.000 del 21/07 más un rescate de $14.000.000 del 23/07 transferido a Macro (capital $58,5M → $72,5M; valor del fondo sin cambios). El rescate de $37.625.055 del 07/07 es un eCheck para pagar simuladores, no entra al banco. **Lección:** un cheque depositado en una inversión debe registrarse como aporte por el total y los rescates por separado; registrar el neto rompe el cruce con el banco. Pendiente de revisar lo mismo en SUDES (cheques de julio y agosto también cobrados a AXIS/Money Market).
- ✅ **🖨 Lista de control** (por extracto, en Resúmenes y en la pantalla de revisión): gastos bancarios e impuestos con casillero, fecha y monto, por sección (ley 25.413, SIRCREB, IVA/percepciones, comisiones, intereses, pagos AFIP/Rentas), con subtotales y control contra los totales que informa el banco. Se usa junto al extracto impreso (PDF original, botón 📄) para tildar con resaltador.

**SQL:** `sql_extractos_bancarios.sql` ejecutado el 2/10/2026 (bucket + tablas + columnas + tipos de asiento + `cierres_mensuales`). **Falta correr la última línea**: `ALTER TABLE datos_fiscales_sociedad ADD COLUMN IF NOT EXISTS mipyme_archivo_path text;` (para guardar el PDF del certificado).

### 🔒 Cierre de mes contable (nueva pestaña de Cash Flow, por sociedad)
- ✅ Pestaña **🔒 Cierre de mes** (el botón "Cerrar mes" de arriba lleva acá): elegís sociedad y mes y verifica contra la base real (datos y asientos, sin IA, sin edge function nueva). El checklist operativo + análisis IA anterior sigue disponible con el botón "📋 Checklist operativo + IA".
- **Controles**: extracto bancario importado y contabilizado · cruce panel↔banco · pagos de tarjeta cerrados · facturas del mes con asiento de devengado (con cuadre de importes comprobantes vs asientos) · pagos de facturas con asiento (OP o pago directo) · sueldos (pagos sin asiento y empleados sin pago) · cuotas de préstamos (pagadas sin asiento / vencidas sin pagar) · asientos balanceados · VEP vencidos y envíos a Auren pendientes · variación del banco extracto vs libros (informativo: difiere mientras no exista el lado de ventas/cobros).
- **Resumen del mes**: ingresos, egresos, resultado, IVA débito/crédito, gastos bancarios y balance de sumas y saldos por cuenta. Imprimible.
- **Cerrar / reabrir** (`cierres_mensuales`): registra quién y cuándo, guarda una foto de los controles y números; **con pendientes exige una nota** explicando por qué se cierra igual. Cierre **con aviso**, no bloqueante: si se contabiliza algo en un mes cerrado, `generarAsiento` avisa con un toast, y al abrir el mes el panel muestra "cambió después del cierre" comparando contra la foto. Reabrir deja constancia en las notas.
- **Vista del ejercicio** (1/07–30/06) al pie de la pestaña: 12 meses con extracto, asientos, ingresos, egresos, resultado, IVA y estado de cierre; tocar un mes lo verifica. **Exporta a Excel** (cierres por mes + sumas y saldos del ejercicio) para el cierre de balance.
- Probado contra datos reales: SUDES ago/sep y POINTERS sep dan 0 asientos desbalanceados y las facturas cuadran al centavo.
- 🐛 **Bug corregido (cuotas de préstamo sin asiento)**: `backfillAsientos` (🔄 Generar históricos) usaba listas globales (`cfPrestCuotas`, `cfPrestamos`, `cfPagosEmpleados`, `cfEmpleados`) que solo se cargan al visitar Cash Flow; corrido desde Impuestos no encontraba nada y dejaba cuotas y sueldos sin asiento. Ahora carga sus propios datos y, para cuotas, ignora lo anterior al `2026-07-01` (ejercicio cerrado). Además `confirmarPagoCuota` ya no traga el error al generar el asiento. **Pendiente: correr 🔄 Generar históricos** — hoy hay 9 cuotas de jul–sep 2026 pagadas sin asiento que va a generar; otras 16 cuotas más viejas (préstamo "Plan de cuotas de tu préstamo" cuotas 1–16, mar-2025 a jun-2026, marcadas pagadas sin fecha de pago) quedan fuera del corte y hay que revisarlas a mano.
- ✅ **Reporte exportable de NPS** (2 Oct 2026): botón **⭐ Reporte NPS** en Cursos (todos los cursos) y **📥 Reporte exportable** dentro de la pestaña NPS de cada curso. Filtros por curso y período, vista previa y dos salidas: **Excel de 5 hojas** (Resumen con NPS, % promotores/detractores, tasa de respuesta, distribución 0–10 y tabla por curso · Respuestas · Comentarios de menor a mayor nota · Sin responder · **Texto de la encuesta**) y **PDF de descarga directa** (jsPDF, 2 páginas: resumen, por curso, comentarios, sin responder y, como anexo, el texto de la encuesta). El texto de la encuesta está en la constante `_NPS_TEXTOS` de `index.html` (plantilla inicial `nps_experiencia_metanoia` + mensajes de seguimiento del bot); **si se cambia la plantilla en Meta o los textos de `agente-mensajes`, actualizar esa constante** para que el reporte siga diciendo lo que realmente se envía. Fórmulas: `NPS = % promotores (9–10) − % detractores (0–6)`; `tasa de respuesta WhatsApp = alumnos con nota registrada ÷ encuestas enviadas` (un envío por alumno y curso; los reenvíos no cuentan doble). "Sin responder" también marca los que figuran como respondidos pero sin nota guardada, para revisar. Hoy esos 4 son envíos de prueba de Tomás/Patricia.
- **Pendiente (lo hace Tomás, 2 Oct 2026):** importar los extractos de **julio, agosto y septiembre** de SUDES y POINTERS y ver cómo funciona. Lo que no tenga contrapartida queda resaltado (rojo = está en el panel y no en el banco; ámbar = está en el banco y no en el panel); sin extracto, el control del cierre da "crítico". Ajustar reglas de clasificación si aparecen conceptos que hoy caen en "otros pagos/cobros".
- **Ventas / ingresos (`devengado_venta`/`cobro_venta`) quedan en el roadmap** (Fase 3). El técnico de la plataforma e-learning avisó el 2 Oct que **la API ya está lista**: falta que genere el token Sanctum (`ELEARNING_API_TOKEN`) y correr el SQL de las tablas `elearning_*` (ver sección de integración E-learning). Hasta entonces el resultado del mes sale solo con egresos.

### 💳 Pago único de facturas (2 Oct 2026) — fase 1: protecciones

**Problema:** cada botón de pago escribía un conjunto distinto de registros y ninguno controlaba duplicados. La auditoría de los datos reales (20 facturas pagadas desde julio) encontró: Finnegans con 4 movimientos de banco, una factura con 2 de caja, **todas** las pagadas dejaban un egreso de caja (también las de banco y tarjeta) y 147 egresos de caja (~$140M) creados solo por *revisar* facturas. Además el botón **Pagar** directo solo existía para notas de crédito: toda factura, hasta las de tarjeta, tenía que pasar por una orden de pago.

**Regla de negocio (Tomás, corregida el mismo día):** una **orden de pago (OP) no es un pago**: es la *instrucción* de cómo se va a pagar una factura (medio, retenciones). Generarla deja la factura **impaga**; el pago se registra recién cuando se **paga la orden**. La OP existe por las **retenciones** (facturas A por transferencia/efectivo/cheque), pero **cualquier factura puede tener una**. Las facturas chicas o de **tarjeta** se pagan directo con 💳 Pagar (no llevan OP). La Caja muestra **solo efectivo real**.

**Cómo quedó:** un único punto de entrada `registrarPagoFactura()` (helpers `_pagoTesoreria`, `_pagoAsiento`, `_pagoFresco`, `_pagoMedioTipo`) que usan Pagar, Pagar OP y Cash Flow:
- **Dos caminos separados, nunca juntos:** (1) **💳 Pagar** = elegís el medio y se registra en el acto; (2) **📄 Generar OP** = crea la orden (estado `borrador` en la base, "pendiente de pago" en pantalla), sin tocar tesorería ni asientos; después **💸 Pagar OP** (`abrirPagarOP` / `confirmarPagarOP`) registra el pago y marca orden y factura como pagadas. Una OP pendiente se puede editar (✎), ver en PDF o anular (`anularOP`, solo si no está pagada).
- **No se paga dos veces** la misma factura (se vuelve a leer el estado en la base; protege del doble clic y de pantallas desactualizadas). Con una OP pendiente, el **Pagar directo queda bloqueado** (hay que pagar la orden o anularla).
- **Un solo registro de tesorería según el medio:** banco → `banco_movimientos` (reconoce uno ya existente por número de factura + importe); efectivo / cheques de terceros → Caja (reutiliza la línea existente); **tarjeta → ninguno** (la deuda queda en la tarjeta hasta 💳 Cerrar tarjeta); cuenta de socio → aporte del socio. Para banco, tarjeta y socio se retira la línea de caja heredada de la revisión.
- **Un solo asiento** de pago, aunque antes hubiera uno con el otro origen (`comprobante_pago` / `orden_pago`).
- **Una sola OP por factura:** generarla de nuevo actualiza la pendiente (conserva el número); una factura con OP pagada no admite otra. OP con tarjeta: se bloquea.
- **Retenciones practicadas y conciliación bancaria solo consideran OP pagadas.**
- **Revisar una factura ya no crea un egreso de caja.**
- **Botones** (`_accionesPagoHTML`, en Pendientes de pago y Comprobantes): sin OP → 📄 Generar OP + 💳 Pagar; con OP pendiente → 💸 Pagar OP + 📄 PDF + ✎; notas de crédito → solo Pagar.
- **Cash Flow → Pagar concepto:** si el número de factura tipeado corresponde a una factura cargada, el pago va por el camino único (si ya estaba pagada, avisa y solo actualiza el valor real; si el monto no coincide, pide pagar desde Comprobantes por las retenciones). Sin factura cargada, sigue siendo un gasto suelto, ahora sin duplicarse.
- Probado con 31 controles sobre una base simulada (generar OP sin pagar, pagar OP por banco/efectivo/socio, doble pago, pagar directo bloqueado con OP pendiente, anular, tarjeta, movimiento ya anotado desde Cash Flow, botones).

**✅ Limpieza de caja hecha (2 Oct 2026, con OK de Tomás):** se borraron 149 líneas "Auto desde comprobantes" (146 egresos de facturas revisadas/cerradas/pagadas por banco/de una factura ya eliminada + 3 ingresos que se habían generado desde notas de crédito, entre ellas una de $37,6M). Se conservó 1: San Lorenzo $13.569,58, pagada en efectivo. Caja resultante: SUDES +$19,1M, POINTERS +$19,3M (antes −$10,1M y −$53,9M). Respaldo restaurable en `backups/caja_auto_comprobantes_20261002.json`.

**Pendiente (fase 2):** (a) ~~limpiar los egresos de caja heredados~~ hecho; (b) modal único de pago (Pagar + Orden de pago juntos); (c) columna `comprobante_id` en `banco_movimientos` para enlazar el pago a la factura sin depender del número; (d) asiento para gastos sueltos de Cash Flow sin factura; (e) revisar `delComprobante` y el revertir "revisado" por si borran/limpian la línea de caja.

### 👤 Sueldos con factura de honorarios (2 Oct 2026)

**Motivación:** Daniela Postigo, Florencia Bustamante, Agustín Cima y Oscar Farah facturan sus honorarios; el sueldo y la factura se pagaban por separado y podían duplicarse. Todo se vincula por **CUIT, 11 dígitos sin guiones** (decisión de Tomás: el CUIT es la clave en todo el panel).

- **Ficha del empleado:** campo `cf_empleados.cuit` (se guarda normalizado; valida 11 dígitos).
- **Pagar un sueldo** (Sueldos → Pagar): si el empleado tiene CUIT, el modal lista sus facturas pendientes (revisadas/pendientes, de la misma sociedad), propone la del período y avisa si el monto difiere del mensual. Elegir una factura → se paga **esa factura** por `registrarPagoFactura` (un solo movimiento de banco/caja y un solo asiento: no se genera el asiento de sueldo para no duplicar) y el mes queda marcado pagado y vinculado (`cf_pagos_empleados.comprobante_id`). Sin factura → pago directo de sueldo, como antes.
- **Con retenciones (Oscar):** botón "📄 Necesita orden de pago" vincula la factura al mes y abre el generador de OP; si la factura ya tiene una OP pendiente, al confirmar se abre 💸 Pagar OP. El mes se marca pagado cuando se paga la orden.
- **Al revés:** pagar la factura desde Comprobantes / Pagar OP marca el mes de sueldo del empleado con ese CUIT (`_sueldoSincronizarPago`; período = mes de la fecha de la factura, no pisa un mes ya pagado).
- Desmarcar un mes vinculado a factura solo quita la marca de Sueldos (avisa; el pago de la factura no se revierte).
- Probado con 18 controles sobre una base simulada.

**SQL pendiente (correr en Supabase SQL editor antes de usar):**
```sql
ALTER TABLE cf_empleados ADD COLUMN IF NOT EXISTS cuit text;
ALTER TABLE cf_pagos_empleados ADD COLUMN IF NOT EXISTS comprobante_id uuid REFERENCES comprobantes_compra(id) ON DELETE SET NULL;
```
**Pendiente:** cargar el CUIT de los 4 desde ✎ en Sueldos.

### 🧾 Catálogo de productos de Finnegans (2 Oct 2026)

**Motivación:** los productos del formulario de facturas estaban fijos en el HTML (18 opciones) y se desactualizaban respecto de Finnegans (el catálogo real tiene 49). **El Excel de importación usa el CÓDIGO del producto** (columna PRODUCTO), no el nombre; los códigos y nombres a veces difieren (ej. nombre "Asesoramiento de logistica y eventos" → código `LOGISTICA`; nombre "Asesoramiento técnico y transferencia de Know How…" → código `ASESORAMIENTO`) y hay un typo real en un código de Finnegans (`Varios materiales construccióin 21%`) que hay que respetar tal cual.

- Tabla `productos_finnegans` (`codigo` único, `nombre`, `stockeable`, `uso` compra/venta/interno, `iva` 21/10.5/27/exento/nograv/null, `activo`). `sql_productos_finnegans.sql` la crea y carga los 49 del export del 2/10/2026 (**correrlo en Supabase**).
- Las opciones fijas del formulario **se mantienen** (todas existen en el catálogo, verificado por código); el catálogo suma debajo un grupo **"Otros productos de Finnegans"** en cada select según su IVA (los de IVA sin definir aparecen en 21%, 10,5% y exento). Los de `uso` venta/interno (Cursos, Suscripción, Saldos iniciales, percepciones, TESTDELETE…) no aparecen en compras. Sin la tabla, todo sigue como antes.
- Botón **🔄 Productos Finnegans** (Comprobantes, solo admin): se sube el export de Finnegans (PDF o Excel con Nombre/Código/Stockeable), muestra qué es nuevo / cambió / ya no está (con opción de desactivar) y aplica. El lector de PDF funciona aunque el PDF venga rotado; probado con el export real (49/49). Los productos nuevos se clasifican por el nombre (IVA, compra/venta); se corrige a mano en la tabla si hace falta.
- **A confirmar con Tomás:** (1) para las facturas C de honorarios (Daniela, Florencia, Agustín, Oscar), ¿el producto correcto es `honorarios profesionales` y va en neto exento? Hoy `sugerirProductosFinn` mapea "honorarios" a `ASESORAMIENTO`; (2) el IVA de los productos genéricos sin tasa en el nombre (seguros, peajes, reparación, etc.).

---

## 📌 Avance del 26 al 29 Oct 2026 — cierre de septiembre (corte contable 30/09)

**Estado general:** el cierre piloto de septiembre va bien encaminado. Se asentaron ajustes de apertura, préstamos, inversiones, impuestos y VEP; queda la conciliación del banco (pagos a proveedores, transferencias a socios) y definir con María los ajustes de apertura. Todo lo asentado con script tiene backup en `backups/` (ids para deshacer: marcar `anulado=true`).

### Panel (publicado, sw.js v125 → v131)
- **Devengados por renglón** (v124–125): gasto por rubro de producto, IVA por alícuota (créditos 1.1.03.011/.012/.013, débitos 2.1.03.012/.013/.014), percepciones a su cuenta; herramienta «🔁 Regenerar devengados» (compras y ventas) con vista previa.
- **Planes de pago de ARCA/Rentas** (v127–129): las cuotas descuentan del pasivo del plan (2.1.03.010 ARCA / 2.1.03.011 Rentas) y no de Préstamos a pagar; al cargar un plan (o con el botón «📋 Obligaciones») se indica qué impuestos cancela y se asienta devengado + cancelación contra el plan; **lector sin IA** del PDF «Mis Facilidades» de ARCA y «Obligaciones incluidas» F951A de Rentas (probado con los PDF reales). Tipo de impuesto **TISH** con cuentas 2.1.03.015 / 5.4.01.005. Las cuotas anteriores al inicio del ejercicio ya no se asientan en «Generar históricos».
- **Productos** (v130): página nueva en Contabilidad para ver y editar el catálogo (uso, IVA, cuenta de gasto, stock, activo). Pendiente: asignar cuenta a `TESTDELETE`, `iibb salta`, percepciones y `prestamos`, y a las 10 facturas sin producto.
- **VEP en Cash Flow** (v131): sección «Impuestos (VEP)» en Pendientes de pago y en la proyección de caja (los vencidos aparecen como pago inmediato); botón 📅 para editar el vencimiento de un VEP.

### Ajustes de apertura y préstamos (asientos con fecha 01/07, tipo ajuste)
- **POINTERS:** préstamos Macro 1301273246 ($32.800.000) y 1301272230 ($1.250.000) no estaban en el balance al 30/06: asiento de ingreso (neto $32.953.360 + gastos $1.096.640 contra Préstamos a pagar $34.050.000), extracción a caja y $22.500.000 a Avantia. Cargado además el préstamo de $7M (cuotas 7–9) que cierra la apertura de préstamos (9.459.503,71 = préstamo viejo 6.901.961,69 + 2.557.542,02).
- **SUDES:** préstamos Macro 1301273258 ($14.800.000, neto $14.312.060 el 29/06) y $1.250.000 (neto $1.236.200 el 26/06) igual criterio (bruto $16.050.000); préstamo **CFI Línea Mujeres** $41.000.000 (08/07, neto $40.503.900, comisión $496.100 descontada en el origen = factura 00003-00000203, ya no figura pagada en efectivo).
- **Criterio de la contadora:** ingreso del préstamo al banco + «extracción» a caja para que el banco siga coincidiendo con el extracto; deja un **excedente de caja** (≈ $10,4M POINTERS y ≈ $15,5M SUDES) que hay que reclasificar contra la cuenta donde se registró el gasto en junio → **a definir con María**.
- Se anularon todos los asientos anteriores al 01/07/2026 (169, ejercicio cerrado; backup en `backups/asientos_pre_apertura_anulados_20261027.json`) y las cuotas #1–#16 del préstamo viejo de POINTERS.

### Inversiones
- Asentados jul–sep desde el banco (suscripciones y rescates de Avantia/Macro/Criteria, un asiento por movimiento, origen `inversion_banco`); **pendiente**: valuación al 30/09 de cada fondo (rendimiento) y la letra **S14G6 de Criteria** (≈ $5,34M, vence 14/08, no está en la apertura de SUDES) → **María**.
- Cheques de FENIX en el fondo: 3 de $20M por sociedad, ya asentados; corregir fechas (02/07, 22/07, 24/08). En el panel hay un aporte duplicado de $10M (traspaso interno MM→AXIS del 25/08).

### Impuestos
- **IVA:** pago de IVA 05/2026 asentado el 13/07 (SUDES $1.926.295,61 por DDJJ; POINTERS $1.464.920,72, VEP 1642018912). **IVA 06/2026 SIN PAGAR** en las dos sociedades (SUDES $1.338.369,98 / POINTERS $2.735.016,09, con intereses resarcitorios que siguen corriendo; Cuenta Corriente ARCA 29/10). IVA 09/2026 SUDES $3.060.711,20 cargado como VEP pendiente con vencimiento 24/12/2026 (régimen de 90 días, confirmado por María).
- **Ganancias 2026:** la deuda de la apertura (provisión bruta) coincide con la DDJJ de ARCA una vez compensados los créditos (retenciones, anticipos, ley 25.413): SUDES $6.398.725,09 (vence 18/11), POINTERS $2.172.542,18 (vence 16/11). **Falta el asiento que compensa los créditos contra la deuda** (necesita fecha de presentación de la DDJJ). Anticipos 2027 (cuotas 2–9) aún no exigibles.
- Se corrigieron los VEP de Ganancias y SICORE que contaban el gasto dos veces (la deuda ya estaba en la apertura) y las fechas de pago de 10 VEP conciliados con el banco. Intereses resarcitorios de períodos anteriores ya pagados (POINTERS $578.736,32 / SUDES $388.414,69) → **María**.
- **Retención de Oscar Farah:** OP-202610-0254 pasó a 30/09 (ya presentada en SICORE 2ª quincena de septiembre); OP-202610-3811 (29/10) retiene $59.310.

### OSDE
Pago del 13/08 ($1.358.192,50) = factura 0080-00364280 ($1.326.135,00) + ND A 0071-00374037 del 07/07 ($32.057,50, cargada en julio). ND A 0071-00379008 del 14/08 ($2.686,53) cargada en agosto y pendiente de pago.

### Conciliación bancaria (Excel `banco_*_actualizado_29oct.xlsx` en la raíz)
- Conciliados hoy: movimientos de fondos, cuotas de préstamos, 10 VEP, sueldos (Mario/Valentina/Tomás/Amparo), cobros de FENIX ($300.000 y 2 cheques de $20M), OSDE, Agustín Cima (sueldo asentado contra caja → corregido a banco).
- **Pendiente (último paso):** transferencias propias de SUDES (≈ $49M, «TRF MO CCDO DIST T»: retiros de socios / anticipos / caja — Tomás consulta con cada socio; CUIT 20182296342 = Mario, 27405158693 = Valentina, 20420180552 = Tomás, 27234701628 = Amparo), pagos a proveedores sin vincular, tarjeta Visa, seguros, y 4 débitos de impuestos sin VEP (SUDES 139.171,47 / 25.167,90 / 222.060,76; POINTERS 182.390,56). Los de 13/07 (139.171,47 y 182.390,56) podrían ser cargas sociales de junio (**la apertura no trae deuda de cargas sociales; verificar**).

### Hallazgos para María (agregar a la lista de la reunión)
1. **Proveedores (2.1.01.001) = 0 en la apertura de ambas sociedades:** los comprobantes ≤30/06 están «cerrados» y los pagos de julio de facturas de junio o anteriores no tienen contra qué cancelarse (ej. pago de mayo de OSDE del 06/07). Hace falta el listado de deuda con proveedores al 30/06.
2. «Sueldos y honorarios a pagar» (2.1.04.001) figura con **el mismo importe ($7.325.268,82) en SUDES y POINTERS**: verificar si es un duplicado.
3. Excedente de caja por los ajustes de préstamos; retenciones de SICORE de junio ausentes en la apertura de SUDES (2.1.03.002 queda con saldo acreedor de $41.950,66); IVA de las cuotas de préstamos (12% sobre intereses) que hoy no se asienta como crédito fiscal.

## 📌 Cierre de jornada — viernes 30 Oct 2026 (retomar la semana del 2 Nov): qué falta

**Hecho el 30/10:** resúmenes de la **Visa Business del Macro** (PDF en imagen, sin texto; el OCR gratuito falla) asentados a mano: SUDES 23/07 y 20/08 y POINTERS 06/08 — facturas pagadas con tarjeta (Q Seguridad, Telecom ×2, OSDE agosto + ND 14/08 el 25/08, IPS/Ataco de POINTERS), cargos del resumen, consumos sin comprobante en la cuenta nueva **1.1.05.003 «Consumos con tarjeta sin comprobante (a regularizar)»** y pago desde el banco conciliado (backup `backups/resumenes_tarjeta_20261030.json`). Visa SUDES queda con $1.564.529,56 de deuda (apertura 172.513,03 + Signal 38.000 + OSDE 1.354.016,53 pendiente del resumen 24/09); Visa POINTERS en 0. **Diseño acordado del lector de resúmenes:** subir el PDF → pantalla de control con tabla editable (consumos, cargos, saldo anterior, pagos, saldo actual) + control aritmético contra el saldo impreso → asentar; lectura con IA como botón manual cuando haya más volumen (por ahora se transcriben a mano).

**A. Tomás**
1. **Transferencias propias de SUDES** (11 filas, ≈ $49M «TRF MO CCDO DIST T»: 13/07 3,5M+3M+3M, 22/07 8M, 24/07 15,05M, 13/08 4,8M+3,81M+0,5M+0,67M, 04/09 3M, 23/09 0,1M; más el depósito de $6M del 23/07 y una de $1,35M en POINTERS el 13/08): preguntar a cada socio si fue retiro, anticipo de socio o caja (CUIT 20182296342 Mario, 27405158693 Valentina, 20420180552 Tomás, 27234701628 Amparo).
2. **Completar el Excel** `banco_*_actualizado_29oct.xlsx` (columna G): pagos a proveedores sin vincular, seguros, y los 4 débitos de impuestos sin VEP (SUDES 139.171,47 / 25.167,90 [Rentas, no es cuota de plan]; POINTERS 182.390,56; SUDES 222.060,76 del 16/09 es la cuota mensual de V690923 pero las fechas de pago de esas cuotas están corridas).
3. **IVA 06/2026 SIN PAGAR** (SUDES $1.338.369,98, POINTERS $2.735.016,09, con intereses resarcitorios corriendo): generar VEP con intereses y pagar, o regularizar. IVA 09/2026 SUDES: cargar el N° de VEP (vence 24/12). Ganancias 2026: SUDES $6.398.725,09 vence 18/11, POINTERS $2.172.542,18 vence 16/11.
4. **Certificado MiPyME de SUDES vence el 31/10/2026** — renovar y subir en Cash Flow → Resúmenes.
5. Resúmenes de tarjeta: pasar **SUDES 24/09 y 22/10** y **POINTERS 08/07 y 08/10** (ya están en `D:SOCIEDADES TOMI`), y aclarar: Signal Seguridad $38.000 (figura pagada con Visa el 16/07 y no aparece en ningún resumen), Telecom $278.584,22 (resumen muestra 178.584,02 + 10.000: faltan ≈ $100.000), qué son **Edesa** (≈ $270.000/mes, sin facturas cargadas) y **Mercado Pago ARSA** ($705.663,18 en POINTERS). Anthropic USD se paga de la cuenta en dólares (no asentado).
6. Pasar a **Cierre de mes** de julio, agosto y septiembre cuando el banco esté conciliado; cargar a mano Recibos C de Hellberg; categoría de IIBB de los proveedores; asignar **cuenta de gasto** a los 5 productos sin cuenta y a las 10 facturas sin producto (pantalla Productos).

**B. Con María (agenda de la reunión)**
1. **Proveedores (2.1.01.001) = 0 en la apertura** de las dos sociedades → necesitamos el listado de deuda con proveedores al 30/06 (ej. pago de mayo de OSDE del 06/07; consumos de junio de la Visa).
2. **Excedente de caja** por los ajustes de préstamos (≈ $10,4M POINTERS, ≈ $15,5M SUDES) y la **cuenta 1.1.05.003** (≈ $2,4M de consumos de junio pagados con la Visa).
3. **Asiento que compensa los créditos de Ganancias contra la deuda** (retenciones, anticipos, ley 25.413) — falta la fecha de presentación de la DDJJ.
4. **Inversiones:** valuación al 30/09 de cada fondo y la **letra S14G6 de Criteria** (≈ $5,34M, no está en la apertura de SUDES).
5. «Sueldos y honorarios a pagar» (2.1.04.001) con el mismo importe ($7.325.268,82) en SUDES y POINTERS; **deuda de cargas sociales ausente en la apertura** (¿los débitos AFIP del 13/07 de 139.171,47 y 182.390,56 son el F931 de junio?); retenciones de SICORE de junio ausentes en SUDES (2.1.03.002 con saldo acreedor $41.950,66); **intereses resarcitorios** de períodos ya pagados (POINTERS $578.736,32 / SUDES $388.414,69); IVA de las cuotas de préstamos (12% sobre intereses) que no se asienta como crédito fiscal; percepción RG 5617 de la Visa (hoy a Anticipos de Ganancias); apertura de la Visa SUDES; IVA de los cursos (21% o exento); importar los TXT de Libro IVA y SICORE de septiembre.

**C. Claude (desarrollo / asientos)**
1. Asentar los resúmenes de tarjeta restantes y **construir el lector con pantalla de control** (ver diseño arriba).
2. Reacomodar las fechas de pago de las cuotas del plan V690923 y conciliar el débito del 16/09; ND y facturas de OSDE de septiembre.
3. Con las respuestas de Tomás: asentar las transferencias (retiro de socio: Debe cuenta particular 2.2.01.00x; caja; anticipo), pagos y seguros.
4. Control de **Cierre de mes** de septiembre (verificar todo en verde), valuación de inversiones y los asientos que defina María.
5. Después: facturación real (IVA de los cursos, corte de Finnegans, enganche de la plataforma a SUDES), Libro IVA Ventas, rol `contable`, cuenta en dólares, cambio de dominio.

---

## Fix (22 Nov 2026) — agente-mensajes: NPS secuestrando conversaciones nuevas + repo desincronizado

### Repo local vs. deploy real
- ⚠️ El archivo `supabase/functions/agente-mensajes/index.ts` en la rama de mobile (`claude/mobile-presentation-improvements-rrqj1i`) estaba muy desactualizado respecto al código realmente deployado en Supabase (le faltaban `chequearLimiteIA`, `sendEmailEscalacion`, todo el flujo NPS por WhatsApp, los helpers de respuesta directa de cursos, etc. — todo esto ya corría en producción pero nunca se había copiado de vuelta al repo). Mismo patrón que ya pasó antes con esta función: se edita directo en el dashboard de Supabase y el cambio no vuelve al git.
- ✅ Se sincronizó con el código live (pegado por Tomás) y luego se mergeó `main` sobre esa rama (22 Nov 2026) para traer todo lo de Bienes de uso / Libro Diario / TISH / etc. que faltaba.

### Bug: NPS secuestraba mensajes nuevos sin relación con la encuesta
- Síntoma reportado: un mensaje de WhatsApp nuevo ("queria saber sobre cursos disponibles") fue respondido con un pedido de nota NPS en vez de información de cursos.
- Causa: la consulta de `nps_envios` pendientes (`estado in enviado/pidiendo_nota/esperando_comentario`) no tenía ningún límite de tiempo — una encuesta de prueba vieja sin responder seguía "activa" para siempre e interceptaba cualquier mensaje futuro de ese mismo teléfono antes de llegar a Claude. **Esto seguía roto en `main`/producción** (main no tenía este fix) hasta este merge.
- ✅ Fix: se agregó corte de 2 días (`gte("created_at", ...)`) a esa consulta. Pasado ese plazo, el teléfono deja de quedar atrapado en el flujo NPS y el bot vuelve a responder consultas normales.

### Nota técnica — mail de escalación del admin
- `sendEmailEscalacion` tenía hardcodeado el mail personal de Tomás como fallback (solo si nadie más tenía el toggle activado) — así seguía en `main` también. Por pedido explícito de Tomás, ahora **siempre** recibe el aviso, prenda o no el toggle otra gente — vía secret `ADMIN_EMAIL_ESCALACION` (no hardcodeado en el código, para no repetir el bloqueo del filtro de seguridad por tener su dirección en el archivo).
- Lista final de destinatarios = `ADMIN_EMAIL_ESCALACION` (si está cargado) + todos los usuarios con `notificaciones_config.escal_bot_email = true`, sin duplicados.
- **Acción pendiente:** cargar el secret `ADMIN_EMAIL_ESCALACION` en Supabase (Edge Functions → Secrets) con el mail de Tomás.

**Deploy pendiente:** redeployar `agente-mensajes` con el código final post-merge (Supabase Dashboard → Edge Functions → agente-mensajes → Code), después de cargar el secret `ADMIN_EMAIL_ESCALACION`.

---

## Fix (22 Nov 2026) — Auditoría de layout: botones ocultos en topbar/Cash Flow y mobile

Pedido de Tomás: revisar a fondo el código por "cosas que no se ven" y "botones que se escapan" en el topbar y en Cash Flow, y lo mismo en mobile. 3 auditorías en paralelo (topbar, Cash Flow, mobile general) + corrección de los 9 hallazgos:

1. ✅ **Topbar en anchos intermedios** — en ventanas no maximizadas (notebook con sidebar, ~900-1150px) los botones de la derecha (Actualizar, Nueva tarea, selector de persona) quedaban recortados por `body{overflow-x:hidden}` sin scroll posible; solo había `display:none` para mobile puro. Fix: nuevo breakpoint `@media(max-width:1150px) and (min-width:769px)` que oculta el selector de persona (`#usel`) y los textos "Actualizar"/"Nueva tarea" (quedan solo los íconos) — se descartó wrappear (rompía el `margin-top` fijo del layout) o hacer scroll horizontal (clipeaba el dropdown de usuario, que es `position:absolute` y queda fuera de la caja).
2. ✅ **`.cd-tabs` (sub-tabs de Cash Flow)** — ya estaba resuelto en `main` antes de este merge (overflow-x:auto aplicado también en desktop, no solo mobile). Sin acción.
3. ✅ **`#btn-token-alert`** — agregado a la lista de botones que se ocultan en mobile (ya existe el aviso redundante en el Dashboard).
4. ✅ **`.form-grid{grid-template-columns:1fr}` sin `!important`** — agregado. Arregla de una sola vez las 13 instancias de `class="form-grid"` + `style` inline en el archivo, incluido el modal de Orden de Pago (3 grids) en Cash Flow.
5. ✅ **Formulario de Caja** — el grid inline (`#caja-form-grid` ahora) colapsa a 1 columna en mobile.
6. ✅ **Proyector fullscreen de escenarios clínicos** — IDs nuevos (`#esc-top-grid`, `#esc-vitals-grid`, `#esc-body-grid`, `.esc-sv-val`) + reglas mobile: grids a 1 columna, vitales a 2 columnas, fuente de valores reducida.
7. ✅ **Debriefing** — formulario de cabecera (`.dbrief-form-grid`) colapsa a 1 columna en mobile; fila de lista (`.dbrief-row`/`.dbrief-row-actions`) ahora permite wrap.
8. ✅ **Competency Tracker** — fila de ítem (`.eval-item-row`): el label ya no se puede aplastar a 0px (`min-width:120px`) y el grupo de pill-buttons de la escala wrapea a una segunda línea en vez de desbordar (soluciona instrumentos con escalas largas tipo 1-10).
9. ✅ **Libro Diario** — tabla de detalle de asiento envuelta en `overflow-x:auto` (mismo patrón que VEPs), con `min-width:420px` para que no se aplaste.

Verificado: los 6 bloques `<script>` del archivo parsean sin errores de sintaxis (`new Function(...)` sobre cada uno).

---

## Notas técnicas críticas

1. **Token Facebook (permanente via System User):** `META_FB_PAGE_TOKEN` ya no vence. Se generó mediante Usuario del Sistema en Meta Business Suite:
   - **Meta Business Suite** → Configuración → Usuarios → Usuarios del sistema → "Panel Metanoia" (Admin)
   - Asignar activos: página Metanoiasme.ok con todos los permisos
   - Asignar app: **Configuración → Apps → Panel control → Asignar personas** (seleccionar "Panel Metanoia")
   - Generar token con expiración **"Nunca"** y permisos: `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `instagram_basic`, `instagram_manage_insights`, etc.
   - Con ese System User token, llamar a `GET https://graph.facebook.com/v21.0/me/accounts?access_token=TOKEN` → copiar el `access_token` de la página Metanoiasme.ok del JSON de respuesta (es el token permanente de la page)
   - Pegar ese page token como `META_FB_PAGE_TOKEN` en Supabase → Edge Functions → Secrets
   - **NOTA:** Si se pierde el token o se regenera, repetir el paso "Generar token" desde el mismo System User (no hay que crear uno nuevo).

2. **Token Instagram:** `META_ACCESS_TOKEN` generado desde developers.facebook.com → Casos de uso → API de Instagram → Generar token.

3. **CSS roles:** El sistema de permisos usa `body.rol-X` classes + CSS `!important`. NO usar JS `element.style.display` para controlar visibilidad de nav items de roles — el CSS lo overridea correctamente.

3b. **`onclick="..."` con strings dinámicos:** NUNCA usar `JSON.stringify(texto)` directo dentro de un atributo `onclick` doble-comillado — `JSON.stringify` siempre envuelve el string en comillas dobles literales, que cortan el atributo ahí mismo y dejan el handler con JS incompleto (`SyntaxError: Unexpected end of input`, sin ningún error visible en el panel — pasa con cualquier valor, no es un caso raro). El escape correcto es comillas simples + backslash literal para apóstrofes: `'${esc(texto).replace(/'/g,"\\'")}'`. La entidad HTML `&#39;` (usada en varios botones ya existentes: `abrirChatColaborativo`, `cargarChatCurso` desde el listado, invitaciones de chat, conversaciones internas) **no sirve** para esto — decodifica de vuelta a comilla simple real antes de que el navegador compile el handler, así que no protege el string JS interno si el nombre/usuario tiene un apóstrofe.

4. **index.html monolítico:** Todo el código está en un solo archivo. Buscar secciones con `<!-- ══ NOMBRE ══ -->` comentarios. Las funciones JS están al final del archivo.

5. **GitHub Actions:** No hay CI/CD automático — deploy manual via `git push`.

6. **LinkedIn apps:** Hay DOS apps en LinkedIn Developers:
   - "Panel Metanoia" (Client ID: 777fx285cpfz1s) — Share on LinkedIn, para posting futuro
   - "Metanoia CMS" (Client ID: 77fn5v3ziq376h) — Community Management API (pendiente aprobación)

7. **Darwin AI:** Integración futura con api.getdarwin.ai — contacto: Octavio Marquez. Objetivo: hub de comunicaciones (ver y responder consultas desde el panel).

8. **gstack:** Instalado en `~/.claude/skills/gstack/`. Comandos disponibles: `/gstack-review`, `/gstack-qa`, `/gstack-investigate`, `/gstack-health`.

---

## Patrones de seguridad (obligatorios para nuevos agentes y módulos)

### Edge Function — JWT validation (toda función llamada desde el panel)
```typescript
const cors = {
  "Access-Control-Allow-Origin": "https://tomaslarran.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  // Validar JWT del usuario
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: cors });
  const supabaseAuth = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
  const { data: { user } } = await supabaseAuth.auth.getUser();
  if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: cors });

  // Resto de la función con service role para queries...
  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
```

### Frontend — llamar Edge Function (usar authToken, no KEY)
```javascript
const res = await fetch(`${SB}/functions/v1/nombre-funcion`, {
  method: "POST",
  headers: { "Content-Type": "application/json", "Authorization": `Bearer ${authToken||KEY}` },
  body: JSON.stringify({ ... })
});
```

### Edge Function — webhook Meta (verificación X-Hub-Signature-256)
```typescript
const rawBody = await req.text();
const appSecret = Deno.env.get("META_APP_SECRET");
if (appSecret) {
  const signature = req.headers.get("X-Hub-Signature-256") || "";
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(appSecret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(rawBody));
  const expected = "sha256=" + Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("");
  if (signature !== expected) return new Response("Forbidden", { status: 403 });
}
const body = JSON.parse(rawBody);
```

### Frontend — insertar datos en innerHTML (siempre escapar)
```javascript
// MAL — vulnerable a XSS:
el.innerHTML = `<div>${dato}</div>`;

// BIEN — usar esc() siempre con datos de BD o input de usuario:
el.innerHTML = `<div>${esc(dato)}</div>`;
```

### RLS — nueva tabla (siempre habilitar al crearla)
```sql
ALTER TABLE nueva_tabla ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Solo autenticados" ON nueva_tabla FOR ALL TO authenticated USING (true) WITH CHECK (true);
```

**Confirmado por Tomás (2 Oct 2026, pantallas de Finnegans):** `honorarios profesionales` = IVA 0% (cuenta de compras "Honorarios profesionales") → va en **neto exento** para las facturas **C** de Daniela, Florencia y Agustín; `Asesoramiento profesional` = IVA 21% (mismo rubro contable) → factura **A** de Oscar (abogado). `sugerirProductosFinn` ahora lo propone solo: si el CUIT es de un empleado activo o el concepto dice "honorarios", factura C → exento/`honorarios profesionales`, factura A → 21%/`Asesoramiento profesional` (se re-sugiere al cambiar el tipo de factura). Pendiente: IVA de los productos genéricos (lista enviada a Tomás para que informe la tasa de cada uno).

**IVA del catálogo definido por Tomás (2 Oct 2026):** 21% → Asesoramiento financiero, ELEMENTOS DE SIMULACIÓN, Logistica y fletes, Prestación de servicio de catering…, Reparación automotor, SEGUROS, Servicio de aislación, Servicio de consultoria…, mantenimiento de cuenta, peajes. Exento (IVA 0) → Varios representacion/marketing, prestamos. Con esto ningún producto de compras queda sin IVA y cada uno aparece solo en el select que le corresponde.

### 🧮 Retención de Ganancias según la tabla oficial de ARCA — RG 830 (2 Oct 2026)

**Motivación:** Tomás mostró cómo Finnegans retiene a Oscar Farah (OP-33: neto $600.000 → retención $59.310) y pidió actualizar las tasas con el simulador de ARCA (https://servicioscf.afip.gob.ar/calc-rg830/). **El panel calculaba mal:** aplicaba `base × % fijo` (honorarios 6% = $36.000 contra $59.310 correctos), sin monto no sujeto, sin escala, sin mínimo y sin acumular los pagos del mes. Además los códigos viejos (029, 031, 079, 011, 028, 093) no son los del régimen. **Ninguna OP emitida hasta hoy llevó retención** (todas con código vacío y 0%), así que el cambio no toca historial.

- **Tablas nuevas** `rg830_conceptos` (24 regímenes: código, concepto, % inscripto, % no inscripto humana/jurídica, monto no sujeto, mínimo) y `rg830_escala` (8 tramos mensuales), cargadas desde el simulador con `sql_rg830_ganancias.sql` (**correrlo en Supabase**). Sin las tablas, la OP sigue con el catálogo viejo.
- **Reglas, verificadas contra el simulador en 7 casos + 27 puntos de la escala:** base = pagos del mes + este pago · los **inscriptos descuentan el monto no sujeto, los no inscriptos NO** · % fijo o, si el % es 0 ("s/escala": profesiones liberales, comisionistas, corredores, derechos de autor, albaceas/directores), **escala mensual 5/9/12/15/19/23/27/31%** (tramos de $71.000, $71.000, $71.000, $71.000, $142.000, $142.000, $284.000 y el resto) · a retener = total − retenido antes en el mes · si es menor al **mínimo ($240; $1.020 inmuebles urbanos)** no se retiene.
- **Orden de pago:** el select ahora lista los regímenes oficiales (p. ej. `119 — Profesiones liberales, oficios`, `94 — Locaciones de obra y/o servicios`); se agregaron **Situación en Ganancias** (inscripto / no inscripto) y **Tipo de persona** (por defecto según el CUIT: 20/23/24/27 humana, 30/33/34 jurídica); el % pasa a ser el efectivo y se muestra el detalle del cálculo (base, no sujeto, imponible, escala, retenido antes). Los pagos del mes se suman solos buscando OP del mismo CUIT, sociedad, régimen y mes.
- **Actualizar los valores** (el monto no sujeto, la escala y los mínimos se actualizan por inflación, hoy semestralmente): abrir el simulador, correr en la consola `listaconceptos` (los 75 conceptos con su `MONTO_NO_SUJETO`, `PORCENT_A_RETENER`, `MONTO_MINIMO`) y consultar `default.aspx/CalcularRetencion` con id_alicuota 73 para reconstruir la escala; regenerar `sql_rg830_ganancias.sql`. Valores vigentes al 2/10/2026: no sujeto profesiones liberales $160.000, locaciones $67.170, bienes $224.000, alquileres $11.200.
- **Pendiente:** que Tomás defina qué proveedores se retienen y con qué régimen (nadie se retuvo hasta ahora) — ej. Oscar Farah (factura A) → `119`. Retención de IIBB (Salta) y SUSS no se tocaron.

### 📒 Proveedores por CUIT, estado de cuenta del ejercicio y circularización (2 Oct 2026)

**Motivación:** de 343 facturas, 271 no estaban vinculadas a ningún proveedor del maestro (solo había 15 proveedores). Decisión de Tomás: **todo se maneja por CUIT**, y **lo cerrado (ejercicio anterior al 30/06) no se toca**.

- **Datos corregidos (script, con respaldo en `backups/`):** se crearon **42 proveedores** nuevos (los CUIT con facturas abiertas que no estaban en el maestro; quedan `revisado=false` para revisar IIBB y email; condición de IVA inferida del tipo de factura: A → responsable inscripto, C → monotributo) y se vincularon **118 facturas** no cerradas por `proveedor_maestro_id`. Las 174 cerradas quedaron como estaban. **Sin vincular (4):** 3 con CUIT de dígito verificador inválido (`Productos Quimicos Salta SRL`, y 2 de `JACARANDA SA` cuyo CUIT correcto es 33-61122668-9) y 1 sin CUIT (`Blas Rovaletti`) → corregir el CUIT en la factura (afecta el Excel a Finnegans). Se anularon 2 órdenes de pago "pendientes" viejas (restos del modelo anterior; respaldo en `backups/ops_borrador_anuladas_20261002.json`).
- **Disparador en la base** (`sql_proveedores_circularizacion.sql`): toda factura nueva se vincula sola al proveedor por CUIT y, si no existe, lo crea "sin revisar" (valida el dígito verificador; cubre formulario, ARCA, WhatsApp e IA).
- **📒 Estado de cuenta** (Comprobantes, solo admin): por sociedad y ejercicio (01/07–30/06), por proveedor: facturado, notas de crédito, pagado (con retenciones), saldo; detalle de comprobantes al tocar la fila; **control contra los libros** (cuenta 2.1.01.001); exporta a Excel. Saldo = (facturado − pagado) − (NC − NC cobradas); un pago cancela la factura completa (transferido + retención). **Verificado con datos reales:** SUDES cuadra con los libros al centavo.
- **✉️ Circularización v2:** usa el mismo cálculo (resta NC, excluye las sociedades propias, p. ej. SUDES SAS en POINTERS), por sociedad y ejercicio; el correo trae el resumen del ejercicio y la tabla de comprobantes que componen el saldo; se puede escribir el email faltante ahí mismo (se guarda en Proveedores); queda registrada en `circularizaciones` y se carga la respuesta (conforme / con diferencia + saldo del proveedor) tocando la etiqueta ✉️ del estado de cuenta. **Redeployar `enviar-circularizacion`** (supabase/functions/enviar-circularizacion/index.ts).
- 🐛 **Bug contable corregido:** las **notas de crédito nunca generaban asiento de devengado** (el código las excluía). En POINTERS la NC-A 0002-00000001 de SUDES SAS ($37.625.055,66, anula la factura 0002-00000081 "Préstamo de echeq") dejaba los libros con un gasto y una deuda de más: la diferencia del control era exactamente ese monto. Nuevo `_lineasDevengado(c)` (la NC es el asiento invertido: Debe Proveedores / Haber Gasto e IVA) para revisar y para 🔄 Generar históricos. **Pendiente: correr 🔄 Generar históricos** para generar el asiento de esa NC; después el control de POINTERS debe dar 0.
- Datos del ejercicio 2026/27 al 2/10/2026: SUDES 29 proveedores con $22,0M de saldo; POINTERS 25 proveedores con $63,3M (incluye $20,5M con SUDES SAS, empresa vinculada, y $20,9M con CIGI Motos).

### ✉️ Pago de orden de pago: comprobante, mail al proveedor y certificado de retención (2 Oct 2026)

**Motivación:** Tomás probó la OP de Oscar Farah (retención $59.310 correcta) y pidió automatizar el mail: al pagar la orden, que pida el comprobante de pago (PDF o foto) y mande al proveedor el comprobante + la OP + el certificado de retención.

- **💸 Pagar OP** pide el **comprobante de pago** (PDF hasta 4 MB o foto, que se reduce a 1600 px/JPEG) — obligatorio salvo la casilla "Pagar sin comprobante (efectivo u otro caso)" — y el **email del proveedor** (precargado del maestro; si se escribe uno nuevo se guarda en Proveedores; casilla para no enviar). Se valida todo antes de registrar el pago.
- **Certificado de retención** (`generarPDFCertificadoRetencion`): constancia con agente de retención, sujeto retenido, régimen, comprobante, base, alícuota efectiva e importe retenido; se genera solo si hubo retención.
- **Mail** (edge function `enviar-pago-proveedor`, **redeployar**): adjunta comprobante de pago, orden de pago y certificado; además guarda el comprobante en el bucket privado `comprobantes-pago` (con service role: evita el bug de RLS de Storage del navegador) y su ruta en `ordenes_pago.comprobante_pago_path`. **SQL: `sql_comprobante_pago.sql`.**
- 🐛 **Bug heredado corregido:** el PDF de la OP se adjuntaba mal — `jsPDF` entrega `data:application/pdf;filename=generated.pdf;base64,…` y la función solo quitaba `data:application/pdf;base64,`, así que el adjunto podía llegar corrupto. Ahora se limpia en el cliente y en la función.
- **Sueldos:** la ficha de cada persona con CUIT muestra **💸 Pagar OP** cuando tiene una orden de pago pendiente (antes, al pasar la factura a OP pendiente, "desaparecía" de Sueldos); al pagar la OP el mes de sueldo se marca solo y la pantalla se actualiza. Los CUIT de Daniela, Florencia, Oscar y Agustín estaban vacíos en la base: se cargaron desde el maestro de proveedores (por coincidencia de nombre, confirmado).
- **Préstamo de POINTERS a SUDES por el eCheck de $37.625.055** (rescate de Avantia del 07/07/2026, usado para pagar simuladores Delec): se registró en Cash Flow → Préstamos (SUDES, "POINTERS SAS (empresa vinculada)", saldo $37.625.055, **sin cuotas y fuera de la proyección de caja**). Reemplaza a la factura A 0002-00000081 de SUDES SAS a POINTERS, que se elevó a ARCA sin querer y se anuló con la NC-A 0002-00000001 (se netean). **Pendiente de la contadora:** el asiento intercompany (en POINTERS: Préstamo a SUDES contra Inversiones; en SUDES: contra lo que corresponda a la compra de simuladores — la factura de Delec no figura cargada en SUDES). Las inversiones (Avantia) todavía no tienen asientos (la cuenta 1.1.04.001 no tiene movimientos).

---

## 📌 Cierre de jornada — viernes 2 Oct 2026 (retomar el lunes 5 Oct)

**Hecho hoy (todo en producción salvo lo marcado):** pago único de facturas y OP como instrucción · limpieza de 149 líneas de caja heredadas · sueldos con factura por CUIT · catálogo de productos de Finnegans (49) con importador · retención de Ganancias RG 830 con la tabla oficial de ARCA · 42 proveedores creados y 118 facturas vinculadas por CUIT · estado de cuenta de proveedores por ejercicio + circularización v2 · notas de crédito con asiento de devengado · OP: comprobante de pago + mail al proveedor con OP y certificado de retención · préstamo POINTERS→SUDES ($37.625.055) en Cash Flow.

**A correr / hacer por Tomás (en este orden):**
1. SQL en Supabase: `sql_proveedores_circularizacion.sql` (tabla `circularizaciones` + disparador por CUIT) y `sql_comprobante_pago.sql` (columna + bucket `comprobantes-pago`). Ya corridos: Sueldos (`cf_empleados.cuit`, `cf_pagos_empleados.comprobante_id`) y `sql_productos_finnegans.sql`. **Falta confirmar:** `sql_rg830_ganancias.sql` (si la OP de Oscar dio $59.310, ya está corrido).
2. Redeploy de Edge Functions: `enviar-pago-proveedor` (adjuntos + Storage), `enviar-circularizacion` (detalle del saldo). Siguen pendientes de verificar los deploys viejos (`agente-mensajes`, funciones con conteo de tokens).
3. 🔄 **Generar históricos** (Impuestos → Libro Diario): genera el asiento de la NC-A 0002-00000001 de SUDES SAS ($37,6M) y las cuotas de préstamo / pagos con Visa pendientes. Después el **control contra libros de POINTERS** (📒 Estado de cuenta) debe dar diferencia 0.
4. Probar el circuito con una orden real chica (mail propio como proveedor): llegan comprobante + OP + certificado.
5. Cargar emails de proveedores (los 42 nuevos no tienen) y corregir los 4 CUIT inválidos/vacíos en facturas (Productos Químicos Salta, 2 de JACARANDA → 33-61122668-9, Blas Rovaletti).
6. Importar extractos jul/ago/sep de SUDES y POINTERS; cerrar julio, agosto y septiembre en 🔒 Cierre de mes; renovar certificado MiPyME de SUDES (vence 31/10).
7. Definir con la contadora: a quién se retiene Ganancias y con qué régimen (nadie se retuvo hasta hoy; Oscar → 119) · asiento del préstamo intercompany POINTERS→SUDES (la factura de Delec no está cargada en SUDES; las inversiones de Avantia no tienen asientos) · tratamiento de la NC por el "préstamo de echeq".

**Pendientes de desarrollo (por prioridad):**
- Fase 3 contable: ventas/cobros (`devengado_venta`/`cobro_venta`) — espera el token Sanctum del técnico (`ELEARNING_API_TOKEN`) y el SQL `elearning_*`.
- Cuenta en dólares (cuenta contable USD + importar esa cuenta del extracto).
- Asientos de inversiones (Avantia): hoy no hay ninguno en la cuenta 1.1.04.001.
- Rol `contable` de solo lectura (esperando la reunión con Auren) y numeración estilo Tango.
- Ver el comprobante de pago guardado desde el historial de OP (hoy solo se guarda la ruta en `ordenes_pago.comprobante_pago_path`).
- IIBB de Salta y SUSS en la orden de pago (solo está Ganancias).
- Revisar que "Varios construcción" salga solo en el select de 21% (hoy también aparece en 10,5% por ser opción fija del HTML).

**Backups de datos tocados hoy** (en `backups/`): `caja_auto_comprobantes_20261002.json`, `ops_borrador_anuladas_20261002.json`, `proveedores_creados_20261002.json`.

### 🔧 Mail del pago de OP no salía (5 Oct 2026) — función nunca desplegada

**Síntoma:** al pagar una OP y apretar enviar, el panel avisaba que no se pudo enviar el email al proveedor.
**Causa verificada contra Supabase:** la edge function **`enviar-pago-proveedor` devuelve 404 (no existe en el proyecto)**. Las otras 36 funciones del repo sí están desplegadas. El 1 Oct la Automatización C figuraba como "deployada" en este archivo, pero esa función nunca se creó en el dashboard. Un 404 del gateway no trae CORS, por eso el navegador lo muestra como "Failed to fetch". Además falta correr `sql_comprobante_pago.sql` (la columna `ordenes_pago.comprobante_pago_path` y el bucket `comprobantes-pago` no existen).
**Qué se hizo:** (1) el panel ahora explica el error ("no responde la función de envío… el pago quedó registrado") y (2) botón **✉️ Reenviar** en Comprobantes para facturas pagadas con OP: pide el email y, opcional, el comprobante, y manda OP + certificado + comprobante. La función se probó localmente con un correo simulado (11 controles: adjuntos, nombres seguros, PDF sin prefijo `filename=generated.pdf`, guardado en el bucket, casos sin email/sin sesión).
**Pendiente de Tomás:** crear la función en Supabase → Edge Functions → *Deploy a new function* → nombre exacto `enviar-pago-proveedor` → pegar `supabase/functions/enviar-pago-proveedor/index.ts` (usa los secrets `SMTP_HOST`/`SMTP_USER`/`SMTP_PASS` que ya usa `enviar-diplomas`); correr `sql_comprobante_pago.sql`; cargar el email de los proveedores (Farah no tiene). Después reenviar el mail de la OP de Auren (OP-202610-9220, la que se pagó en la prueba) con ✉️ Reenviar.
**Estado de órdenes al 5 Oct:** OP-202610-9220 (Auren) pagada con retención $64.008,60; OP-202610-0254 (Farah) sigue pendiente de pago (retención $59.310).
**Lección:** verificar los deploys pegándole a la función (`POST /functions/v1/<nombre>` sin sesión: 401 = existe, 404 = no existe) en vez de confiar en lo anotado.


---

## 🌐 Cambio de dominio del panel — HECHO (4 Dic 2026)

**Decisión (3 Dic 2026, audio de Tomás a Agustín):** gestión en **metanoiasme.com** (`panel.metanoiasme.com`), plataforma e-learning en **metanoiasmx.com**. Las dos bases quedan separadas y se integran por API (propuesta enviada a Agustín: doc «Panel y plataforma e-learning: propuesta de integración», https://claude.ai/artifact/EbDW5e9LEddvG6e7y32smg). No se migra la base del panel a la plataforma ni al revés.
- ✅ **Código (3 Dic 2026):** `tools/cambio_dominio_cors.ts` (Deno, idempotente) convirtió **41 funciones**: envuelve el handler (`_conOrigenPanel`) y, si la respuesta trae el origen viejo y el pedido vino de un origen permitido, contesta con ese origen (las de `*` no se tocan). Orígenes por defecto: `https://tomaslarran.github.io,https://panel.metanoiasme.com`, cambiables con el secret **`ORIGENES_PERMITIDOS`** sin redeploy. `invitar-usuario` y `recuperar-password` leen el link del mail del secret **`PANEL_URL`**. Reemplaza al viejo `tools/cambio_dominio_mk_cors.js`, que ya no sirve (saltaba funciones con código después del `serve`).
- ✅ **Hecho el 4 Dic 2026:** (1) las 41 funciones redeployadas y verificadas (OPTIONS con `Origin` nuevo y viejo: las dos responden con su origen); (2) **DNS consolidado en DonWeb**: los nameservers de metanoiasme.com pasaron de Wix (`ns10/ns11.wixdns.net`) a **`ns1/ns2.donweb.com`** (cuenta DonWeb con el mail personal de Tomás, dominio vence 18/12/2027). Zona cargada en DonWeb y comparada registro por registro contra Wix antes del cambio: A `@` 66.97.40.106 (sitio, VPS DonWeb), CNAME `www` → metanoiasme.com, MX 10 aspmx.l.google.com, TXT google-site-verification y SPF de Google, CNAME `_dmarc`/`s1._domainkey`/`s2._domainkey`/`sel1._domainkey`/`sg` → Wix Ascend (email marketing de Wix; sacarlos si se da de baja Wix y poner un DMARC propio), y **CNAME `panel` → tomaslarran.github.io**. En DonWeb el campo Nombre exige el nombre completo (`panel.metanoiasme.com`); (3) **GitHub Pages** con dominio propio `panel.metanoiasme.com` + Enforce HTTPS (certificado Let's Encrypt automático; commit `Create CNAME` de GitHub); la dirección vieja redirige sola; (4) **Supabase Auth**: Site URL `https://panel.metanoiasme.com/`, Redirect URLs viejo + `https://panel.metanoiasme.com/**`; secret `PANEL_URL` cargado. **Pendiente:** avisar al equipo (volver a iniciar sesión, reinstalar la app, el modo claro/oscuro vuelve al predeterminado); más adelante sacar la dirección vieja de `ORIGENES_PERMITIDOS`; evaluar dar de baja el plan Premium del sitio de Wix (no se usa) y arreglar el HTTPS de `www.metanoiasme.com`.
- **Pendiente, en este orden:** (1) redeployar las 41 funciones (desde GitHub raw, sin tocar «Verify JWT»); hasta que el dominio nuevo exista no cambia nada, así que se pueden ir redeployando de a poco; (2) DonWeb → zona DNS de metanoiasme.com → CNAME `panel` → `tomaslarran.github.io.`; (3) GitHub → Settings → Pages → Custom domain `panel.metanoiasme.com` + Enforce HTTPS; (4) Supabase → Authentication → URL Configuration: Site URL nueva + las dos en Redirect URLs, secret `PANEL_URL=https://panel.metanoiasme.com/`; (5) avisar al equipo (vuelven a iniciar sesión, reinstalan la app). El análisis original sigue abajo.

### Análisis original (5 Oct 2026)

**Estado:** Tomás consiguió dominio propio para que el panel deje de llamarse `tomaslarran.github.io/METANOIASMX`. **Decisión: esperar a la reunión de equipo antes de hacer nada.** No se tocó ninguna función, ni el DNS, ni GitHub. Retomar cuando el equipo defina el dominio.

**Datos relevantes**
- Tienen **dos dominios en DonWeb** y la idea es **mantener ambos registrados** para que nadie más los use: `metanoiasme.com` (con **e**, el nuevo) y `metanoiasmx.com` (con **x**, el del correo `@metanoiasmx.com` y de `plataforma.metanoiasmx.com`). El DNS de ambos se administra en DonWeb.
- `metanoiasme.com` **ya tiene un sitio web** (Apache en DonWeb, IP 66.97.40.106) y el correo va por **Google Workspace** (MX `aspmx.l.google.com`): **no tocar la raíz, `www` ni los MX**. `panel.metanoiasme.com` está libre.
- **Decisión pendiente (reunión):** cuál dominio usa el panel. `panel.metanoiasmx.com` sería coherente con el correo y la plataforma; `panel.metanoiasme.com` ya está conseguido y no choca con nada. El otro queda de reserva (opcional: redirección en DonWeb hacia el principal). Anotar vencimiento y renovación automática de ambos.
- Con dominio propio **no hay redirección**: la barra muestra siempre `panel.<dominio>`. La única redirección es la inversa (GitHub manda la dirección vieja `github.io` a la nueva). Se usa un **CNAME** (no una "redirección" de DonWeb).

**Qué se rompería si se cambia solo el DNS:** **32 edge functions** tienen `Access-Control-Allow-Origin` fijo en `https://tomaslarran.github.io`; con el dominio nuevo el navegador bloquea todas sus respuestas y el panel deja de funcionar en cada acción que las llama. Además `invitar-usuario` y `recuperar-password` tienen la dirección vieja en `REDIRECT` (mails de invitación / recuperar contraseña) y Supabase Auth necesita la URL nueva. El panel en sí (`index.html`, `manifest.json`, `sw.js`) **no** tiene la dirección escrita. Las funciones con `*` (`sync-instagram`, `sync-linkedin`) y las 3 sin CORS (`agente-ejecutivo`, `agente-mensajes`, `whatsapp-agente`) no se tocan. Webhooks de Meta, Twilio y la plataforma de cursos apuntan a Supabase: no cambian.

**Plan en orden (cero cortes: la dirección vieja sigue andando hasta el final)**
1. **Código (lo prepara Claude):** `tools/cambio_dominio_mk_cors.js` (preparado, **no ejecutado**) convierte las 32 funciones a un CORS por pedido que acepta ambas direcciones: `corsBase` + `corsPara(req)` con `ORIGENES_PERMITIDOS` leído del secret `ORIGENES_PERMITIDOS` (por defecto la vieja + `https://panel.metanoiasme.com`; **ajustar al dominio elegido antes de correrlo**) y `REDIRECT` de los mails leído del secret `PANEL_URL`. Verificar con una prueba local (OPTIONS con distintos `Origin`) antes de subir.
2. **Redeployar las 32 funciones:** a mano desde el dashboard de Supabase, o con una orden desde la PC (`npx supabase functions deploy <nombre> --project-ref jppxmdvddvbsvymogvcp --use-api`, requiere un Personal Access Token de Supabase; no probado). **Cuidado:** redeployar solo las 32 con CORS (hoy tienen "verify JWT" activo); no redeployar las 3 de webhook sin CORS porque perderían su configuración sin JWT.
3. **DonWeb → Zona DNS del dominio elegido:** agregar un registro **CNAME** `panel` → `tomaslarran.github.io.` (sin tocar nada más).
4. **GitHub → Settings → Pages → Custom domain:** poner `panel.<dominio>`; esperar el certificado HTTPS (minutos a ~1 h) y tildar *Enforce HTTPS*. (Recién acá se crea el archivo `CNAME` del repo: **no agregarlo antes** de que el DNS responda, o la dirección vieja redirige a una que todavía no existe.)
5. **Supabase → Authentication → URL Configuration:** *Site URL* = dirección nueva y agregar ambas a *Redirect URLs*; cargar el secret `PANEL_URL`.
6. **Avisar al equipo:** todos vuelven a iniciar sesión (la sesión es por dirección), quien tenga el panel instalado como app lo reinstala desde la nueva, y se reinician las preferencias del navegador (modo claro/oscuro). Elegir un momento tranquilo.
7. Cuando todos migraron, opcional: sacar la dirección vieja de `ORIGENES_PERMITIDOS` (cambiando el secret, sin redeploy).

**Beneficio extra:** `manifest.json` (`start_url: "/"`) y `sw.js` (`ASSETS: '/', '/index.html'`) están pensados para un sitio en la raíz; con dominio propio la instalación como app anda mejor que hoy.

**Esfuerzo estimado:** código 30 min (Claude) · redeploy de funciones entre 20 min (CLI) y 1–2 h (a mano) · DNS + GitHub 15 min + espera del certificado · Supabase Auth 2 min.

### ⚠️ Pendiente aparte: publicación de GitHub Pages trabada (5 Oct 2026)
Los commits `6314e63` (botón ✉️ Reenviar comprobante de pago + aviso claro si falla la función) y `dd7150e` (commit vacío para relanzar) **no se publicaron**: las ejecuciones de "pages build and deployment" se cancelaron por un **incidente de GitHub Actions** (activo ese día). El sitio sigue en `sw.js` v62. Cuando GitHub se normalice: abrir la ejecución fallida → **Re-run all jobs** (o subir otro commit), esperar a ver `metanoia-v63` en `https://tomaslarran.github.io/METANOIASMX/sw.js`, recargar el panel con Ctrl+Shift+R y probar ✉️ Reenviar con la factura de Auren (00001-00001017, OP-202610-9220). La función `enviar-pago-proveedor`, la columna `comprobante_pago_path` y el bucket `comprobantes-pago` ya están en Supabase (verificado).


### ✅ Mail de pago de OP — RESUELTO Y VERIFICADO (7 Oct 2026)
- `enviar-pago-proveedor` quedó **desplegada con el código nuevo** del repo (la primera copia pegada era una versión vieja que solo adjuntaba la OP). Probado por Tomás con ✉️ Reenviar sobre la OP de Auren (OP-202610-9220): **llegan los 3 adjuntos** (comprobante de pago, orden de pago y certificado de retención).
- Panel publicado en **v64**: botón ✉️ Reenviar (Comprobantes, facturas pagadas con OP) y aviso rojo automático si la función desplegada es una versión vieja (la nueva responde `{enviado, comprobante_path}`, la vieja solo `{ok:true}`).
- Las publicaciones de GitHub Pages del 5 Oct fallaron por un incidente de Actions; se resolvió relanzando con un commit vacío una vez normalizado GitHub. Si vuelve a pasar: *Re-run failed jobs* o commit vacío, y comprobar la versión en `sw.js` del sitio.
- Ya no queda pendiente de este tema: solo cargar el email de los proveedores que falten (Farah no tiene) y probar "Pagar OP" con una orden real (exige comprobante y lo guarda en el bucket `comprobantes-pago`).


### 🧾 Ingresos Brutos (IAE Salta): categorías de proveedores y calendario DGR 2026 (7 Oct 2026)

**Categorías en Proveedores → Situación IIBB** (8, lista única `IIBB_SITUACIONES` en `index.html`; decididas con Tomás el 7/10/2026 al unificar duplicadas): local de Salta inscripto (`contribuyente_directo`) · Convenio Multilateral con alta en Salta, régimen general (`convenio_multilateral`) · CM régimen especial arts. 6–13 (`cm_regimen_especial`) · sin alta en Salta, de otra provincia o CM sin Salta (`sin_alta_salta`) · Régimen Simplificado del IAE (`regimen_simplificado`) · exento / no gravado / promoción 100% (`exento`) · no inscripto (`no_inscripto`) · no contribuyente (`no_contribuyente`). **Certificado de no retención/percepción** = campo aparte con fecha de vigencia (`proveedores.iibb_cert_no_retencion_hasta`), no una categoría. Inicio de actividades reciente se anota en observaciones.
**Fuentes:** RG DGR Salta **08/2018** (retención: CM régimen general — retiene sobre el 50% de la base —, CM regímenes especiales, locales no inscriptos y sujetos de otra jurisdicción que venden en Salta; regla general 3,6% salvo alícuota diferencial menor; **no inscriptos: triple alícuota y sin mínimo**) y RG DGR Salta **10/2025** (percepción vía SIRCIP: padrón con alícuota por sujeto; sin alta en Salta 1%; fuera del padrón 2%; **excluidos:** exentos/no gravados, promoción 100%, inicio de actividades reciente, certificado de no percepción y Régimen Simplificado). La alícuota exacta de cada proveedor sale del padrón de la DGR, no de la categoría.
⚠️ **SQL a correr (la base rechaza valores nuevos):** `sql_proveedores_iibb.sql` amplía `proveedores_situacion_iibb_check`, crea la columna `iibb_cert_no_retencion_hasta` y además agrega `regimen_simplificado` a `proveedores_condicion_iva_check` (la opción "Régimen Simplificado" de condición de IVA ya estaba en el panel y la base la rechazaba). Hasta correrlo, guardar un proveedor con una categoría nueva falla.
**Confirmado por Estela (contadora), 7/10/2026:** SUDES y POINTERS son **contribuyentes locales de Salta** y **NO son agentes de retención de la DGR**. Consecuencias: (1) **no hay que retener IIBB a proveedores** en la orden de pago (la categoría de cada proveedor sirve solo como dato fiscal); (2) las DDJJ informativas/determinativas de agente de retención de la agenda DGR **no aplican**; solo corren los anticipos mensuales del IAE (ya cargados en `calendario_impositivo`). **Pendiente:** cargar la categoría de los 46 proveedores que siguen "sin definir" (los 42 creados por CUIT están sin revisar). El panel no calcula retención de IIBB en la orden de pago (solo Ganancias) y, según lo anterior, no hace falta.

**Vencimientos del Impuesto a las Actividades Económicas 2026 — anticipos mensuales** (RG DGR Salta 23/2025; "Contribuyentes comunes — jurisdiccionales y de Convenio Multilateral"; se define por el **último dígito del CUIT**; en la agenda de la DGR la presentación de la DDJJ del anticipo y el pago figuran en la **misma fecha**):
- **SUDES** (30-71699117-9, dígito 9 → grupo 8-9): Anticipo 09/2026 **mar 20/10/2026** · 10/2026 **mié 18/11/2026** · 11/2026 **lun 21/12/2026** · 12/2026 **mié 20/01/2027**. Ya vencidos 2026: 20/01 (12/2025), 23/02, 18/03, 20/04, 20/05, 19/06, 20/07, 20/08, 18/09.
- **POINTERS** (30-71696585-2, dígito 2 → grupo 0-1-2): Anticipo 09/2026 **jue 15/10/2026** · 10/2026 **vie 13/11/2026** · 11/2026 **mar 15/12/2026** · 12/2026 **vie 15/01/2027**. Ya vencidos 2026: 15/01 (12/2025), 13/02, 13/03, 15/04, 15/05, 16/06, 15/07, 14/08, 16/09.
- Si fueran **agentes designados**: DDJJ informativa mensual de retenciones/percepciones — SUDES 13/10, 10/11, 11/12/2026, 12/01/2027; POINTERS 08/10, 06/11, 09/12/2026, 08/01/2027; y "Agente de Retención (DDJJ determinativa, informativa y pago)" 15/10 (período sept.), 16/11 (oct.), 15/12/2026 (nov.).
- ✅ **Cargados el 7/10/2026 en `calendario_impositivo`** (tipo "IAE Salta — VENCE en DGR (presentación y pago)", anticipos 09–12/2026 de ambas sociedades; los botones dicen "Presentado y pagado"; aparecen en Impuestos → Calendario Auren, dashboard y calendario). Las fechas tope de Auren (anteriores) siguen aparte.
- ⚠️ **El panel asume mal estos vencimientos:** la alerta de Impuestos usa "IVA e IIBB vencen el 20 del mes siguiente" (hardcodeado) y no la fecha por terminación de CUIT. Propuesta pendiente: cargar estas fechas en `calendario_impositivo` (el calendario de Auren) o leerlas de la agenda de la DGR.
- **Cómo volver a consultarlo:** la agenda de la DGR (https://www.dgrsalta.gov.ar/Inicio/Agenda) lee un servicio público: `GET https://api-test2.dgrsalta.gov.ar/agenda-impositiva-items?filter={"offset":0,"limit":3000,"skip":0}` devuelve todos los ítems (campos `fecha`, `titulo`, `resumen`, la fecha viene en UTC = 00:00 hora Salta + 3 h); se filtra por `resumen` que contenga "Contribuyentes y/o responsables Comunes y SARES 2000" y "terminado en … <dígito>". Verificado el 7/10/2026 contra la agenda en pantalla.

### 🧾 VEP → deuda en libros y cancelación con el pago / el banco (7 Oct 2026)

**Pedido de Tomás:** al cargar un VEP debe nacer la deuda del impuesto en contabilidad y cancelarse con el pago, conciliando el movimiento bancario.

- **Al cargar el VEP** (Impuestos → VEPs): asiento `devengado_impuesto` fechado al **último día del período** (no el día de carga): Debe gasto del impuesto / Haber deuda del impuesto. **La sociedad pasó a ser obligatoria.**
- **Al pagar** (botón "Pagado", o automático al conciliar el extracto): asiento `pago_impuesto` Debe deuda / Haber Banco Macro de la sociedad, con la fecha del banco. Un VEP que se paga sin asiento previo (cargado antes de este cambio) crea primero la deuda.
- **Cruce con el extracto** (`_concCruzarModulos`): débito por el **mismo importe** (exacto, luego ±$1) y fecha entre 15 días antes y 10 después del vencimiento (si ya estaba pagado a mano, ±6 días de su fecha de pago). Al cruzar: marca el VEP pagado, lo enlaza (`banco_movimiento_id`) y no duplica el asiento si ya existía.
- **Eliminar un VEP** anula sus asientos y libera el movimiento del banco.
- **Tipos nuevos:** Cargas sociales (F.931) y SICORE (retenciones practicadas). SICORE no devenga: su deuda ya está en 2.1.03.002 y el pago la cancela directo.
- **Tabla de cuentas por impuesto** (`VEP_CUENTAS` en `index.html`, único lugar a tocar): IIBB → 5.4.01.001 / 2.1.03.005 · Ganancias → 5.4.01.002 / 2.1.03.006 · Autónomos → 5.4.01.003 / 2.1.03.007 · Cargas sociales → 5.1.01.001 / 2.1.04.002 · Otro → 5.4.01.004 / 2.1.03.008 · IVA → 2.1.03.001 / 2.1.03.004.
- ⚠️ **Criterio PROVISORIO — confirmar con la contadora:** (1) **IVA**: se asienta contra IVA Débito Fiscal sin netear el crédito fiscal (la liquidación completa necesita el lado de ventas, Fase 3); (2) **Ganancias**: un anticipo es técnicamente un activo, hoy va a gasto; (3) **IIBB**: el VEP viene neto de SIRCREB a favor, el gasto bruto quedaría subestimado.
- **SQL corrido el 8/10/2026:** `sql_vep_contabilidad.sql` (3 columnas en `impuestos_vep`, tipos `devengado_impuesto`/`pago_impuesto` en el constraint, 12 cuentas nuevas del plan: 5.4, 5.4.01, 5.4.01.001–004, 2.1.03.004–008, 2.1.04.002). Sin correrlo, el VEP se guarda igual pero avisa que no pudo generar el asiento.
- Probado con 36 controles sobre un entorno simulado (devengado, pago, no duplicar, SICORE, cuentas faltantes, eliminar, cruce con el banco). Pendiente: probar con un VEP real.
- **Ideas anotadas el 7/10 (vuelo)**, en este orden: (1) VEP ✅ · (2) pago de facturas con **cheques** y (3) **Echeq** (medio con ciclo propio: emitido → pendiente → debitado) · (4) **solicitar a ARCA la facturación electrónica de la plataforma** (hoy factura el plugin de Finnegans; Tomás quiere habilitar la propia) · (5) **curso offline**: exportar a Word con opciones para que el médico edite sin conexión y volver a subirlo, con comparación de cambios.

### 🧾 Echeq propios como medio de pago (8 Oct 2026)

**Pedido de Tomás:** pagar facturas con Echeq propios (cheque de pago diferido), cargando los datos a mano **o subiendo el PDF del Echeq para que se autocomplete, sin IA, como el extracto del Macro**. Pensado para varias cuentas: hoy Macro y, cuando se abran, ICBC en las dos sociedades.

- **Medio de pago nuevo `echeq`** (Cuentas & Caja → Agregar → "Echeq propio"): cada Echeq-medio se liga a la **cuenta bancaria que lo debita** (`medios_pago.cuenta_bancaria_id`). Para ICBC alcanza con crear la cuenta bancaria y, después, su medio Echeq. El SQL crea `ECHEQ MACRO SUDES` y `ECHEQ MACRO POINTERS`.
- **Al pagar** (💳 Pagar o 💸 Pagar OP) con ese medio aparece el bloque "🧾 Datos del Echeq": se sube el **PDF "Cheques electrónicos – detalle" del home banking** y se completan número, id, fechas de emisión y de pago, beneficiario y CUIT. Se lee en el navegador con pdf.js **por posición** (etiquetas a la izquierda, valores a la derecha; los textos largos que el banco parte en dos renglones se unen). Probado con 2 PDFs reales del Macro. También se puede cargar a mano.
- **Controles** (avisos, no bloqueos: Tomás solo revisa): el emisor es la sociedad que paga (compara el CUIT) · el importe es lo que se paga · el beneficiario es el proveedor de la factura · el estado en el banco · el banco coincide con el medio · el número no está ya registrado · fecha de pago ≥ emisión. Si hay avisos, pide confirmar.
- **Contabilidad:** al emitir, el asiento de pago de siempre pero el Haber va a **2.1.01.002 "Echeq emitidos pendientes de débito"** (no al banco). Al debitarse en el banco: asiento `debito_echeq` Debe 2.1.01.002 / Haber Banco de la cuenta ligada. En tesorería **no** se mueve la caja ni el banco al emitir.
- **Conciliación:** al importar el extracto, un débito del **mismo importe** entre 2 días antes y 7 después de la fecha de pago se cruza con el Echeq, lo marca debitado y genera el asiento (si ya estaba marcado a mano, solo lo enlaza).
- **Listado:** Cash Flow → Cuentas & Caja → **🧾 Echeq propios**: total pendiente de débito por sociedad (útil para el flujo de caja), tabla con estado, botón "✓ Debitado" manual y PDF original (guardado en el bucket `extractos-bancarios`, carpeta `echeqs/`).
- Los Echeq no se ofrecen en caja, cuotas de préstamos, devolución a socios ni pagos sueltos de Cash Flow (no recogen sus datos).
- **SQL corrido el 8/10/2026:** `sql_echeq_propios.sql` (tipo `echeq` en `medios_pago`, columna `cuenta_bancaria_id`, cuenta 2.1.01.002, tipo de asiento `debito_echeq`, tabla `echeqs_propios`, los 2 medios Macro). Sin Edge Functions nuevas ni redeploy.
- **Pendiente:** (1) **Echeq de terceros / endoso** (fase 2): el mismo lector sirve; datos a guardar al recibirlos: banco, fecha de pago/depósito, importe, librador (razón social y CUIT), número e id del cheque, CMC7, último endoso; (2) anular un Echeq emitido (reabre la factura y reversa asientos); (3) **ICBC**: crear las cuentas y medios cuando se abran; el **importador de extractos hoy solo lee el PDF del Macro**, ICBC necesitará su propio lector; (4) el PDF de los Echeq que ya se pagaron antes de este cambio no está cargado.

---

## 📌 Cierre de jornada — 7/8 Oct 2026 (retomar mañana)

**Hecho en esta sesión (todo publicado, panel en v68):**
- IIBB de proveedores simplificado a **8 categorías** + certificado de no retención con vigencia (`sql_proveedores_iibb.sql` corrido). Estela confirmó: **SUDES y POINTERS son contribuyentes locales de Salta y NO agentes de retención de la DGR** → no hay que retener IIBB a proveedores.
- **Vencimientos reales de los anticipos de IIBB (DGR)** cargados en Impuestos → Calendario Auren (POINTERS 15/10, 13/11, 15/12, 15/01/27 · SUDES 20/10, 18/11, 21/12, 20/01/27). Botón "Presentado y pagado".
- **VEP → deuda en libros y cancelación con el pago / el extracto** (sección "VEP → deuda en libros…", SQL corrido).
- **Echeq propios como medio de pago**, con lectura del PDF del banco sin IA (sección "Echeq propios…", SQL corrido).

**Pendientes para mañana, en orden:**
1. **Probar con datos reales:** cargar un VEP real (debe aparecer el asiento `devengado_impuesto` en el Libro Diario), y pagar una factura con un Echeq propio real (subir su PDF "Cheques electrónicos – detalle").
2. **Cargar en Impuestos los anticipos de IIBB de julio, agosto y septiembre** (Tomás dijo que ya están pagados; en el panel solo figura IIBB hasta junio) con la fecha real de presentación y pago.
3. **Echeq de terceros / endoso** (fase 2): el lector de PDF ya sirve. Datos a guardar al recibirlos: banco, fecha de pago/depósito, importe, librador (razón social y CUIT), número e id del cheque, CMC7 y último endoso. Reutilizar `cf_cobranzas` (hoy guarda los ECheque recibidos con estados Pendiente/Cobrado/Vencido).
4. **Confirmar con la contadora (Estela)** el criterio provisorio de los asientos de VEP: IVA (se asienta contra IVA Débito sin netear el crédito), anticipos de Ganancias (hoy a gasto) e IIBB (el VEP viene neto de SIRCREB).
5. **ARCA — facturación electrónica propia** (para ir dejando Finnegans): trámite por sociedad (punto de venta de web services, certificado digital de prueba y de producción, autorizar el servicio de Facturación Electrónica) y después yo armo la función de emisión. Se arranca con el trámite; en paralelo definir con Agustín el flujo (la plataforma avisa el pago → el panel emite → devuelve la factura) y con la contadora qué comprobantes emitir (A/B, y Factura de Crédito MiPyME para empresas grandes). Desde RG 5616 cada factura debe informar la condición de IVA del receptor (ARCA rechaza las que no, desde 1/12/2026).
6. **ICBC** (cuando se abran las cuentas en las dos sociedades): crear cuenta bancaria + medio Echeq + tarjetas desde Cuentas & Caja; el importador de extractos hoy solo lee el PDF del Macro, ICBC necesitará su propio lector.
7. Siguen pendientes de antes: cargar la categoría de IIBB de los 46 proveedores (Tomás), 🔄 Generar históricos, importar extractos jul/ago/sep, renovar certificado MiPyME de SUDES (vence 31/10), el cambio de dominio del panel (analizado, esperando la reunión de equipo).

**Ideas anotadas por Tomás (vuelo del 7/10), aún sin hacer:** curso offline (exportar a Word con opciones para que el médico edite sin conexión y volver a subirlo, comparando cambios) · "ver para facturar desde la plataforma" (= punto 5, ARCA).

### 🧭 Sidebar reorganizado por áreas (8 Oct 2026) — paso 1 de 3

**Motivo (Tomás):** el sidebar creció por capas y quedó desordenado: "Cursos" tenía Proveedores e Inventario, "Análisis" tenía Calendario y Rutinas, y lo escondido (Libro Diario, Cierre de mes, Echeq) solo se encontraba entrando a otras pantallas.

- **8 áreas por función** (ids de grupo `sg-*`): **Inicio** (Dashboard, Centro de Control, Tareas, Reuniones, Calendario) · **Cursos** (Cursos, Alumnos, Instructores, Inventario, Planes plataforma, E-learning, Cotizaciones) · **Comunicación** (Comunicaciones, Chats) · **Compras y pagos** (Proveedores, Comprobantes, Cuentas Corrientes) · **Finanzas** (Cash Flow, Sueldos) · **Contabilidad** (Impuestos, Libro Diario, Plan de cuentas, Estado de resultados, Cierre de mes, Extractos y resúmenes, Nomenclador) · **Estrategia** (Oportunidades, COFRADIA, Gráficos, Reportes, Rutinas) · **Configuración** (Notificaciones, Usuarios).
- **Accesos directos nuevos** a cosas que estaban escondidas: Libro Diario, Plan de cuentas y Estado de resultados (pestañas de Impuestos, `setImpTab`), Cierre de mes y Extractos y resúmenes (pestañas de Cash Flow, `cfTab`), y VEPs y Vencimientos como subitems de Impuestos.
- **Submenús plegados por defecto** (Tareas, Cursos, Cash Flow, Sueldos, Impuestos) y **se abren solos al entrar** a esa sección (`expandNavSub` en `goPage`).
- **Permisos por rol intactos:** no se tocó ninguna clase `comu-visible` / `inst-visible` / `logi-visible` ni los ids `nav-*`; se verificó que cada rol ve exactamente el mismo conjunto de ítems que antes (solo cambia el orden). `goPage` sigue validando el acceso por el id `nav-<página>`.
- El navegador de cada usuario recuerda qué grupos tenía plegados (`localStorage sg-*`); los grupos con id nuevo arrancan abiertos.
- **Pasos siguientes acordados:** (2) **partir Cash Flow** (hoy ~12 pestañas juntas: resumen, préstamos, cobranzas, inversiones, conciliación, caja, resúmenes, cierre de mes, promociones, cuentas) en secciones con su propio menú; (3) **buscador Ctrl+K** y **favoritos** para llegar en un paso a lo más usado.

### 🐛 Fix: "Guardar preferencias" de Notificaciones no guardaba (8 Oct 2026)

- **Causa 1 (la principal):** la columna `notificaciones_config.escal_bot_email` — el toggle "📨 Escalaciones del bot (email)" del 24 Sep — **nunca se creó en la base** (el CLAUDE.md la daba por hecha). El PATCH llevaba esa columna y Postgres lo rechazaba entero (`PGRST204`), así que **a ningún usuario se le guardaba nada**. El mensaje solo decía "Error". Además `agente-mensajes` filtra por esa columna, así que nunca pudo leer a quién avisar y caía siempre en el fallback `tlarran@metanoiasmx.com`.
- **Causa 2:** `saveNotif()` solo hacía PATCH. Un usuario sin fila en la tabla (hoy 12 de 16, entre ellos Tomas Larran `tomaslarran@gmail.com`) quedaba con "Preferencias guardadas" sin que se guardara nada. Ahora, si el PATCH no actualiza ninguna fila, crea la fila (POST).
- Los errores ahora dicen la causa real; si falta la columna, indican qué SQL correr.
- **SQL a correr:** `sql_notificaciones_escal_bot.sql` (`ALTER TABLE notificaciones_config ADD COLUMN IF NOT EXISTS escal_bot_email boolean DEFAULT false;`). Después de correrlo hay que **volver a marcar el toggle de escalaciones** a quienes deban recibir esos mails.
- **Lección:** el CLAUDE.md anotó como "SQL corrido" cambios que no se habían corrido. Ante una función nueva que depende de una columna, verificarla contra la API real antes de darla por hecha.

### ✉️ Copia interna de cada orden de pago (8 Oct 2026)
- `enviar-pago-proveedor` ahora manda **copia (CC) a `tlarran@metanoiasmx.com`** en cada mail de orden de pago, como respaldo y para controlar que salga todo (comprobante, OP y certificado de retención). Se puede cambiar el destinatario con el secret `OP_COPIA_EMAIL` sin tocar el código. Si el destinatario ya es esa misma dirección no se duplica, y sin email del proveedor no se manda nada.
- La copia es **visible para el proveedor** (CC). Si se prefiere que no la vea, se cambia a CCO (`bcc`).
- **Requiere redeployar `enviar-pago-proveedor`** en el dashboard de Supabase (pegar `supabase/functions/enviar-pago-proveedor/index.ts`). Verificar después con ✉️ Reenviar sobre una factura ya pagada. Probado localmente: 15 controles.

### 📄 Orden de pago (PDF): retención sin superponer y datos de la cuenta de origen (8 Oct 2026)
- **Bug visual:** en el PDF de la OP la línea «Base × %» de la retención quedaba a 2 mm de «(-) Monto retención» y se pisaban; además la descripción del régimen (larga) se salía de la hoja. Ahora el texto se parte en renglones y la separación es de 7 mm. La descripción del régimen se guarda **completa** (antes `_rg830Desc` la cortaba en 80 caracteres con «…»; nueva `_rg830DescCompleta` para guardar en la OP).
- **Datos del pago completos** (`_opDatosCuenta` + «DATOS DEL PAGO»): medio de pago, **cuenta de origen (banco + CBU)** tomada de `medios_pago.detalle`, fecha del pago, importe, destino (CBU/alias de la OP), **N° de operación** y observaciones. Los **Echeq propios** muestran la cuenta que los debita. Las **tarjetas muestran solo los últimos 4 dígitos** (nunca el número completo en un PDF que sale por mail). Efectivo no muestra datos bancarios.
- **Nuevo campo opcional «N° de operación / referencia de la transferencia»** al pagar la OP (`ordenes_pago.nro_operacion`); sale en el PDF que recibe el proveedor. **SQL: `sql_op_nro_operacion.sql`.** Se guarda aparte del pago: si la columna todavía no existe, el pago igual queda registrado y el panel avisa que falta el SQL.
- Para que el CBU salga, la cuenta debe tener cargado el **«Detalle / CBU»** en Cuentas & Caja (hoy están cargadas las dos Macro: SUDES y POINTERS).
- Probado con la librería real de PDF (jsPDF): 14 controles, con los datos del caso reportado (POINTERS, retención $65.092,60).
- **Echeq propio en la orden de pago:** si el medio es un Echeq, «DATOS DEL PAGO» muestra el cheque: **N° e Id del Echeq, tipo (cheque de pago diferido / común) y carácter, fecha de emisión, fecha de pago (débito), a la orden de quién (con CUIT)**, además de la cuenta bancaria que lo debita. Se leen de `echeqs_propios`, que se busca por la orden (`orden_pago_id`) y, si no está, por la factura (`comprobante_id`); si no se encuentra el PDF sale igual con la fecha de pago normal. Probado: 24 controles en total con jsPDF real (10 del Echeq).

### 🧾 Pagar una orden con Echeq: un solo paso, un solo archivo, mail específico (8 Oct 2026)
**Pedido de Tomás:** al pagar la orden de pago con Echeq no se "carga un Echeq emitido" aparte: se sube el archivo del Echeq, se leen los datos y queda registrado como **pendiente de débito**, y el proveedor recibe un mail que diga que se le paga con **Echeq (cheque de pago diferido)**.
- **Pagar orden con medio Echeq:** desaparece el «Comprobante de pago» común y queda solo el bloque «Datos del Echeq»; **ese mismo archivo es el comprobante** (se adjunta al mail y se guarda). Al confirmar: factura y orden pagadas, Echeq registrado en 🧾 Echeq propios como *pendiente de débito* y aviso «Orden … pagada con Echeq N° … · queda pendiente de débito el dd/mm/aaaa».
- **Archivo del Echeq:** el **PDF del banco** se lee solo; una **foto/captura** también se acepta pero **no se puede leer sin IA**: queda como comprobante y los datos (número, fecha de pago…) se completan a mano. Se guarda con su tipo real (PDF/JPG/PNG).
- **Mail al proveedor** (`enviar-pago-proveedor`, **requiere redeploy**): asunto «Pago con Echeq N° … — Orden de pago …», texto «mediante Echeq (cheque de pago diferido)», y la caja con importe, fecha de emisión, **fecha de pago**, a la orden de quién e Id del cheque. Adjunta el detalle del Echeq («comprobante del banco») y la orden de pago. Sin Echeq el mail no cambia. Sigue la copia a `tlarran@metanoiasmx.com`.
- **PDF de la orden:** el encabezado dice «Pagada con Echeq · se debita el dd/mm/aaaa». `_echeqDeOrden(op)` centraliza la búsqueda del Echeq (por orden y, si no, por factura) para el PDF y el mail (también ✉️ Reenviar).
- Probado: mail 8 controles, PDF 25, pantalla 5.


### 💳 Pagos mixtos y saldo pendiente en facturas (8 Oct 2026) — Etapa A

**Pedido de Tomás:** una factura se puede pagar con varios medios (parte Echeq, parte transferencia, cinco Echeq distintos) y puede quedar un saldo pendiente.

- **Editor de líneas** en 💳 Pagar y 💸 Pagar OP: cada línea = medio + monto (+ datos del Echeq con su PDF, socio, etc.). Pagar directo admite pagar menos que el total (queda **saldo**); la OP exige que las líneas sumen exactamente el neto a pagar.
- `registrarPagoMixto()` registra un evento: una fila por línea en `comprobante_pagos`, tesorería según medio, **un asiento** por evento. La factura pasa a `pagado` solo cuando `monto_pagado` cubre el total; antes sigue pendiente con "Saldo $X".
- **OP parcial:** se puede generar una OP por una parte (la base de retención de Ganancias acompaña proporcionalmente) y otra después por el saldo; la retención se calcula por OP. El PDF de la OP lista cada medio ("Pago 1, Pago 2…") cuando hay más de uno.
- Estado de cuenta de proveedores cuenta lo pagado en parte y suma la retención de todas las OP pagadas.
- ⚠️ **SQL a correr:** `sql_pagos_mixtos.sql` (columna `monto_pagado`, tabla `comprobante_pagos`, estado `Endosado` y datos del cheque en `cf_cobranzas`, cuenta 1.1.01.005). Sin correrlo, solo funciona el pago de una línea por el total.
- Pendiente: mail con varios Echeq adjuntos (función `enviar-pago-proveedor`), reenviar con varias OP, historial/KPIs de pagos parciales, **Etapa B: cartera de Echeq de terceros con Endosar y "endosado a"** (asiento provisorio, consultar a Estela).

### 💸 Pago anticipado a proveedores sin factura — recibo posterior (8 Oct 2026)
**Pedido de Tomás:** la **UNT** cobra primero y después entrega un **recibo** (no hay factura). Hace falta un pago que se cancele luego con el recibo, con mail al proveedor (OP + comprobante).
- **Comprobantes → 💸 Pago anticipado**: proveedor (maestro), sociedad, fecha, importe, medio (cuenta bancaria o efectivo), N° de operación, concepto, email y comprobante de pago. Genera una **orden de pago sin factura** (`ordenes_pago.comprobante_id` null, estado pagado, sin retención), el movimiento de banco o caja y un **anticipo abierto** en `anticipos_proveedores`. Manda el mismo mail de siempre (OP + comprobante).
- **Asiento del pago:** Debe `1.1.05.001` Anticipos a proveedores (activo) / Haber banco o caja.
- **Comprobantes → 📎 Anticipos** (con contador de pendientes): lista los anticipos; **🧾 Cargar recibo** pide N° de recibo, fecha, importe y **cuenta de gasto**; asiento `devengado_compra` origen `anticipo_recibo`: Debe gasto / Haber Anticipos. Admite recibos parciales (el anticipo sigue abierto por el resto) y varios recibos; no deja pasar del saldo ni repetir el número.
- ⚠️ **SQL a correr:** `sql_anticipos_proveedores.sql` (tabla + cuentas 1.1.05 / 1.1.05.001). Sin él el botón avisa.
- Pendiente / a confirmar con Estela: (1) el recibo de la UNT (exenta) no genera IVA: se asienta el gasto por el total; (2) el estado de cuenta de proveedores y el control de cierre de mes todavía **no incluyen anticipos** (se ven solo en 📎 Anticipos y en el Libro Diario); (3) no se guarda el PDF del recibo; (4) solo cuenta bancaria o efectivo (sin Echeq ni tarjeta).
- **Anticipos: ✉️ Reenviar y 🗑 Eliminar (8 Oct 2026):** cada fila de 📎 Anticipos tiene ✉️ (reabre el reenvío con la orden de pago y permite cambiar el email destino) y 🗑 (borra la orden de pago, el movimiento de banco/caja y el anticipo, y **anula los asientos** del pago y de los recibos cargados; después se puede volver a cargar). Si el pago ya está conciliado con el extracto, no lo borra y avisa. Probado: 30 controles.
- **Anticipos en el Estado de cuenta de proveedores (9 Oct 2026):** el 📒 Estado de cuenta suma la columna **Anticipos** (anticipos abiertos sin recibo, por proveedor y sociedad, hasta el cierre del ejercicio): baja el saldo y, si supera lo adeudado, queda **saldo a favor** (en ámbar). Aparece también un proveedor que solo tiene anticipo. El detalle del proveedor muestra la línea "Anticipo sin recibo" y el Excel trae la columna. El **control contra los libros** sigue comparando contra 2.1.01.001 *sin* anticipos (esos van a 1.1.05.001). La circularización usa el saldo neto (un proveedor con saldo a favor no se circulariza). Pendiente: incluir 1.1.05.001 como control propio y anticipos en el control del cierre de mes.

### 📴 Curso sin conexión: exportar a Word, editar y volver a subir con comparación (12 Oct 2026)
**Pedido de Tomás (idea del vuelo del 7/10):** poder trabajar un curso en el avión: exportarlo a Word con opciones, editarlo sin conexión y volver a subirlo viendo qué cambió.
- **Botón 📴 Sin conexión** en el detalle del curso (solo admin). Un modal con dos pasos: **(1) Exportar** — se eligen secciones (datos generales, textos: público/descripción/clases/texto de participación, clases/programa, checklist de tareas) y se descarga un `.docx`; **(2) Subir** el Word editado.
- **Sin IA y sin librerías raras:** el `.docx` se arma a mano con JSZip (cdnjs 3.10.1, se carga al exportar/subir: **exportar con conexión**) y se lee de su `word/document.xml`. Verificado que abre en LibreOffice, que se ve bien y que **sobrevive a un re-guardado por otro procesador de textos** (0 cambios falsos).
- **Formato del Word:** tablas Campo/Valor, tabla de clases (con ID oculto en gris + 3 filas vacías para agregar) y de tareas (Hecha Sí/No), y una sección final **«Datos de control»** con una foto codificada del curso al exportar. **No hay que tocar** los nombres de campo, los IDs ni esa sección.
- **Comparación de 3 vías** (foto al exportar · Word · panel hoy): solo propone lo que **cambió en el Word**. Si además cambió en el panel mientras tanto, lo marca **⚠️ conflicto** y viene **sin tildar** (se muestran los 3 valores). Lo que cambió solo en el panel no se pisa. Las filas borradas del Word se ofrecen como "quitar" **sin tildar**.
- **Validaciones:** números (`95.000,50` → 95000,5), enteros, fechas (`AAAA-MM-DD` o `dd/mm/aaaa`), línea de negocio, Sí/No y nombre obligatorio; lo inválido queda marcado y no se puede aplicar.
- **No incluye:** estado del curso (queda de solo lectura: tiene reglas de aprobación), instructores, materiales, costos ni inscriptos. Las líneas en blanco de los textos largos se compactan al volver.
- Sin SQL ni funciones nuevas. Probado: 32 controles (ida y vuelta, conflictos, validaciones, archivos de otro curso o dañados, secciones parciales) + LibreOffice.

### 📥 Echeq de terceros: cartera, carga desde PDF y endoso (12 Oct 2026) — Etapa B
**Pedido de Tomás:** ver todos los Echeq que nos entregan los clientes, con la opción de **endosar** y a **quién** se endosó.
- **Cash Flow → Cuentas & Caja → 📥 Echeq de terceros** (junto a Echeq propios): cartera con KPIs por sociedad (en cartera y total endosado), filtros **En cartera / Endosados / Cobrados / Vencidos / Todos** y, por cada cheque, librador (con CUIT), N°/banco, monto, fecha de pago y estado. Los **endosados muestran "a {proveedor} · fecha"**.
- **＋ Cargar Echeq recibido** / **✎ Datos**: se sube el PDF del home banking (mismo lector sin IA que los Echeq propios) y completa monto, fechas, N°, ID, banco, librador, CUIT, tipo y CMC7; detecta la sociedad por el CUIT del beneficiario; no deja cargar el mismo N° dos veces; guarda el PDF en el bucket `extractos-bancarios/echeqs-terceros/`. Sigue siendo la misma tabla `cf_cobranzas` (tipo ECheque): también se ve en Cobranzas, ahora con "↪ a {proveedor}".
- **↪ Endosar**: se elige el proveedor y con qué se le paga: **(a) una de sus facturas pendientes** (de la misma sociedad; deshabilita las de saldo menor al cheque porque un cheque no se parte) → abre el pago de esa factura con la línea «Echeq de terceros» y el cheque ya elegido (se pueden sumar otros medios si el saldo es mayor) · **(b) sin factura / a cuenta** → orden de pago sin factura por el monto del cheque + **anticipo abierto** (medio "Echeq de terceros (endoso)") + mail opcional al proveedor. En ambos casos el cheque pasa a *Endosado* con proveedor, CUIT y fecha.
- **Contabilidad (provisoria — confirmar con Estela):** el endoso acredita **1.1.01.005 Cheques de terceros en cartera** (con factura: Debe Proveedores; a cuenta: Debe 1.1.05.001 Anticipos). **El ingreso del cheque todavía no tiene asiento** (llega con la Fase 3 de ventas), así que 1.1.01.005 queda con saldo acreedor hasta entonces.
- **Eliminar un anticipo hecho con un endoso devuelve el cheque a la cartera** (columna `anticipos_proveedores.cobranza_id`). Deshacer un endoso hecho contra una factura todavía no tiene botón.
- ⚠️ **SQL a correr:** `sql_echeq_terceros.sql` (`anticipos_proveedores.cobranza_id`). Requiere haber corrido `sql_pagos_mixtos.sql` y `sql_anticipos_proveedores.sql` (el endoso a cuenta avisa si falta alguno y no deja el cheque a medias).
- Probado: 28 controles de la pestaña + 5 del flujo de pago con el cheque preelegido (41 en total en la pantalla de pagos), y todas las suites anteriores en verde.

### ✉️ Mail de la orden de pago con varios medios y varios Echeq + reenvío con varias órdenes (12 Oct 2026)
**Pendiente que quedaba de los pagos mixtos:** una orden pagada con varios Echeq / transferencia / endoso mandaba un mail sin detallar nada (y **el detalle de los Echeq no se adjuntaba**: `echeqFiles` se ignoraba).
- **Mail nuevo** (`enviar-pago-proveedor`, **requiere redeploy**): con más de un medio (o con endoso) el asunto dice «Pago con N medios — Orden de pago …» y trae una **tabla por medio**: Echeq propio (N°, Id, emisión, **fecha de pago**, a la orden de…), Echeq de terceros endosado (N°, librador, banco, fecha de pago), transferencia (N° de operación), efectivo. Si la factura queda con saldo, avisa **«pago parcial: queda un saldo de $X»**. Adjunta la orden de pago, el certificado de retención (si hay), el comprobante de la transferencia y **el detalle de cada Echeq**. Un solo Echeq propio o una transferencia simple salen **exactamente como antes**.
- **Reenvío (✉️ Reenviar)**: si la factura tiene **varias órdenes pagadas** se elige cuál; el mail se reconstruye desde `comprobante_pagos` y adjunta **desde el almacenamiento** el comprobante de pago ya guardado y el PDF de cada Echeq (propios: `extractos-bancarios/echeqs/…`; de terceros: `echeqs-terceros/…`) sin tener que volver a subir nada. Las órdenes anteriores a los pagos en varias líneas se reenvían con el formato de siempre.
- Probado: función 18 controles nuevos (+ las 3 suites anteriores del mail, sin cambios) y panel 19 controles; resto de las suites en verde.
- Pendiente: el pago directo (💳 Pagar, sin orden de pago) sigue sin mandar mail; historial/KPIs de pagos parciales.
- **Pago directo (💳 Pagar, sin orden de pago) con aviso al proveedor (12 Oct 2026):** la ventana de pago trae **✉️ Avisar al proveedor por mail** (tildado si el proveedor tiene email, que viene precargado), el email editable y un **comprobante de pago opcional**. El mail sale como «Pago de Fact. A 0001-… — Metanoia SMX» (sin orden de pago ni certificado): tabla de cada medio, detalle de cada Echeq adjunto y aviso de saldo si el pago es parcial. No aparece en notas de crédito. Con un email inválido no registra el pago hasta corregirlo.
- **✉️ Reenviar ahora también para pagos directos** y para facturas con pago parcial (antes solo facturas pagadas con orden): se elige entre las órdenes pagadas y los pagos directos (cada acto de pago = un «evento» de `comprobante_pagos`). Los directos no guardan el comprobante de la transferencia (no hay a qué atarlo): al reenviar hay que volver a subirlo si se quiere adjuntar; los PDF de los Echeq sí se toman del almacenamiento.
- **Requiere redeployar `enviar-pago-proveedor`** (campo nuevo `directo`: cambia «Orden de pago» por «Pago de la factura» y no espera PDF de orden). Probado: función 22 controles, pantalla de pagos 51, reenvío 25.

### 📊 Pagos parciales en el historial y en los indicadores (12 Oct 2026)
- **Historial de pagos** (Cash Flow → Pendientes de pago → 📋 Historial): ahora es **una fila por acto de pago** (leído de `comprobante_pagos`), no una por factura pagada. Un pago parcial se ve **cuando se hace**, aunque la factura siga pendiente, con «⏳ pago parcial · queda $X» (descuenta también la retención); el último dice «✓ cancela la factura». Cada fila muestra los **medios** de ese pago (varios si fue mixto), la retención y el SICORE de su orden. El indicador pasó de «Facturas pagadas» a **«Pagos de facturas»** (N pagos · M parciales) y el total egresado suma lo que efectivamente salió en cada pago. Las facturas pagadas antes de los pagos en varias líneas siguen como una fila, como siempre. Se vuelve a leer solo después de cada pago nuevo (`cfCompPagos`).
- **Comprobantes → nueva tarjeta «Por pagar»**: saldo de las facturas pendientes (descuenta lo ya pagado en parte) y cuántas tienen pago parcial; respeta el filtro de sociedad y mes.
- 🐛 **«Vencidas» contaba facturas ya pagadas** (la tarjeta decía «sin pagar»): la tarjeta, el filtro «Vencidas», la **alerta del dashboard** y los **vencimientos del calendario** no excluían las pagadas (20 de las facturas con vencimiento están pagadas) ni las notas de crédito. Ahora excluyen pagadas, cerradas y NC, y a una factura con pago parcial le muestran el **saldo** («saldo de $X»).
- Pendiente: control de cierre de mes y cruce con el banco todavía miran solo facturas «pagadas» (no los pagos parciales); ver el punto siguiente.

### 🔒 Cierre de mes: pagos parciales y anticipos (12 Oct 2026)
- **«Pagos de facturas contabilizados»** ahora controla **cada acto de pago del mes** (leído de `comprobante_pagos`), incluidos los parciales y los hechos con varios medios: un pago con orden de pago debe tener el asiento de su orden; un pago directo, un asiento del comprobante **por cada pago** (si hay más pagos que asientos marca los últimos del mes). Las facturas pagadas antes de los pagos en varias líneas siguen controlándose como siempre. Avisa además **«N facturas con pago parcial pendiente»** con lo que queda de cada una.
- **Nuevo control «📎 Anticipos a proveedores»** (solo aparece si ese mes hubo anticipos, recibos o saldo abierto): **error** si un anticipo o un recibo no tiene asiento; **alerta** si el movimiento del mes en la cuenta **1.1.05.001** no coincide con los anticipos pagados (debe) y los recibos cargados (haber), o si hay un anticipo **abierto hace más de 60 días** (pedir el recibo); si todo está bien queda como **info** con el saldo abierto («1 abierto por $3.680.000, saldo a favor con proveedores»). El cargador del cierre ahora también lee `comprobante_pagos`, `anticipos_proveedores` y la cobertura de asientos `anticipo`/`anticipo_recibo`.
- Probado: 15 controles sobre el cálculo y corrida **contra los datos reales** (solo lectura): SUDES oct-2026 muestra el anticipo de la UNT ($3.680.000 abierto) como info y los pagos del mes con asiento; POINTERS y septiembre sin cambios.
- Sigue pendiente: el cruce con el banco (conciliación) compara débitos contra **facturas pagadas completas** y órdenes de pago; un pago parcial se cruza igual por el movimiento que carga el panel, pero no contra la factura.

### ↩ Anular un Echeq propio y deshacer un endoso (12 Oct 2026)
- **🧾 Echeq propios → ↩ Anular** (solo los *pendientes de débito*): deshace el pago que cubría ese Echeq. **Pago directo (o varios medios):** asiento inverso solo por ese Echeq (`ajuste`, origen `echeq_anulado`: Debe 2.1.01.002 Echeq emitidos / Haber 2.1.01.001 Proveedores) y los otros medios del pago no se tocan; la factura recupera ese importe y, si estaba pagada, vuelve a «revisado» (con los medios que quedan recalculados). **Orden de pago de un solo medio:** se anula el asiento completo de la orden (con la retención), la orden vuelve a «pendiente de pago» y la factura recupera el bruto. Si la orden tiene **varios medios** no se anula un Echeq suelto (avisa; hay que rehacer la orden). Un Echeq **debitado** no se puede anular. Recordar anularlo también en el home banking.
- **📥 Echeq de terceros → ↩ Deshacer endoso** (solo endosados): el cheque vuelve a *En cartera* sin datos de endoso. **Contra una factura:** mismo esquema (asiento inverso `endoso_deshecho`: Debe 1.1.01.005 / Haber Proveedores, o anulación del asiento de la orden de un solo medio); la factura se reabre. **A cuenta:** elimina el anticipo y su orden de pago y anula su asiento; si el anticipo ya tiene **recibos cargados** no lo deshace (primero eliminar el anticipo desde 📎 Anticipos). Un endoso sin pago asociado solo devuelve el cheque.
- Ambos piden confirmar, abren el alta de cuentas contables si falta alguna (sin dejar nada a medias) y vuelven a leer los pagos.
- Limitación: si la factura se había pagado a un empleado con CUIT, el mes de **Sueldos** que se marcó como pagado automáticamente **no se desmarca** (hacerlo a mano).
- Probado: 15 controles (anular) + 16 (deshacer endoso) y el resto de las suites en verde.

### 🧾 Facturación electrónica ARCA — base técnica lista, falta el trámite (13 Oct 2026)
**Motivo (Tomás):** dejar de depender del plugin de Finnegans para facturar los cursos de la plataforma: que el panel pida el CAE a ARCA. Se empieza por la base técnica, que se puede probar sin trámite; emitir de verdad requiere certificado y punto de venta por sociedad (lo hace quien tiene la clave fiscal).
- **Edge function `arca-facturacion`** (`supabase/functions/arca-facturacion/index.ts`, **sin deployar todavía**): login WSAA (CMS firmado SHA-256 con node-forge, ticket cacheado en `arca_tokens`) y WSFEv1. Acciones: `estado` (FEDummy + login + últimos números), `ultimo`, `consultar`, `emitir`. Solo admin (JWT) o `x-cron-secret` para `emitir`.
- **Controles previos a llamar a ARCA:** condición IVA del receptor obligatoria (RG 5616, rige desde 1/12/2026), clase A solo a RI/monotributo con CUIT válido, B al resto, C bloqueada para sociedades Responsable Inscripto, nota de crédito exige comprobante asociado, alícuotas 0/2,5/5/10,5/21/27 y exento, total > 0.
- **Robustez:** idempotencia por `referencia` (ej. id de pago de la plataforma); número reservado como `pendiente` antes de enviar; si se corta la respuesta, el reintento consulta a ARCA y **recupera el CAE** sin emitir doble; rechazos reutilizan el mismo número (no saltan la numeración); producción exige `confirmar_produccion`.
- **SQL: `sql_arca_facturacion.sql`** (`arca_config` por sociedad con CUIT/punto de venta/ambiente/activo, `arca_tokens` sin policies = solo service role, `facturas_emitidas` con CAE, QR, referencia única). Certificado y clave van en Secrets (`ARCA_CERT_SUDES`, `ARCA_KEY_SUDES`, `ARCA_CERT_POINTERS`, `ARCA_KEY_POINTERS`), nunca en tablas.
- **Guía paso a paso:** `guia_arca_facturacion.md` (comandos openssl para clave+CSR, homologación y producción, relación con el servicio wsfe, punto de venta nuevo distinto del de Finnegans, prueba de conexión desde la consola, decisiones con Estela y Agustín).
- Probado con 37 controles (`test_arca.mjs`: la firma CMS la valida `openssl cms -verify`; WSAA/WSFE simulados). **No probado contra ARCA real** (no hay certificado): puede haber que ajustar algún detalle del XML al probar en homologación.
- **Pendiente de Tomás:** generar clave/CSR y tramitar el certificado de homologación de SUDES (después POINTERS); correr el SQL; cargar secrets; deployar; correr `estado`. **Falta construir:** pantalla Facturas emitidas + PDF con QR, enganche con `sync-elearning` (`pago.aprobado` → emitir), asientos `devengado_venta`/`cobro_venta`, Libro IVA Ventas; decidir con Estela comprobantes (A/B/NC, FCE MiPyME) y con Agustín la fecha de corte del plugin de Finnegans (nunca facturar con los dos a la vez).

### 🐛 VEP no subía el PDF (403) + asientos "repetidos" en el Libro Diario (14 Oct 2026)
- **Cargar VEP — "Error al subir"** (lo vio Valentina): el upload directo del navegador al bucket `impuestos-vep` lo rechazó la RLS de Storage (el bug de plataforma ya documentado). Sin el PDF no se podía leer el VEP con IA. **Arreglo:** si Storage responde 400/401/403, el panel sube el archivo por la nueva edge function **`subir-archivo-storage`** (service role; buckets permitidos: `impuestos-vep`, `Facturas`, `oportunidades`, `extractos-bancarios`; máx. 12 MB). **Hay que deployarla** (Edge Functions → pegar `supabase/functions/subir-archivo-storage/index.ts`). Los demás uploads directos del panel (Facturas, extractos, oportunidades) tienen el mismo riesgo: si fallan igual, usar el mismo respaldo.
- **Asientos repetidos:** (1) el **Libro Diario mostraba también los anulados** sin marcarlos: el anticipo de la UNT y el VEP de cargas sociales de POINTERS (período 2026-10, mismo N° de VEP) figuraban dos veces pero uno de cada par estaba anulado. Ahora **oculta los anulados por defecto**, con casilla «Ver anulados» (se ven tachados y con la marca ANULADO). (2) Un repetido **real**: el devengado de la factura A 0060-00456816 de Aerolíneas (POINTERS, 24/07) estaba dos veces porque se había borrado una copia de la factura sin anular su asiento → asiento huérfano **anulado** (reversible: `anulado=false`). **Causa raíz corregida:** `delComprobante` ahora anula los asientos del comprobante, de sus pagos y de sus órdenes de pago antes de borrarlo. Revisados todos los asientos activos (383): no quedan huérfanos ni repetidos por origen.
- Estado real hoy: 1 anticipo UNT activo ($3.680.000), 2 VEP de cargas sociales 09/2026 (SUDES $114.870 y POINTERS $150.270, ambos pagados), cada uno con su devengado y su pago.

### 🧾 VEP: lectura del PDF sin IA (15 Oct 2026)
**Pedido de Tomás:** los archivos de ARCA, el extracto y los Echeq se leen sin IA; el VEP también tiene que leerse así, para no gastar tokens.
- Al elegir el PDF en Cargar VEP, `_vepLeerPdf` lo lee con pdf.js (texto, sin costo) y completa **N° de VEP, CUIT → sociedad (por `datos_fiscales_sociedad`), día de expiración, importe total y tipo de impuesto** (por las descripciones: autónomos, ganancias, IIBB, SICORE, IVA, seguridad social/cargas sociales). El **total es el mayor importe del volante** (en un VEP consolidado los subveps suman al total: verificado con 4 consolidados reales, 132.477,84 + 69.393,16 = 201.871,00). El período solo se completa si el volante lo informa; si no, se tipea.
- Leer el PDF **ya no depende de subirlo**: si Storage falla, los campos igual se completan (el PDF queda «sin guardar»).
- **La IA queda como respaldo manual:** el botón se llama «✨ Extraer con IA (gasta tokens)» y solo aparece si el lector local no pudo sacar monto/vencimiento/N° de VEP.
- Probado con 7 VEP reales de ARCA (pdf.js real): 6 completos; el séptimo es un VEP ya pagado, sin fecha de expiración. **No probado con un VEP de Ganancias/IIBB/cargas sociales de las sociedades** (no había uno a mano): si el tipo o el período no salen bien, mandar ese PDF para ajustar las palabras clave en `_vepParsearTexto`.
- **Idea siguiente (mismo criterio):** las facturas de compra en PDF de ARCA traen un **QR con los datos en JSON** (CUIT emisor, tipo, punto de venta, número, fecha, importe, CAE): se podrían leer sin IA y dejar `leer-factura` solo para fotos/PDF sin QR.

### 🧾 Facturas de compra: lectura del QR de ARCA sin IA (15 Oct 2026)
**Pedido de Tomás:** mismo criterio que el VEP, el extracto y los Echeq: no gastar tokens en lo que se puede leer gratis.
- Al subir una factura en Comprobantes, `_compLeerQR` renderiza el PDF (o foto) con pdf.js y busca el **QR de ARCA** con jsQR (cargado de jsDelivr `jsqr@1.4.0`; cdnjs no lo tiene). El QR trae **CUIT del emisor, tipo, punto de venta, número, fecha, importe total y CAE** → completa tipo (A/B/C/M y NC-A/B/C), número `0001-00001017`, fecha, CUIT con guiones, **proveedor (buscado por CUIT en el maestro; si no está, deja el nombre vacío)**, **sociedad (por el CUIT del receptor)** y total.
- **Avisa si la factura ya está cargada** (mismo CUIT + tipo + número), con el estado.
- **El QR no trae neto ni IVA:** el panel muestra botones **«Todo 21% / 10,5% / 27% / Exento»** que reparten el total (el IVA absorbe el redondeo para que el total quede exacto). Si la factura mezcla alícuotas o trae percepciones, se carga a mano o con IA.
- La IA queda como respaldo explícito: «✨ Completar con IA (gasta tokens) — solo si el QR no alcanza». Tipos que no son factura/NC (ej. 63 liquidación) no pisan el tipo.
- Probado con 16 facturas reales en PDF (14 con QR legible; 2 facturas viejas no lo traen; los certificados y el balance tampoco) y 19 controles sobre el código real del panel (jsdom + pdf.js + jsQR).
- **No cambia:** `whatsapp-agente` (carga por WhatsApp) y `leer-factura` siguen usando IA; el QR podría aplicarse ahí también.

### ✎ Corregir el pago de una cuota de préstamo: editar o revertir (15 Oct 2026)
**Pedido de Tomás:** al pagar una cuota se podía elegir mal el medio (ej. «Efectivo» cuando salió de la cuenta Macro) y no había cómo corregirlo.
- **Dónde:** en el cronograma de cada préstamo (Cash Flow → Préstamos), las cuotas pagadas muestran **✎** y **↩** al lado de «Pagada»; y en **Pendientes de pago → Historial**, las filas de cuotas tienen la columna **Corregir** con «✎ Editar» / «↩ Revertir».
- **✎ Editar:** reabre el modal de pago con **fecha, monto y medio actuales** (el medio y el monto se leen del asiento activo de la cuota: la cuota no guarda el medio) y al guardar **reemplaza el asiento** (anula el anterior y genera el nuevo con la cuenta del medio elegido; si cambia el monto, la diferencia va a intereses como siempre). **No toca el saldo del préstamo** (no se descuenta dos veces).
- **↩ Revertir:** con confirmación, la cuota vuelve a **pendiente** (sin fecha de pago), se **anula su asiento**, se **restituye el saldo** del préstamo (suma el capital de la cuota) y las cuotas pendientes se recalculan, y si estaba cruzada con un movimiento del banco, ese movimiento **queda libre** (`conciliado=false`). Ojo: si el pago era real y está en el extracto, el próximo «🔗 Cruzar con el banco» puede volver a marcarla pagada.
- Limitación: el medio no queda guardado en la cuota; solo en el asiento (por eso una cuota sin asiento se edita igual y genera uno nuevo).
- Probado con 19 controles sobre el código real (pagar con Efectivo → editar a Macro POINTERS → cambiar monto → revertir → cancelar la confirmación). Sin SQL ni funciones nuevas.
- **Pendiente:** el mismo botón de corrección para **sueldos** y **órdenes de pago** (hoy las OP se anulan solo si no están pagadas) y para pagos de **VEP**.

### 🧾 Pantalla «Facturas emitidas» (15 Oct 2026)
**Parte de la facturación electrónica ARCA** (ver sección del 13 Oct). Menú **Contabilidad → Facturas emitidas** (`pg-facturas`, solo admin).
- **Listado** de `facturas_emitidas` con filtros (sociedad, estado, mes), indicadores (comprobantes autorizados, neto, IVA débito y total facturado — **las notas de crédito restan**) y por fila: tipo, número `0002-00000079`, receptor, importes, CAE y vencimiento, estado (autorizada / rechazada / pendiente / anulada) y botones **📄 PDF** (solo autorizadas) e **ℹ️ detalle** (mensajes de ARCA, referencia, comprobante asociado).
- **Banner** con el estado de cada sociedad leído de `arca_config`: desactivada, PRUEBA (sin validez fiscal) o PRODUCCIÓN. Sin ninguna sociedad activa explica qué falta (certificado, secrets, `activo = true`; guía `guia_arca_facturacion.md`).
- **🔌 Probar conexión ARCA:** llama a la acción `estado` de `arca-facturacion` por sociedad activa y muestra el último comprobante A/B o el error.
- **+ Emitir factura:** sociedad, comprobante (**Factura A/B y Nota de Crédito A/B**; C no, porque SUDES y POINTERS son Responsables Inscriptos), fecha, concepto, receptor (CUIT → busca nombre y condición de IVA en `elearning_clientes`, `alumnos` y `proveedores`), ítems con neto y alícuota (21 / 10,5 / 27 / 0 / Exento) y total en vivo, referencia opcional (idempotencia: misma referencia = no se factura dos veces). Las condiciones de IVA del receptor se filtran según la letra (A: RI/monotributo; B: también exento, consumidor final, no categorizado). **Factura B a consumidor final sin CUIT** (DocTipo 99). **Nota de crédito:** exige el comprobante que anula. En **producción** pide confirmar «tiene validez fiscal» y manda `confirmar_produccion`. Si ARCA rechaza, muestra el motivo y la fila queda «Rechazada».
- **PDF** (jsPDF, A4): encabezado con razón social/domicilio/condición IVA/CUIT de `datos_fiscales_sociedad`, recuadro con la letra y el código (COD. 001/003/006/008), receptor, ítems, neto + IVA por alícuota + exento + total, **QR de ARCA dibujado vectorial** (se lee con jsQR) y CAE + vencimiento. En homologación lleva la marca de agua «PRUEBA - SIN VALIDEZ FISCAL» detrás del contenido. Se descarga solo al emitir.
- Probado con 29 controles sobre el código real (totales, filtros, validaciones, cuerpo enviado a la función en prueba/producción, B a consumidor final, nota de crédito, error de ARCA) y el PDF renderizado y revisado a ojo (factura y nota de crédito).
- **Sin ARCA real todavía:** falta el trámite del certificado (ver 13 Oct). Hasta entonces la pantalla se puede abrir pero «Emitir» avisa que la sociedad está desactivada.
- **Pendiente:** enganche con `sync-elearning` (`pago.aprobado` → emitir y devolver el PDF a la plataforma), asientos `devengado_venta`/`cobro_venta` por CUIT desde `facturas_emitidas`, Libro IVA Ventas, factura C / FCE MiPyME si hicieran falta, y anular una factura emitida desde el listado (hoy se hace con una nota de crédito a mano).

---

## 📌 Cierre de jornada — 13/15 Oct 2026 (retomar desde acá)

**Hecho (todo publicado, panel en v89):**
- **Facturación electrónica ARCA — base técnica:** edge function `arca-facturacion` (WSAA + WSFEv1) **ya deployada**, tablas `arca_config`/`arca_tokens`/`facturas_emitidas` creadas (SUDES y POINTERS cargadas en homologación, **desactivadas**), guía `guia_arca_facturacion.md` y **`Guia_certificado_ARCA.pdf`** (para quien tenga la clave fiscal; incluye los `.csr`). Los pedidos de certificado y las claves privadas de homologación están en `C:\Users\admin\arca_certs\` (**fuera de OneDrive; nunca subir las `.key`**).
- **Pantalla Contabilidad → Facturas emitidas** (listado, emisión A/B y NC A/B, PDF con QR, prueba de conexión). Falta el certificado para emitir de verdad.
- **Lectura sin IA:** VEP (pdf.js) y facturas de compra (QR de ARCA con jsQR); la IA queda como botón manual «gasta tokens».
- **Subida de archivos:** función `subir-archivo-storage` (respaldo cuando Storage rechaza por RLS) ya deployada; Valentina confirmó que el VEP funciona.
- **Cuotas de préstamos:** ✎ editar (medio/fecha/monto) y ↩ revertir el pago.
- **Libro Diario:** oculta anulados por defecto («Ver anulados»); `delComprobante` anula los asientos.
- **Limpieza de datos (con respaldo en `backups/`):** egreso de caja duplicado de San Lorenzo ($13.569,58 del 5/07) y pago huérfano de Aerolíneas (OP-202607-0741: caja + asiento anulado + OP). La factura 0060-00456816 de Aerolíneas quedó pendiente de pago; **OP-202607-8227 (San Lorenzo, Efectivo) se dejó como está** por decisión de Tomás.

**Pendiente de Tomás (en este orden):**
1. **Trámite del certificado de homologación de ARCA** (SUDES y POINTERS): pasar el PDF a quien tenga la clave fiscal → recibir los `.crt` → cargar secrets `ARCA_CERT_*`/`ARCA_KEY_*` en Supabase → `UPDATE arca_config SET activo=true` → «🔌 Probar conexión ARCA» en la pantalla.
2. Probar en pantalla: subir una factura real (QR), editar/revertir una cuota, cargar un VEP de Ganancias/IIBB/cargas sociales (si el tipo o el período no salen bien, mandar el PDF para ajustar `_vepParsearTexto`).
3. Los de antes: 🔄 Generar históricos, importar extractos jul/ago/sep (SUDES y POINTERS) y cerrar meses, renovar certificado MiPyME de SUDES (vence 31/10), categoría IIBB de los 46 proveedores, anticipos de IIBB jul/ago/sep, cambio de dominio (esperando la reunión de equipo).
4. Con Estela: comprobantes a emitir (A/B/NC, FCE MiPyME) y criterios provisorios de asientos (VEP, Echeq de terceros). Con Agustín: fecha de corte del plugin de Finnegans (**nunca facturar con los dos a la vez**).

**Pendiente de desarrollo (por prioridad):**
1. Asientos de ventas `devengado_venta`/`cobro_venta` por CUIT desde `facturas_emitidas` + control «ingresos» en el cierre de mes (Fase 3 contable).
2. ~~Enganche `pago.aprobado` → ARCA + email~~ ✅ Implementado (19 Oct 2026) — ver sección E-learning. **Redeploy pendiente de `sync-elearning`.**
3. Libro IVA Ventas desde `facturas_emitidas`.
4. Botón de corrección (editar/revertir) para **sueldos** y pagos de **VEP**; anular una factura emitida desde el listado.
5. Aplicar el QR de ARCA también en `whatsapp-agente`/`leer-factura` (hoy usan IA).
6. Cuenta en dólares/ICBC, rol `contable` + numeración Tango (esperando a Auren), partir Cash Flow + Ctrl+K, asientos de inversiones (Avantia), IIBB/SUSS en la OP.
7. **Módulo Productos** (pendiente de planificación, surgido 19 Oct 2026): catálogo unificado de lo que se vende — cursos presenciales, cursos digitales (sin clases), productos físicos (simuladores de sutura, etc.) y suscripciones. Cada producto debe poder parametrizarse para publicarse en la plataforma e-learning, tener control de stock (para físicos), código de producto de ARCA, precio y categoría de IVA. Antes de construirlo: definir el modelo de datos (¿una tabla `productos` central con tipo, o separado por dominio?), el flujo de publicación en e-learning (agregar a la API de Agustín), y la integración con `inscripciones`/`facturas_emitidas`.

---

## 📌 Cierre de jornada — 16 Oct 2026 (retomar el lunes, después de la reunión con los contadores)

**Facturación electrónica ARCA — POINTERS funcionando en homologación (panel v91):**
- Un solo certificado, a nombre del CUIL de Tomás (20420180552): WSASS crea el certificado siempre para el CUIT con el que se entra; la sociedad se indica en "Crear autorización a servicio" (CUIT representada). Alias `panelmetanoia`, vence 15/10/2028. Autorización `wsfe` creada para POINTERS (30716965852). Los pedidos de certificado por sociedad (`sudes_homo`, `pointers_homo`) ya no se usan.
- Archivos en `C:\Users\admin\arca_certs\` (fuera de OneDrive, **nunca subir las .key**): `tomas_homo.key/.csr/.crt` (pruebas) y `tomas_prod.key/.csr` (producción, alias `panelmetanoiaprod`, **falta el .crt**).
- Secrets `ARCA_CERT_POINTERS` / `ARCA_KEY_POINTERS` cargados; `arca_config` POINTERS `activo=true` en homologación. **SUDES sigue desactivada** (no se toca la facturación actual de SUDES hasta terminar con POINTERS). SUDES es con el CUIL de Valentina: ella adhiere WSASS para SUDES y se lo delega a Tomás (o lo hace ella); después alcanza con crear la autorización `wsfe` para 30716991179 y cargar `ARCA_CERT_SUDES`/`ARCA_KEY_SUDES` (el mismo certificado).
- Probado de punta a punta: "Probar conexión" OK, factura A y nota de crédito A emitidas con CAE de homologación; PDF con logo y QR conformes (Tomás).
- **Formulario de emisión mejorado:** buscador de clientes ya cargados (facturas anteriores, plataforma, proveedores, alumnos; se completa solo al escribir un CUIT conocido), productos del catálogo de Finnegans en los ítems (completan nombre e IVA; el código viaja en `items[].codigo_producto`), botón ＋ Nuevo producto (alta en `productos_finnegans`), y en la nota de crédito un desplegable con las facturas del cliente (completa tipo/punto de venta/número/fecha e ítems; marca "ya acreditado"). Pruebas: `test_fe.js` 29 + `test_fe2.js` 26.
- **El PDF se puede seguir editando en producción:** lo dibuja el panel (`feGenerarPDF`) con datos guardados; ARCA no aprueba la plantilla. Se regeneran con la plantilla vigente. Idea pendiente: guardar una copia del PDF al emitir para congelarlo.

**Para pasar POINTERS a producción (lo hace Tomás en ARCA):** (1) "Administración de Certificados Digitales" → pegar `tomas_prod.csr`, alias `panelmetanoiaprod`, bajar el `.crt`; (2) Administrador de Relaciones → relación con "Facturación Electrónica" para POINTERS; (3) "Administración de puntos de venta y domicilios" → punto de venta nuevo, sistema "RECE para aplicativo y web services", **distinto del de Finnegans**. Después: cargar secrets de producción (hoy la función lee un solo par por sociedad, `ARCA_CERT_<SOC>`: pasar a producción pisa el de pruebas; si se quiere probar en paralelo, hay que cambiar la función para leer secrets por ambiente, `_PROD`), poner `ambiente='produccion'` y `pto_vta` nuevo en `arca_config`, y emitir una factura chica real para verificar con el QR en el sitio de ARCA. En producción la emisión exige confirmación y el comprobante solo se anula con nota de crédito.

**A definir el lunes (con los contadores):** qué comprobantes se emiten (A/B/NC, Factura de Crédito MiPyME), cuándo se deja Finnegans para los servicios de POINTERS (nunca facturar lo mismo por los dos lados) y el criterio contable de las ventas.

**Próximo paso propuesto: cargar las facturas ya emitidas** (las que hizo Finnegans y las de la plataforma) en el panel para que las ventas queden en `facturas_emitidas` y alimenten el asiento `devengado_venta`/`cobro_venta`, el Libro IVA Ventas y el control de ingresos del cierre de mes. Fuente a decidir: el export "Mis Comprobantes Emitidos" de ARCA (trae CAE, receptor, importes por alícuota; se leería sin IA) o el export de ventas de Finnegans. Hay que distinguirlas de las emitidas por el panel (columna `origen`) y cuidar que no se dupliquen.

### 📥 Importar facturas emitidas desde ARCA (16 Oct 2026)
- Contabilidad → Facturas emitidas → **📥 Importar emitidas de ARCA**: se sube el Excel «Mis Comprobantes Emitidos» de cada sociedad (se detecta la sociedad por el CUIT del título). Vista previa con estado de cada fila (nueva / ya cargada / revisar) y, en las notas de crédito, la factura que anulan; se lee sin IA.
- Se guardan en `facturas_emitidas` como **producción**, `origen='arca_importado'`, estado autorizada, con CAE, QR (armado con el formato de ARCA), importes por alícuota e ítems genéricos por alícuota. **El export de ARCA no trae el detalle de ítems ni el vencimiento del CAE.** No duplica (sociedad + punto de venta + tipo + número). Fila con importes que no suman el total, moneda extranjera o rango de números: queda «revisar» y no se importa.
- La nota de crédito se asocia sola a la factura que anula si hay **una única** coincidencia (mismo receptor, misma letra, mismo importe, fecha anterior); queda marcada `inferido:true`.
- Nuevo filtro **Ambiente** en el listado (Pruebas y reales / Solo reales / Solo pruebas): los totales mezclaban las facturas de prueba con las reales.
- Probado con los 2 archivos reales (POINTERS 5 comprobantes por $60.706.868; SUDES 8, entre ellos la factura 81 de $37.625.055,66 a POINTERS y la nota de crédito 1 que la anula, y la factura B 0002-00000001 por $300.000 al 0%). `test_fe3.js`: 26 controles.
- **Dato clave:** Finnegans factura con el punto de venta **2** en las dos sociedades (POINTERS 193–197; SUDES 79–84 y B 1). El punto de venta nuevo del panel tiene que ser **distinto de 2**.
- **Pendiente:** importar los dos archivos desde el panel (los carga Tomás), y los asientos `devengado_venta`/`cobro_venta` + Libro IVA Ventas con el criterio de los contadores.

### 🧮 Ventas cargadas y contabilizadas (16 Oct 2026)
- Las 13 facturas del export de ARCA (POINTERS 5, SUDES 8) se cargaron directo en la base (script con service role) en `facturas_emitidas` (producción, `origen='arca_importado'`) y **cada una tiene su asiento `devengado_venta`** (origen `factura_emitida`, `facturas_emitidas.asiento_id` enlazado). 13 asientos, todos balanceados, ninguno anulado. Los ids quedaron en `backups/ventas_importadas_20261016.json` (para deshacer: `anulado=true` en los asientos y borrar las filas).
- **Criterio PROVISORIO (confirmar con la contadora el lunes):** Debe `1.1.02.002` Deudores por ventas de servicios (cuenta **nueva**, creada hoy bajo 1.1.02) / Haber Ingresos de la sociedad (SUDES `4.1.01.001`, POINTERS `4.2.01.001`) / Haber `2.1.03.001` IVA Débito Fiscal. La nota de crédito es el asiento invertido. Todo se imputa a la cuenta de ingresos de la sociedad (no distingue por producto).
- Resultado: ingresos netos SUDES $67.114.710,75 · POINTERS $50.170.965,29; IVA débito SUDES $14.031.089,26 · POINTERS $10.535.902,71. **Deudores por ventas quedó en $81,1M (SUDES) y $60,7M (POINTERS): no hay `cobro_venta` todavía**, así que el saldo está sobrestimado hasta asentar los cobros (cheques/transferencias de FENIX, etc.).
- Intercompany: las facturas de SUDES a POINTERS (81 por $37.625.055,66 anulada por la NC 1, y 82 por $20.545.800) cuentan como ingreso de SUDES; del lado de POINTERS la 82 figura como compra. Falta definir con la contadora si se tratan como operaciones vinculadas.
- **Panel (v93):** al **emitir** una factura en producción, o al **importar**, el panel genera solo el asiento de devengado (`feAsientoVenta`, `feLineasVenta`); botón **🧮 Contabilizar ventas** para las que queden sin asiento. Las de homologación (prueba) nunca generan asiento. Corregido de paso: PostgREST rechaza lotes con columnas distintas (`comprobante_asociado`/`qr_url` ahora siempre presentes). Pruebas `test_fe3.js` 27 controles.
- **Pendiente:** `cobro_venta` (conciliar cobros con el banco/echeq por cliente), control «ingresos» en el cierre de mes, Libro IVA Ventas, y la imputación por producto/curso.

---

## 📌 Cierre de jornada — 19 Oct 2026 (preparación de la reunión con Auren)

**Contexto:** Tomás va a presentarle a Auren el sistema para (a) mostrar que casi todo su circuito está automatizado, (b) renegociar el alcance y el costo (Finnegans + honorarios), y (c) llegar a un cierre mensual confiable. Se leyó el diagnóstico de Auren (`DIAGNOSTICO CONTABLE ACTUAL ND.pdf`, sept. 2026; la matriz de tareas está en el circuito 1.1–1.8) y se mapeó cada tarea contra el panel. **Los datos atrasados no importan: se prueban con Auren como piloto.**

**Deck para Auren:** artefacto privado «Metanoia SMX — Sistema de gestión contable» (13 láminas: focos del diagnóstico, circuito, pagos, banco, impuestos, ventas, contabilidad, lo que falta, lo que se pide a Auren, reparto de tareas, hoja de ruta, decisiones). Cada cifra sale de la base real. Compartirlo desde el menú Share.

**Construido hoy (panel v101):**
- **📦 Paquete Auren** (Impuestos → pestaña nueva): por sociedad y mes, Excel con *Resumen* (IVA débito, crédito, saldo técnico, retenciones), *Libro IVA Ventas* (con el concepto de cada factura, NC restan), *Libro IVA Compras* (con percepciones e IVA del extracto bancario, control por fila) y *Retenciones* (mes o quincena, total por régimen). Reemplaza el envío mensual de IVA y el quincenal de retenciones de la matriz de Auren (1.7). **Falta el TXT**: necesita un archivo de ejemplo de lo que hoy exportan de Finnegans (Libro IVA digital y SICORE); no se inventó el formato.
- **IVA débito desde las facturas emitidas reales:** la pestaña IVA ya no depende de la carga manual en los meses con ventas en producción (`getIngreso` usa `impVentasReales`; el débito usa el IVA real, no gravado × 21%). Los meses sin facturas siguen con la proyección manual.
- **Cobros de ventas** (`cobro_venta`): al cobrar en Cash Flow → Cobranzas poniendo el N° de factura emitida, se genera solo el asiento (Debe cuenta de destino / Haber `1.1.02.002`). En Facturas emitidas hay columna *Cobro* (saldo, descuenta notas de crédito), indicador *Por cobrar* y botón 🧮 para contabilizar un cobro ya cargado (solo asiento, sin tocar caja/banco). El cobrado de cada factura sale de sus asientos (`origen='factura_emitida_cobro'`): sin columnas nuevas.
- **Cobros históricos asentados** (6 asientos, `backups/cobros_historicos_20261019.json`, ignorado por git): los cheques de FENIX ya cobrados desde julio contra sus facturas (79, 83, 84 de SUDES; 195, 196, 197 de POINTERS; la 196 se vinculó por importe y fecha porque la cobranza no tenía N°). Los cobros de las facturas 78 y 192 (junio) no se asentaron: son del ejercicio anterior y van en la apertura. **Por cobrar hoy: SUDES $21.145.800,01 · POINTERS $706.868.**
- **⚖️ Balance y apertura** (Impuestos → pestaña nueva): *Balance general* por sociedad y fecha (solo asientos del ejercicio, que arranca el 1/7; Excel) y *Cargar apertura*: se sube el balance de sumas y saldos al 30/06 de Auren (Excel/CSV; Debe/Haber, Deudor/Acreedor o Saldo), se mapea cada cuenta a una del panel (sugerencia automática por código o nombre; se pueden crear cuentas nuevas) y se genera el asiento `apertura` (valida que balancee; avisa si ya hay uno). Cuentas de patrimonio neto creadas: `3.1.01.001` Capital social, `3.1.02.001` Reservas, `3.1.03.001` Resultados no asignados. **Tomás carga el balance de Auren cuando lo tenga y se arranca desde ahí.** Ojo: el «control de integridad» del balance siempre da cero (todo asiento balancea); lo que avisa que falta la apertura es que no exista ese asiento.
- Pruebas (node, contra la base real): `test_paq.js` 23, `test_cobros.js` 32, `test_apertura.js` 29 controles. (El entorno de jsdom del scratchpad quedó roto: las suites `test_fe*.js` no corren hasta reinstalarlo; los cambios de hoy no tocan ese código salvo `feAcreditado`/`feSaldoCobro`.)

**Estado verificado de la base (19 Oct):** 441 asientos activos, todos balanceados; 272 del ejercicio 2026/27; 0 asientos de apertura; 0 cierres de mes; 1 extracto bancario importado (POINTERS julio); 354 comprobantes de compra (198 cerrados al 30/06); 61 proveedores (11 revisados, 49 sin categoría de IIBB, 51 sin email); 13 facturas emitidas en producción importadas + 2 de prueba. Todas las edge functions críticas existen (401 sin sesión).

**Pendiente (por prioridad):**
1. **Pedirle a Auren un TXT de ejemplo** de IVA ventas/compras y de SICORE (retenciones) que hoy salen de Finnegans, y replicar el formato exacto.
2. **Tomás: cargar el balance al 30/06** (Balance y apertura → Cargar apertura), uno por sociedad.
3. Importar extractos jul/ago/sep (SUDES y POINTERS); correr 🔄 Generar históricos y `sql_fix_cuotas_banco.sql` (modificado, sin confirmar si se corrió); cerrar un mes piloto.
4. **Cobros desde el extracto:** cruzar solos los créditos del banco con facturas (hoy se asienta al cobrar o desde la factura).
5. **Asientos de inversiones** (aportes, rescates, rendimientos): `1.1.04.001` hoy recibe solo los cobros depositados en fondos.
6. Cuenta en dólares; rol `contable` de solo lectura (si Auren lo quiere); IVA de los cursos (¿21% o exento?: hoy 21% provisorio en `sync-elearning`); redeploy de `sync-elearning`; producción de ARCA (certificado `tomas_prod`, punto de venta distinto de 2) y SUDES (Valentina).
7. Primeros eventos reales de la plataforma: hoy llegaron 2 pagos *pendientes* ($800.000 y $90.000), sin factura todavía.

### 🧾 Recibos de cobro (20 Oct 2026)
**Pedido de Tomás:** al cobrar una factura hay que emitir un **recibo** y registrar el cobro; un recibo puede cancelar **varias facturas**. El cliente paga con efectivo, transferencia, cheque/Echeq o tarjeta; si es tarjeta/pasarela debería hacerse solo por API; si es cheque o cancelación de cuenta corriente, el cliente paga con **su orden de pago más el cheque, y la OP trae las retenciones**: el recibo registra los documentos con los que paga y las retenciones que nos practicó.
- **Facturas emitidas → pestaña «📄 Recibos de cobro»** (`feSetVista`, `renderRecibos`): lista de recibos y botón **＋ Nuevo recibo** (`recAbrir`). Se elige sociedad, fecha, **N° de OP del cliente**, cliente (solo los que tienen facturas pendientes), las **facturas que cancela** (con importe editable: puede ser parcial), los **valores recibidos** (efectivo, transferencia/depósito, cheque, Echeq) y las **retenciones sufridas** (Ganancias, IVA, IIBB, SUSS, con N° de certificado). **Valores + retenciones tienen que dar exactamente el total de las facturas** (`recValidar`), si no, no emite.
- **Asiento** (`cobro_venta`, origen `recibo`): Debe cada valor (efectivo → caja 1.1.01.001, transferencia → banco de la sociedad, cheque/Echeq → cartera 1.1.01.005) y cada retención sufrida (cuentas nuevas **1.1.03.005 Ganancias, .006 IVA, .007 IIBB, .008 SUSS**) / Haber Deudores por ventas 1.1.02.002 por el total.
- **Tesorería:** efectivo → `caja_movimientos`; transferencia → `banco_movimientos` pendiente de conciliar (el extracto la cruza); cheque/Echeq → **Cobranzas** pendiente con su fecha de cobro y `recibo_id`. Al «Cobrar» ese cheque se asienta el pasaje cartera → cuenta elegida (`recDepositoCheque`, tipo `ajuste`, origen `recibo_cheque`) y **no** un segundo cobro de venta.
- **Numeración propia por sociedad** `R-0001-00000001` («Recibo X», documento interno no válido como factura), PDF con logo y datos fiscales (facturas que cancela, valores, retenciones). **Anular** un recibo anula su asiento y borra los movimientos y cheques que creó (si el cheque ya se cobró, no deja). Si algo falla al emitir, **no queda nada a medias** (se borra el recibo y lo creado).
- Lo cobrado por recibo se suma al cobrado de cada factura (`feCargarCobros` lee `recibo_facturas`), así «Por cobrar» y el saldo por factura lo reflejan.
- ⚠️ **SQL a correr: `sql_recibos.sql`** (tablas `recibos` y `recibo_facturas`, columna `cf_cobranzas.recibo_id`). Sin eso la pestaña avisa que falta. Probado con 33 controles (`test_recibos.js`) + PDF revisado a ojo.
- **Pendiente:** (1) **tarjeta / pasarela por API** (Mercado Pago, Viumi): que `pago.aprobado` genere solo el recibo y el cobro, hoy `sync-elearning` solo emite la factura; (2) decidir con la contadora si conviene el **Recibo electrónico de ARCA** (tipos 4/9/15) en vez del interno; (3) saldo a favor del cliente si paga de más (hoy se exige que cierre justo); (4) cuenta corriente del cliente.

### ⚖️ Balances al 30/06/2026 cargados como apertura (20 Oct 2026)
- Se leyeron los balances auditados (RT 54, **moneda homogénea**) de SUDES (activo $309.882.223,42 · pasivo $251.616.005,57 · PN $58.266.217,85) y POINTERS ($256.236.656,77 · $217.688.746,02 · $38.547.910,75) desde la Nota 3 y los estados patrimoniales; ambos asientos cuadran al centavo con los totales del auditor.
- **Asientos `apertura` del 01/07/2026 generados** (29 líneas cada uno; ids en `sql_balances_ejercicio.sql`). Cuentas nuevas del plan: banco USD, anticipos de Ganancias, saldo a favor IIBB, bienes de cambio, amortizaciones y bienes de uso (muebles, instalaciones, equipos, rodados), ART a pagar, planes de pago AFIP/IIBB, anticipos de clientes (deuda en especie), cuentas particulares de socios (2.2.01.001–003), plan de ahorro a pagar, ajuste de capital. El resultado del ejercicio se incluyó dentro de Resultados no asignados (3.1.03.001).
- ⚠️ **Criterio a confirmar con Estela:** las cifras son reexpresadas por inflación, mientras que los asientos del panel desde 1/7 son nominales. Detalle PN: capital 100.000 + ajuste 3.407.901,28 (ambas sociedades).
- **Balances guardados:** PDF en bucket privado `balances-ejercicio` y pestaña «📚 Balances guardados» en Impuestos → Balance y apertura. **SQL a correr: `sql_balances_ejercicio.sql`** (tabla + policy + 2 filas).

### 🎯 Cheques de FENIX alineados con los balances (20 Oct 2026)
- Los balances al 30/06 traen **160M de cheques en cartera y 140M de anticipos de clientes por sociedad** (los cheques de FENIX de vto. 30/06 a 20/01/2027; 140M son adelantos de servicios futuros). Los 6 asientos `cobro_venta` históricos asentaban esos cheques como ingreso de caja contra Deudores, **duplicando** lo que la apertura ya traía.
- **Corregido** (script, ids en `backups/fenix_cartera_20261020.json`): cada cobro de factura FENIX (79/83/84 SUDES, 195/196/197 POINTERS) pasó a **Debe 2.1.07.001 Anticipos de clientes / Haber 1.1.02.002 Deudores** (se aplica el anticipo), y cada cheque cobrado desde el 1/7 (4 por sociedad, 80M) tiene su **depósito: Debe cuenta de destino / Haber 1.1.01.005 cartera** (tipo `ajuste`, origen `cheque_cartera_deposito`). Resultado: cartera y anticipos quedan en **$80M cada uno por sociedad** (los cheques de oct–ene), Deudores sin cambio (SUDES $21.145.800,01 · POINTERS $706.868).
- ⚠️ **Los cheques que faltan cobrar (oct, nov, dic, ene)** hay que tratarlos igual: al cobrarlos, depósito contra cartera y la factura contra Anticipos, no «cobro de venta» contra Deudores. Hoy `feCobroDesdeCashFlow` los asentaría contra Deudores (mal) — pendiente ajustar esa función para que, si hay anticipos de cliente en cartera, haga el depósito y la aplicación del anticipo. Los cheques de 120M del 30/03/2027 no estaban en la cartera al 30/06.

### 📑 Formatos TXT para María / Auren (20 Oct 2026)
- La contadora se llama **María** (María Estela). Pidió: **TXT para importar en ARCA el Libro IVA Compras y Ventas** y **TXT de SICORE – retenciones de Ganancias (SIAP)**. Diseños oficiales y reglas en `diseno_libro_iva_sicore.md`. Pendiente construir los generadores en el Paquete Auren (Libro IVA: layouts conocidos; SICORE: falta que María pase su formato de importación) y verificar las tablas de códigos en las Especificaciones de ARCA.

### 🔁 Reinvertir = aporte a la misma inversión (20 Oct 2026)
- **Reinvertir** (botón en inversiones rescatadas y casilla «Reinvertir» al rescatar total) ya no crea una inversión nueva: abre «Agregar capital» sobre **la misma inversión** y, al guardar, la **reactiva** (estado Activa, sin fecha de rescate) con un movimiento «Aporte de capital». Conserva nombre, objetivo, calificación de riesgo, plazo y entidad. Helper único `_invPatchAporte(inv,monto)`: capital acumulado + monto; el valor actual de una inversión rescatada arranca de 0 + monto.
- **Cobrar un eCheck/cheque en una inversión:** el selector de destino de Cobranzas ahora también lista las inversiones **rescatadas** («rescatada, se reactiva»); al cobrar, se reactivan igual que con Reinvertir (3 caminos: varias filas, una sola, agregar capital).
- Sin SQL ni funciones nuevas (panel v104).

### 📑 TXT del Libro IVA Digital para ARCA (20 Oct 2026)
- **Impuestos → Paquete Auren → «📑 TXT Libro IVA (ARCA)»** (`buildLibroIvaTxt`, `descargarLibroIvaTxt`): por sociedad y mes genera un ZIP con los 4 archivos oficiales (`LIBRO_IVA_DIGITAL_VENTAS_CBTE/ALICUOTAS`, `…COMPRAS_CBTE/ALICUOTAS`), más `LEEME.txt` y `AVISOS.txt`. Ancho fijo según el diseño de ARCA, ANSI (Latin-1), CRLF, mismo orden en cabecera y alícuotas. Códigos confirmados contra las tablas de ARCA (ver `diseno_libro_iva_sicore.md`).
- **Ventas:** facturas emitidas en producción del mes (las de prueba no entran); NC con importes positivos; B/A con su IVA; alícuota 0% → código de operación E (con aviso para revisar). **Compras:** por fecha de imputación; A/M con crédito fiscal y registros de alícuotas, **B/C con cantidad de alícuotas 0**; NC-A/B/C, ND; tipo `X` (no fiscal), sin CUIT o con número inválido **no se incluyen** y quedan en AVISOS. **No incluye** el IVA de comisiones del banco (no tiene comprobante; sigue en el Excel).
- Probado contra los datos reales de jul–oct (SUDES y POINTERS): 40 controles — largos exactos (266/62/325/84), cantidad de alícuotas = registros, IVA de ventas del TXT = IVA de las facturas. Pendiente: **importarlo una vez en ARCA con María** (en homologación del Libro o con un mes de prueba) para confirmar que lo acepta; SICORE sigue esperando el formato de importación de María.

### ✅ Cobro de los cheques de FENIX que estaban en cartera (20 Oct 2026)
- Los 8 cheques pendientes de oct/20, nov/20, dic/20 y ene/20 (4 por sociedad, $20M c/u) se marcaron en `cf_cobranzas.notas` con **`[EN CARTERA 30/06]`**: son parte de los 80M de «Valores en cartera» que quedan contra «Anticipos de clientes». Los de 120M del 30/03/2027 **no** llevan la marca (no estaban en la cartera al 30/06) y se cobran como siempre.
- **Cobrar** un cheque con esa marca (Cash Flow → Cobranzas) ahora llama a `feCobroChequeCartera`: (1) asiento de **depósito** Debe cuenta de destino / Haber 1.1.01.005 cartera (`ajuste`, origen `cheque_cartera_deposito`); (2) si en «Factura» se escribe el N° de la factura emitida que cancela, **aplica el anticipo**: Debe 2.1.07.001 / Haber Deudores. Sin factura, el anticipo queda abierto (aviso) y se aplica después desde Facturas emitidas → Contabilizar cobro eligiendo «Anticipos de clientes».
- Probado con 5 controles simulados (panel v106). Un cheque nuevo de cualquier cliente, sin la marca, sigue yendo contra Deudores.

### 🚀 POINTERS a producción en ARCA — preparación (20 Oct 2026)
- `arca-facturacion` ahora lee **secrets separados por ambiente**: homologación `ARCA_CERT_POINTERS`/`ARCA_KEY_POINTERS` (como hasta hoy) y **producción `ARCA_CERT_POINTERS_PROD`/`ARCA_KEY_POINTERS_PROD`** (el ticket de WSAA ya se cacheaba por ambiente). **Hay que redeployar la función** antes de pasar a producción.
- Pasos de Tomás (en ARCA): (1) Administración de Certificados Digitales → pegar `C:\Users\admin\arca_certs\tomas_prod.csr`, alias `panelmetanoiaprod` → bajar el `.crt` y guardarlo como `tomas_prod.crt`; (2) Administrador de Relaciones → autorizar el servicio «Facturación Electrónica» (wsfe) del alias de producción para **POINTERS**; (3) Administración de puntos de venta y domicilios → punto de venta nuevo (sistema «RECE para aplicativo y web services»), **distinto del 2** de Finnegans.
- Después (lo hace Claude): cargar los secrets `_PROD`, `UPDATE arca_config SET ambiente='produccion', pto_vta=<nuevo> WHERE sociedad='POINTERS'`, «Probar conexión» y una factura chica real verificada con el QR en ARCA. Las facturas de prueba (homologación) no generan asientos.

### 📑 Formatos de María: Libro IVA Compras calcado y SICORE (20 Oct 2026)
- María pasó sus archivos reales (Libro IVA Compras agosto POINTERS cabecera + alícuotas, y `Sicore_2026-06-01_2026-06-30.txt` + el PDF «Formatos de importación — Estándar Retenciones v9.0»).
- **Libro IVA Compras:** se comparó el TXT del panel contra el suyo, comprobante por comprobante. Ajustes para que sean idénticos: (1) la fecha del registro es la **fecha real del comprobante**, no la de imputación (la imputación solo elige el período); (2) todo lo que no es neto gravado/IVA/percepciones (impuestos internos, tasas, otros) se informa como **exento** y el comprobante lleva 2 registros de alícuota (0005 y 0003 en cero) con código de operación **E**; (3) sin exento, código de operación en blanco. Resultado: los 7 comprobantes en común coinciden campo a campo (queda 1 centavo de diferencia de total en uno).
- ⚠️ **El panel no tiene 19 de las 28 compras del libro de agosto de POINTERS** (San Lorenzo ×11, Magneto ×2, Banco Macro ×3, Aerolíneas, Autopistas, Rutas Sur, Triunfo, IPS…): hay que cargarlas (con el QR de ARCA) para que el TXT del panel salga completo. Además María no incluye la Factura C de Hellberg ($2.280.000), que el panel sí tiene. Dos comprobantes de agosto (Logística 36080 e IPS) están imputados a septiembre en el panel pero María los incluye en agosto: criterio a acordar.
- **SICORE:** nuevo botón **«📑 TXT SICORE (Ganancias)»** en Paquete Auren (`buildSicoreTxt`, `descargarSicoreTxt`): registro de 198 caracteres del formato v9.0, mes o quincena según el selector; código de comprobante 06 (orden de pago), impuesto 0217, operación 1, condición 01 (inscripto). **Verificado reproduciendo los 3 registros del archivo de junio de María idénticos byte a byte.** Salen las órdenes pagadas con retención del período; la condición «no inscripto» (02) no se distingue todavía.

## 🗓️ Plan de salida de Finnegans — acordado 20 Oct 2026 (objetivo: cierre de octubre con el panel, corte en noviembre)
**Prioridad absoluta:** que a fin de mes esté toda la información contable lista para presentar. Tomás trabaja fuerte hasta el 30/10, el 31 no está, y hay colchón hasta el 5/11. **Cero fallas**: todo se prueba contra datos reales y se compara con Finnegans antes de confiar.
- **Fase 1 (21–24/10) — datos completos (lo crítico).** Tomás: cargar los comprobantes recibidos de ARCA faltantes (Comprobantes → Importar de ARCA; **solo archivos desde el 01/07/2026**; el ejercicio anterior está cerrado) para **POINTERS: jul, sep, oct** y **SUDES: jul, ago, oct** (hoy en Descargas solo hay POINTERS ago y SUDES 9–18/sep; los demás archivos son de 2024/2025 y junio), importar los extractos de julio a octubre (en la base solo está julio) y correr «Generar históricos». Claude: comparar contra el libro de María mes por mes.
- **Fase 2 (22–27/10) — catálogo único de productos**, aditivo y apagado hasta validarlo (se prueba contra las 13 facturas y las compras existentes: tiene que dar idéntico). Hoy `productos_finnegans` tiene los 8 productos de venta (Cursos, Suscripción, Convenio, Capacitación, DIFCAM, SI, SI105, SI21) y 5 internos **sin IVA**: falta traer de Finnegans la configuración (alícuota, cuentas de compra/venta, tipo) — Tomás manda export o fotos.
- **Fase 3 (27–30/10) — validaciones tipo ERP y cierre piloto** con María y Marcos; importar los TXT de prueba en ARCA.
- **Punto de corte 25/10:** si el catálogo no está verde queda armado pero apagado y se activa en noviembre. **Octubre se cierra en paralelo con Finnegans; se corta Finnegans en noviembre.**
- **Demostración para los contadores (María y Marcos desconfían de la IA):** mostrar casos de prueba comparables, sin discurso: el libro IVA del panel contra el suyo, campo por campo (ya coincide en los 7 comprobantes de agosto POINTERS); lo que el panel lee de ARCA/QR/PDF es determinístico, sin IA. Idea: pantalla «Control contra ARCA» (comprobantes de ARCA vs panel, IVA vs libro, asientos balanceados) como informe para mostrar.
- Hallazgo del importador de recibidos: no soporta Recibo C, Liquidación A (63) ni Nota de Débito A (hay que cargarlos a mano).
- **Importador de «Mis Comprobantes Recibidos» más seguro (20 Oct, v108):** evita duplicados por CUIT + tipo + número (sin ceros, igual que antes) pero ahora compara contra la **base** (no contra la lista en memoria), **no importa nada anterior al inicio del ejercicio** (01/07) y muestra una **vista previa con confirmación** (nuevos por mes y monto, ya cargados, ejercicio cerrado, tipos no soportados) antes de escribir. Límite conocido: si un comprobante ya cargado tiene mal el CUIT, el tipo o el número, el importador no lo reconoce y lo duplicaría — revisar la vista previa.
- **Control de lo importado el 20 Oct (POINTERS 51 nuevos, SUDES 9):** contra los Excel de ARCA de julio–octubre **no falta ningún comprobante de tipo soportado** en ninguna de las dos sociedades. Se encontró y eliminó un **duplicado real**: Operadora de Estaciones de Servicios 06972-00045220 (POINTERS, $123.035,40, cargado dos veces; el de septiembre se borró con su asiento anulado; respaldo en `backups/duplicado_operadora_20261020.json`). Otros dos duplicados detectados son del ejercicio cerrado (Cencosud, El Avelino): no afectan. Se corrigió además el CUIT mal cargado de Jacaranda 0039-00052121 (33-61122668-**3** → -9) para que no se duplique.
- **Tique Factura A (81)** ahora se importa como Factura A (igual que María). **Siguen sin soportarse** y hay que tratarlos con cuidado: **Liquidación A (63)** del Banco Macro (IVA de comisiones: ya está asentado desde el extracto, **no cargarlos como compra** o se duplicaría el crédito fiscal; hay que decidir el criterio con María), **Recibo C (15)** de Hellberg (honorarios, a mano) y **Nota de Débito A (2)** de OSDE.
- **Ajuste del 20 Oct (Tomás): corte de la información contable al 30/09.** El **cierre piloto con María y Marcos es el de septiembre**; el extracto de octubre se importa en noviembre (junto con el cierre de octubre). Extractos a importar ahora: agosto y septiembre de SUDES y POINTERS (julio ya está). Los comprobantes de octubre ya cargados quedan como están.
- **Extractos (20 Oct, v110):** (1) el PDF original de los extractos, del certificado MiPyME y de los Echeq ahora se sube con respaldo por `subir-archivo-storage` cuando Storage rechaza el upload directo (RLS): helper `_subirStorage`. Los 3 extractos que habían quedado sin PDF (POINTERS sep, SUDES jul y ago) se adjuntaron a mano, verificando CUIT y período de cada archivo. (2) El cruce banco ↔ cuotas de préstamos acepta la **fecha de pago o la de vencimiento (±6 días)** y, como último intento, hasta **$10** de diferencia de centavos: antes las cuotas marcadas pagadas con fecha posterior no cruzaban. Quedan 3 débitos «PRESTAMOS REC» de POINTERS sin cuota ($917.639,34 · $914.460,24 · $911.179,14): probablemente un préstamo no cargado.
- Estado al 20/10 de los extractos de POINTERS jul–sep: contabilizados, saldos encadenados (31/7 → 1/8 → 1/9), asientos de gastos bancarios balanceados; pendientes de conciliar: remuneraciones (11M, sin cruce con Sueldos), préstamos, transferencias a terceros, impuestos AFIP, una transferencia propia y un rescate de fondo con diferencia de $228.

---

## 📌 Cierre de jornada — 20 Oct 2026 (retomar mañana)

**Hecho hoy (todo publicado, panel v110):**
- **Balances al 30/06** de SUDES y POINTERS cargados como **asiento de apertura** (cuadran con el auditor), PDFs guardados en el panel (pestaña «📚 Balances guardados») + 28 cuentas nuevas del plan.
- **Cheques de FENIX alineados** con los balances (cartera y anticipos de clientes) y cobro de los que faltan resuelto (`feCobroChequeCartera`).
- **Reinvertir** suma un aporte a la misma inversión; los cobros pueden acreditarse en inversiones rescatadas.
- **TXT para María:** Libro IVA Digital (ventas y compras) calcado a su archivo de agosto POINTERS, y **SICORE Ganancias** reproduciendo byte a byte su archivo de junio. Tablas de códigos confirmadas contra ARCA.
- **POINTERS facturando en producción en ARCA** (certificado, relación, punto de venta 3, secrets `_PROD`, función redeployada). Factura A 0003-00000001 de prueba constatada por ARCA y anulada con nota de crédito.
- **Plan de salida de Finnegans** acordado (sección «Plan de salida de Finnegans») con **corte contable al 30/09** y cierre piloto de septiembre con María y Marcos.
- **Comprobantes de ARCA** (julio–octubre, ambas sociedades) importados: no falta ningún tipo soportado; se eliminó un duplicado real (Operadora), se corrigió el CUIT de Jacaranda, el importador acepta Tique Factura A y muestra vista previa.
- **Extractos del Macro** importados: POINTERS jul–sep y SUDES jul–ago, con sus PDF adjuntos; el cruce con cuotas de préstamos mejorado.

**Pendiente (Tomás):**
1. **Extracto de SUDES de septiembre** (lo único que falta importar; octubre queda para noviembre).
2. Conciliar lo que quedó suelto: remuneraciones (11M), 3 débitos de préstamos de POINTERS ($917.639,34 · $914.460,24 · $911.179,14: ¿qué préstamo?), transferencias a terceros, impuestos de AFIP y el rescate de fondo con $228 de diferencia.
3. Correr «🔄 Generar históricos» (si no se corrió después de cargar todo) y revisar/dar OK a los comprobantes pendientes (el OK genera el IVA crédito).
4. Cargar a mano: Recibos C de Hellberg (SUDES y POINTERS) y Notas de Débito A de OSDE.
5. Mandar el export o fotos de los **productos de Finnegans** con su configuración (alícuota, cuentas de compra/venta, tipo) para el catálogo único.
6. Con María: criterio de las **Liquidaciones A del Banco Macro** (IVA de comisiones, hoy ya asentado desde el extracto: no cargarlas como compra), condición de inscripto/no inscripto de las retenciones de SICORE, fecha del comprobante vs imputación (Logística e IPS), IVA de los cursos (21% o exento) y qué vencimientos de septiembre hay que presentar. Agenda para la demostración del cierre piloto.

**Pendiente (Claude), por prioridad:**
1. Cuando esté SUDES septiembre: control completo de los extractos de ambas sociedades y comparación del Libro IVA del panel contra el de María, mes por mes.
2. **Catálogo único de productos** (Fase 2; punto de corte 25/10, aditivo y apagado hasta validarlo) y validaciones tipo ERP (Fase 3).
3. Pantalla «Control contra ARCA» para la demostración a los contadores.
4. Conciliar remuneraciones con Sueldos, y mejorar el cruce de transferencias y pagos.
5. Los de antes: enganche de la plataforma (`pago.aprobado` → factura y recibo automáticos), asientos de inversiones, cuenta en dólares, rol `contable`, Libro IVA con las liquidaciones del banco una vez definido el criterio.

### ✓ Revisión masiva de pendientes de ARCA (21 Oct 2026, v111)
- Comprobantes → **«✓ Revisar pendientes de ARCA»** (`revisarPendientesMasivo`, solo admin): toma los comprobantes `pendiente` importados de ARCA del ejercicio vigente y, tras una **vista previa con confirmación** (por sociedad y mes: cantidad, total e IVA crédito; excluidos por falta de CUIT o total en cero), los pasa a **revisado** y genera el **asiento de devengado** de cada uno (el mismo de «✓ OK»: gasto / IVA crédito fiscal / proveedores; no duplica si ya existe). No toca pagos ni cuenta corriente.
- Simulado contra la base antes de publicar: 67 comprobantes (POINTERS 58 + SUDES 9), 0 excluidos, 0 asientos desbalanceados, IVA crédito que se suma ≈ $7,31M (incluye la factura de Delec de SUDES, $6,53M).
- **Libro IVA TXT:** lo que ARCA no detalla (tasas, impuestos, conceptos no gravados) pasa a **exento** (igual que María) en vez de «no integra neto».

### 📚 Plan de cuentas propio por sociedad (22 Oct 2026, panel v112)
- **Pedido de los contadores** (María, audio del 22/10): el plan debe reflejar la realidad de cada empresa, respetando rubros y codificación; los nombres de las cuentas deben representar la actividad real. Sugirió, en ingresos/ventas, cuentas diferenciadas por tipo (**cursos, prácticas profesionales, pasantías**) más una genérica para ventas de servicios; el resto de los rubros sigue igual.
- **Hecho:** SQL `sql_plan_cuentas_unico_por_sociedad.sql` (código único por código + sociedad, corrido). Las 109 cuentas compartidas pasaron a SUDES y se crearon 109 copias para POINTERS (mismos códigos y jerarquía); 893 movimientos y 1 medio de POINTERS reapuntados. **Control: balance de sumas y saldos por sociedad y cuenta idéntico antes y después (92 pares, 1.619 movimientos, 0 diferencias).** Respaldo en `backups/plan_por_sociedad_20261022.json` (cuentas, medios, cuenta de cada movimiento y balance previo; ignorado por git si corresponde).
- **Código:** `getCuenta(codigo,soc)`, `getCuentaId(codigo,soc)` y `planDeSociedad(soc)`; `generarAsiento` resuelve cada cuenta por la sociedad del asiento (una cuenta sin sociedad sigue sirviendo a las dos). Plan de cuentas con selector de sociedad; apertura, cuentas faltantes y alta de cuenta de medios de pago trabajan dentro de la sociedad.
- **Cuentas de IVA por alícuota** creadas en cada sociedad: crédito `1.1.03.011/.012/.013` (21 / 10,5 / 27%) y débito `2.1.03.012/.013/.014`. **Todavía no se usan en los asientos** (siguen `1.1.03.001` y `2.1.03.001`).
- **Pendiente (siguiente paso):** (1) asiento de devengado de compras por renglón (neto 21 / 10,5 / 27 / exento / no gravado, IVA por alícuota, percepciones a su cuenta de crédito) con la cuenta de gasto del producto; (2) cuentas de ingresos por tipo (cursos, prácticas, pasantías) y su uso en `feLineasVenta`; (3) renombrar cuentas a la actividad real de cada sociedad; (4) regeneración retroactiva con vista previa, antes del cierre de septiembre.

### 🧾 SUDES facturando en producción + envío de facturas por mail (22 Oct 2026, panel v113)
- **SUDES en producción en ARCA:** certificado `panelsudesprod` (a nombre del CUIT de SUDES, vence 21/10/2028, creado desde la sesión de Valentina en «Administración de Certificados Digitales»), relación de Facturación Electrónica confirmada (F. 3283/E, vigencia 22/10/2026), **punto de venta 5** (RECE web services; el 2 es de Finnegans y el 3 de las suscripciones), secrets `ARCA_CERT_SUDES_PROD` / `ARCA_KEY_SUDES_PROD` cargados, `arca_config` SUDES en producción, activo, pto 5. «Probar conexión» OK. Archivos del certificado y la clave en `C:\Users\admin\arca_certs` (fuera de OneDrive): `sudes_prod.key` / `panelsudesprod_*.crt`; **borrar los `SECRET_ARCA_*.txt`**.
- **Envío por mail de facturas:** edge function nueva `enviar-factura` (SMTP de siempre; PDF adjunto; **copia interna a `OP_COPIA_EMAIL`, por defecto tlarran@metanoiasmx.com**). En «Emitir factura» hay campo de email (autocompleta desde la plataforma, proveedores, alumnos o facturas anteriores) y casilla «Enviar por mail al emitir»; en el listado, botón ✉️ por comprobante autorizado. **Requiere deployar `enviar-factura`** y, opcional, correr `sql_factura_email.sql` (columna `facturas_emitidas.receptor_email` para recordar el mail de cada cliente).
- Pendiente antes de la primera factura real de cursos: IVA de los cursos (21% o exento, con María), fecha de corte de Finnegans para SUDES y pasar el enganche `pago.aprobado` de `sync-elearning` a SUDES.

### 👥 Clientes + asientos de inversiones (22 Oct 2026, panel v114–v115)
- **Sección Clientes** (Contabilidad, junto a Facturas emitidas): maestro por CUIT (tablas `clientes` y `clientes_sociedad`, **correr `sql_clientes.sql`**), con la relación de cada sociedad por separado (condición de pago, notas), email, condición de IVA, si nos retiene Ganancias/IVA/IIBB/SUSS, ficha con cuenta corriente (facturas emitidas, saldo) y botón «Facturar». Pestaña **Inscriptos**: alumnos de los cursos, aparte; «Pasar a clientes» si tienen CUIT. Al emitir una factura se da de alta el cliente y la relación con la sociedad; el formulario de factura toma primero el maestro. Carga inicial: `cli_carga.js` (scratchpad) desde facturas reales y plataforma.
- **Pendiente (misma idea):** proveedores con un maestro único y relación separada por sociedad (`proveedor_sociedad`) y una subsección **Instructores** dentro de Proveedores.
- **Asientos de inversiones:** `invSyncAsientos()` asienta cada aporte/rescate de SUDES o POINTERS **desde el 01/10/2026** (aporte = Debe Inversiones / Haber banco o caja; rescate = Debe banco o caja / Haber Inversiones; idempotente, origen `inversion_mov`). Se dispara al registrar un rescate, un aporte, una transferencia a inversión y con «🔄 Generar históricos». Salta los cobros depositados en fondos (ya los asienta el cobro), el rescate de Delec (asentado como préstamo) y los rescates en eCheck (se revisan a mano).
- **Julio–septiembre NO se asienta solo** (decisión consciente): hay cheques depositados contados dos veces (el aporte del 02/07 y el depósito de cheque en cartera del 21/07) y la cuenta `1.1.04.001` no cuadra con el valor real (SUDES $76,7M contable vs $34,4M real; POINTERS saldo que quedaría negativo). Hay que **reconciliar contra el extracto del fondo (Rosario Valores / Avantia)**, que Tomás puede bajar completo (4 páginas por sociedad). Y falta reconocer el **rendimiento** de los fondos: asiento de valuación al cierre de cada mes (Debe/Haber `1.1.04.001` contra una cuenta de resultados financieros, a crear) comparando el saldo contable con el valor real de la cartera.

### 🧾 Echeq propios de jul–oct registrados + Delec + extractos del fondo (23 Oct 2026)
- **Cargados desde el listado de cheques emitidos del Macro** (script con respaldo en `backups/echeq_registro_20261023.json`): POINTERS — CPCE 0064-00006626 ($1.070.000) con 3 Echeq (69668067 y 69668103 debitados, 69668155 activo vence 07/11) y Promec 00002-00005467 ($350.900) con el 69098630 (debitado); SUDES — CPCE 0064-00006547 ($1.340.000) con 3 Echeq (69582811 y 69582855 debitados, 69582889 activo vence 07/11) + transferencia de $58.000 del 07/09 (el CPCE había informado mal el costo). Las 4 facturas quedaron pagadas, con asiento de pago (Debe Proveedores / Haber `2.1.01.002` Echeq pendientes) y de débito (Debe `2.1.01.002` / Haber banco) y los movimientos del extracto conciliados (CHEQUE CANJE INTERNO y PAGO DE CHEQUE DE CAMARA). Diferencia de $0,01 en SUDES por redondeo de los Echeq.
- **No son pagos:** Echeq SASIM 69646772 por $4,8M (**caducado**, no reclamable) y Echeq CPCE 69556339 por $1.282.000 (**anulado**, el banco no lo aceptó y se reemplazó por los tres menores). Los listados del home banking (XLS) no traen el ID del Echeq: `id_cheque` queda vacío.
- **Pendiente:** el Echeq de $4.800.000 sacado del fondo Avantia de SUDES el 11/09 (ID EZ8NPPDYEJ4N4KV): a quién se le pagó (SASIM, sin factura ni proveedor cargados; ¿cuota o anticipo?). El Echeq de $2.280.000 de POINTERS del 27/08 (ID GOW9MW87OWQ2EXD) pagó la factura C de Hellberg 0002-00000406 ($2.280.000), que sigue pendiente: falta el PDF del Echeq para registrarlo. Los Echeq que vencen en octubre se concilian al importar el extracto de octubre.
- **Extractos del fondo (Rosario Valores / Avantia, cuentas 401000462 SUDES y 401000463 POINTERS):** las extracciones de jul–sep coinciden al centavo con los créditos «ROSARIO VALORE» del Macro (SUDES $59.021.679,24; POINTERS $38.800.934,66). El rescate de POINTERS del 04/09 fue de $426.934,66 (el panel tenía $426.707). Conciliación contable de inversiones jul–sep pendiente (ver sección anterior): se hará desde el banco.
- **Delec / préstamo POINTERS→SUDES:** la OP P-0000-00000002 (Finnegans, 07/07) está cargada en el panel con la retención de Ganancias régimen 78 ($617.420,92) y un anticipo a Delec de $617.470,92; el Echeq 18018372 de Rosario Valores (emitido contra la cuenta de POINTERS el 07/07 por $37.625.055,66) está registrado como préstamo entre sociedades (cuentas `2.1.02.002` en SUDES y `1.1.07.001` en POINTERS). Respaldos en `backups/delec_op_20261022_*.json`.

### 📎 Anticipo descontado en la orden de pago (23 Oct 2026, panel v116)
- **Motivo:** Delec facturó de nuevo (A 0003-00000131, $12.940.950, SUDES) y la OP no tenía en cuenta el anticipo abierto de $617.470,92. Ahora, al generar la orden, si el proveedor (mismo CUIT y sociedad) tiene un anticipo abierto aparece «📎 Anticipo abierto»: tildando «Descontarlo de esta orden» el neto a pagar baja por ese importe (default: todo el saldo, sin pasar el neto).
- **Contabilidad:** al pagar la orden el asiento acredita `1.1.05.001` Anticipos a proveedores (Debe Proveedores por el bruto / Haber banco por lo transferido, retención y anticipo) y el anticipo registra la aplicación en `recibos` (`tipo:"factura"`, N° de la OP, asiento) y sube `monto_aplicado`; si se consume todo pasa a `cancelado`. El PDF de la OP muestra «(−) Anticipo ya pagado al proveedor». El control de cierre de mes (1.1.05.001) lo cuenta como aplicación.
- ⚠️ **SQL a correr: `sql_op_anticipo.sql`** (`ordenes_pago.anticipo_aplicado` y `anticipo_id`). Sin eso el bloque se ve pero avisa que falta el SQL. Probado el asiento (balanceado, con y sin anticipo).
- Límite conocido: un anticipo por orden (el más antiguo); no se puede descontar todo el neto; anular una orden pagada no está disponible (hoy solo se anulan las pendientes, así que el anticipo no se toca hasta pagar).

### 🧾 Orden de pago, recibo de la UNT y lector de recibos (24 Oct 2026, panel v120)
- **OP de Delec:** la OP-202610-4506 (sin pagar) se borró y se vuelve a generar. La retención de Ganancias es **régimen 78, alícuota 2% con mínimo no imponible de $224.000 mensual** (confirmado por los contadores): la OP y el certificado muestran 2% y el mínimo, no el 1,96% efectivo (`_opTasaNominal`). El régimen se precarga con el último aplicado al mismo CUIT; el CBU destino, con el de su última orden.
- **Modal de la OP:** había un `</div>` de más que lo desarmaba; arreglado y con scroll propio. Al elegir el medio de pago aparece un recuadro con la cuenta de origen (banco, CBU, titular). El PDF ya no usa «−» ni «×» (la fuente no los tiene).
- **Recibo de la UNT** (C 0087-00088300, 14/10/2026, $3.680.000, exento) cargado contra el anticipo; asiento Debe `5.2.08.001 Capacitación docente y convenios universitarios` (cuenta nueva en SUDES y POINTERS) / Haber `1.1.05.001`. PDF guardado en `extractos-bancarios/recibos-proveedores/`. Respaldo: `backups/unt_recibo_20261024.json`.
- **Lector de recibos:** en Anticipos → Cargar recibo se sube el PDF/foto (se guarda junto al recibo) y el botón «✨ Completar con IA (gasta tokens)» completa número, fecha e importe y avisa si el CUIT o la sociedad no coinciden. Usa `leer-factura` con `tipo:"recibo"` y `archivo_base64`; **redeployada el 24/10**. No hay lector gratuito posible: los escaneos no traen texto.

### 🗓️ TEMAS PARA LA REUNIÓN CON MARÍA — BORRAR ESTA SECCIÓN DESPUÉS DE LA REUNIÓN (pedido de Tomás, 24 Oct 2026)
1. **Certificado de retención de Ganancias:** hoy el panel genera una constancia propia (`generarPDFCertificadoRetencion`), numerada `RET-<N° de OP>` salvo que se cargue el «N° comprobante de retención (SIAM)». ¿Vale ese certificado o hay que usar el comprobante que emite SICORE al declarar? ¿Qué datos, numeración correlativa y firma exige? Si es el de SICORE: TXT del panel → María lo importa y presenta → se carga el número en la OP → el certificado sale con ese número.
2. **Anticipo de Delec** ($617.470,92) descontado en la OP: confirmar el tratamiento (Debe Proveedores / Haber Anticipos a proveedores).
3. **Recibo de la UNT** (exento): confirmar la cuenta `5.2.08.001` y que no genera IVA.
4. Los criterios pendientes ya anotados arriba: liquidaciones A del Banco Macro (IVA de comisiones), condición inscripto/no inscripto en SICORE, fecha del comprobante vs imputación (Logística, IPS), IVA de los cursos (21% o exento), cuentas de ingresos por tipo, asiento de compras por renglón.
5. ✅ **Ya respondido por María (26 Oct 2026) — pasar a la sección de retención RG 830 al borrar esta:** el hecho imponible de la retención se genera **en el momento del pago**, sin importar la fecha de la factura ni el nacimiento de la deuda. Según el régimen rigen o no mínimos no imponibles **mensuales**, y la alícuota también varía por régimen. Es lo que ya hace el panel (acumula los pagos del mes calendario al mismo CUIT y régimen). Caso Oscar Farah: pago del 01/10 (base $600.000, retenido $59.310) + pago de la factura 0004-00001667 (base $600.000) → a retener $164.400, neto $561.600. **María confirmó que el cálculo está bien** (26 Oct) y coincide con el simulador de ARCA (con «pagos anteriores en el mes»: imponible $1.040.000, total $223.710, a retener $164.400).
**Al terminar la reunión: eliminar esta sección y el archivo de memoria `project_agenda_reunion_maria.md` (con su línea en MEMORY.md), pasando lo resuelto a la sección que corresponda.**

### 🧮 Devengados por renglón: compras y ventas (26 Oct 2026, panel v124–v125)
- **Compras** (`_lineasDevengado`): cada tramo de neto va a la cuenta de gasto del rubro de su producto (`productos_finnegans.cuenta_gasto`; sin producto 5.2.01.001), el IVA a su alícuota (`1.1.03.011` 21% / `.012` 10,5% / `.013` 27%), percepciones de IVA a `1.1.03.003`, percepciones de IIBB a `1.1.03.014` (cuenta nueva) y impuestos internos / otros cargos a `5.4.01.004`; Proveedores por el total. Sin desglose de neto, el asiento simple de siempre. Probado contra las 199 facturas del ejercicio: todas balanceadas, Proveedores e IVA crédito total sin cambios.
- **Ventas** (`feLineasVenta`): el IVA débito va a `2.1.03.012` (21%) / `.013` (10,5%) / `.014` (27%) según `facturas_emitidas.alicuotas`; otras alícuotas o si no cierra con el IVA, a `2.1.03.001`. Probado contra las 18 facturas emitidas en producción.
- **🔁 Regenerar devengados** (Impuestos → Libro Diario, solo admin): compara cada asiento de devengado del ejercicio (compras y ventas) contra el que saldría hoy, muestra una vista previa por cuenta (antes / después) y regenera solo los que cambian. Controla que Proveedores / Deudores y el IVA total no varíen; el asiento anterior queda anulado (reversible). Cierre de mes y estado del ejercicio ya suman las cuentas de IVA por alícuota.
- **Pendiente:** ingresos de ventas por tipo (cursos / prácticas / pasantías, pedido de María) según el producto de cada ítem, y que las facturas de compra sin producto asignado dejen de caer en 5.2.01.001.


### 📦 Paquete Auren: Libro IVA Compras y Ventas por separado, en TXT y en Excel formato Finnegans (2 Nov 2026, v132)
- **Pedido de Tomás:** para mandar el cierre de mes a Auren no se podía elegir entre IVA compras e IVA ventas (el TXT bajaba ventas y compras juntas en un ZIP) y no había Excel del Libro IVA en el formato que mandaba Finnegans (`LIBRO IVA COMPRAS AGOSTO POINTERS.xlsx` y `LIBRO ALICUOTAS COMPRAS AGOSTO POINTERS.xlsx`, una columna por campo, todo como texto).
- **Impuestos → Paquete Auren** ahora tiene tres bloques: **🛒 Libro IVA Compras** y **🧾 Libro IVA Ventas**, cada uno con **📊 Excel** (hoja de comprobantes + hoja de alícuotas, con los mismos nombres de columna que Finnegans; primera columna «Error»/«Vacia») y **📑 TXT ARCA** (ZIP con `LIBRO IVA <LADO> <SOC> <MES>.txt` y `LIBRO ALICUOTAS <LADO> …txt`, más AVISOS.txt si hay); y **✂️ Retenciones de Ganancias (SICORE)** con **📊 Excel** y **📑 TXT SICORE**. El Excel se arma cortando el TXT (`LIVA_CAMPOS`, `lvTxtAFilas`): dice exactamente lo mismo. El botón principal pasó a llamarse «📥 Resumen para Auren (Excel)» (la planilla de control de siempre).
- **El mes por defecto es el anterior** (`_paqMesDefault`): el paquete es del mes que se cierra.
- No había ningún error en la descarga: el Excel del 2/11 11:05 (SUDES 2026-10) bajó bien; el problema era de formato y de separación.
- Probado contra la base real (jul–oct, ambas sociedades): 58 controles (anchos 325/84/266/62, encabezados idénticos a los de Finnegans, unir las columnas devuelve el TXT exacto, ceros a la izquierda conservados al releer el Excel).
- Comparación agosto POINTERS (compras) panel vs Finnegans: de 28 comprobantes de María, 23 están en el panel; 12 idénticos byte a byte y 11 difieren solo en la razón social (el panel usa el nombre del maestro de proveedores; Finnegans el de ARCA) o en 1 centavo. Faltan en el panel las 3 liquidaciones del Banco Macro (criterio pendiente con María), Logística 36080 e IPS (imputadas a septiembre). El panel suma 9 que María no tiene (Jacaranda ×5, Hellberg C, SUDES SAS ×3): revisar con María si van en agosto.

### ✉️ Enviar todo a Auren por mail + SICORE corregido para ARCA (2 Nov 2026, v133)
- **Paquete Auren → «✉️ Enviar todo a Auren (SOCIEDAD)»**: un mail por sociedad con todos los archivos del período y la descripción de cada uno: Resumen para Auren (Excel), Libro IVA Compras y Ventas (Excel formato Finnegans + los 2 TXT de ARCA de cada uno) y Retenciones de Ganancias (Excel + TXT SICORE). Ventana previa: email de Auren (se recuerda en el navegador, `localStorage paq_auren_para`), tildar/destildar archivos, resumen de números, **avisos para revisar (no van en el mail)** y un mensaje opcional. Los archivos son los mismos que bajan los botones (`paqDocumentos`, `_paqDocBase64`). Se omiten los libros sin comprobantes y SICORE si no hubo retenciones.
- **Copia fija a tlarran@ y vlarran@metanoiasmx.com** (se cambia con el secret `AUREN_COPIA_EMAILS`; no duplica si alguno está en «Para»); si Auren responde, la respuesta les llega a los dos (`replyTo` = las dos copias).
- Edge function nueva **`enviar-paquete-auren`** (solo admin, valida el rol en `usuarios`; hasta 5 destinatarios, 15 archivos y 15 MB; SMTP de siempre). **Hay que deployarla** en Supabase (pegar `supabase/functions/enviar-paquete-auren/index.ts`). Probada con Deno y mocks: 16 controles.
- **SICORE corregido** con lo que pidió María (comparó contra el TXT que ARCA sí acepta, SICORE_MENSUAL_OCTUBRE): decimales con **punto**, % de exclusión `000.00`, fecha del boletín `00/00/0000`, N° de certificado original en **ceros** y relleno final todo con **espacios** (el «0» de acrecentamiento ya no va). Largo 198. Probado: 74 controles con datos reales. **Lo que sigue igual a propósito:** el N° de comprobante es el de nuestra orden de pago (`OP-202610-3811` → `0000002026103811`; el archivo que ARCA tomó traía el N° corto de la OP de Finnegans, ej. 29): es un número válido de 16 dígitos y no debería rechazarse; si ARCA lo objeta, se cambia. La fecha es la de pago de la orden (María revisa si correspondía el 27/10 o el 29/10).
- **Libro IVA Compras — facturas C (2 Nov 2026, v134, corrección de María):** comparó el libro de octubre de SUDES contra Finnegans (17 comprobantes, mismo neto e IVA). Las clase C (factura/ND/NC de monotributistas: 011/012/013) ahora salen con **solo el importe total, cantidad de alícuotas 0, código de operación «A» y todo lo demás en cero** (antes: código en blanco y el total como exento). Sin registros de alícuotas, como antes. Probado contra jul–oct de las dos sociedades: 22 comprobantes C cambian solo en eso y los otros 189 quedan idénticos (482 controles). No hay compras clase B cargadas: si aparecen, confirmar con María si llevan la misma regla.
- `enviar-paquete-auren` deployada el 2/11/2026 (responde 401 sin sesión).
- **Lector de facturas con IA sin crédito (2 Nov 2026, resuelto):** `leer-factura` buscaba primero el secret en minúscula `anthropic_api_key` (clave vieja de la organización, sin crédito) y recién después `ANTHROPIC_API_KEY` (la clave con crédito que usan todos los demás agentes). Tomás borró el secret en minúscula y volvió a andar. El código ahora prefiere `ANTHROPIC_API_KEY` (commit 7c78a4e); redeployar `leer-factura` cuando se pueda. De paso se restauró desde git el `index.ts` local de `leer-factura`, que había quedado vacío por un tipeo accidental.


---

## 📌 Avance del 2 Nov 2026 — cierre de septiembre: conciliación de transferencias y pagos (SUDES / POINTERS)

**Hecho (todo con respaldo en `backups/`, para deshacer: `anulado=true` en los asientos y borrar lo creado):**
- **Facturas anteriores al 01/07** que figuraban pendientes en Dashboard / Centro de Control: 27 (26 POINTERS, 1 SUDES, ≈ $5,3M) pasadas a `cerrado` (`facturas_pre_julio_a_cerrado_20261102.json`).
- **SICORE:** a pedido de María las fechas del TXT/Excel son las de Finnegans: Auren (POINTERS) 05/10 y Farah (SUDES) 27/10; se corrigió `ordenes_pago.fecha_pago` y la fecha del asiento (`fechas_sicore_20261102.json`).
- **Caja Socio:** se probó un medio por socio y se dejó el original «Aporte Socios» con selector de socio (los 8 «Caja Socio …» quedan desactivados). `_poblarSelectSocios(sel,medioNombre)` fija el socio si el medio es «Caja Socio <nombre>» (panel v135).
- **Argenpymes SGR** (comisión de garantía, préstamo CFI Mujeres): factura A 00004-00024012 (26/06, $1.122.164,36, sin IVA = exenta) cargada a mano, imputada a 08/07, pagada con cheque 68030266 el 03/08; línea del banco conciliada. Gasto en 5.3.01.002 (criterio provisorio).
- **Bocana Valores** (15/07, $1.114.156,45): OP P-0000-00000004 de Finnegans cargada (PAGO-8, régimen 94, retención $17.359,34, base $935.137,02, `fecha_pago` 14/07); el asiento de pago se corrigió para separar la retención (2.1.03.002).
- **Retiros de socios 13/07 (SUDES):** Mario $3,5M (2.2.01.001), Tomás $3M (2.2.01.003), Amparo $3M (2.2.01.002); Debe cuenta particular / Haber Banco. Hay otra transferencia de $3.000.121 a CUIT de Tomás (13/07) que no se asentó.
- **Banco ↔ Caja (SUDES, 22/07 -8M, 23/07 +6M, 24/07 -15,05M):** estaban conciliados con el movimiento del panel pero sin asiento; ahora Debe/Haber Caja ↔ Banco. El cambio de $15,05M a USD sigue sin asiento (falta cuenta en dólares).
- **OSDE 06/07 ($1.265.948,01)** = factura de mayo 0079-00356725 (cerrada, no estaba en el balance). Asiento de ajuste al 01/07 (Debe 3.1.03.001 Resultados no asignados / Haber Proveedores) que cancela el pago ya asentado. La ND de $32.057,50 se pagó el 13/08 con la factura de julio.
- **UNT 10/08:** dos transferencias de $3.600.000 asentadas como **anticipos abiertos** (sin factura ni recibo todavía; Tomás los busca): 2 OP sin factura + asiento Debe 1.1.05.001 / Haber Banco + 2 filas en `anticipos_proveedores`.
- **13/08 SUDES:** Farah $666.690 (Fact. A 0004-00001619, OP-202608-1486, retención $59.310, régimen 119) y Auren $3.809.343,40 (Fact. A 00001-00001000, OP-202608-4122, retención $62.656,60, régimen 94). Los N° de OP los generó el panel, no son los de Finnegans; `fecha_pago` = fecha del banco.
- **Excel de conciliación:** `banco_sudes_actualizado_2nov_noche.xlsx` (17 filas sin asiento) y `banco_pointers_actualizado_2nov_noche.xlsx` (11). Se generan con un script que lee `banco_movimientos` (las filas con `asiento_id` ya no figuran).
- **Roles de base para colaboradores:** `sql_roles_colaboradores.sql` preparado (lector / datos / facturas, con auditoría en `auditoria_colaboradores`). **NO se corrió**: el equipo decidió dejarlo para más adelante. Sin correrlo no cambia nada.

**Pendiente (sigue en la lista del 30 Oct; retomar mañana):**
- SUDES sin asiento: transferencias a socios por CUIT (Mario 14/08 $3M, 21/08 $2M, 25/09 $1,35M; Valentina 27/08 $760.000, 31/08 $175.000, 01/09 $480.000; Tomás 28/09 $202.169,22), 13/08 $4,8M y $0,5M, 04/09 $3M y 23/09 $0,1M (entre cuentas propias), seguros OPCION, débitos AFIP/Rentas sin VEP (13/07 $139.171,47, 18/08 $25.167,90, 16/09 $222.060,76) y los de POINTERS (préstamos, Finnegans, transferencias a Amparo/Tomás, AFIP $182.390,56).
- Con María: criterio de Argenpymes (cuenta de gasto, IVA), ajuste OSDE contra Resultados no asignados, retención a Farah en julio (factura de $726.000 pagada sin retención), Proveedores = 0 en la apertura, cargas sociales en los débitos AFIP del 13/07.
- Recibo / factura de la UNT para cancelar los dos anticipos de $3,6M.


---

## 📌 Avance del 3 al 5 Nov 2026 — caja, honorarios, tarjetas, dólares

**Panel publicado (sw.js v137–v138):** desmarcar o re-registrar un pago de sueldo anula su asiento (antes quedaban asientos huérfanos); números de orden de pago correlativos por mes (`_nuevoNumeroOP`: los viejos `OP-AAAAMM-<ms>` podían repetirse); planes de ARCA a nombre de socios (autónomos) se asientan en `1.1.05.004` (v136).

**Datos (todo con respaldo en `backups/`):**
- **Caja:** limpiados los egresos erróneos del panel (Bocana ×2, Signal, Ataco, IPS, Corralón, retiro socios, Cima); saldo inicial del balance cargado (SUDES $56.300, POINTERS $480.029,70); 11 retiros banco→caja (SUDES $14,75M, POINTERS $5,85M); compra de U$S 10.000 (24/07) asentada con `1.1.01.007 Caja USD`. La extracción de préstamos **sigue pasando por caja** (préstamo → caja → inversiones).
- **Cheques Fenix:** son dos por sociedad: el de junio (vto 30/06) se depositó en Avantia el **02/07**; el de julio (vto 20/07) el 21/07. SUDES: el aporte de $20M del 13/07 y el depósito del cheque del 21/07 no cierran contra Inversiones (pendiente, ver extracto del fondo).
- **Honorarios (Cima, Daniela, Florencia, Oscar Farah):** un devengado + un pago por factura; anulados 15 asientos de sueldo duplicados y registrados 6 pagos de facturas. Factura Cima 0004-00000209 corregida a $550.000. Quedan sueldos solo de Mario y Valentina (Valentina nov: $2,5M banco + $0,5M anticipo, 30/10).
- **Banco ↔ préstamos:** todas las líneas «PRESTAMOS REC» y cuotas de SUDES/POINTERS enlazadas con su asiento; cuotas corregidas de fecha; asientos de las cuotas del préstamo de $1,25M balanceados.
- **Tarjetas:** resúmenes de SUDES (jul–oct) y POINTERS (jul–oct) cargados. **Pago doble de la Visa el 01/09** (dos débitos de $694.280,16): el segundo se asentó como saldo a favor con la tarjeta. 7 facturas pagadas con la Visa regularizadas ($382.909,01). Duplicado pendiente de borrar: factura Productos Químicos 0053-00003796 cargada dos veces.
- **Dólares:** tabla `banco_usd_movimientos` (SQL `sql_banco_usd_movimientos.sql`), columnas `moneda/tc/importe_ars` en `banco_movimientos`, tabla `cotizaciones_usd` (BNA/BCRA, jun–nov); extracto USD de SUDES jul–sep importado (U$S 64,27 al 30/09); cuenta puente `1.1.01.008 Compra de dólares en tránsito`; cuenta `5.3.03.001 Diferencias de cambio`. Criterio (opción B, a confirmar con María): consumos y salidas en dólares al **BNA vendedor del día hábil anterior**, diferencia a Diferencias de cambio; el IVA de Anthropic **no se registra** (María: «solo el gasto»); la compra de dólares **no debe pasar por socios** (María).
- **Ajustes de apertura a consultar con María:** U$S 145 de la tarjeta de junio (contra resultados anteriores, $217.500) y valuación de la cuenta en dólares (de $149,82 a $224.730).
- **Reporte de deuda para Bocana Valores:** `Reporte_deuda_SUDES_03nov2026.xlsx` y `Reporte_deuda_POINTERS_03nov2026.xlsx` (préstamos y planes, sin vehículos, socios, vinculadas ni impuestos).
- **Roles de base para colaboradores:** `sql_roles_colaboradores.sql` preparado, **no corrido**.

**Pendiente (retomar mañana):**
- Importar los extractos de **octubre** (SUDES y POINTERS): pagos de tarjeta de octubre (SUDES $1.447.421,94 + U$S 20; POINTERS $83.388,16), cuotas de préstamos de octubre, Echeq que vencen en octubre.
- **U$S 300 del 03/08:** la cuenta puente tiene $453.000 a favor; Tomás verifica si la transferencia de $500.000 del 13/08 (hoy retiro a caja) fue la compra; si es así, sacar $453.000 de caja hacia la puente.
- Lector sin IA de invoice/recibo de Anthropic (hay muestras: `Invoice-KORDNRE5-0009.pdf`, `Receipt-2162-1975-6599.pdf`) y botón de importación de la cuenta en dólares desde el panel (hoy lo hizo un script).
- Respuestas de María: diferencia de cambio (A o B), percepción RG 5617, ajustes de apertura en dólares, impuestos AFIP/Rentas sin VEP (SUDES $139.171,47 y $25.167,90; POINTERS $182.390,56).
- Consumos sin comprobante de la Visa (EDESA, Viumi, cuotas Personal): regularizar con facturas.


---

## 📌 Avance del 6 Nov 2026 — caja cerrada, préstamos reclasificados, dólares

**Decisiones de Tomás (consultadas con María):** diferencia de cambio = **opción B** (BNA vendedor del día hábil anterior; la diferencia a 5.3.03.001); IVA de Anthropic: solo gasto; Proveedores = 0 en la apertura (el balance dice eso); Argenpymes contra Proveedores; OSDE y OPCION contra Resultados no asignados (ya asentados al 01/07: $1.265.948,01 y $78.820,28); retención a Farah de julio: sin acción; **IVA de los cursos: 21%, salvo contrato con el Ministerio (MSP) que sale exento** (hoy `sync-elearning` factura al 21%; el convenio exento se emite a mano desde Facturas emitidas); retenciones de IIBB de proveedores: para futuras.

**Hecho (todo con backup en `backups/`):**
- **Dólares:** los U$S 300 del 03/08 eran sobrante de la compra de U$S 10.000 del 24/07 (no una compra nueva): se canceló la cuenta puente (queda en 0) contra Caja USD, con $1.500 a Diferencias de cambio. **Codimg** (Delec Científica Uruguaya, e-Ticket A 755, U$S 7.900, exento) pagado en efectivo el 24/07: gasto en 5.2.06.001 a $1.510 (BNA 23/07), Caja USD a $1.505 de costo y $39.500 a Diferencias de cambio. Caja USD SUDES: U$S 1.800 ($2.709.000). Ajustes de apertura en dólares (Visa U$S 145, cuenta USD) ya estaban contra Resultados no asignados.
- **Caja en pesos cerrada (libros = panel):** la diferencia era la «extracción a caja» de los préstamos Macro del asiento de apertura. Reclasificada el 01/07: SUDES $15.548.260 = $6.000.000 Inversiones (Avantia 30/06) + $7.325.268,82 cancela Sueldos y honorarios a pagar + $2.222.991,18 Resultados no asignados; POINTERS $10.453.360 = $7.325.268,82 sueldos a pagar + $3.128.091,18 Resultados no asignados (los $22,5M de Avantia ya estaban). Las remuneraciones del 26–30/06 fueron $8M en cada sociedad, pagadas con fondos de los préstamos; el resto fue descubierto previo y comisiones. Se borraron del panel 3 egresos de caja de SUDES que en realidad salieron del banco (Florencia, Daniela, Farah) y el depósito de U$S 300 se pasó a caja USD. Corralón (POINTERS): pagado en efectivo, cargado el egreso.
- **Pago de facturas chicas con caja (06/11):** SUDES 25 facturas $5.342.761,93 (caja queda $10.941.282,18); POINTERS 83 facturas $5.679.380,03 (caja queda $149.249,30). Excluidas: Banco Macro (comisiones ya debitadas), vinculadas (SUDES SAS), órdenes de pago pendientes (Delec $12,94M) y la duplicada de Productos Químicos (ya eliminada por Tomás).
- **Nueva Estación Bolívar 0001-00123777:** tenía fecha 11/04 con día y mes invertidos (es del 04/11); corregida, con su devengado al 05/11. La 0011-00123210 ($115.058,90) está bien devengada y se puede pagar con la caja de POINTERS ($149.249,30). Detalle: los $959,78 de «otros impuestos» parecen percepción de IIBB (queda en Otros impuestos y tasas); Valentina atenta al cargar.

**Pendiente (retomar):**
1. **Control de cierre** (🔒 Cierre de mes) de julio, agosto y septiembre en las dos sociedades; débitos AFIP/Rentas sin VEP (SUDES $139.171,47 del 13/07 y $25.167,90 del 18/08; POINTERS $182.390,56): Tomás los mira en ARCA (Cuentas Tributarias) y Rentas.
2. **Inversiones:** asientos de jul–sep contra el extracto del fondo, cheque de Fenix de julio de SUDES contra los aportes ($20M del 13/07, $10M del 23/07), valuación al 30/09 y letra S14G6 de Criteria (≈$5,34M).
3. **Ventas:** cobros por cheques/transferencias, control de ingresos del cierre; Deudores por ventas SUDES $21,1M y POINTERS $0,7M.
4. **Tarjetas:** consumos sin comprobante (1.1.05.003, ≈$3,43M SUDES; Mercado Pago ARSA $705.663 en POINTERS), deuda vieja Visa SUDES $210.513,03.
5. **Dólares:** importar la cuenta en dólares desde el panel (hoy por script) y lector sin IA de invoice/recibo de Anthropic.
6. **Seis facturas del Banco Macro de SUDES** sin pagar (ya debitadas en el extracto): marcarlas pagadas contra el banco. **Certificado MiPyME de SUDES venció el 31/10**: renovar.
7. Con María: percepción RG 5617, certificado de retención de Ganancias, Liquidaciones A del Banco Macro, cuentas de ingresos por tipo.
8. Octubre: extractos de ambas sociedades, pagos de tarjeta, cuotas y Echeq (cierre de octubre).

### 6 Nov 2026 (noche) — Duplicados de «Generar históricos», recibo único por varios anticipos
- **Incidente:** «🔄 Generar históricos» corrido a las 18:26 duplicó asientos (84 pagos de POINTERS, 38 de SUDES, 15 devengados, más el pago de Codimg, la ND de OSDE y el sueldo de Farah de octubre). Causa: el control de duplicados leía los asientos sin paginar (PostgREST corta en 1000 filas) y no reconocía pagos ya asentados por otro camino. Se anularon los repetidos (backups `pagos_duplicados_anulados_20261106.json`, `backfill_duplicados_20261106.json`, `backfill_duplicados2_20261106.json`); las cajas quedaron iguales al panel. Pago doble real de Norteña (POINTERS, $50.339,96, doble clic del 02/11): se dejó un solo pago.
- **Fix (v140):** `backfillAsientos` ahora pagina los existentes, no repite un pago ya asentado (directo u orden de pago), salta comprobantes tipo X o en moneda extranjera y pagos de sueldo vinculados a factura, y **muestra qué va a generar y pide confirmación antes de escribir**.
- **Recibo único por varios anticipos:** en Anticipos → Cargar recibo, si el proveedor tiene otros anticipos abiertos se pueden tildar; el importe se reparte del más antiguo al más nuevo y se genera un asiento por anticipo. UNT: recibo 0087-00087323 ($7.200.000, 10/08/2026) cargado a mano contra los dos anticipos de $3.600.000 (cancelados).

---

## 🗓️ Agenda de la reunión con los contadores (12 Nov 2026) — para ver entre Tomás y Claude

**Reunión de demostración (53 min) con María, Marcos, Mario, Valentina y Amparo.** El resumen automático trae los **nombres cambiados** (dice «Claudio» por Claude, asigna casi todo a «Maria» y pone fechas 2024): **las ideas están bien y todas las tareas las vemos Tomás y Claude entre los dos**. Seguimiento: reunión presencial a mediados de diciembre (15/12/2026) con análisis de rubros de mayor movimiento.

**Decisiones**
- Los certificados de retención **válidos ante un reclamo de un proveedor son los de ARCA**; el del panel queda como respaldo interno. A fin de mes se cargan los números de retención y se mandan los certificados de ARCA a los proveedores.
- Se avanza para que el TXT de retenciones salga directo desde ARCA.
- Exportar el **libro diario en formato importable para Tango** (u otro sistema homologado).
- Documentación de respaldo en **carpetas digitales por rubro** (caja y banco, inversiones, impuestos, proveedores…) para auditoría.
- El código de la plataforma lo revisa **Agustín** (seguridad) una vez aprobado por el equipo.

**Tareas (por orden propuesto)**
1. Agregar el **concepto/detalle de lo facturado** en los archivos de IVA Ventas (para Rocío, la contadora).
2. **Rol `contable` de solo lectura** (usuario de consulta para Tomás y Marcos, el equipo auditor).
3. **Exportar el libro diario a Tango**: pedirles la plantilla de importación o un ejemplo del formato.
4. **Activar los muñecos de simulación** (declarados como compra pero no activados como bien de uso): identificar las facturas (¿Delec: Echeq $37,6M y factura $12,9M?), definir vida útil y **amortización** para el cierre de ejercicio.
5. **Bienes de cambio:** inventario con impacto contable automático al leer facturas de compra.
6. **TXT de retenciones directo desde ARCA** (servicio web); hoy el TXT de SICORE sale del panel y está validado.
7. **Carpetas por rubro** con los respaldos ya guardados.
8. **Conciliar los saldos contables con la realidad económica, rubro por rubro** (para el 15/12/2026).
9. Revisión de seguridad por Agustín; coordinar con Marcos la reunión presencial de diciembre.

### 📌 Agendado el 13 Nov 2026 — retiros, valuación de inversiones y traspaso entre inversiones

- ✅ **Traspaso entre inversiones del mismo broker** (v142): en Inversiones → Rescatar, medio «Traspaso a otra inversión» y destino. Registra el rescate en el origen y un aporte del mismo monto en el destino (el mismo día, `medio_pago='Traspaso'`); **no mueve el banco ni genera asiento** y no se cruza con el extracto (el próximo rescate del destino es el que se concilia con el crédito de Rosario Valores). Un destino «Rescatada» se reactiva. Hecho el 13/11: Axis Avantia (SUDES) → Money Market Avantia por $16.537.635 (el real era ≈ $16.582.000: la diferencia queda como rendimiento a reconocer en la valuación).
- [ ] **Valuación de inversiones al cierre (rendimiento de fondos):** hoy 1.1.04.001 está a valor nominal (lo puesto menos lo sacado) y el rendimiento nunca se reconoció. Plan: (1) crear la cuenta de ingreso «Resultados financieros — rendimiento de fondos» en SUDES y POINTERS (el plan solo tiene ingresos de cursos y servicios); (2) pantalla «Valuar inversiones al cierre» (mes, valor real de cada fondo, diferencia contra el saldo contable, vista previa y asiento Debe 1.1.04.001 / Haber resultados financieros); (3) **antes, conciliar lo que no es rendimiento**: diferencia al 13/11 SUDES $5,07M (libros $11,5M vs valor real $16,57M) y POINTERS $786.000 (libros −$758.000 vs $28.000), con el cheque de Fenix de julio de SUDES contra sus aportes, la letra S14G6 de Criteria y los traspasos viejos cargados como rescate+aporte. **Necesita los extractos de Avantia y Criteria al 30/09 de cada sociedad** (los baja Tomás).
- [ ] **Retiros en «Registrar movimiento»** (Cash Flow → Cuentas & Caja → Caja): agregar el tipo **Retiro de socio** (socio, cuenta o caja, monto, fecha → egreso y asiento Debe cuenta particular del socio 2.2.01.00x / Haber banco o caja), que hoy se asienta a mano; el retiro de banco a caja ya se hace con Transferencia (a lo sumo, un atajo). **Tomás aún no confirmó cuál de los dos quería** (mi sugerencia: retiro de socio).

### 📌 16 Nov 2026 — Reuniones con varios audios + agente de cursos que guarda el avance (v144–v145)
- **Reuniones (v144):** se pueden subir varios audios a la vez (reunión nueva o «➕ Agregar audio»). La subida pasa por la edge function **`reunion-audio`** (acciones `crear` y `subir`; sube a AssemblyAI en streaming con el secret `ASSEMBLYAI_API_KEY`, lanza un job por audio y lo registra en `reuniones.audios` jsonb, detecta duplicados por SHA-256 o nombre+tamaño). **`verificar-reunion`** consulta todos los jobs, guarda texto/diarización por audio, y cuando terminan todos une las transcripciones en orden y **re-analiza la reunión completa** (límite de análisis subido de 60.000 a 150.000 caracteres). Las reuniones viejas conservan su transcripción como «Audio original». El panel reanuda el seguimiento de las «procesando» al recargar y muestra el estado de cada audio. SQL: `sql_reuniones_audios.sql` (corrido y deployado el 16/11).
- 🔐 **Se quitó del `index.html` la clave de AssemblyAI** (estaba en el código público): **rotarla** en AssemblyAI y actualizar el secret. Bucket `reuniones-audio` (creado en mayo, vacío) figura público: borrarlo o ponerlo privado. Storage rechaza archivos de más de 50 MB, por eso los audios no se guardan ahí (quedan en la CDN de AssemblyAI).
- **Agente de cursos (v145):** cuando hay avance real (≥2 bloques completos, un documento generado o ≥6 mensajes del usuario) el panel crea solo el chat guardado y avisa en la charla; cerrar el asistente (✕ / clic afuera) y «crear curso desde IA» guardan antes. `agente-cursos` ahora declara sus capacidades reales (Word/Excel/PPT, sin PDF, nunca «descargá el JSON», guardado en Archivos solo con curso vinculado, sin memoria entre usuarios) — **deployada el 16/11**.

### 📌 17–22 Nov 2026 — cuotas con varios débitos, bienes de uso y amortización, TISH, instructores UNT
- **Cuota de préstamo en varios débitos (v150):** el modal «Pagar cuota» tiene la casilla «Se pagó en varios débitos»; cada débito lleva fecha, monto y medio; el capital del cronograma va primero y el resto a intereses (antes un pago menor al capital dejaba el asiento descuadrado). El asiento tiene una salida de banco por débito con la descripción «Débito AAAA-MM-DD · medio»; **el cruce con el extracto busca cada débito por su monto y su propia fecha (±6 días)**. Cargada la cuota 4 del préstamo 1301273246 de POINTERS (02/11 $2.217.881,46 + 03/11 $1.068.500,98; $2.952,44 de mora a intereses).
- **Bienes de uso (v151):** pantalla Contabilidad → Bienes de uso (`bienes_uso`, `bienes_uso_amortizaciones`, SQL `sql_bienes_uso.sql`): alta/edición, «Recibido» (la amortización arranca el mes de recepción), «🧮 Calcular amortización» con vista previa (un asiento por sociedad y mes: Debe 5.2.09.001 / Haber amortización acumulada de la categoría, no repite meses, la última cuota toma el resto) y exportar a Excel. **Delec:** las 3 facturas (0003-00000125, 131 y 137; neto $31.095.046 + $10.695.000 + $9.324.230 = $51.114.276) se reclasificaron de gasto (5.2.04.001) a Equipos (1.2.04.001); **pendientes de recepción: no se amortizan hasta que llegan**. Vida útil **36 meses** (la planilla de la contadora usa 3 años para «Equipos simulación»; muebles e instalaciones 10, rodado 5).
- **Apertura bien por bien:** 14 bienes cargados desde las planillas de Finnegans (`Activo_Fijo.xls` POINTERS y `Activo_Fijo (1).xls` SUDES, 25/09/2026), valor reexpresado y amortización acumulada al 30/06/2026; **cuadran al centavo con el asiento de apertura**. Cuota mensual: SUDES $2.156.364,41 · POINTERS $727.126,42. **Falta correr «Calcular amortización» hasta octubre** (≈ $8,63M SUDES y $2,91M POINTERS).
- ⚠️ **Consulta pendiente a la contadora:** Finnegans amortiza el **año completo en el año de adquisición**; el panel amortiza mes a mes desde el alta. Para los simuladores de Delec la diferencia es grande (≈ $17M en el primer ejercicio vs. solo los meses desde que llegan). Documento para la contadora: `Bienes_de_uso_y_amortizacion_resumen.docx`.
- **Pendiente de bienes de uso:** que una factura nueva de simuladores entre directo como activo (producto con cuenta de activo); stock de insumos curso a curso; Codimg (USD 7.900, hoy gasto 5.2.06.001: ¿intangible?).
- **TISH (v152):** opción TISH en los VEP y lector; los planes de la Municipalidad se tratan como planes de impuesto (botón 📋 Obligaciones) con pasivo propio **2.1.03.016**. Plan N° 12007614 (F951W, SUDES, 4 cuotas) cargado, **sin asientos ni pagos**; PDF: `Downloads/F951 Plan 12007614.pdf`.
- **Actividades ARCA (CLAE):** `actividades_arca` cargada (SUDES 7, POINTERS 6) desde las constancias; cuadro `Productos_y_actividades_ARCA.xlsx` **esperando la respuesta de la contadora** para asignar producto/actividad a productos y facturas.
- **Instructores (v149):** 50 de la UNT dados de alta (el Excel de la UNT **prevalece** sobre lo cargado), con el distintivo «🎓 Instructor capacitado UNT» (en Notas) y filtro. **Invitaciones: pendientes, a pedido de Tomás** (los mails no se mandan hasta que él diga); sin mail: Mamani y Párraga.
- **Otros:** Libro Diario exporta a Excel completo (v148, botón «📥 Exportar Excel (completo)»); Libro IVA Ventas con columna Concepto (v147; las ventas importadas de ARCA salen «sin detalle»); Reuniones con varios audios (v144); agente de cursos guarda el avance solo (v145). Control de cierre jul–sep sin errores (v146). Delec: la orden en borrador OP-202610-0638 se borró; falta generar las órdenes de la 131 y la 137 (primero una y pagarla, después la otra, para no aplicar dos veces el mínimo no imponible de la retención).
- **Descuento de cheques (a pedido):** falta cargar un descuento del Macro (cheque de $20.000.000, TNA 29,5%, 33 días, neto sin impuestos $19.480.433,53 → interés $519.566,47; el banco usa neto = nominal ÷ (1 + tasa × días/365)). Necesito el renglón del extracto, el comprobante/liquidación (IVA), el cheque y la sociedad.

### 🔧 Fix (26 Nov 2026) — Instagram DM dejó de responder: token vencido + nuevo token del ecosistema equivocado

**Síntoma:** mail de alerta del bot — "La respuesta del bot a [ID] por Instagram DM no se pudo entregar completa (falló el envío)". Investigado en los logs de `agente-mensajes` (Supabase Dashboard → Logs): `sendMessenger error: {"message":"Error validating access token: Session has expired on Friday, 23-Oct-26..."}`.

- **Causa 1 — token vencido:** `META_ACCESS_TOKEN` (token de Instagram) venció el 23/10/2026 y nadie lo notó hasta que alguien escribió por DM de nuevo. A diferencia de `META_FB_PAGE_TOKEN` (Facebook, permanente vía Usuario del Sistema desde hace tiempo), Instagram seguía con un token de usuario normal, con vencimiento.
- ✅ **Arreglado de raíz:** se generó un token permanente para Instagram con el mismo mecanismo que ya existía para Facebook — "Token de acceso de usuario del sistema (SUAT)", caducidad "Nunca" — desde developers.facebook.com → Casos de uso → API de Instagram → "1. Configurar tu app" → Crear nueva configuración (variación "General", activo obligatorio: cuenta de Instagram) → autorizar el login vía Business Login **completando el consentimiento desde la propia cuenta @metanoiasmx** (no alcanza con el admin de Facebook: hace falta generar la "URL de inicio de sesión" del paso 1 — requiere registrar antes una URL de redireccionamiento cualquiera, ej. `https://metanoiasmx.com/` — y abrirla en incógnito eligiendo "Continuar con Instagram", no "Continuar con Facebook") → recién ahí "2. Generar tokens de acceso" da un token que funciona.
- 🐛 **Causa 2, encontrada al probar el token nuevo:** ese SUAT es del **ecosistema Facebook**, no nativo de Instagram — confirmado probando en el navegador: `https://graph.facebook.com/v21.0/17841470857318268?access_token=...` responde `{"id":"..."}`, pero el mismo token contra `https://graph.instagram.com/v21.0/me?access_token=...` da `"Cannot parse access token"` (código 190). El código de `agente-mensajes`, `responder-mensaje` y `sync-instagram` usaba `graph.instagram.com` para Instagram (necesario con el token viejo, que sí era nativo de Instagram — ver el comentario que documentaba ese fix). Cambiados los tres a `graph.facebook.com` para que coincidan con el tipo de token que Meta entrega ahora por este flujo.
- **Lección para la próxima vez que un token de Meta falle "sin razón":** antes de asumir que es un bug de código, probar el token pelado contra ambos hosts en el navegador (`graph.facebook.com/v21.0/<ID>?access_token=...` y `graph.instagram.com/v21.0/me?access_token=...`) — el error "Cannot parse access token" en uno de los dos, con el otro funcionando, es la huella de este problema exacto (token del ecosistema equivocado para el host).

**✅ RESUELTO Y VERIFICADO (27 Nov 2026) — causa real: deploy desde un archivo desactualizado, no el token.** Tras el fix de host (`graph.facebook.com`), el error `"Cannot parse access token"` siguió apareciendo incluso con tokens nuevos generados directo desde Meta Business (sin copy-paste intermedio) — lo que hacía sospechar del secret. Se agregaron dos rondas de log temporal (largo del token, luego largo + `trim()` + char codes) para descartar corrupción del secret. **La causa real apareció al revisar el log de producción: nunca aparecía la línea de debug agregada**, es decir **la función deployada en Supabase seguía corriendo código viejo** — Tomás estaba pegando en el dashboard un archivo `index.ts` desactualizado que tenía guardado aparte, no el del repo con los fixes ya mergeados. Al copiar el archivo directo desde GitHub (`raw.githubusercontent.com/.../supabase/functions/agente-mensajes/index.ts` en `main`) y deployar eso, funcionó al toque.
- **Pendiente de higiene (sigue abierto):** regenerar el token una vez más y borrar los mensajes de WhatsApp donde quedó pegado en texto plano durante el diagnóstico.

**Lección (mismo patrón documentado varias veces en este archivo para `agente-mensajes` — ver "Repo local vs. deploy real" del 22 Nov):** antes de sospechar de un secret, un token o un bug de Meta, **confirmar qué código está realmente corriendo en producción**. La forma más confiable: agregar una línea de log inofensiva (un `console.log` con un marcador único) al archivo, deployarla, disparar la función, y verificar que esa línea aparezca en los logs de Supabase. Si no aparece, el problema es el deploy, no la lógica. Para evitar pegar un archivo viejo: copiar siempre desde el link `raw.githubusercontent.com` de la rama que corresponda (o del commit recién mergeado), nunca desde una copia local guardada aparte.

### 📌 22–25 Nov 2026 — lo que no había quedado anotado (recuperado el 27/11 tras cambiar de computadora)
- **v153 (22/11):** alarma de amortización pendiente: alerta en el Dashboard, aviso en la campanita una vez por mes y control en Cierre de mes.
- **v154 (25/11):** la retención de Ganancias no sumaba los pagos del mes en meses de 30 días o menos (fin de mes inválido); botón «Completar con ARCA» en Proveedores y edge function `arca-padron` (respaldo del padrón en `backups/proveedores_padron_arca_20261122.json`).
- **Delec 0003-00000137:** orden de pago **OP-202611-0004** (SUDES, bruto $11.282.318,30, base $9.324.230, régimen 78 al 2%, retención $182.004,60, neto $11.100.313,70, CTA CTE MACRO SUDES → Galicia de Delec) creada el 24/11 en borrador; el 25/11 se modificó (estado anterior en `backups/op_delec_0004_antes_20261125.json`). Verificar en el panel si quedó pagada.
- **Bienes de uso — historia de la vida útil:** el resumen para la contadora (`Bienes_de_uso_y_amortizacion_resumen.docx`, 19/11) proponía 120 meses para los simuladores; ese mismo día se cambió a **36 meses** al cargar la apertura (la planilla de Finnegans usa 3 años). Respaldos: `bienes_uso_137_y_amort_desde_20261119.json` (estado previo de los 3 bienes de Delec), `bienes_uso_apertura_20261119.json` (ids de los 14 bienes de apertura), `reclasificacion_delec_bienes_uso_20261119.json`.
- **Memoria de Claude:** se perdió con la computadora vieja (usuario `admin`); en esta (usuario `tomas`) se reinició en `C:\Users\tomas\.claude\projects\C--Users-tomas-OneDrive-Metanoia\memory\`. Los certificados de ARCA estaban en `C:\Users\admin\arca_certs\` (fuera de OneDrive): si no hay copia, los secrets ya cargados en Supabase siguen andando, pero para renovar hay que generar clave y certificado nuevos. Git instalado el 27/11 (2.56.1); como el repo vive en OneDrive se configuró `windows.appendAtomically false` (si no, git falla al escribir sus logs).

### 🤖 Asistente de datos para administradores — fase 1: solo consultas (27 Nov 2026, v156)
- **Qué es:** en el panel lateral de IA (botón flotante), opción **«🤖 Asistente (datos)»**, solo para rol `admin` (y la que abre por defecto para ellos). Claude consulta la base cuando lo necesita (herramientas `listar_tablas`, `describir_tabla`, `consultar`) en vez de recibir un paquete fijo de datos; debajo de cada respuesta se ven, plegadas, las consultas que hizo (motivo, SQL, filas o error). Plan completo: `plan_asistente_admin.md`.
- **Seguridad:** las consultas corren con `asistente_consulta(sql)` (`sql_asistente_admin.sql`): función **STABLE** (Postgres rechaza escrituras), dueña el rol **`asistente_lector`** (solo SELECT; sin `arca_tokens` ni tablas con columnas de claves/contraseñas), acepta solo un SELECT/WITH sin `;`, máx. 501 filas, y verifica que el email del JWT sea de un admin activo. Se llama con la sesión del usuario (límite de tiempo del rol `authenticated`). La edge function también exige `rol='admin'`. Las respuestas se escapan antes del Markdown (en todos los agentes del panel lateral) porque pueden traer datos de terceros.
- **Edge function `asistente-admin`:** Messages API con el SDK (`npm:@anthropic-ai/sdk`), modelo `claude-opus-5-5`, effort `medium`, fallback ante rechazo (`server-side-fallback-2026-07-01`, `fallbacks: "default"`), hasta 10 vueltas por pregunta, system prompt cacheado; registra tokens en `ia_uso` y respeta los límites de IA.
- **Si se crea una tabla nueva:** correr `SELECT asistente_refrescar_permisos();` para que el asistente la pueda leer.
- **Fase 2 (pendiente):** cambios con confirmación del admin y registro con deshacer (`asistente_cambios`); guardar conversaciones.

### 🔌 Conector «Metanoia» para Claude de escritorio (27 Nov 2026)
- **Qué es:** cada administrador conecta **su propio Claude** (escritorio, web o celular) a la base: Personalizar → Conectores → Agregar conector personalizado → `https://jppxmdvddvbsvymogvcp.supabase.co/functions/v1/metanoia-mcp`. Inicia sesión con su usuario del panel y puede pedirle consultas y reportes (Claude arma el Excel/PDF/gráfico con los datos). En los planes Team/Enterprise de Claude lo agrega el Owner y cada uno se conecta.
- **Piezas:** edge function **`metanoia-mcp`** (servidor MCP remoto, `npm:@modelcontextprotocol/server@^2`; herramientas `contexto_metanoia`, `listar_tablas`, `describir_tabla`, `consultar`, todas de solo lectura vía `asistente_consulta()`; exige `rol='admin'`; **Verify JWT desactivado**, valida el token ella misma con `auth.getUser`). Login: **Supabase Auth como servidor OAuth 2.1 (beta)** con registro dinámico de clientes; página de permiso **`oauth-consent.html`** (login del panel, doble factor si lo tiene, solo admins, «Autorizar»/«Cancelar»). Cada consulta queda en **`asistente_consultas_log`** (canal `panel` o `conector`).
- **Configuración en Supabase (una vez):** Authentication → OAuth Server: activar, activar *dynamic client registration*, *Authorization path* = `/oauth-consent.html` (se suma a la Site URL del panel). Correr `sql_asistente_admin.sql`.
- Claude se conecta desde la nube de Anthropic (no desde la PC), por eso la función tiene que ser pública en internet (lo es).

### ✏️ Conector Metanoia: cambios de datos con confirmación y deshacer (27 Nov 2026)
- **Para los cuatro administradores.** Herramientas nuevas en `metanoia-mcp`: `proponer_cambio` (valida contra una lista cerrada, lee los valores actuales y devuelve antes → después + avisos, **sin aplicar**), `confirmar_cambio` (solo con el OK explícito del usuario; vence a los 30 min; verifica que nadie haya tocado esos datos y aplica todo o nada), `deshacer_cambio` (vuelve los valores anteriores si nadie los volvió a modificar) y `listar_cambios`. **Nunca borra** (salvo deshacer una alta hecha por el propio conector). Registro completo en `asistente_cambios` (SQL `sql_asistente_cambios.sql`).
- **Nivel 1 (datos generales):** tareas, cursos (no estado ni aprobaciones), alumnos, instructores, inscripciones (estado/notas), proveedores (no el CUIT), clientes, oportunidades, inventario (no stock), rutinas, notas/vencimientos de facturas de compra, cobranzas y VEP. Altas: tareas, alumnos, instructores, oportunidades.
- **Nivel 2 (correcciones contables):** anular/reactivar asiento y corregir su fecha/descripción; fecha, N° de operación y observaciones de pagos (`comprobante_pagos`) y órdenes de pago; `banco_movimientos.conciliado`/categoría; fecha/concepto/categoría/observaciones de caja. Avisa si el mes está cerrado en 🔒 Cierre de mes y si al cambiar la fecha de un pago falta corregir la de su asiento.
- **Nivel 3 (pagar, facturar, asientos nuevos, cambiar medio o importe):** no se hace por el conector; el contexto le dice a Claude qué botón del panel usar.
- La lista de campos permitidos está en la constante `EDITABLE` de `metanoia-mcp/index.ts` (único lugar a tocar). Conviene dejar `confirmar_cambio` en «Preguntar siempre» en la configuración del conector de cada Claude.
- El chat del panel (`asistente-admin`) sigue siendo solo de consulta.

### 🧾 Cobro con cheque de terceros: elegir el cheque de la cartera o cargar uno nuevo (27 Nov 2026, v157)
- **Problema:** en Facturas emitidas → 🧮 *Contabilizar cobro*, elegir «Cheques de terceros en cartera» asentaba Debe cartera / Haber Deudores sin preguntar qué cheque era. Con los cheques de Fenix (que ya estaban en la cartera desde el balance al 30/06, contra Anticipos de clientes) eso duplicó $40M de cartera por sociedad y no aplicó el anticipo. Se anularon los 4 asientos mal hechos (oct y nov, SUDES y POINTERS) con el conector (`asistente_cambios` 7668eeb9…).
- **Ahora:** al elegir esa cuenta aparece «¿Qué cheque es?» con los cheques de la cartera de la sociedad (preselecciona el atado a la factura o el del mismo importe con vencimiento más cercano) y el botón **＋ Cargar un cheque nuevo** (abre el formulario de Echeq de terceros con lectura del PDF y vuelve al cobro con ese cheque elegido).
  - **Cheque del balance al 30/06** (`[EN CARTERA 30/06]`): el asiento va **Debe Anticipos de clientes / Haber Deudores** (no se suma a la cartera); se ofrece aunque ya esté depositado.
  - **Cheque nuevo o ya cargado sin asiento:** Debe Cheques en cartera / Haber Deudores, y el cheque queda marcado `[EN CARTERA: cobro asentado]` con el N° de factura. Al **Cobrar** ese cheque desde Cobranzas solo se asienta el depósito (cartera → banco), sin volver a cobrar la factura.
- Pendiente de hacer a mano: aplicar el anticipo a las 4 facturas de Fenix de oct/nov (🧮 → Cheques de terceros en cartera → elegir el cheque de ese mes).
- **v158–v159:** la transferencia entre caja y banco en pesos de la misma sociedad (Caja → Registrar movimiento → Transferencia: retiro o depósito de efectivo) ahora genera su asiento (`ajuste`, origen `caja_transferencia`: Debe destino / Haber origen). Antes solo creaba los movimientos de caja y banco y la contabilidad no se enteraba (los retiros viejos se habían asentado por script). La v158 fallaba porque mandaba `origen_id` vacío (la columna es obligatoria); la v159 lo ata al movimiento de caja (o de banco). La extracción de $16M del 20/11 quedó sin asiento: `sql_asiento_extraccion_16M_sudes.sql`. Dólares y entre sociedades distintas siguen a mano (avisa).

### 📝 Movimientos de noviembre anotados para registrar (27 Nov 2026) — SUDES
- **Caja SUDES:** según Tomás, el efectivo que figuraba en los libros antes de noviembre (≈ $10,9M al 06/11) **no era real**: salió de cómo se asentaron los préstamos (extracción a caja en la apertura y ajustes). **Revisar con los contadores.** Mientras tanto se registra lo real y se ve cuánto se acerca.
- **Extracción de $16.000.000 del Macro a la caja** — falta registrarla (Caja → Registrar movimiento → Transferencia, CTA CTE MACRO SUDES → CAJA PESOS SUDES; desde v158 genera el asiento). Fecha: la del débito.
- **Delec A 0003-00000131** pagada en efectivo el 24/11 ($12.114.059,08, OP-202611-0003) con esa extracción: ya registrada. Queda en caja ≈ $3,9M menos lo de abajo.
- **Rentas: $240 (¿$240.000?) en efectivo** para pagar cuotas que se anticiparon para poder generar un plan de pago nuevo — sin registrar; confirmar importe y plan.
- **Escribana: $40.000 en efectivo** — sin registrar; ver si dan factura.
- **OSDE:** la factura A 0072-00376970 ($1.379.705, 22/09) figura pagada en **efectivo el 06/11** (lote de facturas chicas), pero el débito del Macro de hoy podría corresponder a una **factura de octubre que debería estar impaga**. Tomás lo chequea; después corregir el medio del pago (SQL, no hay botón) y cargar la nota de débito de OSDE si la hay.
- **Descuento del cheque Fenix Dic-26** de SUDES: agendado para el lunes 30/11 (tareas en el panel).
- **Cheques de Fenix:** cartera ya está bien ($40M por sociedad: dic y ene). **Falta aplicar el anticipo a 4 facturas** (SUDES 0005-00000002 y -00000003, POINTERS 0003-00000002 y -00000003): 🧮 Contabilizar cobro → Cheques de terceros en cartera → el cheque del mes (v157 lo registra contra Anticipos de clientes). Después: Anticipos $40M y Deudores SUDES $20,5M / POINTERS $0.
- **Actualización 27/11 (noche):** extracción de $16M registrada con su asiento (SQL corrido). Rentas: eran **$213.362,32** (no $240.000), cuota #5 del plan RENTAS N° 01100547 pagada en efectivo el 27/11 sin intereses (se adelantó): plan cancelado, asiento Debe 2.1.03.011 / Haber Caja. **Solo queda pendiente la escribana ($40.000 en efectivo, hay factura).**
- **TISH / IIBB (revisión 27/11):** el plan **N° 01101409 (Actividades Económicas = IIBB)** se dio de alta cancelando «TISH 05 y 06/2026» contra «TISH a pagar» (2.1.03.015), que nunca tuvo deuda → TISH quedó con saldo deudor $1.512.634,83 e «IIBB a pagar» (2.1.03.005) quedó con los $1.512.634,83 de la apertura sin cancelar. Era IIBB. Corrección: `sql_fix_plan_01101409_iibb.sql` (pasa las 2 líneas a 2.1.03.005). **Pendiente de revisar en ese plan:** el cronograma tiene 13 cuotas sin capital/intereses, alternando vencimientos el 10 y el ~20 de cada mes, total $3.067.010 contra $1.682.057,67 de capital asentado (parece mezclar dos planes); la cuota 1 ($431.286,40, 04/11) figura pagada sin fecha ni asiento. Hace falta el PDF del plan (F951) para corregirlo.
- **Planes de IIBB (2.1.03.011):** los pagos desde julio coinciden al centavo con los cronogramas. La diferencia está en la **apertura**: el balance trae $5.734.848,81 y los planes vigentes al 30/06 suman $6.104.270,95 de capital pendiente (DGR 01100335, 01099516, 01100547) → **$369.422,14 menos en el balance**. Para los contadores.
- **TISH → IIBB corregido** (SQL corrido 27/11): IIBB a pagar y TISH a pagar quedan en 0.
- **Cronograma del plan 01101409 (F951A del 30/10/2026):** anticipo $431.286,40 (04/11) + 6 cuotas ($218.608,30 al 1° vencimiento), saldo a financiar $1.250.771,27, interés 1,38% mensual ($60.878,53 en total). El panel había cargado 13 cuotas porque el lector con IA (`leer-prestamo`) tomó el **2° vencimiento** como otra cuota. Corrección de datos: `sql_fix_cronograma_plan_01101409.sql` (deja el anticipo pendiente para pagarlo desde el panel con fecha y medio reales). `leer-prestamo` ahora sabe que cada cuota de un plan de impuestos tiene dos vencimientos y la cuota 0 es el anticipo — **redeployar**.

### 🧾 Fenix: cheque final de $120M reemplazado por 6 Echeq (30 Nov 2026)
- Fenix (CUIT 30714513504) emitió el 19/11/2026 **6 Echeq de $20M por sociedad** (vto 28/02, 30/03, 30/04, 30/05, 30/06 y 30/07/2027; SUDES N° 71207707…71207887, POINTERS 71208015…71208113) que reemplazan el «Cheque Fenix Mar-27 FINAL» de $120M de cada una. `sql_fenix_echeq_reemplazo_120M.sql`: carga los 12 Echeq en `cf_cobranzas` (mismo concepto de Cash Flow, sin la marca `[EN CARTERA 30/06]` porque no estaban en la apertura) y borra los dos de $120M (no tenían asientos). Al facturar cada mes se cobran con 🧮 → Cheques de terceros en cartera → el Echeq del mes.
- Quedan en SUDES dos cheques viejos «Vencido» (Feb-26 y Mar-26, $20M c/u, notas de abril): revisar si se cobraron o reemplazaron.

### 💳 Medios de pago sin cuenta contable (30 Nov 2026, v160)
- `getBancoCodigoPorMedio` adivinaba por el nombre y caía en Caja en pesos (1.1.01.001) para todo lo que no fuera «macro»/«mercado pago»: **CAJA USD** e incluso el cheque de **Terceros** iban a caja en pesos. Ahora, sin cuenta vinculada, decide por el **tipo de medio**: cheque → 1.1.01.005, efectivo en dólares → 1.1.01.007. La lista de medios muestra la cuenta que se usa («(automática)») en vez de «sin cuenta contable».
- `sql_medios_pago_cuentas.sql` vincula los 5 medios de una sola sociedad (cajas en pesos, caja USD SUDES, Echeq Macro). «Efectivo» y «Terceros» quedan sin vínculo a propósito (son de las dos sociedades).
- **Para revisar con Tomás:** pago de la factura A 0006-00001872 de Mariana Abraham (SUDES, 15/10, $427.041) registrado con «Terceros» pero asentado contra Caja y con egreso de caja; observación «Pago por valentina pero no corresponde "adelanto"».

### 📌 30 Nov – 1 Dic 2026 — Saldos por rubro, garantías, WhatsApp sin teléfono
- **Saldos por rubro** (Contabilidad, v161–v162, pedido de los contadores para el 15/12): por sociedad y fecha de corte, cada cuenta del balance contra su respaldo del panel (caja, extracto, cheques en cartera, deudores, anticipos, inversiones, bienes de uso, proveedores, Echeq, préstamos y planes ARCA/Rentas/TISH, préstamo POINTERS↔SUDES, aportes de socios, anticipos de clientes; tarjeta y caja USD informativos). Exporta a Excel. Los planes de ahorro de vehículos van aparte (2.2.02.001, informativo). Hallazgos al 30/11: caja SUDES −$213.362,32 (cuota Rentas en efectivo sin movimiento de caja), Rentas SUDES −$369.422,14 (apertura), TISH sin asientos, inversiones SUDES con saldo negativo (conciliar con Avantia), diferencias chicas en préstamos/planes de POINTERS.
- **Codimg:** el devengado de la A-755 (Delec Uruguaya, $11.929.000) lo había duplicado «Generar históricos» del 06/11; anulado vía conector (`asistente_cambios` 0196ece6…). Proveedores SUDES cuadra ($216.245,71).
- **Pago Mariana Abraham** (A 0006-00001872, $427.041): lo pagó Valentina con su plata → asiento contra 2.1.05.001, egreso de caja borrado, aporte en `aportes_socios` (`sql_fix_pago_abraham_valentina.sql`, corrido). Medios de pago vinculados a su cuenta (`sql_medios_pago_cuentas.sql`, corrido).
- **Garantía de bienes de uso** (v163): marca/modelo, garantía desde/hasta, registrada en el fabricante, detalle; aviso al marcar «Recibido» sin garantía registrada. **SQL a correr: `sql_bienes_uso_garantia.sql`.** Simuladores de Delec llegan el 01/12: las facturas solo dicen «Anticipo según presupuesto S01235» → con el remito/presupuesto, separar un bien por simulador con su serie y garantía, y registrar la garantía en la app del fabricante antes de marcarlos recibidos.
- **WhatsApp — usuarios con nombre de usuario (BSUID, Meta 2026):** si el usuario no comparte su teléfono, el webhook no trae `from` ni `wa_id`, solo `from_user_id` / `contacts[].user_id` (ej. «AR.1349…»), y se responde con `recipient` en vez de `to`. `agente-mensajes` y `responder-mensaje` corregidos y deployados el 01/12 (antes: «The parameter to is required» y el mensaje no se guardaba; caso Nelson Suarez Collado). `responder-mensaje` además estaba deployado viejo (Instagram por graph.instagram.com → «Cannot parse access token»). `enviar-nps-wpp` sigue mandando por teléfono (`to`), que es lo correcto para encuestas.
- **Pendiente:** calcular amortización hasta 10/2026 (Bienes de uso → 🧮), cargar en Caja el efectivo de la cuota de Rentas ($213.362,32 del 27/11) y la escribana ($40.000), conciliar inversiones de SUDES con el extracto del fondo.

### 🏛 Programa MSP en el panel — fase 1 (1 Dic 2026, v164–v165)
- **Base:** documentos de Mario (Ficha Maestra v1.5 y «Convenio MSP — Base de datos y reportes automáticos») en `files_mario/convenio_msp/` (**fuera de git**: el repo es público). Plan: `plan_programa_msp.md` (también fuera de git).
- **Diseño:** el programa se apoya en Cursos: **un curso por residencia** (52) con línea «MSP / Convenio», los residentes son los inscriptos y las prácticas son las clases (`curso_clases`). Solo se controla la asistencia a las prácticas. Validación en 3 niveles con un solo informe: el instructor certifica su práctica; la jefatura de residencia valida residentes / las autoridades del hospital validan especialistas; la secretaría del Ministerio valida todo el mes.
- **Pantalla Cursos → Programa MSP** (`pg-msp`): Tablero (horas vs 9.600, ritmo 1.600 × mes, carga por mes restante, día 180, atrasados, por mes y por residencia) · Residencias (alta de a uno o varias por texto) · Padrón (alta manual e importador de Excel genérico; reutiliza el alumno por DNI) · Prácticas y asistencia (planilla del instructor: presente, ingreso/egreso, participación efectiva; bloquea tope de 24 h, módulo repetido y fuera de padrón; «Guardar y certificar») · Validaciones por mes. Los instructores ven solo sus cursos.
- **Rol `ministerio`:** solo ve la sección del programa (CSS `body.rol-ministerio` + `enterPanel` no carga el resto). En Usuarios se invita con rol «Supervisor del Ministerio» y con 🏛 se define nivel (jefatura / hospital / secretaría) y alcance. Cada pestaña que abre queda en `msp_accesos`.
- **SQL a correr: `sql_programa_msp_fase1.sql`** (fuera de git): `msp_periodos` (período 1 cargado), columnas `msp_*` en cursos/alumnos/usuarios, columnas de práctica en `curso_clases`, `clase_asistencia`, `msp_validaciones`, `msp_reprogramaciones`, `msp_incidencias`, `msp_documentos`, `msp_accesos`, rol `ministerio` y **RLS restrictiva**: el rol no ve ninguna tabla fuera del programa y en las del programa solo lee lo de la línea MSP; solo puede insertar sus validaciones (de su nivel) y su registro de accesos.
- ⚠️ **Antes de crear el primer usuario del Ministerio:** las edge functions validan solo que haya sesión y leen con service role (ej. `agente-financiero`), así que un usuario del Ministerio podría llamarlas a mano. Hay que agregarles el chequeo de rol (o bloquear `ministerio`) y redeployarlas.
- **Fases siguientes:** D1/D2 (certificado mensual y anexo de facturación, Word + PDF), D3 reprogramaciones, informe final D5 con 11 indicadores + D6; QR del residente y usuario único con la plataforma e-learning (Agustín).
- **Actualización 1 Dic 2026:** `sql_programa_msp_fase1.sql` **corrido y verificado** (período 1, tablas, 11 columnas `msp_*`, rol `ministerio`, reglas en las 129 tablas: 115 cerradas y 14 de solo lectura del programa). **32 edge functions blindadas** contra el rol `ministerio` (2 líneas tras el control de sesión, commit `cbe286e`): rigen recién al redeployarlas; con las 16 prioritarias (agentes con datos, cierre, alertas y las que mandan mails/mensajes) ya se puede crear el primer usuario del Ministerio. `agente-ejecutivo` no pide ninguna sesión (pendiente aparte).
- **Fase 2 (2 Dic 2026, v166) — Documentos para el Ministerio:** pestaña **📄 Documentos** del Programa MSP. Genera **D1 · Certificado mensual de prestación** (participantes con horas del mes y acumulado sobre 24 h, fechas, informe de actividades con módulo/nivel/instructores/quién certificó, registro de asistencia, excepciones, avance del programa sobre 9.600 h con el monto de $80M exento, validaciones y espacio de firmas) y **D2 · Anexo de facturación** (actividades, horas por participante, evaluaciones del mes, índice audiovisual pendiente de CODIMG), por mes y circuito (especialistas: todo el circuito o un hospital). **Solo cuentan las prácticas certificadas por el instructor** (avisa cuántas faltan). Cada documento guarda una foto de sus datos en `msp_documentos.datos` (el usuario del Ministerio los abre sin acceso a otras tablas); regenerar reemplaza el borrador. Estados borrador → revisado → enviado → aprobado/observado → archivado con historial. Salida: **Word (.doc editable)** y **PDF por impresión del navegador** («Guardar como PDF»). Pendiente: D3 (reprogramación), D4/D5/D6 (informes periódico, final y costo-resultado).

### 🌐 Instructores en la plataforma e-learning (3 Dic 2026, v167)
- **Instructores → 🌐 Enviar a la plataforma** (solo admin): lista con buscador y filtros (sin enviar o con error / todos / UNT / ya enviados), preselecciona activos con email que no estén en la plataforma, y manda de a 10 a `sync-elearning` acción **`push_instructores`** (verifica `rol=admin`, lee los datos de la base, `POST /api/instructores` con `rol: "instructor"` y `enviar_mail_clave: true`). Guarda `elearning_id`, `elearning_estado` (enviado / activo / error), fecha y error; cada tarjeta muestra el estado. Si la plataforma responde 404 («todavía no tiene la ruta») no marca nada y avisa.
- Evento **`instructor.activado`** por el webhook existente → `elearning_estado='activo'` (busca por `elearning_id` y si no por email).
- Ficha del instructor con **DNI y CUIT** propios (antes el DNI de los UNT estaba en Notas; el SQL lo pasa a la columna).
- Formato para Agustín: sección 7 de `spec_api_elearning_laravel.md`.
- **Pendiente:** correr `sql_instructores_elearning.sql`; redeployar `sync-elearning` (con Verify JWT desactivado, como está); que Agustín habilite `/api/instructores` y el rol; recién ahí enviar los 50 de la UNT.

### 🧾 Gastos sin factura desde Caja con asiento automático (4 Dic 2026, v168)
- **Caja → Registrar movimiento → Egreso** ahora muestra **«Cuenta de gasto (contabilidad)»**, con las cuentas imputables 5.x de la sociedad. Al guardar genera el asiento `ajuste`, origen **`caja_gasto`** (atado al id del movimiento): Debe la cuenta elegida / Haber Caja (1.1.01.001) o, si se eligió un medio bancario, la cuenta de ese banco. Antes un egreso suelto movía la caja del panel pero no los libros.
- Sugerencia por categoría (se puede cambiar): Honorarios → 5.2.02.001 · Servicios → 5.2.06.001 · Impuestos → 5.4.01.004 · Sueldos → 5.1.01.001 · el resto → 5.2.01.001. Opción «No contabilizar» para pagos que ya tienen asiento por otro camino. Rechaza tarjeta y dólares (esos siguen a mano). Los ingresos sueltos siguen sin asiento.
- **Eliminar** un movimiento de caja anula el asiento `caja_gasto` o `caja_transferencia` atado a él.
- Pensado para gastos sin comprobante (limpieza, escribana sin factura, gastos menores). Si hay factura, se carga en Comprobantes y se paga desde ahí.
- Escribana del 27/11 ($40.000, cargada antes del cambio): asiento con `sql_asiento_escribana_sudes.sql` (mismo origen `caja_gasto`).
- Probado: 15 controles con datos simulados.

### 📅 Agendar reuniones con Google Meet (9 Dic 2026, v169)
- **Organizador:** Google Workspace Starter de **@metanoiasme.com** (contratado por Wix; único usuario y administrador `info@metanoiasme.com`). El mail del equipo @metanoiasmx.com **no es Google** (hosting DonWeb): los invitados son externos para Meet, por eso la sala se crea con **acceso abierto** (Meet REST API, `accessType: OPEN`) y nadie tiene que admitirlos.
- **Reuniones → 📅 Agendar con Meet** (solo admin): título, fecha/hora (Salta), duración, sociedad, usuarios del panel (tildar) + mails sueltos, temario. Avisa fin de semana, fecha pasada y superposición con otra reunión agendada. Edge function **`reunion-meet`** (`crear` / `cancelar` / `estado`): crea la sala, crea el evento en el calendario de info@ con `sendUpdates=all` (Google manda las invitaciones) y guarda la reunión con estado `agendada`, `inicio`, `invitados`, `meet_url`, `google_event_id`. La tarjeta muestra 🎥 Unirse, 📋 Copiar link y Cancelar reunión (borra el evento y avisa a los invitados). Después se le sube el audio como a cualquier reunión.
- **Configuración (una vez):** proyecto «Panel Metanoia» en Google Cloud (organización metanoiasme.com) con Google Calendar API + Google Meet REST API, pantalla de consentimiento **Interna**, cliente OAuth web con redirect `https://developers.google.com/oauthplayground`; refresh token de info@ con los permisos `calendar.events` y `meetings.space.created`. Secrets: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN`.
- ✅ **Funcionando (9 Dic 2026, v171):** SQL corrido, secrets cargados, función deployada y probada con Amparo (invitación por mail recibida, entró sin que la admitan). **Clave:** en admin.google.com → Apps → Google Workspace → Google Meet → Meet safety settings, **Access Type = Open** (estaba en Trusted y los externos tenían que pedir permiso); «Domain» permite usuarios sin cuenta de Google. La función verifica la sala después de crear el evento y la abre con `spaces.patch` si hace falta (avisa en rojo con el motivo si no puede); botón **🔓 Abrir acceso** para reuniones ya creadas. «Otros invitados» acepta cualquier mail (coma, punto y coma, espacio o renglón; rechaza los inválidos). El plan Starter no graba Meet: el audio se sigue subiendo a mano. Pendiente: sumar «agendar reunión» al conector Metanoia y rotar el secreto del cliente OAuth (quedó en una captura).
- **Respuestas a la invitación (v172):** la tarjeta de cada reunión agendada muestra aceptó / rechazó / tal vez / sin respuesta (acción `respuestas`, lee `attendees` del evento de Calendar; se refresca cada 2 min o con 🔄).
- **Programa de residencias por Meet (v173):** en «Sociedad / ámbito» la opción «🏛 Programa de residencias» guarda `reuniones.ambito='msp'` y permite vincular la reunión a una residencia (`curso_id`) y a una práctica (`clase_id`); botón «Invitar a los residentes e instructores» (mails del padrón y de `curso_instructores`). Filtro Todas / Programa de residencias / Empresas en Reuniones. En Programa MSP → Prácticas, botón **🎥 Meet** (admin) para agendar la práctica por Meet con los datos precargados. En la planilla de asistencia, **🎥 Traer asistencia de Meet** (acción `asistencia_meet`, también la pueden usar los instructores): lee los registros de conferencia de Meet (participantes y sesiones, después de que termina), reconoce a cada residente por su nombre en Meet (apellido + algún nombre; si es ambiguo no adivina y deja asignarlo a mano), recorta ingreso/egreso al horario de la práctica y avisa si estuvo conectado bastante menos que ese lapso. Las filas quedan con `metodo='meet'`; **el instructor revisa y certifica como siempre**, con todos los controles (padrón, módulo repetido, tope de horas). Se guarda la lista cruda en `reuniones.asistencia_meet`. **SQL: `sql_reuniones_msp.sql`** (correr antes de agendar una reunión del programa). Meet no informa el mail de los participantes: el reconocimiento es por nombre. Si Google rechaza leer la asistencia (403), hay que regenerar el refresh token sumando `https://www.googleapis.com/auth/meetings.space.readonly`; está sin probar si el plan Starter da los registros de conferencia.
- ⚠️ No dar de baja el Premium de Wix sin confirmar que el Workspace sigue activo aparte.
- **Quién entró y material de curso (v174–v175):** cada reunión de Meet ya empezada tiene **👥 Quién entró** (acción `asistencia_meet`; primera entrada, última salida y tiempo realmente conectado; si la persona salió y volvió lo aclara con los tramos — los campos `sesiones`/`tramos` requieren redeployar `reunion-meet`). En el detalle de una reunión con desgrabación, **📚 Armar material para un curso**: se elige el curso y el tipo (contenido teórico, presentación, examen o apunte) y se abre el agente de cursos vinculado a ese curso con la desgrabación adjunta (txt, máx. 150.000 caracteres) y el pedido escrito; el documento generado queda en Archivos del curso. La grabación la sube el equipo (Starter no graba): ➕ Agregar audio.

### 🧾 Certificados de retención de SICORE (9 Dic 2026, v176)
- **Impuestos → Paquete Auren → ✂️ Retenciones → 📥 Certificados SICORE:** se suben los PDF que genera SICORE (uno por proveedor, varios a la vez). Se leen sin IA con pdf.js (N° de certificado, fecha, CUIT del agente → sociedad, CUIT del retenido, régimen, «Orden de Pago Nro. 002026110003», monto del comprobante y de la retención) y se asocian a la orden: primero por N° de orden (sin ceros a la izquierda: `002026110003` = `OP-202611-0003`) + CUIT; si no, por CUIT + importe retenido (±$1) en el mes. Avisa retención distinta, orden de otra sociedad, N° ya cargado. Al guardar: PDF en `extractos-bancarios/certificados-retencion/<SOC>/<N°>.pdf`, `ordenes_pago.nro_comprobante_retencion` y `certificado_retencion_path`, y opcionalmente mail al proveedor (con copia interna) solo con el certificado (`enviar-pago-proveedor`, modo `certificado_sicore`) y `certificado_enviado_en`.
- **✉️ Reenviar** manda el certificado de SICORE guardado en vez de la constancia interna del panel.
- Probado con el certificado real 0000-2026-000007 (SUDES → Delec, OP-202611-0003, $209.420). **Requiere:** correr `sql_certificados_retencion.sql` y redeployar `enviar-pago-proveedor`.

### 👤 Perfil de instructor reorganizado (10 Dic 2026, v178–v180)
- El rol `instructor` ya **no ve Alumnos** en el menú (veía los datos de contacto de todos y podía editarlos). Ve a sus alumnos desde la pestaña Inscriptos de cada uno de sus cursos.
- **Instructores (v180):** el instructor ve la lista en **solo lectura** (activos; nombre, especialidades, institución, email; sin teléfono, notas, estado de plataforma ni edición), para encontrar colegas. El buscador de Instructores y el de «👥 Invitar colaborador» del agente de cursos buscan también por **especialidad**. (De paso: `loadUsuarios()` no existía y el modal de invitar podía fallar.)
- **✉️ Invitar al panel** (Instructores, solo admin): lista de instructores activos con email; marca «Sin email» o «Ya tiene usuario»; se tildan y se manda la invitación de a uno con `invitar-usuario` (rol instructor, llega el mail para crear la contraseña). No toca a quien ya tiene usuario (la función le cambiaría el rol).
- **Programa MSP** aparece solo para los instructores asignados (`curso_instructores`) a algún curso de línea «MSP / Convenio»: clase `inst-msp` en el body, calculada al cargar. Adentro ven solo la pestaña **Prácticas y asistencia** (sus prácticas); Tablero, Residencias, Padrón, Validaciones y Documentos quedan para admin y el rol `ministerio`.
- **Reglas de base: `sql_rls_instructores.sql`** (correr en Supabase): políticas restrictivas que solo actúan con rol instructor. Lista blanca de tablas (todo lo demás cerrado: finanzas, contabilidad, proveedores, comunicaciones…); sus cursos = asignado en `curso_instructores` (por email de su ficha) o `cursos.creado_por` = su nombre; tablas con `curso_id` filtradas a sus cursos; alumnos solo de sus cursos (sin alta ni baja); instructores: edita solo su ficha; chats, mensajes internos y notificaciones propios; reuniones solo de sus prácticas. **Para todos los no admin:** en `usuarios` solo se edita la fila propia y sin cambiar rol, permisos, límite de IA, nivel MSP ni WhatsApp (antes cualquiera podía hacerse admin por la API). Al final del script: controles y cómo deshacerlo. Un curso asignado solo por `instructor_nombre` (dato viejo) deja de verse: vincularlo en `curso_instructores`. Usuarios instructor sin ficha en Instructores con su mismo email no ven ningún curso.

### 🎥 Reuniones virtuales separadas de los resúmenes + Meet para instructores del programa (10 Dic 2026, v181)
- La página Reuniones tiene dos vistas (se recuerda la última): **🎥 Reuniones virtuales** (agendadas por Meet: `meet_url`/`google_event_id`; botón Agendar con Meet) y **📝 Resúmenes de reuniones** (audios desgrabados; Agente y + Nueva reunión). Una reunión de Meet a la que se le subió audio aparece en las dos.
- **Instructores asignados a residencias del convenio** (clase `inst-msp`) ven «Reuniones» con solo la vista virtual y pueden **agendar con Meet** para sus residencias (ámbito fijo «Programa de residencias», solo sus cursos), ver respuestas, abrir acceso, cancelar y ver quién entró. No pueden eliminar reuniones.
- `reunion-meet` (**redeployar**): admin todo; instructor solo si está asignado a algún curso MSP, y cada acción se limita a reuniones `ambito='msp'` de sus cursos (`estado` solo admin).
- **SQL: `sql_rls_instructores_reuniones.sql`** (el instructor ve las reuniones del programa de sus residencias, no solo las atadas a una práctica; ya incluido en `sql_rls_instructores.sql`).
- **v182:** el instructor ya no ve el botón 🗑 de eliminar curso (`admin-only-el`, también oculto para comunicaciones y logística), ni el de eliminar reunión en las tarjetas, ni el «+ Nuevo» del topbar fuera de Tareas y Cursos. `.pgt`/`.pgs` (títulos de Reuniones y otras páginas) tenían clase sin estilo: ahora igual que `.pg-title`.
- **Manual de uso para instructores** (doc de Claude: https://claude.ai/artifact/KzcU4A3BB2wEJjZKTFjWsh) con 11 capturas marcadas, sacadas del panel real con datos inventados (Edge headless por CDP + `sb()` simulado; script en el scratchpad de la sesión, no en el repo). Para rehacerlas tras cambios grandes de pantalla: mismo método.

### 💬 Chats más prolijos, borrar mensajes y conversaciones (10 Dic 2026, v183)
- **Lista de conversaciones** con buscador, avatar de color por persona, último mensaje («Vos: …»), hora/día y contador de no leídos. **Hilo** con separadores por día (Hoy / Ayer / fecha), burbujas con hora y «leído», caja de texto que crece (Enter envía, Shift+Enter baja de línea).
- **🗑 en cada mensaje propio** (aparece al pasar el mouse): lo borra para los dos (DELETE con `from_user_id` = uno mismo).
- **🗑 Eliminar conversación:** la saca solo de la lista propia (columna `mensajes_internos.oculto_para uuid[]`); a la otra persona no se le borra nada y, si vuelve a escribir, la conversación reaparece. **SQL: `sql_chats_ocultar.sql`** (sin correrlo, todo funciona salvo «Eliminar conversación», que avisa).
- **Inscriptos:** el estado de cada alumno era un select negro (`#1A1D2E` fijo) con texto casi invisible en modo claro. Ahora es una etiqueta con el color del estado. De paso, 7 textos usaban `color:var(--al)` (un ámbar al 12% de opacidad, pensado para fondos): pasaron a `var(--am)`; entre ellos el cartel «Pendiente de aprobación» de certificados.
- **v184:** Reuniones pasó a ser **dos ítems del menú** (grupo Inicio): «Reuniones virtuales» (`nav-reuniones`, el que también ven los instructores del programa) y «Resúmenes de reuniones» (`nav-reuniones-res`, solo admin, con el contador de audios en proceso). Ambos abren la misma página con `reunIrVista(v,el)`; la barra de vistas dentro de la página quedó oculta.
- **v185:** el instructor también tiene **📴 Sin conexión** en sus cursos (exportar a Word y volver a subir con comparación), sin el checklist de tareas ni los datos de gestión (línea de negocio, arancel, descuento colegio): no se exportan ni se aplican aunque vengan en el Word. Comunicaciones y logística siguen sin el botón.

### 🏛 Conector Metanoia: altas y cambios del Programa MSP + carga inicial (10 Dic 2026)
- **Pedido de Mario:** ajustar la base del programa por el conector a medida que avanzan las visitas, sin depender de Tomás. `metanoia-mcp` v1.2.0: ámbito MSP = cursos con línea «MSP / Convenio» y circuito «residentes», sus inscripciones y asignaciones, y los alumnos con `msp_tipo` sin cursos fuera del programa. Se decidió limitar **por ámbito** (no «solo filas creadas por el conector», que dejaba sin poder corregir la carga inicial).
- **Altas nuevas (solo MSP):** `cursos` (nombre + msp_residencia; línea, circuito, arancel 0, aprobado para publicar y fechas del período las pone el conector), `inscripciones` y `curso_instructores`. Referencias dentro del mismo pedido por `alumno_dni` y `curso_nombre`, que se resuelven a ids al confirmar. Rechaza duplicados (DNI comparando solo dígitos, nombre de curso, alumno ya inscripto, instructor ya asignado), también si aparecen entre la propuesta y la confirmación. Un alumno del programa se da de alta con DNI.
- **Cambios en lo MSP:** cursos solo campos de datos (`MSP_CURSO_CAMPOS`: nunca estado, aprobaciones, certificados, arancel ni línea); alumnos del programa también los campos `msp_*`; inscripciones estado/notas; asignaciones rol. Fuera del MSP todo sigue igual que antes.
- **Lotes de hasta 100** si todas las operaciones son del programa; si no, 20. Propuesta → confirmación → historial → deshacer sin cambios. Nada dispara la plataforma e-learning (el envío sale solo de los botones del panel).
- Probado con 30 controles sobre una base simulada. **Requiere redeployar `metanoia-mcp`** (desde GitHub raw, con «Verify JWT» desactivado como está).
- **Carga inicial del paquete de Mario** (57 cursos, 364 residentes, 49 asignaciones, 364 inscripciones): script SQL idempotente en `files_mario/convenio_msp/` (fuera de git, datos personales), probado en un Postgres en memoria corriéndolo dos veces. Miranday Fuentes ya existía (DNI con puntos): se le completan los datos del programa sin pisar lo cargado. 22 residencias quedan sin instructor asignado.

### 💸 Descuento de cheques de Fenix + Echeq como anticipo de cliente (11 Dic 2026, v187)
- **Echeq de Fenix del 19/11/2026** (6 por sociedad, $20M c/u): se registran como recibidos con el criterio del balance (Debe 1.1.01.005 Cheques en cartera / Haber 2.1.07.001 Anticipos de clientes, origen `echeq_anticipo_recibido`) y quedan marcados `[EN CARTERA: anticipo de cliente]`. El panel trata esa marca igual que `[EN CARTERA 30/06]` (`feEsAnticipoCartera`): al facturar el mes, 🧮 Contabilizar cobro → ese cheque aplica el anticipo (Debe Anticipos / Haber Deudores), aunque el cheque ya esté descontado o depositado.
- **Descuentos del Macro** (origen `cheque_descuento`, un asiento por liquidación): Debe Banco (neto) + 5.3.01.001 Intereses + 1.1.03.012 IVA 10,5% sobre el interés + 1.1.03.003 Percepción IVA / Haber 1.1.01.005 por el nominal. SUDES op. 130-9894825 (19/11, cheque Dic-26 70963662, neto $19.418.085,55); POINTERS op. 130-10016378 (10/12, cheque Ene-27 70963707 + Echeq Feb-27 71208015, neto $37.668.282,86). Los cheques quedan «Descontado» (estado agregado al constraint de `cf_cobranzas`: el panel ya lo ofrecía y la base lo rechazaba).
- Saldos por rubro: «Anticipos de clientes» ahora cuenta los cheques marcados que todavía no tienen factura aplicada (`numero_factura` vacío), estén o no descontados; «Cheques en cartera» solo los pendientes o vencidos.
- **SQL: `sql_descuento_cheques_fenix_202612.sql`.** Liquidación de Norgreen (mayo 2025) no se carga: ejercicio cerrado. Criterio a confirmar con María: descuento con recurso (¿«Valores descontados»?) e interés entero a gasto. Los créditos del banco se concilian al importar los extractos de noviembre y diciembre.
- **Cuenta regularizadora (decisión de Tomás, 11 Dic 2026, v188):** el descuento con recurso ya no acredita la cartera sino la cuenta nueva **1.1.01.010 «Cheques de terceros descontados (regularizadora)»** (saldo acreedor, en las dos sociedades). El cheque sigue en 1.1.01.005 hasta que vence. Los cheques llevan la marca `[DESCONTADO CON RECURSO]`. Al abrir Cash Flow (admin), `_bajaDescontadosVencidos()` asienta solo la baja de cada uno ya vencido (Debe 1.1.01.010 / Haber 1.1.01.005, fecha del vencimiento, origen `cheque_descontado_baja`, una vez por cheque). **Si el banco rechaza un cheque**, no se espera al vencimiento: se registra a mano el débito (Debe 1.1.01.010 / Haber Banco) y se saca la marca. «Saldos por rubro» muestra la regularizadora y cuenta los descontados sin vencer dentro de la cartera.

### 🔎 Alumnos: filtros por residencia e institución (11 Dic 2026, v189)
- En la barra de Alumnos, dos desplegables: **residencia** (`alumnos.msp_residencia`) e **institución** (`alumnos.institucion`, agrupada sin espacios de más), cada opción con su cantidad y «Sin dato» al final. Se combinan con el buscador (que ahora también busca por DNI) y muestran «N de M». La tarjeta del alumno muestra la residencia y el año.

### ⛔ Baja de bienes de uso por siniestro, venta o desuso (11 Dic 2026, v190)
- **Bienes de uso → ⛔ Baja** (en cada bien que ya amortiza): motivo (siniestro — destrucción total / venta / desuso), fecha, indemnización reconocida por el seguro o precio de venta, detalle. Vista previa con valor de origen, amortización acumulada a la fecha, valor neto y resultado.
- Al confirmar: (1) asienta la amortización que falte **hasta el mes de la baja inclusive** (cuota entera del mes); (2) asiento `ajuste`, origen `baja_bien_uso` (origen_id = bien): Debe amortización acumulada + **1.1.05.006 Indemnización de seguros a cobrar** (o 1.1.02.002 si es venta) / Haber valor de origen; la diferencia a **5.5.01.001 Pérdida por siniestro y baja de bienes de uso** o **4.3.01.001 Resultado por baja de bienes de uso (ganancia)**; (3) el bien queda `estado='baja'` con la fecha y una nota. Si ya hay amortización asentada después de la fecha de baja, no deja (hay que anular esos asientos).
- `_buPendientes` ahora amortiza los bienes con fecha de baja hasta ese mes (antes un bien marcado «De baja» a mano no se amortizaba nada).
- **SQL: `sql_baja_bienes_uso.sql`** (cuentas 1.1.05.006, 4.3/4.3.01/4.3.01.001, 5.5/5.5.01/5.5.01.001 en SUDES y POINTERS).
- **Camioneta de POINTERS** (Vehículos, alta 11/2024, origen $33.986.411,63, 60 meses, cuota $566.440,19): accidente con destrucción total. Dar de baja **antes** de calcular la amortización general; con baja en noviembre, neto contable $17.559.646,03. Cuando el seguro pague: Debe Banco / Haber 1.1.05.006. A confirmar con María: cuota entera del mes de la baja, y el tratamiento impositivo (reemplazo de bienes de uso).

### 🚚 Remitos (11 Dic 2026, v191)
- **Inventario → 🚚 Remitos:** constancia de **entrega**, **préstamo** (con devolución prevista) o **recepción** de equipos e insumos, numerada por sociedad `R-0001-00000001`. Documento interno «X — no válido como factura» (no es un remito R con CAI de ARCA; si hiciera falta uno fiscal para traslado, se pide aparte).
- Ítems vinculados al inventario (buscador) o libres; cantidad, N° de serie/lote y estado. Contraparte con sugerencias de clientes y proveedores (completa CUIT y domicilio).
- **Stock:** entrega y préstamo descuentan, recepción suma; en una recepción los ítems libres con «Alta en stock» se crean en el inventario. **↩ Devolución** de un préstamo vuelve a sumar; **✕ Anular** revierte. Avisa si no alcanza el stock. Casilla para emitir sin mover stock.
- PDF con logo, datos fiscales, tabla de ítems y firmas (entregó / recibió: firma, aclaración, DNI, fecha). Listado con filtros, buscador (también por N° de serie) y aviso de préstamos sin devolver o vencidos.
- **SQL: `sql_remitos.sql`** (tablas `remitos` y `remito_items`, cerradas para los roles instructor y ministerio).
- Dato visto al armar el primero: en inventario, el código 1941 figura como «SURGICEL SNOW» pero es Surgicel Nu-Knit 1in x 3.5in, y el 1946 figura «SURGICEL UN-KNIT» (es Nu-Knit 6in x 9in).

### 🎥 Grabación automática de prácticas — fase 1 (11 Dic 2026, v196)
- **Relevamiento de la PC de las cámaras** (sesión en esa PC): grabadora Hikvision DS-7632NXI-K2 (32 canales) en 192.168.0.101, graba **en forma continua** las 22 cámaras Hikvision (.201–.222; 18 con micrófono, 3 PTZ). ISAPI disponible (Digest), RTSP 554, ONVIF apagado. En la grabadora la **cámara N es el canal 32+N**. iVMS-4200 para ver/descargar; Codimg Premium con licencia. PC: Windows 11, i7, D: 4 TB (3,6 TB libres), sin Deno/Node/Python (ffmpeg viene dentro de Shutter Encoder). No queda prendida 24/7 (cortes de luz). ~1,3 GB por cámara por hora.
- **Diseño:** no se ordena «grabar»: al terminar cada práctica con sala y horario, un programa en esa PC **descarga de la grabadora** el tramo de las cámaras de la sala (con margen) y lo deja en `D:\grabaciones metanoia\PRÁCTICAS\…`. Si la PC estaba apagada, descarga lo pendiente al volver (mientras la grabadora conserve el tramo).
- **Fase 1 (panel):** tablas `salas` (nombre, cámaras int[], grabar, margen_min) y `grabaciones` (una fila por práctica y cámara: estado pendiente/descargando/lista/sin_video/error/descartada, archivo, tamaño), `curso_clases.sala_id`. **SQL: `sql_grabaciones_salas.sql`** (carga 3 salas provisorias del relevamiento: cámaras 7–10, 4–6 y 13–14; renombrarlas). Pantalla **🏠 Salas y cámaras** (botón en Clases del curso y en Programa MSP → Prácticas, solo admin). Cada clase muestra sala + horario editables en línea y el estado de la grabación; 🎥 abre el detalle (admin: 🔄 reintentar / 🚫 descartar). Nueva práctica MSP con selector de sala. Ministerio no ve nada de esto; instructores leen salas y las grabaciones de sus cursos.
- **Fase 2 (pendiente):** ejecutable (deno compile) en la PC de las cámaras, arranque con Windows, cada 5 min: pide al panel las prácticas terminadas sin grabación (edge function con clave propia del equipo, no cuenta admin), descarga por ISAPI con un **usuario de la grabadora solo de reproducción**, renombra y reporta. **Falta:** confirmar cámaras por sala y nombres, días que guarda la grabadora, si graba audio, crear el usuario de reproducción. Ojo: el 11/12 hubo un aviso de disco que dejó de responder en esa PC.

### 📝 Ideas anotadas el 14 Dic 2026 (para retomar)
- [ ] **Consultar al Dr. Maroni** qué plataformas suele usar su equipo, para ir viendo cómo hacer el sistema (panel / plataforma e-learning) más accesible y adaptado a ellos.
- **Cámaras:** Tomás pidió "cerrar el tema" — ya está en curso, ver "🎥 Grabación automática de prácticas — fase 1" (11 Dic 2026): la Fase 2 ya está programada (ver «fase 2: descargador», 14 Dic 2026); falta instalarla en la PC de las cámaras.
- [ ] **Buscador de catering:** para el armado de cursos — una herramienta que haga un panorama del consumo y precio promedio por persona de catering, para poder ofrecerlo al armar un curso o por secciones distintas (posible integración con el Cotizador PEV / costos del curso). Sin diseño todavía: definir si es búsqueda web (estilo `agente-promociones`) o una lista curada de proveedores con precios cargados a mano.

### 🤝 Integración Agustín: botón "Publicar en e-learning" + fix facturación SUDES (14 Dic 2026)

**Motivo:** preparación para la reunión con Agustín (unión plataforma e-learning + panel, seguridad, control del Ministerio, transferencia de cursos, facturación automática). Cerrados los dos huecos reales identificados: el botón de publicar nunca se había hecho, y la facturación automática de `pago.aprobado` solo facturaba por POINTERS aunque el curso fuera de SUDES.

- ✅ **Botón "🌐 Publicar en / Actualizar en e-learning"** en el detalle de curso (admin, junto a "Colaborar con IA"), oculto para cursos del Programa MSP (línea «MSP / Convenio» — ese programa no se vende por la plataforma). Bloquea si el curso no está **aprobado para publicar** (reusa el gate ya existente de `publicacion_aprobada`). Llama a `sync-elearning` acción `publish_curso` (ya existía del lado de la función, nunca tenía botón) con nombre/descripción/fechas/cupos/arancel/estado; la función ya guardaba el resultado en `elearning_cursos` (`panel_curso_id`). El detalle de curso ahora muestra un badge **"🌐 En la plataforma (id X)"** cuando ya está sincronizado (lee `elearning_cursos` en `selectCurso`). Sin SQL nuevo.
- ⚠️ **No probado contra la plataforma real:** no sé con certeza si Agustín implementó el lado **POST** de `/api/cursos` (el `GET` que trae cursos sí funciona desde el 5 Oct) ni qué valores de `estado` espera Laravel (el panel manda el valor tal cual del panel — "Convocatoria", "Inscripciones", etc. — en vez de inventar una traducción a slugs en inglés/snake_case, para no adivinar dos veces). **Confirmar mañana con Agustín**: ¿existe la ruta POST?, ¿qué vocabulario de `estado` espera?, ¿hace falta mandar línea de negocio o línea `tiene_after`/catering?
- 🐛 **Fix real encontrado y corregido:** `procesarPagoAprobado()` en `sync-elearning` (el enganche automático `pago.aprobado` → factura ARCA) tenía la sociedad **hardcodeada en "POINTERS"** en dos lugares (consulta de `arca_config` y el `sociedad` que manda a `arca-facturacion`) — un resabio de cuando solo POINTERS estaba en producción (16-20 Oct). Como la plataforma es un producto de **SUDES** (Línea C — Cursos), cualquier pago real de un curso de SUDES se habría facturado mal (contra la config de POINTERS, con su CUIT y punto de venta). Corregido: ahora busca el curso real (`elearning_cursos` por `elearning_id` → `cursos.panel_curso_id` → `cursos.sociedad`) y usa esa sociedad; sin `curso_id` en el pago (ej. una suscripción) o sin sociedad cargada en el curso, cae a SUDES por defecto (mismo criterio que ya usa el resto del panel para cursos sin sociedad, ver `index.html` línea ~18700). **Requiere redeployar `sync-elearning`.**
- Sin eventos de pago reales todavía (al 19 Oct seguía sin llegar ninguno con cobro real), así que este bug nunca facturó mal en producción — se corrige antes de que pase, no después.
- **Para la reunión con Agustín, además de lo de arriba:** confirmar fecha de corte de Finnegans para que no facture dos veces (pendiente desde Oct), y mi sugerencia de seguridad: rotar `ELEARNING_WEBHOOK_SECRET` y revisar que el lado de la plataforma no pueda llamar ninguna acción interna de `sync-elearning` sin ese secreto.

### 🎥 Grabación automática de prácticas — fase 2: descargador (14 Dic 2026, v197)
- **Edge function `grabaciones-equipo`** (Verify JWT **desactivado**; autentica con header `x-equipo-clave` = secret **`GRABACIONES_CLAVE`**, falla cerrado): `pendientes` registra la señal de vida en `grabaciones_equipos`, crea las filas de `grabaciones` (una por cámara de la sala) de las prácticas con sala y horario terminadas hace más de 10 min (últimos `dias`, salta cursos cancelados y salas con «grabar» apagado), actualiza el tramo si cambió el horario y devuelve lo pendiente, con error (hasta 5 intentos) o trabado en «descargando» más de 3 h; `estado` marca descargando (suma intento) / lista (archivo, tamaño, duración) / sin_video / error. Una fila descartada no se toca.
- **Programa `tools/grabador/grabador.ts`** (Deno, corre en la PC de las cámaras; instalación en `tools/grabador/LEEME.md`): cada 5 min pide los pendientes, busca en la grabadora por ISAPI (`/ISAPI/ContentMgmt/search`, track = (32 + cámara) × 100 + 1, horas de Salta con «Z», configurable `horaNvr`), baja cada segmento recortado al tramo con `/ISAPI/ContentMgmt/download` (GET con cuerpo XML: cliente HTTP propio sobre TCP con Digest, porque fetch no lo permite), une las partes con ffmpeg a `.mp4` y avisa al panel. Modos `--diagnostico N` y `--probar N desde hasta`. `config.json` (claves) y el log quedan fuera de git. Probado contra una grabadora y un panel simulados (Digest, chunked, 2 segmentos recortados, sin video).
- **Panel:** 🏠 Salas y cámaras muestra la última conexión de la PC de las cámaras (🟢 ≤ 15 min / 🔴).
- **Pendiente:** correr `sql_grabaciones_fase2.sql`; cargar el secret `GRABACIONES_CLAVE` (valor en `C:\Users\tomas\metanoia-secretos\GRABACIONES_CLAVE.txt`, fuera de OneDrive); deployar `grabaciones-equipo` con Verify JWT desactivado; en la PC de las cámaras: usuario de solo reproducción, instalar y probar (`--diagnostico`, `--probar`, verificar la hora del video), tarea programada; cargar salas reales y asignar sala a las prácticas.

### 🔌 Conector Metanoia para el equipo de comunicaciones (14 Dic 2026)
- `metanoia-mcp` ahora acepta también el rol **`comunicaciones`** (Flor y Dani), con un set de herramientas propio y **sin SQL libre ni finanzas**: `listar_conversaciones`, `ver_conversacion`, `listar_publicaciones`, `listar_reglas_agente`, `listar_cursos` (lectura) y `marcar_feedback`, `comentar_feedback`, `escalar_conversacion` (acciones, equivalentes a 👍/👎, comentario y 📤 Escalar del panel). Tablas tocadas: solo `mensajes_publico`, `agente_mejoras`, `publicaciones`, `cursos` (lectura). No envía mensajes al público. Cada uso queda en `asistente_consultas_log`.
- La consulta libre (`asistente_consulta`) sigue exigiendo rol admin en la base, así que no se puede usar con el token de una usuaria de redes.
- **Redeployar `metanoia-mcp`** (Verify JWT desactivado). Cada una lo agrega en Claude → Personalizar → Conectores con la dirección `https://jppxmdvddvbsvymogvcp.supabase.co/functions/v1/metanoia-mcp` e inicia sesión con su usuario del panel.

### 🔐 Auditoría de seguridad y corte de ruta con Agustín (15 Dic 2026)
- **Hecho:** secreto de las tareas programadas (`CRON_SECRET`) rotado en Supabase y en los 4 jobs de pg_cron (el anterior ya no autoriza); 6 tablas que estaban abiertas sin sesión pasaron a «solo autenticados» (`sql_seguridad_cerrar_anon.sql`, corrido); la URL del repositorio local ya no lleva token; revisadas las facturas emitidas, sin comprobantes ajenos. **No escribir secretos en este archivo: el repositorio es público.** El informe detallado de la auditoría vive solo en la copia local `auditoria_seguridad_*.md` (ignorada por git).
- **Pendiente:** pasar a privados los buckets `Facturas`, `impuestos-vep`, `curso-archivos` y `mensajes-media` con enlaces temporales firmados (cambio de código); limitar `panel_errores` (INSERT sin sesión, a propósito) en tamaño o frecuencia; probar con un usuario de cada rol (instructor, ministerio, comunicaciones) que no lee tablas ajenas; rotar `ELEARNING_WEBHOOK_SECRET` y la clave de AssemblyAI; revisión de seguridad de la plataforma por Agustín.
- **Integración con la plataforma:** ver `spec_integracion_responsabilidades.md` (quién hace qué, **identificación por CUIT**, preguntas para Agustín) y la sección 7 de `spec_api_elearning_laravel.md` (instructores por CUIT). Botón «🔎 CUIT desde DNI» en Alumnos e Instructores (v198): calcula el CUIT y lo confirma en el padrón de ARCA comparando el nombre; falta terminar la carga masiva y el mail de confirmación de datos a quienes se cargaron a mano.

### 📌 Agenda para mañana (16 Dic 2026) — Reuniones de la semana y material para La Plata
- **Revisadas las 7 reuniones del 10 al 15/12** (HPMI, HPSB ×2, Orán, Papa Francisco, Dr. Vergara, técnico Agustín). Cambios nuevos que piden a la plataforma, a sumar como sección al documento `spec_integracion_responsabilidades.md` (pendiente de OK de Tomás): (1) contenido del curso UNT dentro de la plataforma; (2) programas por residencia cargados para la IA (neurocirugía, cardiología, 6 áreas HPMI); (3) cursos propios de instructores = negocio del instructor, con autor, propiedad intelectual y arancel; (4) reporte de horas certificadas por instructor con importe ($50.000/hora neta); (5) topes de cupos de especialistas por hospital; (6) video de prácticas hechas en Orán asociado a la práctica; (7) jornadas fuera de sede (Orán, residencias del norte); (8) accesos por etapas (referentes primero); (9) app móvil a evaluar; (10) plataforma gratuita durante el programa; (11) materiales que salen del diseño de cursos → Valentina/Amparo.
- **Material comercial para La Plata:** presentación PowerPoint + PDF con todas las funciones del sistema, para que George Casillas (Medical Sim) se reúna con el centro de La Plata (venta de la plataforma o suscripción). Después se lo pasa a Mario para sumar las líneas de negocio. Archivos: `Metanoia_Plataforma_Presentacion.pptx` y `.pdf` (carpeta Descargas). Sin datos internos ni financieros.
- **Siguen pendientes:** mandar a Agustín el documento de responsabilidades y las 6 preguntas; terminar de revisar los CUIT en Alumnos/Instructores y la carga masiva + mail de confirmación (no se envía sin OK); buckets públicos a privados; rotar ELEARNING_WEBHOOK_SECRET y la clave de AssemblyAI.

### 📝 Idea anotada el 15 Dic 2026 (para retomar el 16/12) — Angels Initiative / Body Interact en cursos de ACV
- En la reunión con el Hospital San Bernardo (HPSB) Mario contó que el examen final de sus capacitaciones de ACV es una simulación hecha en **Angels Initiative** (campus gratuito, según dijo él), con el modo **Body Interact** (paciente virtual interactivo: se lo interroga, se lo examina, se ven signos vitales y, por ejemplo, se le cae el brazo). La transcripción la escribe «Angels». Campus: https://www.angels-initiative.com/lms/group/154 (médicos, 14 simulaciones) y /group/156 (emergencias prehospitalarias, 3 simulaciones). **Verificar entrando al campus si de verdad es gratuito** (la búsqueda no lo confirma).
- **Idea:** cargar el enlace como material recomendado en la pestaña Archivos de los cursos de ACV (y mencionarlo al agente de cursos como recurso externo). Diferencia con lo nuestro: los escenarios clínicos proyectables (IA + monitor con signos vitales y sonidos) no reaccionan a las decisiones del alumno; Body Interact sí. Sin decidir si conviene replicar algo parecido.
- Del mismo pasaje: **Tomás** (no Gabriela; la transcripción atribuyó mal al hablante) espera el chaleco de simulación para importar su base de sonidos reales; la carga de sonidos reales de auscultación (bucket `auscultacion`, ver «Pendiente — Sonidos reales») queda a cargo de Tomás cuando llegue.

### 📝 Anotado el 16 Dic 2026 — llegó el chaleco de simulación (BHS): base de sonidos reales
- **Llegó el chaleco.** Tiene una PC propia con su software; la idea es iniciar sesión del panel desde esa PC para subir los sonidos. **A cargo de Tomás.**
- **Primero relevar en esa PC:** (1) si los sonidos son archivos sueltos (`.wav`/`.mp3`) o están en una base interna del programa; (2) qué sonidos trae y cómo se llaman (corazón normal, S3, soplos, sibilancias, crepitantes, ruidos respiratorios); (3) peso total; (4) si el software tiene opción de exportar. Si la base está protegida o cifrada, revisar la licencia o consultar al proveedor antes de sacarla.
- **Lo que falta construir (Claude), una vez que se sepa el formato:** crear el bucket `auscultacion` en Supabase; una pantalla admin para subir los sonidos y asignarlos a cada tipo; reemplazar la síntesis Web Audio de `_toggleSonidoEsc` por `fetch + decodeAudioData + loop` (mismo botón y volumen). Ver «Pendiente — Sonidos reales (Opción A)».
- **Pasar la lista de nombres de archivos** para armar la correspondencia sonido ↔ escenario.

### 🔐 Archivos privados en Storage — paso 1 hecho (16 Dic 2026, v199)
- **Panel:** los archivos de Facturas, VEP, cursos y las imágenes de chats se abren con **URL firmada de 1 hora** (`urlFirmada`, `abrirArchivo`, `<img data-sto>` con hidratación automática). Si el bucket todavía es público, o la firma falla, usa la URL de siempre: **funciona igual con los dos estados**.
- **Funciones `leer-factura` y `leer-prestamo`** (**redeployar**): si reciben una URL de uno de esos 4 buckets piden una firmada con permisos de servidor (solo esa lista; nunca extractos ni balances).
- **SQL: `sql_storage_privado.sql`**, en dos pasos: **A** (permisos de lectura para firmar, restrictivas para `ministerio` e `instructor`, y cierre de `reuniones-audio`, que dejaba **subir y leer sin sesión**) y **B** (pasar los 4 buckets a privados, con «deshacer»). Correr A, probar, recién ahí B.
- **Quedan públicos a propósito:** `certificados` (el QR lleva a esa URL) y `firmas-instructores` (se dibujan en el diploma).
- **Pendiente:** probar con un usuario de cada rol; limitar `panel_errores` (INSERT sin sesión); rotar `ELEARNING_WEBHOOK_SECRET` y la clave de AssemblyAI.
- **Documento para Agustín** (`spec_integracion_responsabilidades.md`): sumada la sección 1.6 (A24–A30) con los cambios que surgieron de las reuniones del 10 al 15/12.
- **Firmas y certificados privados (16 Dic 2026, v200):** `firmas-instructores` y `certificados` también pasan a privados en `sql_storage_privado.sql`. Las firmas las lee un admin, o un instructor solo si es la suya o la de un co-instructor de sus cursos (`puede_ver_firma`); el diploma las baja con URL firmada. El diploma **se manda como adjunto** (no hay link), y `certificados` no lo usa ningún flujo actual. **Firma de Mario:** hoy es `firma-mario.png` dentro del repositorio público; subirla a `firmas-instructores/ceo-mario.png` (el panel la busca ahí primero) y después sacarla del repo (el historial de git la conserva).

### 🏛 Padrón del programa MSP 2026–2027 aplicado (16 Dic 2026)
- Fuente: Excel de Mario «Actualizacion plataforma - padron 2026-2027.xlsx» (fuera de git, datos personales). Aplicado con script y service role; respaldo previo y ids creados en `backups/msp_padron_2026_2027_antes_20261216.json` (fuera de git).
- **Hecho:** curso nuevo «Residencia Medicina Gral. y Familiar · Orán» (copiado de los otros cursos de Orán); 51 altas de residentes con su inscripción; 84 bajas (`msp_baja` = 16/12/2026, inscripción en estado «Baja», no se borra nada); 214 residentes actualizados (año, residencia, sede, email, teléfono); 4 cambios de curso (la inscripción vieja pasa a Baja y se crea la nueva: Guerrero → PB Endocrinología · Oñativia; Cortez, Melgar Parada y Rodriguez → Diagnóstico por Imágenes · Tomógrafo del Estado); 3 cursos sin residentes cerrados como **Completado** (PB Nefrología y PB Nutrición Clínica de Oñativia, Tomografía Computada SE); 23 instructores nuevos asignados como **titulares** por especialidad + hospital.
- **Control:** las inscripciones activas por curso coinciden con la hoja `cursos` de Mario en los 58 cursos, salvo los 3 omitidos (334 esperados, 331 cargados). 360 controles sin fallas.
- **Quedaron afuera a propósito (para Mario):** Abalos (figura como alta pero renunció el 01/10/26); Valente y Mastrandrea (mismo DNI, cargar cuando se confirme); Vargas y Correa mantienen su año (promoción pendiente, quedó anotado); Puebla sigue activo (renuncia desestimada). Instructores sin asignar: Cuevas y Martinich (materia de núcleo, no hay curso de residencia), Elena (su curso, PB Nutrición Clínica, se cerró) y Guzmán José Federico (homónimo del instructor UNT, datos a confirmar). Falta definir qué instructor UNT asesora a cada no certificado.
- **No se mandaron invitaciones ni se envió nada a la plataforma.** Pendientes de Mario: corregir lo marcado «Datos a confirmar», emails de los 24 jefes de residentes (y si integran el programa).

### 🎥 Grabación automática de prácticas — circuito completo probado (17 Dic 2026, v202–v205)
- **Probado de punta a punta** con una clase de prueba (sala Consultorio, cámara 16, 19:50): el panel creó la fila `pendiente`, la PC de la sede pasó a `grabando` a las 19:45, bajó y comprimió el tramo y subió `cam16.mp4` (39 MB, 22 min) → `listo` a las 20:09; el reproductor del panel lo mostró.
- **Panel:** `sql_grabaciones_fase3.sql` (corrido): 5 salas reales (Sala Frente 4–6, Sala Central 7–10, Sala Multipropósito 11–15, Consultorio 16, Microcirugía 18–19), disparadores que crean/actualizan/cancelan las filas de `grabaciones` al guardar la clase, estados `pendiente→grabando→descargando→subiendo→listo`, bucket privado `grabaciones` (`{clase_id}/cam{NN}.mp4`) con lectura solo admin o instructor del curso (`puede_ver_grabacion`). Formulario **Nueva clase** con hora de inicio, fin y sala; fecha editable en la fila; reproductor por cámara y estado de la PC en el 🎥.
- **Función `grabaciones-equipo`:** acciones `agenda` (qué hacer; también señal de vida), `subir` (URL firmada para `PUT` del mp4) y `estado`. Clave en el secret `GRABACIONES_CLAVE` (header `x-equipo-clave`); la clave se regeneró el 17/12 y vive en `C:\Users\admin\metanoia-secretos\GRABACIONES_CLAVE.txt` (fuera de OneDrive) y en el `config.local.json` de la PC de la sede.
- **Supabase pasó a Pro** (17 Dic 2026): límite global de archivo 2 GB y del bucket `grabaciones` 2 GB. Pendiente aceptar el upgrade gratuito de Nano a Micro Compute (reinicia ~1 min).
- **Programa de la sede** (otra sesión, `agente-grabaciones`, Python): pendiente que guarde el **original** en `D:\grabaciones metanoia\PRÁCTICAS\...\original\`, que se pueda reiniciar sin administrador (tarea con `/RL LIMITED`) y que retome cámaras en `grabando` al arrancar.
- **Pendientes:** política de retención de videos (100 GB incluidos; ~1,2 GB por práctica de 3 h con 4 cámaras); borrar a mano el video de la prueba en Storage (`grabaciones/<id de la clase>/`); confirmar que el consentimiento de grabación cubre guardarlas en la nube; rama `claude/cool-newton-pcs0l8` (nota de CLAUDE.md del estado de las cámaras) sin mezclar.
- **Fechas corridas un día:** `new Date("AAAA-MM-DD")` interpreta UTC y en Salta muestra el día anterior; en columnas `date` usar `fmt(String(x).slice(0,10))` (arreglado en clases y en el selector de reuniones de oportunidades).

### 🎥 Grabaciones: reprogramar una clase (18 Dic 2026)
- **Problema:** al mover la Jornada UNT (Laparo, Capacitación, Keri) del 17 al 18/12, las filas de `grabaciones` que ya no estaban `pendiente`/`cancelada` (listo, sin_video, descartada) conservaron el tramo y el video del 17: el disparador solo reescribía esos dos estados.
- **Arreglo** (`sql_grabaciones_reprogramar.sql`, corrido; la misma función está en `sql_grabaciones_fase3.sql`): `grabaciones_sync_clase` vuelve a `pendiente` (con archivo, tamaño, duración y URL en NULL) las filas `listo`/`lista`/`sin_video`/`error`/`descartada` cuando **cambia el tramo o la sala**. No toca las que están `grabando`/`descargando`/`subiendo`, ni reinicia las descartadas si el tramo no cambió. El video viejo en Storage no se borra solo: se pisa al volver a grabar (mismo nombre) o se borra a mano.
- Las 12 filas de la Jornada UNT pasaron a `pendiente` y la PC de la sede las tomó a las 09:24 (Salta) → `grabando`. Las cámaras 12–15 las había descartado Tomás a mano con 🚫 (el panel no descarta nada por su cuenta).

### 🩺 Monitor de paciente en vivo con control remoto y por voz (18 Dic 2026, v206)
- **Qué es:** el proyector de escenarios clínicos del agente de cursos ahora dibuja un **monitor en vivo** (ECG, pletismografía SpO₂ y respiración con barrido, números con alarma en rojo, valores que cambian de a poco como un paciente real, pitido opcional con tono según la saturación). Ritmos: sinusal, fibrilación auricular, taquicardia ventricular, fibrilación ventricular, asistolia y sinusal con elevación del ST (IAM). Las ondas son sintéticas (modelo matemático), no grabaciones.
- **Control remoto:** botón **📱 Control remoto** en el proyector → QR + código de 6 caracteres. El instructor abre `control-monitor.html` en su celular (sin login) y cambia signos vitales (botones ±), ritmo y **estado del escenario**. Sincroniza por **Supabase Realtime Broadcast** (canal `monitor-CODIGO`, clave anon; probado con 2 clientes y con la página real). Es una simulación sin datos reales: quien tenga el código puede controlarla.
- **Estados con IA:** `agente-cursos` (modo 5) ahora incluye en `<ESCENARIO_JSON>` `ritmo`, `estado_inicial` y 2–4 `estados` (ingreso / deterioro / mejoría / paro) con signos vitales, ritmo, urgencia y `disparadores` ("si hacen X → pasa a Y", guía para el instructor, que decide cuándo cambiar). Los escenarios viejos sin estados andan igual (un estado único con sus signos).
- **Por voz:** en el celular, botón de **mantener apretado y hablar** (Web Speech API, es-AR) o **escucha continua** (la orden debe empezar con «monitor»); también cuadro de texto y **↩ Deshacer**. El intérprete es `monitor-voz.js` (sin IA, sin costo): «frecuencia cardíaca ciento veinte», «subí la saturación 5», «presión 90 sobre 60», «fibrilación ventricular», «pasá al estado 2», «signos normales», «activá el pitido». 25 pruebas en verde.
- **Probado** con la página real: monitor + control en dos pestañas, órdenes de punta a punta (valores, estado, ritmo, pitido), sin errores de consola. No probado todavía el micrófono en un celular real ni el audio del pitido.
- **Deploy pendiente:** redeployar `agente-cursos` (prompt con estados) desde GitHub raw. El panel y el control salen con el `git push`.
- **Pendiente / ideas:** monitor libre sin escenario de IA; sonidos de auscultación reales (hoy son sintéticos, ver «Sonidos reales»); más ritmos (bloqueos AV, flutter).

### 🔊 Sonidos de auscultación reales (18 Dic 2026, v207)
- **Qué:** 15 grabaciones reales de un **maniquí clínico** (dataset **HLS-CMDS**, Torabi/Shirani/Reilly, IEEE Data Descriptions 2025, **CC BY 4.0**, bajado de archive.ics.uci.edu/dataset/1202) reemplazan la síntesis en el proyector: corazón normal, S3, S4, soplos sistólico / telesistólico / diastólico, taquicardia, fibrilación auricular, bloqueo AV, pulmón normal, sibilancias, roncus, frote pleural, crepitantes finos y gruesos. Archivos en `sonidos/` (1,4 MB, WAV mono 4 kHz) con `LEEME.txt` (cita, licencia y modificaciones) y `catalogo.json` (archivo original de cada uno). **El crédito CC BY va visible al pie del proyector**; no sacarlo.
- **Cómo se armaron:** de cada tipo se eligió el clip más limpio (mejor relación señal/ruido entre latidos), se quitó la continua, pasa-altos 20 Hz, recorte a un número entero de ciclos cortando en el silencio entre latidos (corazón) o 2 respiraciones (pulmón), unión de 40 ms y normalización (las originales venían muy bajas). Se repiten sin corte audible en las pruebas numéricas, **pero no se escucharon (no hay forma de auditarlas desde acá): conviene que Tomás las oiga antes del evento**.
- **Uso:** el botón 🔊 Sonido del proyector usa la grabación real según el `sonido` del escenario (si falla la carga, cae a la síntesis vieja; `bradicardia` sigue sintética). Desde el celular: tarjeta **🔊 Auscultación** con botones y por voz («poné sibilancias», «escuchar crepitantes gruesos», «sin sonido»); suena en la PC del proyector. `silenciá` apaga pitido y sonido.
- `agente-cursos`: lista nueva de valores válidos de `sonido` en el prompt (**redeployar**).
- **Pendiente:** las grabaciones son de maniquí, no de pacientes; cuando se pueda, sumar la biblioteca del **chaleco BHS** (la Dra. Gabriela Orzuza dijo el 15/12 que su base actual «no es muy real» y que espera el chaleco; **no existe ninguna página web aparte**). Revisar la licencia del chaleco antes de publicar sus archivos en el repo público.

### 🎤 Micrófonos y sonido por estado (18 Dic 2026, v208)
- **Sonido por estado:** cada estado del escenario trae su `sonido` (auscultación de ese momento). Al avanzar o retroceder de estado cambia el sonido solo; `silencio` y los ritmos de paro (FV, asistolia) lo cortan; **↩ Deshacer** también lo restaura. `agente-cursos` genera `sonido` por estado (**redeployar**). Antes el sonido se quedaba tirado al cambiar de estado.
- **Micrófono del chat del agente de cursos** (`toggleGrabacionCursoIA`): ahora muestra tiempo y nivel de entrada en vivo, entrega datos cada segundo, espera 0,7 s al cortar para no comerse la última palabra, fuerza el corte si no llega el evento, corta solo a los 5 min, se apaga y descarta si se cierra el asistente, avisa si el micrófono casi no captó nada, y usa cancelación de eco/ruido/ganancia explícitas. `transcribir-audio` (**redeployar**) manda a Whisper vocabulario del dominio (`prompt`), `temperature 0` y descarta las frases de relleno que Whisper inventa en los silencios.
- **Micrófono del control remoto:** pasó de «mantener apretado» (se cortaba al mover el dedo y en cada pausa) a **tocar para empezar / tocar para terminar**, escucha de corrido, aplica cada frase al terminarla, retoma solo cuando el navegador corta, descarta repeticiones del reconocimiento de Android, no pierde lo último dicho al terminar y se apaga a los 8 s sin hablar. Probado con un reconocimiento de voz simulado; **falta probarlo con voz real en el celular**.
- **iPhone (v209):** el control no andaba en Safari: no permite la escucha continua ni reiniciarla sin tocar, y el botón decía «Escuchando» sin que el micrófono hubiera arrancado. Ahora en iPhone es **una orden por toque** (corta sola al terminar la frase), el botón solo pasa a «Hablá ahora» cuando el navegador confirma el arranque, y si no arranca en 4 s dice por qué (dictado desactivado en Ajustes → General → Teclado, permiso de micrófono del sitio, idioma es-AR no soportado → reintenta con es-ES). La escucha continua con «monitor» queda solo para Android/PC. Probado con un iPhone y un Android simulados; **falta probar con el iPhone real**.

### 🐛 Fix (18 Dic 2026, v210) — los diplomas no se enviaban por mail
- **Causa:** `enviarDiplomaEmail` y `enviarTodosLosDiplomas` mandaban `instructores:instructor`, una variable que ya no existe desde que el diploma pasó a firmantes dinámicos (commit `9d6921e`). Daba `instructor is not defined` y **ningún diploma salía por mail** (ni individual ni «Enviar a todos»), sin llegar siquiera a la función.
- **Arreglo:** nuevo `_textoFirmantesMail(firmantes)` arma el texto con los nombres de los firmantes del diploma. Sin cambios en `enviar-diplomas` (no hay que redeployar).
- **Aparte, sin confirmar:** en `ordenes_pago` ningún certificado de retención de SICORE figura guardado ni enviado (solo las 2 órdenes de julio de Finnegans tienen número y ninguna tiene PDF ni `certificado_enviado_en`; el de Delec del 9/12 no quedó registrado). El flujo parece bien armado y necesita `enviar-pago-proveedor` redeployada; falta saber si el problema es ahí.

### 📘 Biblioteca y programas (21–22 Dic 2026, v212–v218)
- Menú **Cursos → Biblioteca** (`pg-biblioteca`): contrato con el Ministerio (solo admin), programa de residencias y programas por residencia/práctica (admin e instructores), biblioteca general (todos). Tablas `biblioteca_documentos` / `biblioteca_paginas`, búsqueda `biblioteca_buscar`, bucket privado `biblioteca` (`sql_biblioteca.sql`). Carga de carpeta completa con residencia e instructor sugeridos. En el chat, `[texto](#bib:<id>:<página>)` abre el documento en esa página.
- **v218:** edge function **`biblioteca-ia`** (solo admin, `claude-sonnet-5-6`): «📖 Leer con IA» transcribe PDFs escaneados página por página (el navegador manda las imágenes de a 4; se puede detener y retomar sin pagar dos veces) y «✨ Resumir con IA» deja el resumen en **borrador** con citas de página para revisar y aprobar. Botones por documento y por lote (el lote no incluye el contrato).
- ✅ `biblioteca-ia` deployada y probada con un escaneo real (22/12). `RM 1614` y `RM 0325` no son programas: pedir los de Medicina Familiar RIAPS y Cardiología San Bernardo.
- **Pendiente:** leer los escaneados restantes, generar y aprobar resúmenes; conectar `agente-cursos` a los resúmenes aprobados según el rol (el contrato solo para admin), búsqueda en el texto y citas con enlace a la página.

### ✅ Descuento de cheques: criterio confirmado (23 Dic 2026, v221)
- La contadora confirmó usar la cuenta regularizadora 1.1.01.010, un solo asiento para los intereses y discriminar el crédito fiscal de la operación (computable). El Resumen para Auren ahora incluye ese IVA y percepción (antes solo tomaba el del extracto).
- **IVA en otro período (v223):** si el IVA de un asiento del banco se toma después, se agrega «[IVA AAAA-MM]» a su descripción (el resumen para Auren y la pestaña IVA lo computan en ese mes; la fecha del asiento no cambia). La pestaña IVA también suma el IVA del extracto y del descuento de cheques (v222). Primer caso: descuento SUDES del 19/11 → 2026-12 (noviembre ya enviado).
