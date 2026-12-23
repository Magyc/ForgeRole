// « Voir comme un joueur » (ORGA+) : l'espace tel que le voit un inscrit du GN, en lecture seule.
// Aucun droit de plus : tout est lu avec les droits de l'ORGA+, puis trié ici comme la base le ferait pour cette personne.
// Seules les lectures listées ci-dessous passent ; tout le reste (enregistrer, envoyer, supprimer…) est refusé.
// Règles à garder alignées avec les « policies » de supabase/schema.sql (cible_pour_moi, groupes, dotations, BG…).
import { esc, nomComplet, ROLES_GN } from './ui.js?v=119';

export const VERSION = '?v=119'; // vérifiée par espace.js au chargement

// Personnes fictives, pour voir l'espace d'un inscrit qui vient d'arriver (utile quand le GN est encore vide)
export const EXEMPLES = { 'exemple-joueur': 'joueur', 'exemple-pnj': 'pnj' };
const personneExemple = (id) => ({
  id, prenom: 'Exemple', nom: '', email: '', role: EXEMPLES[id], liste_attente: false, inscription_valide_le: null, droit_image: null,
  inscrit_le: new Date().toISOString(), created_at: new Date().toISOString(), infos_visibles: true,
});

// Lectures sans rien de personnel, identiques pour tous les inscrits
const COMMUNES = new Set(['gnId', 'listGns', 'getEvent', 'getReglages', 'nbJoueurs', 'getDiscord', 'photoUrls', 'signOut',
  'listArchetypes', 'listCompetences', 'listFaq', 'getCharte',
  'getLogistiqueReglages', 'comptesCouchages', 'solidaireRestantes', 'partenairesDuGn', 'listDocumentsDemandes',
  'listMessagesDemande', 'bgUrl', 'documentUrl', 'documentRecuUrl']);

// reel : l'accès aux données de l'ORGA+ ; id : la personne (ou un exemple). Renvoie null si elle n'est plus inscrite.
export async function creerVueComme({ reel, id, modules }) {
  const profils = await reel.listProfiles();
  const inscrits = profils.filter((p) => p.role === 'joueur' || p.role === 'pnj');
  const exemple = !!EXEMPLES[id];
  const personne = exemple ? personneExemple(id) : inscrits.find((p) => p.id === id);
  if (!personne) return null;

  // les autres joueurs voient le pseudo de ceux qui l'ont choisi (l'ORGA+, lui, lit toujours le vrai nom)
  const pseudoDe = new Map(profils.filter((p) => p.afficher_pseudo && p.pseudo).map((p) => [p.id, p.pseudo]));
  const avecPseudos = (cle) => (liste) => liste.map((x) => (pseudoDe.has(x[cle]) ? { ...x, prenom: pseudoDe.get(x[cle]), nom: null } : x));

  const aMoi = (cle) => (x) => x[cle] === id;
  const mesGroupes = async () => (exemple ? new Set()
    : new Set((await reel.listGroupeMembres()).filter(aMoi('user_id')).map((m) => m.groupe_id)));
  // contenu réservé à certains groupes (null : tout le GN)
  const pourMoi = async (liste) => {
    const groupes = await mesGroupes();
    return liste.filter((x) => !x.cible_groupes || x.cible_groupes.some((g) => groupes.has(g)));
  };
  const sien = (lire) => async (qui = id) => (exemple || qui !== id ? null : lire());

  const lectures = {
    getSession: async () => ({ user: { id, email: personne.email }, profile: { ...personne, super_admin: false, super_admin_verrouille: false } }),
    getPersonnage: sien(() => reel.getPersonnage(id)),
    getPersonnagePrecedent: async () => null,
    getFichePnj: sien(() => reel.getFichePnj(id)),
    getMaLogistique: sien(() => reel.logistiqueDe(id)),
    monPaiement: sien(async () => (await reel.listPaiements()).find(aMoi('user_id')) || null),
    // un BG n'est visible qu'après la double validation
    listBg: async () => (exemple ? [] : (await reel.listBg(id)).filter((b) => b.valide_referent_le && b.valide_mjplus_le)),
    listReferents: async () => (await reel.listReferents()).filter(aMoi('joueur_id')),
    listAnnonces: async () => {
      const maintenant = Date.now();
      return pourMoi((await reel.listAnnonces()).filter((a) => new Date(a.publie_le || a.created_at) <= maintenant));
    },
    listDocuments: async () => pourMoi(await reel.listDocuments()),
    listTaches: async () => pourMoi(await reel.listTaches()),
    listTachesFaites: async () => (await reel.listTachesFaites()).filter(aMoi('joueur_id')),
    listGroupes: async () => {
      const groupes = await mesGroupes();
      return (await reel.listGroupes()).filter((g) => !g.secret || groupes.has(g.id));
    },
    listOrganisateurs: () => reel.listOrganisateurs().then(avecPseudos('id')),
    referentsBienetre: () => reel.referentsBienetre().then(avecPseudos('user_id')),
    listCovoiturages: () => reel.listCovoiturages().then(avecPseudos('user_id')),
    trombinoscope: () => reel.trombinoscope().then(avecPseudos('user_id')),
    listGroupeMembres: async () => (await reel.listGroupeMembres()).filter(aMoi('user_id')),
    membresGroupes: async () => {
      const groupes = await mesGroupes();
      const montres = new Set((await reel.listGroupes()).filter((g) => groupes.has(g.id) && g.membres_visibles !== false).map((g) => g.id));
      return avecPseudos('user_id')((await reel.membresGroupes()).filter((m) => montres.has(m.groupe_id)));
    },
    listDotations: async () => {
      if (!modules().dotations) return [];
      const groupes = await mesGroupes();
      return (await reel.listDotations()).filter((d) => !['special', 'groupe'].includes(d.source) || d.user_id === id || (d.source === 'groupe' && groupes.has(d.groupe_id)));
    },
    listFormulaires: async () => {
      if (!modules().formulaires || personne.liste_attente) return [];
      return pourMoi((await reel.listFormulaires()).filter((f) => f.statut !== 'brouillon' && (f.pour === 'tous' || f.pour === (personne.role === 'pnj' ? 'pnj' : 'joueurs'))));
    },
    // réponses anonymes : l'ORGA+ ne les lit pas ici non plus, le formulaire paraît vide
    mesReponsesFormulaires: async () => {
      if (exemple || !modules().formulaires) return [];
      const formulaires = (await reel.listFormulaires()).filter((f) => f.statut !== 'brouillon' && !f.anonyme);
      const reponses = await Promise.all(formulaires.map((f) => reel.reponsesFormulaire(f.id)));
      return formulaires.flatMap((f, i) => reponses[i].filter(aMoi('user_id')).map((r) => ({ formulaire_id: f.id, reponses: r.reponses, maj_le: r.maj_le })));
    },
    listRemisesDotations: async () => (await reel.listRemisesDotations()).filter(aMoi('user_id')),
    listDocumentsRecus: async () => (await reel.listDocumentsRecus()).filter(aMoi('user_id')),
    mesAcceptationsCharte: async () => (await reel.acceptationsCharte()).filter((a) => a.user_id === id && a.version != null)
      .map(({ version, accepte_le }) => ({ version, accepte_le })),
    mesLiens: async () => {
      if (exemple) return [];
      const [liens, persos] = await Promise.all([reel.listLiens(), reel.persosCarte()]);
      return liens.filter((l) => l.connu && (l.de === id || (l.reciproque && l.vers === id))).map((l) => {
        const qui = l.de === id ? l.vers : l.de;
        const autre = persos.find((p) => p.joueur_id === qui);
        return { id: l.id, type: l.type, description: l.description, autre_perso: autre?.perso || 'Personnage sans nom', autre_joueur: pseudoDe.get(qui) || autre?.joueur || '' };
      });
    },
    // le lien d'invitation du groupe d'amis n'est pas montré : il permet de le rejoindre
    maTablee: async () => {
      const t = (await reel.tableesGn()).find((x) => x.membres.some(aMoi('user_id')));
      return t ? { id: t.id, nom: t.nom, jeton: 'lien-masque', membres: avecPseudos('user_id')(t.membres).map((m) => ({ ...m, moi: m.user_id === id })) } : null;
    },
    listMesDemandes: async ({ gn } = {}) => (gn ? (await reel.listDemandes({ gn })).filter(aMoi('user_id')).map(({ notes_internes, ...d }) => d) : []),
    // confidentiels : jamais montrés, même vides (voir NOTES)
    mesSignalements: async () => [],
    traiteBienetre: async () => false,
    getMonRetour: async () => null,
  };

  const refuser = async () => { throw new Error(`Vue de ${nomComplet(personne)}, en lecture seule : rien n'a été enregistré.`); };
  return {
    personne, inscrits,
    // Remplace chaque fonction d'accès aux données tant que cette vue est ouverte
    acces: (nom) => {
      if (lectures[nom]) return lectures[nom];
      if (typeof reel[nom] !== 'function') return reel[nom];
      return COMMUNES.has(nom) ? (...args) => reel[nom](...args) : refuser;
    },
  };
}

// Ce que l'ORGA+ ne voit pas, page par page
export const NOTES = {
  securite: 'Les signalements de cette personne ne sont pas montrés ici : ils restent confidentiels.',
  'mes-formulaires': 'Les réponses aux formulaires anonymes ne sont pas montrées ici : cette personne y a peut-être déjà répondu.',
  retour: 'La réponse de cette personne n\'est pas montrée ici : les retours se lisent dans « Retours des joueurs », anonymes ou non.',
};

// Bandeau en haut de l'espace : qui l'on regarde, changer de personne, revenir à sa vue
export function bandeauVueComme({ personne, inscrits }, { pnj, changer, quitter }) {
  const b = document.createElement('div');
  b.id = 'bandeau-vue-comme';
  b.className = 'bandeau-vue-comme';
  const option = (id, texte) => `<option value="${esc(id)}"${id === personne.id ? ' selected' : ''}>${esc(texte)}</option>`;
  const groupe = (titre, liste) => (liste.length ? `<optgroup label="${titre}">${liste.map((p) => option(p.id, nomComplet(p) || p.email || 'Sans nom')).join('')}</optgroup>` : '');
  b.innerHTML = `
    <span>👁 Vous voyez l'espace de <strong>${esc(nomComplet(personne))}</strong> (${esc((ROLES_GN[personne.role] || personne.role).toLowerCase())}${personne.liste_attente ? ', en liste d\'attente' : ''}). Lecture seule.</span>
    <label class="visuellement-cache" for="vue-comme-qui">Voir comme</label>
    <select id="vue-comme-qui">
      <optgroup label="Exemples">${option('exemple-joueur', 'Un nouveau joueur')}${pnj ? option('exemple-pnj', 'Un nouveau PNJ') : ''}</optgroup>
      ${groupe('Joueurs', inscrits.filter((p) => p.role === 'joueur' && !p.liste_attente))}
      ${groupe('PNJ', inscrits.filter((p) => p.role === 'pnj' && !p.liste_attente))}
      ${groupe('Liste d\'attente', inscrits.filter((p) => p.liste_attente))}
    </select>
    <button type="button" class="bouton bouton-petit">Revenir à ma vue</button>`;
  b.querySelector('select').onchange = (e) => changer(e.target.value);
  b.querySelector('button').onclick = () => quitter();
  return b;
}
