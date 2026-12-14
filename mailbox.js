/* Boîte à idées anonyme.
   - Messages de 500 caractères maximum, conservés 7 jours puis supprimés.
   - Si config.js renseigne CODEX_MAILBOX.api (Cloudflare Worker, voir mailbox-worker/), les messages sont
     envoyés au serveur et seul le responsable (clé de relève) peut les lire.
   - Sans serveur configuré, la boîte fonctionne en mode local : messages gardés sur cet appareil seulement. */
(() => {
  "use strict";
  const K = window.Codex = window.Codex || {}; K.views = K.views || {};
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => (s == null ? "" : String(s)).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const CFG = Object.assign({ api: "", maxLength: 500, ttlDays: 7 }, window.CODEX_MAILBOX || {});
  const TTL = CFG.ttlDays * 86400000, MAX = CFG.maxLength;
  const ZONES = ["Barème", "Rapport", "Dossier", "Recueil des lois", "Bibliothèque impériale", "Tutoriel", "Autre"];
  const LS = "codex.boite";
  const remote = !!CFG.api;
  let KEY = ""; try { KEY = Store.get("codex.boite.cle") || ""; } catch (_) {}

  const localLoad = () => { try { return (JSON.parse(Store.get(LS)) || []).filter(m => m.t + TTL > Date.now()); } catch (_) { return []; } };
  const localSave = l => { try { Store.set(LS, JSON.stringify(l)); } catch (_) {} };
  const left = t => { const ms = t + TTL - Date.now(); const d = Math.floor(ms / 86400000), h = Math.floor((ms % 86400000) / 3600000); return d > 0 ? `${d} j ${h} h` : `${Math.max(h, 0)} h`; };
  const fmt = t => new Date(t).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const api = (path, opt = {}) => fetch(CFG.api.replace(/\/$/, "") + path, opt).then(async r => {
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "Erreur " + r.status); return j; });

  function render() {
    const host = $("#boite-root"); if (!host) return;
    host.innerHTML = `
      <div class="view-head"><div><h1>Boîte à idées</h1>
        <p class="lede">Proposez une amélioration de l'outil, de façon totalement anonyme : aucun nom, aucune adresse n'est demandée. Les messages sont supprimés automatiquement au bout de ${CFG.ttlDays} jours.</p></div></div>
      ${remote ? "" : `<div class="notice" role="note"><strong>Mode local.</strong> Aucun serveur n'est relié à cette boîte : les messages restent sur cet appareil et ne sont pas transmis. Voir « mailbox-worker » dans les fichiers du site pour l'activer.</div>`}
      <div class="boite-grid">
        <form id="boite-form" class="boite-form" autocomplete="off" novalidate>
          <label>Concerne
            <select name="zone">${ZONES.map(z => `<option>${z}</option>`).join("")}</select></label>
          <label>Votre idée
            <textarea name="text" rows="7" maxlength="${MAX}" placeholder="Ex. : Ajouter un filtre par lieu dans le barème…" required></textarea></label>
          <label class="hp" aria-hidden="true">Ne pas remplir<input type="text" name="site" tabindex="-1" autocomplete="off"></label>
          <div class="boite-foot"><span class="count" id="boite-count" aria-live="polite">0 / ${MAX}</span>
            <button class="btn btn-primary" type="submit" id="boite-send">Déposer dans la boîte</button></div>
          <p class="copy-msg" id="boite-msg" role="status" aria-live="polite"></p>
        </form>
        <aside class="boite-side">
          <h2>Comment ça marche</h2>
          <ul class="plain">
            <li>Aucun identifiant n'est enregistré avec le message.</li>
            <li>${MAX} caractères au plus par message.</li>
            <li>Suppression automatique après ${CFG.ttlDays} jours.</li>
            <li>Seul le responsable de l'outil peut relire la boîte.</li>
          </ul>
        </aside>
      </div>
      <section class="releve" id="releve">
        <details ${remote ? "" : "open"}>
          <summary>Relever la boîte <span class="g-sub">(réservé au responsable)</span></summary>
          ${remote ? `<form id="releve-form" class="releve-form"><label>Clé de relève<input type="password" id="releve-key" autocomplete="off" value="${esc(KEY)}"></label><button class="btn" type="submit">Relever</button></form>` : ""}
          <p class="copy-msg" id="releve-msg" role="status"></p>
          <ul class="messages" id="messages"></ul>
        </details>
      </section>`;
    const f = $("#boite-form"), ta = f.text, cnt = $("#boite-count");
    const upd = () => { cnt.textContent = `${ta.value.length} / ${MAX}`; cnt.classList.toggle("is-warn", ta.value.length > MAX - 40); };
    ta.addEventListener("input", upd);
    f.addEventListener("submit", async e => {
      e.preventDefault(); const msg = $("#boite-msg"), btn = $("#boite-send");
      const text = ta.value.trim();
      if (f.site.value) return; // piège anti-robot
      if (!text) { msg.textContent = "Écrivez un message avant de l'envoyer."; return; }
      if (text.length > MAX) { msg.textContent = `Message trop long : ${MAX} caractères au maximum.`; return; }
      btn.disabled = true; msg.textContent = "Envoi…";
      try {
        if (remote) await api("/messages", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ zone: f.zone.value, text }) });
        else { const l = localLoad(); l.unshift({ id: Date.now() + "-" + Math.random().toString(36).slice(2, 7), t: Date.now(), zone: f.zone.value, text }); localSave(l); }
        ta.value = ""; upd(); msg.textContent = "Merci, votre idée a bien été déposée de façon anonyme.";
        if (!remote) list(localLoad());
      } catch (err) { msg.textContent = "Envoi impossible : " + (err.message || "réessayez plus tard") + "."; }
      btn.disabled = false;
    });
    if (remote) {
      $("#releve-form").addEventListener("submit", async e => {
        e.preventDefault(); KEY = $("#releve-key").value.trim(); try { Store.set("codex.boite.cle", KEY); } catch (_) {}
        const m = $("#releve-msg"); m.textContent = "Relève en cours…";
        try { const j = await api("/messages", { headers: { Authorization: "Bearer " + KEY } }); list(j.messages || []); m.textContent = ""; }
        catch (err) { m.textContent = "Relève impossible : " + (err.message || "clé refusée") + "."; list([]); }
      });
    } else list(localLoad());
  }
  function list(items) {
    const ul = $("#messages"); if (!ul) return;
    items = items.slice().sort((a, b) => b.t - a.t);
    ul.innerHTML = items.length ? items.map(m => `<li class="msg" data-id="${esc(m.id)}">
      <div class="msg-meta"><span class="tag">${esc(m.zone)}</span><span>${fmt(m.t)}</span><span>Expire dans ${left(m.t)}</span>
        <button class="btn btn-ghost sm" type="button" data-del="${esc(m.id)}">Supprimer</button></div>
      <p>${esc(m.text)}</p></li>`).join("") : `<li class="empty-small">La boîte est vide.</li>`;
    ul.onclick = async e => {
      const b = e.target.closest("[data-del]"); if (!b) return;
      try {
        if (remote) await api("/messages/" + encodeURIComponent(b.dataset.del), { method: "DELETE", headers: { Authorization: "Bearer " + KEY } });
        else localSave(localLoad().filter(x => x.id !== b.dataset.del));
        list(items.filter(x => x.id !== b.dataset.del));
      } catch (err) { $("#releve-msg").textContent = "Suppression impossible : " + err.message; }
    };
  }
  K.views.boite = { show() { render(); } };
})();
