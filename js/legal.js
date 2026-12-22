// Pages légales : complète les infos de l'association à partir des réglages du super admin.
import { getApi } from './api.js?v=105';
import { bandeauDemo, completerPied } from './ui.js?v=105';

const api = await getApi();
bandeauDemo(api);
completerPied(api);
const reglages = await api.getReglages().catch(() => ({}));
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
