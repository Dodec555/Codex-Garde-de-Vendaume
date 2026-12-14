# Codex de la Garde — Estemarche

Barème des sanctions, dossier d'interpellation, générateur de rapport, recueil des lois (Grand Codex d'Estemarche
et Fiche de poche du garde, deux livres distincts), Bibliothèque impériale (codex et décrets), boîte à idées
anonyme et tutoriel intégré, pour la Garde de Vendeaume.

## Mise en ligne sur GitHub Pages
1. Créez un dépôt **public** et envoyez-y le contenu de ce dossier (index.html à la racine).
2. Settings > Pages > Source : « Deploy from a branch », branche `main`, dossier `/ (root)`.
3. Le site est disponible à l'adresse `https://<pseudo>.github.io/<depot>/`.

## Bibliothèque impériale : verser un texte
Ouvrez `imperial.js`, trouvez le livre et ajoutez ses articles dans le tableau `articles` :
`{ n: "3", titre: "…", paras: ["Premier paragraphe.", { li: "Une puce" }] }`.
Les renvois du recueil (par exemple « CPIr, Art. 7-1 ») ouvrent l’article correspondant. Les textes absents ont une notice distincte et ne figurent pas sur les étagères.
Les numéros suivent les PDF, sans renumérotation. Les deux versions du texte archéologique (16 et 11 pages) sont distinctes. Les renvois pointent par défaut vers celle de 16 pages, avec passage possible à l’autre version.

## Boîte à idées anonyme
Voir `mailbox-worker/LISEZMOI.md` (5 minutes, depuis le navigateur). Sans serveur, la boîte reste en mode local.
