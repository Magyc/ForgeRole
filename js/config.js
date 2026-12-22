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
const TURNSTILE_PROD = '0x4AAAAAAG6dsRlk_N3uXXSL';
// Bot Discord : une application Discord par version (« ForgeRôle » et « ForgeRôle Test »).
// Application ID et Public Key (onglet General Information) : publics. Vide = bot pas encore branché.
// Le jeton du bot et le secret client sont des secrets GitHub, jamais ici.
const DISCORD_APP_PROD = '1584526551192707215';
const DISCORD_CLE_PROD = '0321f19b59347b8038c2ab90250bd68d3a93a33f973ce89b2caaf2f51c378ebe';
const DISCORD_APP_TEST = '1584525566726512703';
const DISCORD_CLE_TEST = '328344bd2a566d23b2572f1900012542f88bff6bab3bc50dd1a2db28195ecfc5';
// test.forgerole.fr (ou l'adresse workers.dev du site de test) = version de test
export const VERSION_TEST = /^(test|forgerole-test)\./.test(location.hostname);
export const SUPABASE_URL = VERSION_TEST ? URL_TEST : URL_PROD;
export const SUPABASE_ANON_KEY = VERSION_TEST ? CLE_TEST : CLE_PROD;
export const R2_PUBLIC_URL = VERSION_TEST ? `${FICHIERS}/test` : FICHIERS;
// Adresses où le site reste en MODE DÉMO même si Supabase est configuré :
// la copie GitHub Pages sert de bac à sable.
export const DEMO_SUR = ['github.io', 'localhost', '127.0.0.1'];
// (ni sur la version de test, ni en démo : pas de vrai compte à protéger)
export const TURNSTILE_SITE_KEY = VERSION_TEST || DEMO_SUR.some((h) => location.hostname === h || location.hostname.endsWith(`.${h}`)) ? '' : TURNSTILE_PROD;
export const DISCORD_APP_ID = VERSION_TEST ? DISCORD_APP_TEST : DISCORD_APP_PROD;
// Droits demandés à l'invitation du bot : sur le Discord d'un GN, voir les salons, écrire, intégrer des liens,
// lire l'historique, mentionner les rôles, gérer les rôles, gérer et créer les événements ;
// sur celui de ForgeRôle, administrateur (il crée salons et rôles)
export const DISCORD_PERMISSIONS_GN = '17601044630528';
export const DISCORD_PERMISSIONS_FORGE = '8';
