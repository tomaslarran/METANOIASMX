// Cambio de dominio del panel (3 Dic 2026): hace que las edge functions acepten la dirección vieja
// (tomaslarran.github.io) y la nueva (panel.metanoiasme.com). En vez de tocar el CORS de cada función,
// envuelve su handler: si la respuesta trae el origen viejo y el pedido vino de un origen permitido,
// se responde con ese origen. Las respuestas con "*" u otro origen no se tocan. Idempotente.
// Uso: deno run -A tools/cambio_dominio_cors.ts
const BASE = new URL("../supabase/functions/", import.meta.url);
const MARCA = "_conOrigenPanel";
const HELPER = `
// Orígenes del panel que pueden llamar a esta función: la dirección vieja y la nueva conviven durante el
// cambio de dominio. Se cambia sin redeployar con el secret ORIGENES_PERMITIDOS (lista separada por comas).
const ORIGENES_PANEL = (Deno.env.get("ORIGENES_PERMITIDOS") ?? "https://tomaslarran.github.io,https://panel.metanoiasme.com").split(",").map((s) => s.trim()).filter(Boolean);
// deno-lint-ignore no-explicit-any
function ${MARCA}(h: (req: Request, info?: any) => Response | Promise<Response>) {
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
`;
const STD = 'import { serve } from "https://deno.land/std@0.168.0/http/server.ts";';
const cambiadas: string[] = [], saltadas: string[] = [];
for await (const e of Deno.readDir(BASE)) {
  if (!e.isDirectory) continue;
  const f = new URL(e.name + "/index.ts", BASE);
  let t: string;
  try { t = await Deno.readTextFile(f); } catch { continue; }
  if (!t.includes('"Access-Control-Allow-Origin": "https://tomaslarran.github.io"')) continue;
  if (t.includes(MARCA)) { saltadas.push(e.name + " (ya convertida)"); continue; }
  const lineas = t.split("\n");
  // el helper va después del último import
  let ultImport = -1;
  lineas.forEach((l, i) => { if (/^import /.test(l)) ultImport = i; });
  if (t.includes(STD)) {
    if ((t.match(/\bserve\(/g) || []).length !== 1) { saltadas.push(e.name + " (serve más de una vez)"); continue; }
    t = t.replace(STD, 'import { serve as _serveStd } from "https://deno.land/std@0.168.0/http/server.ts";');
    const ls = t.split("\n");
    ls.splice(ultImport + 1, 0, HELPER + "// deno-lint-ignore no-explicit-any\nconst serve = (h: (req: Request) => Response | Promise<Response>) => _serveStd(" + MARCA + "(h as any));");
    t = ls.join("\n");
  } else if ((t.match(/Deno\.serve\(/g) || []).length === 1) {
    t = t.replace("Deno.serve(", "_servirPanel(");
    const ls = t.split("\n");
    ls.splice(ultImport + 1, 0, HELPER + "// deno-lint-ignore no-explicit-any\nconst _servirPanel = (h: (req: Request) => Response | Promise<Response>) => Deno.serve(" + MARCA + "(h as any));");
    t = ls.join("\n");
  } else { saltadas.push(e.name + " (forma de serve no reconocida)"); continue; }
  await Deno.writeTextFile(f, t);
  cambiadas.push(e.name);
}
// Links de los mails de Auth (invitación y recuperar contraseña): secret PANEL_URL, con la dirección actual por defecto
for (const d of ["invitar-usuario", "recuperar-password"]) {
  const f = new URL(d + "/index.ts", BASE);
  const t = await Deno.readTextFile(f);
  const a = 'const REDIRECT = "https://tomaslarran.github.io/METANOIASMX/";';
  if (t.includes(a)) await Deno.writeTextFile(f, t.replace(a, 'const REDIRECT = Deno.env.get("PANEL_URL") ?? "https://tomaslarran.github.io/METANOIASMX/"; // secret PANEL_URL: dirección del panel'));
}
cambiadas.sort();
console.log("Convertidas:", cambiadas.length, "\n" + cambiadas.join("\n"));
console.log("Saltadas:", saltadas.length, saltadas.join(" | "));
