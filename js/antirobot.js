// Case « Je ne suis pas un robot » (Cloudflare Turnstile : gratuit, sans cookie de suivi) sur la
// connexion, la création de compte et le mot de passe oublié. Active seulement quand une clé de site
// est réglée dans js/config.js ET que la protection est activée dans Supabase (Authentication >
// Attack Protection > Captcha, avec la clé secrète). Sans clé : rien ne s'affiche.
import { TURNSTILE_SITE_KEY } from './config.js?v=79';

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
  const pret = chargerScript().then(() => {
    widget = window.turnstile.render(zone, {
      sitekey: TURNSTILE_SITE_KEY, language: 'fr', theme: 'dark',
      callback: (t) => { jeton = t; },
      'expired-callback': () => { jeton = null; },
      'error-callback': () => { jeton = null; },
    });
  });
  return async () => {
    await pret;
    if (!jeton) throw new Error('Patientez le temps que la case « anti-robots » se valide (ou cochez-la), puis recommencez.');
    const t = jeton;
    jeton = null;
    window.turnstile.reset(widget);
    return t;
  };
}
