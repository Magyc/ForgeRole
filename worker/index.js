// Worker du site ForgeRôle (forgerole.fr et test.forgerole.fr).
// Presque tout est servi tel quel par les « assets » statiques. Ce script ne tourne que pour
// les pages d'un GN (gn.html?g=…) et d'une vitrine (vitrine.html?v=…) : il y ajoute le titre,
// la description et l'image du GN, pour que les liens partagés (Discord, Facebook, messageries)
// affichent un vrai aperçu. Les robots de ces sites ne lancent pas le JavaScript des pages.
// Les clés ci-dessous sont les clés « publishable » de js/config.js : publiques, lecture seule
// limitée par les règles de la base (un GN brouillon ou désactivé n'est pas lu).

const BASES = {
  prod: { url: 'https://bpllhttcrjpulggwovrt.supabase.co', cle: 'sb_publishable_QV-NaQKc4EgfT0VgyT4xCg_pZSRl20E', fichiers: 'https://fichiers.forgerole.fr' },
  test: { url: 'https://dexvyltqtnsnspktxhmo.supabase.co', cle: 'sb_publishable_LQyczZYU5aNWeHG2t8TWYw_7tYkLPCr', fichiers: 'https://fichiers.forgerole.fr/test' },
};

// Les en-têtes de _headers ne s'appliquent pas aux réponses passées par ce script :
// on remet les mêmes ici (à garder alignés sur _headers).
const SECURITE = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; font-src 'self' data:; connect-src 'self' blob: data: https://*.supabase.co wss://*.supabase.co https://*.r2.cloudflarestorage.com https://*.r2.dev https://forgerole.fr https://*.forgerole.fr; frame-src 'self' blob: https://*.supabase.co https://*.r2.cloudflarestorage.com https://*.r2.dev https://*.forgerole.fr https://challenges.cloudflare.com; object-src 'none'; worker-src 'self' blob:; base-uri 'self'; form-action 'self'; frame-ancestors 'self'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), interest-cohort=()',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
};

const encoder = (chemin) => chemin.split('/').map(encodeURIComponent).join('/');
const court = (texte, max = 200) => {
  const t = String(texte || '').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1).replace(/\s+\S*$/, '')}…` : t;
};
const DATE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const dateFr = (d) => (d ? DATE.format(new Date(`${d}T00:00:00Z`)) : '');

async function lire(base, table, filtre, colonnes) {
  const r = await fetch(`${base.url}/rest/v1/${table}?${filtre}&select=${colonnes}&limit=1`, {
    headers: { apikey: base.cle, accept: 'application/json' },
    cf: { cacheTtl: 300, cacheEverything: true },
  });
  if (!r.ok) return null;
  const lignes = await r.json();
  return lignes[0] || null;
}

// Titre, description et image d'un GN ou d'une vitrine (null si introuvable)
async function apercu(url, base) {
  const page = url.pathname.replace(/\.html$/, '').replace(/\/$/, '');
  if (page === '/gn') {
    const slug = url.searchParams.get('g');
    if (!slug || !/^[a-z0-9-]+$/.test(slug)) return null;
    const g = await lire(base, 'gns', `slug=eq.${slug}`, 'nom,sous_titre,presentation,date_debut,date_fin,lieu,banniere_chemin,logo_chemin');
    if (!g) return null;
    const quand = g.date_debut ? (g.date_fin && g.date_fin !== g.date_debut ? `Du ${dateFr(g.date_debut)} au ${dateFr(g.date_fin)}` : `Le ${dateFr(g.date_debut)}`) : '';
    const infos = [quand, g.lieu].filter(Boolean).join(' · ');
    return {
      titre: `${g.nom} · ForgeRôle`,
      nom: g.nom,
      description: court([g.sous_titre, infos, g.presentation].filter(Boolean).join('. ')),
      image: g.banniere_chemin || g.logo_chemin,
    };
  }
  if (page === '/vitrine') {
    const slug = url.searchParams.get('v');
    if (!slug || !/^[a-z0-9-]+$/.test(slug)) return null;
    const v = await lire(base, 'partenaires', `slug=eq.${slug}&actif=is.true`, 'nom,accroche,description,banniere_chemin,logo_chemin');
    if (!v) return null;
    return { titre: `${v.nom} · ForgeRôle`, nom: v.nom, description: court(v.accroche || v.description), image: v.banniere_chemin || v.logo_chemin };
  }
  return null;
}

class Balise {
  constructor(valeur) { this.valeur = valeur; }
  element(el) { el.setAttribute('content', this.valeur); }
}
class Titre {
  constructor(valeur) { this.valeur = valeur; }
  element(el) { el.setInnerContent(this.valeur); }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const reponse = await env.ASSETS.fetch(request);
    const html = reponse.status === 200 && (reponse.headers.get('content-type') || '').includes('text/html');
    let sortie = reponse;
    if (html) {
      const base = /^(test|forgerole-test)\./.test(url.hostname) ? BASES.test : BASES.prod;
      const a = await apercu(url, base).catch(() => null);
      if (a) {
        const image = a.image ? `${base.fichiers}/${encoder(a.image)}` : `${url.origin}/img/partage.png`;
        const r = new HTMLRewriter()
          .on('title', new Titre(a.titre))
          .on('meta[name="description"]', new Balise(a.description))
          .on('meta[property="og:title"]', new Balise(a.nom))
          .on('meta[property="og:description"]', new Balise(a.description))
          .on('meta[property="og:image"]', new Balise(image))
          .on('meta[property="og:url"]', new Balise(url.href))
          .on('meta[name="twitter:card"]', new Balise('summary_large_image'));
        sortie = r.transform(reponse);
      }
    }
    sortie = new Response(sortie.body, sortie);
    for (const [k, v] of Object.entries(SECURITE)) if (!sortie.headers.has(k)) sortie.headers.set(k, v);
    return sortie;
  },
};
