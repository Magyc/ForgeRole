// Vitrines des partenaires et des associations : « Ma vitrine », présence sur les GN, annuaire et validation (Admin ForgeRôle).
// Chargé à la demande par espace.js, à la première ouverture d'une de ces pages.
import {
  esc, fmtDateCourte, euros, etatAbonnement, tarifsPour, joursAvant, encartActif, toast, action, lireFormulaire, nomComplet, redimensionnerImage,
  CATEGORIES_PARTENAIRE, GENRES_VITRINE, lienVitrine, texteEnParagraphes, STATUTS_GN, modulesActifs, choixFormuleHtml, modulesDeFormule, TYPES_EVENEMENT, datesEvenement,
} from './ui.js?v=122';

// Version du fichier : espace.js recharge la page si elle n'est pas la sienne (site mis à jour entre-temps)
export const VERSION = '?v=122';

// Fourni par espace.js au chargement. etat : ce qui change en cours de route (GN ouvert, compteurs du menu…)
let api, vue, etat, ongletsHtml, brancherOnglets, lignesHtml, lireLignes, mod, dessinerMenu;
export function brancher(partage) {
  ({ api, vue, etat, ongletsHtml, brancherOnglets, lignesHtml, lireLignes, mod, dessinerMenu } = partage);
}

// Onglet « Abonnement » de Ma vitrine (gérants) : état, historique, formules et liens de paiement
async function abonnementVitrineHtml(v) {
  const r = etat.reglagesForge;
  if (!r.abonnements_actifs) return '';
  const abonnements = await api.abonnementsVitrine(v.id).catch(() => []);
  const [libelle, classe, dernier] = etatAbonnement(abonnements);
  const formules = tarifsPour(r, v.genre);
  return `
    <section class="carte panneau" data-panneau="abonnement">
      <h2>Mon abonnement</h2>
      <p><span class="badge ${classe}">${esc(libelle)}</span>${dernier ? ` · ${esc(dernier.formule)}${dernier.encart ? ', avec encart sur les pages publiques' : ''}` : ''}</p>
      <p class="aide">Votre vitrine reste en ligne et gratuite quoi qu'il arrive.${dernier?.encart ? ' À la fin de l\'abonnement, seul l\'encart s\'arrête.' : ''} Un rappel vous est envoyé par e-mail 30 jours avant la fin.</p>
      ${dernier?.note ? `<p class="aide">Note : ${esc(dernier.note)}</p>` : ''}
      ${formules.length ? `<h3>${dernier ? 'Renouveler ou changer de formule' : 'Les formules'}</h3>
      <div class="grille-tarifs">${formules.map((t) => `
        <article class="carte tarif"><h3>${esc(t.nom)}</h3><p class="tarif-prix">${esc(t.prix || 'Sur demande')}</p>
          ${t.encart ? '<p><span class="etiquette ok">Encart sur les pages publiques</span></p>' : ''}
          ${t.description ? `<p>${esc(t.description)}</p>` : ''}
          ${/^https:\/\//.test(t.url || '') ? `<a class="bouton" href="${esc(t.url)}" target="_blank" rel="noopener">Payer sur HelloAsso ↗</a>` : '<p class="aide"><a href="contact.html?motif=partenariat" target="_blank">Nous écrire</a></p>'}
        </article>`).join('')}</div>
      <p class="aide">Le paiement se fait sur HelloAsso (ForgeRôle ne voit aucune donnée bancaire). L'équipe active ensuite votre formule ici, sous quelques jours. <a href="tarifs.html" target="_blank">Voir la page Tarifs</a>.</p>` : '<p class="aide">Pas de formule proposée pour l\'instant.</p>'}
      ${abonnements.length > 1 ? `<details><summary>Historique (${abonnements.length})</summary><ul>${abonnements.map((a) => `<li>${esc(a.formule)} : ${esc(fmtDateCourte(a.debut))} → ${esc(fmtDateCourte(a.fin))}${a.montant != null ? `, ${euros(a.montant)}` : ''}</li>`).join('')}</ul></details>` : ''}
    </section>`;
}

// ---------------------------------------------------------------------
//  Partenaires (super admin) : annuaire public et encarts sur les pages publiques
// ---------------------------------------------------------------------
const dansUnAn = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
};
function etatEncart(p) {
  if (!p.encart_jusqu_au) return '<span class="aide">—</span>';
  if (!encartActif(p)) return `<span class="badge badge-vide">Terminé le ${esc(fmtDateCourte(p.encart_jusqu_au))}</span>`;
  const j = joursAvant(p.encart_jusqu_au);
  return `<span class="badge ${j <= 30 ? 'badge-attente' : 'badge-valide'}">Jusqu'au ${esc(fmtDateCourte(p.encart_jusqu_au))}</span>`;
}

async function vuePartenaires(ouvert) {
  const [liste, gerants, comptes, aValider] = await Promise.all([api.listPartenaires(), api.listGerants().catch(() => []),
    api.listComptes(null).catch(() => []), api.listVitrinesAValider().catch(() => [])]);
  const compte = (uid) => comptes.find((x) => x.id === uid) || {};
  const gerantsDe = (pid) => gerants.filter((g) => g.vitrine_id === pid);
  let prerempli = null;
  try { prerempli = JSON.parse(sessionStorage.getItem('forge-partenaire-demande') || 'null'); } catch (e) { prerempli = null; }
  sessionStorage.removeItem('forge-partenaire-demande');
  const choisi = ouvert === 'nouveau' ? { actif: true, categorie: 'autre', genre: 'partenaire', ...(prerempli || {}) } : liste.find((p) => p.id === ouvert) || null;
  const options = (sel) => Object.entries(CATEGORIES_PARTENAIRE).map(([k, l]) => `<option value="${k}"${sel === k ? ' selected' : ''}>${esc(l)}</option>`).join('');
  vue.innerHTML = `
    <h1>Partenaires et associations</h1>
    <p class="aide">Artisans, costumiers, lieux, boutiques, affiliés et associations : chacun a sa <strong>page dédiée</strong> et apparaît dans l'<a href="partenaires.html" target="_blank">annuaire public</a>. Donnez-leur un ou plusieurs <strong>gérants</strong> (comptes ForgeRôle) : ils modifient eux-mêmes leur page depuis « Ma vitrine », et vous validez chaque modification dans <a href="#vitrines">Vitrines à valider</a>${aValider.length ? ` <span class="compteur">${aValider.length}</span>` : ''}. Avec un <strong>encart</strong> (forfait annuel), un partenaire est aussi mis en avant, à tour de rôle, en bas des pages publiques. Jamais dans les espaces joueurs ou orgas, et sans aucun cookie ni suivi des clics.</p>
    ${choisi ? '' : '<p><a class="bouton" href="#partenaires/nouveau">Ajouter un partenaire ou une association</a></p>'}
    ${choisi ? `
    <form id="form-partenaire" class="formulaire grille carte">
      <h2 class="pleine">${choisi.id ? `Modifier « ${esc(choisi.nom)} »` : 'Nouvelle vitrine'}</h2>
      <div class="champ"><label for="p-genre">Type</label><select id="p-genre" name="genre">${Object.entries(GENRES_VITRINE).map(([k, l]) => `<option value="${k}"${(choisi.genre || 'partenaire') === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
      <div class="champ"><label for="p-nom">Nom <span class="requis">*</span></label><input id="p-nom" name="nom" value="${esc(choisi.nom || '')}" maxlength="120" required></div>
      <div class="champ" id="p-champ-cat"><label for="p-cat">Catégorie</label><select id="p-cat" name="categorie">${options(choisi.categorie || 'autre')}</select></div>
      <div class="champ"><label for="p-slug">Adresse de la page</label><input id="p-slug" name="slug" value="${esc(choisi.slug || '')}" pattern="[a-z0-9\\-]{2,80}" placeholder="Tirée du nom si vide"><small class="aide">vitrine.html?v=…${choisi.slug ? ` · <a href="${esc(lienVitrine(choisi))}" target="_blank">voir la page</a>` : ''}</small></div>
      <div class="champ"><label for="p-ville">Ville ou région</label><input id="p-ville" name="ville" value="${esc(choisi.ville || '')}" maxlength="120"></div>
      <div class="champ"><label for="p-site">Site web</label><input id="p-site" name="site_url" type="url" value="${esc(choisi.site_url || '')}" placeholder="https://…"></div>
      <div class="champ pleine"><label for="p-accroche">Accroche</label><input id="p-accroche" name="accroche" value="${esc(choisi.accroche || '')}" maxlength="160" placeholder="Une phrase : ce qu'ils font"><small>Affichée dans l'encart (160 caractères maximum).</small></div>
      <div class="champ pleine"><label for="p-desc">Présentation</label><textarea data-md id="p-desc" name="description" rows="4" maxlength="5000">${esc(choisi.description || '')}</textarea></div>
      <div class="champ"><label for="p-logo">Logo</label>
        ${choisi.logo_url ? `<p class="apercu-image"><img src="${esc(choisi.logo_url)}" alt="Logo actuel" class="apercu-logo"> <label><input type="checkbox" name="retirer_logo"> Retirer</label></p>` : ''}
        <input id="p-logo" name="logo" type="file" accept="image/*"><small>Carré de préférence, réduit automatiquement.</small></div>
      <div class="champ"><label for="p-encart">Encart sur les pages publiques jusqu'au</label>
        <div class="en-ligne"><input id="p-encart" name="encart_jusqu_au" type="date" value="${esc(choisi.encart_jusqu_au || '')}">
        <button type="button" class="lien" id="p-un-an">Forfait d'un an à partir d'aujourd'hui</button></div>
        <small>Vide : présent dans l'annuaire seulement.</small></div>
      <div class="champ pleine"><label class="case"><input type="checkbox" name="actif"${choisi.actif !== false ? ' checked' : ''}> Visible dans l'annuaire</label></div>
      <div class="champ pleine" id="p-champ-gn"><label class="case"><input type="checkbox" name="peut_creer_gn"${choisi.peut_creer_gn ? ' checked' : ''}> Cette association peut créer elle-même ses GN</label>
        <small>Ses gérants créent des GN rattachés à l'association (en brouillon, avec eux comme ORGA+) et peuvent les publier.</small></div>
      <div class="actions pleine"><a class="bouton bouton-secondaire" href="#partenaires">Annuler</a><button class="bouton" type="submit">Enregistrer</button>
        ${choisi.id ? '<button type="button" class="lien lien-danger" id="p-suppr">Supprimer</button>' : ''}</div>
    </form>
    ${choisi.id ? `
    <section class="carte" id="p-gerants">
      <h2>Gérants de la page</h2>
      <p class="aide">Ils voient « Ma vitrine » dans leur menu et proposent des modifications, que vous validez.</p>
      ${gerantsDe(choisi.id).length ? `<ul>${gerantsDe(choisi.id).map((g) => `<li>${esc(nomComplet(compte(g.user_id)) || '?')} <small class="aide">${esc(compte(g.user_id).email || '')}</small>
        <button type="button" class="lien lien-danger" data-retirer-gerant="${esc(g.user_id)}">Retirer</button></li>`).join('')}</ul>` : '<p class="vide">Aucun gérant : vous êtes seul à pouvoir modifier cette page.</p>'}
      <form id="form-gerant" class="formulaire en-ligne">
        <select name="user_id" aria-label="Compte à nommer gérant" required><option value="">Choisir un compte…</option>${comptes.filter((x) => !gerantsDe(choisi.id).some((g) => g.user_id === x.id))
          .sort((a, b) => nomComplet(a).localeCompare(nomComplet(b))).map((x) => `<option value="${esc(x.id)}"${choisi.gerant_propose === x.id ? ' selected' : ''}>${esc(nomComplet(x))} (${esc(x.email)})</option>`).join('')}</select>
        <button class="bouton bouton-secondaire" type="submit">Nommer gérant</button>
      </form>
    </section>` : ''}` : ''}
    <div class="tableau-conteneur"><table class="tableau">
      <thead><tr><th>Nom</th><th>Type</th><th>Ville</th><th>Gérants</th><th>Encart</th><th>Annuaire</th><th></th></tr></thead>
      <tbody>${liste.map((p) => `<tr${choisi?.id === p.id ? ' class="ligne-active"' : ''}>
        <td><strong>${esc(p.nom)}</strong> <a href="${esc(lienVitrine(p))}" target="_blank" class="aide">page</a>${p.site_url ? ` · <a href="${esc(p.site_url)}" target="_blank" rel="noopener" class="aide">site ↗</a>` : ''}
          ${aValider.some((b) => b.vitrine_id === p.id) ? `<br><a href="#vitrines/${esc(p.id)}" class="badge badge-attente">Modifications à valider</a>` : ''}</td>
        <td>${p.genre === 'association' ? `Association${p.peut_creer_gn ? '<br><small class="aide">crée ses GN</small>' : ''}` : esc(CATEGORIES_PARTENAIRE[p.categorie] || p.categorie)}</td>
        <td>${esc(p.ville || '')}</td>
        <td>${gerantsDe(p.id).map((g) => esc(nomComplet(compte(g.user_id)) || '?')).join('<br>') || '<span class="vide">—</span>'}</td>
        <td>${etatEncart(p)}</td>
        <td>${p.actif !== false ? '<span class="badge badge-valide">Visible</span>' : '<span class="badge badge-vide">Masqué</span>'}</td>
        <td><a href="#partenaires/${esc(p.id)}">Modifier</a></td></tr>`).join('') || '<tr><td colspan="7" class="vide">Aucun partenaire pour l\'instant.</td></tr>'}</tbody>
    </table></div>`;
  const form = document.getElementById('form-partenaire');
  if (!form) return;
  if (prerempli) form.insertAdjacentHTML('afterbegin', `<p class="encart pleine">Fiche préremplie à partir de la demande de partenariat : relisez-la avant d'enregistrer.${prerempli.gerant_propose ? ' Le demandeur a un compte : il deviendra gérant de la page.' : ''}</p>`);
  // une association n'a pas de catégorie ; seule une association peut créer ses GN
  const selonGenre = () => {
    const asso = form.genre.value === 'association';
    document.getElementById('p-champ-cat').hidden = asso;
    document.getElementById('p-champ-gn').hidden = !asso;
  };
  form.genre.onchange = selonGenre;
  selonGenre();
  const formGerant = document.getElementById('form-gerant');
  if (formGerant) {
    formGerant.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, async () => { await api.ajouterGerant(choisi.id, formGerant.user_id.value); await vuePartenaires(choisi.id); }, 'Gérant nommé : « Ma vitrine » apparaît dans son menu.');
    };
  }
  vue.querySelectorAll('[data-retirer-gerant]').forEach((b) => {
    b.onclick = () => {
      if (!confirm('Retirer ce gérant ? Il ne pourra plus modifier la page.')) return;
      action(b, async () => { await api.retirerGerant(choisi.id, b.dataset.retirerGerant); await vuePartenaires(choisi.id); }, 'Gérant retiré.');
    };
  });
  document.getElementById('p-un-an').onclick = () => { form.encart_jusqu_au.value = dansUnAn(); };
  form.onsubmit = (e) => {
    e.preventDefault();
    const d = lireFormulaire(form);
    const site = (d.site_url || '').trim();
    if (site && !/^https?:\/\//.test(site)) { toast('Le site doit commencer par https://', 'erreur'); return; }
    const asso = d.genre === 'association';
    const champs = {
      ...(choisi.id ? { id: choisi.id } : {}),
      nom: d.nom.trim(), genre: d.genre, categorie: asso ? 'association' : d.categorie, ville: d.ville || null, site_url: site || null, accroche: d.accroche || null,
      description: d.description || null, encart_jusqu_au: d.encart_jusqu_au || null, actif: form.actif.checked,
      slug: d.slug || choisi.slug || null, peut_creer_gn: asso && form.peut_creer_gn.checked,
    };
    action(e.submitter, async () => {
      let logo;
      if (form.retirer_logo?.checked) logo = null;
      if (form.logo.files[0]) logo = await redimensionnerImage(form.logo.files[0], 300, 'image/png');
      const pid = await api.savePartenaire(champs, logo);
      if (!choisi.id && choisi.gerant_propose && pid) await api.ajouterGerant(pid, choisi.gerant_propose);
      location.hash = choisi.id ? '#partenaires' : `#partenaires/${pid}`;
    }, 'Vitrine enregistrée.');
  };
  const suppr = document.getElementById('p-suppr');
  if (suppr) {
    suppr.onclick = () => {
      if (!confirm(`Supprimer « ${choisi.nom} » de l'annuaire ? Pour le cacher seulement, décochez plutôt « Visible dans l'annuaire ».`)) return;
      action(suppr, async () => { await api.deletePartenaire(choisi.id); location.hash = '#partenaires'; }, 'Partenaire supprimé.');
    };
  }
}

// ---------------------------------------------------------------------
//  Vitrines : « Ma vitrine » (gérants d'un partenaire ou d'une association)
//  et « Vitrines à valider » (super admin). Chaque modification est validée.
// ---------------------------------------------------------------------
const STATUTS_VITRINE = {
  brouillon: ['Brouillon pas encore soumis', 'badge-vide'],
  soumis: ['Soumis : en attente de validation', 'badge-attente'],
  refuse: ['Refusé : à corriger puis soumettre à nouveau', 'badge-refuse'],
};
let vueMaVitrineLocale = null; // version modifiée à l'écran, pas encore enregistrée
const CHAMPS_VERSION = ['nom', 'categorie', 'ville', 'site_url', 'accroche', 'description', 'logo_chemin', 'banniere_chemin', 'accent', 'contenu'];
const versionEnLigne = (v) => Object.fromEntries(CHAMPS_VERSION.map((k) => [k, k === 'contenu' ? structuredClone(v.contenu || {}) : v[k] ?? null]));

async function vueMaVitrine(ouverte) {
  if (!ouverte && etat.mesVitrines.length > 1) {
    vue.innerHTML = `
      <h1>Mes vitrines</h1>
      <p class="aide">Les pages que vous gérez sur ForgeRôle. Vos modifications sont publiées après validation par l'équipe de ForgeRôle.</p>
      <div class="grille-partenaires">${etat.mesVitrines.map((v) => `
        <article class="carte partenaire">
          <h3><a href="#ma-vitrine/${esc(v.id)}">${esc(v.nom)}</a></h3>
          <small class="aide">${esc(GENRES_VITRINE[v.genre] || 'Partenaire')}</small>
          ${v.brouillon ? `<p><span class="badge ${STATUTS_VITRINE[v.brouillon.statut][1]}">${esc(STATUTS_VITRINE[v.brouillon.statut][0])}</span></p>` : '<p class="aide">Aucune modification en cours.</p>'}
        </article>`).join('')}</div>`;
    return;
  }
  const v = etat.mesVitrines.find((x) => x.id === ouverte) || etat.mesVitrines[0];
  const asso = v.genre === 'association';
  const brouillon = await api.getBrouillonVitrine(v.id);
  // version de travail : celle qu'on vient de modifier sans l'enregistrer (ajout de ligne ou d'image),
  // sinon le brouillon s'il existe, sinon la version en ligne
  const locale = vueMaVitrineLocale?.id === v.id ? vueMaVitrineLocale.donnees : null;
  const d = locale || (brouillon ? structuredClone(brouillon.donnees) : versionEnLigne(v));
  d.contenu ||= {};
  const c = d.contenu;
  c.photos ||= [];
  const [gnsAsso, presences, gnsVisibles, abonnementHtml] = await Promise.all([
    asso ? api.gnsDeMonAsso(v.id).catch(() => []) : [],
    api.presencesVitrine(v.id).catch(() => []),
    api.listGns().catch(() => []),
    abonnementVitrineHtml(v),
  ]);
  // GN qui accueillent des partenaires : publiés, pas passés, module coché, pas déjà liés, pas organisés par cette asso
  const auj = new Date().toISOString().slice(0, 10);
  const gnsOuverts = gnsVisibles.filter((g) => g.statut === 'publie' && !g.desactive_le && modulesActifs(g).partenaires
    && (g.date_fin || g.date_debut || auj) >= auj && g.association_id !== v.id && !presences.some((l) => l.gn_id === g.id));
  const etatBrouillon = brouillon ? STATUTS_VITRINE[brouillon.statut] : null;
  const options = Object.entries(CATEGORIES_PARTENAIRE).filter(([k]) => k !== 'association')
    .map(([k, l]) => `<option value="${k}"${d.categorie === k ? ' selected' : ''}>${esc(l)}</option>`).join('');
  const lienPage = `vitrine.html?v=${encodeURIComponent(v.slug)}`;
  const CHAMPS_LIEN = [['libelle', 'Texte du lien'], ['url', 'Adresse (https://…)', 'url']];
  const CHAMPS_EVENEMENT = [['titre', 'Événement'], ['type', 'Type', 'select', TYPES_EVENEMENT], ['date_debut', 'Début', 'date'], ['date_fin', 'Fin', 'date'],
    ['lieu', 'Lieu'], ['url', 'Lien (facultatif)', 'url'], ['description', 'En quelques mots (facultatif)', 'long']];
  const CHAMPS_BUREAU = [['nom', 'Nom'], ['role', 'Rôle (président·e, trésorier·e…)']];

  vue.innerHTML = `
    ${etat.mesVitrines.length > 1 ? '<p><a href="#ma-vitrine">← Mes vitrines</a></p>' : ''}
    <h1>${asso ? 'Mon association' : 'Ma vitrine'} : ${esc(v.nom)}</h1>
    <p class="aide">Votre page publique : <a href="${esc(lienPage)}" target="_blank">${esc(location.host)}/${esc(lienPage)}</a>.
      Modifiez-la ici, regardez l'aperçu, puis soumettez-la : l'équipe de ForgeRôle valide chaque modification avant sa mise en ligne.
      En attendant, les visiteurs voient la version actuelle.</p>
    <div class="carte">
      <p><strong>En ligne :</strong> ${v.valide_le ? `version validée le ${esc(fmtDateCourte(v.valide_le))}` : 'version créée par ForgeRôle'}${v.actif === false ? ' · <span class="badge badge-vide">masquée de l\'annuaire</span>' : ''}</p>
      <p><strong>Modifications :</strong> ${etatBrouillon ? `<span class="badge ${etatBrouillon[1]}">${esc(etatBrouillon[0])}</span>` : 'aucune en cours'}</p>
      ${locale ? '<p class="encart encart-attention">Modifications pas encore enregistrées : pensez à « Enregistrer le brouillon ».</p>' : ''}
      ${brouillon?.motif_refus ? `<div class="encart encart-attention"><strong>Motif du refus :</strong> ${texteEnParagraphes(brouillon.motif_refus)}</div>` : ''}
    </div>
    ${ongletsHtml('ma-vitrine', [['presentation', 'Présentation'], ['evenements', asso ? 'Autres rendez-vous' : 'Événements'],
      ['presences', 'Présence sur les GN'], ...(asso ? [['gns', 'Nos GN']] : []), ...(abonnementHtml ? [['abonnement', 'Abonnement']] : [])])}
    <form id="form-vitrine" class="formulaire grille carte panneau" data-panneau="presentation evenements">
      <div class="panneau panneau-contenu" data-panneau="presentation">
      <h2 class="pleine">Présentation</h2>
      <div class="champ"><label for="mv-nom">Nom <span class="requis">*</span></label><input id="mv-nom" name="nom" value="${esc(d.nom || '')}" maxlength="120" required></div>
      ${asso ? '' : `<div class="champ"><label for="mv-cat">Catégorie</label><select id="mv-cat" name="categorie">${options}</select></div>`}
      <div class="champ"><label for="mv-ville">${asso ? 'Siège (ville)' : 'Ville'}</label><input id="mv-ville" name="ville" value="${esc(d.ville || '')}" maxlength="120"></div>
      <div class="champ"><label for="mv-zone">Zone géographique</label><input id="mv-zone" name="zone" value="${esc(c.zone || '')}" maxlength="200" placeholder="Ex. : Bretagne, ou envoi partout en France"></div>
      <div class="champ pleine"><label for="mv-accroche">Accroche</label><input id="mv-accroche" name="accroche" value="${esc(d.accroche || '')}" maxlength="160" placeholder="Une phrase : ce que vous faites"><small>Affichée sous le nom et dans l'annuaire (160 caractères maximum).</small></div>
      <div class="champ pleine"><label for="mv-desc">${asso ? 'Présentation de l\'association' : 'Présentation'}</label><textarea data-md id="mv-desc" name="description" rows="8" maxlength="5000">${esc(d.description || '')}</textarea><small>Laissez une ligne vide entre deux paragraphes. Les boutons au-dessus mettent en forme le texte (gras, listes, liens…).</small></div>

      <h2 class="pleine">Images et couleur</h2>
      <div class="champ"><label for="mv-logo">Logo</label>
        ${d.logo_chemin ? `<p class="apercu-image"><img src="${esc(api.urlImage(d.logo_chemin))}" alt="Logo" class="apercu-logo"> <button type="button" class="lien" data-retirer-image="logo_chemin">Retirer</button></p>` : ''}
        <input id="mv-logo" type="file" accept="image/*" data-image="logo_chemin"><small>Carré de préférence.</small></div>
      <div class="champ"><label for="mv-banniere">Bannière</label>
        ${d.banniere_chemin ? `<p class="apercu-image"><img src="${esc(api.urlImage(d.banniere_chemin))}" alt="Bannière" class="apercu-logo"> <button type="button" class="lien" data-retirer-image="banniere_chemin">Retirer</button></p>` : ''}
        <input id="mv-banniere" type="file" accept="image/*" data-image="banniere_chemin"><small>Image large, en fond du haut de page.</small></div>
      <div class="champ"><label for="mv-accent">Couleur d'accent</label>
        <div class="en-ligne"><label class="case"><input type="checkbox" id="mv-accent-oui"${d.accent ? ' checked' : ''}> Personnaliser</label> <input id="mv-accent" type="color" value="${esc(d.accent || '#d9a441')}"></div>
        <small>Boutons et liens de votre page. Le reste garde le style de ForgeRôle.</small></div>
      <div class="champ pleine"><label for="mv-photos">Photos (${c.photos.length} / 12)</label>
        <div class="photos-edition">${c.photos.map((ch, i) => `<figure><img src="${esc(api.urlImage(ch))}" alt=""><button type="button" class="lien lien-danger" data-retirer-photo="${i}">Retirer</button></figure>`).join('')}</div>
        ${c.photos.length < 12 ? '<input id="mv-photos" type="file" accept="image/*" multiple>' : ''}<small>Vos créations, votre stand, votre lieu… Réduites automatiquement.</small></div>

      <h2 class="pleine">Coordonnées et liens</h2>
      <div class="champ"><label for="mv-site">Site web</label><input id="mv-site" name="site_url" type="url" value="${esc(d.site_url || '')}" placeholder="https://…"></div>
      <div class="champ"><label for="mv-email">E-mail de contact public</label><input id="mv-email" name="email_contact" type="email" value="${esc(c.email_contact || '')}"><small>Visible de tous sur votre page : facultatif.</small></div>
      ${asso ? `
      <div class="champ"><label for="mv-discord">Discord</label><input id="mv-discord" name="discord_url" type="url" value="${esc(c.discord_url || '')}" placeholder="https://discord.gg/…"></div>
      <div class="champ"><label for="mv-adhesion">Adhérer (lien)</label><input id="mv-adhesion" name="adhesion_url" type="url" value="${esc(c.adhesion_url || '')}" placeholder="https://www.helloasso.com/…"></div>
      <div class="champ"><label for="mv-don">Faire un don (lien)</label><input id="mv-don" name="don_url" type="url" value="${esc(c.don_url || '')}" placeholder="https://…"></div>` : ''}
      <div class="champ pleine"><label>Autres liens (boutique, réseaux sociaux…)</label>
        <div class="lignes-edition" id="mv-liens">${lignesHtml(c.liens, CHAMPS_LIEN)}</div>
        <button type="button" class="bouton bouton-secondaire bouton-petit" data-ajouter="mv-liens">Ajouter un lien</button></div>

      ${asso ? `
      <h2 class="pleine">Le bureau</h2>
      <div class="champ pleine"><div class="lignes-edition" id="mv-bureau">${lignesHtml(c.bureau, CHAMPS_BUREAU)}</div>
        <button type="button" class="bouton bouton-secondaire bouton-petit" data-ajouter="mv-bureau">Ajouter un membre</button></div>` : ''}

      </div>
      <div class="panneau panneau-contenu" data-panneau="evenements">
      <h2 class="pleine">${asso ? 'Autres rendez-vous' : 'Événements'}</h2>
      <p class="pleine aide">${asso ? 'Vos GN sur ForgeRôle s\'affichent tout seuls. Ajoutez ici vos autres rendez-vous : soirées, ateliers, festivals…' : 'Festivals, GN, fêtes médiévales, salons : dites où l\'on peut vous retrouver. Les événements passés se rangent automatiquement à part.'}</p>
      <div class="champ pleine"><div class="lignes-edition" id="mv-evenements">${lignesHtml(c.evenements, CHAMPS_EVENEMENT)}</div>
        <button type="button" class="bouton bouton-secondaire bouton-petit" data-ajouter="mv-evenements">Ajouter un événement</button></div>
      </div>

      <div class="actions pleine">
        <button class="bouton bouton-secondaire" type="submit" data-mode="brouillon">Enregistrer le brouillon</button>
        <button class="bouton bouton-secondaire" type="submit" data-mode="apercu">Aperçu</button>
        <button class="bouton" type="submit" data-mode="soumettre">Soumettre à validation</button>
        ${brouillon ? '<button type="button" class="lien lien-danger" id="mv-abandon">Abandonner mes modifications</button>' : ''}
      </div>
    </form>
    <div class="panneau" data-panneau="presences">${presencesVitrineHtml(v, presences, gnsOuverts)}</div>
    ${abonnementHtml}
    ${asso ? `
    <section class="carte panneau" data-panneau="gns">
      <h2>Nos GN sur ForgeRôle</h2>
      ${gnsAsso.length ? `<ul class="liste-evenements">${gnsAsso.map((g) => `
        <li class="evenement"><div class="evenement-date">${esc(g.date_debut ? fmtDateCourte(g.date_debut) : 'Date à venir')}</div>
          <div><strong>${esc(g.nom)}</strong> <span class="badge ${g.statut === 'publie' ? 'badge-valide' : 'badge-vide'}">${esc(STATUTS_GN[g.statut] || g.statut)}</span>${g.desactive_le ? ' <span class="badge badge-desactive">Désactivé</span>' : ''}
            <br><small><a href="gn.html?g=${encodeURIComponent(g.slug)}" target="_blank">Page publique</a>
            ${v.peut_creer_gn && ['brouillon', 'publie'].includes(g.statut) && !g.desactive_le ? ` · <button type="button" class="lien" data-publier="${esc(g.id)}" data-statut="${g.statut === 'publie' ? 'brouillon' : 'publie'}">${g.statut === 'publie' ? 'Repasser en brouillon' : 'Publier'}</button>` : ''}
            · <a href="espace.html?gn=${encodeURIComponent(g.slug)}#accueil">Entrer</a></small></div></li>`).join('')}</ul>`
        : '<p class="vide">Aucun GN rattaché à votre association pour l\'instant.</p>'}
      ${v.peut_creer_gn ? `
      <form id="form-gn-asso" class="formulaire grille">
        <h3 class="pleine">Créer un GN</h3>
        <div class="champ"><label for="ga-nom">Nom du GN</label><input id="ga-nom" name="nom" required maxlength="120"></div>
        <div class="champ"><label for="ga-slug">Adresse de sa page</label><input id="ga-slug" name="slug" required pattern="[a-z0-9\\-]+" placeholder="ex. : brumes-arvel"><small class="aide">gn.html?g=<span id="ga-apercu">…</span></small></div>
        <p class="pleine aide">Le GN est créé en brouillon, avec vous comme ORGA+. Vous le réglez, puis vous le publiez quand il est prêt.</p>
        ${choixFormuleHtml()}
        <div class="actions pleine"><button class="bouton" type="submit">Créer le GN</button></div>
      </form>` : '<p class="aide">Pour créer vous-même les GN de l\'association sur ForgeRôle, <a href="contact.html?motif=autre" target="_blank">demandez-le à l\'équipe</a> : c\'est un droit accordé au cas par cas.</p>'}
    </section>` : ''}`;

  const form = document.getElementById('form-vitrine');
  // relit le formulaire dans la version de travail (avant de redessiner ou d'enregistrer)
  const relire = () => {
    const f = lireFormulaire(form);
    Object.assign(d, { nom: f.nom || '', ville: f.ville, site_url: f.site_url, accroche: f.accroche, description: f.description });
    if (!asso) d.categorie = f.categorie;
    else d.categorie = 'association';
    d.accent = document.getElementById('mv-accent-oui').checked ? document.getElementById('mv-accent').value : null;
    c.zone = f.zone;
    c.email_contact = f.email_contact;
    if (asso) Object.assign(c, { discord_url: f.discord_url, adhesion_url: f.adhesion_url, don_url: f.don_url });
    c.liens = lireLignes(document.getElementById('mv-liens'));
    c.evenements = lireLignes(document.getElementById('mv-evenements'));
    if (asso) c.bureau = lireLignes(document.getElementById('mv-bureau'));
    Object.keys(c).forEach((k) => { if (c[k] === null || c[k] === undefined) delete c[k]; });
  };
  const CHAMPS_LISTE = { 'mv-liens': ['liens', CHAMPS_LIEN, {}], 'mv-evenements': ['evenements', CHAMPS_EVENEMENT, { type: 'autre' }], 'mv-bureau': ['bureau', CHAMPS_BUREAU, {}] };
  // les ajouts et retraits de lignes ou d'images se font sur la version de travail, sans rien enregistrer
  const redessiner = () => {
    vueMaVitrineLocale = { id: v.id, donnees: structuredClone(d) };
    vueMaVitrine(v.id);
  };
  form.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.ajouter) {
      relire();
      const [cle, , vide] = CHAMPS_LISTE[b.dataset.ajouter];
      (c[cle] ||= []).push({ ...vide });
      redessiner();
    } else if (b.dataset.retirer !== undefined) {
      relire();
      const id = b.closest('.lignes-edition').id;
      c[CHAMPS_LISTE[id][0]].splice(Number(b.dataset.retirer), 1);
      redessiner();
    } else if (b.dataset.retirerImage) {
      relire();
      d[b.dataset.retirerImage] = null;
      redessiner();
    } else if (b.dataset.retirerPhoto !== undefined) {
      relire();
      c.photos.splice(Number(b.dataset.retirerPhoto), 1);
      redessiner();
    }
  });
  form.querySelectorAll('input[data-image]').forEach((input) => {
    input.onchange = () => action(input, async () => {
      if (!input.files[0]) return;
      relire();
      const grand = input.dataset.image === 'banniere_chemin';
      const image = await redimensionnerImage(input.files[0], grand ? 1600 : 400, grand ? 'image/jpeg' : 'image/png');
      d[input.dataset.image] = await api.deposerImageVitrine(v.id, image);
      redessiner();
    }, 'Image ajoutée : pensez à enregistrer.');
  });
  const photos = document.getElementById('mv-photos');
  if (photos) {
    photos.onchange = () => action(photos, async () => {
      relire();
      const fichiers = [...photos.files].slice(0, 12 - c.photos.length);
      for (const f of fichiers) c.photos.push(await api.deposerImageVitrine(v.id, await redimensionnerImage(f, 1400, 'image/jpeg')));
      redessiner();
    }, 'Photos ajoutées : pensez à enregistrer.');
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    relire();
    const mode = e.submitter?.dataset.mode || 'brouillon';
    if (mode === 'soumettre' && !confirm('Soumettre ces modifications à l\'équipe de ForgeRôle ? Elles seront en ligne dès leur validation.')) return;
    // l'onglet d'aperçu s'ouvre tout de suite (sinon le navigateur le bloquerait), puis se charge une fois enregistré
    const onglet = mode === 'apercu' ? window.open('', '_blank') : null;
    action(e.submitter, async () => {
      await api.enregistrerVitrine(v.id, d, mode === 'soumettre');
      vueMaVitrineLocale = null;
      if (onglet) onglet.location.href = `${lienPage}&apercu=1`;
      etat.mesVitrines = await api.mesVitrines();
      await vueMaVitrine(v.id);
      return true;
    }, { brouillon: 'Brouillon enregistré.', apercu: 'Brouillon enregistré : aperçu ouvert dans un nouvel onglet.', soumettre: 'Envoyé à la validation. Vous serez prévenu par e-mail.' }[mode])
      .then((r) => { if (!r && onglet) onglet.close(); });
  };
  const abandon = document.getElementById('mv-abandon');
  if (abandon) {
    abandon.onclick = () => {
      if (!confirm('Abandonner toutes vos modifications en cours ? Vous reviendrez à la version en ligne.')) return;
      action(abandon, async () => {
        await api.abandonnerVitrine(v.id);
        vueMaVitrineLocale = null;
        etat.mesVitrines = await api.mesVitrines();
        await vueMaVitrine(v.id);
      }, 'Modifications abandonnées.');
    };
  }
  brancherOnglets();
  brancherPresencesVitrine(v, presences);
  vue.querySelectorAll('[data-publier]').forEach((b) => {
    b.onclick = () => {
      const publier = b.dataset.statut === 'publie';
      if (publier && !confirm('Publier ce GN ? Il apparaîtra sur l\'accueil de ForgeRôle et acceptera les inscriptions.')) return;
      action(b, async () => { await api.publierGnAsso(b.dataset.publier, b.dataset.statut); await vueMaVitrine(v.id); }, publier ? 'GN publié.' : 'GN repassé en brouillon.');
    };
  });
  const formGn = document.getElementById('form-gn-asso');
  if (formGn) {
    formGn.nom.oninput = () => {
      if (formGn.slug.dataset.touche) return;
      formGn.slug.value = formGn.nom.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      document.getElementById('ga-apercu').textContent = formGn.slug.value || '…';
    };
    formGn.slug.oninput = () => { formGn.slug.dataset.touche = '1'; document.getElementById('ga-apercu').textContent = formGn.slug.value || '…'; };
    formGn.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, async () => {
        await api.reglerModules(await api.creerGnAsso(v.id, formGn.nom.value.trim(), formGn.slug.value.trim()), modulesDeFormule(formGn.formule.value));
        location.href = `espace.html?gn=${encodeURIComponent(formGn.slug.value.trim())}#evenement`;
      }, 'GN créé : réglez-le, puis publiez-le depuis « Ma vitrine ».');
    };
  }
  // la version de travail non enregistrée (après un ajout de ligne ou d'image) remplace celle chargée
  if (vueMaVitrineLocale?.id === v.id) vueMaVitrineLocale = null;
}

// ---------- Partenaires présents sur un GN (module « partenaires ») ----------
const STATUTS_PRESENCE = {
  demande: ['En attente de l\'orga', 'badge-attente'],
  invite: ['Invitation reçue', 'badge-attente'],
  accepte: ['Présent', 'badge-valide'],
  refuse: ['Refusé', 'badge-vide'],
};

// Infos pratiques d'un partenaire présent, pour l'orga : trois souhaits « si possible » et un champ libre (choix de Ferdi)
const SOUHAITS_PARTENAIRE = [['electricite', 'Électricité'], ['repas', 'Repas'], ['couchage', 'Couchage']];
const quandPartenaire = (lg, k) => (lg[`${k}_jour`] ? `${fmtDateCourte(lg[`${k}_jour`])}${lg[`${k}_heure`] ? ` à ${lg[`${k}_heure`].replace(':', ' h ')}` : ''}` : '');
const RESUME_LOGISTIQUE_PARTENAIRE = (lg = {}) => [
  quandPartenaire(lg, 'arrivee') && `arrivée ${quandPartenaire(lg, 'arrivee')}`,
  quandPartenaire(lg, 'depart') && `départ ${quandPartenaire(lg, 'depart')}`,
  SOUHAITS_PARTENAIRE.filter(([k]) => lg[k] === true).map(([, t]) => t.toLowerCase()).join(', ').replace(/^./, (c) => c.toUpperCase()),
  lg.besoins,
].filter(Boolean).join(' · ');
function logistiquePartenaireHtml(l) {
  const lg = l.logistique || {};
  const id = esc(l.gn_id);
  const rempli = Object.keys(lg).length > 0;
  return `<details class="logistique-partenaire"${rempli ? '' : ' open'}><summary>Infos pratiques pour l'orga${rempli ? ` : ${esc(RESUME_LOGISTIQUE_PARTENAIRE(lg) || 'rien de particulier')}` : ' (à remplir)'}</summary>
    <form class="formulaire" data-logi="${id}">
      <div class="formulaire grille">
        ${[['arrivee_jour', 'Jour d\'arrivée', 'date'], ['arrivee_heure', 'Heure d\'arrivée', 'time'], ['depart_jour', 'Jour de départ', 'date'], ['depart_heure', 'Heure de départ', 'time']]
    .map(([k, t, type]) => `<div class="champ"><label for="lp-${k}-${id}">${t}</label><input id="lp-${k}-${id}" name="${k}" type="${type}"${type === 'time' ? ' step="900"' : ''} value="${esc(lg[k] || '')}"></div>`).join('')}
      </div>
      <fieldset class="champ"><legend>Si possible, j'aurais besoin de :</legend>
        <div class="cases">${SOUHAITS_PARTENAIRE.map(([k, t]) => `<label class="case"><input type="checkbox" name="${k}"${lg[k] ? ' checked' : ''}> ${t}</label>`).join('')}</div></fieldset>
      <div class="champ"><label for="lp-besoins-${id}">Remarques et besoins</label><textarea id="lp-besoins-${id}" name="besoins" rows="3" maxlength="1000"
        placeholder="Ex. : 2 personnes ; un emplacement de 3 x 3 m pour notre barnum ; accès voiture pour décharger.">${esc(lg.besoins || '')}</textarea>
        <small>Pensez au nombre de personnes sur le stand.</small></div>
      <div class="actions"><button class="bouton bouton-petit" type="submit">Enregistrer</button></div>
    </form>
  </details>`;
}

// Section « Présence sur les GN » de « Ma vitrine »
function presencesVitrineHtml(v, presences, gnsOuverts) {
  const enLigne = v.actif !== false && v.slug;
  const ligne = (l) => {
    const g = l.gn || {};
    const [libelle, classe] = STATUTS_PRESENCE[l.statut] || [l.statut, ''];
    const boutons = {
      invite: `<button type="button" class="bouton bouton-petit" data-presence="accepter" data-gn="${esc(l.gn_id)}">Accepter</button>
        <button type="button" class="lien lien-danger" data-presence="decliner" data-gn="${esc(l.gn_id)}">Décliner</button>`,
      demande: `<button type="button" class="lien" data-presence="texte" data-gn="${esc(l.gn_id)}">Modifier le texte</button> · <button type="button" class="lien lien-danger" data-presence="retirer" data-gn="${esc(l.gn_id)}">Annuler la demande</button>`,
      accepte: `<button type="button" class="lien" data-presence="texte" data-gn="${esc(l.gn_id)}">Modifier le texte</button> · <button type="button" class="lien lien-danger" data-presence="retirer" data-gn="${esc(l.gn_id)}">Ne plus être présent</button>`,
      refuse: '',
    }[l.statut] || '';
    return `<li class="evenement">
      <div class="evenement-date">${esc(g.date_debut ? datesEvenement(g) : 'Date à venir')}</div>
      <div>
        <strong>${g.slug ? `<a href="gn.html?g=${encodeURIComponent(g.slug)}" target="_blank">${esc(g.nom)}</a>` : esc(g.nom || 'GN')}</strong>
        <span class="badge ${classe}">${esc(libelle)}</span>
        ${l.presence ? `<p>${esc(l.presence)}</p>` : '<p class="aide">Pas encore de texte de présence.</p>'}
        ${l.statut === 'invite' && l.message ? `<p class="aide">Message de l'orga : ${esc(l.message)}</p>` : ''}
        ${l.statut === 'refuse' && l.motif_refus ? `<p class="aide">Motif : ${esc(l.motif_refus)}</p>` : ''}
        ${l.statut === 'accepte' && l.emplacement ? `<p><strong>Votre emplacement :</strong> ${esc(l.emplacement)}</p>` : ''}
        ${boutons ? `<p>${boutons}</p>` : ''}
        ${l.statut === 'accepte' && (g.date_fin || g.date_debut || '9') >= new Date().toISOString().slice(0, 10) ? logistiquePartenaireHtml(l) : ''}
      </div>
    </li>`;
  };
  return `
    <section class="carte" id="presences-vitrine">
      <h2>Présence sur les GN</h2>
      <p class="aide">Vous tenez un stand, faites des réparations ou louez des costumes sur un GN ? Demandez à y être lié :
        une fois accepté par l'équipe orga, vous apparaissez sur la page du GN, et le GN sur votre vitrine. Sans validation de l'admin ForgeRôle.</p>
      ${presences.length ? `<ul class="liste-evenements">${presences.map(ligne).join('')}</ul>` : '<p class="vide">Aucun GN pour l\'instant.</p>'}
      ${!enLigne ? '<p class="encart encart-attention">Votre vitrine doit être en ligne (validée par l\'admin ForgeRôle) pour se lier à un GN.</p>'
        : gnsOuverts.length ? `
      <form id="form-presence" class="formulaire grille">
        <h3 class="pleine">Demander à être présent sur un GN</h3>
        <div class="champ"><label for="pr-gn">GN</label><select id="pr-gn" name="gn" required>
          ${gnsOuverts.map((g) => `<option value="${esc(g.id)}">${esc(g.nom)}${g.date_debut ? ` (${esc(datesEvenement(g))})` : ''}</option>`).join('')}</select></div>
        <div class="champ"><label for="pr-presence">Votre présence</label><input id="pr-presence" name="presence" maxlength="200" placeholder="Ex. : stand de forge, réparations pendant le jeu"><small>Affiché sur la page du GN.</small></div>
        <div class="champ pleine"><label for="pr-message">Message à l'équipe orga (facultatif)</label><textarea id="pr-message" name="message" rows="3" maxlength="1000"></textarea><small>Privé : seuls les orgas le lisent.</small></div>
        <div class="actions pleine"><button class="bouton" type="submit">Envoyer la demande</button></div>
      </form>` : '<p class="aide">Aucun autre GN n\'accueille de partenaires pour l\'instant : chaque équipe orga choisit d\'activer ou non cette possibilité. Vous pouvez aussi lui en parler : elle peut vous inviter.</p>'}
    </section>`;
}

function brancherPresencesVitrine(v, presences) {
  const zone = document.getElementById('presences-vitrine');
  if (!zone) return;
  const recharger = async () => { etat.mesVitrines = await api.mesVitrines(); await vueMaVitrine(v.id); };
  zone.querySelectorAll('[data-presence]').forEach((b) => {
    const g = b.dataset.gn;
    b.onclick = () => {
      const quoi = b.dataset.presence;
      if (quoi === 'accepter') {
        const texte = prompt('Ce que vous ferez sur le GN (affiché sur sa page) :', '');
        if (texte === null) return;
        action(b, async () => { await api.demanderPresence(g, v.id, texte); await recharger(); }, 'Invitation acceptée : vous apparaissez sur la page du GN.');
      } else if (quoi === 'decliner') {
        const motif = prompt('Un mot pour l\'équipe orga (facultatif) :', '');
        if (motif === null) return;
        action(b, async () => { await api.refuserPresence(g, v.id, motif); await recharger(); }, 'Invitation déclinée.');
      } else if (quoi === 'texte') {
        const texte = prompt('Ce que vous ferez sur le GN (affiché sur sa page, 200 caractères maximum) :', presences.find((l) => l.gn_id === g)?.presence || '');
        if (!texte) return;
        action(b, async () => { await api.demanderPresence(g, v.id, texte); await recharger(); }, 'Texte modifié.');
      } else if (quoi === 'retirer') {
        if (!confirm('Retirer votre présence de ce GN ? L\'équipe orga en sera prévenue.')) return;
        action(b, async () => { await api.retirerPresence(g, v.id); await recharger(); }, 'Présence retirée.');
      }
    };
  });
  zone.querySelectorAll('form[data-logi]').forEach((f) => {
    f.onsubmit = (e) => {
      e.preventDefault();
      const d = { besoins: f.besoins.value };
      ['arrivee_jour', 'arrivee_heure', 'depart_jour', 'depart_heure'].forEach((k) => { d[k] = f[k].value; });
      SOUHAITS_PARTENAIRE.forEach(([k]) => { d[k] = f[k].checked; });
      action(e.submitter, async () => { await api.logistiquePartenaire(f.dataset.logi, v.id, d); await recharger(); }, 'Infos pratiques envoyées à l\'orga.');
    };
  });
  const form = document.getElementById('form-presence');
  if (form) {
    form.onsubmit = (e) => {
      e.preventDefault();
      const f = lireFormulaire(form);
      action(e.submitter, async () => { await api.demanderPresence(f.gn, v.id, f.presence, f.message); await recharger(); },
        'Demande envoyée : l\'équipe orga est prévenue par e-mail.');
    };
  }
}

// Page orga « Partenaires présents » (ORGA+) : demandes reçues, invitations, partenaires présents
async function vuePartenairesGn() {
  const g = etat.gnCourant;
  const [liens, partenaires] = await Promise.all([api.presencesGn(g.id), api.listPartenaires()]);
  const parId = new Map(partenaires.map((p) => [p.id, p]));
  const auj = new Date().toISOString().slice(0, 10);
  const ouvert = g.statut === 'publie' && !g.desactive_le && (g.date_fin || g.date_debut || auj) >= auj;
  const invitables = partenaires.filter((p) => p.actif !== false && p.slug && p.id !== g.association_id && !liens.some((l) => l.partenaire_id === p.id));
  const carte = (l, boutons) => {
    const p = parId.get(l.partenaire_id) || { nom: 'Partenaire masqué' };
    return `<article class="carte partenaire">
      <h3>${p.slug ? `<a href="${esc(lienVitrine(p))}" target="_blank">${esc(p.nom)}</a>` : esc(p.nom)}</h3>
      <small class="aide">${esc(p.genre === 'association' ? 'Association' : CATEGORIES_PARTENAIRE[p.categorie] || 'Partenaire')}${p.ville ? ` · ${esc(p.ville)}` : ''}</small>
      ${l.presence ? `<p><strong>Présence :</strong> ${esc(l.presence)}</p>` : ''}
      ${l.message ? `<p class="aide">${l.statut === 'invite' ? 'Votre message' : 'Son message'} : ${esc(l.message)}</p>` : ''}
      ${l.motif_refus ? `<p class="aide">Motif du refus : ${esc(l.motif_refus)}</p>` : ''}
      ${l.statut === 'accepte' ? `<p class="aide"><strong>Infos pratiques :</strong> ${esc(RESUME_LOGISTIQUE_PARTENAIRE(l.logistique || {}) || 'pas encore remplies')}${l.emplacement ? `<br><strong>Emplacement :</strong> ${esc(l.emplacement)}` : ''}</p>` : ''}
      <p class="aide">${esc(fmtDateCourte(l.updated_at || l.created_at))}</p>
      <p>${boutons(l.partenaire_id)}</p>
    </article>`;
  };
  const bloc = (titre, statut, boutons, vide) => {
    const l = liens.filter((x) => x.statut === statut);
    if (!l.length && !vide) return '';
    return `<h2>${esc(titre)} (${l.length})</h2>${l.length ? `<div class="grille-partenaires">${l.map((x) => carte(x, boutons)).join('')}</div>` : `<p class="vide">${esc(vide)}</p>`}`;
  };
  const b = (quoi, texte, classe = 'lien') => (id) => `<button type="button" class="${classe}" data-pp="${quoi}" data-v="${esc(id)}">${texte}</button>`;
  vue.innerHTML = `
    <h1>Partenaires présents</h1>
    <p class="aide">Les artisans, costumiers et boutiques de l'annuaire ForgeRôle qui seront présents sur ${esc(g.nom)}.
      Ils le demandent depuis leur vitrine, ou vous les invitez. Une fois accepté, ils apparaissent sur la page publique du GN
      (bloc « Présents sur le GN »), et le GN sur leur vitrine.</p>
    ${ouvert ? '' : '<p class="encart encart-attention">Le GN doit être publié et pas encore passé pour recevoir des demandes ou inviter des partenaires.</p>'}
    ${bloc('Demandes à traiter', 'demande', (id) => `${b('accepter', 'Accepter', 'bouton bouton-petit')(id)} ${b('refuser', 'Refuser', 'lien lien-danger')(id)}`, 'Aucune demande en attente.')}
    ${bloc('Présents sur le GN', 'accepte', (id) => `${b('texte', 'Modifier le texte')(id)} · ${b('emplacement', 'Emplacement')(id)} · ${b('retirer', 'Retirer du GN', 'lien lien-danger')(id)}`, 'Aucun partenaire pour l\'instant.')}
    ${mod('logistique') && liens.some((l) => l.statut === 'accepte') ? '<p class="aide">Tableau imprimable des besoins et emplacements : <a href="#logistique/partenaires">Logistique → Partenaires</a>.</p>' : ''}
    ${bloc('Invitations envoyées', 'invite', b('retirer', 'Annuler l\'invitation', 'lien lien-danger'))}
    ${bloc('Demandes refusées', 'refuse', (id) => `${b('inviter', 'Inviter quand même')(id)} · ${b('retirer', 'Effacer', 'lien lien-danger')(id)}`)}
    ${ouvert ? `
    <form id="form-inviter" class="formulaire grille carte">
      <h2 class="pleine">Inviter un partenaire</h2>
      ${invitables.length ? `
      <div class="champ"><label for="pp-v">Partenaire</label><select id="pp-v" name="v" required>
        ${invitables.map((p) => `<option value="${esc(p.id)}">${esc(p.nom)} (${esc(p.genre === 'association' ? 'Association' : CATEGORIES_PARTENAIRE[p.categorie] || 'Partenaire')}${p.ville ? `, ${esc(p.ville)}` : ''})</option>`).join('')}</select>
        <small><a href="partenaires.html" target="_blank">Voir l'annuaire</a></small></div>
      <div class="champ"><label for="pp-presence">Sa présence</label><input id="pp-presence" name="presence" maxlength="200" placeholder="Ex. : stand de costumes, location pour les PNJ"><small>Affiché sur la page du GN ; il pourra le modifier.</small></div>
      <div class="champ pleine"><label for="pp-message">Message (facultatif)</label><textarea id="pp-message" name="message" rows="3" maxlength="1000"></textarea><small>Envoyé par e-mail à ses gérants.</small></div>
      <div class="actions pleine"><button class="bouton" type="submit">Inviter</button></div>`
        : '<p class="pleine vide">Tous les partenaires de l\'annuaire sont déjà liés au GN.</p>'}
      <p class="pleine aide">Un partenaire qui n'est pas encore sur ForgeRôle ? Proposez-lui de <a href="contact.html?motif=partenariat" target="_blank">demander sa vitrine</a>.</p>
    </form>` : ''}`;
  const recharger = () => vuePartenairesGn();
  vue.querySelectorAll('[data-pp]').forEach((bt) => {
    const v = bt.dataset.v;
    bt.onclick = () => {
      const quoi = bt.dataset.pp;
      if (quoi === 'accepter' || quoi === 'inviter') {
        action(bt, async () => { await api.inviterPartenaire(g.id, v); await recharger(); }, quoi === 'accepter' ? 'Partenaire accepté : il apparaît sur la page du GN.' : 'Invitation envoyée.');
      } else if (quoi === 'refuser') {
        const motif = prompt('Motif du refus (envoyé au partenaire, facultatif) :', '');
        if (motif === null) return;
        action(bt, async () => { await api.refuserPresence(g.id, v, motif); await recharger(); }, 'Demande refusée.');
      } else if (quoi === 'texte') {
        const texte = prompt('Sa présence sur le GN (affichée sur la page publique, 200 caractères maximum) :', liens.find((l) => l.partenaire_id === v)?.presence || '');
        if (!texte) return;
        action(bt, async () => { await api.inviterPartenaire(g.id, v, texte); await recharger(); }, 'Texte modifié.');
      } else if (quoi === 'emplacement') {
        const l = liens.find((x) => x.partenaire_id === v);
        const valeur = prompt('Emplacement sur le site (visible du partenaire et des inscrits) :', l?.emplacement || '');
        if (valeur === null) return;
        action(bt, async () => { await api.logistiquePartenaire(g.id, v, l?.logistique || {}, valeur); await recharger(); }, 'Emplacement enregistré.');
      } else if (quoi === 'retirer') {
        if (!confirm('Retirer ce partenaire du GN ?')) return;
        action(bt, async () => { await api.retirerPresence(g.id, v); await recharger(); }, 'Retiré.');
      }
    };
  });
  const form = document.getElementById('form-inviter');
  if (form?.v) {
    form.onsubmit = (e) => {
      e.preventDefault();
      const f = lireFormulaire(form);
      action(e.submitter, async () => { await api.inviterPartenaire(g.id, f.v, f.presence, f.message); await recharger(); }, 'Invitation envoyée par e-mail à ses gérants.');
    };
  }
}

// Ce qui change entre la version en ligne et la version soumise, champ par champ
function differencesVitrine(avant, apres) {
  const a = { ...avant, ...(avant.contenu || {}) };
  const b = { ...apres, ...(apres.contenu || {}) };
  const img = (ch) => (ch ? `<img src="${esc(api.urlImage(ch))}" alt="">` : '<span class="vide">aucune</span>');
  const texte = (x) => (x ? esc(x) : '<span class="vide">vide</span>');
  const liste = (l, f) => ((l || []).length ? (l || []).map(f).join('<br>') : '<span class="vide">aucun</span>');
  const CHAMPS = [
    ['nom', 'Nom', texte], ['categorie', 'Catégorie', (x) => texte(CATEGORIES_PARTENAIRE[x] || x)], ['ville', 'Ville', texte],
    ['zone', 'Zone', texte], ['accroche', 'Accroche', texte], ['description', 'Présentation', texte],
    ['site_url', 'Site', texte], ['email_contact', 'E-mail public', texte], ['discord_url', 'Discord', texte],
    ['adhesion_url', 'Adhésion', texte], ['don_url', 'Dons', texte],
    ['accent', 'Couleur', (x) => (x ? `<span class="pastille" style="background:${esc(x)}"></span> ${esc(x)}` : '<span class="vide">par défaut</span>')],
    ['logo_chemin', 'Logo', img], ['banniere_chemin', 'Bannière', img],
    ['photos', 'Photos', (l) => ((l || []).length ? (l || []).map(img).join(' ') : '<span class="vide">aucune</span>')],
    ['liens', 'Liens', (l) => liste(l, (x) => `${esc(x.libelle)} : ${esc(x.url)}`)],
    ['bureau', 'Bureau', (l) => liste(l, (x) => `${esc(x.nom)}${x.role ? ` (${esc(x.role)})` : ''}`)],
    ['evenements', 'Événements', (l) => liste(l, (x) => `${esc(datesEvenement(x))} : <strong>${esc(x.titre)}</strong>${x.lieu ? `, ${esc(x.lieu)}` : ''}${x.url ? ` · ${esc(x.url)}` : ''}${x.description ? `<br><small>${esc(x.description)}</small>` : ''}`)],
  ];
  const vide = (x) => x === null || x === undefined || x === '' || (Array.isArray(x) && !x.length);
  const egal = (x, y) => (vide(x) && vide(y)) || JSON.stringify(x) === JSON.stringify(y);
  return CHAMPS.filter(([k]) => !egal(a[k], b[k])).map(([k, libelle, f]) => `
    <tr><th>${esc(libelle)}</th><td class="avant">${f(a[k])}</td><td class="apres">${f(b[k])}</td></tr>`).join('');
}

async function vueVitrinesAValider(ouverte) {
  const [liste, comptes] = await Promise.all([api.listVitrinesAValider(), api.listComptes(null).catch(() => [])]);
  const nom = (uid) => nomComplet(comptes.find((x) => x.id === uid) || {}) || 'un gérant';
  etat.nbVitrinesAValider = liste.length;
  dessinerMenu('vitrines');
  vue.innerHTML = `
    <h1>Vitrines à valider <span class="compteur">${liste.length}</span></h1>
    <p class="aide">Les gérants des partenaires et des associations modifient leur page, puis la soumettent. Rien n'est publié avant votre validation. Ils sont prévenus par e-mail de votre décision ; en cas de refus, ils lisent votre motif pour corriger.</p>
    ${liste.length ? '' : '<p class="vide">Aucune vitrine en attente. Tout est à jour.</p>'}
    ${liste.map((b) => {
      const diff = differencesVitrine(versionEnLigne(b.vitrine), b.donnees);
      return `
      <section class="carte${b.vitrine_id === ouverte ? ' ligne-active' : ''}" id="vv-${esc(b.vitrine_id)}">
        <h2>${esc(b.vitrine.nom)} <small class="aide">${esc(GENRES_VITRINE[b.vitrine.genre] || '')}</small></h2>
        <p class="aide">Soumis le ${esc(fmtDateCourte(b.soumis_le))} par ${esc(nom(b.soumis_par))} ·
          <a href="vitrine.html?v=${encodeURIComponent(b.vitrine.slug)}&apercu=1" target="_blank">Aperçu de la page modifiée</a> ·
          <a href="vitrine.html?v=${encodeURIComponent(b.vitrine.slug)}" target="_blank">Version en ligne</a></p>
        ${diff ? `<div class="tableau-conteneur"><table class="diff"><thead><tr><th></th><th>En ligne</th><th>Proposé</th></tr></thead><tbody>${diff}</tbody></table></div>` : '<p class="vide">Aucune différence avec la version en ligne.</p>'}
        <form class="formulaire" data-vitrine="${esc(b.vitrine_id)}">
          <div class="champ"><label for="motif-${esc(b.vitrine_id)}">Motif en cas de refus</label><textarea id="motif-${esc(b.vitrine_id)}" name="motif" rows="2" placeholder="Ce qu'il faut corriger"></textarea></div>
          <div class="actions"><button class="bouton" type="submit" data-decision="valider">Valider et publier</button>
            <button class="bouton bouton-secondaire" type="submit" data-decision="refuser">Refuser</button></div>
        </form>
      </section>`;
    }).join('')}`;
  vue.querySelectorAll('form[data-vitrine]').forEach((form) => {
    form.onsubmit = (e) => {
      e.preventDefault();
      const v = form.dataset.vitrine;
      const refus = e.submitter.dataset.decision === 'refuser';
      const motif = form.motif.value.trim();
      if (refus && !motif) { toast('Indiquez le motif du refus : le gérant en a besoin pour corriger.', 'erreur'); form.motif.focus(); return; }
      action(e.submitter, async () => {
        if (refus) await api.refuserVitrine(v, motif);
        else await api.validerVitrine(v);
        await vueVitrinesAValider();
      }, refus ? 'Modifications refusées : le gérant est prévenu.' : 'Vitrine validée et publiée.');
    };
  });
  if (ouverte) document.getElementById(`vv-${ouverte}`)?.scrollIntoView();
}

export { vuePartenaires, vueMaVitrine, vuePartenairesGn, vueVitrinesAValider };
