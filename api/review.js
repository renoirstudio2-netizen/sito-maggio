/**
 * Renoir · API recensioni
 * ------------------------------------------------------------
 * POST /api/review   → salva una recensione (pubblico)
 * GET  /api/review   → elenca le recensioni (richiede header x-admin-password)
 *
 * La secret key di Supabase vive SOLO qui (env var Vercel):
 *   SUPABASE_URL
 *   SUPABASE_SECRET_KEY
 * Nessuna chiave viene mai esposta al browser.
 */

const MAX_BODY = 20000;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 6;

// rate limit best-effort in memoria (per istanza)
const hits = new Map();

function getIp(req) {
  const fwd = req.headers["x-forwarded-for"];
  if (typeof fwd === "string" && fwd.length) return fwd.split(",")[0].trim();
  return req.socket && req.socket.remoteAddress ? req.socket.remoteAddress : "unknown";
}

function rateLimited(ip) {
  const now = Date.now();
  const entry = hits.get(ip);

  if (!entry || now - entry.start > RATE_WINDOW_MS) {
    hits.set(ip, { start: now, count: 1 });
    if (hits.size > 5000) hits.clear();
    return false;
  }

  entry.count += 1;
  return entry.count > RATE_MAX;
}

function json(res, status, payload) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(payload));
}

function str(value, max) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
// La UI chiede solo sì/no: "si_con_nomi" = sì, pubblicabile.
// "si_anonima" resta accettato per compatibilità con pagine già in cache.
const PUBBLICAZIONE = ["si_con_nomi", "si_anonima", "no"];

function validate(input) {
  const errors = {};

  const nome = str(input.nome, 120);
  const email = str(input.email, 180).toLowerCase();
  const azienda = str(input.azienda, 160);
  const esperienza = str(input.esperienza, 4000);
  const criticita = str(input.criticita, 4000);
  const nps = Number(input.nps);
  const pubblicazione = PUBBLICAZIONE.indexOf(input.pubblicazione) !== -1 ? input.pubblicazione : "no";

  if (nome.length < 2) errors.nome = "Nome troppo corto";
  if (!EMAIL_RE.test(email)) errors.email = "Email non valida";
  if (azienda.length < 2) errors.azienda = "Azienda mancante";
  if (esperienza.length < 5) errors.esperienza = "Esperienza troppo corta";
  if (!Number.isInteger(nps) || nps < 1 || nps > 10) errors.nps = "Voto non valido";

  return {
    errors,
    row: {
      nome,
      email,
      azienda,
      esperienza,
      nps,
      criticita: criticita.length ? criticita : null,
      pubblicazione,
      source: "renoir.site/review",
      user_agent: str(input.user_agent, 400) || null,
      referrer: str(input.referrer, 400) || null
    }
  };
}

function supabaseHeaders() {
  const key = process.env.SUPABASE_SECRET_KEY;
  return {
    apikey: key,
    Authorization: "Bearer " + key,
    "Content-Type": "application/json"
  };
}

function supabaseBase() {
  return String(process.env.SUPABASE_URL || "").replace(/\/+$/, "");
}

module.exports = async function handler(req, res) {
  res.setHeader("X-Content-Type-Options", "nosniff");

  if (!supabaseBase() || !process.env.SUPABASE_SECRET_KEY) {
    return json(res, 503, { error: "Backend non configurato" });
  }

  if (req.method === "POST") {
    return handlePost(req, res);
  }

  if (req.method === "GET") {
    return handleGet(req, res);
  }

  res.setHeader("Allow", "GET, POST");
  return json(res, 405, { error: "Metodo non consentito" });
};


function safeEqual(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return require("crypto").timingSafeEqual(bufA, bufB);
}

async function handlePost(req, res) {
  const ip = getIp(req);

  if (rateLimited(ip)) {
    return json(res, 429, { error: "Troppe richieste. Riprova tra qualche minuto." });
  }

  let body = req.body;

  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch (err) { body = null; }
  }

  if (!body || typeof body !== "object") {
    return json(res, 400, { error: "Payload non valido" });
  }

  // Honeypot: un umano non lo vede, un bot lo compila
  if (str(body.website, 100).length > 0) {
    return json(res, 201, { ok: true });
  }

  const { errors, row } = validate(body);

  if (Object.keys(errors).length > 0) {
    return json(res, 400, { error: "Alcuni campi non sono validi", fields: errors });
  }

  if (JSON.stringify(row).length > MAX_BODY) {
    return json(res, 413, { error: "Testo troppo lungo" });
  }

  try {
    const response = await fetch(supabaseBase() + "/rest/v1/review_submissions", {
      method: "POST",
      headers: Object.assign({}, supabaseHeaders(), { Prefer: "return=minimal" }),
      body: JSON.stringify(row)
    });

    if (!response.ok) {
      const detail = await response.text();
      console.error("[review] insert fallito", response.status, detail.slice(0, 400));
      return json(res, 502, { error: "Salvataggio non riuscito" });
    }

    return json(res, 201, { ok: true });
  } catch (err) {
    console.error("[review] errore di rete", err && err.message);
    return json(res, 502, { error: "Servizio non raggiungibile" });
  }
}

async function handleGet(req, res) {
  const password = req.headers["x-admin-password"];

  if (typeof password !== "string" || password.length < 4) {
    return json(res, 401, { error: "Password richiesta" });
  }

  const base = supabaseBase();

  try {
    const cfgRes = await fetch(
      base + "/rest/v1/review_config?key=eq.admin_password&select=value",
      { headers: supabaseHeaders() }
    );

    if (!cfgRes.ok) {
      return json(res, 502, { error: "Configurazione non leggibile" });
    }

    const cfgRows = await cfgRes.json();
    const expected = cfgRows && cfgRows[0] ? cfgRows[0].value : null;

    if (!expected || !safeEqual(expected, password)) {
      return json(res, 401, { error: "Password non valida" });
    }

    const listRes = await fetch(
      base + "/rest/v1/review_submissions?select=*&order=created_at.desc&limit=1000",
      { headers: supabaseHeaders() }
    );

    if (!listRes.ok) {
      return json(res, 502, { error: "Lettura non riuscita" });
    }

    const rows = await listRes.json();
    return json(res, 200, Array.isArray(rows) ? rows : []);
  } catch (err) {
    console.error("[review] errore di rete", err && err.message);
    return json(res, 502, { error: "Servizio non raggiungibile" });
  }
}
