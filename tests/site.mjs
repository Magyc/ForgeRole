// Parcourt le site comme un visiteur et signale les pages en erreur, puis essaie l'alerte « texte non enregistré ».
//   node tests/site.mjs demo                          fichiers du dépôt, en mode démo (aucune base)
//   node tests/site.mjs test                          test.forgerole.fr, avec les comptes fictifs
//   ADMIN_MDP=… node tests/site.mjs test admin        test.forgerole.fr, écrans Admin ForgeRôle (compte admin fictif ouvert avant)
// Les journaux GitHub sont publics : on n'y écrit que des noms de page et des messages d'erreur, adresses e-mail masquées.
import { createServer } from 'node:http';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const [cible = 'demo', partie = 'tout'] = process.argv.slice(2);
const DEMO = cible === 'demo';
const MDP_FICTIF = 'TestForge2026'; // comptes fictifs du site de test (public, voir supabase/donnees-test.sql)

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
      const f = readFileSync(join(racine, chemin));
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
  const s = { nom, page, ou: nom, contexte, dialogues: [], reponse: true };
  page.on('pageerror', (e) => echec(s.ou, `erreur de script : ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) echec(s.ou, `console : ${m.text()}`); });
  page.on('response', (r) => { if (r.status() >= 400 && (r.url().startsWith(base) || /supabase\.co/.test(r.url()))) echec(s.ou, `réponse ${r.status()} pour ${new URL(r.url()).pathname}`); });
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
async function visiterMenu(s, contexte) {
  const liens = await s.page.$$eval('#menu-contenu a[href^="#"]', (l) => [...new Set(l.map((a) => a.getAttribute('href').slice(1)))]);
  for (const l of liens) await allerA(s, l, contexte);
  return liens;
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
    await visiterMenu(s, `GN ${i + 1}`);
  }
}

// ---------- Pages publiques ----------
async function pagesPubliques() {
  const s = await ouvrirSession('Visiteur');
  const pages = ['index', 'calendrier', 'partenaires', 'aide', 'contact', 'connexion', 'soutenir', 'tarifs', 'discord', 'mentions-legales', 'cgu', 'confidentialite'];
  for (const p of pages) {
    s.ou = `Visiteur > ${p}.html`;
    await s.page.goto(`${base}/${p}.html`, { waitUntil: 'networkidle' }).catch((e) => echec(s.ou, e.message));
    if (!(await s.page.locator('h1').count())) echec(s.ou, 'pas de titre');
    pagesVues += 1;
  }
  await s.page.goto(`${base}/index.html`, { waitUntil: 'networkidle' });
  const gn = await s.page.$eval('a[href*="gn.html?g="], a[href*="gn?g="]', (a) => a.href).catch(() => null);
  s.ou = 'Visiteur > page d\'un GN';
  if (!gn) echec('Visiteur > accueil', 'aucun lien vers un GN');
  else { await s.page.goto(gn, { waitUntil: 'networkidle' }); pagesVues += 1; if (!(await s.page.locator('h1').first().textContent())?.trim()) echec(s.ou, 'pas de titre'); }
  await s.contexte.close();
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
  await allerA(s, 'evenement', 'enregistrement');
  const avant = await page.inputValue('#e-infos');
  s.dialogues = [];
  await page.fill('#e-infos', `${avant} essai`);
  await page.fill('#e-infos', avant);
  await lien('accueil');
  await vuePrete(s);
  verifier('texte remis comme avant : aucune question', !s.dialogues.length, 'question posée pour rien');
  if (DEMO) { // écrit dans la base : seulement en démo
    await allerA(s, 'evenement', 'enregistrement');
    await page.fill('#e-infos', `${avant} essai`);
    await page.click('#form-ev [type=submit]');
    await page.waitForSelector('.toast-ok');
    await vuePrete(s);
    await lien('accueil');
    await vuePrete(s);
    verifier('texte enregistré : aucune question', !s.dialogues.length && await hash() === '#accueil', `question posée après l'enregistrement`);

    await allerA(s, 'competences', 'deux formulaires');
    await page.fill('#c-desc', 'Description en cours');
    await page.fill('#form-nouvel-arch [name=nom]', 'Archétype essai');
    await page.click('#form-nouvel-arch [type=submit]');
    await page.waitForFunction(() => [...document.querySelectorAll('.archetype-carte input')].some((i) => i.value === 'Archétype essai'));
    await vuePrete(s);
    verifier('autre formulaire enregistré : le texte en cours est remis', await reste('#c-desc', 'Description en cours'), 'texte perdu');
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
  await connecter(s, email, process.env.ADMIN_MDP);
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
  await parcourir(s, { gnsMax: 0 });
  await s.contexte.close();
  // nouvelle connexion : le code est demandé (un code ne sert qu'une fois : on attend le suivant)
  while (codeTotp(secret) === premier) await new Promise((ok) => { setTimeout(ok, 1000); });
  const t = await ouvrirSession('Admin, nouvelle connexion');
  await connecter(t, email, process.env.ADMIN_MDP);
  await t.page.waitForSelector('#form-code:not([hidden]) #code-mfa', { timeout: 20000 });
  await t.page.fill('#code-mfa', codeTotp(secret));
  await t.page.click('#form-code [type=submit]');
  await menuPret(t.page, 'comptes');
  console.log('  ok  Admin : connexion avec le code');
  await t.contexte.close();
}

// ---------- Déroulé ----------
const COMPTES = DEMO
  ? [['Admin', 'admin@demo.fr'], ['ORGA+', 'mjplus@demo.fr'], ['ORGA', 'mj@demo.fr'], ['Joueur', 'alice@demo.fr'], ['Joueur sans fiche', 'chloe@demo.fr'], ['Ancien joueur', 'dorian@demo.fr']]
  : [['Camille (ORGA+, asso)', 'camille.durand'], ['Lucas (ORGA, bien-être)', 'lucas.martin'], ['Inès (joueuse)', 'ines.bernard'], ['Sarah (PNJ)', 'sarah.michel'],
    ['Jules (vitrine)', 'jules.lefebvre'], ['Manon (liste d\'attente)', 'manon.laurent'], ['Paul (compte neuf)', 'paul.nouveau']].map(([n, e]) => [n, `${e}@forgerole-test.invalid`]);
const essayer = async (nom, fn) => {
  try { await fn(); console.log(`${nom} : terminé`); } catch (e) { echec(nom, e.message.split('\n')[0]); }
};
if (partie === 'admin') await essayer('Écrans Admin ForgeRôle', parcoursAdmin);
else {
  await essayer('Pages publiques', pagesPubliques);
  // quatre comptes à la fois
  const aFaire = [...COMPTES.entries()];
  const file = async () => { for (let c = aFaire.shift(); c; c = aFaire.shift()) await compte(...c); };
  await Promise.all([file(), file(), file(), file()]);
}
async function compte(i, [nom, email]) {
    await essayer(nom, async () => {
      const s = await ouvrirSession(nom);
      await connecter(s, email, DEMO ? 'demo' : MDP_FICTIF);
      await parcourir(s);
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
