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
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

const FUENTES = [
  { nombre: "Viumi", query: "Viumi posnet planes de cuotas sin interés tarjetas de crédito bancos Argentina comercios adheridos" },
  { nombre: "Payway", query: "Payway posnet planes de cuotas sin interés tarjetas de crédito bancos Argentina comercios adheridos" },
  { nombre: "Banco Macro", query: "Banco Macro tarjeta de crédito cuotas sin interés comercios adheridos posnet Argentina" },
  { nombre: "Mercado Pago", query: "Mercado Pago Point posnet QR cuotas sin interés promociones comercios Argentina" },
  { nombre: "ICBC", query: "ICBC tarjeta de crédito cuotas sin interés comercios adheridos posnet Argentina" },
];

// Chequea el límite mensual de tokens de IA de la organización y del usuario.
// email=null (disparo por cron) asume la única organización activa (single-tenant hoy).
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

async function buscarTavily(query: string, apiKey: string) {
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      api_key: apiKey,
      query,
      search_depth: "advanced",
      max_results: 5,
      include_answer: true,
    }),
  });
  if (!res.ok) return null;
  return await res.json();
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  // Autenticación: JWT de usuario (disparo manual desde el panel) O CRON_SECRET (disparo programado)
  const authHeader = req.headers.get("Authorization");
  const cronSecret = req.headers.get("x-cron-secret");
  const CRON_SECRET = Deno.env.get("CRON_SECRET");
  let autorizado = false;
  let userEmail: string | null = null;

  if (cronSecret && CRON_SECRET && cronSecret === CRON_SECRET) {
    autorizado = true;
  } else if (authHeader) {
    const supabaseAuth = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
    const { data: { user } } = await supabaseAuth.auth.getUser();
    // Supervisores del Ministerio (rol «ministerio»): sin acceso a las funciones del panel, solo al Programa MSP
    if (user) { const { data: _u } = await supabaseAuth.from("usuarios").select("rol").ilike("email", user.email ?? "").maybeSingle(); if (_u?.rol === "ministerio") return new Response(JSON.stringify({ error: "Sin permiso" }), { status: 403, headers: { "Access-Control-Allow-Origin": "https://tomaslarran.github.io", "Content-Type": "application/json" } }); }
    if (user) { autorizado = true; userEmail = user.email ?? null; }
  }
  if (!autorizado) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: cors });

  try {
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const TAVILY_API_KEY = Deno.env.get("TAVILY_API_KEY");
    const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
    if (!TAVILY_API_KEY || !ANTHROPIC_API_KEY) {
      return new Response(JSON.stringify({ error: "Faltan TAVILY_API_KEY o ANTHROPIC_API_KEY en Secrets" }), { status: 500, headers: cors });
    }

    const limite = await chequearLimiteIA(supabase, userEmail);
    if (limite.bloqueado) {
      return new Response(JSON.stringify({ encontradas: 0, bloqueado: true, error: limite.mensaje }), {
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    // 1. Buscar en la web para cada fuente
    const resultadosBusqueda: { fuente: string; resultado: any }[] = [];
    for (const f of FUENTES) {
      const r = await buscarTavily(f.query, TAVILY_API_KEY);
      if (r) resultadosBusqueda.push({ fuente: f.nombre, resultado: r });
    }

    if (!resultadosBusqueda.length) {
      return new Response(JSON.stringify({ error: "La búsqueda web no devolvió resultados (Tavily)" }), { status: 500, headers: cors });
    }

    // 2. Pedirle a Claude que estructure las promociones encontradas
    const hoy = new Date().toLocaleDateString("es-AR", { timeZone: "America/Argentina/Salta" });
    const contexto = resultadosBusqueda.map(r => `### Fuente: ${r.fuente}\n${r.resultado.answer || ""}\n${(r.resultado.results || []).map((x: any) => `- ${x.title}: ${x.content?.slice(0, 500)} (${x.url})`).join("\n")}`).join("\n\n");

    const sistema = `Sos un analista que busca promociones de FINANCIACIÓN PARA COMERCIOS en medios de cobro con tarjeta, para un centro de simulación médica en Salta, Argentina (Metanoia SMX / SUDES / POINTERS) que cobra sus cursos con posnet/link de pago. Hoy es ${hoy}.

## QUÉ BUSCAR
Metanoia es un COMERCIO que cobra con tarjeta a través de procesadores de pago (Viumi, Payway) y wallets (Mercado Pago). Buscás promociones que Metanoia podría OFRECER A SUS CLIENTES al cobrarles un curso — planes de cuotas sin interés o descuentos vigentes que un procesador/posnet aplica cuando el cliente paga con tarjeta de determinado banco. Ejemplo real de lo que buscamos: "en Viumi a veces ofrecen pagos en 3 cuotas sin interés con tarjetas de Banco Macro en el posnet".

Te paso resultados de búsqueda web sobre 5 fuentes: Viumi, Payway, Banco Macro, Mercado Pago, ICBC.

## QUÉ DESCARTAR (importante)
- Promociones de compra en un comercio o cadena específica no relacionada al rubro de Metanoia (supermercados, electrodomésticos, indumentaria, etc.) — no interesa qué descuento da un local, sino qué plan de cuotas ofrece el MEDIO DE PAGO en general.
- **Ojo con la confusión Macro vs Makro**: "Banco Macro" es el banco (nuestra fuente). "Makro" es una cadena de supermercados mayoristas, sin relación con el banco. Si un resultado habla de Makro (supermercado), descartalo por completo — no es una promoción de Banco Macro.
- Resultados genéricos, viejos, sin fecha clara, o que no mencionen ni cuotas sin interés ni un % de descuento concreto.
- Noticias institucionales, cambios de firma, resultados financieros u otra información que no sea una promoción de pago concreta.

Si no encontrás nada concreto y verificado para una fuente, no inventes — omitila.
Respondé SOLO con un JSON array (sin texto adicional, sin markdown), cada elemento:
{"fuente":"Viumi|Payway|Banco Macro|Mercado Pago|ICBC","titulo":"...","descripcion":"resumen breve en español, máx 200 caracteres, aclarando con qué tarjeta/banco aplica si corresponde","descuento_pct":null o número,"cuotas_sin_interes":null o número entero,"vigencia_desde":"YYYY-MM-DD o null","vigencia_hasta":"YYYY-MM-DD o null","url_fuente":"..."}
Si no hay NINGUNA promoción concreta en todo el contexto, respondé: []`;

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
        max_tokens: 2048,
        system: sistema,
        messages: [{ role: "user", content: contexto }],
      }),
    });
    const data = await res.json();
    if (data.type === "error") throw new Error(data.error?.message ?? "API error");
    const texto = data.content?.[0]?.text ?? "[]";
    const jsonMatch = texto.match(/\[[\s\S]*\]/);
    const promos = jsonMatch ? JSON.parse(jsonMatch[0]) : [];

    if (data.usage) {
      try {
        await supabase.from("ia_uso").insert({
          funcion: "agente-promociones", modelo: data.model || null,
          input_tokens: data.usage.input_tokens || 0, output_tokens: data.usage.output_tokens || 0,
          cache_creation_input_tokens: data.usage.cache_creation_input_tokens || 0,
          cache_read_input_tokens: data.usage.cache_read_input_tokens || 0,
          organizacion_id: limite.organizacionId, usuario_id: limite.usuarioId,
        });
      } catch (_) {}
    }

    // 3. Limpiar pendientes anteriores (no revisados) y cargar los nuevos hallazgos
    await supabase.from("promociones_pago").delete().eq("estado", "pendiente");

    if (promos.length > 0) {
      const rows = promos.map((p: any) => ({
        fuente: p.fuente,
        titulo: p.titulo,
        descripcion: p.descripcion || null,
        descuento_pct: p.descuento_pct ?? null,
        cuotas_sin_interes: p.cuotas_sin_interes ?? null,
        vigencia_desde: p.vigencia_desde || null,
        vigencia_hasta: p.vigencia_hasta || null,
        url_fuente: p.url_fuente || null,
        estado: "pendiente",
        raw: p,
      }));
      await supabase.from("promociones_pago").insert(rows);
    }

    return new Response(JSON.stringify({ encontradas: promos.length }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});
