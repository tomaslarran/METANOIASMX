// Conector «Metanoia» para Claude (escritorio, web y celular) — servidor MCP remoto. 27 Nov 2026.
// Cada administrador lo agrega en Claude: Personalizar → Conectores → Agregar conector personalizado,
// con la dirección https://jppxmdvddvbsvymogvcp.supabase.co/functions/v1/metanoia-mcp
// El inicio de sesión es el del panel (Supabase Auth como servidor OAuth 2.1; página de permiso: oauth-consent.html).
// Consultas: asistente_consulta() (sql_asistente_admin.sql). Cambios: proponer → confirmar → deshacer, con lista cerrada de campos y registro en asistente_cambios (sql_asistente_cambios.sql).
// En Supabase esta función va con "Verify JWT" DESACTIVADO: ella misma valida el token del usuario.
import { createClient } from "npm:@supabase/supabase-js@2";
import { createMcpHandler, McpServer } from "npm:@modelcontextprotocol/server@^2.0.0";
import { z } from "npm:zod@^4.3.6";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const RECURSO = `${SUPABASE_URL}/functions/v1/metanoia-mcp`;   // dirección pública del conector
const METADATA = `${RECURSO}/oauth-protected-resource`;
const MAX_FILAS = 500;
const MAX_CARACTERES = 120000; // Claude acepta ~150.000 caracteres por resultado de herramienta

const CONTEXTO = `# Metanoia SMX — cómo leer la base
Panel interno de Metanoia SMX (capacitación médica en simulación, Salta, Argentina). Se consulta con consultar; los cambios puntuales van con proponer_cambio + confirmar_cambio (ver abajo).

- Dos sociedades: SUDES (SUDES S.A.S., cursos de simulación) y POINTERS (POINTERS S.A.S., logística/servicios). Casi todas las tablas tienen la columna sociedad = 'SUDES' o 'POINTERS'.
- Ejercicio contable: del 01/07 al 30/06. El actual empezó el 01/07/2026. Las facturas de compra con estado 'cerrado' son del ejercicio anterior.
- Moneda: pesos argentinos, salvo columnas o tablas en USD.
- Presentá montos como $1.234.567,89 y fechas dd/mm/aaaa.

## Tablas principales (usá listar_tablas para ver todas y describir_tabla antes de consultar una que no conocés)
- Contabilidad: asientos_contables (fecha, sociedad, tipo, origen, origen_id, descripcion, anulado) + asientos_movimientos (asiento_id, cuenta_id, debe, haber) + plan_cuentas (id, codigo, nombre, sociedad; cada sociedad tiene su propio plan). EXCLUÍ SIEMPRE los asientos con anulado = true. Saldo de una cuenta = suma de debe − haber en asientos no anulados.
- Ventas: facturas_emitidas (ambiente 'produccion' = reales; 'homologacion' = pruebas, excluilas; las notas de crédito restan), recibos, recibo_facturas, clientes.
- Compras: comprobantes_compra (facturas de proveedores: proveedor, cuit, tipo, fecha, total, estado, monto_pagado, sociedad), comprobante_pagos, ordenes_pago (con retenciones de Ganancias), proveedores, anticipos_proveedores.
- Tesorería: banco_movimientos (extracto del banco; importe negativo = débito), caja_movimientos (tipo 'ingreso'/'egreso', moneda), medios_pago, echeqs_propios, cf_cobranzas (cheques y cobros), cf_prestamos, cf_inversiones, cf_inversiones_movimientos.
- Impuestos: impuestos_vep, calendario_impositivo. Sueldos: cf_empleados, cf_pagos_empleados. Bienes de uso: bienes_uso, bienes_uso_amortizaciones.
- Cursos: cursos, inscripciones, alumnos, instructores, curso_instructores, nps_respuestas.
- Otros: tareas, reuniones, oportunidades, mensajes_publico (chats del bot con el público), usuarios (equipo).

## Reglas
- No inventes datos: todo número sale de una consulta. Si algo no está, decilo.
- Para reportes (Excel, PDF, gráficos), traé los datos con consultar y armá el archivo vos.

## Cambios de datos (con confirmación)
Se pueden corregir datos puntuales con proponer_cambio → el usuario confirma → confirmar_cambio. Nunca se borra nada y todo se puede deshacer (deshacer_cambio).
1. Buscá el registro con consultar (necesitás su id) y verificá que sea el correcto.
2. Llamá a proponer_cambio con el motivo en palabras del usuario. Si un cambio necesita tocar varias filas a la vez (ej. la fecha de un pago y la del asiento de ese pago), mandalas juntas en el mismo pedido.
3. Mostrale al usuario el antes → después y los avisos que devuelve, y PREGUNTALE si lo aplicás. Solo con un "sí" explícito llamá a confirmar_cambio. Nunca confirmes por tu cuenta.
4. Después contale qué cambió y que se puede deshacer pidiéndolo.

Qué se puede cambiar (lista cerrada, la herramienta rechaza el resto):
- Datos generales: tareas, cursos (no su estado ni aprobaciones), alumnos, instructores, inscripciones (estado y notas), proveedores (no el CUIT), clientes, oportunidades, inventario (no el stock), rutinas, notas y vencimientos de facturas de compra, cobranzas y VEP. Se pueden dar de alta tareas, alumnos, instructores y oportunidades (y en el programa MSP, también cursos, inscripciones y asignaciones de instructores: ver abajo).
- Correcciones contables puntuales: anular o reactivar un asiento (asientos_contables.anulado) y corregir su fecha o descripción; fecha, N° de operación u observaciones de un pago (comprobante_pagos) u orden de pago; marcar un movimiento del banco como conciliado o cambiar su categoría; fecha, concepto, categoría u observaciones de un movimiento de caja. Al corregir la fecha de un pago, corregí también la fecha de su asiento (asientos_contables con origen_id = id del pago u orden).

Programa MSP (residencias del convenio con el Ministerio): ámbito = cursos con linea_negocio 'MSP / Convenio' y msp_circuito 'residentes', sus inscripciones y asignaciones de instructores, y los alumnos del programa (msp_tipo cargado y sin cursos fuera del programa).
- Altas: cursos (nombre y msp_residencia obligatorios; la línea, el circuito, el arancel 0 y las fechas del período los pone el conector), alumnos (con msp_tipo y DNI; se rechaza un DNI que ya existe), inscripciones (alumno_dni o alumno_id + curso_nombre o curso_id) y curso_instructores (curso_nombre o curso_id + instructor_id, rol titular/asistente/invitado). En un mismo pedido se puede crear un alumno y su inscripción por DNI, o un curso y sus asignaciones por nombre. Se rechazan duplicados (DNI, nombre de curso, alumno ya inscripto, instructor ya asignado).
- Cambios: en cursos del programa solo nombre, modalidad, fechas, carga horaria, cupos, instructor_nombre, descripción, público objetivo, residencia y hospital (nunca estado, aprobaciones, certificados ni arancel); en alumnos del programa también msp_tipo, msp_residencia, msp_anio, msp_hospital, msp_alta y msp_baja; inscripciones: estado y notas; asignaciones: rol.
- Lotes de hasta 100 operaciones solo si todas son del programa; si no, hasta 20.
- Nada de esto da de alta usuarios ni manda invitaciones: el envío a la plataforma e-learning lo hace el equipo desde el panel.

Lo que NO se hace por acá (explicá el botón del panel):
- Pagar una factura: Comprobantes o Cash Flow → Pendientes de pago → 💳 Pagar (directo) o 📄 Generar OP y después 💸 Pagar OP (si lleva retención de Ganancias).
- Cargar una factura de compra: Comprobantes → subir el PDF (lee el QR de ARCA) o Importar de ARCA.
- Emitir una factura o nota de crédito: Contabilidad → Facturas emitidas → + Emitir factura. Recibo de cobro: Facturas emitidas → Recibos de cobro.
- Cambiar el medio de un pago o el importe: hay que revertir y volver a pagar desde el panel (cuotas de préstamo: ✎ en el cronograma).
- Asientos nuevos, ajustes o regenerar asientos: Impuestos → Libro Diario (🔄 Generar históricos, 🔁 Regenerar devengados).
- VEP: Impuestos → VEPs. Extractos: Cash Flow → Conciliación. Cierre de mes: Cash Flow → 🔒 Cierre de mes. Amortización: Contabilidad → Bienes de uso.
- Usuarios, roles y permisos: módulo Usuarios.`;

// ── Lista cerrada de lo que se puede modificar por el conector ──
// Nivel 1: datos generales. Nivel 2: correcciones contables puntuales. Lo demás se hace desde el panel.
const EDITABLE: Record<string, string[]> = {
  tareas: ["nombre", "descripcion", "status", "prioridad", "assignee_id", "assignees", "fecha_inicio", "fecha_vencimiento", "hora_inicio", "notas", "categoria", "tipo"],
  cursos: ["nombre", "modalidad", "fecha_inicio", "fecha_fin", "duracion_horas", "cupos_max", "arancel", "descuento_colegio", "instructor_nombre", "respaldo_institucional", "descripcion", "descripcion_clases", "publico_objetivo", "texto_participacion", "lugar_diploma", "linea_negocio"],
  alumnos: ["nombre", "apellido", "dni", "cuit", "matricula", "especialidad", "email", "telefono", "institucion", "notas"],
  instructores: ["nombre", "apellido", "especialidad", "matricula", "email", "telefono", "institucion", "activo", "notas", "genero"],
  inscripciones: ["estado", "notas"],
  curso_instructores: ["rol"], // solo en cursos del programa MSP
  proveedores: ["nombre", "tipo", "especialidad", "email", "telefono", "notas", "activo", "condicion_iva", "domicilio", "provincia", "cp", "revisado", "situacion_iibb", "iibb_cert_no_retencion_hasta", "cbu", "alias_cbu", "banco_cuenta", "titular_cuenta"],
  clientes: ["razon_social", "nombre_fantasia", "condicion_iva_id", "tipo_persona", "email", "email_cc", "telefono", "domicilio", "localidad", "provincia", "cp", "retiene_ganancias", "retiene_iva", "retiene_iibb", "retiene_suss", "notas", "activo"],
  clientes_sociedad: ["condicion_pago", "notas", "activo"],
  oportunidades: ["idea_cruda", "definicion", "linea_negocio", "audiencia", "encaje_estrategico", "primer_paso", "ejecutor", "decisor", "recursos", "criterio_exito", "riesgos", "estado", "tipo"],
  inventario: ["nombre", "fabricante", "categoria", "deposito", "fecha_vencimiento", "observaciones"],
  rutinas: ["activa", "notas", "prioridad", "assignee_id", "assignees", "dias_antes_aviso"],
  comprobantes_compra: ["notas", "fecha_vencimiento", "en_calendario"],
  cf_cobranzas: ["notas", "fecha_vencimiento"],
  impuestos_vep: ["observaciones", "numero_vep", "fecha_vencimiento"],
  // Nivel 2 — correcciones contables puntuales
  asientos_contables: ["anulado", "fecha", "descripcion"],
  comprobante_pagos: ["fecha", "nro_operacion", "observaciones"],
  ordenes_pago: ["fecha_pago", "nro_operacion", "observaciones", "nro_comprobante_retencion", "cbu_destino"],
  banco_movimientos: ["conciliado", "categoria"],
  caja_movimientos: ["fecha", "concepto", "categoria", "observaciones"],
};
const ALTA: Record<string, string[]> = { // tablas donde se puede crear una fila y campos obligatorios
  tareas: ["nombre"],
  alumnos: ["nombre", "apellido"],
  instructores: ["nombre"],
  oportunidades: ["idea_cruda"],
};
// ── Programa MSP (residencias del convenio con el Ministerio) — 10 Dic 2026 ──
// Ámbito: cursos con linea_negocio 'MSP / Convenio' y msp_circuito 'residentes', sus inscripciones y asignaciones de
// instructores, y los alumnos del programa (msp_tipo cargado y sin inscripciones en cursos fuera del programa).
// Ahí se permiten altas de cursos, inscripciones y asignaciones, y lotes de hasta 100 operaciones. Solo campos de datos:
// nunca estado del curso, aprobaciones, certificados, arancel ni nada contable. Nada de esto dispara la plataforma
// e-learning (el envío a la plataforma sale solo de los botones del panel).
const MSP_LINEA = "MSP / Convenio";
const MAX_OPS = 20, MAX_OPS_MSP = 100;
const MSP_CURSO_CAMPOS = ["nombre", "modalidad", "fecha_inicio", "fecha_fin", "duracion_horas", "cupos_max", "instructor_nombre", "descripcion", "publico_objetivo", "msp_residencia", "msp_hospital"];
const MSP_ALUMNO_CAMPOS = ["msp_tipo", "msp_residencia", "msp_anio", "msp_hospital", "msp_alta", "msp_baja"];
const MSP_ROLES_INSTRUCTOR = ["titular", "asistente", "invitado"];
const ALTA_MSP: Record<string, string[]> = { // campos aceptados en altas del programa (las referencias se resuelven al confirmar)
  cursos: [...MSP_CURSO_CAMPOS, "tipo", "estado"],
  inscripciones: ["alumno_id", "alumno_dni", "curso_id", "curso_nombre", "estado", "fecha_inscripcion", "notas"],
  curso_instructores: ["curso_id", "curso_nombre", "instructor_id", "rol"],
};
const soloDigitos = (v: unknown) => String(v ?? "").replace(/\D/g, "");
const CONTABLES = new Set(["asientos_contables", "comprobante_pagos", "ordenes_pago", "banco_movimientos", "caja_movimientos"]);
const CAMPO_FECHA: Record<string, string> = { asientos_contables: "fecha", comprobante_pagos: "fecha", ordenes_pago: "fecha_pago", banco_movimientos: "fecha", caja_movimientos: "fecha" };
const ETIQUETAS = ["nombre", "apellido", "razon_social", "descripcion", "concepto", "numero", "proveedor", "idea_cruda", "tipo", "sociedad", "fecha", "fecha_pago", "importe", "monto", "total"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VENCE_MIN = 30; // una propuesta sin confirmar vence a los 30 minutos

type Op = { tabla: string; id?: string; accion: "modificar" | "alta"; antes: Record<string, unknown>; despues: Record<string, unknown>; etiqueta?: string; msp?: boolean };
const norm = (v: unknown) => (v === undefined || v === null || v === "") ? null : (typeof v === "object" ? JSON.stringify(v) : String(v));
const igual = (a: unknown, b: unknown) => norm(a) === norm(b);
const fmt = (v: unknown) => v === null || v === undefined || v === "" ? "(vacío)" : (typeof v === "object" ? JSON.stringify(v) : String(v));

const json = (obj: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json", ...extra } });

function noAutorizado(error = "invalid_token") {
  return json({ error }, 401, {
    "WWW-Authenticate": `Bearer error="${error}", resource_metadata="${METADATA}"`,
  });
}

Deno.serve(async (req) => {
  const url = new URL(req.url);

  // 1) Metadatos del recurso protegido (descubrimiento OAuth de Claude)
  if (req.method === "GET" && /oauth-protected-resource\/?$/.test(url.pathname)) {
    return json({
      resource: RECURSO,
      authorization_servers: [`${SUPABASE_URL}/auth/v1`],
      bearer_methods_supported: ["header"],
      resource_name: "Metanoia SMX",
    });
  }

  // 2) Token del usuario (emitido por el inicio de sesión del panel)
  const auth = req.headers.get("Authorization") || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
  if (!token) return noAutorizado("invalid_request");

  const supabaseUser = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: { user } } = await supabaseUser.auth.getUser(token);
  if (!user?.email) return noAutorizado();

  const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });
  const { data: usuario } = await admin.from("usuarios").select("id,nombre,rol,estado").ilike("email", user.email).maybeSingle();
  if (!usuario || !["admin", "comunicaciones"].includes(usuario.rol) || ["inactivo","suspendido"].includes(usuario.estado)) {
    return json({ error: "insufficient_scope", error_description: "El conector Metanoia es solo para administradores y el equipo de comunicaciones del panel." }, 403);
  }

  // Registro de cada consulta (no corta la respuesta si falla)
  const registrar = async (herramienta: string, sql: string | null, filas: number | null, error: string | null) => {
    try {
      await admin.from("asistente_consultas_log").insert({
        canal: "conector", usuario_id: usuario.id, usuario_email: user.email, herramienta, sql, filas, error,
      });
    } catch (_) { /* sin registro, sigue */ }
  };

  const correrSQL = async (sql: string) => {
    const { data, error } = await supabaseUser.rpc("asistente_consulta", { consulta: sql });
    if (error) throw new Error(error.message);
    const filas = Array.isArray(data) ? data : [];
    const recortado = filas.length > MAX_FILAS;
    return { filas: recortado ? filas.slice(0, MAX_FILAS) : filas, recortado };
  };
  const texto = (t: string) => ({ content: [{ type: "text" as const, text: t }] });
  const error = (t: string) => ({ content: [{ type: "text" as const, text: t }], isError: true });

  // ── Equipo de comunicaciones (redes): herramientas propias, sin SQL libre, sin finanzas ──
  // Solo tocan mensajes_publico (chats del bot), publicaciones, agente_mejoras y cursos (lectura). Todo con el service role,
  // con columnas fijas y filtros por parámetro: no se puede salir de esas tablas. La consulta libre (asistente_consulta) además
  // exige rol admin en la base, así que tampoco se puede usar con el token de una usuaria de comunicaciones.
  const COLS_MSG = "id,plataforma,from_id,from_name,mensaje,respuesta,estado,escalado,motivo_escalado,feedback,feedback_comentario,es_respuesta_manual,imagen_url,created_at";
  const CONTEXTO_REDES = `# Metanoia SMX — conector para el equipo de comunicaciones
Podés consultar las conversaciones que el bot de mensajes tiene con el público (WhatsApp, Instagram, Facebook), las publicaciones de redes con sus métricas, las reglas del agente y los cursos. No tenés acceso a finanzas ni a otras áreas.
- Conversaciones: listar_conversaciones (filtros por plataforma, estado, texto, fecha) y ver_conversacion (el hilo completo de una persona).
- Estados de un mensaje: respondido (lo contestó el bot), escalado (pasó al equipo), cerrado (terminado), pendiente (sin contestar), ignorado (autorrespuesta descartada).
- Podés actuar: marcar_feedback (like / dislike a una respuesta del bot), comentar_feedback (qué debería haber dicho) y escalar_conversacion (pasa al equipo). El feedback con comentario alimenta las reglas que propone el agente cada semana.
- No se envían mensajes al público desde acá: eso se hace desde el panel (Comunicaciones → Chats → Responder).
- Publicaciones: listar_publicaciones (plataforma, fecha, likes, alcance, guardados, comentarios).
- Presentá fechas dd/mm/aaaa. No inventes datos: todo sale de una consulta.`;

  const servidorRedes = () => {
    const server = new McpServer({ name: "metanoia-redes", version: "1.0.0" });
    const fil = (n: number) => Math.min(Math.max(n, 1), 100);

    server.registerTool("contexto_metanoia", {
      description: "Explica qué se puede consultar y hacer con el conector del equipo de comunicaciones. Usala al empezar.",
      inputSchema: z.object({}), annotations: { readOnlyHint: true },
    }, async () => texto(CONTEXTO_REDES));

    server.registerTool("listar_conversaciones", {
      description: "Lista mensajes de las conversaciones del bot con el público (más nuevos primero), con filtros opcionales. Devuelve hasta 100 mensajes.",
      inputSchema: z.object({
        plataforma: z.enum(["whatsapp", "instagram", "facebook"]).optional(),
        estado: z.enum(["respondido", "escalado", "cerrado", "pendiente", "ignorado"]).optional(),
        solo_escaladas: z.boolean().optional().describe("true = solo conversaciones marcadas como escaladas"),
        con_feedback: z.enum(["like", "dislike", "cualquiera", "sin_feedback"]).optional(),
        buscar: z.string().max(80).optional().describe("Texto a buscar en el mensaje, la respuesta o el nombre"),
        desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Fecha AAAA-MM-DD"),
        hasta: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        cantidad: z.number().int().min(1).max(100).default(30),
      }),
      annotations: { readOnlyHint: true },
    }, async (a) => {
      try {
        let q = admin.from("mensajes_publico").select(COLS_MSG).order("created_at", { ascending: false }).limit(fil(a.cantidad ?? 30));
        if (a.plataforma) q = q.eq("plataforma", a.plataforma);
        if (a.estado) q = q.eq("estado", a.estado);
        if (a.solo_escaladas) q = q.eq("escalado", true);
        if (a.con_feedback === "like" || a.con_feedback === "dislike") q = q.eq("feedback", a.con_feedback);
        if (a.con_feedback === "cualquiera") q = q.not("feedback", "is", null);
        if (a.con_feedback === "sin_feedback") q = q.is("feedback", null);
        if (a.desde) q = q.gte("created_at", a.desde);
        if (a.hasta) q = q.lt("created_at", `${a.hasta}T23:59:59.999Z`);
        if (a.buscar) {
          const t = a.buscar.replace(/[%,()*]/g, " ").trim();
          if (t) q = q.or(`mensaje.ilike.%${t}%,respuesta.ilike.%${t}%,from_name.ilike.%${t}%`);
        }
        const { data, error: e } = await q;
        if (e) throw new Error(e.message);
        await registrar("listar_conversaciones", JSON.stringify(a), data?.length ?? 0, null);
        return texto(JSON.stringify(data || []));
      } catch (e) { await registrar("listar_conversaciones", JSON.stringify(a), null, String((e as Error).message)); return error(`Error: ${(e as Error).message}`); }
    });

    server.registerTool("ver_conversacion", {
      description: "Muestra el hilo completo de una persona (todos sus mensajes y respuestas, del más viejo al más nuevo). Usá from_id y plataforma de listar_conversaciones.",
      inputSchema: z.object({ from_id: z.string().min(1).max(120), plataforma: z.enum(["whatsapp", "instagram", "facebook"]) }),
      annotations: { readOnlyHint: true },
    }, async ({ from_id, plataforma }) => {
      try {
        const { data, error: e } = await admin.from("mensajes_publico").select(COLS_MSG).eq("from_id", from_id).eq("plataforma", plataforma)
          .order("created_at", { ascending: true }).limit(200);
        if (e) throw new Error(e.message);
        await registrar("ver_conversacion", `${plataforma}:${from_id}`, data?.length ?? 0, null);
        if (!data?.length) return error("No hay mensajes de esa persona en esa plataforma.");
        return texto(JSON.stringify(data));
      } catch (e) { return error(`Error: ${(e as Error).message}`); }
    });

    server.registerTool("listar_publicaciones", {
      description: "Lista publicaciones de redes con sus métricas (likes, alcance, guardados, comentarios), más recientes primero.",
      inputSchema: z.object({
        plataforma: z.string().max(30).optional(),
        desde: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().describe("Fecha AAAA-MM-DD"),
        cantidad: z.number().int().min(1).max(100).default(30),
      }),
      annotations: { readOnlyHint: true },
    }, async (a) => {
      try {
        let q = admin.from("publicaciones").select("*").order("fecha_publicacion", { ascending: false }).limit(fil(a.cantidad ?? 30));
        if (a.plataforma) q = q.eq("plataforma", a.plataforma);
        if (a.desde) q = q.gte("fecha_publicacion", a.desde);
        const { data, error: e } = await q;
        if (e) throw new Error(e.message);
        await registrar("listar_publicaciones", JSON.stringify(a), data?.length ?? 0, null);
        return texto(JSON.stringify(data || []));
      } catch (e) { return error(`Error: ${(e as Error).message}`); }
    });

    server.registerTool("listar_reglas_agente", {
      description: "Lista las reglas del agente de mensajes (agente_mejoras): aprobadas, pendientes o rechazadas.",
      inputSchema: z.object({ estado: z.enum(["aprobada", "pendiente", "rechazada"]).optional() }),
      annotations: { readOnlyHint: true },
    }, async ({ estado }) => {
      try {
        let q = admin.from("agente_mejoras").select("id,regla,motivo,estado,feedback_count,created_at").order("created_at", { ascending: false }).limit(100);
        if (estado) q = q.eq("estado", estado);
        const { data, error: e } = await q;
        if (e) throw new Error(e.message);
        await registrar("listar_reglas_agente", estado ?? "todas", data?.length ?? 0, null);
        return texto(JSON.stringify(data || []));
      } catch (e) { return error(`Error: ${(e as Error).message}`); }
    });

    server.registerTool("listar_cursos", {
      description: "Lista los cursos (nombre, estado, fechas, cupos, arancel, modalidad) para responder consultas del público. Solo datos generales.",
      inputSchema: z.object({ estado: z.string().max(40).optional(), buscar: z.string().max(80).optional() }),
      annotations: { readOnlyHint: true },
    }, async ({ estado, buscar }) => {
      try {
        let q = admin.from("cursos").select("id,nombre,estado,modalidad,fecha_inicio,fecha_fin,duracion_horas,cupos_max,arancel,linea_negocio,publico_objetivo").order("fecha_inicio", { ascending: false }).limit(60);
        if (estado) q = q.eq("estado", estado);
        if (buscar) q = q.ilike("nombre", `%${buscar.replace(/[%,()*]/g, " ").trim()}%`);
        const { data, error: e } = await q;
        if (e) throw new Error(e.message);
        await registrar("listar_cursos", JSON.stringify({ estado, buscar }), data?.length ?? 0, null);
        return texto(JSON.stringify(data || []));
      } catch (e) { return error(`Error: ${(e as Error).message}`); }
    });

    // ── Acciones: igual que los botones del panel (Chats) ──
    server.registerTool("marcar_feedback", {
      description: "Marca una respuesta del bot como buena (like) o a mejorar (dislike). Es lo mismo que el 👍 / 👎 del panel. Usá el id del mensaje de listar_conversaciones / ver_conversacion. Mostrale a la persona qué mensaje es antes de marcarlo.",
      inputSchema: z.object({ id: z.string().uuid(), feedback: z.enum(["like", "dislike"]) }),
    }, async ({ id, feedback }) => {
      try {
        const { data, error: e } = await admin.from("mensajes_publico").update({ feedback }).eq("id", id).select("id,from_name,plataforma,respuesta,feedback").maybeSingle();
        if (e) throw new Error(e.message);
        if (!data) return error("No encontré ese mensaje.");
        await registrar("marcar_feedback", `${id}=${feedback}`, 1, null);
        return texto(`Listo: respuesta a ${data.from_name || "(sin nombre)"} (${data.plataforma}) marcada como ${feedback === "like" ? "buena 👍" : "a mejorar 👎"}.`);
      } catch (e) { await registrar("marcar_feedback", id, null, String((e as Error).message)); return error(`Error: ${(e as Error).message}`); }
    });

    server.registerTool("comentar_feedback", {
      description: "Guarda un comentario sobre una respuesta del bot (qué debería haber dicho o por qué estuvo bien). Con comentario, el análisis semanal del agente puede proponer una regla nueva.",
      inputSchema: z.object({ id: z.string().uuid(), comentario: z.string().min(2).max(600) }),
    }, async ({ id, comentario }) => {
      try {
        const { data, error: e } = await admin.from("mensajes_publico").update({ feedback_comentario: comentario.trim() }).eq("id", id).select("id,from_name,plataforma").maybeSingle();
        if (e) throw new Error(e.message);
        if (!data) return error("No encontré ese mensaje.");
        await registrar("comentar_feedback", id, 1, null);
        return texto(`Comentario guardado en la respuesta a ${data.from_name || "(sin nombre)"} (${data.plataforma}).`);
      } catch (e) { await registrar("comentar_feedback", id, null, String((e as Error).message)); return error(`Error: ${(e as Error).message}`); }
    });

    server.registerTool("escalar_conversacion", {
      description: "Marca como escalada una conversación (pasa al equipo para que la atienda), igual que el botón 📤 Escalar del panel. Afecta a los mensajes de esa persona que figuran como respondidos. Confirmá con la persona cuál es la conversación antes de escalar.",
      inputSchema: z.object({ from_id: z.string().min(1).max(120), plataforma: z.enum(["whatsapp", "instagram", "facebook"]), motivo: z.string().max(300).optional() }),
    }, async ({ from_id, plataforma, motivo }) => {
      try {
        const cambios: Record<string, unknown> = { escalado: true, estado: "escalado" };
        if (motivo?.trim()) cambios.motivo_escalado = `${motivo.trim()} (escalada por ${usuario.nombre} desde el conector)`;
        const { data, error: e } = await admin.from("mensajes_publico").update(cambios).eq("from_id", from_id).eq("plataforma", plataforma).eq("estado", "respondido").select("id");
        if (e) throw new Error(e.message);
        await registrar("escalar_conversacion", `${plataforma}:${from_id}`, data?.length ?? 0, null);
        if (!data?.length) return texto("No había mensajes en estado «respondido» de esa persona (puede que ya esté escalada o cerrada). No se cambió nada.");
        return texto(`Conversación escalada: ${data.length} mensaje(s) pasaron a «escalado». El equipo la ve en Comunicaciones → Chats → Escaladas.`);
      } catch (e) { await registrar("escalar_conversacion", from_id, null, String((e as Error).message)); return error(`Error: ${(e as Error).message}`); }
    });

    return server;
  };

  // 3) Servidor MCP (uno nuevo por pedido: las funciones no guardan estado)
  const handler = createMcpHandler(() => {
    if (usuario.rol !== "admin") return servidorRedes();
    const server = new McpServer({ name: "metanoia", version: "1.2.0" });

    server.registerTool(
      "contexto_metanoia",
      {
        description: "Explica cómo está organizada la base de Metanoia SMX (sociedades, ejercicio contable, tablas principales y reglas). Usala al empezar una conversación sobre los datos del panel.",
        inputSchema: z.object({}),
        annotations: { readOnlyHint: true },
      },
      async () => texto(CONTEXTO),
    );

    server.registerTool(
      "listar_tablas",
      {
        description: "Lista las tablas de la base de Metanoia SMX que se pueden consultar, con la cantidad aproximada de filas.",
        inputSchema: z.object({}),
        annotations: { readOnlyHint: true },
      },
      async () => {
        try {
          const { filas } = await correrSQL(
            "select c.relname as tabla, greatest(c.reltuples,0)::bigint as filas_aprox from pg_class c join pg_namespace n on n.oid=c.relnamespace " +
            "where n.nspname='public' and c.relkind in ('r','p','v','m') and has_table_privilege('asistente_lector', c.oid, 'SELECT') order by 1",
          );
          await registrar("listar_tablas", null, filas.length, null);
          return texto(JSON.stringify(filas));
        } catch (e) {
          await registrar("listar_tablas", null, null, String((e as Error).message));
          return error(`Error de la base: ${(e as Error).message}`);
        }
      },
    );

    server.registerTool(
      "describir_tabla",
      {
        description: "Muestra las columnas (nombre y tipo) de una tabla de la base de Metanoia SMX. Usala antes de consultar una tabla que no conocés.",
        inputSchema: z.object({ tabla: z.string().regex(/^[a-z_][a-z0-9_]*$/).describe("Nombre de la tabla, ej. comprobantes_compra") }),
        annotations: { readOnlyHint: true },
      },
      async ({ tabla }) => {
        try {
          const { filas } = await correrSQL(
            `select column_name as columna, data_type as tipo, is_nullable as acepta_vacio from information_schema.columns ` +
            `where table_schema='public' and table_name='${tabla}' order by ordinal_position`,
          );
          await registrar("describir_tabla", tabla, filas.length, null);
          if (!filas.length) return error(`La tabla ${tabla} no existe o no se puede consultar.`);
          return texto(JSON.stringify(filas));
        } catch (e) {
          return error(`Error de la base: ${(e as Error).message}`);
        }
      },
    );

    server.registerTool(
      "consultar",
      {
        description: `Ejecuta UNA consulta SQL de solo lectura (SELECT o WITH) en la base PostgreSQL de Metanoia SMX y devuelve las filas en JSON (máximo ${MAX_FILAS}). No acepta INSERT, UPDATE, DELETE ni varias consultas separadas por punto y coma. Filtrá y agrupá en SQL para traer solo lo necesario.`,
        inputSchema: z.object({ sql: z.string().min(1).describe("Consulta SELECT o WITH, sin punto y coma al final") }),
        annotations: { readOnlyHint: true },
      },
      async ({ sql }) => {
        try {
          const { filas, recortado } = await correrSQL(sql);
          await registrar("consultar", sql, filas.length, null);
          let t = JSON.stringify(filas);
          if (t.length > MAX_CARACTERES) t = t.slice(0, MAX_CARACTERES) + " …[resultado recortado: agregá filtros o agrupá]";
          if (recortado) t += `\n[Se muestran las primeras ${MAX_FILAS} filas; hay más.]`;
          return texto(t);
        } catch (e) {
          const msg = String((e as Error).message || e);
          await registrar("consultar", sql, null, msg);
          return error(`Error de la base: ${msg}`);
        }
      },
    );

    // ── Cambios de datos ──────────────────────────────────────────────
    const etiquetaDe = (tabla: string, fila: Record<string, unknown>) =>
      `${tabla}: ` + ETIQUETAS.filter((k) => fila[k] !== undefined && fila[k] !== null && fila[k] !== "").slice(0, 4)
        .map((k) => `${k}=${String(fila[k]).slice(0, 60)}`).join(" · ");

    const mesCerrado = async (sociedad: unknown, fecha: unknown) => {
      if (!sociedad || !fecha) return false;
      const { data } = await admin.from("cierres_mensuales").select("estado").eq("sociedad", String(sociedad))
        .eq("periodo", String(fecha).slice(0, 7)).maybeSingle();
      return data?.estado === "cerrado";
    };

    // ── Programa MSP: búsquedas de apoyo ──
    type CursoMin = { id: string; nombre: string; linea_negocio: string | null; msp_circuito: string | null };
    const esCursoMsp = (c: Partial<CursoMin> | null | undefined) => !!c && c.linea_negocio === MSP_LINEA && c.msp_circuito === "residentes";
    const cursoPorId = async (id: string) =>
      (await admin.from("cursos").select("id,nombre,linea_negocio,msp_circuito").eq("id", id).maybeSingle()).data as CursoMin | null;
    const cursoPorNombre = async (nombre: string) =>
      ((await admin.from("cursos").select("id,nombre,linea_negocio,msp_circuito").eq("nombre", nombre)).data || []) as CursoMin[];
    const alumnosPorDni = async (dni: unknown) => { // compara solo dígitos (en la base hay DNI con puntos)
      const d = soloDigitos(dni);
      if (!d) return [] as { id: string }[];
      const { filas } = await correrSQL(`select id from alumnos where regexp_replace(coalesce(dni,''),'\\D','','g') = '${d}'`);
      return filas as { id: string }[];
    };
    const alumnoEsMsp = async (fila: Record<string, unknown>) => { // del programa y sin cursos fuera de él
      if (!fila?.msp_tipo || !UUID.test(String(fila.id))) return false;
      const { filas } = await correrSQL(`select count(*)::int as n from inscripciones i join cursos c on c.id = i.curso_id where i.alumno_id = '${fila.id}' and not (coalesce(c.linea_negocio,'') = '${MSP_LINEA}' and coalesce(c.msp_circuito,'') = 'residentes')`);
      return !((filas[0] as { n: number })?.n > 0);
    };
    const existeInscripcion = async (alumnoId: string, cursoId: string) =>
      ((await admin.from("inscripciones").select("id", { count: "exact", head: true }).eq("alumno_id", alumnoId).eq("curso_id", cursoId)).count || 0) > 0;
    const existeAsignacion = async (instructorId: string, cursoId: string) =>
      ((await admin.from("curso_instructores").select("id", { count: "exact", head: true }).eq("instructor_id", instructorId).eq("curso_id", cursoId)).count || 0) > 0;
    const periodoMsp = async () =>
      (await admin.from("msp_periodos").select("inicio,fin").order("inicio", { ascending: false }).limit(1).maybeSingle()).data as { inicio: string; fin: string } | null;
    // Al confirmar: cambia curso_nombre / alumno_dni por los ids reales (ya existen las filas creadas antes en el mismo pedido)
    // y vuelve a controlar duplicados por si alguien cargó lo mismo mientras tanto.
    const prepararAlta = async (o: Op): Promise<Record<string, unknown>> => {
      const d: Record<string, unknown> = { ...o.despues };
      if ("curso_nombre" in d) {
        const cs = await cursoPorNombre(String(d.curso_nombre));
        if (cs.length !== 1) throw new Error(`curso «${d.curso_nombre}»: ${cs.length ? "hay más de uno con ese nombre" : "no existe"}`);
        d.curso_id = cs[0].id; delete d.curso_nombre;
      }
      if ("alumno_dni" in d) {
        const as = await alumnosPorDni(d.alumno_dni);
        if (as.length !== 1) throw new Error(`alumno con DNI ${d.alumno_dni}: ${as.length ? "hay más de uno" : "no existe"}`);
        d.alumno_id = as[0].id; delete d.alumno_dni;
      }
      if ((o.tabla === "inscripciones" || o.tabla === "curso_instructores") && !esCursoMsp(await cursoPorId(String(d.curso_id)))) {
        throw new Error(`${o.tabla}: el curso ya no es del programa MSP`);
      }
      if (o.tabla === "cursos" && (await cursoPorNombre(String(d.nombre))).length) throw new Error(`ya existe un curso llamado «${d.nombre}»`);
      if (o.tabla === "alumnos" && !(d.dni === undefined || d.dni === null || d.dni === "") && (await alumnosPorDni(d.dni)).length) throw new Error(`ya existe un alumno con DNI ${d.dni}`);
      if (o.tabla === "inscripciones" && await existeInscripcion(String(d.alumno_id), String(d.curso_id))) throw new Error(`el alumno ${d.alumno_id} ya está inscripto en ese curso`);
      if (o.tabla === "curso_instructores" && await existeAsignacion(String(d.instructor_id), String(d.curso_id))) throw new Error(`el instructor ${d.instructor_id} ya está asignado a ese curso`);
      return d;
    };

    const resumenOps = (ops: Op[]) => ops.map((o, i) => {
      const campos = Object.keys(o.despues);
      const det = o.accion === "alta"
        ? campos.map((k) => `   ${k}: ${fmt(o.despues[k])}`).join("\n")
        : campos.map((k) => `   ${k}: ${fmt(o.antes[k])}  →  ${fmt(o.despues[k])}`).join("\n");
      return `${i + 1}. ${o.accion === "alta" ? "ALTA en " + o.tabla : (o.etiqueta || o.tabla) + ` (id ${o.id})`}\n${det}`;
    }).join("\n");

    server.registerTool(
      "proponer_cambio",
      {
        description: "Prepara un cambio de datos SIN aplicarlo: valida que esté permitido, lee los valores actuales y devuelve el antes → después y un cambio_id. Después tenés que mostrárselo al usuario y pedirle confirmación; solo con su OK llamás a confirmar_cambio. Admite varias operaciones juntas, se aplican todas o ninguna (hasta 20; hasta 100 si todas son del programa MSP). Ver la lista de lo permitido en contexto_metanoia.",
        inputSchema: z.object({
          motivo: z.string().min(3).describe("Qué pidió el usuario y por qué, en sus palabras"),
          operaciones: z.array(z.object({
            tabla: z.string().describe("Tabla, ej. tareas"),
            accion: z.enum(["modificar", "alta"]).default("modificar"),
            id: z.string().optional().describe("id (uuid) de la fila a modificar; no va en altas"),
            campos: z.record(z.string(), z.unknown()).describe("Campos con su valor nuevo, ej. {\"fecha\":\"2026-10-15\"}"),
          })).min(1).max(MAX_OPS_MSP),
        }),
        annotations: { readOnlyHint: false, destructiveHint: false },
      },
      async ({ motivo, operaciones }) => {
        try {
          const ops: Op[] = [];
          const avisos: string[] = [];
          // Lo que se va creando en este mismo pedido (para validar referencias y duplicados dentro del lote)
          const lote = { cursos: new Set<string>(), dnis: new Set<string>(), inscripciones: new Set<string>(), asignaciones: new Set<string>() };
          const vacio = (v: unknown) => v === undefined || v === null || String(v).trim() === "";
          for (const [i, o] of operaciones.entries()) {
            const n = `Operación ${i + 1}`;
            const campos = o.campos || {};
            const claves = Object.keys(campos);
            if (!claves.length) return error(`${n}: no indicaste ningún campo.`);
            if (!EDITABLE[o.tabla] && !ALTA_MSP[o.tabla]) return error(`${n}: la tabla "${o.tabla}" no se puede modificar por el conector. Explicale al usuario cómo hacerlo desde el panel.`);
            const fuera = (permitidos: string[]) => {
              const p = claves.filter((k) => !permitidos.includes(k));
              return p.length ? error(`${n}: no se pueden cargar ${p.join(", ")} en ${o.tabla}. Campos permitidos: ${permitidos.join(", ")}.`) : null;
            };

            if (o.accion === "alta") {
              // Altas del programa MSP: cursos, inscripciones y asignaciones de instructores
              if (ALTA_MSP[o.tabla]) {
                const e0 = fuera(ALTA_MSP[o.tabla]); if (e0) return e0;
                const d: Record<string, unknown> = { ...campos };
                // Referencia a un curso: por id o por nombre exacto; tiene que ser del programa (o crearse en este pedido)
                const refCurso = async (): Promise<string | null> => {
                  if (!vacio(d.curso_id) === !vacio(d.curso_nombre)) return `${n}: indicá el curso por curso_id o por curso_nombre (uno de los dos).`;
                  if (!vacio(d.curso_id)) {
                    if (!UUID.test(String(d.curso_id))) return `${n}: curso_id no es un id válido.`;
                    const c = await cursoPorId(String(d.curso_id));
                    if (!c) return `${n}: no existe el curso ${d.curso_id}.`;
                    if (!esCursoMsp(c)) return `${n}: el curso «${c.nombre}» no es del programa MSP (residentes); eso se hace desde el panel.`;
                    d._curso = c.nombre; return null;
                  }
                  const nom = String(d.curso_nombre).trim(); d.curso_nombre = nom;
                  if (lote.cursos.has(nom)) { d._curso = nom; return null; }
                  const cs = await cursoPorNombre(nom);
                  if (cs.length !== 1) return `${n}: ${cs.length ? `hay ${cs.length} cursos llamados «${nom}»; usá curso_id` : `no existe el curso «${nom}» (ni se crea en este pedido)`}.`;
                  if (!esCursoMsp(cs[0])) return `${n}: el curso «${nom}» no es del programa MSP (residentes); eso se hace desde el panel.`;
                  d._cursoId = cs[0].id; d._curso = nom; return null;
                };
                if (o.tabla === "cursos") {
                  if (vacio(d.nombre) || vacio(d.msp_residencia)) return error(`${n}: para crear un curso del programa hacen falta nombre y msp_residencia.`);
                  const nom = String(d.nombre).trim(); d.nombre = nom;
                  if (lote.cursos.has(nom) || (await cursoPorNombre(nom)).length) return error(`${n}: ya existe un curso llamado «${nom}». No se crea de nuevo.`);
                  if (!vacio(d.estado) && !["En curso", "Borrador"].includes(String(d.estado))) return error(`${n}: un curso nuevo del programa se crea «En curso» o «Borrador».`);
                  const per = await periodoMsp();
                  Object.assign(d, {
                    tipo: d.tipo ?? "Práctico", modalidad: d.modalidad ?? "Presencial", estado: d.estado ?? "En curso",
                    fecha_inicio: d.fecha_inicio ?? per?.inicio ?? null, fecha_fin: d.fecha_fin ?? per?.fin ?? null,
                    linea_negocio: MSP_LINEA, msp_circuito: "residentes", tiene_clases: true, arancel: 0,
                    publicacion_aprobada: true, aprobado_para_publicar_por: usuario.nombre, aprobado_para_publicar_en: new Date().toISOString(), creado_por: usuario.nombre,
                  });
                  lote.cursos.add(nom);
                } else if (o.tabla === "inscripciones") {
                  const ec = await refCurso(); if (ec) return error(ec);
                  if (!vacio(d.alumno_id) === !vacio(d.alumno_dni)) return error(`${n}: indicá el alumno por alumno_id o por alumno_dni (uno de los dos).`);
                  let clave: string;
                  if (!vacio(d.alumno_id)) {
                    if (!UUID.test(String(d.alumno_id))) return error(`${n}: alumno_id no es un id válido.`);
                    const { data: a } = await admin.from("alumnos").select("id").eq("id", String(d.alumno_id)).maybeSingle();
                    if (!a) return error(`${n}: no existe el alumno ${d.alumno_id}.`);
                    clave = String(d.alumno_id);
                  } else {
                    const dni = soloDigitos(d.alumno_dni); d.alumno_dni = dni;
                    if (!lote.dnis.has(dni)) {
                      const as = await alumnosPorDni(dni);
                      if (as.length !== 1) return error(`${n}: ${as.length ? `hay ${as.length} alumnos con DNI ${dni}; usá alumno_id` : `no hay ningún alumno con DNI ${dni} (ni se da de alta en este pedido)`}.`);
                      d._alumnoId = as[0].id;
                    }
                    clave = "dni:" + dni;
                  }
                  const par = `${clave}|${d._curso}`;
                  if (lote.inscripciones.has(par)) return error(`${n}: esa inscripción está repetida en el pedido.`);
                  const alId = (!vacio(d.alumno_id) ? d.alumno_id : d._alumnoId) as string | undefined;
                  const cuId = (!vacio(d.curso_id) ? d.curso_id : d._cursoId) as string | undefined;
                  if (alId && cuId && await existeInscripcion(alId, cuId)) return error(`${n}: ese alumno ya está inscripto en «${d._curso}».`);
                  lote.inscripciones.add(par);
                  d.estado = d.estado ?? "Inscripto"; d.fecha_inscripcion = d.fecha_inscripcion ?? new Date().toISOString().slice(0, 10); d.monto_pagado = 0;
                } else { // curso_instructores
                  const ec = await refCurso(); if (ec) return error(ec);
                  if (vacio(d.instructor_id) || !UUID.test(String(d.instructor_id))) return error(`${n}: falta el instructor_id (uuid) del instructor. Buscalo en instructores.`);
                  const { data: ins } = await admin.from("instructores").select("id").eq("id", String(d.instructor_id)).maybeSingle();
                  if (!ins) return error(`${n}: no existe el instructor ${d.instructor_id}.`);
                  d.rol = d.rol ?? "titular";
                  if (!MSP_ROLES_INSTRUCTOR.includes(String(d.rol))) return error(`${n}: el rol tiene que ser ${MSP_ROLES_INSTRUCTOR.join(", ")}.`);
                  const par = `${d.instructor_id}|${d._curso}`;
                  if (lote.asignaciones.has(par)) return error(`${n}: esa asignación está repetida en el pedido.`);
                  const cuId = (!vacio(d.curso_id) ? d.curso_id : d._cursoId) as string | undefined;
                  if (cuId && await existeAsignacion(String(d.instructor_id), cuId)) return error(`${n}: ese instructor ya está asignado a «${d._curso}».`);
                  lote.asignaciones.add(par);
                }
                delete d._curso; delete d._cursoId; delete d._alumnoId; // se vuelven a resolver al confirmar
                ops.push({ tabla: o.tabla, accion: "alta", antes: {}, despues: d, msp: true });
                continue;
              }
              if (!ALTA[o.tabla]) return error(`${n}: no se pueden dar de alta filas en ${o.tabla} por el conector.`);
              const esAlumnoMsp = o.tabla === "alumnos" && !vacio(campos.msp_tipo);
              const e1 = fuera(o.tabla === "alumnos" ? [...EDITABLE.alumnos, ...MSP_ALUMNO_CAMPOS] : EDITABLE[o.tabla]); if (e1) return e1;
              const faltan = ALTA[o.tabla].filter((k) => vacio(campos[k]));
              if (faltan.length) return error(`${n}: para dar de alta en ${o.tabla} falta ${faltan.join(", ")}.`);
              const d: Record<string, unknown> = { ...campos };
              if (o.tabla === "alumnos") {
                if (esAlumnoMsp && vacio(d.dni)) return error(`${n}: un alumno del programa MSP se da de alta con DNI.`);
                if (!vacio(d.dni)) {
                  const dni = soloDigitos(d.dni); d.dni = dni;
                  if (lote.dnis.has(dni) || (await alumnosPorDni(dni)).length) return error(`${n}: ya existe un alumno con DNI ${dni}. No se da de alta de nuevo.`);
                  lote.dnis.add(dni);
                }
              }
              ops.push({ tabla: o.tabla, accion: "alta", antes: {}, despues: d, msp: esAlumnoMsp });
              continue;
            }

            if (!o.id || !UUID.test(o.id)) return error(`${n}: falta el id (uuid) de la fila a modificar. Buscalo con consultar.`);
            if (!EDITABLE[o.tabla]) return error(`${n}: en ${o.tabla} solo se pueden dar de alta filas por el conector.`);
            const { data: fila, error: eF } = await admin.from(o.tabla).select("*").eq("id", o.id).maybeSingle();
            if (eF) return error(`${n}: ${eF.message}`);
            if (!fila) return error(`${n}: no existe una fila de ${o.tabla} con id ${o.id}.`);
            // Qué campos se pueden tocar depende de si la fila es del programa MSP
            let permitidos = EDITABLE[o.tabla];
            let msp = false;
            if (o.tabla === "cursos" && esCursoMsp(fila)) { permitidos = MSP_CURSO_CAMPOS; msp = true; }
            else if (o.tabla === "alumnos" && await alumnoEsMsp(fila)) { permitidos = [...EDITABLE.alumnos, ...MSP_ALUMNO_CAMPOS]; msp = true; }
            else if (o.tabla === "inscripciones" || o.tabla === "curso_instructores") {
              msp = esCursoMsp(await cursoPorId(String(fila.curso_id)));
              if (o.tabla === "curso_instructores" && !msp) return error(`${n}: las asignaciones de instructores solo se cambian por el conector en cursos del programa MSP.`);
            }
            const e2 = fuera(permitidos); if (e2) return e2;
            if (o.tabla === "alumnos" && "dni" in campos && !vacio(campos.dni)) {
              const otros = (await alumnosPorDni(campos.dni)).filter((a) => a.id !== fila.id);
              if (otros.length) return error(`${n}: ya hay otro alumno con DNI ${soloDigitos(campos.dni)}.`);
            }
            if (o.tabla === "cursos" && "nombre" in campos && (await cursoPorNombre(String(campos.nombre).trim())).some((c) => c.id !== fila.id)) {
              return error(`${n}: ya hay otro curso llamado «${campos.nombre}».`);
            }
            const antes: Record<string, unknown> = {};
            const despues: Record<string, unknown> = {};
            for (const k of claves) {
              if (!igual(fila[k], campos[k])) { antes[k] = fila[k] ?? null; despues[k] = campos[k]; }
            }
            if (!Object.keys(despues).length) { avisos.push(`${n}: ${etiquetaDe(o.tabla, fila)} ya tiene esos valores; se omite.`); continue; }
            ops.push({ tabla: o.tabla, id: o.id, accion: "modificar", antes, despues, etiqueta: etiquetaDe(o.tabla, fila), msp });

            if (CONTABLES.has(o.tabla)) {
              const cf = CAMPO_FECHA[o.tabla];
              const fechas = new Set([fila[cf], despues[cf]].filter(Boolean));
              for (const f of fechas) {
                if (await mesCerrado(fila.sociedad, f)) avisos.push(`${n}: el mes ${String(f).slice(0, 7)} de ${fila.sociedad} está CERRADO en 🔒 Cierre de mes; el cambio lo modifica después del cierre.`);
              }
              if (o.tabla === "asientos_contables" && "anulado" in despues) {
                avisos.push(`${n}: ${despues.anulado ? "anular" : "reactivar"} el asiento cambia los saldos contables de ${fila.sociedad}.`);
              }
              if ((o.tabla === "comprobante_pagos" || o.tabla === "ordenes_pago") && cf in despues) {
                const { count } = await admin.from("asientos_contables").select("id", { count: "exact", head: true })
                  .eq("origen_id", o.id).eq("anulado", false);
                const enPedido = operaciones.some((x) => x.tabla === "asientos_contables" && "fecha" in (x.campos || {}));
                if (count && !enPedido) avisos.push(`${n}: hay ${count} asiento(s) de este pago con la fecha vieja; conviene corregir también su fecha en el mismo pedido.`);
              }
            }
          }
          if (!ops.length) return texto(`No hay nada que cambiar.\n${avisos.join("\n")}`);
          if (operaciones.length > MAX_OPS && ops.some((o) => !o.msp)) {
            return error(`Un pedido de más de ${MAX_OPS} operaciones solo se acepta si todas son del programa MSP (residentes). Partilo en pedidos de hasta ${MAX_OPS}.`);
          }

          const { data: cambio, error: eC } = await admin.from("asistente_cambios")
            .insert({ canal: "conector", usuario_id: usuario.id, usuario_email: user.email, motivo, operaciones: ops })
            .select("id").single();
          if (eC) return error(`No se pudo registrar la propuesta: ${eC.message}`);
          await registrar("proponer_cambio", cambio.id, ops.length, null);
          return texto(
            `PROPUESTA (todavía NO aplicada) — cambio_id: ${cambio.id}\nMotivo: ${motivo}\n\n${resumenOps(ops)}` +
            (avisos.length ? `\n\nAvisos:\n- ${avisos.join("\n- ")}` : "") +
            `\n\nMostrale esto al usuario y preguntale si lo aplicás. Con su OK, llamá a confirmar_cambio con este cambio_id (vence en ${VENCE_MIN} minutos).`,
          );
        } catch (e) {
          return error(`Error: ${(e as Error).message}`);
        }
      },
    );

    server.registerTool(
      "confirmar_cambio",
      {
        description: "Aplica un cambio propuesto con proponer_cambio. SOLO llamala después de que el usuario dijo explícitamente que sí en esta conversación. Verifica que nadie haya tocado esos datos mientras tanto.",
        inputSchema: z.object({ cambio_id: z.string().regex(UUID) }),
        annotations: { readOnlyHint: false, destructiveHint: true },
      },
      async ({ cambio_id }) => {
        const { data: c } = await admin.from("asistente_cambios").select("*").eq("id", cambio_id).maybeSingle();
        if (!c) return error("No existe ese cambio.");
        if (c.usuario_id !== usuario.id) return error("Ese cambio lo propuso otro usuario.");
        if (c.estado !== "propuesto") return error(`Ese cambio ya está ${c.estado}.`);
        if (Date.now() - new Date(c.created_at).getTime() > VENCE_MIN * 60000) {
          await admin.from("asistente_cambios").update({ estado: "cancelado", error: "vencido" }).eq("id", cambio_id);
          return error(`La propuesta venció (más de ${VENCE_MIN} minutos). Volvé a proponerla.`);
        }
        const ops = c.operaciones as Op[];

        // 1) Nadie cambió esos datos desde la propuesta
        for (const o of ops) {
          if (o.accion !== "modificar") continue;
          const { data: fila } = await admin.from(o.tabla).select(Object.keys(o.antes).join(",")).eq("id", o.id!).maybeSingle();
          const dif = !fila ? ["la fila ya no existe"] : Object.keys(o.antes).filter((k) => !igual((fila as unknown as Record<string, unknown>)[k], o.antes[k]));
          if (dif.length) {
            await admin.from("asistente_cambios").update({ estado: "fallido", error: `cambió antes de confirmar: ${o.tabla} ${o.id} ${dif.join(",")}` }).eq("id", cambio_id);
            return error(`No se aplicó nada: ${o.etiqueta || o.tabla} cambió desde la propuesta (${dif.join(", ")}). Volvé a consultar y proponer.`);
          }
        }

        // 2) Aplicar; si algo falla, se vuelve atrás lo ya aplicado
        const hechas: Op[] = [];
        try {
          for (const o of ops) {
            if (o.accion === "alta") {
              const fila = await prepararAlta(o);
              const { data, error: e } = await admin.from(o.tabla).insert(fila).select("*").single();
              if (e) throw new Error(`${o.tabla}: ${e.message}`);
              o.id = data.id;
              o.despues = Object.fromEntries(Object.keys(fila).map((k) => [k, data[k]]));
            } else {
              const { data, error: e } = await admin.from(o.tabla).update(o.despues).eq("id", o.id!).select(Object.keys(o.despues).join(",")).single();
              if (e) throw new Error(`${o.etiqueta || o.tabla}: ${e.message}`);
              o.despues = data as unknown as Record<string, unknown>; // valor real guardado (ej. horas con segundos)
            }
            hechas.push(o);
          }
        } catch (e) {
          for (const o of hechas.reverse()) {
            if (o.accion === "alta") await admin.from(o.tabla).delete().eq("id", o.id!);
            else await admin.from(o.tabla).update(o.antes).eq("id", o.id!);
          }
          const msg = (e as Error).message;
          await admin.from("asistente_cambios").update({ estado: "fallido", error: msg }).eq("id", cambio_id);
          await registrar("confirmar_cambio", cambio_id, null, msg);
          return error(`No se aplicó nada (se volvió atrás): ${msg}`);
        }
        await admin.from("asistente_cambios").update({ estado: "aplicado", aplicado_en: new Date().toISOString(), operaciones: ops }).eq("id", cambio_id);
        await registrar("confirmar_cambio", cambio_id, ops.length, null);
        return texto(`✅ Cambio aplicado (cambio_id ${cambio_id}).\n\n${resumenOps(ops)}\n\nSe puede deshacer con deshacer_cambio.`);
      },
    );

    server.registerTool(
      "deshacer_cambio",
      {
        description: "Deshace un cambio ya aplicado por el conector: vuelve los valores anteriores (y saca las filas que se dieron de alta). Solo si nadie volvió a modificar esos datos después. Pedile confirmación al usuario antes.",
        inputSchema: z.object({ cambio_id: z.string().regex(UUID) }),
        annotations: { readOnlyHint: false, destructiveHint: true },
      },
      async ({ cambio_id }) => {
        const { data: c } = await admin.from("asistente_cambios").select("*").eq("id", cambio_id).maybeSingle();
        if (!c) return error("No existe ese cambio.");
        if (c.estado !== "aplicado") return error(`Solo se deshace un cambio aplicado; este está ${c.estado}.`);
        const ops = c.operaciones as Op[];
        for (const o of ops) {
          const { data: fila } = await admin.from(o.tabla).select(Object.keys(o.despues).join(",")).eq("id", o.id!).maybeSingle();
          const dif = !fila ? ["la fila ya no existe"] : Object.keys(o.despues).filter((k) => !igual((fila as unknown as Record<string, unknown>)[k], o.despues[k]));
          if (dif.length) return error(`No se deshizo nada: ${o.etiqueta || o.tabla} se volvió a modificar después (${dif.join(", ")}). Hay que corregirlo a mano.`);
        }
        for (const o of [...ops].reverse()) {
          const { error: e } = o.accion === "alta"
            ? await admin.from(o.tabla).delete().eq("id", o.id!)
            : await admin.from(o.tabla).update(o.antes).eq("id", o.id!);
          if (e) {
            await registrar("deshacer_cambio", cambio_id, null, e.message);
            return error(`Falló al deshacer ${o.etiqueta || o.tabla}: ${e.message}. Revisalo a mano (puede haber quedado a medias).`);
          }
        }
        await admin.from("asistente_cambios").update({ estado: "deshecho", deshecho_en: new Date().toISOString(), deshecho_por: user.email }).eq("id", cambio_id);
        await registrar("deshacer_cambio", cambio_id, ops.length, null);
        const det = ops.map((o, i) => o.accion === "alta"
          ? `${i + 1}. Se quitó la fila dada de alta en ${o.tabla} (id ${o.id}).`
          : resumenOps([{ ...o, antes: o.despues, despues: o.antes }]).replace(/^1\./, `${i + 1}.`)).join("\n");
        return texto(`↩ Cambio deshecho (cambio_id ${cambio_id}). Volvieron los valores anteriores:\n\n${det}`);
      },
    );

    server.registerTool(
      "listar_cambios",
      {
        description: "Lista los últimos cambios de datos hechos o propuestos por el conector (de todos los administradores), con su estado y cambio_id.",
        inputSchema: z.object({ cantidad: z.number().int().min(1).max(50).default(15) }),
        annotations: { readOnlyHint: true },
      },
      async ({ cantidad }) => {
        const { data, error: e } = await admin.from("asistente_cambios")
          .select("id,usuario_email,motivo,estado,operaciones,created_at,aplicado_en,deshecho_en,deshecho_por,error")
          .order("created_at", { ascending: false }).limit(cantidad);
        if (e) return error(e.message);
        return texto(JSON.stringify((data || []).map((c) => ({ ...c, operaciones: (c.operaciones as Op[]).map((o) => ({ tabla: o.tabla, id: o.id, accion: o.accion, antes: o.antes, despues: o.despues })) }))));
      },
    );

    return server;
  });

  return handler.fetch(req);
});
