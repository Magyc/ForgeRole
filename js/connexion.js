// Page de connexion / inscription.
import { getApi } from './api.js?v=54';
import { esc, action, toast, bandeauDemo } from './ui.js?v=54';
import { erreurMotDePasse, brancherIndicateurMdp } from './motdepasse.js?v=54';

const api = await getApi();
bandeauDemo(api);

const formC = document.getElementById('form-connexion');
const formI = document.getElementById('form-inscription');
const formN = document.getElementById('form-nouveau');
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
const retour = /^[?#]/.test(params.get('retour') || '') ? `espace.html${params.get('retour')}` : 'espace.html#profil';
if (params.has('nouveau')) {
  formC.hidden = true;
  document.querySelector('.onglets').hidden = true;
  formN.hidden = false;
} else if (await api.getSession()) {
  location.replace(retour);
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
    await api.signIn(formC.email.value, formC.password.value);
    location.href = retour;
  });
};

formI.onsubmit = (e) => {
  e.preventDefault();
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
    const r = await api.signUp(formI.email.value, formI.password.value, { lettresForge: formI.lettres_forge.checked });
    if (r.needsConfirmation) {
      formI.innerHTML = '<p class="encart">Compte créé ! Un email de confirmation vient de vous être envoyé. Cliquez sur le lien qu\'il contient, puis revenez vous connecter.</p>';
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
    toast('Saisissez d\'abord votre email dans le champ ci-dessus.', 'erreur');
    formC.email.focus();
    return;
  }
  action(e.target, () => api.resetPassword(email), 'Si un compte existe, un email de réinitialisation a été envoyé.');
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
