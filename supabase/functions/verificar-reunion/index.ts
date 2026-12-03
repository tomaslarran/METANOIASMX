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

// Extrae y parsea JSON de la respuesta de Claude, tolerando markdown code fences
function parsearAnalisis(rawText: string): any {
  let txt = rawText.trim();
  // Quitar ```json ... ``` o ``` ... ```
  txt = txt.replace(/^```[\w]*\s*/i, "").replace(/\s*```\s*$/i, "").trim();
  // Si sigue sin empezar con {, buscar el primer objeto JSON dentro del texto
  if (!txt.startsWith("{")) {
    const m = txt.match(/\{[\s\S]*\}/);
    if (m) txt = m[0];
  }
  return JSON.parse(txt);
}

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

async function analizarConClaude(transcripcionTexto: string, anthropicKey: string, supabase?: any, userEmail?: string | null): Promise<any> {
  let limite: any = null;
  if (supabase) {
    limite = await chequearLimiteIA(supabase, userEmail ?? null);
    if (limite.bloqueado) {
      return { resumen: limite.mensaje, temas_tratados: [], decisiones: [], tareas_extraidas: [], proximos_pasos: [] };
    }
  }
  const claudeRes = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": anthropicKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-6",
      max_tokens: 4096,
      system: `Sos el asistente de Metanoia SMX. Analizás transcripciones de reuniones de la empresa.
La empresa tiene dos sociedades: SUDES (capacitación médica) y POINTERS (logística/servicios).
El equipo es: Tomás (gestión económica), Mario (cursos/relaciones), Valentina (contratos/redes), Amparo (administración).

Dado el transcript de una reunión, analizalo y devolvé ÚNICAMENTE un objeto JSON válido.
No uses bloques de código markdown. No escribas nada antes ni después del JSON.
Empezá tu respuesta directamente con { y terminá con }.

Formato exacto:
{
  "resumen": "Resumen ejecutivo claro de 3-5 oraciones",
  "temas_tratados": ["tema 1", "tema 2"],
  "decisiones": ["Decisión concreta 1", "Decisión concreta 2"],
  "tareas_extraidas": [
    {"tarea": "descripción de la tarea", "responsable": "Nombre o null", "fecha_sugerida": "YYYY-MM-DD o null"}
  ],
  "proximos_pasos": ["paso 1", "paso 2"]
}

Si el transcript está vacío o es incomprensible, devolvé el JSON con campos vacíos.`,
      messages: [
        { role: "user", content: `TRANSCRIPT:\n\n${transcripcionTexto.slice(0, 150000)}` },
      ],
    }),
  });

  if (!claudeRes.ok) {
    const errBody = await claudeRes.text();
    throw new Error(`Claude API error ${claudeRes.status}: ${errBody.slice(0, 300)}`);
  }
  const claudeData = await claudeRes.json();
  // Si Claude devuelve un error en el cuerpo (ej: overloaded, invalid_request)
  if (claudeData.type === "error") {
    throw new Error(`Claude error: ${claudeData.error?.message || JSON.stringify(claudeData.error)}`);
  }
  if (supabase && claudeData.usage) {
    try {
      await supabase.from("ia_uso").insert({
        funcion: "verificar-reunion", modelo: claudeData.model || null,
        input_tokens: claudeData.usage.input_tokens || 0, output_tokens: claudeData.usage.output_tokens || 0,
        cache_creation_input_tokens: claudeData.usage.cache_creation_input_tokens || 0,
        cache_read_input_tokens: claudeData.usage.cache_read_input_tokens || 0,
        organizacion_id: limite?.organizacionId ?? null, usuario_id: limite?.usuarioId ?? null,
      });
    } catch (_) {}
  }
  const rawText = claudeData.content?.[0]?.text ?? "{}";
  try {
    return parsearAnalisis(rawText);
  } catch (e) {
    console.error("parsearAnalisis falló:", e, "raw:", rawText.slice(0, 500));
    return null;
  }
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
    const { reunion_id, reanalizar } = await req.json();
    if (!reunion_id) throw new Error("reunion_id requerido");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );
    const ASSEMBLY_KEY = Deno.env.get("ASSEMBLYAI_API_KEY")!;
    const ANTHROPIC_KEY = Deno.env.get("ANTHROPIC_API_KEY")!;

    // Obtener reunión de la DB
    const { data: reunion, error: dbErr } = await supabase
      .from("reuniones")
      .select("*")
      .eq("id", reunion_id)
      .single();

    if (dbErr || !reunion) throw new Error("Reunión no encontrada");

    // ── Modo re-análisis: usar transcripción ya guardada, llamar solo a Claude ──
    if (reanalizar && reunion.transcripcion) {
      const analisis = await analizarConClaude(reunion.transcripcion, ANTHROPIC_KEY, supabase, user.email ?? null);
      if (!analisis) throw new Error("Claude no pudo parsear la respuesta como JSON. Revisá los logs de la función.");

      await supabase.from("reuniones").update({
        resumen: analisis.resumen || null,
        decisiones: analisis.decisiones || [],
        tareas_extraidas: analisis.tareas_extraidas || [],
      }).eq("id", reunion_id);

      return new Response(JSON.stringify({
        estado: "listo",
        resumen: analisis.resumen,
        temas_tratados: analisis.temas_tratados,
        decisiones: analisis.decisiones,
        tareas_extraidas: analisis.tareas_extraidas,
        proximos_pasos: analisis.proximos_pasos,
        transcripcion_diarizada: reunion.transcripcion_diarizada,
        duracion_min: reunion.duracion_min,
      }), { headers: { ...cors, "Content-Type": "application/json" } });
    }

    // ── Normalizar audios: reuniones del flujo viejo (un solo assembly_job_id) ──
    let audios: any[] = Array.isArray(reunion.audios) ? [...reunion.audios] : [];
    if (!audios.length && reunion.assembly_job_id && reunion.estado !== "listo") {
      audios.push({ id: "original", nombre: "Audio original", estado: "processing", job_id: reunion.assembly_job_id, subido_en: reunion.created_at, legacy: true });
    }
    const resumenAudios = () => audios.map((a) => ({ id: a.id, nombre: a.nombre, estado: a.estado, error: a.error || null }));

    // ── Consultar en AssemblyAI cada audio que sigue procesando ──
    const letrasHablantes = ["A","B","C","D","E","F","G","H","I","J"];
    const participantes: string[] = reunion.participantes || [];
    let nuevoCompletado = false;
    for (const a of audios) {
      if (a.estado !== "processing" || !a.job_id) continue;
      const aaiRes = await fetch(`https://api.assemblyai.com/v2/transcript/${a.job_id}`, { headers: { "Authorization": ASSEMBLY_KEY } });
      const aaiData = await aaiRes.json();
      if (aaiData.status === "error") {
        a.estado = "error"; a.error = aaiData.error || "Error en AssemblyAI";
      } else if (aaiData.status === "completed") {
        const utterances: { speaker: string; text: string; start: number; end: number }[] = aaiData.utterances || [];
        const speakerMap: Record<string, string> = {};
        utterances.forEach((u) => {
          if (!speakerMap[u.speaker]) {
            const idx = letrasHablantes.indexOf(u.speaker);
            speakerMap[u.speaker] = participantes[idx] ?? `Hablante ${u.speaker}`;
          }
        });
        a.diarizada = utterances.map((u) => ({ speaker: speakerMap[u.speaker] || `Hablante ${u.speaker}`, texto: u.text, inicio_ms: u.start, fin_ms: u.end }));
        a.texto = utterances.length
          ? utterances.map((u) => `${speakerMap[u.speaker] || `Hablante ${u.speaker}`}: ${u.text}`).join("\n")
          : (aaiData.text || "");
        a.duracion_min = aaiData.audio_duration ? Math.round(aaiData.audio_duration / 60) : null;
        a.estado = "completed";
        nuevoCompletado = true;
      }
    }
    if (reunion.audios !== undefined || audios.length) {
      await supabase.from("reuniones").update({ audios }).eq("id", reunion_id);
    }

    const procesando = audios.some((a) => a.estado === "processing");
    if (procesando) {
      await supabase.from("reuniones").update({ estado: "procesando" }).eq("id", reunion_id);
      return new Response(JSON.stringify({ estado: "procesando", audios: resumenAudios() }), { headers: { ...cors, "Content-Type": "application/json" } });
    }

    const completados = audios.filter((a) => a.estado === "completed");
    if (audios.length && !completados.length) {
      await supabase.from("reuniones").update({ estado: "error" }).eq("id", reunion_id);
      return new Response(JSON.stringify({ estado: "error", error: audios.map((a) => a.error).filter(Boolean).join(" | ") || "Falló la transcripción", audios: resumenAudios() }), { headers: { ...cors, "Content-Type": "application/json" } });
    }

    // Ya estaba lista y no hay nada nuevo: devolver lo guardado
    if (reunion.estado === "listo" && !nuevoCompletado) {
      return new Response(JSON.stringify({
        estado: "listo", resumen: reunion.resumen, decisiones: reunion.decisiones,
        tareas_extraidas: reunion.tareas_extraidas, transcripcion_diarizada: reunion.transcripcion_diarizada,
        duracion_min: reunion.duracion_min, audios: resumenAudios(),
      }), { headers: { ...cors, "Content-Type": "application/json" } });
    }
    if (!completados.length) throw new Error("La reunión no tiene audios");

    // ── Unir todos los audios completados, en orden ──
    completados.sort((a, b) => String(a.subido_en || "").localeCompare(String(b.subido_en || "")));
    const transcripcionTexto = completados.length === 1
      ? completados[0].texto
      : completados.map((a, i) => `--- Audio ${i + 1}: ${a.nombre} ---\n${a.texto}`).join("\n\n");
    const transcripcionDiarizada = completados.flatMap((a, i) => (a.diarizada || []).map((u: any) => ({ ...u, audio: i + 1 })));
    const duracionMin = completados.reduce((s, a) => s + (a.duracion_min || 0), 0) || null;

    // ── Análisis con Claude sobre la transcripción completa ──
    const analisis = await analizarConClaude(transcripcionTexto, ANTHROPIC_KEY, supabase, user.email ?? null) ?? {
      resumen: null, decisiones: [], tareas_extraidas: [], proximos_pasos: [], temas_tratados: [],
    };

    await supabase.from("reuniones").update({
      transcripcion: transcripcionTexto,
      transcripcion_diarizada: transcripcionDiarizada,
      resumen: analisis.resumen || null,
      decisiones: analisis.decisiones || [],
      tareas_extraidas: analisis.tareas_extraidas || [],
      duracion_min: duracionMin,
      estado: "listo",
    }).eq("id", reunion_id);

    return new Response(JSON.stringify({
      estado: "listo",
      resumen: analisis.resumen,
      temas_tratados: analisis.temas_tratados,
      decisiones: analisis.decisiones,
      tareas_extraidas: analisis.tareas_extraidas,
      proximos_pasos: analisis.proximos_pasos,
      transcripcion_diarizada: transcripcionDiarizada,
      duracion_min: duracionMin,
      audios: resumenAudios(),
    }), { headers: { ...cors, "Content-Type": "application/json" } });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});
