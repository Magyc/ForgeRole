// Espace connecté : joueurs et ORGA.
import { getApi } from './api.js?v=96';
import {
  esc, fmtDateCourte, datesEvenement, compteARebours, joursAvant, texteEnParagraphes, toast, action,
  lireFormulaire, bandeauDemo, champsProfilHtml, profilComplet, nomComplet, nomPublic, choixThemeHtml, fmtDateHeure,
  badgeStatut, STATUTS_PERSO, age, boutonsFichierHtml, brancherBoutonsFichier, ROLES, ROLES_GN, STATUTS_GN, niveauRole, badgeRole, carteMembreHtml, redimensionnerImage, avatarHtml,
  AMBIANCES, MODULES, modulesActifs, appliquerApparence, marqueHtml, estOrgaRole, demanderInscription, textePlaces, tarifsHtml,
  champsPersoHtml, donneesPerso, champsFiche, TYPES_CHAMP, champsFichePnj, champsHtml, lireChamps, recrutePnj, CHAMPS_DEFAUT, CHAMPS_PNJ_DEFAUT,
  demanderMotDePasse, SEXES, CATEGORIES_PARTENAIRE, encartActif, CHAMPS_RETOUR_DEFAUT, champsRetour, gnTermine,
  GENRES_VITRINE, TYPES_EVENEMENT, lienVitrine, choixDroitImageHtml, badgeDroitImage, libelleDroitImage, DROITS_IMAGE,
  jaugeDonsHtml, euros, etatAbonnement, tarifsPour, POUR_TARIF, enCsv, telechargerCsv,
} from './ui.js?v=96';
import { creerOutils } from './outils.js?v=96';
import { brancherIndicateurMdp, erreurMotDePasse } from './motdepasse.js?v=96';
import { creerZip } from './zip.js?v=96';
import { creerSecurite } from './securite.js?v=96';
import { creerGroupes, champCibleHtml, brancherCible, lireCible, cibleHtml, ciblePour, pastilleGroupeHtml } from './groupes.js?v=96';
import { creerInscriptions } from './inscriptions.js?v=96';
import { creerEnvois, documentsManquants, concerne as concerneDoc } from './envois.js?v=96';
import { demanderJetonAntiRobot } from './antirobot.js?v=96';

const api = await getApi();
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
// Responsabilités qu'un ORGA+ peut confier à un ORGA (les ORGA+ les ont toutes)
const DROITS_ORGA = [
  ['tous_joueurs', 'Voir tous les joueurs et PNJ', 'pas seulement ceux dont il est référent'],
  ['inscriptions', 'Gérer les inscriptions', 'coordonnées, infos perso, validation, liste d\'attente'],
  ['annonces', 'Publier les annonces', ''],
  ['regles', 'Gérer archétypes et compétences', ''],
  ['questions', 'Répondre aux questions des joueurs', ''],
  ['suppression', 'Supprimer des documents', 'BG, documents publics, fichiers de l\'espace ORGA'],
  ['paiements', 'Suivre les paiements', 'module Suivi des paiements : montants, import de la billetterie'],
  ['groupes', 'Gérer les groupes et factions', 'les créer et y placer les joueurs et PNJ'],
  ['dotations', 'Gérer les dotations de matériel', 'module Dotations : ce que reçoit chacun (tout ORGA peut cocher le matériel remis)'],
];
const aDroit = (d) => estMjPlus() || (estMj() && !!moi().droits?.[d]);
const moi = () => session.profile;
// Outils des orgas (lot J) : PDF, liens, paiements, logistique, recherche, trombinoscope, retours, souvenir
const outils = creerOutils({
  api, vue, moi, estMj, estMjPlus, aDroit, mod: (m) => mod(m), gn: () => gnCourant,
  majGn: (d) => { gnCourant = { ...gnCourant, ...d }; },
  regles: () => chargerReglesCompetences(), rafraichirSession: () => rafraichirSession(), estSuperAdmin: () => estSuperAdmin(),
});

// Sécurité des joueurs (lot N) : charte du GN, référents bien-être, signalements confidentiels
const securite = creerSecurite({ api, vue, moi, estMj, estMjPlus, gn: () => gnCourant });
let nbSignalementsNouveaux = 0; // à côté de « Signalements » dans le menu des référents
let referentBienetre = false; // je suis référent bien-être du GN ouvert (je peux aussi rédiger la charte)
let traiteBienetre = false; // je lis les signalements du GN ouvert (référent bien-être, ou ORGA+ sans référent)
// Inscriptions (lot O) : groupes d'amis, FAQ du GN, import d'une liste de joueurs
const inscriptions = creerInscriptions({ api, vue, moi, estMj, estMjPlus, aDroit, mod: (m) => mod(m), gn: () => gnCourant });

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
// Menu joueur et PNJ : Accueil et Mon inscription en haut, le reste en blocs repliables comme le menu orga
// (un PNJ a « Ma fiche PNJ » à la place de la fiche perso et du BG).
const MENU_JOUEUR_HAUT = [['accueil', 'Accueil'], ['inscription', 'Mon inscription']];
const MENU_JOUEUR = [
  ['Mon personnage', [
    ['personnage', 'Ma fiche de perso'],
    ['ma-fiche-pnj', 'Ma fiche PNJ'],
    ['bg', 'Mon BG'],
    ['materiel', 'Mon matériel'],
    ['groupes', 'Mes groupes'],
  ]],
  ['Préparer le GN', [
    ['logistique', 'Venir au GN'],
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
    ['retour', 'Mon retour sur le jeu', 0, 'Mon retour sur le jeu'],
  ]],
];
const VUES_PNJ_SEULEMENT = ['ma-fiche-pnj'];
const VUES_JOUEUR_SEULEMENT = ['personnage', 'bg'];
// [vue, libellé, niveau minimum : 1 = ORGA, 2 = ORGA+, 3 = admin]
// Lot S : le tableau de bord reste en haut, le reste est rangé par tâche dans des blocs repliables
// (seul le bloc de la page ouverte est déplié d'office ; les blocs ouverts à la main sont retenus).
const MENU_MJ_HAUT = [['accueil', 'Tableau de bord', 1]];
const MENU_MJ = [
  ['Participants', [
    ['joueurs', 'Joueurs', 1],
    ['pnjs', 'PNJ', 1],
    ['attente', 'Liste d\'attente', 2],
    ['groupes', 'Groupes et factions', 1],
    ['groupes-amis', 'Groupes d\'amis', 1],
    ['import', 'Importer des joueurs', 2],
    ['documents-recus', 'Documents reçus', 2],
  ]],
  ['Communication', [
    ['annonces', 'Annonces', 1],
    ['questions-orga', 'Questions des joueurs', 2],
    ['faq', 'FAQ', 2],
    ['taches', 'Tâches des joueurs', 2],
    ['documents', 'Documents publics', 1],
  ]],
  ['Contenu du jeu', [
    ['competences', 'Compétences', 1],
    ['dotations', 'Dotations de matériel', 1],
    ['fiches', 'Modèles de fiches', 2],
    ['liens', 'Liens entre persos', 1],
    ['fichiers-mj', 'Documents internes', 1],
  ]],
  ['Pratique', [
    ['logistique', 'Logistique', 1],
    ['partenaires-gn', 'Partenaires présents', 2],
    ['paiements', 'Paiements', 2],
    ['trombi', 'Trombinoscope', 1],
  ]],
  ['Sécurité et bien-être', [
    ['bienetre', 'Signalements', 0, 'Signalements bien-être'],
    ['charte', 'Charte et référents', 2],
    ['securite', 'Vue des joueurs', 1, 'Sécurité et bien-être'],
  ]],
  ['Réglages du GN', [
    ['evenement', 'Infos du GN', 2],
    ['equipe', 'Équipe orga', 2],
    ['journal', 'Journal', 2],
  ]],
  ['Fin du GN', [
    ['cloture', 'Clôture', 2, 'Clôturer le GN'],
    ['retours', 'Retours des joueurs', 2],
    ['souvenir', 'Page souvenir', 2],
  ]],
];

const VUES = {
  accueil: () => (estMj() ? vueTableauDeBord() : vueAccueilJoueur()),
  inscription: vueInscription,
  personnage: vuePersonnage,
  bg: vueBg,
  envois: envoisUi.vueEnvois,
  'documents-recus': envoisUi.vueDocumentsOrga,
  joueurs: vueJoueurs,
  joueur: vueFicheJoueur,
  annonces: vueAnnonces,
  'fichiers-mj': vueFichiersMj,
  documents: vueDocuments,
  evenement: vueEvenement,

  competences: vueCompetences,
  taches: vueTaches,
  equipe: vueEquipe,
  attente: vueListeAttente,
  fiches: (type) => vueConfigFiche(type === 'pnj' && mod('pnj') ? 'pnj' : type === 'retour' && mod('retours') ? 'retour' : 'perso'),
  liens: outils.vueLiens,
  paiements: outils.vuePaiements,
  logistique: outils.vueLogistique,
  trombi: outils.vueTrombi,
  retour: outils.vueMonRetour,
  retours: outils.vueRetours,
  souvenir: outils.vueSouvenir,
  recherche: outils.vueRecherche,
  pnjs: vuePnjs,
  'ma-fiche-pnj': vueMaFichePnj,
  journal: vueJournal,
  cloture: vueCloture,
  // lot O : la FAQ du GN en haut de la liste de ses questions
  questions: async (id) => { await vueMesDemandes(id, { gn: gnCourant.id }); if (!id) await inscriptions.encartFaq(); },
  'groupes-amis': inscriptions.vueGroupesAmis,
  import: inscriptions.vueImport,
  faq: inscriptions.vueFaq,
  'questions-orga': (id) => vueDemandes(id, { gn: gnCourant.id }),
  securite: securite.vueSecurite,
  bienetre: securite.vueBienetre,
  charte: securite.vueCharteOrga,
  groupes: groupesUi.vueGroupes,
  dotations: outils.vueDotations,
  materiel: vueMonMateriel,
  'partenaires-gn': vuePartenairesGn,
};
// Vues qui dépendent d'un module du GN (désactivable dans « Infos du GN », onglet Apparence et modules)
const MODULE_VUE = {
  attente: 'attente', competences: 'competences', taches: 'taches', documents: 'documents', bg: 'bg', pnjs: 'pnj', 'ma-fiche-pnj': 'pnj',
  liens: 'liens', paiements: 'paiements', logistique: 'logistique', trombi: 'trombi', retour: 'retours', retours: 'retours', souvenir: 'souvenir',
  securite: 'securite', bienetre: 'securite', charte: 'securite', groupes: 'groupes',
  'groupes-amis': 'tablees', faq: 'faq', dotations: 'dotations', materiel: 'dotations', envois: 'envois', 'documents-recus': 'envois',
  'partenaires-gn': 'partenaires',
};
const mod = (m) => modulesActifs(gnCourant)[m];
// Vues ORGA+ qu'un ORGA peut ouvrir si on lui a confié la responsabilité correspondante
const DROIT_VUE = { 'documents-recus': 'inscriptions', attente: 'inscriptions', 'questions-orga': 'questions', paiements: 'paiements', import: 'inscriptions', faq: 'questions' };
const accesVue = (cle, n = NIVEAU_VUE[cle] || 0) => (cle === 'charte' && referentBienetre) || niveau() >= n || (estMj() && DROIT_VUE[cle] && aDroit(DROIT_VUE[cle]));
const NIVEAU_VUE = { 'partenaires-gn': 2, 'documents-recus': 2, dotations: 1, 'groupes-amis': 1, import: 2, faq: 2, paiements: 2, liens: 1, retours: 2, souvenir: 2, recherche: 1, fiches: 2, charte: 2, 'questions-orga': 2, cloture: 2, journal: 2, pnjs: 1, attente: 2, taches: 2, equipe: 2, competences: 1, joueurs: 1, joueur: 1, annonces: 1, 'fichiers-mj': 1, documents: 1, evenement: 2 };
// Pages de la plateforme, hors de tout GN : [vue, libellé, réservé au super admin], par blocs titrés
const MENU_FORGE = [
  ['Mon compte', [
    ['jeux', 'Mes jeux', false],
    ['profil', 'Mon profil', false],
    ['mes-demandes', 'Mes demandes', false],
    ['ma-vitrine', 'Ma vitrine', false],
  ]],
  ['Administration', [
    ['tableau', 'Tableau de bord', true],
    ['gns', 'GN', true],
    ['comptes', 'Comptes', true],
    ['demandes', 'Demandes reçues', true],
    ['site', 'Réglages du site', true],
  ]],
  ['Vitrine', [
    ['partenaires', 'Partenaires et assos', true],
    ['vitrines', 'Vitrines à valider', true],
    ['abonnements', 'Abonnements', true],
    ['lettres', 'Lettre d\'infos', true],
  ]],
];
const PAGES_FORGE = MENU_FORGE.flatMap(([, liens]) => liens);
const VUES_FORGE = { jeux: () => ecranChoixGn(gns), profil: vueProfil, 'mes-demandes': (id) => vueMesDemandes(id), tableau: vueTableau, gns: vueGns, site: vueSite, demandes: (id) => vueDemandes(id), comptes: vueAdmin, partenaires: (id) => vuePartenaires(id), lettres: vueLettres,
  'ma-vitrine': (id) => vueMaVitrine(id), vitrines: (id) => vueVitrinesAValider(id), abonnements: (id) => vueAbonnements(id) };
let nbDemandesNouvelles = 0; // affiché à côté de « Demandes » dans le menu du super admin
let nbVitrinesAValider = 0; // à côté de « Vitrines à valider » (super admin)
let mesVitrines = []; // vitrines de partenaire ou d'association que je gère (menu « Ma vitrine »)
let reglagesForge = {}; // réglages du site (interrupteurs « Dons et soutien » et « Abonnements »)
let nbQuestionsNouvelles = 0; // à côté de « Questions des joueurs » dans le menu d'un GN

const estSuperAdmin = () => !!session.profile.super_admin;

// Lot X : repères « Nouveau » (gardés dans ce navigateur) : dernière visite de chaque page, par personne et par GN.
// Jamais visitée : on part de la date d'inscription au GN (ce qui est arrivé depuis est nouveau).
let nbBgNouveaux = 0; // à côté de « Mon BG »
let nbDocumentsAFaire = 0; // à côté de « Envoyer un document » (manquants ou refusés)
let nbDocumentsAVerifier = 0; // à côté de « Documents reçus » (orgas)
const cleVu = () => `forge.vu.${moi()?.id}.${gnCourant?.id}`;
function dejaVu(page) {
  try { const v = JSON.parse(localStorage.getItem(cleVu()) || '{}'); if (v[page]) return v[page]; } catch { /* navigation privée */ }
  return moi()?.inscrit_le || new Date(0).toISOString();
}
function marquerVu(page) {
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
function dessinerMenu(courante) {
  const compteurDe = (id) => ({ demandes: nbDemandesNouvelles, 'questions-orga': nbQuestionsNouvelles, bienetre: nbSignalementsNouveaux, vitrines: nbVitrinesAValider,
    bg: nbBgNouveaux, envois: nbDocumentsAFaire, 'documents-recus': nbDocumentsAVerifier }[id] || 0);
  const pastille = (nb) => (nb ? ` <span class="compteur" title="Nouveaux éléments à traiter">${nb}</span>` : '');
  const estActif = (id) => id === courante || (courante === 'joueur' && id === (ficheDePnj ? 'pnjs' : 'joueurs'));
  const lien = ([id, libelle]) => `<a href="#${id}"${estActif(id) ? ' class="actif" aria-current="page"' : ''}>${esc(libelle)}${pastille(compteurDe(id))}</a>`;
  // Blocs repliables : un bloc sans lien disparaît, un bloc d'un seul lien devient un lien simple
  const blocs = (groupes, garder) => {
    const visibles = groupes.map(([titre, liens]) => [titre, liens.filter(garder)]).filter(([, liens]) => liens.length);
    if (visibles.length < 2) return visibles.flatMap(([, liens]) => liens).map(lien).join('');
    const ouverts = blocsOuverts();
    return visibles.map(([titre, liens]) => {
      // seul dans son bloc : libellé autonome (4e élément) s'il y en a un
      if (liens.length === 1) return lien([liens[0][0], liens[0][3] || liens[0][1]]);
      const actif = liens.some(([id]) => estActif(id));
      const nb = liens.reduce((t, [id]) => t + compteurDe(id), 0);
      return `<details class="menu-bloc${actif ? ' menu-bloc-actif' : ''}" data-bloc="${esc(titre)}"${actif || ouverts.includes(titre) ? ' open' : ''}>
        <summary>${esc(titre)}${pastille(nb)}</summary><div class="menu-sous">${liens.map(lien).join('')}</div></details>`;
    }).join('');
  };
  let html = '';
  // Deux espaces séparés : la plateforme (hors GN) ou le GN ouvert, jamais les deux
  if (gnCourant) {
    const avecModule = ([id]) => (!MODULE_VUE[id] || mod(MODULE_VUE[id])) && (id !== 'retour' || gnTermine(gnCourant)) && (id !== 'bienetre' || traiteBienetre) && (id !== 'charte' || accesVue('charte'))
      && (id !== 'groupes' || estMj() || nbGroupesVisibles > 0);
    if (estMj()) {
      const garder = (l) => accesVue(l[0], l[2]) && avecModule(l);
      html = `<form class="recherche-menu" id="form-recherche-orga" role="search"><input type="search" id="recherche-orga" placeholder="Rechercher dans le GN…" aria-label="Rechercher dans le GN"></form>`
        + MENU_MJ_HAUT.filter(garder).map(lien).join('') + blocs(MENU_MJ, garder);
    }
    // un PNJ n'a pas de fiche de personnage à remplir
    else {
      const pnj = moi().role === 'pnj';
      const garder = (l) => avecModule(l) && !(pnj ? VUES_JOUEUR_SEULEMENT : VUES_PNJ_SEULEMENT).includes(l[0])
        && (l[0] !== 'materiel' || !moi().liste_attente);
      html = MENU_JOUEUR_HAUT.filter(garder).map(lien).join('') + blocs(MENU_JOUEUR, garder);
    }
  } else {
    // le super admin traite les demandes reçues : il ne s'en écrit pas à lui-même
    html = blocs(MENU_FORGE, ([id, , sa]) => (id !== 'ma-vitrine' || mesVitrines.length) && (id !== 'abonnements' || reglagesForge.abonnements_actifs)
      && (estSuperAdmin() ? id !== 'mes-demandes' : !sa));
  }
  const menu = document.getElementById('menu');
  // Sur téléphone, le menu se replie derrière un bouton qui affiche la page ouverte
  const ici = menu && html ? (html.match(/class="actif"[^>]*>([^<]*)/) || [])[1]?.trim() : '';
  // Lot Q : en bas du menu, l'aide de la page ouverte (dans le guide de mon rôle) et le bouton de suggestion
  const pied = html && `<div class="menu-pied">
    <a href="aide.html?page=${encodeURIComponent(courante)}&amp;role=${roleAide(courante)}" target="_blank" rel="noopener">❓ Aide sur cette page</a>
    <button type="button" class="lien" id="btn-suggestion">💡 Suggérer une amélioration</button></div>`;
  menu.innerHTML = html && `<button type="button" class="menu-bascule" aria-expanded="false" aria-controls="menu-contenu"><span aria-hidden="true">☰</span> ${ici || 'Menu'}</button><div class="menu-contenu" id="menu-contenu">${html}${pied}</div>`;
  const sugg = document.getElementById('btn-suggestion');
  if (sugg) sugg.onclick = () => ouvrirSuggestion(courante, ici);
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
  // pages de la plateforme : on quitte le GN ouvert
  if (VUES_FORGE[nom] && gnCourant) {
    quitterEspaceGn();
    await rafraichirSession();
  }
  if (VUES_FORGE[nom] || !gnCourant) {
    let cle = VUES_FORGE[nom] ? nom : 'jeux';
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
    await dessinerVue(tour, async () => VUES_FORGE[cle](param ? decodeURIComponent(param) : undefined));
    return;
  }
  let cle = VUES[nom] ? nom : 'accueil';
  if (cle !== 'joueur') ficheDePnj = false;
  if (estMj() && cle === 'questions') cle = 'questions-orga';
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
    if (change && tour === tourRouteur && !document.getElementById('menu').contains(document.activeElement)) dessinerMenu(cle);
  }).catch(() => {});
  await dessinerVue(tour, async () => {
    await VUES[cle](param ? decodeURIComponent(param) : undefined);
    if (tour !== tourRouteur) return;
    // charte mise à jour depuis la dernière acceptation : alerte sur l'accueil des joueurs et PNJ
    if (cle === 'accueil' && !estMj() && mod('securite')) await securite.bandeauCharte().catch(() => {});
    // le retour sur le jeu s'écrit justement une fois le GN terminé ; un signalement reste possible après le jeu
    if (gnCourant?.statut === 'archive') marquerLectureSeule(['retour', 'securite', 'bienetre'].includes(cle));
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
  if (estMjPlus()) return;
  vue.querySelectorAll('form :is(input, select, textarea, button), .lien-danger, [data-valider], [data-oui], .boutons-validation button, label[for$="fichier"]').forEach((x) => {
    if (x.tagName === 'LABEL') { x.hidden = true; return; }
    x.disabled = true;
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
  // lot W : admin ForgeRôle sans double authentification → droits en pause, on le lui dit partout
  document.getElementById('bandeau-mfa')?.remove();
  if (moi().super_admin_verrouille) {
    const b = document.createElement('div');
    b.id = 'bandeau-mfa';
    b.className = 'bandeau-mfa';
    b.innerHTML = 'Vos droits d\'admin ForgeRôle sont en pause : ils demandent la double authentification. <a href="#profil">L\'activer dans Mon profil</a>.';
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
//  Vues joueur
// ---------------------------------------------------------------------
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
    tachesDuGn(), api.listTachesFaites(), api.getDiscord().catch(() => null), groupesDuGn(),
  ]);
  const maLogistique = mod('logistique') ? await api.getMaLogistique().catch(() => null) : null;
  const avancementHtml = await monAvancementHtml(perso, maLogistique);
  const ctx = {
    profil: moi(), perso, nbBg: bgs.length, logistique: !!maLogistique?.rempli_le,
    faites: new Set(faites.filter((f) => f.joueur_id === moi().id).map((f) => f.tache_id)),
  };
  const liste = taches.map((t) => ({ ...t, fait: tacheFaite(t, ctx) }));
  const reste = liste.filter((t) => !t.fait).length;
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
    ${avancementHtml}
    <p>Vos ORGA référents : ${nomsReferents(refs)}</p>
    ${carteDiscordHtml(discord)}
    <section class="carte"${mod('taches') ? '' : ' hidden'}>
      <h2>À faire ${reste ? `<span class="compteur">${reste}</span>` : '<span class="badge badge-valide">Tout est fait ✔</span>'}</h2>
      <ul class="taches">${liste.map((t) => {
    const lien = VERIFICATIONS[t.verification]?.[1];
    const coche = t.verification === 'manuelle'
      ? `<input type="checkbox" data-tache="${esc(t.id)}"${t.fait ? ' checked' : ''} aria-label="Marquer « ${esc(t.titre)} » comme fait">`
      : `<span class="coche" aria-hidden="true">${t.fait ? '✔' : '○'}</span>`;
    return `<li class="${t.fait ? 'fait' : ''}">
        ${coche}
        <div><strong>${lien && !t.fait ? `<a href="${lien}">${esc(t.titre)}</a>` : esc(t.titre)}</strong> ${echeanceHtml(t.echeance, t.fait)}
          ${cibleHtml(t, groupes)}
          ${t.description ? `<p>${esc(t.description)}</p>` : ''}</div>
      </li>`;
  }).join('') || '<li class="vide">Rien à faire pour l\'instant.</li>'}</ul>
    </section>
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

// Encart « Mon avancement » (lot X) : où en est mon inscription, étape par étape
async function monAvancementHtml(perso, maLogistique) {
  const p = moi();
  if (gnCourant?.statut === 'archive') return '';
  const joueur = p.role === 'joueur';
  const [charte, acceptations, paiement, demandes, recus] = await Promise.all([
    mod('securite') ? api.getCharte().catch(() => null) : null,
    mod('securite') ? api.mesAcceptationsCharte().catch(() => []) : [],
    outils.etatMonPaiement().catch(() => null),
    mod('envois') && !p.liste_attente ? api.listDocumentsDemandes().catch(() => []) : [],
    mod('envois') && !p.liste_attente ? api.listDocumentsRecus().catch(() => []) : [],
  ]);
  // [libellé, fait ?, lien, précision quand ce n'est pas fait]
  const etapes = [
    ['Profil complet', profilComplet(p), '#profil', 'contacts et contact d\'urgence'],
    ['Inscription validée par l\'orga', !!p.inscription_valide_le, '#inscription', p.liste_attente ? 'vous êtes en liste d\'attente' : 'en attente de l\'orga'],
  ];
  if (!p.liste_attente) {
    if (charte) etapes.push(['Charte du GN acceptée', acceptations.some((a) => a.version === charte.version), '#securite', acceptations.length ? 'nouvelle version à relire' : 'à lire et accepter']);
    if (mod('droit_image')) etapes.push(['Droit à l\'image', !!p.droit_image, '#inscription', 'votre réponse est attendue']);
    if (joueur) etapes.push(['Fiche de personnage envoyée', !!perso && perso.statut !== 'brouillon', '#personnage', perso ? 'brouillon pas encore envoyé' : 'pas encore commencée']);
    if (joueur && perso && perso.statut !== 'brouillon') etapes.push(['Fiche validée par l\'orga', perso.statut === 'valide', '#personnage', 'en cours de relecture']);
    if (paiement && paiement.etat !== 'inconnu') etapes.push(['Paiement', paiement.etat === 'paye', '#inscription', paiement.libelle.toLowerCase()]);
    if (mod('logistique')) etapes.push(['« Venir au GN » rempli', !!maLogistique?.rempli_le, '#logistique', 'repas, couchage, arrivée…']);
    const attendus = demandes.filter((d) => d.obligatoire && concerneDoc(d, p, gnCourant));
    if (attendus.length) {
      const manque = documentsManquants(demandes, recus, p, gnCourant).length;
      etapes.push(['Documents envoyés', !manque, '#envois', `${manque} sur ${attendus.length} à envoyer`]);
    }
  }
  const faits = etapes.filter(([, ok]) => ok).length;
  const tout = faits === etapes.length;
  const pc = Math.round((faits / etapes.length) * 100);
  return `<section class="carte mon-avancement">
      <h2>Mon avancement ${tout ? '<span class="badge badge-valide">Tout est prêt ✔</span>' : `<small class="aide">${faits} / ${etapes.length}</small>`}</h2>
      <span class="jauge-barre" aria-hidden="true"><span style="width:${pc}%"></span></span>
      <ol class="etapes-avancement">${etapes.map(([libelle, ok, lien, detail]) => `<li class="${ok ? 'fait' : ''}">
        <span class="coche" aria-hidden="true">${ok ? '✔' : '○'}</span>
        ${ok ? esc(libelle) : `<a href="${lien}">${esc(libelle)}</a> <small class="aide">${esc(detail)}</small>`}
      </li>`).join('')}</ol>
    </section>`;
}

// Carte « Votre GN est-il prêt ? » (lot X, ORGA+) : ce qu'il reste à préparer avant d'ouvrir les inscriptions
async function carteGnPretHtml(ev, suivi) {
  if (!estMjPlus() || gnCourant?.statut === 'archive') return '';
  const [taches, competences, equipe, faq, logReglages] = await Promise.all([
    mod('taches') ? api.listTaches().catch(() => []) : [],
    mod('competences') ? api.listCompetences().catch(() => []) : [],
    mod('equipe') ? api.listEquipe().catch(() => []) : [],
    mod('faq') ? api.listFaq().catch(() => []) : [],
    mod('logistique') ? api.getLogistiqueReglages().catch(() => ({})) : {},
  ]);
  // [libellé, fait ?, lien]
  const points = [
    ['Dates du jeu', !!ev.date_debut, '#evenement'],
    ['Lieu', !!ev.lieu, '#evenement'],
    ['Présentation du jeu', !!(ev.presentation || '').trim(), '#evenement'],
    ['Nombre de places', ev.places_max != null, '#evenement'],
    ['Prix ou lien de billetterie', !!(ev.prix_joueur || ev.billetterie_url), '#evenement'],
    ['Bannière ou logo', !!(ev.banniere_url || ev.logo_url), '#evenement'],
    ['Modèle de fiche de perso adapté', Array.isArray(ev.champs_fiche), '#fiches'],
    mod('competences') && ['Compétences créées', competences.length > 0, '#competences'],
    mod('equipe') && ['Équipe orga présentée', equipe.length > 0, '#equipe'],
    mod('securite') && ['Charte publiée', !!suivi.charte, '#charte'],
    mod('faq') && ['FAQ remplie', faq.length > 0, '#faq'],
    mod('taches') && ['Tâches des joueurs', taches.length > 0, '#taches'],
    mod('logistique') && ['« Venir au GN » réglé (adresse, accueil)', !!(logReglages.adresse || logReglages.accueil), '#logistique/reglages'],
  ].filter(Boolean);
  const restent = points.filter(([, ok]) => !ok);
  const publie = gnCourant?.statut === 'publie';
  const cleMasque = `forge.gnpret.${gnCourant.id}`;
  if (!restent.length && publie) return '';
  const replie = !restent.length || localStorage.getItem(cleMasque) === '1';
  return `<details class="carte gn-pret"${replie ? '' : ' open'} data-gn-pret="${esc(cleMasque)}">
      <summary><h2>Votre GN est-il prêt ? <small class="aide">${points.length - restent.length} / ${points.length}</small></h2></summary>
      ${publie ? '' : '<p class="encart encart-attention">Le GN est encore en brouillon : il n\'apparaît pas sur ForgeRôle. Une fois prêt, demandez à l\'Admin ForgeRôle de le publier (ou publiez-le depuis « Ma vitrine » si votre association en a le droit).</p>'}
      <ul class="etapes-avancement">${points.map(([libelle, ok, lien]) => `<li class="${ok ? 'fait' : ''}">
        <span class="coche" aria-hidden="true">${ok ? '✔' : '○'}</span>
        ${ok ? esc(libelle) : `<a href="${lien}">${esc(libelle)}</a>`}
      </li>`).join('')}</ul>
      <p class="aide">Seuls les ORGA+ voient cette liste. Rien n'est obligatoire : c'est un pense-bête. Les modules désactivés n'y figurent pas.</p>
    </details>`;
}

// Pastilles du menu (lot X) : BG arrivés depuis la dernière visite, documents à envoyer ou à vérifier
// Renvoie vrai si un nombre a changé (le menu est alors à redessiner)
async function compterNouveautes(cle) {
  const g = gnCourant;
  const joueur = !estMj() && !moi().liste_attente;
  const documents = mod('envois') && (joueur || aDroit('inscriptions'));
  const [bgs, demandes, recus, signalements] = await Promise.all([
    joueur && moi().role === 'joueur' && mod('bg') && cle !== 'bg' ? api.listBg(moi().id).catch(() => []) : [],
    documents ? api.listDocumentsDemandes().catch(() => []) : [],
    documents ? api.listDocumentsRecus().catch(() => []) : [],
    traiteBienetre ? api.signalementsGn().catch(() => []) : [],
  ]);
  if (gnCourant !== g) return false;
  const avant = [nbBgNouveaux, nbDocumentsAFaire, nbDocumentsAVerifier, nbSignalementsNouveaux].join();
  nbBgNouveaux = bgs.filter((b) => estNouveau(dateBgVisible(b), 'bg')).length;
  nbDocumentsAFaire = joueur ? documentsManquants(demandes, recus, moi(), g).length : 0;
  nbDocumentsAVerifier = !joueur && estMj() ? recus.filter((r) => r.statut === 'recu').length : 0;
  nbSignalementsNouveaux = signalements.filter((x) => x.statut === 'nouveau').length;
  return avant !== [nbBgNouveaux, nbDocumentsAFaire, nbDocumentsAVerifier, nbSignalementsNouveaux].join();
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

async function vueProfil() {
  await rafraichirSession();
  const p = moi();
  const photo = (await api.photoUrls([p]))[p.id];
  vue.innerHTML = `
    <h1>Mon profil</h1>
    <p class="encart">Ce profil est <strong>commun à tous vos GN</strong> : vous le remplissez une seule fois. Votre personnage, votre BG et vos tâches sont propres à chaque jeu.</p>
    <p class="aide">Vos infos personnelles ne sont visibles que par vous et les ORGA+ des GN où vous êtes inscrit. Les champs marqués <span class="requis">*</span> sont obligatoires. Si vous les modifiez, vos inscriptions repassent en attente de validation.</p>
    <section class="carte bloc-photo">
      ${avatarHtml(photo, nomComplet(p), 'grand')}
      <div>
        <h2>Photo de profil <small class="aide">(facultative)</small></h2>
        <p class="aide">Elle aide les ORGA à vous reconnaître. Visible uniquement par vous et les organisateurs.</p>
        <label class="bouton bouton-secondaire bouton-petit" for="photo-fichier">${photo ? 'Changer la photo' : 'Ajouter une photo'}</label>
        <input id="photo-fichier" type="file" accept="image/*" hidden>
        ${photo ? '<button type="button" class="lien lien-danger" id="photo-suppr">Supprimer</button>' : ''}
      </div>
    </section>
    <form id="form-profil" class="formulaire grille carte">
      <div class="champ pleine"><label>Email du compte</label><input value="${esc(p.email)}" disabled></div>
      ${champsProfilHtml(p)}
      <div class="champ pleine" id="bloc-pseudo"><label for="f-pseudo">Pseudo</label>
        <input id="f-pseudo" name="pseudo" value="${esc(p.pseudo)}" minlength="2" maxlength="40" autocomplete="nickname">
        <label class="case"><input type="checkbox" id="afficher-pseudo"${p.afficher_pseudo ? ' checked' : ''}> Afficher mon pseudo à la place de mon prénom et de mon nom</label>
        <small id="apercu-pseudo" aria-live="polite"></small>
        <small>Facultatif. Les orgas de vos GN, leurs référents bien-être (si vous leur écrivez sans rester anonyme) et l’admin ForgeRôle voient toujours votre vrai nom.</small></div>
      <div class="champ pleine accord">
        <label class="case"><input type="checkbox" id="accord-sante"${p.consentement_sante_le ? ' checked' : ''}>
        J'accepte que mes infos de santé et mon régime alimentaire soient conservés et transmis aux ORGA+ des GN où je m'inscris, uniquement pour ma sécurité et les repas.</label>
        <small class="aide">Sans cet accord, ces deux champs restent vides. Si vous décochez, ils sont effacés. <a href="confidentialite.html" target="_blank">En savoir plus</a></small>
      </div>
      <div class="champ pleine accord" id="bloc-parental"${age(p.date_naissance) != null && age(p.date_naissance) < 15 ? '' : ' hidden'}>
        <label class="case"><input type="checkbox" id="accord-parental"${p.accord_parental_le ? ' checked' : ''}>
        J'ai moins de 15 ans : un parent ou tuteur légal a lu la <a href="confidentialite.html" target="_blank">politique de confidentialité</a> et accepte que je m'inscrive. <span class="requis">*</span></label>
      </div>
      <div class="actions pleine"><button class="bouton" type="submit">Enregistrer</button></div>
    </form>
    <section class="carte" id="apparence">
      <h2>Apparence</h2>
      <form id="form-affichage" class="formulaire">
        ${window.forgeTheme?.possible ? `<div class="champ"><label for="af-mode">Mode</label>
          <select id="af-mode" name="mode">${[['sombre', 'Sombre'], ['clair', 'Clair'], ['auto', 'Comme mon appareil']].map(([k, l]) => `<option value="${k}"${window.forgeTheme.mode() === k ? ' selected' : ''}>${l}</option>`).join('')}</select>
          <small>Vaut pour tout le site. Le bouton ☀ / ☾ en haut de chaque page fait la même chose.</small></div>` : ''}
        ${choixThemeHtml('theme', window.forgeTheme?.theme(), { legende: 'Thème des pages ForgeRôle', aide: 'Dans l\'espace et sur la page d\'un GN, c\'est le thème choisi par son équipe qui s\'affiche. Ces deux choix sont gardés sur cet appareil.' })}
      </form>
    </section>
    <section class="carte" id="compte-discord">
      <h2>Compte Discord</h2>
      <div id="zone-discord"><p class="aide">Chargement…</p></div>
    </section>
    <section class="carte" id="lettres-infos">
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
    <section class="carte">
      <h2>Changer de mot de passe</h2>
      <form id="form-mdp" class="formulaire">
        <div class="champ"><label for="mdp-nouveau">Nouveau mot de passe</label><input id="mdp-nouveau" name="password" type="password" minlength="10" autocomplete="new-password" required></div>
        <div class="champ"><label for="mdp-nouveau2">Confirmer le mot de passe</label><input id="mdp-nouveau2" name="password2" type="password" autocomplete="new-password" required></div>
        <div class="actions"><button class="bouton" type="submit">Changer le mot de passe</button></div>
      </form>
    </section>
    <section class="carte" id="double-auth">
      <h2>Double authentification</h2>
      <div id="zone-mfa"><p class="aide">Chargement…</p></div>
    </section>
    <section class="carte" id="conservation">
      <h2>Combien de temps vos données sont gardées</h2>
      <ul class="liste-conservation">
        <li><strong>Santé, régime alimentaire et contact d'urgence</strong> : ils ne servent qu'à votre sécurité pendant les jeux. Ils sont effacés automatiquement <strong>3 mois après la fin de votre dernier GN</strong>, si vous n'êtes inscrit(e) à aucun autre GN en cours ou à venir. Vous pourrez les remplir à nouveau à votre prochaine inscription.</li>
        <li><strong>Votre compte</strong> : s'il reste <strong>2 ans sans connexion</strong>, il est supprimé avec toutes ses données. Un mois avant, vous recevez un e-mail de rappel, puis un dernier rappel 7 jours avant. Il suffit de vous connecter une fois pour le garder. Un compte inscrit à un GN en cours ou à venir n'est jamais supprimé.</li>
        <li>Vous pouvez à tout moment modifier vos infos ci-dessus, récupérer toutes vos données ou supprimer votre compte vous-même. Détails dans la <a href="confidentialite.html" target="_blank">politique de confidentialité</a>.</li>
      </ul>
      <p><button type="button" class="bouton bouton-secondaire" id="export-donnees">Télécharger mes données</button></p>
    </section>
    <section class="carte zone-danger">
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
  // Pseudo : on montre tout de suite le nom que verront les autres participants
  const affPseudo = document.getElementById('afficher-pseudo');
  const majPseudo = () => {
    const pseudo = form.elements.pseudo.value.trim();
    affPseudo.disabled = !pseudo;
    const nom = nomPublic({ email: p.email, prenom: form.elements.prenom.value.trim(), nom: form.elements.nom.value.trim(), pseudo, afficher_pseudo: affPseudo.checked });
    document.getElementById('apercu-pseudo').innerHTML = `Les autres participants verront : <strong>${esc(nom)}</strong>`;
  };
  ['prenom', 'nom', 'pseudo'].forEach((k) => form.elements[k].addEventListener('input', majPseudo));
  affPseudo.addEventListener('change', majPseudo);
  majPseudo();
  if (form.elements.date_naissance) {
    form.elements.date_naissance.addEventListener('change', () => {
      const a = age(form.elements.date_naissance.value);
      blocParental.hidden = !(a != null && a < 15);
    });
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    const d = lireFormulaire(form);
    const maintenant = new Date().toISOString();
    d.afficher_pseudo = !!d.pseudo && affPseudo.checked;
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

const nomArchetype = (archetypes, aid) => archetypes.find((a) => a.id === aid)?.nom || '';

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

function totalPoints(perso, comps) {
  return (perso?.competences || []).map((cid) => comps.find((c) => c.id === cid)).filter(Boolean).reduce((t, c) => t + c.cout, 0);
}

const verrouillee = (perso) => !!(perso && (perso.statut === 'valide' || perso.valide_referent_le || perso.valide_mjplus_le));

// Affiche l'état de la double validation (référent + ORGA+)
function etatValidations(obj) {
  const etape = (fait, libelle) => `<span class="validation ${fait ? 'faite' : ''}">${fait ? '✔' : '○'} ${libelle}</span>`;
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
    ${perso?.statut === 'valide' ? '<div class="encart encart-ok">🔒 Votre fiche est validée par votre ORGA référent et par un ORGA+. Elle est verrouillée : contactez vos ORGA pour toute modification.</div>'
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
  if (pdf) pdf.onclick = () => action(pdf, outils.imprimerMaFiche);
  const liensHtml = await outils.mesLiensHtml();
  if (liensHtml) form.insertAdjacentHTML('afterend', liensHtml);
  // lot U : le matériel que l'orga remettra (pour tous, archétype, compétences, spécial)
  const materielHtml = await outils.monMaterielHtml(perso).catch(() => '');
  if (materielHtml) form.insertAdjacentHTML('afterend', materielHtml);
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


// ---------------------------------------------------------------------
//  Vues ORGA
// ---------------------------------------------------------------------
async function chargerTout() {
  const [profils, persos, bgs, secrets, regles, referents, orgas, suivi, charte, acceptations] = await Promise.all([
    api.listProfiles(), api.listPersonnages(), api.listBg(), api.listSecrets(), chargerReglesCompetences(),
    api.listReferents(), api.listOrganisateurs(), outils.chargerSuivi(),
    mod('securite') ? api.getCharte().catch(() => null) : null,
    mod('securite') ? api.acceptationsCharte().catch(() => []) : [],
  ]);
  // lot R : charte (si le GN en a publié une) et droit à l'image, suivis selon les modules
  suivi.charte = charte;
  suivi.droitImage = mod('droit_image');
  const accepteDe = new Map(acceptations.map((a) => [a.user_id, a]));
  persos.forEach((x) => {
    x.archetype = nomArchetype(regles.archetypes, x.archetype_id);
    x.points = totalPoints(x, regles.comps);
  });
  // tables rangées par joueur, pour ne pas reparcourir chaque liste pour chaque joueur
  const parJoueur = (liste) => {
    const m = new Map();
    liste.forEach((x) => { if (!m.has(x.joueur_id)) m.set(x.joueur_id, []); m.get(x.joueur_id).push(x); });
    return m;
  };
  const bgDe = parJoueur(bgs);
  const refsDe = parJoueur(referents);
  const persoDe = new Map(persos.map((x) => [x.joueur_id, x]));
  const secretDe = new Map(secrets.map((x) => [x.joueur_id, x]));
  const orgaDe = new Map(orgas.map((o) => [o.id, o]));
  const joueurs = profils.filter((p) => p.role === 'joueur' || p.role === 'pnj').map((p) => {
    const mesBg = bgDe.get(p.id) || [];
    const nbBgValides = mesBg.filter((b) => b.valide_referent_le && b.valide_mjplus_le).length;
    const refs = (refsDe.get(p.id) || []).map((r) => orgaDe.get(r.mj_id)).filter(Boolean);
    return {
      ...p,
      perso: persoDe.get(p.id) || null,
      nbBg: mesBg.length,
      bgAValider: mesBg.length - nbBgValides,
      nbBgValides,
      secret: secretDe.get(p.id) || null,
      referents: refs,
      jeSuisReferent: refs.some((o) => o.id === moi().id),
      estPnj: p.role === 'pnj',
      // paiement, logistique, liens, trombinoscope (selon les modules activés)
      ...outils.suiviDe(p.id, p.role, suivi),
      ...(charte ? { charte: etatCharteDe(accepteDe.get(p.id), charte) } : {}),
    };
  });
  // les PNJ sont rangés à part : les fiches, jauges et statistiques concernent les joueurs
  return { profils, joueurs: joueurs.filter((j) => !j.estPnj), pnjs: joueurs.filter((j) => j.estPnj), budget: regles.budget, suivi };
}

// Où en est un inscrit avec la charte en cours : 'ok' (dernière version acceptée), 'ancienne' (une version précédente) ou 'non'
function etatCharteDe(a, charte) {
  const etat = !a?.version ? 'non' : a.version === charte.version ? 'ok' : 'ancienne';
  return { etat, version: a?.version ?? null, le: a?.accepte_le ?? null };
}
const ETATS_CHARTE = {
  ok: ['Acceptée', 'badge-valide'], ancienne: ['Ancienne version', 'badge-soumis'], non: ['Pas acceptée', 'badge-vide'],
};
function badgeCharte(c, charte) {
  if (!c) return '';
  const [libelle, classe] = ETATS_CHARTE[c.etat];
  const titre = c.etat === 'ok' ? `Version ${charte.version} acceptée le ${fmtDateCourte(c.le)}`
    : c.etat === 'ancienne' ? `A accepté la version ${c.version}, pas encore la version ${charte.version}` : 'N\'a accepté aucune version de la charte';
  return `<span class="badge ${classe}" title="${esc(titre)}">📜 ${libelle}${c.etat === 'ancienne' ? ` (v${c.version})` : ''}</span>`;
}
// Filtres communs aux listes Joueurs et PNJ pour la charte et le droit à l'image
function filtresConsentement(suivi) {
  const f = {};
  if (suivi.charte) {
    f['charte-ok'] = ['Charte acceptée (dernière version)', (j) => j.charte?.etat === 'ok'];
    f['charte-manque'] = ['Charte à accepter (jamais ou ancienne version)', (j) => j.charte?.etat !== 'ok'];
    f['charte-ancienne'] = ['Charte : ancienne version seulement', (j) => j.charte?.etat === 'ancienne'];
  }
  if (suivi.droitImage) {
    f['image-oui'] = ['Droit à l\'image : accepté', (j) => j.droit_image === 'oui'];
    f['image-interne'] = ['Droit à l\'image : entre participants', (j) => j.droit_image === 'interne'];
    f['image-non'] = ['Droit à l\'image : refusé', (j) => j.droit_image === 'non'];
    f['image-vide'] = ['Droit à l\'image : pas de réponse', (j) => !j.droit_image];
    f['image-photo-non'] = ['Droit à l\'image : à ne pas photographier en public (refus ou sans réponse)', (j) => !j.droit_image || j.droit_image === 'non'];
  }
  return f;
}
const ORDRE_IMAGE = { oui: 0, interne: 1, non: 2 };
const avecConsentement = (suivi) => !!(suivi.charte || suivi.droitImage);
function consentementCelluleHtml(j, suivi) {
  return [suivi.charte ? badgeCharte(j.charte, suivi.charte) : '', suivi.droitImage ? badgeDroitImage(j.droit_image) : ''].filter(Boolean).join('<br>');
}
const triConsentement = (j) => ({ ok: 0, ancienne: 1, non: 2 }[j.charte?.etat] ?? 0) * 10 + (ORDRE_IMAGE[j.droit_image] ?? 3);

// Jauge de remplissage : inscrits (hors liste d'attente) sur places, et attente
function jaugeHtml(titre, inscrits, places, attente) {
  const pc = places ? Math.min(100, Math.round((inscrits / places) * 100)) : 0;
  return `<div class="carte jauge-remplissage${places && inscrits >= places ? ' pleine' : ''}">
    <h3>${esc(titre)}</h3>
    <div class="chiffre">${inscrits}${places ? ` <small>/ ${places}</small>` : ''}</div>
    ${places ? `<div class="barre" role="progressbar" aria-valuemin="0" aria-valuemax="${places}" aria-valuenow="${inscrits}" aria-label="${esc(titre)}"><span style="width:${pc}%"></span></div>
    <small>${inscrits >= places ? 'Complet' : `${places - inscrits} place(s) libre(s)`} · ${pc} %</small>` : '<small>Places non limitées</small>'}
    ${attente != null ? `<br><small>${attente ? `<a href="#attente">${attente} en liste d'attente</a>` : 'Personne en liste d\'attente'}</small>` : ''}
  </div>`;
}

async function vueTableauDeBord() {
  const pnjActif = recrutePnj(gnCourant);
  const [{ joueurs, pnjs, budget, suivi }, ev, nbJ, nbP, retours] = await Promise.all([chargerTout(), api.getEvent(),
    api.nbJoueurs(gnCourant.id, 'joueur'), pnjActif ? api.nbJoueurs(gnCourant.id, 'pnj') : 0,
    mod('retours') && estMjPlus() ? api.listRetours().catch(() => null) : null]);
  const peutRelancer = aDroit('annonces') || aDroit('inscriptions');
  const avecEnvois = mod('envois') && aDroit('inscriptions');
  const [relances, demandesDocs, recusDocs] = await Promise.all([
    peutRelancer ? api.dernieresRelances().catch(() => []) : [],
    avecEnvois ? api.listDocumentsDemandes().catch(() => []) : [],
    avecEnvois ? api.listDocumentsRecus().catch(() => []) : [],
  ]);
  const avecPnj = mod('pnj');
  // inscrits ayant une place (joueurs et PNJ) : base des paiements et de la logistique
  const presents = [...joueurs, ...(avecPnj ? pnjs : [])].filter((j) => !j.liste_attente);
  const attenteDe = (liste) => (aDroit('inscriptions') ? liste.filter((j) => j.liste_attente).length : null);
  const jauges = `<div class="jauges-remplissage">
    ${jaugeHtml('Joueurs inscrits', nbJ, ev.places_max, attenteDe(joueurs))}
    ${pnjActif ? jaugeHtml('PNJ inscrits', nbP, ev.places_pnj, attenteDe(pnjs)) : ''}
  </div>`;
  const n = joueurs.length;
  const plus = estMjPlus();
  const perso = aDroit('inscriptions'); // infos personnelles visibles
  const envoyee = (j) => j.perso && j.perso.statut !== 'brouillon';
  const pasCharte = (j) => j.charte && j.charte.etat !== 'ok';

  // À faire : [liste, libellé, lien vers la liste filtrée, relance possible (lot X)]
  const aFaire = [
    perso && [joueurs.filter((j) => !j.inscription_valide_le && profilComplet(j)), 'inscription(s) de joueur à valider', '#joueurs/inscription'],
    perso && avecPnj && pnjs.length && [pnjs.filter((j) => !j.inscription_valide_le && profilComplet(j)), 'inscription(s) de PNJ à valider', '#pnjs'],
    [joueurs.filter((j) => envoyee(j) && j.jeSuisReferent && !j.perso.valide_referent_le), 'fiche(s) à valider en tant que référent', '#joueurs/perso'],
    plus && [joueurs.filter((j) => envoyee(j) && !j.perso.valide_mjplus_le), 'fiche(s) à valider en tant que ORGA+', '#joueurs/perso'],
    mod('bg') && [joueurs.filter((j) => j.bgAValider > 0), 'joueur(s) avec un BG à valider', '#joueurs/bg'],
    plus && [joueurs.filter((j) => !j.referents.length), 'joueur(s) sans ORGA référent', '#joueurs/sans-ref'],
    [joueurs.filter((j) => j.perso && j.perso.points > budget), 'dépassement(s) de points', '#joueurs/points'],
    suivi.charte && [joueurs.filter(pasCharte), `joueur(s) n'ont pas accepté la charte v${suivi.charte.version}`, '#joueurs/charte-manque', 'charte'],
    suivi.charte && avecPnj && pnjs.length && [pnjs.filter(pasCharte), `PNJ n'ont pas accepté la charte v${suivi.charte.version}`, '#pnjs/charte-manque', 'charte'],
    suivi.droitImage && [joueurs.filter((j) => !j.droit_image), 'joueur(s) sans réponse sur le droit à l\'image', '#joueurs/image-vide', 'image'],
    suivi.droitImage && avecPnj && pnjs.length && [pnjs.filter((j) => !j.droit_image), 'PNJ sans réponse sur le droit à l\'image', '#pnjs/image-vide', 'image'],
    suivi.paiements && [presents.filter((j) => j.paiement && j.paiement.etat !== 'paye'), 'inscrit(s) n\'ont pas tout payé', '#paiements', 'paiement'],
    suivi.logistique && [presents.filter((j) => !j.logistique), 'inscrit(s) sans infos de logistique (repas, couchage…)', '#joueurs/manque-logistique', 'logistique'],
    perso && [joueurs.filter((j) => !profilComplet(j)), 'joueur(s) au profil incomplet', '#joueurs/manque-profil', 'profil'],
    [joueurs.filter((j) => !j.liste_attente && !envoyee(j)), 'joueur(s) n\'ont pas encore envoyé leur fiche', '#joueurs/manque-fiche-envoyee', 'fiche'],
    avecEnvois && demandesDocs.some((d) => d.obligatoire) && [presents.filter((j) => documentsManquants(demandesDocs, recusDocs, j, gnCourant).length), 'inscrit(s) n\'ont pas envoyé tous leurs documents', '#documents-recus', 'documents'],
    avecEnvois && [presents.filter((j) => recusDocs.some((r) => r.user_id === j.id && r.statut === 'recu')), 'inscrit(s) avec un document à vérifier', '#documents-recus'],
  ].filter(Boolean);
  const restants = aFaire.filter(([l]) => l.length);
  const faits = aFaire.filter(([l]) => !l.length);
  const aFaireHtml = `<section class="carte">
      <h2>À faire ${restants.length ? '' : '<span class="badge badge-valide">Tout est à jour</span>'}</h2>
      ${restants.length ? `<ul class="a-traiter">${restants.map(([liste, libelle, lien, quoi], i) => {
    const derniere = quoi && relances.find((r) => r.quoi === quoi);
    const bouton = quoi && peutRelancer && liste.some((j) => !j.liste_attente || quoi === 'profil')
      ? `<span class="a-traiter-relance"><button type="button" class="bouton bouton-petit bouton-secondaire" data-relance="${i}">Relancer par e-mail</button>${derniere ? ` <small class="aide">dernière relance le ${esc(fmtDateHeure(derniere.created_at))} (${derniere.nb} personne${derniere.nb > 1 ? 's' : ''})</small>` : ''}</span>` : '';
    return `<li>
        <a class="a-traiter-lien" href="${lien}"><strong>${liste.length}</strong> ${esc(libelle)} →</a>
        <small class="aide">${liste.slice(0, 5).map((j) => `<a href="#joueur/${encodeURIComponent(j.id)}">${esc(nomComplet(j))}</a>`).join(', ')}${liste.length > 5 ? ` et ${liste.length - 5} autre(s)` : ''}</small>
        ${bouton}
      </li>`;
  }).join('')}</ul>` : '<p class="vide">Rien en attente pour l\'instant.</p>'}
      ${peutRelancer && restants.some(([, , , q]) => q) ? '<p class="aide">« Relancer par e-mail » envoie un rappel court avec un lien vers la bonne page, une fois par jour au plus pour chaque sujet. Les comptes de test et les personnes en liste d\'attente ne sont pas relancés (sauf pour le profil).</p>' : ''}
      ${faits.length && restants.length ? `<p class="aide a-traiter-faits">✔ À jour : ${faits.map(([, l]) => esc(l.replace(/^(inscrit|joueur)\(s\) |\(s\)/g, ''))).join(' · ')}</p>` : ''}
    </section>`;

  // Avancement des joueurs : les grandes étapes, chacune ouvre la liste de ceux qui n'y sont pas encore
  const etape = (libelle, ok, total, lien) => {
    const pc = total ? Math.round((ok / total) * 100) : 0;
    return `<a class="jauge jauge-${pc >= 80 ? 'haut' : pc >= 50 ? 'moyen' : 'bas'}" href="${lien}" title="Voir les ${total - ok} qui n'y sont pas encore">
      <span class="jauge-entete"><span class="jauge-libelle">${esc(libelle)}</span><strong>${pc} %</strong></span>
      <span class="jauge-barre"><span style="width:${pc}%"></span></span>
      <span class="jauge-detail">${ok} / ${total}${total - ok ? ` · ${total - ok} en attente` : ''}</span></a>`;
  };
  const nb = (test) => joueurs.filter(test).length;
  const etapes = [
    perso && etape('Profils complets', nb(profilComplet), n, '#joueurs/manque-profil'),
    perso && etape('Inscriptions validées', nb((j) => !!j.inscription_valide_le), n, '#joueurs/manque-inscription'),
    suivi.charte && etape(`Charte acceptée (v${suivi.charte.version})`, nb((j) => j.charte?.etat === 'ok'), n, '#joueurs/manque-charte'),
    suivi.droitImage && etape('Droit à l\'image répondu', nb((j) => !!j.droit_image), n, '#joueurs/manque-image'),
    etape('Fiches envoyées aux ORGA', nb(envoyee), n, '#joueurs/manque-fiche-envoyee'),
    etape('Fiches PJ validées', nb((j) => j.perso?.statut === 'valide'), n, '#joueurs/manque-fiche-validee'),
    mod('bg') && etape('BG reçus (validés)', nb((j) => j.nbBgValides > 0), n, '#joueurs/manque-bg'),
  ].filter(Boolean);

  // Charte et droit à l'image (modules « securite » et « droit_image »)
  const repartition = (liste) => {
    const c = { ok: 0, ancienne: 0, non: 0 };
    liste.forEach((j) => { if (j.charte) c[j.charte.etat]++; });
    return c;
  };
  const ligneCharte = (titre, liste, base) => {
    if (!liste.length) return '';
    const c = repartition(liste);
    return `<li><strong>${titre}</strong> : <a href="${base}/charte-ok">${c.ok} à jour</a>${c.ancienne ? ` · <a href="${base}/charte-ancienne">${c.ancienne} sur une ancienne version</a>` : ''}${c.non ? ` · <a href="${base}/charte-manque" class="lien-danger">${c.non} jamais acceptée</a>` : ''}</li>`;
  };
  const compteImage = (liste) => {
    const c = { oui: 0, interne: 0, non: 0, '': 0 };
    liste.forEach((j) => { c[j.droit_image || '']++; });
    return c;
  };
  const droitsImage = compteImage(joueurs);
  const imagePnj = avecPnj && pnjs.length ? compteImage(pnjs) : null;
  const sansPhoto = droitsImage.non + droitsImage[''] + (imagePnj ? imagePnj.non + imagePnj[''] : 0);
  const consentementHtml = avecConsentement(suivi) || mod('securite') ? `<section class="carte">
      <h2>Charte et droit à l'image</h2>
      <div class="grille-2">
      ${mod('securite') ? `<div>
        <h3>Charte du GN</h3>
        ${suivi.charte ? `<p class="aide">Version ${suivi.charte.version} en cours, publiée le ${esc(fmtDateCourte(suivi.charte.created_at))}.</p>
        <ul class="liste-simple">${ligneCharte('Joueurs', joueurs, '#joueurs')}${avecPnj ? ligneCharte('PNJ', pnjs, '#pnjs') : ''}</ul>`
    : '<p class="vide">Aucune charte publiée : l\'inscription n\'en demande pas.</p>'}
        ${accesVue('charte') ? `<p><a href="#charte">${suivi.charte ? 'Voir la charte et les acceptations' : 'Rédiger la charte'} →</a></p>` : ''}
      </div>` : ''}
      ${suivi.droitImage ? `<div>
        <h3>Droit à l'image <small class="aide">(${n} joueur${n > 1 ? 's' : ''})</small></h3>
        <ul class="barres">${[['oui', 'image-oui'], ['interne', 'image-interne'], ['non', 'image-non'], ['', 'image-vide']].map(([c, filtre]) => {
    const v = droitsImage[c];
    return `<li><a class="barre-libelle" href="#joueurs/${filtre}">${esc(c ? DROITS_IMAGE[c].court : 'Pas de réponse')}</a>
          <span class="barre barre-image-${c || 'vide'}"><span style="width:${n ? (v / n) * 100 : 0}%"></span></span>
          <span class="barre-valeur">${v}</span></li>`;
  }).join('')}</ul>
        ${imagePnj ? `<p class="aide"><a href="#pnjs">PNJ</a> : ${imagePnj.oui} accepté · ${imagePnj.interne} entre participants · ${imagePnj.non} refusé · <a href="#pnjs/image-vide">${imagePnj['']} sans réponse</a></p>` : ''}
        <p class="aide">${sansPhoto ? `<strong>${sansPhoto}</strong> personne(s) à ne pas montrer en public (<a href="#joueurs/image-photo-non">joueurs</a>${imagePnj ? ', <a href="#pnjs/image-photo-non">PNJ</a>' : ''}) : refus ou pas de réponse, qui vaut refus.` : 'Tout le monde a accepté d\'être photographié.'}${accesVue('souvenir') && mod('souvenir') ? ' Signalements de photos : page <a href="#souvenir">Souvenir</a>.' : ''}</p>
      </div>` : ''}
      </div>
    </section>` : '';

  const complets = joueurs.filter(profilComplet).length;
  const parStatut = { brouillon: 0, soumis: 0, valide: 0 };
  joueurs.forEach((j) => { if (j.perso) parStatut[j.perso.statut]++; });
  const sansPerso = joueurs.filter((j) => !j.perso).length;
  const ages = joueurs.map((j) => age(j.date_naissance, ev.date_debut)).filter((a) => a != null);
  const mineurs = ages.filter((a) => a < 18).length;
  const ageMoyen = ages.length ? Math.round(ages.reduce((t, a) => t + a, 0) / ages.length) : null;
  const regimes = {};
  joueurs.forEach((j) => { if (j.regime) regimes[j.regime] = (regimes[j.regime] || 0) + 1; });
  const sante = joueurs.filter((j) => j.sante).length;
  const archetypes = {};
  joueurs.forEach((j) => { if (j.perso) { const a = j.perso.archetype || 'Sans archétype'; archetypes[a] = (archetypes[a] || 0) + 1; } });
  const pct = (x) => (n ? Math.round((x / n) * 100) : 0);
  const barres = (entrees) => {
    const max = Math.max(1, ...entrees.map(([, v]) => v));
    return `<ul class="barres">${entrees.map(([l, v]) => `
      <li><span class="barre-libelle">${esc(l)}</span>
      <span class="barre"><span style="width:${(v / max) * 100}%"></span></span>
      <span class="barre-valeur">${v}</span></li>`).join('')}</ul>`;
  };

  vue.innerHTML = `
    <h1>Tableau de bord</h1>
    <p class="aide">${esc(ev.nom || 'Le GN')} · ${esc(datesEvenement(ev))} · ${esc(compteARebours(ev))}${aDroit('tous_joueurs') ? '' : ' · statistiques de vos joueurs'}</p>
    ${await carteGnPretHtml(ev, suivi)}
    ${jauges}
    <div class="tuiles">
      <a class="tuile tuile-lien" href="#joueurs"><span class="tuile-valeur">${n}</span><span class="tuile-libelle">${aDroit('tous_joueurs') ? 'joueurs inscrits' : 'joueurs suivis'} →</span></a>
      ${avecPnj && pnjs.length ? `<a class="tuile tuile-lien" href="#pnjs"><span class="tuile-valeur">${pnjs.length}</span><span class="tuile-libelle">PNJ inscrits →</span></a>` : ''}
      ${perso ? `<div class="tuile"><span class="tuile-valeur">${pct(complets)} %</span><span class="tuile-libelle">profils complets (${complets}/${n})</span></div>` : ''}
      ${perso ? `<a class="tuile tuile-lien" href="#joueurs/mineurs" title="Voir la liste"><span class="tuile-valeur">${mineurs}</span><span class="tuile-libelle">mineurs le jour J →</span></a>` : ''}
    </div>
    ${aFaireHtml}
    <h2>Avancement des joueurs</h2>
    <div class="jauges">${etapes.join('')}</div>
    <p class="aide">Cliquez sur une étape pour voir les joueurs qui n'y sont pas encore. Le détail complet est sur la page <a href="#joueurs">Joueurs</a>.</p>
    ${consentementHtml}
    ${modulesTableauHtml(presents, joueurs, suivi, retours)}
    <h2>Statistiques</h2>
    <div class="grille-2">
      <section class="carte">
        <h2>Personnages</h2>
        ${barres([['Pas encore de perso', sansPerso], [STATUTS_PERSO.brouillon, parStatut.brouillon], [STATUTS_PERSO.soumis, parStatut.soumis], [STATUTS_PERSO.valide, parStatut.valide]])}
      </section>
      ${mod('competences') ? `<section class="carte">
        <h2>Archétypes</h2>
        ${Object.keys(archetypes).length ? barres(Object.entries(archetypes).sort((x, y) => y[1] - x[1])) : '<p class="vide">Pas encore de personnages.</p>'}
      </section>` : ''}
      ${perso ? `<section class="carte">
        <h2>Régimes alimentaires</h2>
        ${Object.keys(regimes).length ? barres(Object.entries(regimes).sort((x, y) => y[1] - x[1])) : '<p class="vide">Pas encore renseigné.</p>'}
        <p class="aide">${sante} joueur(s) ont signalé une info médicale ou une allergie.</p>
      </section>
      <section class="carte">
        <h2>Âges</h2>
        ${ageMoyen != null ? `<p>Âge moyen le jour J : <strong>${ageMoyen} ans</strong> (sur ${ages.length} joueurs renseignés)</p>` : '<p class="vide">Pas encore de dates de naissance.</p>'}
      </section>` : ''}
    </div>
    ${perso ? '' : '<p class="aide">Les statistiques sur les infos personnelles (profils, âges, régimes) sont réservées aux ORGA+ et aux ORGA chargés des inscriptions.</p>'}`;
  const pret = vue.querySelector('[data-gn-pret]');
  if (pret) pret.ontoggle = () => localStorage.setItem(pret.dataset.gnPret, pret.open ? '0' : '1');
  vue.querySelectorAll('[data-relance]').forEach((b) => {
    b.onclick = () => {
      const [liste, libelle, , quoi] = restants[Number(b.dataset.relance)];
      const ids = liste.filter((j) => !j.liste_attente || quoi === 'profil').map((j) => j.id);
      if (!ids.length) { toast('Personne à relancer : ils sont tous en liste d\'attente.'); return; }
      if (!confirm(`Envoyer un rappel par e-mail à ${ids.length} personne(s) (${libelle}) ?\n\nUn seul rappel de ce type par jour.`)) return;
      action(b, async () => {
        const nbEnvoyes = await api.relancer(quoi, ids);
        await vueTableauDeBord();
        toast(nbEnvoyes ? `Rappel envoyé à ${nbEnvoyes} personne(s).` : 'Aucun e-mail envoyé (adresses de test ou manquantes).');
      });
    };
  });
}

// Tuiles des modules du GN (paiements, logistique, liens, trombinoscope, retours) sur le tableau de bord
function modulesTableauHtml(presents, joueurs, suivi, retours) {
  const tuiles = [];
  const tuile = (lien, valeur, libelle, detail = '') => `<a class="tuile tuile-lien" href="${lien}"><span class="tuile-valeur">${valeur}</span><span class="tuile-libelle">${libelle}</span>${detail ? `<small class="aide">${detail}</small>` : ''}</a>`;
  if (suivi.paiements) {
    const p = presents.map((j) => j.paiement).filter(Boolean);
    const paye = p.reduce((t, x) => t + x.paye, 0);
    const du = p.reduce((t, x) => t + (x.du || 0), 0);
    tuiles.push(tuile('#paiements', `${p.filter((x) => x.etat === 'paye').length}/${p.length}`, 'ont tout payé →',
      `${esc(outils.euros(paye))} encaissés sur ${esc(outils.euros(du))} · ${p.filter((x) => x.etat === 'partiel').length} partiel(s)`));
  }
  if (suivi.logistique) {
    const l = presents.map((j) => j.logistique).filter(Boolean);
    const places = l.filter((x) => x.covoit === 'propose').reduce((t, x) => t + (x.covoit_places || 0), 0);
    tuiles.push(tuile('#logistique', `${l.length}/${presents.length}`, 'logistique remplie →',
      `covoit : ${places} place(s) proposée(s), ${l.filter((x) => x.covoit === 'cherche').length} cherche(nt)`));
  }
  if (suivi.liens) {
    const sans = joueurs.filter((j) => !j.liste_attente && !j.nbLiens).length;
    tuiles.push(tuile('#liens', suivi.liens.length, 'liens entre persos →', `${sans} joueur(s) sans aucun lien`));
  }
  if (suivi.trombi) tuiles.push(tuile('#trombi', `${presents.filter((j) => j.trombi).length}/${presents.length}`, 'dans le trombinoscope →'));
  if (retours) {
    const notes = retours.map((r) => r.note).filter(Boolean);
    tuiles.push(tuile('#retours', retours.length, 'retour(s) après le jeu →',
      notes.length ? `note moyenne ${(notes.reduce((a, b) => a + b, 0) / notes.length).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} / 5` : (gnTermine(gnCourant) ? 'aucun pour l\'instant' : 's\'ouvrent après le jeu')));
  }
  return tuiles.length ? `<h2>Modules du GN</h2><div class="tuiles">${tuiles.join('')}</div>` : '';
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

const ageLeJourJ = (j) => age(j.date_naissance, gnCourant?.date_debut);

function alertePoints(j, budget) {
  return j.perso && j.perso.points > budget
    ? `<span class="badge badge-vide" title="${esc(j.secret?.note_points || 'Aucune note')}">⚠ ${j.perso.points}/${budget} pts</span>` : '';
}

async function vueJoueurs(filtreInitial) {
  const [{ profils, joueurs, pnjs, budget, suivi }, taches, faites, appartenances] = await Promise.all([
    chargerTout(), tachesDuGn(), api.listTachesFaites(), mod('groupes') ? api.listGroupeMembres().catch(() => []) : [],
  ]);
  const mjs = profils.filter((p) => estOrgaRole(p.role));
  const tous = joueurs;
  const plus = aDroit('inscriptions'); // coordonnées, inscriptions, liste d'attente
  const vueComplete = aDroit('tous_joueurs');
  const photos = await api.photoUrls(tous).catch(() => ({}));
  // part des tâches faites par chaque joueur (0 à 1)
  joueurs.forEach((j) => {
    const ctx = { profil: j, perso: j.perso, nbBg: j.nbBgValides, logistique: !!j.logistique, faites: new Set(faites.filter((f) => f.joueur_id === j.id).map((f) => f.tache_id)) };
    const siennes = taches.filter((t) => ciblePour(t, j.id, appartenances));
    j.nbTaches = siennes.length;
    j.tachesFaites = siennes.filter((t) => tacheFaite(t, ctx)).length;
    j.tachesToutes = taches.length > 0 && j.tachesFaites === siennes.length;
  });
  const envoyee = (j) => j.perso && j.perso.statut !== 'brouillon';
  // [clé, libellé, test « c'est fait », réservé ORGA+]
  const JAUGES = [
    ['profil', 'Profils complets', (j) => profilComplet(j), true],
    ['inscription', 'Inscriptions validées', (j) => !!j.inscription_valide_le, true],
    ['referent', 'Ont un ORGA référent', (j) => j.referents.length > 0, true],
    ['fiche-creee', 'Fiches créées', (j) => !!j.perso, false],
    ['fiche-envoyee', 'Fiches envoyées aux ORGA', envoyee, false],
    ['valide-ref', 'Fiches validées par le référent', (j) => !!j.perso?.valide_referent_le, false],
    ['fiche-validee', 'Fiches PJ validées', (j) => j.perso?.statut === 'valide', false],
    ['bg', 'BG reçus (validés)', (j) => j.nbBgValides > 0, false],
    ['taches', 'Toutes les tâches faites', (j) => j.tachesToutes, false],
    // modules du GN : seulement s'ils sont activés (et, pour les paiements, si l'on en est chargé)
    ['paiement', 'Ont tout payé', (j) => j.paiement?.etat === 'paye', false],
    ['logistique', 'Logistique remplie', (j) => !!j.logistique, false],
    ['liens', 'Ont au moins un lien', (j) => j.nbLiens > 0, false],
    // lot R : charte (dernière version) et droit à l'image (une réponse, quelle qu'elle soit)
    ['charte', `Charte acceptée${suivi.charte ? ` (v${suivi.charte.version})` : ''}`, (j) => j.charte?.etat === 'ok', false],
    ['image', 'Droit à l\'image répondu', (j) => !!j.droit_image, false],
  ].filter(([cle, , , reserve]) => (plus || !reserve) && !(cle === 'bg' && !mod('bg')) && !(cle === 'taches' && !mod('taches'))
    && !(cle === 'paiement' && !suivi.paiements) && !(cle === 'logistique' && !suivi.logistique) && !(cle === 'liens' && !suivi.liens)
    && !(cle === 'charte' && !suivi.charte) && !(cle === 'image' && !suivi.droitImage));
  const avecSuivi = !!(suivi.paiements || suivi.logistique || suivi.liens || suivi.trombi);
  const n = joueurs.length;
  const jaugesHtml = `<div class="jauges">${JAUGES.map(([cle, libelle, test]) => {
    const ok = joueurs.filter(test).length;
    const pct = n ? Math.round((ok / n) * 100) : 0;
    const niveauJ = pct >= 80 ? 'haut' : pct >= 50 ? 'moyen' : 'bas';
    return `<button type="button" class="jauge jauge-${niveauJ}" data-jauge="${cle}" title="Voir les ${n - ok} joueur(s) qui n'y sont pas encore">
      <span class="jauge-entete"><span class="jauge-libelle">${esc(libelle)}</span><strong>${pct} %</strong></span>
      <span class="jauge-barre"><span style="width:${pct}%"></span></span>
      <span class="jauge-detail">${ok} / ${n}${n - ok ? ` · ${n - ok} en attente` : ''}</span>
    </button>`;
  }).join('')}</div>`;
  const totalTaches = joueurs.reduce((t, j) => t + j.nbTaches, 0); // chacun ses tâches (certaines sont réservées à des groupes)
  const moyenneTaches = n && totalTaches ? Math.round((joueurs.reduce((t, j) => t + j.tachesFaites, 0) / totalTaches) * 100) : null;
  vue.innerHTML = `
    <h1>${vueComplete ? 'Joueurs' : 'Mes joueurs'} <span class="compteur">${joueurs.length}</span>${pnjs.length && mod('pnj') ? ` <a class="aide" href="#pnjs">+ ${pnjs.length} PNJ</a>` : ''}</h1>
    ${vueComplete ? '' : '<p class="aide">Vous voyez les joueurs dont vous êtes ORGA référent. Les ORGA+ attribuent les joueurs aux ORGA.</p>'}
    ${plus ? '' : '<p class="aide">Les coordonnées et infos personnelles sont réservées aux ORGA+ et aux ORGA chargés des inscriptions.</p>'}
    <h2 class="titre-jauges">Avancement ${moyenneTaches != null ? `<small class="aide">· tâches accomplies en moyenne : ${moyenneTaches} %</small>` : ''}</h2>
    ${jaugesHtml}
    <p class="aide">Cliquez sur une jauge pour afficher les joueurs qui n'y sont pas encore.</p>
    <div class="barre-outils">
      <input type="search" id="recherche" placeholder="Rechercher un nom, un perso, un ORGA…" aria-label="Rechercher">
      <select id="filtre" aria-label="Filtrer">
        <option value="">Tous les joueurs</option>
        <optgroup label="Pas encore fait">${JAUGES.map(([cle, libelle]) => `<option value="manque-${cle}">${esc(libelle.replace(/^(Fiches|Profils|Inscriptions|BG) /, ''))} : non</option>`).join('')}</optgroup>
        <optgroup label="À traiter">
        ${vueComplete ? '<option value="miens">Mes joueurs (dont je suis référent)</option>' : ''}
        ${plus ? `<option value="sans-ref">Sans ORGA référent</option>
        <option value="inscription">Inscription à valider</option>
        <option value="attente">Liste d'attente</option>` : ''}
        <option value="perso">Fiche à valider</option>
        ${mod('bg') ? '<option value="bg">BG à valider</option>' : ''}
        <option value="points">Dépassement de points</option>
        ${plus ? '<option value="mineurs">Mineurs le jour du jeu</option>' : ''}
        </optgroup>
        ${avecConsentement(suivi) ? `<optgroup label="Charte et droit à l'image">${Object.entries(filtresConsentement(suivi)).map(([cle, [libelle]]) => `<option value="${cle}">${esc(libelle)}</option>`).join('')}</optgroup>` : ''}
        ${suivi.paiements || suivi.logistique || suivi.trombi ? `<optgroup label="Modules">
        ${suivi.paiements ? '<option value="paiement-partiel">Paiement partiel</option>' : ''}
        ${suivi.logistique ? '<option value="covoit">Covoiturage (propose ou cherche)</option>' : ''}
        ${suivi.trombi ? '<option value="trombi">Dans le trombinoscope</option>' : ''}
        </optgroup>` : ''}
      </select>
      ${plus ? '<button type="button" class="bouton bouton-secondaire" id="export">Exporter en CSV (tableur)</button>' : ''}
      <button type="button" class="bouton bouton-secondaire" id="export-pdf" title="Les fiches des joueurs affichés ci-dessous">📄 Fiches en PDF</button>
    </div>
    <div class="tableau-conteneur">
      <table class="tableau">
        <thead><tr><th data-tri="nom">Nom</th>${plus ? '<th data-tri="contact">Contact</th><th data-tri="inscription">Inscription</th>' : ''}<th data-tri="referents">ORGA référents</th><th data-tri="perso">Personnage</th>${mod('bg') ? '<th data-tri="bg">BG</th>' : ''}${avecConsentement(suivi) ? '<th data-tri="consentement">Charte · image</th>' : ''}${avecSuivi ? '<th data-tri="suivi">Suivi</th>' : ''}</tr></thead>
        <tbody id="lignes"></tbody>
      </table>
    </div>
    ${accesVue('equipe') ? '' : `<h2>Organisateurs (${mjs.length})</h2>
    <ul class="liste-simple">${mjs.map((m) => `<li>${esc(nomComplet(m))} ${badgeRole(m.role)}</li>`).join('')}</ul>`}`;

  const tbody = document.getElementById('lignes');
  const filtre = document.getElementById('filtre');
  const FILTRES = {
    mineurs: (j) => ageLeJourJ(j) != null && ageLeJourJ(j) < 18,
    miens: (j) => j.jeSuisReferent,
    'sans-ref': (j) => !j.referents.length,
    inscription: (j) => !j.inscription_valide_le,
    attente: (j) => j.liste_attente,
    perso: (j) => j.perso && j.perso.statut !== 'brouillon' && j.perso.statut !== 'valide',
    bg: (j) => j.bgAValider > 0,
    points: (j) => j.perso && j.perso.points > budget,
    'paiement-partiel': (j) => j.paiement?.etat === 'partiel',
    covoit: (j) => !!j.logistique?.covoit,
    trombi: (j) => !!j.trombi,
  };
  JAUGES.forEach(([cle, , test]) => { FILTRES[`manque-${cle}`] = (j) => !test(j); });
  Object.entries(filtresConsentement(suivi)).forEach(([cle, [, test]]) => { FILTRES[cle] = test; });
  const ORDRE_STATUT = { soumis: 0, brouillon: 1, valide: 2 };
  const etatTri = { cle: 'nom', sens: 'asc' };
  let affiches = [];
  const trier = brancherTri(vue.querySelector('.tableau'), {
    nom: (j) => `${j.nom || ''} ${j.prenom || ''}`.trim().toLowerCase(),
    contact: (j) => j.email,
    inscription: (j) => (j.liste_attente ? 3 : j.inscription_valide_le ? 0 : profilComplet(j) ? 1 : 2),
    referents: (j) => j.referents.map(nomComplet).join(', '),
    perso: (j) => (j.perso ? ORDRE_STATUT[j.perso.statut] ?? 3 : 4),
    bg: (j) => j.nbBg,
    consentement: triConsentement,
    suivi: (j) => ({ paye: 0, partiel: 1, a_payer: 2, inconnu: 3 }[j.paiement?.etat] ?? 4) * 10 + (j.logistique ? 0 : 1),
  }, etatTri, () => dessiner());
  if (filtreInitial && Object.hasOwn(FILTRES, filtreInitial) && filtre.querySelector(`option[value="${filtreInitial}"]`)) filtre.value = filtreInitial;
  function dessiner() {
    const f = document.getElementById('recherche').value.toLowerCase();
    const cle = filtre?.value;
    const liste = trier(tous.filter((j) => (!cle || !Object.hasOwn(FILTRES, cle) || FILTRES[cle](j))
      && (!f || [nomComplet(j), j.email, j.perso?.nom, j.perso?.archetype, ...j.referents.map(nomComplet)].join(' ').toLowerCase().includes(f))));
    affiches = liste;
    tbody.innerHTML = liste.length ? liste.map((j) => `
      <tr>
        <td><a class="nom-avatar" href="#joueur/${encodeURIComponent(j.id)}">${avatarHtml(photos[j.id], nomComplet(j))} ${esc(nomComplet(j))}</a>${plus && ageLeJourJ(j) != null && ageLeJourJ(j) < 18 ? ` <span class="badge badge-attente" title="Âge le premier jour du jeu">${ageLeJourJ(j)} ans le jour J</span>` : ''}</td>
        ${plus ? `<td>${esc(j.email)}<br><small>${esc(j.telephone || '')}${j.discord ? ` · Discord : ${esc(j.discord)}` : ''}</small></td>
        <td>${j.liste_attente ? '<span class="badge badge-attente">Liste d\'attente</span><br>' : ''}${j.inscription_valide_le ? '<span class="badge badge-valide">Validée</span>'
    : profilComplet(j) ? '<span class="badge badge-soumis">À valider</span>' : '<span class="badge badge-brouillon">Incomplète</span>'}</td>` : ''}
        <td>${j.referents.length ? j.referents.map((o) => esc(nomComplet(o))).join('<br>') : '<span class="vide">—</span>'}</td>
        <td>${j.perso?.nom ? esc(j.perso.nom) + '<br>' : ''}${j.perso?.archetype ? `<small>${esc(j.perso.archetype)}</small><br>` : ''}${badgeStatut(j.perso?.statut)}
          ${j.perso && j.perso.statut !== 'brouillon' ? `<br>${etatValidations(j.perso)}` : ''} ${alertePoints(j, budget)}</td>
        ${mod('bg') ? `<td>${j.nbBg ? `${j.nbBg} fichier(s)${j.bgAValider ? `<br><span class="badge badge-soumis">${j.bgAValider} à valider</span>` : ''}` : '—'}</td>` : ''}
        ${avecConsentement(suivi) ? `<td>${consentementCelluleHtml(j, suivi)}</td>` : ''}
        ${avecSuivi ? `<td>${suiviCelluleHtml(j, suivi)}</td>` : ''}
      </tr>`).join('') : `<tr><td colspan="${(plus ? 5 : 3) + (mod('bg') ? 1 : 0) + (avecSuivi ? 1 : 0) + (avecConsentement(suivi) ? 1 : 0)}" class="vide">Aucun joueur trouvé.</td></tr>`;
  }
  dessiner();
  document.getElementById('recherche').oninput = dessiner;
  filtre.onchange = dessiner;
  vue.querySelectorAll('[data-jauge]').forEach((b) => {
    b.onclick = () => {
      const val = `manque-${b.dataset.jauge}`;
      filtre.value = filtre.value === val ? '' : val;
      vue.querySelectorAll('[data-jauge]').forEach((x) => x.classList.toggle('active', x === b && filtre.value === val));
      dessiner();
      document.querySelector('.tableau-conteneur').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });
  if (plus) document.getElementById('export').onclick = () => exporterCsv(joueurs);
  const boutonPdf = document.getElementById('export-pdf');
  boutonPdf.onclick = () => action(boutonPdf, () => outils.imprimerFiches(affiches.map((j) => j.id)));
}

function exporterCsv(joueurs) {
  telechargerCsv(lignesCsvJoueurs(joueurs), `joueurs-${new Date().toISOString().slice(0, 10)}.csv`);
}
// Cellule « Suivi » des listes Joueurs et PNJ : paiement, logistique, liens, trombinoscope
function suiviCelluleHtml(j, suivi) {
  const morceaux = [];
  if (suivi.paiements) morceaux.push(outils.badgePaiement(j.paiement));
  const icones = [];
  if (suivi.logistique) icones.push(j.logistique ? `<span title="Logistique : ${esc(outils.texteLogistique(j.logistique))}">🧳✔${j.logistique.covoit ? '🚗' : ''}</span>` : '<span class="vide" title="Logistique pas encore remplie">🧳–</span>');
  if (suivi.liens && !j.estPnj) icones.push(`<span title="Liens entre persos">🔗${j.nbLiens || 0}</span>`);
  if (suivi.trombi && j.trombi) icones.push('<span title="Apparaît dans le trombinoscope">📷</span>');
  if (icones.length) morceaux.push(icones.join(' '));
  return `<small class="suivi">${morceaux.join('<br>')}</small>`;
}

function lignesCsvJoueurs(joueurs) {
  const cols = [
    ['Prénom', (j) => j.prenom], ['Nom', (j) => j.nom], ['Email', (j) => j.email], ['Téléphone', (j) => j.telephone], ['Discord', (j) => j.discord],
    ['Date de naissance', (j) => j.date_naissance], ['Contact urgence', (j) => j.urgence_nom],
    ['Tél. urgence', (j) => j.urgence_telephone], ['Régime', (j) => j.regime], ['Santé', (j) => j.sante],
    ['Remarques', (j) => j.remarques], ['Personnage', (j) => j.perso?.nom], ['Âge du perso', (j) => j.perso?.age], ['Sexe du perso', (j) => SEXES[j.perso?.sexe] || ''],
    ['Vivant', (j) => (j.perso ? (j.perso.vivant === false ? 'non' : 'oui') : '')], ['Archétype', (j) => j.perso?.archetype],
    ...champsFiche(gnCourant).map((c) => [c.libelle, (j) => j.perso?.champs?.[c.cle] ?? j.perso?.[c.cle]]),
    ['ORGA référents', (j) => j.referents.map(nomComplet).join(', ')], ['Inscription validée', (j) => (j.inscription_valide_le ? 'oui' : 'non')],
    ['Statut perso', (j) => STATUTS_PERSO[j.perso?.statut] || ''], ['Points utilisés', (j) => j.perso?.points ?? ''], ['Note dépassement', (j) => j.secret?.note_points],
    ...(mod('bg') ? [['BG fournis', (j) => j.nbBg]] : []),
    ...(joueurs.some((j) => j.paiement) ? [['Paiement', (j) => (j.paiement ? outils.ETATS_PAIEMENT[j.paiement.etat][0] : '')], ['Payé (€)', (j) => j.paiement?.paye ?? ''], ['Attendu (€)', (j) => j.paiement?.du ?? '']] : []),
    ...(joueurs.some((j) => 'logistique' in j) ? [['Logistique', (j) => outils.texteLogistique(j.logistique)]] : []),
    ...(joueurs.some((j) => 'nbLiens' in j) ? [['Liens', (j) => j.nbLiens]] : []),
    ...(joueurs.some((j) => j.charte) ? [['Charte (version acceptée)', (j) => j.charte?.version ?? 'aucune'], ['Charte à jour', (j) => (j.charte?.etat === 'ok' ? 'oui' : 'non')], ['Charte acceptée le', (j) => (j.charte?.le ? fmtDateCourte(j.charte.le) : '')]] : []),
    ...(mod('droit_image') ? [['Droit à l\'image', (j) => libelleDroitImage(j.droit_image)], ['Droit à l\'image choisi le', (j) => (j.droit_image_le ? fmtDateCourte(j.droit_image_le) : '')]] : []),
  ];
  return [cols.map(([t]) => t), ...joueurs.map((j) => cols.map(([, f]) => f(j)))];
}

// Boutons de double validation (référent puis ORGA+) pour un objet (fiche ou BG)
function boutonsValidationHtml(obj, jeSuisReferent, attr) {
  const b = [];
  if (jeSuisReferent) {
    b.push(obj.valide_referent_le
      ? `<button type="button" class="lien" ${attr}="referent" data-oui="0">Retirer ma validation (référent)</button>`
      : `<button type="button" class="bouton bouton-petit" ${attr}="referent" data-oui="1">✔ Valider (ORGA référent)</button>`);
  }
  if (estMjPlus()) {
    b.push(obj.valide_mjplus_le
      ? `<button type="button" class="lien" ${attr}="mjplus" data-oui="0">Retirer la validation ORGA+</button>`
      : `<button type="button" class="bouton bouton-petit" ${attr}="mjplus" data-oui="1">✔ Valider (ORGA+)</button>`);
  }
  return b.join(' ');
}

async function vueFicheJoueur(id) {
  const [p, perso, bgs, secret, regles, referents, orgas, groupes, appartenances] = await Promise.all([
    api.getProfile(id), api.getPersonnage(id), api.listBg(id), api.getSecret(id), chargerReglesCompetences(),
    api.listReferents(), api.listOrganisateurs(), groupesDuGn(), mod('groupes') ? api.listGroupeMembres().catch(() => []) : [],
  ]);
  const sesGroupes = groupes.filter((g) => appartenances.some((m) => m.groupe_id === g.id && m.user_id === id));
  if (!p) {
    vue.innerHTML = '<p class="vide">Ce joueur n\'existe pas ou vous n\'en êtes pas ORGA référent.</p><p><a href="#joueurs">← Retour</a></p>';
    return;
  }
  const plus = estMjPlus();
  const voirInfos = aDroit('inscriptions') && p.infos_visibles;
  const photo = (await api.photoUrls([p]))[p.id];
  const refIds = referents.filter((r) => r.joueur_id === id).map((r) => r.mj_id);
  const refs = refIds.map((rid) => orgas.find((o) => o.id === rid)).filter(Boolean);
  const jeSuisReferent = refIds.includes(moi().id);
  const total = totalPoints(perso, regles.comps);
  const depasse = total > regles.budget;
  const estPnj = p.role === 'pnj';
  const fichePnj = estPnj ? await api.getFichePnj(id) : null;
  const suivi = outils.suiviDe(id, p.role, await outils.chargerSuivi());
  // lot R : où en est ce participant avec la charte en cours
  const [charte, acceptations] = mod('securite') && ['joueur', 'pnj'].includes(p.role)
    ? await Promise.all([api.getCharte().catch(() => null), api.acceptationsCharte().catch(() => [])]) : [null, []];
  const saCharte = charte ? etatCharteDe(acceptations.find((a) => a.user_id === id), charte) : null;
  if (ficheDePnj !== estPnj) { ficheDePnj = estPnj; dessinerMenu('joueur'); }
  const materielHtml = await outils.materielCarteHtml(p, perso).catch(() => '');

  vue.innerHTML = `
    <p>${estPnj ? '<a href="#pnjs">← Tous les PNJ</a>' : `<a href="#joueurs">← ${aDroit('tous_joueurs') ? 'Tous les joueurs' : 'Mes joueurs'}</a>`}</p>
    <h1 class="titre-avatar">${avatarHtml(photo, nomComplet(p), 'moyen')} ${esc(nomComplet(p))} ${badgeRole(p.role)}</h1>
    <p class="aide">${voirInfos ? esc(p.email) + ' · ' : ''}inscrit le ${esc(fmtDateCourte(p.created_at))}</p>

    ${p.role === 'joueur' || p.role === 'pnj' ? `
    <section class="carte">
      <h2>ORGA référents</h2>
      ${plus ? `<form id="form-referents" class="formulaire">
        <div class="cases">${orgas.map((o) => `<label class="case"><input type="checkbox" name="ref" value="${esc(o.id)}"${refIds.includes(o.id) ? ' checked' : ''}> ${esc(nomComplet(o))} ${badgeRole(o.role)}</label>`).join('')}</div>
        <div class="actions"><button class="bouton bouton-secondaire" type="submit">Enregistrer les ORGA référents</button></div>
      </form>` : `<p>${nomsReferents(refs)}</p>`}
    </section>` : ''}

    ${['joueur', 'pnj'].includes(p.role) ? `<section class="carte">
      <h2>Suivi</h2>
      <ul class="liste-simple">
        ${groupes.length ? `<li><a href="#groupes">Groupes et factions</a> : ${sesGroupes.length ? sesGroupes.map(pastilleGroupeHtml).join(' ') : '<span class="vide">aucun</span>'}</li>` : ''}
        ${mod('securite') ? `<li>${accesVue('charte') ? '<a href="#charte">Charte</a>' : 'Charte'} : ${charte ? `${badgeCharte(saCharte, charte)} <small class="aide">${saCharte.etat === 'ok' ? `version ${charte.version}, le ${esc(fmtDateCourte(saCharte.le))}`
    : saCharte.etat === 'ancienne' ? `a accepté la version ${saCharte.version} le ${esc(fmtDateCourte(saCharte.le))} ; la version ${charte.version} est en cours` : `version ${charte.version} en cours`}</small>` : '<span class="vide">le GN n\'a pas publié de charte</span>'}</li>` : ''}
        ${mod('droit_image') ? `<li>Droit à l'image : ${badgeDroitImage(p.droit_image)}${p.droit_image_le ? ` <small class="aide">depuis le ${esc(fmtDateCourte(p.droit_image_le))}</small>` : ''}</li>` : ''}
        ${'paiement' in suivi ? `<li><a href="#paiements">Paiement</a> : ${outils.badgePaiement(suivi.paiement)} ${esc(outils.euros(suivi.paiement.paye))} payé${suivi.paiement.du != null ? ` sur ${esc(outils.euros(suivi.paiement.du))}` : ''}</li>` : ''}
        ${'logistique' in suivi ? `<li><a href="#logistique">Logistique</a> : ${suivi.logistique ? `${esc(outils.texteLogistique(suivi.logistique))}${(suivi.logistique.repas || []).length ? ` · ${suivi.logistique.repas.length} repas` : ''}${suivi.logistique.remarques ? `<br><small>${esc(suivi.logistique.remarques)}</small>` : ''}` : '<span class="vide">pas encore remplie</span>'}</li>` : ''}
        ${'nbLiens' in suivi && !estPnj ? `<li><a href="#liens">Liens entre persos</a> : ${suivi.nbLiens}</li>` : ''}
        ${'trombi' in suivi ? `<li>Trombinoscope : ${suivi.trombi ? 'apparaît (accord donné)' : 'n\'apparaît pas'}</li>` : ''}
      </ul>
    </section>` : ''}
    ${materielHtml}

    ${voirInfos ? `<section class="carte">
      <h2>Inscription et infos personnelles
        ${p.inscription_valide_le ? '<span class="badge badge-valide">Validée ✔</span>' : '<span class="badge badge-soumis">À valider</span>'}
        ${p.liste_attente ? '<span class="badge badge-attente">Liste d\'attente</span>' : ''}</h2>
      ${p.liste_attente ? '<p class="aide">Cette personne s\'est inscrite alors qu\'il n\'y avait plus de place. Valider son inscription lui donne une place (voir la <a href="#attente">liste d\'attente</a>).</p>' : ''}
      ${p.remarques_gn ? `<p class="encart encart-discret"><strong>Remarques du joueur pour ce GN :</strong> ${esc(p.remarques_gn)}</p>` : ''}
      <form id="form-profil" class="formulaire grille">
        ${champsProfilHtml(p)}
        <div class="actions pleine">
          ${p.inscription_valide_le
    ? '<button type="button" class="lien" id="devalider-inscription">Retirer la validation</button>'
    : `<button type="button" class="bouton bouton-secondaire" id="valider-inscription"${profilComplet(p) ? '' : ' disabled title="Profil incomplet"'}>✔ Valider l'inscription</button>`}
          <button class="bouton" type="submit">Enregistrer le profil</button>
        </div>
      </form>
    </section>` : '<p class="encart encart-discret">Les coordonnées et infos personnelles de ce joueur sont réservées aux ORGA+ et aux ORGA chargés des inscriptions.</p>'}

    ${estPnj ? `
    <section class="carte">
      <h2>Fiche PNJ ${fichePnj ? `<small class="aide">mise à jour le ${esc(fmtDateCourte(fichePnj.updated_at))}</small>` : '<span class="badge badge-brouillon">Pas encore remplie</span>'}</h2>
      <form id="form-fiche-pnj" class="formulaire grille">
        ${champsHtml(champsFichePnj(gnCourant), (cle) => fichePnj?.champs?.[cle], { orga: true, prefixe: 'fp' })}
        <div class="actions pleine"><button class="bouton" type="submit">Enregistrer la fiche PNJ</button></div>
      </form>
    </section>` : ''}

    ${p.role === 'joueur' ? `
    <section class="carte">
      <h2>Fiche de personnage ${badgeStatut(perso?.statut)} ${perso?.vivant === false ? '<span class="badge badge-mort">☠ Mort</span>' : ''}</h2>
      ${perso?.importe_de ? '<p class="aide">Personnage repris du GN précédent.</p>' : ''}
      ${perso ? '<p class="boutons-pdf"><button type="button" class="bouton bouton-secondaire bouton-petit" data-pdf="">📄 Fiche en PDF</button> <button type="button" class="bouton bouton-secondaire bouton-petit" data-pdf="secrets">📄 PDF avec la fiche secrète ORGA</button></p>' : ''}
      ${perso && perso.statut !== 'brouillon' ? `<div class="bandeau-validation">${etatValidations(perso)}
        <span>${boutonsValidationHtml(perso, jeSuisReferent, 'data-valider-perso')}
        ${verrouillee(perso) ? '<button type="button" class="lien" id="deverrouiller">🔓 Déverrouiller (retire les deux validations)</button>' : ''}</span></div>
        <p class="aide">« Fiche PJ validée » = validée par un ORGA référent ET par un ORGA+. Dès la première validation, la fiche est verrouillée pour le joueur.</p>` : ''}
      ${perso ? '' : '<p class="aide">Ce joueur n\'a pas encore créé sa fiche. Vous pouvez déjà lui attribuer un archétype.</p>'}
      ${perso?.statut === 'brouillon' ? '<p class="aide">Fiche en brouillon : le joueur ne l\'a pas encore envoyée.</p>' : ''}
      ${depasse && mod('competences') ? `<div class="encart encart-erreur">⚠ Dépassement de points : ${total} sur ${regles.budget}.${secret?.note_points ? ` Note : ${esc(secret.note_points)}` : ' Aucune note de justification.'}</div>` : ''}
      <form id="form-perso" class="formulaire">
        <div class="formulaire grille">
          ${champsPersoHtml(gnCourant, perso, { orga: true })}
          <div class="champ"><label for="p-vivant">Le personnage est…</label>
            <select id="p-vivant" name="vivant"><option value="oui"${perso?.vivant !== false ? ' selected' : ''}>Vivant</option><option value="non"${perso?.vivant === false ? ' selected' : ''}>Mort</option></select>
            <small>Un perso mort ne pourra pas être repris dans une suite de ce GN.</small></div>
          <div class="champ"><label for="p-arch">Archétype (attribué par les ORGA)</label>
            <select id="p-arch" name="archetype_id"><option value="">— Aucun —</option>
            ${regles.archetypes.map((a) => `<option value="${esc(a.id)}"${perso?.archetype_id === a.id ? ' selected' : ''}>${esc(a.nom)}</option>`).join('')}</select></div>
          <div class="champ pleine"><label for="p-com">Message des ORGA au joueur (visible par le joueur)</label><textarea data-md id="p-com" name="commentaire_mj" rows="3">${esc(perso?.commentaire_mj)}</textarea></div>
        </div>
        <div${mod('competences') ? '' : ' hidden'}>
        <h3>Compétences</h3>
        ${plus ? '<p class="aide">En tant que ORGA+, vous pouvez dépasser le budget de points : une note de justification sera alors demandée et signalée aux ORGA.</p>' : ''}
        <div id="zone-competences"></div>
        </div>
        <div class="champ" id="zone-note" hidden>
          <label for="p-note">Note de dépassement (obligatoire, visible par les ORGA uniquement)</label>
          <textarea id="p-note" rows="2">${esc(secret?.note_points)}</textarea>
        </div>
        <div class="actions"><button class="bouton" type="submit">Enregistrer la fiche</button></div>
      </form>
    </section>

    <section class="carte carte-secrete">
      <h2>Fiche secrète ORGA</h2>
      <p class="aide">Invisible pour le joueur.</p>
      <form id="form-secret" class="formulaire grille">
        <div class="champ pleine"><label for="s-traits">Secrets du personnage (ce que le joueur ignore)</label><textarea id="s-traits" name="traits_secrets" rows="3">${esc(secret?.traits_secrets)}</textarea></div>
        <div class="champ pleine"><label for="s-notes">Notes des ORGA</label><textarea id="s-notes" name="notes" rows="3">${esc(secret?.notes)}</textarea></div>
        <div class="actions pleine"><button class="bouton" type="submit">Enregistrer la fiche secrète</button></div>
      </form>
    </section>

    <section class="carte"${mod('bg') ? '' : ' hidden'}>
      <h2>BG du joueur</h2>
      <p class="aide">Le joueur ne voit un BG qu'après sa double validation (ORGA référent + ORGA+).</p>
      <ul class="liste-fichiers" id="liste-bg">${bgs.length ? bgs.map((b, i) => `
        <li><div><strong>${esc(b.nom)}</strong><p>${esc(fmtDateCourte(b.created_at))} · ${etatValidations(b)}
          ${b.valide_referent_le && b.valide_mjplus_le ? '<span class="badge badge-valide">visible par le joueur</span>' : ''}</p>
          <p class="boutons-validation" data-bg="${i}">${boutonsValidationHtml(b, jeSuisReferent, 'data-valider-bg')}</p></div>
        ${boutonsFichierHtml(i, b.nom, { supprimer: aDroit('suppression') })}</li>`).join('') : '<li class="vide">Aucun BG déposé.</li>'}</ul>
      <form id="form-bg" class="formulaire en-ligne">
        <label for="bg-fichier">Déposer un BG (PDF, Word…)</label>
        <input id="bg-fichier" name="fichier" type="file" required>
        <button class="bouton" type="submit">Déposer</button>
      </form>
    </section>` : ''}

    ${estSuperAdmin() ? `<p><a href="#comptes/${encodeURIComponent(p.email || nomComplet(p))}">Gérer ce compte dans l'administration (rôle, suppression…)</a></p>` : ''}
    ${aDroit('inscriptions') && ['joueur', 'pnj'].includes(p.role) && gnCourant?.statut !== 'archive' && p.id !== moi().id ? `<details class="carte zone-danger">
      <summary><h2>Retirer du GN</h2></summary>
      <form id="form-retrait" class="formulaire">
        <p class="aide">${esc(nomComplet(p))} ne sera plus inscrit(e) à ${esc(gnCourant.nom)} et recevra un e-mail avec le motif. Ses groupes, ses ORGA référents et ses documents envoyés sont retirés ; ses rôles Discord du GN aussi. Le retrait est noté au journal.</p>
        <div class="champ"><label for="r-motif">Motif (envoyé à la personne)</label><textarea id="r-motif" name="motif" rows="3" required maxlength="1000" placeholder="Ex. : inscription non finalisée malgré nos relances, paiement non reçu…"></textarea></div>
        <fieldset class="champ"><legend>Sa fiche de perso et son BG</legend>
          <label class="case"><input type="radio" name="fiche" value="garder" checked> Les garder (retrouvés s'il ou elle se réinscrit)</label>
          <label class="case"><input type="radio" name="fiche" value="effacer"> Les effacer définitivement (fiche, BG, fiche secrète, fiche PNJ)</label>
        </fieldset>
        <div class="actions"><button class="bouton bouton-danger" type="submit">Retirer ${esc(nomComplet(p))} du GN</button></div>
      </form>
    </details>` : ''}`;

  const recharger = () => vueFicheJoueur(id);
  const formRetrait = document.getElementById('form-retrait');
  if (formRetrait) {
    formRetrait.onsubmit = (e) => {
      e.preventDefault();
      const motif = formRetrait.motif.value.trim();
      const effacer = formRetrait.fiche.value === 'effacer';
      if (!motif) { toast('Indiquez le motif du retrait.', 'erreur'); return; }
      if (!confirm(`Retirer ${nomComplet(p)} de ${gnCourant.nom} ?${effacer ? '\n\nSa fiche de perso et son BG seront effacés définitivement.' : ''}\n\nUn e-mail lui sera envoyé avec le motif.`)) return;
      action(e.submitter, async () => {
        const r = await api.retirerDuGn(id, motif, effacer);
        location.hash = estPnj ? 'pnjs' : 'joueurs';
        toast(r?.liste_attente ? `${nomComplet(p)} a été retiré(e) du GN. Une place se libère : ${r.liste_attente} personne(s) en liste d'attente.` : `${nomComplet(p)} a été retiré(e) du GN.`);
      });
    };
  }
  const formPnj = document.getElementById('form-fiche-pnj');
  if (formPnj) {
    formPnj.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, async () => { await api.saveFichePnj(id, lireChamps(formPnj, fichePnj?.champs)); await recharger(); }, 'Fiche PNJ enregistrée.');
    };
  }

  const formRef = document.getElementById('form-referents');
  if (formRef) {
    formRef.onsubmit = (e) => {
      e.preventDefault();
      const ids = [...formRef.querySelectorAll('[name=ref]:checked')].map((x) => x.value);
      action(e.submitter, async () => { await api.setReferents(id, ids); await recharger(); }, 'ORGA référents enregistrés.');
    };
  }

  const formProfil = document.getElementById('form-profil');
  if (formProfil) {
    formProfil.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, () => api.saveProfile(id, lireFormulaire(formProfil)), 'Profil enregistré.');
    };
    const v = document.getElementById('valider-inscription');
    if (v) v.onclick = () => action(v, async () => { await api.validerInscription(id, true); await recharger(); }, 'Inscription validée.');
    const dv = document.getElementById('devalider-inscription');
    if (dv) dv.onclick = () => action(dv, async () => { await api.validerInscription(id, false); await recharger(); }, 'Validation retirée.');
  }

  vue.querySelectorAll('[data-valider-perso]').forEach((b) => {
    b.onclick = () => action(b, async () => {
      await api.validerPerso(id, b.dataset.validerPerso, b.dataset.oui === '1');
      await recharger();
    }, b.dataset.oui === '1' ? 'Validation enregistrée.' : 'Validation retirée.');
  });
  const dever = document.getElementById('deverrouiller');
  if (dever) {
    dever.onclick = () => {
      if (!confirm('Déverrouiller la fiche ? Les deux validations seront retirées et le joueur pourra la modifier.')) return;
      action(dever, async () => { await api.deverrouillerPerso(id); await recharger(); }, 'Fiche déverrouillée.');
    };
  }

  const formPerso = document.getElementById('form-perso');
  if (formPerso) {
    const zone = document.getElementById('zone-competences');
    const zoneNote = document.getElementById('zone-note');
    let choisies = new Set(perso?.competences || []);
    const majNote = () => {
      const t = [...zone.querySelectorAll('[data-comp]:checked')].reduce((x, c) => x + Number(c.dataset.cout), 0);
      zoneNote.hidden = !(plus && t > regles.budget);
    };
    // Un ORGA ne peut pas dépasser le budget ; un ORGA+ si, avec une note
    const dessinerComp = () => {
      rendreCompetences(zone, regles, formPerso.archetype_id.value || null, choisies, { limiter: !plus });
      zone.querySelectorAll('[data-comp]').forEach((x) => x.addEventListener('change', majNote));
      majNote();
    };
    dessinerComp();
    formPerso.archetype_id.onchange = () => { choisies = new Set(competencesCochees(zone)); dessinerComp(); };
    formPerso.onsubmit = (e) => {
      e.preventDefault();
      const d = { ...donneesPerso(formPerso, perso), competences: competencesCochees(zone) };
      const t = totalPoints(d, regles.comps);
      const note = document.getElementById('p-note').value.trim();
      if (t > regles.budget && !note) {
        toast('Dépassement de points : écrivez une note de justification.', 'erreur');
        document.getElementById('p-note').focus();
        return;
      }
      action(e.submitter, async () => {
        await api.savePersonnage(id, d);
        if (t > regles.budget || secret?.note_points) await api.saveSecret(id, { note_points: t > regles.budget ? note : null });
        await recharger();
      }, t > regles.budget ? `Fiche enregistrée avec un dépassement (${t}/${regles.budget} pts), signalé aux ORGA.` : 'Fiche enregistrée.');
    };
  }

  vue.querySelectorAll('[data-pdf]').forEach((b) => {
    b.onclick = () => action(b, () => outils.imprimerFiches([id], { secrets: b.dataset.pdf === 'secrets' }));
  });
  const formSecret = document.getElementById('form-secret');
  if (formSecret) {
    formSecret.onsubmit = (e) => {
      e.preventDefault();
      const d = lireFormulaire(formSecret);
      action(e.submitter, () => api.saveSecret(id, d), 'Fiche secrète enregistrée.');
    };
  }

  const formBg = document.getElementById('form-bg');
  if (formBg) {
    formBg.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, async () => {
        await api.uploadBg(id, formBg.fichier.files[0]);
        await recharger();
      }, 'BG déposé. Il sera visible par le joueur après validation par son ORGA référent et un ORGA+.');
    };
    brancherBoutonsFichier(document.getElementById('liste-bg'), bgs, api.bgUrl);
    vue.querySelectorAll('[data-valider-bg]').forEach((b) => {
      const item = bgs[b.closest('[data-bg]').dataset.bg];
      b.onclick = () => action(b, async () => {
        await api.validerBg(item, b.dataset.validerBg, b.dataset.oui === '1');
        await recharger();
      }, b.dataset.oui === '1' ? 'Validation du BG enregistrée.' : 'Validation retirée.');
    });
    brancherSuppressions(vue, '#liste-bg [data-suppr]', {
      trouver: (i) => bgs[i], question: (item) => `Supprimer « ${item.nom} » ?`,
      supprimer: api.deleteBg, recharger, message: 'BG supprimé.',
    });
  }
}

const CIBLES_LETTRE_GN = { tous: 'tous les inscrits (joueurs, PNJ, liste d\'attente, orgas)', joueurs: 'les joueurs', pnj: 'les PNJ', attente: 'la liste d\'attente', orgas: 'l\'équipe orga' };
async function vueAnnonces() {
  const [annonces, lettres, groupes] = await Promise.all([api.listAnnonces(), aDroit('annonces') ? api.listLettres({ gn: gnCourant.id }).catch(() => []) : [], groupesDuGn()]);
  // lettre d'une annonce ciblée : « groupes:<id>,<id>… »
  const libelleCible = (c) => (c?.startsWith('groupes:')
    ? `les groupes ${c.slice(8).split(',').map((id) => groupes.find((g) => g.id === id)?.nom || '(supprimé)').join(', ')}`
    : CIBLES_LETTRE_GN[c] || c);
  vue.innerHTML = `
    <h1>Annonces aux joueurs</h1>
    ${aDroit('annonces') ? '' : '<p class="aide">Seuls les ORGA+ (et les ORGA à qui ils l\'ont confié) peuvent publier ou supprimer une annonce.</p>'}
    <form id="form-annonce" class="formulaire carte"${aDroit('annonces') ? '' : ' hidden'}>
      <div class="champ"><label for="a-titre">Titre</label><input id="a-titre" name="titre" required></div>
      <div class="champ"><label for="a-contenu">Message</label><textarea data-md id="a-contenu" name="contenu" rows="5" required></textarea></div>
      ${champCibleHtml(groupes, 'a')}
      <div class="grille-2">
        <div class="champ"><label for="a-quand">Publier</label>
          <select id="a-quand" name="quand"><option value="">Maintenant</option><option value="plus-tard">Plus tard, à la date choisie</option></select></div>
        <div class="champ" id="a-date-champ" hidden><label for="a-date">Le</label><input id="a-date" name="publie_le" type="datetime-local">
          <small class="aide">L'annonce (et son e-mail) partent à cette heure-là, à 15 minutes près. Jusque-là, seuls les orgas la voient.</small></div>
      </div>
      <div class="champ"><label for="a-mail">Envoyer aussi par e-mail</label>
        <select id="a-mail" name="cible"></select>
        <small class="aide" id="a-mail-nb">Les personnes qui ont refusé les lettres des GN dans leur profil ne reçoivent pas l'e-mail.</small></div>
      <div class="actions"><button class="bouton" type="submit">Publier</button></div>
    </form>
    ${lettres.length ? `<details class="carte"><summary><strong>Annonces envoyées par e-mail</strong> <span class="aide">(${lettres.length})</span></summary>
      <ul class="liste-simple">${lettres.map((l) => `<li>${esc(fmtDateCourte(l.created_at))} · <strong>${esc(l.sujet)}</strong> · ${esc(libelleCible(l.cible))} · ${l.nb} e-mail(s)</li>`).join('')}</ul></details>` : ''}
    <h2>Annonces publiées</h2>
    ${listeAnnoncesHtml(annonces, aDroit('annonces'), groupes)}`;
  const form = document.getElementById('form-annonce');
  const nbMail = document.getElementById('a-mail-nb');
  const aideMail = nbMail.textContent;
  // destinataires de l'e-mail : ceux de l'annonce (tout le GN, ou les membres des groupes choisis)
  const cibleMail = () => (form.cible.value === 'groupes' ? `groupes:${(lireCible(form, 'a') || []).join(',')}` : form.cible.value);
  const majNbMail = async () => {
    const c = cibleMail();
    if (!c || c === 'groupes:') { nbMail.textContent = aideMail; return; }
    const n = await api.nbDestinatairesLettre({ gn: gnCourant.id, cible: c }).catch(() => null);
    nbMail.textContent = n == null ? aideMail : `${n} personne(s) recevront l'e-mail. ${aideMail}`;
  };
  const optionsMail = (pourGroupes) => {
    form.cible.innerHTML = `<option value="">Non, seulement dans l'espace du GN</option>${pourGroupes
      ? '<option value="groupes">Oui : les membres des groupes choisis</option>'
      : Object.entries(CIBLES_LETTRE_GN).map(([k, l]) => `<option value="${k}">Oui : ${esc(l)}</option>`).join('')}`;
  };
  optionsMail(false);
  brancherCible(form, 'a', (c) => {
    const avant = form.cible.value;
    optionsMail(!!c);
    if (avant && [...form.cible.options].some((o) => o.value === avant)) form.cible.value = avant;
    majNbMail();
  });
  form.cible.onchange = majNbMail;
  // lot X : annonce programmée
  const champDate = document.getElementById('a-date-champ');
  form.quand.onchange = () => {
    champDate.hidden = !form.quand.value;
    form.publie_le.required = !!form.quand.value;
    if (form.quand.value && !form.publie_le.value) {
      const demain = new Date(Date.now() + 86400000);
      demain.setHours(9, 0, 0, 0);
      form.publie_le.value = new Date(demain - demain.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    }
    form.querySelector('[type=submit]').textContent = form.quand.value ? 'Programmer' : 'Publier';
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const { titre, contenu } = lireFormulaire(form);
    const plusTard = form.quand.value ? new Date(form.publie_le.value) : null;
    if (plusTard && (Number.isNaN(plusTard.getTime()) || plusTard <= new Date())) { toast('Choisissez une date et une heure à venir.', 'erreur'); return; }
    const groupesVises = lireCible(form, 'a');
    if (groupesVises && !groupesVises.length) { toast('Cochez au moins un groupe, ou choisissez « Tout le GN ».', 'erreur'); return; }
    const cible = cibleMail();
    if (cible && !plusTard && !confirm('Publier cette annonce et l\'envoyer aussi par e-mail ? Un e-mail envoyé ne peut pas être rattrapé.')) return;
    action(e.submitter, async () => {
      if (plusTard) {
        await api.createAnnonce({ titre, contenu, cible_groupes: groupesVises, publie_le: plusTard.toISOString(), email_cible: cible || null });
        toast(`Annonce programmée pour le ${fmtDateHeure(plusTard.toISOString())}${cible ? ', avec son e-mail' : ''}.`);
        await vueAnnonces();
        return;
      }
      await api.createAnnonce({ titre, contenu, cible_groupes: groupesVises });
      if (cible) {
        const n = await api.envoyerLettre({ gn: gnCourant.id, cible, sujet: titre, corps: contenu });
        toast(`Annonce publiée et envoyée à ${n} personne(s).`);
      } else toast('Annonce publiée.');
      await vueAnnonces();
    });
  };
  brancherSuppressions(vue, '[data-suppr]', {
    trouver: (id) => id, question: (id) => (annonces.find((a) => a.id === id && (a.publie_le || '') > new Date().toISOString()) ? 'Annuler cette annonce programmée ? Elle ne sera pas publiée.' : 'Supprimer cette annonce ?'),
    supprimer: api.deleteAnnonce, recharger: vueAnnonces, message: 'Annonce supprimée.',
  });
}

const CATEGORIES_MJ = ['BG joueurs', 'Lore', 'Logistique', 'Scénario', 'Règles', 'Autre'];

async function vueFichiersMj(categorieChoisie) {
  const fichiers = await api.listMjFichiers();
  const cat = categorieChoisie && CATEGORIES_MJ.includes(categorieChoisie) ? categorieChoisie : null;
  const liste = cat ? fichiers.filter((f) => f.categorie === cat) : fichiers;
  vue.innerHTML = `
    <h1>Documents internes</h1>
    <p class="aide">Vos documents de travail (lore, logistique, BG en cours…). Seuls les ORGA y ont accès.</p>
    <div class="filtres">
      <a href="#fichiers-mj" class="${!cat ? 'actif' : ''}">Tout (${fichiers.length})</a>
      ${CATEGORIES_MJ.map((c) => `<a href="#fichiers-mj/${encodeURIComponent(c)}" class="${cat === c ? 'actif' : ''}">${esc(c)} (${fichiers.filter((f) => f.categorie === c).length})</a>`).join('')}
    </div>
    <ul class="liste-fichiers">${liste.length ? liste.map((f, i) => `
      <li><div><strong>${esc(f.titre)}</strong> <span class="badge">${esc(f.categorie)}</span>
        ${f.description ? `<p>${esc(f.description)}</p>` : ''}
        <p class="aide">${esc(f.nom)} · ${esc(fmtDateCourte(f.created_at))}${f.auteur ? ' · ' + esc(f.auteur) : ''}</p></div>
      ${boutonsFichierHtml(i, f.nom, { supprimer: aDroit('suppression') })}</li>`).join('') : '<li class="vide">Aucun document ici.</li>'}</ul>
    <form id="form-mj" class="formulaire grille carte">
      <h2 class="pleine">Ajouter un document</h2>
      <div class="champ"><label for="m-titre">Titre</label><input id="m-titre" name="titre" required></div>
      <div class="champ"><label for="m-cat">Catégorie</label><select id="m-cat" name="categorie">${CATEGORIES_MJ.map((c) => `<option${c === cat ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
      <div class="champ pleine"><label for="m-desc">Description (facultatif)</label><input id="m-desc" name="description"></div>
      <div class="champ pleine"><label for="m-fichier">Fichier</label><input id="m-fichier" name="fichier" type="file" required></div>
      <div class="actions pleine"><button class="bouton" type="submit">Ajouter</button></div>
    </form>`;
  const form = document.getElementById('form-mj');
  form.onsubmit = (e) => {
    e.preventDefault();
    action(e.submitter, async () => {
      await api.uploadMjFichier({ ...lireFormulaire(form), auteur: nomComplet(moi()), file: form.fichier.files[0] });
      await vueFichiersMj(cat);
    }, 'Document ajouté.');
  };
  brancherBoutonsFichier(vue, liste, api.mjFichierUrl);
  brancherSuppressions(vue, '[data-suppr]', {
    trouver: (i) => liste[i], question: (item) => `Supprimer « ${item.titre} » ?`,
    supprimer: api.deleteMjFichier, recharger: () => vueFichiersMj(cat), message: 'Document supprimé.',
  });
}

async function vueDocuments() {
  const [docs, groupes] = await Promise.all([api.listDocuments(), groupesDuGn()]);
  vue.innerHTML = `
    <h1>Documents publics</h1>
    <p class="aide">Ces documents sont visibles par tout le monde sur la page publique du GN (règles, guide du joueur…).${groupes.length ? ' Un document réservé à des groupes ou factions n\'est pas public : seuls leurs membres (dans « Mes groupes ») et l\'équipe orga le voient.' : ''}</p>
    <ul class="liste-fichiers">${docs.length ? docs.map((d, i) => `
      <li><div><strong>${esc(d.titre)}</strong> ${cibleHtml(d, groupes)}${d.description ? `<p>${esc(d.description)}</p>` : ''}<p class="aide">${esc(d.nom)}</p></div>
      ${boutonsFichierHtml(i, d.nom, { supprimer: aDroit('suppression') })}</li>`).join('') : '<li class="vide">Aucun document.</li>'}</ul>
    <form id="form-doc" class="formulaire grille carte">
      <h2 class="pleine">Publier un document</h2>
      <div class="champ"><label for="d-titre">Titre</label><input id="d-titre" name="titre" required></div>
      <div class="champ"><label for="d-desc">Description (facultatif)</label><input id="d-desc" name="description"></div>
      <div class="champ pleine"><label for="d-fichier">Fichier</label><input id="d-fichier" name="fichier" type="file" required></div>
      ${champCibleHtml(groupes, 'd')}
      <div class="actions pleine"><button class="bouton" type="submit">Publier</button></div>
    </form>`;
  const form = document.getElementById('form-doc');
  brancherCible(form, 'd');
  form.onsubmit = (e) => {
    e.preventDefault();
    const cible = lireCible(form, 'd');
    if (cible && !cible.length) { toast('Cochez au moins un groupe, ou choisissez « Tout le GN ».', 'erreur'); return; }
    const { titre, description } = lireFormulaire(form);
    action(e.submitter, async () => {
      await api.uploadDocument({ titre, description, file: form.fichier.files[0], cible_groupes: cible });
      await vueDocuments();
    }, 'Document publié.');
  };
  brancherBoutonsFichier(vue, docs, api.documentUrl);
  brancherSuppressions(vue, '[data-suppr]', {
    trouver: (i) => docs[i], question: (item) => `Supprimer « ${item.titre} »${item.cible_groupes ? '' : ' du site'} ?`,
    supprimer: api.deleteDocument, recharger: vueDocuments, message: 'Document supprimé.',
  });
}

// Onglets dans une page : [data-onglet] montre les blocs dont data-panneau contient son nom.
// L'onglet choisi est retenu (par page) si la page se redessine.
const ongletsRetenus = {};
function ongletsHtml(page, onglets) {
  const actif = onglets.some(([k]) => k === ongletsRetenus[page]) ? ongletsRetenus[page] : onglets[0][0];
  return `<div class="onglets onglets-page" role="tablist" data-page="${esc(page)}">${onglets.map(([k, libelle]) => `<button type="button" role="tab" data-onglet="${esc(k)}"${k === actif ? ' class="actif" aria-selected="true"' : ' aria-selected="false"'}>${esc(libelle)}</button>`).join('')}</div>`;
}
function brancherOnglets(racine = vue) {
  const barre = racine.querySelector('.onglets-page');
  if (!barre) return;
  const montrer = (nom) => {
    ongletsRetenus[barre.dataset.page] = nom;
    barre.querySelectorAll('[data-onglet]').forEach((b) => { const ok = b.dataset.onglet === nom; b.classList.toggle('actif', ok); b.setAttribute('aria-selected', ok); });
    racine.querySelectorAll('[data-panneau]').forEach((el) => { el.hidden = !el.dataset.panneau.split(' ').includes(nom); });
  };
  barre.querySelectorAll('[data-onglet]').forEach((b) => { b.onclick = () => montrer(b.dataset.onglet); });
  // un champ obligatoire vide dans un onglet caché : on ouvre son onglet
  // (écouté sur chaque formulaire, redessiné avec la page : rien ne s'accumule sur « vue », qui reste en place)
  racine.querySelectorAll('form').forEach((f) => f.addEventListener('invalid', (e) => {
    const p = e.target.closest('.panneau');
    if (p && p.hidden) montrer(p.dataset.panneau.split(' ')[0]);
  }, true));
  montrer(barre.querySelector('.actif').dataset.onglet);
}

// Réglages du bot Discord d'un GN (ORGA+) : connexion du serveur, salons, rôles par groupe, mentions
async function dessinerBotDiscord(discord, ev) {
  const zone = document.getElementById('zone-bot-discord');
  if (!zone) return;
  const actif = modulesActifs(ev).discord;
  if (!discord?.guild_id) {
    zone.innerHTML = `
      <p>Le bot donne tout seul les rôles <strong>Joueur</strong>, <strong>PNJ</strong> et <strong>Orga</strong> (et un rôle par groupe ou faction si vous le voulez) aux inscrits qui ont lié leur compte Discord, relaie vos annonces et rappelle les tâches 3 jours avant l'échéance. Il ne lit jamais les messages.</p>
      <p class="aide">Il faut être administrateur (ou « Gérer le serveur ») du Discord du GN. Connecter le serveur active le module « Bot Discord ».</p>
      <p><button type="button" class="bouton" id="bot-connecter">Connecter le Discord du GN</button></p>`;
    document.getElementById('bot-connecter').onclick = (e) => action(e.target, async () => { location.href = await api.discordLien('gn', ev.id); });
    return;
  }
  const groupes = mod('groupes') ? await api.listGroupes().catch(() => []) : [];
  let salons = [];
  let absent = false;
  try { ({ salons = [], absent = false } = await api.discordSalons(ev.id)); } catch (e) { absent = true; }
  if (!zone.isConnected) return; // page quittée pendant le chargement
  const options = (choisi) => `<option value="">— aucun</option>${salons.map((s) => `<option value="${esc(s.id)}"${s.id === choisi ? ' selected' : ''}>#${esc(s.nom)}${s.categorie ? ` (${esc(s.categorie)})` : ''}</option>`).join('')}`;
  zone.innerHTML = `
    ${actif ? '' : '<p class="encart encart-attention">Le module « Bot Discord » est désactivé (onglet Apparence et modules) : le bot ne fait rien pour ce GN.</p>'}
    ${absent ? '<p class="encart encart-erreur">Le bot n\'a plus accès à ce serveur (il en a été retiré ?). Reconnectez-le.</p>' : ''}
    <p>Serveur connecté : <strong>${esc(discord.guild_nom || discord.guild_id)}</strong>${discord.relie_le ? ` <span class="aide">depuis le ${esc(fmtDateCourte(discord.relie_le))}</span>` : ''}</p>
    <form id="form-bot" class="formulaire grille">
      <div class="champ"><label for="bot-annonces">Salon des annonces</label><select id="bot-annonces" name="salon_annonces">${options(discord.salon_annonces)}</select>
        <small>Chaque annonce pour tout le GN y est postée à son heure de publication (pas celles réservées à des groupes).</small></div>
      <div class="champ"><label for="bot-rappels">Salon des rappels</label><select id="bot-rappels" name="salon_rappels">${options(discord.salon_rappels)}</select>
        <small>Chaque matin, les tâches dont l'échéance est dans 3 jours.</small></div>
      <div class="champ"><label for="bot-accueil">Salon d'accueil</label><select id="bot-accueil" name="salon_accueil">${options(discord.salon_accueil)}</select>
        <small>Le bot y poste un message avec le bouton « Recevoir mes rôles » (les nouveaux arrivants cliquent dessus).</small></div>
      <div class="champ"><label for="bot-orga">Salon des orgas</label><select id="bot-orga" name="salon_orga">${options(discord.salon_orga)}</select>
        <small>Alertes : fiche à valider, document reçu, question d'un joueur. Choisissez un salon que seuls les orgas voient.</small></div>
      <div class="champ">
        <label class="case"><input type="checkbox" name="messages_prives"${discord.messages_prives !== false ? ' checked' : ''}> Messages privés aux joueurs</label>
        <small>Inscription validée, document demandé ou refusé (avec le motif), fiche validée, BG disponible. Seulement à ceux qui ont lié leur compte et ne les ont pas refusés dans leur profil.</small>
        <label class="case"><input type="checkbox" name="evenement"${discord.evenement !== false ? ' checked' : ''}> Événement Discord du GN</label>
        <small>Créé et tenu à jour (dates, lieu) dans l'onglet Événements du serveur, une fois le GN publié.</small>
      </div>
      <div class="champ">
        <label class="case"><input type="checkbox" name="roles_groupes"${discord.roles_groupes ? ' checked' : ''}> Un rôle par groupe ou faction</label>
        <small>Seulement les groupes non secrets. Les rôles suivent les changements de groupes.</small>
        <label class="case"><input type="checkbox" name="mentions"${discord.mentions ? ' checked' : ''}> Mentionner @Joueur et @PNJ dans les annonces et rappels</label>
      </div>
      <div class="actions pleine">
        <button class="bouton" type="submit">Enregistrer les réglages du bot</button>
        <button type="button" class="bouton bouton-secondaire" id="bot-synchro">Mettre à jour les rôles de tout le monde</button>
      </div>
    </form>
    ${groupes.length ? `<h3>Salons des groupes et factions</h3>
    <p class="aide">Un salon privé par groupe, dans une catégorie « Groupes et factions » : seuls les membres du groupe (qui ont lié leur compte Discord) et les orgas le voient. Pour un groupe secret, personne d'autre ne voit même qu'il existe. Le salon suit le groupe (membres, nom) ; s'il est supprimé, le salon est archivé, pas effacé. Rien n'est créé sans votre clic.</p>
    <ul class="liste-salons-groupes">${groupes.map((gr) => `<li><strong>${esc(gr.nom)}</strong>${gr.secret ? ' <span class="badge">secret</span>' : ''} :
      ${discord.salons_groupes?.[gr.id] ? '<span class="badge badge-valide">salon créé</span>'
        : `<button type="button" class="lien" data-salon-groupe="${esc(gr.id)}">Créer le salon</button>`}</li>`).join('')}</ul>
    ${groupes.some((gr) => !discord.salons_groupes?.[gr.id]) ? '<p><button type="button" class="bouton bouton-secondaire bouton-petit" id="bot-salons-tous">Créer les salons manquants</button></p>' : ''}` : ''}
    <p class="aide">Sur Discord, dans Paramètres du serveur > Rôles, placez le rôle du bot <strong>au-dessus</strong> des rôles Joueur, PNJ, Orga et des groupes, sinon il ne peut pas les donner. Commandes : <code>/gn</code>, <code>/places</code>, <code>/mes-taches</code>, <code>/mon-perso</code>, <code>/roles</code>.</p>
    <p><button type="button" class="lien lien-danger" id="bot-deconnecter">Déconnecter le bot de ce serveur</button></p>`;
  const f = document.getElementById('form-bot');
  f.onsubmit = (e) => {
    e.preventDefault();
    action(e.submitter, () => api.discordConfigurer({
      salon_annonces: f.salon_annonces.value, salon_rappels: f.salon_rappels.value, salon_accueil: f.salon_accueil.value,
      salon_orga: f.salon_orga.value, messages_prives: f.messages_prives.checked, evenement: f.evenement.checked,
      roles_groupes: f.roles_groupes.checked, mentions: f.mentions.checked,
    }, ev.id), 'Réglages du bot enregistrés.');
  };
  const recharger = async () => dessinerBotDiscord(await api.getDiscord(), ev);
  zone.querySelectorAll('[data-salon-groupe]').forEach((btn) => {
    btn.onclick = () => action(btn, async () => { await api.discordSalonsGroupes(btn.dataset.salonGroupe, ev.id); await recharger(); }, 'Salon créé.');
  });
  const tous = document.getElementById('bot-salons-tous');
  if (tous) tous.onclick = () => action(tous, async () => { const r = await api.discordSalonsGroupes(null, ev.id); await recharger(); toast(`${r.crees} salon(s) créé(s).`); });
  document.getElementById('bot-synchro').onclick = (e) => action(e.target, () => api.discordSynchroniser(ev.id), 'Mise à jour lancée : les rôles arrivent dans la minute.');
  document.getElementById('bot-deconnecter').onclick = (e) => {
    if (!confirm('Déconnecter le bot ? Il ne donnera plus de rôles et ne relaiera plus rien. Les rôles déjà créés restent sur Discord.')) return;
    action(e.target, async () => { await api.discordDeconnecter(ev.id); await dessinerBotDiscord(await api.getDiscord(), ev); }, 'Bot déconnecté.');
  };
}

async function vueEvenement() {
  const [ev, code, discord] = await Promise.all([api.getEvent(), api.getCodeInvitation().catch(() => ''), api.getDiscord().catch(() => null)]);
  vue.innerHTML = `
    <h1>Infos du GN</h1>
    <p class="aide">Ces informations s'affichent sur la page publique du GN et dans l'espace des joueurs.</p>
    ${ongletsHtml('evenement', [['presentation', 'Présentation et dates'], ['inscriptions', 'Inscriptions et tarifs'], ['apparence', 'Apparence et modules']])}
    <form id="form-ev" class="formulaire grille carte" data-panneau="presentation inscriptions">
      <div class="panneau" data-panneau="presentation">
      <div class="champ"><label for="e-nom">Nom du GN</label><input id="e-nom" name="nom" value="${esc(ev.nom)}" required></div>
      <div class="champ"><label for="e-st">Sous-titre</label><input id="e-st" name="sous_titre" value="${esc(ev.sous_titre)}"></div>
      <div class="champ"><label for="e-deb">Date de début</label><input id="e-deb" name="date_debut" type="date" value="${esc(ev.date_debut)}"></div>
      <div class="champ"><label for="e-fin">Date de fin</label><input id="e-fin" name="date_fin" type="date" value="${esc(ev.date_fin)}"></div>
      <div class="champ"><label for="e-lieu">Lieu</label><input id="e-lieu" name="lieu" value="${esc(ev.lieu)}"></div>
      ${estSuperAdmin() ? `
      <div class="champ"><label for="e-suite">Suite de</label>
        <select id="e-suite" name="suite_de"><option value="">— aucun (nouveau jeu)</option>${gns.filter((g) => g.id !== ev.id).map((g) => `<option value="${esc(g.id)}"${ev.suite_de === g.id ? ' selected' : ''}>${esc(g.nom)}</option>`).join('')}</select>
        <small>Les joueurs pourront reprendre leur perso vivant de ce GN.</small></div>
      <div class="champ"><label for="e-annees">Années écoulées en jeu depuis</label><input id="e-annees" name="annees_ecoulees" type="number" min="0" value="${esc(ev.annees_ecoulees ?? 0)}"><small>L'âge des persos repris avance d'autant.</small></div>
      ` : ''}
      <div class="champ pleine"><label for="e-pres">Présentation du jeu (page d'accueil)</label><textarea data-md id="e-pres" name="presentation" rows="8">${esc(ev.presentation)}</textarea><small>Laissez une ligne vide entre deux paragraphes. Les boutons au-dessus mettent en forme le texte (gras, listes, liens…).</small></div>
      <div class="champ pleine"><label for="e-infos">Infos pratiques</label><textarea data-md id="e-infos" name="infos_pratiques" rows="6">${esc(ev.infos_pratiques)}</textarea></div>
      </div>
      <div class="panneau" data-panneau="inscriptions">
      <div class="champ"><label for="e-places">Nombre de places joueurs</label><input id="e-places" name="places_max" type="number" min="1" value="${esc(ev.places_max ?? '')}" placeholder="Illimité"><small>Au-delà, les inscriptions passent en liste d'attente.</small></div>
      <div class="champ"><label for="e-pnj">Nombre de places PNJ</label><input id="e-pnj" name="places_pnj" type="number" min="1" value="${esc(ev.places_pnj ?? '')}" placeholder="Pas de PNJ"><small>Vide : pas d'inscription comme PNJ.</small></div>
      <div class="champ"><label for="e-age">Âge minimum</label><input id="e-age" name="age_min" type="number" min="0" max="99" value="${esc(ev.age_min ?? '')}" placeholder="Pas de limite"><small>Âge à avoir le premier jour du jeu pour s'inscrire.</small></div>
      <div class="champ"><label for="e-prix-j">Prix joueur</label><input id="e-prix-j" name="prix_joueur" value="${esc(ev.prix_joueur)}" placeholder="Ex. : 60 € (repas compris)"></div>
      <div class="champ"><label for="e-prix-p">Prix PNJ</label><input id="e-prix-p" name="prix_pnj" value="${esc(ev.prix_pnj)}" placeholder="Ex. : 25 €"></div>
      <div class="champ"><label for="e-billet">Lien de la billetterie</label><input id="e-billet" name="billetterie_url" type="url" value="${esc(ev.billetterie_url)}" placeholder="https://…"><small>HelloAsso, Weezevent… Affiché sur la page du GN.</small></div>
      <div class="champ"><label for="e-mode">Mode d'inscription</label>
        <select id="e-mode" name="inscription_mode">
          <option value="directe"${ev.inscription_mode !== 'invitation' ? ' selected' : ''}>Directe : tout le monde s'inscrit, un ORGA+ valide</option>
          <option value="invitation"${ev.inscription_mode === 'invitation' ? ' selected' : ''}>Sur invitation : il faut un code</option>
        </select></div>
      <div class="champ" id="zone-code"${ev.inscription_mode === 'invitation' ? '' : ' hidden'}><label for="e-code">Code d'invitation</label><input id="e-code" name="code" value="${esc(code)}" minlength="4" autocomplete="off"${ev.inscription_mode === 'invitation' ? ' required' : ''}><small>À donner aux personnes invitées. Visible des seuls ORGA+.</small></div>
      </div>
      <div class="actions pleine"><a class="bouton bouton-secondaire" href="gn.html?g=${encodeURIComponent(gnCourant.slug)}" target="_blank">Voir la page du GN</a><button class="bouton" type="submit">Enregistrer</button></div>
    </form>

    <form id="form-discord" class="formulaire grille carte" data-panneau="presentation">
      <h2 class="pleine">Discord du GN</h2>
      <div class="champ"><label for="d-url">Lien d'invitation</label><input id="d-url" name="url" type="url" value="${esc(discord?.url || '')}" placeholder="https://discord.gg/…"><small>Vide : pas de lien Discord. Choisissez une invitation sans date d'expiration.</small></div>
      <div class="champ"><label class="case"><input type="checkbox" name="public"${discord?.public ? ' checked' : ''}> Afficher aussi sur la page publique du GN</label>
        <small>Sinon, seuls les inscrits (joueurs, PNJ, orgas) voient le lien, dans leur espace et sur la page du GN.</small></div>
      <div class="actions pleine"><button class="bouton bouton-secondaire" type="submit">Enregistrer le lien Discord</button></div>
    </form>
    <section class="carte" id="bot-discord" data-panneau="presentation">
      <h2>Bot ForgeRôle sur le Discord du GN</h2>
      <div id="zone-bot-discord"><p class="aide">Chargement…</p></div>
    </section>

    <form id="form-apparence" class="formulaire grille carte" data-panneau="apparence">
      <div class="champ"><label for="a-accent">Couleur principale</label>
        <div class="en-ligne"><input id="a-accent" name="accent" type="color" value="${esc(ev.accent || '#d9a441')}">
        <button type="button" class="lien" id="a-accent-defaut">Couleur par défaut</button></div>
        <small>Boutons, liens et titres du GN.</small></div>
      <div class="champ"><label for="a-amb">Ambiance</label>
        <select id="a-amb" name="ambiance">${Object.entries(AMBIANCES).map(([k, a]) => `<option value="${k}"${(ev.ambiance || 'sombre') === k ? ' selected' : ''}>${esc(a.nom)}</option>`).join('')}</select>
        <small>Teinte du fond des pages.</small></div>
      <div class="champ"><label for="a-logo">Logo</label>
        ${ev.logo_url ? `<p class="apercu-image"><img src="${esc(ev.logo_url)}" alt="Logo actuel" class="apercu-logo"> <label><input type="checkbox" name="retirer_logo"> Retirer</label></p>` : ''}
        <input id="a-logo" name="logo" type="file" accept="image/*"><small>Affiché à côté du nom du GN. PNG transparent conseillé.</small></div>
      <div class="champ"><label for="a-ban">Bannière</label>
        ${ev.banniere_url ? `<p class="apercu-image"><img src="${esc(ev.banniere_url)}" alt="Bannière actuelle" class="apercu-banniere"> <label><input type="checkbox" name="retirer_banniere"> Retirer</label></p>` : ''}
        <input id="a-ban" name="banniere" type="file" accept="image/*"><small>Image de fond en haut de la page du GN (format paysage).</small></div>
      <fieldset class="champ pleine modules">
        <legend>Modules activés</legend>
        ${MODULES.map(([m, nom, desc]) => `<label class="module"><input type="checkbox" name="mod-${m}"${modulesActifs(ev)[m] ? ' checked' : ''}> <span><strong>${esc(nom)}</strong><br><small>${esc(desc)}</small></span></label>`).join('')}
        <small>Un module désactivé disparaît des menus et des pages ; ses données sont gardées.</small>
      </fieldset>
      <div class="actions pleine"><button class="bouton" type="submit">Enregistrer l'apparence</button></div>
    </form>

    <section class="carte zone-danger">
      <h2>Désactiver ce GN</h2>
      <p>Le GN disparaît de ForgeRôle pour tout le monde (joueurs, PNJ et ORGA). <strong>Rien n'est effacé</strong> : seul l’admin ForgeRôle peut le réactiver ou le supprimer définitivement.</p>
      <button type="button" class="bouton bouton-danger" id="desactiver-gn">Désactiver ce GN</button>
    </section>`;
  brancherOnglets();
  dessinerBotDiscord(discord, ev);
  const fd = document.getElementById('form-discord');
  fd.onsubmit = (e) => {
    e.preventDefault();
    const url = fd.url.value.trim();
    if (url && !/^https:\/\//.test(url)) { toast('Le lien Discord doit commencer par https://', 'erreur'); return; }
    action(e.submitter, () => api.saveDiscord({ url, public: fd.public.checked }), url ? 'Lien Discord enregistré.' : 'Lien Discord retiré.');
  };
  document.getElementById('desactiver-gn').onclick = (e) => {
    if (!confirm(`Désactiver « ${ev.nom} » ? Il ne sera plus visible de personne, vous compris. Seul l’admin ForgeRôle pourra le réactiver.`)) return;
    action(e.target, async () => {
      await api.desactiverGn(ev.id, true);
      if (estSuperAdmin()) { await vueEvenement(); return; }
      quitterEspaceGn();
      gns = await api.listGns();
      location.hash = '#jeux';
    }, 'GN désactivé.');
  };
  let accentDefaut = !ev.accent;
  const fa = document.getElementById('form-apparence');
  fa.accent.oninput = () => { accentDefaut = false; };
  document.getElementById('a-accent-defaut').onclick = () => { fa.accent.value = '#d9a441'; accentDefaut = true; };
  fa.onsubmit = (e) => {
    e.preventDefault();
    action(e.submitter, async () => {
      const images = {};
      if (fa.retirer_logo?.checked) images.logo = null;
      if (fa.retirer_banniere?.checked) images.banniere = null;
      if (fa.logo.files[0]) images.logo = await redimensionnerImage(fa.logo.files[0], 300, 'image/png');
      if (fa.banniere.files[0]) images.banniere = await redimensionnerImage(fa.banniere.files[0], 1600);
      const modules = Object.fromEntries(MODULES.map(([m]) => [m, fa[`mod-${m}`].checked]));
      await api.saveApparence({ accent: accentDefaut ? null : fa.accent.value, ambiance: fa.ambiance.value === 'sombre' ? null : fa.ambiance.value }, images);
      await api.saveEvent({ modules });
      // on recharge pour appliquer partout (menu, couleurs, en-tête)
      gns = await api.listGns();
      gnCourant = gns.find((g) => g.id === gnCourant.id) || gnCourant;
      dessinerEntete();
      await vueEvenement();
      dessinerMenu('evenement');
    }, 'Apparence enregistrée.');
  };
  const form = document.getElementById('form-ev');
  form.inscription_mode.onchange = () => {
    const invit = form.inscription_mode.value === 'invitation';
    document.getElementById('zone-code').hidden = !invit;
    form.code.required = invit;
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const d = lireFormulaire(form);
    const codeSaisi = (d.code || '').trim();
    delete d.code;
    d.places_max = d.places_max ? Number(d.places_max) : null;
    d.places_pnj = d.places_pnj ? Number(d.places_pnj) : null;
    d.age_min = d.age_min === '' || d.age_min == null ? null : Number(d.age_min);
    if ('annees_ecoulees' in d) d.annees_ecoulees = Number(d.annees_ecoulees || 0);
    d.billetterie_url = d.billetterie_url || null;
    if (d.inscription_mode === 'invitation' && codeSaisi.length < 4) {
      toast('Choisissez un code d\'invitation d\'au moins 4 caractères.', 'erreur');
      return;
    }
    if (d.date_debut && d.date_fin && d.date_fin < d.date_debut) {
      toast('La date de fin est avant la date de début.', 'erreur');
      return;
    }
    action(e.submitter, async () => {
      await api.saveEvent(d);
      if (codeSaisi !== code) await api.saveCodeInvitation(codeSaisi);
      gnCourant = { ...gnCourant, ...d };
    }, 'Infos du GN enregistrées.');
  };
}

// ---------------------------------------------------------------------
//  Compétences et archétypes (ORGA : lecture, ORGA+ : gestion)
// ---------------------------------------------------------------------
async function vueCompetences() {
  const regles = await chargerReglesCompetences();
  const { comps, archetypes, budget } = regles;
  const gere = aDroit('regles');
  const reglePoints = estMjPlus(); // le budget de points est un réglage du GN
  const groupes = [[null, 'Compétences générales'], ...archetypes.map((a) => [a.id, a.nom])];
  const optionsArch = (sel) => `<option value="">Générale (tous les archétypes)</option>${archetypes.map((a) => `<option value="${esc(a.id)}"${sel === a.id ? ' selected' : ''}>${esc(a.nom)}</option>`).join('')}`;

  vue.innerHTML = `
    <h1>Compétences</h1>
    ${gere ? '' : '<p class="aide">Seuls les ORGA+ (et les ORGA à qui ils l\'ont confié) peuvent modifier les archétypes et les compétences.</p>'}

    <section class="carte">
      <h2>Points de départ</h2>
      <form id="form-points" class="formulaire en-ligne">
        <label for="pts">Chaque joueur dispose de</label>
        <input id="pts" name="points_competences" type="number" min="0" max="999" value="${budget}" style="width:6rem"${reglePoints ? '' : ' disabled'}>
        <span>points pour choisir ses compétences.</span>
        ${reglePoints ? '<button class="bouton bouton-secondaire" type="submit">Enregistrer</button>' : ''}
      </form>
    </section>

    <section class="carte">
      <h2>Archétypes</h2>
      <div class="archetypes">${archetypes.map((a) => `
        <form class="archetype-carte" data-arch="${esc(a.id)}">
          <input name="nom" value="${esc(a.nom)}" aria-label="Nom de l'archétype" required${gere ? '' : ' disabled'}>
          <textarea name="description" rows="2" aria-label="Description"${gere ? '' : ' disabled'}>${esc(a.description)}</textarea>
          <p class="aide">${comps.filter((c) => c.archetype_id === a.id).length} compétence(s) réservée(s)</p>
          ${gere ? `<div class="actions"><button type="button" class="lien lien-danger" data-suppr-arch>Supprimer</button><button class="bouton bouton-petit" type="submit">Enregistrer</button></div>` : ''}
        </form>`).join('') || '<p class="vide">Aucun archétype.</p>'}
      </div>
      ${gere ? `<form id="form-nouvel-arch" class="formulaire en-ligne">
        <label for="na-nom">Nouvel archétype</label>
        <input id="na-nom" name="nom" placeholder="Nom" required>
        <input name="description" placeholder="Description (facultatif)" style="flex:1;min-width:200px">
        <button class="bouton" type="submit">Créer</button>
      </form>` : ''}
    </section>

    ${gere ? `<section class="carte" id="edition-comp">
      <h2 id="titre-form-comp">Nouvelle compétence</h2>
      <form id="form-comp" class="formulaire grille">
        <input type="hidden" name="cid">
        <div class="champ"><label for="c-nom">Nom</label><input id="c-nom" name="nom" required></div>
        <div class="champ"><label for="c-cout">Coût (points)</label><input id="c-cout" name="cout" type="number" min="0" value="1" required></div>
        <div class="champ"><label for="c-arch">Réservée à</label><select id="c-arch" name="archetype_id">${optionsArch(null)}</select></div>
        <div class="champ"><label for="c-prereq">Compétence préalable (facultatif)</label>
          <select id="c-prereq" name="prerequis_id"><option value="">— Aucune —</option>${comps.map((c) => `<option value="${esc(c.id)}">${esc(c.nom)}</option>`).join('')}</select>
          <small>Le joueur devra d'abord avoir cette compétence.</small></div>
        <div class="champ pleine"><label for="c-desc">Description</label><textarea id="c-desc" name="description" rows="2"></textarea></div>
        <div class="champ pleine"><label for="c-effet">Effet en jeu</label><textarea id="c-effet" name="effet" rows="2"></textarea></div>
        <div class="actions pleine"><button type="button" class="bouton bouton-secondaire" id="annuler-comp" hidden>Annuler</button><button class="bouton" type="submit">Enregistrer la compétence</button></div>
      </form>
    </section>` : ''}

    ${groupes.map(([aid, titre]) => {
    const liste = comps.filter((c) => (c.archetype_id || null) === aid);
    return `<section>
      <h2>${esc(titre)} <span class="compteur">${liste.length}</span></h2>
      <div class="tableau-conteneur"><table class="tableau">
        <thead><tr><th>Compétence</th><th>Coût</th><th>Description et effet</th>${gere ? '<th></th>' : ''}</tr></thead>
        <tbody>${liste.map((c) => `<tr>
          <td><strong>${esc(c.nom)}</strong></td>
          <td><span class="cout">${c.cout} pt${c.cout > 1 ? 's' : ''}</span></td>
          <td>${esc(c.description || '')}${c.effet ? `<br><small><em>Effet :</em> ${esc(c.effet)}</small>` : ''}${c.prerequis_id ? `<br><small class="competence-prereq">🔗 Nécessite : ${esc(comps.find((x) => x.id === c.prerequis_id)?.nom || '?')}</small>` : ''}</td>
          ${gere ? `<td class="actions-ligne"><button type="button" class="lien" data-modif="${esc(c.id)}">Modifier</button><button type="button" class="lien lien-danger" data-suppr-comp="${esc(c.id)}">Supprimer</button></td>` : ''}
        </tr>`).join('') || `<tr><td colspan="${gere ? 4 : 3}" class="vide">Aucune compétence.</td></tr>`}</tbody>
      </table></div>
    </section>`;
  }).join('')}`;

  const formPts = document.getElementById('form-points');
  if (reglePoints) {
    formPts.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, () => api.saveEvent({ points_competences: Number(formPts.points_competences.value) }), 'Points de départ enregistrés.');
    };
  }
  if (!gere) return;

  vue.querySelectorAll('[data-arch]').forEach((f) => {
    f.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, async () => { await api.saveArchetype({ id: f.dataset.arch, ...lireFormulaire(f) }); await vueCompetences(); }, 'Archétype enregistré.');
    };
    f.querySelector('[data-suppr-arch]').onclick = (e) => {
      if (!confirm(`Supprimer l'archétype « ${f.nom.value} » ? Ses compétences deviendront générales et les joueurs concernés n'auront plus d'archétype.`)) return;
      action(e.target, async () => { await api.deleteArchetype(f.dataset.arch); await vueCompetences(); }, 'Archétype supprimé.');
    };
  });

  const formArch = document.getElementById('form-nouvel-arch');
  formArch.onsubmit = (e) => {
    e.preventDefault();
    action(e.submitter, async () => { await api.saveArchetype(lireFormulaire(formArch)); await vueCompetences(); }, 'Archétype créé.');
  };

  const formComp = document.getElementById('form-comp');
  const annuler = document.getElementById('annuler-comp');
  const titreForm = document.getElementById('titre-form-comp');
  const vider = () => { formComp.reset(); formComp.cid.value = ''; titreForm.textContent = 'Nouvelle compétence'; annuler.hidden = true; };
  annuler.onclick = vider;
  formComp.onsubmit = (e) => {
    e.preventDefault();
    const d = lireFormulaire(formComp);
    d.cout = Number(d.cout || 0);
    if (d.cid) d.id = d.cid;
    delete d.cid;
    // éviter les boucles (A demande B qui demande A)
    let suivant = d.prerequis_id;
    const vus = new Set([d.id]);
    while (suivant) {
      if (vus.has(suivant)) { toast('Ce prérequis crée une boucle entre compétences.', 'erreur'); return; }
      vus.add(suivant);
      suivant = comps.find((x) => x.id === suivant)?.prerequis_id;
    }
    action(e.submitter, async () => { await api.saveCompetence(d); await vueCompetences(); }, 'Compétence enregistrée.');
  };
  vue.querySelectorAll('[data-modif]').forEach((b) => {
    b.onclick = () => {
      const c = comps.find((x) => x.id === b.dataset.modif);
      formComp.cid.value = c.id;
      formComp.nom.value = c.nom;
      formComp.cout.value = c.cout;
      formComp.archetype_id.value = c.archetype_id || '';
      formComp.prerequis_id.value = c.prerequis_id || '';
      formComp.description.value = c.description || '';
      formComp.effet.value = c.effet || '';
      titreForm.textContent = `Modifier « ${c.nom} »`;
      annuler.hidden = false;
      document.getElementById('edition-comp').scrollIntoView({ behavior: 'smooth' });
    };
  });
  vue.querySelectorAll('[data-suppr-comp]').forEach((b) => {
    b.onclick = () => {
      const c = comps.find((x) => x.id === b.dataset.supprComp);
      if (!confirm(`Supprimer la compétence « ${c.nom} » ? Elle sera retirée des fiches qui la contiennent.`)) return;
      action(b, async () => { await api.deleteCompetence(c.id); await vueCompetences(); }, 'Compétence supprimée.');
    };
  });
}

// ---------------------------------------------------------------------
//  Gestion des tâches des joueurs (ORGA+ et admin)
// ---------------------------------------------------------------------
async function vueTaches() {
  const [taches, faites, { joueurs }, groupes, appartenances] = await Promise.all([
    tachesDuGn(), api.listTachesFaites(), chargerTout(), groupesDuGn(), mod('groupes') ? api.listGroupeMembres().catch(() => []) : [],
  ]);
  const ctxDe = (j) => ({
    profil: j, perso: j.perso, nbBg: j.nbBgValides, logistique: !!j.logistique,
    faites: new Set(faites.filter((f) => f.joueur_id === j.id).map((f) => f.tache_id)),
  });
  const ctxs = joueurs.map((j) => [j, ctxDe(j)]);

  vue.innerHTML = `
    <h1>Tâches des joueurs</h1>
    <p class="aide">Ces tâches s'affichent sur l'accueil de chaque joueur, avec un compte à rebours jusqu'à l'échéance. Les tâches « automatiques » se cochent toutes seules ; les tâches « manuelles » sont cochées par le joueur.${groupes.length ? ' Une tâche réservée à des groupes ne compte que pour leurs membres.' : ''}</p>
    <div class="tableau-conteneur">
      <table class="tableau">
        <thead><tr><th>Ordre</th><th>Tâche</th><th>Échéance</th><th>Avancement</th><th></th></tr></thead>
        <tbody>${taches.map((t) => {
    const concernes = ctxs.filter(([j]) => ciblePour(t, j.id, appartenances));
    const n = concernes.length;
    const ok = concernes.filter(([, c]) => tacheFaite(t, c));
    const pas = concernes.filter(([, c]) => !tacheFaite(t, c)).map(([j]) => nomComplet(j));
    const pct = n ? Math.round((ok.length / n) * 100) : 0;
    return `<tr>
          <td>${t.ordre}</td>
          <td><strong>${esc(t.titre)}</strong>${t.description ? `<br><small>${esc(t.description)}</small>` : ''}<br><small class="aide">${esc(VERIFICATIONS[t.verification]?.[0] || '')}</small>${t.cible_groupes ? `<br>${cibleHtml(t, groupes)}` : ''}</td>
          <td>${t.echeance ? `${esc(fmtDateCourte(t.echeance + 'T12:00:00'))}<br>${echeanceHtml(t.echeance, false).split('</span>')[0]}</span>` : '<span class="vide">—</span>'}</td>
          <td><span class="barre barre-avancement"><span style="width:${pct}%"></span></span> ${ok.length}/${n}
            ${pas.length && pas.length <= 8 ? `<br><small title="Pas encore fait">Reste : ${esc(pas.join(', '))}</small>` : ''}</td>
          <td class="actions-ligne"><button type="button" class="lien" data-modif="${esc(t.id)}">Modifier</button><button type="button" class="lien lien-danger" data-suppr="${esc(t.id)}">Supprimer</button></td>
        </tr>`;
  }).join('') || '<tr><td colspan="5" class="vide">Aucune tâche.</td></tr>'}</tbody>
      </table>
    </div>

    <section class="carte" id="edition-tache">
      <h2 id="titre-form-tache">Nouvelle tâche</h2>
      <form id="form-tache" class="formulaire grille">
        <input type="hidden" name="tid">
        <div class="champ pleine"><label for="t-titre">Titre</label><input id="t-titre" name="titre" required placeholder="Ex. : Envoyer l'autorisation parentale"></div>
        <div class="champ pleine"><label for="t-desc">Description (facultatif)</label><input id="t-desc" name="description"></div>
        <div class="champ"><label for="t-verif">Comment savoir si c'est fait ?</label>
          <select id="t-verif" name="verification">${verificationsDuGn().map(([k, [l]]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></div>
        <div class="champ"><label for="t-ech">Échéance (facultatif)</label><input id="t-ech" name="echeance" type="date"></div>
        <div class="champ"><label for="t-ordre">Ordre d'affichage</label><input id="t-ordre" name="ordre" type="number" value="${(Math.max(0, ...taches.map((t) => t.ordre)) + 1)}"></div>
        ${champCibleHtml(groupes, 't')}
        <div class="actions pleine"><button type="button" class="bouton bouton-secondaire" id="annuler-tache" hidden>Annuler</button><button class="bouton" type="submit">Enregistrer la tâche</button></div>
      </form>
    </section>`;

  const form = document.getElementById('form-tache');
  const annuler = document.getElementById('annuler-tache');
  const titre = document.getElementById('titre-form-tache');
  annuler.onclick = () => vueTaches();
  brancherCible(form, 't');
  // coche « tout le GN » ou les groupes d'une tâche (formulaire de modification)
  const montrerCible = (c) => {
    const zone = form.querySelector('[data-cible="t"]');
    if (!zone) return;
    zone.querySelector(`input[name="t-pour"][value="${c ? 'groupes' : 'tous'}"]`).checked = true;
    zone.querySelectorAll('input[name="t-groupe"]').forEach((x) => { x.checked = !!c?.includes(x.value); });
    zone.querySelector('.cases-groupes').hidden = !c;
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const { tid, titre, description, verification, echeance, ordre } = lireFormulaire(form);
    const d = { titre, description, verification, echeance, ordre: Number(ordre || 0) };
    if (tid) d.id = tid;
    if (groupes.length || !tid) d.cible_groupes = lireCible(form, 't');
    if (d.cible_groupes && !d.cible_groupes.length) { toast('Cochez au moins un groupe, ou choisissez « Tout le GN ».', 'erreur'); return; }
    action(e.submitter, async () => { await api.saveTache(d); await vueTaches(); }, 'Tâche enregistrée.');
  };
  vue.querySelectorAll('[data-modif]').forEach((b) => {
    b.onclick = () => {
      const t = taches.find((x) => x.id === b.dataset.modif);
      form.tid.value = t.id;
      form.titre.value = t.titre;
      form.description.value = t.description || '';
      form.verification.value = t.verification;
      form.echeance.value = t.echeance || '';
      form.ordre.value = t.ordre;
      montrerCible(t.cible_groupes);
      titre.textContent = `Modifier « ${t.titre} »`;
      annuler.hidden = false;
      document.getElementById('edition-tache').scrollIntoView({ behavior: 'smooth' });
    };
  });
  brancherSuppressions(vue, '[data-suppr]', {
    trouver: (id) => taches.find((x) => x.id === id), question: (t) => `Supprimer la tâche « ${t.titre} » ?`,
    supprimer: (t) => api.deleteTache(t.id), recharger: vueTaches, message: 'Tâche supprimée.',
  });
}

// ---------------------------------------------------------------------
//  Équipe orga (page publique, gérée par les ORGA+)
// ---------------------------------------------------------------------
// ---------------------------------------------------------------------
//  Champs de la fiche perso de ce GN (ORGA+)
// ---------------------------------------------------------------------
const versCle = (t) => (t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'champ';

async function vueConfigFiche(type = 'perso') {
  const pnj = type === 'pnj';
  const retour = type === 'retour';
  const colonne = pnj ? 'champs_pnj' : retour ? 'champs_retour' : 'champs_fiche';
  const defaut = pnj ? CHAMPS_PNJ_DEFAUT : retour ? CHAMPS_RETOUR_DEFAUT : CHAMPS_DEFAUT;
  let champs = (pnj ? champsFichePnj(gnCourant) : retour ? champsRetour(gnCourant) : champsFiche(gnCourant)).map((c) => ({ ...c }));
  const ligne = (c, i) => `
    <div class="ligne-champ carte" data-i="${i}">
      <div class="formulaire grille">
        <div class="champ"><label>Intitulé <span class="requis">*</span></label><input data-k="libelle" value="${esc(c.libelle)}" required></div>
        <div class="champ"><label>Type</label><select data-k="type">${Object.entries(TYPES_CHAMP).map(([k, l]) => `<option value="${k}"${(c.type || 'texte') === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
        <div class="champ"${c.type === 'choix' ? '' : ' hidden'} data-options><label>Choix possibles</label><input data-k="options" value="${esc(c.options || '')}" placeholder="Séparés par des virgules : Humain, Elfe, Nain"></div>
        <div class="champ"><label>Aide affichée sous le champ</label><input data-k="aide" value="${esc(c.aide || '')}"></div>
      </div>
      <div class="actions-champ">
        <label class="case"><input type="checkbox" data-k="obligatoire"${c.obligatoire ? ' checked' : ''}> Obligatoire</label>
        <span>
          <button type="button" class="lien" data-monter ${i === 0 ? 'disabled' : ''} title="Monter">↑</button>
          <button type="button" class="lien" data-descendre ${i === champs.length - 1 ? 'disabled' : ''} title="Descendre">↓</button>
          <button type="button" class="lien lien-danger" data-retirer>Retirer</button>
        </span>
      </div>
    </div>`;
  const lire = () => {
    vue.querySelectorAll('.ligne-champ').forEach((el) => {
      const c = champs[el.dataset.i];
      el.querySelectorAll('[data-k]').forEach((x) => { c[x.dataset.k] = x.type === 'checkbox' ? x.checked : x.value.trim(); });
    });
  };
  const dessiner = () => {
    vue.innerHTML = `
      <h1>Modèles de fiches</h1>
      ${mod('pnj') || mod('retours') ? `<div class="onglets onglets-liens">${[['perso', 'Fiche perso', true], ['pnj', 'Fiche PNJ', mod('pnj')], ['retour', 'Questionnaire de retour', mod('retours')]]
    .filter(([, , ok]) => ok).map(([k, l]) => `<a href="#fiches/${k}"${k === type ? ' class="actif" aria-current="page"' : ''}>${l}</a>`).join('')}</div>` : ''}
      <p class="aide">${retour
    ? 'Les questions posées aux joueurs et PNJ après le jeu. La note globale sur 5 est toujours demandée ; chacun peut répondre anonymement. Les réponses en « texte long » peuvent être citées sur la page souvenir (avec l\'accord de leur auteur).'
    : pnj
    ? 'Choisissez ce que les PNJ remplissent en s\'inscrivant (disponibilités, envies de rôles, matériel…). Les ORGA peuvent compléter leur fiche.'
    : 'Choisissez les champs que les joueurs remplissent. Le nom et l\'âge du personnage sont toujours demandés ; l\'archétype et les compétences se règlent dans « Compétences ».'}
        Retirer un champ le cache seulement : ce qui a déjà été écrit est gardé.</p>
      <form id="form-fiche">
        ${champs.map(ligne).join('') || `<p class="vide">${pnj || retour ? 'Aucun champ.' : 'Aucun champ en plus du nom et de l\'âge.'}</p>`}
        <div class="actions"><button type="button" class="bouton bouton-secondaire" id="ajouter-champ">+ Ajouter un champ</button>
          <button type="button" class="bouton bouton-secondaire" id="defaut-champs">Revenir aux champs par défaut</button>
          <button class="bouton" type="submit">Enregistrer la fiche</button></div>
      </form>`;
    vue.querySelectorAll('.ligne-champ').forEach((el) => {
      const i = Number(el.dataset.i);
      el.querySelector('[data-k=type]').onchange = (e) => { el.querySelector('[data-options]').hidden = e.target.value !== 'choix'; };
      el.querySelector('[data-monter]').onclick = () => { lire(); [champs[i - 1], champs[i]] = [champs[i], champs[i - 1]]; dessiner(); };
      el.querySelector('[data-descendre]').onclick = () => { lire(); [champs[i + 1], champs[i]] = [champs[i], champs[i + 1]]; dessiner(); };
      el.querySelector('[data-retirer]').onclick = () => { lire(); champs.splice(i, 1); dessiner(); };
    });
    document.getElementById('ajouter-champ').onclick = () => { lire(); champs.push({ cle: '', libelle: '', type: 'texte' }); dessiner(); vue.querySelector('.ligne-champ:last-of-type [data-k=libelle]')?.focus(); };
    document.getElementById('defaut-champs').onclick = () => {
      if (!confirm('Revenir aux champs par défaut ?')) return;
      champs = defaut.map((c) => ({ ...c }));
      dessiner();
    };
    document.getElementById('form-fiche').onsubmit = (e) => {
      e.preventDefault();
      lire();
      // clé stable : gardée pour un champ existant, tirée de l'intitulé pour un nouveau
      const prises = new Set();
      const final = champs.map((c) => {
        let cle = c.cle || versCle(c.libelle);
        while (prises.has(cle) || ['nom', 'age'].includes(cle)) cle += '_2';
        prises.add(cle);
        const r = { cle, libelle: c.libelle, type: c.type || 'texte' };
        if (r.type === 'choix') r.options = c.options || '';
        if (c.aide) r.aide = c.aide;
        if (c.obligatoire) r.obligatoire = true;
        return r;
      });
      if (final.some((c) => c.type === 'choix' && !c.options)) { toast('Indiquez les choix possibles des listes.', 'erreur'); return; }
      action(e.submitter, async () => {
        await api.saveEvent({ [colonne]: final });
        gnCourant = { ...gnCourant, [colonne]: final };
        champs = final.map((c) => ({ ...c }));
        dessiner();
      }, pnj ? 'Fiche PNJ enregistrée.' : retour ? 'Questionnaire enregistré.' : 'Fiche perso enregistrée.');
    };
  };
  dessiner();
}

// ---------------------------------------------------------------------
//  PNJ : page des ORGA et fiche du PNJ
// ---------------------------------------------------------------------
async function vuePnjs(filtreInitial) {
  const [{ pnjs, suivi }, fiches] = await Promise.all([chargerTout(), api.listFichesPnj()]);
  const consent = avecConsentement(suivi);
  const FILTRES = filtresConsentement(suivi);
  const avecSuivi = !!(suivi.paiements || suivi.logistique || suivi.trombi);
  const plus = estMjPlus();
  const config = champsFichePnj(gnCourant);
  const ficheDe = new Map(fiches.map((f) => [f.user_id, f]));
  const remplis = (j) => config.filter((c) => ficheDe.get(j.id)?.champs?.[c.cle]).length;
  const premiers = config.slice(0, 2);
  const ev = gnCourant;
  const occupes = pnjs.filter((j) => !j.liste_attente).length;
  vue.innerHTML = `
    <h1>PNJ <span class="compteur">${pnjs.length}</span></h1>
    <p class="aide">${ev.places_pnj ? `${occupes} place(s) PNJ occupée(s) sur ${ev.places_pnj}.` : 'Ce GN n\'ouvre pas encore de places PNJ : réglez-les dans « Infos du GN », onglet Inscriptions et tarifs.'}
      ${plus ? 'Les champs de la fiche PNJ se règlent dans <a href="#fiches/pnj">« Modèles de fiches »</a>.' : ''}</p>
    ${consent ? `<p class="aide">${[suivi.charte ? `Charte v${suivi.charte.version} acceptée par <strong>${pnjs.filter((j) => j.charte?.etat === 'ok').length}/${pnjs.length}</strong> PNJ` : '',
    suivi.droitImage ? `droit à l'image répondu par <strong>${pnjs.filter((j) => j.droit_image).length}/${pnjs.length}</strong>` : ''].filter(Boolean).join(' · ')}.</p>` : ''}
    <div class="barre-outils"><input type="search" id="recherche-pnj" placeholder="Rechercher un nom…" aria-label="Rechercher">
      ${consent ? `<select id="filtre-pnj" aria-label="Filtrer"><option value="">Tous les PNJ</option>
        ${Object.entries(FILTRES).map(([cle, [libelle]]) => `<option value="${cle}">${esc(libelle)}</option>`).join('')}</select>` : ''}</div>
    <div class="tableau-conteneur">
      <table class="tableau">
        <thead><tr><th data-tri="nom">Nom</th>${plus ? '<th data-tri="contact">Contact</th><th data-tri="inscription">Inscription</th>' : ''}<th data-tri="fiche">Fiche PNJ</th>
          ${premiers.map((c) => `<th data-tri="ch-${esc(c.cle)}">${esc(c.libelle)}</th>`).join('')}<th data-tri="referents">ORGA référents</th>${consent ? '<th data-tri="consentement">Charte · image</th>' : ''}${avecSuivi ? '<th data-tri="suivi">Suivi</th>' : ''}</tr></thead>
        <tbody id="lignes-pnj"></tbody>
      </table>
    </div>`;
  const tbody = document.getElementById('lignes-pnj');
  const valeurs = {
    nom: (j) => `${j.nom || ''} ${j.prenom || ''}`.trim().toLowerCase(),
    contact: (j) => j.email,
    inscription: (j) => (j.liste_attente ? 3 : j.inscription_valide_le ? 0 : profilComplet(j) ? 1 : 2),
    fiche: (j) => remplis(j),
    consentement: triConsentement,
    referents: (j) => j.referents.map(nomComplet).join(', '),
    suivi: (j) => ({ paye: 0, partiel: 1, a_payer: 2, inconnu: 3 }[j.paiement?.etat] ?? 4) * 10 + (j.logistique ? 0 : 1),
  };
  premiers.forEach((c) => { valeurs[`ch-${c.cle}`] = (j) => ficheDe.get(j.id)?.champs?.[c.cle]; });
  const trier = brancherTri(vue.querySelector('.tableau'), valeurs, { cle: 'nom', sens: 'asc' }, () => dessiner());
  function dessiner() {
    const f = document.getElementById('recherche-pnj').value.toLowerCase();
    const cle = document.getElementById('filtre-pnj')?.value;
    const liste = trier(pnjs.filter((j) => (!cle || FILTRES[cle][1](j)) && (!f || [nomComplet(j), j.email].join(' ').toLowerCase().includes(f))));
    tbody.innerHTML = liste.length ? liste.map((j) => `
      <tr>
        <td><a href="#joueur/${encodeURIComponent(j.id)}">${esc(nomComplet(j))}</a></td>
        ${plus ? `<td>${esc(j.email)}<br><small>${esc(j.telephone || '')}</small></td>
        <td>${j.liste_attente ? '<span class="badge badge-attente">Liste d\'attente</span>' : j.inscription_valide_le ? '<span class="badge badge-valide">Validée</span>'
    : profilComplet(j) ? '<span class="badge badge-soumis">À valider</span>' : '<span class="badge badge-brouillon">Incomplète</span>'}</td>` : ''}
        <td>${remplis(j)} / ${config.length}</td>
        ${premiers.map((c) => `<td><small>${esc(ficheDe.get(j.id)?.champs?.[c.cle] || '—')}</small></td>`).join('')}
        <td>${j.referents.length ? j.referents.map((o) => esc(nomComplet(o))).join('<br>') : '<span class="vide">—</span>'}</td>
        ${consent ? `<td>${consentementCelluleHtml(j, suivi)}</td>` : ''}
        ${avecSuivi ? `<td>${suiviCelluleHtml(j, suivi)}</td>` : ''}
      </tr>`).join('') : `<tr><td colspan="11" class="vide">${pnjs.length ? 'Aucun PNJ trouvé.' : 'Aucun PNJ inscrit pour l\'instant.'}</td></tr>`;
  }
  const filtrePnj = document.getElementById('filtre-pnj');
  if (filtrePnj && Object.hasOwn(FILTRES, filtreInitial || '')) filtrePnj.value = filtreInitial;
  if (filtrePnj) filtrePnj.onchange = dessiner;
  dessiner();
  document.getElementById('recherche-pnj').oninput = dessiner;
}

// Mon matériel : ce que l'orga remettra au joueur ou au PNJ (aussi rappelé sous la fiche)
async function vueMonMateriel() {
  const perso = moi().role === 'joueur' ? await api.getPersonnage(moi().id).catch(() => null) : null;
  const html = await outils.monMaterielHtml(perso).catch(() => '');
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
    </form>
    ${await outils.monMaterielHtml(null).catch(() => '')}`;
  const form = document.getElementById('form-ma-fiche-pnj');
  form.onsubmit = (e) => {
    e.preventDefault();
    action(e.submitter, async () => { await api.saveFichePnj(moi().id, lireChamps(form, fiche?.champs)); await vueMaFichePnj(); }, 'Fiche PNJ enregistrée.');
  };
}

// ---------------------------------------------------------------------
//  Liste d'attente (ORGA+) : par ordre d'arrivée
// ---------------------------------------------------------------------
// ---------------------------------------------------------------------
//  Fin du GN (ORGA+) : statut final des persos, export complet, clôture
// ---------------------------------------------------------------------
async function vueCloture() {
  const [{ joueurs, pnjs }, ev] = await Promise.all([chargerTout(), api.getEvent()]);
  const avecPerso = joueurs.filter((j) => j.perso).sort((a, b) => (a.perso.nom || '').localeCompare(b.perso.nom || ''));
  const clos = ev.statut === 'archive';
  const fini = joursAvant(ev.date_fin || ev.date_debut) < 0;
  vue.innerHTML = `
    <h1>Fin du GN</h1>
    <p class="aide">${clos ? `${esc(ev.nom)} est terminé. Il apparaît dans les GN passés et il est en lecture seule pour tous, sauf les ORGA+.`
      : 'Quand le jeu est fini : fixez le sort de chaque personnage, exportez tout le GN, puis clôturez-le.'}</p>

    <section class="carte">
      <h2>1. Statut final des personnages</h2>
      <p class="aide">Un personnage vivant pourra être repris dans une suite de ce GN. Les joueurs voient ce statut dans l'historique de leurs GN.</p>
      ${avecPerso.length ? `<div class="tableau-conteneur"><table class="tableau">
        <thead><tr><th>Personnage</th><th>Joueur</th><th>Statut final</th></tr></thead>
        <tbody>${avecPerso.map((j) => `<tr>
          <td><a href="#joueur/${encodeURIComponent(j.id)}">${esc(j.perso.nom || 'Sans nom')}</a></td>
          <td>${esc(nomComplet(j))}</td>
          <td><select data-vivant="${esc(j.id)}" aria-label="Statut final de ${esc(j.perso.nom || '')}">
            <option value="oui"${j.perso.vivant !== false ? ' selected' : ''}>Vivant</option>
            <option value="non"${j.perso.vivant === false ? ' selected' : ''}>Mort</option></select></td>
        </tr>`).join('')}</tbody></table></div>` : '<p class="vide">Aucun personnage dans ce GN.</p>'}
    </section>

    <section class="carte">
      <h2>2. Export complet</h2>
      <p class="aide">Un fichier ZIP avec la liste des joueurs (tableur), toutes les fiches, les fiches secrètes et PNJ, les réglages du GN, les BG, les documents publics et ceux de l'espace ORGA. À garder avant l'archivage. Il contient des infos personnelles : rangez-le en lieu sûr.</p>
      <button type="button" class="bouton" id="export-zip">Télécharger l'export (.zip)</button>
      <p class="aide" id="export-etat"></p>
    </section>

    <section class="carte${clos ? '' : ' zone-danger'}">
      <h2>3. Clôturer le GN</h2>
      ${clos ? '<p>Le GN est clôturé. Seul l’admin ForgeRôle peut le rouvrir.</p>'
        : `<p>Le GN passe dans les « GN passés » de ForgeRôle. Joueurs, PNJ et ORGA peuvent tout relire mais plus rien modifier ; les ORGA+ gardent la main. Seul l’admin ForgeRôle peut le rouvrir.</p>
      ${fini ? '' : '<p class="encart encart-attention">Attention : la date de fin du jeu n\'est pas encore passée.</p>'}
      <button type="button" class="bouton bouton-danger" id="cloturer">Clôturer ${esc(ev.nom)}</button>`}
    </section>`;

  vue.querySelectorAll('[data-vivant]').forEach((sel) => {
    sel.onchange = () => action(sel, async () => {
      const j = avecPerso.find((x) => x.id === sel.dataset.vivant);
      await api.savePersonnage(j.id, { vivant: sel.value !== 'non' });
      j.perso.vivant = sel.value !== 'non';
    }, `${sel.value === 'non' ? 'Mort' : 'Vivant'} : enregistré.`);
  });
  document.getElementById('export-zip').onclick = (e) => action(e.target, () => exporterGn([...joueurs, ...pnjs], ev, document.getElementById('export-etat')), 'Export prêt.');
  const btn = document.getElementById('cloturer');
  if (btn) {
    btn.onclick = () => {
      if (!confirm(`Clôturer ${ev.nom} ? Il passera en lecture seule pour tous sauf les ORGA+. Avez-vous fixé le statut des personnages et téléchargé l'export ?`)) return;
      action(btn, async () => {
        await api.cloturerGn(ev.id);
        gns = await api.listGns();
        gnCourant = gns.find((g) => g.id === ev.id) || { ...gnCourant, statut: 'archive' };
        dessinerEntete();
        await vueCloture();
        marquerLectureSeule();
      }, 'GN clôturé.');
    };
  }
}

// Rassemble tout le GN dans un ZIP : tableur, données en JSON et fichiers
// inscrits : joueurs et PNJ
async function exporterGn(inscrits, ev, etat) {
  const sur = (t) => String(t || 'sans-nom').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '-').slice(0, 80);
  const nomDe = (id) => nomComplet(inscrits.find((j) => j.id === id) || {}) || id;
  etat.textContent = 'Préparation des données…';
  const [fiches, docs, mjDocs, bgs, comps, archs, taches, equipe, annonces, groupes, membresGroupes] = await Promise.all([
    api.listFichesPnj().catch(() => []), api.listDocuments(), api.listMjFichiers(),
    api.listBg(), api.listCompetences(), api.listArchetypes(), api.listTaches().catch(() => []), api.listEquipe(), api.listAnnonces(),
    api.listGroupes().catch(() => []), api.listGroupeMembres().catch(() => []),
  ]);
  const fichiers = [
    { nom: 'joueurs.csv', contenu: '\ufeff' + enCsv(lignesCsvJoueurs(inscrits.filter((j) => j.role !== 'pnj'))) },
    { nom: 'gn.json', contenu: JSON.stringify({ exporte_le: new Date().toISOString(), gn: ev, archetypes: archs, competences: comps, taches, equipe, annonces,
      groupes: groupes.map((g) => ({ ...g, membres: membresGroupes.filter((m) => m.groupe_id === g.id).map((m) => nomDe(m.user_id)) })) }, null, 2) },
    { nom: 'joueurs.json', contenu: JSON.stringify(inscrits.map(({ referents, ...j }) => ({ ...j, referents: (referents || []).map(nomComplet) })), null, 2) },
    { nom: 'fiches-pnj.json', contenu: JSON.stringify(fiches.map((f) => ({ ...f, nom: nomDe(f.user_id) })), null, 2) },
  ];
  const lots = [
    ...bgs.map((b) => ({ dossier: `bg/${sur(nomDe(b.joueur_id))}`, item: b, url: () => api.bgUrl(b) })),
    ...docs.map((d) => ({ dossier: 'documents-publics', item: d, url: () => api.documentUrl(d) })),
    ...mjDocs.map((d) => ({ dossier: `espace-orga/${sur(d.categorie)}`, item: d, url: () => api.mjFichierUrl(d) })),
  ];
  let i = 0;
  const manquants = [];
  for (const l of lots) {
    i++;
    etat.textContent = `Fichiers : ${i} / ${lots.length}…`;
    try {
      const r = await fetch(await l.url());
      if (!r.ok) throw new Error(r.status);
      fichiers.push({ nom: `${l.dossier}/${sur(l.item.nom)}`, contenu: await r.blob() });
    } catch (e) {
      manquants.push(`${l.dossier}/${l.item.nom}`);
    }
  }
  if (manquants.length) fichiers.push({ nom: 'fichiers-manquants.txt', contenu: manquants.join('\n') });
  const zip = await creerZip(fichiers);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(zip);
  a.download = `${sur(ev.slug || ev.nom)}-export-${new Date().toISOString().slice(0, 10)}.zip`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  etat.textContent = `${fichiers.length} fichiers exportés${manquants.length ? ` (${manquants.length} introuvables, listés dans fichiers-manquants.txt)` : ''}.`;
}

// ---------------------------------------------------------------------
//  Journal des actions des orgas (ORGA+)
// ---------------------------------------------------------------------
const TABLES_JOURNAL = {
  participations: 'Inscription', personnages: 'Fiche perso', bg_fichiers: 'BG', secrets_mj: 'Fiche secrète ORGA', referents: 'ORGA référent',
  annonces: 'Annonce', documents: 'Document public', mj_fichiers: 'Document interne', competences: 'Compétence', archetypes: 'Archétype',
  taches: 'Tâche', equipe: 'Équipe orga', gns: 'Réglages du GN', fiches_pnj: 'Fiche PNJ',
  faq: 'FAQ', tablees: 'Groupe d\'amis', invitations_gn: 'Invitation (import)',
};
const OPERATIONS_JOURNAL = { INSERT: 'Ajout', UPDATE: 'Modification', DELETE: 'Suppression' };
const CHAMPS_JOURNAL = {
  role: 'rôle', liste_attente: 'liste d\'attente', inscription_valide_le: 'validation de l\'inscription', inscription_valide_par: null,
  remarques_gn: 'remarques', nom: 'nom', age: 'âge', sexe: 'sexe', vivant: 'vivant / mort', champs: 'champs de la fiche', competences: 'compétences',
  archetype_id: 'archétype', statut: 'statut', commentaire_mj: 'message des ORGA', valide_referent_le: 'validation référent', valide_referent_par: null,
  valide_mjplus_le: 'validation ORGA+', valide_mjplus_par: null, annees_vie: 'années de vie', traits_secrets: 'secrets', notes: 'notes',
  note_points: 'note de dépassement', titre: 'titre', contenu: 'contenu', description: 'description', effet: 'effet', cout: 'coût',
  prerequis_id: 'prérequis', echeance: 'échéance', ordre: 'ordre', verification: 'vérification', bio: 'présentation', role_orga: 'rôle dans l\'orga',
  photo_chemin: 'photo', date_debut: 'date de début', date_fin: 'date de fin', lieu: 'lieu', presentation: 'présentation', infos_pratiques: 'infos pratiques',
  places_max: 'places joueurs', places_pnj: 'places PNJ', prix_joueur: 'prix joueur', prix_pnj: 'prix PNJ', billetterie_url: 'billetterie',
  inscription_mode: 'mode d\'inscription', age_min: 'âge minimum', modules: 'modules', accent: 'couleur', ambiance: 'ambiance',
  logo_chemin: 'logo', banniere_chemin: 'bannière', logo_url: 'logo', banniere_url: 'bannière', champs_fiche: 'champs de la fiche perso',
  champs_pnj: 'champs de la fiche PNJ', points_competences: 'points de compétences', desactive_le: 'désactivation', desactive_par: null,
  suite_de: 'suite de', annees_ecoulees: 'années écoulées', sous_titre: 'sous-titre', categorie: 'catégorie', auteur: 'auteur',
};

async function vueJournal() {
  const [lignes, profils] = await Promise.all([api.listJournal(), api.listProfiles()]);
  const noms = new Map(profils.map((p) => [p.id, nomComplet(p)]));
  const qui = (uid) => (uid ? noms.get(uid) || 'Admin ForgeRôle ou ancien membre' : '—');
  const champsTexte = (champs) => [...new Set((champs || []).map((c) => (c in CHAMPS_JOURNAL ? CHAMPS_JOURNAL[c] : c)).filter(Boolean))].join(', ');
  const types = [...new Set(lignes.map((l) => l.table_nom))];
  vue.innerHTML = `
    <h1>Journal <span class="compteur">${lignes.length}</span></h1>
    <p class="aide">Ce que les ORGA, les ORGA+ et l’admin ForgeRôle ont fait dans ce GN, du plus récent au plus ancien (500 dernières actions). Rempli automatiquement, il ne peut pas être modifié.</p>
    <div class="filtres">
      <select id="j-type" aria-label="Type d'action"><option value="">Tout</option>${types.map((t) => `<option value="${esc(t)}">${esc(TABLES_JOURNAL[t] || t)}</option>`).join('')}</select>
      <select id="j-auteur" aria-label="Auteur"><option value="">Tous les orgas</option>${[...new Set(lignes.map((l) => l.auteur))].map((a) => `<option value="${esc(a || '')}">${esc(qui(a))}</option>`).join('')}</select>
    </div>
    <div class="tableau-conteneur"><table class="tableau journal">
      <thead><tr><th>Quand</th><th>Qui</th><th>Action</th><th>Concerne</th><th>Détail</th></tr></thead>
      <tbody id="j-lignes"></tbody>
    </table></div>`;
  const fType = document.getElementById('j-type'), fAuteur = document.getElementById('j-auteur');
  const dessiner = () => {
    const vues = lignes.filter((l) => (!fType.value || l.table_nom === fType.value) && (!fAuteur.value || (l.auteur || '') === fAuteur.value));
    document.getElementById('j-lignes').innerHTML = vues.length ? vues.map((l) => `<tr>
      <td>${esc(new Date(l.created_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }))}</td>
      <td>${esc(qui(l.auteur))}</td>
      <td>${esc(OPERATIONS_JOURNAL[l.operation] || l.operation)} · ${esc(TABLES_JOURNAL[l.table_nom] || l.table_nom)}</td>
      <td>${l.cible ? (noms.has(l.cible) ? `<a href="#joueur/${encodeURIComponent(l.cible)}">${esc(noms.get(l.cible))}</a>` : '<small>compte supprimé</small>') : '—'}</td>
      <td><small>${esc(champsTexte(l.champs))}</small></td></tr>`).join('')
      : '<tr><td colspan="5" class="vide">Aucune action pour l\'instant.</td></tr>';
  };
  fType.onchange = dessiner;
  fAuteur.onchange = dessiner;
  dessiner();
}

async function vueListeAttente() {
  const { joueurs, pnjs } = await chargerTout();
  const ev = gnCourant;
  const tous = joueurs.concat(pnjs);
  const occupe = (role) => tous.filter((j) => (role === 'pnj') === j.estPnj && !j.liste_attente).length;
  const attente = tous.filter((j) => j.liste_attente).sort((a, b) => (a.inscrit_le || '').localeCompare(b.inscrit_le || ''));
  const ligne = (j, i) => `
    <tr>
      <td><strong>${i + 1}</strong></td>
      <td><a href="#joueur/${encodeURIComponent(j.id)}">${esc(nomComplet(j))}</a> ${j.estPnj ? badgeRole('pnj') : ''}</td>
      <td>${esc(fmtDateCourte(j.inscrit_le))}</td>
      <td>${profilComplet(j) ? '<span class="badge badge-valide">Complet</span>' : '<span class="badge badge-brouillon">Incomplet</span>'}</td>
      <td>${j.remarques_gn ? `<small>${esc(j.remarques_gn)}</small>` : '<span class="vide">—</span>'}</td>
      <td><button type="button" class="bouton bouton-petit" data-place="${esc(j.id)}"${profilComplet(j) ? '' : ' disabled title="Profil incomplet : la personne doit d\'abord le compléter"'}>Donner une place</button></td>
    </tr>`;
  vue.innerHTML = `
    <h1>Liste d'attente <span class="compteur">${attente.length}</span></h1>
    <p class="aide">Par ordre d'arrivée. « Donner une place » valide l'inscription : la personne sort de la liste et peut créer son personnage.</p>
    <div class="tuiles">
      <div class="tuile"><span class="tuile-valeur">${occupe('joueur')}${ev.places_max ? ` / ${ev.places_max}` : ''}</span><span class="tuile-libelle">places joueurs occupées</span></div>
      ${ev.places_pnj ? `<div class="tuile"><span class="tuile-valeur">${occupe('pnj')} / ${ev.places_pnj}</span><span class="tuile-libelle">places PNJ occupées</span></div>` : ''}
    </div>
    ${attente.length ? `<div class="tableau-conteneur"><table class="tableau">
      <thead><tr><th>#</th><th>Nom</th><th>Inscrit le</th><th>Profil</th><th>Remarques</th><th></th></tr></thead>
      <tbody>${attente.map(ligne).join('')}</tbody></table></div>` : '<p class="vide">Personne en liste d\'attente.</p>'}`;
  vue.querySelectorAll('[data-place]').forEach((b) => {
    b.onclick = () => action(b, async () => { await api.validerInscription(b.dataset.place, true); await vueListeAttente(); }, 'Place donnée : inscription validée.');
  });
}

async function vueEquipe() {
  const [equipe, { profils }] = await Promise.all([api.listEquipe(), chargerTout()]);
  const orgas = profils.filter((p) => estOrgaRole(p.role)).sort((a, b) => nomComplet(a).localeCompare(nomComplet(b)));
  const inscrits = profils.filter((p) => p.role === 'joueur' || p.role === 'pnj').sort((a, b) => nomComplet(a).localeCompare(nomComplet(b)));
  vue.innerHTML = `
    <h1>Équipe orga</h1>
    ${mod('equipe') ? ongletsHtml('equipe', [['orga', 'ORGA et responsabilités'], ['publique', 'Page publique']]) : ''}
    <section class="carte" data-panneau="orga">
      <h2>Les ORGA de ce GN</h2>
      <p class="aide">Choisissez vos ORGA parmi les personnes déjà inscrites à ce GN (joueurs ou PNJ). Seul l’admin ForgeRôle nomme les ORGA+.</p>
      <p class="aide">Par défaut, un ORGA suit les joueurs dont il est référent, valide leurs fiches et BG et dépose des documents. Cochez ce que vous voulez lui confier en plus ; les ORGA+ ont toujours tout.</p>
      <ul class="liste-equipe">${orgas.map((o) => `<li>
        <div>${esc(nomComplet(o))} ${badgeRole(o.role)}
        ${o.role === 'mj' ? `<button type="button" class="lien lien-danger" data-retirer-orga="${esc(o.id)}">Retirer de l'équipe</button>` : '<small class="aide">toutes les responsabilités</small>'}</div>
        ${o.role === 'mj' ? `<form class="droits-orga" data-droits="${esc(o.id)}">
          <fieldset><legend>Responsabilités confiées</legend>
          <div class="cases">${DROITS_ORGA.map(([k, libelle, aide]) => `<label class="case"><input type="checkbox" name="${k}"${o.droits?.[k] ? ' checked' : ''}> ${esc(libelle)}${aide ? ` <small class="aide">(${esc(aide)})</small>` : ''}</label>`).join('')}</div>
          <button class="bouton bouton-petit bouton-secondaire" type="submit">Enregistrer</button></fieldset>
        </form>` : ''}
      </li>`).join('')}</ul>
      <form id="form-nommer" class="formulaire en-ligne">
        <select name="user" aria-label="Personne inscrite" required><option value="">Choisir une personne inscrite…</option>
          ${inscrits.map((p) => `<option value="${esc(p.id)}">${esc(nomComplet(p))}${p.role === 'pnj' ? ' (PNJ)' : ''}</option>`).join('')}</select>
        <button class="bouton" type="submit"${inscrits.length ? '' : ' disabled'}>Nommer ORGA</button>
      </form>
    </section>
    <div data-panneau="publique"${mod('equipe') ? '' : ' hidden'}>
    <h2>Page publique « L'équipe »</h2>
    <p class="aide">Ces fiches s'affichent sur la page publique <a href="gn.html?g=${encodeURIComponent(gnCourant.slug)}#equipe" target="_blank">du GN, rubrique « L'équipe orga »</a>.</p>
    <div class="equipe">${equipe.map((m) => `<article class="membre">${carteMembreHtml(m)}
      <p class="actions-carte"><button type="button" class="lien" data-modif="${esc(m.id)}">Modifier</button>
      <button type="button" class="lien lien-danger" data-suppr="${esc(m.id)}">Supprimer</button></p></article>`).join('') || '<p class="vide">Personne pour l\'instant.</p>'}</div>
    <section class="carte" id="edition-membre">
      <h2 id="titre-form-membre">Ajouter un membre</h2>
      <form id="form-membre" class="formulaire grille">
        <input type="hidden" name="mid">
        <div class="champ pleine"><label for="m-choix">Reprendre un ORGA du GN (facultatif)</label>
          <select id="m-choix"><option value="">— Saisir à la main —</option>${orgas.map((o) => `<option value="${esc(o.id)}">${esc(nomComplet(o))}</option>`).join('')}</select></div>
        <div class="champ"><label for="m-nom">Nom ou pseudo <span class="requis">*</span></label><input id="m-nom" name="nom" required></div>
        <div class="champ"><label for="m-role">Rôle dans l'orga</label><input id="m-role" name="role_orga" placeholder="Ex. : Scénario, logistique, PNJ…"></div>
        <div class="champ pleine"><label for="m-bio">Présentation</label><textarea data-md id="m-bio" name="bio" rows="3"></textarea></div>
        <div class="champ"><label for="m-photo">Photo (facultatif)</label><input id="m-photo" name="photo" type="file" accept="image/*"></div>
        <div class="champ"><label for="m-ordre">Ordre d'affichage</label><input id="m-ordre" name="ordre" type="number" value="${equipe.length + 1}"></div>
        <div class="actions pleine"><button type="button" class="bouton bouton-secondaire" id="annuler-membre" hidden>Annuler</button><button class="bouton" type="submit">Enregistrer</button></div>
      </form>
    </section>
    </div>`;
  brancherOnglets();
  vue.querySelectorAll('[data-droits]').forEach((f) => {
    f.onsubmit = (e) => {
      e.preventDefault();
      const droits = Object.fromEntries(DROITS_ORGA.filter(([k]) => f.elements[k].checked).map(([k]) => [k, true]));
      action(e.submitter, () => api.setDroits(f.dataset.droits, droits), 'Responsabilités enregistrées.');
    };
  });
  const formNommer = document.getElementById('form-nommer');
  formNommer.onsubmit = (e) => {
    e.preventDefault();
    action(e.submitter, async () => { await api.setRoleGn(formNommer.user.value, 'mj'); await vueEquipe(); }, 'Nouvel ORGA nommé.');
  };
  vue.querySelectorAll('[data-retirer-orga]').forEach((b) => {
    b.onclick = () => {
      const o = orgas.find((x) => x.id === b.dataset.retirerOrga);
      if (!confirm(`Retirer ${nomComplet(o)} de l'équipe ? Cette personne redevient joueur de ce GN.`)) return;
      action(b, async () => { await api.setRoleGn(o.id, 'joueur'); await vueEquipe(); }, 'Retiré de l\'équipe.');
    };
  });
  const form = document.getElementById('form-membre');
  document.getElementById('m-choix').onchange = (e) => {
    const o = orgas.find((x) => x.id === e.target.value);
    if (o) form.nom.value = nomComplet(o);
  };
  const annuler = document.getElementById('annuler-membre');
  annuler.onclick = () => vueEquipe();
  form.onsubmit = (e) => {
    e.preventDefault();
    const d = lireFormulaire(form);
    d.ordre = Number(d.ordre || 0);
    if (d.mid) d.id = d.mid;
    delete d.mid;
    action(e.submitter, async () => { await api.saveEquipe(d, form.photo.files[0]); await vueEquipe(); }, 'Équipe mise à jour.');
  };
  vue.querySelectorAll('[data-modif]').forEach((b) => {
    b.onclick = () => {
      const m = equipe.find((x) => x.id === b.dataset.modif);
      form.mid.value = m.id;
      form.nom.value = m.nom;
      form.role_orga.value = m.role_orga || '';
      form.bio.value = m.bio || '';
      form.ordre.value = m.ordre;
      document.getElementById('titre-form-membre').textContent = `Modifier « ${m.nom} »`;
      annuler.hidden = false;
      document.getElementById('edition-membre').scrollIntoView({ behavior: 'smooth' });
    };
  });
  brancherSuppressions(vue, '[data-suppr]', {
    trouver: (id) => equipe.find((x) => x.id === id), question: (m) => `Retirer « ${m.nom} » de la page équipe ?`,
    supprimer: api.deleteEquipe, recharger: vueEquipe, message: 'Membre retiré.',
  });
}

// ---------------------------------------------------------------------
//  Administration (admin uniquement)
// ---------------------------------------------------------------------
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
      ${mod('logistique') ? '<p>Repas, couchage, covoiturage : remplissez la page <a href="#logistique">Venir au GN</a>.</p>' : ''}
    </section>
    ${await outils.monPaiementHtml()}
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
  if (mod('tablees')) await inscriptions.monGroupe(document.getElementById('mon-groupe'));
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

// ---------------------------------------------------------------------
//  Gestion des GN (super admin)
// ---------------------------------------------------------------------
const versAdresse = (t) => (t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);

// Jauge du stockage gratuit (Cloudflare R2) : au-delà du plafond, plus aucun envoi de fichier
const enGo = (o) => (o < 1e9 ? `${(o / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: o < 1e7 ? 1 : 0 })} Mo` : `${(o / 1e9).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Go`);
function blocStockage(e) {
  if (!e) return '';
  const utilise = Number(e.fichiers) + Number(e.sauvegardes);
  const lignes = [
    ['Espace', utilise / e.plafond, `${enGo(utilise)} sur ${enGo(e.plafond)}`, `dont ${enGo(Number(e.sauvegardes))} de sauvegardes, ${e.nb_fichiers} fichier(s)`],
    ['Envois ce mois-ci', e.ops_a / e.ops_a_max, `${Number(e.ops_a).toLocaleString('fr-FR')} sur ${Number(e.ops_a_max).toLocaleString('fr-FR')}`, ''],
    ['Lectures ce mois-ci', e.ops_b / e.ops_b_max, `${Number(e.ops_b).toLocaleString('fr-FR')} sur ${Number(e.ops_b_max).toLocaleString('fr-FR')}`, ''],
  ];
  const max = Math.max(...lignes.map((l) => l[1]));
  return `<section class="carte" id="stockage">
      <h2>Stockage des fichiers</h2>
      ${max >= 1 ? '<p class="encart encart-erreur">Limite atteinte : les envois de fichiers sont bloqués. Faites du tri (GN terminés, vieux documents) pour en libérer.</p>'
        : max >= e.alerte ? `<p class="encart encart-attention">Attention : plus de ${Math.round(e.alerte * 100)}\u00a0% de la limite gratuite est utilisée. Pensez à faire du tri.</p>` : ''}
      <div class="stockage-lignes">${lignes.map(([nom, taux, valeur, detail]) => `
        <div class="stockage-ligne ${taux >= 1 ? 'jauge-bas' : taux >= e.alerte ? 'jauge-moyen' : 'jauge-haut'}">
          <div class="jauge-entete"><strong>${esc(nom)}</strong><span>${esc(valeur)}</span></div>
          <div class="stockage-barre" role="progressbar" aria-label="${esc(nom)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, Math.round(taux * 100))}"><span style="width:${Math.min(100, taux * 100).toFixed(1)}%"></span></div>
          ${detail ? `<small class="aide">${esc(detail)}</small>` : ''}
        </div>`).join('')}</div>
      <p class="aide">L'offre gratuite de Cloudflare R2 donne ${enGo(e.quota)}. ForgeRôle refuse tout nouvel envoi à ${enGo(e.plafond)}, pour ne jamais rien payer, et vous écrit à ${Math.round(e.alerte * 100)}\u00a0%. Sauvegardes limitées à 1 Go ; 50 Mo par fichier ; 200 envois par personne et par jour.${api.mode === 'demo' ? ' En démo, seuls les fichiers enregistrés dans ce navigateur sont comptés.' : ''}</p>
    </section>`;
}

// Tableau de bord du super admin : les chiffres clés de ForgeRôle et ce qui attend une action
async function vueTableau() {
  const r = reglagesForge;
  const [s, abonnements] = await Promise.all([api.statsForge(), r.abonnements_actifs ? api.listAbonnements().catch(() => []) : []]);
  // abonnements dont la fin approche (le plus récent de chaque vitrine)
  const derniers = new Map();
  abonnements.forEach((a) => { if (!derniers.has(a.vitrine_id)) derniers.set(a.vitrine_id, a); });
  const abosARenouveler = [...derniers.values()].filter((a) => { const j = joursAvant(a.fin); return j != null && j >= 0 && j <= 30; }).length;
  const abosActifs = [...derniers.values()].filter((a) => (joursAvant(a.fin) ?? -1) >= 0).length;
  const nb = (v) => Number(v || 0).toLocaleString('fr-FR');
  const tuile = (titre, valeur, detail, lien) => `
    <${lien ? `a href="${lien}"` : 'div'} class="stat-tuile">
      <span class="stat-titre">${esc(titre)}</span>
      <strong class="stat-valeur">${nb(valeur)}</strong>
      ${detail ? `<span class="stat-detail">${detail}</span>` : ''}
    </${lien ? 'a' : 'div'}>`;
  const st = s.stockage;
  const tauxStockage = (Number(st.fichiers) + Number(st.sauvegardes)) / st.plafond;
  const aFaire = [
    s.demandes.nouvelles && `<a href="#demandes">${nb(s.demandes.nouvelles)} nouvelle(s) demande(s) de contact</a>`,
    s.courriels.en_echec && `<a href="#site">${nb(s.courriels.en_echec)} e-mail(s) en échec</a>`,
    tauxStockage >= st.alerte && `<a href="#site">stockage à ${Math.round(tauxStockage * 100)}\u00a0% de la limite gratuite</a>`,
    s.comptes.relances_inactivite && `<a href="#comptes">${nb(s.comptes.relances_inactivite)} compte(s) inactif(s) relancé(s)</a>`,
    s.partenaires?.a_valider && `<a href="#vitrines">${nb(s.partenaires.a_valider)} vitrine(s) à valider</a>`,
    abosARenouveler && `<a href="#abonnements">${nb(abosARenouveler)} abonnement(s) à renouveler dans le mois</a>`,
    s.partenaires?.encarts_bientot_finis && `<a href="#partenaires">${nb(s.partenaires.encarts_bientot_finis)} encart(s) partenaire se termine(nt) dans moins d'un mois</a>`,
  ].filter(Boolean);
  const remplissage = (n, max) => (max ? `${nb(n)} / ${nb(max)}` : nb(n));
  vue.innerHTML = `
    <h1>Tableau de bord</h1>
    ${aFaire.length ? `<div class="encart encart-attention"><strong>À regarder :</strong> ${aFaire.join(' · ')}</div>` : '<p class="encart encart-ok">Rien ne demande votre attention pour l\'instant.</p>'}
    <h2>Comptes</h2>
    <div class="stats-forge">
      ${tuile('Comptes', s.comptes.total, `${nb(s.comptes.nouveaux_30j)} nouveau(x) en 30 jours`, '#comptes')}
      ${tuile('Actifs', s.comptes.actifs_30j, 'connectés ces 30 derniers jours', '#comptes')}
      ${tuile('E-mail non confirmé', s.comptes.non_confirmes, 'inscriptions pas encore finalisées', '#comptes')}
    </div>
    <h2>GN et inscriptions</h2>
    <div class="stats-forge">
      ${tuile('GN publiés', s.gns.publie, `${nb(s.gns.brouillon)} brouillon(s), ${nb(s.gns.termine)} terminé(s)${s.gns.desactive ? `, ${nb(s.gns.desactive)} désactivé(s)` : ''}`, '#gns')}
      ${tuile('Joueurs inscrits', s.inscriptions.joueurs, `${nb(s.inscriptions.pnj)} PNJ, ${nb(s.inscriptions.orgas)} orgas`)}
      ${tuile('Inscriptions récentes', s.inscriptions.nouvelles_30j, 'ces 30 derniers jours')}
      ${tuile('À valider par les orgas', s.inscriptions.a_valider, `${nb(s.inscriptions.liste_attente)} en liste d'attente, ${nb(s.fiches_a_valider)} fiche(s) perso soumise(s)`)}
    </div>
    <h2>Échanges</h2>
    <div class="stats-forge">
      ${tuile('Demandes à traiter', s.demandes.nouvelles + s.demandes.en_cours, `${nb(s.demandes.nouvelles)} nouvelle(s), ${nb(s.demandes.en_cours)} en cours`, '#demandes')}
      ${tuile('Questions aux orgas', s.demandes.questions_gn, 'ouvertes, tous GN confondus')}
      ${tuile('E-mails envoyés', s.courriels.envoyes_30j, `ces 30 derniers jours ; ${nb(s.courriels.en_attente)} en attente`, '#site')}
      ${tuile('Partenaires et assos', s.partenaires?.actifs, `dont ${nb(s.partenaires?.associations)} association(s), ${nb(s.partenaires?.encarts)} encart(s) en cours, ${nb(s.partenaires?.gerants)} gérant(s)`, '#partenaires')}
      ${tuile('Abonnés à la lettre', s.lettres_abonnes, 'lettre d\'infos de ForgeRôle', '#lettres')}
      ${r.abonnements_actifs ? tuile('Abonnements en cours', abosActifs, `${nb(abosARenouveler)} à renouveler dans le mois`, '#abonnements') : ''}
      ${r.dons_actifs ? `<a href="#site" class="stat-tuile"><span class="stat-titre">Dons${r.dons_periode ? ` ${esc(r.dons_periode)}` : ''}</span>
        <strong class="stat-valeur">${euros(r.dons_recus)}</strong>
        <span class="stat-detail">${objectifDonsPct(r)}</span></a>` : ''}
      <a href="#site" class="stat-tuile"><span class="stat-titre">Stockage des fichiers</span>
        <strong class="stat-valeur">${Math.round(tauxStockage * 100)}\u00a0%</strong>
        <span class="stat-detail">de la limite gratuite ; détail dans Réglages du site</span></a>
    </div>
    <h2>Prochains GN</h2>
    ${s.prochains.length ? `<div class="tableau-conteneur"><table class="tableau">
      <thead><tr><th>GN</th><th>Début</th><th>Joueurs</th><th>PNJ</th></tr></thead>
      <tbody>${s.prochains.map((g) => `<tr>
        <td><a href="gn.html?g=${encodeURIComponent(g.slug)}" target="_blank">${esc(g.nom)}</a></td>
        <td>${esc(g.date_debut ? fmtDateCourte(g.date_debut) : '—')}</td>
        <td>${remplissage(g.joueurs, g.places_max)}</td>
        <td>${g.places_pnj ? remplissage(g.pnj, g.places_pnj) : '—'}</td></tr>`).join('')}</tbody>
    </table></div>` : '<p class="vide">Aucun GN publié à venir.</p>'}`;
}

// Réglages du site (super admin) : stockage, dons, e-mails, association, entretien
async function vueSite() {
  const [reglages, courriels, stockage] = await Promise.all([api.getReglages(), api.listCourriels().catch(() => []), api.etatStockage().catch(() => null)]);
  const champReglage = (k, libelle, attrs = '', aide = '') => `<div class="champ"><label for="r-${k}">${esc(libelle)}</label><input id="r-${k}" name="${k}" value="${esc(reglages[k] || '')}" ${attrs}>${aide ? `<small class="aide">${aide}</small>` : ''}</div>`;
  vue.innerHTML = `
    <h1>Réglages du site</h1>
    <p class="aide">Ce qui concerne ForgeRôle dans son ensemble. La création et la gestion des jeux sont dans <a href="#gns">GN</a>.</p>
    ${blocStockage(stockage)}

    <section class="carte">
      <h2>Réglages de ForgeRôle</h2>
      <form id="form-reglages" class="formulaire grille">
        ${champReglage('discord_url', 'Discord de ForgeRôle ou de l\'association', 'type="url" placeholder="https://discord.gg/…"', 'Vide : pas de bloc « Rejoindre la communauté » sur l\'accueil.')}
        <h3 class="pleine">E-mails automatiques</h3>
        ${champReglage('site_url', 'Adresse du site', 'type="url" placeholder="https://forgerole.fr"', 'Sert aux liens « Répondre sur ForgeRôle » des e-mails.')}
        ${champReglage('email_expediteur', 'Adresse d\'envoi', 'type="email" placeholder="ne-pas-repondre@forgerole.fr"', 'Doit être validée dans Brevo. Vide : aucun e-mail ne part.')}
        ${champReglage('nom_expediteur', 'Nom affiché', 'placeholder="ForgeRôle"')}
        <div class="champ"><label for="r-quota">E-mails par 24 heures, au maximum</label><input id="r-quota" name="courriels_par_jour" type="number" min="1" value="${esc(reglages.courriels_par_jour ?? 280)}" required><small class="aide">Offre gratuite de Brevo : 300 par jour. Au-delà, les e-mails attendent et partent le lendemain ; les lettres d'infos passent après les autres.</small></div>
        <h3 class="pleine">Association éditrice <small class="aide">(mentions légales, confidentialité, CGU)</small></h3>
        ${champReglage('asso_nom', 'Nom de l\'association', 'placeholder="Association ForgeRôle"')}
        ${champReglage('asso_rna', 'N° RNA ou SIREN', 'placeholder="W123456789"')}
        ${champReglage('asso_adresse', 'Adresse du siège', '', '')}
        ${champReglage('asso_email', 'E-mail de contact (et données personnelles)', 'type="email"')}
        ${champReglage('asso_telephone', 'Téléphone de l\'association', 'type="tel"', 'Obligatoire dans les mentions légales.')}
        ${champReglage('directeur_publication', 'Directeur ou directrice de la publication', 'placeholder="Nom du ou de la président(e)"')}
        <div class="actions pleine"><button class="bouton" type="submit">Enregistrer</button></div>
      </form>
      <h3>Serveur Discord de ForgeRôle</h3>
      ${(() => {
        const b = reglages.discord_bot || {};
        return b.guild
          ? `<p>Serveur connecté : <strong>${esc(b.guild_nom || b.guild)}</strong>. Le bot y a créé les salons et les rôles (Admin ForgeRôle, Modération, Orga, Association, Partenaire, Joueur), annonce chaque GN publié dans #calendrier-des-gn et chaque nouvelle demande dans #alertes (sans nom ni e-mail).</p>
             <p><button type="button" class="bouton bouton-secondaire" id="discord-installer">Recréer les salons et rôles manquants</button>
             <button type="button" class="lien lien-danger" id="discord-forge-deconnecter">Déconnecter</button></p>`
          : `<p class="aide">Invitez le bot ForgeRôle sur le serveur Discord de ForgeRôle : il crée les catégories, salons, forums et rôles, puis donne les rôles selon le site. Activez d'abord la « communauté » dans les paramètres du serveur (pour les forums et le salon d'annonces).</p>
             <p><button type="button" class="bouton bouton-secondaire" id="discord-forge-connecter">Connecter le serveur ForgeRôle</button></p>`;
      })()}
      <details class="journal-courriels">
        <summary><strong>Derniers e-mails automatiques</strong> <span class="aide">(${courriels.length})</span></summary>
        ${api.mode === 'demo' ? '<p class="aide">En démo, aucun e-mail ne part : ils restent ici, pour voir ce qui serait envoyé.</p>' : ''}
        <div class="tableau-conteneur"><table class="tableau">
          <thead><tr><th>Date</th><th>À</th><th>Sujet</th><th>État</th></tr></thead>
          <tbody>${courriels.map((c) => `<tr><td>${esc(dateHeure(c.created_at))}</td><td>${esc(c.destinataire)}</td><td>${esc(c.sujet)}</td>
            <td>${c.envoye_le ? '<span class="badge badge-valide">Envoyé</span>' : c.erreur ? `<span class="badge badge-vide" title="${esc(c.erreur)}">Échec (${c.essais} essai(s))</span>` : '<span class="badge badge-attente">En attente</span>'}</td></tr>`).join('') || '<tr><td colspan="4" class="vide">Aucun e-mail pour l\'instant.</td></tr>'}</tbody>
        </table></div>
      </details>
      <h3>Entretien RGPD</h3>
      <ul class="aide">
        <li>Santé, régime et contact d'urgence : effacés 3 mois après le dernier GN de la personne, sauf si elle est inscrite à un GN en cours ou à venir, ou les a mis à jour il y a moins de 3 mois.</li>
        <li>Comptes sans connexion depuis 2 ans : e-mail de rappel un mois avant, dernier rappel 7 jours avant, puis suppression. Jamais pour un admin ForgeRôle ni pour un compte inscrit à un GN en cours ou à venir ; une connexion annule tout.</li>
      </ul>
      <p class="aide">En mode réel, cet entretien tourne seul chaque nuit et envoie aussi les rappels de tâches (3 jours avant l'échéance). Le suivi des comptes relancés est dans <a href="#comptes">Comptes</a>.</p>
      <button type="button" class="bouton bouton-secondaire" id="rgpd">Lancer l'entretien maintenant</button>
    </section>
    ${carteDonsHtml(reglages)}
    ${carteAbonnementsHtml(reglages)}`;
  brancherCartesSoutien(reglages);

  document.getElementById('rgpd').onclick = (e) => action(e.target, async () => {
    const r = await api.entretienQuotidien();
    const enErreur = Object.keys(r).filter((k) => r[k]?.erreur);
    if (enErreur.length) { console.error(r); throw new Error(`Entretien fait en partie. Étapes en échec : ${enErreur.join(', ').replaceAll('_', ' ')}.`); }
    const bilan = [r.rappels_taches && `${r.rappels_taches} rappel(s) de tâche`, r.profils_nettoyes && `${r.profils_nettoyes} profil(s) nettoyé(s)`, r.relances && `${r.relances} rappel(s) d'inactivité`, r.suppressions && `${r.suppressions} compte(s) inactif(s) supprimé(s)`].filter(Boolean);
    toast(bilan.length ? `${bilan.join(', ')}.` : 'Rien à faire pour l\'instant.');
  });
  const brancher = (id, f) => { const b = document.getElementById(id); if (b) b.onclick = (e) => f(e.target); };
  brancher('discord-forge-connecter', (b) => action(b, async () => { location.href = await api.discordLien('forge'); }));
  brancher('discord-installer', (b) => action(b, () => api.discordInstallerForge(), 'Salons et rôles vérifiés.'));
  brancher('discord-forge-deconnecter', (b) => {
    if (!confirm('Déconnecter le serveur ForgeRôle ? Le bot n\'y donnera plus de rôles ni d\'alertes (rien n\'est effacé sur Discord).')) return;
    action(b, async () => { await api.discordDeconnecterForge(); await vueSite(); }, 'Serveur déconnecté.');
  });
  const fr = document.getElementById('form-reglages');
  fr.onsubmit = (e) => {
    e.preventDefault();
    action(e.submitter, () => api.saveReglages(lireFormulaire(fr)), 'Réglages enregistrés.');
  };
}

// ---------------------------------------------------------------------
//  Dons et soutien, abonnements des vitrines : deux interrupteurs des Réglages du site,
//  éteints par défaut. Éteints, rien sur le site ne parle d'argent. Paiements sur HelloAsso seulement.
// ---------------------------------------------------------------------
const CHAMPS_COUT = [['libelle', 'Poste (domaine, hébergement…)'], ['montant', 'Montant (€)', 'number']];
const CHAMPS_TARIF = [['nom', 'Formule'], ['pour', 'Pour', 'select', POUR_TARIF], ['prix', 'Prix (ex. : 60 € / an)'],
  ['encart', 'Encart', 'select', { '': 'Sans encart', oui: 'Avec encart' }], ['url', 'Lien de paiement HelloAsso', 'url'], ['description', 'Ce qui est compris', 'long']];

function carteDonsHtml(r) {
  const couts = Array.isArray(r.dons_couts) ? r.dons_couts : [];
  const donateurs = Array.isArray(r.dons_donateurs) ? r.dons_donateurs : [];
  return `
    <section class="carte" id="carte-dons">
      <h2>Dons et soutien</h2>
      <form id="form-dons" class="formulaire grille">
        <label class="case pleine interrupteur"><input type="checkbox" name="dons_actifs"${r.dons_actifs ? ' checked' : ''}> <strong>Activer les dons</strong></label>
        <p class="pleine aide">Éteint : rien sur le site ne parle de dons. Allumé : page publique <a href="soutenir.html" target="_blank">Soutenir ForgeRôle</a>, lien « Soutenir » en pied de page, encart avec la jauge sur l'accueil, et paragraphe « Dons » dans les CGU et la confidentialité.</p>
        <div class="champ"><label for="r-don">Lien de dons HelloAsso</label><input id="r-don" name="don_url" type="url" value="${esc(r.don_url || '')}" placeholder="https://www.helloasso.com/associations/…/formulaires/…"><small class="aide">Le paiement se fait sur HelloAsso, ForgeRôle ne voit aucune donnée bancaire.</small></div>
        <div class="champ"><label for="r-don-texte">Texte d'appel aux dons</label><input id="r-don-texte" name="don_texte" value="${esc(r.don_texte || '')}" placeholder="ForgeRôle est gratuit et sans publicité…"></div>
        <h3 class="pleine">La jauge <small class="aide">(100 % = coûts de la période couverts)</small></h3>
        <div class="champ"><label for="r-dons-periode">Période</label><input id="r-dons-periode" name="dons_periode" value="${esc(r.dons_periode || '')}" maxlength="60" placeholder="2027"></div>
        <div class="champ"><label for="r-dons-recus">Montant reçu sur la période (€)</label><input id="r-dons-recus" name="dons_recus" type="number" min="0" step="0.01" value="${esc(r.dons_recus ?? 0)}"><small class="aide">À mettre à jour à la main depuis HelloAsso (date de mise à jour notée toute seule).</small></div>
        <div class="champ pleine"><label>Coûts de la période</label>
          <div class="lignes-edition" id="r-couts">${lignesHtml(couts, CHAMPS_COUT)}</div>
          <button type="button" class="bouton bouton-secondaire bouton-petit" data-ajouter-ligne="r-couts">Ajouter un poste</button>
          <small class="aide">Affichés sur la page Soutenir ; leur total fait 100 % de la jauge. Sans coût saisi, pas de jauge.</small></div>
        <div class="champ pleine" id="r-dons-apercu">${jaugeDonsHtml(r)}</div>
        <h3 class="pleine">Remerciements <small class="aide">(facultatif)</small></h3>
        <div class="champ pleine"><label for="r-dons-merci">Mot de remerciement</label><textarea data-md id="r-dons-merci" name="dons_merci" rows="3" maxlength="2000">${esc(r.dons_merci || '')}</textarea></div>
        <div class="champ pleine"><label for="r-donateurs">Donateurs nommés sur la page (un par ligne)</label><textarea id="r-donateurs" name="donateurs" rows="4">${esc(donateurs.join('\n'))}</textarea>
          <small class="aide">Seulement les personnes qui ont donné leur accord (par exemple la case « publier mon nom » de HelloAsso). Retirez un nom dès qu'on vous le demande.</small></div>
        <div class="actions pleine"><button class="bouton" type="submit">Enregistrer</button></div>
      </form>
    </section>`;
}

function carteAbonnementsHtml(r) {
  const tarifs = (Array.isArray(r.tarifs) ? r.tarifs : []).map((t) => ({ ...t, encart: t.encart ? 'oui' : '' }));
  return `
    <section class="carte" id="carte-abonnements">
      <h2>Abonnements partenaires et associations</h2>
      <form id="form-abonnements" class="formulaire grille">
        <label class="case pleine interrupteur"><input type="checkbox" name="abonnements_actifs"${r.abonnements_actifs ? ' checked' : ''}> <strong>Activer les abonnements</strong></label>
        <p class="pleine aide">Éteint : les vitrines restent gratuites, sans aucune mention de tarif. Allumé : page publique <a href="tarifs.html" target="_blank">Tarifs</a>, onglet « Abonnement » dans Ma vitrine (état, date de fin, lien de paiement), page <a href="#abonnements">Abonnements</a> dans votre menu, rappel par e-mail aux gérants 30 jours avant la fin, et paragraphe « Abonnements » dans les CGU.</p>
        <div class="champ pleine"><label for="r-tarifs-texte">Présentation de la page Tarifs</label><textarea data-md id="r-tarifs-texte" name="tarifs_texte" rows="3" maxlength="3000" placeholder="La vitrine est gratuite. Les formules ajoutent…">${esc(r.tarifs_texte || '')}</textarea></div>
        <div class="champ pleine"><label>Formules</label>
          <div class="lignes-edition" id="r-tarifs">${lignesHtml(tarifs, CHAMPS_TARIF)}</div>
          <button type="button" class="bouton bouton-secondaire bouton-petit" data-ajouter-ligne="r-tarifs">Ajouter une formule</button>
          <small class="aide">Exemples : « Encart annuel » (partenaires, avec encart), « Adhésion » (associations). Le lien HelloAsso s'affiche dans Ma vitrine des gérants concernés.</small></div>
        <div class="actions pleine"><button class="bouton" type="submit">Enregistrer</button></div>
      </form>
    </section>`;
}

// ajout / retrait de lignes dans les petites listes (coûts, formules) sans recharger la page
function brancherListes(form, champs) {
  form.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.ajouterLigne) {
      const zone = document.getElementById(b.dataset.ajouterLigne);
      zone.insertAdjacentHTML('beforeend', lignesHtml([{}], champs[b.dataset.ajouterLigne]));
      zone.lastElementChild.querySelector('input, select')?.focus();
    } else if (b.dataset.retirer !== undefined) {
      b.closest('.ligne-edition').remove();
    }
  });
}

function brancherCartesSoutien(r) {
  const fd = document.getElementById('form-dons');
  const fa = document.getElementById('form-abonnements');
  brancherListes(fd, { 'r-couts': CHAMPS_COUT });
  brancherListes(fa, { 'r-tarifs': CHAMPS_TARIF });
  fd.onsubmit = (e) => {
    e.preventDefault();
    const f = lireFormulaire(fd);
    const recus = Math.max(0, Number(String(f.dons_recus || 0).replace(',', '.')) || 0);
    const d = {
      dons_actifs: fd.dons_actifs.checked, don_url: f.don_url, don_texte: f.don_texte, dons_periode: f.dons_periode, dons_recus: recus,
      dons_couts: lireLignes(document.getElementById('r-couts')).filter((c) => c.libelle).map((c) => ({ libelle: c.libelle, montant: Math.max(0, Number(c.montant) || 0) })),
      dons_merci: f.dons_merci, dons_donateurs: String(f.donateurs || '').split('\n').map((n) => n.trim()).filter(Boolean).slice(0, 500),
    };
    if (recus !== Number(r.dons_recus || 0) || !r.dons_maj_le) d.dons_maj_le = new Date().toISOString().slice(0, 10);
    if (d.dons_actifs && !/^https?:\/\//.test(d.don_url || '')) toast('Pensez au lien HelloAsso : sans lui, la page Soutenir n\'a pas de bouton de don.', 'erreur');
    action(e.submitter, async () => {
      await api.saveReglages(d);
      Object.assign(r, d);
      reglagesForge = { ...reglagesForge, ...d };
      document.getElementById('r-dons-apercu').innerHTML = jaugeDonsHtml(r);
    }, 'Dons enregistrés.');
  };
  fa.onsubmit = (e) => {
    e.preventDefault();
    const f = lireFormulaire(fa);
    const d = {
      abonnements_actifs: fa.abonnements_actifs.checked, tarifs_texte: f.tarifs_texte,
      tarifs: lireLignes(document.getElementById('r-tarifs')).filter((t) => t.nom).map((t) => ({ ...t, pour: t.pour || 'tous', encart: t.encart === 'oui' })),
    };
    if (d.tarifs.some((t) => t.url && !/^https:\/\//.test(t.url))) { toast('Les liens de paiement doivent commencer par https://', 'erreur'); return; }
    action(e.submitter, async () => {
      await api.saveReglages(d);
      reglagesForge = { ...reglagesForge, ...d };
      dessinerMenu('site');
    }, 'Abonnements enregistrés.');
  };
}

const objectifDonsPct = (r) => {
  const total = (Array.isArray(r.dons_couts) ? r.dons_couts : []).reduce((t, c) => t + (Number(c.montant) || 0), 0);
  return total ? `${Math.round((Number(r.dons_recus || 0) / total) * 100)}\u00a0% des coûts (${euros(total)})` : 'aucun coût saisi pour la jauge';
};

// Abonnements (Admin ForgeRôle) : un par paiement reçu sur HelloAsso. Avec encart, il fixe la fin de l'encart.
const dansUnAnMoinsUnJour = (debut) => {
  const d = new Date(`${debut || new Date().toISOString().slice(0, 10)}T12:00:00`);
  d.setFullYear(d.getFullYear() + 1);
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
};
async function vueAbonnements(ouvert) {
  const [liste, vitrines] = await Promise.all([api.listAbonnements(), api.listPartenaires()]);
  const r = reglagesForge;
  const formules = Array.isArray(r.tarifs) ? r.tarifs.filter((t) => t?.nom) : [];
  // dernier abonnement de chaque vitrine (c'est lui qui compte pour l'état et le rappel)
  const parVitrine = new Map();
  liste.forEach((a) => { if (!parVitrine.has(a.vitrine_id)) parVitrine.set(a.vitrine_id, a); });
  const aRenouveler = [...parVitrine.values()].filter((a) => { const j = joursAvant(a.fin); return j != null && j >= 0 && j <= 30; });
  let choisi = null;
  if (ouvert === 'nouveau') choisi = { debut: new Date().toISOString().slice(0, 10), encart: false };
  else if (ouvert?.startsWith('renouveler-')) {
    const a = liste.find((x) => x.id === ouvert.slice(11));
    if (a) {
      const debut = new Date(`${a.fin}T12:00:00`);
      debut.setDate(debut.getDate() + 1);
      const d0 = debut.toISOString().slice(0, 10);
      choisi = { vitrine_id: a.vitrine_id, formule: a.formule, montant: a.montant, encart: a.encart, debut: d0 };
    }
  } else if (ouvert) choisi = liste.find((x) => x.id === ouvert) || null;
  if (choisi && !choisi.fin) choisi.fin = dansUnAnMoinsUnJour(choisi.debut);
  const optionsVitrines = vitrines.map((v) => `<option value="${esc(v.id)}"${choisi?.vitrine_id === v.id ? ' selected' : ''}>${esc(v.nom)} (${esc(GENRES_VITRINE[v.genre] || 'Partenaire')})</option>`).join('');
  vue.innerHTML = `
    <h1>Abonnements</h1>
    ${r.abonnements_actifs ? '' : '<p class="encart encart-attention">Les abonnements sont éteints (Réglages du site) : rien n\'en paraît sur le site, et aucun rappel ne part.</p>'}
    <p class="aide">Quand un partenaire ou une association a payé sur HelloAsso, enregistrez ici son abonnement. Ses gérants voient l'état et la date de fin dans « Ma vitrine », et reçoivent un rappel par e-mail 30 jours avant la fin. Un abonnement « avec encart » met le partenaire en avant sur les pages publiques jusqu'à la fin : ensuite l'encart s'arrête tout seul, la vitrine reste.</p>
    ${aRenouveler.length ? `<div class="encart encart-attention"><strong>À renouveler dans le mois :</strong> ${aRenouveler.map((a) => esc(a.partenaires?.nom || '?')).join(', ')}</div>` : ''}
    <p><a class="bouton" href="#abonnements/nouveau">Enregistrer un abonnement</a></p>
    ${choisi ? `
    <form id="form-abonnement" class="carte formulaire grille">
      <h2 class="pleine">${choisi.id ? 'Modifier l\'abonnement' : 'Nouvel abonnement'}</h2>
      <div class="champ"><label for="ab-vitrine">Vitrine <span class="requis">*</span></label><select id="ab-vitrine" name="vitrine_id" required><option value="">Choisir…</option>${optionsVitrines}</select></div>
      <div class="champ"><label for="ab-formule">Formule <span class="requis">*</span></label><input id="ab-formule" name="formule" list="ab-formules" value="${esc(choisi.formule || '')}" maxlength="120" required>
        <datalist id="ab-formules">${formules.map((t) => `<option value="${esc(t.nom)}">`).join('')}</datalist></div>
      <div class="champ"><label for="ab-montant">Montant payé (€)</label><input id="ab-montant" name="montant" type="number" min="0" step="0.01" value="${esc(choisi.montant ?? '')}"></div>
      <div class="champ"><label for="ab-paye">Payé le</label><input id="ab-paye" name="paye_le" type="date" value="${esc(choisi.paye_le || '')}"></div>
      <div class="champ"><label for="ab-debut">Début <span class="requis">*</span></label><input id="ab-debut" name="debut" type="date" value="${esc(choisi.debut || '')}" required></div>
      <div class="champ"><label for="ab-fin">Fin <span class="requis">*</span></label><input id="ab-fin" name="fin" type="date" value="${esc(choisi.fin || '')}" required><small class="aide">Un an par défaut.</small></div>
      <label class="case pleine"><input type="checkbox" name="encart"${choisi.encart ? ' checked' : ''}> Comprend un encart sur les pages publiques jusqu'à la fin</label>
      <div class="champ pleine"><label for="ab-note">Note (visible des gérants)</label><input id="ab-note" name="note" value="${esc(choisi.note || '')}" maxlength="1000" placeholder="Ex. : n° de commande HelloAsso"></div>
      <div class="actions pleine"><button class="bouton" type="submit">Enregistrer</button> <a class="bouton bouton-secondaire" href="#abonnements">Annuler</a>
        ${choisi.id ? '<button type="button" class="lien lien-danger" id="ab-supprimer">Supprimer</button>' : ''}</div>
    </form>` : ''}
    <div class="tableau-conteneur"><table class="tableau">
      <thead><tr><th>Vitrine</th><th>Formule</th><th>Montant</th><th>Période</th><th>État</th><th></th></tr></thead>
      <tbody>${liste.map((a) => {
        const dernier = parVitrine.get(a.vitrine_id) === a;
        const [libelle, classe] = dernier ? etatAbonnement([a]) : ['Ancien', 'badge-vide'];
        return `<tr><td><a href="${esc(lienVitrine(a.partenaires || {}))}" target="_blank">${esc(a.partenaires?.nom || '?')}</a></td>
          <td>${esc(a.formule)}${a.encart ? ' <span class="badge badge-mj">encart</span>' : ''}</td>
          <td>${a.montant != null ? euros(a.montant) : '—'}</td>
          <td>${esc(fmtDateCourte(a.debut))} → ${esc(fmtDateCourte(a.fin))}</td>
          <td><span class="badge ${classe}">${esc(libelle)}</span>${a.rappel_le ? ' <small class="aide" title="Rappel envoyé aux gérants">✉ rappel envoyé</small>' : ''}</td>
          <td><a href="#abonnements/${esc(a.id)}">Modifier</a>${dernier ? ` · <a href="#abonnements/renouveler-${esc(a.id)}">Renouveler</a>` : ''}</td></tr>`;
      }).join('') || '<tr><td colspan="6" class="vide">Aucun abonnement pour l\'instant.</td></tr>'}</tbody>
    </table></div>`;
  const form = document.getElementById('form-abonnement');
  if (!form) return;
  // fin préremplie à un an quand on change le début d'un nouvel abonnement
  if (!choisi.id) form.debut.onchange = () => { form.fin.value = dansUnAnMoinsUnJour(form.debut.value); };
  form.formule.onchange = () => {
    const t = formules.find((x) => x.nom === form.formule.value);
    if (t) form.encart.checked = !!t.encart;
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const f = lireFormulaire(form);
    if (f.fin < f.debut) { toast('La fin doit suivre le début.', 'erreur'); return; }
    action(e.submitter, async () => {
      await api.saveAbonnement({ ...(choisi.id ? { id: choisi.id } : {}), ...f, encart: form.encart.checked });
      location.hash = '#abonnements';
    }, 'Abonnement enregistré.');
  };
  const sup = document.getElementById('ab-supprimer');
  if (sup) sup.onclick = () => {
    if (!confirm('Supprimer cet abonnement ? S\'il comprenait un encart, l\'encart s\'arrête.')) return;
    action(sup, async () => { await api.deleteAbonnement(choisi.id); location.hash = '#abonnements'; }, 'Abonnement supprimé.');
  };
}

// Onglet « Abonnement » de Ma vitrine (gérants) : état, historique, formules et liens de paiement
async function abonnementVitrineHtml(v) {
  const r = reglagesForge;
  if (!r.abonnements_actifs) return '';
  const abonnements = await api.abonnementsVitrine(v.id).catch(() => []);
  const [libelle, classe, dernier] = etatAbonnement(abonnements);
  const formules = tarifsPour(r, v.genre);
  return `
    <section class="carte panneau" data-panneau="abonnement">
      <h2>Mon abonnement</h2>
      <p><span class="badge ${classe}">${esc(libelle)}</span>${dernier ? ` · ${esc(dernier.formule)}${dernier.encart ? ', avec encart sur les pages publiques' : ''}` : ''}</p>
      <p class="aide">Votre vitrine reste en ligne et gratuite quoi qu'il arrive.${dernier?.encart ? ' À la fin de l\'abonnement, seul l\'encart s\'arrête.' : ''} Un rappel vous est envoyé par e-mail 30 jours avant la fin.</p>
      ${dernier?.note ? `<p class="aide">Note : ${esc(dernier.note)}</p>` : ''}
      ${formules.length ? `<h3>${dernier ? 'Renouveler ou changer de formule' : 'Les formules'}</h3>
      <div class="grille-tarifs">${formules.map((t) => `
        <article class="carte tarif"><h3>${esc(t.nom)}</h3><p class="tarif-prix">${esc(t.prix || 'Sur demande')}</p>
          ${t.encart ? '<p><span class="etiquette ok">Encart sur les pages publiques</span></p>' : ''}
          ${t.description ? `<p>${esc(t.description)}</p>` : ''}
          ${/^https:\/\//.test(t.url || '') ? `<a class="bouton" href="${esc(t.url)}" target="_blank" rel="noopener">Payer sur HelloAsso ↗</a>` : '<p class="aide"><a href="contact.html?motif=partenariat" target="_blank">Nous écrire</a></p>'}
        </article>`).join('')}</div>
      <p class="aide">Le paiement se fait sur HelloAsso (ForgeRôle ne voit aucune donnée bancaire). L'équipe active ensuite votre formule ici, sous quelques jours. <a href="tarifs.html" target="_blank">Voir la page Tarifs</a>.</p>` : '<p class="aide">Pas de formule proposée pour l\'instant.</p>'}
      ${abonnements.length > 1 ? `<details><summary>Historique (${abonnements.length})</summary><ul>${abonnements.map((a) => `<li>${esc(a.formule)} : ${esc(fmtDateCourte(a.debut))} → ${esc(fmtDateCourte(a.fin))}${a.montant != null ? `, ${euros(a.montant)}` : ''}</li>`).join('')}</ul></details>` : ''}
    </section>`;
}

// ---------------------------------------------------------------------
//  Partenaires (super admin) : annuaire public et encarts sur les pages publiques
// ---------------------------------------------------------------------
const dansUnAn = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
};
function etatEncart(p) {
  if (!p.encart_jusqu_au) return '<span class="aide">—</span>';
  if (!encartActif(p)) return `<span class="badge badge-vide">Terminé le ${esc(fmtDateCourte(p.encart_jusqu_au))}</span>`;
  const j = joursAvant(p.encart_jusqu_au);
  return `<span class="badge ${j <= 30 ? 'badge-attente' : 'badge-valide'}">Jusqu'au ${esc(fmtDateCourte(p.encart_jusqu_au))}</span>`;
}

async function vuePartenaires(ouvert) {
  const [liste, gerants, comptes, aValider] = await Promise.all([api.listPartenaires(), api.listGerants().catch(() => []),
    api.listComptes(null).catch(() => []), api.listVitrinesAValider().catch(() => [])]);
  const compte = (uid) => comptes.find((x) => x.id === uid) || {};
  const gerantsDe = (pid) => gerants.filter((g) => g.vitrine_id === pid);
  let prerempli = null;
  try { prerempli = JSON.parse(sessionStorage.getItem('forge-partenaire-demande') || 'null'); } catch (e) { prerempli = null; }
  sessionStorage.removeItem('forge-partenaire-demande');
  const choisi = ouvert === 'nouveau' ? { actif: true, categorie: 'autre', genre: 'partenaire', ...(prerempli || {}) } : liste.find((p) => p.id === ouvert) || null;
  const options = (sel) => Object.entries(CATEGORIES_PARTENAIRE).map(([k, l]) => `<option value="${k}"${sel === k ? ' selected' : ''}>${esc(l)}</option>`).join('');
  vue.innerHTML = `
    <h1>Partenaires et associations</h1>
    <p class="aide">Artisans, costumiers, lieux, boutiques, affiliés et associations : chacun a sa <strong>page dédiée</strong> et apparaît dans l'<a href="partenaires.html" target="_blank">annuaire public</a>. Donnez-leur un ou plusieurs <strong>gérants</strong> (comptes ForgeRôle) : ils modifient eux-mêmes leur page depuis « Ma vitrine », et vous validez chaque modification dans <a href="#vitrines">Vitrines à valider</a>${aValider.length ? ` <span class="compteur">${aValider.length}</span>` : ''}. Avec un <strong>encart</strong> (forfait annuel), un partenaire est aussi mis en avant, à tour de rôle, en bas des pages publiques. Jamais dans les espaces joueurs ou orgas, et sans aucun cookie ni suivi des clics.</p>
    ${choisi ? '' : '<p><a class="bouton" href="#partenaires/nouveau">Ajouter un partenaire ou une association</a></p>'}
    ${choisi ? `
    <form id="form-partenaire" class="formulaire grille carte">
      <h2 class="pleine">${choisi.id ? `Modifier « ${esc(choisi.nom)} »` : 'Nouvelle vitrine'}</h2>
      <div class="champ"><label for="p-genre">Type</label><select id="p-genre" name="genre">${Object.entries(GENRES_VITRINE).map(([k, l]) => `<option value="${k}"${(choisi.genre || 'partenaire') === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
      <div class="champ"><label for="p-nom">Nom <span class="requis">*</span></label><input id="p-nom" name="nom" value="${esc(choisi.nom || '')}" maxlength="120" required></div>
      <div class="champ" id="p-champ-cat"><label for="p-cat">Catégorie</label><select id="p-cat" name="categorie">${options(choisi.categorie || 'autre')}</select></div>
      <div class="champ"><label for="p-slug">Adresse de la page</label><input id="p-slug" name="slug" value="${esc(choisi.slug || '')}" pattern="[a-z0-9\\-]{2,80}" placeholder="Tirée du nom si vide"><small class="aide">vitrine.html?v=…${choisi.slug ? ` · <a href="${esc(lienVitrine(choisi))}" target="_blank">voir la page</a>` : ''}</small></div>
      <div class="champ"><label for="p-ville">Ville ou région</label><input id="p-ville" name="ville" value="${esc(choisi.ville || '')}" maxlength="120"></div>
      <div class="champ"><label for="p-site">Site web</label><input id="p-site" name="site_url" type="url" value="${esc(choisi.site_url || '')}" placeholder="https://…"></div>
      <div class="champ pleine"><label for="p-accroche">Accroche</label><input id="p-accroche" name="accroche" value="${esc(choisi.accroche || '')}" maxlength="160" placeholder="Une phrase : ce qu'ils font"><small>Affichée dans l'encart (160 caractères maximum).</small></div>
      <div class="champ pleine"><label for="p-desc">Présentation</label><textarea data-md id="p-desc" name="description" rows="4" maxlength="5000">${esc(choisi.description || '')}</textarea></div>
      <div class="champ"><label for="p-logo">Logo</label>
        ${choisi.logo_url ? `<p class="apercu-image"><img src="${esc(choisi.logo_url)}" alt="Logo actuel" class="apercu-logo"> <label><input type="checkbox" name="retirer_logo"> Retirer</label></p>` : ''}
        <input id="p-logo" name="logo" type="file" accept="image/*"><small>Carré de préférence, réduit automatiquement.</small></div>
      <div class="champ"><label for="p-encart">Encart sur les pages publiques jusqu'au</label>
        <div class="en-ligne"><input id="p-encart" name="encart_jusqu_au" type="date" value="${esc(choisi.encart_jusqu_au || '')}">
        <button type="button" class="lien" id="p-un-an">Forfait d'un an à partir d'aujourd'hui</button></div>
        <small>Vide : présent dans l'annuaire seulement.</small></div>
      <div class="champ pleine"><label class="case"><input type="checkbox" name="actif"${choisi.actif !== false ? ' checked' : ''}> Visible dans l'annuaire</label></div>
      <div class="champ pleine" id="p-champ-gn"><label class="case"><input type="checkbox" name="peut_creer_gn"${choisi.peut_creer_gn ? ' checked' : ''}> Cette association peut créer elle-même ses GN</label>
        <small>Ses gérants créent des GN rattachés à l'association (en brouillon, avec eux comme ORGA+) et peuvent les publier.</small></div>
      <div class="actions pleine"><a class="bouton bouton-secondaire" href="#partenaires">Annuler</a><button class="bouton" type="submit">Enregistrer</button>
        ${choisi.id ? '<button type="button" class="lien lien-danger" id="p-suppr">Supprimer</button>' : ''}</div>
    </form>
    ${choisi.id ? `
    <section class="carte" id="p-gerants">
      <h2>Gérants de la page</h2>
      <p class="aide">Ils voient « Ma vitrine » dans leur menu et proposent des modifications, que vous validez.</p>
      ${gerantsDe(choisi.id).length ? `<ul>${gerantsDe(choisi.id).map((g) => `<li>${esc(nomComplet(compte(g.user_id)) || '?')} <small class="aide">${esc(compte(g.user_id).email || '')}</small>
        <button type="button" class="lien lien-danger" data-retirer-gerant="${esc(g.user_id)}">Retirer</button></li>`).join('')}</ul>` : '<p class="vide">Aucun gérant : vous êtes seul à pouvoir modifier cette page.</p>'}
      <form id="form-gerant" class="formulaire en-ligne">
        <select name="user_id" aria-label="Compte à nommer gérant" required><option value="">Choisir un compte…</option>${comptes.filter((x) => !gerantsDe(choisi.id).some((g) => g.user_id === x.id))
          .sort((a, b) => nomComplet(a).localeCompare(nomComplet(b))).map((x) => `<option value="${esc(x.id)}"${choisi.gerant_propose === x.id ? ' selected' : ''}>${esc(nomComplet(x))} (${esc(x.email)})</option>`).join('')}</select>
        <button class="bouton bouton-secondaire" type="submit">Nommer gérant</button>
      </form>
    </section>` : ''}` : ''}
    <div class="tableau-conteneur"><table class="tableau">
      <thead><tr><th>Nom</th><th>Type</th><th>Ville</th><th>Gérants</th><th>Encart</th><th>Annuaire</th><th></th></tr></thead>
      <tbody>${liste.map((p) => `<tr${choisi?.id === p.id ? ' class="ligne-active"' : ''}>
        <td><strong>${esc(p.nom)}</strong> <a href="${esc(lienVitrine(p))}" target="_blank" class="aide">page</a>${p.site_url ? ` · <a href="${esc(p.site_url)}" target="_blank" rel="noopener" class="aide">site ↗</a>` : ''}
          ${aValider.some((b) => b.vitrine_id === p.id) ? `<br><a href="#vitrines/${esc(p.id)}" class="badge badge-attente">Modifications à valider</a>` : ''}</td>
        <td>${p.genre === 'association' ? `Association${p.peut_creer_gn ? '<br><small class="aide">crée ses GN</small>' : ''}` : esc(CATEGORIES_PARTENAIRE[p.categorie] || p.categorie)}</td>
        <td>${esc(p.ville || '')}</td>
        <td>${gerantsDe(p.id).map((g) => esc(nomComplet(compte(g.user_id)) || '?')).join('<br>') || '<span class="vide">—</span>'}</td>
        <td>${etatEncart(p)}</td>
        <td>${p.actif !== false ? '<span class="badge badge-valide">Visible</span>' : '<span class="badge badge-vide">Masqué</span>'}</td>
        <td><a href="#partenaires/${esc(p.id)}">Modifier</a></td></tr>`).join('') || '<tr><td colspan="7" class="vide">Aucun partenaire pour l\'instant.</td></tr>'}</tbody>
    </table></div>`;
  const form = document.getElementById('form-partenaire');
  if (!form) return;
  if (prerempli) form.insertAdjacentHTML('afterbegin', `<p class="encart pleine">Fiche préremplie à partir de la demande de partenariat : relisez-la avant d'enregistrer.${prerempli.gerant_propose ? ' Le demandeur a un compte : il deviendra gérant de la page.' : ''}</p>`);
  // une association n'a pas de catégorie ; seule une association peut créer ses GN
  const selonGenre = () => {
    const asso = form.genre.value === 'association';
    document.getElementById('p-champ-cat').hidden = asso;
    document.getElementById('p-champ-gn').hidden = !asso;
  };
  form.genre.onchange = selonGenre;
  selonGenre();
  const formGerant = document.getElementById('form-gerant');
  if (formGerant) {
    formGerant.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, async () => { await api.ajouterGerant(choisi.id, formGerant.user_id.value); await vuePartenaires(choisi.id); }, 'Gérant nommé : « Ma vitrine » apparaît dans son menu.');
    };
  }
  vue.querySelectorAll('[data-retirer-gerant]').forEach((b) => {
    b.onclick = () => {
      if (!confirm('Retirer ce gérant ? Il ne pourra plus modifier la page.')) return;
      action(b, async () => { await api.retirerGerant(choisi.id, b.dataset.retirerGerant); await vuePartenaires(choisi.id); }, 'Gérant retiré.');
    };
  });
  document.getElementById('p-un-an').onclick = () => { form.encart_jusqu_au.value = dansUnAn(); };
  form.onsubmit = (e) => {
    e.preventDefault();
    const d = lireFormulaire(form);
    const site = (d.site_url || '').trim();
    if (site && !/^https?:\/\//.test(site)) { toast('Le site doit commencer par https://', 'erreur'); return; }
    const asso = d.genre === 'association';
    const champs = {
      ...(choisi.id ? { id: choisi.id } : {}),
      nom: d.nom.trim(), genre: d.genre, categorie: asso ? 'association' : d.categorie, ville: d.ville || null, site_url: site || null, accroche: d.accroche || null,
      description: d.description || null, encart_jusqu_au: d.encart_jusqu_au || null, actif: form.actif.checked,
      slug: d.slug || choisi.slug || null, peut_creer_gn: asso && form.peut_creer_gn.checked,
    };
    action(e.submitter, async () => {
      let logo;
      if (form.retirer_logo?.checked) logo = null;
      if (form.logo.files[0]) logo = await redimensionnerImage(form.logo.files[0], 300, 'image/png');
      const pid = await api.savePartenaire(champs, logo);
      if (!choisi.id && choisi.gerant_propose && pid) await api.ajouterGerant(pid, choisi.gerant_propose);
      location.hash = choisi.id ? '#partenaires' : `#partenaires/${pid}`;
    }, 'Vitrine enregistrée.');
  };
  const suppr = document.getElementById('p-suppr');
  if (suppr) {
    suppr.onclick = () => {
      if (!confirm(`Supprimer « ${choisi.nom} » de l'annuaire ? Pour le cacher seulement, décochez plutôt « Visible dans l'annuaire ».`)) return;
      action(suppr, async () => { await api.deletePartenaire(choisi.id); location.hash = '#partenaires'; }, 'Partenaire supprimé.');
    };
  }
}

// ---------------------------------------------------------------------
//  Vitrines : « Ma vitrine » (gérants d'un partenaire ou d'une association)
//  et « Vitrines à valider » (super admin). Chaque modification est validée.
// ---------------------------------------------------------------------
const STATUTS_VITRINE = {
  brouillon: ['Brouillon pas encore soumis', 'badge-vide'],
  soumis: ['Soumis : en attente de validation', 'badge-attente'],
  refuse: ['Refusé : à corriger puis soumettre à nouveau', 'badge-refuse'],
};
let vueMaVitrineLocale = null; // version modifiée à l'écran, pas encore enregistrée
const CHAMPS_VERSION = ['nom', 'categorie', 'ville', 'site_url', 'accroche', 'description', 'logo_chemin', 'banniere_chemin', 'accent', 'contenu'];
const versionEnLigne = (v) => Object.fromEntries(CHAMPS_VERSION.map((k) => [k, k === 'contenu' ? structuredClone(v.contenu || {}) : v[k] ?? null]));

// Petites listes éditables (liens, événements, bureau) : une ligne par élément
function lignesHtml(liste, champs) {
  return (liste || []).map((x, i) => `
    <div class="ligne-edition" data-i="${i}">
      ${champs.map(([k, libelle, type = 'text', options]) => `
        <div class="champ${type === 'long' ? ' large' : ''}"><label>${esc(libelle)}</label>
          ${type === 'select'
            ? `<select data-k="${k}">${Object.entries(options).map(([o, l]) => `<option value="${o}"${x[k] === o ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`
            : `<input data-k="${k}" type="${type === 'long' ? 'text' : type}" value="${esc(x[k] || '')}"${type === 'long' ? ' maxlength="300"' : ''}>`}
        </div>`).join('')}
      <button type="button" class="lien lien-danger" data-retirer="${i}">Retirer</button>
    </div>`).join('');
}
function lireLignes(conteneur) {
  return [...conteneur.querySelectorAll('.ligne-edition')].map((ligne) => Object.fromEntries(
    [...ligne.querySelectorAll('[data-k]')].map((el) => [el.dataset.k, el.value.trim()]).filter(([, val]) => val !== ''),
  ));
}

async function vueMaVitrine(ouverte) {
  if (!ouverte && mesVitrines.length > 1) {
    vue.innerHTML = `
      <h1>Mes vitrines</h1>
      <p class="aide">Les pages que vous gérez sur ForgeRôle. Vos modifications sont publiées après validation par l'équipe de ForgeRôle.</p>
      <div class="grille-partenaires">${mesVitrines.map((v) => `
        <article class="carte partenaire">
          <h3><a href="#ma-vitrine/${esc(v.id)}">${esc(v.nom)}</a></h3>
          <small class="aide">${esc(GENRES_VITRINE[v.genre] || 'Partenaire')}</small>
          ${v.brouillon ? `<p><span class="badge ${STATUTS_VITRINE[v.brouillon.statut][1]}">${esc(STATUTS_VITRINE[v.brouillon.statut][0])}</span></p>` : '<p class="aide">Aucune modification en cours.</p>'}
        </article>`).join('')}</div>`;
    return;
  }
  const v = mesVitrines.find((x) => x.id === ouverte) || mesVitrines[0];
  const asso = v.genre === 'association';
  const brouillon = await api.getBrouillonVitrine(v.id);
  // version de travail : celle qu'on vient de modifier sans l'enregistrer (ajout de ligne ou d'image),
  // sinon le brouillon s'il existe, sinon la version en ligne
  const locale = vueMaVitrineLocale?.id === v.id ? vueMaVitrineLocale.donnees : null;
  const d = locale || (brouillon ? structuredClone(brouillon.donnees) : versionEnLigne(v));
  d.contenu ||= {};
  const c = d.contenu;
  c.photos ||= [];
  const [gnsAsso, presences, gnsVisibles, abonnementHtml] = await Promise.all([
    asso ? api.gnsDeMonAsso(v.id).catch(() => []) : [],
    api.presencesVitrine(v.id).catch(() => []),
    api.listGns().catch(() => []),
    abonnementVitrineHtml(v),
  ]);
  // GN qui accueillent des partenaires : publiés, pas passés, module coché, pas déjà liés, pas organisés par cette asso
  const auj = new Date().toISOString().slice(0, 10);
  const gnsOuverts = gnsVisibles.filter((g) => g.statut === 'publie' && !g.desactive_le && modulesActifs(g).partenaires
    && (g.date_fin || g.date_debut || auj) >= auj && g.association_id !== v.id && !presences.some((l) => l.gn_id === g.id));
  const etat = brouillon ? STATUTS_VITRINE[brouillon.statut] : null;
  const options = Object.entries(CATEGORIES_PARTENAIRE).filter(([k]) => k !== 'association')
    .map(([k, l]) => `<option value="${k}"${d.categorie === k ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const lienPage = `vitrine.html?v=${encodeURIComponent(v.slug)}`;
  const CHAMPS_LIEN = [['libelle', 'Texte du lien'], ['url', 'Adresse (https://…)', 'url']];
  const CHAMPS_EVENEMENT = [['titre', 'Événement'], ['type', 'Type', 'select', TYPES_EVENEMENT], ['date_debut', 'Début', 'date'], ['date_fin', 'Fin', 'date'],
    ['lieu', 'Lieu'], ['url', 'Lien (facultatif)', 'url'], ['description', 'En quelques mots (facultatif)', 'long']];
  const CHAMPS_BUREAU = [['nom', 'Nom'], ['role', 'Rôle (président·e, trésorier·e…)']];

  vue.innerHTML = `
    ${mesVitrines.length > 1 ? '<p><a href="#ma-vitrine">← Mes vitrines</a></p>' : ''}
    <h1>${asso ? 'Mon association' : 'Ma vitrine'} : ${esc(v.nom)}</h1>
    <p class="aide">Votre page publique : <a href="${esc(lienPage)}" target="_blank">${esc(location.host)}/${esc(lienPage)}</a>.
      Modifiez-la ici, regardez l'aperçu, puis soumettez-la : l'équipe de ForgeRôle valide chaque modification avant sa mise en ligne.
      En attendant, les visiteurs voient la version actuelle.</p>
    <div class="carte">
      <p><strong>En ligne :</strong> ${v.valide_le ? `version validée le ${esc(fmtDateCourte(v.valide_le))}` : 'version créée par ForgeRôle'}${v.actif === false ? ' · <span class="badge badge-vide">masquée de l\'annuaire</span>' : ''}</p>
      <p><strong>Modifications :</strong> ${etat ? `<span class="badge ${etat[1]}">${esc(etat[0])}</span>` : 'aucune en cours'}</p>
      ${locale ? '<p class="encart encart-attention">Modifications pas encore enregistrées : pensez à « Enregistrer le brouillon ».</p>' : ''}
      ${brouillon?.motif_refus ? `<div class="encart encart-attention"><strong>Motif du refus :</strong> ${texteEnParagraphes(brouillon.motif_refus)}</div>` : ''}
    </div>
    ${ongletsHtml('ma-vitrine', [['presentation', 'Présentation'], ['evenements', asso ? 'Autres rendez-vous' : 'Événements'],
      ['presences', 'Présence sur les GN'], ...(asso ? [['gns', 'Nos GN']] : []), ...(abonnementHtml ? [['abonnement', 'Abonnement']] : [])])}
    <form id="form-vitrine" class="formulaire grille carte panneau" data-panneau="presentation evenements">
      <div class="panneau panneau-contenu" data-panneau="presentation">
      <h2 class="pleine">Présentation</h2>
      <div class="champ"><label for="mv-nom">Nom <span class="requis">*</span></label><input id="mv-nom" name="nom" value="${esc(d.nom || '')}" maxlength="120" required></div>
      ${asso ? '' : `<div class="champ"><label for="mv-cat">Catégorie</label><select id="mv-cat" name="categorie">${options}</select></div>`}
      <div class="champ"><label for="mv-ville">${asso ? 'Siège (ville)' : 'Ville'}</label><input id="mv-ville" name="ville" value="${esc(d.ville || '')}" maxlength="120"></div>
      <div class="champ"><label for="mv-zone">Zone géographique</label><input id="mv-zone" name="zone" value="${esc(c.zone || '')}" maxlength="200" placeholder="Ex. : Bretagne, ou envoi partout en France"></div>
      <div class="champ pleine"><label for="mv-accroche">Accroche</label><input id="mv-accroche" name="accroche" value="${esc(d.accroche || '')}" maxlength="160" placeholder="Une phrase : ce que vous faites"><small>Affichée sous le nom et dans l'annuaire (160 caractères maximum).</small></div>
      <div class="champ pleine"><label for="mv-desc">${asso ? 'Présentation de l\'association' : 'Présentation'}</label><textarea data-md id="mv-desc" name="description" rows="8" maxlength="5000">${esc(d.description || '')}</textarea><small>Laissez une ligne vide entre deux paragraphes. Les boutons au-dessus mettent en forme le texte (gras, listes, liens…).</small></div>

      <h2 class="pleine">Images et couleur</h2>
      <div class="champ"><label for="mv-logo">Logo</label>
        ${d.logo_chemin ? `<p class="apercu-image"><img src="${esc(api.urlImage(d.logo_chemin))}" alt="Logo" class="apercu-logo"> <button type="button" class="lien" data-retirer-image="logo_chemin">Retirer</button></p>` : ''}
        <input id="mv-logo" type="file" accept="image/*" data-image="logo_chemin"><small>Carré de préférence.</small></div>
      <div class="champ"><label for="mv-banniere">Bannière</label>
        ${d.banniere_chemin ? `<p class="apercu-image"><img src="${esc(api.urlImage(d.banniere_chemin))}" alt="Bannière" class="apercu-logo"> <button type="button" class="lien" data-retirer-image="banniere_chemin">Retirer</button></p>` : ''}
        <input id="mv-banniere" type="file" accept="image/*" data-image="banniere_chemin"><small>Image large, en fond du haut de page.</small></div>
      <div class="champ"><label for="mv-accent">Couleur d'accent</label>
        <div class="en-ligne"><label class="case"><input type="checkbox" id="mv-accent-oui"${d.accent ? ' checked' : ''}> Personnaliser</label> <input id="mv-accent" type="color" value="${esc(d.accent || '#d9a441')}"></div>
        <small>Boutons et liens de votre page. Le reste garde le style de ForgeRôle.</small></div>
      <div class="champ pleine"><label for="mv-photos">Photos (${c.photos.length} / 12)</label>
        <div class="photos-edition">${c.photos.map((ch, i) => `<figure><img src="${esc(api.urlImage(ch))}" alt=""><button type="button" class="lien lien-danger" data-retirer-photo="${i}">Retirer</button></figure>`).join('')}</div>
        ${c.photos.length < 12 ? '<input id="mv-photos" type="file" accept="image/*" multiple>' : ''}<small>Vos créations, votre stand, votre lieu… Réduites automatiquement.</small></div>

      <h2 class="pleine">Coordonnées et liens</h2>
      <div class="champ"><label for="mv-site">Site web</label><input id="mv-site" name="site_url" type="url" value="${esc(d.site_url || '')}" placeholder="https://…"></div>
      <div class="champ"><label for="mv-email">E-mail de contact public</label><input id="mv-email" name="email_contact" type="email" value="${esc(c.email_contact || '')}"><small>Visible de tous sur votre page : facultatif.</small></div>
      ${asso ? `
      <div class="champ"><label for="mv-discord">Discord</label><input id="mv-discord" name="discord_url" type="url" value="${esc(c.discord_url || '')}" placeholder="https://discord.gg/…"></div>
      <div class="champ"><label for="mv-adhesion">Adhérer (lien)</label><input id="mv-adhesion" name="adhesion_url" type="url" value="${esc(c.adhesion_url || '')}" placeholder="https://www.helloasso.com/…"></div>
      <div class="champ"><label for="mv-don">Faire un don (lien)</label><input id="mv-don" name="don_url" type="url" value="${esc(c.don_url || '')}" placeholder="https://…"></div>` : ''}
      <div class="champ pleine"><label>Autres liens (boutique, réseaux sociaux…)</label>
        <div class="lignes-edition" id="mv-liens">${lignesHtml(c.liens, CHAMPS_LIEN)}</div>
        <button type="button" class="bouton bouton-secondaire bouton-petit" data-ajouter="mv-liens">Ajouter un lien</button></div>

      ${asso ? `
      <h2 class="pleine">Le bureau</h2>
      <div class="champ pleine"><div class="lignes-edition" id="mv-bureau">${lignesHtml(c.bureau, CHAMPS_BUREAU)}</div>
        <button type="button" class="bouton bouton-secondaire bouton-petit" data-ajouter="mv-bureau">Ajouter un membre</button></div>` : ''}

      </div>
      <div class="panneau panneau-contenu" data-panneau="evenements">
      <h2 class="pleine">${asso ? 'Autres rendez-vous' : 'Événements'}</h2>
      <p class="pleine aide">${asso ? 'Vos GN sur ForgeRôle s\'affichent tout seuls. Ajoutez ici vos autres rendez-vous : soirées, ateliers, festivals…' : 'Festivals, GN, fêtes médiévales, salons : dites où l\'on peut vous retrouver. Les événements passés se rangent automatiquement à part.'}</p>
      <div class="champ pleine"><div class="lignes-edition" id="mv-evenements">${lignesHtml(c.evenements, CHAMPS_EVENEMENT)}</div>
        <button type="button" class="bouton bouton-secondaire bouton-petit" data-ajouter="mv-evenements">Ajouter un événement</button></div>
      </div>

      <div class="actions pleine">
        <button class="bouton bouton-secondaire" type="submit" data-mode="brouillon">Enregistrer le brouillon</button>
        <button class="bouton bouton-secondaire" type="submit" data-mode="apercu">Aperçu</button>
        <button class="bouton" type="submit" data-mode="soumettre">Soumettre à validation</button>
        ${brouillon ? '<button type="button" class="lien lien-danger" id="mv-abandon">Abandonner mes modifications</button>' : ''}
      </div>
    </form>
    <div class="panneau" data-panneau="presences">${presencesVitrineHtml(v, presences, gnsOuverts)}</div>
    ${abonnementHtml}
    ${asso ? `
    <section class="carte panneau" data-panneau="gns">
      <h2>Nos GN sur ForgeRôle</h2>
      ${gnsAsso.length ? `<ul class="liste-evenements">${gnsAsso.map((g) => `
        <li class="evenement"><div class="evenement-date">${esc(g.date_debut ? fmtDateCourte(g.date_debut) : 'Date à venir')}</div>
          <div><strong>${esc(g.nom)}</strong> <span class="badge ${g.statut === 'publie' ? 'badge-valide' : 'badge-vide'}">${esc(STATUTS_GN[g.statut] || g.statut)}</span>${g.desactive_le ? ' <span class="badge badge-desactive">Désactivé</span>' : ''}
            <br><small><a href="gn.html?g=${encodeURIComponent(g.slug)}" target="_blank">Page publique</a>
            ${v.peut_creer_gn && ['brouillon', 'publie'].includes(g.statut) && !g.desactive_le ? ` · <button type="button" class="lien" data-publier="${esc(g.id)}" data-statut="${g.statut === 'publie' ? 'brouillon' : 'publie'}">${g.statut === 'publie' ? 'Repasser en brouillon' : 'Publier'}</button>` : ''}
            · <a href="espace.html?gn=${encodeURIComponent(g.slug)}#accueil">Entrer</a></small></div></li>`).join('')}</ul>`
        : '<p class="vide">Aucun GN rattaché à votre association pour l\'instant.</p>'}
      ${v.peut_creer_gn ? `
      <form id="form-gn-asso" class="formulaire grille">
        <h3 class="pleine">Créer un GN</h3>
        <div class="champ"><label for="ga-nom">Nom du GN</label><input id="ga-nom" name="nom" required maxlength="120"></div>
        <div class="champ"><label for="ga-slug">Adresse de sa page</label><input id="ga-slug" name="slug" required pattern="[a-z0-9\\-]+" placeholder="ex. : brumes-arvel"><small class="aide">gn.html?g=<span id="ga-apercu">…</span></small></div>
        <p class="pleine aide">Le GN est créé en brouillon, avec vous comme ORGA+. Vous le réglez, puis vous le publiez quand il est prêt.</p>
        <div class="actions pleine"><button class="bouton" type="submit">Créer le GN</button></div>
      </form>` : '<p class="aide">Pour créer vous-même les GN de l\'association sur ForgeRôle, <a href="contact.html?motif=autre" target="_blank">demandez-le à l\'équipe</a> : c\'est un droit accordé au cas par cas.</p>'}
    </section>` : ''}`;

  const form = document.getElementById('form-vitrine');
  // relit le formulaire dans la version de travail (avant de redessiner ou d'enregistrer)
  const relire = () => {
    const f = lireFormulaire(form);
    Object.assign(d, { nom: f.nom || '', ville: f.ville, site_url: f.site_url, accroche: f.accroche, description: f.description });
    if (!asso) d.categorie = f.categorie;
    else d.categorie = 'association';
    d.accent = document.getElementById('mv-accent-oui').checked ? document.getElementById('mv-accent').value : null;
    c.zone = f.zone;
    c.email_contact = f.email_contact;
    if (asso) Object.assign(c, { discord_url: f.discord_url, adhesion_url: f.adhesion_url, don_url: f.don_url });
    c.liens = lireLignes(document.getElementById('mv-liens'));
    c.evenements = lireLignes(document.getElementById('mv-evenements'));
    if (asso) c.bureau = lireLignes(document.getElementById('mv-bureau'));
    Object.keys(c).forEach((k) => { if (c[k] === null || c[k] === undefined) delete c[k]; });
  };
  const CHAMPS_LISTE = { 'mv-liens': ['liens', CHAMPS_LIEN, {}], 'mv-evenements': ['evenements', CHAMPS_EVENEMENT, { type: 'autre' }], 'mv-bureau': ['bureau', CHAMPS_BUREAU, {}] };
  // les ajouts et retraits de lignes ou d'images se font sur la version de travail, sans rien enregistrer
  const redessiner = () => {
    vueMaVitrineLocale = { id: v.id, donnees: structuredClone(d) };
    vueMaVitrine(v.id);
  };
  form.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.ajouter) {
      relire();
      const [cle, , vide] = CHAMPS_LISTE[b.dataset.ajouter];
      (c[cle] ||= []).push({ ...vide });
      redessiner();
    } else if (b.dataset.retirer !== undefined) {
      relire();
      const id = b.closest('.lignes-edition').id;
      c[CHAMPS_LISTE[id][0]].splice(Number(b.dataset.retirer), 1);
      redessiner();
    } else if (b.dataset.retirerImage) {
      relire();
      d[b.dataset.retirerImage] = null;
      redessiner();
    } else if (b.dataset.retirerPhoto !== undefined) {
      relire();
      c.photos.splice(Number(b.dataset.retirerPhoto), 1);
      redessiner();
    }
  });
  form.querySelectorAll('input[data-image]').forEach((input) => {
    input.onchange = () => action(input, async () => {
      if (!input.files[0]) return;
      relire();
      const grand = input.dataset.image === 'banniere_chemin';
      const image = await redimensionnerImage(input.files[0], grand ? 1600 : 400, grand ? 'image/jpeg' : 'image/png');
      d[input.dataset.image] = await api.deposerImageVitrine(v.id, image);
      redessiner();
    }, 'Image ajoutée : pensez à enregistrer.');
  });
  const photos = document.getElementById('mv-photos');
  if (photos) {
    photos.onchange = () => action(photos, async () => {
      relire();
      const fichiers = [...photos.files].slice(0, 12 - c.photos.length);
      for (const f of fichiers) c.photos.push(await api.deposerImageVitrine(v.id, await redimensionnerImage(f, 1400, 'image/jpeg')));
      redessiner();
    }, 'Photos ajoutées : pensez à enregistrer.');
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    relire();
    const mode = e.submitter?.dataset.mode || 'brouillon';
    if (mode === 'soumettre' && !confirm('Soumettre ces modifications à l\'équipe de ForgeRôle ? Elles seront en ligne dès leur validation.')) return;
    // l'onglet d'aperçu s'ouvre tout de suite (sinon le navigateur le bloquerait), puis se charge une fois enregistré
    const onglet = mode === 'apercu' ? window.open('', '_blank') : null;
    action(e.submitter, async () => {
      await api.enregistrerVitrine(v.id, d, mode === 'soumettre');
      vueMaVitrineLocale = null;
      if (onglet) onglet.location.href = `${lienPage}&apercu=1`;
      mesVitrines = await api.mesVitrines();
      await vueMaVitrine(v.id);
      return true;
    }, { brouillon: 'Brouillon enregistré.', apercu: 'Brouillon enregistré : aperçu ouvert dans un nouvel onglet.', soumettre: 'Envoyé à la validation. Vous serez prévenu par e-mail.' }[mode])
      .then((r) => { if (!r && onglet) onglet.close(); });
  };
  const abandon = document.getElementById('mv-abandon');
  if (abandon) {
    abandon.onclick = () => {
      if (!confirm('Abandonner toutes vos modifications en cours ? Vous reviendrez à la version en ligne.')) return;
      action(abandon, async () => {
        await api.abandonnerVitrine(v.id);
        vueMaVitrineLocale = null;
        mesVitrines = await api.mesVitrines();
        await vueMaVitrine(v.id);
      }, 'Modifications abandonnées.');
    };
  }
  brancherOnglets();
  brancherPresencesVitrine(v, presences);
  vue.querySelectorAll('[data-publier]').forEach((b) => {
    b.onclick = () => {
      const publier = b.dataset.statut === 'publie';
      if (publier && !confirm('Publier ce GN ? Il apparaîtra sur l\'accueil de ForgeRôle et acceptera les inscriptions.')) return;
      action(b, async () => { await api.publierGnAsso(b.dataset.publier, b.dataset.statut); await vueMaVitrine(v.id); }, publier ? 'GN publié.' : 'GN repassé en brouillon.');
    };
  });
  const formGn = document.getElementById('form-gn-asso');
  if (formGn) {
    formGn.nom.oninput = () => {
      if (formGn.slug.dataset.touche) return;
      formGn.slug.value = formGn.nom.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      document.getElementById('ga-apercu').textContent = formGn.slug.value || '…';
    };
    formGn.slug.oninput = () => { formGn.slug.dataset.touche = '1'; document.getElementById('ga-apercu').textContent = formGn.slug.value || '…'; };
    formGn.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, async () => {
        await api.creerGnAsso(v.id, formGn.nom.value.trim(), formGn.slug.value.trim());
        location.href = `espace.html?gn=${encodeURIComponent(formGn.slug.value.trim())}#evenement`;
      }, 'GN créé : réglez-le, puis publiez-le depuis « Ma vitrine ».');
    };
  }
  // la version de travail non enregistrée (après un ajout de ligne ou d'image) remplace celle chargée
  if (vueMaVitrineLocale?.id === v.id) vueMaVitrineLocale = null;
}

// ---------- Partenaires présents sur un GN (module « partenaires ») ----------
const STATUTS_PRESENCE = {
  demande: ['En attente de l\'orga', 'badge-attente'],
  invite: ['Invitation reçue', 'badge-attente'],
  accepte: ['Présent', 'badge-valide'],
  refuse: ['Refusé', 'badge-vide'],
};

// Infos pratiques d'un partenaire présent, pour l'orga : trois souhaits « si possible » et un champ libre (choix de Ferdi)
const SOUHAITS_PARTENAIRE = [['electricite', 'Électricité'], ['repas', 'Repas'], ['couchage', 'Couchage']];
const quandPartenaire = (lg, k) => (lg[`${k}_jour`] ? `${fmtDateCourte(lg[`${k}_jour`])}${lg[`${k}_heure`] ? ` à ${lg[`${k}_heure`].replace(':', ' h ')}` : ''}` : '');
const RESUME_LOGISTIQUE_PARTENAIRE = (lg = {}) => [
  quandPartenaire(lg, 'arrivee') && `arrivée ${quandPartenaire(lg, 'arrivee')}`,
  quandPartenaire(lg, 'depart') && `départ ${quandPartenaire(lg, 'depart')}`,
  SOUHAITS_PARTENAIRE.filter(([k]) => lg[k] === true).map(([, t]) => t.toLowerCase()).join(', ').replace(/^./, (c) => c.toUpperCase()),
  lg.besoins,
].filter(Boolean).join(' · ');
function logistiquePartenaireHtml(l) {
  const lg = l.logistique || {};
  const id = esc(l.gn_id);
  const rempli = Object.keys(lg).length > 0;
  return `<details class="logistique-partenaire"${rempli ? '' : ' open'}><summary>Infos pratiques pour l'orga${rempli ? ` : ${esc(RESUME_LOGISTIQUE_PARTENAIRE(lg) || 'rien de particulier')}` : ' (à remplir)'}</summary>
    <form class="formulaire" data-logi="${id}">
      <div class="formulaire grille">
        ${[['arrivee_jour', 'Jour d\'arrivée', 'date'], ['arrivee_heure', 'Heure d\'arrivée', 'time'], ['depart_jour', 'Jour de départ', 'date'], ['depart_heure', 'Heure de départ', 'time']]
    .map(([k, t, type]) => `<div class="champ"><label for="lp-${k}-${id}">${t}</label><input id="lp-${k}-${id}" name="${k}" type="${type}"${type === 'time' ? ' step="900"' : ''} value="${esc(lg[k] || '')}"></div>`).join('')}
      </div>
      <fieldset class="champ"><legend>Si possible, j'aurais besoin de :</legend>
        <div class="cases">${SOUHAITS_PARTENAIRE.map(([k, t]) => `<label class="case"><input type="checkbox" name="${k}"${lg[k] ? ' checked' : ''}> ${t}</label>`).join('')}</div></fieldset>
      <div class="champ"><label for="lp-besoins-${id}">Remarques et besoins</label><textarea id="lp-besoins-${id}" name="besoins" rows="3" maxlength="1000"
        placeholder="Ex. : 2 personnes ; un emplacement de 3 x 3 m pour notre barnum ; accès voiture pour décharger.">${esc(lg.besoins || '')}</textarea>
        <small>Pensez au nombre de personnes sur le stand.</small></div>
      <div class="actions"><button class="bouton bouton-petit" type="submit">Enregistrer</button></div>
    </form>
  </details>`;
}

// Section « Présence sur les GN » de « Ma vitrine »
function presencesVitrineHtml(v, presences, gnsOuverts) {
  const enLigne = v.actif !== false && v.slug;
  const ligne = (l) => {
    const g = l.gn || {};
    const [libelle, classe] = STATUTS_PRESENCE[l.statut] || [l.statut, ''];
    const boutons = {
      invite: `<button type="button" class="bouton bouton-petit" data-presence="accepter" data-gn="${esc(l.gn_id)}">Accepter</button>
        <button type="button" class="lien lien-danger" data-presence="decliner" data-gn="${esc(l.gn_id)}">Décliner</button>`,
      demande: `<button type="button" class="lien" data-presence="texte" data-gn="${esc(l.gn_id)}">Modifier le texte</button> · <button type="button" class="lien lien-danger" data-presence="retirer" data-gn="${esc(l.gn_id)}">Annuler la demande</button>`,
      accepte: `<button type="button" class="lien" data-presence="texte" data-gn="${esc(l.gn_id)}">Modifier le texte</button> · <button type="button" class="lien lien-danger" data-presence="retirer" data-gn="${esc(l.gn_id)}">Ne plus être présent</button>`,
      refuse: '',
    }[l.statut] || '';
    return `<li class="evenement">
      <div class="evenement-date">${esc(g.date_debut ? datesEvenement(g) : 'Date à venir')}</div>
      <div>
        <strong>${g.slug ? `<a href="gn.html?g=${encodeURIComponent(g.slug)}" target="_blank">${esc(g.nom)}</a>` : esc(g.nom || 'GN')}</strong>
        <span class="badge ${classe}">${esc(libelle)}</span>
        ${l.presence ? `<p>${esc(l.presence)}</p>` : '<p class="aide">Pas encore de texte de présence.</p>'}
        ${l.statut === 'invite' && l.message ? `<p class="aide">Message de l'orga : ${esc(l.message)}</p>` : ''}
        ${l.statut === 'refuse' && l.motif_refus ? `<p class="aide">Motif : ${esc(l.motif_refus)}</p>` : ''}
        ${l.statut === 'accepte' && l.emplacement ? `<p><strong>Votre emplacement :</strong> ${esc(l.emplacement)}</p>` : ''}
        ${boutons ? `<p>${boutons}</p>` : ''}
        ${l.statut === 'accepte' && (g.date_fin || g.date_debut || '9') >= new Date().toISOString().slice(0, 10) ? logistiquePartenaireHtml(l) : ''}
      </div>
    </li>`;
  };
  return `
    <section class="carte" id="presences-vitrine">
      <h2>Présence sur les GN</h2>
      <p class="aide">Vous tenez un stand, faites des réparations ou louez des costumes sur un GN ? Demandez à y être lié :
        une fois accepté par l'équipe orga, vous apparaissez sur la page du GN, et le GN sur votre vitrine. Sans validation de l'admin ForgeRôle.</p>
      ${presences.length ? `<ul class="liste-evenements">${presences.map(ligne).join('')}</ul>` : '<p class="vide">Aucun GN pour l\'instant.</p>'}
      ${!enLigne ? '<p class="encart encart-attention">Votre vitrine doit être en ligne (validée par l\'admin ForgeRôle) pour se lier à un GN.</p>'
        : gnsOuverts.length ? `
      <form id="form-presence" class="formulaire grille">
        <h3 class="pleine">Demander à être présent sur un GN</h3>
        <div class="champ"><label for="pr-gn">GN</label><select id="pr-gn" name="gn" required>
          ${gnsOuverts.map((g) => `<option value="${esc(g.id)}">${esc(g.nom)}${g.date_debut ? ` (${esc(datesEvenement(g))})` : ''}</option>`).join('')}</select></div>
        <div class="champ"><label for="pr-presence">Votre présence</label><input id="pr-presence" name="presence" maxlength="200" placeholder="Ex. : stand de forge, réparations pendant le jeu"><small>Affiché sur la page du GN.</small></div>
        <div class="champ pleine"><label for="pr-message">Message à l'équipe orga (facultatif)</label><textarea id="pr-message" name="message" rows="3" maxlength="1000"></textarea><small>Privé : seuls les orgas le lisent.</small></div>
        <div class="actions pleine"><button class="bouton" type="submit">Envoyer la demande</button></div>
      </form>` : '<p class="aide">Aucun autre GN n\'accueille de partenaires pour l\'instant : chaque équipe orga choisit d\'activer ou non cette possibilité. Vous pouvez aussi lui en parler : elle peut vous inviter.</p>'}
    </section>`;
}

function brancherPresencesVitrine(v, presences) {
  const zone = document.getElementById('presences-vitrine');
  if (!zone) return;
  const recharger = async () => { mesVitrines = await api.mesVitrines(); await vueMaVitrine(v.id); };
  zone.querySelectorAll('[data-presence]').forEach((b) => {
    const g = b.dataset.gn;
    b.onclick = () => {
      const quoi = b.dataset.presence;
      if (quoi === 'accepter') {
        const texte = prompt('Ce que vous ferez sur le GN (affiché sur sa page) :', '');
        if (texte === null) return;
        action(b, async () => { await api.demanderPresence(g, v.id, texte); await recharger(); }, 'Invitation acceptée : vous apparaissez sur la page du GN.');
      } else if (quoi === 'decliner') {
        const motif = prompt('Un mot pour l\'équipe orga (facultatif) :', '');
        if (motif === null) return;
        action(b, async () => { await api.refuserPresence(g, v.id, motif); await recharger(); }, 'Invitation déclinée.');
      } else if (quoi === 'texte') {
        const texte = prompt('Ce que vous ferez sur le GN (affiché sur sa page, 200 caractères maximum) :', presences.find((l) => l.gn_id === g)?.presence || '');
        if (!texte) return;
        action(b, async () => { await api.demanderPresence(g, v.id, texte); await recharger(); }, 'Texte modifié.');
      } else if (quoi === 'retirer') {
        if (!confirm('Retirer votre présence de ce GN ? L\'équipe orga en sera prévenue.')) return;
        action(b, async () => { await api.retirerPresence(g, v.id); await recharger(); }, 'Présence retirée.');
      }
    };
  });
  zone.querySelectorAll('form[data-logi]').forEach((f) => {
    f.onsubmit = (e) => {
      e.preventDefault();
      const d = { besoins: f.besoins.value };
      ['arrivee_jour', 'arrivee_heure', 'depart_jour', 'depart_heure'].forEach((k) => { d[k] = f[k].value; });
      SOUHAITS_PARTENAIRE.forEach(([k]) => { d[k] = f[k].checked; });
      action(e.submitter, async () => { await api.logistiquePartenaire(f.dataset.logi, v.id, d); await recharger(); }, 'Infos pratiques envoyées à l\'orga.');
    };
  });
  const form = document.getElementById('form-presence');
  if (form) {
    form.onsubmit = (e) => {
      e.preventDefault();
      const f = lireFormulaire(form);
      action(e.submitter, async () => { await api.demanderPresence(f.gn, v.id, f.presence, f.message); await recharger(); },
        'Demande envoyée : l\'équipe orga est prévenue par e-mail.');
    };
  }
}

// Page orga « Partenaires présents » (ORGA+) : demandes reçues, invitations, partenaires présents
async function vuePartenairesGn() {
  const g = gnCourant;
  const [liens, partenaires] = await Promise.all([api.presencesGn(g.id), api.listPartenaires()]);
  const parId = new Map(partenaires.map((p) => [p.id, p]));
  const auj = new Date().toISOString().slice(0, 10);
  const ouvert = g.statut === 'publie' && !g.desactive_le && (g.date_fin || g.date_debut || auj) >= auj;
  const invitables = partenaires.filter((p) => p.actif !== false && p.slug && p.id !== g.association_id && !liens.some((l) => l.partenaire_id === p.id));
  const carte = (l, boutons) => {
    const p = parId.get(l.partenaire_id) || { nom: 'Partenaire masqué' };
    return `<article class="carte partenaire">
      <h3>${p.slug ? `<a href="${esc(lienVitrine(p))}" target="_blank">${esc(p.nom)}</a>` : esc(p.nom)}</h3>
      <small class="aide">${esc(p.genre === 'association' ? 'Association' : CATEGORIES_PARTENAIRE[p.categorie] || 'Partenaire')}${p.ville ? ` · ${esc(p.ville)}` : ''}</small>
      ${l.presence ? `<p><strong>Présence :</strong> ${esc(l.presence)}</p>` : ''}
      ${l.message ? `<p class="aide">${l.statut === 'invite' ? 'Votre message' : 'Son message'} : ${esc(l.message)}</p>` : ''}
      ${l.motif_refus ? `<p class="aide">Motif du refus : ${esc(l.motif_refus)}</p>` : ''}
      ${l.statut === 'accepte' ? `<p class="aide"><strong>Infos pratiques :</strong> ${esc(RESUME_LOGISTIQUE_PARTENAIRE(l.logistique || {}) || 'pas encore remplies')}${l.emplacement ? `<br><strong>Emplacement :</strong> ${esc(l.emplacement)}` : ''}</p>` : ''}
      <p class="aide">${esc(fmtDateCourte(l.updated_at || l.created_at))}</p>
      <p>${boutons(l.partenaire_id)}</p>
    </article>`;
  };
  const bloc = (titre, statut, boutons, vide) => {
    const l = liens.filter((x) => x.statut === statut);
    if (!l.length && !vide) return '';
    return `<h2>${esc(titre)} (${l.length})</h2>${l.length ? `<div class="grille-partenaires">${l.map((x) => carte(x, boutons)).join('')}</div>` : `<p class="vide">${esc(vide)}</p>`}`;
  };
  const b = (quoi, texte, classe = 'lien') => (id) => `<button type="button" class="${classe}" data-pp="${quoi}" data-v="${esc(id)}">${texte}</button>`;
  vue.innerHTML = `
    <h1>Partenaires présents</h1>
    <p class="aide">Les artisans, costumiers et boutiques de l'annuaire ForgeRôle qui seront présents sur ${esc(g.nom)}.
      Ils le demandent depuis leur vitrine, ou vous les invitez. Une fois accepté, ils apparaissent sur la page publique du GN
      (bloc « Présents sur le GN »), et le GN sur leur vitrine.</p>
    ${ouvert ? '' : '<p class="encart encart-attention">Le GN doit être publié et pas encore passé pour recevoir des demandes ou inviter des partenaires.</p>'}
    ${bloc('Demandes à traiter', 'demande', (id) => `${b('accepter', 'Accepter', 'bouton bouton-petit')(id)} ${b('refuser', 'Refuser', 'lien lien-danger')(id)}`, 'Aucune demande en attente.')}
    ${bloc('Présents sur le GN', 'accepte', (id) => `${b('texte', 'Modifier le texte')(id)} · ${b('emplacement', 'Emplacement')(id)} · ${b('retirer', 'Retirer du GN', 'lien lien-danger')(id)}`, 'Aucun partenaire pour l\'instant.')}
    ${mod('logistique') && liens.some((l) => l.statut === 'accepte') ? '<p class="aide">Tableau imprimable des besoins et emplacements : <a href="#logistique/partenaires">Logistique → Partenaires</a>.</p>' : ''}
    ${bloc('Invitations envoyées', 'invite', b('retirer', 'Annuler l\'invitation', 'lien lien-danger'))}
    ${bloc('Demandes refusées', 'refuse', (id) => `${b('inviter', 'Inviter quand même')(id)} · ${b('retirer', 'Effacer', 'lien lien-danger')(id)}`)}
    ${ouvert ? `
    <form id="form-inviter" class="formulaire grille carte">
      <h2 class="pleine">Inviter un partenaire</h2>
      ${invitables.length ? `
      <div class="champ"><label for="pp-v">Partenaire</label><select id="pp-v" name="v" required>
        ${invitables.map((p) => `<option value="${esc(p.id)}">${esc(p.nom)} (${esc(p.genre === 'association' ? 'Association' : CATEGORIES_PARTENAIRE[p.categorie] || 'Partenaire')}${p.ville ? `, ${esc(p.ville)}` : ''})</option>`).join('')}</select>
        <small><a href="partenaires.html" target="_blank">Voir l'annuaire</a></small></div>
      <div class="champ"><label for="pp-presence">Sa présence</label><input id="pp-presence" name="presence" maxlength="200" placeholder="Ex. : stand de costumes, location pour les PNJ"><small>Affiché sur la page du GN ; il pourra le modifier.</small></div>
      <div class="champ pleine"><label for="pp-message">Message (facultatif)</label><textarea id="pp-message" name="message" rows="3" maxlength="1000"></textarea><small>Envoyé par e-mail à ses gérants.</small></div>
      <div class="actions pleine"><button class="bouton" type="submit">Inviter</button></div>`
        : '<p class="pleine vide">Tous les partenaires de l\'annuaire sont déjà liés au GN.</p>'}
      <p class="pleine aide">Un partenaire qui n'est pas encore sur ForgeRôle ? Proposez-lui de <a href="contact.html?motif=partenariat" target="_blank">demander sa vitrine</a>.</p>
    </form>` : ''}`;
  const recharger = () => vuePartenairesGn();
  vue.querySelectorAll('[data-pp]').forEach((bt) => {
    const v = bt.dataset.v;
    bt.onclick = () => {
      const quoi = bt.dataset.pp;
      if (quoi === 'accepter' || quoi === 'inviter') {
        action(bt, async () => { await api.inviterPartenaire(g.id, v); await recharger(); }, quoi === 'accepter' ? 'Partenaire accepté : il apparaît sur la page du GN.' : 'Invitation envoyée.');
      } else if (quoi === 'refuser') {
        const motif = prompt('Motif du refus (envoyé au partenaire, facultatif) :', '');
        if (motif === null) return;
        action(bt, async () => { await api.refuserPresence(g.id, v, motif); await recharger(); }, 'Demande refusée.');
      } else if (quoi === 'texte') {
        const texte = prompt('Sa présence sur le GN (affichée sur la page publique, 200 caractères maximum) :', liens.find((l) => l.partenaire_id === v)?.presence || '');
        if (!texte) return;
        action(bt, async () => { await api.inviterPartenaire(g.id, v, texte); await recharger(); }, 'Texte modifié.');
      } else if (quoi === 'emplacement') {
        const l = liens.find((x) => x.partenaire_id === v);
        const valeur = prompt('Emplacement sur le site (visible du partenaire et des inscrits) :', l?.emplacement || '');
        if (valeur === null) return;
        action(bt, async () => { await api.logistiquePartenaire(g.id, v, l?.logistique || {}, valeur); await recharger(); }, 'Emplacement enregistré.');
      } else if (quoi === 'retirer') {
        if (!confirm('Retirer ce partenaire du GN ?')) return;
        action(bt, async () => { await api.retirerPresence(g.id, v); await recharger(); }, 'Retiré.');
      }
    };
  });
  const form = document.getElementById('form-inviter');
  if (form?.v) {
    form.onsubmit = (e) => {
      e.preventDefault();
      const f = lireFormulaire(form);
      action(e.submitter, async () => { await api.inviterPartenaire(g.id, f.v, f.presence, f.message); await recharger(); }, 'Invitation envoyée par e-mail à ses gérants.');
    };
  }
}

// Ce qui change entre la version en ligne et la version soumise, champ par champ
function differencesVitrine(avant, apres) {
  const a = { ...avant, ...(avant.contenu || {}) };
  const b = { ...apres, ...(apres.contenu || {}) };
  const img = (ch) => (ch ? `<img src="${esc(api.urlImage(ch))}" alt="">` : '<span class="vide">aucune</span>');
  const texte = (x) => (x ? esc(x) : '<span class="vide">vide</span>');
  const liste = (l, f) => ((l || []).length ? (l || []).map(f).join('<br>') : '<span class="vide">aucun</span>');
  const CHAMPS = [
    ['nom', 'Nom', texte], ['categorie', 'Catégorie', (x) => texte(CATEGORIES_PARTENAIRE[x] || x)], ['ville', 'Ville', texte],
    ['zone', 'Zone', texte], ['accroche', 'Accroche', texte], ['description', 'Présentation', texte],
    ['site_url', 'Site', texte], ['email_contact', 'E-mail public', texte], ['discord_url', 'Discord', texte],
    ['adhesion_url', 'Adhésion', texte], ['don_url', 'Dons', texte],
    ['accent', 'Couleur', (x) => (x ? `<span class="pastille" style="background:${esc(x)}"></span> ${esc(x)}` : '<span class="vide">par défaut</span>')],
    ['logo_chemin', 'Logo', img], ['banniere_chemin', 'Bannière', img],
    ['photos', 'Photos', (l) => ((l || []).length ? (l || []).map(img).join(' ') : '<span class="vide">aucune</span>')],
    ['liens', 'Liens', (l) => liste(l, (x) => `${esc(x.libelle)} : ${esc(x.url)}`)],
    ['bureau', 'Bureau', (l) => liste(l, (x) => `${esc(x.nom)}${x.role ? ` (${esc(x.role)})` : ''}`)],
    ['evenements', 'Événements', (l) => liste(l, (x) => `${esc(datesEvenement(x))} : <strong>${esc(x.titre)}</strong>${x.lieu ? `, ${esc(x.lieu)}` : ''}${x.url ? ` · ${esc(x.url)}` : ''}${x.description ? `<br><small>${esc(x.description)}</small>` : ''}`)],
  ];
  const vide = (x) => x === null || x === undefined || x === '' || (Array.isArray(x) && !x.length);
  const egal = (x, y) => (vide(x) && vide(y)) || JSON.stringify(x) === JSON.stringify(y);
  return CHAMPS.filter(([k]) => !egal(a[k], b[k])).map(([k, libelle, f]) => `
    <tr><th>${esc(libelle)}</th><td class="avant">${f(a[k])}</td><td class="apres">${f(b[k])}</td></tr>`).join('');
}

async function vueVitrinesAValider(ouverte) {
  const [liste, comptes] = await Promise.all([api.listVitrinesAValider(), api.listComptes(null).catch(() => [])]);
  const nom = (uid) => nomComplet(comptes.find((x) => x.id === uid) || {}) || 'un gérant';
  nbVitrinesAValider = liste.length;
  dessinerMenu('vitrines');
  vue.innerHTML = `
    <h1>Vitrines à valider <span class="compteur">${liste.length}</span></h1>
    <p class="aide">Les gérants des partenaires et des associations modifient leur page, puis la soumettent. Rien n'est publié avant votre validation. Ils sont prévenus par e-mail de votre décision ; en cas de refus, ils lisent votre motif pour corriger.</p>
    ${liste.length ? '' : '<p class="vide">Aucune vitrine en attente. Tout est à jour.</p>'}
    ${liste.map((b) => {
      const diff = differencesVitrine(versionEnLigne(b.vitrine), b.donnees);
      return `
      <section class="carte${b.vitrine_id === ouverte ? ' ligne-active' : ''}" id="vv-${esc(b.vitrine_id)}">
        <h2>${esc(b.vitrine.nom)} <small class="aide">${esc(GENRES_VITRINE[b.vitrine.genre] || '')}</small></h2>
        <p class="aide">Soumis le ${esc(fmtDateCourte(b.soumis_le))} par ${esc(nom(b.soumis_par))} ·
          <a href="vitrine.html?v=${encodeURIComponent(b.vitrine.slug)}&apercu=1" target="_blank">Aperçu de la page modifiée</a> ·
          <a href="vitrine.html?v=${encodeURIComponent(b.vitrine.slug)}" target="_blank">Version en ligne</a></p>
        ${diff ? `<div class="tableau-conteneur"><table class="diff"><thead><tr><th></th><th>En ligne</th><th>Proposé</th></tr></thead><tbody>${diff}</tbody></table></div>` : '<p class="vide">Aucune différence avec la version en ligne.</p>'}
        <form class="formulaire" data-vitrine="${esc(b.vitrine_id)}">
          <div class="champ"><label for="motif-${esc(b.vitrine_id)}">Motif en cas de refus</label><textarea id="motif-${esc(b.vitrine_id)}" name="motif" rows="2" placeholder="Ce qu'il faut corriger"></textarea></div>
          <div class="actions"><button class="bouton" type="submit" data-decision="valider">Valider et publier</button>
            <button class="bouton bouton-secondaire" type="submit" data-decision="refuser">Refuser</button></div>
        </form>
      </section>`;
    }).join('')}`;
  vue.querySelectorAll('form[data-vitrine]').forEach((form) => {
    form.onsubmit = (e) => {
      e.preventDefault();
      const v = form.dataset.vitrine;
      const refus = e.submitter.dataset.decision === 'refuser';
      const motif = form.motif.value.trim();
      if (refus && !motif) { toast('Indiquez le motif du refus : le gérant en a besoin pour corriger.', 'erreur'); form.motif.focus(); return; }
      action(e.submitter, async () => {
        if (refus) await api.refuserVitrine(v, motif);
        else await api.validerVitrine(v);
        await vueVitrinesAValider();
      }, refus ? 'Modifications refusées : le gérant est prévenu.' : 'Vitrine validée et publiée.');
    };
  });
  if (ouverte) document.getElementById(`vv-${ouverte}`)?.scrollIntoView();
}

// ---------------------------------------------------------------------
//  Lettre d'infos de ForgeRôle (super admin)
// ---------------------------------------------------------------------
const CIBLES_LETTRE_FORGE = { abonnes: 'Abonnés à la lettre d\'infos', tous: 'Tous les comptes (information importante sur le service)' };
async function vueLettres() {
  const [lettres, reglages] = await Promise.all([api.listLettres(), api.getReglages()]);
  const quota = reglages.courriels_par_jour || 280;
  const discordForge = !!reglages.discord_bot?.guild;
  vue.innerHTML = `
    <h1>Lettre d'infos</h1>
    <p class="aide">Un e-mail aux comptes de ForgeRôle${discordForge ? ', et/ou une annonce dans #annonces du Discord de ForgeRôle' : ''}. Pour écrire aux inscrits d'un seul GN, ses orgas passent par « Annonces » dans l'espace du GN.</p>
    <form id="form-lettre" class="formulaire carte">
      ${discordForge ? `<div class="champ"><label for="l-canal">Où publier</label>
        <select id="l-canal" name="canal"><option value="email">Par e-mail seulement</option><option value="les-deux">Par e-mail et dans #annonces sur Discord</option><option value="discord">Dans #annonces sur Discord seulement</option></select>
        <small class="aide">Les serveurs Discord qui suivent #annonces (ceux des GN) reçoivent aussi l'annonce.</small></div>` : ''}
      <div class="champ"><label for="l-cible">Destinataires</label>
        <select id="l-cible" name="cible">${Object.entries(CIBLES_LETTRE_FORGE).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select>
        <small class="aide" id="l-nb"></small></div>
      <div class="champ"><label for="l-sujet">Sujet</label><input id="l-sujet" name="sujet" maxlength="200" required></div>
      <div class="champ"><label for="l-corps">Message</label><textarea data-md id="l-corps" name="corps" rows="10" required></textarea><small>Laissez une ligne vide entre deux paragraphes. Les boutons au-dessus mettent en forme le texte (gras, listes, liens…). Une phrase pour se désabonner est ajoutée à la fin.</small></div>
      <div class="actions"><button class="bouton" type="submit">Envoyer la lettre</button></div>
    </form>
    <section class="carte">
      <h2>À savoir</h2>
      <ul class="aide">
        <li><strong>Abonnés</strong> : les personnes qui ont coché « lettre d'infos de ForgeRôle » à la création de leur compte ou dans leur profil. C'est la seule cible possible pour parler des nouveaux GN ou des nouveautés (règle de la CNIL : il faut leur accord).</li>
        <li><strong>Tous les comptes</strong> : réservé aux informations importantes sur le service (changement des CGU, sécurité, fermeture…), pas à la promotion.</li>
        <li>Au plus ${esc(quota)} e-mails partent par 24 heures (réglable dans <a href="#site">Réglages du site</a>) : au-delà, la suite part les jours suivants, après les e-mails du service. 5 lettres par jour au maximum.</li>
      </ul>
    </section>
    <h2>Lettres envoyées</h2>
    <div class="tableau-conteneur"><table class="tableau">
      <thead><tr><th>Date</th><th>Sujet</th><th>Destinataires</th><th>E-mails</th></tr></thead>
      <tbody>${lettres.map((l) => `<tr><td>${esc(dateHeure(l.created_at))}</td><td>${esc(l.sujet)}</td><td>${esc(CIBLES_LETTRE_FORGE[l.cible] || l.cible)}</td><td>${l.nb}</td></tr>`).join('') || '<tr><td colspan="4" class="vide">Aucune lettre envoyée pour l\'instant.</td></tr>'}</tbody>
    </table></div>`;
  const form = document.getElementById('form-lettre');
  const nb = document.getElementById('l-nb');
  let combien = 0;
  const compter = async () => {
    combien = await api.nbDestinatairesLettre({ cible: form.cible.value }).catch(() => 0);
    const jours = Math.ceil(combien / quota);
    nb.textContent = `${combien} personne(s) recevront cette lettre${jours > 1 ? ` (envoi étalé sur environ ${jours} jours)` : ''}.`;
  };
  form.cible.onchange = compter;
  await compter();
  const champCible = form.cible.closest('.champ');
  if (form.canal) form.canal.onchange = () => { champCible.hidden = form.canal.value === 'discord'; };
  form.onsubmit = (e) => {
    e.preventDefault();
    const d = lireFormulaire(form);
    const canal = d.canal || 'email';
    if (canal !== 'email') {
      if (canal === 'discord') {
        if (!confirm(`Publier « ${d.sujet} » dans #annonces sur Discord ?`)) return;
        action(e.submitter, async () => { await api.discordAnnonceForge(d.sujet, d.corps); form.reset(); champCible.hidden = false; }, 'Annonce envoyée sur Discord : elle arrive dans la minute.');
        return;
      }
    }
    if (!combien) { toast('Personne ne recevrait cette lettre pour l\'instant.', 'erreur'); return; }
    if (!confirm(`Envoyer « ${d.sujet} » à ${combien} personne(s) ? Un e-mail envoyé ne peut pas être rattrapé.`)) return;
    action(e.submitter, async () => {
      const n = await api.envoyerLettre({ cible: d.cible, sujet: d.sujet, corps: d.corps });
      if (canal === 'les-deux') await api.discordAnnonceForge(d.sujet, d.corps);
      toast(`Lettre mise en file pour ${n} personne(s)${canal === 'les-deux' ? ', et annonce envoyée sur Discord' : ''}.`);
      await vueLettres();
    });
  };
}

async function vueGns(ouvert) {
  const [tous, parts, comptes, partenaires] = await Promise.all([api.listGns(), api.listParticipationsToutes(), api.listComptes(null), api.listPartenaires().catch(() => [])]);
  const assos = partenaires.filter((p) => p.genre === 'association').sort((a, b) => a.nom.localeCompare(b.nom));
  const optionsAsso = (sel) => `<option value="">— aucune</option>${assos.map((a) => `<option value="${esc(a.id)}"${sel === a.id ? ' selected' : ''}>${esc(a.nom)}</option>`).join('')}`;
  const nom = (uid) => nomComplet(comptes.find((c) => c.id === uid) || {});
  const de = (g) => parts.filter((x) => x.gn_id === g.id);
  const options = (sel) => Object.entries(STATUTS_GN).map(([k, l]) => `<option value="${k}"${sel === k ? ' selected' : ''}>${esc(l)}</option>`).join('');

  vue.innerHTML = `
    <h1>GN <span class="compteur">${tous.length}</span></h1>
    <p class="aide">Un GN <strong>désactivé</strong> par son ORGA+ n'est plus visible que de vous : réactivez-le ou supprimez-le. Un GN en <strong>brouillon</strong> n'est visible que de son équipe. <strong>Publié</strong>, il apparaît sur l'accueil de ForgeRôle et accepte les inscriptions. <strong>Terminé</strong> (clos par son ORGA+), il passe dans les GN passés et devient en lecture seule, sauf pour ses ORGA+.</p>
    <div class="tableau-conteneur">
      <table class="tableau">
        <thead><tr><th>GN</th><th>Adresse</th><th>Dates</th><th>Statut</th><th>Association</th><th>Joueurs</th><th>Équipe orga</th><th>Actions</th></tr></thead>
        <tbody>${tous.map((g) => {
          const p = de(g);
          const orga = p.filter((x) => estOrgaRole(x.role));
          return `<tr data-gn="${esc(g.id)}"${g.id === ouvert ? ' class="ligne-active"' : ''}>
            <td><strong>${esc(g.nom)}</strong>${g.id === gnCourant?.id ? ' <small>(ouvert)</small>' : ''}${g.sous_titre ? `<br><small>${esc(g.sous_titre)}</small>` : ''}</td>
            <td><a href="gn.html?g=${encodeURIComponent(g.slug)}" target="_blank">${esc(g.slug)}</a></td>
            <td>${esc(g.date_debut ? fmtDateCourte(g.date_debut) : '—')}</td>
            <td><select class="choix-statut" aria-label="Statut de ${esc(g.nom)}">${options(g.statut)}</select>${g.desactive_le ? `<br><span class="badge badge-desactive" title="Désactivé le ${esc(fmtDateCourte(g.desactive_le))}">Désactivé</span>` : ''}</td>
            <td><select class="choix-asso" aria-label="Association organisatrice de ${esc(g.nom)}">${optionsAsso(g.association_id)}</select></td>
            <td>${p.filter((x) => x.role === 'joueur').length}${g.places_max ? ` / ${g.places_max}` : ''}${g.places_pnj ? `<br><small>PNJ : ${p.filter((x) => x.role === 'pnj').length} / ${g.places_pnj}</small>` : ''}</td>
            <td>${orga.length ? orga.map((x) => `${esc(nom(x.user_id))} ${badgeRole(x.role)}`).join('<br>') : '<span class="vide">personne</span>'}</td>
            <td class="actions-ligne">
              ${g.desactive_le ? '<button type="button" class="lien" data-reactiver>Réactiver</button>' : ''}
              <button type="button" class="lien" data-entrer>Entrer</button>
              <button type="button" class="lien" data-equipe>Équipe orga</button>
              <button type="button" class="lien" data-dupliquer>Dupliquer</button>
              ${g.statut === 'archive' || joursAvant(g.date_fin || g.date_debut) < 0 ? '<button type="button" class="lien" data-suite>Créer la suite</button>' : ''}
              <button type="button" class="lien lien-danger" data-supprimer>Supprimer</button>
            </td>
          </tr>`;
        }).join('')}</tbody>
      </table>
    </div>

    <div id="zone-equipe"></div>

    <section class="carte" id="carte-creation">
      <h2 id="titre-creation">Créer un GN</h2>
      <form id="form-gn" class="formulaire grille">
        <div class="champ"><label for="g-nom">Nom du GN</label><input id="g-nom" name="nom" required></div>
        <div class="champ"><label for="g-slug">Adresse de sa page</label><input id="g-slug" name="slug" required pattern="[a-z0-9\\-]+" placeholder="ex. : brumes-arvel"><small class="aide">gn.html?g=<span id="g-apercu">…</span></small></div>
        <div class="champ pleine"><label for="g-sous">Sous-titre</label><input id="g-sous" name="sous_titre" placeholder="Ex. : GN médiéval-fantastique"></div>
        <div class="champ"><label for="g-debut">Début</label><input id="g-debut" name="date_debut" type="date"></div>
        <div class="champ"><label for="g-fin">Fin</label><input id="g-fin" name="date_fin" type="date"></div>
        <div class="champ"><label for="g-lieu">Lieu</label><input id="g-lieu" name="lieu"></div>
        <div class="champ"><label for="g-places">Places joueurs</label><input id="g-places" name="places_max" type="number" min="1" placeholder="Illimité"></div>
        <div class="champ"><label for="g-statut">Statut</label><select id="g-statut" name="statut">${options('brouillon')}</select></div>
        <div class="champ"><label for="g-asso">Association organisatrice</label><select id="g-asso" name="association_id">${optionsAsso(null)}</select><small class="aide">Affichée sur la page du GN ; le GN apparaît sur la page de l'association.</small></div>
        <div class="champ"><label for="g-modele">Reprendre les règles de</label>
          <select id="g-modele" name="modele"><option value="">— partir de zéro</option>${tous.map((g) => `<option value="${esc(g.id)}">${esc(g.nom)}</option>`).join('')}</select>
          <small class="aide">Copie le budget de points, les archétypes, les compétences (avec leurs prérequis) et les tâches, sans les joueurs.</small></div>
        <div class="champ"><label for="g-suite">Suite de (facultatif)</label>
          <select id="g-suite" name="suite_de"><option value="">— nouveau jeu</option>${tous.map((g) => `<option value="${esc(g.id)}">${esc(g.nom)}</option>`).join('')}</select>
          <small class="aide">Les joueurs pourront reprendre leur perso vivant de ce GN.</small></div>
        <div class="champ"><label for="g-annees">Années écoulées en jeu</label><input id="g-annees" name="annees_ecoulees" type="number" min="0" value="0"><small class="aide">L'âge des persos repris avance d'autant.</small></div>
        <div class="champ"><label for="g-resp">ORGA+ responsable</label>
          <select id="g-resp" name="responsable"><option value="">— plus tard</option>${comptes.slice().sort((a, b) => nomComplet(a).localeCompare(nomComplet(b))).map((c) => `<option value="${esc(c.id)}">${esc(nomComplet(c))} (${esc(c.email)})</option>`).join('')}</select></div>
        <div class="actions pleine"><button class="bouton" type="submit">Créer le GN</button></div>
      </form>
    </section>`;

  const form = document.getElementById('form-gn');
  let slugTouche = false;
  const apercu = () => { document.getElementById('g-apercu').textContent = form.slug.value || '…'; };
  form.nom.oninput = () => { if (!slugTouche) form.slug.value = versAdresse(form.nom.value); apercu(); };
  form.slug.oninput = () => { slugTouche = true; form.slug.value = versAdresse(form.slug.value).replace(/-$/, '') + (form.slug.value.endsWith('-') ? '-' : ''); apercu(); };
  // « Créer ce GN » depuis une demande : formulaire prérempli
  let depuisDemande = null;
  try { depuisDemande = JSON.parse(sessionStorage.getItem('forge-gn-demande') || 'null'); } catch (e) { depuisDemande = null; }
  if (depuisDemande) {
    const det = depuisDemande.details || {};
    form.nom.value = det.nom_gn || '';
    form.slug.value = versAdresse(det.nom_gn || '');
    form.lieu.value = det.lieu || '';
    form.statut.value = 'brouillon';
    const compte = comptes.find((c) => (c.email || '').toLowerCase() === depuisDemande.email);
    if (compte) form.responsable.value = compte.id;
    apercu();
    document.getElementById('titre-creation').textContent = `Créer le GN demandé par ${depuisDemande.nom}`;
    const note = document.createElement('p');
    note.className = 'encart';
    note.innerHTML = `Demande de <strong>${esc(depuisDemande.nom)}</strong> (${esc(depuisDemande.email)})${det.asso ? ` · ${esc(det.asso)}` : ''}${det.dates ? ` · ${esc(det.dates)}` : ''}${det.joueurs ? ` · ${esc(det.joueurs)} joueurs` : ''}.
      ${compte ? 'Son compte est choisi comme ORGA+ responsable.' : 'Cette personne n\'a pas encore de compte : vous la nommerez ORGA+ quand elle en aura créé un.'}
      <button type="button" class="lien" id="annuler-demande">Annuler</button>`;
    form.before(note);
    document.getElementById('annuler-demande').onclick = () => { sessionStorage.removeItem('forge-gn-demande'); vueGns(); };
    setTimeout(() => document.getElementById('carte-creation').scrollIntoView({ behavior: 'smooth' }), 50);
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    const d = lireFormulaire(form);
    const { modele, responsable, ...champs } = d;
    Object.keys(champs).forEach((k) => { if (champs[k] === '') champs[k] = null; });
    if (champs.places_max) champs.places_max = Number(champs.places_max);
    champs.annees_ecoulees = Number(champs.annees_ecoulees || 0);
    action(form.querySelector('[type=submit]'), async () => {
      const g = await api.creerGn(champs, modele || null);
      if (responsable) await api.setRoleGn(responsable, 'mjplus', g.id);
      if (depuisDemande) {
        await api.saveDemande(depuisDemande.id, { gn_cree: g.id, statut: 'traitee' });
        sessionStorage.removeItem('forge-gn-demande');
        depuisDemande = null;
      }
      await vueGns(g.id);
    }, 'GN créé.');
  };

  vue.querySelectorAll('tr[data-gn]').forEach((tr) => {
    const g = tous.find((x) => x.id === tr.dataset.gn);
    const statut = tr.querySelector('.choix-statut');
    statut.onchange = () => {
      const msg = { publie: `Publier ${g.nom} ? Il apparaîtra sur l'accueil et tout le monde pourra s'y inscrire.`, archive: `Archiver ${g.nom} ? Il disparaîtra de l'accueil, ses données sont gardées.`, brouillon: `Repasser ${g.nom} en brouillon ? Il ne sera plus visible que de son équipe.` }[statut.value];
      if (!confirm(msg)) { statut.value = g.statut; return; }
      action(statut, async () => { await api.modifierGn(g.id, { statut: statut.value }); g.statut = statut.value; }, 'Statut modifié.')
        .then(() => { statut.value = g.statut; });
    };
    const asso = tr.querySelector('.choix-asso');
    asso.onchange = () => action(asso, async () => { await api.modifierGn(g.id, { association_id: asso.value || null }); g.association_id = asso.value || null; }, 'Association enregistrée.')
      .then(() => { asso.value = g.association_id || ''; });
    tr.querySelector('[data-entrer]').onclick = () => { api.choisirGn(g.id); location.hash = 'accueil'; location.reload(); };
    tr.querySelector('[data-equipe]').onclick = () => dessinerEquipe(g);
    const reactiver = tr.querySelector('[data-reactiver]');
    if (reactiver) {
      reactiver.onclick = () => {
        if (!confirm(`Réactiver ${g.nom} ? Il redevient visible de son équipe et, s'il est publié, de tout le monde.`)) return;
        action(reactiver, async () => { await api.desactiverGn(g.id, false); await vueGns(g.id); }, 'GN réactivé.');
      };
    }
    const suite = tr.querySelector('[data-suite]');
    if (suite) {
      suite.onclick = () => {
        form.reset();
        form.nom.value = `${g.nom} II`;
        form.slug.value = versAdresse(`${g.slug}-2`);
        form.sous_titre.value = g.sous_titre || '';
        form.lieu.value = g.lieu || '';
        form.modele.value = g.id;
        form.suite_de.value = g.id;
        form.annees_ecoulees.value = 1;
        form.statut.value = 'brouillon';
        slugTouche = true;
        apercu();
        document.getElementById('titre-creation').textContent = `Créer la suite de ${g.nom}`;
        document.getElementById('carte-creation').scrollIntoView({ behavior: 'smooth' });
        form.nom.focus();
      };
    }
    tr.querySelector('[data-dupliquer]').onclick = () => {
      form.reset();
      form.nom.value = `${g.nom} (copie)`;
      form.slug.value = versAdresse(`${g.slug}-copie`);
      form.sous_titre.value = g.sous_titre || '';
      form.lieu.value = g.lieu || '';
      form.modele.value = g.id;
      form.statut.value = 'brouillon';
      slugTouche = true;
      apercu();
      document.getElementById('titre-creation').textContent = `Dupliquer ${g.nom}`;
      document.getElementById('carte-creation').scrollIntoView({ behavior: 'smooth' });
      form.nom.focus();
    };
    tr.querySelector('[data-supprimer]').onclick = async (e) => {
      const tape = prompt(`Supprimer définitivement ${g.nom} avec ses fiches, BG, documents, tâches et annonces ? Les comptes des joueurs sont gardés.\n\nPour confirmer, tapez le nom du GN :`);
      if (tape == null) return;
      if (tape.trim() !== g.nom) { toast('Le nom ne correspond pas : rien n\'a été supprimé.', 'erreur'); return; }
      const mdp = await demanderMotDePasse(`Supprimer ${g.nom}`, 'Cette suppression est définitive. Retapez votre mot de passe pour confirmer.');
      if (mdp == null) return;
      action(e.target, async () => {
        await api.verifierMotDePasse(mdp);
        await api.supprimerGn(g.id);
        if (g.id === gnCourant?.id) { location.hash = 'jeux'; location.reload(); return; }
        await vueGns();
      }, 'GN supprimé.');
    };
  });

  function dessinerEquipe(g) {
    vue.querySelectorAll('tr[data-gn]').forEach((x) => x.classList.toggle('ligne-active', x.dataset.gn === g.id));
    const orga = de(g).filter((x) => estOrgaRole(x.role));
    const zone = document.getElementById('zone-equipe');
    zone.innerHTML = `
      <section class="carte">
        <h2>Équipe orga de ${esc(g.nom)}</h2>
        ${orga.length ? `<ul class="liste-equipe">${orga.map((x) => `
          <li data-user="${esc(x.user_id)}">${esc(nom(x.user_id))}
            <select class="choix-role-orga" aria-label="Rôle de ${esc(nom(x.user_id))}">
              ${['mj', 'mjplus', 'joueur', 'pnj'].map((r) => `<option value="${r}"${x.role === r ? ' selected' : ''}>${esc(ROLES_GN[r])}</option>`).join('')}
              <option value="">Retirer de ce GN</option>
            </select></li>`).join('')}</ul>` : '<p class="vide">Personne pour l\'instant.</p>'}
        <form id="form-ajout-orga" class="formulaire en-ligne">
          <select name="user" aria-label="Personne à ajouter" required><option value="">Ajouter quelqu'un…</option>
            ${comptes.filter((c) => !orga.some((x) => x.user_id === c.id)).sort((a, b) => nomComplet(a).localeCompare(nomComplet(b))).map((c) => `<option value="${esc(c.id)}">${esc(nomComplet(c))} (${esc(c.email)})</option>`).join('')}</select>
          <select name="role" aria-label="Rôle"><option value="mj">ORGA</option><option value="mjplus">ORGA+</option><option value="joueur">Joueur</option></select>
          <button class="bouton" type="submit">Ajouter à l'équipe</button>
        </form>
      </section>`;
    zone.querySelectorAll('[data-user]').forEach((li) => {
      const sel = li.querySelector('select');
      sel.onchange = () => action(sel, async () => {
        await api.setRoleGn(li.dataset.user, sel.value || null, g.id);
        await vueGns(g.id);
      }, 'Équipe mise à jour.');
    });
    const f = document.getElementById('form-ajout-orga');
    f.onsubmit = (e) => {
      e.preventDefault();
      action(f.querySelector('[type=submit]'), async () => {
        await api.setRoleGn(f.user.value, f.role.value, g.id);
        await vueGns(g.id);
      }, 'Ajouté à l\'équipe.');
    };
    zone.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  if (ouvert && tous.some((g) => g.id === ouvert)) dessinerEquipe(tous.find((g) => g.id === ouvert));
}

// ---------------------------------------------------------------------
//  Demandes de contact (super admin)
// ---------------------------------------------------------------------
const MOTIFS_DEMANDE = { creer_gn: 'Ouvrir un GN', question: 'Question', partenariat: 'Partenariat', technique: 'Problème technique', suggestion: 'Suggestion', autre: 'Autre' };
const STATUTS_DEMANDE = { nouvelle: 'Nouvelle', en_cours: 'En cours', traitee: 'Traitée', archivee: 'Archivée' };
const DETAILS_DEMANDE = {
  nom_gn: 'Nom du GN', asso: 'Association', dates: 'Dates envisagées', joueurs: 'Joueurs prévus', lieu: 'Lieu',
  structure: 'Structure', activite: 'Activité', site: 'Site web', page: 'Page', appareil: 'Appareil',
  genre: 'Type de suggestion', gn: 'Dans le GN', role: 'Rôle',
};

// Demandes adressées à ForgeRôle (super admin) ou, avec gn, questions des joueurs aux orgas de ce GN
async function vueDemandes(ouverte, { gn: g = null } = {}) {
  const cleMenu = g ? 'questions-orga' : 'demandes';
  const demandes = await api.listDemandes(g ? { gn: g } : undefined);
  const nouvelles = demandes.filter((d) => d.statut === 'nouvelle').length;
  if (g) nbQuestionsNouvelles = nouvelles; else nbDemandesNouvelles = nouvelles;
  dessinerMenu(cleMenu);
  const recharger = (id) => vueDemandes(id, { gn: g });
  const equipe = g ? 'Les orgas' : 'ForgeRôle';
  const filtres = { statut: 'actives', motif: '' };
  vue.innerHTML = `
    <h1>${g ? 'Questions des joueurs' : 'Demandes'} <span class="compteur">${demandes.length}</span></h1>
    <p class="aide">${g
    ? 'Les questions posées par les joueurs et PNJ de ce GN depuis leur espace (« Questions aux orgas »). Votre réponse s\'affiche dans leur espace ; s\'ils répondent, la question repasse en « Nouvelle ».'
    : `Les messages envoyés depuis la page <a href="contact.html" target="_blank">Contact</a> et les demandes des personnes connectées (« Mes demandes »). Répondez ici : la réponse est gardée dans l'historique${api.mode === 'demo' ? ' (en mode réel, elle partira aussi par e-mail)' : ' et part aussi par e-mail'}.`}</p>
    <div class="filtres">
      <select id="dm-statut" aria-label="Statut"><option value="actives">Nouvelles et en cours</option>${Object.entries(STATUTS_DEMANDE).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}<option value="">Toutes</option></select>
      ${g ? '' : `<select id="dm-motif" aria-label="Motif"><option value="">Tous les motifs</option>${Object.entries(MOTIFS_DEMANDE).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select>`}
    </div>
    <div class="demandes">
      <ul class="liste-demandes" id="dm-liste"></ul>
      <div id="dm-detail" class="carte dm-detail"><p class="vide">Choisissez une demande.</p></div>
    </div>`;
  const liste = document.getElementById('dm-liste');
  const dessinerListe = () => {
    const vues = demandes.filter((d) => (filtres.statut === 'actives' ? ['nouvelle', 'en_cours'].includes(d.statut) : !filtres.statut || d.statut === filtres.statut)
      && (!filtres.motif || d.motif === filtres.motif));
    liste.innerHTML = vues.length ? vues.map((d) => `
      <li><button type="button" data-dm="${esc(d.id)}" class="${d.id === ouverte ? 'actif' : ''}${d.statut === 'nouvelle' ? ' nouvelle' : ''}">
        <span class="dm-haut"><span class="badge badge-dm-${d.statut}">${esc(STATUTS_DEMANDE[d.statut])}</span> <small>${esc(new Date(d.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }))}</small></span>
        <strong>${esc(d.sujet || MOTIFS_DEMANDE[d.motif])}</strong>
        <small>${esc(d.nom)}${g ? '' : ` · ${esc(MOTIFS_DEMANDE[d.motif])}`}${d.nb_reponses ? ` · ${d.nb_reponses} réponse(s)` : ''}</small>
      </button></li>`).join('') : '<li class="vide">Aucune demande ici.</li>';
    liste.querySelectorAll('[data-dm]').forEach((b) => { b.onclick = () => ouvrir(b.dataset.dm); });
  };
  document.getElementById('dm-statut').onchange = (e) => { filtres.statut = e.target.value; dessinerListe(); };
  const selMotif = document.getElementById('dm-motif');
  if (selMotif) selMotif.onchange = (e) => { filtres.motif = e.target.value; dessinerListe(); };

  async function ouvrir(idDemande) {
    ouverte = idDemande;
    const d = demandes.find((x) => x.id === idDemande);
    if (!d) return;
    liste.querySelectorAll('[data-dm]').forEach((b) => b.classList.toggle('actif', b.dataset.dm === idDemande));
    const messages = await api.listMessagesDemande(d.id);
    const quand = (t) => new Date(t).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
    const details = Object.entries(d.details || {}).filter(([, v]) => v);
    const zone = document.getElementById('dm-detail');
    zone.innerHTML = `
      <div class="dm-entete">
        <div><h2>${esc(d.sujet || MOTIFS_DEMANDE[d.motif])}</h2>
        <p class="aide">${g ? '' : `${esc(MOTIFS_DEMANDE[d.motif])} · `}${esc(d.nom)} · <a href="mailto:${esc(d.email)}">${esc(d.email)}</a>${!g && d.user_id ? ' · a un compte' : ''}</p></div>
        <select id="dm-change-statut" aria-label="Statut de la demande">${Object.entries(STATUTS_DEMANDE).map(([k, l]) => `<option value="${k}"${d.statut === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>
      </div>
      ${details.length ? `<dl class="dm-infos">${details.map(([k, v]) => `<div><dt>${esc(DETAILS_DEMANDE[k] || k)}</dt><dd>${/^https?:\/\//.test(v) ? `<a href="${esc(v)}" target="_blank" rel="noopener">${esc(v)}</a>` : esc(v)}</dd></div>`).join('')}</dl>` : ''}
      ${!g && d.motif === 'creer_gn' ? (d.gn_cree
        ? `<p class="encart">GN créé à partir de cette demande : <a href="#gns/${esc(d.gn_cree)}">voir dans la gestion des GN</a>.</p>`
        : '<p><button type="button" class="bouton" id="dm-creer-gn">Créer ce GN</button> <small class="aide">Ouvre le formulaire de création prérempli (en brouillon).</small></p>') : ''}
      ${!g && d.motif === 'partenariat' ? '<p><button type="button" class="bouton bouton-secondaire" id="dm-partenaire">Créer sa vitrine</button> <small class="aide">Ouvre la fiche préremplie ; si le demandeur a un compte, il en devient gérant.</small></p>' : ''}
      <ol class="fil">
        <li class="fil-msg demandeur"><small>${esc(d.nom)} · ${esc(quand(d.created_at))}</small>${texteEnParagraphes(d.message)}</li>
        ${messages.map((m) => `<li class="fil-msg ${m.de_la_forge ? 'forge' : 'demandeur'}"><small>${esc(m.de_la_forge ? equipe : d.nom)} · ${esc(quand(m.created_at))}</small>${texteEnParagraphes(m.texte)}</li>`).join('')}
      </ol>
      <form id="dm-reponse" class="formulaire">
        <div class="champ"><label for="dm-texte">Répondre à ${esc(d.nom)}</label><textarea id="dm-texte" name="texte" rows="4" required></textarea></div>
        <div class="actions"><button class="bouton" type="submit">Envoyer la réponse</button></div>
      </form>
      <form id="dm-notes" class="formulaire">
        <div class="champ"><label for="dm-notes-texte">Notes internes <small class="aide">(jamais visibles ${g ? 'du joueur' : 'du demandeur'})</small></label><textarea id="dm-notes-texte" name="notes_internes" rows="3">${esc(d.notes_internes || '')}</textarea></div>
        <div class="actions"><button class="bouton bouton-secondaire" type="submit">Enregistrer les notes</button>
        <button type="button" class="lien lien-danger" id="dm-suppr">Supprimer la demande</button></div>
      </form>`;
    document.getElementById('dm-change-statut').onchange = (e) => action(e.target, async () => {
      await api.saveDemande(d.id, { statut: e.target.value });
      d.statut = e.target.value;
      const n = demandes.filter((x) => x.statut === 'nouvelle').length;
      if (g) nbQuestionsNouvelles = n; else nbDemandesNouvelles = n;
      dessinerMenu(cleMenu);
      dessinerListe();
    }, 'Statut modifié.');
    const fr = document.getElementById('dm-reponse');
    fr.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, async () => {
        await api.repondreDemande(d.id, fr.texte.value);
        await recharger(d.id);
      }, 'Réponse enregistrée.');
    };
    const fn = document.getElementById('dm-notes');
    fn.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, async () => { await api.saveDemande(d.id, { notes_internes: fn.notes_internes.value }); d.notes_internes = fn.notes_internes.value; }, 'Notes enregistrées.');
    };
    document.getElementById('dm-suppr').onclick = (e) => {
      if (!confirm(`Supprimer définitivement la demande de ${d.nom} et ses échanges ?`)) return;
      action(e.target, async () => { await api.supprimerDemande(d.id); await recharger(); }, 'Demande supprimée.');
    };
    const versPartenaire = document.getElementById('dm-partenaire');
    if (versPartenaire) {
      versPartenaire.onclick = () => {
        const det = d.details || {};
        sessionStorage.setItem('forge-partenaire-demande', JSON.stringify({
          nom: det.structure || d.nom, site_url: det.site || '', description: det.activite || '', gerant_propose: d.user_id || null,
          ...(/asso/i.test(`${det.type || ''} ${det.structure || ''}`) ? { genre: 'association', categorie: 'association' } : {}),
        }));
        location.hash = '#partenaires/nouveau';
      };
    }
    const creer = document.getElementById('dm-creer-gn');
    if (creer) {
      creer.onclick = () => {
        sessionStorage.setItem('forge-gn-demande', JSON.stringify({ id: d.id, nom: d.nom, email: d.email, details: d.details || {} }));
        location.hash = '#gns';
      };
    }
  }
  dessinerListe();
  if (ouverte) await ouvrir(ouverte);
}

// Côté demandeur : mes demandes à ForgeRôle, ou (gn) mes questions aux orgas d'un GN
const MOTIFS_TICKET = ['question', 'technique', 'suggestion', 'creer_gn', 'partenariat', 'autre'];
const STATUTS_TICKET = { nouvelle: 'Envoyée', en_cours: 'Réponse reçue', traitee: 'Traitée', archivee: 'Close' };
async function vueMesDemandes(ouverte, { gn: g = null } = {}) {
  const demandes = await api.listMesDemandes(g ? { gn: g } : undefined);
  const equipe = g ? 'Les orgas' : 'ForgeRôle';
  const recharger = (id) => vueMesDemandes(id, { gn: g });
  vue.innerHTML = `
    <h1>${g ? 'Questions aux orgas' : 'Mes demandes'}</h1>
    <p class="aide">${g
    ? `Une question sur ce GN (règles, personnage, logistique…) ? Posez-la ici : les ORGA+ de ${esc(gnCourant.nom)} vous répondent dans cet espace.`
    : 'Écrivez à l\'équipe de ForgeRôle (question, souci technique, ouverture d\'un GN, partenariat…) et suivez ici ses réponses. Pour une question sur un GN, passez plutôt par « Questions aux orgas » dans l\'espace de ce GN.'}</p>
    <details class="carte" id="dm-nouvelle"${demandes.length ? '' : ' open'}>
      <summary><strong>${g ? 'Poser une question' : 'Nouvelle demande'}</strong></summary>
      <form id="form-ticket" class="formulaire">
        ${g ? '' : `<div class="champ"><label for="t-motif">Motif</label><select id="t-motif" name="motif">${MOTIFS_TICKET.map((k) => `<option value="${k}">${esc(MOTIFS_DEMANDE[k])}</option>`).join('')}</select></div>`}
        <div class="champ"><label for="t-sujet">Sujet</label><input id="t-sujet" name="sujet" maxlength="150" placeholder="En quelques mots"></div>
        <div class="champ"><label for="t-message">${g ? 'Votre question' : 'Votre message'} <span class="requis">*</span></label><textarea id="t-message" name="message" rows="5" maxlength="5000" required></textarea></div>
        <div class="actions"><button class="bouton" type="submit">Envoyer</button></div>
      </form>
    </details>
    ${demandes.length ? `<div class="demandes">
      <ul class="liste-demandes" id="dm-liste">${demandes.map((d) => `
        <li><button type="button" data-dm="${esc(d.id)}" class="${d.id === ouverte ? 'actif' : ''}">
          <span class="dm-haut"><span class="badge badge-dm-${d.statut}">${esc(STATUTS_TICKET[d.statut])}</span> <small>${esc(new Date(d.updated_at || d.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }))}</small></span>
          <strong>${esc(d.sujet || MOTIFS_DEMANDE[d.motif])}</strong>
          <small>${d.nb_reponses ? `${d.nb_reponses} message(s)` : 'Pas encore de réponse'}</small>
        </button></li>`).join('')}</ul>
      <div id="dm-detail" class="carte dm-detail"><p class="vide">Choisissez une demande pour voir les échanges.</p></div>
    </div>` : `<p class="vide">${g ? 'Vous n\'avez pas encore posé de question.' : 'Vous n\'avez encore envoyé aucune demande.'}</p>`}`;
  const form = document.getElementById('form-ticket');
  form.onsubmit = (e) => {
    e.preventDefault();
    const d = lireFormulaire(form);
    action(e.submitter, async () => {
      const id = await api.envoyerDemande({
        motif: d.motif || 'question', sujet: d.sujet, message: d.message, gn: g,
        nom: nomComplet(moi()) || moi().email, email: moi().email,
      });
      await recharger(id);
    }, g ? 'Question envoyée aux orgas.' : 'Demande envoyée à ForgeRôle.');
  };
  vue.querySelectorAll('[data-dm]').forEach((b) => { b.onclick = () => ouvrir(b.dataset.dm); });

  async function ouvrir(idDemande) {
    const d = demandes.find((x) => x.id === idDemande);
    if (!d) return;
    vue.querySelectorAll('[data-dm]').forEach((b) => b.classList.toggle('actif', b.dataset.dm === idDemande));
    const messages = await api.listMessagesDemande(d.id);
    const quand = (t) => new Date(t).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
    const zone = document.getElementById('dm-detail');
    if (!zone) return; // page quittée pendant le chargement des messages
    zone.innerHTML = `
      <div class="dm-entete"><div><h2>${esc(d.sujet || MOTIFS_DEMANDE[d.motif])}</h2>
        <p class="aide">${g ? '' : `${esc(MOTIFS_DEMANDE[d.motif])} · `}envoyée le ${esc(quand(d.created_at))}</p></div>
        <span class="badge badge-dm-${d.statut}">${esc(STATUTS_TICKET[d.statut])}</span></div>
      <ol class="fil">
        <li class="fil-msg demandeur"><small>Vous · ${esc(quand(d.created_at))}</small>${texteEnParagraphes(d.message)}</li>
        ${messages.map((m) => `<li class="fil-msg ${m.de_la_forge ? 'forge' : 'demandeur'}"><small>${esc(m.de_la_forge ? equipe : 'Vous')} · ${esc(quand(m.created_at))}</small>${texteEnParagraphes(m.texte)}</li>`).join('')}
      </ol>
      <form id="dm-relance" class="formulaire">
        <div class="champ"><label for="dm-texte">${d.statut === 'traitee' || d.statut === 'archivee' ? 'Rouvrir la demande avec un nouveau message' : 'Ajouter un message'}</label><textarea id="dm-texte" name="texte" rows="3" required></textarea></div>
        <div class="actions"><button class="bouton bouton-secondaire" type="submit">Envoyer</button></div>
      </form>`;
    const fr = document.getElementById('dm-relance');
    fr.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, async () => { await api.repondreDemande(d.id, fr.texte.value, { deLaForge: false }); await recharger(d.id); }, 'Message envoyé.');
    };
  }
  if (ouverte) await ouvrir(ouverte);
  else if (demandes.length && window.matchMedia('(min-width: 50em)').matches) await ouvrir(demandes[0].id);
}

const DROITS = [
  ['Voir les joueurs', 'ses joueurs (tous si confié)', 'tous', 'tous'],
  ['Fiche perso, fiche secrète, archétype, compétences (dans le budget)', 'ses joueurs (tous si confié)', 'tous', 'tous'],
  ['Dépasser le budget de points (avec note)', false, true, true],
  ['Validation « ORGA référent » des fiches et BG', 'ses joueurs', 'ses joueurs', 'ses joueurs'],
  ['Validation « ORGA+ » des fiches et BG', false, true, true],
  ['Déposer des BG et des documents', true, true, true],
  ['Voir et valider les inscriptions (infos personnelles)', 'si confié', true, true],
  ['Attribuer les ORGA référents', false, true, true],
  ['Supprimer des documents et des BG', 'si confié', true, true],
  ['Publier des annonces', 'si confié', true, true],
  ['Modifier la date, le lieu et la page du GN', false, true, true],
  ['Créer archétypes et compétences, régler coûts et points', 'si confié', true, true],
  ['Gérer les tâches des joueurs et la page équipe', false, true, true],
  ['Répondre aux questions des joueurs du GN', 'si confié', true, true],
  ['Créer les groupes et factions, y placer les joueurs', 'si confié', true, true],
  ['Confier des responsabilités à un ORGA (inscriptions, annonces, règles, questions, suppressions, groupes)', false, true, true],
  ['Gérer les comptes (rôles dans chaque GN, suppression)', false, false, true],
  ['Créer les GN et nommer leur équipe orga', false, false, true],
];

function dateHeure(d) {
  if (!d) return '—';
  return new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

async function vueAdmin(recherche) {
  const [comptes, parts, tous, relances] = await Promise.all([api.listComptes(null), api.listParticipationsToutes(), api.listGns(), api.listRelances().catch(() => [])]);
  const relanceDe = new Map(relances.map((x) => [x.user_id, x]));
  const nomGn = (id) => tous.find((g) => g.id === id)?.nom || '?';
  const gnsDe = (c) => parts.filter((x) => x.user_id === c.id);
  const jamais = comptes.filter((c) => !c.last_sign_in_at).length;
  const nonConfirmes = comptes.filter((c) => !c.email_confirmed_at).length;
  const sansGn = comptes.filter((c) => !gnsDe(c).length).length;
  const orgas = comptes.filter((c) => gnsDe(c).some((x) => estOrgaRole(x.role))).length;

  vue.innerHTML = `
    <h1>Comptes</h1>
    <p class="aide">Tous les comptes de ForgeRôle. Les rôles ORGA et ORGA+ se donnent GN par GN, dans <a href="#gns">GN</a> (bouton « Équipe orga »).</p>
    <div class="tuiles">
      <div class="tuile"><span class="tuile-valeur">${comptes.length}</span><span class="tuile-libelle">comptes</span></div>
      <div class="tuile"><span class="tuile-valeur">${orgas}</span><span class="tuile-libelle">organisateurs (ORGA ou ORGA+ d'au moins un GN)</span></div>
      <div class="tuile"><span class="tuile-valeur">${comptes.filter((c) => c.super_admin).length}</span><span class="tuile-libelle">admin(s) ForgeRôle</span></div>
      <div class="tuile"><span class="tuile-valeur">${sansGn}</span><span class="tuile-libelle">inscrits à aucun GN</span></div>
      <div class="tuile"><span class="tuile-valeur">${jamais}</span><span class="tuile-libelle">jamais connectés</span></div>
      <div class="tuile"><span class="tuile-valeur">${nonConfirmes}</span><span class="tuile-libelle">emails non confirmés</span></div>
      <div class="tuile"><span class="tuile-valeur">${relances.length}</span><span class="tuile-libelle">relancés pour inactivité (2 ans sans connexion)</span></div>
    </div>

    <div class="barre-outils">
      <input type="search" id="recherche" placeholder="Rechercher un nom ou un email…" aria-label="Rechercher" value="${esc(recherche || '')}">
      <select id="filtre-role" aria-label="Filtrer"><option value="">Tous les comptes</option>
        <optgroup label="Par GN">${tous.map((g) => `<option value="gn:${esc(g.id)}">${esc(g.nom)}</option>`).join('')}</optgroup>
        <option value="orga">Organisateurs</option><option value="aucun">Inscrits à aucun GN</option><option value="super">Admin ForgeRôle</option></select>
      <button type="button" class="bouton bouton-secondaire" id="export-comptes">Exporter les comptes</button>
    </div>
    <div class="tableau-conteneur">
      <table class="tableau">
        <thead><tr><th data-tri="nom">Nom</th><th data-tri="email">Email</th><th data-tri="gns">GN et rôles</th><th data-tri="super">Admin ForgeRôle</th><th data-tri="inscrit">Inscrit le</th><th data-tri="connexion">Dernière connexion</th><th>Actions</th></tr></thead>
        <tbody id="lignes"></tbody>
      </table>
    </div>

    <section class="carte">
      <h2>Qui peut faire quoi ?</h2>
      <div class="tableau-conteneur">
        <table class="tableau tableau-droits">
          <thead><tr><th></th><th>ORGA</th><th>ORGA+</th><th>Admin ForgeRôle</th></tr></thead>
          <tbody>${DROITS.map(([l, ...d]) => `<tr><td>${esc(l)}</td>${d.map((v) => `<td>${v === true ? '✔' : v ? esc(v) : '—'}</td>`).join('')}</tr>`).join('')}</tbody>
        </table>
      </div>
      <p class="aide">Les rôles ORGA et ORGA+ sont donnés GN par GN : une même personne peut être ORGA+ sur un jeu et joueur sur un autre. Les joueurs ne voient que leurs propres données, et rien ne passe d'un GN à l'autre. Ces règles sont appliquées par la base de données elle-même, pas seulement par l'affichage.</p>
    </section>`;

  const tbody = document.getElementById('lignes');
  const champRecherche = document.getElementById('recherche');
  const filtre = document.getElementById('filtre-role');
  const etatTri = { cle: 'nom', sens: 'asc' };
  const trier = brancherTri(vue.querySelector('.tableau'), {
    nom: (c) => `${c.nom || ''} ${c.prenom || ''}`.trim().toLowerCase(),
    email: (c) => c.email,
    gns: (c) => gnsDe(c).map((x) => nomGn(x.gn_id)).sort().join(', '),
    super: (c) => (c.super_admin ? 0 : 1),
    inscrit: (c) => c.created_at,
    connexion: (c) => c.last_sign_in_at,
  }, etatTri, () => dessiner());

  const dessiner = () => {
    const f = champRecherche.value.trim().toLowerCase();
    const r = filtre.value;
    const garde = (c) => {
      const p = gnsDe(c);
      if (!r) return true;
      if (r === 'super') return c.super_admin;
      if (r === 'aucun') return !p.length;
      if (r === 'orga') return p.some((x) => estOrgaRole(x.role));
      return p.some((x) => x.gn_id === r.slice(3));
    };
    const liste = trier(comptes.filter((c) => garde(c) && (!f || [nomComplet(c), c.email].join(' ').toLowerCase().includes(f))));
    tbody.innerHTML = liste.length ? liste.map((c) => {
      const cEstMoi = c.id === moi().id;
      const p = gnsDe(c);
      return `<tr data-id="${esc(c.id)}">
        <td>${esc(nomComplet(c))}${cEstMoi ? ' <small>(vous)</small>' : ''}</td>
        <td>${esc(c.email)}${c.email_confirmed_at ? '' : '<br><span class="badge badge-soumis">non confirmé</span>'}</td>
        <td>${p.length ? p.map((x) => `${esc(nomGn(x.gn_id))} <span class="badge${estOrgaRole(x.role) ? ' badge-mj' : ''}">${esc(ROLES_GN[x.role])}</span>`).join('<br>') : '<span class="vide">aucun</span>'}</td>
        <td><input type="checkbox" class="choix-super" aria-label="${esc(nomComplet(c))} est admin ForgeRôle"${c.super_admin ? ' checked' : ''}${cEstMoi ? ' disabled' : ''}></td>
        <td>${esc(fmtDateCourte(c.created_at))}</td>
        <td>${esc(dateHeure(c.last_sign_in_at))}${relanceDe.has(c.id) ? `<br><span class="badge badge-attente" title="Relancé le ${esc(fmtDateCourte(relanceDe.get(c.id).relance1_le))}">Suppression prévue le ${esc(fmtDateCourte(relanceDe.get(c.id).suppression_prevue + 'T12:00:00'))}</span>` : ''}</td>
        <td class="actions-ligne">
          <button type="button" class="lien" data-mdp>Envoyer un lien de mot de passe</button>
          ${cEstMoi ? '' : '<button type="button" class="lien lien-danger" data-supprimer>Supprimer</button>'}
        </td>
      </tr>`;
    }).join('') : '<tr><td colspan="7" class="vide">Aucun compte trouvé.</td></tr>';

    tbody.querySelectorAll('tr[data-id]').forEach((tr) => {
      const c = comptes.find((x) => x.id === tr.dataset.id);
      const sup = tr.querySelector('.choix-super');
      sup.onchange = () => {
        const oui = sup.checked;
        const msg = oui
          ? `Nommer ${nomComplet(c)} admin ForgeRôle ? Cette personne aura tous les droits sur tous les GN et sur les comptes.`
          : `Retirer le statut d’admin ForgeRôle à ${nomComplet(c)} ?`;
        if (!confirm(msg)) { sup.checked = !oui; return; }
        action(sup, async () => { await api.setSuperAdmin(c.id, oui); c.super_admin = oui; }, 'Statut modifié.')
          .then(() => { sup.checked = !!c.super_admin; });
      };
      tr.querySelector('[data-mdp]').onclick = async (e) => {
        const jeton = await demanderJetonAntiRobot(`Lien de mot de passe pour ${nomComplet(c)}`);
        if (jeton === null) return;
        action(e.target, () => api.resetPassword(c.email, jeton), `Lien de réinitialisation envoyé à ${c.email}.`);
      };
      const btn = tr.querySelector('[data-supprimer]');
      if (btn) {
        btn.onclick = async () => {
          if (!confirm(`Supprimer définitivement le compte de ${nomComplet(c)} (${c.email}) ? Son profil, ses personnages et ses BG dans tous les GN seront effacés.`)) return;
          const mdp = await demanderMotDePasse(`Supprimer le compte de ${nomComplet(c)}`, 'Cette suppression est définitive. Retapez votre mot de passe pour confirmer.');
          if (mdp == null) return;
          action(btn, async () => {
            await api.verifierMotDePasse(mdp);
            await api.deleteAccount(c.id);
            await vueAdmin(champRecherche.value);
          }, 'Compte supprimé.');
        };
      }
    });
  };
  dessiner();
  champRecherche.oninput = dessiner;
  filtre.onchange = dessiner;
  document.getElementById('export-comptes').onclick = () => {
    telechargerCsv([['Prénom', 'Nom', 'Email', 'GN et rôles', 'Admin ForgeRôle', 'Inscrit le', 'Dernière connexion'],
      ...comptes.map((c) => [c.prenom, c.nom, c.email, gnsDe(c).map((x) => `${nomGn(x.gn_id)} (${ROLES_GN[x.role]})`).join(', '), c.super_admin ? 'oui' : '', fmtDateCourte(c.created_at), dateHeure(c.last_sign_in_at)])], `comptes-${new Date().toISOString().slice(0, 10)}.csv`);
  };
}

// ---------------------------------------------------------------------
//  Choix du GN (une personne peut participer à plusieurs jeux)
// ---------------------------------------------------------------------
async function ecranChoixGn(gns) {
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
    ${miens.length ? `<div class="grille-gn">${miens.map((g) => carte(g, `<button type="button" class="bouton" data-entrer="${esc(g.id)}">Entrer</button>`)).join('')}</div>`
      : '<p class="encart">Vous ne participez encore à aucun GN. Inscrivez-vous à l\'un des jeux ci-dessous.</p>'}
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
  vue.querySelectorAll('[data-rejoindre]').forEach((b) => {
    b.onclick = () => {
      const g = ouverts.find((x) => x.id === b.dataset.rejoindre);
      action(b, async () => {
        const choix = await demanderInscription(api, g);
        if (!choix) return;
        await api.rejoindreGn(g.id, choix);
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
  try {
    const deja = (await api.listGns()).find((g) => g.id === aInscrire);
    if (deja && !deja.inscrit && deja.statut === 'publie') {
      const r = await api.rejoindreGn(aInscrire, { role: demande.role || 'joueur', code: demande.code || null, charte: demande.charte || null, droit_image: demande.droit_image || null,
        invitation: demande.invitation || null, groupe: demande.groupe || null });
      toast(r?.liste_attente ? `Inscription à ${deja.nom} enregistrée en liste d'attente.` : `Vous êtes inscrit à ${deja.nom} !${demande.invitation ? '' : ' Un ORGA+ validera votre inscription.'}`);
      if (r?.erreurGroupe) toast(`Groupe d'amis : ${r.erreurGroupe}`, 'erreur');
      location.hash = 'inscription';
    } else if (deja?.inscrit && demande.groupe) {
      // déjà inscrit : il ne reste qu'à rejoindre le groupe d'amis du lien
      await api.rejoindreTablee(demande.groupe);
      toast('Vous avez rejoint le groupe d\'amis.');
      location.hash = 'inscription';
    }
    if (deja) api.choisirGn(aInscrire);
  } catch (e) {
    toast(e.message, 'erreur');
    // compte tout neuf et GN avec un âge minimum : on garde la demande, elle repart une fois la date de naissance remplie
    if (/date de naissance/.test(e.message) && !demande.reessai) {
      localStorage.setItem('forge-inscrire', JSON.stringify({ ...demande, reessai: true }));
      location.hash = 'profil';
    }
  }
}

let gns;
[gns, mesVitrines] = await Promise.all([api.listGns(), api.mesVitrines().catch(() => [])]);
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
const versUnGn = !!gnDuLien || (!!pageDemandee && !VUES_FORGE[pageDemandee]);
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
  // passer directement d'un de mes GN à un autre
  document.getElementById('choix-gn')?.remove();
  const autres = gns.filter((g) => g.mon_role && g.id !== gnCourant.id);
  if (autres.length) {
    const sel = document.createElement('select');
    sel.id = 'choix-gn';
    sel.className = 'choix-gn';
    sel.setAttribute('aria-label', 'Changer de GN');
    sel.innerHTML = `<option value="">Changer de GN…</option>${autres.map((g) => `<option value="${esc(g.id)}">${esc(g.nom)}</option>`).join('')}`;
    sel.onchange = () => { if (!sel.value) return; api.choisirGn(sel.value); location.hash = 'accueil'; location.reload(); };
    document.querySelector('.utilisateur').prepend(sel);
  }
  const b = document.createElement('a');
  b.className = 'bouton bouton-petit bouton-secondaire';
  b.id = 'changer-gn';
  b.href = '#jeux';
  b.textContent = '← ForgeRôle';
  b.title = 'Tous mes jeux et mon profil';
  document.querySelector('.utilisateur').prepend(b);
}
function quitterEspaceGn() {
  gnCourant = null;
  api.choisirGn(null);
  dessinerEntete();
}
dessinerEntete();
// branché seulement maintenant : un changement d'adresse pendant le chargement ne doit pas lancer le routeur trop tôt
// une navigation dépassée par une autre peut échouer en route (GN quitté entre-temps) : on l'ignore
const routerSur = () => { const tour = tourRouteur + 1; router().catch((e) => { if (tour === tourRouteur) console.error(e); }); };
window.addEventListener('hashchange', routerSur);
document.documentElement.dataset.espacePret = '1';
router();
