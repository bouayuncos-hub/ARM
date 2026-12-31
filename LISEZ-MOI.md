# A.R.M — Alliance pour le Rassemblement Malien — Site web + tableau de bord

## 1. Fichiers à mettre à la racine du dépôt GitHub (tous)
| Fichier | Rôle |
|---|---|
| `index.html` | Site public (accueil, programme, bureau, dons, adhésion, actualités, ARM TV, chat, contact) |
| `app.js` | Logique du site public |
| `armtv.js` | ARM TV (playlist + direct) et Vidéothèque |
| `video-embed.js` | **Nouveau** — reconnaissance des liens YouTube, Facebook, Instagram, TikTok, X + lecteur |
| `admin.html` + `admin.js` | Tableau de bord administrateur (`/admin.html`, ou l'icône ⚙ en bas du site) |
| `utils.js` | **Nouveau** — protection de l'affichage (obligatoire sur les deux pages) |
| `supabase-client.js` | **Nouveau** — connexion à Supabase (obligatoire sur les deux pages) |
| `infinite-scroll.js` | Défilement infini (listes longues) |
| `media-gallery.js` | Galerie médias avec compression des photos |
| `data.js` | Connexion Supabase (projet `arm-boua`), logo, bureau, programme, régions |
| `manifest.json`, `sw.js` | Installation de l'application sur téléphone |
| `modernes.js` + `modernes.css` | **Nouveau** — fonctions modernes et Android du site public |
| `admin-plus.js` + `admin-plus.css` | **Nouveau** — compléments du tableau de bord |
| `partage-qr.png`, `icon-android-192.png`, `icon-android-512.png`, `icon-iphone-180.png` | **Nouveau** — QR code du site, icônes Android et iPhone |
| `logo.png`, `icon-192.png`, `icon-512.png` | Logo et icônes |

⚠️ Ces fichiers **remplacent entièrement** la version en ligne : glisse-les tous en même temps, sans en oublier, en particulier `supabase-client.js`, `utils.js` et `video-embed.js`.

## 2. Ce qui a été corrigé
- **Faille de sécurité du chat** : un message piégé pouvait exécuter du code chez tous les visiteurs et dans le tableau de bord. Tout texte est désormais neutralisé avant affichage (site et admin).
- **Faux formulaire de carte bancaire supprimé** : il demandait un vrai numéro de carte sans encaisser d'argent. Remplacé par un vrai lien de paiement (Stripe Payment Link, PayPal…) que tu colles dans l'admin. Tant qu'aucun lien n'est renseigné, le site propose Mobile Money et virement.
- **Statistiques bloquées à 0** : corrigé (calculées par la base).
- **Total des dons fiable** : il n'augmente que quand tu confirmes un don réellement reçu, et diminue si tu annules ou supprimes.
- **Bouton « Modifier » des actualités** : fonctionne maintenant avec les apostrophes.
- **Doublons après reconnexion** : supprimés.
- **Contenu invisible** : le bureau ou le programme modifiés depuis l'admin pouvaient rester transparents à cause de l'animation. Corrigé.
- **Messages de succès trompeurs** : en cas d'échec d'envoi, le visiteur voit maintenant une erreur au lieu de « Merci ».
- **Mise en cache** : le service worker ne met plus en cache les échanges Supabase (temps réel et connexion admin).
- **ARM TV** : plus besoin de créer d'index ; écran d'attente quand la playlist est vide.

## 3. Nouveautés réintégrées / ajoutées
- Mode clair / sombre (bouton 🌙), polices Fraunces + Inter, logo affiché en entier.
- Dons : carte (lien externe), **Mobile Money (Orange Money, Moov Money, Wave)**, virement BMS, avec déclaration du don et référence.
- Adhésion en **3 étapes** (Identité → Localisation → Envoi) avec récapitulatif et consentement.
- Recherche dans le bureau et les actualités, partage des actualités (WhatsApp / partage du téléphone).
- Statistiques publiques en temps réel sur l'accueil.
- Admin : numéros Mobile Money et lien de paiement carte modifiables, modification des vidéos ARM TV, réordonnancement (↑ ↓) du bureau et du programme, bouton « 📋 Lien » dans la galerie pour réutiliser une photo dans une actualité.

## 4. Base de données Supabase
- Projet : **arm-boua** (offre gratuite, région Irlande). Tables, droits et stockage des photos sont **déjà installés**.
- `supabase-schema.sql` est la sauvegarde de cette structure : ne le relance pas sur le projet existant.
- Un visiteur peut envoyer une adhésion, un don, un message ou un chat, mais ne peut jamais lire les adhésions, dons et messages. Seul l'administrateur le peut.
- Les statistiques sont calculées par la base : personne ne peut les truquer.
- La clé « publishable » de `data.js` est publique par nature. Ne mets **jamais** une clé « secret » ou « service_role » dans ces fichiers.
- **Offre gratuite** : Supabase met en pause un projet resté inactif. Si le site n'affiche plus rien, ouvre supabase.com et clique sur **Restore / Resume**.

## 5. Créer l'administrateur (une seule fois, obligatoire)
1. supabase.com → projet **arm-boua** → **Authentication** → **Users** → **Add user** → **Create new user**.
2. Email : `admin@arm-mali.org` — mot de passe : long et unique, connu de toi seul.
3. Coche **Auto Confirm User**, puis valide.
4. **Authentication** → **Sign In / Providers** : désactive **Allow new users to sign up**.

## 6. Connexion administrateur
Sur `/admin.html`, tu ne tapes que le mot de passe. Pour le changer : 🛠️ Contenu du site. Ne l'écris jamais dans un fichier du dépôt : il est public.

## 7. Après la mise en ligne, dans l'admin → 🛠️ Contenu du site
Renseigne : IBAN BMS, numéros Orange Money / Moov Money / Wave, et (si tu en as un) le lien de paiement carte. Tant qu'ils sont vides, le site affiche « à renseigner par l'administrateur ».

## 8. Paiement par carte réel
Le plus simple : crée un **Stripe Payment Link** (ou un bouton de don PayPal) avec montant libre, puis colle le lien `https://…` dans l'admin. Le visiteur paie sur la page sécurisée du prestataire ; vérifie ensuite les paiements dans ton espace Stripe/PayPal.

## 9. Publier des vidéos YouTube, Facebook, Instagram, TikTok et X
Admin → onglet **🎬 Vidéos & ARM TV** → « Publier une vidéo » :
1. **Colle le lien** de la vidéo. La plateforme est reconnue automatiquement et un **aperçu** s'affiche.
2. Donne un **titre** et un **thème**.
3. Coche où la publier : **🎬 Vidéothèque du site** et/ou **📺 ARM TV**.
4. **🚀 Publier maintenant** (visible tout de suite) ou **Enregistrer sans publier** (brouillon).

Dans la liste : **✔ Publier**, **⏸ Retirer** (la vidéo disparaît du site sans être effacée), **✎ Modifier**, **🗑 Supprimer**, et des filtres par plateforme.

**Liens acceptés**
| Plateforme | Exemple de lien qui fonctionne |
|---|---|
| YouTube | `youtube.com/watch?v=…`, `youtu.be/…`, `youtube.com/shorts/…`, `youtube.com/live/…` |
| Facebook | `facebook.com/…/videos/…`, `facebook.com/watch?v=…`, `facebook.com/reel/…`, `fb.watch/…` |
| Instagram | `instagram.com/p/…`, `instagram.com/reel/…` |
| TikTok | `tiktok.com/@compte/video/123…` (pas les liens courts `vm.tiktok.com` : ouvre-les d'abord, puis copie le lien complet) |
| X / Twitter | `x.com/compte/status/123…` (X affiche le post entier, texte + vidéo) |
| Fichier | lien direct `.mp4` / `.m3u8` (Supabase Storage, Cloudflare Stream…) |

**Bon à savoir**
- La vidéo doit être **publique** sur le réseau social. Une vidéo privée, réservée aux amis ou dont l'intégration est désactivée par son auteur ne pourra pas être lue sur le site.
- **ARM TV enchaîne automatiquement** les vidéos YouTube et les fichiers. Facebook, Instagram, TikTok et X ne signalent pas la fin d'une vidéo : renseigne la **durée (en minutes)** pour qu'ARM TV passe à la suivante, sinon les visiteurs utilisent ⏮ ⏭.
- **Miniature** : automatique pour YouTube. Pour les autres, envoie une image dans « Galerie médias », clique « 📋 Lien » et colle-la dans « Miniature ».
- **Direct** : la zone « Diffusion en direct » accepte maintenant un lien **YouTube Live** ou **Facebook Live**, en plus des flux `.m3u8`.
- Seul l'administrateur peut publier une vidéo.

## 10. Nouveautés de la version 8
**Site public** : barre de navigation en bas sur téléphone, touche Retour d'Android qui ferme les fenêtres, raccourcis par appui long sur l'icône, partage avec QR code et WhatsApp, lecture vocale des actualités, ajout à Google Agenda, compte à rebours des événements, montant en FCFA, boutons Copier, texte plus grand, bandeau hors connexion, brouillon d'adhésion.

**Installation** : bouton « 📲 Installer l'application » sur tous les appareils (accueil, menu, pied de page). Installation directe quand le navigateur le permet, sinon guide pour Android, iPhone et ordinateur. Dans l'application déjà installée, il propose l'installation sur un autre appareil (QR code).

**Tableau de bord** : ajouter et modifier une adhésion ou un don, rechercher dans toutes les adhésions, répondre à un message, écrire dans le chat au nom de l'A.R.M, choisir une photo depuis un formulaire, annuler la modification d'une actualité, et télécharger une sauvegarde complète (Statistiques).
Dans « Contenu du site » : annonce en haut du site, textes de l'accueil, réseaux sociaux, sections à afficher ou à masquer.

**Base de données** : rien à changer, aucun fichier SQL à relancer.

**Revenir en arrière** : dans `index.html`, enlève les lignes `modernes.css` et `modernes.js` ; dans `admin.html`, les lignes `admin-plus.css` et `admin-plus.js`.
