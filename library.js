/* Bibliothèque : étagères, livres à pages tournantes, liens vers les articles impériaux.
   Sert deux onglets : « Recueil des lois » (Grand Codex, Fiche de poche) et « Bibliothèque impériale »
   (Codex de l'Empire, Décrets impériaux). */
(() => {
  "use strict";
  const K = window.Codex = window.Codex || {};
  K.views = K.views || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => (s == null ? "" : String(s)).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const norm = s => (s || "").toString().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’']/g, " ");
  const reduced = () => window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  const slug = n => String(n).toLowerCase().replace(/[.\s]+/g, "-");

  /* ======================================================================
     1. Modèle de données : livres
     ====================================================================== */
  const IMP = (window.IMPERIAL || []).map(b => ({ ...b, articles: (b.articles || []).map(a => ({ ...a })) }));
  const IMP_BY_ID = Object.fromEntries(IMP.map(b => [b.id, b]));

  // Table d'alias : « CJI » → livre cji ; « Codex » → Grand Codex d'Estemarche (interne)
  const ALIASES = [];
  IMP.forEach(b => b.aliases.forEach(a => ALIASES.push({ alias: a, book: b.id, imp: true })));
  ALIASES.push({ alias: "Codex", book: "codex", imp: false });
  ALIASES.sort((x, y) => y.alias.length - x.alias.length);
  const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const AL = ALIASES.map(a => reEsc(a.alias)).join("|");
  const NUM = "(?:[IVX]+\\.)?\\d+(?:-\\d+)?";
  const LIST = `${NUM}(?:\\s*(?:,|&|et|à)\\s*${NUM})*`;
  const CITE = `(${AL})\\s*,\\s*(Arts?\\.|Sec\\.|Titre)\\s*(${LIST}|[IVX]+(?:-[IVX]+)?)|(Articles?)\\s+(${LIST})\\s+(?:du|de la|des)\\s+(${AL})`;
  const names=ALIASES.filter(a=>a.imp && a.alias.length>5 && IMP_BY_ID[a.book].articles.length).map(a=>reEsc(a.alias)).join("|");
  const mkRe = () => new RegExp(CITE+"|("+names+")", "gi");
  const aliasIndex = Object.fromEntries(ALIASES.map(a=>[a.alias.toLowerCase(),a]));
  const NUM_RE = () => new RegExp(NUM, "g");

  const isCompound = (bookId, tok) => bookId === "cpir" && /^\d+-\d+$/.test(tok); // « 7-1 » = un article, pas une plage

  // L’ordre et les numéros proviennent des PDF, y compris les doublons et articles bis.
  IMP.forEach(b => {
    b.articles.forEach(a => {
      a.id = b.id + "-" + slug(a.key || a.n);
      a.num = a.num || "Art. " + a.n;
    });
    b.filled = b.articles.filter(a => !a.kind || a.kind === "titre").length;
  });

  // Livres du recueil (construits à partir de LAWS)
  function lawsBook(doc, meta) {
    const laws = (window.LAWS || []).filter(l => l.doc === doc);
    const parts = laws.map(l => ({
      title: l.titre, resume: l.resume,
      secs: l.sections.map(s => ({ title: s.titre, articles: s.articles.map(a => ({ ...a, stub: false })) }))
    }));
    return { ...meta, id: doc, parts, articles: parts.flatMap(p => p.secs.flatMap(s => s.articles)) };
  }
  const BOOKS = {};
  function initRecueil() {
    BOOKS.codex = lawsBook("codex", { titre: "Grand Codex d'Estemarche", court: "Grand Codex", color: "#6b2a1f", lib: "recueil",
      resume: "Texte intégral : lois fondamentales, droit local, traités et dispositions finales.", withInf: true });
    BOOKS.fiche = lawsBook("fiche", { titre: "Fiche de poche du garde", court: "Fiche de poche", color: "#2c4a6a", lib: "recueil",
      resume: "Aide-mémoire : procédure d'interpellation, répertoire des infractions, rétention conservatoire.", withInf: true });
  }
  function impBook(b) {
    return { ...b, lib: "biblio",
      parts: [{ title: "", resume: "", secs: [{ title: "", articles: b.articles }] }], articles: b.articles };
  }
  const bookFor = (lib, id) => lib === "recueil" ? BOOKS[id] : (IMP_BY_ID[id] ? (BOOKS["imp-" + id] = BOOKS["imp-" + id] || impBook(IMP_BY_ID[id])) : null);

  /* ======================================================================
     2. Liens hypertextes vers les articles cités
     ====================================================================== */
  function resolve(info, tok) {
    // retourne l'URL de l'article, ou null
    const t = isCompound(info.book, tok) ? tok : tok.replace(/-\d+$/, m => /^\d+-\d+$/.test(tok) ? "" : m);
    if (info.imp) {
      const b = IMP_BY_ID[info.book]; if (!b) return null;
      const a = b.articles.find(x => String(x.n) === t);
      return a ? `#/biblio/${b.id}/${a.id}` : b.filled ? null : `#/biblio/${b.id}/${b.id}-${slug(t)}`;
    }
    const id = "codex-" + slug(t); const A = K.ART || {};
    return A[id] ? `#/recueil/codex/${id}` : null;
  }
  function linkify(text) {
    text = text == null ? "" : String(text);
    const re = mkRe(); let out = "", last = 0, m;
    while ((m = re.exec(text))) {
      const alias = m[1] || m[6] || m[7]; const info = aliasIndex[alias.toLowerCase()]; if (!info) continue;
      if(m[7]){
        out+=esc(text.slice(last,m.index))+`<a class="xref" href="#/biblio/${info.book}">${esc(m[0])}</a>`;
        last=m.index+m[0].length;continue;
      }
      const list = m[3] || m[5];
      const whole = m[0]; const ls = m[3] ? whole.length - list.length : whole.indexOf(list, (m[4] || "").length);
      out += esc(text.slice(last, m.index));
      out += esc(whole.slice(0, ls));
      const bookOnly = m[2] === "Sec." || m[2] === "Titre";
      if (!/\d/.test(list) || bookOnly) {
        const url = info.imp ? `#/biblio/${info.book}` : null;
        out += url ? `<a class="xref" href="${url}">${esc(list)}</a>` : esc(list);
      } else {
        let p = 0; const nre = NUM_RE(); let t;
        while ((t = nre.exec(list))) {
          out += esc(list.slice(p, t.index));
          const url = resolve(info, t[0]);
          out += url ? `<a class="xref" href="${url}" title="Ouvrir l'article dans le livre">${esc(t[0])}</a>` : esc(t[0]);
          p = t.index + t[0].length;
        }
        out += esc(list.slice(p));
      }
      out += esc(whole.slice(ls + list.length));
      last = m.index + whole.length;
    }
    return out + esc(text.slice(last));
  }
  K.linkify = linkify;

  /* ======================================================================
     3. Pagination
     ====================================================================== */
  // Découpe un long paragraphe en blocs de phrases pour qu'il puisse se répartir sur deux pages
  function chunks(text, max = 340) {
    if (text.length <= max) return [text];
    const parts = []; let from = 0;
    const re = /[.;:]\s+(?=[A-ZÉÈÀÂÊÎÔÛ«(])/g; let m;
    while ((m = re.exec(text))) {
      const before = text.slice(from, m.index + 1);
      if (/\b(?:Arts?|Sec|Circ|art)\.$/.test(before) || /\b[A-Z]\.$/.test(before)) continue;
      parts.push(text.slice(from, m.index + 1)); from = m.index + m[0].length;
    }
    parts.push(text.slice(from));
    const out = []; let cur = "";
    parts.forEach(x => { if (cur && (cur + " " + x).length > max) { out.push(cur); cur = x; } else cur = cur ? cur + " " + x : x; });
    if (cur) out.push(cur);
    return out;
  }
  function bodyAtoms(a, book) {
    const atoms = [];
    let li = []; // regroupe les puces consécutives en une seule liste (insécable par puce)
    (a.paras || []).forEach(p => {
      if (typeof p === "string") chunks(p).forEach(c => atoms.push(`<p>${linkify(c)}</p>`));
      else atoms.push(`<ul class="${/^\d+\.\s/.test(p.li) ? "numbered" : ""}"><li>${linkify(p.li)}</li></ul>`);
    });
    const linked = book.withInf ? (K.INF_BY_ART || {})[a.id] || [] : [];
    if (linked.length) atoms.push(`<div class="linked"><span>Infractions liées</span>${linked.map(i => `<a class="lk lk-${i.cat}" href="#/bareme/${i.id}">${esc(i.nom)}</a>`).join("")}</div>`);
    return atoms;
  }
  function groupsOf(book) {
    const G = []; // {html, brk, art, head, sec, part}
    book.parts.forEach(part => {
      let pendingPart = part.title ? `<div class="a-part"><h2>${esc(part.title)}</h2>${part.resume ? `<p>${esc(part.resume)}</p>` : ""}</div>` : "";
      part.secs.forEach(sec => {
        let chap = null;
        let pending = (pendingPart || "") + (sec.title ? `<h3 class="a-sec">${esc(sec.title)}</h3>` : "");
        const brk = !!pendingPart; pendingPart = ""; let first = true;
        sec.articles.forEach(a => {
          let h = pending; pending = "";
          if (a.chap && a.chap !== chap) h += `<h4 class="a-chap">${esc(a.chap)}</h4>`;
          chap = a.chap || chap;
          h += `<header class="a-head" data-heading="${esc(a.id)}"><span class="art-num">${esc(a.num)}</span><h4>${linkify(a.titre || "")}</h4></header>`;
          const atoms = bodyAtoms(a, book);
          const g0 = { html: h + (atoms[0] || ""), brk: brk && first, art: a.id, head: true, part: part.title, sec: sec.title };
          G.push(g0); first = false;
          atoms.slice(1).forEach(x => G.push({ html: x, art: a.id, num: a.num, part: part.title, sec: sec.title }));
        });
      });
    });
    return G;
  }
  function paginate(book, pgEl) {
    const measure = document.createElement("div");
    measure.className = "pg-measure";
    const pg = document.createElement("div"); pg.className = "pg";
    pg.style.width = (pgEl.offsetWidth - 3) + "px"; pg.style.height = (pgEl.offsetHeight - 4) + "px";
    const inner = document.createElement("div"); inner.className = "pg-in"; pg.appendChild(inner); measure.appendChild(pg);
    document.body.appendChild(measure);
    const pages = []; let cur = null;
    const over = () => inner.scrollHeight > inner.clientHeight + 1;
    const flush = () => { if (cur) pages.push(cur); cur = null; inner.innerHTML = ""; };
    const contHTML = g => g.head ? "" : `<p class="cont">${esc(g.num)} — suite</p>`;
    const pending = groupsOf(book);
    for (let index=0; index<pending.length; index++) {
      const g=pending[index];
      if (g.brk && cur) flush();
      if (!cur) { cur = { html: "", arts: [], part: g.part, sec: g.sec }; const c = contHTML(g); cur.html = c; inner.innerHTML = c; }
      const before = cur.html;
      inner.innerHTML = before + g.html;
      if (over() && before.replace(/<p class="cont">.*?<\/p>/, "")) {
        flush();
        cur = { html: "", arts: [], part: g.part, sec: g.sec }; const c = contHTML(g);
        cur.html = c + g.html; inner.innerHTML = cur.html;
      } else cur.html = before + g.html;
      // Un paragraphe, même sans ponctuation, ne doit jamais être masqué en bas de page.
      if (over()) {
        const body = inner.lastElementChild;
        if (body && /^(P|UL)$/.test(body.tagName) && !body.querySelector("a")) {
          const words = body.textContent.trim().split(/\s+/);
          const target = body.querySelector('li') || body;
          let lo=0, hi=words.length;
          while (lo+1<hi) {
            const mid=Math.floor((lo+hi)/2);
            target.textContent=words.slice(0,mid).join(' ');
            if(over()) hi=mid; else lo=mid;
          }
          if (lo<words.length && (lo || g.head)) {
            if(lo) target.textContent=words.slice(0,lo).join(' '); else body.remove();
            cur.html=inner.innerHTML;
            pending.splice(index+1,0,{...g,brk:true,head:false,num:g.num || book.articles.find(a=>a.id===g.art).num,html:'<p>'+esc(words.slice(lo).join(' '))+'</p>'});
          }
        }
      }
      if (g.head) cur.arts.push(g.art);
      cur.lastArt = g.art; cur.firstArt = cur.firstArt || g.art; cur.sec = g.sec || cur.sec; cur.part = g.part || cur.part;
    }
    flush();
    measure.remove();
    return pages;
  }

  /* ======================================================================
     4. Lecteur (livre à pages tournantes)
     ====================================================================== */
  function Reader(host, lib) {
    this.host = host; this.lib = lib; this.book = null; this.pages = []; this.cur = 0; this.two = true; this.busy = false;
  }
  const R = Reader.prototype;

  R.open = function (book, artId) {
    this.busy=false; this.focusArt=null;
    this.host.classList.remove("toc-open");
    this.book = book;
    this.host.innerHTML = `
      <div class="rd-bar">
        <a class="btn btn-ghost sm" href="#/${this.lib}" id="rd-back">← Étagère</a>
        <div class="rd-title"><strong>${esc(book.titre)}</strong></div>
        <div class="searchbar rd-search"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
          <input type="search" class="lib-q" placeholder="Chercher dans ce livre…" autocomplete="off" aria-label="Chercher dans ce livre"></div>
        <button class="btn btn-ghost sm rd-toc-btn" type="button" aria-expanded="false">Sommaire</button>
      </div>
      <div class="rd-grid">
        <aside class="rd-toc" aria-label="Sommaire"></aside>
        <div class="rd-main">
          <div class="rd-stage">
            <button class="rd-nav rd-prev" type="button" aria-label="Page précédente">‹</button>
            <div class="book" tabindex="0" aria-label="Livre : ${esc(book.titre)}">
              <div class="pg pg-l"></div><div class="pg pg-r"></div><div class="leaf" hidden><div class="face front pg"></div><div class="face back pg"></div></div>
            </div>
            <button class="rd-nav rd-next" type="button" aria-label="Page suivante">›</button>
          </div>
          <div class="rd-ctl"><span class="rd-ind" aria-live="polite"></span><input type="range" class="rd-range" min="0" max="0" value="0" aria-label="Aller à la page"></div>
          <p class="rd-hint">Flèches du clavier ou balayage pour tourner les pages.</p>
          ${book.source ? `<details class="source-info"><summary>Document source · ${book.pages} pages</summary><p>${esc(book.source)}</p><p>Le sommaire indique la page de début dans le PDF. La pagination du lecteur dépend de la taille de l’écran.</p></details>` : ""}
        </div>
      </div>`;
    this.el = { book: $(".book", this.host), l: $(".pg-l", this.host), r: $(".pg-r", this.host), leaf: $(".leaf", this.host),
      front: $(".face.front", this.host), back: $(".face.back", this.host), ind: $(".rd-ind", this.host), range: $(".rd-range", this.host), toc: $(".rd-toc", this.host) };
    this.bind();
    this.layout(artId);
  };
  R.layout = function (artId) {
    const book = this.book;
    this.two = window.innerWidth >= 900;
    this.host.classList.toggle("single", !this.two);
    this.el.book.classList.toggle("single", !this.two);
    // pagination sur une page réelle (visible)
    this.el.r.innerHTML = '<div class="pg-in"></div>';
    const probe = this.two ? this.el.r : this.el.r;
    const content = paginate(book, probe);
    this.pages = [{ cover: true }, ...content.map(p => ({ ...p })), { end: true }];
    this.artPage = {};
    this.pages.forEach((p, i) => (p.arts || []).forEach(id => { if (!(id in this.artPage)) this.artPage[id] = i; }));
    this.el.range.max = String(this.pages.length - 1);
    this.buildToc();
    let target = 0;
    if (artId && this.artPage[artId] != null) { target = this.artPage[artId]; this.focusArt = artId; }
    else if (this.keepPage != null) target = this.keepPage;
    this.goPage(target, false);
    if (artId && this.artPage[artId] != null) this.flash(artId);
  };
  R.spreadOf = function (page) { return this.two ? Math.ceil(page / 2) : page; };
  R.leftIdx = function (s) { return this.two ? 2 * s - 1 : -1; };
  R.rightIdx = function (s) { return this.two ? 2 * s : s; };
  R.maxSpread = function () { return this.spreadOf(this.pages.length - 1); };
  R.pageHTML = function (i) {
    const p = this.pages[i]; const total = this.pages.length - 2;
    if (!p) return '<div class="pg-blank"></div>';
    if (p.cover) return `<div class="cover" style="--cv:${this.book.color}">
        <img src="logo.png" alt="" width="64" height="63"><p class="cv-kicker">${esc(this.book.lib === "recueil" ? "Châtellerie d'Estemarche" : "Droit de l'Empire")}</p>
        <h2>${esc(this.book.titre)}</h2><p class="cv-sub">${esc(this.book.resume || "")}</p><p class="cv-hint">Tournez la page →</p></div>`;
    if (p.end) return `<div class="cover cover-end" style="--cv:${this.book.color}"><p class="cv-kicker">Fin du livre</p><h2>${esc(this.book.court || this.book.titre)}</h2>
        <a class="btn btn-ghost sm cv-link" href="#/${this.lib}">Retour à l'étagère</a></div>`;
    return `<div class="pg-in">${p.html}</div><div class="pg-foot"><span>${esc(this.book.court || this.book.titre)}</span><span>${i} / ${total}</span></div>`;
  };
  R.paint = function (s) {
    const L = this.two ? this.pages[this.leftIdx(s)] : null;
    this.el.l.innerHTML = this.two ? (L ? this.pageHTML(this.leftIdx(s)) : '<div class="pg-blank"></div>') : "";
    this.el.l.classList.toggle("is-empty", this.two && !L);
    const ri = this.rightIdx(s);
    this.el.r.innerHTML = this.pages[ri] ? this.pageHTML(ri) : '<div class="pg-blank"></div>';
    this.el.r.classList.toggle("is-cover", !!(this.pages[ri] && this.pages[ri].cover));
  };
  R.updateUI = function () {
    const l = this.two ? this.leftIdx(this.cur) : this.cur, r = this.rightIdx(this.cur); const total = this.pages.length;
    const show = i => (i > 0 && i < total - 1) ? i : null;
    const a = this.two ? show(l) : null, b = show(r);
    this.el.ind.textContent = a && b ? `Pages ${a}–${b} sur ${total - 2}` : (a || b) ? `Page ${a || b} sur ${total - 2}` : (this.cur === 0 ? "Couverture" : "Fin");
    this.el.range.value = String(this.two ? Math.max(l, 0) : this.cur);
    $(".rd-prev", this.host).disabled = this.cur <= 0;
    $(".rd-next", this.host).disabled = this.cur >= this.maxSpread();
    // sommaire : repère courant
    const pg = this.pages[this.two && this.pages[l] && !this.pages[l].cover ? l : r] || {};
    const art = this.focusArt && this.spreadOf(this.artPage[this.focusArt])===this.cur ? this.focusArt : pg.firstArt || pg.lastArt;
    this.focusArt = art || null;
    const other = this.book.id==="archeo" ? "archeo-11" : this.book.id==="archeo-11" ? "archeo" : null;
    if (other) {
      const section = this.book.articles.find(a=>a.id===art);
      const path = section ? "/" + other + "-" + slug(section.n) : "";
      $(".rd-hint",this.host).innerHTML = `<a href="#/biblio/${other}${path}">Consulter ${section && !section.kind ? "l’article "+esc(section.n)+" dans " : ""}la version de ${IMP_BY_ID[other].pages} pages</a>`;
    }
    $$(".rd-toc a", this.host).forEach(x => x.classList.toggle("is-on", x.dataset.art === art));
    const on = $(".rd-toc a.is-on", this.host); if (on && this.el.toc.scrollHeight > this.el.toc.clientHeight) { const t = on.offsetTop - this.el.toc.clientHeight / 2; this.el.toc.scrollTo({ top: t < 0 ? 0 : t }); }
    // URL de la page courante (sans empiler l'historique)
    const url = art ? `#/${this.lib}/${this.book.id}/${art}` : `#/${this.lib}/${this.book.id}`;
    this.keepPage = this.two ? Math.max(l, 0) : this.cur;
    try { history.replaceState(null, "", url); } catch (_) {}
  };
  R.goPage = function (page, animate) {
    const s = Math.min(Math.max(this.spreadOf(page), 0), this.maxSpread());
    if (animate === false || reduced() || !this.pages.length) { this.cur = s; this.paint(s); this.updateUI(); return; }
    if (s === this.cur) return;
    this.turn(s);
  };
  R.turn = function (s) {
    if (this.busy) return;
    if (reduced()) { this.goPage(this.rightIdx(s),false);return; }
    const dir = s > this.cur ? 1 : -1;
    // un saut de plusieurs pages : fondu rapide ; une page : vrai tournage
    if (Math.abs(s - this.cur) > 1) { this.cur = s; this.paint(s); this.updateUI(); return; }
    this.busy = true;
    const e = this.el, leaf = e.leaf, ri = this.rightIdx(this.cur);
    leaf.style.transition = "none"; leaf.hidden = false;
    if (dir > 0) {
      e.front.innerHTML = this.pageHTML(ri);
      e.back.innerHTML = this.two ? this.pageHTML(this.leftIdx(s)) : '<div class="pg-blank"></div>';
      e.r.innerHTML = this.pages[this.rightIdx(s)] ? this.pageHTML(this.rightIdx(s)) : '<div class="pg-blank"></div>';
      e.r.classList.remove("is-cover");
      leaf.style.transform = "rotateY(0deg)";
    } else {
      e.front.innerHTML = this.pages[this.rightIdx(s)] ? this.pageHTML(this.rightIdx(s)) : '<div class="pg-blank"></div>';
      e.back.innerHTML = this.two ? this.pageHTML(this.leftIdx(this.cur)) : this.pageHTML(this.cur);
      if (this.two) { const L = this.pages[this.leftIdx(s)]; e.l.innerHTML = L ? this.pageHTML(this.leftIdx(s)) : '<div class="pg-blank"></div>'; e.l.classList.toggle("is-empty", !L); }
      leaf.style.transform = "rotateY(-180deg)";
    }
    leaf.classList.toggle("is-cover", !!(this.pages[ri] && this.pages[ri].cover) && dir > 0);
    void leaf.offsetWidth;
    leaf.style.transition = "";
    leaf.style.transform = dir > 0 ? "rotateY(-180deg)" : "rotateY(0deg)";
    const done = () => { leaf.removeEventListener("transitionend", onEnd); clearTimeout(t); if(this.el!==e || !leaf.isConnected) return; leaf.style.transition = "none"; leaf.hidden = true; this.cur = s; this.paint(s); this.updateUI(); this.busy = false; };
    const onEnd = ev => { if (ev.target === leaf && ev.propertyName === "transform") done(); };
    leaf.addEventListener("transitionend", onEnd);
    const t = setTimeout(done, 1100);
  };
  R.step = function (delta) {
    if(this.busy || this.cur+delta<0 || this.cur+delta>this.maxSpread())return;
    this.turn(this.cur+delta);
    if(innerWidth<=560 && this.el.book.getBoundingClientRect().top<120)
      this.el.book.scrollIntoView({block:"start",behavior:reduced()?"instant":"smooth"});
  };
  R.next = function () { this.step(1); };
  R.prev = function () { this.step(-1); };
  R.flash = function (artId) {
    setTimeout(() => {
      $$(".a-head",this.host).forEach(x=>{
        x.classList.toggle("flash",x.dataset.heading===artId);
        setTimeout(()=>x.classList.remove("flash"),2200);
      });
    }, this.busy ? 950 : 80);
  };
  R.jumpArt = function (artId) {
    if (this.artPage[artId] == null) return false;
    this.focusArt=artId;
    const was = this.cur; this.goPage(this.artPage[artId], true); this.flash(artId);
    if (was === this.cur) this.updateUI(); return true;
  };
  R.buildToc = function () {
    const b = this.book, box = this.el.toc; const artPage = this.artPage;
    const cell = a => artPage[a.id] != null ? `<li>${b.source && a.chap ? '<p class="toc-sec">'+esc(a.chap)+'</p>' : ''}<a href="#/${this.lib}/${b.id}/${a.id}" data-art="${a.id}"><span>${esc(a.num)}</span>${esc(a.titre)}${a.page ? '<small>PDF p. '+a.page+'</small>' : ''}</a></li>` : "";
    box.innerHTML = b.parts.map((p, k) => {
      const inner = p.secs.map(s => `${s.title ? `<p class="toc-sec">${esc(s.title)}</p>` : ""}<ol>${s.articles.map(cell).join("")}</ol>`).join("");
      return p.title ? `<details class="toc-part" ${k === 0 ? "open" : ""}><summary>${esc(p.title)}</summary>${inner}</details>` : `<div class="toc-flat">${inner}</div>`;
    }).join("");
  };
  R.search = function (q) {
    const box = this.el.toc;
    const tokens = norm(q).split(/\s+/).filter(Boolean);
    if (!tokens.length) { this.buildToc(); this.updateUI(); return; }
    const res = this.book.articles.filter(a => matches(this.book,a,tokens,false));
    box.innerHTML = `<p class="toc-sec">${res.length} résultat${res.length > 1 ? "s" : ""}</p><ol>${res.map(a => `<li><a href="#/${this.lib}/${this.book.id}/${a.id}" data-art="${a.id}"><span>${esc(a.num)}</span>${esc(a.titre || "")}</a></li>`).join("")}</ol>`;
  };
  R.bind = function () {
    const h = this.host, self = this;
    $(".rd-prev", h).addEventListener("click", () => self.prev());
    $(".rd-next", h).addEventListener("click", () => self.next());
    this.el.range.addEventListener("input", e => self.goPage(+e.target.value, false));
    $(".lib-q", h).addEventListener("input", e => {
      self.search(e.target.value);
      h.classList.toggle("toc-open", !!e.target.value);
      $(".rd-toc-btn",h).setAttribute("aria-expanded",String(!!e.target.value));
    });
    $(".rd-toc-btn", h).addEventListener("click", e => { const o = h.classList.toggle("toc-open"); e.currentTarget.setAttribute("aria-expanded", o); });
    this.el.toc.addEventListener("click", e => {
      const a = e.target.closest("a[data-art]"); if (!a) return; e.preventDefault();
      self.jumpArt(a.dataset.art); h.classList.remove("toc-open");
      $(".rd-toc-btn",h).setAttribute("aria-expanded","false");
    });
    // balayage
    let x0 = null;
    this.el.book.addEventListener("pointerdown", e => { x0 = e.clientX; });
    this.el.book.addEventListener("pointerup", e => { if (x0 == null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 60) (dx < 0 ? self.next() : self.prev()); });
    // liens internes au livre : on tourne les pages sans recharger
    this.el.book.addEventListener("click", e => {
      const a = e.target.closest("a.xref, a.lk"); if (!a) return;
      const m = a.getAttribute("href").match(/^#\/(recueil|biblio)\/([^/]+)\/(.+)$/);
      if (m && m[1] === self.lib && m[2] === self.book.id && self.artPage[m[3]] != null) { e.preventDefault(); self.jumpArt(m[3]); }
    });
  };
  R.resize = function () {
    if (!this.book) return;
    const two = this.el.book.clientWidth >= 760 || window.innerWidth >= 900;
    const first = this.pages[this.leftIdx(this.cur)] && !this.pages[this.leftIdx(this.cur)].cover ? this.leftIdx(this.cur) : this.rightIdx(this.cur);
    const pg = this.pages[first]; const art = this.focusArt || pg && (pg.firstArt || pg.lastArt);
    this.keepPage = Math.max(first, 0);
    this.layout(art && this.artPage[art] != null ? art : null);
  };

  /* ======================================================================
     5. Étagères et vues
     ====================================================================== */
  function tome(b, lib) {
    const st = lib === "biblio" ? b.filled + (b.id==="jarls"?" titres":" articles") : "";
    return `<a class="tome" href="#/${lib}/${b.id}" style="--cv:${b.color}" aria-label="Ouvrir ${esc(b.titre)}">
      <span class="tome-band"></span><img src="logo.png" alt="" width="34" height="33"><strong>${esc(b.titre)}</strong>
      ${st ? `<em class="${b.filled ? "" : "tome-empty"}">${esc(st)}</em>` : ""}</a>`;
  }
  const SHELVES = {
    recueil: { h1: "Recueil des lois d'Estemarche", lede: "Deux livres distincts : le Grand Codex, texte de loi complet, et la fiche de poche du garde, simple aide-mémoire. Ouvrez un livre et tournez les pages.",
      rows: () => [{ label: "Textes d'Estemarche", books: [BOOKS.codex, BOOKS.fiche] }] },
    biblio: { h1: "Bibliothèque impériale", lede: "Ouvrez l’un des 17 ouvrages ou recherchez un article par numéro, par titre ou par mot-clé.",
      rows: () => [{ label: "Codex de l'Empire", books: IMP.filter(b => b.shelf === "codex").map(b => bookFor("biblio", b.id)) },
                   { label: "Décrets impériaux", books: IMP.filter(b => b.shelf === "decrets").map(b => bookFor("biblio", b.id)) }] }
  };
  const allBooks = lib => lib === "recueil" ? [BOOKS.codex, BOOKS.fiche] : IMP.filter(b=>b.filled).map(b => bookFor("biblio", b.id));
  function matches(b,a,tokens,global) {
    const hay=norm([global ? [b.titre,b.court,b.resume].join(" ") : "",a.num,a.titre,a.chap,...a.paras.map(p=>p.li||p)].join(" "));
    return tokens.every(t=>{
      if(/^\d+(-\d+)?$/.test(t))return a.n===t || new RegExp("(^|[^0-9-])"+t+"($|[^0-9-])").test(hay);
      if(["cpir","cpi","drn"].includes(t)&&global)return b.id===t;
      return /^(art\.?|articles?)$/.test(t) ? /^Art\./.test(a.num) : hay.includes(t);
    });
  }

  function makeView(lib) {
    const host = $(`#view-${lib} .lib`); const reader = new Reader(host, lib);
    let mode = "shelf";
    const shelf = () => {
      mode = "shelf"; const S = SHELVES[lib]; host.classList.remove("is-reader","toc-open");
      host.innerHTML = `<div class="view-head"><div><h1>${S.h1}</h1><p class="lede">${S.lede}</p></div></div>
        <div class="searchbar"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
        <input class="lib-q" type="search" placeholder="Chercher dans les livres…" autocomplete="off" aria-label="Rechercher dans les livres"><kbd>/</kbd></div>
        <div class="lib-results" aria-live="polite" hidden></div>
        <div class="shelves">${S.rows().map(r => `<section class="shelf"><h2 class="shelf-label">${esc(r.label)}</h2><div class="shelf-row">${r.books.map(b => tome(b, lib)).join("")}</div><div class="plank"></div></section>`).join("")}</div>`;
      $(".lib-q", host).addEventListener("input", e => {
        const tokens = norm(e.target.value).split(/\s+/).filter(Boolean); const box = $(".lib-results", host);
        if (!tokens.length) { box.hidden = true; $(".shelves", host).hidden = false; return; }
        const out = [];
        allBooks(lib).forEach(b => b.articles.forEach(a => {
          if (matches(b,a,tokens,true)) out.push({ b, a });
        }));
        box.hidden = false; $(".shelves", host).hidden = true;
        box.innerHTML = `<p class="result-count">${out.length} résultat${out.length > 1 ? "s" : ""}</p><ul class="res-list">${out.map(({ b, a }) =>
          `<li><a href="#/${lib}/${b.id}/${a.id}"><span class="res-book" style="--cv:${b.color}">${esc(b.court || b.titre)}</span><strong>${esc(a.num)}</strong> ${esc(a.titre || "")}</a></li>`).join("")}</ul>`;
      });
    };
    let resizeT;
    window.addEventListener("resize", () => { if (mode !== "reader" || $("#view-" + lib).hidden) return; clearTimeout(resizeT); resizeT = setTimeout(() => reader.resize(), 250); });
    document.addEventListener("keydown", e => {
      if (mode !== "reader" || $("#view-" + lib).hidden || /input|textarea|select/i.test(document.activeElement.tagName)) return;
      if (e.key === "ArrowRight") { e.preventDefault(); reader.next(); } else if (e.key === "ArrowLeft") { e.preventDefault(); reader.prev(); }
    });
    return {
      show(rest) {
        if (lib === "recueil" && !BOOKS.codex) initRecueil();
        let [a, b] = rest; a = a || "";
        // compatibilité : #/recueil/<id d'article> ou <id de partie>
        if (lib === "recueil" && a && !BOOKS[a]) {
          const art = (K.ART || {})[a];
          if (art) { b = a; a = art.law.doc; }
          else { const law = (window.LAWS || []).find(l => l.id === a || a.startsWith(l.id + "-s")); if (law) { b = law.sections[0].articles[0].id; a = law.doc; } }
        }
        const book = a && bookFor(lib, a);
        if (book && book.shelf==="references") {
          mode="notice"; host.classList.remove("is-reader");
          const n=b && b.startsWith(a+"-") ? b.slice(a.length+1) : "";
          host.innerHTML=`<a class="btn btn-ghost sm" href="#/biblio">← Bibliothèque impériale</a><h1 style="margin:24px 0 12px">${esc(book.titre)}${n?" · Art. "+esc(n):""}</h1><p class="lede">${esc(book.resume)}</p><a class="btn" href="#/recueil">Retour au recueil</a>`;
          window.scrollTo(0,0);return;
        }
        if (!book) { if (mode !== "shelf" || !$(".shelves", host)) shelf(); window.scrollTo(0, 0); return; }
        if (mode === "reader" && reader.book === book && host.isConnected && !$("#view-" + lib).hidden && reader.pages.length) {
          if (b && reader.artPage[b] != null) { reader.jumpArt(b); } return;
        }
        mode = "reader"; host.classList.add("is-reader");
        reader.keepPage = null; reader.open(book, b);
        window.scrollTo(0, 0);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (mode === "reader" && reader.book === book) reader.resize(); });
      },
      hide() {}
    };
  }
  K.views.recueil = makeView("recueil");
  K.views.biblio = makeView("biblio");
  K.imperial = { books: IMP };
})();
