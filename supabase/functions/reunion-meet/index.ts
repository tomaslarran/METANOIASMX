// Crea / cancela reuniones de Google Meet desde el panel (Reuniones → 📅 Agendar reunión).
// Organizador: la cuenta de Google Workspace info@metanoiasme.com (secrets GOOGLE_CLIENT_ID,
// GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN, autorizada con los permisos calendar.events y
// meetings.space.created). La sala se crea con acceso ABIERTO (Meet REST API) para que los invitados
// con mails que no son de Google (@metanoiasmx.com) entren sin que nadie los tenga que admitir;
// después se crea el evento en Google Calendar con ese link y Google manda las invitaciones.
// Body: { accion: "crear", titulo, inicio (ISO con zona), duracion_min, invitados: [email], descripcion?, sociedad?, participantes? }
//       { accion: "cancelar", reunion_id }   |   { accion: "estado" }
import { serve as _serveStd } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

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
const J = { ...cors, "Content-Type": "application/json" };
const TZ = "America/Argentina/Salta";
const EMAIL_RE = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[^\s@<>(),;:"]+$/;

class GoogleError extends Error {
  status: number;
  constructor(msg: string, status: number) { super(msg); this.status = status; }
}

async function googleToken(): Promise<string> {
  const id = Deno.env.get("GOOGLE_CLIENT_ID"), secret = Deno.env.get("GOOGLE_CLIENT_SECRET"), refresh = Deno.env.get("GOOGLE_REFRESH_TOKEN");
  if (!id || !secret || !refresh) throw new Error("Falta configurar Google (secrets GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET y GOOGLE_REFRESH_TOKEN en Supabase).");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: id, client_secret: secret, refresh_token: refresh, grant_type: "refresh_token" }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) throw new Error("Google no aceptó la autorización (" + (d.error_description || d.error || r.status) + "). Hay que volver a generar el refresh token.");
  return d.access_token;
}

// deno-lint-ignore no-explicit-any
async function gfetch(token: string, url: string, init: RequestInit = {}): Promise<any> {
  const r = await fetch(url, { ...init, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } });
  if (r.status === 204) return {};
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new GoogleError(d?.error?.message || `Error ${r.status} de Google`, r.status);
  return d;
}

// Deja la sala de Meet con acceso abierto (nadie tiene que admitir a los invitados).
// Devuelve el tipo de acceso final o el motivo por el que Google no lo permitió.
async function abrirSala(token: string, meetUrl: string): Promise<{ acceso: string; antes?: string; error?: string }> {
  const code = (meetUrl.match(/meet\.google\.com\/([a-z0-9-]+)/i) || [])[1];
  if (!code) return { acceso: "desconocido", error: "No se encontró el código de la sala en el link" };
  try {
    const sp = await gfetch(token, `https://meet.googleapis.com/v2/spaces/${code}`);
    const antes = sp?.config?.accessType || "sin dato";
    if (antes === "OPEN") return { acceso: "OPEN", antes };
    const upd = await gfetch(token, `https://meet.googleapis.com/v2/${sp.name}?updateMask=config.accessType,config.entryPointAccess`, { method: "PATCH", body: JSON.stringify({ config: { accessType: "OPEN", entryPointAccess: "ALL" } }) });
    return { acceso: upd?.config?.accessType || "sin dato", antes };
  } catch (e) {
    return { acceso: "desconocido", error: (e as Error).message };
  }
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: J });
  const supabaseAuth = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: authHeader } } });
  const { data: { user } } = await supabaseAuth.auth.getUser();
  if (!user) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: J });

  const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: usr } = await supabase.from("usuarios").select("nombre,rol,estado").ilike("email", user.email ?? "").maybeSingle();
  // deno-lint-ignore no-explicit-any
  const body: any = await req.json().catch(() => ({}));
  const accion = body.accion || "crear";
  const activo = !!usr && (!usr.estado || usr.estado === "activo");
  // Los instructores asignados a residencias del convenio agendan y gestionan reuniones de SUS cursos del programa
  const esAdmin = activo && usr!.rol === "admin";
  const esInstr = activo && usr!.rol === "instructor";
  if (!esAdmin && !esInstr) return new Response(JSON.stringify({ error: "Solo administradores e instructores del programa pueden usar las reuniones de Meet" }), { status: 403, headers: J });
  let misCursos = new Set<string>();
  if (esInstr) {
    const { data: fichas } = await supabase.from("instructores").select("id").ilike("email", (user.email ?? "").trim());
    const ids = (fichas || []).map((x) => x.id);
    if (ids.length) {
      const { data: ci } = await supabase.from("curso_instructores").select("curso_id,cursos!inner(linea_negocio)").in("instructor_id", ids).eq("cursos.linea_negocio", "MSP / Convenio");
      misCursos = new Set((ci || []).map((x) => x.curso_id));
    }
    if (!misCursos.size) return new Response(JSON.stringify({ error: "No estás asignado a ninguna residencia del programa" }), { status: 403, headers: J });
  }
  // deno-lint-ignore no-explicit-any
  const puedeReunion = (r: any) => esAdmin || (!!r && r.ambito === "msp" && !!r.curso_id && misCursos.has(r.curso_id));

  try {
    if (accion === "asistencia_meet") {
      // Quién entró de verdad a la reunión: lo informa Meet cuando termina (registros de conferencia)
      const q = supabase.from("reuniones").select("id,meet_url,inicio,duracion_min,ambito,clase_id,curso_id");
      const { data: r } = body.reunion_id ? await q.eq("id", body.reunion_id).maybeSingle() : await q.eq("clase_id", body.clase_id || "").order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (!r) throw new Error("No hay reunión de Meet vinculada");
      if (!puedeReunion(r)) throw new Error("Solo reuniones de tus residencias del programa");
      const code = (String(r.meet_url || "").match(/meet\.google\.com\/([a-z0-9-]+)/i) || [])[1];
      if (!code) throw new Error("La reunión no tiene link de Meet");
      const token = await googleToken();
      let recs;
      try {
        recs = await gfetch(token, `https://meet.googleapis.com/v2/conferenceRecords?filter=${encodeURIComponent(`space.meeting_code = "${code}"`)}`);
      } catch (e) {
        const st = e instanceof GoogleError ? e.status : 0;
        if (st === 403) throw new Error("Google no deja leer la asistencia con el permiso actual: hay que regenerar el token sumando https://www.googleapis.com/auth/meetings.space.readonly (" + (e as Error).message + ")");
        throw e;
      }
      // deno-lint-ignore no-explicit-any
      const registros: any[] = recs.conferenceRecords || [];
      // deno-lint-ignore no-explicit-any
      const porPersona = new Map<string, any>();
      for (const cr of registros) {
        let pageToken = "";
        do {
          const pp = await gfetch(token, `https://meet.googleapis.com/v2/${cr.name}/participants?pageSize=250${pageToken ? "&pageToken=" + encodeURIComponent(pageToken) : ""}`);
          for (const p of pp.participants || []) {
            const su = p.signedinUser, an = p.anonymousUser, ph = p.phoneUser;
            const nombre = su?.displayName || an?.displayName || ph?.displayName || "Sin nombre";
            const tipo = su ? "google" : an ? "anonimo" : ph ? "telefono" : "otro";
            const clave = su?.user || `${tipo}:${nombre.toLowerCase()}`;
            // Tiempo realmente conectado: suma de las sesiones (si alguien se cae y vuelve, no cuenta el hueco)
            let seg = 0, ses = 0, ini = p.earliestStartTime, fin = p.latestEndTime;
            const tramos: { ini: string; fin: string | null }[] = [];
            try {
              const ss = await gfetch(token, `https://meet.googleapis.com/v2/${p.name}/participantSessions?pageSize=100`);
              for (const s of ss.participantSessions || []) {
                const a = new Date(s.startTime).getTime(), b = s.endTime ? new Date(s.endTime).getTime() : Date.now();
                if (!isNaN(a) && !isNaN(b) && b > a) { seg += (b - a) / 1000; ses++; tramos.push({ ini: s.startTime, fin: s.endTime || null }); }
              }
            } catch (_e) {
              const a = new Date(ini).getTime(), b = fin ? new Date(fin).getTime() : Date.now();
              if (!isNaN(a) && !isNaN(b) && b > a) seg = (b - a) / 1000;
            }
            const prev = porPersona.get(clave);
            if (prev) {
              prev.minutos += seg / 60;
              prev.sesiones = (prev.sesiones || 0) + (ses || 1);
              prev.tramos = [...(prev.tramos || []), ...tramos];
              if (ini && (!prev.inicio || ini < prev.inicio)) prev.inicio = ini;
              if (fin && (!prev.fin || fin > prev.fin)) prev.fin = fin;
              if (!fin) prev.conectado = true;
            } else {
              porPersona.set(clave, { nombre, tipo, usuario: su?.user || null, inicio: ini || null, fin: fin || null, minutos: seg / 60, conectado: !fin, sesiones: ses || 1, tramos });
            }
          }
          pageToken = pp.nextPageToken || "";
        } while (pageToken);
      }
      const asistencia = [...porPersona.values()].map((x) => ({ ...x, minutos: Math.round(x.minutos) })).sort((a, b) => String(a.nombre).localeCompare(String(b.nombre)));
      const terminada = registros.length > 0 && registros.every((cr) => !!cr.endTime);
      await supabase.from("reuniones").update({ asistencia_meet: asistencia, asistencia_meet_en: new Date().toISOString() }).eq("id", r.id);
      return new Response(JSON.stringify({ ok: true, reunion_id: r.id, registros: registros.length, terminada, asistencia }), { headers: J });
    }

    if (accion === "estado" && !esAdmin) throw new Error("Solo administradores");
    if (accion === "estado") {
      const token = await googleToken();
      const cal = await gfetch(token, "https://www.googleapis.com/calendar/v3/calendars/primary");
      return new Response(JSON.stringify({ ok: true, organizador: cal.id }), { headers: J });
    }

    if (accion === "respuestas") {
      // Respuestas de los invitados a la invitación (aceptó / rechazó / tal vez / sin respuesta)
      const ids = ((body.reunion_ids || []) as unknown[]).map(String).filter(Boolean).slice(0, 30);
      if (!ids.length) return new Response(JSON.stringify({ ok: true, respuestas: {} }), { headers: J });
      const { data: rs } = await supabase.from("reuniones").select("id,google_event_id,ambito,curso_id").in("id", ids);
      const token = await googleToken();
      const respuestas: Record<string, unknown> = {};
      await Promise.all((rs || []).filter((r) => r.google_event_id && puedeReunion(r)).map(async (r) => {
        try {
          const ev = await gfetch(token, `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(r.google_event_id)}`);
          // deno-lint-ignore no-explicit-any
          respuestas[r.id] = ((ev.attendees || []) as any[])
            .filter((a) => !a.organizer && !a.self && !a.resource)
            .map((a) => ({ email: a.email, nombre: a.displayName || "", estado: a.responseStatus || "needsAction", comentario: a.comment || "" }));
        } catch (e) {
          respuestas[r.id] = { error: (e as Error).message };
        }
      }));
      return new Response(JSON.stringify({ ok: true, respuestas }), { headers: J });
    }

    if (accion === "abrir_acceso") {
      const { data: r } = await supabase.from("reuniones").select("id,meet_url,ambito,curso_id").eq("id", body.reunion_id).maybeSingle();
      if (!puedeReunion(r)) throw new Error("Solo reuniones de tus residencias del programa");
      if (!r?.meet_url) throw new Error("La reunión no tiene link de Meet");
      const token = await googleToken();
      return new Response(JSON.stringify({ ok: true, ...(await abrirSala(token, r.meet_url)) }), { headers: J });
    }

    if (accion === "cancelar") {
      const { data: r } = await supabase.from("reuniones").select("id,google_event_id,ambito,curso_id").eq("id", body.reunion_id).maybeSingle();
      if (!r) throw new Error("Reunión no encontrada");
      if (!puedeReunion(r)) throw new Error("Solo reuniones de tus residencias del programa");
      if (r.google_event_id) {
        const token = await googleToken();
        try {
          await gfetch(token, `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(r.google_event_id)}?sendUpdates=all`, { method: "DELETE" });
        } catch (e) {
          if (!(e instanceof GoogleError) || (e.status !== 404 && e.status !== 410)) throw e;
        }
      }
      await supabase.from("reuniones").update({ estado: "cancelada" }).eq("id", r.id);
      return new Response(JSON.stringify({ ok: true }), { headers: J });
    }

    if (accion !== "crear") throw new Error("Acción desconocida");
    if (esInstr && (body.ambito !== "msp" || !misCursos.has(String(body.curso_id || "")))) throw new Error("Elegí una de tus residencias del programa");
    if (body.ambito === "msp") {
      const { error: eCol } = await supabase.from("reuniones").select("ambito,clase_id,curso_id").limit(1);
      if (eCol) throw new Error("Falta correr sql_reuniones_msp.sql en Supabase para vincular reuniones al programa");
    }

    const titulo = String(body.titulo || "").trim();
    if (!titulo) throw new Error("Falta el título");
    const inicio = new Date(body.inicio);
    if (isNaN(inicio.getTime())) throw new Error("Fecha y hora inválidas");
    const dur = Math.round(Number(body.duracion_min) || 60);
    if (dur < 5 || dur > 600) throw new Error("La duración tiene que estar entre 5 y 600 minutos");
    const fin = new Date(inicio.getTime() + dur * 60000);
    const invitados = [...new Set(((body.invitados || []) as unknown[]).map((e) => String(e).trim().toLowerCase()).filter(Boolean))];
    const malos = invitados.filter((e) => !EMAIL_RE.test(e));
    if (malos.length) throw new Error("Mails inválidos: " + malos.join(", "));
    if (invitados.length > 100) throw new Error("Máximo 100 invitados");

    const token = await googleToken();

    // 1) Sala de Meet con acceso abierto (entra cualquiera con el link, sin que lo admitan)
    let meetUrl = "", meetCode = "", accesoAbierto = true, accesoError = "";
    try {
      const sp = await gfetch(token, "https://meet.googleapis.com/v2/spaces", { method: "POST", body: JSON.stringify({ config: { accessType: "OPEN", entryPointAccess: "ALL" } }) });
      meetUrl = sp.meetingUri || ""; meetCode = sp.meetingCode || "";
    } catch (e) { accesoAbierto = false; accesoError = (e as Error).message; }

    // 2) Evento en el calendario de la cuenta organizadora; Google manda las invitaciones
    const notas = String(body.descripcion || "").trim();
    const descripcion = [notas, meetUrl ? `Unirse con Google Meet: ${meetUrl}` : "", `Agendada desde el panel por ${usr.nombre || user.email}.`].filter(Boolean).join("\n\n");
    // deno-lint-ignore no-explicit-any
    const ev: any = {
      summary: titulo,
      description: descripcion,
      start: { dateTime: inicio.toISOString(), timeZone: TZ },
      end: { dateTime: fin.toISOString(), timeZone: TZ },
      attendees: invitados.map((email) => ({ email })),
      guestsCanSeeOtherGuests: true,
      reminders: { useDefault: true },
    };
    if (meetUrl) {
      ev.location = meetUrl;
      ev.conferenceData = { conferenceId: meetCode, conferenceSolution: { key: { type: "hangoutsMeet" } }, entryPoints: [{ entryPointType: "video", uri: meetUrl, label: meetUrl.replace("https://", "") }] };
    } else {
      // Sin la API de Meet: Calendar crea la sala (acceso según la configuración por defecto de Meet)
      ev.conferenceData = { createRequest: { requestId: crypto.randomUUID(), conferenceSolutionKey: { type: "hangoutsMeet" } } };
    }
    const base = "https://www.googleapis.com/calendar/v3/calendars/primary/events?sendUpdates=all&conferenceDataVersion=1";
    // deno-lint-ignore no-explicit-any
    let creado: any;
    try {
      creado = await gfetch(token, base, { method: "POST", body: JSON.stringify(ev) });
    } catch (e) {
      if (!meetUrl) throw e;
      delete ev.conferenceData; // si Calendar no acepta la sala ya creada, el link va en lugar y descripción
      creado = await gfetch(token, base, { method: "POST", body: JSON.stringify(ev) });
    }
    if (!meetUrl) {
      // deno-lint-ignore no-explicit-any
      meetUrl = creado.hangoutLink || ((creado.conferenceData?.entryPoints || []) as any[]).find((p) => p.entryPointType === "video")?.uri || "";
    }

    // Si Calendar armó su propia sala (o la cambió), se intenta abrirla también
    // deno-lint-ignore no-explicit-any
    const linkEvento = creado.hangoutLink || ((creado.conferenceData?.entryPoints || []) as any[]).find((p) => p.entryPointType === "video")?.uri || "";
    if (linkEvento && linkEvento !== meetUrl) meetUrl = linkEvento;
    const sala = meetUrl ? await abrirSala(token, meetUrl) : { acceso: "desconocido", error: "Sin link" };
    accesoAbierto = sala.acceso === "OPEN";
    if (!accesoAbierto && !accesoError) accesoError = sala.error || `La sala quedó con acceso ${sala.acceso}`;

    // 3) La reunión queda en el módulo Reuniones
    const fechaLocal = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(inicio);
    const { data: fila, error } = await supabase.from("reuniones").insert({
      titulo,
      fecha: fechaLocal,
      inicio: inicio.toISOString(),
      duracion_min: dur,
      participantes: Array.isArray(body.participantes) && body.participantes.length ? body.participantes : invitados,
      invitados,
      sociedad: body.sociedad || null,
      // Solo se mandan si es del programa: así las demás reuniones andan aunque falte el SQL
      ...(body.ambito === "msp" ? { ambito: "msp", curso_id: body.curso_id || null, clase_id: body.clase_id || null } : {}),
      notas: notas || null,
      estado: "agendada",
      meet_url: meetUrl || null,
      google_event_id: creado.id,
      creado_por: usr.nombre || user.email,
    }).select().single();
    if (error) throw new Error("La reunión se creó en Google pero no se pudo guardar en el panel: " + error.message);

    return new Response(JSON.stringify({ ok: true, reunion: fila, meet_url: meetUrl, acceso_abierto: accesoAbierto, acceso_error: accesoError, evento_url: creado.htmlLink }), { headers: J });
  } catch (e) {
    return new Response(JSON.stringify({ error: (e as Error).message }), { status: 400, headers: J });
  }
});
