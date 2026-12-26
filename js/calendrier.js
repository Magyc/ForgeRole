// Calendrier public des GN à venir, mois par mois, avec export vers l'agenda (.ics)
import { getApi } from './api.js?v=124';
import { esc, bandeauDemo, completerPied, toast, joursAvant, datesEvenement, recrutePnj, afficherEncarts, telechargerIcs, etiquettesGn } from './ui.js?v=124';

const api = await getApi();
bandeauDemo(api);
completerPied(api);

const MOIS = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' });
const COURT = new Intl.DateTimeFormat('fr-FR', { month: 'short' });
const date = (d) => new Date(`${d}T12:00:00`);

try {
  const [gns, session] = await Promise.all([api.listGns(), api.getSession()]);
  if (session) {
    const a = document.getElementById('lien-espace');
    a.textContent = 'Mon espace';
    a.href = 'espace.html';
  }
  afficherEncarts(api, document.getElementById('encarts'));
  // GN publiés pas encore terminés ; ceux sans date à la fin
  const aVenir = gns.filter((g) => g.statut === 'publie' && !g.desactive_le && !((joursAvant(g.date_fin || g.date_debut) ?? 0) < 0));
  const dates = aVenir.filter((g) => g.date_debut).sort((a, b) => a.date_debut.localeCompare(b.date_debut));
  const sansDate = aVenir.filter((g) => !g.date_debut);
  const nbs = new Map(await Promise.all(aVenir.map(async (g) => [g.id, {
    joueurs: await api.nbJoueurs(g.id, 'joueur'), pnj: recrutePnj(g) ? await api.nbJoueurs(g.id, 'pnj') : 0,
  }])));
  const ligne = (g) => `
    <article class="calendrier-gn">
      ${g.date_debut ? `<div class="calendrier-date"><strong>${date(g.date_debut).getDate()}</strong><small>${esc(COURT.format(date(g.date_debut)))}</small></div>` : '<div class="calendrier-date"><strong>?</strong><small>à venir</small></div>'}
      <div class="calendrier-infos">
        <h3>${esc(g.nom)}</h3>
        <p>${esc([datesEvenement(g), g.lieu].filter(Boolean).join(' · ') || 'Dates à venir')}</p>
        ${g.sous_titre ? `<p>${esc(g.sous_titre)}</p>` : ''}
        ${etiquettesGn(g, nbs.get(g.id))}
      </div>
      <div class="calendrier-actions">
        ${g.date_debut ? `<button type="button" class="bouton bouton-secondaire bouton-petit" data-ics="${esc(g.id)}">Ajouter à mon agenda</button>` : ''}
        <a class="bouton bouton-petit" href="gn.html?g=${encodeURIComponent(g.slug)}">Découvrir</a>
      </div>
    </article>`;
  const parMois = new Map();
  dates.forEach((g) => {
    const cle = g.date_debut.slice(0, 7);
    if (!parMois.has(cle)) parMois.set(cle, []);
    parMois.get(cle).push(g);
  });
  const zone = document.getElementById('calendrier');
  zone.innerHTML = [...parMois].map(([cle, liste]) => `
    <section class="calendrier-mois"><h2>${esc(MOIS.format(date(`${cle}-01`)))}</h2>${liste.map(ligne).join('')}</section>`).join('')
    + (sansDate.length ? `<section class="calendrier-mois"><h2>Dates à venir</h2>${sansDate.map(ligne).join('')}</section>` : '')
    || '<p class="vide">Aucun GN annoncé pour le moment. Revenez bientôt !</p>';
  zone.querySelectorAll('[data-ics]').forEach((b) => {
    b.onclick = () => telechargerIcs(aVenir.find((g) => g.id === b.dataset.ics));
  });
} catch (e) {
  console.error(e);
  toast('Impossible de charger le calendrier : ' + e.message, 'erreur');
}
