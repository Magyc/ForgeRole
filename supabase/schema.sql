-- =====================================================================
--  ForgeRôle : base de données (à coller dans Supabase > SQL Editor)
--  Une seule base pour plusieurs GN. Chaque donnée de jeu porte l'étiquette
--  de son GN (gn_id) et les règles de sécurité cloisonnent les GN entre eux.
--  Peut être relancé sans danger après une mise à jour du site.
--  À lancer sur un projet Supabase neuf (l'ancienne version « un seul GN »
--  n'a jamais été mise en service).
--
--  Rôles, attribués GN par GN (table participations) :
--   joueur : voit et modifie ses propres données dans ce GN
--   mj     : ne voit que les joueurs dont il est MJ référent (perso, BG,
--            fiche secrète), ajoute des documents, ne voit pas les infos
--            personnelles, ne supprime rien, ne publie pas d'annonces
--   mjplus : accès à tous les joueurs du GN + leurs infos personnelles,
--            suppressions, annonces, réglages, MJ référents, validations
--  Super admin (global, profiles.super_admin) : crée les GN, nomme les
--  équipes orga, gère tous les comptes, et a les droits MJ+ partout.
--  Une même personne peut être MJ+ sur un GN et joueur sur un autre.
-- =====================================================================

-- ---------- Accès de l'API ----------
-- Les projets Supabase récents ne donnent plus d'accès automatique aux tables créées en SQL :
-- on les donne ici, et la sécurité ligne par ligne (RLS) décide ensuite qui voit quoi.
-- Les tables et fonctions réservées au serveur retirent ces accès plus bas (revoke).
grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to anon, authenticated;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;

-- ---------- GN ----------
create table if not exists public.gns (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  nom text not null,
  sous_titre text,
  date_debut date,
  date_fin date,
  lieu text,
  presentation text,
  infos_pratiques text,
  points_competences int not null default 10,
  -- nombre de places joueurs (vide = illimité) ; au-delà, liste d'attente
  places_max int check (places_max > 0),
  -- nombre de places PNJ (vide = pas d'inscription comme PNJ)
  places_pnj int check (places_pnj > 0),
  -- tarifs (texte libre : « 45 € », « 40 € avant mars »…) et billetterie en ligne
  prix_joueur text,
  prix_pnj text,
  billetterie_url text check (billetterie_url ~ '^https?://'),
  -- directe : tout le monde s'inscrit (validation ORGA+) ; invitation : il faut le code donné par l'orga
  inscription_mode text not null default 'directe' check (inscription_mode in ('directe', 'invitation')),
  -- champs de la fiche perso propres au GN : [{ cle, libelle, type (texte, long, nombre, choix), options, aide, obligatoire }]
  -- (vide = champs par défaut : concept, description)
  champs_fiche jsonb,
  -- champs de la fiche PNJ (même format ; vide = fiche PNJ par défaut)
  champs_pnj jsonb,
  -- âge minimum des joueurs le premier jour du jeu (vide = pas de limite)
  age_min int check (age_min between 0 and 99),
  -- GN désactivé par un ORGA+ : invisible de tous sauf du super admin, qui peut le réactiver
  desactive_le timestamptz,
  desactive_par uuid,
  -- GN qui fait suite à un autre : les persos vivants peuvent être repris, avec les années passées en jeu
  suite_de uuid references public.gns(id) on delete set null,
  annees_ecoulees int not null default 0 check (annees_ecoulees >= 0),
  -- apparence : couleur principale (#rrggbb), ambiance (sombre, nuit, foret, braise, brume), images
  accent text check (accent ~ '^#[0-9a-fA-F]{6}$'),
  ambiance text,
  logo_chemin text,
  banniere_chemin text,
  -- modules désactivés : { "competences": false, ... } (absent = activé)
  modules jsonb not null default '{}'::jsonb,
  -- brouillon : visible des seuls membres ; publie : page publique + inscriptions ; archive : terminé
  statut text not null default 'brouillon' check (statut in ('brouillon', 'publie', 'archive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------- Profil général (nom, photo), un par personne ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  prenom text,
  nom text,
  photo_chemin text,
  super_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Pseudo facultatif, affiché aux autres participants à la place du nom si la personne le choisit.
-- Les orgas d'un GN et l'admin ForgeRôle voient toujours le vrai nom.
alter table public.profiles add column if not exists pseudo text check (length(pseudo) between 2 and 40);
alter table public.profiles add column if not exists afficher_pseudo boolean not null default false;
-- Prénom et nom à montrer : les vrais si « reel » (orgas), sinon le pseudo (alors sans nom) quand il est choisi
create or replace function public.prenom_montre(p public.profiles, reel boolean default false)
returns text
language sql immutable set search_path = public
as $$
  select case when not coalesce(reel, false) and p.afficher_pseudo and p.pseudo is not null then p.pseudo else p.prenom end;
$$;
create or replace function public.nom_montre(p public.profiles, reel boolean default false)
returns text
language sql immutable set search_path = public
as $$
  select case when not coalesce(reel, false) and p.afficher_pseudo and p.pseudo is not null then null else p.nom end;
$$;

-- ---------- Infos personnelles (communes à tous les GN de la personne) ----------
create table if not exists public.coordonnees (
  id uuid primary key references public.profiles(id) on delete cascade,
  email text,
  date_naissance date,
  telephone text,
  discord text,
  urgence_nom text,
  urgence_telephone text,
  regime text,
  sante text,
  remarques text,
  updated_at timestamptz not null default now()
);
-- Consentements (RGPD) : CGU acceptées à l'inscription, accord explicite pour les infos de santé
-- et le régime, accord d'un parent pour les moins de 15 ans
alter table public.coordonnees add column if not exists cgu_acceptees_le timestamptz;
alter table public.coordonnees add column if not exists consentement_sante_le timestamptz;
alter table public.coordonnees add column if not exists accord_parental_le timestamptz;
-- Lettres d'infos par e-mail : celles des GN où l'on est inscrit (oui par défaut, c'est l'info du jeu)
-- et celle de ForgeRôle (nouveaux GN, nouveautés : seulement si la personne l'a demandée)
alter table public.coordonnees add column if not exists lettres_gn boolean not null default true;
alter table public.coordonnees add column if not exists lettres_forge boolean not null default false;

-- ---------- Participation d'une personne à un GN, avec son rôle dans ce GN ----------
create table if not exists public.participations (
  gn_id uuid not null references public.gns(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'joueur' check (role in ('joueur', 'pnj', 'mj', 'mjplus')),
  -- inscription validée par un MJ+ de ce GN
  inscription_valide_le timestamptz,
  inscription_valide_par uuid references public.profiles(id) on delete set null,
  -- inscrit alors que le GN était complet : en attente d'une place
  liste_attente boolean not null default false,
  -- message du joueur à l'orga de ce GN (covoiturage, contraintes, envies de jeu…)
  remarques_gn text,
  created_at timestamptz not null default now(),
  primary key (gn_id, user_id)
);

-- Pour une base créée avec une version précédente
alter table public.gns add column if not exists places_max int check (places_max > 0);
alter table public.gns add column if not exists accent text check (accent ~ '^#[0-9a-fA-F]{6}$');
alter table public.gns add column if not exists ambiance text;
alter table public.gns add column if not exists logo_chemin text;
alter table public.gns add column if not exists banniere_chemin text;
alter table public.gns add column if not exists modules jsonb not null default '{}'::jsonb;
alter table public.gns add column if not exists places_pnj int check (places_pnj > 0);
alter table public.gns add column if not exists prix_joueur text;
alter table public.gns add column if not exists prix_pnj text;
alter table public.gns add column if not exists billetterie_url text check (billetterie_url ~ '^https?://');
alter table public.gns add column if not exists inscription_mode text not null default 'directe' check (inscription_mode in ('directe', 'invitation'));
alter table public.gns add column if not exists champs_fiche jsonb;
alter table public.gns add column if not exists champs_pnj jsonb;
alter table public.gns add column if not exists age_min int check (age_min between 0 and 99);
alter table public.gns add column if not exists desactive_le timestamptz;
alter table public.gns add column if not exists desactive_par uuid;
alter table public.gns add column if not exists suite_de uuid references public.gns(id) on delete set null;
alter table public.gns add column if not exists annees_ecoulees int not null default 0 check (annees_ecoulees >= 0);
alter table public.participations drop constraint if exists participations_role_check;
alter table public.participations add constraint participations_role_check check (role in ('joueur', 'pnj', 'mj', 'mjplus'));
alter table public.participations add column if not exists liste_attente boolean not null default false;
-- responsabilités en plus données par l'ORGA+ à un ORGA : { "tous_joueurs": true, "inscriptions": true, ... }
alter table public.participations add column if not exists droits jsonb not null default '{}'::jsonb;
alter table public.participations add column if not exists remarques_gn text;

create index if not exists participations_user on public.participations(user_id);

-- ---------- Fonctions de droits ----------
create or replace function public.is_super_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  -- lot W : les droits d'admin ForgeRôle ne valent qu'avec une session ouverte par la double authentification (aal2)
  select coalesce((select super_admin from public.profiles where id = auth.uid()), false)
     and coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;

-- Rôle de la personne connectée dans un GN (null si elle n'y participe pas,
-- ou si le GN est désactivé : seul le super admin y a encore accès)
create or replace function public.role_dans(g uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select p.role from public.participations p join public.gns on gns.id = p.gn_id
  where p.gn_id = g and p.user_id = auth.uid() and gns.desactive_le is null;
$$;

-- Vrai si la personne u participe au GN g
create or replace function public.participe(g uuid, u uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.participations where gn_id = g and user_id = u);
$$;

drop function if exists public.nb_joueurs(uuid);
-- Nombre de joueurs (ou de PNJ) inscrits à un GN, hors liste d'attente, lisible par tous
create or replace function public.nb_joueurs(g uuid, r text default 'joueur')
returns int
language sql stable security definer set search_path = public
as $$
  select count(*)::int from public.participations where gn_id = g and role = r and not liste_attente;
$$;

create or replace function public.is_membre(g uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.is_super_admin() or public.role_dans(g) is not null;
$$;

create or replace function public.is_staff(g uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.is_super_admin() or coalesce(public.role_dans(g) in ('mj', 'mjplus'), false);
$$;

create or replace function public.is_mjplus(g uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.is_super_admin() or coalesce(public.role_dans(g) = 'mjplus', false);
$$;

-- Responsabilité donnée par l'ORGA+ à un ORGA (les ORGA+ et le super admin les ont toutes) :
-- tous_joueurs (suit tous les joueurs), inscriptions (infos perso et validation des inscriptions),
-- annonces, regles (archétypes et compétences), suppression (documents et BG), questions (répond aux joueurs),
-- paiements, groupes (crée les groupes et factions et y place les joueurs), dotations (matériel donné aux joueurs),
-- formulaires (les écrire, les envoyer, lire les réponses)
create or replace function public.a_droit(g uuid, d text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.is_mjplus(g) or exists (
    select 1 from public.participations p join public.gns on gns.id = p.gn_id
    where p.gn_id = g and p.user_id = auth.uid() and p.role = 'mj' and gns.desactive_le is null
      and coalesce((p.droits ->> d)::boolean, false)
  );
$$;

-- Un GN publié ou terminé (archivé) est visible de tous ; un brouillon, de ses seuls membres
create or replace function public.gn_visible(g uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.gns where id = g and statut in ('publie', 'archive') and desactive_le is null) or public.is_membre(g);
$$;

-- ---------- MJ référents : quel MJ suit quel joueur, GN par GN ----------
create table if not exists public.referents (
  gn_id uuid not null references public.gns(id) on delete cascade,
  joueur_id uuid not null references public.profiles(id) on delete cascade,
  mj_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (gn_id, joueur_id, mj_id)
);

create or replace function public.est_referent(g uuid, joueur uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.referents where gn_id = g and joueur_id = joueur and mj_id = auth.uid());
$$;

-- Vrai si la personne connectée peut gérer ce joueur dans ce GN (MJ+, ou son MJ référent)
create or replace function public.peut_gerer(g uuid, joueur uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.is_mjplus(g) or (public.is_staff(g) and (public.est_referent(g, joueur) or public.a_droit(g, 'tous_joueurs')));
$$;

-- Qui peut lire le profil d'une personne (son vrai nom) : elle-même, le super admin, le reste de l'équipe
-- d'un GN où elle est organisatrice, et les MJ qui la gèrent dans un GN.
-- Les joueurs passent par des fonctions (organisateurs_gn, trombinoscope…) qui respectent le pseudo choisi.
create or replace function public.voit_profil(cible uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select cible = auth.uid() or public.is_super_admin() or exists (
    select 1 from public.participations p
    where p.user_id = cible
      and ((p.role in ('mj', 'mjplus') and public.is_staff(p.gn_id)) or public.peut_gerer(p.gn_id, cible))
  );
$$;

-- Mes GN pour un niveau (membre, staff, mjplus) ou une responsabilité (inscriptions, paiements…), en une seule fois.
-- Les règles de lecture l'appellent dans un « (select …) » : calculé une fois par requête et non pour chaque ligne,
-- ce qui change tout sur un GN de 200 joueurs. Mêmes réponses que is_membre, is_staff, is_mjplus et a_droit.
create or replace function public.mes_gns(niveau text)
returns uuid[]
language sql stable security definer set search_path = public
as $$
  select coalesce(case when public.is_super_admin() then (select array_agg(id) from public.gns)
    else (select array_agg(p.gn_id) from public.participations p where p.user_id = auth.uid()
      and case niveau when 'membre' then public.is_membre(p.gn_id) when 'staff' then public.is_staff(p.gn_id)
        when 'mjplus' then public.is_mjplus(p.gn_id) else public.a_droit(p.gn_id, niveau) end) end, '{}');
$$;

-- Les coordonnées et la santé des inscrits ne servent qu'à organiser le jeu : 3 mois après la fin du GN, il ne les ouvre plus
-- à ses orgas (ils gardent les noms, les fiches et l'historique). Un GN sans date n'est pas terminé.
create or replace function public.coordonnees_ouvertes(g uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.gns where id = g
    and coalesce(date_fin, date_debut, 'infinity'::date) >= current_date - interval '3 months');
$$;

-- Les personnes dont je peux lire le profil (comme voit_profil) ou les coordonnées (comme voit_coordonnees), en une fois
create or replace function public.profils_visibles(coordonnees boolean)
returns setof uuid
language plpgsql stable security definer set search_path = public
as $$
declare
  orga uuid[] := public.mes_gns('staff');
  toutes uuid[] := public.mes_gns(case when coordonnees then 'inscriptions' else 'mjplus' end);
begin
  if coordonnees then
    toutes := coalesce((select array_agg(x) from unnest(toutes) x where public.coordonnees_ouvertes(x)), '{}');
  end if;
  return query select p.user_id from public.participations p where p.gn_id = any(toutes)
    or (not coordonnees and p.gn_id = any(orga) and (p.role in ('mj', 'mjplus') or public.peut_gerer(p.gn_id, p.user_id)));
end;
$$;

-- L'équipe orga d'un GN, pour ses membres : vrais noms entre orgas, pseudo choisi pour les joueurs
create or replace function public.organisateurs_gn(g uuid)
returns table (id uuid, prenom text, nom text, role text)
language sql stable security definer set search_path = public
as $$
  select p.id, public.prenom_montre(p, public.is_staff(g)), public.nom_montre(p, public.is_staff(g)), pa.role
  from public.participations pa join public.profiles p on p.id = pa.user_id
  where pa.gn_id = g and pa.role in ('mj', 'mjplus') and public.is_membre(g)
  order by 2, 3;
$$;
revoke execute on function public.organisateurs_gn(uuid) from public, anon;
grant execute on function public.organisateurs_gn(uuid) to authenticated;

-- Infos personnelles : la personne, le super admin, les ORGA+ d'un GN où elle est inscrite et les ORGA chargés des inscriptions
-- (jusqu'à 3 mois après la fin de ce GN)
create or replace function public.voit_coordonnees(cible uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select cible = auth.uid() or public.is_super_admin() or exists (
    select 1 from public.participations p where p.user_id = cible and public.a_droit(p.gn_id, 'inscriptions') and public.coordonnees_ouvertes(p.gn_id)
  );
$$;

-- Crée automatiquement le profil et les coordonnées quand quelqu'un s'inscrit
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}');
  ps text := nullif(trim(regexp_replace(m ->> 'pseudo', '\s+', ' ', 'g')), '');
begin
  -- nom, prénom et pseudo saisis à la création du compte (un pseudo de mauvaise longueur est ignoré, sans bloquer la création)
  if length(ps) not between 2 and 40 then ps := null; end if;
  insert into public.profiles (id, prenom, nom, pseudo, afficher_pseudo)
    values (new.id, nullif(left(trim(m ->> 'prenom'), 100), ''), nullif(left(trim(m ->> 'nom'), 100), ''), ps,
            ps is not null and coalesce(m ->> 'afficher_pseudo', '') = 'true');
  insert into public.coordonnees (id, email, cgu_acceptees_le, lettres_forge)
    values (new.id, new.email, case when new.raw_user_meta_data ? 'cgu_acceptees_le' then now() end,
            coalesce((new.raw_user_meta_data ->> 'lettres_forge')::boolean, false));
  -- bêta (version de test) : pas de compte sans le code donné par l'admin ; « postgres » = scripts de données fictives
  if public.beta_active() and session_user <> 'postgres' then
    perform public.beta_accueillir(new.id, m ->> 'code_beta');
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Seul un super admin nomme un autre super admin, et jamais lui-même
create or replace function public.protect_profile()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null and new.super_admin is distinct from old.super_admin then
    if not public.is_super_admin() then
      raise exception 'Seul l’admin ForgeRôle peut nommer un admin ForgeRôle';
    end if;
    if new.id = auth.uid() then
      raise exception 'Vous ne pouvez pas changer votre propre statut d’admin ForgeRôle';
    end if;
  end if;
  -- le pseudo n'appartient qu'à la personne (un orga peut corriger un nom, pas ce choix)
  if auth.uid() is not null and new.id <> auth.uid() and not public.is_super_admin() then
    new.pseudo := old.pseudo;
    new.afficher_pseudo := old.afficher_pseudo;
  end if;
  new.pseudo := nullif(trim(regexp_replace(new.pseudo, '\s+', ' ', 'g')), '');
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists protect_profile on public.profiles;
create trigger protect_profile
  before update on public.profiles
  for each row execute function public.protect_profile();

-- L'email du compte ne se change pas depuis le site ; si la personne modifie
-- ses infos, ses inscriptions repassent « à valider » dans tous ses GN.
create or replace function public.protect_coordonnees()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is not null then
    new.email := old.email;
    -- les accords ne se donnent ou ne se retirent que par la personne elle-même
    if new.id <> auth.uid() then
      new.cgu_acceptees_le := old.cgu_acceptees_le;
      new.consentement_sante_le := old.consentement_sante_le;
      new.accord_parental_le := old.accord_parental_le;
      new.lettres_gn := old.lettres_gn;
      new.lettres_forge := old.lettres_forge;
    end if;
    -- accord retiré : les infos de santé et le régime sont effacés
    if new.consentement_sante_le is null and old.consentement_sante_le is not null then
      new.sante := null;
      new.regime := null;
    end if;
    if new.consentement_sante_le is null and (coalesce(trim(new.sante), '') <> '' or coalesce(new.regime, 'Aucun') <> 'Aucun')
       and (new.sante, new.regime) is distinct from (old.sante, old.regime) then
      raise exception 'Cochez la case d''accord pour enregistrer des informations de santé ou un régime alimentaire';
    end if;
    if new.id = auth.uid() and new.date_naissance > current_date - interval '15 years' and new.accord_parental_le is null then
      raise exception 'Moins de 15 ans : l''accord d''un parent ou tuteur légal est obligatoire';
    end if;
    if new.id = auth.uid() and not public.is_super_admin()
       and (new.date_naissance, new.telephone, new.urgence_nom, new.urgence_telephone, new.regime, new.sante, new.remarques, new.discord)
           is distinct from
           (old.date_naissance, old.telephone, old.urgence_nom, old.urgence_telephone, old.regime, old.sante, old.remarques, old.discord) then
      update public.participations set inscription_valide_le = null, inscription_valide_par = null
        where user_id = new.id and inscription_valide_le is not null and not public.is_mjplus(gn_id)
          -- un GN terminé garde son historique : il n'y a plus rien à revalider
          and exists (select 1 from public.gns g where g.id = gn_id and g.statut <> 'archive'
                      and coalesce(g.date_fin, g.date_debut, current_date) >= current_date);
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists protect_coordonnees on public.coordonnees;
create trigger protect_coordonnees
  before update on public.coordonnees
  for each row execute function public.protect_coordonnees();

-- Participations : le joueur s'inscrit lui-même à un GN publié ;
-- seul le super admin attribue les rôles MJ / MJ+ ; seul un MJ+ valide une inscription.
create or replace function public.protect_participation()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  g public.gns;
  places int;
begin
  -- une inscription validée par un MJ+ sort de la liste d'attente
  if tg_op = 'UPDATE' and new.inscription_valide_le is not null and old.inscription_valide_le is null then
    new.liste_attente := false;
  end if;
  -- un ORGA qui redevient joueur (ou passe ORGA+) perd les responsabilités qu'on lui avait confiées
  if tg_op = 'UPDATE' and old.role = 'mj' and new.role <> 'mj' then
    new.droits := '{}'::jsonb;
  end if;
  if auth.uid() is null or public.is_super_admin() then
    return new;
  end if;
  if tg_op = 'INSERT' then
    -- inscription seulement par rejoindre_gn (qui vérifie GN ouvert, âge minimum et code d'invitation)
    if coalesce(current_setting('forge.rejoindre', true), '') <> new.user_id::text then
      raise exception 'Inscrivez-vous avec le bouton « S''inscrire » de la page du GN';
    end if;
    new.droits := '{}'::jsonb;
    new.trombi_accord := false;
    select * into g from public.gns where id = new.gn_id;
    if new.role = 'pnj' and (g.places_pnj is null or g.modules ->> 'pnj' = 'false') then
      raise exception 'Ce GN ne recrute pas de PNJ';
    end if;
    -- inscription sur invitation : seul le passage par rejoindre_gn (code vérifié) est accepté
    if g.inscription_mode = 'invitation' and coalesce(current_setting('forge.code_ok', true), '') <> new.gn_id::text then
      raise exception 'Les inscriptions à ce GN se font sur invitation : il faut le code donné par l''orga';
    end if;
    new.inscription_valide_le := null;
    new.inscription_valide_par := null;
    -- plus de place : liste d'attente (joueurs et PNJ comptés séparément)
    places := case new.role when 'pnj' then g.places_pnj else g.places_max end;
    new.liste_attente := places is not null and public.nb_joueurs(new.gn_id, new.role) >= places;
    -- lot O : invité par l'orga (import) : sa place est gardée, et l'inscription validée si l'orga l'a choisi
    if coalesce(current_setting('forge.invitation', true), '') = new.gn_id::text then
      new.liste_attente := false;
      if coalesce(current_setting('forge.invitation_valide_par', true), '') <> '' then
        new.inscription_valide_le := now();
        new.inscription_valide_par := nullif(current_setting('forge.invitation_valide_par', true), 'oui')::uuid;
      end if;
    end if;
    -- module « liste d'attente » désactivé : un GN complet refuse les inscriptions
    -- (désactivé par défaut depuis le 20/12 : il faut que l'ORGA+ l'ait coché)
    if new.liste_attente and coalesce((g.modules ->> 'attente')::boolean, false) = false then
      raise exception 'Ce GN est complet : les inscriptions sont fermées';
    end if;
    return new;
  end if;
  if new.droits is distinct from old.droits and not (public.is_mjplus(new.gn_id) and new.user_id <> auth.uid()) then
    raise exception 'Seul un ORGA+ règle les responsabilités des ORGA';
  end if;
  if new.liste_attente is distinct from old.liste_attente and not public.a_droit(new.gn_id, 'inscriptions') then
    raise exception 'Seul un ORGA+ sort un joueur de la liste d''attente';
  end if;
  if new.trombi_accord is distinct from old.trombi_accord and new.user_id <> auth.uid() then
    raise exception 'Seule la personne elle-même accepte ou refuse d''apparaître dans le trombinoscope';
  end if;
  if new.remarques_gn is distinct from old.remarques_gn and new.user_id <> auth.uid() then
    raise exception 'Seule la personne inscrite écrit ses remarques';
  end if;
  -- un ORGA+ choisit son équipe parmi les inscrits (joueur, PNJ ou ORGA) ;
  -- seul le super admin nomme ou retire un ORGA+
  if new.role is distinct from old.role
     and not (public.is_mjplus(new.gn_id) and old.role <> 'mjplus' and new.role <> 'mjplus' and new.user_id <> auth.uid()) then
    raise exception 'Seul l’admin ForgeRôle nomme les ORGA+ ; un ORGA+ choisit les ORGA parmi les inscrits';
  end if;
  -- la personne elle-même peut seulement remettre sa validation à zéro (quand elle modifie ses infos)
  if (new.inscription_valide_le, new.inscription_valide_par) is distinct from (old.inscription_valide_le, old.inscription_valide_par)
     and not public.a_droit(new.gn_id, 'inscriptions')
     and not (new.user_id = auth.uid() and new.inscription_valide_le is null and new.inscription_valide_par is null) then
    raise exception 'Seul un ORGA+ valide une inscription';
  end if;
  if new.gn_id <> old.gn_id or new.user_id <> old.user_id then
    raise exception 'Modification interdite';
  end if;
  -- l'ordre d'arrivée (liste d'attente) est tenu par la base
  new.created_at := old.created_at;
  return new;
end;
$$;

drop trigger if exists protect_participation on public.participations;
create trigger protect_participation
  before insert or update on public.participations
  for each row execute function public.protect_participation();

-- Une personne qui quitte l'équipe orga (ou le GN) perd ses responsabilités et n'est plus ORGA référent ;
-- le dernier ORGA+ d'un GN ne peut pas le quitter lui-même (le super admin nomme d'abord un remplaçant)
create or replace function public.apres_changement_role()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    if pg_trigger_depth() = 1 and auth.uid() = old.user_id and old.role = 'mjplus' and not public.is_super_admin()
       and not exists (select 1 from public.participations o where o.gn_id = old.gn_id and o.role = 'mjplus' and o.user_id <> old.user_id) then
      raise exception 'Vous êtes le seul ORGA+ de ce GN : demandez à l’admin ForgeRôle de nommer un autre ORGA+ avant de le quitter';
    end if;
    delete from public.referents where gn_id = old.gn_id and (mj_id = old.user_id or joueur_id = old.user_id);
    return old;
  end if;
  if old.role in ('mj', 'mjplus') and new.role not in ('mj', 'mjplus') then
    delete from public.referents where gn_id = new.gn_id and mj_id = new.user_id;
  end if;
  return null;
end;
$$;
drop trigger if exists apres_changement_role on public.participations;
create trigger apres_changement_role after update of role on public.participations
  for each row execute function public.apres_changement_role();
drop trigger if exists avant_retrait on public.participations;
create trigger avant_retrait before delete on public.participations
  for each row execute function public.apres_changement_role();

alter table public.gns enable row level security;
alter table public.profiles enable row level security;
alter table public.coordonnees enable row level security;
alter table public.participations enable row level security;
alter table public.referents enable row level security;

drop policy if exists "gn: lecture" on public.gns;
drop policy if exists "gn: création super admin" on public.gns;
drop policy if exists "gn: modification MJ+" on public.gns;
drop policy if exists "gn: suppression super admin" on public.gns;
create policy "gn: lecture" on public.gns for select using ((statut in ('publie', 'archive') and desactive_le is null) or public.is_membre(id));
create policy "gn: création super admin" on public.gns for insert with check (public.is_super_admin());
create policy "gn: modification MJ+" on public.gns for update using (public.is_mjplus(id));
create policy "gn: suppression super admin" on public.gns for delete using (public.is_super_admin());

-- Le statut d'un GN (publié, archivé) et son adresse ne changent que par le super admin
create or replace function public.protect_gn()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null and not public.is_super_admin()
     and (new.statut is distinct from old.statut or new.slug is distinct from old.slug)
     and not (coalesce(current_setting('forge.cloture', true), '') = 'ok' and new.slug = old.slug and new.statut = 'archive')
     -- association autorisée à créer ses GN : elle publie (ou repasse en brouillon) les siens
     and not (new.slug = old.slug and old.statut in ('brouillon', 'publie') and new.statut in ('brouillon', 'publie')
              and (public.asso_publie(old.association_id) or public.beta_publie(old.id))) then
    raise exception 'Seul l’admin ForgeRôle publie, archive ou renomme l''adresse d''un GN';
  end if;
  if auth.uid() is not null and not public.is_super_admin()
     and new.association_id is distinct from old.association_id then
    raise exception 'Seul l’admin ForgeRôle rattache un GN à une association';
  end if;
  if auth.uid() is not null and not public.is_super_admin()
     and (new.suite_de, new.annees_ecoulees) is distinct from (old.suite_de, old.annees_ecoulees) then
    raise exception 'Seul l’admin ForgeRôle indique de quel GN celui-ci est la suite';
  end if;
  if auth.uid() is not null and not public.is_super_admin()
     and coalesce(current_setting('forge.desactivation', true), '') <> 'ok'
     and (new.desactive_le, new.desactive_par) is distinct from (old.desactive_le, old.desactive_par) then
    raise exception 'Pour désactiver un GN, utilisez le bouton prévu ; seul l’admin ForgeRôle le réactive';
  end if;
  -- les dates d'un GN passé fixent la fin de l'accès aux coordonnées des inscrits : on ne le rallonge pas après coup
  if auth.uid() is not null and not public.is_super_admin()
     and (new.date_debut, new.date_fin) is distinct from (old.date_debut, old.date_fin)
     and coalesce(old.date_fin, old.date_debut) < current_date
     and (coalesce(new.date_fin, new.date_debut) is null or not public.coordonnees_ouvertes(old.id)) then
    raise exception 'Les dates de ce GN passé ne changent plus : écrivez à l’admin ForgeRôle si elles sont fausses';
  end if;
  -- colonnes tenues par le bot Discord et par la base (écrites par la fonction serveur ou un autre déclencheur)
  if auth.uid() is not null and pg_trigger_depth() = 1 then
    new.discord_evenement_id := old.discord_evenement_id;
    new.discord_calendrier_le := old.discord_calendrier_le;
    new.created_at := old.created_at;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists protect_gn on public.gns;
create trigger protect_gn before update on public.gns for each row execute function public.protect_gn();

drop policy if exists "profil: lecture" on public.profiles;
drop policy if exists "profil: modification" on public.profiles;
drop policy if exists "profil: suppression super admin" on public.profiles;
create policy "profil: lecture" on public.profiles for select
  using (id = (select auth.uid()) or (select public.is_super_admin()) or id in (select public.profils_visibles(false)));
create policy "profil: modification" on public.profiles for update using (id = auth.uid() or public.voit_coordonnees(id));
create policy "profil: suppression super admin" on public.profiles for delete using (public.is_super_admin());

drop policy if exists "coordonnees: lecture" on public.coordonnees;
drop policy if exists "coordonnees: modification" on public.coordonnees;
create policy "coordonnees: lecture" on public.coordonnees for select
  using (id = (select auth.uid()) or (select public.is_super_admin()) or id in (select public.profils_visibles(true)));
create policy "coordonnees: modification" on public.coordonnees for update using (public.voit_coordonnees(id));

drop policy if exists "participations: lecture" on public.participations;
drop policy if exists "participations: inscription" on public.participations;
drop policy if exists "participations: modification" on public.participations;
drop policy if exists "participations: retrait" on public.participations;
create policy "participations: lecture" on public.participations
  for select using (user_id = (select auth.uid()) or gn_id = any((select public.mes_gns('staff'))::uuid[])
    or (role in ('mj', 'mjplus') and gn_id = any((select public.mes_gns('membre'))::uuid[])));
create policy "participations: inscription" on public.participations
  for insert with check (
    public.is_super_admin()
    or (user_id = auth.uid() and role in ('joueur', 'pnj') and exists (select 1 from public.gns where id = gn_id and statut = 'publie'))
  );
create policy "participations: modification" on public.participations
  for update using (public.a_droit(gn_id, 'inscriptions') or user_id = auth.uid());
create policy "participations: retrait" on public.participations
  for delete using (public.is_super_admin() or user_id = auth.uid());

drop policy if exists "referents: lecture" on public.referents;
drop policy if exists "referents: gestion MJ+" on public.referents;
create policy "referents: lecture" on public.referents
  for select using (joueur_id = auth.uid() or mj_id = auth.uid() or public.is_mjplus(gn_id));
create policy "referents: gestion MJ+" on public.referents
  for all using (public.is_mjplus(gn_id))
  with check (
    public.is_mjplus(gn_id)
    and exists (select 1 from public.participations where gn_id = referents.gn_id and user_id = mj_id and role in ('mj', 'mjplus'))
    and public.participe(gn_id, joueur_id)
  );

-- ---------- Annonces ----------
create table if not exists public.annonces (
  id uuid primary key default gen_random_uuid(),
  gn_id uuid not null references public.gns(id) on delete cascade,
  titre text not null,
  contenu text not null,
  created_at timestamptz not null default now()
);

alter table public.annonces enable row level security;
drop policy if exists "annonces: lecture membres" on public.annonces;
drop policy if exists "annonces: gestion MJ+" on public.annonces;
create policy "annonces: lecture membres" on public.annonces for select using (public.is_membre(gn_id));
create policy "annonces: gestion MJ+" on public.annonces
  for all using (public.a_droit(gn_id, 'annonces')) with check (public.a_droit(gn_id, 'annonces'));

-- ---------- Archétypes et compétences (propres à chaque GN) ----------
create table if not exists public.archetypes (
  id uuid primary key default gen_random_uuid(),
  gn_id uuid not null references public.gns(id) on delete cascade,
  nom text not null,
  description text,
  created_at timestamptz not null default now(),
  unique (gn_id, nom)
);

create table if not exists public.competences (
  id uuid primary key default gen_random_uuid(),
  gn_id uuid not null references public.gns(id) on delete cascade,
  nom text not null,
  description text,
  effet text,
  cout int not null default 1 check (cout >= 0),
  -- vide = compétence générale, sinon réservée à cet archétype
  archetype_id uuid references public.archetypes(id) on delete set null,
  prerequis_id uuid references public.competences(id) on delete set null,
  created_at timestamptz not null default now()
);

-- Une compétence ne peut pointer que vers un archétype ou un prérequis de son propre GN
create or replace function public.protect_competence()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.archetype_id is not null and not exists (select 1 from public.archetypes where id = new.archetype_id and gn_id = new.gn_id) then
    raise exception 'Archétype d''un autre GN';
  end if;
  if new.prerequis_id is not null and not exists (select 1 from public.competences where id = new.prerequis_id and gn_id = new.gn_id) then
    raise exception 'Prérequis d''un autre GN';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_competence on public.competences;
create trigger protect_competence before insert or update on public.competences
  for each row execute function public.protect_competence();

alter table public.archetypes enable row level security;
alter table public.competences enable row level security;

drop policy if exists "archetypes: lecture" on public.archetypes;
drop policy if exists "archetypes: gestion MJ+" on public.archetypes;
create policy "archetypes: lecture" on public.archetypes for select using (public.is_membre(gn_id));
create policy "archetypes: gestion MJ+" on public.archetypes
  for all using (public.a_droit(gn_id, 'regles')) with check (public.a_droit(gn_id, 'regles'));

drop policy if exists "competences: lecture" on public.competences;
drop policy if exists "competences: gestion MJ+" on public.competences;
create policy "competences: lecture" on public.competences for select using (public.is_membre(gn_id));
create policy "competences: gestion MJ+" on public.competences
  for all using (public.a_droit(gn_id, 'regles')) with check (public.a_droit(gn_id, 'regles'));

-- ---------- Personnages (un par joueur et par GN) ----------
create table if not exists public.personnages (
  id uuid primary key default gen_random_uuid(),
  gn_id uuid not null references public.gns(id) on delete cascade,
  joueur_id uuid not null references public.profiles(id) on delete cascade,
  nom text,
  concept text,
  description text,
  competences jsonb not null default '[]'::jsonb,
  statut text not null default 'brouillon' check (statut in ('brouillon', 'soumis', 'valide')),
  commentaire_mj text,
  archetype_id uuid references public.archetypes(id) on delete set null,
  valide_referent_par uuid references public.profiles(id) on delete set null,
  valide_referent_le timestamptz,
  valide_mjplus_par uuid references public.profiles(id) on delete set null,
  valide_mjplus_le timestamptz,
  updated_at timestamptz not null default now(),
  unique (gn_id, joueur_id)
);

-- Fiche réglable par GN : les valeurs des champs du GN, l'âge et la vie du perso
alter table public.personnages add column if not exists champs jsonb not null default '{}'::jsonb;
alter table public.personnages add column if not exists age int check (age >= 0);
alter table public.personnages add column if not exists vivant boolean not null default true;
alter table public.personnages add column if not exists sexe text check (sexe in ('homme', 'femme', 'non_genre'));
alter table public.personnages add column if not exists importe_de uuid references public.personnages(id) on delete set null;
-- reprise des anciens champs « concept » et « description » dans les champs du GN
update public.personnages
  set champs = jsonb_strip_nulls(jsonb_build_object('concept', concept, 'description', description))
  where champs = '{}'::jsonb and (concept is not null or description is not null);

-- Réglage du GN (lot 8) : une fiche ou un BG est validé par un référent ET un ORGA+ (double, par défaut) ou par l'un des deux
alter table public.gns add column if not exists validation_simple boolean not null default false;

-- Contrôle commun aux doubles validations (perso et BG)
create or replace function public.controle_validations(
  g uuid, joueur uuid,
  ancien_ref timestamptz, nouveau_ref timestamptz,
  ancien_plus timestamptz, nouveau_plus timestamptz
) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if nouveau_ref is not null and ancien_ref is null and not public.est_referent(g, joueur) then
    raise exception 'Seul un ORGA référent de ce joueur peut donner la validation « référent »';
  end if;
  if nouveau_plus is not null and ancien_plus is null and not public.is_mjplus(g) then
    raise exception 'Seul un ORGA+ peut donner la validation « ORGA+ »';
  end if;
  if ((ancien_ref is not null and nouveau_ref is null) or (ancien_plus is not null and nouveau_plus is null))
     and not public.peut_gerer(g, joueur) then
    raise exception 'Vous ne pouvez pas retirer cette validation';
  end if;
end;
$$;

-- Règles de la fiche perso :
--  - le joueur ne choisit pas son archétype et ne valide pas sa fiche ;
--  - dès qu'une validation est donnée, la fiche est verrouillée pour le joueur ;
--  - « Fiche PJ validée » = validée par un MJ référent ET par un MJ+ ;
--  - compétences du GN, autorisées pour l'archétype, prérequis respectés,
--    dans le budget de points du GN (seuls les MJ+ peuvent le dépasser).
create or replace function public.protect_personnage()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  ids uuid[];
  nb_ok int;
  total int;
  budget int;
  joueur boolean;
begin
  if auth.uid() is null then
    new.updated_at := now();
    return new;
  end if;
  -- « ajouter ou modifier » (upsert) sur une fiche déjà là : ce déclencheur passe d'abord en INSERT puis en
  -- UPDATE. On ne contrôle que l'UPDATE, qui connaît la fiche d'avant (sinon l'archétype paraissait vide et
  -- les compétences réservées à un archétype étaient refusées au joueur).
  if tg_op = 'INSERT' and exists (select 1 from public.personnages where gn_id = new.gn_id and joueur_id = new.joueur_id) then
    return new;
  end if;
  if tg_op = 'UPDATE' and (new.gn_id <> old.gn_id or new.joueur_id <> old.joueur_id) then
    raise exception 'Modification interdite';
  end if;
  if new.archetype_id is not null and not exists (select 1 from public.archetypes where id = new.archetype_id and gn_id = new.gn_id) then
    raise exception 'Archétype d''un autre GN';
  end if;

  joueur := not public.is_staff(new.gn_id);
  if joueur then
    if tg_op = 'UPDATE' and (old.statut = 'valide' or old.valide_referent_le is not null or old.valide_mjplus_le is not null) then
      raise exception 'Votre fiche est en cours de validation ou validée par les ORGA : elle ne peut plus être modifiée.';
    end if;
    if tg_op = 'INSERT' then
      if not exists (select 1 from public.participations
                     where gn_id = new.gn_id and user_id = new.joueur_id and role = 'joueur' and not liste_attente) then
        raise exception 'Vous pourrez créer votre personnage quand votre inscription de joueur sera sortie de la liste d''attente';
      end if;
      new.commentaire_mj := null;
      new.vivant := true;
      -- un perso repris d'un GN précédent (fonction importer_perso) garde son archétype
      if coalesce(current_setting('forge.import', true), '') <> new.joueur_id::text then
        new.archetype_id := null;
        new.importe_de := null;
      end if;
      new.valide_referent_par := null; new.valide_referent_le := null;
      new.valide_mjplus_par := null; new.valide_mjplus_le := null;
    else
      new.commentaire_mj := old.commentaire_mj;
      new.archetype_id := old.archetype_id;
      new.vivant := old.vivant;
      new.importe_de := old.importe_de;
      new.valide_referent_par := old.valide_referent_par; new.valide_referent_le := old.valide_referent_le;
      new.valide_mjplus_par := old.valide_mjplus_par; new.valide_mjplus_le := old.valide_mjplus_le;
    end if;
  else
    perform public.controle_validations(
      new.gn_id, new.joueur_id,
      case when tg_op = 'UPDATE' then old.valide_referent_le end, new.valide_referent_le,
      case when tg_op = 'UPDATE' then old.valide_mjplus_le end, new.valide_mjplus_le);
    -- validation simple : la première vaut pour les deux, en retirer une retire les deux
    if exists (select 1 from public.gns where id = new.gn_id and validation_simple) then
      if tg_op = 'UPDATE' and ((old.valide_referent_le is not null and new.valide_referent_le is null)
                               or (old.valide_mjplus_le is not null and new.valide_mjplus_le is null)) then
        new.valide_referent_le := null; new.valide_referent_par := null;
        new.valide_mjplus_le := null; new.valide_mjplus_par := null;
      elsif new.valide_referent_le is null and new.valide_mjplus_le is not null then
        new.valide_referent_le := new.valide_mjplus_le; new.valide_referent_par := new.valide_mjplus_par;
      elsif new.valide_mjplus_le is null and new.valide_referent_le is not null then
        new.valide_mjplus_le := new.valide_referent_le; new.valide_mjplus_par := new.valide_referent_par;
      end if;
    end if;
  end if;

  -- statut calculé à partir des deux validations
  if new.valide_referent_le is not null and new.valide_mjplus_le is not null then
    new.statut := 'valide';
  elsif new.statut = 'valide' then
    new.statut := 'soumis';
  end if;
  new.updated_at := now();

  -- Compétences et budget : contrôlés seulement quand ils changent. Une fiche qu'un ORGA+ a laissée dépasser
  -- le budget peut ainsi être validée ou commentée par un ORGA, et son texte corrigé par le joueur.
  if tg_op = 'UPDATE' and new.competences is not distinct from old.competences and new.archetype_id is not distinct from old.archetype_id then
    return new;
  end if;

  select coalesce(array_agg(distinct x::uuid), '{}') into ids
    from jsonb_array_elements_text(coalesce(new.competences, '[]'::jsonb)) x;
  select count(*), coalesce(sum(c.cout), 0) into nb_ok, total
    from public.competences c
    where c.id = any(ids) and c.gn_id = new.gn_id and (c.archetype_id is null or c.archetype_id = new.archetype_id);
  if nb_ok <> coalesce(array_length(ids, 1), 0)
     and (joueur or exists (select 1 from public.competences c where c.id = any(ids) and c.gn_id <> new.gn_id)) then
    raise exception 'Une compétence choisie n''est pas disponible pour cet archétype ou ce GN';
  end if;
  if exists (
    select 1 from public.competences c
    where c.id = any(ids) and c.prerequis_id is not null and not (c.prerequis_id = any(ids))
  ) then
    raise exception 'Une compétence choisie demande une compétence préalable que vous n''avez pas';
  end if;
  select coalesce(points_competences, 10) into budget from public.gns where id = new.gn_id;
  if total > coalesce(budget, 10) and not public.is_mjplus(new.gn_id) then
    raise exception 'Trop de points dépensés (% sur %). Seul un ORGA+ peut dépasser le budget.', total, budget;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_personnage on public.personnages;
create trigger protect_personnage
  before insert or update on public.personnages
  for each row execute function public.protect_personnage();

alter table public.personnages enable row level security;

drop policy if exists "perso: lecture" on public.personnages;
drop policy if exists "perso: création" on public.personnages;
drop policy if exists "perso: modification" on public.personnages;
drop policy if exists "perso: suppression MJ+" on public.personnages;
create policy "perso: lecture" on public.personnages
  for select using (joueur_id = (select auth.uid())
    or (gn_id = any((select public.mes_gns('staff'))::uuid[]) and (gn_id = any((select public.mes_gns('mjplus'))::uuid[]) or public.peut_gerer(gn_id, joueur_id))));
create policy "perso: création" on public.personnages
  for insert with check (
    public.participe(gn_id, joueur_id) and (joueur_id = auth.uid() or public.peut_gerer(gn_id, joueur_id))
  );
create policy "perso: modification" on public.personnages
  for update using (joueur_id = auth.uid() or public.peut_gerer(gn_id, joueur_id));
create policy "perso: suppression MJ+" on public.personnages
  for delete using (public.is_mjplus(gn_id));

-- ---------- Fiche secrète MJ (invisible pour le joueur) ----------
create table if not exists public.secrets_mj (
  gn_id uuid not null references public.gns(id) on delete cascade,
  joueur_id uuid not null references public.profiles(id) on delete cascade,
  annees_vie int,
  traits_secrets text,
  notes text,
  note_points text,
  updated_at timestamptz not null default now(),
  primary key (gn_id, joueur_id)
);

alter table public.secrets_mj enable row level security;
drop policy if exists "secrets: lecture MJ" on public.secrets_mj;
drop policy if exists "secrets: ajout MJ" on public.secrets_mj;
drop policy if exists "secrets: modification MJ" on public.secrets_mj;
drop policy if exists "secrets: suppression MJ+" on public.secrets_mj;
create policy "secrets: lecture MJ" on public.secrets_mj for select
  using (gn_id = any((select public.mes_gns('staff'))::uuid[]) and (gn_id = any((select public.mes_gns('mjplus'))::uuid[]) or public.peut_gerer(gn_id, joueur_id)));
create policy "secrets: ajout MJ" on public.secrets_mj
  for insert with check (public.peut_gerer(gn_id, joueur_id) and public.participe(gn_id, joueur_id));
create policy "secrets: modification MJ" on public.secrets_mj for update using (public.peut_gerer(gn_id, joueur_id));
create policy "secrets: suppression MJ+" on public.secrets_mj for delete using (public.is_mjplus(gn_id));

-- ---------- BG (fichiers fournis par les MJ à chaque joueur) ----------
create table if not exists public.bg_fichiers (
  id uuid primary key default gen_random_uuid(),
  gn_id uuid not null references public.gns(id) on delete cascade,
  joueur_id uuid not null references public.profiles(id) on delete cascade,
  nom text not null,
  chemin text not null,
  valide_referent_par uuid references public.profiles(id) on delete set null,
  valide_referent_le timestamptz,
  valide_mjplus_par uuid references public.profiles(id) on delete set null,
  valide_mjplus_le timestamptz,
  created_at timestamptz not null default now()
);

create or replace function public.protect_bg()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is not null then
    if tg_op = 'UPDATE' and (new.gn_id <> old.gn_id or new.joueur_id <> old.joueur_id or new.chemin <> old.chemin) then
      raise exception 'Modification interdite';
    end if;
    perform public.controle_validations(
      new.gn_id, new.joueur_id,
      case when tg_op = 'UPDATE' then old.valide_referent_le end, new.valide_referent_le,
      case when tg_op = 'UPDATE' then old.valide_mjplus_le end, new.valide_mjplus_le);
    -- validation simple : la première vaut pour les deux, en retirer une retire les deux
    if exists (select 1 from public.gns where id = new.gn_id and validation_simple) then
      if tg_op = 'UPDATE' and ((old.valide_referent_le is not null and new.valide_referent_le is null)
                               or (old.valide_mjplus_le is not null and new.valide_mjplus_le is null)) then
        new.valide_referent_le := null; new.valide_referent_par := null;
        new.valide_mjplus_le := null; new.valide_mjplus_par := null;
      elsif new.valide_referent_le is null and new.valide_mjplus_le is not null then
        new.valide_referent_le := new.valide_mjplus_le; new.valide_referent_par := new.valide_mjplus_par;
      elsif new.valide_mjplus_le is null and new.valide_referent_le is not null then
        new.valide_mjplus_le := new.valide_referent_le; new.valide_mjplus_par := new.valide_referent_par;
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_bg on public.bg_fichiers;
create trigger protect_bg
  before insert or update on public.bg_fichiers
  for each row execute function public.protect_bg();

-- Un BG est visible par le joueur seulement après la double validation
create or replace function public.bg_visible(chemin_fichier text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.bg_fichiers
    where chemin = chemin_fichier and joueur_id = auth.uid() and public.participe(gn_id, joueur_id)
      and valide_referent_le is not null and valide_mjplus_le is not null
  );
$$;

alter table public.bg_fichiers enable row level security;
drop policy if exists "bg: lecture" on public.bg_fichiers;
drop policy if exists "bg: ajout MJ" on public.bg_fichiers;
drop policy if exists "bg: validation" on public.bg_fichiers;
drop policy if exists "bg: suppression MJ+" on public.bg_fichiers;
create policy "bg: lecture" on public.bg_fichiers
  for select using (
    (gn_id = any((select public.mes_gns('staff'))::uuid[]) and (gn_id = any((select public.mes_gns('mjplus'))::uuid[]) or public.peut_gerer(gn_id, joueur_id)))
    -- plus d'accès pour qui a quitté le GN ou en a été retiré
    or (joueur_id = auth.uid() and valide_referent_le is not null and valide_mjplus_le is not null and public.participe(gn_id, joueur_id))
  );
create policy "bg: ajout MJ" on public.bg_fichiers
  for insert with check (
    public.peut_gerer(gn_id, joueur_id) and public.participe(gn_id, joueur_id)
    and chemin like gn_id::text || '/' || joueur_id::text || '/%'
  );
create policy "bg: validation" on public.bg_fichiers for update using (public.peut_gerer(gn_id, joueur_id));
create policy "bg: suppression MJ+" on public.bg_fichiers for delete using (public.a_droit(gn_id, 'suppression'));

-- ---------- Documents de jeu publics ----------
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  gn_id uuid not null references public.gns(id) on delete cascade,
  titre text not null,
  description text,
  nom text not null,
  chemin text not null,
  created_at timestamptz not null default now()
);

alter table public.documents enable row level security;
drop policy if exists "documents: lecture" on public.documents;
drop policy if exists "documents: ajout MJ" on public.documents;
drop policy if exists "documents: suppression MJ+" on public.documents;
create policy "documents: lecture" on public.documents for select using (public.gn_visible(gn_id));
create policy "documents: ajout MJ" on public.documents for insert with check (public.is_staff(gn_id));
create policy "documents: suppression MJ+" on public.documents for delete using (public.a_droit(gn_id, 'suppression'));

-- ---------- Espace privé des MJ (lore, logistique, BG de travail...) ----------
create table if not exists public.mj_fichiers (
  id uuid primary key default gen_random_uuid(),
  gn_id uuid not null references public.gns(id) on delete cascade,
  categorie text not null default 'Autre',
  titre text not null,
  description text,
  nom text not null,
  chemin text not null,
  auteur text,
  created_at timestamptz not null default now()
);

alter table public.mj_fichiers enable row level security;
drop policy if exists "fichiers MJ: lecture" on public.mj_fichiers;
drop policy if exists "fichiers MJ: ajout" on public.mj_fichiers;
drop policy if exists "fichiers MJ: suppression MJ+" on public.mj_fichiers;
create policy "fichiers MJ: lecture" on public.mj_fichiers for select using (public.is_staff(gn_id));
create policy "fichiers MJ: ajout" on public.mj_fichiers for insert with check (public.is_staff(gn_id));
create policy "fichiers MJ: suppression MJ+" on public.mj_fichiers for delete using (public.a_droit(gn_id, 'suppression'));

-- ---------- Tâches des joueurs (gérées par les MJ+ de chaque GN) ----------
-- verification : comment savoir si c'est fait
--   profil_complet, inscription_validee, fiche_envoyee, fiche_validee, bg_recu : automatique
--   manuelle : le joueur coche lui-même
create table if not exists public.taches (
  id uuid primary key default gen_random_uuid(),
  gn_id uuid not null references public.gns(id) on delete cascade,
  titre text not null,
  description text,
  verification text not null default 'manuelle'
    check (verification in ('manuelle', 'profil_complet', 'inscription_validee', 'fiche_envoyee', 'fiche_validee', 'bg_recu', 'logistique_remplie')),
  echeance date,
  ordre int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.taches_faites (
  tache_id uuid not null references public.taches(id) on delete cascade,
  joueur_id uuid not null references public.profiles(id) on delete cascade,
  gn_id uuid references public.gns(id) on delete cascade,
  fait_le timestamptz not null default now(),
  primary key (tache_id, joueur_id)
);

-- Le GN d'une tâche cochée est toujours celui de la tâche
create or replace function public.gn_tache_faite()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  select gn_id into new.gn_id from public.taches where id = new.tache_id;
  return new;
end;
$$;

drop trigger if exists gn_tache_faite on public.taches_faites;
create trigger gn_tache_faite before insert or update on public.taches_faites
  for each row execute function public.gn_tache_faite();

alter table public.taches enable row level security;
alter table public.taches_faites enable row level security;

drop policy if exists "taches: lecture" on public.taches;
drop policy if exists "taches: gestion MJ+" on public.taches;
create policy "taches: lecture" on public.taches for select using (public.is_membre(gn_id));
create policy "taches: gestion MJ+" on public.taches
  for all using (public.is_mjplus(gn_id)) with check (public.is_mjplus(gn_id));

drop policy if exists "taches faites: lecture" on public.taches_faites;
drop policy if exists "taches faites: cocher" on public.taches_faites;
drop policy if exists "taches faites: décocher" on public.taches_faites;
create policy "taches faites: lecture" on public.taches_faites
  for select using (joueur_id = (select auth.uid())
    or (gn_id = any((select public.mes_gns('staff'))::uuid[]) and (gn_id = any((select public.mes_gns('mjplus'))::uuid[]) or public.peut_gerer(gn_id, joueur_id))));
create policy "taches faites: cocher" on public.taches_faites
  for insert with check (
    exists (select 1 from public.taches t where t.id = tache_id
            and public.participe(t.gn_id, joueur_id)
            and (joueur_id = auth.uid() or public.peut_gerer(t.gn_id, joueur_id)))
  );
create policy "taches faites: décocher" on public.taches_faites
  for delete using (joueur_id = auth.uid() or public.peut_gerer(gn_id, joueur_id));

-- ---------- Équipe orga (page publique de chaque GN) ----------
create table if not exists public.equipe (
  id uuid primary key default gen_random_uuid(),
  gn_id uuid not null references public.gns(id) on delete cascade,
  nom text not null,
  role_orga text,
  bio text,
  photo_chemin text,
  ordre int not null default 0,
  created_at timestamptz not null default now()
);

alter table public.equipe enable row level security;
drop policy if exists "equipe: lecture" on public.equipe;
drop policy if exists "equipe: gestion MJ+" on public.equipe;
create policy "equipe: lecture" on public.equipe for select using (public.gn_visible(gn_id));
create policy "equipe: gestion MJ+" on public.equipe
  for all using (public.is_mjplus(gn_id)) with check (public.is_mjplus(gn_id));

-- ---------- Fiche PNJ (une par PNJ et par GN), remplie par le PNJ et ses ORGA ----------
create table if not exists public.fiches_pnj (
  gn_id uuid not null references public.gns(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  champs jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (gn_id, user_id)
);
alter table public.fiches_pnj enable row level security;
drop policy if exists "fiche pnj: lecture" on public.fiches_pnj;
drop policy if exists "fiche pnj: écriture" on public.fiches_pnj;
drop policy if exists "fiche pnj: modification" on public.fiches_pnj;
create policy "fiche pnj: lecture" on public.fiches_pnj
  for select using (user_id = (select auth.uid())
    or (gn_id = any((select public.mes_gns('staff'))::uuid[]) and (gn_id = any((select public.mes_gns('mjplus'))::uuid[]) or public.peut_gerer(gn_id, user_id))));
create policy "fiche pnj: écriture" on public.fiches_pnj
  for insert with check (
    (user_id = auth.uid() or public.peut_gerer(gn_id, user_id))
    and exists (select 1 from public.participations where gn_id = fiches_pnj.gn_id and user_id = fiches_pnj.user_id and role = 'pnj'));
create policy "fiche pnj: modification" on public.fiches_pnj
  for update using (user_id = auth.uid() or public.peut_gerer(gn_id, user_id))
  with check ((user_id = auth.uid() or public.peut_gerer(gn_id, user_id))
    and exists (select 1 from public.participations where gn_id = fiches_pnj.gn_id and user_id = fiches_pnj.user_id and role = 'pnj'));

-- ---------- Codes d'invitation (lisibles des seuls ORGA+ du GN) ----------
create table if not exists public.gn_codes (
  gn_id uuid primary key references public.gns(id) on delete cascade,
  code text not null check (length(code) >= 4)
);
alter table public.gn_codes enable row level security;
drop policy if exists "codes: ORGA+" on public.gn_codes;
create policy "codes: ORGA+" on public.gn_codes
  for all using (public.is_mjplus(gn_id)) with check (public.is_mjplus(gn_id));

-- Inscription de la personne connectée, comme joueur ou PNJ, avec le code si le GN est sur invitation.
-- invitation (lot O) : jeton du lien personnel reçu après un import de l'orga (vaut code, garde la place,
-- impose le rôle prévu et peut valider l'inscription d'office)
drop function if exists public.rejoindre_gn(uuid, text, text);
create or replace function public.rejoindre_gn(g uuid, r text default 'joueur', code_saisi text default null, invitation uuid default null)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  attente boolean;
  naissance date;
  -- invitation (la table est créée plus bas dans ce fichier : pas de type ligne ici)
  inv_id uuid;
  inv_role text;
  inv_valider boolean;
  inv_par uuid;
  inv_le timestamptz;
  inv_utilisee_par uuid;
begin
  if auth.uid() is null then
    raise exception 'Connectez-vous d''abord';
  end if;
  if invitation is not null then
    execute 'select id, role, valider, invite_par, utilisee_le, utilisee_par from public.invitations_gn where jeton = $1 and gn_id = $2'
      into inv_id, inv_role, inv_valider, inv_par, inv_le, inv_utilisee_par using invitation, g;
    if inv_id is null then
      raise exception 'Ce lien d''invitation n''est plus valable : demandez-en un nouveau à l''orga';
    end if;
    if inv_le is not null and inv_utilisee_par is distinct from auth.uid() then
      raise exception 'Ce lien d''invitation a déjà servi';
    end if;
    r := inv_role;
  end if;
  if r not in ('joueur', 'pnj') then
    raise exception 'Rôle invalide';
  end if;
  if not exists (select 1 from public.gns where id = g and statut = 'publie' and desactive_le is null) then
    raise exception 'Ce GN n''est pas ouvert aux inscriptions';
  end if;
  if exists (select 1 from public.gns where id = g and coalesce(date_fin, date_debut) < current_date) then
    raise exception 'Ce GN est passé : les inscriptions sont fermées';
  end if;
  -- âge minimum le premier jour du jeu
  if exists (select 1 from public.gns where id = g and age_min is not null) then
    select date_naissance into naissance from public.coordonnees where id = auth.uid();
    if naissance is null then
      raise exception 'Ce GN a un âge minimum : renseignez votre date de naissance dans votre profil avant de vous inscrire';
    end if;
    if exists (select 1 from public.gns where id = g and age_min is not null
               and extract(year from age(coalesce(date_debut, current_date), naissance)) < age_min) then
      raise exception 'Ce GN est réservé aux personnes d''au moins % ans le jour du jeu', (select age_min from public.gns where id = g);
    end if;
  end if;
  if exists (select 1 from public.gns where id = g and inscription_mode = 'invitation') and inv_id is null then
    if not exists (select 1 from public.gn_codes c where c.gn_id = g and lower(trim(c.code)) = lower(trim(coalesce(code_saisi, '')))) then
      perform pg_sleep(0.5);
      raise exception 'Code d''invitation incorrect';
    end if;
    perform set_config('forge.code_ok', g::text, true);
  end if;
  -- lot N charte : la version en cours de la charte du GN doit avoir été acceptée
  if public.module_securite(g) and exists (select 1 from public.chartes ch where ch.gn_id = g) and not exists (
    select 1 from public.charte_acceptations a where a.gn_id = g and a.user_id = auth.uid()
      and a.version = (select max(ch.version) from public.chartes ch where ch.gn_id = g)) then
    raise exception 'Lisez et acceptez la charte du GN avant de vous inscrire';
  end if;
  -- une inscription à la fois par GN : deux personnes ne prennent pas ensemble la dernière place
  perform pg_advisory_xact_lock(hashtext('forge-inscription-' || g::text));
  perform set_config('forge.rejoindre', auth.uid()::text, true);
  if inv_id is not null then
    perform set_config('forge.code_ok', g::text, true);
    perform set_config('forge.invitation', g::text, true);
    perform set_config('forge.invitation_valide_par', case when inv_valider then coalesce(inv_par::text, 'oui') else '' end, true);
  end if;
  insert into public.participations (gn_id, user_id, role) values (g, auth.uid(), r)
    on conflict (gn_id, user_id) do nothing;
  if inv_id is not null then
    execute 'update public.invitations_gn set utilisee_par = $1, utilisee_le = coalesce(utilisee_le, now()) where id = $2' using auth.uid(), inv_id;
  end if;
  perform set_config('forge.rejoindre', '', true);
  perform set_config('forge.code_ok', '', true);
  perform set_config('forge.invitation', '', true);
  perform set_config('forge.invitation_valide_par', '', true);
  select liste_attente into attente from public.participations where gn_id = g and user_id = auth.uid();
  return attente;
end;
$$;
revoke execute on function public.rejoindre_gn(uuid, text, text, uuid) from public, anon;
grant execute on function public.rejoindre_gn(uuid, text, text, uuid) to authenticated;

-- ---------- Index : chaque page lit les données d'un seul GN ----------
create index if not exists annonces_gn on public.annonces(gn_id, created_at desc);
create index if not exists competences_gn on public.competences(gn_id);
create index if not exists bg_fichiers_gn on public.bg_fichiers(gn_id, joueur_id);
create index if not exists bg_fichiers_joueur on public.bg_fichiers(joueur_id);
create index if not exists documents_gn on public.documents(gn_id);
create index if not exists mj_fichiers_gn on public.mj_fichiers(gn_id);
create index if not exists taches_gn on public.taches(gn_id);
create index if not exists taches_faites_gn on public.taches_faites(gn_id);
create index if not exists equipe_gn on public.equipe(gn_id);
create index if not exists referents_mj on public.referents(mj_id);
create index if not exists personnages_joueur on public.personnages(joueur_id);

-- ---------- Espaces de fichiers (Storage) ----------
-- Chaque fichier est rangé dans le dossier de son GN : <id du GN>/...
insert into storage.buckets (id, name, public) values ('bg', 'bg', false) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('documents', 'documents', true) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('mj', 'mj', false) on conflict (id) do nothing;
insert into storage.buckets (id, name, public) values ('photos', 'photos', false) on conflict (id) do nothing;

-- Lit sans erreur le n-ième dossier d'un chemin comme identifiant (null si ce n'en est pas un)
create or replace function public.dossier_uuid(chemin text, n int)
returns uuid
language plpgsql immutable
as $$
begin
  return ((storage.foldername(chemin))[n])::uuid;
exception when others then
  return null;
end;
$$;

-- Qui peut lire, déposer ou supprimer un fichier (op : lire, ecrire, supprimer).
-- Sert aux règles de Supabase Storage ci-dessous ET à la fonction serveur qui signe
-- les adresses des fichiers rangés sur Cloudflare R2 : une seule source de vérité.
--   bg        <GN>/<joueur>/fichier : ORGA qui gère le joueur ; le joueur une fois validé
--   documents <GN>/fichier          : lecture publique ; dépôt par les orgas
--             forge/partenaires/...   : lecture publique ; dépôt par le super admin
--             forge/vitrines/<vitrine>/... : lecture publique ; dépôt par les gérants de la vitrine
--   mj        <GN>/<catégorie>/...  : orgas du GN
--             <GN>/groupes/...      : documents ciblés sur des groupes, lus aussi par leurs membres
--   photos    <personne>/photo.jpg  : ceux qui voient son profil
create or replace function public.droit_fichier(b text, chemin text, op text)
returns boolean
language plpgsql stable security definer set search_path = public
as $$
declare
  d1 uuid := public.dossier_uuid(chemin, 1);
  d2 uuid := public.dossier_uuid(chemin, 2);
  valide boolean := false; -- document déposé par un inscrit et déjà validé par l'orga : figé pour la personne
begin
  -- jamais de dossier vide, « . » ou « .. » : l'adresse serait simplifiée et viserait un autre dossier que celui contrôlé
  if chemin is null or chemin like '%..%' or chemin ~ '(^|/)\.?(/|$)' then
    return false;
  end if;
  if b = 'mj' and op <> 'lire' and split_part(chemin, '/', 2) = 'envois' then
    valide := exists (select 1 from public.documents_recus r where r.chemin = droit_fichier.chemin and r.statut = 'valide');
  end if;
  return coalesce(case b
    when 'bg' then case op
      when 'lire' then public.peut_gerer(d1, d2) or public.bg_visible(chemin)
      -- jamais par-dessus un BG déjà enregistré : un nouveau fichier est un nouveau BG, à valider
      when 'ecrire' then public.peut_gerer(d1, d2) and not exists (select 1 from public.bg_fichiers f where f.chemin = droit_fichier.chemin)
      when 'supprimer' then public.a_droit(d1, 'suppression') end
    -- forge/… : images de ForgeRôle elle-même (logos des partenaires), gérées par le super admin
    when 'documents' then case op
      when 'lire' then true
      when 'ecrire' then public.is_staff(d1) or (split_part(chemin, '/', 1) = 'forge' and public.is_super_admin())
        or (split_part(chemin, '/', 2) = 'vitrines' and split_part(chemin, '/', 1) = 'forge' and public.gere_vitrine(public.dossier_uuid(chemin, 3)))
      when 'supprimer' then public.a_droit(d1, 'suppression') or (split_part(chemin, '/', 1) = 'forge' and public.is_super_admin())
        or (split_part(chemin, '/', 2) = 'vitrines' and split_part(chemin, '/', 1) = 'forge' and public.gere_vitrine(public.dossier_uuid(chemin, 3))) end
    -- <GN>/groupes/… : documents ciblés sur des groupes (lot P), lus aussi par les membres visés
    -- <GN>/envois/<personne>/… (lot W) : documents déposés par un inscrit, lus par lui et les orgas chargés des inscriptions
    when 'mj' then case when split_part(chemin, '/', 2) = 'envois' then case op
      when 'lire' then public.dossier_uuid(chemin, 3) = auth.uid() or public.a_droit(d1, 'inscriptions')
      when 'ecrire' then public.dossier_uuid(chemin, 3) = auth.uid() and public.participe(d1, auth.uid()) and public.module_actif(d1, 'envois') and not valide
      when 'supprimer' then (public.dossier_uuid(chemin, 3) = auth.uid() and not valide) or public.a_droit(d1, 'inscriptions') end
    else case op
      when 'lire' then public.is_staff(d1) or (split_part(chemin, '/', 2) = 'groupes' and public.document_groupe_lisible(chemin))
      when 'ecrire' then public.is_staff(d1)
      when 'supprimer' then public.a_droit(d1, 'suppression') end end
    when 'photos' then case op
      when 'lire' then public.voit_profil(d1) or public.photo_trombi(d1)
      when 'ecrire' then public.voit_coordonnees(d1)
      when 'supprimer' then public.voit_coordonnees(d1) end
  end, false);
end;
$$;
-- La même chose pour une liste de fichiers (un seul appel depuis la fonction serveur)
create or replace function public.droits_fichiers(b text, chemins text[], op text)
returns boolean[]
language sql stable security definer set search_path = public
as $$
  select coalesce(array_agg(public.droit_fichier(b, c, op) order by i), '{}') from unnest(chemins) with ordinality as t(c, i);
$$;
revoke execute on function public.droits_fichiers(text, text[], text) from public;
grant execute on function public.droits_fichiers(text, text[], text) to anon, authenticated;

do $$
declare
  ancien text;
begin
  foreach ancien in array array['fichiers bg: lecture', 'fichiers bg: ajout MJ', 'fichiers bg: suppression MJ+',
    'fichiers documents: ajout MJ', 'fichiers documents: suppression MJ+', 'fichiers mj: lecture', 'fichiers mj: ajout',
    'fichiers mj: suppression MJ+', 'photos: lecture', 'photos: ajout', 'photos: suppression'] loop
    execute format('drop policy if exists %I on storage.objects', ancien);
  end loop;
end;
$$;
drop policy if exists "forge: lecture" on storage.objects;
drop policy if exists "forge: ajout" on storage.objects;
drop policy if exists "forge: remplacement" on storage.objects;
drop policy if exists "forge: suppression" on storage.objects;
create policy "forge: lecture" on storage.objects for select
  using (bucket_id in ('bg', 'mj', 'photos') and public.droit_fichier(bucket_id, name, 'lire'));
create policy "forge: ajout" on storage.objects for insert
  with check (bucket_id in ('bg', 'documents', 'mj', 'photos') and public.droit_fichier(bucket_id, name, 'ecrire'));
create policy "forge: remplacement" on storage.objects for update
  using (bucket_id in ('bg', 'documents', 'mj', 'photos') and public.droit_fichier(bucket_id, name, 'ecrire'));
create policy "forge: suppression" on storage.objects for delete
  using (bucket_id in ('bg', 'documents', 'mj', 'photos') and public.droit_fichier(bucket_id, name, 'supprimer'));

-- ---------- Outils du super admin ----------
-- Liste de tous les comptes, avec leur rôle dans un GN donné
create or replace function public.admin_liste_comptes(g uuid)
returns table (
  id uuid, email text, prenom text, nom text, super_admin boolean, role text,
  created_at timestamptz, last_sign_in_at timestamptz, email_confirmed_at timestamptz
)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Réservé à l’admin ForgeRôle';
  end if;
  return query
    select p.id, u.email::text, p.prenom, p.nom, p.super_admin, pa.role, p.created_at, u.last_sign_in_at, u.email_confirmed_at
    from public.profiles p
    join auth.users u on u.id = p.id
    left join public.participations pa on pa.user_id = p.id and pa.gn_id = g
    order by p.created_at desc;
end;
$$;

revoke execute on function public.admin_liste_comptes(uuid) from public, anon;
grant execute on function public.admin_liste_comptes(uuid) to authenticated;

-- Suppression d'un compte (le site efface d'abord ses fichiers BG)
create or replace function public.supprimer_compte(cible uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Réservé à l’admin ForgeRôle';
  end if;
  if cible = auth.uid() then
    raise exception 'Vous ne pouvez pas supprimer votre propre compte';
  end if;
  delete from auth.users where id = cible;
end;
$$;

-- Suppression de son propre compte, sauf si l'on est le seul admin ForgeRôle ou le seul ORGA+ d'un GN en cours
create or replace function public.supprimer_mon_compte()
returns void
language plpgsql security definer set search_path = public
as $$
declare
  moi uuid := auth.uid();
  nom_gn text;
begin
  if moi is null then
    raise exception 'Connectez-vous d''abord';
  end if;
  -- le statut lui-même, et non is_super_admin(), qui répond non tant que la double authentification n'est pas passée
  if exists (select 1 from public.profiles where id = moi and super_admin)
     and not exists (select 1 from public.profiles where id <> moi and super_admin) then
    raise exception 'Vous êtes le seul admin ForgeRôle : nommez-en un autre avant de supprimer votre compte.';
  end if;
  select g.nom into nom_gn from public.participations p join public.gns g on g.id = p.gn_id
    where p.user_id = auth.uid() and p.role = 'mjplus' and g.statut <> 'archive' and g.desactive_le is null
      and coalesce(g.date_fin, g.date_debut, 'infinity'::date) >= current_date
      and not exists (select 1 from public.participations o where o.gn_id = g.id and o.role = 'mjplus' and o.user_id <> auth.uid())
    limit 1;
  if nom_gn is not null then
    raise exception 'Vous êtes l''ORGA+ principal de « % », un GN en cours : demandez à l’admin ForgeRôle de nommer un autre ORGA+ avant de supprimer votre compte', nom_gn;
  end if;
  -- C'est la base qui efface, comme le ménage de nuit : au nom de la personne, les règles de validation des fiches
  -- et des inscriptions, et le journal, refusaient l'effacement d'un compte d'orga
  perform set_config('forge.compte_supprime', moi::text, true);
  -- le profil part avant les inscriptions : l'avis aux orgas (prevenir_depart) garde ainsi le nom
  perform set_config('forge.compte_supprime_nom', coalesce((select trim(coalesce(prenom, '') || ' ' || coalesce(nom, '')) from public.profiles where id = moi), ''), true);
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  delete from auth.users where id = moi;
  perform set_config('forge.compte_supprime', '', true);
  perform set_config('forge.compte_supprime_nom', '', true);
end;
$$;
revoke execute on function public.supprimer_mon_compte() from public, anon;
grant execute on function public.supprimer_mon_compte() to authenticated;

-- Désactivation d'un GN par un ORGA+ (réversible par le super admin seulement)
create or replace function public.desactiver_gn(g uuid, oui boolean default true)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if oui and not public.is_mjplus(g) then
    raise exception 'Réservé aux ORGA+ de ce GN';
  end if;
  if not oui and not public.is_super_admin() then
    raise exception 'Seul l’admin ForgeRôle réactive un GN';
  end if;
  -- pendant la bêta, les GN fictifs (identifiants fixes de donnees-test) restent en place
  if oui and g::text like 'b0000000-0000-4000-8000-%' and public.beta_active() and not public.is_super_admin() then
    raise exception 'Les GN fictifs restent ouverts pendant la bêta';
  end if;
  perform set_config('forge.desactivation', 'ok', true);
  update public.gns set desactive_le = case when oui then now() end, desactive_par = case when oui then auth.uid() end where id = g;
  perform set_config('forge.desactivation', '', true);
end;
$$;
revoke execute on function public.desactiver_gn(uuid, boolean) from public, anon;
grant execute on function public.desactiver_gn(uuid, boolean) to authenticated;

-- ---------- GN terminés ----------
-- Un GN archivé (terminé) est en lecture seule pour tous, sauf ses ORGA+ et le super admin
create or replace function public.gn_clos(g uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.gns where id = g and statut = 'archive');
$$;

create or replace function public.bloquer_si_clos()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  g uuid := case when tg_op = 'DELETE' then old.gn_id else new.gn_id end;
begin
  -- suppressions en cascade (compte ou GN supprimé) : on laisse faire
  if pg_trigger_depth() > 1 or auth.uid() is null then
    return case when tg_op = 'DELETE' then old else new end;
  end if;
  if public.gn_clos(g) and not public.is_mjplus(g) then
    raise exception 'Ce GN est terminé : il est en lecture seule.';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['participations', 'personnages', 'bg_fichiers', 'secrets_mj', 'referents', 'annonces', 'documents',
                           'mj_fichiers', 'competences', 'archetypes', 'taches', 'taches_faites', 'equipe', 'fiches_pnj'] loop
    execute format('drop trigger if exists lecture_seule on public.%I', t);
    execute format('create trigger lecture_seule before insert or update or delete on public.%I for each row execute function public.bloquer_si_clos()', t);
  end loop;
end $$;

-- Clôture d'un GN par un ORGA+ : il passe en « terminé » (archivé). Seul le super admin le rouvre.
create or replace function public.cloturer_gn(g uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_mjplus(g) then
    raise exception 'Réservé aux ORGA+ de ce GN';
  end if;
  perform set_config('forge.cloture', 'ok', true);
  update public.gns set statut = 'archive' where id = g;
  perform set_config('forge.cloture', '', true);
end;
$$;
revoke execute on function public.cloturer_gn(uuid) from public, anon;
grant execute on function public.cloturer_gn(uuid) to authenticated;

-- ---------- Nettoyage RGPD ----------
-- Les infos de santé, le régime et les contacts d'urgence ne servent qu'à la sécurité pendant les jeux.
-- On les efface 3 mois après la fin du dernier GN de la personne, sauf si elle est inscrite
-- à un GN pas encore terminé (ou terminé depuis moins de 3 mois), ou si elle les a saisis il y a moins de 3 mois.
create or replace function public.nettoyage_rgpd()
returns int
language plpgsql security definer set search_path = public
as $$
declare
  n int;
begin
  if auth.uid() is not null and not public.is_super_admin() then
    raise exception 'Réservé à l’admin ForgeRôle';
  end if;
  update public.coordonnees c set sante = null, regime = null, urgence_nom = null, urgence_telephone = null
  where (c.sante is not null or c.regime is not null or c.urgence_nom is not null or c.urgence_telephone is not null)
    and c.updated_at < now() - interval '3 months'
    and not exists (
      select 1 from public.participations p join public.gns g on g.id = p.gn_id
      where p.user_id = c.id
        -- un GN désactivé depuis 3 mois ne justifie plus de garder ces infos
        and (g.desactive_le is null or g.desactive_le >= now() - interval '3 months')
        and g.statut <> 'archive' and (coalesce(g.date_fin, g.date_debut) is null or coalesce(g.date_fin, g.date_debut) >= current_date - interval '3 months')
    )
    and not exists (
      select 1 from public.participations p join public.gns g on g.id = p.gn_id
      where p.user_id = c.id and g.statut = 'archive' and coalesce(g.date_fin, g.date_debut, current_date) >= current_date - interval '3 months'
    );
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.nettoyage_rgpd() from public, anon;
grant execute on function public.nettoyage_rgpd() to authenticated;
-- À lancer automatiquement chaque nuit (Supabase : Database > Extensions > pg_cron, puis) :
--   select cron.schedule('entretien-forge', '0 3 * * *', 'select public.entretien_quotidien()');
--   (entretien_quotidien lance nettoyage_rgpd et nettoyage_comptes_inactifs)

-- ---------- Comptes inactifs : relances puis suppression après 2 ans sans connexion ----------
-- E-mails à envoyer : remplis par la base, envoyés par une fonction serveur (branchée au passage en mode réel)
create table if not exists public.courriels (
  id bigint generated always as identity primary key,
  user_id uuid,
  destinataire text not null,
  sujet text not null,
  corps text not null,
  motif text,
  created_at timestamptz not null default now(),
  envoye_le timestamptz
);
create index if not exists courriels_a_envoyer on public.courriels(created_at) where envoye_le is null;
alter table public.courriels enable row level security;
drop policy if exists "courriels: lecture super admin" on public.courriels;
create policy "courriels: lecture super admin" on public.courriels for select using (public.is_super_admin());

create table if not exists public.relances_inactivite (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  relance1_le timestamptz not null,
  relance2_le timestamptz,
  suppression_prevue date not null
);
alter table public.relances_inactivite enable row level security;
drop policy if exists "relances: lecture" on public.relances_inactivite;
create policy "relances: lecture" on public.relances_inactivite for select using (user_id = auth.uid() or public.is_super_admin());

-- Un compte est protégé s'il est super admin ou inscrit à un GN en cours ou à venir
create or replace function public.compte_protege(u uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles where id = u and super_admin)
    or exists (
      select 1 from public.participations p join public.gns g on g.id = p.gn_id
      where p.user_id = u and g.statut <> 'archive' and g.desactive_le is null
        and coalesce(g.date_fin, g.date_debut, 'infinity'::date) >= current_date
    );
$$;

create or replace function public.nettoyage_comptes_inactifs()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  r record;
  n_relances int := 0;
  n_suppr int := 0;
  quand date;
begin
  if auth.uid() is not null and not public.is_super_admin() then
    raise exception 'Réservé à l’admin ForgeRôle';
  end if;
  -- la personne s'est reconnectée (ou s'est inscrite à un GN) : on oublie la relance
  delete from public.relances_inactivite ri using auth.users u
    where u.id = ri.user_id and (coalesce(u.last_sign_in_at, u.created_at) > ri.relance1_le or public.compte_protege(ri.user_id));

  -- 1re relance un mois avant les 2 ans sans connexion
  for r in
    select u.id, u.email::text as email, coalesce(u.last_sign_in_at, u.created_at) as activite
    from auth.users u
    where coalesce(u.last_sign_in_at, u.created_at) < now() - interval '2 years' + interval '30 days'
      and not exists (select 1 from public.relances_inactivite ri where ri.user_id = u.id)
      and exists (select 1 from public.profiles p where p.id = u.id)
      and not public.compte_protege(u.id)
  loop
    quand := greatest((r.activite + interval '2 years')::date, current_date + 30);
    insert into public.relances_inactivite (user_id, relance1_le, suppression_prevue) values (r.id, now(), quand);
    perform public.ajouter_courriel(r.id, r.email,
      'Votre compte ForgeRôle sera supprimé le ' || to_char(quand, 'DD/MM/YYYY'),
      'Bonjour,' || chr(10) || chr(10) || 'Vous ne vous êtes pas connecté(e) à ForgeRôle depuis près de 2 ans. Pour protéger vos données, votre compte et les informations qui y sont liées seront supprimés le '
      || to_char(quand, 'DD/MM/YYYY') || '.' || chr(10) || chr(10) || 'Pour garder votre compte, il suffit de vous connecter une fois avant cette date.' || chr(10) || chr(10) || 'L''équipe de ForgeRôle',
      'inactivite_1', 'connexion.html', 'Me connecter');
    n_relances := n_relances + 1;
  end loop;

  -- 2e relance 7 jours avant la suppression
  for r in
    select ri.user_id, u.email::text as email, ri.suppression_prevue from public.relances_inactivite ri join auth.users u on u.id = ri.user_id
    where ri.relance2_le is null and ri.suppression_prevue <= current_date + 7
  loop
    update public.relances_inactivite set relance2_le = now() where user_id = r.user_id;
    perform public.ajouter_courriel(r.user_id, r.email,
      'Dernier rappel : votre compte ForgeRôle sera supprimé le ' || to_char(r.suppression_prevue, 'DD/MM/YYYY'),
      'Bonjour,' || chr(10) || chr(10) || 'Sans connexion de votre part, votre compte ForgeRôle sera supprimé le ' || to_char(r.suppression_prevue, 'DD/MM/YYYY')
      || '. Connectez-vous une fois pour le garder.' || chr(10) || chr(10) || 'L''équipe de ForgeRôle',
      'inactivite_2', 'connexion.html', 'Me connecter');
    n_relances := n_relances + 1;
  end loop;

  -- suppression : date passée, et les deux relances envoyées
  for r in
    select ri.user_id from public.relances_inactivite ri
    where ri.suppression_prevue <= current_date and ri.relance2_le is not null and ri.relance2_le <= now() - interval '6 days'
  loop
    delete from auth.users where id = r.user_id;
    n_suppr := n_suppr + 1;
  end loop;

  -- les e-mails envoyés ne sont pas gardés au-delà de 3 mois
  delete from public.courriels where envoye_le < now() - interval '3 months';
  -- relance pas encore partie mais devenue inutile (compte supprimé ou personne revenue)
  delete from public.courriels c where c.envoye_le is null and c.motif like 'inactivite%'
    and not exists (select 1 from public.relances_inactivite ri where ri.user_id = c.user_id);
  return jsonb_build_object('relances', n_relances, 'suppressions', n_suppr);
end;
$$;
revoke execute on function public.nettoyage_comptes_inactifs() from public, anon;
grant execute on function public.nettoyage_comptes_inactifs() to authenticated;

-- Tâche de nuit : tout l'entretien RGPD en un appel
-- Une étape de l'entretien : si elle échoue, les autres passent quand même et l'erreur est dans le bilan
create or replace function public.etape_entretien(etape text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  r jsonb;
begin
  execute format('select to_jsonb(public.%I())', etape) into r;
  return r;
exception when others then
  raise warning 'Entretien, étape % : %', etape, sqlerrm;
  return jsonb_build_object('erreur', sqlerrm);
end;
$$;
revoke execute on function public.etape_entretien(text) from public, anon, authenticated;

create or replace function public.entretien_quotidien()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  comptes jsonb;
begin
  if auth.uid() is not null and not public.is_super_admin() then
    raise exception 'Réservé à l’admin ForgeRôle';
  end if;
  -- demandes de contact et journal des orgas : pas gardés plus longtemps qu'utile
  delete from public.demandes where updated_at < now() - interval '2 years';
  delete from public.journal where created_at < now() - interval '1 year';
  comptes := public.etape_entretien('nettoyage_comptes_inactifs');
  if comptes ? 'erreur' then
    comptes := jsonb_build_object('comptes_inactifs', comptes);
  end if;
  return comptes || jsonb_build_object(
    'profils_nettoyes', public.etape_entretien('nettoyage_rgpd'),
    'rappels_taches', public.etape_entretien('rappels_echeances'),
    'alerte_stockage', public.etape_entretien('alerte_stockage'),
    'signalements_effaces', public.etape_entretien('nettoyage_signalements'),    -- lot N
    'invitations_effacees', public.etape_entretien('nettoyage_invitations'),     -- lot O
    'documents_effaces', public.etape_entretien('nettoyage_documents_recus'),    -- lot W
    'reponses_effacees', public.etape_entretien('nettoyage_formulaires'),        -- formulaires
    'solidaires_oublies', public.etape_entretien('nettoyage_solidaire'),         -- PAF solidaire
    'rappels_abonnements', public.etape_entretien('rappels_abonnements'),        -- 30 jours avant la fin
    'beta', public.etape_entretien('nettoyage_beta'));                           -- version de test seulement
end;
$$;
revoke execute on function public.entretien_quotidien() from public, anon;
grant execute on function public.entretien_quotidien() to authenticated;

-- ---------- Journal des actions des orgas (rempli automatiquement) ----------
create table if not exists public.journal (
  id bigint generated always as identity primary key,
  gn_id uuid references public.gns(id) on delete cascade,
  auteur uuid references public.profiles(id) on delete set null,
  table_nom text not null,
  operation text not null,
  cible uuid,
  champs text[],
  created_at timestamptz not null default now()
);
create index if not exists journal_gn on public.journal(gn_id, created_at desc);
alter table public.journal enable row level security;
drop policy if exists "journal: lecture ORGA+" on public.journal;
create policy "journal: lecture ORGA+" on public.journal for select using (public.is_mjplus(gn_id));

create or replace function public.journaliser()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  r_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  r_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  r jsonb := coalesce(r_new, r_old);
  g uuid;
  modifies text[];
begin
  if auth.uid() is null then
    return null;
  end if;
  g := case when tg_table_name = 'gns' then (r ->> 'id')::uuid else (r ->> 'gn_id')::uuid end;
  if g is null or not exists (select 1 from public.gns where id = g) then
    return null;  -- GN supprimé : ses données partent avec lui
  end if;
  if not public.is_super_admin() and coalesce(public.role_dans(g), '') not in ('mj', 'mjplus')
     and not (tg_table_name = 'gns' and current_setting('forge.desactivation', true) = 'ok') then
    return null;
  end if;
  if tg_op = 'UPDATE' then
    select array_agg(k order by k) into modifies from jsonb_object_keys(r_new) k
      where k not in ('updated_at') and r_new -> k is distinct from r_old -> k;
    if modifies is null then
      return null;
    end if;
  end if;
  insert into public.journal (gn_id, auteur, table_nom, operation, cible, champs)
    values (g, auth.uid(), tg_table_name, tg_op,
            coalesce(r ->> 'joueur_id', r ->> 'user_id')::uuid, modifies);
  return null;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['participations', 'personnages', 'bg_fichiers', 'secrets_mj', 'referents', 'annonces',
                           'documents', 'mj_fichiers', 'competences', 'archetypes', 'taches', 'equipe', 'gns', 'fiches_pnj'] loop
    execute format('drop trigger if exists journal on public.%I', t);
    execute format('create trigger journal after insert or update or delete on public.%I for each row execute function public.journaliser()', t);
  end loop;
end $$;

revoke execute on function public.supprimer_compte(uuid) from public, anon;
grant execute on function public.supprimer_compte(uuid) to authenticated;

-- Copie les règles d'un GN vers un autre : budget de points, archétypes,
-- compétences (avec leurs prérequis), tâches des joueurs (sans les échéances), dotations de matériel
-- et formulaires (en brouillon, sans réponses)
create or replace function public.copier_regles(source uuid, cible uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  a record; c record;
  arch jsonb := '{}';
  comp jsonb := '{}';
  nouvel uuid;
begin
  if not public.is_super_admin() then
    raise exception 'Réservé à l’admin ForgeRôle';
  end if;
  if source = cible then
    raise exception 'Le GN source et le GN cible sont identiques';
  end if;
  update public.gns set points_competences = s.points_competences, champs_fiche = s.champs_fiche,
      champs_pnj = s.champs_pnj, champs_retour = s.champs_retour
    from (select points_competences, champs_fiche, champs_pnj, champs_retour from public.gns where id = source) s where id = cible;
  for a in select * from public.archetypes where gn_id = source loop
    insert into public.archetypes (gn_id, nom, description) values (cible, a.nom, a.description)
      on conflict (gn_id, nom) do update set description = excluded.description
      returning id into nouvel;
    arch := arch || jsonb_build_object(a.id::text, nouvel);
  end loop;
  for c in select * from public.competences where gn_id = source loop
    insert into public.competences (gn_id, nom, description, effet, cout, archetype_id)
      values (cible, c.nom, c.description, c.effet, c.cout, (arch ->> c.archetype_id::text)::uuid)
      returning id into nouvel;
    comp := comp || jsonb_build_object(c.id::text, nouvel);
  end loop;
  update public.competences n set prerequis_id = (comp ->> o.prerequis_id::text)::uuid
    from public.competences o
    where o.gn_id = source and o.prerequis_id is not null and n.id = (comp ->> o.id::text)::uuid;
  insert into public.taches (gn_id, titre, description, verification, ordre)
    select cible, titre, description, verification, ordre from public.taches where gn_id = source and cible_groupes is null;
  -- dotations de matériel (lot U) : pour tous, par archétype et par compétence (ni les spéciales, ni celles des groupes, qui ne sont pas copiés)
  insert into public.dotations (gn_id, source, pour, competence_id, archetype_id, objet, quantite, note)
    select cible, d.source, d.pour, (comp ->> d.competence_id::text)::uuid, (arch ->> d.archetype_id::text)::uuid, d.objet, d.quantite, d.note
    from public.dotations d
    where d.gn_id = copier_regles.source and d.source not in ('special', 'groupe')
      and (d.competence_id is null or comp ? d.competence_id::text)
      and (d.archetype_id is null or arch ? d.archetype_id::text);
  -- formulaires : les questions seulement, en brouillon (ni les réponses, ni ceux réservés à des groupes)
  insert into public.formulaires (gn_id, titre, intro, pour, anonyme, questions)
    select cible, f.titre, f.intro, f.pour, f.anonyme, f.questions from public.formulaires f
    where f.gn_id = copier_regles.source and f.cible_groupes is null order by f.created_at;
end;
$$;

-- Reprise de son perso vivant du GN précédent dans le GN courant (suite) :
-- l'âge avance des années écoulées en jeu, l'archétype est retrouvé par son nom,
-- les compétences sont à choisir à nouveau (les règles peuvent avoir changé).
create or replace function public.importer_perso(g uuid)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  suite public.gns;
  ancien public.personnages;
  arch uuid;
  nouvel uuid;
begin
  select * into suite from public.gns where id = g;
  if suite.suite_de is null then
    raise exception 'Ce GN ne fait suite à aucun autre GN';
  end if;
  select * into ancien from public.personnages where gn_id = suite.suite_de and joueur_id = auth.uid();
  if ancien.id is null then
    raise exception 'Vous n''aviez pas de personnage dans le GN précédent';
  end if;
  if not ancien.vivant then
    raise exception 'Ce personnage est mort : il ne peut pas être repris';
  end if;
  if exists (select 1 from public.personnages where gn_id = g and joueur_id = auth.uid()) then
    raise exception 'Vous avez déjà un personnage dans ce GN';
  end if;
  select a.id into arch from public.archetypes a
    join public.archetypes o on o.id = ancien.archetype_id and lower(o.nom) = lower(a.nom)
    where a.gn_id = g;
  perform set_config('forge.import', auth.uid()::text, true);
  insert into public.personnages (gn_id, joueur_id, nom, champs, sexe, age, archetype_id, importe_de, statut, competences)
    values (g, auth.uid(), ancien.nom, ancien.champs, ancien.sexe,
            case when ancien.age is null then null else ancien.age + suite.annees_ecoulees end,
            arch, ancien.id, 'brouillon', '[]'::jsonb)
    returning id into nouvel;
  perform set_config('forge.import', '', true);
  return nouvel;
end;
$$;
revoke execute on function public.importer_perso(uuid) from public, anon;
grant execute on function public.importer_perso(uuid) to authenticated;

revoke execute on function public.copier_regles(uuid, uuid) from public, anon;
grant execute on function public.copier_regles(uuid, uuid) to authenticated;

-- ---------- Premier GN : Chronophages (seulement sur une base toute neuve) ----------
-- Une base qui a déjà un compte ou un GN n'est plus neuve : un GN supprimé ne revient jamais.
do $$
declare g uuid; guide uuid; genea uuid;
begin
  if exists (select 1 from public.gns) or exists (select 1 from public.profiles) then
    return;
  end if;
  insert into public.gns (slug, nom, sous_titre, statut, presentation)
  values ('chronophages', 'Chronophages', 'GN SF temporelle et post-apo', 'publie',
          'Présentez ici votre GN : l''univers, l''ambiance, ce qui attend les joueurs.')
  returning id into g;
  insert into public.archetypes (gn_id, nom, description) values
    (g, 'Guide', 'Capte des fragments du passé ou du futur. Chaque vision coûte des années de vie.')
    returning id into guide;
  insert into public.archetypes (gn_id, nom, description) values
    (g, 'Généalogue', 'Reconstitue les lignées pour savoir de quels ancêtres dépend l''existence de chacun.')
    returning id into genea;
  insert into public.competences (gn_id, nom, cout, archetype_id, description, effet) values
    (g, 'Survie en milieu instable', 1, null, 'Sait se déplacer dans les bulles temporelles sans perdre pied.', 'Peut traverser une bulle instable en annonçant « Ancré » sans subir de désorientation.'),
    (g, 'Fouille d''anomalie', 1, null, 'Repère ce qui n''est pas à sa place dans une époque.', 'Peut fouiller une anomalie (1 minute de RP) et recevoir la carte indice associée.'),
    (g, 'Premiers secours', 2, null, 'Connaît les gestes qui maintiennent quelqu''un en vie.', 'Stabilise un personnage à terre en 1 minute de RP : il ne bascule pas dans le Chaos tant qu''on le soigne.'),
    (g, 'Combat rapproché', 2, null, 'Entraîné au combat au corps à corps.', 'Peut utiliser les armes de mêlée longues et bloquer avec un bouclier.'),
    (g, 'Mémoire tenace', 2, null, 'Ses souvenirs résistent au temps qui se défait.', 'Lors d''une instance de récupération de son fantôme, l''équipe gagne 2 minutes de recherche.'),
    (g, 'Regard fixe', 3, null, 'Sait soutenir le regard des Chronophages.', 'Une fois par instance, en fixant un Chronophage dans les yeux et en annonçant « Figé », l''immobilise 10 secondes.'),
    (g, 'Vision du passé', 3, guide, 'Perçoit l''histoire d''un objet, d''un lieu ou d''une anomalie.', 'Une fois par jour, touche une cible et demande à un orga une vision de son passé. Coûte des années de vie (coût inconnu du joueur).'),
    (g, 'Écho du futur', 4, guide, 'Entrevoit un fragment de ce qui va arriver.', 'Une fois par GN, reçoit d''un orga un fragment de futur. Coûte beaucoup d''années de vie.'),
    (g, 'Lecture de lignée', 3, genea, 'Sait croiser les indices généalogiques.', 'En réunissant les 3 cartes d''un trio (joueur, ascendant, position), peut placer un ascendant dans l''arbre d''un PJ.'),
    (g, 'Ancrage de lignée', 4, genea, 'Peut sceller une lignée complète sur la fresque.', 'Une fois un arbre complété, le reporte sur la fresque : ses ascendants primordiaux sont protégés. Coûte des années de vie.');
  update public.competences c set prerequis_id = p.id from public.competences p
    where c.gn_id = g and p.gn_id = g
      and (c.nom, p.nom) in (('Mémoire tenace', 'Premiers secours'), ('Écho du futur', 'Vision du passé'), ('Ancrage de lignée', 'Lecture de lignée'));
  insert into public.taches (gn_id, ordre, titre, verification, description) values
    (g, 1, 'Compléter mon profil', 'profil_complet', 'Nom, téléphone, contact d''urgence…'),
    (g, 2, 'Faire valider mon inscription', 'inscription_validee', 'Un MJ+ vérifie vos informations.'),
    (g, 3, 'Créer ma fiche et l''envoyer aux MJ', 'fiche_envoyee', 'Choisissez vos compétences puis cliquez sur « Envoyer aux MJ ».'),
    (g, 4, 'Obtenir la validation de ma fiche', 'fiche_validee', 'Votre MJ référent puis un MJ+ valident la fiche.'),
    (g, 5, 'Recevoir mon BG', 'bg_recu', 'Les MJ le déposent dans « Mon BG ».');
end $$;

-- =====================================================================
--  Réglages de ForgeRôle (une seule ligne) : lien de dons…
-- =====================================================================
create table if not exists public.forge_reglages (
  id int primary key default 1 check (id = 1),
  don_url text check (don_url ~ '^https?://'),
  don_texte text,
  updated_at timestamptz not null default now()
);
insert into public.forge_reglages (id) values (1) on conflict (id) do nothing;
alter table public.forge_reglages enable row level security;
drop policy if exists "reglages: lecture" on public.forge_reglages;
create policy "reglages: lecture" on public.forge_reglages for select using (true);
drop policy if exists "reglages: super admin" on public.forge_reglages;
create policy "reglages: super admin" on public.forge_reglages for update using (public.is_super_admin());

-- =====================================================================
--  Demandes de contact (créer un GN, question, partenariat…) suivies par le super admin
-- =====================================================================
create table if not exists public.demandes (
  id uuid primary key default gen_random_uuid(),
  motif text not null check (motif in ('creer_gn', 'question', 'partenariat', 'technique', 'suggestion', 'autre')),
  nom text not null check (length(nom) between 1 and 120),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  sujet text check (length(sujet) <= 200),
  message text not null check (length(message) between 1 and 5000),
  -- champs propres au motif (nom du GN, asso, dates, nombre de joueurs…)
  details jsonb not null default '{}'::jsonb,
  user_id uuid references public.profiles(id) on delete set null,
  statut text not null default 'nouvelle' check (statut in ('nouvelle', 'en_cours', 'traitee', 'archivee')),
  gn_cree uuid references public.gns(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- question posée aux ORGA+ d'un GN (vide = demande adressée au super admin de ForgeRôle)
alter table public.demandes add column if not exists gn_id uuid references public.gns(id) on delete cascade;
-- lot Q : motif « suggestion » (bouton « Suggérer une amélioration »)
alter table public.demandes drop constraint if exists demandes_motif_check;
alter table public.demandes add constraint demandes_motif_check
  check (motif in ('creer_gn', 'question', 'partenariat', 'technique', 'suggestion', 'autre'));
create index if not exists demandes_statut on public.demandes(statut, created_at desc);
create index if not exists demandes_gn on public.demandes(gn_id, created_at desc);
create index if not exists demandes_user on public.demandes(user_id);
create index if not exists demandes_email on public.demandes(lower(email), created_at desc);
alter table public.demandes enable row level security;
-- Qui traite une demande : le super admin (demandes à ForgeRôle), les ORGA+ et les ORGA chargés des questions (questions d'un GN)
create or replace function public.traite_demande(g uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select case when g is null then public.is_super_admin() else public.a_droit(g, 'questions') end;
$$;
create or replace function public.voit_demande(d uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.demandes x where x.id = d and (x.user_id = auth.uid() or public.traite_demande(x.gn_id)));
$$;
drop policy if exists "demandes: super admin" on public.demandes;
drop policy if exists "demandes: lecture" on public.demandes;
drop policy if exists "demandes: traitement" on public.demandes;
drop policy if exists "demandes: suppression" on public.demandes;
create policy "demandes: lecture" on public.demandes for select using (user_id = auth.uid() or public.traite_demande(gn_id));
create policy "demandes: traitement" on public.demandes for update using (public.traite_demande(gn_id)) with check (public.traite_demande(gn_id));
create policy "demandes: suppression" on public.demandes for delete using (public.traite_demande(gn_id));

-- L'équipe change le suivi (statut, GN créé), jamais la demande elle-même
create or replace function public.protect_demande()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is not null and pg_trigger_depth() = 1 then
    new.id := old.id; new.motif := old.motif; new.nom := old.nom; new.email := old.email;
    new.sujet := old.sujet; new.message := old.message; new.details := old.details;
    new.user_id := old.user_id; new.gn_id := old.gn_id; new.jeton := old.jeton; new.created_at := old.created_at;
  end if;
  return new;
end;
$$;
drop trigger if exists protect_demande on public.demandes;
create trigger protect_demande before update on public.demandes for each row execute function public.protect_demande();

-- Notes internes : à part, pour n'être lues que par l'équipe qui traite la demande
create table if not exists public.demandes_notes (
  demande_id uuid primary key references public.demandes(id) on delete cascade,
  notes text not null default '' check (length(notes) <= 10000),
  updated_at timestamptz not null default now()
);
alter table public.demandes_notes enable row level security;
drop policy if exists "demandes_notes: équipe" on public.demandes_notes;
create policy "demandes_notes: équipe" on public.demandes_notes for all
  using (exists (select 1 from public.demandes x where x.id = demande_id and public.traite_demande(x.gn_id)))
  with check (exists (select 1 from public.demandes x where x.id = demande_id and public.traite_demande(x.gn_id)));
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'demandes' and column_name = 'notes_internes') then
    insert into public.demandes_notes (demande_id, notes)
      select id, left(notes_internes, 10000) from public.demandes where coalesce(notes_internes, '') <> ''
      on conflict (demande_id) do nothing;
    alter table public.demandes drop column notes_internes;
  end if;
end $$;

-- Historique des échanges d'une demande (le message d'origine, puis les réponses)
create table if not exists public.demande_messages (
  id bigint generated always as identity primary key,
  demande_id uuid not null references public.demandes(id) on delete cascade,
  auteur uuid references public.profiles(id) on delete set null,
  de_la_forge boolean not null default true,
  texte text not null check (length(texte) between 1 and 5000),
  -- envoyé par e-mail (rempli quand l'envoi d'e-mails sera branché)
  envoye_le timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists demande_messages_demande on public.demande_messages(demande_id, created_at);
alter table public.demande_messages enable row level security;
drop policy if exists "demande_messages: super admin" on public.demande_messages;
drop policy if exists "demande_messages: lecture" on public.demande_messages;
drop policy if exists "demande_messages: écriture" on public.demande_messages;
create policy "demande_messages: lecture" on public.demande_messages for select using (public.voit_demande(demande_id));
-- l'équipe répond « de la part de ForgeRôle / des orgas » ; le demandeur répond en son nom
create policy "demande_messages: écriture" on public.demande_messages for insert with check (
  auteur = auth.uid() and exists (
    select 1 from public.demandes x where x.id = demande_id
      and ((de_la_forge and public.traite_demande(x.gn_id)) or (not de_la_forge and x.user_id = auth.uid()))
  )
);

-- Limite : 20 messages par jour et par demande pour la personne qui l'a envoyée (chacun part aussi par e-mail à l'équipe)
create or replace function public.limiter_messages_demande()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is not null and not new.de_la_forge
     and (select count(*) from public.demande_messages m where m.demande_id = new.demande_id and not m.de_la_forge
          and m.created_at > now() - interval '1 day') >= 20 then
    raise exception 'Vous avez envoyé beaucoup de messages aujourd''hui : attendez la réponse.';
  end if;
  if auth.uid() is not null then
    new.created_at := now();
    new.envoye_le := null;
  end if;
  return new;
end;
$$;
drop trigger if exists limiter_messages_demande on public.demande_messages;
create trigger limiter_messages_demande before insert on public.demande_messages for each row execute function public.limiter_messages_demande();

-- Une réponse fait avancer le statut : l'équipe répond → en cours ; le demandeur relance → nouvelle
create or replace function public.suivi_demande()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.de_la_forge then
    update public.demandes set statut = 'en_cours', updated_at = now() where id = new.demande_id and statut = 'nouvelle';
  else
    update public.demandes set statut = 'nouvelle', updated_at = now() where id = new.demande_id;
  end if;
  return null;
end;
$$;
drop trigger if exists suivi_demande on public.demande_messages;
create trigger suivi_demande after insert on public.demande_messages for each row execute function public.suivi_demande();

-- Envoi d'une demande par un visiteur (connecté ou non), avec un garde-fou anti-spam :
-- 3 demandes par e-mail et par jour, 30 demandes par heure pour tout le site
drop function if exists public.envoyer_demande(text, text, text, text, text, jsonb);
create or replace function public.envoyer_demande(motif text, nom text, email text, sujet text, message text, details jsonb default '{}'::jsonb, gn uuid default null)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  nouvel uuid;
begin
  -- personne connectée : la demande porte toujours l'adresse et le nom de son compte
  if auth.uid() is not null then
    email := coalesce(public.email_de(auth.uid()), envoyer_demande.email);
    nom := coalesce((select nullif(trim(concat_ws(' ', p.prenom, p.nom)), '') from public.profiles p where p.id = auth.uid()), envoyer_demande.nom);
  end if;
  -- question aux orgas d'un GN : réservée à ses membres connectés, 10 par jour
  if gn is not null then
    if auth.uid() is null or not public.is_membre(gn) then
      raise exception 'Seuls les participants de ce GN peuvent poser une question à ses orgas';
    end if;
    if public.gn_clos(gn) then
      raise exception 'Ce GN est terminé : il est en lecture seule.';
    end if;
    if (select count(*) from public.demandes d where d.user_id = auth.uid() and d.gn_id = gn and d.created_at > now() - interval '1 day') >= 10 then
      raise exception 'Vous avez déjà posé beaucoup de questions aujourd''hui : les orgas vont vous répondre.';
    end if;
    insert into public.demandes (motif, nom, email, sujet, message, details, user_id, gn_id)
      values ('question', trim(nom), lower(trim(email)), nullif(trim(coalesce(sujet, '')), ''), trim(message), '{}'::jsonb, auth.uid(), gn)
      returning id into nouvel;
    return nouvel;
  end if;
  -- visiteur sans compte : seulement par la fonction serveur forge-contact, qui vérifie la case anti-robots
  -- (21/12, choix de Ferdi : sinon un robot pouvait remplir le formulaire en boucle et épuiser les e-mails du jour)
  if auth.uid() is null and coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    raise exception 'Envoyez votre demande depuis le formulaire de contact de ForgeRôle';
  end if;
  -- les suggestions ont leur propre plafond (5 par jour), à part des autres demandes (3 par jour)
  if motif = 'suggestion' then
    if (select count(*) from public.demandes d where lower(d.email) = lower(trim(envoyer_demande.email)) and d.motif = 'suggestion' and d.created_at > now() - interval '1 day') >= 5 then
      raise exception 'Merci pour toutes ces idées ! Vous avez atteint 5 suggestions aujourd''hui : gardez les suivantes pour demain.';
    end if;
  elsif (select count(*) from public.demandes d where lower(d.email) = lower(trim(envoyer_demande.email)) and d.motif <> 'suggestion' and d.created_at > now() - interval '1 day') >= 3 then
    raise exception 'Vous avez déjà envoyé plusieurs demandes aujourd''hui : nous vous répondrons très vite.';
  end if;
  if (select count(*) from public.demandes d where d.created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Trop de demandes en ce moment : réessayez dans une heure.';
  end if;
  if jsonb_typeof(coalesce(details, '{}'::jsonb)) <> 'object' or length(details::text) > 4000 then
    raise exception 'Demande invalide';
  end if;
  insert into public.demandes (motif, nom, email, sujet, message, details, user_id)
    values (motif, trim(nom), lower(trim(email)), nullif(trim(coalesce(sujet, '')), ''), trim(message), coalesce(details, '{}'::jsonb), auth.uid())
    returning id into nouvel;
  return nouvel;
end;
$$;
revoke execute on function public.envoyer_demande(text, text, text, text, text, jsonb, uuid) from public;
grant execute on function public.envoyer_demande(text, text, text, text, text, jsonb, uuid) to anon, authenticated;

-- =====================================================================
--  Mise en ligne réelle : e-mails automatiques, suivi des demandes sans compte,
--  purge des fichiers, tâches planifiées
-- =====================================================================

-- ---------- Réglages publics de ForgeRôle (pages légales, e-mails) ----------
alter table public.forge_reglages add column if not exists site_url text check (site_url ~ '^https?://');
alter table public.forge_reglages add column if not exists email_expediteur text check (email_expediteur ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$');
alter table public.forge_reglages add column if not exists nom_expediteur text;
alter table public.forge_reglages add column if not exists asso_nom text;
alter table public.forge_reglages add column if not exists asso_adresse text;
alter table public.forge_reglages add column if not exists asso_rna text;
alter table public.forge_reglages add column if not exists asso_email text check (asso_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$');
alter table public.forge_reglages add column if not exists directeur_publication text;
alter table public.forge_reglages add column if not exists asso_telephone text;
-- tant que l'association n'existe pas : personne responsable des données, nommée dans la page Confidentialité
alter table public.forge_reglages add column if not exists responsable_donnees text;

-- ---------- Secrets internes (jamais lisibles depuis le site) ----------
create table if not exists public.forge_secrets (
  cle text primary key,
  valeur text not null
);
alter table public.forge_secrets enable row level security;
revoke all on public.forge_secrets from anon, authenticated;
-- jeton partagé entre la base et la fonction serveur qui envoie les e-mails
insert into public.forge_secrets (cle, valeur)
  values ('jeton_service', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
  on conflict (cle) do nothing;

-- ---------- File d'e-mails ----------
alter table public.courriels add column if not exists lien text;      -- adresse relative au site (ex. espace.html#mes-demandes/…)
alter table public.courriels add column if not exists bouton text;    -- texte du bouton qui mène au lien
alter table public.courriels add column if not exists essais int not null default 0;
alter table public.courriels add column if not exists reserve_le timestamptz;
alter table public.courriels add column if not exists erreur text;
alter table public.courriels add column if not exists gn_id uuid;    -- GN concerné (vide = ForgeRôle), pour les statistiques
-- 0 : e-mails du service (inscription, réponses…) ; 1 : lettres d'infos, envoyées après les autres
alter table public.courriels add column if not exists priorite int not null default 0;
-- Plafond d'e-mails envoyés en 24 heures (offre gratuite de Brevo : 300 par jour) ;
-- au-delà, les e-mails attendent dans la file et partent le lendemain
alter table public.forge_reglages add column if not exists courriels_par_jour int not null default 280 check (courriels_par_jour between 1 and 100000);

-- Ajoute un e-mail à la file (envoyé dans la minute par la fonction serveur forge-envoi)
-- « gn » : GN concerné, à donner seulement si le lien n'y mène pas (sinon courriel_gn le retrouve)
drop function if exists public.ajouter_courriel(uuid, text, text, text, text, text, text);
create or replace function public.ajouter_courriel(u uuid, dest text, sujet text, corps text, motif text, lien text default null, bouton text default null, gn uuid default null)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  -- adresses en .invalid : comptes fictifs du site de test, on n'écrit jamais à personne
  if dest is null or dest !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or lower(dest) like '%.invalid' then
    return;
  end if;
  -- bêta : on n'écrit qu'aux personnes qui ont un compte sur la version de test
  if not public.beta_adresse_ok(dest) then
    return;
  end if;
  insert into public.courriels (user_id, destinataire, sujet, corps, motif, lien, bouton, gn_id)
    values (u, lower(dest), left(sujet, 200), corps, motif, lien, bouton, gn);
end;
$$;
revoke execute on function public.ajouter_courriel(uuid, text, text, text, text, text, text, uuid) from public, anon, authenticated;

-- Appelle une fonction serveur Supabase (Edge Function) sans attendre la réponse.
-- Ne fait rien tant que l'adresse du projet n'est pas connue ou que pg_net n'est pas activé.
create or replace function public.appeler_fonction(nom text, corps jsonb default '{}'::jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  u text := (select valeur from public.forge_secrets where cle = 'url_projet');
  j text := (select valeur from public.forge_secrets where cle = 'jeton_service');
begin
  if u is null or j is null or not exists (select 1 from pg_extension where extname = 'pg_net') then
    return;
  end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3)'
    using u || '/functions/v1/' || nom, corps, jsonb_build_object('Content-Type', 'application/json', 'x-forge-jeton', j);
exception when others then
  raise notice 'Appel de % impossible : %', nom, sqlerrm;
end;
$$;
revoke execute on function public.appeler_fonction(text, jsonb) from public, anon, authenticated;

create or replace function public.courriel_ajoute()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform public.appeler_fonction('forge-envoi');
  return null;
end;
$$;
drop trigger if exists courriel_ajoute on public.courriels;
create trigger courriel_ajoute after insert on public.courriels for each statement execute function public.courriel_ajoute();

-- La fonction serveur réserve les e-mails à envoyer (sans doublon si deux envois se croisent),
-- sans dépasser le plafond sur 24 heures ; les e-mails du service passent avant les lettres d'infos
create or replace function public.reserver_courriels(n int default 50)
returns setof public.courriels
language plpgsql security definer set search_path = public
as $$
declare
  reste int;
begin
  perform pg_advisory_xact_lock(hashtext('forge-courriels'));
  reste := coalesce((select courriels_par_jour from public.forge_reglages where id = 1), 280)
    - (select count(*) from public.courriels
       where envoye_le > now() - interval '24 hours'
          or (envoye_le is null and reserve_le > now() - interval '10 minutes'));
  if reste <= 0 then
    return;
  end if;
  return query
  update public.courriels set essais = essais + 1, reserve_le = now()
  where id in (
    select id from public.courriels
    where envoye_le is null and essais < 5 and (reserve_le is null or reserve_le < now() - interval '10 minutes')
    order by priorite, created_at limit least(n, reste) for update skip locked
  )
  returning *;
end;
$$;
revoke execute on function public.reserver_courriels(int) from public, anon, authenticated;

-- ---------- Adresses utiles ----------
create or replace function public.email_de(u uuid)
returns text
language sql stable security definer set search_path = public
as $$ select email::text from auth.users where id = u; $$;
revoke execute on function public.email_de(uuid) from public, anon, authenticated;

create or replace function public.lien_gn(g uuid, vue text)
returns text
language sql stable security definer set search_path = public
as $$ select 'espace.html?gn=' || slug || '#' || vue from public.gns where id = g; $$;

-- ---------- Demandes : suivi sans compte, avec un lien secret ----------
alter table public.demandes add column if not exists jeton uuid not null default gen_random_uuid();
create unique index if not exists demandes_jeton on public.demandes(jeton);

create or replace function public.demande_par_jeton(j uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('sujet', d.sujet, 'motif', d.motif, 'nom', d.nom, 'message', d.message, 'statut', d.statut,
    'created_at', d.created_at, 'compte', d.user_id is not null,
    'messages', coalesce((select jsonb_agg(jsonb_build_object('texte', m.texte, 'de_la_forge', m.de_la_forge, 'created_at', m.created_at) order by m.created_at)
      from public.demande_messages m where m.demande_id = d.id), '[]'::jsonb))
  from public.demandes d where d.jeton = j;
$$;
revoke execute on function public.demande_par_jeton(uuid) from public;
grant execute on function public.demande_par_jeton(uuid) to anon, authenticated;

create or replace function public.repondre_par_jeton(j uuid, texte text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  d public.demandes;
begin
  select * into d from public.demandes where jeton = j;
  if d.id is null then
    raise exception 'Lien de suivi invalide';
  end if;
  if coalesce(trim(texte), '') = '' then
    raise exception 'Écrivez votre message';
  end if;
  if (select count(*) from public.demande_messages m where m.demande_id = d.id and not m.de_la_forge and m.created_at > now() - interval '1 day') >= 10 then
    raise exception 'Vous avez envoyé beaucoup de messages aujourd''hui : attendez notre réponse.';
  end if;
  insert into public.demande_messages (demande_id, auteur, de_la_forge, texte) values (d.id, null, false, trim(texte));
end;
$$;
revoke execute on function public.repondre_par_jeton(uuid, text) from public;
grant execute on function public.repondre_par_jeton(uuid, text) to anon, authenticated;

-- Lien pour suivre une demande : l'espace si la personne a un compte, sinon le lien secret
create or replace function public.lien_demande(d public.demandes, cote_equipe boolean)
returns text
language sql stable security definer set search_path = public
as $$
  select case
    when cote_equipe and d.gn_id is null then 'espace.html#demandes/' || d.id
    when cote_equipe then public.lien_gn(d.gn_id, 'questions-orga/' || d.id)
    when d.user_id is null then 'contact.html?suivi=' || d.jeton
    when d.gn_id is null then 'espace.html#mes-demandes/' || d.id
    else public.lien_gn(d.gn_id, 'questions/' || d.id)
  end;
$$;

-- Prévient l'équipe qui traite la demande (super admin, ou orgas du GN chargés des questions)
create or replace function public.prevenir_equipe(d public.demandes, sujet text, corps text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  r record;
begin
  for r in
    select p.id from public.profiles p where d.gn_id is null and p.super_admin
    union
    select pa.user_id from public.participations pa
      where d.gn_id is not null and pa.gn_id = d.gn_id
        and (pa.role = 'mjplus' or (pa.role = 'mj' and coalesce((pa.droits ->> 'questions')::boolean, false)))
  loop
    perform public.ajouter_courriel(r.id, public.email_de(r.id), sujet, corps, 'equipe_demande', public.lien_demande(d, true), 'Voir sur ForgeRôle');
  end loop;
end;
$$;

create or replace function public.courriels_demande()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  equipe text := case when new.gn_id is null then 'L''équipe de ForgeRôle' else 'Les orgas de ' || (select nom from public.gns where id = new.gn_id) end;
begin
  -- accusé de réception, avec le lien de suivi, pour une demande envoyée sans compte
  if new.user_id is null then
    perform public.ajouter_courriel(null, new.email, 'Votre demande à ForgeRôle est bien reçue',
      -- revue du 21/12 : ni le nom ni le message tapés dans le formulaire public ne sont recopiés,
      -- sinon n'importe qui pourrait faire envoyer son propre texte à n'importe quelle adresse depuis forgerole.fr
      'Bonjour,' || chr(10) || chr(10) || 'Nous avons bien reçu votre demande. Vous serez prévenu(e) par e-mail de notre réponse, et vous pourrez relire votre message, suivre l''échange et répondre depuis le lien ci-dessous.'
      || chr(10) || chr(10) || 'Si vous n''avez rien demandé, ignorez simplement cet e-mail.',
      'accuse_demande', public.lien_demande(new, false), 'Suivre ma demande');
  end if;
  perform public.prevenir_equipe(new, case when new.gn_id is null then 'Nouvelle demande : ' else 'Nouvelle question d''un joueur : ' end || coalesce(new.sujet, left(new.message, 60)),
    new.nom || ' a écrit :' || chr(10) || chr(10) || new.message);
  return null;
end;
$$;
drop trigger if exists courriels_demande on public.demandes;
create trigger courriels_demande after insert on public.demandes for each row execute function public.courriels_demande();

create or replace function public.courriels_message()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  d public.demandes;
  equipe text;
begin
  select * into d from public.demandes where id = new.demande_id;
  equipe := case when d.gn_id is null then 'L''équipe de ForgeRôle' else 'Les orgas de ' || (select nom from public.gns where id = d.gn_id) end;
  if new.de_la_forge then
    perform public.ajouter_courriel(d.user_id, d.email, 'Réponse à votre demande : ' || coalesce(d.sujet, left(d.message, 60)),
      'Bonjour ' || d.nom || ',' || chr(10) || chr(10) || equipe || ' vous a répondu :' || chr(10) || chr(10) || new.texte
      || chr(10) || chr(10) || 'Pour répondre, utilisez le bouton ci-dessous : les réponses à cet e-mail ne sont pas lues.',
      'reponse_demande', public.lien_demande(d, false), 'Répondre sur ForgeRôle');
    update public.demande_messages set envoye_le = now() where id = new.id;
  else
    perform public.prevenir_equipe(d, 'Nouveau message : ' || coalesce(d.sujet, left(d.message, 60)), d.nom || ' a répondu :' || chr(10) || chr(10) || new.texte);
  end if;
  return null;
end;
$$;
drop trigger if exists courriels_message on public.demande_messages;
create trigger courriels_message after insert on public.demande_messages for each row execute function public.courriels_message();

-- ---------- Bonnes nouvelles pour les joueurs ----------
create or replace function public.courriel_inscription()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.inscription_valide_le is not null and old.inscription_valide_le is null and new.role in ('joueur', 'pnj') then
    perform public.ajouter_courriel(new.user_id, public.email_de(new.user_id),
      'Votre inscription à ' || (select nom from public.gns where id = new.gn_id) || ' est validée',
      'Bonne nouvelle : les orgas ont validé votre inscription à ' || (select nom from public.gns where id = new.gn_id) || '. Retrouvez la suite (fiche, documents, tâches) dans votre espace.',
      'inscription_validee', public.lien_gn(new.gn_id, 'accueil'), 'Ouvrir mon espace');
  end if;
  return null;
end;
$$;
drop trigger if exists courriel_inscription on public.participations;
create trigger courriel_inscription after update of inscription_valide_le on public.participations for each row execute function public.courriel_inscription();

create or replace function public.courriel_fiche()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.statut = 'valide' and old.statut <> 'valide' then
    perform public.ajouter_courriel(new.joueur_id, public.email_de(new.joueur_id),
      'Votre fiche de personnage est validée',
      'Les orgas de ' || (select nom from public.gns where id = new.gn_id) || ' ont validé la fiche de ' || coalesce(nullif(new.nom, ''), 'votre personnage') || '.',
      'fiche_validee', public.lien_gn(new.gn_id, 'personnage'), 'Voir ma fiche');
  end if;
  return null;
end;
$$;
drop trigger if exists courriel_fiche on public.personnages;
create trigger courriel_fiche after update of statut on public.personnages for each row execute function public.courriel_fiche();

create or replace function public.courriel_bg()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.valide_referent_le is not null and new.valide_mjplus_le is not null
     and (old.valide_referent_le is null or old.valide_mjplus_le is null) then
    perform public.ajouter_courriel(new.joueur_id, public.email_de(new.joueur_id),
      'Un nouveau document vous attend : ' || new.nom,
      'Les orgas de ' || (select nom from public.gns where id = new.gn_id) || ' ont mis à votre disposition « ' || new.nom || ' ». Vous pouvez le lire directement sur le site.',
      'bg_disponible', public.lien_gn(new.gn_id, 'bg'), 'Lire mon BG');
  end if;
  return null;
end;
$$;
drop trigger if exists courriel_bg on public.bg_fichiers;
create trigger courriel_bg after update of valide_referent_le, valide_mjplus_le on public.bg_fichiers for each row execute function public.courriel_bg();

-- ---------- Rappel 3 jours avant l'échéance d'une tâche pas encore faite ----------
create or replace function public.rappels_echeances()
returns int
language plpgsql security definer set search_path = public
as $$
declare
  r record;
  n int := 0;
begin
  for r in
    select t, pa.user_id, g.nom as gn_nom from public.taches t
      join public.gns g on g.id = t.gn_id and g.statut = 'publie' and g.desactive_le is null
      join public.participations pa on pa.gn_id = t.gn_id and pa.role = 'joueur' and not pa.liste_attente
    where t.echeance = current_date + 3
      and coalesce((g.modules ->> 'taches')::boolean, true)
      -- pas de rappel au joueur pour ce que seuls les orgas peuvent faire (valider, donner le BG), ni pour un module éteint
      and t.verification not in ('inscription_validee', 'fiche_validee', 'bg_recu')
      and (t.verification <> 'logistique_remplie' or coalesce((g.modules ->> 'logistique')::boolean, false))
      and public.cible_pour(t.gn_id, t.cible_groupes, pa.user_id)
  loop
    if not public.tache_faite(r.t, r.user_id) then
      perform public.ajouter_courriel(r.user_id, public.email_de(r.user_id),
        'Rappel : « ' || (r.t).titre || ' » avant le ' || to_char((r.t).echeance, 'DD/MM/YYYY'),
        'Petit rappel pour ' || r.gn_nom || ' : la tâche « ' || (r.t).titre || ' » est à faire avant le ' || to_char((r.t).echeance, 'DD/MM/YYYY') || '.'
        || coalesce(chr(10) || chr(10) || nullif((r.t).description, ''), ''),
        'rappel_tache', public.lien_gn((r.t).gn_id, 'accueil'), 'Voir mes tâches');
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$$;
revoke execute on function public.rappels_echeances() from public, anon, authenticated;

-- ---------- Fichiers à effacer du stockage (Supabase Storage ou Cloudflare R2) ----------
-- Quand une ligne qui pointe vers un fichier disparaît (y compris quand un compte ou un GN
-- est supprimé), le fichier est noté ici puis effacé par la fonction serveur forge-envoi.
create table if not exists public.fichiers_a_supprimer (
  id bigint generated always as identity primary key,
  bucket text not null,
  chemin text not null,
  created_at timestamptz not null default now()
);
alter table public.fichiers_a_supprimer enable row level security;

create or replace function public.noter_fichier_supprime()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  b text := tg_argv[0];
  col text := tg_argv[1];
  ancien text := to_jsonb(old) ->> col;
  nouveau text := case when tg_op = 'UPDATE' then to_jsonb(new) ->> col end;
begin
  if ancien is not null and ancien is distinct from nouveau then
    insert into public.fichiers_a_supprimer (bucket, chemin) values (b, ancien);
  end if;
  return null;
end;
$$;
drop trigger if exists fichier_bg on public.bg_fichiers;
create trigger fichier_bg after delete on public.bg_fichiers for each row execute function public.noter_fichier_supprime('bg', 'chemin');
drop trigger if exists fichier_mj on public.mj_fichiers;
create trigger fichier_mj after delete on public.mj_fichiers for each row execute function public.noter_fichier_supprime('mj', 'chemin');
drop trigger if exists fichier_document on public.documents;
create trigger fichier_document after delete on public.documents for each row execute function public.noter_fichier_supprime('documents', 'chemin');
drop trigger if exists fichier_equipe on public.equipe;
create trigger fichier_equipe after delete or update of photo_chemin on public.equipe for each row execute function public.noter_fichier_supprime('documents', 'photo_chemin');
drop trigger if exists fichier_photo on public.profiles;
create trigger fichier_photo after delete or update of photo_chemin on public.profiles for each row execute function public.noter_fichier_supprime('photos', 'photo_chemin');
drop trigger if exists fichier_logo on public.gns;
create trigger fichier_logo after delete or update of logo_chemin on public.gns for each row execute function public.noter_fichier_supprime('documents', 'logo_chemin');
drop trigger if exists fichier_banniere on public.gns;
create trigger fichier_banniere after delete or update of banniere_chemin on public.gns for each row execute function public.noter_fichier_supprime('documents', 'banniere_chemin');

-- ---------- Plafond de stockage (offre gratuite de Cloudflare R2) ----------
-- Cloudflare ne propose pas de plafond de dépenses : c'est le site qui s'arrête avant.
-- Chaque fichier déposé est noté ici (taille annoncée, puis vérifiée sur R2) ;
-- les envois sont refusés avant d'atteindre 9 Go sur les 10 Go gratuits (sauvegardes comprises).
create table if not exists public.stockage_objets (
  cle text primary key,               -- <espace>/<chemin>
  octets bigint not null check (octets >= 0),
  auteur uuid,
  cree_le timestamptz not null default now(),
  verifie boolean not null default false
);
create index if not exists stockage_objets_auteur on public.stockage_objets(auteur, cree_le);
create index if not exists stockage_objets_a_verifier on public.stockage_objets(cree_le) where not verifie;
alter table public.stockage_objets enable row level security;
revoke all on public.stockage_objets from anon, authenticated;

-- Opérations comptées par mois (offre gratuite : 1 million d'envois, 10 millions de lectures)
create table if not exists public.stockage_compteurs (
  mois date primary key,
  ops_a bigint not null default 0,    -- envois
  ops_b bigint not null default 0,    -- lectures
  alerte_le timestamptz
);
alter table public.stockage_compteurs enable row level security;
revoke all on public.stockage_compteurs from anon, authenticated;

create or replace function public.stockage_limites()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$ begin return jsonb_build_object(
  'quota', 10000000000::bigint,        -- 10 Go gratuits chez Cloudflare
  -- au-delà, plus aucun envoi ; 500 Mo sur la version de test pendant la bêta (même offre gratuite que le vrai site)
  'plafond', case when public.beta_active() then 500000000::bigint else 9000000000::bigint end,
  'alerte', 0.8,                       -- avertissement au super admin à 80 %
  'fichier_max', 52428800,             -- 50 Mo par fichier
  'envois_jour', 200,                  -- par personne et par jour
  'ops_a_max', 800000,
  'ops_b_max', 8000000); end; $$;

create or replace function public.stockage_utilise()
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'fichiers', coalesce((select sum(octets) from public.stockage_objets), 0),
    'nb_fichiers', (select count(*) from public.stockage_objets),
    'sauvegardes', coalesce((select nullif(valeur, '')::bigint from public.forge_secrets where cle = 'sauvegardes_octets'), 0),
    'ops_a', coalesce((select ops_a from public.stockage_compteurs where mois = date_trunc('month', now())::date), 0),
    'ops_b', coalesce((select ops_b from public.stockage_compteurs where mois = date_trunc('month', now())::date), 0));
$$;
revoke execute on function public.stockage_utilise() from public, anon, authenticated;

-- Appelée par la fonction serveur forge-fichiers avant de signer un envoi.
-- Renvoie null si c'est accepté, sinon le message à afficher.
create or replace function public.reserver_stockage(u uuid, espace text, chemins text[], tailles bigint[])
returns text
language plpgsql security definer set search_path = public
as $$
declare
  l jsonb := public.stockage_limites();
  e jsonb;
  cles text[];
  mois_courant date := date_trunc('month', now())::date;
  n int := coalesce(array_length(chemins, 1), 0);
  remplaces bigint;
begin
  if n = 0 or coalesce(array_length(tailles, 1), 0) <> n or exists (select 1 from unnest(tailles) t where t is null or t < 0) then
    return 'Taille du fichier inconnue : rechargez la page puis réessayez.';
  end if;
  if exists (select 1 from unnest(tailles) t where t > (l->>'fichier_max')::bigint) then
    return 'Fichier trop lourd : 50 Mo maximum.';
  end if;
  perform pg_advisory_xact_lock(hashtext('forge-stockage'));
  select array_agg(espace || '/' || c) into cles from unnest(chemins) c;
  if u is not null and (select count(*) from public.stockage_objets
      where auteur = u and cree_le > now() - interval '1 day') + n > (l->>'envois_jour')::int then
    return 'Trop de fichiers envoyés aujourd''hui. Réessayez demain.';
  end if;
  e := public.stockage_utilise();
  if (e->>'ops_a')::bigint + n > (l->>'ops_a_max')::bigint then
    return 'Les envois de fichiers sont suspendus jusqu''au mois prochain (limite gratuite). Prévenez l''administrateur.';
  end if;
  select coalesce(sum(octets), 0) into remplaces from public.stockage_objets where cle = any(cles);
  if (e->>'fichiers')::bigint - remplaces + (e->>'sauvegardes')::bigint
     + (select sum(t) from unnest(tailles) t) > (l->>'plafond')::bigint then
    return 'L''espace de stockage de ForgeRôle est plein. Prévenez l''administrateur.';
  end if;
  insert into public.stockage_objets (cle, octets, auteur)
    select espace || '/' || c, t, u from unnest(chemins, tailles) as x(c, t)
  on conflict (cle) do update set octets = excluded.octets, auteur = excluded.auteur, cree_le = now(), verifie = false;
  insert into public.stockage_compteurs (mois, ops_a) values (mois_courant, n)
    on conflict (mois) do update set ops_a = stockage_compteurs.ops_a + n;
  return null;
end;
$$;
revoke execute on function public.reserver_stockage(uuid, text, text[], bigint[]) from public, anon, authenticated;

-- Lectures signées : comptées ; false = limite du mois atteinte
create or replace function public.compter_lectures(n int)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  total bigint;
begin
  insert into public.stockage_compteurs (mois, ops_b) values (date_trunc('month', now())::date, n)
    on conflict (mois) do update set ops_b = stockage_compteurs.ops_b + n
    returning ops_b into total;
  return total <= (public.stockage_limites()->>'ops_b_max')::bigint;
end;
$$;
revoke execute on function public.compter_lectures(int) from public, anon, authenticated;

create or replace function public.liberer_stockage(espace text, chemins text[])
returns void
language sql security definer set search_path = public
as $$ delete from public.stockage_objets where cle = any(array(select espace || '/' || c from unnest(chemins) c)); $$;
revoke execute on function public.liberer_stockage(text, text[]) from public, anon, authenticated;

-- Jauge pour le super admin
create or replace function public.etat_stockage()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Réservé à l’admin ForgeRôle';
  end if;
  return public.stockage_utilise() || public.stockage_limites();
end;
$$;
revoke execute on function public.etat_stockage() from public, anon;
grant execute on function public.etat_stockage() to authenticated;

-- Chaque jour : un e-mail aux super admins si le stockage ou les opérations dépassent 80 % (une fois par mois)
create or replace function public.alerte_stockage()
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  l jsonb := public.stockage_limites();
  e jsonb := public.stockage_utilise();
  m date := date_trunc('month', now())::date;
  taux numeric;
  sa record;
begin
  taux := greatest(
    ((e->>'fichiers')::numeric + (e->>'sauvegardes')::numeric) / (l->>'plafond')::numeric,
    (e->>'ops_a')::numeric / (l->>'ops_a_max')::numeric,
    (e->>'ops_b')::numeric / (l->>'ops_b_max')::numeric);
  if taux < (l->>'alerte')::numeric
     or exists (select 1 from public.stockage_compteurs where mois = m and alerte_le is not null) then
    return false;
  end if;
  insert into public.stockage_compteurs (mois, alerte_le) values (m, now())
    on conflict (mois) do update set alerte_le = now();
  for sa in select id from public.profiles where super_admin loop
    perform public.ajouter_courriel(sa.id, public.email_de(sa.id),
      'ForgeRôle : stockage des fichiers bientôt plein',
      'Le stockage des fichiers de ForgeRôle atteint ' || round(taux * 100) || ' % de sa limite gratuite. '
      || 'Au-delà de 100 %, les envois de nouveaux fichiers sont bloqués (rien n''est facturé). '
      || 'Pensez à faire du tri dans les GN terminés.',
      'stockage', 'espace.html#site/stockage', 'Voir la jauge');
  end loop;
  return true;
end;
$$;
revoke execute on function public.alerte_stockage() from public, anon, authenticated;

-- ---------- Tableau de bord du super admin : les chiffres clés de ForgeRôle ----------
create or replace function public.stats_forge()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  il_y_a_30j timestamptz := now() - interval '30 days';
begin
  if not public.is_super_admin() then
    raise exception 'Réservé à l’admin ForgeRôle';
  end if;
  return jsonb_build_object(
    'comptes', jsonb_build_object(
      'total', (select count(*) from public.profiles),
      'nouveaux_30j', (select count(*) from auth.users where created_at > il_y_a_30j),
      'actifs_30j', (select count(*) from auth.users where last_sign_in_at > il_y_a_30j),
      'non_confirmes', (select count(*) from auth.users where email_confirmed_at is null),
      'relances_inactivite', (select count(*) from public.relances_inactivite)),
    'gns', jsonb_build_object(
      'brouillon', (select count(*) from public.gns where statut = 'brouillon' and desactive_le is null),
      'publie', (select count(*) from public.gns where statut = 'publie' and desactive_le is null),
      'termine', (select count(*) from public.gns where statut = 'archive'),
      'desactive', (select count(*) from public.gns where desactive_le is not null)),
    'inscriptions', jsonb_build_object(
      'joueurs', (select count(*) from public.participations where role = 'joueur'),
      'pnj', (select count(*) from public.participations where role = 'pnj'),
      'orgas', (select count(*) from public.participations where role in ('mj', 'mjplus')),
      'nouvelles_30j', (select count(*) from public.participations where created_at > il_y_a_30j),
      'a_valider', (select count(*) from public.participations
                    where role in ('joueur', 'pnj') and inscription_valide_le is null and not liste_attente),
      'liste_attente', (select count(*) from public.participations where liste_attente)),
    'fiches_a_valider', (select count(*) from public.personnages where statut = 'soumis'),
    'demandes', jsonb_build_object(
      'nouvelles', (select count(*) from public.demandes where gn_id is null and statut = 'nouvelle'),
      'en_cours', (select count(*) from public.demandes where gn_id is null and statut = 'en_cours'),
      'questions_gn', (select count(*) from public.demandes where gn_id is not null and statut in ('nouvelle', 'en_cours'))),
    'courriels', jsonb_build_object(
      'envoyes_30j', (select count(*) from public.courriels where envoye_le > il_y_a_30j),
      'en_attente', (select count(*) from public.courriels where envoye_le is null and essais < 5),
      'en_echec', (select count(*) from public.courriels where envoye_le is null and essais >= 5)),
    'prochains', coalesce((select jsonb_agg(x order by x->>'date_debut') from (
      select jsonb_build_object('id', g.id, 'nom', g.nom, 'slug', g.slug, 'date_debut', g.date_debut,
               'places_max', g.places_max, 'places_pnj', g.places_pnj,
               'joueurs', (select count(*) from public.participations p where p.gn_id = g.id and p.role = 'joueur' and not p.liste_attente),
               'pnj', (select count(*) from public.participations p where p.gn_id = g.id and p.role = 'pnj')) as x
      from public.gns g
      where g.statut = 'publie' and g.desactive_le is null and coalesce(g.date_fin, g.date_debut) >= current_date
      order by g.date_debut limit 5) t), '[]'::jsonb),
    'partenaires', jsonb_build_object(
      'actifs', (select count(*) from public.partenaires where actif),
      'encarts', (select count(*) from public.partenaires where actif and encart_jusqu_au >= current_date),
      'encarts_bientot_finis', (select count(*) from public.partenaires
                                where actif and encart_jusqu_au between current_date and current_date + 30),
      'associations', (select count(*) from public.partenaires where actif and genre = 'association'),
      'gerants', (select count(distinct user_id) from public.vitrine_gerants),
      'a_valider', (select count(*) from public.vitrine_brouillons where statut = 'soumis')),
    'lettres_abonnes', (select count(*) from public.coordonnees where lettres_forge),
    'stockage', public.stockage_utilise() || public.stockage_limites());
end;
$$;
revoke execute on function public.stats_forge() from public, anon;
grant execute on function public.stats_forge() to authenticated;

-- ---------- Tâches planifiées ----------
-- Toutes les 15 minutes : renvoie les e-mails en échec et efface les fichiers notés
create or replace function public.relancer_envois()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  -- lot X : annonces programmées arrivées à leur heure (et leur e-mail éventuel)
  begin
    perform public.publier_annonces_programmees();
  -- une annonce en erreur n'arrête pas les autres envois
  exception when others then raise warning 'Annonces programmées : %', sqlerrm;
  end;
  -- Discord : annonces arrivées à leur heure, travail du bot en attente ou en échec
  begin
    perform public.discord_annonces_dues();
    if exists (select 1 from public.discord_file where essais < 5) then
      perform public.appeler_fonction('forge-discord', '{"file": true}'::jsonb);
    end if;
  exception when others then raise warning 'Discord : %', sqlerrm;
  end;
  if exists (select 1 from public.courriels where envoye_le is null and essais < 5)
     or exists (select 1 from public.fichiers_a_supprimer)
     or exists (select 1 from public.stockage_objets where not verifie and cree_le < now() - interval '15 minutes') then
    perform public.appeler_fonction('forge-envoi');
  end if;
end;
$$;
revoke execute on function public.relancer_envois() from public, anon, authenticated;

-- Les tâches se planifient seules si pg_cron et pg_net sont disponibles (cas de Supabase)
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net;
  end if;
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('forge-entretien', '0 3 * * *', 'select public.entretien_quotidien()');
    perform cron.schedule('forge-envois', '*/15 * * * *', 'select public.relancer_envois()');
  end if;
exception when others then
  raise notice 'Tâches planifiées non installées : %', sqlerrm;
end;
$$;

-- =====================================================================
--  Vitrine : annuaire des partenaires (et leurs encarts), lien Discord des GN,
--  lettres d'infos par e-mail
-- =====================================================================

-- ---------- Partenaires : artisans, costumiers, lieux, boutiques, associations… ----------
-- Gérés par le super admin. Un encart (forfait annuel) les met en avant sur les pages
-- publiques jusqu'à encart_jusqu_au ; jamais dans les espaces joueurs ou orgas, sans cookie ni suivi.
create table if not exists public.partenaires (
  id uuid primary key default gen_random_uuid(),
  nom text not null check (length(nom) between 1 and 120),
  categorie text not null default 'autre'
    check (categorie in ('artisan', 'costumier', 'lieu', 'boutique', 'association', 'affilie', 'autre')),
  accroche text check (length(accroche) <= 160),
  description text check (length(description) <= 2000),
  ville text check (length(ville) <= 120),
  site_url text check (site_url ~ '^https?://'),
  logo_chemin text,
  encart_jusqu_au date,
  actif boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists partenaires_categorie on public.partenaires(categorie, nom);
alter table public.partenaires enable row level security;
drop policy if exists "partenaires: lecture" on public.partenaires;
create policy "partenaires: lecture" on public.partenaires for select using (actif or public.is_super_admin());
drop policy if exists "partenaires: super admin" on public.partenaires;
create policy "partenaires: super admin" on public.partenaires
  for all using (public.is_super_admin()) with check (public.is_super_admin());
-- logo remplacé ou partenaire supprimé : l'ancien fichier est effacé du stockage
drop trigger if exists fichier_partenaire on public.partenaires;
create trigger fichier_partenaire after delete or update of logo_chemin on public.partenaires
  for each row execute function public.noter_fichier_supprime('documents', 'logo_chemin');

-- ---------- Discord de chaque GN ----------
-- Visible des membres du GN ; public seulement si l'ORGA+ le choisit (évite les invitations indésirables)
create table if not exists public.gn_discord (
  gn_id uuid primary key references public.gns(id) on delete cascade,
  url text not null check (url ~ '^https://'),
  public boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.gn_discord enable row level security;
drop policy if exists "discord: lecture" on public.gn_discord;
create policy "discord: lecture" on public.gn_discord for select
  using ((public and public.gn_visible(gn_id)) or public.is_membre(gn_id));
drop policy if exists "discord: ORGA+" on public.gn_discord;
create policy "discord: ORGA+" on public.gn_discord
  for all using (public.is_mjplus(gn_id)) with check (public.is_mjplus(gn_id));

-- Discord de ForgeRôle ou de l'association (affiché sur l'accueil)
alter table public.forge_reglages add column if not exists discord_url text check (discord_url ~ '^https://');

-- ---------- Lettres d'infos ----------
-- gn_id vide : lettre de ForgeRôle (super admin) ; sinon lettre d'un GN (orgas chargés des annonces)
create table if not exists public.lettres (
  id uuid primary key default gen_random_uuid(),
  gn_id uuid references public.gns(id) on delete cascade,
  cible text not null,
  sujet text not null check (length(sujet) between 1 and 200),
  corps text not null check (length(corps) between 1 and 20000),
  nb int not null default 0,
  auteur uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists lettres_gn on public.lettres(gn_id, created_at desc);
alter table public.lettres enable row level security;
drop policy if exists "lettres: lecture" on public.lettres;
create policy "lettres: lecture" on public.lettres for select
  using (case when gn_id is null then public.is_super_admin() else public.a_droit(gn_id, 'annonces') end);
-- pas d'écriture directe : tout passe par envoyer_lettre()
revoke insert, update, delete on public.lettres from anon, authenticated;

-- Destinataires d'une lettre (comptes avec une adresse valide, hors comptes fictifs .invalid)
create or replace function public.destinataires_lettre(g uuid, cible text)
returns table (id uuid, email text)
language sql stable security definer set search_path = public
as $$
  select u.id, lower(u.email::text)
  from auth.users u join public.coordonnees c on c.id = u.id
  where u.email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and lower(u.email) not like '%.invalid'
    and case
      when g is null then cible = 'tous' or c.lettres_forge
      else c.lettres_gn and exists (
        select 1 from public.participations p
        where p.gn_id = g and p.user_id = u.id and case cible
          when 'tous' then true
          when 'joueurs' then p.role = 'joueur' and not p.liste_attente
          when 'pnj' then p.role = 'pnj' and not p.liste_attente
          when 'attente' then p.liste_attente
          when 'orgas' then p.role in ('mj', 'mjplus')
        end)
    end;
$$;
revoke execute on function public.destinataires_lettre(uuid, text) from public, anon, authenticated;

-- Envoie une lettre : la met dans la file d'e-mails (priorité basse) et renvoie le nombre de destinataires.
--  ForgeRôle : abonnes (ont coché « lettre d'infos de ForgeRôle ») ou tous (info importante sur le service)
--  GN        : tous, joueurs, pnj, attente (liste d'attente), orgas ; seulement ceux qui acceptent les lettres des GN
create or replace function public.envoyer_lettre(g uuid, cible text, sujet text, corps text)
returns int
language plpgsql security definer set search_path = public
as $$
declare
  lid uuid;
  n int;
  nom_gn text := (select nom from public.gns where id = g);
  pied text;
  lien text;
  bouton text;
begin
  sujet := trim(coalesce(sujet, ''));
  corps := trim(coalesce(corps, ''));
  if sujet = '' or corps = '' then
    raise exception 'Le sujet et le message sont obligatoires';
  end if;
  if g is null then
    if not public.is_super_admin() then
      raise exception 'Réservé à l’admin ForgeRôle';
    end if;
    if cible not in ('abonnes', 'tous') then
      raise exception 'Destinataires inconnus';
    end if;
  else
    -- (lot X : une annonce programmée envoie son e-mail toute seule, sans personne connectée)
    if not public.a_droit(g, 'annonces') and coalesce(current_setting('forge.programme', true), '') <> 'ok' then
      raise exception 'Réservé aux orgas chargés des annonces';
    end if;
    if cible not in ('tous', 'joueurs', 'pnj', 'attente', 'orgas')
       and cible !~ '^groupes:[0-9a-f-]{36}(,[0-9a-f-]{36})*$' then
      raise exception 'Destinataires inconnus';
    end if;
  end if;
  if (select count(*) from public.lettres where gn_id is not distinct from g and created_at > now() - interval '1 day') >= 5 then
    raise exception 'Pas plus de 5 lettres par jour : réessayez demain';
  end if;

  if g is null and cible = 'tous' then
    pied := 'Message d''information sur le service ForgeRôle, envoyé à tous les comptes.';
    lien := 'index.html'; bouton := 'Aller sur ForgeRôle';
  elsif g is null then
    pied := 'Vous recevez la lettre d''infos de ForgeRôle parce que vous l''avez demandée. Pour ne plus la recevoir : Mon profil, onglet « Préférences », rubrique « Lettres d''infos ».';
    lien := 'espace.html#profil/preferences'; bouton := 'Gérer mes lettres d''infos';
  else
    pied := 'Vous recevez ce message parce que vous êtes inscrit(e) à ' || nom_gn || ' sur ForgeRôle. Pour ne plus recevoir les lettres des GN : Mon profil, onglet « Préférences », rubrique « Lettres d''infos ».';
    lien := public.lien_gn(g, 'accueil'); bouton := 'Ouvrir mon espace';
  end if;

  insert into public.lettres (gn_id, cible, sujet, corps, auteur)
    values (g, cible, sujet, corps, auth.uid()) returning id into lid;

  insert into public.courriels (user_id, destinataire, sujet, corps, motif, lien, bouton, priorite)
  select d.id, d.email,
         left(case when g is null then sujet else '[' || nom_gn || '] ' || sujet end, 200),
         corps || E'\n\n—\n' || pied, 'lettre', lien, bouton, 1
  from public.destinataires_lettre(g, cible) d;
  get diagnostics n = row_count;
  update public.lettres set nb = n where id = lid;
  return n;
end;
$$;
revoke execute on function public.envoyer_lettre(uuid, text, text, text) from public, anon;
grant execute on function public.envoyer_lettre(uuid, text, text, text) to authenticated;

-- Combien de personnes recevraient une lettre (pour l'afficher avant l'envoi)
create or replace function public.nb_destinataires_lettre(g uuid, cible text)
returns int
language sql stable security definer set search_path = public
as $$
  select case when (g is null and not public.is_super_admin()) or (g is not null and not public.a_droit(g, 'annonces')) then 0
    else (select count(*)::int from public.destinataires_lettre(g, cible)) end;
$$;
revoke execute on function public.nb_destinataires_lettre(uuid, text) from public, anon;
grant execute on function public.nb_destinataires_lettre(uuid, text) to authenticated;

-- =====================================================================
--  Lot J : outils des orgas (modules activables par GN, désactivés par défaut)
--  liens entre persos, paiements, logistique, trombinoscope, retours
--  après le jeu, page souvenir. L'export PDF et la recherche se font
--  dans le navigateur, sans table.
-- =====================================================================
-- Module activé ? Les modules du lot J sont désactivés tant que l'ORGA+ ne les coche pas.
create or replace function public.module_actif(g uuid, m text, defaut boolean default false)
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select (modules ->> m)::boolean from public.gns where id = g), defaut);
$$;

-- Réglages du GN pour ces modules
--   repas     : repas proposés (« Vendredi soir », « Samedi midi »…), cochés par chacun
--   couchages : façons de dormir proposées (« Tente », « Dortoir »…)
--   champs_retour : questions du formulaire de retour (même format que champs_fiche ; vide = questions par défaut)
--   souvenir  : { texte, publie, photos: [{ chemin, legende }], citations: [{ texte, auteur }] }
alter table public.gns add column if not exists repas text[];
alter table public.gns add column if not exists couchages text[];
alter table public.gns add column if not exists champs_retour jsonb;
alter table public.gns add column if not exists souvenir jsonb;
-- accord pour apparaître dans le trombinoscope du GN (donné par la personne elle-même)
alter table public.participations add column if not exists trombi_accord boolean not null default false;

-- ---------- Liens entre personnages ----------
-- de / vers : les joueurs dont ce sont les persos. connu : le joueur « de » voit ce lien sur sa fiche
-- (et le joueur « vers » aussi si le lien est réciproque).
create table if not exists public.liens_persos (
  id uuid primary key default gen_random_uuid(),
  gn_id uuid not null references public.gns(id) on delete cascade,
  de uuid not null references public.profiles(id) on delete cascade,
  vers uuid not null references public.profiles(id) on delete cascade,
  type text not null default 'autre' check (type in ('allie', 'rival', 'famille', 'amour', 'dette', 'secret', 'autre')),
  description text,
  reciproque boolean not null default true,
  connu boolean not null default true,
  created_at timestamptz not null default now(),
  check (de <> vers)
);
create index if not exists liens_persos_gn on public.liens_persos(gn_id);
alter table public.liens_persos enable row level security;
drop policy if exists "liens: lecture orgas" on public.liens_persos;
drop policy if exists "liens: gestion orgas" on public.liens_persos;
create policy "liens: lecture orgas" on public.liens_persos for select using (public.is_staff(gn_id));
create policy "liens: gestion orgas" on public.liens_persos for all
  using (public.is_staff(gn_id))
  with check (public.is_staff(gn_id) and public.participe(gn_id, de) and public.participe(gn_id, vers));

-- Les liens connus du joueur connecté, avec le nom du perso d'en face
create or replace function public.mes_liens(g uuid)
returns table (id uuid, type text, description text, autre_perso text, autre_joueur text)
language sql stable security definer set search_path = public
as $$
  select l.id, l.type, l.description,
         coalesce(pe.nom, 'Personnage sans nom'), concat_ws(' ', public.prenom_montre(pr, public.is_staff(g)), public.nom_montre(pr, public.is_staff(g)))
  from public.liens_persos l
  join lateral (select case when l.de = auth.uid() then l.vers else l.de end as autre) a on true
  left join public.personnages pe on pe.gn_id = l.gn_id and pe.joueur_id = a.autre
  left join public.profiles pr on pr.id = a.autre
  where l.gn_id = g and l.connu and public.module_actif(g, 'liens') and public.is_membre(g)
    and (l.de = auth.uid() or (l.reciproque and l.vers = auth.uid()))
  order by 4;
$$;
revoke execute on function public.mes_liens(uuid) from public, anon;
grant execute on function public.mes_liens(uuid) to authenticated;

-- Tous les persos du GN pour la carte des liens (orgas) : un ORGA référent voit
-- d'habitude seulement ses joueurs, mais la carte a besoin de tout le monde
create or replace function public.persos_carte(g uuid)
returns table (joueur_id uuid, joueur text, perso text, vivant boolean)
language sql stable security definer set search_path = public
as $$
  select pa.user_id, trim(coalesce(pr.prenom, '') || ' ' || coalesce(pr.nom, '')), pe.nom, coalesce(pe.vivant, true)
  from public.participations pa
  join public.profiles pr on pr.id = pa.user_id
  left join public.personnages pe on pe.gn_id = pa.gn_id and pe.joueur_id = pa.user_id
  where pa.gn_id = g and pa.role = 'joueur' and public.is_staff(g)
  order by coalesce(pe.nom, pr.prenom);
$$;
revoke execute on function public.persos_carte(uuid) from public, anon;
grant execute on function public.persos_carte(uuid) to authenticated;

-- ---------- Paiements (suivi à la main ou importé de la billetterie) ----------
create table if not exists public.paiements (
  gn_id uuid not null references public.gns(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  montant_du numeric(8, 2) check (montant_du >= 0),
  montant_paye numeric(8, 2) not null default 0 check (montant_paye >= 0),
  moyen text,
  reference text,
  note text,
  maj_le timestamptz not null default now(),
  maj_par uuid references public.profiles(id) on delete set null,
  primary key (gn_id, user_id)
);
-- PAF solidaire (module « solidaire », avec « paiements ») : demande → propose (un tarif, par l'orga) → accepte, ou refuse.
-- Ces colonnes ne changent que par demander_solidaire, proposer_solidaire et repondre_solidaire (déclencheur protege_solidaire).
alter table public.paiements add column if not exists solidaire_statut text check (solidaire_statut in ('demande', 'propose', 'accepte', 'refuse'));
alter table public.paiements add column if not exists solidaire_prix numeric(8, 2) check (solidaire_prix >= 0);
alter table public.paiements enable row level security;
drop policy if exists "paiements: lecture" on public.paiements;
drop policy if exists "paiements: gestion" on public.paiements;
create policy "paiements: lecture" on public.paiements for select
  using ((user_id = (select auth.uid()) and public.module_actif(gn_id, 'paiements'))
    or gn_id = any((select public.mes_gns('paiements'))::uuid[]));
create policy "paiements: gestion" on public.paiements for all
  using (public.a_droit(gn_id, 'paiements'))
  with check (public.a_droit(gn_id, 'paiements') and public.participe(gn_id, user_id));

create or replace function public.maj_paiement()
returns trigger
language plpgsql
as $$
begin
  new.maj_le := now();
  new.maj_par := auth.uid();
  return new;
end;
$$;
drop trigger if exists maj_paiement on public.paiements;
create trigger maj_paiement before insert or update on public.paiements for each row execute function public.maj_paiement();

-- Tous les inscrits avec leur paiement (orgas chargés des paiements) ; l'e-mail sert à
-- rapprocher l'export de la billetterie
drop function if exists public.paiements_gn(uuid);
create or replace function public.paiements_gn(g uuid)
returns table (user_id uuid, prenom text, nom text, email text, role text, liste_attente boolean,
               montant_du numeric, montant_paye numeric, moyen text, reference text, note text, maj_le timestamptz,
               solidaire_statut text, solidaire_prix numeric)
language sql stable security definer set search_path = public
as $$
  select pa.user_id, pr.prenom, pr.nom, case when public.is_super_admin() or public.coordonnees_ouvertes(g) then coalesce(c.email, u.email) end,
         pa.role, pa.liste_attente,
         p.montant_du, coalesce(p.montant_paye, 0), p.moyen, p.reference, p.note, p.maj_le,
         p.solidaire_statut, p.solidaire_prix
  from public.participations pa
  join public.profiles pr on pr.id = pa.user_id
  left join public.coordonnees c on c.id = pa.user_id
  left join auth.users u on u.id = pa.user_id
  left join public.paiements p on p.gn_id = pa.gn_id and p.user_id = pa.user_id
  where pa.gn_id = g and pa.role in ('joueur', 'pnj') and public.a_droit(g, 'paiements')
  order by pr.nom, pr.prenom;
$$;
revoke execute on function public.paiements_gn(uuid) from public, anon;
grant execute on function public.paiements_gn(uuid) to authenticated;

-- ---------- PAF solidaire (participation aux frais) ----------
-- La personne la demande à l'inscription ; rien n'est accordé sans la validation d'un orga, qui propose un tarif.
-- En option, un prix fixe (joueurs) et un nombre de places. Au prix fixe, connu d'avance, la validation de l'orga suffit ;
-- à un autre prix, la personne accepte ou non. Plus de place : plus de nouvelle demande.
-- Donner plus que le prix reste libre : le surplus se lit dans « Paiements » (payé, moins le prix de base).
-- Qui demande n'est visible que de la personne et des orgas chargés des paiements.
alter table public.gns add column if not exists solidaire_prix numeric(8, 2) check (solidaire_prix >= 0);
alter table public.gns add column if not exists solidaire_places int check (solidaire_places >= 0);

create or replace function public.solidaire_actif(g uuid)
returns boolean
language sql stable security definer set search_path = public
as $$ select public.module_actif(g, 'solidaire') and public.module_actif(g, 'paiements'); $$;
revoke execute on function public.solidaire_actif(uuid) from public, anon, authenticated;

create or replace function public.protege_solidaire()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null and coalesce(current_setting('forge.solidaire', true), '') <> 'ok' then
    if tg_op = 'INSERT' then
      if new.solidaire_statut is not null or new.solidaire_prix is not null then
        raise exception 'La PAF solidaire ne se règle pas directement ici';
      end if;
    elsif (new.solidaire_statut, new.solidaire_prix) is distinct from (old.solidaire_statut, old.solidaire_prix) then
      raise exception 'La PAF solidaire ne se règle pas directement ici';
    end if;
  end if;
  -- payer après une proposition, c'est l'accepter
  if tg_op = 'UPDATE' and new.solidaire_statut = 'propose' and new.montant_paye > 0 and old.montant_paye = 0 then
    new.solidaire_statut := 'accepte';
    new.montant_du := new.solidaire_prix;
  end if;
  return new;
end;
$$;
drop trigger if exists protege_solidaire on public.paiements;
create trigger protege_solidaire before insert or update on public.paiements for each row execute function public.protege_solidaire();

-- Places en PAF solidaire encore libres (null : pas de limite), affichées à l'inscription
create or replace function public.solidaire_restantes(g uuid)
returns int
language sql stable security definer set search_path = public
as $$
  select greatest(0, x.solidaire_places - (
      select count(*) from public.paiements p
      join public.participations pa on pa.gn_id = p.gn_id and pa.user_id = p.user_id and pa.role in ('joueur', 'pnj')
      where p.gn_id = g and p.solidaire_statut in ('propose', 'accepte')))::int
  from public.gns x where x.id = g and public.solidaire_actif(g) and public.gn_visible(g);
$$;
revoke execute on function public.solidaire_restantes(uuid) from public;
grant execute on function public.solidaire_restantes(uuid) to anon, authenticated;

-- Demande de la personne connectée : elle attend toujours la réponse d'un orga. Renvoie l'état de sa demande.
create or replace function public.demander_solidaire(g uuid)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  nom_gn text := (select nom from public.gns where id = g);
  p public.paiements;
  premiere boolean;
  o record;
begin
  if not public.solidaire_actif(g) then
    raise exception 'Ce GN ne propose pas de PAF solidaire';
  end if;
  if not exists (select 1 from public.participations where gn_id = g and user_id = auth.uid() and role in ('joueur', 'pnj')) then
    raise exception 'Vous n''êtes pas inscrit à ce GN';
  end if;
  -- une demande à la fois par GN : deux personnes ne prennent pas ensemble la dernière place
  perform pg_advisory_xact_lock(hashtext('forge-solidaire-' || g::text));
  select * into p from public.paiements where gn_id = g and user_id = auth.uid();
  if p.solidaire_statut = 'refuse' then
    raise exception 'L''orga a déjà répondu à votre demande : écrivez-lui pour en reparler';
  end if;
  if p.solidaire_statut is not null then
    return p.solidaire_statut;
  end if;
  if coalesce(p.montant_paye, 0) > 0 then
    raise exception 'Vous avez déjà payé : écrivez aux orgas';
  end if;
  if public.solidaire_restantes(g) = 0 then
    raise exception 'Toutes les places en PAF solidaire sont prises : écrivez aux orgas pour en parler';
  end if;
  premiere := not exists (
    select 1 from public.paiements x join public.participations pa on pa.gn_id = x.gn_id and pa.user_id = x.user_id
    where x.gn_id = g and x.solidaire_statut = 'demande');
  perform set_config('forge.solidaire', 'ok', true);
  insert into public.paiements (gn_id, user_id, solidaire_statut) values (g, auth.uid(), 'demande')
    on conflict (gn_id, user_id) do update set solidaire_statut = 'demande', solidaire_prix = null;
  perform set_config('forge.solidaire', '', true);
  -- un seul e-mail aux orgas tant que des demandes attendent, et sans nom : la demande se lit sur le site
  if premiere then
    for o in select pa.user_id from public.participations pa where pa.gn_id = g
        and (pa.role = 'mjplus' or (pa.role = 'mj' and coalesce((pa.droits ->> 'paiements')::boolean, false))) loop
      perform public.ajouter_courriel(o.user_id, public.email_de(o.user_id), '[' || nom_gn || '] Une demande de PAF solidaire vous attend',
        'Une personne inscrite à ' || nom_gn || ' demande une PAF solidaire. Répondez-lui dans « Paiements ».',
        'solidaire', public.lien_gn(g, 'paiements'), 'Voir la demande');
    end loop;
  end if;
  return 'demande';
end;
$$;
revoke execute on function public.demander_solidaire(uuid) from public, anon;
grant execute on function public.demander_solidaire(uuid) to authenticated;

-- L'orga chargé des paiements valide au prix fixe, propose un autre tarif ou refuse (prix null) ; la personne est prévenue
-- par e-mail. Renvoie l'état de la demande.
create or replace function public.proposer_solidaire(g uuid, u uuid, prix numeric default null)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  p public.paiements;
  nom_gn text := (select nom from public.gns where id = g);
  r text := (select role from public.participations where gn_id = g and user_id = u and role in ('joueur', 'pnj'));
  statut text;
begin
  if not public.a_droit(g, 'paiements') then
    raise exception 'Réservé aux orgas chargés des paiements';
  end if;
  if prix < 0 or prix > 99999 then
    raise exception 'Montant invalide';
  end if;
  perform pg_advisory_xact_lock(hashtext('forge-solidaire-' || g::text));
  select * into p from public.paiements where gn_id = g and user_id = u;
  if p.solidaire_statut is null or r is null then
    raise exception 'Cette personne n''a pas (ou plus) de demande en cours';
  end if;
  if p.solidaire_statut = 'accepte' then
    raise exception 'La PAF solidaire est déjà acceptée : modifiez le montant attendu dans le tableau';
  end if;
  statut := case when prix is null then 'refuse'
    when r = 'joueur' and prix = (select solidaire_prix from public.gns where id = g) then 'accepte' else 'propose' end;
  perform set_config('forge.solidaire', 'ok', true);
  update public.paiements set solidaire_statut = statut, solidaire_prix = prix,
      montant_du = case when statut = 'accepte' then prix else montant_du end
    where gn_id = g and user_id = u;
  perform set_config('forge.solidaire', '', true);
  perform public.ajouter_courriel(u, public.email_de(u), '[' || nom_gn || '] Réponse à votre demande',
    case statut when 'accepte'
      then 'L''équipe orga de ' || nom_gn || ' a accepté votre demande. Le montant à payer est dans « Mon inscription ».'
      when 'refuse' then 'L''équipe orga de ' || nom_gn || ' ne peut pas vous proposer de PAF solidaire pour l''instant. Si c''est un frein pour venir, parlez-en avec elle depuis « Questions aux orgas ».'
      else 'L''équipe orga de ' || nom_gn || ' vous propose un tarif. Vous pouvez l''accepter ou non dans « Mon inscription ».' end,
    'solidaire', public.lien_gn(g, 'inscription'), 'Voir mon inscription');
  return statut;
end;
$$;
revoke execute on function public.proposer_solidaire(uuid, uuid, numeric) from public, anon;
grant execute on function public.proposer_solidaire(uuid, uuid, numeric) to authenticated;

-- La personne accepte le tarif proposé, ou renonce (demande retirée, proposition déclinée) : le prix normal s'applique alors
create or replace function public.repondre_solidaire(g uuid, ok boolean)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  p public.paiements;
begin
  perform pg_advisory_xact_lock(hashtext('forge-solidaire-' || g::text));
  select * into p from public.paiements where gn_id = g and user_id = auth.uid();
  if ok and p.solidaire_statut is distinct from 'propose' then
    raise exception 'Aucun tarif ne vous est proposé en ce moment';
  end if;
  if not ok and coalesce(p.solidaire_statut, 'refuse') = 'refuse' then
    raise exception 'Vous n''avez pas de demande en cours';
  end if;
  if p.montant_paye > 0 then
    raise exception 'Vous avez déjà payé : écrivez aux orgas';
  end if;
  perform set_config('forge.solidaire', 'ok', true);
  update public.paiements set
      solidaire_statut = case when ok then 'accepte' end,
      solidaire_prix = case when ok then p.solidaire_prix end,
      -- un montant fixé à la main par l'orga reste, sauf si c'est celui de la PAF solidaire à laquelle on renonce
      montant_du = case when ok then p.solidaire_prix when p.solidaire_statut = 'accepte' then null else montant_du end
    where gn_id = g and user_id = auth.uid();
  perform set_config('forge.solidaire', '', true);
end;
$$;
revoke execute on function public.repondre_solidaire(uuid, boolean) from public, anon;
grant execute on function public.repondre_solidaire(uuid, boolean) to authenticated;

-- Une demande en dit long sur la situation de quelqu'un : oubliée 3 mois après le GN (les montants restent, pour les comptes de l'orga)
create or replace function public.nettoyage_solidaire()
returns int
language plpgsql security definer set search_path = public
as $$
declare
  n int;
begin
  perform set_config('forge.solidaire', 'ok', true);
  update public.paiements p set solidaire_statut = null, solidaire_prix = null
    from public.gns g
    where g.id = p.gn_id and p.solidaire_statut is not null and coalesce(g.date_fin, g.date_debut) < current_date - interval '3 months';
  get diagnostics n = row_count;
  perform set_config('forge.solidaire', '', true);
  return n;
end;
$$;
revoke execute on function public.nettoyage_solidaire() from public, anon, authenticated;

-- ---------- Logistique : arrivée, repas, couchage, covoiturage ----------
create table if not exists public.logistique (
  gn_id uuid not null references public.gns(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  arrivee text,
  depart text,
  repas text[] not null default '{}',
  couchage text,
  covoit text check (covoit in ('propose', 'cherche')),
  covoit_ville text,
  covoit_places int check (covoit_places between 0 and 20),
  covoit_contact text,
  -- l'annonce de covoiturage est montrée aux autres inscrits du GN
  covoit_visible boolean not null default false,
  remarques text,
  updated_at timestamptz not null default now(),
  primary key (gn_id, user_id)
);
alter table public.logistique enable row level security;
drop policy if exists "logistique: lecture" on public.logistique;
drop policy if exists "logistique: ajout" on public.logistique;
drop policy if exists "logistique: modification" on public.logistique;
drop policy if exists "logistique: suppression" on public.logistique;
create policy "logistique: lecture" on public.logistique for select
  using (user_id = (select auth.uid()) or gn_id = any((select public.mes_gns('staff'))::uuid[]));
create policy "logistique: ajout" on public.logistique for insert
  with check ((user_id = auth.uid() and public.is_membre(gn_id)) or (public.is_staff(gn_id) and public.participe(gn_id, user_id)));
create policy "logistique: modification" on public.logistique for update using (user_id = auth.uid() or public.is_staff(gn_id))
  with check ((user_id = auth.uid() and public.is_membre(gn_id)) or (public.is_staff(gn_id) and public.participe(gn_id, user_id)));
create policy "logistique: suppression" on public.logistique for delete using (user_id = auth.uid() or public.is_mjplus(gn_id));

-- =====================================================================
--  Lot T : « Venir au GN » plus utile pour les orgas
-- =====================================================================
-- Réglages de la page « Venir au GN » (ORGA+), lisibles des seuls inscrits (pas publics comme gns) :
--   questions   : { arrivee, repas, couchage, covoit, aide } (absent = question posée)
--   adresse, acces, accueil (horaires), a_apporter : infos pratiques montrées aux inscrits (page « Infos pratiques », sans module)
--   date_limite : AAAA-MM-JJ ; verrou : true = plus de modification par les inscrits après cette date
--   capacites   : { "<couchage>": nombre de places }
--   montage, rangement : quand et quoi, montré à ceux qui proposent leur aide
create table if not exists public.logistique_reglages (
  gn_id uuid primary key references public.gns(id) on delete cascade,
  reglages jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.logistique_reglages enable row level security;
drop policy if exists "logistique_reglages: lecture" on public.logistique_reglages;
drop policy if exists "logistique_reglages: gestion" on public.logistique_reglages;
create policy "logistique_reglages: lecture" on public.logistique_reglages for select using (public.is_membre(gn_id) or public.is_staff(gn_id));
create policy "logistique_reglages: gestion" on public.logistique_reglages for all using (public.is_mjplus(gn_id)) with check (public.is_mjplus(gn_id));
drop trigger if exists lecture_seule on public.logistique_reglages;
create trigger lecture_seule before insert or update or delete on public.logistique_reglages for each row execute function public.bloquer_si_clos();

-- rempli_le : date à laquelle la personne a rempli elle-même ses infos (un pointage par l'orga ne compte pas)
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'logistique' and column_name = 'rempli_le') then
    alter table public.logistique add column rempli_le timestamptz;
    update public.logistique set rempli_le = updated_at;
  end if;
end $$;
alter table public.logistique
  add column if not exists arrivee_jour date,
  add column if not exists arrivee_heure time,
  add column if not exists depart_jour date,
  add column if not exists depart_heure time,
  -- aide proposée pour le montage (avant) et le rangement (après), avec ce que la personne sait faire
  add column if not exists aide_avant boolean not null default false,
  add column if not exists aide_apres boolean not null default false,
  add column if not exists aide_note text,
  -- place attribuée par l'orga (« Dortoir 2 », « Tente B »…), montrée à la personne
  add column if not exists place text,
  -- pointage à l'accueil, par l'orga
  add column if not exists arrive_le timestamptz,
  add column if not exists arrive_par uuid references public.profiles(id) on delete set null;

-- Place et pointage réservés aux orgas ; date limite (si l'ORGA+ a verrouillé) pour les inscrits
create or replace function public.protege_logistique()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  limite date;
  verrou boolean;
begin
  if pg_trigger_depth() > 1 or auth.uid() is null then
    return new;
  end if;
  if not public.is_staff(new.gn_id) then
    if tg_op = 'INSERT' then
      new.place := null; new.arrive_le := null; new.arrive_par := null;
    else
      new.place := old.place; new.arrive_le := old.arrive_le; new.arrive_par := old.arrive_par;
    end if;
    select nullif(reglages ->> 'date_limite', '')::date, coalesce((reglages ->> 'verrou')::boolean, false)
      into limite, verrou from public.logistique_reglages where gn_id = new.gn_id;
    if verrou and limite is not null and current_date > limite then
      raise exception 'La date limite pour remplir « Venir au GN » est passée : écrivez à l''orga pour tout changement.';
    end if;
  elsif tg_op = 'INSERT' or new.arrive_le is distinct from old.arrive_le then
    new.arrive_par := case when new.arrive_le is null then null else auth.uid() end;
  end if;
  if new.user_id = auth.uid() then
    new.rempli_le := now();
  elsif tg_op = 'UPDATE' then
    new.rempli_le := old.rempli_le;
  else
    new.rempli_le := null;
  end if;
  return new;
end;
$$;
drop trigger if exists protege_logistique on public.logistique;
create trigger protege_logistique before insert or update on public.logistique for each row execute function public.protege_logistique();

-- Tableau logistique de tous les inscrits (orgas). Régime et téléphone : seulement pour les orgas chargés des inscriptions.
drop function if exists public.logistique_gn(uuid);
create or replace function public.logistique_gn(g uuid)
returns table (user_id uuid, prenom text, nom text, role text, liste_attente boolean, arrivee text, depart text, repas text[],
               couchage text, covoit text, covoit_ville text, covoit_places int, covoit_contact text, remarques text, regime text, rempli boolean,
               arrivee_jour date, arrivee_heure time, depart_jour date, depart_heure time, aide_avant boolean, aide_apres boolean,
               aide_note text, place text, arrive_le timestamptz, telephone text)
language sql stable security definer set search_path = public
as $$
  select pa.user_id, pr.prenom, pr.nom, pa.role, pa.liste_attente, l.arrivee, l.depart, coalesce(l.repas, '{}'), l.couchage,
         l.covoit, l.covoit_ville, l.covoit_places, l.covoit_contact, l.remarques,
         case when acces.ok then c.regime end, l.rempli_le is not null,
         l.arrivee_jour, l.arrivee_heure, l.depart_jour, l.depart_heure, coalesce(l.aide_avant, false), coalesce(l.aide_apres, false),
         l.aide_note, l.place, l.arrive_le,
         case when acces.ok then c.telephone end
  from public.participations pa
  join public.profiles pr on pr.id = pa.user_id
  left join public.logistique l on l.gn_id = pa.gn_id and l.user_id = pa.user_id
  left join public.coordonnees c on c.id = pa.user_id
  cross join (select public.is_super_admin() or (public.a_droit(g, 'inscriptions') and public.coordonnees_ouvertes(g)) as ok) acces
  where pa.gn_id = g and public.is_staff(g)
  order by pr.nom, pr.prenom;
$$;
revoke execute on function public.logistique_gn(uuid) from public, anon;
grant execute on function public.logistique_gn(uuid) to authenticated;

-- Annonces de covoiturage visibles des inscrits (seulement celles que leurs auteurs ont rendues visibles)
drop function if exists public.covoiturages(uuid);
create or replace function public.covoiturages(g uuid)
returns table (user_id uuid, prenom text, nom text, covoit text, covoit_ville text, covoit_places int, covoit_contact text, arrivee text,
               arrivee_jour date, arrivee_heure time, depart_jour date, depart_heure time)
language sql stable security definer set search_path = public
as $$
  select l.user_id, public.prenom_montre(pr, public.is_staff(g)), left(public.nom_montre(pr, public.is_staff(g)), 1) || '.', l.covoit, l.covoit_ville, l.covoit_places, l.covoit_contact, l.arrivee,
         l.arrivee_jour, l.arrivee_heure, l.depart_jour, l.depart_heure
  from public.logistique l join public.profiles pr on pr.id = l.user_id
  where l.gn_id = g and l.covoit is not null and l.covoit_visible and public.participe(g, l.user_id)
    and public.module_actif(g, 'logistique') and public.is_membre(g)
  order by l.covoit_ville;
$$;
revoke execute on function public.covoiturages(uuid) from public, anon;
grant execute on function public.covoiturages(uuid) to authenticated;

-- Nombre d'inscrits par couchage (pour afficher les places restantes aux inscrits, sans dire qui)
create or replace function public.logistique_comptes(g uuid)
returns table (couchage text, nb int)
language sql stable security definer set search_path = public
as $$
  select l.couchage, count(*)::int
  from public.logistique l join public.participations pa on pa.gn_id = l.gn_id and pa.user_id = l.user_id and not pa.liste_attente
  where l.gn_id = g and l.couchage is not null and (public.is_membre(g) or public.is_staff(g))
  group by l.couchage;
$$;
revoke execute on function public.logistique_comptes(uuid) from public, anon;
grant execute on function public.logistique_comptes(uuid) to authenticated;

-- Tâche automatique « Venir au GN rempli »
alter table public.taches drop constraint if exists taches_verification_check;
alter table public.taches add constraint taches_verification_check
  check (verification in ('manuelle', 'profil_complet', 'inscription_validee', 'fiche_envoyee', 'fiche_validee', 'bg_recu', 'logistique_remplie'));
create or replace function public.tache_faite(t public.taches, u uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select case t.verification
    when 'manuelle' then exists (select 1 from public.taches_faites f where f.tache_id = t.id and f.joueur_id = u)
    when 'profil_complet' then exists (
      select 1 from public.profiles p join public.coordonnees c on c.id = p.id
      where p.id = u and coalesce(p.prenom, '') <> '' and coalesce(p.nom, '') <> '' and c.date_naissance is not null
        and coalesce(c.telephone, '') <> '' and coalesce(c.urgence_nom, '') <> '' and coalesce(c.urgence_telephone, '') <> '')
    when 'inscription_validee' then exists (select 1 from public.participations pa where pa.gn_id = t.gn_id and pa.user_id = u and pa.inscription_valide_le is not null)
    when 'fiche_envoyee' then exists (select 1 from public.personnages x where x.gn_id = t.gn_id and x.joueur_id = u and x.statut <> 'brouillon')
    when 'fiche_validee' then exists (select 1 from public.personnages x where x.gn_id = t.gn_id and x.joueur_id = u and x.statut = 'valide')
    when 'bg_recu' then exists (select 1 from public.bg_fichiers b where b.gn_id = t.gn_id and b.joueur_id = u and b.valide_referent_le is not null and b.valide_mjplus_le is not null)
    when 'logistique_remplie' then exists (select 1 from public.logistique l where l.gn_id = t.gn_id and l.user_id = u and l.rempli_le is not null)
    else false
  end;
$$;

-- ---------- Trombinoscope (avec l'accord de chacun) ----------
create or replace function public.trombinoscope(g uuid)
returns table (user_id uuid, prenom text, nom text, role text, photo_chemin text, perso text)
language sql stable security definer set search_path = public
as $$
  select pa.user_id, public.prenom_montre(pr, public.is_staff(g)), public.nom_montre(pr, public.is_staff(g)), pa.role, pr.photo_chemin, pe.nom
  from public.participations pa
  join public.profiles pr on pr.id = pa.user_id
  left join public.personnages pe on pe.gn_id = pa.gn_id and pe.joueur_id = pa.user_id
  where pa.gn_id = g and pa.trombi_accord and not pa.liste_attente
    and public.module_actif(g, 'trombi') and public.is_membre(g)
  order by 2, 3;
$$;
revoke execute on function public.trombinoscope(uuid) from public, anon;
grant execute on function public.trombinoscope(uuid) to authenticated;

-- La photo de cible est visible de la personne connectée par le trombinoscope d'un GN commun
create or replace function public.photo_trombi(cible uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.participations pa
    where pa.user_id = cible and pa.trombi_accord and not pa.liste_attente
      and public.module_actif(pa.gn_id, 'trombi') and public.is_membre(pa.gn_id)
  );
$$;

-- ---------- Retours après le jeu ----------
-- Un retour par personne et par GN, une fois le jeu passé. anonyme : les orgas ne voient pas qui l'a écrit.
-- citation_ok : la personne accepte qu'un extrait soit cité sur la page souvenir.
create table if not exists public.retours (
  id uuid primary key default gen_random_uuid(),
  gn_id uuid not null references public.gns(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  note int check (note between 1 and 5),
  reponses jsonb not null default '{}'::jsonb,
  anonyme boolean not null default false,
  citation_ok boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gn_id, user_id)
);
alter table public.retours enable row level security;
drop policy if exists "retours: lecture" on public.retours;
drop policy if exists "retours: écriture" on public.retours;
drop policy if exists "retours: modification" on public.retours;
drop policy if exists "retours: suppression" on public.retours;
create or replace function public.retour_ouvert(g uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.module_actif(g, 'retours') and public.is_membre(g) and exists (
    select 1 from public.gns where id = g and (statut = 'archive' or coalesce(date_fin, date_debut) < current_date));
$$;
-- chacun ne lit que son propre retour ; les orgas passent par retours_gn (qui cache les auteurs anonymes)
create policy "retours: lecture" on public.retours for select using (user_id = auth.uid());
create policy "retours: écriture" on public.retours for insert with check (user_id = auth.uid() and public.retour_ouvert(gn_id));
create policy "retours: modification" on public.retours for update using (user_id = auth.uid() and public.retour_ouvert(gn_id));
create policy "retours: suppression" on public.retours for delete using (user_id = auth.uid() or public.is_mjplus(gn_id));

-- auteur : vrai nom (pour les ORGA+) ; auteur_public : pseudo choisi ou prénom, pour citer un retour sur la page souvenir
drop function if exists public.retours_gn(uuid);
create or replace function public.retours_gn(g uuid)
returns table (id uuid, auteur text, auteur_public text, role text, note int, reponses jsonb, anonyme boolean, citation_ok boolean, created_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select r.id, case when r.anonyme then null else trim(coalesce(pr.prenom, '') || ' ' || coalesce(pr.nom, '')) end,
         case when r.anonyme then null else public.prenom_montre(pr) end,
         case when r.anonyme then null else pa.role end, r.note, r.reponses, r.anonyme, r.citation_ok, r.created_at
  from public.retours r
  join public.profiles pr on pr.id = r.user_id
  left join public.participations pa on pa.gn_id = r.gn_id and pa.user_id = r.user_id
  where r.gn_id = g and public.is_mjplus(g)
  order by r.created_at desc;
$$;
revoke execute on function public.retours_gn(uuid) from public, anon;
grant execute on function public.retours_gn(uuid) to authenticated;

-- Lecture seule des GN terminés et journal des orgas pour les nouvelles tables
-- (les retours restent ouverts après la clôture : c'est justement le moment de les écrire)
do $$
declare t text;
begin
  foreach t in array array['liens_persos', 'paiements', 'logistique'] loop
    execute format('drop trigger if exists lecture_seule on public.%I', t);
    execute format('create trigger lecture_seule before insert or update or delete on public.%I for each row execute function public.bloquer_si_clos()', t);
    execute format('drop trigger if exists journal on public.%I', t);
    execute format('create trigger journal after insert or update or delete on public.%I for each row execute function public.journaliser()', t);
  end loop;
end $$;

-- Photos de la page souvenir retirées (ou GN supprimé) : effacées du stockage par le serveur
create or replace function public.noter_photos_souvenir()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.fichiers_a_supprimer (bucket, chemin)
    select 'documents', a.chemin
    from jsonb_array_elements(coalesce(old.souvenir -> 'photos', '[]'::jsonb)) x, lateral (select x ->> 'chemin' as chemin) a
    where a.chemin is not null
      and (tg_op = 'DELETE' or not exists (
        select 1 from jsonb_array_elements(coalesce(new.souvenir -> 'photos', '[]'::jsonb)) y where y ->> 'chemin' = a.chemin));
  return null;
end;
$$;
drop trigger if exists fichier_souvenir on public.gns;
create trigger fichier_souvenir after delete or update of souvenir on public.gns
  for each row execute function public.noter_photos_souvenir();

-- Index pour la suppression d'un compte (les lignes de la personne dans chaque table)
create index if not exists referents_joueur on public.referents(joueur_id);
create index if not exists secrets_mj_joueur on public.secrets_mj(joueur_id);
create index if not exists taches_faites_joueur on public.taches_faites(joueur_id);
create index if not exists fiches_pnj_user on public.fiches_pnj(user_id);
create index if not exists paiements_user on public.paiements(user_id);
create index if not exists logistique_user on public.logistique(user_id);
create index if not exists retours_user on public.retours(user_id);
create index if not exists liens_persos_de on public.liens_persos(de);
create index if not exists liens_persos_vers on public.liens_persos(vers);

-- Fonctions internes (appelées seulement par d'autres fonctions de la base) : fermées au site.
-- Sans cela, n'importe qui pouvait par exemple faire envoyer un e-mail aux orgas (prevenir_equipe).
revoke execute on function public.prevenir_equipe(public.demandes, text, text) from public, anon, authenticated;
revoke execute on function public.lien_demande(public.demandes, boolean) from public, anon, authenticated;
revoke execute on function public.lien_gn(uuid, text) from public, anon, authenticated;
revoke execute on function public.tache_faite(public.taches, uuid) from public, anon, authenticated;
revoke execute on function public.compte_protege(uuid) from public, anon, authenticated;
revoke execute on function public.controle_validations(uuid, uuid, timestamptz, timestamptz, timestamptz, timestamptz) from public, anon, authenticated;

-- =====================================================================
--  Pour devenir super admin : inscrivez-vous sur le site, puis lancez
--  ici (en remplaçant l'email) :
--
--  update public.profiles set super_admin = true
--  where id = (select id from auth.users where email = 'votre@email.fr');
-- =====================================================================

-- =====================================================================
--  Vitrines (lot L) : page dédiée de chaque partenaire et de chaque association.
--  Le super admin crée la vitrine et nomme ses gérants (comptes « partenaire » ou
--  « association »). Les gérants modifient un brouillon et le soumettent ; rien
--  n'est publié avant la validation du super admin (chaque modification est validée).
--  Une association peut recevoir du super admin le droit de créer ses propres GN.
-- =====================================================================
alter table public.partenaires add column if not exists genre text not null default 'partenaire'
  check (genre in ('partenaire', 'association'));
alter table public.partenaires add column if not exists slug text check (slug ~ '^[a-z0-9-]{2,80}$');
alter table public.partenaires add column if not exists banniere_chemin text;
alter table public.partenaires add column if not exists accent text check (accent ~ '^#[0-9a-fA-F]{6}$');
-- contenu de la page : { zone, liens: [{libelle, url}], photos: [chemin], evenements: [{titre, type, date_debut,
--   date_fin, lieu, url, description}], bureau: [{nom, role}], email_contact, discord_url, adhesion_url, don_url }
alter table public.partenaires add column if not exists contenu jsonb not null default '{}'::jsonb;
-- association seulement : le super admin lui permet de créer elle-même ses GN
alter table public.partenaires add column if not exists peut_creer_gn boolean not null default false;
-- dernière version validée par le super admin
alter table public.partenaires add column if not exists valide_le timestamptz;
-- présentation plus longue sur la page dédiée
alter table public.partenaires drop constraint if exists partenaires_description_check;
alter table public.partenaires add constraint partenaires_description_check check (length(description) <= 5000);
create unique index if not exists partenaires_slug on public.partenaires(slug);

-- Adresse lisible de la page (vitrine.html?v=atelier-dupont), tirée du nom
create or replace function public.slug_depuis(nom text)
returns text
language sql immutable
as $$
  select left(trim(both '-' from regexp_replace(lower(translate(coalesce(nom, ''),
    'ÀÁÂÃÄÅàáâãäåÇçÈÉÊËèéêëÌÍÎÏìíîïÑñÒÓÔÕÖØòóôõöøÙÚÛÜùúûüÝýÿŒœÆæ''',
    'AAAAAAaaaaaaCcEEEEeeeeIIIIiiiiNnOOOOOOooooooUUUUuuuuYyyOoAa-')), '[^a-z0-9]+', '-', 'g')), 60);
$$;

create or replace function public.slug_partenaire()
returns trigger
language plpgsql
as $$
declare
  base text;
  essai text;
  n int := 1;
begin
  if new.slug is null or new.slug = '' then
    base := coalesce(nullif(public.slug_depuis(new.nom), ''), 'vitrine');
    if length(base) < 2 then base := base || '-v'; end if;
    essai := base;
    while exists (select 1 from public.partenaires where slug = essai and id <> new.id) loop
      n := n + 1;
      essai := base || '-' || n;
    end loop;
    new.slug := essai;
  end if;
  return new;
end;
$$;
drop trigger if exists slug_partenaire on public.partenaires;
create trigger slug_partenaire before insert or update on public.partenaires
  for each row execute function public.slug_partenaire();
update public.partenaires set slug = null where slug is null; -- remplit l'adresse des partenaires existants

-- Gérants d'une vitrine (plusieurs possibles : bureau d'une asso, associés d'une boutique)
create table if not exists public.vitrine_gerants (
  vitrine_id uuid not null references public.partenaires(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (vitrine_id, user_id)
);
create index if not exists vitrine_gerants_user on public.vitrine_gerants(user_id);
alter table public.vitrine_gerants enable row level security;

create or replace function public.gere_vitrine(v uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.vitrine_gerants where vitrine_id = v and user_id = auth.uid());
$$;

drop policy if exists "gerants: lecture" on public.vitrine_gerants;
create policy "gerants: lecture" on public.vitrine_gerants for select
  using (user_id = auth.uid() or public.gere_vitrine(vitrine_id) or public.is_super_admin());
drop policy if exists "gerants: super admin" on public.vitrine_gerants;
create policy "gerants: super admin" on public.vitrine_gerants
  for all using (public.is_super_admin()) with check (public.is_super_admin());

-- Les gérants voient aussi leur vitrine quand elle est masquée de l'annuaire
drop policy if exists "partenaires: lecture" on public.partenaires;
create policy "partenaires: lecture" on public.partenaires for select
  using (actif or public.is_super_admin() or public.gere_vitrine(id));

-- Brouillon d'une vitrine : la prochaine version, en cours d'écriture ou soumise au super admin.
-- La version en ligne (table partenaires) reste affichée tant que le brouillon n'est pas validé.
create table if not exists public.vitrine_brouillons (
  vitrine_id uuid primary key references public.partenaires(id) on delete cascade,
  -- nom, categorie, ville, site_url, accroche, description, logo_chemin, banniere_chemin, accent, contenu
  donnees jsonb not null,
  statut text not null default 'brouillon' check (statut in ('brouillon', 'soumis', 'refuse')),
  motif_refus text,
  soumis_le timestamptz,
  soumis_par uuid references public.profiles(id) on delete set null,
  traite_le timestamptz,
  updated_at timestamptz not null default now(),
  updated_par uuid references public.profiles(id) on delete set null
);
create index if not exists vitrine_brouillons_statut on public.vitrine_brouillons(statut, soumis_le);
alter table public.vitrine_brouillons enable row level security;
drop policy if exists "brouillons: lecture" on public.vitrine_brouillons;
create policy "brouillons: lecture" on public.vitrine_brouillons for select
  using (public.gere_vitrine(vitrine_id) or public.is_super_admin());
-- pas d'écriture directe : tout passe par enregistrer_vitrine, valider_vitrine, refuser_vitrine…
revoke insert, update, delete on public.vitrine_brouillons from anon, authenticated;

-- Le GN peut être rattaché à son association organisatrice (affichée sur la page du GN)
alter table public.gns add column if not exists association_id uuid references public.partenaires(id) on delete set null;
create index if not exists gns_association on public.gns(association_id);

-- Images d'une version de vitrine (logo, bannière, photos)
create or replace function public.images_vitrine(d jsonb)
returns text[]
language sql immutable
as $$
  select coalesce(array_agg(c) filter (where c is not null and c <> ''), '{}') from (
    select d ->> 'logo_chemin' as c
    union all select d ->> 'banniere_chemin'
    union all select jsonb_array_elements_text(case when jsonb_typeof(d -> 'contenu' -> 'photos') = 'array'
                                                    then d -> 'contenu' -> 'photos' else '[]'::jsonb end)
  ) t;
$$;

-- Version en ligne d'une vitrine, au même format qu'un brouillon
create or replace function public.vitrine_en_ligne(v uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('nom', nom, 'categorie', categorie, 'ville', ville, 'site_url', site_url,
    'accroche', accroche, 'description', description, 'logo_chemin', logo_chemin,
    'banniere_chemin', banniere_chemin, 'accent', accent, 'contenu', contenu)
  from public.partenaires where id = v;
$$;
revoke execute on function public.vitrine_en_ligne(uuid) from public, anon, authenticated;

-- Note pour effacement les images qui ne servent plus ni à la version en ligne ni au brouillon
create or replace function public.oublier_images_vitrine(v uuid, anciennes text[])
returns void
language plpgsql security definer set search_path = public
as $$
declare
  gardees text[] := public.images_vitrine(coalesce(public.vitrine_en_ligne(v), '{}'::jsonb))
    || public.images_vitrine(coalesce((select donnees from public.vitrine_brouillons where vitrine_id = v), '{}'::jsonb));
begin
  insert into public.fichiers_a_supprimer (bucket, chemin)
    select distinct 'documents', c from unnest(coalesce(anciennes, '{}')) c
    where not (c = any(gardees)) and c like 'forge/vitrines/' || v || '/%';
end;
$$;
-- revue du 21/12 : appelée seulement par enregistrer/abandonner/valider_vitrine (qui vérifient les droits) ;
-- ouverte au public, elle permettait à n'importe qui de faire effacer les images d'une vitrine
revoke execute on function public.oublier_images_vitrine(uuid, text[]) from public, anon, authenticated;

-- Vérifie et nettoie une version proposée par un gérant ; renvoie la version propre
create or replace function public.verifier_vitrine(v uuid, d jsonb)
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  p public.partenaires;
  c jsonb := coalesce(d -> 'contenu', '{}'::jsonb);
  dossier text := 'forge/vitrines/' || v || '/';
  en_ligne text[];
  x jsonb;
  img text;
  url_ok constant text := '^https?://[^\s<>"]+$';
  liens jsonb := '[]'; evenements jsonb := '[]'; bureau jsonb := '[]'; photos jsonb := '[]';
  r jsonb;
begin
  select * into p from public.partenaires where id = v;
  if p.id is null then
    raise exception 'Vitrine introuvable';
  end if;
  en_ligne := public.images_vitrine(public.vitrine_en_ligne(v));
  if length(trim(coalesce(d ->> 'nom', ''))) not between 1 and 120 then
    raise exception 'Le nom est obligatoire (120 caractères maximum)';
  end if;
  if coalesce(d ->> 'categorie', 'autre') not in ('artisan', 'costumier', 'lieu', 'boutique', 'association', 'affilie', 'autre') then
    raise exception 'Catégorie inconnue';
  end if;
  if length(coalesce(d ->> 'accroche', '')) > 160 then raise exception 'Accroche trop longue : 160 caractères maximum'; end if;
  if length(coalesce(d ->> 'description', '')) > 5000 then raise exception 'Présentation trop longue : 5 000 caractères maximum'; end if;
  if length(coalesce(d ->> 'ville', '')) > 120 then raise exception 'Ville trop longue'; end if;
  if coalesce(d ->> 'site_url', '') <> '' and d ->> 'site_url' !~ url_ok then
    raise exception 'Le site doit commencer par https://';
  end if;
  if coalesce(d ->> 'accent', '') <> '' and d ->> 'accent' !~ '^#[0-9a-fA-F]{6}$' then
    raise exception 'Couleur invalide';
  end if;
  -- les images viennent du dossier de la vitrine (ou sont celles déjà en ligne)
  foreach img in array public.images_vitrine(d) loop
    if not (img like dossier || '%' or img = any(en_ligne)) or img like '%..%' then
      raise exception 'Image non autorisée';
    end if;
  end loop;
  if length(coalesce(c ->> 'zone', '')) > 200 then raise exception 'Zone géographique trop longue'; end if;
  foreach r in array array[c -> 'liens', c -> 'evenements', c -> 'bureau', c -> 'photos'] loop
    if r is not null and jsonb_typeof(r) <> 'array' then raise exception 'Contenu invalide'; end if;
  end loop;
  if jsonb_array_length(coalesce(c -> 'liens', '[]')) > 10 then raise exception 'Pas plus de 10 liens'; end if;
  for x in select * from jsonb_array_elements(coalesce(c -> 'liens', '[]')) loop
    if coalesce(x ->> 'url', '') !~ url_ok then raise exception 'Chaque lien doit commencer par https://'; end if;
    liens := liens || jsonb_build_array(jsonb_build_object('libelle', left(coalesce(nullif(trim(x ->> 'libelle'), ''), x ->> 'url'), 60), 'url', x ->> 'url'));
  end loop;
  if jsonb_array_length(coalesce(c -> 'photos', '[]')) > 12 then raise exception 'Pas plus de 12 photos'; end if;
  photos := coalesce(c -> 'photos', '[]');
  if jsonb_array_length(coalesce(c -> 'evenements', '[]')) > 40 then raise exception 'Pas plus de 40 événements'; end if;
  for x in select * from jsonb_array_elements(coalesce(c -> 'evenements', '[]')) loop
    if length(trim(coalesce(x ->> 'titre', ''))) not between 1 and 120 then raise exception 'Chaque événement a besoin d''un titre (120 caractères maximum)'; end if;
    if coalesce(x ->> 'date_debut', '') !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'Chaque événement a besoin d''une date de début'; end if;
    if coalesce(x ->> 'date_fin', '') <> '' and (x ->> 'date_fin' !~ '^\d{4}-\d{2}-\d{2}$' or x ->> 'date_fin' < x ->> 'date_debut') then
      raise exception 'Date de fin invalide pour « % »', x ->> 'titre';
    end if;
    if coalesce(x ->> 'url', '') <> '' and x ->> 'url' !~ url_ok then raise exception 'Le lien d''un événement doit commencer par https://'; end if;
    evenements := evenements || jsonb_build_array(jsonb_build_object(
      'titre', trim(x ->> 'titre'),
      'type', case when x ->> 'type' in ('festival', 'gn', 'salon', 'fete', 'marche', 'autre') then x ->> 'type' else 'autre' end,
      'date_debut', x ->> 'date_debut', 'date_fin', nullif(x ->> 'date_fin', ''),
      'lieu', left(nullif(trim(x ->> 'lieu'), ''), 120), 'url', nullif(x ->> 'url', ''),
      'description', left(nullif(trim(x ->> 'description'), ''), 300)));
  end loop;
  if jsonb_array_length(coalesce(c -> 'bureau', '[]')) > 20 then raise exception 'Pas plus de 20 membres du bureau'; end if;
  for x in select * from jsonb_array_elements(coalesce(c -> 'bureau', '[]')) loop
    if length(trim(coalesce(x ->> 'nom', ''))) not between 1 and 80 then raise exception 'Chaque membre du bureau a besoin d''un nom'; end if;
    bureau := bureau || jsonb_build_array(jsonb_build_object('nom', trim(x ->> 'nom'), 'role', left(nullif(trim(x ->> 'role'), ''), 60)));
  end loop;
  if coalesce(c ->> 'email_contact', '') <> '' and c ->> 'email_contact' !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Adresse e-mail de contact invalide';
  end if;
  if coalesce(c ->> 'discord_url', '') <> '' and c ->> 'discord_url' !~ '^https://[^\s<>"]+$' then raise exception 'Le lien Discord doit commencer par https://'; end if;
  if coalesce(c ->> 'adhesion_url', '') <> '' and c ->> 'adhesion_url' !~ url_ok then raise exception 'Le lien d''adhésion doit commencer par https://'; end if;
  if coalesce(c ->> 'don_url', '') <> '' and c ->> 'don_url' !~ url_ok then raise exception 'Le lien de dons doit commencer par https://'; end if;
  return jsonb_build_object(
    'nom', trim(d ->> 'nom'), 'categorie', coalesce(d ->> 'categorie', p.categorie),
    'ville', nullif(trim(coalesce(d ->> 'ville', '')), ''), 'site_url', nullif(d ->> 'site_url', ''),
    'accroche', nullif(trim(coalesce(d ->> 'accroche', '')), ''), 'description', nullif(trim(coalesce(d ->> 'description', '')), ''),
    'logo_chemin', nullif(d ->> 'logo_chemin', ''), 'banniere_chemin', nullif(d ->> 'banniere_chemin', ''),
    'accent', nullif(d ->> 'accent', ''),
    'contenu', jsonb_strip_nulls(jsonb_build_object(
      'zone', nullif(trim(coalesce(c ->> 'zone', '')), ''), 'liens', liens, 'photos', photos,
      'evenements', evenements, 'bureau', bureau,
      'email_contact', nullif(c ->> 'email_contact', ''), 'discord_url', nullif(c ->> 'discord_url', ''),
      'adhesion_url', nullif(c ->> 'adhesion_url', ''), 'don_url', nullif(c ->> 'don_url', ''))));
end;
$$;
revoke execute on function public.verifier_vitrine(uuid, jsonb) from public, anon, authenticated;

-- Prévient par e-mail les gérants d'une vitrine
create or replace function public.prevenir_gerants(v uuid, sujet text, corps text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  g record;
begin
  for g in select vg.user_id from public.vitrine_gerants vg where vg.vitrine_id = v loop
    perform public.ajouter_courriel(g.user_id, public.email_de(g.user_id), sujet, corps, 'vitrine',
      'espace.html#ma-vitrine/' || v, 'Ouvrir ma vitrine');
  end loop;
end;
$$;
revoke execute on function public.prevenir_gerants(uuid, text, text) from public, anon, authenticated;

-- Le gérant enregistre son brouillon, et le soumet au super admin s'il le demande
create or replace function public.enregistrer_vitrine(v uuid, d jsonb, soumettre boolean default false)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  propre jsonb;
  avant jsonb := (select donnees from public.vitrine_brouillons where vitrine_id = v);
  nom_v text := (select nom from public.partenaires where id = v);
  sa record;
begin
  if not (public.gere_vitrine(v) or public.is_super_admin()) then
    raise exception 'Seuls les gérants de cette vitrine peuvent la modifier';
  end if;
  propre := public.verifier_vitrine(v, d);
  insert into public.vitrine_brouillons as b (vitrine_id, donnees, statut, motif_refus, soumis_le, soumis_par, updated_at, updated_par)
    values (v, propre, case when soumettre then 'soumis' else 'brouillon' end, null,
            case when soumettre then now() end, case when soumettre then auth.uid() end, now(), auth.uid())
  on conflict (vitrine_id) do update set donnees = excluded.donnees, statut = excluded.statut,
    -- le motif d'un refus reste lisible tant que le gérant n'a pas soumis à nouveau
    motif_refus = case when soumettre then null else b.motif_refus end,
    soumis_le = excluded.soumis_le, soumis_par = excluded.soumis_par,
    updated_at = now(), updated_par = auth.uid();
  perform public.oublier_images_vitrine(v, public.images_vitrine(coalesce(avant, '{}'::jsonb)));
  if soumettre then
    for sa in select p.id from public.profiles p where p.super_admin loop
      perform public.ajouter_courriel(sa.id, public.email_de(sa.id), 'Vitrine à valider : ' || nom_v,
        'La vitrine « ' || nom_v || ' » a été modifiée et attend votre validation.', 'vitrine',
        'espace.html#vitrines/' || v, 'Voir les changements');
    end loop;
  end if;
  return case when soumettre then 'soumis' else 'brouillon' end;
end;
$$;

-- Le gérant abandonne son brouillon : on revient à la version en ligne
create or replace function public.abandonner_vitrine(v uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  avant jsonb;
begin
  if not (public.gere_vitrine(v) or public.is_super_admin()) then
    raise exception 'Seuls les gérants de cette vitrine peuvent la modifier';
  end if;
  delete from public.vitrine_brouillons where vitrine_id = v returning donnees into avant;
  perform public.oublier_images_vitrine(v, public.images_vitrine(coalesce(avant, '{}'::jsonb)));
end;
$$;

-- Le super admin valide : le brouillon devient la version en ligne
create or replace function public.valider_vitrine(v uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  b public.vitrine_brouillons;
  avant jsonb := public.vitrine_en_ligne(v);
  d jsonb;
begin
  if not public.is_super_admin() then
    raise exception 'Réservé à l’admin ForgeRôle';
  end if;
  select * into b from public.vitrine_brouillons where vitrine_id = v for update;
  if b.vitrine_id is null then
    raise exception 'Rien à valider pour cette vitrine';
  end if;
  d := public.verifier_vitrine(v, b.donnees);
  update public.partenaires set nom = d ->> 'nom', categorie = d ->> 'categorie', ville = d ->> 'ville',
    site_url = d ->> 'site_url', accroche = d ->> 'accroche', description = d ->> 'description',
    logo_chemin = d ->> 'logo_chemin', banniere_chemin = d ->> 'banniere_chemin', accent = d ->> 'accent',
    contenu = d -> 'contenu', valide_le = now(), updated_at = now()
  where id = v;
  delete from public.vitrine_brouillons where vitrine_id = v;
  -- l'ancien logo est noté par le déclencheur fichier_partenaire ; ici la bannière et les photos
  perform public.oublier_images_vitrine(v, array_remove(public.images_vitrine(avant), avant ->> 'logo_chemin'));
  perform public.prevenir_gerants(v, 'Votre vitrine est en ligne',
    'Bonne nouvelle : les modifications de « ' || (d ->> 'nom') || ' » ont été validées et sont maintenant visibles sur ForgeRôle.');
end;
$$;

-- Le super admin refuse, avec un motif que le gérant lira
create or replace function public.refuser_vitrine(v uuid, motif text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Réservé à l’admin ForgeRôle';
  end if;
  motif := trim(coalesce(motif, ''));
  if motif = '' then
    raise exception 'Indiquez le motif du refus : le gérant en a besoin pour corriger';
  end if;
  update public.vitrine_brouillons set statut = 'refuse', motif_refus = left(motif, 2000), traite_le = now()
    where vitrine_id = v and statut = 'soumis';
  if not found then
    raise exception 'Cette vitrine n''attend pas de validation';
  end if;
  perform public.prevenir_gerants(v, 'Votre vitrine n''a pas été validée',
    'Les modifications de « ' || (select nom from public.partenaires where id = v) || ' » n''ont pas été validées.' || chr(10) || chr(10)
    || 'Motif : ' || motif || chr(10) || chr(10) || 'Vous pouvez corriger votre brouillon et le soumettre à nouveau.');
end;
$$;

-- Images d'une vitrine supprimée (le logo est déjà noté par fichier_partenaire)
create or replace function public.noter_images_partenaire()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  ancien jsonb := jsonb_build_object('banniere_chemin', old.banniere_chemin, 'contenu', old.contenu);
  nouveau text[] := case when tg_op = 'UPDATE'
    then public.images_vitrine(jsonb_build_object('logo_chemin', new.logo_chemin, 'banniere_chemin', new.banniere_chemin, 'contenu', new.contenu))
    else '{}' end;
begin
  insert into public.fichiers_a_supprimer (bucket, chemin)
    select 'documents', c from unnest(public.images_vitrine(ancien)) c
    where not (c = any(nouveau))
      -- une image encore utilisée par le brouillon reste (validation à venir)
      and (tg_op = 'DELETE' or not (c = any(public.images_vitrine(coalesce(
        (select donnees from public.vitrine_brouillons where vitrine_id = old.id), '{}'::jsonb)))));
  return null;
end;
$$;
drop trigger if exists images_partenaire on public.partenaires;
create trigger images_partenaire after delete or update of banniere_chemin, contenu on public.partenaires
  for each row execute function public.noter_images_partenaire();
-- brouillon supprimé avec sa vitrine : ses images aussi
create or replace function public.noter_images_brouillon()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if not exists (select 1 from public.partenaires where id = old.vitrine_id) then
    insert into public.fichiers_a_supprimer (bucket, chemin)
      select 'documents', c from unnest(public.images_vitrine(old.donnees)) c where c like 'forge/vitrines/%';
  end if;
  return null;
end;
$$;
drop trigger if exists images_brouillon on public.vitrine_brouillons;
create trigger images_brouillon after delete on public.vitrine_brouillons
  for each row execute function public.noter_images_brouillon();

-- Une association autorisée par le super admin crée ses GN : en brouillon, avec son gérant comme ORGA+
create or replace function public.creer_gn_asso(asso uuid, nom text, slug text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  g uuid;
begin
  if not exists (select 1 from public.partenaires p where p.id = asso and p.genre = 'association' and p.peut_creer_gn)
     or not public.gere_vitrine(asso) then
    raise exception 'Votre association n''a pas le droit de créer des GN : demandez-le à l’admin ForgeRôle';
  end if;
  nom := trim(coalesce(nom, ''));
  if nom = '' then
    raise exception 'Le nom du GN est obligatoire';
  end if;
  insert into public.gns (nom, slug, statut, association_id) values (nom, slug, 'brouillon', asso) returning id into g;
  perform set_config('forge.rejoindre', auth.uid()::text, true);
  insert into public.participations (gn_id, user_id, role, inscription_valide_le) values (g, auth.uid(), 'mjplus', now());
  perform set_config('forge.rejoindre', '', true);
  return g;
end;
$$;

-- Gérant d'une association autorisée à créer ses GN : il peut aussi les publier (ou les repasser en brouillon)
create or replace function public.asso_publie(a uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select a is not null and public.gere_vitrine(a)
    and exists (select 1 from public.partenaires where id = a and genre = 'association' and peut_creer_gn);
$$;

-- GN publiés ou terminés d'une association (pour sa page publique)
create or replace function public.gns_association(a uuid)
returns table (id uuid, slug text, nom text, sous_titre text, date_debut date, date_fin date, lieu text,
               statut text, logo_chemin text, souvenir boolean)
language sql stable security definer set search_path = public
as $$
  select g.id, g.slug, g.nom, g.sous_titre, g.date_debut, g.date_fin, g.lieu, g.statut, g.logo_chemin,
         g.statut = 'archive' and coalesce(g.modules ->> 'souvenir', 'false') = 'true'
  from public.gns g
  where g.association_id = a and g.statut in ('publie', 'archive') and g.desactive_le is null
    and exists (select 1 from public.partenaires p where p.id = a and (p.actif or public.is_super_admin() or public.gere_vitrine(a)))
  order by g.date_debut desc nulls last;
$$;

-- =====================================================================
-- ===== Lot N : charte du GN, référents bien-être, signalements confidentiels
-- =====================================================================

-- ---------- Charte et règlement du GN ----------
-- Chaque publication par un ORGA+ crée une nouvelle version ; les anciennes sont gardées
-- pour savoir exactement quel texte chaque personne a accepté.
create table if not exists public.chartes (
  gn_id uuid not null references public.gns(id) on delete cascade,
  version int not null check (version > 0),
  reglement text,
  securite text,
  mots_securite text,
  consentement text,
  publiee_par uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (gn_id, version)
);
alter table public.chartes enable row level security;
drop policy if exists "chartes: lecture" on public.chartes;
-- texte public comme la page du GN : on le lit avant de s'inscrire
create policy "chartes: lecture" on public.chartes for select using (public.gn_visible(gn_id));

-- Acceptations : qui a accepté quelle version, et quand (trace gardée tant que le GN et le compte existent)
create table if not exists public.charte_acceptations (
  gn_id uuid not null,
  user_id uuid not null references public.profiles(id) on delete cascade,
  version int not null,
  accepte_le timestamptz not null default now(),
  primary key (gn_id, user_id, version),
  foreign key (gn_id, version) references public.chartes(gn_id, version) on delete cascade
);
alter table public.charte_acceptations enable row level security;
drop policy if exists "charte_acceptations: lecture" on public.charte_acceptations;
create policy "charte_acceptations: lecture" on public.charte_acceptations for select
  using (user_id = (select auth.uid()) or gn_id = any((select public.mes_gns('staff'))::uuid[]));

-- Module « Charte et bien-être » du GN (activé sauf si l'ORGA+ le décoche)
create or replace function public.module_securite(g uuid)
returns boolean
language sql stable security definer set search_path = public
as $$ select coalesce((select (modules ->> 'securite')::boolean from public.gns where id = g), true); $$;

create or replace function public.version_charte(g uuid)
returns int
language sql stable security definer set search_path = public
as $$ select max(version) from public.chartes where gn_id = g; $$;

-- Charte en blocs libres (titre + texte), réglés par les ORGA+ et les référents bien-être.
-- Les anciennes colonnes (reglement, securite…) restent lues pour les versions publiées avant.
alter table public.chartes add column if not exists blocs jsonb;

-- Qui rédige la charte : les ORGA+ du GN et ses référents bien-être
create or replace function public.redige_charte(g uuid)
returns boolean
language plpgsql stable security definer set search_path = public
as $$
begin
  -- plpgsql : la table des référents est créée plus bas dans ce fichier
  return public.is_mjplus(g) or exists (select 1 from public.referents_bienetre r join public.gns on gns.id = r.gn_id
                                        where r.gn_id = g and r.user_id = auth.uid() and gns.desactive_le is null);
end;
$$;

drop function if exists public.publier_charte(uuid, text, text, text, text);
-- Publication d'une nouvelle version (rien ne change si les blocs sont identiques)
create or replace function public.publier_charte(g uuid, blocs jsonb)
returns int
language plpgsql security definer set search_path = public
as $$
declare
  v int := public.version_charte(g);
  propres jsonb;
begin
  if not public.redige_charte(g) then
    raise exception 'Réservé aux ORGA+ et aux référents bien-être de ce GN';
  end if;
  if jsonb_typeof(blocs) is distinct from 'array' then
    raise exception 'Charte invalide';
  end if;
  -- blocs nettoyés : titre et texte sans espaces autour, blocs entièrement vides retirés
  select coalesce(jsonb_agg(jsonb_build_object('titre', t, 'texte', x) order by n), '[]'::jsonb) into propres
  from (select n, nullif(trim(coalesce(e ->> 'titre', '')), '') t, nullif(trim(coalesce(e ->> 'texte', '')), '') x
        from jsonb_array_elements(blocs) with ordinality as a(e, n)) q
  where t is not null or x is not null;
  if jsonb_array_length(propres) = 0 then
    raise exception 'La charte est vide : écrivez au moins un bloc';
  end if;
  if jsonb_array_length(propres) > 30 or length(propres::text) > 60000 then
    raise exception 'La charte est trop longue (30 blocs et 50 000 caractères au plus)';
  end if;
  if exists (select 1 from public.chartes c where c.gn_id = g and c.version = v and c.blocs = propres) then
    return v;
  end if;
  insert into public.chartes (gn_id, version, blocs, publiee_par) values (g, coalesce(v, 0) + 1, propres, auth.uid());
  return coalesce(v, 0) + 1;
end;
$$;
revoke execute on function public.publier_charte(uuid, jsonb) from public, anon;
grant execute on function public.publier_charte(uuid, jsonb) to authenticated;

-- La personne connectée accepte la version en cours (avant de s'inscrire, ou quand la charte change)
create or replace function public.accepter_charte(g uuid, v int)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Connectez-vous d''abord';
  end if;
  if not public.gn_visible(g) then
    raise exception 'GN introuvable';
  end if;
  if v is distinct from public.version_charte(g) then
    raise exception 'La charte vient d''être modifiée par l''orga : relisez-la avant de l''accepter';
  end if;
  insert into public.charte_acceptations (gn_id, user_id, version) values (g, auth.uid(), v)
    on conflict do nothing;
end;
$$;
revoke execute on function public.accepter_charte(uuid, int) from public, anon;
grant execute on function public.accepter_charte(uuid, int) to authenticated;

-- Pour l'orga : où en est chaque inscrit (dernière version acceptée)
create or replace function public.acceptations_charte(g uuid)
returns table (user_id uuid, prenom text, nom text, role text, liste_attente boolean, version int, accepte_le timestamptz)
language sql stable security definer set search_path = public
as $$
  select p.user_id, pr.prenom, pr.nom, p.role, p.liste_attente, a.version, a.accepte_le
  from public.participations p
  join public.profiles pr on pr.id = p.user_id
  left join lateral (select x.version, x.accepte_le from public.charte_acceptations x
                     where x.gn_id = g and x.user_id = p.user_id order by x.version desc limit 1) a on true
  where p.gn_id = g and public.is_staff(g)
  order by p.role, pr.nom, pr.prenom;
$$;
revoke execute on function public.acceptations_charte(uuid) from public, anon;
grant execute on function public.acceptations_charte(uuid) to authenticated;

-- ---------- Référents bien-être ----------
-- Nommés par les ORGA+ parmi les membres du GN ; ils reçoivent les signalements confidentiels.
create table if not exists public.referents_bienetre (
  gn_id uuid not null,
  user_id uuid not null,
  contact text check (length(contact) <= 500),
  created_at timestamptz not null default now(),
  primary key (gn_id, user_id),
  foreign key (gn_id, user_id) references public.participations(gn_id, user_id) on delete cascade
);
alter table public.referents_bienetre enable row level security;
drop policy if exists "referents_bienetre: lecture" on public.referents_bienetre;
drop policy if exists "referents_bienetre: ORGA+" on public.referents_bienetre;
drop policy if exists "referents_bienetre: son contact" on public.referents_bienetre;
create policy "referents_bienetre: lecture" on public.referents_bienetre for select using (public.is_membre(gn_id));
create policy "referents_bienetre: ORGA+" on public.referents_bienetre for all
  using (public.is_mjplus(gn_id)) with check (public.is_mjplus(gn_id));
-- le référent écrit lui-même comment le joindre
create or replace function public.contact_referent(g uuid, contact text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  update public.referents_bienetre r set contact = nullif(trim(coalesce(contact_referent.contact, '')), '')
    where r.gn_id = g and r.user_id = auth.uid();
  if not found then
    raise exception 'Vous n''êtes pas référent bien-être de ce GN';
  end if;
end;
$$;
revoke execute on function public.contact_referent(uuid, text) from public, anon;
grant execute on function public.contact_referent(uuid, text) to authenticated;

-- Noms des référents (et contact pour les membres du GN) : publics sur la page du GN
create or replace function public.referents_bienetre_gn(g uuid)
returns table (user_id uuid, prenom text, nom text, contact text)
language sql stable security definer set search_path = public
as $$
  select r.user_id, public.prenom_montre(pr, public.is_staff(g)), public.nom_montre(pr, public.is_staff(g)), case when public.is_membre(g) then r.contact end
  from public.referents_bienetre r join public.profiles pr on pr.id = r.user_id
  where r.gn_id = g and public.gn_visible(g)
  order by 2, 3;
$$;
grant execute on function public.referents_bienetre_gn(uuid) to anon, authenticated;

-- Qui lit les signalements d'un GN : ses référents bien-être ; s'il n'en a aucun, ses ORGA+
-- (le super admin de ForgeRôle n'y a pas accès)
create or replace function public.traite_bienetre(g uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.referents_bienetre r join public.gns on gns.id = r.gn_id
                 where r.gn_id = g and r.user_id = auth.uid() and gns.desactive_le is null)
    or (not exists (select 1 from public.referents_bienetre where gn_id = g)
        and exists (select 1 from public.participations p join public.gns on gns.id = p.gn_id
                    where p.gn_id = g and p.user_id = auth.uid() and p.role = 'mjplus' and gns.desactive_le is null));
$$;

-- ---------- Signalements confidentiels ----------
create table if not exists public.signalements_bienetre (
  id uuid primary key default gen_random_uuid(),
  gn_id uuid not null references public.gns(id) on delete cascade,
  -- vide : signalement anonyme (personne ne peut savoir qui l'a envoyé, ni lui répondre)
  auteur uuid references public.profiles(id) on delete set null,
  anonyme boolean not null default false,
  moment text not null check (moment in ('avant', 'pendant', 'apres')),
  message text not null check (length(message) between 1 and 5000),
  statut text not null default 'nouveau' check (statut in ('nouveau', 'en_cours', 'traite')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists signalements_bienetre_gn on public.signalements_bienetre(gn_id, created_at desc);
alter table public.signalements_bienetre enable row level security;
drop policy if exists "signalements_bienetre: lecture" on public.signalements_bienetre;
create policy "signalements_bienetre: lecture" on public.signalements_bienetre for select
  using ((auteur = auth.uid() and not anonyme) or public.traite_bienetre(gn_id));

create table if not exists public.signalement_messages (
  id uuid primary key default gen_random_uuid(),
  signalement_id uuid not null references public.signalements_bienetre(id) on delete cascade,
  auteur uuid references public.profiles(id) on delete set null,
  du_referent boolean not null,
  texte text not null check (length(texte) between 1 and 5000),
  created_at timestamptz not null default now()
);
create index if not exists signalement_messages_s on public.signalement_messages(signalement_id, created_at);
alter table public.signalement_messages enable row level security;
drop policy if exists "signalement_messages: lecture" on public.signalement_messages;
create policy "signalement_messages: lecture" on public.signalement_messages for select
  using (exists (select 1 from public.signalements_bienetre s where s.id = signalement_id
                 and ((s.auteur = auth.uid() and not s.anonyme) or public.traite_bienetre(s.gn_id))));

-- Prévient les personnes qui traitent les signalements du GN, sans jamais mettre le message dans l'e-mail
create or replace function public.prevenir_bienetre(s public.signalements_bienetre, sujet text, corps text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  r record;
begin
  for r in
    select user_id from public.referents_bienetre where gn_id = s.gn_id
    union
    select user_id from public.participations
      where gn_id = s.gn_id and role = 'mjplus' and not exists (select 1 from public.referents_bienetre where gn_id = s.gn_id)
  loop
    perform public.ajouter_courriel(r.user_id, public.email_de(r.user_id), sujet, corps, 'bienetre',
      public.lien_gn(s.gn_id, 'bienetre/' || s.id), 'Ouvrir sur ForgeRôle');
  end loop;
end;
$$;
revoke execute on function public.prevenir_bienetre(public.signalements_bienetre, text, text) from public, anon, authenticated;

-- Un membre du GN envoie un signalement (avant, pendant ou après le jeu, même une fois le GN terminé)
create or replace function public.signaler_bienetre(g uuid, moment text, message text, anonyme boolean default false)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  s public.signalements_bienetre;
begin
  if auth.uid() is null or not exists (select 1 from public.participations p join public.gns on gns.id = p.gn_id
                                       where p.gn_id = g and p.user_id = auth.uid() and gns.desactive_le is null) then
    raise exception 'Seuls les participants de ce GN peuvent faire un signalement';
  end if;
  if not public.module_securite(g) then
    raise exception 'Les signalements ne sont pas activés pour ce GN';
  end if;
  message := trim(coalesce(message, ''));
  if message = '' then
    raise exception 'Écrivez votre message';
  end if;
  if (select count(*) from public.signalements_bienetre x where x.gn_id = g and x.auteur = auth.uid()
      and x.created_at > now() - interval '1 day') >= 10 then
    raise exception 'Vous avez déjà envoyé beaucoup de signalements aujourd''hui : les référents vont vous répondre.';
  end if;
  insert into public.signalements_bienetre (gn_id, auteur, anonyme, moment, message)
    values (g, case when anonyme then null else auth.uid() end, coalesce(anonyme, false), moment, message)
    returning * into s;
  -- signalements anonymes en rafale : tous enregistrés, mais les référents ne reçoivent pas plus de 10 e-mails par jour
  if s.anonyme and (select count(*) from public.signalements_bienetre x where x.gn_id = g and x.anonyme
                    and x.created_at > now() - interval '1 day') > 10 then
    return s.id;
  end if;
  perform public.prevenir_bienetre(s, 'Nouveau signalement bien-être · ' || (select nom from public.gns where id = g),
    'Un signalement confidentiel vient d''être envoyé' || case when s.anonyme then ' (anonyme)' else '' end
    || '. Pour protéger la personne, son message n''est pas recopié dans cet e-mail : lisez-le sur ForgeRôle.');
  return s.id;
end;
$$;
revoke execute on function public.signaler_bienetre(uuid, text, text, boolean) from public, anon;
grant execute on function public.signaler_bienetre(uuid, text, text, boolean) to authenticated;

-- Échange suivi : la personne (si elle n'est pas anonyme) et les référents se répondent
create or replace function public.repondre_signalement(sid uuid, texte text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  s public.signalements_bienetre;
  referent boolean;
begin
  select * into s from public.signalements_bienetre where id = sid;
  if not found then
    raise exception 'Signalement introuvable';
  end if;
  referent := public.traite_bienetre(s.gn_id);
  if not referent and not (s.auteur = auth.uid() and not s.anonyme) then
    raise exception 'Vous ne pouvez pas répondre à ce signalement';
  end if;
  texte := trim(coalesce(texte, ''));
  if texte = '' then
    raise exception 'Écrivez votre message';
  end if;
  if not referent and (select count(*) from public.signalement_messages m where m.signalement_id = sid
                       and not m.du_referent and m.created_at > now() - interval '1 day') >= 20 then
    raise exception 'Vous avez envoyé beaucoup de messages aujourd''hui : attendez la réponse des référents.';
  end if;
  insert into public.signalement_messages (signalement_id, auteur, du_referent, texte) values (sid, auth.uid(), referent, texte);
  update public.signalements_bienetre set updated_at = now(),
    statut = case when referent and statut = 'nouveau' then 'en_cours' when not referent and statut = 'traite' then 'en_cours' else statut end
    where id = sid;
  if referent and s.auteur is not null and not s.anonyme then
    perform public.ajouter_courriel(s.auteur, public.email_de(s.auteur), 'Réponse à votre signalement · ' || (select nom from public.gns where id = s.gn_id),
      'Un référent bien-être vous a répondu. Par discrétion, la réponse n''est pas recopiée dans cet e-mail : lisez-la sur ForgeRôle.',
      'bienetre', public.lien_gn(s.gn_id, 'securite/' || s.id), 'Lire la réponse');
  elsif not referent then
    perform public.prevenir_bienetre(s, 'Nouveau message sur un signalement · ' || (select nom from public.gns where id = s.gn_id),
      'La personne qui a fait un signalement confidentiel a écrit un nouveau message. Lisez-le sur ForgeRôle.');
  end if;
end;
$$;
revoke execute on function public.repondre_signalement(uuid, text) from public, anon;
grant execute on function public.repondre_signalement(uuid, text) to authenticated;

create or replace function public.statut_signalement(sid uuid, nouveau text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if nouveau not in ('nouveau', 'en_cours', 'traite') then
    raise exception 'Statut invalide';
  end if;
  if not exists (select 1 from public.signalements_bienetre s where s.id = sid and public.traite_bienetre(s.gn_id)) then
    raise exception 'Réservé aux référents bien-être de ce GN';
  end if;
  update public.signalements_bienetre set statut = nouveau, updated_at = now() where id = sid;
end;
$$;
revoke execute on function public.statut_signalement(uuid, text) from public, anon;
grant execute on function public.statut_signalement(uuid, text) to authenticated;

-- Signalements vus par les référents, avec le nom de la personne (sauf anonyme) et les messages
create or replace function public.signalements_gn(g uuid)
returns table (id uuid, auteur uuid, prenom text, nom text, anonyme boolean, moment text, message text, statut text,
               created_at timestamptz, updated_at timestamptz, messages jsonb)
language sql stable security definer set search_path = public
as $$
  select s.id, s.auteur, pr.prenom, pr.nom, s.anonyme, s.moment, s.message, s.statut, s.created_at, s.updated_at,
    coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'du_referent', m.du_referent, 'texte', m.texte, 'created_at', m.created_at,
                'auteur', trim(coalesce(a.prenom, '') || ' ' || coalesce(a.nom, ''))) order by m.created_at)
              from public.signalement_messages m left join public.profiles a on a.id = m.auteur
              where m.signalement_id = s.id), '[]'::jsonb)
  from public.signalements_bienetre s left join public.profiles pr on pr.id = s.auteur and not s.anonyme
  where s.gn_id = g and public.traite_bienetre(g)
  order by s.statut = 'traite', s.updated_at desc;
$$;
revoke execute on function public.signalements_gn(uuid) from public, anon;
grant execute on function public.signalements_gn(uuid) to authenticated;

-- Mes signalements (non anonymes) dans un GN, avec les réponses (prénom des référents seulement)
create or replace function public.mes_signalements(g uuid)
returns table (id uuid, moment text, message text, statut text, created_at timestamptz, updated_at timestamptz, messages jsonb)
language sql stable security definer set search_path = public
as $$
  select s.id, s.moment, s.message, s.statut, s.created_at, s.updated_at,
    coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'du_referent', m.du_referent, 'texte', m.texte, 'created_at', m.created_at,
                'auteur', case when m.du_referent then coalesce(public.prenom_montre(a), 'Référent') else 'Vous' end) order by m.created_at)
              from public.signalement_messages m left join public.profiles a on a.id = m.auteur
              where m.signalement_id = s.id), '[]'::jsonb)
  from public.signalements_bienetre s
  where s.gn_id = g and s.auteur = auth.uid() and not s.anonyme
  order by s.created_at desc;
$$;
revoke execute on function public.mes_signalements(uuid) from public, anon;
grant execute on function public.mes_signalements(uuid) to authenticated;

-- Conservation : un signalement est effacé un an après la fin du GN (2 ans après son envoi pour un GN sans date)
create or replace function public.nettoyage_signalements()
returns int
language plpgsql security definer set search_path = public
as $$
declare
  n int;
begin
  if auth.uid() is not null and not public.is_super_admin() then
    raise exception 'Réservé à l’admin ForgeRôle';
  end if;
  delete from public.signalements_bienetre s using public.gns g
  where g.id = s.gn_id
    and case when coalesce(g.date_fin, g.date_debut) is null then s.updated_at < now() - interval '2 years'
             else coalesce(g.date_fin, g.date_debut) < current_date - interval '1 year' and s.updated_at < now() - interval '1 year' end;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.nettoyage_signalements() from public, anon;
grant execute on function public.nettoyage_signalements() to authenticated;
-- ===== fin du lot N

-- =====================================================================
--  Lot M : droit à l'image, signalement de photos, archives photos
--  - module « droit_image » (activé par défaut) : chaque participant choisit, GN par GN, ce qu'on peut faire de son image :
--      oui      : photos publiables (page souvenir publique, réseaux de l'orga)
--      interne  : seulement entre participants (trombinoscope, partage aux inscrits), rien en public
--      non      : refus (ni photos publiées ni trombinoscope)
--    Pas de réponse = refus. Le choix se modifie à tout moment, même GN terminé.
--  - toute personne connectée peut signaler une photo de la page souvenir (ou un lien
--    d'archive) : la photo est masquée tout de suite, un ORGA+ la retire ou la remet.
--  - la page souvenir a des liens vers des archives photos externes :
--    souvenir.liens = [{ libelle, url }]
-- =====================================================================
create table if not exists public.droits_image (
  gn_id uuid not null,
  user_id uuid not null,
  choix text not null check (choix in ('oui', 'interne', 'non')),
  choisi_le timestamptz not null default now(),
  primary key (gn_id, user_id),
  foreign key (gn_id, user_id) references public.participations(gn_id, user_id) on delete cascade
);
create index if not exists droits_image_user on public.droits_image(user_id);
alter table public.droits_image enable row level security;
drop policy if exists "droits image: lecture" on public.droits_image;
create policy "droits image: lecture" on public.droits_image for select
  using (user_id = (select auth.uid()) or gn_id = any((select public.mes_gns('staff'))::uuid[]));
-- écriture seulement par regler_droit_image

-- La personne elle-même règle son droit à l'image dans un GN où elle est inscrite
create or replace function public.regler_droit_image(g uuid, c text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.participe(g, auth.uid()) then
    raise exception 'Vous ne participez pas à ce GN';
  end if;
  if c is null or c not in ('oui', 'interne', 'non') then
    raise exception 'Choix de droit à l''image invalide';
  end if;
  insert into public.droits_image (gn_id, user_id, choix) values (g, auth.uid(), c)
    on conflict (gn_id, user_id) do update set choix = excluded.choix, choisi_le = now()
    where droits_image.choix is distinct from excluded.choix;
end;
$$;
revoke execute on function public.regler_droit_image(uuid, text) from public, anon;
grant execute on function public.regler_droit_image(uuid, text) to authenticated;

-- Refus : on sort aussi du trombinoscope
create or replace function public.droit_image_trombi()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.choix = 'non' then
    update public.participations set trombi_accord = false
      where gn_id = new.gn_id and user_id = new.user_id and trombi_accord;
  end if;
  return null;
end;
$$;
drop trigger if exists droit_image_trombi on public.droits_image;
create trigger droit_image_trombi after insert or update of choix on public.droits_image
  for each row execute function public.droit_image_trombi();

-- ... et on ne peut pas y entrer tant qu'on refuse le droit à l'image
create or replace function public.trombi_selon_droit_image()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.trombi_accord and not coalesce(old.trombi_accord, false)
     and public.module_actif(new.gn_id, 'droit_image', true)
     and exists (select 1 from public.droits_image d where d.gn_id = new.gn_id and d.user_id = new.user_id and d.choix = 'non') then
    raise exception 'Vous avez refusé le droit à l''image dans ce GN : changez d''abord ce choix dans « Mon inscription »';
  end if;
  return new;
end;
$$;
drop trigger if exists trombi_droit_image on public.participations;
create trigger trombi_droit_image before update of trombi_accord on public.participations
  for each row execute function public.trombi_selon_droit_image();

-- ---------- Signalements de photos ----------
create table if not exists public.signalements_photos (
  id uuid primary key default gen_random_uuid(),
  gn_id uuid not null references public.gns(id) on delete cascade,
  auteur uuid references public.profiles(id) on delete set null,
  type text not null default 'photo' check (type in ('photo', 'lien')),
  -- chemin de la photo (type photo) ou adresse du lien d'archive (type lien)
  cible text not null,
  motif text not null check (char_length(motif) between 1 and 1000),
  statut text not null default 'nouveau' check (statut in ('nouveau', 'retiree', 'gardee')),
  reponse text check (char_length(reponse) <= 1000),
  created_at timestamptz not null default now(),
  traite_le timestamptz,
  traite_par uuid references public.profiles(id) on delete set null
);
create index if not exists signalements_photos_gn on public.signalements_photos(gn_id, statut);
create index if not exists signalements_photos_auteur on public.signalements_photos(auteur);
alter table public.signalements_photos enable row level security;
drop policy if exists "signalements photos: lecture" on public.signalements_photos;
create policy "signalements photos: lecture" on public.signalements_photos for select
  using (auteur = auth.uid() or public.is_mjplus(gn_id));
-- écriture seulement par signaler_photo et traiter_signalement_photo

-- À chaque enregistrement de la page souvenir : les photos et liens signalés (en attente) restent masqués,
-- et les liens d'archives sont vérifiés (adresses web seulement, 10 au plus)
create or replace function public.souvenir_signalements()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  photos jsonb := '[]';
  liens jsonb := '[]';
  x jsonb;
  masque boolean;
begin
  if new.souvenir is null then
    return new;
  end if;
  if jsonb_typeof(new.souvenir -> 'liens') = 'array' then
    if jsonb_array_length(new.souvenir -> 'liens') > 10 then
      raise exception 'Pas plus de 10 liens d''archives';
    end if;
    for x in select * from jsonb_array_elements(new.souvenir -> 'liens') loop
      if coalesce(x ->> 'url', '') !~* '^https?://[^\s<>"]+$' or char_length(x ->> 'url') > 500 then
        raise exception 'Lien d''archive invalide : l''adresse doit commencer par https://';
      end if;
      masque := exists (select 1 from public.signalements_photos s
        where s.gn_id = new.id and s.statut = 'nouveau' and s.type = 'lien' and s.cible = x ->> 'url');
      liens := liens || jsonb_build_array(jsonb_build_object('libelle', left(coalesce(nullif(trim(x ->> 'libelle'), ''), 'Photos du GN'), 100),
                                                             'url', x ->> 'url', 'masquee', masque));
    end loop;
  end if;
  if jsonb_typeof(new.souvenir -> 'photos') = 'array' then
    for x in select * from jsonb_array_elements(new.souvenir -> 'photos') loop
      masque := exists (select 1 from public.signalements_photos s
        where s.gn_id = new.id and s.statut = 'nouveau' and s.type = 'photo' and s.cible = x ->> 'chemin');
      photos := photos || jsonb_build_array((x - 'masquee') || jsonb_build_object('masquee', masque));
    end loop;
  end if;
  new.souvenir := new.souvenir || jsonb_build_object('photos', photos, 'liens', liens);
  return new;
end;
$$;
drop trigger if exists souvenir_signalements on public.gns;
create trigger souvenir_signalements before insert or update of souvenir on public.gns
  for each row execute function public.souvenir_signalements();

-- Une personne connectée signale une photo (ou un lien d'archive) de la page souvenir d'un GN
create or replace function public.signaler_photo(g uuid, t text, c text, m text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  s jsonb;
  nom_gn text;
  r record;
begin
  if auth.uid() is null then
    raise exception 'Connectez-vous pour signaler une photo';
  end if;
  select souvenir, nom into s, nom_gn from public.gns where id = g and statut in ('publie', 'archive') and desactive_le is null;
  if s is null then
    raise exception 'Page souvenir introuvable';
  end if;
  m := trim(coalesce(m, ''));
  if m = '' then
    raise exception 'Expliquez en quelques mots ce qui ne va pas';
  end if;
  if t = 'photo' and not exists (select 1 from jsonb_array_elements(coalesce(s -> 'photos', '[]')) x where x ->> 'chemin' = c)
     or t = 'lien' and not exists (select 1 from jsonb_array_elements(coalesce(s -> 'liens', '[]')) x where x ->> 'url' = c)
     or t not in ('photo', 'lien') then
    raise exception 'Cette photo n''est plus sur la page souvenir';
  end if;
  -- déjà signalé par la même personne et pas encore traité : rien à refaire
  if exists (select 1 from public.signalements_photos where gn_id = g and cible = c and auteur = auth.uid() and statut = 'nouveau') then
    return;
  end if;
  if (select count(*) from public.signalements_photos where auteur = auth.uid() and statut = 'nouveau') >= 20 then
    raise exception 'Vous avez déjà 20 signalements en attente : l''orga doit d''abord les traiter';
  end if;
  insert into public.signalements_photos (gn_id, auteur, type, cible, motif) values (g, auth.uid(), t, c, left(m, 1000));
  -- masque la photo tout de suite (voir souvenir_signalements)
  update public.gns set souvenir = souvenir where id = g;
  -- prévient les ORGA+ du GN
  for r in select pa.user_id from public.participations pa where pa.gn_id = g and pa.role = 'mjplus' loop
    perform public.ajouter_courriel(r.user_id, public.email_de(r.user_id),
      'Photo signalée sur la page souvenir de ' || nom_gn,
      'Une personne a signalé ' || case when t = 'photo' then 'une photo' else 'un lien d''archives photos' end
        || ' de la page souvenir de ' || nom_gn || ' (droit à l''image). Elle est masquée en attendant votre décision : retirez-la ou remettez-la en ligne.',
      'signalement_photo', public.lien_gn(g, 'souvenir'), 'Voir le signalement');
  end loop;
end;
$$;
revoke execute on function public.signaler_photo(uuid, text, text, text) from public, anon;
grant execute on function public.signaler_photo(uuid, text, text, text) to authenticated;

-- Un ORGA+ traite un signalement : retirer la photo (effacée du stockage) ou la garder (remise en ligne).
-- La décision vaut pour tous les signalements en attente sur la même photo ; leurs auteurs sont prévenus.
create or replace function public.traiter_signalement_photo(sid uuid, decision text, rep text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  s public.signalements_photos;
  nom_gn text;
  r record;
begin
  select * into s from public.signalements_photos where id = sid;
  if s.id is null or not public.is_mjplus(s.gn_id) then
    raise exception 'Réservé aux ORGA+ de ce GN';
  end if;
  if decision not in ('retiree', 'gardee') then
    raise exception 'Décision invalide';
  end if;
  rep := nullif(left(trim(coalesce(rep, '')), 1000), '');
  if decision = 'gardee' and rep is null then
    raise exception 'Expliquez en quelques mots pourquoi la photo reste en ligne';
  end if;
  for r in update public.signalements_photos
    set statut = decision, reponse = rep, traite_le = now(), traite_par = auth.uid()
    where gn_id = s.gn_id and cible = s.cible and statut = 'nouveau'
    returning auteur
  loop
    if r.auteur is not null then
      select nom into nom_gn from public.gns where id = s.gn_id;
      perform public.ajouter_courriel(r.auteur, public.email_de(r.auteur),
        'Votre signalement sur ' || nom_gn,
        case when decision = 'retiree'
          then 'L''orga de ' || nom_gn || ' a retiré ' || case when s.type = 'photo' then 'la photo' else 'le lien' end || ' que vous aviez signalé. Merci.'
          else 'L''orga de ' || nom_gn || ' a examiné votre signalement et garde ' || case when s.type = 'photo' then 'la photo' else 'le lien' end || ' en ligne.' end
        || coalesce(E'\n\nSa réponse : ' || rep, ''),
        'signalement_photo', 'gn.html?g=' || (select slug from public.gns where id = s.gn_id) || '#souvenir', 'Voir la page souvenir');
    end if;
  end loop;
  -- retire la photo ou le lien (le fichier est effacé par fichier_souvenir), puis recalcule les masques
  update public.gns set souvenir = case
      when decision <> 'retiree' then souvenir
      when s.type = 'photo' then jsonb_set(souvenir, '{photos}', coalesce((select jsonb_agg(x) from jsonb_array_elements(souvenir -> 'photos') x where x ->> 'chemin' <> s.cible), '[]'))
      else jsonb_set(souvenir, '{liens}', coalesce((select jsonb_agg(x) from jsonb_array_elements(souvenir -> 'liens') x where x ->> 'url' <> s.cible), '[]'))
    end
    where id = s.gn_id;
end;
$$;
revoke execute on function public.traiter_signalement_photo(uuid, text, text) from public, anon;
grant execute on function public.traiter_signalement_photo(uuid, text, text) to authenticated;

-- =====================================================================
-- ===== Lot O : groupes d'amis à l'inscription, FAQ du GN, import de joueurs
-- =====================================================================
-- (« tablées » dans la base pour ne pas confondre avec les groupes et factions en jeu du lot P ;
--  « groupes d'amis » à l'écran)

-- ---------- Groupes d'amis ----------
-- Un joueur ou PNJ crée un groupe et envoie le lien à ses amis ; chacun est dans un groupe au plus par GN.
-- Les orgas les voient (écriture des persos, couchage, covoiturage).
create table if not exists public.tablees (
  id uuid primary key default gen_random_uuid(),
  gn_id uuid not null references public.gns(id) on delete cascade,
  nom text not null check (length(trim(nom)) between 1 and 80),
  -- lien d'invitation : gn.html?g=<adresse>&groupe=<jeton>
  jeton uuid not null default gen_random_uuid() unique,
  -- note des orgas (jamais montrée aux joueurs)
  note_orga text check (length(note_orga) <= 2000),
  cree_par uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, gn_id)
);
create table if not exists public.tablee_membres (
  tablee_id uuid not null,
  gn_id uuid not null,
  user_id uuid not null,
  rejoint_le timestamptz not null default now(),
  primary key (gn_id, user_id),
  foreign key (tablee_id, gn_id) references public.tablees(id, gn_id) on delete cascade,
  -- quitter le GN fait quitter son groupe
  foreign key (gn_id, user_id) references public.participations(gn_id, user_id) on delete cascade
);
create index if not exists tablee_membres_tablee on public.tablee_membres(tablee_id);
create index if not exists tablees_gn on public.tablees(gn_id);
alter table public.tablees enable row level security;
alter table public.tablee_membres enable row level security;
-- les membres passent par ma_tablee() (sans la note des orgas) ; les orgas lisent tout
drop policy if exists "tablees: orgas" on public.tablees;
drop policy if exists "tablees: modif" on public.tablees;
drop policy if exists "tablees: suppression" on public.tablees;
create policy "tablees: orgas" on public.tablees for select using (public.is_staff(gn_id));
create policy "tablees: modif" on public.tablees for update using (public.a_droit(gn_id, 'inscriptions')) with check (public.a_droit(gn_id, 'inscriptions'));
create policy "tablees: suppression" on public.tablees for delete using (public.a_droit(gn_id, 'inscriptions'));
drop policy if exists "tablee_membres: orgas" on public.tablee_membres;
drop policy if exists "tablee_membres: retrait" on public.tablee_membres;
create policy "tablee_membres: orgas" on public.tablee_membres for select using (public.is_staff(gn_id));
create policy "tablee_membres: retrait" on public.tablee_membres for delete using (public.a_droit(gn_id, 'inscriptions') or user_id = auth.uid());
-- les membres ne changent pas le nom ou le lien directement : fonctions ci-dessous
revoke insert on public.tablees, public.tablee_membres from anon, authenticated;

-- Un groupe qui n'a plus personne disparaît
create or replace function public.tablee_videe()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  delete from public.tablees t where t.id = old.tablee_id and not exists (select 1 from public.tablee_membres m where m.tablee_id = old.tablee_id);
  return null;
end;
$$;
drop trigger if exists tablee_videe on public.tablee_membres;
create trigger tablee_videe after delete or update of tablee_id on public.tablee_membres
  for each row execute function public.tablee_videe();

-- Module « Groupes d'amis » (activé sauf si l'ORGA+ le décoche) et GN où l'on peut encore changer de groupe
create or replace function public.tablees_ouvertes(g uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.module_actif(g, 'tablees') and not public.gn_clos(g)
    and exists (select 1 from public.gns where id = g and desactive_le is null);
$$;

-- La personne connectée, joueur ou PNJ du GN (les orgas ne sont pas dans les groupes d'amis)
create or replace function public.inscrit_joueur(g uuid)
returns boolean
language sql stable security definer set search_path = public
as $$ select coalesce(public.role_dans(g) in ('joueur', 'pnj'), false); $$;

create or replace function public.creer_tablee(g uuid, nom text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  t public.tablees;
begin
  if not public.inscrit_joueur(g) then
    raise exception 'Inscrivez-vous d''abord à ce GN comme joueur ou PNJ';
  end if;
  if not public.tablees_ouvertes(g) then
    raise exception 'Les groupes d''amis ne sont pas ouverts sur ce GN';
  end if;
  delete from public.tablee_membres where gn_id = g and user_id = auth.uid();
  insert into public.tablees (gn_id, nom, cree_par) values (g, left(trim(coalesce(nom, '')), 80), auth.uid()) returning * into t;
  insert into public.tablee_membres (tablee_id, gn_id, user_id) values (t.id, g, auth.uid());
  return t.jeton;
end;
$$;

-- Ce que montre le lien d'invitation, même sans être connecté : le GN, le nom du groupe,
-- le prénom de qui l'a créé et le nombre de membres (pas leurs noms)
create or replace function public.tablee_invitation(j uuid)
returns table (gn_id uuid, slug text, gn_nom text, nom text, par text, nb int, membre boolean)
language sql stable security definer set search_path = public
as $$
  select t.gn_id, g.slug, g.nom, t.nom, public.prenom_montre(pr),
         (select count(*)::int from public.tablee_membres m where m.tablee_id = t.id),
         exists (select 1 from public.tablee_membres m where m.tablee_id = t.id and m.user_id = auth.uid())
  from public.tablees t join public.gns g on g.id = t.gn_id
  left join public.profiles pr on pr.id = t.cree_par
  where t.jeton = j and public.gn_visible(t.gn_id) and public.module_actif(t.gn_id, 'tablees');
$$;

create or replace function public.rejoindre_tablee(j uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  t public.tablees;
begin
  select * into t from public.tablees where jeton = j;
  if t.id is null then
    raise exception 'Ce lien de groupe n''est plus valable : demandez-en un nouveau à vos amis';
  end if;
  if not public.inscrit_joueur(t.gn_id) then
    raise exception 'Inscrivez-vous d''abord à ce GN comme joueur ou PNJ';
  end if;
  if not public.tablees_ouvertes(t.gn_id) then
    raise exception 'Les groupes d''amis ne sont pas ouverts sur ce GN';
  end if;
  if exists (select 1 from public.tablee_membres where gn_id = t.gn_id and user_id = auth.uid() and tablee_id = t.id) then
    return;
  end if;
  if (select count(*) from public.tablee_membres where tablee_id = t.id) >= 30 then
    raise exception 'Ce groupe est déjà au complet (30 personnes)';
  end if;
  delete from public.tablee_membres where gn_id = t.gn_id and user_id = auth.uid();
  insert into public.tablee_membres (tablee_id, gn_id, user_id) values (t.id, t.gn_id, auth.uid());
end;
$$;

create or replace function public.quitter_tablee(g uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if public.gn_clos(g) then
    raise exception 'Ce GN est terminé : il est en lecture seule.';
  end if;
  delete from public.tablee_membres where gn_id = g and user_id = auth.uid();
end;
$$;

-- Mon groupe dans un GN : nom, lien et membres (sans la note des orgas)
create or replace function public.ma_tablee(g uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select jsonb_build_object('id', t.id, 'nom', t.nom, 'jeton', t.jeton, 'created_at', t.created_at,
    'membres', (select jsonb_agg(jsonb_build_object('prenom', public.prenom_montre(pr), 'nom', public.nom_montre(pr), 'role', p.role, 'moi', m.user_id = auth.uid(),
                                                   'createur', m.user_id = t.cree_par) order by m.rejoint_le)
                from public.tablee_membres m join public.profiles pr on pr.id = m.user_id
                join public.participations p on p.gn_id = m.gn_id and p.user_id = m.user_id
                where m.tablee_id = t.id))
  from public.tablee_membres moi join public.tablees t on t.id = moi.tablee_id
  where moi.gn_id = g and moi.user_id = auth.uid() and public.module_actif(g, 'tablees');
$$;

-- Un membre renomme son groupe ou change le lien (l'ancien ne marche plus)
create or replace function public.modifier_tablee(g uuid, nom text default null, nouveau_lien boolean default false)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  t uuid := (select tablee_id from public.tablee_membres where gn_id = g and user_id = auth.uid());
  j uuid;
begin
  if t is null then
    raise exception 'Vous n''êtes dans aucun groupe d''amis sur ce GN';
  end if;
  if not public.tablees_ouvertes(g) then
    raise exception 'Les groupes d''amis ne sont pas ouverts sur ce GN';
  end if;
  update public.tablees set
      nom = coalesce(nullif(left(trim(modifier_tablee.nom), 80), ''), tablees.nom),
      jeton = case when nouveau_lien then gen_random_uuid() else jeton end
    where id = t returning jeton into j;
  return j;
end;
$$;

-- Pour les orgas : les groupes du GN et leurs membres (un ORGA sans « voir tous les joueurs »
-- ne voit que les joueurs qu'il suit)
create or replace function public.tablees_gn(g uuid)
returns table (id uuid, nom text, note_orga text, created_at timestamptz, membres jsonb)
language sql stable security definer set search_path = public
as $$
  select t.id, t.nom, t.note_orga, t.created_at,
    coalesce((select jsonb_agg(jsonb_build_object('user_id', m.user_id, 'prenom', pr.prenom, 'nom', pr.nom, 'role', p.role,
                                                 'liste_attente', p.liste_attente, 'createur', m.user_id = t.cree_par) order by pr.prenom, pr.nom)
              from public.tablee_membres m join public.profiles pr on pr.id = m.user_id
              join public.participations p on p.gn_id = m.gn_id and p.user_id = m.user_id
              where m.tablee_id = t.id and public.peut_gerer(g, m.user_id)), '[]'::jsonb)
  from public.tablees t
  where t.gn_id = g and public.is_staff(g)
    and exists (select 1 from public.tablee_membres m where m.tablee_id = t.id and public.peut_gerer(g, m.user_id))
  order by t.nom;
$$;

do $$
declare f text;
begin
  foreach f in array array['creer_tablee(uuid, text)', 'rejoindre_tablee(uuid)', 'quitter_tablee(uuid)', 'ma_tablee(uuid)',
                           'modifier_tablee(uuid, text, boolean)', 'tablees_gn(uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
revoke execute on function public.tablee_videe() from public, anon, authenticated;
grant execute on function public.tablee_invitation(uuid) to anon, authenticated;

-- ---------- FAQ du GN ----------
-- Questions fréquentes écrites par les ORGA+ (et les ORGA qui répondent aux questions),
-- sur la page publique du GN et dans l'espace des inscrits.
create table if not exists public.faq (
  id uuid primary key default gen_random_uuid(),
  gn_id uuid not null references public.gns(id) on delete cascade,
  question text not null check (length(trim(question)) between 1 and 500),
  reponse text not null default '' check (length(reponse) <= 5000),
  -- rubrique facultative (« Inscription », « Sur place »…) pour regrouper les questions
  rubrique text check (length(rubrique) <= 80),
  ordre int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists faq_gn on public.faq(gn_id, ordre);
alter table public.faq enable row level security;
drop policy if exists "faq: lecture" on public.faq;
drop policy if exists "faq: orgas" on public.faq;
create policy "faq: lecture" on public.faq for select
  using ((public.gn_visible(gn_id) and public.module_actif(gn_id, 'faq', true)) or public.is_staff(gn_id));
create policy "faq: orgas" on public.faq for all
  using (public.a_droit(gn_id, 'questions')) with check (public.a_droit(gn_id, 'questions'));

-- ---------- Import d'une liste de joueurs (tableur) ----------
-- L'orga importe nom, prénom, e-mail (et rôle) ; chacun reçoit un lien personnel pour confirmer
-- son inscription (compte, charte, droit à l'image…). Personne n'est inscrit sans l'avoir confirmé.
-- Avec le lien : pas besoin du code d'invitation, place gardée même si le GN est complet,
-- et inscription validée tout de suite si l'orga l'a choisi.
create table if not exists public.invitations_gn (
  id uuid primary key default gen_random_uuid(),
  gn_id uuid not null references public.gns(id) on delete cascade,
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  prenom text check (length(prenom) <= 100),
  nom text check (length(nom) <= 100),
  role text not null default 'joueur' check (role in ('joueur', 'pnj')),
  valider boolean not null default false,
  jeton uuid not null default gen_random_uuid() unique,
  invite_par uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  envoye_le timestamptz,
  nb_envois int not null default 0,
  utilisee_par uuid references public.profiles(id) on delete set null,
  utilisee_le timestamptz,
  unique (gn_id, email)
);
alter table public.invitations_gn enable row level security;
drop policy if exists "invitations_gn: orgas" on public.invitations_gn;
drop policy if exists "invitations_gn: retrait" on public.invitations_gn;
create policy "invitations_gn: orgas" on public.invitations_gn for select using (public.a_droit(gn_id, 'inscriptions'));
create policy "invitations_gn: retrait" on public.invitations_gn for delete using (public.a_droit(gn_id, 'inscriptions'));
revoke insert, update on public.invitations_gn from anon, authenticated;

-- E-mail d'invitation (seulement pour un GN publié, ouvert aux inscriptions)
create or replace function public.envoyer_invitation(i public.invitations_gn)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  g public.gns;
begin
  select * into g from public.gns where id = i.gn_id;
  if g.statut <> 'publie' or g.desactive_le is not null or i.utilisee_le is not null then
    return false;
  end if;
  perform public.ajouter_courriel(null, i.email, 'Invitation : ' || g.nom,
    'Bonjour' || coalesce(' ' || nullif(trim(i.prenom), ''), '') || E',\n\n'
    || 'L''équipe orga de ' || g.nom || ' vous invite à confirmer votre inscription '
    || case i.role when 'pnj' then 'comme PNJ' else 'comme joueur' end || ' sur ForgeRôle, le site qui gère le jeu.'
    || E'\n\nOuvrez le lien ci-dessous, connectez-vous (ou créez votre compte, de préférence avec cette adresse), puis confirmez. '
    || 'Ce lien est personnel : ne le transférez pas.'
    || E'\n\nVous ne connaissez pas ce GN ? Ignorez simplement cet e-mail : vous ne serez inscrit à rien.',
    'invitation_gn', 'gn.html?g=' || g.slug || '&invitation=' || i.jeton, 'Confirmer mon inscription');
  update public.invitations_gn set envoye_le = now(), nb_envois = nb_envois + 1 where id = i.id;
  return true;
end;
$$;
revoke execute on function public.envoyer_invitation(public.invitations_gn) from public, anon, authenticated;

-- Import : lignes = [{ email, prenom, nom, role }]. Renvoie le bilan.
create or replace function public.importer_joueurs(g uuid, lignes jsonb, valider boolean default false)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  l jsonb;
  mail text;
  r text;
  i public.invitations_gn;
  nb_invites int := 0;
  nb_deja int := 0;
  nb_doublons int := 0;
  invalides text[] := '{}';
  nb_envoyes int := 0;
begin
  if not public.a_droit(g, 'inscriptions') then
    raise exception 'Réservé aux ORGA+ et aux ORGA chargés des inscriptions';
  end if;
  if public.gn_clos(g) then
    raise exception 'Ce GN est terminé : il est en lecture seule.';
  end if;
  if jsonb_typeof(lignes) is distinct from 'array' or jsonb_array_length(lignes) = 0 then
    raise exception 'Aucune ligne à importer';
  end if;
  if jsonb_array_length(lignes) > 500 then
    raise exception 'Trop de lignes : 500 au plus par import';
  end if;
  for l in select * from jsonb_array_elements(lignes) loop
    mail := lower(trim(coalesce(l ->> 'email', '')));
    r := case when lower(coalesce(l ->> 'role', '')) = 'pnj' then 'pnj' else 'joueur' end;
    if mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
      invalides := invalides || coalesce(nullif(trim(concat_ws(' ', l ->> 'prenom', l ->> 'nom', l ->> 'email')), ''), '(ligne vide)');
      continue;
    end if;
    -- bêta : seulement des personnes qui ont déjà un compte sur la version de test
    if not public.beta_adresse_ok(mail) then
      invalides := invalides || (mail || ' (pas de compte bêta)');
      continue;
    end if;
    -- déjà inscrit à ce GN avec cette adresse
    if exists (select 1 from public.participations p join auth.users u on u.id = p.user_id
               where p.gn_id = g and lower(u.email) = mail) then
      nb_deja := nb_deja + 1;
      continue;
    end if;
    insert into public.invitations_gn (gn_id, email, prenom, nom, role, valider, invite_par)
      values (g, mail, nullif(left(trim(l ->> 'prenom'), 100), ''), nullif(left(trim(l ->> 'nom'), 100), ''), r, coalesce(valider, false), auth.uid())
      on conflict (gn_id, email) do nothing
      returning * into i;
    if i.id is null then
      nb_doublons := nb_doublons + 1;
      continue;
    end if;
    nb_invites := nb_invites + 1;
    if public.envoyer_invitation(i) then
      nb_envoyes := nb_envoyes + 1;
    end if;
    i := null;
  end loop;
  return jsonb_build_object('invites', nb_invites, 'envoyes', nb_envoyes, 'deja_inscrits', nb_deja,
                            'deja_invites', nb_doublons, 'invalides', to_jsonb(invalides));
end;
$$;

-- (Re)envoie les invitations pas encore utilisées : toutes celles jamais envoyées, ou une seule
create or replace function public.relancer_invitations(g uuid, une uuid default null)
returns int
language plpgsql security definer set search_path = public
as $$
declare
  i public.invitations_gn;
  n int := 0;
begin
  if not public.a_droit(g, 'inscriptions') then
    raise exception 'Réservé aux ORGA+ et aux ORGA chargés des inscriptions';
  end if;
  if not exists (select 1 from public.gns where id = g and statut = 'publie' and desactive_le is null) then
    raise exception 'Le GN doit être publié pour envoyer les invitations';
  end if;
  for i in select * from public.invitations_gn
           where gn_id = g and utilisee_le is null and (case when une is null then envoye_le is null else id = une end) loop
    if une is not null and i.envoye_le > now() - interval '1 hour' then
      raise exception 'Invitation déjà envoyée il y a moins d''une heure';
    end if;
    if public.envoyer_invitation(i) then
      n := n + 1;
    end if;
  end loop;
  return n;
end;
$$;

-- Ce que montre le lien personnel : le GN, le rôle et le prénom prévus (rien d'autre)
create or replace function public.invitation_gn(j uuid)
returns table (gn_id uuid, slug text, gn_nom text, role text, prenom text, utilisee boolean, par_moi boolean)
language sql stable security definer set search_path = public
as $$
  select i.gn_id, g.slug, g.nom, i.role, i.prenom, i.utilisee_le is not null, i.utilisee_par = auth.uid()
  from public.invitations_gn i join public.gns g on g.id = i.gn_id
  where i.jeton = j and public.gn_visible(i.gn_id);
$$;

do $$
declare f text;
begin
  foreach f in array array['importer_joueurs(uuid, jsonb, boolean)', 'relancer_invitations(uuid, uuid)'] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
grant execute on function public.invitation_gn(uuid) to anon, authenticated;

-- Invitations : effacées 3 mois après la fin du GN, ou 1 an après l'envoi si personne ne s'en est servi
create or replace function public.nettoyage_invitations()
returns int
language plpgsql security definer set search_path = public
as $$
declare
  n int;
begin
  delete from public.invitations_gn i
  where (i.utilisee_le is null and i.created_at < now() - interval '1 year')
     or exists (select 1 from public.gns g where g.id = i.gn_id
                and (g.statut = 'archive' or coalesce(g.date_fin, g.date_debut) < current_date) and coalesce(g.date_fin, g.date_debut, current_date) < current_date - 90);
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.nettoyage_invitations() from public, anon, authenticated;

-- Lecture seule des GN terminés et journal des orgas
do $$
declare t text;
begin
  foreach t in array array['faq', 'tablees'] loop
    execute format('drop trigger if exists lecture_seule on public.%I', t);
    execute format('create trigger lecture_seule before insert or update or delete on public.%I for each row execute function public.bloquer_si_clos()', t);
  end loop;
  foreach t in array array['faq', 'tablees', 'invitations_gn'] loop
    execute format('drop trigger if exists journal on public.%I', t);
    execute format('create trigger journal after insert or update or delete on public.%I for each row execute function public.journaliser()', t);
  end loop;
end $$;

-- =====================================================================
--  Lot P : groupes et factions dans un GN (module « groupes », activé par défaut)
--  Les orgas créent des groupes (familles, équipages, guildes…) et des
--  factions, y placent des joueurs et PNJ, puis ciblent des annonces,
--  des documents et des tâches sur un ou plusieurs groupes.
--  Rien à voir avec les « tablées » (groupes d'amis à l'inscription, lot O).
-- =====================================================================
create table if not exists public.groupes (
  id uuid primary key default gen_random_uuid(),
  gn_id uuid not null references public.gns(id) on delete cascade,
  nom text not null check (length(trim(nom)) between 1 and 80),
  -- groupe (famille, équipage…) ou faction (camp, clan, guilde…) : seulement un libellé
  genre text not null default 'groupe' check (genre in ('groupe', 'faction')),
  description text check (length(description) <= 5000),
  couleur text check (couleur ~ '^#[0-9a-fA-F]{6}$'),
  -- secret : seuls ses membres (et les orgas) savent qu'il existe
  secret boolean not null default false,
  -- les membres voient qui d'autre en fait partie (nom et nom de perso)
  membres_visibles boolean not null default true,
  ordre int not null default 0,
  created_at timestamptz not null default now(),
  unique (gn_id, nom)
);
create index if not exists groupes_gn on public.groupes(gn_id, ordre);

-- Membres : des joueurs et PNJ du GN (quitter le GN fait quitter ses groupes)
create table if not exists public.groupe_membres (
  groupe_id uuid not null references public.groupes(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  gn_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (groupe_id, user_id),
  foreign key (gn_id, user_id) references public.participations(gn_id, user_id) on delete cascade
);
create index if not exists groupe_membres_gn on public.groupe_membres(gn_id, user_id);

-- Le GN d'un membre est toujours celui de son groupe
create or replace function public.gn_groupe_membre()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  select gn_id into new.gn_id from public.groupes where id = new.groupe_id;
  if new.gn_id is null then
    raise exception 'Groupe introuvable';
  end if;
  return new;
end;
$$;
drop trigger if exists gn_groupe_membre on public.groupe_membres;
create trigger gn_groupe_membre before insert or update on public.groupe_membres
  for each row execute function public.gn_groupe_membre();

-- Je fais partie de ce groupe
create or replace function public.dans_groupe(gr uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.groupe_membres where groupe_id = gr and user_id = auth.uid());
$$;

-- Un contenu ciblé (annonce, document, tâche) est-il pour moi ?
-- Pas de cible (null) = tout le GN ; sinon les membres d'un des groupes visés, et toute l'équipe orga.
-- Une liste vide (tous ses groupes ont été supprimés) = l'équipe orga seulement.
create or replace function public.cible_pour_moi(g uuid, cibles uuid[])
returns boolean
language sql stable security definer set search_path = public
as $$
  select cibles is null or public.is_staff(g)
    or exists (select 1 from public.groupe_membres where gn_id = g and user_id = auth.uid() and groupe_id = any(cibles));
$$;

-- Même question pour une autre personne (rappels de tâches, avancement côté orgas)
create or replace function public.cible_pour(g uuid, cibles uuid[], u uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select cibles is null
    or exists (select 1 from public.groupe_membres where gn_id = g and user_id = u and groupe_id = any(cibles));
$$;
revoke execute on function public.cible_pour(uuid, uuid[], uuid) from public, anon, authenticated;

alter table public.groupes enable row level security;
alter table public.groupe_membres enable row level security;
drop policy if exists "groupes: lecture" on public.groupes;
drop policy if exists "groupes: gestion" on public.groupes;
create policy "groupes: lecture" on public.groupes for select
  using (public.is_staff(gn_id) or (public.is_membre(gn_id) and (not secret or public.dans_groupe(id))));
create policy "groupes: gestion" on public.groupes
  for all using (public.a_droit(gn_id, 'groupes')) with check (public.a_droit(gn_id, 'groupes'));

-- Les joueurs ne lisent que leurs propres appartenances ; la liste des membres passe par membres_groupes()
drop policy if exists "groupe membres: lecture" on public.groupe_membres;
drop policy if exists "groupe membres: ajout" on public.groupe_membres;
drop policy if exists "groupe membres: retrait" on public.groupe_membres;
create policy "groupe membres: lecture" on public.groupe_membres for select
  using (user_id = (select auth.uid()) or gn_id = any((select public.mes_gns('staff'))::uuid[]));
create policy "groupe membres: ajout" on public.groupe_membres for insert
  with check (
    exists (select 1 from public.groupes gr where gr.id = groupe_id and public.a_droit(gr.gn_id, 'groupes'))
    and exists (select 1 from public.groupes gr join public.participations p on p.gn_id = gr.gn_id
                where gr.id = groupe_id and p.user_id = groupe_membres.user_id and p.role in ('joueur', 'pnj'))
  );
create policy "groupe membres: retrait" on public.groupe_membres for delete
  using (public.a_droit(gn_id, 'groupes'));

-- Les membres des groupes que je vois : tous pour l'équipe orga ;
-- pour un joueur, ceux de ses propres groupes quand les membres sont visibles.
-- Renvoie le nom de la personne et le nom de son perso.
create or replace function public.membres_groupes(g uuid)
returns table (groupe_id uuid, user_id uuid, prenom text, nom text, perso text, role text)
language sql stable security definer set search_path = public
as $$
  select m.groupe_id, m.user_id, public.prenom_montre(p, public.is_staff(g)), public.nom_montre(p, public.is_staff(g)), x.nom, pa.role
  from public.groupe_membres m
  join public.groupes gr on gr.id = m.groupe_id
  join public.profiles p on p.id = m.user_id
  join public.participations pa on pa.gn_id = m.gn_id and pa.user_id = m.user_id
  left join public.personnages x on x.gn_id = m.gn_id and x.joueur_id = m.user_id
  where m.gn_id = g and public.is_membre(g)
    and (public.is_staff(g) or (gr.membres_visibles and public.dans_groupe(gr.id)))
  order by 3, 4;
$$;
revoke execute on function public.membres_groupes(uuid) from public, anon;
grant execute on function public.membres_groupes(uuid) to authenticated;

-- Contenus ciblés : vide (null) = tout le GN
alter table public.annonces add column if not exists cible_groupes uuid[];
alter table public.documents add column if not exists cible_groupes uuid[];
alter table public.taches add column if not exists cible_groupes uuid[];

-- Les groupes visés doivent être du même GN
create or replace function public.verifier_cible_groupes()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if exists (select 1 from unnest(new.cible_groupes) c where not exists (select 1 from public.groupes where id = c and gn_id = new.gn_id)) then
    raise exception 'Groupe ciblé inconnu dans ce GN';
  end if;
  return new;
end;
$$;
do $$
declare t text;
begin
  foreach t in array array['annonces', 'documents', 'taches'] loop
    execute format('drop trigger if exists verifier_cible_groupes on public.%I', t);
    execute format('create trigger verifier_cible_groupes before insert or update of cible_groupes on public.%I for each row execute function public.verifier_cible_groupes()', t);
  end loop;
end $$;

-- Un groupe supprimé disparaît des cibles ; un contenu qui ne vise plus aucun groupe (liste vide)
-- n'est plus visible que des orgas, jamais de tout le GN
create or replace function public.retirer_groupe_des_cibles()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  update public.annonces set cible_groupes = array_remove(cible_groupes, old.id) where gn_id = old.gn_id and old.id = any(cible_groupes);
  update public.documents set cible_groupes = array_remove(cible_groupes, old.id) where gn_id = old.gn_id and old.id = any(cible_groupes);
  update public.taches set cible_groupes = array_remove(cible_groupes, old.id) where gn_id = old.gn_id and old.id = any(cible_groupes);
  return old;
end;
$$;
drop trigger if exists retirer_groupe_des_cibles on public.groupes;
create trigger retirer_groupe_des_cibles after delete on public.groupes
  for each row execute function public.retirer_groupe_des_cibles();

-- Lecture des contenus ciblés
drop policy if exists "annonces: lecture membres" on public.annonces;
create policy "annonces: lecture membres" on public.annonces for select
  using (public.is_membre(gn_id) and public.cible_pour_moi(gn_id, cible_groupes));
drop policy if exists "documents: lecture" on public.documents;
create policy "documents: lecture" on public.documents for select
  using (public.gn_visible(gn_id) and public.cible_pour_moi(gn_id, cible_groupes));
drop policy if exists "taches: lecture" on public.taches;
create policy "taches: lecture" on public.taches for select
  using (public.is_membre(gn_id) and public.cible_pour_moi(gn_id, cible_groupes));

-- Fichier d'un document ciblé : rangé dans l'espace privé « mj » sous <GN>/groupes/…,
-- lisible par les membres des groupes visés (voir droit_fichier)
create or replace function public.document_groupe_lisible(chemin text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.documents d where d.chemin = document_groupe_lisible.chemin
                 and d.chemin like d.gn_id || '/groupes/%'
                 and d.cible_groupes is not null and public.is_membre(d.gn_id) and public.cible_pour_moi(d.gn_id, d.cible_groupes));
$$;

-- Fichier d'un document effacé : bucket public « documents », ou « mj » pour un document ciblé
drop trigger if exists fichier_document on public.documents;
create trigger fichier_document after delete on public.documents for each row when (old.cible_groupes is null)
  execute function public.noter_fichier_supprime('documents', 'chemin');
drop trigger if exists fichier_document_groupe on public.documents;
create trigger fichier_document_groupe after delete on public.documents for each row when (old.cible_groupes is not null)
  execute function public.noter_fichier_supprime('mj', 'chemin');

-- Chaque fichier enregistré est rangé dans le dossier de son GN (ou de son compte)
create or replace function public.controle_chemin()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  col text := tg_argv[0];
  chemin text := to_jsonb(new) ->> col;
  dossier text := (to_jsonb(new) ->> tg_argv[1]) || '/';
begin
  if auth.uid() is null or chemin is null or (tg_op = 'UPDATE' and chemin = to_jsonb(old) ->> col and dossier = (to_jsonb(old) ->> tg_argv[1]) || '/') then
    return new;
  end if;
  if tg_table_name = 'documents' and to_jsonb(new) ->> 'cible_groupes' is not null then
    dossier := dossier || 'groupes/';
  end if;
  if not starts_with(chemin, dossier) or chemin like '%..%'
     or (tg_table_name = 'mj_fichiers' and split_part(chemin, '/', 2) in ('envois', 'groupes')) then
    raise exception 'Emplacement de fichier invalide';
  end if;
  return new;
end;
$$;
drop trigger if exists controle_chemin on public.documents;
create trigger controle_chemin before insert or update on public.documents for each row execute function public.controle_chemin('chemin', 'gn_id');
drop trigger if exists controle_chemin on public.mj_fichiers;
create trigger controle_chemin before insert or update on public.mj_fichiers for each row execute function public.controle_chemin('chemin', 'gn_id');
drop trigger if exists controle_chemin on public.equipe;
create trigger controle_chemin before insert or update on public.equipe for each row execute function public.controle_chemin('photo_chemin', 'gn_id');
drop trigger if exists controle_chemin on public.profiles;
create trigger controle_chemin before insert or update of photo_chemin on public.profiles for each row execute function public.controle_chemin('photo_chemin', 'id');
drop trigger if exists controle_logo on public.gns;
create trigger controle_logo before insert or update of logo_chemin on public.gns for each row execute function public.controle_chemin('logo_chemin', 'id');
drop trigger if exists controle_banniere on public.gns;
create trigger controle_banniere before insert or update of banniere_chemin on public.gns for each row execute function public.controle_chemin('banniere_chemin', 'id');

create or replace function public.controle_photos_souvenir()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is not null and exists (
    select 1 from jsonb_path_query(new.souvenir, 'lax $.photos[*].chemin') x
    where not starts_with(x #>> '{}', new.id || '/souvenir/') or x #>> '{}' like '%..%') then
    raise exception 'Emplacement de photo invalide';
  end if;
  return new;
end;
$$;
drop trigger if exists controle_souvenir on public.gns;
create trigger controle_souvenir before insert or update of souvenir on public.gns for each row execute function public.controle_photos_souvenir();

-- Lettres (e-mails) d'une annonce ciblée : cible « groupes:<id>,<id>… »
create or replace function public.destinataires_lettre(g uuid, cible text)
returns table (id uuid, email text)
language sql stable security definer set search_path = public
as $$
  select u.id, lower(u.email::text)
  from auth.users u join public.coordonnees c on c.id = u.id
  where u.email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and lower(u.email) not like '%.invalid'
    and case
      when g is null then cible = 'tous' or c.lettres_forge
      when cible like 'groupes:%' then c.lettres_gn and exists (
        select 1 from public.groupe_membres m join public.participations p on p.gn_id = m.gn_id and p.user_id = m.user_id
        where m.gn_id = g and m.user_id = u.id and not p.liste_attente
          and m.groupe_id::text = any(string_to_array(substr(cible, 9), ',')))
      else c.lettres_gn and exists (
        select 1 from public.participations p
        where p.gn_id = g and p.user_id = u.id and case cible
          when 'tous' then true
          when 'joueurs' then p.role = 'joueur' and not p.liste_attente
          when 'pnj' then p.role = 'pnj' and not p.liste_attente
          when 'attente' then p.liste_attente
          when 'orgas' then p.role in ('mj', 'mjplus')
        end)
    end;
$$;
revoke execute on function public.destinataires_lettre(uuid, text) from public, anon, authenticated;

-- Archivage (lecture seule) et journal des actions orgas
do $$
declare t text;
begin
  foreach t in array array['groupes', 'groupe_membres'] loop
    execute format('drop trigger if exists lecture_seule on public.%I', t);
    execute format('create trigger lecture_seule before insert or update or delete on public.%I for each row execute function public.bloquer_si_clos()', t);
    execute format('drop trigger if exists journal on public.%I', t);
    execute format('create trigger journal after insert or update or delete on public.%I for each row execute function public.journaliser()', t);
  end loop;
end $$;

-- =====================================================================
--  Lot U : dotations de matériel (module « dotations », désactivé par défaut)
-- =====================================================================
-- Une ligne = un objet donné (« Bourse de 10 pièces », « Lampe à huile »…), avec sa quantité, et sa source :
--   base       : pour tous (pour = joueurs, pnj ou tous)
--   competence : pour chaque joueur qui a cette compétence sur sa fiche
--   archetype  : pour chaque joueur de cet archétype
--   groupe     : pour chaque membre d'un groupe ou d'une faction (joueurs et PNJ, module « groupes »)
--   special    : pour une seule personne (joueur ou PNJ)
-- Ce que reçoit chacun est calculé dans le navigateur à partir de ces lignes et des fiches de perso.
create table if not exists public.dotations (
  id uuid primary key default gen_random_uuid(),
  gn_id uuid not null references public.gns(id) on delete cascade,
  source text not null,
  pour text not null default 'joueurs' check (pour in ('joueurs', 'pnj', 'tous')),
  competence_id uuid references public.competences(id) on delete cascade,
  archetype_id uuid references public.archetypes(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete cascade,
  groupe_id uuid references public.groupes(id) on delete cascade,
  objet text not null check (length(btrim(objet)) between 1 and 120),
  quantite int not null default 1 check (quantite between 1 and 9999),
  note text check (length(note) <= 300),
  created_at timestamptz not null default now(),
  constraint dotation_competence check ((source = 'competence') = (competence_id is not null)),
  constraint dotation_archetype check ((source = 'archetype') = (archetype_id is not null)),
  constraint dotation_special check ((source = 'special') = (user_id is not null))
);
create index if not exists dotations_gn on public.dotations (gn_id);
-- 20/12 : dotations par groupe ou faction (bases déjà créées : colonne et contraintes ajoutées ici)
alter table public.dotations add column if not exists groupe_id uuid references public.groupes(id) on delete cascade;
alter table public.dotations drop constraint if exists dotations_source_check;
alter table public.dotations add constraint dotations_source_check check (source in ('base', 'competence', 'archetype', 'groupe', 'special'));
alter table public.dotations drop constraint if exists dotation_groupe;
alter table public.dotations add constraint dotation_groupe check ((source = 'groupe') = (groupe_id is not null));

-- Matériel remis : coché à la distribution (une case par personne)
create table if not exists public.dotations_remises (
  gn_id uuid not null references public.gns(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  remis_le timestamptz not null default now(),
  remis_par uuid references public.profiles(id) on delete set null,
  primary key (gn_id, user_id)
);

-- Compétence, archétype et personne du même GN ; objet sans espaces autour
create or replace function public.protege_dotation()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.competence_id is not null and not exists (select 1 from public.competences where id = new.competence_id and gn_id = new.gn_id) then
    raise exception 'Compétence d''un autre GN';
  end if;
  if new.archetype_id is not null and not exists (select 1 from public.archetypes where id = new.archetype_id and gn_id = new.gn_id) then
    raise exception 'Archétype d''un autre GN';
  end if;
  if new.groupe_id is not null and not exists (select 1 from public.groupes where id = new.groupe_id and gn_id = new.gn_id) then
    raise exception 'Groupe d''un autre GN';
  end if;
  if new.user_id is not null and not public.participe(new.gn_id, new.user_id) then
    raise exception 'Cette personne ne participe pas à ce GN';
  end if;
  new.objet := btrim(new.objet);
  new.note := nullif(btrim(coalesce(new.note, '')), '');
  -- un groupe reçoit en entier (joueurs et PNJ) ; les autres sources hors « pour tous » visent les joueurs
  if new.source = 'groupe' then
    new.pour := 'tous';
  elsif new.source <> 'base' then
    new.pour := 'joueurs';
  end if;
  return new;
end;
$$;
drop trigger if exists protege_dotation on public.dotations;
create trigger protege_dotation before insert or update on public.dotations for each row execute function public.protege_dotation();

create or replace function public.maj_remise_dotation()
returns trigger
language plpgsql
as $$
begin
  new.remis_le := now();
  new.remis_par := auth.uid();
  return new;
end;
$$;
drop trigger if exists maj_remise_dotation on public.dotations_remises;
create trigger maj_remise_dotation before insert or update on public.dotations_remises for each row execute function public.maj_remise_dotation();

-- Quelqu'un quitte le GN : ses dotations spéciales et sa case « remis » partent avec lui
create or replace function public.retrait_dotations()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  delete from public.dotations where gn_id = old.gn_id and user_id = old.user_id;
  delete from public.dotations_remises where gn_id = old.gn_id and user_id = old.user_id;
  return null;
end;
$$;
drop trigger if exists retrait_dotations on public.participations;
create trigger retrait_dotations after delete on public.participations for each row execute function public.retrait_dotations();

alter table public.dotations enable row level security;
alter table public.dotations_remises enable row level security;
-- Les orgas voient tout ; chaque inscrit voit les règles communes (base, compétences, archétypes),
-- celles de ses groupes (un groupe secret ne se devine pas) et ses propres dotations spéciales, quand le module est activé
drop policy if exists "dotations: lecture" on public.dotations;
drop policy if exists "dotations: gestion" on public.dotations;
create policy "dotations: lecture" on public.dotations for select using (
  public.is_staff(gn_id)
  or (public.module_actif(gn_id, 'dotations') and public.is_membre(gn_id)
      and (source not in ('special', 'groupe') or user_id = auth.uid() or (source = 'groupe' and public.dans_groupe(groupe_id)))));
create policy "dotations: gestion" on public.dotations for all
  using (public.a_droit(gn_id, 'dotations')) with check (public.a_droit(gn_id, 'dotations'));

-- Tout ORGA peut cocher « remis » (distribution à l'accueil) ; chacun voit si son matériel est noté remis
drop policy if exists "dotations_remises: lecture" on public.dotations_remises;
drop policy if exists "dotations_remises: ajout" on public.dotations_remises;
drop policy if exists "dotations_remises: retrait" on public.dotations_remises;
create policy "dotations_remises: lecture" on public.dotations_remises for select
  using (public.is_staff(gn_id) or (user_id = auth.uid() and public.module_actif(gn_id, 'dotations')));
create policy "dotations_remises: ajout" on public.dotations_remises for insert
  with check (public.is_staff(gn_id) and public.participe(gn_id, user_id));
create policy "dotations_remises: retrait" on public.dotations_remises for delete using (public.is_staff(gn_id));

-- Archivage (lecture seule) et journal des actions orgas
do $$
declare t text;
begin
  foreach t in array array['dotations', 'dotations_remises'] loop
    execute format('drop trigger if exists lecture_seule on public.%I', t);
    execute format('create trigger lecture_seule before insert or update or delete on public.%I for each row execute function public.bloquer_si_clos()', t);
    execute format('drop trigger if exists journal on public.%I', t);
    execute format('create trigger journal after insert or update or delete on public.%I for each row execute function public.journaliser()', t);
  end loop;
end $$;


-- 20/12 : « Liste d'attente » et « Groupes d'amis » passent désactivés par défaut.
-- Les GN qui s'en servent déjà (quelqu'un en liste d'attente, ou un groupe d'amis créé) les gardent activés.
-- Rejouable sans risque : un GN où le module est désactivé ne peut plus avoir ni l'un ni l'autre.
update public.gns g set modules = coalesce(g.modules, '{}'::jsonb) || '{"attente": true}'::jsonb
  where g.modules ->> 'attente' is null
    and exists (select 1 from public.participations p where p.gn_id = g.id and p.liste_attente);
update public.gns g set modules = coalesce(g.modules, '{}'::jsonb) || '{"tablees": true}'::jsonb
  where g.modules ->> 'tablees' is null
    and exists (select 1 from public.tablees t where t.gn_id = g.id);


-- =====================================================================
-- ===== Lot W : documents demandés aux participants (module « envois »)
-- =====================================================================
-- L'ORGA+ (ou un ORGA chargé des inscriptions) dit quels documents il attend :
-- autorisation parentale, certificat médical, photo… Chaque inscrit dépose le sien ;
-- l'orga le marque « validé » ou le refuse avec un motif (le joueur est prévenu par e-mail).
-- Fichiers : bucket privé « mj », chemin <GN>/envois/<personne>/<fichier>, lus seulement
-- par la personne et par les orgas qui ont le droit « inscriptions ». Effacés 3 mois après le GN.
create table if not exists public.documents_demandes (
  id uuid primary key default gen_random_uuid(),
  gn_id uuid not null references public.gns(id) on delete cascade,
  titre text not null check (char_length(btrim(titre)) between 1 and 120),
  consigne text check (char_length(consigne) <= 2000),
  -- qui doit l'envoyer : joueurs, PNJ, tous les inscrits, ou seulement les mineurs le jour du jeu
  pour text not null default 'joueurs' check (pour in ('joueurs', 'pnj', 'tous', 'mineurs')),
  obligatoire boolean not null default true,
  echeance date,
  ordre int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists documents_demandes_gn on public.documents_demandes(gn_id);

create table if not exists public.documents_recus (
  id uuid primary key default gen_random_uuid(),
  demande_id uuid not null references public.documents_demandes(id) on delete cascade,
  gn_id uuid not null references public.gns(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  nom text not null check (char_length(nom) <= 200),
  chemin text not null,
  statut text not null default 'recu' check (statut in ('recu', 'valide', 'refuse')),
  motif text check (char_length(motif) <= 1000),
  depose_le timestamptz not null default now(),
  traite_le timestamptz,
  traite_par uuid references public.profiles(id) on delete set null,
  unique (demande_id, user_id)
);
create index if not exists documents_recus_gn on public.documents_recus(gn_id);

-- Dépôt par la personne elle-même ; traitement (statut, motif) par un orga chargé des inscriptions
create or replace function public.protege_document_recu()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  orga boolean := public.a_droit(new.gn_id, 'inscriptions');
begin
  if pg_trigger_depth() > 1 or auth.uid() is null then
    return new;
  end if;
  if not exists (select 1 from public.documents_demandes where id = new.demande_id and gn_id = new.gn_id) then
    raise exception 'Document demandé introuvable dans ce GN';
  end if;
  if new.chemin not like new.gn_id::text || '/envois/' || new.user_id::text || '/%' then
    raise exception 'Emplacement de fichier invalide';
  end if;
  if tg_op = 'INSERT' or new.chemin is distinct from old.chemin then
    -- nouveau fichier : seulement par la personne, et il repart à vérifier
    if new.user_id <> auth.uid() then
      raise exception 'Seule la personne concernée dépose son document';
    end if;
    if tg_op = 'UPDATE' and old.statut = 'valide' then
      raise exception 'Ce document est déjà validé par l’orga : demandez-lui avant de le remplacer';
    end if;
    new.statut := 'recu';
    new.motif := null;
    new.traite_le := null;
    new.traite_par := null;
    new.depose_le := now();
    return new;
  end if;
  -- changement de statut : réservé aux orgas
  if new.statut is distinct from old.statut or new.motif is distinct from old.motif then
    if not orga then
      raise exception 'Réservé aux orgas chargés des inscriptions';
    end if;
    if new.statut = 'refuse' and nullif(btrim(coalesce(new.motif, '')), '') is null then
      raise exception 'Indiquez au joueur pourquoi le document est refusé';
    end if;
    if new.statut <> 'refuse' then
      new.motif := null;
    end if;
    new.traite_le := case when new.statut = 'recu' then null else now() end;
    new.traite_par := case when new.statut = 'recu' then null else auth.uid() end;
  end if;
  new.user_id := old.user_id;
  new.gn_id := old.gn_id;
  new.demande_id := old.demande_id;
  new.depose_le := old.depose_le;
  return new;
end;
$$;
drop trigger if exists protege_document_recu on public.documents_recus;
create trigger protege_document_recu before insert or update on public.documents_recus for each row execute function public.protege_document_recu();

-- Document refusé : la personne est prévenue par e-mail, avec le motif
create or replace function public.prevenir_document_refuse()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  t text;
  n text;
begin
  if new.statut = 'refuse' and old.statut is distinct from 'refuse' then
    select d.titre, g.nom into t, n from public.documents_demandes d join public.gns g on g.id = d.gn_id where d.id = new.demande_id;
    perform public.ajouter_courriel(new.user_id, public.email_de(new.user_id),
      'Document à renvoyer : ' || t,
      'L’équipe orga de ' || n || ' n’a pas pu accepter votre document « ' || t || ' ».' || E'\n\n' ||
      'Motif : ' || new.motif || E'\n\n' || 'Vous pouvez en déposer un nouveau depuis votre espace.',
      'document_refuse', public.lien_gn(new.gn_id, 'envois'), 'Envoyer un nouveau document');
  end if;
  return null;
end;
$$;
revoke execute on function public.prevenir_document_refuse() from public, anon, authenticated;
drop trigger if exists prevenir_document_refuse on public.documents_recus;
create trigger prevenir_document_refuse after update on public.documents_recus for each row execute function public.prevenir_document_refuse();

-- Le fichier part avec la ligne (ou quand il est remplacé)
drop trigger if exists fichier_document_recu on public.documents_recus;
create trigger fichier_document_recu after delete or update of chemin on public.documents_recus
  for each row execute function public.noter_fichier_supprime('mj', 'chemin');

-- Quelqu'un quitte le GN : ses documents partent avec lui
create or replace function public.retrait_documents_recus()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  delete from public.documents_recus where gn_id = old.gn_id and user_id = old.user_id;
  return null;
end;
$$;
drop trigger if exists retrait_documents_recus on public.participations;
create trigger retrait_documents_recus after delete on public.participations for each row execute function public.retrait_documents_recus();

alter table public.documents_demandes enable row level security;
alter table public.documents_recus enable row level security;
drop policy if exists "documents_demandes: lecture" on public.documents_demandes;
drop policy if exists "documents_demandes: gestion" on public.documents_demandes;
create policy "documents_demandes: lecture" on public.documents_demandes for select
  using (public.is_staff(gn_id) or (public.is_membre(gn_id) and public.module_actif(gn_id, 'envois')));
create policy "documents_demandes: gestion" on public.documents_demandes for all
  using (public.a_droit(gn_id, 'inscriptions')) with check (public.a_droit(gn_id, 'inscriptions'));

drop policy if exists "documents_recus: lecture" on public.documents_recus;
drop policy if exists "documents_recus: depot" on public.documents_recus;
drop policy if exists "documents_recus: maj" on public.documents_recus;
drop policy if exists "documents_recus: retrait" on public.documents_recus;
create policy "documents_recus: lecture" on public.documents_recus for select
  using (user_id = auth.uid() or public.a_droit(gn_id, 'inscriptions'));
create policy "documents_recus: depot" on public.documents_recus for insert
  with check (user_id = auth.uid() and public.participe(gn_id, auth.uid()) and public.module_actif(gn_id, 'envois'));
create policy "documents_recus: maj" on public.documents_recus for update
  using (user_id = auth.uid() or public.a_droit(gn_id, 'inscriptions'));
create policy "documents_recus: retrait" on public.documents_recus for delete
  using ((user_id = auth.uid() and statut <> 'valide') or public.a_droit(gn_id, 'inscriptions'));

do $$
declare t text;
begin
  foreach t in array array['documents_demandes', 'documents_recus'] loop
    execute format('drop trigger if exists lecture_seule on public.%I', t);
    execute format('create trigger lecture_seule before insert or update or delete on public.%I for each row execute function public.bloquer_si_clos()', t);
    execute format('drop trigger if exists journal on public.%I', t);
    execute format('create trigger journal after insert or update or delete on public.%I for each row execute function public.journaliser()', t);
  end loop;
end $$;

-- Effacés 3 mois après la fin du GN (comme les infos de santé) : ils ne servent qu'à l'organiser
create or replace function public.nettoyage_documents_recus()
returns int
language plpgsql security definer set search_path = public
as $$
declare
  n int;
begin
  delete from public.documents_recus r using public.gns g
  where g.id = r.gn_id and coalesce(g.date_fin, g.date_debut) is not null
    and coalesce(g.date_fin, g.date_debut) < current_date - interval '3 months';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.nettoyage_documents_recus() from public, anon, authenticated;
-- ===== fin du lot W (documents)

-- ---------- Lot W : vérifier son mot de passe avant une action définitive ----------
-- (sans rouvrir de session, qui ferait perdre la double authentification)
create or replace function public.verifier_mot_de_passe(mdp text)
returns boolean
language plpgsql security definer set search_path = public, extensions
as $$
declare
  h text;
begin
  if auth.uid() is null then
    return false;
  end if;
  select encrypted_password into h from auth.users where id = auth.uid();
  if h is null or mdp is null then
    return false;
  end if;
  perform pg_sleep(0.3); -- freine les essais en rafale
  return h = crypt(mdp, h);
end;
$$;
revoke execute on function public.verifier_mot_de_passe(text) from public, anon;
grant execute on function public.verifier_mot_de_passe(text) to authenticated;


-- =====================================================================
-- ===== Lot X : annonces programmées, relances groupées
-- =====================================================================
-- ---------- Annonces programmées ----------
-- publie_le : à partir de quand les inscrits la voient (maintenant par défaut).
-- email_cible : destinataires de l'e-mail à envoyer à cette heure-là (même valeurs que les lettres) ;
-- email_envoye_le : quand il est parti. Les orgas voient tout, programmé compris.
alter table public.annonces add column if not exists publie_le timestamptz not null default now();
alter table public.annonces add column if not exists email_cible text;
alter table public.annonces add column if not exists email_envoye_le timestamptz;
create index if not exists annonces_programmees on public.annonces(publie_le) where email_cible is not null and email_envoye_le is null;

drop policy if exists "annonces: lecture membres" on public.annonces;
create policy "annonces: lecture membres" on public.annonces for select
  using (public.is_staff(gn_id)
         or (public.is_membre(gn_id) and publie_le <= now() and public.cible_pour_moi(gn_id, cible_groupes)));

-- Toutes les 15 minutes (relancer_envois) : envoie l'e-mail des annonces programmées arrivées à leur heure
create or replace function public.publier_annonces_programmees()
returns int
language plpgsql security definer set search_path = public
as $$
declare
  a record;
  n int := 0;
begin
  -- GN supprimé (désactivé) : rien ne part ; s'il est rétabli bien plus tard, on n'envoie pas une vieille annonce
  for a in select an.* from public.annonces an join public.gns g on g.id = an.gn_id and g.desactive_le is null
           where an.email_cible is not null and an.email_envoye_le is null and an.publie_le <= now()
             and an.publie_le > now() - interval '7 days'
           order by an.publie_le limit 20 loop
    -- marquée d'abord : jamais deux envois, même si la lettre échoue (limite du jour…)
    update public.annonces set email_envoye_le = now() where id = a.id;
    begin
      perform set_config('forge.programme', 'ok', true);
      perform public.envoyer_lettre(a.gn_id, a.email_cible, a.titre, a.contenu);
      perform set_config('forge.programme', '', true);
      n := n + 1;
    exception when others then
      perform set_config('forge.programme', '', true);
      raise notice 'Annonce programmée % : e-mail non envoyé (%)', a.id, sqlerrm;
    end;
  end loop;
  return n;
end;
$$;
revoke execute on function public.publier_annonces_programmees() from public, anon, authenticated;

-- Une annonce dont l'heure est passée ne change plus d'heure ni de destinataires d'e-mail
create or replace function public.protege_annonce()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    new.publie_le := greatest(coalesce(new.publie_le, now()), now() - interval '1 minute');
    new.email_envoye_le := null;
    if new.email_cible is not null and new.email_cible not in ('tous', 'joueurs', 'pnj', 'attente', 'orgas')
       and new.email_cible !~ '^groupes:[0-9a-f-]{36}(,[0-9a-f-]{36})*$' then
      raise exception 'Destinataires inconnus';
    end if;
  elsif pg_trigger_depth() = 1 and auth.uid() is not null then
    new.email_envoye_le := old.email_envoye_le;
    if old.publie_le <= now() then
      new.publie_le := old.publie_le;
      new.email_cible := old.email_cible;
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists protege_annonce on public.annonces;
create trigger protege_annonce before insert or update on public.annonces for each row execute function public.protege_annonce();

-- ---------- Relances groupées depuis le tableau de bord ----------
-- Un e-mail de rappel à ceux à qui il manque quelque chose (charte, fiche, logistique…).
-- Une relance de chaque sorte par GN et par 20 heures, pour ne pas harceler les joueurs.
create table if not exists public.relances (
  id bigint generated always as identity primary key,
  gn_id uuid not null references public.gns(id) on delete cascade,
  quoi text not null,
  nb int not null default 0,
  auteur uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists relances_gn on public.relances(gn_id, quoi, created_at desc);
alter table public.relances enable row level security;
drop policy if exists "relances: lecture" on public.relances;
create policy "relances: lecture" on public.relances for select using (public.is_staff(gn_id));

create or replace function public.relancer(g uuid, quoi text, ids uuid[])
returns int
language plpgsql security definer set search_path = public
as $$
declare
  nom_gn text := (select nom from public.gns where id = g);
  sujet text;
  corps text;
  vue text;
  bouton text;
  n int;
begin
  if not (public.a_droit(g, 'annonces') or public.a_droit(g, 'inscriptions')) then
    raise exception 'Réservé aux orgas chargés des annonces ou des inscriptions';
  end if;
  if public.gn_clos(g) then
    raise exception 'Ce GN est terminé';
  end if;
  if exists (select 1 from public.relances where gn_id = g and relances.quoi = relancer.quoi and created_at > now() - interval '20 hours') then
    raise exception 'Une relance de ce type est déjà partie dans les dernières 20 heures : laissez aux joueurs le temps de répondre';
  end if;
  case quoi
    when 'profil' then sujet := 'Votre profil est à compléter'; vue := 'inscription'; bouton := 'Compléter mon profil';
      corps := 'Il manque encore des informations à votre profil pour finaliser votre inscription à ' || nom_gn || ' (contacts, contact d''urgence…).';
    when 'charte' then sujet := 'La charte du GN est à accepter'; vue := 'securite'; bouton := 'Lire la charte';
      corps := 'L''équipe orga de ' || nom_gn || ' vous demande de lire et d''accepter la charte du GN (version en cours).';
    when 'image' then sujet := 'Droit à l''image : votre réponse est attendue'; vue := 'inscription'; bouton := 'Donner ma réponse';
      corps := 'Dites à l''équipe orga de ' || nom_gn || ' ce qu''elle peut faire des photos où vous apparaissez. Sans réponse, c''est un refus.';
    when 'fiche' then sujet := 'Votre fiche de personnage'; vue := 'personnage'; bouton := 'Ma fiche de perso';
      corps := 'Votre fiche de personnage pour ' || nom_gn || ' n''est pas encore envoyée aux orgas. Pensez à la compléter puis à l''envoyer.';
    when 'logistique' then sujet := 'Venir au GN : vos infos pratiques'; vue := 'logistique'; bouton := 'Remplir « Venir au GN »';
      corps := 'Pour préparer l''accueil, les repas et le couchage de ' || nom_gn || ', l''équipe orga a besoin de vos infos pratiques.';
    when 'paiement' then sujet := 'Votre paiement'; vue := 'inscription'; bouton := 'Voir mon inscription';
      corps := 'D''après l''équipe orga de ' || nom_gn || ', votre paiement n''est pas encore complet. Si c''est une erreur, répondez-leur depuis « Questions aux orgas ».';
    when 'documents' then sujet := 'Des documents sont attendus'; vue := 'envois'; bouton := 'Envoyer mes documents';
      corps := 'L''équipe orga de ' || nom_gn || ' attend encore un ou plusieurs documents de votre part (autorisation, certificat…).';
    else raise exception 'Relance inconnue';
  end case;
  insert into public.courriels (user_id, destinataire, sujet, corps, motif, lien, bouton, priorite)
  select p.user_id, public.email_de(p.user_id), left('[' || nom_gn || '] ' || sujet, 200),
         corps || E'\n\n—\nRappel envoyé par l''équipe orga de ' || nom_gn || ' sur ForgeRôle.',
         'relance', public.lien_gn(g, vue), bouton, 1
  from public.participations p
  where p.gn_id = g and p.user_id = any(ids) and p.role in ('joueur', 'pnj')
    and coalesce(public.email_de(p.user_id), '') ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    and lower(public.email_de(p.user_id)) not like '%.invalid';
  get diagnostics n = row_count;
  insert into public.relances (gn_id, quoi, nb, auteur) values (g, quoi, n, auth.uid());
  return n;
end;
$$;
revoke execute on function public.relancer(uuid, text, uuid[]) from public, anon;
grant execute on function public.relancer(uuid, text, uuid[]) to authenticated;

-- Dernière relance de chaque sorte (affichée à côté du bouton)
create or replace function public.dernieres_relances(g uuid)
returns table (quoi text, created_at timestamptz, nb int)
language sql stable security definer set search_path = public
as $$
  select distinct on (r.quoi) r.quoi, r.created_at, r.nb from public.relances r
  where r.gn_id = g and public.is_staff(g) order by r.quoi, r.created_at desc;
$$;
revoke execute on function public.dernieres_relances(uuid) from public, anon;
grant execute on function public.dernieres_relances(uuid) to authenticated;
-- ===== fin du lot X

-- =====================================================================
--  Formulaires (module « formulaires », désactivé par défaut)
--  Les orgas posent les mêmes questions à beaucoup de joueurs ou de PNJ ; chacun répond dans son espace.
--  Écrire, envoyer et lire les réponses : ORGA+ et ORGA à qui l'on a confié la responsabilité « formulaires ».
-- =====================================================================
-- questions : [{ id, type, libelle, aide, obligatoire, options, autre, max }]
--   type : texte, long, choix (une réponse), multiple (plusieurs), liste (menu déroulant), echelle (1 à max), nombre, date, section (titre seul)
create table if not exists public.formulaires (
  id uuid primary key default gen_random_uuid(),
  gn_id uuid not null references public.gns(id) on delete cascade,
  titre text not null check (char_length(btrim(titre)) between 1 and 150),
  intro text check (char_length(intro) <= 5000),
  pour text not null default 'joueurs' check (pour in ('joueurs', 'pnj', 'tous')),
  cible_groupes uuid[], -- vide (null) = tout le GN, sinon les membres de ces groupes ou factions
  anonyme boolean not null default false,
  echeance date,
  questions jsonb not null default '[]'::jsonb,
  statut text not null default 'brouillon' check (statut in ('brouillon', 'ouvert', 'clos')),
  ouvert_le timestamptz, -- première ouverture : ensuite un formulaire anonyme le reste
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists formulaires_gn on public.formulaires(gn_id);

create table if not exists public.formulaire_reponses (
  formulaire_id uuid not null references public.formulaires(id) on delete cascade,
  gn_id uuid not null references public.gns(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reponses jsonb not null default '{}'::jsonb, -- { <id de question>: texte, ou liste de textes (multiple) }
  repondu_le timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  primary key (formulaire_id, user_id)
);
create index if not exists formulaire_reponses_user on public.formulaire_reponses(user_id);
create index if not exists formulaire_reponses_gn on public.formulaire_reponses(gn_id);

create or replace function public.protege_formulaire()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  q jsonb;
  ids text[] := '{}';
begin
  if jsonb_typeof(new.questions) <> 'array' or jsonb_array_length(new.questions) > 60 then
    raise exception 'Un formulaire a 60 questions au plus';
  end if;
  for q in select * from jsonb_array_elements(new.questions) loop
    if coalesce(q ->> 'id', '') !~ '^[a-z0-9]{1,20}$' or q ->> 'id' = any(ids) then
      raise exception 'Question mal enregistrée : rechargez la page';
    end if;
    ids := ids || (q ->> 'id');
    if coalesce(q ->> 'type', '') not in ('texte', 'long', 'choix', 'multiple', 'liste', 'echelle', 'nombre', 'date', 'section') then
      raise exception 'Type de question inconnu';
    end if;
    if char_length(btrim(coalesce(q ->> 'libelle', ''))) not between 1 and 300 or char_length(q ->> 'aide') > 500 then
      raise exception 'Chaque question doit avoir un intitulé (300 caractères au plus)';
    end if;
    if q ->> 'type' in ('choix', 'multiple', 'liste') then
      if jsonb_typeof(q -> 'options') is distinct from 'array' or jsonb_array_length(q -> 'options') not between 1 and 50 then
        raise exception 'La question « % » doit proposer entre 1 et 50 choix', q ->> 'libelle';
      end if;
    end if;
    if q ->> 'type' = 'echelle' and coalesce(q ->> 'max', '5') !~ '^([3-9]|10)$' then
      raise exception 'Une échelle va de 1 à 10 au plus';
    end if;
  end loop;
  if new.statut <> 'brouillon' and not exists (select 1 from jsonb_array_elements(new.questions) x where x ->> 'type' <> 'section') then
    raise exception 'Ajoutez au moins une question avant de publier le formulaire';
  end if;
  if tg_op = 'UPDATE' then
    new.gn_id := old.gn_id;
    new.created_at := old.created_at;
    new.ouvert_le := old.ouvert_le;
    -- promesse faite aux joueurs : on ne lève pas l'anonymat d'un formulaire déjà ouvert
    if old.ouvert_le is not null and old.anonyme and not new.anonyme then
      raise exception 'Ce formulaire a été ouvert comme anonyme : il le reste';
    end if;
    if old.ouvert_le is not null and new.statut = 'brouillon' then
      raise exception 'Ce formulaire a déjà été ouvert : fermez-le plutôt que de le repasser en brouillon';
    end if;
  else
    new.ouvert_le := null;
  end if;
  if new.statut = 'ouvert' and new.ouvert_le is null then
    new.ouvert_le := now();
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists protege_formulaire on public.formulaires;
create trigger protege_formulaire before insert or update on public.formulaires for each row execute function public.protege_formulaire();

-- Ce formulaire s'adresse-t-il à cette personne ? (inscrite avec une place, bon rôle, bon groupe)
create or replace function public.formulaire_pour(g uuid, pour text, cibles uuid[], u uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.participations p
    where p.gn_id = g and p.user_id = u and not p.liste_attente
      and case formulaire_pour.pour when 'joueurs' then p.role = 'joueur' when 'pnj' then p.role = 'pnj' else p.role in ('joueur', 'pnj') end)
    and public.cible_pour(g, cibles, u);
$$;
revoke execute on function public.formulaire_pour(uuid, text, uuid[], uuid) from public, anon, authenticated;
create or replace function public.formulaire_pour_moi(g uuid, pour text, cibles uuid[])
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.is_membre(g) and public.module_actif(g, 'formulaires') and public.formulaire_pour(g, pour, cibles, auth.uid());
$$;

alter table public.formulaires enable row level security;
alter table public.formulaire_reponses enable row level security;
drop policy if exists "formulaires: lecture" on public.formulaires;
drop policy if exists "formulaires: gestion" on public.formulaires;
create policy "formulaires: lecture" on public.formulaires for select
  using (statut <> 'brouillon' and public.formulaire_pour_moi(gn_id, pour, cible_groupes));
create policy "formulaires: gestion" on public.formulaires for all
  using (public.a_droit(gn_id, 'formulaires')) with check (public.a_droit(gn_id, 'formulaires'));
-- chacun ne lit que ses réponses et les envoie par repondre_formulaire() ; les orgas passent par reponses_formulaire(), qui respecte l'anonymat
drop policy if exists "formulaire_reponses: les miennes" on public.formulaire_reponses;
create policy "formulaire_reponses: les miennes" on public.formulaire_reponses for select using (user_id = auth.uid());
revoke insert, update, delete on public.formulaire_reponses from anon, authenticated;

drop trigger if exists verifier_cible_groupes on public.formulaires;
create trigger verifier_cible_groupes before insert or update of cible_groupes on public.formulaires for each row execute function public.verifier_cible_groupes();
create or replace function public.retirer_groupe_des_formulaires()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  update public.formulaires set cible_groupes = array_remove(cible_groupes, old.id) where gn_id = old.gn_id and old.id = any(cible_groupes);
  return old;
end;
$$;
drop trigger if exists retirer_groupe_des_formulaires on public.groupes;
create trigger retirer_groupe_des_formulaires after delete on public.groupes for each row execute function public.retirer_groupe_des_formulaires();

drop trigger if exists lecture_seule on public.formulaires;
create trigger lecture_seule before insert or update or delete on public.formulaires for each row execute function public.bloquer_si_clos();
drop trigger if exists journal on public.formulaires;
create trigger journal after insert or update or delete on public.formulaires for each row execute function public.journaliser();

-- Quelqu'un quitte le GN : ses réponses partent avec lui
create or replace function public.retrait_formulaire_reponses()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  delete from public.formulaire_reponses where gn_id = old.gn_id and user_id = old.user_id;
  return null;
end;
$$;
drop trigger if exists retrait_formulaire_reponses on public.participations;
create trigger retrait_formulaire_reponses after delete on public.participations for each row execute function public.retrait_formulaire_reponses();

-- Un joueur envoie ou corrige ses réponses, tant que le formulaire est ouvert
create or replace function public.repondre_formulaire(f uuid, r jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  fo public.formulaires;
  q jsonb;
  k text;
  v jsonb;
  t text;
  propre jsonb := '{}'::jsonb;
begin
  select * into fo from public.formulaires where id = f for share;
  if fo.id is null or auth.uid() is null or fo.statut = 'brouillon' or not public.formulaire_pour_moi(fo.gn_id, fo.pour, fo.cible_groupes) then
    raise exception 'Ce formulaire ne vous est pas adressé';
  end if;
  if public.gn_clos(fo.gn_id) then
    raise exception 'Ce GN est terminé : il est en lecture seule.';
  end if;
  if fo.statut <> 'ouvert' or fo.echeance < (now() at time zone 'Europe/Paris')::date then
    raise exception 'Ce formulaire est fermé : écrivez à l’orga pour tout changement';
  end if;
  if jsonb_typeof(r) is distinct from 'object' or pg_column_size(r) > 200000 then
    raise exception 'Réponses trop longues';
  end if;
  for q in select * from jsonb_array_elements(fo.questions) loop
    k := q ->> 'id';
    v := r -> k;
    if q ->> 'type' = 'section' then
      continue;
    end if;
    if q ->> 'type' = 'multiple' then
      select coalesce(jsonb_agg(x), '[]'::jsonb) into v from (
        select distinct on (btrim(y)) btrim(y) as x from jsonb_array_elements_text(case when jsonb_typeof(v) = 'array' then v else '[]'::jsonb end) y
        where btrim(y) <> '') z;
      if jsonb_array_length(v) = 0 then v := null; end if;
      if not coalesce((q ->> 'autre')::boolean, false) and exists (select 1 from jsonb_array_elements(v) x where not (q -> 'options') @> x) then
        raise exception 'Choix inconnu pour « % » : rechargez la page', q ->> 'libelle';
      end if;
    else
      t := case when jsonb_typeof(v) in ('string', 'number') then nullif(btrim(r ->> k), '') end;
      if t is not null then
        if q ->> 'type' in ('choix', 'liste') and not (q -> 'options') @> to_jsonb(t)
           and not (q ->> 'type' = 'choix' and coalesce((q ->> 'autre')::boolean, false)) then
          raise exception 'Choix inconnu pour « % » : rechargez la page', q ->> 'libelle';
        elsif q ->> 'type' = 'echelle' and (t !~ '^\d{1,2}$' or t::int not between 1 and coalesce((q ->> 'max')::int, 5)) then
          raise exception 'Note hors de l’échelle pour « % »', q ->> 'libelle';
        elsif q ->> 'type' = 'nombre' and t !~ '^-?\d{1,12}([.,]\d{1,6})?$' then
          raise exception 'Un nombre est attendu pour « % »', q ->> 'libelle';
        elsif q ->> 'type' = 'date' and t !~ '^\d{4}-\d{2}-\d{2}$' then
          raise exception 'Une date est attendue pour « % »', q ->> 'libelle';
        end if;
      end if;
      v := to_jsonb(t);
    end if;
    if v is null then
      if coalesce((q ->> 'obligatoire')::boolean, false) then
        raise exception 'Répondez à la question « % »', q ->> 'libelle';
      end if;
    else
      propre := propre || jsonb_build_object(k, v);
    end if;
  end loop;
  insert into public.formulaire_reponses (formulaire_id, gn_id, user_id, reponses) values (f, fo.gn_id, auth.uid(), propre)
    on conflict (formulaire_id, user_id) do update set reponses = excluded.reponses, maj_le = now();
end;
$$;
revoke execute on function public.repondre_formulaire(uuid, jsonb) from public, anon;
grant execute on function public.repondre_formulaire(uuid, jsonb) to authenticated;

-- ---------- Côté orgas ----------
create or replace function public.compteurs_formulaires(g uuid)
returns table (id uuid, concernes int, reponses int)
language sql stable security definer set search_path = public
as $$
  select f.id,
    (select count(*)::int from public.participations p where p.gn_id = g
      and (public.formulaire_pour(g, f.pour, f.cible_groupes, p.user_id)
           or exists (select 1 from public.formulaire_reponses r where r.formulaire_id = f.id and r.user_id = p.user_id))),
    (select count(*)::int from public.formulaire_reponses r where r.formulaire_id = f.id)
  from public.formulaires f where f.gn_id = g and public.a_droit(g, 'formulaires');
$$;
revoke execute on function public.compteurs_formulaires(uuid) from public, anon;
grant execute on function public.compteurs_formulaires(uuid) to authenticated;

-- Qui a répondu, qui manque. Formulaire anonyme : rien, pour qu'on ne puisse pas rapprocher un nom d'une réponse.
create or replace function public.suivi_formulaire(f uuid)
returns table (user_id uuid, prenom text, nom text, role text, perso text, repondu_le timestamptz)
language sql stable security definer set search_path = public
as $$
  select p.user_id, pr.prenom, pr.nom, p.role, (select pe.nom from public.personnages pe where pe.gn_id = p.gn_id and pe.joueur_id = p.user_id), r.maj_le
  from public.formulaires fo
  join public.participations p on p.gn_id = fo.gn_id
  join public.profiles pr on pr.id = p.user_id
  left join public.formulaire_reponses r on r.formulaire_id = fo.id and r.user_id = p.user_id
  where fo.id = f and not fo.anonyme and public.a_droit(fo.gn_id, 'formulaires')
    and (r.user_id is not null or public.formulaire_pour(fo.gn_id, fo.pour, fo.cible_groupes, p.user_id))
  order by pr.prenom, pr.nom;
$$;
revoke execute on function public.suivi_formulaire(uuid) from public, anon;
grant execute on function public.suivi_formulaire(uuid) to authenticated;

-- Les réponses. Formulaire anonyme : sans nom ni date, dans un ordre au hasard, et seulement à partir de 3 réponses.
create or replace function public.reponses_formulaire(f uuid)
returns table (user_id uuid, prenom text, nom text, role text, perso text, reponses jsonb, maj_le timestamptz)
language plpgsql volatile security definer set search_path = public
as $$
declare
  fo public.formulaires;
begin
  select * into fo from public.formulaires where id = f;
  if fo.id is null or not public.a_droit(fo.gn_id, 'formulaires') then
    raise exception 'Réservé aux orgas chargés des formulaires';
  end if;
  if fo.anonyme then
    if (select count(*) from public.formulaire_reponses x where x.formulaire_id = f) >= 3 then
      return query select null::uuid, null::text, null::text, null::text, null::text, x.reponses, null::timestamptz
        from public.formulaire_reponses x where x.formulaire_id = f order by random();
    end if;
    return;
  end if;
  return query
    select x.user_id, pr.prenom, pr.nom, p.role, (select pe.nom from public.personnages pe where pe.gn_id = x.gn_id and pe.joueur_id = x.user_id), x.reponses, x.maj_le
    from public.formulaire_reponses x join public.profiles pr on pr.id = x.user_id
    left join public.participations p on p.gn_id = x.gn_id and p.user_id = x.user_id
    where x.formulaire_id = f order by x.repondu_le;
end;
$$;
revoke execute on function public.reponses_formulaire(uuid) from public, anon;
grant execute on function public.reponses_formulaire(uuid) to authenticated;

-- E-mail à ceux qui n'ont pas encore répondu ; rend le nombre d'e-mails ajoutés
create or replace function public.courriels_formulaire(fo public.formulaires, rappel boolean)
returns int
language plpgsql security definer set search_path = public
as $$
declare
  nom_gn text := (select nom from public.gns where id = fo.gn_id);
  n int;
begin
  insert into public.courriels (user_id, destinataire, sujet, corps, motif, lien, bouton, priorite)
  select p.user_id, lower(e.mail), left('[' || nom_gn || '] ' || case when rappel then 'Rappel : ' else '' end || fo.titre, 200),
         'L’équipe orga de ' || nom_gn || case when rappel then ' attend encore vos réponses au formulaire « ' else ' vous demande de répondre au formulaire « ' end || fo.titre || ' ».'
         || case when fo.echeance is not null then E'\n\nÀ remplir avant le ' || to_char(fo.echeance, 'DD/MM/YYYY') || ' inclus.' else '' end
         || case when fo.anonyme then E'\n\nVos réponses sont anonymes : l’orga ne voit pas qui a répondu quoi.' else '' end,
         case when rappel then 'relance' else 'formulaire' end, public.lien_gn(fo.gn_id, 'mes-formulaires/' || fo.id), 'Répondre au formulaire', 1
  from public.participations p cross join lateral (select public.email_de(p.user_id) as mail) e
  where p.gn_id = fo.gn_id and public.formulaire_pour(fo.gn_id, fo.pour, fo.cible_groupes, p.user_id)
    and not exists (select 1 from public.formulaire_reponses r where r.formulaire_id = fo.id and r.user_id = p.user_id)
    and coalesce(e.mail, '') ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and lower(e.mail) not like '%.invalid' and public.beta_adresse_ok(e.mail);
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.courriels_formulaire(public.formulaires, boolean) from public, anon, authenticated;

-- Ouvre le formulaire (ou le rouvre) ; prevenir : e-mail et message privé du bot Discord à chacun
create or replace function public.publier_formulaire(f uuid, prevenir boolean default false)
returns int
language plpgsql security definer set search_path = public
as $$
declare
  fo public.formulaires;
  n int := 0;
  p record;
begin
  select * into fo from public.formulaires where id = f for update;
  if fo.id is null or not public.a_droit(fo.gn_id, 'formulaires') then
    raise exception 'Réservé aux orgas chargés des formulaires';
  end if;
  if public.gn_clos(fo.gn_id) then
    raise exception 'Ce GN est terminé';
  end if;
  if fo.statut = 'ouvert' then
    raise exception 'Ce formulaire est déjà ouvert';
  end if;
  if fo.echeance < (now() at time zone 'Europe/Paris')::date then
    raise exception 'La date limite est passée : changez-la avant d’ouvrir le formulaire';
  end if;
  update public.formulaires set statut = 'ouvert' where id = f returning * into fo;
  if prevenir then
    if not public.module_actif(fo.gn_id, 'formulaires') then
      raise exception 'Activez d’abord le module Formulaires : sans lui, les joueurs ne peuvent pas répondre';
    end if;
    n := public.courriels_formulaire(fo, false);
    for p in select user_id from public.participations where gn_id = fo.gn_id and public.formulaire_pour(fo.gn_id, fo.pour, fo.cible_groupes, user_id) loop
      perform public.discord_mp(fo.gn_id, p.user_id, 'formulaire', jsonb_build_object('nom', fo.titre, 'echeance', fo.echeance, 'id', fo.id));
    end loop;
  end if;
  return n;
end;
$$;
revoke execute on function public.publier_formulaire(uuid, boolean) from public, anon;
grant execute on function public.publier_formulaire(uuid, boolean) to authenticated;

-- Rappel par e-mail à ceux qui n'ont pas répondu, une fois par 20 heures (comme les relances du tableau de bord)
create or replace function public.relancer_formulaire(f uuid)
returns int
language plpgsql security definer set search_path = public
as $$
declare
  fo public.formulaires;
  n int;
begin
  select * into fo from public.formulaires where id = f for update;
  if fo.id is null or not public.a_droit(fo.gn_id, 'formulaires') then
    raise exception 'Réservé aux orgas chargés des formulaires';
  end if;
  if fo.statut <> 'ouvert' or public.gn_clos(fo.gn_id) or not public.module_actif(fo.gn_id, 'formulaires')
     or fo.echeance < (now() at time zone 'Europe/Paris')::date then
    raise exception 'Ce formulaire est fermé';
  end if;
  if exists (select 1 from public.relances where gn_id = fo.gn_id and quoi = 'formulaire:' || f and created_at > now() - interval '20 hours') then
    raise exception 'Une relance est déjà partie dans les dernières 20 heures : laissez aux joueurs le temps de répondre';
  end if;
  n := public.courriels_formulaire(fo, true);
  insert into public.relances (gn_id, quoi, nb, auteur) values (fo.gn_id, 'formulaire:' || f, n, auth.uid());
  return n;
end;
$$;
revoke execute on function public.relancer_formulaire(uuid) from public, anon;
grant execute on function public.relancer_formulaire(uuid) to authenticated;

-- Réponses effacées 3 mois après la fin du GN, comme les documents envoyés
create or replace function public.nettoyage_formulaires()
returns int
language plpgsql security definer set search_path = public
as $$
declare
  n int;
begin
  delete from public.formulaire_reponses r using public.gns g
  where g.id = r.gn_id and coalesce(g.date_fin, g.date_debut) < current_date - interval '3 months';
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke execute on function public.nettoyage_formulaires() from public, anon, authenticated;
-- ===== fin des formulaires


-- =====================================================================
-- ===== Discord : comptes liés et bot ForgeRôle
--  - chacun peut lier son compte Discord à son profil (OAuth2, pseudo et identifiant seulement) ;
--  - serveur Discord de ForgeRôle : salons et rôles créés par le bot, rôles donnés selon le site
--    (Admin ForgeRôle, Orga, Joueur, Partenaire, Association), calendrier des GN, alertes admin ;
--  - module « discord » par GN (désactivé par défaut) : l'ORGA+ connecte le Discord du GN,
--    le bot donne les rôles Joueur, PNJ, Orga (et un par groupe ou faction non secret),
--    relaie les annonces et rappelle les tâches.
--  Tout passe par la fonction serveur forge-discord (aucune connexion permanente : gratuit).
--  Le bot ne lit jamais les messages des salons.
-- =====================================================================

-- ---------- Comptes Discord liés ----------
create table if not exists public.discord_comptes (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  discord_id text not null unique check (discord_id ~ '^[0-9]{5,25}$'),
  pseudo text not null check (length(pseudo) between 1 and 64),
  lie_le timestamptz not null default now()
);
alter table public.discord_comptes enable row level security;
drop policy if exists "discord_comptes: le sien" on public.discord_comptes;
create policy "discord_comptes: le sien" on public.discord_comptes for select using (user_id = auth.uid());
-- écriture : seulement la fonction serveur (liaison vérifiée par Discord) ; délier passe par elle aussi
revoke insert, update, delete on public.discord_comptes from anon, authenticated;

-- ---------- Liaisons en cours (le temps d'un aller-retour chez Discord) ----------
create table if not exists public.discord_etats (
  etat text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  but text not null check (but in ('compte', 'gn', 'forge')),
  gn_id uuid references public.gns(id) on delete cascade,
  cree_le timestamptz not null default now()
);
alter table public.discord_etats enable row level security;
revoke all on public.discord_etats from anon, authenticated;

-- Prépare un aller-retour chez Discord : lier son compte, connecter le Discord d'un GN (ORGA+)
-- ou le serveur de ForgeRôle (admin). Renvoie le jeton « state » à joindre à l'adresse Discord.
create or replace function public.discord_preparer(but text, g uuid default null)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  e text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if auth.uid() is null then raise exception 'Connectez-vous d''abord'; end if;
  if but = 'gn' and not public.is_mjplus(g) then raise exception 'Réservé aux ORGA+ du GN'; end if;
  if but = 'forge' and not public.is_super_admin() then raise exception 'Réservé à l''admin ForgeRôle'; end if;
  if but not in ('compte', 'gn', 'forge') then raise exception 'Demande inconnue'; end if;
  delete from public.discord_etats where cree_le < now() - interval '30 minutes' or user_id = auth.uid();
  insert into public.discord_etats (etat, user_id, but, gn_id) values (e, auth.uid(), but, case when but = 'gn' then g end);
  return e;
end;
$$;
revoke execute on function public.discord_preparer(text, uuid) from public, anon;
grant execute on function public.discord_preparer(text, uuid) to authenticated;

-- ---------- Discord d'un GN : serveur connecté et réglages du bot ----------
alter table public.gn_discord alter column url drop not null;
alter table public.gn_discord add column if not exists guild_id text check (guild_id ~ '^[0-9]{5,25}$');
alter table public.gn_discord add column if not exists guild_nom text;
alter table public.gn_discord add column if not exists relie_le timestamptz;
alter table public.gn_discord add column if not exists relie_par uuid references public.profiles(id) on delete set null;
alter table public.gn_discord add column if not exists salon_annonces text check (salon_annonces ~ '^[0-9]{5,25}$');
alter table public.gn_discord add column if not exists salon_rappels text check (salon_rappels ~ '^[0-9]{5,25}$');
alter table public.gn_discord add column if not exists salon_accueil text check (salon_accueil ~ '^[0-9]{5,25}$');
-- identifiants des rôles créés par le bot : { joueur, pnj, orga, groupes: { <groupe>: <rôle> } }
alter table public.gn_discord add column if not exists roles jsonb not null default '{}'::jsonb;
alter table public.gn_discord add column if not exists roles_groupes boolean not null default false;
-- mentionner les rôles Joueur / PNJ dans les annonces et rappels relayés
alter table public.gn_discord add column if not exists mentions boolean not null default false;
create index if not exists gn_discord_guild on public.gn_discord(guild_id) where guild_id is not null;
-- salons privés des groupes et factions, créés à la demande de l'ORGA+ : { _categorie: <id>, <groupe>: <salon> }
alter table public.gn_discord add column if not exists salons_groupes jsonb not null default '{}'::jsonb;

-- Les réglages du bot ne s'écrivent que par la fonction serveur, qui vérifie que les salons
-- appartiennent bien au serveur du GN (sinon un GN pourrait écrire chez un autre)
create or replace function public.protege_gn_discord()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    new.guild_id := null; new.guild_nom := null; new.relie_le := null; new.relie_par := null;
    new.salon_annonces := null; new.salon_rappels := null; new.salon_accueil := null;
    new.roles := '{}'::jsonb; new.roles_groupes := false; new.mentions := false; new.salons_groupes := '{}'::jsonb;
  else
    new.guild_id := old.guild_id; new.guild_nom := old.guild_nom; new.relie_le := old.relie_le; new.relie_par := old.relie_par;
    new.salon_annonces := old.salon_annonces; new.salon_rappels := old.salon_rappels; new.salon_accueil := old.salon_accueil;
    new.roles := old.roles; new.roles_groupes := old.roles_groupes; new.mentions := old.mentions;
    new.salons_groupes := old.salons_groupes;
  end if;
  return new;
end;
$$;
drop trigger if exists protege_gn_discord on public.gn_discord;
create trigger protege_gn_discord before insert or update on public.gn_discord for each row execute function public.protege_gn_discord();
-- un ORGA+ qui efface le lien d'invitation ne déconnecte pas le bot : la ligne reste si un serveur est relié
create or replace function public.garde_gn_discord()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is not null and old.guild_id is not null then
    update public.gn_discord set url = null, public = false where gn_id = old.gn_id;
    return null;
  end if;
  return old;
end;
$$;
drop trigger if exists garde_gn_discord on public.gn_discord;
create trigger garde_gn_discord before delete on public.gn_discord for each row execute function public.garde_gn_discord();

-- ---------- Serveur Discord de ForgeRôle ----------
-- { guild, guild_nom, roles: { admin, moderation, orga, joueur, partenaire, association },
--   salons: { bienvenue, annonces, calendrier, alertes, … }, messages, choix (rôles à choisir soi-même, sans droits),
--   animation: { sondage, soiree, evenement }, a_faire (étapes restant à l'admin) } — écrit par la fonction serveur
alter table public.forge_reglages add column if not exists discord_bot jsonb not null default '{}'::jsonb;

-- ---------- Annonces relayées et GN annoncés ----------
alter table public.annonces add column if not exists discord_le timestamptz;
alter table public.gns add column if not exists discord_calendrier_le timestamptz;
-- « Afficher dans la recherche de joueurs » (#recherche-joueurs-pnj du serveur ForgeRôle), réglé par l'ORGA+
alter table public.gns add column if not exists discord_recherche boolean not null default true;

-- ---------- File de travail du bot ----------
-- quoi : roles (un membre, sur le serveur du GN ou de ForgeRôle), compte (tous les serveurs d'un membre),
-- retirer (compte délié ou supprimé), roles_gn (créer les rôles du GN et resynchroniser tout le monde),
-- annonce, rappel, calendrier, alerte, sondage, recherche, installer (à la publication)
create table if not exists public.discord_file (
  id bigint generated always as identity primary key,
  quoi text not null,
  gn_id uuid references public.gns(id) on delete cascade,
  user_id uuid,
  donnees jsonb not null default '{}'::jsonb,
  essais int not null default 0,
  erreur text,
  reserve_le timestamptz,
  cree_le timestamptz not null default now()
);
create index if not exists discord_file_attente on public.discord_file(id) where essais < 5;
alter table public.discord_file enable row level security;
revoke all on public.discord_file from anon, authenticated;

-- Le module Discord est-il en marche pour ce GN (module coché et serveur connecté) ?
create or replace function public.discord_gn_actif(g uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select public.module_actif(g, 'discord', false)
     and exists (select 1 from public.gn_discord d join public.gns on gns.id = d.gn_id
                 where d.gn_id = g and d.guild_id is not null and gns.desactive_le is null);
$$;
revoke execute on function public.discord_gn_actif(uuid) from public, anon, authenticated;

create or replace function public.discord_forge_actif()
returns boolean
language sql stable security definer set search_path = public
as $$ select coalesce((select discord_bot ->> 'guild' from public.forge_reglages where id = 1), '') <> ''; $$;
revoke execute on function public.discord_forge_actif() from public, anon, authenticated;

create or replace function public.discord_ajouter(quoi text, g uuid default null, u uuid default null, d jsonb default '{}'::jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  -- une même demande de rôles déjà en attente suffit
  if quoi in ('roles', 'compte', 'roles_gn', 'evenement') and exists (
       select 1 from public.discord_file f where f.quoi = discord_ajouter.quoi and f.essais = 0 and f.reserve_le is null
         and f.gn_id is not distinct from g and f.user_id is not distinct from u) then
    -- on garde les précisions de la nouvelle demande (ex. « la bannière a changé »)
    if d <> '{}'::jsonb then
      update public.discord_file f set donnees = f.donnees || d
      where f.quoi = discord_ajouter.quoi and f.essais = 0 and f.reserve_le is null
        and f.gn_id is not distinct from g and f.user_id is not distinct from u;
    end if;
    return;
  end if;
  insert into public.discord_file (quoi, gn_id, user_id, donnees) values (quoi, g, u, d);
end;
$$;
revoke execute on function public.discord_ajouter(text, uuid, uuid, jsonb) from public, anon, authenticated;

-- Réveille la fonction serveur dès qu'il y a du travail
create or replace function public.discord_file_ajoutee()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform public.appeler_fonction('forge-discord', '{"file": true}'::jsonb);
  return null;
end;
$$;
drop trigger if exists discord_file_ajoutee on public.discord_file;
create trigger discord_file_ajoutee after insert on public.discord_file for each statement execute function public.discord_file_ajoutee();

-- La fonction serveur prend un lot de travail (sans doublon si deux appels se croisent)
create or replace function public.discord_reserver(n int default 30)
returns setof public.discord_file
language sql security definer set search_path = public
as $$
  update public.discord_file f set reserve_le = now(), essais = f.essais + 1
  where f.id in (select id from public.discord_file
                 where essais < 5 and (reserve_le is null or reserve_le < now() - interval '5 minutes')
                 order by id limit n for update skip locked)
  returning f.*;
$$;
revoke execute on function public.discord_reserver(int) from public, anon, authenticated;
grant execute on function public.discord_reserver(int) to service_role;

-- ---------- Ce qui change les rôles d'un membre ----------
create or replace function public.discord_participation()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  u uuid := coalesce(new.user_id, old.user_id);
  g uuid := coalesce(new.gn_id, old.gn_id);
begin
  if not exists (select 1 from public.discord_comptes where user_id = u) then return null; end if;
  if public.discord_gn_actif(g) then perform public.discord_ajouter('roles', g, u); end if;
  if public.discord_forge_actif() then perform public.discord_ajouter('roles', null, u); end if;
  return null;
end;
$$;
drop trigger if exists discord_participation on public.participations;
create trigger discord_participation after insert or delete or update of role, liste_attente, inscription_valide_le
  on public.participations for each row execute function public.discord_participation();

create or replace function public.discord_groupe_membre()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  u uuid := coalesce(new.user_id, old.user_id);
  g uuid := coalesce(new.gn_id, old.gn_id);
begin
  if exists (select 1 from public.discord_comptes where user_id = u)
     and public.discord_gn_actif(g)
     and exists (select 1 from public.gn_discord where gn_id = g and (roles_groupes or salons_groupes <> '{}'::jsonb)) then
    perform public.discord_ajouter('roles', g, u);
  end if;
  return null;
end;
$$;
drop trigger if exists discord_groupe_membre on public.groupe_membres;
create trigger discord_groupe_membre after insert or delete on public.groupe_membres
  for each row execute function public.discord_groupe_membre();

-- groupe créé, renommé, rendu secret ou supprimé : rôles du GN à revoir
create or replace function public.discord_groupe()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  g uuid := coalesce(new.gn_id, old.gn_id);
begin
  if public.discord_gn_actif(g) and exists (select 1 from public.gn_discord where gn_id = g and (roles_groupes or salons_groupes <> '{}'::jsonb)) then
    perform public.discord_ajouter('roles_gn', g);
  end if;
  return null;
end;
$$;
drop trigger if exists discord_groupe on public.groupes;
create trigger discord_groupe after insert or delete or update of nom, secret, couleur on public.groupes
  for each row execute function public.discord_groupe();

create or replace function public.discord_vitrine_gerant()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  u uuid := coalesce(new.user_id, old.user_id);
begin
  if public.discord_forge_actif() and exists (select 1 from public.discord_comptes where user_id = u) then
    perform public.discord_ajouter('roles', null, u);
  end if;
  return null;
end;
$$;
drop trigger if exists discord_vitrine_gerant on public.vitrine_gerants;
create trigger discord_vitrine_gerant after insert or delete on public.vitrine_gerants
  for each row execute function public.discord_vitrine_gerant();

create or replace function public.discord_admin_change()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if public.discord_forge_actif() and exists (select 1 from public.discord_comptes where user_id = new.id) then
    perform public.discord_ajouter('roles', null, new.id);
  end if;
  return null;
end;
$$;
drop trigger if exists discord_admin_change on public.profiles;
create trigger discord_admin_change after update of super_admin on public.profiles
  for each row when (old.super_admin is distinct from new.super_admin) execute function public.discord_admin_change();

-- compte lié : rôles partout ; compte délié ou supprimé : rôles retirés partout
create or replace function public.discord_compte_change()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    perform public.discord_ajouter('compte', null, new.user_id);
  else
    insert into public.discord_file (quoi, donnees) values ('retirer', jsonb_build_object('discord_id', old.discord_id));
  end if;
  return null;
end;
$$;
drop trigger if exists discord_compte_change on public.discord_comptes;
create trigger discord_compte_change after insert or delete on public.discord_comptes
  for each row execute function public.discord_compte_change();

-- Rôles qu'un membre doit avoir sur un serveur Discord : réunion des GN reliés à ce serveur,
-- plus les rôles de ForgeRôle si c'est le serveur de ForgeRôle
create or replace function public.discord_roles_voulus(u uuid, guild text)
returns text[]
language plpgsql stable security definer set search_path = public
as $$
declare
  r text[] := '{}';
  f jsonb := (select discord_bot from public.forge_reglages where id = 1);
  d record;
begin
  for d in
    select gd.*, p.role, p.liste_attente, p.inscription_valide_le
    from public.gn_discord gd
      join public.gns g on g.id = gd.gn_id and g.desactive_le is null
      join public.participations p on p.gn_id = gd.gn_id and p.user_id = u
    where gd.guild_id = guild and public.module_actif(gd.gn_id, 'discord', false)
  loop
    if d.role in ('mj', 'mjplus') then
      r := r || coalesce(d.roles ->> 'orga', '');
    elsif d.inscription_valide_le is not null and not d.liste_attente then
      r := r || coalesce(d.roles ->> (case d.role when 'pnj' then 'pnj' else 'joueur' end), '');
      if d.roles_groupes then
        r := r || coalesce((select array_agg(d.roles -> 'groupes' ->> gm.groupe_id::text)
                            from public.groupe_membres gm join public.groupes gr on gr.id = gm.groupe_id and not gr.secret
                            where gm.gn_id = d.gn_id and gm.user_id = u), '{}');
      end if;
    end if;
  end loop;
  if guild = f ->> 'guild' then
    if (select super_admin from public.profiles where id = u) then r := r || coalesce(f -> 'roles' ->> 'admin', ''); end if;
    if exists (select 1 from public.participations p join public.gns g on g.id = p.gn_id and g.desactive_le is null
               where p.user_id = u and p.role in ('mj', 'mjplus')) then
      r := r || coalesce(f -> 'roles' ->> 'orga', '');
    end if;
    if exists (select 1 from public.participations p join public.gns g on g.id = p.gn_id and g.desactive_le is null
               where p.user_id = u and p.role in ('joueur', 'pnj')) then
      r := r || coalesce(f -> 'roles' ->> 'joueur', '');
    end if;
    if exists (select 1 from public.vitrine_gerants v join public.partenaires pa on pa.id = v.vitrine_id and pa.actif
               where v.user_id = u and pa.genre = 'partenaire') then
      r := r || coalesce(f -> 'roles' ->> 'partenaire', '');
    end if;
    if exists (select 1 from public.vitrine_gerants v join public.partenaires pa on pa.id = v.vitrine_id and pa.actif
               where v.user_id = u and pa.genre = 'association') then
      r := r || coalesce(f -> 'roles' ->> 'association', '');
    end if;
  end if;
  return array(select distinct x from unnest(r) x where x ~ '^[0-9]+$');
end;
$$;
revoke execute on function public.discord_roles_voulus(uuid, text) from public, anon, authenticated;
grant execute on function public.discord_roles_voulus(uuid, text) to service_role;

-- Tous les rôles que le bot gère sur un serveur (il ne touche jamais aux autres)
create or replace function public.discord_roles_geres(guild text)
returns text[]
language sql stable security definer set search_path = public
as $$
  select array(select distinct x from (
    select gd.roles ->> k as x from public.gn_discord gd, unnest(array['joueur', 'pnj', 'orga']) k where gd.guild_id = guild
    union all
    select v from public.gn_discord gd, jsonb_each_text(coalesce(gd.roles -> 'groupes', '{}'::jsonb)) e(k, v) where gd.guild_id = guild
    union all
    select f.discord_bot -> 'roles' ->> k from public.forge_reglages f, unnest(array['admin', 'orga', 'joueur', 'partenaire', 'association']) k
      where f.id = 1 and f.discord_bot ->> 'guild' = guild
  ) t where x ~ '^[0-9]+$');
$$;
revoke execute on function public.discord_roles_geres(text) from public, anon, authenticated;
grant execute on function public.discord_roles_geres(text) to service_role;

-- Tâches d'un joueur (commande /mes-taches) : celles qui le concernent, faites ou non
create or replace function public.discord_taches(u uuid, g uuid)
returns jsonb
language sql stable security definer set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('titre', t.titre, 'echeance', t.echeance, 'fait', public.tache_faite(t, u))
                            order by t.echeance nulls last, t.ordre), '[]'::jsonb)
  from public.taches t
  join public.participations p on p.gn_id = t.gn_id and p.user_id = u and p.role in ('joueur', 'pnj')
  where t.gn_id = g and public.module_actif(g, 'taches', true) and public.cible_pour(t.gn_id, t.cible_groupes, u)
    -- un PNJ n'a ni fiche de personnage ni BG
    and (p.role <> 'pnj' or t.verification not in ('fiche_envoyee', 'fiche_validee', 'bg_recu'));
$$;
revoke execute on function public.discord_taches(uuid, uuid) from public, anon, authenticated;
grant execute on function public.discord_taches(uuid, uuid) to service_role;

-- ---------- Annonces relayées sur le Discord du GN ----------
-- Seules les annonces pour tout le GN (pas celles réservées à des groupes), dès leur heure de publication,
-- jamais celles d'avant la connexion du serveur ni de plus de 2 jours
create or replace function public.discord_annonces_dues()
returns int
language plpgsql security definer set search_path = public
as $$
declare
  a record;
  n int := 0;
begin
  for a in
    select an.id, an.gn_id from public.annonces an
      join public.gn_discord d on d.gn_id = an.gn_id and d.guild_id is not null and d.salon_annonces is not null
    where an.discord_le is null and an.publie_le <= now() and an.publie_le > now() - interval '2 days'
      and an.created_at >= d.relie_le and an.cible_groupes is null and public.discord_gn_actif(an.gn_id)
    order by an.publie_le limit 20
  loop
    update public.annonces set discord_le = now() where id = a.id;
    perform public.discord_ajouter('annonce', a.gn_id, null, jsonb_build_object('annonce', a.id));
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function public.discord_annonces_dues() from public, anon, authenticated;

create or replace function public.discord_annonce_ajoutee()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  perform public.discord_annonces_dues();
  return null;
end;
$$;
drop trigger if exists discord_annonce_ajoutee on public.annonces;
create trigger discord_annonce_ajoutee after insert on public.annonces
  for each statement execute function public.discord_annonce_ajoutee();

-- ---------- Rappels des tâches (chaque matin, 3 jours avant l'échéance) ----------
create or replace function public.discord_rappels()
returns int
language plpgsql security definer set search_path = public
as $$
declare
  g record;
  n int := 0;
begin
  for g in
    select d.gn_id from public.gn_discord d join public.gns on gns.id = d.gn_id and gns.statut = 'publie'
    where d.salon_rappels is not null and public.discord_gn_actif(d.gn_id) and public.module_actif(d.gn_id, 'taches', true)
      and exists (select 1 from public.taches t where t.gn_id = d.gn_id and t.echeance = current_date + 3 and t.cible_groupes is null)
  loop
    perform public.discord_ajouter('rappel', g.gn_id, null, jsonb_build_object('jour', current_date + 3));
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function public.discord_rappels() from public, anon, authenticated;

-- ---------- Calendrier : un GN publié est annoncé sur le serveur ForgeRôle ----------
create or replace function public.discord_gn_publie()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.statut = 'publie' and old.statut is distinct from 'publie' and new.discord_calendrier_le is null
     and new.desactive_le is null and public.discord_forge_actif() then
    update public.gns set discord_calendrier_le = now() where id = new.id;
    perform public.discord_ajouter('calendrier', new.id);
  end if;
  return null;
end;
$$;
drop trigger if exists discord_gn_publie on public.gns;
create trigger discord_gn_publie after update of statut on public.gns
  for each row execute function public.discord_gn_publie();

-- ---------- Alertes pour l'équipe ForgeRôle (nouvelle demande de contact ou suggestion) ----------
-- Seulement le motif et le sujet : ni nom ni e-mail sur Discord
create or replace function public.discord_demande()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.gn_id is null and public.discord_forge_actif() then
    perform public.discord_ajouter('alerte', null, null, jsonb_build_object('motif', new.motif, 'sujet', left(coalesce(new.sujet, ''), 150)));
  end if;
  return null;
end;
$$;
drop trigger if exists discord_demande on public.demandes;
create trigger discord_demande after insert on public.demandes
  for each row execute function public.discord_demande();

-- ---------- #recherche-joueurs-pnj : les GN à venir qui ont des places, chaque lundi à 18 h (heure de Paris) ----------
-- Publiés, ouverts à tous (jamais ceux sur invitation), non désactivés, si l'ORGA+ a laissé la case cochée.
-- reste_joueurs null = pas de limite ; les plus proches d'abord
create or replace function public.discord_gns_recherche()
returns table (slug text, nom text, date_debut date, date_fin date, lieu text, prix_joueur text, prix_pnj text, reste_joueurs int, reste_pnj int)
language sql stable security definer set search_path = public
as $$
  select * from (
    select g.slug, g.nom, g.date_debut, g.date_fin, g.lieu, g.prix_joueur, g.prix_pnj,
      case when g.places_max is not null then greatest(g.places_max - public.nb_joueurs(g.id, 'joueur'), 0) end as reste_joueurs,
      case when public.module_actif(g.id, 'pnj', true) then greatest(coalesce(g.places_pnj, 0) - public.nb_joueurs(g.id, 'pnj'), 0) else 0 end as reste_pnj
    from public.gns g
    where g.statut = 'publie' and g.desactive_le is null and g.discord_recherche and g.inscription_mode = 'directe' and g.date_debut > current_date
  ) x
  where x.reste_joueurs is null or x.reste_joueurs > 0 or x.reste_pnj > 0
  order by x.date_debut, x.nom;
$$;
revoke execute on function public.discord_gns_recherche() from public, anon, authenticated;
grant execute on function public.discord_gns_recherche() to service_role;

-- Appelée à 16 h et 17 h UTC : une seule des deux est 18 h à Paris, été comme hiver
create or replace function public.discord_recherche()
returns void
language sql security definer set search_path = public
as $$
  select public.discord_ajouter('recherche')
  where extract(hour from now() at time zone 'Europe/Paris') = 18 and public.discord_forge_actif();
$$;
revoke execute on function public.discord_recherche() from public, anon, authenticated;

-- ---------- Sondage du mois sur le serveur ForgeRôle (le 5, si l'admin l'a activé) ----------
create or replace function public.discord_sondage()
returns void
language sql security definer set search_path = public
as $$
  select public.discord_ajouter('sondage')
  where extract(day from current_date) = 5
    and exists (select 1 from public.forge_reglages where id = 1 and discord_bot -> 'animation' ->> 'sondage' = 'true');
$$;
revoke execute on function public.discord_sondage() from public, anon, authenticated;

-- Ménage : travail fini ou abandonné, liaisons expirées
create or replace function public.discord_menage()
returns void
language sql security definer set search_path = public
as $$
  delete from public.discord_file where cree_le < now() - interval '7 days';
  delete from public.discord_etats where cree_le < now() - interval '30 minutes';
$$;
revoke execute on function public.discord_menage() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('forge-discord-rappels', '0 8 * * *', 'select public.discord_rappels(); select public.discord_sondage(); select public.discord_menage();');
    perform cron.schedule('forge-discord-recherche', '0 16,17 * * 1', 'select public.discord_recherche();');
  end if;
exception when others then
  raise notice 'Rappels Discord non planifiés : %', sqlerrm;
end;
$$;
-- ===== fin Discord

-- ===== Discord, suite : messages privés, alertes orga, événements Discord, partenaires
-- options du bot d'un GN (toutes écrites par la fonction serveur)
alter table public.gn_discord add column if not exists messages_prives boolean not null default true;
alter table public.gn_discord add column if not exists salon_orga text check (salon_orga ~ '^[0-9]{5,25}$');
alter table public.gn_discord add column if not exists evenement boolean not null default true;
alter table public.gn_discord add column if not exists evenement_id text;
alter table public.gns add column if not exists discord_evenement_id text;   -- événement sur le serveur ForgeRôle
alter table public.partenaires add column if not exists discord_le timestamptz;

create or replace function public.protege_gn_discord_suite()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then return new; end if;
  if tg_op = 'INSERT' then
    new.messages_prives := true; new.salon_orga := null; new.evenement := true; new.evenement_id := null;
  else
    new.messages_prives := old.messages_prives; new.salon_orga := old.salon_orga;
    new.evenement := old.evenement; new.evenement_id := old.evenement_id;
  end if;
  return new;
end;
$$;
drop trigger if exists protege_gn_discord_suite on public.gn_discord;
create trigger protege_gn_discord_suite before insert or update on public.gn_discord for each row execute function public.protege_gn_discord_suite();

-- Message privé à un joueur (s'il a lié son compte et que le GN l'autorise)
-- chacun peut refuser les messages privés du bot (Mon profil > Compte Discord)
alter table public.discord_comptes add column if not exists messages_prives boolean not null default true;
create or replace function public.discord_mp_choix(oui boolean)
returns void
language sql security definer set search_path = public
as $$ update public.discord_comptes set messages_prives = coalesce(oui, true) where user_id = auth.uid(); $$;
revoke execute on function public.discord_mp_choix(boolean) from public, anon;
grant execute on function public.discord_mp_choix(boolean) to authenticated;

create or replace function public.discord_mp(g uuid, u uuid, quoi text, d jsonb default '{}'::jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if exists (select 1 from public.discord_comptes where user_id = u and messages_prives)
     and public.discord_gn_actif(g)
     and exists (select 1 from public.gn_discord where gn_id = g and messages_prives) then
    perform public.discord_ajouter('mp', g, u, d || jsonb_build_object('sujet', quoi));
  end if;
end;
$$;
revoke execute on function public.discord_mp(uuid, uuid, text, jsonb) from public, anon, authenticated;

-- Alerte dans le salon orga du GN
create or replace function public.discord_alerte_orga(g uuid, d jsonb)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if public.discord_gn_actif(g) and exists (select 1 from public.gn_discord where gn_id = g and salon_orga is not null) then
    perform public.discord_ajouter('alerte_orga', g, null, d);
  end if;
end;
$$;
revoke execute on function public.discord_alerte_orga(uuid, jsonb) from public, anon, authenticated;

-- Fiche de perso : envoyée (alerte orga) ou validée (message au joueur)
create or replace function public.discord_fiche()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.statut = 'soumis' and old.statut is distinct from 'soumis' then
    perform public.discord_alerte_orga(new.gn_id, jsonb_build_object('sujet', 'fiche', 'nom', coalesce(new.nom, '')));
  elsif new.statut = 'valide' and old.statut is distinct from 'valide' then
    perform public.discord_mp(new.gn_id, new.joueur_id, 'fiche', jsonb_build_object('nom', coalesce(new.nom, '')));
  end if;
  return null;
end;
$$;
drop trigger if exists discord_fiche on public.personnages;
create trigger discord_fiche after update of statut on public.personnages for each row execute function public.discord_fiche();

-- BG visible du joueur (double validation)
create or replace function public.discord_bg()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.valide_referent_le is not null and new.valide_mjplus_le is not null
     and (old.valide_referent_le is null or old.valide_mjplus_le is null) then
    perform public.discord_mp(new.gn_id, new.joueur_id, 'bg', jsonb_build_object('nom', new.nom));
  end if;
  return null;
end;
$$;
drop trigger if exists discord_bg on public.bg_fichiers;
create trigger discord_bg after update of valide_referent_le, valide_mjplus_le on public.bg_fichiers for each row execute function public.discord_bg();

-- Documents à envoyer : reçu (alerte orga), refusé (message au joueur, avec le motif)
create or replace function public.discord_document()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  titre text := (select titre from public.documents_demandes where id = new.demande_id);
begin
  if tg_op = 'INSERT' or (new.statut = 'recu' and old.chemin is distinct from new.chemin) then
    perform public.discord_alerte_orga(new.gn_id, jsonb_build_object('sujet', 'document', 'nom', coalesce(titre, '')));
  elsif new.statut = 'refuse' and old.statut is distinct from 'refuse' then
    perform public.discord_mp(new.gn_id, new.user_id, 'document', jsonb_build_object('nom', coalesce(titre, ''), 'motif', coalesce(new.motif, '')));
  end if;
  return null;
end;
$$;
drop trigger if exists discord_document on public.documents_recus;
create trigger discord_document after insert or update on public.documents_recus for each row execute function public.discord_document();

-- Question d'un joueur aux orgas du GN
create or replace function public.discord_question()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.gn_id is not null then
    perform public.discord_alerte_orga(new.gn_id, jsonb_build_object('sujet', 'question', 'nom', left(coalesce(new.sujet, ''), 150)));
  end if;
  return null;
end;
$$;
drop trigger if exists discord_question on public.demandes;
create trigger discord_question after insert on public.demandes for each row execute function public.discord_question();

-- Événement Discord du GN : créé ou mis à jour quand le GN est publié ou change de ce qu'affiche l'événement
-- (dates, lieu, nom, présentation, tarifs, places, bannière…)
create or replace function public.discord_evenement_gn()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.statut <> 'brouillon' and new.date_debut is not null
     and (old.date_debut is distinct from new.date_debut or old.date_fin is distinct from new.date_fin
          or old.lieu is distinct from new.lieu or old.nom is distinct from new.nom or old.statut is distinct from new.statut
          or old.desactive_le is distinct from new.desactive_le or old.sous_titre is distinct from new.sous_titre
          or old.presentation is distinct from new.presentation or old.prix_joueur is distinct from new.prix_joueur
          or old.places_max is distinct from new.places_max or old.age_min is distinct from new.age_min
          or old.inscription_mode is distinct from new.inscription_mode or old.banniere_chemin is distinct from new.banniere_chemin)
     and (public.discord_forge_actif() or public.discord_gn_actif(new.id)) then
    perform public.discord_ajouter('evenement', new.id, null,
      case when old.banniere_chemin is distinct from new.banniere_chemin then '{"image": true}'::jsonb else '{}'::jsonb end);
  end if;
  return null;
end;
$$;
drop trigger if exists discord_evenement_gn on public.gns;
create trigger discord_evenement_gn after update on public.gns for each row execute function public.discord_evenement_gn();

-- Nouveau partenaire ou nouvelle vitrine en ligne : annoncé une fois dans #partenaires-et-assos
create or replace function public.discord_partenaire()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.actif and new.slug is not null and new.discord_le is null and public.discord_forge_actif() then
    update public.partenaires set discord_le = now() where id = new.id;
    perform public.discord_ajouter('partenaire', null, null, jsonb_build_object('partenaire', new.id));
  end if;
  return null;
end;
$$;
drop trigger if exists discord_partenaire on public.partenaires;
create trigger discord_partenaire after insert or update of actif, slug on public.partenaires for each row execute function public.discord_partenaire();
-- ===== fin Discord, suite

-- Annonce de ForgeRôle (admin) publiée dans #annonces du serveur ForgeRôle, avec ou sans lettre d'infos
create or replace function public.discord_annonce_forge(sujet text, corps text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_super_admin() then raise exception 'Réservé à l''admin ForgeRôle'; end if;
  if not public.discord_forge_actif() then raise exception 'Le serveur Discord de ForgeRôle n''est pas connecté (Réglages du site)'; end if;
  if coalesce(btrim(sujet), '') = '' or coalesce(btrim(corps), '') = '' then raise exception 'Sujet et message obligatoires'; end if;
  perform public.discord_ajouter('annonce_forge', null, null, jsonb_build_object('sujet', left(sujet, 250), 'corps', left(corps, 3900)));
end;
$$;
revoke execute on function public.discord_annonce_forge(text, text) from public, anon;
grant execute on function public.discord_annonce_forge(text, text) to authenticated;

-- Messages privés : inscription validée, document demandé par l'orga
create or replace function public.discord_inscription_validee()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.inscription_valide_le is not null and old.inscription_valide_le is null and new.role in ('joueur', 'pnj') then
    perform public.discord_mp(new.gn_id, new.user_id, 'inscription');
  end if;
  return null;
end;
$$;
drop trigger if exists discord_inscription_validee on public.participations;
create trigger discord_inscription_validee after update of inscription_valide_le on public.participations
  for each row execute function public.discord_inscription_validee();

create or replace function public.discord_document_demande()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  p record;
  debut date := (select date_debut from public.gns where id = new.gn_id);
begin
  if not public.discord_gn_actif(new.gn_id) then return null; end if;
  for p in
    select pa.user_id from public.participations pa
      left join public.coordonnees c on c.id = pa.user_id
    where pa.gn_id = new.gn_id and pa.role in ('joueur', 'pnj') and not pa.liste_attente
      and case new.pour
            when 'joueurs' then pa.role = 'joueur'
            when 'pnj' then pa.role = 'pnj'
            when 'mineurs' then c.date_naissance is null or age(coalesce(debut, current_date), c.date_naissance) < interval '18 years'
            else true end
  loop
    perform public.discord_mp(new.gn_id, p.user_id, 'document_demande',
      jsonb_build_object('nom', new.titre, 'echeance', new.echeance));
  end loop;
  return null;
end;
$$;
drop trigger if exists discord_document_demande on public.documents_demandes;
create trigger discord_document_demande after insert on public.documents_demandes
  for each row execute function public.discord_document_demande();

-- =====================================================================
--  Retrait d'un inscrit par l'orga, et alerte quand quelqu'un quitte le GN
-- =====================================================================
-- Un ORGA+ (ou un ORGA chargé des inscriptions) retire un joueur ou un PNJ, avec un motif envoyé à la personne.
-- La fiche de perso, le BG et la fiche secrète sont gardés (s'il revient) ou effacés au choix.
-- La suppression de la participation est notée au journal par le déclencheur habituel ; les rôles Discord suivent.
create or replace function public.retirer_du_gn(g uuid, u uuid, motif text, effacer_fiche boolean default false)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  p public.participations;
  nom_gn text := (select nom from public.gns where id = g);
  qui text := (select trim(coalesce(prenom, '') || ' ' || coalesce(nom, '')) from public.profiles where id = u);
  attente int := 0;
begin
  if not public.a_droit(g, 'inscriptions') then
    raise exception 'Réservé aux ORGA+ et aux ORGA chargés des inscriptions';
  end if;
  if public.gn_clos(g) then
    raise exception 'Ce GN est terminé : les inscriptions ne changent plus';
  end if;
  motif := nullif(trim(coalesce(motif, '')), '');
  if motif is null then
    raise exception 'Indiquez le motif du retrait : il est envoyé à la personne';
  end if;
  select * into p from public.participations where gn_id = g and user_id = u;
  if p.user_id is null then
    raise exception 'Cette personne n''est pas inscrite à ce GN';
  end if;
  if p.role not in ('joueur', 'pnj') then
    raise exception 'Pour un membre de l''équipe orga, retirez-le d''abord de l''équipe';
  end if;
  if u = auth.uid() then
    raise exception 'Pour vous retirer vous-même, utilisez « Quitter le GN » dans Mon inscription';
  end if;
  perform set_config('forge.retrait_orga', 'ok', true);
  delete from public.participations where gn_id = g and user_id = u;
  perform set_config('forge.retrait_orga', '', true);
  -- son invitation personnelle ne sert plus : l'orga en envoie une nouvelle si la personne revient
  delete from public.invitations_gn where gn_id = g and utilisee_par = u;
  if effacer_fiche then
    delete from public.bg_fichiers where gn_id = g and joueur_id = u;  -- les fichiers partent avec (déclencheur fichier_bg)
    delete from public.secrets_mj where gn_id = g and joueur_id = u;
    delete from public.personnages where gn_id = g and joueur_id = u;
    delete from public.fiches_pnj where gn_id = g and user_id = u;
  end if;
  perform public.ajouter_courriel(u, public.email_de(u), left('[' || nom_gn || '] Votre inscription est annulée', 200),
    'Bonjour,' || chr(10) || chr(10) || 'L''équipe orga de ' || nom_gn || ' a annulé votre inscription.' || chr(10) || chr(10)
    || 'Motif : ' || motif || chr(10) || chr(10)
    || 'Pour toute question, écrivez à l''équipe orga depuis la page du GN ou via le formulaire de contact de ForgeRôle.',
    'retrait_gn', null, null, g);
  perform public.discord_mp(g, u, 'retrait', jsonb_build_object('motif', left(motif, 500)));
  if not p.liste_attente then
    select count(*) into attente from public.participations where gn_id = g and liste_attente and role = p.role;
  end if;
  return jsonb_build_object('nom', qui, 'role', p.role, 'liste_attente', attente);
end;
$$;
revoke execute on function public.retirer_du_gn(uuid, uuid, text, boolean) from public, anon;
grant execute on function public.retirer_du_gn(uuid, uuid, text, boolean) to authenticated;

-- Quelqu'un quitte le GN de lui-même (ou supprime son compte) : e-mail aux ORGA+ et aux ORGA chargés des inscriptions,
-- et alerte dans le salon orga Discord s'il y en a un
create or replace function public.prevenir_depart()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  nom_gn text;
  qui text := coalesce(nullif((select trim(coalesce(prenom, '') || ' ' || coalesce(nom, '')) from public.profiles where id = old.user_id), ''),
    nullif(current_setting('forge.compte_supprime_nom', true), ''), 'Un participant');
  attente int := 0;
  role_fr text := case old.role when 'pnj' then 'PNJ' else 'joueur' end;
  r record;
begin
  if old.role not in ('joueur', 'pnj')
     or (auth.uid() is distinct from old.user_id and coalesce(current_setting('forge.compte_supprime', true), '') <> old.user_id::text)
     or coalesce(current_setting('forge.retrait_orga', true), '') = 'ok' then
    return null;
  end if;
  select nom into nom_gn from public.gns where id = old.gn_id and statut <> 'archive' and desactive_le is null;
  if nom_gn is null then
    return null;  -- GN supprimé, terminé ou désactivé : personne à prévenir
  end if;
  if not old.liste_attente then
    select count(*) into attente from public.participations where gn_id = old.gn_id and liste_attente and role = old.role;
  end if;
  for r in
    select pa.user_id from public.participations pa
    where pa.gn_id = old.gn_id and (pa.role = 'mjplus' or (pa.role = 'mj' and coalesce((pa.droits ->> 'inscriptions')::boolean, false)))
  loop
    perform public.ajouter_courriel(r.user_id, public.email_de(r.user_id), left('[' || nom_gn || '] ' || qui || ' a quitté le GN', 200),
      qui || ' (' || role_fr || case when old.liste_attente then ', en liste d''attente' else '' end || ') s''est désinscrit(e) de ' || nom_gn || '.'
      || case when attente > 0 then chr(10) || chr(10) || 'Une place se libère : ' || attente || ' personne(s) attendent en liste d''attente.' else '' end
      || chr(10) || chr(10) || case when coalesce(current_setting('forge.compte_supprime', true), '') = old.user_id::text
           then 'Cette personne a supprimé son compte : sa fiche de perso et son BG sont effacés.'
           else 'Sa fiche de perso et son BG restent enregistrés mais ne sont plus visibles.' end,
      'depart_gn', public.lien_gn(old.gn_id, case when attente > 0 then 'attente' else 'accueil' end), 'Voir sur ForgeRôle');
  end loop;
  perform public.discord_alerte_orga(old.gn_id, jsonb_build_object('sujet', 'depart', 'nom', qui || ' (' || role_fr || ')', 'attente', attente));
  return null;
end;
$$;
revoke execute on function public.prevenir_depart() from public, anon, authenticated;
drop trigger if exists prevenir_depart on public.participations;
create trigger prevenir_depart after delete on public.participations for each row execute function public.prevenir_depart();

-- =====================================================================
--  Lot « Partenaires présents » (21/12) : un artisan, un costumier, une boutique…
--  présent sur un GN (stand, réparations, vente). Module « partenaires » du GN,
--  désactivé par défaut. Le lien se fait à deux : le gérant de la vitrine demande
--  et un ORGA+ accepte, ou un ORGA+ invite et le gérant accepte. Rien n'est public
--  sans l'accord des deux. Une fois accepté : bloc « Présents sur le GN » sur la
--  page du GN, ligne « Sur nos GN » sur la vitrine, annonce Discord.
-- =====================================================================
create table if not exists public.gn_partenaires (
  gn_id uuid not null references public.gns(id) on delete cascade,
  partenaire_id uuid not null references public.partenaires(id) on delete cascade,
  -- demande : le partenaire attend l'orga ; invite : l'orga attend le partenaire
  statut text not null default 'demande' check (statut in ('demande', 'invite', 'accepte', 'refuse')),
  -- ce qu'il fait sur le GN, affiché en public (« Stand de forge, réparations pendant le jeu »)
  presence text check (length(presence) <= 200),
  -- mot privé entre le partenaire et l'équipe orga (jamais public)
  message text check (length(message) <= 1000),
  motif_refus text check (length(motif_refus) <= 500),
  demande_par uuid references public.profiles(id) on delete set null,
  decide_par uuid references public.profiles(id) on delete set null,
  decide_le timestamptz,
  discord_le timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (gn_id, partenaire_id)
);
create index if not exists gn_partenaires_partenaire on public.gn_partenaires(partenaire_id);
alter table public.gn_partenaires enable row level security;
-- lecture complète (avec le mot privé) : orgas du GN, gérants de la vitrine, admin.
-- Le public passe par partenaires_du_gn et gns_du_partenaire, sans le mot privé.
drop policy if exists "gn_partenaires: lecture" on public.gn_partenaires;
create policy "gn_partenaires: lecture" on public.gn_partenaires for select
  using (public.is_staff(gn_id) or public.gere_vitrine(partenaire_id) or public.is_super_admin());
revoke insert, update, delete on public.gn_partenaires from anon, authenticated;

-- GN qui accepte les partenaires : publié, actif, module coché, pas encore passé
create or replace function public.gn_ouvert_partenaires(g uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.gns where id = g and statut = 'publie' and desactive_le is null
                   and coalesce(date_fin, date_debut, current_date) >= current_date)
     and public.module_actif(g, 'partenaires');
$$;
revoke execute on function public.gn_ouvert_partenaires(uuid) from public, anon, authenticated;

-- Prévient les ORGA+ d'un GN (e-mail + salon orga du Discord du GN)
create or replace function public.prevenir_orgas_partenaire(g uuid, v uuid, sujet text, corps text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  r record;
  nom_gn text := (select nom from public.gns where id = g);
begin
  for r in select pa.user_id from public.participations pa where pa.gn_id = g and pa.role = 'mjplus' loop
    perform public.ajouter_courriel(r.user_id, public.email_de(r.user_id), left('[' || nom_gn || '] ' || sujet, 200), corps,
      'partenaire_gn', public.lien_gn(g, 'partenaires-gn'), 'Voir sur ForgeRôle');
  end loop;
  perform public.discord_alerte_orga(g, jsonb_build_object('sujet', 'partenaire', 'nom', left(sujet, 150)));
end;
$$;
revoke execute on function public.prevenir_orgas_partenaire(uuid, uuid, text, text) from public, anon, authenticated;

-- Le gérant d'une vitrine demande à être présent sur un GN (ou accepte l'invitation de l'orga)
create or replace function public.demander_presence(g uuid, v uuid, presence text default null, message text default null)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  l public.gn_partenaires;
  p public.partenaires;
  nom_gn text;
begin
  if not public.gere_vitrine(v) then raise exception 'Vous ne gérez pas cette vitrine'; end if;
  select * into p from public.partenaires where id = v;
  if not p.actif or p.slug is null then raise exception 'Votre vitrine doit être en ligne pour se lier à un GN'; end if;
  if not public.gn_ouvert_partenaires(g) then raise exception 'Ce GN n''accueille pas de partenaires sur ForgeRôle (ou il est passé)'; end if;
  if exists (select 1 from public.gns where id = g and association_id = v) then raise exception 'Votre association organise déjà ce GN'; end if;
  presence := left(nullif(btrim(coalesce(presence, '')), ''), 200);
  message := left(nullif(btrim(coalesce(message, '')), ''), 1000);
  select nom into nom_gn from public.gns where id = g;
  select * into l from public.gn_partenaires where gn_id = g and partenaire_id = v for update;
  if l.gn_id is null then
    insert into public.gn_partenaires (gn_id, partenaire_id, statut, presence, message, demande_par)
      values (g, v, 'demande', presence, message, auth.uid());
    perform public.prevenir_orgas_partenaire(g, v, p.nom || ' demande à être présent sur le GN',
      p.nom || ' (vitrine partenaire de ForgeRôle) souhaite être présent sur ' || nom_gn || '.'
      || coalesce(chr(10) || chr(10) || 'Sa présence : ' || presence, '')
      || coalesce(chr(10) || chr(10) || 'Son message : ' || message, '')
      || chr(10) || chr(10) || 'Acceptez ou refusez sa demande dans l''espace orga, page « Partenaires présents ». Rien n''est affiché sans votre accord.');
    return 'demande';
  elsif l.statut = 'invite' then
    update public.gn_partenaires set statut = 'accepte', presence = coalesce(demander_presence.presence, l.presence),
      message = coalesce(demander_presence.message, l.message), decide_par = auth.uid(), decide_le = now(), updated_at = now()
      where gn_id = g and partenaire_id = v;
    perform public.prevenir_orgas_partenaire(g, v, p.nom || ' a accepté votre invitation',
      p.nom || ' sera présent sur ' || nom_gn || '. Il apparaît maintenant sur la page publique du GN.');
    return 'accepte';
  elsif l.statut = 'refuse' then
    raise exception 'L''équipe orga a refusé votre présence sur ce GN';
  else
    -- demande en attente ou déjà acceptée : on met seulement le texte à jour
    update public.gn_partenaires set presence = coalesce(demander_presence.presence, l.presence),
      message = coalesce(demander_presence.message, l.message), updated_at = now()
      where gn_id = g and partenaire_id = v;
    return l.statut;
  end if;
end;
$$;
revoke execute on function public.demander_presence(uuid, uuid, text, text) from public, anon;
grant execute on function public.demander_presence(uuid, uuid, text, text) to authenticated;

-- Un ORGA+ invite un partenaire (ou accepte sa demande)
create or replace function public.inviter_partenaire(g uuid, v uuid, presence text default null, message text default null)
returns text
language plpgsql security definer set search_path = public
as $$
declare
  l public.gn_partenaires;
  p public.partenaires;
  nom_gn text;
begin
  if not public.is_mjplus(g) then raise exception 'Réservé aux ORGA+ du GN'; end if;
  select * into p from public.partenaires where id = v;
  if p.id is null or not p.actif or p.slug is null then raise exception 'Partenaire introuvable ou masqué de l''annuaire'; end if;
  if not public.gn_ouvert_partenaires(g) then raise exception 'Activez le module « Partenaires présents » d''un GN publié et pas encore passé'; end if;
  if exists (select 1 from public.gns where id = g and association_id = v) then raise exception 'Cette association organise déjà le GN'; end if;
  presence := left(nullif(btrim(coalesce(presence, '')), ''), 200);
  message := left(nullif(btrim(coalesce(message, '')), ''), 1000);
  select nom into nom_gn from public.gns where id = g;
  select * into l from public.gn_partenaires where gn_id = g and partenaire_id = v for update;
  if l.gn_id is null or l.statut = 'refuse' then
    insert into public.gn_partenaires (gn_id, partenaire_id, statut, presence, message, demande_par)
      values (g, v, 'invite', presence, message, auth.uid())
      on conflict (gn_id, partenaire_id) do update set statut = 'invite', presence = excluded.presence, message = excluded.message,
        demande_par = excluded.demande_par, motif_refus = null, decide_par = null, decide_le = null, updated_at = now();
    perform public.prevenir_gerants(v, 'Invitation sur le GN ' || nom_gn,
      'L''équipe orga de ' || nom_gn || ' vous invite à être présent sur son GN.'
      || coalesce(chr(10) || chr(10) || 'Votre présence : ' || presence, '')
      || coalesce(chr(10) || chr(10) || 'Leur message : ' || message, '')
      || chr(10) || chr(10) || 'Acceptez ou refusez depuis « Ma vitrine », section « Présence sur les GN ».');
    return 'invite';
  elsif l.statut = 'demande' then
    update public.gn_partenaires set statut = 'accepte', presence = coalesce(inviter_partenaire.presence, l.presence),
      decide_par = auth.uid(), decide_le = now(), updated_at = now()
      where gn_id = g and partenaire_id = v;
    perform public.prevenir_gerants(v, 'Votre présence sur ' || nom_gn || ' est acceptée',
      'L''équipe orga de ' || nom_gn || ' a accepté votre demande. Vous apparaissez sur la page publique du GN, et le GN sur votre vitrine.');
    return 'accepte';
  else
    update public.gn_partenaires set presence = coalesce(inviter_partenaire.presence, l.presence),
      message = coalesce(inviter_partenaire.message, l.message), updated_at = now()
      where gn_id = g and partenaire_id = v;
    return l.statut;
  end if;
end;
$$;
revoke execute on function public.inviter_partenaire(uuid, uuid, text, text) from public, anon;
grant execute on function public.inviter_partenaire(uuid, uuid, text, text) to authenticated;

-- Refus d'une demande (ORGA+) ou d'une invitation (gérant)
create or replace function public.refuser_presence(g uuid, v uuid, motif text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  l public.gn_partenaires;
  nom_gn text := (select nom from public.gns where id = g);
  nom_p text := (select nom from public.partenaires where id = v);
begin
  select * into l from public.gn_partenaires where gn_id = g and partenaire_id = v for update;
  if l.gn_id is null then raise exception 'Demande introuvable'; end if;
  motif := left(nullif(btrim(coalesce(motif, '')), ''), 500);
  if l.statut = 'demande' and public.is_mjplus(g) then
    update public.gn_partenaires set statut = 'refuse', motif_refus = motif, decide_par = auth.uid(), decide_le = now(), updated_at = now()
      where gn_id = g and partenaire_id = v;
    perform public.prevenir_gerants(v, 'Votre demande pour ' || nom_gn || ' n''est pas retenue',
      'L''équipe orga de ' || nom_gn || ' n''a pas retenu votre présence sur son GN.' || coalesce(chr(10) || chr(10) || 'Motif : ' || motif, ''));
  elsif l.statut = 'invite' and public.gere_vitrine(v) then
    -- invitation déclinée : la ligne disparaît, l'orga pourra réinviter plus tard
    delete from public.gn_partenaires where gn_id = g and partenaire_id = v;
    perform public.prevenir_orgas_partenaire(g, v, nom_p || ' a décliné votre invitation',
      nom_p || ' ne sera pas présent sur ' || nom_gn || '.' || coalesce(chr(10) || chr(10) || 'Son message : ' || motif, ''));
  else
    raise exception 'Vous ne pouvez pas refuser cette demande';
  end if;
end;
$$;
revoke execute on function public.refuser_presence(uuid, uuid, text) from public, anon;
grant execute on function public.refuser_presence(uuid, uuid, text) to authenticated;

-- Retrait d'une présence, d'une demande ou d'une invitation, par l'un ou l'autre côté.
-- Un gérant ne peut pas effacer un refus (sinon il redemanderait sans fin) ; l'ORGA+ le peut.
create or replace function public.retirer_presence(g uuid, v uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  l public.gn_partenaires;
  nom_gn text := (select nom from public.gns where id = g);
  nom_p text := (select nom from public.partenaires where id = v);
begin
  select * into l from public.gn_partenaires where gn_id = g and partenaire_id = v for update;
  if l.gn_id is null then return; end if;
  if public.is_mjplus(g) then
    delete from public.gn_partenaires where gn_id = g and partenaire_id = v;
    if l.statut = 'accepte' then
      perform public.prevenir_gerants(v, 'Retiré du GN ' || nom_gn,
        'L''équipe orga de ' || nom_gn || ' a retiré votre présence de son GN. Pour en savoir plus, contactez-la.');
    end if;
  elsif public.gere_vitrine(v) and l.statut <> 'refuse' then
    delete from public.gn_partenaires where gn_id = g and partenaire_id = v;
    if l.statut = 'accepte' then
      perform public.prevenir_orgas_partenaire(g, v, nom_p || ' ne sera plus présent sur le GN',
        nom_p || ' a retiré sa présence sur ' || nom_gn || '. Il n''apparaît plus sur la page publique du GN.');
    end if;
  else
    raise exception 'Vous ne pouvez pas retirer cette présence';
  end if;
end;
$$;
revoke execute on function public.retirer_presence(uuid, uuid) from public, anon;
grant execute on function public.retirer_presence(uuid, uuid) to authenticated;

-- Infos pratiques du partenaire (remplies par lui ou par les orgas) et emplacement sur le site (orgas).
-- Volontairement simple (choix de Ferdi) : trois souhaits « si possible » et un champ libre.
--   logistique : { arrivee_jour, arrivee_heure, depart_jour, depart_heure, electricite, repas, couchage (booléens),
--                  besoins (texte : nombre de personnes, barnum…) }
alter table public.gn_partenaires add column if not exists logistique jsonb not null default '{}'::jsonb;
alter table public.gn_partenaires add column if not exists emplacement text check (length(emplacement) <= 200);
-- première version (personnes, tables, repas et couchage en texte…) : ces réponses passent dans le champ libre
update public.gn_partenaires set logistique = jsonb_strip_nulls(jsonb_build_object(
    'arrivee_jour', logistique ->> 'arrivee_jour', 'arrivee_heure', logistique ->> 'arrivee_heure',
    'depart_jour', logistique ->> 'depart_jour', 'depart_heure', logistique ->> 'depart_heure',
    'electricite', coalesce(logistique ->> 'electricite', 'false')::boolean,
    'repas', coalesce(logistique ->> 'repas', '') <> '', 'couchage', coalesce(logistique ->> 'couchage', '') <> '',
    'besoins', nullif(concat_ws(' · ',
      case when logistique ? 'personnes' then (logistique ->> 'personnes') || ' personne(s)' end,
      case when logistique ? 'tables' then (logistique ->> 'tables') || ' table(s)' end,
      case when jsonb_typeof(logistique -> 'repas') = 'string' then 'Repas : ' || (logistique ->> 'repas') end,
      case when jsonb_typeof(logistique -> 'couchage') = 'string' then 'Couchage : ' || (logistique ->> 'couchage') end,
      logistique ->> 'besoins'), '')))
  where logistique ?| array['personnes', 'tables'] or jsonb_typeof(logistique -> 'repas') = 'string'
     or jsonb_typeof(logistique -> 'couchage') = 'string';

create or replace function public.logistique_partenaire(g uuid, v uuid, d jsonb, emplacement text default null)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  l public.gn_partenaires;
  orga boolean := public.is_staff(g);
  propre jsonb := '{}'::jsonb;
  k text;
begin
  -- dans cette fonction, « l » est la ligne lue ; les motifs des dates et heures sont écrits en clair plus bas
  select * into l from public.gn_partenaires where gn_id = g and partenaire_id = v for update;
  if l.gn_id is null or l.statut <> 'accepte' then raise exception 'Ce partenaire n''est pas présent sur le GN'; end if;
  if not orga and not public.gere_vitrine(v) then raise exception 'Vous ne pouvez pas modifier ces infos'; end if;
  if not orga and exists (select 1 from public.gns where id = g and (statut = 'archive' or coalesce(date_fin, date_debut, current_date) < current_date)) then
    raise exception 'Le GN est passé : ces infos ne sont plus modifiables';
  end if;
  d := coalesce(d, '{}'::jsonb);
  foreach k in array array['arrivee_jour', 'depart_jour'] loop
    if coalesce(d ->> k, '') ~ '^\d{4}-\d{2}-\d{2}$' then propre := propre || jsonb_build_object(k, d ->> k); end if;
  end loop;
  foreach k in array array['arrivee_heure', 'depart_heure'] loop
    if coalesce(d ->> k, '') ~ '^\d{2}:\d{2}(:\d{2})?$' then propre := propre || jsonb_build_object(k, left(d ->> k, 5)); end if;
  end loop;
  if propre ? 'depart_jour' and propre ? 'arrivee_jour' and propre ->> 'depart_jour' < propre ->> 'arrivee_jour' then
    raise exception 'Le départ est avant l''arrivée';
  end if;
  foreach k in array array['electricite', 'repas', 'couchage'] loop
    propre := propre || jsonb_build_object(k, coalesce(jsonb_typeof(d -> k) = 'boolean' and (d ->> k)::boolean, false));
  end loop;
  if btrim(coalesce(d ->> 'besoins', '')) <> '' then propre := propre || jsonb_build_object('besoins', left(btrim(d ->> 'besoins'), 1000)); end if;
  update public.gn_partenaires set logistique = propre,
    emplacement = case when orga then left(nullif(btrim(coalesce(logistique_partenaire.emplacement, '')), ''), 200) else gn_partenaires.emplacement end,
    updated_at = now()
    where gn_id = g and partenaire_id = v;
end;
$$;
revoke execute on function public.logistique_partenaire(uuid, uuid, jsonb, text) from public, anon;
grant execute on function public.logistique_partenaire(uuid, uuid, jsonb, text) to authenticated;

-- Partenaires présents sur un GN, pour sa page publique et « Infos pratiques » (sans le mot privé ni les infos pratiques)
drop function if exists public.partenaires_du_gn(uuid);
create or replace function public.partenaires_du_gn(g uuid)
returns table (id uuid, slug text, nom text, genre text, categorie text, accroche text, ville text, logo_chemin text, accent text, presence text, emplacement text)
language sql stable security definer set search_path = public
as $$
  select p.id, p.slug, p.nom, p.genre, p.categorie, p.accroche, p.ville, p.logo_chemin, p.accent, l.presence,
    case when public.is_membre(g) then l.emplacement end
  from public.gn_partenaires l
  join public.partenaires p on p.id = l.partenaire_id and p.actif and p.slug is not null
  join public.gns on gns.id = l.gn_id
  where l.gn_id = g and l.statut = 'accepte' and public.module_actif(g, 'partenaires')
    and ((gns.statut in ('publie', 'archive') and gns.desactive_le is null) or public.is_membre(g))
  order by p.nom;
$$;
grant execute on function public.partenaires_du_gn(uuid) to anon, authenticated;

-- GN où un partenaire est présent, pour sa vitrine (GN publiés ou terminés seulement)
create or replace function public.gns_du_partenaire(v uuid)
returns table (id uuid, slug text, nom text, sous_titre text, date_debut date, date_fin date, lieu text, statut text, presence text)
language sql stable security definer set search_path = public
as $$
  select gns.id, gns.slug, gns.nom, gns.sous_titre, gns.date_debut, gns.date_fin, gns.lieu, gns.statut, l.presence
  from public.gn_partenaires l
  join public.gns on gns.id = l.gn_id and gns.statut in ('publie', 'archive') and gns.desactive_le is null
  join public.partenaires p on p.id = l.partenaire_id and (p.actif or public.gere_vitrine(v) or public.is_super_admin())
  where l.partenaire_id = v and l.statut = 'accepte' and public.module_actif(gns.id, 'partenaires')
  order by gns.date_debut desc nulls last;
$$;
grant execute on function public.gns_du_partenaire(uuid) to anon, authenticated;

-- ---------- Discord : salon #événements-partenaires du serveur ForgeRôle ----------
-- Présence acceptée sur un GN publié : annoncée une fois
create or replace function public.discord_presence_partenaire()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.statut = 'accepte' and new.discord_le is null and public.discord_forge_actif()
     and exists (select 1 from public.gns where id = new.gn_id and statut = 'publie' and desactive_le is null) then
    update public.gn_partenaires set discord_le = now() where gn_id = new.gn_id and partenaire_id = new.partenaire_id;
    perform public.discord_ajouter('presence_partenaire', new.gn_id, null, jsonb_build_object('partenaire', new.partenaire_id));
  end if;
  return null;
end;
$$;
revoke execute on function public.discord_presence_partenaire() from public, anon, authenticated;
drop trigger if exists discord_presence_partenaire on public.gn_partenaires;
create trigger discord_presence_partenaire after insert or update of statut on public.gn_partenaires
  for each row execute function public.discord_presence_partenaire();

-- Événements ajoutés à une vitrine (une fois la version validée par l'admin) : chacun annoncé une fois,
-- s'il n'est pas déjà passé (5 au plus par validation, pour ne pas inonder le salon)
create or replace function public.discord_evenements_partenaire()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  e jsonb;
  n int := 0;
begin
  if not new.actif or new.slug is null or not public.discord_forge_actif() then return null; end if;
  for e in
    select x from jsonb_array_elements(case when jsonb_typeof(new.contenu -> 'evenements') = 'array' then new.contenu -> 'evenements' else '[]'::jsonb end) x
    where coalesce(x ->> 'date_fin', x ->> 'date_debut', '') >= to_char(current_date, 'YYYY-MM-DD')
      and not exists (
        select 1 from jsonb_array_elements(case when jsonb_typeof(old.contenu -> 'evenements') = 'array' then old.contenu -> 'evenements' else '[]'::jsonb end) y
        where y ->> 'titre' = x ->> 'titre' and y ->> 'date_debut' = x ->> 'date_debut')
    order by x ->> 'date_debut'
  loop
    exit when n >= 5;
    perform public.discord_ajouter('evenement_partenaire', null, null, jsonb_build_object('partenaire', new.id, 'evenement', e));
    n := n + 1;
  end loop;
  return null;
end;
$$;
revoke execute on function public.discord_evenements_partenaire() from public, anon, authenticated;
drop trigger if exists discord_evenements_partenaire on public.partenaires;
create trigger discord_evenements_partenaire after update of contenu on public.partenaires
  for each row execute function public.discord_evenements_partenaire();

-- =====================================================================
--  Dons et soutien, abonnements des partenaires et des associations (21/12)
--  Deux interrupteurs dans les Réglages du site, éteints par défaut.
--  Le paiement passe toujours par HelloAsso : aucune donnée bancaire ici.
-- =====================================================================
-- « Dons et soutien » : page Soutenir, jauge (100 % = coûts de la période), lien en pied de page, encart sur l'accueil
alter table public.forge_reglages add column if not exists dons_actifs boolean not null default false;
-- postes de coûts : [{ libelle, montant }] ; leur somme fait 100 % de la jauge
alter table public.forge_reglages add column if not exists dons_couts jsonb not null default '[]'::jsonb;
alter table public.forge_reglages add column if not exists dons_recus numeric(10, 2) not null default 0;
alter table public.forge_reglages add column if not exists dons_periode text check (length(dons_periode) <= 60);
alter table public.forge_reglages add column if not exists dons_maj_le date;
alter table public.forge_reglages add column if not exists dons_merci text check (length(dons_merci) <= 2000);
-- donateurs nommés sur la page, seulement avec leur accord : [« Nom », …]
alter table public.forge_reglages add column if not exists dons_donateurs jsonb not null default '[]'::jsonb;
-- « Abonnements partenaires et associations » : page Tarifs, statut dans Ma vitrine, suivi par l'admin
alter table public.forge_reglages add column if not exists abonnements_actifs boolean not null default false;
-- formules : [{ nom, pour (partenaire|association|tous), prix, description, url, encart }]
alter table public.forge_reglages add column if not exists tarifs jsonb not null default '[]'::jsonb;
alter table public.forge_reglages add column if not exists tarifs_texte text check (length(tarifs_texte) <= 3000);
alter table public.forge_reglages drop constraint if exists forge_reglages_dons_check;
alter table public.forge_reglages add constraint forge_reglages_dons_check check (
  dons_recus >= 0 and jsonb_typeof(dons_couts) = 'array' and jsonb_typeof(dons_donateurs) = 'array' and jsonb_typeof(tarifs) = 'array');

-- Abonnements (forfait annuel d'encart, adhésion d'une asso…) : enregistrés par l'admin une fois le paiement reçu sur HelloAsso
create table if not exists public.abonnements (
  id uuid primary key default gen_random_uuid(),
  vitrine_id uuid not null references public.partenaires(id) on delete cascade,
  formule text not null check (length(formule) between 1 and 120),
  montant numeric(10, 2) check (montant >= 0),
  debut date not null default current_date,
  fin date not null,
  -- l'abonnement comprend un encart sur les pages publiques (jusqu'à la fin)
  encart boolean not null default false,
  paye_le date,
  note text check (length(note) <= 1000),
  rappel_le timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (fin >= debut)
);
create index if not exists abonnements_vitrine on public.abonnements(vitrine_id, fin desc);
create index if not exists abonnements_fin on public.abonnements(fin);
alter table public.abonnements enable row level security;
drop policy if exists "abonnements: lecture" on public.abonnements;
create policy "abonnements: lecture" on public.abonnements for select
  using (public.is_super_admin() or public.gere_vitrine(vitrine_id));
drop policy if exists "abonnements: admin" on public.abonnements;
create policy "abonnements: admin" on public.abonnements
  for all using (public.is_super_admin()) with check (public.is_super_admin());

-- Un abonnement avec encart fixe la date de fin de l'encart du partenaire. À expiration, l'encart
-- s'éteint tout seul (la date est passée) ; la vitrine reste en ligne.
create or replace function public.encart_depuis_abonnements()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v uuid := coalesce(new.vitrine_id, old.vitrine_id);
  fin_max date;
begin
  select max(fin) into fin_max from public.abonnements where vitrine_id = v and encart;
  if fin_max is not null then
    update public.partenaires set encart_jusqu_au = fin_max where id = v and encart_jusqu_au is distinct from fin_max;
  elsif tg_op <> 'INSERT' and old.encart then
    update public.partenaires set encart_jusqu_au = null where id = old.vitrine_id and encart_jusqu_au = old.fin;
  end if;
  if tg_op = 'UPDATE' and old.vitrine_id <> new.vitrine_id and old.encart then
    update public.partenaires set encart_jusqu_au = (select max(fin) from public.abonnements where vitrine_id = old.vitrine_id and encart)
      where id = old.vitrine_id;
  end if;
  return null;
end;
$$;
revoke execute on function public.encart_depuis_abonnements() from public, anon, authenticated;
drop trigger if exists encart_depuis_abonnements on public.abonnements;
create trigger encart_depuis_abonnements after insert or update or delete on public.abonnements
  for each row execute function public.encart_depuis_abonnements();

-- Rappel aux gérants 30 jours avant la fin du dernier abonnement d'une vitrine (une seule fois)
create or replace function public.rappels_abonnements()
returns int
language plpgsql security definer set search_path = public
as $$
declare
  a record;
  g record;
  n int := 0;
begin
  if not coalesce((select abonnements_actifs from public.forge_reglages where id = 1), false) then
    return 0;
  end if;
  for a in
    select ab.*, p.nom as vitrine_nom from public.abonnements ab
      join public.partenaires p on p.id = ab.vitrine_id
    where ab.rappel_le is null and ab.fin between current_date and current_date + 30
      and not exists (select 1 from public.abonnements b where b.vitrine_id = ab.vitrine_id and b.fin > ab.fin)
  loop
    for g in select user_id from public.vitrine_gerants where vitrine_id = a.vitrine_id loop
      perform public.ajouter_courriel(g.user_id, public.email_de(g.user_id),
        'Votre abonnement ForgeRôle se termine le ' || to_char(a.fin, 'DD/MM/YYYY'),
        'Bonjour,' || chr(10) || chr(10) || 'L''abonnement « ' || a.formule || ' » de ' || a.vitrine_nom || ' sur ForgeRôle se termine le '
        || to_char(a.fin, 'DD/MM/YYYY') || '.'
        || case when a.encart then ' Votre encart sur les pages publiques s''arrêtera à cette date ; votre vitrine, elle, reste en ligne.' else '' end
        || chr(10) || chr(10) || 'Pour le renouveler, retrouvez le lien de paiement dans « Ma vitrine », onglet Abonnement.',
        'rappel_abonnement', 'espace.html#ma-vitrine/' || a.vitrine_id, 'Voir mon abonnement');
      n := n + 1;
    end loop;
    update public.abonnements set rappel_le = now() where id = a.id;
  end loop;
  return n;
end;
$$;
revoke execute on function public.rappels_abonnements() from public, anon, authenticated;

-- ---------- Index des clés étrangères (revue du 22/12) ----------
-- Sans eux, supprimer un compte, un groupe, une compétence ou un archétype relit chaque table en entier.
create index if not exists competences_archetype on public.competences(archetype_id);
create index if not exists competences_prerequis on public.competences(prerequis_id);
create index if not exists personnages_archetype on public.personnages(archetype_id);
create index if not exists personnages_importe_de on public.personnages(importe_de);
create index if not exists groupe_membres_user on public.groupe_membres(user_id);
create index if not exists dotations_competence on public.dotations(competence_id);
create index if not exists dotations_archetype on public.dotations(archetype_id);
create index if not exists dotations_groupe on public.dotations(groupe_id);
create index if not exists dotations_user on public.dotations(user_id);
create index if not exists dotations_remises_user on public.dotations_remises(user_id);
create index if not exists documents_recus_user on public.documents_recus(user_id);
create index if not exists charte_acceptations_user on public.charte_acceptations(user_id);
create index if not exists signalements_bienetre_auteur on public.signalements_bienetre(auteur);
create index if not exists invitations_utilisee_par on public.invitations_gn(utilisee_par);
create index if not exists journal_auteur on public.journal(auteur);
create index if not exists discord_file_gn on public.discord_file(gn_id);
create index if not exists discord_etats_user on public.discord_etats(user_id);
create index if not exists discord_etats_gn on public.discord_etats(gn_id);
create index if not exists gns_suite_de on public.gns(suite_de);
create index if not exists demandes_gn_cree on public.demandes(gn_cree);

-- =====================================================================
--  Statistiques de l'Admin ForgeRôle (22/12)
--  Des totaux seulement : aucun nom, aucune adresse. Les e-mails envoyés sont effacés au bout de
--  3 mois ; stats_courriels en garde le nombre par jour, par GN et par type.
-- =====================================================================
-- GN d'un e-mail, retrouvé dans son lien (espace.html?gn=<adresse>#… ou gn.html?g=<adresse>…)
create or replace function public.gn_du_lien(lien text)
returns uuid
language sql stable security definer set search_path = public
as $$ select id from public.gns where slug = substring(lien from '^(?:espace[.]html[?]gn=|gn[.]html[?]g=)([a-z0-9-]+)'); $$;
revoke execute on function public.gn_du_lien(text) from public, anon, authenticated;

create or replace function public.courriel_gn()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  new.gn_id := coalesce(new.gn_id, public.gn_du_lien(new.lien));
  -- envois en nombre : après les e-mails attendus tout de suite (inscription, réponse, mot de l'orga)
  if new.motif = 'invitation_gn' then
    new.priorite := greatest(new.priorite, 1);
  end if;
  return new;
end;
$$;
revoke execute on function public.courriel_gn() from public, anon, authenticated;
drop trigger if exists courriel_gn on public.courriels;
create trigger courriel_gn before insert on public.courriels for each row execute function public.courriel_gn();

-- gn_id sans clé étrangère : le total reste juste après la suppression d'un GN
create table if not exists public.stats_courriels (
  jour date not null,
  gn_id uuid,
  motif text not null,
  nb int not null default 0,
  unique nulls not distinct (jour, gn_id, motif)
);
alter table public.stats_courriels enable row level security;
revoke all on public.stats_courriels from anon, authenticated;

-- Type gardé dans les statistiques : l'admin ne doit pas deviner qu'un GN a reçu un signalement bien-être
create or replace function public.motif_stats(motif text)
returns text
language sql immutable
as $$ select case when motif is null or motif = 'bienetre' then 'autre' else motif end; $$;

create or replace function public.compter_courriel()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.stats_courriels as s (jour, gn_id, motif, nb)
    values ((new.envoye_le at time zone 'Europe/Paris')::date, new.gn_id, public.motif_stats(new.motif), 1)
  on conflict (jour, gn_id, motif) do update set nb = s.nb + 1;
  return null;
end;
$$;
revoke execute on function public.compter_courriel() from public, anon, authenticated;
drop trigger if exists compter_courriel on public.courriels;
create trigger compter_courriel after update of envoye_le on public.courriels
  for each row when (old.envoye_le is null and new.envoye_le is not null) execute function public.compter_courriel();

-- Première installation : reprend les e-mails des 3 derniers mois encore en base
do $$
begin
  if not exists (select 1 from public.stats_courriels) then
    update public.courriels set gn_id = public.gn_du_lien(lien) where gn_id is null and lien is not null;
    update public.courriels c set gn_id = (select g.id from public.gns g where starts_with(c.sujet, '[' || g.nom || '] ') limit 1)
      where c.gn_id is null and c.motif = 'retrait_gn';
    insert into public.stats_courriels (jour, gn_id, motif, nb)
      select (envoye_le at time zone 'Europe/Paris')::date, gn_id, public.motif_stats(motif), count(*)
      from public.courriels where envoye_le is not null group by 1, 2, 3;
  end if;
end;
$$;

-- Tout ce que montre la page Statistiques, en un appel
create or replace function public.stats_detaillees()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  ce_mois date := date_trunc('month', now() at time zone 'Europe/Paris')::date;
  debut date := (date_trunc('month', now() at time zone 'Europe/Paris') - interval '11 months')::date;
  r jsonb;
begin
  if not public.is_super_admin() then
    raise exception 'Réservé à l’admin ForgeRôle';
  end if;
  r := jsonb_build_object(
    -- comptes créés et inscriptions, mois par mois sur 12 mois
    'mois', (select jsonb_agg(jsonb_build_object('mois', to_char(m, 'YYYY-MM'), 'comptes', coalesce(c.n, 0), 'inscriptions', coalesce(i.n, 0)) order by m)
      from generate_series(debut, ce_mois, interval '1 month') m
      left join (select date_trunc('month', created_at at time zone 'Europe/Paris') as k, count(*) as n from auth.users group by 1) c on c.k = m
      left join (select date_trunc('month', created_at at time zone 'Europe/Paris') as k, count(*) as n from public.participations
                 where role in ('joueur', 'pnj') group by 1) i on i.k = m),
    'connexions', (select jsonb_build_object(
        'j7', count(*) filter (where last_sign_in_at > now() - interval '7 days'),
        'j30', count(*) filter (where last_sign_in_at > now() - interval '30 days'),
        'j90', count(*) filter (where last_sign_in_at > now() - interval '90 days'),
        'total', count(*)) from auth.users),
    -- du compte créé à la fiche envoyée : nombre de personnes à chaque étape
    'parcours', (select jsonb_build_object(
        'comptes', count(*),
        'confirmes', count(*) filter (where u.email_confirmed_at is not null),
        'inscrits', count(*) filter (where x.inscrit),
        'valides', count(*) filter (where x.valide),
        'fiches', count(*) filter (where x.fiche))
      from auth.users u cross join lateral (select
        exists (select 1 from public.participations p where p.user_id = u.id and p.role in ('joueur', 'pnj')) as inscrit,
        exists (select 1 from public.participations p where p.user_id = u.id and p.role in ('joueur', 'pnj') and p.inscription_valide_le is not null) as valide,
        exists (select 1 from public.personnages f join public.participations p on p.gn_id = f.gn_id and p.user_id = f.joueur_id and p.role = 'joueur'
                where f.joueur_id = u.id and f.statut <> 'brouillon') as fiche) x),
    -- à combien de GN chacun s'est inscrit (joueur ou PNJ)
    'fidelite', (select jsonb_build_object('un', count(*) filter (where n = 1), 'deux', count(*) filter (where n = 2), 'trois', count(*) filter (where n >= 3))
      from (select count(*) as n from public.participations where role in ('joueur', 'pnj') group by user_id) t),
    'discord_lies', (select count(*) from public.discord_comptes),
    'demandes', (select jsonb_build_object('nb', count(*), 'repondues', count(rep), 'delai_h', percentile_cont(0.5) within group (order by extract(epoch from rep - created_at) / 3600))
      from (select d.created_at, (select min(m.created_at) from public.demande_messages m where m.demande_id = d.id and m.de_la_forge) as rep
            from public.demandes d where d.gn_id is null) t));

  return r || jsonb_build_object(
    'gns', coalesce((select jsonb_agg(jsonb_build_object(
        'id', g.id, 'nom', g.nom, 'slug', g.slug, 'statut', g.statut, 'desactive', g.desactive_le is not null,
        'date_debut', g.date_debut, 'places_max', g.places_max, 'places_pnj', g.places_pnj, 'modules', g.modules,
        'joueurs', p.joueurs, 'pnj', p.pnj, 'orgas', p.orgas, 'attente', p.attente, 'valides', p.valides, 'nouveaux_30j', p.nouveaux,
        'octets', coalesce((select sum(o.octets) from public.stockage_objets o where g.id::text = any (string_to_array(o.cle, '/'))), 0),
        'questions', q.nb, 'questions_repondues', q.repondues, 'delai_h', q.delai,
        -- ce que chaque module contient vraiment (0 = activé peut-être, mais jamais servi)
        'usages', jsonb_build_object(
          'competences', (select count(*) from public.competences t where t.gn_id = g.id),
          'bg', (select count(*) from public.bg_fichiers t where t.gn_id = g.id),
          'taches', (select count(*) from public.taches t where t.gn_id = g.id),
          'equipe', (select count(*) from public.equipe t where t.gn_id = g.id),
          'documents', (select count(*) from public.documents t where t.gn_id = g.id),
          'pnj', p.pnj,
          'securite', (select count(*) from public.charte_acceptations t where t.gn_id = g.id),
          'attente', p.attente,
          'tablees', (select count(*) from public.tablees t where t.gn_id = g.id),
          'faq', (select count(*) from public.faq t where t.gn_id = g.id),
          'groupes', (select count(*) from public.groupes t where t.gn_id = g.id),
          'droit_image', (select count(*) from public.droits_image t where t.gn_id = g.id),
          'liens', (select count(*) from public.liens_persos t where t.gn_id = g.id),
          'paiements', (select count(*) from public.paiements t where t.gn_id = g.id),
          'solidaire', (select count(*) from public.paiements t where t.gn_id = g.id and t.solidaire_statut is not null),
          'logistique', (select count(*) from public.logistique t where t.gn_id = g.id),
          'trombi', p.trombi,
          'retours', (select count(*) from public.retours t where t.gn_id = g.id),
          'envois', (select count(*) from public.documents_demandes t where t.gn_id = g.id),
          'dotations', (select count(*) from public.dotations t where t.gn_id = g.id),
          'formulaires', (select count(*) from public.formulaires t where t.gn_id = g.id),
          'partenaires', (select count(*) from public.gn_partenaires t where t.gn_id = g.id and t.statut = 'accepte'),
          'souvenir', case when coalesce(g.souvenir, '{}'::jsonb) = '{}'::jsonb then 0 else 1 end,
          'discord', (select count(*) from public.gn_discord t where t.gn_id = g.id and t.guild_id is not null)))
        order by g.date_debut desc nulls last, g.nom)
      from public.gns g
      cross join lateral (select
        count(*) filter (where role = 'joueur' and not liste_attente) as joueurs,
        count(*) filter (where role = 'pnj' and not liste_attente) as pnj,
        count(*) filter (where role in ('mj', 'mjplus')) as orgas,
        count(*) filter (where liste_attente) as attente,
        count(*) filter (where role in ('joueur', 'pnj') and not liste_attente and inscription_valide_le is not null) as valides,
        count(*) filter (where role in ('joueur', 'pnj') and created_at > now() - interval '30 days') as nouveaux,
        count(*) filter (where trombi_accord) as trombi
        from public.participations where gn_id = g.id) p
      cross join lateral (select count(*) as nb, count(rep) as repondues,
          percentile_cont(0.5) within group (order by extract(epoch from rep - created_at) / 3600) as delai
        from (select d.created_at, (select min(m.created_at) from public.demande_messages m where m.demande_id = d.id and m.de_la_forge) as rep
              from public.demandes d where d.gn_id = g.id) t) q), '[]'::jsonb),
    -- e-mails partis : [{ mois, gn_id, motif, nb }] sur 12 mois
    'courriels', coalesce((select jsonb_agg(jsonb_build_object('mois', to_char(t.m, 'YYYY-MM'), 'gn_id', t.gn_id, 'motif', t.motif, 'nb', t.nb))
      from (select date_trunc('month', jour) as m, gn_id, motif, sum(nb) as nb from public.stats_courriels where jour >= debut group by 1, 2, 3) t), '[]'::jsonb),
    'courriels_depuis', (select min(jour) from public.stats_courriels),
    'courriels_record', (select jsonb_build_object('jour', jour, 'nb', sum(nb)) from public.stats_courriels where jour >= debut group by jour order by sum(nb) desc, jour desc limit 1),
    'courriels_par_jour', coalesce((select courriels_par_jour from public.forge_reglages where id = 1), 280));
end;
$$;
revoke execute on function public.stats_detaillees() from public, anon;
grant execute on function public.stats_detaillees() to authenticated;

-- =====================================================================
--  Bêta (version de test seulement) : comptes sur code d'invitation, GN créés par les testeurs,
--  e-mails et fichiers limités, date de fin puis effacement.
--  forge_reglages.beta vide = pas de bêta : rien de ce qui suit ne s'applique (cas du vrai site).
--  Ouverte par supabase/donnees-test/beta.sql, réglée ensuite dans « Réglages du site ».
-- =====================================================================
-- { fin: 'AAAA-MM-JJ', max: nombre de comptes }
alter table public.forge_reglages add column if not exists beta jsonb check (jsonb_typeof(beta) = 'object');

create table if not exists public.beta_testeurs (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.beta_gns (
  gn_id uuid primary key references public.gns(id) on delete cascade,
  cree_par uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists beta_gns_cree_par on public.beta_gns(cree_par);
alter table public.beta_testeurs enable row level security;
alter table public.beta_gns enable row level security;
revoke all on public.beta_testeurs, public.beta_gns from anon, authenticated;

create or replace function public.beta_active()
returns boolean
language sql stable security definer set search_path = public
as $$ select coalesce((select beta is not null from public.forge_reglages where id = 1), false); $$;

create or replace function public.beta_ouverte()
returns boolean
language sql stable security definer set search_path = public
as $$ select coalesce((select (beta ->> 'fin')::date >= current_date from public.forge_reglages where id = 1), false); $$;

-- La bêta ne s'ouvre et ne se ferme que par script : jamais depuis le site
create or replace function public.protege_beta()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null and (old.beta is null) <> (new.beta is null) then
    raise exception 'La bêta ne s’ouvre pas depuis le site';
  end if;
  return new;
end;
$$;
drop trigger if exists protege_beta on public.forge_reglages;
create trigger protege_beta before update of beta on public.forge_reglages for each row execute function public.protege_beta();

-- Hors bêta : toutes les adresses. Pendant la bêta : celles des comptes confirmés de la version de test.
create or replace function public.beta_adresse_ok(adresse text)
returns boolean
language sql stable security definer set search_path = public
as $$
  select not public.beta_active()
    or exists (select 1 from auth.users u where lower(u.email) = lower(adresse) and u.email_confirmed_at is not null);
$$;
revoke execute on function public.beta_adresse_ok(text) from public, anon, authenticated;

-- Pourquoi un compte ne peut pas être créé (null = tout va bien), demandé par le formulaire avant l'envoi
create or replace function public.beta_refus(code text)
returns text
language sql stable security definer set search_path = public
as $$
  select case
    when not public.beta_active() then null
    when not public.beta_ouverte() then 'La bêta est terminée : il n’est plus possible de créer un compte ici. Le vrai site est forgerole.fr.'
    when lower(trim(coalesce(code, ''))) is distinct from (select lower(valeur) from public.forge_secrets where cle = 'beta_code')
      then 'Code bêta incorrect : utilisez celui que l’équipe de ForgeRôle vous a donné.'
    when (select count(*) from public.beta_testeurs) >= coalesce((select (beta ->> 'max')::int from public.forge_reglages where id = 1), 60)
      then 'La bêta est complète pour le moment : demandez une place à l’équipe de ForgeRôle.'
  end;
$$;
revoke execute on function public.beta_refus(text) from public;
grant execute on function public.beta_refus(text) to anon, authenticated;

create or replace function public.beta_accueillir(u uuid, code text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  refus text;
begin
  perform pg_advisory_xact_lock(hashtext('forge-beta'));
  refus := public.beta_refus(code);
  if refus is not null then
    raise exception '%', refus;
  end if;
  insert into public.beta_testeurs (user_id) values (u);
end;
$$;
revoke execute on function public.beta_accueillir(uuid, text) from public, anon, authenticated;

-- Un compte de la version de test crée ses propres GN (5 au plus), et les publie lui-même
create or replace function public.creer_gn_beta(nom text, slug text)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  g uuid;
begin
  if auth.uid() is null or not public.beta_ouverte() then
    raise exception 'La création libre de GN n’existe que pendant la bêta';
  end if;
  perform pg_advisory_xact_lock(hashtext('forge-beta'));
  if (select count(*) from public.beta_gns b where b.cree_par = auth.uid()) >= 5 then
    raise exception 'Vous avez déjà créé 5 GN pendant la bêta : c’est le maximum';
  end if;
  nom := trim(coalesce(nom, ''));
  if nom = '' or length(nom) > 150 then
    raise exception 'Le nom du GN est obligatoire (150 caractères au plus)';
  end if;
  insert into public.gns (nom, slug, statut) values (nom, slug, 'brouillon') returning id into g;
  insert into public.beta_gns (gn_id, cree_par) values (g, auth.uid());
  perform set_config('forge.rejoindre', auth.uid()::text, true);
  insert into public.participations (gn_id, user_id, role, inscription_valide_le) values (g, auth.uid(), 'mjplus', now());
  perform set_config('forge.rejoindre', '', true);
  return g;
end;
$$;
revoke execute on function public.creer_gn_beta(text, text) from public, anon;
grant execute on function public.creer_gn_beta(text, text) to authenticated;

-- GN créé pendant la bêta, dont je suis ORGA+ : je peux le publier ou le repasser en brouillon
create or replace function public.beta_publie(g uuid)
returns boolean
language sql stable security definer set search_path = public
as $$ select public.beta_active() and exists (select 1 from public.beta_gns where gn_id = g) and public.is_mjplus(g); $$;

create or replace function public.mes_gn_beta()
returns setof uuid
language sql stable security definer set search_path = public
as $$ select b.gn_id from public.beta_gns b where public.beta_publie(b.gn_id); $$;
revoke execute on function public.mes_gn_beta() from public, anon;
grant execute on function public.mes_gn_beta() to authenticated;

-- ---------- Réglages et fin de la bêta (Admin ForgeRôle) ----------
create or replace function public.etat_beta()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Réservé à l’admin ForgeRôle';
  end if;
  return (select r.beta from public.forge_reglages r where r.id = 1) || jsonb_build_object(
    'code', (select valeur from public.forge_secrets where cle = 'beta_code'),
    'testeurs', (select count(*) from public.beta_testeurs),
    'gns', (select count(*) from public.beta_gns));
end;
$$;
revoke execute on function public.etat_beta() from public, anon;
grant execute on function public.etat_beta() to authenticated;

create or replace function public.regler_beta(fin date, max_comptes int, code text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_super_admin() then
    raise exception 'Réservé à l’admin ForgeRôle';
  end if;
  if not public.beta_active() then
    raise exception 'Pas de bêta sur ce site';
  end if;
  if fin is null or fin < current_date then
    raise exception 'La date de fin doit être à venir';
  end if;
  if coalesce(max_comptes, 0) not between 1 and 500 then
    raise exception 'Nombre de comptes : entre 1 et 500';
  end if;
  code := trim(coalesce(code, ''));
  if code !~ '^[A-Za-z0-9-]{8,40}$' then
    raise exception 'Code bêta : 8 caractères au moins (lettres, chiffres, tirets)';
  end if;
  update public.forge_reglages set beta = jsonb_build_object('fin', fin, 'max', max_comptes) where id = 1;
  insert into public.forge_secrets (cle, valeur) values ('beta_code', code) on conflict (cle) do update set valeur = excluded.valeur;
end;
$$;
revoke execute on function public.regler_beta(date, int, text) from public, anon;
grant execute on function public.regler_beta(date, int, text) to authenticated;

-- Efface les comptes créés avec le code bêta, les GN créés pendant la bêta et tout ce qui en dépend
-- (fichiers compris : fichiers_a_supprimer). Les comptes fictifs, leurs GN et les admins restent.
create or replace function public.effacer_beta()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  ids uuid[];
  adresses text[];
  n_gns int;
  n_comptes int;
begin
  if auth.uid() is not null and not public.is_super_admin() then
    raise exception 'Réservé à l’admin ForgeRôle';
  end if;
  if not public.beta_active() then
    return jsonb_build_object('comptes', 0, 'gns', 0);
  end if;
  select coalesce(array_agg(u.id), '{}'), coalesce(array_agg(lower(u.email)), '{}') into ids, adresses
    from public.beta_testeurs b join auth.users u on u.id = b.user_id join public.profiles p on p.id = u.id
    where not p.super_admin;
  delete from public.gns where id in (select gn_id from public.beta_gns);
  get diagnostics n_gns = row_count;
  delete from public.demandes where user_id = any(ids) or lower(email) = any(adresses);
  delete from public.invitations_gn where lower(email) = any(adresses);
  delete from public.journal where auteur = any(ids);
  delete from public.courriels where user_id = any(ids) or lower(destinataire) = any(adresses);
  delete from auth.users where id = any(ids);
  get diagnostics n_comptes = row_count;
  return jsonb_build_object('comptes', n_comptes, 'gns', n_gns);
end;
$$;
revoke execute on function public.effacer_beta() from public, anon;
grant execute on function public.effacer_beta() to authenticated;

-- Chaque nuit : rappel aux admins une semaine avant la fin, puis effacement une semaine après
create or replace function public.nettoyage_beta()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  fin date := (select (beta ->> 'fin')::date from public.forge_reglages where id = 1);
  sa record;
begin
  if fin is null then
    return '{}'::jsonb;
  end if;
  if current_date >= fin - 7
     and (select valeur from public.forge_secrets where cle = 'beta_rappel') is distinct from fin::text then
    insert into public.forge_secrets (cle, valeur) values ('beta_rappel', fin::text) on conflict (cle) do update set valeur = excluded.valeur;
    for sa in select id from public.profiles where super_admin loop
      perform public.ajouter_courriel(sa.id, public.email_de(sa.id), 'La bêta de ForgeRôle se termine le ' || to_char(fin, 'DD/MM/YYYY'),
        'Les comptes et les GN des testeurs seront effacés le ' || to_char(fin + 7, 'DD/MM/YYYY')
        || '. Pour prolonger, changez la date de fin dans « Réglages du site ».', 'beta', 'espace.html#site/beta', 'Régler la bêta');
    end loop;
  end if;
  if current_date >= fin + 7 then
    return public.effacer_beta();
  end if;
  return '{}'::jsonb;
end;
$$;
revoke execute on function public.nettoyage_beta() from public, anon, authenticated;

-- ---------- Ménage ----------
-- Colonnes d'une ancienne fiche de perso, que le site ne lit plus : retirées si elles sont vides, gardées sinon
do $$
declare
  c text;
  pleine boolean;
begin
  foreach c in array array['ancre', 'groupe'] loop
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'personnages' and column_name = c) then
      execute format('select exists (select 1 from public.personnages where coalesce(%I, '''') <> '''')', c) into pleine;
      if not pleine then
        execute format('alter table public.personnages drop column %I', c);
      end if;
    end if;
  end loop;
end $$;
-- Les fonctions de trigger ne s'appellent que par la base
do $$
declare
  f regprocedure;
begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prorettype = 'trigger'::regtype loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;
