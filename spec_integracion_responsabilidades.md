# Integración Panel ↔ Plataforma e-learning: quién hace qué

**Para:** Agustín (plataforma Laravel, plataforma.metanoiasmx.com)
**De:** Tomás Larrán (panel de gestión de Metanoia SMX)
**Versión:** 3 — 15/12/2026
**Complementa a:** `spec_api_elearning_laravel.md` (v2, con los formatos de cada endpoint y evento). Este documento no lo reemplaza: ordena **qué hace cada parte** y en qué orden. Los detalles de formato están en esa spec y se citan por sección.

---

## 0. Reglas que valen para todo

1. **El CUIT es la clave de todo.** Alumnos, instructores, clientes, pagos y facturas se identifican por CUIT (11 dígitos, sin guiones; si llega con guiones, el panel lo normaliza). No se usa el DNI ni el email para reconocer a una persona. El email solo se usa como respaldo cuando el CUIT viene vacío. De ahí sale la facturación de ARCA.
2. **Dos sistemas, dos bases.** El panel (Supabase/PostgreSQL) y la plataforma (Laravel) no comparten base ni código. Se hablan solo por HTTP y JSON.
3. **Cada dato tiene un dueño.**
   - Cursos, instructores y datos de gestión: nacen en el **panel** y se publican a la plataforma.
   - Registro de alumnos, pagos y facturas: nacen en la **plataforma** y se informan al panel.
4. **Todo es idempotente.** Mandar dos veces lo mismo no duplica nada (se reconoce por CUIT, o por el `id` del evento).
5. **Los secretos no van en este documento ni en el repositorio.** El token de la API y el secreto del webhook se pasan por un canal privado.

---

## 1. Qué tiene que hacer Agustín (plataforma)

### 1.1 Bloquea la facturación (prioridad alta)

| # | Tarea | Detalle |
|---|---|---|
| A1 | **Mandar `pago.aprobado` al webhook** | Cuando MercadoPago/Viumi confirma un pago. Formato en spec v2, sección 6.3. Hoy llegaron 4 pagos y los 4 siguen como `pendiente`: nunca llegó un `pago.aprobado`. Sin este evento el panel no factura. |
| A2 | **Mandar siempre el CUIT del alumno** | En cada evento, objeto `alumno.cuit` (11 dígitos). Sin CUIT el panel no puede emitir la factura. |
| A3 | **Campos nuevos en el registro** | `condicion_fiscal` (define Factura A o B), `tipo_persona` (+ `razon_social` si es empresa), `provincia`, `telefono`. Spec v2, secciones 5 y 6.2. |
| A4 | **Apagar el plugin de Finnegans para SUDES** | La factura la emite el panel directo en ARCA. Hay que fijar una **fecha de corte** y no facturar nunca el mismo pago por los dos lados. Mientras no esté la fecha, el panel no debería emitir. |
| A5 | **Prueba real de punta a punta** | Una compra chica (por ejemplo $1.000) con el panel abierto: pago → evento → factura con CAE → mail al alumno. La hacemos juntos. |

### 1.2 Para publicar cursos e instructores desde el panel

| # | Tarea | Detalle |
|---|---|---|
| A6 | **`POST /api/cursos`** | Alta y actualización de un curso. El panel lo llama con un botón «Publicar en e-learning». Campos que manda hoy: `panel_id`, `nombre`, `descripcion`, `fecha_inicio`, `fecha_fin`, `cupos_max`, `precio`, `estado`. Debe **guardar `panel_id`** y devolver el `id` propio. |
| A7 | **Idempotencia en cursos** | Si se llama de nuevo con el mismo `panel_id`, actualiza; no crea otro. |
| A8 | **Vocabulario de `estado`** | Decir qué valores acepta (el panel usa Borrador, Convocatoria, Inscripciones, En curso, Educación médica continua, Completado, Cancelado). Si prefiere otros, nos pasa la tabla y el panel traduce. |
| A9 | **`POST /api/instructores`** | Alta de instructores con rol de editor de cursos. **Se reconoce por `cuit`** (no por DNI). Spec v2, sección 7. Hay 50 de la UNT esperando. |
| A10 | **Evento `instructor.activado`** | Cuando el instructor crea su clave. Spec v2, sección 7.2. |
| A11 | **Videos como links de YouTube** | Guardar la URL, no el archivo (acordado en la reunión del 15/12). |

### 1.3 Alta masiva de residentes (nuevo, surgió de las reuniones con el Ministerio)

| # | Tarea | Detalle |
|---|---|---|
| A12 | **`POST /api/alumnos`** | Alta o actualización de un alumno, **idempotente por `cuit`**. Para dar de alta a los **365 residentes** sin que se registren a mano. Campos: `cuit`, `nombre`, `apellido`, `email`, `telefono`, `institucion`, `residencia`, `anio_residencia`, `enviar_mail_clave`. El panel los manda de a lotes y el mail de acceso sale desde la plataforma. |
| A13 | **Responder qué hizo con cada uno** | `creado`, `actualizado` o error 422 con el motivo, igual que instructores. |

### 1.4 Estado de cuenta y eventos (spec v2, sección 6)

| # | Tarea | Prioridad |
|---|---|---|
| A14 | `pago.pendiente`, `pago.rechazado`, `factura.emitida`, `factura.error` | Media |
| A15 | `suscripcion.por_vencer` (7 días antes), `suscripcion.vencida`, `suscripcion.renovada` | Media |
| A16 | `cliente.creado` / `cliente.actualizado` | Media |
| A17 | `GET /api/alumnos/{cuit}/estado-cuenta` | Media (para reconciliar) |
| A18 | `GET /api/eventos?desde=` | Baja (opcional) |
| A19 | **Reintentos del webhook** con espera creciente, y `id` único en cada evento | Media |

### 1.5 Seguridad (necesaria antes de abrir a otros centros como La Plata)

| # | Tarea | Detalle |
|---|---|---|
| A20 | **Rotar el secreto del webhook** | `PANEL_WEBHOOK_SECRET` nuevo, que Tomás carga en el panel. |
| A21 | **Un token distinto por uso** | Uno de solo lectura y otro de escritura, con vencimiento, en lugar de uno solo con todos los permisos. |
| A22 | **Revisión de seguridad del código** | Autenticación del webhook, límite de intentos, permisos por rol, que un instructor no vea pagos ni cursos ajenos, y que el acceso del Ministerio sea de solo lectura. |
| A23 | **Marcar un curso como exento de IVA** | El convenio con el Ministerio se factura exento; el resto al 21%. Hoy el panel factura todo al 21%. |

### 1.6 Cambios que surgieron de las reuniones del 10 al 15/12 (a conversar, sin urgencia)

| # | Tarea | Detalle |
|---|---|---|
| A24 | **Contenido del curso UNT dentro de la plataforma** | El curso de la UNT (teoría, material, evaluaciones) tiene que poder vivir en la plataforma, no solo la inscripción. Definir juntos cómo se carga y quién lo edita. |
| A25 | **Cursos propios de instructores** | Un instructor puede ofrecer un curso propio por la plataforma. Es un negocio del instructor: hay que registrar el **autor**, la propiedad intelectual y el **arancel** que cobra, separado de los cursos de Metanoia. |
| A26 | **Reporte de horas certificadas por instructor** | Horas dadas y certificadas por cada instructor en un período, con el importe (hoy $50.000 por hora neta). El panel ya tiene las prácticas y la asistencia; hay que ver si la plataforma aporta algún dato. |
| A27 | **Video de prácticas hechas fuera de la sede** | Video de las prácticas de Orán y otras sedes, asociado a la práctica correspondiente (como link, igual que A11). |
| A28 | **Jornadas fuera de sede** | Poder marcar una práctica como realizada fuera de la sede (Orán, residencias del norte) con su lugar y fecha. |
| A29 | **Accesos por etapas** | Arrancar con los referentes de cada residencia y recién después abrir a todos los residentes. Hace falta poder habilitar usuarios por grupo. |
| A30 | **Plataforma sin costo durante el programa** | Los residentes del programa no pagan: el curso tiene que poder inscribirse sin pasar por el cobro y sin generar factura. |

---

---

## 2. Qué hacemos nosotros (panel)

### 2.1 Ya hecho y funcionando

- Recepción del webhook con validación del secreto (`sync-elearning`), y el procesamiento de eventos y pagos.
- **`pago.aprobado` → factura en ARCA → mail al alumno.** La sociedad que factura (SUDES o POINTERS) sale del curso; por defecto SUDES. Está programado pero **nunca corrió con un pago real**.
- Botón **«Publicar en e-learning»** en cada curso (solo cursos aprobados, no los del convenio).
- Envío de instructores a la plataforma (botón «Enviar a la plataforma»).
- Pantalla «E-learning» con clientes, pagos, facturas, suscripciones y eventos.
- **Cálculo del CUIT desde el DNI**, validado contra el padrón de ARCA, para alumnos e instructores (hecho el 15/12; ya trajo cientos de CUIT).
- Facturación electrónica propia en ARCA para SUDES y POINTERS, en producción.

### 2.2 Lo que nos falta

| # | Tarea | Depende de |
|---|---|---|
| P1 | Terminar de completar los CUIT de alumnos e instructores y revisar los dudosos | Nosotros |
| P2 | Mandar a Agustín la lista de instructores y residentes **con CUIT** para el alta masiva | A9, A12 |
| P3 | **Control de coincidencia** entre panel y plataforma por CUIT: emails, nombres y condición fiscal que no coinciden | Nosotros |
| P4 | **Mail de confirmación** a quienes se cargaron a mano (no a los que se registraron solos): «confirmá que este es tu email y estos son tus datos» | P1, P3, luego del alta masiva |
| P5 | Convertir los pagos `pendiente` en seguimiento: lista de quienes se registraron y no pagaron | A14 |
| P6 | Estado de cuenta del alumno dentro de su ficha (pagos, facturas, suscripción) | A14–A17 |
| P7 | Asientos contables de las ventas por CUIT a partir de las facturas emitidas | A5 |
| P8 | Aviso de renovación automático al recibir `suscripcion.por_vencer` | A15 |
| P9 | Que el bot de mensajes lea fechas, cupos y precios de la plataforma en tiempo real | A6 |
| P10 | Rol `contable` de solo lectura (Mario, Amparo, Valentina) | Nosotros |
| P11 | Sección de clases y salas del panel (hoy incompleta) | Nosotros |
| P12 | Presentación del sistema para el centro de La Plata | A20–A22 |

---

## 3. Orden propuesto

1. **Esta semana, Agustín:** A1, A2, A3 (con eso ya se puede facturar), y A6–A8 (publicar cursos).
2. **Juntos:** definir la fecha de corte de Finnegans (A4) y hacer la prueba real (A5).
3. **Después:** A9 y A12 (altas de instructores y de residentes) para el arranque del programa en enero.
4. **Luego:** seguridad (A20–A23) antes de sumar nuevos centros, y el resto de los eventos.

---

## 4. Preguntas que necesitamos que responda

1. ¿`POST /api/cursos` ya existe? ¿Qué valores de `estado` espera?
2. Los pagos 21 a 24 figuran pendientes en el panel (del 19/10 al 4/11): ¿se pagaron? Si se pagaron, ¿por qué no llegó el `pago.aprobado`?
3. ¿Desde qué fecha deja de facturar el plugin de Finnegans para los cursos de SUDES?
4. ¿Cuánto lleva A12 (alta masiva de alumnos)? Lo necesitamos para el arranque del programa de residencias.
5. ¿Qué hace hoy la plataforma cuando un alumno se registra con un CUIT que ya existe?
6. En la reunión se habló de la «plataforma del Ministerio» para exportar cursos aprobados. ¿Es una plataforma distinta de esta o es esta misma? Si es otra, necesitamos su documentación.

---

## 5. Cómo vamos a probar

- **Cada tarea de Agustín se prueba con un caso real chico** y el panel abierto, mirando la pestaña «Eventos» de la pantalla E-learning.
- Una tarea se da por cerrada cuando el panel registró el evento y el dato quedó bien en su ficha.
- Antes de cualquier factura real, la primera se emite con un monto simbólico y se verifica con el código QR en el sitio de ARCA.

---

## 6. Seguridad — alcance de la revisión (de las dos partes)

**De nuestro lado (panel)** ya hicimos una auditoría interna. Hoy se corrigen los hallazgos más urgentes. Quedan para revisar en conjunto los puntos de la lista de abajo que tocan a las dos plataformas.

**Pedido a Agustín: revisar la plataforma en estos puntos y devolvernos un breve informe.**

1. **Autenticación del webhook:** el secreto se compara en tiempo constante, falla cerrado si falta, y se rota al menos cada 6 meses. Hoy se rota ahora.
2. **Tokens de API:** uno solo de lectura y otro de escritura, con vencimiento, guardados fuera del repositorio. Ningún secreto en el código ni en el historial de git.
3. **Permisos por rol:** alumno, instructor, administrador y Ministerio (solo lectura). Comprobar con un usuario de cada rol que no puede ver pagos, facturas ni datos de otros usuarios.
4. **Datos personales:** CUIT, email, teléfono y condición fiscal solo accesibles para quien corresponde; nada de datos personales en URLs ni en logs.
5. **Archivos (videos, PDF, certificados):** privados, con enlaces temporales firmados; videos solo como link a YouTube (no público si el contenido es de pago).
6. **Límite de intentos** en el login y en la API (protección contra fuerza bruta y abuso).
7. **Registro de accesos y cambios** (quién entró y qué modificó), y copias de seguridad probadas.
8. **Antes de sumar un centro nuevo (La Plata):** que cada centro vea solo sus datos (separación por organización) y una prueba de penetración básica.
9. **Dependencias:** Laravel, Livewire y paquetes actualizados, y HTTPS forzado con cabeceras de seguridad.
