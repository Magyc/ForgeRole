// Groupes et factions d'un GN (lot P) : les orgas créent des groupes (famille, équipage…)
// et des factions (camp, clan, guilde…), y placent joueurs et PNJ, puis réservent
// des annonces, des documents et des tâches à un ou plusieurs groupes.
// À ne pas confondre avec les « groupes d'amis » de l'inscription (tablées, lot O).
import { esc, toast, action, texteEnParagraphes, lireFormulaire, boutonsFichierHtml, brancherBoutonsFichier } from './ui.js?v=122';

export const GENRES_GROUPE = { groupe: 'Groupe', faction: 'Faction' };
const COULEUR_DEFAUT = '#8a9ba8';

const nomDe = (x) => `${x.prenom || ''} ${x.nom || ''}`.trim() || 'Sans nom';

// Pastille colorée avec le nom du groupe
export function pastilleGroupeHtml(g) {
  if (!g) return '';
  return `<span class="pastille-groupe" style="--couleur-groupe:${esc(g.couleur || COULEUR_DEFAUT)}">${esc(g.nom)}</span>`;
}

// « Pour qui ? » sur une annonce, un document ou une tâche : tout le GN, ou des groupes cochés.
// Rien n'est affiché si le GN n'a pas de groupe.
export function champCibleHtml(groupes, prefixe, actuel = null) {
  if (!groupes.length) return '';
  const cible = actuel?.length ? actuel : null;
  return `<fieldset class="champ pleine champ-cible" data-cible="${esc(prefixe)}">
    <legend>Pour qui ?</legend>
    <label class="case"><input type="radio" name="${esc(prefixe)}-pour" value="tous"${cible ? '' : ' checked'}> Tout le GN</label>
    <label class="case"><input type="radio" name="${esc(prefixe)}-pour" value="groupes"${cible ? ' checked' : ''}> Seulement certains groupes ou factions</label>
    <div class="cases cases-groupes"${cible ? '' : ' hidden'}>
      ${groupes.map((g) => `<label class="case"><input type="checkbox" name="${esc(prefixe)}-groupe" value="${esc(g.id)}"${cible?.includes(g.id) ? ' checked' : ''}> ${pastilleGroupeHtml(g)}${g.secret ? ' <small class="aide">(secret)</small>' : ''}</label>`).join('')}
    </div>
    <small class="aide">Les orgas voient tout. Un joueur ne voit que ce qui concerne tout le GN ou ses propres groupes.</small>
  </fieldset>`;
}

// Branche le choix « tout le GN / certains groupes » d'un formulaire
export function brancherCible(form, prefixe, onChange = () => {}) {
  const zone = form.querySelector(`[data-cible="${prefixe}"]`);
  if (!zone) return;
  const cases = zone.querySelector('.cases-groupes');
  const maj = () => {
    cases.hidden = zone.querySelector(`input[name="${prefixe}-pour"]:checked`).value !== 'groupes';
    onChange(lireCible(form, prefixe));
  };
  zone.querySelectorAll('input').forEach((i) => { i.addEventListener('change', maj); });
}

// null = tout le GN ; sinon la liste des groupes cochés (erreur si aucun n'est coché)
export function lireCible(form, prefixe) {
  const zone = form.querySelector(`[data-cible="${prefixe}"]`);
  if (!zone || zone.querySelector(`input[name="${prefixe}-pour"]:checked`)?.value !== 'groupes') return null;
  return [...zone.querySelectorAll(`input[name="${prefixe}-groupe"]:checked`)].map((c) => c.value);
}

// Mention « Pour : X, Y » sur un contenu ciblé (rien s'il est pour tout le GN)
export function cibleHtml(x, groupes) {
  if (!x?.cible_groupes) return '';
  const noms = x.cible_groupes.map((id) => groupes.find((g) => g.id === id)).filter(Boolean);
  return `<span class="cible-groupes">🎯 ${noms.length ? `Pour ${noms.map(pastilleGroupeHtml).join(' ')}` : '<em>Plus aucun groupe visé : visible des orgas seulement</em>'}</span>`;
}

// Le contenu s'adresse-t-il à cette personne ? (tâches : avancement calculé sur les seuls joueurs concernés)
export const ciblePour = (x, userId, appartenances) => !x.cible_groupes
  || x.cible_groupes.some((g) => appartenances.some((m) => m.groupe_id === g && m.user_id === userId));

// ctx : { api, vue, moi, estMj, aDroit, participants (joueurs et PNJ visibles), lectureSeule }
export function creerGroupes(ctx) {
  const { api, vue, moi, estMj, aDroit, participants } = ctx;

  async function vueGroupes() {
    return estMj() ? vueGroupesOrga() : vueMesGroupes();
  }

  // =================================================================
  //  Orgas : créer les groupes et factions, y placer joueurs et PNJ
  // =================================================================
  async function vueGroupesOrga() {
    const [groupes, membres, gens] = await Promise.all([api.listGroupes(), api.listGroupeMembres(), participants()]);
    const gere = aDroit('groupes');
    const parId = new Map(gens.map((p) => [p.id, p]));
    const membresDe = (g) => membres.filter((m) => m.groupe_id === g.id);
    const sansGroupe = gens.filter((p) => !membres.some((m) => m.user_id === p.id));
    const ligneMembre = (g, m) => {
      const p = parId.get(m.user_id);
      const perso = p?.perso?.nom;
      return `<li>${p ? esc(nomDe(p)) : '<em>Personne que vous ne suivez pas</em>'}${perso ? ` <small class="aide">(${esc(perso)})</small>` : ''}${p?.role === 'pnj' ? ' <span class="badge badge-pnj">PNJ</span>' : ''}
        ${gere ? `<button type="button" class="lien lien-danger" data-retirer="${esc(g.id)}|${esc(m.user_id)}" aria-label="Retirer ${esc(p ? nomDe(p) : 'cette personne')} de ${esc(g.nom)}">Retirer</button>` : ''}</li>`;
    };
    vue.innerHTML = `
      <h1>Groupes et factions</h1>
      <p class="aide">Répartissez les joueurs et PNJ en groupes (famille, équipage, maisonnée…) et en factions (camp, clan, guilde…). Une même personne peut être dans plusieurs groupes. Vous pouvez ensuite réserver une annonce, un document ou une tâche à un ou plusieurs groupes.</p>
      ${gere ? '' : '<p class="encart encart-discret">Seuls les ORGA+ (et les ORGA à qui ils l\'ont confié) peuvent créer des groupes et y placer des joueurs.</p>'}
      ${groupes.length ? `<div class="tuiles">
        <div class="tuile"><strong>${groupes.filter((g) => g.genre === 'groupe').length}</strong><span>groupe(s)</span></div>
        <div class="tuile"><strong>${groupes.filter((g) => g.genre === 'faction').length}</strong><span>faction(s)</span></div>
        <div class="tuile"><strong>${sansGroupe.length}</strong><span>sans groupe</span></div>
      </div>` : ''}
      <div class="grille-groupes">${groupes.map((g) => {
    const ms = membresDe(g);
    const libres = gens.filter((p) => !ms.some((m) => m.user_id === p.id));
    return `<section class="carte carte-groupe" style="--couleur-groupe:${esc(g.couleur || COULEUR_DEFAUT)}">
          <header>
            <h2>${esc(g.nom)} <span class="badge badge-brouillon">${esc(GENRES_GROUPE[g.genre] || 'Groupe')}</span>${g.secret ? ' <span class="badge badge-soumis" title="Seuls ses membres savent qu\'il existe">Secret</span>' : ''}</h2>
            ${gere ? `<span class="actions-ligne"><button type="button" class="lien" data-modif="${esc(g.id)}">Modifier</button><button type="button" class="lien lien-danger" data-suppr="${esc(g.id)}">Supprimer</button></span>` : ''}
          </header>
          ${g.description ? `<div class="texte">${texteEnParagraphes(g.description)}</div>` : ''}
          <p class="aide">${ms.length} membre(s) · ${g.membres_visibles === false ? 'les membres ne voient pas la liste' : 'les membres se voient entre eux'}</p>
          <ul class="membres-groupe">${ms.map((m) => ligneMembre(g, m)).join('') || '<li class="vide">Personne pour l\'instant.</li>'}</ul>
          ${gere && libres.length ? `<form class="ajout-membres" data-groupe="${esc(g.id)}">
            <label class="visuellement-cache" for="aj-${esc(g.id)}">Ajouter à ${esc(g.nom)}</label>
            <select id="aj-${esc(g.id)}" name="qui" multiple size="${Math.min(6, libres.length)}">${libres.map((p) => `<option value="${esc(p.id)}">${esc(nomDe(p))}${p.perso?.nom ? ` (${esc(p.perso.nom)})` : ''}${p.role === 'pnj' ? ' · PNJ' : ''}</option>`).join('')}</select>
            <button class="bouton bouton-petit" type="submit">Ajouter</button>
            <small class="aide">Ctrl (ou Cmd) + clic pour en choisir plusieurs.</small>
          </form>` : ''}
        </section>`;
  }).join('') || '<p class="vide">Aucun groupe pour l\'instant.</p>'}</div>
      ${sansGroupe.length && groupes.length ? `<details class="carte"><summary><strong>Sans groupe</strong> <span class="aide">(${sansGroupe.length})</span></summary>
        <p>${sansGroupe.map((p) => esc(nomDe(p))).join(', ')}</p></details>` : ''}
      ${gere ? `<section class="carte" id="edition-groupe">
        <h2 id="titre-form-groupe">Nouveau groupe ou faction</h2>
        <form id="form-groupe" class="formulaire grille">
          <input type="hidden" name="gid">
          <div class="champ"><label for="gr-nom">Nom <span class="requis">*</span></label><input id="gr-nom" name="nom" required maxlength="80" placeholder="Ex. : La Maison Valmont"></div>
          <div class="champ"><label for="gr-genre">Type</label><select id="gr-genre" name="genre">${Object.entries(GENRES_GROUPE).map(([k, l]) => `<option value="${k}">${esc(l)}</option>`).join('')}</select></div>
          <div class="champ pleine"><label for="gr-desc">Description <small class="aide">(visible des joueurs qui voient le groupe)</small></label><textarea data-md id="gr-desc" name="description" rows="3" maxlength="5000"></textarea></div>
          <div class="champ"><label for="gr-couleur">Couleur</label><input id="gr-couleur" name="couleur" type="color" value="${COULEUR_DEFAUT}"></div>
          <div class="champ"><label for="gr-ordre">Ordre d'affichage</label><input id="gr-ordre" name="ordre" type="number" value="${Math.max(0, ...groupes.map((g) => g.ordre || 0)) + 1}"></div>
          <div class="champ pleine cases">
            <label class="case"><input type="checkbox" name="secret"> Groupe secret <small class="aide">(seuls ses membres savent qu'il existe)</small></label>
            <label class="case"><input type="checkbox" name="membres_visibles" checked> Les membres voient qui d'autre en fait partie</label>
          </div>
          <div class="actions pleine"><button type="button" class="bouton bouton-secondaire" id="annuler-groupe" hidden>Annuler</button><button class="bouton" type="submit">Enregistrer</button></div>
        </form>
      </section>` : ''}`;
    if (!gere) return;

    const form = document.getElementById('form-groupe');
    const annuler = document.getElementById('annuler-groupe');
    annuler.onclick = () => vueGroupes();
    form.onsubmit = (e) => {
      e.preventDefault();
      const d = lireFormulaire(form);
      const g = {
        id: d.gid || undefined, nom: d.nom || '', genre: d.genre, description: d.description || null,
        couleur: d.couleur, ordre: Number(d.ordre || 0), secret: form.secret.checked, membres_visibles: form.membres_visibles.checked,
      };
      action(e.submitter, async () => { await api.saveGroupe(g); await vueGroupes(); }, 'Groupe enregistré.');
    };
    vue.querySelectorAll('[data-modif]').forEach((b) => {
      b.onclick = () => {
        const g = groupes.find((x) => x.id === b.dataset.modif);
        form.gid.value = g.id;
        form.nom.value = g.nom;
        form.genre.value = g.genre;
        form.description.value = g.description || '';
        form.couleur.value = g.couleur || COULEUR_DEFAUT;
        form.ordre.value = g.ordre || 0;
        form.secret.checked = !!g.secret;
        form.membres_visibles.checked = g.membres_visibles !== false;
        document.getElementById('titre-form-groupe').textContent = `Modifier « ${g.nom} »`;
        annuler.hidden = false;
        document.getElementById('edition-groupe').scrollIntoView({ behavior: 'smooth' });
      };
    });
    vue.querySelectorAll('[data-suppr]').forEach((b) => {
      b.onclick = () => {
        const g = groupes.find((x) => x.id === b.dataset.suppr);
        if (!confirm(`Supprimer « ${g.nom} » ? Ses membres restent inscrits au GN. Les annonces, documents et tâches réservés à ce seul groupe ne seront plus visibles que des orgas. Son matériel (dotations) est retiré.`)) return;
        action(b, async () => { await api.deleteGroupe(g.id); await vueGroupes(); }, 'Groupe supprimé.');
      };
    });
    vue.querySelectorAll('.ajout-membres').forEach((f) => {
      f.onsubmit = (e) => {
        e.preventDefault();
        const ids = [...f.qui.selectedOptions].map((o) => o.value);
        if (!ids.length) { toast('Choisissez au moins une personne.', 'erreur'); return; }
        action(e.submitter, async () => { await api.ajouterMembresGroupe(f.dataset.groupe, ids); await vueGroupes(); }, ids.length > 1 ? `${ids.length} personnes ajoutées.` : 'Personne ajoutée.');
      };
    });
    vue.querySelectorAll('[data-retirer]').forEach((b) => {
      b.onclick = () => {
        const [gid, uid] = b.dataset.retirer.split('|');
        action(b, async () => { await api.retirerMembreGroupe(gid, uid); await vueGroupes(); }, 'Retiré du groupe.');
      };
    });
  }

  // =================================================================
  //  Joueur ou PNJ : mes groupes, leurs membres, ce qui leur est réservé
  // =================================================================
  async function vueMesGroupes() {
    const [groupes, miens, membres, annonces, docs] = await Promise.all([
      api.listGroupes(), api.listGroupeMembres(), api.membresGroupes().catch(() => []),
      api.listAnnonces().catch(() => []), api.listDocuments().catch(() => []),
    ]);
    const mesIds = new Set(miens.filter((m) => m.user_id === moi().id).map((m) => m.groupe_id));
    const mesGroupes = groupes.filter((g) => mesIds.has(g.id));
    const autres = groupes.filter((g) => !mesIds.has(g.id));
    const pourMoi = (x) => x.cible_groupes?.some((id) => mesIds.has(id));
    const mesDocs = docs.filter(pourMoi);
    const mesAnnonces = annonces.filter(pourMoi);
    vue.innerHTML = `
      <h1>Mes groupes</h1>
      ${mesGroupes.length ? '' : '<p class="encart encart-discret">Les orgas ne vous ont encore placé dans aucun groupe ni aucune faction.</p>'}
      <div class="grille-groupes">${mesGroupes.map((g) => {
    const ms = membres.filter((m) => m.groupe_id === g.id);
    return `<section class="carte carte-groupe" style="--couleur-groupe:${esc(g.couleur || COULEUR_DEFAUT)}">
          <header><h2>${esc(g.nom)} <span class="badge badge-brouillon">${esc(GENRES_GROUPE[g.genre] || 'Groupe')}</span>${g.secret ? ' <span class="badge badge-soumis" title="Seuls ses membres savent qu\'il existe">Secret</span>' : ''}</h2></header>
          ${g.description ? `<div class="texte">${texteEnParagraphes(g.description)}</div>` : ''}
          ${g.secret ? '<p class="aide">🤫 Gardez-le pour vous : les autres joueurs ne savent pas que ce groupe existe.</p>' : ''}
          ${g.membres_visibles === false ? '<p class="aide">Les orgas gardent la liste des membres secrète.</p>'
    : `<h3>Membres</h3><ul class="membres-groupe">${ms.map((m) => `<li>${m.user_id === moi().id ? '<strong>Vous</strong>' : esc(nomDe(m))}${m.perso ? ` <small class="aide">(${esc(m.perso)})</small>` : ''}${m.role === 'pnj' ? ' <span class="badge badge-pnj">PNJ</span>' : ''}</li>`).join('')}</ul>`}
        </section>`;
  }).join('')}</div>
      ${mesDocs.length ? `<section class="carte">
        <h2>Documents réservés à vos groupes</h2>
        <ul class="liste-fichiers">${mesDocs.map((d, i) => `<li><div><strong>${esc(d.titre)}</strong> ${cibleHtml(d, groupes)}${d.description ? `<p>${esc(d.description)}</p>` : ''}<p class="aide">${esc(d.nom)}</p></div>
          ${boutonsFichierHtml(i, d.nom)}</li>`).join('')}</ul>
      </section>` : ''}
      ${mesAnnonces.length ? `<section>
        <h2>Annonces réservées à vos groupes</h2>
        ${mesAnnonces.map((a) => `<article class="annonce"><header><h3>${esc(a.titre)}</h3><time>${esc(new Date(a.created_at).toLocaleDateString('fr-FR'))}</time></header>
          ${cibleHtml(a, groupes)}<div class="texte">${texteEnParagraphes(a.contenu)}</div></article>`).join('')}
      </section>` : ''}
      ${autres.length ? `<section class="carte">
        <h2>Les autres groupes et factions du GN</h2>
        <ul class="autres-groupes">${autres.map((g) => `<li>${pastilleGroupeHtml(g)} <small class="aide">${esc(GENRES_GROUPE[g.genre] || '')}</small>${g.description ? `<div class="texte">${texteEnParagraphes(g.description)}</div>` : ''}</li>`).join('')}</ul>
      </section>` : ''}`;
    brancherBoutonsFichier(vue, mesDocs, api.documentUrl);
  }

  return { vueGroupes };
}
