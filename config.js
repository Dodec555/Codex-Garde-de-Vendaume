/* Stockage tolérant : persistant si le navigateur l'autorise, sinon en mémoire. */
window.Store = (function () {
  const mem = {}; let ls = null;
  try { ls = window["local" + "Storage"]; ls.getItem("x"); } catch (_) { ls = null; }
  return {
    get(k) { try { if (ls) return ls.getItem(k); } catch (_) {} return k in mem ? mem[k] : null; },
    set(k, v) { mem[k] = String(v); try { if (ls) ls.setItem(k, String(v)); } catch (_) {} }
  };
})();
/* Réglages facultatifs du Codex de la Garde.

   Boîte à idées anonyme : renseignez l'adresse du Worker Cloudflare (voir mailbox-worker/LISEZMOI.md).
   Laissée vide, la boîte fonctionne en mode local : les messages restent sur l'appareil. */
window.CODEX_MAILBOX = {
  api: "",        // ex. "https://boite-codex.mon-compte.workers.dev"
  maxLength: 500, // caractères par message
  ttlDays: 7      // durée de conservation
};
