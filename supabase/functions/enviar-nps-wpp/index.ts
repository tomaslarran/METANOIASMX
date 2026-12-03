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

function formatWAPhone(tel: string): string | null {
  if (!tel) return null;
  let d = tel.replace(/\D/g, "");
  if (d.startsWith("0")) d = d.slice(1);
  if (d.length === 10) return "549" + d;
  if (d.length === 11 && d.startsWith("9")) return "54" + d;
  if (d.length === 12 && d.startsWith("54")) return "549" + d.slice(2);
  if (d.length === 13 && d.startsWith("549")) return d;
  return d.length >= 10 ? d : null;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  // JWT auth
  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: cors });
  const supabaseAuth = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } }
  );
  const { data: { user } } = await supabaseAuth.auth.getUser();
  // Supervisores del Ministerio (rol «ministerio»): sin acceso a las funciones del panel, solo al Programa MSP
  if (user) { const { data: _u } = await supabaseAuth.from("usuarios").select("rol").ilike("email", user.email ?? "").maybeSingle(); if (_u?.rol === "ministerio") return new Response(JSON.stringify({ error: "Sin permiso" }), { status: 403, headers: { "Access-Control-Allow-Origin": "https://tomaslarran.github.io", "Content-Type": "application/json" } }); }
  if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: cors });

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  const { curso_id } = await req.json();
  if (!curso_id) return new Response(JSON.stringify({ error: "curso_id requerido" }), { status: 400, headers: cors });

  const { data: curso } = await supabase.from("cursos").select("nombre").eq("id", curso_id).single();
  const { data: insc } = await supabase
    .from("inscripciones")
    .select("alumno_id, alumnos(id, nombre, apellido, telefono)")
    .eq("curso_id", curso_id)
    .neq("estado", "Baja");

  const WA_TOKEN = Deno.env.get("META_WA_TOKEN")!;
  const PHONE_ID = Deno.env.get("WA_PHONE_NUMBER_ID")!;
  const WA_API = `https://graph.facebook.com/v21.0/${PHONE_ID}/messages`;

  const results = { sent: 0, failed: 0, sin_telefono: 0, errors: [] as string[] };

  for (const i of (insc || [])) {
    const alumno = (i as any).alumnos;
    if (!alumno?.telefono) { results.sin_telefono++; continue; }

    const waPhone = formatWAPhone(alumno.telefono);
    if (!waPhone) { results.sin_telefono++; continue; }

    // WhatsApp rechaza parametros de plantilla con tabs/saltos de linea o 4+ espacios seguidos
    // (error 132018) - saneamos por si el dato en la base viene sucio (ej. un tab pegado del Excel).
    const sanear = (s: string) => s.replace(/[\t\n\r]+/g, " ").replace(/ {2,}/g, " ").trim();
    const nombre = sanear(([alumno.nombre, alumno.apellido].filter(Boolean).join(" ") || "Alumno").slice(0, 60));
    const cursoNombre = sanear((curso?.nombre || "el curso").slice(0, 100));

    try {
      const res = await fetch(WA_API, {
        method: "POST",
        headers: { "Authorization": `Bearer ${WA_TOKEN}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to: waPhone,
          type: "template",
          template: {
            // Personalizada con nombre del alumno + nombre del curso/evento — pendiente de
            // aprobación de Meta (WhatsApp Manager). NO deployar esta función hasta que
            // "nps_experiencia_metanoia" figure como Activa/Aprobada, o los envios van a fallar.
            name: "nps_experiencia_metanoia",
            language: { code: "es" },
            components: [
              {
                type: "body",
                parameters: [
                  { type: "text", parameter_name: "nombre", text: nombre },
                  { type: "text", parameter_name: "curso", text: cursoNombre },
                ],
              },
            ],
          },
        }),
      });

      const data = await res.json();

      if (res.ok && data.messages?.[0]?.id) {
        await supabase.from("nps_envios").insert({
          curso_id,
          alumno_id: alumno.id,
          telefono: waPhone,
          alumno_nombre: nombre,
          wa_message_id: data.messages[0].id,
          estado: "enviado",
        });
        results.sent++;
      } else {
        results.failed++;
        const detalle = data.error?.error_data?.details;
        console.error("Meta NPS send error, respuesta completa:", JSON.stringify(data.error || data));
        results.errors.push(`${nombre}: ${data.error?.message || `HTTP ${res.status}`}${detalle ? ` — ${detalle}` : ""}`);
      }
    } catch (e) {
      results.failed++;
      results.errors.push(`${nombre}: ${(e as Error).message}`);
    }
  }

  return new Response(JSON.stringify(results), {
    headers: { ...cors, "Content-Type": "application/json" },
  });
});
