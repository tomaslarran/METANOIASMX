// Grabador de prácticas — corre en la PC de las cámaras (Metanoia SMX, España 1440).
// Cada 5 minutos le pregunta al panel qué prácticas ya terminaron (edge function `grabaciones-equipo`),
// busca el tramo de cada cámara de la sala en la grabadora Hikvision (ISAPI) y lo descarga a
// D:\grabaciones metanoia\PRÁCTICAS\<fecha> <curso> - <práctica>\CamNN HHMM-HHMM.mp4 . Después le avisa al panel.
// NO cambia ninguna configuración de la grabadora: solo busca y descarga (usuario de solo reproducción).
//
// Uso (desde la carpeta del programa, con config.json al lado):
//   deno run -A grabador.ts                 → queda corriendo, revisa cada 5 minutos
//   deno run -A grabador.ts --una-vez       → una pasada y termina
//   deno run -A grabador.ts --diagnostico 7 → prueba la conexión con la grabadora y busca la última hora de la cámara 7
//   deno run -A grabador.ts --probar 7 2026-12-11T10:00 2026-12-11T10:05 → baja ese tramo de la cámara 7 (hora de Salta) a la carpeta de pruebas
import { crypto } from "jsr:@std/crypto@1";
import { encodeHex } from "jsr:@std/encoding@1/hex";
import { dirname, fromFileUrl, join } from "jsr:@std/path@1";

const VERSION = "1.0.0";

// ─── Configuración ──────────────────────────────────────────────────────────
interface Config {
  panelUrl: string;              // https://jppxmdvddvbsvymogvcp.supabase.co/functions/v1/grabaciones-equipo
  equipoClave: string;           // = secret GRABACIONES_CLAVE de Supabase
  equipo?: string;               // nombre de esta PC en el panel (default pc-camaras)
  nvrHost: string;               // 192.168.0.101
  nvrPuerto?: number;            // 80
  nvrUsuario: string;            // usuario de SOLO reproducción (panel-grabaciones)
  nvrClave: string;
  canalOffset?: number;          // cámara N = canal offset+N (relevamiento: 32)
  stream?: number;               // 1 = principal, 2 = secundario (más liviano)
  horaNvr?: "local" | "utc";     // cómo interpreta la grabadora las horas de búsqueda (default local)
  carpeta: string;               // D:\grabaciones metanoia\PRÁCTICAS
  carpetaPruebas?: string;
  ffmpeg?: string;               // ruta a ffmpeg.exe (para unir partes y pasar a .mp4); vacío = deja el archivo como lo da la grabadora
  diasAtras?: number;            // cuántos días hacia atrás pedir (lo que guarda la grabadora)
  intervaloMin?: number;         // default 5
  paralelo?: number;             // descargas simultáneas (default 2)
}

const dirPrograma = (() => { try { return dirname(fromFileUrl(import.meta.url)); } catch { return Deno.cwd(); } })();
const dirBase = Deno.execPath().toLowerCase().endsWith("deno.exe") ? dirPrograma : dirname(Deno.execPath());
const RUTA_CONFIG = join(dirBase, "config.json");
const RUTA_LOG = join(dirBase, "grabador.log");

function cargarConfig(): Config {
  let c: Config;
  try { c = JSON.parse(Deno.readTextFileSync(RUTA_CONFIG)); } catch (e) {
    throw new Error(`No se pudo leer ${RUTA_CONFIG}: ${(e as Error).message}. Copiá config.ejemplo.json como config.json y completalo.`);
  }
  for (const k of ["panelUrl", "equipoClave", "nvrHost", "nvrUsuario", "nvrClave", "carpeta"] as const) {
    if (!c[k]) throw new Error(`Falta "${k}" en config.json`);
  }
  return { equipo: "pc-camaras", nvrPuerto: 80, canalOffset: 32, stream: 1, horaNvr: "local", diasAtras: 14, intervaloMin: 5, paralelo: 2, ...c };
}

function log(msg: string) {
  const linea = `${new Date().toLocaleString("es-AR", { timeZone: "America/Argentina/Salta" })}  ${msg}`;
  console.log(linea);
  try { Deno.writeTextFileSync(RUTA_LOG, linea + "\n", { append: true }); } catch { /* sin log en disco */ }
}

// ─── Cliente HTTP con autenticación Digest (la grabadora la exige) ───────────
// Se hace a mano sobre TCP porque la descarga de Hikvision es un GET con cuerpo XML, que fetch() no permite.
const enc = new TextEncoder(), dec = new TextDecoder();
const md5 = (s: string) => encodeHex(crypto.subtle.digestSync("MD5", enc.encode(s)));

interface Respuesta { status: number; headers: Record<string, string>; cuerpo: AsyncGenerator<Uint8Array>; cerrar: () => void }

async function crudo(cfg: Config, metodo: string, ruta: string, cuerpo: string, auth?: string): Promise<Respuesta> {
  const conn = await Deno.connect({ hostname: cfg.nvrHost, port: cfg.nvrPuerto! });
  const b = enc.encode(cuerpo);
  let req = `${metodo} ${ruta} HTTP/1.1\r\nHost: ${cfg.nvrHost}\r\nConnection: close\r\nUser-Agent: metanoia-grabador/${VERSION}\r\n`;
  if (b.length) req += `Content-Type: application/xml\r\nContent-Length: ${b.length}\r\n`;
  if (auth) req += `Authorization: ${auth}\r\n`;
  req += "\r\n";
  const todo = new Uint8Array(enc.encode(req).length + b.length);
  todo.set(enc.encode(req)); todo.set(b, enc.encode(req).length);
  let w = 0; while (w < todo.length) w += await conn.write(todo.subarray(w));

  // Lector con buffer
  let buf = new Uint8Array(0), fin = false;
  const leerMas = async () => {
    const t = new Uint8Array(256 * 1024);
    const n = await conn.read(t);
    if (n === null) { fin = true; return; }
    const nb = new Uint8Array(buf.length + n); nb.set(buf); nb.set(t.subarray(0, n), buf.length); buf = nb;
  };
  const buscar = (pat: number[]) => { for (let i = 0; i + pat.length <= buf.length; i++) { let ok = true; for (let j = 0; j < pat.length; j++) if (buf[i + j] !== pat[j]) { ok = false; break; } if (ok) return i; } return -1; };
  let p: number;
  while ((p = buscar([13, 10, 13, 10])) < 0) { if (fin) throw new Error("La grabadora cerró la conexión sin responder"); await leerMas(); }
  const cab = dec.decode(buf.subarray(0, p)).split("\r\n");
  buf = buf.subarray(p + 4);
  const status = parseInt(cab[0].split(" ")[1], 10);
  const headers: Record<string, string> = {};
  for (const l of cab.slice(1)) { const i = l.indexOf(":"); if (i > 0) headers[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim(); }

  async function* cuerpoGen(): AsyncGenerator<Uint8Array> {
    if ((headers["transfer-encoding"] || "").toLowerCase().includes("chunked")) {
      while (true) {
        let e: number;
        while ((e = buscar([13, 10])) < 0) { if (fin) return; await leerMas(); }
        const tam = parseInt(dec.decode(buf.subarray(0, e)).split(";")[0].trim(), 16);
        buf = buf.subarray(e + 2);
        if (!tam) return;
        let falta = tam;
        while (falta > 0) {
          if (!buf.length) { if (fin) return; await leerMas(); continue; }
          const k = Math.min(falta, buf.length);
          yield buf.slice(0, k); buf = buf.subarray(k); falta -= k;
        }
        while (buf.length < 2 && !fin) await leerMas();
        buf = buf.subarray(2);
      }
    } else if (headers["content-length"] !== undefined) {
      let falta = parseInt(headers["content-length"], 10);
      while (falta > 0) {
        if (!buf.length) { if (fin) return; await leerMas(); continue; }
        const k = Math.min(falta, buf.length);
        yield buf.slice(0, k); buf = buf.subarray(k); falta -= k;
      }
    } else {
      while (true) {
        if (buf.length) { yield buf.slice(); buf = new Uint8Array(0); }
        if (fin) return;
        await leerMas();
      }
    }
  }
  return { status, headers, cuerpo: cuerpoGen(), cerrar: () => { try { conn.close(); } catch { /* ya cerrada */ } } };
}

let _digest: { realm: string; nonce: string; qop?: string; opaque?: string; nc: number } | null = null;

function cabeceraDigest(cfg: Config, metodo: string, ruta: string) {
  const d = _digest!;
  d.nc++;
  const nc = d.nc.toString(16).padStart(8, "0");
  const cnonce = encodeHex(crypto.getRandomValues(new Uint8Array(8)));
  const ha1 = md5(`${cfg.nvrUsuario}:${d.realm}:${cfg.nvrClave}`), ha2 = md5(`${metodo}:${ruta}`);
  const resp = d.qop ? md5(`${ha1}:${d.nonce}:${nc}:${cnonce}:auth:${ha2}`) : md5(`${ha1}:${d.nonce}:${ha2}`);
  let h = `Digest username="${cfg.nvrUsuario}", realm="${d.realm}", nonce="${d.nonce}", uri="${ruta}", response="${resp}"`;
  if (d.qop) h += `, qop=auth, nc=${nc}, cnonce="${cnonce}"`;
  if (d.opaque) h += `, opaque="${d.opaque}"`;
  return h;
}

function leerDesafio(www: string) {
  const g = (k: string) => (www.match(new RegExp(`${k}="?([^",]+)"?`, "i")) || [])[1];
  if (!/^digest/i.test(www)) throw new Error("La grabadora no pidió autenticación Digest: " + www);
  const qop = g("qop");
  _digest = { realm: g("realm") || "", nonce: g("nonce") || "", qop: qop && /auth/.test(qop) ? "auth" : undefined, opaque: g("opaque"), nc: 0 };
}

async function pedir(cfg: Config, metodo: string, ruta: string, cuerpo = ""): Promise<Respuesta> {
  for (let intento = 0; intento < 2; intento++) {
    const r = await crudo(cfg, metodo, ruta, cuerpo, _digest ? cabeceraDigest(cfg, metodo, ruta) : undefined);
    if (r.status !== 401) return r;
    for await (const _ of r.cuerpo) { /* descartar */ }
    r.cerrar();
    if (intento === 1) throw new Error("Usuario o clave de la grabadora rechazados (401)");
    leerDesafio(r.headers["www-authenticate"] || "");
  }
  throw new Error("inalcanzable");
}

async function pedirTexto(cfg: Config, metodo: string, ruta: string, cuerpo = "") {
  const r = await pedir(cfg, metodo, ruta, cuerpo);
  const partes: Uint8Array[] = [];
  for await (const c of r.cuerpo) partes.push(c);
  r.cerrar();
  const total = new Uint8Array(partes.reduce((a, b) => a + b.length, 0));
  let o = 0; for (const p of partes) { total.set(p, o); o += p.length; }
  return { status: r.status, texto: dec.decode(total) };
}

// ─── Búsqueda y descarga en la grabadora ─────────────────────────────────────
const pad = (n: number) => String(n).padStart(2, "0");
// Hora para la grabadora: la de Salta (UTC-3) escrita con "Z", que es como la toman la mayoría de los Hikvision
function horaNvr(cfg: Config, iso: string, compacta = false) {
  const d = new Date(new Date(iso).getTime() - (cfg.horaNvr === "utc" ? 0 : 3 * 3600000));
  const f = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}Z`;
  return compacta ? f.replace(/[-:]/g, "") : f;
}
const trackId = (cfg: Config, camara: number) => (cfg.canalOffset! + camara) * 100 + cfg.stream!;
const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

interface Segmento { inicio: string; fin: string; uri: string }

async function buscarSegmentos(cfg: Config, camara: number, desdeIso: string, hastaIso: string): Promise<Segmento[]> {
  const segs: Segmento[] = [];
  let pos = 0;
  for (let pagina = 0; pagina < 20; pagina++) {
    const xml = `<?xml version="1.0" encoding="UTF-8"?><CMSearchDescription><searchID>${crypto.randomUUID().toUpperCase()}</searchID>` +
      `<trackList><trackID>${trackId(cfg, camara)}</trackID></trackList><timeSpanList><timeSpan><startTime>${horaNvr(cfg, desdeIso)}</startTime>` +
      `<endTime>${horaNvr(cfg, hastaIso)}</endTime></timeSpan></timeSpanList><maxResults>40</maxResults><searchResultPostion>${pos}</searchResultPostion>` +
      `<metadataList><metadataDescriptor>//recordType.meta.std-cgi.com</metadataDescriptor></metadataList></CMSearchDescription>`;
    const r = await pedirTexto(cfg, "POST", "/ISAPI/ContentMgmt/search", xml);
    if (r.status !== 200) throw new Error(`Búsqueda rechazada (${r.status}): ${r.texto.slice(0, 300)}`);
    const items = r.texto.match(/<searchMatchItem>[\s\S]*?<\/searchMatchItem>/g) || [];
    for (const it of items) {
      const g = (t: string) => ((it.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)) || [])[1] || "").trim();
      const uri = g("playbackURI").replace(/&amp;/g, "&");
      if (uri) segs.push({ inicio: g("startTime"), fin: g("endTime"), uri });
    }
    const estado = (r.texto.match(/<responseStatusStrg>([^<]+)</) || [])[1] || "";
    pos += items.length;
    if (estado !== "MORE" || !items.length) break;
  }
  return segs;
}

async function descargarUri(cfg: Config, uri: string, destino: string, alProgresar?: (bytes: number) => void) {
  const xml = `<?xml version="1.0" encoding="UTF-8"?><downloadRequest><playbackURI>${xmlEsc(uri)}</playbackURI></downloadRequest>`;
  const r = await pedir(cfg, "GET", "/ISAPI/ContentMgmt/download", xml);
  if (r.status !== 200) {
    let t = ""; for await (const c of r.cuerpo) { t += dec.decode(c); if (t.length > 500) break; }
    r.cerrar();
    throw new Error(`Descarga rechazada (${r.status}): ${t.slice(0, 300)}`);
  }
  const f = await Deno.open(destino, { write: true, create: true, truncate: true });
  let bytes = 0;
  try {
    for await (const c of r.cuerpo) {
      let w = 0; while (w < c.length) w += await f.write(c.subarray(w));
      bytes += c.length; alProgresar?.(bytes);
    }
  } finally { f.close(); r.cerrar(); }
  return bytes;
}

async function correr(cmd: string, args: string[]) {
  const p = await new Deno.Command(cmd, { args, stdout: "null", stderr: "piped" }).output();
  if (!p.success) throw new Error(`${cmd} falló: ${dec.decode(p.stderr).slice(-400)}`);
}

// Baja todos los segmentos del tramo y deja un solo .mp4 (con ffmpeg) o el/los archivos crudos
async function bajarTramo(cfg: Config, camara: number, desdeIso: string, hastaIso: string, destinoMp4: string) {
  const segs = await buscarSegmentos(cfg, camara, desdeIso, hastaIso);
  if (!segs.length) return { bytes: 0, archivo: null as string | null };
  const tmp = destinoMp4 + ".partes";
  await Deno.mkdir(tmp, { recursive: true });
  const partes: string[] = [];
  for (let i = 0; i < segs.length; i++) {
    // Se recorta cada segmento al tramo pedido (la grabadora respeta starttime/endtime del playbackURI)
    const ini = segs[i].inicio && horaNvr(cfg, desdeIso) > segs[i].inicio ? horaNvr(cfg, desdeIso, true) : (segs[i].inicio || "").replace(/[-:]/g, "");
    const fin = segs[i].fin && horaNvr(cfg, hastaIso) < segs[i].fin ? horaNvr(cfg, hastaIso, true) : (segs[i].fin || "").replace(/[-:]/g, "");
    let uri = segs[i].uri;
    if (ini) uri = uri.replace(/starttime=[0-9TZ]+/i, `starttime=${ini}`);
    if (fin) uri = uri.replace(/endtime=[0-9TZ]+/i, `endtime=${fin}`);
    const parte = join(tmp, `parte${pad(i + 1)}.ps`);
    await descargarUri(cfg, uri, parte);
    partes.push(parte);
  }
  let archivo: string;
  if (cfg.ffmpeg) {
    const lista = join(tmp, "lista.txt");
    await Deno.writeTextFile(lista, partes.map((p) => `file '${p.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"));
    await correr(cfg.ffmpeg, ["-y", "-loglevel", "error", "-fflags", "+genpts", "-f", "concat", "-safe", "0", "-i", lista, "-c", "copy", "-movflags", "+faststart", destinoMp4]);
    archivo = destinoMp4;
    await Deno.remove(tmp, { recursive: true });
  } else if (partes.length === 1) {
    archivo = destinoMp4.replace(/\.mp4$/i, ".ps");
    await Deno.rename(partes[0], archivo);
    await Deno.remove(tmp, { recursive: true });
  } else {
    archivo = tmp; // varias partes sin ffmpeg: quedan en la carpeta
  }
  const st = await Deno.stat(archivo);
  let bytes = st.isFile ? st.size : 0;
  if (!st.isFile) for await (const e of Deno.readDir(archivo)) bytes += (await Deno.stat(join(archivo, e.name))).size;
  return { bytes, archivo };
}

// ─── Comunicación con el panel ───────────────────────────────────────────────
async function panel(cfg: Config, body: unknown) {
  const r = await fetch(cfg.panelUrl, { method: "POST", headers: { "Content-Type": "application/json", "x-equipo-clave": cfg.equipoClave }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Panel ${r.status}: ${j.error || "sin detalle"}`);
  return j;
}

const limpio = (s: string, max = 70) => (s || "").replace(/[<>:"/\\|?*\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max).replace(/[. ]+$/, "");

// deno-lint-ignore no-explicit-any
async function procesar(cfg: Config, g: any) {
  const carpeta = join(cfg.carpeta, limpio(`${g.fecha} ${g.curso} - ${g.clase}`, 120));
  const nombre = `Cam${pad(g.camara)} ${g.hora_inicio.replace(":", "")}-${g.hora_fin.replace(":", "")}.mp4`;
  const destino = join(carpeta, nombre);
  try {
    const st = await Deno.stat(destino).catch(() => null);
    if (st?.isFile && st.size > 0) {
      await panel(cfg, { accion: "estado", id: g.id, estado: "lista", archivo: destino, tamano_bytes: st.size });
      log(`Ya estaba: ${destino}`); return;
    }
    await panel(cfg, { accion: "estado", id: g.id, estado: "descargando" });
    await Deno.mkdir(carpeta, { recursive: true });
    log(`Bajando cámara ${g.camara} · ${g.fecha} ${g.hora_inicio}–${g.hora_fin} · ${g.curso} / ${g.clase}`);
    const t0 = Date.now();
    const r = await bajarTramo(cfg, g.camara, g.desde, g.hasta, destino);
    if (!r.archivo) {
      await Deno.remove(carpeta).catch(() => {}); // solo si quedó vacía
      await panel(cfg, { accion: "estado", id: g.id, estado: "sin_video", error: "La grabadora no tiene video de esa cámara en ese horario" });
      log(`Sin video: cámara ${g.camara} ${g.fecha} ${g.hora_inicio}`); return;
    }
    const dur = Math.round((new Date(g.hasta).getTime() - new Date(g.desde).getTime()) / 1000);
    await panel(cfg, { accion: "estado", id: g.id, estado: "lista", archivo: r.archivo, tamano_bytes: r.bytes, duracion_seg: dur });
    log(`Lista: ${r.archivo} (${(r.bytes / 1e9).toFixed(2)} GB en ${Math.round((Date.now() - t0) / 1000)} s)`);
  } catch (e) {
    const msg = (e as Error).message;
    log(`ERROR cámara ${g.camara} ${g.fecha}: ${msg}`);
    await panel(cfg, { accion: "estado", id: g.id, estado: "error", error: msg }).catch(() => {});
  }
}

async function pasada(cfg: Config) {
  const j = await panel(cfg, { accion: "pendientes", dias: cfg.diasAtras, equipo: cfg.equipo, version: VERSION, info: { carpeta: cfg.carpeta } });
  // deno-lint-ignore no-explicit-any
  const lista: any[] = j.grabaciones || [];
  if (lista.length) log(`${lista.length} grabación(es) para bajar`);
  let i = 0;
  const trabajador = async () => { while (i < lista.length) await procesar(cfg, lista[i++]); };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(cfg.paralelo!, 4)) }, trabajador));
}

// ─── Arranque ────────────────────────────────────────────────────────────────
async function main() {
  const cfg = cargarConfig();
  const a = Deno.args;
  if (a[0] === "--diagnostico") {
    const cam = parseInt(a[1] || "1", 10);
    log(`Diagnóstico v${VERSION} · grabadora ${cfg.nvrHost} · cámara ${cam} = track ${trackId(cfg, cam)}`);
    const info = await pedirTexto(cfg, "GET", "/ISAPI/System/deviceInfo");
    log(`deviceInfo ${info.status}: ${(info.texto.match(/<model>([^<]+)/) || [])[1] || info.texto.slice(0, 200)}`);
    const hasta = new Date().toISOString(), desde = new Date(Date.now() - 3600000).toISOString();
    const segs = await buscarSegmentos(cfg, cam, desde, hasta);
    log(`Última hora: ${segs.length} segmento(s)`);
    for (const s of segs) log(`  ${s.inicio} → ${s.fin}  ${s.uri}`);
    try { await panel(cfg, { accion: "pendientes", dias: 1, equipo: cfg.equipo, version: VERSION }); log("Panel: conexión OK"); }
    catch (e) { log("Panel: " + (e as Error).message); }
    return;
  }
  if (a[0] === "--probar") {
    const cam = parseInt(a[1], 10);
    const desde = new Date(`${a[2]}:00-03:00`).toISOString(), hasta = new Date(`${a[3]}:00-03:00`).toISOString();
    const dir = cfg.carpetaPruebas || join(cfg.carpeta, "_pruebas");
    await Deno.mkdir(dir, { recursive: true });
    const destino = join(dir, `Cam${pad(cam)} ${a[2].replace(/[-:T]/g, "")}.mp4`);
    const t0 = Date.now();
    const r = await bajarTramo(cfg, cam, desde, hasta, destino);
    log(r.archivo ? `Prueba OK: ${r.archivo} (${(r.bytes / 1e6).toFixed(1)} MB en ${Math.round((Date.now() - t0) / 1000)} s)` : "Prueba: la grabadora no tiene video en ese tramo");
    return;
  }
  log(`Grabador v${VERSION} iniciado · grabadora ${cfg.nvrHost} · carpeta ${cfg.carpeta}`);
  while (true) {
    try { await pasada(cfg); } catch (e) { log("Pasada con error: " + (e as Error).message); }
    if (a[0] === "--una-vez") break;
    await new Promise((r) => setTimeout(r, cfg.intervaloMin! * 60000));
  }
}

if (import.meta.main) main().catch((e) => { log("ERROR: " + (e as Error).message); Deno.exit(1); });

export { buscarSegmentos, cabeceraDigest, horaNvr, leerDesafio, limpio, md5, trackId };
