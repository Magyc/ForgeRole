// « Venir au GN » (lot T) : la page des inscrits (infos pratiques, arrivée, repas, couchage,
// covoiturage, aide au montage et au rangement) et les vues des orgas, prêtes à imprimer :
// liste d'accueil avec pointage, fiche cuisine, plan de couchage, covoiturage par ville, bénévoles.
// Chaque question est facultative : l'ORGA+ choisit ce qu'il demande dans les réglages.
import { esc, toast, action, fmtDateCourte, badgeRole, ROLES_GN, datesEvenement, lienVitrine, CATEGORIES_PARTENAIRE } from './ui.js?v=95';

// ctx : le même que pour les outils des orgas ; aides : fonctions partagées de outils.js
export function creerLogistique(ctx, { telechargerCsv, imprimer, nomDe }) {
  const { api, vue, moi, estMj, estMjPlus, mod, gn } = ctx;

  const COUCHAGES_DEFAUT = ['Tente (j\'apporte la mienne)', 'Couchage en dur sur place', 'Véhicule aménagé', 'Je dors ailleurs'];
  const QUESTIONS = [
    ['arrivee', 'Jour et heure d\'arrivée et de départ'],
    ['repas', 'Repas pris sur place'],
    ['couchage', 'Couchage'],
    ['covoit', 'Covoiturage'],
    ['aide', 'Aide au montage (avant) et au rangement (après)'],
  ];
  const repasDu = (ev) => (Array.isArray(ev?.repas) ? ev.repas : []);
  const couchagesDu = (ev) => (Array.isArray(ev?.couchages) && ev.couchages.length ? ev.couchages : COUCHAGES_DEFAUT);
  const pose = (R, q) => R?.questions?.[q] !== false;
  const sansAccent = (t) => String(t ?? '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  // ----- Dates et heures -----
  const versDate = (iso) => new Date(`${String(iso).slice(0, 10)}T12:00:00`);
  const isoDe = (d) => d.toLocaleDateString('sv-SE'); // AAAA-MM-JJ, heure locale
  const aujourdhui = () => isoDe(new Date());
  const fmtJour = (iso) => (iso ? versDate(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) : '');
  const fmtJourCourt = (iso) => (iso ? versDate(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) : '');
  const fmtHeure = (t) => {
    if (!t) return '';
    const [h, m] = String(t).split(':');
    return `${Number(h)} h${m && m !== '00' ? ` ${m}` : ''}`;
  };
  const hhmm = (t) => (t ? String(t).slice(0, 5) : '');
  // Jours proposés : deux jours avant le GN (montage) jusqu'au lendemain (rangement)
  function joursDuGn(ev) {
    if (!ev?.date_debut) return [];
    const debut = versDate(ev.date_debut);
    const fin = versDate(ev.date_fin || ev.date_debut);
    debut.setDate(debut.getDate() - 2);
    fin.setDate(fin.getDate() + 1);
    const jours = [];
    for (const d = new Date(debut); d <= fin && jours.length < 30; d.setDate(d.getDate() + 1)) jours.push(isoDe(d));
    return jours;
  }
  // « samedi 5 mars vers 9 h », ou l'ancien texte libre s'il n'y a pas de jour
  const quand = (l, k, court = false) => {
    if (!l) return '';
    if (l[`${k}_jour`]) return `${court ? fmtJourCourt(l[`${k}_jour`]) : fmtJour(l[`${k}_jour`])}${l[`${k}_heure`] ? ` ${court ? '' : 'vers '}${fmtHeure(l[`${k}_heure`])}` : ''}`;
    return l[k] || '';
  };
  const texteCovoit = (x) => (x.covoit === 'propose' ? `Propose ${x.covoit_places ?? '?'} pl.` : x.covoit === 'cherche' ? 'Cherche' : '');
  const texteCouchage = (x) => [x.couchage, x.place && `place : ${x.place}`].filter(Boolean).join(' · ');
  // Résumé d'une ligne pour les listes de joueurs et le tableau de bord
  const texteLogistique = (l) => (l ? [quand(l, 'arrivee', true) && `arrivée ${quand(l, 'arrivee', true)}`, l.couchage,
    l.covoit === 'propose' ? `propose ${l.covoit_places ?? '?'} place(s) de covoit` : l.covoit === 'cherche' ? 'cherche un covoit' : null,
    l.aide_avant && 'aide au montage', l.aide_apres && 'aide au rangement'].filter(Boolean).join(' · ') || 'remplie' : '');
  const compte = (tab) => Object.entries(tab.reduce((m, k) => { if (k) m[k] = (m[k] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]);
  const regimeParticulier = (r) => (r && !/^aucun/i.test(r) ? r : null);

  // ===================================================================
  //  Page des inscrits
  // ===================================================================
  async function vueVenir(param) {
    const R = await api.getLogistiqueReglages().catch(() => ({}));
    const [l, covoits, comptes, surPlace] = await Promise.all([
      api.getMaLogistique(),
      pose(R, 'covoit') ? api.listCovoiturages().catch(() => []) : [],
      pose(R, 'couchage') ? api.comptesCouchages().catch(() => []) : [],
      mod('partenaires') ? api.partenairesDuGn(gn().id).catch(() => []) : [],
    ]);
    const ev = gn();
    const repas = repasDu(ev);
    const jours = joursDuGn(ev);
    const limite = R.date_limite || null;
    const passee = !!limite && aujourdhui() > limite;
    const verrouille = passee && !!R.verrou && !estMj();
    const pris = new Map(comptes.map((c) => [c.couchage, c.nb]));
    const cap = R.capacites || {};
    const maVille = sansAccent(l?.covoit_ville);
    const autres = covoits.filter((c) => c.user_id !== moi().id)
      .sort((a, b) => (maVille ? (sansAccent(b.covoit_ville) === maVille) - (sansAccent(a.covoit_ville) === maVille) : 0) || (a.covoit_ville || '').localeCompare(b.covoit_ville || ''));
    const choixJour = (nom, valeur, id) => (jours.length
      ? `<select id="${id}" name="${nom}"><option value="">—</option>${[...new Set([...jours, ...(valeur && !jours.includes(valeur) ? [valeur] : [])])].sort()
        .map((j) => `<option value="${j}"${j === valeur ? ' selected' : ''}>${esc(fmtJour(j))}</option>`).join('')}</select>`
      : `<input id="${id}" name="${nom}" type="date" value="${esc(valeur || '')}">`);
    const ancien = (k) => (l?.[k] && !l?.[`${k}_jour`] ? `<small>Vous aviez écrit : « ${esc(l[k])} »</small>` : '');
    const aApporter = String(R.a_apporter || '').split('\n').map((x) => x.trim()).filter(Boolean);
    const carte = R.adresse ? `https://www.openstreetmap.org/search?query=${encodeURIComponent(R.adresse)}` : null;
    const infos = [
      ev.date_debut && ['Dates', esc(datesEvenement(ev))],
      ev.lieu && ['Lieu', esc(ev.lieu)],
      R.adresse && ['Adresse', `${esc(R.adresse)} · <a href="${carte}" target="_blank" rel="noopener">Voir sur la carte ↗</a>`],
      R.accueil && ['Accueil', esc(R.accueil)],
      R.acces && ['Accès', esc(R.acces)],
    ].filter(Boolean);
    const libreCouchage = (c) => (cap[c] ? Math.max(0, cap[c] - (pris.get(c) || 0) + (l?.couchage === c ? 1 : 0)) : null);

    vue.innerHTML = `
      ${estMj() ? '<p><a href="#logistique">← Logistique (vue orga)</a></p>' : ''}
      <h1>Venir au GN</h1>
      ${infos.length || aApporter.length ? `<section class="carte infos-pratiques"><h2>Infos pratiques</h2>
        ${infos.length ? `<ul class="liste-infos">${infos.map(([k, v]) => `<li><strong>${k}</strong> ${v}</li>`).join('')}</ul>` : ''}
        ${aApporter.length ? `<h3>À apporter</h3><ul>${aApporter.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      </section>` : ''}
      ${l?.place || (l?.arrive_le) ? `<div class="encart encart-ok">${l.place ? `Votre place : <strong>${esc(texteCouchage(l))}</strong>. ` : ''}${l.arrive_le ? `Arrivée enregistrée le ${esc(fmtDateCourte(l.arrive_le))}. Bon jeu !` : ''}</div>` : ''}
      ${limite ? `<div class="encart ${passee ? 'encart-attention' : 'encart-discret'}">${passee
    ? (verrouille ? `La date limite (${esc(fmtJour(limite))}) est passée : vos réponses ne sont plus modifiables. Pour un changement, écrivez à l'orga.` : `La date limite (${esc(fmtJour(limite))}) est passée : prévenez l'orga si vous changez quelque chose.`)
    : `À remplir avant le <strong>${esc(fmtJour(limite))}</strong>. Vous pourrez modifier vos réponses jusque-là.`}</div>` : ''}
      <p class="aide">Ces infos aident l'orga à prévoir l'accueil, les repas, les couchages et les trajets.${pose(R, 'repas') ? ' Votre régime alimentaire se règle dans votre <a href="#profil">profil</a>.' : ''}</p>
      <form id="form-logistique" class="formulaire carte"><fieldset class="sans-cadre"${verrouille ? ' disabled' : ''}>
        ${pose(R, 'arrivee') ? `<h2>Arrivée et départ</h2>
        <div class="formulaire grille">
          <div class="champ"><label for="lg-arr-j">Jour d'arrivée</label>${choixJour('arrivee_jour', l?.arrivee_jour, 'lg-arr-j')}${ancien('arrivee')}</div>
          <div class="champ"><label for="lg-arr-h">Heure d'arrivée (environ)</label><input id="lg-arr-h" name="arrivee_heure" type="time" step="900" value="${esc(hhmm(l?.arrivee_heure))}"></div>
          <div class="champ"><label for="lg-dep-j">Jour de départ</label>${choixJour('depart_jour', l?.depart_jour, 'lg-dep-j')}${ancien('depart')}</div>
          <div class="champ"><label for="lg-dep-h">Heure de départ (environ)</label><input id="lg-dep-h" name="depart_heure" type="time" step="900" value="${esc(hhmm(l?.depart_heure))}"></div>
        </div>` : ''}
        ${pose(R, 'repas') && repas.length ? `<fieldset class="champ"><legend>Repas que je prends sur place</legend><div class="cases">${repas.map((r) => `<label class="case"><input type="checkbox" name="repas" value="${esc(r)}"${(l?.repas || []).includes(r) ? ' checked' : ''}> ${esc(r)}</label>`).join('')}</div></fieldset>` : ''}
        ${pose(R, 'couchage') ? `<div class="champ"><label for="lg-couch">Couchage</label><select id="lg-couch" name="couchage"><option value="">—</option>${couchagesDu(ev).map((c) => {
    const libre = libreCouchage(c);
    const complet = libre === 0 && l?.couchage !== c;
    return `<option value="${esc(c)}"${c === l?.couchage ? ' selected' : ''}${complet ? ' disabled' : ''}>${esc(c)}${libre != null ? (complet ? ' (complet)' : ` (${libre} place${libre > 1 ? 's' : ''} libre${libre > 1 ? 's' : ''})`) : ''}</option>`;
  }).join('')}</select></div>` : ''}
        ${pose(R, 'covoit') ? `<fieldset class="champ"><legend>Covoiturage</legend>
          <div class="cases">${[['', 'Pas besoin'], ['propose', 'Je propose des places'], ['cherche', 'Je cherche une place']].map(([k, t]) => `<label class="case"><input type="radio" name="covoit" value="${k}"${(l?.covoit || '') === k ? ' checked' : ''}> ${esc(t)}</label>`).join('')}</div>
          <div class="formulaire grille" id="zone-covoit"${l?.covoit ? '' : ' hidden'}>
            <div class="champ"><label for="lg-ville">Au départ de</label><input id="lg-ville" name="covoit_ville" value="${esc(l?.covoit_ville || '')}" placeholder="Ville"></div>
            <div class="champ" id="zone-places"${l?.covoit === 'propose' ? '' : ' hidden'}><label for="lg-places">Places libres</label><input id="lg-places" name="covoit_places" type="number" min="0" max="20" value="${esc(l?.covoit_places ?? '')}"></div>
            <div class="champ"><label for="lg-contact">Comment vous joindre</label><input id="lg-contact" name="covoit_contact" value="${esc(l?.covoit_contact || '')}" placeholder="Discord, téléphone…"></div>
            <label class="case pleine"><input type="checkbox" name="covoit_visible"${l?.covoit_visible ? ' checked' : ''}> Montrer mon annonce (prénom, ville, horaires, contact) aux autres inscrits du GN</label>
          </div>
        </fieldset>` : ''}
        ${pose(R, 'aide') ? `<fieldset class="champ"><legend>Donner un coup de main</legend>
          <div class="cases cases-colonne">
            <label class="case"><input type="checkbox" name="aide_avant"${l?.aide_avant ? ' checked' : ''}> <span>Je peux aider <strong>avant</strong> le jeu (montage, installation)${R.montage ? `<br><small class="aide">${esc(R.montage)}</small>` : ''}</span></label>
            <label class="case"><input type="checkbox" name="aide_apres"${l?.aide_apres ? ' checked' : ''}> <span>Je peux aider <strong>après</strong> le jeu (rangement, nettoyage)${R.rangement ? `<br><small class="aide">${esc(R.rangement)}</small>` : ''}</span></label>
          </div>
          <div class="champ" id="zone-aide"${l?.aide_avant || l?.aide_apres ? '' : ' hidden'}><label for="lg-aide">Ce que je sais faire, mes disponibilités</label><input id="lg-aide" name="aide_note" value="${esc(l?.aide_note || '')}" placeholder="Bricolage, cuisine, permis remorque, dispo dès jeudi soir…"></div>
        </fieldset>` : ''}
        <div class="champ"><label for="lg-rem">Autre chose à savoir</label><textarea id="lg-rem" name="remarques" rows="3">${esc(l?.remarques || '')}</textarea></div>
        <div class="actions"><button class="bouton" type="submit">Enregistrer</button>${l?.rempli_le || l?.updated_at ? ` <small class="aide">Dernier enregistrement : ${esc(fmtDateCourte(l.rempli_le || l.updated_at))}</small>` : ''}</div>
      </fieldset></form>
      ${pose(R, 'covoit') ? `<section class="carte"><h2>Covoiturages proposés et cherchés</h2>
        ${autres.length ? `<ul class="liste-covoit">${autres.map((c) => `<li><span class="badge ${c.covoit === 'propose' ? 'badge-valide' : 'badge-attente'}">${c.covoit === 'propose' ? `Propose${c.covoit_places ? ` ${c.covoit_places} place(s)` : ''}` : 'Cherche'}</span>
          <strong>${esc(c.prenom || '')} ${esc(c.nom || '')}</strong> · ${esc(c.covoit_ville || 'ville non précisée')}${maVille && sansAccent(c.covoit_ville) === maVille ? ' <span class="badge">même ville</span>' : ''}
          ${quand(c, 'arrivee') ? `<br><small>Arrivée ${esc(quand(c, 'arrivee'))}${quand(c, 'depart') ? ` · départ ${esc(quand(c, 'depart'))}` : ''}</small>` : ''}${c.covoit_contact ? `<br><small>Contact : ${esc(c.covoit_contact)}</small>` : ''}</li>`).join('')}</ul>`
    : '<p class="vide">Aucune annonce visible pour l\'instant.</p>'}
      </section>` : ''}
      ${surPlace.length ? `<section class="carte"><h2>Sur place : artisans et boutiques</h2>
        <p class="aide">Les partenaires présents sur le GN : pensez-y pour une réparation, un costume ou un accessoire.</p>
        <ul class="liste-infos">${surPlace.map((p) => `<li><strong><a href="${esc(lienVitrine(p))}" target="_blank">${esc(p.nom)}</a></strong>
          <small class="aide">${esc(p.genre === 'association' ? 'Association' : CATEGORIES_PARTENAIRE[p.categorie] || 'Partenaire')}</small>
          ${p.presence ? `<br>${esc(p.presence)}` : ''}${p.emplacement ? `<br><small>Où : ${esc(p.emplacement)}</small>` : ''}</li>`).join('')}</ul>
      </section>` : ''}`;

    const form = document.getElementById('form-logistique');
    form.querySelectorAll('[name=covoit]').forEach((r) => {
      r.onchange = () => {
        document.getElementById('zone-covoit').hidden = !form.covoit.value;
        document.getElementById('zone-places').hidden = form.covoit.value !== 'propose';
      };
    });
    const zoneAide = document.getElementById('zone-aide');
    if (zoneAide) {
      form.querySelectorAll('[name=aide_avant],[name=aide_apres]').forEach((c) => {
        c.onchange = () => { zoneAide.hidden = !(form.aide_avant.checked || form.aide_apres.checked); };
      });
    }
    form.onsubmit = (e) => {
      e.preventDefault();
      if (verrouille) return;
      const v = (n) => (form.elements[n]?.value || '').trim() || null;
      const d = { remarques: v('remarques') };
      if (pose(R, 'arrivee')) {
        Object.assign(d, { arrivee_jour: v('arrivee_jour'), arrivee_heure: v('arrivee_heure'), depart_jour: v('depart_jour'), depart_heure: v('depart_heure') });
        if (d.arrivee_jour && d.depart_jour && d.depart_jour < d.arrivee_jour) {
          toast('Le jour de départ est avant le jour d\'arrivée : vérifiez vos dates.', 'erreur');
          return;
        }
        // le texte libre d'avant est remplacé dès qu'un jour est choisi
        if (d.arrivee_jour) d.arrivee = null;
        if (d.depart_jour) d.depart = null;
      }
      if (pose(R, 'repas') && repas.length) d.repas = [...form.querySelectorAll('[name=repas]:checked')].map((x) => x.value);
      if (pose(R, 'couchage')) d.couchage = v('couchage');
      if (pose(R, 'covoit')) {
        const covoit = form.covoit.value || null;
        Object.assign(d, {
          covoit, covoit_ville: covoit ? v('covoit_ville') : null, covoit_places: covoit === 'propose' && form.covoit_places.value !== '' ? Number(form.covoit_places.value) : null,
          covoit_contact: covoit ? v('covoit_contact') : null, covoit_visible: !!covoit && form.covoit_visible.checked,
        });
      }
      if (pose(R, 'aide')) {
        Object.assign(d, { aide_avant: form.aide_avant.checked, aide_apres: form.aide_apres.checked });
        d.aide_note = d.aide_avant || d.aide_apres ? v('aide_note') : null;
      }
      action(e.submitter, async () => {
        await api.saveMaLogistique(d);
        await vueVenir(param);
      }, 'Infos enregistrées. Merci !');
    };
  }

  // ===================================================================
  //  Vues des orgas
  // ===================================================================
  const ONGLETS = [
    ['', 'Vue d\'ensemble'], ['accueil', 'Arrivées'], ['repas', 'Repas'], ['couchage', 'Couchage'],
    ['covoit', 'Covoiturage'], ['aide', 'Bénévoles'], ['partenaires', 'Partenaires'], ['tableau', 'Tableau complet'], ['reglages', 'Réglages'],
  ];

  async function chargerOrga() {
    const [tous, R, liens, annuaire] = await Promise.all([api.listLogistique(), api.getLogistiqueReglages().catch(() => ({})),
      mod('partenaires') ? api.presencesGn(gn().id).catch(() => []) : [],
      mod('partenaires') ? api.listPartenaires().catch(() => []) : []]);
    const liste = tous.filter((x) => !x.liste_attente);
    const ev = gn();
    // partenaires présents (module « Partenaires présents ») : leurs infos pratiques et leur emplacement
    const partenaires = liens.filter((l) => l.statut === 'accepte')
      .map((l) => { const p = annuaire.find((x) => x.id === l.partenaire_id); return { ...l, nom: p?.nom || 'Partenaire', slug: p?.slug || null, lg: l.logistique || {} }; })
      .sort((a, b) => a.nom.localeCompare(b.nom));
    return {
      ev, R, liste, partenaires, remplis: liste.filter((x) => x.rempli), repas: repasDu(ev), jours: joursDuGn(ev),
      voitRegime: liste.some((x) => x.regime != null), voitTel: liste.some((x) => x.telephone != null),
    };
  }

  // ----- Contenus imprimables (une section par page) -----
  const tableau = (entetes, lignes, classe = 'liste') => `<table class="${classe}"><thead><tr>${entetes.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${lignes.join('') || `<tr><td colspan="${entetes.length}">Personne.</td></tr>`}</tbody></table>`;
  const parJour = (liste, k) => {
    const groupes = new Map();
    liste.forEach((x) => {
      const j = x[`${k}_jour`] || '';
      if (!groupes.has(j)) groupes.set(j, []);
      groupes.get(j).push(x);
    });
    const tri = (a, b) => (a[`${k}_heure`] || '99').localeCompare(b[`${k}_heure`] || '99') || nomDe(a).localeCompare(nomDe(b));
    return [...groupes.entries()].sort(([a], [b]) => (a || '9999').localeCompare(b || '9999')).map(([j, gens]) => [j, gens.sort(tri)]);
  };
  const titreJour = (j, k) => (j ? fmtJour(j).replace(/^./, (c) => c.toUpperCase()) : (k === 'arrivee' ? 'Jour d\'arrivée non précisé' : 'Jour de départ non précisé'));

  function impAccueil(D) {
    return `<article class="fiche"><h1>Liste d'accueil</h1><p class="sous">${esc(D.ev.nom || '')} · ${D.liste.length} inscrit(s)</p>
      ${parJour(D.liste, 'arrivee').map(([j, gens]) => `<h2>${esc(titreJour(j, 'arrivee'))} (${gens.length})</h2>
        ${tableau(['✔', 'Nom', 'Heure', 'Couchage', 'Covoit', ...(D.voitTel ? ['Téléphone'] : []), 'Remarques'], gens.map((x) => `<tr>
          <td class="coche">${x.arrive_le ? '✔' : '☐'}</td><td>${esc(nomDe(x))}${x.role !== 'joueur' ? ` (${esc(ROLES_GN[x.role] || x.role)})` : ''}</td>
          <td>${esc(x.arrivee_jour ? fmtHeure(x.arrivee_heure) : x.arrivee || '')}</td><td>${esc(texteCouchage(x))}</td><td>${esc(texteCovoit(x))}</td>
          ${D.voitTel ? `<td>${esc(x.telephone || '')}</td>` : ''}<td>${esc(x.remarques || '')}</td></tr>`))}`).join('')}
    </article>`;
  }
  function impCuisine(D) {
    return `<article class="fiche"><h1>Fiche cuisine</h1><p class="sous">${esc(D.ev.nom || '')} · ${D.remplis.length} réponse(s) sur ${D.liste.length} inscrit(s)</p>
      ${D.repas.map((r) => {
    const gens = D.remplis.filter((x) => (x.repas || []).includes(r));
    const part = gens.filter((x) => regimeParticulier(x.regime));
    return `<h2>${esc(r)} : ${gens.length} couvert(s)</h2>
        ${D.voitRegime ? `<p>${compte(gens.map((x) => regimeParticulier(x.regime))).map(([k, n]) => `${n} ${esc(k)}`).join(' · ') || 'Aucun régime particulier.'}</p>
        ${part.length ? tableau(['Nom', 'Régime'], part.map((x) => `<tr><td>${esc(nomDe(x))}</td><td>${esc(x.regime)}</td></tr>`)) : ''}` : ''}`;
  }).join('')}
      ${D.voitRegime ? '' : '<p class="pied">Les régimes alimentaires ne sont visibles que des ORGA+ et des ORGA chargés des inscriptions.</p>'}
    </article>`;
  }
  function impCouchage(D) {
    const cap = D.R.capacites || {};
    return `<article class="fiche"><h1>Plan de couchage</h1><p class="sous">${esc(D.ev.nom || '')}</p>
      ${couchagesDu(D.ev).map((c) => {
    const gens = D.remplis.filter((x) => x.couchage === c).sort((a, b) => (a.place || '~').localeCompare(b.place || '~') || nomDe(a).localeCompare(nomDe(b)));
    return `<h2>${esc(c)} : ${gens.length}${cap[c] ? ` / ${cap[c]}` : ''}</h2>${tableau(['Nom', 'Place', 'Arrivée'], gens.map((x) => `<tr><td>${esc(nomDe(x))}</td><td>${esc(x.place || '')}</td><td>${esc(quand(x, 'arrivee', true))}</td></tr>`))}`;
  }).join('')}
    </article>`;
  }
  function impCovoit(D) {
    return `<article class="fiche"><h1>Covoiturage</h1><p class="sous">${esc(D.ev.nom || '')}</p>
      ${parVille(D).map(([v, gens]) => `<h2>${esc(v)}</h2>${tableau(['', 'Nom', 'Places', 'Arrivée', 'Départ', 'Contact'], gens.map((x) => `<tr>
        <td>${x.covoit === 'propose' ? 'Conducteur' : 'Passager'}</td><td>${esc(nomDe(x))}</td><td>${x.covoit === 'propose' ? esc(x.covoit_places ?? '?') : ''}</td>
        <td>${esc(quand(x, 'arrivee', true))}</td><td>${esc(quand(x, 'depart', true))}</td><td>${esc(x.covoit_contact || '')}</td></tr>`))}`).join('') || '<p>Personne ne propose ni ne cherche de place.</p>'}
    </article>`;
  }
  function impBenevoles(D) {
    const bloc = (titre, texte, gens, k) => `<h2>${titre} (${gens.length})</h2>${texte ? `<p>${esc(texte)}</p>` : ''}
      ${tableau(['Nom', k === 'arrivee' ? 'Arrivée' : 'Départ', 'Savoir-faire, dispos', ...(D.voitTel ? ['Téléphone'] : [])], gens.map((x) => `<tr><td>${esc(nomDe(x))}</td><td>${esc(quand(x, k, true))}</td><td>${esc(x.aide_note || '')}</td>${D.voitTel ? `<td>${esc(x.telephone || '')}</td>` : ''}</tr>`))}`;
    return `<article class="fiche"><h1>Bénévoles</h1><p class="sous">${esc(D.ev.nom || '')}</p>
      ${bloc('Montage (avant le jeu)', D.R.montage, D.remplis.filter((x) => x.aide_avant), 'arrivee')}
      ${bloc('Rangement (après le jeu)', D.R.rangement, D.remplis.filter((x) => x.aide_apres), 'depart')}
    </article>`;
  }
  function parVille(D) {
    const m = new Map();
    D.remplis.filter((x) => x.covoit).forEach((x) => {
      const v = (x.covoit_ville || '').trim() || 'Ville non précisée';
      const cle = sansAccent(v);
      if (!m.has(cle)) m.set(cle, [v, []]);
      m.get(cle)[1].push(x);
    });
    return [...m.values()].map(([v, gens]) => [v, gens.sort((a, b) => (a.covoit === 'propose' ? 0 : 1) - (b.covoit === 'propose' ? 0 : 1) || nomDe(a).localeCompare(nomDe(b)))])
      .sort((a, b) => b[1].length - a[1].length);
  }
  // souhaits « si possible » du partenaire (électricité, repas, couchage) et son champ libre
  const oui = (b) => (b === true ? 'Oui' : '');
  function impPartenaires(D) {
    return `<article class="fiche"><h1>Partenaires présents</h1><p class="sous">${esc(D.ev.nom || '')} · ${D.partenaires.length} partenaire(s)</p>
      ${tableau(['Partenaire', 'Emplacement', 'Arrivée', 'Départ', 'Électricité', 'Repas', 'Couchage', 'Remarques et besoins'], D.partenaires.map((x) => `<tr>
        <td><strong>${esc(x.nom)}</strong>${x.presence ? `<br><small>${esc(x.presence)}</small>` : ''}</td><td>${esc(x.emplacement || '')}</td>
        <td>${esc(quand(x.lg, 'arrivee', true))}</td><td>${esc(quand(x.lg, 'depart', true))}</td>
        <td>${oui(x.lg.electricite)}</td><td>${oui(x.lg.repas)}</td><td>${oui(x.lg.couchage)}</td><td>${esc(x.lg.besoins || '')}</td></tr>`))}
    </article>`;
  }
  const IMPRESSIONS = { partenaires: ['Partenaires présents', impPartenaires], accueil: ['Liste d\'accueil', impAccueil], repas: ['Fiche cuisine', impCuisine], couchage: ['Plan de couchage', impCouchage], covoit: ['Covoiturage', impCovoit], aide: ['Bénévoles', impBenevoles] };
  const onglets = (D) => ONGLETS.filter(([k]) => (k === 'reglages' ? estMjPlus() : k === 'partenaires' ? mod('partenaires') : !['accueil', 'repas', 'couchage', 'covoit', 'aide'].includes(k)
    || (k === 'accueil' ? true : k === 'repas' ? pose(D.R, 'repas') && D.repas.length : pose(D.R, k))));
  const imprimables = (D) => onglets(D).map(([k]) => k).filter((k) => IMPRESSIONS[k]);

  function exporterCsv(D) {
    const { repas, liste, voitRegime, voitTel } = D;
    telechargerCsv([
      ['Prénom', 'Nom', 'Rôle', 'Rempli', 'Arrivée (jour)', 'Arrivée (heure)', 'Départ (jour)', 'Départ (heure)', 'Arrivée (texte)', 'Départ (texte)', ...repas,
        'Couchage', 'Place', 'Covoiturage', 'Ville', 'Places', 'Contact', 'Aide montage', 'Aide rangement', 'Savoir-faire',
        ...(voitRegime ? ['Régime'] : []), ...(voitTel ? ['Téléphone'] : []), 'Remarques', 'Arrivé sur place'],
      ...liste.map((x) => [x.prenom, x.nom, ROLES_GN[x.role] || x.role, x.rempli ? 'oui' : 'non', x.arrivee_jour, hhmm(x.arrivee_heure), x.depart_jour, hhmm(x.depart_heure),
        x.arrivee_jour ? '' : x.arrivee, x.depart_jour ? '' : x.depart, ...repas.map((r) => ((x.repas || []).includes(r) ? 'oui' : '')),
        x.couchage, x.place, { propose: 'propose', cherche: 'cherche' }[x.covoit] || '', x.covoit_ville, x.covoit_places ?? '', x.covoit_contact,
        x.aide_avant ? 'oui' : '', x.aide_apres ? 'oui' : '', x.aide_note, ...(voitRegime ? [x.regime] : []), ...(voitTel ? [x.telephone] : []), x.remarques,
        x.arrive_le ? new Date(x.arrive_le).toLocaleString('fr-FR') : '']),
    ], `logistique-${D.ev.slug || 'gn'}.csv`);
  }

  async function vueLogistiqueOrga(onglet = '') {
    const D = await chargerOrga();
    const dispo = onglets(D);
    if (!dispo.some(([k]) => k === onglet)) onglet = '';
    const impr = IMPRESSIONS[onglet];
    vue.innerHTML = `
      <h1>Logistique</h1>
      <p class="aide">${D.remplis.length} inscrit(s) sur ${D.liste.length} ont rempli « Venir au GN ». <a href="#logistique/moi">Voir la page des inscrits / remplir la mienne</a></p>
      <nav class="onglets onglets-liens">${dispo.map(([k, t]) => `<a href="#logistique${k ? `/${k}` : ''}"${k === onglet ? ' class="actif" aria-current="page"' : ''}>${esc(t)}</a>`).join('')}</nav>
      <div class="barre-outils">
        ${impr ? `<button type="button" class="bouton bouton-secondaire" id="lg-imprimer">Imprimer : ${esc(impr[0].toLowerCase())}</button>` : ''}
        ${onglet === '' ? '<button type="button" class="bouton bouton-secondaire" id="lg-imprimer-tout">Tout imprimer (accueil, cuisine, couchage…)</button>' : ''}
        <button type="button" class="bouton bouton-secondaire" id="lg-export">Exporter (tableur)</button>
      </div>
      <div id="lg-contenu"></div>`;
    const zone = document.getElementById('lg-contenu');
    document.getElementById('lg-export').onclick = () => exporterCsv(D);
    const bi = document.getElementById('lg-imprimer');
    if (bi) bi.onclick = () => imprimer(`${impr[0]} - ${D.ev.nom || 'GN'}`, impr[1](D));
    const bt = document.getElementById('lg-imprimer-tout');
    if (bt) bt.onclick = () => imprimer(`Logistique - ${D.ev.nom || 'GN'}`, imprimables(D).map((k) => IMPRESSIONS[k][1](D)).join(''));
    const rendus = { '': ongletSynthese, accueil: ongletAccueil, repas: ongletRepas, couchage: ongletCouchage, covoit: ongletCovoit, aide: ongletBenevoles, partenaires: ongletPartenaires, tableau: ongletTableau, reglages: ongletReglages };
    await rendus[onglet](zone, D);
  }

  // ----- Vue d'ensemble -----
  // Partenaires présents : ce qu'ils ont rempli depuis leur vitrine, et l'emplacement donné par l'orga
  async function ongletPartenaires(zone, D) {
    zone.innerHTML = `
      <p class="aide">Les artisans, costumiers et boutiques acceptés dans <a href="#partenaires-gn">Partenaires présents</a>. Depuis leur vitrine, ils disent
        leur jour et heure d'arrivée et de départ, s'ils auraient besoin, si possible, d'électricité, de repas et d'un couchage, et leurs remarques (nombre de personnes…). Vous leur donnez un emplacement, visible d'eux et des inscrits dans « Venir au GN ».</p>
      ${D.partenaires.length ? `<div class="tableau-conteneur"><table class="tableau"><thead><tr><th>Partenaire</th><th>Arrivée</th><th>Départ</th><th>Électricité</th><th>Repas</th><th>Couchage</th><th>Remarques et besoins</th><th>Emplacement</th></tr></thead><tbody>
        ${D.partenaires.map((x) => `<tr>
          <td><strong>${x.slug ? `<a href="${esc(lienVitrine(x))}" target="_blank">${esc(x.nom)}</a>` : esc(x.nom)}</strong>${x.presence ? `<br><small>${esc(x.presence)}</small>` : ''}${Object.keys(x.lg).length ? '' : '<br><span class="badge badge-attente">Infos pas encore remplies</span>'}</td>
          <td>${esc(quand(x.lg, 'arrivee', true))}</td><td>${esc(quand(x.lg, 'depart', true))}</td>
          <td>${oui(x.lg.electricite)}</td><td>${oui(x.lg.repas)}</td><td>${oui(x.lg.couchage)}</td><td>${esc(x.lg.besoins || '')}</td>
          <td><div class="en-ligne"><input data-emplacement="${esc(x.partenaire_id)}" value="${esc(x.emplacement || '')}" maxlength="200" placeholder="Ex. : près de la taverne">
            <button type="button" class="bouton bouton-petit bouton-secondaire" data-enregistrer="${esc(x.partenaire_id)}">OK</button></div></td>
        </tr>`).join('')}</tbody></table></div>`
    : '<p class="vide">Aucun partenaire accepté pour l\'instant.</p>'}`;
    zone.querySelectorAll('[data-enregistrer]').forEach((b) => {
      const v = b.dataset.enregistrer;
      b.onclick = () => {
        const x = D.partenaires.find((p) => p.partenaire_id === v);
        const valeur = zone.querySelector(`[data-emplacement="${CSS.escape(v)}"]`).value;
        action(b, () => api.logistiquePartenaire(gn().id, v, x.lg, valeur), 'Emplacement enregistré.');
      };
    });
  }

  async function ongletSynthese(zone, D) {
    const { R, remplis, liste, repas, jours } = D;
    const cap = R.capacites || {};
    const manquent = liste.filter((x) => !x.rempli);
    const avecJour = remplis.filter((x) => x.arrivee_jour);
    const presence = jours.map((j) => [j,
      avecJour.filter((x) => x.arrivee_jour === j).length,
      avecJour.filter((x) => x.depart_jour === j).length,
      avecJour.filter((x) => x.arrivee_jour <= j && (!x.depart_jour || x.depart_jour >= j)).length]).filter(([, a, d, s]) => a || d || s);
    const propose = remplis.filter((x) => x.covoit === 'propose');
    const cherche = remplis.filter((x) => x.covoit === 'cherche');
    const tuile = (href, valeur, libelle, detail = '') => `<a class="tuile tuile-lien" href="${href}"><span class="tuile-valeur">${valeur}</span><span class="tuile-libelle">${libelle}</span>${detail ? `<small>${detail}</small>` : ''}</a>`;
    const tacheExiste = mod('taches') && estMjPlus() ? (await api.listTaches().catch(() => [])).some((t) => t.verification === 'logistique_remplie') : true;
    const pointes = liste.filter((x) => x.arrive_le).length;
    zone.innerHTML = `
      <div class="tuiles">
        ${tuile('#logistique/tableau', `${remplis.length}/${liste.length}`, 'ont répondu', R.date_limite ? `date limite : ${esc(fmtJourCourt(R.date_limite))}` : '')}
        ${pointes ? tuile('#logistique/accueil', `${pointes}/${liste.length}`, 'arrivés sur place') : ''}
        ${pose(R, 'repas') ? repas.map((r) => tuile('#logistique/repas', remplis.filter((x) => (x.repas || []).includes(r)).length, esc(r))).join('') : ''}
        ${pose(R, 'couchage') ? compte(remplis.map((x) => x.couchage)).map(([k, n]) => tuile('#logistique/couchage', `${n}${cap[k] ? `/${cap[k]}` : ''}`, esc(k), cap[k] && n > cap[k] ? '⚠ au-delà de la capacité' : '')).join('') : ''}
        ${pose(R, 'covoit') ? tuile('#logistique/covoit', `${propose.reduce((t, x) => t + (x.covoit_places || 0), 0)} / ${cherche.length}`, 'places de covoit proposées / personnes qui cherchent') : ''}
        ${pose(R, 'aide') ? tuile('#logistique/aide', `${remplis.filter((x) => x.aide_avant).length} / ${remplis.filter((x) => x.aide_apres).length}`, 'bénévoles montage / rangement') : ''}
      </div>
      ${pose(R, 'arrivee') && presence.length ? `<section class="carte"><h2>Présents par jour</h2>
        <p class="aide">D'après les ${avecJour.length} personne(s) qui ont donné leur jour d'arrivée.</p>
        <div class="tableau-conteneur"><table class="tableau"><thead><tr><th>Jour</th><th>Arrivées</th><th>Départs</th><th>Sur place</th></tr></thead>
        <tbody>${presence.map(([j, a, d, s]) => `<tr><td>${esc(fmtJour(j))}</td><td>${a}</td><td>${d}</td><td><strong>${s}</strong></td></tr>`).join('')}</tbody></table></div>
      </section>` : ''}
      <section class="carte"><h2>Pas encore répondu <span class="compteur">${manquent.length}</span></h2>
        ${manquent.length ? `<p>${manquent.map((x) => `${esc(nomDe(x))}${x.role !== 'joueur' ? ` ${badgeRole(x.role)}` : ''}`).join(', ')}</p>` : '<p class="badge badge-valide">Tout le monde a répondu ✔</p>'}
        ${!tacheExiste ? `<p class="aide">Ajoutez une tâche automatique « Remplir Venir au GN » : elle se coche seule quand la personne a répondu, et les retardataires reçoivent un rappel 3 jours avant l'échéance${R.date_limite ? ' (la date limite)' : ''}.</p>
          <button type="button" class="bouton bouton-petit" id="lg-tache">Ajouter la tâche aux joueurs</button>` : ''}
      </section>`;
    const bt = document.getElementById('lg-tache');
    if (bt) {
      bt.onclick = () => action(bt, async () => {
        await api.saveTache({ titre: 'Remplir « Venir au GN »', description: 'Arrivée, repas, couchage, covoiturage : dites-nous comment vous venez.', verification: 'logistique_remplie', echeance: R.date_limite || null, ordre: 20 });
        await vueLogistiqueOrga('');
      }, 'Tâche ajoutée : les joueurs la voient sur leur accueil.');
    }
  }

  // ----- Arrivées : liste d'accueil avec pointage -----
  async function ongletAccueil(zone, D) {
    const pointes = () => D.liste.filter((x) => x.arrive_le).length;
    zone.innerHTML = `
      <div class="barre-outils"><input type="search" id="lg-cherche" placeholder="Chercher un nom à l'arrivée…" aria-label="Chercher un nom">
        <span class="aide" id="lg-pointes">${pointes()} / ${D.liste.length} arrivé(s)</span></div>
      ${parJour(D.liste, 'arrivee').map(([j, gens]) => `<section class="carte"><h2>${esc(titreJour(j, 'arrivee'))} <span class="compteur">${gens.length}</span></h2>
        <div class="tableau-conteneur"><table class="tableau"><thead><tr><th>Arrivé</th><th>Nom</th><th>Heure</th><th>Couchage</th><th>Covoit</th>${D.voitTel ? '<th>Téléphone</th>' : ''}<th>Remarques</th></tr></thead>
        <tbody>${gens.map((x) => `<tr data-nom="${esc(sansAccent(nomDe(x)))}"${x.rempli ? '' : ' class="ligne-vide"'}>
          <td><input type="checkbox" data-pointer="${esc(x.user_id)}"${x.arrive_le ? ' checked' : ''} aria-label="${esc(nomDe(x))} est arrivé(e)"></td>
          <td>${esc(nomDe(x))} ${x.role !== 'joueur' ? badgeRole(x.role) : ''}${x.rempli ? '' : ' <small class="aide">(n\'a pas répondu)</small>'}</td>
          <td>${esc(x.arrivee_jour ? fmtHeure(x.arrivee_heure) : x.arrivee || '')}</td><td>${esc(texteCouchage(x))}</td><td>${esc(texteCovoit(x))}</td>
          ${D.voitTel ? `<td>${esc(x.telephone || '')}</td>` : ''}<td>${esc(x.remarques || '')}</td></tr>`).join('')}</tbody></table></div></section>`).join('')}
      ${pose(D.R, 'arrivee') ? `<section class="carte"><h2>Départs</h2>
        ${parJour(D.remplis.filter((x) => x.depart_jour || x.depart), 'depart').map(([j, gens]) => `<h3>${esc(titreJour(j, 'depart'))} (${gens.length})</h3>
          <p>${gens.map((x) => `${esc(nomDe(x))}${x.depart_heure ? ` (${esc(fmtHeure(x.depart_heure))})` : x.depart && !x.depart_jour ? ` (${esc(x.depart)})` : ''}`).join(', ')}</p>`).join('') || '<p class="vide">Personne n\'a encore donné son départ.</p>'}
      </section>` : ''}`;
    document.getElementById('lg-cherche').oninput = (e) => {
      const q = sansAccent(e.target.value);
      zone.querySelectorAll('tr[data-nom]').forEach((tr) => { tr.hidden = !!q && !tr.dataset.nom.includes(q); });
    };
    zone.querySelectorAll('[data-pointer]').forEach((c) => {
      c.onchange = async () => {
        const x = D.liste.find((y) => y.user_id === c.dataset.pointer);
        const quandArrive = c.checked ? new Date().toISOString() : null;
        try {
          await api.saveLogistiqueDe(x.user_id, { arrive_le: quandArrive });
          x.arrive_le = quandArrive;
          document.getElementById('lg-pointes').textContent = `${pointes()} / ${D.liste.length} arrivé(s)`;
          toast(c.checked ? `${nomDe(x)} est arrivé(e).` : `Arrivée de ${nomDe(x)} annulée.`);
        } catch (err) {
          c.checked = !c.checked;
          toast(err.message, 'erreur');
        }
      };
    });
  }

  // ----- Repas : fiche cuisine -----
  async function ongletRepas(zone, D) {
    const sansReponse = D.liste.length - D.remplis.length;
    zone.innerHTML = `
      ${sansReponse ? `<p class="encart encart-attention">${sansReponse} inscrit(s) n'ont pas encore répondu : les chiffres peuvent encore monter.</p>` : ''}
      ${D.voitRegime ? '' : '<p class="encart encart-discret">Les régimes alimentaires sont réservés aux ORGA+ et aux ORGA chargés des inscriptions.</p>'}
      <div class="grille-2">${D.repas.map((r) => {
    const gens = D.remplis.filter((x) => (x.repas || []).includes(r));
    const regs = compte(gens.map((x) => regimeParticulier(x.regime)));
    const part = gens.filter((x) => regimeParticulier(x.regime));
    return `<section class="carte"><h2>${esc(r)} <span class="compteur">${gens.length}</span></h2>
          ${D.voitRegime ? `<p>${regs.length ? regs.map(([k, n]) => `<strong>${n}</strong> ${esc(k)}`).join(' · ') : 'Aucun régime particulier.'}</p>
          ${part.length ? `<p class="aide">${part.map((x) => `${esc(nomDe(x))} (${esc(x.regime)})`).join(', ')}</p>` : ''}` : ''}
          <details><summary>Qui mange (${gens.length})</summary><p>${gens.map((x) => esc(nomDe(x))).join(', ') || '—'}</p></details>
        </section>`;
  }).join('')}</div>`;
  }

  // ----- Couchage : remplissage et places attribuées -----
  async function ongletCouchage(zone, D) {
    const cap = D.R.capacites || {};
    const options = [...couchagesDu(D.ev), ...new Set(D.remplis.map((x) => x.couchage).filter((c) => c && !couchagesDu(D.ev).includes(c)))];
    const sans = D.liste.filter((x) => !x.couchage);
    zone.innerHTML = `
      <p class="aide">Indiquez la place de chacun (« Dortoir 2 », « Tente B »…) : la personne la voit sur sa page « Venir au GN ».</p>
      ${options.map((c) => {
    const gens = D.remplis.filter((x) => x.couchage === c);
    const pct = cap[c] ? Math.min(100, Math.round((gens.length / cap[c]) * 100)) : null;
    return `<section class="carte"><h2>${esc(c)} <span class="compteur">${gens.length}${cap[c] ? ` / ${cap[c]}` : ''}</span></h2>
          ${pct != null ? `<span class="jauge-barre" style="--c: ${gens.length > cap[c] ? 'var(--danger)' : 'var(--accent)'}"><span style="width:${pct}%"></span></span>${gens.length > cap[c] ? '<p class="encart encart-attention">Plus d\'inscrits que de places prévues.</p>' : ''}` : ''}
          ${gens.length ? `<div class="tableau-conteneur"><table class="tableau"><thead><tr><th>Nom</th><th>Place attribuée</th><th>Arrivée</th></tr></thead><tbody>
          ${gens.map((x) => `<tr><td>${esc(nomDe(x))} ${x.role !== 'joueur' ? badgeRole(x.role) : ''}</td>
            <td><input data-place="${esc(x.user_id)}" value="${esc(x.place || '')}" placeholder="—" aria-label="Place de ${esc(nomDe(x))}"></td><td>${esc(quand(x, 'arrivee', true))}</td></tr>`).join('')}
          </tbody></table></div>` : '<p class="vide">Personne.</p>'}</section>`;
  }).join('')}
      <section class="carte"><h2>Sans couchage choisi <span class="compteur">${sans.length}</span></h2><p>${sans.map((x) => esc(nomDe(x))).join(', ') || '—'}</p></section>`;
    zone.querySelectorAll('[data-place]').forEach((inp) => {
      inp.onchange = async () => {
        const x = D.liste.find((y) => y.user_id === inp.dataset.place);
        try {
          await api.saveLogistiqueDe(x.user_id, { place: inp.value.trim() || null });
          x.place = inp.value.trim() || null;
          toast(`Place de ${nomDe(x)} enregistrée.`);
        } catch (err) {
          toast(err.message, 'erreur');
        }
      };
    });
  }

  // ----- Covoiturage par ville -----
  async function ongletCovoit(zone, D) {
    const villes = parVille(D);
    const places = (gens) => gens.filter((x) => x.covoit === 'propose').reduce((t, x) => t + (x.covoit_places || 0), 0);
    zone.innerHTML = villes.length ? villes.map(([v, gens]) => {
      const p = places(gens);
      const c = gens.filter((x) => x.covoit === 'cherche').length;
      return `<section class="carte"><h2>${esc(v)} <span class="compteur">${gens.length}</span></h2>
        <p><strong>${p}</strong> place(s) proposée(s) · <strong>${c}</strong> personne(s) cherchent${c > p ? ' · <span class="badge badge-attente">il manque des places</span>' : ''}</p>
        <div class="tableau-conteneur"><table class="tableau"><thead><tr><th></th><th>Nom</th><th>Places</th><th>Arrivée</th><th>Départ</th><th>Contact</th><th>Visible des inscrits</th></tr></thead><tbody>
        ${gens.map((x) => `<tr><td><span class="badge ${x.covoit === 'propose' ? 'badge-valide' : 'badge-attente'}">${x.covoit === 'propose' ? 'Conducteur' : 'Passager'}</span></td>
          <td>${esc(nomDe(x))}</td><td>${x.covoit === 'propose' ? esc(x.covoit_places ?? '?') : ''}</td><td>${esc(quand(x, 'arrivee', true))}</td><td>${esc(quand(x, 'depart', true))}</td>
          <td>${esc(x.covoit_contact || '')}</td><td>${x.covoit_visible ? 'oui' : 'non'}</td></tr>`).join('')}</tbody></table></div></section>`;
    }).join('') : '<p class="vide">Personne ne propose ni ne cherche de place pour l\'instant.</p>';
  }

  // ----- Bénévoles : montage et rangement -----
  async function ongletBenevoles(zone, D) {
    const bloc = (titre, texte, gens, k) => `<section class="carte"><h2>${titre} <span class="compteur">${gens.length}</span></h2>
      ${texte ? `<p class="aide">${esc(texte)}</p>` : ''}
      ${gens.length ? `<div class="tableau-conteneur"><table class="tableau"><thead><tr><th>Nom</th><th>${k === 'arrivee' ? 'Arrivée' : 'Départ'}</th><th>Savoir-faire, dispos</th>${D.voitTel ? '<th>Téléphone</th>' : ''}</tr></thead><tbody>
      ${gens.map((x) => `<tr><td>${esc(nomDe(x))} ${x.role !== 'joueur' ? badgeRole(x.role) : ''}</td><td>${esc(quand(x, k, true))}</td><td>${esc(x.aide_note || '')}</td>${D.voitTel ? `<td>${esc(x.telephone || '')}</td>` : ''}</tr>`).join('')}
      </tbody></table></div>` : '<p class="vide">Personne pour l\'instant.</p>'}</section>`;
    zone.innerHTML = `${estMjPlus() && !D.R.montage && !D.R.rangement ? '<p class="aide">Décrivez le montage et le rangement (quand, quoi) dans les <a href="#logistique/reglages">réglages</a> : les inscrits le verront à côté des cases.</p>' : ''}
      <div class="grille-2">
        ${bloc('Montage (avant le jeu)', D.R.montage, D.remplis.filter((x) => x.aide_avant), 'arrivee')}
        ${bloc('Rangement (après le jeu)', D.R.rangement, D.remplis.filter((x) => x.aide_apres), 'depart')}
      </div>`;
  }

  // ----- Tableau complet -----
  async function ongletTableau(zone, D) {
    const { R, repas, liste, voitRegime } = D;
    zone.innerHTML = `<div class="tableau-conteneur"><table class="tableau">
      <thead><tr><th>Nom</th>${pose(R, 'arrivee') ? '<th>Arrivée</th><th>Départ</th>' : ''}${pose(R, 'repas') && repas.length ? '<th>Repas</th>' : ''}${pose(R, 'couchage') ? '<th>Couchage</th>' : ''}
        ${pose(R, 'covoit') ? '<th>Covoiturage</th>' : ''}${pose(R, 'aide') ? '<th>Aide</th>' : ''}${voitRegime ? '<th>Régime</th>' : ''}<th>Remarques</th></tr></thead>
      <tbody>${liste.map((x) => `<tr${x.rempli ? '' : ' class="ligne-vide"'}>
        <td>${esc(nomDe(x))} ${badgeRole(x.role)}</td>
        ${pose(R, 'arrivee') ? `<td>${esc(quand(x, 'arrivee', true))}</td><td>${esc(quand(x, 'depart', true))}</td>` : ''}
        ${pose(R, 'repas') && repas.length ? `<td title="${esc((x.repas || []).join(', '))}">${x.rempli ? `${(x.repas || []).length} / ${repas.length}` : ''}</td>` : ''}
        ${pose(R, 'couchage') ? `<td>${esc(texteCouchage(x))}</td>` : ''}
        ${pose(R, 'covoit') ? `<td>${x.covoit ? `${esc(texteCovoit(x))} · ${esc(x.covoit_ville || '')}` : ''}</td>` : ''}
        ${pose(R, 'aide') ? `<td>${[x.aide_avant && 'montage', x.aide_apres && 'rangement'].filter(Boolean).join(', ')}</td>` : ''}
        ${voitRegime ? `<td>${esc(x.regime || '')}</td>` : ''}<td>${esc(x.remarques || '')}</td></tr>`).join('')
  || '<tr><td colspan="9" class="vide">Personne d\'inscrit.</td></tr>'}</tbody></table></div>`;
  }

  // ----- Réglages (ORGA+) -----
  async function ongletReglages(zone, D) {
    const { R, ev, repas } = D;
    const cap = R.capacites || {};
    const lignesCouchage = couchagesDu(ev).map((c) => (cap[c] ? `${c} | ${cap[c]}` : c)).join('\n');
    zone.innerHTML = `<form id="form-reglages-logistique" class="formulaire">
      <section class="carte"><h2>Questions posées aux inscrits</h2>
        <div class="cases cases-colonne">${QUESTIONS.map(([k, t]) => `<label class="case"><input type="checkbox" name="q-${k}"${pose(R, k) ? ' checked' : ''}> ${esc(t)}</label>`).join('')}</div>
        <p class="aide">Les remarques libres sont toujours proposées. Une question décochée disparaît de la page des inscrits et des vues des orgas (les réponses déjà données sont gardées).</p>
      </section>
      <section class="carte"><h2>Infos pratiques</h2>
        <p class="aide">Montrées aux seuls inscrits du GN, en haut de leur page « Venir au GN ».</p>
        <div class="champ"><label for="lr-adresse">Adresse exacte</label><input id="lr-adresse" name="adresse" value="${esc(R.adresse || '')}" placeholder="Lieu-dit, rue, code postal, ville"><small>Un lien « Voir sur la carte » est ajouté.</small></div>
        <div class="champ"><label for="lr-accueil">Horaires d'accueil</label><input id="lr-accueil" name="accueil" value="${esc(R.accueil || '')}" placeholder="Vendredi de 17 h à 21 h, samedi de 8 h 30 à 9 h 30"></div>
        <div class="champ"><label for="lr-acces">Accès</label><textarea id="lr-acces" name="acces" rows="3" placeholder="Parking, gare la plus proche, navette…">${esc(R.acces || '')}</textarea></div>
        <div class="champ"><label for="lr-apporter">À apporter</label><textarea id="lr-apporter" name="a_apporter" rows="4" placeholder="Duvet&#10;Lampe frontale&#10;Gourde">${esc(R.a_apporter || '')}</textarea><small>Un élément par ligne.</small></div>
      </section>
      <section class="carte"><h2>Date limite</h2>
        <div class="formulaire grille">
          <div class="champ"><label for="lr-limite">Répondre avant le</label><input id="lr-limite" name="date_limite" type="date" value="${esc(R.date_limite || '')}"></div>
        </div>
        <label class="case"><input type="checkbox" name="verrou"${R.verrou ? ' checked' : ''}> Après cette date, les inscrits ne peuvent plus modifier leurs réponses (les orgas, si)</label>
      </section>
      <section class="carte"><h2>Repas et couchages</h2>
        <div class="formulaire grille">
          <div class="champ"><label for="lg-repas">Repas proposés</label><textarea id="lg-repas" name="repas" rows="6" placeholder="Vendredi soir&#10;Samedi midi&#10;Samedi soir&#10;Dimanche midi">${esc(repas.join('\n'))}</textarea><small>Un par ligne. Chaque inscrit coche ceux qu'il prend.</small></div>
          <div class="champ"><label for="lg-couchages">Couchages proposés</label><textarea id="lg-couchages" name="couchages" rows="6">${esc(lignesCouchage)}</textarea><small>Un par ligne. Pour limiter les places, ajoutez « | nombre » : « Dortoir | 20 ». Un couchage plein n'est plus proposé.</small></div>
        </div>
      </section>
      <section class="carte"><h2>Montage et rangement</h2>
        <div class="formulaire grille">
          <div class="champ"><label for="lr-montage">Montage (avant le jeu)</label><textarea id="lr-montage" name="montage" rows="3" placeholder="Vendredi à partir de 10 h : décors, tentes, éclairage">${esc(R.montage || '')}</textarea></div>
          <div class="champ"><label for="lr-rangement">Rangement (après le jeu)</label><textarea id="lr-rangement" name="rangement" rows="3" placeholder="Dimanche de 14 h à 17 h">${esc(R.rangement || '')}</textarea></div>
        </div>
      </section>
      <div class="actions"><button class="bouton" type="submit">Enregistrer les réglages</button></div>
    </form>`;
    const f = document.getElementById('form-reglages-logistique');
    f.onsubmit = (e) => {
      e.preventDefault();
      const lignes = (t) => [...new Set(t.split('\n').map((x) => x.trim()).filter(Boolean))];
      const capacites = {};
      const couchages = [...new Set(lignes(f.couchages.value).map((ligne) => {
        const [nom, nb] = ligne.split('|').map((x) => x.trim());
        if (nom && Number(nb) > 0) capacites[nom] = Math.min(9999, Math.round(Number(nb)));
        return nom;
      }).filter(Boolean))];
      const t = (n) => f.elements[n].value.trim() || null;
      const reglages = {
        ...R,
        questions: Object.fromEntries(QUESTIONS.map(([k]) => [k, f.elements[`q-${k}`].checked])),
        adresse: t('adresse'), accueil: t('accueil'), acces: t('acces'), a_apporter: t('a_apporter'),
        date_limite: t('date_limite'), verrou: f.verrou.checked, capacites, montage: t('montage'), rangement: t('rangement'),
      };
      action(e.submitter, async () => {
        const d = { repas: lignes(f.repas.value), couchages };
        await api.saveEvent(d);
        ctx.majGn(d);
        await api.saveLogistiqueReglages(reglages);
        await vueLogistiqueOrga('reglages');
      }, 'Réglages enregistrés.');
    };
  }

  // #logistique (orgas : vue d'ensemble), #logistique/<onglet>, #logistique/moi (page des inscrits)
  async function vueLogistique(param) {
    if (estMj() && param !== 'moi') return vueLogistiqueOrga(param || '');
    return vueVenir(param);
  }

  return { vueLogistique, texteLogistique };
}
