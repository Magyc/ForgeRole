// Outils des orgas (lot J) : export PDF des fiches, liens entre persos et carte,
// paiements, logistique, recherche, trombinoscope, retours après le jeu, page souvenir, dotations de matériel.
// La plupart sont des modules activables par GN (Infos du GN > Modules).
import {
  esc, toast, action, fmtDateCourte, nomComplet, avatarHtml, badgeRole, ROLES_GN, champsHtml, lireChamps,
  champsFiche, valeurChamp, SEXES, STATUTS_PERSO, redimensionnerImage, texteEnParagraphes, champsRetour,
  TYPES_LIEN, gnTermine, DROITS_IMAGE, badgeDroitImage, telechargerCsv, lireFichierTexte, prixDeBase, prixSolidaire, avecSolidaire,
  demandeSolidaireHtml, donLibreHtml,
} from './ui.js?v=121';

export const VERSION = '?v=121'; // vérifiée par espace.js au chargement

// ctx : { api, vue, moi, estMj, estMjPlus, aDroit, mod, gn (GN ouvert), regles (archétypes, compétences, budget), estSuperAdmin }
export function creerOutils(ctx) {
  const { api, vue, moi, aDroit, mod, gn } = ctx;
  const sansAccent = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const euros = (n) => (n == null || n === '' ? '—' : `${Number(n).toLocaleString('fr-FR', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`);
  const nomDe = (x) => `${x.prenom || ''} ${x.nom || ''}`.trim() || 'Sans nom';

  // ===================================================================
  //  Export PDF des fiches : page imprimable, « Enregistrer en PDF » dans la fenêtre d'impression
  // ===================================================================
  const STYLE_IMPRESSION = `
    @page { size: A4; margin: 16mm 14mm; }
    * { box-sizing: border-box; }
    body { font: 11pt/1.45 Georgia, 'Times New Roman', serif; color: #111; margin: 0; }
    .fiche { page-break-after: always; }
    .fiche:last-child { page-break-after: auto; }
    h1 { font-size: 22pt; margin: 0 0 2pt; }
    h2 { font-size: 13pt; margin: 14pt 0 4pt; border-bottom: 1px solid #999; padding-bottom: 2pt; }
    .sous { color: #555; margin: 0 0 10pt; font-style: italic; }
    table.infos { border-collapse: collapse; width: 100%; margin: 4pt 0; }
    table.infos td { border: 1px solid #ccc; padding: 3pt 6pt; vertical-align: top; }
    table.infos td:first-child { width: 30%; color: #444; }
    .champ { margin: 0 0 6pt; } .champ strong { display: block; color: #333; }
    .champ p { margin: 0 0 4pt; }
    ul { margin: 0; padding-left: 16pt; } li { margin: 0 0 4pt; }
    .secret { border: 2px solid #900; padding: 6pt 8pt; margin-top: 12pt; }
    .secret h2 { color: #900; border: 0; margin-top: 0; }
    .pied { color: #777; font-size: 8pt; margin-top: 14pt; }
    table.liste { border-collapse: collapse; width: 100%; margin: 4pt 0 10pt; font-size: 9.5pt; }
    table.liste th, table.liste td { border: 1px solid #bbb; padding: 3pt 5pt; text-align: left; vertical-align: top; }
    table.liste th { background: #eee; }
    table.liste tr { page-break-inside: avoid; }
    td.coche { width: 16pt; text-align: center; font-size: 12pt; }`;

  function ficheImpressionHtml({ perso, joueur, regles, liens = [], secret = null, materiel = null }) {
    const ev = gn();
    const arch = regles?.archetypes?.find((a) => a.id === perso?.archetype_id);
    const comps = (perso?.competences || []).map((id) => regles?.comps?.find((c) => c.id === id)).filter(Boolean);
    const lignes = [
      ['Joueur', joueur], ['Archétype', arch?.nom], ['Âge', perso?.age], ['Sexe', SEXES[perso?.sexe]],
      ['Statut de la fiche', STATUTS_PERSO[perso?.statut]], ['État', perso?.vivant === false ? 'Mort' : null],
    ].filter(([, v]) => v != null && v !== '');
    const champs = champsFiche(ev).map((c) => [c.libelle, valeurChamp(perso, c.cle)]).filter(([, v]) => String(v ?? '').trim());
    return `<article class="fiche">
      <h1>${esc(perso?.nom || 'Personnage sans nom')}</h1>
      <p class="sous">${esc(ev?.nom || '')}${ev?.sous_titre ? ` · ${esc(ev.sous_titre)}` : ''}</p>
      <table class="infos">${lignes.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</table>
      ${champs.length ? `<h2>Fiche</h2>${champs.map(([k, v]) => `<div class="champ"><strong>${esc(k)}</strong>${texteEnParagraphes(String(v))}</div>`).join('')}` : ''}
      ${mod('competences') && comps.length ? `<h2>Compétences (${comps.reduce((t, c) => t + c.cout, 0)} points)</h2><ul>${comps.map((c) => `<li><strong>${esc(c.nom)}</strong> (${c.cout} pt${c.cout > 1 ? 's' : ''})${c.description ? ` : ${esc(c.description)}` : ''}${c.effet ? `<br><em>Effet :</em> ${esc(c.effet)}` : ''}</li>`).join('')}</ul>` : ''}
      ${materiel && dotations ? dotations.materielImpressionHtml(materiel) : ''}
      ${liens.length ? `<h2>Liens</h2><ul>${liens.map((l) => `<li><strong>${esc(l.autre)}</strong> · ${esc(TYPES_LIEN[l.type]?.nom || l.type)}${l.description ? ` : ${esc(l.description)}` : ''}</li>`).join('')}</ul>` : ''}
      ${secret && (secret.traits_secrets || secret.notes) ? `<div class="secret"><h2>Réservé aux ORGA</h2>
        ${secret.traits_secrets ? `<div class="champ"><strong>Secrets du personnage</strong>${texteEnParagraphes(secret.traits_secrets)}</div>` : ''}
        ${secret.notes ? `<div class="champ"><strong>Notes des ORGA</strong>${texteEnParagraphes(secret.notes)}</div>` : ''}</div>` : ''}
      <p class="pied">Fiche exportée de ForgeRôle le ${esc(fmtDateCourte(new Date().toISOString()))}.</p>
    </article>`;
  }

  // Ouvre la fenêtre d'impression du navigateur (choisir « Enregistrer au format PDF »)
  function imprimer(titre, corps) {
    const cadre = document.createElement('iframe');
    cadre.setAttribute('aria-hidden', 'true');
    cadre.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    document.body.appendChild(cadre);
    const doc = cadre.contentDocument;
    doc.open();
    doc.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>${esc(titre)}</title><style>${STYLE_IMPRESSION}</style></head><body>${corps}</body></html>`);
    doc.close();
    setTimeout(() => {
      cadre.contentWindow.focus();
      cadre.contentWindow.print();
      setTimeout(() => cadre.remove(), 60000);
    }, 200);
  }

  // Dotations de matériel (lot U, js/dotations.js) : récapitulatif sur les fiches et vues des orgas
  // (fichier chargé à la première utilisation, seulement si le module est activé)
  let dotations = null;
  const chargerDotations = async () => (dotations ||= (await import('./dotations.js?v=121')).creerDotations(ctx, { telechargerCsv, imprimer, nomDe }));
  const deDotations = (fonction, sinon = '') => async (...args) => (mod('dotations') ? (await chargerDotations())[fonction](...args) : sinon);

  // Ma fiche (joueur)
  async function imprimerMaFiche() {
    const [perso, regles, liens] = await Promise.all([api.getPersonnage(moi().id), ctx.regles(), mod('liens') ? api.mesLiens() : []]);
    if (!perso) throw new Error('Vous n\'avez pas encore de fiche.');
    const materiel = await deDotations('materielPourFiches', null)([moi()], [perso]).catch(() => null);
    imprimer(`Fiche - ${perso.nom || 'perso'}`, ficheImpressionHtml({
      perso, joueur: nomComplet(moi()), regles, liens: liens.map((l) => ({ ...l, autre: l.autre_perso })), materiel: materiel?.get(moi().id),
    }));
  }

  // Fiches de plusieurs joueurs (orgas) ; secrets : ajoute la fiche secrète ORGA
  async function imprimerFiches(joueurIds, { secrets = false } = {}) {
    const [persos, profils, regles, liens, carte, lesSecrets] = await Promise.all([
      api.listPersonnages(), api.listProfiles(), ctx.regles(), mod('liens') ? api.listLiens() : [], mod('liens') ? api.persosCarte() : [],
      secrets ? api.listSecrets().catch(() => []) : [],
    ]);
    const nomPerso = (jid) => carte.find((c) => c.joueur_id === jid)?.perso || persos.find((p) => p.joueur_id === jid)?.nom || carte.find((c) => c.joueur_id === jid)?.joueur || '?';
    const choisis = persos.filter((p) => joueurIds.includes(p.joueur_id))
      .sort((a, b) => (a.nom || '').localeCompare(b.nom || ''));
    if (!choisis.length) throw new Error('Aucune fiche de personnage à exporter.');
    const materiels = await deDotations('materielPourFiches', null)(profils.filter((p) => joueurIds.includes(p.id)), persos).catch(() => null);
    const corps = choisis.map((perso) => {
      const j = profils.find((p) => p.id === perso.joueur_id);
      const sesLiens = liens.filter((l) => l.de === perso.joueur_id || (l.reciproque && l.vers === perso.joueur_id))
        .map((l) => ({ ...l, autre: nomPerso(l.de === perso.joueur_id ? l.vers : l.de) }));
      return ficheImpressionHtml({ perso, joueur: j ? nomComplet(j) : '', regles, liens: sesLiens, secret: lesSecrets.find((s) => s.joueur_id === perso.joueur_id), materiel: materiels?.get(perso.joueur_id) });
    }).join('');
    imprimer(choisis.length === 1 ? `Fiche - ${choisis[0].nom || 'perso'}` : `Fiches - ${gn()?.nom || 'GN'}`, corps);
  }

  // ===================================================================
  //  Liens entre persos + carte des relations
  // ===================================================================
  async function vueLiens(onglet = 'carte') {
    const [persos, liens] = await Promise.all([api.persosCarte(), api.listLiens()]);
    const nom = (jid) => {
      const p = persos.find((x) => x.joueur_id === jid);
      return p ? (p.perso || `(${p.joueur})`) : '?';
    };
    const options = (sel) => persos.map((p) => `<option value="${esc(p.joueur_id)}"${p.joueur_id === sel ? ' selected' : ''}>${esc(p.perso || 'Sans nom')} (${esc(p.joueur)})</option>`).join('');
    const typeOpts = (sel) => Object.entries(TYPES_LIEN).map(([k, t]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${esc(t.nom)}</option>`).join('');
    vue.innerHTML = `
      <h1>Liens entre persos <span class="compteur">${liens.length}</span></h1>
      <p class="aide">Alliés, rivaux, familles, secrets… Un lien « connu » apparaît sur la fiche du joueur (des deux joueurs s'il est réciproque). Les autres restent entre orgas.</p>
      <div class="onglets onglets-liens"><a href="#liens/carte"${onglet !== 'liste' ? ' class="actif" aria-current="page"' : ''}>Carte</a><a href="#liens/liste"${onglet === 'liste' ? ' class="actif" aria-current="page"' : ''}>Liste</a></div>
      ${persos.length < 2 ? '<p class="vide">Il faut au moins deux joueurs inscrits pour créer des liens.</p>' : `
      <form id="form-lien" class="formulaire carte">
        <h2 id="titre-lien">Ajouter un lien</h2>
        <input type="hidden" name="id">
        <div class="formulaire grille">
          <div class="champ"><label for="l-de">Personnage</label><select id="l-de" name="de" required><option value="">—</option>${options()}</select></div>
          <div class="champ"><label for="l-type">Lien</label><select id="l-type" name="type">${typeOpts('allie')}</select></div>
          <div class="champ"><label for="l-vers">Avec</label><select id="l-vers" name="vers" required><option value="">—</option>${options()}</select></div>
          <div class="champ pleine"><label for="l-desc">Description</label><input id="l-desc" name="description" placeholder="Frères d'armes depuis la bataille de Vel, se doivent la vie…"></div>
        </div>
        <div class="cases">
          <label class="case"><input type="checkbox" name="reciproque" checked> Réciproque (vaut dans les deux sens)</label>
          <label class="case"><input type="checkbox" name="connu" checked> Connu des joueurs (affiché sur leur fiche)</label>
        </div>
        <div class="actions"><button type="button" class="lien" id="annuler-lien" hidden>Annuler la modification</button><button class="bouton" type="submit">Enregistrer le lien</button></div>
      </form>`}
      ${onglet === 'liste' ? `
      <div class="tableau-conteneur"><table class="tableau">
        <thead><tr><th>Personnage</th><th>Lien</th><th>Avec</th><th>Description</th><th>Visible</th><th></th></tr></thead>
        <tbody>${liens.map((l) => `<tr>
          <td>${esc(nom(l.de))}</td><td><span class="pastille-lien" style="--c:${TYPES_LIEN[l.type]?.couleur || '#888'}"></span> ${esc(TYPES_LIEN[l.type]?.nom || l.type)}${l.reciproque ? ' ↔' : ' →'}</td>
          <td>${esc(nom(l.vers))}</td><td>${esc(l.description || '')}</td><td>${l.connu ? 'Connu' : '<span class="badge badge-vide">Secret orga</span>'}</td>
          <td class="actions-ligne"><button type="button" class="lien" data-modifier="${esc(l.id)}">Modifier</button> <button type="button" class="lien lien-danger" data-supprimer="${esc(l.id)}">Supprimer</button></td></tr>`).join('')
  || '<tr><td colspan="6" class="vide">Aucun lien pour l\'instant.</td></tr>'}</tbody></table></div>`
    : `<section class="carte carte-relations"><div class="legende">${Object.values(TYPES_LIEN).map((t) => `<span><span class="pastille-lien" style="--c:${t.couleur}"></span> ${esc(t.nom)}</span>`).join('')}<span>- - - secret orga</span></div>
        <div id="carte-liens"></div><p class="aide">Cliquez sur un personnage pour voir ses liens ; double-cliquez pour ouvrir sa fiche.</p></section>`}`;

    const form = document.getElementById('form-lien');
    if (form) {
      const remettre = () => { form.reset(); form.id.value = ''; document.getElementById('titre-lien').textContent = 'Ajouter un lien'; document.getElementById('annuler-lien').hidden = true; };
      document.getElementById('annuler-lien').onclick = remettre;
      form.onsubmit = (e) => {
        e.preventDefault();
        if (form.de.value === form.vers.value) { toast('Choisissez deux personnages différents.', 'erreur'); return; }
        const d = { de: form.de.value, vers: form.vers.value, type: form.type.value, description: form.description.value.trim() || null, reciproque: form.reciproque.checked, connu: form.connu.checked };
        if (form.id.value) d.id = form.id.value;
        action(e.submitter, async () => { await api.saveLien(d); await vueLiens(onglet); }, 'Lien enregistré.');
      };
      vue.querySelectorAll('[data-modifier]').forEach((b) => {
        b.onclick = () => {
          const l = liens.find((x) => x.id === b.dataset.modifier);
          Object.assign(form.id, { value: l.id });
          form.de.value = l.de; form.vers.value = l.vers; form.type.value = l.type; form.description.value = l.description || '';
          form.reciproque.checked = l.reciproque; form.connu.checked = l.connu;
          document.getElementById('titre-lien').textContent = 'Modifier le lien';
          document.getElementById('annuler-lien').hidden = false;
          form.scrollIntoView({ behavior: 'smooth' });
        };
      });
    }
    vue.querySelectorAll('[data-supprimer]').forEach((b) => {
      b.onclick = () => {
        if (!confirm('Supprimer ce lien ?')) return;
        action(b, async () => { await api.deleteLien(b.dataset.supprimer); await vueLiens(onglet); }, 'Lien supprimé.');
      };
    });
    const zone = document.getElementById('carte-liens');
    if (zone) dessinerCarte(zone, persos, liens);
  }

  // Carte des relations : placement par forces (calculé une fois), en SVG
  function dessinerCarte(zone, persos, liens) {
    const relies = new Set(liens.flatMap((l) => [l.de, l.vers]));
    const noeuds = persos.filter((p) => relies.has(p.joueur_id)).map((p, i, t) => {
      const a = (2 * Math.PI * i) / t.length;
      return { id: p.joueur_id, nom: p.perso || p.joueur, mort: p.vivant === false, x: Math.cos(a) * 250, y: Math.sin(a) * 250, vx: 0, vy: 0 };
    });
    if (!noeuds.length) { zone.innerHTML = '<p class="vide">Aucun lien pour l\'instant : ajoutez-en un avec le formulaire ci-dessus.</p>'; return; }
    const par = new Map(noeuds.map((n) => [n.id, n]));
    const aretes = liens.filter((l) => par.has(l.de) && par.has(l.vers));
    for (let it = 0; it < 400; it++) {
      const k = 1 - it / 400;
      for (const a of noeuds) {
        for (const b of noeuds) {
          if (a === b) continue;
          const dx = a.x - b.x, dy = a.y - b.y, d2 = Math.max(dx * dx + dy * dy, 100);
          a.vx += (dx / d2) * 2500; a.vy += (dy / d2) * 2500;
        }
        a.vx -= a.x * 0.06; a.vy -= a.y * 0.06; // gravité : garde les groupes séparés près du centre
      }
      for (const l of aretes) {
        const a = par.get(l.de), b = par.get(l.vers);
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 1, f = (d - 130) * 0.05;
        a.vx += (dx / d) * f; a.vy += (dy / d) * f; b.vx -= (dx / d) * f; b.vy -= (dy / d) * f;
      }
      for (const n of noeuds) { n.x += Math.max(-20, Math.min(20, n.vx)) * k; n.y += Math.max(-20, Math.min(20, n.vy)) * k; n.vx *= 0.5; n.vy *= 0.5; }
    }
    const xs = noeuds.map((n) => n.x), ys = noeuds.map((n) => n.y);
    const marge = 90;
    let [x0, y0] = [Math.min(...xs) - marge, Math.min(...ys) - 40];
    let [l0, h0] = [Math.max(...xs) - x0 + marge, Math.max(...ys) - y0 + 50];
    if (l0 < 640) { x0 -= (640 - l0) / 2; l0 = 640; }
    if (h0 < 360) { y0 -= (360 - h0) / 2; h0 = 360; }
    zone.innerHTML = `<svg viewBox="${x0} ${y0} ${l0} ${h0}" class="svg-liens" role="img" aria-label="Carte des liens entre personnages">
      <defs><marker id="fleche" viewBox="0 0 10 10" refX="22" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0L10,5L0,10z" fill="context-stroke"/></marker></defs>
      ${aretes.map((l) => {
    const a = par.get(l.de), b = par.get(l.vers);
    return `<line data-de="${esc(l.de)}" data-vers="${esc(l.vers)}" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${TYPES_LIEN[l.type]?.couleur || '#888'}" stroke-width="2.5"${l.connu ? '' : ' stroke-dasharray="6 5"'}${l.reciproque ? '' : ' marker-end="url(#fleche)"'}><title>${esc(`${a.nom} → ${b.nom} : ${TYPES_LIEN[l.type]?.nom || l.type}${l.description ? ` (${l.description})` : ''}`)}</title></line>`;
  }).join('')}
      ${noeuds.map((n) => `<g class="noeud${n.mort ? ' mort' : ''}" data-id="${esc(n.id)}" tabindex="0" transform="translate(${n.x},${n.y})"><circle r="11"/><text y="26" text-anchor="middle">${esc(n.mort ? `☠ ${n.nom}` : n.nom)}</text></g>`).join('')}
    </svg>`;
    const svg = zone.querySelector('svg');
    let choisi = null;
    const surligner = (id) => {
      choisi = choisi === id ? null : id;
      svg.classList.toggle('filtre', !!choisi);
      svg.querySelectorAll('line').forEach((l) => l.classList.toggle('actif', !!choisi && (l.dataset.de === choisi || l.dataset.vers === choisi)));
      const voisins = new Set([choisi, ...aretes.filter((l) => l.de === choisi || l.vers === choisi).flatMap((l) => [l.de, l.vers])]);
      svg.querySelectorAll('.noeud').forEach((g) => g.classList.toggle('actif', !!choisi && voisins.has(g.dataset.id)));
    };
    svg.querySelectorAll('.noeud').forEach((g) => {
      g.onclick = () => surligner(g.dataset.id);
      g.onkeydown = (e) => { if (e.key === 'Enter') location.hash = `joueur/${encodeURIComponent(g.dataset.id)}`; if (e.key === ' ') { e.preventDefault(); surligner(g.dataset.id); } };
      g.ondblclick = () => { location.hash = `joueur/${encodeURIComponent(g.dataset.id)}`; };
    });
  }

  // Liens connus, sur la fiche du joueur
  async function mesLiensHtml() {
    if (!mod('liens')) return '';
    const liens = await api.mesLiens().catch(() => []);
    if (!liens.length) return '';
    return `<section class="carte"><h2>Mes liens</h2><ul class="liste-liens">${liens.map((l) => `<li><span class="pastille-lien" style="--c:${TYPES_LIEN[l.type]?.couleur || '#888'}"></span>
      <strong>${esc(l.autre_perso)}</strong> <small class="aide">(joué par ${esc(l.autre_joueur)})</small> · ${esc(TYPES_LIEN[l.type]?.nom || l.type)}${l.description ? `<br>${esc(l.description)}` : ''}</li>`).join('')}</ul></section>`;
  }

  // ===================================================================
  //  Paiements
  // ===================================================================
  const prixParDefaut = (role) => prixDeBase(gn(), role);
  // demande de PAF solidaire en cours : le montant n'est pas encore décidé, on n'attend pas de paiement
  const solidaireEnCours = (p) => mod('solidaire') && ['demande', 'propose'].includes(p.solidaire_statut);
  const etatPaiement = (p) => {
    const du = p.montant_du ?? prixParDefaut(p.role);
    const paye = Number(p.montant_paye || 0);
    if (!paye && solidaireEnCours(p)) return 'solidaire';
    if (du == null) return paye > 0 ? 'paye' : 'inconnu';
    if (paye >= du) return 'paye';
    return paye > 0 ? 'partiel' : 'a_payer';
  };
  const ETATS_PAIEMENT = { paye: ['Payé', 'badge-valide'], partiel: ['Partiel', 'badge-attente'], a_payer: ['À payer', 'badge-soumis'], solidaire: ['PAF solidaire demandée', 'badge-attente'], inconnu: ['Montant à fixer', 'badge-vide'] };
  const MOYENS = ['Billetterie', 'Virement', 'Chèque', 'Espèces', 'Autre'];

  const debutLigne = (p) => `<tr data-id="${esc(p.user_id)}">
          <td class="titre-carte">${esc(nomDe(p))} ${badgeRole(p.role)}${p.liste_attente ? ' <span class="badge badge-attente">Liste d\'attente</span>' : ''}</td>
          <td data-label="Statut"><span><span class="badge ${ETATS_PAIEMENT[p.etat][1]}">${ETATS_PAIEMENT[p.etat][0]}</span>${mod('solidaire') && p.solidaire_statut === 'accepte' ? ' <span class="badge badge-vide">PAF solidaire</span>' : ''}${surplusDe(p) ? ` <span class="badge badge-valide" title="Payé en plus du prix de base">+ ${euros(surplusDe(p))}</span>` : ''}</span></td>`;
  const ligneLecture = (p) => `${debutLigne(p)}
          <td data-label="Payé"><span><strong>${euros(p.montant_paye || 0)}</strong>${p.du != null ? ` sur ${euros(p.du)}` : ''}</span></td>
          <td data-label="Moyen, référence">${esc([p.moyen, p.reference].filter(Boolean).join(' · ')) || '<span class="vide">—</span>'}</td>
          <td data-label="Note">${p.note ? esc(p.note) : '<span class="vide">—</span>'}</td>
          <td class="actions-paiement">${p.etat !== 'paye' && p.etat !== 'solidaire' && p.du != null ? '<button type="button" class="bouton bouton-petit" data-solder>Tout payé</button> ' : ''}<button type="button" class="lien" data-modifier-paiement aria-label="Modifier le paiement de ${esc(nomDe(p))}">Modifier</button></td></tr>`;
  const ligneEdition = (p) => `${debutLigne(p)}
          <td data-label="Payé (€)"><span class="edition-paiement"><label>Payé (€) <input data-k="montant_paye" type="number" min="0" step="0.01" value="${esc(Number(p.montant_paye || 0))}"></label>
            <label>Attendu (€) <input data-k="montant_du" type="number" min="0" step="0.01" value="${esc(p.montant_du ?? '')}" placeholder="${esc(p.du ?? '')}"></label></span></td>
          <td data-label="Moyen, référence"><span class="edition-paiement"><select data-k="moyen" aria-label="Moyen de paiement"><option value="">Moyen…</option>${MOYENS.map((m) => `<option${m === p.moyen ? ' selected' : ''}>${esc(m)}</option>`).join('')}</select>
            <input data-k="reference" value="${esc(p.reference || '')}" placeholder="Référence" aria-label="Référence"></span></td>
          <td data-label="Note"><input data-k="note" value="${esc(p.note || '')}" aria-label="Note, visible de la personne"></td>
          <td class="actions-paiement"><button type="button" class="bouton bouton-petit" data-enregistrer-paiement>Enregistrer</button> <button type="button" class="lien" data-annuler-paiement>Annuler</button></td></tr>`;

  // Ouverte sur ce qui reste à payer ; chaque ligne se lit, et devient modifiable au clic
  async function vuePaiements(filtre = 'reste') {
    const liste = await api.listPaiements();
    const ev = gn();
    const avec = liste.map((p) => ({ ...p, du: p.montant_du ?? prixParDefaut(p.role), etat: etatPaiement(p) }));
    const total = (f) => avec.reduce((t, p) => t + (Number(f(p)) || 0), 0);
    const nb = (e) => avec.filter((p) => p.etat === e).length;
    const visibles = avec.filter((p) => filtre === 'tous' || (filtre === 'reste' ? p.etat !== 'paye' : p.etat === filtre));
    vue.innerHTML = `
      <h1>Paiements <span class="compteur">${liste.length}</span></h1>
      <div class="tuiles">
        <div class="tuile"><strong>${euros(total((p) => p.montant_paye))}</strong><span>encaissés sur ${euros(total((p) => p.du))} attendus</span></div>
        <div class="tuile"><strong>${nb('paye')}</strong><span>ont tout payé</span></div>
        <div class="tuile"><strong>${nb('partiel')}</strong><span>paiement partiel</span></div>
        <div class="tuile"><strong>${nb('a_payer') + nb('inconnu') + nb('solidaire')}</strong><span>rien payé</span></div>
      </div>
      ${mod('solidaire') ? await solidaireOrgaHtml(avec) : ''}
      <p class="aide">Montant attendu par défaut : le tarif du GN (${esc(ev.prix_joueur || 'joueur non renseigné')}${ev.prix_pnj ? `, PNJ ${esc(ev.prix_pnj)}` : ''}). Chaque inscrit voit son statut et la note dans « Mon inscription ».
        ${ev.billetterie_url ? `Billetterie : <a href="${esc(ev.billetterie_url)}" target="_blank" rel="noopener">ouvrir ↗</a>` : ''}</p>
      <div class="barre-outils">
        <label>Afficher <select id="filtre-paiement">${[['reste', 'À payer (tout ce qui manque)'], ['tous', 'Tout le monde'], ['a_payer', 'Rien payé'], ['partiel', 'Partiel'], ['paye', 'Payé'], ['inconnu', 'Montant à fixer'], ...(mod('solidaire') ? [['solidaire', 'PAF solidaire demandée']] : [])].map(([k, l]) => `<option value="${k}"${k === filtre ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
        <button type="button" class="bouton bouton-secondaire" id="import-billetterie">Importer l'export de la billetterie (CSV)</button>
        <button type="button" class="bouton bouton-secondaire" id="export-paiements">Exporter (tableur)</button>
      </div>
      <input type="file" id="fichier-billetterie" accept=".csv,text/csv,text/plain" hidden>
      <div id="apercu-import"></div>
      <div class="tableau-conteneur"><table class="tableau tableau-cartes tableau-paiements">
        <thead><tr><th>Nom</th><th>Statut</th><th>Payé</th><th>Moyen, référence</th><th>Note (visible de la personne)</th><th></th></tr></thead>
        <tbody>${visibles.map((p) => ligneLecture(p)).join('') || `<tr><td colspan="6" class="vide">${filtre === 'reste' && liste.length ? 'Tout le monde a payé.' : 'Personne dans cette liste.'}</td></tr>`}</tbody></table></div>`;

    document.getElementById('filtre-paiement').onchange = (e) => vuePaiements(e.target.value);
    const lireLigne = (tr) => {
      const d = {};
      tr.querySelectorAll('[data-k]').forEach((x) => {
        const v = x.value.trim();
        d[x.dataset.k] = x.type === 'number' ? (v === '' ? (x.dataset.k === 'montant_paye' ? 0 : null) : Number(v)) : (v || null);
      });
      return d;
    };
    // une ligne à la fois : « Modifier » la remplace par des champs, « Enregistrer » ou « Annuler » la referme
    const brancherLigne = (tr) => {
      const p = avec.find((x) => x.user_id === tr.dataset.id);
      const remplacer = (html) => { const t = document.createElement('tbody'); t.innerHTML = html; const neuve = t.firstElementChild; tr.replaceWith(neuve); brancherLigne(neuve); return neuve; };
      const bouton = (quoi) => tr.querySelector(`[data-${quoi}]`);
      if (bouton('modifier-paiement')) bouton('modifier-paiement').onclick = () => remplacer(ligneEdition(p)).querySelector('[data-k=montant_paye]').select();
      if (bouton('annuler-paiement')) bouton('annuler-paiement').onclick = () => remplacer(ligneLecture(p)).querySelector('[data-modifier-paiement]').focus();
      const enregistrer = bouton('enregistrer-paiement');
      if (enregistrer) {
        enregistrer.onclick = () => {
          const faux = [...tr.querySelectorAll('[data-k]')].find((x) => !x.reportValidity());
          if (!faux) action(enregistrer, async () => { await api.savePaiement(p.user_id, lireLigne(tr)); await vuePaiements(filtre); }, 'Paiement enregistré.');
        };
        tr.onkeydown = (e) => {
          if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); enregistrer.click(); }
          if (e.key === 'Escape') bouton('annuler-paiement').click();
        };
      }
      const solder = bouton('solder');
      if (solder) {
        solder.onclick = () => action(solder, async () => {
          await api.savePaiement(p.user_id, { montant_du: p.montant_du ?? p.du, montant_paye: p.du, moyen: p.moyen || 'Autre', reference: p.reference || null, note: p.note || null });
          await vuePaiements(filtre);
        }, `${nomDe(p)} a tout payé.`);
      }
    };
    vue.querySelectorAll('tbody tr[data-id]').forEach(brancherLigne);
    vue.querySelectorAll('[data-solidaire-de]').forEach((li) => {
      const p = avec.find((x) => x.user_id === li.dataset.solidaireDe);
      const champ = li.querySelector('input');
      const repondre = (b, prix, ok) => action(b, async () => { await api.proposerSolidaire(p.user_id, prix); await vuePaiements(filtre); }, ok);
      li.querySelector('form').onsubmit = (e) => {
        e.preventDefault();
        const prix = Number(champ.value);
        const base = prixParDefaut(p.role);
        if (base != null && prix >= base) { toast(`Une PAF solidaire est en dessous du prix de base (${euros(base)}).`, 'erreur'); return; }
        if (p.solidaire_statut !== 'propose' && li.closest('[data-restantes]').dataset.restantes === '0' && !confirm('Toutes les places en PAF solidaire sont déjà prises. En accorder une de plus ?')) return;
        repondre(e.submitter, prix, prix === prixSolidaire(ev, p.role) ? 'PAF solidaire validée, la personne est prévenue.' : 'Tarif proposé, la personne est prévenue.');
      };
      const non = li.querySelector('[data-refuser]');
      if (non) non.onclick = () => { if (confirm(`Refuser la demande de ${nomDe(p)} ? Le prix normal s'applique, un e-mail prévient la personne.`)) repondre(non, null, 'Demande refusée, la personne est prévenue.'); };
    });
    document.getElementById('export-paiements').onclick = () => {
      telechargerCsv([['Prénom', 'Nom', 'E-mail', 'Rôle', 'Statut', 'Attendu', 'Payé', 'Moyen', 'Référence', 'Note', 'Mis à jour le', ...(mod('solidaire') ? ['PAF solidaire', 'Surplus'] : [])],
        ...avec.map((p) => [p.prenom, p.nom, p.email, ROLES_GN[p.role] || p.role, ETATS_PAIEMENT[p.etat][0], p.du ?? '', p.montant_paye, p.moyen, p.reference, p.note, p.maj_le ? fmtDateCourte(p.maj_le) : '',
          ...(mod('solidaire') ? [{ demande: 'demandée', propose: `proposée : ${p.solidaire_prix} €`, accepte: 'accordée', refuse: 'refusée' }[p.solidaire_statut] || '', surplusDe(p) || ''] : [])])],
      `paiements-${(ev.slug || 'gn')}.csv`);
    };
    const fichier = document.getElementById('fichier-billetterie');
    document.getElementById('import-billetterie').onclick = () => fichier.click();
    fichier.onchange = async () => {
      const f = fichier.files[0];
      if (!f) return;
      fichier.value = '';
      try { apercuImport(lireCsv(await lireFichierTexte(f)), avec, filtre); } catch (e) { toast(e.message, 'erreur'); }
    };
  }

  // Ce que la personne a payé en plus du prix de base (ou du montant fixé pour elle, s'il est plus haut)
  const surplusDe = (p) => {
    const base = prixParDefaut(p.role);
    return mod('solidaire') && base != null ? Math.max(0, Number(p.montant_paye || 0) - Math.max(base, Number(p.montant_du || 0))) : 0;
  };

  // Demandes à traiter et bilan : surplus payés d'un côté, réductions accordées de l'autre
  async function solidaireOrgaHtml(avec) {
    const ev = gn();
    const restantes = await api.solidaireRestantes().catch(() => null);
    const accordees = avec.filter((p) => p.solidaire_statut === 'accepte');
    const somme = (l, f) => l.reduce((t, p) => t + f(p), 0);
    const surplus = somme(avec, surplusDe);
    const reductions = somme(accordees, (p) => Math.max(0, (prixParDefaut(p.role) ?? 0) - Math.max(Number(p.montant_du ?? p.solidaire_prix), Number(p.montant_paye || 0))));
    const solde = surplus - reductions;
    const donateurs = avec.filter((p) => surplusDe(p) > 0).length;
    const ligne = (p) => {
      const prix = p.solidaire_prix ?? prixSolidaire(ev, p.role);
      const base = prixParDefaut(p.role);
      return `<li data-solidaire-de="${esc(p.user_id)}"><strong>${esc(nomDe(p))}</strong> ${badgeRole(p.role)}${p.liste_attente ? ' <span class="badge badge-attente">Liste d\'attente</span>' : ''}
        ${p.solidaire_statut === 'propose' ? `<small class="aide">${esc(euros(p.solidaire_prix))} proposés, en attente de sa réponse</small>` : ''}
        <form class="solidaire-reponse"><label>Tarif <input type="number" min="0" step="0.01" required value="${esc(prix ?? '')}" aria-label="Tarif pour ${esc(nomDe(p))}"> €</label>${base != null ? ` <small class="aide">au lieu de ${esc(euros(base))}</small>` : ''}
          <button class="bouton bouton-petit">${p.solidaire_statut === 'propose' ? 'Changer' : p.solidaire_statut === 'refuse' ? 'Proposer quand même' : prixSolidaire(ev, p.role) != null ? 'Valider' : 'Proposer'}</button>
          ${p.solidaire_statut === 'refuse' ? '' : '<button type="button" class="lien lien-danger" data-refuser>Refuser</button>'}</form></li>`;
    };
    const liste = (statut) => avec.filter((p) => p.solidaire_statut === statut);
    const [demandes, proposes, refuses] = ['demande', 'propose', 'refuse'].map(liste);
    return `<section class="carte" id="paf-solidaire" data-restantes="${restantes ?? ''}">
      <h2>PAF solidaire ${demandes.length ? `<span class="badge badge-attente">${demandes.length} à traiter</span>` : ''}</h2>
      <div class="tuiles">
        <div class="tuile"><strong>${euros(surplus)}</strong><span>payés en plus par ${donateurs} personne${donateurs > 1 ? 's' : ''}</span></div>
        <div class="tuile"><strong>${euros(reductions)}</strong><span>de réductions accordées</span></div>
        <div class="tuile"><strong>${solde > 0 ? '+ ' : ''}${euros(solde)}</strong><span>${solde < 0 ? 'à la charge du GN' : 'de solde'}</span></div>
        <div class="tuile"><strong>${accordees.length + proposes.length}${ev.solidaire_places != null ? ` / ${ev.solidaire_places}` : ''}</strong><span>place${accordees.length + proposes.length > 1 ? 's' : ''} en PAF solidaire</span></div>
      </div>
      ${demandes.length + proposes.length ? `<ul class="liste-simple liste-solidaire">${[...demandes, ...proposes].map(ligne).join('')}</ul>` : '<p class="vide">Aucune demande en attente.</p>'}
      ${refuses.length ? `<details><summary>Demandes refusées (${refuses.length})</summary><ul class="liste-simple liste-solidaire">${refuses.map(ligne).join('')}</ul></details>` : ''}
      <p class="aide">${prixSolidaire(ev) != null ? `Valider au prix fixe (${esc(euros(prixSolidaire(ev)))}) suffit ; à un autre prix, la personne doit d'abord l'accepter.` : 'La personne accepte ou non le tarif que vous proposez.'}
        Le surplus compare ce que chacun a payé au prix de base. Prix fixe et nombre de places : <em>Infos du GN → Inscriptions et tarifs</em>.</p>
    </section>`;
  }

  // CSV : séparateur ; , ou tabulation, guillemets
  function lireCsv(texte) {
    texte = texte.replace(/^\ufeff/, '');
    const premiere = texte.split(/\r?\n/)[0] || '';
    const sep = [';', ',', '\t'].sort((a, b) => premiere.split(b).length - premiere.split(a).length)[0];
    const lignes = [];
    let ligne = [], champ = '', guillemets = false;
    for (let i = 0; i < texte.length; i++) {
      const c = texte[i];
      if (guillemets) {
        if (c === '"' && texte[i + 1] === '"') { champ += '"'; i++; } else if (c === '"') guillemets = false; else champ += c;
      } else if (c === '"') guillemets = true;
      else if (c === sep) { ligne.push(champ); champ = ''; } else if (c === '\n' || c === '\r') {
        if (c === '\r' && texte[i + 1] === '\n') i++;
        ligne.push(champ); champ = '';
        if (ligne.some((x) => x.trim())) lignes.push(ligne);
        ligne = [];
      } else champ += c;
    }
    ligne.push(champ);
    if (ligne.some((x) => x.trim())) lignes.push(ligne);
    if (lignes.length < 2) throw new Error('Fichier vide ou illisible.');
    return lignes;
  }

  function apercuImport(lignes, inscrits, filtre) {
    const entetes = lignes[0].map((h) => sansAccent(h).trim());
    const col = (...mots) => entetes.findIndex((h) => mots.some((m) => h.includes(m)));
    const iMail = col('mail', 'courriel');
    const iMontant = col('montant', 'prix', 'total', 'amount', 'tarif');
    const iPrenom = col('prenom', 'first');
    const iNom = entetes.findIndex((h, i) => i !== iPrenom && (h === 'nom' || h.startsWith('nom ') || h.includes('last') || h === 'name'));
    const iRef = col('reference', 'commande', 'numero', 'order', 'billet');
    if (iMontant < 0 || (iMail < 0 && iNom < 0)) throw new Error('Colonnes introuvables : il faut au moins un montant et un e-mail (ou un nom).');
    const nombre = (t) => Number(String(t || '').replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}\b)/g, '').replace(',', '.')) || 0;
    const parMail = new Map(inscrits.filter((p) => p.email).map((p) => [p.email.toLowerCase(), p]));
    const parNom = new Map(inscrits.map((p) => [sansAccent(`${p.prenom} ${p.nom}`).trim(), p]));
    const trouves = new Map();
    const inconnus = [];
    lignes.slice(1).forEach((l) => {
      const mail = iMail >= 0 ? (l[iMail] || '').trim().toLowerCase() : '';
      const nomL = sansAccent(`${iPrenom >= 0 ? l[iPrenom] : ''} ${iNom >= 0 ? l[iNom] : ''}`).trim();
      const p = parMail.get(mail) || parNom.get(nomL);
      const montant = nombre(l[iMontant]);
      if (!p) { inconnus.push(mail || nomL || '?'); return; }
      const t = trouves.get(p.user_id) || { p, montant: 0, refs: [] };
      t.montant += montant;
      if (iRef >= 0 && l[iRef]) t.refs.push(l[iRef].trim());
      trouves.set(p.user_id, t);
    });
    const zone = document.getElementById('apercu-import');
    zone.innerHTML = `<section class="carte">
      <h2>Import de la billetterie</h2>
      <p>${trouves.size} paiement(s) reconnu(s)${inconnus.length ? `, ${inconnus.length} ligne(s) sans inscrit correspondant` : ''}.</p>
      ${trouves.size ? `<ul>${[...trouves.values()].map((t) => `<li>${esc(nomDe(t.p))} : ${euros(t.montant)}${t.p.montant_paye ? ` <small class="aide">(remplace ${euros(t.p.montant_paye)})</small>` : ''}</li>`).join('')}</ul>` : ''}
      ${inconnus.length ? `<details><summary>Lignes non reconnues</summary><p class="aide">${inconnus.map(esc).join(', ')}</p><p class="aide">L'e-mail utilisé sur la billetterie doit être celui du compte ForgeRôle (ou les mêmes prénom et nom).</p></details>` : ''}
      <div class="actions"><button type="button" class="lien" id="annuler-import">Annuler</button>${trouves.size ? '<button type="button" class="bouton" id="valider-import">Enregistrer ces paiements</button>' : ''}</div>
    </section>`;
    document.getElementById('annuler-import').onclick = () => { zone.innerHTML = ''; };
    const ok = document.getElementById('valider-import');
    if (ok) {
      ok.onclick = () => action(ok, async () => {
        for (const t of trouves.values()) {
          await api.savePaiement(t.p.user_id, {
            montant_du: t.p.montant_du ?? t.p.du ?? null, montant_paye: Math.round(t.montant * 100) / 100, moyen: 'Billetterie',
            reference: t.refs.join(', ') || t.p.reference || null, note: t.p.note || null,
          });
        }
        await vuePaiements(filtre);
      }, `${trouves.size} paiement(s) importé(s).`);
    }
  }

  // Bloc « Paiement » de la page Mon inscription
  // État de mon paiement (encart « Mon avancement ») : paye, partiel, attente… ou null sans module
  async function etatMonPaiement() {
    if (!mod('paiements') || !['joueur', 'pnj'].includes(moi().role)) return null;
    const p = await api.monPaiement().catch(() => null);
    const etat = etatPaiement({ ...(p || {}), role: moi().role });
    return { etat, libelle: ETATS_PAIEMENT[etat][0] };
  }

  async function monPaiementHtml() {
    if (!mod('paiements') || !['joueur', 'pnj'].includes(moi().role)) return '';
    const p = await api.monPaiement().catch(() => null);
    const du = p?.montant_du ?? prixParDefaut(moi().role);
    const etat = etatPaiement({ ...(p || {}), role: moi().role });
    const ev = gn();
    const enCours = solidaireEnCours(p || {});
    let solidaire = '';
    if (mod('solidaire') && !gnTermine(ev)) {
      const base = prixParDefaut(moi().role);
      const renoncer = (texte) => (p.montant_paye > 0 ? '' : `<button type="button" class="lien" data-solidaire-rep="non">${texte}</button>`);
      if (p?.solidaire_statut === 'demande') solidaire = `<p class="encart encart-attention"><strong>PAF solidaire demandée.</strong> Un orga va vous répondre ; attendez avant de payer. ${renoncer('Retirer ma demande')}</p>`;
      else if (p?.solidaire_statut === 'propose') solidaire = `<div class="encart encart-attention"><p><strong>L'orga vous propose ${esc(euros(p.solidaire_prix))}</strong>${base != null ? ` au lieu de ${esc(euros(base))}` : ''}.</p>
        <div class="actions"><button type="button" class="bouton" data-solidaire-rep="oui">J'accepte</button>${renoncer('Non merci, je paie le prix normal')}</div></div>`;
      else if (p?.solidaire_statut === 'accepte') solidaire = `<p class="encart encart-discret"><strong>PAF solidaire accordée :</strong> ${esc(euros(p.montant_du ?? p.solidaire_prix))}${base != null ? ` au lieu de ${esc(euros(base))}` : ''}. ${renoncer('J\'y renonce')}</p>`;
      else if (p?.solidaire_statut === 'refuse') solidaire = '<p class="encart encart-discret">L\'orga ne peut pas vous proposer de PAF solidaire pour l\'instant. Si c\'est un frein pour venir, parlez-en dans <a href="#questions">Questions aux orgas</a>.</p>';
      else if (etat !== 'paye' && avecSolidaire(ev, moi().role)) {
        solidaire = `${donLibreHtml(ev, moi().role)}
        ${p?.montant_paye > 0 ? '' : `<details><summary>Mon budget est serré</summary><form id="form-solidaire">${demandeSolidaireHtml(ev, moi().role, await api.solidaireRestantes().catch(() => null))}
          <div class="actions"><button class="bouton bouton-secondaire bouton-petit">Envoyer ma demande</button></div></form></details>`}`;
      }
    }
    return `<section class="carte"><h2>Paiement <span class="badge ${ETATS_PAIEMENT[etat][1]}">${ETATS_PAIEMENT[etat][0]}</span></h2>
      ${solidaire}
      <p>${p?.montant_paye ? `Vous avez payé <strong>${euros(p.montant_paye)}</strong>` : 'Aucun paiement enregistré pour l\'instant'}${du != null && !enCours ? ` sur ${euros(du)}` : ''}.
        ${p?.maj_le ? `<small class="aide">Mis à jour le ${esc(fmtDateCourte(p.maj_le))}.</small>` : ''}</p>
      ${p?.note ? `<p class="encart encart-discret"><strong>Note de l'orga :</strong> ${esc(p.note)}</p>` : ''}
      ${etat !== 'paye' && !enCours && ev.billetterie_url ? `<p><a class="bouton" href="${esc(ev.billetterie_url)}" target="_blank" rel="noopener">Payer sur la billetterie ↗</a></p><p class="aide">Utilisez la même adresse e-mail que votre compte ForgeRôle : l'orga retrouvera votre paiement plus facilement.</p>` : ''}
    </section>`;
  }

  function brancherMonPaiement(redessiner) {
    const form = document.getElementById('form-solidaire');
    if (form) {
      form.onsubmit = (e) => {
        e.preventDefault();
        if (!form.solidaire.checked) { toast('Cochez la case pour demander une PAF solidaire.', 'erreur'); return; }
        action(e.submitter, async () => { await api.demanderSolidaire(); await redessiner(); }, 'Demande envoyée : un orga va vous répondre.');
      };
    }
    vue.querySelectorAll('[data-solidaire-rep]').forEach((b) => {
      const oui = b.dataset.solidaireRep === 'oui';
      b.onclick = () => {
        if (!oui && !confirm('Renoncer à la PAF solidaire ? Le prix normal s\'appliquera.')) return;
        action(b, async () => { await api.repondreSolidaire(oui); await redessiner(); }, oui ? 'Tarif accepté, merci !' : 'C\'est noté : le prix normal s\'applique.');
      };
    });
  }

  // ===================================================================
  //  Logistique : page « Venir au GN » et vues des orgas (js/logistique.js)
  // ===================================================================
  // Dates et heures, partagées avec js/logistique.js (fichier chargé à la première ouverture de ces pages)
  const versDate = (iso) => new Date(`${String(iso).slice(0, 10)}T12:00:00`);
  const fmtJour = (iso) => (iso ? versDate(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) : '');
  const fmtJourCourt = (iso) => (iso ? versDate(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) : '');
  const fmtHeure = (t) => {
    if (!t) return '';
    const [h, m] = String(t).split(':');
    return `${Number(h)} h${m && m !== '00' ? ` ${m}` : ''}`;
  };
  // « samedi 5 mars vers 9 h », ou l'ancien texte libre s'il n'y a pas de jour
  const quand = (l, k, court = false) => {
    if (!l) return '';
    if (l[`${k}_jour`]) return `${court ? fmtJourCourt(l[`${k}_jour`]) : fmtJour(l[`${k}_jour`])}${l[`${k}_heure`] ? ` ${court ? '' : 'vers '}${fmtHeure(l[`${k}_heure`])}` : ''}`;
    return l[k] || '';
  };
  // Résumé d'une ligne pour les listes de joueurs et le tableau de bord
  const texteLogistique = (l) => (l ? [quand(l, 'arrivee', true) && `arrivée ${quand(l, 'arrivee', true)}`, l.couchage,
    l.covoit === 'propose' ? `propose ${l.covoit_places ?? '?'} place(s) de covoit` : l.covoit === 'cherche' ? 'cherche un covoit' : null,
    l.aide_avant && 'aide au montage', l.aide_apres && 'aide au rangement'].filter(Boolean).join(' · ') || 'remplie' : '');
  let logistique = null;
  const vueLogistique = async (...args) => {
    logistique ||= (await import('./logistique.js?v=121')).creerLogistique(ctx, {
      telechargerCsv, imprimer, nomDe, dates: { versDate, fmtJour, fmtJourCourt, fmtHeure, quand },
    });
    return logistique.vueLogistique(...args);
  };

  // ===================================================================
  //  Trombinoscope
  // ===================================================================
  async function vueTrombi() {
    const liste = await api.trombinoscope();
    const sansPhoto = liste.filter((x) => !x.photo_url);
    const urls = sansPhoto.length ? await api.photoUrls(sansPhoto.map((x) => ({ id: x.user_id, photo_chemin: x.photo_chemin }))).catch(() => ({})) : {};
    const participe = ['joueur', 'pnj', 'mj', 'mjplus'].includes(moi().role) && !ctx.estSuperAdmin();
    const refusImage = mod('droit_image') && moi().droit_image === 'non';
    vue.innerHTML = `
      <h1>Trombinoscope <span class="compteur">${liste.length}</span></h1>
      ${participe && refusImage ? `<section class="carte carte-accord">
        <p>Vous avez refusé le droit à l'image dans ce GN : vous n'apparaissez pas dans le trombinoscope. Pour y apparaître, changez d'abord ce choix dans <a href="#inscription">Mon inscription</a>.</p>
      </section>` : ''}
      ${participe && !refusImage ? `<section class="carte carte-accord">
        <label class="case"><input type="checkbox" id="accord-trombi"${moi().trombi_accord ? ' checked' : ''}> J'accepte d'apparaître dans le trombinoscope de ${esc(gn().nom)} (photo de profil, prénom, nom et nom de mon personnage), visible des inscrits de ce GN.</label>
        <p class="aide">Vous pouvez retirer votre accord à tout moment en décochant la case. ${moi().trombi_accord ? '' : 'Votre photo se règle dans votre <a href="#profil">profil</a>.'}</p>
      </section>` : ''}
      <p class="aide">Seules les personnes qui l'ont accepté apparaissent ici.</p>
      <div class="trombi">${liste.map((x) => `<figure class="trombi-carte">
        ${avatarHtml(x.photo_url || urls[x.user_id], nomDe(x), 'grand')}
        <figcaption><strong>${esc(x.perso || '')}</strong>${x.perso ? '<br>' : ''}${esc(nomDe(x))} ${['mj', 'mjplus'].includes(x.role) || x.role === 'pnj' ? badgeRole(x.role) : ''}</figcaption>
      </figure>`).join('') || '<p class="vide">Personne pour l\'instant.</p>'}</div>`;
    const c = document.getElementById('accord-trombi');
    if (c) {
      c.onchange = async () => {
        try {
          await api.setTrombiAccord(c.checked);
          await ctx.rafraichirSession();
          toast(c.checked ? 'Vous apparaissez dans le trombinoscope.' : 'Vous n\'apparaissez plus dans le trombinoscope.');
          await vueTrombi();
        } catch (e) { c.checked = !c.checked; toast(e.message, 'erreur'); }
      };
    }
  }

  // ===================================================================
  //  Retours après le jeu
  // ===================================================================
  const etoiles = (n) => (n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '—');

  async function vueMonRetour() {
    const ev = gn();
    if (!gnTermine(ev)) {
      vue.innerHTML = `<h1>Mon retour sur ${esc(ev.nom)}</h1><div class="encart">Le questionnaire s'ouvrira après le jeu. À bientôt sur le terrain !</div>`;
      return;
    }
    const r = await api.getMonRetour();
    vue.innerHTML = `
      <h1>Mon retour sur ${esc(ev.nom)}</h1>
      ${r ? '<div class="encart encart-ok">Merci, votre retour est bien arrivé ! Vous pouvez encore le modifier.</div>' : '<p class="aide">Quelques minutes pour aider l\'orga à faire encore mieux la prochaine fois.</p>'}
      <form id="form-retour" class="formulaire carte">
        <fieldset class="champ"><legend>Note globale <span class="requis">*</span></legend>
          <div class="note-etoiles">${[5, 4, 3, 2, 1].map((n) => `<input type="radio" id="note-${n}" name="note" value="${n}"${r?.note === n ? ' checked' : ''} required><label for="note-${n}" title="${n} sur 5">★</label>`).join('')}</div></fieldset>
        <div class="formulaire grille">${champsHtml(champsRetour(ev), (cle) => r?.reponses?.[cle], { prefixe: 'rt' })}</div>
        <div class="cases">
          <label class="case"><input type="checkbox" name="anonyme"${r?.anonyme ? ' checked' : ''}> Retour anonyme (l'orga ne verra pas mon nom)</label>
          <label class="case"><input type="checkbox" name="citation_ok"${r?.citation_ok ? ' checked' : ''}> L'orga peut citer un extrait sur la page souvenir publique du GN${r?.anonyme ? '' : ' (avec mon prénom)'}</label>
        </div>
        <div class="actions"><button class="bouton" type="submit">${r ? 'Mettre à jour mon retour' : 'Envoyer mon retour'}</button></div>
      </form>`;
    const form = document.getElementById('form-retour');
    form.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, async () => {
        await api.saveMonRetour({ note: Number(form.note.value), reponses: lireChamps(form, r?.reponses || {}), anonyme: form.anonyme.checked, citation_ok: form.citation_ok.checked });
        await vueMonRetour();
      }, 'Merci pour votre retour !');
    };
  }

  async function vueRetours() {
    const ev = gn();
    const [retours, inscrits] = await Promise.all([api.listRetours(), api.listProfiles().catch(() => [])]);
    const notes = retours.map((r) => r.note).filter(Boolean);
    const moyenne = notes.length ? notes.reduce((a, b) => a + b, 0) / notes.length : null;
    const questions = champsRetour(ev);
    const nbParticipants = inscrits.filter((p) => ['joueur', 'pnj'].includes(p.role) && !p.liste_attente).length;
    const souvenir = ev.souvenir || {};
    const dejaCite = new Set((souvenir.citations || []).map((c) => c.texte));
    vue.innerHTML = `
      <h1>Retours après le jeu <span class="compteur">${retours.length}</span></h1>
      ${gnTermine(ev) ? '' : '<p class="encart encart-discret">Le questionnaire s\'ouvrira aux inscrits une fois le jeu passé (dernier jour du GN ou clôture).</p>'}
      <p class="aide">Les questions se règlent dans <a href="#fiches/retour">Modèles de fiches &gt; Questionnaire de retour</a>.</p>
      <div class="tuiles">
        <div class="tuile"><strong>${moyenne ? moyenne.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) : '—'} / 5</strong><span>note moyenne</span></div>
        <div class="tuile"><strong>${retours.length}</strong><span>retour(s)${nbParticipants ? ` sur ${nbParticipants} participant(s)` : ''}</span></div>
        <div class="tuile tuile-barres">${[5, 4, 3, 2, 1].map((n) => {
    const k = notes.filter((x) => x === n).length;
    return `<div class="barre-note"><span>${n} ★</span><span class="barre"><span style="width:${notes.length ? (k / notes.length) * 100 : 0}%"></span></span><span>${k}</span></div>`;
  }).join('')}</div>
      </div>
      ${retours.length ? `<div class="barre-outils"><button type="button" class="bouton bouton-secondaire" id="export-retours">Exporter (tableur)</button></div>` : ''}
      ${retours.map((r, i) => `<article class="carte retour">
        <h2>${esc(etoiles(r.note))} <small>${r.anonyme ? 'Anonyme' : `${esc(r.auteur || '')} ${badgeRole(r.role)}`} · ${esc(fmtDateCourte(r.created_at))}</small></h2>
        ${questions.map((q) => {
    const v = r.reponses?.[q.cle];
    if (v == null || v === '') return '';
    const citable = mod('souvenir') && r.citation_ok && q.type === 'long';
    return `<div class="champ"><strong>${esc(q.libelle)}</strong>${texteEnParagraphes(String(v))}
            ${citable ? (dejaCite.has(String(v)) ? '<span class="badge badge-valide">Cité sur la page souvenir</span>' : `<button type="button" class="lien" data-citer="${i}" data-cle="${esc(q.cle)}">❝ Citer sur la page souvenir</button>`) : ''}</div>`;
  }).join('')}
        ${!r.citation_ok ? '<p class="aide">Ne souhaite pas être cité.</p>' : ''}
      </article>`).join('') || '<p class="vide">Aucun retour pour l\'instant.</p>'}`;
    const exp = document.getElementById('export-retours');
    if (exp) {
      exp.onclick = () => telechargerCsv([['Date', 'Auteur', 'Note', ...questions.map((q) => q.libelle), 'Citation acceptée'],
        ...retours.map((r) => [fmtDateCourte(r.created_at), r.anonyme ? 'Anonyme' : r.auteur, r.note, ...questions.map((q) => r.reponses?.[q.cle] ?? ''), r.citation_ok ? 'oui' : 'non'])],
      `retours-${ev.slug || 'gn'}.csv`);
    }
    vue.querySelectorAll('[data-citer]').forEach((b) => {
      b.onclick = () => {
        const r = retours[Number(b.dataset.citer)];
        const texte = String(r.reponses[b.dataset.cle]);
        const auteur = r.anonyme ? 'Un participant' : r.auteur_public || 'Un participant';
        action(b, async () => {
          const s = { ...(gn().souvenir || {}) };
          s.citations = [...(s.citations || []), { texte, auteur }];
          await api.saveEvent({ souvenir: s });
          ctx.majGn({ souvenir: s });
          await vueRetours();
        }, 'Citation ajoutée à la page souvenir.');
      };
    });
  }

  // ===================================================================
  //  Page souvenir (publique une fois le GN terminé)
  // ===================================================================
  // Droit à l'image des participants (lot M) : qui a refusé, qui veut rester entre participants, qui n'a pas répondu
  async function blocDroitsImage() {
    const inscrits = (await api.listProfiles().catch(() => [])).filter((p) => ['joueur', 'pnj', 'mj', 'mjplus'].includes(p.role) && !p.liste_attente);
    const groupes = { non: [], aucun: [], interne: [], oui: [] };
    inscrits.forEach((p) => groupes[DROITS_IMAGE[p.droit_image] ? p.droit_image : 'aucun'].push(p));
    const aVoir = [...groupes.non, ...groupes.aucun, ...groupes.interne];
    const urls = aVoir.length ? await api.photoUrls(aVoir.map((p) => ({ id: p.id, photo_chemin: p.photo_chemin }))).catch(() => ({})) : {};
    const personnes = (liste) => `<ul class="droits-image-liste">${liste.map((p) => `<li>${avatarHtml(p.photo_url || urls[p.id], nomDe(p))} <span>${esc(nomDe(p))} ${['mj', 'mjplus', 'pnj'].includes(p.role) ? badgeRole(p.role) : ''}</span></li>`).join('')}</ul>`;
    return `<section class="carte" id="droits-image">
        <h2>Droit à l'image des participants</h2>
        <p class="aide">Avant de publier une photo, vérifiez que personne de reconnaissable n'a refusé. Pas de réponse = refus. Chacun peut changer d'avis à tout moment dans « Mon inscription ».</p>
        <div class="tuiles">
          <div class="tuile"><strong>${groupes.oui.length}</strong><span>${esc(DROITS_IMAGE.oui.court.toLowerCase())}</span></div>
          <div class="tuile"><strong>${groupes.interne.length}</strong><span>entre participants seulement</span></div>
          <div class="tuile"><strong>${groupes.non.length + groupes.aucun.length}</strong><span>refus ou sans réponse</span></div>
        </div>
        ${groupes.non.length ? `<h3>Refusent ${badgeDroitImage('non')}</h3>${personnes(groupes.non)}` : ''}
        ${groupes.aucun.length ? `<h3>N'ont pas répondu ${badgeDroitImage(null)}</h3>${personnes(groupes.aucun)}` : ''}
        ${groupes.interne.length ? `<h3>Pas de publication en public ${badgeDroitImage('interne')}</h3>${personnes(groupes.interne)}` : ''}
      </section>`;
  }

  async function vueSouvenir() {
    const ev = gn();
    const s = { texte: '', publie: false, photos: [], citations: [], liens: [], ...(ev.souvenir || {}) };
    const adresse = `gn.html?g=${encodeURIComponent(ev.slug || '')}#souvenir`;
    const [signalements, droits] = await Promise.all([api.listSignalementsPhotos().catch(() => []), mod('droit_image') ? blocDroitsImage() : '']);
    const enAttente = signalements.filter((x) => x.statut === 'nouveau');
    const traites = signalements.filter((x) => x.statut !== 'nouveau');
    const cibleHtml = (x) => {
      if (x.type === 'lien') return `<a href="${esc(x.cible)}" target="_blank" rel="noopener noreferrer">${esc(s.liens.find((l) => l.url === x.cible)?.libelle || x.cible)} ↗</a>`;
      const ph = s.photos.find((p) => p.chemin === x.cible);
      return ph?.url ? `<img class="miniature-signalee" src="${esc(ph.url)}" alt="${esc(ph.legende || 'Photo signalée')}">` : '<span class="vide">photo déjà retirée</span>';
    };
    const signalementsHtml = enAttente.length || traites.length ? `<section class="carte" id="signalements">
        <h2>Photos signalées ${enAttente.length ? `<span class="compteur">${enAttente.length}</span>` : ''}</h2>
        <p class="aide">Une photo ou un lien signalé est masqué de la page publique tout de suite. Retirez-le, ou remettez-le en ligne en expliquant pourquoi : la personne reçoit votre réponse par e-mail.</p>
        ${enAttente.map((x) => `<article class="signalement">
          <div class="signalement-cible">${cibleHtml(x)}</div>
          <div class="signalement-corps">
            <p><strong>${esc(x.auteur_nom)}</strong> · ${esc(fmtDateCourte(x.created_at))} · ${x.type === 'lien' ? 'lien d\'archives' : 'photo'}</p>
            <blockquote>${esc(x.motif)}</blockquote>
            <div class="champ"><label for="rep-${esc(x.id)}">Réponse (obligatoire pour garder la photo)</label><textarea id="rep-${esc(x.id)}" rows="2" maxlength="1000"></textarea></div>
            <div class="actions"><button type="button" class="bouton bouton-danger" data-traiter="${esc(x.id)}" data-decision="retiree">Retirer ${x.type === 'lien' ? 'le lien' : 'la photo'}</button>
              <button type="button" class="bouton bouton-secondaire" data-traiter="${esc(x.id)}" data-decision="gardee">Garder en ligne</button></div>
          </div></article>`).join('') || '<p class="vide">Aucun signalement en attente.</p>'}
        ${traites.length ? `<details><summary>Signalements traités (${traites.length})</summary><ul class="liste-simple">${traites.map((x) => `<li>${esc(fmtDateCourte(x.created_at))} · ${esc(x.auteur_nom)} : « ${esc(x.motif)} » → <strong>${x.statut === 'retiree' ? 'retiré' : 'gardé'}</strong>${x.reponse ? ` <small>(${esc(x.reponse)})</small>` : ''}</li>`).join('')}</ul></details>` : ''}
      </section>` : '';
    vue.innerHTML = `
      <h1>Page souvenir</h1>
      ${enAttente.length ? signalementsHtml : ''}
      <p class="aide">Une fois le GN terminé, la page publique du GN montre ce souvenir en haut : un mot de l'orga, des photos et des citations de joueurs (avec leur accord, depuis les <a href="#retours">retours</a>).
        ${s.publie && gnTermine(ev) ? `<a href="${esc(adresse)}" target="_blank" rel="noopener">Voir la page ↗</a>` : ''}</p>
      ${s.publie && !gnTermine(ev) ? '<p class="encart encart-discret">Publiée, mais visible seulement après le dernier jour du GN.</p>' : ''}
      <form id="form-souvenir" class="formulaire carte">
        <div class="champ"><label for="sv-texte">Le mot de l'orga</label><textarea data-md id="sv-texte" name="texte" rows="6" placeholder="Merci à toutes et à tous pour ce week-end…">${esc(s.texte || '')}</textarea></div>
        <label class="case"><input type="checkbox" name="publie"${s.publie ? ' checked' : ''}> Publier la page souvenir</label>
        <div class="actions"><button class="bouton" type="submit">Enregistrer</button></div>
      </form>
      <section class="carte"><h2>Photos <span class="compteur">${s.photos.length}</span></h2>
        <p class="aide">Choisissez des photos où les personnes reconnaissables ont accepté d'apparaître en public${mod('droit_image') ? ' (voir <a href="#souvenir" data-aller="droits-image">le droit à l\'image</a> plus bas)' : ''}. Elles sont réduites automatiquement.</p>
        <div class="galerie galerie-edition">${s.photos.map((p, i) => `<figure${p.masquee ? ' class="masquee"' : ''}>${p.masquee ? '<span class="badge badge-vide">Signalée : masquée</span>' : ''}<img src="${esc(p.url || '')}" alt="${esc(p.legende || '')}" loading="lazy">
          <input data-legende="${i}" value="${esc(p.legende || '')}" placeholder="Légende" aria-label="Légende">
          <button type="button" class="lien lien-danger" data-retirer-photo="${i}">Retirer</button></figure>`).join('') || '<p class="vide">Aucune photo.</p>'}</div>
        <p><label class="bouton bouton-secondaire" for="sv-photos">+ Ajouter des photos</label><input id="sv-photos" type="file" accept="image/*" multiple hidden></p>
      </section>
      <section class="carte" id="liens-archives"><h2>Archives photos <span class="compteur">${s.liens.length}</span></h2>
        <p class="aide">Liens vers des albums en ligne (photographe, Google Photos, Flickr…), affichés sur la page souvenir publique. Vérifiez que ces albums respectent eux aussi le droit à l'image. 10 liens au plus.</p>
        <ul class="liens-archives">${s.liens.map((l, i) => `<li>${l.masquee ? '<span class="badge badge-vide">Signalé : masqué</span> ' : ''}<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.libelle)} ↗</a> <small class="aide">${esc(l.url)}</small>
          <button type="button" class="lien lien-danger" data-retirer-lien="${i}">Retirer</button></li>`).join('') || '<li class="vide">Aucun lien.</li>'}</ul>
        ${s.liens.length < 10 ? `<form id="form-lien-archive" class="formulaire grille">
          <div class="champ"><label for="la-libelle">Titre</label><input id="la-libelle" name="libelle" maxlength="100" placeholder="Album du photographe"></div>
          <div class="champ"><label for="la-url">Adresse <span class="requis">*</span></label><input id="la-url" name="url" type="url" required pattern="https?://.+" placeholder="https://…"></div>
          <div class="actions"><button class="bouton bouton-secondaire" type="submit">+ Ajouter le lien</button></div>
        </form>` : ''}
      </section>
      <section class="carte"><h2>Citations <span class="compteur">${s.citations.length}</span></h2>
        <ul class="citations-edition">${s.citations.map((c, i) => `<li><blockquote>« ${esc(c.texte)} »</blockquote><small>${esc(c.auteur || '')}</small> <button type="button" class="lien lien-danger" data-retirer-citation="${i}">Retirer</button></li>`).join('') || '<li class="vide">Aucune citation : ajoutez-en depuis les retours des joueurs.</li>'}</ul>
      </section>
      ${enAttente.length ? '' : signalementsHtml}
      ${droits}`;
    vue.querySelectorAll('[data-aller]').forEach((a) => {
      a.onclick = (e) => { e.preventDefault(); document.getElementById(a.dataset.aller)?.scrollIntoView({ behavior: 'smooth' }); };
    });
    vue.querySelectorAll('[data-traiter]').forEach((b) => {
      b.onclick = () => {
        const sid = b.dataset.traiter;
        const decision = b.dataset.decision;
        const reponse = document.getElementById(`rep-${sid}`)?.value.trim() || '';
        if (decision === 'gardee' && !reponse) { toast('Expliquez en quelques mots pourquoi la photo reste en ligne.', 'erreur'); return; }
        if (decision === 'retiree' && !confirm('Retirer définitivement ? Une photo retirée est effacée du stockage.')) return;
        action(b, async () => {
          await api.traiterSignalementPhoto(sid, decision, reponse);
          ctx.majGn({ souvenir: (await api.getEvent()).souvenir });
          await vueSouvenir();
        }, decision === 'retiree' ? 'Retiré de la page souvenir.' : 'Remis en ligne.');
      };
    });
    vue.querySelectorAll('[data-retirer-lien]').forEach((b) => {
      b.onclick = () => action(b, async () => {
        await enregistrer({ liens: s.liens.filter((_, j) => j !== Number(b.dataset.retirerLien)) });
        await vueSouvenir();
      }, 'Lien retiré.');
    });
    const formLien = document.getElementById('form-lien-archive');
    if (formLien) {
      formLien.onsubmit = (e) => {
        e.preventDefault();
        const url = formLien.url.value.trim();
        if (!/^https?:\/\/[^\s<>"]+$/i.test(url)) { toast('L\'adresse doit commencer par https://', 'erreur'); return; }
        action(e.submitter, async () => {
          await enregistrer({ liens: [...s.liens, { libelle: formLien.libelle.value.trim() || 'Photos du GN', url }] });
          await vueSouvenir();
        }, 'Lien ajouté.');
      };
    }
    const enregistrer = async (maj) => {
      const nouveau = { ...s, ...maj };
      await api.saveEvent({ souvenir: nouveau });
      // relu depuis le serveur : adresses des photos et photos masquées après un signalement
      ctx.majGn({ souvenir: (await api.getEvent().catch(() => ({ souvenir: nouveau }))).souvenir || nouveau });
    };
    const form = document.getElementById('form-souvenir');
    form.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, async () => { await enregistrer({ texte: form.texte.value.trim(), publie: form.publie.checked }); await vueSouvenir(); }, 'Page souvenir enregistrée.');
    };
    vue.querySelectorAll('[data-legende]').forEach((x) => {
      x.onchange = async () => {
        const photos = s.photos.map((p, i) => (i === Number(x.dataset.legende) ? { ...p, legende: x.value.trim() } : p));
        try { await enregistrer({ photos }); s.photos = photos; toast('Légende enregistrée.'); } catch (e) { toast(e.message, 'erreur'); }
      };
    });
    vue.querySelectorAll('[data-retirer-photo]').forEach((b) => {
      b.onclick = () => {
        if (!confirm('Retirer cette photo ?')) return;
        const i = Number(b.dataset.retirerPhoto);
        action(b, async () => {
          // la photo retirée est effacée du stockage par le serveur
          await enregistrer({ photos: s.photos.filter((_, j) => j !== i) });
          await vueSouvenir();
        }, 'Photo retirée.');
      };
    });
    vue.querySelectorAll('[data-retirer-citation]').forEach((b) => {
      b.onclick = () => action(b, async () => {
        await enregistrer({ citations: s.citations.filter((_, j) => j !== Number(b.dataset.retirerCitation)) });
        await vueSouvenir();
      }, 'Citation retirée.');
    });
    const fichiers = document.getElementById('sv-photos');
    fichiers.onchange = async () => {
      const liste = [...fichiers.files];
      if (!liste.length) return;
      if (s.photos.length + liste.length > 30) { toast('30 photos au maximum.', 'erreur'); return; }
      toast(`Envoi de ${liste.length} photo(s)…`);
      try {
        const ajout = [];
        for (const f of liste) ajout.push({ ...(await api.uploadSouvenirPhoto(await redimensionnerImage(f, 1600))), legende: '' });
        await enregistrer({ photos: [...s.photos, ...ajout] });
        toast(`${ajout.length} photo(s) ajoutée(s).`);
        await vueSouvenir();
      } catch (e) { toast(e.message, 'erreur'); }
    };
  }

  // ===================================================================
  //  Recherche globale (orgas)
  // ===================================================================
  async function vueRecherche(q = '') {
    q = q.trim();
    const champ = document.getElementById('recherche-orga');
    if (champ && champ.value !== q) champ.value = q;
    vue.innerHTML = `<h1>Recherche</h1>
      <form id="form-recherche-page" class="barre-recherche"><input name="q" type="search" value="${esc(q)}" placeholder="Joueur, personnage, document, compétence…" aria-label="Rechercher" autofocus><button class="bouton">Rechercher</button></form>
      <div id="resultats">${q.length < 2 ? '<p class="aide">Tapez au moins deux lettres.</p>' : '<p class="chargement">Recherche…</p>'}</div>`;
    document.getElementById('form-recherche-page').onsubmit = (e) => {
      e.preventDefault();
      location.hash = `recherche/${encodeURIComponent(e.target.q.value.trim())}`;
    };
    if (q.length < 2) return;
    const sur = (p) => p.catch(() => []);
    const [profils, persos, docs, annonces, fichiers, comps, taches, liens, carte] = await Promise.all([
      sur(api.listProfiles()), sur(api.listPersonnages()), mod('documents') ? sur(api.listDocuments()) : [], sur(api.listAnnonces()),
      sur(api.listMjFichiers()), mod('competences') ? sur(api.listCompetences()) : [], mod('taches') ? sur(api.listTaches()) : [],
      mod('liens') ? sur(api.listLiens()) : [], mod('liens') ? sur(api.persosCarte()) : [],
    ]);
    const mots = sansAccent(q).split(/\s+/).filter(Boolean);
    const correspond = (...textes) => { const t = sansAccent(textes.filter(Boolean).join(' ')); return mots.every((m) => t.includes(m)); };
    const marquer = (t) => {
      let h = esc(t ?? '');
      mots.forEach((m) => {
        const base = sansAccent(t ?? '');
        const i = base.indexOf(m);
        if (i >= 0 && !h.includes('<mark>')) h = `${esc(String(t).slice(0, i))}<mark>${esc(String(t).slice(i, i + m.length))}</mark>${esc(String(t).slice(i + m.length))}`;
      });
      return h;
    };
    const extrait = (t) => {
      const s = String(t || '');
      const i = sansAccent(s).indexOf(mots[0]);
      if (i < 0) return '';
      const debut = Math.max(0, i - 50);
      return `${debut ? '…' : ''}${marquer(s.slice(debut, i + 90))}${i + 90 < s.length ? '…' : ''}`;
    };
    const nomPerso = (jid) => carte.find((c) => c.joueur_id === jid)?.perso || persos.find((p) => p.joueur_id === jid)?.nom || '?';
    const groupes = [
      ['Participants', profils.filter((p) => correspond(p.prenom, p.nom, p.pseudo, p.email, p.discord)).map((p) => [`#joueur/${encodeURIComponent(p.id)}`, marquer(nomComplet(p)), `${ROLES_GN[p.role] || ''}${p.email && correspond(p.email) ? ` · ${marquer(p.email)}` : ''}`])],
      ['Personnages', persos.filter((p) => correspond(p.nom, ...Object.values(p.champs || {}), p.concept, p.description)).map((p) => {
        const j = profils.find((x) => x.id === p.joueur_id);
        return [`#joueur/${encodeURIComponent(p.joueur_id)}`, marquer(p.nom || 'Sans nom'), `${j ? `joué par ${esc(nomComplet(j))}` : ''}${correspond(p.nom) ? '' : ` · ${extrait([...Object.values(p.champs || {}), p.concept, p.description].filter(Boolean).find((v) => correspond(v)) || '')}`}`];
      })],
      ['Liens entre persos', liens.filter((l) => correspond(l.description, nomPerso(l.de), nomPerso(l.vers))).map((l) => ['#liens/liste', `${marquer(nomPerso(l.de))} ↔ ${marquer(nomPerso(l.vers))}`, `${esc(TYPES_LIEN[l.type]?.nom || '')}${l.description ? ` · ${extrait(l.description) || esc(l.description)}` : ''}`])],
      ['Documents publics', docs.filter((d) => correspond(d.titre, d.description, d.nom)).map((d) => ['#documents', marquer(d.titre), extrait(d.description) || esc(d.nom || '')])],
      ['Documents internes', fichiers.filter((f) => correspond(f.titre, f.description, f.nom, f.auteur)).map((f) => [`#fichiers-mj/${encodeURIComponent(f.categorie || '')}`, marquer(f.titre || f.nom), extrait(f.description) || esc(f.nom || '')])],
      ['Annonces', annonces.filter((a) => correspond(a.titre, a.contenu)).map((a) => ['#annonces', marquer(a.titre), extrait(a.contenu)])],
      ['Compétences', comps.filter((c) => correspond(c.nom, c.description, c.effet)).map((c) => ['#competences', marquer(c.nom), extrait(c.description) || extrait(c.effet)])],
      ['Tâches des joueurs', taches.filter((t) => correspond(t.titre, t.description)).map((t) => ['#taches', marquer(t.titre), extrait(t.description)])],
    ].filter(([, r]) => r.length);
    const total = groupes.reduce((t, [, r]) => t + r.length, 0);
    document.getElementById('resultats').innerHTML = total ? `<p class="aide">${total} résultat(s) pour « ${esc(q)} ».</p>${groupes.map(([titre, r]) => `<section class="carte"><h2>${esc(titre)} <span class="compteur">${r.length}</span></h2>
      <ul class="resultats">${r.slice(0, 50).map(([lien, t, detail]) => `<li><a href="${lien}">${t}</a>${detail ? `<br><small>${detail}</small>` : ''}</li>`).join('')}</ul></section>`).join('')}`
      : `<p class="vide">Rien trouvé pour « ${esc(q)} ».</p>`;
  }

  // Résumé du suivi d'une personne pour les listes et tableaux de bord : paiement, logistique, liens, trombinoscope
  function suiviDe(id, role, { paiements, logistique, liens, trombi }) {
    const r = {};
    if (paiements) {
      const p = paiements.get(id) || { role, montant_paye: 0 };
      const du = p.montant_du ?? prixParDefaut(role);
      r.paiement = { du, paye: Number(p.montant_paye || 0), etat: etatPaiement({ ...p, role }), demande: mod('solidaire') && p.solidaire_statut === 'demande' };
    }
    if (logistique) r.logistique = logistique.get(id) || null;
    if (liens) r.nbLiens = liens.filter((l) => l.de === id || l.vers === id).length;
    if (trombi) r.trombi = trombi.has(id);
    return r;
  }
  // Données des modules actifs, chargées une fois pour une liste (null quand le module est coupé ou hors de nos droits)
  async function chargerSuivi() {
    const sur = (ok, f) => (ok ? f().catch(() => null) : Promise.resolve(null));
    const [pa, lo, li, tr] = await Promise.all([
      sur(mod('paiements') && aDroit('paiements'), api.listPaiements), sur(mod('logistique'), api.listLogistique),
      sur(mod('liens'), api.listLiens), sur(mod('trombi'), api.trombinoscope),
    ]);
    return {
      paiements: pa && new Map(pa.map((x) => [x.user_id, x])),
      logistique: lo && new Map(lo.filter((x) => x.rempli).map((x) => [x.user_id, x])),
      liens: li, trombi: tr && new Set(tr.map((x) => x.user_id)),
    };
  }
  const badgePaiement = (p) => (p ? `<span class="badge ${ETATS_PAIEMENT[p.etat][1]}" title="${esc(`${euros(p.paye)} payé${p.du != null ? ` sur ${euros(p.du)}` : ''}`)}">${ETATS_PAIEMENT[p.etat][0]}</span>` : '');

  return {
    suiviDe, chargerSuivi, badgePaiement, texteLogistique, ETATS_PAIEMENT, euros,
    imprimerMaFiche, imprimerFiches, vueLiens, mesLiensHtml, vuePaiements, monPaiementHtml, brancherMonPaiement, etatMonPaiement, vueLogistique,
    vueTrombi, vueMonRetour, vueRetours, vueSouvenir, vueRecherche,
    vueDotations: deDotations('vueDotations'), monMaterielHtml: deDotations('monMaterielHtml'), materielCarteHtml: deDotations('materielCarteHtml'),
  };
}
