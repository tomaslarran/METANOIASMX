import { serve as _serveStd } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import nodemailer from "npm:nodemailer@6.9.9";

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

const ELEARNING_URL = Deno.env.get("ELEARNING_URL") || "https://plataforma.metanoiasmx.com";
const ELEARNING_TOKEN = Deno.env.get("ELEARNING_API_TOKEN") || "";

async function apiFetch(path: string, opts: RequestInit = {}) {
  const res = await fetch(`${ELEARNING_URL}/api${path}`, {
    ...opts,
    headers: {
      "Authorization": `Bearer ${ELEARNING_TOKEN}`,
      "Accept": "application/json",
      "Content-Type": "application/json",
      ...(opts.headers || {}),
    },
  });
  if (!res.ok) throw new Error(`E-learning API error ${res.status}: ${path}`);
  return res.json();
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  // Webhook de e-learning (sin JWT — viene de Laravel, no del panel)
  const url = new URL(req.url);
  const isWebhook = url.searchParams.get("source") === "webhook";
  let emailPanel = "";

  if (isWebhook) {
    // Webhook de Laravel — validar secreto compartido (falla cerrado si no está configurado)
    const secret = Deno.env.get("ELEARNING_WEBHOOK_SECRET") || "";
    const recibido = req.headers.get("X-Webhook-Secret") || "";
    if (!secret || !safeEqual(recibido, secret)) {
      return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403, headers: cors });
    }
  } else {
    // Llamada desde el panel — validar JWT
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
    emailPanel = user.email ?? "";
  }

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
  );

  const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
  const action = body.action || url.searchParams.get("action") || "sync_all";

  // Las acciones webhook_* solo por webhook; las demás solo desde el panel
  if (isWebhook !== action.startsWith("webhook_")) {
    return new Response(JSON.stringify({ error: "Acción no permitida" }), { status: 403, headers: cors });
  }

  try {
    if (action === "webhook_evento" && body.evento?.tipo === "instructor.activado") {
      // El instructor creó su clave en la plataforma: se marca como activo en el panel
      const ev = body.evento;
      const ins = ev.instructor || {};
      if (!ev.id || (!ins.id && !ins.email)) {
        return new Response(JSON.stringify({ error: "Evento incompleto (id, instructor.id o instructor.email)" }), { status: 400, headers: cors });
      }
      const { error: dupErr } = await supabase.from("elearning_eventos").insert({
        evento_id: String(ev.id), tipo: ev.tipo, alumno_cuit: null,
        ocurrido_en: ev.ocurrido_en || new Date().toISOString(), payload: ev,
      });
      if (dupErr && dupErr.code === "23505") return new Response(JSON.stringify({ ok: true, duplicado: true }), { headers: cors });
      const cambios = { elearning_estado: "activo", elearning_error: null, ...(ins.id ? { elearning_id: String(ins.id) } : {}) };
      let tocados = 0;
      if (ins.id) {
        const { data, error } = await supabase.from("instructores").update(cambios).eq("elearning_id", String(ins.id)).select("id");
        if (error) throw new Error(error.message);
        tocados = data?.length || 0;
      }
      if (!tocados && ins.email) {
        const { data, error } = await supabase.from("instructores").update(cambios).ilike("email", String(ins.email).trim()).select("id");
        if (error) throw new Error(error.message);
        tocados = data?.length || 0;
      }
      return new Response(JSON.stringify({ ok: true, actualizados: tocados }), { headers: cors });
    }

    if (action === "push_instructores") {
      // Panel → e-learning: alta o actualización de instructores con rol de editor de cursos.
      // Solo administradores. Los datos se leen de la base (no se confía en lo que manda el navegador).
      const { data: u } = await supabase.from("usuarios").select("rol").ilike("email", emailPanel).maybeSingle();
      if (u?.rol !== "admin") return new Response(JSON.stringify({ error: "Solo administradores" }), { status: 403, headers: cors });
      if (!ELEARNING_TOKEN) return new Response(JSON.stringify({ error: "Falta el secret ELEARNING_API_TOKEN" }), { status: 500, headers: cors });
      const ids: string[] = Array.isArray(body.ids) ? body.ids.slice(0, 60).map(String) : [];
      if (!ids.length) return new Response(JSON.stringify({ error: "No hay instructores para enviar" }), { status: 400, headers: cors });
      const { data: lista, error: le } = await supabase.from("instructores").select("*").in("id", ids);
      if (le) throw new Error(le.message);
      const resultados: any[] = [];
      for (const i of lista || []) {
        if (!i.email) { resultados.push({ id: i.id, ok: false, error: "Sin email" }); continue; }
        const payload = {
          panel_id: i.id,
          dni: i.dni || null,
          cuit: normCuit(i.cuit),
          nombre: i.nombre,
          apellido: i.apellido,
          email: String(i.email).trim().toLowerCase(),
          telefono: i.telefono || null,
          especialidades: (i.especialidad || "").split(",").map((s: string) => s.trim()).filter(Boolean),
          institucion: i.institucion || null,
          matricula: i.matricula || null,
          rol: "instructor",
          activo: i.activo !== false,
          enviar_mail_clave: true,
        };
        try {
          const res = await fetch(`${ELEARNING_URL}/api/instructores`, {
            method: "POST",
            headers: { "Authorization": `Bearer ${ELEARNING_TOKEN}`, "Accept": "application/json", "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          const txt = await res.text();
          if (res.status === 404 || res.status === 405) {
            // La ruta todavía no existe en la plataforma: no tiene sentido seguir con el resto
            resultados.push({ id: i.id, ok: false, error: "La plataforma todavía no tiene la ruta /api/instructores" });
            return new Response(JSON.stringify({ ok: false, sin_ruta: true, resultados }), { headers: cors });
          }
          if (!res.ok) throw new Error(`HTTP ${res.status}: ${txt.slice(0, 200)}`);
          let j: any = {};
          try { j = JSON.parse(txt); } catch { /* respuesta sin JSON */ }
          const eid = j.id ?? j.data?.id ?? j.instructor?.id ?? null;
          await supabase.from("instructores").update({
            elearning_id: eid != null ? String(eid) : i.elearning_id,
            elearning_estado: i.elearning_estado === "activo" ? "activo" : "enviado",
            elearning_enviado_en: new Date().toISOString(),
            elearning_error: null,
          }).eq("id", i.id);
          resultados.push({ id: i.id, ok: true, elearning_id: eid });
        } catch (e) {
          const msg = String((e as Error).message || e).slice(0, 300);
          await supabase.from("instructores").update({ elearning_estado: "error", elearning_error: msg }).eq("id", i.id);
          resultados.push({ id: i.id, ok: false, error: msg });
        }
      }
      const ok = resultados.filter((r) => r.ok).length;
      await logSync(supabase, "push_instructores", ok, resultados.length - ok, `${ok} de ${resultados.length} instructores enviados`);
      return new Response(JSON.stringify({ ok: true, enviados: ok, resultados }), { headers: cors });
    }

    if (action === "webhook_evento") {
      // Estado de cuenta: alta de cliente, pagos, facturas, suscripciones (spec sección 6)
      const ev = body.evento;
      if (!ev?.id || !ev?.tipo || !ev?.alumno) {
        return new Response(JSON.stringify({ error: "Evento incompleto (id, tipo, alumno)" }), { status: 400, headers: cors });
      }
      const cuit = normCuit(ev.alumno.cuit);

      // Idempotencia: si el evento ya se procesó, no hacer nada
      const { error: dupErr } = await supabase.from("elearning_eventos").insert({
        evento_id: String(ev.id),
        tipo: ev.tipo,
        alumno_cuit: cuit,
        ocurrido_en: ev.ocurrido_en || null,
        payload: ev,
      });
      if (dupErr) {
        if (dupErr.code === "23505") return new Response(JSON.stringify({ ok: true, duplicado: true }), { headers: cors });
        throw new Error(dupErr.message);
      }

      try {
        await procesarEvento(supabase, ev, cuit);
      } catch (e) {
        // Liberar el id para que el reintento de Laravel vuelva a procesarlo
        await supabase.from("elearning_eventos").delete().eq("evento_id", String(ev.id));
        throw e;
      }

      await logSync(supabase, "webhook_evento", 1, 0, `${ev.tipo} · ${cuit || "sin CUIT"}`);
      return new Response(JSON.stringify({ ok: true }), { headers: cors });
    }

    if (action === "webhook_inscripcion") {
      // Laravel nos avisa que alguien se inscribió
      const ins = body.inscripcion;
      if (!ins) return new Response(JSON.stringify({ error: "No inscripcion data" }), { status: 400, headers: cors });

      await supabase.from("elearning_inscripciones").upsert({
        elearning_id: String(ins.id),
        elearning_curso_id: String(ins.curso_id),
        alumno_nombre: ins.alumno_nombre,
        alumno_email: ins.alumno_email,
        alumno_cuit: ins.alumno_cuit || null,
        alumno_telefono: ins.alumno_telefono || null,
        fecha_inscripcion: ins.fecha_inscripcion,
        estado: ins.estado || "inscripto",
        monto_pagado: ins.monto_pagado || null,
        raw: ins,
        synced_at: new Date().toISOString(),
      }, { onConflict: "elearning_id" });

      await logSync(supabase, "webhook_inscripcion", 1, 0, `Inscripción ${ins.id} recibida`);
      return new Response(JSON.stringify({ ok: true }), { headers: cors });
    }

    if (action === "sync_cursos" || action === "sync_all") {
      const data = await apiFetch("/cursos");
      const cursos = Array.isArray(data) ? data : data.data || [];
      let ok = 0, err = 0;

      for (const c of cursos) {
        const { error } = await supabase.from("elearning_cursos").upsert({
          elearning_id: String(c.id),
          nombre: c.nombre || c.title || c.name,
          descripcion: c.descripcion || c.description || null,
          estado: c.estado || c.status || null,
          fecha_inicio: c.fecha_inicio || c.start_date || null,
          fecha_fin: c.fecha_fin || c.end_date || null,
          cupos_max: c.cupos_max || c.capacity || null,
          cupos_inscriptos: c.cupos_inscriptos || c.enrolled || 0,
          precio: c.precio || c.price || null,
          raw: c,
          synced_at: new Date().toISOString(),
        }, { onConflict: "elearning_id" });
        error ? err++ : ok++;
      }

      await logSync(supabase, "sync_cursos", ok, err, `${cursos.length} cursos procesados`);
      if (action !== "sync_all") return new Response(JSON.stringify({ ok, err, total: cursos.length }), { headers: cors });
    }

    if (action === "sync_inscripciones" || action === "sync_all") {
      const data = await apiFetch("/inscripciones");
      const inscripciones = Array.isArray(data) ? data : data.data || [];
      let ok = 0, err = 0;

      for (const i of inscripciones) {
        const { error } = await supabase.from("elearning_inscripciones").upsert({
          elearning_id: String(i.id),
          elearning_curso_id: String(i.curso_id),
          alumno_nombre: i.alumno_nombre || i.student_name || null,
          alumno_email: i.alumno_email || i.email || null,
          alumno_cuit: i.alumno_cuit || i.cuit || null,
          alumno_telefono: i.alumno_telefono || i.telefono || null,
          fecha_inscripcion: i.fecha_inscripcion || i.created_at || null,
          estado: i.estado || i.status || "inscripto",
          monto_pagado: i.monto_pagado || i.amount || null,
          raw: i,
          synced_at: new Date().toISOString(),
        }, { onConflict: "elearning_id" });
        error ? err++ : ok++;
      }

      await logSync(supabase, "sync_inscripciones", ok, err, `${inscripciones.length} inscripciones procesadas`);
      if (action !== "sync_all") return new Response(JSON.stringify({ ok, err, total: inscripciones.length }), { headers: cors });
    }

    if (action === "publish_curso") {
      // Panel → e-learning: publicar un curso
      const curso = body.curso;
      if (!curso) return new Response(JSON.stringify({ error: "No curso data" }), { status: 400, headers: cors });
      const result = await apiFetch("/cursos", { method: "POST", body: JSON.stringify(curso) });
      // Guardar elearning_id en nuestra tabla si viene en la respuesta
      if (result.id && curso.panel_id) {
        await supabase.from("elearning_cursos").upsert({
          elearning_id: String(result.id),
          nombre: curso.nombre,
          panel_curso_id: curso.panel_id,
          raw: result,
          synced_at: new Date().toISOString(),
        }, { onConflict: "elearning_id" });
      }
      return new Response(JSON.stringify({ ok: true, elearning_id: result.id }), { headers: cors });
    }

    // sync_all completado
    return new Response(JSON.stringify({ ok: true, action: "sync_all" }), { headers: cors });

  } catch (e) {
    await logSync(supabase, action, 0, 1, e.message);
    return new Response(JSON.stringify({ error: e.message }), { status: 500, headers: cors });
  }
});

type SB = ReturnType<typeof createClient>;

async function procesarEvento(supabase: SB, ev: any, cuit: string | null) {
  const a = ev.alumno || {};
  const d = ev.datos || {};
  const ahora = new Date().toISOString();

  // Todo evento refresca la ficha del cliente (mismos datos que pide el registro del campus)
  if (cuit) {
    // Vincular con la ficha de Alumnos del panel si ya existe ese CUIT (con o sin guiones)
    const cuitGuiones = `${cuit.slice(0, 2)}-${cuit.slice(2, 10)}-${cuit.slice(10)}`;
    const { data: alu } = await supabase.from("alumnos").select("id")
      .or(`cuit.eq.${cuit},cuit.eq.${cuitGuiones}`).limit(1);

    const { error } = await supabase.from("elearning_clientes").upsert({
      cuit,
      elearning_alumno_id: a.id != null ? String(a.id) : null,
      nombre_completo: a.nombre_completo || [a.nombre, a.apellido].filter(Boolean).join(" ") || null,
      email: a.email || null,
      dni: a.dni != null ? String(a.dni) : null,
      telefono: a.telefono || null,
      matricula: a.matricula || null,
      profesion: a.profesion || null,
      condicion_fiscal: a.condicion_fiscal || null,
      tipo_persona: a.tipo_persona || null,
      razon_social: a.razon_social || null,
      provincia: a.provincia || null,
      documentos_aceptados: Array.isArray(a.documentos_aceptados) ? a.documentos_aceptados : null,
      registrado_en: a.registrado_en || null,
      finnegans_cliente_codigo: a.finnegans_cliente_codigo || null,
      ...(alu?.[0]?.id ? { alumno_id: alu[0].id } : {}),
      raw: a,
      updated_at: ahora,
    }, { onConflict: "cuit" });
    if (error) throw new Error(error.message);
  }

  let pagoYaResuelto = false;
  if (ev.tipo === "pago.pendiente") {
    const { data: prev } = await supabase.from("elearning_pagos").select("estado").eq("pago_id", String(d.pago_id)).limit(1);
    pagoYaResuelto = !!prev?.[0]?.estado && prev[0].estado !== "pendiente";
  }

  if (!pagoYaResuelto && (ev.tipo === "pago.pendiente" || ev.tipo === "pago.aprobado" || ev.tipo === "pago.rechazado")) {
    const { error } = await supabase.from("elearning_pagos").upsert({
      pago_id: String(d.pago_id),
      cuit,
      concepto: d.concepto || null,
      elearning_curso_id: d.curso_id != null ? String(d.curso_id) : null,
      suscripcion_id: d.suscripcion_id != null ? String(d.suscripcion_id) : null,
      monto: d.monto ?? null,
      moneda: d.moneda || "ARS",
      medio_pago: d.medio_pago || null,
      referencia_externa: d.referencia_externa || null,
      fecha_pago: d.fecha_pago || ev.ocurrido_en || null,
      estado: ev.tipo.slice("pago.".length),
      updated_at: ahora,
    }, { onConflict: "pago_id" });
    if (error) throw new Error(error.message);
  }

  // Facturar con ARCA y notificar al alumno solo cuando el pago queda aprobado
  if (!pagoYaResuelto && ev.tipo === "pago.aprobado") {
    await procesarPagoAprobado(supabase, d, cuit, a).catch((e: Error) =>
      console.error("procesarPagoAprobado:", e.message));
  }

  if (ev.tipo === "factura.emitida" || ev.tipo === "factura.error") {
    const campos = ev.tipo === "factura.emitida"
      ? {
          factura_estado: d.cae ? "emitida" : "borrador",
          factura_tipo: d.tipo_comprobante || null,
          factura_punto_venta: d.punto_venta || null,
          factura_numero: d.numero || null,
          factura_fecha: d.fecha || null,
          factura_neto: d.neto ?? null,
          factura_iva: d.iva ?? null,
          factura_total: d.total ?? null,
          cae: d.cae || null,
          cae_vencimiento: d.cae_vencimiento || null,
          finnegans_comprobante_id: d.finnegans_comprobante_id || null,
          factura_pdf_url: d.pdf_url || null,
          factura_error: null,
        }
      : { factura_estado: "error", factura_error: d.error || "Error sin detalle" };
    const { error } = await supabase.from("elearning_pagos").upsert(
      { pago_id: String(d.pago_id), cuit, ...campos, updated_at: ahora },
      { onConflict: "pago_id" },
    );
    if (error) throw new Error(error.message);
    if (ev.tipo === "factura.error") {
      await notificarAdmins(supabase, "elearning_factura_error",
        `🧾 Finnegans rechazó la factura del pago ${d.pago_id} (${nombreAlumno(a)}): ${d.error || "sin detalle"}`);
    }
  }

  if (ev.tipo.startsWith("suscripcion.")) {
    const estado = ev.tipo === "suscripcion.vencida" ? "vencida" : "activa";
    const fila: Record<string, unknown> = {
      suscripcion_id: String(d.suscripcion_id),
      cuit,
      plan: d.plan || null,
      periodicidad: d.periodicidad || null,
      monto: d.monto ?? null,
      fecha_inicio: d.fecha_inicio || null,
      fecha_vencimiento: d.fecha_vencimiento || null,
      renovacion_automatica: d.renovacion_automatica ?? null,
      estado,
      updated_at: ahora,
    };
    if (ev.tipo === "suscripcion.por_vencer") fila.aviso_por_vencer_en = ahora;
    const { error } = await supabase.from("elearning_suscripciones").upsert(fila, { onConflict: "suscripcion_id" });
    if (error) throw new Error(error.message);

    // Agrupado por fecha de vencimiento: la promo sin cargo vence para todos el mismo día,
    // así que un aviso por alumno inundaría la campanita
    if (ev.tipo === "suscripcion.por_vencer" || ev.tipo === "suscripcion.vencida") {
      const porVencer = ev.tipo === "suscripcion.por_vencer";
      const fecha = d.fecha_vencimiento ? String(d.fecha_vencimiento).slice(0, 10) : null;
      let q = supabase.from("elearning_suscripciones").select("id", { count: "exact", head: true })
        .eq("estado", porVencer ? "activa" : "vencida");
      q = fecha ? q.eq("fecha_vencimiento", fecha) : q.is("fecha_vencimiento", null);
      if (porVencer) q = q.not("aviso_por_vencer_en", "is", null);
      const { count } = await q;
      const n = count || 1;
      const mensaje = porVencer
        ? (n === 1
            ? `⏰ La suscripción "${d.plan || ""}" de ${nombreAlumno(a)} vence el ${fmtFecha(fecha)} — contactar para renovar`
            : `⏰ ${n} suscripciones vencen el ${fmtFecha(fecha)} (última: ${nombreAlumno(a)}) — contactar para renovar`)
        : (n === 1
            ? `⌛ Venció la suscripción "${d.plan || ""}" de ${nombreAlumno(a)} sin renovar`
            : `⌛ ${n} suscripciones vencieron el ${fmtFecha(fecha)} sin renovar (última: ${nombreAlumno(a)})`);
      await notificarAdminsAgrupado(supabase,
        porVencer ? "elearning_suscripcion_por_vencer" : "elearning_suscripcion_vencida",
        fecha || "sin_fecha", mensaje);
    }
  }
}

// Determina tipo de comprobante ARCA y condición de IVA del receptor según condición fiscal del cliente
function condFiscalACbte(condicion: string | null): { cbte_tipo: number; cond_iva_id: number } {
  switch (condicion) {
    case "responsable_inscripto": return { cbte_tipo: 1, cond_iva_id: 1 };   // Factura A, RI
    case "monotributista":        return { cbte_tipo: 1, cond_iva_id: 6 };   // Factura A, monotributista
    case "exento":                return { cbte_tipo: 6, cond_iva_id: 4 };   // Factura B, exento
    case "monotributo_social":    return { cbte_tipo: 1, cond_iva_id: 13 };  // Factura A, MS
    default:                      return { cbte_tipo: 6, cond_iva_id: 5 };   // Factura B, consumidor final
  }
}

async function procesarPagoAprobado(supabase: SB, d: any, cuit: string | null, a: any) {
  const ahora = new Date().toISOString();

  // Datos del cliente para el mail y ARCA
  const { data: clienteRows } = await supabase.from("elearning_clientes").select("*")
    .eq("cuit", cuit ?? "").limit(1);
  const cliente = clienteRows?.[0] ?? null;
  const emailDestino = cliente?.email || a.email || d.alumno_email || null;
  const nombreCliente = cliente?.nombre_completo || nombreAlumno(a);

  // Sociedad real del curso pagado (los cursos de la plataforma son de SUDES salvo que el
  // curso del panel diga lo contrario; sin curso_id, ej. suscripciones, también va a SUDES).
  let sociedad = "SUDES";
  if (d.curso_id != null) {
    const { data: elCurso } = await supabase.from("elearning_cursos")
      .select("panel_curso_id").eq("elearning_id", String(d.curso_id)).limit(1);
    const panelCursoId = elCurso?.[0]?.panel_curso_id;
    if (panelCursoId) {
      const { data: cursoRow } = await supabase.from("cursos").select("sociedad").eq("id", panelCursoId).limit(1);
      if (cursoRow?.[0]?.sociedad) sociedad = cursoRow[0].sociedad;
    }
  }

  // ¿Está ARCA de esa sociedad en producción y activo?
  const { data: arcaCfg } = await supabase.from("arca_config")
    .select("ambiente,activo,pto_vta").eq("sociedad", sociedad).limit(1);
  const arca = arcaCfg?.[0] ?? null;
  const arcaActiva = arca?.activo && arca?.ambiente === "produccion";

  let facturaEmitida: any = null;

  if (arcaActiva && d.pago_id && d.monto) {
    try {
      const cbte = condFiscalACbte(cliente?.condicion_fiscal ?? null);
      // IVA al 21% — confirmar con la contadora si corresponde exento para servicios médico-educativos
      const neto = Math.round((d.monto / 1.21) * 100) / 100;
      const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/functions/v1/arca-facturacion`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-cron-secret": Deno.env.get("CRON_SECRET")!,
        },
        body: JSON.stringify({
          action: "emitir",
          sociedad,
          cbte_tipo: cbte.cbte_tipo,
          receptor: {
            doc_nro: cuit || "0",
            nombre: nombreCliente,
            cond_iva_id: cbte.cond_iva_id,
          },
          items: [{ descripcion: d.concepto || "Servicios de capacitación médica", neto, alicuota: 21 }],
          referencia: String(d.pago_id),
          origen: "elearning",
          confirmar_produccion: true,
        }),
      });
      const rj = await r.json();
      if (rj.cae && !rj.error) {
        facturaEmitida = rj;
        // Actualizar elearning_pagos con los datos de la factura emitida por el panel
        await supabase.from("elearning_pagos").upsert({
          pago_id: String(d.pago_id),
          cuit,
          factura_estado: "emitida",
          factura_tipo: String(rj.cbte_tipo ?? ""),
          factura_punto_venta: String(rj.pto_vta ?? arca.pto_vta ?? ""),
          factura_numero: String(rj.cbte_numero ?? ""),
          factura_fecha: rj.fecha ?? null,
          factura_neto: rj.neto ?? null,
          factura_iva: rj.iva ?? null,
          factura_total: rj.total ?? null,
          cae: rj.cae,
          cae_vencimiento: rj.cae_vto ?? null,
          factura_pdf_url: rj.qr_url ?? null,
          factura_error: null,
          updated_at: ahora,
        }, { onConflict: "pago_id" });
      } else {
        console.error("ARCA rechazó la factura:", rj.error ?? JSON.stringify(rj));
        await notificarAdmins(supabase, "elearning_factura_error",
          `🧾 ARCA rechazó la factura del pago ${d.pago_id} (${nombreCliente}): ${rj.error ?? "sin detalle"}`);
      }
    } catch (e: any) {
      console.error("Error al emitir factura ARCA:", e.message);
      await notificarAdmins(supabase, "elearning_factura_error",
        `🧾 Error al emitir factura ARCA para pago ${d.pago_id}: ${e.message}`);
    }
  }

  // Notificar admins del cobro
  const monto = d.monto ? `$${Number(d.monto).toLocaleString("es-AR")}` : "";
  await notificarAdmins(supabase, "elearning_pago_aprobado",
    `💳 Pago aprobado: ${nombreCliente} · ${monto} · ${d.concepto || "plataforma"}${facturaEmitida ? ` · Fact. ${facturaEmitida.cbte_numero}` : ""}`);

  // Email al alumno
  if (!emailDestino) return;
  try {
    const smtp = Deno.env.get("SMTP_HOST");
    const smtpUser = Deno.env.get("SMTP_USER");
    const smtpPass = Deno.env.get("SMTP_PASS");
    if (!smtp || !smtpUser || !smtpPass) return;

    const transporter = nodemailer.createTransport({
      host: smtp, port: 465, secure: true,
      auth: { user: smtpUser, pass: smtpPass },
    });

    const facturaHtml = facturaEmitida
      ? `
        <div style="background:#f0fdf4;border-left:4px solid #16a34a;padding:16px 20px;margin:20px 0;border-radius:4px;">
          <strong style="color:#15803d;">Comprobante emitido</strong><br>
          <span style="color:#555;font-size:14px;">
            ${facturaEmitida.cbte_tipo === 1 ? "Factura A" : "Factura B"}
            0${String(facturaEmitida.pto_vta ?? "").padStart(3, "0")}-${String(facturaEmitida.cbte_numero ?? "").padStart(8, "0")} ·
            Total: $${Number(facturaEmitida.total ?? 0).toLocaleString("es-AR")} ·
            CAE: ${facturaEmitida.cae}
          </span>
        </div>`
      : `<p style="color:#555;">En breve recibirás el comprobante de pago correspondiente.</p>`;

    const html = `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">
        <div style="background:#4a2eb4;padding:24px;text-align:center;">
          <h1 style="color:white;margin:0;font-size:24px;">Metanoia SMX</h1>
          <p style="color:#d4c6ff;margin:4px 0 0;font-size:13px;">Capacitación Médica · Simulación Clínica</p>
        </div>
        <div style="padding:32px 24px;background:#fafafa;">
          <p style="font-size:16px;color:#333;">Hola <strong>${nombreCliente}</strong>,</p>
          <p style="color:#555;">Confirmamos que recibimos tu pago:</p>
          <div style="background:white;border-left:4px solid #4a2eb4;padding:16px 20px;margin:20px 0;border-radius:4px;">
            <strong style="font-size:18px;color:#1a0a5e;">${d.concepto || "Servicios de capacitación médica"}</strong><br>
            <span style="color:#888;font-size:14px;">Importe: ${monto} · Medio: ${d.medio_pago || "plataforma"}</span>
          </div>
          ${facturaHtml}
          <p style="color:#555;">Si tenés alguna consulta, respondé este mail o escribinos por WhatsApp.</p>
          <p style="color:#555;margin-top:24px;">Equipo Metanoia SMX</p>
        </div>
        <div style="background:#1a0a5e;padding:16px;text-align:center;">
          <p style="color:#9a8ccc;font-size:12px;margin:0;">Metanoia SMX · Salta, Argentina</p>
        </div>
      </div>`;

    await transporter.sendMail({
      from: `"Metanoia SMX" <${smtpUser}>`,
      to: emailDestino,
      subject: `✅ Pago recibido — ${d.concepto || "Metanoia SMX"}`,
      html,
    });
  } catch (e: any) {
    console.error("Error al enviar mail de pago:", e.message);
  }
}

// Si ya hay una notificación no leída del mismo tipo y fecha, se actualiza el texto en vez de crear otra
async function notificarAdminsAgrupado(supabase: SB, tipo: string, clave: string, mensaje: string) {
  try {
    const { data: existentes } = await supabase.from("notificaciones").select("id")
      .eq("tipo", tipo).eq("leida", false).eq("meta->>clave", clave);
    if (existentes?.length) {
      await supabase.from("notificaciones").update({ mensaje })
        .in("id", existentes.map((n: any) => n.id));
      return;
    }
    const { data: admins } = await supabase.from("usuarios").select("id").eq("rol", "admin").eq("activo", true);
    if (!admins?.length) return;
    await supabase.from("notificaciones").insert(
      admins.map((u: any) => ({ usuario_id: u.id, tipo, mensaje, leida: false, meta: { clave } })),
    );
  } catch (_) { /* la notificación no debe hacer fallar el webhook */ }
}

async function notificarAdmins(supabase: SB, tipo: string, mensaje: string) {
  try {
    const { data: admins } = await supabase.from("usuarios").select("id").eq("rol", "admin").eq("activo", true);
    if (!admins?.length) return;
    await supabase.from("notificaciones").insert(
      admins.map((u: any) => ({ usuario_id: u.id, tipo, mensaje, leida: false })),
    );
  } catch (_) { /* la notificación no debe hacer fallar el webhook */ }
}

function normCuit(v: unknown): string | null {
  const s = String(v ?? "").replace(/\D/g, "");
  return s.length === 11 ? s : null;
}

function nombreAlumno(a: any): string {
  return a.nombre_completo || [a.nombre, a.apellido].filter(Boolean).join(" ") || a.email || "alumno sin nombre";
}

function fmtFecha(f: string | null | undefined): string {
  if (!f) return "(sin fecha)";
  const [y, m, d] = String(f).slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function logSync(supabase: ReturnType<typeof createClient>, tipo: string, ok: number, err: number, detalle: string) {
  await supabase.from("elearning_sync_log").insert({ tipo, registros_synced: ok, errores: err, detalle });
}
