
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
    const { url, tipo, archivo_base64, content_type } = await req.json();
    if (!url && !archivo_base64) throw new Error("url o archivo requerido");

    const apiKey = Deno.env.get("ANTHROPIC_API_KEY") || Deno.env.get("anthropic_api_key");
    if (!apiKey) throw new Error("Sin API key");
    const h = { "x-api-key": apiKey, "anthropic-version": "2023-06-01", "content-type": "application/json" };

    const model = "claude-sonnet-4-6";

    const limite = await chequearLimiteIA(supabaseAuth, user.email ?? null);
    if (limite.bloqueado) {
      return new Response(JSON.stringify({ error: limite.mensaje }), { status: 402, headers: corsHeaders });
    }

    let ct = "", base64 = "", isPdf = false;
    if (archivo_base64) {
      ct = String(content_type || "");
      base64 = String(archivo_base64);
      isPdf = ct.includes("pdf");
    } else {
      const fileRes = await fetch(await urlLeible(url));
      if (!fileRes.ok) throw new Error("No se pudo obtener archivo: " + fileRes.status);
      ct = fileRes.headers.get("content-type") || "";
      base64 = toBase64(await fileRes.arrayBuffer());
      isPdf = ct.includes("pdf") || url.toLowerCase().endsWith(".pdf");
    }

    const promptText = tipo === "recibo"
      ? "Sos un experto en comprobantes argentinos. Analizá este RECIBO emitido por un proveedor (puede ser un escaneo, estar rotado o repetido como original y duplicado) y devolvé UNICAMENTE un JSON (sin markdown, sin texto extra):\n" +
        "{\n" +
        "  \"numero\": \"PPPP-NNNNNNNN (punto de venta y número del recibo, ej: 0087-00088300)\",\n" +
        "  \"fecha\": \"YYYY-MM-DD\",\n" +
        "  \"proveedor\": \"razon social del EMISOR\",\n" +
        "  \"cuit_emisor\": \"XX-XXXXXXXX-X\",\n" +
        "  \"concepto\": \"descripcion breve de lo cobrado\",\n" +
        "  \"total\": numero,\n" +
        "  \"sociedad\": \"SUDES o POINTERS o null\",\n" +
        "  \"cuit_receptor\": \"CUIT de a quien se emite o null\"\n" +
        "}\n\nREGLAS:\n" +
        "1. Emisor = quien cobra (encabezado). Receptor = el pagador (campo Apellido y Nombre / Cliente).\n" +
        "2. sociedad: CUIT 30-71699117-9 o nombre SUDES → SUDES; CUIT 30-71696585-2 o POINTERS → POINTERS; si no, null.\n" +
        "3. total: importe total del recibo, número puro sin puntos de miles (1234.56). Si el recibo está repetido (original y duplicado) no lo sumes dos veces.\n" +
        "4. null si no encontrás el campo."
      : tipo === "vep"
      ? "Sos un experto en impuestos argentinos (ARCA/AFIP). Analiza este VEP (Volante Electrónico de Pago) y devuelve UNICAMENTE un JSON (sin markdown, sin texto extra):\n" +
        "{\n" +
        "  \"tipo_impuesto\": \"IVA|IIBB|Ganancias|Autonomos|Otro\",\n" +
        "  \"periodo\": \"YYYY-MM o null\",\n" +
        "  \"fecha_vencimiento\": \"YYYY-MM-DD\",\n" +
        "  \"monto\": numero,\n" +
        "  \"numero_vep\": \"numero del VEP si aparece, o null\",\n" +
        "  \"sociedad\": \"SUDES o POINTERS o null\"\n" +
        "}\n\n" +
        "REGLAS:\n" +
        "1. tipo_impuesto: buscá 'IVA', 'Ingresos Brutos' (→ IIBB), 'Ganancias', 'Autónomos' (→ Autonomos), 'Bienes Personales', etc.\n" +
        "2. periodo: año y mes al que corresponde el pago (ej: 2026-07).\n" +
        "3. fecha_vencimiento: fecha límite de pago del VEP (campo 'Válido hasta', 'Vencimiento', 'Fecha de vencimiento').\n" +
        "4. monto: importe total a pagar, número puro sin puntos de miles (1234.56 no 1.234,56).\n" +
        "5. sociedad: si el CUIT del contribuyente es 30-71699117-9 → SUDES; si es 30-71696585-2 → POINTERS; si no identificás → null.\n" +
        "6. null si no encontrás el campo."
      : "Sos un experto en facturacion argentina. Analiza esta factura y devuelve UNICAMENTE un JSON (sin markdown, sin texto extra):\n" +
      "{\n" +
      "  \"tipo\": \"A|B|C|M|X\",\n" +
      "  \"numero\": \"XXXX-XXXXXXXX\",\n" +
      "  \"fecha\": \"YYYY-MM-DD\",\n" +
      "  \"fecha_vencimiento\": \"YYYY-MM-DD o null\",\n" +
      "  \"proveedor\": \"razon social del EMISOR (quien vende/emite)\",\n" +
      "  \"cuit\": \"XX-XXXXXXXX-X del EMISOR\",\n" +
      "  \"concepto\": \"descripcion breve del bien/servicio\",\n" +
      "  \"monto_neto\": numero,\n" +
      "  \"iva\": numero,\n" +
      "  \"neto_21\": numero o 0,\n" +
      "  \"neto_105\": numero o 0,\n" +
      "  \"neto_27\": numero o 0,\n" +
      "  \"neto_exento\": numero o 0,\n" +
      "  \"percepcion_iva\": numero o 0,\n" +
      "  \"percepcion_iva_15\": numero o 0,\n" +
      "  \"percepcion_iibb\": numero o 0,\n" +
      "  \"impuesto_interno\": numero o 0,\n" +
      "  \"retencion_ganancias\": numero o 0,\n" +
      "  \"otros_impuestos\": numero o 0,\n" +
      "  \"total\": numero,\n" +
      "  \"sociedad\": \"SUDES o POINTERS\",\n" +
      "  \"cuit_receptor\": \"CUIT de quien RECIBE la factura\"\n" +
      "}\n\n" +
      "REGLAS:\n" +
      "1. proveedor y cuit: siempre del EMISOR (quien vende, datos de arriba).\n" +
      "2. cuit_receptor: CUIT de quien compra/recibe (datos del cliente).\n" +
      "3. sociedad: mira el RECEPTOR. Si es SUDES o CUIT 30-71699117-9 -> SUDES. Si es POINTERS o CUIT 30-71696585-2 -> POINTERS. Si no se puede determinar -> SUDES por defecto.\n" +
      "4. Desglose neto: neto_21 (21%), neto_105 (10.5%), neto_27 (27% gas/luz/telefonia entre empresas), neto_exento. Si no podes distinguir pon 0 en todos y usa solo monto_neto.\n" +
      "5. iva: IVA discriminado total. percepcion_iva: percepcion IVA 3%. percepcion_iva_15: percepcion IVA 1.5%. percepcion_iibb: retenciones/percepciones IIBB. impuesto_interno: imp. internos. otros_impuestos: otros cargos no clasificados.\n" +
      "6. retencion_ganancias: monto de retencion de Impuesto a las Ganancias que figura en la factura o comprobante de retencion adjunto (campo 'Ret. Ganancias', 'Retencion Gcias', codigo SICORE, etc). Si no hay, 0.\n" +
      "7. null si no encontras el campo. Numeros sin puntos de miles (1234.56 no 1.234,56).";

    const content = isPdf
      ? [{ type:"document", source:{type:"base64", media_type:"application/pdf", data:base64} }, { type:"text", text:promptText }]
      : [{ type:"image", source:{type:"base64", media_type: ct.includes("png")?"image/png":"image/jpeg", data:base64} }, { type:"text", text:promptText }];

    const reqHeaders: Record<string,string> = {...h};
    if (isPdf) reqHeaders["anthropic-beta"] = "pdfs-2024-09-25";

    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method:"POST", headers: reqHeaders,
      body: JSON.stringify({ model, max_tokens:1024, messages:[{role:"user", content}] })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(JSON.stringify(data));

    const text = data.content?.[0]?.text?.trim() ?? "";
    const clean = text.replace(/^```[a-z]*\n?/,"").replace(/\n?```$/,"").trim();

    if (data.usage) {
      try {
        await supabaseAuth.from("ia_uso").insert({
          funcion: "leer-factura", modelo: data.model || model || null,
          input_tokens: data.usage.input_tokens || 0, output_tokens: data.usage.output_tokens || 0,
          cache_creation_input_tokens: data.usage.cache_creation_input_tokens || 0,
          cache_read_input_tokens: data.usage.cache_read_input_tokens || 0,
          organizacion_id: limite.organizacionId, usuario_id: limite.usuarioId,
        });
      } catch (_) {}
    }

    return new Response(clean, { headers:{...corsHeaders,"Content-Type":"application/json"} });
  } catch(e) {
    return new Response(JSON.stringify({error:(e as Error).message}), { status:500, headers:corsHeaders });
  }
});
