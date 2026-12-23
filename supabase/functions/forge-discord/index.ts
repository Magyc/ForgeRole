// Fonction serveur « forge-discord » : le bot Discord de ForgeRôle, sans connexion permanente (gratuit).
// Trois sortes d'appels :
//  - Discord (commandes /gn, /places, /mes-taches, /mon-perso, /roles et bouton « Recevoir mes rôles »),
//    signés par Discord (clé publique de l'application) ;
//  - la base (pg_net, jeton partagé) quand du travail attend dans public.discord_file :
//    rôles à donner ou retirer, annonces et rappels à relayer, GN publié, alerte pour l'admin ;
//  - le site (personne connectée) : liaison d'un compte ou d'un serveur au retour de Discord,
//    liste des salons, réglages du bot d'un GN, synchronisation, déconnexion, installation du serveur ForgeRôle.
// Le bot ne lit jamais les messages des salons. Déployée avec --no-verify-jwt (Discord n'envoie pas de jeton).
import { createClient } from 'npm:@supabase/supabase-js@2';

const API = 'https://discord.com/api/v10';
const APP_ID = Deno.env.get('DISCORD_APP_ID') || '';
const CLE_PUBLIQUE = Deno.env.get('DISCORD_PUBLIC_KEY') || '';
const JETON_BOT = Deno.env.get('DISCORD_BOT_TOKEN') || '';
const SECRET_CLIENT = Deno.env.get('DISCORD_CLIENT_SECRET') || '';
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;

const sb = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

// Permissions Discord utiles
const P = {
  VOIR: 1024n,
  ECRIRE: 2048n,
  ECRIRE_FILS: 274877906944n,
  CREER_FILS: 34359738368n,
  GERER_MESSAGES: 8192n,
  GERER_FILS: 17179869184n,
  EXCLURE_TEMPS: 1099511627776n,
  ADMIN: 8n,
};
const OR = 0xd9a441;

class ErreurDiscord extends Error {
  constructor(public status: number, message: string) { super(message); }
}

// ---------------------------------------------------------------------
//  API Discord (avec attente polie quand Discord demande de ralentir)
// ---------------------------------------------------------------------
async function discord(methode: string, chemin: string, corps?: unknown, raison?: string): Promise<any> {
  for (let essai = 0; essai < 3; essai++) {
    const headers: Record<string, string> = { Authorization: `Bot ${JETON_BOT}`, 'User-Agent': 'DiscordBot (https://forgerole.fr, 1.0)' };
    if (corps !== undefined) headers['Content-Type'] = 'application/json';
    if (raison) headers['X-Audit-Log-Reason'] = encodeURIComponent(raison);
    const r = await fetch(API + chemin, { method: methode, headers, body: corps === undefined ? undefined : JSON.stringify(corps) });
    if (r.status === 429) {
      const attente = Number((await r.json().catch(() => ({}))).retry_after || 1);
      await new Promise((ok) => setTimeout(ok, Math.min(attente, 10) * 1000 + 100));
      continue;
    }
    if (r.status === 204) return null;
    const texte = await r.text();
    if (!r.ok) throw new ErreurDiscord(r.status, `Discord ${r.status} ${chemin} : ${texte.slice(0, 300)}`);
    return texte ? JSON.parse(texte) : null;
  }
  throw new ErreurDiscord(429, 'Discord demande de ralentir, nouvel essai plus tard.');
}

async function reglagesForge() {
  const { data } = await sb.from('forge_reglages').select('site_url, discord_bot').eq('id', 1).single();
  return { site: ((data?.site_url as string) || 'https://forgerole.fr').replace(/\/$/, ''), bot: (data?.discord_bot || {}) as any };
}

const court = (t: string, max: number) => (t.length > max ? `${t.slice(0, max - 1)}…` : t);
const dateFr = (d: string | null) =>
  d ? new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T00:00:00Z`)) : '';
const couleur = (hex: string | null) => (hex && /^#[0-9a-f]{6}$/i.test(hex) ? parseInt(hex.slice(1), 16) : OR);

// ---------------------------------------------------------------------
//  Markdown du site → Discord
//  Le site utilise déjà la syntaxe de Discord (gras, italique, __souligné__, barré, spoiler, code,
//  listes, citations, liens). On retire seulement ce que Discord n'affiche pas bien dans un embed
//  (titres → lignes en gras, images, tableaux, HTML) et on coupe proprement, sans casser une mise en forme.
// ---------------------------------------------------------------------
function mdDiscord(texte: string | null | undefined, max: number): string {
  if (!texte) return '';
  let t = String(texte).replace(/\r\n?/g, '\n');
  // pas de HTML ni de mention Discord ; on recommence tant qu'une balise imbriquée (« <<b>@id> ») en laisse une autre
  for (let avant = ''; avant !== t;) { avant = t; t = t.replace(/<[^<>]+>/g, ''); }
  t = t
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')                      // pas d'images
    .replace(/\[([^\]]+)\]\((?!https?:\/\/)[^)]*\)/g, '$1')    // liens non web : le texte seul
    .replace(/^ {0,3}#{1,6}\s+(.+?)\s*#*\s*$/gm, '**$1**')     // titres → gras
    .replace(/^[ \t]*\|[ \t]*:?-{3,}[-:| \t]*\n?/gm, '')                     // séparateurs de tableau
    .replace(/^[ \t]*\|(.+)\|[ \t]*$/gm, (_m, l: string) => l.split('|').map((c) => c.trim()).filter(Boolean).join(' · '))
    .replace(/^[ \t]*([-*_])([ \t]*\1){2,}[ \t]*$/gm, '')               // lignes horizontales
    .replace(/\n{3,}/g, '\n\n').trim();
  if (t.length <= max) return t;
  // coupe à la fin d'un paragraphe, sinon d'une ligne, sinon d'un mot
  let c = t.slice(0, max - 1);
  const fin = Math.max(c.lastIndexOf('\n\n'), c.lastIndexOf('\n') > max * 0.6 ? c.lastIndexOf('\n') : -1);
  if (fin > max * 0.5) c = c.slice(0, fin);
  else if (c.lastIndexOf(' ') > max * 0.6) c = c.slice(0, c.lastIndexOf(' '));
  c = c.replace(/\[[^\]]*$/, '').trimEnd();                    // lien coupé en deux
  // referme les mises en forme restées ouvertes
  for (const m of ['**', '__', '~~', '||']) if ((c.split(m).length - 1) % 2) c += m;
  if ((c.split('`').length - 1) % 2) c += '`';
  return `${c}…`;
}

// Adresse publique d'un fichier (bucket R2 « forge-public » ; la version de test range les siens sous test/)
const FICHIERS = 'https://fichiers.forgerole.fr';
const prefixeR2 = (Deno.env.get('R2_PREFIXE') ?? '').replace(/^\/+/, '');
const urlFichier = (chemin: string | null | undefined) =>
  chemin ? `${FICHIERS}/${prefixeR2}${chemin.split('/').map(encodeURIComponent).join('/')}` : undefined;

// Heure de Paris → instant UTC (gère l'heure d'été)
function heureParis(jour: string, heure: number): Date {
  const approx = new Date(`${jour}T${String(heure).padStart(2, '0')}:00:00Z`);
  const vu = new Date(approx.toLocaleString('en-US', { timeZone: 'Europe/Paris' }));
  const ecart = vu.getTime() - new Date(approx.toLocaleString('en-US', { timeZone: 'UTC' })).getTime();
  return new Date(approx.getTime() - ecart);
}
const horodatage = (d: Date, style = 'R') => `<t:${Math.floor(d.getTime() / 1000)}:${style}>`;

function periodeGn(g: any): string {
  if (!g.date_debut) return 'Dates à venir';
  if (!g.date_fin || g.date_fin === g.date_debut) return `Le ${dateFr(g.date_debut)}`;
  const jours = Math.round((Date.parse(g.date_fin) - Date.parse(g.date_debut)) / 86400000) + 1;
  return `Du ${dateFr(g.date_debut)} au ${dateFr(g.date_fin)} (${jours} jours)`;
}

// Colonnes de gns utiles aux annonces
const CHAMPS_GN = 'id, slug, nom, sous_titre, presentation, date_debut, date_fin, lieu, accent, statut, desactive_le, modules, places_max, places_pnj, prix_joueur, prix_pnj, solidaire_prix, billetterie_url, inscription_mode, age_min, logo_chemin, banniere_chemin, association_id, discord_evenement_id';

// Fiche d'un GN pour Discord : annonce du calendrier et commande /gn
async function embedGn(g: any, site: string, options: { titre?: string; extrait?: number } = {}) {
  const page = `${site}/gn.html?g=${encodeURIComponent(g.slug)}`;
  const { data: asso } = g.association_id
    ? await sb.from('partenaires').select('nom, slug, logo_chemin, actif').eq('id', g.association_id).maybeSingle() : { data: null };
  const quand = g.date_debut
    ? `${periodeGn(g)}\n${g.date_debut >= new Date().toISOString().slice(0, 10) ? `Début ${horodatage(heureParis(g.date_debut, 10))}` : compteARebours(g)}`
    : 'Dates à venir';
  const tarifs = [g.prix_joueur ? `Joueur : **${court(g.prix_joueur, 80)}**` : null,
    g.prix_pnj && g.places_pnj && g.modules?.pnj !== false ? `PNJ : **${court(g.prix_pnj, 80)}**` : null,
    // mêmes conditions que le site (avecSolidaire, js/ui.js) : modules cochés et prix joueur chiffré
    g.modules?.solidaire && g.modules?.paiements && /[1-9]/.test(g.prix_joueur || '')
      ? `PAF solidaire : ${g.solidaire_prix != null ? `**${String(g.solidaire_prix).replace('.', ',')} €**` : 'possible'}, sur demande à l'inscription` : null].filter(Boolean).join('\n');
  const inscription = [g.inscription_mode === 'invitation' ? '🔑 Sur invitation des orgas' : '✅ Ouverte à tous, validée par les orgas',
    g.age_min ? `🔞 À partir de ${g.age_min} ans` : null,
    g.billetterie_url ? `🎟️ [Billetterie](${g.billetterie_url})` : null].filter(Boolean).join('\n');
  const extrait = mdDiscord(g.presentation, options.extrait ?? 700);
  const fields = [
    { name: '📅 Quand', value: quand, inline: true },
    { name: '📍 Où', value: court(g.lieu || 'Lieu à venir', 200), inline: true },
    { name: '👥 Places', value: await places(g), inline: true },
    ...(tarifs ? [{ name: '💶 Tarifs', value: tarifs, inline: true }] : []),
    { name: '✍️ Inscription', value: inscription, inline: true },
  ];
  return {
    embed: {
      title: court(options.titre ? `${options.titre}${g.nom}` : g.nom, 256), url: page, color: couleur(g.accent),
      author: asso?.actif && asso.slug
        ? { name: `Organisé par ${court(asso.nom, 200)}`, url: `${site}/vitrine.html?v=${encodeURIComponent(asso.slug)}`, icon_url: urlFichier(asso.logo_chemin) }
        : { name: 'ForgeRôle', url: `${site}/calendrier.html` },
      description: [g.sous_titre ? `*${court(g.sous_titre, 250)}*` : null, extrait,
        extrait.endsWith('…') ? `[Lire la suite sur ForgeRôle](${page})` : null].filter(Boolean).join('\n\n') || undefined,
      fields,
      thumbnail: g.logo_chemin ? { url: urlFichier(g.logo_chemin) } : undefined,
      image: g.banniere_chemin ? { url: urlFichier(g.banniere_chemin) } : undefined,
      footer: { text: 'ForgeRôle · le calendrier des GN' },
    },
    // boutons-liens sous le message
    boutons: [{ type: 1, components: [
      { type: 2, style: 5, label: g.inscription_mode === 'invitation' ? 'Voir le GN' : 'Voir le GN et s\'inscrire', url: page },
      ...(g.billetterie_url ? [{ type: 2, style: 5, label: 'Billetterie', url: g.billetterie_url }] : []),
    ] }],
  };
}

// ---------------------------------------------------------------------
//  Rôles d'un membre sur un serveur
// ---------------------------------------------------------------------
// userId vide : retire tous les rôles gérés par le bot (compte délié ou supprimé)
async function synchroniserMembre(guild: string, discordId: string, userId: string | null) {
  let membre;
  try {
    membre = await discord('GET', `/guilds/${guild}/members/${discordId}`);
  } catch (e) {
    if (e instanceof ErreurDiscord && (e.status === 404 || e.status === 403)) return { absent: true, ajoutes: 0, retires: 0 };
    throw e;
  }
  const [{ data: voulus }, { data: geres }] = await Promise.all([
    userId ? sb.rpc('discord_roles_voulus', { u: userId, guild }) : Promise.resolve({ data: [] }),
    sb.rpc('discord_roles_geres', { guild }),
  ]);
  const a = new Set<string>(membre.roles || []);
  const v = new Set<string>((voulus as string[]) || []);
  const g = new Set<string>((geres as string[]) || []);
  let ajoutes = 0;
  let retires = 0;
  for (const r of v) {
    if (a.has(r)) continue;
    try { await discord('PUT', `/guilds/${guild}/members/${discordId}/roles/${r}`, undefined, 'ForgeRôle : inscription'); ajoutes++; } catch (e) { if (!(e instanceof ErreurDiscord && e.status === 404)) throw e; }
  }
  for (const r of a) {
    if (!g.has(r) || v.has(r)) continue;
    try { await discord('DELETE', `/guilds/${guild}/members/${discordId}/roles/${r}`, undefined, 'ForgeRôle : plus concerné'); retires++; } catch (e) { if (!(e instanceof ErreurDiscord && e.status === 404)) throw e; }
  }
  return { absent: false, ajoutes, retires };
}

async function compteDiscord(userId: string) {
  const { data } = await sb.from('discord_comptes').select('discord_id').eq('user_id', userId).maybeSingle();
  return (data?.discord_id as string) || null;
}

async function gnDiscord(g: string) {
  const { data } = await sb.from('gn_discord').select('*, gns(id, slug, nom, accent, statut, modules, desactive_le, places_pnj)').eq('gn_id', g).maybeSingle();
  return data as any;
}
const moduleActif = (gn: any) => gn && !gn.desactive_le && gn.modules?.discord === true;

// Crée (ou retrouve) les rôles Joueur, PNJ, Orga et ceux des groupes ; efface ceux des groupes disparus
async function preparerRolesGn(g: string) {
  const d = await gnDiscord(g);
  if (!d?.guild_id) return null;
  const existants: any[] = await discord('GET', `/guilds/${d.guild_id}/roles`);
  const parId = new Map(existants.map((r) => [r.id, r]));
  const roles = { ...(d.roles || {}) };
  const assurer = async (id: string | undefined, nom: string, coul: number) => {
    if (id && parId.has(id)) return id;
    const memeNom = existants.find((r) => r.name === nom && !r.managed);
    if (memeNom) return memeNom.id;
    const r = await discord('POST', `/guilds/${d.guild_id}/roles`, { name: nom, color: coul, hoist: true, mentionable: false, permissions: '0' }, 'ForgeRôle : rôles du GN');
    existants.push(r);
    parId.set(r.id, r);
    return r.id as string;
  };
  roles.orga = await assurer(roles.orga, 'Orga', 0xe67e22);
  roles.joueur = await assurer(roles.joueur, 'Joueur', 0x2ecc71);
  if (d.gns?.places_pnj && d.gns?.modules?.pnj !== false) roles.pnj = await assurer(roles.pnj, 'PNJ', 0x95a5a6);
  const groupes: Record<string, string> = { ...(roles.groupes || {}) };
  const { data: liste } = await sb.from('groupes').select('id, nom, couleur, secret').eq('gn_id', g);
  const gardes = new Set<string>();
  if (d.roles_groupes) {
    for (const gr of (liste || []).filter((x: any) => !x.secret)) {
      const id = groupes[gr.id];
      if (id && parId.has(id)) {
        const r = parId.get(id);
        if (r.name !== gr.nom || r.color !== couleur(gr.couleur)) {
          await discord('PATCH', `/guilds/${d.guild_id}/roles/${id}`, { name: gr.nom, color: couleur(gr.couleur) }, 'ForgeRôle : groupe modifié');
        }
      } else {
        const r = await discord('POST', `/guilds/${d.guild_id}/roles`, { name: gr.nom, color: couleur(gr.couleur), mentionable: false, permissions: '0' }, 'ForgeRôle : groupe du GN');
        groupes[gr.id] = r.id;
      }
      gardes.add(gr.id);
    }
  }
  for (const [gid, rid] of Object.entries(groupes)) {
    if (gardes.has(gid)) continue;
    if (parId.has(rid)) await discord('DELETE', `/guilds/${d.guild_id}/roles/${rid}`, undefined, 'ForgeRôle : groupe retiré').catch(() => null);
    delete groupes[gid];
  }
  roles.groupes = groupes;
  await sb.from('gn_discord').update({ roles }).eq('gn_id', g);
  return d.guild_id as string;
}

// ---------------------------------------------------------------------
//  Salons privés des groupes et factions (créés seulement quand l'ORGA+ clique)
//  Accès donné personne par personne : un groupe secret reste invisible des autres.
// ---------------------------------------------------------------------
const ACCES_MEMBRE = P.VOIR | P.ECRIRE | P.ECRIRE_FILS | 16384n | 32768n | 65536n;
const nomSalon = (nom: string) =>
  nom.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, 90) || 'groupe';
const salonsDe = (d: any) => Object.entries((d?.salons_groupes || {}) as Record<string, string>).filter(([k]) => k !== '_categorie');

function droitsBase(d: any) {
  const droits: any[] = [
    { id: d.guild_id, type: 0, allow: '0', deny: String(P.VOIR) },
    { id: APP_ID, type: 1, allow: String(ACCES_BOT), deny: '0' },
  ];
  if (d.roles?.orga) droits.push({ id: d.roles.orga, type: 0, allow: String(ACCES_MEMBRE), deny: '0' });
  return droits;
}

async function creerSalonsGroupes(g: string, seulement: string | null) {
  let d = await gnDiscord(g);
  if (!d?.guild_id) throw new Error('Connectez d\'abord le serveur Discord du GN.');
  if (!d.roles?.orga) { await preparerRolesGn(g); d = await gnDiscord(g); }
  const salons: any[] = await discord('GET', `/guilds/${d.guild_id}/channels`);
  const existe = new Set(salons.map((x) => x.id));
  const carte: Record<string, string> = { ...(d.salons_groupes || {}) };
  if (!carte._categorie || !existe.has(carte._categorie)) {
    const cat = salons.find((x) => x.type === 4 && x.name === 'Groupes et factions');
    carte._categorie = cat ? cat.id
      : (await discord('POST', `/guilds/${d.guild_id}/channels`, { name: 'Groupes et factions', type: 4, permission_overwrites: droitsBase(d) }, 'ForgeRôle : salons des groupes')).id;
  }
  let q = sb.from('groupes').select('id, nom, description').eq('gn_id', g).order('ordre');
  if (seulement) q = q.eq('id', seulement);
  const { data: groupes } = await q;
  let crees = 0;
  for (const gr of groupes || []) {
    if (carte[gr.id] && existe.has(carte[gr.id])) continue;
    const { data: membres } = await sb.from('groupe_membres').select('user_id').eq('groupe_id', gr.id);
    const ids = (membres || []).map((m: any) => m.user_id);
    const { data: comptes } = ids.length ? await sb.from('discord_comptes').select('discord_id').in('user_id', ids) : { data: [] };
    const droits = [...droitsBase(d), ...(comptes || []).map((c: any) => ({ id: c.discord_id, type: 1, allow: String(ACCES_MEMBRE), deny: '0' }))];
    const corps: any = { name: nomSalon(gr.nom), type: 0, parent_id: carte._categorie, permission_overwrites: droits };
    if (gr.description) corps.topic = court(gr.description, 1000);
    try {
      carte[gr.id] = (await discord('POST', `/guilds/${d.guild_id}/channels`, corps, 'ForgeRôle : salon du groupe')).id;
    } catch (e) {
      // une personne qui n'est pas (encore) sur le serveur ne peut pas recevoir d'accès : on crée sans elle
      if (!(e instanceof ErreurDiscord && e.status === 400)) throw e;
      corps.permission_overwrites = droitsBase(d);
      carte[gr.id] = (await discord('POST', `/guilds/${d.guild_id}/channels`, corps, 'ForgeRôle : salon du groupe')).id;
      for (const c of comptes || []) await accesSalon(carte[gr.id], c.discord_id, true);
    }
    crees++;
  }
  await sb.from('gn_discord').update({ salons_groupes: carte }).eq('gn_id', g);
  return crees;
}

async function accesSalon(salon: string, discordId: string, oui: boolean) {
  try {
    if (oui) await discord('PUT', `/channels/${salon}/permissions/${discordId}`, { type: 1, allow: String(ACCES_MEMBRE), deny: '0' }, 'ForgeRôle : membre du groupe');
    else await discord('DELETE', `/channels/${salon}/permissions/${discordId}`, undefined, 'ForgeRôle : plus dans le groupe');
  } catch (e) {
    if (!(e instanceof ErreurDiscord && (e.status === 404 || e.status === 400))) throw e;
  }
}

// Accès d'une personne aux salons des groupes d'un GN (userId vide : plus aucun accès)
async function synchroniserSalons(d: any, discordId: string, userId: string | null) {
  const salons = salonsDe(d);
  if (!salons.length) return;
  let siens = new Set<string>();
  if (userId) {
    const { data } = await sb.from('groupe_membres').select('groupe_id').eq('gn_id', d.gn_id).eq('user_id', userId);
    siens = new Set((data || []).map((x: any) => x.groupe_id));
  }
  for (const [gid, salon] of salons) await accesSalon(salon, discordId, siens.has(gid));
}

// Groupe renommé : le salon suit ; groupe supprimé : le salon est archivé (seuls les orgas le voient encore)
async function suivreSalonsGroupes(g: string) {
  const d = await gnDiscord(g);
  if (!d?.guild_id || !salonsDe(d).length) return;
  const salons: any[] = await discord('GET', `/guilds/${d.guild_id}/channels`);
  const parId = new Map(salons.map((x) => [x.id, x]));
  const { data: groupes } = await sb.from('groupes').select('id, nom').eq('gn_id', g);
  const noms = new Map((groupes || []).map((x: any) => [x.id, x.nom]));
  const carte: Record<string, string> = { ...(d.salons_groupes || {}) };
  for (const [gid, sid] of salonsDe(d)) {
    const salon = parId.get(sid);
    if (!salon) { delete carte[gid]; continue; }
    if (noms.has(gid)) {
      const nom = nomSalon(noms.get(gid));
      if (salon.name !== nom) await discord('PATCH', `/channels/${sid}`, { name: nom }, 'ForgeRôle : groupe renommé');
    } else {
      await discord('PATCH', `/channels/${sid}`, { name: court(`archive-${salon.name}`, 95), permission_overwrites: droitsBase(d) }, 'ForgeRôle : groupe supprimé');
      delete carte[gid];
    }
  }
  await sb.from('gn_discord').update({ salons_groupes: carte }).eq('gn_id', g);
}

// Tous les inscrits du GN qui ont lié leur compte
async function synchroniserGn(g: string, guild: string, finAvant: number) {
  const { data: parts } = await sb.from('participations').select('user_id').eq('gn_id', g);
  const ids = (parts || []).map((p: any) => p.user_id);
  if (!ids.length) return true;
  const { data: comptes } = await sb.from('discord_comptes').select('user_id, discord_id').in('user_id', ids);
  const d = await gnDiscord(g);
  for (const c of comptes || []) {
    if (Date.now() > finAvant) {
      // pas fini à temps : chacun des restants passe par la file
      await sb.rpc('discord_ajouter', { quoi: 'roles', g, u: c.user_id });
      continue;
    }
    await synchroniserMembre(guild, c.discord_id, c.user_id);
    if (d && salonsDe(d).length) await synchroniserSalons(d, c.discord_id, c.user_id);
  }
  return true;
}

// ---------------------------------------------------------------------
//  Serveur ForgeRôle : rôles, salons et messages d'accueil créés par le bot
// ---------------------------------------------------------------------
type Salon = { cle: string; nom: string; type: number; sujet?: string; lecture?: boolean; ecrivent?: string[]; tags?: string[] };
type Categorie = { cle: string; nom: string; prive?: string[]; salons: Salon[] };

// type : 0 texte, 2 vocal (pas de sujet), 5 annonces, 15 forum
const STRUCTURE: Categorie[] = [
  { cle: 'accueil', nom: 'Accueil', salons: [
    { cle: 'bienvenue', nom: 'bienvenue', type: 0, lecture: true, sujet: 'Bienvenue sur le Discord de ForgeRôle : règles et rôles.' },
    { cle: 'annonces', nom: 'annonces', type: 5, lecture: true, sujet: 'Les nouveautés de ForgeRôle. Suivez ce salon depuis le Discord de votre GN !' },
    { cle: 'liens', nom: 'liens-utiles', type: 0, lecture: true, sujet: 'Site, aide, calendrier, contact.' },
  ] },
  { cle: 'communaute', nom: 'Communauté', salons: [
    { cle: 'discussion', nom: 'discussion', type: 0, sujet: 'On parle GN, jeu de rôle et tout le reste, dans la bonne humeur.' },
    { cle: 'presentations', nom: 'présentations', type: 0, sujet: 'Présentez-vous : vos GN, vos persos, vos envies.' },
    { cle: 'recherche_joueurs', nom: 'recherche-joueurs-pnj', type: 0, lecture: true, ecrivent: ['orga', 'moderation'], sujet: 'Les GN qui ont encore des places, chaque lundi à 18 h. Les orgas peuvent aussi y signaler un besoin urgent.' },
    { cle: 'photos', nom: 'photos-et-costumes', type: 0, sujet: 'Vos costumes, accessoires, décors et souvenirs de GN. Uniquement avec l\'accord des personnes reconnaissables.' },
    { cle: 'calendrier', nom: 'calendrier-des-gn', type: 0, lecture: true, sujet: 'Les GN publiés sur ForgeRôle, annoncés automatiquement.' },
    { cle: 'partenaires', nom: 'partenaires-et-assos', type: 0, sujet: 'Artisans, costumiers, lieux, boutiques et associations du GN.' },
    { cle: 'evenements_partenaires', nom: 'événements-partenaires', type: 0, lecture: true, sujet: 'Où retrouver les artisans, costumiers et boutiques partenaires : leurs événements et leurs présences sur les GN, publiés par le bot.' },
    { cle: 'vocal_communaute', nom: 'Vocal Communauté', type: 2 },
  ] },
  { cle: 'aide', nom: 'Aide', salons: [
    { cle: 'aide', nom: 'aide', type: 15, sujet: 'Entraide entre utilisateurs de ForgeRôle (un sujet par question). Pour une demande à l\'équipe (compte, bug, ouverture d\'un GN) : formulaire de contact du site.', tags: ['Joueur', 'Orga', 'Bug', 'Résolu'] },
    { cle: 'suggestions', nom: 'suggestions', type: 15, sujet: 'On discute des idées entre nous. Pour qu\'une suggestion arrive à l\'équipe : bouton « Suggérer une amélioration » dans votre espace sur le site.', tags: ['Idée', 'Acceptée', 'Faite', 'Refusée'] },
  ] },
  { cle: 'orgas', nom: 'Espace orgas', prive: ['orga', 'admin', 'moderation'], salons: [
    { cle: 'entre_orgas', nom: 'entre-orgas', type: 0, sujet: 'Entre organisateurs et organisatrices de GN : astuces, entraide.' },
    { cle: 'vocal_orgas', nom: 'Vocal Orgas', type: 2 },
  ] },
  { cle: 'equipe', nom: 'Équipe ForgeRôle', prive: ['admin', 'moderation'], salons: [
    { cle: 'admin', nom: 'admin', type: 0 },
    { cle: 'alertes', nom: 'alertes', type: 0, lecture: true, sujet: 'Nouvelles demandes de contact et suggestions (sans données personnelles).' },
    { cle: 'vocal_equipe', nom: 'Vocal Équipe ForgeRôle', type: 2 },
  ] },
];

const ROLES_FORGE: [string, string, number, bigint][] = [
  ['admin', 'Admin ForgeRôle', OR, P.ADMIN],
  ['moderation', 'Modération', 0x5865f2, P.GERER_MESSAGES | P.GERER_FILS | P.EXCLURE_TEMPS],
  ['orga', 'Orga', 0xe67e22, 0n],
  ['association', 'Association', 0x3498db, 0n],
  ['partenaire', 'Partenaire', 0x9b59b6, 0n],
  ['joueur', 'Joueur', 0x2ecc71, 0n],
];

function messageBienvenue(site: string, nomServeur: string) {
  return {
    embeds: [{
      title: `Bienvenue sur ${nomServeur} !`,
      color: OR,
      description: [
        'Pour recevoir vos rôles (Joueur, PNJ, Orga…) :',
        `1. liez votre compte Discord dans votre profil sur [ForgeRôle](${site}/espace.html#profil/preferences) ;`,
        '2. cliquez sur **Recevoir mes rôles** ci-dessous.',
        '',
        'Vos rôles suivent ensuite vos inscriptions tout seuls. Le bot ne lit pas les messages des salons.',
      ].join('\n'),
    }],
    components: [{ type: 1, components: [
      { type: 2, style: 1, label: 'Recevoir mes rôles', custom_id: 'forge-roles', emoji: { name: '🎭' } },
      { type: 2, style: 5, label: 'Lier mon compte', url: `${site}/espace.html#profil/preferences` },
    ] }],
  };
}

// ---------------------------------------------------------------------
//  Accueil du serveur ForgeRôle : messages illustrés, questions d'arrivée, rôles au choix, filtre
// ---------------------------------------------------------------------
// À augmenter quand l'accueil change : la publication refait alors la mise en place toute seule (supabase.yml)
const VERSION_ACCUEIL = 10;

// Règles de vie : affichées dans #bienvenue, à recopier dans Discord pour l'acceptation obligatoire
const REGLES: [string, string, string][] = [
  ['🤝', 'Le respect d\'abord', 'Courtoisie envers tout le monde, débutant ou vétéran, en jeu comme hors jeu. On critique une idée, jamais une personne.'],
  ['🛡️', 'Ni harcèlement ni discrimination', 'Sexisme, racisme, LGBTphobies, validisme, insistance malgré un refus : c\'est l\'exclusion.'],
  ['🎭', 'Le jeu s\'arrête quand quelqu\'un dit stop', 'Le consentement passe avant le jeu de rôle. Masquez les révélations d\'intrigue avec ||des barres||.'],
  ['🔞', 'Des contenus pour tous', 'Des mineurs peuvent être présents : pas de contenu sexuel, haineux ou choquant. Il faut avoir l\'âge minimum demandé par Discord.'],
  ['📸', 'Le droit à l\'image', 'Publiez une photo seulement avec l\'accord des personnes reconnaissables, et des parents pour un mineur. Retirez-la si on vous le demande.'],
  ['🔒', 'La vie privée', 'Pas de téléphone, d\'adresse, d\'information de santé ni de conversation privée publiés ici, même les vôtres.'],
  ['📣', 'La publicité à sa place', 'Les artisans et les associations dans #partenaires-et-assos. Pas de démarchage en message privé.'],
  ['🚨', 'Un souci ? Parlez-en', 'Écrivez à la Modération en message privé. Selon la gravité : rappel, mise en silence ou exclusion.'],
];

type Choix = { cle: string; emoji: string; titre: string; detail?: string; role?: string; salons?: string[] };
type Question = { titre: string; plusieurs: boolean; obligatoire: boolean; arrivee: boolean; choix: Choix[] };

// Les rôles choisis ici ne donnent AUCUN droit : Joueur, PNJ, Orga… restent donnés par le site.
// Leurs noms sont volontairement différents de ceux du site.
const QUESTIONS: Question[] = [
  { titre: 'Vous et le GN ?', plusieurs: true, obligatoire: true, arrivee: true, choix: [
    { cle: 'aime_jouer', emoji: '⚔️', titre: 'J\'aime jouer', detail: 'Je joue des personnages', role: 'Aime jouer' },
    { cle: 'aime_organiser', emoji: '🗺️', titre: 'J\'organise', detail: 'J\'écris ou j\'organise des GN', role: 'Aime organiser' },
    { cle: 'aime_pnj', emoji: '👹', titre: 'J\'aime faire PNJ', detail: 'Je fais vivre l\'univers des autres', role: 'Aime faire PNJ' },
    { cle: 'aime_creer', emoji: '🧵', titre: 'Je crée', detail: 'Costumes, accessoires, décors, maquillage', role: 'Aime créer' },
    { cle: 'decouvre', emoji: '🌱', titre: 'Je découvre', detail: 'Le GN m\'intrigue, je débute', role: 'Découvre le GN' },
  ] },
  { titre: 'Qu\'est-ce qui vous intéresse ici ?', plusieurs: true, obligatoire: false, arrivee: true, choix: [
    { cle: 'alerte_gn', emoji: '🔔', titre: 'Être prévenu des nouveaux GN', detail: 'Une notification à chaque GN publié sur ForgeRôle', role: 'Alerte nouveaux GN', salons: ['calendrier'] },
    { cle: 'trouver', emoji: '🧭', titre: 'Trouver un GN', salons: ['calendrier', 'recherche_joueurs'] },
    { cle: 'costumes', emoji: '📸', titre: 'Costumes, artisans et photos', salons: ['photos', 'partenaires', 'evenements_partenaires'] },
    { cle: 'parler', emoji: '💬', titre: 'Discuter', detail: 'À l\'écrit ou à l\'oral', salons: ['discussion', 'vocal_communaute'] },
    { cle: 'site', emoji: '🔨', titre: 'De l\'aide sur le site', salons: ['aide', 'suggestions'] },
  ] },
  // hors arrivée : dans l'onglet « Salons et rôles », pour ne pas ralentir l'entrée
  { titre: 'Votre région', plusieurs: true, obligatoire: false, arrivee: false, choix: [
    ['aura', '⛰️', 'Auvergne-Rhône-Alpes'], ['bfc', '🍇', 'Bourgogne-Franche-Comté'], ['bretagne', '⚓', 'Bretagne'],
    ['cvl', '🏰', 'Centre-Val de Loire'], ['corse', '🏝️', 'Corse'], ['grandest', '🥨', 'Grand Est'], ['hdf', '🌾', 'Hauts-de-France'],
    ['idf', '🗼', 'Île-de-France'], ['normandie', '🍏', 'Normandie'], ['naq', '🌲', 'Nouvelle-Aquitaine'], ['occitanie', '☀️', 'Occitanie'],
    ['pdl', '⛵', 'Pays de la Loire'], ['paca', '🌊', 'Provence-Alpes-Côte d\'Azur'], ['outremer', '🌴', 'Outre-mer'],
    ['belgique', '🧇', 'Belgique'], ['suisse', '🏔️', 'Suisse'], ['ailleurs', '🌍', 'Ailleurs'],
  ].map(([cle, emoji, titre]) => ({ cle: `region_${cle}`, emoji, titre, role: titre })) },
  { titre: 'Vos univers préférés', plusieurs: true, obligatoire: false, arrivee: false, choix: [
    ['medfan', '🐉', 'Médiéval-fantastique'], ['historique', '📜', 'Historique'], ['contemporain', '🕵️', 'Contemporain et enquête'],
    ['horreur', '🕯️', 'Horreur'], ['sf', '🚀', 'Science-fiction et post-apo'], ['huisclos', '🍷', 'Huis clos et romanesque'],
  ].map(([cle, emoji, titre]) => ({ cle: `univers_${cle}`, emoji, titre, role: titre })) },
];
// Salons montrés d'office à un nouveau (Discord en veut 7, dont 5 où tout le monde peut écrire)
const SALONS_DEFAUT = ['bienvenue', 'annonces', 'liens', 'discussion', 'presentations', 'photos', 'calendrier', 'recherche_joueurs', 'partenaires', 'aide', 'suggestions'];

// Un sondage par mois dans #discussion, si l'admin l'a activé
const SONDAGES: { question: string; plusieurs?: boolean; reponses: [string, string][] }[] = [
  { question: 'Votre prochain GN, vous le voulez dans quel univers ?', reponses: [['🐉', 'Médiéval-fantastique'], ['📜', 'Historique'], ['🕵️', 'Contemporain, enquête'], ['🕯️', 'Horreur'], ['🚀', 'Science-fiction, post-apo']] },
  { question: 'La durée idéale d\'un GN ?', reponses: [['🌙', 'Une soirée'], ['☀️', 'Une journée'], ['🏕️', 'Un week-end'], ['🏰', 'Trois jours et plus']] },
  { question: 'Votre costume, vous le trouvez comment ?', plusieurs: true, reponses: [['🧵', 'Je le couds'], ['🛍️', 'Je l\'achète à un artisan'], ['♻️', 'Friperie et récup'], ['🤲', 'On me le prête'], ['🧰', 'L\'orga le fournit']] },
  { question: 'Le meilleur moment d\'un GN ?', reponses: [['🎬', 'Le lancement du jeu'], ['🌙', 'Les scènes de nuit'], ['⚔️', 'La grande bataille'], ['🗣️', 'Les complots en petit comité'], ['🍻', 'Le débrief d\'après-jeu']] },
  { question: 'Plutôt joueur, PNJ ou orga ?', plusieurs: true, reponses: [['⚔️', 'Joueur'], ['👹', 'PNJ'], ['🗺️', 'Orga'], ['🌱', 'Je n\'ai pas encore essayé']] },
  { question: 'Combien de GN faites-vous par an ?', reponses: [['🌱', 'Aucun pour l\'instant'], ['1️⃣', 'Un ou deux'], ['🔥', 'Trois à cinq'], ['🤯', 'Plus de cinq']] },
];

// Bannières publiées avec le site ; si l'une manque, le message part sans image
async function banniere(config: any, site: string, nom: string): Promise<any[]> {
  const url = `${site}/img/discord/${nom}.jpg?v=${VERSION_ACCUEIL}`; // Discord garde en mémoire une image, même manquante
  const la = await fetch(url, { signal: AbortSignal.timeout(10_000) }).then(async (r) => { await r.arrayBuffer(); return r; }).then((r) => r.ok && (r.headers.get('content-type') || '').startsWith('image/')).catch(() => false);
  if (!la) config.sans_image = true;
  return la ? [{ type: 12, items: [{ media: { url } }] }] : [];
}
// Message « nouvelle présentation » de Discord : 10 texte, 14 séparateur, 9 texte avec bouton à droite, 17 cadre coloré
const texteV2 = (content: string) => ({ type: 10, content });
const separateur = { type: 14, divider: true, spacing: 1 };
const cadre = (components: any[]) => ({ flags: 32768, allowed_mentions: { parse: [] }, components: [{ type: 17, accent_color: OR, components }] });
const ligneBouton = (texte: string, label: string, url: string) =>
  ({ type: 9, components: [texteV2(texte)], accessory: { type: 2, style: 5, label, url } });

// Publie un message d'accueil, ou met à jour celui qui est déjà là
async function publierAccueil(config: any, cle: string, salon: string, message: any, epingler = false) {
  const id = config.messages[cle];
  if (id) {
    try {
      await discord('PATCH', `/channels/${salon}/messages/${id}`, message);
      return;
    } catch (e) {
      if (!(e instanceof ErreurDiscord && e.status === 404)) throw e; // effacé sur Discord : on le republie
    }
  }
  const m = await poster(salon, message);
  config.messages[cle] = m.id;
  if (epingler) await discord('PUT', `/channels/${salon}/messages/pins/${m.id}`).catch(() => null);
}

async function messagesAccueil(config: any, site: string) {
  const s = config.salons;
  const lien = (cle: string) => `<#${s[cle]}>`;
  const url = (cle: string) => `https://discord.com/channels/${config.guild}/${s[cle]}`;
  // premiers messages (avant la version 2) : remplacés, puis effacés une fois les nouveaux en place
  const anciens: [string, string][] = [];
  if ((config.version_accueil || 1) < 2) {
    for (const cle of ['bienvenue', 'liens']) {
      if (config.messages[cle] && !config.messages.regles) { anciens.push([s[cle], config.messages[cle]]); delete config.messages[cle]; }
    }
  }
  await publierAccueil(config, 'bienvenue', s.bienvenue, cadre([
    ...await banniere(config, site, 'bienvenue'),
    texteV2(`Vous voilà sur **${config.guild_nom}**, le point de rencontre des passionnés de grandeur nature. Que vous ayez vingt GN derrière vous ou aucun, il y a une place près du feu.`),
    separateur,
    texteV2('### 🔥 Par où commencer'),
    ligneBouton(`**1. Présentez-vous**\nUn petit mot dans ${lien('presentations')} suffit.`, 'Me présenter', url('presentations')),
    ligneBouton(`**2. Trouvez votre prochain GN**\nLes nouveautés dans ${lien('calendrier')}, les places libres dans ${lien('recherche_joueurs')}.`, 'Voir les places', url('recherche_joueurs')),
    ligneBouton(`**3. Venez discuter**\nQuestions, souvenirs, idées : tout commence dans ${lien('discussion')}.`, 'Discuter', url('discussion')),
    separateur,
    texteV2('-# Choisissez vos centres d\'intérêt, votre région et vos univers dans **Salons et rôles**, tout en haut de la liste des salons.'),
  ]));
  await publierAccueil(config, 'regles', s.bienvenue, cadre([
    ...await banniere(config, site, 'regles'),
    ...REGLES.map(([emoji, titre, detail], i) => texteV2(`**${emoji} ${i + 1}. ${titre}**\n${detail}`)),
    separateur,
    texteV2('-# En restant sur ce serveur, vous acceptez ces règles de vie.'),
  ]));
  await publierAccueil(config, 'roles', s.bienvenue, cadre([
    ...await banniere(config, site, 'roles'),
    texteV2([
      'Les rôles **Joueur**, **Orga**, **Partenaire** et **Association** viennent de votre compte ForgeRôle.',
      '**1.** Liez votre compte Discord à votre profil ForgeRôle.',
      '**2.** Cliquez sur **Recevoir mes rôles**. Ensuite, ils suivent vos inscriptions tout seuls.',
    ].join('\n')),
    { type: 1, components: [
      { type: 2, style: 5, label: 'Lier mon compte', emoji: { name: '🔗' }, url: `${site}/espace.html#profil/preferences` },
      { type: 2, style: 1, label: 'Recevoir mes rôles', custom_id: 'forge-roles', emoji: { name: '🎭' } },
    ] },
    texteV2('-# Le bot ne lit pas les messages des salons.'),
  ]));
  await publierAccueil(config, 'liens', s.liens, cadre([
    ...await banniere(config, site, 'liens'),
    ligneBouton('**🏠 Le site ForgeRôle**\nTous les GN, votre espace et vos personnages.', 'Ouvrir', `${site}/`),
    ligneBouton('**📅 Le calendrier**\nLes GN à venir, dates et lieux.', 'Ouvrir', `${site}/calendrier.html`),
    ligneBouton('**❓ L\'aide**\nGuides pour joueurs, PNJ et orgas.', 'Ouvrir', `${site}/aide.html`),
    ligneBouton('**🤝 Partenaires et associations**\nArtisans, costumiers, lieux, boutiques.', 'Ouvrir', `${site}/partenaires.html`),
    ligneBouton('**✉️ Nous écrire**\nUn compte, un bug, un GN à ouvrir.', 'Ouvrir', `${site}/contact.html`),
  ]));
  await publierAccueil(config, 'modele_presentations', s.presentations, cadre([
    ...await banniere(config, site, 'presentations'),
    texteV2('Dites-nous qui vous êtes et ce qui vous amène au GN. Deux lignes suffisent, et tout le monde est bienvenu !'),
  ]), true);
  await publierAccueil(config, 'rappel_photos', s.photos, cadre([
    ...await banniere(config, site, 'photos'),
    texteV2([
      'Costumes, accessoires, décors, maquillages, souvenirs de jeu : montrez-nous tout !',
      '• **Demandez l\'accord** des personnes reconnaissables, et des parents pour un mineur.',
      '• **Créditez** le ou la photographe et l\'artisan.',
      '• Quelqu\'un vous demande de retirer sa photo ? Retirez-la, sans discuter.',
    ].join('\n')),
  ]), true);
  const sujet = STRUCTURE.flatMap((c) => c.salons).find((c) => c.cle === 'presentations')!.sujet;
  await discord('PATCH', `/channels/${s.presentations}`, { topic: sujet }).catch(() => null);
  // premier message tout de suite, puis chaque lundi
  if (!config.messages.recherche) await publierRecherche(config, site);
  for (const [salon, id] of anciens) await discord('DELETE', `/channels/${salon}/messages/${id}`).catch(() => null);
}

// GN publiés, à venir, ouverts à tous et non complets : un seul message par semaine, qui remplace le précédent
const RECHERCHE_MAX = 8;
async function publierRecherche(config: any, site: string) {
  const salon = config.salons.recherche_joueurs;
  if (!salon) return;
  const { data, error } = await sb.rpc('discord_gns_recherche');
  if (error) throw error;
  const gns = (data as any[]) || [];
  const ancien = config.messages.recherche;
  delete config.messages.recherche;
  if (gns.length) {
    const pluriel = (n: number, un: string, des: string) => `**${n}** ${n > 1 ? des : un}`;
    const blocs = gns.slice(0, RECHERCHE_MAX).flatMap((g) => {
      const places = [
        g.reste_joueurs === null ? 'places joueurs disponibles' : g.reste_joueurs > 0 ? pluriel(g.reste_joueurs, 'place joueur', 'places joueurs') : null,
        g.reste_pnj > 0 ? pluriel(g.reste_pnj, 'place PNJ', 'places PNJ') : null,
      ].filter(Boolean).join(' · ');
      const prix = [g.prix_joueur ? `Joueur : ${court(g.prix_joueur, 50)}` : null, g.reste_pnj > 0 && g.prix_pnj ? `PNJ : ${court(g.prix_pnj, 50)}` : null].filter(Boolean).join(' · ');
      const lignes = [`### ${court(g.nom, 80).replace(/[*_`~|\[\]]/g, '')}`, `📅 ${periodeGn(g)}, ${horodatage(heureParis(g.date_debut, 10))}`,
        g.lieu ? `📍 ${court(g.lieu, 80)}` : null, prix ? `💶 ${prix}` : null, `👥 ${places}`].filter(Boolean).join('\n');
      return [separateur, ligneBouton(lignes, 'S\'inscrire', `${site}/gn.html?g=${encodeURIComponent(g.slug)}`)];
    });
    const m = await poster(salon, cadre([
      ...await banniere(config, site, 'recherche'),
      ...blocs, separateur,
      texteV2(`-# ${gns.length > RECHERCHE_MAX ? `Et ${gns.length - RECHERCHE_MAX} autre(s) dans le [calendrier](${site}/calendrier.html). ` : ''}Places au ${dateFr(new Date().toISOString().slice(0, 10))}. Prochaine liste lundi à 18 h.`),
    ]));
    config.messages.recherche = m.id;
  }
  if (ancien) await discord('DELETE', `/channels/${salon}/messages/${ancien}`).catch(() => null);
}

// Insultes haineuses et incitations au suicide (mots entiers, sans tenir compte des majuscules)
const MOTS_INTERDITS = ['sale arabe', 'sale juif', 'sale juive', 'sale noir', 'sale noire', 'sale pute', 'sale pd', 'bougnoule*', 'bicot', 'bicots',
  'négro', 'négros', 'youpin*', 'tarlouze*', 'fils de pute', 'fdp', 'ntm', 'nique ta mère', 'enculé', 'enculés', 'suicide toi', 'suicide-toi', 'va te pendre', 'kys'];

function filtres(config: any): any[] {
  const alerte = { type: 2, metadata: { channel_id: config.salons.alertes } };
  const bloquer = (custom_message: string) => ({ type: 1, metadata: { custom_message } });
  return [
    { name: 'ForgeRôle : spam', trigger_type: 3, actions: [bloquer('Ce message ressemble à du spam. Une erreur ? Écrivez à la Modération.'), alerte] },
    { name: 'ForgeRôle : insultes et contenus sexuels', trigger_type: 4, trigger_metadata: { presets: [2, 3] }, actions: [bloquer('Ce message ne respecte pas les règles de vie du serveur.'), alerte] },
    { name: 'ForgeRôle : mentions en masse', trigger_type: 5, trigger_metadata: { mention_total_limit: 6, mention_raid_protection_enabled: true },
      actions: [bloquer('Trop de personnes mentionnées d\'un coup.'), alerte, { type: 3, metadata: { duration_seconds: 600 } }] },
    { name: 'ForgeRôle : propos haineux', trigger_type: 1, trigger_metadata: { keyword_filter: MOTS_INTERDITS }, actions: [bloquer('Ce message ne respecte pas les règles de vie du serveur.'), alerte] },
    { name: 'ForgeRôle : invitations et liens suspects', trigger_type: 1,
      trigger_metadata: { regex_patterns: [
        '(?i)discord(?:app)?\\.(?:gg|com/invite)/\\S+',
        '(?i)(?:free|gratuit|offert)\\S*\\s+(?:discord\\s+)?nitro|nitro\\s+(?:gratuit|offert|free)',
        '(?i)https?://(?:www\\.)?(?:bit\\.ly|tinyurl\\.com|grabify\\.link|iplogger\\.\\w+|cutt\\.ly|is\\.gd)/',
      ] },
      actions: [bloquer('Seuls les orgas et les partenaires postent des invitations Discord. Les liens raccourcis ne sont pas acceptés.'), alerte],
      // les partenaires y donnent l'adresse de leur serveur
      exempt_channels: [config.salons.partenaires].filter(Boolean),
      exempt_roles: ['moderation', 'orga', 'association', 'partenaire'].map((r) => config.roles[r]).filter(Boolean) },
  ];
}

// Questions d'arrivée, écran de bienvenue, rôles au choix et filtre. N'ajoute que ce qui manque :
// ce que l'admin a changé à la main sur Discord est gardé. Renvoie ce qu'il lui reste à faire.
async function accueilEtSecurite(guild: string, infos: any, config: any): Promise<string[]> {
  const aFaire: string[] = [];
  config.refus = [];
  const essayer = async (quoi: string, f: () => Promise<unknown>) => {
    try { await f(); } catch (e) {
      console.error('Discord, accueil :', quoi, e);
      // le motif donné par Discord, pour le journal de publication (sans l'adresse appelée, qui contient des identifiants)
      config.refus.push(`${quoi} : ${String((e as Error).message).replace(/ \/\S+/, '')}`);
      aFaire.push(`${quoi} : Discord a refusé. Réessayez plus tard, ou réglez-le à la main dans les paramètres du serveur.`);
    }
  };
  await essayer('Filtre automatique', async () => {
    const deja: any[] = await discord('GET', `/guilds/${guild}/auto-moderation/rules`);
    for (const f of filtres(config)) {
      // le filtre de mentions que Discord crée tout seul (20 mentions, sans alerte) prend nos réglages ; renommé, il n'est plus repris
      const origine = f.trigger_type === 5 && deja.find((d) => d.trigger_type === 5 && d.name === 'Block Mention Spam');
      if (origine) {
        try {
          await discord('PATCH', `/guilds/${guild}/auto-moderation/rules/${origine.id}`, { ...f, trigger_type: undefined, enabled: true }, 'ForgeRôle : filtre automatique');
        } catch (e) {
          // tant que personne n'y a touché, Discord le montre sans l'avoir enregistré (404) : on crée le nôtre, qui le remplace
          if (!(e instanceof ErreurDiscord && e.status === 404)) throw e;
          await discord('POST', `/guilds/${guild}/auto-moderation/rules`, { ...f, event_type: 1, enabled: true }, 'ForgeRôle : filtre automatique');
        }
        continue;
      }
      // un seul filtre de spam, de mots prédéfinis et de mentions par serveur
      if (deja.some((d) => d.name === f.name || (f.trigger_type !== 1 && d.trigger_type === f.trigger_type))) continue;
      await discord('POST', `/guilds/${guild}/auto-moderation/rules`, { ...f, event_type: 1, enabled: true }, 'ForgeRôle : filtre automatique');
    }
  });
  if (!(infos.features || []).includes('COMMUNITY')) {
    aFaire.push('Activez la « Communauté » dans les paramètres du serveur Discord, puis recommencez : sans elle, ni forums, ni questions d\'accueil, ni règles à accepter.');
    return aFaire;
  }
  await essayer('Niveau de sécurité', () => discord('PATCH', `/guilds/${guild}`, {
    // au moins 5 minutes d'ancienneté sur Discord avant d'écrire ; jamais moins que ce qui est déjà réglé
    verification_level: Math.max(infos.verification_level || 0, 2), explicit_content_filter: 2, safety_alerts_channel_id: config.salons.alertes,
  }, 'ForgeRôle : sécurité'));
  // alertes d'arrivée massive de comptes, dans #alertes : activées une seule fois, l'admin peut ensuite les couper
  if (!config.alertes_raid) {
    await essayer('Alertes de raid', async () => {
      const { features } = await discord('GET', `/guilds/${guild}`);
      if (features.includes('RAID_ALERTS_DISABLED')) {
        await discord('PATCH', `/guilds/${guild}`, { features: features.filter((x: string) => x !== 'RAID_ALERTS_DISABLED') }, 'ForgeRôle : alertes de raid');
      }
      config.alertes_raid = true;
    });
  }

  await essayer('Questions d\'accueil', async () => {
    const roles: any[] = await discord('GET', `/guilds/${guild}/roles`);
    config.choix = { ...(config.choix || {}) };
    for (const c of QUESTIONS.flatMap((q) => q.choix)) {
      if (!c.role || roles.some((r) => r.id === config.choix[c.cle])) continue;
      // un rôle du même nom n'est repris que s'il ne donne aucun droit
      const memeNom = roles.find((r) => r.name === c.role && !r.managed && r.permissions === '0');
      config.choix[c.cle] = memeNom ? memeNom.id
        : (await discord('POST', `/guilds/${guild}/roles`, { name: c.role, permissions: '0', hoist: false, mentionable: false }, 'ForgeRôle : rôle au choix')).id;
    }
    const actuel = await discord('GET', `/guilds/${guild}/onboarding`);
    const posees: string[] = config.questions || [];
    let rang = 0n;
    const nouvelId = () => String((BigInt(Date.now() - 1420070400000) << 22n) + rang++);
    const prompts = (actuel.prompts || []).map((p: any) => ({
      ...p,
      options: p.options.map((o: any) => ({
        id: o.id, title: o.title, description: o.description, channel_ids: o.channel_ids, role_ids: o.role_ids,
        emoji_id: o.emoji?.id ?? null, emoji_name: o.emoji?.name ?? null, emoji_animated: !!o.emoji?.animated,
      })),
    }));
    for (const q of QUESTIONS) {
      // chaque question n'est posée qu'une fois : renommée ou supprimée à la main, elle ne revient pas
      if (posees.includes(q.titre) || prompts.some((p: any) => p.title === q.titre)) continue;
      prompts.push({
        id: nouvelId(), type: q.choix.length > 12 ? 1 : 0, title: q.titre, single_select: !q.plusieurs, required: q.obligatoire, in_onboarding: q.arrivee,
        options: q.choix.map((c) => ({
          id: nouvelId(), title: c.titre, description: c.detail || null, emoji_id: null, emoji_name: c.emoji, emoji_animated: false,
          role_ids: c.role ? [config.choix[c.cle]] : [], channel_ids: (c.salons || []).map((x) => config.salons[x]).filter(Boolean),
        })),
      });
    }
    const defaut = [...new Set([...(actuel.default_channel_ids || []), ...SALONS_DEFAUT.map((c) => config.salons[c]).filter(Boolean)])];
    await discord('PUT', `/guilds/${guild}/onboarding`, { prompts, default_channel_ids: defaut, enabled: true, mode: actuel.mode ?? 0 }, 'ForgeRôle : questions d\'accueil');
    config.questions = QUESTIONS.map((q) => q.titre);
  });

  await essayer('Écran de bienvenue', () => discord('PATCH', `/guilds/${guild}/welcome-screen`, {
    enabled: true, description: 'Joueurs, PNJ, orgas, artisans : le grandeur nature se forge ici, ensemble.',
    welcome_channels: [
      ['bienvenue', 'Lire les règles de vie', '📜'], ['presentations', 'Se présenter', '👋'], ['recherche_joueurs', 'Trouver un GN avec des places', '🧭'],
      ['calendrier', 'Voir les nouveaux GN', '📅'], ['aide', 'Demander un coup de main', '❓'],
    ].filter(([c]) => config.salons[c]).map(([c, description, emoji_name]) => ({ channel_id: config.salons[c], description, emoji_id: null, emoji_name })),
  }, 'ForgeRôle : écran de bienvenue'));

  // Discord ne laisse pas un bot activer l'acceptation des règles
  if (!(infos.features || []).includes('MEMBER_VERIFICATION_GATE_ENABLED')) {
    aFaire.push('Rendez les règles obligatoires : dans les paramètres du serveur Discord, partie sécurité (ou « Accès »), activez « Les membres doivent accepter les règles avant de parler », recopiez-y celles de #bienvenue, puis recliquez ici.');
  }
  return aFaire;
}

// Salons retirés de l'accueil : sortis des questions et du filtre, puis supprimés si personne d'autre que le bot n'y a écrit
const SALONS_RETIRES: Record<string, { nom: string; choix: Record<string, string> }> = {
  recherche_gn: { nom: '#recherche-gn', choix: { 'Trouver un GN ou des joueurs': 'Trouver un GN' } },
};
async function retirerSalons(guild: string, config: any) {
  for (const [cle, retire] of Object.entries(SALONS_RETIRES)) {
    const id = config.salons[cle];
    if (!id) continue;
    try {
      const o = await discord('GET', `/guilds/${guild}/onboarding`);
      const prompts = (o.prompts || []).map((p: any) => ({ ...p, options: p.options.map((x: any) => ({
        id: x.id, title: retire.choix[x.title] || x.title, description: x.description, role_ids: x.role_ids, channel_ids: x.channel_ids.filter((c: string) => c !== id),
        emoji_id: x.emoji?.id ?? null, emoji_name: x.emoji?.name ?? null, emoji_animated: !!x.emoji?.animated,
      })).filter((x: any) => x.role_ids.length || x.channel_ids.length) })).filter((p: any) => p.options.length);
      await discord('PUT', `/guilds/${guild}/onboarding`, { prompts, default_channel_ids: o.default_channel_ids.filter((c: string) => c !== id), enabled: o.enabled, mode: o.mode }, 'ForgeRôle : salon retiré');
      // le filtre qui citait ce salon reprend sa version actuelle
      const regles: any[] = await discord('GET', `/guilds/${guild}/auto-moderation/rules`);
      for (const r of regles.filter((x) => (x.exempt_channels || []).includes(id))) {
        const f = filtres(config).find((x) => x.name === r.name);
        await discord('PATCH', `/guilds/${guild}/auto-moderation/rules/${r.id}`, f ? { actions: f.actions, exempt_channels: f.exempt_channels || [] } : { exempt_channels: r.exempt_channels.filter((c: string) => c !== id) }, 'ForgeRôle : salon retiré');
      }
      const actifs = (await discord('GET', `/guilds/${guild}/threads/active`)).threads.filter((f: any) => f.parent_id === id);
      const archives = (await discord('GET', `/channels/${id}/threads/archived/public`)).threads;
      if ([...actifs, ...archives].some((f: any) => f.owner_id !== APP_ID || f.message_count > 0)) {
        config.a_faire.push(`${retire.nom} ne sert plus, mais des personnes y ont écrit : supprimez-le vous-même sur Discord si vous n'en avez plus besoin.`);
      } else {
        await discord('DELETE', `/channels/${id}`, undefined, 'ForgeRôle : salon retiré');
      }
      delete config.salons[cle];
      delete config.messages[`lire_${cle}`];
    } catch (e) {
      if (e instanceof ErreurDiscord && e.status === 404) { delete config.salons[cle]; delete config.messages[`lire_${cle}`]; continue; }
      console.error('Discord, salon retiré :', cle, e);
      config.a_faire.push(`${retire.nom} n'a pas pu être retiré. Recliquez dans une minute.`);
    }
  }
}

// Soirée vocale des orgas : le premier jeudi du mois à 21 h, en événement récurrent dans Vocal Orgas
async function soireeOrgas(bot: any, active: boolean, existant: string | null): Promise<string | null> {
  if (existant) {
    const la = await discord('GET', `/guilds/${bot.guild}/scheduled-events/${existant}`).catch((e) => {
      if (e instanceof ErreurDiscord && e.status === 404) return null;
      throw e;
    });
    if (la && active) return existant;
    if (la) await discord('DELETE', `/guilds/${bot.guild}/scheduled-events/${existant}`);
  }
  if (!active) return null;
  if (!bot.salons?.vocal_orgas) throw new Error('Le salon Vocal Orgas manque : cliquez d\'abord sur « Recréer les salons et rôles manquants ».');
  const premierJeudi = (annee: number, mois: number) => {
    const jour = 1 + (4 - new Date(Date.UTC(annee, mois, 1)).getUTCDay() + 7) % 7;
    return heureParis(new Date(Date.UTC(annee, mois, jour)).toISOString().slice(0, 10), 21);
  };
  const m = new Date();
  let debut = premierJeudi(m.getUTCFullYear(), m.getUTCMonth());
  if (debut.getTime() < Date.now() + 3600 * 1000) debut = premierJeudi(m.getUTCFullYear(), m.getUTCMonth() + 1);
  const e = await discord('POST', `/guilds/${bot.guild}/scheduled-events`, {
    name: 'Soirée vocale des orgas', privacy_level: 2, entity_type: 2, channel_id: bot.salons.vocal_orgas,
    description: 'Une heure ou deux entre orgas pour parler de vos GN, de vos galères et de vos trouvailles. Venez comme vous êtes, avec ou sans micro.',
    scheduled_start_time: debut.toISOString(),
    recurrence_rule: { start: debut.toISOString(), frequency: 1, interval: 1, by_n_weekday: [{ n: 1, day: 3 }] },
  }, 'ForgeRôle : soirée des orgas');
  return e.id;
}

// Voir, écrire, intégrer des liens, lire l'historique
const ACCES_BOT = P.VOIR | P.ECRIRE | 16384n | 65536n;
async function accesBot(salon: string) {
  try {
    await discord('PUT', `/channels/${salon}/permissions/${APP_ID}`, { type: 1, allow: String(ACCES_BOT), deny: '0' }, 'ForgeRôle : accès du bot');
  } catch (e) {
    if (e instanceof ErreurDiscord && (e.status === 403 || e.status === 404)) {
      throw new Error('Le bot n\'a pas accès aux salons privés du serveur ForgeRôle. Sur Discord, donnez le droit « Administrateur » au rôle du bot (Paramètres du serveur > Rôles), puis recommencez.');
    }
    throw e;
  }
}

async function installerForge(guild: string) {
  const { site, bot } = await reglagesForge();
  const config = { ...bot, guild, roles: { ...(bot.roles || {}) }, salons: { ...(bot.salons || {}) }, messages: { ...(bot.messages || {}) } };
  const [infos, roles, salons]: any[] = await Promise.all([
    discord('GET', `/guilds/${guild}`), discord('GET', `/guilds/${guild}/roles`), discord('GET', `/guilds/${guild}/channels`),
  ]);
  config.guild_nom = infos.name;
  // sur le serveur ForgeRôle, le bot crée et règle des salons privés : il lui faut le droit administrateur
  const moiBot = await discord('GET', `/guilds/${guild}/members/${APP_ID}`);
  const droitsBot = roles.filter((r: any) => r.id === guild || (moiBot.roles || []).includes(r.id))
    .reduce((t: bigint, r: any) => t | BigInt(r.permissions), 0n);
  if (infos.owner_id !== APP_ID && !(droitsBot & P.ADMIN)) {
    throw new Error('Le bot n\'a pas le droit « Administrateur » sur ce serveur. Sur Discord : Paramètres du serveur > Rôles > rôle « ForgeRôle Test » (ou « ForgeRôle ») > Permissions avancées > Administrateur, enregistrez, puis recommencez ici.');
  }
  const communaute = (infos.features || []).includes('COMMUNITY');
  // rôles
  for (const [cle, nom, coul, perms] of ROLES_FORGE) {
    const id = config.roles[cle];
    if (id && roles.some((r: any) => r.id === id)) continue;
    const memeNom = roles.find((r: any) => r.name === nom && !r.managed);
    config.roles[cle] = memeNom ? memeNom.id
      : (await discord('POST', `/guilds/${guild}/roles`, { name: nom, color: coul, hoist: cle !== 'joueur', permissions: String(perms) }, 'ForgeRôle : installation')).id;
  }
  const tous = guild; // le rôle @everyone a l'identifiant du serveur
  const parId = new Map(salons.map((s: any) => [s.id, s]));
  const trouver = (nom: string, type: number, parent: string | null) =>
    salons.find((s: any) => s.name === nom && s.type === type && (s.parent_id || null) === parent);
  let rang = 0;
  for (const cat of STRUCTURE) {
    const droitsCat: any[] = [];
    if (cat.prive) {
      droitsCat.push({ id: tous, type: 0, allow: '0', deny: String(P.VOIR) });
      for (const r of cat.prive) droitsCat.push({ id: config.roles[r], type: 0, allow: String(P.VOIR), deny: '0' });
      // le bot lui-même garde l'accès, même sans le droit administrateur
      droitsCat.push({ id: APP_ID, type: 1, allow: String(ACCES_BOT), deny: '0' });
    }
    let catId = config.salons[`cat_${cat.cle}`];
    if (catId && parId.has(catId) && cat.prive) await accesBot(catId);
    if (!catId || !parId.has(catId)) {
      const existe = trouver(cat.nom, 4, null);
      catId = existe ? existe.id
        : (await discord('POST', `/guilds/${guild}/channels`, { name: cat.nom, type: 4, position: rang, permission_overwrites: droitsCat }, 'ForgeRôle : installation')).id;
      config.salons[`cat_${cat.cle}`] = catId;
    }
    rang++;
    for (const s of cat.salons) {
      const id = config.salons[s.cle];
      if (id && parId.has(id)) {
        // salon privé déjà là : on (re)donne l'accès au bot
        if (cat.prive) await accesBot(id);
        continue;
      }
      let type = s.type;
      if (!communaute && (type === 5 || type === 15)) type = 0; // annonces et forums : serveur « communauté » seulement
      const existe = trouver(s.nom, type, catId);
      if (existe) { config.salons[s.cle] = existe.id; continue; }
      const droits = [...droitsCat];
      if (s.lecture) {
        const refus = P.ECRIRE | P.ECRIRE_FILS | P.CREER_FILS;
        const i = droits.findIndex((d) => d.id === tous);
        if (i >= 0) droits[i] = { ...droits[i], deny: String(BigInt(droits[i].deny) | refus) };
        else droits.push({ id: tous, type: 0, allow: '0', deny: String(refus) });
        for (const r of ['admin', ...(s.ecrivent || [])]) droits.push({ id: config.roles[r], type: 0, allow: String(P.ECRIRE), deny: '0' });
      }
      const corps: any = { name: s.nom, type, parent_id: catId, permission_overwrites: droits };
      if (s.sujet) corps.topic = s.sujet;
      if (type === 15 && s.tags) corps.available_tags = s.tags.map((t) => ({ name: t }));
      config.salons[s.cle] = (await discord('POST', `/guilds/${guild}/channels`, corps, 'ForgeRôle : installation')).id;
    }
  }
  // salons créés : on retient l'avancement, pour ne rien refaire si la suite échoue
  const garder = () => sb.from('forge_reglages').update({ discord_bot: config }).eq('id', 1);
  await garder();
  await messagesAccueil(config, site);
  // forums d'entraide : rappel épinglé que les demandes officielles passent par le site (choix de Ferdi)
  const LIRE: Record<string, { titre: string; texte: string }> = {
    aide: { titre: '📌 À lire : entraide ici, demandes sur le site', texte: [
      'Ce forum sert à **s\'entraider entre utilisateurs** de ForgeRôle : comment faire ceci, où trouver cela…',
      `L'équipe ForgeRôle ne suit pas ce forum comme un guichet. Pour un problème de compte, un bug ou l'ouverture d'un GN, écrivez-nous par le [formulaire de contact](${site}/contact.html) : votre demande est suivie et vous recevez la réponse.`,
      `Beaucoup de réponses sont déjà dans l'[aide du site](${site}/aide.html).`,
    ].join('\n\n') },
    suggestions: { titre: '📌 À lire : comment proposer une idée', texte: [
      'Ici, on **discute des idées** entre nous et on vote avec les réactions 👍.',
      `Pour qu'une suggestion arrive vraiment à l'équipe, envoyez-la avec le bouton **« Suggérer une amélioration »** en bas du menu de votre [espace ForgeRôle](${site}/espace.html), ou par le [formulaire de contact](${site}/contact.html?motif=suggestion).`,
    ].join('\n\n') },
  };
  for (const cle of Object.keys(LIRE)) {
    const salon = config.salons[cle];
    if (!salon) continue;
    const s = STRUCTURE.flatMap((c) => c.salons).find((x) => x.cle === cle)!;
    await discord('PATCH', `/channels/${salon}`, { topic: s.sujet }).catch(() => null);
    if (config.messages[`lire_${cle}`]) continue;
    const corps = { embeds: [{ title: LIRE[cle].titre, color: OR, description: LIRE[cle].texte }] };
    const infosSalon = await discord('GET', `/channels/${salon}`);
    if (infosSalon.type === 15) {
      const fil = await discord('POST', `/channels/${salon}/threads`, { name: LIRE[cle].titre, message: corps });
      await discord('PATCH', `/channels/${fil.id}`, { flags: 2, locked: true }).catch(() => null); // épinglé en haut du forum
      config.messages[`lire_${cle}`] = fil.id;
    } else {
      const m = await poster(salon, corps);
      await discord('PUT', `/channels/${salon}/pins/${m.id}`).catch(() => null);
      config.messages[`lire_${cle}`] = m.id;
    }
  }
  // serveur communauté : le salon des règles et celui des alertes de Discord
  if (communaute) {
    await discord('PATCH', `/guilds/${guild}`, { rules_channel_id: config.salons.bienvenue, public_updates_channel_id: config.salons.alertes }).catch(() => null);
  }
  await garder();
  config.a_faire = await accueilEtSecurite(guild, infos, config);
  await retirerSalons(guild, config);
  if (config.sans_image) config.a_faire.push('Les bannières des messages d\'accueil n\'étaient pas encore en ligne : recliquez dans une minute.');
  delete config.sans_image;
  config.version_accueil = VERSION_ACCUEIL;
  await garder();
  return config;
}

// ---------------------------------------------------------------------
//  File de travail (appelée par la base)
// ---------------------------------------------------------------------
async function poster(salon: string, message: unknown) {
  return discord('POST', `/channels/${salon}/messages`, message);
}

async function traiter(t: any, finAvant: number) {
  const { site, bot } = await reglagesForge();
  switch (t.quoi) {
    case 'roles': {
      const discordId = await compteDiscord(t.user_id);
      if (!discordId) return;
      let guild = bot.guild as string | undefined;
      let d: any = null;
      if (t.gn_id) {
        d = await gnDiscord(t.gn_id);
        guild = d?.guild_id && moduleActif(d.gns) ? d.guild_id : undefined;
      }
      if (guild) await synchroniserMembre(guild, discordId, t.user_id);
      if (guild && d) await synchroniserSalons(d, discordId, t.user_id);
      return;
    }
    case 'compte': {
      const discordId = await compteDiscord(t.user_id);
      if (!discordId) return;
      const { data: parts } = await sb.from('participations').select('gn_id').eq('user_id', t.user_id);
      const gns = (parts || []).map((p: any) => p.gn_id);
      const { data: liens } = gns.length ? await sb.from('gn_discord').select('*').in('gn_id', gns).not('guild_id', 'is', null) : { data: [] };
      const guilds = new Set<string>((liens || []).map((l: any) => l.guild_id));
      if (bot.guild) guilds.add(bot.guild);
      for (const g of guilds) await synchroniserMembre(g, discordId, t.user_id);
      for (const l of liens || []) await synchroniserSalons(l, discordId, t.user_id);
      return;
    }
    case 'retirer': {
      const { data: liens } = await sb.from('gn_discord').select('*').not('guild_id', 'is', null);
      const guilds = new Set<string>((liens || []).map((l: any) => l.guild_id));
      if (bot.guild) guilds.add(bot.guild);
      for (const g of guilds) await synchroniserMembre(g, t.donnees.discord_id, null);
      for (const l of liens || []) await synchroniserSalons(l, t.donnees.discord_id, null);
      return;
    }
    case 'roles_gn': {
      const guild = await preparerRolesGn(t.gn_id);
      if (guild) await suivreSalonsGroupes(t.gn_id);
      if (guild) await synchroniserGn(t.gn_id, guild, finAvant);
      return;
    }
    case 'annonce': {
      const d = await gnDiscord(t.gn_id);
      if (!d?.salon_annonces || !moduleActif(d.gns)) return;
      const { data: a } = await sb.from('annonces').select('titre, contenu, publie_le').eq('id', t.donnees.annonce).maybeSingle();
      if (!a) return;
      const mentions = d.mentions ? [d.roles?.joueur, d.roles?.pnj].filter(Boolean) : [];
      await poster(d.salon_annonces, {
        content: mentions.map((r: string) => `<@&${r}>`).join(' ') || undefined,
        allowed_mentions: { roles: mentions, parse: [] },
        embeds: [{
          title: court(a.titre, 250), description: mdDiscord(a.contenu, 3900), color: couleur(d.gns.accent),
          url: `${site}/espace.html?gn=${encodeURIComponent(d.gns.slug)}#accueil`,
          footer: { text: `${d.gns.nom} · annonce de l'équipe orga` }, timestamp: a.publie_le,
        }],
      });
      return;
    }
    case 'rappel': {
      const d = await gnDiscord(t.gn_id);
      if (!d?.salon_rappels || !moduleActif(d.gns)) return;
      const { data: taches } = await sb.from('taches').select('titre, echeance').eq('gn_id', t.gn_id)
        .eq('echeance', t.donnees.jour).is('cible_groupes', null).order('ordre');
      if (!taches?.length) return;
      const mentions = d.mentions ? [d.roles?.joueur, d.roles?.pnj].filter(Boolean) : [];
      await poster(d.salon_rappels, {
        content: mentions.map((r: string) => `<@&${r}>`).join(' ') || undefined,
        allowed_mentions: { roles: mentions, parse: [] },
        embeds: [{
          title: `⏳ À faire avant le ${dateFr(t.donnees.jour)}`, color: couleur(d.gns.accent),
          description: `${taches.map((x: any) => `• ${x.titre}`).join('\n')}\n\nCochez-les dans [votre espace](${site}/espace.html?gn=${encodeURIComponent(d.gns.slug)}#accueil), ou tapez \`/mes-taches\`.`,
          footer: { text: d.gns.nom },
        }],
      });
      return;
    }
    case 'calendrier': {
      if (!bot.salons?.calendrier) return;
      const { data: g } = await sb.from('gns').select(CHAMPS_GN).eq('id', t.gn_id).maybeSingle();
      if (!g || g.statut !== 'publie' || g.desactive_le) return;
      // l'événement Discord d'abord, pour mettre son lien sous l'annonce
      const evenement = await evenementsGn(g.id, site, bot);
      const { embed, boutons } = await embedGn(g, site, { titre: '🗓️ ' });
      if (evenement && bot.guild) boutons[0].components.push({ type: 2, style: 5, label: 'Événement Discord', url: `https://discord.com/events/${bot.guild}/${evenement}` });
      await poster(bot.salons.calendrier, {
        // seules les personnes qui ont pris le rôle « Alerte nouveaux GN » sont notifiées
        content: `✨ **Nouveau GN sur ForgeRôle** : ${court(g.nom, 150)}${bot.choix?.alerte_gn ? ` <@&${bot.choix.alerte_gn}>` : ''}`,
        allowed_mentions: { parse: [], roles: bot.choix?.alerte_gn ? [bot.choix.alerte_gn] : [] },
        embeds: [{ ...embed, timestamp: new Date().toISOString() }], components: boutons,
      });
      return;
    }
    case 'mp': {
      const d = await gnDiscord(t.gn_id);
      if (!d?.messages_prives || !moduleActif(d.gns)) return;
      const { data: c } = await sb.from('discord_comptes').select('discord_id, messages_prives').eq('user_id', t.user_id).maybeSingle();
      if (!c?.messages_prives) return;
      const discordId = c.discord_id as string;
      const lien = `${site}/espace.html?gn=${encodeURIComponent(d.gns.slug)}`;
      const nom = t.donnees.nom ? `« ${court(t.donnees.nom, 100)} »` : '';
      const m: Record<string, any> = {
        inscription: { title: '🎉 Inscription validée', description: `Votre inscription à ${d.gns.nom} est validée par l'équipe orga. Bienvenue dans le jeu !`, url: `${lien}#accueil` },
        document_demande: { title: '📎 Document à envoyer', description: `L'équipe orga vous demande un document : ${nom}.${t.donnees.echeance ? `\nÀ envoyer avant le ${dateFr(t.donnees.echeance)}.` : ''}`, url: `${lien}#envois` },
        formulaire: { title: '📋 Formulaire à remplir', description: `L'équipe orga vous pose quelques questions : ${nom}.${t.donnees.echeance ? `\nÀ remplir avant le ${dateFr(t.donnees.echeance)}.` : ''}`, url: `${lien}#mes-formulaires/${t.donnees.id}` },
        fiche: { title: '✅ Fiche de personnage validée', description: `Votre fiche ${nom} est validée par l'équipe orga.`, url: `${lien}#personnage` },
        bg: { title: '📜 Votre BG est disponible', description: `Votre BG ${nom} est prêt à lire dans votre espace.`, url: `${lien}#bg` },
        retrait: { title: '🚪 Inscription annulée', description: `L'équipe orga de ${d.gns.nom} a annulé votre inscription.${t.donnees.motif ? `\nMotif : ${court(t.donnees.motif, 500)}` : ''}`, url: `${site}/gn.html?g=${encodeURIComponent(d.gns.slug)}` },
        document: { title: '⚠️ Document refusé', description: `Votre document ${nom} a été refusé par l'équipe orga.${t.donnees.motif ? `\nMotif : ${court(t.donnees.motif, 500)}` : ''}\nVous pouvez en déposer un nouveau.`, url: `${lien}#envois` },
      };
      const e = m[t.donnees.sujet];
      if (!e) return;
      e.description += `\n\n*Message automatique de ForgeRôle : merci de ne pas y répondre, utilisez le site. Pour ne plus recevoir ces messages : [Mon profil](${site}/espace.html#profil/preferences) > Compte Discord.*`;
      await messagePrive(discordId, { embeds: [{ ...e, color: couleur(d.gns.accent), footer: { text: `${d.gns.nom} · message automatique, ne pas répondre` } }] });
      return;
    }
    case 'alerte_orga': {
      const d = await gnDiscord(t.gn_id);
      if (!d?.salon_orga || !moduleActif(d.gns)) return;
      const lien = `${site}/espace.html?gn=${encodeURIComponent(d.gns.slug)}`;
      const nom = t.donnees.nom ? court(t.donnees.nom, 150) : '';
      const m: Record<string, any> = {
        fiche: { title: '📝 Fiche à valider', description: nom || 'Personnage sans nom', url: `${lien}#joueurs` },
        document: { title: '📎 Document reçu', description: nom || 'Document', url: `${lien}#documents-recus` },
        question: { title: '❓ Nouvelle question d\'un joueur', description: nom || 'Sans sujet', url: `${lien}#questions-orga` },
        partenaire: { title: '🤝 Partenaire du GN', description: nom || 'Nouvelle demande de partenaire', url: `${lien}#partenaires-gn` },
        depart: { title: '🚪 Désinscription', description: `${nom || 'Un participant'} a quitté le GN.${Number(t.donnees.attente) > 0 ? `\nUne place se libère : ${t.donnees.attente} personne(s) en liste d'attente.` : ''}`, url: `${lien}#${Number(t.donnees.attente) > 0 ? 'attente' : 'joueurs'}` },
      };
      const e = m[t.donnees.sujet];
      if (e) await poster(d.salon_orga, { embeds: [{ ...e, color: couleur(d.gns.accent), footer: { text: d.gns.nom } }] });
      return;
    }
    case 'evenement': {
      await evenementsGn(t.gn_id, site, bot, t.donnees?.image === true);
      return;
    }
    case 'partenaire': {
      if (!bot.salons?.partenaires) return;
      const { data: p } = await sb.from('partenaires').select('nom, slug, genre, categorie, accroche, ville, accent, actif').eq('id', t.donnees.partenaire).maybeSingle();
      if (!p?.actif || !p.slug) return;
      const cats: Record<string, string> = { artisan: 'Artisan', costumier: 'Costumier', lieu: 'Lieu', boutique: 'Boutique', association: 'Association', affilie: 'Affilié', autre: '' };
      await poster(bot.salons.partenaires, { embeds: [{
        title: `${p.genre === 'association' ? '🤝 Nouvelle association' : '✨ Nouveau partenaire'} : ${court(p.nom, 200)}`,
        url: `${site}/vitrine.html?v=${encodeURIComponent(p.slug)}`, color: couleur(p.accent),
        description: [p.accroche, [cats[p.categorie], p.ville].filter(Boolean).join(' · ')].filter(Boolean).join('\n') || 'Découvrez sa vitrine sur ForgeRôle.',
      }] });
      return;
    }
    // lot « Partenaires présents » : présence acceptée sur un GN, et nouveaux événements des vitrines
    case 'presence_partenaire': {
      if (!bot.salons?.evenements_partenaires) return;
      const [{ data: p }, { data: g }, { data: l }] = await Promise.all([
        sb.from('partenaires').select('nom, slug, genre, categorie, accent, actif').eq('id', t.donnees.partenaire).maybeSingle(),
        sb.from('gns').select('slug, nom, date_debut, date_fin, lieu, statut, desactive_le').eq('id', t.gn_id).maybeSingle(),
        sb.from('gn_partenaires').select('statut, presence').eq('gn_id', t.gn_id).eq('partenaire_id', t.donnees.partenaire).maybeSingle(),
      ]);
      if (!p?.actif || !p.slug || !g || g.statut !== 'publie' || g.desactive_le || l?.statut !== 'accepte') return;
      const quand = g.date_debut ? (g.date_fin && g.date_fin !== g.date_debut ? `du ${dateFr(g.date_debut)} au ${dateFr(g.date_fin)}` : `le ${dateFr(g.date_debut)}`) : '';
      await poster(bot.salons.evenements_partenaires, { embeds: [{
        title: `⚒️ ${court(p.nom, 120)} sera présent sur ${court(g.nom, 120)}`,
        url: `${site}/gn.html?g=${encodeURIComponent(g.slug)}`, color: couleur(p.accent),
        description: [l.presence ? court(l.presence, 200) : null, [quand, g.lieu].filter(Boolean).join(' · ') || null,
          `[Voir la vitrine de ${court(p.nom, 100)}](${site}/vitrine.html?v=${encodeURIComponent(p.slug)})`].filter(Boolean).join('\n'),
      }] });
      return;
    }
    case 'evenement_partenaire': {
      if (!bot.salons?.evenements_partenaires) return;
      const { data: p } = await sb.from('partenaires').select('nom, slug, accent, actif').eq('id', t.donnees.partenaire).maybeSingle();
      const e = t.donnees.evenement || {};
      if (!p?.actif || !p.slug || !e.titre || !e.date_debut) return;
      const types: Record<string, string> = { festival: 'Festival', gn: 'GN', salon: 'Salon', fete: 'Fête', marche: 'Marché', autre: '' };
      const quand = e.date_fin && e.date_fin !== e.date_debut ? `Du ${dateFr(e.date_debut)} au ${dateFr(e.date_fin)}` : `Le ${dateFr(e.date_debut)}`;
      const vitrine = `${site}/vitrine.html?v=${encodeURIComponent(p.slug)}`;
      await poster(bot.salons.evenements_partenaires, { embeds: [{
        title: `📍 ${court(p.nom, 100)} : ${court(e.titre, 140)}`,
        url: /^https:\/\//.test(e.url || '') ? e.url : `${vitrine}#evenements`, color: couleur(p.accent),
        description: [[types[e.type], `**${quand}**`, e.lieu ? court(e.lieu, 120) : null].filter(Boolean).join(' · '),
          e.description ? mdDiscord(e.description, 300) : null, `[Voir la vitrine](${vitrine})`].filter(Boolean).join('\n'),
      }] });
      return;
    }
    // mise en place du serveur ForgeRôle relancée par la publication du site
    case 'installer': {
      if (bot.guild) await installerForge(bot.guild);
      return;
    }
    case 'recherche': {
      if (!bot.salons?.recherche_joueurs) return;
      const config = { ...bot, messages: { ...(bot.messages || {}) } };
      await publierRecherche(config, site);
      delete config.sans_image;
      await sb.from('forge_reglages').update({ discord_bot: config }).eq('id', 1);
      return;
    }
    case 'sondage': {
      if (!bot.salons?.discussion || !bot.animation?.sondage) return;
      const maintenant = new Date();
      const s = SONDAGES[(maintenant.getUTCFullYear() * 12 + maintenant.getUTCMonth()) % SONDAGES.length];
      await poster(bot.salons.discussion, { poll: {
        question: { text: s.question }, duration: 7 * 24, allow_multiselect: !!s.plusieurs, layout_type: 1,
        answers: s.reponses.map(([emoji, text]) => ({ poll_media: { text, emoji: { name: emoji } } })),
      } });
      return;
    }
    case 'annonce_forge': {
      if (!bot.salons?.annonces) return;
      const m = await poster(bot.salons.annonces, { embeds: [{
        title: court(t.donnees.sujet, 250), description: t.donnees.corps, color: OR, url: `${site}/`,
        footer: { text: 'ForgeRôle' }, timestamp: t.cree_le,
      }] });
      // salon d'annonces : les serveurs qui le suivent (Discord des GN) reçoivent le message
      await discord('POST', `/channels/${bot.salons.annonces}/messages/${m.id}/crosspost`).catch(() => null);
      return;
    }
    case 'alerte': {
      if (!bot.salons?.alertes) return;
      const motifs: Record<string, string> = { creer_gn: 'Création de GN', question: 'Question', partenariat: 'Partenariat', technique: 'Problème technique', suggestion: 'Suggestion', autre: 'Autre' };
      await poster(bot.salons.alertes, {
        embeds: [{
          title: `📬 Nouvelle demande : ${motifs[t.donnees.motif] || t.donnees.motif}`, color: OR, url: `${site}/espace.html#demandes`,
          description: t.donnees.sujet ? court(t.donnees.sujet, 200) : 'Sans sujet',
        }],
      });
      return;
    }
  }
}

// ---------------------------------------------------------------------
//  Événements Discord (onglet « Événements » du serveur) pour un GN
// ---------------------------------------------------------------------
// Met à jour l'événement du GN sur le serveur ForgeRôle et sur le Discord du GN ; renvoie celui du serveur ForgeRôle
async function evenementsGn(gnId: string, site: string, bot: any, image = false): Promise<string | null> {
  const { data: g } = await sb.from('gns').select(CHAMPS_GN).eq('id', gnId).maybeSingle();
  if (!g) return null;
  let id: string | null = g.discord_evenement_id;
  if (bot.guild) {
    id = await evenementDiscord(bot.guild, g.discord_evenement_id, g.statut === 'publie' || g.statut === 'archive' ? g : null, site, image);
    if (id !== g.discord_evenement_id) await sb.from('gns').update({ discord_evenement_id: id }).eq('id', g.id);
  }
  const d = await gnDiscord(g.id);
  if (d?.guild_id && d.guild_id !== bot.guild) {
    const e = await evenementDiscord(d.guild_id, d.evenement_id, d.evenement && moduleActif(d.gns) ? g : null, site, image);
    if (e !== d.evenement_id) await sb.from('gn_discord').update({ evenement_id: e }).eq('gn_id', g.id);
  }
  return id;
}

// Bannière du GN en image de couverture (Discord la veut en data URI ; on renonce au-delà de 4 Mo)
async function imageEvenement(chemin: string | null): Promise<string | null | undefined> {
  if (!chemin) return null;
  try {
    const r = await fetch(urlFichier(chemin)!);
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !/^image\/(png|jpe?g|gif|webp)/.test(type)) return undefined;
    const octets = new Uint8Array(await r.arrayBuffer());
    if (octets.length > 4 * 1024 * 1024) return undefined;
    let bin = '';
    for (let i = 0; i < octets.length; i += 0x8000) bin += String.fromCharCode(...octets.subarray(i, i + 0x8000));
    return `data:${type.split(';')[0]};base64,${btoa(bin)}`;
  } catch {
    return undefined; // image injoignable : l'événement part sans elle
  }
}

async function evenementDiscord(guild: string, existant: string | null, g: any, site: string, image = false): Promise<string | null> {
  const aujourdhui = new Date().toISOString().slice(0, 10);
  const supprimer = async () => { if (existant) await discord('DELETE', `/guilds/${guild}/scheduled-events/${existant}`).catch(() => null); return null; };
  if (!g || g.desactive_le || g.statut === 'brouillon' || !g.date_debut) return supprimer();
  if ((g.date_fin || g.date_debut) < aujourdhui) return existant; // GN passé : on laisse l'événement tel quel
  // 10 h → 18 h, heure de Paris : ForgeRôle ne connaît que les jours
  let debut = heureParis(g.date_debut, 10);
  const fin = heureParis(g.date_fin || g.date_debut, 18);
  if (debut.getTime() < Date.now() + 5 * 60 * 1000) debut = new Date(Date.now() + 10 * 60 * 1000);
  if (fin <= debut) fin.setTime(debut.getTime() + 8 * 3600 * 1000);
  const page = `${site}/gn.html?g=${encodeURIComponent(g.slug)}`;
  const pratique = [
    g.prix_joueur ? `💶 ${court(g.prix_joueur, 60)}` : null,
    g.places_max ? `👥 ${g.places_max} places joueurs` : null,
    g.age_min ? `🔞 ${g.age_min} ans et plus` : null,
    g.inscription_mode === 'invitation' ? '🔑 Sur invitation' : null,
  ].filter(Boolean).join(' · ');
  const lien = `👉 Infos et inscriptions : ${page}`;
  const tete = [g.sous_titre ? `*${court(g.sous_titre, 200)}*` : null, pratique || null].filter(Boolean).join('\n\n');
  const place = 1000 - tete.length - lien.length - 8;
  const corps: Record<string, unknown> = {
    name: court(g.nom, 100), privacy_level: 2, entity_type: 3,
    entity_metadata: { location: court(g.lieu || 'Lieu à venir', 100) },
    scheduled_start_time: debut.toISOString(), scheduled_end_time: fin.toISOString(),
    description: court([tete || null, place > 80 ? mdDiscord(g.presentation, Math.min(place, 500)) || null : null, lien].filter(Boolean).join('\n\n'), 1000),
  };
  // couverture : à la création, ou quand la bannière change (null = la retirer)
  if (!existant || image) {
    const img = await imageEvenement(g.banniere_chemin);
    if (img !== undefined && (img || existant)) corps.image = img;
  }
  if (existant) {
    try {
      await discord('PATCH', `/guilds/${guild}/scheduled-events/${existant}`, corps, 'ForgeRôle : GN modifié');
      return existant;
    } catch (e) {
      if (!(e instanceof ErreurDiscord && e.status === 404)) throw e;
      if (!corps.image) { const img = await imageEvenement(g.banniere_chemin); if (img) corps.image = img; }
    }
  }
  try {
    return (await discord('POST', `/guilds/${guild}/scheduled-events`, corps, 'ForgeRôle : GN')).id;
  } catch (e) {
    // bot invité avant cette nouveauté, sans le droit de gérer les événements : on n'insiste pas
    if (e instanceof ErreurDiscord && e.status === 403) return null;
    throw e;
  }
}

// Message privé à un joueur ; s'il refuse les messages privés, tant pis
async function messagePrive(discordId: string, message: unknown) {
  try {
    const canal = await discord('POST', '/users/@me/channels', { recipient_id: discordId });
    await discord('POST', `/channels/${canal.id}/messages`, message);
  } catch (e) {
    if (!(e instanceof ErreurDiscord && (e.status === 403 || e.status === 400))) throw e;
  }
}

async function traiterFile() {
  const finAvant = Date.now() + 45_000;
  const bilan = { faits: 0, erreurs: 0 };
  while (Date.now() < finAvant) {
    const { data: lot, error } = await sb.rpc('discord_reserver', { n: 20 });
    if (error) throw error;
    if (!lot?.length) break;
    for (const t of lot) {
      try {
        await traiter(t, finAvant);
        await sb.from('discord_file').delete().eq('id', t.id);
        bilan.faits++;
      } catch (e) {
        console.error('Discord', t.quoi, e);
        // la réservation reste : nouvel essai au plus tôt 5 minutes plus tard, pas 5 essais d'affilée
        await sb.from('discord_file').update({ erreur: String(e).slice(0, 500) }).eq('id', t.id);
        bilan.erreurs++;
      }
    }
  }
  return bilan;
}

// ---------------------------------------------------------------------
//  Interactions (commandes et boutons)
// ---------------------------------------------------------------------
const hexEnOctets = (h: string) => new Uint8Array((h.match(/.{2}/g) || []).map((x) => parseInt(x, 16)));
let clePublique: CryptoKey | null = null;
async function signatureValide(req: Request, corps: string) {
  const sig = req.headers.get('x-signature-ed25519');
  const moment = req.headers.get('x-signature-timestamp');
  if (!sig || !moment || !CLE_PUBLIQUE) return false;
  clePublique ??= await crypto.subtle.importKey('raw', hexEnOctets(CLE_PUBLIQUE), { name: 'Ed25519' }, false, ['verify']);
  return crypto.subtle.verify('Ed25519', clePublique, hexEnOctets(sig), new TextEncoder().encode(moment + corps));
}

const repondre = (data: any, prive = false) => json({ type: 4, data: { ...data, flags: prive ? 64 : 0, allowed_mentions: { parse: [] } } });
const texte = (t: string, prive = true) => repondre({ content: t }, prive);

// GN concernés par le serveur où la commande est tapée (le prochain d'abord)
async function gnsDuServeur(guild: string | undefined) {
  if (!guild) return [];
  const { data } = await sb.from('gn_discord').select(`gn_id, gns(${CHAMPS_GN})`)
    .eq('guild_id', guild);
  const aujourdhui = new Date().toISOString().slice(0, 10);
  return (data || []).map((d: any) => d.gns).filter((g: any) => moduleActif(g))
    .sort((a: any, b: any) => {
      const fa = (a.date_fin || a.date_debut || '') >= aujourdhui ? 0 : 1;
      const fb = (b.date_fin || b.date_debut || '') >= aujourdhui ? 0 : 1;
      return fa - fb || String(a.date_debut || '9').localeCompare(String(b.date_debut || '9')) * (fa ? -1 : 1);
    });
}

function compteARebours(g: any) {
  if (!g.date_debut) return 'Dates à venir';
  const jours = Math.round((Date.parse(`${g.date_debut}T00:00:00Z`) - Date.parse(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`)) / 86400000);
  if (jours > 1) return `J-${jours}`;
  if (jours === 1) return 'Demain !';
  if (jours === 0 || (g.date_fin && g.date_fin >= new Date().toISOString().slice(0, 10))) return 'C\'est en ce moment !';
  return 'Terminé';
}

async function places(g: any) {
  const [{ data: j }, { data: p }] = await Promise.all([
    sb.rpc('nb_joueurs', { g: g.id, r: 'joueur' }), sb.rpc('nb_joueurs', { g: g.id, r: 'pnj' }),
  ]);
  const lignes = [`Joueurs : **${j ?? 0}**${g.places_max ? ` / ${g.places_max}` : ''}`];
  if (g.places_pnj && g.modules?.pnj !== false) lignes.push(`PNJ : **${p ?? 0}** / ${g.places_pnj}`);
  return lignes.join('\n');
}

async function interaction(i: any) {
  const { site } = await reglagesForge();
  const guild: string | undefined = i.guild_id;
  const discordId: string = i.member?.user?.id || i.user?.id;
  const nom = i.type === 3 ? 'roles' : i.data?.name;
  const lierCompte = `Liez d'abord votre compte Discord dans votre profil ForgeRôle : ${site}/espace.html#profil/preferences`;
  const { data: compte } = await sb.from('discord_comptes').select('user_id').eq('discord_id', discordId).maybeSingle();

  if (nom === 'roles') {
    if (!guild) return texte('Cette commande se tape sur un serveur Discord.');
    if (!compte) return texte(lierCompte);
    // réponse différée : le temps de donner les rôles
    const jeton = i.token;
    const travail = (async () => {
      let message;
      try {
        const r = await synchroniserMembre(guild, discordId, compte.user_id);
        const { data: liens } = await sb.from('gn_discord').select('*').eq('guild_id', guild);
        for (const l of liens || []) await synchroniserSalons(l, discordId, compte.user_id);
        message = r.ajoutes || r.retires
          ? `C'est fait : ${r.ajoutes} rôle(s) ajouté(s), ${r.retires} retiré(s).`
          : 'Vos rôles sont déjà à jour. Si un rôle manque, vérifiez que votre inscription est validée par l\'orga.';
      } catch (e) {
        console.error(e);
        message = 'Impossible de changer vos rôles : le rôle du bot ForgeRôle doit être placé au-dessus des rôles qu\'il donne (Paramètres du serveur > Rôles).';
      }
      await fetch(`${API}/webhooks/${APP_ID}/${jeton}/messages/@original`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ content: message }),
      });
    })();
    // @ts-ignore EdgeRuntime existe sur Supabase
    if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(travail); else await travail;
    return json({ type: 5, data: { flags: 64 } });
  }

  const gns = await gnsDuServeur(guild);
  const g = gns[0];

  if (nom === 'gn') {
    if (!g) {
      const { data: liste } = await sb.from('gns').select('slug, nom, date_debut, lieu').eq('statut', 'publie').is('desactive_le', null)
        .gte('date_debut', new Date().toISOString().slice(0, 10)).order('date_debut').limit(8);
      return repondre({ embeds: [{ title: 'Prochains GN sur ForgeRôle', color: OR, url: `${site}/calendrier.html`,
        description: (liste || []).map((x: any) => `• [${x.nom}](${site}/gn.html?g=${encodeURIComponent(x.slug)}) · ${dateFr(x.date_debut)}${x.lieu ? ` · ${x.lieu}` : ''}`).join('\n') || 'Aucun GN annoncé pour le moment.' }] });
    }
    const { embed, boutons } = await embedGn(g, site, { extrait: 400 });
    return repondre({ embeds: [embed], components: boutons });
  }
  if (nom === 'places') {
    if (!g) return texte('Aucun GN n\'est relié à ce serveur Discord.');
    return repondre({ embeds: [{ title: `Places : ${g.nom}`, color: couleur(g.accent), description: await places(g) }] });
  }
  if (nom === 'mes-taches' || nom === 'mon-perso') {
    if (!compte) return texte(lierCompte);
    // dans le serveur d'un GN : ce GN ; ailleurs : les GN en cours de la personne
    let cibles = g ? [g] : [];
    if (!g) {
      const { data: parts } = await sb.from('participations').select('gns(id, slug, nom, accent, statut, desactive_le, modules)').eq('user_id', compte.user_id);
      cibles = (parts || []).map((p: any) => p.gns).filter((x: any) => x && x.statut === 'publie' && !x.desactive_le);
    }
    if (!cibles.length) return texte('Vous n\'êtes inscrit(e) à aucun GN en cours.');
    const blocs = [];
    for (const gn of cibles.slice(0, 5)) {
      const lien = `${site}/espace.html?gn=${encodeURIComponent(gn.slug)}`;
      if (nom === 'mes-taches') {
        const { data: taches } = await sb.rpc('discord_taches', { u: compte.user_id, g: gn.id });
        const l = ((taches as any[]) || []).map((x) => `${x.fait ? '✅' : '⬜'} ${x.titre}${x.echeance && !x.fait ? ` · avant le ${dateFr(x.echeance)}` : ''}`);
        blocs.push({ title: gn.nom, url: `${lien}#accueil`, color: couleur(gn.accent), description: court(l.join('\n') || 'Aucune tâche pour vous.', 3900) });
      } else {
        const { data: p } = await sb.from('personnages').select('nom, statut, vivant, competences, archetypes(nom)').eq('gn_id', gn.id).eq('joueur_id', compte.user_id).maybeSingle();
        if (!p) { blocs.push({ title: gn.nom, url: `${lien}#personnage`, color: couleur(gn.accent), description: 'Pas encore de fiche de personnage.' }); continue; }
        const ids = Array.isArray(p.competences) ? p.competences : [];
        const { data: comps } = ids.length ? await sb.from('competences').select('nom').in('id', ids) : { data: [] };
        const statuts: Record<string, string> = { brouillon: 'Brouillon (pas encore envoyée)', soumis: 'Envoyée, en attente des orgas', valide: 'Validée' };
        blocs.push({
          title: `${p.nom || 'Personnage sans nom'} · ${gn.nom}`, url: `${lien}#personnage`, color: couleur(gn.accent),
          fields: [
            { name: 'Fiche', value: statuts[p.statut] || p.statut, inline: true },
            ...((p as any).archetypes?.nom ? [{ name: 'Archétype', value: (p as any).archetypes.nom, inline: true }] : []),
            ...(p.vivant === false ? [{ name: 'État', value: 'Mort', inline: true }] : []),
            ...(comps?.length ? [{ name: 'Compétences', value: court(comps.map((c: any) => c.nom).join(', '), 1000) }] : []),
          ],
        });
      }
    }
    return repondre({ embeds: blocs }, true);
  }
  return texte('Commande inconnue.');
}

// ---------------------------------------------------------------------
//  Demandes du site (personne connectée)
// ---------------------------------------------------------------------
// voir, écrire, liens, historique, mentionner les rôles, gérer les rôles, gérer et créer les événements
const PERMISSIONS_GN = String(P.VOIR | P.ECRIRE | 16384n | 65536n | 131072n | 268435456n | 8589934592n | 17592186044416n);

async function echangerCode(code: string, redirect: string) {
  const r = await fetch(`${API}/oauth2/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: redirect, client_id: APP_ID, client_secret: SECRET_CLIENT }),
  });
  const d = await r.json();
  if (!r.ok) throw new Error('Discord a refusé la liaison (lien expiré ?). Recommencez depuis ForgeRôle.');
  return d;
}
async function revoquer(jeton: string) {
  await fetch(`${API}/oauth2/token/revoke`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token: jeton, client_id: APP_ID, client_secret: SECRET_CLIENT }),
  }).catch(() => null);
}

async function salonsTexte(guild: string) {
  const liste: any[] = await discord('GET', `/guilds/${guild}/channels`);
  const cats = new Map(liste.filter((s) => s.type === 4).map((s) => [s.id, s.name]));
  return liste.filter((s) => s.type === 0 || s.type === 5)
    .sort((a, b) => (a.position - b.position))
    .map((s) => ({ id: s.id, nom: s.name, categorie: cats.get(s.parent_id) || '' }));
}

async function demandeSite(req: Request, corps: any) {
  const jwt = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const { data: u } = await sb.auth.getUser(jwt);
  if (!u?.user) return json({ error: 'Connectez-vous d\'abord.' }, 401);
  const moi = u.user.id;
  const enSonNom = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: `Bearer ${jwt}` } }, auth: { persistSession: false },
  });
  const estOrgaPlus = async (g: string) => (await enSonNom.rpc('is_mjplus', { g })).data === true;
  const estAdmin = async () => (await enSonNom.rpc('is_super_admin')).data === true;
  if (!APP_ID || !JETON_BOT) return json({ error: 'Le bot Discord n\'est pas encore configuré sur ce site.' }, 503);

  switch (corps.action) {
    case 'retour': {
      const { data: e } = await sb.from('discord_etats').select('*').eq('etat', String(corps.etat || '')).maybeSingle();
      if (!e || e.user_id !== moi || Date.parse(e.cree_le) < Date.now() - 30 * 60 * 1000) {
        return json({ error: 'Ce lien de liaison a expiré. Recommencez depuis ForgeRôle.' }, 400);
      }
      await sb.from('discord_etats').delete().eq('etat', e.etat);
      const jeton = await echangerCode(String(corps.code || ''), String(corps.redirect_uri || ''));
      if (e.but === 'compte') {
        const r = await fetch(`${API}/users/@me`, { headers: { Authorization: `Bearer ${jeton.access_token}` } });
        const du = await r.json();
        await revoquer(jeton.access_token);
        if (!r.ok || !du.id) throw new Error('Compte Discord illisible.');
        const { data: deja } = await sb.from('discord_comptes').select('user_id').eq('discord_id', du.id).maybeSingle();
        if (deja && deja.user_id !== moi) return json({ error: 'Ce compte Discord est déjà lié à un autre compte ForgeRôle.' }, 409);
        await sb.from('discord_comptes').delete().eq('user_id', moi).neq('discord_id', du.id);
        const pseudo = court(du.username || du.global_name || 'discord', 64);
        const { error } = await sb.from('discord_comptes').upsert({ user_id: moi, discord_id: du.id, pseudo, lie_le: new Date().toISOString() }, { onConflict: 'user_id' });
        if (error) throw error;
        await sb.from('coordonnees').update({ discord: pseudo }).eq('id', moi);
        await sb.rpc('discord_ajouter', { quoi: 'compte', u: moi });
        return json({ but: 'compte', pseudo });
      }
      // seul le serveur renvoyé par Discord fait foi (revue du 21/12) : un guild_id venu du navigateur
      // permettait de relier son GN au serveur Discord de quelqu'un d'autre où le bot est déjà présent
      const guild = jeton.guild?.id;
      if (jeton.access_token) await revoquer(jeton.access_token);
      if (!guild) return json({ error: 'Aucun serveur choisi.' }, 400);
      if (e.but === 'gn') {
        if (!(await estOrgaPlus(e.gn_id))) return json({ error: 'Réservé aux ORGA+ du GN.' }, 403);
        const { data: ancien } = await sb.from('gn_discord').select('guild_id').eq('gn_id', e.gn_id).maybeSingle();
        const remise = !ancien || ancien.guild_id !== guild
          ? { roles: {}, salon_annonces: null, salon_rappels: null, salon_accueil: null, salon_orga: null, salons_groupes: {}, evenement_id: null } : {};
        const { error } = await sb.from('gn_discord').upsert({
          gn_id: e.gn_id, guild_id: guild, guild_nom: jeton.guild?.name || null, relie_le: new Date().toISOString(), relie_par: moi, ...remise,
        }, { onConflict: 'gn_id' });
        if (error) throw error;
        const gn = (await sb.from('gns').select('slug, modules').eq('id', e.gn_id).single()).data as any;
        // connecter le serveur active le module
        if (gn.modules?.discord !== true) await sb.from('gns').update({ modules: { ...(gn.modules || {}), discord: true } }).eq('id', e.gn_id);
        await sb.rpc('discord_ajouter', { quoi: 'roles_gn', g: e.gn_id });
        await sb.rpc('discord_ajouter', { quoi: 'evenement', g: e.gn_id });
        return json({ but: 'gn', slug: gn.slug, serveur: jeton.guild?.name || '' });
      }
      if (e.but === 'forge') {
        if (!(await estAdmin())) return json({ error: 'Réservé à l\'admin ForgeRôle (avec la double authentification).' }, 403);
        const config = await installerForge(guild);
        // tous les comptes déjà liés reçoivent leurs rôles
        const { data: comptes } = await sb.from('discord_comptes').select('user_id');
        for (const c of comptes || []) await sb.rpc('discord_ajouter', { quoi: 'roles', u: c.user_id });
        return json({ but: 'forge', serveur: config.guild_nom });
      }
      return json({ error: 'Demande inconnue.' }, 400);
    }
    case 'delier': {
      await sb.from('discord_comptes').delete().eq('user_id', moi);
      return json({ ok: true });
    }
    case 'salons': {
      if (!(await estOrgaPlus(corps.gn))) return json({ error: 'Réservé aux ORGA+ du GN.' }, 403);
      const d = await gnDiscord(corps.gn);
      if (!d?.guild_id) return json({ salons: [] });
      try {
        return json({ salons: await salonsTexte(d.guild_id) });
      } catch (e) {
        if (e instanceof ErreurDiscord && (e.status === 403 || e.status === 404)) return json({ salons: [], absent: true });
        throw e;
      }
    }
    case 'configurer': {
      if (!(await estOrgaPlus(corps.gn))) return json({ error: 'Réservé aux ORGA+ du GN.' }, 403);
      const d = await gnDiscord(corps.gn);
      if (!d?.guild_id) return json({ error: 'Connectez d\'abord le serveur Discord du GN.' }, 400);
      const ids = new Set((await salonsTexte(d.guild_id)).map((s) => s.id));
      const salon = (v: unknown) => {
        const s = String(v || '');
        if (s && !ids.has(s)) throw new Error('Ce salon n\'est pas sur le serveur du GN.');
        return s || null;
      };
      const maj = {
        salon_annonces: salon(corps.salon_annonces), salon_rappels: salon(corps.salon_rappels), salon_accueil: salon(corps.salon_accueil),
        salon_orga: salon(corps.salon_orga),
        roles_groupes: !!corps.roles_groupes, mentions: !!corps.mentions,
        messages_prives: corps.messages_prives !== false, evenement: corps.evenement !== false,
      };
      await sb.from('gn_discord').update(maj).eq('gn_id', corps.gn);
      if (maj.salon_accueil && maj.salon_accueil !== d.salon_accueil) {
        const { site } = await reglagesForge();
        try {
          await poster(maj.salon_accueil, messageBienvenue(site, `Discord de ${d.gns.nom}`));
        } catch (e) {
          if (e instanceof ErreurDiscord && e.status === 403) {
            return json({ error: 'Réglages enregistrés, mais le bot n\'a pas le droit d\'écrire dans le salon d\'accueil choisi.' }, 400);
          }
          throw e;
        }
      }
      if (maj.roles_groupes !== d.roles_groupes) await sb.rpc('discord_ajouter', { quoi: 'roles_gn', g: corps.gn });
      if (maj.evenement !== d.evenement) await sb.rpc('discord_ajouter', { quoi: 'evenement', g: corps.gn });
      return json({ ok: true });
    }
    case 'salons_groupes': {
      // l'ORGA+ crée le salon d'un groupe (groupe) ou de tous ceux qui n'en ont pas
      if (!(await estOrgaPlus(corps.gn))) return json({ error: 'Réservé aux ORGA+ du GN.' }, 403);
      const crees = await creerSalonsGroupes(corps.gn, corps.groupe ? String(corps.groupe) : null);
      return json({ ok: true, crees });
    }
    case 'synchroniser': {
      if (!(await estOrgaPlus(corps.gn))) return json({ error: 'Réservé aux ORGA+ du GN.' }, 403);
      await sb.rpc('discord_ajouter', { quoi: 'roles_gn', g: corps.gn });
      return json({ ok: true });
    }
    case 'deconnecter': {
      if (!(await estOrgaPlus(corps.gn))) return json({ error: 'Réservé aux ORGA+ du GN.' }, 403);
      const d = await gnDiscord(corps.gn);
      if (d?.guild_id && d.evenement_id) await discord('DELETE', `/guilds/${d.guild_id}/scheduled-events/${d.evenement_id}`).catch(() => null);
      if (d?.guild_id) {
        const { count } = await sb.from('gn_discord').select('gn_id', { count: 'exact', head: true }).eq('guild_id', d.guild_id);
        const { bot } = await reglagesForge();
        // le bot quitte le serveur s'il ne sert plus à rien d'autre
        if ((count || 0) <= 1 && bot.guild !== d.guild_id) await discord('DELETE', `/users/@me/guilds/${d.guild_id}`).catch(() => null);
      }
      await sb.from('gn_discord').update({ guild_id: null, guild_nom: null, relie_le: null, relie_par: null, salon_annonces: null, salon_rappels: null, salon_accueil: null, salon_orga: null, roles: {}, salons_groupes: {}, evenement_id: null }).eq('gn_id', corps.gn);
      return json({ ok: true });
    }
    case 'installer': {
      if (!(await estAdmin())) return json({ error: 'Réservé à l\'admin ForgeRôle (avec la double authentification).' }, 403);
      const { bot } = await reglagesForge();
      if (!bot.guild) return json({ error: 'Connectez d\'abord le serveur ForgeRôle.' }, 400);
      const config = await installerForge(bot.guild);
      return json({ ok: true, serveur: config.guild_nom });
    }
    case 'animation': {
      if (!(await estAdmin())) return json({ error: 'Réservé à l\'admin ForgeRôle (avec la double authentification).' }, 403);
      const { bot } = await reglagesForge();
      if (!bot.guild) return json({ error: 'Connectez d\'abord le serveur ForgeRôle.' }, 400);
      const animation = { ...(bot.animation || {}), sondage: corps.sondage === true, soiree: corps.soiree === true };
      animation.evenement = await soireeOrgas(bot, animation.soiree, animation.evenement || null);
      await sb.from('forge_reglages').update({ discord_bot: { ...bot, animation } }).eq('id', 1);
      return json({ ok: true });
    }
    case 'deconnecter_forge': {
      if (!(await estAdmin())) return json({ error: 'Réservé à l\'admin ForgeRôle (avec la double authentification).' }, 403);
      await sb.from('forge_reglages').update({ discord_bot: {} }).eq('id', 1);
      return json({ ok: true });
    }
    case 'config': {
      // ce dont le site a besoin pour construire les liens vers Discord
      return json({ app_id: APP_ID, permissions_gn: PERMISSIONS_GN });
    }
  }
  return json({ error: 'Demande inconnue.' }, 400);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return new Response('ForgeRôle', { status: 200 });
  const brut = await req.text();
  try {
    // 1. Discord
    if (req.headers.get('x-signature-ed25519')) {
      if (!(await signatureValide(req, brut))) return new Response('Signature invalide', { status: 401 });
      const i = JSON.parse(brut);
      if (i.type === 1) return json({ type: 1 });
      return await interaction(i);
    }
    // 2. La base (file de travail)
    const jetonBase = req.headers.get('x-forge-jeton');
    if (jetonBase) {
      const { data: s } = await sb.from('forge_secrets').select('valeur').eq('cle', 'jeton_service').single();
      if (!s?.valeur || jetonBase !== s.valeur) return new Response('Accès refusé', { status: 401 });
      if (!JETON_BOT) return json({ ignore: 'bot non configuré' });
      return json(await traiterFile());
    }
    // 3. Le site
    return await demandeSite(req, JSON.parse(brut || '{}'));
  } catch (e) {
    console.error(e);
    // le détail de Discord (code et message, sans secret) aide à comprendre ce qui bloque
    return json({ error: e instanceof ErreurDiscord ? `Discord a refusé : ${e.message.replace(/^Discord /, '')}` : (e as Error).message || 'Erreur' }, 500);
  }
});
