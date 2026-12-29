// NUVETH · Worker de Cloudflare Pages (proyecto "nuveth").
// Sirve los archivos de public/ desde el repo de GitHub y guarda un contador
// de visitas y clicks en D1 (sin cookies ni datos personales).
//
// Bindings del proyecto:  DB (D1)  ·  STATS_KEY (secreto para ver /estadisticas)

const ORIGIN = "https://raw.githubusercontent.com/pepevega/vegalab/main/public";
const V = "3";
const TYPES = {
  html: "text/html; charset=utf-8", css: "text/css; charset=utf-8", js: "text/javascript; charset=utf-8",
  json: "application/json; charset=utf-8", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg",
  jpeg: "image/jpeg", webp: "image/webp", ico: "image/x-icon", woff2: "font/woff2",
  vcf: "text/vcard; charset=utf-8", mp4: "video/mp4", txt: "text/plain; charset=utf-8", webmanifest: "application/manifest+json",
};
// Solo se cuentan estos eventos
const EVENT = /^(visita|persona|contacto|voltear|seccion:[a-z]{2,20}|nav:[a-z]{2,20}|chip:[a-z0-9]{2,20}|filtro:[a-z0-9]{2,20}|whatsapp:[a-z]{2,20}|proyecto:[a-z0-9-]{2,40})$/;
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp\/|headless/i;

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
});

async function ensureTable(db) {
  await db.prepare("CREATE TABLE IF NOT EXISTS ev (day TEXT NOT NULL, name TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, name))").run();
}

async function hit(req, env) {
  if (!env.DB) return new Response(null, { status: 204 });
  if (BOT.test(req.headers.get("user-agent") || "")) return new Response(null, { status: 204 });
  const len = Number(req.headers.get("content-length") || 0);
  if (len > 200) return new Response(null, { status: 413 });
  let name = "";
  try { name = String((await req.json()).e || ""); } catch (_) {}
  if (!EVENT.test(name)) return new Response(null, { status: 204 });
  const q = "INSERT INTO ev (day, name, n) VALUES (?1, ?2, 1) ON CONFLICT(day, name) DO UPDATE SET n = n + 1";
  try { await env.DB.prepare(q).bind(today(), name).run(); }
  catch (e) { await ensureTable(env.DB); await env.DB.prepare(q).bind(today(), name).run(); }
  return new Response(null, { status: 204 });
}

function sameKey(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function stats(req, env, url) {
  const key = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!sameKey(key, env.STATS_KEY || "")) return json({ error: "clave" }, 401);
  if (!env.DB) return json({ rows: [] });
  const days = Math.min(365, Math.max(1, parseInt(url.searchParams.get("days") || "30", 10) || 30));
  const from = new Date(Date.now() - (days - 1) * 864e5).toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
  try {
    const { results } = await env.DB.prepare("SELECT day, name, n FROM ev WHERE day >= ?1 ORDER BY day").bind(from).all();
    return json({ from, to: today(), rows: results });
  } catch (e) { await ensureTable(env.DB); return json({ from, to: today(), rows: [] }); }
}

// Videos: Safari en iPhone necesita respuestas por rangos (206)
async function video(req, up) {
  const buf = await up.arrayBuffer();
  const size = buf.byteLength;
  const base = { "content-type": "video/mp4", "accept-ranges": "bytes", "cache-control": "public, max-age=604800", "x-content-type-options": "nosniff" };
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get("range") || "");
  if (!m) return new Response(req.method === "HEAD" ? null : buf, { status: 200, headers: { ...base, "content-length": String(size) } });
  let start = m[1] === "" ? Math.max(0, size - Number(m[2])) : Number(m[1]);
  let end = m[1] !== "" && m[2] !== "" ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start >= size || start > end) return new Response(null, { status: 416, headers: { ...base, "content-range": "bytes */" + size } });
  return new Response(req.method === "HEAD" ? null : buf.slice(start, end + 1), { status: 206, headers: { ...base, "content-range": "bytes " + start + "-" + end + "/" + size, "content-length": String(end - start + 1) } });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/api/e") return req.method === "POST" ? hit(req, env) : new Response(null, { status: 405 });
    if (url.pathname === "/api/stats") return req.method === "GET" ? stats(req, env, url) : new Response(null, { status: 405 });
    if (req.method !== "GET" && req.method !== "HEAD") return new Response("Method not allowed", { status: 405 });

    let path = decodeURIComponent(url.pathname);
    if (path === "/estadisticas" || path === "/estadisticas/") path = "/estadisticas.html";
    if (path.endsWith("/")) path += "index.html";
    if (path.split("/").some(s => s.startsWith("."))) return new Response("Not found", { status: 404 });
    let ext = (path.match(/\.([a-z0-9]+)$/) || [])[1];
    if (!ext) { path = "/index.html"; ext = "html"; }
    const type = TYPES[ext];
    if (!type) return new Response("Not found", { status: 404 });

    let up;
    for (let i = 0; i < 3; i++) {
      try {
        up = await fetch(ORIGIN + encodeURI(path) + "?v=" + V, { cf: { cacheTtl: ext === "woff2" || ext === "mp4" ? 86400 : 300, cacheEverything: true } });
        if (up.ok || up.status === 404) break;
      } catch (_) {}
    }
    if (!up || !up.ok) return new Response("Not found", { status: 404 });

    if (ext === "mp4") return video(req, up);

    const h = new Headers({ "content-type": type, "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin" });
    h.set("cache-control", ext === "html" || ext === "json" ? "public, max-age=60" : ext === "woff2" ? "public, max-age=604800" : "public, max-age=600");
    if (ext === "vcf") h.set("content-disposition", 'attachment; filename="contacto.vcf"');
    if (path === "/estadisticas.html") { h.set("x-robots-tag", "noindex, nofollow"); h.set("cache-control", "no-store"); }
    return new Response(req.method === "HEAD" ? null : up.body, { status: 200, headers: h });
  },
};
