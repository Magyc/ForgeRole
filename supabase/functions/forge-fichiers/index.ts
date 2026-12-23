// Fonction serveur « forge-fichiers » : donne au site des adresses signées vers Cloudflare R2.
// Elle vérifie d'abord les droits de la personne connectée avec la même règle SQL que
// Supabase Storage (public.droit_fichier), puis signe l'adresse (valable peu de temps).
// Corps attendu : { action: 'lire' | 'televerser' | 'supprimer', bucket, chemins: string[], tailles?: number[], nom? }
// Les envois sont aussi comptés (public.reserver_stockage) pour ne jamais dépasser l'offre gratuite de R2.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { objet, r2Actif, signer, supprimer } from '../_commun/r2.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const ESPACES = ['bg', 'documents', 'mj', 'photos'];
// Type donné à chaque fichier, d'après son extension. Tout le reste est un simple téléchargement :
// aucun fichier déposé ne peut s'ouvrir comme une page web sur l'adresse des fichiers de ForgeRôle.
const TYPES: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', avif: 'image/avif', heic: 'image/heic',
  pdf: 'application/pdf', txt: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8', csv: 'text/csv; charset=utf-8',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', m4a: 'audio/mp4', mp4: 'video/mp4', webm: 'video/webm',
  doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet', zip: 'application/zip',
};
const REFUSES = /\.(html?|xhtml?|xht|shtml|mht|mhtml|svgz?|xml|xsl|xslt|m?js|css|swf|hta|php)$/i;
const typeDe = (chemin: string) => TYPES[chemin.split('/').pop()!.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] ?? ''] ?? 'application/octet-stream';
const OPERATION: Record<string, string> = { lire: 'lire', televerser: 'ecrire', supprimer: 'supprimer' };

const reponse = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (!r2Actif) return reponse({ error: 'Le stockage R2 n\'est pas configuré.' }, 503);
  try {
    const { action, bucket, chemins, tailles, nom } = await req.json();
    if (!OPERATION[action] || !ESPACES.includes(bucket) || !Array.isArray(chemins) || !chemins.length || chemins.length > 200
      // les documents publics se lisent directement à leur adresse publique
      || (action === 'lire' && bucket === 'documents')) {
      return reponse({ error: 'Demande invalide.' }, 400);
    }
    if (action === 'televerser' && chemins.some((c) => typeof c !== 'string' || REFUSES.test(c))) {
      return reponse({ error: 'Ce type de fichier n’est pas accepté (page web, SVG, script). Envoyez plutôt un PDF, une image ou un document.' }, 400);
    }
    // client « au nom de » la personne connectée : les règles de la base s'appliquent
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
      auth: { persistSession: false },
    });
    // client du serveur, pour tenir le compte du stockage (tables fermées au public)
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false },
    });
    const { data: droits, error } = await sb.rpc('droits_fichiers', { b: bucket, chemins, op: OPERATION[action] });
    if (error) throw error;
    // en lecture, un fichier interdit donne simplement une adresse vide (comme Supabase Storage)
    if (!droits || (action !== 'lire' && droits.some((ok: boolean) => !ok)) || !droits.some(Boolean)) {
      return reponse({ error: 'Accès refusé à ce fichier.' }, 403);
    }

    if (action === 'supprimer') {
      await Promise.all(chemins.map((c: string) => supprimer(objet(bucket, c))));
      await admin.rpc('liberer_stockage', { espace: bucket, chemins });
      return reponse({ ok: true });
    }
    if (action === 'televerser') {
      const { data: refus, error: e } = await admin.rpc('reserver_stockage', {
        u: (await sb.auth.getUser()).data.user?.id ?? null, espace: bucket, chemins,
        tailles: Array.isArray(tailles) ? tailles.map((t) => (Number.isFinite(t) ? Math.ceil(t) : null)) : [],
      });
      if (e) throw e;
      if (refus) return reponse({ error: refus }, 409);
    } else if (!(await admin.rpc('compter_lectures', { n: droits.filter(Boolean).length })).data) {
      return reponse({ error: 'Limite mensuelle de lectures atteinte : les fichiers reviennent le mois prochain. Prévenez l\'administrateur.' }, 429);
    }
    const urls = await Promise.all(chemins.map((c: string, i: number) => (!droits[i] ? null : action === 'lire'
      ? signer(objet(bucket, c), 'GET', 3600, nom || undefined)
      : signer(objet(bucket, c), 'PUT', 600, undefined, typeDe(c)))));
    return reponse(action === 'televerser' ? { urls, types: chemins.map(typeDe) } : { urls });
  } catch (e) {
    console.error(e);
    return reponse({ error: 'Erreur du serveur de fichiers.' }, 500);
  }
});
