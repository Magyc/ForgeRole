// Mode clair ou sombre et thème de couleurs. Chargé dans l'en-tête de chaque page, avant l'affichage,
// pour que la page n'apparaisse jamais un instant dans l'autre mode. Les couleurs sont dans css/style.css.
// Les choix sont gardés dans ce navigateur (un par appareil) : ils marchent aussi sans être connecté.
(() => {
  const CLE_MODE = 'forge.mode'; // 'sombre' (par défaut), 'clair' ou 'auto' (comme l'appareil)
  const CLE_THEME = 'forge.theme'; // thème des pages ForgeRôle ; les pages d'un GN gardent celui du GN
  const racine = document.documentElement;
  const appareilClair = window.matchMedia('(prefers-color-scheme: light)');
  // le mode clair fonce les couleurs des GN pour qu'elles restent lisibles : il faut un navigateur récent
  const possible = !!window.CSS?.supports?.('color', 'oklch(from red min(l, .5) c h)');
  const lire = (cle) => { try { return localStorage.getItem(cle); } catch { return null; } };
  const ecrire = (cle, v) => { try { localStorage.setItem(cle, v); } catch { /* navigation privée */ } };
  // gardés aussi en mémoire : si le navigateur refuse l'enregistrement, le choix vaut pour la page ouverte
  let mode = ['clair', 'auto'].includes(lire(CLE_MODE)) ? lire(CLE_MODE) : 'sombre';
  let theme = /^[a-z]+$/.test(lire(CLE_THEME) || '') ? lire(CLE_THEME) : 'sombre';
  let themeGn = null;

  const estClair = () => possible && (mode === 'clair' || (mode === 'auto' && appareilClair.matches));
  function appliquer() {
    racine.dataset.mode = estClair() ? 'clair' : 'sombre';
    racine.dataset.ambiance = themeGn || theme;
    document.querySelectorAll('.bascule-mode').forEach(dessinerBouton);
  }
  function dessinerBouton(b) {
    const libelle = estClair() ? 'Passer en mode sombre' : 'Passer en mode clair';
    b.textContent = estClair() ? '☾' : '☀';
    b.title = libelle;
    b.setAttribute('aria-label', libelle);
  }

  window.forgeTheme = {
    possible,
    mode: () => mode,
    theme: () => theme,
    choisirMode(m) { mode = m; ecrire(CLE_MODE, m); appliquer(); document.dispatchEvent(new CustomEvent('forge-mode')); },
    choisirTheme(t) { theme = t; ecrire(CLE_THEME, t); appliquer(); },
    // thème imposé par la page d'un GN (null : retour au thème choisi par la personne)
    themeDuGn(t) { themeGn = t; appliquer(); },
  };
  appliquer();
  appareilClair.addEventListener?.('change', appliquer);
  // réglage changé dans un autre onglet
  window.addEventListener('storage', (e) => {
    if (e.key === CLE_MODE) mode = e.newValue || 'sombre';
    else if (e.key === CLE_THEME) theme = e.newValue || 'sombre';
    else return;
    appliquer();
  });

  // Bouton soleil / lune dans l'en-tête de toutes les pages
  document.addEventListener('DOMContentLoaded', () => {
    const zone = possible && (document.getElementById('compte-menu') || document.querySelector('.entete nav, .entete .utilisateur'));
    if (!zone) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'bascule-mode';
    b.onclick = () => window.forgeTheme.choisirMode(estClair() ? 'sombre' : 'clair');
    dessinerBouton(b);
    zone.appendChild(b);
  });
})();
