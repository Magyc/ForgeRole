// Formulaires (module « formulaires ») : les orgas posent les mêmes questions à beaucoup de joueurs ou de PNJ,
// chacun répond dans son espace, les orgas lisent la synthèse, relancent ceux qui manquent et exportent les réponses.
import { esc, action, toast, texteEnParagraphes, fmtDateCourte, fmtDateHeure, nomComplet, telechargerCsv, formulaireOuvert } from './ui.js?v=117';
import { champCibleHtml, brancherCible, lireCible, cibleHtml } from './groupes.js?v=117';

export const VERSION = '?v=117'; // vérifiée par espace.js au chargement

const TYPES = {
  texte: 'Réponse courte', long: 'Paragraphe', choix: 'Choix unique', multiple: 'Cases à cocher (plusieurs choix)', liste: 'Liste déroulante',
  echelle: 'Échelle (note)', nombre: 'Nombre', date: 'Date', section: 'Titre de partie (sans question)',
};
const AVEC_CHOIX = ['choix', 'multiple', 'liste'];
const AVEC_AUTRE = ['choix', 'multiple'];
const POUR = { joueurs: 'Les joueurs', pnj: 'Les PNJ', tous: 'Les joueurs et les PNJ' };
const STATUTS = { brouillon: ['Brouillon', 'badge-brouillon'], ouvert: ['Ouvert', 'badge-valide'], clos: ['Fermé', 'badge-vide'] };
const MIN_ANONYME = 3; // la base ne montre pas les réponses anonymes avant ce nombre

const nouvelId = () => `q${Math.random().toString(36).slice(2, 10)}`;
const pluriel = (n, un, des = `${un}s`) => `${n} ${n > 1 ? des : un}`;
const dateTexte = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') ? d.split('-').reverse().join('/') : d);

// ctx : { api, vue, moi, estMj, aDroit, mod, gn, ongletsHtml, brancherOnglets }
export function creerFormulaires(ctx) {
  const { api, vue, aDroit, mod, gn, ongletsHtml, brancherOnglets } = ctx;
  const groupesDuGn = () => (mod('groupes') ? api.listGroupes().catch(() => []) : Promise.resolve([]));

  const badgeStatut = (f) => {
    const [libelle, classe] = f.statut === 'ouvert' && !formulaireOuvert(f) ? ['Date limite passée', 'badge-vide'] : STATUTS[f.statut];
    return `<span class="badge ${classe}">${libelle}</span>`;
  };
  const badgeAnonyme = (f) => (f.anonyme ? ' <span class="badge badge-soumis">Anonyme</span>' : '');
  const echeanceTexte = (f) => (f.echeance ? `${formulaireOuvert(f) || f.statut === 'brouillon' ? 'à remplir avant le' : 'date limite :'} ${esc(fmtDateCourte(f.echeance))}` : '');

  // ===================================================================
  //  Les questions, telles que le joueur les remplit (page du joueur et aperçu des orgas)
  // ===================================================================
  function questionsHtml(questions, valeurs = {}) {
    return questions.map((q) => {
      const id = `fr-${q.id}`;
      const nom = `r:${q.id}`;
      const v = valeurs[q.id];
      const aide = q.aide ? `<small id="${id}-aide">${esc(q.aide)}</small>` : '';
      const req = q.obligatoire ? ' required' : '';
      const etoile = q.obligatoire ? ' <span class="requis">*</span>' : '';
      if (q.type === 'section') return `<div class="fr-section"><h2>${esc(q.libelle)}</h2>${q.aide ? `<p class="aide">${esc(q.aide)}</p>` : ''}</div>`;
      if (q.type === 'choix' || q.type === 'multiple' || q.type === 'echelle') {
        const multiple = q.type === 'multiple';
        const options = q.type === 'echelle' ? Array.from({ length: q.max || 5 }, (_, i) => String(i + 1)) : q.options || [];
        const choisis = [].concat(v ?? []).map(String);
        const autre = q.autre && AVEC_AUTRE.includes(q.type) ? choisis.filter((x) => !options.includes(x)) : null;
        const bouton = (val, texte, coche, plus = '') => `<label class="case"><input type="${multiple ? 'checkbox' : 'radio'}" name="${nom}" value="${esc(val)}"${coche ? ' checked' : ''}${plus}${multiple ? '' : req}> ${esc(texte)}</label>`;
        return `<fieldset class="champ fr-question" data-q="${q.id}"${q.obligatoire ? ' data-obligatoire' : ''}>
          <legend>${esc(q.libelle)}${etoile}</legend>${aide}
          <div class="cases ${q.type === 'echelle' ? 'fr-echelle' : 'cases-colonne'}">
            ${options.map((o) => bouton(o, o, choisis.includes(o))).join('')}
            ${autre ? `<div class="fr-autre">${bouton('', 'Autre :', autre.length > 0, ' data-autre')}<input type="text" data-autre-texte maxlength="300" aria-label="Autre réponse : ${esc(q.libelle)}" value="${esc(autre.join(', '))}"></div>` : ''}
          </div>
          ${q.type === 'echelle' && (q.min_texte || q.max_texte) ? `<small>${[q.min_texte && `1 = ${esc(q.min_texte)}`, q.max_texte && `${q.max || 5} = ${esc(q.max_texte)}`].filter(Boolean).join(' · ')}</small>` : ''}
          ${q.obligatoire || multiple ? '' : '<button type="button" class="lien fr-effacer" data-effacer>Effacer ma réponse</button>'}
        </fieldset>`;
      }
      const attr = `id="${id}" name="${nom}"${req}${q.aide ? ` aria-describedby="${id}-aide"` : ''}`;
      const champ = {
        long: () => `<textarea ${attr} rows="4" maxlength="5000">${esc(v ?? '')}</textarea>`,
        liste: () => `<select ${attr}><option value="">Choisir…</option>${(q.options || []).map((o) => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`,
        nombre: () => `<input ${attr} type="number" step="any" value="${esc(v ?? '')}">`,
        date: () => `<input ${attr} type="date" value="${esc(v ?? '')}">`,
      }[q.type] || (() => `<input ${attr} maxlength="500" value="${esc(v ?? '')}">`);
      return `<div class="champ fr-question"><label for="${id}">${esc(q.libelle)}${etoile}</label>${aide}${champ()}</div>`;
    }).join('');
  }

  // « Autre » : écrire coche la case ; « Effacer ma réponse » décoche les boutons ronds
  function brancherQuestions(form) {
    form.querySelectorAll('.fr-autre').forEach((bloc) => {
      const coche = bloc.querySelector('[data-autre]');
      const texte = bloc.querySelector('[data-autre-texte]');
      texte.addEventListener('input', () => { if (texte.value.trim()) coche.checked = true; });
      coche.addEventListener('change', () => { if (coche.checked) texte.focus(); });
    });
    form.querySelectorAll('[data-effacer]').forEach((b) => {
      b.onclick = () => {
        b.closest('fieldset').querySelectorAll('input').forEach((i) => {
          if (i.type === 'radio') i.checked = false; else i.value = '';
          i.dispatchEvent(new Event('change', { bubbles: true }));
        });
      };
    });
  }

  function lireReponses(form, questions) {
    const r = {};
    questions.forEach((q) => {
      if (q.type === 'section') return;
      const bloc = form.querySelector(`fieldset[data-q="${q.id}"]`);
      if (!bloc) { r[q.id] = form.elements[`r:${q.id}`].value.trim() || null; return; }
      const choisis = [...bloc.querySelectorAll('input:checked')].map((i) => {
        if (!('autre' in i.dataset)) return i.value;
        const texte = bloc.querySelector('[data-autre-texte]').value.trim();
        if (!texte) throw new Error(`Précisez votre réponse « Autre » à la question « ${q.libelle} ».`);
        return texte;
      });
      if (q.obligatoire && !choisis.length) {
        bloc.scrollIntoView({ block: 'center' });
        throw new Error(`Répondez à la question « ${q.libelle} ».`);
      }
      r[q.id] = q.type === 'multiple' ? choisis : choisis[0] ?? null;
    });
    return r;
  }

  // ===================================================================
  //  Joueurs et PNJ
  // ===================================================================
  async function vueMesFormulaires(id) {
    const [formulaires, reponses] = await Promise.all([api.listFormulaires(), api.mesReponsesFormulaires()]);
    const reponseDe = new Map(reponses.map((r) => [r.formulaire_id, r]));
    if (id) {
      const f = formulaires.find((x) => x.id === id);
      if (f) { pageReponse(f, reponseDe.get(f.id)); return; }
      vue.innerHTML = '<p><a href="#mes-formulaires">← Tous les formulaires</a></p><p class="vide">Ce formulaire n\'existe plus, ou ne vous est pas adressé.</p>';
      return;
    }
    const carte = (f) => {
      const r = reponseDe.get(f.id);
      const ouvert = formulaireOuvert(f);
      return `<section class="carte fr-carte">
        <div class="document-entete"><h2>${esc(f.titre)}</h2>
          <span>${r ? '<span class="badge badge-valide">Répondu ✔</span>' : ouvert ? '<span class="badge badge-soumis">À remplir</span>' : '<span class="badge badge-vide">Fermé</span>'}${badgeAnonyme(f)}</span></div>
        <p class="aide">${[pluriel(f.questions.filter((q) => q.type !== 'section').length, 'question'), echeanceTexte(f), r?.maj_le && `répondu le ${esc(fmtDateCourte(r.maj_le))}`].filter(Boolean).join(' · ')}</p>
        ${ouvert || r ? `<a class="bouton bouton-petit${r ? ' bouton-secondaire' : ''}" href="#mes-formulaires/${esc(f.id)}">${!r ? 'Répondre' : ouvert ? 'Relire ou modifier' : 'Relire mes réponses'}</a>` : ''}
      </section>`;
    };
    const aFaire = formulaires.filter((f) => formulaireOuvert(f) && !reponseDe.has(f.id));
    const autres = formulaires.filter((f) => !aFaire.includes(f));
    vue.innerHTML = `
      <h1>Formulaires</h1>
      <p class="aide">Les questions que l'équipe orga vous pose. Vous pouvez corriger vos réponses tant que le formulaire est ouvert.</p>
      ${aFaire.map(carte).join('') || '<p class="vide">Rien à remplir pour l\'instant.</p>'}
      ${autres.length ? `<h2>Déjà répondus ou fermés</h2>${autres.map(carte).join('')}` : ''}`;
  }

  function pageReponse(f, reponse) {
    const ouvert = formulaireOuvert(f);
    vue.innerHTML = `
      <p><a href="#mes-formulaires">← Tous les formulaires</a></p>
      <h1>${esc(f.titre)}</h1>
      ${f.intro ? `<div class="texte">${texteEnParagraphes(f.intro)}</div>` : ''}
      <p class="aide">${f.anonyme ? 'Formulaire <strong>anonyme</strong> : l\'orga lit les réponses sans savoir de qui elles viennent. Évitez d\'écrire votre nom ou celui de votre personnage.'
    : 'L\'orga lit vos réponses avec votre nom.'} Elles sont effacées 3 mois après le jeu.${f.echeance ? ` ${ouvert ? 'À remplir avant le' : 'Date limite :'} ${esc(fmtDateCourte(f.echeance))}${ouvert ? ' inclus' : ''}.` : ''}</p>
      ${ouvert ? '' : '<div class="encart encart-attention">Ce formulaire est fermé : vos réponses ne peuvent plus changer. Écrivez à l\'orga si besoin.</div>'}
      <form id="form-reponse" class="formulaire carte">
        <fieldset class="sans-cadre formulaire"${ouvert ? '' : ' disabled'}>
          ${questionsHtml(f.questions, reponse?.reponses)}
          ${ouvert ? `<div class="actions"><button class="bouton" type="submit">${reponse ? 'Enregistrer mes modifications' : 'Envoyer mes réponses'}</button></div>` : ''}
        </fieldset>
      </form>`;
    const form = document.getElementById('form-reponse');
    brancherQuestions(form);
    form.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, async () => {
        await api.repondreFormulaire(f.id, lireReponses(form, f.questions));
        location.hash = 'mes-formulaires';
      }, 'Merci, vos réponses sont enregistrées.');
    };
  }

  // ===================================================================
  //  Orgas : liste, écriture, réponses
  // ===================================================================
  async function vueFormulaires(param = '') {
    if (!aDroit('formulaires')) { vue.innerHTML = '<p class="vide">Réservé aux ORGA+ et aux ORGA chargés des formulaires.</p>'; return; }
    const [formulaires, compteurs, groupes] = await Promise.all([api.listFormulaires(), api.compteursFormulaires(), groupesDuGn()]);
    const compteurDe = (f) => compteurs.find((c) => c.id === f.id) || { concernes: 0, reponses: 0 };
    if (param === 'nouveau') { pageEdition(null, groupes, 0); return; }
    const aModifier = param.startsWith('modifier-') && formulaires.find((f) => f.id === param.slice(9));
    if (aModifier) { pageEdition(aModifier, groupes, compteurDe(aModifier).reponses); return; }
    const ouvert = formulaires.find((f) => f.id === param);
    if (ouvert) { await pageResultats(ouvert, groupes, compteurDe(ouvert)); return; }

    const ordre = { ouvert: 0, brouillon: 1, clos: 2 };
    const liste = [...formulaires].sort((a, b) => ordre[a.statut] - ordre[b.statut] || b.created_at.localeCompare(a.created_at));
    vue.innerHTML = `
      <h1>Formulaires</h1>
      <p class="aide">Posez les mêmes questions à tous les joueurs, aux PNJ ou à certains groupes. Chacun répond dans son espace ; vous lisez la synthèse, relancez ceux qui manquent et exportez le tout dans un tableur.</p>
      <p><a class="bouton" href="#formulaires/nouveau">Créer un formulaire</a></p>
      ${liste.map((f) => {
    const c = compteurDe(f);
    const pc = c.concernes ? Math.round((c.reponses / c.concernes) * 100) : 0;
    return `<section class="carte fr-carte" data-id="${esc(f.id)}">
          <div class="document-entete"><h2><a href="#formulaires/${esc(f.id)}">${esc(f.titre)}</a></h2><span>${badgeStatut(f)}${badgeAnonyme(f)}</span></div>
          <p class="aide">${[pourTexte(f), pluriel(f.questions.filter((q) => q.type !== 'section').length, 'question'), echeanceTexte(f)].filter(Boolean).join(' · ')} ${cibleHtml(f, groupes)}</p>
          ${f.statut === 'brouillon' ? '' : `<p>${pluriel(c.reponses, 'réponse')} sur ${pluriel(c.concernes, 'personne')} (${pc} %)</p><span class="jauge-barre fr-jauge" aria-hidden="true"><span style="width:${pc}%"></span></span>`}
          <div class="actions-champ">
            <a class="bouton bouton-petit${f.statut === 'brouillon' ? ' bouton-secondaire' : ''}" href="#formulaires/${esc(f.id)}">${f.statut === 'brouillon' ? 'Aperçu et publication' : 'Voir les réponses'}</a>
            <span class="fr-liens"><a href="#formulaires/modifier-${esc(f.id)}">Modifier</a>
              <button type="button" class="lien" data-dupliquer>Dupliquer</button>
              <button type="button" class="lien lien-danger" data-supprimer>Supprimer</button></span>
          </div>
        </section>`;
  }).join('') || '<p class="vide">Aucun formulaire pour l\'instant.</p>'}`;
    vue.querySelectorAll('.fr-carte').forEach((el) => {
      const f = formulaires.find((x) => x.id === el.dataset.id);
      el.querySelector('[data-dupliquer]').onclick = (e) => action(e.target, async () => {
        const copie = await api.saveFormulaire({ titre: `${f.titre.slice(0, 140)} (copie)`, intro: f.intro, pour: f.pour, cible_groupes: f.cible_groupes, anonyme: f.anonyme, echeance: null, questions: f.questions });
        location.hash = `formulaires/modifier-${copie.id}`;
      }, 'Formulaire copié, sans les réponses.');
      el.querySelector('[data-supprimer]').onclick = (e) => {
        const n = compteurDe(f).reponses;
        if (!confirm(`Supprimer le formulaire « ${f.titre} » ?${n ? ` Ses ${pluriel(n, 'réponse')} seront effacées pour de bon.` : ''}`)) return;
        action(e.target, async () => { await api.deleteFormulaire(f.id); await vueFormulaires(); }, 'Formulaire supprimé.');
      };
    });
  }
  const pourTexte = (f) => (f.cible_groupes ? { joueurs: 'Joueurs', pnj: 'PNJ', tous: 'Joueurs et PNJ' }[f.pour] : { joueurs: 'Tous les joueurs', pnj: 'Tous les PNJ', tous: 'Tous les joueurs et PNJ' }[f.pour]);

  // ----- Écrire le formulaire -----
  function pageEdition(f, groupes, nbReponses) {
    let questions = f ? f.questions.map((q) => ({ ...q })) : [{ id: nouvelId(), type: 'choix', libelle: '', options: [] }];
    const anciennes = new Set(nbReponses ? questions.map((q) => q.id) : []); // questions auxquelles on a peut-être déjà répondu
    const opts = (liste, sel) => Object.entries(liste).map(([k, t]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${esc(t)}</option>`).join('');
    const questionHtml = (q, i) => {
      const id = `fq-${q.id}`;
      const section = q.type === 'section';
      return `<div class="ligne-champ carte" data-i="${i}">
        <div class="formulaire grille">
          <div class="champ"><label for="${id}-l">${section ? 'Titre de la partie' : `Question ${questions.slice(0, i + 1).filter((x) => x.type !== 'section').length}`}</label><input id="${id}-l" data-k="libelle" maxlength="300" value="${esc(q.libelle)}" required></div>
          <div class="champ"><label for="${id}-t">Type de réponse</label><select id="${id}-t" data-k="type"${anciennes.has(q.id) ? ' disabled title="Des joueurs ont déjà répondu : le type ne change plus"' : ''}>${opts(TYPES, q.type)}</select></div>
          ${AVEC_CHOIX.includes(q.type) ? `<div class="champ pleine"><label for="${id}-o">Choix proposés, un par ligne</label><textarea id="${id}-o" data-k="options" rows="${Math.min(10, Math.max(3, (q.options || []).length + 1))}" required placeholder="Oui&#10;Non&#10;Je ne sais pas encore">${esc((q.options || []).join('\n'))}</textarea></div>` : ''}
          ${q.type === 'echelle' ? `<div class="champ"><label for="${id}-m">Note de 1 à</label><select id="${id}-m" data-k="max">${[3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<option${n === (q.max || 5) ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
            <div class="champ"><label for="${id}-mi">Sens de la note la plus basse <small>(facultatif)</small></label><input id="${id}-mi" data-k="min_texte" maxlength="60" value="${esc(q.min_texte || '')}" placeholder="Pas du tout"></div>
            <div class="champ"><label for="${id}-ma">Sens de la note la plus haute <small>(facultatif)</small></label><input id="${id}-ma" data-k="max_texte" maxlength="60" value="${esc(q.max_texte || '')}" placeholder="Énormément"></div>` : ''}
          <div class="champ pleine"><label for="${id}-a">Précision affichée dessous <small>(facultatif)</small></label><input id="${id}-a" data-k="aide" maxlength="500" value="${esc(q.aide || '')}"></div>
        </div>
        <div class="actions-champ">
          <span class="cases">${section ? '' : `<label class="case"><input type="checkbox" data-k="obligatoire"${q.obligatoire ? ' checked' : ''}> Obligatoire</label>`}
            ${AVEC_AUTRE.includes(q.type) ? `<label class="case"><input type="checkbox" data-k="autre"${q.autre ? ' checked' : ''}> Proposer « Autre » (réponse libre)</label>` : ''}</span>
          <span>
            <button type="button" class="lien" data-monter ${i === 0 ? 'disabled' : ''} title="Monter" aria-label="Monter la question">↑</button>
            <button type="button" class="lien" data-descendre ${i === questions.length - 1 ? 'disabled' : ''} title="Descendre" aria-label="Descendre la question">↓</button>
            <button type="button" class="lien" data-copier>Dupliquer</button>
            <button type="button" class="lien lien-danger" data-retirer>Retirer</button>
          </span>
        </div>
      </div>`;
    };
    const brouillon = !f || f.statut === 'brouillon';
    vue.innerHTML = `
      <p><a href="#formulaires${f ? `/${esc(f.id)}` : ''}">← ${f ? 'Retour au formulaire' : 'Tous les formulaires'}</a></p>
      <h1>${f ? 'Modifier le formulaire' : 'Nouveau formulaire'}</h1>
      ${nbReponses ? `<div class="encart encart-attention">${pluriel(nbReponses, 'personne a', 'personnes ont')} déjà répondu. Corriger un texte ou ajouter une question est sans risque ; retirer une question ou un choix fausse la lecture des réponses déjà données.</div>` : ''}
      <form id="form-formulaire" class="formulaire">
        <div class="formulaire carte">
          <div class="champ"><label for="fo-titre">Titre</label><input id="fo-titre" name="titre" maxlength="150" required value="${esc(f?.titre || '')}" placeholder="Ex. : Vos envies de jeu, Choix des ateliers du samedi"></div>
          <div class="champ"><label for="fo-intro">Présentation <small>(facultatif)</small></label><textarea data-md id="fo-intro" name="intro" rows="3" maxlength="5000" placeholder="Pourquoi vous posez ces questions, ce que vous ferez des réponses.">${esc(f?.intro || '')}</textarea></div>
          <div class="grille-2">
            <div class="champ"><label for="fo-pour">Qui répond ?</label><select id="fo-pour" name="pour">${opts(mod('pnj') || (f && f.pour !== 'joueurs') ? POUR : { joueurs: POUR.joueurs }, f?.pour || 'joueurs')}</select></div>
            <div class="champ"><label for="fo-echeance">Date limite <small>(facultatif)</small></label><input id="fo-echeance" name="echeance" type="date" value="${esc(f?.echeance || '')}"><small>Ce jour-là compris. Ensuite, le formulaire se ferme tout seul.</small></div>
          </div>
          ${champCibleHtml(groupes, 'fo', f?.cible_groupes)}
          <label class="case"><input type="checkbox" name="anonyme"${f?.anonyme ? ' checked' : ''}${f?.anonyme && f.ouvert_le ? ' disabled' : ''}> Réponses anonymes</label>
          <p class="aide">Anonyme : vous lisez les réponses sans les noms, à partir de ${MIN_ANONYME} réponses, et vous ne voyez pas qui a répondu. ${f?.anonyme && f.ouvert_le ? 'Ce formulaire a été ouvert ainsi : il le reste.' : 'Une fois le formulaire ouvert, ce choix ne peut plus être retiré.'}</p>
        </div>
        <p class="aide">Santé, allergies, régime et contacts d'urgence sont déjà dans le profil de chaque inscrit : inutile de les redemander ici.</p>
        <div id="fo-questions" class="fr-edition"></div>
        <div class="actions fr-ajouter">
          <button type="button" class="bouton bouton-secondaire" data-ajouter="choix">+ Ajouter une question</button>
          <button type="button" class="bouton bouton-secondaire" data-ajouter="section">+ Ajouter un titre de partie</button>
        </div>
        <div class="actions">
          <button class="bouton${brouillon ? ' bouton-secondaire' : ''}" type="submit">${brouillon ? 'Enregistrer le brouillon' : 'Enregistrer'}</button>
          ${brouillon ? '<button class="bouton" type="submit" data-publier>Enregistrer et publier…</button>' : ''}
        </div>
      </form>`;
    const form = document.getElementById('form-formulaire');
    const zone = document.getElementById('fo-questions');
    const lire = () => zone.querySelectorAll('.ligne-champ').forEach((el) => {
      const q = questions[el.dataset.i];
      el.querySelectorAll('[data-k]').forEach((x) => {
        const { k } = x.dataset;
        q[k] = x.type === 'checkbox' ? x.checked : k === 'options' ? [...new Set(x.value.split('\n').map((o) => o.trim()).filter(Boolean))] : k === 'max' ? Number(x.value) : x.value.trim();
      });
    });
    const dessiner = (viser) => {
      zone.innerHTML = questions.map(questionHtml).join('') || '<p class="vide">Aucune question.</p>';
      zone.querySelectorAll('.ligne-champ').forEach((el) => {
        const i = Number(el.dataset.i);
        const changer = (fn) => () => { lire(); fn(); };
        const deplacer = (de, vers) => { const [q] = questions.splice(de, 1); questions.splice(vers, 0, q); dessiner(q.id); };
        el.querySelector('[data-k=type]').onchange = changer(() => dessiner());
        el.querySelector('[data-monter]').onclick = changer(() => deplacer(i, i - 1));
        el.querySelector('[data-descendre]').onclick = changer(() => deplacer(i, i + 1));
        el.querySelector('[data-copier]').onclick = changer(() => { const q = { ...questions[i], id: nouvelId() }; questions.splice(i + 1, 0, q); dessiner(q.id); });
        el.querySelector('[data-retirer]').onclick = () => {
          lire();
          if (anciennes.has(questions[i].id) && questions[i].type !== 'section' && !confirm('Des joueurs ont peut-être déjà répondu à cette question. La retirer ? Leurs réponses à cette question ne seront plus affichées.')) return;
          questions = questions.filter((_, j) => j !== i);
          dessiner();
        };
      });
      if (viser) document.getElementById(`fq-${viser}-l`)?.focus();
    };
    dessiner();
    brancherCible(form, 'fo');
    form.querySelectorAll('[data-ajouter]').forEach((b) => {
      b.onclick = () => {
        lire();
        if (questions.length >= 60) { toast('60 questions au plus par formulaire.', 'erreur'); return; }
        const q = { id: nouvelId(), type: b.dataset.ajouter, libelle: '', options: [] };
        questions.push(q);
        dessiner(q.id);
      };
    });
    form.onsubmit = (e) => {
      e.preventDefault();
      const publier = 'publier' in (e.submitter?.dataset || {});
      action(e.submitter, async () => {
        lire();
        if (!questions.some((q) => q.type !== 'section')) throw new Error('Ajoutez au moins une question.');
        const cible = lireCible(form, 'fo');
        if (cible && !cible.length) throw new Error('Cochez au moins un groupe, ou choisissez « Tout le GN ».');
        const enregistre = await api.saveFormulaire({
          id: f?.id, titre: form.titre.value.trim(), intro: form.intro.value.trim() || null, pour: form.pour.value, cible_groupes: cible,
          anonyme: form.anonyme.checked, echeance: form.echeance.value || null, questions: questions.map(nettoyer),
        });
        if (publier) aPublier = enregistre.id;
        location.hash = `formulaires/${enregistre.id}`;
      }, publier ? undefined : brouillon ? 'Brouillon enregistré.' : 'Formulaire enregistré.');
    };
  }
  // ne garde que ce qui sert au type choisi
  const nettoyer = (q) => ({
    id: q.id, type: q.type, libelle: q.libelle, ...(q.aide ? { aide: q.aide } : {}), ...(q.obligatoire && q.type !== 'section' ? { obligatoire: true } : {}),
    ...(AVEC_CHOIX.includes(q.type) ? { options: q.options || [] } : {}), ...(AVEC_AUTRE.includes(q.type) && q.autre ? { autre: true } : {}),
    ...(q.type === 'echelle' ? { max: q.max || 5, ...(q.min_texte ? { min_texte: q.min_texte } : {}), ...(q.max_texte ? { max_texte: q.max_texte } : {}) } : {}),
  });
  let aPublier = null; // « Enregistrer et publier » : ouvre la fenêtre une fois sur la page du formulaire

  // Fenêtre de publication : prévenir ou non
  function demanderPublication(f, concernes) {
    const d = document.createElement('dialog');
    d.className = 'dialogue';
    d.innerHTML = `<form method="dialog" class="formulaire">
      <h2>${f.ouvert_le ? 'Rouvrir' : 'Publier'} le formulaire</h2>
      <p>« ${esc(f.titre)} » s'affichera dans l'espace de <strong>${pluriel(concernes, 'personne')}</strong>.${concernes ? '' : ' Personne ne correspond pour l\'instant ; les prochains inscrits le verront.'}</p>
      ${mod('formulaires') ? '' : '<div class="encart encart-attention">Le module « Formulaires » est désactivé : personne ne verra ce formulaire. Un ORGA+ l\'active dans <strong>Infos du GN, onglet Modules</strong>.</div>'}
      <label class="case"><input type="checkbox" name="prevenir"${f.ouvert_le || !mod('formulaires') ? '' : ' checked'}${mod('formulaires') ? '' : ' disabled'}> Prévenir par e-mail ceux qui n'ont pas répondu (et par le bot Discord s'il est branché)</label>
      <div class="actions"><button type="button" class="bouton bouton-secondaire" data-annuler>Annuler</button><button class="bouton" value="ok">${f.ouvert_le ? 'Rouvrir' : 'Publier'}</button></div>
    </form>`;
    document.body.appendChild(d);
    const form = d.querySelector('form');
    d.querySelector('[data-annuler]').onclick = () => d.close();
    d.onclose = () => d.remove();
    form.onsubmit = (e) => {
      e.preventDefault();
      action(e.submitter, async () => {
        const n = await api.publierFormulaire(f.id, form.prevenir.checked);
        const prevenir = form.prevenir.checked;
        d.close();
        await vueFormulaires(f.id);
        toast(prevenir ? `Formulaire ouvert, ${pluriel(n, 'e-mail')} en route.` : 'Formulaire ouvert.');
      });
    };
    d.showModal();
  }

  // ----- Réponses -----
  const nomDe = (r) => nomComplet(r) || 'Sans nom';
  const texteReponse = (q, v) => (v == null ? '' : Array.isArray(v) ? v.join(', ') : q.type === 'date' ? dateTexte(v) : String(v));
  const nombre = (v) => Number(String(v).replace(',', '.'));
  const fr = (n) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 });

  function syntheseHtml(q, reponses, anonyme) {
    const avec = reponses.map((r) => [r, r.reponses[q.id]]).filter(([, v]) => v != null);
    const entete = `<h2>${esc(q.libelle)}</h2><p class="aide">${pluriel(avec.length, 'réponse')}${avec.length < reponses.length ? ` · ${reponses.length - avec.length} sans réponse` : ''}</p>`;
    if (!avec.length) return `<section class="carte">${entete}</section>`;
    const auteur = (r) => (anonyme ? '' : `<small class="aide">${esc(nomDe(r))}</small>`);
    let corps;
    if (AVEC_CHOIX.includes(q.type) || q.type === 'echelle') {
      const options = q.type === 'echelle' ? Array.from({ length: q.max || 5 }, (_, i) => String(i + 1)) : q.options || [];
      const lignes = options.map((o) => [o, avec.filter(([, v]) => [].concat(v).includes(o))]);
      const autres = avec.flatMap(([r, v]) => [].concat(v).filter((x) => !options.includes(x)).map((x) => [r, x]));
      if (autres.length) lignes.push(['Autre', autres]);
      corps = `${q.type === 'echelle' ? `<p>Moyenne : <strong>${fr(avec.reduce((t, [, v]) => t + Number(v), 0) / avec.length)} / ${q.max || 5}</strong></p>` : ''}
        <ul class="barres fr-barres">${lignes.map(([o, l]) => `<li><span class="barre-libelle">${esc(o)}</span><span class="barre"><span style="width:${(l.length / avec.length) * 100}%"></span></span><span class="barre-valeur">${l.length} <small>(${Math.round((l.length / avec.length) * 100)} %)</small></span></li>`).join('')}</ul>
        ${autres.length ? `<p><strong>Autres réponses</strong></p><ul class="fr-textes">${autres.map(([r, x]) => `<li>${esc(x)} ${auteur(r)}</li>`).join('')}</ul>` : ''}
        ${anonyme ? '' : `<details><summary>Qui a répondu quoi</summary><ul>${lignes.filter(([, l]) => l.length).map(([o, l]) => `<li><strong>${esc(o)}</strong> : ${l.map(([r]) => esc(nomDe(r))).join(', ')}</li>`).join('')}</ul></details>`}`;
    } else {
      const nb = q.type === 'nombre' ? avec.map(([, v]) => nombre(v)) : null;
      corps = `${nb ? `<p>Total : <strong>${fr(nb.reduce((a, b) => a + b, 0))}</strong> · moyenne ${fr(nb.reduce((a, b) => a + b, 0) / nb.length)} · de ${fr(Math.min(...nb))} à ${fr(Math.max(...nb))}</p>` : ''}
        <ul class="fr-textes">${avec.map(([r, v]) => `<li><span class="fr-texte">${esc(texteReponse(q, v))}</span> ${auteur(r)}</li>`).join('')}</ul>`;
    }
    return `<section class="carte">${entete}${corps}</section>`;
  }

  async function pageResultats(f, groupes, compteur) {
    const brouillon = f.statut === 'brouillon';
    const questions = f.questions.filter((q) => q.type !== 'section');
    const [reponses, suivi, relances] = brouillon ? [[], [], []] : await Promise.all([
      api.reponsesFormulaire(f.id), f.anonyme ? [] : api.suiviFormulaire(f.id), api.dernieresRelances().catch(() => []),
    ]);
    const relance = relances.find((r) => r.quoi === `formulaire:${f.id}`);
    const manquants = suivi.filter((p) => !p.repondu_le);
    const nbManquants = Math.max(0, compteur.concernes - compteur.reponses);
    const ouvert = formulaireOuvert(f);
    const onglets = brouillon ? [] : [['synthese', 'Synthèse'], ['reponses', 'Réponses'], ...(f.anonyme ? [] : [['suivi', `Qui a répondu (${suivi.length - manquants.length}/${suivi.length})`]])];
    const attente = f.anonyme && compteur.reponses < MIN_ANONYME
      ? `Pour protéger l'anonymat, les réponses s'affichent à partir de ${MIN_ANONYME}. Il y en a ${compteur.reponses} pour l'instant.` : 'Pas encore de réponse.';
    const personne = (p) => `<a href="#joueur/${esc(p.user_id)}">${esc(nomDe(p))}</a>${p.role === 'pnj' ? ' <span class="badge badge-pnj">PNJ</span>' : ''}${p.perso ? ` <small class="aide">${esc(p.perso)}</small>` : ''}`;
    vue.innerHTML = `
      <p><a href="#formulaires">← Tous les formulaires</a></p>
      <div class="document-entete"><h1>${esc(f.titre)}</h1><span>${badgeStatut(f)}${badgeAnonyme(f)}</span></div>
      <p class="aide">${[pourTexte(f), `${pluriel(compteur.concernes, 'personne')}`, echeanceTexte(f)].filter(Boolean).join(' · ')} ${cibleHtml(f, groupes)}</p>
      ${mod('formulaires') ? '' : '<div class="encart encart-attention">Le module « Formulaires » est désactivé : les joueurs ne voient pas ce formulaire. Un ORGA+ l\'active dans <a href="#evenement/modules">Infos du GN, onglet Modules</a>.</div>'}
      ${brouillon ? '' : `<p><strong>${pluriel(compteur.reponses, 'réponse')}</strong> sur ${compteur.concernes}${relance ? ` <small class="aide">Dernière relance le ${esc(fmtDateHeure(relance.created_at))} (${pluriel(relance.nb, 'e-mail')})</small>` : ''}</p>`}
      <div class="barre-outils">
        ${f.statut === 'ouvert' ? '' : `<button type="button" class="bouton" id="fo-publier">${brouillon ? 'Publier…' : 'Rouvrir…'}</button>`}
        ${ouvert && nbManquants ? `<button type="button" class="bouton" id="fo-relancer">Relancer ceux qui n'ont pas répondu (${nbManquants})</button>` : ''}
        <a class="bouton bouton-secondaire" href="#formulaires/modifier-${esc(f.id)}">Modifier</a>
        ${reponses.length ? '<button type="button" class="bouton bouton-secondaire" id="fo-export">Exporter (tableur)</button>' : ''}
        ${f.statut === 'ouvert' ? '<button type="button" class="bouton bouton-secondaire" id="fo-fermer">Fermer le formulaire</button>' : ''}
      </div>
      ${brouillon ? `<h2>Aperçu</h2><p class="aide">Ce que verront les joueurs. Rien n'est enregistré ici.</p>
        <form class="formulaire carte" data-sans-alerte onsubmit="return false">${f.intro ? `<div class="texte">${texteEnParagraphes(f.intro)}</div>` : ''}${questionsHtml(f.questions)}</form>` : `
      ${ongletsHtml('formulaires', onglets)}
      <div data-panneau="synthese">${reponses.length ? f.questions.map((q) => (q.type === 'section' ? `<h2 class="fr-partie">${esc(q.libelle)}</h2>` : syntheseHtml(q, reponses, f.anonyme))).join('') : `<p class="vide">${attente}</p>`}</div>
      <div data-panneau="reponses">${reponses.length ? `<div class="tableau-conteneur"><table class="tableau fr-tableau">
        <thead><tr>${f.anonyme ? '' : '<th>Personne</th>'}${questions.map((q) => `<th>${esc(q.libelle)}</th>`).join('')}</tr></thead>
        <tbody>${reponses.map((r) => `<tr>${f.anonyme ? '' : `<td>${personne(r)}<br><small class="aide">${esc(fmtDateCourte(r.maj_le))}</small></td>`}${questions.map((q) => `<td class="fr-texte">${esc(texteReponse(q, r.reponses[q.id])) || '—'}</td>`).join('')}</tr>`).join('')}</tbody>
      </table></div>` : `<p class="vide">${attente}</p>`}</div>
      ${f.anonyme ? '' : `<div data-panneau="suivi"><div class="grille-2">
        <section class="carte"><h2>Pas encore répondu (${manquants.length})</h2>${manquants.length ? `<ul>${manquants.map((p) => `<li>${personne(p)}</li>`).join('')}</ul>` : '<p class="vide">Tout le monde a répondu.</p>'}</section>
        <section class="carte"><h2>Ont répondu (${suivi.length - manquants.length})</h2>${suivi.length > manquants.length ? `<ul>${suivi.filter((p) => p.repondu_le).map((p) => `<li>${personne(p)}</li>`).join('')}</ul>` : '<p class="vide">Personne pour l\'instant.</p>'}</section>
      </div></div>`}`}`;
    brancherOnglets();
    if (brouillon) brancherQuestions(vue.querySelector('form'));
    const clic = (id, fn) => { const b = document.getElementById(id); if (b) b.onclick = () => fn(b); };
    clic('fo-publier', () => demanderPublication(f, compteur.concernes));
    clic('fo-fermer', (b) => {
      if (!confirm('Fermer ce formulaire ? Les joueurs ne pourront plus répondre ni corriger leurs réponses. Vous pourrez le rouvrir.')) return;
      action(b, async () => { await api.saveFormulaire({ id: f.id, statut: 'clos' }); await vueFormulaires(f.id); }, 'Formulaire fermé.');
    });
    clic('fo-relancer', (b) => {
      if (!confirm(`Envoyer un rappel par e-mail aux ${pluriel(nbManquants, 'personne')} qui n'ont pas répondu ?\n\nUn seul rappel par jour.`)) return;
      action(b, async () => {
        const n = await api.relancerFormulaire(f.id);
        await vueFormulaires(f.id);
        toast(n ? `Rappel envoyé à ${pluriel(n, 'personne')}.` : 'Aucun e-mail envoyé (adresses de test ou manquantes).');
      });
    });
    clic('fo-export', () => telechargerCsv([
      [...(f.anonyme ? [] : ['Prénom', 'Nom', 'Rôle', 'Personnage', 'Répondu le']), ...questions.map((q) => q.libelle)],
      ...reponses.map((r) => [...(f.anonyme ? [] : [r.prenom, r.nom, r.role === 'pnj' ? 'PNJ' : 'Joueur', r.perso, fmtDateCourte(r.maj_le)]), ...questions.map((q) => texteReponse(q, r.reponses[q.id]))]),
    ], `formulaire-${f.titre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'reponses'}.csv`));
    if (aPublier === f.id && brouillon) demanderPublication(f, compteur.concernes);
    aPublier = null;
  }

  return { vueMesFormulaires, vueFormulaires };
}
