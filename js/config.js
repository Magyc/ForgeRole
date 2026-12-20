// =====================================================================
//  Configuration du site
//  Deux versions en ligne, chacune avec sa propre base Supabase :
//   - production : forgerole.fr (les vrais comptes)
//   - test       : test.forgerole.fr (données fictives, pour essayer
//                  les nouveautés avant de les passer en production)
//  Une base laissée vide (URL et clé '') = MODE DÉMO (données fictives
//  enregistrées seulement dans votre navigateur).
//  Les URL et clés « publishable » sont publiques : jamais de clé secrète ici.
// =====================================================================
const URL_PROD = 'https://bpllhttcrjpulggwovrt.supabase.co';
const CLE_PROD = 'sb_publishable_QV-NaQKc4EgfT0VgyT4xCg_pZSRl20E';
const URL_TEST = 'https://dexvyltqtnsnspktxhmo.supabase.co';
const CLE_TEST = 'sb_publishable_LQyczZYU5aNWeHG2t8TWYw_7tYkLPCr';
// Fichiers publics (bucket Cloudflare R2 « forge-public ») ; la version de test range les siens sous test/
const FICHIERS = 'https://fichiers.forgerole.fr';

// Anti-robots (Cloudflare Turnstile) de la vraie version : clé de SITE (publique), vide = désactivé.
// À activer en même temps dans Supabase (Authentication > Attack Protection > Captcha, clé secrète).
// La version de test reste sans anti-robots (le menu « Changer de compte » doit pouvoir se connecter).
const TURNSTILE_PROD = '';
// test.forgerole.fr (ou l'adresse workers.dev du site de test) = version de test
export const VERSION_TEST = /^(test|forgerole-test)\./.test(location.hostname);
export const SUPABASE_URL = VERSION_TEST ? URL_TEST : URL_PROD;
export const SUPABASE_ANON_KEY = VERSION_TEST ? CLE_TEST : CLE_PROD;
export const R2_PUBLIC_URL = VERSION_TEST ? `${FICHIERS}/test` : FICHIERS;
// Adresses où le site reste en MODE DÉMO même si Supabase est configuré :
// la copie GitHub Pages sert de bac à sable.
export const DEMO_SUR = ['github.io', 'localhost', '127.0.0.1'];
export const TURNSTILE_SITE_KEY = VERSION_TEST ? '' : TURNSTILE_PROD;
