// Accès aux données via Supabase (mode réel).
import { erreurMotDePasse } from './motdepasse.js?v=122';
import { VERSION_TEST, DISCORD_APP_ID, DISCORD_PERMISSIONS_GN, DISCORD_PERMISSIONS_FORGE } from './config.js?v=122';

// Version de test seulement : session de l'Admin ForgeRôle, gardée pendant qu'il est sur un compte fictif
const CLE_ADMIN_TEST = 'forge-test-admin';
const FICTIF = /@forgerole-test\.invalid$/;

const MESSAGES = {
  'Invalid login credentials': 'E-mail ou mot de passe incorrect.',
  'Email not confirmed': 'Votre e-mail n\'est pas encore confirmé : cliquez sur le lien reçu par e-mail.',
  'User already registered': 'Un compte existe déjà avec cet e-mail.',
};

function traduire(message) {
  if (MESSAGES[message]) return MESSAGES[message];
  if (/Password should be at least/i.test(message)) return 'Mot de passe trop court : 10 caractères minimum, avec une minuscule, une majuscule et un chiffre.';
  if (/weak|pwned|leaked/i.test(message)) return 'Ce mot de passe est trop faible ou figure dans des listes de mots de passe piratés : choisissez-en un autre.';
  if (/demandes_email_check/.test(message)) return 'Adresse e-mail invalide.';
  if (/forge_reglages_don_url_check/.test(message)) return 'Le lien de dons doit commencer par https://';
  if (/lecture seule/.test(message)) return 'Ce GN est terminé : il est en lecture seule.';
  if (VERSION_TEST && /Database error saving new user/i.test(message)) return 'Le compte n\'a pas pu être créé : vérifiez le code bêta, puis réessayez.';
  if (/rate limit/i.test(message)) return 'Trop de tentatives, réessayez dans quelques minutes.';
  if (/gns_slug_key/.test(message)) return 'Cette adresse est déjà prise par un autre GN.';
  if (/discord_url_check|gn_discord_url_check/.test(message)) return 'Le lien Discord doit commencer par https://';
  if (/partenaires_site_url_check/.test(message)) return 'Le site du partenaire doit commencer par https://';
  if (/partenaires_slug/.test(message)) return 'Cette adresse de vitrine est déjà prise (ou invalide : lettres minuscules, chiffres et tirets).';
  if (/billetterie_url_check/.test(message)) return 'Le lien de billetterie doit commencer par https://';
  if (/gn_codes_code_check/.test(message)) return 'Le code d\'invitation doit faire au moins 4 caractères.';
  if (/gns_slug_check/.test(message)) return 'Adresse invalide : lettres minuscules, chiffres et tirets seulement.';
  return message;
}

function check({ data, error }) {
  if (error) throw new Error(traduire(error.message));
  return data;
}

// Supabase rend 1 000 lignes au plus : les lectures qui peuvent en avoir plus se font page par page
async function toutesLesLignes(requete) {
  const lignes = [];
  for (let debut = 0; ; debut += 1000) {
    const page = check(await requete().range(debut, debut + 999));
    lignes.push(...page);
    if (page.length < 1000) return lignes;
  }
}

function nomDeFichierSur(nom) {
  return nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9._-]/g, '_');
}

const CHAMPS_PUBLICS = ['prenom', 'nom', 'pseudo', 'afficher_pseudo'];
const CLE_GN = 'forge-gn';
const CHAMPS_PERSO = ['lettres_gn', 'lettres_forge', 'date_naissance', 'telephone', 'discord', 'urgence_nom', 'urgence_telephone', 'regime', 'sante', 'remarques', 'consentement_sante_le', 'accord_parental_le'];
// Réglages de ForgeRôle modifiables par le super admin
const CHAMPS_REGLAGES = ['discord_url', 'courriels_par_jour', 'don_url', 'don_texte', 'site_url', 'email_expediteur', 'nom_expediteur', 'asso_nom', 'asso_adresse', 'asso_rna', 'asso_email', 'asso_telephone', 'directeur_publication', 'responsable_donnees',
  'dons_actifs', 'dons_couts', 'dons_recus', 'dons_periode', 'dons_maj_le', 'dons_merci', 'dons_donateurs', 'abonnements_actifs', 'tarifs', 'tarifs_texte'];
// valeurs non textuelles des réglages (interrupteurs, listes, montant) : gardées telles quelles, jamais remplacées par null
const valeurReglage = (k, v) => {
  if (typeof v === 'boolean' || (v && typeof v === 'object')) return v;
  if (k === 'dons_recus') return Math.max(0, Number(String(v ?? '').replace(',', '.')) || 0);
  return v || null;
};
const CHAMPS_ABONNEMENT = ['vitrine_id', 'formule', 'montant', 'debut', 'fin', 'encart', 'paye_le', 'note'];

// une version de vitrine sans les adresses calculées (seuls les chemins sont enregistrés)
const sansUrlsVitrine = ({ logo_url, banniere_url, photos_urls, ...d }) => d;

function choisir(d, cles) {
  const r = {};
  cles.forEach((k) => { if (k in d) r[k] = d[k]; });
  return r;
}

// Assemble le profil général, les infos personnelles (si on a le droit de les voir)
// et la participation au GN courant (rôle, inscription validée)
function fusion(profil, coord, part, droitImage = null) {
  if (!profil) return profil;
  const { id, ...reste } = coord || {};
  return {
    ...profil, ...reste,
    role: profil.super_admin ? 'admin' : (part?.role || null),
    inscription_valide_le: part?.inscription_valide_le || null,
    inscription_valide_par: part?.inscription_valide_par || null,
    liste_attente: !!part?.liste_attente,
    remarques_gn: part?.remarques_gn || '',
    inscrit_le: part?.created_at || null,
    droits: part?.droits || {},
    trombi_accord: !!part?.trombi_accord,
    // droit à l'image dans ce GN : 'oui', 'interne', 'non' ou null (pas de réponse = refus)
    droit_image: droitImage?.choix || null,
    droit_image_le: droitImage?.choisi_le || null,
    infos_visibles: !!coord,
  };
}

// Limite d'un fichier sur l'offre gratuite de Supabase
const TAILLE_MAX = 50 * 1024 * 1024;

function pageDuSite(page) {
  return location.origin + location.pathname.replace(/[^/]*$/, page);
}

// Fichiers sur Cloudflare R2 : mêmes méthodes que Supabase Storage (upload, remove,
// createSignedUrl(s), getPublicUrl), mais les adresses sont signées par la fonction
// serveur « forge-fichiers », qui vérifie d'abord les droits de la personne connectée.
function stockageR2(sb, urlPublique) {
  const appel = async (corps) => {
    const { data, error } = await sb.functions.invoke('forge-fichiers', { body: corps });
    if (error) {
      let message = 'Le serveur de fichiers ne répond pas.';
      try { message = (await error.context.json()).error || message; } catch { /* réponse illisible */ }
      throw new Error(message);
    }
    return data;
  };
  const resultat = async (f) => {
    try { return { data: await f(), error: null }; } catch (e) { return { data: null, error: e }; }
  };
  const encoder = (chemin) => chemin.split('/').map(encodeURIComponent).join('/');
  return {
    from: (bucket) => ({
      upload: (chemin, fichier, options) => resultat(async () => {
        // le serveur choisit le type du fichier (d'après son extension) : il fait partie de l'adresse signée
        const { urls, types } = await appel({ action: 'televerser', bucket, chemins: [chemin], tailles: [fichier.size] });
        const r = await fetch(urls[0], { method: 'PUT', body: fichier, headers: { 'Content-Type': types?.[0] || options?.contentType || fichier.type || 'application/octet-stream' } });
        if (!r.ok) throw new Error('Le fichier n\'a pas pu être envoyé.');
        return { path: chemin };
      }),
      remove: (chemins) => resultat(async () => { if (chemins.length) await appel({ action: 'supprimer', bucket, chemins }); return []; }),
      createSignedUrl: (chemin, duree, options) => resultat(async () => {
        const { urls } = await appel({ action: 'lire', bucket, chemins: [chemin], nom: options?.download || undefined });
        if (!urls[0]) throw new Error('Accès refusé à ce fichier.');
        return { signedUrl: urls[0] };
      }),
      createSignedUrls: (chemins) => resultat(async () => {
        const { urls } = await appel({ action: 'lire', bucket, chemins });
        return urls.map((u, i) => ({ path: chemins[i], signedUrl: u, error: null }));
      }),
      getPublicUrl: (chemin) => ({ data: { publicUrl: `${urlPublique.replace(/\/$/, '')}/${encoder(chemin)}` } }),
    }),
  };
}

// Champs de « Venir au GN » que chacun remplit pour lui-même
const CHAMPS_LOGISTIQUE = ['arrivee', 'depart', 'arrivee_jour', 'arrivee_heure', 'depart_jour', 'depart_heure', 'repas', 'couchage', 'covoit', 'covoit_ville',
  'covoit_places', 'covoit_contact', 'covoit_visible', 'aide_avant', 'aide_apres', 'aide_note', 'remarques'];

export async function create(url, key, { r2 = '' } = {}) {
  const { createClient } = await import('./vendor/supabase.mjs');
  const sb = createClient(url, key);
  const clientAdmin = () => createClient(url, key, { auth: { storageKey: CLE_ADMIN_TEST, autoRefreshToken: false, detectSessionInUrl: false } });
  const stockage = r2 ? stockageR2(sb, r2) : sb.storage;
  const uid = async () => (await sb.auth.getSession()).data.session?.user.id;
  // session ouverte avec le code de la double authentification (aal2)
  const saVerifie = async () => (await sb.auth.mfa.getAuthenticatorAssuranceLevel()).data?.currentLevel === 'aal2';
  // GN courant : choisi après la connexion, gardé dans le navigateur
  let gn = localStorage.getItem(CLE_GN);
  // adresses publiques du logo et de la bannière d'un GN
  const urlPublique = (chemin) => (chemin ? stockage.from('documents').getPublicUrl(chemin).data.publicUrl : null);
  // les photos de la page souvenir reçoivent aussi leur adresse publique
  const avecImages = (g) => (g ? {
    ...g, logo_url: urlPublique(g.logo_chemin), banniere_url: urlPublique(g.banniere_chemin),
    souvenir: g.souvenir ? { ...g.souvenir, photos: (g.souvenir.photos || []).map((p) => ({ ...p, url: urlPublique(p.chemin) })) } : g.souvenir,
  } : g);
  // vitrine : adresses publiques du logo, de la bannière et des photos
  const avecImagesVitrine = (v) => (v ? {
    ...v, logo_url: urlPublique(v.logo_chemin), banniere_url: urlPublique(v.banniere_chemin),
    photos_urls: (v.contenu?.photos || []).map((c) => ({ chemin: c, url: urlPublique(c) })),
  } : v);
  const G = () => {
    if (!gn) throw new Error('Aucun GN choisi.');
    return gn;
  };
  // Le GN affiché est relu plusieurs fois par page : on le garde en mémoire
  // jusqu'à ce qu'il change (choix d'un autre GN, modification).
  let evCache = null;
  const photosSignees = new Map();
  const oublierEvent = () => { evCache = null; };
  // Dépose un fichier puis enregistre sa ligne ; si l'enregistrement échoue, on retire le fichier
  const deposer = async (bucket, chemin, fichier, enregistrer, options) => {
    if (fichier.size > TAILLE_MAX) throw new Error('Fichier trop lourd : 50 Mo maximum.');
    check(await stockage.from(bucket).upload(chemin, fichier, options));
    try {
      await enregistrer();
    } catch (e) {
      await stockage.from(bucket).remove([chemin]);
      throw e;
    }
  };
  // types : « referent », « mjplus » ou les deux (« referent,mjplus ») quand la même personne a les deux rôles
  const validation = async (types, oui) => {
    const [le, par] = oui ? [new Date().toISOString(), await uid()] : [null, null];
    return Object.fromEntries(types.split(',').flatMap((t) => [[`valide_${t}_le`, le], [`valide_${t}_par`, par]]));
  };

  return {
    mode: 'supabase',

    // ----- Comptes -----
    async getSession() {
      const { data: { session } } = await sb.auth.getSession();
      if (!session) return null;
      const uid = session.user.id;
      const [p, c, pa, di] = await Promise.all([
        sb.from('profiles').select('*').eq('id', uid).single(),
        sb.from('coordonnees').select('*').eq('id', uid).maybeSingle(),
        gn ? sb.from('participations').select('*').eq('gn_id', gn).eq('user_id', uid).maybeSingle() : { data: null },
        gn ? sb.from('droits_image').select('choix, choisi_le').eq('gn_id', gn).eq('user_id', uid).maybeSingle() : { data: null },
      ]);
      const profil = check(p);
      // lot W : l'admin ForgeRôle n'a ses droits qu'avec la double authentification (comme dans la base)
      const verrouSa = !!profil?.super_admin && !(await saVerifie());
      if (verrouSa) profil.super_admin = false;
      const profile = fusion(profil, check(c) || { email: session.user.email }, check(pa), di.error ? null : di.data);
      profile.super_admin_verrouille = verrouSa;
      return { user: { id: uid, email: session.user.email }, profile };
    },
    async signIn(email, password, captchaToken) {
      check(await sb.auth.signInWithPassword({ email, password, options: captchaToken ? { captchaToken } : undefined }));
    },
    // ----- Double authentification (application d'authentification, lot W) -----
    // actuel : niveau de la session (aal1 = mot de passe seul, aal2 = avec le code) ; requis : celui du compte
    async mfaEtat() {
      const { data: niveau } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      const { data: f } = await sb.auth.mfa.listFactors();
      return { actuel: niveau?.currentLevel || 'aal1', requis: niveau?.nextLevel || 'aal1', facteurs: (f?.totp || []).filter((x) => x.status === 'verified') };
    },
    // Commence l'ajout : renvoie le QR code à scanner et la clé à taper à la main
    async mfaCommencer() {
      const { data: f } = await sb.auth.mfa.listFactors();
      for (const x of (f?.all || []).filter((y) => y.status !== 'verified')) await sb.auth.mfa.unenroll({ factorId: x.id });
      const data = check(await sb.auth.mfa.enroll({ factorType: 'totp', issuer: 'ForgeRôle', friendlyName: `ForgeRôle ${new Date().toISOString().slice(0, 16)}` }));
      return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
    },
    async mfaConfirmer(factorId, code) {
      const r = await sb.auth.mfa.challengeAndVerify({ factorId, code: String(code).replace(/\s/g, '') });
      if (r.error) throw new Error('Code incorrect ou expiré : tapez le code affiché en ce moment dans l\'application.');
    },
    // À la connexion : le code à 6 chiffres de l'application
    async mfaValiderConnexion(code) {
      const { data: f } = await sb.auth.mfa.listFactors();
      const facteur = (f?.totp || []).find((x) => x.status === 'verified');
      if (!facteur) return;
      await this.mfaConfirmer(facteur.id, code);
    },
    async mfaRetirer(factorId) {
      check(await sb.auth.mfa.unenroll({ factorId }));
      await sb.auth.refreshSession();
    },
    async signUp(email, password, { nom = '', prenom = '', pseudo = '', afficherPseudo = false, lettresForge = false, captchaToken, codeBeta } = {}) {
      const faible = erreurMotDePasse(password);
      if (faible) throw new Error(faible);
      if (codeBeta !== undefined) {
        const refus = check(await sb.rpc('beta_refus', { code: codeBeta }));
        if (refus) throw new Error(refus);
      }
      const data = check(await sb.auth.signUp({
        email, password, options: { captchaToken, emailRedirectTo: pageDuSite('connexion.html'), data: { cgu_acceptees_le: new Date().toISOString(), lettres_forge: !!lettresForge, nom, prenom, pseudo, afficher_pseudo: !!afficherPseudo, ...(codeBeta ? { code_beta: codeBeta } : {}) } },
      }));
      return { needsConfirmation: !data.session };
    },
    async resetPassword(email, captchaToken) {
      check(await sb.auth.resetPasswordForEmail(email, { captchaToken, redirectTo: pageDuSite('connexion.html?nouveau=1') }));
    },
    async updatePassword(password) {
      const faible = erreurMotDePasse(password);
      if (faible) throw new Error(faible);
      check(await sb.auth.updateUser({ password }));
    },
    // Redemande le mot de passe avant une action définitive (en se reconnectant avec son propre email)
    // (vérifié par la base, sans rouvrir de session : la double authentification reste acquise)
    async verifierMotDePasse(password) {
      const ok = check(await sb.rpc('verifier_mot_de_passe', { mdp: password }));
      if (!ok) throw new Error('Mot de passe incorrect.');
    },
    // Supprime son propre compte (refusé si l'on est le seul ORGA+ d'un GN en cours)
    // (ses fichiers sont effacés par le serveur, comme pour toute ligne supprimée)
    async supprimerMonCompte() {
      check(await sb.rpc('supprimer_mon_compte'));
      await sb.auth.signOut();
      this.choisirGn(null);
    },
    async signOut() {
      await sb.auth.signOut();
      this.choisirGn(null);
    },

    // ----- Changement de compte (version de test uniquement, réservé à l'Admin ForgeRôle) -----
    // Les comptes fictifs n'ont pas de mot de passe connu : la fonction serveur forge-comptes-test vérifie
    // que l'appel vient de l'admin (double authentification comprise) et rend un jeton à usage unique.
    // La session de l'admin est gardée à part dans le navigateur, pour passer d'un compte à l'autre et revenir.
    async peutChangerCompte() {
      if (!VERSION_TEST) return false;
      if (this.compteTestPerso()) return true;
      const { data: { session } } = await sb.auth.getSession();
      return !!session && check(await sb.rpc('is_super_admin')) === true;
    },
    async changerCompteTest(email) {
      if (!VERSION_TEST || !FICTIF.test(email)) throw new Error('Réservé aux comptes fictifs du site de test.');
      const { data: { session } } = await sb.auth.getSession();
      const depuisAdmin = !!session && (!this.compteTestPerso() || !FICTIF.test(session.user.email));
      const garde = clientAdmin();
      try {
        if (depuisAdmin) check(await garde.auth.setSession({ access_token: session.access_token, refresh_token: session.refresh_token }));
        const { data, error } = await garde.functions.invoke('forge-comptes-test', { body: { email } });
        if (error) {
          let message = 'Changement de compte impossible pour le moment.';
          try { message = (await error.context.json()).error || message; } catch { /* réponse illisible */ }
          throw new Error(message);
        }
        // pas de déconnexion : la session gardée doit rester valable
        check(await sb.auth.verifyOtp({ token_hash: data.token_hash, type: 'magiclink' }));
      } catch (e) {
        if (depuisAdmin) localStorage.removeItem(CLE_ADMIN_TEST); // on est toujours sur le compte admin : une seule copie de sa session
        throw e;
      }
      this.choisirGn(null);
    },
    compteTestPerso() {
      if (!VERSION_TEST) return null;
      try { return JSON.parse(localStorage.getItem(CLE_ADMIN_TEST))?.user?.email || null; } catch { return null; }
    },
    async revenirCompteTestPerso() {
      if (!this.compteTestPerso()) throw new Error('Aucun compte personnel gardé.');
      const { data: { session } } = await clientAdmin().auth.getSession();
      const { error } = session ? await sb.auth.setSession({ access_token: session.access_token, refresh_token: session.refresh_token }) : { error: true };
      localStorage.removeItem(CLE_ADMIN_TEST);
      this.choisirGn(null);
      if (error) {
        await sb.auth.signOut({ scope: 'local' });
        throw new Error('Session de votre compte expirée : reconnectez-vous avec votre mot de passe.');
      }
    },

    // ----- GN -----
    gnId() {
      return gn;
    },
    choisirGn(id) {
      if ((id || null) !== gn) oublierEvent();
      gn = id || null;
      if (gn) localStorage.setItem(CLE_GN, gn);
      else localStorage.removeItem(CLE_GN);
    },
    // GN visibles (publiés, ou dont on est membre), avec mon rôle dans chacun
    async listGns() {
      const s = (await sb.auth.getSession()).data.session;
      const [g, pa, p] = await Promise.all([
        sb.from('gns').select('*').order('date_debut', { ascending: true, nullsFirst: false }),
        s ? sb.from('participations').select('gn_id, role').eq('user_id', s.user.id) : { data: [] },
        s ? sb.from('profiles').select('super_admin').eq('id', s.user.id).single() : { data: null },
      ]);
      const roles = Object.fromEntries(check(pa).map((x) => [x.gn_id, x.role]));
      const sa = !!check(p)?.super_admin && (await saVerifie());
      return check(g).map(avecImages).map((x) => ({ ...x, mon_role: sa ? 'admin' : (roles[x.id] || null), inscrit: !!roles[x.id] }));
    },
    async trouverGn(slug) {
      return avecImages(check(await sb.from('gns').select('*').eq('slug', slug).maybeSingle()));
    },
    // Inscription comme joueur ou PNJ (code : GN sur invitation).
    // Renvoie { liste_attente } : vrai s'il n'y avait plus de place
    // lot O : invitation = jeton du lien personnel reçu après un import ; groupe = lien d'un groupe d'amis à rejoindre
    async rejoindreGn(id, { role = 'joueur', code = null, charte = null, droit_image = null, invitation = null, groupe = null, solidaire = false } = {}) {
      // lot N : la charte du GN est acceptée juste avant l'inscription
      if (charte) check(await sb.rpc('accepter_charte', { g: id, v: charte }));
      const attente = check(await sb.rpc('rejoindre_gn', { g: id, r: role, code_saisi: code, invitation }));
      if (droit_image) check(await sb.rpc('regler_droit_image', { g: id, c: droit_image }));
      // le groupe d'amis ne doit pas faire échouer une inscription réussie
      let erreurGroupe = null;
      if (groupe) await sb.rpc('rejoindre_tablee', { j: groupe }).then(({ error }) => { erreurGroupe = error ? traduire(error.message) : null; });
      let erreurSolidaire = null;
      if (solidaire) await sb.rpc('demander_solidaire', { g: id }).then(({ error }) => { erreurSolidaire = error ? traduire(error.message) : null; });
      return { liste_attente: !!attente, erreurGroupe, erreurSolidaire };
    },
    // Code d'invitation du GN courant (ORGA+ seulement)
    async getCodeInvitation() {
      return check(await sb.from('gn_codes').select('code').eq('gn_id', G()).maybeSingle())?.code || '';
    },
    async saveCodeInvitation(code) {
      if (code) check(await sb.from('gn_codes').upsert({ gn_id: G(), code }, { onConflict: 'gn_id' }));
      else check(await sb.from('gn_codes').delete().eq('gn_id', G()));
    },
    async retirerDuGn(userId, motif, effacerFiche = false) {
      return check(await sb.rpc('retirer_du_gn', { g: G(), u: userId, motif, effacer_fiche: effacerFiche }));
    },
    async quitterGn() {
      check(await sb.from('participations').delete().eq('gn_id', G()).eq('user_id', await uid()));
      this.choisirGn(null);
    },
    // Droit à l'image dans le GN courant ('oui', 'interne' ou 'non'), modifiable à tout moment
    async setDroitImage(choix) {
      check(await sb.rpc('regler_droit_image', { g: G(), c: choix }));
    },
    async saveMaParticipation(d) {
      check(await sb.from('participations').update({ remarques_gn: d.remarques_gn ?? null }).eq('gn_id', G()).eq('user_id', await uid()));
    },
    // Nombre de joueurs inscrits (hors liste d'attente), lisible par tous
    async nbJoueurs(g, role = 'joueur') {
      return check(await sb.rpc('nb_joueurs', { g, r: role }));
    },

    // ----- Lot O : groupes d'amis, FAQ, import de joueurs -----
    async maTablee(g = G()) {
      return check(await sb.rpc('ma_tablee', { g })) || null;
    },
    async creerTablee(nom) {
      return check(await sb.rpc('creer_tablee', { g: G(), nom }));
    },
    async rejoindreTablee(jeton) {
      check(await sb.rpc('rejoindre_tablee', { j: jeton }));
    },
    async quitterTablee() {
      check(await sb.rpc('quitter_tablee', { g: G() }));
    },
    async modifierTablee({ nom = null, nouveauLien = false } = {}) {
      return check(await sb.rpc('modifier_tablee', { g: G(), nom, nouveau_lien: nouveauLien }));
    },
    // ce que montre un lien de groupe (même sans être connecté)
    async tableeInvitation(jeton) {
      return check(await sb.rpc('tablee_invitation', { j: jeton }))[0] || null;
    },
    async tableesGn() {
      return check(await sb.rpc('tablees_gn', { g: G() }));
    },
    async saveNoteTablee(id, note) {
      check(await sb.from('tablees').update({ note_orga: note || null }).eq('id', id));
    },
    async renommerTablee(id, nom) {
      check(await sb.from('tablees').update({ nom }).eq('id', id));
    },
    async retirerDeTablee(userId) {
      check(await sb.from('tablee_membres').delete().eq('gn_id', G()).eq('user_id', userId));
    },
    async supprimerTablee(id) {
      check(await sb.from('tablees').delete().eq('id', id));
    },
    async listFaq(g = G()) {
      return check(await sb.from('faq').select('*').eq('gn_id', g).order('ordre').order('created_at'));
    },
    async saveFaq(d) {
      const ligne = { question: d.question, reponse: d.reponse || '', rubrique: d.rubrique || null, ordre: d.ordre ?? 0, updated_at: new Date().toISOString() };
      if (d.id) check(await sb.from('faq').update(ligne).eq('id', d.id));
      else check(await sb.from('faq').insert({ ...ligne, gn_id: G() }));
    },
    async deleteFaq(id) {
      check(await sb.from('faq').delete().eq('id', id));
    },
    async importerJoueurs(lignes, valider = false) {
      return check(await sb.rpc('importer_joueurs', { g: G(), lignes, valider }));
    },
    async listInvitations() {
      return check(await sb.from('invitations_gn').select('*').eq('gn_id', G()).order('created_at', { ascending: false }));
    },
    async relancerInvitations(une = null) {
      return check(await sb.rpc('relancer_invitations', { g: G(), une }));
    },
    async supprimerInvitation(id) {
      check(await sb.from('invitations_gn').delete().eq('id', id));
    },
    async invitationGn(jeton) {
      return check(await sb.rpc('invitation_gn', { j: jeton }))[0] || null;
    },
    // ----- Lot N : charte du GN, référents bien-être, signalements confidentiels -----
    // Version en cours de la charte d'un GN (null s'il n'en a pas)
    async getCharte(g = G()) {
      return check(await sb.from('chartes').select('*').eq('gn_id', g).order('version', { ascending: false }).limit(1))[0] || null;
    },
    async listVersionsCharte() {
      return check(await sb.from('chartes').select('*').eq('gn_id', G()).order('version', { ascending: false }));
    },
    async publierCharte(blocs) {
      return check(await sb.rpc('publier_charte', { g: G(), blocs }));
    },
    async accepterCharte(version, g = G()) {
      check(await sb.rpc('accepter_charte', { g, v: version }));
    },
    // Mes acceptations dans le GN courant (la plus récente d'abord)
    async mesAcceptationsCharte() {
      return check(await sb.from('charte_acceptations').select('version, accepte_le').eq('gn_id', G()).eq('user_id', await uid()).order('version', { ascending: false }));
    },
    async acceptationsCharte() {
      return check(await sb.rpc('acceptations_charte', { g: G() }));
    },
    async referentsBienetre(g = G()) {
      return check(await sb.rpc('referents_bienetre_gn', { g }));
    },
    async nommerReferentBienetre(userId) {
      check(await sb.from('referents_bienetre').insert({ gn_id: G(), user_id: userId }));
    },
    async retirerReferentBienetre(userId) {
      check(await sb.from('referents_bienetre').delete().eq('gn_id', G()).eq('user_id', userId));
    },
    async saveContactReferent(contact) {
      check(await sb.rpc('contact_referent', { g: G(), contact }));
    },
    // Vrai si je lis les signalements du GN courant (référent, ou ORGA+ d'un GN sans référent)
    async traiteBienetre() {
      return !!check(await sb.rpc('traite_bienetre', { g: G() }));
    },
    async signalerBienetre({ moment, message, anonyme = false }) {
      return check(await sb.rpc('signaler_bienetre', { g: G(), moment, message, anonyme }));
    },
    async mesSignalements() {
      return check(await sb.rpc('mes_signalements', { g: G() }));
    },
    async signalementsGn() {
      return check(await sb.rpc('signalements_gn', { g: G() }));
    },
    async repondreSignalement(id, texte) {
      check(await sb.rpc('repondre_signalement', { sid: id, texte }));
    },
    async statutSignalement(id, statut) {
      check(await sb.rpc('statut_signalement', { sid: id, nouveau: statut }));
    },

    // GN courant ; sur les pages publiques sans GN choisi : le premier GN publié
    async getEvent() {
      if (evCache && evCache.gn === gn) return { ...(await evCache.promesse) };
      const promesse = (async () => {
        if (gn) {
          const x = check(await sb.from('gns').select('*').eq('id', gn).maybeSingle());
          if (x) return avecImages(x);
        }
        const premier = check(await sb.from('gns').select('*').eq('statut', 'publie').order('date_debut', { nullsFirst: false }).limit(1));
        return avecImages(premier[0]) || {};
      })();
      evCache = { gn, promesse };
      promesse.catch(oublierEvent);
      return { ...(await promesse) };
    },
    async saveEvent(d) {
      const { logo_url, banniere_url, ...champs } = d;
      // (le serveur recalcule lui-même quelles photos sont masquées après un signalement)
      if (champs.souvenir) {
        champs.souvenir = {
          ...champs.souvenir,
          photos: (champs.souvenir.photos || []).map(({ chemin, legende }) => ({ chemin, legende })),
          liens: (champs.souvenir.liens || []).map(({ libelle, url }) => ({ libelle, url })),
        };
      }
      oublierEvent();
      check(await sb.from('gns').update(champs).eq('id', G()));
    },
    // Apparence du GN courant ; images : { logo, banniere } (Blob) ou null pour les retirer
    async saveApparence({ accent, ambiance }, images = {}) {
      oublierEvent();
      // l'ancienne image est effacée par le serveur dès que son chemin change
      const maj = { accent: accent || null, ambiance: ambiance || null };
      for (const cle of ['logo', 'banniere']) {
        if (!(cle in images)) continue;
        maj[`${cle}_chemin`] = null;
        if (images[cle]) {
          const ext = images[cle].type === 'image/png' ? 'png' : 'jpg';
          const chemin = `${G()}/apparence/${cle}-${Date.now()}.${ext}`;
          check(await stockage.from('documents').upload(chemin, images[cle], { contentType: images[cle].type || 'image/jpeg' }));
          maj[`${cle}_chemin`] = chemin;
        }
      }
      check(await sb.from('gns').update(maj).eq('id', G()));
    },

    // ----- Lot P : groupes et factions -----
    async listGroupes() {
      return check(await sb.from('groupes').select('*').eq('gn_id', G()).order('ordre').order('nom'));
    },
    async saveGroupe({ id, ...d }) {
      const champs = choisir(d, ['nom', 'genre', 'description', 'couleur', 'secret', 'membres_visibles', 'ordre']);
      if (id) check(await sb.from('groupes').update(champs).eq('id', id));
      else check(await sb.from('groupes').insert({ ...champs, gn_id: G() }));
    },
    async deleteGroupe(id) {
      check(await sb.from('groupes').delete().eq('id', id));
    },
    // Appartenances lisibles : toutes pour l'équipe orga, les siennes pour un joueur
    async listGroupeMembres() {
      return check(await sb.from('groupe_membres').select('groupe_id, user_id').eq('gn_id', G()));
    },
    // Membres avec leur nom et leur perso (groupes dont on voit les membres)
    async membresGroupes() {
      return check(await sb.rpc('membres_groupes', { g: G() }));
    },
    async ajouterMembresGroupe(groupeId, userIds) {
      if (!userIds.length) return;
      check(await sb.from('groupe_membres').upsert(userIds.map((u) => ({ groupe_id: groupeId, user_id: u, gn_id: G() })), { onConflict: 'groupe_id,user_id', ignoreDuplicates: true }));
    },
    async retirerMembreGroupe(groupeId, userId) {
      check(await sb.from('groupe_membres').delete().eq('groupe_id', groupeId).eq('user_id', userId));
    },

    // ----- Annonces -----
    async listAnnonces() {
      return check(await sb.from('annonces').select('*').eq('gn_id', G()).order('publie_le', { ascending: false }));
    },
    // d.cible_groupes : null = tout le GN, sinon les groupes visés (lot P)
    async createAnnonce(d) {
      check(await sb.from('annonces').insert({ ...d, gn_id: G() }));
    },
    // Lot X : relance par e-mail de ceux à qui il manque quelque chose
    async relancer(quoi, ids) {
      return check(await sb.rpc('relancer', { g: G(), quoi, ids }));
    },
    async dernieresRelances() {
      return check(await sb.rpc('dernieres_relances', { g: G() }));
    },
    async deleteAnnonce(id) {
      check(await sb.from('annonces').delete().eq('id', id));
    },

    // ----- Profils -----
    // Les participants du GN courant que l'on a le droit de voir
    async listProfiles() {
      const parts = check(await sb.from('participations').select('*').eq('gn_id', G()));
      const ids = parts.map((x) => x.user_id);
      if (!ids.length) return [];
      const [p, c, di] = await Promise.all([
        sb.from('profiles').select('*').in('id', ids).order('nom', { ascending: true, nullsFirst: false }),
        sb.from('coordonnees').select('*').in('id', ids),
        sb.from('droits_image').select('user_id, choix, choisi_le').eq('gn_id', G()),
      ]);
      const coords = new Map(check(c).map((y) => [y.id, y]));
      const partDe = new Map(parts.map((y) => [y.user_id, y]));
      const droitDe = new Map((di.error ? [] : di.data).map((y) => [y.user_id, y]));
      return check(p).map((x) => fusion({ ...x, super_admin: false }, coords.get(x.id), partDe.get(x.id), droitDe.get(x.id)));
    },
    async getProfile(id) {
      const [p, c, pa, di] = await Promise.all([
        sb.from('profiles').select('*').eq('id', id).maybeSingle(),
        sb.from('coordonnees').select('*').eq('id', id).maybeSingle(),
        sb.from('participations').select('*').eq('gn_id', G()).eq('user_id', id).maybeSingle(),
        sb.from('droits_image').select('choix, choisi_le').eq('gn_id', G()).eq('user_id', id).maybeSingle(),
      ]);
      const profil = check(p);
      return profil ? fusion({ ...profil, super_admin: false }, check(c), check(pa), di.error ? null : di.data) : null;
    },
    async saveProfile(id, d) {
      const pub = choisir(d, CHAMPS_PUBLICS);
      const perso = choisir(d, CHAMPS_PERSO);
      if (Object.keys(pub).length) check(await sb.from('profiles').update(pub).eq('id', id));
      if (Object.keys(perso).length) check(await sb.from('coordonnees').update(perso).eq('id', id));
    },
    async validerInscription(joueurId, oui) {
      check(await sb.from('participations').update({
        inscription_valide_le: oui ? new Date().toISOString() : null, inscription_valide_par: oui ? await uid() : null,
      }).eq('gn_id', G()).eq('user_id', joueurId));
    },
    // ----- Photo de profil -----
    // (l'ancienne photo est effacée par le serveur dès que le chemin change)
    async uploadPhoto(joueurId, blob) {
      const chemin = `${joueurId}/${Date.now()}.jpg`;
      await deposer('photos', chemin, blob, async () => check(await sb.from('profiles').update({ photo_chemin: chemin }).eq('id', joueurId)), { contentType: 'image/jpeg' });
    },
    async deletePhoto(joueurId) {
      check(await sb.from('profiles').update({ photo_chemin: null }).eq('id', joueurId));
    },
    // Renvoie { id du profil: adresse de la photo } pour une liste de profils
    // (adresses signées valables 1 h, gardées 50 min : pas redemandées ni les images rechargées à chaque page)
    async photoUrls(profils) {
      const avec = profils.filter((p) => p.photo_chemin);
      const maintenant = Date.now();
      const connue = (p) => { const x = photosSignees.get(p.photo_chemin); return x && x.fin > maintenant ? x.url : null; };
      const manquantes = avec.filter((p) => !connue(p));
      if (manquantes.length) {
        const liens = check(await stockage.from('photos').createSignedUrls(manquantes.map((p) => p.photo_chemin), 3600));
        manquantes.forEach((p, i) => { if (liens[i]?.signedUrl) photosSignees.set(p.photo_chemin, { url: liens[i].signedUrl, fin: maintenant + 50 * 60 * 1000 }); });
      }
      return Object.fromEntries(avec.map((p) => [p.id, connue(p)]).filter(([, url]) => url));
    },
    async listReferents() {
      return check(await sb.from('referents').select('*').eq('gn_id', G()));
    },
    async setReferents(joueurId, mjIds) {
      check(await sb.from('referents').delete().eq('gn_id', G()).eq('joueur_id', joueurId));
      if (mjIds.length) check(await sb.from('referents').insert(mjIds.map((m) => ({ gn_id: G(), joueur_id: joueurId, mj_id: m }))));
    },
    // L'équipe orga (ORGA et ORGA+) du GN courant ; un joueur reçoit le pseudo de ceux qui l'ont choisi
    async listOrganisateurs() {
      return check(await sb.rpc('organisateurs_gn', { g: G() }));
    },
    // ----- Super admin -----
    async listComptes(g = G()) {
      return toutesLesLignes(() => sb.rpc('admin_liste_comptes', { g }).order('id'));
    },
    // role : 'joueur', 'mj', 'mjplus', ou null pour retirer la personne du GN (le GN courant par défaut)
    async setRoleGn(userId, role, g = G()) {
      if (!role) check(await sb.from('participations').delete().eq('gn_id', g).eq('user_id', userId));
      else {
        // déjà inscrit : simple changement de rôle (permis à un ORGA+ par la règle de modification).
        // Un upsert passerait par la règle d'insertion, réservée au super admin, et serait refusé.
        const maj = check(await sb.from('participations').update({ role }).eq('gn_id', g).eq('user_id', userId).select('user_id'));
        if (!maj.length) check(await sb.from('participations').insert({ gn_id: g, user_id: userId, role }));
      }
    },
    async setDroits(userId, droits) {
      check(await sb.from('participations').update({ droits }).eq('gn_id', G()).eq('user_id', userId));
    },
    async listParticipationsToutes() {
      return toutesLesLignes(() => sb.from('participations').select('gn_id, user_id, role').order('gn_id').order('user_id'));
    },
    // Crée un GN ; modeleId : GN dont on reprend les règles (archétypes, compétences, tâches)
    async creerGn(d, modeleId) {
      const g = check(await sb.from('gns').insert(d).select().single());
      if (modeleId) check(await sb.rpc('copier_regles', { source: modeleId, cible: g.id }));
      return g;
    },
    async modifierGn(id, d) {
      oublierEvent();
      check(await sb.from('gns').update(d).eq('id', id));
    },
    // Supprime un GN et tout son contenu (ses fichiers sont effacés ensuite par le serveur)
    async supprimerGn(id) {
      check(await sb.from('gns').delete().eq('id', id));
      oublierEvent();
      if (gn === id) this.choisirGn(null);
    },
    async cloturerGn(id = G()) {
      check(await sb.rpc('cloturer_gn', { g: id }));
      oublierEvent();
    },
    async mesPersos() {
      const { data: { session } } = await sb.auth.getSession();
      return check(await sb.from('personnages').select('gn_id, nom, vivant, age, sexe, statut, archetype_id, competences, importe_de').eq('joueur_id', session.user.id));
    },
    async entretienQuotidien() {
      return check(await sb.rpc('entretien_quotidien'));
    },
    async listRelances() {
      return check(await sb.from('relances_inactivite').select('*'));
    },
    // Un ORGA+ désactive son GN (invisible de tous) ; seul le super admin le réactive
    async desactiverGn(id, oui = true) {
      check(await sb.rpc('desactiver_gn', { g: id, oui }));
      oublierEvent();
      if (oui && gn === id) this.choisirGn(null);
    },
    async listJournal() {
      return check(await sb.from('journal').select('*').eq('gn_id', G()).order('created_at', { ascending: false }).limit(500));
    },
    // ----- Réglages de ForgeRôle -----
    async getReglages() {
      return check(await sb.from('forge_reglages').select('*').eq('id', 1).maybeSingle()) || {};
    },
    async saveReglages(d) {
      const maj = Object.fromEntries(CHAMPS_REGLAGES.filter((k) => k in d).map((k) => [k, valeurReglage(k, d[k])]));
      if ('courriels_par_jour' in maj) maj.courriels_par_jour = Math.max(1, Number(maj.courriels_par_jour) || 280);
      check(await sb.from('forge_reglages').update({ ...maj, updated_at: new Date().toISOString() }).eq('id', 1));
    },

    // ----- Abonnements des vitrines (forfait d'encart, adhésion), enregistrés par l'admin -----
    async listAbonnements() {
      return check(await sb.from('abonnements').select('*, partenaires(nom, genre, slug, encart_jusqu_au)').order('fin', { ascending: false }));
    },
    async abonnementsVitrine(v) {
      return check(await sb.from('abonnements').select('*').eq('vitrine_id', v).order('fin', { ascending: false }));
    },
    async saveAbonnement(d) {
      const champs = Object.fromEntries(CHAMPS_ABONNEMENT.filter((k) => k in d).map((k) => [k, k === 'encart' ? !!d[k] : d[k] === '' ? null : d[k]]));
      if ('montant' in champs && champs.montant != null) champs.montant = Number(String(champs.montant).replace(',', '.'));
      champs.updated_at = new Date().toISOString();
      if (d.id) check(await sb.from('abonnements').update(champs).eq('id', d.id));
      else check(await sb.from('abonnements').insert(champs));
    },
    async deleteAbonnement(id) {
      check(await sb.from('abonnements').delete().eq('id', id));
    },

    // ----- Demandes de contact -----
    // Suivi d'une demande envoyée sans compte, grâce au lien secret reçu par e-mail
    async demandeParJeton(jeton) {
      return check(await sb.rpc('demande_par_jeton', { j: jeton }));
    },
    async repondreParJeton(jeton, texte) {
      check(await sb.rpc('repondre_par_jeton', { j: jeton, texte }));
    },
    // Droit d'accès et de portabilité : toutes mes données, dans un fichier
    async exporterMesDonnees() {
      const u = await uid();
      const de = async (table, col) => check(await sb.from(table).select('*').eq(col, u));
      const [profil, coordonnees, participations, personnages, fiches_pnj, bg, taches_faites, demandes, droits_image, signalements_photos] = await Promise.all([
        de('profiles', 'id'), de('coordonnees', 'id'), de('participations', 'user_id'), de('personnages', 'joueur_id'),
        de('fiches_pnj', 'user_id'), de('bg_fichiers', 'joueur_id'), de('taches_faites', 'joueur_id'),
        sb.from('demandes').select('id, motif, sujet, message, statut, gn_id, created_at, demande_messages(texte, de_la_forge, created_at)').eq('user_id', u).then(check),
        de('droits_image', 'user_id'), de('signalements_photos', 'auteur'),
      ]);
      // groupes et factions dont on fait partie (lot P)
      const groupes = check(await sb.from('groupe_membres').select('gn_id, created_at, groupes(nom, genre)').eq('user_id', u));
      const formulaires = check(await sb.from('formulaire_reponses').select('gn_id, reponses, repondu_le, maj_le, formulaires(titre, questions)').eq('user_id', u));
      const discord = check(await sb.from('discord_comptes').select('*').eq('user_id', u))[0] || null;
      const paiements = check(await sb.from('paiements').select('gn_id, montant_du, montant_paye, moyen, reference, note, solidaire_statut, solidaire_prix, maj_le').eq('user_id', u));
      return { exporte_le: new Date().toISOString(), profil: profil[0], coordonnees: coordonnees[0], participations, personnages, fiches_pnj, bg, taches_faites, demandes, droits_image, signalements_photos, groupes, formulaires, discord, paiements };
    },
    // Place prise sur le stockage gratuit (super admin) ; null si les fichiers restent dans Supabase
    // Chiffres clés de ForgeRôle (super admin)
    async statsForge() {
      return check(await sb.rpc('stats_forge'));
    },
    // Totaux de la page Statistiques (super admin)
    async statsDetaillees() {
      return check(await sb.rpc('stats_detaillees'));
    },
    async etatStockage() {
      return check(await sb.rpc('etat_stockage'));
    },
    // ----- Partenaires (annuaire public, géré par le super admin) -----
    async listPartenaires() {
      const liste = check(await sb.from('partenaires').select('*').order('nom'));
      return liste.map(avecImagesVitrine);
    },
    // logo : Blob (nouveau logo), null (le retirer) ou absent (inchangé)
    async savePartenaire(d, logo) {
      const { id } = d;
      const champs = choisir(d, ['nom', 'categorie', 'ville', 'site_url', 'accroche', 'description', 'encart_jusqu_au', 'actif', 'genre', 'slug', 'peut_creer_gn']);
      champs.updated_at = new Date().toISOString();
      if (logo === null) champs.logo_chemin = null;
      let nouvelId = id;
      const enregistrer = async () => {
        if (id) check(await sb.from('partenaires').update(champs).eq('id', id));
        else nouvelId = check(await sb.from('partenaires').insert(champs).select('id').single()).id;
      };
      if (!logo) {
        await enregistrer();
        return nouvelId;
      }
      champs.logo_chemin = `forge/partenaires/${Date.now()}.${logo.type === 'image/png' ? 'png' : 'jpg'}`;
      await deposer('documents', champs.logo_chemin, logo, enregistrer, { contentType: logo.type || 'image/jpeg' });
      return nouvelId;
    },
    async deletePartenaire(id) {
      check(await sb.from('partenaires').delete().eq('id', id));
    },

    // ----- Vitrines : page dédiée d'un partenaire ou d'une association -----
    urlImage: urlPublique,
    // version en ligne, par son adresse (null si elle n'existe pas ou est masquée)
    async getVitrine(slug) {
      return avecImagesVitrine(check(await sb.from('partenaires').select('*').eq('slug', slug).maybeSingle()));
    },
    // vitrines que je gère, avec l'état de leur brouillon
    async mesVitrines() {
      const u = await uid();
      if (!u) return [];
      const liens = check(await sb.from('vitrine_gerants').select('vitrine_id').eq('user_id', u));
      if (!liens.length) return [];
      const ids = liens.map((x) => x.vitrine_id);
      const [vitrines, brouillons] = await Promise.all([
        sb.from('partenaires').select('*').in('id', ids).order('nom').then(check),
        sb.from('vitrine_brouillons').select('vitrine_id, statut, motif_refus, soumis_le, updated_at').in('vitrine_id', ids).then(check),
      ]);
      return vitrines.map((v) => ({ ...avecImagesVitrine(v), brouillon: brouillons.find((b) => b.vitrine_id === v.id) || null }));
    },
    async getBrouillonVitrine(v) {
      const b = check(await sb.from('vitrine_brouillons').select('*').eq('vitrine_id', v).maybeSingle());
      return b ? { ...b, donnees: avecImagesVitrine(b.donnees) } : null;
    },
    // d : nom, categorie, ville, site_url, accroche, description, logo_chemin, banniere_chemin, accent, contenu
    async enregistrerVitrine(v, d, soumettre = false) {
      return check(await sb.rpc('enregistrer_vitrine', { v, d: sansUrlsVitrine(d), soumettre }));
    },
    async abandonnerVitrine(v) {
      check(await sb.rpc('abandonner_vitrine', { v }));
    },
    // dépose une image dans le dossier de la vitrine ; renvoie son chemin, à mettre dans le brouillon
    async deposerImageVitrine(v, image) {
      if (image.size > 5 * 1024 * 1024) throw new Error('Image trop lourde : 5 Mo maximum.');
      const chemin = `forge/vitrines/${v}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${image.type === 'image/png' ? 'png' : 'jpg'}`;
      check(await stockage.from('documents').upload(chemin, image, { contentType: image.type || 'image/jpeg' }));
      return chemin;
    },
    // brouillons soumis, avec la version en ligne pour comparer (super admin)
    async nbVitrinesAValider() {
      const { count, error } = await sb.from('vitrine_brouillons').select('vitrine_id', { count: 'exact', head: true }).eq('statut', 'soumis');
      check({ error });
      return count || 0;
    },
    async listVitrinesAValider() {
      const brouillons = check(await sb.from('vitrine_brouillons').select('*').eq('statut', 'soumis').order('soumis_le'));
      if (!brouillons.length) return [];
      const vitrines = check(await sb.from('partenaires').select('*').in('id', brouillons.map((b) => b.vitrine_id)));
      return brouillons.map((b) => ({ ...b, donnees: avecImagesVitrine(b.donnees), vitrine: avecImagesVitrine(vitrines.find((x) => x.id === b.vitrine_id)) }));
    },
    async validerVitrine(v) {
      check(await sb.rpc('valider_vitrine', { v }));
    },
    async refuserVitrine(v, motif) {
      check(await sb.rpc('refuser_vitrine', { v, motif }));
    },
    // gérants de toutes les vitrines (super admin) : [{ vitrine_id, user_id }]
    async listGerants() {
      return check(await sb.from('vitrine_gerants').select('vitrine_id, user_id, created_at'));
    },
    async ajouterGerant(v, userId) {
      check(await sb.from('vitrine_gerants').upsert({ vitrine_id: v, user_id: userId }, { onConflict: 'vitrine_id,user_id', ignoreDuplicates: true }));
    },
    async retirerGerant(v, userId) {
      check(await sb.from('vitrine_gerants').delete().eq('vitrine_id', v).eq('user_id', userId));
    },
    // GN publiés ou terminés d'une association (page publique)
    async gnsAssociation(a) {
      return check(await sb.rpc('gns_association', { a })).map((g) => ({ ...g, logo_url: urlPublique(g.logo_chemin) }));
    },
    // GN de l'association, y compris les brouillons (pour ses gérants)
    async gnsDeMonAsso(a) {
      return check(await sb.from('gns').select('id, slug, nom, statut, date_debut, desactive_le').eq('association_id', a).order('date_debut', { ascending: false, nullsFirst: true }));
    },
    // ----- Partenaires présents sur un GN (module « partenaires ») -----
    // page publique du GN : partenaires acceptés (sans le mot privé)
    async partenairesDuGn(g) {
      return check(await sb.rpc('partenaires_du_gn', { g })).map((p) => ({ ...p, logo_url: urlPublique(p.logo_chemin) }));
    },
    // vitrine publique : GN où le partenaire est présent
    async gnsDuPartenaire(v) {
      return check(await sb.rpc('gns_du_partenaire', { v }));
    },
    // liens d'un GN (orgas) ou d'une vitrine (gérants), avec demandes, invitations et refus
    async presencesGn(g) {
      return check(await sb.from('gn_partenaires').select('*').eq('gn_id', g).order('updated_at', { ascending: false }));
    },
    async presencesVitrine(v) {
      return check(await sb.from('gn_partenaires').select('*, gns(id, slug, nom, date_debut, date_fin, lieu, statut)').eq('partenaire_id', v).order('updated_at', { ascending: false }))
        .map(({ gns, ...l }) => ({ ...l, gn: gns }));
    },
    async demanderPresence(g, v, presence, message) {
      return check(await sb.rpc('demander_presence', { g, v, presence: presence || null, message: message || null }));
    },
    async inviterPartenaire(g, v, presence, message) {
      return check(await sb.rpc('inviter_partenaire', { g, v, presence: presence || null, message: message || null }));
    },
    async refuserPresence(g, v, motif) {
      check(await sb.rpc('refuser_presence', { g, v, motif: motif || null }));
    },
    async retirerPresence(g, v) {
      check(await sb.rpc('retirer_presence', { g, v }));
    },
    // infos pratiques du partenaire (lui ou les orgas) ; emplacement : orgas seulement
    async logistiquePartenaire(g, v, d, emplacement) {
      check(await sb.rpc('logistique_partenaire', { g, v, d, emplacement: emplacement ?? null }));
    },
    async creerGnAsso(asso, nom, slug) {
      return check(await sb.rpc('creer_gn_asso', { asso, nom, slug }));
    },
    // gérant d'une asso autorisée : publie son GN ou le repasse en brouillon
    async publierGnAsso(id, statut) {
      oublierEvent();
      check(await sb.from('gns').update({ statut }).eq('id', id));
    },

    // modules d'un GN qui vient d'être créé (l'ORGA+ les change ensuite dans Infos du GN)
    async reglerModules(id, modules) {
      oublierEvent();
      check(await sb.from('gns').update({ modules }).eq('id', id));
    },

    // ----- Bêta (version de test) : reglages.beta = { fin, max }, vide sur le vrai site -----
    async creerGnBeta(nom, slug) {
      return check(await sb.rpc('creer_gn_beta', { nom, slug }));
    },
    async mesGnBeta() {
      return check(await sb.rpc('mes_gn_beta'));
    },
    async etatBeta() {
      return check(await sb.rpc('etat_beta'));
    },
    async reglerBeta({ fin, max, code }) {
      check(await sb.rpc('regler_beta', { fin, max_comptes: Number(max), code }));
    },
    async effacerBeta() {
      return check(await sb.rpc('effacer_beta'));
    },

    // ----- Discord d'un GN (lisible des membres, ou de tous s'il est public) -----
    async getDiscord(g = gn) {
      if (!g) return null;
      return check(await sb.from('gn_discord').select('*').eq('gn_id', g).maybeSingle());
    },
    async saveDiscord({ url, public: pub }) {
      if (url) check(await sb.from('gn_discord').upsert({ gn_id: G(), url, public: !!pub, updated_at: new Date().toISOString() }, { onConflict: 'gn_id' }));
      // la base garde la ligne (sans lien) si un serveur Discord est connecté au bot
      else check(await sb.from('gn_discord').delete().eq('gn_id', G()));
    },

    // ----- Bot Discord ForgeRôle (fonction serveur forge-discord) -----
    // Adresse Discord où partir : lier son compte (compte), connecter le Discord du GN (gn) ou celui de ForgeRôle (forge)
    async discordLien(but, g = null) {
      if (!DISCORD_APP_ID) throw new Error('Le bot Discord n\'est pas encore configuré sur ce site.');
      const etat = check(await sb.rpc('discord_preparer', { but, g }));
      const p = new URLSearchParams({ client_id: DISCORD_APP_ID, response_type: 'code', redirect_uri: pageDuSite('discord.html'), state: etat });
      if (but === 'compte') p.set('scope', 'identify');
      else {
        p.set('scope', 'bot applications.commands');
        p.set('permissions', but === 'forge' ? DISCORD_PERMISSIONS_FORGE : DISCORD_PERMISSIONS_GN);
        p.set('integration_type', '0');
      }
      return `https://discord.com/oauth2/authorize?${p}`;
    },
    async discordAppel(action, corps = {}) {
      const { data, error } = await sb.functions.invoke('forge-discord', { body: { action, ...corps } });
      if (error) {
        let message = 'Le bot Discord ne répond pas. Réessayez dans un instant.';
        try { message = (await error.context.json()).error || message; } catch { /* réponse illisible */ }
        throw new Error(message);
      }
      return data;
    },
    async discordRetour({ code, etat }) {
      return this.discordAppel('retour', { code, etat, redirect_uri: pageDuSite('discord.html') });
    },
    async getMonDiscord() {
      return check(await sb.from('discord_comptes').select('pseudo, lie_le, messages_prives').eq('user_id', await uid()).maybeSingle());
    },
    async discordMessagesPrives(oui) { check(await sb.rpc('discord_mp_choix', { oui: !!oui })); },
    async delierDiscord() { return this.discordAppel('delier'); },
    async discordSalons(g = G()) { return this.discordAppel('salons', { gn: g }); },
    async discordConfigurer(reglages, g = G()) { return this.discordAppel('configurer', { gn: g, ...reglages }); },
    async discordAnnonceForge(sujet, corps) { check(await sb.rpc('discord_annonce_forge', { sujet, corps })); },
    async discordSynchroniser(g = G()) { return this.discordAppel('synchroniser', { gn: g }); },
    async discordSalonsGroupes(groupe = null, g = G()) { return this.discordAppel('salons_groupes', { gn: g, groupe }); },
    async discordDeconnecter(g = G()) { return this.discordAppel('deconnecter', { gn: g }); },
    async discordInstallerForge() { return this.discordAppel('installer'); },
    async discordAnimation(choix) { return this.discordAppel('animation', choix); },
    async discordDeconnecterForge() { return this.discordAppel('deconnecter_forge'); },

    // ----- Lettres d'infos par e-mail -----
    async nbDestinatairesLettre({ gn: g = null, cible }) {
      return check(await sb.rpc('nb_destinataires_lettre', { g, cible }));
    },
    async envoyerLettre({ gn: g = null, cible, sujet, corps }) {
      return check(await sb.rpc('envoyer_lettre', { g, cible, sujet, corps }));
    },
    async listLettres({ gn: g = null } = {}) {
      let q = sb.from('lettres').select('*').order('created_at', { ascending: false }).limit(50);
      q = g ? q.eq('gn_id', g) : q.is('gn_id', null);
      return check(await q);
    },

    // Derniers e-mails automatiques (super admin)
    async listCourriels() {
      return check(await sb.from('courriels').select('id, destinataire, sujet, motif, created_at, envoye_le, essais, erreur').order('created_at', { ascending: false }).limit(50));
    },
    async envoyerDemande({ motif, nom, email, sujet, message, details = {}, gn = null, jeton }) {
      const { data: { session } } = await sb.auth.getSession();
      if (!session && !gn) {
        // visiteur sans compte : la fonction serveur forge-contact vérifie d'abord la case anti-robots
        const { data, error } = await sb.functions.invoke('forge-contact', { body: { motif, nom, email, sujet, message, details, jeton } });
        if (error) {
          let msg = 'L\'envoi a échoué : réessayez dans un moment.';
          try { msg = (await error.context.json()).error || msg; } catch { /* réponse illisible */ }
          throw new Error(msg);
        }
        return data.id;
      }
      return check(await sb.rpc('envoyer_demande', { motif, nom, email, sujet: sujet || null, message, details, gn }));
    },
    // Demandes à traiter : celles de ForgeRôle (super admin) ou les questions d'un GN (gn)
    // Seulement le nombre, pour la pastille du menu
    async nbDemandesNouvelles({ gn = null } = {}) {
      let q = sb.from('demandes').select('id', { count: 'exact', head: true }).eq('statut', 'nouvelle');
      q = gn ? q.eq('gn_id', gn) : q.is('gn_id', null);
      const { count, error } = await q;
      check({ error });
      return count || 0;
    },
    async listDemandes({ gn = null } = {}) {
      let q = sb.from('demandes').select('*, demande_messages(count), demandes_notes(notes)').order('created_at', { ascending: false });
      q = gn ? q.eq('gn_id', gn) : q.is('gn_id', null);
      const rows = check(await q);
      return rows.map(({ demande_messages: m, demandes_notes: n, ...d }) => ({ ...d, notes_internes: n?.notes || '', nb_reponses: m?.[0]?.count || 0 }));
    },
    async listMesDemandes({ gn = null } = {}) {
      const { data: { session } } = await sb.auth.getSession();
      let q = sb.from('demandes').select('id, motif, sujet, message, statut, gn_id, created_at, updated_at, demande_messages(count)').eq('user_id', session.user.id).order('updated_at', { ascending: false });
      q = gn ? q.eq('gn_id', gn) : q.is('gn_id', null);
      return check(await q).map(({ demande_messages: m, ...d }) => ({ ...d, nb_reponses: m?.[0]?.count || 0 }));
    },
    async listMessagesDemande(demandeId) {
      return check(await sb.from('demande_messages').select('*').eq('demande_id', demandeId).order('created_at'));
    },
    async saveDemande(demandeId, d) {
      const updated_at = new Date().toISOString();
      if ('notes_internes' in d) check(await sb.from('demandes_notes').upsert({ demande_id: demandeId, notes: d.notes_internes || '', updated_at }, { onConflict: 'demande_id' }));
      check(await sb.from('demandes').update({ ...choisir(d, ['statut', 'gn_cree']), updated_at }).eq('id', demandeId));
    },
    // La réponse est gardée dans l'historique ; la base envoie aussi l'e-mail
    async repondreDemande(demandeId, texte, { deLaForge = true } = {}) {
      const { data: { session } } = await sb.auth.getSession();
      check(await sb.from('demande_messages').insert({ demande_id: demandeId, auteur: session.user.id, texte: texte.trim(), de_la_forge: deLaForge }));
    },
    async supprimerDemande(demandeId) {
      check(await sb.from('demandes').delete().eq('id', demandeId));
    },

    async setSuperAdmin(userId, oui) {
      check(await sb.from('profiles').update({ super_admin: oui }).eq('id', userId));
    },

    // ----- Personnages -----
    // ----- Fiches PNJ -----
    async listFichesPnj() {
      return check(await sb.from('fiches_pnj').select('*').eq('gn_id', G()));
    },
    async getFichePnj(userId) {
      return check(await sb.from('fiches_pnj').select('*').eq('gn_id', G()).eq('user_id', userId).maybeSingle());
    },
    async saveFichePnj(userId, champs) {
      check(await sb.from('fiches_pnj').upsert({ gn_id: G(), user_id: userId, champs, updated_at: new Date().toISOString() }, { onConflict: 'gn_id,user_id' }));
    },
    // Mon perso du GN dont le GN courant est la suite (null s'il n'y en a pas)
    async getPersonnagePrecedent() {
      const g = check(await sb.from('gns').select('suite_de, annees_ecoulees').eq('id', G()).single());
      if (!g.suite_de) return null;
      const [p, ancienGn] = await Promise.all([
        sb.from('personnages').select('*').eq('gn_id', g.suite_de).eq('joueur_id', await uid()).maybeSingle(),
        sb.from('gns').select('nom').eq('id', g.suite_de).maybeSingle(),
      ]);
      const perso = check(p);
      return perso ? { ...perso, gn_nom: check(ancienGn)?.nom || 'le GN précédent', annees_ecoulees: g.annees_ecoulees || 0 } : null;
    },
    async importerPerso() {
      check(await sb.rpc('importer_perso', { g: G() }));
    },
    async getPersonnage(joueurId) {
      return check(await sb.from('personnages').select('*').eq('gn_id', G()).eq('joueur_id', joueurId).maybeSingle());
    },
    async savePersonnage(joueurId, d) {
      check(await sb.from('personnages').upsert({ ...d, gn_id: G(), joueur_id: joueurId }, { onConflict: 'gn_id,joueur_id' }));
    },
    async listPersonnages() {
      return check(await sb.from('personnages').select('*').eq('gn_id', G()));
    },
    async validerPerso(joueurId, type, oui) {
      check(await sb.from('personnages').update(await validation(type, oui)).eq('gn_id', G()).eq('joueur_id', joueurId));
    },
    async deverrouillerPerso(joueurId) {
      check(await sb.from('personnages').update({
        ...(await validation('referent,mjplus', false)), statut: 'soumis',
      }).eq('gn_id', G()).eq('joueur_id', joueurId));
    },

    // ----- BG -----
    async listBg(joueurId) {
      let q = sb.from('bg_fichiers').select('*').eq('gn_id', G()).order('created_at', { ascending: false });
      if (joueurId) q = q.eq('joueur_id', joueurId);
      return check(await q);
    },
    async uploadBg(joueurId, file) {
      const chemin = `${G()}/${joueurId}/${Date.now()}-${nomDeFichierSur(file.name)}`;
      await deposer('bg', chemin, file, async () => check(await sb.from('bg_fichiers').insert({ gn_id: G(), joueur_id: joueurId, nom: file.name, chemin })));
    },
    async validerBg(item, type, oui) {
      check(await sb.from('bg_fichiers').update(await validation(type, oui)).eq('id', item.id));
    },
    async deleteBg(item) {
      check(await sb.from('bg_fichiers').delete().eq('id', item.id));
    },
    async bgUrl(item, telecharger = true) {
      const data = check(await stockage.from('bg').createSignedUrl(item.chemin, 3600, telecharger ? { download: item.nom } : undefined));
      return data.signedUrl;
    },

    // ----- Archétypes et compétences -----
    async listArchetypes() {
      return check(await sb.from('archetypes').select('*').eq('gn_id', G()).order('nom'));
    },
    async saveArchetype(d) {
      const { id, ...champs } = d;
      if (id) check(await sb.from('archetypes').update(champs).eq('id', id));
      else check(await sb.from('archetypes').insert({ ...champs, gn_id: G() }));
    },
    async deleteArchetype(id) {
      check(await sb.from('archetypes').delete().eq('id', id));
    },
    async listCompetences() {
      return check(await sb.from('competences').select('*').eq('gn_id', G()).order('cout').order('nom'));
    },
    async saveCompetence(d) {
      const { id, ...champs } = d;
      if (id) check(await sb.from('competences').update(champs).eq('id', id));
      else check(await sb.from('competences').insert({ ...champs, gn_id: G() }));
    },
    async deleteCompetence(id) {
      check(await sb.from('competences').delete().eq('id', id));
    },

    // ----- Fiche secrète ORGA -----
    async getSecret(joueurId) {
      return check(await sb.from('secrets_mj').select('*').eq('gn_id', G()).eq('joueur_id', joueurId).maybeSingle());
    },
    async listSecrets() {
      return check(await sb.from('secrets_mj').select('*').eq('gn_id', G()));
    },
    async saveSecret(joueurId, d) {
      check(await sb.from('secrets_mj').upsert({ ...d, gn_id: G(), joueur_id: joueurId, updated_at: new Date().toISOString() }, { onConflict: 'gn_id,joueur_id' }));
    },

    async deleteAccount(joueurId) {
      check(await sb.rpc('supprimer_compte', { cible: joueurId }));
    },

    // ----- Espace privé ORGA -----
    async listMjFichiers() {
      return check(await sb.from('mj_fichiers').select('*').eq('gn_id', G()).order('created_at', { ascending: false }));
    },
    async uploadMjFichier({ categorie, titre, description, auteur, file }) {
      const chemin = `${G()}/${nomDeFichierSur(categorie)}/${Date.now()}-${nomDeFichierSur(file.name)}`;
      await deposer('mj', chemin, file, async () => check(await sb.from('mj_fichiers').insert({ gn_id: G(), categorie, titre, description, auteur, nom: file.name, chemin })));
    },
    async deleteMjFichier(item) {
      check(await sb.from('mj_fichiers').delete().eq('id', item.id));
    },
    async mjFichierUrl(item, telecharger = true) {
      const data = check(await stockage.from('mj').createSignedUrl(item.chemin, 3600, telecharger ? { download: item.nom } : undefined));
      return data.signedUrl;
    },

    // ----- Tâches des joueurs -----
    async listTaches() {
      return check(await sb.from('taches').select('*').eq('gn_id', G()).order('ordre').order('created_at'));
    },
    async saveTache(d) {
      const { id, ...reste } = d;
      const champs = choisir(reste, ['titre', 'description', 'verification', 'echeance', 'ordre', 'cible_groupes']);
      if (id) check(await sb.from('taches').update(champs).eq('id', id));
      else check(await sb.from('taches').insert({ ...champs, gn_id: G() }));
    },
    async deleteTache(id) {
      check(await sb.from('taches').delete().eq('id', id));
    },
    async listTachesFaites() {
      return toutesLesLignes(() => sb.from('taches_faites').select('*').eq('gn_id', G()).order('tache_id').order('joueur_id'));
    },
    async cocherTache(tacheId, joueurId, oui) {
      if (oui) check(await sb.from('taches_faites').upsert({ tache_id: tacheId, joueur_id: joueurId }, { onConflict: 'tache_id,joueur_id', ignoreDuplicates: true }));
      else check(await sb.from('taches_faites').delete().eq('tache_id', tacheId).eq('joueur_id', joueurId));
    },

    // ----- Équipe orga -----
    async listEquipe() {
      const ev = await this.getEvent();
      if (!ev.id) return [];
      const membres = check(await sb.from('equipe').select('*').eq('gn_id', ev.id).order('ordre').order('nom'));
      return membres.map((m) => ({
        ...m, photo_url: m.photo_chemin ? stockage.from('documents').getPublicUrl(m.photo_chemin).data.publicUrl : null,
      }));
    },
    async saveEquipe(d, photo) {
      const { id, photo_url, ...champs } = d;
      const enregistrer = async () => {
        if (id) check(await sb.from('equipe').update(champs).eq('id', id));
        else check(await sb.from('equipe').insert({ ...champs, gn_id: G() }));
      };
      if (!photo) return enregistrer();
      champs.photo_chemin = `${G()}/equipe/${Date.now()}-${nomDeFichierSur(photo.name)}`;
      await deposer('documents', champs.photo_chemin, photo, enregistrer);
    },
    async deleteEquipe(item) {
      check(await sb.from('equipe').delete().eq('id', item.id));
    },

    // ----- Lot J : outils des orgas -----
    // Liens entre persos (orgas) et liens connus du joueur
    async listLiens() {
      return check(await sb.from('liens_persos').select('*').eq('gn_id', G()).order('created_at'));
    },
    async saveLien(d) {
      const { id, ...champs } = d;
      if (id) check(await sb.from('liens_persos').update(champs).eq('id', id));
      else check(await sb.from('liens_persos').insert({ ...champs, gn_id: G() }));
    },
    async deleteLien(id) {
      check(await sb.from('liens_persos').delete().eq('id', id));
    },
    async mesLiens() {
      return check(await sb.rpc('mes_liens', { g: G() }));
    },
    async persosCarte() {
      return check(await sb.rpc('persos_carte', { g: G() }));
    },
    // Paiements
    async listPaiements() {
      return check(await sb.rpc('paiements_gn', { g: G() }));
    },
    async savePaiement(userId, d) {
      const champs = choisir(d, ['montant_du', 'montant_paye', 'moyen', 'reference', 'note']);
      check(await sb.from('paiements').upsert({ ...champs, gn_id: G(), user_id: userId }, { onConflict: 'gn_id,user_id' }));
    },
    // PAF solidaire : demande de la personne, réponse d'un orga (prix null : refus), puis accord de la personne
    async solidaireRestantes(g = G()) {
      return check(await sb.rpc('solidaire_restantes', { g }));
    },
    async demanderSolidaire() {
      return check(await sb.rpc('demander_solidaire', { g: G() }));
    },
    async proposerSolidaire(userId, prix) {
      return check(await sb.rpc('proposer_solidaire', { g: G(), u: userId, prix }));
    },
    async repondreSolidaire(ok) {
      check(await sb.rpc('repondre_solidaire', { g: G(), ok }));
    },
    async monPaiement() {
      return check(await sb.from('paiements').select('*').eq('gn_id', G()).eq('user_id', await uid()).maybeSingle());
    },
    // Logistique
    async getMaLogistique() {
      return check(await sb.from('logistique').select('*').eq('gn_id', G()).eq('user_id', await uid()).maybeSingle());
    },
    // Réponse d'un inscrit (orgas : « Voir comme un joueur »)
    async logistiqueDe(userId) {
      return check(await sb.from('logistique').select('*').eq('gn_id', G()).eq('user_id', userId).maybeSingle());
    },
    async saveMaLogistique(d) {
      const champs = choisir(d, CHAMPS_LOGISTIQUE);
      check(await sb.from('logistique').upsert({ ...champs, gn_id: G(), user_id: await uid(), updated_at: new Date().toISOString() }, { onConflict: 'gn_id,user_id' }));
    },
    // Orgas : place attribuée et pointage à l'accueil
    async saveLogistiqueDe(userId, d) {
      const champs = choisir(d, ['place', 'arrive_le']);
      check(await sb.from('logistique').upsert({ ...champs, gn_id: G(), user_id: userId }, { onConflict: 'gn_id,user_id' }));
    },
    async getLogistiqueReglages() {
      return check(await sb.from('logistique_reglages').select('reglages').eq('gn_id', G()).maybeSingle())?.reglages || {};
    },
    async saveLogistiqueReglages(reglages) {
      check(await sb.from('logistique_reglages').upsert({ gn_id: G(), reglages, updated_at: new Date().toISOString() }, { onConflict: 'gn_id' }));
    },
    async comptesCouchages() {
      return check(await sb.rpc('logistique_comptes', { g: G() }));
    },
    async listLogistique() {
      return check(await sb.rpc('logistique_gn', { g: G() }));
    },
    async listCovoiturages() {
      return check(await sb.rpc('covoiturages', { g: G() }));
    },
    // Lot U : dotations de matériel (RLS : un inscrit ne lit que les règles communes, celles de ses groupes et ses dotations spéciales)
    async listDotations() {
      return check(await sb.from('dotations').select('*').eq('gn_id', G()).order('created_at'));
    },
    async saveDotation({ id, ...d }) {
      const champs = choisir(d, ['source', 'pour', 'competence_id', 'archetype_id', 'user_id', 'groupe_id', 'objet', 'quantite', 'note']);
      if (id) check(await sb.from('dotations').update(champs).eq('id', id).eq('gn_id', G()));
      else check(await sb.from('dotations').insert({ ...champs, gn_id: G() }));
    },
    // ----- Documents demandés aux inscrits (lot W, module « envois ») -----
    async listDocumentsDemandes() {
      return check(await sb.from('documents_demandes').select('*').eq('gn_id', G()).order('ordre').order('created_at'));
    },
    async saveDocumentDemande({ id, ...d }) {
      const champs = choisir(d, ['titre', 'consigne', 'pour', 'obligatoire', 'echeance', 'ordre']);
      if (id) check(await sb.from('documents_demandes').update(champs).eq('id', id).eq('gn_id', G()));
      else check(await sb.from('documents_demandes').insert({ ...champs, gn_id: G() }));
    },
    async deleteDocumentDemande(id) {
      check(await sb.from('documents_demandes').delete().eq('id', id).eq('gn_id', G()));
    },
    // les miens (inscrit), ou tous ceux du GN (orga chargé des inscriptions) : la base fait le tri
    async listDocumentsRecus() {
      return check(await sb.from('documents_recus').select('*').eq('gn_id', G()).order('depose_le', { ascending: false }));
    },
    async deposerDocumentRecu(demandeId, file, existant) {
      const moi = await uid();
      const chemin = `${G()}/envois/${moi}/${Date.now()}-${nomDeFichierSur(file.name)}`;
      await deposer('mj', chemin, file, async () => {
        if (existant) check(await sb.from('documents_recus').update({ nom: file.name, chemin }).eq('id', existant.id));
        else check(await sb.from('documents_recus').insert({ demande_id: demandeId, gn_id: G(), user_id: moi, nom: file.name, chemin }));
      });
    },
    async traiterDocumentRecu(id, statut, motif = null) {
      check(await sb.from('documents_recus').update({ statut, motif }).eq('id', id).eq('gn_id', G()));
    },
    async deleteDocumentRecu(id) {
      check(await sb.from('documents_recus').delete().eq('id', id).eq('gn_id', G()));
    },
    async documentRecuUrl(item, telecharger = true) {
      const data = check(await stockage.from('mj').createSignedUrl(item.chemin, 3600, telecharger ? { download: item.nom } : undefined));
      return data.signedUrl;
    },
    // ----- Formulaires (module « formulaires ») -----
    // joueur ou PNJ : ceux qui lui sont adressés ; orga chargé des formulaires : tous (la base fait le tri)
    async listFormulaires() {
      return check(await sb.from('formulaires').select('*').eq('gn_id', G()).order('created_at'));
    },
    async saveFormulaire({ id, ...d }) {
      const champs = choisir(d, ['titre', 'intro', 'pour', 'cible_groupes', 'anonyme', 'echeance', 'questions', 'statut']);
      if (id) return check(await sb.from('formulaires').update(champs).eq('id', id).eq('gn_id', G()).select().single());
      return check(await sb.from('formulaires').insert({ ...champs, gn_id: G() }).select().single());
    },
    async deleteFormulaire(id) {
      check(await sb.from('formulaires').delete().eq('id', id).eq('gn_id', G()));
    },
    async publierFormulaire(id, prevenir) {
      return check(await sb.rpc('publier_formulaire', { f: id, prevenir: !!prevenir }));
    },
    async relancerFormulaire(id) {
      return check(await sb.rpc('relancer_formulaire', { f: id }));
    },
    async compteursFormulaires() {
      return check(await sb.rpc('compteurs_formulaires', { g: G() }));
    },
    async suiviFormulaire(id) {
      return check(await sb.rpc('suivi_formulaire', { f: id }));
    },
    async reponsesFormulaire(id) {
      return check(await sb.rpc('reponses_formulaire', { f: id }));
    },
    async mesReponsesFormulaires() {
      return check(await sb.from('formulaire_reponses').select('formulaire_id, reponses, repondu_le, maj_le').eq('gn_id', G()));
    },
    async repondreFormulaire(id, reponses) {
      check(await sb.rpc('repondre_formulaire', { f: id, r: reponses }));
    },
    async deleteDotation(id) {
      check(await sb.from('dotations').delete().eq('id', id).eq('gn_id', G()));
    },
    async listRemisesDotations() {
      return check(await sb.from('dotations_remises').select('*').eq('gn_id', G()));
    },
    async setRemiseDotation(userId, remis) {
      if (remis) check(await sb.from('dotations_remises').upsert({ gn_id: G(), user_id: userId }, { onConflict: 'gn_id,user_id', ignoreDuplicates: true }));
      else check(await sb.from('dotations_remises').delete().eq('gn_id', G()).eq('user_id', userId));
    },
    // Trombinoscope
    async setTrombiAccord(oui) {
      check(await sb.from('participations').update({ trombi_accord: !!oui }).eq('gn_id', G()).eq('user_id', await uid()));
    },
    async trombinoscope() {
      return check(await sb.rpc('trombinoscope', { g: G() }));
    },
    // Retours après le jeu
    async getMonRetour() {
      return check(await sb.from('retours').select('*').eq('gn_id', G()).eq('user_id', await uid()).maybeSingle());
    },
    async saveMonRetour(d) {
      const champs = choisir(d, ['note', 'reponses', 'anonyme', 'citation_ok']);
      check(await sb.from('retours').upsert({ ...champs, gn_id: G(), user_id: await uid(), updated_at: new Date().toISOString() }, { onConflict: 'gn_id,user_id' }));
    },
    async listRetours() {
      return check(await sb.rpc('retours_gn', { g: G() }));
    },
    // Signalement d'une photo (type 'photo', cible = chemin) ou d'un lien d'archive (type 'lien', cible = adresse)
    // de la page souvenir d'un GN : masquée tout de suite, en attendant la décision d'un ORGA+
    async signalerPhoto(gnId, type, cible, motif) {
      check(await sb.rpc('signaler_photo', { g: gnId, t: type, c: cible, m: motif }));
    },
    async mesSignalementsPhotos(gnId) {
      const u = await uid();
      if (!u) return [];
      return check(await sb.from('signalements_photos').select('*').eq('gn_id', gnId).eq('auteur', u).order('created_at', { ascending: false }));
    },
    // Signalements du GN courant (ORGA+), avec le nom de leur auteur
    async listSignalementsPhotos() {
      const liste = check(await sb.from('signalements_photos').select('*').eq('gn_id', G()).order('created_at', { ascending: false }));
      const ids = [...new Set(liste.map((x) => x.auteur).filter(Boolean))];
      const noms = ids.length ? check(await sb.from('profiles').select('id, prenom, nom').in('id', ids)) : [];
      const nomDe = new Map(noms.map((p) => [p.id, `${p.prenom || ''} ${p.nom || ''}`.trim()]));
      return liste.map((x) => ({ ...x, auteur_nom: nomDe.get(x.auteur) || (x.auteur ? 'Compte ForgeRôle' : 'Compte supprimé') }));
    },
    // decision : 'retiree' (photo retirée et effacée) ou 'gardee' (remise en ligne, réponse obligatoire)
    async traiterSignalementPhoto(id, decision, reponse) {
      check(await sb.rpc('traiter_signalement_photo', { sid: id, decision, rep: reponse || null }));
      oublierEvent();
    },
    // Page souvenir : photos rangées dans le bucket public documents, sous <GN>/souvenir/
    async uploadSouvenirPhoto(blob) {
      const chemin = `${G()}/souvenir/${Date.now()}.jpg`;
      check(await stockage.from('documents').upload(chemin, blob, { contentType: 'image/jpeg' }));
      return { chemin, url: urlPublique(chemin) };
    },

    // ----- Documents publics -----
    async listDocuments() {
      const ev = await this.getEvent();
      if (!ev.id) return [];
      return check(await sb.from('documents').select('*').eq('gn_id', ev.id).order('created_at', { ascending: false }));
    },
    // Un document ciblé sur des groupes (lot P) n'est pas public : son fichier va dans l'espace privé « mj »
    async uploadDocument({ titre, description, file, cible_groupes = null }) {
      const cible = cible_groupes?.length ? cible_groupes : null;
      const chemin = `${G()}/${cible ? 'groupes/' : ''}${Date.now()}-${nomDeFichierSur(file.name)}`;
      await deposer(cible ? 'mj' : 'documents', chemin, file, async () => check(await sb.from('documents').insert({ gn_id: G(), titre, description, nom: file.name, chemin, cible_groupes: cible })));
    },
    async deleteDocument(item) {
      check(await sb.from('documents').delete().eq('id', item.id));
    },
    async documentUrl(item, telecharger = true) {
      if (item.cible_groupes) return check(await stockage.from('mj').createSignedUrl(item.chemin, 3600, telecharger ? { download: item.nom } : undefined)).signedUrl;
      return stockage.from('documents').getPublicUrl(item.chemin, telecharger ? { download: item.nom } : undefined).data.publicUrl;
    },
  };
}
