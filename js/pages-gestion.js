// Pages orga : annonces, documents, compétences, tâches, infos du GN, modèles de fiches, équipe et journal.
// Chargé à la demande par espace.js, à la première ouverture d'une de ces pages.
import {
  esc, fmtDateCourte, toast, action, lireFormulaire, fmtDateHeure, nomComplet, boutonsFichierHtml, brancherBoutonsFichier, modulesActifs,
  redimensionnerImage, AMBIANCES, choixThemeHtml, nomPublic, MODULES_A_COCHER, FORMULES, modulesDeFormule, champsFiche, TYPES_CHAMP, champsFichePnj, CHAMPS_DEFAUT, CHAMPS_PNJ_DEFAUT, CHAMPS_RETOUR_DEFAUT,
  champsRetour, badgeRole, carteMembreHtml, estOrgaRole, prixDeBase, euros,
} from './ui.js?v=122';
import { champCibleHtml, brancherCible, lireCible, cibleHtml, ciblePour } from './groupes.js?v=122';

// Version du fichier : espace.js recharge la page si elle n'est pas la sienne (site mis à jour entre-temps)
export const VERSION = '?v=122';

// Fourni par espace.js au chargement. etat : ce qui change en cours de route (GN ouvert, compteurs du menu…)
let
  api, vue, etat, aDroit, groupesDuGn, brancherSuppressions, listeAnnoncesHtml, moi, mod, estSuperAdmin, dessinerMenu, ongletsHtml, brancherOnglets,
  dessinerEntete, quitterEspaceGn, estMjPlus, chargerReglesCompetences, VERIFICATIONS, tachesDuGn, verificationsDuGn, tacheFaite, echeanceHtml,
  chargerTout;
export function brancher(partage) {
  ({
    api, vue, etat, aDroit, groupesDuGn, brancherSuppressions, listeAnnoncesHtml, moi, mod, estSuperAdmin, dessinerMenu, ongletsHtml,
    brancherOnglets, dessinerEntete, quitterEspaceGn, estMjPlus, chargerReglesCompetences, VERIFICATIONS, tachesDuGn, verificationsDuGn, tacheFaite,
    echeanceHtml, chargerTout,
  } = partage);
}

// Responsabilités qu'un ORGA+ peut confier à un ORGA (les ORGA+ les ont toutes)
// [clé, titre de colonne, ce que ça permet, module concerné]
const DROITS_ORGA = [
  ['tous_joueurs', 'Tous les joueurs', 'voir tous les joueurs et PNJ, pas seulement ceux dont il est référent'],
  ['inscriptions', 'Inscriptions', 'coordonnées, infos perso, validation, liste d\'attente, documents reçus'],
  ['annonces', 'Annonces', 'publier les annonces et envoyer les e-mails du GN'],
  ['questions', 'Questions', 'répondre aux questions des joueurs et écrire la FAQ'],
  ['suppression', 'Supprimer', 'supprimer des BG, des documents publics et des documents internes'],
  ['regles', 'Compétences', 'gérer les archétypes et les compétences', 'competences'],
  ['groupes', 'Groupes', 'créer les groupes et factions, y placer joueurs et PNJ', 'groupes'],
  ['paiements', 'Paiements', 'suivre les paiements et importer la billetterie', 'paiements'],
  ['dotations', 'Matériel', 'décider ce que reçoit chacun (tout ORGA peut cocher le matériel remis)', 'dotations'],
  ['formulaires', 'Formulaires', 'les écrire, les envoyer et lire les réponses', 'formulaires'],
];

const CIBLES_LETTRE_GN = { tous: 'tous les inscrits (joueurs, PNJ, liste d\'attente, orgas)', joueurs: 'les joueurs', pnj: 'les PNJ', attente: 'la liste d\'attente', orgas: 'l\'équipe orga' };
async function vueAnnonces() {
  const [annonces, lettres, groupes] = await Promise.all([api.listAnnonces(), aDroit('annonces') ? api.listLettres({ gn: etat.gnCourant.id }).catch(() => []) : [], groupesDuGn()]);
  // lettre d'une annonce ciblée : « groupes:<id>,<id>… »
  const libelleCible = (c) => (c?.startsWith('groupes:')
    ? `les groupes ${c.slice(8).split(',').map((id) => groupes.find((g) => g.id === id)?.nom || '(supprimé)').join(', ')}`
    : CIBLES_LETTRE_GN[c] || c);
  vue.innerHTML = `
    <h1>Annonces aux joueurs</h1>
    ${aDroit('annonces') ? '' : '<p class="aide">Seuls les ORGA+ (et les ORGA à qui ils l\'ont confié) peuvent publier ou supprimer une annonce.</p>'}
    <form id="form-annonce" class="formulaire carte"${aDroit('annonces') ? '' : ' hidden'}>
      <div class="champ"><label for="a-titre">Titre</label><input id="a-titre" name="titre" required></div>
      <div class="champ"><label for="a-contenu">Message</label><textarea data-md id="a-contenu" name="contenu" rows="5" required></textarea></div>
      ${champCibleHtml(groupes, 'a')}
      <div class="grille-2">
        <div class="champ"><label for="a-quand">Publier</label>
          <select id="a-quand" name="quand"><option value="">Maintenant</option><option value="plus-tard">Plus tard, à la date choisie</option></select></div>
        <div class="champ" id="a-date-champ" hidden><label for="a-date">Le</label><input id="a-date" name="publie_le" type="datetime-local">
          <small class="aide">L'annonce (et son e-mail) partent à cette heure-là, à 15 minutes près. Jusque-là, seuls les orgas la voient.</small></div>
      </div>
      <div class="champ"><label for="a-mail">Envoyer aussi par e-mail</label>
        <select id="a-mail" name="cible"></select>
        <small class="aide" id="a-mail-nb">Les personnes qui ont refusé les lettres des GN dans leur profil ne reçoivent pas l'e-mail.</small></div>
      <div class="actions"><button class="bouton" type="submit">Publier</button></div>
    </form>
    ${lettres.length ? `<details class="carte"><summary><strong>Annonces envoyées par e-mail</strong> <span class="aide">(${lettres.length})</span></summary>
      <ul class="liste-simple">${lettres.map((l) => `<li>${esc(fmtDateCourte(l.created_at))} · <strong>${esc(l.sujet)}</strong> · ${esc(libelleCible(l.cible))} · ${l.nb} e-mail(s)</li>`).join('')}</ul></details>` : ''}
    <h2>Annonces publiées</h2>
    ${listeAnnoncesHtml(annonces, aDroit('annonces'), groupes)}`;
  const form = document.getElementById('form-annonce');
  const nbMail = document.getElementById('a-mail-nb');
  const aideMail = nbMail.textContent;
  // destinataires de l'e-mail : ceux de l'annonce (tout le GN, ou les membres des groupes choisis)
  const cibleMail = () => (form.cible.value === 'groupes' ? `groupes:${(lireCible(form, 'a') || []).join(',')}` : form.cible.value);
  const majNbMail = async () => {
    const c = cibleMail();
    if (!c || c === 'groupes:') { nbMail.textContent = aideMail; return; }
    const n = await api.nbDestinatairesLettre({ gn: etat.gnCourant.id, cible: c }).catch(() => null);
    nbMail.textContent = n == null ? aideMail : `${n} personne(s) recevront l'e-mail. ${aideMail}`;
  };
  const optionsMail = (pourGroupes) => {
    form.cible.innerHTML = `<option value="">Non, seulement dans l'espace du GN</option>${pourGroupes
      ? '<option value="groupes">Oui : les membres des groupes choisis</option>'
      : Object.entries(CIBLES_LETTRE_GN).map(([k, l]) => `<option value="${k}">Oui : ${esc(l)}</option>`).join('')}`;
  };
  optionsMail(false);
  brancherCible(form, 'a', (c) => {
    const avant = form.cible.value;
    optionsMail(!!c);
    if (avant && [...form.cible.options].some((o) => o.value === avant)) form.cible.value = avant;
    majNbMail();
  });
  form.cible.onchange = majNbMail;
  // lot X : annonce programmée
  const champDate = document.getElementById('a-date-champ');
  form.quand.onchange = () => {
    champDate.hidden = !form.quand.value;
    form.publie_le.required = !!form.quand.value;
    if (form.quand.value && !form.publie_le.value) {
      const demain = new Date(Date.now() + 86400000);
      demain.setHours(9, 0, 0, 0);
      form.publie_le.value = new Date(demain - demain.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    }
    form.querySelector('[type=submit]').textContent = form.quand.value ? 'Programmer' : 'Publier';
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const { titre, contenu } = lireFormulaire(form);
    const plusTard = form.quand.value ? new Date(form.publie_le.value) : null;
    if (plusTard && (Number.isNaN(plusTard.getTime()) || plusTard <= new Date())) { toast('Choisissez une date et une heure à venir.', 'erreur'); return; }
    const groupesVises = lireCible(form, 'a');
    if (groupesVises && !groupesVises.length) { toast('Cochez au moins un groupe, ou choisissez « Tout le GN ».', 'erreur'); return; }
    const cible = cibleMail();
    if (cible && !plusTard && !confirm('Publier cette annonce et l\'envoyer aussi par e-mail ? Un e-mail envoyé ne peut pas être rattrapé.')) return;
    action(e.submitter, async () => {
      if (plusTard) {
        await api.createAnnonce({ titre, contenu, cible_groupes: groupesVises, publie_le: plusTard.toISOString(), email_cible: cible || null });
        toast(`Annonce programmée pour le ${fmtDateHeure(plusTard.toISOString())}${cible ? ', avec son e-mail' : ''}.`);
        await vueAnnonces();
        return;
      }
      await api.createAnnonce({ titre, contenu, cible_groupes: groupesVises });
      if (cible) {
        const n = await api.envoyerLettre({ gn: etat.gnCourant.id, cible, sujet: titre, corps: contenu });
        toast(`Annonce publiée et envoyée à ${n} personne(s).`);
      } else toast('Annonce publiée.');
      await vueAnnonces();
    });
  };
  brancherSuppressions(vue, '[data-suppr]', {
    trouver: (id) => id, question: (id) => (annonces.find((a) => a.id === id && (a.publie_le || '') > new Date().toISOString()) ? 'Annuler cette annonce programmée ? Elle ne sera pas publiée.' : 'Supprimer cette annonce ?'),
    supprimer: api.deleteAnnonce, recharger: vueAnnonces, message: 'Annonce supprimée.',
  });
}

const CATEGORIES_MJ = ['BG joueurs', 'Lore', 'Logistique', 'Scénario', 'Règles', 'Autre'];

async function vueFichiersMj(categorieChoisie) {
  const fichiers = await api.listMjFichiers();
  const cat = categorieChoisie && CATEGORIES_MJ.includes(categorieChoisie) ? categorieChoisie : null;
  const liste = cat ? fichiers.filter((f) => f.categorie === cat) : fichiers;
  vue.innerHTML = `
    <h1>Documents internes</h1>
    <p class="aide">Vos documents de travail (lore, logistique, BG en cours…). Seuls les ORGA y ont accès.</p>
    <div class="filtres">
      <a href="#fichiers-mj" class="${!cat ? 'actif' : ''}">Tout (${fichiers.length})</a>
      ${CATEGORIES_MJ.map((c) => `<a href="#fichiers-mj/${encodeURIComponent(c)}" class="${cat === c ? 'actif' : ''}">${esc(c)} (${fichiers.filter((f) => f.categorie === c).length})</a>`).join('')}
    </div>
    <ul class="liste-fichiers">${liste.length ? liste.map((f, i) => `
      <li><div><strong>${esc(f.titre)}</strong> <span class="badge">${esc(f.categorie)}</span>
        ${f.description ? `<p>${esc(f.description)}</p>` : ''}
        <p class="aide">${esc(f.nom)} · ${esc(fmtDateCourte(f.created_at))}${f.auteur ? ' · ' + esc(f.auteur) : ''}</p></div>
      ${boutonsFichierHtml(i, f.nom, { supprimer: aDroit('suppression') })}</li>`).join('') : '<li class="vide">Aucun document ici.</li>'}</ul>
    <form id="form-mj" class="formulaire grille carte">
      <h2 class="pleine">Ajouter un document</h2>
      <div class="champ"><label for="m-titre">Titre</label><input id="m-titre" name="titre" required></div>
      <div class="champ"><label for="m-cat">Catégorie</label><select id="m-cat" name="categorie">${CATEGORIES_MJ.map((c) => `<option${c === cat ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
      <div class="champ pleine"><label for="m-desc">Description (facultatif)</label><input id="m-desc" name="description"></div>
      <div class="champ pleine"><label for="m-fichier">Fichier</label><input id="m-fichier" name="fichier" type="file" required></div>
      <div class="actions pleine"><button class="bouton" type="submit">Ajouter</button></div>
    </form>`;
  const form = document.getElementById('form-mj');
  form.onsubmit = (e) => {
    e.preventDefault();
    action(e.submitter, async () => {
      await api.uploadMjFichier({ ...lireFormulaire(form), auteur: nomComplet(moi()), file: form.fichier.files[0] });
      await vueFichiersMj(cat);
    }, 'Document ajouté.');
  };
  brancherBoutonsFichier(vue, liste, api.mjFichierUrl);
  brancherSuppressions(vue, '[data-suppr]', {
    trouver: (i) => liste[i], question: (item) => `Supprimer « ${item.titre} » ?`,
    supprimer: api.deleteMjFichier, recharger: () => vueFichiersMj(cat), message: 'Document supprimé.',
  });
}

async function vueDocuments() {
  const [docs, groupes] = await Promise.all([api.listDocuments(), groupesDuGn()]);
  vue.innerHTML = `
    <h1>Documents publics</h1>
    <p class="aide">Ces documents sont visibles par tout le monde sur la page publique du GN (règles, guide du joueur…).${groupes.length ? ' Un document réservé à des groupes ou factions n\'est pas public : seuls leurs membres (dans « Mes groupes ») et l\'équipe orga le voient.' : ''}</p>
    <ul class="liste-fichiers">${docs.length ? docs.map((d, i) => `
      <li><div><strong>${esc(d.titre)}</strong> ${cibleHtml(d, groupes)}${d.description ? `<p>${esc(d.description)}</p>` : ''}<p class="aide">${esc(d.nom)}</p></div>
      ${boutonsFichierHtml(i, d.nom, { supprimer: aDroit('suppression') })}</li>`).join('') : '<li class="vide">Aucun document.</li>'}</ul>
    <form id="form-doc" class="formulaire grille carte">
      <h2 class="pleine">Publier un document</h2>
      <div class="champ"><label for="d-titre">Titre</label><input id="d-titre" name="titre" required></div>
      <div class="champ"><label for="d-desc">Description (facultatif)</label><input id="d-desc" name="description"></div>
      <div class="champ pleine"><label for="d-fichier">Fichier</label><input id="d-fichier" name="fichier" type="file" required></div>
      ${champCibleHtml(groupes, 'd')}
      <div class="actions pleine"><button class="bouton" type="submit">Publier</button></div>
    </form>`;
  const form = document.getElementById('form-doc');
  brancherCible(form, 'd');
  form.onsubmit = (e) => {
    e.preventDefault();
    const cible = lireCible(form, 'd');
    if (cible && !cible.length) { toast('Cochez au moins un groupe, ou choisissez « Tout le GN ».', 'erreur'); return; }
    const { titre, description } = lireFormulaire(form);
    action(e.submitter, async () => {
      await api.uploadDocument({ titre, description, file: form.fichier.files[0], cible_groupes: cible });
      await vueDocuments();
    }, 'Document publié.');
  };
  brancherBoutonsFichier(vue, docs, api.documentUrl);
  brancherSuppressions(vue, '[data-suppr]', {
    trouver: (i) => docs[i], question: (item) => `Supprimer « ${item.titre} »${item.cible_groupes ? '' : ' du site'} ?`,
    supprimer: api.deleteDocument, recharger: vueDocuments, message: 'Document supprimé.',
  });
}

// Réglages du bot Discord d'un GN (ORGA+) : connexion du serveur, salons, rôles par groupe, mentions
async function dessinerBotDiscord(discord, ev) {
  const zone = document.getElementById('zone-bot-discord');
  if (!zone) return;
  const actif = modulesActifs(ev).discord;
  if (!discord?.guild_id) {
    zone.innerHTML = `
      <p>Le bot donne tout seul les rôles <strong>Joueur</strong>, <strong>PNJ</strong> et <strong>Orga</strong> (et un rôle par groupe ou faction si vous le voulez) aux inscrits qui ont lié leur compte Discord, relaie vos annonces et rappelle les tâches 3 jours avant l'échéance. Il ne lit jamais les messages.</p>
      <p class="aide">Il faut être administrateur (ou « Gérer le serveur ») du Discord du GN. Une fois le serveur connecté, le bot se met au travail.</p>
      <p><button type="button" class="bouton" id="bot-connecter">Connecter le Discord du GN</button></p>`;
    document.getElementById('bot-connecter').onclick = (e) => action(e.target, async () => { location.href = await api.discordLien('gn', ev.id); });
    return;
  }
  const groupes = mod('groupes') ? await api.listGroupes().catch(() => []) : [];
  let salons = [];
  let absent = false;
  try { ({ salons = [], absent = false } = await api.discordSalons(ev.id)); } catch (e) { absent = true; }
  if (!zone.isConnected) return; // page quittée pendant le chargement
  const options = (choisi) => `<option value="">— aucun</option>${salons.map((s) => `<option value="${esc(s.id)}"${s.id === choisi ? ' selected' : ''}>#${esc(s.nom)}${s.categorie ? ` (${esc(s.categorie)})` : ''}</option>`).join('')}`;
  zone.innerHTML = `
    ${actif ? '' : '<p class="encart encart-attention">Le bot est en pause : il ne fait rien pour ce GN. <button type="button" class="bouton bouton-petit" data-pause-bot="0">Le remettre au travail</button></p>'}
    ${absent ? '<p class="encart encart-erreur">Le bot n\'a plus accès à ce serveur (il en a été retiré ?). Reconnectez-le.</p>' : ''}
    <p>Serveur connecté : <strong>${esc(discord.guild_nom || discord.guild_id)}</strong>${discord.relie_le ? ` <span class="aide">depuis le ${esc(fmtDateCourte(discord.relie_le))}</span>` : ''}</p>
    <form id="form-bot" class="formulaire grille">
      <div class="champ"><label for="bot-annonces">Salon des annonces</label><select id="bot-annonces" name="salon_annonces">${options(discord.salon_annonces)}</select>
        <small>Chaque annonce pour tout le GN y est postée à son heure de publication (pas celles réservées à des groupes).</small></div>
      <div class="champ"><label for="bot-rappels">Salon des rappels</label><select id="bot-rappels" name="salon_rappels">${options(discord.salon_rappels)}</select>
        <small>Chaque matin, les tâches dont l'échéance est dans 3 jours.</small></div>
      <div class="champ"><label for="bot-accueil">Salon d'accueil</label><select id="bot-accueil" name="salon_accueil">${options(discord.salon_accueil)}</select>
        <small>Le bot y poste un message avec le bouton « Recevoir mes rôles » (les nouveaux arrivants cliquent dessus).</small></div>
      <div class="champ"><label for="bot-orga">Salon des orgas</label><select id="bot-orga" name="salon_orga">${options(discord.salon_orga)}</select>
        <small>Alertes : fiche à valider, document reçu, question d'un joueur. Choisissez un salon que seuls les orgas voient.</small></div>
      <div class="champ">
        <label class="case"><input type="checkbox" name="messages_prives"${discord.messages_prives !== false ? ' checked' : ''}> Messages privés aux joueurs</label>
        <small>Inscription validée, document demandé ou refusé (avec le motif), fiche validée, BG disponible. Seulement à ceux qui ont lié leur compte et ne les ont pas refusés dans leur profil.</small>
        <label class="case"><input type="checkbox" name="evenement"${discord.evenement !== false ? ' checked' : ''}> Événement Discord du GN</label>
        <small>Créé et tenu à jour (dates, lieu) dans l'onglet Événements du serveur, une fois le GN publié.</small>
      </div>
      <div class="champ">
        <label class="case"><input type="checkbox" name="roles_groupes"${discord.roles_groupes ? ' checked' : ''}> Un rôle par groupe ou faction</label>
        <small>Seulement les groupes non secrets. Les rôles suivent les changements de groupes.</small>
        <label class="case"><input type="checkbox" name="mentions"${discord.mentions ? ' checked' : ''}> Mentionner @Joueur et @PNJ dans les annonces et rappels</label>
      </div>
      <div class="actions pleine">
        <button class="bouton" type="submit">Enregistrer les réglages du bot</button>
        <button type="button" class="bouton bouton-secondaire" id="bot-synchro">Mettre à jour les rôles de tout le monde</button>
      </div>
    </form>
    ${groupes.length ? `<h3>Salons des groupes et factions</h3>
    <p class="aide">Un salon privé par groupe, dans une catégorie « Groupes et factions » : seuls les membres du groupe (qui ont lié leur compte Discord) et les orgas le voient. Pour un groupe secret, personne d'autre ne voit même qu'il existe. Le salon suit le groupe (membres, nom) ; s'il est supprimé, le salon est archivé, pas effacé. Rien n'est créé sans votre clic.</p>
    <ul class="liste-salons-groupes">${groupes.map((gr) => `<li><strong>${esc(gr.nom)}</strong>${gr.secret ? ' <span class="badge">secret</span>' : ''} :
      ${discord.salons_groupes?.[gr.id] ? '<span class="badge badge-valide">salon créé</span>'
        : `<button type="button" class="lien" data-salon-groupe="${esc(gr.id)}">Créer le salon</button>`}</li>`).join('')}</ul>
    ${groupes.some((gr) => !discord.salons_groupes?.[gr.id]) ? '<p><button type="button" class="bouton bouton-secondaire bouton-petit" id="bot-salons-tous">Créer les salons manquants</button></p>' : ''}` : ''}
    <p class="aide">Sur Discord, dans Paramètres du serveur > Rôles, placez le rôle du bot <strong>au-dessus</strong> des rôles Joueur, PNJ, Orga et des groupes, sinon il ne peut pas les donner. Commandes : <code>/gn</code>, <code>/places</code>, <code>/mes-taches</code>, <code>/mon-perso</code>, <code>/roles</code>.</p>
    <p>${actif ? '<button type="button" class="lien" data-pause-bot="1">Mettre le bot en pause</button> · ' : ''}<button type="button" class="lien lien-danger" id="bot-deconnecter">Déconnecter le bot de ce serveur</button></p>`;
  const f = document.getElementById('form-bot');
  f.onsubmit = (e) => {
    e.preventDefault();
    action(e.submitter, () => api.discordConfigurer({
      salon_annonces: f.salon_annonces.value, salon_rappels: f.salon_rappels.value, salon_accueil: f.salon_accueil.value,
      salon_orga: f.salon_orga.value, messages_prives: f.messages_prives.checked, evenement: f.evenement.checked,
      roles_groupes: f.roles_groupes.checked, mentions: f.mentions.checked,
    }, ev.id), 'Réglages du bot enregistrés.');
  };
  const recharger = async () => dessinerBotDiscord(await api.getDiscord(), ev);
  const pause = zone.querySelector('[data-pause-bot]');
  if (pause) {
    pause.onclick = () => {
      const marche = pause.dataset.pauseBot === '0';
      action(pause, async () => { await reglerOptions({ discord: marche }); ev.modules = etat.gnCourant.modules; await recharger(); }, marche ? 'Le bot est au travail.' : 'Bot en pause.');
    };
  }
  zone.querySelectorAll('[data-salon-groupe]').forEach((btn) => {
    btn.onclick = () => action(btn, async () => { await api.discordSalonsGroupes(btn.dataset.salonGroupe, ev.id); await recharger(); }, 'Salon créé.');
  });
  const tous = document.getElementById('bot-salons-tous');
  if (tous) tous.onclick = () => action(tous, async () => { const r = await api.discordSalonsGroupes(null, ev.id); await recharger(); toast(`${r.crees} salon(s) créé(s).`); });
  document.getElementById('bot-synchro').onclick = (e) => action(e.target, () => api.discordSynchroniser(ev.id), 'Mise à jour lancée : les rôles arrivent dans la minute.');
  document.getElementById('bot-deconnecter').onclick = (e) => {
    if (!confirm('Déconnecter le bot ? Il ne donnera plus de rôles et ne relaiera plus rien. Les rôles déjà créés restent sur Discord.')) return;
    action(e.target, async () => { await api.discordDeconnecter(ev.id); await dessinerBotDiscord(await api.getDiscord(), ev); }, 'Bot déconnecté.');
  };
}

// Change un ou plusieurs modules sans toucher aux autres
async function reglerOptions(options) {
  const modules = { ...(await api.getEvent()).modules, ...options };
  await api.saveEvent({ modules });
  etat.gnCourant = { ...etat.gnCourant, modules };
}

const accentDuTheme = (t) => (AMBIANCES[t] || AMBIANCES.sombre).accent;

async function vueEvenement() {
  const [ev, R, code, discord] = await Promise.all([api.getEvent(), api.getLogistiqueReglages(), api.getCodeInvitation().catch(() => ''), api.getDiscord().catch(() => null)]);
  vue.innerHTML = `
    <h1>Infos du GN</h1>
    <p class="aide">Ces informations s'affichent sur la page publique du GN et dans l'espace des joueurs.</p>
    ${ongletsHtml('evenement', [['presentation', 'Présentation et dates'], ['infos', 'Infos pratiques'], ['inscriptions', 'Inscriptions et tarifs'], ['apparence', 'Apparence'], ['modules', 'Modules'], ['discord', 'Discord']])}
    <form id="form-ev" class="formulaire grille carte" data-panneau="presentation inscriptions">
      <div class="panneau" data-panneau="presentation">
      <div class="champ"><label for="e-nom">Nom du GN</label><input id="e-nom" name="nom" value="${esc(ev.nom)}" required></div>
      <div class="champ"><label for="e-st">Sous-titre</label><input id="e-st" name="sous_titre" value="${esc(ev.sous_titre)}"></div>
      <div class="champ"><label for="e-deb">Date de début</label><input id="e-deb" name="date_debut" type="date" value="${esc(ev.date_debut)}"></div>
      <div class="champ"><label for="e-fin">Date de fin</label><input id="e-fin" name="date_fin" type="date" value="${esc(ev.date_fin)}"></div>
      <div class="champ"><label for="e-lieu">Lieu</label><input id="e-lieu" name="lieu" value="${esc(ev.lieu)}"></div>
      ${estSuperAdmin() ? `
      <div class="champ"><label for="e-suite">Suite de</label>
        <select id="e-suite" name="suite_de"><option value="">— aucun (nouveau jeu)</option>${etat.gns.filter((g) => g.id !== ev.id).map((g) => `<option value="${esc(g.id)}"${ev.suite_de === g.id ? ' selected' : ''}>${esc(g.nom)}</option>`).join('')}</select>
        <small>Les joueurs pourront reprendre leur perso vivant de ce GN.</small></div>
      <div class="champ"><label for="e-annees">Années écoulées en jeu depuis</label><input id="e-annees" name="annees_ecoulees" type="number" min="0" value="${esc(ev.annees_ecoulees ?? 0)}"><small>L'âge des persos repris avance d'autant.</small></div>
      ` : ''}
      <div class="champ pleine"><label for="e-pres">Présentation du jeu (page d'accueil)</label><textarea data-md id="e-pres" name="presentation" rows="8">${esc(ev.presentation)}</textarea><small>Laissez une ligne vide entre deux paragraphes. Les boutons au-dessus mettent en forme le texte (gras, listes, liens…).</small></div>
      </div>
      <div class="panneau" data-panneau="inscriptions">
      <div class="champ"><label for="e-places">Nombre de places joueurs</label><input id="e-places" name="places_max" type="number" min="1" value="${esc(ev.places_max ?? '')}" placeholder="Illimité"><label class="case"><input type="checkbox" name="option-attente"${mod('attente') ? ' checked' : ''}> Ouvrir une liste d'attente quand c'est complet</label><small>Sinon, un GN complet refuse les nouvelles inscriptions.</small></div>
      <div class="champ"><label for="e-pnj">Nombre de places PNJ</label><input id="e-pnj" name="places_pnj" type="number" min="1" value="${esc(ev.places_pnj ?? '')}" placeholder="Pas de PNJ"><small>Vide : pas d'inscription comme PNJ.</small></div>
      <div class="champ"><label for="e-age">Âge minimum</label><input id="e-age" name="age_min" type="number" min="0" max="99" value="${esc(ev.age_min ?? '')}" placeholder="Pas de limite"><small>Âge à avoir le premier jour du jeu pour s'inscrire.</small></div>
      <div class="champ"><label for="e-prix-j">Prix joueur</label><input id="e-prix-j" name="prix_joueur" value="${esc(ev.prix_joueur)}" placeholder="Ex. : 60 € (repas compris)"></div>
      <div class="champ"><label for="e-prix-p">Prix PNJ</label><input id="e-prix-p" name="prix_pnj" value="${esc(ev.prix_pnj)}" placeholder="Ex. : 25 €"></div>
      ${mod('solidaire') ? `<div class="champ"><label for="e-sol-prix">Prix de la PAF solidaire (€)</label><input id="e-sol-prix" name="solidaire_prix" type="number" min="0" step="0.01" value="${esc(ev.solidaire_prix ?? '')}" placeholder="Au cas par cas"><small>Prix joueur, affiché à l'inscription. Vide : vous proposez un tarif à chaque demande. Dans tous les cas, un orga valide.</small></div>
      <div class="champ"><label for="e-sol-places">Places en PAF solidaire</label><input id="e-sol-places" name="solidaire_places" type="number" min="0" step="1" value="${esc(ev.solidaire_places ?? '')}" placeholder="Pas de limite"><small>Une fois toutes accordées, on ne peut plus en demander.</small></div>` : ''}
      <div class="champ"><label for="e-billet">Lien de la billetterie</label><input id="e-billet" name="billetterie_url" type="url" value="${esc(ev.billetterie_url)}" placeholder="https://…"><small>HelloAsso, Weezevent… Affiché sur la page du GN.</small></div>
      <div class="champ"><label for="e-mode">Mode d'inscription</label>
        <select id="e-mode" name="inscription_mode">
          <option value="directe"${ev.inscription_mode !== 'invitation' ? ' selected' : ''}>Directe : tout le monde s'inscrit, un ORGA+ valide</option>
          <option value="invitation"${ev.inscription_mode === 'invitation' ? ' selected' : ''}>Sur invitation : il faut un code</option>
        </select></div>
      <div class="champ" id="zone-code"${ev.inscription_mode === 'invitation' ? '' : ' hidden'}><label for="e-code">Code d'invitation</label><input id="e-code" name="code" value="${esc(code)}" minlength="4" autocomplete="off"${ev.inscription_mode === 'invitation' ? ' required' : ''}><small>À donner aux personnes invitées. Visible des seuls ORGA+.</small></div>
      <div class="champ"><label for="e-valid">Validation des fiches et des BG</label>
        <select id="e-valid" name="validation_simple">
          <option value="non"${ev.validation_simple ? '' : ' selected'}>Double : le référent, puis un ORGA+</option>
          <option value="oui"${ev.validation_simple ? ' selected' : ''}>Simple : le référent ou un ORGA+ suffit</option>
        </select><small>Simple va plus vite pour une petite équipe.</small></div>
      <div class="champ pleine"><label class="case"><input type="checkbox" name="option-droit_image"${mod('droit_image') ? ' checked' : ''}> Demander le droit à l'image à l'inscription</label>
        <small>Chacun choisit ce que l'orga peut faire des photos où il apparaît (publier, garder entre participants, refuser) ; vous voyez les choix avant de publier.</small></div>
      <div class="champ pleine"><label class="case"><input type="checkbox" name="discord_recherche"${ev.discord_recherche === false ? '' : ' checked'}> Afficher dans la recherche de joueurs</label>
        <small>Tant qu'il reste des places, votre GN paraît chaque lundi dans #recherche-joueurs-pnj, sur le Discord de ForgeRôle. Jamais pour un GN sur invitation.</small></div>
      </div>
      <div class="actions pleine"><a class="bouton bouton-secondaire" href="gn.html?g=${encodeURIComponent(etat.gnCourant.slug)}" target="_blank">Voir la page du GN</a><button class="bouton" type="submit">Enregistrer</button></div>
    </form>

    <form id="form-infos" class="formulaire" data-panneau="infos">
      <section class="carte formulaire"><h2>Pour tout le monde</h2>
        <p class="aide">Sur la page publique du GN, et dans l'espace des inscrits.</p>
        <div class="champ"><label for="e-infos">Infos pratiques générales</label><textarea data-md id="e-infos" name="infos_pratiques" rows="6">${esc(ev.infos_pratiques)}</textarea></div>
      </section>
      <section class="carte formulaire"><h2>Pour les inscrits seulement</h2>
        <p class="aide">Sur leur page « <a href="#infos">Infos pratiques</a> », jamais sur la page publique.</p>
        <div class="champ"><label for="e-adresse">Adresse exacte</label><input id="e-adresse" name="adresse" value="${esc(R.adresse || '')}" placeholder="Lieu-dit, rue, code postal, ville"><small>Un lien « Voir sur la carte » est ajouté.</small></div>
        <div class="champ"><label for="e-accueil">Horaires d'accueil</label><input id="e-accueil" name="accueil" value="${esc(R.accueil || '')}" placeholder="Vendredi de 17 h à 21 h, samedi de 8 h 30 à 9 h 30"></div>
        <div class="champ"><label for="e-acces">Accès</label><textarea id="e-acces" name="acces" rows="3" placeholder="Parking, gare la plus proche, navette…">${esc(R.acces || '')}</textarea></div>
        <div class="champ"><label for="e-apporter">À apporter</label><textarea id="e-apporter" name="a_apporter" rows="4" placeholder="Duvet&#10;Lampe frontale&#10;Gourde">${esc(R.a_apporter || '')}</textarea><small>Un élément par ligne.</small></div>
      </section>
      <div class="actions"><button class="bouton" type="submit">Enregistrer</button></div>
    </form>

    <form id="form-discord" class="formulaire grille carte" data-panneau="discord">
      <h2 class="pleine">Discord du GN</h2>
      <div class="champ"><label for="d-url">Lien d'invitation</label><input id="d-url" name="url" type="url" value="${esc(discord?.url || '')}" placeholder="https://discord.gg/…"><small>Vide : pas de lien Discord. Choisissez une invitation sans date d'expiration.</small></div>
      <div class="champ"><label class="case"><input type="checkbox" name="public"${discord?.public ? ' checked' : ''}> Afficher aussi sur la page publique du GN</label>
        <small>Sinon, seuls les inscrits (joueurs, PNJ, orgas) voient le lien, dans leur espace et sur la page du GN.</small></div>
      <div class="actions pleine"><button class="bouton bouton-secondaire" type="submit">Enregistrer le lien Discord</button></div>
    </form>
    <section class="carte" id="bot-discord" data-panneau="discord">
      <h2>Bot ForgeRôle sur le Discord du GN</h2>
      <div id="zone-bot-discord"><p class="aide">Chargement…</p></div>
    </section>

    <form id="form-apparence" class="formulaire grille carte" data-panneau="apparence modules">
      <div class="panneau" data-panneau="apparence">
      <div class="champ"><label for="a-accent">Couleur principale</label>
        <div class="en-ligne"><input id="a-accent" name="accent" type="color" value="${esc(ev.accent || accentDuTheme(ev.ambiance))}">
        <button type="button" class="lien" id="a-accent-defaut">Couleur par défaut</button></div>
        <small>Boutons, liens et titres du GN.</small></div>
      ${choixThemeHtml('ambiance', ev.ambiance, { aide: 'Fond des pages du GN. Chacun les voit en mode sombre ou clair, selon son réglage.' })}
      <div class="champ"><label for="a-logo">Logo</label>
        ${ev.logo_url ? `<p class="apercu-image"><img src="${esc(ev.logo_url)}" alt="Logo actuel" class="apercu-logo"> <label><input type="checkbox" name="retirer_logo"> Retirer</label></p>` : ''}
        <input id="a-logo" name="logo" type="file" accept="image/*"><small>Affiché à côté du nom du GN. PNG transparent conseillé.</small></div>
      <div class="champ"><label for="a-ban">Bannière</label>
        ${ev.banniere_url ? `<p class="apercu-image"><img src="${esc(ev.banniere_url)}" alt="Bannière actuelle" class="apercu-banniere"> <label><input type="checkbox" name="retirer_banniere"> Retirer</label></p>` : ''}
        <input id="a-ban" name="banniere" type="file" accept="image/*"><small>Image de fond en haut de la page du GN (format paysage).</small></div>
      </div>
      <div class="champ pleine" data-panneau="modules">
        <h2>Modules</h2>
        <p class="aide">Cochez ce qui sert à votre GN. Un module décoché disparaît des menus et des pages ; ses données sont gardées.</p>
        <div class="formules" role="group" aria-label="Partir d'une formule">
          ${FORMULES.map(([k, nom, desc]) => `<button type="button" class="formule" data-formule="${k}" aria-pressed="false"><strong>${esc(nom)}</strong> <small>${esc(desc)}</small></button>`).join('')}
        </div>
        ${[...new Set(MODULES_A_COCHER.map((m) => m[4]))].map((famille) => `<fieldset class="modules"><legend>${esc(famille)}</legend>
          ${MODULES_A_COCHER.filter((m) => m[4] === famille).map(([m, nom, desc, , , detail]) => `<div class="module">
            <label><input type="checkbox" name="mod-${m}"${modulesActifs(ev)[m] ? ' checked' : ''}> <span><strong>${esc(nom)}</strong><br><small>${esc(desc)}</small></span></label>
            ${m === 'paiements' ? `<label class="module-option"><input type="checkbox" name="mod-solidaire"${modulesActifs(ev).solidaire ? ' checked' : ''}> <span>avec PAF solidaire<br><small>Un tarif plus bas pour les petits budgets, à demander à l'inscription ; ceux qui le veulent paient plus.</small></span></label>` : ''}
            <details><summary>En savoir plus</summary><p>${esc(detail)}</p></details></div>`).join('')}
        </fieldset>`).join('')}
        <p class="aide">Ailleurs : la liste d'attente et le droit à l'image se règlent dans <a href="#evenement/inscriptions">Inscriptions et tarifs</a>, le bot dans <a href="#evenement/discord">Discord</a>, la présentation de l'équipe dans <a href="#equipe/publique">Équipe orga</a>.</p>
      </div>
      <div class="actions pleine"><button class="bouton" type="submit">Enregistrer</button></div>
    </form>

    <p class="aide" data-panneau="presentation">Tout récupérer sur votre ordinateur (joueurs, fiches, documents…) : <a href="#cloture/export">export complet du GN</a>.</p>
    <details class="carte zone-danger" data-panneau="presentation">
      <summary><h2>Désactiver ce GN</h2></summary>
      <p>Le GN disparaît de ForgeRôle pour tout le monde (joueurs, PNJ et ORGA). <strong>Rien n'est effacé</strong> : seul l’admin ForgeRôle peut le réactiver ou le supprimer définitivement.</p>
      <button type="button" class="bouton bouton-danger" id="desactiver-gn">Désactiver ce GN</button>
    </details>`;
  brancherOnglets();
  dessinerBotDiscord(discord, ev);
  const fi = document.getElementById('form-infos');
  fi.onsubmit = (e) => {
    e.preventDefault();
    const { infos_pratiques, ...reserves } = lireFormulaire(fi);
    action(e.submitter, async () => {
      await api.saveEvent({ infos_pratiques });
      etat.gnCourant = { ...etat.gnCourant, infos_pratiques };
      // relus juste avant : les réglages de « Venir au GN » sont rangés au même endroit
      await api.saveLogistiqueReglages({ ...await api.getLogistiqueReglages(), ...reserves });
    }, 'Infos pratiques enregistrées.');
  };
  const fd = document.getElementById('form-discord');
  fd.onsubmit = (e) => {
    e.preventDefault();
    const url = fd.url.value.trim();
    if (url && !/^https:\/\//.test(url)) { toast('Le lien Discord doit commencer par https://', 'erreur'); return; }
    action(e.submitter, () => api.saveDiscord({ url, public: fd.public.checked }), url ? 'Lien Discord enregistré.' : 'Lien Discord retiré.');
  };
  document.getElementById('desactiver-gn').onclick = (e) => {
    if (!confirm(`Désactiver « ${ev.nom} » ? Il ne sera plus visible de personne, vous compris. Seul l’admin ForgeRôle pourra le réactiver.`)) return;
    action(e.target, async () => {
      await api.desactiverGn(ev.id, true);
      if (estSuperAdmin()) { await vueEvenement(); return; }
      quitterEspaceGn();
      etat.gns = await api.listGns();
      location.hash = '#jeux';
    }, 'GN désactivé.');
  };
  let accentDefaut = !ev.accent;
  const fa = document.getElementById('form-apparence');
  fa.accent.oninput = () => { accentDefaut = false; };
  document.getElementById('a-accent-defaut').onclick = () => { fa.accent.value = accentDuTheme(fa.ambiance.value); accentDefaut = true; };
  // sans couleur choisie, celle du thème
  fa.querySelector('.choix-themes').onchange = () => { if (accentDefaut) fa.accent.value = accentDuTheme(fa.ambiance.value); };
  // la PAF solidaire se gère dans le suivi des paiements : l'un ne va pas sans l'autre
  const modPaf = fa['mod-solidaire'], modPaie = fa['mod-paiements'];
  modPaf.onchange = () => { if (modPaf.checked) modPaie.checked = true; montrerFormule(); };
  const casesModules = MODULES_A_COCHER.map(([m]) => fa[`mod-${m}`]);
  const montrerFormule = () => fa.querySelectorAll('[data-formule]').forEach((b) => {
    const voulus = modulesDeFormule(b.dataset.formule);
    b.setAttribute('aria-pressed', String(casesModules.every((c) => c.checked === voulus[c.name.slice(4)])));
  });
  casesModules.forEach((c) => c.addEventListener('change', () => { if (!modPaie.checked) modPaf.checked = false; montrerFormule(); }));
  fa.querySelectorAll('[data-formule]').forEach((b) => {
    b.onclick = () => {
      const voulus = modulesDeFormule(b.dataset.formule);
      casesModules.forEach((c) => { c.checked = voulus[c.name.slice(4)]; });
      if (!modPaie.checked) modPaf.checked = false;
      montrerFormule();
      toast(`Formule ${b.querySelector('strong').textContent} : cliquez sur Enregistrer pour l'appliquer.`);
    };
  });
  montrerFormule();
  fa.onsubmit = (e) => {
    e.preventDefault();
    action(e.submitter, async () => {
      const images = {};
      if (fa.retirer_logo?.checked) images.logo = null;
      if (fa.retirer_banniere?.checked) images.banniere = null;
      if (fa.logo.files[0]) images.logo = await redimensionnerImage(fa.logo.files[0], 300, 'image/png');
      if (fa.banniere.files[0]) images.banniere = await redimensionnerImage(fa.banniere.files[0], 1600);
      await api.saveApparence({ accent: accentDefaut ? null : fa.accent.value, ambiance: fa.ambiance.value === 'sombre' ? null : fa.ambiance.value }, images);
      await reglerOptions(Object.fromEntries([...casesModules, modPaf].map((c) => [c.name.slice(4), c.checked])));
      // on recharge pour appliquer partout (menu, couleurs, en-tête)
      etat.gns = await api.listGns();
      etat.gnCourant = etat.gns.find((g) => g.id === etat.gnCourant.id) || etat.gnCourant;
      dessinerEntete();
      await vueEvenement();
      dessinerMenu('evenement');
    }, 'Apparence et modules enregistrés.');
  };
  const form = document.getElementById('form-ev');
  form.inscription_mode.onchange = () => {
    const invit = form.inscription_mode.value === 'invitation';
    document.getElementById('zone-code').hidden = !invit;
    form.code.required = invit;
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const d = lireFormulaire(form);
    const codeSaisi = (d.code || '').trim();
    delete d.code;
    d.discord_recherche = form.discord_recherche.checked;
    d.validation_simple = form.validation_simple.value === 'oui';
    const options = Object.fromEntries(['attente', 'droit_image'].map((m) => [m, form[`option-${m}`].checked]));
    Object.keys(options).forEach((m) => delete d[`option-${m}`]);
    d.places_max = d.places_max ? Number(d.places_max) : null;
    d.places_pnj = d.places_pnj ? Number(d.places_pnj) : null;
    d.age_min = d.age_min === '' || d.age_min == null ? null : Number(d.age_min);
    if ('annees_ecoulees' in d) d.annees_ecoulees = Number(d.annees_ecoulees || 0);
    d.billetterie_url = d.billetterie_url || null;
    if ('solidaire_prix' in d) {
      for (const k of ['solidaire_prix', 'solidaire_places']) d[k] = d[k] === '' || d[k] == null ? null : Number(d[k]);
      const base = prixDeBase(d, 'joueur');
      if (d.solidaire_prix != null && !(d.solidaire_prix < base)) {
        toast(base == null ? 'Indiquez d\'abord le prix joueur (avec un nombre) : la PAF solidaire se compare à lui.' : `La PAF solidaire doit être en dessous du prix joueur (${euros(base)}).`, 'erreur');
        return;
      }
    }
    if (d.inscription_mode === 'invitation' && codeSaisi.length < 4) {
      toast('Choisissez un code d\'invitation d\'au moins 4 caractères.', 'erreur');
      return;
    }
    if (d.date_debut && d.date_fin && d.date_fin < d.date_debut) {
      toast('La date de fin est avant la date de début.', 'erreur');
      return;
    }
    action(e.submitter, async () => {
      await api.saveEvent(d);
      if (codeSaisi !== code) await api.saveCodeInvitation(codeSaisi);
      etat.gnCourant = { ...etat.gnCourant, ...d };
      await reglerOptions(options);
      dessinerMenu('evenement');
    }, 'Infos du GN enregistrées.');
  };
}

// ---------------------------------------------------------------------
//  Compétences et archétypes (ORGA : lecture, ORGA+ : gestion)
// ---------------------------------------------------------------------
async function vueCompetences() {
  const regles = await chargerReglesCompetences();
  const { comps, archetypes, budget } = regles;
  const gere = aDroit('regles');
  const reglePoints = estMjPlus(); // le budget de points est un réglage du GN
  const groupes = [[null, 'Compétences générales'], ...archetypes.map((a) => [a.id, a.nom])];
  const optionsArch = (sel) => `<option value="">Générale (tous les archétypes)</option>${archetypes.map((a) => `<option value="${esc(a.id)}"${sel === a.id ? ' selected' : ''}>${esc(a.nom)}</option>`).join('')}`;

  vue.innerHTML = `
    <h1>Compétences</h1>
    ${gere ? '' : '<p class="aide">Seuls les ORGA+ (et les ORGA à qui ils l\'ont confié) peuvent modifier les archétypes et les compétences.</p>'}
    ${ongletsHtml('competences', [['competences', 'Compétences'], ['archetypes', 'Archétypes et points']])}

    <section class="carte" data-panneau="archetypes">
      <h2>Points de départ</h2>
      <form id="form-points" class="formulaire en-ligne">
        <label for="pts">Chaque joueur dispose de</label>
        <input id="pts" name="points_competences" type="number" min="0" max="999" value="${budget}" style="width:6rem"${reglePoints ? '' : ' disabled'}>
        <span>points pour choisir ses compétences.</span>
        ${reglePoints ? '<button class="bouton bouton-secondaire" type="submit">Enregistrer</button>' : ''}
      </form>
    </section>

    <section class="carte" data-panneau="archetypes">
      <h2>Archétypes</h2>
      <div class="archetypes">${archetypes.map((a) => `
        <form class="archetype-carte" data-arch="${esc(a.id)}">
          <input name="nom" value="${esc(a.nom)}" aria-label="Nom de l'archétype" required${gere ? '' : ' disabled'}>
          <textarea name="description" rows="2" aria-label="Description"${gere ? '' : ' disabled'}>${esc(a.description)}</textarea>
          <p class="aide">${comps.filter((c) => c.archetype_id === a.id).length} compétence(s) réservée(s)</p>
          ${gere ? `<div class="actions"><button type="button" class="lien lien-danger" data-suppr-arch>Supprimer</button><button class="bouton bouton-petit" type="submit">Enregistrer</button></div>` : ''}
        </form>`).join('') || '<p class="vide">Aucun archétype.</p>'}
      </div>
      ${gere ? `<form id="form-nouvel-arch" class="formulaire en-ligne">
        <label for="na-nom">Nouvel archétype</label>
        <input id="na-nom" name="nom" placeholder="Nom" required>
        <input name="description" placeholder="Description (facultatif)" style="flex:1;min-width:200px">
        <button class="bouton" type="submit">Créer</button>
      </form>` : ''}
    </section>

    ${gere ? `<section class="carte" id="edition-comp" data-panneau="competences">
      <h2 id="titre-form-comp">Nouvelle compétence</h2>
      <form id="form-comp" class="formulaire grille">
        <input type="hidden" name="cid">
        <div class="champ"><label for="c-nom">Nom</label><input id="c-nom" name="nom" required></div>
        <div class="champ"><label for="c-cout">Coût (points)</label><input id="c-cout" name="cout" type="number" min="0" value="1" required></div>
        <div class="champ"><label for="c-arch">Réservée à</label><select id="c-arch" name="archetype_id">${optionsArch(null)}</select></div>
        <div class="champ"><label for="c-prereq">Compétence préalable (facultatif)</label>
          <select id="c-prereq" name="prerequis_id"><option value="">— Aucune —</option>${comps.map((c) => `<option value="${esc(c.id)}">${esc(c.nom)}</option>`).join('')}</select>
          <small>Le joueur devra d'abord avoir cette compétence.</small></div>
        <div class="champ pleine"><label for="c-desc">Description</label><textarea id="c-desc" name="description" rows="2"></textarea></div>
        <div class="champ pleine"><label for="c-effet">Effet en jeu</label><textarea id="c-effet" name="effet" rows="2"></textarea></div>
        <div class="actions pleine"><button type="button" class="bouton bouton-secondaire" id="annuler-comp" hidden>Annuler</button><button class="bouton" type="submit">Enregistrer la compétence</button></div>
      </form>
    </section>` : ''}

    ${groupes.map(([aid, titre]) => {
    const liste = comps.filter((c) => (c.archetype_id || null) === aid);
    return `<section data-panneau="competences">
      <h2>${esc(titre)} <span class="compteur">${liste.length}</span></h2>
      <div class="tableau-conteneur"><table class="tableau">
        <thead><tr><th>Compétence</th><th>Coût</th><th>Description et effet</th>${gere ? '<th></th>' : ''}</tr></thead>
        <tbody>${liste.map((c) => `<tr>
          <td><strong>${esc(c.nom)}</strong></td>
          <td><span class="cout">${c.cout} pt${c.cout > 1 ? 's' : ''}</span></td>
          <td>${esc(c.description || '')}${c.effet ? `<br><small><em>Effet :</em> ${esc(c.effet)}</small>` : ''}${c.prerequis_id ? `<br><small class="competence-prereq">🔗 Nécessite : ${esc(comps.find((x) => x.id === c.prerequis_id)?.nom || '?')}</small>` : ''}</td>
          ${gere ? `<td class="actions-ligne"><button type="button" class="lien" data-modif="${esc(c.id)}">Modifier</button><button type="button" class="lien lien-danger" data-suppr-comp="${esc(c.id)}">Supprimer</button></td>` : ''}
        </tr>`).join('') || `<tr><td colspan="${gere ? 4 : 3}" class="vide">Aucune compétence.</td></tr>`}</tbody>
      </table></div>
    </section>`;
  }).join('')}`;

  brancherOnglets();
  const formPts = document.getElementById('form-points');
  if (reglePoints) {
    formPts.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, () => api.saveEvent({ points_competences: Number(formPts.points_competences.value) }), 'Points de départ enregistrés.');
    };
  }
  if (!gere) return;

  vue.querySelectorAll('[data-arch]').forEach((f) => {
    f.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, async () => { await api.saveArchetype({ id: f.dataset.arch, ...lireFormulaire(f) }); await vueCompetences(); }, 'Archétype enregistré.');
    };
    f.querySelector('[data-suppr-arch]').onclick = (e) => {
      if (!confirm(`Supprimer l'archétype « ${f.nom.value} » ? Ses compétences deviendront générales et les joueurs concernés n'auront plus d'archétype.`)) return;
      action(e.target, async () => { await api.deleteArchetype(f.dataset.arch); await vueCompetences(); }, 'Archétype supprimé.');
    };
  });

  const formArch = document.getElementById('form-nouvel-arch');
  formArch.onsubmit = (e) => {
    e.preventDefault();
    action(e.submitter, async () => { await api.saveArchetype(lireFormulaire(formArch)); await vueCompetences(); }, 'Archétype créé.');
  };

  const formComp = document.getElementById('form-comp');
  const annuler = document.getElementById('annuler-comp');
  const titreForm = document.getElementById('titre-form-comp');
  const vider = () => { formComp.reset(); formComp.cid.value = ''; titreForm.textContent = 'Nouvelle compétence'; annuler.hidden = true; };
  annuler.onclick = vider;
  formComp.onsubmit = (e) => {
    e.preventDefault();
    const d = lireFormulaire(formComp);
    d.cout = Number(d.cout || 0);
    if (d.cid) d.id = d.cid;
    delete d.cid;
    // éviter les boucles (A demande B qui demande A)
    let suivant = d.prerequis_id;
    const vus = new Set([d.id]);
    while (suivant) {
      if (vus.has(suivant)) { toast('Ce prérequis crée une boucle entre compétences.', 'erreur'); return; }
      vus.add(suivant);
      suivant = comps.find((x) => x.id === suivant)?.prerequis_id;
    }
    action(e.submitter, async () => { await api.saveCompetence(d); await vueCompetences(); }, 'Compétence enregistrée.');
  };
  vue.querySelectorAll('[data-modif]').forEach((b) => {
    b.onclick = () => {
      const c = comps.find((x) => x.id === b.dataset.modif);
      formComp.cid.value = c.id;
      formComp.nom.value = c.nom;
      formComp.cout.value = c.cout;
      formComp.archetype_id.value = c.archetype_id || '';
      formComp.prerequis_id.value = c.prerequis_id || '';
      formComp.description.value = c.description || '';
      formComp.effet.value = c.effet || '';
      titreForm.textContent = `Modifier « ${c.nom} »`;
      annuler.hidden = false;
      document.getElementById('edition-comp').scrollIntoView({ behavior: 'smooth' });
    };
  });
  vue.querySelectorAll('[data-suppr-comp]').forEach((b) => {
    b.onclick = () => {
      const c = comps.find((x) => x.id === b.dataset.supprComp);
      if (!confirm(`Supprimer la compétence « ${c.nom} » ? Elle sera retirée des fiches qui la contiennent.`)) return;
      action(b, async () => { await api.deleteCompetence(c.id); await vueCompetences(); }, 'Compétence supprimée.');
    };
  });
}

// ---------------------------------------------------------------------
//  Gestion des tâches des joueurs (ORGA+ et admin)
// ---------------------------------------------------------------------
async function vueTaches() {
  const [taches, faites, { joueurs }, groupes, appartenances] = await Promise.all([
    tachesDuGn(), api.listTachesFaites(), chargerTout(), groupesDuGn(), mod('groupes') ? api.listGroupeMembres().catch(() => []) : [],
  ]);
  const ctxDe = (j) => ({
    profil: j, perso: j.perso, nbBg: j.nbBgValides, logistique: !!j.logistique,
    faites: new Set(faites.filter((f) => f.joueur_id === j.id).map((f) => f.tache_id)),
  });
  const ctxs = joueurs.map((j) => [j, ctxDe(j)]);

  vue.innerHTML = `
    <h1>Tâches des joueurs</h1>
    <p class="aide">Ces tâches s'affichent sur l'accueil de chaque joueur, avec un compte à rebours jusqu'à l'échéance. Les tâches « automatiques » se cochent toutes seules ; les tâches « manuelles » sont cochées par le joueur.${groupes.length ? ' Une tâche réservée à des groupes ne compte que pour leurs membres.' : ''}</p>
    <div class="tableau-conteneur">
      <table class="tableau">
        <thead><tr><th>Ordre</th><th>Tâche</th><th>Échéance</th><th>Avancement</th><th></th></tr></thead>
        <tbody>${taches.map((t) => {
    const concernes = ctxs.filter(([j]) => ciblePour(t, j.id, appartenances));
    const n = concernes.length;
    const ok = concernes.filter(([, c]) => tacheFaite(t, c));
    const pas = concernes.filter(([, c]) => !tacheFaite(t, c)).map(([j]) => nomComplet(j));
    const pct = n ? Math.round((ok.length / n) * 100) : 0;
    return `<tr>
          <td>${t.ordre}</td>
          <td><strong>${esc(t.titre)}</strong>${t.description ? `<br><small>${esc(t.description)}</small>` : ''}<br><small class="aide">${esc(VERIFICATIONS[t.verification]?.[0] || '')}</small>${t.cible_groupes ? `<br>${cibleHtml(t, groupes)}` : ''}</td>
          <td>${t.echeance ? `${esc(fmtDateCourte(t.echeance + 'T12:00:00'))}<br>${echeanceHtml(t.echeance, false).split('</span>')[0]}</span>` : '<span class="vide">—</span>'}</td>
          <td><span class="barre barre-avancement"><span style="width:${pct}%"></span></span> ${ok.length}/${n}
            ${pas.length && pas.length <= 8 ? `<br><small title="Pas encore fait">Reste : ${esc(pas.join(', '))}</small>` : ''}</td>
          <td class="actions-ligne"><button type="button" class="lien" data-modif="${esc(t.id)}">Modifier</button><button type="button" class="lien lien-danger" data-suppr="${esc(t.id)}">Supprimer</button></td>
        </tr>`;
  }).join('') || '<tr><td colspan="5" class="vide">Aucune tâche.</td></tr>'}</tbody>
      </table>
    </div>

    <section class="carte" id="edition-tache">
      <h2 id="titre-form-tache">Nouvelle tâche</h2>
      <form id="form-tache" class="formulaire grille">
        <input type="hidden" name="tid">
        <div class="champ pleine"><label for="t-titre">Titre</label><input id="t-titre" name="titre" required placeholder="Ex. : Envoyer l'autorisation parentale"></div>
        <div class="champ pleine"><label for="t-desc">Description (facultatif)</label><input id="t-desc" name="description"></div>
        <div class="champ"><label for="t-verif">Comment savoir si c'est fait ?</label>
          <select id="t-verif" name="verification">${verificationsDuGn().map(([k, [l]]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></div>
        <div class="champ"><label for="t-ech">Échéance (facultatif)</label><input id="t-ech" name="echeance" type="date"></div>
        <div class="champ"><label for="t-ordre">Ordre d'affichage</label><input id="t-ordre" name="ordre" type="number" value="${(Math.max(0, ...taches.map((t) => t.ordre)) + 1)}"></div>
        ${champCibleHtml(groupes, 't')}
        <div class="actions pleine"><button type="button" class="bouton bouton-secondaire" id="annuler-tache" hidden>Annuler</button><button class="bouton" type="submit">Enregistrer la tâche</button></div>
      </form>
    </section>`;

  const form = document.getElementById('form-tache');
  const annuler = document.getElementById('annuler-tache');
  const titre = document.getElementById('titre-form-tache');
  annuler.onclick = () => vueTaches();
  brancherCible(form, 't');
  // coche « tout le GN » ou les groupes d'une tâche (formulaire de modification)
  const montrerCible = (c) => {
    const zone = form.querySelector('[data-cible="t"]');
    if (!zone) return;
    zone.querySelector(`input[name="t-pour"][value="${c ? 'groupes' : 'tous'}"]`).checked = true;
    zone.querySelectorAll('input[name="t-groupe"]').forEach((x) => { x.checked = !!c?.includes(x.value); });
    zone.querySelector('.cases-groupes').hidden = !c;
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const { tid, titre, description, verification, echeance, ordre } = lireFormulaire(form);
    const d = { titre, description, verification, echeance, ordre: Number(ordre || 0) };
    if (tid) d.id = tid;
    if (groupes.length || !tid) d.cible_groupes = lireCible(form, 't');
    if (d.cible_groupes && !d.cible_groupes.length) { toast('Cochez au moins un groupe, ou choisissez « Tout le GN ».', 'erreur'); return; }
    action(e.submitter, async () => { await api.saveTache(d); await vueTaches(); }, 'Tâche enregistrée.');
  };
  vue.querySelectorAll('[data-modif]').forEach((b) => {
    b.onclick = () => {
      const t = taches.find((x) => x.id === b.dataset.modif);
      form.tid.value = t.id;
      form.titre.value = t.titre;
      form.description.value = t.description || '';
      form.verification.value = t.verification;
      form.echeance.value = t.echeance || '';
      form.ordre.value = t.ordre;
      montrerCible(t.cible_groupes);
      titre.textContent = `Modifier « ${t.titre} »`;
      annuler.hidden = false;
      document.getElementById('edition-tache').scrollIntoView({ behavior: 'smooth' });
    };
  });
  brancherSuppressions(vue, '[data-suppr]', {
    trouver: (id) => taches.find((x) => x.id === id), question: (t) => `Supprimer la tâche « ${t.titre} » ?`,
    supprimer: (t) => api.deleteTache(t.id), recharger: vueTaches, message: 'Tâche supprimée.',
  });
}

// ---------------------------------------------------------------------
//  Champs de la fiche perso de ce GN (ORGA+)
// ---------------------------------------------------------------------
const versCle = (t) => (t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40) || 'champ';

async function vueConfigFiche(type = 'perso') {
  const pnj = type === 'pnj';
  const retour = type === 'retour';
  const colonne = pnj ? 'champs_pnj' : retour ? 'champs_retour' : 'champs_fiche';
  const defaut = pnj ? CHAMPS_PNJ_DEFAUT : retour ? CHAMPS_RETOUR_DEFAUT : CHAMPS_DEFAUT;
  let champs = (pnj ? champsFichePnj(etat.gnCourant) : retour ? champsRetour(etat.gnCourant) : champsFiche(etat.gnCourant)).map((c) => ({ ...c }));
  const ligne = (c, i) => `
    <div class="ligne-champ carte" data-i="${i}">
      <div class="formulaire grille">
        <div class="champ"><label>Intitulé <span class="requis">*</span></label><input data-k="libelle" aria-label="Intitulé" value="${esc(c.libelle)}" required></div>
        <div class="champ"><label>Type</label><select data-k="type" aria-label="Type">${Object.entries(TYPES_CHAMP).map(([k, l]) => `<option value="${k}"${(c.type || 'texte') === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
        <div class="champ"${c.type === 'choix' ? '' : ' hidden'} data-options><label>Choix possibles</label><input data-k="options" value="${esc(c.options || '')}" placeholder="Séparés par des virgules : Humain, Elfe, Nain"></div>
        <div class="champ"><label>Aide affichée sous le champ</label><input data-k="aide" aria-label="Aide affichée sous le champ" value="${esc(c.aide || '')}"></div>
      </div>
      <div class="actions-champ">
        <label class="case"><input type="checkbox" data-k="obligatoire"${c.obligatoire ? ' checked' : ''}> Obligatoire</label>
        <span>
          <button type="button" class="lien" data-monter ${i === 0 ? 'disabled' : ''} title="Monter">↑</button>
          <button type="button" class="lien" data-descendre ${i === champs.length - 1 ? 'disabled' : ''} title="Descendre">↓</button>
          <button type="button" class="lien lien-danger" data-retirer>Retirer</button>
        </span>
      </div>
    </div>`;
  const lire = () => {
    vue.querySelectorAll('.ligne-champ').forEach((el) => {
      const c = champs[el.dataset.i];
      el.querySelectorAll('[data-k]').forEach((x) => { c[x.dataset.k] = x.type === 'checkbox' ? x.checked : x.value.trim(); });
    });
  };
  const dessiner = () => {
    vue.innerHTML = `
      <h1>Modèles de fiches</h1>
      ${mod('pnj') || mod('retours') ? `<div class="onglets onglets-liens">${[['perso', 'Fiche perso', true], ['pnj', 'Fiche PNJ', mod('pnj')], ['retour', 'Questionnaire de retour', mod('retours')]]
    .filter(([, , ok]) => ok).map(([k, l]) => `<a href="#fiches/${k}"${k === type ? ' class="actif" aria-current="page"' : ''}>${l}</a>`).join('')}</div>` : ''}
      <p class="aide">${retour
    ? 'Les questions posées aux joueurs et PNJ après le jeu. La note globale sur 5 est toujours demandée ; chacun peut répondre anonymement. Les réponses en « texte long » peuvent être citées sur la page souvenir (avec l\'accord de leur auteur).'
    : pnj
    ? 'Choisissez ce que les PNJ remplissent en s\'inscrivant (disponibilités, envies de rôles, matériel…). Les ORGA peuvent compléter leur fiche.'
    : 'Choisissez les champs que les joueurs remplissent. Le nom et l\'âge du personnage sont toujours demandés ; l\'archétype et les compétences se règlent dans « Compétences ».'}
        Retirer un champ le cache seulement : ce qui a déjà été écrit est gardé.</p>
      <form id="form-fiche">
        ${champs.map(ligne).join('') || `<p class="vide">${pnj || retour ? 'Aucun champ.' : 'Aucun champ en plus du nom et de l\'âge.'}</p>`}
        <div class="actions"><button type="button" class="bouton bouton-secondaire" id="ajouter-champ">+ Ajouter un champ</button>
          <button type="button" class="bouton bouton-secondaire" id="defaut-champs">Revenir aux champs par défaut</button>
          <button class="bouton" type="submit">Enregistrer la fiche</button></div>
      </form>`;
    vue.querySelectorAll('.ligne-champ').forEach((el) => {
      const i = Number(el.dataset.i);
      el.querySelector('[data-k=type]').onchange = (e) => { el.querySelector('[data-options]').hidden = e.target.value !== 'choix'; };
      el.querySelector('[data-monter]').onclick = () => { lire(); [champs[i - 1], champs[i]] = [champs[i], champs[i - 1]]; dessiner(); };
      el.querySelector('[data-descendre]').onclick = () => { lire(); [champs[i + 1], champs[i]] = [champs[i], champs[i + 1]]; dessiner(); };
      el.querySelector('[data-retirer]').onclick = () => { lire(); champs.splice(i, 1); dessiner(); };
    });
    document.getElementById('ajouter-champ').onclick = () => { lire(); champs.push({ cle: '', libelle: '', type: 'texte' }); dessiner(); vue.querySelector('.ligne-champ:last-of-type [data-k=libelle]')?.focus(); };
    document.getElementById('defaut-champs').onclick = () => {
      if (!confirm('Revenir aux champs par défaut ?')) return;
      champs = defaut.map((c) => ({ ...c }));
      dessiner();
    };
    document.getElementById('form-fiche').onsubmit = (e) => {
      e.preventDefault();
      lire();
      // clé stable : gardée pour un champ existant, tirée de l'intitulé pour un nouveau
      // (les clés existantes sont prises d'avance : un nouveau champ du même nom, placé plus haut, ne doit pas récupérer leurs réponses)
      const prises = new Set(['nom', 'age', ...champs.map((c) => c.cle).filter(Boolean)]);
      const final = champs.map((c) => {
        let { cle } = c;
        if (!cle) {
          cle = versCle(c.libelle);
          while (prises.has(cle)) cle += '_2';
          prises.add(cle);
        }
        const r = { cle, libelle: c.libelle, type: c.type || 'texte' };
        if (r.type === 'choix') r.options = c.options || '';
        if (c.aide) r.aide = c.aide;
        if (c.obligatoire) r.obligatoire = true;
        return r;
      });
      if (final.some((c) => c.type === 'choix' && !c.options)) { toast('Indiquez les choix possibles des listes.', 'erreur'); return; }
      action(e.submitter, async () => {
        await api.saveEvent({ [colonne]: final });
        etat.gnCourant = { ...etat.gnCourant, [colonne]: final };
        champs = final.map((c) => ({ ...c }));
        dessiner();
      }, pnj ? 'Fiche PNJ enregistrée.' : retour ? 'Questionnaire enregistré.' : 'Fiche perso enregistrée.');
    };
  };
  dessiner();
}

// ---------------------------------------------------------------------
//  Journal des actions des orgas (ORGA+)
// ---------------------------------------------------------------------
const TABLES_JOURNAL = {
  participations: 'Inscription', personnages: 'Fiche perso', bg_fichiers: 'BG', secrets_mj: 'Fiche secrète ORGA', referents: 'ORGA référent',
  annonces: 'Annonce', documents: 'Document public', mj_fichiers: 'Document interne', competences: 'Compétence', archetypes: 'Archétype',
  taches: 'Tâche', equipe: 'Équipe orga', gns: 'Réglages du GN', fiches_pnj: 'Fiche PNJ',
  faq: 'FAQ', tablees: 'Groupe d\'amis', invitations_gn: 'Invitation (import)', paiements: 'Paiement', formulaires: 'Formulaire',
};
const OPERATIONS_JOURNAL = { INSERT: 'Ajout', UPDATE: 'Modification', DELETE: 'Suppression' };
const CHAMPS_JOURNAL = {
  role: 'rôle', liste_attente: 'liste d\'attente', inscription_valide_le: 'validation de l\'inscription', inscription_valide_par: null,
  remarques_gn: 'remarques', nom: 'nom', age: 'âge', sexe: 'sexe', vivant: 'vivant / mort', champs: 'champs de la fiche', competences: 'compétences',
  archetype_id: 'archétype', statut: 'statut', commentaire_mj: 'message des ORGA', valide_referent_le: 'validation référent', valide_referent_par: null,
  valide_mjplus_le: 'validation ORGA+', valide_mjplus_par: null, annees_vie: 'années de vie', traits_secrets: 'secrets', notes: 'notes',
  note_points: 'note de dépassement', titre: 'titre', contenu: 'contenu', description: 'description', effet: 'effet', cout: 'coût',
  prerequis_id: 'prérequis', echeance: 'échéance', ordre: 'ordre', verification: 'vérification', bio: 'présentation', role_orga: 'rôle dans l\'orga',
  photo_chemin: 'photo', date_debut: 'date de début', date_fin: 'date de fin', lieu: 'lieu', presentation: 'présentation', infos_pratiques: 'infos pratiques',
  places_max: 'places joueurs', places_pnj: 'places PNJ', prix_joueur: 'prix joueur', prix_pnj: 'prix PNJ', solidaire_prix: 'prix de la PAF solidaire', solidaire_places: 'places en PAF solidaire', solidaire_statut: 'PAF solidaire', montant_du: 'montant attendu', montant_paye: 'montant payé', billetterie_url: 'billetterie',
  inscription_mode: 'mode d\'inscription', age_min: 'âge minimum', discord_recherche: 'recherche de joueurs', validation_simple: 'validation simple ou double', modules: 'modules', accent: 'couleur', ambiance: 'ambiance',
  logo_chemin: 'logo', banniere_chemin: 'bannière', logo_url: 'logo', banniere_url: 'bannière', champs_fiche: 'champs de la fiche perso',
  champs_pnj: 'champs de la fiche PNJ', points_competences: 'points de compétences', desactive_le: 'désactivation', desactive_par: null,
  suite_de: 'suite de', annees_ecoulees: 'années écoulées', sous_titre: 'sous-titre', categorie: 'catégorie', auteur: 'auteur',
};

async function vueJournal() {
  const [lignes, profils] = await Promise.all([api.listJournal(), api.listProfiles()]);
  const noms = new Map(profils.map((p) => [p.id, nomComplet(p)]));
  const qui = (uid) => (uid ? noms.get(uid) || 'Admin ForgeRôle ou ancien membre' : '—');
  const champsTexte = (champs) => [...new Set((champs || []).map((c) => (c in CHAMPS_JOURNAL ? CHAMPS_JOURNAL[c] : c)).filter(Boolean))].join(', ');
  const types = [...new Set(lignes.map((l) => l.table_nom))];
  vue.innerHTML = `
    <h1>Journal <span class="compteur">${lignes.length}</span></h1>
    <p class="aide">Ce que les ORGA, les ORGA+ et l’admin ForgeRôle ont fait dans ce GN, du plus récent au plus ancien (500 dernières actions). Rempli automatiquement, il ne peut pas être modifié.</p>
    <div class="filtres">
      <select id="j-type" aria-label="Type d'action"><option value="">Tout</option>${types.map((t) => `<option value="${esc(t)}">${esc(TABLES_JOURNAL[t] || t)}</option>`).join('')}</select>
      <select id="j-auteur" aria-label="Auteur"><option value="">Tous les orgas</option>${[...new Set(lignes.map((l) => l.auteur))].map((a) => `<option value="${esc(a || '')}">${esc(qui(a))}</option>`).join('')}</select>
    </div>
    <div class="tableau-conteneur"><table class="tableau journal">
      <thead><tr><th>Quand</th><th>Qui</th><th>Action</th><th>Concerne</th><th>Détail</th></tr></thead>
      <tbody id="j-lignes"></tbody>
    </table></div>`;
  const fType = document.getElementById('j-type'), fAuteur = document.getElementById('j-auteur');
  const dessiner = () => {
    const vues = lignes.filter((l) => (!fType.value || l.table_nom === fType.value) && (!fAuteur.value || (l.auteur || '') === fAuteur.value));
    document.getElementById('j-lignes').innerHTML = vues.length ? vues.map((l) => `<tr>
      <td>${esc(new Date(l.created_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }))}</td>
      <td>${esc(qui(l.auteur))}</td>
      <td>${esc(OPERATIONS_JOURNAL[l.operation] || l.operation)} · ${esc(TABLES_JOURNAL[l.table_nom] || l.table_nom)}</td>
      <td>${l.cible ? (noms.has(l.cible) ? `<a href="#joueur/${encodeURIComponent(l.cible)}">${esc(noms.get(l.cible))}</a>` : '<small>compte supprimé</small>') : '—'}</td>
      <td><small>${esc(champsTexte(l.champs))}</small></td></tr>`).join('')
      : '<tr><td colspan="5" class="vide">Aucune action pour l\'instant.</td></tr>';
  };
  fType.onchange = dessiner;
  fAuteur.onchange = dessiner;
  dessiner();
}

async function vueEquipe() {
  const [equipe, { profils }] = await Promise.all([api.listEquipe(), chargerTout()]);
  const orgas = profils.filter((p) => estOrgaRole(p.role)).sort((a, b) => nomComplet(a).localeCompare(nomComplet(b)));
  const inscrits = profils.filter((p) => p.role === 'joueur' || p.role === 'pnj').sort((a, b) => nomComplet(a).localeCompare(nomComplet(b)));
  const simples = orgas.filter((o) => o.role === 'mj');
  const droits = DROITS_ORGA.filter(([, , , m]) => !m || mod(m)); // pas de colonne pour un module éteint
  vue.innerHTML = `
    <h1>Équipe orga</h1>
    ${ongletsHtml('equipe', [['orga', 'ORGA et responsabilités'], ['publique', 'Page publique']])}
    <section class="carte" data-panneau="orga">
      <h2>Les ORGA de ce GN</h2>
      <p class="aide">Choisissez vos ORGA parmi les personnes déjà inscrites à ce GN (joueurs ou PNJ). Seul l’admin ForgeRôle nomme les ORGA+.</p>
      <form id="form-droits">
      <div class="tableau-conteneur"><table class="tableau tableau-cartes tableau-droits">
        <thead><tr><th>ORGA</th>${droits.map(([, titre, aide]) => `<th title="${esc(aide)}">${esc(titre)}</th>`).join('')}</tr></thead>
        <tbody>${orgas.map((o) => `<tr${o.role === 'mj' ? ` data-droits="${esc(o.id)}"` : ''}>
          <td class="titre-carte">${esc(nomComplet(o))} ${badgeRole(o.role)}
            ${o.role === 'mj' ? `<br><button type="button" class="lien lien-danger" data-retirer-orga="${esc(o.id)}" aria-label="Retirer ${esc(nomComplet(o))} de l'équipe"><small>Retirer</small></button>` : ''}</td>
          ${o.role === 'mj' ? droits.map(([k, titre]) => `<td data-label="${esc(titre)}"><input type="checkbox" data-droit="${k}"${o.droits?.[k] ? ' checked' : ''} aria-label="${esc(`${titre} : ${nomComplet(o)}`)}"></td>`).join('')
    : `<td colspan="${droits.length}"><small>toutes les responsabilités</small></td>`}</tr>`).join('')}</tbody>
      </table></div>
      ${simples.length ? '<div class="actions"><button class="bouton" type="submit">Enregistrer les responsabilités</button></div>' : ''}
      </form>
      <details class="aide"><summary>Que permet chaque colonne ?</summary>
        <p>Par défaut, un ORGA suit les joueurs dont il est référent, valide leurs fiches et BG et dépose des documents. Cochez ce que vous voulez lui confier en plus ; les ORGA+ ont toujours tout.</p>
        <ul>${droits.map(([, titre, aide]) => `<li><strong>${esc(titre)}</strong> : ${esc(aide)}</li>`).join('')}</ul></details>
      <h3 style="margin-top:1.5rem">Nommer un ORGA</h3>
      <form id="form-nommer" class="formulaire en-ligne">
        <select name="user" aria-label="Personne inscrite" required><option value="">Choisir une personne inscrite…</option>
          ${inscrits.map((p) => `<option value="${esc(p.id)}">${esc(nomComplet(p))}${p.role === 'pnj' ? ' (PNJ)' : ''}</option>`).join('')}</select>
        <button class="bouton" type="submit"${inscrits.length ? '' : ' disabled'}>Nommer ORGA</button>
      </form>
    </section>
    <div data-panneau="publique">
    <h2>Page publique « L'équipe »</h2>
    <p><label class="case"><input type="checkbox" id="montrer-equipe"${mod('equipe') ? ' checked' : ''}> Montrer l'équipe sur la page du GN</label></p>
    <p class="aide">Dès qu'une fiche existe, la rubrique s'affiche sur la page publique <a href="gn.html?g=${encodeURIComponent(etat.gnCourant.slug)}#equipe" target="_blank">du GN</a>.</p>
    <div class="equipe">${equipe.map((m) => `<article class="membre">${carteMembreHtml(m)}
      <p class="actions-carte"><button type="button" class="lien" data-modif="${esc(m.id)}">Modifier</button>
      <button type="button" class="lien lien-danger" data-suppr="${esc(m.id)}">Supprimer</button></p></article>`).join('') || '<p class="vide">Personne pour l\'instant.</p>'}</div>
    <section class="carte" id="edition-membre">
      <h2 id="titre-form-membre">Ajouter un membre</h2>
      <form id="form-membre" class="formulaire grille">
        <input type="hidden" name="mid">
        <div class="champ pleine"><label for="m-choix">Reprendre un ORGA du GN (facultatif)</label>
          <select id="m-choix"><option value="">— Saisir à la main —</option>${orgas.map((o) => `<option value="${esc(o.id)}">${esc(nomComplet(o))}</option>`).join('')}</select></div>
        <div class="champ"><label for="m-nom">Nom ou pseudo <span class="requis">*</span></label><input id="m-nom" name="nom" required></div>
        <div class="champ"><label for="m-role">Rôle dans l'orga</label><input id="m-role" name="role_orga" placeholder="Ex. : Scénario, logistique, PNJ…"></div>
        <div class="champ pleine"><label for="m-bio">Présentation</label><textarea data-md id="m-bio" name="bio" rows="3"></textarea></div>
        <div class="champ"><label for="m-photo">Photo (facultatif)</label><input id="m-photo" name="photo" type="file" accept="image/*"></div>
        <div class="champ"><label for="m-ordre">Ordre d'affichage</label><input id="m-ordre" name="ordre" type="number" value="${equipe.length + 1}"></div>
        <div class="actions pleine"><button type="button" class="bouton bouton-secondaire" id="annuler-membre" hidden>Annuler</button><button class="bouton" type="submit">Enregistrer</button></div>
      </form>
    </section>
    </div>`;
  brancherOnglets();
  const montrer = document.getElementById('montrer-equipe');
  montrer.onchange = () => action(montrer, () => reglerOptions({ equipe: montrer.checked }), montrer.checked ? 'L\'équipe est visible sur la page du GN.' : 'L\'équipe n\'est plus visible sur la page du GN.');
  const fd = document.getElementById('form-droits');
  fd.onsubmit = (e) => {
    e.preventDefault();
    action(e.submitter, async () => {
      for (const tr of fd.querySelectorAll('[data-droits]')) {
        const o = orgas.find((x) => x.id === tr.dataset.droits);
        const cases = [...tr.querySelectorAll('[data-droit]')];
        if (cases.every((c) => c.checked === !!o.droits?.[c.dataset.droit])) continue;
        // les droits d'un module éteint n'ont pas de colonne : ils restent tels quels
        const voulus = { ...o.droits, ...Object.fromEntries(cases.map((c) => [c.dataset.droit, c.checked])) };
        await api.setDroits(o.id, Object.fromEntries(Object.entries(voulus).filter(([, oui]) => oui)));
      }
      await vueEquipe();
    }, 'Responsabilités enregistrées.');
  };
  const formNommer = document.getElementById('form-nommer');
  formNommer.onsubmit = (e) => {
    e.preventDefault();
    action(e.submitter, async () => { await api.setRoleGn(formNommer.user.value, 'mj'); await vueEquipe(); }, 'Nouvel ORGA nommé.');
  };
  vue.querySelectorAll('[data-retirer-orga]').forEach((b) => {
    b.onclick = () => {
      const o = orgas.find((x) => x.id === b.dataset.retirerOrga);
      if (!confirm(`Retirer ${nomComplet(o)} de l'équipe ? Cette personne redevient joueur de ce GN.`)) return;
      action(b, async () => { await api.setRoleGn(o.id, 'joueur'); await vueEquipe(); }, 'Retiré de l\'équipe.');
    };
  });
  const form = document.getElementById('form-membre');
  document.getElementById('m-choix').onchange = (e) => {
    const o = orgas.find((x) => x.id === e.target.value);
    if (o) form.nom.value = nomPublic(o); // fiche publique : le pseudo de ceux qui l'ont choisi
  };
  const annuler = document.getElementById('annuler-membre');
  annuler.onclick = () => vueEquipe();
  form.onsubmit = (e) => {
    e.preventDefault();
    const d = lireFormulaire(form);
    d.ordre = Number(d.ordre || 0);
    if (d.mid) d.id = d.mid;
    delete d.mid;
    action(e.submitter, async () => { await api.saveEquipe(d, form.photo.files[0]); await vueEquipe(); }, 'Équipe mise à jour.');
  };
  vue.querySelectorAll('[data-modif]').forEach((b) => {
    b.onclick = () => {
      const m = equipe.find((x) => x.id === b.dataset.modif);
      form.mid.value = m.id;
      form.nom.value = m.nom;
      form.role_orga.value = m.role_orga || '';
      form.bio.value = m.bio || '';
      form.ordre.value = m.ordre;
      document.getElementById('titre-form-membre').textContent = `Modifier « ${m.nom} »`;
      annuler.hidden = false;
      document.getElementById('edition-membre').scrollIntoView({ behavior: 'smooth' });
    };
  });
  brancherSuppressions(vue, '[data-suppr]', {
    trouver: (id) => equipe.find((x) => x.id === id), question: (m) => `Retirer « ${m.nom} » de la page équipe ?`,
    supprimer: api.deleteEquipe, recharger: vueEquipe, message: 'Membre retiré.',
  });
}

export { vueAnnonces, vueFichiersMj, vueDocuments, vueEvenement, vueCompetences, vueTaches, vueConfigFiche, vueJournal, vueEquipe };
