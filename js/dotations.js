// Dotations de matériel (lot U) : ce que l'orga remet à chaque joueur ou PNJ au début du jeu.
// Cinq sources : pour tous, par archétype, par compétence, par groupe ou faction, et des dotations spéciales pour une personne.
// Ce que reçoit chacun est calculé à partir de ces règles et des fiches de perso : le joueur le voit
// sur sa fiche, les orgas ont la liste à préparer (totaux) et la liste par personne pour la distribution.
import { esc, toast, action, fmtDateCourte, badgeRole } from './ui.js?v=116';

// ctx : le même que pour les outils des orgas ; aides : fonctions partagées de outils.js
export function creerDotations(ctx, { telechargerCsv, imprimer, nomDe }) {
  const { api, vue, moi, estMj, aDroit, mod, gn } = ctx;

  const SOURCES = [
    ['base', 'Pour tous', 'Le même matériel pour tout le monde (ou pour tous les PNJ).'],
    ['archetype', 'Par archétype', 'Chaque joueur de l\'archétype le reçoit.'],
    ['competence', 'Par compétence', 'Chaque joueur qui a la compétence sur sa fiche le reçoit.'],
    ['groupe', 'Par groupe ou faction', 'Chaque membre du groupe ou de la faction le reçoit (joueurs et PNJ). Un groupe secret le reste : seuls ses membres voient ce matériel.'],
    ['special', 'Spéciale', 'Pour une seule personne (objet de scénario, accessoire prêté…).'],
  ];
  const POUR = { joueurs: 'les joueurs', pnj: 'les PNJ', tous: 'joueurs et PNJ' };
  const sansAccent = (t) => String(t ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ');
  const avecCompetences = () => mod('competences');
  const avecGroupes = () => mod('groupes');
  const sourcesActives = () => SOURCES.filter(([s]) => (s !== 'competence' || avecCompetences()) && (s !== 'groupe' || avecGroupes()));
  // Groupes et factions du GN, et qui en fait partie (un joueur ne reçoit que ses propres appartenances)
  async function chargerGroupes() {
    if (!avecGroupes()) return { groupes: [], membresDe: new Map() };
    const [groupes, membres] = await Promise.all([api.listGroupes().catch(() => []), api.listGroupeMembres().catch(() => [])]);
    const membresDe = new Map();
    membres.forEach((m) => { if (!membresDe.has(m.user_id)) membresDe.set(m.user_id, new Set()); membresDe.get(m.user_id).add(m.groupe_id); });
    return { groupes, membresDe };
  }
  const nomGroupe = (grp, id) => {
    const g = grp?.groupes?.find((x) => x.id === id);
    return g ? `${g.genre === 'faction' ? 'faction' : 'groupe'} ${g.nom}` : 'groupe supprimé';
  };

  // ===================================================================
  //  Calcul : ce que reçoit une personne
  // ===================================================================
  // Lignes de dotation qui concernent une personne (joueur ou PNJ), avec leur origine
  function lignesDe(personne, perso, dotations, regles, grp) {
    if (!personne || personne.liste_attente || !['joueur', 'pnj'].includes(personne.role)) return [];
    const pnj = personne.role === 'pnj';
    const comps = new Set(pnj ? [] : perso?.competences || []);
    const nomComp = (id) => regles?.comps?.find((c) => c.id === id)?.nom || 'compétence supprimée';
    const nomArch = (id) => regles?.archetypes?.find((a) => a.id === id)?.nom || 'archétype supprimé';
    return dotations.filter((d) => {
      if (d.source === 'base') return d.pour === 'tous' || d.pour === (pnj ? 'pnj' : 'joueurs');
      if (d.source === 'archetype') return !pnj && !!perso?.archetype_id && d.archetype_id === perso.archetype_id;
      if (d.source === 'competence') return avecCompetences() && comps.has(d.competence_id);
      if (d.source === 'groupe') return avecGroupes() && !!grp?.membresDe.get(personne.id)?.has(d.groupe_id);
      return d.user_id === personne.id;
    }).map((d) => ({
      ...d,
      origine: d.source === 'base' ? 'pour tous' : d.source === 'archetype' ? `archétype ${nomArch(d.archetype_id)}`
        : d.source === 'competence' ? `compétence ${nomComp(d.competence_id)}` : d.source === 'groupe' ? nomGroupe(grp, d.groupe_id) : 'spécial',
    }));
  }
  // Même objet venant de plusieurs sources : une seule ligne, quantités additionnées
  function regrouper(lignes) {
    const m = new Map();
    lignes.forEach((l) => {
      const k = sansAccent(l.objet);
      if (!m.has(k)) m.set(k, { objet: l.objet, quantite: 0, origines: [], notes: [] });
      const o = m.get(k);
      o.quantite += l.quantite;
      o.origines.push({ libelle: l.origine, quantite: l.quantite, source: l.source });
      if (l.note && !o.notes.includes(l.note)) o.notes.push(l.note);
    });
    return [...m.values()].sort((a, b) => a.objet.localeCompare(b.objet, 'fr'));
  }
  const materielDe = (personne, perso, dotations, regles, grp) => regrouper(lignesDe(personne, perso, dotations, regles, grp));
  const texteOrigines = (o) => o.origines.map((x) => `${x.libelle}${o.origines.length > 1 ? ` ×${x.quantite}` : ''}`).join(', ');
  // la fiche n'est pas encore validée : ce qui vient des compétences et de l'archétype peut encore changer
  const provisoire = (perso, materiel) => perso?.statut !== 'valide' && materiel.some((o) => o.origines.some((x) => x.source === 'competence' || x.source === 'archetype'));
  const nbObjets = (materiel) => materiel.reduce((t, o) => t + o.quantite, 0);

  function listeMaterielHtml(materiel, { origines = true } = {}) {
    if (!materiel.length) return '<p class="vide">Aucun matériel prévu.</p>';
    return `<ul class="liste-materiel">${materiel.map((o) => `<li><span class="materiel-qte">${o.quantite} ×</span> <strong>${esc(o.objet)}</strong>
      ${origines ? `<small class="aide">${esc(texteOrigines(o))}</small>` : ''}${o.notes.length ? `<br><small>${o.notes.map(esc).join(' · ')}</small>` : ''}</li>`).join('')}</ul>`;
  }

  // Tout ce qu'il faut pour les vues des orgas
  async function chargerOrga() {
    const [dotations, profils, persos, regles, remises, grp] = await Promise.all([
      api.listDotations(), api.listProfiles(), api.listPersonnages(), ctx.regles(), api.listRemisesDotations().catch(() => []), chargerGroupes(),
    ]);
    const persoDe = new Map(persos.map((p) => [p.joueur_id, p]));
    const remiseDe = new Map(remises.map((r) => [r.user_id, r]));
    const gens = profils.filter((p) => ['joueur', 'pnj'].includes(p.role) && !p.liste_attente).map((p) => {
      const perso = persoDe.get(p.id) || null;
      const materiel = materielDe(p, perso, dotations, regles, grp);
      return { p, perso, materiel, remise: remiseDe.get(p.id) || null, nom: perso?.nom || '', joueur: nomDe(p) };
    }).sort((a, b) => (a.p.role === b.p.role ? 0 : a.p.role === 'joueur' ? -1 : 1) || (a.nom || a.joueur).localeCompare(b.nom || b.joueur, 'fr'));
    return { dotations, profils, persos, regles, grp, gens, ev: gn() };
  }

  // Totaux à préparer : par objet, avec le détail par origine
  function totaux(D) {
    const m = new Map();
    D.gens.forEach((g) => g.materiel.forEach((o) => {
      const k = sansAccent(o.objet);
      if (!m.has(k)) m.set(k, { objet: o.objet, total: 0, personnes: 0, detail: new Map() });
      const t = m.get(k);
      t.total += o.quantite;
      t.personnes += 1;
      o.origines.forEach((x) => t.detail.set(x.libelle, (t.detail.get(x.libelle) || 0) + x.quantite));
    }));
    return [...m.values()].sort((a, b) => a.objet.localeCompare(b.objet, 'fr'));
  }
  const texteDetail = (t) => [...t.detail.entries()].map(([k, n]) => `${k} : ${n}`).join(' · ');
  const nomPersonne = (g) => (g.nom ? `${g.nom} (${g.joueur})` : g.joueur);

  // ===================================================================
  //  Vues des orgas
  // ===================================================================
  const ONGLETS = [['', 'Ce qu\'on donne'], ['preparer', 'À préparer'], ['distribution', 'Par personne']];

  async function vueDotations(param = '') {
    if (!estMj()) { vue.innerHTML = '<p class="vide">Réservé aux orgas.</p>'; return; }
    const D = await chargerOrga();
    let onglet = param || '';
    let pourQui = null;
    if (onglet.startsWith('pour-')) { pourQui = onglet.slice(5); onglet = ''; }
    if (!ONGLETS.some(([k]) => k === onglet)) onglet = '';
    const sansFiche = D.gens.filter((g) => g.p.role === 'joueur' && g.perso?.statut !== 'valide').length;
    vue.innerHTML = `
      <h1>Dotations de matériel</h1>
      <p class="aide">Ce que l'orga remet à chacun au début du jeu. Chaque joueur voit le sien sur sa fiche de perso. ${D.gens.length} personne(s) avec une place (hors liste d'attente).</p>
      <nav class="onglets onglets-liens">${ONGLETS.map(([k, t]) => `<a href="#dotations${k ? `/${k}` : ''}"${k === onglet ? ' class="actif" aria-current="page"' : ''}>${esc(t)}</a>`).join('')}</nav>
      ${onglet && sansFiche && D.dotations.some((d) => d.source === 'competence' || d.source === 'archetype')
    ? `<p class="encart encart-discret">${sansFiche} fiche(s) de joueur pas encore validée(s) : leur matériel lié aux compétences et à l'archétype peut encore changer.</p>` : ''}
      ${!aDroit('tous_joueurs') ? '<p class="encart encart-discret">Vous ne voyez que les fiches de vos joueurs : les totaux ne comptent qu\'eux.</p>' : ''}
      <div id="dt-contenu"></div>`;
    const zone = document.getElementById('dt-contenu');
    if (onglet === 'preparer') ongletPreparer(zone, D);
    else if (onglet === 'distribution') ongletDistribution(zone, D);
    else ongletRegles(zone, D, pourQui);
  }

  // ----- Ce qu'on donne : les règles de dotation -----
  function ongletRegles(zone, D, pourQui) {
    const { dotations, regles, gens, grp } = D;
    const gerer = aDroit('dotations');
    const personnes = gens.map((g) => [g.p.id, `${nomPersonne(g)}${g.p.role === 'pnj' ? ' · PNJ' : ''}`]);
    const nbArch = (id) => gens.filter((g) => g.p.role === 'joueur' && g.perso?.archetype_id === id).length;
    const nbGroupe = (id) => gens.filter((g) => grp.membresDe.get(g.p.id)?.has(id)).length;
    const nbComp = (id) => gens.filter((g) => g.p.role === 'joueur' && (g.perso?.competences || []).includes(id)).length;
    const opts = (liste, sel) => liste.map(([v, t]) => `<option value="${esc(v)}"${v === sel ? ' selected' : ''}>${esc(t)}</option>`).join('');
    const ligneHtml = (d) => `<li data-id="${esc(d.id)}"><span class="materiel-qte">${d.quantite} ×</span> <strong>${esc(d.objet)}</strong>
      ${d.source === 'base' ? `<small class="aide">pour ${esc(POUR[d.pour] || POUR.joueurs)}</small>` : ''}
      ${d.note ? `<br><small>${esc(d.note)}</small>` : ''}
      ${gerer ? `<span class="actions-ligne"><button type="button" class="lien" data-modifier="${esc(d.id)}">Modifier</button>
        <button type="button" class="lien lien-danger" data-retirer="${esc(d.id)}">Retirer</button></span>` : ''}</li>`;
    const liste = (l) => (l.length ? `<ul class="liste-materiel">${l.map(ligneHtml).join('')}</ul>` : '');
    const parCle = (source, cle, nommer, compter) => {
      const groupes = new Map();
      dotations.filter((d) => d.source === source).forEach((d) => { if (!groupes.has(d[cle])) groupes.set(d[cle], []); groupes.get(d[cle]).push(d); });
      return [...groupes.entries()].map(([k, l]) => [nommer(k), compter(k), l]).sort((a, b) => a[0].localeCompare(b[0], 'fr'))
        .map(([nom, n, l]) => `<h3>${esc(nom)} <small class="aide">${n}</small></h3>${liste(l)}`).join('');
    };
    const nomArch = (id) => regles.archetypes.find((a) => a.id === id)?.nom || '?';
    const nomComp = (id) => regles.comps.find((c) => c.id === id)?.nom || '?';
    const pluriel = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
    const sections = {
      base: liste(dotations.filter((d) => d.source === 'base')),
      archetype: parCle('archetype', 'archetype_id', nomArch, (id) => pluriel(nbArch(id), 'joueur')),
      competence: parCle('competence', 'competence_id', nomComp, (id) => `${pluriel(nbComp(id), 'joueur')} l'${nbComp(id) > 1 ? 'ont' : 'a'}`),
      groupe: parCle('groupe', 'groupe_id', (id) => { const n = nomGroupe(grp, id); return n.charAt(0).toUpperCase() + n.slice(1); },
        (id) => `${pluriel(nbGroupe(id), 'membre')}${grp.groupes.find((x) => x.id === id)?.secret ? ' · secret' : ''}`),
      special: parCle('special', 'user_id', (id) => personnes.find(([p]) => p === id)?.[1] || 'Personne partie', () => ''),
    };
    zone.innerHTML = `
      ${gerer ? `<form id="form-dotation" class="formulaire carte">
        <h2 id="dt-titre">Ajouter une dotation</h2>
        <input type="hidden" name="id">
        <div class="formulaire grille">
          <div class="champ"><label for="dt-objet">Objet <span class="requis">*</span></label>
            <input id="dt-objet" name="objet" required maxlength="120" placeholder="Ex. : Bourse de 10 écus, Lampe à huile…"></div>
          <div class="champ"><label for="dt-qte">Quantité <span class="requis">*</span></label>
            <input id="dt-qte" name="quantite" type="number" min="1" max="9999" value="1" required></div>
          <div class="champ"><label for="dt-source">Qui le reçoit ?</label>
            <select id="dt-source" name="source">${opts(sourcesActives().map(([s, t]) => [s, t]), pourQui ? 'special' : 'base')}</select></div>
          <div class="champ" data-pour="base"><label for="dt-pour">Pour</label>
            <select id="dt-pour" name="pour">${opts(Object.entries(POUR).map(([k, t]) => [k, `Tous ${t}`]), 'joueurs')}</select></div>
          <div class="champ" data-pour="archetype"><label for="dt-arch">Archétype</label>
            ${regles.archetypes.length ? `<select id="dt-arch" name="archetype_id">${opts(regles.archetypes.map((a) => [a.id, a.nom]))}</select>`
    : '<p class="aide">Aucun archétype : créez-les dans <a href="#competences/archetypes">Compétences</a>.</p>'}</div>
          <div class="champ" data-pour="competence"><label for="dt-comp">Compétence</label>
            ${regles.comps.length ? `<select id="dt-comp" name="competence_id">${opts(regles.comps.map((c) => [c.id, c.nom + (c.archetype_id ? ` (${nomArch(c.archetype_id)})` : '')]))}</select>`
    : '<p class="aide">Aucune compétence : créez-les dans <a href="#competences">Compétences</a>.</p>'}</div>
          <div class="champ" data-pour="groupe"><label for="dt-groupe">Groupe ou faction</label>
            ${grp.groupes.length ? `<select id="dt-groupe" name="groupe_id">${opts(grp.groupes.map((g) => [g.id, `${g.nom} (${g.genre === 'faction' ? 'faction' : 'groupe'}${g.secret ? ', secret' : ''})`]))}</select>`
    : '<p class="aide">Aucun groupe : créez-les dans <a href="#groupes">Groupes et factions</a>.</p>'}</div>
          <div class="champ" data-pour="special"><label for="dt-qui">Personne</label>
            ${personnes.length ? `<select id="dt-qui" name="user_id">${opts(personnes, pourQui)}</select>` : '<p class="aide">Personne n\'a encore de place dans ce GN.</p>'}</div>
          <div class="champ pleine"><label for="dt-note">Note (facultatif, visible de la personne)</label>
            <input id="dt-note" name="note" maxlength="300" placeholder="Ex. : prêté, à rendre à la fin du jeu"></div>
        </div>
        <p class="aide" id="dt-aide"></p>
        <div class="actions">
          <button class="bouton" type="submit" id="dt-valider">Ajouter</button>
          <button class="bouton bouton-secondaire" type="button" id="dt-annuler" hidden>Annuler</button>
        </div>
      </form>` : '<p class="encart encart-discret">Seuls les ORGA+ et les ORGA à qui on a confié les dotations peuvent les modifier. Vous pouvez consulter les listes et cocher le matériel remis.</p>'}
      ${sourcesActives().map(([s, titre, aide]) => `<section class="carte">
        <h2>${esc(titre)}</h2><p class="aide">${esc(aide)}</p>
        ${sections[s] || '<p class="vide">Rien pour l\'instant.</p>'}
      </section>`).join('')}
      ${!avecCompetences() && dotations.some((d) => d.source === 'competence') ? '<p class="encart encart-discret">Le module Compétences est désactivé : les dotations par compétence ne sont pas distribuées.</p>' : ''}
      ${!avecGroupes() && dotations.some((d) => d.source === 'groupe') ? '<p class="encart encart-discret">Le module Groupes et factions est désactivé : les dotations par groupe ne sont pas distribuées.</p>' : ''}`;

    zone.querySelectorAll('[data-retirer]').forEach((b) => {
      b.onclick = () => {
        const d = dotations.find((x) => x.id === b.dataset.retirer);
        if (!confirm(`Retirer « ${d.objet} » des dotations ?`)) return;
        action(b, async () => { await api.deleteDotation(d.id); await vueDotations(''); }, 'Dotation retirée.');
      };
    });
    const form = document.getElementById('form-dotation');
    if (!form) return;
    const AIDES = Object.fromEntries(SOURCES.map(([s, , a]) => [s, a]));
    const majSource = () => {
      const s = form.source.value;
      form.querySelectorAll('[data-pour]').forEach((el) => { el.hidden = el.dataset.pour !== s; });
      document.getElementById('dt-aide').textContent = AIDES[s] || '';
    };
    form.source.onchange = majSource;
    majSource();
    const remplir = (d) => {
      form.id.value = d?.id || '';
      form.objet.value = d?.objet || '';
      form.quantite.value = d?.quantite || 1;
      form.note.value = d?.note || '';
      if (d) {
        form.source.value = d.source;
        if (d.source === 'base') form.pour.value = d.pour;
        if (d.archetype_id && form.archetype_id) form.archetype_id.value = d.archetype_id;
        if (d.competence_id && form.competence_id) form.competence_id.value = d.competence_id;
        if (d.user_id && form.user_id) form.user_id.value = d.user_id;
        if (d.groupe_id && form.groupe_id) form.groupe_id.value = d.groupe_id;
      }
      document.getElementById('dt-titre').textContent = d ? 'Modifier la dotation' : 'Ajouter une dotation';
      document.getElementById('dt-valider').textContent = d ? 'Enregistrer' : 'Ajouter';
      document.getElementById('dt-annuler').hidden = !d;
      majSource();
    };
    zone.querySelectorAll('[data-modifier]').forEach((b) => {
      b.onclick = () => { remplir(dotations.find((x) => x.id === b.dataset.modifier)); form.scrollIntoView({ behavior: 'smooth' }); form.objet.focus(); };
    });
    document.getElementById('dt-annuler').onclick = () => remplir(null);
    if (pourQui) form.objet.focus();
    form.onsubmit = (e) => {
      e.preventDefault();
      const s = form.source.value;
      const d = {
        id: form.id.value || undefined,
        objet: form.objet.value.trim(),
        quantite: Math.max(1, Math.min(9999, Number(form.quantite.value) || 1)),
        note: form.note.value.trim() || null,
        source: s,
        pour: s === 'base' ? form.pour.value : 'joueurs',
        archetype_id: s === 'archetype' ? form.archetype_id?.value || null : null,
        competence_id: s === 'competence' ? form.competence_id?.value || null : null,
        user_id: s === 'special' ? form.user_id?.value || null : null,
        groupe_id: s === 'groupe' ? form.groupe_id?.value || null : null,
      };
      action(e.submitter, async () => {
        if (!d.objet) throw new Error('Indiquez l\'objet.');
        if ((s === 'archetype' && !d.archetype_id) || (s === 'competence' && !d.competence_id) || (s === 'special' && !d.user_id) || (s === 'groupe' && !d.groupe_id)) {
          throw new Error('Choisissez à qui va cette dotation.');
        }
        await api.saveDotation(d);
        await vueDotations('');
      }, d.id ? 'Dotation modifiée.' : 'Dotation ajoutée.');
    };
  }

  // ----- À préparer : totaux par objet -----
  function tableauTotauxHtml(T, { impression = false } = {}) {
    return `${impression ? '' : '<div class="tableau-conteneur">'}<table class="${impression ? 'liste' : 'tableau'}">
      <thead><tr>${impression ? '<th class="coche">Prêt</th>' : ''}<th>Objet</th><th>Total</th><th>Personnes</th><th>Détail</th></tr></thead>
      <tbody>${T.map((t) => `<tr>${impression ? '<td class="coche">☐</td>' : ''}<td><strong>${esc(t.objet)}</strong></td><td>${t.total}</td><td>${t.personnes}</td><td><small>${esc(texteDetail(t))}</small></td></tr>`).join('')}</tbody>
    </table>${impression ? '' : '</div>'}`;
  }
  function impressionPreparer(D) {
    const T = totaux(D);
    return `<h1>Matériel à préparer</h1><p class="sous">${esc(D.ev?.nom || '')} · ${D.gens.length} personne(s) · ${T.reduce((t, x) => t + x.total, 0)} objet(s) au total</p>
      ${tableauTotauxHtml(T, { impression: true })}
      <p class="pied">Liste imprimée de ForgeRôle le ${esc(fmtDateCourte(new Date().toISOString()))}.</p>`;
  }
  function ongletPreparer(zone, D) {
    const T = totaux(D);
    const total = T.reduce((t, x) => t + x.total, 0);
    const remis = D.gens.filter((g) => g.remise).length;
    const tuile = (valeur, libelle) => `<div class="tuile"><span class="tuile-valeur">${valeur}</span><span class="tuile-libelle">${libelle}</span></div>`;
    zone.innerHTML = `
      <div class="tuiles">${tuile(T.length, 'objets différents')}${tuile(total, 'objets au total')}${tuile(D.gens.filter((g) => g.materiel.length).length, 'personnes équipées')}${tuile(`${remis}/${D.gens.length}`, 'matériel remis')}</div>
      <div class="barre-outils">
        <button type="button" class="bouton bouton-secondaire" id="dt-imprimer">Imprimer la liste à préparer</button>
        <button type="button" class="bouton bouton-secondaire" id="dt-export">Exporter (tableur)</button>
      </div>
      ${T.length ? tableauTotauxHtml(T) : '<p class="vide">Aucune dotation pour l\'instant : ajoutez-en dans « Ce qu\'on donne ».</p>'}`;
    document.getElementById('dt-imprimer').onclick = () => imprimer(`Matériel à préparer - ${D.ev?.nom || 'GN'}`, impressionPreparer(D));
    document.getElementById('dt-export').onclick = () => exporterCsv(D);
  }

  // ----- Par personne : distribution -----
  function impressionParPersonne(D, gens, { unePage = false } = {}) {
    const bloc = (g) => `<section class="${unePage ? 'fiche' : 'bloc-materiel'}" style="page-break-inside: avoid; margin-bottom: 12pt;">
      <h2 style="margin-top: 0;">${esc(g.nom || g.joueur)}${g.nom ? ` <small style="font-weight: normal;">· ${esc(g.joueur)}</small>` : ''}${g.p.role === 'pnj' ? ' <small>(PNJ)</small>' : ''}</h2>
      ${g.materiel.length ? `<table class="liste"><thead><tr><th class="coche">✓</th><th>Qté</th><th>Objet</th><th>Pourquoi</th></tr></thead>
        <tbody>${g.materiel.map((o) => `<tr><td class="coche">☐</td><td>${o.quantite}</td><td><strong>${esc(o.objet)}</strong>${o.notes.length ? `<br><em>${o.notes.map(esc).join(' · ')}</em>` : ''}</td><td>${esc(texteOrigines(o))}</td></tr>`).join('')}</tbody></table>`
    : '<p><em>Aucun matériel.</em></p>'}
      <p style="margin: 2pt 0 0; font-size: 9pt;">Remis le ……………… par ………………${provisoire(g.perso, g.materiel) ? ' · <em>fiche pas encore validée</em>' : ''}</p>
    </section>`;
    return `${unePage ? '' : `<h1>Matériel par personne</h1><p class="sous">${esc(D.ev?.nom || '')} · ${gens.length} personne(s)</p>`}
      ${gens.map(bloc).join('')}
      ${unePage ? '' : `<p class="pied">Liste imprimée de ForgeRôle le ${esc(fmtDateCourte(new Date().toISOString()))}.</p>`}`;
  }
  function ongletDistribution(zone, D) {
    zone.innerHTML = `
      <div class="barre-outils">
        <input type="search" id="dt-cherche" placeholder="Chercher un perso ou un joueur…" aria-label="Chercher">
        <select id="dt-filtre" aria-label="Filtrer">
          <option value="">Tout le monde</option><option value="non">Matériel pas encore remis</option><option value="oui">Matériel remis</option>
          <option value="joueur">Joueurs</option><option value="pnj">PNJ</option>
        </select>
        <button type="button" class="bouton bouton-secondaire" id="dt-imprimer">Imprimer les listes affichées</button>
        <label class="case"><input type="checkbox" id="dt-une-page"> une page par personne (à glisser dans l'enveloppe)</label>
        <button type="button" class="bouton bouton-secondaire" id="dt-export">Exporter (tableur)</button>
      </div>
      <div id="dt-liste"></div>`;
    const cherche = document.getElementById('dt-cherche');
    const filtre = document.getElementById('dt-filtre');
    let affiches = D.gens;
    const rendre = () => {
      const q = sansAccent(cherche.value);
      const f = filtre.value;
      affiches = D.gens.filter((g) => (!q || sansAccent(`${g.nom} ${g.joueur}`).includes(q))
        && (!f || (f === 'oui' && g.remise) || (f === 'non' && !g.remise) || f === g.p.role));
      document.getElementById('dt-liste').innerHTML = affiches.length ? `<div class="tableau-conteneur"><table class="tableau">
        <thead><tr><th>Personne</th><th>Matériel</th><th>Remis</th></tr></thead>
        <tbody>${affiches.map((g) => `<tr>
          <td>${g.nom ? `<strong>${esc(g.nom)}</strong><br>` : ''}<a href="#joueur/${esc(g.p.id)}">${esc(g.joueur)}</a> ${g.p.role === 'pnj' ? badgeRole('pnj') : ''}
            ${provisoire(g.perso, g.materiel) ? '<br><small class="aide">fiche pas encore validée</small>' : ''}</td>
          <td>${listeMaterielHtml(g.materiel)}</td>
          <td><label class="case"><input type="checkbox" data-remis="${esc(g.p.id)}"${g.remise ? ' checked' : ''}${g.materiel.length || g.remise ? '' : ' disabled'}> remis</label>
            ${g.remise ? `<br><small class="aide">le ${esc(fmtDateCourte(g.remise.remis_le))}</small>` : ''}</td>
        </tr>`).join('')}</tbody></table></div>` : '<p class="vide">Personne ne correspond.</p>';
      document.querySelectorAll('[data-remis]').forEach((c) => {
        c.onchange = async () => {
          const g = D.gens.find((x) => x.p.id === c.dataset.remis);
          try {
            await api.setRemiseDotation(g.p.id, c.checked);
            g.remise = c.checked ? { remis_le: new Date().toISOString() } : null;
            toast(c.checked ? `Matériel de ${g.nom || g.joueur} noté remis.` : 'Remise annulée.');
            rendre();
          } catch (e) { c.checked = !c.checked; toast(e.message, 'erreur'); }
        };
      });
    };
    cherche.oninput = rendre;
    filtre.onchange = rendre;
    rendre();
    document.getElementById('dt-imprimer').onclick = () => {
      if (!affiches.length) { toast('Aucune personne à imprimer.', 'erreur'); return; }
      imprimer(`Matériel par personne - ${D.ev?.nom || 'GN'}`, impressionParPersonne(D, affiches, { unePage: document.getElementById('dt-une-page').checked }));
    };
    document.getElementById('dt-export').onclick = () => exporterCsv(D);
  }

  // Tableur : une ligne par personne et par objet
  function exporterCsv(D) {
    const lignes = [['Personnage', 'Joueur', 'Rôle', 'Objet', 'Quantité', 'Pourquoi', 'Note', 'Remis le']];
    D.gens.forEach((g) => g.materiel.forEach((o) => lignes.push([
      g.nom, g.joueur, g.p.role === 'pnj' ? 'PNJ' : 'Joueur', o.objet, o.quantite, texteOrigines(o), o.notes.join(' · '),
      g.remise ? fmtDateCourte(g.remise.remis_le) : '',
    ])));
    telechargerCsv(lignes, `dotations-${(D.ev?.slug || 'gn')}.csv`);
  }

  // ===================================================================
  //  Récapitulatifs : fiche perso du joueur, fiche PNJ, fiche joueur côté orgas, PDF
  // ===================================================================
  // Mon matériel (joueur ou PNJ) : carte à placer sous la fiche
  async function monMaterielHtml(perso) {
    if (!mod('dotations')) return '';
    const p = moi();
    if (!['joueur', 'pnj'].includes(p.role) || p.liste_attente) return '';
    const [dotations, regles, remises, grp] = await Promise.all([api.listDotations(), ctx.regles(), api.listRemisesDotations().catch(() => []), chargerGroupes()]);
    const materiel = materielDe(p, perso, dotations, regles, grp);
    const remise = remises.find((r) => r.user_id === p.id);
    return `<section class="carte" id="mon-materiel">
      <h2>Mon matériel ${remise ? '<span class="badge badge-valide">Remis ✔</span>' : ''}</h2>
      <p class="aide">Ce que l'orga vous remettra au début du jeu${p.role === 'joueur' ? ', selon votre archétype, vos compétences et vos groupes' : ''}.${remise ? ` Noté remis le ${esc(fmtDateCourte(remise.remis_le))}.` : ''}</p>
      ${materiel.length ? listeMaterielHtml(materiel) : '<p class="vide">Rien de prévu pour l\'instant.</p>'}
      ${provisoire(perso, materiel) ? '<p class="aide">Tant que votre fiche n\'est pas validée, cette liste peut encore changer.</p>' : ''}
    </section>`;
  }

  // Côté orgas, sur la fiche d'un joueur ou d'un PNJ
  async function materielCarteHtml(personne, perso) {
    if (!mod('dotations') || !['joueur', 'pnj'].includes(personne?.role)) return '';
    const [dotations, regles, remises, grp] = await Promise.all([api.listDotations(), ctx.regles(), api.listRemisesDotations().catch(() => []), chargerGroupes()]);
    const materiel = materielDe(personne, perso, dotations, regles, grp);
    const remise = remises.find((r) => r.user_id === personne.id);
    return `<section class="carte">
      <h2>Matériel ${remise ? '<span class="badge badge-valide">Remis ✔</span>' : ''}</h2>
      ${personne.liste_attente ? '<p class="aide">Sur liste d\'attente : pas de matériel tant qu\'il n\'a pas de place.</p>' : listeMaterielHtml(materiel)}
      ${remise ? `<p class="aide">Remis le ${esc(fmtDateCourte(remise.remis_le))}.</p>` : ''}
      <p><a href="#dotations/distribution">Distribution</a>${aDroit('dotations') && !personne.liste_attente ? ` · <a href="#dotations/pour-${esc(personne.id)}">Ajouter une dotation spéciale</a>` : ''}</p>
    </section>`;
  }

  // Pour l'export PDF des fiches : matériel de chaque joueur (null si le module est coupé)
  async function materielPourFiches(personnes, persos) {
    if (!mod('dotations')) return null;
    const [dotations, regles, grp] = await Promise.all([api.listDotations(), ctx.regles(), chargerGroupes()]);
    const persoDe = new Map(persos.map((x) => [x.joueur_id, x]));
    return new Map(personnes.map((p) => [p.id, materielDe(p, persoDe.get(p.id), dotations, regles, grp)]));
  }
  const materielImpressionHtml = (materiel) => (materiel?.length
    ? `<h2>Matériel remis par l'orga</h2><ul>${materiel.map((o) => `<li>${o.quantite} × <strong>${esc(o.objet)}</strong>${o.notes.length ? ` · <em>${o.notes.map(esc).join(' · ')}</em>` : ''}</li>`).join('')}</ul>` : '');

  // Résumé d'une ligne (liste des joueurs, tableau de bord…)
  const resumeMateriel = (materiel) => `${nbObjets(materiel)} objet(s)`;

  return { vueDotations, monMaterielHtml, materielCarteHtml, materielPourFiches, materielImpressionHtml, resumeMateriel };
}
