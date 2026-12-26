// Page « Statistiques » de l'Admin ForgeRôle : fréquentation, GN, modules, e-mails.
// Chargée à la demande par espace.js. Des totaux seulement (fonction stats_detaillees), jamais de nom de personne.
import { esc, fmtDateCourte, telechargerCsv, MODULES, modulesActifs, STATUTS_GN } from './ui.js?v=124';

// Version du fichier : espace.js recharge la page si elle n'est pas la sienne (site mis à jour entre-temps)
export const VERSION = '?v=124';

// Fourni par espace.js au chargement
let api, vue, ongletsHtml, brancherOnglets, brancherTri;
export function brancher(partage) {
  ({ api, vue, ongletsHtml, brancherOnglets, brancherTri } = partage);
}

const nb = (v) => Number(v || 0).toLocaleString('fr-FR');
const pct = (n, total) => (total ? `${Math.round((n / total) * 100)}\u00a0%` : '—');
const somme = (liste, f) => liste.reduce((t, x) => t + (Number(f(x)) || 0), 0);
const pluriel = (n, un, des) => `${nb(n)} ${n > 1 ? des : un}`;
const duree = (h) => (h == null ? '—' : h < 1 ? 'moins d\'1 h' : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} jours`);
const poids = (o) => (o >= 1e9 ? `${(o / 1e9).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Go` : `${(o / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`);
const nomMois = (cle, long) => new Date(`${cle}-15T12:00:00`).toLocaleDateString('fr-FR', long ? { month: 'long', year: 'numeric' } : { month: 'short' });

// Types d'e-mails (colonne motif), regroupés sous un nom lisible
const TYPES_COURRIEL = {
  lettre: 'Annonces et lettres d\'infos', relance: 'Relances des orgas', rappel_tache: 'Rappels de tâches', inscription_validee: 'Inscriptions validées',
  invitation_gn: 'Invitations à s\'inscrire', fiche_validee: 'Fiches de perso validées', bg_disponible: 'BG disponibles', document_refuse: 'Documents refusés', formulaire: 'Formulaires à remplir',
  equipe_demande: 'Questions et demandes reçues', reponse_demande: 'Réponses aux questions et demandes', accuse_demande: 'Accusés de réception',
  solidaire: 'PAF solidaire', retrait_gn: 'Inscriptions annulées', depart_gn: 'Départs d\'un GN', partenaire_gn: 'Partenaires d\'un GN', signalement_photo: 'Photos signalées',
  vitrine: 'Vitrines', rappel_abonnement: 'Abonnements des vitrines', inactivite_1: 'Comptes inactifs', inactivite_2: 'Comptes inactifs', stockage: 'Alertes de stockage',
};
const nomType = (motif) => TYPES_COURRIEL[motif] || 'Autres messages';

// Ce que compte chaque module quand il sert vraiment (un, plusieurs)
const UNITES = {
  competences: ['compétence', 'compétences'], bg: ['BG déposé', 'BG déposés'], taches: ['tâche', 'tâches'], equipe: ['membre présenté', 'membres présentés'],
  documents: ['document', 'documents'], pnj: ['PNJ inscrit', 'PNJ inscrits'], securite: ['charte acceptée', 'chartes acceptées'], attente: ['personne en attente', 'personnes en attente'],
  tablees: ['groupe d\'amis', 'groupes d\'amis'], faq: ['question', 'questions'], groupes: ['groupe ou faction', 'groupes et factions'], droit_image: ['réponse', 'réponses'],
  liens: ['lien', 'liens'], paiements: ['paiement suivi', 'paiements suivis'], solidaire: ['demande', 'demandes'], logistique: ['réponse', 'réponses'], trombi: ['accord donné', 'accords donnés'],
  retours: ['retour', 'retours'], envois: ['document demandé', 'documents demandés'], dotations: ['dotation', 'dotations'], formulaires: ['formulaire', 'formulaires'], partenaires: ['partenaire présent', 'partenaires présents'],
  souvenir: ['page remplie', 'pages remplies'], discord: ['serveur connecté', 'serveurs connectés'],
};

const tuile = (titre, valeur, detail = '') => `<div class="stat-tuile"><span class="stat-titre">${esc(titre)}</span><strong class="stat-valeur">${esc(valeur)}</strong>${detail ? `<span class="stat-detail">${esc(detail)}</span>` : ''}</div>`;

// Colonnes mois par mois, avec la valeur au-dessus de chacune
function colonnes(titre, mois, valeur) {
  const max = Math.max(1, ...mois.map(valeur));
  return `<figure class="stat-graphe"><figcaption>${esc(titre)}</figcaption>
    <ol class="stat-colonnes">${mois.map((m) => {
    const v = valeur(m);
    return `<li title="${esc(`${nomMois(m.mois, true)} : ${nb(v)}`)}"><span class="stat-colonne-valeur">${v ? nb(v) : ''}</span><span class="stat-colonne" style="height:${((v / max) * 100).toFixed(1)}%"></span><span class="stat-colonne-mois"><span class="sr-seulement">${esc(nomMois(m.mois, true))}${v ? '' : ' : 0'}</span><span aria-hidden="true">${esc(nomMois(m.mois))}</span></span></li>`;
  }).join('')}</ol></figure>`;
}
// Barres horizontales : [nom, valeur, texte à droite]
function barres(lignes, max = Math.max(1, ...lignes.map((l) => l[1]))) {
  return `<ul class="stat-barres">${lignes.map(([nom, v, texte]) => `<li><span class="stat-barre-nom">${esc(nom)}</span>
    <span class="stat-barre"><span style="width:${((v / (max || 1)) * 100).toFixed(1)}%"></span></span><span class="stat-barre-valeur">${esc(texte ?? nb(v))}</span></li>`).join('')}</ul>`;
}

function panneauFrequentation(s) {
  const c = s.connexions;
  const p = s.parcours;
  const f = s.fidelite;
  const inscrits = f.un + f.deux + f.trois;
  return `
    <div class="stats-forge">
      ${tuile('Actifs cette semaine', nb(c.j7), `${pct(c.j7, c.total)} des ${nb(c.total)} comptes`)}
      ${tuile('Actifs en 30 jours', nb(c.j30), `${pct(c.j30, c.total)} des comptes`)}
      ${tuile('Actifs en 90 jours', nb(c.j90), `${pct(c.j90, c.total)} des comptes`)}
      ${tuile('Discord lié', nb(s.discord_lies), `${pct(s.discord_lies, c.total)} des comptes`)}
      ${tuile('Réponse aux demandes', duree(s.demandes.delai_h), s.demandes.nb ? `délai médian ; ${nb(s.demandes.repondues)} demande(s) sur ${nb(s.demandes.nb)} ont une réponse` : 'aucune demande pour l\'instant')}
    </div>
    <div class="stat-grille">
      <section class="carte">${colonnes('Comptes créés par mois', s.mois, (m) => m.comptes)}</section>
      <section class="carte">${colonnes('Inscriptions à un GN par mois', s.mois, (m) => m.inscriptions)}</section>
      <section class="carte"><h2>Du compte à la fiche de perso</h2>
        ${barres([['Compte créé', p.comptes], ['E-mail confirmé', p.confirmes], ['Inscrit à un GN', p.inscrits], ['Inscription validée', p.valides], ['Fiche de perso envoyée', p.fiches]].map(([n, v]) => [n, v, `${nb(v)} (${pct(v, p.comptes)})`]), p.comptes)}
        <p class="aide">Nombre de personnes à chaque étape. Les orgas et les PNJ n'ont pas de fiche de perso : la dernière étape ne vise que les joueurs.</p></section>
      <section class="carte"><h2>Reviennent-ils d'un GN à l'autre ?</h2>
        ${inscrits ? barres([['1 seul GN', f.un], ['2 GN', f.deux], ['3 GN ou plus', f.trois]].map(([n, v]) => [n, v, `${nb(v)} (${pct(v, inscrits)})`]), inscrits) : '<p class="vide">Aucune inscription pour l\'instant.</p>'}
        <p class="aide">Personnes inscrites comme joueur ou PNJ, selon le nombre de GN.</p></section>
    </div>
    <p class="aide">Les comptes supprimés et les inscriptions annulées ne sont plus comptés.</p>`;
}

const statutGn = (g) => (g.desactive ? 'Désactivé' : STATUTS_GN[g.statut] || g.statut);
const bilanModules = (g) => {
  const actifs = modulesActifs(g);
  const liste = MODULES.map(([m]) => m).filter((m) => actifs[m]);
  return { actifs: liste.length, utilises: liste.filter((m) => g.usages[m] > 0).length };
};
function panneauGn(s) {
  const places = s.gns.filter((g) => !g.desactive && g.statut !== 'brouillon' && g.places_max);
  const ouverts = s.gns.filter((g) => !g.desactive && g.statut !== 'brouillon');
  return `
    <div class="stats-forge">
      ${tuile('Joueurs par GN', ouverts.length ? nb(Math.round(somme(ouverts, (g) => g.joueurs) / ouverts.length)) : '—', 'en moyenne, GN publiés et terminés')}
      ${tuile('Remplissage', pct(somme(places, (g) => g.joueurs), somme(places, (g) => g.places_max)), `${nb(somme(places, (g) => g.joueurs))} joueurs pour ${nb(somme(places, (g) => g.places_max))} places`)}
      ${tuile('Questions aux orgas', nb(somme(s.gns, (g) => g.questions)), `${nb(somme(s.gns, (g) => g.questions_repondues))} avec une réponse`)}
      ${tuile('Fichiers des GN', poids(somme(s.gns, (g) => g.octets)), 'bannières, documents, BG, photos')}
    </div>
    ${s.gns.length ? `<div class="barre-outils"><button type="button" class="bouton bouton-secondaire" id="stats-csv">Exporter (tableur)</button></div>
    <div class="tableau-conteneur"><table class="tableau" id="stats-gns">
      <thead><tr><th data-tri="nom">GN</th><th data-tri="statut">État</th><th data-tri="date">Début</th><th data-tri="joueurs">Joueurs</th><th data-tri="pnj">PNJ</th><th data-tri="orgas">Orgas</th><th data-tri="nouveaux">Inscrits en 30 j</th>
        <th data-tri="modules">Modules utilisés</th><th data-tri="courriels">E-mails (12 mois)</th><th data-tri="delai">Réponse aux questions</th><th data-tri="octets">Fichiers</th></tr></thead>
      <tbody></tbody></table></div>
    <p class="aide">« Modules utilisés » : ceux où il y a au moins un contenu, sur le nombre de modules activés. « Réponse aux questions » : délai médian avant la première réponse des orgas.</p>`
    : '<p class="vide">Aucun GN pour l\'instant.</p>'}`;
}
function brancherGn(s, courrielsDe) {
  const table = document.getElementById('stats-gns');
  if (!table) return;
  const surMax = (n, max) => (max ? `${nb(n)} / ${nb(max)}` : nb(n));
  const lignes = s.gns.map((g) => ({ ...g, bilan: bilanModules(g), courriels: courrielsDe(g.id) }));
  const tri = { cle: '', sens: 'asc' };
  const trier = brancherTri(table, {
    nom: (g) => g.nom, statut: (g) => statutGn(g), date: (g) => g.date_debut, joueurs: (g) => g.joueurs, pnj: (g) => g.pnj, orgas: (g) => g.orgas,
    nouveaux: (g) => g.nouveaux_30j, modules: (g) => g.bilan.utilises, courriels: (g) => g.courriels, delai: (g) => g.delai_h, octets: (g) => Number(g.octets),
  }, tri, () => dessiner());
  function dessiner() {
    table.tBodies[0].innerHTML = trier(lignes).map((g) => `<tr>
      <td><a href="gn.html?g=${encodeURIComponent(g.slug)}" target="_blank">${esc(g.nom)}</a></td><td>${esc(statutGn(g))}</td><td>${esc(g.date_debut ? fmtDateCourte(g.date_debut) : '—')}</td>
      <td>${surMax(g.joueurs, g.places_max)}</td><td>${surMax(g.pnj, g.places_pnj)}</td><td>${nb(g.orgas)}</td><td>${nb(g.nouveaux_30j)}</td>
      <td>${nb(g.bilan.utilises)} / ${nb(g.bilan.actifs)}</td><td>${nb(g.courriels)}</td>
      <td>${g.questions ? `${esc(duree(g.delai_h))} <small class="aide">(${nb(g.questions_repondues)} / ${nb(g.questions)})</small>` : '—'}</td><td>${poids(g.octets)}</td></tr>`).join('');
  }
  dessiner();
  document.getElementById('stats-csv').onclick = () => telechargerCsv([
    ['GN', 'État', 'Début', 'Joueurs', 'Places joueurs', 'PNJ', 'Places PNJ', 'Orgas', 'Liste d\'attente', 'Inscriptions validées', 'Inscrits en 30 jours', 'Modules utilisés', 'Modules activés', 'E-mails (12 mois)', 'Questions', 'Questions avec réponse', 'Délai médian de réponse (h)', 'Fichiers (Mo)'],
    ...trier(lignes).map((g) => [g.nom, statutGn(g), g.date_debut || '', g.joueurs, g.places_max ?? '', g.pnj, g.places_pnj ?? '', g.orgas, g.attente, g.valides, g.nouveaux_30j, g.bilan.utilises, g.bilan.actifs, g.courriels,
      g.questions, g.questions_repondues, g.delai_h == null ? '' : Math.round(g.delai_h), (g.octets / 1e6).toFixed(1).replace('.', ',')]),
  ], `statistiques-gn-${new Date().toISOString().slice(0, 10)}.csv`);
}

const FILTRES_GN = { ouverts: ['GN publiés et terminés', (g) => g.statut !== 'brouillon'], publie: ['GN publiés', (g) => g.statut === 'publie'], archive: ['GN terminés', (g) => g.statut === 'archive'], tous: ['Tous, brouillons compris', () => true] };
let filtreModules = 'ouverts';
function listeModules(s) {
  const gns = s.gns.filter((g) => !g.desactive && FILTRES_GN[filtreModules][1](g));
  if (!gns.length) return '<p class="vide">Aucun GN dans cet état.</p>';
  const lignes = MODULES.map(([m, nom, , defaut = true]) => {
    const actifs = gns.filter((g) => modulesActifs(g)[m]);
    const utilises = actifs.filter((g) => g.usages[m] > 0);
    return { m, nom, defaut, actifs: actifs.length, utilises: utilises.length, volume: somme(utilises, (g) => g.usages[m]) };
  }).sort((a, b) => b.utilises - a.utilises || b.actifs - a.actifs || a.nom.localeCompare(b.nom, 'fr'));
  const jamais = lignes.filter((l) => !l.utilises).map((l) => l.nom);
  return `
    ${jamais.length ? `<p class="encart"><strong>Pas encore utilisés :</strong> ${esc(jamais.join(', '))}.</p>` : ''}
    <p class="stat-legende"><span><i class="stat-cle stat-cle-plein"></i> utilisé</span><span><i class="stat-cle stat-cle-clair"></i> activé, sans contenu</span><span>sur ${pluriel(gns.length, 'GN', 'GN')}</span></p>
    <div class="tableau-conteneur"><table class="tableau stat-modules">
      <thead><tr><th>Module</th><th class="stat-modules-barre"><span class="sr-seulement">Part des GN</span></th><th>Utilisé</th><th>Activé</th><th>Contenu</th></tr></thead>
      <tbody>${lignes.map((l) => `<tr><td>${esc(l.nom)}${l.defaut ? '' : ' <small class="aide">en option</small>'}</td>
        <td class="stat-modules-barre"><span class="stat-barre"><span style="width:${((l.utilises / gns.length) * 100).toFixed(1)}%"></span><span class="stat-clair" style="width:${(((l.actifs - l.utilises) / gns.length) * 100).toFixed(1)}%"></span></span></td>
        <td>${nb(l.utilises)} GN</td><td>${nb(l.actifs)} GN</td><td>${l.volume ? esc(pluriel(l.volume, ...UNITES[l.m])) : '—'}</td></tr>`).join('')}</tbody>
    </table></div>
    <p class="aide">« Activé » : le module est coché dans les réglages du GN (ceux marqués « en option » sont éteints au départ). « Utilisé » : il contient au moins une chose. Les signalements bien-être ne sont jamais comptés ici.</p>`;
}

const HORS_GN = 'forge';
const SUPPRIME = 'supprime';
function panneauCourriels(s, parGn) {
  const record = s.courriels_record;
  const moisCourant = s.mois.at(-1).mois;
  const total = somme(s.courriels, (c) => c.nb);
  const lignes = [...parGn.values()].sort((a, b) => b.total - a.total);
  return `
    <div class="stats-forge">
      ${tuile(`E-mails en ${nomMois(moisCourant, true)}`, nb(somme(s.courriels.filter((c) => c.mois === moisCourant), (c) => c.nb)), 'depuis le début du mois')}
      ${tuile('En 12 mois', nb(total), s.courriels_depuis ? `comptés depuis le ${fmtDateCourte(s.courriels_depuis)}` : '')}
      ${tuile('Jour le plus chargé', record ? nb(record.nb) : '—', record ? `le ${fmtDateCourte(record.jour)}, pour un maximum de ${nb(s.courriels_par_jour)} par jour` : `maximum : ${nb(s.courriels_par_jour)} par jour`)}
    </div>
    ${total ? `
    <h2>Par GN</h2>
    <div class="tableau-conteneur"><table class="tableau">
      <thead><tr><th>GN</th><th>Ce mois-ci</th><th>12 mois</th><th>Part</th><th>Par inscrit</th></tr></thead>
      <tbody>${lignes.map((l) => `<tr><td>${esc(l.nom)}</td><td>${nb(l.mois)}</td><td>${nb(l.total)}</td><td>${pct(l.total, total)}</td>
        <td>${l.inscrits ? (l.total / l.inscrits).toLocaleString('fr-FR', { maximumFractionDigits: 1 }) : '—'}</td></tr>`).join('')}</tbody>
    </table></div>
    <h2>Détail</h2>
    <div class="barre-outils"><label>GN <select id="stats-courriels-gn"><option value="">Tous les e-mails</option>${lignes.map((l) => `<option value="${esc(l.cle)}">${esc(l.nom)}</option>`).join('')}</select></label></div>
    <div class="stat-grille" id="stats-courriels-detail"></div>` : '<p class="vide">Aucun e-mail envoyé pour l\'instant.</p>'}
    <p class="aide">Seuls les e-mails partis sont comptés, un par destinataire. Les e-mails de connexion (confirmation du compte, mot de passe oublié) n'y figurent pas. Seul le nombre est gardé : les messages, eux, sont effacés au bout de 3 mois.</p>`;
}
function detailCourriels(s, cle, cleDe) {
  const liste = s.courriels.filter((c) => !cle || cleDe(c) === cle);
  const types = new Map();
  liste.forEach((c) => types.set(nomType(c.motif), (types.get(nomType(c.motif)) || 0) + Number(c.nb)));
  return `<section class="carte">${colonnes('E-mails envoyés par mois', s.mois, (m) => somme(liste.filter((c) => c.mois === m.mois), (c) => c.nb))}</section>
    <section class="carte"><h3>Par type, sur 12 mois</h3>${barres([...types].sort((a, b) => b[1] - a[1]))}</section>`;
}

async function vueStats() {
  const s = await api.statsDetaillees();
  // e-mails : un total par GN, plus ForgeRôle elle-même et les GN supprimés depuis
  const connus = new Map(s.gns.map((g) => [g.id, g]));
  const cleDe = (c) => (c.gn_id == null ? HORS_GN : connus.has(c.gn_id) ? c.gn_id : SUPPRIME);
  const moisCourant = s.mois.at(-1).mois;
  const parGn = new Map();
  s.courriels.forEach((c) => {
    const cle = cleDe(c);
    const g = connus.get(cle);
    if (!parGn.has(cle)) parGn.set(cle, { cle, nom: g?.nom || (cle === HORS_GN ? 'ForgeRôle (hors GN)' : 'GN supprimés'), inscrits: g ? g.joueurs + g.pnj + g.attente : 0, mois: 0, total: 0 });
    const l = parGn.get(cle);
    l.total += Number(c.nb);
    if (c.mois === moisCourant) l.mois += Number(c.nb);
  });
  vue.innerHTML = `
    <h1>Statistiques</h1>
    ${api.mode === 'demo' ? '<p class="aide">En démo, une partie des chiffres est inventée.</p>' : ''}
    ${ongletsHtml('stats', [['frequentation', 'Fréquentation'], ['gn', 'GN'], ['modules', 'Modules'], ['courriels', 'E-mails']])}
    <div data-panneau="frequentation">${panneauFrequentation(s)}</div>
    <div data-panneau="gn">${panneauGn(s)}</div>
    <div data-panneau="modules">
      <div class="barre-outils"><label>Compter <select id="stats-filtre">${Object.entries(FILTRES_GN).map(([k, [nom]]) => `<option value="${k}"${k === filtreModules ? ' selected' : ''}>${esc(nom)}</option>`).join('')}</select></label></div>
      <div id="stats-modules">${listeModules(s)}</div>
    </div>
    <div data-panneau="courriels">${panneauCourriels(s, parGn)}</div>`;
  brancherOnglets();
  brancherGn(s, (id) => parGn.get(id)?.total || 0);
  document.getElementById('stats-filtre').onchange = (e) => {
    filtreModules = e.target.value;
    document.getElementById('stats-modules').innerHTML = listeModules(s);
  };
  const choix = document.getElementById('stats-courriels-gn');
  if (choix) {
    const dessiner = () => { document.getElementById('stats-courriels-detail').innerHTML = detailCourriels(s, choix.value, cleDe); };
    choix.onchange = dessiner;
    dessiner();
  }
}

export { vueStats };
