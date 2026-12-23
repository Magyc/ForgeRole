// Page d'accueil de ForgeRôle : présentation de l'outil et liste des GN.
import { getApi } from './api.js?v=121';
import { esc, datesEvenement, compteARebours, joursAvant, bandeauDemo, toast, ROLES, recrutePnj, lienDonHtml, jaugeDonsHtml, completerPied, afficherEncarts, avecListeAttente } from './ui.js?v=121';
import { markdownEnTexte } from './markdown.js?v=121';

const api = await getApi();
bandeauDemo(api);

function extrait(texte, max = 170) {
  const t = markdownEnTexte(texte || '').replace(/\s+/g, ' ').trim();
  return t.length > max ? t.slice(0, max).replace(/\s\S*$/, '') + '…' : t;
}

// Petites étiquettes : places, invitation, PNJ recherchés, âge minimum
function etiquettes(g, nb) {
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

function carteGn(g, nb, passe = false) {
  const compte = compteARebours(g);
  const accent = /^#[0-9a-f]{6}$/i.test(g.accent || '') ? g.accent : null;
  return `
    <article class="carte carte-gn carte-gn-publique${accent ? ` accent-perso" style="--accent-base:${accent}` : ''}">
      ${g.banniere_url ? `<div class="gn-banniere" style="background-image:url('${esc(g.banniere_url)}')"></div>` : ''}
      <div>
        ${!passe && compte && compte !== 'Événement passé' ? `<p class="surtitre">${esc(compte)}</p>` : ''}
        <h3>${g.logo_url ? `<img class="logo-gn" src="${esc(g.logo_url)}" alt="">` : ''}${esc(g.nom)}</h3>
        ${g.sous_titre ? `<p class="aide">${esc(g.sous_titre)}</p>` : ''}
        <p class="gn-date">${esc(datesEvenement(g) || 'Dates à venir')}${g.lieu ? ` · ${esc(g.lieu)}` : ''}</p>
        ${g.presentation ? `<p class="gn-extrait">${esc(extrait(g.presentation))}</p>` : ''}
        ${passe ? '' : etiquettes(g, nb)}
        ${g.inscrit ? `<p><span class="badge badge-mj">Vous y participez${g.mon_role && g.mon_role !== 'joueur' ? ` · ${esc(ROLES[g.mon_role])}` : ''}</span></p>` : ''}
      </div>
      <a class="bouton${passe ? ' bouton-secondaire' : ''}" href="gn.html?g=${encodeURIComponent(g.slug)}">${passe ? 'Revoir ce GN' : 'Découvrir'}</a>
    </article>`;
}

try {
  const [gns, session, reglages] = await Promise.all([api.listGns(), api.getSession(), api.getReglages().catch(() => ({}))]);
  // Dons et soutien (interrupteur des Réglages du site) : encart discret avec la jauge
  completerPied(api);
  const don = lienDonHtml(reglages);
  if (don) {
    document.getElementById('soutien').hidden = false;
    document.getElementById('don-bouton').innerHTML = don;
    document.getElementById('don-jauge').innerHTML = jaugeDonsHtml(reglages, { compacte: true });
    document.getElementById('don-texte').textContent = reglages.don_texte || 'ForgeRôle est gratuit et sans publicité. S\'il vous rend service, vous pouvez aider à le faire vivre.';
  }
  if (/^https:\/\//.test(reglages.discord_url || '')) {
    document.getElementById('communaute').hidden = false;
    document.getElementById('discord-forge').href = reglages.discord_url;
  }
  afficherEncarts(api, document.getElementById('encarts'));
  if (session) {
    for (const id of ['lien-espace', 'hero-connexion']) {
      const a = document.getElementById(id);
      a.textContent = 'Mon espace';
      a.href = 'espace.html';
    }
  }
  // GN publiés, et GN terminés (clôturés) dans « GN passés »
  const publies = gns.filter((g) => ['publie', 'archive'].includes(g.statut) && !g.desactive_le);
  const fini = (g) => {
    const j = joursAvant(g.date_fin || g.date_debut);
    return g.statut === 'archive' || (j != null && j < 0);
  };
  const aVenir = publies.filter((g) => !fini(g));
  const passes = publies.filter(fini).reverse();
  const nbs = await Promise.all(aVenir.map(async (g) => {
    const [joueurs, pnj] = await Promise.all([api.nbJoueurs(g.id, 'joueur'), recrutePnj(g) ? api.nbJoueurs(g.id, 'pnj') : 0]);
    return { joueurs, pnj };
  }));
  document.getElementById('resume-gns').textContent = aVenir.length
    ? `${aVenir.length} jeu${aVenir.length > 1 ? 'x' : ''} en préparation`
    : '';
  document.getElementById('liste-gns').innerHTML = aVenir.length
    ? aVenir.map((g, i) => carteGn(g, nbs[i])).join('')
    : '<p class="vide">Aucun GN annoncé pour le moment. Revenez bientôt !</p>';
  if (passes.length) {
    document.getElementById('bloc-passes').hidden = false;
    document.getElementById('liste-passes').innerHTML = passes.map((g) => carteGn(g, null, true)).join('');
  }
} catch (e) {
  console.error(e);
  toast('Impossible de charger la liste des GN : ' + e.message, 'erreur');
}
