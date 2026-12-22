// Page de connexion / inscription.
import { getApi } from './api.js?v=114';
import { esc, action, toast, bandeauDemo, completerPied, champsPseudoHtml, brancherPseudo, lienDiscord } from './ui.js?v=114';
import { erreurMotDePasse, brancherIndicateurMdp } from './motdepasse.js?v=114';
import { brancherAntiRobot } from './antirobot.js?v=114';

const api = await getApi();
bandeauDemo(api);
completerPied(api);

const formC = document.getElementById('form-connexion');
const formI = document.getElementById('form-inscription');
const formN = document.getElementById('form-nouveau');
const formCode = document.getElementById('form-code');
document.getElementById('i-pseudo').innerHTML = champsPseudoHtml();
const pseudoAffiche = brancherPseudo(formI);
// anti-robots (si activé dans la configuration) : un jeton par envoi
const jetonConnexion = brancherAntiRobot(formC);
const jetonInscription = brancherAntiRobot(formI);

// Bêta (version de test) : un code est demandé pour créer un compte
const reglages = await api.getReglages().catch(() => ({}));
if (reglages.beta) {
  const discord = lienDiscord(reglages);
  const bloc = document.createElement('div');
  bloc.className = 'panneau';
  bloc.innerHTML = `<p class="encart encart-attention">Site de <strong>bêta-test</strong> : comptes et GN seront effacés après la bêta. N'entrez pas de vraies infos de santé ni de vrai contact d'urgence.</p>
    <div class="champ"><label for="i-code-beta">Code bêta</label><input id="i-code-beta" name="code_beta" maxlength="40" autocomplete="off" required>
    <small class="aide">Donné par l'équipe de ForgeRôle${discord ? ` (<a href="${esc(discord)}" target="_blank" rel="noopener">Discord de la bêta</a>)` : ''}.</small></div>`;
  formI.prepend(bloc);
}

// Double authentification : après le mot de passe, le code de l'application
function demanderCode() {
  formC.hidden = true;
  formI.hidden = true;
  document.querySelector('.onglets').hidden = true;
  formCode.hidden = false;
  formCode.code.focus();
}
const codeRequis = async () => {
  const m = await api.mfaEtat().catch(() => null);
  return !!m && m.requis === 'aal2' && m.actuel !== 'aal2';
};
const onglets = document.querySelectorAll('[data-onglet]');
brancherIndicateurMdp(formI.password);
brancherIndicateurMdp(formN.password);

function montrer(nom) {
  onglets.forEach((o) => o.classList.toggle('actif', o.dataset.onglet === nom));
  formC.hidden = nom !== 'connexion';
  formI.hidden = nom !== 'inscription';
}
onglets.forEach((o) => { o.onclick = () => montrer(o.dataset.onglet); });

const params = new URLSearchParams(location.search);
// page où revenir après la connexion (seulement dans l'espace, jamais vers un autre site) ;
// par défaut « Mon profil », dans l'espace ForgeRôle (hors de tout GN)
const demande = params.get('retour') || '';
// on ne garde que la partie après « ? » ou « # » : impossible de partir vers une autre adresse
const retour = demande.startsWith('#') ? `espace.html#${demande.slice(1)}`
  : demande.startsWith('?') ? `espace.html?${demande.slice(1)}` : 'espace.html#profil';
if (params.has('nouveau')) {
  formC.hidden = true;
  document.querySelector('.onglets').hidden = true;
  // lien reçu par e-mail expiré ou déjà utilisé : pas de session, le nouveau mot de passe serait refusé
  // Compte à double authentification : Supabase veut le code avant de changer le mot de passe.
  if (!(await api.getSession())) location.replace('connexion.html?lien-expire');
  else if (await codeRequis()) demanderCode();
  else formN.hidden = false;
} else if (await api.getSession()) {
  if (await codeRequis()) demanderCode();
  else location.replace(retour);
} else if (params.has('lien-expire')) {
  const note = document.createElement('p');
  note.className = 'encart encart-attention';
  note.textContent = 'Ce lien a expiré ou a déjà servi. Saisissez votre e-mail puis cliquez sur « Mot de passe oublié » pour en recevoir un nouveau.';
  document.querySelector('.onglets').before(note);
} else if (params.has('inscription')) {
  // venu du bouton « S'inscrire à ce GN » : on propose de créer un compte
  montrer('inscription');
  const note = document.createElement('p');
  note.className = 'encart';
  note.textContent = `Pour vous inscrire à ${params.get('inscription')}, créez votre compte (ou connectez-vous si vous en avez déjà un). Votre inscription sera enregistrée juste après.`;
  document.querySelector('.onglets').before(note);
}

formC.onsubmit = (e) => {
  e.preventDefault();
  action(formC.querySelector('[type=submit]'), async () => {
    await api.signIn(formC.email.value, formC.password.value, await jetonConnexion());
    if (await codeRequis()) demanderCode();
    else location.href = retour;
  });
};

formCode.onsubmit = (e) => {
  e.preventDefault();
  action(formCode.querySelector('[type=submit]'), async () => {
    await api.mfaValiderConnexion(formCode.code.value);
    if (params.has('nouveau')) {
      formCode.hidden = true;
      formN.hidden = false;
      return;
    }
    location.href = retour;
  });
};
document.getElementById('code-annuler').onclick = async () => {
  await api.signOut();
  location.replace('connexion.html');
};

formI.onsubmit = (e) => {
  e.preventDefault();
  if (!formI.nom.value.trim() || !formI.prenom.value.trim()) {
    toast('Indiquez votre nom et votre prénom.', 'erreur');
    return;
  }
  if (!formI.cgu.checked) {
    toast('Pour créer un compte, acceptez les conditions d\'utilisation et la politique de confidentialité.', 'erreur');
    return;
  }
  const faible = erreurMotDePasse(formI.password.value);
  if (faible || formI.password.value !== formI.password2.value) {
    toast(faible || 'Les deux mots de passe ne sont pas identiques.', 'erreur');
    return;
  }
  action(formI.querySelector('[type=submit]'), async () => {
    const r = await api.signUp(formI.email.value, formI.password.value, {
      nom: formI.nom.value.trim(), prenom: formI.prenom.value.trim(), pseudo: formI.pseudo.value.trim(), afficherPseudo: pseudoAffiche(),
      lettresForge: formI.lettres_forge.checked, captchaToken: await jetonInscription(),
      ...(reglages.beta ? { codeBeta: formI.code_beta.value.trim() } : {}),
    });
    if (r.needsConfirmation) {
      formI.innerHTML = '<p class="encart">Compte créé ! Un e-mail de confirmation vient de vous être envoyé. Cliquez sur le lien qu\'il contient, puis revenez vous connecter.</p>';
    } else {
      location.href = 'espace.html#profil';
    }
  });
};

formN.onsubmit = (e) => {
  e.preventDefault();
  const faible = erreurMotDePasse(formN.password.value);
  if (faible) {
    toast(faible, 'erreur');
    return;
  }
  action(formN.querySelector('[type=submit]'), async () => {
    await api.updatePassword(formN.password.value);
    toast('Mot de passe modifié.');
    location.href = 'espace.html#profil';
  });
};

document.getElementById('mdp-oublie').onclick = (e) => {
  const email = formC.email.value.trim();
  if (!email) {
    toast('Saisissez d\'abord votre e-mail dans le champ ci-dessus.', 'erreur');
    formC.email.focus();
    return;
  }
  action(e.target, async () => api.resetPassword(email, await jetonConnexion()), 'Si un compte existe, un e-mail de réinitialisation a été envoyé.');
};

if (api.mode === 'demo') {
  const zone = document.getElementById('demo');
  zone.hidden = false;
  const box = document.getElementById('demo-comptes');
  box.innerHTML = api.comptesDemo().map((c, i) => `
    <button type="button" class="bouton bouton-secondaire" data-i="${i}">
      ${esc(c.nom || c.email)} <span class="badge ${c.rang > 0 ? 'badge-mj' : ''}">${esc(c.description || 'aucun GN')}</span>
    </button>`).join('');
  const comptes = api.comptesDemo();
  box.querySelectorAll('button').forEach((b) => {
    b.onclick = () => action(b, async () => {
      await api.signIn(comptes[b.dataset.i].email, 'demo');
      location.href = retour;
    });
  });
}

// Les boutons d'envoi restent grisés tant que ce script n'est pas prêt : un envoi trop rapide
// partait vers le serveur (erreur 405, page blanche) au lieu de passer par Supabase.
document.querySelectorAll('form [type=submit][disabled]').forEach((b) => { b.disabled = false; });
