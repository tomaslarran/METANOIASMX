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
    const { prompt, publicaciones, videosIA, imagenes, pdfEjercicio } = await req.json();
    const ANTHROPIC_KEY = Deno.env.get("ANTHROPIC_API_KEY")!;

    let systemPrompt = `Sos el agente de comunicaciones de Metanoia SMX, empresa de capacitación médica en simulación de Salta, Argentina.
La empresa tiene dos sociedades: SUDES (cursos de simulación médica) y POINTERS (logística).
El equipo de comunicaciones: Valentina (redes, contratos), Mario (relaciones, cursos).
Plataformas: Instagram, Facebook, LinkedIn (Meta Business Suite).
Respondé siempre en español, de forma concisa, accionable y directa. Sin bullets excesivos.`;

    let userMsg = "";
    let userContent: any = null; // para mensajes con imágenes (visión)

    let parsedPrompt: any = null;
    try { parsedPrompt = JSON.parse(prompt); } catch {}

    if (parsedPrompt?.tipo === "validar") {
      userMsg = `Validá este caption para ${parsedPrompt.plataforma} de Metanoia SMX.
Verificá: tono profesional pero cercano, sin mencionar avales del Colegio Médico salvo que el curso esté explícitamente avalado, que no haya errores de comunicación institucional, y que esté optimizado para la plataforma.
Indicá qué está bien, qué cambiarías y por qué. Si hay problemas críticos, marcalos claramente.

CAPTION:
${parsedPrompt.caption}`;

    } else if (parsedPrompt?.tipo === "prompt_video") {
      const modo = parsedPrompt.modo || "txt2vid";
      const textoBase = modo === "vid2vid"
        ? `Generá un prompt optimizado para **video-to-video** en Runway Gen-4.5 o Kling 3.0. El usuario va a grabar el ejercicio médico con su celular (imperfecto, sin iluminación profesional) y subir ese video como referencia. La IA lo transformará manteniendo los movimientos originales pero mejorando la calidad visual.

El prompt debe:
- Estar en inglés
- Describir la TRANSFORMACIÓN VISUAL deseada, no la escena desde cero
- Indicar qué mantener del video original (los movimientos, la acción, el timing)
- Indicar qué mejorar: iluminación, calidad, estética quirúrgica, suavidad del movimiento
- Describir el estilo final: "professional surgical simulation aesthetic, clean studio lighting, smooth slow-motion, clinical environment"
- Ser conciso y directo — entre 60 y 100 palabras
- Terminar con: "preserve original hand movements and exercise steps, enhance visual quality only"
${pdfEjercicio ? "- Leé el PDF adjunto para entender los pasos del ejercicio y mencionar qué movimientos clave deben preservarse" : ""}
${imagenes?.length ? "- Analizá las fotos del simulador para describir los colores y materiales exactos que debe mantener la transformación" : ""}

Ejercicio: ${parsedPrompt.ejercicio || ""}
Objetivo: ${parsedPrompt.objetivo || ""}

Devolvé SOLO el prompt en inglés, listo para usar en modo video-to-video. Entre 60 y 100 palabras.`
        : `Generá un prompt optimizado para **Runway Gen-4.5** (modelo de video IA de alta calidad) que muestre visualmente el siguiente ejercicio de simulación médica laparoscópica.

Runway Gen-4.5 genera clips cinematográficos de alta calidad a partir de un prompt de texto más una imagen de referencia del simulador real. El prompt debe:
- Estar en inglés
- Describir UNA escena continua y cinematográfica (no múltiples shots separados)
- Empezar describiendo el sujeto principal y el entorno: qué se ve, cómo está iluminado, qué hay en el fondo
- Describir el movimiento de cámara: slow zoom in, gentle pan, static close-up, etc.
- Describir la acción clave del ejercicio con precisión: qué hacen las manos, qué instrumentos se usan, qué objeto se manipula
- Incluir: lighting (professional studio, clean surgical background), mood (educational, precise, clinical)
- Terminar con el estilo: "cinematic, slow motion, 4K, educational medical simulation, professional quality"
- NO usar formato Shot 1 / Shot 2 — es una sola toma fluida
- Ser muy específico sobre colores, materiales y movimientos del instrumento
${pdfEjercicio ? "- Leé el PDF adjunto y usá su contenido como referencia principal para describir con precisión los pasos, instrumentos y objetivos del ejercicio" : ""}
${imagenes?.length ? "- Analizá las imágenes adjuntas del simulador: describí con exactitud los colores reales, materiales, forma del equipo — el modelo usará estas fotos como referencia visual" : ""}

Ejercicio: ${parsedPrompt.ejercicio || ""}
Objetivo: ${parsedPrompt.objetivo || ""}

Devolvé SOLO el prompt en inglés, listo para pegar en Runway Gen-4.5. Entre 100 y 180 palabras.`;

      // Construir content blocks: PDF + imágenes + texto
      const contentBlocks: any[] = [];

      // PDF del ejercicio (document block)
      if (pdfEjercicio?.data) {
        contentBlocks.push({
          type: "document",
          source: {
            type: "base64",
            media_type: "application/pdf",
            data: pdfEjercicio.data,
          },
        });
      }

      // Imágenes de referencia
      if (imagenes?.length) {
        imagenes.slice(0, 6).forEach((img: any) => {
          contentBlocks.push({
            type: "image",
            source: {
              type: "base64",
              media_type: img.mediaType || "image/jpeg",
              data: img.data,
            },
          });
        });
      }

      // Texto del prompt
      contentBlocks.push({ type: "text", text: textoBase });

      if (contentBlocks.length > 1) {
        userContent = contentBlocks;
      } else {
        userMsg = textoBase;
      }

    } else if (prompt === "planificar_recap") {
      userMsg = `El equipo de Metanoia necesita lanzar una campaña de comunicación urgente mostrando todo lo ya realizado (más de 150 médicos capacitados, sociedades médicas que usan la plataforma, cursos realizados, etc.) frente a un conflicto con el Colegio Médico.
Se decidió NO esperar y comunicar activamente.

Eventos próximos: Olimpiada de simulación 22/05, Curso tórax (Johnson) 27-28/05, Jornada lavado de manos Hospital San Bernardo 26/05, Curso ginecología 27-30/05. Lanzamiento plataforma en junio.

Historial de publicaciones registradas: ${publicaciones.length} posts.

Planificá un calendario de contenido para las próximas 3 semanas (semana a semana), con qué publicar cada día, en qué plataforma, y el enfoque de cada post. Sé específico y accionable.`;

    } else if (parsedPrompt?.tipo === "buscar_tendencias") {
      const tema = parsedPrompt.tema || "simulación médica innovación";
      const TAVILY_KEY = Deno.env.get("TAVILY_API_KEY")!;

      // Búsqueda en Tavily
      const queries = [
        `${tema} 2025`,
        `medical simulation advances laparoscopic training 2025`,
        `simulación médica Argentina innovación`,
      ];

      const searchResults: string[] = [];
      for (const q of queries) {
        try {
          const tRes = await fetch("https://api.tavily.com/search", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              api_key: TAVILY_KEY,
              query: q,
              search_depth: "basic",
              max_results: 4,
              include_answer: false,
              include_raw_content: false,
            }),
          });
          const tData = await tRes.json();
          if (tData.results) {
            tData.results.forEach((r: any) => {
              searchResults.push(`TÍTULO: ${r.title}\nFUENTE: ${r.url}\nRESUMEN: ${r.content?.slice(0, 300) || ""}`);
            });
          }
        } catch (_) { /* ignorar errores de búsqueda individual */ }
      }

      const resultadosBusqueda = searchResults.length
        ? searchResults.join("\n\n---\n\n")
        : "No se encontraron resultados en la búsqueda.";

      userMsg = `Encontré los siguientes artículos y contenidos recientes sobre "${tema}":

${resultadosBusqueda}

Basándote en estos resultados, generá para el equipo de comunicaciones de Metanoia SMX:

1. **RESUMEN DE TENDENCIAS** (3-4 párrafos): Qué está pasando en el mundo de la simulación médica e innovación que sea relevante para Metanoia.

2. **IDEAS DE POSTS** (5 ideas concretas): Para cada una indicá:
   - Tema del post
   - Plataforma recomendada (Instagram/Facebook/LinkedIn)
   - Tipo de contenido (foto, reel, carrusel)
   - Angle o enfoque

3. **CALENDARIO SUGERIDO** para esta semana (lunes a viernes):
   - Qué publicar cada día
   - En qué plataforma
   - Por qué ese día/plataforma

Usá un tono práctico y accionable. El contenido tiene que conectar lo que está pasando en el mundo con lo que hace Metanoia.`;

    } else {
      const resumen = publicaciones.length ? publicaciones.slice(0, 30).map((p: any) =>
        `[${p.plataforma}/${p.tipo}] ${p.fecha_publicacion || ""} "${p.tema || ""}" — likes:${p.likes || 0} alcance:${p.alcance || 0} guardados:${p.guardados || 0} comentarios:${p.comentarios || 0}`
      ).join("\n") : "Sin publicaciones registradas aún.";

      userMsg = `Analizá el rendimiento de las últimas publicaciones de Metanoia SMX y devolvé:
1. Qué tipo de contenido y plataforma están funcionando mejor
2. Qué está fallando o tiene bajo rendimiento
3. El mejor horario/día si se puede inferir
4. 3 recomendaciones concretas y específicas para mejorar resultados
5. Qué publicar esta semana

HISTORIAL:
${resumen}`;
    }

    const limite = await chequearLimiteIA(supabaseAuth, user.email ?? null);
    if (limite.bloqueado) {
      return new Response(JSON.stringify({ respuesta: limite.mensaje }), {
        headers: { ...cors, "Content-Type": "application/json" },
      });
    }

    const claudeRes = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-6",
        max_tokens: 2048,
        system: systemPrompt,
        messages: [{ role: "user", content: userContent || userMsg }],
      }),
    });

    if (!claudeRes.ok) throw new Error(`Claude API error ${claudeRes.status}`);
    const claudeData = await claudeRes.json();
    if (claudeData.type === "error") throw new Error(claudeData.error?.message || "Error de Claude");
    const respuesta = claudeData.content?.[0]?.text ?? "Sin respuesta";

    if (claudeData.usage) {
      try {
        await supabaseAuth.from("ia_uso").insert({
          funcion: "agente-comunicaciones", modelo: claudeData.model || null,
          input_tokens: claudeData.usage.input_tokens || 0, output_tokens: claudeData.usage.output_tokens || 0,
          cache_creation_input_tokens: claudeData.usage.cache_creation_input_tokens || 0,
          cache_read_input_tokens: claudeData.usage.cache_read_input_tokens || 0,
          organizacion_id: limite.organizacionId, usuario_id: limite.usuarioId,
        });
      } catch (_) {}
    }

    return new Response(JSON.stringify({ respuesta }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });

  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});
