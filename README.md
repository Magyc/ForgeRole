# ForgeRôle

Outil de gestion de GN : présentation publique, espace joueurs et espace ORGA, pour **plusieurs GN à la fois**. Chronophages est le premier GN de la plateforme.

## Plusieurs GN (ForgeRôle)

- Chaque GN a ses propres réglages (dates, lieu, textes, budget de points), archétypes, compétences, tâches, annonces, documents, espace ORGA et page équipe. Rien ne passe d'un GN à l'autre : c'est la base de données qui le garantit.
- Chaque personne a **un seul compte** : un profil général (nom, contacts, infos personnelles, photo) et, dans chaque GN où elle participe, son rôle, sa fiche de perso, ses BG, ses tâches et la validation de son inscription.
- Les rôles **joueur, ORGA et ORGA+ sont donnés GN par GN** : on peut être ORGA+ sur un jeu et joueur sur un autre.
- L'**Admin ForgeRôle** (global) gère tous les comptes, nomme l'équipe orga de chaque GN et a les droits ORGA+ partout.
- **Profil général** (menu ForgeRôle > Mon profil) : identité, contacts, urgence, santé, Discord et photo, saisis une seule fois pour tous les GN. **Mon inscription** (menu du GN) : statut de l'inscription dans ce GN, ORGA référents, remarques pour l'orga, quitter le GN.
- Bouton **« S'inscrire à ce GN »** sur la page de chaque jeu (même sans compte : l'inscription se termine après la création du compte). Un **nombre de places** peut être fixé ; au-delà, les inscriptions passent en **liste d'attente** si le module est coché (désactivé par défaut depuis le 20/12 ; sinon un GN complet refuse les inscriptions), et un ORGA+ donne une place en validant l'inscription. Le module « Groupes d'amis » est lui aussi désactivé par défaut ; les GN qui s'en servaient les gardent activés.
- Après connexion, si l'on participe à plusieurs GN, on choisit son jeu ; le bouton « Changer de jeu » permet aussi de s'inscrire à un autre GN publié.
- **Page d'accueil** (`index.html`) : les prochains GN (places restantes, PNJ recherchés, invitation, âge minimum), « Comment ça marche » en 3 étapes, ce que ForgeRôle apporte aux orgas, et les GN passés.
- **Page publique d'un GN** : `gn.html?g=<adresse du GN>` (par exemple `?g=chronophages`).
- Menu **ForgeRôle** (Admin ForgeRôle, accessible sans entrer dans un GN) : Mon compte (Mes jeux, Mon profil) puis Administration (Tableau de bord, **GN**, **Comptes**, Demandes reçues, Réglages du site) (tous les comptes, leurs GN et rôles, Admin ForgeRôle, suppression).
- Page GN : créer un GN (en partant de zéro ou en reprenant les règles d'un autre : budget, archétypes, compétences avec prérequis, tâches), le publier, l'archiver, le dupliquer, le supprimer, et nommer son équipe orga.
- **Apparence et modules** (ORGA+, dans « Infos du GN », onglets Apparence et Modules) : couleur principale, ambiance (Sombre, Nuit bleue, Forêt, Braise, Brume), logo et bannière de chaque GN ; modules activables par GN (Compétences, BG, Tâches, Page équipe, Documents publics). Un module désactivé disparaît des menus et des pages, ses données sont gardées. Logo et bannière sont rangés dans le bucket `documents` sous `<gn>/apparence/`.
- **Inscriptions** (ORGA+, dans « Infos du GN », onglet Inscriptions et tarifs) : places joueurs et PNJ (liste d'attente séparée), prix joueur et PNJ, lien de billetterie, inscription directe ou sur invitation (code d'invitation dans la table `gn_codes`, vérifié par la fonction `rejoindre_gn`). Pas de fiche perso en liste d'attente ni pour les PNJ. Page « Liste d'attente » par ordre d'arrivée. Dans « Équipe orga », l'ORGA+ nomme ses ORGA parmi les inscrits (seul l'Admin ForgeRôle nomme les ORGA+).
- **Fiche perso réglable** (ORGA+, menu « Modèles de fiches ») : champs propres au GN (texte court, texte long, nombre, liste de choix ; aide ; obligatoire), rangés dans `gns.champs_fiche` et `personnages.champs`. Nom et âge toujours demandés. Statut vivant/mort réglé par les ORGA. **Suites de GN** : `gns.suite_de` et `annees_ecoulees` ; un joueur reprend son perso vivant avec la fonction `importer_perso` (âge avancé, archétype retrouvé par son nom, compétences à rechoisir).
- **Sécurité des comptes** : mots de passe de 10 caractères minimum avec minuscule, majuscule et chiffre (règles cochées pendant la saisie). Dans « Mon profil », chacun change son mot de passe ou supprime son compte (refusé s'il est le seul ORGA+ d'un GN en cours, fonction `supprimer_mon_compte`). Les suppressions définitives de l'Admin ForgeRôle (GN, comptes) demandent de retaper son mot de passe.
- **Désactivation et journal** : un ORGA+ « supprime » son GN en le désactivant (`desactiver_gn`) : il disparaît pour tous, rien n'est effacé, et seul l'Admin ForgeRôle le réactive. Toutes les actions des ORGA, ORGA+ et de l'Admin ForgeRôle sont notées dans le journal (table `journal`, remplie par un déclencheur), consultable par l'ORGA+ (menu « Journal »).
- **Âge minimum et sexe** : âge minimum facultatif par GN (`gns.age_min`, inscription refusée si la personne est trop jeune le premier jour du jeu) ; sexe du personnage (homme, femme, non genré). Jauges de remplissage joueurs et PNJ en haut du tableau de bord orga.
- **Contact et demandes** : page `contact.html` (motifs : ouvrir un GN, question, partenariat, problème, autre ; champs adaptés ; anti-spam par champ piège, délai minimum et limite de 3 demandes par e-mail et par jour dans `envoyer_demande`). L'Admin ForgeRôle suit les demandes dans « Demandes » (statuts, filtres, réponses gardées dans l'historique, notes internes, bouton « Créer ce GN » qui préremplit la création). La réponse part par e-mail avec un lien vers le site.
- **Aide et suggestions (lot Q)** : page publique `aide.html` (+ `js/aide.js`) avec premiers pas, tutos joueur et orga, un guide par rôle (joueur, PNJ, ORGA, ORGA+, référent bien-être, gérant de vitrine ; l'admin ForgeRôle est seulement présenté en une ligne) décrivant chaque page (ancres `p-<vue>`), la liste des modules, une FAQ et une recherche. Dans l'espace, le pied du menu a « Aide sur cette page » (`aide.html?page=<vue>&role=<rôle>`) et « Suggérer une amélioration » : une demande de motif `suggestion` (5 par jour et par e-mail, à part des 3 autres demandes) avec la page, le GN et le rôle, dans les Demandes reçues de l'Admin ForgeRôle. Le motif existe aussi sur `contact.html`. À tenir à jour quand une page ou un module change.
- **Dons** : lien réglable par l'Admin ForgeRôle (table `forge_reglages`, dans « Réglages du site »), affiché sur l'accueil et le contact. « Suite de » et « années écoulées » sont réservés à l'Admin ForgeRôle.
- **GN passés** : page « Fin du GN » de l'ORGA+ (statut final vivant/mort de chaque perso, export complet en ZIP : tableur, JSON, BG et documents, puis clôture via `cloturer_gn`). Un GN terminé est en lecture seule pour tous sauf ses ORGA+ (déclencheur `bloquer_si_clos`) et apparaît dans les GN passés. Chaque joueur retrouve ses GN passés (perso, BG, statut final) dans « Mes jeux ». L'Admin ForgeRôle a un bouton « Créer la suite ».
- **Tickets et responsabilités** : chaque personne connectée écrit à ForgeRôle et suit ses échanges dans « Mes demandes » ; dans un GN, joueurs et PNJ posent leurs « Questions aux orgas », traitées par les ORGA+ (page « Questions des joueurs »). Une réponse du demandeur rouvre la demande (déclencheur `suivi_demande`). L'ORGA+ confie à chaque ORGA, dans « Équipe orga », des responsabilités en plus (`participations.droits`, fonction `a_droit`) : voir tous les joueurs, gérer les inscriptions, annonces, archétypes et compétences, questions, suppressions.
- **Durées de conservation** : `entretien_quotidien()` (à planifier chaque nuit avec pg_cron) efface santé, régime et contact d'urgence 3 mois après le dernier GN, et gère les comptes sans connexion depuis 2 ans : rappel par e-mail un mois avant, dernier rappel 7 jours avant, puis suppression (jamais pour un Admin ForgeRôle ni un compte inscrit à un GN en cours ou à venir). Les e-mails attendent dans la table `courriels` ; la fonction `forge-envoi` les envoie. Les règles sont expliquées aux joueurs sur « Mon profil ».
- **Jamais de frais de stockage** : Cloudflare R2 n'a pas de plafond de dépenses, donc le site s'arrête avant. Chaque envoi est noté (`stockage_objets`, taille vérifiée ensuite sur R2 par `forge-envoi`) ; `reserver_stockage` refuse au-delà de 9 Go (sauvegardes comprises), 50 Mo par fichier, 200 envois par personne et par jour, et compte les opérations du mois. Jauge pour l'Admin ForgeRôle dans « Réglages du site », e-mail d'alerte à 80 %. Sauvegardes : 30 jours et 1 Go maximum.
- **Accès aux coordonnées** (`coordonnees_ouvertes`) : 3 mois après la fin d'un GN, il n'ouvre plus à ses orgas les coordonnées ni la santé de ses inscrits ; les dates d'un GN passé depuis ce délai ne changent plus que par l'Admin ForgeRôle.
- **Nettoyage RGPD** (`nettoyage_rgpd`) : santé, régime et contacts d'urgence effacés 3 mois après le dernier GN de la personne, sauf inscription à un GN en cours ou à venir. À programmer chaque nuit avec pg_cron : `select cron.schedule('nettoyage-rgpd', '0 3 * * *', 'select public.nettoyage_rgpd()');`
- **PNJ** (module activable) : page « PNJ » pour les ORGA, fiche PNJ réglable par l'ORGA+ (menu « Modèles de fiches », `gns.champs_pnj`, table `fiches_pnj`) remplie par le PNJ (« Ma fiche PNJ ») et ses ORGA. Les PNJ n'ont ni fiche perso ni BG. Tri par colonne sur les pages Joueurs et PNJ, filtre « Mineurs le jour du jeu », menu « Changer de GN » dans l'en-tête.
- **Vitrine** : page `calendrier.html` (GN à venir mois par mois, « Ajouter à mon agenda » en .ics fabriqué dans le navigateur) et annuaire `partenaires.html` (artisans, costumiers, lieux, boutiques, associations, affiliés ; filtre par catégorie). L'Admin ForgeRôle gère les partenaires dans « Partenaires » (table `partenaires`, logos dans `documents/forge/partenaires/`). Un partenaire avec un **encart** en cours (`encart_jusqu_au`, forfait annuel) apparaît à tour de rôle en bas des pages publiques (accueil, calendrier, page des GN), jamais dans les espaces connectés, sans cookie ni comptage ; ses liens portent `rel="sponsored"`.
- **Discord** : lien du GN réglé par l'ORGA+ (« Infos du GN », table `gn_discord`), visible des inscrits dans leur espace et, si coché, sur la page publique ; lien du Discord de ForgeRôle ou de l'asso dans « Réglages du site » (bloc sur l'accueil).
- **Accueil du serveur Discord de ForgeRôle** (`forge-discord`, `installerForge`) : messages illustrés (`img/discord/`), règles de vie (`REGLES`), questions d'arrivée et rôles au choix sans aucun droit (`QUESTIONS`), filtre AutoMod (`filtres`), sondage mensuel et soirée des orgas en option, liste hebdomadaire des GN avec des places (`publierRecherche`, case `gns.discord_recherche`). Après un changement, augmenter `VERSION_ACCUEIL` : le serveur Discord (test ou production) se met à jour à la publication, comme avec le bouton « Recréer les salons et rôles manquants ». L'acceptation obligatoire des règles s'active à la main sur Discord.
- **Lettres d'infos** : une annonce peut partir aussi par e-mail (tous les inscrits, joueurs, PNJ, liste d'attente ou orgas) ; l'Admin ForgeRôle envoie la lettre de ForgeRôle aux abonnés (case à la création du compte ou dans « Mon profil », décochée par défaut) ou, pour une info importante sur le service, à tous les comptes. Fonction `envoyer_lettre` (5 lettres par jour au plus), historique dans `lettres`. Chacun peut refuser les lettres des GN dans son profil. Les e-mails respectent un plafond sur 24 heures (`forge_reglages.courriels_par_jour`, 280 par défaut pour l'offre gratuite de Brevo) ; les lettres passent après les e-mails du service.
- **Outils des orgas** (modules activables par GN, désactivés par défaut, dans « Infos du GN » > Modules) :
  - **Liens entre persos** (table `liens_persos`) : alliés, rivaux, famille, amour, dette, secret ; page « Liens entre persos » avec carte des relations (SVG) et liste ; les liens « connus » apparaissent sur la fiche du joueur (`mes_liens`).
  - **Suivi des paiements** (table `paiements`, `paiements_gn`) : montant attendu (tarif du GN par défaut), payé, moyen, référence, note visible de la personne ; import du CSV de la billetterie (HelloAsso…) rapproché par e-mail ou nom ; export tableur. Responsabilité « Suivre les paiements » confiable à un ORGA.
  - **Formulaires** (tables `formulaires`, `formulaire_reponses`, `js/formulaires.js`) : questions posées à tous les joueurs, aux PNJ ou à certains groupes ; publication avec e-mail et message Discord, date limite, relance une fois par jour, synthèse, export tableur, anonymat possible (3 réponses au moins pour les lire). Droit ORGA `formulaires`. Réponses effacées 3 mois après le GN.
  - **PAF solidaire** (module `solidaire`, avec `paiements` ; colonnes `paiements.solidaire_statut` et `solidaire_prix`) : demandée à l'inscription (`demander_solidaire`), toujours validée par un orga chargé des paiements (`proposer_solidaire` : prix fixe = accordée, autre prix = proposition que la personne accepte avec `repondre_solidaire`). Réglages facultatifs `gns.solidaire_prix` et `solidaire_places`. Donner plus est libre : le surplus se calcule à l'affichage (payé moins prix de base).
  - **Logistique** (table `logistique`, `logistique_gn`, `covoiturages`) : page « Venir au GN » (arrivée, départ, repas cochés, couchage, covoiturage visible des autres si la personne le veut) ; tableau et totaux pour les orgas (régimes réservés aux ORGA chargés des inscriptions) ; l'ORGA+ règle les repas et couchages proposés.
  - **Trombinoscope** (`participations.trombi_accord`, `trombinoscope`) : seulement les personnes qui cochent leur accord ; leur photo devient lisible des membres du GN (`photo_trombi`).
  - **Retours après le jeu** (table `retours`, `retours_gn`) : ouverts après le dernier jour ou la clôture, note sur 5 + questions réglables (Modèles de fiches > Questionnaire de retour), anonyme possible, accord pour être cité.
  - **Page souvenir** (`gns.souvenir`) : mot de l'orga, photos (`documents/<GN>/souvenir/`) et citations tirées des retours, en haut de la page publique une fois le GN terminé.
  - Sans module : **export PDF** des fiches (fenêtre d'impression du navigateur : joueur, fiche d'un joueur avec ou sans fiche secrète, toutes les fiches affichées sur la page Joueurs) et **recherche globale** des orgas (champ en haut du menu : participants, persos, liens, documents, espace ORGA, annonces, compétences, tâches).
- **Statistiques** (menu Administration de l'Admin ForgeRôle, `js/pages-stats.js`, fonction `stats_detaillees`) : fréquentation (comptes, inscriptions, connexions, parcours, fidélité), tableau comparé des GN (export tableur), modules activés et vraiment utilisés, e-mails par GN et par type. Des totaux seulement. Chaque e-mail de la table `courriels` porte son `gn_id` (retrouvé dans son lien par le déclencheur `courriel_gn`, ou donné à `ajouter_courriel`) ; à l'envoi il est compté dans `stats_courriels` (jour, GN, type), qui reste après l'effacement des e-mails à 3 mois. Les e-mails bien-être y sont rangés dans « autre » : l'admin ne doit pas savoir qu'un GN a eu un signalement. **Nouveau module** = l'ajouter aussi dans `usages` (`stats_detaillees` et démo) et `UNITES`.
- **Pages en onglets** : `ongletsHtml(page, [[clé, libellé, alerte]])` et `brancherOnglets()` (`js/espace.js`) montrent les blocs dont `data-panneau` contient la clé. Pour les pages de `ONGLETS_DANS_ADRESSE`, l'onglet est aussi dans l'adresse (`#site/emails`, `#evenement/discord`), ce qui permet un lien direct. Les tests ouvrent chaque onglet et signalent un onglet vide.
- Un GN est en **brouillon** (visible de son équipe seulement), **publié** (page publique et inscriptions ouvertes) ou **archivé**.

## Ce que fait le site

**Page publique de chaque GN** (`gn.html`) : tout sur une seule page. En haut, le compte à rebours et le bouton d'inscription. Ensuite une fiche « en bref » (dates, lieu, places, tarifs, âge minimum, mode d'inscription, billetterie), la présentation du jeu, les infos pratiques, l'équipe orga et les documents de jeu. Tout ce contenu se modifie depuis l'espace ORGA, sans toucher au code.

**L'équipe orga** : présentée directement sur la page du GN (photo, rôle, présentation), gérée par les ORGA+. L'ancienne adresse `equipe.html` renvoie vers cette rubrique.

**Espace joueur** (`espace.html`, après connexion) :
- date de l'événement et **liste de tâches** avec échéances et compte à rebours (certaines se cochent toutes seules, d'autres sont cochées par le joueur) ;
- communications des ORGA ;
- profil (nom, prénom, téléphone, contact d'urgence, régime, infos médicales…) ;
- photo de profil facultative (réduite automatiquement) ;
- fiche de personnage (concept, ancre temporelle, histoire) et **choix des compétences** avec un budget de points (10 par défaut), puis envoi aux ORGA ;
- l'archétype est attribué par les ORGA ; une fois la fiche validée (« Fiche PJ validée »), elle est verrouillée pour le joueur ;
- téléchargement de son BG ;
- envoi de documents aux ORGA (autorisation parentale, certificat…), si le module « Documents à recevoir » est activé.

**Lecture des documents** : les PDF, documents Word (.docx), textes et images s'ouvrent directement dans le site avec le bouton « Lire », sans téléchargement.

**Quatre rôles** :

| | ORGA | ORGA+ | Admin ForgeRôle |
|---|:-:|:-:|:-:|
| Voir les joueurs | ses joueurs | tous | tous |
| Fiche perso, fiche secrète, archétype, compétences (dans le budget) | ses joueurs | tous | tous |
| Dépasser le budget de points (avec une note signalée aux ORGA) | — | ✔ | ✔ |
| Validation « ORGA référent » des fiches et des BG | ses joueurs | ses joueurs | ses joueurs |
| Validation « ORGA+ » des fiches et des BG | — | ✔ | ✔ |
| Déposer des BG et des documents | ✔ | ✔ | ✔ |
| Voir et valider les inscriptions (infos personnelles) | — | ✔ | ✔ |
| Attribuer les ORGA référents | — | ✔ | ✔ |
| Supprimer des documents et des BG | — | ✔ | ✔ |
| Publier des annonces, modifier la date et le lieu | — | ✔ | ✔ |
| Créer archétypes et compétences, régler coûts et points | — | ✔ | ✔ |
| Page Administration : gérer les comptes et les rôles dans chaque GN | — | — | ✔ |

**ORGA référents et double validation** : chaque joueur est suivi par un ou plusieurs ORGA référents (attribués par les ORGA+) ; le joueur voit qui ils sont. Les fiches de personnage et les BG passent par une double validation : ORGA référent puis ORGA+. Dès la première validation, la fiche est verrouillée pour le joueur ; un BG n'est visible par le joueur qu'une fois doublement validé. Les inscriptions (infos personnelles) sont validées par un ORGA+ et repassent en attente si le joueur les modifie.

Ces règles sont appliquées par la base de données elle-même (Supabase), pas seulement par l'affichage.

**Espace organisateurs** :
- tableau de bord avec statistiques (inscrits, profils complets, persos à relire/validés, BG fournis, régimes, âges, archétypes, persos en fin de vie) ;
- liste des joueurs avec recherche et export CSV (pour un tableur) ;
- fiche joueur : modifier le profil (ORGA+), valider le personnage et laisser un message, déposer le BG, **fiche secrète** invisible du joueur (années de vie, traits secrets, notes) ;
- **page Administration** (admin) : tous les comptes avec rôle, date d'inscription, dernière connexion, e-mail confirmé ou non ; changer un rôle, envoyer un lien de mot de passe, supprimer un compte, exporter la liste ;
- annonces aux joueurs ;
- **tâches des joueurs** (ORGA+) : créer, modifier, dater les tâches et voir qui ne les a pas encore faites ;
- **équipe orga** (ORGA+) : gérer la page publique de l'équipe ;
- **espace ORGA privé** pour stocker les documents de travail (BG, lore, logistique, scénario, règles…) ;
- documents publics du site ;
- réglages de l'événement et des textes de la page d'accueil.

## Essayer tout de suite : le mode démo

Tant que `js/config.js` est vide, le site tourne en **mode démo** : des données fictives sont enregistrées dans votre navigateur uniquement. Sur la page de connexion, des boutons permettent de se connecter en un clic comme Admin ForgeRôle, ORGA+, ORGA ou joueur (mot de passe : `demo`). La démo contient deux GN publiés (Chronophages et Les Brumes d'Arvel) et un brouillon (Chronophages II) ; Léa Dumas est ORGA sur Chronophages et ORGA+ sur les Brumes, Alice Martin joue aux deux. Chronophages contient aussi 50 joueurs fictifs (profils plus ou moins complets, fiches à différents stades, BG, dépassements de points…) pour tester le site avec du monde.

Pour l'ouvrir sur votre ordinateur, dans le dossier du site :

```
python3 -m http.server 8000
```

puis ouvrez http://localhost:8000 (ouvrir directement le fichier `index.html` ne marche pas, il faut ce petit serveur).

## Mise en ligne réelle (gratuite)

Tout tourne sur des offres gratuites ; seul le nom de domaine est payant.

| Service | Rôle |
|---|---|
| **Supabase** (région Irlande, eu-west-1) | Comptes, base de données, fonctions serveur `forge-envoi` (e-mails, purge des fichiers) et `forge-fichiers` (adresses signées vers R2) |
| **Cloudflare Pages** | Pages du site, avec les en-têtes de sécurité de [`_headers`](_headers) |
| **Cloudflare R2** (juridiction UE) | Fichiers : `forge-fichiers` (privé), `forge-public` (logos, bannières, documents publics), `forge-sauvegardes` |
| **Brevo** | E-mails automatiques (300 par jour gratuits) |
| **GitHub Actions** | Met à jour la base et les fonctions à chaque push ([`supabase.yml`](.github/workflows/supabase.yml)) ; sauvegarde chiffrée chaque nuit et réveil de Supabase ([`sauvegarde.yml`](.github/workflows/sauvegarde.yml)) |

En bref :

1. Projet Supabase (région Irlande, eu-west-1). Dans **Database > Extensions**, activer **pg_cron** et **pg_net**.
2. Dans [`js/config.js`](js/config.js) : la **Project URL** et la clé **anon public** (publiques par nature). `R2_PUBLIC_URL` : l'adresse publique du bucket `forge-public` (vide = fichiers dans Supabase Storage).
3. Secrets GitHub (**Settings > Secrets and variables > Actions**) :
   `SUPABASE_DB_URL` (chaîne « Session pooler »), `SUPABASE_ACCESS_TOKEN`, `BREVO_API_KEY`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `SAUVEGARDE_MOT_DE_PASSE`, et `R2_JURIDICTION` = `aucune` seulement si les buckets ne sont pas en juridiction UE.
   Le workflow « Base et fonctions Supabase » applique alors `supabase/schema.sql` (idempotent, en une transaction) et déploie les fonctions.
4. Supabase **Authentication** : Site URL et Redirect URLs = l'adresse du site ; SMTP personnalisé Brevo (`smtp-relay.brevo.com`, port 587) pour les e-mails de confirmation et de mot de passe ; mots de passe de 10 caractères minimum avec minuscules, majuscules et chiffres.
5. R2 : règle CORS sur `forge-fichiers` autorisant `GET` et `PUT` depuis l'adresse du site.
6. Créer son compte sur le site, puis dans le **SQL Editor** :
   ```sql
   update public.profiles set super_admin = true
   where id = (select id from auth.users where email = 'votre@email.fr');
   ```
7. Dans **Réglages du site** : adresse du site, adresse d'envoi des e-mails, infos de l'association (elles remplissent les mentions légales, la politique de confidentialité et les CGU ; sans n° RNA ou SIREN, le site est présenté comme édité par un particulier, à titre non professionnel).

**E-mails automatiques** : la base les ajoute à la table `courriels` (réponse à une demande ou une question avec un bouton « Répondre sur ForgeRôle », accusé de réception avec lien de suivi pour une demande sans compte, inscription validée, fiche validée, BG disponible, rappel 3 jours avant l'échéance d'une tâche, rappels avant suppression d'un compte inactif) ; `pg_net` appelle aussitôt `forge-envoi`, et `pg_cron` relance toutes les 15 minutes. Personne ne répond par e-mail : tout se passe sur le site.

**Sécurité** : la clé « anon public » peut être publiée ; les règles de la base (RLS) décident de tout. La même fonction SQL `droit_fichier` protège les fichiers, que ce soit dans Supabase Storage ou sur R2.

## Version de test, puis production

Deux versions du site tournent en même temps, chacune avec sa propre base Supabase :

| Version | Adresse | Branche | Base Supabase |
| --- | --- | --- | --- |
| Production | https://forgerole.fr | `main` | projet « forgerole » (secret `SUPABASE_DB_URL`) |
| Test | https://test.forgerole.fr | `test` | projet « forgerole-test » (secret `SUPABASE_DB_URL_TEST`) |

Chaque nouveauté est d'abord poussée sur `test`. On l'essaie sur test.forgerole.fr (bandeau violet « Version de test »), puis on la pousse sur `main` une fois validée. `js/config.js` choisit la base d'après l'adresse du site ; le workflow `supabase.yml` met à jour la base qui correspond à la branche. Les fichiers de test sont rangés sous `test/` dans les mêmes buckets R2. La base de test reçoit aussi des données fictives (`supabase/donnees-test.sql` : 37 comptes en `@forgerole-test.invalid`, 7 GN et 6 vitrines ; pour les remettre à zéro, augmenter `version` ; si des testeurs de la bêta sont inscrits, il faut aussi l'accord de l'admin, `accord_beta` à la même version ; les vrais comptes, leurs GN et leurs vitrines sont gardés) ; aucun e-mail n'est envoyé aux adresses en `.invalid`. Ces comptes n'ont pas de mot de passe connu : l'Admin ForgeRôle les ouvre par « Changer de compte » (fonction `forge-comptes-test`, déployée sur la version de test seulement).

**Bêta** : `forge_reglages.beta` (vide sur le vrai site) est rempli par `supabase/donnees-test/beta.sql`. Tant qu'il l'est : comptes sur code, GN créés par les testeurs, e-mails vers les comptes de la version de test seulement, 500 Mo de fichiers, effacement une semaine après la date de fin. Code, date et nombre de comptes se règlent dans « Réglages du site ».

## Organisation des fichiers

| Fichier | Rôle |
|---|---|
| `index.html`, `js/accueil.js` | Accueil de ForgeRôle (liste des GN) |
| `gn.html`, `js/site.js` | Page publique d'un GN |
| `equipe.html` | Ancienne page équipe : renvoie vers `gn.html#equipe` |
| `connexion.html`, `js/connexion.js` | Connexion, inscription, mot de passe oublié |
| `espace.html`, `js/espace.js` | Espace joueur et espace ORGA : menu, navigation, pages de tous |
| `js/pages-*.js` | Pages des orgas (`participants`, `gestion`), des vitrines, de l'Admin (`admin`, `stats`) et des demandes, chargées à leur première ouverture |
| `js/ui.js` | Outils partagés (champs du profil, dates, messages) |
| `js/api.js` | Choisit le mode démo ou Supabase |
| `js/backend-demo.js` | Données fictives du mode démo |
| `js/backend-supabase.js` | Connexion à Supabase |
| `js/config.js` | Vos clés Supabase |
| `js/vendor/mammoth.browser.min.js` | Lecteur de documents Word (bibliothèque libre Mammoth) |
| `js/vendor/supabase.mjs` | Bibliothèque Supabase, servie par le site (aucun appel à un CDN) |
| `mentions-legales.html`, `confidentialite.html`, `cgu.html`, `js/legal.js` | Pages légales, complétées par les réglages de l'Admin ForgeRôle |
| `supabase/functions/` | Fonctions serveur (e-mails Brevo, fichiers R2) |
| `_headers` | En-têtes de sécurité pour Cloudflare Pages |
| `css/style.css` | Couleurs et mise en page (variables en haut du fichier) |
| `supabase/schema.sql` | Base de données et règles de sécurité |
| `supabase/appliquer.py` | Applique le schéma en un seul envoi (la base n'est verrouillée que quelques secondes) |

## Pour plus tard

- La « web application » d'événements interactifs pendant le GN pourra réutiliser les mêmes comptes et la même base Supabase.

## Après une modification du code

Les navigateurs gardent les anciens fichiers en mémoire. Après chaque modification des fichiers `js/` ou `css/`, augmentez le numéro `?v=…` partout (dans les fichiers `.html` et dans les `import` des fichiers `js/`) pour que tout le monde reçoive la nouvelle version.

## Tests automatiques

Joués à chaque publication sur `test` et `main` par `.github/workflows/tests.yml`. Un échec confirmé par un deuxième essai envoie un e-mail à `ALERTE_EMAIL`, avec PROD ou TEST dans l'objet (de même pour la surveillance du site, avec 10 minutes entre les deux essais, et la sauvegarde nocturne, 5 minutes) ; il ne bloque pas la mise en ligne, donc regarder le résultat sur `test` avant de passer en production.

- **Fichiers** (`npm run --prefix tests fichiers`) : syntaxe, numéro `?v=` unique, imports, noms inconnus, contrat « partage » entre `espace.js` et les `pages-*.js`, liens internes, copie du Markdown des e-mails.
- **Base** (`tests/base/verifier.sh`, Postgres local et vide) : `schema.sql` joué deux fois, données fictives, puis `droits.sql` (qui peut lire et modifier quoi), `irreversibles.sql` (suppression d'un compte ou d'un GN, clôture, ménage de nuit, lettres, reprise d'un perso) et `beta.sql` (règles de la bêta). Ajouter une ligne à `droits.sql` à chaque nouvelle règle d'accès, et un essai à `irreversibles.sql` à chaque nouvelle action qui efface ou envoie.
- **Site** (`node tests/site.mjs demo` ou `test`) : toutes les pages du menu de chaque rôle, sur les fichiers du dépôt en mode démo puis sur test.forgerole.fr.
- **Admin ForgeRôle** : un compte admin fictif est ouvert sur la base de test le temps du passage (`admin-fictif-ouvrir.sql`), avec la double authentification, puis verrouillé. Il n'est pas dans « Changer de compte ».
- Sur test.forgerole.fr, les tests ouvrent les comptes fictifs avec un jeton tiré au sort par le workflow et retiré à la fin (`JETON_TESTS`) : `site.mjs test` ne se lance donc que depuis GitHub Actions.

**Texte non enregistré** (`js/saisie.js`) : les formulaires avec un bouton d'envoi sont suivis automatiquement ; `action()` les considère enregistrés quand elle réussit. `data-sans-alerte` exclut un champ ou un formulaire. Un bouton qui remplit un formulaire déjà affiché se déclare dans `REMPLACEMENTS`.
