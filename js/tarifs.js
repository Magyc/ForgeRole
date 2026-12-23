// Page publique « Tarifs » : formules des partenaires et des associations (forfait d'encart, adhésion…).
// N'existe que si l'admin ForgeRôle a allumé « Abonnements partenaires et associations ».
import { getApi } from './api.js?v=117';
import { esc, bandeauDemo, completerPied, texteEnParagraphes, abonnementsActifs, POUR_TARIF } from './ui.js?v=117';

const api = await getApi();
bandeauDemo(api);
const r = await completerPied(api);
const zone = document.getElementById('tarifs');
const session = await api.getSession().catch(() => null);
if (session) {
  const a = document.getElementById('lien-espace');
  a.textContent = 'Mon espace';
  a.href = 'espace.html';
}

const carte = (t) => `
  <article class="carte tarif">
    <h3>${esc(t.nom)}</h3>
    <p class="tarif-prix">${esc(t.prix || 'Sur demande')}</p>
    <p><span class="etiquette">${esc(POUR_TARIF[t.pour || 'tous'])}</span>${t.encart ? ' <span class="etiquette ok">Encart sur les pages publiques</span>' : ''}</p>
    ${t.description ? texteEnParagraphes(t.description) : ''}
  </article>`;

if (!abonnementsActifs(r)) {
  zone.innerHTML = `<p>La page de chaque partenaire et de chaque association est gratuite sur ForgeRôle.</p>
    <p><a class="bouton" href="contact.html?motif=partenariat">Apparaître dans l'annuaire</a></p>`;
} else {
  const formules = (Array.isArray(r.tarifs) ? r.tarifs : []).filter((t) => t?.nom);
  const groupe = (genre, titre) => {
    const l = formules.filter((t) => (t.pour || 'tous') === genre);
    return l.length ? `<h2>${esc(titre)}</h2><div class="grille-tarifs">${l.map(carte).join('')}</div>` : '';
  };
  zone.innerHTML = `
    ${r.tarifs_texte ? texteEnParagraphes(r.tarifs_texte) : '<p>La page de chaque partenaire et de chaque association dans l\'annuaire est gratuite. Les formules ci-dessous ajoutent une mise en avant ou une adhésion, et aident à payer le site.</p>'}
    ${groupe('partenaire', 'Pour les partenaires')}${groupe('association', 'Pour les associations')}${groupe('tous', 'Pour tous')}
    ${formules.length ? '' : '<p class="vide">Les formules arrivent bientôt.</p>'}
    <section class="carte">
      <h2>Comment ça marche</h2>
      <ul>
        <li>Écrivez-nous pour créer votre vitrine (gratuite), puis choisissez une formule.</li>
        <li>Le paiement se fait sur HelloAsso : ForgeRôle ne voit ni ne garde aucune donnée bancaire.</li>
        <li>Dès le paiement reçu, l'équipe active votre formule. Votre état d'abonnement et sa date de fin sont dans « Ma vitrine ».</li>
        <li>Un rappel vous est envoyé par e-mail 30 jours avant la fin. Sans renouvellement, l'encart s'arrête tout seul, mais votre vitrine reste en ligne.</li>
        <li>Les encarts n'apparaissent que sur les pages publiques, jamais dans les espaces des joueurs ou des orgas, et sans aucun cookie ni suivi des clics.</li>
      </ul>
      <p><a class="bouton" href="contact.html?motif=partenariat">Nous écrire</a></p>
    </section>`;
}
