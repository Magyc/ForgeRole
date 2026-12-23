// Retour de Discord (discord.html?code=…&state=…) : termine la liaison d'un compte Discord,
// du Discord d'un GN ou du serveur ForgeRôle, puis renvoie au bon endroit de l'espace.
import { getApi } from './api.js?v=116';
import { esc } from './ui.js?v=116';

const etat = document.getElementById('discord-etat');
const actions = document.getElementById('discord-actions');
const params = new URLSearchParams(location.search);
// le code ne doit pas rester dans l'adresse (historique, partage)
history.replaceState(null, '', location.pathname);

const finir = (message, lien, texte, erreur = false) => {
  etat.innerHTML = message;
  etat.className = erreur ? 'encart encart-erreur' : 'encart';
  actions.innerHTML = `<a class="bouton" href="${esc(lien)}">${esc(texte)}</a>`;
};

if (params.get('error')) {
  finir('Liaison annulée sur Discord. Rien n\'a changé.', 'espace.html', 'Retour à mon espace', true);
} else if (!params.get('code') || !params.get('state')) {
  finir('Lien incomplet. Recommencez depuis votre espace ForgeRôle.', 'espace.html', 'Retour à mon espace', true);
} else {
  try {
    const api = await getApi();
    if (!(await api.getSession?.())) throw new Error('Connectez-vous à ForgeRôle dans ce navigateur, puis recommencez.');
    const r = await api.discordRetour({ code: params.get('code'), etat: params.get('state') });
    if (r.but === 'compte') {
      finir(`Votre compte Discord <strong>${esc(r.pseudo)}</strong> est lié. Vos rôles arrivent dans la minute sur les Discord qui utilisent le bot ForgeRôle.`, 'espace.html#profil/preferences', 'Retour à mon profil');
    } else if (r.but === 'gn') {
      finir(`Le bot ForgeRôle est sur <strong>${esc(r.serveur || 'le Discord du GN')}</strong>. Choisissez maintenant ses salons dans Infos du GN.`, `espace.html?gn=${encodeURIComponent(r.slug)}#evenement/discord`, 'Régler le bot');
    } else {
      finir(`Le serveur <strong>${esc(r.serveur || 'ForgeRôle')}</strong> est connecté : salons et rôles sont créés.`, 'espace.html#site/discord', 'Retour aux réglages du site');
    }
  } catch (e) {
    finir(esc(e.message || 'La liaison a échoué.'), 'espace.html', 'Retour à mon espace', true);
  }
}
