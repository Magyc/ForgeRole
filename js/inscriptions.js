// Inscriptions (lot O) : groupes d'amis invités par un lien, FAQ du GN, import d'une liste de joueurs.
// (« tablées » dans la base, pour ne pas confondre avec les groupes et factions en jeu)
import { esc, toast, action, texteEnParagraphes, fmtDateCourte, ROLES_GN, recrutePnj } from './ui.js?v=94';

// Jeton d'un lien (groupe d'amis ou invitation) : un identifiant, rien d'autre
export const estJeton = (t) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(t || '');

// Lien à envoyer aux amis : page publique du GN avec le jeton du groupe
export const lienGroupe = (slug, jeton) => new URL(`gn.html?g=${encodeURIComponent(slug)}&groupe=${encodeURIComponent(jeton)}`, location.href).href;

// FAQ rangée par rubrique, en questions dépliables (page publique et espace des inscrits)
export function faqHtml(liste) {
  const rubriques = [];
  liste.forEach((q) => {
    const r = (q.rubrique || '').trim();
    let bloc = rubriques.find((x) => x.nom === r);
    if (!bloc) rubriques.push(bloc = { nom: r, questions: [] });
    bloc.questions.push(q);
  });
  return rubriques.map((r) => `
    ${r.nom ? `<h3 class="faq-rubrique">${esc(r.nom)}</h3>` : ''}
    ${r.questions.map((q) => `<details class="faq-question"><summary>${esc(q.question)}</summary><div class="texte">${texteEnParagraphes(q.reponse) || '<p class="vide">Réponse à venir.</p>'}</div></details>`).join('')}`).join('');
}

const sansAccent = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// ---------------------------------------------------------------------
//  Lecture d'un tableur : CSV / TSV (ou copier-coller), ou Excel .xlsx
// ---------------------------------------------------------------------
export function lireCsv(texte) {
  texte = String(texte || '').replace(/^\ufeff/, '');
  const premiere = texte.split(/\r?\n/)[0] || '';
  const sep = ['\t', ';', ','].sort((a, b) => premiere.split(b).length - premiere.split(a).length)[0];
  const lignes = [];
  let ligne = [], champ = '', guillemets = false;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (guillemets) {
      if (c === '"' && texte[i + 1] === '"') { champ += '"'; i++; } else if (c === '"') guillemets = false; else champ += c;
    } else if (c === '"' && champ === '') guillemets = true;
    else if (c === sep) { ligne.push(champ); champ = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && texte[i + 1] === '\n') i++;
      ligne.push(champ); champ = '';
      if (ligne.some((x) => x.trim())) lignes.push(ligne);
      ligne = [];
    } else champ += c;
  }
  ligne.push(champ);
  if (ligne.some((x) => x.trim())) lignes.push(ligne);
  return lignes.map((l) => l.map((x) => x.trim()));
}

// .xlsx = un zip de fichiers XML : on lit la première feuille (textes partagés compris)
export async function lireXlsx(tampon) {
  const o = new Uint8Array(tampon);
  const dv = new DataView(tampon);
  let fin = -1;
  for (let i = o.length - 22; i >= Math.max(0, o.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { fin = i; break; }
  if (fin < 0) throw new Error('Fichier Excel illisible (il doit être au format .xlsx).');
  const fichiers = {};
  let p = dv.getUint32(fin + 16, true);
  for (let n = dv.getUint16(fin + 10, true); n > 0; n--) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const methode = dv.getUint16(p + 10, true);
    const taille = dv.getUint32(p + 20, true);
    const lNom = dv.getUint16(p + 28, true), lExtra = dv.getUint16(p + 30, true), lCom = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const nom = new TextDecoder().decode(o.subarray(p + 46, p + 46 + lNom));
    fichiers[nom] = { methode, taille, local };
    p += 46 + lNom + lExtra + lCom;
  }
  const lire = async (nom) => {
    const f = fichiers[nom];
    if (!f) return null;
    const debut = f.local + 30 + dv.getUint16(f.local + 26, true) + dv.getUint16(f.local + 28, true);
    const brut = o.subarray(debut, debut + f.taille);
    if (f.methode === 0) return new TextDecoder().decode(brut);
    if (typeof DecompressionStream === 'undefined') throw new Error('Votre navigateur ne sait pas lire les fichiers Excel : enregistrez la feuille en CSV, ou copiez-collez les cellules.');
    const flux = new Blob([brut]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(flux).text();
  };
  const xml = (t) => new DOMParser().parseFromString(t, 'application/xml');
  const parNom = (doc, nom) => [...doc.getElementsByTagName('*')].filter((e) => e.localName === nom);
  // première feuille dans l'ordre du classeur
  let chemin = 'xl/worksheets/sheet1.xml';
  try {
    const wb = xml(await lire('xl/workbook.xml'));
    const rels = xml(await lire('xl/_rels/workbook.xml.rels'));
    const premiere = parNom(wb, 'sheet')[0];
    const rid = premiere && [...premiere.attributes].find((a) => a.localName === 'id')?.value;
    const cible = parNom(rels, 'Relationship').find((r) => r.getAttribute('Id') === rid)?.getAttribute('Target');
    if (cible) chemin = cible.startsWith('/') ? cible.slice(1) : `xl/${cible}`;
  } catch { /* on garde sheet1 */ }
  const feuille = await lire(chemin) || await lire(Object.keys(fichiers).find((k) => /^xl\/worksheets\/[^/]+\.xml$/.test(k)));
  if (!feuille) throw new Error('Aucune feuille trouvée dans ce fichier Excel.');
  const partages = await lire('xl/sharedStrings.xml');
  const textes = partages ? parNom(xml(partages), 'si').map((si) => parNom(si, 't').map((t) => t.textContent).join('')) : [];
  const colonne = (ref) => [...(ref.match(/^[A-Z]+/) || ['A'])[0]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
  return parNom(xml(feuille), 'row').map((row) => {
    const l = [];
    parNom(row, 'c').forEach((c, i) => {
      const t = c.getAttribute('t');
      const v = parNom(c, 'v')[0]?.textContent ?? '';
      const val = t === 's' ? textes[Number(v)] ?? '' : t === 'inlineStr' ? parNom(c, 't').map((x) => x.textContent).join('') : v;
      l[c.getAttribute('r') ? colonne(c.getAttribute('r')) : i] = String(val).trim();
    });
    return Array.from(l, (x) => x ?? '');
  }).filter((l) => l.some((x) => x));
}

// Devine les colonnes : en-têtes reconnus, ou colonne qui contient des e-mails
export function devinerColonnes(lignes) {
  const premiere = lignes[0] || [];
  const avecEntetes = !premiere.some((x) => EMAIL.test(x));
  const entetes = avecEntetes ? premiere.map(sansAccent) : [];
  const col = (test) => entetes.findIndex(test);
  let email = col((h) => h.includes('mail') || h.includes('courriel'));
  if (email < 0) {
    const donnees = lignes.slice(avecEntetes ? 1 : 0, 20);
    email = (premiere.map((_, i) => i)).find((i) => donnees.some((l) => EMAIL.test(l[i] || ''))) ?? -1;
  }
  const prenom = col((h) => h.includes('prenom') || h.includes('first'));
  const nom = col((h, i) => i !== prenom && (h === 'nom' || h.startsWith('nom ') || h.includes('nom de famille') || h.includes('last') || h === 'name'));
  const role = col((h) => h === 'role' || h.startsWith('role') || h.includes('type') || h.includes('pnj'));
  return { avecEntetes, email, prenom, nom, role };
}

// ctx : { api, vue, moi, estMj, estMjPlus, aDroit, gn (GN ouvert), mod (module actif ?) }
export function creerInscriptions(ctx) {
  const { api, vue, aDroit, gn, mod } = ctx;
  const nomDe = (x) => `${x.prenom || ''} ${x.nom || ''}`.trim() || 'Sans nom';
  const copier = async (texte, bouton) => {
    try {
      await navigator.clipboard.writeText(texte);
      toast('Lien copié : collez-le dans un message à vos amis.');
    } catch {
      bouton?.previousElementSibling?.select?.();
      toast('Sélectionnez le lien et copiez-le (Ctrl+C).', 'erreur');
    }
  };

  // ===================================================================
  //  Joueur ou PNJ : mon groupe d'amis (dans « Mon inscription »)
  // ===================================================================
  async function monGroupe(zone) {
    if (!zone) return;
    const g = gn();
    const t = await api.maTablee().catch(() => null);
    if (!t) {
      zone.innerHTML = `
        <h2>Mon groupe d'amis</h2>
        <p class="aide">Vous venez à plusieurs ? Créez un groupe et envoyez son lien à vos amis : l'orga saura que vous vous connaissez (écriture des persos, couchage, covoiturage). Un ami vous a déjà envoyé un lien ? Ouvrez-le simplement.</p>
        <form id="form-groupe" class="formulaire">
          <div class="champ"><label for="groupe-nom">Nom du groupe</label><input id="groupe-nom" name="nom" maxlength="80" required placeholder="Les copains de Lyon, la troupe des Lanternes…"></div>
          <div class="actions"><button class="bouton" type="submit">Créer le groupe</button></div>
        </form>`;
      const form = zone.querySelector('#form-groupe');
      form.onsubmit = (e) => {
        e.preventDefault();
        action(e.submitter, async () => { await api.creerTablee(form.nom.value.trim()); await monGroupe(zone); }, 'Groupe créé : envoyez le lien à vos amis.');
      };
      return;
    }
    const lien = lienGroupe(g.slug, t.jeton);
    zone.innerHTML = `
      <h2>Mon groupe d'amis : ${esc(t.nom)}</h2>
      <ul class="membres-groupe">${(t.membres || []).map((m) => `<li>${esc(nomDe(m))}${m.moi ? ' <small>(vous)</small>' : ''}${m.role === 'pnj' ? ' <span class="badge">PNJ</span>' : ''}</li>`).join('')}</ul>
      <div class="champ"><label for="groupe-lien">Lien à envoyer à vos amis</label>
        <div class="lien-copie"><input id="groupe-lien" value="${esc(lien)}" readonly><button type="button" class="bouton bouton-secondaire bouton-petit" id="groupe-copier">Copier</button>${navigator.share ? '<button type="button" class="bouton bouton-secondaire bouton-petit" id="groupe-partager">Partager</button>' : ''}</div>
        <small>En l'ouvrant, chacun s'inscrit au GN (s'il ne l'est pas déjà) et rejoint votre groupe. L'orga voit les groupes ; les autres joueurs non.</small></div>
      <div class="actions">
        <button type="button" class="lien" id="groupe-renommer">Renommer</button>
        <button type="button" class="lien" id="groupe-nouveau-lien" title="L'ancien lien ne marchera plus">Changer le lien</button>
        <button type="button" class="bouton bouton-secondaire bouton-petit" id="groupe-quitter">Quitter le groupe</button>
      </div>`;
    zone.querySelector('#groupe-lien').onclick = (e) => e.target.select();
    zone.querySelector('#groupe-copier').onclick = (e) => copier(lien, e.target);
    const partager = zone.querySelector('#groupe-partager');
    if (partager) partager.onclick = () => navigator.share({ title: g.nom, text: `Rejoins notre groupe « ${t.nom} » pour ${g.nom} :`, url: lien }).catch(() => {});
    zone.querySelector('#groupe-renommer').onclick = (e) => {
      const nom = prompt('Nouveau nom du groupe :', t.nom);
      if (!nom?.trim()) return;
      action(e.target, async () => { await api.modifierTablee({ nom: nom.trim() }); await monGroupe(zone); }, 'Groupe renommé.');
    };
    zone.querySelector('#groupe-nouveau-lien').onclick = (e) => {
      if (!confirm('Créer un nouveau lien ? L\'ancien ne marchera plus (les membres actuels restent dans le groupe).')) return;
      action(e.target, async () => { await api.modifierTablee({ nouveauLien: true }); await monGroupe(zone); }, 'Nouveau lien créé.');
    };
    zone.querySelector('#groupe-quitter').onclick = (e) => {
      if (!confirm(`Quitter le groupe « ${t.nom} » ?${t.membres?.length === 1 ? ' Vous êtes seul dedans : il sera supprimé.' : ''}`)) return;
      action(e.target, async () => { await api.quitterTablee(); await monGroupe(zone); }, 'Vous avez quitté le groupe.');
    };
  }

  // ===================================================================
  //  Orgas : les groupes d'amis du GN
  // ===================================================================
  async function vueGroupesAmis() {
    const liste = await api.tableesGn();
    const gere = aDroit('inscriptions');
    const nbPersonnes = liste.reduce((n, t) => n + t.membres.length, 0);
    vue.innerHTML = `
      <h1>Groupes d'amis</h1>
      <p class="aide">Les inscrits créent un groupe et invitent leurs amis par un lien. Utile pour écrire des persos liés, répartir le couchage ou organiser le covoiturage.${gere ? ' La note de l\'orga n\'est jamais montrée aux joueurs.' : ''}</p>
      ${liste.length ? `<p>${liste.length} groupe${liste.length > 1 ? 's' : ''}, ${nbPersonnes} personne${nbPersonnes > 1 ? 's' : ''}. <button type="button" class="bouton bouton-secondaire bouton-petit" id="export-groupes">Exporter (CSV)</button></p>` : '<p class="vide">Aucun groupe d\'amis pour l\'instant.</p>'}
      <div class="grille-groupes">${liste.map((t) => `
        <article class="carte groupe-amis" data-id="${esc(t.id)}">
          <h2>${esc(t.nom)} <small class="aide">${t.membres.length} personne${t.membres.length > 1 ? 's' : ''}</small></h2>
          <ul class="membres-groupe">${t.membres.map((m) => `<li><a href="#joueur/${esc(m.user_id)}">${esc(nomDe(m))}</a>${m.role === 'pnj' ? ' <span class="badge">PNJ</span>' : ''}${m.liste_attente ? ' <span class="badge badge-attente">Liste d\'attente</span>' : ''}${m.createur ? ' <small class="aide">(a créé le groupe)</small>' : ''}
            ${gere ? `<button type="button" class="lien lien-danger" data-retirer="${esc(m.user_id)}" title="Retirer du groupe">retirer</button>` : ''}</li>`).join('')}</ul>
          ${gere ? `<form class="formulaire form-note-groupe">
            <div class="champ"><label for="note-${esc(t.id)}">Note de l'orga</label><textarea id="note-${esc(t.id)}" name="note" rows="2" maxlength="2000" placeholder="Même tente, persos de la même famille…">${esc(t.note_orga || '')}</textarea></div>
            <div class="actions"><button type="button" class="lien" data-renommer>Renommer</button><button type="button" class="lien lien-danger" data-supprimer>Supprimer le groupe</button><button class="bouton bouton-petit" type="submit">Enregistrer la note</button></div>
          </form>` : (t.note_orga ? `<p class="aide">Note : ${esc(t.note_orga)}</p>` : '')}
        </article>`).join('')}</div>`;
    const exp = document.getElementById('export-groupes');
    if (exp) exp.onclick = () => {
      const lignes = [['Groupe', 'Prénom', 'Nom', 'Rôle', 'Note de l\'orga'], ...liste.flatMap((t) => t.membres.map((m) => [t.nom, m.prenom, m.nom, ROLES_GN[m.role] || m.role, t.note_orga || '']))];
      const csv = lignes.map((l) => l.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
      a.download = `groupes-amis-${gn().slug || 'gn'}.csv`;
      a.click();
    };
    vue.querySelectorAll('.groupe-amis').forEach((carte) => {
      const tid = carte.dataset.id;
      const t = liste.find((x) => x.id === tid);
      const form = carte.querySelector('form');
      if (!form) return;
      form.onsubmit = (e) => {
        e.preventDefault();
        action(e.submitter, () => api.saveNoteTablee(tid, form.note.value.trim()), 'Note enregistrée.');
      };
      carte.querySelector('[data-renommer]').onclick = (e) => {
        const nom = prompt('Nouveau nom du groupe :', t.nom);
        if (!nom?.trim()) return;
        action(e.target, async () => { await api.renommerTablee(tid, nom.trim()); await vueGroupesAmis(); }, 'Groupe renommé.');
      };
      carte.querySelector('[data-supprimer]').onclick = (e) => {
        if (!confirm(`Supprimer le groupe « ${t.nom} » ? Ses membres restent inscrits au GN.`)) return;
        action(e.target, async () => { await api.supprimerTablee(tid); await vueGroupesAmis(); }, 'Groupe supprimé.');
      };
      carte.querySelectorAll('[data-retirer]').forEach((b) => {
        b.onclick = () => {
          if (!confirm('Retirer cette personne du groupe ? Elle reste inscrite au GN.')) return;
          action(b, async () => { await api.retirerDeTablee(b.dataset.retirer); await vueGroupesAmis(); }, 'Retiré du groupe.');
        };
      });
    });
  }

  // ===================================================================
  //  FAQ : écrite par les ORGA+ (et les ORGA qui répondent aux questions), lue par tous
  // ===================================================================
  async function vueFaq() {
    const liste = await api.listFaq();
    const g = gn();
    if (!aDroit('questions')) {
      vue.innerHTML = `<h1>Questions fréquentes</h1>
        ${liste.length ? `<div class="faq">${faqHtml(liste)}</div>` : '<p class="vide">L\'orga n\'a pas encore écrit de questions fréquentes.</p>'}
        <p class="aide">Vous ne trouvez pas votre réponse ? <a href="#questions">Posez votre question aux orgas</a>.</p>`;
      return;
    }
    const rubriques = [...new Set(liste.map((q) => q.rubrique).filter(Boolean))];
    const formHtml = (q, i) => `
      <form class="formulaire carte form-faq" data-id="${esc(q?.id || '')}">
        <div class="grille-2">
          <div class="champ"><label for="faq-q-${i}">Question <span class="requis">*</span></label><input id="faq-q-${i}" name="question" maxlength="500" required value="${esc(q?.question || '')}"></div>
          <div class="champ"><label for="faq-r-${i}">Rubrique <small>(facultatif)</small></label><input id="faq-r-${i}" name="rubrique" maxlength="80" list="faq-rubriques" value="${esc(q?.rubrique || '')}" placeholder="Inscription, Sur place, Costumes…"></div>
        </div>
        <div class="champ"><label for="faq-t-${i}">Réponse</label><textarea data-md id="faq-t-${i}" name="reponse" rows="4" maxlength="5000">${esc(q?.reponse || '')}</textarea></div>
        <div class="actions">
          ${q ? `<button type="button" class="lien" data-monter${i === 0 ? ' disabled' : ''} title="Monter">↑</button><button type="button" class="lien" data-descendre${i === liste.length - 1 ? ' disabled' : ''} title="Descendre">↓</button>
            <button type="button" class="lien lien-danger" data-supprimer>Supprimer</button>` : ''}
          <button class="bouton${q ? ' bouton-petit' : ''}" type="submit">${q ? 'Enregistrer' : 'Ajouter la question'}</button>
        </div>
      </form>`;
    vue.innerHTML = `
      <h1>FAQ du GN</h1>
      <p class="aide">Les questions qu'on vous pose souvent, avec leur réponse. Elles s'affichent sur la <a href="gn.html?g=${esc(encodeURIComponent(g.slug))}#faq" target="_blank" rel="noopener">page publique du GN</a> et dans l'espace des inscrits, à côté de « Questions aux orgas ».${mod('faq') ? '' : ' <strong>Le module FAQ est désactivé : rien n\'est affiché pour l\'instant.</strong>'}</p>
      <datalist id="faq-rubriques">${rubriques.map((r) => `<option value="${esc(r)}">`).join('')}</datalist>
      ${liste.map(formHtml).join('')}
      <h2>Nouvelle question</h2>
      ${formHtml(null, 'nouvelle')}`;
    vue.querySelectorAll('.form-faq').forEach((form) => {
      const fid = form.dataset.id || null;
      const i = liste.findIndex((q) => q.id === fid);
      form.onsubmit = (e) => {
        e.preventDefault();
        action(e.submitter, async () => {
          await api.saveFaq({ id: fid, question: form.question.value.trim(), rubrique: form.rubrique.value.trim(), reponse: form.reponse.value.trim(),
            ordre: fid ? liste[i].ordre : (liste.length ? Math.max(...liste.map((q) => q.ordre)) + 1 : 0) });
          await vueFaq();
        }, fid ? 'Question enregistrée.' : 'Question ajoutée.');
      };
      if (!fid) return;
      const echanger = (j) => async () => {
        // on renumérote toute la liste pour que l'ordre reste net
        const ordre = liste.map((q) => q.id);
        [ordre[i], ordre[j]] = [ordre[j], ordre[i]];
        for (const [n, id] of ordre.entries()) {
          const q = liste.find((x) => x.id === id);
          if (q.ordre !== n) await api.saveFaq({ ...q, ordre: n });
        }
        await vueFaq();
      };
      form.querySelector('[data-monter]').onclick = (e) => action(e.target, echanger(i - 1));
      form.querySelector('[data-descendre]').onclick = (e) => action(e.target, echanger(i + 1));
      form.querySelector('[data-supprimer]').onclick = (e) => {
        if (!confirm('Supprimer cette question de la FAQ ?')) return;
        action(e.target, async () => { await api.deleteFaq(fid); await vueFaq(); }, 'Question supprimée.');
      };
    });
  }

  // FAQ en haut de « Questions aux orgas » pour les inscrits
  async function encartFaq() {
    if (!mod('faq')) return;
    const liste = await api.listFaq().catch(() => []);
    if (!liste.length) return;
    const bloc = document.createElement('section');
    bloc.className = 'carte faq';
    bloc.innerHTML = `<h2>Questions fréquentes</h2><p class="aide">Votre réponse est peut-être déjà ici.</p>${faqHtml(liste)}`;
    vue.querySelector('h1')?.after(bloc);
  }

  // ===================================================================
  //  Import d'une liste de joueurs (ORGA+ ou ORGA chargé des inscriptions)
  // ===================================================================
  async function vueImport() {
    const g = gn();
    const invitations = await api.listInvitations();
    const publie = g.statut === 'publie';
    const enAttente = invitations.filter((x) => !x.utilisee_le && !x.envoye_le).length;
    const etat = (x) => (x.utilisee_le ? `<span class="badge badge-valide">Inscrit le ${esc(fmtDateCourte(x.utilisee_le))}</span>`
      : x.envoye_le ? `<span class="badge badge-soumis">Invité le ${esc(fmtDateCourte(x.envoye_le))}${x.nb_envois > 1 ? ` (${x.nb_envois} envois)` : ''}</span>`
        : '<span class="badge badge-brouillon">Pas encore envoyée</span>');
    vue.innerHTML = `
      <h1>Importer des joueurs</h1>
      <section class="carte">
        <h2>Depuis un tableur</h2>
        <p class="aide">Vous avez déjà la liste de vos joueurs (billetterie, édition précédente, tableur de l'asso) ? Importez-la : chaque personne reçoit un e-mail avec un lien personnel pour confirmer son inscription. Elle se connecte (ou crée son compte), accepte la charte et règle son droit à l'image comme tout le monde. Personne n'est inscrit sans l'avoir confirmé.</p>
        <p class="aide">Le lien remplace le code d'invitation et garde la place, même si le GN est complet.${publie ? '' : ' <strong>Le GN n\'est pas encore publié : les e-mails partiront quand vous cliquerez sur « Envoyer les invitations », une fois le GN publié.</strong>'}</p>
        <div class="champ"><label for="import-fichier">Fichier Excel (.xlsx) ou CSV</label><input type="file" id="import-fichier" accept=".xlsx,.csv,.tsv,.txt,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></div>
        <div class="champ"><label for="import-texte">… ou copiez-collez les cellules du tableur</label>
          <textarea id="import-texte" rows="5" placeholder="Prénom	Nom	E-mail&#10;Alice	Martin	alice@exemple.fr"></textarea>
          <small>Une ligne par personne. Il faut au moins une colonne avec l'e-mail ; prénom, nom et rôle (joueur ou PNJ) sont utiles mais facultatifs. 500 lignes au plus par import.</small></div>
        <div class="actions"><button type="button" class="bouton bouton-secondaire" id="import-lire">Lire la liste</button></div>
        <div id="import-apercu"></div>
      </section>
      <section class="carte">
        <h2>Invitations (${invitations.length})</h2>
        ${enAttente && publie ? `<p><button type="button" class="bouton" id="import-envoyer">Envoyer les ${enAttente} invitation(s) en attente</button></p>` : ''}
        ${invitations.length ? `<div class="tableau-conteneur"><table class="tableau">
          <thead><tr><th>Personne</th><th>E-mail</th><th>Rôle</th><th>État</th><th></th></tr></thead>
          <tbody>${invitations.map((x) => `<tr>
            <td>${esc(nomDe(x))}${x.valider ? ' <small class="aide">(validée d\'office)</small>' : ''}</td><td>${esc(x.email)}</td><td>${esc(ROLES_GN[x.role])}</td><td>${etat(x)}</td>
            <td class="actions-ligne">${!x.utilisee_le && publie && x.envoye_le ? `<button type="button" class="lien" data-relancer="${esc(x.id)}">Renvoyer</button>` : ''}
              <button type="button" class="lien lien-danger" data-suppr="${esc(x.id)}" title="${x.utilisee_le ? 'Efface la trace de l\'invitation (la personne reste inscrite)' : 'Le lien ne marchera plus'}">Supprimer</button></td>
          </tr>`).join('')}</tbody></table></div>` : '<p class="vide">Aucune invitation pour l\'instant.</p>'}
        <p class="aide">Les invitations sont effacées 3 mois après le GN (ou au bout d'un an si personne ne s'en sert). Un e-mail renvoyé l'est au plus une fois par heure.</p>
      </section>`;
    const fichier = document.getElementById('import-fichier');
    const texte = document.getElementById('import-texte');
    const lire = async () => {
      const f = fichier.files[0];
      if (f) return /\.xlsx$/i.test(f.name) ? lireXlsx(await f.arrayBuffer()) : lireCsv(await f.text());
      return lireCsv(texte.value);
    };
    document.getElementById('import-lire').onclick = (e) => action(e.target, async () => {
      const lignes = await lire();
      if (!lignes.length) throw new Error('La liste est vide : choisissez un fichier ou collez des lignes.');
      apercu(lignes);
    });
    fichier.onchange = () => { if (fichier.files[0]) document.getElementById('import-lire').click(); };
    const envoyer = document.getElementById('import-envoyer');
    if (envoyer) envoyer.onclick = () => action(envoyer, async () => { const n = await api.relancerInvitations(); toast(`${n} invitation(s) envoyée(s).`); await vueImport(); });
    vue.querySelectorAll('[data-relancer]').forEach((b) => {
      b.onclick = () => action(b, async () => { await api.relancerInvitations(b.dataset.relancer); await vueImport(); }, 'Invitation renvoyée.');
    });
    vue.querySelectorAll('[data-suppr]').forEach((b) => {
      b.onclick = () => {
        if (!confirm('Supprimer cette invitation ? Si la personne ne s\'est pas encore inscrite, son lien ne marchera plus.')) return;
        action(b, async () => { await api.supprimerInvitation(b.dataset.suppr); await vueImport(); }, 'Invitation supprimée.');
      };
    });
  }

  // Aperçu avant l'import : colonnes reconnues (modifiables), lignes valides, options
  function apercu(lignes) {
    const g = gn();
    const devine = devinerColonnes(lignes);
    const nbCol = Math.max(...lignes.map((l) => l.length));
    const libelleCol = (i) => (devine.avecEntetes && lignes[0][i] ? `${lignes[0][i]}` : `Colonne ${String.fromCharCode(65 + (i % 26))}${i >= 26 ? Math.floor(i / 26) : ''}`);
    const choixCol = (nom, libelle, val, requis = false) => `<div class="champ"><label for="col-${nom}">${libelle}${requis ? ' <span class="requis">*</span>' : ''}</label>
      <select id="col-${nom}" name="${nom}">${requis ? '' : '<option value="-1">— aucune</option>'}${Array.from({ length: nbCol }, (_, i) => `<option value="${i}"${i === val ? ' selected' : ''}>${esc(libelleCol(i))}</option>`).join('')}</select></div>`;
    const zone = document.getElementById('import-apercu');
    zone.innerHTML = `
      <form class="formulaire" id="form-import">
        <h3>Colonnes</h3>
        <label class="case"><input type="checkbox" name="entetes"${devine.avecEntetes ? ' checked' : ''}> La première ligne contient les titres des colonnes</label>
        <div class="grille-2">
          ${choixCol('email', 'E-mail', devine.email < 0 ? 0 : devine.email, true)}
          ${choixCol('prenom', 'Prénom', devine.prenom)}
          ${choixCol('nom', 'Nom', devine.nom)}
          ${choixCol('role', 'Rôle (joueur ou PNJ)', devine.role)}
        </div>
        ${recrutePnj(g) ? `<div class="champ"><label for="import-role">Rôle quand la colonne est vide ou absente</label>
          <select id="import-role" name="role_defaut"><option value="joueur">Joueur</option><option value="pnj">PNJ</option></select></div>` : ''}
        <label class="case"><input type="checkbox" name="valider" checked> Valider leur inscription dès qu'ils la confirment <small class="aide">(vous les connaissez déjà : pas besoin de repasser par la validation)</small></label>
        <div id="import-lignes"></div>
        <div class="actions"><button type="button" class="lien" id="import-annuler">Annuler</button><button class="bouton" type="submit" id="import-valider">Inviter</button></div>
      </form>`;
    const form = zone.querySelector('#form-import');
    const lignesValides = () => {
      const c = (n) => Number(form[n].value);
      const corps = form.entetes.checked ? lignes.slice(1) : lignes;
      const vus = new Set();
      return corps.map((l) => {
        const email = (l[c('email')] || '').trim().toLowerCase();
        const roleBrut = c('role') >= 0 ? sansAccent(l[c('role')]) : '';
        const role = roleBrut.includes('pnj') ? 'pnj' : roleBrut ? 'joueur' : (form.role_defaut?.value || 'joueur');
        const r = { email, prenom: c('prenom') >= 0 ? l[c('prenom')] || '' : '', nom: c('nom') >= 0 ? l[c('nom')] || '' : '', role };
        r.probleme = !EMAIL.test(email) ? 'e-mail invalide' : vus.has(email) ? 'en double' : (role === 'pnj' && !recrutePnj(g)) ? 'ce GN ne recrute pas de PNJ' : '';
        vus.add(email);
        return r;
      });
    };
    const dessiner = () => {
      const l = lignesValides();
      const ok = l.filter((x) => !x.probleme);
      const ko = l.filter((x) => x.probleme);
      zone.querySelector('#import-lignes').innerHTML = `
        <p><strong>${ok.length}</strong> personne(s) à inviter${ko.length ? `, <strong>${ko.length}</strong> ligne(s) ignorée(s)` : ''}.${ok.length > 250 ? ' <span class="encart encart-attention">Plus de 250 e-mails : l\'envoi s\'étalera sur plusieurs jours (limite gratuite de 280 e-mails par jour pour tout ForgeRôle).</span>' : ''}</p>
        <div class="tableau-conteneur"><table class="tableau"><thead><tr><th>Prénom</th><th>Nom</th><th>E-mail</th><th>Rôle</th><th></th></tr></thead>
        <tbody>${l.slice(0, 300).map((x) => `<tr${x.probleme ? ' class="ligne-ignoree"' : ''}><td>${esc(x.prenom)}</td><td>${esc(x.nom)}</td><td>${esc(x.email)}</td><td>${esc(ROLES_GN[x.role])}</td><td>${x.probleme ? `<small class="aide">ignorée : ${esc(x.probleme)}</small>` : '✔'}</td></tr>`).join('')}</tbody></table></div>
        ${l.length > 300 ? `<p class="aide">… et ${l.length - 300} autre(s) ligne(s).</p>` : ''}`;
      const b = zone.querySelector('#import-valider');
      b.textContent = `Inviter ${ok.length} personne(s)`;
      b.disabled = !ok.length || ok.length > 500;
    };
    form.onchange = dessiner;
    dessiner();
    zone.querySelector('#import-annuler').onclick = () => { zone.innerHTML = ''; };
    form.onsubmit = (e) => {
      e.preventDefault();
      const ok = lignesValides().filter((x) => !x.probleme).map(({ probleme, ...x }) => x);
      if (!confirm(`Inviter ${ok.length} personne(s) à ${g.nom} ?${g.statut === 'publie' ? ' Chacune recevra un e-mail.' : ''}`)) return;
      action(e.submitter, async () => {
        const b = await api.importerJoueurs(ok, form.valider.checked);
        await vueImport();
        const morceaux = [`${b.invites} invitation(s) créée(s)`];
        if (b.envoyes) morceaux.push(`${b.envoyes} e-mail(s) en cours d'envoi`);
        if (b.deja_inscrits) morceaux.push(`${b.deja_inscrits} déjà inscrit(s)`);
        if (b.deja_invites) morceaux.push(`${b.deja_invites} déjà invité(s)`);
        if (b.invalides?.length) morceaux.push(`${b.invalides.length} adresse(s) invalide(s)`);
        toast(morceaux.join(', ') + '.');
      });
    };
  }

  return { monGroupe, vueGroupesAmis, vueFaq, encartFaq, vueImport };
}
