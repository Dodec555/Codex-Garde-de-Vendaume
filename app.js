(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const LAWS = window.LAWS, INF = window.INFRACTIONS, DOM = window.DOMAINES;
  const K = window.Codex = window.Codex || {};
  K.views = K.views || {};

  /* ---------- Helpers ---------- */
  const norm = s => (s || "").toString().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’']/g, " ");
  const esc = s => (s || "").toString().replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const nf = n => n.toLocaleString("fr-FR").replace(/\u202f|\u00a0/g, " ");
  const plural = (n, s, p) => n > 1 ? p : s;
  const CAT = { contravention: "Contravention", delit: "Délit", crime: "Crime" };
  const catLabel = c => CAT[c] || c;
  const CAT_ORDER = { contravention: 0, delit: 1, crime: 2 };

  // Article index
  const ART = {};
  LAWS.forEach(law => law.sections.forEach(sec => sec.articles.forEach(a => {
    ART[a.id] = { ...a, law, sec };
  })));
  const artText = a => a.paras.map(p => typeof p === "string" ? p : "• " + p.li).join(" ");
  const refLabel = id => { const a = ART[id]; if (!a) return id; return a.law.doc === "fiche" ? `Fiche de poche, ${a.num}` : `Codex, ${a.num}`; };

  // Infractions linked to an article
  const INF_BY_ART = {};
  INF.forEach(i => i.refs.forEach(r => (INF_BY_ART[r] = INF_BY_ART[r] || []).push(i)));
  K.ART = ART; K.INF_BY_ART = INF_BY_ART; K.INF = INF; K.catLabel = catLabel; K.toast = (m) => toast(m);

  // Search haystack for infractions
  INF.forEach(i => {
    i._hay = norm([i.nom, i.keys, i.qualif, (i.notes || []).join(" "), (i.mesures || []).join(" "), DOM[i.dom],
      catLabel(i.cat), i.base, i.refs.map(r => ART[r] ? ART[r].titre + " " + ART[r].law.titre : "").join(" ")].join(" "));
    i._name = norm(i.nom + " " + i.keys);
  });

  const rng = (v, unit) => v == null ? null : typeof v === "number" ? `${nf(v)}${unit}` : `${nf(v.min)} à ${nf(v.max)}${unit}`;
  const fmtAmende = a => rng(a, " septims");
  const fmtHeures = h => rng(h, " h");
  const DEFERE = "Rétention 24 h + déféré au magistrat";
  const SAISIE_EQ = "Saisie de biens de valeur équivalente";
  const procOf = i => i.proc || DEFERE;
  function sanctionHTML(i) {
    let html;
    if (i.deferre) html = `<span class="s-special">${esc(procOf(i))}</span>`;
    else {
      const a = fmtAmende(i.amende), h = fmtHeures(i.heures);
      html = [a && `<span class="s-amende">${a}</span>`, h && `<span class="s-prison">${h} corvée / prison</span>`,
        i.cat === "contravention" && `<span class="s-prison">saisie équivalente</span>`]
        .filter(Boolean).join(` <em class="s-op">ou</em> `);
    }
    (i.mesures || []).forEach(m => { html += ` <em class="s-op">+</em> <span class="s-mesure">${esc(m)}</span>`; });
    return html;
  }
  function sanctionText(i) {
    let t = i.deferre ? procOf(i) : [fmtAmende(i.amende) && `Amende de ${fmtAmende(i.amende)}`, fmtHeures(i.heures) && `${fmtHeures(i.heures)} de corvée`, fmtHeures(i.heures) && `${fmtHeures(i.heures)} d'emprisonnement`, i.cat === "contravention" && SAISIE_EQ.toLowerCase()].filter(Boolean).join(" OU ");
    (i.mesures || []).forEach(m => t += " + " + m.charAt(0).toLowerCase() + m.slice(1));
    return t;
  }

  function toast(msg) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 2200);
  }

  /* ---------- Theme ---------- */
  const root = document.documentElement;
  let savedTheme = null;
  try { savedTheme = Store.get("codex.theme"); } catch (_) {}
  if (savedTheme) root.dataset.theme = savedTheme;
  else if (window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches) root.dataset.theme = "dark";
  $("#theme-toggle").addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    try { Store.set("codex.theme", root.dataset.theme); } catch (_) {}
  });

  /* ---------- Barème ---------- */
  const state = { q: "", cat: "all", dom: "all", open: null };
  const domSel = $("#dom-select");
  domSel.innerHTML = `<option value="all">Tous les domaines</option>` +
    Object.entries(DOM).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join("");

  function score(i, tokens) {
    if (!tokens.length) return 1;
    let s = 0;
    for (const t of tokens) {
      if (i._name.includes(t)) s += 3;
      else if (i._hay.includes(t)) s += 1;
      else return 0;
    }
    return s;
  }
  function renderBareme() {
    const tokens = norm(state.q).split(/\s+/).filter(t => t.length > 1);
    let list = INF.filter(i => (state.cat === "all" || i.cat === state.cat) && (state.dom === "all" || i.dom === state.dom))
      .map(i => ({ i, s: score(i, tokens) })).filter(x => x.s > 0);
    if (tokens.length) list.sort((a, b) => b.s - a.s);
    else list.sort((a, b) => CAT_ORDER[a.i.cat] - CAT_ORDER[b.i.cat]);

    $("#result-count").textContent = `${list.length} ${plural(list.length, "infraction", "infractions")}` +
      (tokens.length ? ` pour « ${state.q.trim()} »` : "");
    const ul = $("#inf-list");
    if (!list.length) {
      ul.innerHTML = `<li class="empty"><p><strong>Aucune infraction ne correspond.</strong></p><p>Essayez un mot plus simple (ex. « vol », « arme », « magie ») ou cherchez dans le <a href="#/recueil">recueil des lois</a>.</p></li>`;
      return;
    }
    ul.innerHTML = list.map(({ i }) => infRow(i)).join("");
  }
  function infRow(i) {
    const open = state.open === i.id;
    const inD = dossier.some(d => d.id === i.id);
    return `<li class="inf ${open ? "is-open" : ""}" id="inf-${i.id}">
      <button class="inf-head" type="button" aria-expanded="${open}" data-open="${i.id}">
        <span class="pill pill-${i.cat}">${catLabel(i.cat)}</span>
        <span class="inf-name">${esc(i.nom)}</span>
        <span class="inf-sanction">${sanctionHTML(i)}</span>
        <span class="inf-dom">${esc(DOM[i.dom])}</span>
        <svg class="chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      ${open ? infDetail(i, inD) : ""}
    </li>`;
  }
  function infDetail(i, inD) {
    const refs = i.refs.map(r => ART[r]).filter(Boolean);
    return `<div class="inf-body">
      <dl class="facts">
        <div><dt>Catégorie</dt><dd>${catLabel(i.cat)}</dd></div>
        <div><dt>Sanction</dt><dd>${esc(sanctionText(i))}</dd></div>
        <div><dt>Fondement légal</dt><dd>${K.linkify ? K.linkify(i.base) : esc(i.base)}</dd></div>
        <div><dt>Procédure</dt><dd>${i.procInfo ? esc(i.procInfo) : i.deferre ? "Arrestation, rétention conservatoire (24 h max) et présentation au magistrat" : i.cat === "contravention" ? "Sanction directe par la Garde : amende OU saisie de biens de valeur équivalente (ni prison ni corvée) ; rétention 24 h en cas de refus ou de contestation" : "Sanction directe par la Garde (formule tri-partite) ; rétention 24 h en cas de refus ou de contestation"}</dd></div>
      </dl>
      ${i.notes && i.notes.length ? `<ul class="notes">${i.notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
      ${refs.length ? `<div class="refs"><h4>Textes applicables</h4>${refs.map(a => `
        <blockquote class="ref">
          <a class="ref-title" href="#/recueil/${a.law.doc}/${a.id}">${esc(a.law.doc === "fiche" ? "Fiche de poche" : "Grand Codex")} — ${esc(a.num)} · ${esc(a.titre)}</a>
          <p>${esc(artText(a))}</p>
        </blockquote>`).join("")}</div>` : ""}
      <div class="inf-actions">
        <button type="button" class="btn ${inD ? "btn-ghost" : "btn-primary"}" data-add="${i.id}">${inD ? "Retirer du dossier" : "Ajouter au dossier"}</button>
      </div>
    </div>`;
  }

  $("#q").addEventListener("input", e => { state.q = e.target.value; state.open = null; renderBareme(); });
  $("#cat-chips").addEventListener("click", e => {
    const b = e.target.closest("[data-cat]"); if (!b) return;
    state.cat = b.dataset.cat;
    $$("#cat-chips .chip").forEach(c => c.classList.toggle("is-on", c === b));
    renderBareme();
  });
  domSel.addEventListener("change", e => { state.dom = e.target.value; renderBareme(); });
  $("#inf-list").addEventListener("click", e => {
    const add = e.target.closest("[data-add]");
    if (add) { toggleDossier(add.dataset.add); renderBareme(); return; }
    const o = e.target.closest("[data-open]");
    if (o) { state.open = state.open === o.dataset.open ? null : o.dataset.open; renderBareme(); }
  });
  document.addEventListener("keydown", e => {
    if (e.key === "/" && !/input|textarea|select/i.test(document.activeElement.tagName)) {
      e.preventDefault();
      const lib = /^#\/(recueil|biblio)/.test(location.hash) && $("#view-" + location.hash.split("/")[1] + " .lib-q");
      if (lib) lib.focus(); else { location.hash = "#/bareme"; $("#q").focus(); }
    }
  });

  /* ---------- Dossier ---------- */
  let dossier = [];
  let dossierSummary = { mesures: "", nom: "", lieu: "" };
  const lo = v => v == null ? 0 : typeof v === "number" ? v : v.min;
  const hi = v => v == null ? 0 : typeof v === "number" ? v : v.max;
  const MODES = { amende: "Amende", corvee: "Corvée", prison: "Prison" };
  const MODES_C = { amende: "Amende", saisie: "Saisie équivalente" };
  const modesOf = i => i.cat === "contravention" ? MODES_C : MODES;
  function toggleDossier(id) {
    const idx = dossier.findIndex(d => d.id === id);
    const i = INF.find(x => x.id === id);
    if (idx >= 0) { dossier.splice(idx, 1); toast("Retiré du dossier"); }
    else {
      dossier.push({ id, choix: i.deferre ? "deferre" : "amende", amende: lo(i.amende), heures: lo(i.heures) });
      toast("Ajouté au dossier");
    }
    renderDossier();
  }
  function lineValues(d) {
    const i = INF.find(x => x.id === d.id);
    const v = { i, amende: 0, corvee: 0, prison: 0, saisie: 0, deferre: !!i.deferre };
    if (!i.deferre) {
      if (d.choix === "amende") v.amende = d.amende;
      else if (d.choix === "saisie") v.saisie = d.amende;
      else if (d.choix === "corvee") v.corvee = d.heures;
      else v.prison = d.heures;
    }
    return v;
  }
  const retenuText = v => v.deferre ? procOf(v.i) : v.amende ? `amende de ${nf(v.amende)} septims` : v.saisie ? `saisie de biens d'une valeur de ${nf(v.saisie)} septims` : v.corvee ? `${nf(v.corvee)} h de corvée` : `${nf(v.prison)} h d'emprisonnement`;
  // Non-cumul (Fiche de poche, Répertoire unifié) : seule la sanction du rang le plus élevé est notifiée et perçue.
  function retenue(lines) {
    if (!lines.length) return null;
    const top = Math.max(...lines.map(v => CAT_ORDER[v.i.cat]));
    const tops = lines.filter(v => CAT_ORDER[v.i.cat] === top);
    const proc = tops.find(v => v.deferre) || lines.find(v => v.deferre);
    if (proc) return { v: proc, procs: [...new Set(lines.filter(v => v.deferre).map(v => procOf(v.i)))] };
    const weight = v => v.amende + v.saisie + (v.corvee + v.prison) * 250;
    return { v: tops.slice().sort((a, b) => weight(b) - weight(a))[0], procs: [] };
  }
  function renderDossier() {
    const cnt = $("#dossier-count");
    cnt.hidden = !dossier.length; cnt.textContent = dossier.length;
    $("#dossier-empty").hidden = !!dossier.length;
    $("#total-card").classList.toggle("is-empty", !dossier.length);
    const ul = $("#dossier-list");
    ul.innerHTML = dossier.map((d, k) => {
      const i = INF.find(x => x.id === d.id);
      let ctrl = "";
      if (!i.deferre) {
        ctrl += `<div class="seg" role="radiogroup" aria-label="Option choisie par le prévenu">${Object.entries(modesOf(i)).map(([m, lab]) =>
          `<button type="button" class="${d.choix === m ? "is-on" : ""}" data-choix="${m}" data-k="${k}">${lab}</button>`).join("")}</div>`;
        if ((d.choix === "amende" || d.choix === "saisie") && typeof i.amende === "object")
          ctrl += `<label class="range-in">Montant retenu (${nf(i.amende.min)} – ${nf(i.amende.max)})
            <input type="number" min="${i.amende.min}" max="${i.amende.max}" step="50" value="${d.amende}" data-amende="${k}"> septims</label>`;
        if ((d.choix === "corvee" || d.choix === "prison") && typeof i.heures === "object")
          ctrl += `<label class="range-in">Durée retenue (${i.heures.min} – ${i.heures.max} h)
            <input type="number" min="${i.heures.min}" max="${i.heures.max}" step="1" value="${d.heures}" data-heures="${k}"> h</label>`;
      } else ctrl = `<p class="d-deferre">${i.procInfo ? esc(i.procInfo) + "." : "Pas de sanction directe : placement en rétention conservatoire et présentation au magistrat."}</p>`;
      return `<li class="d-item">
        <div class="d-top">
          <span class="pill pill-${i.cat}">${catLabel(i.cat)}</span>
          <span class="d-name">${esc(i.nom)}</span>
          <button type="button" class="icon-btn sm" data-remove="${d.id}" aria-label="Retirer">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>
          </button>
        </div>
        <p class="d-sanction">${sanctionHTML(i)}</p>
        <div class="d-ctrl">${ctrl}</div>
      </li>`;
    }).join("");
    renderTotal();
  }
  function renderTotal() {
    const mesures = [], lines = [];
    dossier.forEach(d => {
      const v = lineValues(d);
      (v.i.mesures || []).forEach(m => { if (!mesures.includes(m)) mesures.push(m); });
      lines.push(v);
    });
    const noble = $("#d-noble").value;
    const n = c => lines.filter(v => v.i.cat === c).length;
    const nc = n("contravention"), nd = n("delit"), ncr = n("crime");
    const R = retenue(lines);
    const eteint = noble === "noble-isole" && lines.length === 1 && !lines[0].deferre && lines[0].i.cat !== "crime";
    const nobleRecid = noble === "noble-recidive" && !lines.some(v => v.i.cat === "crime" && v.i.sang);
    let sancLabel = "—", sancOut = "";
    if (R) {
      if (eteint) { sancLabel = "Éteinte de plein droit (noble, infraction isolée sous 7 jours)"; sancOut = "aucune poursuite — infraction isolée d'un noble sous 7 jours, éteinte de plein droit (De Re Nobilitatis, Art. 13)"; }
      else if (R.procs.length) { sancLabel = R.procs.join(" + "); sancOut = R.procs.map(p => p.charAt(0).toLowerCase() + p.slice(1)).join(" + "); }
      else { sancLabel = retenuText(R.v); sancLabel = sancLabel.charAt(0).toUpperCase() + sancLabel.slice(1); sancOut = retenuText(R.v); }
    }
    const nobleWarn = nobleRecid && R && !eteint && !R.procs.length && !(R.v.amende) ?
      `<p class="tl-hint tl-warn">Noble en récidive sous 7 jours : l'amende doit lui être proposée en priorité (De Re Nobilitatis, Art. 13).</p>` : "";
    const nobleIsoWarn = noble === "noble-isole" && !eteint && lines.length > 1 && !lines.some(v => v.i.cat === "crime") ?
      `<p class="tl-hint tl-warn">Plusieurs infractions relevées : l'extinction de plein droit ne vaut que pour une infraction isolée sous 7 jours.</p>` : "";
    $("#total-lines").innerHTML = !dossier.length ? `<p class="muted">Ajoutez des infractions pour calculer la sanction.</p>` : `
      ${R.procs.length && !eteint ? `<div class="tl tl-alert"><span>Procédure</span><strong>${esc(sancLabel)}</strong></div>` : `<div class="tl"><span>Sanction retenue</span><strong>${esc(sancLabel)}</strong></div>`}
      ${R && !eteint ? `<div class="tl"><span>Infraction retenue</span><strong>${esc(R.v.i.nom)}</strong></div>` : ""}
      <div class="tl"><span>Qualification</span><strong>${[nc && `${nc} ${plural(nc, "contravention", "contraventions")}`, nd && `${nd} ${plural(nd, "délit", "délits")}`, ncr && `${ncr} ${plural(ncr, "crime", "crimes")}`].filter(Boolean).join(" · ")}</strong></div>
      ${mesures.length && !eteint ? `<div class="tl tl-col"><span>Mesures</span><ul>${mesures.map(m => `<li>${esc(m)}</li>`).join("")}</ul></div>` : ""}
      ${nobleWarn}${nobleIsoWarn}
      <p class="tl-hint">Non-cumul : seule la sanction du rang le plus élevé est notifiée et perçue. En cas de refus d'exécution, de contestation ou de rébellion : rétention conservatoire 24 h max.</p>`;

    const nom = $("#d-nom").value.trim(), lieu = $("#d-lieu").value.trim();
    const out = [];
    if (nom) out.push(`Contrevenant : ${nom}${noble !== "roturier" ? " (noble)" : ""}`);
    if (lieu) out.push(`Lieu : ${lieu}`);
    const infLines = lines.map(v => `- [${catLabel(v.i.cat)}] ${v.i.nom} (${v.i.base})`);
    if (dossier.length) {
      if (out.length) out.push("");
      out.push("## Infractions relevées", ...infLines, "", "## Sanction (non-cumul : rang le plus élevé)");
      out.push(`Sanction notifiée : ${sancOut}`);
      if (R && !eteint) out.push(`Infraction retenue : ${R.v.i.nom}`);
      if (mesures.length && !eteint) out.push(`Mesures : ${mesures.join(" ; ")}`);
    }
    $("#recap").textContent = out.join("\n") || "Le récapitulatif apparaîtra ici.";
    const m = [];
    if (dossier.length) {
      m.push("Infractions relevées :", ...infLines);
      m.push(`Sanction appliquée (non-cumul) : ${sancOut || "à fixer"}`);
      if (mesures.length && !eteint) m.push(`Mesures complémentaires : ${mesures.join(" ; ")}`);
    }
    dossierSummary = { mesures: m.join("\n"), nom, lieu };
  }
  $("#dossier-list").addEventListener("click", e => {
    const r = e.target.closest("[data-remove]"); if (r) { toggleDossier(r.dataset.remove); return; }
    const c = e.target.closest("[data-choix]");
    if (c) { dossier[+c.dataset.k].choix = c.dataset.choix; renderDossier(); }
  });
  $("#dossier-list").addEventListener("input", e => {
    const t = e.target;
    const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, isNaN(v) ? lo : v));
    if (t.dataset.amende != null) dossier[+t.dataset.amende].amende = clamp(parseFloat(t.value), +t.min, +t.max);
    if (t.dataset.heures != null) dossier[+t.dataset.heures].heures = clamp(parseFloat(t.value), +t.min, +t.max);
    renderTotal();
  });
  ["#d-nom", "#d-lieu", "#d-noble"].forEach(s => $(s).addEventListener("input", renderTotal));
  $("#d-noble").addEventListener("change", renderTotal);
  $("#clear-dossier").addEventListener("click", () => { dossier = []; renderDossier(); toast("Dossier vidé"); });
  $("#copy-recap").addEventListener("click", async () => {
    const txt = $("#recap").textContent;
    let ok = false;
    try { await navigator.clipboard.writeText(txt); ok = true; } catch (_) {
      const ta = document.createElement("textarea"); ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand("copy"); } catch (_) { ok = false; }
      ta.remove();
    }
    $("#copy-msg").textContent = ok ? "Copié. Collez-le dans la rubrique « Mesures prises » de votre rapport." : "Copie impossible : sélectionnez le texte manuellement.";
  });

  /* ---------- Rapport (modèle du générateur PowerShell) ---------- */
  const rForm = $("#rapport-form");
  const pad = n => String(n).padStart(2, "0");
  const nowStr = () => { const d = new Date(); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  $("#r-date").value = nowStr();
  const SECTIONS = [["resume", "Résumé"], ["personnes", "Personnes concernées"], ["faits", "Faits confirmés"], ["verifier", "Informations à vérifier"], ["mesures", "Mesures prises"], ["suite", "Suite recommandée"]];
  function buildReport() {
    const f = Object.fromEntries(new FormData(rForm));
    const t = k => (f[k] || "").trim();
    const multi = k => (f[k] || "").replace(/\s+$/, "").replace(/^\s*\n/, "");
    const L = ["# Rapport", ""];
    [["Auteur", "auteur"], ["Date", "date"], ["Lieu", "lieu"], ["Priorité", "priorite"], ["Statut", "statut"]]
      .forEach(([lab, k]) => { if (t(k)) L.push(`${lab} : ${t(k)}`); });
    SECTIONS.forEach(([k, lab]) => { const v = multi(k); if (v.trim()) { L.push("", `## ${lab}`, v); } });
    if (t("auteur")) L.push("", "---", "", "Pour la Garde de Vendeaume,", t("auteur"));
    return L.join("\n");
  }
  function renderReport() { $("#r-out").textContent = buildReport(); }
  rForm.addEventListener("input", renderReport);
  rForm.addEventListener("change", renderReport);
  $("#r-now").addEventListener("click", () => { $("#r-date").value = nowStr(); renderReport(); });
  function importDossier() {
    if (!dossier.length) { toast("Le dossier est vide"); return false; }
    const set = (name, val, append) => {
      const el = rForm.elements[name]; if (!val) return;
      if (append && el.value.trim() && !el.value.includes(val)) el.value = el.value.replace(/\s+$/, "") + "\n" + val;
      else if (!el.value.trim()) el.value = val;
    };
    const mes = rForm.elements.mesures;
    mes.value = mes.value.trim() && !mes.value.includes("Infractions relevées :") ? mes.value.replace(/\s+$/, "") + "\n" + dossierSummary.mesures : dossierSummary.mesures;
    set("personnes", dossierSummary.nom, true);
    set("lieu", dossierSummary.lieu, false);
    renderReport(); toast("Dossier importé dans le rapport"); return true;
  }
  $("#r-import").addEventListener("click", importDossier);
  $("#to-rapport").addEventListener("click", () => { if (importDossier()) location.hash = "#/rapport"; });
  $("#r-reset").addEventListener("click", () => {
    rForm.reset(); $("#r-date").value = nowStr(); $("#r-msg").textContent = ""; renderReport();
  });
  async function copyText(txt) {
    try { await navigator.clipboard.writeText(txt); return true; } catch (_) {
      const ta = document.createElement("textarea"); ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      let ok = false; try { ok = document.execCommand("copy"); } catch (_) {}
      ta.remove(); return ok;
    }
  }
  $("#r-copy").addEventListener("click", async () => {
    const ok = await copyText(buildReport());
    $("#r-msg").textContent = ok ? "Rapport copié dans le presse-papiers. Collez-le avec Ctrl+V." : "Copie impossible : sélectionnez le texte de l'aperçu manuellement.";
  });
  renderReport();

  /* ---------- Routing ---------- */
  const VIEWS = ["bareme", "rapport", "dossier", "recueil", "biblio", "boite", "tuto"];
  function route() {
    const [, view = "bareme", ...rest] = (location.hash || "#/bareme").split("/");
    const v = VIEWS.includes(view) ? view : "bareme";
    $$(".view").forEach(el => el.hidden = el.id !== "view-" + v);
    $$(".tabs a").forEach(a => a.classList.toggle("is-on", a.dataset.tab === v));
    document.title = (TITLES[v] ? TITLES[v] + " — " : "") + "Codex de la Garde";
    if (v === "bareme") {
      const target = rest[0];
      if (target && INF.some(i => i.id === target)) {
        state.q = ""; $("#q").value = ""; state.cat = "all"; state.dom = "all"; domSel.value = "all";
        $$("#cat-chips .chip").forEach(c => c.classList.toggle("is-on", c.dataset.cat === "all"));
        state.open = target; renderBareme();
        setTimeout(() => { const el = $("#inf-" + target); el && el.scrollIntoView({ block: "start" }); }, 80);
      } else renderBareme();
    }
    if (v === "dossier") renderDossier();
    const mod = K.views[v];
    if (mod && mod.show) mod.show(rest);
    if (v !== "recueil" && v !== "biblio" && !(v === "bareme" && rest[0])) window.scrollTo(0, 0);
    if (K.views.recueil && v !== "recueil") K.views.recueil.hide && K.views.recueil.hide();
    if (K.views.biblio && v !== "biblio") K.views.biblio.hide && K.views.biblio.hide();
  }
  const TITLES = { bareme: "Barème", rapport: "Rapport", dossier: "Dossier", recueil: "Recueil des lois", biblio: "Bibliothèque impériale", boite: "Boîte à idées", tuto: "Tutoriel" };
  window.addEventListener("hashchange", route);

  renderDossier();
  K.ready = true;
  route();
  if (K.views.tuto && K.views.tuto.invite) K.views.tuto.invite();
})();
