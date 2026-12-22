// Case « Je ne suis pas un robot » (Cloudflare Turnstile : gratuit, sans cookie de suivi) sur la
// connexion, la création de compte et le mot de passe oublié. Active seulement quand une clé de site
// est réglée dans js/config.js ET que la protection est activée dans Supabase (Authentication >
// Attack Protection > Captcha, avec la clé secrète). Sans clé : rien ne s'affiche.
import { TURNSTILE_SITE_KEY, VERSION_TEST } from './config.js?v=110';

let script = null;
function chargerScript() {
  script ||= new Promise((ok, ko) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = ok;
    s.onerror = () => ko(new Error('La vérification anti-robots n\'a pas pu se charger. Vérifiez votre connexion, ou autorisez challenges.cloudflare.com dans votre bloqueur.'));
    document.head.append(s);
  });
  return script;
}

export const antiRobotActif = () => !!TURNSTILE_SITE_KEY;

// Ajoute la case avant le bouton d'envoi du formulaire. Renvoie une fonction qui donne
// le jeton à joindre à la demande (un jeton ne sert qu'une fois : la case se réarme ensuite).
export function brancherAntiRobot(form) {
  if (!antiRobotActif()) return async () => undefined;
  const zone = document.createElement('div');
  zone.className = 'anti-robot';
  form.querySelector('[type=submit]').before(zone);
  let widget = null;
  let jeton = null;
  let panne = false;
  const pret = chargerScript().then(() => {
    widget = window.turnstile.render(zone, {
      sitekey: TURNSTILE_SITE_KEY, language: 'fr', theme: document.documentElement.dataset.mode === 'clair' ? 'light' : 'dark',
      callback: (t) => { jeton = t; },
      'expired-callback': () => { jeton = null; },
      'error-callback': () => { jeton = null; panne = true; },
    });
  });
  pret.catch(() => {}); // l'erreur s'affiche à l'envoi du formulaire
  return async () => {
    // version de test : si la case ne marche pas (adresse pas encore autorisée chez Cloudflare), c'est Supabase qui tranche
    if (VERSION_TEST) await pret.catch(() => { panne = true; });
    else await pret;
    if (!jeton && panne && VERSION_TEST) return undefined;
    if (!jeton) throw new Error('Patientez le temps que la case « anti-robots » se valide (ou cochez-la), puis recommencez.');
    const t = jeton;
    jeton = null;
    window.turnstile.reset(widget);
    return t;
  };
}

// Pour une action isolée qui passe par l'authentification (ex. l'admin envoie un lien de mot de passe
// à quelqu'un) : petite fenêtre avec la case anti-robots. Renvoie le jeton, undefined si la protection
// est désactivée, ou null si la personne annule.
export async function demanderJetonAntiRobot(titre) {
  if (!antiRobotActif()) return undefined;
  const d = document.createElement('dialog');
  d.className = 'dialogue';
  d.innerHTML = `
    <form class="formulaire">
      <h2></h2>
      <p>Une dernière vérification anti-robots avant l'envoi.</p>
      <div class="actions"><button type="button" class="bouton bouton-secondaire" data-annuler>Annuler</button><button type="submit" class="bouton">Envoyer</button></div>
    </form>`;
  d.querySelector('h2').textContent = titre;
  document.body.appendChild(d);
  const form = d.querySelector('form');
  const jeton = brancherAntiRobot(form);
  return new Promise((ok) => {
    let resultat = null;
    d.querySelector('[data-annuler]').onclick = () => d.close();
    form.onsubmit = async (e) => {
      e.preventDefault();
      try { resultat = await jeton(); d.close(); } catch (err) { alert(err.message); }
    };
    d.onclose = () => { d.remove(); ok(resultat); };
    d.showModal();
  });
}
