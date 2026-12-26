// Formulaire de contact de ForgeRôle : les demandes arrivent dans la page « Demandes » du super admin.
import { getApi } from './api.js?v=124';
import { esc, bandeauDemo, action, completerPied, texteEnParagraphes } from './ui.js?v=124';
import { brancherAntiRobot } from './antirobot.js?v=124';

const api = await getApi();
bandeauDemo(api);

// Champs propres à chaque motif : [clé, libellé, type, obligatoire, aide]
const DETAILS = {
  creer_gn: [
    ['nom_gn', 'Nom du GN', 'text', true],
    ['asso', 'Association ou collectif', 'text', false],
    ['dates', 'Dates envisagées', 'text', false, 'Ex. : août 2027, un week-end'],
    ['joueurs', 'Nombre de joueurs prévu', 'number', false],
    ['lieu', 'Lieu ou région', 'text', false],
  ],
  question: [['sujet', 'Sujet', 'text', false]],
  partenariat: [
    ['structure', 'Votre structure', 'text', true],
    ['activite', 'Activité', 'select', false, '', ['Artisan', 'Costumier', 'Lieu de jeu', 'Boutique', 'Association', 'Autre']],
    ['site', 'Site web ou page', 'url', false, 'https://…'],
  ],
  technique: [
    ['sujet', 'Ce qui ne marche pas, en quelques mots', 'text', true],
    ['page', 'Sur quelle page ?', 'text', false, 'Ex. : ma fiche de perso'],
    ['appareil', 'Appareil et navigateur', 'text', false, 'Ex. : téléphone Android, Chrome'],
  ],
  suggestion: [
    ['sujet', 'Votre idée en quelques mots', 'text', true],
    ['page', 'Page ou fonction concernée', 'text', false, 'Ex. : la page Venir au GN'],
  ],
  autre: [['sujet', 'Sujet', 'text', false]],
};
const MESSAGES_AIDE = {
  creer_gn: 'Parlez-nous de votre jeu : son univers, ce dont vous avez besoin (inscriptions, fiches, PNJ…).',
  partenariat: 'Présentez votre travail et ce que vous aimeriez proposer aux joueurs et aux orgas.',
  suggestion: 'Ce qui vous manque ou vous gêne, et ce qui vous aiderait. Toutes les idées sont lues !',
  technique: 'Décrivez ce que vous faisiez et ce qui s\'est passé. Un message d\'erreur aide beaucoup.',
};

const form = document.getElementById('form-contact');
const zone = document.getElementById('ct-details');
const ouvertA = Date.now();

function dessinerDetails() {
  const motif = form.motif.value;
  zone.innerHTML = (DETAILS[motif] || []).map(([cle, libelle, type, oblig, aide, options]) => `
    <div class="champ${cle === 'sujet' ? ' pleine' : ''}"><label for="ctd-${cle}">${esc(libelle)}</label>
      ${type === 'select'
        ? `<select id="ctd-${cle}" name="d:${cle}"><option value="">—</option>${options.map((o) => `<option>${esc(o)}</option>`).join('')}</select>`
        : `<input id="ctd-${cle}" name="d:${cle}" type="${type}"${type === 'number' ? ' min="1"' : ''}${oblig ? ' required' : ''}${aide ? ` placeholder="${esc(aide)}"` : ''}>`}
    </div>`).join('');
  form.message.placeholder = MESSAGES_AIDE[motif] || '';
}
form.querySelectorAll('[name=motif]').forEach((r) => { r.onchange = dessinerDetails; });

const demande = new URLSearchParams(location.search).get('motif');
const choix = form.querySelector(`[name=motif][value="${CSS.escape(demande || '')}"]`) || form.querySelector('[name=motif][value=question]');
choix.checked = true;
dessinerDetails();

const session = await api.getSession();
if (session) {
  const lien = document.getElementById('lien-espace');
  lien.textContent = 'Mon espace';
  lien.href = 'espace.html';
  form.email.value = session.user.email || '';
  const p = session.profile;
  form.nom.value = [p.prenom, p.nom].filter(Boolean).join(' ');
  // la demande porte l'adresse et le nom du compte (la base les remet de toute façon)
  form.email.readOnly = !!form.email.value;
  form.nom.readOnly = !!form.nom.value;
}
completerPied(api);
// anti-robots (sur le vrai site) pour les visiteurs sans compte, vérifié par la fonction serveur forge-contact
const jetonAntiRobot = session ? async () => undefined : brancherAntiRobot(form);

// le bouton reste grisé tant que ce script n'est pas prêt (sinon le navigateur enverrait le formulaire lui-même)
form.querySelector('[type=submit]').disabled = false;
form.onsubmit = (e) => {
  e.preventDefault();
  if (!form.reportValidity()) return;
  // un robot remplit le champ piège ou envoie en moins de 3 secondes : on fait semblant que tout va bien
  const robot = form.site_web.value || Date.now() - ouvertA < 3000;
  const details = {};
  let sujet = null;
  for (const el of form.elements) {
    if (!el.name?.startsWith('d:') || !el.value.trim()) continue;
    const cle = el.name.slice(2);
    if (cle === 'sujet') sujet = el.value.trim();
    else details[cle] = el.value.trim();
  }
  const motif = form.motif.value;
  if (!sujet && motif === 'creer_gn') sujet = `Ouvrir « ${details.nom_gn} » sur ForgeRôle`;
  if (!sujet && motif === 'partenariat') sujet = `Partenariat : ${details.structure}`;
  action(form.querySelector('[type=submit]'), async () => {
    if (!robot) await api.envoyerDemande({ motif, nom: form.nom.value, email: form.email.value, sujet, message: form.message.value, details, jeton: await jetonAntiRobot() });
    form.hidden = true;
    const ok = document.getElementById('contact-ok');
    ok.hidden = false;
    ok.innerHTML = `<h2>Merci, c'est envoyé !</h2>
      <p>Nous avons bien reçu votre demande et nous vous répondrons à <strong>${esc(form.email.value.trim())}</strong>.</p>
      <p>${session ? 'Vous pouvez suivre l\'échange et répondre dans <a href="espace.html#mes-demandes">Mes demandes</a>.' : 'Un e-mail de confirmation vous donne un lien pour suivre l\'échange et répondre directement sur le site.'}</p>
      <p><a class="bouton bouton-secondaire" href="index.html">Retour à ForgeRôle</a></p>`;
    ok.scrollIntoView({ behavior: 'smooth', block: 'center' });
  });
};

// ---------------------------------------------------------------------
//  Suivi d'une demande (contact.html?suivi=<lien secret reçu par e-mail>)
// ---------------------------------------------------------------------
const STATUTS = { nouvelle: 'Envoyée', en_cours: 'Réponse reçue', traitee: 'Traitée', archivee: 'Close' };
async function afficherSuivi(jeton) {
  form.hidden = true;
  document.querySelector('.page-contact > .aide').hidden = true;
  const titre = document.querySelector('.page-contact h1');
  const zoneSuivi = document.createElement('section');
  zoneSuivi.className = 'carte suivi-demande';
  document.getElementById('contact-ok').before(zoneSuivi);
  let d;
  try { d = await api.demandeParJeton(jeton); } catch { d = null; }
  if (!d) {
    titre.textContent = 'Lien de suivi introuvable';
    zoneSuivi.innerHTML = '<p>Ce lien ne correspond à aucune demande. Vérifiez qu\'il est complet, ou <a href="contact.html">écrivez-nous à nouveau</a>.</p>';
    return;
  }
  const quand = (t) => new Date(t).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
  titre.textContent = d.sujet || 'Votre demande';
  zoneSuivi.innerHTML = `
    <p class="aide">Demande envoyée le ${esc(quand(d.created_at))} · <span class="badge badge-dm-${esc(d.statut)}">${esc(STATUTS[d.statut] || d.statut)}</span></p>
    <ol class="fil">
      <li class="fil-msg demandeur"><small>Vous · ${esc(quand(d.created_at))}</small>${texteEnParagraphes(d.message)}</li>
      ${d.messages.map((m) => `<li class="fil-msg ${m.de_la_forge ? 'forge' : 'demandeur'}"><small>${m.de_la_forge ? 'ForgeRôle' : 'Vous'} · ${esc(quand(m.created_at))}</small>${texteEnParagraphes(m.texte)}</li>`).join('')}
    </ol>
    <form id="form-suivi" class="formulaire">
      <div class="champ"><label for="suivi-texte">Répondre</label><textarea id="suivi-texte" name="texte" rows="4" maxlength="5000" required></textarea></div>
      <div class="actions"><button class="bouton" type="submit">Envoyer</button></div>
    </form>
    <p class="aide">Gardez l'e-mail qui contient ce lien : il permet de revenir ici. Ne le transmettez à personne.</p>`;
  const fs = document.getElementById('form-suivi');
  fs.onsubmit = (e) => {
    e.preventDefault();
    action(e.submitter, async () => { await api.repondreParJeton(jeton, fs.texte.value); await afficherSuivi(jeton); zoneSuivi.remove(); }, 'Message envoyé.');
  };
}
const jetonSuivi = new URLSearchParams(location.search).get('suivi');
if (jetonSuivi) {
  document.title = 'Suivi de ma demande · ForgeRôle';
  await afficherSuivi(jetonSuivi);
}

