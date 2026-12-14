/* Boîte à idées anonyme — Cloudflare Worker + KV.
   Liaisons à créer dans Cloudflare :
     - KV namespace  : MAILBOX            (stocke les messages ; expirationTtl = 7 jours, suppression automatique)
     - Secret        : ADMIN_KEY          (clé de relève, connue du responsable seul)
     - Variable      : ALLOWED_ORIGIN     (facultatif, ex. https://pseudo.github.io — sinon « * »)
   Aucune adresse IP ni identifiant n'est enregistré avec le message : l'IP sert uniquement, sous forme
   d'empreinte, à limiter l'envoi à 1 message par minute (clé qui expire seule). */
const MAX = 500, TTL = 7 * 24 * 3600;
const ZONES = ["Barème", "Rapport", "Dossier", "Recueil des lois", "Bibliothèque impériale", "Tutoriel", "Autre"];

const cors = env => ({
  "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Vary": "Origin"
});
const json = (env, body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...cors(env) } });
const isAdmin = (req, env) => !!env.ADMIN_KEY && req.headers.get("Authorization") === "Bearer " + env.ADMIN_KEY;
async function digest(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].slice(0, 12).map(x => x.toString(16).padStart(2, "0")).join("");
}

export default {
  async fetch(req, env) {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(env) });
    const url = new URL(req.url); const path = url.pathname.replace(/\/+$/, "");

    if (path === "/messages" && req.method === "POST") {
      let b; try { b = await req.json(); } catch (_) { return json(env, { error: "Requête invalide" }, 400); }
      const text = typeof b.text === "string" ? b.text.trim() : "";
      if (!text) return json(env, { error: "Message vide" }, 400);
      if ([...text].length > MAX) return json(env, { error: `${MAX} caractères au maximum` }, 400);
      const zone = ZONES.includes(b.zone) ? b.zone : "Autre";
      const ip = req.headers.get("CF-Connecting-IP") || "?";
      const rl = "rl:" + await digest(ip);
      if (await env.MAILBOX.get(rl)) return json(env, { error: "Un message par minute, merci de patienter" }, 429);
      await env.MAILBOX.put(rl, "1", { expirationTtl: 60 });
      const t = Date.now(), id = t + "-" + crypto.randomUUID().slice(0, 8);
      await env.MAILBOX.put("m:" + id, JSON.stringify({ id, t, zone, text }), { expirationTtl: TTL });
      return json(env, { ok: true }, 201);
    }

    if (path === "/messages" && req.method === "GET") {
      if (!isAdmin(req, env)) return json(env, { error: "Clé de relève refusée" }, 401);
      const out = []; let cursor;
      do {
        const page = await env.MAILBOX.list({ prefix: "m:", cursor });
        for (const k of page.keys) { const v = await env.MAILBOX.get(k.name); if (v) { try { out.push(JSON.parse(v)); } catch (_) {} } }
        cursor = page.list_complete ? undefined : page.cursor;
      } while (cursor);
      return json(env, { messages: out });
    }

    const del = path.match(/^\/messages\/(.+)$/);
    if (del && req.method === "DELETE") {
      if (!isAdmin(req, env)) return json(env, { error: "Clé de relève refusée" }, 401);
      await env.MAILBOX.delete("m:" + decodeURIComponent(del[1]));
      return json(env, { ok: true });
    }
    return json(env, { error: "Introuvable" }, 404);
  }
};
