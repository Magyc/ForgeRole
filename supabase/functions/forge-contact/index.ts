// Fonction serveur « forge-contact » : reçoit le formulaire de contact public (visiteur sans compte),
// vérifie la case anti-robots Cloudflare Turnstile auprès de Cloudflare, puis enregistre la demande.
// La base n'accepte plus une demande anonyme envoyée directement par le navigateur (public.envoyer_demande) :
// sans cette fonction, un robot pouvait remplir le formulaire en boucle et épuiser les e-mails du jour.
// Sans secret TURNSTILE_SECRET (version de test), la vérification est sautée.
import { createClient } from 'npm:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reponse = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const SECRET = Deno.env.get('TURNSTILE_SECRET');
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

async function humain(jeton: unknown, ip: string | null) {
  if (!SECRET) return true;
  if (typeof jeton !== 'string' || !jeton || jeton.length > 4096) return false;
  const corps = new URLSearchParams({ secret: SECRET, response: jeton });
  if (ip) corps.set('remoteip', ip);
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: corps });
  const d = await r.json().catch(() => ({}));
  return d.success === true;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reponse({ error: 'Demande invalide.' }, 405);
  try {
    const { motif, nom, email, sujet, message, details, jeton } = await req.json();
    const ip = req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for')?.split(',')[0].trim() || null;
    if (!(await humain(jeton, ip))) {
      return reponse({ error: 'La vérification anti-robots a échoué : cochez la case puis renvoyez le formulaire.' }, 403);
    }
    const { data, error } = await sb.rpc('envoyer_demande', {
      motif, nom, email, sujet: sujet || null, message, details: details || {}, gn: null,
    });
    // message d'erreur de la base (limites du jour, champ invalide) : il s'adresse au visiteur
    if (error) return reponse({ error: error.message }, 400);
    return reponse({ id: data });
  } catch (e) {
    console.error(e);
    return reponse({ error: 'Erreur du serveur : réessayez dans un moment.' }, 500);
  }
});
