// Pages orga : tableau de bord, joueurs, PNJ, liste d'attente et clôture du GN.
// Chargé à la demande par espace.js, à la première ouverture d'une de ces pages.
import {
  esc, fmtDateCourte, badgeDroitImage, datesEvenement, compteARebours, toast, action, profilComplet, nomComplet, pseudoHtml, fmtDateHeure, STATUTS_PERSO, age,
  recrutePnj, DROITS_IMAGE, gnTermine, badgeStatut, badgeRole, avatarHtml, estOrgaRole, telechargerCsv, champsFiche, SEXES, libelleDroitImage,
  lireFormulaire, champsProfilHtml, boutonsFichierHtml, brancherBoutonsFichier, champsPersoHtml, donneesPerso, champsFichePnj, champsHtml,
  lireChamps, joursAvant, enCsv, formulaireOuvert, coordonneesFermees, NOTE_COORDONNEES_FERMEES,
} from './ui.js?v=123';
import { documentsManquants } from './envois.js?v=123';
import { ciblePour, pastilleGroupeHtml } from './groupes.js?v=123';
import { creerZip } from './zip.js?v=123';

// Version du fichier : espace.js recharge la page si elle n'est pas la sienne (site mis à jour entre-temps)
export const VERSION = '?v=123';

// Fourni par espace.js au chargement. etat : ce qui change en cours de route (GN ouvert, compteurs du menu…)
let
  api, vue, etat, estMjPlus, mod, moi, outils, chargerReglesCompetences, aDroit, accesVue, tachesDuGn, tacheFaite, etatValidations, validationSimple, brancherTri,
  groupesDuGn, estSuperAdmin, dessinerMenu, brancherSuppressions, rendreCompetences, verrouillee, nomsReferents, competencesCochees,
  marquerLectureSeule, dessinerEntete, voirComme, ongletsHtml, brancherOnglets;
export function brancher(partage) {
  ({
    api, vue, etat, estMjPlus, mod, moi, outils, chargerReglesCompetences, aDroit, accesVue, tachesDuGn, tacheFaite, etatValidations, validationSimple, brancherTri,
    groupesDuGn, estSuperAdmin, dessinerMenu, brancherSuppressions, rendreCompetences, verrouillee, nomsReferents, competencesCochees,
    marquerLectureSeule, dessinerEntete, voirComme, ongletsHtml, brancherOnglets,
  } = partage);
}

// Carte « Votre GN est-il prêt ? » (lot X, ORGA+) : ce qu'il reste à préparer avant d'ouvrir les inscriptions
async function carteGnPretHtml(ev, suivi) {
  if (!estMjPlus() || etat.gnCourant?.statut === 'archive') return '';
  const [taches, competences, equipe, faq, logReglages] = await Promise.all([
    mod('taches') ? api.listTaches().catch(() => []) : [],
    mod('competences') ? api.listCompetences().catch(() => []) : [],
    mod('equipe') ? api.listEquipe().catch(() => []) : [],
    mod('faq') ? api.listFaq().catch(() => []) : [],
    api.getLogistiqueReglages().catch(() => ({})),
  ]);
  // [libellé, fait ?, lien]
  const points = [
    ['Dates du jeu', !!ev.date_debut, '#evenement'],
    ['Lieu', !!ev.lieu, '#evenement'],
    ['Infos pratiques (adresse, accueil)', !!(logReglages.adresse && logReglages.accueil), '#evenement/infos'],
    ['Présentation du jeu', !!(ev.presentation || '').trim(), '#evenement'],
    ['Nombre de places', ev.places_max != null, '#evenement/inscriptions'],
    ['Prix ou lien de billetterie', !!(ev.prix_joueur || ev.billetterie_url), '#evenement/inscriptions'],
    ['Bannière ou logo', !!(ev.banniere_url || ev.logo_url), '#evenement/apparence'],
    ['Modèle de fiche de perso adapté', Array.isArray(ev.champs_fiche), '#fiches'],
    mod('competences') && ['Compétences créées', competences.length > 0, '#competences'],
    mod('equipe') && ['Équipe orga présentée', equipe.length > 0, '#equipe'],
    mod('securite') && ['Charte publiée', !!suivi.charte, '#charte'],
    mod('faq') && ['FAQ remplie', faq.length > 0, '#faq'],
    mod('taches') && ['Tâches des joueurs', taches.length > 0, '#taches'],
    mod('logistique') && ['« Venir au GN » réglé (questions, repas, date limite)', !!logReglages.questions, '#logistique/reglages'],
  ].filter(Boolean);
  const restent = points.filter(([, ok]) => !ok);
  const publie = etat.gnCourant?.statut === 'publie';
  const cleMasque = `forge.gnpret.${etat.gnCourant.id}`;
  if (!restent.length && publie) return '';
  const replie = !restent.length || localStorage.getItem(cleMasque) === '1';
  return `<details class="carte gn-pret"${replie ? '' : ' open'} data-gn-pret="${esc(cleMasque)}">
      <summary><h2>Votre GN est-il prêt ? <small class="aide">${points.length - restent.length} / ${points.length}</small></h2></summary>
      ${publie ? '' : '<p class="encart encart-attention">Le GN est encore en brouillon : il n\'apparaît pas sur ForgeRôle. Une fois prêt, ' + (etat.reglagesForge.beta ? 'publiez-le vous-même dans <a href="#jeux">Mes jeux</a>.' : 'demandez à l\'Admin ForgeRôle de le publier (ou publiez-le depuis « Ma vitrine » si votre association en a le droit).') + '</p>'}
      <ul class="etapes-avancement">${points.map(([libelle, ok, lien]) => `<li class="${ok ? 'fait' : ''}">
        <span class="coche" aria-hidden="true">${ok ? '✔' : '○'}</span>
        ${ok ? esc(libelle) : `<a href="${lien}">${esc(libelle)}</a>`}
      </li>`).join('')}</ul>
      <p class="aide">Seuls les ORGA+ voient cette liste. Rien n'est obligatoire : c'est un pense-bête. Les modules désactivés n'y figurent pas.</p>
    </details>`;
}

const nomArchetype = (archetypes, aid) => archetypes.find((a) => a.id === aid)?.nom || '';

function totalPoints(perso, comps) {
  return (perso?.competences || []).map((cid) => comps.find((c) => c.id === cid)).filter(Boolean).reduce((t, c) => t + c.cout, 0);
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

// Inscription qu'on peut valider tout de suite (une personne en liste d'attente reçoit sa place sur la page Liste d'attente)
// Coordonnées, âges, santé : pour les orgas chargés des inscriptions, jusqu'à 3 mois après la fin du GN
const voitInfos = () => aDroit('inscriptions') && (estSuperAdmin() || !coordonneesFermees(etat.gnCourant));
const noteFermees = () => (aDroit('inscriptions') && !voitInfos() ? `<p class="aide">${NOTE_COORDONNEES_FERMEES}</p>` : '');
const badgeInscription = (j) => (j.inscription_valide_le ? '<span class="badge badge-valide">Validée</span>' : !j.infos_visibles ? '<span class="badge badge-brouillon">Non validée</span>'
  : profilComplet(j) ? '<span class="badge badge-soumis">À valider</span>' : '<span class="badge badge-brouillon">Incomplète</span>');
const inscriptionAValider = (j) => !j.inscription_valide_le && !j.liste_attente && profilComplet(j);
// Une fiche ou un BG qui attend MA validation, selon mes rôles et le réglage du GN (validation simple ou double)
function attendMaValidation(x, jeSuisReferent) {
  if (validationSimple()) return (jeSuisReferent || estMjPlus()) && !(x.valide_referent_le && x.valide_mjplus_le);
  return (jeSuisReferent && !x.valide_referent_le) || (estMjPlus() && !x.valide_mjplus_le);
}

// Part des tâches faites par chaque joueur (chacun les siennes : certaines sont réservées à des groupes)
async function compterTaches(tout) {
  if (!mod('taches')) return tout;
  const [taches, faites, appartenances] = await Promise.all([
    tachesDuGn(), api.listTachesFaites(), mod('groupes') ? api.listGroupeMembres().catch(() => []) : [],
  ]);
  tout.joueurs.forEach((j) => {
    const ctx = { profil: j, perso: j.perso, nbBg: j.nbBgValides, logistique: !!j.logistique, faites: new Set(faites.filter((f) => f.joueur_id === j.id).map((f) => f.tache_id)) };
    const siennes = taches.filter((t) => ciblePour(t, j.id, appartenances));
    j.tachesToutes = taches.length > 0 && siennes.every((t) => tacheFaite(t, ctx));
  });
  return tout;
}
// Étapes des joueurs : [clé, libellé, test « c'est fait », réservé aux orgas chargés des inscriptions, jauge du tableau de bord].
// Chacune est aussi un filtre « pas encore fait » de la page Joueurs (#joueurs/manque-profil).
function etapesJoueurs(suivi, perso) {
  return [
    voitInfos() && ['profil', 'Profils complets', (j) => profilComplet(j), true, true],
    ['inscription', 'Inscriptions validées', (j) => !!j.inscription_valide_le, true, true],
    ['referent', 'Ont un ORGA référent', (j) => j.referents.length > 0, true, true],
    suivi.charte && ['charte', `Charte acceptée (v${suivi.charte.version})`, (j) => j.charte?.etat === 'ok', false, true],
    suivi.droitImage && ['image', 'Droit à l\'image répondu', (j) => !!j.droit_image, false, true],
    ['fiche-creee', 'Fiches créées', (j) => !!j.perso, false, false],
    ['fiche-envoyee', 'Fiches envoyées aux ORGA', (j) => j.perso && j.perso.statut !== 'brouillon', false, true],
    !validationSimple() && ['valide-ref', 'Fiches validées par le référent', (j) => !!j.perso?.valide_referent_le, false, false],
    ['fiche-validee', 'Fiches PJ validées', (j) => j.perso?.statut === 'valide', false, true],
    mod('bg') && ['bg', 'BG reçus (validés)', (j) => j.nbBgValides > 0, false, true],
    mod('taches') && ['taches', 'Toutes les tâches faites', (j) => j.tachesToutes, false, true],
    // paiements, logistique et liens ont leur tuile sur le tableau de bord
    suivi.paiements && ['paiement', 'Ont tout payé', (j) => j.paiement?.etat === 'paye', false, false],
    suivi.logistique && ['logistique', 'Logistique remplie', (j) => !!j.logistique, false, false],
    suivi.liens && ['liens', 'Ont au moins un lien', (j) => j.nbLiens > 0, false, false],
  ].filter((e) => e && (perso || !e[3]));
}

async function vueTableauDeBord() {
  const pnjActif = recrutePnj(etat.gnCourant);
  const [{ joueurs, pnjs, budget, suivi }, ev, nbJ, nbP, retours] = await Promise.all([chargerTout().then(compterTaches), api.getEvent(),
    api.nbJoueurs(etat.gnCourant.id, 'joueur'), pnjActif ? api.nbJoueurs(etat.gnCourant.id, 'pnj') : 0,
    mod('retours') && estMjPlus() ? api.listRetours().catch(() => null) : null]);
  const peutRelancer = aDroit('annonces') || aDroit('inscriptions');
  const avecEnvois = mod('envois') && aDroit('inscriptions');
  const avecFormulaires = mod('formulaires') && aDroit('formulaires');
  const [relances, demandesDocs, recusDocs, formulaires, compteurs] = await Promise.all([
    peutRelancer ? api.dernieresRelances().catch(() => []) : [],
    avecEnvois ? api.listDocumentsDemandes().catch(() => []) : [],
    avecEnvois ? api.listDocumentsRecus().catch(() => []) : [],
    avecFormulaires ? api.listFormulaires().catch(() => []) : [],
    avecFormulaires ? api.compteursFormulaires().catch(() => []) : [],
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
  const perso = aDroit('inscriptions');
  const infos = voitInfos(); // infos personnelles visibles
  const envoyee = (j) => j.perso && j.perso.statut !== 'brouillon';
  const pasCharte = (j) => j.charte && j.charte.etat !== 'ok';

  // [liste, libellé, lien vers la liste filtrée, sujet de la relance]. Avec un sujet de relance, ce sont les joueurs qu'on attend.
  const aFaire = [
    perso && [joueurs.filter(inscriptionAValider), 'inscription(s) de joueur à valider', '#joueurs/inscription'],
    perso && avecPnj && pnjs.length && [pnjs.filter(inscriptionAValider), 'inscription(s) de PNJ à valider', '#pnjs/inscription'],
    [joueurs.filter((j) => envoyee(j) && attendMaValidation(j.perso, j.jeSuisReferent)), 'fiche(s) à valider', '#joueurs/perso'],
    mod('bg') && [joueurs.filter((j) => j.bgAValider > 0), 'joueur(s) avec un BG à valider', '#joueurs/bg'],
    plus && [joueurs.filter((j) => !j.referents.length), 'joueur(s) sans ORGA référent', '#joueurs/sans-ref'],
    [joueurs.filter((j) => j.perso && j.perso.points > budget), 'dépassement(s) de points', '#joueurs/points'],
    suivi.charte && [joueurs.filter(pasCharte), `joueur(s) n'ont pas accepté la charte v${suivi.charte.version}`, '#joueurs/charte-manque', 'charte'],
    suivi.charte && avecPnj && pnjs.length && [pnjs.filter(pasCharte), `PNJ n'ont pas accepté la charte v${suivi.charte.version}`, '#pnjs/charte-manque', 'charte'],
    suivi.droitImage && [joueurs.filter((j) => !j.droit_image), 'joueur(s) sans réponse sur le droit à l\'image', '#joueurs/image-vide', 'image'],
    suivi.droitImage && avecPnj && pnjs.length && [pnjs.filter((j) => !j.droit_image), 'PNJ sans réponse sur le droit à l\'image', '#pnjs/image-vide', 'image'],
    suivi.paiements && mod('solidaire') && [[...joueurs, ...(avecPnj ? pnjs : [])].filter((j) => j.paiement?.demande), 'demande(s) de PAF solidaire à traiter', '#paiements'],
    suivi.paiements && [presents.filter((j) => j.paiement && !['paye', 'solidaire'].includes(j.paiement.etat)), 'inscrit(s) n\'ont pas tout payé', '#paiements', 'paiement'],
    suivi.logistique && [presents.filter((j) => !j.logistique), 'inscrit(s) sans infos de logistique (repas, couchage…)', '#joueurs/manque-logistique', 'logistique'],
    infos && [joueurs.filter((j) => !profilComplet(j)), 'joueur(s) au profil incomplet', '#joueurs/manque-profil', 'profil'],
    [joueurs.filter((j) => !j.liste_attente && !envoyee(j)), 'joueur(s) n\'ont pas encore envoyé leur fiche', '#joueurs/manque-fiche-envoyee', 'fiche'],
    avecEnvois && demandesDocs.some((d) => d.obligatoire) && [presents.filter((j) => documentsManquants(demandesDocs, recusDocs, j, etat.gnCourant).length), 'inscrit(s) n\'ont pas envoyé tous leurs documents', '#documents-recus', 'documents'],
    avecEnvois && [presents.filter((j) => recusDocs.some((r) => r.user_id === j.id && r.statut === 'recu')), 'personne(s) avec un document à vérifier', '#documents-recus'],
  ].filter(Boolean);
  const restants = aFaire.filter(([l]) => l.length);
  const faits = aFaire.filter(([l]) => !l.length);
  const amoi = restants.filter(([, , , quoi]) => !quoi);
  const attendus = restants.filter(([, , , quoi]) => quoi);
  const ligneAFaire = (x) => {
    const [liste, libelle, lien, quoi] = x;
    const derniere = quoi && relances.find((r) => r.quoi === quoi);
    const bouton = quoi && peutRelancer && liste.some((j) => !j.liste_attente || quoi === 'profil')
      ? `<span class="a-traiter-relance"><button type="button" class="bouton bouton-petit bouton-secondaire" data-relance="${restants.indexOf(x)}">Relancer par e-mail</button>${derniere ? ` <small class="aide">dernière relance le ${esc(fmtDateHeure(derniere.created_at))} (${derniere.nb} personne${derniere.nb > 1 ? 's' : ''})</small>` : ''}</span>` : '';
    return `<li>
        <a class="a-traiter-lien" href="${lien}"><strong>${liste.length}</strong> ${esc(libelle)} →</a>
        <small class="aide">${liste.slice(0, 5).map((j) => `<a href="#joueur/${encodeURIComponent(j.id)}">${esc(nomComplet(j))}</a>`).join(', ')}${liste.length > 5 ? ` et ${liste.length - 5} autre(s)` : ''}</small>
        ${bouton}
      </li>`;
  };
  const aJour = (liste) => {
    const l = faits.filter((x) => liste.includes(!!x[3]));
    return l.length ? `<p class="aide a-traiter-faits">✔ À jour : ${l.map(([, t]) => esc(t.replace(/^(inscrit|joueur)\(s\) |\(s\)/g, ''))).join(' · ')}</p>` : '';
  };
  // Deux listes : ce que l'orga peut faire tout de suite, et ce qui dépend des joueurs (à relancer)
  const aFaireHtml = `<section class="carte" id="a-vous">
      <h2>À vous de jouer ${amoi.length ? '' : '<span class="badge badge-valide">Tout est à jour</span>'}</h2>
      ${amoi.length ? `<ul class="a-traiter">${amoi.map(ligneAFaire).join('')}</ul>` : '<p class="vide">Rien à traiter de votre côté pour l\'instant.</p>'}
      ${aJour([false])}
    </section>
    <section class="carte" id="on-attend">
      <h2>On attend les joueurs ${attendus.length ? '' : '<span class="badge badge-valide">Tout le monde a répondu</span>'}</h2>
      ${attendus.length ? `<ul class="a-traiter">${attendus.map(ligneAFaire).join('')}</ul>` : ''}
      ${peutRelancer && attendus.length ? '<p class="aide">« Relancer par e-mail » envoie un rappel court avec un lien vers la bonne page, une fois par jour au plus pour chaque sujet. Les comptes de test et les personnes en liste d\'attente ne sont pas relancés (sauf pour le profil).</p>' : ''}
      ${aJour([true])}
    </section>`;

  // Avancement des joueurs : les grandes étapes, chacune ouvre la liste de ceux qui n'y sont pas encore
  const etape = (libelle, ok, total, lien) => {
    const pc = total ? Math.round((ok / total) * 100) : 0;
    return `<a class="jauge jauge-${pc >= 80 ? 'haut' : pc >= 50 ? 'moyen' : 'bas'}" href="${lien}" title="Voir les ${total - ok} qui n'y sont pas encore">
      <span class="jauge-entete"><span class="jauge-libelle">${esc(libelle)}</span><strong>${pc} %</strong></span>
      <span class="jauge-barre"><span style="width:${pc}%"></span></span>
      <span class="jauge-detail">${ok} / ${total}${total - ok ? ` · ${total - ok} en attente` : ''}</span></a>`;
  };
  const etapes = etapesJoueurs(suivi, perso).filter(([, , , , tableau]) => tableau)
    .map(([cle, libelle, test]) => etape(libelle, joueurs.filter(test).length, n, `#joueurs/manque-${cle}`));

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
    ${ongletsHtml('accueil', [['a-faire', `À faire${amoi.length ? ` (${amoi.length})` : ''}`], ['avancement', 'Avancement'], ['statistiques', 'Statistiques']])}
    <div data-panneau="a-faire">
    ${aFaireHtml}
    ${jauges}
    ${await carteGnPretHtml(ev, suivi)}
    </div>
    <div data-panneau="statistiques" class="tuiles">
      <a class="tuile tuile-lien" href="#joueurs"><span class="tuile-valeur">${n}</span><span class="tuile-libelle">${aDroit('tous_joueurs') ? 'joueurs inscrits' : 'joueurs suivis'} →</span></a>
      ${avecPnj && pnjs.length ? `<a class="tuile tuile-lien" href="#pnjs"><span class="tuile-valeur">${pnjs.length}</span><span class="tuile-libelle">PNJ inscrits →</span></a>` : ''}
      ${infos ? `<div class="tuile"><span class="tuile-valeur">${pct(complets)} %</span><span class="tuile-libelle">profils complets (${complets}/${n})</span></div>` : ''}
      ${infos ? `<a class="tuile tuile-lien" href="#joueurs/mineurs" title="Voir la liste"><span class="tuile-valeur">${mineurs}</span><span class="tuile-libelle">mineurs le jour J →</span></a>` : ''}
    </div>
    <div data-panneau="avancement">
    <h2>Avancement des joueurs</h2>
    <div class="jauges">${etapes.join('')}</div>
    <p class="aide">Cliquez sur une étape pour voir les joueurs qui n'y sont pas encore. Le détail complet est sur la page <a href="#joueurs">Joueurs</a>.</p>
    ${consentementHtml}
    ${modulesTableauHtml(presents, joueurs, suivi, retours, formulaires.filter(formulaireOuvert).map((f) => ({ ...f, ...compteurs.find((c) => c.id === f.id) })))}
    </div>
    <div class="grille-2" data-panneau="statistiques">
      <section class="carte">
        <h2>Personnages</h2>
        ${barres([['Pas encore de perso', sansPerso], [STATUTS_PERSO.brouillon, parStatut.brouillon], [STATUTS_PERSO.soumis, parStatut.soumis], [STATUTS_PERSO.valide, parStatut.valide]])}
      </section>
      ${mod('competences') ? `<section class="carte">
        <h2>Archétypes</h2>
        ${Object.keys(archetypes).length ? barres(Object.entries(archetypes).sort((x, y) => y[1] - x[1])) : '<p class="vide">Pas encore de personnages.</p>'}
      </section>` : ''}
      ${infos ? `<section class="carte">
        <h2>Régimes alimentaires</h2>
        ${Object.keys(regimes).length ? barres(Object.entries(regimes).sort((x, y) => y[1] - x[1])) : '<p class="vide">Pas encore renseigné.</p>'}
        <p class="aide">${sante} joueur(s) ont signalé une info médicale ou une allergie.</p>
      </section>
      <section class="carte">
        <h2>Âges</h2>
        ${ageMoyen != null ? `<p>Âge moyen le jour J : <strong>${ageMoyen} ans</strong> (sur ${ages.length} joueurs renseignés)</p>` : '<p class="vide">Pas encore de dates de naissance.</p>'}
      </section>` : ''}
    </div>
    ${infos ? '' : `<p class="aide" data-panneau="statistiques">${perso ? NOTE_COORDONNEES_FERMEES : 'Les statistiques sur les infos personnelles (profils, âges, régimes) sont réservées aux ORGA+ et aux ORGA chargés des inscriptions.'}</p>`}`;
  brancherOnglets();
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
function modulesTableauHtml(presents, joueurs, suivi, retours, formulaires) {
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
  formulaires.forEach((f) => tuiles.push(tuile(`#formulaires/${encodeURIComponent(f.id)}`, `${f.reponses ?? 0}/${f.concernes ?? 0}`, 'réponses au formulaire →', esc(f.titre))));
  if (retours) {
    const notes = retours.map((r) => r.note).filter(Boolean);
    tuiles.push(tuile('#retours', retours.length, 'retour(s) après le jeu →',
      notes.length ? `note moyenne ${(notes.reduce((a, b) => a + b, 0) / notes.length).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} / 5` : (gnTermine(etat.gnCourant) ? 'aucun pour l\'instant' : 's\'ouvrent après le jeu')));
  }
  return tuiles.length ? `<h2>Modules du GN</h2><div class="tuiles">${tuiles.join('')}</div>` : '';
}

const ageLeJourJ = (j) => age(j.date_naissance, etat.gnCourant?.date_debut);

function alertePoints(j, budget) {
  return j.perso && j.perso.points > budget
    ? `<span class="badge badge-vide" title="${esc(j.secret?.note_points || 'Aucune note')}">⚠ ${j.perso.points}/${budget} pts</span>` : '';
}

async function vueJoueurs(filtreInitial) {
  const { profils, joueurs, pnjs, budget, suivi } = await chargerTout().then(compterTaches);
  const mjs = profils.filter((p) => estOrgaRole(p.role));
  const plus = aDroit('inscriptions'); // coordonnées, inscriptions, liste d'attente
  const vueComplete = aDroit('tous_joueurs');
  const photos = await api.photoUrls(joueurs).catch(() => ({}));
  const JAUGES = etapesJoueurs(suivi, plus);
  const avecSuivi = !!(suivi.paiements || suivi.logistique || suivi.liens || suivi.trombi);
  const mineur = (j) => ageLeJourJ(j) != null && ageLeJourJ(j) < 18;
  // [libellé, test, courant : bouton toujours visible] ; les autres filtres sont dans la liste « Plus de filtres »
  const FILTRES = {
    inscription: plus && ['Inscription à valider', inscriptionAValider, true],
    perso: ['Fiche à valider', (j) => j.perso && j.perso.statut !== 'brouillon' && j.perso.statut !== 'valide', true],
    bg: mod('bg') && ['BG à valider', (j) => j.bgAValider > 0, true],
    'sans-ref': plus && ['Sans ORGA référent', (j) => !j.referents.length, true],
    miens: vueComplete && ['Mes joueurs', (j) => j.jeSuisReferent, true],
    attente: plus && mod('attente') && ['Liste d\'attente', (j) => j.liste_attente],
    points: ['Dépassement de points', (j) => j.perso && j.perso.points > budget],
    mineurs: voitInfos() && ['Mineurs le jour du jeu', mineur],
    'paiement-partiel': suivi.paiements && ['Paiement partiel', (j) => j.paiement?.etat === 'partiel'],
    covoit: suivi.logistique && ['Covoiturage (propose ou cherche)', (j) => !!j.logistique?.covoit],
    trombi: suivi.trombi && ['Dans le trombinoscope', (j) => !!j.trombi],
  };
  const consent = filtresConsentement(suivi);
  Object.assign(FILTRES, consent);
  JAUGES.forEach(([cle, libelle, test]) => { FILTRES[`manque-${cle}`] = [`${libelle.replace(/^(Fiches|Profils|Inscriptions|BG) /, '')} : non`, (j) => !test(j)]; });
  Object.keys(FILTRES).forEach((k) => { if (!FILTRES[k]) delete FILTRES[k]; });
  const courants = Object.keys(FILTRES).filter((k) => FILTRES[k][2]);
  const option = (k) => `<option value="${esc(k)}">${esc(FILTRES[k][0])}</option>`;
  const autres = Object.keys(FILTRES).filter((k) => !FILTRES[k][2] && !k.startsWith('manque-') && !consent[k]);
  vue.innerHTML = `
    <h1>${vueComplete ? 'Joueurs' : 'Mes joueurs'} <span class="compteur">${joueurs.length}</span>${pnjs.length && mod('pnj') ? ` <a class="aide" href="#pnjs">+ ${pnjs.length} PNJ</a>` : ''}</h1>
    ${vueComplete ? '' : '<p class="aide">Vous voyez les joueurs dont vous êtes ORGA référent. Les ORGA+ attribuent les joueurs aux ORGA.</p>'}
    ${plus ? noteFermees() : '<p class="aide">Les coordonnées et infos personnelles sont réservées aux ORGA+ et aux ORGA chargés des inscriptions.</p>'}
    <div class="barre-outils">
      <input type="search" id="recherche" placeholder="Rechercher un nom, un perso, un ORGA…" aria-label="Rechercher">
      <select id="filtre" aria-label="Plus de filtres">
        <option value="">Plus de filtres…</option>
        ${autres.map(option).join('')}
        <optgroup label="Pas encore fait">${JAUGES.map(([cle]) => option(`manque-${cle}`)).join('')}</optgroup>
        ${Object.keys(consent).length ? `<optgroup label="Charte et droit à l'image">${Object.keys(consent).map(option).join('')}</optgroup>` : ''}
      </select>
      ${plus ? '<button type="button" class="bouton bouton-secondaire" id="export">Exporter en CSV (tableur)</button>' : ''}
      <button type="button" class="bouton bouton-secondaire" id="export-pdf" title="Les fiches des joueurs affichés ci-dessous">📄 Fiches en PDF</button>
    </div>
    <div class="filtres-partenaires" id="filtres-courants" role="group" aria-label="Filtres courants">
      ${['', ...courants].map((k) => `<button type="button" data-filtre="${k}" aria-pressed="false">${k ? esc(FILTRES[k][0]) : 'Tous'} <span class="nb-filtre">${k ? joueurs.filter(FILTRES[k][1]).length : joueurs.length}</span></button>`).join('')}
    </div>
    ${plus ? barreSelectionHtml() : ''}
    <div class="tableau-conteneur">
      <table class="tableau tableau-cartes">
        <thead><tr>${plus ? CASE_TOUS : ''}<th data-tri="nom">Nom</th>${plus ? '<th data-tri="inscription">Inscription</th>' : ''}<th data-tri="referents">ORGA référents</th><th data-tri="perso">Personnage</th>${mod('bg') ? '<th data-tri="bg">BG</th>' : ''}${avecConsentement(suivi) ? '<th data-tri="consentement">Charte · image</th>' : ''}${avecSuivi ? '<th data-tri="suivi">Suivi</th>' : ''}</tr></thead>
        <tbody id="lignes"></tbody>
      </table>
    </div>
    ${accesVue('equipe') ? '' : `<h2>Organisateurs (${mjs.length})</h2>
    <ul class="liste-simple">${mjs.map((m) => `<li>${esc(nomComplet(m))} ${badgeRole(m.role)}</li>`).join('')}</ul>`}`;

  const tbody = document.getElementById('lignes');
  const filtre = document.getElementById('filtre');
  let cleFiltre = Object.hasOwn(FILTRES, filtreInitial || '') ? filtreInitial : '';
  const ORDRE_STATUT = { soumis: 0, brouillon: 1, valide: 2 };
  const etatTri = { cle: 'nom', sens: 'asc' };
  let affiches = [];
  const trier = brancherTri(vue.querySelector('.tableau'), {
    nom: (j) => `${j.nom || ''} ${j.prenom || ''}`.trim().toLowerCase(),
    inscription: (j) => (j.liste_attente ? 3 : j.inscription_valide_le ? 0 : profilComplet(j) ? 1 : 2),
    referents: (j) => j.referents.map(nomComplet).join(', '),
    perso: (j) => (j.perso ? ORDRE_STATUT[j.perso.statut] ?? 3 : 4),
    bg: (j) => j.nbBg,
    consentement: triConsentement,
    suivi: (j) => ({ paye: 0, partiel: 1, a_payer: 2, inconnu: 3 }[j.paiement?.etat] ?? 4) * 10 + (j.logistique ? 0 : 1),
  }, etatTri, () => dessiner());
  const selection = plus ? brancherSelection(() => joueurs, () => vueJoueurs(cleFiltre)) : null;
  function dessiner() {
    const f = document.getElementById('recherche').value.toLowerCase();
    filtre.value = cleFiltre && !FILTRES[cleFiltre][2] ? cleFiltre : '';
    vue.querySelectorAll('[data-filtre]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filtre === cleFiltre)));
    const liste = trier(joueurs.filter((j) => (!cleFiltre || FILTRES[cleFiltre][1](j))
      && (!f || [nomComplet(j), j.pseudo, j.email, j.perso?.nom, j.perso?.archetype, ...j.referents.map(nomComplet)].join(' ').toLowerCase().includes(f))));
    affiches = liste;
    tbody.innerHTML = liste.length ? liste.map((j) => `
      <tr>
        ${plus ? caseSelectionHtml(j) : ''}
        <td class="titre-carte"><a class="nom-avatar" href="#joueur/${encodeURIComponent(j.id)}">${avatarHtml(photos[j.id], nomComplet(j))} ${esc(nomComplet(j))}</a>${pseudoHtml(j)}${plus && mineur(j) ? ` <span class="badge badge-attente" title="Âge le premier jour du jeu">${ageLeJourJ(j)} ans le jour J</span>` : ''}</td>
        ${plus ? `<td data-label="Inscription">${j.liste_attente ? '<span class="badge badge-attente">Liste d\'attente</span><br>' : ''}${badgeInscription(j)}</td>` : ''}
        <td data-label="ORGA référents">${j.referents.length ? j.referents.map((o) => esc(nomComplet(o))).join('<br>') : '<span class="vide">—</span>'}</td>
        <td data-label="Personnage">${j.perso?.nom ? esc(j.perso.nom) + '<br>' : ''}${j.perso?.archetype ? `<small>${esc(j.perso.archetype)}</small><br>` : ''}${badgeStatut(j.perso?.statut)}
          ${j.perso && j.perso.statut !== 'brouillon' ? `<br>${etatValidations(j.perso)}` : ''} ${alertePoints(j, budget)}</td>
        ${mod('bg') ? `<td data-label="BG">${j.nbBg ? `${j.nbBg} fichier(s)${j.bgAValider ? `<br><span class="badge badge-soumis">${j.bgAValider} à valider</span>` : ''}` : '—'}</td>` : ''}
        ${avecConsentement(suivi) ? `<td data-label="Charte · image">${consentementCelluleHtml(j, suivi)}</td>` : ''}
        ${avecSuivi ? `<td data-label="Suivi">${suiviCelluleHtml(j, suivi)}</td>` : ''}
      </tr>`).join('') : `<tr><td colspan="${(plus ? 5 : 3) + (mod('bg') ? 1 : 0) + (avecSuivi ? 1 : 0) + (avecConsentement(suivi) ? 1 : 0)}" class="vide">Aucun joueur trouvé.</td></tr>`;
    selection?.();
  }
  dessiner();
  document.getElementById('recherche').oninput = dessiner;
  filtre.onchange = () => { cleFiltre = filtre.value; dessiner(); };
  vue.querySelectorAll('[data-filtre]').forEach((b) => { b.onclick = () => { cleFiltre = b.dataset.filtre; dessiner(); }; });
  if (plus) document.getElementById('export').onclick = () => exporterCsv(joueurs);
  const boutonPdf = document.getElementById('export-pdf');
  boutonPdf.onclick = () => action(boutonPdf, () => outils.imprimerFiches(affiches.map((j) => j.id)));
}

// ---------- Valider plusieurs inscriptions d'un coup (pages Joueurs et PNJ) ----------
const CASE_TOUS = '<th class="case-selection"><input type="checkbox" id="cocher-tous" aria-label="Cocher toutes les inscriptions à valider affichées"></th>';
const caseSelectionHtml = (j) => `<td class="case-selection">${inscriptionAValider(j)
  ? `<input type="checkbox" data-choisir="${esc(j.id)}" aria-label="Choisir ${esc(nomComplet(j))}">` : ''}</td>`;
const barreSelectionHtml = () => `<div class="barre-selection" id="barre-selection" hidden><strong></strong>
      <button type="button" class="bouton bouton-petit" id="valider-selection">✔ Valider la sélection</button>
      <button type="button" class="lien" id="vider-selection">Tout décocher</button></div>`;
// Rend la fonction à appeler chaque fois que les lignes sont redessinées (les cases cochées sont gardées)
function brancherSelection(inscrits, recharger) {
  const choisis = new Set();
  const barre = document.getElementById('barre-selection');
  const tous = document.getElementById('cocher-tous');
  const cases = () => [...vue.querySelectorAll('[data-choisir]')];
  const compter = () => {
    barre.hidden = !choisis.size;
    barre.querySelector('strong').textContent = `${choisis.size} inscription${choisis.size > 1 ? 's' : ''} choisie${choisis.size > 1 ? 's' : ''}`;
    const l = cases();
    tous.hidden = !l.length;
    tous.checked = l.length > 0 && l.every((c) => c.checked);
    tous.indeterminate = !tous.checked && l.some((c) => c.checked);
  };
  const cocher = (c, oui) => { c.checked = oui; if (oui) choisis.add(c.dataset.choisir); else choisis.delete(c.dataset.choisir); };
  const redessiner = () => {
    cases().forEach((c) => { c.checked = choisis.has(c.dataset.choisir); c.onchange = () => { cocher(c, c.checked); compter(); }; });
    compter();
  };
  tous.onchange = () => { const oui = tous.checked; cases().forEach((c) => cocher(c, oui)); compter(); };
  document.getElementById('vider-selection').onclick = () => { choisis.clear(); redessiner(); };
  const bouton = document.getElementById('valider-selection');
  bouton.onclick = () => {
    const ids = [...choisis];
    const noms = inscrits().filter((j) => choisis.has(j.id)).map(nomComplet);
    if (!confirm(`Valider ${ids.length > 1 ? `ces ${ids.length} inscriptions` : 'cette inscription'} ?\n\n${noms.slice(0, 15).join(', ')}${noms.length > 15 ? ` et ${noms.length - 15} autre(s)` : ''}`)) return;
    action(bouton, async () => {
      const rates = [];
      for (const id of ids) {
        try { await api.validerInscription(id, true); } catch (e) { rates.push(e); }
      }
      await recharger();
      if (rates.length) toast(`${ids.length - rates.length} inscription(s) validée(s), ${rates.length} en échec : ${rates[0].message}`, 'erreur');
      else toast(`${ids.length} inscription${ids.length > 1 ? 's validées' : ' validée'}.`);
    });
  };
  return redessiner;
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
    ['Prénom', (j) => j.prenom], ['Nom', (j) => j.nom], ['Pseudo', (j) => j.pseudo],
    ...(voitInfos() ? [['E-mail', (j) => j.email], ['Téléphone', (j) => j.telephone], ['Discord', (j) => j.discord],
      ['Date de naissance', (j) => j.date_naissance], ['Contact urgence', (j) => j.urgence_nom],
      ['Tél. urgence', (j) => j.urgence_telephone], ['Régime', (j) => j.regime], ['Santé', (j) => j.sante],
      ['Remarques', (j) => j.remarques]] : []),
    ['Personnage', (j) => j.perso?.nom], ['Âge du perso', (j) => j.perso?.age], ['Sexe du perso', (j) => SEXES[j.perso?.sexe] || ''],
    ['Vivant', (j) => (j.perso ? (j.perso.vivant === false ? 'non' : 'oui') : '')], ['Archétype', (j) => j.perso?.archetype],
    ...champsFiche(etat.gnCourant).map((c) => [c.libelle, (j) => j.perso?.champs?.[c.cle] ?? j.perso?.[c.cle]]),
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

// Boutons de validation d'une fiche ou d'un BG. Un seul clic suffit quand la même personne est ORGA+ et référent,
// ou quand le GN a choisi la validation simple.
function boutonsValidationHtml(obj, jeSuisReferent, attr) {
  const plus = estMjPlus();
  const valider = (types, libelle) => `<button type="button" class="bouton bouton-petit" ${attr}="${types}" data-oui="1">✔ ${libelle}</button>`;
  const retirer = (types, libelle) => `<button type="button" class="lien" ${attr}="${types}" data-oui="0">${libelle}</button>`;
  const [ref, orga] = [!!obj.valide_referent_le, !!obj.valide_mjplus_le];
  if (validationSimple()) {
    if (!plus && !jeSuisReferent) return '';
    if (ref && orga) return retirer('referent', 'Retirer la validation');
    // réglage changé alors qu'une seule validation était donnée : on complète avec celle que je peux donner
    return valider(plus ? 'mjplus' : 'referent', 'Valider');
  }
  if (plus && jeSuisReferent && ref === orga) return ref ? retirer('referent,mjplus', 'Retirer la validation') : valider('referent,mjplus', 'Valider');
  return [
    jeSuisReferent && (ref ? retirer('referent', 'Retirer ma validation (référent)') : valider('referent', 'Valider (ORGA référent)')),
    plus && (orga ? retirer('mjplus', 'Retirer la validation ORGA+') : valider('mjplus', 'Valider (ORGA+)')),
  ].filter(Boolean).join(' ');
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
  if (etat.ficheDePnj !== estPnj) { etat.ficheDePnj = estPnj; dessinerMenu('joueur'); }
  const materielHtml = await outils.materielCarteHtml(p, perso).catch(() => '');
  const inscrit = ['joueur', 'pnj'].includes(p.role);
  // une fiche ou un BG qui attend MA validation : point rouge sur son onglet
  const attendMoi = (x) => attendMaValidation(x, jeSuisReferent);
  const onglets = [
    inscrit && ['suivi', 'Suivi'],
    voirInfos && ['infos', 'Inscription et infos', inscrit && !p.inscription_valide_le && profilComplet(p) && 'Inscription à valider'],
    estPnj && ['pnj', 'Fiche PNJ'],
    p.role === 'joueur' && ['perso', 'Personnage', perso && perso.statut !== 'brouillon' && attendMoi(perso) && 'Fiche à valider'],
    p.role === 'joueur' && ['secret', 'Fiche secrète'],
    p.role === 'joueur' && mod('bg') && ['bg', 'BG', bgs.some(attendMoi) && 'BG à valider'],
  ].filter(Boolean);

  vue.innerHTML = `
    <p>${estPnj ? '<a href="#pnjs">← Tous les PNJ</a>' : `<a href="#joueurs">← ${aDroit('tous_joueurs') ? 'Tous les joueurs' : 'Mes joueurs'}</a>`}</p>
    <h1 class="titre-avatar">${avatarHtml(photo, nomComplet(p), 'moyen')} ${esc(nomComplet(p))}${pseudoHtml(p)} ${badgeRole(p.role)}</h1>
    <p class="aide">${voirInfos ? `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>${p.telephone ? ` · <a href="tel:${esc(p.telephone.replace(/[^+\d]/g, ''))}">${esc(p.telephone)}</a>` : ''}${p.discord ? ` · Discord : ${esc(p.discord)}` : ''} · ` : ''}inscrit le ${esc(fmtDateCourte(p.created_at))}</p>
    ${noteFermees()}

    ${plus && inscrit ? '<p><button type="button" class="bouton bouton-secondaire bouton-petit" id="voir-comme">👁 Voir l\'espace comme cette personne</button></p>' : ''}

    ${ongletsHtml('joueur', onglets)}
    ${inscrit ? `
    <section class="carte" data-panneau="suivi">
      <h2>ORGA référents</h2>
      ${plus ? `<form id="form-referents" class="formulaire">
        <div class="cases">${orgas.map((o) => `<label class="case"><input type="checkbox" name="ref" value="${esc(o.id)}"${refIds.includes(o.id) ? ' checked' : ''}> ${esc(nomComplet(o))} ${badgeRole(o.role)}</label>`).join('')}</div>
        <div class="actions"><button class="bouton bouton-secondaire" type="submit">Enregistrer les ORGA référents</button></div>
      </form>` : `<p>${nomsReferents(refs)}</p>`}
    </section>` : ''}

    ${inscrit ? `<section class="carte" data-panneau="suivi">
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
    ${materielHtml ? `<div data-panneau="suivi">${materielHtml}</div>` : ''}

    ${voirInfos ? `<section class="carte" data-panneau="infos">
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
    </section>` : '<p class="encart encart-discret" data-panneau="suivi">Les coordonnées et infos personnelles de ce joueur sont réservées aux ORGA+ et aux ORGA chargés des inscriptions.</p>'}

    ${estPnj ? `
    <section class="carte" data-panneau="pnj">
      <h2>Fiche PNJ ${fichePnj ? `<small class="aide">mise à jour le ${esc(fmtDateCourte(fichePnj.updated_at))}</small>` : '<span class="badge badge-brouillon">Pas encore remplie</span>'}</h2>
      <form id="form-fiche-pnj" class="formulaire grille">
        ${champsHtml(champsFichePnj(etat.gnCourant), (cle) => fichePnj?.champs?.[cle], { orga: true, prefixe: 'fp' })}
        <div class="actions pleine"><button class="bouton" type="submit">Enregistrer la fiche PNJ</button></div>
      </form>
    </section>` : ''}

    ${p.role === 'joueur' ? `
    <section class="carte" data-panneau="perso">
      <h2>Fiche de personnage ${badgeStatut(perso?.statut)} ${perso?.vivant === false ? '<span class="badge badge-mort">☠ Mort</span>' : ''}</h2>
      ${perso?.importe_de ? '<p class="aide">Personnage repris du GN précédent.</p>' : ''}
      ${perso ? '<p class="boutons-pdf"><button type="button" class="bouton bouton-secondaire bouton-petit" data-pdf="">📄 Fiche en PDF</button> <button type="button" class="bouton bouton-secondaire bouton-petit" data-pdf="secrets">📄 PDF avec la fiche secrète ORGA</button></p>' : ''}
      ${perso && perso.statut !== 'brouillon' ? `<div class="bandeau-validation">${etatValidations(perso)}
        <span>${boutonsValidationHtml(perso, jeSuisReferent, 'data-valider-perso')}
        ${verrouillee(perso) ? `<button type="button" class="lien" id="deverrouiller">🔓 Déverrouiller (retire ${validationSimple() ? 'la validation' : 'les deux validations'})</button>` : ''}</span></div>
        <p class="aide">${validationSimple() ? 'Ce GN a choisi la validation simple : un ORGA référent ou un ORGA+ suffit. Une fois validée, la fiche est verrouillée pour le joueur.' : '« Fiche PJ validée » = validée par un ORGA référent ET par un ORGA+. Dès la première validation, la fiche est verrouillée pour le joueur.'}</p>` : ''}
      ${perso ? '' : '<p class="aide">Ce joueur n\'a pas encore créé sa fiche. Vous pouvez déjà lui attribuer un archétype.</p>'}
      ${perso?.statut === 'brouillon' ? '<p class="aide">Fiche en brouillon : le joueur ne l\'a pas encore envoyée.</p>' : ''}
      ${depasse && mod('competences') ? `<div class="encart encart-erreur">⚠ Dépassement de points : ${total} sur ${regles.budget}.${secret?.note_points ? ` Note : ${esc(secret.note_points)}` : ' Aucune note de justification.'}</div>` : ''}
      <form id="form-perso" class="formulaire">
        <div class="formulaire grille">
          ${champsPersoHtml(etat.gnCourant, perso, { orga: true })}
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

    <section class="carte carte-secrete" data-panneau="secret">
      <h2>Fiche secrète ORGA</h2>
      <p class="aide">Invisible pour le joueur.</p>
      <form id="form-secret" class="formulaire grille">
        <div class="champ pleine"><label for="s-traits">Secrets du personnage (ce que le joueur ignore)</label><textarea id="s-traits" name="traits_secrets" rows="3">${esc(secret?.traits_secrets)}</textarea></div>
        <div class="champ pleine"><label for="s-notes">Notes des ORGA</label><textarea id="s-notes" name="notes" rows="3">${esc(secret?.notes)}</textarea></div>
        <div class="actions pleine"><button class="bouton" type="submit">Enregistrer la fiche secrète</button></div>
      </form>
    </section>

    ${mod('bg') ? `<section class="carte" data-panneau="bg">
      <h2>BG du joueur</h2>
      <p class="aide">Le joueur ne voit un BG qu'après sa ${validationSimple() ? 'validation (ORGA référent ou ORGA+)' : 'double validation (ORGA référent + ORGA+)'}.</p>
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
    </section>` : ''}` : ''}

    ${estSuperAdmin() ? `<p><a href="#comptes/${encodeURIComponent(p.email || nomComplet(p))}">Gérer ce compte dans l'administration (rôle, suppression…)</a></p>` : ''}
    ${aDroit('inscriptions') && ['joueur', 'pnj'].includes(p.role) && etat.gnCourant?.statut !== 'archive' && p.id !== moi().id ? `<details class="carte zone-danger" data-panneau="suivi">
      <summary><h2>Retirer du GN</h2></summary>
      <form id="form-retrait" class="formulaire">
        <p class="aide">${esc(nomComplet(p))} ne sera plus inscrit(e) à ${esc(etat.gnCourant.nom)} et recevra un e-mail avec le motif. Ses groupes, ses ORGA référents et ses documents envoyés sont retirés ; ses rôles Discord du GN aussi. Le retrait est noté au journal.</p>
        <div class="champ"><label for="r-motif">Motif (envoyé à la personne)</label><textarea id="r-motif" name="motif" rows="3" required maxlength="1000" placeholder="Ex. : inscription non finalisée malgré nos relances, paiement non reçu…"></textarea></div>
        <fieldset class="champ"><legend>Sa fiche de perso et son BG</legend>
          <label class="case"><input type="radio" name="fiche" value="garder" checked> Les garder (retrouvés s'il ou elle se réinscrit)</label>
          <label class="case"><input type="radio" name="fiche" value="effacer"> Les effacer définitivement (fiche, BG, fiche secrète, fiche PNJ)</label>
        </fieldset>
        <div class="actions"><button class="bouton bouton-danger" type="submit">Retirer ${esc(nomComplet(p))} du GN</button></div>
      </form>
    </details>` : ''}`;

  brancherOnglets();
  const recharger = () => vueFicheJoueur(id);
  const formRetrait = document.getElementById('form-retrait');
  if (formRetrait) {
    formRetrait.onsubmit = (e) => {
      e.preventDefault();
      const motif = formRetrait.motif.value.trim();
      const effacer = formRetrait.fiche.value === 'effacer';
      if (!motif) { toast('Indiquez le motif du retrait.', 'erreur'); return; }
      if (!confirm(`Retirer ${nomComplet(p)} de ${etat.gnCourant.nom} ?${effacer ? '\n\nSa fiche de perso et son BG seront effacés définitivement.' : ''}\n\nUn e-mail lui sera envoyé avec le motif.`)) return;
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
      if (!confirm('Déverrouiller la fiche ? La validation sera retirée et le joueur pourra la modifier.')) return;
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

  const bVoir = document.getElementById('voir-comme');
  if (bVoir) bVoir.onclick = () => action(bVoir, () => voirComme(id));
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
      }, 'BG déposé. Il sera visible par le joueur une fois validé.');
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

// ---------------------------------------------------------------------
//  PNJ : page des ORGA et fiche du PNJ
// ---------------------------------------------------------------------
async function vuePnjs(filtreInitial) {
  const [{ pnjs, suivi }, fiches] = await Promise.all([chargerTout(), api.listFichesPnj()]);
  const consent = avecConsentement(suivi);
  const valide = aDroit('inscriptions');
  const FILTRES = { ...(valide ? { inscription: ['Inscription à valider', inscriptionAValider] } : {}), ...filtresConsentement(suivi) };
  const avecSuivi = !!(suivi.paiements || suivi.logistique || suivi.trombi);
  const plus = estMjPlus();
  const config = champsFichePnj(etat.gnCourant);
  const ficheDe = new Map(fiches.map((f) => [f.user_id, f]));
  const remplis = (j) => config.filter((c) => ficheDe.get(j.id)?.champs?.[c.cle]).length;
  const premiers = config.slice(0, 2);
  const ev = etat.gnCourant;
  const occupes = pnjs.filter((j) => !j.liste_attente).length;
  vue.innerHTML = `
    <h1>PNJ <span class="compteur">${pnjs.length}</span></h1>
    <p class="aide">${ev.places_pnj ? `${occupes} place(s) PNJ occupée(s) sur ${ev.places_pnj}.` : 'Ce GN n\'ouvre pas encore de places PNJ : réglez-les dans « Infos du GN », onglet Inscriptions et tarifs.'}
      ${plus ? 'Les champs de la fiche PNJ se règlent dans <a href="#fiches/pnj">« Modèles de fiches »</a>.' : ''}</p>
    ${consent ? `<p class="aide">${[suivi.charte ? `Charte v${suivi.charte.version} acceptée par <strong>${pnjs.filter((j) => j.charte?.etat === 'ok').length}/${pnjs.length}</strong> PNJ` : '',
    suivi.droitImage ? `droit à l'image répondu par <strong>${pnjs.filter((j) => j.droit_image).length}/${pnjs.length}</strong>` : ''].filter(Boolean).join(' · ')}.</p>` : ''}
    <div class="barre-outils"><input type="search" id="recherche-pnj" placeholder="Rechercher un nom…" aria-label="Rechercher">
      ${Object.keys(FILTRES).length ? `<select id="filtre-pnj" aria-label="Filtrer"><option value="">Tous les PNJ</option>
        ${Object.entries(FILTRES).map(([cle, [libelle]]) => `<option value="${cle}">${esc(libelle)}</option>`).join('')}</select>` : ''}</div>
    ${valide ? barreSelectionHtml() : ''}
    <div class="tableau-conteneur">
      <table class="tableau tableau-cartes">
        <thead><tr>${valide ? CASE_TOUS : ''}<th data-tri="nom">Nom</th>${valide ? '<th data-tri="inscription">Inscription</th>' : ''}<th data-tri="fiche">Fiche PNJ</th>
          ${premiers.map((c) => `<th data-tri="ch-${esc(c.cle)}">${esc(c.libelle)}</th>`).join('')}<th data-tri="referents">ORGA référents</th>${consent ? '<th data-tri="consentement">Charte · image</th>' : ''}${avecSuivi ? '<th data-tri="suivi">Suivi</th>' : ''}</tr></thead>
        <tbody id="lignes-pnj"></tbody>
      </table>
    </div>`;
  const tbody = document.getElementById('lignes-pnj');
  const valeurs = {
    nom: (j) => `${j.nom || ''} ${j.prenom || ''}`.trim().toLowerCase(),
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
    const liste = trier(pnjs.filter((j) => (!cle || FILTRES[cle][1](j)) && (!f || [nomComplet(j), j.pseudo, j.email].join(' ').toLowerCase().includes(f))));
    tbody.innerHTML = liste.length ? liste.map((j) => `
      <tr>
        ${valide ? caseSelectionHtml(j) : ''}
        <td class="titre-carte"><a href="#joueur/${encodeURIComponent(j.id)}">${esc(nomComplet(j))}</a>${pseudoHtml(j)}</td>
        ${valide ? `<td data-label="Inscription">${j.liste_attente ? '<span class="badge badge-attente">Liste d\'attente</span>' : badgeInscription(j)}</td>` : ''}
        <td data-label="Fiche PNJ">${remplis(j)} / ${config.length}</td>
        ${premiers.map((c) => `<td data-label="${esc(c.libelle)}"><small>${esc(ficheDe.get(j.id)?.champs?.[c.cle] || '—')}</small></td>`).join('')}
        <td data-label="ORGA référents">${j.referents.length ? j.referents.map((o) => esc(nomComplet(o))).join('<br>') : '<span class="vide">—</span>'}</td>
        ${consent ? `<td data-label="Charte · image">${consentementCelluleHtml(j, suivi)}</td>` : ''}
        ${avecSuivi ? `<td data-label="Suivi">${suiviCelluleHtml(j, suivi)}</td>` : ''}
      </tr>`).join('') : `<tr><td colspan="11" class="vide">${pnjs.length ? 'Aucun PNJ trouvé.' : 'Aucun PNJ inscrit pour l\'instant.'}</td></tr>`;
    selection?.();
  }
  const filtrePnj = document.getElementById('filtre-pnj');
  const selection = valide ? brancherSelection(() => pnjs, () => vuePnjs(filtrePnj?.value)) : null;
  if (filtrePnj && Object.hasOwn(FILTRES, filtreInitial || '')) filtrePnj.value = filtreInitial;
  if (filtrePnj) filtrePnj.onchange = dessiner;
  dessiner();
  document.getElementById('recherche-pnj').oninput = dessiner;
}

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
    ${ongletsHtml('cloture', [['statuts', '1. Personnages'], ['export', '2. Export'], ['cloture', '3. Clôture']])}

    <section class="carte" data-panneau="statuts">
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

    <section class="carte" data-panneau="export">
      <h2>2. Export complet</h2>
      <p class="aide">Un fichier ZIP avec la liste des joueurs (tableur), toutes les fiches, les fiches secrètes et PNJ, les réglages du GN, les BG, les documents publics et ceux de l'espace ORGA. À garder avant l'archivage. Il contient des infos personnelles : rangez-le en lieu sûr.${voitInfos() ? ' Les coordonnées et infos de santé n\'y figurent que jusqu\'à 3 mois après la fin du jeu.' : ''}</p>
      ${noteFermees()}
      <button type="button" class="bouton" id="export-zip">Télécharger l'export (.zip)</button>
      <p class="aide" id="export-etat"></p>
    </section>

    <section class="carte${clos ? '' : ' zone-danger'}" data-panneau="cloture">
      <h2>3. Clôturer le GN</h2>
      ${clos ? '<p>Le GN est clôturé. Seul l’admin ForgeRôle peut le rouvrir.</p>'
        : `<p>Le GN passe dans les « GN passés » de ForgeRôle. Joueurs, PNJ et ORGA peuvent tout relire mais plus rien modifier ; les ORGA+ gardent la main. Seul l’admin ForgeRôle peut le rouvrir.</p>
      ${fini ? '' : '<p class="encart encart-attention">Attention : la date de fin du jeu n\'est pas encore passée.</p>'}
      <button type="button" class="bouton bouton-danger" id="cloturer">Clôturer ${esc(ev.nom)}</button>`}
    </section>`;

  brancherOnglets();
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
        etat.gns = await api.listGns();
        etat.gnCourant = etat.gns.find((g) => g.id === ev.id) || { ...etat.gnCourant, statut: 'archive' };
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
  // deux fichiers du même nom dans un dossier (« bg.pdf » de deux homonymes) : le second devient « bg-2.pdf », rien n'est écrasé
  const pris = new Set();
  const cheminLibre = (dossier, nom) => {
    const [, base, ext] = sur(nom).match(/^(.*?)(\.[^.]*)?$/);
    let chemin = `${dossier}/${base}${ext || ''}`;
    for (let n = 2; pris.has(chemin.toLowerCase()); n++) chemin = `${dossier}/${base}-${n}${ext || ''}`;
    pris.add(chemin.toLowerCase());
    return chemin;
  };
  for (const l of lots) {
    i++;
    etat.textContent = `Fichiers : ${i} / ${lots.length}…`;
    try {
      const r = await fetch(await l.url());
      if (!r.ok) throw new Error(r.status);
      fichiers.push({ nom: cheminLibre(l.dossier, l.item.nom), contenu: await r.blob() });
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

async function vueListeAttente() {
  const { joueurs, pnjs } = await chargerTout();
  const ev = etat.gnCourant;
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

export { chargerTout, vueTableauDeBord, vueJoueurs, vueFicheJoueur, vuePnjs, vueListeAttente, vueCloture };
