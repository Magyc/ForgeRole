// Page publique « Soutenir ForgeRôle » : coûts du site, jauge des dons, lien HelloAsso, remerciements.
// N'existe que si l'admin ForgeRôle a allumé « Dons et soutien » dans les Réglages du site.
import { getApi } from './api.js?v=109';
import { esc, bandeauDemo, completerPied, texteEnParagraphes, donsActifs, jaugeDonsHtml, euros, objectifDons } from './ui.js?v=109';

const api = await getApi();
bandeauDemo(api);
const r = await completerPied(api);
const zone = document.getElementById('soutien');
const session = await api.getSession().catch(() => null);
if (session) {
  const a = document.getElementById('lien-espace');
  a.textContent = 'Mon espace';
  a.href = 'espace.html';
}

if (!donsActifs(r)) {
  zone.innerHTML = '<p class="vide">ForgeRôle ne reçoit pas de dons pour le moment. Merci de votre intérêt !</p><p><a href="index.html">Retour à l\'accueil</a></p>';
} else {
  const couts = (Array.isArray(r.dons_couts) ? r.dons_couts : []).filter((c) => c?.libelle);
  const lien = /^https?:\/\//.test(r.don_url || '') ? r.don_url : '';
  const donateurs = (Array.isArray(r.dons_donateurs) ? r.dons_donateurs : []).map((n) => String(n || '').trim()).filter(Boolean);
  zone.innerHTML = `
    <p class="intro">${esc(r.don_texte || 'ForgeRôle est gratuit et sans publicité. S\'il vous rend service, vous pouvez aider à le faire vivre.')}</p>
    ${jaugeDonsHtml(r)}
    ${lien ? `<p class="soutien-action"><a class="bouton" href="${esc(lien)}" target="_blank" rel="noopener">Faire un don sur HelloAsso ↗</a></p>
      <p class="aide">Le paiement se fait sur HelloAsso : ForgeRôle ne voit ni ne garde aucune donnée bancaire. HelloAsso peut vous proposer une « contribution volontaire » à son propre fonctionnement : elle est facultative, vous pouvez la mettre à 0.</p>`
      : '<p class="aide">Le lien de dons arrive bientôt.</p>'}
    ${couts.length ? `
    <section class="carte">
      <h2>Ce que coûte ForgeRôle${r.dons_periode ? ` (${esc(r.dons_periode)})` : ''}</h2>
      <table class="tableau tableau-couts"><tbody>
        ${couts.map((c) => `<tr><td>${esc(c.libelle)}</td><td class="nombre">${euros(c.montant)}</td></tr>`).join('')}
      </tbody><tfoot><tr><th>Total</th><th class="nombre">${euros(objectifDons(r))}</th></tr></tfoot></table>
      <p class="aide">Tout le reste (temps de développement, modération, aide aux orgas) est bénévole. Quand les coûts sont couverts, le surplus sert l'année suivante.</p>
    </section>` : ''}
    ${r.dons_merci || donateurs.length ? `
    <section class="carte">
      <h2>Merci</h2>
      ${r.dons_merci ? texteEnParagraphes(r.dons_merci) : ''}
      ${donateurs.length ? `<p class="aide">Ils et elles ont soutenu ForgeRôle et ont accepté d'être nommés :</p><ul class="donateurs">${donateurs.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : ''}
    </section>` : ''}`;
}
