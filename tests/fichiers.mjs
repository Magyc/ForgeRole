// Vérifie les fichiers du site sans l'ouvrir : syntaxe, numéros de version, fichiers appelés, noms importés, liens internes.
// Usage : node tests/fichiers.mjs
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

process.chdir(join(dirname(fileURLToPath(import.meta.url)), '..'));
const erreurs = [];
const lire = (f) => readFileSync(f, 'utf8');
const pages = readdirSync('.').filter((f) => f.endsWith('.html'));
const scripts = readdirSync('js').filter((f) => f.endsWith('.js')).map((f) => `js/${f}`);

for (const f of [...scripts, 'worker/index.js', 'tests/site.mjs']) {
  try { execFileSync(process.execPath, ['--check', '--input-type=module'], { input: lire(f), stdio: 'pipe' }); } catch (e) {
    erreurs.push(`${f} : ${String(e.stderr).split('\n').find((l) => /Error/.test(l)) || 'erreur de syntaxe'}`);
  }
}

// un seul numéro ?v= partout, sinon le navigateur mélange deux versions
const versions = {};
for (const f of [...pages, ...scripts]) for (const [, v] of lire(f).matchAll(/\.(?:js|css)\?v=(\d+)/g)) (versions[v] ??= new Set()).add(f);
if (Object.keys(versions).length !== 1) erreurs.push(`Numéros de version différents : ${Object.entries(versions).map(([v, l]) => `v=${v} (${[...l].slice(0, 4).join(', ')})`).join(' ; ')}`);

// imports : fichier présent, avec son ?v=, et chaque nom bien exporté
const exportes = (f) => new Set([...lire(f).matchAll(/^export\s+(?:async\s+)?(?:const|let|function\*?|class)\s+([\w$]+)/gm)].map((m) => m[1])
  .concat([...lire(f).matchAll(/^export\s*\{([^}]*)\}/gm)].flatMap((m) => m[1].split(',').map((x) => x.trim().split(/\s+as\s+/).pop()))));
for (const f of scripts) {
  const code = lire(f);
  for (const [, noms, cible] of code.matchAll(/^import\s+(?:\{([^}]*)\}\s+from\s+)?'(\.[^']+)'/gm)) {
    const chemin = normalize(join('js', cible.split('?')[0]));
    if (!existsSync(chemin)) { erreurs.push(`${f} : ${cible} n'existe pas`); continue; }
    if (!cible.includes('?v=') && !cible.includes('vendor/')) erreurs.push(`${f} : ${cible} sans ?v=`);
    const la = exportes(chemin);
    for (const n of (noms || '').split(',').map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean)) if (!la.has(n)) erreurs.push(`${f} : « ${n} » n'est pas exporté par ${chemin}`);
  }
  for (const [, cible] of code.matchAll(/import\(\s*['"`](\.[^'"`$]+)['"`]/g)) if (!existsSync(normalize(join('js', cible.split('?')[0])))) erreurs.push(`${f} : ${cible} n'existe pas`);
}

// fichiers chargés à la demande : ce qu'ils attendent d'espace.js (le « let » du haut) doit figurer dans « partage »
const mots = (t) => t.replace(/\/\/.*$/gm, '').split(',').map((x) => x.trim()).filter(Boolean);
const espace = lire('js/espace.js');
const partage = new Set(mots(espace.match(/const partage = \(\) => \(\{([\s\S]*?)\}\)/)?.[1] || ''));
for (const f of scripts.filter((x) => x.startsWith('js/pages-'))) {
  const code = lire(f);
  const attendus = mots(code.match(/^let ([\s\S]*?);/m)?.[1] || '');
  const recus = new Set(mots(code.match(/\(\{([\s\S]*?)\} = partage\)/)?.[1] || ''));
  // ajouts propres à un fichier : avecPartage(m, { outils })
  const ajouts = new Set(mots([...espace.matchAll(/avecPartage\(m, \{([^}]*)\}\)/g)].map((m) => m[1]).join(',')));
  for (const n of recus) if (!partage.has(n) && !ajouts.has(n)) erreurs.push(`${f} : « ${n} » n'est pas dans « partage » (js/espace.js)`);
  for (const n of attendus) if (!recus.has(n) && !n.includes('=')) erreurs.push(`${f} : « ${n} » n'est jamais reçu d'espace.js`);
}

// pages : fichiers et ancres des liens internes
const ids = Object.fromEntries(pages.map((p) => [p, new Set([...lire(p).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]))]));
for (const p of pages) {
  for (const [, lien] of lire(p).matchAll(/\s(?:href|src)="([^"]*)"/g)) {
    if (/^(https?:|mailto:|data:|tel:)/.test(lien)) continue;
    const [chemin, ancre] = lien.split('#');
    const cible = chemin.split('?')[0].replace(/^\//, '') || (chemin.startsWith('/') ? 'index.html' : p);
    if (!existsSync(cible)) erreurs.push(`${p} : ${lien} n'existe pas`);
    else if (ancre && ids[cible] && cible !== 'espace.html' && !ids[cible].has(ancre) && cible === 'aide.html') erreurs.push(`${p} : l'ancre #${ancre} n'existe pas dans ${cible}`);
  }
}

// la mise en forme des e-mails est une copie de celle du site
const rendu = (t) => t.slice(t.indexOf('export'), t.indexOf('// ---------- Barre de mise en forme') + 1 || undefined).replace(/\s+/g, ' ').replace(/[ /]+$/, '');
if (rendu(lire('js/markdown.js')) !== rendu(lire('supabase/functions/_commun/markdown.js'))) erreurs.push('supabase/functions/_commun/markdown.js n\'est plus aligné avec js/markdown.js');

for (const e of erreurs) console.log(`::error::${e}`);
console.log(erreurs.length ? `Fichiers : ${erreurs.length} problème(s).` : `Fichiers : ${pages.length} pages et ${scripts.length} scripts vérifiés, tout est bon.`);
process.exit(erreurs.length ? 1 : 0);
