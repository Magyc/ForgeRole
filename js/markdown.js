// Mise en page des textes longs, avec la syntaxe Markdown de Discord.
// Rendu sûr : le texte est d'abord échappé (aucun HTML ne passe), puis seules quelques
// balises connues sont ajoutées. Liens : http(s) et mailto seulement.
// Reconnu : **gras**, *italique* ou _italique_, __souligné__, ~~barré~~, ||spoiler||, `code`,
// # / ## / ### titres, -# petit texte, listes - * et 1., citations > et >>>, blocs ```code```,
// [texte](https://…) et adresses https nues. Retour à la ligne simple = retour à la ligne,
// ligne vide = nouveau paragraphe (comme avant l'arrivée du Markdown).

const ECHAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escMd = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ECHAP[c]);

// Les morceaux déjà transformés (code, liens) sont mis de côté derrière des repères
// \u0000n\u0001, retirés du texte d'origine au préalable.
function enLigne(texte) {
  const cote = [];
  const garder = (html) => `\u0000${cote.push(html) - 1}\u0001`;
  const lien = (url, contenu) => `<a href="${escMd(url)}" target="_blank" rel="noopener noreferrer nofollow">${contenu}`;
  let t = String(texte);
  t = t.replace(/`([^`\n]+)`/g, (_, c) => garder(`<code>${escMd(c)}</code>`));
  // [texte](lien) : seuls http(s) et mailto, sans espace ni guillemet dans l'adresse
  t = t.replace(/\[([^\]\n]+)\]\(((?:https?:\/\/|mailto:)[^\s()<>"']+)\)/gi,
    (_, label, url) => `${garder(lien(url, ''))}${label}${garder('</a>')}`);
  // Adresses nues (sans la ponctuation finale)
  t = t.replace(/(^|[\s(])(https?:\/\/[^\s<>"']+?)([.,;:!?)]*(?=\s|$))/gi,
    (_, avant, url, fin) => `${avant}${garder(lien(url, `${escMd(url)}</a>`))}${fin}`);
  t = escMd(t);
  t = t
    .replace(/\|\|(?=\S)([^\n]*?\S)\|\|/g, '<span class="md-spoiler" tabindex="0" title="Spoiler : cliquez pour afficher">$1</span>')
    .replace(/\*\*(?=\S)([^\n]*?\S)\*\*/g, '<strong>$1</strong>')
    .replace(/__(?=\S)([^\n]*?\S)__/g, '<u>$1</u>')
    .replace(/~~(?=\S)([^\n]*?\S)~~/g, '<s>$1</s>')
    .replace(/\*(?=[^\s*])([^\n*]*?[^\s*])\*/g, '<em>$1</em>')
    .replace(/\*([^\s*])\*/g, '<em>$1</em>')
    .replace(/(^|[^\w])_(?=[^\s_])([^\n_]*?[^\s_]|[^\s_])_(?!\w)/g, '$1<em>$2</em>');
  return t.replace(/\u0000(\d+)\u0001/g, (_, i) => cote[+i]);
}

// profondeur : citations dans des citations, 5 au plus (au-delà, le texte est gardé tel quel)
export function markdownHtml(source, profondeur = 0) {
  const lignes = String(source ?? '').replace(/[\u0000\u0001]/g, '').replace(/\r\n?/g, '\n').split('\n');
  const html = [];
  let para = [];
  let liste = null; // { type: 'ul' | 'ol', items: [], debut }
  let citation = [];
  const fermerPara = () => { if (para.length) html.push(`<p>${para.map(enLigne).join('<br>')}</p>`); para = []; };
  const fermerListe = () => {
    if (!liste) return;
    const debut = liste.type === 'ol' && liste.debut !== 1 ? ` start="${liste.debut}"` : '';
    html.push(`<${liste.type}${debut}>${liste.items.map((x) => `<li>${enLigne(x)}</li>`).join('')}</${liste.type}>`);
    liste = null;
  };
  const fermerCitation = () => { if (citation.length) html.push(`<blockquote>${markdownHtml(citation.join('\n'), profondeur + 1)}</blockquote>`); citation = []; };
  const toutFermer = () => { fermerPara(); fermerListe(); fermerCitation(); };

  for (let i = 0; i < lignes.length; i++) {
    const l = lignes[i];
    let m;
    if (/^\s*```/.test(l)) { // bloc de code, jusqu'au ``` suivant (ou la fin)
      toutFermer();
      const code = [];
      for (i++; i < lignes.length && !/^\s*```/.test(lignes[i]); i++) code.push(lignes[i]);
      html.push(`<pre><code>${escMd(code.join('\n'))}</code></pre>`);
      continue;
    }
    if (profondeur < 5 && /^>>> ?/.test(l)) { // >>> : tout le reste est cité
      toutFermer();
      citation = [l.replace(/^>>> ?/, ''), ...lignes.slice(i + 1)];
      fermerCitation();
      break;
    }
    if (profondeur < 5 && (m = l.match(/^> ?(.*)$/))) { fermerPara(); fermerListe(); citation.push(m[1]); continue; }
    fermerCitation();
    if (!l.trim()) { fermerPara(); fermerListe(); continue; }
    if ((m = l.match(/^(#{1,3}) +(\S.*)$/))) {
      fermerPara(); fermerListe();
      const n = m[1].length + 2; // # → h3, ## → h4, ### → h5 (les pages ont déjà leurs h1/h2)
      html.push(`<h${n} class="md-titre">${enLigne(m[2])}</h${n}>`);
      continue;
    }
    if ((m = l.match(/^-# +(\S.*)$/))) { fermerPara(); fermerListe(); html.push(`<p class="md-petit"><small>${enLigne(m[1])}</small></p>`); continue; }
    if ((m = l.match(/^\s*[-*•] +(\S.*)$/))) {
      fermerPara();
      if (liste?.type !== 'ul') { fermerListe(); liste = { type: 'ul', items: [] }; }
      liste.items.push(m[1]);
      continue;
    }
    if ((m = l.match(/^\s*(\d{1,4})[.)] +(\S.*)$/))) {
      fermerPara();
      if (liste?.type !== 'ol') { fermerListe(); liste = { type: 'ol', items: [], debut: +m[1] }; }
      liste.items.push(m[2]);
      continue;
    }
    fermerListe();
    para.push(l);
  }
  toutFermer();
  return html.join('');
}

// Texte sans mise en forme (aperçus courts, e-mails en texte brut…)
export function markdownEnTexte(source) {
  return String(source ?? '')
    .replace(/^\s*```.*$/gm, '')
    .replace(/^(#{1,3}|-#|>>>|>) ?/gm, '')
    .replace(/\[([^\]\n]+)\]\(([^\s)]+)\)/g, '$1 ($2)')
    .replace(/(\*\*|__|~~|\|\|)(?=\S)(.*?\S)\1/g, '$2')
    .replace(/(^|[^\w*])[*_](?=\S)([^*_\n]*?\S)[*_](?![\w*])/g, '$1$2')
    .replace(/`([^`\n]+)`/g, '$1');
}

// ---------- Barre de mise en forme ----------
// Toute zone <textarea data-md> reçoit une barre de boutons et un aperçu.
// Les zones ajoutées plus tard (vues de l'espace) sont repérées automatiquement.

const BOUTONS = [
  ['gras', '<strong>G</strong>', 'Gras (Ctrl+B)', ['**', '**', 'texte en gras']],
  ['italique', '<em>I</em>', 'Italique (Ctrl+I)', ['*', '*', 'texte en italique']],
  ['souligne', '<u>S</u>', 'Souligné (Ctrl+U)', ['__', '__', 'texte souligné']],
  ['barre', '<s>B</s>', 'Barré', ['~~', '~~', 'texte barré']],
  ['titre', 'Titre', 'Titre (ligne qui commence par ## )', { ligne: '## ' }],
  ['liste', '• Liste', 'Liste à puces', { ligne: '- ' }],
  ['numeros', '1. Liste', 'Liste numérotée', { ligne: 'n' }],
  ['citation', '❝', 'Citation', { ligne: '> ' }],
  ['lien', '🔗 Lien', 'Lien', 'lien'],
  ['spoiler', '▒ Spoiler', 'Spoiler (caché tant qu\'on ne clique pas)', ['||', '||', 'texte caché']],
];

function changer(zone, debut, fin, texte, selDebut, selFin) {
  zone.focus();
  zone.setRangeText(texte, debut, fin, 'end');
  if (selDebut != null) zone.setSelectionRange(selDebut, selFin);
  zone.dispatchEvent(new Event('input', { bubbles: true }));
}

function appliquer(zone, action) {
  const { selectionStart: d, selectionEnd: f, value: v } = zone;
  const choisi = v.slice(d, f);
  if (action === 'lien') {
    const label = choisi || 'texte du lien';
    const t = `[${label}](https://)`;
    const pos = d + label.length + 3;
    changer(zone, d, f, t, pos, pos + 8);
    return;
  }
  if (Array.isArray(action)) {
    const [avant, apres, exemple] = action;
    // Déjà entouré : on retire la mise en forme
    if (choisi && v.slice(d - avant.length, d) === avant && v.slice(f, f + apres.length) === apres) {
      changer(zone, d - avant.length, f + apres.length, choisi, d - avant.length, f - avant.length);
      return;
    }
    const contenu = choisi || exemple;
    changer(zone, d, f, avant + contenu + apres, d + avant.length, d + avant.length + contenu.length);
    return;
  }
  // Préfixe en début de chaque ligne choisie
  const debutLigne = v.lastIndexOf('\n', d - 1) + 1;
  let finLigne = v.indexOf('\n', f > d && v[f - 1] === '\n' ? f - 1 : f);
  if (finLigne < 0) finLigne = v.length;
  const lignes = v.slice(debutLigne, finLigne).split('\n');
  const motif = action.ligne === 'n' ? /^\d+[.)] / : new RegExp(`^${action.ligne.replace(/[.*+?^${}()|[\]\\>#-]/g, '\\$&')}`);
  const retirer = lignes.every((x) => motif.test(x));
  const nouvelles = lignes.map((x, i) => {
    if (retirer) return x.replace(motif, '');
    const sans = x.replace(/^(#{1,3} |[-*•] |\d+[.)] |> )/, '');
    return (action.ligne === 'n' ? `${i + 1}. ` : action.ligne) + sans;
  });
  const t = nouvelles.join('\n');
  changer(zone, debutLigne, finLigne, t, debutLigne, debutLigne + t.length);
}

function equiper(zone) {
  if (zone.dataset.mdPret) return;
  zone.dataset.mdPret = '1';
  const barre = document.createElement('div');
  barre.className = 'md-barre';
  barre.setAttribute('role', 'toolbar');
  barre.setAttribute('aria-label', 'Mise en forme du texte');
  barre.innerHTML = `${BOUTONS.map(([k, icone, titre]) => `<button type="button" class="md-bouton" data-md-action="${k}" title="${escMd(titre)}" aria-label="${escMd(titre)}">${icone}</button>`).join('')}
    <span class="md-espace"></span>
    <button type="button" class="md-bouton md-apercu-bouton" aria-pressed="false">Aperçu</button>
    <a class="md-aide" href="aide.html#mise-en-forme" target="_blank" rel="noopener" title="Comment mettre en forme ?">?</a>`;
  const apercu = document.createElement('div');
  apercu.className = 'texte md-apercu';
  apercu.hidden = true;
  apercu.setAttribute('aria-live', 'polite');
  zone.before(barre);
  zone.after(apercu);
  zone.classList.add('md-zone');
  if (zone.disabled || zone.readOnly) barre.querySelectorAll('button[data-md-action]').forEach((b) => { b.disabled = true; });

  const actions = Object.fromEntries(BOUTONS.map(([k, , , a]) => [k, a]));
  barre.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); }); // garde la sélection
  barre.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.classList.contains('md-apercu-bouton')) {
      const voir = apercu.hidden;
      if (voir) {
        apercu.innerHTML = markdownHtml(zone.value) || '<p class="vide">Rien à afficher pour l\'instant.</p>';
        apercu.style.minHeight = `${zone.offsetHeight}px`;
      }
      apercu.hidden = !voir;
      zone.hidden = voir;
      b.setAttribute('aria-pressed', String(voir));
      b.textContent = voir ? 'Modifier' : 'Aperçu';
      barre.querySelectorAll('button[data-md-action]').forEach((x) => { x.disabled = voir || zone.disabled || zone.readOnly; });
      if (!voir) zone.focus();
      return;
    }
    appliquer(zone, actions[b.dataset.mdAction]);
  });
  zone.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
    const k = { b: 'gras', i: 'italique', u: 'souligne' }[e.key.toLowerCase()];
    if (!k) return;
    e.preventDefault();
    appliquer(zone, actions[k]);
  });
  // Retour au mode écriture si le formulaire est vidé ou rempli par le code
  zone.form?.addEventListener('reset', () => { if (!apercu.hidden) barre.querySelector('.md-apercu-bouton').click(); });
}

export function brancherMarkdown(racine = document) {
  racine.querySelectorAll?.('textarea[data-md]').forEach(equiper);
}

if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
  const demarrer = () => {
    brancherMarkdown();
    // Un spoiler cliqué reste affiché, comme sur Discord
    document.addEventListener('click', (e) => e.target.closest?.('.md-spoiler')?.classList.add('md-vu'));
    document.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.closest?.('.md-spoiler')?.classList.add('md-vu'); });
    new MutationObserver((changements) => {
      for (const c of changements) for (const n of c.addedNodes) {
        if (n.nodeType !== 1) continue;
        if (n.matches('textarea[data-md]')) equiper(n); else brancherMarkdown(n);
      }
    }).observe(document.body, { childList: true, subtree: true });
  };
  if (document.body) demarrer(); else document.addEventListener('DOMContentLoaded', demarrer);
}
