// Page publique d'un GN : présentation, infos, équipe orga et documents, sur une seule page.
import { getApi } from './api.js?v=120';
import {
  esc, datesEvenement, compteARebours, joursAvant, texteEnParagraphes, bandeauDemo, completerPied, toast, boutonsFichierHtml, brancherBoutonsFichier,
  niveauRole, gnDeLAdresse, demanderInscription, recrutePnj, modulesActifs, carteMembreHtml, afficherEncarts, gnTermine, lienVitrine,
  charteHtml, fmtDateCourte, CATEGORIES_PARTENAIRE, texteSolidaire,
} from './ui.js?v=120';
import { faqHtml, estJeton } from './inscriptions.js?v=120';

const api = await getApi();
bandeauDemo(api);
completerPied(api);

const retirer = (ancre) => document.querySelectorAll(`a[href$="#${ancre}"], #${ancre}`).forEach((x) => x.remove());

// Fiche « en bref » : dates, lieu, places, tarifs, âge, mode d'inscription
function enBref(ev, nb, nbPnj) {
  const cases = [];
  const ajouter = (titre, valeur, detail) => { if (valeur) cases.push(`<div><dt>${esc(titre)}</dt><dd>${esc(valeur)}${detail ? `<small>${esc(detail)}</small>` : ''}</dd></div>`); };
  ajouter('Quand', datesEvenement(ev));
  ajouter('Où', ev.lieu);
  const reste = (places, n) => (n >= places ? 'Complet · liste d\'attente' : `${places - n} encore libre${places - n > 1 ? 's' : ''}`);
  ajouter('Joueurs', ev.places_max ? `${ev.places_max} places` : 'Places non limitées', ev.places_max ? reste(ev.places_max, nb) : '');
  if (recrutePnj(ev)) ajouter('PNJ', `${ev.places_pnj} places`, reste(ev.places_pnj, nbPnj));
  const tarifs = [ev.prix_joueur && `Joueur : ${ev.prix_joueur}`, recrutePnj(ev) && ev.prix_pnj && `PNJ : ${ev.prix_pnj}`].filter(Boolean);
  if (texteSolidaire(ev)) tarifs.push(texteSolidaire(ev));
  if (tarifs.length) cases.push(`<div><dt>Tarifs</dt><dd>${tarifs.map(esc).join('<br>')}</dd></div>`);
  if (ev.age_min) ajouter('Âge minimum', `${ev.age_min} ans`, 'le premier jour du jeu');
  ajouter('Inscription', ev.inscription_mode === 'invitation' ? 'Sur invitation' : 'Ouverte à tous',
    ev.inscription_mode === 'invitation' ? 'Code à demander à l\'orga' : 'Validée par l\'orga');
  const billet = /^https?:\/\//.test(ev.billetterie_url || '')
    ? `<div><dt>Billetterie</dt><dd><a href="${esc(ev.billetterie_url)}" target="_blank" rel="noopener">Payer en ligne ↗</a></dd></div>` : '';
  return cases.join('') + billet;
}

// Signalement d'une photo de la page souvenir (droit à l'image) : réservé aux personnes connectées
async function brancherSignalements(ev, session) {
  const zone = document.getElementById('souvenir-signalements');
  const afficherMesSignalements = async () => {
    if (!session) {
      zone.innerHTML = '<p class="aide">Vous êtes sur une photo et ne souhaitez pas y être ? <a href="connexion.html">Connectez-vous</a> pour la signaler, ou écrivez à l\'orga par le <a href="contact.html">formulaire de contact</a>.</p>';
      return;
    }
    const mes = await api.mesSignalementsPhotos(ev.id).catch(() => []);
    const ETATS = { nouveau: 'masqué, en attente de l\'orga', retiree: 'retiré par l\'orga', gardee: 'gardé en ligne par l\'orga' };
    zone.innerHTML = mes.length ? `<details class="mes-signalements"><summary>Mes signalements (${mes.length})</summary><ul>${mes.map((x) => `
      <li>${esc(fmtDateCourte(x.created_at))} · ${x.type === 'lien' ? 'lien d\'archives' : 'photo'} : <strong>${esc(ETATS[x.statut] || x.statut)}</strong>${x.reponse ? `<br><small>Réponse de l'orga : ${esc(x.reponse)}</small>` : ''}</li>`).join('')}</ul></details>` : '';
  };
  await afficherMesSignalements();
  document.getElementById('souvenir').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-signaler]');
    if (!b) return;
    e.preventDefault();
    if (!session) {
      toast('Connectez-vous pour signaler une photo (ou passez par le formulaire de contact).', 'erreur');
      document.getElementById('souvenir-signalements').scrollIntoView({ behavior: 'smooth' });
      return;
    }
    const motif = await demanderMotifSignalement(b.dataset.signaler);
    if (!motif) return;
    try {
      await api.signalerPhoto(ev.id, b.dataset.signaler, b.dataset.cible, motif);
      (b.closest('figure') || b.closest('li'))?.remove();
      toast('Merci : c\'est masqué en attendant que l\'orga décide. Vous serez prévenu par e-mail.');
      await afficherMesSignalements();
    } catch (err) {
      toast(err.message, 'erreur');
    }
  });
}

function demanderMotifSignalement(type) {
  const d = document.createElement('dialog');
  d.className = 'dialogue';
  d.innerHTML = `
    <form method="dialog" class="formulaire">
      <h2>Signaler ${type === 'lien' ? 'ce lien d\'archives' : 'cette photo'}</h2>
      <p class="aide">${type === 'lien' ? 'Le lien' : 'La photo'} sera masqué${type === 'lien' ? '' : 'e'} tout de suite de cette page. Un ORGA+ du GN décidera de ${type === 'lien' ? 'le' : 'la'} retirer ou de ${type === 'lien' ? 'le' : 'la'} remettre, et vous préviendra.</p>
      <div class="champ"><label for="motif-signalement">Pourquoi ? <span class="requis">*</span></label>
        <textarea id="motif-signalement" name="motif" rows="4" maxlength="1000" required placeholder="J'y apparais et je n'ai pas donné mon accord / je suis reconnaissable au fond à gauche…"></textarea></div>
      <div class="actions"><button type="button" class="bouton bouton-secondaire" value="annuler">Annuler</button><button class="bouton" value="ok">Signaler</button></div>
    </form>`;
  document.body.appendChild(d);
  return new Promise((ok) => {
    const form = d.querySelector('form');
    d.querySelector('[value=annuler]').onclick = () => d.close('annuler');
    form.onsubmit = (e) => {
      if (e.submitter?.value !== 'ok') return;
      e.preventDefault();
      d.close('ok');
    };
    d.onclose = () => {
      const r = d.returnValue === 'ok' ? form.motif.value.trim() : null;
      d.remove();
      ok(r);
    };
    d.showModal();
  });
}

try {
  const ev = await gnDeLAdresse(api);
  if (!ev) throw Object.assign(new Error('GN introuvable'), { introuvable: true });
  const nom = ev.nom || 'Notre GN';
  const mods = modulesActifs(ev);
  document.title = `${nom} · ForgeRôle`;
  document.getElementById('hero-nom').textContent = nom;
  document.getElementById('hero-sous-titre').textContent = ev.sous_titre || '';
  document.getElementById('hero-date').textContent = [datesEvenement(ev), ev.lieu].filter(Boolean).join(' · ');
  const compte = compteARebours(ev);
  document.getElementById('hero-compte').textContent = compte === 'Événement passé' ? 'GN passé' : compte;
  document.getElementById('presentation-texte').innerHTML = texteEnParagraphes(ev.presentation) || '<p class="vide">Présentation à venir.</p>';
  document.getElementById('infos-texte').innerHTML = texteEnParagraphes(ev.infos_pratiques) || '<p class="vide">Les infos pratiques arrivent bientôt.</p>';

  afficherEncarts(api, document.getElementById('encarts'));
  // association organisatrice, avec un lien vers sa page
  if (ev.association_id) {
    api.listPartenaires().then((l) => {
      const asso = l.find((p) => p.id === ev.association_id && p.actif !== false);
      if (!asso) return;
      const el = document.getElementById('hero-asso');
      el.innerHTML = `Organisé par <a href="${esc(lienVitrine(asso))}">${esc(asso.nom)}</a>`;
      el.hidden = false;
    }).catch(() => {});
  }
  const [session, equipe, docs, nb, nbPnj, discord] = await Promise.all([
    api.getSession(),
    mods.equipe ? api.listEquipe() : [],
    // les documents réservés à des groupes (lot P) ne vont pas sur la page publique
    mods.documents ? api.listDocuments().then((l) => l.filter((d) => !d.cible_groupes)) : [],
    ev.id ? api.nbJoueurs(ev.id) : 0,
    ev.id && recrutePnj(ev) ? api.nbJoueurs(ev.id, 'pnj') : 0,
    ev.id ? api.getDiscord(ev.id).catch(() => null) : null,
  ]);
  // Discord : montré à tous s'il est public, sinon seulement aux membres du GN (la base ne le donne qu'à eux)
  if (/^https:\/\//.test(discord?.url || '')) {
    document.getElementById('discord').hidden = false;
    document.getElementById('discord-lien').href = discord.url;
  }
  // Page souvenir (module) : une fois le GN terminé, mot de l'orga, photos, archives et citations en haut de page.
  // Les photos et liens signalés (droit à l'image) restent masqués tant qu'un ORGA+ n'a pas tranché.
  const souvenir = ev.souvenir;
  if (mods.souvenir && souvenir?.publie && gnTermine(ev)) {
    document.getElementById('souvenir').hidden = false;
    document.getElementById('souvenir-texte').innerHTML = texteEnParagraphes(souvenir.texte || '');
    const boutonSignaler = (type, cible) => `<button type="button" class="lien lien-signaler" data-signaler="${esc(type)}" data-cible="${esc(cible)}" title="Cette photo ne respecte pas mon droit à l'image">⚑ Signaler</button>`;
    document.getElementById('souvenir-photos').innerHTML = (souvenir.photos || []).filter((p) => p.url && !p.masquee).map((p) => `
      <figure><a href="${esc(p.url)}" target="_blank" rel="noopener"><img src="${esc(p.url)}" alt="${esc(p.legende || 'Photo du GN')}" loading="lazy"></a><figcaption>${esc(p.legende || '')} ${boutonSignaler('photo', p.chemin)}</figcaption></figure>`).join('');
    const liens = (souvenir.liens || []).filter((l) => !l.masquee && /^https?:\/\//i.test(l.url || ''));
    document.getElementById('souvenir-liens').innerHTML = liens.length ? `<h3>Archives photos</h3><ul>${liens.map((l) => `
      <li><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.libelle || 'Photos du GN')} ↗</a> ${boutonSignaler('lien', l.url)}</li>`).join('')}</ul>` : '';
    document.getElementById('souvenir-citations').innerHTML = (souvenir.citations || []).map((c) => `
      <blockquote><p>« ${esc(c.texte)} »</p>${c.auteur ? `<footer>${esc(c.auteur)}</footer>` : ''}</blockquote>`).join('');
    document.getElementById('hero-compte').textContent = 'GN terminé · merci à toutes et à tous !';
    brancherSignalements(ev, session);
  }

  // Lot O : FAQ du GN, lien d'un groupe d'amis (?groupe=…) ou invitation personnelle de l'orga (?invitation=…)
  const params = new URLSearchParams(location.search);
  const jetonGroupe = estJeton(params.get('groupe')) ? params.get('groupe') : null;
  const jetonInvit = estJeton(params.get('invitation')) ? params.get('invitation') : null;
  const [faq, groupe, invitation] = await Promise.all([
    ev.id && mods.faq ? api.listFaq(ev.id).catch(() => []) : [],
    jetonGroupe && mods.tablees ? api.tableeInvitation(jetonGroupe).catch(() => null) : null,
    jetonInvit ? api.invitationGn(jetonInvit).catch(() => null) : null,
  ]);
  if (faq.length) {
    document.getElementById('faq').hidden = false;
    document.getElementById('liste-faq').innerHTML = faqHtml(faq);
  } else retirer('faq');
  const groupeOk = groupe && groupe.gn_id === ev.id ? groupe : null;
  const invitOk = invitation && invitation.gn_id === ev.id && (!invitation.utilisee || invitation.par_moi) ? invitation : null;
  const encartInvit = document.getElementById('hero-invitation');
  const montrerEncart = (html) => { encartInvit.innerHTML = html; encartInvit.hidden = false; };
  if (jetonInvit) {
    montrerEncart(!invitOk ? 'Ce lien d\'invitation n\'est plus valable (ou a déjà servi). Demandez-en un nouveau à l\'orga.'
      : `${invitOk.prenom ? `Bonjour ${esc(invitOk.prenom)} : l` : 'L'}'orga vous invite à vous inscrire comme <strong>${invitOk.role === 'pnj' ? 'PNJ' : 'joueur'}</strong>. Votre place est gardée.`);
  } else if (jetonGroupe) {
    montrerEncart(!groupeOk ? 'Ce lien de groupe d\'amis n\'est plus valable : demandez-en un nouveau à vos amis.'
      : `${esc(groupeOk.par || 'Un ami')} vous invite dans son groupe d'amis <strong>« ${esc(groupeOk.nom)} »</strong> (${groupeOk.nb} personne${groupeOk.nb > 1 ? 's' : ''}). En vous inscrivant par ce lien, vous le rejoignez : l'orga saura que vous venez ensemble.`);
  }

  if (session) document.getElementById('lien-espace').textContent = niveauRole(session.profile.role) >= 1 ? 'Espace orga' : 'Mon espace';
  else document.getElementById('lien-espace').href = 'connexion.html';

  if (ev.id) {
    document.getElementById('bref').hidden = false;
    document.getElementById('en-bref').innerHTML = enBref(ev, nb, nbPnj);
  }

  // Équipe orga, sur la même page
  if (!mods.equipe) retirer('equipe');
  else {
    document.getElementById('liste-equipe').innerHTML = equipe.length
      ? equipe.map((m) => `<article class="membre">${carteMembreHtml(m)}</article>`).join('')
      : '<p class="vide">La présentation de l\'équipe arrive bientôt.</p>';
  }

  // Documents publics
  if (mods.documents) {
    const ul = document.getElementById('liste-documents');
    if (!docs.length) {
      ul.innerHTML = '<li class="vide">Aucun document pour l\'instant.</li>';
    } else {
      ul.innerHTML = docs.map((d, i) => `
        <li>
          <div><strong>${esc(d.titre)}</strong>${d.description ? `<p>${esc(d.description)}</p>` : ''}</div>
          ${boutonsFichierHtml(i, d.nom)}
        </li>`).join('');
      brancherBoutonsFichier(ul, docs, api.documentUrl);
    }
  }

  // Partenaires présents (module) : acceptés par l'orga ET par le partenaire, avec un lien vers leur vitrine
  if (ev.id && mods.partenaires) {
    const presents = await api.partenairesDuGn(ev.id).catch(() => []);
    if (presents.length) {
      document.getElementById('partenaires-presents').hidden = false;
      document.getElementById('liste-partenaires-presents').innerHTML = presents.map((p) => `
        <article class="encart-partenaire">
          ${p.logo_url ? `<img src="${esc(p.logo_url)}" alt="" loading="lazy">` : `<span class="encart-initiale" aria-hidden="true">${esc(p.nom.slice(0, 1))}</span>`}
          <div>
            <strong><a href="${esc(lienVitrine(p))}">${esc(p.nom)}</a></strong>
            <small>${esc(p.genre === 'association' ? 'Association' : CATEGORIES_PARTENAIRE[p.categorie] || 'Partenaire')}${p.ville ? ` · ${esc(p.ville)}` : ''}</small>
            ${p.presence ? `<p>${esc(p.presence)}</p>` : p.accroche ? `<p>${esc(p.accroche)}</p>` : ''}
          </div>
        </article>`).join('');
    }
  }

  // Lot N : charte du GN et référents bien-être (noms seulement : leur contact est réservé aux inscrits)
  const [charte, referents] = ev.id && mods.securite ? await Promise.all([api.getCharte(ev.id).catch(() => null), api.referentsBienetre(ev.id).catch(() => [])]) : [null, []];
  if (charte || referents.length) {
    document.getElementById('securite').hidden = false;
    const noms = referents.map((r) => `${r.prenom || ''} ${r.nom || ''}`.trim()).filter(Boolean);
    document.getElementById('securite-referents').textContent = noms.length
      ? `Référent${noms.length > 1 ? 's' : ''} bien-être : ${noms.join(', ')}. Avant, pendant et après le jeu, les inscrits peuvent ${noms.length > 1 ? 'leur' : 'lui'} parler ou ${noms.length > 1 ? 'leur' : 'lui'} faire un signalement confidentiel depuis leur espace.`
      : 'La charte ci-dessous est à accepter pour s\'inscrire.';
    if (charte) {
      document.getElementById('securite-charte').hidden = false;
      document.getElementById('securite-charte-texte').innerHTML = charteHtml(charte);
    }
  }

  // Inscription : bouton en haut et en bas de la page
  if (ev.id && ev.statut === 'publie' && !gnTermine(ev)) {
    const boutons = [document.getElementById('btn-inscription'), document.getElementById('btn-inscription-bas')];
    const statut = document.getElementById('hero-statut');
    const complet = ev.places_max && nb >= ev.places_max;
    const moiDansGn = session ? (await api.listGns()).find((g) => g.id === ev.id) : null;
    document.getElementById('cta-bas').hidden = false;
    boutons[0].hidden = false;
    if (moiDansGn?.inscrit) {
      const equipeOrga = !['joueur', 'pnj'].includes(moiDansGn.mon_role);
      boutons.forEach((b) => {
        b.textContent = 'Ouvrir mon espace';
        b.onclick = () => { api.choisirGn(ev.id); location.href = 'espace.html#accueil'; };
      });
      statut.textContent = equipeOrga ? 'Vous faites partie de l\'équipe.' : 'Vous êtes inscrit à ce GN.';
      document.getElementById('cta-texte').textContent = equipeOrga ? 'Votre espace orga vous attend.' : 'Votre personnage vous attend.';
      // déjà inscrit, venu par le lien d'un groupe d'amis : on le rejoint d'un clic
      if (groupeOk && equipeOrga) montrerEncart('Les groupes d\'amis sont réservés aux joueurs et PNJ : en tant qu\'orga, vous les voyez dans votre espace.');
      else if (groupeOk?.membre) montrerEncart(`Vous êtes déjà dans le groupe d'amis « ${esc(groupeOk.nom)} ».`);
      else if (groupeOk) {
        montrerEncart(`${esc(groupeOk.par || 'Un ami')} vous invite dans son groupe d'amis <strong>« ${esc(groupeOk.nom)} »</strong>. <button type="button" class="bouton bouton-petit" id="rejoindre-groupe">Rejoindre ce groupe</button>`);
        document.getElementById('rejoindre-groupe').onclick = async (e) => {
          e.target.disabled = true;
          try {
            await api.rejoindreTablee(jetonGroupe);
            api.choisirGn(ev.id);
            location.href = 'espace.html#inscription';
          } catch (err) {
            toast(err.message, 'erreur');
            e.target.disabled = false;
          }
        };
      }
      if (invitOk) montrerEncart('Vous êtes déjà inscrit à ce GN : rien de plus à faire.');
    } else if (joursAvant(ev.date_debut) < 0) {
      statut.textContent = 'Le jeu est en cours : les inscriptions sont closes.';
      boutons[0].hidden = true;
      document.getElementById('cta-bas').hidden = true;
    } else {
      const attente = modulesActifs(ev).attente;
      // invité par l'orga (import) : place gardée, même complet
      const libelle = invitOk ? 'Confirmer mon inscription' : complet && !recrutePnj(ev) ? (attente ? 'Rejoindre la liste d\'attente' : 'Complet') : 'S\'inscrire';
      statut.textContent = complet
        ? (recrutePnj(ev) ? `Complet côté joueurs : ${attente ? 'liste d\'attente, ou ' : ''}venez comme PNJ.` : (attente ? 'Complet : les inscriptions passent en liste d\'attente.' : 'Complet : les inscriptions sont fermées.'))
        : (ev.inscription_mode === 'invitation' ? 'Inscription sur invitation.' : '');
      // complet, sans liste d'attente ni place PNJ : plus d'inscription possible
      if (complet && !attente && !recrutePnj(ev) && !invitOk) boutons.forEach((b) => { b.disabled = true; });
      if (invitOk) statut.textContent = 'Invitation de l\'orga : votre place est gardée.';
      boutons.forEach((b) => {
        b.textContent = libelle;
        b.onclick = async () => {
          const reponse = await demanderInscription(api, ev, { invitation: invitOk, profil: session?.profile });
          if (!reponse) return;
          const { infos, ...reste } = reponse;
          const choix = { ...reste, invitation: invitOk ? jetonInvit : null, groupe: groupeOk ? jetonGroupe : null };
          if (!session) {
            // l'inscription se termine après la connexion ou la création du compte
            localStorage.setItem('forge-inscrire', JSON.stringify({ id: ev.id, ...choix }));
            api.choisirGn(ev.id);
            location.href = `connexion.html?inscription=${encodeURIComponent(ev.nom)}`;
            return;
          }
          try {
            if (infos) { await api.saveProfile(session.user.id, infos); Object.assign(session.profile, infos); }
            const r = await api.rejoindreGn(ev.id, choix);
            if (r?.erreurGroupe) alert(`Vous êtes bien inscrit, mais vous n'avez pas pu rejoindre le groupe d'amis : ${r.erreurGroupe}`);
            if (r?.erreurSolidaire) alert(`Vous êtes bien inscrit, mais votre demande de PAF solidaire n'est pas partie : ${r.erreurSolidaire}`);
            api.choisirGn(ev.id);
            location.href = 'espace.html#inscription';
          } catch (e) {
            toast(e.message, 'erreur');
          }
        };
      });
    }
  }
  // arrivée directe sur une ancre (#equipe…) une fois la page remplie
  if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
} catch (e) {
  if (e.introuvable) {
    document.title = 'GN introuvable · ForgeRôle';
    document.getElementById('hero-nom').textContent = 'GN introuvable';
    document.getElementById('hero-sous-titre').textContent = 'Ce GN n\'existe pas ou n\'est pas encore publié.';
    document.querySelectorAll('.entete nav a[href^="#"]').forEach((a) => a.remove());
    document.querySelector('main').innerHTML = '<p><a class="bouton" href="index.html">Voir tous les GN</a> <a class="bouton bouton-secondaire" href="calendrier.html">Calendrier</a></p>';
  } else {
    console.error(e);
    toast('Impossible de charger le site : ' + e.message, 'erreur');
  }
}
