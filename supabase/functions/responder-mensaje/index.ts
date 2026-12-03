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

const FB_PAGE_ID = "478694861999786";
const IG_PAGE_ID = "17841470857318268";
const WA_PHONE_NUMBER_ID = Deno.env.get("WA_PHONE_NUMBER_ID") || "1064395966761110";

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: cors });
  const supabaseAuth = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
  const { data: { user } } = await supabaseAuth.auth.getUser();
  // Supervisores del Ministerio (rol «ministerio»): sin acceso a las funciones del panel, solo al Programa MSP
  if (user) { const { data: _u } = await supabaseAuth.from("usuarios").select("rol").ilike("email", user.email ?? "").maybeSingle(); if (_u?.rol === "ministerio") return new Response(JSON.stringify({ error: "Sin permiso" }), { status: 403, headers: { "Access-Control-Allow-Origin": "https://tomaslarran.github.io", "Content-Type": "application/json" } }); }
  if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: cors });

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  try {
    const { from_id, plataforma, mensaje, enviado_por } = await req.json();
    if (!from_id || !plataforma || !mensaje?.trim()) {
      return new Response(JSON.stringify({ error: "Faltan parámetros" }), { status: 400, headers: cors });
    }

    // Enviar por la API correspondiente
    if (plataforma === "whatsapp") {
      const waToken = Deno.env.get("META_WA_TOKEN")!;
      const res = await fetch(`https://graph.facebook.com/v21.0/${WA_PHONE_NUMBER_ID}/messages`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${waToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          // Usuarios de WhatsApp con nombre de usuario: si no comparten el teléfono, el webhook trae
          // solo su BSUID (ej. "AR.1349…") y se les escribe con «recipient» en vez de «to».
          ...(/^\d+$/.test(String(from_id)) ? { to: from_id } : { recipient: from_id }),
          type: "text",
          text: { body: mensaje.trim() },
        }),
      });
      if (!res.ok) {
        const err = await res.text();
        throw new Error(`WhatsApp API error: ${err.slice(0, 200)}`);
      }

    } else if (plataforma === "instagram" || plataforma === "facebook") {
      // Instagram DM e Facebook Messenger usan page ID y token distintos, pero el mismo
      // host: el token de Instagram vigente (SUAT, ver nota en agente-mensajes) solo
      // funciona contra graph.facebook.com, no contra graph.instagram.com.
      const isIG = plataforma === "instagram";
      const base = "https://graph.facebook.com";
      const pageId = isIG ? IG_PAGE_ID : FB_PAGE_ID;
      const pageToken = isIG ? Deno.env.get("META_ACCESS_TOKEN")! : Deno.env.get("META_FB_PAGE_TOKEN")!;
      const res = await fetch(`${base}/v21.0/${pageId}/messages`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${pageToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          recipient: { id: from_id },
          message: { text: mensaje.trim() },
          messaging_type: "RESPONSE",
        }),
      });
      if (!res.ok) {
        const err = await res.text();
        throw new Error(`Messenger API error: ${err.slice(0, 200)}`);
      }

    } else {
      throw new Error(`Plataforma no soportada: ${plataforma}`);
    }

    // Guardar en DB como respuesta manual
    await supabase.from("mensajes_publico").insert({
      plataforma,
      from_id,
      from_name: from_id,
      mensaje: "",
      respuesta: mensaje.trim(),
      estado: "respondido",
      es_respuesta_manual: true,
      enviado_por: enviado_por || null,
    });

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...cors, "Content-Type": "application/json" },
    });

  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...cors, "Content-Type": "application/json" },
    });
  }
});
