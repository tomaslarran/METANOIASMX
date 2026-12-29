// Confirmación de datos de instructores por enlace personal (sin usuario ni contraseña).
// DEPLOY: con «Verify JWT» DESACTIVADO (la función valida ella misma).
//   Público (con el token del enlace): ver · guardar
//   Solo administradores (con sesión):  prueba · enviar · recordar · enlace · resolver
// Secrets: SMTP_HOST / SMTP_USER / SMTP_PASS, PANEL_URL y, opcional, DATOS_RESPONDER_A.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.9";

const ORIGENES = (Deno.env.get("ORIGENES_PERMITIDOS") ?? "https://tomaslarran.github.io,https://panel.metanoiasme.com")
  .split(",").map((s) => s.trim()).filter(Boolean);
const PANEL = (Deno.env.get("PANEL_URL") ?? "https://panel.metanoiasme.com/").replace(/\/?$/, "/");
const DIAS = 15;
const CAMPOS = ["nombre", "apellido", "dni", "cuit", "email", "telefono", "matricula", "especialidad", "institucion"] as const;
type Datos = Record<string, string>;

const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const digitos = (s: unknown) => String(s ?? "").replace(/\D/g, "");
const huella = async (t: string) =>
  Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))).map((b) => b.toString(16).padStart(2, "0")).join("");
const nuevoToken = () => Array.from(crypto.getRandomValues(new Uint8Array(24))).map((b) => b.toString(16).padStart(2, "0")).join("");

function cuitValido(c: string) {
  if (!/^\d{11}$/.test(c)) return false;
  const s = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2].reduce((t, p, i) => t + p * Number(c[i]), 0);
  const v = 11 - (s % 11);
  return Number(c[10]) === (v === 11 ? 0 : v === 10 ? 9 : v);
}

function mailHtml(i: { nombre?: string; apellido?: string; genero?: string }, link: string, recordatorio = false) {
  const g = String(i.genero ?? "").trim().toLowerCase()[0];
  const saludo = g === "f" ? "Estimada Dra." : g === "m" ? "Estimado Dr." : "Estimado/a";
  const rol = g === "f" ? "instructora" : g === "m" ? "instructor" : "instructor/a";
  const p = (t: string) => `<p style="margin:0 0 12px">${t}</p>`;
  const boton = `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:20px 0"><tr><td bgcolor="#2E2868" style="border-radius:8px;padding:11px 22px"><a href="${esc(link)}" style="color:#ffffff;text-decoration:none"><span style="color:#ffffff;font-weight:bold">Revisar mis datos</span></a></td></tr></table>
    <p style="margin:0 0 12px;font-size:12px;color:#777">Si el botón no funciona, copie este enlace en su navegador:<br><a href="${esc(link)}">${esc(link)}</a></p>`;
  if (recordatorio) {
    return `<div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;color:#222;font-size:14px;line-height:1.6">
    ${p(`${saludo} ${esc(`${i.nombre ?? ""} ${i.apellido ?? ""}`.trim())}:`)}
    ${p("Hace unos días le pedimos que revisara sus datos en el marco del programa de simulación para residencias (Resolución N° 2173 del Ministerio de Salud Pública de Salta). Todavía no recibimos su respuesta.")}
    ${p("Le lleva dos minutos y no necesita usuario ni contraseña.")}
    ${boton}
    ${p(`El enlace es personal y vence en ${DIAS} días. Ante cualquier duda, responda este mail.`)}
    ${p("Muchas gracias.<br>Equipo Metanoia SMX")}
  </div>`;
  }
  return `<div style="font-family:Arial,sans-serif;max-width:580px;margin:0 auto;color:#222;font-size:14px;line-height:1.6">
    ${p(`${saludo} ${esc(`${i.nombre ?? ""} ${i.apellido ?? ""}`.trim())}:`)}
    ${p("Somos <strong>Metanoia SMX</strong>, unidad académica de simulación médica de SUDES S.A.S., en Salta, declarada de interés provincial por el Decreto N° 447/2025.")}
    ${p("Somos el <strong>centro contratado por el Ministerio de Salud Pública de la Provincia de Salta</strong> para la capacitación y el entrenamiento con simulación de médicos residentes y profesionales especialistas, según la <strong>Resolución N° 2173 del 1 de diciembre de 2026</strong>.")}
    ${p(`En el marco de ese contrato, usted figura como ${rol} de una de las residencias. Vamos a trabajar juntos en las prácticas de sus residentes: planificación, registro de asistencia, certificación de horas y evaluación. Nuestra idea es acompañar la formación que usted ya realiza, por lo que esto no debería representarle una sobrecarga horaria ni laboral.`)}
    ${p("Además, diseñamos una herramienta que facilitará el desarrollo del proyecto. En los próximos días nos estaremos contactando para mostrársela.")}
    ${p("Contamos además con algunos de los programas de residencia que el Ministerio nos brindó. Más adelante le vamos a pedir que confirme su programa, su residencia y sus residentes; para eso le enviaremos el listado de residentes que tenemos registrado en nuestra base de datos.")}
    ${p("Para comenzar, necesitamos que sus datos estén correctos. Le pedimos que los revise en el siguiente enlace. Le lleva dos minutos y no necesita usuario ni contraseña.")}
    ${boton}
    <p style="margin:0 0 12px;font-size:12px;color:#777">El enlace es personal y vence en ${DIAS} días, así que le pedimos no reenviarlo. Sus datos se usan únicamente para el programa, los certificados y la plataforma de cursos. Ante cualquier duda, responda este mail.</p>
    ${p("Muchas gracias.<br>Equipo Metanoia SMX")}
  </div>`;
}

const EJEMPLO = { nombre: "Ana", apellido: "Ejemplo", dni: "", cuit: "", email: "ana@ejemplo.com", telefono: "387 000 0000", matricula: "", especialidad: "Pediatría", institucion: "Hospital Público Materno Infantil" };

Deno.serve(async (req) => {
  const o = req.headers.get("Origin") ?? "";
  const h = {
    "Access-Control-Allow-Origin": ORIGENES.includes(o) ? o : ORIGENES[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Vary": "Origin",
    "Content-Type": "application/json",
  };
  const responder = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: h });
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });

  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const sb = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const body = await req.json();
    const accion = String(body.accion ?? "");

    // ── Con el enlace personal ──
    if (accion === "ver" || accion === "guardar") {
      const token = String(body.token ?? "");
      if (!/^[0-9a-f]{48}$/.test(token)) return responder({ error: "El enlace no es válido" }, 404);
      const { data: c } = await sb.from("confirmaciones_instructor").select("*").eq("token_hash", await huella(token)).maybeSingle();
      if (!c) return responder({ error: "El enlace no es válido" }, 404);
      if (new Date(c.vence_en) < new Date()) return responder({ error: "El enlace venció. Responda el mail para pedir uno nuevo." }, 410);

      let actual: Record<string, unknown> = EJEMPLO;
      if (!c.prueba) {
        const { data } = await sb.from("instructores").select(CAMPOS.join(",")).eq("id", c.instructor_id).maybeSingle();
        if (!data) return responder({ error: "El enlace no es válido" }, 404);
        actual = data as unknown as Record<string, unknown>;
      }
      const datos: Datos = Object.fromEntries(CAMPOS.map((k) => [k, String(actual[k] ?? "")]));

      if (accion === "ver") {
        if (!c.abierto_en) await sb.from("confirmaciones_instructor").update({ abierto_en: new Date().toISOString() }).eq("id", c.id);
        // Lo que ya pidió cambiar y sigue en revisión se le muestra como lo escribió
        for (const [k, v] of Object.entries((c.pendientes ?? {}) as Record<string, { despues: string }>)) datos[k] = v.despues;
        return responder({ datos, prueba: c.prueba, respondido: !!c.respondido_en });
      }

      const nuevo: Datos = Object.fromEntries(CAMPOS.map((k) => [k, String(body.datos?.[k] ?? "").trim().slice(0, 200)]));
      nuevo.email = nuevo.email.toLowerCase();
      nuevo.dni = digitos(nuevo.dni);
      nuevo.cuit = digitos(nuevo.cuit);
      if (nuevo.email && !EMAIL.test(nuevo.email)) return responder({ error: "Revise el email" }, 400);
      if (nuevo.dni && !/^\d{7,8}$/.test(nuevo.dni)) return responder({ error: "El DNI tiene que tener 7 u 8 números" }, 400);
      if (nuevo.cuit && !cuitValido(nuevo.cuit)) return responder({ error: "El CUIT no es válido: revise los 11 números" }, 400);
      if (nuevo.cuit && nuevo.dni && /^2/.test(nuevo.cuit) && nuevo.cuit.slice(2, 10) !== nuevo.dni.padStart(8, "0")) return responder({ error: "El CUIT no coincide con el DNI" }, 400);

      const aplicar: Datos = {};
      const cambios: Record<string, { antes: string; despues: string }> = {};
      const pendientes: Record<string, { antes: string; despues: string }> = {};
      for (const k of CAMPOS) {
        const antes = datos[k].trim(), despues = nuevo[k];
        if (!despues) continue;   // un campo vacío nunca borra lo cargado
        const igual = k === "dni" || k === "cuit" ? digitos(antes) === despues : k === "email" ? antes.toLowerCase() === despues : antes === despues;
        if (igual) continue;
        // Cambiar identidad ya cargada (nombre, email, DNI, CUIT) lo aprueba un administrador
        let revisar = !!antes && ["nombre", "apellido", "email", "dni", "cuit"].includes(k);
        if (!revisar && !c.prueba && (k === "dni" || k === "cuit" || k === "email")) {
          const { data: otros } = await sb.from("instructores").select("id").eq(k, despues).neq("id", c.instructor_id).limit(1);
          revisar = !!otros?.length;   // ya lo tiene otra persona
        }
        if (revisar) pendientes[k] = { antes, despues };
        else { aplicar[k] = despues; cambios[k] = { antes, despues }; }
      }
      if (!c.prueba && Object.keys(aplicar).length) {
        const { error } = await sb.from("instructores").update({ ...aplicar, updated_at: new Date().toISOString() }).eq("id", c.instructor_id);
        if (error) return responder({ error: "No se pudo guardar. Intente de nuevo." }, 500);
      }
      await sb.from("confirmaciones_instructor").update({
        respondido_en: new Date().toISOString(),
        cambios: { ...(c.cambios ?? {}), ...cambios },
        pendientes: Object.keys(pendientes).length ? pendientes : null,
        revisado_en: null, revisado_por: null,
      }).eq("id", c.id);
      return responder({ ok: true, en_revision: Object.keys(pendientes), prueba: c.prueba });
    }

    // ── Solo administradores ──
    const auth = req.headers.get("Authorization") ?? "";
    const sbUsuario = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await sbUsuario.auth.getUser();
    if (!user) return responder({ error: "Unauthorized" }, 401);
    const { data: yo } = await sb.from("usuarios").select("rol,nombre,estado").ilike("email", user.email ?? "").maybeSingle();
    if (yo?.rol !== "admin" || yo.estado === "suspendido") return responder({ error: "Solo administradores" }, 403);

    if (accion === "resolver") {
      const { data: c } = await sb.from("confirmaciones_instructor").select("*").eq("id", body.id).maybeSingle();
      if (!c?.pendientes) return responder({ error: "No hay cambios pendientes" }, 404);
      const pend = c.pendientes as Record<string, { antes: string; despues: string }>;
      if (body.aprobar && !c.prueba) {
        const upd = Object.fromEntries(Object.entries(pend).map(([k, v]) => [k, v.despues]));
        const { error } = await sb.from("instructores").update({ ...upd, updated_at: new Date().toISOString() }).eq("id", c.instructor_id);
        if (error) return responder({ error: error.message }, 500);
      }
      await sb.from("confirmaciones_instructor").update({
        cambios: body.aprobar ? { ...(c.cambios ?? {}), ...pend } : c.cambios,
        pendientes: null, revisado_por: yo.nombre, revisado_en: new Date().toISOString(),
      }).eq("id", c.id);
      return responder({ ok: true });
    }

    if (!["prueba", "enviar", "enlace", "recordar"].includes(accion)) return responder({ error: "Acción desconocida" }, 400);
    const prueba = accion === "prueba";
    const recordatorio = accion === "recordar" || (prueba && !!body.recordatorio);
    let inst: { id: string | null; nombre?: string; apellido?: string; genero?: string; email?: string } =
      { id: null, nombre: "Ana", apellido: "Ejemplo", genero: "f", email: user.email };
    if (!prueba) {
      const { data } = await sb.from("instructores").select("id,nombre,apellido,genero,email").eq("id", body.instructor_id).maybeSingle();
      if (!data) return responder({ error: "No encontré al instructor" }, 404);
      inst = data;
    }
    const para = String(inst.email ?? "").trim();
    if (accion !== "enlace" && !EMAIL.test(para)) return responder({ error: "No tiene un email válido" }, 400);

    if (accion === "recordar") {
      const { data: previas } = await sb.from("confirmaciones_instructor").select("enviado_en,respondido_en").eq("instructor_id", inst.id);
      if (!previas?.some((f) => f.enviado_en)) return responder({ error: "Todavía no se le envió el primer mail" }, 400);
      if (previas.some((f) => f.respondido_en)) return responder({ error: "Ya respondió" }, 400);
    }

    const token = nuevoToken();
    const link = `${PANEL}confirmar-datos.html#t=${token}`;
    // Un enlace nuevo anula los anteriores de la misma persona
    if (inst.id && !recordatorio) await sb.from("confirmaciones_instructor").update({ vence_en: new Date().toISOString() }).eq("instructor_id", inst.id).gt("vence_en", new Date().toISOString());
    const { data: fila, error: errorFila } = await sb.from("confirmaciones_instructor").insert({
      instructor_id: inst.id, token_hash: await huella(token), email: para || null, prueba, creado_por: yo.nombre,
      vence_en: new Date(Date.now() + DIAS * 86400000).toISOString(),
    }).select("id").single();
    if (errorFila) return responder({ error: errorFila.message }, 500);
    if (accion === "enlace") return responder({ ok: true, link });

    const transporter = nodemailer.createTransport({
      host: Deno.env.get("SMTP_HOST"), port: 465, secure: true,
      auth: { user: Deno.env.get("SMTP_USER"), pass: Deno.env.get("SMTP_PASS") },
    });
    await transporter.sendMail({
      from: `"Metanoia SMX" <${Deno.env.get("SMTP_USER")}>`,
      replyTo: Deno.env.get("DATOS_RESPONDER_A") || "tlarran@metanoiasmx.com",
      to: para,
      subject: `${prueba ? "[PRUEBA] " : ""}${recordatorio ? "Recordatorio: " : ""}Resolución N° 2173 · Programa de simulación para residencias · Confirme sus datos`,
      html: mailHtml(inst, link, recordatorio),
    });
    await sb.from("confirmaciones_instructor").update({ enviado_en: new Date().toISOString() }).eq("id", fila.id);
    return responder({ ok: true, enviado_a: para });
  } catch (e) {
    return responder({ error: (e as Error).message }, 500);
  }
});
