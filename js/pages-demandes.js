// Demandes et questions : côté équipe (ForgeRôle ou orgas d'un GN) et côté demandeur.
// Chargé à la demande par espace.js, à la première ouverture d'une de ces pages.
import { esc, texteEnParagraphes, action, lireFormulaire, nomComplet } from './ui.js?v=109';

// Version du fichier : espace.js recharge la page si elle n'est pas la sienne (site mis à jour entre-temps)
export const VERSION = '?v=109';

// Fourni par espace.js au chargement. etat : ce qui change en cours de route (GN ouvert, compteurs du menu…)
let api, vue, etat, dessinerMenu, moi;
export function brancher(partage) {
  ({ api, vue, etat, dessinerMenu, moi } = partage);
}

// ---------------------------------------------------------------------
//  Demandes de contact (super admin)
// ---------------------------------------------------------------------
const MOTIFS_DEMANDE = { creer_gn: 'Ouvrir un GN', question: 'Question', partenariat: 'Partenariat', technique: 'Problème technique', suggestion: 'Suggestion', autre: 'Autre' };
const STATUTS_DEMANDE = { nouvelle: 'Nouvelle', en_cours: 'En cours', traitee: 'Traitée', archivee: 'Archivée' };
const DETAILS_DEMANDE = {
  nom_gn: 'Nom du GN', asso: 'Association', dates: 'Dates envisagées', joueurs: 'Joueurs prévus', lieu: 'Lieu',
  structure: 'Structure', activite: 'Activité', site: 'Site web', page: 'Page', appareil: 'Appareil',
  genre: 'Type de suggestion', gn: 'Dans le GN', role: 'Rôle',
};

// Demandes adressées à ForgeRôle (super admin) ou, avec gn, questions des joueurs aux orgas de ce GN
async function vueDemandes(ouverte, { gn: g = null } = {}) {
  const cleMenu = g ? 'questions-orga' : 'demandes';
  const demandes = await api.listDemandes(g ? { gn: g } : undefined);
  const nouvelles = demandes.filter((d) => d.statut === 'nouvelle').length;
  if (g) etat.nbQuestionsNouvelles = nouvelles; else etat.nbDemandesNouvelles = nouvelles;
  dessinerMenu(cleMenu);
  const recharger = (id) => vueDemandes(id, { gn: g });
  const equipe = g ? 'Les orgas' : 'ForgeRôle';
  const filtres = { statut: 'actives', motif: '' };
  vue.innerHTML = `
    <h1>${g ? 'Questions des joueurs' : 'Demandes'} <span class="compteur">${demandes.length}</span></h1>
    <p class="aide">${g
    ? 'Les questions posées par les joueurs et PNJ de ce GN depuis leur espace (« Questions aux orgas »). Votre réponse s\'affiche dans leur espace ; s\'ils répondent, la question repasse en « Nouvelle ».'
    : `Les messages envoyés depuis la page <a href="contact.html" target="_blank">Contact</a> et les demandes des personnes connectées (« Mes demandes »). Répondez ici : la réponse est gardée dans l'historique${api.mode === 'demo' ? ' (en mode réel, elle partira aussi par e-mail)' : ' et part aussi par e-mail'}.`}</p>
    <div class="filtres">
      <select id="dm-statut" aria-label="Statut"><option value="actives">Nouvelles et en cours</option>${Object.entries(STATUTS_DEMANDE).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}<option value="">Toutes</option></select>
      ${g ? '' : `<select id="dm-motif" aria-label="Motif"><option value="">Tous les motifs</option>${Object.entries(MOTIFS_DEMANDE).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select>`}
    </div>
    <div class="demandes">
      <ul class="liste-demandes" id="dm-liste"></ul>
      <div id="dm-detail" class="carte dm-detail"><p class="vide">Choisissez une demande.</p></div>
    </div>`;
  const liste = document.getElementById('dm-liste');
  const dessinerListe = () => {
    const vues = demandes.filter((d) => (filtres.statut === 'actives' ? ['nouvelle', 'en_cours'].includes(d.statut) : !filtres.statut || d.statut === filtres.statut)
      && (!filtres.motif || d.motif === filtres.motif));
    liste.innerHTML = vues.length ? vues.map((d) => `
      <li><button type="button" data-dm="${esc(d.id)}" class="${d.id === ouverte ? 'actif' : ''}${d.statut === 'nouvelle' ? ' nouvelle' : ''}">
        <span class="dm-haut"><span class="badge badge-dm-${d.statut}">${esc(STATUTS_DEMANDE[d.statut])}</span> <small>${esc(new Date(d.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }))}</small></span>
        <strong>${esc(d.sujet || MOTIFS_DEMANDE[d.motif])}</strong>
        <small>${esc(d.nom)}${g ? '' : ` · ${esc(MOTIFS_DEMANDE[d.motif])}`}${d.nb_reponses ? ` · ${d.nb_reponses} réponse(s)` : ''}</small>
      </button></li>`).join('') : '<li class="vide">Aucune demande ici.</li>';
    liste.querySelectorAll('[data-dm]').forEach((b) => { b.onclick = () => ouvrir(b.dataset.dm); });
  };
  document.getElementById('dm-statut').onchange = (e) => { filtres.statut = e.target.value; dessinerListe(); };
  const selMotif = document.getElementById('dm-motif');
  if (selMotif) selMotif.onchange = (e) => { filtres.motif = e.target.value; dessinerListe(); };

  async function ouvrir(idDemande) {
    ouverte = idDemande;
    const d = demandes.find((x) => x.id === idDemande);
    if (!d) return;
    liste.querySelectorAll('[data-dm]').forEach((b) => b.classList.toggle('actif', b.dataset.dm === idDemande));
    const messages = await api.listMessagesDemande(d.id);
    const quand = (t) => new Date(t).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
    const details = Object.entries(d.details || {}).filter(([, v]) => v);
    const zone = document.getElementById('dm-detail');
    zone.innerHTML = `
      <div class="dm-entete">
        <div><h2>${esc(d.sujet || MOTIFS_DEMANDE[d.motif])}</h2>
        <p class="aide">${g ? '' : `${esc(MOTIFS_DEMANDE[d.motif])} · `}${esc(d.nom)} · <a href="mailto:${esc(d.email)}">${esc(d.email)}</a>${!g && d.user_id ? ' · a un compte' : ''}</p></div>
        <select id="dm-change-statut" aria-label="Statut de la demande">${Object.entries(STATUTS_DEMANDE).map(([k, l]) => `<option value="${k}"${d.statut === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>
      </div>
      ${details.length ? `<dl class="dm-infos">${details.map(([k, v]) => `<div><dt>${esc(DETAILS_DEMANDE[k] || k)}</dt><dd>${/^https?:\/\//.test(v) ? `<a href="${esc(v)}" target="_blank" rel="noopener">${esc(v)}</a>` : esc(v)}</dd></div>`).join('')}</dl>` : ''}
      ${!g && d.motif === 'creer_gn' ? (d.gn_cree
        ? `<p class="encart">GN créé à partir de cette demande : <a href="#gns/${esc(d.gn_cree)}">voir dans la gestion des GN</a>.</p>`
        : '<p><button type="button" class="bouton" id="dm-creer-gn">Créer ce GN</button> <small class="aide">Ouvre le formulaire de création prérempli (en brouillon).</small></p>') : ''}
      ${!g && d.motif === 'partenariat' ? '<p><button type="button" class="bouton bouton-secondaire" id="dm-partenaire">Créer sa vitrine</button> <small class="aide">Ouvre la fiche préremplie ; si le demandeur a un compte, il en devient gérant.</small></p>' : ''}
      <ol class="fil">
        <li class="fil-msg demandeur"><small>${esc(d.nom)} · ${esc(quand(d.created_at))}</small>${texteEnParagraphes(d.message)}</li>
        ${messages.map((m) => `<li class="fil-msg ${m.de_la_forge ? 'forge' : 'demandeur'}"><small>${esc(m.de_la_forge ? equipe : d.nom)} · ${esc(quand(m.created_at))}</small>${texteEnParagraphes(m.texte)}</li>`).join('')}
      </ol>
      <form id="dm-reponse" class="formulaire">
        <div class="champ"><label for="dm-texte">Répondre à ${esc(d.nom)}</label><textarea id="dm-texte" name="texte" rows="4" required></textarea></div>
        <div class="actions"><button class="bouton" type="submit">Envoyer la réponse</button></div>
      </form>
      <form id="dm-notes" class="formulaire">
        <div class="champ"><label for="dm-notes-texte">Notes internes <small class="aide">(jamais visibles ${g ? 'du joueur' : 'du demandeur'})</small></label><textarea id="dm-notes-texte" name="notes_internes" rows="3">${esc(d.notes_internes || '')}</textarea></div>
        <div class="actions"><button class="bouton bouton-secondaire" type="submit">Enregistrer les notes</button>
        <button type="button" class="lien lien-danger" id="dm-suppr">Supprimer la demande</button></div>
      </form>`;
    document.getElementById('dm-change-statut').onchange = (e) => action(e.target, async () => {
      await api.saveDemande(d.id, { statut: e.target.value });
      d.statut = e.target.value;
      const n = demandes.filter((x) => x.statut === 'nouvelle').length;
      if (g) etat.nbQuestionsNouvelles = n; else etat.nbDemandesNouvelles = n;
      dessinerMenu(cleMenu);
      dessinerListe();
    }, 'Statut modifié.');
    const fr = document.getElementById('dm-reponse');
    fr.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, async () => {
        await api.repondreDemande(d.id, fr.texte.value);
        await recharger(d.id);
      }, 'Réponse enregistrée.');
    };
    const fn = document.getElementById('dm-notes');
    fn.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, async () => { await api.saveDemande(d.id, { notes_internes: fn.notes_internes.value }); d.notes_internes = fn.notes_internes.value; }, 'Notes enregistrées.');
    };
    document.getElementById('dm-suppr').onclick = (e) => {
      if (!confirm(`Supprimer définitivement la demande de ${d.nom} et ses échanges ?`)) return;
      action(e.target, async () => { await api.supprimerDemande(d.id); await recharger(); }, 'Demande supprimée.');
    };
    const versPartenaire = document.getElementById('dm-partenaire');
    if (versPartenaire) {
      versPartenaire.onclick = () => {
        const det = d.details || {};
        sessionStorage.setItem('forge-partenaire-demande', JSON.stringify({
          nom: det.structure || d.nom, site_url: det.site || '', description: det.activite || '', gerant_propose: d.user_id || null,
          ...(/asso/i.test(`${det.type || ''} ${det.structure || ''}`) ? { genre: 'association', categorie: 'association' } : {}),
        }));
        location.hash = '#partenaires/nouveau';
      };
    }
    const creer = document.getElementById('dm-creer-gn');
    if (creer) {
      creer.onclick = () => {
        sessionStorage.setItem('forge-gn-demande', JSON.stringify({ id: d.id, nom: d.nom, email: d.email, details: d.details || {} }));
        location.hash = '#gns';
      };
    }
  }
  dessinerListe();
  if (ouverte) await ouvrir(ouverte);
}

// Côté demandeur : mes demandes à ForgeRôle, ou (gn) mes questions aux orgas d'un GN
const MOTIFS_TICKET = ['question', 'technique', 'suggestion', 'creer_gn', 'partenariat', 'autre'];
const STATUTS_TICKET = { nouvelle: 'Envoyée', en_cours: 'Réponse reçue', traitee: 'Traitée', archivee: 'Close' };
async function vueMesDemandes(ouverte, { gn: g = null } = {}) {
  const demandes = await api.listMesDemandes(g ? { gn: g } : undefined);
  const equipe = g ? 'Les orgas' : 'ForgeRôle';
  const recharger = (id) => vueMesDemandes(id, { gn: g });
  vue.innerHTML = `
    <h1>${g ? 'Questions aux orgas' : 'Mes demandes'}</h1>
    <p class="aide">${g
    ? `Une question sur ce GN (règles, personnage, logistique…) ? Posez-la ici : les ORGA+ de ${esc(etat.gnCourant.nom)} vous répondent dans cet espace.`
    : 'Écrivez à l\'équipe de ForgeRôle (question, souci technique, ouverture d\'un GN, partenariat…) et suivez ici ses réponses. Pour une question sur un GN, passez plutôt par « Questions aux orgas » dans l\'espace de ce GN.'}</p>
    <details class="carte" id="dm-nouvelle"${demandes.length ? '' : ' open'}>
      <summary><strong>${g ? 'Poser une question' : 'Nouvelle demande'}</strong></summary>
      <form id="form-ticket" class="formulaire">
        ${g ? '' : `<div class="champ"><label for="t-motif">Motif</label><select id="t-motif" name="motif">${MOTIFS_TICKET.map((k) => `<option value="${k}">${esc(MOTIFS_DEMANDE[k])}</option>`).join('')}</select></div>`}
        <div class="champ"><label for="t-sujet">Sujet</label><input id="t-sujet" name="sujet" maxlength="150" placeholder="En quelques mots"></div>
        <div class="champ"><label for="t-message">${g ? 'Votre question' : 'Votre message'} <span class="requis">*</span></label><textarea id="t-message" name="message" rows="5" maxlength="5000" required></textarea></div>
        <div class="actions"><button class="bouton" type="submit">Envoyer</button></div>
      </form>
    </details>
    ${demandes.length ? `<div class="demandes">
      <ul class="liste-demandes" id="dm-liste">${demandes.map((d) => `
        <li><button type="button" data-dm="${esc(d.id)}" class="${d.id === ouverte ? 'actif' : ''}">
          <span class="dm-haut"><span class="badge badge-dm-${d.statut}">${esc(STATUTS_TICKET[d.statut])}</span> <small>${esc(new Date(d.updated_at || d.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }))}</small></span>
          <strong>${esc(d.sujet || MOTIFS_DEMANDE[d.motif])}</strong>
          <small>${d.nb_reponses ? `${d.nb_reponses} message(s)` : 'Pas encore de réponse'}</small>
        </button></li>`).join('')}</ul>
      <div id="dm-detail" class="carte dm-detail"><p class="vide">Choisissez une demande pour voir les échanges.</p></div>
    </div>` : `<p class="vide">${g ? 'Vous n\'avez pas encore posé de question.' : 'Vous n\'avez encore envoyé aucune demande.'}</p>`}`;
  const form = document.getElementById('form-ticket');
  form.onsubmit = (e) => {
    e.preventDefault();
    const d = lireFormulaire(form);
    action(e.submitter, async () => {
      const id = await api.envoyerDemande({
        motif: d.motif || 'question', sujet: d.sujet, message: d.message, gn: g,
        nom: nomComplet(moi()) || moi().email, email: moi().email,
      });
      await recharger(id);
    }, g ? 'Question envoyée aux orgas.' : 'Demande envoyée à ForgeRôle.');
  };
  vue.querySelectorAll('[data-dm]').forEach((b) => { b.onclick = () => ouvrir(b.dataset.dm); });

  async function ouvrir(idDemande) {
    const d = demandes.find((x) => x.id === idDemande);
    if (!d) return;
    vue.querySelectorAll('[data-dm]').forEach((b) => b.classList.toggle('actif', b.dataset.dm === idDemande));
    const messages = await api.listMessagesDemande(d.id);
    const quand = (t) => new Date(t).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
    const zone = document.getElementById('dm-detail');
    if (!zone) return; // page quittée pendant le chargement des messages
    zone.innerHTML = `
      <div class="dm-entete"><div><h2>${esc(d.sujet || MOTIFS_DEMANDE[d.motif])}</h2>
        <p class="aide">${g ? '' : `${esc(MOTIFS_DEMANDE[d.motif])} · `}envoyée le ${esc(quand(d.created_at))}</p></div>
        <span class="badge badge-dm-${d.statut}">${esc(STATUTS_TICKET[d.statut])}</span></div>
      <ol class="fil">
        <li class="fil-msg demandeur"><small>Vous · ${esc(quand(d.created_at))}</small>${texteEnParagraphes(d.message)}</li>
        ${messages.map((m) => `<li class="fil-msg ${m.de_la_forge ? 'forge' : 'demandeur'}"><small>${esc(m.de_la_forge ? equipe : 'Vous')} · ${esc(quand(m.created_at))}</small>${texteEnParagraphes(m.texte)}</li>`).join('')}
      </ol>
      <form id="dm-relance" class="formulaire">
        <div class="champ"><label for="dm-texte">${d.statut === 'traitee' || d.statut === 'archivee' ? 'Rouvrir la demande avec un nouveau message' : 'Ajouter un message'}</label><textarea id="dm-texte" name="texte" rows="3" required></textarea></div>
        <div class="actions"><button class="bouton bouton-secondaire" type="submit">Envoyer</button></div>
      </form>`;
    const fr = document.getElementById('dm-relance');
    fr.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, async () => { await api.repondreDemande(d.id, fr.texte.value, { deLaForge: false }); await recharger(d.id); }, 'Message envoyé.');
    };
  }
  if (ouverte) await ouvrir(ouverte);
  else if (demandes.length && window.matchMedia('(min-width: 50em)').matches) await ouvrir(demandes[0].id);
}

export { vueDemandes, vueMesDemandes };
