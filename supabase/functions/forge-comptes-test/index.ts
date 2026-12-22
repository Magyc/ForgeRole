// Fonction serveur « forge-comptes-test » (version de test seulement, jamais déployée sur le vrai site) :
// ouvre un compte fictif (@forgerole-test.invalid) sans mot de passe. Elle rend un jeton à usage unique
// que le navigateur échange contre une session. Réservée à l'Admin ForgeRôle connecté avec sa double
// authentification (menu « Changer de compte »), et aux tests automatiques pendant qu'ils tournent
// (jeton tiré au sort par le workflow dans forge_secrets, retiré à la fin).
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reponse = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const ADMIN_FICTIF = 'admin.fictif@forgerole-test.invalid';

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});
const secret = async (cle: string) =>
  (await admin.from('forge_secrets').select('valeur').eq('cle', cle).maybeSingle()).data?.valeur as string | undefined;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reponse({ error: 'Demande invalide.' }, 405);
  try {
    // garde-fou : seulement sur une base qui contient les données fictives
    if (!(await secret('donnees_test_version'))) return reponse({ error: 'Réservé à la version de test.' }, 403);
    const { email } = await req.json();
    if (typeof email !== 'string' || !/^[a-z.]+@forgerole-test\.invalid$/.test(email)) return reponse({ error: 'Compte fictif inconnu.' }, 400);

    const jeton = req.headers.get('x-forge-tests');
    const tests = !!jeton && jeton.length >= 32 && jeton === (await secret('jeton_tests'));
    if (!tests) {
      const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
        global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
        auth: { persistSession: false },
      });
      const { data: ok } = await sb.rpc('is_super_admin');
      if (ok !== true || email === ADMIN_FICTIF) return reponse({ error: 'Réservé à l’Admin ForgeRôle.' }, 403);
    }
    // le compte doit exister : generateLink en créerait un nouveau
    const { data: compte } = await admin.from('coordonnees').select('id').eq('email', email).maybeSingle();
    if (!compte) return reponse({ error: 'Compte fictif inconnu.' }, 404);
    const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
    if (error) throw error;
    return reponse({ token_hash: data.properties.hashed_token });
  } catch (e) {
    console.error(e);
    return reponse({ error: 'Erreur du serveur : réessayez dans un moment.' }, 500);
  }
});
