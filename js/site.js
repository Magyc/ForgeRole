// Page publique d'un GN : présentation, infos, équipe orga et documents, sur une seule page.
import { getApi } from './api.js?v=59';
import {
  esc, datesEvenement, compteARebours, texteEnParagraphes, bandeauDemo, toast, boutonsFichierHtml, brancherBoutonsFichier,
  niveauRole, gnDeLAdresse, demanderInscription, recrutePnj, modulesActifs, carteMembreHtml, afficherEncarts, gnTermine, lienVitrine,
  charteHtml,
} from './ui.js?v=59';

const api = await getApi();
bandeauDemo(api);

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
  if (tarifs.length) cases.push(`<div><dt>Tarifs</dt><dd>${tarifs.map(esc).join('<br>')}</dd></div>`);
  if (ev.age_min) ajouter('Âge minimum', `${ev.age_min} ans`, 'le premier jour du jeu');
  ajouter('Inscription', ev.inscription_mode === 'invitation' ? 'Sur invitation' : 'Ouverte à tous',
    ev.inscription_mode === 'invitation' ? 'Code à demander à l\'orga' : 'Validée par l\'orga');
  const billet = /^https?:\/\//.test(ev.billetterie_url || '')
    ? `<div><dt>Billetterie</dt><dd><a href="${esc(ev.billetterie_url)}" target="_blank" rel="noopener">Payer en ligne ↗</a></dd></div>` : '';
  return cases.join('') + billet;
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

  // Page souvenir (module) : une fois le GN terminé, mot de l'orga, photos et citations en haut de page
  const souvenir = ev.souvenir;
  if (mods.souvenir && souvenir?.publie && gnTermine(ev)) {
    document.getElementById('souvenir').hidden = false;
    document.getElementById('souvenir-texte').innerHTML = texteEnParagraphes(souvenir.texte || '');
    document.getElementById('souvenir-photos').innerHTML = (souvenir.photos || []).filter((p) => p.url).map((p) => `
      <figure><a href="${esc(p.url)}" target="_blank" rel="noopener"><img src="${esc(p.url)}" alt="${esc(p.legende || 'Photo du GN')}" loading="lazy"></a>${p.legende ? `<figcaption>${esc(p.legende)}</figcaption>` : ''}</figure>`).join('');
    document.getElementById('souvenir-citations').innerHTML = (souvenir.citations || []).map((c) => `
      <blockquote><p>« ${esc(c.texte)} »</p>${c.auteur ? `<footer>${esc(c.auteur)}</footer>` : ''}</blockquote>`).join('');
    document.getElementById('hero-compte').textContent = 'GN terminé · merci à toutes et à tous !';
  }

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
    mods.documents ? api.listDocuments() : [],
    ev.id ? api.nbJoueurs(ev.id) : 0,
    ev.id && recrutePnj(ev) ? api.nbJoueurs(ev.id, 'pnj') : 0,
    ev.id ? api.getDiscord(ev.id).catch(() => null) : null,
  ]);
  // Discord : montré à tous s'il est public, sinon seulement aux membres du GN (la base ne le donne qu'à eux)
  if (/^https:\/\//.test(discord?.url || '')) {
    document.getElementById('discord').hidden = false;
    document.getElementById('discord-lien').href = discord.url;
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
  if (ev.id && ev.statut === 'publie' && compte !== 'Événement passé') {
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
    } else {
      const attente = modulesActifs(ev).attente;
      const libelle = complet && !recrutePnj(ev) ? (attente ? 'Rejoindre la liste d\'attente' : 'Complet') : 'S\'inscrire';
      statut.textContent = complet
        ? (recrutePnj(ev) ? `Complet côté joueurs : ${attente ? 'liste d\'attente, ou ' : ''}venez comme PNJ.` : (attente ? 'Complet : les inscriptions passent en liste d\'attente.' : 'Complet : les inscriptions sont fermées.'))
        : (ev.inscription_mode === 'invitation' ? 'Inscription sur invitation.' : '');
      // complet, sans liste d'attente ni place PNJ : plus d'inscription possible
      if (complet && !attente && !recrutePnj(ev)) boutons.forEach((b) => { b.disabled = true; });
      boutons.forEach((b) => {
        b.textContent = libelle;
        b.onclick = async () => {
          const choix = await demanderInscription(api, ev);
          if (!choix) return;
          if (!session) {
            // l'inscription se termine après la connexion ou la création du compte
            localStorage.setItem('forge-inscrire', JSON.stringify({ id: ev.id, ...choix }));
            api.choisirGn(ev.id);
            location.href = `connexion.html?inscription=${encodeURIComponent(ev.nom)}`;
            return;
          }
          try {
            await api.rejoindreGn(ev.id, choix);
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
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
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
