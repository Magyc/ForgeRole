// Accès à Cloudflare R2 (compatible S3), partagé par les fonctions serveur de ForgeRôle.
// Les fichiers privés vont dans le bucket « forge-fichiers » sous <espace>/<chemin> ;
// les documents publics (logos, bannières, documents de jeu) dans « forge-public » sous <chemin>.
import { AwsClient } from 'npm:aws4fetch@1.0.20';

export const BUCKET_PRIVE = 'forge-fichiers';
export const BUCKET_PUBLIC = 'forge-public';

const compte = Deno.env.get('R2_ACCOUNT_ID');
const cle = Deno.env.get('R2_ACCESS_KEY_ID');
const secret = Deno.env.get('R2_SECRET_ACCESS_KEY');
// buckets créés avec la juridiction « Union européenne » (conseillé) : adresse en .eu.
const hote = Deno.env.get('R2_JURIDICTION') === 'aucune'
  ? `${compte}.r2.cloudflarestorage.com`
  : `${compte}.eu.r2.cloudflarestorage.com`;

export const r2Actif = !!(compte && cle && secret);
const aws = r2Actif ? new AwsClient({ accessKeyId: cle!, secretAccessKey: secret!, service: 's3', region: 'auto' }) : null;

// Où ranger un fichier du site sur R2
// La version de test partage les buckets mais range tout sous un préfixe (R2_PREFIXE = 'test/').
const prefixe = (Deno.env.get('R2_PREFIXE') ?? '').replace(/^\/+/, '');
export function objet(espace: string, chemin: string): string {
  const bucket = espace === 'documents' ? BUCKET_PUBLIC : BUCKET_PRIVE;
  const cleObjet = prefixe + (espace === 'documents' ? chemin : `${espace}/${chemin}`);
  return `https://${hote}/${bucket}/${cleObjet.split('/').map(encodeURIComponent).join('/')}`;
}

// Adresse signée, valable `duree` secondes, pour lire (GET) ou déposer (PUT) un fichier
// (au dépôt, `type` fait partie de la signature : le navigateur doit envoyer exactement ce type de fichier)
export async function signer(url: string, methode: 'GET' | 'PUT', duree: number, telechargerSous?: string, type?: string): Promise<string> {
  const u = new URL(url);
  u.searchParams.set('X-Amz-Expires', String(duree));
  if (telechargerSous) {
    u.searchParams.set('response-content-disposition', `attachment; filename*=UTF-8''${encodeURIComponent(telechargerSous)}`);
  }
  const signee = await aws!.sign(u.toString(), {
    method: methode, headers: type ? { 'Content-Type': type } : {}, aws: { signQuery: true, allHeaders: true },
  });
  return signee.url;
}

export async function supprimer(url: string): Promise<void> {
  const r = await aws!.fetch(url, { method: 'DELETE' });
  if (!r.ok && r.status !== 404) throw new Error(`R2 : suppression impossible (${r.status})`);
}

// Taille réelle d'un fichier sur R2 (null s'il n'existe pas)
export async function taille(url: string): Promise<number | null> {
  const r = await aws!.fetch(url, { method: 'HEAD' });
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`R2 : lecture impossible (${r.status})`);
  return Number(r.headers.get('content-length') ?? 0);
}
