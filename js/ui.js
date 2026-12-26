// Petits outils partagés par toutes les pages.
import { markdownHtml } from './markdown.js?v=124';
import { debutEnregistrement } from './saisie.js?v=124';

export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function fmtDate(d) {
  if (!d) return '';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(d) ? new Date(d + 'T12:00:00') : new Date(d);
  return date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export function fmtDateCourte(d) {
  if (!d) return '';
  return new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function fmtDateHeure(d) {
  if (!d) return '';
  return new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function datesEvenement(ev) {
  if (!ev?.date_debut) return 'Date à venir';
  if (!ev.date_fin || ev.date_fin === ev.date_debut) return 'Le ' + fmtDate(ev.date_debut);
  return `Du ${fmtDate(ev.date_debut)} au ${fmtDate(ev.date_fin)}`;
}

export function joursAvant(dateIso) {
  if (!dateIso) return null;
  const debut = new Date(dateIso + 'T00:00:00');
  const auj = new Date();
  auj.setHours(0, 0, 0, 0);
  return Math.round((debut - auj) / 86400000);
}

export function compteARebours(ev) {
  const j = joursAvant(ev?.date_debut);
  if (j == null) return '';
  if (j > 1) return `J-${j}`;
  if (j === 1) return 'C\'est demain !';
  if (j === 0) return 'C\'est aujourd\'hui !';
  // GN de plusieurs jours : il n'est passé qu'après le dernier
  if (joursAvant(ev.date_fin) >= 0 && ev.date_fin) return 'C\'est en ce moment !';
  return 'Événement passé';
}

export function toast(message, type = 'ok') {
  let zone = document.getElementById('toasts');
  if (!zone) {
    zone = document.createElement('div');
    zone.id = 'toasts';
    document.body.appendChild(zone);
  }
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.setAttribute('role', 'status');
  el.textContent = message;
  zone.appendChild(el);
  setTimeout(() => el.remove(), type === 'erreur' ? 6000 : 3500);
}

// Exécute une action en affichant les erreurs proprement
// (l'événement « forge-action » prévient l'espace : une action qui finit après un changement de page ne doit pas
// redessiner l'ancienne page par-dessus la nouvelle)
// (debutEnregistrement : le texte du formulaire envoyé n'est plus « non enregistré », voir saisie.js)
export async function action(bouton, fn, messageOk) {
  const finSaisie = debutEnregistrement(bouton);
  let reussi = false;
  if (bouton) bouton.disabled = true;
  try {
    const travail = fn();
    document.dispatchEvent(new CustomEvent('forge-action', { detail: Promise.resolve(travail).catch(() => {}) }));
    const r = await travail;
    reussi = true;
    if (messageOk) toast(messageOk);
    return r;
  } catch (e) {
    console.error(e);
    toast(e.message || 'Une erreur est survenue.', 'erreur');
    return undefined;
  } finally {
    if (bouton) bouton.disabled = false;
    finSaisie(reussi);
  }
}

export function lireFormulaire(form) {
  const d = {};
  for (const el of form.elements) {
    if (!el.name || el.type === 'file') continue;
    d[el.name] = el.value.trim() === '' ? null : el.value.trim();
  }
  return d;
}

// Case d'un export tableur : un texte qui commence par = + - ou @ serait exécuté comme une formule à l'ouverture
// (n'importe quel inscrit peut l'écrire dans son profil). Les numéros (+33 6…) et les nombres négatifs passent tels quels.
export function celluleCsv(v) {
  let t = String(v ?? '');
  if (/^[=@\t\r]/.test(t) || (/^[+-]/.test(t) && !/^[+-][\d\s.,()/-]*$/.test(t))) t = `'${t}`;
  return `"${t.replace(/"/g, '""')}"`;
}
// lignes : tableau de tableaux → texte CSV pour Excel ou LibreOffice (points-virgules)
export const enCsv = (lignes) => lignes.map((l) => l.map(celluleCsv).join(';')).join('\r\n');
export function telechargerCsv(lignes, nomFichier) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + enCsv(lignes)], { type: 'text/csv;charset=utf-8' }));
  a.download = nomFichier;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
// Lit un fichier texte ou CSV : UTF-8, sinon l'encodage qu'Excel utilise en français (les accents seraient perdus)
export async function lireFichierTexte(fichier) {
  const octets = await fichier.arrayBuffer();
  try { return new TextDecoder('utf-8', { fatal: true }).decode(octets); } catch { return new TextDecoder('windows-1252').decode(octets); }
}
// Lignes et cellules d'un CSV ou d'un copier-coller de tableur (séparateur ; , ou tabulation, guillemets)
export function lireCsv(texte) {
  texte = String(texte || '').replace(/^\ufeff/, '');
  const premiere = texte.split(/\r?\n/)[0] || '';
  const sep = ['\t', ';', ','].sort((a, b) => premiere.split(b).length - premiere.split(a).length)[0];
  const lignes = [];
  let ligne = [], champ = '', guillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (guillemets) {
      if (c === '"' && texte[i + 1] === '"') { champ += '"'; i++; } else if (c === '"') guillemets = false; else champ += c;
    } else if (c === '"' && champ === '') guillemets = true;
    else if (c === sep) { ligne.push(champ); champ = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texte[i + 1] === '\n') i++;
      ligne.push(champ); champ = '';
      if (ligne.some((x) => x.trim())) lignes.push(ligne);
      ligne = [];
    } else champ += c;
  }
  ligne.push(champ);
  if (ligne.some((x) => x.trim())) lignes.push(ligne);
  return lignes.map((l) => l.map((x) => x.trim()));
}

// Textes longs : mise en forme Markdown façon Discord (voir js/markdown.js), sans HTML brut.
export function texteEnParagraphes(t) {
  return markdownHtml(t || '');
}

// Les comptes fictifs de supabase/donnees-test.sql (sans mot de passe connu : seul l'Admin ForgeRôle les ouvre)
const COMPTES_TEST = [
  ['Camille Durand', 'camille.durand', 'ORGA+ des Ombres de Valmont et des Cendres du Nord (brouillon), gère l\'asso Les Compagnons de Valmont'],
  ['Lucas Martin', 'lucas.martin', 'ORGA de Valmont (voit tous les joueurs, annonces, questions), référent bien-être'],
  ['Léa Robert', 'lea.robert', 'ORGA de Valmont (inscriptions, paiements, dotations, groupes) et des Cendres du Nord'],
  ['Inès Bernard', 'ines.bernard', 'Joueuse sur 4 GN : fiche et BG validés à Valmont, perso repris dans Le Retour des Automates'],
  ['Hugo Petit', 'hugo.petit', 'Joueur Valmont (fiche soumise, droit à l\'image refusé, a posé une question) et Lucioles'],
  ['Nathan Richard', 'nathan.richard', 'Joueur Valmont (fiche en brouillon, demande la PAF solidaire) et La Dernière Relève ; son perso est mort aux Automates'],
  ['Chloé Moreau', 'chloe.moreau', 'Joueuse Valmont, faction secrète, fiche validée par le référent seulement ; pseudo affiché ; PAF solidaire à La Dernière Relève'],
  ['Théo Simon', 'theo.simon', 'Joueur mineur (16 ans) à Valmont, autorisation parentale déposée'],
  ['Manon Laurent', 'manon.laurent', 'Inscription Valmont pas encore validée, 1re en liste d\'attente des Lucioles'],
  ['Jules Lefebvre', 'jules.lefebvre', 'Joueur Valmont et Lucioles, gère la vitrine Atelier Fer & Cuir (modification à valider)'],
  ['Sarah Michel', 'sarah.michel', 'PNJ à Valmont et aux Lucioles (fiche PNJ remplie)'],
  ['Adam Garcia', 'adam.garcia', 'PNJ à Valmont (faction secrète), aux Automates et à La Dernière Relève (dans 4 jours)'],
  ['Élodie Fontaine', 'elodie.fontaine', 'ORGA+ du Bal des Lucioles (complet, liste d\'attente), a désactivé Le Festin des Corbeaux, joueuse aux Automates'],
  ['Raphaël Girard', 'raphael.girard', 'ORGA+ de La Nuit des Automates (passé) et de sa suite, gère l\'asso Rouages & Vapeur'],
  ['Yanis Benali', 'yanis.benali', 'Joueur Lucioles, a signalé une photo souvenir, peut reprendre son perso dans la suite'],
  ['Zoé Lambert', 'zoe.lambert', 'ORGA+ de La Dernière Relève (commence dans 4 jours, tous les modules), joueuse des Lucioles'],
  ['Bastien Roux', 'bastien.roux', 'ORGA de La Dernière Relève (inscriptions, formulaires), 2e en liste d\'attente des Lucioles, invité au Retour des Automates'],
  ['Margaux Leroy', 'margaux.leroy', 'Gère la vitrine Les Fils de Brume (costumier), sans GN'],
  ['Paul Nouveau', 'paul.nouveau', 'Compte tout neuf : profil vide, aucun GN'],
].map(([nom, id, role]) => ({ nom, role, email: `${id}@forgerole-test.invalid` }));

// Menu « Changer de compte » du bandeau de la version de test
function selecteurComptesTest(api) {
  const d = document.createElement('details');
  d.className = 'comptes-test';
  d.innerHTML = '<summary>Changer de compte</summary><div class="comptes-test-liste">Chargement…</div>';
  const liste = d.querySelector('.comptes-test-liste');
  const aller = (bouton, faire) => action(bouton, async () => {
    await faire();
    location.href = 'espace.html#profil';
  });
  d.addEventListener('toggle', async () => {
    if (!d.open) return;
    const actuel = (await api.getSession().catch(() => null))?.user.email || '';
    const perso = api.compteTestPerso();
    const enPerso = actuel && !actuel.endsWith('@forgerole-test.invalid');
    liste.innerHTML = `
      <p class="aide">Connecté : <strong>${esc(actuel || 'personne')}</strong></p>
      ${perso && !enPerso ? `<button type="button" class="bouton" data-perso>Revenir à mon compte (${esc(perso)})</button>` : ''}
      ${COMPTES_TEST.map((c, i) => `
        <button type="button" class="compte-test${c.email === actuel ? ' actuel' : ''}" data-i="${i}" ${c.email === actuel ? 'disabled' : ''}>
          <strong>${esc(c.nom)}</strong><span>${esc(c.role)}</span>
        </button>`).join('')}
      <p class="aide">Menu visible de l'Admin ForgeRôle seulement. Votre compte est gardé : un bouton permet d'y revenir sans mot de passe.</p>`;
    liste.querySelector('[data-perso]')?.addEventListener('click', (e) => aller(e.currentTarget, () => api.revenirCompteTestPerso()));
    liste.querySelectorAll('[data-i]').forEach((b) => {
      b.onclick = () => aller(b, () => api.changerCompteTest(COMPTES_TEST[b.dataset.i].email));
    });
  });
  // fermer en cliquant ailleurs
  document.addEventListener('click', (e) => { if (d.open && !d.contains(e.target)) d.open = false; });
  return d;
}

// Bêta (version de test) : ce que chaque testeur doit savoir, sur toutes les pages
const dateFr = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
export const lienDiscord = (r) => (/^https:\/\//.test(r?.discord_url || '') ? r.discord_url : null);
function bandeauBetaHtml(r) {
  const discord = lienDiscord(r);
  return `Site de bêta-test, jusqu'au ${esc(dateFr(r.beta.fin))} : tout sera ensuite effacé.
    <strong>N'entrez pas de vraies infos de santé ni de vrai contact d'urgence.</strong>
    <a href="aide.html#beta">En savoir plus</a>${discord ? ` · <a href="${esc(discord)}" target="_blank" rel="noopener">Donner mon avis sur Discord</a>` : ''}`;
}

export function bandeauDemo(api) {
  // version de test (test.forgerole.fr) : bandeau permanent, tout en haut, pour ne jamais la confondre avec la vraie
  if (/^(test|forgerole-test)\./.test(location.hostname)) {
    const t = document.createElement('div');
    t.className = 'bandeau-demo bandeau-test';
    t.innerHTML = '<span>Version de test de ForgeRôle : données fictives, tout peut être effacé. Le vrai site est forgerole.fr.</span>';
    if (api.peutChangerCompte) api.peutChangerCompte().then((oui) => { if (oui) t.append(selecteurComptesTest(api)); }).catch(() => {});
    reglagesPublics ||= api.getReglages().catch(() => ({}));
    reglagesPublics.then((r) => {
      if (!r.beta) return;
      t.querySelector('span').innerHTML = bandeauBetaHtml(r);
      // textes qui changent pendant la bêta (chacun crée et publie ses GN)
      document.querySelectorAll('[data-beta], [data-hors-beta]').forEach((el) => { el.hidden = !('beta' in el.dataset); });
    });
    queueMicrotask(() => document.body.prepend(t));
  }
  if (api.mode !== 'demo') return;
  const b = document.createElement('div');
  b.className = 'bandeau-demo';
  b.innerHTML = 'Mode démo : données fictives enregistrées dans votre navigateur uniquement. '
    + '<button type="button" class="lien">Réinitialiser la démo</button>';
  b.querySelector('button').onclick = () => {
    if (confirm('Effacer toutes les données de démo et repartir de zéro ?')) {
      api.resetDemo();
      location.href = 'index.html';
    }
  };
  document.body.prepend(b);
}

// Ouvre un fichier (BG, document) dans un nouvel onglet ou le télécharge
export async function ouvrirFichier(obtenirUrl, item) {
  const url = await action(null, () => obtenirUrl(item));
  if (!url) return;
  const a = document.createElement('a');
  a.href = url;
  a.download = item.nom || '';
  a.target = '_blank';
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// Numéro de téléphone : renvoie ce qui ne va pas, ou '' s'il est plausible.
// Sans indicatif, c'est un numéro français ; les autres pays commencent par + (ou 00).
const chiffresTel = (v) => String(v).replace(/\(0\)/g, '').replace(/[\s.()/-]/g, '').replace(/^00/, '+').replace(/^\+(33|32|41)0/, '+$1');
const NATIONAUX_TEL = { 33: /^[1-79]\d{8}$/, 32: /^\d{8,9}$/, 41: /^\d{9}$/ };
export function erreurTelephone(v) {
  const t = chiffresTel(v ?? '');
  if (!t) return '';
  if (!/^\+?\d+$/.test(t)) return 'Un numéro de téléphone ne contient que des chiffres (et un + devant l\'indicatif du pays).';
  if (t[0] !== '+') return /^0[1-79]\d{8}$/.test(t) ? '' : 'Un numéro français a 10 chiffres et commence par 0. Pour un autre pays, commencez par l\'indicatif, par exemple +32 ou +41.';
  const national = NATIONAUX_TEL[t.slice(1, 3)];
  const ok = national ? national.test(t.slice(3)) : /^\+[1-9]\d{7,14}$/.test(t);
  return ok ? '' : 'Ce numéro ne correspond pas à son indicatif : vérifiez qu\'il est complet.';
}
// Même présentation pour tous les numéros français ; les autres gardent les espaces choisis par la personne
export function formaterTelephone(v) {
  const t = chiffresTel(v);
  const fr = t.match(/^(0|\+33)(\d)(\d{8})$/);
  if (!fr) return v.trim().replace(/^00\s*/, '+').replace(/\s+/g, ' ');
  return `${fr[1] === '0' ? '0' : '+33 '}${fr[2]} ${fr[3].match(/../g).join(' ')}`;
}
// Tous les champs de téléphone du site. Un numéro déjà enregistré n'est contrôlé que si on le modifie : il ne bloque personne.
document.addEventListener('input', ({ target: c }) => {
  if (c.type === 'tel') c.setCustomValidity(c.value === c.defaultValue ? '' : erreurTelephone(c.value));
});
document.addEventListener('change', ({ target: c }) => {
  if (c.type === 'tel' && c.value !== c.defaultValue && c.value.trim() && !erreurTelephone(c.value)) c.value = formaterTelephone(c.value);
});

// o: 'sante' = onglet « Santé et urgence » de Mon profil (les autres sont dans « Moi »)
// req: obligatoire ; avec gn: true, seulement pour les personnes inscrites à un GN (demandé à l'inscription)
export const CHAMPS_PROFIL = [
  { k: 'nom', l: 'Nom', req: true },
  { k: 'prenom', l: 'Prénom', req: true },
  { k: 'date_naissance', l: 'Date de naissance', type: 'date', req: true, gn: true },
  { k: 'telephone', l: 'Téléphone', type: 'tel', req: true, gn: true, aide: 'Hors de France, commencez par l\'indicatif : +32, +41…' },
  { k: 'discord', l: 'Pseudo Discord', aide: 'Pour vous retrouver sur le Discord du GN.' },
  { k: 'urgence_nom', o: 'sante', l: 'Contact d\'urgence (nom et lien)', req: true, gn: true, aide: 'Ex. : Marie Dupont (mère). Prévenez la personne que vous l\'indiquez ici.' },
  { k: 'urgence_telephone', o: 'sante', l: 'Téléphone du contact d\'urgence', type: 'tel', req: true, gn: true },
  { k: 'regime', o: 'sante', l: 'Régime alimentaire', type: 'select', options: ['Aucun', 'Végétarien', 'Végétalien', 'Sans gluten', 'Sans porc', 'Autre (préciser dans les remarques)'] },
  { k: 'sante', o: 'sante', l: 'Allergies, traitements ou infos médicales utiles aux organisateurs', type: 'textarea' },
  { k: 'remarques', o: 'sante', l: 'Remarques', type: 'textarea' },
];

// Ce qu'il faut avoir rempli pour participer à un GN
const infosManquantes = (p) => CHAMPS_PROFIL.filter((c) => c.req && !p?.[c.k]);
export const profilComplet = (p) => !infosManquantes(p).length;

export function nomComplet(p) {
  const n = `${p?.prenom || ''} ${p?.nom || ''}`.trim();
  return n || p?.email || 'Sans nom';
}

// Nom montré aux autres participants : le pseudo si la personne l'a choisi. Les orgas voient nomComplet().
export const nomPublic = (p) => (p?.afficher_pseudo && p.pseudo ? p.pseudo : nomComplet(p));
// Rappel du pseudo à côté du vrai nom, pour les orgas (les joueurs entre eux ne connaissent que lui)
export const pseudoHtml = (p) => (p?.pseudo ? ` <small class="aide" title="${p.afficher_pseudo ? 'Pseudo affiché aux autres participants' : 'Pseudo (non affiché aux autres participants)'}">« ${esc(p.pseudo)} »</small>` : '');

// Pseudo et case « l'afficher », à placer juste après le nom et le prénom (Mon profil et création de compte)
export function champsPseudoHtml(p) {
  return `<div class="champ"><label for="f-pseudo">Pseudo</label>
      <input id="f-pseudo" name="pseudo" value="${esc(p?.pseudo)}" minlength="2" maxlength="40" autocomplete="nickname"></div>
    <div class="champ pleine" id="bloc-pseudo">
      <label class="case"><input type="checkbox" id="afficher-pseudo"${p?.afficher_pseudo ? ' checked' : ''}> Afficher mon pseudo à la place de mon nom et de mon prénom</label>
      <small id="apercu-pseudo" aria-live="polite"></small>
      <small>Facultatif. Les orgas de vos GN, leurs référents bien-être (si vous leur écrivez sans rester anonyme) et l’admin ForgeRôle voient toujours votre vrai nom.</small></div>`;
}
// Montre en direct le nom que verront les autres participants ; renvoie une fonction qui dit si le pseudo est à afficher
export function brancherPseudo(form) {
  const coche = form.querySelector('#afficher-pseudo');
  const val = (k) => form.elements[k].value.trim();
  const maj = () => {
    coche.disabled = !val('pseudo');
    const nom = nomPublic({ prenom: val('prenom'), nom: val('nom'), pseudo: val('pseudo'), afficher_pseudo: coche.checked });
    const vide = !val('prenom') && !val('nom') && !(val('pseudo') && coche.checked);
    form.querySelector('#apercu-pseudo').innerHTML = vide ? '' : `Les autres participants verront : <strong>${esc(nom)}</strong>`;
  };
  ['prenom', 'nom', 'pseudo'].forEach((k) => form.elements[k].addEventListener('input', maj));
  coche.addEventListener('change', maj);
  maj();
  return () => !!val('pseudo') && coche.checked;
}

// apresNom : champs ajoutés juste après le nom et le prénom ; onglet : seulement les champs de cet onglet de Mon profil ;
// inscrit : faux si la personne n'est inscrite à aucun GN (les infos utiles aux orgas sont alors facultatives)
export function champsProfilHtml(p, { apresNom = '', onglet, inscrit = true, champs = CHAMPS_PROFIL } = {}) {
  return champs.filter((c) => !onglet || (c.o || 'moi') === onglet).map((c) => {
    const v = p?.[c.k] ?? '';
    const obligatoire = c.req && (inscrit || !c.gn);
    const req = obligatoire ? ' required' : '';
    const etoile = obligatoire ? ' <span class="requis" aria-hidden="true">*</span>' : '';
    let champ;
    if (c.type === 'textarea') {
      champ = `<textarea id="f-${c.k}" name="${c.k}" rows="3">${esc(v)}</textarea>`;
    } else if (c.type === 'select') {
      champ = `<select id="f-${c.k}" name="${c.k}"><option value="">— Choisir —</option>${c.options.map((o) => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    } else {
      champ = `<input id="f-${c.k}" name="${c.k}" type="${c.type || 'text'}" value="${esc(v)}"${req}>`;
    }
    const pleine = c.type === 'textarea' ? ' pleine' : '';
    return `<div class="champ${pleine}"><label for="f-${c.k}">${esc(c.l)}${etoile}</label>${champ}${c.aide ? `<small>${esc(c.aide)}</small>` : ''}${c.type === 'tel' && erreurTelephone(v) ? '<small class="tel-a-verifier">Ce numéro semble incorrect ou incomplet : pensez à le vérifier.</small>' : ''}</div>${c.k === 'prenom' ? apresNom : ''}`;
  }).join('');
}

export const STATUTS_PERSO = {
  brouillon: 'Brouillon',
  soumis: 'Envoyé aux ORGA',
  valide: 'Fiche PJ validée 🔒',
};

export function badgeStatut(statut) {
  if (!statut) return '<span class="badge badge-vide">Pas de perso</span>';
  return `<span class="badge badge-${statut}">${esc(STATUTS_PERSO[statut] || statut)}</span>`;
}

export function age(dateNaissance, aLaDate) {
  if (!dateNaissance) return null;
  const n = new Date(dateNaissance + 'T12:00:00');
  const ref = aLaDate ? new Date(aLaDate + 'T12:00:00') : new Date();
  let a = ref.getFullYear() - n.getFullYear();
  const m = ref.getMonth() - n.getMonth();
  if (m < 0 || (m === 0 && ref.getDate() < n.getDate())) a--;
  return a;
}

// ---------------------------------------------------------------------
//  Visionneuse : lire un document (PDF, Word, texte, image) sans le télécharger
// ---------------------------------------------------------------------
const EXT_TEXTE = ['txt', 'md', 'csv', 'json'];
const EXT_IMAGE = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'];
const EXT_WORD = ['docx'];

function extension(nom) {
  const m = /\.([a-z0-9]+)$/i.exec(nom || '');
  return m ? m[1].toLowerCase() : '';
}

export function peutVisionner(nom) {
  const e = extension(nom);
  return e === 'pdf' || EXT_TEXTE.includes(e) || EXT_IMAGE.includes(e) || EXT_WORD.includes(e);
}

let mammothPromesse = null;
function chargerMammoth() {
  if (window.mammoth) return Promise.resolve(window.mammoth);
  mammothPromesse ||= new Promise((ok, ko) => {
    const s = document.createElement('script');
    s.src = new URL('./vendor/mammoth.browser.min.js', import.meta.url).href;
    s.onload = () => ok(window.mammoth);
    s.onerror = () => ko(new Error('Impossible de charger le lecteur Word.'));
    document.head.appendChild(s);
  });
  return mammothPromesse;
}

const STYLE_DOC = `<style>
  body { font: 16px/1.6 Georgia, serif; color: #1d1d1d; background: #fff; max-width: 780px; margin: 0 auto; padding: 2rem 1.5rem; }
  img { max-width: 100%; height: auto; } table { border-collapse: collapse; } td, th { border: 1px solid #ccc; padding: .3em .5em; }
</style>`;

let urlsTemporaires = [];

export async function visionner(obtenirUrl, item, titre) {
  let dlg = document.getElementById('visionneuse');
  if (!dlg) {
    dlg = document.createElement('dialog');
    dlg.id = 'visionneuse';
    dlg.className = 'visionneuse';
    dlg.innerHTML = `
      <header><h2></h2><span class="boutons">
        <button type="button" class="bouton bouton-secondaire bouton-petit" data-telecharger>Télécharger</button>
        <button type="button" class="bouton bouton-petit" data-fermer>Fermer</button></span></header>
      <div class="visionneuse-corps"></div>`;
    dlg.querySelector('[data-fermer]').onclick = () => dlg.close();
    dlg.addEventListener('close', () => {
      dlg.querySelector('.visionneuse-corps').innerHTML = '';
      urlsTemporaires.forEach((u) => URL.revokeObjectURL(u));
      urlsTemporaires = [];
    });
    document.body.appendChild(dlg);
  }
  dlg.querySelector('h2').textContent = titre || item.titre || item.nom;
  dlg.querySelector('[data-telecharger]').onclick = () => ouvrirFichier(obtenirUrl, item);
  const corps = dlg.querySelector('.visionneuse-corps');
  corps.innerHTML = '<p class="chargement">Chargement du document…</p>';
  dlg.showModal();

  const e = extension(item.nom);
  try {
    if (!peutVisionner(item.nom)) {
      corps.innerHTML = `<p class="vide">L'aperçu n'est pas possible pour ce format (.${esc(e)}). Utilisez « Télécharger ».</p>`;
      return;
    }
    const url = await obtenirUrl(item, false);
    const reponse = await fetch(url);
    if (!reponse.ok) throw new Error('Fichier introuvable.');
    const blob = await reponse.blob();
    const blobUrl = (type) => {
      const u = URL.createObjectURL(type ? new Blob([blob], { type }) : blob);
      urlsTemporaires.push(u);
      return u;
    };
    if (e === 'pdf') {
      corps.innerHTML = `<iframe title="${esc(item.nom)}" src="${blobUrl('application/pdf')}"></iframe>`;
    } else if (EXT_IMAGE.includes(e)) {
      corps.innerHTML = `<div class="visionneuse-image"><img alt="${esc(item.nom)}" src="${blobUrl(e === 'svg' ? 'image/svg+xml' : null)}"></div>`;
    } else if (EXT_TEXTE.includes(e)) {
      corps.innerHTML = `<pre class="visionneuse-texte">${esc(await blob.text())}</pre>`;
    } else if (EXT_WORD.includes(e)) {
      const mammoth = await chargerMammoth();
      const r = await mammoth.convertToHtml({ arrayBuffer: await blob.arrayBuffer() });
      const iframe = document.createElement('iframe');
      iframe.title = item.nom;
      iframe.setAttribute('sandbox', '');
      iframe.srcdoc = `<!DOCTYPE html><meta charset="utf-8">${STYLE_DOC}${r.value}`;
      corps.innerHTML = '';
      corps.appendChild(iframe);
    }
  } catch (err) {
    console.error(err);
    corps.innerHTML = `<p class="encart encart-erreur">Impossible d'afficher le document : ${esc(err.message)}</p>`;
  }
}

// Boutons « Lire » + « Télécharger » pour une liste de fichiers
export function boutonsFichierHtml(i, nom, { supprimer = false } = {}) {
  return `<span class="boutons">
    ${peutVisionner(nom) ? `<button type="button" class="bouton" data-lire="${i}">Lire</button>` : ''}
    <button type="button" class="bouton bouton-secondaire" data-telecharger="${i}">Télécharger</button>
    ${supprimer ? `<button type="button" class="lien lien-danger" data-suppr="${i}">Supprimer</button>` : ''}
  </span>`;
}

export function brancherBoutonsFichier(racine, liste, obtenirUrl) {
  racine.querySelectorAll('[data-lire]').forEach((b) => {
    b.onclick = () => visionner(obtenirUrl, liste[b.dataset.lire]);
  });
  racine.querySelectorAll('[data-telecharger]').forEach((b) => {
    b.onclick = () => ouvrirFichier(obtenirUrl, liste[b.dataset.telecharger]);
  });
}

// ---------------------------------------------------------------------
//  Rôles
// ---------------------------------------------------------------------
export const ROLES = {
  joueur: 'Joueur',
  pnj: 'PNJ',
  mj: 'ORGA',
  mjplus: 'ORGA+',
  admin: 'Admin ForgeRôle',
};
// Rôles qu'on peut avoir dans un GN (le super admin est global)
export const ROLES_GN = { joueur: 'Joueur', pnj: 'PNJ', mj: 'ORGA', mjplus: 'ORGA+' };
// Membre de l'équipe orga d'un GN (ORGA ou ORGA+)
export const estOrgaRole = (role) => role === 'mj' || role === 'mjplus';
export const STATUTS_GN = { brouillon: 'Brouillon', publie: 'Publié', archive: 'Terminé' };
const NIVEAUX = { joueur: 0, pnj: 0, mj: 1, mjplus: 2, admin: 3 };
export const niveauRole = (role) => NIVEAUX[role] ?? -1;

export function badgeRole(role) {
  if (!role || role === 'joueur') return '';
  if (role === 'pnj') return '<span class="badge badge-pnj">PNJ</span>';
  return `<span class="badge badge-mj">${esc(ROLES[role] || role)}</span>`;
}

// Carte d'un membre de l'équipe orga (page publique et espace ORGA)
export function carteMembreHtml(m) {
  const initiales = m.nom.split(/\s+/).map((x) => x[0] || '').join('').slice(0, 2).toUpperCase();
  return `<div class="membre-photo">${m.photo_url ? `<img src="${esc(m.photo_url)}" alt="">` : `<span>${esc(initiales)}</span>`}</div>
    <h3>${esc(m.nom)}</h3>${m.role_orga ? `<p class="membre-role">${esc(m.role_orga)}</p>` : ''}
    ${m.bio ? `<div class="membre-bio texte">${texteEnParagraphes(m.bio)}</div>` : ''}`;
}

// ---------------------------------------------------------------------
//  Photos de profil
// ---------------------------------------------------------------------
// Réduit une image (max 400 px, JPEG) avant l'envoi : rapide et léger
export function redimensionnerImage(file, max = 400, type = 'image/jpeg') {
  return new Promise((ok, ko) => {
    if (!file.type.startsWith('image/')) { ko(new Error('Choisissez une image (JPG, PNG…).')); return; }
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const echelle = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * echelle);
      c.height = Math.round(img.height * echelle);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? ok(b) : ko(new Error('Image illisible.'))), type, 0.85);
    };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error('Image illisible.')); };
    img.src = url;
  });
}

export function avatarHtml(url, nom, taille = 'petit') {
  const initiales = String(nom || '?').split(/\s+/).map((x) => x[0] || '').join('').slice(0, 2).toUpperCase();
  return `<span class="avatar avatar-${taille}">${url ? `<img src="${esc(url)}" alt="">` : esc(initiales)}</span>`;
}

// Pages publiques : ?g=<adresse du GN> choisit le GN affiché (et celui de l'espace après connexion).
// Renvoie le GN affiché et ajoute son adresse aux liens entre pages publiques.
export async function gnDeLAdresse(api) {
  const slug = new URLSearchParams(location.search).get('g');
  if (slug) {
    const g = await api.trouverGn(slug);
    // adresse inconnue (ou GN pas encore publié) : on ne montre surtout pas un autre GN à la place
    if (!g) return null;
    api.choisirGn(g.id);
  }
  const ev = await api.getEvent();
  if (ev.id) {
    appliquerApparence(ev);
    const marque = document.getElementById('marque');
    if (marque) marque.innerHTML = marqueHtml(ev);
    // modules désactivés : on masque les liens et sections correspondants
    const mods = modulesActifs(ev);
    if (!mods.documents) document.querySelectorAll('a[href$="#documents"], #documents').forEach((x) => x.remove());
  }
  if (ev.slug) {
    document.querySelectorAll('a[href^="gn.html"]').forEach((a) => {
      const [base, ancre] = a.getAttribute('href').split('#');
      a.setAttribute('href', `${base.split('?')[0]}?g=${encodeURIComponent(ev.slug)}${ancre ? '#' + ancre : ''}`);
    });
  }
  return ev;
}

// ---------------------------------------------------------------------
//  Apparence et modules de chaque GN
// ---------------------------------------------------------------------
// Thèmes proposés : pour un GN (Infos du GN, choix de l'ORGA+) et pour les pages ForgeRôle (Mon profil).
// Leurs couleurs, en mode sombre et en mode clair, sont dans css/style.css ; accent = couleur principale par défaut.
export const AMBIANCES = {
  sombre: { nom: 'Forge (par défaut)', accent: '#d9a441' },
  nuit: { nom: 'Nuit bleue', accent: '#d9a441' },
  foret: { nom: 'Forêt', accent: '#d9a441' },
  braise: { nom: 'Braise', accent: '#d9a441' },
  brume: { nom: 'Brume', accent: '#d9a441' },
  abysses: { nom: 'Abysses', accent: '#4fc3c7' },
  givre: { nom: 'Givre', accent: '#8ecbec' },
  arcanes: { nom: 'Arcanes', accent: '#bd93f0' },
  velours: { nom: 'Velours', accent: '#e8859c' },
  dunes: { nom: 'Dunes', accent: '#e6b877' },
  parchemin: { nom: 'Parchemin', accent: '#d3bd8d' },
  neon: { nom: 'Néon', accent: '#ff6ad5' },
  acier: { nom: 'Acier', accent: '#b4c0ca' },
};

// Choix d'un thème : une vignette par thème, à ses propres couleurs (champ radio « nom »)
export function choixThemeHtml(nom, actuel, { legende = 'Thème', aide = '' } = {}) {
  return `<fieldset class="choix-themes pleine"><legend>${esc(legende)}</legend>
    ${Object.entries(AMBIANCES).map(([k, a]) => `<label class="choix-theme accent-perso" data-ambiance="${k}" style="--accent-base:${a.accent}"><input type="radio" name="${esc(nom)}" value="${k}"${(AMBIANCES[actuel] ? actuel : 'sombre') === k ? ' checked' : ''}> ${esc(a.nom)}</label>`).join('')}
    ${aide ? `<small>${esc(aide)}</small>` : ''}</fieldset>`;
}

// Modules qu'un GN peut activer ou non
// [clé, nom, ce qu'il fait en une ligne, activé par défaut, famille (celle du menu), détail].
// Sans famille : ce n'est pas un module à cocher dans l'onglet Modules, mais une option d'une autre page (indiquée en commentaire).
export const MODULES = [
  ['pnj', 'PNJ', 'Des places, une fiche et une page à part pour les PNJ.', true, 'Participants',
    'Inscriptions comme PNJ avec leur tarif et leurs places, page PNJ des orgas, et une fiche PNJ à la place de la fiche de perso.'],
  ['groupes', 'Groupes et factions', 'Répartir les inscrits et leur parler groupe par groupe.', true, 'Participants',
    'Les orgas répartissent joueurs et PNJ en groupes et factions (secrets ou non), et leur réservent des annonces, documents et tâches.'],
  ['tablees', 'Groupes d\'amis', 'Les inscrits font venir leurs amis par un lien.', false, 'Participants',
    'Les orgas voient qui vient avec qui : utile pour l\'écriture des persos, le couchage et le covoiturage.'],
  ['paiements', 'Suivi des paiements', 'Qui a payé quoi, à la main ou par import.', false, 'Participants',
    'Saisie à la main ou import de l\'export de la billetterie. Chacun voit son statut dans « Mon inscription ».'],
  ['trombi', 'Trombinoscope', 'Les visages des inscrits qui l\'acceptent.', false, 'Participants',
    'Photos et noms de persos, visibles des membres du GN seulement.'],
  ['securite', 'Charte et bien-être', 'Charte à accepter, référents bien-être, signalements.', true, 'Participants',
    'Charte et règlement à accepter pour s\'inscrire, référents bien-être affichés sur la page du GN et signalements confidentiels.'],
  ['faq', 'FAQ', 'Les réponses aux questions qui reviennent.', true, 'Communication',
    'Écrite par l\'orga, sur la page publique du GN et dans l\'espace des inscrits.'],
  ['taches', 'Tâches', 'Une liste de choses à faire, avec échéances.', true, 'Demandes aux joueurs',
    'Chaque joueur voit ce qu\'il lui reste à faire avant le jeu. Certaines tâches se cochent toutes seules.'],
  ['formulaires', 'Formulaires', 'Les mêmes questions à tout le monde.', false, 'Demandes aux joueurs',
    'Envies de jeu, choix d\'ateliers, sondage… Chacun répond dans son espace, avec synthèse, relances et export tableur. Anonyme possible.'],
  ['envois', 'Documents à recevoir', 'Autorisation parentale, certificat, photo…', false, 'Demandes aux joueurs',
    'Chaque inscrit dépose le sien depuis son espace, l\'orga le valide ou le refuse avec un motif. Effacés 3 mois après le jeu.'],
  ['competences', 'Compétences', 'Choisies par les joueurs avec un budget de points.', true, 'Contenu du jeu',
    'Compétences et archétypes du GN, avec prérequis possibles, à choisir sur la fiche de perso.'],
  ['bg', 'BG', 'L\'histoire de chaque perso, à télécharger.', true, 'Contenu du jeu',
    'Les ORGA déposent un BG par joueur ; il devient visible une fois validé.'],
  ['dotations', 'Matériel', 'Ce que l\'orga remet à chacun au début du jeu.', false, 'Contenu du jeu',
    'Pour tous, par archétype, par compétence, par groupe ou faction, ou spécial. Chaque joueur voit le sien ; les orgas ont la liste à préparer et la liste par personne, imprimables.'],
  ['liens', 'Liens entre persos', 'Alliés, rivaux, familles… et leur carte.', false, 'Contenu du jeu',
    'Chaque joueur voit les liens connus sur sa fiche ; les secrets restent chez les orgas.'],
  ['documents', 'Documents publics', 'Règles et documents sur la page du GN.', true, 'Contenu du jeu',
    'Lisibles de tous, ou réservés à certains groupes. Les documents internes des orgas sont toujours là, avec ou sans ce module.'],
  ['logistique', 'Venir au GN (logistique)', 'Arrivée, repas, couchage, covoiturage.', false, 'Sur place',
    'Chacun remplit sa venue, aide au montage et au rangement comprise. Les orgas ont la liste d\'accueil, la fiche cuisine, le plan de couchage et les exports.'],
  ['partenaires', 'Partenaires présents', 'Artisans, costumiers, boutiques sur le GN.', false, 'Sur place',
    'Ils demandent à venir depuis leur vitrine ou vous les invitez ; une fois acceptés, ils apparaissent sur la page du GN et le GN sur leur vitrine.'],
  ['retours', 'Retours après le jeu', 'Un questionnaire une fois le jeu passé.', false, 'Fin du GN',
    'Note et questions réglables, anonyme possible.'],
  ['souvenir', 'Page souvenir', 'Texte, photos et citations, après le jeu.', false, 'Fin du GN',
    'Page publique, une fois le GN terminé.'],
  ['attente', 'Liste d\'attente', 'Quand le GN est complet, les nouvelles inscriptions attendent une place.', false], // Infos du GN > Inscriptions et tarifs
  ['droit_image', 'Droit à l\'image', 'Chacun choisit à l\'inscription ce que l\'orga peut faire de ses photos.'], // Infos du GN > Inscriptions et tarifs
  ['solidaire', 'PAF solidaire', 'Un tarif plus bas pour les petits budgets, validé par l\'orga.', false], // sous Suivi des paiements
  ['discord', 'Bot Discord', 'Rôles, annonces et rappels sur le Discord du GN.', false], // Infos du GN > Discord
  ['equipe', 'Page équipe', 'L\'équipe orga sur la page du GN.'], // Équipe orga > Page publique
];
export const MODULES_A_COCHER = MODULES.filter((m) => m[4]);
// Trois formules pour démarrer : elles cochent les modules, rien n'est définitif
export const FORMULES = [
  ['essentiel', 'Essentiel', 'Inscriptions, charte, tâches, FAQ et documents. Pour un petit GN ou une première fois.', ['securite', 'taches', 'faq', 'documents']],
  ['classique', 'Classique', 'L\'Essentiel, avec compétences, BG, PNJ, groupes, paiements et logistique.', ['securite', 'taches', 'faq', 'documents', 'competences', 'bg', 'pnj', 'groupes', 'paiements', 'logistique']],
  ['complet', 'Complet', 'Tous les modules.', MODULES_A_COCHER.map(([m]) => m)],
];
export const modulesDeFormule = (cle) => {
  const actifs = FORMULES.find(([k]) => k === cle)[3];
  return Object.fromEntries(MODULES_A_COCHER.map(([m]) => [m, actifs.includes(m)]));
};
export const choixFormuleHtml = () => `<fieldset class="champ pleine choix-formule"><legend>Formule de départ</legend>
          ${FORMULES.map(([k, nom, desc]) => `<label class="case"><input type="radio" name="formule" value="${k}"${k === 'classique' ? ' checked' : ''}> <span><strong>${esc(nom)}</strong><br><small>${esc(desc)}</small></span></label>`).join('')}
          <small>Vous pourrez ajouter ou retirer chaque module dans Infos du GN, onglet Modules.</small></fieldset>`;
export const avecListeAttente = (g) => modulesActifs(g).attente;
// un module sans réglage prend sa valeur par défaut (activé, sauf indication contraire)
export const modulesActifs = (g) => {
  const actifs = Object.fromEntries(MODULES.map(([m, , , defaut = true]) => [m, g?.modules?.[m] ?? defaut]));
  actifs.solidaire &&= actifs.paiements;
  return actifs;
};

function rgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Applique la couleur, le thème et la bannière d'un GN à la page (sans GN : le thème choisi par la personne)
export function appliquerApparence(g) {
  const racine = document.documentElement;
  const st = racine.style;
  window.forgeTheme?.themeDuGn(g?.id ? (AMBIANCES[g.ambiance] ? g.ambiance : 'sombre') : null);
  racine.toggleAttribute('data-banniere', !!g?.banniere_url);
  if (g?.banniere_url) st.setProperty('--image-hero', `url("${g.banniere_url}")`);
  else st.removeProperty('--image-hero');
  if (/^#[0-9a-f]{6}$/i.test(g?.accent || '')) {
    const [r, v, b] = rgb(g.accent);
    const lum = (0.299 * r + 0.587 * v + 0.114 * b) / 255;
    st.setProperty('--accent-base', g.accent);
    st.setProperty('--accent-base-texte', lum > 0.55 ? '#17120a' : '#ffffff');
  } else {
    ['--accent-base', '--accent-base-texte'].forEach((k) => st.removeProperty(k));
  }
}

// Nom du GN dans l'en-tête, avec son logo s'il en a un
export function marqueHtml(g) {
  return `${g?.logo_url ? `<img class="logo-gn" src="${esc(g.logo_url)}" alt="">` : ''}${esc(g?.nom || 'GN')}`;
}

// ---------------------------------------------------------------------
//  Inscription à un GN : joueur ou PNJ, code si le GN est sur invitation
// ---------------------------------------------------------------------
// Texte des places restantes pour un rôle (places : nombre max, nb : déjà inscrits)
export function textePlaces(places, nb, attente = true) {
  if (!places) return '';
  return nb >= places ? `complet (${places} places)${attente ? ' : liste d\'attente' : ''}` : `${places - nb} place(s) sur ${places}`;
}

// Montant du tarif (« 60 € (repas compris) » → 60), null s'il n'y a pas de nombre
export function prixDeBase(g, role) {
  const m = String((role === 'pnj' ? g?.prix_pnj : g?.prix_joueur) || '').replace(/\s/g, '').match(/\d+(?:[.,]\d+)?/);
  return m ? Number(m[0].replace(',', '.')) : null;
}

// ---------------------------------------------------------------------
//  PAF solidaire : demandée par la personne, validée par un orga ; donner plus reste libre
// ---------------------------------------------------------------------
// Prix solidaire fixé par l'orga pour ce rôle (joueurs seulement), ou null : proposé au cas par cas
export const prixSolidaire = (g, role) => (role !== 'pnj' && g?.solidaire_prix != null ? Number(g.solidaire_prix) : null);
export const avecSolidaire = (g, role = 'joueur') => modulesActifs(g).solidaire && prixDeBase(g, role) > 0;
export const texteSolidaire = (g) => (avecSolidaire(g) ? `PAF solidaire : ${prixSolidaire(g) != null ? euros(prixSolidaire(g)) : 'possible'}, sur demande à l'inscription` : '');
// Invitation à donner plus, montant libre
export const donLibreHtml = (g, role) => `<p class="aide">Vous pouvez donner un peu plus ? Payez le montant de votre choix au-dessus de ${esc(euros(prixDeBase(g, role)))} : le surplus aide celles et ceux qui ont un petit budget à venir.</p>`;
export function demandeSolidaireHtml(g, role, restantes) {
  const prix = prixSolidaire(g, role);
  const complet = restantes === 0;
  return `<label class="case"><input type="checkbox" name="solidaire"${complet ? ' disabled' : ''}> <span>Je demande une PAF solidaire${prix != null ? ` : <strong>${esc(euros(prix))}</strong> au lieu de ${esc(euros(prixDeBase(g, role)))}` : ''}</span></label>
      <p class="aide">${complet ? 'Toutes les places en PAF solidaire sont prises pour l\'instant : écrivez à l\'orga pour en parler.'
    : `Pour les petits budgets, sans justificatif. ${prix != null ? 'Un orga valide votre demande' : 'Un orga vous propose un tarif, que vous acceptez ou non'} ; attendez sa réponse avant de payer. Seuls les orgas chargés des paiements voient votre demande.${restantes ? ` ${restantes} place${restantes > 1 ? 's' : ''} encore disponible${restantes > 1 ? 's' : ''}.` : ''}`}</p>`;
}

export function tarifsHtml(g) {
  const lignes = [];
  if (g.prix_joueur) lignes.push(`Joueur : <strong>${esc(g.prix_joueur)}</strong>`);
  if (g.prix_pnj && recrutePnj(g)) lignes.push(`PNJ : <strong>${esc(g.prix_pnj)}</strong>`);
  if (texteSolidaire(g)) lignes.push(esc(texteSolidaire(g)));
  const billet = /^https?:\/\//.test(g.billetterie_url || '') ? `<a class="bouton bouton-secondaire bouton-petit" href="${esc(g.billetterie_url)}" target="_blank" rel="noopener">Billetterie</a>` : '';
  return lignes.length || billet ? `<p class="tarifs">${lignes.join(' · ')} ${billet}</p>` : '';
}

// Ouvre une fenêtre de choix ; renvoie { role, code } ou null si la personne annule
// ---------------------------------------------------------------------
//  Droit à l'image (lot M) : choix de chaque participant, GN par GN.
//  Pas de réponse = refus.
// ---------------------------------------------------------------------
export const DROITS_IMAGE = {
  oui: { court: 'Accepté', libelle: 'J\'accepte', detail: 'Les photos où j\'apparais peuvent être publiées : page souvenir publique, réseaux et archives de l\'orga.' },
  interne: { court: 'Entre participants', libelle: 'Seulement entre participants', detail: 'Trombinoscope et photos partagées aux inscrits du GN, mais rien en public.' },
  non: { court: 'Refusé', libelle: 'Je refuse', detail: 'Aucune photo publiée où l\'on me reconnaît, et pas de trombinoscope.' },
};
export const libelleDroitImage = (c) => (DROITS_IMAGE[c]?.court || 'Pas de réponse (refus)');
export const badgeDroitImage = (c) => `<span class="badge ${{ oui: 'badge-valide', interne: 'badge-soumis', non: 'badge-vide' }[c] || 'badge-brouillon'}" title="${esc(DROITS_IMAGE[c]?.detail || 'Pas encore de réponse : à considérer comme un refus')}">📷 ${esc(libelleDroitImage(c))}</span>`;
export function choixDroitImageHtml(actuel, prefixe = 'di', { titre = true } = {}) {
  return `<fieldset class="champ choix-droit-image"><legend${titre ? '' : ' class="visuellement-cache"'}>Droit à l'image <span class="requis">*</span></legend>
      <p class="aide">Des photos peuvent être prises pendant le jeu. Que peut-on faire de votre image ? ${titre ? 'Vous pourrez changer d\'avis à tout moment dans « Mon inscription ».' : 'Vous pouvez changer d\'avis à tout moment.'}</p>
      ${Object.entries(DROITS_IMAGE).map(([cle, d]) => `<label class="choix-role-inscription" for="${prefixe}-${cle}"><input type="radio" id="${prefixe}-${cle}" name="droit_image" value="${cle}" required${actuel === cle ? ' checked' : ''}>
        <span><strong>${esc(d.libelle)}</strong><br><small>${esc(d.detail)}</small></span></label>`).join('')}
    </fieldset>`;
}

// Infos du profil demandées au moment de s'inscrire à un GN : seulement celles qui manquent
async function blocInfosHtml(p) {
  const champs = infosManquantes(p);
  if (!champs.length) return '';
  const beta = (await reglagesPublics)?.beta;
  return `<fieldset class="champ infos-inscription"><legend>Vos infos pour les orgas</legend>
      <p class="aide">Obligatoires pour participer à un GN. Elles sont gardées dans votre profil : vous ne les remplissez qu'une fois. Seuls les ORGA+ et les ORGA chargés des inscriptions les voient.</p>
      ${beta ? '<p class="encart encart-attention"><strong>Bêta-test :</strong> n\'entrez rien de vrai, inventez un téléphone et un contact d\'urgence.</p>' : ''}
      ${champsProfilHtml(p, { champs })}
      ${champs.some((c) => c.k === 'date_naissance') ? `<label class="case" data-parental hidden><input type="checkbox" name="accord_parental"> <span>J'ai moins de 15 ans : un parent ou tuteur légal a lu la <a href="confidentialite.html" target="_blank">politique de confidentialité</a> et accepte que je m'inscrive. <span class="requis">*</span></span></label>` : ''}
      <p class="aide">Une allergie, un traitement ou un régime alimentaire à signaler ? Ajoutez-les ensuite dans <em>Mon profil</em>.</p>
    </fieldset>`;
}
function brancherInfos(form) {
  const bloc = form.querySelector('[data-parental]');
  form.elements.date_naissance?.addEventListener('input', (e) => {
    const a = age(e.target.value);
    bloc.hidden = !(a != null && a < 15);
    form.elements.accord_parental.required = !bloc.hidden;
  });
}
// À enregistrer dans le profil avant l'inscription ; null s'il ne manquait rien
function lireInfos(form, p) {
  const infos = Object.fromEntries(infosManquantes(p).map((c) => [c.k, form.elements[c.k].value.trim() || null]));
  if (form.elements.accord_parental?.checked) infos.accord_parental_le = new Date().toISOString();
  return Object.keys(infos).length ? infos : null;
}

// Inscription commencée avant de se connecter : il ne reste qu'à demander les infos qui manquent au profil.
// Renvoie faux si la personne renonce.
export async function completerProfil(api, g, p) {
  const bloc = await blocInfosHtml(p);
  if (!bloc) return true;
  const d = document.createElement('dialog');
  d.className = 'dialogue';
  d.innerHTML = `<form method="dialog" class="formulaire">
      <h2>S'inscrire à ${esc(g.nom)}</h2>
      <p>Dernière étape avant d'enregistrer votre inscription.</p>
      ${bloc}
      <div class="actions"><button type="button" class="bouton bouton-secondaire" value="annuler">Ne pas m'inscrire</button><button class="bouton" value="ok">Confirmer mon inscription</button></div>
    </form>`;
  document.body.appendChild(d);
  const form = d.querySelector('form');
  brancherInfos(form);
  return new Promise((ok) => {
    let fini = false;
    d.querySelector('[value=annuler]').onclick = () => d.close();
    form.onsubmit = (e) => {
      e.preventDefault();
      // la fenêtre reste ouverte si l'enregistrement échoue
      action(e.submitter, async () => { await api.saveProfile(p.id, lireInfos(form, p)); fini = true; d.close(); });
    };
    d.onclose = () => { d.remove(); ok(fini); };
    d.showModal();
  });
}

// invitation (lot O) : lien personnel reçu après un import de l'orga (rôle imposé, pas de code, place gardée)
// profil : celui de la personne connectée ; ce qui lui manque est demandé ici et rendu dans « infos », à enregistrer avant l'inscription
export async function demanderInscription(api, g, { invitation = null, profil = null } = {}) {
  const pnj = recrutePnj(g) && !invitation;
  const roles = invitation ? [invitation.role] : pnj ? ['joueur', 'pnj'] : ['joueur'];
  const [nbJ, nbP, charte, restantes] = await Promise.all([api.nbJoueurs(g.id, 'joueur'), pnj ? api.nbJoueurs(g.id, 'pnj') : 0, modulesActifs(g).securite ? api.getCharte(g.id).catch(() => null) : null,
    roles.some((r) => avecSolidaire(g, r)) ? api.solidaireRestantes(g.id).catch(() => null) : null]);
  const infosHtml = profil ? await blocInfosHtml(profil)
    : '<p class="aide">Après la connexion, il vous restera à indiquer votre date de naissance, votre téléphone et un contact d\'urgence, s\'ils ne sont pas déjà dans votre profil.</p>';
  const choix = (role, libelle, places, nb, prix) => `
    <label class="choix-role-inscription"><input type="radio" name="role" value="${role}"${role === 'joueur' ? ' checked' : ''}>
      <span><strong>${libelle}</strong>${prix ? ` · ${esc(prix)}` : ''}<br><small>${esc(textePlaces(places, nb, avecListeAttente(g)) || 'places non limitées')}</small></span></label>`;
  const d = document.createElement('dialog');
  d.className = 'dialogue';
  d.innerHTML = `
    <form method="dialog" class="formulaire">
      <h2>S'inscrire à ${esc(g.nom)}</h2>
      ${pnj ? `<fieldset class="champ"><legend>Vous venez comme…</legend>
        ${choix('joueur', 'Joueur', g.places_max, nbJ, g.prix_joueur)}
        ${choix('pnj', 'PNJ', g.places_pnj, nbP, g.prix_pnj)}</fieldset>`
      : invitation ? `<p>Inscription comme <strong>${invitation.role === 'pnj' ? 'PNJ' : 'joueur'}</strong>${(invitation.role === 'pnj' ? g.prix_pnj : g.prix_joueur) ? ` · ${esc(invitation.role === 'pnj' ? g.prix_pnj : g.prix_joueur)}` : ''}, à l'invitation de l'orga : votre place est gardée.</p>`
      : `<p>Inscription comme joueur${g.prix_joueur ? ` · ${esc(g.prix_joueur)}` : ''}. <small class="aide">${esc(textePlaces(g.places_max, nbJ, avecListeAttente(g)))}</small></p>`}
      ${g.inscription_mode === 'invitation' && !invitation ? `<div class="champ"><label for="ins-code">Code d'invitation <span class="requis">*</span></label>
        <input id="ins-code" name="code" required autocomplete="off"><small>Les inscriptions à ce GN se font sur invitation : demandez le code à l'orga.</small></div>` : ''}
      ${charte ? `<!-- lot N --><fieldset class="champ charte-inscription"><legend>Charte et règlement du GN <span class="requis">*</span></legend>
        <details><summary>Lire la charte (version ${charte.version})</summary><div class="charte-texte">${charteHtml(charte)}</div></details>
        <label class="case"><input type="checkbox" name="charte" value="${charte.version}" required> J'ai lu et j'accepte la charte et le règlement de ce GN.</label></fieldset>` : ''}
      ${g.age_min ? `<p class="aide">Âge minimum : <strong>${g.age_min} ans</strong> le premier jour du jeu, d'après votre date de naissance.</p>` : ''}
      ${infosHtml}
      <!-- lot M : droit à l'image -->
      ${modulesActifs(g).droit_image ? choixDroitImageHtml(null, 'ins-di') : ''}
      ${roles.filter((r) => avecSolidaire(g, r)).map((r) => `<fieldset class="champ" data-solidaire="${r}"><legend>Participation aux frais (PAF)</legend>
        ${demandeSolidaireHtml(g, r, restantes)}
        ${donLibreHtml(g, r)}</fieldset>`).join('')}
      ${invitation ? '' : '<p class="aide">Un ORGA+ du GN validera votre inscription.</p>'}
      <div class="actions"><button type="button" class="bouton bouton-secondaire" value="annuler">Annuler</button><button class="bouton" value="ok">Confirmer</button></div>
    </form>`;
  document.body.appendChild(d);
  return new Promise((ok) => {
    const form = d.querySelector('form');
    d.querySelector('[value=annuler]').onclick = () => d.close('annuler');
    form.onsubmit = (e) => {
      if (e.submitter?.value !== 'ok') return;
      e.preventDefault();
      d.close('ok');
    };
    brancherInfos(form);
    // un bloc PAF par rôle : seul celui du rôle choisi est montré et compté
    const blocs = [...form.querySelectorAll('[data-solidaire]')];
    const roleChoisi = () => invitation?.role || form.role?.value || 'joueur';
    const montrerPaf = () => blocs.forEach((b) => { b.hidden = b.dataset.solidaire !== roleChoisi(); b.disabled = b.hidden; });
    form.addEventListener('change', (e) => { if (e.target.name === 'role') montrerPaf(); });
    montrerPaf();
    d.onclose = () => {
      const r = d.returnValue === 'ok' ? { role: roleChoisi(), solidaire: blocs.some((b) => !b.disabled && b.querySelector('[name=solidaire]').checked), code: form.code?.value || null, charte: form.charte?.checked ? Number(form.charte.value) : null, droit_image: form.droit_image?.value || null,
        infos: profil ? lireInfos(form, profil) : null } : null;
      d.remove();
      ok(r);
    };
    d.showModal();
  });
}

// ---------------------------------------------------------------------
//  Champs de la fiche perso, réglables par GN
// ---------------------------------------------------------------------
export const TYPES_CHAMP = { texte: 'Texte court', long: 'Texte long', nombre: 'Nombre', choix: 'Liste de choix' };
export const CHAMPS_DEFAUT = [
  { cle: 'concept', libelle: 'Concept en une phrase', type: 'texte' },
  { cle: 'description', libelle: 'Description, histoire, envies de jeu', type: 'long' },
];
export const champsFiche = (g) => (Array.isArray(g?.champs_fiche) ? g.champs_fiche : CHAMPS_DEFAUT);
export const CHAMPS_PNJ_DEFAUT = [
  { cle: 'disponibilites', libelle: 'Disponibilités pendant le jeu', type: 'texte', aide: 'Tout le week-end, samedi seulement…' },
  { cle: 'roles', libelle: 'Types de rôles souhaités', type: 'long', aide: 'Combat, figuration, rôles parlants, monstres…' },
  { cle: 'experience', libelle: 'Expérience de PNJ', type: 'texte' },
  { cle: 'costume', libelle: 'Costumes et matériel que vous pouvez apporter', type: 'long' },
  { cle: 'limites', libelle: 'Limites et contraintes (physiques, horaires…)', type: 'long' },
];
export const champsFichePnj = (g) => (Array.isArray(g?.champs_pnj) ? g.champs_pnj : CHAMPS_PNJ_DEFAUT);
// Le GN recrute-t-il des PNJ (module activé et places ouvertes) ?
export const recrutePnj = (g) => !!g?.places_pnj && modulesActifs(g).pnj;
// Petites étiquettes d'un GN sur l'accueil et le calendrier : places, invitation, PNJ recherchés, âge minimum
export function etiquettesGn(g, nb) {
  const e = [];
  if (g.places_max) {
    const reste = g.places_max - nb.joueurs;
    e.push(reste > 0 ? [`${reste} place${reste > 1 ? 's' : ''} joueur`, ''] : [avecListeAttente(g) ? 'Complet · liste d\'attente' : 'Complet', 'attention']);
  }
  if (recrutePnj(g) && nb.pnj < g.places_pnj) e.push(['PNJ recherchés', 'ok']);
  if (g.inscription_mode === 'invitation') e.push(['Sur invitation', '']);
  if (g.age_min) e.push([`${g.age_min} ans et +`, '']);
  return e.length ? `<p class="etiquettes">${e.map(([t, c]) => `<span class="etiquette ${c}">${esc(t)}</span>`).join('')}</p>` : '';
}

// Un formulaire (module « formulaires ») accepte-t-il encore des réponses ? Le jour de la date limite compte.
export const formulaireOuvert = (f) => f.statut === 'ouvert' && (!f.echeance || f.echeance >= new Date().toLocaleDateString('sv-SE'));
// Questionnaire de retour après le jeu (la note sur 5 est toujours demandée à part)
export const CHAMPS_RETOUR_DEFAUT = [
  { cle: 'aime', libelle: 'Ce que vous avez le plus aimé', type: 'long' },
  { cle: 'ameliorer', libelle: 'Ce que l\'orga pourrait améliorer', type: 'long' },
  { cle: 'logistique', libelle: 'Accueil, repas, couchage : un mot ?', type: 'long' },
  { cle: 'revenir', libelle: 'Reviendriez-vous à une suite ?', type: 'choix', options: 'Oui sans hésiter, Peut-être, Non' },
];
export const champsRetour = (g) => (Array.isArray(g?.champs_retour) ? g.champs_retour : CHAMPS_RETOUR_DEFAUT);
// Le jeu est-il passé (dernier jour dépassé, ou GN clôturé) ?
export const gnTermine = (g) => g?.statut === 'archive' || (!!(g?.date_fin || g?.date_debut) && (g.date_fin || g.date_debut) < new Date().toISOString().slice(0, 10));
// Terminé depuis plus de 3 mois : le GN n'ouvre plus les coordonnées ni la santé de ses inscrits aux orgas (règle tenue par la base)
export function coordonneesFermees(g) {
  const fin = g?.date_fin || g?.date_debut;
  if (!fin) return false;
  const limite = new Date();
  const jour = limite.getDate();
  limite.setMonth(limite.getMonth() - 3);
  if (limite.getDate() !== jour) limite.setDate(0); // 31 mai moins 3 mois = 28 février, comme dans la base
  return fin < limite.toLocaleDateString('sv-SE');
}
export const NOTE_COORDONNEES_FERMEES = 'Le jeu est fini depuis plus de 3 mois : les coordonnées, les contacts d\'urgence et les infos de santé des inscrits ne sont plus accessibles aux orgas.';
// Types de liens entre personnages, avec leur couleur sur la carte
export const TYPES_LIEN = {
  allie: { nom: 'Allié', couleur: '#4caf7a' },
  rival: { nom: 'Rival', couleur: '#e0604f' },
  famille: { nom: 'Famille', couleur: '#d9a441' },
  amour: { nom: 'Amour', couleur: '#d66bb0' },
  dette: { nom: 'Dette, service', couleur: '#5f9bd6' },
  secret: { nom: 'Secret partagé', couleur: '#9a7ad6' },
  autre: { nom: 'Autre', couleur: '#9aa0a6' },
};

// Champs réglables (fiche perso ou fiche PNJ) : valeurs dans un objet { cle: valeur }
export function champsHtml(config, valeurs, { lectureSeule = false, orga = false, prefixe = 'ch' } = {}) {
  const dis = lectureSeule ? ' disabled' : '';
  const req = (oblig) => (oblig && !orga ? ' required' : '');
  const etoile = (oblig) => (oblig ? ' <span class="requis">*</span>' : '');
  return config.map((c, i) => {
    const id = `${prefixe}-${i}`;
    const nom = `ch:${c.cle}`;
    const v = valeurs(c.cle) ?? '';
    const aide = c.aide ? `<small>${esc(c.aide)}</small>` : '';
    let input;
    if (c.type === 'long') input = `<textarea id="${id}" name="${esc(nom)}" rows="5"${req(c.obligatoire)}${dis}>${esc(v)}</textarea>`;
    else if (c.type === 'choix') {
      const opts = String(c.options || '').split(',').map((o) => o.trim()).filter(Boolean);
      input = `<select id="${id}" name="${esc(nom)}"${req(c.obligatoire)}${dis}><option value="">—</option>${opts.map((o) => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    } else input = `<input id="${id}" name="${esc(nom)}"${c.type === 'nombre' ? ' type="number"' : ''} value="${esc(v)}"${req(c.obligatoire)}${dis}>`;
    return `<div class="champ${c.type === 'long' ? ' pleine' : ''}"><label for="${id}">${esc(c.libelle)}${etoile(c.obligatoire)}</label>${input}${aide}</div>`;
  }).join('');
}
// Lit les champs « ch:… » d'un formulaire, en gardant les valeurs des champs retirés
export function lireChamps(form, anciens = {}) {
  const champs = { ...anciens };
  for (const el of form.elements) {
    if (el.name?.startsWith('ch:')) champs[el.name.slice(3)] = el.value.trim() === '' ? null : el.value.trim();
  }
  return champs;
}
// valeur d'un champ (les anciennes fiches gardaient concept et description à part)
export const valeurChamp = (perso, cle) => perso?.champs?.[cle] ?? perso?.[cle] ?? '';

// Formulaire de la fiche : nom, âge, puis les champs du GN.
// orga : pas de champ obligatoire bloquant (l'orga peut enregistrer une fiche incomplète)
export const SEXES = { homme: 'Homme', femme: 'Femme', non_genre: 'Non genré' };

export function champsPersoHtml(g, perso, { lectureSeule = false, orga = false } = {}) {
  const dis = lectureSeule ? ' disabled' : '';
  return `
    <div class="champ"><label for="p-nom">Nom du personnage</label><input id="p-nom" name="nom" value="${esc(perso?.nom)}"${orga ? '' : ' required'}${dis}></div>
    <div class="champ"><label for="p-age">Âge du personnage</label><input id="p-age" name="age" type="number" min="0" value="${esc(perso?.age ?? '')}"${dis}></div>
    <div class="champ"><label for="p-sexe">Sexe du personnage</label><select id="p-sexe" name="sexe"${dis}>
      <option value="">— Non précisé</option>${Object.entries(SEXES).map(([k, l]) => `<option value="${k}"${perso?.sexe === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
    ${champsHtml(champsFiche(g), (cle) => valeurChamp(perso, cle), { lectureSeule, orga, prefixe: 'p-ch' })}`;
}

// Lit le formulaire de la fiche : les champs du GN vont dans « champs »
export function donneesPerso(form, persoActuel) {
  const d = lireFormulaire(form);
  const champs = { ...(persoActuel?.champs || {}) };
  Object.keys(d).forEach((k) => {
    if (k.startsWith('ch:')) { champs[k.slice(3)] = d[k]; delete d[k]; }
  });
  d.champs = champs;
  d.age = d.age == null ? null : Number(d.age);
  if ('vivant' in d) d.vivant = d.vivant !== 'non';
  return d;
}

// Redemande le mot de passe avant une action définitive. Renvoie le mot de passe saisi, ou null si annulé.
export function demanderMotDePasse(titre, message) {
  const d = document.createElement('dialog');
  d.className = 'dialogue';
  d.innerHTML = `
    <form method="dialog" class="formulaire">
      <h2>${esc(titre)}</h2>
      <p>${esc(message)}</p>
      <div class="champ"><label for="mdp-confirm">Votre mot de passe</label><input id="mdp-confirm" name="mdp" type="password" autocomplete="current-password" required></div>
      <div class="actions"><button type="button" class="bouton bouton-secondaire" value="annuler">Annuler</button><button class="bouton bouton-danger" value="ok">Confirmer</button></div>
    </form>`;
  document.body.appendChild(d);
  return new Promise((ok) => {
    const form = d.querySelector('form');
    d.querySelector('[value=annuler]').onclick = () => d.close('annuler');
    form.onsubmit = (e) => {
      if (e.submitter?.value !== 'ok') return;
      e.preventDefault();
      d.close('ok');
    };
    d.onclose = () => {
      const r = d.returnValue === 'ok' ? form.mdp.value : null;
      d.remove();
      ok(r);
    };
    d.showModal();
  });
}

// ---------------------------------------------------------------------
//  Dons et soutien, abonnements : deux interrupteurs des Réglages du site (éteints par défaut)
// ---------------------------------------------------------------------
export const donsActifs = (r) => !!r?.dons_actifs;
export const abonnementsActifs = (r) => !!r?.abonnements_actifs;
const nombre = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export const euros = (v) => `${nombre(v).toLocaleString('fr-FR', { minimumFractionDigits: nombre(v) % 1 ? 2 : 0, maximumFractionDigits: 2 })}\u00a0€`;
// 100 % de la jauge = somme des coûts de la période
export const objectifDons = (r) => (Array.isArray(r?.dons_couts) ? r.dons_couts : []).reduce((t, c) => t + nombre(c.montant), 0);

// Bouton vers la page « Soutenir ForgeRôle » (rien si les dons sont éteints)
export function lienDonHtml(reglages) {
  if (!donsActifs(reglages)) return '';
  return '<a class="bouton bouton-secondaire" href="soutenir.html">Soutenir ForgeRôle ♥</a>';
}

// Jauge des dons : reçu / coûts de la période (rien si aucun coût n'est saisi)
export function jaugeDonsHtml(r, { compacte = false } = {}) {
  const objectif = objectifDons(r);
  if (!objectif) return '';
  const recu = nombre(r.dons_recus);
  const pct = Math.round((recu / objectif) * 100);
  const classe = pct >= 100 ? 'jauge-haut' : pct >= 50 ? 'jauge-moyen' : 'jauge-bas';
  const periode = r.dons_periode ? ` ${esc(r.dons_periode)}` : '';
  return `<div class="jauge jauge-dons ${classe}${compacte ? ' compacte' : ''}" role="img" aria-label="${pct} % des coûts couverts">
    <div class="jauge-entete"><span class="jauge-libelle">${pct >= 100 ? `Coûts${periode} couverts : merci !` : `Coûts du site${periode} couverts`}</span><strong>${pct}\u00a0%</strong></div>
    <span class="jauge-barre"><span style="width:${Math.min(100, pct)}%"></span></span>
    <span class="jauge-detail">${euros(recu)} reçus sur ${euros(objectif)}${r.dons_maj_le ? ` · à jour au ${esc(fmtDateCourte(r.dons_maj_le))}` : ''}</span>
  </div>`;
}

// Formules d'abonnement pour un genre de vitrine (partenaire ou association)
export const tarifsPour = (r, genre) => (Array.isArray(r?.tarifs) ? r.tarifs : []).filter((t) => t?.nom && (!t.pour || t.pour === 'tous' || t.pour === genre));
export const POUR_TARIF = { tous: 'Partenaires et associations', partenaire: 'Partenaires', association: 'Associations' };

// État de l'abonnement d'une vitrine, d'après le plus récent : [libellé, classe du badge, abonnement]
export function etatAbonnement(abonnements) {
  const a = [...(abonnements || [])].sort((x, y) => (y.fin || '').localeCompare(x.fin || ''))[0];
  if (!a) return ['Aucun abonnement', 'badge-vide', null];
  const j = joursAvant(a.fin);
  if (j == null || j < 0) return [`Terminé le ${fmtDateCourte(a.fin)}`, 'badge-vide', a];
  if (j <= 30) return [`À renouveler avant le ${fmtDateCourte(a.fin)}`, 'badge-attente', a];
  return [`Actif jusqu'au ${fmtDateCourte(a.fin)}`, 'badge-valide', a];
}

// Pages publiques : ajoute « Soutenir » et « Tarifs » au pied de page, et montre les blocs
// [data-si="dons"] / [data-si="abonnements"] (pages légales…) quand l'interrupteur est allumé
let reglagesPublics = null;
export function reglagesSite(api) {
  reglagesPublics ||= api.getReglages().catch(() => ({}));
  return reglagesPublics;
}
export async function completerPied(api) {
  const r = await reglagesSite(api);
  const actif = { dons: donsActifs(r), abonnements: abonnementsActifs(r) };
  // (classe si-eteint en plus : la recherche de l'aide ne doit pas les faire réapparaître)
  document.querySelectorAll('[data-si]').forEach((el) => {
    const eteint = !el.dataset.si.split(' ').some((k) => actif[k]);
    el.hidden = eteint;
    el.classList.toggle('si-eteint', eteint);
  });
  const pied = document.querySelector('footer.pied');
  if (!pied) return r;
  if (actif.abonnements && !pied.querySelector('a[href="tarifs.html"]')) pied.insertAdjacentHTML('beforeend', ' · <a href="tarifs.html">Tarifs</a>');
  if (actif.dons && !pied.querySelector('a[href="soutenir.html"]')) pied.insertAdjacentHTML('beforeend', ' · <a href="soutenir.html">Soutenir ForgeRôle ♥</a>');
  return r;
}

// ---------------------------------------------------------------------
//  Partenaires (annuaire public et encarts)
// ---------------------------------------------------------------------
export const CATEGORIES_PARTENAIRE = {
  artisan: 'Artisan',
  costumier: 'Costumier',
  lieu: 'Lieu de jeu',
  boutique: 'Boutique',
  association: 'Association',
  affilie: 'Affilié',
  autre: 'Autre',
};
const aujourdhui = () => new Date().toISOString().slice(0, 10);
// Encart payé (forfait annuel) encore en cours
export const encartActif = (p) => !!(p?.actif !== false && p?.encart_jusqu_au && p.encart_jusqu_au >= aujourdhui());

// Page dédiée d'un partenaire ou d'une association sur ForgeRôle
export const lienVitrine = (p) => (p?.slug ? `vitrine.html?v=${encodeURIComponent(p.slug)}` : 'partenaires.html');
export const GENRES_VITRINE = { partenaire: 'Partenaire', association: 'Association' };
// Événements où un partenaire sera présent
export const TYPES_EVENEMENT = {
  festival: 'Festival', gn: 'GN', salon: 'Salon ou convention', fete: 'Fête médiévale ou historique', marche: 'Marché', autre: 'Autre',
};
// Événements à venir (triés) et passés (les plus récents d'abord)
export function trierEvenements(liste) {
  const auj = new Date().toISOString().slice(0, 10);
  const fin = (e) => e.date_fin || e.date_debut;
  return {
    a_venir: (liste || []).filter((e) => fin(e) >= auj).sort((a, b) => a.date_debut.localeCompare(b.date_debut)),
    passes: (liste || []).filter((e) => fin(e) < auj).sort((a, b) => b.date_debut.localeCompare(a.date_debut)),
  };
}

// Lien vers le site d'un partenaire : « sponsored » pour un encart payé, jamais de suivi
export function lienPartenaire(p, texte, classe = '') {
  if (!/^https?:\/\//.test(p.site_url || '')) return '';
  return `<a${classe ? ` class="${classe}"` : ''} href="${esc(p.site_url)}" target="_blank" rel="noopener${encartActif(p) ? ' sponsored' : ''}">${texte}</a>`;
}

// Encarts discrets « Partenaires » pour les pages publiques : n partenaires tirés au hasard
// parmi ceux dont l'encart est en cours (rien n'est mesuré ni enregistré)
export function encartsPartenairesHtml(partenaires, n = 2) {
  const liste = partenaires.filter(encartActif).sort(() => Math.random() - 0.5).slice(0, n);
  if (!liste.length) return '';
  return `<p class="encarts-titre">Partenaires <a href="partenaires.html">· tous les partenaires</a></p>
    <div class="encarts-liste">${liste.map((p) => `
      <article class="encart-partenaire">
        ${p.logo_url ? `<img src="${esc(p.logo_url)}" alt="" loading="lazy">` : `<span class="encart-initiale" aria-hidden="true">${esc(p.nom.slice(0, 1))}</span>`}
        <div>
          <strong>${esc(p.nom)}</strong>
          <small>${esc(CATEGORIES_PARTENAIRE[p.categorie] || '')}${p.ville ? ` · ${esc(p.ville)}` : ''}</small>
          ${p.accroche ? `<p>${esc(p.accroche)}</p>` : ''}
          <a href="${esc(lienVitrine(p))}">Découvrir</a>
        </div>
      </article>`).join('')}</div>`;
}

// Remplit un emplacement d'encarts (élément caché tant qu'il n'y a rien à montrer)
export async function afficherEncarts(api, el, n = 2) {
  if (!el) return;
  try {
    const html = encartsPartenairesHtml(await api.listPartenaires(), n);
    el.innerHTML = html;
    el.hidden = !html;
  } catch (e) {
    el.hidden = true; // l'annuaire n'est pas indispensable à la page
  }
}

// Fichier agenda (.ics) d'un GN, fabriqué dans le navigateur
export function telechargerIcs(g) {
  if (!g.date_debut) return;
  const jour = (d) => d.replaceAll('-', '');
  const lendemain = (d) => {
    const x = new Date(`${d}T12:00:00Z`);
    x.setUTCDate(x.getUTCDate() + 1);
    return x.toISOString().slice(0, 10);
  };
  const echapper = (t) => String(t || '').replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
  const page = new URL(`gn.html?g=${encodeURIComponent(g.slug)}`, location.href).href;
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ForgeRole//Calendrier//FR', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${g.id}@forgerole`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
    `DTSTART;VALUE=DATE:${jour(g.date_debut)}`, `DTEND;VALUE=DATE:${jour(lendemain(g.date_fin || g.date_debut))}`,
    `SUMMARY:${echapper(`GN ${g.nom}`)}`, g.lieu ? `LOCATION:${echapper(g.lieu)}` : null,
    `DESCRIPTION:${echapper(`${g.sous_titre ? `${g.sous_titre}\n` : ''}${page}`)}`, `URL:${page}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].filter(Boolean).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  a.download = `${g.slug}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---------------------------------------------------------------------
//  Lot N : charte et règlement du GN (texte réglé par les ORGA+, accepté à l'inscription)
// ---------------------------------------------------------------------
export const PARTIES_CHARTE = [
  ['reglement', 'Règlement du GN'],
  ['securite', 'Sécurité émotionnelle'],
  ['mots_securite', 'Mots et gestes de sécurité'],
  ['consentement', 'Consentement'],
];
// Trame proposée tant que le GN n'a pas de charte : blocs à adapter, ajouter, retirer ou renommer
const TEXTES_MODELE = {
  reglement: `Respectez le lieu, ses voisins et les consignes des orgas (feux, horaires, zones interdites au jeu).

Les armes de GN sont vérifiées par l'orga avant le jeu. On ne frappe ni à la tête, ni à la gorge, ni aux parties intimes, et on retient ses coups.

Aucune violence réelle, aucun propos ou comportement discriminatoire (sexisme, racisme, homophobie, transphobie, validisme…), en jeu comme hors jeu.

Pas d'alcool ni de drogue pendant le jeu, sauf ce que l'orga prévoit. Une personne qui met les autres en danger peut être exclue du jeu.

En cas de blessure ou de malaise, arrêtez le jeu autour de la personne et prévenez tout de suite un orga.`,
  securite: `Le jeu peut aborder des thèmes durs. Votre bien-être passe avant le jeu : vous pouvez quitter une scène ou faire une pause à tout moment, sans vous justifier, et personne ne vous le reprochera.

Un espace calme, hors jeu, est disponible pendant tout le GN. Les référents bien-être sont là avant, pendant et après le jeu : vous pouvez leur parler ou leur écrire depuis votre espace, en toute confidentialité.

Faites attention aux autres : si quelqu'un semble mal, sortez du jeu avec lui et proposez votre aide.`,
  mots_securite: `« Stop » (ou « Stop jeu ») : tout le monde s'arrête immédiatement et sort du jeu, le temps de régler le problème.

« Ralentis » : la scène continue, mais on baisse l'intensité (moins de violence, moins de pression, plus de distance).

Main sur la tête ou bras croisés en X : je suis hors jeu, ne m'intégrez pas à la scène.

Ces mots s'utilisent sans avoir à se justifier, et on les respecte toujours, même au milieu d'une scène importante.`,
  consentement: `Tout contact physique se fait avec l'accord des personnes concernées : demandez avant, ou mettez-vous d'accord hors jeu.

Les scènes sensibles (séduction, violence, torture, emprisonnement…) ne se jouent qu'avec l'accord clair de chaque personne. Un « non », une hésitation ou un silence veulent dire non.

L'accord peut être retiré à tout moment, même en cours de scène. Ce qui se passe hors jeu reste hors jeu : on ne profite pas du jeu pour régler des comptes ou imposer quelque chose à quelqu'un.`,
};
export const MODELE_CHARTE = PARTIES_CHARTE.map(([k, titre]) => ({ titre, texte: TEXTES_MODELE[k] }));
// Blocs d'une version de charte (les versions publiées avant les blocs libres avaient 4 parties fixes)
export function blocsCharte(c) {
  if (Array.isArray(c?.blocs)) return c.blocs;
  return PARTIES_CHARTE.filter(([k]) => c?.[k]).map(([k, titre]) => ({ titre, texte: c[k] }));
}
export function charteHtml(c) {
  return blocsCharte(c).map((b) => `${b.titre ? `<h3>${esc(b.titre)}</h3>` : ''}${texteEnParagraphes(b.texte || '')}`).join('');
}
export const MOMENTS_SIGNALEMENT = { avant: 'Avant le jeu', pendant: 'Pendant le jeu', apres: 'Après le jeu' };
export const STATUTS_SIGNALEMENT = { nouveau: 'Nouveau', en_cours: 'En cours', traite: 'Traité' };
