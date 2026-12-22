// Page d'aide de ForgeRôle : guide par rôle, recherche, et ouverture directe sur une page
// (aide.html?page=<vue de l'espace>&role=<joueur|pnj|orga|orgaplus|bienetre|vitrine>).
import { getApi } from './api.js?v=106';
import { bandeauDemo, completerPied, lienDiscord } from './ui.js?v=106';

const ROLES = ['joueur', 'pnj', 'orga', 'orgaplus', 'bienetre', 'vitrine'];
const CLE_ROLE = 'forge.aide.role';
const guides = [...document.querySelectorAll('.aide-guide')];
const puces = [...document.querySelectorAll('.aide-roles a[data-role]')];
const params = new URLSearchParams(location.search);

let role = params.get('role');
if (!ROLES.includes(role)) {
  try { role = localStorage.getItem(CLE_ROLE); } catch { role = null; }
}
if (!ROLES.includes(role)) role = 'joueur';

function choisirRole(r, { retenir = true } = {}) {
  role = r;
  guides.forEach((g) => { g.hidden = g.dataset.guide !== r; });
  puces.forEach((p) => {
    const actif = p.dataset.role === r;
    p.classList.toggle('actif', actif);
    if (actif) p.setAttribute('aria-current', 'true'); else p.removeAttribute('aria-current');
  });
  if (retenir) { try { localStorage.setItem(CLE_ROLE, r); } catch { /* navigation privée */ } }
}

// Ouvre le guide qui contient l'élément visé, le fait défiler et le met en valeur un instant
function allerA(el) {
  if (!el) return false;
  const guide = el.closest('.aide-guide');
  if (guide) choisirRole(guide.dataset.guide, { retenir: false });
  if (el.tagName === 'DETAILS') el.open = true;
  requestAnimationFrame(() => {
    el.scrollIntoView({ block: 'start' });
    el.classList.add('aide-cible');
    setTimeout(() => el.classList.remove('aide-cible'), 2500);
  });
  return true;
}

puces.forEach((p) => {
  p.onclick = (e) => {
    e.preventDefault();
    viderRecherche();
    choisirRole(p.dataset.role);
    history.replaceState(null, '', `#guide-${p.dataset.role}`);
    allerA(document.getElementById(`guide-${p.dataset.role}`));
  };
});

// Liens internes vers un guide ou une page d'un autre guide (ex. « voir le guide de l'ORGA »)
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href^="#"]');
  if (!a || a.closest('.aide-roles')) return;
  const cible = document.getElementById(a.getAttribute('href').slice(1));
  // guide replié, ou question fermée de la FAQ
  if (cible && (cible.closest('.aide-guide')?.hidden || cible.tagName === 'DETAILS')) {
    e.preventDefault();
    history.replaceState(null, '', a.getAttribute('href'));
    allerA(cible);
  }
});

// ---------------------------------------------------------------------
//  Recherche : filtre les blocs, étapes, pages, lignes de modules et questions
// ---------------------------------------------------------------------
const sansAccents = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const champ = document.getElementById('aide-q');
const resultat = document.getElementById('aide-resultat');
const elements = [...document.querySelectorAll('.aide-bloc, .aide-etapes > li, .aide-page, .aide-modules tbody tr, .aide-faq')];
const textes = new Map(elements.map((el) => [el, sansAccents(el.textContent)]));

function viderRecherche() {
  if (!champ.value) return;
  champ.value = '';
  filtrer();
}

function filtrer() {
  const mots = sansAccents(champ.value.trim()).split(/\s+/).filter(Boolean);
  const actif = mots.length > 0;
  document.body.classList.toggle('aide-en-recherche', actif);
  let n = 0;
  elements.forEach((el) => {
    const ok = !actif || mots.every((m) => textes.get(el).includes(m));
    el.hidden = !ok;
    if (ok && actif) n += 1;
    if (el.tagName === 'DETAILS') el.open = actif && ok;
  });
  if (actif) guides.forEach((g) => { g.hidden = !g.querySelector('.aide-page:not([hidden])'); });
  else choisirRole(role, { retenir: false });
  // titres de rubrique sans résultat : masqués pendant la recherche
  document.querySelectorAll('.aide-section').forEach((s) => {
    s.hidden = actif && !s.querySelector('.aide-bloc:not([hidden]), .aide-etapes > li:not([hidden]), .aide-page:not([hidden]), .aide-modules tbody tr:not([hidden]), .aide-faq:not([hidden])') && s.id !== 'suggestion';
  });
  document.querySelectorAll('#faq > h3').forEach((h) => {
    let el = h.nextElementSibling;
    let visible = false;
    while (el && el.tagName !== 'H3') { if (el.matches('.aide-faq') && !el.hidden) visible = true; el = el.nextElementSibling; }
    h.hidden = actif && !visible;
  });
  const tableau = document.querySelector('.aide-modules');
  if (tableau) tableau.closest('.tableau-conteneur').hidden = actif && !tableau.querySelector('tbody tr:not([hidden])');
  resultat.hidden = !actif;
  resultat.innerHTML = actif
    ? (n ? `${n} résultat${n > 1 ? 's' : ''}. <button type="button" class="lien" id="aide-effacer">Effacer la recherche</button>`
      : 'Aucun résultat. Essayez un autre mot, ou <a href="contact.html?motif=question">posez votre question</a>. <button type="button" class="lien" id="aide-effacer">Effacer la recherche</button>')
    : '';
  const eff = document.getElementById('aide-effacer');
  if (eff) eff.onclick = () => { viderRecherche(); champ.focus(); };
}
let minuteur;
champ.addEventListener('input', () => { clearTimeout(minuteur); minuteur = setTimeout(filtrer, 150); });
document.getElementById('aide-form').onsubmit = (e) => { e.preventDefault(); filtrer(); };

// ---------------------------------------------------------------------
//  Au chargement : la page demandée par l'espace, ou l'ancre, ou le guide retenu
// ---------------------------------------------------------------------
choisirRole(role, { retenir: params.has('role') });
const page = (params.get('page') || '').replace(/[^a-z-]/g, '');
const suffixe = { orga: 'orga', orgaplus: 'orga', bienetre: 'bienetre' }[role];
const cibleInitiale = (page && ((suffixe && document.getElementById(`p-${page}-${suffixe}`)) || document.getElementById(`p-${page}`)))
  || (location.hash && document.getElementById(decodeURIComponent(location.hash.slice(1))))
  || (params.has('role') ? document.getElementById(`guide-${role}`) : null);
if (cibleInitiale) {
  allerA(cibleInitiale);
  if (cibleInitiale.id.startsWith('p-')) history.replaceState(null, '', `${location.pathname}#${cibleInitiale.id}`);
}

// Bouton « Mon espace » si l'on est connecté (sans bloquer la page si la base ne répond pas)
try {
  const api = await getApi();
  bandeauDemo(api);
  completerPied(api);
  // bêta (version de test) : sa rubrique, et les retours sur Discord plutôt que par le formulaire
  const reglages = await api.getReglages().catch(() => ({}));
  if (reglages.beta) {
    document.querySelectorAll('[data-beta]').forEach((el) => { el.hidden = false; });
    const discord = lienDiscord(reglages);
    if (discord) {
      document.querySelectorAll('[data-beta-discord]').forEach((a) => { a.href = discord; });
      const bouton = document.querySelector('#suggestion a[href*="suggestion"]');
      bouton.href = discord;
      bouton.textContent = 'Donner mon avis sur Discord';
    }
    if (location.hash === '#beta') allerA(document.getElementById('beta'));
  }
  const session = await api.getSession();
  if (session) {
    const lien = document.getElementById('lien-espace');
    lien.textContent = 'Mon espace';
    lien.href = 'espace.html';
  }
} catch { /* l'aide reste lisible sans connexion */ }
