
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
const _servirPanel = (h: (req: Request) => Response | Promise<Response>) => Deno.serve(_conOrigenPanel(h as any));
const corsHeaders = {
  "Access-Control-Allow-Origin": "https://tomaslarran.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Los archivos del panel viven en buckets que pasan a ser privados: si la URL apunta a uno de ellos se pide
// una URL firmada de corta duración con permisos de servidor. Solo buckets de esta lista (nunca extractos, balances, etc.).
const BUCKETS_LEIBLES = ["Facturas", "impuestos-vep", "curso-archivos", "mensajes-media"];
async function urlLeible(url: string): Promise<string> {
  const base = Deno.env.get("SUPABASE_URL")!;
  const pref = base + "/storage/v1/object/";
  if (!url.startsWith(pref)) return url;
  const resto = url.slice(pref.length).split("?")[0].replace(/^(public|authenticated)\//, "");
  const i = resto.indexOf("/");
  if (i < 0) return url;
  const bucket = decodeURIComponent(resto.slice(0, i));
  if (!BUCKETS_LEIBLES.includes(bucket)) return url;
  const path = decodeURIComponent(resto.slice(i + 1));
  const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
  const admin = createClient(base, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data, error } = await admin.storage.from(bucket).createSignedUrl(path, 300);
  return error || !data?.signedUrl ? url : data.signedUrl;
}

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.slice(i, i + 8192));
  return btoa(binary);
}

_servirPanel(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });
  const { createClient } = await import("https://esm.sh/@supabase/supabase-js@2");
  const supabaseAuth = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
  const { data: { user } } = await supabaseAuth.auth.getUser();
  // Supervisores del Ministerio (rol «ministerio»): sin acceso a las funciones del panel, solo al Programa MSP
  if (user) { const { data: _u } = await supabaseAuth.from("usuarios").select("rol").ilike("email", user.email ?? "").maybeSingle(); if (_u?.rol === "ministerio") return new Response(JSON.stringify({ error: "Sin permiso" }), { status: 403, headers: { "Access-Control-Allow-Origin": "https://tomaslarran.github.io", "Content-Type": "application/json" } }); }
  if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });

  try {
    const body = await req.json();
    const urlList: string[] = body.urls?.length ? body.urls : (body.url ? [body.url] : []);
    if (!urlList.length) throw new Error("url requerida");

    const apiKey = Deno.env.get("ANTHROPIC_API_KEY") || Deno.env.get("anthropic_api_key");
    if (!apiKey) throw new Error("Sin API key");
    const h = { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" };

    const contentBlocks: unknown[] = [];
    for (const url of urlList) {
      const fileRes = await fetch(await urlLeible(url));
      if (!fileRes.ok) throw new Error("No se pudo descargar: " + url.split("/").pop());
      const contentType = fileRes.headers.get("content-type") || "application/octet-stream";
      const buffer = await fileRes.arrayBuffer();
      const b64 = toBase64(buffer);
      const isPdf = contentType.includes("pdf") || url.toLowerCase().endsWith(".pdf");
      const isImage = contentType.startsWith("image/") || /\.(jpg|jpeg|png|gif|webp)$/i.test(url);
      if (isPdf) {
        contentBlocks.push({ type: "document", source: { type: "base64", media_type: "application/pdf", data: b64 } });
      } else if (isImage) {
        const mediaType = contentType.startsWith("image/") ? contentType.split(";")[0] : "image/jpeg";
        contentBlocks.push({ type: "image", source: { type: "base64", media_type: mediaType, data: b64 } });
      } else {
        throw new Error("Formato no soportado en " + url.split("/").pop() + ". Usá JPG, PNG o PDF.");
      }
    }

    const tool = {
      name: "extraer_prestamo",
      description: "Extrae la información estructurada de un cuadro de marcha o plan de pagos de préstamo bancario",
      input_schema: {
        type: "object",
        properties: {
          entidad: { type: "string", description: "Nombre del banco o entidad financiera" },
          nombre_prestamo: { type: "string", description: "Descripción o nombre del préstamo" },
          monto_original: { type: "number", description: "Monto original del préstamo, número puro sin separadores" },
          tasa_nominal_anual: { type: ["number", "null"], description: "TNA en porcentaje, ej: 33.5" },
          tasa_efectiva_anual: { type: ["number", "null"], description: "TEA en porcentaje, ej: 38.5" },
          fecha_inicio: { type: ["string", "null"], description: "Fecha de inicio en formato YYYY-MM-DD" },
          cuotas: {
            type: "array",
            description: "Lista de cuotas del plan de pagos",
            items: {
              type: "object",
              properties: {
                nro: { type: "number", description: "Número de cuota" },
                fecha: { type: ["string", "null"], description: "Fecha de vencimiento YYYY-MM-DD" },
                capital: { type: ["number", "null"], description: "Amortización de capital, número puro" },
                intereses: { type: ["number", "null"], description: "Intereses, número puro" },
                monto_total: { type: "number", description: "Monto total de la cuota, número puro" },
                saldo_restante: { type: ["number", "null"], description: "Saldo pendiente después de pagar, número puro" },
                pagada: { type: "boolean", description: "true si el documento indica que está pagada" }
              },
              required: ["nro", "monto_total", "pagada"]
            }
          }
        },
        required: ["entidad", "cuotas"]
      }
    };

    const prompt = `Analizá este cuadro de marcha / plan de pagos de préstamo bancario y extraé toda la información usando la herramienta extraer_prestamo.

Todos los montos deben ser números puros (sin puntos ni comas como separadores de miles, sin símbolo $).
Si no encontrás un campo, usá null.
Si no hay detalle de capital/intereses por cuota, dejá esos campos en null.

Planes de pago de impuestos (DGR Salta / Rentas F951A, ARCA, Municipalidad):
- Cada cuota suele tener DOS vencimientos (1° y 2° vencimiento, el 2° con recargo por pagar tarde). Es UNA SOLA cuota: devolvé una fila por cuota, con la fecha y el monto del 1° vencimiento. Nunca cargues el 2° vencimiento como otra cuota.
- La cuota 0 (o «Anticipo») es una cuota más: nro 0, con su monto como capital e intereses 0.
- «Amortización» es el capital y «Interés» los intereses de cada cuota.`;

    const claudeBody = {
      model: "claude-sonnet-4-6",
      max_tokens: 8192,
      tools: [tool],
      tool_choice: { type: "tool", name: "extraer_prestamo" },
      messages: [{ role: "user", content: [...contentBlocks, { type: "text", text: prompt }] }]
    };

    const aiRes = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: h, body: JSON.stringify(claudeBody) });
    if (!aiRes.ok) {
      const errText = await aiRes.text();
      throw new Error("Claude API error: " + errText.slice(0, 200));
    }
    const aiData = await aiRes.json();

    // Con tool_use, Claude devuelve el input como objeto JSON válido — sin parsing necesario
    const toolUse = (aiData.content || []).find((c: { type: string }) => c.type === "tool_use");
    if (!toolUse?.input) throw new Error("Claude no devolvió datos estructurados");

    return new Response(JSON.stringify(toolUse.input), {
      headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" }
    });
  }
});
