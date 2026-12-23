// Pages de l'Admin ForgeRôle : tableau de bord, GN, comptes, réglages du site, abonnements et lettre d'infos.
// Chargé à la demande par espace.js, à la première ouverture d'une de ces pages.
import {
  esc, fmtDateCourte, joursAvant, euros, toast, action, lireFormulaire, POUR_TARIF, jaugeDonsHtml, GENRES_VITRINE, lienVitrine, etatAbonnement,
  nomComplet, ROLES_GN, STATUTS_GN, choixFormuleHtml, modulesDeFormule, badgeRole, estOrgaRole, demanderMotDePasse, telechargerCsv,
} from './ui.js?v=123';
import { demanderJetonAntiRobot } from './antirobot.js?v=123';

// Version du fichier : espace.js recharge la page si elle n'est pas la sienne (site mis à jour entre-temps)
export const VERSION = '?v=123';

// Fourni par espace.js au chargement. etat : ce qui change en cours de route (GN ouvert, compteurs du menu…)
let api, vue, etat, lignesHtml, dessinerMenu, lireLignes, moi, brancherTri, ongletsHtml, brancherOnglets;
export function brancher(partage) {
  ({ api, vue, etat, lignesHtml, dessinerMenu, lireLignes, moi, brancherTri, ongletsHtml, brancherOnglets } = partage);
}

// ---------------------------------------------------------------------
//  Gestion des GN (super admin)
// ---------------------------------------------------------------------
const versAdresse = (t) => (t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);

// Jauge du stockage gratuit (Cloudflare R2) : au-delà du plafond, plus aucun envoi de fichier
const enGo = (o) => (o < 1e9 ? `${(o / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: o < 1e7 ? 1 : 0 })} Mo` : `${(o / 1e9).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Go`);
const stockagePlein = (e) => !!e && Math.max((Number(e.fichiers) + Number(e.sauvegardes)) / e.plafond, e.ops_a / e.ops_a_max, e.ops_b / e.ops_b_max) >= e.alerte;
function blocStockage(e) {
  if (!e) return '';
  const utilise = Number(e.fichiers) + Number(e.sauvegardes);
  const lignes = [
    ['Espace', utilise / e.plafond, `${enGo(utilise)} sur ${enGo(e.plafond)}`, `dont ${enGo(Number(e.sauvegardes))} de sauvegardes, ${e.nb_fichiers} fichier(s)`],
    ['Envois ce mois-ci', e.ops_a / e.ops_a_max, `${Number(e.ops_a).toLocaleString('fr-FR')} sur ${Number(e.ops_a_max).toLocaleString('fr-FR')}`, ''],
    ['Lectures ce mois-ci', e.ops_b / e.ops_b_max, `${Number(e.ops_b).toLocaleString('fr-FR')} sur ${Number(e.ops_b_max).toLocaleString('fr-FR')}`, ''],
  ];
  const max = Math.max(...lignes.map((l) => l[1]));
  return `<section class="carte" id="stockage" data-panneau="stockage">
      <h2>Stockage des fichiers</h2>
      ${max >= 1 ? '<p class="encart encart-erreur">Limite atteinte : les envois de fichiers sont bloqués. Faites du tri (GN terminés, vieux documents) pour en libérer.</p>'
        : max >= e.alerte ? `<p class="encart encart-attention">Attention : plus de ${Math.round(e.alerte * 100)}\u00a0% de la limite gratuite est utilisée. Pensez à faire du tri.</p>` : ''}
      <div class="stockage-lignes">${lignes.map(([nom, taux, valeur, detail]) => `
        <div class="stockage-ligne ${taux >= 1 ? 'jauge-bas' : taux >= e.alerte ? 'jauge-moyen' : 'jauge-haut'}">
          <div class="jauge-entete"><strong>${esc(nom)}</strong><span>${esc(valeur)}</span></div>
          <div class="stockage-barre" role="progressbar" aria-label="${esc(nom)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, Math.round(taux * 100))}"><span style="width:${Math.min(100, taux * 100).toFixed(1)}%"></span></div>
          ${detail ? `<small class="aide">${esc(detail)}</small>` : ''}
        </div>`).join('')}</div>
      <p class="aide">L'offre gratuite de Cloudflare R2 donne ${enGo(e.quota)}. ForgeRôle refuse tout nouvel envoi à ${enGo(e.plafond)}, pour ne jamais rien payer, et vous écrit à ${Math.round(e.alerte * 100)}\u00a0%. Sauvegardes limitées à 1 Go ; 50 Mo par fichier ; 200 envois par personne et par jour.${api.mode === 'demo' ? ' En démo, seuls les fichiers enregistrés dans ce navigateur sont comptés.' : ''}</p>
    </section>`;
}

// Tableau de bord du super admin : les chiffres clés de ForgeRôle et ce qui attend une action
async function vueTableau() {
  const r = etat.reglagesForge;
  const [s, abonnements] = await Promise.all([api.statsForge(), r.abonnements_actifs ? api.listAbonnements().catch(() => []) : []]);
  // abonnements dont la fin approche (le plus récent de chaque vitrine)
  const derniers = new Map();
  abonnements.forEach((a) => { if (!derniers.has(a.vitrine_id)) derniers.set(a.vitrine_id, a); });
  const abosARenouveler = [...derniers.values()].filter((a) => { const j = joursAvant(a.fin); return j != null && j >= 0 && j <= 30; }).length;
  const abosActifs = [...derniers.values()].filter((a) => (joursAvant(a.fin) ?? -1) >= 0).length;
  const nb = (v) => Number(v || 0).toLocaleString('fr-FR');
  const tuile = (titre, valeur, detail, lien) => `
    <${lien ? `a href="${lien}"` : 'div'} class="stat-tuile">
      <span class="stat-titre">${esc(titre)}</span>
      <strong class="stat-valeur">${nb(valeur)}</strong>
      ${detail ? `<span class="stat-detail">${detail}</span>` : ''}
    </${lien ? 'a' : 'div'}>`;
  const st = s.stockage;
  const tauxStockage = (Number(st.fichiers) + Number(st.sauvegardes)) / st.plafond;
  const aFaire = [
    s.demandes.nouvelles && `<a href="#demandes">${nb(s.demandes.nouvelles)} nouvelle(s) demande(s) de contact</a>`,
    s.courriels.en_echec && `<a href="#site/emails">${nb(s.courriels.en_echec)} e-mail(s) en échec</a>`,
    tauxStockage >= st.alerte && `<a href="#site/stockage">stockage à ${Math.round(tauxStockage * 100)}\u00a0% de la limite gratuite</a>`,
    s.comptes.relances_inactivite && `<a href="#comptes">${nb(s.comptes.relances_inactivite)} compte(s) inactif(s) relancé(s)</a>`,
    s.partenaires?.a_valider && `<a href="#vitrines">${nb(s.partenaires.a_valider)} vitrine(s) à valider</a>`,
    abosARenouveler && `<a href="#abonnements">${nb(abosARenouveler)} abonnement(s) à renouveler dans le mois</a>`,
    s.partenaires?.encarts_bientot_finis && `<a href="#partenaires">${nb(s.partenaires.encarts_bientot_finis)} encart(s) partenaire se termine(nt) dans moins d'un mois</a>`,
  ].filter(Boolean);
  const remplissage = (n, max) => (max ? `${nb(n)} / ${nb(max)}` : nb(n));
  vue.innerHTML = `
    <h1>Tableau de bord</h1>
    ${aFaire.length ? `<div class="encart encart-attention"><strong>À regarder :</strong> ${aFaire.join(' · ')}</div>` : '<p class="encart encart-ok">Rien ne demande votre attention pour l\'instant.</p>'}
    <h2>Comptes</h2>
    <div class="stats-forge">
      ${tuile('Comptes', s.comptes.total, `${nb(s.comptes.nouveaux_30j)} nouveau(x) en 30 jours`, '#comptes')}
      ${tuile('Actifs', s.comptes.actifs_30j, 'connectés ces 30 derniers jours', '#comptes')}
      ${tuile('E-mail non confirmé', s.comptes.non_confirmes, 'inscriptions pas encore finalisées', '#comptes')}
    </div>
    <h2>GN et inscriptions</h2>
    <div class="stats-forge">
      ${tuile('GN publiés', s.gns.publie, `${nb(s.gns.brouillon)} brouillon(s), ${nb(s.gns.termine)} terminé(s)${s.gns.desactive ? `, ${nb(s.gns.desactive)} désactivé(s)` : ''}`, '#gns')}
      ${tuile('Joueurs inscrits', s.inscriptions.joueurs, `${nb(s.inscriptions.pnj)} PNJ, ${nb(s.inscriptions.orgas)} orgas`)}
      ${tuile('Inscriptions récentes', s.inscriptions.nouvelles_30j, 'ces 30 derniers jours')}
      ${tuile('À valider par les orgas', s.inscriptions.a_valider, `${nb(s.inscriptions.liste_attente)} en liste d'attente, ${nb(s.fiches_a_valider)} fiche(s) perso soumise(s)`)}
    </div>
    <h2>Échanges</h2>
    <div class="stats-forge">
      ${tuile('Demandes à traiter', s.demandes.nouvelles + s.demandes.en_cours, `${nb(s.demandes.nouvelles)} nouvelle(s), ${nb(s.demandes.en_cours)} en cours`, '#demandes')}
      ${tuile('Questions aux orgas', s.demandes.questions_gn, 'ouvertes, tous GN confondus')}
      ${tuile('E-mails envoyés', s.courriels.envoyes_30j, `ces 30 derniers jours ; ${nb(s.courriels.en_attente)} en attente`, '#site/emails')}
      ${tuile('Partenaires et assos', s.partenaires?.actifs, `dont ${nb(s.partenaires?.associations)} association(s), ${nb(s.partenaires?.encarts)} encart(s) en cours, ${nb(s.partenaires?.gerants)} gérant(s)`, '#partenaires')}
      ${tuile('Abonnés à la lettre', s.lettres_abonnes, 'lettre d\'infos de ForgeRôle', '#lettres')}
      ${r.abonnements_actifs ? tuile('Abonnements en cours', abosActifs, `${nb(abosARenouveler)} à renouveler dans le mois`, '#abonnements') : ''}
      ${r.dons_actifs ? `<a href="#site/dons" class="stat-tuile"><span class="stat-titre">Dons${r.dons_periode ? ` ${esc(r.dons_periode)}` : ''}</span>
        <strong class="stat-valeur">${euros(r.dons_recus)}</strong>
        <span class="stat-detail">${objectifDonsPct(r)}</span></a>` : ''}
      <a href="#site/stockage" class="stat-tuile"><span class="stat-titre">Stockage des fichiers</span>
        <strong class="stat-valeur">${Math.round(tauxStockage * 100)}\u00a0%</strong>
        <span class="stat-detail">de la limite gratuite ; détail dans Réglages du site</span></a>
    </div>
    <h2>Prochains GN</h2>
    ${s.prochains.length ? `<div class="tableau-conteneur"><table class="tableau">
      <thead><tr><th>GN</th><th>Début</th><th>Joueurs</th><th>PNJ</th></tr></thead>
      <tbody>${s.prochains.map((g) => `<tr>
        <td><a href="gn.html?g=${encodeURIComponent(g.slug)}" target="_blank">${esc(g.nom)}</a></td>
        <td>${esc(g.date_debut ? fmtDateCourte(g.date_debut) : '—')}</td>
        <td>${remplissage(g.joueurs, g.places_max)}</td>
        <td>${g.places_pnj ? remplissage(g.pnj, g.places_pnj) : '—'}</td></tr>`).join('')}</tbody>
    </table></div>` : '<p class="vide">Aucun GN publié à venir.</p>'}
    <p><a href="#stats">Toutes les statistiques</a> : fréquentation, GN, modules utilisés, e-mails envoyés.</p>`;
}

// Bêta (version de test seulement) : code d'invitation, date de fin, effacement
function carteBetaHtml(b) {
  if (!b) return '';
  return `<section class="carte" id="carte-beta" data-panneau="beta">
      <h2>Bêta-test</h2>
      <p>${b.testeurs} compte(s) de testeur sur ${b.max}, ${b.gns} GN créé(s) par les testeurs.</p>
      <form id="form-beta" class="formulaire grille">
        <div class="champ"><label for="b-code">Code à donner aux testeurs</label><input id="b-code" name="code" value="${esc(b.code)}" minlength="8" maxlength="40" pattern="[A-Za-z0-9\\-]+" required><small class="aide">Demandé à la création du compte. Changez-le s'il circule trop : les comptes déjà créés restent.</small></div>
        <div class="champ"><label for="b-fin">Dernier jour de la bêta</label><input id="b-fin" name="fin" type="date" value="${esc(b.fin)}" required><small class="aide">Vous recevez un rappel une semaine avant. Une semaine après, comptes et GN des testeurs sont effacés automatiquement.</small></div>
        <div class="champ"><label for="b-max">Nombre de comptes au maximum</label><input id="b-max" name="max" type="number" min="1" max="500" value="${esc(b.max)}" required></div>
        <div class="actions pleine"><button class="bouton" type="submit">Enregistrer</button>
          <button type="button" class="lien lien-danger" id="beta-effacer">Effacer maintenant les comptes et les GN des testeurs</button></div>
      </form>
    </section>`;
}
function brancherBeta() {
  const f = document.getElementById('form-beta');
  f.onsubmit = (e) => {
    e.preventDefault();
    action(e.submitter, async () => { await api.reglerBeta({ fin: f.fin.value, max: f.max.value, code: f.code.value.trim() }); await vueSite(); }, 'Bêta réglée.');
  };
  document.getElementById('beta-effacer').onclick = (e) => {
    if (prompt('Tous les comptes et GN des testeurs seront effacés, avec leurs fichiers. C\'est définitif. Tapez EFFACER pour confirmer.') !== 'EFFACER') return;
    action(e.target, async () => {
      const r = await api.effacerBeta();
      toast(`${r.comptes} compte(s) et ${r.gns} GN effacés.`);
      await vueSite();
    });
  };
}

// Réglages du site (super admin), en onglets : association, e-mails, Discord, dons, abonnements, stockage et RGPD, bêta
async function vueSite() {
  const [reglages, courriels, stockage] = await Promise.all([api.getReglages(), api.listCourriels().catch(() => []), api.etatStockage().catch(() => null)]);
  const beta = reglages.beta ? await api.etatBeta().catch(() => null) : null;
  const champReglage = (k, libelle, attrs = '', aide = '') => `<div class="champ"><label for="r-${k}">${esc(libelle)}</label><input id="r-${k}" name="${k}" value="${esc(reglages[k] || '')}" ${attrs}>${aide ? `<small class="aide">${aide}</small>` : ''}</div>`;
  vue.innerHTML = `
    <h1>Réglages du site</h1>
    <p class="aide">Ce qui concerne ForgeRôle dans son ensemble. La création et la gestion des jeux sont dans <a href="#gns">GN</a>.</p>
    ${ongletsHtml('site', [
    ['association', 'Éditeur du site'],
    ['emails', 'E-mails', courriels.some((c) => !c.envoye_le && c.erreur) && 'Des e-mails ne sont pas partis'],
    ['discord', 'Discord'],
    ['dons', 'Dons'],
    ['abonnements', 'Abonnements'],
    ['stockage', 'Stockage et RGPD', stockagePlein(stockage) && 'Le stockage est presque plein'],
    ...(beta ? [['beta', 'Bêta-test']] : []),
  ])}

    <section class="carte" data-panneau="association">
      <h2>Éditeur du site</h2>
      <p class="aide">L'association, ou vous-même tant qu'elle n'existe pas. Ces informations paraissent dans les <a href="mentions-legales.html" target="_blank">mentions légales</a>, la page Confidentialité et les CGU.</p>
      <form class="formulaire grille" data-reglages>
        ${champReglage('asso_nom', 'Nom de l\'association', 'placeholder="Association ForgeRôle"')}
        ${champReglage('asso_rna', 'N° RNA ou SIREN', 'placeholder="W123456789"', 'Vide : le site est présenté comme édité par un particulier, à titre non professionnel. À remplir quand l\'association existe, et avant d\'activer les abonnements.')}
        ${champReglage('asso_adresse', 'Adresse du siège', '', '')}
        ${champReglage('asso_email', 'E-mail de contact (et données personnelles)', 'type="email"')}
        ${champReglage('asso_telephone', 'Téléphone de l\'association', 'type="tel"', 'Obligatoire dans les mentions légales d\'une association.')}
        ${champReglage('responsable_donnees', 'Responsable des données (tant que l\'association n\'existe pas)', 'maxlength="100" autocomplete="off"', 'Prénom et nom, affichés dans la page Confidentialité (demandé par le RGPD). N\'est plus affiché une fois l\'association créée.')}
        ${champReglage('directeur_publication', 'Directeur ou directrice de la publication', 'placeholder="Nom du ou de la président(e)"')}
        <div class="actions pleine"><button class="bouton" type="submit">Enregistrer</button></div>
      </form>
    </section>

    <section class="carte" data-panneau="emails">
      <h2>E-mails automatiques</h2>
      <form class="formulaire grille" data-reglages>
        ${champReglage('site_url', 'Adresse du site', 'type="url" placeholder="https://forgerole.fr"', 'Sert aux liens « Répondre sur ForgeRôle » des e-mails.')}
        ${champReglage('email_expediteur', 'Adresse d\'envoi', 'type="email" placeholder="ne-pas-repondre@forgerole.fr"', 'Doit être validée dans Brevo. Vide : aucun e-mail ne part.')}
        ${champReglage('nom_expediteur', 'Nom affiché', 'placeholder="ForgeRôle"')}
        <div class="champ"><label for="r-quota">E-mails par 24 heures, au maximum</label><input id="r-quota" name="courriels_par_jour" type="number" min="1" value="${esc(reglages.courriels_par_jour ?? 280)}" required><small class="aide">Offre gratuite de Brevo : 300 par jour. Au-delà, les e-mails attendent et partent le lendemain ; les lettres d'infos passent après les autres.</small></div>
        <div class="actions pleine"><button class="bouton" type="submit">Enregistrer</button></div>
      </form>
    </section>
    <section class="carte" data-panneau="emails">
      <h2>Derniers e-mails <span class="compteur">${courriels.length}</span></h2>
      ${api.mode === 'demo' ? '<p class="aide">En démo, aucun e-mail ne part : ils restent ici, pour voir ce qui serait envoyé.</p>' : ''}
      <div class="tableau-conteneur"><table class="tableau">
        <thead><tr><th>Date</th><th>À</th><th>Sujet</th><th>État</th></tr></thead>
        <tbody>${courriels.map((c) => `<tr><td>${esc(dateHeure(c.created_at))}</td><td>${esc(c.destinataire)}</td><td>${esc(c.sujet)}</td>
          <td>${c.envoye_le ? '<span class="badge badge-valide">Envoyé</span>' : c.erreur ? `<span class="badge badge-vide" title="${esc(c.erreur)}">Échec (${c.essais} essai(s))</span>` : '<span class="badge badge-attente">En attente</span>'}</td></tr>`).join('') || '<tr><td colspan="4" class="vide">Aucun e-mail pour l\'instant.</td></tr>'}</tbody>
      </table></div>
    </section>

    <section class="carte" data-panneau="discord">
      <h2>Lien d'invitation</h2>
      <form class="formulaire grille" data-reglages>
        ${champReglage('discord_url', 'Discord de ForgeRôle ou de l\'association', 'type="url" placeholder="https://discord.gg/…"', 'Vide : pas de bloc « Rejoindre la communauté » sur l\'accueil.')}
        <div class="actions pleine"><button class="bouton" type="submit">Enregistrer</button></div>
      </form>
    </section>
    <section class="carte" data-panneau="discord">
      <h2>Serveur Discord de ForgeRôle</h2>
      ${(() => {
        const b = reglages.discord_bot || {};
        return b.guild
          ? `<p>Serveur connecté : <strong>${esc(b.guild_nom || b.guild)}</strong>. Le bot y a créé les salons et les rôles (Admin ForgeRôle, Modération, Orga, Association, Partenaire, Joueur), annonce chaque GN publié dans #calendrier-des-gn, liste chaque lundi les GN qui ont des places dans #recherche-joueurs-pnj et chaque nouvelle demande dans #alertes (sans nom ni e-mail).</p>
             ${b.version_accueil && !b.a_faire?.length ? '<p class="aide">Accueil, règles de vie, rôles au choix et filtre automatique : tout est en place.</p>' : ''}
             ${b.a_faire?.length ? `<p><strong>Il vous reste à faire :</strong></p><ul>${b.a_faire.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
             <p class="aide">Le bouton ci-dessous met aussi en place l'accueil (messages illustrés, règles de vie, questions d'arrivée, rôles au choix) et le filtre contre le spam et les insultes. Il garde ce que vous avez changé sur Discord, sauf le texte des messages du bot. Cela peut prendre une minute.</p>
             <p><button type="button" class="bouton bouton-secondaire" id="discord-installer">Recréer les salons et rôles manquants</button>
             <button type="button" class="lien lien-danger" id="discord-forge-deconnecter">Déconnecter</button></p>
             <form class="formulaire" id="discord-animation">
               <h3>Animation</h3>
               <label class="case"><input type="checkbox" name="sondage" ${b.animation?.sondage ? 'checked' : ''}> Un sondage par mois dans #discussion (le 5 du mois)</label>
               <label class="case"><input type="checkbox" name="soiree" ${b.animation?.soiree ? 'checked' : ''}> Une soirée vocale des orgas chaque premier jeudi du mois à 21 h, annoncée en événement Discord dans Vocal Orgas</label>
               <div class="actions"><button class="bouton" type="submit">Enregistrer</button></div>
             </form>`
          : `<p class="aide">Invitez le bot ForgeRôle sur le serveur Discord de ForgeRôle : il crée les catégories, salons, forums et rôles, puis donne les rôles selon le site. Activez d'abord la « communauté » dans les paramètres du serveur (pour les forums et le salon d'annonces).</p>
             <p><button type="button" class="bouton bouton-secondaire" id="discord-forge-connecter">Connecter le serveur ForgeRôle</button></p>`;
      })()}
    </section>

    ${carteDonsHtml(reglages)}
    ${carteAbonnementsHtml(reglages)}

    ${blocStockage(stockage)}
    <section class="carte" data-panneau="stockage">
      <h2>Entretien RGPD</h2>
      <ul class="aide">
        <li>Santé, régime et contact d'urgence : effacés 3 mois après le dernier GN de la personne, sauf si elle est inscrite à un GN en cours ou à venir, ou les a mis à jour il y a moins de 3 mois.</li>
        <li>Réponses aux formulaires des orgas : effacées 3 mois après le GN.</li>
        <li>Comptes sans connexion depuis 2 ans : e-mail de rappel un mois avant, dernier rappel 7 jours avant, puis suppression. Jamais pour un admin ForgeRôle ni pour un compte inscrit à un GN en cours ou à venir ; une connexion annule tout.</li>
      </ul>
      <p class="aide">En mode réel, cet entretien tourne seul chaque nuit et envoie aussi les rappels de tâches (3 jours avant l'échéance). Le suivi des comptes relancés est dans <a href="#comptes">Comptes</a>.</p>
      <button type="button" class="bouton bouton-secondaire" id="rgpd">Lancer l'entretien maintenant</button>
    </section>
    ${carteBetaHtml(beta)}`;
  brancherOnglets();
  brancherCartesSoutien(reglages);
  if (beta) brancherBeta();

  document.getElementById('rgpd').onclick = (e) => action(e.target, async () => {
    const r = await api.entretienQuotidien();
    const enErreur = Object.keys(r).filter((k) => r[k]?.erreur);
    if (enErreur.length) { console.error(r); throw new Error(`Entretien fait en partie. Étapes en échec : ${enErreur.join(', ').replaceAll('_', ' ')}.`); }
    const bilan = [r.rappels_taches && `${r.rappels_taches} rappel(s) de tâche`, r.profils_nettoyes && `${r.profils_nettoyes} profil(s) nettoyé(s)`, r.relances && `${r.relances} rappel(s) d'inactivité`, r.suppressions && `${r.suppressions} compte(s) inactif(s) supprimé(s)`].filter(Boolean);
    toast(bilan.length ? `${bilan.join(', ')}.` : 'Rien à faire pour l\'instant.');
  });
  const brancher = (id, f) => { const b = document.getElementById(id); if (b) b.onclick = (e) => f(e.target); };
  brancher('discord-forge-connecter', (b) => action(b, async () => { location.href = await api.discordLien('forge'); }));
  brancher('discord-installer', (b) => action(b, async () => { await api.discordInstallerForge(); await vueSite(); }, 'Serveur Discord à jour.'));
  const animation = document.getElementById('discord-animation');
  if (animation) animation.onsubmit = (e) => {
    e.preventDefault();
    action(e.submitter, () => api.discordAnimation({ sondage: animation.sondage.checked, soiree: animation.soiree.checked }), 'Animation enregistrée.');
  };
  brancher('discord-forge-deconnecter', (b) => {
    if (!confirm('Déconnecter le serveur ForgeRôle ? Le bot n\'y donnera plus de rôles ni d\'alertes (rien n\'est effacé sur Discord).')) return;
    action(b, async () => { await api.discordDeconnecterForge(); await vueSite(); }, 'Serveur déconnecté.');
  });
  // chaque onglet n'enregistre que ses propres champs
  vue.querySelectorAll('[data-reglages]').forEach((f) => {
    f.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, () => api.saveReglages(lireFormulaire(f)), 'Réglages enregistrés.');
    };
  });
}

// ---------------------------------------------------------------------
//  Dons et soutien, abonnements des vitrines : deux interrupteurs des Réglages du site,
//  éteints par défaut. Éteints, rien sur le site ne parle d'argent. Paiements sur HelloAsso seulement.
// ---------------------------------------------------------------------
const CHAMPS_COUT = [['libelle', 'Poste (domaine, hébergement…)'], ['montant', 'Montant (€)', 'number']];
const CHAMPS_TARIF = [['nom', 'Formule'], ['pour', 'Pour', 'select', POUR_TARIF], ['prix', 'Prix (ex. : 60 € / an)'],
  ['encart', 'Encart', 'select', { '': 'Sans encart', oui: 'Avec encart' }], ['url', 'Lien de paiement HelloAsso', 'url'], ['description', 'Ce qui est compris', 'long']];

function carteDonsHtml(r) {
  const couts = Array.isArray(r.dons_couts) ? r.dons_couts : [];
  const donateurs = Array.isArray(r.dons_donateurs) ? r.dons_donateurs : [];
  return `
    <section class="carte" id="carte-dons" data-panneau="dons">
      <h2>Dons et soutien</h2>
      <form id="form-dons" class="formulaire grille">
        <label class="case pleine interrupteur"><input type="checkbox" name="dons_actifs"${r.dons_actifs ? ' checked' : ''}> <strong>Activer les dons</strong></label>
        <p class="pleine aide">Éteint : rien sur le site ne parle de dons. Allumé : page publique <a href="soutenir.html" target="_blank">Soutenir ForgeRôle</a>, lien « Soutenir » en pied de page, encart avec la jauge sur l'accueil, et paragraphe « Dons » dans les CGU et la confidentialité.</p>
        <div class="champ"><label for="r-don">Lien de dons HelloAsso</label><input id="r-don" name="don_url" type="url" value="${esc(r.don_url || '')}" placeholder="https://www.helloasso.com/associations/…/formulaires/…"><small class="aide">Le paiement se fait sur HelloAsso, ForgeRôle ne voit aucune donnée bancaire.</small></div>
        <div class="champ"><label for="r-don-texte">Texte d'appel aux dons</label><input id="r-don-texte" name="don_texte" value="${esc(r.don_texte || '')}" placeholder="ForgeRôle est gratuit et sans publicité…"></div>
        <h3 class="pleine">La jauge <small class="aide">(100 % = coûts de la période couverts)</small></h3>
        <div class="champ"><label for="r-dons-periode">Période</label><input id="r-dons-periode" name="dons_periode" value="${esc(r.dons_periode || '')}" maxlength="60" placeholder="2027"></div>
        <div class="champ"><label for="r-dons-recus">Montant reçu sur la période (€)</label><input id="r-dons-recus" name="dons_recus" type="number" min="0" step="0.01" value="${esc(r.dons_recus ?? 0)}"><small class="aide">À mettre à jour à la main depuis HelloAsso (date de mise à jour notée toute seule).</small></div>
        <div class="champ pleine"><label>Coûts de la période</label>
          <div class="lignes-edition" id="r-couts">${lignesHtml(couts, CHAMPS_COUT)}</div>
          <button type="button" class="bouton bouton-secondaire bouton-petit" data-ajouter-ligne="r-couts">Ajouter un poste</button>
          <small class="aide">Affichés sur la page Soutenir ; leur total fait 100 % de la jauge. Sans coût saisi, pas de jauge.</small></div>
        <div class="champ pleine" id="r-dons-apercu">${jaugeDonsHtml(r)}</div>
        <h3 class="pleine">Remerciements <small class="aide">(facultatif)</small></h3>
        <div class="champ pleine"><label for="r-dons-merci">Mot de remerciement</label><textarea data-md id="r-dons-merci" name="dons_merci" rows="3" maxlength="2000">${esc(r.dons_merci || '')}</textarea></div>
        <div class="champ pleine"><label for="r-donateurs">Donateurs nommés sur la page (un par ligne)</label><textarea id="r-donateurs" name="donateurs" rows="4">${esc(donateurs.join('\n'))}</textarea>
          <small class="aide">Seulement les personnes qui ont donné leur accord (par exemple la case « publier mon nom » de HelloAsso). Retirez un nom dès qu'on vous le demande.</small></div>
        <div class="actions pleine"><button class="bouton" type="submit">Enregistrer</button></div>
      </form>
    </section>`;
}

function carteAbonnementsHtml(r) {
  const tarifs = (Array.isArray(r.tarifs) ? r.tarifs : []).map((t) => ({ ...t, encart: t.encart ? 'oui' : '' }));
  return `
    <section class="carte" id="carte-abonnements" data-panneau="abonnements">
      <h2>Abonnements partenaires et associations</h2>
      <form id="form-abonnements" class="formulaire grille">
        <label class="case pleine interrupteur"><input type="checkbox" name="abonnements_actifs"${r.abonnements_actifs ? ' checked' : ''}> <strong>Activer les abonnements</strong></label>
        <p class="pleine aide">Éteint : les vitrines restent gratuites, sans aucune mention de tarif. Allumé : page publique <a href="tarifs.html" target="_blank">Tarifs</a>, onglet « Abonnement » dans Ma vitrine (état, date de fin, lien de paiement), page <a href="#abonnements">Abonnements</a> dans votre menu, rappel par e-mail aux gérants 30 jours avant la fin, et paragraphe « Abonnements » dans les CGU.</p>
        <div class="champ pleine"><label for="r-tarifs-texte">Présentation de la page Tarifs</label><textarea data-md id="r-tarifs-texte" name="tarifs_texte" rows="3" maxlength="3000" placeholder="La vitrine est gratuite. Les formules ajoutent…">${esc(r.tarifs_texte || '')}</textarea></div>
        <div class="champ pleine"><label>Formules</label>
          <div class="lignes-edition" id="r-tarifs">${lignesHtml(tarifs, CHAMPS_TARIF)}</div>
          <button type="button" class="bouton bouton-secondaire bouton-petit" data-ajouter-ligne="r-tarifs">Ajouter une formule</button>
          <small class="aide">Exemples : « Encart annuel » (partenaires, avec encart), « Adhésion » (associations). Le lien HelloAsso s'affiche dans Ma vitrine des gérants concernés.</small></div>
        <div class="actions pleine"><button class="bouton" type="submit">Enregistrer</button></div>
      </form>
    </section>`;
}

// ajout / retrait de lignes dans les petites listes (coûts, formules) sans recharger la page
function brancherListes(form, champs) {
  form.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.ajouterLigne) {
      const zone = document.getElementById(b.dataset.ajouterLigne);
      zone.insertAdjacentHTML('beforeend', lignesHtml([{}], champs[b.dataset.ajouterLigne]));
      zone.lastElementChild.querySelector('input, select')?.focus();
    } else if (b.dataset.retirer !== undefined) {
      b.closest('.ligne-edition').remove();
    }
  });
}

function brancherCartesSoutien(r) {
  const fd = document.getElementById('form-dons');
  const fa = document.getElementById('form-abonnements');
  brancherListes(fd, { 'r-couts': CHAMPS_COUT });
  brancherListes(fa, { 'r-tarifs': CHAMPS_TARIF });
  fd.onsubmit = (e) => {
    e.preventDefault();
    const f = lireFormulaire(fd);
    const recus = Math.max(0, Number(String(f.dons_recus || 0).replace(',', '.')) || 0);
    const d = {
      dons_actifs: fd.dons_actifs.checked, don_url: f.don_url, don_texte: f.don_texte, dons_periode: f.dons_periode, dons_recus: recus,
      dons_couts: lireLignes(document.getElementById('r-couts')).filter((c) => c.libelle).map((c) => ({ libelle: c.libelle, montant: Math.max(0, Number(c.montant) || 0) })),
      dons_merci: f.dons_merci, dons_donateurs: String(f.donateurs || '').split('\n').map((n) => n.trim()).filter(Boolean).slice(0, 500),
    };
    if (recus !== Number(r.dons_recus || 0) || !r.dons_maj_le) d.dons_maj_le = new Date().toISOString().slice(0, 10);
    if (d.dons_actifs && !/^https?:\/\//.test(d.don_url || '')) toast('Pensez au lien HelloAsso : sans lui, la page Soutenir n\'a pas de bouton de don.', 'erreur');
    action(e.submitter, async () => {
      await api.saveReglages(d);
      Object.assign(r, d);
      etat.reglagesForge = { ...etat.reglagesForge, ...d };
      document.getElementById('r-dons-apercu').innerHTML = jaugeDonsHtml(r);
    }, 'Dons enregistrés.');
  };
  fa.onsubmit = (e) => {
    e.preventDefault();
    const f = lireFormulaire(fa);
    const d = {
      abonnements_actifs: fa.abonnements_actifs.checked, tarifs_texte: f.tarifs_texte,
      tarifs: lireLignes(document.getElementById('r-tarifs')).filter((t) => t.nom).map((t) => ({ ...t, pour: t.pour || 'tous', encart: t.encart === 'oui' })),
    };
    if (d.tarifs.some((t) => t.url && !/^https:\/\//.test(t.url))) { toast('Les liens de paiement doivent commencer par https://', 'erreur'); return; }
    action(e.submitter, async () => {
      await api.saveReglages(d);
      etat.reglagesForge = { ...etat.reglagesForge, ...d };
      dessinerMenu('site');
    }, 'Abonnements enregistrés.');
  };
}

const objectifDonsPct = (r) => {
  const total = (Array.isArray(r.dons_couts) ? r.dons_couts : []).reduce((t, c) => t + (Number(c.montant) || 0), 0);
  return total ? `${Math.round((Number(r.dons_recus || 0) / total) * 100)}\u00a0% des coûts (${euros(total)})` : 'aucun coût saisi pour la jauge';
};

// Abonnements (Admin ForgeRôle) : un par paiement reçu sur HelloAsso. Avec encart, il fixe la fin de l'encart.
const dansUnAnMoinsUnJour = (debut) => {
  const d = new Date(`${debut || new Date().toISOString().slice(0, 10)}T12:00:00`);
  d.setFullYear(d.getFullYear() + 1);
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
};
async function vueAbonnements(ouvert) {
  const [liste, vitrines] = await Promise.all([api.listAbonnements(), api.listPartenaires()]);
  const r = etat.reglagesForge;
  const formules = Array.isArray(r.tarifs) ? r.tarifs.filter((t) => t?.nom) : [];
  // dernier abonnement de chaque vitrine (c'est lui qui compte pour l'état et le rappel)
  const parVitrine = new Map();
  liste.forEach((a) => { if (!parVitrine.has(a.vitrine_id)) parVitrine.set(a.vitrine_id, a); });
  const aRenouveler = [...parVitrine.values()].filter((a) => { const j = joursAvant(a.fin); return j != null && j >= 0 && j <= 30; });
  let choisi = null;
  if (ouvert === 'nouveau') choisi = { debut: new Date().toISOString().slice(0, 10), encart: false };
  else if (ouvert?.startsWith('renouveler-')) {
    const a = liste.find((x) => x.id === ouvert.slice(11));
    if (a) {
      const debut = new Date(`${a.fin}T12:00:00`);
      debut.setDate(debut.getDate() + 1);
      const d0 = debut.toISOString().slice(0, 10);
      choisi = { vitrine_id: a.vitrine_id, formule: a.formule, montant: a.montant, encart: a.encart, debut: d0 };
    }
  } else if (ouvert) choisi = liste.find((x) => x.id === ouvert) || null;
  if (choisi && !choisi.fin) choisi.fin = dansUnAnMoinsUnJour(choisi.debut);
  const optionsVitrines = vitrines.map((v) => `<option value="${esc(v.id)}"${choisi?.vitrine_id === v.id ? ' selected' : ''}>${esc(v.nom)} (${esc(GENRES_VITRINE[v.genre] || 'Partenaire')})</option>`).join('');
  vue.innerHTML = `
    <h1>Abonnements</h1>
    ${r.abonnements_actifs ? '' : '<p class="encart encart-attention">Les abonnements sont éteints (<a href="#site/abonnements">Réglages du site</a>) : rien n\'en paraît sur le site, et aucun rappel ne part.</p>'}
    <p class="aide">Quand un partenaire ou une association a payé sur HelloAsso, enregistrez ici son abonnement. Ses gérants voient l'état et la date de fin dans « Ma vitrine », et reçoivent un rappel par e-mail 30 jours avant la fin. Un abonnement « avec encart » met le partenaire en avant sur les pages publiques jusqu'à la fin : ensuite l'encart s'arrête tout seul, la vitrine reste.</p>
    ${aRenouveler.length ? `<div class="encart encart-attention"><strong>À renouveler dans le mois :</strong> ${aRenouveler.map((a) => esc(a.partenaires?.nom || '?')).join(', ')}</div>` : ''}
    <p><a class="bouton" href="#abonnements/nouveau">Enregistrer un abonnement</a></p>
    ${choisi ? `
    <form id="form-abonnement" class="carte formulaire grille">
      <h2 class="pleine">${choisi.id ? 'Modifier l\'abonnement' : 'Nouvel abonnement'}</h2>
      <div class="champ"><label for="ab-vitrine">Vitrine <span class="requis">*</span></label><select id="ab-vitrine" name="vitrine_id" required><option value="">Choisir…</option>${optionsVitrines}</select></div>
      <div class="champ"><label for="ab-formule">Formule <span class="requis">*</span></label><input id="ab-formule" name="formule" list="ab-formules" value="${esc(choisi.formule || '')}" maxlength="120" required>
        <datalist id="ab-formules">${formules.map((t) => `<option value="${esc(t.nom)}">`).join('')}</datalist></div>
      <div class="champ"><label for="ab-montant">Montant payé (€)</label><input id="ab-montant" name="montant" type="number" min="0" step="0.01" value="${esc(choisi.montant ?? '')}"></div>
      <div class="champ"><label for="ab-paye">Payé le</label><input id="ab-paye" name="paye_le" type="date" value="${esc(choisi.paye_le || '')}"></div>
      <div class="champ"><label for="ab-debut">Début <span class="requis">*</span></label><input id="ab-debut" name="debut" type="date" value="${esc(choisi.debut || '')}" required></div>
      <div class="champ"><label for="ab-fin">Fin <span class="requis">*</span></label><input id="ab-fin" name="fin" type="date" value="${esc(choisi.fin || '')}" required><small class="aide">Un an par défaut.</small></div>
      <label class="case pleine"><input type="checkbox" name="encart"${choisi.encart ? ' checked' : ''}> Comprend un encart sur les pages publiques jusqu'à la fin</label>
      <div class="champ pleine"><label for="ab-note">Note (visible des gérants)</label><input id="ab-note" name="note" value="${esc(choisi.note || '')}" maxlength="1000" placeholder="Ex. : n° de commande HelloAsso"></div>
      <div class="actions pleine"><button class="bouton" type="submit">Enregistrer</button> <a class="bouton bouton-secondaire" href="#abonnements">Annuler</a>
        ${choisi.id ? '<button type="button" class="lien lien-danger" id="ab-supprimer">Supprimer</button>' : ''}</div>
    </form>` : ''}
    <div class="tableau-conteneur"><table class="tableau">
      <thead><tr><th>Vitrine</th><th>Formule</th><th>Montant</th><th>Période</th><th>État</th><th></th></tr></thead>
      <tbody>${liste.map((a) => {
        const dernier = parVitrine.get(a.vitrine_id) === a;
        const [libelle, classe] = dernier ? etatAbonnement([a]) : ['Ancien', 'badge-vide'];
        return `<tr><td><a href="${esc(lienVitrine(a.partenaires || {}))}" target="_blank">${esc(a.partenaires?.nom || '?')}</a></td>
          <td>${esc(a.formule)}${a.encart ? ' <span class="badge badge-mj">encart</span>' : ''}</td>
          <td>${a.montant != null ? euros(a.montant) : '—'}</td>
          <td>${esc(fmtDateCourte(a.debut))} → ${esc(fmtDateCourte(a.fin))}</td>
          <td><span class="badge ${classe}">${esc(libelle)}</span>${a.rappel_le ? ' <small class="aide" title="Rappel envoyé aux gérants">✉ rappel envoyé</small>' : ''}</td>
          <td><a href="#abonnements/${esc(a.id)}">Modifier</a>${dernier ? ` · <a href="#abonnements/renouveler-${esc(a.id)}">Renouveler</a>` : ''}</td></tr>`;
      }).join('') || '<tr><td colspan="6" class="vide">Aucun abonnement pour l\'instant.</td></tr>'}</tbody>
    </table></div>`;
  const form = document.getElementById('form-abonnement');
  if (!form) return;
  // fin préremplie à un an quand on change le début d'un nouvel abonnement
  if (!choisi.id) form.debut.onchange = () => { form.fin.value = dansUnAnMoinsUnJour(form.debut.value); };
  form.formule.onchange = () => {
    const t = formules.find((x) => x.nom === form.formule.value);
    if (t) form.encart.checked = !!t.encart;
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const f = lireFormulaire(form);
    if (f.fin < f.debut) { toast('La fin doit suivre le début.', 'erreur'); return; }
    action(e.submitter, async () => {
      await api.saveAbonnement({ ...(choisi.id ? { id: choisi.id } : {}), ...f, encart: form.encart.checked });
      location.hash = '#abonnements';
    }, 'Abonnement enregistré.');
  };
  const sup = document.getElementById('ab-supprimer');
  if (sup) sup.onclick = () => {
    if (!confirm('Supprimer cet abonnement ? S\'il comprenait un encart, l\'encart s\'arrête.')) return;
    action(sup, async () => { await api.deleteAbonnement(choisi.id); location.hash = '#abonnements'; }, 'Abonnement supprimé.');
  };
}

// ---------------------------------------------------------------------
//  Lettre d'infos de ForgeRôle (super admin)
// ---------------------------------------------------------------------
const CIBLES_LETTRE_FORGE = { abonnes: 'Abonnés à la lettre d\'infos', tous: 'Tous les comptes (information importante sur le service)' };
async function vueLettres() {
  const [lettres, reglages] = await Promise.all([api.listLettres(), api.getReglages()]);
  const quota = reglages.courriels_par_jour || 280;
  const discordForge = !!reglages.discord_bot?.guild;
  vue.innerHTML = `
    <h1>Lettre d'infos</h1>
    <p class="aide">Un e-mail aux comptes de ForgeRôle${discordForge ? ', et/ou une annonce dans #annonces du Discord de ForgeRôle' : ''}. Pour écrire aux inscrits d'un seul GN, ses orgas passent par « Annonces » dans l'espace du GN.</p>
    <form id="form-lettre" class="formulaire carte">
      ${discordForge ? `<div class="champ"><label for="l-canal">Où publier</label>
        <select id="l-canal" name="canal"><option value="email">Par e-mail seulement</option><option value="les-deux">Par e-mail et dans #annonces sur Discord</option><option value="discord">Dans #annonces sur Discord seulement</option></select>
        <small class="aide">Les serveurs Discord qui suivent #annonces (ceux des GN) reçoivent aussi l'annonce.</small></div>` : ''}
      <div class="champ"><label for="l-cible">Destinataires</label>
        <select id="l-cible" name="cible">${Object.entries(CIBLES_LETTRE_FORGE).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select>
        <small class="aide" id="l-nb"></small></div>
      <div class="champ"><label for="l-sujet">Sujet</label><input id="l-sujet" name="sujet" maxlength="200" required></div>
      <div class="champ"><label for="l-corps">Message</label><textarea data-md id="l-corps" name="corps" rows="10" required></textarea><small>Laissez une ligne vide entre deux paragraphes. Les boutons au-dessus mettent en forme le texte (gras, listes, liens…). Une phrase pour se désabonner est ajoutée à la fin.</small></div>
      <div class="actions"><button class="bouton" type="submit">Envoyer la lettre</button></div>
    </form>
    <section class="carte">
      <h2>À savoir</h2>
      <ul class="aide">
        <li><strong>Abonnés</strong> : les personnes qui ont coché « lettre d'infos de ForgeRôle » à la création de leur compte ou dans leur profil. C'est la seule cible possible pour parler des nouveaux GN ou des nouveautés (règle de la CNIL : il faut leur accord).</li>
        <li><strong>Tous les comptes</strong> : réservé aux informations importantes sur le service (changement des CGU, sécurité, fermeture…), pas à la promotion.</li>
        <li>Au plus ${esc(quota)} e-mails partent par 24 heures (réglable dans <a href="#site/emails">Réglages du site</a>) : au-delà, la suite part les jours suivants, après les e-mails du service. 5 lettres par jour au maximum.</li>
      </ul>
    </section>
    <h2>Lettres envoyées</h2>
    <div class="tableau-conteneur"><table class="tableau">
      <thead><tr><th>Date</th><th>Sujet</th><th>Destinataires</th><th>E-mails</th></tr></thead>
      <tbody>${lettres.map((l) => `<tr><td>${esc(dateHeure(l.created_at))}</td><td>${esc(l.sujet)}</td><td>${esc(CIBLES_LETTRE_FORGE[l.cible] || l.cible)}</td><td>${l.nb}</td></tr>`).join('') || '<tr><td colspan="4" class="vide">Aucune lettre envoyée pour l\'instant.</td></tr>'}</tbody>
    </table></div>`;
  const form = document.getElementById('form-lettre');
  const nb = document.getElementById('l-nb');
  let combien = 0;
  const compter = async () => {
    combien = await api.nbDestinatairesLettre({ cible: form.cible.value }).catch(() => 0);
    const jours = Math.ceil(combien / quota);
    nb.textContent = `${combien} personne(s) recevront cette lettre${jours > 1 ? ` (envoi étalé sur environ ${jours} jours)` : ''}.`;
  };
  form.cible.onchange = compter;
  await compter();
  const champCible = form.cible.closest('.champ');
  if (form.canal) form.canal.onchange = () => { champCible.hidden = form.canal.value === 'discord'; };
  form.onsubmit = (e) => {
    e.preventDefault();
    const d = lireFormulaire(form);
    const canal = d.canal || 'email';
    if (canal !== 'email') {
      if (canal === 'discord') {
        if (!confirm(`Publier « ${d.sujet} » dans #annonces sur Discord ?`)) return;
        action(e.submitter, async () => { await api.discordAnnonceForge(d.sujet, d.corps); form.reset(); champCible.hidden = false; }, 'Annonce envoyée sur Discord : elle arrive dans la minute.');
        return;
      }
    }
    if (!combien) { toast('Personne ne recevrait cette lettre pour l\'instant.', 'erreur'); return; }
    if (!confirm(`Envoyer « ${d.sujet} » à ${combien} personne(s) ? Un e-mail envoyé ne peut pas être rattrapé.`)) return;
    action(e.submitter, async () => {
      const n = await api.envoyerLettre({ cible: d.cible, sujet: d.sujet, corps: d.corps });
      if (canal === 'les-deux') await api.discordAnnonceForge(d.sujet, d.corps);
      toast(`Lettre mise en file pour ${n} personne(s)${canal === 'les-deux' ? ', et annonce envoyée sur Discord' : ''}.`);
      await vueLettres();
    });
  };
}

async function vueGns(ouvert) {
  const [tous, parts, comptes, partenaires] = await Promise.all([api.listGns(), api.listParticipationsToutes(), api.listComptes(null), api.listPartenaires().catch(() => [])]);
  const assos = partenaires.filter((p) => p.genre === 'association').sort((a, b) => a.nom.localeCompare(b.nom));
  const optionsAsso = (sel) => `<option value="">— aucune</option>${assos.map((a) => `<option value="${esc(a.id)}"${sel === a.id ? ' selected' : ''}>${esc(a.nom)}</option>`).join('')}`;
  const nom = (uid) => nomComplet(comptes.find((c) => c.id === uid) || {});
  const de = (g) => parts.filter((x) => x.gn_id === g.id);
  const options = (sel) => Object.entries(STATUTS_GN).map(([k, l]) => `<option value="${k}"${sel === k ? ' selected' : ''}>${esc(l)}</option>`).join('');

  vue.innerHTML = `
    <h1>GN <span class="compteur">${tous.length}</span></h1>
    <p class="aide">Un GN <strong>désactivé</strong> par son ORGA+ n'est plus visible que de vous : réactivez-le ou supprimez-le. Un GN en <strong>brouillon</strong> n'est visible que de son équipe. <strong>Publié</strong>, il apparaît sur l'accueil de ForgeRôle et accepte les inscriptions. <strong>Terminé</strong> (clos par son ORGA+), il passe dans les GN passés et devient en lecture seule, sauf pour ses ORGA+.</p>
    ${ongletsHtml('gns', [['liste', 'Tous les GN'], ['creation', 'Créer un GN']])}
    <div class="tableau-conteneur" data-panneau="liste">
      <table class="tableau">
        <thead><tr><th>GN</th><th>Adresse</th><th>Dates</th><th>Statut</th><th>Association</th><th>Joueurs</th><th>Équipe orga</th><th>Actions</th></tr></thead>
        <tbody>${tous.map((g) => {
          const p = de(g);
          const orga = p.filter((x) => estOrgaRole(x.role));
          return `<tr data-gn="${esc(g.id)}"${g.id === ouvert ? ' class="ligne-active"' : ''}>
            <td><strong>${esc(g.nom)}</strong>${g.id === etat.gnCourant?.id ? ' <small>(ouvert)</small>' : ''}${g.sous_titre ? `<br><small>${esc(g.sous_titre)}</small>` : ''}</td>
            <td><a href="gn.html?g=${encodeURIComponent(g.slug)}" target="_blank">${esc(g.slug)}</a></td>
            <td>${esc(g.date_debut ? fmtDateCourte(g.date_debut) : '—')}</td>
            <td><select class="choix-statut" aria-label="Statut de ${esc(g.nom)}">${options(g.statut)}</select>${g.desactive_le ? `<br><span class="badge badge-desactive" title="Désactivé le ${esc(fmtDateCourte(g.desactive_le))}">Désactivé</span>` : ''}</td>
            <td><select class="choix-asso" aria-label="Association organisatrice de ${esc(g.nom)}">${optionsAsso(g.association_id)}</select></td>
            <td>${p.filter((x) => x.role === 'joueur').length}${g.places_max ? ` / ${g.places_max}` : ''}${g.places_pnj ? `<br><small>PNJ : ${p.filter((x) => x.role === 'pnj').length} / ${g.places_pnj}</small>` : ''}</td>
            <td>${orga.length ? orga.map((x) => `${esc(nom(x.user_id))} ${badgeRole(x.role)}`).join('<br>') : '<span class="vide">personne</span>'}</td>
            <td class="actions-ligne">
              ${g.desactive_le ? '<button type="button" class="lien" data-reactiver>Réactiver</button>' : ''}
              <button type="button" class="lien" data-entrer>Entrer</button>
              <button type="button" class="lien" data-equipe>Équipe orga</button>
              <button type="button" class="lien" data-dupliquer>Dupliquer</button>
              ${g.statut === 'archive' || joursAvant(g.date_fin || g.date_debut) < 0 ? '<button type="button" class="lien" data-suite>Créer la suite</button>' : ''}
              <button type="button" class="lien lien-danger" data-supprimer>Supprimer</button>
            </td>
          </tr>`;
        }).join('')}</tbody>
      </table>
    </div>

    <div id="zone-equipe" data-panneau="liste"></div>

    <section class="carte" id="carte-creation" data-panneau="creation">
      <h2 id="titre-creation">Créer un GN</h2>
      <form id="form-gn" class="formulaire grille">
        <div class="champ"><label for="g-nom">Nom du GN</label><input id="g-nom" name="nom" required></div>
        <div class="champ"><label for="g-slug">Adresse de sa page</label><input id="g-slug" name="slug" required pattern="[a-z0-9\\-]+" placeholder="ex. : brumes-arvel"><small class="aide">gn.html?g=<span id="g-apercu">…</span></small></div>
        <div class="champ pleine"><label for="g-sous">Sous-titre</label><input id="g-sous" name="sous_titre" placeholder="Ex. : GN médiéval-fantastique"></div>
        <div class="champ"><label for="g-debut">Début</label><input id="g-debut" name="date_debut" type="date"></div>
        <div class="champ"><label for="g-fin">Fin</label><input id="g-fin" name="date_fin" type="date"></div>
        <div class="champ"><label for="g-lieu">Lieu</label><input id="g-lieu" name="lieu"></div>
        <div class="champ"><label for="g-places">Places joueurs</label><input id="g-places" name="places_max" type="number" min="1" placeholder="Illimité"></div>
        <div class="champ"><label for="g-statut">Statut</label><select id="g-statut" name="statut">${options('brouillon')}</select></div>
        <div class="champ"><label for="g-asso">Association organisatrice</label><select id="g-asso" name="association_id">${optionsAsso(null)}</select><small class="aide">Affichée sur la page du GN ; le GN apparaît sur la page de l'association.</small></div>
        ${choixFormuleHtml()}
        <div class="champ"><label for="g-modele">Reprendre les règles de</label>
          <select id="g-modele" name="modele"><option value="">— partir de zéro</option>${tous.map((g) => `<option value="${esc(g.id)}">${esc(g.nom)}</option>`).join('')}</select>
          <small class="aide">Copie le budget de points, les archétypes, les compétences (avec leurs prérequis) et les tâches, sans les joueurs.</small></div>
        <div class="champ"><label for="g-suite">Suite de (facultatif)</label>
          <select id="g-suite" name="suite_de"><option value="">— nouveau jeu</option>${tous.map((g) => `<option value="${esc(g.id)}">${esc(g.nom)}</option>`).join('')}</select>
          <small class="aide">Les joueurs pourront reprendre leur perso vivant de ce GN.</small></div>
        <div class="champ"><label for="g-annees">Années écoulées en jeu</label><input id="g-annees" name="annees_ecoulees" type="number" min="0" value="0"><small class="aide">L'âge des persos repris avance d'autant.</small></div>
        <div class="champ"><label for="g-resp">ORGA+ responsable</label>
          <select id="g-resp" name="responsable"><option value="">— plus tard</option>${comptes.slice().sort((a, b) => nomComplet(a).localeCompare(nomComplet(b))).map((c) => `<option value="${esc(c.id)}">${esc(nomComplet(c))} (${esc(c.email)})</option>`).join('')}</select></div>
        <div class="actions pleine"><button class="bouton" type="submit">Créer le GN</button></div>
      </form>
    </section>`;

  const ouvrirOnglet = brancherOnglets();
  const form = document.getElementById('form-gn');
  let slugTouche = false;
  const apercu = () => { document.getElementById('g-apercu').textContent = form.slug.value || '…'; };
  form.nom.oninput = () => { if (!slugTouche) form.slug.value = versAdresse(form.nom.value); apercu(); };
  form.slug.oninput = () => { slugTouche = true; form.slug.value = versAdresse(form.slug.value).replace(/-$/, '') + (form.slug.value.endsWith('-') ? '-' : ''); apercu(); };
  // « Créer ce GN » depuis une demande : formulaire prérempli
  let depuisDemande = null;
  try { depuisDemande = JSON.parse(sessionStorage.getItem('forge-gn-demande') || 'null'); } catch (e) { depuisDemande = null; }
  if (depuisDemande) {
    const det = depuisDemande.details || {};
    form.nom.value = det.nom_gn || '';
    form.slug.value = versAdresse(det.nom_gn || '');
    form.lieu.value = det.lieu || '';
    form.statut.value = 'brouillon';
    const compte = comptes.find((c) => (c.email || '').toLowerCase() === depuisDemande.email);
    if (compte) form.responsable.value = compte.id;
    apercu();
    document.getElementById('titre-creation').textContent = `Créer le GN demandé par ${depuisDemande.nom}`;
    const note = document.createElement('p');
    note.className = 'encart';
    note.innerHTML = `Demande de <strong>${esc(depuisDemande.nom)}</strong> (${esc(depuisDemande.email)})${det.asso ? ` · ${esc(det.asso)}` : ''}${det.dates ? ` · ${esc(det.dates)}` : ''}${det.joueurs ? ` · ${esc(det.joueurs)} joueurs` : ''}.
      ${compte ? 'Son compte est choisi comme ORGA+ responsable.' : 'Cette personne n\'a pas encore de compte : vous la nommerez ORGA+ quand elle en aura créé un.'}
      <button type="button" class="lien" id="annuler-demande">Annuler</button>`;
    form.before(note);
    document.getElementById('annuler-demande').onclick = () => { sessionStorage.removeItem('forge-gn-demande'); ouvrirOnglet('liste'); vueGns(); };
    ouvrirOnglet('creation');
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    const d = lireFormulaire(form);
    const { modele, responsable, formule, ...champs } = d;
    champs.modules = modulesDeFormule(formule);
    Object.keys(champs).forEach((k) => { if (champs[k] === '') champs[k] = null; });
    if (champs.places_max) champs.places_max = Number(champs.places_max);
    champs.annees_ecoulees = Number(champs.annees_ecoulees || 0);
    action(form.querySelector('[type=submit]'), async () => {
      const g = await api.creerGn(champs, modele || null);
      if (responsable) await api.setRoleGn(responsable, 'mjplus', g.id);
      if (depuisDemande) {
        await api.saveDemande(depuisDemande.id, { gn_cree: g.id, statut: 'traitee' });
        sessionStorage.removeItem('forge-gn-demande');
        depuisDemande = null;
      }
      ouvrirOnglet('liste');
      await vueGns(g.id);
    }, 'GN créé.');
  };

  vue.querySelectorAll('tr[data-gn]').forEach((tr) => {
    const g = tous.find((x) => x.id === tr.dataset.gn);
    const statut = tr.querySelector('.choix-statut');
    statut.onchange = () => {
      const msg = { publie: `Publier ${g.nom} ? Il apparaîtra sur l'accueil et tout le monde pourra s'y inscrire.`, archive: `Archiver ${g.nom} ? Il disparaîtra de l'accueil, ses données sont gardées.`, brouillon: `Repasser ${g.nom} en brouillon ? Il ne sera plus visible que de son équipe.` }[statut.value];
      if (!confirm(msg)) { statut.value = g.statut; return; }
      action(statut, async () => { await api.modifierGn(g.id, { statut: statut.value }); g.statut = statut.value; }, 'Statut modifié.')
        .then(() => { statut.value = g.statut; });
    };
    const asso = tr.querySelector('.choix-asso');
    asso.onchange = () => action(asso, async () => { await api.modifierGn(g.id, { association_id: asso.value || null }); g.association_id = asso.value || null; }, 'Association enregistrée.')
      .then(() => { asso.value = g.association_id || ''; });
    tr.querySelector('[data-entrer]').onclick = () => { api.choisirGn(g.id); location.hash = 'accueil'; location.reload(); };
    tr.querySelector('[data-equipe]').onclick = () => dessinerEquipe(g);
    const reactiver = tr.querySelector('[data-reactiver]');
    if (reactiver) {
      reactiver.onclick = () => {
        if (!confirm(`Réactiver ${g.nom} ? Il redevient visible de son équipe et, s'il est publié, de tout le monde.`)) return;
        action(reactiver, async () => { await api.desactiverGn(g.id, false); await vueGns(g.id); }, 'GN réactivé.');
      };
    }
    const suite = tr.querySelector('[data-suite]');
    if (suite) {
      suite.onclick = () => {
        form.reset();
        form.nom.value = `${g.nom} II`;
        form.slug.value = versAdresse(`${g.slug}-2`);
        form.sous_titre.value = g.sous_titre || '';
        form.lieu.value = g.lieu || '';
        form.modele.value = g.id;
        form.suite_de.value = g.id;
        form.annees_ecoulees.value = 1;
        form.statut.value = 'brouillon';
        slugTouche = true;
        apercu();
        document.getElementById('titre-creation').textContent = `Créer la suite de ${g.nom}`;
        ouvrirOnglet('creation');
        form.nom.focus();
      };
    }
    tr.querySelector('[data-dupliquer]').onclick = () => {
      form.reset();
      form.nom.value = `${g.nom} (copie)`;
      form.slug.value = versAdresse(`${g.slug}-copie`);
      form.sous_titre.value = g.sous_titre || '';
      form.lieu.value = g.lieu || '';
      form.modele.value = g.id;
      form.statut.value = 'brouillon';
      slugTouche = true;
      apercu();
      document.getElementById('titre-creation').textContent = `Dupliquer ${g.nom}`;
      ouvrirOnglet('creation');
      form.nom.focus();
    };
    tr.querySelector('[data-supprimer]').onclick = async (e) => {
      const tape = prompt(`Supprimer définitivement ${g.nom} avec ses fiches, BG, documents, tâches et annonces ? Les comptes des joueurs sont gardés.\n\nPour confirmer, tapez le nom du GN :`);
      if (tape == null) return;
      if (tape.trim() !== g.nom) { toast('Le nom ne correspond pas : rien n\'a été supprimé.', 'erreur'); return; }
      const mdp = await demanderMotDePasse(`Supprimer ${g.nom}`, 'Cette suppression est définitive. Retapez votre mot de passe pour confirmer.');
      if (mdp == null) return;
      action(e.target, async () => {
        await api.verifierMotDePasse(mdp);
        await api.supprimerGn(g.id);
        if (g.id === etat.gnCourant?.id) { location.hash = 'jeux'; location.reload(); return; }
        await vueGns();
      }, 'GN supprimé.');
    };
  });

  function dessinerEquipe(g) {
    vue.querySelectorAll('tr[data-gn]').forEach((x) => x.classList.toggle('ligne-active', x.dataset.gn === g.id));
    const orga = de(g).filter((x) => estOrgaRole(x.role));
    const zone = document.getElementById('zone-equipe');
    zone.innerHTML = `
      <section class="carte">
        <h2>Équipe orga de ${esc(g.nom)}</h2>
        ${orga.length ? `<ul class="liste-equipe">${orga.map((x) => `
          <li data-user="${esc(x.user_id)}">${esc(nom(x.user_id))}
            <select class="choix-role-orga" aria-label="Rôle de ${esc(nom(x.user_id))}">
              ${['mj', 'mjplus', 'joueur', 'pnj'].map((r) => `<option value="${r}"${x.role === r ? ' selected' : ''}>${esc(ROLES_GN[r])}</option>`).join('')}
              <option value="">Retirer de ce GN</option>
            </select></li>`).join('')}</ul>` : '<p class="vide">Personne pour l\'instant.</p>'}
        <form id="form-ajout-orga" class="formulaire en-ligne">
          <select name="user" aria-label="Personne à ajouter" required><option value="">Ajouter quelqu'un…</option>
            ${comptes.filter((c) => !orga.some((x) => x.user_id === c.id)).sort((a, b) => nomComplet(a).localeCompare(nomComplet(b))).map((c) => `<option value="${esc(c.id)}">${esc(nomComplet(c))} (${esc(c.email)})</option>`).join('')}</select>
          <select name="role" aria-label="Rôle"><option value="mj">ORGA</option><option value="mjplus">ORGA+</option><option value="joueur">Joueur</option></select>
          <button class="bouton" type="submit">Ajouter à l'équipe</button>
        </form>
      </section>`;
    zone.querySelectorAll('[data-user]').forEach((li) => {
      const sel = li.querySelector('select');
      sel.onchange = () => action(sel, async () => {
        await api.setRoleGn(li.dataset.user, sel.value || null, g.id);
        await vueGns(g.id);
      }, 'Équipe mise à jour.');
    });
    const f = document.getElementById('form-ajout-orga');
    f.onsubmit = (e) => {
      e.preventDefault();
      action(f.querySelector('[type=submit]'), async () => {
        await api.setRoleGn(f.user.value, f.role.value, g.id);
        await vueGns(g.id);
      }, 'Ajouté à l\'équipe.');
    };
    zone.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  if (ouvert && tous.some((g) => g.id === ouvert)) dessinerEquipe(tous.find((g) => g.id === ouvert));
}

const DROITS = [
  ['Voir les joueurs', 'ses joueurs (tous si confié)', 'tous', 'tous'],
  ['Fiche perso, fiche secrète, archétype, compétences (dans le budget)', 'ses joueurs (tous si confié)', 'tous', 'tous'],
  ['Dépasser le budget de points (avec note)', false, true, true],
  ['Validation « ORGA référent » des fiches et BG', 'ses joueurs', 'ses joueurs', 'ses joueurs'],
  ['Validation « ORGA+ » des fiches et BG', false, true, true],
  ['Déposer des BG et des documents', true, true, true],
  ['Voir et valider les inscriptions (infos personnelles)', 'si confié', true, true],
  ['Attribuer les ORGA référents', false, true, true],
  ['Supprimer des documents et des BG', 'si confié', true, true],
  ['Publier des annonces', 'si confié', true, true],
  ['Modifier la date, le lieu et la page du GN', false, true, true],
  ['Créer archétypes et compétences, régler coûts et points', 'si confié', true, true],
  ['Gérer les tâches des joueurs et la page équipe', false, true, true],
  ['Répondre aux questions des joueurs du GN', 'si confié', true, true],
  ['Créer les groupes et factions, y placer les joueurs', 'si confié', true, true],
  ['Confier des responsabilités à un ORGA (inscriptions, annonces, règles, questions, suppressions, groupes)', false, true, true],
  ['Gérer les comptes (rôles dans chaque GN, suppression)', false, false, true],
  ['Créer les GN et nommer leur équipe orga', false, false, true],
];

function dateHeure(d) {
  if (!d) return '—';
  return new Date(d).toLocaleString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

async function vueAdmin(recherche) {
  const [comptes, parts, tous, relances] = await Promise.all([api.listComptes(null), api.listParticipationsToutes(), api.listGns(), api.listRelances().catch(() => [])]);
  const relanceDe = new Map(relances.map((x) => [x.user_id, x]));
  const nomGn = (id) => tous.find((g) => g.id === id)?.nom || '?';
  const gnsDe = (c) => parts.filter((x) => x.user_id === c.id);
  const jamais = comptes.filter((c) => !c.last_sign_in_at).length;
  const nonConfirmes = comptes.filter((c) => !c.email_confirmed_at).length;
  const sansGn = comptes.filter((c) => !gnsDe(c).length).length;
  const orgas = comptes.filter((c) => gnsDe(c).some((x) => estOrgaRole(x.role))).length;

  vue.innerHTML = `
    <h1>Comptes</h1>
    <p class="aide">Tous les comptes de ForgeRôle. Les rôles ORGA et ORGA+ se donnent GN par GN, dans <a href="#gns">GN</a> (bouton « Équipe orga »).</p>
    ${ongletsHtml('comptes', [['liste', 'Tous les comptes'], ['droits', 'Qui peut faire quoi ?']])}
    <div class="tuiles" data-panneau="liste">
      <div class="tuile"><span class="tuile-valeur">${comptes.length}</span><span class="tuile-libelle">comptes</span></div>
      <div class="tuile"><span class="tuile-valeur">${orgas}</span><span class="tuile-libelle">organisateurs (ORGA ou ORGA+ d'au moins un GN)</span></div>
      <div class="tuile"><span class="tuile-valeur">${comptes.filter((c) => c.super_admin).length}</span><span class="tuile-libelle">admin(s) ForgeRôle</span></div>
      <div class="tuile"><span class="tuile-valeur">${sansGn}</span><span class="tuile-libelle">inscrits à aucun GN</span></div>
      <div class="tuile"><span class="tuile-valeur">${jamais}</span><span class="tuile-libelle">jamais connectés</span></div>
      <div class="tuile"><span class="tuile-valeur">${nonConfirmes}</span><span class="tuile-libelle">e-mails non confirmés</span></div>
      <div class="tuile"><span class="tuile-valeur">${relances.length}</span><span class="tuile-libelle">relancés pour inactivité (2 ans sans connexion)</span></div>
    </div>

    <div class="barre-outils" data-panneau="liste">
      <input type="search" id="recherche" placeholder="Rechercher un nom ou un e-mail…" aria-label="Rechercher" value="${esc(recherche || '')}">
      <select id="filtre-role" aria-label="Filtrer"><option value="">Tous les comptes</option>
        <optgroup label="Par GN">${tous.map((g) => `<option value="gn:${esc(g.id)}">${esc(g.nom)}</option>`).join('')}</optgroup>
        <option value="orga">Organisateurs</option><option value="aucun">Inscrits à aucun GN</option><option value="super">Admin ForgeRôle</option></select>
      <button type="button" class="bouton bouton-secondaire" id="export-comptes">Exporter les comptes</button>
    </div>
    <div class="tableau-conteneur" data-panneau="liste">
      <table class="tableau">
        <thead><tr><th data-tri="nom">Nom</th><th data-tri="email">E-mail</th><th data-tri="gns">GN et rôles</th><th data-tri="super">Admin ForgeRôle</th><th data-tri="inscrit">Inscrit le</th><th data-tri="connexion">Dernière connexion</th><th>Actions</th></tr></thead>
        <tbody id="lignes"></tbody>
      </table>
    </div>

    <section class="carte" data-panneau="droits">
      <h2>Qui peut faire quoi ?</h2>
      <div class="tableau-conteneur">
        <table class="tableau tableau-droits">
          <thead><tr><th></th><th>ORGA</th><th>ORGA+</th><th>Admin ForgeRôle</th></tr></thead>
          <tbody>${DROITS.map(([l, ...d]) => `<tr><td>${esc(l)}</td>${d.map((v) => `<td>${v === true ? '✔' : v ? esc(v) : '—'}</td>`).join('')}</tr>`).join('')}</tbody>
        </table>
      </div>
      <p class="aide">Les rôles ORGA et ORGA+ sont donnés GN par GN : une même personne peut être ORGA+ sur un jeu et joueur sur un autre. Les joueurs ne voient que leurs propres données, et rien ne passe d'un GN à l'autre. Ces règles sont appliquées par la base de données elle-même, pas seulement par l'affichage.</p>
    </section>`;

  const tbody = document.getElementById('lignes');
  brancherOnglets();
  const champRecherche = document.getElementById('recherche');
  const filtre = document.getElementById('filtre-role');
  const etatTri = { cle: 'nom', sens: 'asc' };
  const trier = brancherTri(vue.querySelector('.tableau'), {
    nom: (c) => `${c.nom || ''} ${c.prenom || ''}`.trim().toLowerCase(),
    email: (c) => c.email,
    gns: (c) => gnsDe(c).map((x) => nomGn(x.gn_id)).sort().join(', '),
    super: (c) => (c.super_admin ? 0 : 1),
    inscrit: (c) => c.created_at,
    connexion: (c) => c.last_sign_in_at,
  }, etatTri, () => dessiner());

  const dessiner = () => {
    const f = champRecherche.value.trim().toLowerCase();
    const r = filtre.value;
    const garde = (c) => {
      const p = gnsDe(c);
      if (!r) return true;
      if (r === 'super') return c.super_admin;
      if (r === 'aucun') return !p.length;
      if (r === 'orga') return p.some((x) => estOrgaRole(x.role));
      return p.some((x) => x.gn_id === r.slice(3));
    };
    const liste = trier(comptes.filter((c) => garde(c) && (!f || [nomComplet(c), c.email].join(' ').toLowerCase().includes(f))));
    tbody.innerHTML = liste.length ? liste.map((c) => {
      const cEstMoi = c.id === moi().id;
      const p = gnsDe(c);
      return `<tr data-id="${esc(c.id)}">
        <td>${esc(nomComplet(c))}${cEstMoi ? ' <small>(vous)</small>' : ''}</td>
        <td>${esc(c.email)}${c.email_confirmed_at ? '' : '<br><span class="badge badge-soumis">non confirmé</span>'}</td>
        <td>${p.length ? p.map((x) => `${esc(nomGn(x.gn_id))} <span class="badge${estOrgaRole(x.role) ? ' badge-mj' : ''}">${esc(ROLES_GN[x.role])}</span>`).join('<br>') : '<span class="vide">aucun</span>'}</td>
        <td><input type="checkbox" class="choix-super" aria-label="${esc(nomComplet(c))} est admin ForgeRôle"${c.super_admin ? ' checked' : ''}${cEstMoi ? ' disabled' : ''}></td>
        <td>${esc(fmtDateCourte(c.created_at))}</td>
        <td>${esc(dateHeure(c.last_sign_in_at))}${relanceDe.has(c.id) ? `<br><span class="badge badge-attente" title="Relancé le ${esc(fmtDateCourte(relanceDe.get(c.id).relance1_le))}">Suppression prévue le ${esc(fmtDateCourte(relanceDe.get(c.id).suppression_prevue + 'T12:00:00'))}</span>` : ''}</td>
        <td class="actions-ligne">
          <button type="button" class="lien" data-mdp>Envoyer un lien de mot de passe</button>
          ${cEstMoi ? '' : '<button type="button" class="lien lien-danger" data-supprimer>Supprimer</button>'}
        </td>
      </tr>`;
    }).join('') : '<tr><td colspan="7" class="vide">Aucun compte trouvé.</td></tr>';

    tbody.querySelectorAll('tr[data-id]').forEach((tr) => {
      const c = comptes.find((x) => x.id === tr.dataset.id);
      const sup = tr.querySelector('.choix-super');
      sup.onchange = () => {
        const oui = sup.checked;
        const msg = oui
          ? `Nommer ${nomComplet(c)} admin ForgeRôle ? Cette personne aura tous les droits sur tous les GN et sur les comptes.`
          : `Retirer le statut d’admin ForgeRôle à ${nomComplet(c)} ?`;
        if (!confirm(msg)) { sup.checked = !oui; return; }
        action(sup, async () => { await api.setSuperAdmin(c.id, oui); c.super_admin = oui; }, 'Statut modifié.')
          .then(() => { sup.checked = !!c.super_admin; });
      };
      tr.querySelector('[data-mdp]').onclick = async (e) => {
        const jeton = await demanderJetonAntiRobot(`Lien de mot de passe pour ${nomComplet(c)}`);
        if (jeton === null) return;
        action(e.target, () => api.resetPassword(c.email, jeton), `Lien de réinitialisation envoyé à ${c.email}.`);
      };
      const btn = tr.querySelector('[data-supprimer]');
      if (btn) {
        btn.onclick = async () => {
          if (!confirm(`Supprimer définitivement le compte de ${nomComplet(c)} (${c.email}) ? Son profil, ses personnages et ses BG dans tous les GN seront effacés.`)) return;
          const mdp = await demanderMotDePasse(`Supprimer le compte de ${nomComplet(c)}`, 'Cette suppression est définitive. Retapez votre mot de passe pour confirmer.');
          if (mdp == null) return;
          action(btn, async () => {
            await api.verifierMotDePasse(mdp);
            await api.deleteAccount(c.id);
            await vueAdmin(champRecherche.value);
          }, 'Compte supprimé.');
        };
      }
    });
  };
  dessiner();
  champRecherche.oninput = dessiner;
  filtre.onchange = dessiner;
  document.getElementById('export-comptes').onclick = () => {
    telechargerCsv([['Prénom', 'Nom', 'E-mail', 'GN et rôles', 'Admin ForgeRôle', 'Inscrit le', 'Dernière connexion'],
      ...comptes.map((c) => [c.prenom, c.nom, c.email, gnsDe(c).map((x) => `${nomGn(x.gn_id)} (${ROLES_GN[x.role]})`).join(', '), c.super_admin ? 'oui' : '', fmtDateCourte(c.created_at), dateHeure(c.last_sign_in_at)])], `comptes-${new Date().toISOString().slice(0, 10)}.csv`);
  };
}

export { vueTableau, vueSite, vueAbonnements, vueLettres, vueGns, vueAdmin };
