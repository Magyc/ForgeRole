// Page dédiée d'un partenaire ou d'une association (vitrine.html?v=adresse).
// Avec &apercu=1, ses gérants (et le super admin) voient leur brouillon avant validation.
import { getApi } from './api.js?v=102';
import {
  esc, bandeauDemo, completerPied, toast, texteEnParagraphes, datesEvenement, CATEGORIES_PARTENAIRE, encartActif,
  TYPES_EVENEMENT, trierEvenements, appliquerApparence,
} from './ui.js?v=102';

const api = await getApi();
bandeauDemo(api);
completerPied(api);
const zone = document.getElementById('vitrine');
const params = new URLSearchParams(location.search);
const slug = params.get('v') || '';
const apercu = params.get('apercu') === '1';

const STATUTS_BROUILLON = {
  brouillon: 'Brouillon pas encore soumis',
  soumis: 'Soumis, en attente de validation',
  refuse: 'Refusé : à corriger',
};

const lienExterne = (url, texte, sponsor = false) => (/^https?:\/\//.test(url || '')
  ? `<a href="${esc(url)}" target="_blank" rel="noopener${sponsor ? ' sponsored' : ''}">${texte}</a>` : '');

function evenementHtml(e) {
  return `<li class="evenement">
    <div class="evenement-date">${esc(datesEvenement(e))}</div>
    <div>
      <strong>${e.url ? lienExterne(e.url, esc(e.titre)) : esc(e.titre)}</strong>
      <span class="etiquette">${esc(TYPES_EVENEMENT[e.type] || 'Événement')}</span>
      ${e.lieu ? `<br><small class="aide">${esc(e.lieu)}</small>` : ''}
      ${e.description ? `<p>${esc(e.description)}</p>` : ''}
    </div>
  </li>`;
}

function gnHtml(g) {
  const passe = g.statut === 'archive' || (g.presence !== undefined && (g.date_fin || g.date_debut || '9') < new Date().toISOString().slice(0, 10));
  return `<li class="evenement">
    <div class="evenement-date">${esc(datesEvenement(g))}</div>
    <div>
      <strong><a href="gn.html?g=${encodeURIComponent(g.slug)}">${esc(g.nom)}</a></strong>
      ${passe ? `<span class="etiquette">${g.souvenir ? 'Page souvenir' : 'Terminé'}</span>` : ''}
      ${g.presence ? `<p>${esc(g.presence)}</p>` : ''}
      ${g.sous_titre ? `<br><small class="aide">${esc(g.sous_titre)}</small>` : ''}
      ${g.lieu ? `<br><small class="aide">${esc(g.lieu)}</small>` : ''}
    </div>
  </li>`;
}

function dessiner(v, { gns = [], brouillon = null, presences = [] } = {}) {
  const c = v.contenu || {};
  const asso = v.genre === 'association';
  const sponsor = encartActif(v);
  document.title = `${v.nom} · ForgeRôle`;
  appliquerApparence({ accent: v.accent, banniere_url: v.banniere_url });
  const { a_venir: evAVenir, passes: evPasses } = trierEvenements(c.evenements);
  const auj = new Date().toISOString().slice(0, 10);
  const gnsAVenir = gns.filter((g) => g.statut !== 'archive' && (g.date_fin || g.date_debut || '9') >= auj).reverse();
  const gnsPasses = gns.filter((g) => !gnsAVenir.includes(g));
  // GN où la vitrine est présente (module « Partenaires présents », accepté par l'orga)
  const presAVenir = presences.filter((g) => g.statut !== 'archive' && (g.date_fin || g.date_debut || '9') >= auj).reverse();
  const presPasses = presences.filter((g) => !presAVenir.includes(g));
  const infos = [
    c.zone && `<dt>Zone</dt><dd>${esc(c.zone)}</dd>`,
    v.ville && `<dt>${asso ? 'Siège' : 'Ville'}</dt><dd>${esc(v.ville)}</dd>`,
    v.site_url && `<dt>Site</dt><dd>${lienExterne(v.site_url, esc(v.site_url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')), sponsor)}</dd>`,
    c.email_contact && `<dt>Contact</dt><dd><a href="mailto:${esc(c.email_contact)}">${esc(c.email_contact)}</a></dd>`,
  ].filter(Boolean).join('');
  const boutons = [
    c.adhesion_url && lienExterne(c.adhesion_url, 'Adhérer'),
    c.don_url && lienExterne(c.don_url, 'Faire un don'),
    c.discord_url && lienExterne(c.discord_url, 'Rejoindre le Discord'),
  ].filter(Boolean).map((a) => a.replace('<a ', '<a class="bouton bouton-secondaire" ')).join(' ');

  zone.innerHTML = `
    ${brouillon ? `<p class="bandeau-apercu">Aperçu de votre brouillon : <strong>${esc(STATUTS_BROUILLON[brouillon.statut] || brouillon.statut)}</strong>. Les visiteurs voient encore la version en ligne. <a href="espace.html#ma-vitrine/${esc(v.id)}">Retour à l'édition</a></p>` : ''}
    <section class="hero hero-vitrine">
      <div class="hero-contenu vitrine-tete">
        ${v.logo_url ? `<img class="vitrine-logo" src="${esc(v.logo_url)}" alt="">` : `<span class="vitrine-logo encart-initiale" aria-hidden="true">${esc(v.nom.slice(0, 1))}</span>`}
        <div>
          <p class="surtitre">${asso ? 'Association' : esc(CATEGORIES_PARTENAIRE[v.categorie] || 'Partenaire')}</p>
          <h1>${esc(v.nom)}</h1>
          ${v.accroche ? `<p class="sous-titre">${esc(v.accroche)}</p>` : ''}
          ${boutons ? `<p class="vitrine-boutons">${boutons}</p>` : ''}
        </div>
      </div>
    </section>
    <main class="page vitrine">
      <div class="vitrine-corps">
        <div class="vitrine-principal">
          ${v.description ? `<section class="bloc"><h2>${asso ? 'L\'association' : 'Présentation'}</h2><div class="texte">${texteEnParagraphes(v.description)}</div></section>` : ''}
          ${asso ? `
          <section class="bloc" id="gn">
            <h2>Nos GN</h2>
            ${gnsAVenir.length ? `<h3>À venir</h3><ul class="liste-evenements">${gnsAVenir.map(gnHtml).join('')}</ul>` : ''}
            ${gnsPasses.length ? `<h3>Passés</h3><ul class="liste-evenements">${gnsPasses.map(gnHtml).join('')}</ul>` : ''}
            ${gns.length ? '' : '<p class="vide">Pas encore de GN sur ForgeRôle.</p>'}
          </section>` : ''}
          ${presences.length ? `
          <section class="bloc" id="sur-les-gn">
            <h2>${asso ? 'Aussi présents sur' : 'Sur les GN'}</h2>
            ${presAVenir.length ? `<ul class="liste-evenements">${presAVenir.map(gnHtml).join('')}</ul>` : ''}
            ${presPasses.length ? `<details${presAVenir.length ? '' : ' open'}><summary>GN passés (${presPasses.length})</summary><ul class="liste-evenements">${presPasses.slice(0, 20).map(gnHtml).join('')}</ul></details>` : ''}
          </section>` : ''}
          ${(c.evenements || []).length || (!asso && !presences.length) ? `
          <section class="bloc" id="evenements">
            <h2>${asso ? 'Autres rendez-vous' : 'Où nous retrouver'}</h2>
            ${evAVenir.length ? `<ul class="liste-evenements">${evAVenir.map(evenementHtml).join('')}</ul>` : '<p class="vide">Pas d\'événement annoncé pour l\'instant.</p>'}
            ${evPasses.length ? `<details><summary>Événements passés (${evPasses.length})</summary><ul class="liste-evenements">${evPasses.slice(0, 20).map(evenementHtml).join('')}</ul></details>` : ''}
          </section>` : ''}
          ${(v.photos_urls || []).length ? `
          <section class="bloc"><h2>Photos</h2>
            <div class="galerie">${v.photos_urls.map((p) => `<figure><a href="${esc(p.url)}" target="_blank" rel="noopener"><img src="${esc(p.url)}" alt="" loading="lazy"></a></figure>`).join('')}</div>
          </section>` : ''}
        </div>
        <aside class="vitrine-cote">
          ${infos ? `<section class="carte"><h2>Infos</h2><dl class="infos-vitrine">${infos}</dl></section>` : ''}
          ${(c.liens || []).length ? `<section class="carte"><h2>Liens</h2><ul class="liens-vitrine">${c.liens.map((l) => `<li>${lienExterne(l.url, esc(l.libelle || l.url))}</li>`).join('')}</ul></section>` : ''}
          ${asso && (c.bureau || []).length ? `<section class="carte"><h2>Le bureau</h2><ul class="liens-vitrine">${c.bureau.map((m) => `<li><strong>${esc(m.nom)}</strong>${m.role ? ` · ${esc(m.role)}` : ''}</li>`).join('')}</ul></section>` : ''}
          <p class="aide"><a href="partenaires.html${asso ? '#associations' : ''}">← ${asso ? 'Toutes les associations' : 'Tous les partenaires'}</a></p>
        </aside>
      </div>
    </main>`;
}

try {
  const session = await api.getSession().catch(() => null);
  if (session) {
    const a = document.getElementById('lien-espace');
    a.textContent = 'Mon espace';
    a.href = 'espace.html';
  }
  const v = slug ? await api.getVitrine(slug) : null;
  if (!v) {
    zone.innerHTML = '<main class="page"><h1>Vitrine introuvable</h1><p>Cette page n\'existe pas ou n\'est plus en ligne.</p><p><a class="bouton" href="partenaires.html">Voir les partenaires</a></p></main>';
  } else {
    const [gns, presences] = await Promise.all([
      v.genre === 'association' ? api.gnsAssociation(v.id).catch(() => []) : [],
      api.gnsDuPartenaire(v.id).catch(() => []),
    ]);
    let brouillon = null;
    if (apercu && session) brouillon = await api.getBrouillonVitrine(v.id).catch(() => null);
    if (brouillon) dessiner({ ...v, ...brouillon.donnees }, { gns, brouillon, presences });
    else dessiner(v, { gns, presences });
    // aperçu demandé sans brouillon : on prévient que c'est la version en ligne
    if (apercu && !brouillon && session) toast('Pas de brouillon en cours : voici la version en ligne.');
  }
} catch (e) {
  console.error(e);
  zone.innerHTML = `<main class="page"><div class="encart encart-erreur">Impossible de charger cette page : ${esc(e.message)}</div></main>`;
}
