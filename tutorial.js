/* Tutoriel intégré : onglet dédié, facultatif, avec invitation à la première visite. */
(() => {
  "use strict";
  const K = window.Codex = window.Codex || {}; K.views = K.views || {};
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const KEY = "codex.tuto";
  const get = () => { try { return Store.get(KEY); } catch (_) { return null; } };
  const set = v => { try { Store.set(KEY, v); } catch (_) {} };

  const STEPS = [
    { id: "accueil", titre: "Bienvenue dans le Codex de la Garde", lien: null,
      texte: ["Le Codex rassemble les outils du garde de Vendeaume : retrouver une infraction, calculer la sanction, rédiger le rapport et consulter les textes de loi.",
              "Le circuit habituel d'une intervention : Barème, puis Dossier, puis Rapport. Les textes de loi se lisent à tout moment dans le Recueil des lois et la Bibliothèque impériale.",
              "Ce tutoriel dure deux minutes et vous pouvez le quitter quand vous voulez."] },
    { id: "bareme", titre: "Barème : retrouver l'infraction", lien: ["#/bareme", "Ouvrir le barème"],
      texte: ["Tapez quelques mots des faits (« vol », « bâton », « outrage »…) : la liste se filtre aussitôt. Appuyez sur la touche / pour placer le curseur dans la recherche.",
              "Les boutons Contraventions, Délits et Crimes et le menu Domaine affinent les résultats.",
              "Cliquez sur une infraction pour voir la sanction, la procédure, le fondement légal et le texte applicable. Les références sont des liens vers les articles.",
              "« Ajouter au dossier » retient l'infraction pour l'étape suivante."] },
    { id: "dossier", titre: "Dossier : la sanction retenue", lien: ["#/dossier", "Ouvrir le dossier"],
      texte: ["Le dossier regroupe les infractions relevées pour un contrevenant. Indiquez son nom, le lieu et son statut (non noble ou noble, selon De Re Nobilitatis, Art. 13).",
              "Pour chaque infraction, choisissez l'option du prévenu (amende, corvée, prison ou saisie). Le non-cumul s'applique : seule la sanction du rang le plus élevé est retenue.",
              "« Envoyer vers le rapport » reprend le récapitulatif dans la rubrique « Mesures prises »."] },
    { id: "rapport", titre: "Rapport : rédiger et copier", lien: ["#/rapport", "Ouvrir le rapport"],
      texte: ["Renseignez l'en-tête (auteur, date, lieu), la priorité, le statut et les six rubriques. Les rubriques laissées vides ne sont pas générées.",
              "L'aperçu se met à jour pendant la saisie. « Copier le rapport » le place dans le presse-papiers, prêt à être collé.",
              "« Importer le dossier » insère le récapitulatif du dossier d'interpellation."] },
    { id: "recueil", titre: "Recueil des lois : deux livres distincts", lien: ["#/recueil", "Ouvrir le recueil"],
      texte: ["Le recueil est une étagère de deux livres : le Grand Codex d'Estemarche (le texte de loi) et la fiche de poche du garde (un simple aide-mémoire, qui cède le pas au Codex en cas de divergence).",
              "Ouvrez un livre et tournez les pages avec les flèches, les touches ← et →, le curseur de page ou un balayage sur téléphone.",
              "Le sommaire permet d'aller directement à un titre ou à un article. La recherche du livre liste les articles qui contiennent vos mots.",
              "Cliquez sur une référence comme « CPIr, Art. 7-1 » pour ouvrir l’article. Si le PDF manque, une notice le signale."] },
    { id: "biblio", titre: "Bibliothèque impériale", lien: ["#/biblio", "Ouvrir la bibliothèque"],
      texte: ["Les deux étagères réunissent six textes fondamentaux et quatorze décrets. Essayez « CPIr 7-1 » ou « crédibilité des témoins » dans la recherche.",
              "Le sommaire indique la page d’origine de chaque article dans le PDF. La pagination du livre s’adapte à votre écran.",
              "Deux textes sur les recherches archéologiques ont été fournis. Le lien sous le livre ouvre l’article correspondant dans l’autre version."] },
    { id: "boite", titre: "Boîte à idées anonyme", lien: ["#/boite", "Ouvrir la boîte"],
      texte: ["Une idée pour améliorer l'outil ? Choisissez la rubrique concernée et écrivez votre message (500 caractères au plus). Rien n'est demandé sur votre identité.",
              "Les messages sont supprimés automatiquement au bout de 7 jours. Seul le responsable de l'outil peut relever la boîte."] },
    { id: "astuces", titre: "Thème jour ou nuit et astuces", lien: null,
      texte: ["Le bouton en forme de lune, en haut à droite, passe du mode jour au mode nuit. Votre choix est retenu.",
              "Touche / : recherche rapide. Flèches ← et → : tourner les pages d'un livre. Le dossier d'interpellation reste en mémoire tant que la page est ouverte.",
              "Vous pouvez rouvrir ce tutoriel à tout moment depuis l'onglet « Tutoriel »."] }
  ];
  let idx = 0;

  function render() {
    const host = $("#tuto-root"); if (!host) return;
    const s = STEPS[idx], last = idx === STEPS.length - 1;
    host.innerHTML = `
      <div class="view-head"><div><h1>Tutoriel</h1><p class="lede">Un tour rapide des outils du Codex. Facultatif : vous pouvez le passer à tout moment.</p></div>
        <button class="btn btn-ghost" type="button" id="tuto-skip">Passer le tutoriel</button></div>
      <div class="tuto-grid">
        <nav class="tuto-nav" aria-label="Étapes du tutoriel"><ol>${STEPS.map((x, k) => `<li><button type="button" data-k="${k}" class="${k === idx ? "is-on" : ""}${k < idx ? " is-done" : ""}" ${k === idx ? 'aria-current="step"' : ""}><span>${k + 1}</span>${esc(x.titre.split(":")[0])}</button></li>`).join("")}</ol></nav>
        <article class="tuto-card">
          <p class="tuto-count">Étape ${idx + 1} sur ${STEPS.length}</p>
          <div class="tuto-bar" role="progressbar" aria-valuemin="1" aria-valuemax="${STEPS.length}" aria-valuenow="${idx + 1}"><i style="width:${(idx + 1) / STEPS.length * 100}%"></i></div>
          <h2>${esc(s.titre)}</h2>
          ${s.texte.map(t => `<p>${esc(t)}</p>`).join("")}
          <div class="tuto-actions">
            <button class="btn btn-ghost" type="button" id="tuto-prev" ${idx === 0 ? "disabled" : ""}>Précédent</button>
            ${s.lien ? `<a class="btn" href="${s.lien[0]}" id="tuto-try">${esc(s.lien[1])}</a>` : ""}
            ${last ? `<button class="btn btn-primary" type="button" id="tuto-done">Terminer</button>` : `<button class="btn btn-primary" type="button" id="tuto-next">Suivant</button>`}
          </div>
        </article>
      </div>`;
    $("#tuto-prev").onclick = () => { idx = Math.max(0, idx - 1); render(); };
    const n = $("#tuto-next"); if (n) n.onclick = () => { idx = Math.min(STEPS.length - 1, idx + 1); render(); };
    const d = $("#tuto-done"); if (d) d.onclick = () => { set("done"); K.toast && K.toast("Tutoriel terminé"); location.hash = "#/bareme"; };
    $("#tuto-skip").onclick = () => { set("skipped"); K.toast && K.toast("Tutoriel passé. Il reste disponible dans l'onglet « Tutoriel »."); location.hash = "#/bareme"; };
    host.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { idx = +b.dataset.k; render(); });
  }

  function invite() {
    if (get()) return;
    const hidden = /^#\/tuto/.test(location.hash); if (hidden) return;
    const box = document.createElement("div"); box.className = "invite"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", "Proposition de tutoriel");
    box.innerHTML = `<p><strong>Première visite ?</strong></p><p>Souhaitez-vous parcourir un court tutoriel présentant chaque outil ?</p>
      <div class="invite-actions"><button class="btn btn-primary sm" id="inv-yes" type="button">Parcourir le tutoriel</button><button class="btn btn-ghost sm" id="inv-no" type="button">Non merci</button></div>
      <button class="invite-later" id="inv-later" type="button">Me le redemander plus tard</button>`;
    document.body.appendChild(box);
    const close = v => { if (v) set(v); box.remove(); };
    $("#inv-yes").onclick = () => { idx = 0; close("seen"); location.hash = "#/tuto"; };
    $("#inv-no").onclick = () => close("skipped");
    $("#inv-later").onclick = () => close(null);
  }
  K.views.tuto = { show() { const i = document.querySelector(".invite"); if (i) i.remove(); render(); }, invite };
})();
