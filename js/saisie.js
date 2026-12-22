// Avertit avant de perdre un texte non enregistré (changement de page, fermeture de l'onglet, changement de GN…).
// Tout est automatique : chaque champ modifié à la main est retenu, avec sa valeur d'avant, jusqu'à ce que son
// formulaire soit enregistré par action() (voir ui.js) ou que la page se redessine.
// Un formulaire à laisser de côté : lui mettre data-sans-alerte.

const QUESTION = 'Vous avez un texte non enregistré sur cette page. Continuer et le perdre ?';

// Boutons qui remplacent le contenu d'un formulaire de la même page par autre chose
const REMPLACEMENTS = [
  ['[data-modif], [data-modifier]', ['form-comp', 'form-tache', 'form-membre', 'form-groupe', 'form-lien', 'form-dotation']],
  ['[data-dm]', ['dm-reponse', 'dm-notes', 'dm-relance']],
  ['[data-sg]', ['sg-reponse', 'sg-relance']],
];
// Boutons qui quittent la page par un autre chemin qu'un lien
const SORTIES = '#deconnexion, .compte-test, [data-perso]';

const suivis = new Map(); // champ → { avant, touche, modifie, form }

const coche = (c) => c.type === 'checkbox' || c.type === 'radio';
const valeur = (c) => {
  if (coche(c)) return c.checked;
  return c.multiple && c.options ? [...c.selectedOptions].map((o) => o.value).join('\n') : c.value;
};
const parDefaut = (c) => {
  if (coche(c)) return c.type === 'checkbox' ? !c.checked : c.defaultChecked;
  if (!c.options) return c.defaultValue;
  const choisies = [...c.options].filter((o) => o.defaultSelected).map((o) => o.value);
  return c.multiple ? choisies.join('\n') : choisies[0] ?? c.options[0]?.value ?? '';
};

// Seulement les champs d'un formulaire qu'on enregistre avec un bouton, et les zones de texte isolées
function suivable(c) {
  if (!c?.matches?.('input, textarea, select') || ['search', 'password', 'file', 'hidden', 'submit', 'button'].includes(c.type)) return false;
  if (c.closest('[data-sans-alerte], [role=search]')) return false;
  const f = c.form;
  if (!f) return c.matches('textarea');
  return !f.querySelector('[type=password], [autocomplete=one-time-code]') && !!f.querySelector('[type=submit], button:not([type])');
}

// Retient la valeur d'avant la première modification (certains formulaires sont remplis par le code après leur affichage)
function retenir(c) {
  if (!suivable(c) || suivis.get(c)?.touche) return;
  suivis.set(c, { avant: valeur(c), touche: false, form: c.form });
}
function noter(c) {
  if (!suivable(c)) return;
  const s = suivis.get(c) || { avant: parDefaut(c), form: c.form };
  s.touche = true;
  s.modifie = valeur(c) !== s.avant;
  suivis.set(c, s);
}

// Champs dont la saisie serait perdue. Un champ redessiné par son propre formulaire (blocs de la charte déplacés…) compte encore.
function enAttente(garder = () => true) {
  const liste = [];
  for (const [c, s] of suivis) {
    if (!c.isConnected && !s.form?.isConnected) suivis.delete(c);
    else if (s.touche && garder(s, c) && (c.isConnected ? valeur(c) !== s.avant : s.modifie)) liste.push([c, s]);
  }
  return liste;
}
const oublier = (garder = () => true) => { for (const [c, s] of suivis) if (garder(s, c)) suivis.delete(c); };

export const saisieEnAttente = () => enAttente().length > 0;

// Demande confirmation s'il y a un texte à perdre ; vrai = on peut continuer
export function confirmerPerte(garder) {
  if (!enAttente(garder).length) return true;
  if (!confirm(QUESTION)) return false;
  oublier(garder);
  return true;
}

// ---------- Enregistrements : appelé par action() de ui.js ----------
let envoi = null; // formulaire dont l'envoi est en cours de traitement
const etiquette = (c) => c.labels?.[0]?.textContent.trim() || '';
const texte = (c) => c.matches('textarea, input') && !coche(c);

// Avant l'action : met de côté le formulaire envoyé et retient les autres textes en cours.
// Rend la fonction à appeler à la fin (réussie ou non).
export function debutEnregistrement(bouton) {
  const form = (bouton?.type === 'submit' && bouton.form) || envoi;
  const envoyes = [...suivis].filter(([c, s]) => s.touche && (form ? s.form === form : c === bouton)).map(([c, s]) => [c, s, valeur(c)]);
  envoyes.forEach(([c]) => suivis.delete(c)); // l'action peut changer de page aussitôt après avoir enregistré
  const autres = enAttente((s, c) => texte(c) && c.isConnected).map(([c, s]) => ({ c, s, v: valeur(c), id: c.id, nom: etiquette(c), page: location.hash }));
  const supprime = bouton?.matches?.('.lien-danger, .bouton-danger');
  return (reussi) => {
    for (const [c, s, v] of envoyes) {
      if (!c.isConnected) continue;
      const suivi = { ...s, avant: reussi ? v : s.avant };
      suivi.modifie = valeur(c) !== suivi.avant;
      suivi.touche = suivi.modifie;
      suivis.set(c, suivi);
    }
    if (supprime) return;
    // l'action a redessiné la page : on remet les textes en cours des autres formulaires, si leur champ est resté le même
    for (const a of autres) {
      if (a.c.isConnected || !a.id || a.page !== location.hash) continue;
      const c = document.getElementById(a.id);
      if (!c || !suivable(c) || valeur(c) !== a.s.avant || etiquette(c) !== a.nom) continue;
      c.value = a.v;
      suivis.set(c, { avant: a.s.avant, touche: true, modifie: true, form: c.form });
    }
  };
}

// ---------- Écoute de la page ----------
const refuser = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };

document.addEventListener('focusin', (e) => retenir(e.target), true);
document.addEventListener('pointerdown', (e) => retenir(e.target.closest?.('label')?.control || e.target), true);
document.addEventListener('input', (e) => noter(e.target), true);
document.addEventListener('change', (e) => {
  // menu « Changer de GN » : on demande avant, sinon le GN aurait déjà changé
  if (e.target.id === 'choix-gn' && e.target.value && !confirmerPerte()) { e.target.value = ''; refuser(e); return; }
  noter(e.target);
}, true);
document.addEventListener('reset', (e) => oublier((s) => s.form === e.target), true);
document.addEventListener('submit', (e) => { envoi = e.target; setTimeout(() => { envoi = null; }); }, true);

document.addEventListener('click', (e) => {
  const b = e.target.closest?.('a, button');
  if (!b) return;
  if (b.matches(SORTIES)) { if (!confirmerPerte()) refuser(e); return; }
  for (const [choix, forms] of REMPLACEMENTS) {
    // getAttribute : certains formulaires ont un champ nommé « id », qui masque form.id
    if (b.matches(choix) && !confirmerPerte((s) => forms.includes(s.form?.getAttribute('id')))) { refuser(e); return; }
  }
  // lien vers une autre page de l'espace
  const lien = b.getAttribute('href');
  if (lien?.startsWith('#') && lien !== (location.hash || '#') && document.getElementById('vue')
    && !e.ctrlKey && !e.metaKey && !e.shiftKey && !confirmerPerte()) refuser(e);
}, true);

// Boutons Précédent et Suivant du navigateur, dans l'espace : écouté avant le routeur, qui ne voit rien si on reste
window.addEventListener('hashchange', (e) => {
  if (!document.getElementById('vue') || confirmerPerte()) return;
  history.pushState(null, '', e.oldURL);
  e.stopImmediatePropagation();
}, true);

// Fermeture de l'onglet, rechargement, lien vers une autre page du site : message du navigateur
window.addEventListener('beforeunload', (e) => { if (saisieEnAttente()) e.preventDefault(); });

// Touche Échap dans une fenêtre de dialogue
document.addEventListener('cancel', (e) => {
  if (e.target.matches?.('dialog') && !confirmerPerte((s, c) => e.target.contains(c))) e.preventDefault();
}, true);
