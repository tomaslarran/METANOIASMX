// Grabación automática de prácticas — fase 2: la PC de las cámaras le pregunta al panel qué tramos bajar
// de la grabadora y le informa el resultado. NO la llama el navegador: la llama el programa
// `tools/grabador/grabador.ts` que corre en la PC de las cámaras.
// Autenticación: header `x-equipo-clave` = secret GRABACIONES_CLAVE (falla cerrado si no está cargado).
// Deploy con «Verify JWT» DESACTIVADO (el equipo no tiene sesión de usuario).
//
// Body: { accion: "pendientes", dias?: 14, equipo?: "pc-camaras", version?: "1.0.0", info?: {...} }
//         → crea las filas de `grabaciones` de las prácticas ya terminadas y devuelve las que hay que bajar
//       { accion: "estado", id, estado: "grabando"|"descargando"|"subiendo"|"listo"|"sin_video"|"error", archivo?, url?, tamano_bytes?, duracion_seg?, error? }
//       { accion: "agenda", horas_adelante?: 36, dias?: 7, equipo?, version?, info? }
//         → lo que el programa tiene que hacer: grabaciones pendientes / en curso / con error de las clases de hoy en adelante (y de los últimos días)
//       { accion: "subir", id } → { path, signedUrl, token }: URL firmada para subir el video comprimido al bucket privado `grabaciones`
//         (ruta {clase_id}/cam{NN}.mp4). Se sube con PUT al signedUrl, sin ninguna otra credencial.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const MAX_INTENTOS = 5;
const ESPERA_FIN_MIN = 10;          // minutos después del fin (+ margen) antes de pedir la descarga
const DESCARGA_TRABADA_MIN = 180;   // una fila "descargando" sin novedades por más de esto se vuelve a ofrecer
const TZ = "-03:00";                // Salta, sin horario de verano

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function igualSeguro(a: string, b: string) {
  const ea = new TextEncoder().encode(a), eb = new TextEncoder().encode(b);
  let d = ea.length ^ eb.length;
  for (let i = 0; i < Math.max(ea.length, eb.length); i++) d |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return d === 0;
}

function hhmm(t: string) { return String(t || "").slice(0, 5); }

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "Método no permitido" }, 405);
  const clave = Deno.env.get("GRABACIONES_CLAVE") ?? "";
  const recibida = req.headers.get("x-equipo-clave") ?? "";
  if (!clave || clave.length < 24 || !igualSeguro(clave, recibida)) return json({ error: "No autorizado" }, 401);

  // deno-lint-ignore no-explicit-any
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "JSON inválido" }, 400); }
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const ahora = new Date();

  if (body.accion === "pendientes") {
    // Señal de vida del equipo (para ver en el panel cuándo se conectó por última vez)
    const equipo = String(body.equipo || "pc-camaras").slice(0, 60);
    await sb.from("grabaciones_equipos").upsert({
      id: equipo, ultimo_contacto: ahora.toISOString(),
      version: body.version ? String(body.version).slice(0, 20) : null,
      info: body.info && typeof body.info === "object" ? body.info : null,
    }).then(() => {}, () => {});

    const dias = Math.min(Math.max(parseInt(body.dias, 10) || 14, 1), 60);
    const desdeFecha = new Date(ahora.getTime() - dias * 86400000).toISOString().slice(0, 10);
    const hoy = new Date(ahora.getTime() - 3 * 3600000).toISOString().slice(0, 10);

    const { data: clases, error: e1 } = await sb.from("curso_clases")
      .select("id,nombre,fecha,hora_inicio,hora_fin,sala_id,curso_id,cursos(nombre,estado),salas(nombre,camaras,grabar,activo,margen_min)")
      .not("sala_id", "is", null).not("hora_inicio", "is", null).not("hora_fin", "is", null)
      .gte("fecha", desdeFecha).lte("fecha", hoy);
    if (e1) return json({ error: "No se pudieron leer las prácticas: " + e1.message }, 500);

    // deno-lint-ignore no-explicit-any
    const meta: Record<string, any> = {};
    // deno-lint-ignore no-explicit-any
    const nuevas: any[] = [];
    for (const c of clases ?? []) {
      // deno-lint-ignore no-explicit-any
      const s: any = c.salas, cu: any = c.cursos;
      if (!s || !s.grabar || !s.activo || !(s.camaras || []).length) continue;
      if (cu && cu.estado === "Cancelado") continue;
      const margen = (s.margen_min ?? 5) * 60000;
      const ini = new Date(`${c.fecha}T${hhmm(c.hora_inicio)}:00${TZ}`).getTime() - margen;
      const fin = new Date(`${c.fecha}T${hhmm(c.hora_fin)}:00${TZ}`).getTime() + margen;
      if (!(fin > ini) || fin + ESPERA_FIN_MIN * 60000 > ahora.getTime()) continue;
      meta[c.id] = {
        curso: cu?.nombre ?? "", clase: c.nombre, fecha: c.fecha,
        hora_inicio: hhmm(c.hora_inicio), hora_fin: hhmm(c.hora_fin), sala: s.nombre,
        desde: new Date(ini).toISOString(), hasta: new Date(fin).toISOString(),
      };
      for (const cam of s.camaras) nuevas.push({ clase_id: c.id, sala_id: c.sala_id, camara: cam, desde: meta[c.id].desde, hasta: meta[c.id].hasta });
    }
    const ids = Object.keys(meta);
    if (!ids.length) return json({ grabaciones: [] });

    if (nuevas.length) {
      const { error: e2 } = await sb.from("grabaciones").upsert(nuevas, { onConflict: "clase_id,camara", ignoreDuplicates: true });
      if (e2) return json({ error: "No se pudieron registrar las grabaciones: " + e2.message }, 500);
    }

    const { data: filas, error: e3 } = await sb.from("grabaciones")
      .select("id,clase_id,camara,desde,hasta,estado,intentos,updated_at").in("clase_id", ids);
    if (e3) return json({ error: e3.message }, 500);

    const trabada = ahora.getTime() - DESCARGA_TRABADA_MIN * 60000;
    // deno-lint-ignore no-explicit-any
    const salida: any[] = [];
    for (const f of filas ?? []) {
      const m = meta[f.clase_id];
      const ofrecer = f.estado === "pendiente"
        || (f.estado === "error" && (f.intentos ?? 0) < MAX_INTENTOS)
        || (f.estado === "descargando" && new Date(f.updated_at).getTime() < trabada && (f.intentos ?? 0) < MAX_INTENTOS);
      if (!ofrecer) continue;
      // Si se cambió el horario o el margen después de crear la fila, se usa el tramo actual
      if (f.desde !== m.desde || f.hasta !== m.hasta) {
        await sb.from("grabaciones").update({ desde: m.desde, hasta: m.hasta, updated_at: ahora.toISOString() }).eq("id", f.id);
      }
      salida.push({ id: f.id, camara: f.camara, intentos: f.intentos ?? 0, ...m });
    }
    salida.sort((a, b) => a.desde.localeCompare(b.desde) || a.camara - b.camara);
    return json({ grabaciones: salida });
  }

  if (body.accion === "estado") {
    const estados = ["grabando", "descargando", "subiendo", "listo", "lista", "sin_video", "error"];
    if (!body.id || !estados.includes(body.estado)) return json({ error: "Falta id o estado inválido" }, 400);
    const { data: f } = await sb.from("grabaciones").select("id,estado,intentos").eq("id", body.id).maybeSingle();
    if (!f) return json({ error: "Grabación inexistente" }, 404);
    if (f.estado === "descartada" || f.estado === "cancelada") return json({ ok: true, ignorado: f.estado });
    // deno-lint-ignore no-explicit-any
    const upd: any = { estado: body.estado, updated_at: ahora.toISOString() };
    if (body.estado === "descargando") { upd.intentos = (f.intentos ?? 0) + 1; upd.error = null; }
    if (body.estado === "grabando" || body.estado === "subiendo") upd.error = null;
    if (body.estado === "listo" || body.estado === "lista") {
      upd.error = null;
      if (body.url) upd.url = String(body.url).slice(0, 1000);
      if (body.archivo) upd.archivo = String(body.archivo).slice(0, 500);
      if (Number.isFinite(+body.tamano_bytes)) upd.tamano_bytes = Math.round(+body.tamano_bytes);
      if (Number.isFinite(+body.duracion_seg)) upd.duracion_seg = Math.round(+body.duracion_seg);
    }
    if (body.estado === "error" || body.estado === "sin_video") upd.error = body.error ? String(body.error).slice(0, 1000) : null;
    const { error } = await sb.from("grabaciones").update(upd).eq("id", body.id);
    if (error) return json({ error: error.message }, 500);
    return json({ ok: true });
  }

  if (body.accion === "agenda") {
    const equipo = String(body.equipo || "pc-camaras").slice(0, 60);
    await sb.from("grabaciones_equipos").upsert({
      id: equipo, ultimo_contacto: ahora.toISOString(),
      version: body.version ? String(body.version).slice(0, 20) : null,
      info: body.info && typeof body.info === "object" ? body.info : null,
    }).then(() => {}, () => {});

    const dias = Math.min(Math.max(parseInt(body.dias, 10) || 7, 1), 60);
    const horas = Math.min(Math.max(parseInt(body.horas_adelante, 10) || 36, 1), 24 * 14);
    const desde = new Date(ahora.getTime() - dias * 86400000).toISOString();
    const hasta = new Date(ahora.getTime() + horas * 3600000).toISOString();
    const trabada = new Date(ahora.getTime() - DESCARGA_TRABADA_MIN * 60000).toISOString();

    const { data: filas, error: e1 } = await sb.from("grabaciones")
      .select("id,clase_id,sala_id,camara,desde,hasta,estado,intentos,error,updated_at")
      .in("estado", ["pendiente", "grabando", "descargando", "subiendo", "error"])
      .gte("hasta", desde).lte("desde", hasta);
    if (e1) return json({ error: e1.message }, 500);

    const claseIds = [...new Set((filas ?? []).map((f) => f.clase_id))];
    // deno-lint-ignore no-explicit-any
    const meta: Record<string, any> = {};
    if (claseIds.length) {
      const { data: cl } = await sb.from("curso_clases")
        .select("id,nombre,fecha,hora_inicio,hora_fin,cursos(nombre,estado),salas(nombre)").in("id", claseIds);
      for (const c of cl ?? []) {
        // deno-lint-ignore no-explicit-any
        const cu: any = c.cursos, sa: any = c.salas;
        meta[c.id] = {
          curso: cu?.nombre ?? "", curso_estado: cu?.estado ?? "", clase: c.nombre, fecha: c.fecha,
          hora_inicio: hhmm(c.hora_inicio), hora_fin: hhmm(c.hora_fin), sala: sa?.nombre ?? "",
        };
      }
    }
    const salida = [];
    for (const f of filas ?? []) {
      const m = meta[f.clase_id] ?? {};
      if (m.curso_estado === "Cancelado") continue;
      if (f.estado === "error" && (f.intentos ?? 0) >= MAX_INTENTOS) continue;
      // «grabando»/«descargando»/«subiendo» sin novedades hace mucho (y la práctica ya terminó): se vuelve a ofrecer
      const activo = ["grabando", "descargando", "subiendo"].includes(f.estado);
      const trabadaF = activo && f.updated_at < trabada && new Date(f.hasta).getTime() < ahora.getTime();
      salida.push({
        id: f.id, clase_id: f.clase_id, camara: f.camara, desde: f.desde, hasta: f.hasta, estado: f.estado,
        intentos: f.intentos ?? 0, ultimo_error: f.error ?? null, en_curso: activo && !trabadaF, ...m,
      });
    }
    salida.sort((a, b) => String(a.desde).localeCompare(String(b.desde)) || a.camara - b.camara);
    return json({ ahora: ahora.toISOString(), grabaciones: salida });
  }

  if (body.accion === "subir") {
    if (!body.id) return json({ error: "Falta id" }, 400);
    const { data: f } = await sb.from("grabaciones").select("id,clase_id,camara,estado").eq("id", body.id).maybeSingle();
    if (!f) return json({ error: "Grabación inexistente" }, 404);
    if (f.estado === "descartada" || f.estado === "cancelada") return json({ error: "La grabación está " + f.estado }, 409);
    const path = `${f.clase_id}/cam${String(f.camara).padStart(2, "0")}.mp4`;
    const { data, error } = await sb.storage.from("grabaciones").createSignedUploadUrl(path, { upsert: true });
    if (error || !data) return json({ error: "No se pudo firmar la subida: " + (error?.message ?? "sin datos") }, 500);
    return json({ path, signedUrl: data.signedUrl, token: data.token });
  }

  return json({ error: "Acción desconocida" }, 400);
});
