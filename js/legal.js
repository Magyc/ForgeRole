// Pages légales : complète les infos de l'éditeur à partir des réglages du super admin.
// Tant qu'aucun n° RNA ou SIREN n'est renseigné, l'éditeur est un particulier non professionnel.
import { getApi } from './api.js?v=122';
import { bandeauDemo, completerPied } from './ui.js?v=122';

const api = await getApi();
bandeauDemo(api);
completerPied(api);
const reglages = await api.getReglages().catch(() => ({}));
const editeur = reglages.asso_rna ? 'association' : 'particulier';
document.querySelectorAll('[data-editeur]').forEach((el) => { el.hidden = el.dataset.editeur !== editeur; });
document.querySelectorAll('[data-si-r]').forEach((el) => { el.hidden = !reglages[el.dataset.siR]; });
document.querySelectorAll('[data-sauf-r]').forEach((el) => { el.hidden = !!reglages[el.dataset.saufR]; });
document.querySelectorAll('[data-r]').forEach((el) => {
  const v = reglages[el.dataset.r];
  if (!v) return;
  if (/email/.test(el.dataset.r)) {
    const a = document.createElement('a');
    a.href = `mailto:${v}`;
    a.textContent = v;
    el.replaceChildren(a);
  } else {
    el.textContent = v;
  }
});
