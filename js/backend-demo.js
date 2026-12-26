// MODE DÉMO : fausses données enregistrées dans le navigateur (localStorage).
// Sert à essayer le site sans rien configurer. Rien n'est envoyé sur Internet.

import { erreurMotDePasse } from './motdepasse.js?v=124';
import { coordonneesFermees, gnTermine } from './ui.js?v=124';

const CLE_DB = 'forge-demo-db-v16';
const CLE_GN = 'forge-gn';
const CLE_SESSION = 'gn-demo-session';
const TAILLE_MAX = 1.5 * 1024 * 1024; // le navigateur a peu de place en démo

const id = () => (crypto.randomUUID ? crypto.randomUUID() : [...crypto.getRandomValues(new Uint8Array(16))].map((o) => o.toString(16).padStart(2, '0')).join(''));
const maintenant = () => new Date().toISOString();

function dansNJours(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}

function fichierTexte(texte) {
  return 'data:text/plain;charset=utf-8,' + encodeURIComponent(texte);
}

const GUIDE = 'arch-guide';
const GENEA = 'arch-genealogue';

const cid = (nom) => 'comp-' + nom.toLowerCase().normalize('NFD').replace(/[^a-z]+/g, '-');
const PREREQUIS = {
  'Mémoire tenace': 'Premiers secours',
  'Écho du futur': 'Vision du passé',
  'Ancrage de lignée': 'Lecture de lignée',
};

function competencesDeDepart() {
  const c = (nom, cout, archetype_id, description, effet) => ({ id: cid(nom), nom, cout, archetype_id, description, effet, prerequis_id: PREREQUIS[nom] ? cid(PREREQUIS[nom]) : null });
  return [
    c('Survie en milieu instable', 1, null, 'Sait se déplacer dans les bulles temporelles sans perdre pied.', 'Peut traverser une bulle instable en annonçant « Ancré » sans subir de désorientation.'),
    c('Fouille d\'anomalie', 1, null, 'Repère ce qui n\'est pas à sa place dans une époque.', 'Peut fouiller une anomalie (1 minute de RP) et recevoir la carte indice associée.'),
    c('Premiers secours', 2, null, 'Connaît les gestes qui maintiennent quelqu\'un en vie.', 'Stabilise un personnage à terre en 1 minute de RP : il ne bascule pas dans le Chaos tant qu\'on le soigne.'),
    c('Combat rapproché', 2, null, 'Entraîné au combat au corps à corps.', 'Peut utiliser les armes de mêlée longues et bloquer avec un bouclier.'),
    c('Mémoire tenace', 2, null, 'Ses souvenirs résistent au temps qui se défait.', 'Lors d\'une instance de récupération de son fantôme, l\'équipe gagne 2 minutes de recherche.'),
    c('Regard fixe', 3, null, 'Sait soutenir le regard des Chronophages.', 'Une fois par instance, en fixant un Chronophage dans les yeux et en annonçant « Figé », l\'immobilise 10 secondes.'),
    c('Vision du passé', 3, GUIDE, 'Perçoit l\'histoire d\'un objet, d\'un lieu ou d\'une anomalie.', 'Une fois par jour, touche une cible et demande à un orga une vision de son passé. Coûte des années de vie (coût inconnu du joueur).'),
    c('Écho du futur', 4, GUIDE, 'Entrevoit un fragment de ce qui va arriver.', 'Une fois par GN, reçoit d\'un orga un fragment de futur. Coûte beaucoup d\'années de vie.'),
    c('Lecture de lignée', 3, GENEA, 'Sait croiser les indices généalogiques.', 'En réunissant les 3 cartes d\'un trio (joueur, ascendant, position), peut placer un ascendant dans l\'arbre d\'un PJ.'),
    c('Ancrage de lignée', 4, GENEA, 'Peut sceller une lignée complète sur la fresque.', 'Une fois un arbre complété, le reporte sur la fresque : ses ascendants primordiaux sont protégés. Coûte des années de vie.'),
  ];
}

// Petit générateur pseudo-aléatoire : les mêmes 50 joueurs à chaque réinitialisation
function aleatoire(graine) {
  let x = graine;
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x / 2147483648;
  };
}

const sansAccent = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const PRENOMS = ['Léo', 'Emma', 'Hugo', 'Jade', 'Louis', 'Louise', 'Gabriel', 'Alice', 'Raphaël', 'Lina', 'Arthur', 'Rose', 'Jules', 'Mia',
  'Adam', 'Anna', 'Lucas', 'Julia', 'Nathan', 'Inès', 'Tom', 'Zoé', 'Noah', 'Léna', 'Sacha', 'Camille', 'Maël', 'Eva', 'Théo', 'Manon'];
const NOMS = ['Bernard', 'Dubois', 'Thomas', 'Robert', 'Richard', 'Petit', 'Durand', 'Leroux', 'Moreau', 'Simon', 'Laurent', 'Lefebvre',
  'Michel', 'Garcia', 'David', 'Bertrand', 'Roux', 'Vincent', 'Fournier', 'Morel', 'Girard', 'André', 'Mercier', 'Blanc', 'Guerin'];
const PERSOS = ['Ilan Varek', 'Mira Solen', 'Oskar Fenn', 'Talia Morn', 'Edern Kast', 'Selma Rauh', 'Corentin Vale', 'Ysé Marlow', 'Bran Ostar',
  'Lune Achard', 'Kaël Dumont', 'Nora Vesk', 'Aubin Thorel', 'Sixtine Grael', 'Milo Faure', 'Iona Brecq', 'Pavel Strand', 'Elsa Novak'];
const ANCRES = ['Une boussole fêlée', 'Un ticket de métro de 1987', 'Une alliance gravée', 'Une photo de famille déchirée', 'Un sablier vide',
  'Un carnet à spirale', 'Une clé rouillée', 'Un pendentif en ambre', 'Une cassette audio', 'Une montre sans aiguilles'];
const CONCEPTS = ['Survivante qui cherche sa sœur disparue', 'Ancien horloger obsédé par les dates', 'Pilleur d\'époques reconverti',
  'Médecin de campagne déraciné', 'Archiviste qui ne fait confiance à personne'];
const REGIMES = ['Aucun', 'Aucun', 'Aucun', 'Végétarien', 'Végétalien', 'Sans gluten', 'Sans porc'];
const SANTE = ['Allergie aux arachides', 'Asthme (ventoline sur moi)', 'Diabète de type 1', 'Allergie au pollen'];

// Choisit des compétences au hasard en respectant archétype, prérequis et budget
function competencesAuHasard(r, comps, archetypeId, budget) {
  const dispo = comps.filter((c) => !c.archetype_id || c.archetype_id === archetypeId);
  const choisies = [];
  let total = 0;
  for (let essai = 0; essai < 25; essai++) {
    const c = dispo[Math.floor(r() * dispo.length)];
    if (choisies.includes(c.id) || total + c.cout > budget) continue;
    if (c.prerequis_id && !choisies.includes(c.prerequis_id)) continue;
    choisies.push(c.id);
    total += c.cout;
  }
  return choisies;
}

function cinquanteJoueurs(comps, orgas, mjplus) {
  const r = aleatoire(42);
  const pick = (t) => t[Math.floor(r() * t.length)];
  const nb = (n) => String(10 + Math.floor(r() * 90)).slice(0, n || 2);
  const naissance = (min, max) => new Date(Date.now() - (min + r() * (max - min)) * 365.25 * 86400000).toISOString().slice(0, 10);
  const out = { users: [], profiles: [], personnages: [], bg_fichiers: [], referents: [], secrets_mj: [], taches_faites: [] };
  for (let i = 1; i <= 50; i++) {
    const jid = `demo-j${String(i).padStart(2, '0')}`;
    const prenom = pick(PRENOMS);
    const nom = pick(NOMS);
    const email = sansAccent(`${prenom}.${nom}${i}@demo.fr`);
    const complet = r() < 0.8;
    const valideInscr = complet && r() < 0.65;
    const ilya = new Date(Date.now() - r() * 60 * 86400000).toISOString();
    const referent = orgas[i % orgas.length];
    out.users.push({ id: jid, email, password: 'demo', last_sign_in_at: r() < 0.8 ? ilya : null });
    out.profiles.push({
      id: jid, email, role: 'joueur', prenom, nom, created_at: ilya,
      ...(complet ? {
        date_naissance: naissance(16, 55), telephone: `06 ${nb()} ${nb()} ${nb()} ${nb()}`,
        urgence_nom: `${pick(PRENOMS)} ${nom} (${pick(['mère', 'père', 'conjoint·e', 'sœur', 'frère', 'ami·e'])})`,
        urgence_telephone: `07 ${nb()} ${nb()} ${nb()} ${nb()}`,
        regime: pick(REGIMES), sante: r() < 0.2 ? pick(SANTE) : '',
        discord: r() < 0.7 ? `${sansAccent(prenom)}_${i}` : '',
      } : {}),
      ...(valideInscr ? { inscription_valide_le: ilya, inscription_valide_par: mjplus } : {}),
    });
    // 1 joueur sur 10 n'a pas encore de ORGA référent
    const aUnReferent = r() > 0.1;
    if (aUnReferent) out.referents.push({ joueur_id: jid, mj_id: referent });
    const tirage = r();
    if (tirage > 0.15) {
      const archetypeId = r() < 0.8 ? pick([GUIDE, GENEA]) : null;
      const statut = tirage < 0.35 ? 'brouillon' : tirage < 0.7 ? 'soumis' : 'valide';
      const refOk = aUnReferent && (statut === 'valide' || (statut === 'soumis' && r() < 0.4));
      const depasse = statut !== 'brouillon' && r() < 0.08;
      out.personnages.push({
        id: `perso-${jid}`, joueur_id: jid, nom: pick(PERSOS), archetype_id: archetypeId,
        concept: pick(CONCEPTS), ancre: pick(ANCRES), description: '',
        competences: competencesAuHasard(r, comps, archetypeId, depasse ? 13 : 10),
        statut: statut === 'valide' && !refOk ? 'soumis' : statut, updated_at: ilya,
        ...(refOk ? { valide_referent_le: ilya, valide_referent_par: referent } : {}),
        ...(statut === 'valide' && refOk ? { valide_mjplus_le: ilya, valide_mjplus_par: mjplus } : {}),
      });
      out.secrets_mj.push({
        joueur_id: jid, annees_vie: 3 + Math.floor(r() * 60), traits_secrets: r() < 0.1 ? 'Est une anomalie temporelle.' : '', notes: '', note_points: null,
      });
      if (statut === 'valide' && refOk && r() < 0.8) {
        out.bg_fichiers.push({
          id: `bg-${jid}`, joueur_id: jid, nom: `BG - ${prenom} ${nom}.txt`, created_at: ilya,
          url: fichierTexte(`BG de ${prenom} ${nom}\n\n(Fichier d'exemple du mode démo.)`),
          valide_referent_le: ilya, valide_referent_par: referent,
          ...(r() < 0.7 ? { valide_mjplus_le: ilya, valide_mjplus_par: mjplus } : {}),
        });
      }
    }
    if (r() < 0.3) out.taches_faites.push({ tache_id: 'tache-6', joueur_id: jid, fait_le: ilya });
  }
  // une note pour chaque dépassement de points
  out.personnages.forEach((p) => {
    const total = p.competences.reduce((t, x) => t + comps.find((c) => c.id === x).cout, 0);
    if (total > 10) out.secrets_mj.find((x) => x.joueur_id === p.joueur_id).note_points = 'Bonus accordé pour un BG très travaillé.';
  });
  return out;
}

// Identifiants des GN de démo
const CHRONO = 'gn-chrono';
const BRUMES = 'gn-brumes';
const OPUS2 = 'gn-opus2';
const TABLES_GN = ['annonces', 'archetypes', 'competences', 'personnages', 'bg_fichiers', 'mj_fichiers', 'taches', 'taches_faites', 'equipe', 'referents', 'secrets_mj', 'documents', 'fiches_pnj', 'gn_codes', 'journal'];

// Passe les données « un seul GN » au format multi-GN :
// rôle et validation d'inscription vont dans participations, chaque donnée reçoit son gn_id.
function versMultiGn(db) {
  db.participations = [];
  db.profiles.forEach((p) => {
    if (p.role === 'admin') p.super_admin = true;
    else {
      db.participations.push({
        gn_id: CHRONO, user_id: p.id, role: p.role, created_at: p.created_at,
        inscription_valide_le: p.inscription_valide_le || null, inscription_valide_par: p.inscription_valide_par || null,
      });
    }
    delete p.role; delete p.inscription_valide_le; delete p.inscription_valide_par;
  });
  TABLES_GN.forEach((t) => (db[t] || []).forEach((x) => { x.gn_id ||= CHRONO; }));
  db.gns = [{ ...db.evenement, id: CHRONO, slug: 'chronophages', statut: 'publie', places_max: 60, places_pnj: 15, prix_joueur: '60 € (repas compris)', prix_pnj: '25 €', billetterie_url: 'https://www.helloasso.com/', inscription_mode: 'directe' }];
  delete db.evenement;
}

// Deuxième GN fictif (publié) et un troisième en brouillon, pour essayer le multi-GN
function autresGn(db) {
  const c = (nom, cout, archetype_id, description, effet, prerequis) => ({
    id: 'brumes-' + cid(nom), gn_id: BRUMES, nom, cout, archetype_id, description, effet, prerequis_id: prerequis ? 'brumes-' + cid(prerequis) : null,
  });
  db.gns.push(
    {
      id: BRUMES, slug: 'brumes-arvel', statut: 'publie', nom: 'Les Brumes d\'Arvel', sous_titre: 'GN médiéval-fantastique',
      date_debut: dansNJours(200), date_fin: dansNJours(202), lieu: 'Forêt de Brocéliande', points_competences: 8, places_max: 6,
      presentation: 'Le royaume d\'Arvel s\'endort sous une brume qui efface les souvenirs. Chevaliers et herboristes partent à la recherche de sa source.\n\n(GN fictif du mode démo, pour essayer ForgeRôle avec plusieurs jeux.)',
      infos_pratiques: 'Camp médiéval, tentes fournies.',
      accent: '#7fb77e', ambiance: 'foret', modules: { taches: false },
      places_pnj: 3, prix_joueur: '45 €', prix_pnj: 'Gratuit', inscription_mode: 'invitation', age_min: 18,
      champs_fiche: [
        { cle: 'origine', libelle: 'Région d\'origine', type: 'choix', options: 'Arvel, Marches du Nord, Îles de sel' },
        { cle: 'concept', libelle: 'Concept en une phrase', type: 'texte', obligatoire: true },
        { cle: 'souvenir', libelle: 'Un souvenir que la brume vous a pris', type: 'long', aide: 'Les ORGA s\'en serviront pour votre BG.' },
      ],
    },
    {
      id: OPUS2, slug: 'chronophages-2', statut: 'brouillon', nom: 'Chronophages II', sous_titre: 'Projet en préparation',
      points_competences: 10, presentation: 'Brouillon : visible seulement de l’admin ForgeRôle et de l\'équipe de ce GN.',
      suite_de: CHRONO, annees_ecoulees: 3,
    },
  );
  db.archetypes.push(
    { id: 'brumes-chevalier', gn_id: BRUMES, nom: 'Chevalier', description: 'Protège le royaume, l\'épée à la main.' },
    { id: 'brumes-herboriste', gn_id: BRUMES, nom: 'Herboriste', description: 'Connaît les plantes qui chassent la brume.' },
  );
  db.competences.push(
    c('Escrime', 2, null, 'Manie l\'épée.', 'Peut utiliser les armes à une main.'),
    c('Armure lourde', 3, 'brumes-chevalier', 'Porte la plate.', '+2 points de vie.', 'Escrime'),
    c('Cueillette', 1, null, 'Reconnaît les plantes.', 'Peut ramasser les cartes plante.'),
    c('Potion de clarté', 3, 'brumes-herboriste', 'Dissipe la brume un instant.', 'Une fois par jour, rend un souvenir à un personnage.', 'Cueillette'),
    c('Pistage', 2, null, 'Suit une piste dans la brume.', 'Peut suivre les rubans de piste.'),
  );
  const alice = 'demo-alice', dorian = 'demo-dorian';
  db.users.push({ id: dorian, email: 'dorian@demo.fr', password: 'demo' });
  db.profiles.push({ id: dorian, email: 'dorian@demo.fr', prenom: 'Dorian', nom: 'Vasseur', telephone: '06 44 55 66 77', urgence_nom: 'Iris Vasseur (sœur)', urgence_telephone: '06 11 22 33 00', date_naissance: '1990-02-02', regime: 'Aucun', created_at: maintenant() });
  const part = (user_id, role, valide) => ({ gn_id: BRUMES, user_id, role, created_at: maintenant(), inscription_valide_le: valide ? maintenant() : null, inscription_valide_par: valide ? 'demo-mj' : null });
  db.participations.push(
    part('demo-mj', 'mjplus'), { ...part('demo-mj2', 'mj'), droits: { questions: true, annonces: true } },
    { ...part(alice, 'joueur', true), remarques_gn: 'Je viens avec ma tente.' }, part(dorian, 'joueur'),
    part('demo-j01', 'joueur', true), part('demo-j02', 'joueur'), part('demo-j03', 'joueur', true), part('demo-j04', 'joueur'),
    { ...part('demo-j05', 'joueur'), liste_attente: true, remarques_gn: 'Je peux venir en covoiturage depuis Nantes.' },
    { ...part('demo-j06', 'pnj', true) },
    { ...part('demo-j07', 'joueur'), liste_attente: true, created_at: new Date(Date.now() + 60000).toISOString() },
    { gn_id: OPUS2, user_id: 'demo-mjplus', role: 'mjplus', created_at: maintenant() },
    { gn_id: OPUS2, user_id: alice, role: 'joueur', created_at: maintenant(), inscription_valide_le: maintenant(), inscription_valide_par: 'demo-mjplus' },
    { gn_id: OPUS2, user_id: 'demo-bastien', role: 'joueur', created_at: maintenant() },
  );
  db.gn_codes = [{ gn_id: BRUMES, code: 'ARVEL' }];
  // deux joueurs mineurs le jour du jeu, pour la liste des mineurs
  const ilYa = (ans) => { const d = new Date(); d.setFullYear(d.getFullYear() - ans); return d.toISOString().slice(0, 10); };
  [['demo-j09', 16], ['demo-j21', 17]].forEach(([jid, ans]) => {
    const p = db.profiles.find((x) => x.id === jid);
    if (p) p.date_naissance = ilYa(ans);
  });
  db.fiches_pnj = [{ gn_id: BRUMES, user_id: 'demo-j06', updated_at: maintenant(), champs: { disponibilites: 'Tout le week-end', roles: 'Monstres, figurants, un marchand bavard', experience: 'Trois GN comme PNJ', costume: 'Oui, plusieurs tenues médiévales' } }];
  db.referents.push(
    { gn_id: BRUMES, joueur_id: alice, mj_id: 'demo-mj2' }, { gn_id: BRUMES, joueur_id: dorian, mj_id: 'demo-mj2' },
    { gn_id: BRUMES, joueur_id: 'demo-j01', mj_id: 'demo-mj' }, { gn_id: BRUMES, joueur_id: 'demo-j02', mj_id: 'demo-mj2' },
  );
  db.personnages.push(
    { id: 'perso-brumes-alice', gn_id: BRUMES, joueur_id: alice, nom: 'Dame Ysolde', archetype_id: 'brumes-herboriste', concept: 'Herboriste qui a perdu la mémoire de son village.', ancre: '', description: '', competences: ['brumes-' + cid('Cueillette'), 'brumes-' + cid('Potion de clarté')], statut: 'soumis', updated_at: maintenant() },
    { id: 'perso-brumes-j01', gn_id: BRUMES, joueur_id: 'demo-j01', nom: 'Sire Aldric', archetype_id: 'brumes-chevalier', concept: 'Chevalier sans blason.', ancre: '', description: '', competences: ['brumes-' + cid('Escrime'), 'brumes-' + cid('Armure lourde')], statut: 'valide', valide_referent_le: maintenant(), valide_referent_par: 'demo-mj', valide_mjplus_le: maintenant(), valide_mjplus_par: 'demo-mj', updated_at: maintenant() },
  );
  db.annonces.push({ id: 'ann-brumes', gn_id: BRUMES, titre: 'Bienvenue en Arvel', contenu: 'Les fiches sont à rendre avant la fin du mois prochain.', created_at: maintenant() });
  db.taches.push(
    { id: 'brumes-t1', gn_id: BRUMES, ordre: 1, titre: 'Compléter mon profil', verification: 'profil_complet', description: '', echeance: dansNJours(30) },
    { id: 'brumes-t2', gn_id: BRUMES, ordre: 2, titre: 'Envoyer ma fiche', verification: 'fiche_envoyee', description: '', echeance: dansNJours(60) },
    { id: 'brumes-t3', gn_id: BRUMES, ordre: 3, titre: 'Préparer mon costume', verification: 'manuelle', description: 'Tons bruns et verts.', echeance: dansNJours(190) },
  );
  db.documents.push({ id: 'doc-brumes', gn_id: BRUMES, titre: 'Règles des Brumes', description: 'Système de combat et de magie.', nom: 'regles-brumes.txt', created_at: maintenant(), url: fichierTexte('Règles des Brumes d\'Arvel\n\n(Fichier d\'exemple du mode démo.)') });
  db.equipe.push({ id: 'eq-brumes', gn_id: BRUMES, ordre: 1, nom: 'Léa Dumas', role_orga: 'Coordination', bio: 'ORGA+ des Brumes d\'Arvel.', photo_url: null });
  db.secrets_mj.push({ gn_id: BRUMES, joueur_id: alice, annees_vie: null, traits_secrets: 'Est la fille de la reine des brumes.', notes: '' });

  // Un GN terminé (archivé), pour l'historique des joueurs et la lecture seule
  const VEILLE = 'gn-veille';
  db.gns.push({
    id: VEILLE, slug: 'la-veille', statut: 'archive', nom: 'La Veille', sous_titre: 'GN d\'enquête victorien',
    date_debut: dansNJours(-300), date_fin: dansNJours(-298), lieu: 'Manoir de Kerlann', points_competences: 6, accent: '#c98a5a', ambiance: 'braise',
    presentation: 'Une nuit dans un manoir breton, un testament disparu et des invités qui mentent tous un peu.\n\n(GN terminé du mode démo : il est en lecture seule.)',
    infos_pratiques: 'Le jeu est terminé. Merci à toutes et à tous !',
  });
  db.participations.push(
    { gn_id: VEILLE, user_id: 'demo-mj', role: 'mjplus', created_at: maintenant() },
    { gn_id: VEILLE, user_id: alice, role: 'joueur', created_at: maintenant(), inscription_valide_le: maintenant(), inscription_valide_par: 'demo-mj' },
    { gn_id: VEILLE, user_id: 'demo-bastien', role: 'joueur', created_at: maintenant(), inscription_valide_le: maintenant(), inscription_valide_par: 'demo-mj' },
  );
  db.personnages.push(
    { id: 'perso-veille-alice', gn_id: VEILLE, joueur_id: alice, nom: 'Miss Agatha Pell', age: 41, sexe: 'femme', vivant: true, champs: { concept: 'Gouvernante qui en sait trop.' }, competences: [], statut: 'valide', valide_referent_le: maintenant(), valide_referent_par: 'demo-mj', valide_mjplus_le: maintenant(), valide_mjplus_par: 'demo-mj', updated_at: maintenant() },
    { id: 'perso-veille-bastien', gn_id: VEILLE, joueur_id: 'demo-bastien', nom: 'Lord Edmund Kerlann', age: 63, sexe: 'homme', vivant: false, champs: { concept: 'L\'héritier… empoisonné au deuxième acte.' }, competences: [], statut: 'valide', valide_referent_le: maintenant(), valide_referent_par: 'demo-mj', valide_mjplus_le: maintenant(), valide_mjplus_par: 'demo-mj', updated_at: maintenant() },
  );
  db.bg_fichiers.push({ id: 'bg-veille-alice', gn_id: VEILLE, joueur_id: alice, nom: 'BG - Agatha Pell.txt', created_at: maintenant(), valide_referent_le: maintenant(), valide_referent_par: 'demo-mj', valide_mjplus_le: maintenant(), valide_mjplus_par: 'demo-mj', url: fichierTexte('BG de Miss Agatha Pell\n\n(Fichier d\'exemple du mode démo.)') });
  db.equipe.push({ id: 'eq-veille', gn_id: VEILLE, ordre: 1, nom: 'Léa Dumas', role_orga: 'Scénario', bio: 'A écrit le testament… et le poison.', photo_url: null });
}

// Outils des orgas (lot J) : modules activés et données d'exemple sur Chronophages et La Veille
const jourDecale = (iso, n) => { const d = new Date(`${String(iso).slice(0, 10)}T12:00:00`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

function lotJ(db) {
  db.lotj = true;
  const chrono = db.gns.find((g) => g.id === CHRONO);
  if (chrono) {
    chrono.modules = { ...(chrono.modules || {}), liens: true, paiements: true, solidaire: true, logistique: true, trombi: true };
    Object.assign(chrono, { solidaire_prix: 40, solidaire_places: 5 });
    chrono.repas = ['Vendredi soir', 'Samedi midi', 'Samedi soir', 'Dimanche midi'];
  }
  const veille = db.gns.find((g) => g.id === 'gn-veille');
  if (veille) {
    veille.modules = { ...(veille.modules || {}), retours: true, souvenir: true, trombi: true };
    veille.souvenir = {
      publie: true, photos: [],
      texte: 'Une nuit, un manoir, un testament et beaucoup de mensonges. Merci aux invités de Kerlann pour leur jeu, leurs costumes et leurs alibis douteux. On se retrouve pour la suite !',
      citations: [{ texte: 'Le meilleur dîner empoisonné de ma vie. Les révélations du deuxième acte m\'ont scotchée.', auteur: 'Alice' }],
      liens: [{ libelle: 'Album complet du photographe', url: 'https://example.org/album-kerlann', masquee: false }],
    };
  }
  const joueurs = (db.participations || []).filter((x) => x.gn_id === CHRONO && x.role === 'joueur' && !x.liste_attente)
    .map((x) => x.user_id).filter((u) => db.personnages.some((p) => p.gn_id === CHRONO && p.joueur_id === u)).slice(0, 10);
  const r = aleatoire(7);
  const types = ['allie', 'rival', 'famille', 'amour', 'dette', 'secret', 'allie', 'rival'];
  const descriptions = ['Ont survécu ensemble à l\'effondrement de 2041.', 'Se disputent la même ancre temporelle.', 'Frère et sœur, séparés par une faille.',
    'Se sont aimés dans une autre époque.', 'L\'un a sauvé la vie de l\'autre et ne l\'oublie pas.', 'Savent tous deux qui a ouvert la première brèche.', 'Font équipe pour les fouilles.', 'Rancune tenace depuis le camp de Vire.'];
  db.liens_persos = [];
  for (let i = 0; i < joueurs.length - 1 && i < 9; i++) {
    const de = joueurs[i], vers = joueurs[(i + 1 + Math.floor(r() * 3)) % joueurs.length];
    if (de === vers) continue;
    db.liens_persos.push({ id: id(), gn_id: CHRONO, de, vers, type: types[i % types.length], description: descriptions[i % descriptions.length], reciproque: i % 4 !== 3, connu: i % 5 !== 4, created_at: maintenant() });
  }
  db.paiements = joueurs.slice(0, 7).map((u, i) => ({ gn_id: CHRONO, user_id: u, montant_du: 60, montant_paye: [60, 60, 30, 60, 0, 60, 20][i], moyen: ['Billetterie', 'Billetterie', 'Virement', 'Chèque', null, 'Billetterie', 'Espèces'][i], reference: i < 2 ? `HA-${1042 + i}` : null, note: i === 2 ? 'Le reste à régler sur place.' : null, maj_le: maintenant() }));
  // PAF solidaire : un don de 15 €, une place accordée, une demande en attente
  if (db.paiements.length > 4) {
    Object.assign(db.paiements[1], { montant_paye: 75 });
    Object.assign(db.paiements[3], { montant_du: 40, montant_paye: 40, solidaire_statut: 'accepte', solidaire_prix: 40 });
    Object.assign(db.paiements[4], { montant_du: null, solidaire_statut: 'demande' });
  }
  const villes = ['Nantes', 'Rennes', 'Angers', 'Nantes', 'Paris'];
  db.logistique = joueurs.slice(0, 6).map((u, i) => ({
    gn_id: CHRONO, user_id: u, arrivee: i % 2 ? 'Samedi 9 h' : 'Vendredi 19 h', depart: 'Dimanche 17 h', repas: chrono?.repas.slice(i % 2) || [],
    couchage: ['Tente (j\'apporte la mienne)', 'Couchage en dur sur place', 'Tente (j\'apporte la mienne)', 'Véhicule aménagé', 'Couchage en dur sur place', 'Je dors ailleurs'][i],
    covoit: i < 4 ? (i % 2 ? 'cherche' : 'propose') : null, covoit_ville: i < 4 ? villes[i] : null, covoit_places: i % 2 ? null : 3 - i, covoit_contact: i < 4 ? 'Discord : voir mon profil' : null, covoit_visible: i < 4, remarques: i === 1 ? 'J\'arrive en train à 8 h 40.' : null, updated_at: maintenant(),
    // lot T : jours et heures précis, aide au montage et au rangement
    arrivee_jour: chrono?.date_debut ? jourDecale(chrono.date_debut, i === 0 ? -1 : i % 2) : null, arrivee_heure: ['14:00', '09:00', '19:00', '09:30', '18:30', '10:00'][i],
    depart_jour: chrono?.date_fin ? jourDecale(chrono.date_fin, i === 2 ? 1 : 0) : null, depart_heure: ['17:00', '17:00', '12:00', '18:00', '17:00', '16:00'][i],
    aide_avant: i === 0 || i === 3, aide_apres: i === 2 || i === 3, aide_note: i === 3 ? 'Bricolage, permis remorque.' : null, rempli_le: maintenant(),
  }));
  db.logistique_reglages = [{ gn_id: CHRONO, reglages: {
    adresse: 'Lieu-dit La Brèche, 44000 Nantes (fictif)', accueil: 'Vendredi de 17 h à 21 h, samedi de 8 h 30 à 9 h 30.',
    acces: 'Parking dans le pré à l\'entrée. Gare la plus proche : Nantes, navette sur demande.', a_apporter: 'Duvet et oreiller\nLampe frontale\nCostume et accessoires\nGourde',
    capacites: { 'Couchage en dur sur place': 20 }, montage: 'Vendredi à partir de 10 h : décors, tentes, éclairage.', rangement: 'Dimanche de 14 h à 17 h.',
  } }];
  (db.participations || []).forEach((x) => { if (x.gn_id === CHRONO && joueurs.slice(0, 8).includes(x.user_id)) x.trombi_accord = true; });
  (db.participations || []).forEach((x) => { if (x.gn_id === 'gn-veille' && x.user_id === 'demo-alice') x.trombi_accord = true; });
  // droit à l'image : quelques réponses variées (les autres n'ont pas encore répondu = refus)
  (db.participations || []).forEach((x) => {
    const k = joueurs.indexOf(x.user_id);
    if (x.gn_id === CHRONO && k >= 0) Object.assign(x, { droit_image: ['oui', 'oui', 'interne', 'oui', 'non', 'oui', 'interne', 'oui', 'oui'][k] || null, droit_image_le: maintenant() });
    if (x.gn_id === 'gn-veille' && x.user_id === 'demo-alice') Object.assign(x, { droit_image: 'oui', droit_image_le: maintenant() });
  });
  (db.participations || []).forEach((x) => { if (x.droit_image === 'non') x.trombi_accord = false; });
  db.retours = [{ id: id(), gn_id: 'gn-veille', user_id: 'demo-alice', note: 5, anonyme: false, citation_ok: true, created_at: maintenant(), updated_at: maintenant(),
    reponses: { aime: 'Le meilleur dîner empoisonné de ma vie. Les révélations du deuxième acte m\'ont scotchée.', ameliorer: 'Un peu plus de lumière dans le grand salon.', revenir: 'Oui sans hésiter' } }];
}

// Formulaires d'exemple sur Chronophages : un ouvert avec quelques réponses, un anonyme, un brouillon
function formulairesDeDepart(db) {
  const chrono = db.gns.find((g) => g.id === CHRONO);
  if (!chrono) return;
  chrono.modules = { ...(chrono.modules || {}), formulaires: true };
  const f = (n, d) => ({ id: `form-${n}`, gn_id: CHRONO, pour: 'joueurs', cible_groupes: null, anonyme: false, echeance: null, intro: null, statut: 'ouvert', ouvert_le: maintenant(), created_at: `2026-01-0${n}T10:00:00.000Z`, ...d });
  db.formulaires = [
    f(1, { titre: 'Vos envies de jeu', intro: 'Pour écrire des intrigues qui vous plaisent. **Il n\'y a pas de mauvaise réponse.**', echeance: jourDecale(maintenant(), 21), questions: [
      { id: 'q1', type: 'choix', libelle: 'Quel rythme de jeu préférez-vous ?', options: ['Calme, du temps pour discuter', 'Un mélange des deux', 'Intense, toujours une urgence'], obligatoire: true },
      { id: 'q2', type: 'multiple', libelle: 'Qu\'aimeriez-vous vivre ?', options: ['Enquête', 'Combat', 'Diplomatie', 'Exploration'], autre: true },
      { id: 'q3', type: 'echelle', libelle: 'À quel point l\'horreur vous convient-elle ?', max: 5, min_texte: 'Pas du tout', max_texte: 'J\'adore' },
      { id: 'q4', type: 'section', libelle: 'Votre personnage' },
      { id: 'q5', type: 'long', libelle: 'Une scène que vous rêvez de jouer ?', aide: 'Quelques lignes suffisent.' },
    ] }),
    f(2, { titre: 'L\'ambiance entre joueurs', anonyme: true, questions: [{ id: 'q1', type: 'echelle', libelle: 'Vous sentez-vous bien accueilli dans le groupe ?', max: 5, obligatoire: true }, { id: 'q2', type: 'long', libelle: 'Un mot pour les orgas ?' }] }),
    f(3, { titre: 'Ateliers du samedi', statut: 'brouillon', ouvert_le: null, questions: [{ id: 'q1', type: 'liste', libelle: 'Votre atelier', options: ['Escrime', 'Cartographie', 'Chant'], obligatoire: true }, { id: 'q2', type: 'date', libelle: 'Date d\'arrivée possible' }, { id: 'q3', type: 'nombre', libelle: 'Combien d\'accessoires pouvez-vous prêter ?' }] }),
  ];
  const joueurs = db.participations.filter((p) => p.gn_id === CHRONO && p.role === 'joueur' && !p.liste_attente && p.user_id !== 'demo-alice').slice(0, 9).map((p) => p.user_id);
  const scenes = ['Un procès où tout le monde ment.', 'Une fuite à la lampe torche.', 'Des retrouvailles ratées.', 'Négocier avec l\'ennemi autour d\'un repas.'];
  const [q1, q2] = db.formulaires[0].questions;
  db.formulaire_reponses = joueurs.flatMap((u, i) => {
    const r = (n, reponses) => ({ formulaire_id: `form-${n}`, gn_id: CHRONO, user_id: u, reponses, repondu_le: maintenant(), maj_le: maintenant() });
    return [
      r(1, { q1: q1.options[[1, 0, 1, 2, 1, 2, 0, 1, 1][i]], q2: [q2.options[i % 4], ...(i % 3 ? [q2.options[(i + 1) % 4]] : ['Artisanat'])], q3: String([4, 2, 5, 3, 4, 1, 4, 5, 3][i]), ...(i < 4 ? { q5: scenes[i] } : {}) }),
      ...(i < 5 ? [r(2, { q1: String([5, 4, 5, 3, 4][i]), ...(i === 3 ? { q2: 'Un repas partagé avant le jeu aiderait.' } : {}) })] : []),
    ];
  });
}

function donneesDeDepart() {
  const db = donneesDeBase();
  const orgas = ['demo-mj', 'demo-mjplus', 'demo-mj2', 'demo-mj3'];
  db.users.push({ id: 'demo-mj2', email: 'nora@demo.fr', password: 'demo' }, { id: 'demo-mj3', email: 'hugo@demo.fr', password: 'demo' });
  db.profiles.push(
    { id: 'demo-mj2', email: 'nora@demo.fr', role: 'mj', prenom: 'Nora', nom: 'Petit', created_at: maintenant() },
    { id: 'demo-mj3', email: 'hugo@demo.fr', role: 'mj', prenom: 'Hugo', nom: 'Lambert', created_at: maintenant() },
  );
  const gen = cinquanteJoueurs(db.competences, orgas, 'demo-mjplus');
  Object.entries(gen).forEach(([k, v]) => { db[k] = (db[k] || []).concat(v); });
  versMultiGn(db);
  autresGn(db);
  demandesDeDepart(db);
  comptesInactifs(db);
  db.partenaires = partenairesDeDepart();
  db.gn_discord = [{ gn_id: db.gns?.[0]?.id, url: 'https://discord.gg/exemple', public: true }];
  db.lettres = [];
  // un compte sur trois a demandé la lettre d'infos de ForgeRôle
  db.profiles.forEach((p, i) => { if (i % 3 === 0) p.lettres_forge = true; });
  lotJ(db);
  lotL(db);
  lotPartenairesGn(db);
  formulairesDeDepart(db);
  return db;
}

// Supprime un compte et tout ce qui lui est lié (comme la cascade de la base)
function effacerCompte(db, uid) {
  const garder = (x) => x.joueur_id !== uid && x.user_id !== uid;
  db.users = db.users.filter((u) => u.id !== uid);
  db.profiles = db.profiles.filter((x) => x.id !== uid);
  ['participations', 'personnages', 'bg_fichiers', 'secrets_mj', 'taches_faites', 'fiches_pnj', 'relances', 'paiements', 'logistique', 'retours', 'dotations', 'dotations_remises', 'formulaire_reponses'].forEach((t) => { db[t] = (db[t] || []).filter(garder); });
  db.liens_persos = (db.liens_persos || []).filter((x) => x.de !== uid && x.vers !== uid);
  db.referents = (db.referents || []).filter((x) => x.joueur_id !== uid && x.mj_id !== uid);
}

// Deux anciens comptes sans connexion depuis longtemps, pour montrer les relances
function comptesInactifs(db) {
  const jours = (n) => new Date(Date.now() - n * 86400e3).toISOString();
  const auj = (n) => new Date(Date.now() + n * 86400e3).toISOString().slice(0, 10);
  [['demo-vieux1', 'hugo.ancien@demo.fr', 'Hugo', 'Ancien', 1100], ['demo-vieux2', 'ines.lointaine@demo.fr', 'Inès', 'Lointaine', 712]].forEach(([uid, email, prenom, nom, j]) => {
    db.users.push({ id: uid, email, password: 'demo', last_sign_in_at: jours(j) });
    db.profiles.push({ id: uid, email, role: 'joueur', prenom, nom, created_at: jours(j + 200) });
  });
  db.participations.push({ gn_id: 'gn-veille', user_id: 'demo-vieux1', role: 'joueur', created_at: jours(1290) });
  // Hugo a déjà reçu ses deux relances : il sera supprimé au prochain entretien
  db.relances = [{ user_id: 'demo-vieux1', relance1_le: jours(40), relance2_le: jours(8), suppression_prevue: auj(-1) }];
  db.courriels = [];
  // les profils d'exemple qui ont un régime ou des infos de santé ont donné leur accord
  db.profiles.forEach((p) => { if (p.sante || (p.regime && p.regime !== 'Aucun')) p.consentement_sante_le = p.created_at; });
}

// Réglages de ForgeRôle et deux demandes de contact d'exemple
function demandesDeDepart(db) {
  db.reglages = { don_url: 'https://www.helloasso.com/', don_texte: 'ForgeRôle est gratuit et sans publicité. Un don aide à payer l\'hébergement.' };
  const il_y_a = (h) => new Date(Date.now() - h * 3600e3).toISOString();
  db.demandes = [
    {
      id: 'dem-1', motif: 'creer_gn', nom: 'Camille Roux', email: 'camille.roux@exemple.fr', sujet: 'Ouvrir notre GN sur ForgeRôle',
      message: 'Bonjour, nous préparons un GN post-apo pour l\'été prochain et aimerions gérer les inscriptions avec ForgeRôle. Est-ce possible ?',
      details: { nom_gn: 'Cendres', asso: 'Les Veilleurs', dates: 'Août 2027', joueurs: '40', lieu: 'Ardèche' },
      statut: 'nouvelle', notes_internes: '', user_id: null, created_at: il_y_a(5), updated_at: il_y_a(5),
    },
    {
      id: 'dem-2', motif: 'partenariat', nom: 'Atelier Fer & Cuir', email: 'contact@fer-et-cuir.exemple', sujet: 'Costumes et accessoires',
      message: 'Nous fabriquons des costumes et accessoires de GN. Serait-il possible d\'apparaître parmi les partenaires ?',
      details: { structure: 'Atelier Fer & Cuir', site: 'https://fer-et-cuir.exemple' },
      statut: 'en_cours', notes_internes: 'À recontacter quand l\'annuaire des partenaires existera.', user_id: null, created_at: il_y_a(50), updated_at: il_y_a(30),
    },
  ];
  db.demandes.push(
    {
      id: 'dem-3', motif: 'question', nom: 'Alice Martin', email: 'alice@demo.fr', sujet: 'Costume d\'herboriste',
      message: 'Bonjour ! Pour Dame Ysolde, est-ce qu\'un tablier en cuir et une besace suffisent, ou faut-il une cape ?',
      details: {}, statut: 'nouvelle', notes_internes: '', user_id: 'demo-alice', gn_id: 'gn-brumes', created_at: il_y_a(20), updated_at: il_y_a(20),
    },
    {
      id: 'dem-4', motif: 'technique', nom: 'Alice Martin', email: 'alice@demo.fr', sujet: 'Photo de profil',
      message: 'Ma photo de profil apparaît tournée sur le côté. Est-ce normal ?',
      details: {}, statut: 'en_cours', notes_internes: '', user_id: 'demo-alice', gn_id: null, created_at: il_y_a(70), updated_at: il_y_a(60),
    },
  );
  db.demande_messages = [
    { id: 'dm-2', demande_id: 'dem-4', auteur: 'demo-admin', de_la_forge: true, texte: 'Merci ! Nous regardons. Depuis quel appareil l\'avez-vous envoyée ?', created_at: il_y_a(60) },
    { id: 'dm-1', demande_id: 'dem-2', auteur: 'demo-admin', de_la_forge: true, texte: 'Merci pour votre message ! Nous préparons un espace partenaires, nous revenons vers vous dès qu\'il est prêt.', created_at: il_y_a(30) },
  ];
  // lien secret de suivi (envoyé par e-mail en mode réel) : contact.html?suivi=suivi-dem-2 par exemple
  db.demandes.forEach((d) => { d.jeton = `suivi-${d.id}`; });
  db.courriels = [];
}

function courrielMessage(db, d, deLaForge, texte) {
  const equipe = d.gn_id ? `Les orgas de ${db.gns.find((g) => g.id === d.gn_id)?.nom}` : 'L\'équipe de ForgeRôle';
  if (deLaForge) {
    ajouterCourriel(db, { userId: d.user_id, a: d.email, sujet: `Réponse à votre demande : ${d.sujet || d.message.slice(0, 60)}`, motif: 'reponse_demande',
      lien: lienDemande(db, d, false), bouton: 'Répondre sur ForgeRôle',
      corps: `Bonjour ${d.nom},\n\n${equipe} vous a répondu :\n\n${texte}\n\nPour répondre, utilisez le bouton ci-dessous : les réponses à cet e-mail ne sont pas lues.` });
  } else {
    prevenirEquipe(db, d, `Nouveau message : ${d.sujet || d.message.slice(0, 60)}`, `${d.nom} a répondu :\n\n${texte}`);
  }
}

// File d'e-mails : en démo, rien ne part ; le super admin les voit dans « Réglages du site »
function ajouterCourriel(db, { userId = null, a, sujet, corps, motif, lien = null, bouton = null }) {
  if (!a) return;
  db.courriels = (db.courriels || []).concat({
    id: Date.now() + Math.random(), user_id: userId, destinataire: a, sujet, corps, motif, lien, bouton,
    created_at: new Date().toISOString(), envoye_le: null, essais: 0, erreur: null,
  });
}
function lienDemande(db, d, coteEquipe) {
  const slug = db.gns.find((g) => g.id === d.gn_id)?.slug;
  if (coteEquipe) return d.gn_id ? `espace.html?gn=${slug}#questions-orga/${d.id}` : `espace.html#demandes/${d.id}`;
  if (!d.user_id) return `contact.html?suivi=${d.jeton}`;
  return d.gn_id ? `espace.html?gn=${slug}#questions/${d.id}` : `espace.html#mes-demandes/${d.id}`;
}
function prevenirEquipe(db, d, sujet, corps) {
  const ids = d.gn_id
    ? db.participations.filter((x) => x.gn_id === d.gn_id && (x.role === 'mjplus' || (x.role === 'mj' && x.droits?.questions))).map((x) => x.user_id)
    : db.profiles.filter((p) => p.super_admin).map((p) => p.id);
  ids.forEach((uid) => ajouterCourriel(db, { userId: uid, a: db.users.find((u) => u.id === uid)?.email, sujet, corps, motif: 'equipe_demande', lien: lienDemande(db, d, true), bouton: 'Voir sur ForgeRôle' }));
}

function donneesDeBase() {
  const comps = competencesDeDepart();
  const admin = 'demo-admin', mjplus = 'demo-mjplus', mj = 'demo-mj', alice = 'demo-alice', bastien = 'demo-bastien', chloe = 'demo-chloe';
  return {
    evenement: {
      id: 1,
      nom: 'Chronophages',
      sous_titre: 'GN SF temporelle et post-apo',
      date_debut: dansNJours(120),
      date_fin: dansNJours(122),
      lieu: 'Lieu à confirmer',
      presentation: 'Le temps est en train d\'être dévoré. Des créatures appelées Chronophages rongent la chronologie comme des mites rongent un tissu : elles peuvent frapper une personne aujourd\'hui et, à travers elle, effacer un ancêtre dans le passé ou un descendant dans le futur.\n\nRéfugiés dans une zone de non-temps, vous partirez en instance à différentes époques pour traquer les anomalies temporelles et réparer le temps. Mais modifier la chronologie a un prix : chacun possède un nombre caché d\'années de vie…\n\nCe texte est un exemple : les ORGA peuvent le modifier depuis l\'espace ORGA, page « Infos du GN ».',
      points_competences: 10,
      infos_pratiques: 'Arrivée la veille du jeu à partir de 16 h.\nRepas fournis pendant tout le jeu.\nPrévoir un costume, un sac de couchage et une lampe.',
    },
    archetypes: [
      { id: GUIDE, nom: 'Guide', description: 'Capte des fragments du passé ou du futur. Chaque vision coûte des années de vie.' },
      { id: GENEA, nom: 'Généalogue', description: 'Reconstitue les lignées pour savoir de quels ancêtres dépend l\'existence de chacun.' },
    ],
    competences: comps,
    users: [
      { id: admin, email: 'admin@demo.fr', password: 'demo', last_sign_in_at: maintenant() },
      { id: mjplus, email: 'mjplus@demo.fr', password: 'demo' },
      { id: mj, email: 'mj@demo.fr', password: 'demo' },
      { id: alice, email: 'alice@demo.fr', password: 'demo' },
      { id: bastien, email: 'bastien@demo.fr', password: 'demo' },
      { id: chloe, email: 'chloe@demo.fr', password: 'demo' },
    ],
    profiles: [
      { id: admin, email: 'admin@demo.fr', role: 'admin', prenom: 'Morgane', nom: 'Jardin', created_at: maintenant() },
      { id: mjplus, email: 'mjplus@demo.fr', role: 'mjplus', prenom: 'Théo', nom: 'Brunel', created_at: maintenant() },
      { id: mj, email: 'mj@demo.fr', role: 'mj', prenom: 'Léa', nom: 'Dumas', created_at: maintenant() },
      {
        id: alice, email: 'alice@demo.fr', role: 'joueur', prenom: 'Alice', nom: 'Martin',
        date_naissance: '1995-04-12', telephone: '06 12 34 56 78', discord: 'iris_vss', urgence_nom: 'Paul Martin (frère)',
        urgence_telephone: '06 98 76 54 32', regime: 'Végétarien', sante: '', remarques: '', created_at: maintenant(),
        inscription_valide_le: maintenant(), inscription_valide_par: mjplus,
      },
      {
        id: bastien, email: 'bastien@demo.fr', role: 'joueur', prenom: 'Bastien', nom: 'Leroy',
        date_naissance: '2001-09-30', telephone: '07 11 22 33 44', urgence_nom: 'Sophie Leroy (mère)',
        urgence_telephone: '07 55 66 77 88', regime: 'Aucun', sante: 'Allergie aux noix', remarques: '', created_at: maintenant(),
      },
      { id: chloe, email: 'chloe@demo.fr', role: 'joueur', prenom: 'Chloé', nom: '', created_at: maintenant() },
    ],
    personnages: [
      {
        id: id(), joueur_id: alice, nom: 'Iris Vasseur', archetype_id: GUIDE, age: 34,
        concept: 'Ancienne archiviste qui entrevoit des fragments du futur, au prix de ses années.',
        ancre: 'Une montre à gousset arrêtée sur 4 h 17',
        description: 'Iris s\'est réveillée dans le non-temps sans souvenir de son arrivée...',
        competences: [cid('Vision du passé'), cid('Regard fixe'), cid('Fouille d\'anomalie'), cid('Survie en milieu instable')], statut: 'valide', commentaire_mj: 'Super perso, on te prépare un BG aux petits oignons !',
        valide_referent_le: maintenant(), valide_referent_par: mj, valide_mjplus_le: maintenant(), valide_mjplus_par: mjplus, updated_at: maintenant(),
      },
      {
        id: id(), joueur_id: bastien, nom: 'Malo Kerbrat', archetype_id: GENEA, age: 51, vivant: false,
        concept: 'Reconstitue les lignées pour savoir qui protéger… ou qui effacer.', ancre: 'Un carnet de famille annoté', description: '', competences: [cid('Lecture de lignée'), cid('Premiers secours')], statut: 'soumis', commentaire_mj: null, updated_at: maintenant(),
      },
    ],
    bg_fichiers: [
      {
        id: id(), joueur_id: alice, nom: 'BG - Iris Vasseur.txt', created_at: maintenant(),
        valide_referent_le: maintenant(), valide_referent_par: mj, valide_mjplus_le: maintenant(), valide_mjplus_par: mjplus,
        url: fichierTexte('BG d\'Iris Vasseur\n\n(Fichier d\'exemple du mode démo.)'),
      },
    ],
    annonces: [
      {
        id: id(), titre: 'Les inscriptions sont ouvertes !', created_at: maintenant(),
        contenu: 'Bienvenue à toutes et à tous. Pensez à remplir votre profil, à créer votre personnage et à choisir votre ancre temporelle avant la fin du mois.',
      },
    ],
    mj_fichiers: [
      {
        id: id(), categorie: 'Lore', titre: 'Origine des Chronophages', description: 'La vérité cachée sur plusieurs opus (ne pas diffuser !).',
        nom: 'chronologie.txt', auteur: 'Morgane Jardin', created_at: maintenant(),
        url: fichierTexte('Origine des Chronophages\n\n(Fichier d\'exemple du mode démo.)'),
      },
    ],
    taches: [
      { id: 'tache-1', ordre: 1, titre: 'Compléter mon profil', verification: 'profil_complet', description: 'Nom, téléphone, contact d\'urgence…', echeance: dansNJours(14) },
      { id: 'tache-2', ordre: 2, titre: 'Faire valider mon inscription', verification: 'inscription_validee', description: 'Un ORGA+ vérifie vos informations.', echeance: dansNJours(21) },
      { id: 'tache-3', ordre: 3, titre: 'Créer ma fiche et l\'envoyer aux ORGA', verification: 'fiche_envoyee', description: 'Choisissez vos compétences puis cliquez sur « Envoyer aux ORGA ».', echeance: dansNJours(5) },
      { id: 'tache-4', ordre: 4, titre: 'Obtenir la validation de ma fiche', verification: 'fiche_validee', description: 'Votre ORGA référent puis un ORGA+ valident la fiche.', echeance: dansNJours(45) },
      { id: 'tache-5', ordre: 5, titre: 'Recevoir mon BG', verification: 'bg_recu', description: 'Les ORGA le déposent dans « Mon BG ».', echeance: dansNJours(75) },
      { id: 'tache-6', ordre: 6, titre: 'Apporter mon ancre temporelle', verification: 'manuelle', description: 'Préparez l\'objet réel qui représente votre ancre et prévoyez de le protéger.', echeance: dansNJours(110) },
    ],
    taches_faites: [],
    equipe: [
      { id: 'eq-1', ordre: 1, nom: 'Morgane Jardin', role_orga: 'Coordination générale', bio: 'Organise des GN depuis dix ans. Garde le planning et la boussole du projet.', photo_url: null },
      { id: 'eq-2', ordre: 2, nom: 'Théo Brunel', role_orga: 'Scénario et lore', bio: 'Écrit la trame des Chronophages et la vérité sur leur origine… que vous ne connaîtrez pas tout de suite.', photo_url: null },
      { id: 'eq-3', ordre: 3, nom: 'Léa Dumas', role_orga: 'Suivi des joueurs', bio: 'ORGA référente : votre interlocutrice pour votre personnage et votre BG.', photo_url: null },
    ],
    referents: [
      { joueur_id: alice, mj_id: mj },
      { joueur_id: bastien, mj_id: mj },
      { joueur_id: chloe, mj_id: mjplus },
    ],
    secrets_mj: [
      { joueur_id: alice, annees_vie: 42, traits_secrets: '', notes: 'Vision du futur prévue samedi soir.' },
      { joueur_id: bastien, annees_vie: 17, traits_secrets: 'Est lui-même une anomalie temporelle.', notes: '' },
    ],
    documents: [
      {
        id: id(), titre: 'Règles du jeu', description: 'Les règles de base, à lire avant le jeu.',
        nom: 'regles.txt', created_at: maintenant(),
        url: fichierTexte('Règles du jeu\n\n(Fichier d\'exemple du mode démo.)'),
      },
    ],
  };
}

// Annuaire des partenaires d'exemple (fictifs) ; deux ont un encart payé
function partenairesDeDepart() {
  const dans = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const p = (nom, categorie, ville, accroche, description, site_url, encart = null) => ({
    id: id(), nom, categorie, ville, accroche, description, site_url, logo_url: null, encart_jusqu_au: encart, actif: true, created_at: maintenant(),
  });
  return [
    p('Atelier Fer & Cuir', 'artisan', 'Lyon', 'Armures et accessoires en cuir, sur mesure', 'Ceintures, bracelets, sacoches et pièces d\'armure façonnées à la main pour vos personnages, du médiéval au post-apo.', 'https://fer-et-cuir.exemple', dans(200)),
    p('Les Fils de Brume', 'costumier', 'Nantes', 'Costumes de GN et location', 'Création et location de costumes pour joueurs et PNJ, retouches et conseils avant le jeu.', 'https://fils-de-brume.exemple', dans(20)),
    p('Domaine des Trois Chênes', 'lieu', 'Ardèche', 'Château et forêt pour GN jusqu\'à 120 joueurs', 'Bâtiments médiévaux, 40 hectares de bois, couchage en dur et cuisine collective.', 'https://trois-chenes.exemple'),
    p('La Taverne du Rôliste', 'boutique', 'Lille', 'Boutique de jeux, latex et accessoires', 'Armes en mousse, maquillage, dés et matériel de GN, avec un coin conseils.', 'https://taverne-roliste.exemple'),
    p('Fédération des GN de l\'Ouest', 'association', 'Rennes', 'Réseau d\'associations de GN', 'Mutualisation de matériel, formations à la sécurité et agenda partagé des GN de la région.', null),
  ];
}

// Vitrines (lot L) : adresses des pages, gérants d'exemple, un brouillon soumis, une asso qui crée ses GN
function slugDe(nom, pris) {
  const base = nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'vitrine';
  let essai = base;
  for (let n = 2; pris.has(essai); n++) essai = `${base}-${n}`;
  pris.add(essai);
  return essai;
}
function lotL(db) {
  db.lotl = true;
  db.partenaires ||= [];
  const pris = new Set(db.partenaires.map((p) => p.slug).filter(Boolean));
  db.partenaires.forEach((p) => {
    p.slug ||= slugDe(p.nom, pris);
    p.genre ||= p.categorie === 'association' ? 'association' : 'partenaire';
    p.contenu ||= {};
  });
  db.vitrine_gerants ||= [];
  db.vitrine_brouillons ||= [];
  const dans = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const atelier = db.partenaires.find((p) => p.nom === 'Atelier Fer & Cuir');
  if (atelier && db.profiles.some((p) => p.id === 'demo-alice')) {
    atelier.contenu = { zone: 'Auvergne-Rhône-Alpes, envoi partout en France' };
    db.vitrine_gerants.push({ vitrine_id: atelier.id, user_id: 'demo-alice', created_at: maintenant() });
    const { id: _i, slug, genre, actif, encart_jusqu_au, created_at, peut_creer_gn, ...publie } = atelier;
    db.vitrine_brouillons.push({
      vitrine_id: atelier.id, statut: 'soumis', soumis_le: maintenant(), soumis_par: 'demo-alice', updated_at: maintenant(),
      donnees: {
        ...publie, accroche: 'Armures, sacoches et accessoires en cuir, sur mesure depuis 2012',
        contenu: {
          zone: 'Auvergne-Rhône-Alpes, envoi partout en France',
          liens: [{ libelle: 'Instagram', url: 'https://instagram.com/exemple' }],
          evenements: [
            { titre: 'Fête médiévale de Pérouges', type: 'fete', date_debut: dans(120), date_fin: dans(121), lieu: 'Pérouges (01)' },
            { titre: 'Les Brumes d\'Arvel', type: 'gn', date_debut: dans(60), lieu: 'Stand sur le camp', description: 'Réparations et retouches pendant le jeu.' },
          ],
        },
      },
    });
  }
  const fede = db.partenaires.find((p) => p.genre === 'association');
  if (fede && db.profiles.some((p) => p.id === 'demo-mjplus')) {
    fede.peut_creer_gn = true;
    fede.contenu = {
      zone: 'Bretagne et Pays de la Loire',
      bureau: [{ nom: 'Théo Brunel', role: 'Président' }, { nom: 'Léa Dumas', role: 'Secrétaire' }],
      email_contact: 'contact@fede-ouest.exemple', adhesion_url: 'https://www.helloasso.com/exemple',
      evenements: [{ titre: 'Week-end formation sécurité', type: 'autre', date_debut: dans(45), lieu: 'Rennes' }],
    };
    db.vitrine_gerants.push({ vitrine_id: fede.id, user_id: 'demo-mjplus', created_at: maintenant() });
    (db.gns || []).filter((g) => g.id === 'gn-brumes' || g.id === 'gn-veille').forEach((g) => { g.association_id = fede.id; });
  }
}

// Partenaires présents sur un GN : l'Atelier tient un stand aux Brumes d'Arvel, les Fils de Brume attendent la réponse de l'orga
function lotPartenairesGn(db) {
  db.lotpp = true;
  db.gn_partenaires ||= [];
  const brumes = (db.gns || []).find((g) => g.id === BRUMES);
  const atelier = (db.partenaires || []).find((p) => p.nom === 'Atelier Fer & Cuir');
  const fils = (db.partenaires || []).find((p) => p.nom === 'Les Fils de Brume');
  if (!brumes || !atelier || !fils) return;
  brumes.modules = { ...(brumes.modules || {}), partenaires: true };
  db.gn_partenaires.push(
    { gn_id: BRUMES, partenaire_id: atelier.id, statut: 'accepte', presence: 'Stand de forge et de cuir sur le camp, réparations pendant le jeu', message: null, emplacement: 'À côté de la taverne', logistique: { arrivee_jour: brumes.date_debut, arrivee_heure: '14:00', depart_jour: brumes.date_fin || brumes.date_debut, depart_heure: '18:00', electricite: true, repas: true, couchage: false, besoins: '2 personnes. Un emplacement de 3 x 3 m pour notre barnum.' }, demande_par: 'demo-alice', decide_par: 'demo-mj', decide_le: maintenant(), created_at: maintenant(), updated_at: maintenant() },
    { gn_id: BRUMES, partenaire_id: fils.id, statut: 'demande', presence: 'Location de costumes pour les PNJ', message: 'Bonjour ! Nous pouvons habiller vos PNJ et faire des retouches sur place.', demande_par: null, created_at: maintenant(), updated_at: maintenant() },
  );
}

function lireDb() {
  try {
    const brut = localStorage.getItem(CLE_DB);
    if (brut) {
      const db = JSON.parse(brut);
      // démo commencée avant l'annuaire des partenaires : on l'ajoute sans rien effacer
      // démo commencée avant les outils des orgas (lot J)
      if (!db.lotj) {
        lotJ(db);
        localStorage.setItem(CLE_DB, JSON.stringify(db));
      }
      if (!db.partenaires) {
        db.partenaires = partenairesDeDepart();
        db.gn_discord = [{ gn_id: db.gns?.[0]?.id, url: 'https://discord.gg/exemple', public: true }];
        localStorage.setItem(CLE_DB, JSON.stringify(db));
      }
      // démo commencée avant les vitrines (lot L)
      if (!db.lotl) {
        lotL(db);
        localStorage.setItem(CLE_DB, JSON.stringify(db));
      }
      if (!db.lotpp) {
        lotPartenairesGn(db);
        localStorage.setItem(CLE_DB, JSON.stringify(db));
      }
      return db;
    }
  } catch (e) { /* données abîmées : on repart de zéro */ }
  const db = donneesDeDepart();
  ecrireDb(db);
  return db;
}

// Journal des actions des orgas (comme le déclencheur de la vraie base) : on compare
// l'ancienne et la nouvelle version de chaque table et on note ce qu'un ORGA ou le super admin a changé
const TABLES_JOURNAL = ['participations', 'personnages', 'bg_fichiers', 'secrets_mj', 'referents', 'annonces',
  'documents', 'mj_fichiers', 'competences', 'archetypes', 'taches', 'equipe', 'gns', 'fiches_pnj', 'formulaires'];
function journaliser(avant, db) {
  const uid = localStorage.getItem(CLE_SESSION);
  if (!uid || !avant) return;
  const sa = !!db.profiles.find((p) => p.id === uid)?.super_admin;
  const estOrga = (g) => sa || db.participations.some((x) => x.gn_id === g && x.user_id === uid && ['mj', 'mjplus'].includes(x.role));
  const egal = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  db.journal = db.journal || [];
  TABLES_JOURNAL.forEach((t) => {
    const cle = (x) => (t === 'gns' ? x.id : [x.gn_id, x.id || '', x.joueur_id || '', x.mj_id || '', x.user_id || ''].join('|'));
    const anciens = new Map((avant[t] || []).map((x) => [cle(x), x]));
    const nouveaux = new Map((db[t] || []).map((x) => [cle(x), x]));
    const noter = (operation, x, champs = null) => {
      const g = t === 'gns' ? x.id : x.gn_id;
      if (!g || !db.gns.some((y) => y.id === g) || !estOrga(g)) return;
      db.journal.push({ id: id(), gn_id: g, auteur: uid, table_nom: t, operation, cible: x.joueur_id || x.user_id || null, champs, created_at: maintenant() });
    };
    nouveaux.forEach((x, k) => {
      const o = anciens.get(k);
      if (!o) { noter('INSERT', x); return; }
      const champs = [...new Set([...Object.keys(x), ...Object.keys(o)])].filter((c) => c !== 'updated_at' && !egal(x[c], o[c])).sort();
      if (champs.length) noter('UPDATE', x, champs);
    });
    anciens.forEach((x, k) => { if (!nouveaux.has(k)) noter('DELETE', x); });
  });
  if (db.journal.length > 500) db.journal = db.journal.slice(-500); // la démo a peu de place
}

function ecrireDb(db) {
  try {
    const brut = localStorage.getItem(CLE_DB);
    if (brut) journaliser(JSON.parse(brut), db);
    localStorage.setItem(CLE_DB, JSON.stringify(db));
  } catch (e) {
    throw new Error('Le navigateur n\'a plus de place pour la démo. Utilisez un fichier plus petit.');
  }
}

function lireFichier(file) {
  if (file.size > TAILLE_MAX) {
    return Promise.reject(new Error('En mode démo, les fichiers sont limités à 1,5 Mo.'));
  }
  return new Promise((ok, ko) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = () => ko(new Error('Impossible de lire le fichier.'));
    r.readAsDataURL(file);
  });
}

// Âge (en années révolues) à une date donnée (aujourd'hui si vide)
function ageA(naissance, date) {
  const n = new Date(naissance), d = date ? new Date(date) : new Date();
  return d.getFullYear() - n.getFullYear() - (d.getMonth() < n.getMonth() || (d.getMonth() === n.getMonth() && d.getDate() < n.getDate()) ? 1 : 0);
}

const copie = (x) => (x == null ? x : JSON.parse(JSON.stringify(x)));
// Version en cours de la charte d'un GN (lot N), null s'il n'en a pas
const versionCharte = (db, g) => (db.chartes || []).filter((c) => c.gn_id === g).reduce((m, c) => Math.max(m, c.version), 0) || null;

// Droit à l'image (lot M) et photos signalées de la page souvenir (masquées tant qu'un ORGA+ n'a pas tranché)
const DROITS_IMAGE = ['oui', 'interne', 'non'];
function masquerSignales(db, g) {
  if (!g?.souvenir) return;
  const enAttente = (type, cible) => (db.signalements_photos || []).some((s) => s.gn_id === g.id && s.statut === 'nouveau' && s.type === type && s.cible === cible);
  g.souvenir.photos = (g.souvenir.photos || []).map((p) => ({ ...p, masquee: enAttente('photo', p.chemin) }));
  g.souvenir.liens = (g.souvenir.liens || []).map((l) => ({ libelle: (l.libelle || '').trim().slice(0, 100) || 'Photos du GN', url: l.url, masquee: enAttente('lien', l.url) }));
}

// Qui reçoit une lettre d'infos (comme envoyer_lettre dans la vraie base)
function destinatairesLettre(db, g, cible) {
  return db.profiles.filter((p) => {
    if (!p.email || p.email.endsWith('.invalid')) return false;
    if (!g) return cible === 'tous' || !!p.lettres_forge;
    if (p.lettres_gn === false) return false;
    const x = (db.participations || []).find((y) => y.gn_id === g && y.user_id === p.id);
    if (!x) return false;
    return { tous: true, joueurs: x.role === 'joueur' && !x.liste_attente, pnj: x.role === 'pnj' && !x.liste_attente, attente: !!x.liste_attente, orgas: ['mj', 'mjplus'].includes(x.role) }[cible] || false;
  });
}

// Lot O : quitter son groupe d'amis dans un GN (le groupe vide disparaît)
function demoQuitterTablee(db, g, uid) {
  const m = (db.tablee_membres || []).find((x) => x.gn_id === g && x.user_id === uid);
  if (!m) return;
  db.tablee_membres = db.tablee_membres.filter((x) => x !== m);
  if (!db.tablee_membres.some((x) => x.tablee_id === m.tablee_id)) db.tablees = (db.tablees || []).filter((x) => x.id !== m.tablee_id);
}

export function create() {
  // GN courant : choisi après la connexion, gardé dans le navigateur
  let gn = localStorage.getItem(CLE_GN);
  const G = () => {
    if (!gn) throw new Error('Aucun GN choisi.');
    return gn;
  };
  const duGn = (x) => x.gn_id === gn;
  // Prénom et nom à montrer : les vrais pour les orgas, sinon le pseudo de ceux qui ont choisi de l'afficher
  const nomMontre = (p, reel = false) => (!reel && p?.afficher_pseudo && p.pseudo ? { prenom: p.pseudo, nom: null } : { prenom: p?.prenom, nom: p?.nom });
  const nomMontreTexte = (p, reel) => { const n = nomMontre(p, reel); return `${n.prenom || ''} ${n.nom || ''}`.trim(); };
  const orgaDe = (db, g = G()) => !!moiBrut()?.super_admin || ORGA.includes(participation(db, moiBrut()?.id, g)?.role);
  const moiBrut = () => {
    const uid = localStorage.getItem(CLE_SESSION);
    return uid ? lireDb().profiles.find((p) => p.id === uid) : null;
  };
  // un GN désactivé n'est plus accessible à ses membres (seul le super admin y entre encore)
  const participation = (db, uid, g = gn) => (db.gns?.find((x) => x.id === g)?.desactive_le ? null
    : (db.participations || []).find((x) => x.gn_id === g && x.user_id === uid));
  // Rôle de quelqu'un dans le GN courant (« admin » pour le super admin, null s'il n'y participe pas)
  const roleDe = (db, p, g = gn) => (p.super_admin ? 'admin' : participation(db, p.id, g)?.role || null);
  const avecGn = (db, p) => {
    const part = participation(db, p.id);
    return {
      ...p, role: roleDe(db, p), inscription_valide_le: part?.inscription_valide_le || null, inscription_valide_par: part?.inscription_valide_par || null,
      liste_attente: !!part?.liste_attente, remarques_gn: part?.remarques_gn || '', inscrit_le: part?.created_at || null, droits: part?.droits || {}, trombi_accord: !!part?.trombi_accord,
      droit_image: part?.droit_image || null, droit_image_le: part?.droit_image_le || null,
    };
  };
  const moi = () => {
    const p = moiBrut();
    return p ? avecGn(lireDb(), p) : null;
  };
  const NIVEAU = { joueur: 0, pnj: 0, mj: 1, mjplus: 2, admin: 3 };
  const ORGA = ['mj', 'mjplus'];
  const niveau = () => NIVEAU[moi()?.role] ?? -1;
  const exigerMembre = () => {
    if (niveau() < 0) throw new Error('Vous ne participez pas à ce GN.');
  };
  const exigerMj = () => {
    if (niveau() < 1) throw new Error('Réservé aux ORGA.');
  };
  const exigerMjPlus = () => {
    if (niveau() < 2) throw new Error('Réservé aux ORGA+.');
  };
  // Un abonnement avec encart fixe la fin de l'encart du partenaire (comme le déclencheur en base)
  function synchroniserEncart(db, v, ancien) {
    const p = (db.partenaires || []).find((x) => x.id === v);
    if (!p) return;
    const fins = (db.abonnements || []).filter((a) => a.vitrine_id === v && a.encart).map((a) => a.fin).sort();
    if (fins.length) p.encart_jusqu_au = fins[fins.length - 1];
    else if (ancien?.encart && p.encart_jusqu_au === ancien.fin) p.encart_jusqu_au = null;
  }
  // super admin, indépendamment du GN ouvert
  const gereVitrine = (db, v) => !!(db.vitrine_gerants || []).some((x) => x.vitrine_id === v && x.user_id === moiBrut()?.id);
  const estOrgaPlus = (db, g) => { const p = moiBrut(); return !!p && ['mjplus', 'admin'].includes(roleDe(db, p, g)); };
  // demande d'un partenaire (de = 'partenaire') ou invitation d'un ORGA+ (de = 'orga'), comme demander_presence / inviter_partenaire
  const lienPartenaire = (g, v, presence, message, de) => {
    const db = lireDb();
    const gn = db.gns.find((x) => x.id === g);
    const p = (db.partenaires || []).find((x) => x.id === v);
    if (de === 'partenaire' && !gereVitrine(db, v)) throw new Error('Vous ne gérez pas cette vitrine');
    if (de === 'orga' && !estOrgaPlus(db, g)) throw new Error('Réservé aux ORGA+ du GN');
    if (!p?.actif || !p.slug) throw new Error('Partenaire introuvable ou masqué de l\'annuaire');
    const auj = new Date().toISOString().slice(0, 10);
    if (!gn || gn.statut !== 'publie' || gn.desactive_le || !gn.modules?.partenaires || (gn.date_fin || gn.date_debut || auj) < auj) {
      throw new Error(de === 'orga' ? 'Activez le module « Partenaires présents » d\'un GN publié et pas encore passé' : 'Ce GN n\'accueille pas de partenaires sur ForgeRôle (ou il est passé)');
    }
    if (gn.association_id === v) throw new Error('Cette association organise déjà le GN');
    presence = (presence || '').trim().slice(0, 200) || null;
    message = (message || '').trim().slice(0, 1000) || null;
    db.gn_partenaires ||= [];
    let l = db.gn_partenaires.find((x) => x.gn_id === g && x.partenaire_id === v);
    const attendu = de === 'orga' ? 'demande' : 'invite';
    if (!l || (de === 'orga' && l.statut === 'refuse')) {
      if (l) db.gn_partenaires = db.gn_partenaires.filter((x) => x !== l);
      l = { gn_id: g, partenaire_id: v, statut: de === 'orga' ? 'invite' : 'demande', presence, message, demande_par: moiBrut().id, created_at: maintenant(), updated_at: maintenant() };
      db.gn_partenaires.push(l);
    } else if (l.statut === 'refuse') {
      throw new Error('L\'équipe orga a refusé votre présence sur ce GN');
    } else if (l.statut === attendu) {
      Object.assign(l, { statut: 'accepte', presence: presence || l.presence, decide_par: moiBrut().id, decide_le: maintenant(), updated_at: maintenant() });
    } else {
      Object.assign(l, { presence: presence || l.presence, message: message || l.message, updated_at: maintenant() });
    }
    ecrireDb(db);
    return l.statut;
  };
  const avecImagesVitrine = (v) => (v ? { ...v, logo_chemin: v.logo_chemin || v.logo_url || null, logo_url: v.logo_chemin || v.logo_url || null, banniere_url: v.banniere_chemin || null, photos_urls: (v.contenu?.photos || []).map((c) => ({ chemin: c, url: c })) } : v);
  const exigerSuperAdmin = () => {
    if (!moiBrut()?.super_admin) throw new Error('Réservé à l’admin ForgeRôle.');
  };
  // Lot N : qui lit les signalements bien-être du GN courant (ses référents ; sans référent, ses ORGA+)
  const traiteBienetre = (db) => {
    const uid = moiBrut()?.id;
    const refs = (db.referents_bienetre || []).filter(duGn);
    return refs.length ? refs.some((r) => r.user_id === uid) : participation(db, uid)?.role === 'mjplus';
  };
  const messagesSignalement = (db, sid, pourAuteur) => (db.signalement_messages || []).filter((m) => m.signalement_id === sid).map((m) => {
    const a = db.profiles.find((y) => y.id === m.auteur) || {};
    return { ...copie(m), auteur: pourAuteur ? (m.du_referent ? nomMontre(a).prenom || 'Référent' : 'Vous') : `${a.prenom || ''} ${a.nom || ''}`.trim() };
  });
  // Demandes : le super admin traite celles de ForgeRôle, les orgas chargés des questions celles de leur GN
  const traiteDemande = (x) => (x?.gn_id ? (x.gn_id === gn && aDroit('questions')) || !!moiBrut()?.super_admin : !!moiBrut()?.super_admin);
  const exigerTraiterDemande = (demandeId) => {
    if (!traiteDemande(lireDb().demandes?.find((y) => y.id === demandeId))) throw new Error('Accès refusé.');
  };
  const exigerVoirDemande = (demandeId) => {
    const x = lireDb().demandes?.find((y) => y.id === demandeId);
    if (!x || (x.user_id !== moiBrut()?.id && !traiteDemande(x))) throw new Error('Accès refusé.');
  };
  const exigerAdmin = () => {
    if (niveau() < 3) throw new Error('Réservé à l’admin ForgeRôle.');
  };
  // Responsabilités données par l'ORGA+ à un ORGA (les ORGA+ les ont toutes)
  const aDroit = (d) => niveau() >= 2 || (moi()?.role === 'mj' && !!participation(lireDb(), moi().id)?.droits?.[d]);
  const exigerDroit = (d) => {
    if (!aDroit(d)) throw new Error('Votre ORGA+ ne vous a pas confié cette responsabilité.');
  };
  const participe = (uid) => !!participation(lireDb(), uid);
  const estReferent = (jid) => (lireDb().referents || []).some((r) => duGn(r) && r.joueur_id === jid && r.mj_id === moi()?.id);
  // Comme dans la vraie base : un ORGA ne gère que les joueurs dont il est référent, un ORGA+ gère tout le GN
  const peutGerer = (jid) => niveau() >= 2 || (niveau() >= 1 && (estReferent(jid) || aDroit('tous_joueurs')));
  const exigerGerer = (jid) => {
    if (!peutGerer(jid)) throw new Error('Vous n\'êtes pas ORGA référent de ce joueur.');
    if (!participe(jid)) throw new Error('Cette personne ne participe pas à ce GN.');
  };
  // types : « referent », « mjplus » ou les deux ; en validation simple, une seule vaut pour les deux
  const appliquerValidation = (obj, types, oui) => {
    const voulus = types.split(',');
    if (!oui) exigerGerer(obj.joueur_id);
    if (oui && voulus.includes('referent') && !estReferent(obj.joueur_id)) throw new Error('Seul un ORGA référent de ce joueur peut donner cette validation.');
    if (oui && voulus.includes('mjplus')) exigerMjPlus();
    const simple = lireDb().gns.find((g) => g.id === gn)?.validation_simple;
    (simple ? ['referent', 'mjplus'] : voulus).forEach((type) => {
      obj[`valide_${type}_le`] = oui ? maintenant() : null;
      obj[`valide_${type}_par`] = oui ? moi().id : null;
    });
  };
  const bgVisible = (b) => duGn(b) && (peutGerer(b.joueur_id) || (b.joueur_id === moi()?.id && b.valide_referent_le && b.valide_mjplus_le));
  const PERSONNEL = ['email', 'date_naissance', 'telephone', 'discord', 'urgence_nom', 'urgence_telephone', 'regime', 'sante', 'remarques'];
  const nbJoueurs = (db, g, role = 'joueur') => db.participations.filter((x) => x.gn_id === g && x.role === role && !x.liste_attente).length;
  // Comme dans la vraie base : seuls la personne et les ORGA+ du GN voient les infos personnelles, jusqu'à 3 mois après le jeu
  const voitInfos = () => aDroit('inscriptions') && (!!moiBrut()?.super_admin || !coordonneesFermees(lireDb().gns.find((g) => g.id === gn)));
  const filtrer = (p) => {
    if (!p) return p;
    const visible = p.id === moi()?.id || voitInfos();
    const r = { ...p, infos_visibles: visible };
    delete r.super_admin;
    if (!visible) PERSONNEL.forEach((k) => delete r[k]);
    return r;
  };
  // Un GN publié est visible de tous ; un brouillon ou une archive, de ses seuls membres
  const gnVisible = (db, g) => {
    const p = moiBrut();
    return (['publie', 'archive'].includes(g.statut) && !g.desactive_le) || p?.super_admin || (p && participation(db, p.id, g.id));
  };
  const gnPublic = () => {
    const db = lireDb();
    const courant = db.gns.find((g) => g.id === gn && gnVisible(db, g));
    return courant || db.gns.filter((g) => g.statut === 'publie' && !g.desactive_le).sort((a, b) => (a.date_debut || '').localeCompare(b.date_debut || ''))[0] || null;
  };
  const liste = (table) => (lireDb()[table] || []).filter(duGn);
  // Lot P : appartenances aux groupes du GN courant (seulement des personnes encore inscrites)
  const membresDuGn = (db) => (db.groupe_membres || []).filter((m) => duGn(m) && participation(db, m.user_id));
  const dansGroupe = (db, gr, u = moiBrut()?.id) => membresDuGn(db).some((m) => m.groupe_id === gr && m.user_id === u);
  // Contenu ciblé (annonce, document, tâche) : null = tout le GN ; sinon membres des groupes visés et équipe orga
  const ciblePour = (db, x, u) => !x.cible_groupes || x.cible_groupes.some((gr) => dansGroupe(db, gr, u));
  const ciblePourMoi = (x) => niveau() >= 1 || ciblePour(lireDb(), x, moiBrut()?.id);
  const verifierCible = (db, c) => {
    if (!c?.length) return null;
    if (c.some((gr) => !(db.groupes || []).some((x) => x.id === gr && duGn(x)))) throw new Error('Groupe ciblé inconnu dans ce GN.');
    return c;
  };
  // Les modules du lot J sont désactivés tant que l'ORGA+ ne les coche pas
  const moduleActif = (db, m) => db.gns.find((x) => x.id === gn)?.modules?.[m] === true;

  // Formulaires : à qui ils s'adressent, et qui n'a pas encore répondu
  const formulairePour = (db, f, u) => {
    const p = participation(db, u);
    return !!p && !p.liste_attente && (f.pour === 'tous' ? ['joueur', 'pnj'] : [f.pour === 'pnj' ? 'pnj' : 'joueur']).includes(p.role) && ciblePour(db, f, u);
  };
  const manquantsFormulaire = (db, f) => db.participations.filter((p) => duGn(p) && formulairePour(db, f, p.user_id)
    && !(db.formulaire_reponses || []).some((r) => r.formulaire_id === f.id && r.user_id === p.user_id));
  const personneFormulaire = (db, u) => {
    const p = db.profiles.find((x) => x.id === u);
    return { user_id: u, prenom: p?.prenom || '', nom: p?.nom || '', role: participation(db, u)?.role || null, perso: db.personnages.find((x) => duGn(x) && x.joueur_id === u)?.nom || null };
  };

  const api = {
    mode: 'demo',

    resetDemo() {
      localStorage.removeItem(CLE_DB);
      localStorage.removeItem(CLE_SESSION);
      localStorage.removeItem(CLE_GN);
    },
    comptesDemo() {
      // les 50 joueurs générés ne sont pas proposés en un clic (connexion possible avec leur email)
      const db = lireDb();
      const rang = (p) => (p.super_admin ? 9 : Math.max(...db.participations.filter((x) => x.user_id === p.id).map((x) => NIVEAU[x.role]), -1));
      return db.profiles.filter((p) => !p.id.startsWith('demo-j')).map((p) => {
        const roles = db.participations.filter((x) => x.user_id === p.id)
          .map((x) => `${{ joueur: 'joueur', pnj: 'PNJ', mj: 'ORGA', mjplus: 'ORGA+' }[x.role]} ${db.gns.find((g) => g.id === x.gn_id)?.nom || ''}`);
        return { email: p.email, rang: rang(p), nom: `${p.prenom || ''} ${p.nom || ''}`.trim(), description: p.super_admin ? 'Admin ForgeRôle' : roles.join(' · ') };
      }).sort((a, b) => b.rang - a.rang);
    },

    // ----- Comptes -----
    async getSession() {
      const p = moi();
      return p ? { user: { id: p.id, email: p.email }, profile: { ...copie(p), infos_visibles: true } } : null;
    },
    async signIn(email, password) {
      const u = lireDb().users.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
      if (!u || u.password !== password) throw new Error('E-mail ou mot de passe incorrect.');
      localStorage.setItem(CLE_SESSION, u.id);
      const db = lireDb();
      db.users.find((x) => x.id === u.id).last_sign_in_at = maintenant();
      ecrireDb(db);
    },
    async signUp(email, password, { nom = '', prenom = '', pseudo = '', afficherPseudo = false, lettresForge = false } = {}) {
      const db = lireDb();
      email = email.trim().toLowerCase();
      if (db.users.some((x) => x.email === email)) throw new Error('Un compte existe déjà avec cet e-mail.');
      const faible = erreurMotDePasse(password);
      if (faible) throw new Error(faible);
      const uid = id();
      db.users.push({ id: uid, email, password });
      db.profiles.push({ id: uid, email, nom, prenom, pseudo: pseudo || null, afficher_pseudo: !!pseudo && !!afficherPseudo, created_at: maintenant(), cgu_acceptees_le: maintenant(), lettres_forge: !!lettresForge });
      ecrireDb(db);
      localStorage.setItem(CLE_SESSION, uid);
      return { needsConfirmation: false };
    },
    async resetPassword(email) {
      if (moiBrut()?.super_admin) return; // en démo, on fait comme si l'email était parti
      void email;
      throw new Error('En mode démo, aucun e-mail n\'est envoyé. Les comptes démo utilisent le mot de passe « demo ».');
    },
    async updatePassword(password) {
      const faible = erreurMotDePasse(password);
      if (faible) throw new Error(faible);
      const db = lireDb();
      const u = db.users.find((x) => x.id === moiBrut()?.id);
      if (u) u.password = password;
      ecrireDb(db);
    },
    // Double authentification : réservée au vrai site (la démo n'a pas de serveur d'authentification)
    async mfaEtat() {
      return { actuel: 'aal1', requis: 'aal1', facteurs: [], indisponible: true };
    },
    async mfaCommencer() { throw new Error('La double authentification n\'existe pas en démo.'); },
    async mfaConfirmer() { throw new Error('La double authentification n\'existe pas en démo.'); },
    async mfaValiderConnexion() {},
    async mfaRetirer() {},
    // Redemande le mot de passe avant une action définitive
    async verifierMotDePasse(password) {
      const u = lireDb().users.find((x) => x.id === moiBrut()?.id);
      if (!u || u.password !== password) throw new Error('Mot de passe incorrect.');
    },
    // Supprime son propre compte, sauf si l'on est le seul ORGA+ d'un GN en cours
    async supprimerMonCompte() {
      const db = lireDb();
      const p = moiBrut();
      if (!p) throw new Error('Connectez-vous d\'abord.');
      if (p.super_admin && !db.profiles.some((x) => x.super_admin && x.id !== p.id)) {
        throw new Error('Vous êtes le seul admin ForgeRôle : nommez-en un autre avant de supprimer votre compte.');
      }
      const auj = new Date().toISOString().slice(0, 10);
      const bloquant = db.gns.find((g) => g.statut !== 'archive' && !g.desactive_le && (g.date_fin || g.date_debut || '9999') >= auj
        && db.participations.some((x) => x.gn_id === g.id && x.user_id === p.id && x.role === 'mjplus')
        && !db.participations.some((x) => x.gn_id === g.id && x.user_id !== p.id && x.role === 'mjplus'));
      if (bloquant) throw new Error(`Vous êtes l'ORGA+ principal de « ${bloquant.nom} », un GN en cours : demandez à l’admin ForgeRôle de nommer un autre ORGA+ avant de supprimer votre compte.`);
      effacerCompte(db, p.id);
      ecrireDb(db);
      localStorage.removeItem(CLE_SESSION);
      this.choisirGn(null);
    },
    async signOut() {
      localStorage.removeItem(CLE_SESSION);
      this.choisirGn(null);
    },

    // ----- GN -----
    gnId() {
      return gn;
    },
    choisirGn(gid) {
      gn = gid || null;
      if (gn) localStorage.setItem(CLE_GN, gn);
      else localStorage.removeItem(CLE_GN);
    },
    async listGns() {
      const db = lireDb();
      const p = moiBrut();
      return copie(db.gns.filter((g) => gnVisible(db, g)))
        .map((g) => ({ ...g, mon_role: p ? roleDe(db, p, g.id) : null, inscrit: !!(p && participation(db, p.id, g.id)) }))
        .sort((a, b) => (a.date_debut || '9').localeCompare(b.date_debut || '9'));
    },
    async trouverGn(slug) {
      const db = lireDb();
      return copie(db.gns.find((g) => g.slug === slug && gnVisible(db, g)) || null);
    },
    async rejoindreGn(gid, { role = 'joueur', code = null, charte = null, droit_image = null, invitation = null, groupe = null, solidaire = false } = {}) {
      // lot N : la charte du GN est acceptée juste avant l'inscription
      if (charte) await this.accepterCharte(charte, gid);
      const db = lireDb();
      const p = moiBrut();
      if (!p) throw new Error('Connectez-vous d\'abord.');
      const g = db.gns.find((x) => x.id === gid);
      const vCharte = g?.modules?.securite === false ? null : versionCharte(db, gid);
      if (vCharte && !(db.charte_acceptations || []).some((a) => a.gn_id === gid && a.user_id === p.id && a.version === vCharte)) {
        throw new Error('Lisez et acceptez la charte du GN avant de vous inscrire.');
      }
      if (!g || g.statut !== 'publie' || g.desactive_le) throw new Error('Ce GN n\'est pas ouvert aux inscriptions.');
      if (gnTermine(g)) throw new Error('Ce GN est passé : les inscriptions sont fermées.');
      if (g.age_min) {
        if (!p.date_naissance) throw new Error('Ce GN a un âge minimum : renseignez votre date de naissance dans votre profil avant de vous inscrire.');
        if (ageA(p.date_naissance, g.date_debut) < g.age_min) throw new Error(`Ce GN est réservé aux personnes d'au moins ${g.age_min} ans le jour du jeu.`);
      }
      // lot O : lien personnel reçu après un import de l'orga (vaut code, garde la place, impose le rôle)
      const inv = invitation ? (db.invitations_gn || []).find((x) => x.jeton === invitation && x.gn_id === gid) : null;
      if (invitation && !inv) throw new Error('Ce lien d\'invitation n\'est plus valable : demandez-en un nouveau à l\'orga.');
      if (inv?.utilisee_le && inv.utilisee_par !== p.id) throw new Error('Ce lien d\'invitation a déjà servi.');
      if (inv) role = inv.role;
      if (!['joueur', 'pnj'].includes(role)) throw new Error('Rôle invalide.');
      if (role === 'pnj' && (!g.places_pnj || g.modules?.pnj === false)) throw new Error('Ce GN ne recrute pas de PNJ.');
      if (g.inscription_mode === 'invitation' && !inv) {
        const attendu = (db.gn_codes || []).find((x) => x.gn_id === gid)?.code || '';
        if (!attendu || attendu.trim().toLowerCase() !== String(code || '').trim().toLowerCase()) throw new Error('Code d\'invitation incorrect.');
      }
      let part = participation(db, p.id, gid);
      if (!part) {
        const places = role === 'pnj' ? g.places_pnj : g.places_max;
        if (places && nbJoueurs(db, gid, role) >= places && g.modules?.attente !== true) throw new Error(`Ce GN est complet côté ${role === 'pnj' ? 'PNJ' : 'joueurs'} : les inscriptions sont fermées.`);
        part = { gn_id: gid, user_id: p.id, role, created_at: maintenant(), liste_attente: !inv && !!places && nbJoueurs(db, gid, role) >= places };
        if (inv?.valider) Object.assign(part, { inscription_valide_le: maintenant(), inscription_valide_par: inv.invite_par });
        db.participations.push(part);
      }
      if (inv) Object.assign(inv, { utilisee_par: p.id, utilisee_le: inv.utilisee_le || maintenant() });
      if (droit_image && DROITS_IMAGE.includes(droit_image)) Object.assign(part, { droit_image, droit_image_le: maintenant() });
      ecrireDb(db);
      let erreurGroupe = null;
      if (groupe) await this.rejoindreTablee(groupe).catch((e) => { erreurGroupe = e.message; });
      let erreurSolidaire = null;
      if (solidaire) await this.demanderSolidaire(gid).catch((e) => { erreurSolidaire = e.message; });
      return { liste_attente: !!part.liste_attente, erreurGroupe, erreurSolidaire };
    },
    async quitterGn() {
      const db = lireDb();
      const uid = moiBrut()?.id;
      const part = participation(db, uid);
      // comme la base réelle : le dernier ORGA+ ne quitte pas son GN (le super admin nomme d'abord un remplaçant)
      if (part?.role === 'mjplus' && !moiBrut()?.super_admin && !db.participations.some((x) => x.gn_id === G() && x.role === 'mjplus' && x.user_id !== uid)) {
        throw new Error('Vous êtes le seul ORGA+ de ce GN : demandez à l’admin ForgeRôle de nommer un autre ORGA+ avant de le quitter');
      }
      db.participations = db.participations.filter((x) => x !== part);
      db.formulaire_reponses = (db.formulaire_reponses || []).filter((x) => !(duGn(x) && x.user_id === uid));
      db.referents = (db.referents || []).filter((r) => !(r.gn_id === G() && (r.mj_id === uid || r.joueur_id === uid)));
      ecrireDb(db);
      this.choisirGn(null);
    },
    // Retrait d'un joueur ou PNJ par l'orga (motif envoyé par e-mail dans la vraie base)
    async retirerDuGn(uid, motif, effacerFiche = false) {
      exigerDroit('inscriptions');
      if (!String(motif || '').trim()) throw new Error('Indiquez le motif du retrait : il est envoyé à la personne');
      const db = lireDb();
      const part = participation(db, uid);
      if (!part) throw new Error('Cette personne n\'est pas inscrite à ce GN');
      if (!['joueur', 'pnj'].includes(part.role)) throw new Error('Pour un membre de l\'équipe orga, retirez-le d\'abord de l\'équipe');
      db.formulaire_reponses = (db.formulaire_reponses || []).filter((x) => !(duGn(x) && x.user_id === uid));
      db.participations = db.participations.filter((x) => x !== part);
      db.referents = (db.referents || []).filter((r) => !(r.gn_id === G() && (r.mj_id === uid || r.joueur_id === uid)));
      if (effacerFiche) {
        ['personnages', 'bg_fichiers', 'secrets_mj'].forEach((t) => { db[t] = (db[t] || []).filter((x) => !(x.gn_id === G() && x.joueur_id === uid)); });
        db.fiches_pnj = (db.fiches_pnj || []).filter((x) => !(x.gn_id === G() && x.user_id === uid));
      }
      ecrireDb(db);
      const attente = part.liste_attente ? 0 : db.participations.filter((x) => x.gn_id === G() && x.liste_attente && x.role === part.role).length;
      return { role: part.role, liste_attente: attente };
    },
    // Droit à l'image (comme regler_droit_image) : un refus sort aussi du trombinoscope
    async setDroitImage(choix) {
      if (!DROITS_IMAGE.includes(choix)) throw new Error('Choix de droit à l\'image invalide.');
      const db = lireDb();
      const part = participation(db, moiBrut()?.id);
      if (!part) throw new Error('Vous ne participez pas à ce GN.');
      if (part.droit_image !== choix) Object.assign(part, { droit_image: choix, droit_image_le: maintenant() });
      if (choix === 'non') part.trombi_accord = false;
      ecrireDb(db);
    },
    async saveMaParticipation(d) {
      const db = lireDb();
      const part = participation(db, moiBrut()?.id);
      if (!part) throw new Error('Vous ne participez pas à ce GN.');
      part.remarques_gn = d.remarques_gn || '';
      ecrireDb(db);
    },
    async nbJoueurs(g, role = 'joueur') {
      return nbJoueurs(lireDb(), g, role);
    },

    // ----- Lot O : groupes d'amis, FAQ, import de joueurs -----
    async maTablee(g = G()) {
      const db = lireDb();
      const uid = moiBrut()?.id;
      const m = (db.tablee_membres || []).find((x) => x.gn_id === g && x.user_id === uid);
      const t = m && (db.tablees || []).find((x) => x.id === m.tablee_id);
      if (!t) return null;
      return copie({ id: t.id, nom: t.nom, jeton: t.jeton, created_at: t.created_at,
        membres: db.tablee_membres.filter((x) => x.tablee_id === t.id).map((x) => {
          const pr = db.profiles.find((y) => y.id === x.user_id) || {};
          return { ...nomMontre(pr), role: participation(db, x.user_id, g)?.role, moi: x.user_id === uid, createur: x.user_id === t.cree_par };
        }) });
    },
    async creerTablee(nom) {
      const db = lireDb();
      const uid = moiBrut()?.id;
      if (!['joueur', 'pnj'].includes(participation(db, uid)?.role)) throw new Error('Inscrivez-vous d\'abord à ce GN comme joueur ou PNJ.');
      if (!String(nom || '').trim()) throw new Error('Donnez un nom au groupe.');
      demoQuitterTablee(db, gn, uid);
      const t = { id: id(), gn_id: gn, nom: String(nom).trim().slice(0, 80), jeton: id(), cree_par: uid, created_at: maintenant(), note_orga: null };
      (db.tablees ||= []).push(t);
      (db.tablee_membres ||= []).push({ tablee_id: t.id, gn_id: gn, user_id: uid, rejoint_le: maintenant() });
      ecrireDb(db);
      return t.jeton;
    },
    async rejoindreTablee(jeton) {
      const db = lireDb();
      const uid = moiBrut()?.id;
      const t = (db.tablees || []).find((x) => x.jeton === jeton);
      if (!t) throw new Error('Ce lien de groupe n\'est plus valable : demandez-en un nouveau à vos amis.');
      if (!['joueur', 'pnj'].includes(participation(db, uid, t.gn_id)?.role)) throw new Error('Inscrivez-vous d\'abord à ce GN comme joueur ou PNJ.');
      if (db.tablee_membres.some((x) => x.tablee_id === t.id && x.user_id === uid)) return;
      if (db.tablee_membres.filter((x) => x.tablee_id === t.id).length >= 30) throw new Error('Ce groupe est déjà au complet (30 personnes).');
      demoQuitterTablee(db, t.gn_id, uid);
      db.tablee_membres.push({ tablee_id: t.id, gn_id: t.gn_id, user_id: uid, rejoint_le: maintenant() });
      ecrireDb(db);
    },
    async quitterTablee() {
      const db = lireDb();
      demoQuitterTablee(db, G(), moiBrut()?.id);
      ecrireDb(db);
    },
    async modifierTablee({ nom = null, nouveauLien = false } = {}) {
      const db = lireDb();
      const m = (db.tablee_membres || []).find((x) => x.gn_id === G() && x.user_id === moiBrut()?.id);
      const t = m && db.tablees.find((x) => x.id === m.tablee_id);
      if (!t) throw new Error('Vous n\'êtes dans aucun groupe d\'amis sur ce GN.');
      if (String(nom || '').trim()) t.nom = String(nom).trim().slice(0, 80);
      if (nouveauLien) t.jeton = id();
      ecrireDb(db);
      return t.jeton;
    },
    async tableeInvitation(jeton) {
      const db = lireDb();
      const t = (db.tablees || []).find((x) => x.jeton === jeton);
      const g = t && db.gns.find((x) => x.id === t.gn_id);
      if (!t || !g) return null;
      const membres = db.tablee_membres.filter((x) => x.tablee_id === t.id);
      return { gn_id: g.id, slug: g.slug, gn_nom: g.nom, nom: t.nom, par: nomMontre(db.profiles.find((y) => y.id === t.cree_par)).prenom || null, nb: membres.length, membre: membres.some((x) => x.user_id === moiBrut()?.id) };
    },
    async tableesGn() {
      exigerMj();
      const db = lireDb();
      return copie((db.tablees || []).filter(duGn).map((t) => ({ ...t,
        membres: db.tablee_membres.filter((x) => x.tablee_id === t.id && peutGerer(x.user_id)).map((x) => {
          const pr = db.profiles.find((y) => y.id === x.user_id) || {};
          const part = participation(db, x.user_id) || {};
          return { user_id: x.user_id, prenom: pr.prenom, nom: pr.nom, role: part.role, liste_attente: !!part.liste_attente, createur: x.user_id === t.cree_par };
        }) })).filter((t) => t.membres.length).sort((a, b) => a.nom.localeCompare(b.nom)));
    },
    async saveNoteTablee(tid, note) {
      if (!aDroit('inscriptions')) throw new Error('Réservé aux ORGA+ et aux ORGA chargés des inscriptions.');
      const db = lireDb();
      const t = (db.tablees || []).find((x) => x.id === tid && duGn(x));
      if (t) t.note_orga = note || null;
      ecrireDb(db);
    },
    async renommerTablee(tid, nom) {
      if (!aDroit('inscriptions')) throw new Error('Réservé aux ORGA+ et aux ORGA chargés des inscriptions.');
      const db = lireDb();
      const t = (db.tablees || []).find((x) => x.id === tid && duGn(x));
      if (t && String(nom || '').trim()) t.nom = String(nom).trim().slice(0, 80);
      ecrireDb(db);
    },
    async retirerDeTablee(userId) {
      if (!aDroit('inscriptions')) throw new Error('Réservé aux ORGA+ et aux ORGA chargés des inscriptions.');
      const db = lireDb();
      demoQuitterTablee(db, G(), userId);
      ecrireDb(db);
    },
    async supprimerTablee(tid) {
      if (!aDroit('inscriptions')) throw new Error('Réservé aux ORGA+ et aux ORGA chargés des inscriptions.');
      const db = lireDb();
      db.tablees = (db.tablees || []).filter((x) => x.id !== tid);
      db.tablee_membres = (db.tablee_membres || []).filter((x) => x.tablee_id !== tid);
      ecrireDb(db);
    },
    async listFaq(g = G()) {
      return copie((lireDb().faq || []).filter((x) => x.gn_id === g).sort((a, b) => a.ordre - b.ordre || a.created_at.localeCompare(b.created_at)));
    },
    async saveFaq(d) {
      if (!aDroit('questions')) throw new Error('Réservé aux ORGA+ et aux ORGA qui répondent aux questions.');
      if (!String(d.question || '').trim()) throw new Error('Écrivez la question.');
      const db = lireDb();
      db.faq ||= [];
      const ligne = { question: d.question.trim(), reponse: d.reponse || '', rubrique: d.rubrique || null, ordre: d.ordre ?? 0, updated_at: maintenant() };
      const x = d.id && db.faq.find((y) => y.id === d.id && duGn(y));
      if (x) Object.assign(x, ligne);
      else db.faq.push({ id: id(), gn_id: G(), created_at: maintenant(), ...ligne });
      ecrireDb(db);
    },
    async deleteFaq(fid) {
      if (!aDroit('questions')) throw new Error('Réservé aux ORGA+ et aux ORGA qui répondent aux questions.');
      const db = lireDb();
      db.faq = (db.faq || []).filter((x) => x.id !== fid);
      ecrireDb(db);
    },
    async importerJoueurs(lignes, valider = false) {
      if (!aDroit('inscriptions')) throw new Error('Réservé aux ORGA+ et aux ORGA chargés des inscriptions.');
      if (lignes.length > 500) throw new Error('Trop de lignes : 500 au plus par import.');
      const db = lireDb();
      db.invitations_gn ||= [];
      const g = db.gns.find((x) => x.id === G());
      const bilan = { invites: 0, envoyes: 0, deja_inscrits: 0, deja_invites: 0, invalides: [] };
      lignes.forEach((l) => {
        const mail = String(l.email || '').trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) { bilan.invalides.push([l.prenom, l.nom, l.email].filter(Boolean).join(' ') || '(ligne vide)'); return; }
        if (db.participations.some((x) => duGn(x) && db.profiles.find((y) => y.id === x.user_id)?.email?.toLowerCase() === mail)) { bilan.deja_inscrits++; return; }
        if (db.invitations_gn.some((x) => duGn(x) && x.email === mail)) { bilan.deja_invites++; return; }
        const envoye = g.statut === 'publie';
        db.invitations_gn.push({ id: id(), gn_id: G(), email: mail, prenom: l.prenom || null, nom: l.nom || null, role: String(l.role || '').toLowerCase() === 'pnj' ? 'pnj' : 'joueur',
          valider: !!valider, jeton: id(), invite_par: moiBrut()?.id, created_at: maintenant(), envoye_le: envoye ? maintenant() : null, nb_envois: envoye ? 1 : 0, utilisee_par: null, utilisee_le: null });
        bilan.invites++;
        if (envoye) bilan.envoyes++;
      });
      ecrireDb(db);
      return bilan;
    },
    async listInvitations() {
      if (!aDroit('inscriptions')) throw new Error('Réservé aux ORGA+ et aux ORGA chargés des inscriptions.');
      return copie((lireDb().invitations_gn || []).filter(duGn).sort((a, b) => b.created_at.localeCompare(a.created_at)));
    },
    async relancerInvitations(une = null) {
      if (!aDroit('inscriptions')) throw new Error('Réservé aux ORGA+ et aux ORGA chargés des inscriptions.');
      const db = lireDb();
      if (db.gns.find((x) => x.id === G())?.statut !== 'publie') throw new Error('Le GN doit être publié pour envoyer les invitations.');
      const liste = (db.invitations_gn || []).filter((x) => duGn(x) && !x.utilisee_le && (une ? x.id === une : !x.envoye_le));
      liste.forEach((x) => { x.envoye_le = maintenant(); x.nb_envois = (x.nb_envois || 0) + 1; });
      ecrireDb(db);
      return liste.length;
    },
    async supprimerInvitation(iid) {
      if (!aDroit('inscriptions')) throw new Error('Réservé aux ORGA+ et aux ORGA chargés des inscriptions.');
      const db = lireDb();
      db.invitations_gn = (db.invitations_gn || []).filter((x) => x.id !== iid);
      ecrireDb(db);
    },
    async invitationGn(jeton) {
      const db = lireDb();
      const i = (db.invitations_gn || []).find((x) => x.jeton === jeton);
      const g = i && db.gns.find((x) => x.id === i.gn_id);
      return i && g ? { gn_id: g.id, slug: g.slug, gn_nom: g.nom, role: i.role, prenom: i.prenom, utilisee: !!i.utilisee_le, par_moi: i.utilisee_par === moiBrut()?.id } : null;
    },

    // ----- Lot N : charte du GN, référents bien-être, signalements confidentiels -----
    async getCharte(g = G()) {
      const db = lireDb();
      return copie((db.chartes || []).find((c) => c.gn_id === g && c.version === versionCharte(db, g))) || null;
    },
    async listVersionsCharte() {
      return copie((lireDb().chartes || []).filter(duGn).sort((a, b) => b.version - a.version));
    },
    async publierCharte(blocs) {
      const db = lireDb();
      const uid = moiBrut()?.id;
      if (niveau() < 2 && !(db.referents_bienetre || []).some((r) => duGn(r) && r.user_id === uid)) throw new Error('Réservé aux ORGA+ et aux référents bien-être de ce GN.');
      const propres = (blocs || []).map((x) => ({ titre: String(x.titre ?? '').trim() || null, texte: String(x.texte ?? '').trim() || null })).filter((x) => x.titre || x.texte);
      if (!propres.length) throw new Error('La charte est vide : écrivez au moins un bloc.');
      const v = versionCharte(db, G());
      const actuelle = (db.chartes || []).find((x) => x.gn_id === gn && x.version === v);
      if (actuelle && JSON.stringify(actuelle.blocs) === JSON.stringify(propres)) return v;
      (db.chartes ||= []).push({ gn_id: gn, version: (v || 0) + 1, blocs: propres, publiee_par: uid, created_at: maintenant() });
      ecrireDb(db);
      return (v || 0) + 1;
    },
    async accepterCharte(version, g = G()) {
      const db = lireDb();
      const p = moiBrut();
      if (!p) throw new Error('Connectez-vous d\'abord.');
      if (version !== versionCharte(db, g)) throw new Error('La charte vient d\'être modifiée par l\'orga : relisez-la avant de l\'accepter.');
      db.charte_acceptations ||= [];
      if (!db.charte_acceptations.some((a) => a.gn_id === g && a.user_id === p.id && a.version === version)) {
        db.charte_acceptations.push({ gn_id: g, user_id: p.id, version, accepte_le: maintenant() });
        ecrireDb(db);
      }
    },
    async mesAcceptationsCharte() {
      const uid = moiBrut()?.id;
      return copie((lireDb().charte_acceptations || []).filter((a) => duGn(a) && a.user_id === uid).sort((a, b) => b.version - a.version));
    },
    async acceptationsCharte() {
      exigerMj();
      const db = lireDb();
      return db.participations.filter(duGn).map((x) => {
        const p = db.profiles.find((y) => y.id === x.user_id) || {};
        const a = (db.charte_acceptations || []).filter((y) => duGn(y) && y.user_id === x.user_id).sort((m, n) => n.version - m.version)[0];
        return { user_id: x.user_id, prenom: p.prenom, nom: p.nom, role: x.role, liste_attente: !!x.liste_attente, version: a?.version ?? null, accepte_le: a?.accepte_le ?? null };
      });
    },
    async referentsBienetre(g = G()) {
      const db = lireDb();
      const membre = !!participation(db, moiBrut()?.id, g) || !!moiBrut()?.super_admin;
      return (db.referents_bienetre || []).filter((r) => r.gn_id === g).map((r) => {
        const p = db.profiles.find((y) => y.id === r.user_id) || {};
        return { user_id: r.user_id, ...nomMontre(p, orgaDe(db, g)), contact: membre ? r.contact || null : null };
      });
    },
    async nommerReferentBienetre(userId) {
      exigerMjPlus();
      const db = lireDb();
      if (!participation(db, userId)) throw new Error('Cette personne ne participe pas à ce GN.');
      db.referents_bienetre ||= [];
      if (db.referents_bienetre.some((r) => duGn(r) && r.user_id === userId)) throw new Error('Cette personne est déjà référente.');
      db.referents_bienetre.push({ gn_id: gn, user_id: userId, contact: null, created_at: maintenant() });
      ecrireDb(db);
    },
    async retirerReferentBienetre(userId) {
      exigerMjPlus();
      const db = lireDb();
      db.referents_bienetre = (db.referents_bienetre || []).filter((r) => !(duGn(r) && r.user_id === userId));
      ecrireDb(db);
    },
    async saveContactReferent(contact) {
      const db = lireDb();
      const r = (db.referents_bienetre || []).find((x) => duGn(x) && x.user_id === moiBrut()?.id);
      if (!r) throw new Error('Vous n\'êtes pas référent bien-être de ce GN.');
      r.contact = String(contact || '').trim() || null;
      ecrireDb(db);
    },
    async traiteBienetre() {
      return traiteBienetre(lireDb());
    },
    async signalerBienetre({ moment, message, anonyme = false }) {
      const db = lireDb();
      const p = moiBrut();
      if (!p || !participation(db, p.id)) throw new Error('Seuls les participants de ce GN peuvent faire un signalement.');
      if (db.gns.find((x) => x.id === gn)?.modules?.securite === false) throw new Error('Les signalements ne sont pas activés pour ce GN.');
      if (!String(message || '').trim()) throw new Error('Écrivez votre message.');
      const s = { id: id(), gn_id: gn, auteur: anonyme ? null : p.id, anonyme: !!anonyme, moment, message: message.trim(), statut: 'nouveau', created_at: maintenant(), updated_at: maintenant() };
      (db.signalements_bienetre ||= []).push(s);
      ecrireDb(db);
      return s.id;
    },
    async mesSignalements() {
      const db = lireDb();
      const uid = moiBrut()?.id;
      return (db.signalements_bienetre || []).filter((s) => duGn(s) && s.auteur === uid && !s.anonyme)
        .map((s) => ({ ...copie(s), messages: messagesSignalement(db, s.id, true) })).sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async signalementsGn() {
      const db = lireDb();
      if (!traiteBienetre(db)) return [];
      return (db.signalements_bienetre || []).filter(duGn).map((s) => {
        const p = s.anonyme ? {} : db.profiles.find((y) => y.id === s.auteur) || {};
        return { ...copie(s), prenom: p.prenom || null, nom: p.nom || null, messages: messagesSignalement(db, s.id, false) };
      }).sort((a, b) => (a.statut === 'traite') - (b.statut === 'traite') || b.updated_at.localeCompare(a.updated_at));
    },
    async repondreSignalement(sid, texte) {
      const db = lireDb();
      const s = (db.signalements_bienetre || []).find((x) => x.id === sid);
      if (!s) throw new Error('Signalement introuvable.');
      const referent = s.gn_id === gn && traiteBienetre(db);
      if (!referent && !(s.auteur === moiBrut()?.id && !s.anonyme)) throw new Error('Vous ne pouvez pas répondre à ce signalement.');
      if (!String(texte || '').trim()) throw new Error('Écrivez votre message.');
      (db.signalement_messages ||= []).push({ id: id(), signalement_id: sid, auteur: moiBrut().id, du_referent: referent, texte: texte.trim(), created_at: maintenant() });
      s.updated_at = maintenant();
      if (referent && s.statut === 'nouveau') s.statut = 'en_cours';
      if (!referent && s.statut === 'traite') s.statut = 'en_cours';
      ecrireDb(db);
    },
    async statutSignalement(sid, statut) {
      const db = lireDb();
      const s = (db.signalements_bienetre || []).find((x) => x.id === sid);
      if (!s || s.gn_id !== gn || !traiteBienetre(db)) throw new Error('Réservé aux référents bien-être de ce GN.');
      s.statut = statut;
      s.updated_at = maintenant();
      ecrireDb(db);
    },
    async getCodeInvitation() {
      exigerMjPlus();
      return (lireDb().gn_codes || []).find((x) => x.gn_id === G())?.code || '';
    },
    async saveCodeInvitation(code) {
      exigerMjPlus();
      if (code && code.trim().length < 4) throw new Error('Le code d\'invitation doit faire au moins 4 caractères.');
      const db = lireDb();
      db.gn_codes = (db.gn_codes || []).filter((x) => x.gn_id !== G());
      if (code) db.gn_codes.push({ gn_id: G(), code: code.trim() });
      ecrireDb(db);
    },
    // GN courant ; sur les pages publiques sans GN choisi : le premier GN publié
    async getEvent() {
      return copie(gnPublic() || {});
    },
    async saveEvent(d) {
      exigerMjPlus();
      const db = lireDb();
      const g = db.gns.find((x) => x.id === G());
      const { statut, slug, id: _i, logo_url: _l, banniere_url: _b, ...champs } = d;
      if ((statut && statut !== g.statut) || (slug && slug !== g.slug)) exigerAdmin();
      if ((('suite_de' in champs) && (champs.suite_de || null) !== (g.suite_de || null))
        || (('annees_ecoulees' in champs) && Number(champs.annees_ecoulees || 0) !== Number(g.annees_ecoulees || 0))) {
        if (!moiBrut()?.super_admin) throw new Error('Seul l’admin ForgeRôle indique de quel GN celui-ci est la suite.');
      }
      const futur = { ...g, ...champs };
      if (!moiBrut()?.super_admin && ((futur.date_debut || null) !== (g.date_debut || null) || (futur.date_fin || null) !== (g.date_fin || null))
        && (g.date_fin || g.date_debut || '9999') < maintenant().slice(0, 10) && (!(futur.date_fin || futur.date_debut) || coordonneesFermees(g))) {
        throw new Error('Les dates de ce GN passé ne changent plus : écrivez à l’admin ForgeRôle si elles sont fausses.');
      }
      if (champs.souvenir) {
        const liens = champs.souvenir.liens || [];
        if (liens.length > 10) throw new Error('Pas plus de 10 liens d\'archives.');
        if (liens.some((l) => !/^https?:\/\/[^\s<>"]+$/i.test(l.url || ''))) throw new Error('Lien d\'archive invalide : l\'adresse doit commencer par https://');
      }
      Object.assign(g, champs, statut ? { statut } : {}, slug ? { slug } : {});
      masquerSignales(db, g);
      ecrireDb(db);
    },

    async saveApparence({ accent, ambiance }, images = {}) {
      exigerMjPlus();
      const maj = { accent: accent || null, ambiance: ambiance || null };
      for (const cle of ['logo', 'banniere']) {
        if (cle in images) maj[`${cle}_url`] = images[cle] ? await lireFichier(images[cle]) : null;
      }
      const db = lireDb();
      Object.assign(db.gns.find((x) => x.id === G()), maj);
      ecrireDb(db);
    },

    // ----- Lot P : groupes et factions -----
    async listGroupes() {
      exigerMembre();
      const db = lireDb();
      return copie(liste('groupes').filter((x) => niveau() >= 1 || !x.secret || dansGroupe(db, x.id)))
        .sort((a, b) => a.ordre - b.ordre || a.nom.localeCompare(b.nom));
    },
    async saveGroupe({ id: gid, ...d }) {
      exigerDroit('groupes');
      const db = lireDb();
      db.groupes ||= [];
      const champs = {};
      ['nom', 'genre', 'description', 'couleur', 'secret', 'membres_visibles', 'ordre'].forEach((k) => { if (k in d) champs[k] = d[k]; });
      if (!champs.nom?.trim() && !gid) throw new Error('Donnez un nom au groupe.');
      if (db.groupes.some((x) => duGn(x) && x.id !== gid && x.nom === champs.nom)) throw new Error('Un groupe porte déjà ce nom dans ce GN.');
      if (gid) Object.assign(db.groupes.find((x) => x.id === gid && duGn(x)), champs);
      else db.groupes.push({ genre: 'groupe', secret: false, membres_visibles: true, ordre: 0, ...champs, id: id(), gn_id: G(), created_at: maintenant() });
      ecrireDb(db);
    },
    async deleteGroupe(gid) {
      exigerDroit('groupes');
      const db = lireDb();
      db.groupes = (db.groupes || []).filter((x) => !(x.id === gid && duGn(x)));
      db.groupe_membres = (db.groupe_membres || []).filter((m) => m.groupe_id !== gid);
      db.dotations = (db.dotations || []).filter((x) => x.groupe_id !== gid);
      // le contenu qui ne vise plus aucun groupe reste réservé aux orgas
      ['annonces', 'documents', 'taches', 'formulaires'].forEach((t) => (db[t] || []).forEach((x) => {
        if (duGn(x) && x.cible_groupes?.includes(gid)) x.cible_groupes = x.cible_groupes.filter((c) => c !== gid);
      }));
      ecrireDb(db);
    },
    async listGroupeMembres() {
      exigerMembre();
      return copie(membresDuGn(lireDb()).filter((m) => niveau() >= 1 || m.user_id === moiBrut()?.id)).map(({ groupe_id, user_id }) => ({ groupe_id, user_id }));
    },
    async membresGroupes() {
      exigerMembre();
      const db = lireDb();
      return membresDuGn(db).filter((m) => {
        const gr = (db.groupes || []).find((x) => x.id === m.groupe_id);
        return gr && (niveau() >= 1 || (gr.membres_visibles !== false && dansGroupe(db, gr.id)));
      }).map((m) => {
        const p = db.profiles.find((x) => x.id === m.user_id) || {};
        const perso = (db.personnages || []).find((x) => duGn(x) && x.joueur_id === m.user_id);
        return { groupe_id: m.groupe_id, user_id: m.user_id, ...nomMontre(p, orgaDe(db)), perso: perso?.nom || null, role: participation(db, m.user_id)?.role };
      });
    },
    async ajouterMembresGroupe(groupeId, userIds) {
      exigerDroit('groupes');
      const db = lireDb();
      if (!(db.groupes || []).some((x) => x.id === groupeId && duGn(x))) throw new Error('Groupe introuvable.');
      db.groupe_membres ||= [];
      userIds.forEach((u) => {
        if (!['joueur', 'pnj'].includes(participation(db, u)?.role)) throw new Error('Seuls les joueurs et PNJ du GN vont dans un groupe.');
        if (!db.groupe_membres.some((m) => m.groupe_id === groupeId && m.user_id === u)) db.groupe_membres.push({ groupe_id: groupeId, user_id: u, gn_id: G(), created_at: maintenant() });
      });
      ecrireDb(db);
    },
    async retirerMembreGroupe(groupeId, userId) {
      exigerDroit('groupes');
      const db = lireDb();
      db.groupe_membres = (db.groupe_membres || []).filter((m) => !(m.groupe_id === groupeId && m.user_id === userId && duGn(m)));
      ecrireDb(db);
    },

    // ----- Annonces -----
    async listAnnonces() {
      exigerMembre();
      const quand = (a) => a.publie_le || a.created_at;
      const maintenant0 = maintenant();
      return copie(liste('annonces').filter(ciblePourMoi).filter((a) => niveau() >= 1 || quand(a) <= maintenant0)).sort((a, b) => quand(b).localeCompare(quand(a)));
    },
    async createAnnonce(d) {
      exigerDroit('annonces');
      const db = lireDb();
      db.annonces.push({ id: id(), gn_id: G(), created_at: maintenant(), publie_le: maintenant(), ...d, cible_groupes: verifierCible(db, d.cible_groupes) });
      ecrireDb(db);
    },
    // Lot X : relances (en démo, rien ne part : on compte seulement)
    async relancer(quoi, ids) {
      if (!(aDroit('annonces') || aDroit('inscriptions'))) throw new Error('Réservé aux orgas chargés des annonces ou des inscriptions.');
      const db = lireDb();
      db.relances ||= [];
      const recente = db.relances.find((r) => duGn(r) && r.quoi === quoi && Date.now() - new Date(r.created_at) < 20 * 3600000);
      if (recente) throw new Error('Une relance de ce type est déjà partie dans les dernières 20 heures : laissez aux joueurs le temps de répondre.');
      const n = ids.filter((u) => participe(u)).length;
      db.relances.push({ gn_id: G(), quoi, nb: n, created_at: maintenant() });
      ecrireDb(db);
      return n;
    },
    async dernieresRelances() {
      const derniere = {};
      (lireDb().relances || []).filter(duGn).forEach((r) => { if (!derniere[r.quoi] || r.created_at > derniere[r.quoi].created_at) derniere[r.quoi] = r; });
      return Object.values(derniere);
    },
    async deleteAnnonce(aid) {
      exigerDroit('annonces');
      const db = lireDb();
      db.annonces = db.annonces.filter((a) => !(a.id === aid && duGn(a)));
      ecrireDb(db);
    },

    // ----- Profils -----
    // Les participants du GN courant que l'on a le droit de voir
    async listProfiles() {
      exigerMj();
      const db = lireDb();
      return db.profiles.filter((p) => participation(db, p.id))
        .map((p) => ({ ...avecGn(db, { ...p, super_admin: false }) }))
        .filter((p) => ORGA.includes(p.role) || peutGerer(p.id))
        .map((p) => filtrer(copie(p)));
    },
    async getProfile(pid) {
      const db = lireDb();
      const brut = db.profiles.find((x) => x.id === pid);
      if (!brut) return null;
      const p = avecGn(db, { ...brut, super_admin: false });
      if (pid !== moi()?.id && !ORGA.includes(p.role) && !(p.role && peutGerer(pid))) return null;
      return filtrer(copie(p));
    },
    async validerInscription(joueurId, oui) {
      exigerDroit('inscriptions');
      const db = lireDb();
      const part = participation(db, joueurId);
      if (!part) throw new Error('Cette personne ne participe pas à ce GN.');
      part.inscription_valide_le = oui ? maintenant() : null;
      part.inscription_valide_par = oui ? moi().id : null;
      if (oui) part.liste_attente = false; // une inscription validée sort de la liste d'attente
      const g = db.gns.find((x) => x.id === G());
      if (oui && ['joueur', 'pnj'].includes(part.role)) {
        ajouterCourriel(db, { userId: joueurId, a: db.users.find((u) => u.id === joueurId)?.email, sujet: `Votre inscription à ${g.nom} est validée`, motif: 'inscription_validee',
          lien: `espace.html?gn=${g.slug}#accueil`, bouton: 'Ouvrir mon espace',
          corps: `Bonne nouvelle : les orgas ont validé votre inscription à ${g.nom}. Retrouvez la suite (fiche, documents, tâches) dans votre espace.` });
      }
      ecrireDb(db);
    },
    // ----- Photo de profil -----
    async uploadPhoto(joueurId, blob) {
      if (joueurId !== moi()?.id) exigerMjPlus();
      const url = await lireFichier(blob);
      const db = lireDb();
      db.profiles.find((p) => p.id === joueurId).photo_url = url;
      ecrireDb(db);
    },
    async deletePhoto(joueurId) {
      if (joueurId !== moi()?.id) exigerMjPlus();
      const db = lireDb();
      delete db.profiles.find((p) => p.id === joueurId).photo_url;
      ecrireDb(db);
    },
    async photoUrls(profils) {
      const db = lireDb();
      const r = {};
      profils.forEach((p) => {
        const x = db.profiles.find((y) => y.id === p.id);
        if (x?.photo_url && (x.id === moi()?.id || niveau() >= 1)) r[x.id] = x.photo_url;
      });
      return r;
    },
    async listReferents() {
      return copie(liste('referents').filter((r) => r.joueur_id === moi()?.id || r.mj_id === moi()?.id || niveau() >= 2));
    },
    async setReferents(joueurId, mjIds) {
      exigerMjPlus();
      const db = lireDb();
      if (!participation(db, joueurId)) throw new Error('Cette personne ne participe pas à ce GN.');
      if (mjIds.some((m) => !['mj', 'mjplus'].includes(participation(db, m)?.role))) throw new Error('Un ORGA référent doit faire partie de l\'équipe de ce GN.');
      db.referents = (db.referents || []).filter((r) => !(duGn(r) && r.joueur_id === joueurId))
        .concat(mjIds.map((m) => ({ gn_id: G(), joueur_id: joueurId, mj_id: m })));
      ecrireDb(db);
    },
    // L'équipe orga (ORGA et ORGA+) du GN courant
    async listOrganisateurs() {
      const db = lireDb();
      return db.participations.filter((x) => duGn(x) && ORGA.includes(x.role)).map((x) => {
        const p = db.profiles.find((y) => y.id === x.user_id) || {};
        return { id: p.id, ...nomMontre(p, orgaDe(db)), role: x.role };
      }).sort((a, b) => (a.prenom || '').localeCompare(b.prenom || ''));
    },

    // ----- Super admin -----
    async listComptes(g = G()) {
      exigerAdmin();
      const db = lireDb();
      return db.profiles.map((p) => {
        const u = db.users.find((x) => x.id === p.id) || {};
        return {
          id: p.id, email: p.email, prenom: p.prenom, nom: p.nom, super_admin: !!p.super_admin,
          role: participation(db, p.id, g)?.role || null, created_at: p.created_at,
          last_sign_in_at: u.last_sign_in_at || null, email_confirmed_at: p.created_at,
        };
      }).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
    },
    // role : 'joueur', 'mj', 'mjplus', ou null pour retirer la personne du GN courant
    // Le super admin attribue tous les rôles ; un ORGA+ choisit les ORGA parmi les inscrits de son GN
    async setRoleGn(userId, role, g = G()) {
      const db = lireDb();
      const part = participation(db, userId, g);
      if (niveau() < 3) {
        exigerMjPlus();
        if (g !== gn || !part || !role || role === 'mjplus' || part.role === 'mjplus' || userId === moi()?.id) {
          throw new Error('Seul l’admin ForgeRôle nomme les ORGA+ ; un ORGA+ choisit les ORGA parmi les inscrits.');
        }
      }
      // quitter l'équipe orga : plus de responsabilités ni de joueurs suivis (comme la base réelle)
      if (part && (!role || !['mj', 'mjplus'].includes(role))) db.referents = (db.referents || []).filter((r) => !(r.gn_id === g && r.mj_id === userId));
      if (part && part.role === 'mj' && role !== 'mj') part.droits = {};
      if (!role) db.participations = db.participations.filter((x) => x !== part);
      else if (part) part.role = role;
      else db.participations.push({ gn_id: g, user_id: userId, role, created_at: maintenant() });
      ecrireDb(db);
    },
    // L'ORGA+ règle les responsabilités d'un ORGA de son GN
    async setDroits(userId, droits) {
      exigerMjPlus();
      const db = lireDb();
      const part = participation(db, userId);
      if (!part || part.role !== 'mj' || userId === moi()?.id) throw new Error('On ne règle les responsabilités que d\'un ORGA.');
      part.droits = { ...droits };
      ecrireDb(db);
    },
    async listParticipationsToutes() {
      exigerAdmin();
      return copie(lireDb().participations.map(({ gn_id, user_id, role }) => ({ gn_id, user_id, role })));
    },
    // Crée un GN ; modeleId : GN dont on reprend les règles (archétypes, compétences, tâches)
    async creerGn(d, modeleId) {
      exigerAdmin();
      const db = lireDb();
      if (!/^[a-z0-9-]+$/.test(d.slug || '')) throw new Error('Adresse invalide : lettres minuscules, chiffres et tirets seulement.');
      if (db.gns.some((g) => g.slug === d.slug)) throw new Error('Cette adresse est déjà prise par un autre GN.');
      const g = { points_competences: 10, statut: 'brouillon', ...d, id: id(), created_at: maintenant() };
      db.gns.push(g);
      if (modeleId) {
        const src = db.gns.find((x) => x.id === modeleId);
        g.points_competences = src.points_competences;
        if (src.champs_fiche) g.champs_fiche = copie(src.champs_fiche);
        const arch = {}, comp = {};
        db.archetypes.filter((a) => a.gn_id === modeleId).forEach((a) => {
          arch[a.id] = id();
          db.archetypes.push({ ...a, id: arch[a.id], gn_id: g.id });
        });
        const sources = db.competences.filter((c) => c.gn_id === modeleId);
        sources.forEach((c) => { comp[c.id] = id(); });
        sources.forEach((c) => db.competences.push({
          ...c, id: comp[c.id], gn_id: g.id, archetype_id: c.archetype_id ? arch[c.archetype_id] || null : null, prerequis_id: c.prerequis_id ? comp[c.prerequis_id] || null : null,
        }));
        // les questions des formulaires, en brouillon et sans les réponses
        (db.formulaires || []).filter((f) => f.gn_id === modeleId && !f.cible_groupes).forEach((f) => db.formulaires.push({ ...copie(f), id: id(), gn_id: g.id, statut: 'brouillon', ouvert_le: null, echeance: null, created_at: maintenant() }));
        db.taches.filter((t) => t.gn_id === modeleId).forEach((t) => db.taches.push({ ...t, id: id(), gn_id: g.id, echeance: null }));
      }
      ecrireDb(db);
      return copie(g);
    },
    async modifierGn(gid, d) {
      exigerAdmin();
      const db = lireDb();
      if (d.slug !== undefined && (!/^[a-z0-9-]+$/.test(d.slug) || db.gns.some((g) => g.slug === d.slug && g.id !== gid))) throw new Error('Adresse invalide ou déjà prise.');
      Object.assign(db.gns.find((g) => g.id === gid), d);
      ecrireDb(db);
    },
    async supprimerGn(gid) {
      exigerAdmin();
      const db = lireDb();
      db.gns = db.gns.filter((g) => g.id !== gid);
      db.participations = db.participations.filter((x) => x.gn_id !== gid);
      TABLES_GN.forEach((t) => { db[t] = (db[t] || []).filter((x) => x.gn_id !== gid); });
      ecrireDb(db);
      if (gn === gid) this.choisirGn(null);
    },
    // Clôture : le GN passe en « terminé » (lecture seule sauf ORGA+) ; seul le super admin le rouvre
    async cloturerGn(gid = G()) {
      const db = lireDb();
      const p = moiBrut();
      if (!p?.super_admin && participation(db, p?.id, gid)?.role !== 'mjplus') throw new Error('Réservé aux ORGA+ de ce GN.');
      db.gns.find((x) => x.id === gid).statut = 'archive';
      ecrireDb(db);
    },
    // Mes personnages dans tous mes GN (historique du joueur)
    async mesPersos() {
      const uid = moiBrut()?.id;
      return copie(lireDb().personnages.filter((x) => x.joueur_id === uid));
    },
    // Efface santé, régime et contacts d'urgence 3 mois après le dernier GN (sauf GN en cours ou à venir)
    async nettoyageRgpd() {
      exigerSuperAdmin();
      const db = lireDb();
      const limite = new Date(Date.now() - 91 * 86400e3).toISOString().slice(0, 10);
      const actif = (uid) => db.participations.some((x) => {
        if (x.user_id !== uid) return false;
        const g = db.gns.find((y) => y.id === x.gn_id);
        const fin = g?.date_fin || g?.date_debut;
        return g && (g.statut !== 'archive' ? !fin || fin >= limite : (fin || '9999') >= limite);
      });
      let n = 0;
      db.profiles.forEach((p) => {
        const aEffacer = ['sante', 'regime', 'urgence_nom', 'urgence_telephone'].filter((k) => p[k]);
        if (!aEffacer.length || actif(p.id) || (p.coordonnees_maj_le || '') > limite) return;
        aEffacer.forEach((k) => { p[k] = null; });
        n++;
      });
      ecrireDb(db);
      return n;
    },
    // Comptes sans connexion depuis 2 ans : relance à J-30 et J-7, puis suppression
    async nettoyageComptesInactifs() {
      exigerSuperAdmin();
      const db = lireDb();
      const J = 86400e3;
      const auj = new Date().toISOString().slice(0, 10);
      const jour = (t) => new Date(t).toISOString().slice(0, 10);
      const activite = (u) => u.last_sign_in_at || db.profiles.find((x) => x.id === u.id)?.created_at || maintenant();
      const protege = (uid) => db.profiles.find((x) => x.id === uid)?.super_admin || db.participations.some((x) => {
        const g = db.gns.find((y) => y.id === x.gn_id);
        return x.user_id === uid && g && g.statut !== 'archive' && !g.desactive_le && (g.date_fin || g.date_debut || '9999') >= auj;
      });
      db.relances = (db.relances || []).filter((ri) => {
        const u = db.users.find((x) => x.id === ri.user_id);
        return u && activite(u) <= ri.relance1_le && !protege(u.id);
      });
      db.courriels = db.courriels || [];
      const mail = (u, motif, sujet, corps) => db.courriels.push({ id: id(), user_id: u.id, destinataire: u.email, motif, sujet, corps, created_at: maintenant(), envoye_le: null });
      const fr = (d) => d.split('-').reverse().join('/');
      let relances = 0;
      let suppressions = 0;
      db.users.forEach((u) => {
        const a = new Date(activite(u)).getTime();
        if (a >= Date.now() - (730 - 30) * J || db.relances.some((ri) => ri.user_id === u.id) || !db.profiles.some((x) => x.id === u.id) || protege(u.id)) return;
        const quand = jour(Math.max(a + 730 * J, Date.now() + 30 * J));
        db.relances.push({ user_id: u.id, relance1_le: maintenant(), relance2_le: null, suppression_prevue: quand });
        mail(u, 'inactivite_1', `Votre compte ForgeRôle sera supprimé le ${fr(quand)}`, `Vous ne vous êtes pas connecté(e) depuis près de 2 ans. Connectez-vous une fois avant le ${fr(quand)} pour garder votre compte.`);
        relances++;
      });
      db.relances.forEach((ri) => {
        if (ri.relance2_le || ri.suppression_prevue > jour(Date.now() + 7 * J)) return;
        ri.relance2_le = maintenant();
        mail(db.users.find((x) => x.id === ri.user_id), 'inactivite_2', `Dernier rappel : votre compte ForgeRôle sera supprimé le ${fr(ri.suppression_prevue)}`, 'Connectez-vous une fois pour le garder.');
        relances++;
      });
      db.relances.filter((ri) => ri.suppression_prevue <= auj && ri.relance2_le && ri.relance2_le <= new Date(Date.now() - 6 * J).toISOString())
        .forEach((ri) => { effacerCompte(db, ri.user_id); suppressions++; });
      db.courriels = db.courriels.filter((c) => !c.motif?.startsWith('inactivite') || c.envoye_le || db.relances.some((ri) => ri.user_id === c.user_id));
      ecrireDb(db);
      return { relances, suppressions };
    },
    async entretienQuotidien() {
      const profils_nettoyes = await this.nettoyageRgpd();
      return { ...(await this.nettoyageComptesInactifs()), profils_nettoyes };
    },
    async listRelances() {
      exigerSuperAdmin();
      return copie(lireDb().relances || []);
    },
    // Un ORGA+ désactive son GN (invisible de tous) ; seul le super admin le réactive
    async desactiverGn(gid, oui = true) {
      const db = lireDb();
      const p = moiBrut();
      if (oui && !p?.super_admin && participation(db, p?.id, gid)?.role !== 'mjplus') throw new Error('Réservé aux ORGA+ de ce GN.');
      if (!oui && !p?.super_admin) throw new Error('Seul l’admin ForgeRôle réactive un GN.');
      const g = db.gns.find((x) => x.id === gid);
      g.desactive_le = oui ? maintenant() : null;
      g.desactive_par = oui ? p.id : null;
      ecrireDb(db);
      if (oui && gn === gid && !p.super_admin) this.choisirGn(null);
    },
    async listJournal() {
      exigerMjPlus();
      return copie((lireDb().journal || []).filter(duGn)).sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    // ----- Réglages de ForgeRôle -----
    async getReglages() {
      return copie(lireDb().reglages || {});
    },
    async saveReglages(d) {
      exigerSuperAdmin();
      if (d.don_url && !/^https?:\/\//.test(d.don_url)) throw new Error('Le lien de dons doit commencer par https://');
      const db = lireDb();
      if (d.site_url && !/^https?:\/\//.test(d.site_url)) throw new Error('L\'adresse du site doit commencer par https://');
      ['email_expediteur', 'asso_email'].forEach((k) => { if (d[k] && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d[k])) throw new Error('Adresse e-mail invalide.'); });
      if (d.discord_url && !/^https:\/\//.test(d.discord_url)) throw new Error('Le lien Discord doit commencer par https://');
      if ('courriels_par_jour' in d) d = { ...d, courriels_par_jour: Math.max(1, Number(d.courriels_par_jour) || 280) };
      const CHAMPS = ['discord_url', 'courriels_par_jour', 'don_url', 'don_texte', 'site_url', 'email_expediteur', 'nom_expediteur', 'asso_nom', 'asso_adresse', 'asso_rna', 'asso_email', 'asso_telephone', 'directeur_publication', 'responsable_donnees',
        'dons_actifs', 'dons_couts', 'dons_recus', 'dons_periode', 'dons_maj_le', 'dons_merci', 'dons_donateurs', 'abonnements_actifs', 'tarifs', 'tarifs_texte'];
      const valeur = (k, v) => {
        if (typeof v === 'boolean' || (v && typeof v === 'object')) return v;
        if (k === 'dons_recus') return Math.max(0, Number(String(v ?? '').replace(',', '.')) || 0);
        return v || null;
      };
      db.reglages = { ...(db.reglages || {}), ...Object.fromEntries(CHAMPS.filter((k) => k in d).map((k) => [k, valeur(k, d[k])])) };
      ecrireDb(db);
    },

    // ----- Abonnements des vitrines (comme en base : un abonnement avec encart fixe la fin de l'encart) -----
    async listAbonnements() {
      exigerSuperAdmin();
      const db = lireDb();
      return copie((db.abonnements || []).map((a) => {
        const p = (db.partenaires || []).find((x) => x.id === a.vitrine_id) || {};
        return { ...a, partenaires: { nom: p.nom, genre: p.genre, slug: p.slug, encart_jusqu_au: p.encart_jusqu_au } };
      })).sort((a, b) => b.fin.localeCompare(a.fin));
    },
    async abonnementsVitrine(v) {
      const db = lireDb();
      if (!gereVitrine(db, v) && !moiBrut()?.super_admin) throw new Error('Accès refusé.');
      return copie((db.abonnements || []).filter((a) => a.vitrine_id === v)).sort((a, b) => b.fin.localeCompare(a.fin));
    },
    async saveAbonnement(d) {
      exigerSuperAdmin();
      if (!d.vitrine_id) throw new Error('Choisissez la vitrine.');
      if (!d.formule?.trim()) throw new Error('Indiquez la formule.');
      if (!d.debut || !d.fin || d.fin < d.debut) throw new Error('La date de fin doit suivre la date de début.');
      const db = lireDb();
      db.abonnements ||= [];
      const existant = d.id && db.abonnements.find((a) => a.id === d.id);
      const ancien = existant ? { ...existant } : null;
      const a = existant || { id: id(), created_at: maintenant(), rappel_le: null };
      Object.assign(a, { vitrine_id: d.vitrine_id, formule: d.formule.trim(), montant: d.montant === '' || d.montant == null ? null : Number(String(d.montant).replace(',', '.')),
        debut: d.debut, fin: d.fin, encart: !!d.encart, paye_le: d.paye_le || null, note: d.note || null, updated_at: maintenant() });
      if (!existant) db.abonnements.push(a);
      synchroniserEncart(db, a.vitrine_id, ancien);
      ecrireDb(db);
    },
    async deleteAbonnement(aid) {
      exigerSuperAdmin();
      const db = lireDb();
      const a = (db.abonnements || []).find((x) => x.id === aid);
      db.abonnements = (db.abonnements || []).filter((x) => x.id !== aid);
      if (a) synchroniserEncart(db, a.vitrine_id, a);
      ecrireDb(db);
    },

    // ----- Demandes de contact -----
    async envoyerDemande({ motif, nom, email, sujet, message, details = {}, gn: gnQuestion = null }) {
      const db = lireDb();
      if (gnQuestion) {
        const p = moiBrut();
        if (!p || (!p.super_admin && !participation(db, p.id, gnQuestion))) throw new Error('Seuls les participants de ce GN peuvent poser une question à ses orgas.');
        if (db.gns.find((g) => g.id === gnQuestion)?.statut === 'archive') throw new Error('Ce GN est terminé : il est en lecture seule.');
        const d = {
          id: id(), motif: 'question', nom: [p.prenom, p.nom].filter(Boolean).join(' ') || nom, email: String(p.email || email).toLowerCase(), sujet: sujet?.trim() || null, message: String(message || '').trim(), details: {},
          statut: 'nouvelle', notes_internes: '', user_id: p.id, gn_id: gnQuestion, created_at: maintenant(), updated_at: maintenant(),
        };
        if (!d.message) throw new Error('Écrivez votre question.');
        d.jeton = id();
        db.demandes = (db.demandes || []).concat(d);
        prevenirEquipe(db, d, `Nouvelle question d'un joueur : ${d.sujet || d.message.slice(0, 60)}`, `${d.nom} a écrit :\n\n${d.message}`);
        ecrireDb(db);
        return d.id;
      }
      // personne connectée : adresse et nom de son compte (comme public.envoyer_demande)
      const compte = moiBrut();
      email = String(compte?.email || email || '').trim().toLowerCase();
      nom = [compte?.prenom, compte?.nom].filter(Boolean).join(' ') || nom;
      if (!['creer_gn', 'question', 'partenariat', 'technique', 'suggestion', 'autre'].includes(motif)) throw new Error('Choisissez le motif de votre demande.');
      if (!nom?.trim() || !message?.trim()) throw new Error('Votre nom et votre message sont obligatoires.');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Adresse e-mail invalide.');
      const jour = Date.now() - 86400e3;
      // les suggestions ont leur propre plafond (5 par jour), à part des autres demandes (3 par jour)
      const recentes = (db.demandes || []).filter((x) => x.email === email && new Date(x.created_at) > jour && (x.motif === 'suggestion') === (motif === 'suggestion'));
      if (motif === 'suggestion' && recentes.length >= 5) throw new Error('Merci pour toutes ces idées ! Vous avez atteint 5 suggestions aujourd\'hui : gardez les suivantes pour demain.');
      if (motif !== 'suggestion' && recentes.length >= 3) {
        throw new Error('Vous avez déjà envoyé plusieurs demandes aujourd\'hui : nous vous répondrons très vite.');
      }
      const d = {
        id: id(), motif, nom: nom.trim(), email, sujet: sujet?.trim() || null, message: message.trim(), details,
        statut: 'nouvelle', notes_internes: '', user_id: moiBrut()?.id || null, created_at: maintenant(), updated_at: maintenant(), jeton: id(),
      };
      db.demandes = (db.demandes || []).concat(d);
      if (!d.user_id) {
        ajouterCourriel(db, { a: d.email, sujet: 'Votre demande à ForgeRôle est bien reçue', motif: 'accuse_demande', lien: lienDemande(db, d, false), bouton: 'Suivre ma demande',
          corps: 'Bonjour,\n\nNous avons bien reçu votre demande. Vous serez prévenu(e) par e-mail de notre réponse, et vous pourrez relire votre message, suivre l\'échange et répondre depuis le lien ci-dessous.\n\nSi vous n\'avez rien demandé, ignorez simplement cet e-mail.' });
      }
      prevenirEquipe(db, d, `Nouvelle demande : ${d.sujet || d.message.slice(0, 60)}`, `${d.nom} a écrit :\n\n${d.message}`);
      ecrireDb(db);
      return d.id;
    },
    // Demandes à traiter : celles adressées à ForgeRôle (super admin) ou les questions d'un GN (gn)
    async nbDemandesNouvelles({ gn: g = null } = {}) {
      return (await this.listDemandes({ gn: g })).filter((d) => d.statut === 'nouvelle').length;
    },
    async listDemandes({ gn: g = null } = {}) {
      if (g) { if (gn !== g || !aDroit('questions')) throw new Error('Réservé aux orgas chargés des questions.'); } else exigerSuperAdmin();
      const db = lireDb();
      return copie((db.demandes || []).filter((d) => (d.gn_id || null) === g)).map((d) => ({ ...d, nb_reponses: (db.demande_messages || []).filter((m) => m.demande_id === d.id).length }))
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    // Mes demandes à ForgeRôle (gn vide) ou mes questions aux orgas d'un GN
    async listMesDemandes({ gn: g = null } = {}) {
      const uid = moiBrut()?.id;
      const db = lireDb();
      return copie((db.demandes || []).filter((d) => d.user_id === uid && (d.gn_id || null) === g))
        .map((d) => ({ ...d, notes_internes: undefined, nb_reponses: (db.demande_messages || []).filter((m) => m.demande_id === d.id).length }))
        .sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    },
    async listMessagesDemande(demandeId) {
      exigerVoirDemande(demandeId);
      return copie((lireDb().demande_messages || []).filter((m) => m.demande_id === demandeId)).sort((a, b) => a.created_at.localeCompare(b.created_at));
    },
    async saveDemande(demandeId, d) {
      exigerTraiterDemande(demandeId);
      const db = lireDb();
      const x = db.demandes.find((y) => y.id === demandeId);
      ['statut', 'notes_internes', 'gn_cree'].forEach((k) => { if (k in d) x[k] = d[k]; });
      x.updated_at = maintenant();
      ecrireDb(db);
    },
    // deLaForge : réponse de l'équipe ; sinon, relance du demandeur (la demande redevient « nouvelle »)
    async repondreDemande(demandeId, texte, { deLaForge = true } = {}) {
      if (deLaForge) exigerTraiterDemande(demandeId);
      else if (lireDb().demandes.find((y) => y.id === demandeId)?.user_id !== moiBrut()?.id) throw new Error('Accès refusé.');
      if (!texte?.trim()) throw new Error('Écrivez votre réponse.');
      const db = lireDb();
      const x = db.demandes.find((y) => y.id === demandeId);
      db.demande_messages = (db.demande_messages || []).concat({ id: id(), demande_id: demandeId, auteur: moiBrut().id, de_la_forge: deLaForge, texte: texte.trim(), created_at: maintenant() });
      if (!deLaForge) x.statut = 'nouvelle';
      else if (x.statut === 'nouvelle') x.statut = 'en_cours';
      x.updated_at = maintenant();
      courrielMessage(db, x, deLaForge, texte.trim());
      ecrireDb(db);
    },
    // Suivi d'une demande envoyée sans compte, grâce au lien secret reçu par e-mail
    async demandeParJeton(jeton) {
      const db = lireDb();
      const d = (db.demandes || []).find((x) => x.jeton === jeton);
      if (!d) return null;
      return {
        sujet: d.sujet, motif: d.motif, nom: d.nom, message: d.message, statut: d.statut, created_at: d.created_at, compte: !!d.user_id,
        messages: (db.demande_messages || []).filter((m) => m.demande_id === d.id).sort((a, b) => a.created_at.localeCompare(b.created_at))
          .map(({ texte, de_la_forge, created_at }) => ({ texte, de_la_forge, created_at })),
      };
    },
    async repondreParJeton(jeton, texte) {
      const db = lireDb();
      const d = (db.demandes || []).find((x) => x.jeton === jeton);
      if (!d) throw new Error('Lien de suivi invalide.');
      if (!texte?.trim()) throw new Error('Écrivez votre message.');
      db.demande_messages = (db.demande_messages || []).concat({ id: id(), demande_id: d.id, auteur: null, de_la_forge: false, texte: texte.trim(), created_at: maintenant() });
      d.statut = 'nouvelle';
      d.updated_at = maintenant();
      courrielMessage(db, d, false, texte.trim());
      ecrireDb(db);
    },
    async exporterMesDonnees() {
      const db = lireDb();
      const u = moiBrut()?.id;
      if (!u) throw new Error('Connectez-vous d\'abord.');
      const de = (t, col) => copie((db[t] || []).filter((x) => x[col] === u));
      const p = copie(db.profiles.find((x) => x.id === u));
      return {
        exporte_le: maintenant(), profil: p, participations: de('participations', 'user_id'), personnages: de('personnages', 'joueur_id'),
        fiches_pnj: de('fiches_pnj', 'user_id'), bg: de('bg_fichiers', 'joueur_id'), taches_faites: de('taches_faites', 'joueur_id'),
        signalements_photos: de('signalements_photos', 'auteur'),
        formulaires: de('formulaire_reponses', 'user_id').map((r) => ({ ...r, formulaire: (db.formulaires || []).find((x) => x.id === r.formulaire_id)?.titre })),
        groupes: de('groupe_membres', 'user_id').map((m) => ({ ...m, groupe: (db.groupes || []).find((x) => x.id === m.groupe_id)?.nom })),
        demandes: de('demandes', 'user_id').map(({ notes_internes, ...d }) => ({ ...d, messages: (db.demande_messages || []).filter((m) => m.demande_id === d.id) })),
      };
    },
    async statsForge() {
      exigerSuperAdmin();
      const db = lireDb();
      const depuis = Date.now() - 30 * 864e5;
      const recent = (d) => !!d && new Date(d).getTime() > depuis;
      const n = (t, f) => (db[t] || []).filter(f).length;
      const parts = db.participations || [];
      const aujourdhui = new Date().toISOString().slice(0, 10);
      return {
        comptes: {
          total: (db.profiles || []).length,
          nouveaux_30j: n('profiles', (p) => recent(p.created_at)),
          actifs_30j: n('users', (u) => recent(u.last_sign_in_at)),
          non_confirmes: 0,
          relances_inactivite: (db.relances || []).length,
        },
        gns: {
          brouillon: n('gns', (g) => g.statut === 'brouillon' && !g.desactive_le),
          publie: n('gns', (g) => g.statut === 'publie' && !g.desactive_le),
          termine: n('gns', (g) => g.statut === 'archive'),
          desactive: n('gns', (g) => !!g.desactive_le),
        },
        inscriptions: {
          joueurs: parts.filter((p) => p.role === 'joueur').length,
          pnj: parts.filter((p) => p.role === 'pnj').length,
          orgas: parts.filter((p) => p.role === 'mj' || p.role === 'mjplus').length,
          nouvelles_30j: parts.filter((p) => recent(p.created_at)).length,
          a_valider: parts.filter((p) => (p.role === 'joueur' || p.role === 'pnj') && !p.inscription_valide_le && !p.liste_attente).length,
          liste_attente: parts.filter((p) => p.liste_attente).length,
        },
        fiches_a_valider: n('personnages', (x) => x.statut === 'soumis'),
        demandes: {
          nouvelles: n('demandes', (d) => !d.gn_id && d.statut === 'nouvelle'),
          en_cours: n('demandes', (d) => !d.gn_id && d.statut === 'en_cours'),
          questions_gn: n('demandes', (d) => d.gn_id && (d.statut === 'nouvelle' || d.statut === 'en_cours')),
        },
        courriels: {
          envoyes_30j: n('courriels', (c) => recent(c.envoye_le)),
          en_attente: n('courriels', (c) => !c.envoye_le),
          en_echec: 0,
        },
        prochains: (db.gns || []).filter((g) => g.statut === 'publie' && !g.desactive_le && (g.date_fin || g.date_debut || '') >= aujourdhui)
          .sort((a, b) => (a.date_debut || '').localeCompare(b.date_debut || '')).slice(0, 5)
          .map((g) => ({
            id: g.id, nom: g.nom, slug: g.slug, date_debut: g.date_debut, places_max: g.places_max, places_pnj: g.places_pnj,
            joueurs: parts.filter((p) => p.gn_id === g.id && p.role === 'joueur' && !p.liste_attente).length,
            pnj: parts.filter((p) => p.gn_id === g.id && p.role === 'pnj').length,
          })),
        partenaires: {
          actifs: n('partenaires', (x) => x.actif),
          encarts: n('partenaires', (x) => x.actif && (x.encart_jusqu_au || '') >= aujourdhui),
          encarts_bientot_finis: n('partenaires', (x) => x.actif && (x.encart_jusqu_au || '') >= aujourdhui
            && x.encart_jusqu_au <= new Date(Date.now() + 30 * 864e5).toISOString().slice(0, 10)),
          associations: n('partenaires', (x) => x.actif && x.genre === 'association'),
          gerants: new Set((db.vitrine_gerants || []).map((x) => x.user_id)).size,
          a_valider: n('vitrine_brouillons', (x) => x.statut === 'soumis'),
        },
        lettres_abonnes: n('profiles', (p) => p.lettres_forge),
        stockage: await this.etatStockage(),
      };
    },
    async statsDetaillees() {
      exigerSuperAdmin();
      const db = lireDb();
      const t = (nom) => db[nom] || [];
      const parts = t('participations');
      const age = (d) => (d ? (Date.now() - new Date(d).getTime()) / 864e5 : Infinity);
      const joue = (p) => p.role === 'joueur' || p.role === 'pnj';
      const cleMois = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`; };
      const auj = new Date();
      const mois = Array.from({ length: 12 }, (_, i) => cleMois(new Date(auj.getFullYear(), auj.getMonth() - 11 + i, 15)));
      const compter = (liste, k) => liste.filter((x) => x.created_at && cleMois(x.created_at) === k).length;
      const reponses = (demandes) => {
        const delais = demandes.map((d) => {
          const r = t('demande_messages').filter((m) => m.demande_id === d.id && m.de_la_forge).map((m) => new Date(m.created_at)).sort((a, b) => a - b)[0];
          return r ? (r - new Date(d.created_at)) / 36e5 : null;
        }).filter((x) => x != null).sort((a, b) => a - b);
        const k = (delais.length - 1) / 2;
        return { nb: demandes.length, repondues: delais.length, delai_h: delais.length ? (delais[Math.floor(k)] + delais[Math.ceil(k)]) / 2 : null };
      };
      const personnes = new Map();
      parts.filter(joue).forEach((p) => personnes.set(p.user_id, (personnes.get(p.user_id) || 0) + 1));
      const nbDe = [...personnes.values()];
      // la démo n'envoie aucun e-mail : quelques nombres inventés, toujours les mêmes, sur les cinq derniers mois
      const courriels = [];
      mois.slice(-5).forEach((m, i) => {
        db.gns.filter((g) => g.statut !== 'brouillon').forEach((g, j) => ['lettre', 'relance', 'rappel_tache', 'inscription_validee', 'equipe_demande'].forEach((motif, k) => {
          courriels.push({ mois: m, gn_id: g.id, motif, nb: 4 + ((i * 17 + j * 29 + k * 11) % (k ? 23 : 60)) });
        }));
        courriels.push({ mois: m, gn_id: null, motif: 'reponse_demande', nb: 2 + i });
      });
      return {
        mois: mois.map((m) => ({ mois: m, comptes: compter(t('profiles'), m), inscriptions: compter(parts.filter(joue), m) })),
        connexions: { ...Object.fromEntries([7, 30, 90].map((j) => [`j${j}`, t('users').filter((u) => age(u.last_sign_in_at) <= j).length])), total: t('profiles').length },
        parcours: {
          comptes: t('profiles').length, confirmes: t('profiles').length, inscrits: personnes.size,
          valides: new Set(parts.filter((p) => joue(p) && p.inscription_valide_le).map((p) => p.user_id)).size,
          fiches: new Set(t('personnages').filter((x) => x.statut && x.statut !== 'brouillon'
            && parts.some((p) => p.role === 'joueur' && p.gn_id === x.gn_id && p.user_id === x.joueur_id)).map((x) => x.joueur_id)).size,
        },
        fidelite: { un: nbDe.filter((n) => n === 1).length, deux: nbDe.filter((n) => n === 2).length, trois: nbDe.filter((n) => n >= 3).length },
        discord_lies: t('discord_comptes').length,
        demandes: reponses(t('demandes').filter((d) => !d.gn_id)),
        gns: db.gns.map((g) => {
          const la = parts.filter((p) => p.gn_id === g.id);
          const n = (nom, f = () => true) => t(nom).filter((x) => x.gn_id === g.id && f(x)).length;
          const pnj = la.filter((p) => p.role === 'pnj' && !p.liste_attente).length;
          const attente = la.filter((p) => p.liste_attente).length;
          const q = reponses(t('demandes').filter((d) => d.gn_id === g.id));
          return {
            id: g.id, nom: g.nom, slug: g.slug, statut: g.statut, desactive: !!g.desactive_le, date_debut: g.date_debut, places_max: g.places_max, places_pnj: g.places_pnj, modules: g.modules || {},
            joueurs: la.filter((p) => p.role === 'joueur' && !p.liste_attente).length, pnj, attente,
            orgas: la.filter((p) => p.role === 'mj' || p.role === 'mjplus').length,
            valides: la.filter((p) => joue(p) && !p.liste_attente && p.inscription_valide_le).length,
            nouveaux_30j: la.filter((p) => joue(p) && age(p.created_at) <= 30).length,
            octets: ['documents', 'bg_fichiers', 'mj_fichiers'].reduce((s, k) => s + t(k).filter((f) => f.gn_id === g.id).reduce((a, f) => a + Math.round((f.url || '').length * 0.75), 0), 0),
            questions: q.nb, questions_repondues: q.repondues, delai_h: q.delai_h,
            usages: {
              competences: n('competences'), bg: n('bg_fichiers'), taches: n('taches'), equipe: n('equipe'), documents: n('documents'), pnj,
              securite: n('charte_acceptations'), attente, tablees: n('tablees'), faq: n('faq'), groupes: n('groupes'), droit_image: la.filter((p) => p.droit_image).length,
              liens: n('liens_persos'), paiements: n('paiements'), solidaire: n('paiements', (x) => x.solidaire_statut), logistique: n('logistique'), trombi: la.filter((p) => p.trombi_accord).length, retours: n('retours'),
              envois: n('documents_demandes'), dotations: n('dotations'), formulaires: n('formulaires'), partenaires: n('gn_partenaires', (x) => x.statut === 'accepte'),
              souvenir: Object.keys(g.souvenir || {}).length ? 1 : 0, discord: n('gn_discord', (x) => x.guild_id),
            },
          };
        }).sort((a, b) => (b.date_debut || '').localeCompare(a.date_debut || '')),
        courriels, courriels_depuis: `${mois.at(-5)}-01`, courriels_record: { jour: `${mois.at(-2)}-12`, nb: 64 },
        courriels_par_jour: db.reglages?.courriels_par_jour ?? 280,
      };
    },
    async etatStockage() {
      exigerSuperAdmin();
      // en démo, les fichiers sont dans le navigateur : on montre la place qu'ils y prennent
      const db = lireDb();
      const fichiers = ['documents', 'bg_fichiers', 'mj_fichiers'].reduce((t, k) => t + (db[k] || []).reduce((s, f) => s + Math.round((f.url || '').length * 0.75), 0), 0);
      return {
        fichiers, nb_fichiers: ['documents', 'bg_fichiers', 'mj_fichiers'].reduce((t, k) => t + (db[k] || []).length, 0),
        sauvegardes: 0, ops_a: 0, ops_b: 0,
        quota: 10000000000, plafond: 9000000000, alerte: 0.8, ops_a_max: 800000, ops_b_max: 8000000,
      };
    },
    // ----- Partenaires (annuaire public, géré par le super admin) -----
    async listPartenaires() {
      const sa = !!moiBrut()?.super_admin;
      const db = lireDb();
      return copie((db.partenaires || []).filter((x) => x.actif || sa || gereVitrine(db, x.id))).sort((a, b) => a.nom.localeCompare(b.nom)).map(avecImagesVitrine);
    },
    async savePartenaire(d, logo) {
      exigerSuperAdmin();
      if (d.slug !== undefined && d.slug !== null && d.slug !== '' && !/^[a-z0-9-]{2,80}$/.test(d.slug)) throw new Error('Adresse de vitrine invalide : lettres minuscules, chiffres et tirets.');
      if (d.slug && (lireDb().partenaires || []).some((x) => x.slug === d.slug && x.id !== d.id)) throw new Error('Cette adresse de vitrine est déjà prise.');
      if (!d.nom?.trim()) throw new Error('Le nom est obligatoire.');
      if (d.site_url && !/^https?:\/\//.test(d.site_url)) throw new Error('Le site doit commencer par https://');
      const champs = { ...d };
      if (logo) champs.logo_url = champs.logo_chemin = await lireFichier(logo);
      else if (logo === null) champs.logo_url = champs.logo_chemin = null;
      const db = lireDb();
      db.partenaires ||= [];
      const existant = champs.id && db.partenaires.find((x) => x.id === champs.id);
      const pris = new Set(db.partenaires.filter((x) => x.id !== champs.id).map((x) => x.slug));
      if (!champs.slug) champs.slug = existant?.slug || slugDe(champs.nom, pris);
      const nouveau = existant || { genre: 'partenaire', contenu: {}, id: id(), created_at: maintenant() };
      Object.assign(nouveau, champs, { id: nouveau.id });
      if (!existant) db.partenaires.push(nouveau);
      ecrireDb(db);
      return nouveau.id;
    },
    async deletePartenaire(pid) {
      exigerSuperAdmin();
      const db = lireDb();
      db.partenaires = (db.partenaires || []).filter((x) => x.id !== pid);
      db.vitrine_gerants = (db.vitrine_gerants || []).filter((x) => x.vitrine_id !== pid);
      db.vitrine_brouillons = (db.vitrine_brouillons || []).filter((x) => x.vitrine_id !== pid);
      db.abonnements = (db.abonnements || []).filter((x) => x.vitrine_id !== pid);
      (db.gns || []).forEach((g) => { if (g.association_id === pid) g.association_id = null; });
      ecrireDb(db);
    },

    // ----- Vitrines : page dédiée d'un partenaire ou d'une association -----
    // en démo, les images sont gardées directement (data:) à la place d'un chemin
    urlImage: (c) => c || null,
    async getVitrine(slug) {
      const db = lireDb();
      const v = (db.partenaires || []).find((x) => x.slug === slug);
      if (!v || !(v.actif || moiBrut()?.super_admin || gereVitrine(db, v.id))) return null;
      return avecImagesVitrine(copie(v));
    },
    async mesVitrines() {
      const db = lireDb();
      const u = moiBrut()?.id;
      const ids = (db.vitrine_gerants || []).filter((x) => x.user_id === u).map((x) => x.vitrine_id);
      return copie((db.partenaires || []).filter((p) => ids.includes(p.id))).sort((a, b) => a.nom.localeCompare(b.nom))
        .map((v) => ({ ...avecImagesVitrine(v), brouillon: copie((db.vitrine_brouillons || []).find((b) => b.vitrine_id === v.id) || null) }));
    },
    async getBrouillonVitrine(v) {
      const db = lireDb();
      if (!gereVitrine(db, v) && !moiBrut()?.super_admin) throw new Error('Accès refusé.');
      const b = (db.vitrine_brouillons || []).find((x) => x.vitrine_id === v);
      return b ? { ...copie(b), donnees: avecImagesVitrine(copie(b.donnees)) } : null;
    },
    async enregistrerVitrine(v, d, soumettre = false) {
      const db = lireDb();
      if (!gereVitrine(db, v) && !moiBrut()?.super_admin) throw new Error('Seuls les gérants de cette vitrine peuvent la modifier.');
      const { logo_url, banniere_url, photos_urls, ...donnees } = d;
      if (!donnees.nom?.trim()) throw new Error('Le nom est obligatoire.');
      const url = /^https?:\/\/\S+$/;
      const c = donnees.contenu || {};
      if (donnees.site_url && !url.test(donnees.site_url)) throw new Error('Le site doit commencer par https://');
      if ((c.liens || []).some((l) => !url.test(l.url || ''))) throw new Error('Chaque lien doit commencer par https://');
      if ((c.evenements || []).some((e) => !e.titre?.trim() || !e.date_debut)) throw new Error('Chaque événement a besoin d\'un titre et d\'une date de début.');
      if ((c.bureau || []).some((m) => !m.nom?.trim())) throw new Error('Chaque membre du bureau a besoin d\'un nom.');
      db.vitrine_brouillons ||= [];
      const ancien = db.vitrine_brouillons.find((x) => x.vitrine_id === v);
      const b = {
        vitrine_id: v, donnees, statut: soumettre ? 'soumis' : 'brouillon', motif_refus: soumettre ? null : ancien?.motif_refus || null,
        soumis_le: soumettre ? maintenant() : null, soumis_par: soumettre ? moiBrut().id : null, updated_at: maintenant(),
      };
      if (ancien) Object.assign(ancien, b);
      else db.vitrine_brouillons.push(b);
      ecrireDb(db);
      return b.statut;
    },
    async abandonnerVitrine(v) {
      const db = lireDb();
      if (!gereVitrine(db, v) && !moiBrut()?.super_admin) throw new Error('Accès refusé.');
      db.vitrine_brouillons = (db.vitrine_brouillons || []).filter((x) => x.vitrine_id !== v);
      ecrireDb(db);
    },
    async deposerImageVitrine(v, image) {
      if (!gereVitrine(lireDb(), v) && !moiBrut()?.super_admin) throw new Error('Accès refusé.');
      return lireFichier(image);
    },
    async nbVitrinesAValider() {
      return (await this.listVitrinesAValider()).length;
    },
    async listVitrinesAValider() {
      exigerSuperAdmin();
      const db = lireDb();
      return copie((db.vitrine_brouillons || []).filter((b) => b.statut === 'soumis'))
        .map((b) => ({ ...b, donnees: avecImagesVitrine(b.donnees), vitrine: avecImagesVitrine(copie(db.partenaires.find((p) => p.id === b.vitrine_id))) }));
    },
    async validerVitrine(v) {
      exigerSuperAdmin();
      const db = lireDb();
      const b = (db.vitrine_brouillons || []).find((x) => x.vitrine_id === v);
      if (!b) throw new Error('Rien à valider pour cette vitrine.');
      const p = db.partenaires.find((x) => x.id === v);
      ['nom', 'categorie', 'ville', 'site_url', 'accroche', 'description', 'logo_chemin', 'banniere_chemin', 'accent', 'contenu']
        .forEach((k) => { p[k] = b.donnees[k] ?? null; });
      p.logo_url = p.logo_chemin || null;
      p.contenu ||= {};
      p.valide_le = maintenant();
      db.vitrine_brouillons = db.vitrine_brouillons.filter((x) => x !== b);
      ecrireDb(db);
    },
    async refuserVitrine(v, motif) {
      exigerSuperAdmin();
      if (!motif?.trim()) throw new Error('Indiquez le motif du refus : le gérant en a besoin pour corriger.');
      const db = lireDb();
      const b = (db.vitrine_brouillons || []).find((x) => x.vitrine_id === v && x.statut === 'soumis');
      if (!b) throw new Error('Cette vitrine n\'attend pas de validation.');
      Object.assign(b, { statut: 'refuse', motif_refus: motif.trim(), traite_le: maintenant() });
      ecrireDb(db);
    },
    async listGerants() {
      exigerSuperAdmin();
      return copie(lireDb().vitrine_gerants || []);
    },
    async ajouterGerant(v, userId) {
      exigerSuperAdmin();
      const db = lireDb();
      db.vitrine_gerants ||= [];
      if (!db.vitrine_gerants.some((x) => x.vitrine_id === v && x.user_id === userId)) db.vitrine_gerants.push({ vitrine_id: v, user_id: userId, created_at: maintenant() });
      ecrireDb(db);
    },
    async retirerGerant(v, userId) {
      exigerSuperAdmin();
      const db = lireDb();
      db.vitrine_gerants = (db.vitrine_gerants || []).filter((x) => !(x.vitrine_id === v && x.user_id === userId));
      ecrireDb(db);
    },
    async gnsAssociation(a) {
      const db = lireDb();
      return copie((db.gns || []).filter((g) => g.association_id === a && ['publie', 'archive'].includes(g.statut) && !g.desactive_le))
        .map((g) => ({ ...g, souvenir: g.statut === 'archive' && !!g.modules?.souvenir }))
        .sort((x, y) => (y.date_debut || '').localeCompare(x.date_debut || ''));
    },
    async gnsDeMonAsso(a) {
      const db = lireDb();
      if (!gereVitrine(db, a) && !moiBrut()?.super_admin) return [];
      return copie((db.gns || []).filter((g) => g.association_id === a));
    },
    // ----- Partenaires présents sur un GN (module « partenaires ») -----
    async partenairesDuGn(g) {
      const db = lireDb();
      const gn = db.gns.find((x) => x.id === g);
      if (!gn || !gnVisible(db, gn) || !gn.modules?.partenaires) return [];
      return (db.gn_partenaires || []).filter((l) => l.gn_id === g && l.statut === 'accepte')
        .map((l) => ({ l, p: db.partenaires.find((x) => x.id === l.partenaire_id) })).filter(({ p }) => p?.actif && p.slug)
        .map(({ l, p }) => ({ ...avecImagesVitrine(copie(p)), presence: l.presence, emplacement: moiBrut() && roleDe(db, moiBrut(), g) ? l.emplacement || null : null })).sort((a, b) => a.nom.localeCompare(b.nom));
    },
    async gnsDuPartenaire(v) {
      const db = lireDb();
      return (db.gn_partenaires || []).filter((l) => l.partenaire_id === v && l.statut === 'accepte')
        .map((l) => ({ l, g: db.gns.find((x) => x.id === l.gn_id) }))
        .filter(({ g }) => g && ['publie', 'archive'].includes(g.statut) && !g.desactive_le && g.modules?.partenaires)
        .map(({ l, g }) => ({ ...copie(g), presence: l.presence })).sort((a, b) => (b.date_debut || '').localeCompare(a.date_debut || ''));
    },
    async presencesGn(g) {
      const db = lireDb();
      const p = moiBrut();
      if (!p || !['mj', 'mjplus', 'admin'].includes(roleDe(db, p, g))) return [];
      return copie((db.gn_partenaires || []).filter((l) => l.gn_id === g));
    },
    async presencesVitrine(v) {
      const db = lireDb();
      if (!gereVitrine(db, v) && !moiBrut()?.super_admin) return [];
      return (db.gn_partenaires || []).filter((l) => l.partenaire_id === v).map((l) => ({ ...copie(l), gn: copie(db.gns.find((g) => g.id === l.gn_id)) }));
    },
    async demanderPresence(g, v, presence, message) {
      return lienPartenaire(g, v, presence, message, 'partenaire');
    },
    async inviterPartenaire(g, v, presence, message) {
      return lienPartenaire(g, v, presence, message, 'orga');
    },
    async refuserPresence(g, v, motif) {
      const db = lireDb();
      const l = (db.gn_partenaires || []).find((x) => x.gn_id === g && x.partenaire_id === v);
      if (!l) throw new Error('Demande introuvable');
      if (l.statut === 'demande' && estOrgaPlus(db, g)) Object.assign(l, { statut: 'refuse', motif_refus: motif || null, decide_par: moiBrut().id, decide_le: maintenant(), updated_at: maintenant() });
      else if (l.statut === 'invite' && gereVitrine(db, v)) db.gn_partenaires = db.gn_partenaires.filter((x) => x !== l);
      else throw new Error('Vous ne pouvez pas refuser cette demande');
      ecrireDb(db);
    },
    async logistiquePartenaire(g, v, d, emplacement) {
      const db = lireDb();
      const l = (db.gn_partenaires || []).find((x) => x.gn_id === g && x.partenaire_id === v && x.statut === 'accepte');
      if (!l) throw new Error('Ce partenaire n\'est pas présent sur le GN');
      const p = moiBrut();
      const orga = !!p && ['mj', 'mjplus', 'admin'].includes(roleDe(db, p, g));
      if (!orga && !gereVitrine(db, v)) throw new Error('Vous ne pouvez pas modifier ces infos');
      const propre = { electricite: d?.electricite === true, repas: d?.repas === true, couchage: d?.couchage === true };
      ['arrivee_jour', 'depart_jour'].forEach((k) => { if (/^\d{4}-\d{2}-\d{2}$/.test(d?.[k] || '')) propre[k] = d[k]; });
      ['arrivee_heure', 'depart_heure'].forEach((k) => { if (/^\d{2}:\d{2}/.test(d?.[k] || '')) propre[k] = d[k].slice(0, 5); });
      if (propre.arrivee_jour && propre.depart_jour && propre.depart_jour < propre.arrivee_jour) throw new Error('Le départ est avant l\'arrivée');
      const besoins = String(d?.besoins ?? '').trim().slice(0, 1000);
      if (besoins) propre.besoins = besoins;
      l.logistique = propre;
      if (orga) l.emplacement = (emplacement || '').trim().slice(0, 200) || null;
      l.updated_at = maintenant();
      ecrireDb(db);
    },
    async retirerPresence(g, v) {
      const db = lireDb();
      const l = (db.gn_partenaires || []).find((x) => x.gn_id === g && x.partenaire_id === v);
      if (!l) return;
      if (!estOrgaPlus(db, g) && !(gereVitrine(db, v) && l.statut !== 'refuse')) throw new Error('Vous ne pouvez pas retirer cette présence');
      db.gn_partenaires = db.gn_partenaires.filter((x) => x !== l);
      ecrireDb(db);
    },
    async creerGnAsso(asso, nom, slug) {
      const db = lireDb();
      const a = db.partenaires.find((p) => p.id === asso);
      if (!a || a.genre !== 'association' || !a.peut_creer_gn || !gereVitrine(db, asso)) throw new Error('Votre association n\'a pas le droit de créer des GN : demandez-le à l’admin ForgeRôle.');
      if (!nom?.trim()) throw new Error('Le nom du GN est obligatoire.');
      if (!/^[a-z0-9-]+$/.test(slug || '')) throw new Error('Adresse invalide : lettres minuscules, chiffres et tirets seulement.');
      if (db.gns.some((g) => g.slug === slug)) throw new Error('Cette adresse est déjà prise par un autre GN.');
      const g = { id: id(), nom: nom.trim(), slug, statut: 'brouillon', points_competences: 10, modules: {}, association_id: asso, created_at: maintenant() };
      db.gns.push(g);
      db.participations.push({ gn_id: g.id, user_id: moiBrut().id, role: 'mjplus', inscription_valide_le: maintenant(), created_at: maintenant() });
      ecrireDb(db);
      return g.id;
    },
    async publierGnAsso(gid, statut) {
      const db = lireDb();
      const g = db.gns.find((x) => x.id === gid);
      const a = g && db.partenaires.find((p) => p.id === g.association_id);
      if (!a?.peut_creer_gn || !gereVitrine(db, a.id) || !['brouillon', 'publie'].includes(statut) || !['brouillon', 'publie'].includes(g.statut)) {
        throw new Error('Seul l’admin ForgeRôle publie, archive ou renomme l\'adresse d\'un GN.');
      }
      g.statut = statut;
      ecrireDb(db);
    },

    async reglerModules(gid, modules) {
      const db = lireDb();
      if (!moiBrut().super_admin && participation(db, moiBrut().id, gid)?.role !== 'mjplus') throw new Error('Réservé aux ORGA+ de ce GN.');
      db.gns.find((x) => x.id === gid).modules = copie(modules);
      ecrireDb(db);
    },

    // ----- Discord d'un GN (public seulement si l'ORGA+ le veut) -----
    async getDiscord(g = gn) {
      const db = lireDb();
      const d = (db.gn_discord || []).find((x) => x.gn_id === g);
      if (!d) return null;
      const p = moiBrut();
      const membre = p && (p.super_admin || (db.participations || []).some((x) => x.gn_id === g && x.user_id === p.id));
      return d.public || membre ? copie(d) : null;
    },
    async saveDiscord({ url, public: pub }) {
      exigerMjPlus();
      if (url && !/^https:\/\//.test(url)) throw new Error('Le lien Discord doit commencer par https://');
      const db = lireDb();
      db.gn_discord = (db.gn_discord || []).filter((x) => x.gn_id !== G());
      if (url) db.gn_discord.push({ gn_id: G(), url, public: !!pub });
      ecrireDb(db);
    },

    // ----- Bot Discord : seulement sur le vrai site (il faut la fonction serveur) -----
    async discordLien() { throw new Error('Le bot Discord ne fonctionne pas en démo : essayez-le sur test.forgerole.fr.'); },
    async discordRetour() { throw new Error('Le bot Discord ne fonctionne pas en démo.'); },
    async getMonDiscord() { return null; },
    async delierDiscord() {},
    async discordMessagesPrives() {},
    async discordSalons() { return { salons: [] }; },
    async discordConfigurer() { throw new Error('Le bot Discord ne fonctionne pas en démo.'); },
    async discordSynchroniser() {},
    async discordAnnonceForge() { throw new Error('Le bot Discord ne fonctionne pas en démo.'); },
    async discordSalonsGroupes() { throw new Error('Le bot Discord ne fonctionne pas en démo.'); },
    async discordDeconnecter() {},
    async discordAnimation() { throw new Error('Le bot Discord ne fonctionne pas en démo.'); },
    async discordInstallerForge() { throw new Error('Le bot Discord ne fonctionne pas en démo.'); },
    async discordDeconnecterForge() {},

    // ----- Lettres d'infos par e-mail -----
    async nbDestinatairesLettre({ gn: g = null, cible }) {
      return destinatairesLettre(lireDb(), g, cible).length;
    },
    async envoyerLettre({ gn: g = null, cible, sujet, corps }) {
      if (g) { if (g !== gn) throw new Error('Ouvrez d\'abord ce GN.'); exigerDroit('annonces'); } else exigerSuperAdmin();
      sujet = (sujet || '').trim();
      corps = (corps || '').trim();
      if (!sujet || !corps) throw new Error('Le sujet et le message sont obligatoires.');
      const db = lireDb();
      db.lettres ||= [];
      if (db.lettres.filter((l) => (l.gn_id || null) === g && Date.now() - new Date(l.created_at).getTime() < 864e5).length >= 5) {
        throw new Error('Pas plus de 5 lettres par jour : réessayez demain.');
      }
      const nomGn = g ? db.gns.find((x) => x.id === g)?.nom : null;
      const pied = !g && cible === 'tous' ? 'Message d\'information sur le service ForgeRôle, envoyé à tous les comptes.'
        : !g ? 'Vous recevez la lettre d\'infos de ForgeRôle parce que vous l\'avez demandée. Pour ne plus la recevoir : Mon profil, onglet « Préférences », rubrique « Lettres d\'infos ».'
          : `Vous recevez ce message parce que vous êtes inscrit(e) à ${nomGn} sur ForgeRôle. Pour ne plus recevoir les lettres des GN : Mon profil, onglet « Préférences », rubrique « Lettres d'infos ».`;
      const dest = destinatairesLettre(db, g, cible);
      dest.forEach((p) => ajouterCourriel(db, {
        userId: p.id, a: p.email, sujet: g ? `[${nomGn}] ${sujet}` : sujet, corps: `${corps}\n\n—\n${pied}`, motif: 'lettre',
        lien: g ? `espace.html?gn=${db.gns.find((x) => x.id === g)?.slug}#accueil` : 'espace.html#profil/preferences', bouton: g ? 'Ouvrir mon espace' : 'Gérer mes lettres d\'infos',
      }));
      db.lettres.push({ id: id(), gn_id: g, cible, sujet, corps, nb: dest.length, auteur: moiBrut().id, created_at: maintenant() });
      ecrireDb(db);
      return dest.length;
    },
    async listLettres({ gn: g = null } = {}) {
      if (g) exigerDroit('annonces'); else exigerSuperAdmin();
      return copie((lireDb().lettres || []).filter((l) => (l.gn_id || null) === g)).sort((a, b) => b.created_at.localeCompare(a.created_at));
    },

    async listCourriels() {
      exigerSuperAdmin();
      return copie(lireDb().courriels || []).sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 50);
    },
    async supprimerDemande(demandeId) {
      exigerTraiterDemande(demandeId);
      const db = lireDb();
      db.demandes = db.demandes.filter((y) => y.id !== demandeId);
      db.demande_messages = (db.demande_messages || []).filter((m) => m.demande_id !== demandeId);
      ecrireDb(db);
    },

    async setSuperAdmin(userId, oui) {
      exigerAdmin();
      if (userId === moi().id) throw new Error('Vous ne pouvez pas changer votre propre statut d’admin ForgeRôle.');
      const db = lireDb();
      db.profiles.find((p) => p.id === userId).super_admin = !!oui;
      ecrireDb(db);
    },
    async saveProfile(pid, d) {
      const db = lireDb();
      const p = db.profiles.find((x) => x.id === pid);
      if (!p) throw new Error('Profil introuvable.');
      if (pid !== moi()?.id && niveau() < 2) throw new Error('Réservé aux ORGA+.');
      const champs = { ...d };
      if (pid !== moi()?.id) { delete champs.consentement_sante_le; delete champs.accord_parental_le; delete champs.pseudo; delete champs.afficher_pseudo; }
      const accord = 'consentement_sante_le' in champs ? champs.consentement_sante_le : p.consentement_sante_le;
      if (!accord && p.consentement_sante_le) { champs.sante = null; champs.regime = null; }
      const sante = 'sante' in champs ? champs.sante : p.sante;
      const regime = 'regime' in champs ? champs.regime : p.regime;
      if (!accord && ((sante || '').trim() || (regime && regime !== 'Aucun')) && (sante !== p.sante || regime !== p.regime)) {
        throw new Error('Cochez la case d\'accord pour enregistrer des informations de santé ou un régime alimentaire.');
      }
      const naissance = 'date_naissance' in champs ? champs.date_naissance : p.date_naissance;
      const parental = 'accord_parental_le' in champs ? champs.accord_parental_le : p.accord_parental_le;
      if (pid === moi()?.id && naissance && ageA(naissance, new Date().toISOString().slice(0, 10)) < 15 && !parental) {
        throw new Error('Moins de 15 ans : l\'accord d\'un parent ou tuteur légal est obligatoire.');
      }
      ['role', 'super_admin', 'inscription_valide_le', 'inscription_valide_par', 'liste_attente', 'remarques_gn', 'inscrit_le', 'email', 'trombi_accord'].forEach((k) => delete champs[k]);
      const modifiePerso = PERSONNEL.some((k) => k in champs && champs[k] !== p[k]);
      Object.assign(p, champs);
      if (modifiePerso) p.coordonnees_maj_le = maintenant().slice(0, 10);
      // si la personne modifie elle-même ses infos, ses inscriptions repassent à valider dans tous ses GN
      if (pid === moi()?.id && !p.super_admin && modifiePerso) {
        db.participations.forEach((x) => {
          if (x.user_id === pid && NIVEAU[roleDe(db, p, x.gn_id)] < 2) { x.inscription_valide_le = null; x.inscription_valide_par = null; }
        });
      }
      ecrireDb(db);
    },

    // ----- Personnages -----
    // ----- Fiches PNJ -----
    async listFichesPnj() {
      return copie((lireDb().fiches_pnj || []).filter((f) => duGn(f) && (f.user_id === moi()?.id || peutGerer(f.user_id))));
    },
    async getFichePnj(userId) {
      if (userId !== moi()?.id && !peutGerer(userId)) return null;
      return copie((lireDb().fiches_pnj || []).find((f) => duGn(f) && f.user_id === userId) || null);
    },
    async saveFichePnj(userId, champs) {
      if (userId !== moi()?.id && !peutGerer(userId)) throw new Error('Accès refusé.');
      const db = lireDb();
      if (participation(db, userId)?.role !== 'pnj') throw new Error('Cette personne n\'est pas PNJ dans ce GN.');
      db.fiches_pnj ||= [];
      let f = db.fiches_pnj.find((x) => duGn(x) && x.user_id === userId);
      if (!f) { f = { gn_id: G(), user_id: userId }; db.fiches_pnj.push(f); }
      Object.assign(f, { champs, updated_at: maintenant() });
      ecrireDb(db);
    },
    // Mon perso du GN dont le GN courant est la suite (null s'il n'y en a pas)
    async getPersonnagePrecedent() {
      const db = lireDb();
      const g = db.gns.find((x) => x.id === G());
      if (!g?.suite_de) return null;
      const p = db.personnages.find((x) => x.gn_id === g.suite_de && x.joueur_id === moi()?.id);
      return p ? { ...copie(p), gn_nom: db.gns.find((x) => x.id === g.suite_de)?.nom, annees_ecoulees: g.annees_ecoulees || 0 } : null;
    },
    async importerPerso() {
      const db = lireDb();
      const g = db.gns.find((x) => x.id === G());
      const moiId = moi()?.id;
      if (!g?.suite_de) throw new Error('Ce GN ne fait suite à aucun autre GN.');
      const ancien = db.personnages.find((x) => x.gn_id === g.suite_de && x.joueur_id === moiId);
      if (!ancien) throw new Error('Vous n\'aviez pas de personnage dans le GN précédent.');
      if (ancien.vivant === false) throw new Error('Ce personnage est mort : il ne peut pas être repris.');
      if (db.personnages.some((x) => duGn(x) && x.joueur_id === moiId)) throw new Error('Vous avez déjà un personnage dans ce GN.');
      const part = participation(db, moiId);
      if (part?.role !== 'joueur' || part.liste_attente) throw new Error('Vous pourrez créer votre personnage quand votre inscription de joueur sera sortie de la liste d\'attente.');
      const archAncien = db.archetypes.find((a) => a.id === ancien.archetype_id);
      const arch = archAncien && db.archetypes.find((a) => duGn(a) && a.nom.toLowerCase() === archAncien.nom.toLowerCase());
      const champs = { ...(ancien.champs || {}) };
      if (ancien.concept && !champs.concept) champs.concept = ancien.concept;
      if (ancien.description && !champs.description) champs.description = ancien.description;
      db.personnages.push({
        id: id(), gn_id: G(), joueur_id: moiId, nom: ancien.nom, champs, vivant: true,
        age: ancien.age == null ? null : Number(ancien.age) + Number(g.annees_ecoulees || 0),
        archetype_id: arch?.id || null, sexe: ancien.sexe || null, importe_de: ancien.id, competences: [], statut: 'brouillon', updated_at: maintenant(),
      });
      ecrireDb(db);
    },
    async getPersonnage(joueurId) {
      if (joueurId !== moi()?.id && !peutGerer(joueurId)) return null;
      return copie(liste('personnages').find((p) => p.joueur_id === joueurId) || null);
    },
    async savePersonnage(joueurId, d) {
      const db = lireDb();
      const estMj = niveau() >= 1;
      if (!estMj && joueurId !== moi()?.id) throw new Error('Accès refusé.');
      if (!participe(joueurId)) throw new Error('Cette personne ne participe pas à ce GN.');
      if (estMj) exigerGerer(joueurId);
      const comps = db.competences.filter(duGn);
      const ev = db.gns.find((g) => g.id === G());
      let p = db.personnages.find((x) => duGn(x) && x.joueur_id === joueurId);
      d = { ...d };
      ['valide_referent_le', 'valide_referent_par', 'valide_mjplus_le', 'valide_mjplus_par', 'gn_id', 'joueur_id'].forEach((k) => delete d[k]);
      if (d.statut === 'valide') d.statut = 'soumis'; // « validée » ne s'obtient que par la double validation
      if (d.sexe && !['homme', 'femme', 'non_genre'].includes(d.sexe)) throw new Error('Sexe du personnage invalide.');
      if (d.archetype_id && !db.archetypes.some((a) => a.id === d.archetype_id && duGn(a))) throw new Error('Archétype d\'un autre GN.');
      if (d.competences && d.competences.some((cid) => !comps.some((c) => c.id === cid))) throw new Error('Une compétence choisie n\'appartient pas à ce GN.');
      if (!estMj && !p) {
        const part = participation(db, joueurId);
        if (part?.role !== 'joueur' || part.liste_attente) throw new Error('Vous pourrez créer votre personnage quand votre inscription de joueur sera sortie de la liste d\'attente.');
      }
      if (!estMj) {
        if (p && (p.statut === 'valide' || p.valide_referent_le || p.valide_mjplus_le)) {
          throw new Error('Votre fiche est en cours de validation ou validée par les ORGA : elle ne peut plus être modifiée.');
        }
        delete d.commentaire_mj;
        delete d.archetype_id;
        delete d.vivant;
        delete d.importe_de;
        const arch = p?.archetype_id || null;
        const choisies = [...new Set(d.competences || [])].map((cid) => comps.find((c) => c.id === cid));
        if (choisies.some((c) => !c || (c.archetype_id && c.archetype_id !== arch))) {
          throw new Error('Une compétence choisie n\'est pas disponible pour votre archétype.');
        }
        const ids = new Set(choisies.map((c) => c.id));
        if (choisies.some((c) => c.prerequis_id && !ids.has(c.prerequis_id))) {
          throw new Error('Une compétence choisie demande une compétence préalable que vous n\'avez pas.');
        }
        const total = choisies.reduce((t, c) => t + c.cout, 0);
        const budget = ev.points_competences ?? 10;
        if (total > budget) throw new Error(`Trop de points dépensés (${total} sur ${budget}).`);
      } else if (niveau() < 2 && d.competences) {
        const total = d.competences.map((cid) => comps.find((c) => c.id === cid)).filter(Boolean).reduce((t, c) => t + c.cout, 0);
        const budget = ev.points_competences ?? 10;
        if (total > budget) throw new Error(`Trop de points dépensés (${total} sur ${budget}). Seul un ORGA+ peut dépasser le budget.`);
      }
      if (!p) {
        p = { id: id(), gn_id: G(), joueur_id: joueurId, competences: [], statut: 'brouillon' };
        db.personnages.push(p);
      }
      Object.assign(p, d, { updated_at: maintenant() });
      ecrireDb(db);
    },
    async listPersonnages() {
      exigerMj();
      return copie(liste('personnages')).filter((p) => peutGerer(p.joueur_id));
    },
    // type : 'referent' ou 'mjplus' ; oui = false retire la validation
    async validerPerso(joueurId, type, oui) {
      const db = lireDb();
      const p = db.personnages.find((x) => duGn(x) && x.joueur_id === joueurId);
      if (!p) throw new Error('Pas de fiche à valider.');
      appliquerValidation(p, type, oui);
      p.statut = p.valide_referent_le && p.valide_mjplus_le ? 'valide' : (p.statut === 'valide' ? 'soumis' : p.statut);
      ecrireDb(db);
    },
    async deverrouillerPerso(joueurId) {
      exigerGerer(joueurId);
      const db = lireDb();
      const p = db.personnages.find((x) => duGn(x) && x.joueur_id === joueurId);
      Object.assign(p, { valide_referent_le: null, valide_referent_par: null, valide_mjplus_le: null, valide_mjplus_par: null, statut: 'soumis' });
      ecrireDb(db);
    },

    // ----- BG -----
    async listBg(joueurId) {
      const tout = lireDb().bg_fichiers.filter(bgVisible);
      return copie(joueurId ? tout.filter((b) => b.joueur_id === joueurId) : tout)
        .sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async uploadBg(joueurId, file) {
      exigerGerer(joueurId);
      const url = await lireFichier(file);
      const db = lireDb();
      db.bg_fichiers.push({ id: id(), gn_id: G(), joueur_id: joueurId, nom: file.name, url, created_at: maintenant() });
      ecrireDb(db);
    },
    async deleteBg(item) {
      exigerDroit('suppression');
      const db = lireDb();
      db.bg_fichiers = db.bg_fichiers.filter((b) => !(b.id === item.id && duGn(b)));
      ecrireDb(db);
    },
    async bgUrl(item) {
      if (!bgVisible(item)) throw new Error('Accès refusé.');
      return item.url;
    },
    async validerBg(item, type, oui) {
      const db = lireDb();
      const b = db.bg_fichiers.find((x) => x.id === item.id && duGn(x));
      if (!b) throw new Error('BG introuvable.');
      appliquerValidation(b, type, oui);
      ecrireDb(db);
    },

    // ----- Archétypes et compétences -----
    async listArchetypes() {
      exigerMembre();
      return copie(liste('archetypes')).sort((a, b) => a.nom.localeCompare(b.nom));
    },
    async saveArchetype(d) {
      exigerDroit('regles');
      const db = lireDb();
      if (db.archetypes.some((a) => duGn(a) && a.nom.toLowerCase() === d.nom.toLowerCase() && a.id !== d.id)) throw new Error('Cet archétype existe déjà.');
      if (d.id) Object.assign(db.archetypes.find((a) => a.id === d.id && duGn(a)), d);
      else db.archetypes.push({ ...d, id: id(), gn_id: G() });
      ecrireDb(db);
    },
    async deleteArchetype(aid) {
      exigerDroit('regles');
      const db = lireDb();
      db.archetypes = db.archetypes.filter((a) => !(a.id === aid && duGn(a)));
      db.competences.forEach((c) => { if (c.archetype_id === aid) c.archetype_id = null; });
      db.personnages.forEach((p) => { if (p.archetype_id === aid) p.archetype_id = null; });
      ecrireDb(db);
    },
    async listCompetences() {
      exigerMembre();
      return copie(liste('competences')).sort((a, b) => a.cout - b.cout || a.nom.localeCompare(b.nom));
    },
    async saveCompetence(d) {
      exigerDroit('regles');
      const db = lireDb();
      if (d.archetype_id && !db.archetypes.some((a) => a.id === d.archetype_id && duGn(a))) throw new Error('Archétype d\'un autre GN.');
      if (d.prerequis_id && !db.competences.some((c) => c.id === d.prerequis_id && duGn(c))) throw new Error('Prérequis d\'un autre GN.');
      if (d.id) Object.assign(db.competences.find((c) => c.id === d.id && duGn(c)), d);
      else db.competences.push({ ...d, id: id(), gn_id: G() });
      ecrireDb(db);
    },
    async deleteCompetence(cid) {
      exigerDroit('regles');
      const db = lireDb();
      db.competences = db.competences.filter((c) => !(c.id === cid && duGn(c)));
      ecrireDb(db);
    },

    // ----- Fiche secrète ORGA -----
    async getSecret(joueurId) {
      if (!peutGerer(joueurId)) return null;
      return copie(liste('secrets_mj').find((x) => x.joueur_id === joueurId) || null);
    },
    async listSecrets() {
      exigerMj();
      return copie(liste('secrets_mj')).filter((x) => peutGerer(x.joueur_id));
    },
    async saveSecret(joueurId, d) {
      exigerGerer(joueurId);
      const db = lireDb();
      db.secrets_mj ||= [];
      let x = db.secrets_mj.find((y) => duGn(y) && y.joueur_id === joueurId);
      if (!x) { x = { gn_id: G(), joueur_id: joueurId }; db.secrets_mj.push(x); }
      Object.assign(x, d, { updated_at: maintenant() });
      ecrireDb(db);
    },

    async deleteAccount(joueurId) {
      exigerAdmin();
      if (joueurId === moi().id) throw new Error('Vous ne pouvez pas supprimer votre propre compte.');
      const db = lireDb();
      const garder = (x) => x.joueur_id !== joueurId;
      db.users = db.users.filter((u) => u.id !== joueurId);
      db.profiles = db.profiles.filter((p) => p.id !== joueurId);
      db.participations = db.participations.filter((x) => x.user_id !== joueurId);
      db.personnages = db.personnages.filter(garder);
      db.bg_fichiers = db.bg_fichiers.filter(garder);
      db.secrets_mj = (db.secrets_mj || []).filter(garder);
      db.taches_faites = (db.taches_faites || []).filter(garder);
      db.referents = (db.referents || []).filter((r) => r.joueur_id !== joueurId && r.mj_id !== joueurId);
      ecrireDb(db);
    },

    // ----- Espace privé ORGA -----
    async listMjFichiers() {
      exigerMj();
      return copie(liste('mj_fichiers')).sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async uploadMjFichier({ categorie, titre, description, auteur, file }) {
      exigerMj();
      const url = await lireFichier(file);
      const db = lireDb();
      (db.mj_fichiers ||= []).push({ id: id(), gn_id: G(), categorie, titre, description, auteur, nom: file.name, url, created_at: maintenant() });
      ecrireDb(db);
    },
    async deleteMjFichier(item) {
      exigerDroit('suppression');
      const db = lireDb();
      db.mj_fichiers = db.mj_fichiers.filter((f) => !(f.id === item.id && duGn(f)));
      ecrireDb(db);
    },
    async mjFichierUrl(item) {
      exigerMj();
      if (!duGn(item)) throw new Error('Accès refusé.');
      return item.url;
    },

    // ----- Tâches des joueurs -----
    async listTaches() {
      exigerMembre();
      return copie(liste('taches').filter(ciblePourMoi)).sort((a, b) => a.ordre - b.ordre);
    },
    async saveTache(d) {
      exigerMjPlus();
      const db = lireDb();
      if ('cible_groupes' in d) d = { ...d, cible_groupes: verifierCible(db, d.cible_groupes) };
      if (d.id) Object.assign(db.taches.find((t) => t.id === d.id && duGn(t)), d);
      else db.taches.push({ ...d, id: id(), gn_id: G() });
      ecrireDb(db);
    },
    async deleteTache(tid) {
      exigerMjPlus();
      const db = lireDb();
      db.taches = db.taches.filter((t) => !(t.id === tid && duGn(t)));
      db.taches_faites = (db.taches_faites || []).filter((f) => f.tache_id !== tid);
      ecrireDb(db);
    },
    async listTachesFaites() {
      return copie(liste('taches_faites')).filter((f) => f.joueur_id === moi()?.id || peutGerer(f.joueur_id));
    },
    async cocherTache(tacheId, joueurId, oui) {
      if (joueurId !== moi()?.id) exigerGerer(joueurId);
      exigerMembre();
      const db = lireDb();
      if (!db.taches.some((t) => t.id === tacheId && duGn(t))) throw new Error('Tâche introuvable.');
      db.taches_faites = (db.taches_faites || []).filter((f) => !(f.tache_id === tacheId && f.joueur_id === joueurId));
      if (oui) db.taches_faites.push({ gn_id: G(), tache_id: tacheId, joueur_id: joueurId, fait_le: maintenant() });
      ecrireDb(db);
    },

    // ----- Équipe orga (page publique du GN) -----
    async listEquipe() {
      const g = gnPublic();
      return copie((lireDb().equipe || []).filter((m) => m.gn_id === g?.id)).sort((a, b) => a.ordre - b.ordre || a.nom.localeCompare(b.nom));
    },
    async saveEquipe(d, photo) {
      exigerMjPlus();
      const champs = { ...d };
      if (photo) champs.photo_url = await lireFichier(photo);
      const db = lireDb();
      db.equipe ||= [];
      if (champs.id) Object.assign(db.equipe.find((m) => m.id === champs.id && duGn(m)), champs);
      else db.equipe.push({ ...champs, id: id(), gn_id: G() });
      ecrireDb(db);
    },
    async deleteEquipe(item) {
      exigerMjPlus();
      const db = lireDb();
      db.equipe = db.equipe.filter((m) => !(m.id === item.id && duGn(m)));
      ecrireDb(db);
    },

    // ----- Lot J : outils des orgas (comme dans la vraie base) -----
    // Liens entre persos
    async listLiens() {
      exigerMj();
      return copie(liste('liens_persos'));
    },
    async saveLien(d) {
      exigerMj();
      const db = lireDb();
      if (!participe(d.de) || !participe(d.vers)) throw new Error('Ces personnes ne participent pas à ce GN.');
      if (d.de === d.vers) throw new Error('Un lien relie deux personnages différents.');
      db.liens_persos ||= [];
      const existant = d.id && db.liens_persos.find((x) => x.id === d.id && duGn(x));
      if (existant) Object.assign(existant, d);
      else db.liens_persos.push({ reciproque: true, connu: true, ...d, id: id(), gn_id: G(), created_at: maintenant() });
      ecrireDb(db);
    },
    async deleteLien(lid) {
      exigerMj();
      const db = lireDb();
      db.liens_persos = (db.liens_persos || []).filter((x) => !(x.id === lid && duGn(x)));
      ecrireDb(db);
    },
    async mesLiens() {
      const db = lireDb();
      const moiId = moi()?.id;
      if (!moduleActif(db, 'liens') || !participe(moiId)) return [];
      return (db.liens_persos || []).filter((l) => duGn(l) && l.connu && (l.de === moiId || (l.reciproque && l.vers === moiId))).map((l) => {
        const autre = l.de === moiId ? l.vers : l.de;
        const pr = db.profiles.find((x) => x.id === autre);
        return { id: l.id, type: l.type, description: l.description, autre_perso: db.personnages.find((x) => duGn(x) && x.joueur_id === autre)?.nom || 'Personnage sans nom', autre_joueur: nomMontreTexte(pr, orgaDe(db)) };
      });
    },
    async persosCarte() {
      exigerMj();
      const db = lireDb();
      return db.participations.filter((x) => duGn(x) && x.role === 'joueur').map((x) => {
        const pr = db.profiles.find((y) => y.id === x.user_id);
        const pe = db.personnages.find((y) => duGn(y) && y.joueur_id === x.user_id);
        return { joueur_id: x.user_id, joueur: `${pr?.prenom || ''} ${pr?.nom || ''}`.trim(), perso: pe?.nom || null, vivant: pe?.vivant !== false };
      });
    },
    // Paiements
    async listPaiements() {
      exigerDroit('paiements');
      const db = lireDb();
      const ouvertes = !!moiBrut()?.super_admin || !coordonneesFermees(db.gns.find((g) => g.id === gn));
      return db.participations.filter((x) => duGn(x) && ['joueur', 'pnj'].includes(x.role)).map((x) => {
        const pr = db.profiles.find((y) => y.id === x.user_id) || {};
        const pa = (db.paiements || []).find((y) => duGn(y) && y.user_id === x.user_id) || {};
        return { user_id: x.user_id, prenom: pr.prenom, nom: pr.nom, email: ouvertes ? pr.email : null, role: x.role, liste_attente: !!x.liste_attente,
          montant_du: pa.montant_du ?? null, montant_paye: pa.montant_paye ?? 0, moyen: pa.moyen || null, reference: pa.reference || null, note: pa.note || null, maj_le: pa.maj_le || null,
          solidaire_statut: pa.solidaire_statut || null, solidaire_prix: pa.solidaire_prix ?? null };
      }).sort((a, b) => (a.nom || '').localeCompare(b.nom || ''));
    },
    async savePaiement(userId, d) {
      exigerDroit('paiements');
      if (!participe(userId)) throw new Error('Cette personne ne participe pas à ce GN.');
      const db = lireDb();
      db.paiements ||= [];
      let pa = db.paiements.find((y) => duGn(y) && y.user_id === userId);
      const payeAvant = pa?.montant_paye || 0;
      if (!pa) { pa = { gn_id: G(), user_id: userId, montant_paye: 0 }; db.paiements.push(pa); }
      ['montant_du', 'montant_paye', 'moyen', 'reference', 'note'].forEach((k) => { if (k in d) pa[k] = d[k]; });
      if (pa.montant_du != null && pa.montant_du < 0) throw new Error('Montant invalide.');
      // payer après une proposition, c'est l'accepter
      if (pa.solidaire_statut === 'propose' && pa.montant_paye > 0 && !payeAvant) Object.assign(pa, { solidaire_statut: 'accepte', montant_du: pa.solidaire_prix });
      Object.assign(pa, { maj_le: maintenant(), maj_par: moi().id });
      ecrireDb(db);
    },
    // PAF solidaire : mêmes règles que demander_solidaire, proposer_solidaire et repondre_solidaire (schema.sql)
    async solidaireRestantes(gid = G()) {
      const db = lireDb();
      const g = db.gns.find((x) => x.id === gid);
      if (!g?.modules?.solidaire || !g.modules.paiements || g.solidaire_places == null) return null;
      return Math.max(0, g.solidaire_places - (db.paiements || []).filter((x) => x.gn_id === gid && ['propose', 'accepte'].includes(x.solidaire_statut) && ['joueur', 'pnj'].includes(participation(db, x.user_id, gid)?.role)).length);
    },
    async demanderSolidaire(gid = G()) {
      const db = lireDb();
      const g = db.gns.find((x) => x.id === gid);
      const uid = moiBrut()?.id;
      if (!g?.modules?.solidaire || !g.modules.paiements) throw new Error('Ce GN ne propose pas de PAF solidaire');
      if (!['joueur', 'pnj'].includes(participation(db, uid, gid)?.role)) throw new Error('Vous n\'êtes pas inscrit à ce GN');
      db.paiements ||= [];
      let pa = db.paiements.find((x) => x.gn_id === gid && x.user_id === uid);
      if (pa?.solidaire_statut === 'refuse') throw new Error('L\'orga a déjà répondu à votre demande : écrivez-lui pour en reparler');
      if (pa?.solidaire_statut) return pa.solidaire_statut;
      if (pa?.montant_paye > 0) throw new Error('Vous avez déjà payé : écrivez aux orgas');
      if (await this.solidaireRestantes(gid) === 0) throw new Error('Toutes les places en PAF solidaire sont prises : écrivez aux orgas pour en parler');
      if (!pa) { pa = { gn_id: gid, user_id: uid, montant_paye: 0 }; db.paiements.push(pa); }
      Object.assign(pa, { solidaire_statut: 'demande', solidaire_prix: null, maj_le: maintenant() });
      ecrireDb(db);
      return 'demande';
    },
    async proposerSolidaire(userId, prix) {
      exigerDroit('paiements');
      const db = lireDb();
      const g = db.gns.find((x) => x.id === G());
      const pa = (db.paiements || []).find((x) => duGn(x) && x.user_id === userId);
      if (prix != null && !(prix >= 0)) throw new Error('Montant invalide');
      if (!pa?.solidaire_statut || !participe(userId)) throw new Error('Cette personne n\'a pas (ou plus) de demande en cours');
      if (pa.solidaire_statut === 'accepte') throw new Error('La PAF solidaire est déjà acceptée : modifiez le montant attendu dans le tableau');
      const statut = prix == null ? 'refuse' : participation(db, userId).role === 'joueur' && prix === g.solidaire_prix ? 'accepte' : 'propose';
      Object.assign(pa, { solidaire_statut: statut, solidaire_prix: prix ?? null, maj_le: maintenant() }, statut === 'accepte' ? { montant_du: prix } : {});
      ecrireDb(db);
      return statut;
    },
    async repondreSolidaire(ok) {
      const db = lireDb();
      const pa = (db.paiements || []).find((x) => duGn(x) && x.user_id === moi()?.id);
      if (ok && pa?.solidaire_statut !== 'propose') throw new Error('Aucun tarif ne vous est proposé en ce moment');
      if (!ok && [undefined, null, 'refuse'].includes(pa?.solidaire_statut)) throw new Error('Vous n\'avez pas de demande en cours');
      if (pa.montant_paye > 0) throw new Error('Vous avez déjà payé : écrivez aux orgas');
      if (ok) Object.assign(pa, { solidaire_statut: 'accepte', montant_du: pa.solidaire_prix });
      else Object.assign(pa, { montant_du: pa.solidaire_statut === 'accepte' ? null : pa.montant_du, solidaire_statut: null, solidaire_prix: null });
      ecrireDb(db);
    },
    async monPaiement() {
      const db = lireDb();
      if (!moduleActif(db, 'paiements')) return null;
      return copie((db.paiements || []).find((y) => duGn(y) && y.user_id === moi()?.id) || null);
    },
    // Lot U : dotations de matériel
    async listDotations() {
      exigerMembre();
      const db = lireDb();
      if (niveau() < 1 && !moduleActif(db, 'dotations')) return [];
      return copie((db.dotations || []).filter((d) => duGn(d) && (niveau() >= 1 || d.user_id === moi().id
        || (d.source === 'groupe' ? dansGroupe(db, d.groupe_id) : d.source !== 'special'))));
    },
    async saveDotation({ id: did, ...d }) {
      exigerDroit('dotations');
      const db = lireDb();
      db.dotations ||= [];
      const champs = {};
      ['source', 'pour', 'competence_id', 'archetype_id', 'user_id', 'groupe_id', 'objet', 'quantite', 'note'].forEach((k) => { if (k in d) champs[k] = d[k]; });
      if (champs.groupe_id && !(db.groupes || []).some((x) => x.id === champs.groupe_id && duGn(x))) throw new Error('Groupe d\'un autre GN');
      if (champs.source === 'groupe') champs.pour = 'tous';
      if (!String(champs.objet ?? 'x').trim()) throw new Error('Indiquez l\'objet.');
      if (champs.user_id && !participe(champs.user_id)) throw new Error('Cette personne ne participe pas à ce GN.');
      if (champs.objet) champs.objet = champs.objet.trim();
      if (did) Object.assign(db.dotations.find((x) => x.id === did && duGn(x)), champs);
      else db.dotations.push({ pour: 'joueurs', quantite: 1, ...champs, id: id(), gn_id: G(), created_at: maintenant() });
      ecrireDb(db);
    },
    async deleteDotation(did) {
      exigerDroit('dotations');
      const db = lireDb();
      db.dotations = (db.dotations || []).filter((x) => !(x.id === did && duGn(x)));
      ecrireDb(db);
    },
    async listRemisesDotations() {
      const db = lireDb();
      return copie((db.dotations_remises || []).filter((r) => duGn(r) && (niveau() >= 1 || (r.user_id === moi()?.id && moduleActif(db, 'dotations')))));
    },
    async setRemiseDotation(userId, remis) {
      exigerMj();
      if (!participe(userId)) throw new Error('Cette personne ne participe pas à ce GN.');
      const db = lireDb();
      db.dotations_remises = (db.dotations_remises || []).filter((r) => !(duGn(r) && r.user_id === userId));
      if (remis) db.dotations_remises.push({ gn_id: G(), user_id: userId, remis_le: maintenant(), remis_par: moi().id });
      ecrireDb(db);
    },
    // ----- Formulaires (module « formulaires ») -----
    async listFormulaires() {
      exigerMembre();
      const db = lireDb();
      const tous = (db.formulaires || []).filter(duGn).sort((a, b) => a.created_at.localeCompare(b.created_at));
      if (aDroit('formulaires')) return copie(tous);
      return copie(moduleActif(db, 'formulaires') ? tous.filter((f) => f.statut !== 'brouillon' && formulairePour(db, f, moi().id)) : []);
    },
    async saveFormulaire({ id: fid, ...d }) {
      exigerDroit('formulaires');
      const db = lireDb();
      db.formulaires ||= [];
      const champs = {};
      ['titre', 'intro', 'pour', 'cible_groupes', 'anonyme', 'echeance', 'questions', 'statut'].forEach((k) => { if (k in d) champs[k] = d[k]; });
      if ('cible_groupes' in champs) champs.cible_groupes = verifierCible(db, champs.cible_groupes);
      let f = fid && db.formulaires.find((x) => x.id === fid && duGn(x));
      if (f?.ouvert_le && f.anonyme && champs.anonyme === false) throw new Error('Ce formulaire a été ouvert comme anonyme : il le reste');
      if (f) Object.assign(f, champs);
      else { f = { pour: 'joueurs', cible_groupes: null, anonyme: false, echeance: null, questions: [], statut: 'brouillon', ouvert_le: null, ...champs, id: id(), gn_id: G(), created_at: maintenant() }; db.formulaires.push(f); }
      ecrireDb(db);
      return copie(f);
    },
    async deleteFormulaire(fid) {
      exigerDroit('formulaires');
      const db = lireDb();
      db.formulaires = (db.formulaires || []).filter((x) => !(x.id === fid && duGn(x)));
      db.formulaire_reponses = (db.formulaire_reponses || []).filter((x) => x.formulaire_id !== fid);
      ecrireDb(db);
    },
    // en démo, aucun e-mail ne part : on compte seulement ceux qui n'ont pas répondu
    async publierFormulaire(fid, prevenir) {
      exigerDroit('formulaires');
      const db = lireDb();
      const f = (db.formulaires || []).find((x) => x.id === fid && duGn(x));
      if (f.echeance && f.echeance < new Date().toISOString().slice(0, 10)) throw new Error('La date limite est passée : changez-la avant d’ouvrir le formulaire');
      f.statut = 'ouvert';
      f.ouvert_le ||= maintenant();
      ecrireDb(db);
      return prevenir ? manquantsFormulaire(db, f).length : 0;
    },
    async relancerFormulaire(fid) {
      exigerDroit('formulaires');
      const db = lireDb();
      const f = (db.formulaires || []).find((x) => x.id === fid && duGn(x));
      const quoi = `formulaire:${fid}`;
      db.relances ||= [];
      if (db.relances.some((r) => duGn(r) && r.quoi === quoi && Date.now() - new Date(r.created_at) < 20 * 3600000)) throw new Error('Une relance est déjà partie dans les dernières 20 heures : laissez aux joueurs le temps de répondre');
      const nb = manquantsFormulaire(db, f).length;
      db.relances.push({ gn_id: G(), quoi, nb, created_at: maintenant() });
      ecrireDb(db);
      return nb;
    },
    async compteursFormulaires() {
      exigerDroit('formulaires');
      const db = lireDb();
      return (db.formulaires || []).filter(duGn).map((f) => {
        const reponses = (db.formulaire_reponses || []).filter((r) => r.formulaire_id === f.id).length;
        return { id: f.id, reponses, concernes: reponses + manquantsFormulaire(db, f).length };
      });
    },
    async suiviFormulaire(fid) {
      exigerDroit('formulaires');
      const db = lireDb();
      const f = (db.formulaires || []).find((x) => x.id === fid && duGn(x));
      if (!f || f.anonyme) return [];
      const reponses = (db.formulaire_reponses || []).filter((r) => r.formulaire_id === fid);
      return [...reponses, ...manquantsFormulaire(db, f)].map((r) => ({ ...personneFormulaire(db, r.user_id), repondu_le: r.maj_le || null }))
        .sort((a, b) => `${a.prenom} ${a.nom}`.localeCompare(`${b.prenom} ${b.nom}`));
    },
    async reponsesFormulaire(fid) {
      exigerDroit('formulaires');
      const db = lireDb();
      const f = (db.formulaires || []).find((x) => x.id === fid && duGn(x));
      const reponses = (db.formulaire_reponses || []).filter((r) => r.formulaire_id === fid);
      if (f?.anonyme) return reponses.length < 3 ? [] : copie(reponses).sort(() => Math.random() - 0.5).map((r) => ({ user_id: null, prenom: null, nom: null, role: null, perso: null, reponses: r.reponses, maj_le: null }));
      return copie(reponses).map((r) => ({ ...personneFormulaire(db, r.user_id), reponses: r.reponses, maj_le: r.maj_le }));
    },
    async mesReponsesFormulaires() {
      return copie((lireDb().formulaire_reponses || []).filter((r) => duGn(r) && r.user_id === moi()?.id));
    },
    async repondreFormulaire(fid, reponses) {
      exigerMembre();
      const db = lireDb();
      const f = (db.formulaires || []).find((x) => x.id === fid && duGn(x));
      if (!f || f.statut === 'brouillon' || !moduleActif(db, 'formulaires') || !formulairePour(db, f, moi().id)) throw new Error('Ce formulaire ne vous est pas adressé');
      if (f.statut !== 'ouvert' || (f.echeance && f.echeance < new Date().toISOString().slice(0, 10))) throw new Error('Ce formulaire est fermé : écrivez à l’orga pour tout changement');
      const propre = {};
      f.questions.filter((q) => q.type !== 'section').forEach((q) => {
        const v = reponses[q.id];
        if (v != null && v !== '' && !(Array.isArray(v) && !v.length)) propre[q.id] = v;
        else if (q.obligatoire) throw new Error(`Répondez à la question « ${q.libelle} »`);
      });
      db.formulaire_reponses ||= [];
      const r = db.formulaire_reponses.find((x) => x.formulaire_id === fid && x.user_id === moi().id);
      if (r) Object.assign(r, { reponses: propre, maj_le: maintenant() });
      else db.formulaire_reponses.push({ formulaire_id: fid, gn_id: G(), user_id: moi().id, reponses: propre, repondu_le: maintenant(), maj_le: maintenant() });
      ecrireDb(db);
    },
    // Lot W : documents demandés aux inscrits (module « envois »)
    async listDocumentsDemandes() {
      exigerMembre();
      const db = lireDb();
      if (niveau() < 1 && !moduleActif(db, 'envois')) return [];
      return copie((db.documents_demandes || []).filter(duGn)).sort((a, b) => (a.ordre - b.ordre) || a.created_at.localeCompare(b.created_at));
    },
    async saveDocumentDemande({ id: did, ...d }) {
      exigerDroit('inscriptions');
      const db = lireDb();
      db.documents_demandes ||= [];
      const champs = {};
      ['titre', 'consigne', 'pour', 'obligatoire', 'echeance', 'ordre'].forEach((k) => { if (k in d) champs[k] = d[k]; });
      if ('titre' in champs && !String(champs.titre).trim()) throw new Error('Donnez un titre au document.');
      if (did) Object.assign(db.documents_demandes.find((x) => x.id === did && duGn(x)), champs);
      else db.documents_demandes.push({ pour: 'joueurs', obligatoire: true, ordre: 0, echeance: null, consigne: '', ...champs, id: id(), gn_id: G(), created_at: maintenant() });
      ecrireDb(db);
    },
    async deleteDocumentDemande(did) {
      exigerDroit('inscriptions');
      const db = lireDb();
      db.documents_demandes = (db.documents_demandes || []).filter((x) => !(x.id === did && duGn(x)));
      db.documents_recus = (db.documents_recus || []).filter((x) => x.demande_id !== did);
      ecrireDb(db);
    },
    async listDocumentsRecus() {
      exigerMembre();
      const db = lireDb();
      return copie((db.documents_recus || []).filter((r) => duGn(r) && (r.user_id === moi().id || aDroit('inscriptions'))))
        .sort((a, b) => b.depose_le.localeCompare(a.depose_le));
    },
    async deposerDocumentRecu(demandeId, file, existant) {
      exigerMembre();
      const db0 = lireDb();
      if (!moduleActif(db0, 'envois')) throw new Error('Le dépôt de documents n\'est pas activé pour ce GN.');
      if (existant?.statut === 'valide') throw new Error('Ce document est déjà validé par l’orga : demandez-lui avant de le remplacer.');
      const url = await lireFichier(file);
      const db = lireDb();
      db.documents_recus ||= [];
      const ligne = { nom: file.name, chemin: url, url, statut: 'recu', motif: null, traite_le: null, traite_par: null, depose_le: maintenant() };
      const ex = db.documents_recus.find((x) => x.demande_id === demandeId && x.user_id === moi().id && duGn(x));
      if (ex) Object.assign(ex, ligne);
      else db.documents_recus.push({ ...ligne, id: id(), demande_id: demandeId, gn_id: G(), user_id: moi().id });
      ecrireDb(db);
    },
    async traiterDocumentRecu(rid, statut, motif = null) {
      exigerDroit('inscriptions');
      if (statut === 'refuse' && !String(motif || '').trim()) throw new Error('Indiquez au joueur pourquoi le document est refusé.');
      const db = lireDb();
      const r = (db.documents_recus || []).find((x) => x.id === rid && duGn(x));
      if (!r) throw new Error('Document introuvable.');
      Object.assign(r, { statut, motif: statut === 'refuse' ? motif : null, traite_le: statut === 'recu' ? null : maintenant(), traite_par: statut === 'recu' ? null : moi().id });
      ecrireDb(db);
    },
    async deleteDocumentRecu(rid) {
      const db = lireDb();
      const r = (db.documents_recus || []).find((x) => x.id === rid && duGn(x));
      if (!r || !((r.user_id === moi()?.id && r.statut !== 'valide') || aDroit('inscriptions'))) throw new Error('Accès refusé.');
      db.documents_recus = db.documents_recus.filter((x) => x !== r);
      ecrireDb(db);
    },
    async documentRecuUrl(item) {
      if (!(item.user_id === moi()?.id || aDroit('inscriptions'))) throw new Error('Accès refusé.');
      return item.url;
    },
    // Logistique
    async getMaLogistique() {
      return copie((lireDb().logistique || []).find((y) => duGn(y) && y.user_id === moi()?.id) || null);
    },
    async logistiqueDe(userId) {
      exigerMj();
      return copie((lireDb().logistique || []).find((y) => duGn(y) && y.user_id === userId) || null);
    },
    async saveMaLogistique(d) {
      exigerMembre();
      const db = lireDb();
      const r = (db.logistique_reglages || []).find(duGn)?.reglages || {};
      if (niveau() < 1 && r.verrou && r.date_limite && new Date().toISOString().slice(0, 10) > r.date_limite) {
        throw new Error('La date limite pour remplir « Venir au GN » est passée : écrivez à l\'orga pour tout changement.');
      }
      db.logistique ||= [];
      let l = db.logistique.find((y) => duGn(y) && y.user_id === moi().id);
      if (!l) { l = { gn_id: G(), user_id: moi().id }; db.logistique.push(l); }
      ['arrivee', 'depart', 'arrivee_jour', 'arrivee_heure', 'depart_jour', 'depart_heure', 'repas', 'couchage', 'covoit', 'covoit_ville', 'covoit_places',
        'covoit_contact', 'covoit_visible', 'aide_avant', 'aide_apres', 'aide_note', 'remarques'].forEach((k) => { if (k in d) l[k] = d[k]; });
      l.updated_at = maintenant();
      l.rempli_le = maintenant();
      ecrireDb(db);
    },
    async saveLogistiqueDe(userId, d) {
      exigerMj();
      if (!participe(userId)) throw new Error('Cette personne ne participe pas à ce GN.');
      const db = lireDb();
      db.logistique ||= [];
      let l = db.logistique.find((y) => duGn(y) && y.user_id === userId);
      if (!l) { l = { gn_id: G(), user_id: userId, repas: [] }; db.logistique.push(l); }
      if ('place' in d) l.place = d.place;
      if ('arrive_le' in d) { l.arrive_le = d.arrive_le; l.arrive_par = d.arrive_le ? moi().id : null; }
      ecrireDb(db);
    },
    async getLogistiqueReglages() {
      exigerMembre();
      return copie((lireDb().logistique_reglages || []).find(duGn)?.reglages || {});
    },
    async saveLogistiqueReglages(reglages) {
      exigerMjPlus();
      const db = lireDb();
      db.logistique_reglages = (db.logistique_reglages || []).filter((y) => !duGn(y));
      db.logistique_reglages.push({ gn_id: G(), reglages: copie(reglages) });
      ecrireDb(db);
    },
    async comptesCouchages() {
      exigerMembre();
      const db = lireDb();
      const m = {};
      (db.logistique || []).filter((l) => duGn(l) && l.couchage && participe(l.user_id) && !participation(db, l.user_id)?.liste_attente)
        .forEach((l) => { m[l.couchage] = (m[l.couchage] || 0) + 1; });
      return Object.entries(m).map(([couchage, nb]) => ({ couchage, nb }));
    },
    async listLogistique() {
      exigerMj();
      const db = lireDb();
      return db.participations.filter(duGn).map((x) => {
        const pr = db.profiles.find((y) => y.id === x.user_id) || {};
        const l = (db.logistique || []).find((y) => duGn(y) && y.user_id === x.user_id);
        return { user_id: x.user_id, prenom: pr.prenom, nom: pr.nom, role: x.role, liste_attente: !!x.liste_attente, ...(l || {}), repas: l?.repas || [],
          aide_avant: !!l?.aide_avant, aide_apres: !!l?.aide_apres,
          regime: voitInfos() ? pr.regime || null : null, telephone: voitInfos() ? pr.telephone || null : null,
          rempli: !!(l && (l.rempli_le || l.updated_at)) };
      }).sort((a, b) => (a.nom || '').localeCompare(b.nom || ''));
    },
    async listCovoiturages() {
      exigerMembre();
      const db = lireDb();
      if (!moduleActif(db, 'logistique')) return [];
      return (db.logistique || []).filter((l) => duGn(l) && l.covoit && l.covoit_visible && participe(l.user_id)).map((l) => {
        const pr = db.profiles.find((y) => y.id === l.user_id) || {};
        const n = nomMontre(pr, orgaDe(db));
        return { user_id: l.user_id, prenom: n.prenom, nom: n.nom ? `${n.nom.slice(0, 1)}.` : null, covoit: l.covoit, covoit_ville: l.covoit_ville, covoit_places: l.covoit_places,
          covoit_contact: l.covoit_contact, arrivee: l.arrivee, arrivee_jour: l.arrivee_jour, arrivee_heure: l.arrivee_heure, depart_jour: l.depart_jour, depart_heure: l.depart_heure };
      }).sort((a, b) => (a.covoit_ville || '').localeCompare(b.covoit_ville || ''));
    },
    // Trombinoscope
    async setTrombiAccord(oui) {
      const db = lireDb();
      const part = participation(db, moiBrut()?.id);
      if (!part) throw new Error('Vous ne participez pas à ce GN.');
      if (oui && !part.trombi_accord && part.droit_image === 'non' && db.gns.find((x) => x.id === gn)?.modules?.droit_image !== false) throw new Error('Vous avez refusé le droit à l\'image dans ce GN : changez d\'abord ce choix dans « Mon inscription ».');
      part.trombi_accord = !!oui;
      ecrireDb(db);
    },
    async trombinoscope() {
      exigerMembre();
      const db = lireDb();
      if (!moduleActif(db, 'trombi')) return [];
      return db.participations.filter((x) => duGn(x) && x.trombi_accord && !x.liste_attente).map((x) => {
        const pr = db.profiles.find((y) => y.id === x.user_id) || {};
        return { user_id: x.user_id, ...nomMontre(pr, orgaDe(db)), role: x.role, photo_url: pr.photo_url || null, perso: db.personnages.find((y) => duGn(y) && y.joueur_id === x.user_id)?.nom || null };
      }).sort((a, b) => (a.prenom || '').localeCompare(b.prenom || ''));
    },
    // Retours après le jeu
    async getMonRetour() {
      return copie((lireDb().retours || []).find((y) => duGn(y) && y.user_id === moi()?.id) || null);
    },
    async saveMonRetour(d) {
      exigerMembre();
      const db = lireDb();
      const g = db.gns.find((x) => x.id === G());
      const fini = g.statut === 'archive' || (g.date_fin || g.date_debut || '9') < maintenant().slice(0, 10);
      if (!moduleActif(db, 'retours') || !fini) throw new Error('Les retours s\'ouvrent une fois le jeu passé.');
      if (d.note != null && (d.note < 1 || d.note > 5)) throw new Error('La note va de 1 à 5.');
      db.retours ||= [];
      let r = db.retours.find((y) => duGn(y) && y.user_id === moi().id);
      if (!r) { r = { id: id(), gn_id: G(), user_id: moi().id, created_at: maintenant() }; db.retours.push(r); }
      ['note', 'reponses', 'anonyme', 'citation_ok'].forEach((k) => { if (k in d) r[k] = d[k]; });
      r.updated_at = maintenant();
      ecrireDb(db);
    },
    async listRetours() {
      exigerMjPlus();
      const db = lireDb();
      return (db.retours || []).filter(duGn).map((r) => {
        const pr = db.profiles.find((y) => y.id === r.user_id) || {};
        return { id: r.id, auteur: r.anonyme ? null : `${pr.prenom || ''} ${pr.nom || ''}`.trim(), auteur_public: r.anonyme ? null : nomMontre(pr).prenom || null, role: r.anonyme ? null : participation(db, r.user_id)?.role || null,
          note: r.note ?? null, reponses: r.reponses || {}, anonyme: !!r.anonyme, citation_ok: !!r.citation_ok, created_at: r.created_at };
      }).sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    // Signalements de photos de la page souvenir (comme signaler_photo / traiter_signalement_photo)
    async signalerPhoto(gid, type, cible, motif) {
      const p = moiBrut();
      if (!p) throw new Error('Connectez-vous pour signaler une photo.');
      const db = lireDb();
      const g = db.gns.find((x) => x.id === gid && ['publie', 'archive'].includes(x.statut) && !x.desactive_le);
      if (!g?.souvenir) throw new Error('Page souvenir introuvable.');
      motif = String(motif || '').trim();
      if (!motif) throw new Error('Expliquez en quelques mots ce qui ne va pas.');
      const present = type === 'photo' ? (g.souvenir.photos || []).some((x) => x.chemin === cible) : type === 'lien' && (g.souvenir.liens || []).some((x) => x.url === cible);
      if (!present) throw new Error('Cette photo n\'est plus sur la page souvenir.');
      db.signalements_photos ||= [];
      if (db.signalements_photos.some((x) => x.gn_id === gid && x.cible === cible && x.auteur === p.id && x.statut === 'nouveau')) return;
      db.signalements_photos.push({ id: id(), gn_id: gid, auteur: p.id, type, cible, motif: motif.slice(0, 1000), statut: 'nouveau', created_at: maintenant() });
      masquerSignales(db, g);
      ecrireDb(db);
    },
    async mesSignalementsPhotos(gid) {
      const u = moiBrut()?.id;
      return copie((lireDb().signalements_photos || []).filter((x) => x.gn_id === gid && x.auteur === u)).sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async listSignalementsPhotos() {
      exigerMjPlus();
      const db = lireDb();
      return copie((db.signalements_photos || []).filter(duGn)).sort((a, b) => b.created_at.localeCompare(a.created_at)).map((x) => {
        const pr = db.profiles.find((y) => y.id === x.auteur);
        return { ...x, auteur_nom: pr ? `${pr.prenom || ''} ${pr.nom || ''}`.trim() : 'Compte supprimé' };
      });
    },
    async traiterSignalementPhoto(sid, decision, reponse) {
      exigerMjPlus();
      const db = lireDb();
      const s = (db.signalements_photos || []).find((x) => x.id === sid && duGn(x));
      if (!s) throw new Error('Signalement introuvable.');
      if (!['retiree', 'gardee'].includes(decision)) throw new Error('Décision invalide.');
      reponse = String(reponse || '').trim().slice(0, 1000) || null;
      if (decision === 'gardee' && !reponse) throw new Error('Expliquez en quelques mots pourquoi la photo reste en ligne.');
      db.signalements_photos.filter((x) => duGn(x) && x.cible === s.cible && x.statut === 'nouveau')
        .forEach((x) => Object.assign(x, { statut: decision, reponse, traite_le: maintenant(), traite_par: moiBrut()?.id }));
      const g = db.gns.find((x) => x.id === G());
      if (decision === 'retiree' && g.souvenir) {
        if (s.type === 'photo') g.souvenir.photos = (g.souvenir.photos || []).filter((x) => x.chemin !== s.cible);
        else g.souvenir.liens = (g.souvenir.liens || []).filter((x) => x.url !== s.cible);
      }
      masquerSignales(db, g);
      ecrireDb(db);
    },
    // Page souvenir : en démo, la photo est gardée dans le navigateur
    async uploadSouvenirPhoto(blob) {
      exigerMj();
      const url = await lireFichier(blob);
      return { chemin: `demo-${id()}`, url };
    },
    // ----- Documents publics (du GN affiché) -----
    async listDocuments() {
      const g = gnPublic();
      // un document ciblé sur des groupes n'est vu que de leurs membres et de l'équipe orga du GN
      return copie(lireDb().documents.filter((d) => d.gn_id === g?.id && (!d.cible_groupes || (g.id === gn && ciblePourMoi(d))))).sort((a, b) => b.created_at.localeCompare(a.created_at));
    },
    async uploadDocument({ titre, description, file, cible_groupes = null }) {
      exigerMj();
      const url = await lireFichier(file);
      const db = lireDb();
      db.documents.push({ id: id(), gn_id: G(), titre, description, nom: file.name, url, created_at: maintenant(), cible_groupes: verifierCible(db, cible_groupes) });
      ecrireDb(db);
    },
    async deleteDocument(item) {
      exigerDroit('suppression');
      const db = lireDb();
      db.documents = db.documents.filter((d) => !(d.id === item.id && duGn(d)));
      ecrireDb(db);
    },
    async documentUrl(item) {
      return item.url;
    },
  };

  // GN terminé (archivé) : lecture seule pour tous, sauf ses ORGA+ et le super admin (comme dans la vraie base)
  const ECRITURES = ['saveMaParticipation', 'validerInscription', 'setReferents', 'saveFichePnj', 'savePersonnage', 'validerPerso',
    'deverrouillerPerso', 'uploadBg', 'deleteBg', 'validerBg', 'saveArchetype', 'deleteArchetype', 'saveCompetence', 'deleteCompetence',
    'saveSecret', 'saveGroupe', 'deleteGroupe', 'ajouterMembresGroupe', 'retirerMembreGroupe', 'uploadMjFichier', 'deleteMjFichier', 'saveTache', 'deleteTache', 'cocherTache', 'saveEquipe', 'deleteEquipe',
    'uploadDocument', 'deleteDocument', 'createAnnonce', 'deleteAnnonce', 'importerPerso', 'quitterGn', 'retirerDuGn',
    'saveDocumentDemande', 'deleteDocumentDemande', 'deposerDocumentRecu', 'traiterDocumentRecu', 'deleteDocumentRecu'];
  ECRITURES.forEach((nom) => {
    const f = api[nom];
    api[nom] = function (...args) {
      if (gn && lireDb().gns.find((g) => g.id === gn)?.statut === 'archive' && niveau() < 2) {
        return Promise.reject(new Error('Ce GN est terminé : il est en lecture seule.'));
      }
      return f.apply(this, args);
    };
  });
  return api;
}
