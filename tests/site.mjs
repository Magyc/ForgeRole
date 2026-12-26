// Parcourt le site comme un visiteur et signale les pages en erreur, puis essaie l'alerte « texte non enregistré ».
//   node tests/site.mjs demo                          fichiers du dépôt, en mode démo (aucune base)
//   node tests/site.mjs demo profil                   seulement le parcours « profil allégé »
//   node tests/site.mjs demo formulaires              seulement le parcours « formulaires »
//   node tests/site.mjs demo solidaire                seulement le parcours « PAF solidaire »
//   node tests/site.mjs demo gestes                   seulement les gestes rapides des orgas
//   node tests/site.mjs demo revue                    seulement les corrections de la revue du 23/12
//   JETON_TESTS=… node tests/site.mjs test            test.forgerole.fr, avec les comptes fictifs
//   JETON_TESTS=… node tests/site.mjs test admin      test.forgerole.fr, écrans Admin ForgeRôle (compte admin fictif ouvert avant)
// Les comptes fictifs n'ont pas de mot de passe connu : JETON_TESTS, tiré au sort par le workflow le temps des tests, les ouvre.
// Les journaux GitHub sont publics : on n'y écrit que des noms de page et des messages d'erreur, adresses e-mail masquées.
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { extname, join, dirname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const [cible = 'demo', partie = 'tout'] = process.argv.slice(2);
const DEMO = cible === 'demo';
const config = readFileSync(join(racine, 'js/config.js'), 'utf8');
const BASE_TEST = config.match(/^const URL_TEST = '([^']*)'/m)[1];
const CLE_TEST = config.match(/^const CLE_TEST = '([^']*)'/m)[1];

const erreurs = [];
let pagesVues = 0;
const masquer = (t) => String(t).replace(/[\w.+-]+@(?!forgerole-test\.invalid|demo\.fr)[\w.-]+/g, '(adresse masquée)').replace(/\s+/g, ' ').slice(0, 300);
const echec = (ou, quoi) => { const t = `${ou} : ${masquer(quoi)}`; if (!erreurs.includes(t)) { erreurs.push(t); console.log(`::error::${t}`); } };
const verifier = (ou, ok, quoi) => { if (ok) console.log(`  ok  ${ou}`); else echec(ou, quoi); };

// ---------- Petit serveur pour le mode démo ----------
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
let base = 'https://test.forgerole.fr';
let serveur;
if (DEMO) {
  serveur = createServer((req, res) => {
    const chemin = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html');
    try {
      const fichier = resolve(racine, `.${chemin}`);
      if (!fichier.startsWith(racine + sep)) throw new Error('hors du dépôt'); // « ..%2f » dans l'adresse
      const f = readFileSync(fichier);
      res.writeHead(200, { 'Content-Type': TYPES[extname(chemin)] || 'application/octet-stream' }).end(f);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok) => { serveur.listen(0, '127.0.0.1', ok); });
  base = `http://127.0.0.1:${serveur.address().port}`;
}

const navigateur = await chromium.launch();

// ---------- Une session de navigateur dont on relève toutes les erreurs ----------
async function ouvrirSession(nom) {
  const contexte = await navigateur.newContext({ viewport: { width: 1280, height: 900 }, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  const page = await contexte.newPage();
  // la carte réseau de la machine GitHub peut changer juste après un « docker run » : on recharge une fois, pour cette seule erreur
  const goto = page.goto.bind(page);
  page.goto = (url, options) => goto(url, options).catch((e) => {
    if (!/ERR_NETWORK_CHANGED/.test(e.message)) throw e;
    console.log(`  info  réseau de la machine de test coupé, nouvel essai : ${new URL(url).pathname}`);
    return goto(url, options);
  });
  const s = { nom, page, ou: nom, contexte, dialogues: [], reponse: true };
  page.on('pageerror', (e) => echec(s.ou, `erreur de script : ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/challenges\.cloudflare\.com|Turnstile/i.test(`${m.text()} ${m.location().url}`) && !/Failed to load resource/.test(m.text())) echec(s.ou, `console : ${m.text()}`); });
  page.on('console', (m) => { const c = m.text().match(/Turnstile.*?(\d{6})/i); if (c) console.log(`  info  anti-robots, code Cloudflare ${c[1]}`); });
  page.on('response', (r) => { if (r.status() >= 400 && (new URL(r.url()).origin === base || /(^fichiers\.forgerole\.fr|\.supabase\.co|\.r2\.cloudflarestorage\.com)$/.test(new URL(r.url()).hostname))) echec(s.ou, `réponse ${r.status()} pour ${new URL(r.url()).pathname}`); });
  page.on('dialog', (d) => { s.dialogues.push(d.message() || d.type()); (s.reponse ? d.accept() : d.dismiss()).catch(() => {}); });
  return s;
}

const menuPret = (page, page1) => page.waitForSelector(`#menu-contenu a[href="#${page1}"]`, { state: 'attached', timeout: 30000 });
async function vuePrete(s) {
  await s.page.waitForFunction(() => {
    const v = document.getElementById('vue');
    return v && v.textContent.trim() && !v.querySelector(':scope > [data-page-quittee]') && !v.querySelector(':scope > .chargement') && !/^Chargement/.test(v.textContent.trim());
  }, null, { timeout: 30000 }).catch(() => echec(s.ou, 'la page reste sur « Chargement »'));
  await s.page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
}
async function allerA(s, hash, contexte) {
  s.ou = `${s.nom} > ${contexte} > ${hash}`;
  // la page affichée est marquée : on attend qu'elle ait vraiment disparu, sinon on relirait l'ancienne
  await s.page.evaluate((h) => {
    if (location.hash === `#${h}`) return;
    for (const x of document.getElementById('vue').children) x.dataset.pageQuittee = '1';
    location.hash = h;
  }, hash);
  await vuePrete(s);
  pagesVues += 1;
  const texte = await s.page.locator('#vue .encart-erreur').filter({ hasText: /^Erreur :/ }).allTextContents();
  texte.forEach((t) => echec(s.ou, t));
}
// Ouvre chaque onglet de la page : il doit montrer quelque chose, et son adresse doit rouvrir le même
async function visiterOnglets(s, hash) {
  // la barre d'onglets passe à la ligne : jamais de défilement, sur ordinateur, tablette ou téléphone
  if (await s.page.locator('#vue .onglets').count()) {
    for (const width of [1000, 800, 390, 1280]) {
      await s.page.setViewportSize({ width, height: 900 });
      const defile = await s.page.$$eval('#vue .onglets', (l) => l.some((b) => ['auto', 'scroll'].includes(getComputedStyle(b).overflowX) || b.scrollWidth > b.clientWidth + 1));
      if (defile) echec(s.ou, `les onglets débordent à ${width} px de large`);
    }
  }
  const noms = await s.page.$$eval('#vue .onglets-page [data-onglet]', (l) => l.map((b) => b.dataset.onglet));
  for (const nom of noms) {
    await s.page.click(`#vue .onglets-page [data-onglet="${nom}"]`);
    const etat = await s.page.evaluate((n) => {
      const panneaux = [...document.querySelectorAll('#vue [data-panneau]')];
      const est = (x) => x.dataset.panneau.split(' ').includes(n);
      return { vide: !panneaux.some((x) => est(x) && x.innerText.trim()), intrus: panneaux.some((x) => !est(x) && x.offsetHeight), hash: location.hash.slice(1) };
    }, nom);
    if (etat.vide) echec(`${s.ou} (onglet ${nom})`, 'onglet vide');
    if (etat.intrus) echec(`${s.ou} (onglet ${nom})`, 'un autre onglet reste affiché');
    if (etat.hash !== hash && etat.hash !== `${hash}/${nom}`) echec(`${s.ou} (onglet ${nom})`, `adresse ${etat.hash}`);
  }
}
async function visiterMenu(s, contexte) {
  const liens = await s.page.$$eval('#menu-contenu a[href^="#"]', (l) => [...new Set(l.map((a) => a.getAttribute('href').slice(1)))]);
  // les pages d'une même famille n'ont qu'une entrée au menu : on suit aussi la barre au-dessus de la page
  for (const l of liens) {
    await allerA(s, l, contexte);
    await visiterOnglets(s, l);
    const barre = await s.page.$$eval('#sous-menu a[href^="#"]', (a) => a.map((x) => x.getAttribute('href').slice(1)));
    if (barre.length && !barre.includes(l)) echec(s.ou, 'la barre de la famille ne contient pas la page ouverte');
    const actives = await s.page.$$eval('#menu-contenu a.actif', (a) => a.length);
    if (actives !== 1) echec(s.ou, `${actives} entrée(s) du menu allumée(s) au lieu d'une`);
    liens.push(...barre.filter((x) => !liens.includes(x)));
  }
  return liens;
}

const appelTest = (chemin, corps, entetes = {}) => fetch(`${BASE_TEST}${chemin}`, {
  method: 'POST', headers: { apikey: CLE_TEST, 'Content-Type': 'application/json', ...entetes }, body: JSON.stringify(corps),
});
// Version de test : session ouverte sans mot de passe, comme « Changer de compte »
async function ouvrirCompteFictif(email) {
  const r = await appelTest('/functions/v1/forge-comptes-test', { email }, { 'x-forge-tests': process.env.JETON_TESTS || '' });
  if (!r.ok) throw new Error(`compte fictif non ouvert (${r.status})`);
  const v = await appelTest('/auth/v1/verify', { type: 'magiclink', token_hash: (await r.json()).token_hash });
  if (!v.ok) throw new Error(`session refusée (${v.status})`);
  return v.json();
}
async function connecterFictif(s, email) {
  s.ou = `${s.nom} > connexion`;
  const session = await ouvrirCompteFictif(email);
  session.expires_at ??= Math.floor(Date.now() / 1000) + session.expires_in;
  await s.page.goto(`${base}/404.html`);
  await s.page.evaluate(([cle, v]) => localStorage.setItem(cle, v), [`sb-${new URL(BASE_TEST).hostname.split('.')[0]}-auth-token`, JSON.stringify(session)]);
  await s.page.goto(`${base}/connexion.html`);
  return session;
}
async function connecter(s, email, mdp) {
  s.ou = `${s.nom} > connexion`;
  await s.page.goto(`${base}/connexion.html`);
  await s.page.waitForSelector('#form-connexion [type=submit]:not([disabled])', { timeout: 30000 });
  await s.page.fill('#c-email', email);
  await s.page.fill('#c-mdp', mdp);
  await s.page.click('#form-connexion [type=submit]');
}
async function entrer(s, idGn) {
  s.ou = `${s.nom} > entrée dans un GN`;
  await s.page.evaluate(() => { location.hash = 'jeux'; });
  await s.page.click(`#vue [data-entrer="${idGn}"]`);
  await s.page.waitForLoadState('load');
  await menuPret(s.page, 'accueil');
  await vuePrete(s);
}
async function parcourir(s, { gnsMax = 9 } = {}) {
  await menuPret(s.page, 'jeux');
  await visiterMenu(s, 'ForgeRôle');
  await allerA(s, 'jeux', 'ForgeRôle');
  const gns = await s.page.$$eval('#vue [data-entrer]', (l) => [...new Set(l.map((b) => b.dataset.entrer))]);
  for (const [i, g] of gns.slice(0, gnsMax).entries()) {
    await entrer(s, g);
    const liens = await visiterMenu(s, `GN ${i + 1}`);
    // infos pratiques : toujours au menu, et une seule fois (dans « Infos du GN » pour un ORGA+, sinon leur propre page)
    if (liens.includes('infos') === liens.includes('evenement')) echec(`${s.nom} > GN ${i + 1}`, 'infos pratiques absentes ou en double dans le menu');
    // chaque page est rangée dans une catégorie, sauf celles toujours en haut du menu
    const seules = await s.page.$$eval('#menu-contenu > a[href^="#"]', (l) => l.map((a) => a.getAttribute('href').slice(1)));
    const orphelines = seules.filter((x) => !['accueil', 'inscription', 'infos'].includes(x));
    if (orphelines.length) echec(`${s.nom} > GN ${i + 1}`, `pages hors catégorie dans le menu : ${orphelines.join(', ')}`);
    // la fiche d'un joueur n'est pas dans le menu
    if (!liens.includes('joueurs')) continue;
    await allerA(s, 'joueurs', `GN ${i + 1}`);
    const fiche = await s.page.$$eval('#lignes a[href^="#joueur/"]', (l) => l[0]?.getAttribute('href').slice(1));
    if (!fiche) continue;
    await allerA(s, fiche, `GN ${i + 1}`);
    s.ou = `${s.nom} > GN ${i + 1} > fiche d'un joueur`;
    await visiterOnglets(s, fiche);
  }
}

// ---------- Pages publiques ----------
async function pagesPubliques() {
  const s = await ouvrirSession('Visiteur');
  const pages = ['index', 'calendrier', 'partenaires', 'aide', 'contact', 'connexion', 'soutenir', 'tarifs', 'discord', 'mentions-legales', 'cgu', 'confidentialite'];
  for (const p of pages) {
    s.ou = `Visiteur > ${p}.html`;
    await s.page.goto(`${base}/${p}.html`).catch((e) => echec(s.ou, e.message));
    // la case anti-robots continue d'appeler Cloudflare : on n'attend pas le silence complet
    await s.page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    if (!(await s.page.locator('h1').count())) echec(s.ou, 'pas de titre');
    pagesVues += 1;
  }
  // toutes les pages de GN et de vitrines, de lien en lien : une image absente du stockage y répond par une erreur, relevée par la session
  const vues = new Set();
  const aVoir = ['index', 'calendrier', 'partenaires'].map((p) => `${base}/${p}.html`);
  const compteur = { gn: 0, vitrine: 0 };
  while (aVoir.length && vues.size < 60) {
    const url = aVoir.shift();
    const { pathname, search } = new URL(url);
    const genre = pathname.match(/\/(gn|vitrine)(\.html)?$/)?.[1];
    const cle = `${genre || pathname}${genre ? search : ''}`;
    if (vues.has(cle)) continue;
    vues.add(cle);
    s.ou = `Visiteur > ${cle}`;
    await s.page.goto(url).catch((e) => echec(s.ou, e.message));
    await s.page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    // les images du bas de page ne se chargent sinon qu'en y arrivant
    await s.page.evaluate(() => document.querySelectorAll('img[loading="lazy"]').forEach((i) => { i.loading = 'eager'; }));
    await s.page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
    if (genre) {
      compteur[genre] += 1;
      pagesVues += 1;
      if (!(await s.page.locator('h1').first().textContent({ timeout: 5000 }).catch(() => ''))?.trim()) echec(s.ou, 'pas de titre');
    }
    aVoir.push(...await s.page.$$eval('a[href]', (liens) => liens.map((a) => a.href.split('#')[0])
      .filter((h) => new URL(h, location.href).origin === location.origin && /\/(gn\?g=|gn\.html\?g=|vitrine\?v=|vitrine\.html\?v=)/.test(h))));
  }
  verifier(`Visiteur : pages de GN (${compteur.gn}) et de vitrines (${compteur.vitrine}) ouvertes`, compteur.gn && compteur.vitrine, 'aucun lien trouvé');
  await s.contexte.close();
}

// ---------- Bêta et fichiers (version de test) : ce que le serveur doit refuser ----------
async function protections() {
  const essai = 'personne@forgerole-test.invalid';
  const mdp = await appelTest('/auth/v1/token?grant_type=password', { email: 'camille.durand@forgerole-test.invalid', password: 'TestForge2026' });
  verifier('compte fictif : ancien mot de passe refusé', !mdp.ok, 'connexion acceptée');
  const sans = await appelTest('/functions/v1/forge-comptes-test', { email: 'camille.durand@forgerole-test.invalid' });
  verifier('compte fictif : fermé aux visiteurs', sans.status === 403, `réponse ${sans.status}`);
  const refus = await (await appelTest('/rest/v1/rpc/beta_refus', { code: 'mauvais-code' })).json();
  verifier('bêta : mauvais code refusé', /incorrect/.test(refus || ''), 'code accepté');
  const compte = await appelTest('/auth/v1/signup', { email: essai, password: `Aa1${'x'.repeat(20)}`, data: { code_beta: 'mauvais-code' } });
  verifier('bêta : pas de compte sans le code', !compte.ok, 'compte créé');

  const { access_token: jeton } = await ouvrirCompteFictif('camille.durand@forgerole-test.invalid');
  const auth = { Authorization: `Bearer ${jeton}` };
  const joueur = await appelTest('/functions/v1/forge-comptes-test', { email: 'lucas.martin@forgerole-test.invalid' }, auth);
  verifier('compte fictif : fermé aux comptes non admin', joueur.status === 403, `réponse ${joueur.status}`);
  const fichiers = (corps) => appelTest('/functions/v1/forge-fichiers', { bucket: 'documents', ...corps }, auth);
  const dossier = `b0000000-0000-4000-8000-000000000001/essai-automatique-${Date.now()}`;
  const page = await fichiers({ action: 'televerser', chemins: [`${dossier}.html`], tailles: [10] });
  verifier('fichiers : page web refusée', page.status === 400, `réponse ${page.status}`);
  const image = await fichiers({ action: 'televerser', chemins: [`${dossier}.png`], tailles: [10] });
  if (!image.ok) { echec('fichiers : image', `réponse ${image.status}`); return; }
  const { urls, types } = await image.json();
  const envoyer = (type) => fetch(urls[0], { method: 'PUT', headers: { 'Content-Type': type }, body: '0123456789' });
  verifier('fichiers : autre type que celui du serveur refusé', (await envoyer('text/html')).status === 403, 'dépôt accepté');
  verifier('fichiers : image acceptée', (await envoyer(types[0])).ok, 'dépôt refusé');
  await fichiers({ action: 'supprimer', chemins: [`${dossier}.png`] });
}

// ---------- Alerte avant de perdre un texte (compte ORGA+ déjà dans un GN) ----------
async function alerteSaisie(s) {
  const { page } = s;
  const hash = () => page.evaluate(() => location.hash);
  const reste = async (selecteur, texte) => (await page.locator(selecteur).inputValue().catch(() => null)) === texte;
  const lien = (h) => page.evaluate((x) => { for (const e of document.getElementById('vue').children) e.dataset.pageQuittee = '1'; const a = document.createElement('a'); a.href = `#${x}`; document.body.append(a); a.click(); a.remove(); }, h);
  s.nom = 'Texte non enregistré';
  await allerA(s, 'annonces', 'annonce');
  s.dialogues = [];
  await lien('accueil');
  await vuePrete(s);
  verifier('page sans saisie : aucune question', !s.dialogues.length && await hash() === '#accueil', 'question posée pour rien');

  await allerA(s, 'annonces', 'annonce');
  await page.fill('#a-contenu', 'Texte à garder');
  s.reponse = false;
  await lien('accueil');
  await page.waitForTimeout(200);
  verifier('lien refusé : on reste sur la page', s.dialogues.length === 1 && await hash() === '#annonces' && await reste('#a-contenu', 'Texte à garder'), 'texte perdu ou pas de question');
  await page.goBack();
  await page.waitForTimeout(300);
  verifier('bouton Précédent refusé : on reste sur la page', s.dialogues.length === 2 && await hash() === '#annonces' && await reste('#a-contenu', 'Texte à garder'), 'texte perdu ou pas de question');
  await page.reload({ timeout: 2000 }).catch(() => {});
  verifier('rechargement refusé : on reste sur la page', s.dialogues.length === 3 && await reste('#a-contenu', 'Texte à garder'), 'texte perdu ou pas de question');
  s.reponse = true;
  await lien('accueil');
  await vuePrete(s);
  verifier('lien accepté : on change de page', s.dialogues.length === 4 && await hash() === '#accueil', 'la page n\'a pas changé');

  // un texte effacé ou remis comme avant ne compte plus ; un formulaire enregistré non plus
  await allerA(s, 'evenement/infos', 'enregistrement');
  const avant = await page.inputValue('#e-infos');
  s.dialogues = [];
  await page.fill('#e-infos', `${avant} essai`);
  await page.fill('#e-infos', avant);
  await lien('accueil');
  await vuePrete(s);
  verifier('texte remis comme avant : aucune question', !s.dialogues.length, 'question posée pour rien');
  await allerA(s, 'evenement/discord', 'adresse d\'un onglet');
  verifier('adresse d\'un onglet : il s\'ouvre', await page.locator('#form-discord').isVisible() && !(await page.locator('#form-ev').isVisible()), 'autre onglet affiché');
  if (DEMO) { // écrit dans la base : seulement en démo
    await allerA(s, 'evenement/infos', 'enregistrement');
    await page.fill('#e-infos', `${avant} essai`);
    await page.click('#form-infos [type=submit]');
    await page.waitForSelector('.toast-ok');
    await vuePrete(s);
    await lien('accueil');
    await vuePrete(s);
    verifier('texte enregistré : aucune question', !s.dialogues.length && await hash() === '#accueil', `question posée après l'enregistrement`);

    // les infos pratiques ne dépendent d'aucun module : « Venir au GN » éteint, l'adresse reste réglable et visible
    await allerA(s, 'evenement/modules', 'infos pratiques sans module');
    await page.uncheck('[name=mod-logistique]');
    await page.click('#form-apparence [type=submit]');
    await page.waitForFunction(() => !document.querySelector('#menu-contenu a[href="#logistique"]'));
    await vuePrete(s);
    await allerA(s, 'evenement/infos', 'infos pratiques sans module');
    await page.fill('#e-adresse', 'Le Moulin, 35000 Rennes (essai)');
    await page.click('#form-infos [type=submit]');
    await page.waitForSelector('.toast-ok');
    await allerA(s, 'infos', 'infos pratiques sans module');
    verifier('infos pratiques : toujours là sans le module « Venir au GN »', await page.locator('#menu-contenu a[href="#infos"]').count() === 0
      && /Le Moulin/.test(await page.locator('#vue').innerText()) && /À apporter/i.test(await page.locator('#vue').innerText()), 'page absente ou incomplète');

    await allerA(s, 'competences', 'deux formulaires');
    await page.fill('#c-desc', 'Description en cours');
    await page.click('[data-onglet="archetypes"]');
    await page.fill('#form-nouvel-arch [name=nom]', 'Archétype essai');
    await page.click('#form-nouvel-arch [type=submit]');
    await page.waitForFunction(() => [...document.querySelectorAll('.archetype-carte input')].some((i) => i.value === 'Archétype essai'));
    await vuePrete(s);
    verifier('autre formulaire enregistré : le texte en cours est remis', await reste('#c-desc', 'Description en cours'), 'texte perdu');
    verifier('onglet choisi gardé après un enregistrement', await page.locator('[data-onglet="archetypes"].actif').count() === 1, 'retour au premier onglet');
    await page.click('[data-onglet="competences"]');
    s.dialogues = [];
    s.reponse = false;
    await page.locator('#vue [data-modif]').first().click();
    verifier('« Modifier » refusé : le texte en cours reste', s.dialogues.length === 1 && await reste('#c-desc', 'Description en cours'), 'texte perdu ou pas de question');
    if (await page.locator('#choix-gn').count()) {
      await page.selectOption('#choix-gn', { index: 1 });
      await page.waitForTimeout(300);
      verifier('« Changer de GN » refusé : on reste', s.dialogues.length === 2 && await reste('#c-desc', 'Description en cours'), 'texte perdu ou pas de question');
    }
    s.reponse = true;
    await page.locator('#vue [data-modif]').first().click();
    s.dialogues = [];
    await lien('accueil');
    await vuePrete(s);
    verifier('fiche seulement ouverte avec « Modifier » : aucune question', !s.dialogues.length, 'question posée pour rien');
  }
}

// ---------- Profil allégé : infos facultatives sans GN, demandées à l'inscription (démo : crée un compte) ----------
async function profilAllege() {
  const s = await ouvrirSession('Compte neuf');
  const { page } = s;
  const obligatoires = () => page.$$eval('#form-profil [required]', (l) => l.map((c) => c.name).sort().join(' '));
  const points = () => page.locator('#vue .onglets-page .manque').count();
  const TOUT = 'date_naissance nom prenom telephone urgence_nom urgence_telephone';

  // visiteur : l'inscription commence sur la page du GN, le compte est créé ensuite
  await page.goto(`${base}/gn.html?g=chronophages`, { waitUntil: 'networkidle' });
  await page.locator('button:visible', { hasText: /^S'inscrire/ }).first().click();
  verifier('visiteur : infos annoncées, pas demandées', !(await page.locator('dialog [name=telephone]').count()), 'champ affiché sans compte');
  for (const n of ['charte', 'droit_image']) if (await page.locator(`dialog [name=${n}]`).count()) await page.locator(`dialog [name=${n}]`).first().check();
  await page.click('dialog [value=ok]');
  await page.waitForSelector('#form-inscription:not([hidden]) [type=submit]:not([disabled])');
  for (const [k, v] of [['nom', 'Essai'], ['prenom', 'Neuf'], ['email', 'neuf@demo.fr'], ['password', 'Forge-Essai-2026'], ['password2', 'Forge-Essai-2026']]) await page.fill(`#form-inscription [name=${k}]`, v);
  await page.check('#form-inscription [name=cgu]');
  await page.click('#form-inscription [type=submit]');
  await page.waitForSelector('dialog [name=telephone]');
  await page.click('dialog [value=annuler]');
  await menuPret(page, 'jeux');
  await allerA(s, 'profil', 'sans GN');
  verifier('sans GN : seuls le nom et le prénom sont obligatoires', await obligatoires() === 'nom prenom' && !(await points()), await obligatoires());
  verifier('sans GN : la note l\'explique', /facultatifs/.test(await page.locator('.note-infos').first().innerText()), 'note absente');
  await page.fill('#f-discord', 'neuf');
  await page.click('#form-profil [type=submit]');
  await page.waitForSelector('.toast-ok');
  console.log('  ok  sans GN : profil enregistré sans les infos facultatives');

  const cas = await page.evaluate(async (url) => {
    const { erreurTelephone: e, formaterTelephone: f } = await import(url);
    const bons = ['0612345678', '06.12.34.56.78', '+33 (0)6 12 34 56 78', '0033612345678', '+32 470 12 34 56', '+32 (0)470 12 34 56', '0041 79 123 45 67', '+352 621 123 456', '+262 692 12 34 56', '+1 514 555 0199', ''];
    const mauvais = ['061234567', '06123456789', '1234567890', '+33 6 12 34', 'abc', '06 12 34 56 7x', '+41 79 123', '470123456', '+', '0000000000'];
    return { refuses: bons.filter((x) => e(x)), acceptes: mauvais.filter((x) => !e(x)), formats: ['0612345678', '+33(0)612345678', '0041 79 123 45 67'].map(f).join(' | ') };
  }, `/js/ui.js${await page.$eval('script[src*="espace.js"]', (x) => new URL(x.src).search)}`);
  verifier('téléphone : bons numéros acceptés', !cas.refuses.length, cas.refuses.join(', '));
  verifier('téléphone : mauvais numéros refusés', !cas.acceptes.length, cas.acceptes.join(', '));
  verifier('téléphone : présentation', cas.formats === '06 12 34 56 78 | +33 6 12 34 56 78 | +41 79 123 45 67', cas.formats);

  // déjà connecté : tout est demandé dans la fenêtre d'inscription
  await allerA(s, 'jeux', 'inscription');
  await page.locator('[data-rejoindre]:not([disabled])').filter({ hasText: 'S\'inscrire' }).first().click();
  await page.waitForSelector('dialog [name=telephone]');
  if (await page.locator('dialog [name=code]').count()) await page.fill('dialog [name=code]', 'ARVEL');
  for (const n of ['charte', 'droit_image']) if (await page.locator(`dialog [name=${n}]`).count()) await page.locator(`dialog [name=${n}]`).first().check();
  const il_y_a = (ans) => `${new Date().getFullYear() - ans}-01-01`;
  await page.fill('dialog [name=date_naissance]', il_y_a(12));
  verifier('moins de 15 ans : accord parental demandé', await page.locator('dialog [data-parental]').isVisible(), 'case absente');
  await page.fill('dialog [name=date_naissance]', il_y_a(30));
  await page.fill('dialog [name=urgence_nom]', 'Marie Essai (mère)');
  await page.fill('dialog [name=urgence_telephone]', '+32 470 12 34 56');
  await page.fill('dialog [name=telephone]', '06 12');
  await page.click('dialog [value=ok]');
  verifier('inscription : numéro incomplet refusé', await page.locator('dialog[open]').count() === 1, 'fenêtre fermée');
  await page.fill('dialog [name=telephone]', '0612345678');
  await Promise.all([page.waitForEvent('load'), page.click('dialog [value=ok]')]);
  await menuPret(page, 'inscription');
  await vuePrete(s);
  await allerA(s, 'profil', 'inscrit');
  verifier('inscrit : les infos sont obligatoires et remplies', await obligatoires() === TOUT && !(await points()) && await page.inputValue('#f-telephone') === '06 12 34 56 78', `${await obligatoires()} ; ${await page.inputValue('#f-telephone')}`);
  await page.fill('#f-telephone', '');
  verifier('inscrit : point rouge si une info manque', await points() === 1, `${await points()} point(s)`);

  // un ancien numéro mal écrit ne bloque pas l'enregistrement
  await page.evaluate(() => {
    for (const k of Object.keys(localStorage)) {
      const v = localStorage.getItem(k);
      if (v.includes('neuf@demo.fr')) localStorage.setItem(k, v.replaceAll('06 12 34 56 78"', '06 12"'));
    }
  });
  await page.reload();
  await vuePrete(s);
  verifier('ancien numéro incorrect : signalé', await page.locator('#vue .tel-a-verifier').count() === 1 && await page.inputValue('#f-telephone') === '06 12', 'pas de message');
  await page.fill('#f-discord', 'neuf2');
  await page.click('#form-profil [type=submit]');
  verifier('ancien numéro incorrect : profil enregistré', await page.waitForSelector('.toast-ok', { timeout: 5000 }).then(() => true, () => false), 'enregistrement bloqué');
  await s.contexte.close();
}

// ---------- Formulaires : l'ORGA+ en crée un et le publie, un joueur répond, l'ORGA+ lit la réponse (démo) ----------
async function formulaires() {
  const orga = await ouvrirSession('Formulaires, ORGA+');
  const { page } = orga;
  await connecter(orga, 'mjplus@demo.fr', 'demo');
  await menuPret(page, 'jeux');
  await entrer(orga, 'gn-chrono');
  for (const h of ['formulaires/form-1', 'formulaires/form-2', 'formulaires/form-3', 'formulaires/modifier-form-1']) {
    await allerA(orga, h, 'formulaires');
    await visiterOnglets(orga, h);
  }
  await allerA(orga, 'formulaires/form-2', 'anonyme');
  verifier('formulaire anonyme : aucun nom de joueur', !(await page.locator('#vue a[href^="#joueur/"]').count()) && /5 réponses/.test(await page.locator('#vue').innerText()), 'nom affiché');

  await allerA(orga, 'formulaires/nouveau', 'création');
  await page.fill('#fo-titre', 'Essai automatique');
  const question = (i) => page.locator('#fo-questions .ligne-champ').nth(i);
  await question(0).locator('[data-k=libelle]').fill('Votre couleur');
  await question(0).locator('[data-k=options]').fill('Rouge\nBleu\n\nBleu');
  await question(0).locator('[data-k=autre]').check();
  await question(0).locator('[data-k=obligatoire]').check();
  await page.click('[data-ajouter=choix]');
  await question(1).locator('[data-k=type]').selectOption('texte');
  await question(1).locator('[data-k=libelle]').fill('Votre devise');
  await question(1).locator('[data-monter]').click();
  verifier('question déplacée avec sa saisie', await question(0).locator('[data-k=libelle]').inputValue() === 'Votre devise' && await question(1).locator('[data-k=options]').inputValue() === 'Rouge\nBleu', 'saisie perdue');
  await page.click('[data-publier]');
  await page.click('dialog [value=ok]');
  await page.waitForSelector('#fo-fermer');
  const adresse = await page.evaluate(() => location.hash.slice(1).split('/')[1]);

  // le joueur : même navigateur, donc même base de démo
  const joueur = { ...orga, nom: 'Formulaires, joueur', page: await orga.contexte.newPage() };
  const j = joueur.page;
  j.on('pageerror', (e) => echec(joueur.ou, `erreur de script : ${e.message}`));
  const quitter = () => orga.page.evaluate(() => localStorage.removeItem('gn-demo-session'));
  await quitter();
  await connecter(joueur, 'alice@demo.fr', 'demo');
  await menuPret(j, 'jeux');
  await entrer(joueur, 'gn-chrono');
  verifier('joueur : formulaires dans « Mon avancement »', /3 à remplir/.test(await j.locator('.mon-avancement').innerText()), 'étape absente');
  await allerA(joueur, `mes-formulaires/${adresse}`, 'réponse');
  await j.click('#form-reponse [type=submit]');
  verifier('joueur : question obligatoire signalée', await j.evaluate(() => location.hash).then((h) => h.includes(adresse)), 'réponse vide acceptée');
  await j.fill('[data-autre-texte]', 'Vert');
  await j.click('#form-reponse [type=submit]');
  await j.waitForFunction(() => location.hash === '#mes-formulaires');
  await vuePrete(joueur);
  await allerA(joueur, `mes-formulaires/${adresse}`, 'relecture');
  verifier('joueur : sa réponse « Autre » est gardée', await j.inputValue('[data-autre-texte]') === 'Vert' && await j.isChecked('[data-autre]'), 'réponse perdue');

  await quitter();
  await connecter(orga, 'mjplus@demo.fr', 'demo');
  await menuPret(page, 'jeux');
  await entrer(orga, 'gn-chrono');
  await allerA(orga, `formulaires/${adresse}`, 'réponses');
  verifier('ORGA+ : la réponse est dans la synthèse', /Vert/.test(await page.locator('[data-panneau=synthese]').innerText()) && /1 réponse/.test(await page.locator('#vue').innerText()), 'réponse absente');
  const [export_] = await Promise.all([page.waitForEvent('download'), page.click('#fo-export')]);
  verifier('ORGA+ : export tableur', export_.suggestedFilename() === 'formulaire-essai-automatique.csv', export_.suggestedFilename());
  await page.click('#fo-fermer');
  await page.waitForSelector('#fo-publier');
  await orga.contexte.close();
}

// ---------- Gestes rapides des orgas : validation groupée ou en un clic, paiements, modules, responsabilités (démo) ----------
async function gestesRapides() {
  const s = await ouvrirSession('Gestes rapides, ORGA+');
  const { page } = s;
  page.setDefaultTimeout(10000);
  const okPuis = async (geste) => {
    await page.evaluate(() => document.querySelectorAll('.toast-ok').forEach((t) => t.remove()));
    await geste();
    await page.waitForSelector('.toast-ok');
    await vuePrete(s);
  };
  await connecter(s, 'mjplus@demo.fr', 'demo');
  await menuPret(page, 'jeux');
  await entrer(s, 'gn-chrono');
  verifier('menu : « Fin du GN » absent des mois avant le jeu', !(await page.locator('#menu-contenu a[href="#cloture"]').count()), 'déjà au menu');
  verifier('tableau de bord : deux listes, relances dans la seconde', await page.locator('#a-vous .a-traiter-lien').count() > 0
    && !(await page.locator('#a-vous [data-relance]').count()) && await page.locator('#on-attend [data-relance]').count() > 0, 'listes mal rangées');

  await allerA(s, 'joueurs/inscription', 'validation groupée');
  const aValider = () => page.locator('[data-choisir]').count();
  const avant = await aValider();
  await page.locator('[data-choisir]').nth(0).check();
  await page.locator('[data-choisir]').nth(1).check();
  await okPuis(() => page.click('#valider-selection'));
  verifier('validation groupée : deux inscriptions validées', await aValider() === avant - 2 && await page.locator('[data-filtre=inscription][aria-pressed=true]').count() === 1, `${avant} avant, ${await aValider()} après`);

  // une fiche envoyée dont l'ORGA+ est aussi le référent : un seul bouton ; puis validation simple pour les autres
  const ficheSansValidation = () => page.evaluate(() => {
    const db = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => localStorage.getItem(k).includes('"bg_fichiers"'))));
    const mjplus = db.profiles.find((x) => x.email === 'mjplus@demo.fr').id;
    return db.personnages.find((x) => x.gn_id === 'gn-chrono' && x.statut === 'soumis' && !x.valide_referent_le && !x.valide_mjplus_le
      && !db.referents.some((r) => r.joueur_id === x.joueur_id && r.mj_id === mjplus))?.joueur_id;
  });
  const valider = async (id, nom) => {
    await allerA(s, `joueur/${id}`, nom);
    await page.click('#vue [data-onglet=perso]');
    verifier(`${nom} : un seul bouton`, await page.locator('[data-valider-perso]').count() === 1, 'plusieurs boutons');
    await okPuis(() => page.click('[data-valider-perso]'));
    verifier(`${nom} : fiche validée en un clic`, /Fiche PJ validée/.test(await page.locator('.titre-avatar ~ [data-panneau=perso] h2').first().innerText()), 'pas validée');
  };
  const mienne = await ficheSansValidation();
  await allerA(s, `joueur/${mienne}`, 'devenir référent');
  verifier('ORGA+ pas référent : validation ORGA+ seulement', /ORGA\+/.test(await page.locator('[data-valider-perso]').textContent()), 'autre bouton');
  await page.locator('#form-referents label', { hasText: 'Théo Brunel' }).locator('input').check();
  await okPuis(() => page.click('#form-referents [type=submit]'));
  await valider(mienne, 'ORGA+ et référent');
  await allerA(s, 'evenement/inscriptions', 'validation simple');
  await page.selectOption('#e-valid', 'oui');
  await page.check('[name=option-attente]');
  await okPuis(() => page.click('#form-ev [type=submit]'));
  verifier('option liste d\'attente : la page arrive', await page.evaluate(() => { location.hash = 'attente'; }).then(() => page.waitForSelector('#sous-menu a.actif[href="#attente"]')).then(() => true, () => false), 'page absente');
  await vuePrete(s);
  await valider(await ficheSansValidation(), 'validation simple');

  await allerA(s, 'paiements', 'paiements');
  verifier('paiements : page en lecture', !(await page.locator('.tableau-paiements input').count()), 'champs déjà ouverts');
  const lignes = () => page.locator('.tableau-paiements tbody tr[data-id]').count();
  const reste = await lignes();
  await okPuis(() => page.locator('[data-solder]').first().click());
  verifier('paiements : « Tout payé » retire la ligne de « À payer »', await lignes() === reste - 1, `${reste} puis ${await lignes()}`);
  const premiere = page.locator('.tableau-paiements tbody tr[data-id]').first();
  const id = await premiere.getAttribute('data-id');
  await premiere.locator('[data-modifier-paiement]').click();
  await page.fill(`tr[data-id="${id}"] [data-k=montant_paye]`, '10');
  await okPuis(() => page.click('[data-enregistrer-paiement]'));
  verifier('paiements : montant modifié', /10,00|10\s*€/.test(await page.locator(`tr[data-id="${id}"]`).innerText()) && /Partiel/.test(await page.locator(`tr[data-id="${id}"]`).innerText()), 'montant inchangé');

  // responsabilités : un module éteint n'a pas de colonne, mais ce qui était confié reste
  await allerA(s, 'equipe', 'responsabilités');
  const droit = (k) => page.locator(`#form-droits [data-droit=${k}]`).first();
  await droit('groupes').check();
  await droit('annonces').check();
  await okPuis(() => page.click('#form-droits [type=submit]'));
  await allerA(s, 'evenement/modules', 'formule');
  await page.click('[data-formule=essentiel]');
  await okPuis(() => page.click('#form-apparence [type=submit]'));
  verifier('formule Essentiel : menu réduit, options gardées', !(await page.locator('#menu-contenu a[href="#groupes"], #menu-contenu a[href="#paiements"]').count())
    && await page.evaluate(() => { location.hash = 'evenement/inscriptions'; }).then(() => vuePrete(s)).then(() => page.locator('[name=option-attente]').isChecked()), 'modules inchangés ou liste d\'attente éteinte');
  await allerA(s, 'equipe', 'responsabilités');
  verifier('responsabilités : pas de colonne pour un module éteint', !(await droit('groupes').count()) && await droit('annonces').isChecked(), 'colonne affichée');
  await droit('annonces').uncheck();
  await okPuis(() => page.click('#form-droits [type=submit]'));
  await allerA(s, 'evenement/modules', 'formule');
  await page.click('[data-formule=complet]');
  await okPuis(() => page.click('#form-apparence [type=submit]'));
  await allerA(s, 'equipe', 'responsabilités');
  verifier('responsabilités : celles d\'un module éteint sont gardées', await droit('groupes').isChecked() && !(await droit('annonces').isChecked()), 'responsabilité perdue');

  // téléphone : rien ne déborde, les boutons du compte s'ouvrent sous la photo
  await page.setViewportSize({ width: 390, height: 844 });
  for (const h of ['accueil', 'joueurs', 'pnjs', 'paiements', 'equipe', 'evenement/modules']) {
    await allerA(s, h, 'téléphone');
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth || [...document.querySelectorAll('#vue .tableau-cartes, #sous-menu')].some((t) => t.scrollWidth > t.parentElement.clientWidth + 1))) echec(s.ou, 'la page déborde');
  }
  verifier('téléphone : boutons du compte repliés', !(await page.locator('#deconnexion').isVisible()), 'déjà ouverts');
  await page.click('#qui');
  verifier('téléphone : boutons du compte sous la photo', await page.locator('#deconnexion').isVisible() && await page.locator('#compte-menu .bascule-mode').isVisible(), 'menu fermé');
  await s.contexte.close();
}

// ---------- PAF solidaire : demandée à l'inscription, un orga propose, la personne accepte, puis bilan des paiements (démo) ----------
async function pafSolidaire() {
  const s = await ouvrirSession('PAF solidaire');
  const { page } = s;
  const vue = () => page.locator('#vue').innerText();
  const entrerComme = async (email, mdp) => {
    await page.evaluate(() => { Object.keys(localStorage).filter((k) => /session|gn$/i.test(k)).forEach((k) => localStorage.removeItem(k)); });
    await connecter(s, email, mdp);
    await menuPret(page, 'jeux');
    await entrer(s, 'gn-chrono');
  };
  await page.goto(`${base}/gn.html?g=chronophages`, { waitUntil: 'networkidle' });
  verifier('page du GN : PAF solidaire annoncée', /PAF solidaire : 40/.test(await page.locator('main').innerText()), 'absente');
  await page.locator('button:visible', { hasText: /^S'inscrire/ }).first().click();
  await page.check('dialog [name=role][value=pnj]');
  verifier('PNJ : pas de prix fixe affiché', await page.locator('dialog [data-solidaire=pnj]').isVisible() && !(await page.locator('dialog [data-solidaire=joueur]').isVisible())
    && /propose un tarif/.test(await page.locator('dialog [data-solidaire=pnj]').innerText()), 'mauvais bloc');
  await page.check('dialog [name=role][value=joueur]');
  await page.check('dialog [data-solidaire=joueur] [name=solidaire]');
  for (const n of ['charte', 'droit_image']) if (await page.locator(`dialog [name=${n}]`).count()) await page.locator(`dialog [name=${n}]`).first().check();
  await page.click('dialog [value=ok]');
  await page.waitForSelector('#form-inscription:not([hidden]) [type=submit]:not([disabled])');
  for (const [k, v] of [['nom', 'Essai'], ['prenom', 'Solène'], ['email', 'solene@demo.fr'], ['password', 'Forge-Essai-2026'], ['password2', 'Forge-Essai-2026']]) await page.fill(`#form-inscription [name=${k}]`, v);
  await page.check('#form-inscription [name=cgu]');
  await page.click('#form-inscription [type=submit]');
  await page.waitForSelector('dialog [name=telephone]');
  for (const [k, v] of [['date_naissance', '1990-01-01'], ['telephone', '0612345678'], ['urgence_nom', 'Marie Essai'], ['urgence_telephone', '0612345679']]) await page.fill(`dialog [name=${k}]`, v);
  await page.click('dialog [value=ok]');
  await menuPret(page, 'inscription');
  await vuePrete(s);
  verifier('inscription : demande envoyée, pas de bouton pour payer', /PAF solidaire demandée/.test(await vue()) && !(await page.getByText('Payer sur la billetterie').count()), 'demande absente');

  await entrerComme('mj@demo.fr', 'demo');
  await allerA(s, 'paiements', 'ORGA sans les paiements');
  verifier('ORGA sans les paiements : rien à voir', !(await page.locator('#paf-solidaire').count()) && !/PAF solidaire/.test(await vue()), 'demande visible');

  await entrerComme('mjplus@demo.fr', 'demo');
  await allerA(s, 'accueil', 'ORGA+');
  verifier('tableau de bord : demandes à traiter', /demande\(s\) de PAF solidaire à traiter/.test(await vue()), 'ligne absente');
  await allerA(s, 'paiements', 'ORGA+');
  const demande = page.locator('[data-solidaire-de]', { hasText: 'Solène' });
  verifier('Paiements : prix fixe proposé d\'office', await demande.locator('input').inputValue() === '40', 'autre montant');
  await demande.locator('input').fill('60');
  await demande.locator('button').first().click();
  verifier('Paiements : pas de PAF solidaire au prix de base', await page.waitForSelector('.toast-erreur').then(() => true, () => false), 'acceptée');
  await demande.locator('input').fill('30');
  await demande.locator('button').first().click();
  await page.waitForFunction(() => /en attente de sa réponse/.test(document.getElementById('paf-solidaire')?.innerText || ''));
  const bilan = async () => (await page.locator('#paf-solidaire .tuile strong').allInnerTexts()).map((t) => t.replace(/\s/g, '')).join(' | ');
  verifier('Paiements : surplus, réductions, solde, places', await bilan() === '15€ | 20€ | -5€ | 2/5', await bilan());

  await entrerComme('solene@demo.fr', 'Forge-Essai-2026');
  await allerA(s, 'inscription', 'joueuse');
  verifier('joueuse : tarif proposé', /vous propose 30/.test(await vue()), 'proposition absente');
  await page.click('[data-solidaire-rep=oui]');
  await page.waitForFunction(() => /PAF solidaire accordée/.test(document.getElementById('vue').innerText));
  verifier('joueuse : tarif accepté, à payer', /30.€ au lieu de 60/.test(await vue()) && await page.getByText('Payer sur la billetterie').count() === 1, 'mauvais montant');

  await entrerComme('mjplus@demo.fr', 'demo');
  await allerA(s, 'evenement/inscriptions', 'réglages');
  await page.fill('#e-sol-prix', '80');
  await page.click('#form-ev [type=submit]');
  verifier('réglages : prix solidaire au-dessus du prix refusé', await page.waitForSelector('.toast-erreur').then(() => true, () => false), 'accepté');
  await page.fill('#e-sol-prix', '');
  await page.fill('#e-sol-places', '2');
  await page.click('#form-ev [type=submit]');
  await page.waitForSelector('.toast-ok');
  await page.goto(`${base}/gn.html?g=chronophages`, { waitUntil: 'networkidle' });
  verifier('page du GN : prix au cas par cas', /PAF solidaire : possible/.test(await page.locator('main').innerText()), 'texte inchangé');
  await s.contexte.close();
}

// ---------- Compte admin fictif : active la double authentification, comme un vrai admin ----------
function codeTotp(secret, t = Date.now()) {
  const bits = [...secret.replace(/[\s=]/g, '').toUpperCase()].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('');
  const cle = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const compteur = Buffer.alloc(8);
  compteur.writeBigUInt64BE(BigInt(Math.floor(t / 30000)));
  const h = createHmac('sha1', cle).update(compteur).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1e6).padStart(6, '0');
}
async function parcoursAdmin() {
  const email = 'admin.fictif@forgerole-test.invalid';
  const s = await ouvrirSession('Admin');
  await connecterFictif(s, email);
  await menuPret(s.page, 'jeux');
  verifier('Admin sans double authentification : menus fermés', !(await s.page.locator('#menu-contenu a[href="#comptes"]').count()), 'les pages Admin sont ouvertes sans le code');
  await allerA(s, 'profil', 'ForgeRôle');
  await s.page.click('[data-onglet="compte"]');
  await s.page.click('#mfa-activer');
  const secret = await s.page.textContent('.mfa-cle');
  const premier = codeTotp(secret);
  await s.page.fill('#mfa-code', premier);
  await s.page.click('#form-mfa [type=submit]');
  await s.page.waitForSelector('#mfa-retirer', { timeout: 20000 });
  await menuPret(s.page, 'comptes');
  console.log('  ok  Admin : double authentification activée, menus ouverts');
  await allerA(s, 'site', 'ForgeRôle');
  verifier('Admin : carte « Bêta-test » dans les réglages', await s.page.locator('#form-beta #b-code').count() === 1, 'carte absente');
  await parcourir(s, { gnsMax: 0 });
  await s.contexte.close();
  // nouvelle connexion : le code est demandé (un code ne sert qu'une fois : on attend le suivant)
  while (codeTotp(secret) === premier) await new Promise((ok) => { setTimeout(ok, 1000); });
  const t = await ouvrirSession('Admin, nouvelle connexion');
  await connecterFictif(t, email);
  await t.page.waitForSelector('#form-code:not([hidden]) #code-mfa', { timeout: 20000 });
  await t.page.fill('#code-mfa', codeTotp(secret));
  await t.page.click('#form-code [type=submit]');
  await menuPret(t.page, 'comptes');
  console.log('  ok  Admin : connexion avec le code');
  // « Changer de compte » : vers un compte fictif, vers un autre, puis retour avec tous ses droits
  const versCompte = async (selecteur) => {
    await t.page.click('.comptes-test summary');
    await Promise.all([t.page.waitForEvent('load', { timeout: 30000 }), t.page.click(`.comptes-test-liste ${selecteur}`)]);
    await menuPret(t.page, 'jeux');
    await vuePrete(t);
  };
  t.ou = 'Admin > Changer de compte';
  for (const [i, nom] of [[0, 'Camille Durand'], [1, 'Lucas Martin']]) {
    await versCompte(`[data-i="${i}"]`);
    verifier(`Admin : passe sur le compte de ${nom}`, (await t.page.textContent('.entete')).includes(nom) && !(await t.page.locator('#menu-contenu a[href="#comptes"]').count()), 'autre compte affiché');
  }
  await versCompte('[data-perso]');
  await menuPret(t.page, 'comptes');
  console.log('  ok  Admin : revient à son compte, menus Admin ouverts');
  await t.contexte.close();
}

// ---------- Corrections de la revue du 23/12 : elles ne doivent pas revenir ----------
async function corrigesRevue() {
  const s = await ouvrirSession('Revue, ORGA+');
  const { page } = s;
  page.setDefaultTimeout(10000);
  await connecter(s, 'mjplus@demo.fr', 'demo');
  await menuPret(page, 'jeux');
  await entrer(s, 'gn-chrono');
  const v = config.match(/\?v=\d+/)?.[0] || readFileSync(join(racine, 'js/espace.js'), 'utf8').match(/\?v=\d+/)[0];
  const r = await page.evaluate(async (version) => {
    const [ui, md] = await Promise.all([import(`/js/ui.js${version}`), import(`/js/markdown.js${version}`)]);
    return {
      points: ui.lireCsv('\ufeffNom;Montant\r\n"Durand; Léa";"45,50"\r\n\r\nPetit;"dit ""Le Grand"""\n'),
      tabs: ui.lireCsv('a\tb, c\n1\t2'),
      citations: md.markdownHtml(`${'>'.repeat(5000)} fin`).length,
      script: md.markdownHtml('<img src=x onerror=alert(1)> [x](javascript:alert(1))'),
      attente: ui.avecListeAttente({ modules: {} }),
    };
  }, v);
  verifier('tableur : séparateurs, guillemets et lignes vides', JSON.stringify(r.points) === JSON.stringify([['Nom', 'Montant'], ['Durand; Léa', '45,50'], ['Petit', 'dit "Le Grand"']])
    && JSON.stringify(r.tabs) === JSON.stringify([['a', 'b, c'], ['1', '2']]), JSON.stringify(r.points));
  verifier('mise en forme : 5 000 citations imbriquées ne bloquent pas la page', r.citations > 0 && r.citations < 40000, r.citations);
  verifier('mise en forme : ni balise ni lien dangereux', !/<img|href="javascript/i.test(r.script), r.script);
  verifier('liste d\'attente : éteinte par défaut', r.attente === false, 'allumée');

  // un nouveau champ du même nom, placé au-dessus d'un ancien, ne récupère pas ses réponses
  await allerA(s, 'fiches/perso', 'modèle de fiche');
  await page.click('#ajouter-champ');
  await page.locator('.ligne-champ [data-k=libelle]').last().fill('Concept');
  for (let n = await page.locator('.ligne-champ').count(); n > 1; n--) await page.locator('.ligne-champ').nth(n - 1).locator('[data-monter]').click();
  await page.click('#form-fiche [type=submit]');
  await page.waitForSelector('.toast-ok');
  const cles = await page.evaluate(() => JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => localStorage.getItem(k).includes('"bg_fichiers"'))))
    .gns.find((g) => g.id === 'gn-chrono').champs_fiche.map((c) => c.cle));
  verifier('modèle de fiche : chaque champ garde sa clé', new Set(cles).size === cles.length && cles[0] === 'concept_2' && cles[1] === 'concept', cles.join(', '));
  await s.contexte.close();

  // GN fini depuis plus de 3 mois (La Veille) : les orgas gardent les fiches, plus les coordonnées ni la santé
  const v2 = await ouvrirSession('Revue, ancien GN');
  await connecter(v2, 'mj@demo.fr', 'demo');
  await menuPret(v2.page, 'jeux');
  await entrer(v2, 'gn-veille');
  await allerA(v2, 'joueurs', 'ancien GN');
  const liste = await v2.page.locator('#vue').innerText();
  verifier('ancien GN : la liste dit que les coordonnées sont fermées', /ne sont plus accessibles/.test(liste) && !/Incomplète/.test(liste), 'absente');
  verifier('ancien GN : pas de filtre des mineurs', await v2.page.locator('#filtre option[value=mineurs]').count() === 0, 'présent');
  await v2.page.locator('#lignes a.nom-avatar').first().click();
  await v2.page.waitForSelector('#vue .titre-avatar');
  const fiche = await v2.page.locator('#vue').innerHTML();
  verifier('ancien GN : fiche sans e-mail ni infos personnelles', !/mailto:|name="sante"|name="telephone"|undefined/.test(fiche) && /ne sont plus accessibles/.test(fiche), 'encore là');
  await v2.contexte.close();

  // GN complet avec liste d'attente : annoncée sur l'accueil comme dans le calendrier ; GN passé : inscription refusée
  const v3 = await ouvrirSession('Revue, GN complet');
  await v3.page.goto(`${base}/index.html`);
  await v3.page.waitForSelector('.etiquette');
  const refus = await v3.page.evaluate(async (version) => {
    const api = await (await import(`/js/api.js${version}`)).getApi();
    await api.signIn('dorian@demo.fr', 'demo');
    const cle = Object.keys(localStorage).find((k) => localStorage.getItem(k).includes('"bg_fichiers"'));
    const db = JSON.parse(localStorage.getItem(cle));
    const complet = db.gns.find((g) => g.id === 'gn-chrono');
    db.gns.push({ ...complet, id: 'gn-essai-passe', slug: 'essai-passe', nom: 'Essai passé', date_debut: '2020-01-10', date_fin: '2020-01-11', modules: { securite: false } });
    Object.assign(complet, { places_max: 1, modules: { ...complet.modules, attente: true } });
    localStorage.setItem(cle, JSON.stringify(db));
    return api.rejoindreGn('gn-essai-passe').then(() => 'acceptée', (e) => e.message);
  }, v);
  verifier('GN passé : inscription refusée', /est passé/.test(refus), refus);
  for (const p of ['index', 'calendrier']) {
    await v3.page.goto(`${base}/${p}.html`);
    await v3.page.waitForSelector('.etiquette');
    const textes = await v3.page.locator('.etiquette').allInnerTexts();
    verifier(`GN complet : liste d'attente annoncée (${p})`, textes.some((x) => /liste d'attente/i.test(x)), textes.join(', '));
  }
}

// ---------- Déroulé ----------
const COMPTES = DEMO
  ? [['Admin', 'admin@demo.fr'], ['ORGA+', 'mjplus@demo.fr'], ['ORGA', 'mj@demo.fr'], ['Joueur', 'alice@demo.fr'], ['Joueur sans fiche', 'chloe@demo.fr'], ['Ancien joueur', 'dorian@demo.fr']]
  : [['Camille (ORGA+, asso)', 'camille.durand'], ['Lucas (ORGA, bien-être)', 'lucas.martin'], ['Inès (joueuse)', 'ines.bernard'], ['Sarah (PNJ)', 'sarah.michel'],
    ['Jules (vitrine)', 'jules.lefebvre'], ['Manon (liste d\'attente)', 'manon.laurent'], ['Paul (compte neuf)', 'paul.nouveau']].map(([n, e]) => [n, `${e}@forgerole-test.invalid`]);
const essayer = async (nom, fn) => {
  try { await fn(); console.log(`${nom} : terminé`); } catch (e) { echec(nom, e.message.split('\n')[0]); }
};
if (partie === 'profil') await essayer('Profil allégé', profilAllege);
else if (partie === 'formulaires') await essayer('Formulaires', formulaires);
else if (partie === 'solidaire') await essayer('PAF solidaire', pafSolidaire);
else if (partie === 'gestes') await essayer('Gestes rapides', gestesRapides);
else if (partie === 'revue') await essayer('Corrections de la revue', corrigesRevue);
else if (partie === 'admin') await essayer('Écrans Admin ForgeRôle', parcoursAdmin);
else {
  await essayer('Pages publiques', pagesPubliques);
  if (!DEMO) await essayer('Protections', protections);
  // quatre comptes à la fois
  const aFaire = [...COMPTES.entries()];
  const file = async () => { for (let c = aFaire.shift(); c; c = aFaire.shift()) await compte(...c); };
  await Promise.all([file(), file(), file(), file(), DEMO && essayer('Profil allégé', profilAllege), DEMO && essayer('Formulaires', formulaires), DEMO && essayer('PAF solidaire', pafSolidaire), DEMO && essayer('Gestes rapides', gestesRapides), DEMO && essayer('Corrections de la revue', corrigesRevue)]);
}
async function compte(i, [nom, email]) {
    await essayer(nom, async () => {
      const s = await ouvrirSession(nom);
      if (DEMO) await connecter(s, email, 'demo');
      else await connecterFictif(s, email);
      await parcourir(s);
      if (!DEMO) verifier(`${nom} : « Changer de compte » absent`, !(await s.page.locator('.comptes-test').count()), 'menu visible');
      if (i === (DEMO ? 1 : 0)) {
        await allerA(s, 'jeux', 'ForgeRôle');
        await entrer(s, await s.page.locator('#vue [data-entrer]').first().getAttribute('data-entrer'));
        await alerteSaisie(s);
      }
      await s.contexte.close();
    });
}
await navigateur.close();
serveur?.close();
if (!DEMO && partie !== 'admin' && pagesVues < 60) echec('Parcours', `seulement ${pagesVues} pages visitées`);
console.log(erreurs.length ? `${erreurs.length} problème(s) sur ${pagesVues} pages visitées.` : `${pagesVues} pages visitées, tout est bon.`);
process.exit(erreurs.length ? 1 : 0);
