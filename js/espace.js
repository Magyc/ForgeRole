// Espace connecté : joueurs et ORGA.
import { getApi } from './api.js?v=123';
import {
  esc, fmtDateCourte, datesEvenement, compteARebours, joursAvant, texteEnParagraphes, toast, action,
  lireFormulaire, bandeauDemo, lienDiscord, champsProfilHtml, champsPseudoHtml, brancherPseudo, profilComplet, nomComplet, nomPublic, choixThemeHtml, fmtDateHeure,
  badgeStatut, age, boutonsFichierHtml, brancherBoutonsFichier, ROLES, ROLES_GN, STATUTS_GN, niveauRole, badgeRole, redimensionnerImage, avatarHtml,
  modulesActifs, choixFormuleHtml, modulesDeFormule, appliquerApparence, marqueHtml, demanderInscription, completerProfil, textePlaces, tarifsHtml,
  champsPersoHtml, donneesPerso, champsFichePnj, champsHtml, lireChamps, recrutePnj,
  demanderMotDePasse, gnTermine,
  choixDroitImageHtml, badgeDroitImage, formulaireOuvert, lienVitrine, CATEGORIES_PARTENAIRE,
} from './ui.js?v=123';
import { brancherIndicateurMdp, erreurMotDePasse } from './motdepasse.js?v=123';
import { confirmerPerte } from './saisie.js?v=123';
import { creerGroupes, cibleHtml } from './groupes.js?v=123';
import { creerEnvois, documentsManquants, concerne as concerneDoc } from './envois.js?v=123';

// Accès aux données. Dans « Voir comme un joueur » (ORGA+), js/voir-comme.js s'intercale : il ne laisse passer que des lectures.
const apiReelle = await getApi();
let vueComme = null; // { personne, inscrits, acces, retour } quand un ORGA+ regarde l'espace d'un inscrit
const api = new Proxy(apiReelle, { get: (reelle, nom) => (vueComme ? vueComme.acces(nom) : reelle[nom]) });
bandeauDemo(api);

const vue = document.getElementById('vue');
let session = await chargerSession();
if (!session) await new Promise(() => {}); // redirection vers la connexion en cours

async function chargerSession() {
  try {
    let s = await api.getSession();
    // lot W : compte protégé par la double authentification mais session ouverte sans le code → on le demande
    if (s) {
      const m = await api.mfaEtat().catch(() => null);
      if (m && m.requis === 'aal2' && m.actuel !== 'aal2') s = null;
    }
    // après la connexion, on revient à la page demandée (lien reçu par e-mail par exemple)
    if (!s) location.replace(`connexion.html${location.search || location.hash ? `?retour=${encodeURIComponent(location.search + location.hash)}` : ''}`);
    return s;
  } catch (e) {
    toast(e.message, 'erreur');
    return null;
  }
}

const niveau = () => niveauRole(session.profile.role);
const estMj = () => niveau() >= 1; // tous les organisateurs : ORGA, ORGA+, admin
const estMjPlus = () => niveau() >= 2;
const aDroit = (d) => estMjPlus() || (estMj() && !!moi().droits?.[d]);
const moi = () => session.profile;

// ---------------------------------------------------------------------
//  Fichiers chargés à la demande : espace.js ne contient que le menu, la navigation et les pages de tous ;
//  les pages des orgas, de l'Admin et des modules arrivent à leur première ouverture.
//  Dans ces fichiers, tout ce qui vient d'ici passe par « partage » ; ce qui change en cours de route, par « etat ».
// ---------------------------------------------------------------------
const VERSION = '?v=123'; // la même que dans les fichiers à la demande
const etat = {
  get gnCourant() { return gnCourant; }, set gnCourant(v) { gnCourant = v; },
  get gns() { return gns; }, set gns(v) { gns = v; },
  get mesVitrines() { return mesVitrines; }, set mesVitrines(v) { mesVitrines = v; },
  get reglagesForge() { return reglagesForge; }, set reglagesForge(v) { reglagesForge = v; },
  get nbDemandesNouvelles() { return nbDemandesNouvelles; }, set nbDemandesNouvelles(v) { nbDemandesNouvelles = v; },
  get nbVitrinesAValider() { return nbVitrinesAValider; }, set nbVitrinesAValider(v) { nbVitrinesAValider = v; },
  get nbQuestionsNouvelles() { return nbQuestionsNouvelles; }, set nbQuestionsNouvelles(v) { nbQuestionsNouvelles = v; },
  get ficheDePnj() { return ficheDePnj; }, set ficheDePnj(v) { ficheDePnj = v; },
};
const partage = () => ({
  api, vue, etat, moi, estMjPlus, aDroit, accesVue, estSuperAdmin, mod, groupesDuGn, chargerTout, chargerReglesCompetences,
  dessinerMenu, dessinerEntete, quitterEspaceGn, marquerLectureSeule, ongletsHtml, brancherOnglets, brancherTri, brancherSuppressions,
  lignesHtml, lireLignes, listeAnnoncesHtml, echeanceHtml, VERIFICATIONS, verificationsDuGn, tachesDuGn, tacheFaite,
  rendreCompetences, competencesCochees, etatValidations, validationSimple, verrouillee, nomsReferents, voirComme,
});
const dansGn = { api, vue, ongletsHtml, brancherOnglets, moi, estMj, estMjPlus, aDroit, mod: (m) => mod(m), gn: () => gnCourant };
// Fichier d'une version plus récente que cette page (site mis à jour depuis son ouverture)
const memeVersion = (m) => { if (m.VERSION !== VERSION) throw new Error('version'); return m; };
const avecPartage = async (m, plus = {}) => { memeVersion(m).brancher({ ...partage(), ...plus }); return m; };
const FICHIERS = {
  participants: async () => {
    const [m, outils] = await Promise.all([import('./pages-participants.js?v=123'), charger('outils')]);
    return avecPartage(m, { outils });
  },
  gestion: async () => avecPartage(await import('./pages-gestion.js?v=123')),
  vitrines: async () => avecPartage(await import('./pages-vitrines.js?v=123')),
  admin: async () => avecPartage(await import('./pages-admin.js?v=123')),
  stats: async () => avecPartage(await import('./pages-stats.js?v=123')),
  demandes: async () => avecPartage(await import('./pages-demandes.js?v=123')),
  // Outils (lot J) : PDF, liens, paiements, logistique, recherche, trombinoscope, retours, souvenir, dotations
  outils: async () => memeVersion(await import('./outils.js?v=123')).creerOutils({
    ...dansGn, estSuperAdmin,
    majGn: (d) => { gnCourant = { ...gnCourant, ...d }; },
    regles: () => chargerReglesCompetences(), rafraichirSession: () => rafraichirSession(),
  }),
  // Sécurité des joueurs (lot N) : charte du GN, référents bien-être, signalements confidentiels
  securite: async () => memeVersion(await import('./securite.js?v=123')).creerSecurite(dansGn),
  // Inscriptions (lot O) : groupes d'amis, FAQ du GN, import d'une liste de joueurs
  inscriptions: async () => memeVersion(await import('./inscriptions.js?v=123')).creerInscriptions(dansGn),
  // Formulaires : questions des orgas, réponses des joueurs et des PNJ
  formulaires: async () => memeVersion(await import('./formulaires.js?v=123')).creerFormulaires(dansGn),
  // « Voir comme un joueur » (ORGA+)
  voirComme: async () => memeVersion(await import('./voir-comme.js?v=123')),
};
const charges = {};
function charger(nom) {
  charges[nom] ??= FICHIERS[nom]().catch((e) => {
    delete charges[nom];
    console.error(e);
    // fichier introuvable ou d'une autre version : le site a sans doute été mis à jour, on recharge la page (une fois par minute au plus)
    let dernier = 0;
    try { dernier = Number(sessionStorage.getItem('forge.recharge')) || 0; } catch { /* navigation privée */ }
    if (navigator.onLine && Date.now() - dernier > 60000) {
      try { sessionStorage.setItem('forge.recharge', String(Date.now())); location.reload(); return new Promise(() => {}); } catch { /* navigation privée */ }
    }
    throw new Error('Cette page n\'a pas pu être chargée. Vérifiez votre connexion, puis rechargez la page.');
  });
  return charges[nom];
}
// Page rangée dans un fichier à la demande ; « fichier » sert à la préparer dès le survol du menu
const page = (fichier, fonction) => Object.assign(async (...args) => (await charger(fichier))[fonction](...args), { fichier });
// Télécharge un fichier d'avance, sans le lancer : page demandée à l'ouverture de l'espace, lien du menu survolé
const adresseFichier = (f) => `js/${['outils', 'securite', 'inscriptions', 'formulaires'].includes(f) ? '' : 'pages-'}${f}.js?v=123`;
function prechargerPage(cle) {
  const f = (VUES[cle] || VUES_FORGE[cle])?.fichier || (cle === 'accueil' && estMj() ? 'participants' : null)
    || { fiches: 'gestion', questions: 'demandes', 'questions-orga': 'demandes', demandes: 'demandes', 'mes-demandes': 'demandes' }[cle];
  if (!f) return;
  (f === 'participants' ? ['outils', f] : [f]).filter((x) => !charges[x]).forEach((x) => {
    if (document.querySelector(`link[href="${adresseFichier(x)}"]`)) return;
    document.head.append(Object.assign(document.createElement('link'), { rel: 'modulepreload', href: adresseFichier(x) }));
  });
}
const chargerTout = page('participants', 'chargerTout'); // tous les inscrits du GN, avec leur suivi

let nbSignalementsNouveaux = 0; // à côté de « Signalements » dans le menu des référents
let referentBienetre = false; // je suis référent bien-être du GN ouvert (je peux aussi rédiger la charte)
let traiteBienetre = false; // je lis les signalements du GN ouvert (référent bien-être, ou ORGA+ sans référent)
// Groupes et factions (lot P) : répartition des joueurs, contenus réservés à certains groupes
const groupesUi = creerGroupes({
  api, vue, moi, estMj, aDroit,
  participants: async () => { const { joueurs, pnjs } = await chargerTout(); return [...joueurs, ...pnjs]; },
});
let nbGroupesVisibles = 0; // un joueur ne voit « Mes groupes » que si le GN a des groupes qu'il peut voir
// Groupes du GN ouvert (vide si le module est désactivé)
// Documents demandés aux inscrits (lot W) : dépôt par chacun, vérification par les orgas
const envoisUi = creerEnvois({
  api, vue, moi, aDroit, mod: (m) => mod(m), gn: () => gnCourant,
  participants: async () => { const { joueurs, pnjs } = await chargerTout(); return [...joueurs, ...pnjs]; },
});
const groupesDuGn = () => (mod('groupes') ? api.listGroupes().catch(() => []) : Promise.resolve([]));

// ---------------------------------------------------------------------
//  Menu et navigation (#accueil, #profil, ...)
// ---------------------------------------------------------------------
// Une entrée du menu : [vue, libellé, niveau minimum (1 = ORGA, 2 = ORGA+, 3 = admin), pages de la famille].
// Famille de pages (lot 9) : plusieurs pages proches sous une seule entrée du menu. Chacune garde son adresse, ses droits
// et son module ; on passe de l'une à l'autre par la barre au-dessus de la page (#sous-menu, voir dessinerMenu).
// Menu joueur et PNJ : Accueil et Mon inscription en haut, le reste en blocs toujours dépliés
// (un PNJ a « Ma fiche PNJ » à la place de la fiche perso et du BG).
const MENU_JOUEUR_HAUT = [['accueil', 'Accueil'], ['inscription', 'Mon inscription'], ['infos', 'Infos pratiques']];
const MENU_JOUEUR = [
  ['En jeu', [
    ['personnage', 'Mon personnage', 0, [
      ['personnage', 'Ma fiche'],
      ['bg', 'Mon BG'],
      ['materiel', 'Mon matériel'],
    ]],
    ['ma-fiche-pnj', 'Ma fiche PNJ', 0, [
      ['ma-fiche-pnj', 'Ma fiche'],
      ['materiel', 'Mon matériel'],
    ]],
    ['groupes', 'Mes groupes'],
  ]],
  ['Préparer le GN', [
    ['logistique', 'Venir au GN'],
    ['mes-formulaires', 'Formulaires'],
    ['envois', 'Envoyer un document'],
    ['trombi', 'Trombinoscope'],
  ]],
  ['Contact et sécurité', [
    ['questions', 'Questions aux orgas'],
    ['securite', 'Sécurité et bien-être'],
    ['bienetre', 'Signalements reçus'],
    ['charte', 'Rédiger la charte'],
  ]],
  ['Après le jeu', [
    ['retour', 'Mon retour sur le jeu'],
  ]],
];
const VUES_PNJ_SEULEMENT = ['ma-fiche-pnj'];
const VUES_JOUEUR_SEULEMENT = ['personnage', 'bg'];
// Menu des orgas : le tableau de bord reste en haut, le reste est rangé par tâche dans des blocs repliables
// (seul le bloc de la page ouverte est déplié d'office ; les blocs ouverts à la main sont retenus).
const MENU_MJ_HAUT = [['accueil', 'Tableau de bord', 1]];
const BLOC_FIN = 'Fin du GN'; // au menu à partir d'une semaine avant le jeu seulement
const MENU_MJ = [
  ['Participants', [
    ['joueurs', 'Joueurs', 1, [
      ['joueurs', 'Tous les joueurs', 1],
      ['attente', 'Liste d\'attente', 2],
      ['import', 'Inviter et importer', 2],
      ['trombi', 'Trombinoscope', 1],
    ]],
    ['pnjs', 'PNJ', 1],
    ['groupes', 'Groupes', 1, [
      ['groupes', 'Groupes et factions', 1],
      ['groupes-amis', 'Groupes d\'amis', 1],
    ]],
    ['paiements', 'Paiements', 2],
    ['charte', 'Charte et bien-être', 0, [
      ['charte', 'Charte et référents', 2],
      ['bienetre', 'Signalements', 0],
      ['securite', 'Vue des joueurs', 1],
    ]],
  ]],
  ['Communication', [
    ['annonces', 'Annonces', 1],
    ['questions-orga', 'Questions et FAQ', 2, [
      ['questions-orga', 'Questions des joueurs', 2],
      ['faq', 'FAQ', 2],
    ]],
  ]],
  ['Demandes aux joueurs', [
    ['taches', 'Tâches', 2],
    ['formulaires', 'Formulaires', 2],
    ['documents-recus', 'Documents à recevoir', 2],
  ]],
  ['Contenu du jeu', [
    ['competences', 'Compétences', 1],
    ['dotations', 'Matériel', 1],
    ['liens', 'Liens entre persos', 1],
    ['documents', 'Documents', 1, [
      ['documents', 'Publics', 1],
      ['fichiers-mj', 'Internes, orgas seulement', 1],
    ]],
  ]],
  ['Sur place', [
    ['infos', 'Infos pratiques', 1],
    ['logistique', 'Logistique', 1],
    ['partenaires-gn', 'Partenaires présents', 2],
  ]],
  ['Réglages du GN', [
    ['evenement', 'Infos du GN', 2],
    ['equipe', 'Équipe orga', 2, [
      ['equipe', 'Équipe et responsabilités', 2],
      ['journal', 'Journal', 2],
    ]],
    ['fiches', 'Modèles de fiches', 2],
  ]],
  [BLOC_FIN, [
    ['cloture', 'Clôturer le GN', 2],
    ['retours', 'Retours des joueurs', 2],
    ['souvenir', 'Page souvenir', 2],
  ]],
];

const vueDemandes = page('demandes', 'vueDemandes');
const vueMesDemandes = page('demandes', 'vueMesDemandes');
const vueTableauDeBord = page('participants', 'vueTableauDeBord');
const vueConfigFiche = page('gestion', 'vueConfigFiche');
const VUES = {
  accueil: () => (estMj() ? vueTableauDeBord() : vueAccueilJoueur()),
  inscription: vueInscription,
  infos: vueInfosPratiques,
  personnage: vuePersonnage,
  bg: vueBg,
  envois: envoisUi.vueEnvois,
  'documents-recus': envoisUi.vueDocumentsOrga,
  joueurs: page('participants', 'vueJoueurs'),
  joueur: page('participants', 'vueFicheJoueur'),
  annonces: page('gestion', 'vueAnnonces'),
  'fichiers-mj': page('gestion', 'vueFichiersMj'),
  documents: page('gestion', 'vueDocuments'),
  evenement: page('gestion', 'vueEvenement'),
  competences: page('gestion', 'vueCompetences'),
  taches: page('gestion', 'vueTaches'),
  equipe: page('gestion', 'vueEquipe'),
  attente: page('participants', 'vueListeAttente'),
  fiches: (type) => vueConfigFiche(type === 'pnj' && mod('pnj') ? 'pnj' : type === 'retour' && mod('retours') ? 'retour' : 'perso'),
  liens: page('outils', 'vueLiens'),
  paiements: page('outils', 'vuePaiements'),
  logistique: page('outils', 'vueLogistique'),
  trombi: page('outils', 'vueTrombi'),
  retour: page('outils', 'vueMonRetour'),
  retours: page('outils', 'vueRetours'),
  souvenir: page('outils', 'vueSouvenir'),
  recherche: page('outils', 'vueRecherche'),
  pnjs: page('participants', 'vuePnjs'),
  'ma-fiche-pnj': vueMaFichePnj,
  journal: page('gestion', 'vueJournal'),
  cloture: page('participants', 'vueCloture'),
  // lot O : la FAQ du GN en haut de la liste de ses questions
  questions: async (id) => { await vueMesDemandes(id, { gn: gnCourant.id }); if (!id && mod('faq')) await (await charger('inscriptions')).encartFaq(); },
  'groupes-amis': page('inscriptions', 'vueGroupesAmis'),
  import: page('inscriptions', 'vueImport'),
  faq: page('inscriptions', 'vueFaq'),
  'questions-orga': (id) => vueDemandes(id, { gn: gnCourant.id }),
  securite: page('securite', 'vueSecurite'),
  bienetre: page('securite', 'vueBienetre'),
  charte: page('securite', 'vueCharteOrga'),
  groupes: groupesUi.vueGroupes,
  dotations: page('outils', 'vueDotations'),
  materiel: vueMonMateriel,
  'partenaires-gn': page('vitrines', 'vuePartenairesGn'),
  formulaires: page('formulaires', 'vueFormulaires'),
  'mes-formulaires': page('formulaires', 'vueMesFormulaires'),
};
// Vues qui dépendent d'un module du GN (désactivable dans « Infos du GN », onglet Modules)
const MODULE_VUE = {
  attente: 'attente', competences: 'competences', taches: 'taches', documents: 'documents', bg: 'bg', pnjs: 'pnj', 'ma-fiche-pnj': 'pnj',
  liens: 'liens', paiements: 'paiements', logistique: 'logistique', trombi: 'trombi', retour: 'retours', retours: 'retours', souvenir: 'souvenir',
  securite: 'securite', bienetre: 'securite', charte: 'securite', groupes: 'groupes',
  'groupes-amis': 'tablees', faq: 'faq', dotations: 'dotations', materiel: 'dotations', envois: 'envois', 'documents-recus': 'envois',
  'partenaires-gn': 'partenaires', formulaires: 'formulaires', 'mes-formulaires': 'formulaires',
};
const mod = (m) => modulesActifs(gnCourant)[m];
// Vues ORGA+ qu'un ORGA peut ouvrir si on lui a confié la responsabilité correspondante
const DROIT_VUE = { formulaires: 'formulaires', 'documents-recus': 'inscriptions', attente: 'inscriptions', 'questions-orga': 'questions', paiements: 'paiements', import: 'inscriptions', faq: 'questions' };
const accesVue = (cle, n = NIVEAU_VUE[cle] || 0) => (cle === 'charte' && referentBienetre) || niveau() >= n || (estMj() && DROIT_VUE[cle] && aDroit(DROIT_VUE[cle]));
const NIVEAU_VUE = { formulaires: 2, 'partenaires-gn': 2, 'documents-recus': 2, dotations: 1, 'groupes-amis': 1, import: 2, faq: 2, paiements: 2, liens: 1, retours: 2, souvenir: 2, recherche: 1, fiches: 2, charte: 2, 'questions-orga': 2, cloture: 2, journal: 2, pnjs: 1, attente: 2, taches: 2, equipe: 2, competences: 1, joueurs: 1, joueur: 1, annonces: 1, 'fichiers-mj': 1, documents: 1, evenement: 2 };
// Pages de la plateforme, hors de tout GN : [vue, libellé, réservé au super admin, pages de la famille], par blocs titrés
const MENU_FORGE = [
  ['Mon compte', [
    ['jeux', 'Mes jeux', false],
    ['profil', 'Mon profil', false],
    ['mes-demandes', 'Mes demandes', false],
    ['ma-vitrine', 'Ma vitrine', false],
  ]],
  ['Administration', [
    ['tableau', 'Tableau de bord', true, [
      ['tableau', 'À faire et chiffres clés', true],
      ['stats', 'Statistiques', true],
    ]],
    ['gns', 'GN', true],
    ['comptes', 'Comptes', true],
    ['demandes', 'Demandes reçues', true],
    ['partenaires', 'Vitrines', true, [
      ['partenaires', 'Partenaires et assos', true],
      ['vitrines', 'À valider', true],
      ['abonnements', 'Abonnements', true],
    ]],
    ['lettres', 'Lettre d\'infos', true],
    ['site', 'Réglages du site', true],
  ]],
];
const PAGES_FORGE = MENU_FORGE.flatMap(([, entrees]) => entrees.flatMap((e) => e[3] || [e]));
const VUES_FORGE = { jeux: () => ecranChoixGn(gns), profil: vueProfil, 'mes-demandes': (id) => vueMesDemandes(id), tableau: page('admin', 'vueTableau'), stats: page('stats', 'vueStats'), gns: page('admin', 'vueGns'), site: page('admin', 'vueSite'), demandes: (id) => vueDemandes(id), comptes: page('admin', 'vueAdmin'), partenaires: page('vitrines', 'vuePartenaires'), lettres: page('admin', 'vueLettres'),
  'ma-vitrine': page('vitrines', 'vueMaVitrine'), vitrines: page('vitrines', 'vueVitrinesAValider'), abonnements: page('admin', 'vueAbonnements') };
prechargerPage(location.hash.slice(1).split('/')[0]); // sans attendre la liste des GN
let nbDemandesNouvelles = 0; // affiché à côté de « Demandes » dans le menu du super admin
let nbVitrinesAValider = 0; // à côté de « Vitrines à valider » (super admin)
let mesVitrines = []; // vitrines de partenaire ou d'association que je gère (menu « Ma vitrine »)
let reglagesForge = {}; // réglages du site (interrupteurs « Dons et soutien » et « Abonnements »)
let nbQuestionsNouvelles = 0; // à côté de « Questions des joueurs » dans le menu d'un GN

const estSuperAdmin = () => !!session.profile.super_admin;

// Lot X : repères « Nouveau » (gardés dans ce navigateur) : dernière visite de chaque page, par personne et par GN.
// Jamais visitée : on part de la date d'inscription au GN (ce qui est arrivé depuis est nouveau).
let nbBgNouveaux = 0; // à côté de « Mon BG »
let nbFormulairesAFaire = 0; // à côté de « Formulaires » (joueurs : pas encore remplis)
let nbDocumentsAFaire = 0; // à côté de « Envoyer un document » (manquants ou refusés)
let nbDocumentsAVerifier = 0; // à côté de « Documents à recevoir » (orgas)
const cleVu = () => `forge.vu.${moi()?.id}.${gnCourant?.id}`;
function dejaVu(page) {
  try { const v = JSON.parse(localStorage.getItem(cleVu()) || '{}'); if (v[page]) return v[page]; } catch { /* navigation privée */ }
  return moi()?.inscrit_le || new Date(0).toISOString();
}
function marquerVu(page) {
  if (vueComme) return;
  try {
    const v = JSON.parse(localStorage.getItem(cleVu()) || '{}');
    v[page] = new Date().toISOString();
    localStorage.setItem(cleVu(), JSON.stringify(v));
  } catch { /* navigation privée */ }
}
const estNouveau = (date, page) => !!date && date > dejaVu(page);
const badgeNouveau = '<span class="badge badge-nouveau">Nouveau</span>';
// date à laquelle un BG est devenu visible du joueur (dépôt, puis double validation)
const dateBgVisible = (b) => [b.created_at, b.valide_referent_le, b.valide_mjplus_le].filter(Boolean).sort().pop();

let ficheDePnj = false; // la fiche ouverte (#joueur/…) est celle d'un PNJ
// Blocs du menu dépliés à la main (retenus d'une page à l'autre)
const BLOCS_OUVERTS = 'forge.menu.ouverts';
const blocsOuverts = () => { try { return JSON.parse(localStorage.getItem(BLOCS_OUVERTS)) || []; } catch { return []; } };
// « Fin du GN » arrive au menu une semaine avant le jeu (l'export complet reste ouvert dans Infos du GN)
const finDuGnAuMenu = () => gnCourant.statut === 'archive' || gnTermine(gnCourant) || (!!gnCourant.date_debut && joursAvant(gnCourant.date_debut) <= 7);
function dessinerMenu(courante) {
  const compteurDe = (id) => ({ demandes: nbDemandesNouvelles, 'questions-orga': nbQuestionsNouvelles, bienetre: nbSignalementsNouveaux, vitrines: nbVitrinesAValider,
    bg: nbBgNouveaux, envois: nbDocumentsAFaire, 'mes-formulaires': nbFormulairesAFaire, 'documents-recus': nbDocumentsAVerifier }[id] || 0);
  const pastille = (nb) => (nb ? ` <span class="compteur" title="Nouveaux éléments à traiter">${nb}</span>` : '');
  const estActif = (id) => id === courante || (courante === 'joueur' && id === (ficheDePnj ? 'pnjs' : 'joueurs'))
    || (courante === 'infos' && id === 'evenement');
  // entrée telle que la personne la voit : pages de la famille qui lui sont ouvertes (aucune : pas d'entrée)
  const voir = (garder) => (e) => {
    const pages = (e[3] || [e]).filter(garder);
    return pages.length ? [{ libelle: e[1], pages, actif: pages.some(([id]) => estActif(id)), nb: pages.reduce((t, [id]) => t + compteurDe(id), 0) }] : [];
  };
  const lien = (e) => `<a href="#${e.pages[0][0]}"${e.actif ? ' class="actif" aria-current="page"' : ''}>${esc(e.libelle)}${pastille(e.nb)}</a>`;
  // Un bloc sans page disparaît ; avec une seule page, il garde son titre (jamais de page orpheline)
  const entrees = [];
  const blocs = (groupes, garder, { fixes = false } = {}) => {
    const visibles = groupes.map(([titre, liste]) => [titre, liste.flatMap(voir(garder))]).filter(([, liste]) => liste.length);
    entrees.push(...visibles.flatMap(([, liste]) => liste));
    const ouverts = blocsOuverts();
    return visibles.map(([titre, liste]) => {
      const actif = liste.some((e) => e.actif);
      const nb = liste.reduce((t, e) => t + e.nb, 0);
      return fixes
        ? `<div class="menu-bloc-fixe"><p class="menu-titre">${esc(titre)}</p><div class="menu-sous">${liste.map(lien).join('')}</div></div>`
        : `<details class="menu-bloc${actif ? ' menu-bloc-actif' : ''}" data-bloc="${esc(titre)}"${actif || ouverts.includes(titre) ? ' open' : ''}>
        <summary>${esc(titre)}${pastille(nb)}</summary><div class="menu-sous">${liste.map(lien).join('')}</div></details>`;
    }).join('');
  };
  let html = '';
  // Deux espaces séparés : la plateforme (hors GN) ou le GN ouvert, jamais les deux
  if (gnCourant) {
    const avecModule = ([id]) => (!MODULE_VUE[id] || mod(MODULE_VUE[id])) && (id !== 'retour' || gnTermine(gnCourant)) && (id !== 'bienetre' || traiteBienetre) && (id !== 'charte' || accesVue('charte'))
      && (id !== 'groupes' || estMj() || nbGroupesVisibles > 0);
    if (estMj()) {
      // un ORGA+ a déjà les infos pratiques dans Infos du GN : la page de lecture n'est au menu que des autres ORGA
      const garder = (l) => accesVue(l[0], l[2]) && avecModule(l) && (l[0] !== 'infos' || !estMjPlus());
      const fin = finDuGnAuMenu() || MENU_MJ.find(([t]) => t === BLOC_FIN)[1].some(([id]) => id === courante);
      html = `<form class="recherche-menu" id="form-recherche-orga" role="search"><input type="search" id="recherche-orga" placeholder="Rechercher dans le GN…" aria-label="Rechercher dans le GN"></form>`
        + MENU_MJ_HAUT.flatMap(voir(garder)).map(lien).join('') + blocs(MENU_MJ.filter(([t]) => t !== BLOC_FIN || fin), garder);
    }
    // un PNJ n'a pas de fiche de personnage à remplir
    else {
      const pnj = moi().role === 'pnj';
      const aMoi = (l) => !(pnj ? VUES_JOUEUR_SEULEMENT : VUES_PNJ_SEULEMENT).includes(l[0]);
      const garder = (l) => avecModule(l) && aMoi(l) && (l[0] !== 'materiel' || !moi().liste_attente);
      html = MENU_JOUEUR_HAUT.flatMap(voir(garder)).map(lien).join('')
        + blocs(MENU_JOUEUR.map(([titre, liste]) => [titre, liste.filter(aMoi)]), garder, { fixes: true });
    }
  } else {
    // le super admin traite les demandes reçues : il ne s'en écrit pas à lui-même
    html = blocs(MENU_FORGE, ([id, , sa]) => (id !== 'ma-vitrine' || mesVitrines.length) && (id !== 'abonnements' || reglagesForge.abonnements_actifs)
      && (estSuperAdmin() ? id !== 'mes-demandes' : !sa), { fixes: !estSuperAdmin() });
  }
  // Barre de la famille : les pages voisines de la page ouverte (la fiche d'un joueur n'en a pas)
  const famille = entrees.find((e) => e.pages.some(([id]) => id === courante));
  const barre = document.getElementById('sous-menu');
  barre.hidden = !famille || famille.pages.length < 2;
  barre.setAttribute('aria-label', famille?.libelle || '');
  barre.innerHTML = barre.hidden ? '' : famille.pages.map(([id, libelle]) => `<a href="#${id}"${id === courante ? ' class="actif" aria-current="page"' : ''}>${esc(libelle)}${pastille(compteurDe(id))}</a>`).join('');
  const menu = document.getElementById('menu');
  // Sur téléphone, le menu se replie derrière un bouton qui affiche la page ouverte
  const ici = menu && html ? (html.match(/class="actif"[^>]*>([^<]*)/) || [])[1]?.trim() : '';
  // Lot Q : en bas du menu, l'aide de la page ouverte (dans le guide de mon rôle) et le bouton de suggestion
  const pied = html && `<div class="menu-pied">
    <a href="aide.html?page=${encodeURIComponent(courante)}&amp;role=${roleAide(courante)}" target="_blank" rel="noopener">❓ Aide sur cette page</a>
    ${gnCourant && estMjPlus() ? '<button type="button" class="lien" id="btn-voir-comme">👁 Voir comme un joueur</button>' : ''}
    ${vueComme ? '' : reglagesForge.beta && lienDiscord(reglagesForge) ? `<a href="${esc(lienDiscord(reglagesForge))}" target="_blank" rel="noopener">💡 Donner mon avis (Discord)</a>`
    : '<button type="button" class="lien" id="btn-suggestion">💡 Suggérer une amélioration</button>'}</div>`;

  menu.innerHTML = html && `<button type="button" class="menu-bascule" aria-expanded="false" aria-controls="menu-contenu"><span aria-hidden="true">☰</span> ${ici || 'Menu'}</button><div class="menu-contenu" id="menu-contenu">${html}${pied}</div>`;
  const sugg = document.getElementById('btn-suggestion');
  if (sugg) sugg.onclick = () => ouvrirSuggestion(courante, ici);
  const bVoir = document.getElementById('btn-voir-comme');
  if (bVoir) bVoir.onclick = () => action(bVoir, () => voirComme());
  menu.classList.remove('menu-deplie');
  document.querySelector('.espace-corps').classList.toggle('sans-menu', !html);
  const bascule = menu.querySelector('.menu-bascule');
  if (bascule) bascule.onclick = () => bascule.setAttribute('aria-expanded', String(menu.classList.toggle('menu-deplie')));
  // on ne retient que les clics (l'événement toggle part aussi quand le bloc de la page ouverte se déplie seul)
  menu.querySelectorAll('details.menu-bloc > summary').forEach((sm) => {
    sm.addEventListener('click', () => {
      const d = sm.parentElement;
      const ouverts = new Set(blocsOuverts());
      if (!d.open) ouverts.add(d.dataset.bloc); else ouverts.delete(d.dataset.bloc);
      try { localStorage.setItem(BLOCS_OUVERTS, JSON.stringify([...ouverts])); } catch { /* navigation privée */ }
    });
  });
  const fr = document.getElementById('form-recherche-orga');
  if (fr) {
    if (courante === 'recherche') fr.querySelector('input').value = decodeURIComponent(location.hash.split('/')[1] || '');
    fr.onsubmit = (e) => { e.preventDefault(); location.hash = `recherche/${encodeURIComponent(fr.querySelector('input').value.trim())}`; };
  }
}

// Guide de l'aide qui correspond à ce que je fais sur la page ouverte
function roleAide(cle) {
  if (!gnCourant) return cle === 'ma-vitrine' ? 'vitrine' : 'joueur';
  if (estMjPlus()) return 'orgaplus';
  if (estMj()) return 'orga';
  if ((cle === 'bienetre' || cle === 'charte') && traiteBienetre) return 'bienetre';
  return moi().role === 'pnj' ? 'pnj' : 'joueur';
}

// Lot Q : « Suggérer une amélioration » — arrive dans les Demandes reçues du super admin (motif suggestion),
// avec la page et le GN où l'on était ; le suivi se fait dans « Mes demandes »
const GENRES_SUGGESTION = ['Une nouvelle fonction', 'Améliorer une page qui existe', 'Quelque chose n\'est pas clair', 'Autre idée'];
function ouvrirSuggestion(cle, libelle) {
  const d = document.createElement('dialog');
  d.className = 'dialogue';
  const ou = [libelle || cle, gnCourant?.nom].filter(Boolean).join(' · ');
  d.innerHTML = `
    <form method="dialog" class="formulaire">
      <h2>Suggérer une amélioration</h2>
      <p class="aide">Votre idée arrive chez l'équipe de ForgeRôle${gnCourant ? ' (pas chez les orgas du GN : pour eux, passez par « Questions aux orgas »)' : ''}. ${estSuperAdmin() ? 'Elle apparaîtra dans « Demandes reçues ».' : 'Vous suivrez sa réponse dans « Mes demandes ».'}</p>
      <div class="champ"><label for="sg-genre">C'est…</label><select id="sg-genre" name="genre">${GENRES_SUGGESTION.map((g) => `<option>${esc(g)}</option>`).join('')}</select></div>
      <div class="champ"><label for="sg-sujet">Votre idée en quelques mots <span class="requis">*</span></label><input id="sg-sujet" name="sujet" maxlength="150" required></div>
      <div class="champ"><label for="sg-message">Expliquez-nous <span class="requis">*</span></label><textarea id="sg-message" name="message" rows="5" maxlength="5000" required placeholder="Ce qui vous manque ou vous gêne, et ce qui vous aiderait."></textarea></div>
      <p class="aide">Page jointe : ${esc(ou)}</p>
      <div class="actions"><button type="button" class="bouton bouton-secondaire" value="annuler">Annuler</button><button class="bouton" value="ok">Envoyer</button></div>
    </form>`;
  document.body.appendChild(d);
  const form = d.querySelector('form');
  d.querySelector('[value=annuler]').onclick = () => d.close();
  d.onclose = () => d.remove();
  form.onsubmit = (e) => {
    if (e.submitter?.value !== 'ok') return;
    e.preventDefault();
    action(e.submitter, async () => {
      await api.envoyerDemande({
        motif: 'suggestion', sujet: form.sujet.value, message: form.message.value,
        nom: nomComplet(moi()) || moi().email, email: moi().email,
        details: { genre: form.genre.value, page: libelle || cle, ...(gnCourant ? { gn: gnCourant.nom, role: ROLES_GN[moi().role] || '' } : {}) },
      });
      d.close();
    }, 'Merci ! Votre suggestion est bien arrivée chez l\'équipe de ForgeRôle.');
  };
  d.showModal();
}

// Numéro de la navigation en cours : une page encore en chargement quand on en ouvre une autre
// (ex. « Mes jeux » cliqué pendant le tableau de bord) ne doit pas afficher son erreur par-dessus.
let tourRouteur = 0;
// Toutes les pages s'écrivent dans le même bloc « vue ». Une page lente quittée en route finissait par s'afficher
// par-dessus la suivante : on attend donc qu'elle ait fini (5 s au plus) avant de dessiner la nouvelle.
let vueEnCours = null; // page en train de se dessiner
let premierBloc = null; // premier élément de la page affichée, pour voir si une autre l'a remplacée
async function finirPageQuittee(tour) {
  const avant = vueEnCours;
  if (!avant) return;
  vue.innerHTML = '<p class="chargement">Chargement…</p>';
  let finie = false;
  await Promise.race([avant.then(() => { finie = true; }), new Promise((ok) => { setTimeout(ok, 5000); })]);
  // toujours pas finie : on passe outre, et on redessinera la page ouverte si l'autre revient l'écraser
  if (!finie) avant.then(() => { if (tour === tourRouteur) routerSur(); });
  if (tour === tourRouteur) vue.innerHTML = '<p class="chargement">Chargement…</p>';
}
async function dessinerVue(tour, dessiner) {
  vue.innerHTML = '<p class="chargement">Chargement…</p>';
  const travail = dessiner();
  const attente = travail.catch(() => {}).then(() => {
    if (vueEnCours === attente) vueEnCours = null;
    if (tour === tourRouteur) premierBloc = vue.firstElementChild;
  });
  vueEnCours = attente;
  try {
    await travail;
  } catch (e) {
    if (tour !== tourRouteur) return;
    console.error(e);
    vue.innerHTML = `<div class="encart encart-erreur">Erreur : ${esc(e.message)}</div>`;
  }
}
// Action (enregistrer, supprimer…) qui finit après un changement de page : si elle a redessiné l'ancienne page, on remet la bonne
document.addEventListener('forge-action', (e) => {
  const tour = tourRouteur;
  e.detail.then(() => {
    if (tour === tourRouteur) premierBloc = vue.firstElementChild;
    else if (vueEnCours || vue.firstElementChild !== premierBloc) routerSur();
  });
});

async function router() {
  const tour = ++tourRouteur;
  await finirPageQuittee(tour);
  if (tour !== tourRouteur) return;
  let [nom, param] = (location.hash.slice(1) || (gnCourant ? 'accueil' : 'jeux')).split('/');
  // anciennes adresses des modèles de fiches
  if (nom === 'fiche' || nom === 'config-pnj') [nom, param] = ['fiches', nom === 'fiche' ? 'perso' : 'pnj'];
  // « Voir comme un joueur » s'arrête en quittant le GN ; le profil global et les demandes de la personne ne sont pas montrés
  // adresse inventée (« #constructor ») : seules les pages de la liste comptent
  if (vueComme && Object.hasOwn(VUES_FORGE, nom)) {
    if (nom === 'jeux') await finirVueComme();
    else {
      toast('Cette page est hors du GN : elle n\'est pas montrée dans la vue d\'un joueur.');
      history.replaceState(null, '', '#accueil');
      [nom, param] = ['accueil', undefined];
    }
    if (tour !== tourRouteur) return;
  }
  // pages de la plateforme : on quitte le GN ouvert
  if (Object.hasOwn(VUES_FORGE, nom) && gnCourant) {
    quitterEspaceGn();
    await rafraichirSession();
  }
  if (Object.hasOwn(VUES_FORGE, nom) || !gnCourant) {
    let cle = Object.hasOwn(VUES_FORGE, nom) ? nom : 'jeux';
    if (PAGES_FORGE.find(([id]) => id === cle)[2] && !estSuperAdmin()) cle = 'jeux';
    if (cle === 'ma-vitrine') mesVitrines = await api.mesVitrines().catch(() => []);
    if (cle === 'ma-vitrine' || estSuperAdmin()) reglagesForge = await api.getReglages().catch(() => ({}));
    if (cle === 'ma-vitrine' && !mesVitrines.length) cle = 'jeux';
    if (estSuperAdmin()) {
      [nbDemandesNouvelles, nbVitrinesAValider] = await Promise.all([
        api.nbDemandesNouvelles().catch(() => 0),
        api.nbVitrinesAValider().catch(() => 0),
      ]);
    }
    if (tour !== tourRouteur) return;
    dessinerMenu(cle);
    if (ONGLETS_DANS_ADRESSE.has(cle)) ongletsRetenus[cle] = param;
    await dessinerVue(tour, async () => VUES_FORGE[cle](param ? decodeURIComponent(param) : undefined));
    return;
  }
  let cle = Object.hasOwn(VUES, nom) ? nom : 'accueil';
  if (cle !== 'joueur') ficheDePnj = false;
  if (estMj() && cle === 'questions') cle = 'questions-orga';
  if (estMj() && cle === 'mes-formulaires') cle = 'formulaires';
  if (estMj() && cle === 'retour') cle = 'retours';
  // lot N : référent bien-être (rédige la charte) et lecteur des signalements du GN ouvert
  // (revue du 21/12 : ces compteurs du menu partent ensemble au lieu de l'un après l'autre)
  const securiteActive = mod('securite');
  let nbQ;
  [traiteBienetre, referentBienetre, nbQ, nbGroupesVisibles] = await Promise.all([
    securiteActive ? api.traiteBienetre().catch(() => false) : false,
    securiteActive ? api.referentsBienetre().then((l) => l.some((r) => r.user_id === moi().id)).catch(() => false) : false,
    estMj() && aDroit('questions')
      ? api.nbDemandesNouvelles({ gn: gnCourant.id }).catch(() => 0) : null,
    !estMj() && mod('groupes') ? api.listGroupes().then((l) => l.length).catch(() => 0) : 0,
  ]);
  if (nbQ !== null) nbQuestionsNouvelles = nbQ;
  if (tour !== tourRouteur) return;
  if (!accesVue(cle)) cle = 'accueil';
  if (MODULE_VUE[cle] && !mod(MODULE_VUE[cle])) cle = 'accueil';
  if (cle === 'bienetre' && !traiteBienetre) cle = 'accueil';
  // un PNJ n'a ni fiche perso ni BG ; un joueur n'a pas de fiche PNJ
  if (!estMj() && moi().role === 'pnj' && (cle === 'personnage' || cle === 'bg')) cle = 'ma-fiche-pnj';
  if (cle === 'ma-fiche-pnj' && moi().role !== 'pnj') cle = 'accueil';
  dessinerMenu(cle);
  // les autres pastilles du menu arrivent pendant que la page se dessine
  compterNouveautes(cle).then((change) => {
    if (change && tour === tourRouteur && !document.activeElement?.closest('#menu, #sous-menu')) dessinerMenu(cle);
  }).catch(() => {});
  if (ONGLETS_DANS_ADRESSE.has(cle)) ongletsRetenus[cle] = param;
  await dessinerVue(tour, async () => {
    await VUES[cle](param ? decodeURIComponent(param) : undefined);
    if (tour !== tourRouteur) return;
    // charte mise à jour depuis la dernière acceptation : alerte sur l'accueil des joueurs et PNJ
    if (cle === 'accueil' && !estMj() && mod('securite')) await charger('securite').then((s) => s.bandeauCharte()).catch(() => {});
    // le retour sur le jeu s'écrit justement une fois le GN terminé ; un signalement reste possible après le jeu
    if (gnCourant?.statut === 'archive') marquerLectureSeule(['retour', 'securite', 'bienetre'].includes(cle));
    if (vueComme) figerVueComme(cle);
  });
  if (tour === tourRouteur) vue.focus({ preventScroll: true });
}

// GN terminé : bandeau, et formulaires désactivés pour tous sauf les ORGA+
function marquerLectureSeule(formulairesOuverts = false) {
  if (formulairesOuverts) return;
  const bandeau = document.createElement('p');
  bandeau.className = 'encart encart-discret bandeau-termine';
  bandeau.textContent = estMjPlus()
    ? 'Ce GN est terminé. Vous pouvez encore tout modifier (ORGA+) ; les joueurs, PNJ et ORGA le voient en lecture seule.'
    : 'Ce GN est terminé : vous pouvez tout relire, mais plus rien modifier.';
  vue.prepend(bandeau);
  if (!estMjPlus()) figerFormulaires();
}
function figerFormulaires() {
  vue.querySelectorAll('form :is(input, select, textarea, button), .lien-danger, [data-valider], [data-oui], .boutons-validation button, label[for$="fichier"]').forEach((x) => {
    if (x.tagName === 'LABEL') { x.hidden = true; return; }
    x.disabled = true;
  });
}

// ---------------------------------------------------------------------
//  « Voir comme un joueur » (ORGA+) : l'espace d'un inscrit, en lecture seule (js/voir-comme.js)
// ---------------------------------------------------------------------
let dernierVuComme = 'exemple-joueur'; // proposé la prochaine fois
async function voirComme(id = dernierVuComme) {
  if (!vueComme && !confirmerPerte()) return; // un texte de sa propre page pas encore enregistré
  const m = await charger('voirComme');
  const retour = vueComme ? vueComme.retour : location.hash;
  const suite = await m.creerVueComme({ reel: apiReelle, id, modules: () => modulesActifs(gnCourant) });
  if (!suite) throw new Error('Cette personne n\'est plus inscrite au GN.');
  const dejaDedans = !!vueComme;
  dernierVuComme = id;
  // plus aucun formulaire à l'écran pendant qu'on change de vue
  vue.innerHTML = '<p class="chargement">Chargement…</p>';
  vueComme = { ...suite, retour };
  await rafraichirSession();
  document.getElementById('bandeau-vue-comme')?.remove();
  document.querySelector('.espace-corps').before(m.bandeauVueComme(vueComme, {
    pnj: mod('pnj'),
    changer: (autre) => voirComme(autre).catch((e) => toast(e.message, 'erreur')),
    quitter: async () => {
      const { retour: ou } = vueComme;
      await finirVueComme();
      allerA(ou || '#accueil');
    },
  }));
  if (!dejaDedans) dessinerMenu('accueil'); // le menu orga disparaît tout de suite
  // en changeant de personne on reste sur la même page ; sinon on commence par son accueil
  if (dejaDedans) routerSur(); else allerA('#accueil');
}
function allerA(hash) {
  if (location.hash === hash) routerSur(); else location.hash = hash;
}
// Retour à sa propre vue, avec ses propres droits
async function finirVueComme() {
  vue.innerHTML = '<p class="chargement">Chargement…</p>';
  vueComme = null;
  nbGroupesVisibles = 0;
  document.getElementById('bandeau-vue-comme')?.remove();
  await rafraichirSession();
  if (gnCourant) dessinerMenu('accueil');
}
function figerVueComme(cle) {
  figerFormulaires();
  vue.querySelectorAll('[data-tache], [data-deposer], [data-retirer], #accepter-charte, #accord-trombi, #importer, #quitter, #groupe-renommer, #groupe-nouveau-lien, #groupe-quitter, #groupe-copier, #groupe-partager')
    .forEach((x) => { x.disabled = true; });
  charger('voirComme').then(({ NOTES }) => {
    if (!NOTES[cle] || !vueComme) return;
    const p = document.createElement('p');
    p.className = 'encart encart-discret';
    p.textContent = NOTES[cle];
    vue.prepend(p);
  });
}


document.getElementById('deconnexion').onclick = async () => {
  await api.signOut();
  location.href = 'index.html';
};

async function rafraichirSession() {
  session = await api.getSession();
  // la photo arrive ensuite (serveur de fichiers) : la page ne l'attend pas
  const p = moi();
  const dessinerQui = (url) => { document.getElementById('qui').innerHTML = `${avatarHtml(url, nomPublic(p))} <span class="qui-nom">${esc(nomPublic(p))}${badgeRole(p.role) ? ' ' + badgeRole(p.role) : ''}</span>`; };
  dessinerQui();
  api.photoUrls([p]).then((urls) => { if (urls[p.id] && moi() === p) dessinerQui(urls[p.id]); }).catch(() => {});
  document.getElementById('qui').title = nomComplet(moi());
  document.getElementById('qui').setAttribute('aria-label', `Mon compte : ${nomComplet(moi()) || moi().email}`);
  // lot W : admin ForgeRôle sans double authentification → droits en pause, on le lui dit partout
  document.getElementById('bandeau-mfa')?.remove();
  if (moi().super_admin_verrouille) {
    const b = document.createElement('div');
    b.id = 'bandeau-mfa';
    b.className = 'bandeau-mfa';
    b.innerHTML = 'Vos droits d\'admin ForgeRôle sont en pause : ils demandent la double authentification. <a href="#profil/compte">L\'activer dans Mon profil</a>.';
    b.querySelector('a').onclick = () => setTimeout(() => document.getElementById('double-auth')?.scrollIntoView({ behavior: 'smooth' }), 500);
    document.querySelector('.espace-corps').before(b);
  }
}

// ---------------------------------------------------------------------
//  Double authentification (lot W) : application d'authentification (Google Authenticator,
//  Microsoft Authenticator, Aegis, 2FAS…). Facultative pour tous, exigée pour l'admin ForgeRôle.
// ---------------------------------------------------------------------
async function dessinerMfa() {
  const zone = document.getElementById('zone-mfa');
  if (!zone) return;
  const m = await api.mfaEtat().catch(() => ({ indisponible: true, facteurs: [] }));
  if (m.indisponible) {
    zone.innerHTML = '<p class="aide">Disponible sur le vrai site seulement (pas en démo).</p>';
    return;
  }
  const actif = m.facteurs.length > 0;
  const sa = moi().super_admin || moi().super_admin_verrouille;
  zone.innerHTML = actif ? `
      <p><span class="badge badge-valide">Activée ✔</span> À chaque connexion, ForgeRôle vous demande aussi le code de votre application d'authentification.</p>
      <p class="aide">Activée le ${esc(fmtDateCourte(m.facteurs[0].created_at))}.${sa ? ' Elle est obligatoire pour garder vos droits d\'admin ForgeRôle.' : ''}</p>
      <button type="button" class="bouton bouton-secondaire" id="mfa-retirer">Désactiver</button>`
    : `
      <p>Protégez votre compte avec un code à 6 chiffres, donné par une application sur votre téléphone, en plus du mot de passe. ${sa ? '<strong>Obligatoire pour l\'admin ForgeRôle</strong> : sans elle, vos droits d\'administration restent en pause.' : 'Conseillé si vous êtes orga : votre compte donne accès aux infos des joueurs.'}</p>
      <p class="aide">Il vous faut une application d'authentification gratuite : Google Authenticator, Microsoft Authenticator, Aegis, 2FAS…</p>
      <button type="button" class="bouton" id="mfa-activer">Activer la double authentification</button>`;
  document.getElementById('mfa-retirer')?.addEventListener('click', async (e) => {
    if (sa && !confirm('Sans double authentification, vous perdez vos droits d\'admin ForgeRôle jusqu\'à la réactiver. Continuer ?')) return;
    const mdp = await demanderMotDePasse('Désactiver la double authentification', 'Retapez votre mot de passe pour confirmer.');
    if (mdp == null) return;
    action(e.target, async () => {
      await api.verifierMotDePasse(mdp);
      for (const f of m.facteurs) await api.mfaRetirer(f.id);
      await rafraichirSession();
      dessinerMenu(location.hash.slice(1).split('/')[0]);
      await dessinerMfa();
    }, 'Double authentification désactivée.');
  });
  document.getElementById('mfa-activer')?.addEventListener('click', (e) => action(e.target, async () => {
    const f = await api.mfaCommencer();
    zone.innerHTML = `
      <ol class="etapes-mfa">
        <li>Dans votre application d'authentification, ajoutez un compte en scannant ce QR code :
          <div class="mfa-qr"><img src="${esc(f.qr)}" alt="QR code à scanner avec l'application d'authentification" width="180" height="180"></div>
          <p class="aide">Impossible de scanner ? Tapez cette clé dans l'application : <code class="mfa-cle">${esc(f.secret)}</code></p></li>
        <li><form id="form-mfa" class="formulaire">
          <div class="champ"><label for="mfa-code">Code à 6 chiffres affiché par l'application</label><input id="mfa-code" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required></div>
          <div class="actions"><button type="button" class="lien" id="mfa-annuler">Annuler</button><button class="bouton" type="submit">Valider et activer</button></div>
        </form></li>
      </ol>`;
    document.getElementById('mfa-annuler').onclick = () => dessinerMfa();
    const fm = document.getElementById('form-mfa');
    fm.code.focus();
    fm.onsubmit = (ev) => {
      ev.preventDefault();
      action(ev.submitter, async () => {
        await api.mfaConfirmer(f.id, fm.code.value);
        await rafraichirSession();
        dessinerMenu(location.hash.slice(1).split('/')[0]);
        await dessinerMfa();
      }, 'Double authentification activée : gardez votre téléphone à portée de main pour vous connecter.');
    };
  }));
}

// ---------------------------------------------------------------------
//  Tâches des joueurs
// ---------------------------------------------------------------------
const VERIFICATIONS = {
  manuelle: ['Le joueur coche lui-même', null],
  profil_complet: ['Automatique : profil complet', '#profil'],
  inscription_validee: ['Automatique : inscription validée par un ORGA+', '#inscription'],
  fiche_envoyee: ['Automatique : fiche envoyée aux ORGA', '#personnage'],
  fiche_validee: ['Automatique : fiche PJ validée', '#personnage'],
  bg_recu: ['Automatique : BG reçu (validé)', '#bg'],
  logistique_remplie: ['Automatique : « Venir au GN » rempli', '#logistique'],
};

// Module BG désactivé : les tâches « BG reçu » sont mises de côté (elles reviennent si on le réactive)
// (de même pour « Venir au GN rempli » quand le module logistique est désactivé)
const verificationActive = (v) => (v !== 'bg_recu' || mod('bg')) && (v !== 'logistique_remplie' || mod('logistique'));
const tachesDuGn = () => api.listTaches().then((l) => l.filter((t) => verificationActive(t.verification)));
// Un PNJ n'a ni fiche de personnage ni BG : ces tâches ne le concernent pas (même règle dans discord_taches)
const TACHES_JOUEUR_SEUL = ['fiche_envoyee', 'fiche_validee', 'bg_recu'];
const verificationsDuGn = () => Object.entries(VERIFICATIONS).filter(([k]) => verificationActive(k));

// ctx : { profil, perso, nbBg, faites (Set des tâches cochées) }
function tacheFaite(t, ctx) {
  switch (t.verification) {
    case 'profil_complet': return profilComplet(ctx.profil);
    case 'inscription_validee': return !!ctx.profil?.inscription_valide_le;
    case 'fiche_envoyee': return !!ctx.perso && ctx.perso.statut !== 'brouillon';
    case 'fiche_validee': return ctx.perso?.statut === 'valide';
    case 'bg_recu': return ctx.nbBg > 0;
    case 'logistique_remplie': return !!ctx.logistique;
    default: return ctx.faites.has(t.id);
  }
}

function echeanceHtml(date, fait) {
  if (!date) return '';
  const j = joursAvant(date);
  const quand = `avant le ${fmtDateCourte(date + 'T12:00:00')}`;
  if (fait) return `<span class="echeance">${esc(quand)}</span>`;
  let classe = 'echeance';
  let txt = `J-${j}`;
  if (j < 0) { classe += ' depassee'; txt = `En retard de ${-j} jour${j < -1 ? 's' : ''}`; }
  else if (j === 0) { classe += ' proche'; txt = 'Aujourd\'hui !'; }
  else if (j <= 7) classe += ' proche';
  return `<span class="${classe}">${esc(txt)}</span> <span class="echeance">${esc(quand)}</span>`;
}

async function vueAccueilJoueur() {
  const [ev, annonces, perso, bgs, refs, taches, faites, discord, groupes] = await Promise.all([
    api.getEvent(), api.listAnnonces(), api.getPersonnage(moi().id), api.listBg(moi().id), mesReferents(),
    mod('taches') ? tachesDuGn() : [], mod('taches') ? api.listTachesFaites() : [], api.getDiscord().catch(() => null), groupesDuGn(),
  ]);
  const maLogistique = mod('logistique') ? await api.getMaLogistique().catch(() => null) : null;
  const etapes = await mesEtapes(perso, maLogistique);
  const ctx = {
    profil: moi(), perso, nbBg: bgs.length, logistique: !!maLogistique?.rempli_le,
    faites: new Set(faites.filter((f) => f.joueur_id === moi().id).map((f) => f.tache_id)),
  };
  const liste = taches.filter((t) => moi().role !== 'pnj' || !TACHES_JOUEUR_SEUL.includes(t.verification)).map((t) => ({ ...t, fait: tacheFaite(t, ctx) }));
  // Une seule liste (lot 11) : les étapes de l'inscription et les tâches des orgas. Une tâche qui vérifie la même chose
  // qu'une étape la remplace (elle a une échéance, et parfois une explication).
  const taches1 = liste.map((t) => {
    const etape = etapes.find((e) => e.verification && e.verification === t.verification);
    return { ...t, lien: VERIFICATIONS[t.verification]?.[1], detail: etape?.detail || '', chezOrga: etape?.chezOrga || t.verification === 'bg_recu', manuelle: t.verification === 'manuelle' };
  });
  const elements = [...etapes.filter((e) => !e.verification || !liste.some((t) => t.verification === e.verification)), ...taches1]
    .sort((a, b) => (a.echeance || '9999').localeCompare(b.echeance || '9999'));
  const faits = elements.filter((e) => e.fait);
  const aFaire = elements.filter((e) => !e.fait && !e.chezOrga);
  const chezOrga = elements.filter((e) => !e.fait && e.chezOrga);
  const ligne = (t) => {
    const coche = t.manuelle
      ? `<input type="checkbox" data-tache="${esc(t.id)}"${t.fait ? ' checked' : ''} aria-label="Marquer « ${esc(t.titre)} » comme fait">`
      : `<span class="coche" aria-hidden="true">${t.fait ? '✔' : t.chezOrga ? '⏳' : '○'}</span>`;
    return `<li class="${t.fait ? 'fait' : ''}">
        ${coche}
        <div><strong>${t.lien && !t.fait ? `<a href="${t.lien}">${esc(t.titre)}</a>` : esc(t.titre)}</strong> ${echeanceHtml(t.echeance, t.fait || t.chezOrga)}
          ${cibleHtml(t, groupes)}
          ${t.detail && !t.fait ? `<p>${esc(t.detail)}</p>` : ''}
          ${t.description ? `<p>${esc(t.description)}</p>` : ''}</div>
      </li>`;
  };
  const listeHtml = (l) => `<ul class="taches">${l.map(ligne).join('')}</ul>`;
  const aFaireHtml = !elements.length ? '' : `<section class="carte mon-avancement">
      <h2>À faire ${aFaire.length ? `<span class="compteur">${aFaire.length}</span>` : '<span class="badge badge-valide">Rien à faire de votre côté ✔</span>'}</h2>
      <span class="jauge-barre" aria-hidden="true"><span style="width:${Math.round((faits.length / elements.length) * 100)}%"></span></span>
      <p class="aide">${faits.length} sur ${elements.length} déjà fait${faits.length > 1 ? 's' : ''}.</p>
      ${aFaire.length ? listeHtml(aFaire) : ''}
      ${chezOrga.length ? `<h3>En attente de l'orga</h3>${listeHtml(chezOrga)}` : ''}
      ${faits.length ? `<details class="deja-fait"><summary>Voir ce qui est fait (${faits.length})</summary>${listeHtml(faits)}</details>` : ''}
    </section>`;
  vue.innerHTML = `
    <h1>Bonjour ${esc(moi().prenom || '')} !</h1>
    <section class="carte carte-evenement">
      <p class="surtitre">${esc(compteARebours(ev))}</p>
      <h2>${esc(ev.nom || 'Le GN')}</h2>
      <p class="hero-date">${esc(datesEvenement(ev))}</p>
      ${ev.lieu ? `<p>📍 ${esc(ev.lieu)}</p>` : ''}
    </section>
    ${mod('retours') && gnTermine(ev) ? `<div class="encart encart-ok">Le jeu est passé : merci ! Donnez votre avis à l'orga en quelques minutes. <a class="bouton bouton-petit" href="#retour">Mon retour sur le jeu</a></div>` : ''}
    ${moi().droit_image || !mod('droit_image') ? '' : '<div class="encart encart-attention">Droit à l\'image : dites à l\'orga ce qu\'elle peut faire des photos où vous apparaissez. <a class="bouton bouton-petit" href="#inscription">Choisir</a></div>'}
    ${aFaireHtml}
    <p>Vos ORGA référents : ${nomsReferents(refs)}</p>
    ${carteDiscordHtml(discord)}
    <section>
      <h2>Communications des ORGA</h2>
      ${listeAnnoncesHtml(annonces, false, groupes, dejaVu('accueil'))}
    </section>`;
  marquerVu('accueil');
  vue.querySelectorAll('[data-tache]').forEach((c) => {
    c.onchange = () => action(c, async () => {
      await api.cocherTache(c.dataset.tache, moi().id, c.checked);
      await vueAccueilJoueur();
    }, c.checked ? 'Bravo, une tâche de moins !' : 'Tâche décochée.');
  });
}

// Étapes de mon inscription, à côté des tâches des orgas dans « À faire »
async function mesEtapes(perso, maLogistique) {
  const p = moi();
  if (gnCourant?.statut === 'archive') return [];
  const joueur = p.role === 'joueur';
  const [charte, acceptations, paiement, demandes, recus, formulaires] = await Promise.all([
    mod('securite') ? api.getCharte().catch(() => null) : null,
    mod('securite') ? api.mesAcceptationsCharte().catch(() => []) : [],
    mod('paiements') ? charger('outils').then((o) => o.etatMonPaiement()).catch(() => null) : null,
    mod('envois') && !p.liste_attente ? api.listDocumentsDemandes().catch(() => []) : [],
    mod('envois') && !p.liste_attente ? api.listDocumentsRecus().catch(() => []) : [],
    p.liste_attente ? null : formulairesARemplir(),
  ]);
  // chezOrga : plus rien à faire de mon côté ; verification : la tâche automatique qui suit la même étape
  const etapes = [
    { titre: 'Profil complet', fait: profilComplet(p), lien: '#profil', detail: 'Contacts et contact d\'urgence.', verification: 'profil_complet' },
    { titre: 'Inscription validée par l\'orga', fait: !!p.inscription_valide_le, lien: '#inscription', detail: p.liste_attente ? 'Vous êtes en liste d\'attente.' : '', verification: 'inscription_validee', chezOrga: true },
  ];
  if (!p.liste_attente) {
    if (charte) etapes.push({ titre: 'Charte du GN acceptée', fait: acceptations.some((a) => a.version === charte.version), lien: '#securite', detail: acceptations.length ? 'Nouvelle version à relire.' : 'À lire et accepter.' });
    if (mod('droit_image')) etapes.push({ titre: 'Droit à l\'image', fait: !!p.droit_image, lien: '#inscription', detail: 'Votre réponse est attendue.' });
    if (joueur) etapes.push({ titre: 'Fiche de personnage envoyée', fait: !!perso && perso.statut !== 'brouillon', lien: '#personnage', detail: perso ? 'Votre brouillon n\'est pas encore envoyé.' : 'Pas encore commencée.', verification: 'fiche_envoyee' });
    if (joueur && perso && perso.statut !== 'brouillon') etapes.push({ titre: 'Fiche validée par l\'orga', fait: perso.statut === 'valide', lien: '#personnage', detail: 'En cours de relecture.', verification: 'fiche_validee', chezOrga: true });
    if (paiement && paiement.etat !== 'inconnu') etapes.push({ titre: 'Paiement', fait: paiement.etat === 'paye', lien: '#inscription', detail: `${paiement.libelle}.` });
    if (mod('logistique')) etapes.push({ titre: '« Venir au GN » rempli', fait: !!maLogistique?.rempli_le, lien: '#logistique', detail: 'Repas, couchage, arrivée…', verification: 'logistique_remplie' });
    if (formulaires?.total) etapes.push({ titre: 'Formulaires remplis', fait: !formulaires.reste, lien: '#mes-formulaires', detail: `${formulaires.reste} à remplir.` });
    const attendus = demandes.filter((d) => d.obligatoire && concerneDoc(d, p, gnCourant));
    if (attendus.length) {
      const manque = documentsManquants(demandes, recus, p, gnCourant).length;
      etapes.push({ titre: 'Documents envoyés', fait: !manque, lien: '#envois', detail: `${manque} sur ${attendus.length} à envoyer.` });
    }
  }
  return etapes;
}

// Formulaires ouverts qui me sont adressés : combien, et combien pas encore remplis
async function formulairesARemplir() {
  if (!mod('formulaires')) return null;
  const [formulaires, reponses] = await Promise.all([api.listFormulaires(), api.mesReponsesFormulaires()]).catch(() => [[], []]);
  const ouverts = formulaires.filter(formulaireOuvert);
  return { total: ouverts.length, reste: ouverts.filter((f) => !reponses.some((r) => r.formulaire_id === f.id)).length };
}

// Pastilles du menu (lot X) : BG arrivés depuis la dernière visite, documents à envoyer ou à vérifier
// Renvoie vrai si un nombre a changé (le menu est alors à redessiner)
async function compterNouveautes(cle) {
  const g = gnCourant;
  const joueur = !estMj() && !moi().liste_attente;
  const documents = mod('envois') && (joueur || aDroit('inscriptions'));
  const [bgs, demandes, recus, signalements, formulaires] = await Promise.all([
    joueur && moi().role === 'joueur' && mod('bg') && cle !== 'bg' ? api.listBg(moi().id).catch(() => []) : [],
    documents ? api.listDocumentsDemandes().catch(() => []) : [],
    documents ? api.listDocumentsRecus().catch(() => []) : [],
    traiteBienetre ? api.signalementsGn().catch(() => []) : [],
    joueur ? formulairesARemplir() : null,
  ]);
  if (gnCourant !== g) return false;
  const avant = [nbBgNouveaux, nbFormulairesAFaire, nbDocumentsAFaire, nbDocumentsAVerifier, nbSignalementsNouveaux].join();
  nbBgNouveaux = bgs.filter((b) => estNouveau(dateBgVisible(b), 'bg')).length;
  nbDocumentsAFaire = joueur ? documentsManquants(demandes, recus, moi(), g).length : 0;
  nbFormulairesAFaire = formulaires?.reste || 0;
  nbDocumentsAVerifier = !joueur && estMj() ? recus.filter((r) => r.statut === 'recu').length : 0;
  nbSignalementsNouveaux = signalements.filter((x) => x.statut === 'nouveau').length;
  return avant !== [nbBgNouveaux, nbFormulairesAFaire, nbDocumentsAFaire, nbDocumentsAVerifier, nbSignalementsNouveaux].join();
}

// Lien vers le Discord du GN (réglé par l'ORGA+ dans « Infos du GN »)
function carteDiscordHtml(discord) {
  if (!/^https:\/\//.test(discord?.url || '')) return '';
  return `<section class="carte carte-discord">
      <div><h2>Le Discord du GN</h2><p>Retrouvez les autres participants et l'équipe orga avant le jeu.</p></div>
      <a class="bouton bouton-secondaire" href="${esc(discord.url)}" target="_blank" rel="noopener">Rejoindre le Discord ↗</a>
    </section>`;
}

// Boutons « Supprimer » d'une liste : demande confirmation, supprime, puis recharge la vue.
// trouver(valeur de data-suppr) renvoie l'élément ; question(élément) le texte de confirmation.
function brancherSuppressions(zone, selecteur, { trouver, question, supprimer, recharger, message }) {
  zone.querySelectorAll(selecteur).forEach((b) => {
    b.onclick = () => {
      const item = trouver(b.dataset.suppr);
      if (!confirm(question(item))) return;
      action(b, async () => { await supprimer(item); await recharger(); }, message);
    };
  });
}

function listeAnnoncesHtml(annonces, supprimable, groupes = [], nouvelleDepuis = null) {
  if (!annonces.length) return '<p class="vide">Aucune communication pour l\'instant.</p>';
  const maintenant = new Date().toISOString();
  return annonces.map((a) => {
    const quand = a.publie_le || a.created_at;
    const programmee = quand > maintenant;
    return `
    <article class="annonce${programmee ? ' annonce-programmee' : ''}">
      <header><h3>${esc(a.titre)} ${nouvelleDepuis && quand > nouvelleDepuis ? badgeNouveau : ''}${programmee ? `<span class="badge badge-attente">Programmée : ${esc(fmtDateHeure(quand))}${a.email_cible ? ' · avec e-mail' : ''}</span>` : ''}</h3><time>${esc(fmtDateCourte(quand))}</time></header>
      ${cibleHtml(a, groupes)}
      <div class="texte">${texteEnParagraphes(a.contenu)}</div>
      ${supprimable ? `<button type="button" class="lien lien-danger" data-suppr="${esc(a.id)}">${programmee ? 'Annuler' : 'Supprimer'}</button>` : ''}
    </article>`;
  }).join('');
}

// Inscrit (joueur ou PNJ, liste d'attente comprise) à un GN en cours ou à venir : les orgas ont alors besoin de ses infos
const inscritAUnGn = () => gns.some((g) => g.inscrit && ['joueur', 'pnj'].includes(g.mon_role) && !gnTermine(g));

async function vueProfil() {
  await rafraichirSession();
  const inscrit = inscritAUnGn();
  const noteInfos = (quoi, reste = '') => `<p class="encart pleine note-infos">${inscrit
    ? `Vous êtes inscrit(e) à un GN : ${quoi} sont obligatoires, pour la sécurité et l'organisation du jeu.`
    : `Tant que vous n'êtes inscrit(e) à aucun GN, ${quoi} sont <strong>facultatifs</strong>. Ils vous seront demandés au moment de vous inscrire.`}${reste}</p>`;
  const p = moi();
  const photo = (await api.photoUrls([p]))[p.id];
  vue.innerHTML = `
    <h1>Mon profil</h1>
    ${ongletsHtml('profil', [['moi', 'Moi'], ['sante', 'Santé et urgence'], ['preferences', 'Préférences'], ['compte', 'Compte et sécurité']])}
    <div data-panneau="moi sante">
    <p class="encart">Ce profil est <strong>commun à tous vos GN</strong> : vous le remplissez une seule fois. Votre personnage, votre BG et vos tâches sont propres à chaque jeu.</p>
    <p class="aide">Vos infos personnelles ne sont visibles que par vous, les ORGA+ des GN où vous êtes inscrit(e) et les ORGA qu'ils chargent des inscriptions. Les champs marqués <span class="requis">*</span> sont obligatoires.${inscrit ? ' Si vous les modifiez, vos inscriptions repassent en attente de validation.' : ''}</p>
    </div>
    <section class="carte bloc-photo" data-panneau="moi">
      ${avatarHtml(photo, nomComplet(p), 'grand')}
      <div>
        <h2>Photo de profil <small class="aide">(facultative)</small></h2>
        <p class="aide">Elle aide les ORGA à vous reconnaître. Visible uniquement par vous et les organisateurs.</p>
        <label class="bouton bouton-secondaire bouton-petit" for="photo-fichier">${photo ? 'Changer la photo' : 'Ajouter une photo'}</label>
        <input id="photo-fichier" type="file" accept="image/*" hidden>
        ${photo ? '<button type="button" class="lien lien-danger" id="photo-suppr">Supprimer</button>' : ''}
      </div>
    </section>
    <form id="form-profil" class="formulaire grille carte" data-panneau="moi sante">
      <div class="panneau" data-panneau="moi">
      ${noteInfos('la date de naissance et le téléphone')}
      ${champsProfilHtml(p, { onglet: 'moi', apresNom: champsPseudoHtml(p), inscrit })}
      <div class="champ pleine accord" id="bloc-parental"${age(p.date_naissance) != null && age(p.date_naissance) < 15 ? '' : ' hidden'}>
        <label class="case"><input type="checkbox" id="accord-parental"${p.accord_parental_le ? ' checked' : ''}>
        J'ai moins de 15 ans : un parent ou tuteur légal a lu la <a href="confidentialite.html" target="_blank">politique de confidentialité</a> et accepte que je m'inscrive. <span class="requis">*</span></label>
      </div>
      </div>
      <div class="panneau" data-panneau="sante">
      ${reglagesForge.beta ? '<p class="encart encart-attention pleine"><strong>Bêta-test :</strong> n\'entrez rien de vrai ici. Inventez un contact d\'urgence et des infos de santé : les orgas des GN où vous vous inscrivez les voient.</p>' : ''}
      ${noteInfos('le nom et le téléphone du contact d\'urgence', ' Le régime alimentaire et les infos médicales restent toujours facultatifs.')}
      ${champsProfilHtml(p, { onglet: 'sante', inscrit })}
      <div class="champ pleine accord">
        <label class="case"><input type="checkbox" id="accord-sante"${p.consentement_sante_le ? ' checked' : ''}>
        J'accepte que mes infos de santé et mon régime alimentaire soient conservés et transmis aux ORGA+ des GN où je m'inscris (et aux ORGA qu'ils chargent des inscriptions), uniquement pour ma sécurité et les repas.</label>
        <small class="aide">Sans cet accord, le régime alimentaire et les infos médicales restent vides. Si vous décochez, ils sont effacés. <a href="confidentialite.html" target="_blank">En savoir plus</a></small>
      </div>
      </div>
      <div class="actions pleine"><button class="bouton" type="submit">Enregistrer</button></div>
    </form>
    <section class="carte" id="apparence" data-panneau="preferences">
      <h2>Apparence</h2>
      <form id="form-affichage" class="formulaire">
        ${window.forgeTheme?.possible ? `<div class="champ"><label for="af-mode">Mode</label>
          <select id="af-mode" name="mode">${[['sombre', 'Sombre'], ['clair', 'Clair'], ['auto', 'Comme mon appareil']].map(([k, l]) => `<option value="${k}"${window.forgeTheme.mode() === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
          <small>Vaut pour tout le site. Le bouton ☀ / ☾ en haut de chaque page fait la même chose.</small></div>` : ''}
        ${choixThemeHtml('theme', window.forgeTheme?.theme(), { legende: 'Thème des pages ForgeRôle', aide: 'Dans l\'espace et sur la page d\'un GN, c\'est le thème choisi par son équipe qui s\'affiche. Ces deux choix sont gardés sur cet appareil.' })}
      </form>
    </section>
    <section class="carte" id="compte-discord" data-panneau="preferences">
      <h2>Compte Discord</h2>
      <div id="zone-discord"><p class="aide">Chargement…</p></div>
    </section>
    <section class="carte" id="lettres-infos" data-panneau="preferences">
      <h2>Lettres d'infos</h2>
      <form id="form-lettres" class="formulaire">
        <label class="case"><input type="checkbox" name="lettres_gn"${p.lettres_gn !== false ? ' checked' : ''}>
          Recevoir par e-mail les lettres des GN où je suis inscrit(e) (infos pratiques, nouvelles du jeu)</label>
        <label class="case"><input type="checkbox" name="lettres_forge"${p.lettres_forge ? ' checked' : ''}>
          Recevoir la lettre d'infos de ForgeRôle (nouveaux GN, nouveautés du site), quelques fois par an</label>
        <small class="aide">Les e-mails liés à vos inscriptions (validation, réponses des orgas, rappels de tâches) et les informations importantes sur le service sont toujours envoyés.</small>
        <div class="actions"><button class="bouton bouton-secondaire" type="submit">Enregistrer mes choix</button></div>
      </form>
    </section>
    <section class="carte" data-panneau="compte">
      <h2>E-mail et mot de passe</h2>
      <form id="form-mdp" class="formulaire">
        <div class="champ"><label for="email-compte">E-mail du compte</label><input id="email-compte" type="email" value="${esc(p.email)}" autocomplete="username" disabled></div>
        <div class="champ"><label for="mdp-nouveau">Nouveau mot de passe</label><input id="mdp-nouveau" name="password" type="password" minlength="10" autocomplete="new-password" required></div>
        <div class="champ"><label for="mdp-nouveau2">Confirmer le mot de passe</label><input id="mdp-nouveau2" name="password2" type="password" autocomplete="new-password" required></div>
        <div class="actions"><button class="bouton" type="submit">Changer le mot de passe</button></div>
      </form>
    </section>
    <section class="carte" id="double-auth" data-panneau="compte">
      <h2>Double authentification</h2>
      <div id="zone-mfa"><p class="aide">Chargement…</p></div>
    </section>
    <section class="carte" id="conservation" data-panneau="compte">
      <h2>Combien de temps vos données sont gardées</h2>
      <ul class="liste-conservation">
        <li><strong>Santé, régime alimentaire et contact d'urgence</strong> : ils ne servent qu'à votre sécurité pendant les jeux. Ils sont effacés automatiquement <strong>3 mois après la fin de votre dernier GN</strong>, si vous n'êtes inscrit(e) à aucun autre GN en cours ou à venir. Vous pourrez les remplir à nouveau à votre prochaine inscription.</li>
        <li><strong>Vos coordonnées</strong> : les orgas d'un GN n'y ont plus accès 3 mois après la fin de ce GN.</li>
        <li><strong>Vos réponses aux formulaires des orgas</strong> : effacées 3 mois après le GN, ou dès que vous le quittez.</li>
        <li><strong>Votre compte</strong> : s'il reste <strong>2 ans sans connexion</strong>, il est supprimé avec toutes ses données. Un mois avant, vous recevez un e-mail de rappel, puis un dernier rappel 7 jours avant. Il suffit de vous connecter une fois pour le garder. Un compte inscrit à un GN en cours ou à venir n'est jamais supprimé.</li>
        <li>Vous pouvez à tout moment modifier vos infos, récupérer toutes vos données ou supprimer votre compte vous-même. Détails dans la <a href="confidentialite.html" target="_blank">politique de confidentialité</a>.</li>
      </ul>
      <p><button type="button" class="bouton bouton-secondaire" id="export-donnees">Télécharger mes données</button></p>
    </section>
    <section class="carte zone-danger" data-panneau="compte">
      <h2>Supprimer mon compte</h2>
      <p>Votre profil, vos infos personnelles, vos personnages, vos fiches PNJ et vos inscriptions dans tous les GN seront <strong>effacés définitivement</strong>.</p>
      <p class="aide">Si vous êtes le seul ORGA+ d'un GN en cours, demandez d'abord à l’admin ForgeRôle de nommer un autre ORGA+.</p>
      <button type="button" class="bouton bouton-danger" id="suppr-compte">Supprimer mon compte</button>
    </section>`;
  // Apparence : appliquée tout de suite, sans bouton Enregistrer
  const faff = document.getElementById('form-affichage');
  faff.onchange = (e) => {
    if (e.target.name === 'mode') window.forgeTheme?.choisirMode(e.target.value);
    else window.forgeTheme?.choisirTheme(faff.theme.value);
  };
  faff.onsubmit = (e) => e.preventDefault();
  const fl = document.getElementById('form-lettres');
  fl.onsubmit = (e) => {
    e.preventDefault();
    action(e.submitter, () => api.saveProfile(p.id, { lettres_gn: fl.lettres_gn.checked, lettres_forge: fl.lettres_forge.checked }), 'Choix enregistrés.');
  };
  const fm = document.getElementById('form-mdp');
  brancherIndicateurMdp(fm.password);
  fm.onsubmit = (e) => {
    e.preventDefault();
    const faible = erreurMotDePasse(fm.password.value);
    if (faible || fm.password.value !== fm.password2.value) {
      toast(faible || 'Les deux mots de passe ne sont pas identiques.', 'erreur');
      return;
    }
    action(e.submitter, async () => { await api.updatePassword(fm.password.value); fm.reset(); fm.password.dispatchEvent(new Event('input')); }, 'Mot de passe modifié.');
  };
  document.getElementById('suppr-compte').onclick = async (e) => {
    if (!confirm('Supprimer définitivement votre compte ? Cette action ne peut pas être annulée.')) return;
    const mdp = await demanderMotDePasse('Supprimer mon compte', 'Dernière vérification : retapez votre mot de passe.');
    if (mdp == null) return;
    action(e.target, async () => {
      await api.verifierMotDePasse(mdp);
      await api.supprimerMonCompte();
      location.href = 'index.html';
    }, 'Compte supprimé.');
  };
  dessinerMfa();
  dessinerDiscordProfil();
  document.getElementById('export-donnees').onclick = (e) => action(e.target, async () => {
    const donnees = await api.exporterMesDonnees();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(donnees, null, 2)], { type: 'application/json' }));
    a.download = `mes-donnees-forgerole-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }, 'Vos données sont téléchargées.');
  const form = document.getElementById('form-profil');
  const accordSante = document.getElementById('accord-sante');
  const blocParental = document.getElementById('bloc-parental');
  // sans accord, pas d'infos de santé ni de régime
  const majAccord = () => {
    ['sante', 'regime'].forEach((k) => { if (form.elements[k]) form.elements[k].disabled = !accordSante.checked; });
  };
  accordSante.onchange = () => {
    if (!accordSante.checked && p.consentement_sante_le && !confirm('Retirer votre accord ? Vos infos de santé et votre régime alimentaire seront effacés.')) {
      accordSante.checked = true;
      return;
    }
    majAccord();
  };
  majAccord();
  const pseudoAffiche = brancherPseudo(form);
  if (form.elements.date_naissance) {
    form.elements.date_naissance.addEventListener('change', () => {
      const a = age(form.elements.date_naissance.value);
      blocParental.hidden = !(a != null && a < 15);
    });
  }
  // Repère sur les onglets où il manque une info obligatoire, tenu à jour pendant la saisie
  const majManques = () => ['moi', 'sante'].forEach((nom) => {
    const manque = [...form.querySelectorAll(`[data-panneau="${nom}"] [required]`)].some((c) => !c.value.trim())
      || (nom === 'moi' && !blocParental.hidden && !document.getElementById('accord-parental').checked);
    const bouton = vue.querySelector(`.onglets-page [data-onglet="${nom}"]`);
    bouton.querySelector('.manque')?.remove();
    if (manque) bouton.insertAdjacentHTML('beforeend', pointManque('Infos obligatoires à compléter'));
  });
  form.addEventListener('input', majManques);
  form.addEventListener('change', majManques);
  brancherOnglets();
  majManques();
  form.onsubmit = (e) => {
    e.preventDefault();
    const d = lireFormulaire(form);
    const maintenant = new Date().toISOString();
    d.afficher_pseudo = pseudoAffiche();
    d.consentement_sante_le = accordSante.checked ? (p.consentement_sante_le || maintenant) : null;
    if (!accordSante.checked) { d.sante = null; d.regime = null; }
    d.accord_parental_le = blocParental.hidden ? (p.accord_parental_le || null)
      : document.getElementById('accord-parental').checked ? (p.accord_parental_le || maintenant) : null;
    action(form.querySelector('[type=submit]'), async () => {
      await api.saveProfile(p.id, d);
      await vueProfil();
    }, 'Profil enregistré.');
  };
  const champPhoto = document.getElementById('photo-fichier');
  champPhoto.onchange = () => {
    if (!champPhoto.files[0]) return;
    action(null, async () => {
      await api.uploadPhoto(p.id, await redimensionnerImage(champPhoto.files[0]));
      await vueProfil();
    }, 'Photo enregistrée.');
  };
  const supprPhoto = document.getElementById('photo-suppr');
  if (supprPhoto) {
    supprPhoto.onclick = () => action(supprPhoto, async () => { await api.deletePhoto(p.id); await vueProfil(); }, 'Photo supprimée.');
  }
}

// Mode changé par le bouton de l'en-tête pendant que « Mon profil » est ouvert : la liste suit
document.addEventListener('forge-mode', () => {
  const liste = document.getElementById('af-mode');
  if (liste) liste.value = window.forgeTheme.mode();
});

// Compte Discord lié (bot ForgeRôle) : rôles donnés automatiquement sur les Discord des GN
async function dessinerDiscordProfil() {
  const zone = document.getElementById('zone-discord');
  if (!zone) return;
  const lie = await api.getMonDiscord().catch(() => null);
  if (!zone.isConnected) return; // page quittée pendant le chargement
  zone.innerHTML = lie
    ? `<p>Lié au compte Discord <strong>${esc(lie.pseudo)}</strong> depuis le ${esc(fmtDateCourte(lie.lie_le))}.</p>
       <p class="aide">Sur les Discord des GN où vous êtes inscrit(e) et qui utilisent le bot ForgeRôle, vos rôles (Joueur, PNJ, Orga, groupe…) suivent vos inscriptions. Vous pouvez aussi taper <code>/mes-taches</code> ou <code>/mon-perso</code> sur ces serveurs (réponse visible de vous seul).</p>
       <label class="case"><input type="checkbox" id="discord-mp"${lie.messages_prives !== false ? ' checked' : ''}> Recevoir les messages privés du bot (inscription validée, document demandé ou refusé, fiche validée, BG disponible)</label>
       <p><button type="button" class="bouton bouton-secondaire bouton-petit" id="discord-relier">Changer de compte Discord</button>
       <button type="button" class="lien lien-danger" id="discord-delier">Délier</button></p>`
    : `<p class="aide">Facultatif. Liez votre compte Discord pour recevoir automatiquement vos rôles sur le Discord des GN (et sur celui de ForgeRôle), et utiliser les commandes du bot. ForgeRôle ne garde que votre identifiant et votre pseudo Discord, jamais vos messages ni vos serveurs.</p>
       <p><button type="button" class="bouton bouton-secondaire" id="discord-relier">Lier mon compte Discord</button></p>`;
  zone.querySelector('#discord-relier').onclick = (e) => action(e.target, async () => { location.href = await api.discordLien('compte'); });
  const mp = zone.querySelector('#discord-mp');
  if (mp) mp.onchange = () => action(mp, () => api.discordMessagesPrives(mp.checked), mp.checked ? 'Messages privés activés.' : 'Vous ne recevrez plus de messages privés du bot.');
  const delier = zone.querySelector('#discord-delier');
  if (delier) {
    delier.onclick = (e) => {
      if (!confirm('Délier votre compte Discord ? Le bot vous retirera les rôles qu\'il vous avait donnés.')) return;
      action(e.target, async () => { await api.delierDiscord(); await dessinerDiscordProfil(); }, 'Compte Discord délié.');
    };
  }
}

// ---------------------------------------------------------------------
//  Choix des compétences (fiche perso)
// ---------------------------------------------------------------------
async function chargerReglesCompetences() {
  const [comps, archetypes, ev] = await Promise.all([api.listCompetences(), api.listArchetypes(), api.getEvent()]);
  return { comps, archetypes, budget: ev.points_competences ?? 10 };
}

function competenceHtml(c, coche, lectureSeule, comps) {
  const prerequis = c.prerequis_id ? comps.find((x) => x.id === c.prerequis_id) : null;
  return `<label class="competence${coche ? ' choisie' : ''}">
    <input type="checkbox" data-comp="${esc(c.id)}" data-cout="${c.cout}"${prerequis ? ` data-prereq="${esc(prerequis.id)}"` : ''}${coche ? ' checked' : ''}${lectureSeule ? ' disabled' : ''}>
    <span class="competence-corps">
      <span class="competence-titre"><strong>${esc(c.nom)}</strong><span class="cout">${c.cout} pt${c.cout > 1 ? 's' : ''}</span></span>
      ${c.description ? `<span class="competence-desc">${esc(c.description)}</span>` : ''}
      ${c.effet ? `<span class="competence-effet"><em>Effet :</em> ${esc(c.effet)}</span>` : ''}
      ${prerequis ? `<span class="competence-prereq">🔗 Nécessite : ${esc(prerequis.nom)}</span>` : ''}
    </span>
  </label>`;
}

// Affiche les compétences disponibles pour un archétype et le compteur de points
function rendreCompetences(zone, regles, archetypeId, choisies, { lectureSeule = false, limiter = true } = {}) {
  const { comps, archetypes, budget } = regles;
  const generales = comps.filter((c) => !c.archetype_id);
  const archetype = archetypes.find((a) => a.id === archetypeId);
  const speciales = archetype ? comps.filter((c) => c.archetype_id === archetype.id) : [];
  const dispo = new Set([...generales, ...speciales].map((c) => c.id));
  const coches = new Set([...choisies].filter((cid) => dispo.has(cid)));
  zone.innerHTML = `
    <div class="points" aria-live="polite">Points utilisés : <strong data-utilises>0</strong> / ${budget}
      <span class="points-reste" data-reste></span></div>
    <h3>Compétences générales</h3>
    <div class="competences">${generales.map((c) => competenceHtml(c, coches.has(c.id), lectureSeule, comps)).join('') || '<p class="vide">Aucune.</p>'}</div>
    ${archetype ? `<h3>Compétences de ${esc(archetype.nom)}</h3>
      <div class="competences">${speciales.map((c) => competenceHtml(c, coches.has(c.id), lectureSeule, comps)).join('') || '<p class="vide">Aucune pour l\'instant.</p>'}</div>`
    : '<p class="encart encart-discret">Les compétences d\'archétype apparaîtront quand les ORGA auront attribué un archétype.</p>'}`;

  const cases = [...zone.querySelectorAll('[data-comp]')];
  const parId = Object.fromEntries(cases.map((x) => [x.dataset.comp, x]));
  const prerequisOk = (x) => !x.dataset.prereq || parId[x.dataset.prereq]?.checked;
  const maj = () => {
    // décocher en cascade ce qui n'a plus sa compétence préalable
    let change = true;
    while (change) {
      change = false;
      cases.forEach((x) => { if (x.checked && !prerequisOk(x)) { x.checked = false; change = true; } });
    }
    const total = cases.filter((x) => x.checked).reduce((t, x) => t + Number(x.dataset.cout), 0);
    const reste = budget - total;
    zone.querySelector('[data-utilises]').textContent = total;
    const r = zone.querySelector('[data-reste]');
    r.textContent = reste >= 0 ? `(${reste} restant${reste > 1 ? 's' : ''})` : `(${-reste} de trop !)`;
    zone.querySelector('.points').classList.toggle('depasse', reste < 0);
    cases.forEach((x) => {
      x.closest('.competence').classList.toggle('choisie', x.checked);
      if (!lectureSeule) x.disabled = !x.checked && (!prerequisOk(x) || (limiter && Number(x.dataset.cout) > reste));
      x.closest('.competence').classList.toggle('bloquee', !x.checked && !prerequisOk(x));
    });
  };
  cases.forEach((x) => { x.onchange = maj; });
  maj();
}

const verrouillee = (perso) => !!(perso && (perso.statut === 'valide' || perso.valide_referent_le || perso.valide_mjplus_le));

// Affiche où en est la validation : référent + ORGA+, ou l'un des deux si le GN a choisi la validation simple
const validationSimple = () => !!gnCourant?.validation_simple;
function etatValidations(obj) {
  const etape = (fait, libelle) => `<span class="validation ${fait ? 'faite' : ''}">${fait ? '✔' : '○'} ${libelle}</span>`;
  if (validationSimple()) return `<span class="validations">${etape(obj?.valide_referent_le && obj?.valide_mjplus_le, 'Orga')}</span>`;
  return `<span class="validations">${etape(obj?.valide_referent_le, 'ORGA référent')}${etape(obj?.valide_mjplus_le, 'ORGA+')}</span>`;
}

function nomsReferents(refs) {
  return refs.length ? refs.map((o) => esc(nomComplet(o))).join(', ') : '<span class="vide">aucun pour l\'instant</span>';
}

async function mesReferents() {
  const [refs, orgas] = await Promise.all([api.listReferents(), api.listOrganisateurs()]);
  return refs.filter((r) => r.joueur_id === moi().id).map((r) => orgas.find((o) => o.id === r.mj_id)).filter(Boolean);
}

function competencesCochees(zone) {
  return [...zone.querySelectorAll('[data-comp]:checked')].map((x) => x.dataset.comp);
}

async function vuePersonnage() {
  if (moi().role === 'pnj' || (moi().liste_attente && !(await api.getPersonnage(moi().id)))) {
    vue.innerHTML = `<h1>Ma fiche de personnage</h1>
      <div class="encart">${moi().role === 'pnj'
    ? 'Vous êtes inscrit comme PNJ : l\'orga vous donnera vos rôles. Pas de fiche à remplir de votre côté.'
    : 'Vous êtes sur la liste d\'attente. Vous pourrez créer votre personnage dès qu\'un ORGA+ vous aura donné une place.'}</div>`;
    return;
  }
  const [perso, regles, refs, precedent] = await Promise.all([
    api.getPersonnage(moi().id), chargerReglesCompetences(), mesReferents(), api.getPersonnagePrecedent().catch(() => null)]);
  const verrou = verrouillee(perso);
  // GN « suite » : proposer de reprendre son perso vivant du GN précédent
  const reprise = !perso && precedent ? (precedent.vivant === false
    ? `<div class="encart encart-discret">☠ Votre personnage <strong>${esc(precedent.nom)}</strong> est mort dans ${esc(precedent.gn_nom)} : il faudra en créer un nouveau.</div>`
    : `<div class="encart"><strong>Ce GN fait suite à ${esc(precedent.gn_nom)}.</strong> Vous pouvez reprendre votre personnage <strong>${esc(precedent.nom)}</strong>${precedent.age != null ? ` : il aura ${Number(precedent.age) + Number(precedent.annees_ecoulees || 0)} ans (${precedent.annees_ecoulees || 0} an(s) passé(s) en jeu)` : ''}. Ses compétences seront à choisir à nouveau.
      <p><button type="button" class="bouton" id="importer">Reprendre ${esc(precedent.nom)}</button> <span class="aide">ou remplissez une nouvelle fiche ci-dessous.</span></p></div>`) : '';
  const archetype = regles.archetypes.find((a) => a.id === perso?.archetype_id);
  vue.innerHTML = `
    <h1>Ma fiche de personnage ${perso?.vivant === false ? '<span class="badge badge-mort">☠ Mort</span>' : ''}</h1>
    ${reprise}
    <p>Statut : ${badgeStatut(perso?.statut)} ${perso && perso.statut !== 'brouillon' ? etatValidations(perso) : ''}</p>
    <p>Vos ORGA référents : ${nomsReferents(refs)}</p>
    ${perso ? '<p><button type="button" class="bouton bouton-secondaire bouton-petit" id="pdf-fiche">📄 Télécharger ma fiche en PDF</button></p>' : ''}
    ${perso?.commentaire_mj ? `<div class="encart"><strong>Message des ORGA :</strong><div class="texte">${texteEnParagraphes(perso.commentaire_mj)}</div></div>` : ''}
    ${perso?.statut === 'valide' ? '<div class="encart encart-ok">🔒 Votre fiche est validée par les orgas. Elle est verrouillée : contactez vos ORGA pour toute modification.</div>'
    : verrou ? '<div class="encart">🔒 Votre fiche est en cours de validation : elle est verrouillée en attendant la seconde validation.</div>' : ''}
    <form id="form-perso" class="formulaire carte">
      <div class="formulaire grille">
        ${champsPersoHtml(gnCourant, perso, { lectureSeule: verrou })}
        <div class="champ pleine"><label>Archétype</label>
          <p class="archetype">${archetype ? `<strong>${esc(archetype.nom)}</strong>${archetype.description ? ` · ${esc(archetype.description)}` : ''}` : '<span class="vide">Pas encore attribué par les ORGA.</span>'}</p></div>
      </div>
      <div${mod('competences') ? '' : ' hidden'}>
        <h2>Compétences</h2>
        <div id="zone-competences"></div>
      </div>
      ${verrou ? '' : `<div class="actions">
        <button class="bouton bouton-secondaire" type="submit" data-statut="brouillon" formnovalidate>Enregistrer le brouillon</button>
        <button class="bouton" type="submit" data-statut="soumis">Envoyer aux ORGA</button>
      </div>`}
    </form>`;
  const zone = document.getElementById('zone-competences');
  rendreCompetences(zone, regles, perso?.archetype_id, new Set(perso?.competences || []), { lectureSeule: verrou });
  const form = document.getElementById('form-perso');
  form.onsubmit = (e) => {
    e.preventDefault();
    if (verrou) return;
    const statut = e.submitter?.dataset.statut || 'brouillon';
    action(e.submitter, async () => {
      if (statut === 'brouillon' && !form.nom.value.trim()) throw new Error('Donnez au moins un nom à votre personnage.');
      await api.savePersonnage(moi().id, { ...donneesPerso(form, perso), competences: competencesCochees(zone), statut });
      await vuePersonnage();
    }, statut === 'soumis' ? 'Fiche envoyée aux ORGA !' : 'Brouillon enregistré.');
  };
  const pdf = document.getElementById('pdf-fiche');
  const outils = await charger('outils');
  if (pdf) pdf.onclick = () => action(pdf, outils.imprimerMaFiche);
  const liensHtml = await outils.mesLiensHtml();
  if (liensHtml) form.insertAdjacentHTML('afterend', liensHtml);
  const imp = document.getElementById('importer');
  if (imp) imp.onclick = () => action(imp, async () => { await api.importerPerso(); await vuePersonnage(); }, `${precedent.nom} est de retour !`);
}

async function vueBg() {
  const bgs = await api.listBg(moi().id);
  const nouveau = (b) => estNouveau(dateBgVisible(b), 'bg');
  vue.innerHTML = `
    <h1>Mon BG</h1>
    <p class="aide">Le BG (background) de votre personnage, rédigé par les ORGA.</p>
    ${bgs.length ? `<ul class="liste-fichiers">${bgs.map((b, i) => `
      <li><div><strong>${esc(b.nom)}</strong> ${nouveau(b) ? badgeNouveau : ''}<p>Ajouté le ${esc(fmtDateCourte(b.created_at))}</p></div>
      ${boutonsFichierHtml(i, b.nom)}</li>`).join('')}</ul>`
    : '<p class="vide">Votre BG n\'est pas encore disponible. Les ORGA le déposeront ici.</p>'}`;
  brancherBoutonsFichier(vue, bgs, api.bgUrl);
  marquerVu('bg');
  if (nbBgNouveaux) { nbBgNouveaux = 0; dessinerMenu('bg'); }
}

// Tri d'un tableau par colonne : un clic trie, un second clic inverse.
// valeurs : { clé de colonne: (ligne) => valeur à comparer }
function brancherTri(table, valeurs, etat, redessiner) {
  const marquer = () => table.querySelectorAll('th[data-tri]').forEach((x) => {
    const actif = etat.cle === x.dataset.tri;
    x.dataset.sens = actif ? etat.sens : '';
    x.setAttribute('aria-sort', actif ? (etat.sens === 'asc' ? 'ascending' : 'descending') : 'none');
  });
  table.querySelectorAll('th[data-tri]').forEach((th) => {
    th.classList.add('triable');
    th.tabIndex = 0;
    const trier = () => {
      etat.sens = etat.cle === th.dataset.tri && etat.sens === 'asc' ? 'desc' : 'asc';
      etat.cle = th.dataset.tri;
      marquer();
      redessiner();
    };
    th.onclick = trier;
    th.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); trier(); } };
  });
  marquer();
  return (liste) => {
    const f = valeurs[etat.cle];
    if (!f) return liste;
    const vide = (v) => v == null || v === '';
    const pleins = liste.filter((j) => !vide(f(j)));
    pleins.sort((a, b) => {
      const x = f(a), y = f(b);
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr', { numeric: true });
      return etat.sens === 'desc' ? -c : c;
    });
    // les valeurs vides restent à la fin
    return pleins.concat(liste.filter((j) => vide(f(j))));
  };
}

// Onglets dans une page : [data-onglet] montre les blocs dont data-panneau contient son nom.
// L'onglet choisi est retenu (par page) si la page se redessine. Un seul onglet possible : pas de barre, tout est montré.
// alerte : point rouge sur l'onglet, avec ce texte au survol.
const ongletsRetenus = {};
// Pages dont l'adresse donne l'onglet (#site/emails) : lien direct possible, le menu ouvre toujours le premier
const ONGLETS_DANS_ADRESSE = new Set(['profil', 'accueil', 'site', 'gns', 'stats', 'evenement', 'equipe', 'competences', 'charte', 'cloture', 'logistique']);
const pointManque = (texte) => ` <span class="manque" role="img" aria-label="${esc(texte)}" title="${esc(texte)}"></span>`;
function ongletsHtml(page, onglets) {
  if (onglets.length < 2) return '';
  const actif = onglets.some(([k]) => k === ongletsRetenus[page]) ? ongletsRetenus[page] : onglets[0][0];
  return `<div class="onglets onglets-page" role="tablist" data-page="${esc(page)}">${onglets.map(([k, libelle, alerte]) => `<button type="button" role="tab" data-onglet="${esc(k)}"${k === actif ? ' class="actif" aria-selected="true"' : ' aria-selected="false"'}>${esc(libelle)}${alerte ? pointManque(alerte) : ''}</button>`).join('')}</div>`;
}
// Rend la fonction qui ouvre un onglet par son nom
function brancherOnglets(racine = vue) {
  const barre = racine.querySelector('.onglets-page');
  if (!barre) return () => {};
  const montrer = (nom) => {
    ongletsRetenus[barre.dataset.page] = nom;
    barre.querySelectorAll('[data-onglet]').forEach((b) => { const ok = b.dataset.onglet === nom; b.classList.toggle('actif', ok); b.setAttribute('aria-selected', ok); });
    racine.querySelectorAll('[data-panneau]').forEach((el) => { el.hidden = !el.dataset.panneau.split(' ').includes(nom); });
  };
  // choix de la personne : aussi dans l'adresse, pour le retrouver après un rechargement ou un retour en arrière
  const choisir = (nom) => {
    montrer(nom);
    const { page } = barre.dataset;
    if (ONGLETS_DANS_ADRESSE.has(page) && [page, ''].includes(location.hash.slice(1).split('/')[0])) history.replaceState(history.state, '', `#${page}/${nom}`);
  };
  barre.querySelectorAll('[data-onglet]').forEach((b) => { b.onclick = () => choisir(b.dataset.onglet); });
  // un champ obligatoire vide dans un onglet caché : on ouvre son onglet
  // (écouté sur chaque formulaire, redessiné avec la page : rien ne s'accumule sur « vue », qui reste en place)
  racine.querySelectorAll('form').forEach((f) => f.addEventListener('invalid', (e) => {
    if (e.target !== [...f.elements].find((c) => c.willValidate && !c.validity.valid)) return; // le premier seulement
    const p = e.target.closest('.panneau');
    if (p && p.hidden) choisir(p.dataset.panneau.split(' ')[0]);
  }, true));
  montrer(barre.querySelector('.actif').dataset.onglet);
  return choisir;
}

// Mon matériel : ce que l'orga remettra au joueur ou au PNJ
async function vueMonMateriel() {
  const perso = moi().role === 'joueur' ? await api.getPersonnage(moi().id).catch(() => null) : null;
  const html = await charger('outils').then((o) => o.monMaterielHtml(perso)).catch(() => '');
  vue.innerHTML = `<h1>Mon matériel</h1>${html.replace('<h2>Mon matériel', '<h2>Ma liste')
    || `<div class="encart">${moi().liste_attente ? 'Vous êtes sur la liste d\'attente : pas de matériel tant que vous n\'avez pas de place.' : 'Rien de prévu pour l\'instant.'}</div>`}`;
}
async function vueMaFichePnj() {
  const fiche = await api.getFichePnj(moi().id);
  vue.innerHTML = `
    <h1>Ma fiche PNJ</h1>
    <p class="aide">Ces infos aident l'orga à vous confier des rôles qui vous conviennent. Vous pouvez les modifier à tout moment.</p>
    <form id="form-ma-fiche-pnj" class="formulaire grille carte">
      ${champsHtml(champsFichePnj(gnCourant), (cle) => fiche?.champs?.[cle], { prefixe: 'mfp' })}
      <div class="actions pleine"><button class="bouton" type="submit">Enregistrer</button></div>
    </form>`;
  const form = document.getElementById('form-ma-fiche-pnj');
  form.onsubmit = (e) => {
    e.preventDefault();
    action(e.submitter, async () => { await api.saveFichePnj(moi().id, lireChamps(form, fiche?.champs)); await vueMaFichePnj(); }, 'Fiche PNJ enregistrée.');
  };
}

// ---------------------------------------------------------------------
//  Infos pratiques : indispensables, donc toujours là (hors module), pour les inscrits comme pour les orgas.
//  Réglées par l'ORGA+ dans Infos du GN > Infos pratiques (rangées dans logistique_reglages, que seuls les inscrits lisent).
// ---------------------------------------------------------------------
async function vueInfosPratiques() {
  const [ev, R, surPlace] = await Promise.all([
    api.getEvent(), api.getLogistiqueReglages(),
    mod('partenaires') ? api.partenairesDuGn(gnCourant.id).catch(() => []) : [],
  ]);
  const aApporter = String(R.a_apporter || '').split('\n').map((x) => x.trim()).filter(Boolean);
  const infos = [
    ev.date_debut && ['Dates', esc(datesEvenement(ev))],
    ev.lieu && ['Lieu', esc(ev.lieu)],
    R.adresse && ['Adresse', `${esc(R.adresse)} · <a href="https://www.openstreetmap.org/search?query=${encodeURIComponent(R.adresse)}" target="_blank" rel="noopener">Voir sur la carte ↗</a>`],
    R.accueil && ['Accueil', esc(R.accueil)],
    R.acces && ['Accès', esc(R.acces)],
  ].filter(Boolean);
  const texte = texteEnParagraphes(ev.infos_pratiques);
  const manque = !R.adresse && !R.accueil && !R.acces && !aApporter.length && !texte;
  vue.innerHTML = `
    <h1>Infos pratiques</h1>
    ${estMjPlus() ? '<p><a href="#evenement/infos">Modifier les infos pratiques</a></p>' : ''}
    ${manque ? `<div class="encart encart-discret">${infos.length ? 'L\'adresse, l\'accueil et l\'accès' : 'Les infos pratiques'} arrivent bientôt.</div>` : ''}
    ${infos.length ? `<section class="carte"><h2>Venir sur place</h2>
      <ul class="liste-infos">${infos.map(([k, v]) => `<li><strong>${k}</strong> ${v}</li>`).join('')}</ul></section>` : ''}
    ${aApporter.length ? `<section class="carte"><h2>À apporter</h2><ul>${aApporter.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}
    ${texte ? `<section class="carte"><h2>Bon à savoir</h2><div class="texte">${texte}</div></section>` : ''}
    ${surPlace.length ? `<section class="carte"><h2>Sur place : artisans et boutiques</h2>
      <p class="aide">Les partenaires présents sur le GN : pensez-y pour une réparation, un costume ou un accessoire.</p>
      <ul class="liste-infos">${surPlace.map((p) => `<li><strong><a href="${esc(lienVitrine(p))}" target="_blank">${esc(p.nom)}</a></strong>
        <small class="aide">${esc(p.genre === 'association' ? 'Association' : CATEGORIES_PARTENAIRE[p.categorie] || 'Partenaire')}</small>
        ${p.presence ? `<br>${esc(p.presence)}` : ''}${p.emplacement ? `<br><small>Où : ${esc(p.emplacement)}</small>` : ''}</li>`).join('')}</ul>
    </section>` : ''}
    ${mod('logistique') && !estMj() ? '<p class="aide">Pour indiquer votre arrivée, vos repas ou votre couchage : <a href="#logistique">Venir au GN</a>.</p>' : ''}`;
}

// ---------------------------------------------------------------------
//  Mon inscription (le « profil » du joueur propre à ce GN)
// ---------------------------------------------------------------------
async function vueInscription() {
  await rafraichirSession();
  const p = moi();
  const refs = await mesReferents();
  const statut = p.liste_attente
    ? '<span class="badge badge-attente">Liste d\'attente</span> Il n\'y avait plus de place lors de votre inscription. Un ORGA+ vous préviendra si une place se libère.'
    : p.inscription_valide_le
      ? '<span class="badge badge-valide">Validée ✔</span> Un ORGA+ a validé votre inscription.'
      : `<span class="badge badge-soumis">En attente</span> Un ORGA+ doit valider votre inscription.${profilComplet(p) ? '' : ' Pensez d\'abord à <a href="#profil">compléter votre profil</a>.'}`;
  vue.innerHTML = `
    <h1>Mon inscription à ${esc(gnCourant.nom)}</h1>
    <section class="carte">
      <h2>Statut</h2>
      <p>Inscrit comme <strong>${esc(ROLES[p.role] || p.role)}</strong></p>
      <p>${statut}</p>
      ${p.inscrit_le ? `<p class="aide">Inscrit le ${esc(fmtDateCourte(p.inscrit_le))}.</p>` : ''}
      ${tarifsHtml(gnCourant)}
      <p>Vos ORGA référents : ${nomsReferents(refs)}</p>
      <p class="aide">Vos infos personnelles (contacts, urgence, santé…) sont dans votre <a href="#profil">profil global</a> (ForgeRôle), commun à tous vos GN.</p>
      <p>Adresse, accueil, accès, quoi apporter : tout est dans les <a href="#infos">infos pratiques</a>.</p>
      ${mod('logistique') ? '<p>Repas, couchage, covoiturage : remplissez la page <a href="#logistique">Venir au GN</a>.</p>' : ''}
    </section>
    ${mod('paiements') ? await charger('outils').then((o) => o.monPaiementHtml()) : ''}
    ${mod('droit_image') ? `<form id="form-droit-image" class="formulaire carte">
      <h2>Droit à l'image ${badgeDroitImage(p.droit_image)}</h2>
      ${p.droit_image ? '' : '<p class="encart encart-attention">Vous n\'avez pas encore répondu : tant que vous ne choisissez pas, l\'orga considère que vous refusez.</p>'}
      ${choixDroitImageHtml(p.droit_image, 'di', { titre: false })}
      ${p.droit_image_le ? `<p class="aide">Choix enregistré le ${esc(fmtDateCourte(p.droit_image_le))}. Si une photo publiée ne respecte pas votre choix, signalez-la sur la page souvenir du GN : elle est masquée tout de suite.</p>` : ''}
      <div class="actions"><button class="bouton" type="submit">Enregistrer mon choix</button></div>
    </form>` : ''}
    ${mod('tablees') ? '<!-- lot O --><section class="carte" id="mon-groupe"></section>' : ''}
    <form id="form-inscription" class="formulaire carte">
      <h2>Remarques pour l'orga de ce GN</h2>
      <div class="champ"><label for="i-rem">Covoiturage, contraintes, envies de jeu, personnes avec qui vous venez…</label>
        <textarea id="i-rem" name="remarques_gn" rows="4">${esc(p.remarques_gn || '')}</textarea></div>
      <div class="actions"><button class="bouton" type="submit">Enregistrer</button></div>
    </form>
    <section class="carte">
      <h2>Quitter ce GN</h2>
      <p class="aide">Vous ne serez plus inscrit à ${esc(gnCourant.nom)} et l'équipe orga en sera prévenue. Votre profil et vos autres GN ne changent pas.</p>
      <button type="button" class="bouton bouton-danger" id="quitter">Quitter ${esc(gnCourant.nom)}</button>
    </section>`;
  if (mod('tablees')) await (await charger('inscriptions')).monGroupe(document.getElementById('mon-groupe'));
  if (mod('paiements')) (await charger('outils')).brancherMonPaiement(vueInscription);
  const form = document.getElementById('form-inscription');
  form.onsubmit = (e) => {
    e.preventDefault();
    action(form.querySelector('[type=submit]'), () => api.saveMaParticipation(lireFormulaire(form)), 'Remarques enregistrées.');
  };
  const formImage = document.getElementById('form-droit-image');
  if (formImage) formImage.onsubmit = (e) => {
    e.preventDefault();
    action(e.submitter, async () => { await api.setDroitImage(formImage.droit_image.value); await vueInscription(); }, 'Choix de droit à l\'image enregistré.');
  };
  document.getElementById('quitter').onclick = (e) => {
    if (!confirm(`Quitter ${gnCourant.nom} ? Votre fiche de personnage dans ce GN ne sera plus accessible.`)) return;
    action(e.target, async () => { await api.quitterGn(); location.hash = 'jeux'; location.reload(); });
  };
}

// Petites listes éditables (liens, événements, bureau) : une ligne par élément
function lignesHtml(liste, champs) {
  return (liste || []).map((x, i) => `
    <div class="ligne-edition" data-i="${i}">
      ${champs.map(([k, libelle, type = 'text', options]) => `
        <div class="champ${type === 'long' ? ' large' : ''}"><label>${esc(libelle)}</label>
          ${type === 'select'
            ? `<select data-k="${k}" aria-label="${esc(libelle)}">${Object.entries(options).map(([o, l]) => `<option value="${o}"${x[k] === o ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`
            : `<input data-k="${k}" aria-label="${esc(libelle)}" type="${type === 'long' ? 'text' : type}" value="${esc(x[k] || '')}"${type === 'long' ? ' maxlength="300"' : ''}>`}
        </div>`).join('')}
      <button type="button" class="lien lien-danger" data-retirer="${i}">Retirer</button>
    </div>`).join('');
}
function lireLignes(conteneur) {
  return [...conteneur.querySelectorAll('.ligne-edition')].map((ligne) => Object.fromEntries(
    [...ligne.querySelectorAll('[data-k]')].map((el) => [el.dataset.k, el.value.trim()]).filter(([, val]) => val !== ''),
  ));
}

// ---------------------------------------------------------------------
//  Choix du GN (une personne peut participer à plusieurs jeux)
// ---------------------------------------------------------------------
// Bêta (version de test) : chacun crée ses GN et les publie lui-même
const versAdresseGn = (nom) => nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const creationBetaHtml = () => `
    <section class="carte" id="creer-gn-beta">
      <h2>Créer mon GN</h2>
      <p class="aide">Pendant la bêta, chacun peut créer jusqu'à 5 GN. Vous en êtes l'ORGA+. Il est créé en brouillon : publiez-le ici quand vous voulez que les autres testeurs s'y inscrivent.</p>
      <form id="form-gn-beta" class="formulaire grille">
        <div class="champ"><label for="gb-nom">Nom du GN</label><input id="gb-nom" name="nom" maxlength="150" required></div>
        <div class="champ"><label for="gb-slug">Adresse de sa page</label><input id="gb-slug" name="slug" maxlength="80" pattern="[a-z0-9\\-]+" required><small class="aide">Lettres minuscules, chiffres et tirets.</small></div>
        ${choixFormuleHtml()}
        <div class="actions pleine"><button class="bouton" type="submit">Créer</button></div>
      </form>
    </section>`;
function brancherCreationBeta() {
  const f = document.getElementById('form-gn-beta');
  f.nom.oninput = () => { if (!f.slug.dataset.touche) f.slug.value = versAdresseGn(f.nom.value); };
  f.slug.oninput = () => { f.slug.dataset.touche = '1'; };
  f.onsubmit = (e) => {
    e.preventDefault();
    action(e.submitter, async () => {
      const g = await api.creerGnBeta(f.nom.value.trim(), f.slug.value.trim());
      await api.reglerModules(g, modulesDeFormule(f.formule.value));
      api.choisirGn(g);
      location.hash = 'evenement';
      location.reload();
    });
  };
  vue.querySelectorAll('[data-publier-beta]').forEach((b) => {
    b.onclick = () => {
      const publier = b.dataset.statut === 'publie';
      if (publier && !confirm('Publier ce GN ? Il apparaîtra sur l\'accueil du site de test et acceptera les inscriptions.')) return;
      action(b, async () => { await api.publierGnAsso(b.dataset.publierBeta, b.dataset.statut); location.reload(); });
    };
  });
}

async function ecranChoixGn(gns) {
  const beta = !!reglagesForge.beta;
  const miensBeta = new Set(beta ? await api.mesGnBeta().catch(() => []) : []);
  const boutonBeta = (g) => (miensBeta.has(g.id) ? `<button type="button" class="bouton bouton-secondaire" data-publier-beta="${esc(g.id)}" data-statut="${g.statut === 'publie' ? 'brouillon' : 'publie'}">${g.statut === 'publie' ? 'Repasser en brouillon' : 'Publier'}</button>` : '');
  const termine = (g) => g.statut === 'archive';
  const passes = gns.filter((g) => g.mon_role && termine(g));
  const miens = gns.filter((g) => g.mon_role && !termine(g));
  const persos = passes.length ? await api.mesPersos().catch(() => []) : [];
  const ouverts = gns.filter((g) => !g.mon_role && g.statut === 'publie');
  const inscrits = Object.fromEntries(await Promise.all(ouverts.map(async (g) => [g.id, await api.nbJoueurs(g.id)])));
  const complet = (g) => g.places_max && inscrits[g.id] >= g.places_max && !recrutePnj(g);
  const places = (g) => `${g.places_max ? `<p class="aide">Joueurs : ${esc(textePlaces(g.places_max, inscrits[g.id], modulesActifs(g).attente))}</p>` : ''}
    ${recrutePnj(g) ? '<p class="aide">Recrute aussi des PNJ</p>' : ''}
    ${g.inscription_mode === 'invitation' ? '<p class="aide">🔑 Sur invitation (code de l\'orga)</p>' : ''}${tarifsHtml(g)}`;
  const carte = (g, bouton) => `
    <article class="carte carte-gn">
      <div>
        <h2>${esc(g.nom)} ${g.statut !== 'publie' ? `<span class="badge">${esc(STATUTS_GN[g.statut] || g.statut)}</span>` : ''}</h2>
        ${g.sous_titre ? `<p class="aide">${esc(g.sous_titre)}</p>` : ''}
        <p>${esc(datesEvenement(g) || 'Dates à venir')}${g.lieu ? ` · ${esc(g.lieu)}` : ''}</p>
        ${g.mon_role ? `<p>Votre rôle : <strong>${esc(ROLES[g.mon_role])}</strong></p>` : places(g)}
      </div>
      ${bouton}
    </article>`;
  vue.innerHTML = `
    <h1>Choisissez votre jeu</h1>
    ${miens.length ? `<div class="grille-gn">${miens.map((g) => carte(g, `<button type="button" class="bouton" data-entrer="${esc(g.id)}">Entrer</button>${boutonBeta(g)}`)).join('')}</div>`
      : '<p class="encart">Vous ne participez encore à aucun GN. Inscrivez-vous à l\'un des jeux ci-dessous.</p>'}
    ${beta ? creationBetaHtml() : ''}
    ${ouverts.length ? `
      <h2>Autres GN ouverts aux inscriptions</h2>
      <div class="grille-gn">${ouverts.map((g) => carte(g, `<button type="button" class="bouton bouton-secondaire" data-rejoindre="${esc(g.id)}"${complet(g) && !modulesActifs(g).attente ? ' disabled' : ''}>${complet(g) ? (modulesActifs(g).attente ? 'Rejoindre la liste d\'attente' : 'Complet') : 'S\'inscrire'}</button>`)).join('')}</div>` : ''}
    ${passes.length ? `
      <h2>Mes GN passés</h2>
      <div class="grille-gn">${passes.map((g) => {
        const p = persos.find((x) => x.gn_id === g.id);
        return `<article class="carte carte-gn carte-passe">
          <div>
            <h2>${esc(g.nom)}</h2>
            <p class="aide">${esc(datesEvenement(g) || '')}${g.lieu ? ` · ${esc(g.lieu)}` : ''}</p>
            ${p ? `<p>Votre personnage : <strong>${esc(p.nom || 'sans nom')}</strong>
              ${p.vivant === false ? '<span class="badge badge-mort">Mort</span>' : '<span class="badge badge-ok">Vivant</span>'}</p>`
              : `<p>Votre rôle : <strong>${esc(ROLES[g.mon_role])}</strong></p>`}
          </div>
          <button type="button" class="bouton bouton-secondaire" data-entrer="${esc(g.id)}">Revoir ${p ? (modulesActifs(g).bg ? 'ma fiche et mon BG' : 'ma fiche') : 'ce GN'}</button>
        </article>`;
      }).join('')}</div>` : ''}`;
  vue.querySelectorAll('[data-entrer]').forEach((b) => {
    b.onclick = () => { api.choisirGn(b.dataset.entrer); location.hash = 'accueil'; location.reload(); };
  });
  if (beta) brancherCreationBeta();
  vue.querySelectorAll('[data-rejoindre]').forEach((b) => {
    b.onclick = () => {
      const g = ouverts.find((x) => x.id === b.dataset.rejoindre);
      action(b, async () => {
        const choix = await demanderInscription(api, g, { profil: moi() });
        if (!choix) return;
        if (choix.infos) { await api.saveProfile(moi().id, choix.infos); Object.assign(moi(), choix.infos); }
        const r = await api.rejoindreGn(g.id, choix);
        if (r?.erreurSolidaire) alert(`Vous êtes bien inscrit, mais votre demande de PAF solidaire n'est pas partie : ${r.erreurSolidaire}`);
        api.choisirGn(g.id);
        location.hash = 'inscription';
        location.reload();
      });
    };
  });
}

// Inscription demandée depuis la page publique d'un GN avant de se connecter
// (forme ancienne : l'identifiant seul ; nouvelle : { id, role, code })
const brutInscrire = localStorage.getItem('forge-inscrire');
if (brutInscrire) {
  localStorage.removeItem('forge-inscrire');
  let demande;
  try { demande = JSON.parse(brutInscrire); } catch { demande = null; }
  if (!demande?.id) demande = { id: brutInscrire };
  const aInscrire = demande.id;
  let renonce = false;
  try {
    const deja = (await api.listGns()).find((g) => g.id === aInscrire);
    if (deja && !deja.inscrit && deja.statut === 'publie') renonce = !(await completerProfil(api, deja, moi()));
    if (renonce) {
      toast(`Vous n'êtes pas inscrit à ${deja.nom}. Vous pourrez vous inscrire plus tard depuis « Mes jeux ».`);
      location.hash = 'jeux';
    } else if (deja && !deja.inscrit && deja.statut === 'publie') {
      const r = await api.rejoindreGn(aInscrire, { role: demande.role || 'joueur', code: demande.code || null, charte: demande.charte || null, droit_image: demande.droit_image || null,
        invitation: demande.invitation || null, groupe: demande.groupe || null, solidaire: !!demande.solidaire });
      toast(r?.liste_attente ? `Inscription à ${deja.nom} enregistrée en liste d'attente.` : `Vous êtes inscrit à ${deja.nom} !${demande.invitation ? '' : ' Un ORGA+ validera votre inscription.'}`);
      if (r?.erreurGroupe) toast(`Groupe d'amis : ${r.erreurGroupe}`, 'erreur');
      if (r?.erreurSolidaire) toast(`PAF solidaire : ${r.erreurSolidaire}`, 'erreur');
      location.hash = 'inscription';
    } else if (deja?.inscrit && demande.groupe) {
      // déjà inscrit : il ne reste qu'à rejoindre le groupe d'amis du lien
      await api.rejoindreTablee(demande.groupe);
      toast('Vous avez rejoint le groupe d\'amis.');
      location.hash = 'inscription';
    }
    if (deja && !renonce) api.choisirGn(aInscrire);
  } catch (e) {
    toast(e.message, 'erreur');
  }
}

let gns;
[gns, mesVitrines, reglagesForge] = await Promise.all([api.listGns(), api.mesVitrines().catch(() => []), api.getReglages().catch(() => ({}))]);
const miens = gns.filter((g) => g.mon_role);
// lien vers un GN précis (espace.html?gn=<adresse>#…), par exemple depuis un e-mail
const gnDuLien = new URLSearchParams(location.search).get('gn');
if (gnDuLien) {
  const g = miens.find((x) => x.slug === gnDuLien);
  if (g) api.choisirGn(g.id);
  history.replaceState(null, '', location.pathname + location.hash);
}
// Sans page précise demandée (espace.html seul, ou #jeux, #profil…), on arrive sur son accueil personnel
// ForgeRôle, hors de tout GN : jamais directement dans le dernier GN ouvert.
const pageDemandee = location.hash.slice(1).split('/')[0];
const versUnGn = !!gnDuLien || (!!pageDemandee && !Object.hasOwn(VUES_FORGE, pageDemandee));
let gnCourant = versUnGn ? miens.find((g) => g.id === api.gnId()) : null;
if (!versUnGn) api.choisirGn(null);
if (versUnGn && !gnCourant && miens.length === 1 && !gns.some((g) => !g.mon_role && g.id === api.gnId())) {
  gnCourant = miens[0];
  api.choisirGn(gnCourant.id);
}
await rafraichirSession();
// En-tête : dans un GN, bouton pour revenir à ForgeRôle (tous mes jeux, mon profil)
function dessinerEntete() {
  const marque = document.getElementById('marque');
  document.getElementById('changer-gn')?.remove();
  document.getElementById('choix-gn')?.remove();
  appliquerApparence(gnCourant);
  if (!gnCourant) {
    marque.innerHTML = '<img class="marque-logo" src="img/logo.svg" alt=""><span>Forge<span class="or">Rôle</span></span>';
    marque.href = 'index.html';
    document.title = 'Mon espace · ForgeRôle';
    return;
  }
  marque.innerHTML = marqueHtml(gnCourant);
  marque.href = `gn.html?g=${encodeURIComponent(gnCourant.slug)}`;
  document.title = `Mon espace · ${gnCourant.nom}`;
  const compte = document.getElementById('compte-menu');
  // passer directement d'un de mes GN à un autre
  const autres = gns.filter((g) => g.mon_role && g.id !== gnCourant.id);
  if (autres.length) {
    const sel = document.createElement('select');
    sel.id = 'choix-gn';
    sel.className = 'choix-gn';
    sel.setAttribute('aria-label', 'Changer de GN');
    sel.innerHTML = `<option value="">Changer de GN…</option>${autres.map((g) => `<option value="${esc(g.id)}">${esc(g.nom)}</option>`).join('')}`;
    sel.onchange = () => { if (!sel.value) return; api.choisirGn(sel.value); location.hash = 'accueil'; location.reload(); };
    compte.prepend(sel);
  }
  const b = document.createElement('a');
  b.className = 'bouton bouton-petit bouton-secondaire';
  b.id = 'changer-gn';
  b.href = '#jeux';
  b.textContent = '← ForgeRôle';
  b.title = 'Tous mes jeux et mon profil';
  compte.prepend(b);
}
function quitterEspaceGn() {
  gnCourant = null;
  api.choisirGn(null);
  dessinerEntete();
}
dessinerEntete();
// Sur téléphone, les boutons du compte se rangent sous la photo de profil ; sur ordinateur ils restent dans l'en-tête
const boutonQui = document.getElementById('qui');
const ouvrirCompte = (oui) => {
  document.getElementById('compte-menu').classList.toggle('ouvert', oui);
  boutonQui.setAttribute('aria-expanded', String(oui));
};
const petitEcran = window.matchMedia('(max-width: 760px)');
const adapterCompte = () => { boutonQui.disabled = !petitEcran.matches; ouvrirCompte(false); };
petitEcran.addEventListener('change', adapterCompte);
adapterCompte();
boutonQui.onclick = () => ouvrirCompte(boutonQui.getAttribute('aria-expanded') !== 'true');
document.addEventListener('click', (e) => { if (!e.target.closest('.utilisateur')) ouvrirCompte(false); });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || boutonQui.getAttribute('aria-expanded') !== 'true') return;
  ouvrirCompte(false);
  boutonQui.focus();
});
window.addEventListener('hashchange', () => ouvrirCompte(false));
// branché seulement maintenant : un changement d'adresse pendant le chargement ne doit pas lancer le routeur trop tôt
// une navigation dépassée par une autre peut échouer en route (GN quitté entre-temps) : on l'ignore
const routerSur = () => { const tour = tourRouteur + 1; router().catch((e) => { if (tour === tourRouteur) console.error(e); }); };
window.addEventListener('hashchange', routerSur);
['pointerover', 'touchstart', 'focusin'].forEach((ev) => document.querySelector('.espace-corps').addEventListener(ev, (e) => {
  const lien = e.target.closest('#menu a[href^="#"], #sous-menu a[href^="#"]');
  if (lien) prechargerPage(lien.hash.slice(1).split('/')[0]);
}, { passive: true }));
document.documentElement.dataset.espacePret = '1';
router();
