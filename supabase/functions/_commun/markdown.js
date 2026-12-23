// COPIE de js/markdown.js (partie rendu) pour les fonctions serveur : garder les deux alignées.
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
