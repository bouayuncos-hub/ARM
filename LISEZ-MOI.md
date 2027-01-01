# A.R.M — Alliance pour le Rassemblement Malien — Site web + tableau de bord

## 1. Fichiers à mettre à la racine du dépôt GitHub (tous)
| Fichier | Rôle |
|---|---|
| `index.html` | Site public (accueil, programme, bureau, adhésion, actualités, vidéos, chat, contact) |
| `app.js` | Logique du site public |
| `videos.js` + `photos.js` | Rubrique Médias (vidéos et photos) |
| `membre.html` + `membre.js` | Espace membre : carte et certificat en PDF, contrôle des cartes par QR code |
| `documents.js` | Fabrication des PDF (site et admin) |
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

## 4. Base de données Supabase
- Projet : **arm-boua** (offre gratuite, région Irlande). Tables, droits et stockage des photos sont **déjà installés**.
- `supabase-schema.sql` est la sauvegarde de cette structure : ne le relance pas sur le projet existant.
- Un visiteur peut envoyer une adhésion, un message ou un chat, mais ne peut jamais lire les adhésions et messages. Seul l'administrateur le peut.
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

## 9. Publier des vidéos YouTube, Facebook, Instagram, TikTok et X
Admin → onglet **🎬 Vidéos** → « Publier une vidéo » :
1. **Colle le lien** de la vidéo. La plateforme est reconnue automatiquement et un **aperçu** s'affiche.
2. Donne un **titre** et un **thème**.
3. **🚀 Publier maintenant** (visible tout de suite) ou **Enregistrer sans publier** (brouillon).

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
- **Miniature** : automatique pour YouTube. Pour les autres, envoie une image dans « Galerie médias », clique « 📋 Lien » et colle-la dans « Miniature ».
- Seul l'administrateur peut publier une vidéo.

## 10. Nouveautés de la version 8
**Site public** : barre de navigation en bas sur téléphone, touche Retour d'Android qui ferme les fenêtres, raccourcis par appui long sur l'icône, partage avec QR code et WhatsApp, lecture vocale des actualités, ajout à Google Agenda, compte à rebours des événements, texte plus grand, bandeau hors connexion, brouillon d'adhésion.

**Installation** : bouton « 📲 Installer l'application » sur tous les appareils (accueil, menu, pied de page). Installation directe quand le navigateur le permet, sinon guide pour Android, iPhone et ordinateur. Dans l'application déjà installée, il propose l'installation sur un autre appareil (QR code).

**Tableau de bord** : ajouter et modifier une adhésion, rechercher dans toutes les adhésions, répondre à un message, écrire dans le chat au nom de l'A.R.M, choisir une photo depuis un formulaire, annuler la modification d'une actualité, et télécharger une sauvegarde complète (Statistiques).
Dans « Contenu du site » : annonce en haut du site, textes de l'accueil, réseaux sociaux, sections à afficher ou à masquer.

**Base de données** : rien à changer, aucun fichier SQL à relancer.


## 11. Version 11 : dons et ARM TV supprimés
Les fonctions « Faire un don » et « ARM TV » (avec le direct) sont retirées du site et du tableau de bord. La Vidéothèque reste. L'ancienne version est conservée dans l'historique GitHub.

## 12. Version 12 : numéro d'adhésion, carte, certificat et médias
**Numéro unique** : la base donne un numéro `ARM-ANNÉE-00001` quand l'administrateur valide une adhésion. Il ne change plus jamais. La même personne (nom, prénom, téléphone) ne peut pas avoir deux numéros.

**Membre** : après sa demande, il reçoit un code privé de 16 caractères. Une fois validé, il ouvre `membre.html`, saisit son code et télécharge sa carte et son certificat. La photo de la carte est facultative et reste sur son appareil.

**Administrateur** : onglet Adhésions, sous chaque membre validé : 🪪 Carte, 📜 Certificat, 💬 Envoyer le lien (WhatsApp). Refuser ou supprimer une adhésion ferme l'espace du membre et rend sa carte non valide au contrôle.

**Signature** : gardée dans la base privée, modifiable dans « Contenu du site ». Ne la mets jamais dans ce dépôt : il est public.

**Médias** : les photos publiées depuis l'onglet Photos (bouton ✅ / 🚫, légende) et les vidéos (lien ou fichier MP4 / WebM de 50 Mo maximum).

## 13. Version 13 : installation en un clic
Un clic sur « 📲 Installer » suffit avec Chrome, Edge, Samsung Internet et les navigateurs de la même famille. Depuis Firefox, Facebook ou Instagram, le site s'ouvre dans Chrome (Android) ou Edge (Windows), qui propose l'installation. Sur iPhone, iPad et Safari Mac, Apple interdit l'installation automatique : un guide court s'affiche.
Lien à partager pour proposer directement l'installation : `https://arm-boua.vercel.app/?installer=1`

## 14. Version 14 : registre des cartes et certificats
**Membre** : son code est gardé sur son appareil (il peut refuser). Il ouvre « Espace membre », touche son nom et télécharge sa carte et son certificat.

**Administrateur** : onglet « 🪪 Cartes et certificats ». Chaque membre validé y entre tout seul : numéro, date, téléchargements faits par le membre, PDF à retélécharger, export Excel. Si l'adhésion est refusée ou supprimée, l'archive reste et ses PDF portent la mention « ARCHIVE — ADHÉSION NON ACTIVE ».

Les PDF sont refaits à l'identique à chaque demande, avec la signature enregistrée à ce moment-là. La photo ajoutée par le membre reste sur son appareil : elle n'apparaît pas sur la copie de l'administrateur.

**À faire une fois** : exécuter la section « Registre des cartes et certificats » de `supabase-schema.sql` dans Supabase.
