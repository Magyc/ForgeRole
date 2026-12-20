// Annuaire public des partenaires : artisans, costumiers, lieux, boutiques, associations…
import { getApi } from './api.js?v=55';
import { esc, bandeauDemo, toast, CATEGORIES_PARTENAIRE, encartActif, lienPartenaire, lienVitrine, trierEvenements, datesEvenement } from './ui.js?v=55';

const api = await getApi();
bandeauDemo(api);

function carte(p) {
  const prochain = trierEvenements(p.contenu?.evenements).a_venir[0];
  return `
    <article class="carte partenaire${encartActif(p) ? ' partenaire-une' : ''}">
      <a class="partenaire-lien" href="${esc(lienVitrine(p))}">
        <div class="partenaire-tete">
          ${p.logo_url ? `<img src="${esc(p.logo_url)}" alt="" loading="lazy">` : `<span class="encart-initiale" aria-hidden="true">${esc(p.nom.slice(0, 1))}</span>`}
          <div>
            <h3>${esc(p.nom)}</h3>
            <small class="aide">${esc(p.genre === 'association' ? 'Association' : CATEGORIES_PARTENAIRE[p.categorie] || '')}${p.ville ? ` · ${esc(p.ville)}` : ''}${encartActif(p) ? ' · <span class="etiquette ok">Partenaire</span>' : ''}</small>
          </div>
        </div>
      </a>
      ${p.accroche ? `<p><strong>${esc(p.accroche)}</strong></p>` : ''}
      ${p.description ? `<p>${esc(p.description.length > 220 ? p.description.slice(0, 220).trim() + '…' : p.description)}</p>` : ''}
      ${prochain ? `<p><small>Prochain rendez-vous : <strong>${esc(prochain.titre)}</strong>, ${esc(datesEvenement(prochain).replace(/^./, (c) => c.toLowerCase()))}</small></p>` : ''}
      <p class="lien-site"><a href="${esc(lienVitrine(p))}">Voir la page</a>${p.site_url ? ' · ' + lienPartenaire(p, 'Site ↗') : ''}</p>
    </article>`;
}

try {
  const [tous, session] = await Promise.all([api.listPartenaires(), api.getSession()]);
  if (session) {
    const a = document.getElementById('lien-espace');
    a.textContent = 'Mon espace';
    a.href = 'espace.html';
  }
  const actifs = tous.filter((p) => p.actif !== false && p.genre !== 'association');
  const assos = tous.filter((p) => p.actif !== false && p.genre === 'association');
  document.getElementById('liste-assos').innerHTML = assos.map(carte).join('') || '<p class="vide">Aucune association pour l\'instant.</p>';
  if (location.hash === '#associations') document.getElementById('associations').scrollIntoView();
  // les partenaires mis en avant (encart payé) d'abord, dans un ordre qui change à chaque visite
  const melange = (l) => l.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
  const ordre = [...melange(actifs.filter(encartActif)), ...actifs.filter((p) => !encartActif(p)).sort((a, b) => a.nom.localeCompare(b.nom))];
  const categories = Object.keys(CATEGORIES_PARTENAIRE).filter((c) => actifs.some((p) => p.categorie === c));
  const filtres = document.getElementById('filtres');
  const liste = document.getElementById('liste');
  let choisie = new URLSearchParams(location.search).get('categorie') || '';
  const dessiner = () => {
    filtres.innerHTML = [['', 'Tous'], ...categories.map((c) => [c, CATEGORIES_PARTENAIRE[c]])]
      .map(([c, l]) => `<button type="button" data-cat="${c}" aria-pressed="${c === choisie}">${esc(l)}</button>`).join('');
    filtres.hidden = categories.length < 2;
    const visibles = ordre.filter((p) => !choisie || p.categorie === choisie);
    liste.innerHTML = visibles.map(carte).join('') || '<p class="vide">Aucun partenaire pour l\'instant. Revenez bientôt !</p>';
    filtres.querySelectorAll('button').forEach((b) => {
      b.onclick = () => { choisie = b.dataset.cat; dessiner(); };
    });
  };
  dessiner();
} catch (e) {
  console.error(e);
  toast('Impossible de charger les partenaires : ' + e.message, 'erreur');
}
