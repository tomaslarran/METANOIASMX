import { serve as _serveStd } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// Orígenes del panel que pueden llamar a esta función: la dirección vieja y la nueva conviven durante el
// cambio de dominio. Se cambia sin redeployar con el secret ORIGENES_PERMITIDOS (lista separada por comas).
const ORIGENES_PANEL = (Deno.env.get("ORIGENES_PERMITIDOS") ?? "https://tomaslarran.github.io,https://panel.metanoiasme.com").split(",").map((s) => s.trim()).filter(Boolean);
// deno-lint-ignore no-explicit-any
function _conOrigenPanel(h: (req: Request, info?: any) => Response | Promise<Response>) {
  // deno-lint-ignore no-explicit-any
  return async (req: Request, info?: any): Promise<Response> => {
    const res = await h(req, info);
    const o = req.headers.get("Origin") ?? "";
    if (!o || !ORIGENES_PANEL.includes(o) || res.headers.get("Access-Control-Allow-Origin") !== "https://tomaslarran.github.io") return res;
    const hs = new Headers(res.headers);
    hs.set("Access-Control-Allow-Origin", o);
    hs.append("Vary", "Origin");
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: hs });
  };
}
// deno-lint-ignore no-explicit-any
const serve = (h: (req: Request) => Response | Promise<Response>) => _serveStd(_conOrigenPanel(h as any));

const cors = {
  "Access-Control-Allow-Origin": "https://tomaslarran.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Chequea el límite mensual de tokens de IA de la organización y del usuario.
async function chequearLimiteIA(supabase: any, email: string | null) {
  const inicioMes = new Date();
  inicioMes.setUTCDate(1);
  inicioMes.setUTCHours(0, 0, 0, 0);
  const inicioMesISO = inicioMes.toISOString();
  const renuevaMes = new Date(inicioMes);
  renuevaMes.setUTCMonth(renuevaMes.getUTCMonth() + 1);
  const renuevaStr = renuevaMes.toLocaleDateString("es-AR", { day: "2-digit", month: "long", timeZone: "America/Argentina/Salta" });

  let usuario: any = null;
  if (email) {
    const { data } = await supabase.from("usuarios").select("id,organizacion_id,limite_tokens_mensual").ilike("email", email).maybeSingle();
    usuario = data;
  }
  let organizacionId: string | null = usuario?.organizacion_id ?? null;
  let organizacion: any = null;
  if (organizacionId) {
    const { data } = await supabase.from("organizaciones").select("id,limite_tokens_mensual").eq("id", organizacionId).maybeSingle();
    organizacion = data;
  } else {
    const { data } = await supabase.from("organizaciones").select("id,limite_tokens_mensual").limit(1).maybeSingle();
    organizacion = data;
    organizacionId = organizacion?.id ?? null;
  }

  if (organizacion?.limite_tokens_mensual) {
    const { data: usoOrg } = await supabase.from("ia_uso").select("input_tokens,output_tokens,cache_creation_input_tokens,cache_read_input_tokens").eq("organizacion_id", organizacionId).gte("created_at", inicioMesISO);
    const totalOrg = (usoOrg || []).reduce((s: number, r: any) => s + (r.input_tokens || 0) + (r.output_tokens || 0) + (r.cache_creation_input_tokens || 0) + (r.cache_read_input_tokens || 0), 0);
    if (totalOrg >= organizacion.limite_tokens_mensual) {
      return { bloqueado: true, motivo: "organizacion", mensaje: `Se alcanzó el límite mensual de uso de IA de la organización. Se renueva el ${renuevaStr}. Pedile a un admin que amplíe el plan.`, usuarioId: usuario?.id ?? null, organizacionId };
    }
  }
  if (usuario?.limite_tokens_mensual) {
    const { data: usoUser } = await supabase.from("ia_uso").select("input_tokens,output_tokens,cache_creation_input_tokens,cache_read_input_tokens").eq("usuario_id", usuario.id).gte("created_at", inicioMesISO);
    const totalUser = (usoUser || []).reduce((s: number, r: any) => s + (r.input_tokens || 0) + (r.output_tokens || 0) + (r.cache_creation_input_tokens || 0) + (r.cache_read_input_tokens || 0), 0);
    if (totalUser >= usuario.limite_tokens_mensual) {
      return { bloqueado: true, motivo: "usuario", mensaje: `Alcanzaste tu límite mensual personal de uso de IA. Se renueva el ${renuevaStr}. Pedile a un admin que te amplíe el límite.`, usuarioId: usuario.id, organizacionId };
    }
  }
  return { bloqueado: false, motivo: null as string | null, mensaje: null as string | null, usuarioId: usuario?.id ?? null, organizacionId };
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: cors });
  const supabaseAuth = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
  const { data: { user } } = await supabaseAuth.auth.getUser();
  // Supervisores del Ministerio (rol «ministerio»): sin acceso a las funciones del panel, solo al Programa MSP
  if (user) { const { data: _u } = await supabaseAuth.from("usuarios").select("rol").ilike("email", user.email ?? "").maybeSingle(); if (_u?.rol === "ministerio") return new Response(JSON.stringify({ error: "Sin permiso" }), { status: 403, headers: { "Access-Control-Allow-Origin": "https://tomaslarran.github.io", "Content-Type": "application/json" } }); }
  if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: cors });

  try {
    const { message, historial = [] } = await req.json();

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const hace7dias = new Date();
    hace7dias.setDate(hace7dias.getDate() - 7);
    const fecha7dias = hace7dias.toISOString().split("T")[0];

    // Período actual y anterior para comprobantes
    const ahora = new Date();
    const periodoActual = ahora.toISOString().slice(0, 7); // "YYYY-MM"
    const hace3meses = new Date(ahora);
    hace3meses.setMonth(hace3meses.getMonth() - 3);
    const periodo3m = hace3meses.toISOString().slice(0, 7);

    const [conceptos, valores, cobranzas, prestamos, inversiones, invMovimientos, rendDiarios, inflacion, empleados, pagosEmpleados, comprobantes, inscripciones] = await Promise.all([
      supabase.from("cf_conceptos").select("nombre,tipo,categoria,sociedad").eq("activo", true),
      supabase.from("cf_valores").select("concepto_id,periodo,monto,monto_real,cf_conceptos(nombre,tipo,sociedad)"),
      supabase.from("cf_cobranzas").select("descripcion,monto,fecha_vencimiento,estado,empresa").order("fecha_vencimiento"),
      supabase.from("cf_prestamos").select("nombre,sociedad,capital,cuota_mensual,tasa,saldo_pendiente").eq("activo", true),
      supabase.from("cf_inversiones").select("id,nombre,tipo,entidad,sociedad,capital,valor_actual,tna,fecha_inicio,fecha_vencimiento,plazo_rescate,objetivo,tipo_riesgo,estado"),
      supabase.from("cf_inversiones_movimientos").select("inversion_id,tipo,monto,fecha").order("fecha", { ascending: false }).limit(50),
      supabase.from("rendimientos_diarios").select("inversion_id,fecha,valor").gte("fecha", fecha7dias).order("fecha", { ascending: true }),
      supabase.from("inflacion_mensual").select("periodo,tasa,rend_cartera").order("periodo", { ascending: false }).limit(6),
      supabase.from("cf_empleados").select("nombre,categoria,empresa,monto_mensual,activo").eq("activo", true),
      supabase.from("cf_pagos_empleados").select("empleado_id,periodo,monto,pagado,cf_empleados(nombre,empresa)").order("periodo", { ascending: false }).limit(60),
      supabase.from("comprobantes_compra").select("proveedor,total,monto_neto,fecha,fecha_imputacion,sociedad,estado,concepto").gte("fecha", periodo3m).order("fecha", { ascending: false }).limit(100),
      supabase.from("inscripciones").select("alumno_id,curso_id,estado,monto,fecha_pago,cuotas,cursos(nombre,arancel),alumnos(nombre,apellido)").order("created_at", { ascending: false }).limit(150),
    ]);

    const hoy = new Date().toLocaleDateString("es-AR", { timeZone: "America/Argentina/Salta" });

    const sistema = `Sos el agente financiero de Metanoia SMX. Hoy es ${hoy}.
La empresa tiene dos sociedades: SUDES (capacitación médica) y POINTERS (logística/servicios).
Respondé en español, de forma clara y concisa. Usá pesos argentinos ($) con separador de miles.
Si algo no podés calcularlo con los datos disponibles, decílo claramente.

CONCEPTOS DE CASH FLOW:
${JSON.stringify(conceptos.data)}

VALORES POR PERÍODO (monto=proyectado, monto_real=ejecutado):
${JSON.stringify(valores.data)}

COBRANZAS (cheques y cobros):
${JSON.stringify(cobranzas.data)}

PRÉSTAMOS ACTIVOS:
${JSON.stringify(prestamos.data)}

INVERSIONES:
${JSON.stringify(inversiones.data)}

MOVIMIENTOS DE INVERSIONES (aportes y rescates por inversion_id):
${JSON.stringify(invMovimientos.data)}

RENDIMIENTOS DIARIOS ÚLTIMOS 30 DÍAS:
${JSON.stringify(rendDiarios.data)}

INFLACIÓN ÚLTIMOS 6 MESES (periodo=YYYY-MM, tasa=inflación mensual %, rend_cartera=rendimiento cartera % ese mes):
${JSON.stringify(inflacion.data)}

EMPLEADOS Y HONORARIOS ACTIVOS (monto_mensual = honorario/sueldo mensual):
${JSON.stringify(empleados.data)}

PAGOS A EMPLEADOS ÚLTIMOS 5 MESES (pagado=true/false indica si fue abonado):
${JSON.stringify(pagosEmpleados.data)}

COMPROBANTES DE COMPRA ÚLTIMOS 3 MESES (facturas de proveedores):
${JSON.stringify(comprobantes.data)}

COBRANZAS DE CURSOS - INSCRIPCIONES (estado=pagado/pendiente/cuotas, monto=lo abonado, cuotas=cant. cuotas):
${JSON.stringify(inscripciones.data)}`;

    // Limitar historial para no exceder contexto (sistema prompt es grande)
    // Anthropic rechaza cualquier campo que no sea role/content en messages.
    const historialReciente = historial.slice(-6).map((h: any) => ({ role: h.role, content: h.content }));

    const limite = await chequearLimiteIA(supabase, user.email ?? null);
    if (limite.bloqueado) {
      return new Response(JSON.stringify({ respuesta: limite.mensaje }), {
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 2048,
        system: sistema,
        messages: [...historialReciente, { role: "user", content: message }],
      }),
    });

    const data = await res.json();

    if (data.type === "error") {
      const tipo = data.error?.type ?? "error";
      if (tipo === "overloaded_error") {
        return new Response(JSON.stringify({ respuesta: "El servicio está saturado en este momento. Intentá de nuevo en unos segundos." }), {
          headers: { ...cors, "Content-Type": "application/json" },
        });
      }
      throw new Error(data.error?.message ?? "Error de API");
    }

    const respuesta = data.content?.[0]?.text ?? "No pude generar una respuesta.";

    if (data.usage) {
      try {
        await supabase.from("ia_uso").insert({
          funcion: "agente-financiero", modelo: data.model || null,
          input_tokens: data.usage.input_tokens || 0, output_tokens: data.usage.output_tokens || 0,
          cache_creation_input_tokens: data.usage.cache_creation_input_tokens || 0,
          cache_read_input_tokens: data.usage.cache_read_input_tokens || 0,
          organizacion_id: limite.organizacionId, usuario_id: limite.usuarioId,
        });
      } catch (_) {}
    }

    return new Response(JSON.stringify({ respuesta }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});
