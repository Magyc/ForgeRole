// Documents demandés aux inscrits (lot W, module « envois ») : autorisation parentale, certificat, photo…
// L'orga dit ce qu'il attend ; chaque inscrit dépose son fichier ; l'orga le valide ou le refuse avec un motif.
import { esc, action, toast, texteEnParagraphes, fmtDateCourte, nomComplet, age, peutVisionner, visionner, ouvrirFichier } from './ui.js?v=118';

const POUR = { joueurs: 'Joueurs', pnj: 'PNJ', tous: 'Tous les inscrits', mineurs: 'Mineurs le jour du jeu' };
const STATUTS = {
  recu: ['Reçu, à vérifier', 'badge-soumis'],
  valide: ['Validé ✔', 'badge-valide'],
  refuse: ['Refusé', 'badge-vide'],
};
const badge = (statut) => `<span class="badge ${STATUTS[statut][1]}">${STATUTS[statut][0]}</span>`;

// Ce document concerne-t-il cette personne ? (rôle joueur/pnj, âge le premier jour du jeu)
export function concerne(demande, personne, gn) {
  if (personne.role !== 'joueur' && personne.role !== 'pnj') return false;
  if (demande.pour === 'joueurs') return personne.role === 'joueur';
  if (demande.pour === 'pnj') return personne.role === 'pnj';
  if (demande.pour === 'mineurs') {
    const a = age(personne.date_naissance, gn?.date_debut);
    return a == null || a < 18; // âge inconnu : on le demande quand même (l'orga verra)
  }
  return true;
}

// Ce qui manque à quelqu'un : documents obligatoires non déposés ou refusés
export function documentsManquants(demandes, recus, personne, gn) {
  return demandes.filter((d) => d.obligatoire && concerne(d, personne, gn)).filter((d) => {
    const r = recus.find((x) => x.demande_id === d.id && x.user_id === personne.id);
    return !r || r.statut === 'refuse';
  });
}

export function creerEnvois({ api, vue, moi, aDroit, mod, gn, participants }) {
  const echeanceHtml = (d) => {
    if (!d.echeance) return '';
    const jours = Math.ceil((new Date(`${d.echeance}T23:59:59`) - new Date()) / 86400000);
    return ` · <span class="${jours < 0 ? 'texte-danger' : jours <= 7 ? 'texte-attention' : ''}">avant le ${esc(fmtDateCourte(d.echeance))}${jours < 0 ? ' (dépassé)' : ''}</span>`;
  };
  const choisirFichier = () => new Promise((ok) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.pdf,.jpg,.jpeg,.png,.webp,.heic,.doc,.docx,.odt';
    input.onchange = () => ok(input.files[0] || null);
    input.click();
  });

  // ------------------------------------------------------------------
  //  Côté inscrit : « Envoyer un document »
  // ------------------------------------------------------------------
  async function vueEnvois() {
    const [demandes, recus] = await Promise.all([api.listDocumentsDemandes(), api.listDocumentsRecus()]);
    const moiP = moi();
    const miens = demandes.filter((d) => concerne(d, moiP, gn()));
    const recuDe = (d) => recus.find((r) => r.demande_id === d.id && r.user_id === moiP.id);
    vue.innerHTML = `
      <h1>Envoyer un document aux orgas</h1>
      <p class="aide">Les documents que l'équipe orga vous demande pour ce GN. Seuls vous et les orgas chargés des inscriptions les voient. Ils sont effacés 3 mois après le jeu.</p>
      ${miens.length ? miens.map((d, i) => {
        const r = recuDe(d);
        return `<section class="carte document-demande" data-i="${i}">
          <div class="document-entete">
            <h2>${esc(d.titre)}</h2>
            <span>${d.obligatoire ? '<span class="badge badge-soumis">Obligatoire</span>' : '<span class="badge badge-brouillon">Facultatif</span>'}</span>
          </div>
          ${d.consigne ? `<div class="texte">${texteEnParagraphes(d.consigne)}</div>` : ''}
          <p class="aide">${r ? `Déposé le ${esc(fmtDateCourte(r.depose_le))}` : 'Pas encore envoyé'}${echeanceHtml(d)}</p>
          ${r ? `<p>${badge(r.statut)} <strong>${esc(r.nom)}</strong></p>` : ''}
          ${r?.statut === 'refuse' ? `<div class="encart encart-attention"><strong>Motif du refus :</strong> ${texteEnParagraphes(r.motif)}</div>` : ''}
          <div class="actions">
            ${r ? `${peutVisionner(r.nom) ? '<button type="button" class="bouton bouton-secondaire bouton-petit" data-lire>Voir</button>' : '<button type="button" class="bouton bouton-secondaire bouton-petit" data-telecharger>Télécharger</button>'}` : ''}
            ${r?.statut === 'valide' ? '' : `<button type="button" class="bouton bouton-petit" data-deposer>${r ? 'Remplacer le fichier' : 'Choisir un fichier'}</button>`}
            ${r && r.statut !== 'valide' ? '<button type="button" class="lien lien-danger" data-retirer>Retirer</button>' : ''}
          </div>
        </section>`;
      }).join('') : '<p class="vide">L\'orga ne vous demande aucun document pour l\'instant.</p>'}
      <p class="aide">Formats acceptés : PDF, image (photo ou scan), Word ou OpenDocument, 50 Mo maximum. Une photo nette prise au téléphone convient.</p>`;
    vue.querySelectorAll('.document-demande').forEach((carte) => {
      const d = miens[carte.dataset.i];
      const r = recuDe(d);
      carte.querySelector('[data-deposer]')?.addEventListener('click', async (e) => {
        const f = await choisirFichier();
        if (!f) return;
        action(e.target, async () => { await api.deposerDocumentRecu(d.id, f, r); await vueEnvois(); }, 'Document envoyé : l\'orga va le vérifier.');
      });
      carte.querySelector('[data-lire]')?.addEventListener('click', () => visionner(api.documentRecuUrl, r));
      carte.querySelector('[data-telecharger]')?.addEventListener('click', () => ouvrirFichier(api.documentRecuUrl, r));
      carte.querySelector('[data-retirer]')?.addEventListener('click', (e) => {
        if (!confirm('Retirer ce document ? Vous pourrez en envoyer un autre.')) return;
        action(e.target, async () => { await api.deleteDocumentRecu(r.id); await vueEnvois(); }, 'Document retiré.');
      });
    });
  }

  // ------------------------------------------------------------------
  //  Côté orga : « Documents des inscrits »
  // ------------------------------------------------------------------
  async function vueDocumentsOrga(onglet = '') {
    const [demandes, recus, gens] = await Promise.all([api.listDocumentsDemandes(), api.listDocumentsRecus(), participants()]);
    const g = gn();
    const gerer = aDroit('inscriptions');
    const personnes = gens.filter((p) => p.role === 'joueur' || p.role === 'pnj');
    const recuDe = (d, p) => recus.find((r) => r.demande_id === d.id && r.user_id === p.id);
    const aVerifier = recus.filter((r) => r.statut === 'recu');
    const nomDe = (uid) => nomComplet(personnes.find((p) => p.id === uid) || {}) || 'Ancien inscrit';
    const titreDe = (did) => demandes.find((d) => d.id === did)?.titre || '';
    const onglets = [['', `Suivi${aVerifier.length ? ` (${aVerifier.length} à vérifier)` : ''}`], ['reglages', 'Documents demandés']];
    const entete = `
      <h1>Documents des inscrits</h1>
      ${mod('envois') ? '' : '<div class="encart encart-attention">Le module « Documents à envoyer » est désactivé : les inscrits ne voient pas ces demandes. Activez-le dans <a href="#evenement/modules">Infos du GN, onglet Modules</a>.</div>'}
      <div class="onglets onglets-liens">${onglets.map(([o, l]) => `<a href="#documents-recus${o ? `/${o}` : ''}"${o === onglet ? ' class="actif" aria-current="page"' : ''}>${esc(l)}</a>`).join('')}</div>`;

    if (onglet === 'reglages') {
      const formHtml = (d, i) => `
        <form class="formulaire carte form-demande" data-id="${esc(d?.id || '')}">
          <div class="grille-2">
            <div class="champ"><label for="dd-t-${i}">Document <span class="requis">*</span></label><input id="dd-t-${i}" name="titre" maxlength="120" required value="${esc(d?.titre || '')}" placeholder="Autorisation parentale, certificat médical…"></div>
            <div class="champ"><label for="dd-p-${i}">Qui doit l'envoyer ?</label><select id="dd-p-${i}" name="pour">${Object.entries(POUR).map(([k, l]) => `<option value="${k}"${(d?.pour || 'joueurs') === k ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
          </div>
          <div class="champ"><label for="dd-c-${i}">Consigne <small>(facultatif)</small></label><textarea data-md id="dd-c-${i}" name="consigne" rows="3" maxlength="2000" placeholder="Ex. : modèle à télécharger dans les documents publics, à faire signer par un parent.">${esc(d?.consigne || '')}</textarea></div>
          <div class="grille-2">
            <div class="champ"><label for="dd-e-${i}">À envoyer avant le <small>(facultatif)</small></label><input id="dd-e-${i}" name="echeance" type="date" value="${esc(d?.echeance || '')}"></div>
            <label class="case"><input type="checkbox" name="obligatoire"${d?.obligatoire === false ? '' : ' checked'}> Obligatoire</label>
          </div>
          <div class="actions">
            ${d ? '<button type="button" class="lien lien-danger" data-supprimer>Supprimer</button>' : ''}
            <button class="bouton${d ? ' bouton-petit' : ''}" type="submit">${d ? 'Enregistrer' : 'Ajouter ce document'}</button>
          </div>
        </form>`;
      vue.innerHTML = `${entete}
        <p class="aide">Les documents que chaque inscrit doit déposer dans son espace (page « Envoyer un document »). Un document « pour les mineurs » n'est demandé qu'aux personnes de moins de 18 ans le premier jour du jeu${g.date_debut ? '' : ' (le GN n\'a pas encore de date : il est demandé à tous)'}.</p>
        ${gerer ? `${demandes.map(formHtml).join('')}<h2>Nouveau document demandé</h2>${formHtml(null, 'nouveau')}`
    : demandes.map((d) => `<div class="carte"><h2>${esc(d.titre)}</h2><p class="aide">${esc(POUR[d.pour])}${d.obligatoire ? ' · obligatoire' : ''}${echeanceHtml(d)}</p></div>`).join('') || '<p class="vide">Aucun document demandé.</p>'}`;
      vue.querySelectorAll('.form-demande').forEach((form) => {
        const did = form.dataset.id || null;
        form.onsubmit = (e) => {
          e.preventDefault();
          action(e.submitter, async () => {
            await api.saveDocumentDemande({ id: did, titre: form.titre.value.trim(), consigne: form.consigne.value.trim(), pour: form.pour.value,
              obligatoire: form.obligatoire.checked, echeance: form.echeance.value || null,
              ...(did ? {} : { ordre: demandes.length ? Math.max(...demandes.map((x) => x.ordre)) + 1 : 0 }) });
            await vueDocumentsOrga('reglages');
          }, did ? 'Document enregistré.' : 'Document ajouté à la liste.');
        };
        form.querySelector('[data-supprimer]')?.addEventListener('click', (e) => {
          const n = recus.filter((r) => r.demande_id === did).length;
          if (!confirm(`Supprimer ce document de la liste ?${n ? ` Les ${n} fichier(s) déjà reçus seront effacés.` : ''}`)) return;
          action(e.target, async () => { await api.deleteDocumentDemande(did); await vueDocumentsOrga('reglages'); }, 'Document retiré de la liste.');
        });
      });
      return;
    }

    // Suivi : d'abord ce qui est à vérifier, puis le tableau personne × document
    const lignes = personnes.filter((p) => demandes.some((d) => concerne(d, p, g)))
      .sort((a, b) => nomComplet(a).localeCompare(nomComplet(b)));
    const cellule = (d, p) => {
      if (!concerne(d, p, g)) return '<td class="vide">—</td>';
      const r = recuDe(d, p);
      if (!r) return `<td>${d.obligatoire ? '<span class="badge badge-vide">Manquant</span>' : '<span class="badge badge-brouillon">Pas envoyé</span>'}</td>`;
      return `<td>${badge(r.statut)} <button type="button" class="lien" data-voir="${esc(r.id)}">voir</button></td>`;
    };
    vue.innerHTML = `${entete}
      ${demandes.length ? '' : `<div class="encart">Aucun document demandé pour l'instant. ${gerer ? '<a href="#documents-recus/reglages">Dites ce que les inscrits doivent envoyer</a>.' : ''}</div>`}
      ${aVerifier.length ? `<h2>À vérifier</h2>
        <ul class="liste-fichiers">${aVerifier.map((r) => `
          <li data-r="${esc(r.id)}"><div><strong>${esc(nomDe(r.user_id))}</strong> · ${esc(titreDe(r.demande_id))}<p>${esc(r.nom)}, déposé le ${esc(fmtDateCourte(r.depose_le))}</p></div>
          <span class="boutons"><button type="button" class="bouton bouton-secondaire bouton-petit" data-voir="${esc(r.id)}">Voir</button>
          ${gerer ? `<button type="button" class="bouton bouton-petit" data-valider="${esc(r.id)}">Valider</button><button type="button" class="lien lien-danger" data-refuser="${esc(r.id)}">Refuser…</button>` : ''}</span></li>`).join('')}</ul>` : ''}
      ${demandes.length && lignes.length ? `<h2>Qui a envoyé quoi</h2>
        <div class="tableau-conteneur"><table class="tableau">
          <thead><tr><th>Personne</th>${demandes.map((d) => `<th>${esc(d.titre)}${d.obligatoire ? '' : ' <small>(facultatif)</small>'}</th>`).join('')}</tr></thead>
          <tbody>${lignes.map((p) => `<tr><td><a href="#joueur/${esc(p.id)}">${esc(nomComplet(p))}</a>${p.role === 'pnj' ? ' <span class="badge badge-pnj">PNJ</span>' : ''}</td>${demandes.map((d) => cellule(d, p)).join('')}</tr>`).join('')}</tbody>
        </table></div>` : ''}`;
    const trouver = (rid) => recus.find((r) => r.id === rid);
    vue.querySelectorAll('[data-voir]').forEach((b) => {
      b.onclick = () => {
        const r = trouver(b.dataset.voir);
        return peutVisionner(r.nom) ? visionner(api.documentRecuUrl, r, `${nomDe(r.user_id)} · ${titreDe(r.demande_id)}`) : ouvrirFichier(api.documentRecuUrl, r);
      };
    });
    vue.querySelectorAll('[data-valider]').forEach((b) => {
      b.onclick = () => action(b, async () => { await api.traiterDocumentRecu(b.dataset.valider, 'valide'); await vueDocumentsOrga(); }, 'Document validé.');
    });
    vue.querySelectorAll('[data-refuser]').forEach((b) => {
      b.onclick = () => {
        const motif = prompt('Pourquoi refusez-vous ce document ? (la personne reçoit ce motif par e-mail)');
        if (motif == null) return;
        if (!motif.trim()) { toast('Indiquez un motif.', 'erreur'); return; }
        action(b, async () => { await api.traiterDocumentRecu(b.dataset.refuser, 'refuse', motif.trim()); await vueDocumentsOrga(); }, 'Document refusé : la personne est prévenue.');
      };
    });
  }

  return { vueEnvois, vueDocumentsOrga };
}
