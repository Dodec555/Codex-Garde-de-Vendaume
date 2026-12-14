# Activer la boîte à idées anonyme (5 minutes, sans ligne de commande)

La boîte a besoin d'un petit espace de stockage partagé. Cloudflare Workers + KV est gratuit et supprime tout seul les messages après 7 jours.

1. Créez un compte sur cloudflare.com, puis ouvrez **Workers & Pages > Create > Create Worker**. Nommez-le `boite-codex` et validez (Deploy).
2. **Edit code** : remplacez tout le contenu par celui de `worker.js`, puis **Deploy**.
3. **Storage & Databases > KV > Create** : créez un espace nommé `boite-codex`.
4. Dans le Worker : **Settings > Bindings > Add > KV namespace** ; nom de variable `MAILBOX`, espace `boite-codex`.
5. **Settings > Variables and Secrets > Add** : type *Secret*, nom `ADMIN_KEY`, valeur = votre clé de relève (longue, gardée pour vous seul).
   Facultatif : variable `ALLOWED_ORIGIN` = l'adresse de votre site (ex. `https://pseudo.github.io`) pour que seul le site puisse écrire.
6. Copiez l'adresse du Worker (`https://boite-codex.xxx.workers.dev`) dans `config.js` :
   `window.CODEX_MAILBOX = { api: "https://boite-codex.xxx.workers.dev" };`
7. Publiez de nouveau le site. Dans l'onglet **Boîte à idées > Relever la boîte**, saisissez la clé pour lire et supprimer les messages.

Garanties : 500 caractères maximum (contrôlé aussi côté serveur), expiration automatique à 7 jours, aucune IP ni identifiant stocké avec le message, un message par minute et par appareil (anti-abus).
