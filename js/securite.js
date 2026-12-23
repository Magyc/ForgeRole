// Sécurité des joueurs (lot N) : charte et règlement du GN acceptés à l'inscription,
// référents bien-être et signalements confidentiels (avant, pendant ou après le jeu).
import {
  esc, toast, action, texteEnParagraphes, fmtDateCourte, ROLES_GN,
  MODELE_CHARTE, blocsCharte, charteHtml, MOMENTS_SIGNALEMENT, STATUTS_SIGNALEMENT,
} from './ui.js?v=123';

export const VERSION = '?v=123'; // vérifiée par espace.js au chargement

// ctx : { api, vue, ongletsHtml, brancherOnglets, moi, estMj, estMjPlus, gn (GN ouvert) }
export function creerSecurite(ctx) {
  const { api, vue, moi, estMj, estMjPlus, gn, ongletsHtml, brancherOnglets } = ctx;
  const nomDe = (x) => `${x.prenom || ''} ${x.nom || ''}`.trim() || 'Sans nom';
  const quand = (t) => new Date(t).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
  const badgeStatut = (s) => `<span class="badge badge-sg-${s}">${esc(STATUTS_SIGNALEMENT[s])}</span>`;
  const filHtml = (messages, premier) => `<ol class="fil">
    ${premier ? `<li class="fil-msg demandeur"><small>${esc(premier.auteur)} · ${esc(quand(premier.created_at))}</small>${texteEnParagraphes(premier.texte)}</li>` : ''}
    ${messages.map((m) => `<li class="fil-msg ${m.du_referent ? 'forge' : 'demandeur'}"><small>${esc(m.auteur || (m.du_referent ? 'Référent' : 'Vous'))} · ${esc(quand(m.created_at))}</small>${texteEnParagraphes(m.texte)}</li>`).join('')}
  </ol>`;

  // Où j'en suis avec la charte du GN ouvert : { charte, acceptee (version en cours acceptée), derniere }
  async function etatCharte() {
    const [charte, miennes] = await Promise.all([api.getCharte(), api.mesAcceptationsCharte().catch(() => [])]);
    return { charte, derniere: miennes[0] || null, acceptee: !!charte && miennes.some((a) => a.version === charte.version) };
  }

  // Encart en haut de l'accueil d'un joueur ou PNJ quand la charte a changé depuis son acceptation
  async function bandeauCharte() {
    const { charte, acceptee, derniere } = await etatCharte();
    if (!charte || acceptee) return;
    const p = document.createElement('p');
    p.className = 'encart encart-attention';
    p.innerHTML = `${derniere ? 'La charte du GN a été mise à jour.' : 'Ce GN a une charte et un règlement.'} <a href="#securite">Lisez-les et acceptez-les</a>.`;
    vue.prepend(p);
  }

  // ===================================================================
  //  Joueur, PNJ ou ORGA : charte, référents, signalement confidentiel
  // ===================================================================
  async function vueSecurite(ouvert) {
    const [{ charte, acceptee, derniere }, referents, mes] = await Promise.all([etatCharte(), api.referentsBienetre(), api.mesSignalements()]);
    const noms = referents.map(nomDe);
    vue.innerHTML = `
      <h1>Sécurité et bien-être</h1>
      <section class="carte">
        <h2>Référent${referents.length > 1 ? 's' : ''} bien-être</h2>
        ${referents.length ? `<ul class="referents-bienetre">${referents.map((r) => `<li><strong>${esc(nomDe(r))}</strong>${r.contact ? `<br><small>${esc(r.contact)}</small>` : ''}</li>`).join('')}</ul>
          <p class="aide">${referents.length > 1 ? 'Ils sont là' : 'Il ou elle est là'} pour vous écouter avant, pendant et après le jeu : un malaise, un comportement qui vous a gêné, une inquiétude pour quelqu'un… Vous pouvez ${referents.length > 1 ? 'leur' : 'lui'} parler sur place ou écrire ci-dessous.</p>`
        : '<p class="aide">Ce GN n\'a pas encore nommé de référent bien-être : vos signalements sont lus par les ORGA+ du GN, et par eux seuls.</p>'}
      </section>

      <section class="carte" id="signaler">
        <h2>Faire un signalement confidentiel</h2>
        <p class="aide">Votre message sera lu uniquement par ${referents.length ? esc(noms.join(', ')) : 'les ORGA+ de ce GN'}. Il n'est jamais recopié dans les e-mails. En cas de danger immédiat, appelez le 112.</p>
        <form id="form-signalement" class="formulaire">
          <fieldset class="champ"><legend>Cela concerne…</legend>
            ${Object.entries(MOMENTS_SIGNALEMENT).map(([k, l], i) => `<label class="case"><input type="radio" name="moment" value="${k}"${i === 0 ? ' checked' : ''}> ${esc(l)}</label>`).join('')}
          </fieldset>
          <div class="champ"><label for="sg-message">Votre message <span class="requis">*</span></label>
            <textarea id="sg-message" name="message" rows="6" maxlength="5000" required placeholder="Ce qui s'est passé, ce qui vous inquiète, ce dont vous auriez besoin…"></textarea></div>
          <label class="case"><input type="checkbox" name="anonyme"> Envoyer anonymement <small class="aide">(personne ne saura qui l'a envoyé, mais on ne pourra pas vous répondre)</small></label>
          <div class="actions"><button class="bouton" type="submit">Envoyer en toute confidentialité</button></div>
        </form>
      </section>

      ${mes.length ? `<section class="carte"><h2>Mes signalements</h2>
        <div class="demandes"><ul class="liste-demandes">${mes.map((s) => `
          <li><button type="button" data-sg="${esc(s.id)}" class="${s.id === ouvert ? 'actif' : ''}">
            <span class="dm-haut">${badgeStatut(s.statut)} <small>${esc(fmtDateCourte(s.updated_at || s.created_at))}</small></span>
            <strong>${esc(MOMENTS_SIGNALEMENT[s.moment])}</strong>
            <small>${s.messages.length ? `${s.messages.length} message(s)` : 'Pas encore de réponse'}</small>
          </button></li>`).join('')}</ul>
          <div id="sg-detail" class="dm-detail"><p class="vide">Choisissez un signalement pour voir les échanges.</p></div></div>
        <p class="aide">Les signalements anonymes n'apparaissent pas ici.</p></section>` : ''}

      <section class="carte" id="charte">
        <h2>Charte et règlement du GN</h2>
        ${charte ? `
          ${acceptee ? `<p class="encart encart-ok">Vous avez accepté la version ${charte.version} de la charte${derniere ? ` le ${esc(fmtDateCourte(derniere.accepte_le))}` : ''}.</p>`
            : `<p class="encart encart-attention">${derniere ? `Vous aviez accepté la version ${derniere.version}. La charte a changé depuis : relisez-la et acceptez la nouvelle version.` : 'Lisez la charte et acceptez-la.'}</p>`}
          <div class="charte-texte">${charteHtml(charte)}</div>
          <p class="aide">Version ${charte.version}, publiée le ${esc(fmtDateCourte(charte.created_at))}.</p>
          ${acceptee ? '' : `<p><button type="button" class="bouton" id="accepter-charte">J'ai lu et j'accepte la charte (version ${charte.version})</button></p>`}`
        : '<p class="vide">Ce GN n\'a pas encore publié de charte.</p>'}
      </section>`;

    const form = document.getElementById('form-signalement');
    form.onsubmit = (e) => {
      e.preventDefault();
      const anonyme = form.anonyme.checked;
      action(e.submitter, async () => {
        const id = await api.signalerBienetre({ moment: form.moment.value, message: form.message.value, anonyme });
        await vueSecurite(anonyme ? undefined : id);
      }, anonyme ? 'Signalement anonyme envoyé.' : 'Signalement envoyé : vous verrez la réponse ici.');
    };
    const bAccepter = document.getElementById('accepter-charte');
    if (bAccepter) bAccepter.onclick = () => action(bAccepter, async () => { await api.accepterCharte(charte.version); await vueSecurite(); }, 'Charte acceptée, merci.');

    vue.querySelectorAll('[data-sg]').forEach((b) => { b.onclick = () => ouvrir(b.dataset.sg); });
    function ouvrir(id) {
      const s = mes.find((x) => x.id === id);
      if (!s) return;
      vue.querySelectorAll('[data-sg]').forEach((b) => b.classList.toggle('actif', b.dataset.sg === id));
      const zone = document.getElementById('sg-detail');
      zone.innerHTML = `
        <div class="dm-entete"><div><h3>${esc(MOMENTS_SIGNALEMENT[s.moment])}</h3><p class="aide">envoyé le ${esc(quand(s.created_at))}</p></div>${badgeStatut(s.statut)}</div>
        ${filHtml(s.messages, { auteur: 'Vous', created_at: s.created_at, texte: s.message })}
        <form id="sg-relance" class="formulaire">
          <div class="champ"><label for="sg-texte">Ajouter un message</label><textarea id="sg-texte" name="texte" rows="3" maxlength="5000" required></textarea></div>
          <div class="actions"><button class="bouton bouton-secondaire" type="submit">Envoyer</button></div>
        </form>`;
      const fr = document.getElementById('sg-relance');
      fr.onsubmit = (e) => {
        e.preventDefault();
        action(e.submitter, async () => { await api.repondreSignalement(s.id, fr.texte.value); await vueSecurite(s.id); }, 'Message envoyé.');
      };
    }
    if (ouvert) {
      ouvrir(ouvert);
      document.getElementById('sg-detail')?.scrollIntoView({ block: 'nearest' });
    }
  }

  // ===================================================================
  //  Référents bien-être (ou ORGA+ d'un GN sans référent) : signalements reçus
  // ===================================================================
  async function vueBienetre(ouvert) {
    const [liste, referents] = await Promise.all([api.signalementsGn(), api.referentsBienetre()]);
    const moiRef = referents.find((r) => r.user_id === moi().id);
    const nb = liste.filter((s) => s.statut === 'nouveau').length;
    vue.innerHTML = `
      <h1>Signalements bien-être ${nb ? `<span class="compteur">${nb}</span>` : ''}</h1>
      <p class="aide">Ces messages sont confidentiels : seuls ${referents.length ? 'les référents bien-être du GN' : 'les ORGA+ du GN (aucun référent n\'est nommé)'} les lisent. L’admin ForgeRôle n'y a pas accès. Ils sont effacés un an après la fin du GN.</p>
      ${moiRef ? `<form id="form-contact-ref" class="formulaire carte">
        <div class="champ"><label for="ref-contact">Comment vous joindre (visible des inscrits du GN)</label>
          <input id="ref-contact" name="contact" maxlength="500" value="${esc(moiRef.contact || '')}" placeholder="Ex. : tente bleue près de l'accueil, ou 06… pendant le jeu">
          <small>Laissez vide si les joueurs vous trouvent facilement sur place.</small></div>
        <div class="actions"><button class="bouton bouton-secondaire" type="submit">Enregistrer</button></div>
      </form>` : ''}
      ${liste.length ? `<div class="demandes">
        <ul class="liste-demandes">${liste.map((s) => `
          <li><button type="button" data-sg="${esc(s.id)}" class="${s.id === ouvert ? 'actif' : ''}">
            <span class="dm-haut">${badgeStatut(s.statut)} <small>${esc(fmtDateCourte(s.updated_at || s.created_at))}</small></span>
            <strong>${esc(s.anonyme ? 'Anonyme' : nomDe(s))}</strong>
            <small>${esc(MOMENTS_SIGNALEMENT[s.moment])} · ${s.messages.length ? `${s.messages.length} message(s)` : 'sans réponse'}</small>
          </button></li>`).join('')}</ul>
        <div id="sg-detail" class="carte dm-detail"><p class="vide">Choisissez un signalement.</p></div>
      </div>` : '<p class="vide">Aucun signalement pour l\'instant.</p>'}`;

    const fc = document.getElementById('form-contact-ref');
    if (fc) fc.onsubmit = (e) => { e.preventDefault(); action(e.submitter, () => api.saveContactReferent(fc.contact.value), 'Enregistré.'); };

    vue.querySelectorAll('[data-sg]').forEach((b) => { b.onclick = () => ouvrir(b.dataset.sg); });
    function ouvrir(id) {
      const s = liste.find((x) => x.id === id);
      if (!s) return;
      vue.querySelectorAll('[data-sg]').forEach((b) => b.classList.toggle('actif', b.dataset.sg === id));
      const zone = document.getElementById('sg-detail');
      zone.innerHTML = `
        <div class="dm-entete"><div><h2>${esc(s.anonyme ? 'Signalement anonyme' : nomDe(s))}</h2>
          <p class="aide">${esc(MOMENTS_SIGNALEMENT[s.moment])} · envoyé le ${esc(quand(s.created_at))}</p></div>
          <select id="sg-statut" aria-label="Statut">${Object.entries(STATUTS_SIGNALEMENT).map(([k, l]) => `<option value="${k}"${k === s.statut ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
        ${filHtml(s.messages, { auteur: s.anonyme ? 'Anonyme' : nomDe(s), created_at: s.created_at, texte: s.message })}
        ${s.anonyme ? '<p class="aide">Signalement anonyme : on ne peut pas répondre à la personne. Notez ici, pour les autres référents, ce qui a été fait.</p>' : ''}
        <form id="sg-reponse" class="formulaire">
          <div class="champ"><label for="sg-texte">${s.anonyme ? 'Note pour les référents' : 'Répondre (la personne est prévenue par e-mail, sans le contenu)'}</label>
            <textarea id="sg-texte" name="texte" rows="4" maxlength="5000" required></textarea></div>
          <div class="actions"><button class="bouton" type="submit">${s.anonyme ? 'Ajouter la note' : 'Envoyer'}</button></div>
        </form>`;
      document.getElementById('sg-statut').onchange = async (e) => {
        try { await api.statutSignalement(s.id, e.target.value); toast('Statut mis à jour.'); await vueBienetre(s.id); } catch (err) { toast(err.message, 'erreur'); }
      };
      const fr = document.getElementById('sg-reponse');
      fr.onsubmit = (e) => {
        e.preventDefault();
        action(e.submitter, async () => { await api.repondreSignalement(s.id, fr.texte.value); await vueBienetre(s.id); }, 'Message enregistré.');
      };
    }
    if (ouvert) ouvrir(ouvert);
    else if (liste.length && window.matchMedia('(min-width: 50em)').matches) ouvrir(liste[0].id);
  }

  // ===================================================================
  //  ORGA+ et référents bien-être : rédaction de la charte ; ORGA+ : référents ; ORGA : qui a accepté
  // ===================================================================
  async function vueCharteOrga() {
    const [charte, versions, membres, referents] = await Promise.all([
      api.getCharte(), api.listVersionsCharte(), estMj() ? api.acceptationsCharte() : [], api.referentsBienetre(),
    ]);
    // blocs en cours d'édition (la version actuelle, ou la trame proposée)
    let blocs = (charte ? blocsCharte(charte) : MODELE_CHARTE).map((b) => ({ titre: b.titre || '', texte: b.texte || '' }));
    const inscrits = membres.filter((m) => ['joueur', 'pnj'].includes(m.role));
    const aJour = inscrits.filter((m) => charte && m.version === charte.version);
    const enRetard = inscrits.filter((m) => charte && m.version !== charte.version);
    const candidats = membres.filter((m) => !referents.some((r) => r.user_id === m.user_id));
    vue.innerHTML = `
      <h1>Charte et bien-être</h1>
      <p class="aide">La charte est à accepter pour s'inscrire au GN. Les ORGA+ et les référents bien-être la rédigent. Chaque modification crée une nouvelle version : les anciennes sont gardées, avec qui a accepté laquelle et quand. Les inscrits voient une alerte tant qu'ils n'ont pas accepté la dernière version.</p>

      ${ongletsHtml('charte', [
    ['charte', 'Charte'],
    ...((charte && estMj()) || versions.length > 1 ? [['suivi', charte && estMj() ? 'Acceptations et versions' : 'Versions précédentes']] : []),
    ...(estMjPlus() ? [['referents', 'Référents bien-être']] : []),
  ])}

      <form id="form-charte" class="formulaire carte" data-panneau="charte">
        <h2>${charte ? `Charte en cours : version ${charte.version}` : 'Rédiger la charte'}</h2>
        ${charte ? '' : '<p class="encart encart-discret">Voici une trame de départ : adaptez-la à votre GN avant de la publier (ajoutez, retirez, renommez ou déplacez les blocs). Tant qu\'aucune charte n\'est publiée, l\'inscription n\'en demande pas.</p>'}
        <div id="blocs-charte"></div>
        <p><button type="button" class="bouton bouton-secondaire bouton-petit" id="ajouter-bloc">+ Ajouter un bloc</button>
          ${charte ? '<button type="button" class="lien" id="reprendre-trame">Repartir de la trame proposée</button>' : ''}</p>
        <p class="aide">Un bloc laissé vide n'est pas affiché. Laissez une ligne vide entre deux paragraphes. Les boutons au-dessus mettent en forme le texte (gras, listes, liens…).</p>
        <div class="actions"><button class="bouton" type="submit">${charte ? 'Publier une nouvelle version' : 'Publier la charte'}</button></div>
      </form>

      ${charte && estMj() ? `<section class="carte" data-panneau="suivi">
        <h2>Acceptations de la version ${charte.version}</h2>
        <p><strong>${aJour.length}</strong> inscrit(s) sur ${inscrits.length} l'ont acceptée.</p>
        ${enRetard.length ? `<details><summary>${enRetard.length} ne l'ont pas encore acceptée</summary><ul class="liste-simple">${enRetard.map((m) => `<li>${esc(nomDe(m))} <small class="aide">${esc(ROLES_GN[m.role])}${m.liste_attente ? ', liste d\'attente' : ''} · ${m.version ? `a accepté la version ${m.version}` : 'n\'a accepté aucune version'}</small></li>`).join('')}</ul></details>` : ''}
        ${aJour.length ? `<details><summary>Voir qui l'a acceptée</summary><ul class="liste-simple">${aJour.map((m) => `<li>${esc(nomDe(m))} <small class="aide">le ${esc(fmtDateCourte(m.accepte_le))}</small></li>`).join('')}</ul></details>` : ''}
      </section>` : ''}

      ${versions.length > 1 ? `<section class="carte" data-panneau="suivi"><h2>Versions précédentes</h2>
        ${versions.slice(1).map((v) => `<details><summary>Version ${v.version} · ${esc(fmtDateCourte(v.created_at))}</summary><div class="charte-texte">${charteHtml(v)}</div></details>`).join('')}
      </section>` : ''}

      ${estMjPlus() ? `<section class="carte" data-panneau="referents">
        <h2>Référents bien-être</h2>
        <p class="aide">Les référents reçoivent les signalements confidentiels des participants (avant, pendant et après le jeu) et sont affichés sur la page publique du GN. Un référent nommé lit aussi les signalements déjà reçus. Sans référent, ce sont les ORGA+ qui les lisent.</p>
        ${referents.length ? `<ul class="liste-simple">${referents.map((r) => `<li><strong>${esc(nomDe(r))}</strong>${r.contact ? ` · <small>${esc(r.contact)}</small>` : ''}
          <button type="button" class="lien lien-danger" data-retirer-ref="${esc(r.user_id)}">Retirer</button></li>`).join('')}</ul>` : '<p class="vide">Aucun référent nommé.</p>'}
        ${candidats.length ? `<form id="form-ref" class="formulaire">
          <div class="champ"><label for="ref-qui">Nommer un référent parmi les membres du GN</label>
            <select id="ref-qui" name="qui">${candidats.map((m) => `<option value="${esc(m.user_id)}">${esc(nomDe(m))} (${esc(ROLES_GN[m.role] || m.role)})</option>`).join('')}</select></div>
          <div class="actions"><button class="bouton bouton-secondaire" type="submit">Nommer</button></div>
        </form>` : ''}
      </section>` : ''}`;
    brancherOnglets();

    // Éditeur de blocs : titre + texte, à déplacer, retirer ou ajouter
    const zone = document.getElementById('blocs-charte');
    // la barre de mise en forme n'apparaît que sur le bloc en cours d'écriture (sa place reste, rien ne bouge sous la souris)
    zone.addEventListener('focusin', (e) => {
      const ici = e.target.closest('.bloc-charte');
      zone.querySelectorAll('.bloc-charte').forEach((x) => x.classList.toggle('bloc-actif', x === ici));
    });
    const lire = () => { blocs = [...zone.querySelectorAll('.bloc-charte')].map((x) => ({ titre: x.querySelector('input').value, texte: x.querySelector('textarea').value })); };
    const dessiner = (focus) => {
      zone.innerHTML = blocs.map((b, i) => `<fieldset class="bloc-charte">
        <legend>Bloc ${i + 1}</legend>
        <div class="champ"><label for="bc-titre-${i}">Titre</label><input id="bc-titre-${i}" maxlength="150" value="${esc(b.titre)}" placeholder="Ex. : Mots de sécurité"></div>
        <div class="champ"><label for="bc-texte-${i}">Texte</label><textarea data-md id="bc-texte-${i}" rows="7">${esc(b.texte)}</textarea></div>
        <p class="actions-bloc">
          <button type="button" class="lien" data-monter="${i}"${i === 0 ? ' disabled' : ''}>↑ Monter</button>
          <button type="button" class="lien" data-descendre="${i}"${i === blocs.length - 1 ? ' disabled' : ''}>↓ Descendre</button>
          <button type="button" class="lien lien-danger" data-retirer-bloc="${i}">Retirer ce bloc</button>
        </p></fieldset>`).join('') || '<p class="vide">Aucun bloc : ajoutez-en un.</p>';
      const bouger = (i, j) => { lire(); [blocs[i], blocs[j]] = [blocs[j], blocs[i]]; dessiner(j); };
      zone.querySelectorAll('[data-monter]').forEach((b) => { b.onclick = () => bouger(+b.dataset.monter, +b.dataset.monter - 1); });
      zone.querySelectorAll('[data-descendre]').forEach((b) => { b.onclick = () => bouger(+b.dataset.descendre, +b.dataset.descendre + 1); });
      zone.querySelectorAll('[data-retirer-bloc]').forEach((b) => {
        b.onclick = () => {
          lire();
          const x = blocs[+b.dataset.retirerBloc];
          if ((x.titre.trim() || x.texte.trim()) && !confirm(`Retirer le bloc « ${x.titre.trim() || 'sans titre'} » ?`)) return;
          blocs.splice(+b.dataset.retirerBloc, 1);
          dessiner();
        };
      });
      if (focus != null) document.getElementById(`bc-titre-${focus}`)?.focus();
    };
    dessiner();
    document.getElementById('ajouter-bloc').onclick = () => { lire(); blocs.push({ titre: '', texte: '' }); dessiner(blocs.length - 1); };
    const trame = document.getElementById('reprendre-trame');
    if (trame) trame.onclick = () => { if (confirm('Remplacer les blocs en cours d\'édition par la trame proposée ? Rien n\'est publié tant que vous ne cliquez pas sur « Publier ».')) { blocs = MODELE_CHARTE.map((b) => ({ ...b })); dessiner(); } };
    const fc = document.getElementById('form-charte');
    fc.onsubmit = (e) => {
      e.preventDefault();
      lire();
      const propres = blocs.map((b) => ({ titre: b.titre.trim() || null, texte: b.texte.trim() || null })).filter((b) => b.titre || b.texte);
      if (!propres.length) { toast('Écrivez au moins un bloc.', 'erreur'); return; }
      const actuels = charte ? blocsCharte(charte).map((b) => ({ titre: b.titre || null, texte: b.texte || null })) : null;
      if (actuels && JSON.stringify(actuels) === JSON.stringify(propres)) { toast('Rien n\'a changé.'); return; }
      if (charte && !confirm('Publier une nouvelle version ? Tous les inscrits devront l\'accepter à nouveau.')) return;
      action(e.submitter, async () => { await api.publierCharte(propres); await vueCharteOrga(); }, 'Charte publiée.');
    };
    const fr = document.getElementById('form-ref');
    if (fr) fr.onsubmit = (e) => { e.preventDefault(); action(e.submitter, async () => { await api.nommerReferentBienetre(fr.qui.value); await vueCharteOrga(); }, 'Référent nommé.'); };
    vue.querySelectorAll('[data-retirer-ref]').forEach((b) => {
      b.onclick = () => {
        if (!confirm('Retirer ce référent ? Il ne verra plus les signalements du GN.')) return;
        action(b, async () => { await api.retirerReferentBienetre(b.dataset.retirerRef); await vueCharteOrga(); }, 'Référent retiré.');
      };
    });
  }

  return { vueSecurite, vueBienetre, vueCharteOrga, bandeauCharte, estMjPlus, gn };
}
