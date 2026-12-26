-- Ce qu'on ne peut pas défaire : suppression d'un compte ou d'un GN, clôture, ménage de chaque nuit, lettres, reprise d'un perso.
-- Joué sur une base locale contenant les données fictives (verifier.sh), jamais sur une vraie base. Chaque essai est annulé après ses contrôles.
-- Comptes : 1 Camille (ORGA+ de Valmont), 2 Lucas (ORGA), 4 Inès (joueuse), 14 (ORGA+ des deux Automates), 19 Paul (aucun GN, admin ici).
-- GN : 1 Valmont (à venir), 2 Bal des Lucioles (à venir), 4 Nuit des Automates (archivé), 5 sa suite, 6 Dernière Relève (à venir).
\set ON_ERROR_STOP 1
begin;
create temp table resultats (nom text, ok boolean, detail text) on commit drop;
create function pg_temp.u(n int) returns uuid language sql as $$ select ('a0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.g(n int) returns uuid language sql as $$ select ('b0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;

-- Lignes de toutes les tables (empreinte de chacune), sauf celles qui citent « sauf » ; les files d'attente et le journal, qui se remplissent, sont à part
create function pg_temp.photo(sauf text) returns text[] language plpgsql as $$
declare t text; r text[]; parent text; tout text[] := '{}';
begin
  for t in select tablename from pg_tables where schemaname = 'public'
    and tablename not in ('courriels', 'journal', 'discord_file', 'fichiers_a_supprimer', 'stockage_objets', 'stockage_compteurs') order by 1 loop
    -- un message suit sa demande ou son signalement, qui seul cite le GN
    parent := case t when 'demande_messages' then 'coalesce((select p::text from public.demandes p where p.id = x.demande_id), '''')'
      when 'signalement_messages' then 'coalesce((select p::text from public.signalements_bienetre p where p.id = x.signalement_id), '''')' else '''''' end;
    execute format('select coalesce(array_agg(%L || md5(x::text)), ''{}'') from public.%I x where strpos(x::text || %s, %L) = 0', t || ' ', t, parent, sauf) into r;
    tout := tout || r;
  end loop;
  return tout;
end $$;
-- Tables où « quoi » est encore cité. À part : le journal (gardé un an, sans nom : l'identifiant ne mène plus à personne),
-- « désactivé par » d'un GN (même raison), les totaux d'e-mails et la file des fichiers à effacer
create function pg_temp.traces(quoi text) returns text language plpgsql as $$
declare t text; n bigint; r text := '';
begin
  for t in select tablename from pg_tables where schemaname = 'public'
    and tablename not in ('journal', 'stats_courriels', 'fichiers_a_supprimer', 'stockage_objets', 'discord_file') loop
    execute format('select count(*) from public.%I x where strpos((to_jsonb(x) - ''desactive_par'')::text, %L) > 0', t, quoi) into n;
    if n > 0 then r := r || t || ' (' || n || ') '; end if;
  end loop;
  return r;
end $$;

-- preparation (faite par la base), puis action de la personne n (null = la base elle-même, comme la tâche de nuit), puis contrôles ;
-- sauf : tout ce qui ne cite pas ce texte doit être resté identique ; controles : { 'nom', 'expression vraie si tout va bien', … } ;
-- « traces <identifiant> » : plus aucune table ne le cite
create function pg_temp.essai(titre text, preparation text, n int, aal text, action text, controles text[], sauf text default null, refus boolean default false)
returns void language plpgsql as $$
declare
  erreur text; etat text; i int; bon boolean; avant text[]; perdu text; reste text;
  r jsonb := '[]';
begin
  begin
    if preparation is not null then execute preparation; end if;
    if sauf is not null then avant := pg_temp.photo(sauf); end if;
    begin
      if n is not null then
        perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(n), 'role', 'authenticated', 'aal', aal)::text, true);
        execute 'set local role authenticated';
      end if;
      execute action;
    exception when others then erreur := sqlerrm; etat := sqlstate;
    end;
    execute 'reset role';
    perform set_config('request.jwt.claims', '', true);
    if refus then
      r := r || jsonb_build_array(jsonb_build_array('refusé', coalesce(etat in ('42501', 'P0001'), false), coalesce(erreur, 'accepté')));
    elsif erreur is not null then
      r := r || jsonb_build_array(jsonb_build_array('se déroule sans erreur', false, erreur));
    else
      r := r || jsonb_build_array(jsonb_build_array('se déroule sans erreur', true, ''));
      for i in 1 .. coalesce(array_length(controles, 1), 0) by 2 loop
        begin
          if controles[i + 1] like 'traces %' then
            execute 'select pg_temp.traces((' || substr(controles[i + 1], 8) || ')::text)' into reste;
            r := r || jsonb_build_array(jsonb_build_array(controles[i], reste = '', 'encore dans : ' || reste));
          else
            execute 'select ' || controles[i + 1] into bon;
            r := r || jsonb_build_array(jsonb_build_array(controles[i], coalesce(bon, false), 'faux'));
          end if;
        exception when others then r := r || jsonb_build_array(jsonb_build_array(controles[i], false, sqlerrm));
        end;
      end loop;
      if sauf is not null then
        select string_agg(distinct split_part(x, ' ', 1), ', ') into perdu from (select unnest(avant) except select unnest(pg_temp.photo(sauf))) q(x);
        r := r || jsonb_build_array(jsonb_build_array('ne touche à rien d''autre', perdu is null, 'lignes changées ou perdues : ' || perdu));
      end if;
    end if;
    raise exception using errcode = 'TT001', message = 'annulé';
  exception when sqlstate 'TT001' then null;
  end;
  insert into resultats select titre || ' : ' || (x ->> 0), (x ->> 1)::boolean, x ->> 2 from jsonb_array_elements(r) x;
end $$;

\o /dev/null
update profiles set super_admin = true where id = pg_temp.u(19);
-- de vraies adresses (réservées aux exemples) : la base n'écrit jamais aux adresses .invalid ; rien n'est envoyé d'ici
update auth.users set email = 'compte' || right(id::text, 2) || '@example.org', last_sign_in_at = now() where id::text like 'a0000000-0000-4000-8000-%';
delete from relances_inactivite;

-- ---------- Supprimer son compte ----------
select pg_temp.essai('Supprimer son compte, seul ORGA+ d''un GN à venir', null, 1, 'aal1', 'select supprimer_mon_compte()', null, null, true);
select pg_temp.essai('Supprimer son compte, joueuse', null, 4, 'aal1', 'select supprimer_mon_compte()', array[
  'le compte n''existe plus', 'not exists (select 1 from auth.users where id = pg_temp.u(4))',
  'aucune trace dans les tables', 'traces pg_temp.u(4)',
  'les orgas de son GN sont prévenus', '(select count(*) from courriels where motif = ''depart_gn'' and user_id = pg_temp.u(1) and corps like ''%a supprimé son compte%'') = 1',
  'l''avis dit qui est parti', '(select count(*) from courriels where motif = ''depart_gn'' and user_id = pg_temp.u(1) and sujet like ''%Inès Bernard a quitté le GN'' and corps like ''Inès Bernard (%'') = 1'
], pg_temp.u(4)::text);
select pg_temp.essai('Quitter un GN sans supprimer son compte', null, 4, 'aal1', 'delete from participations where gn_id = pg_temp.g(1) and user_id = auth.uid()', array[
  'les orgas sont prévenus, la fiche reste', '(select count(*) from courriels where motif = ''depart_gn'' and user_id = pg_temp.u(1) and corps like ''%restent enregistrés%'') = 1
    and exists (select 1 from personnages where gn_id = pg_temp.g(1) and joueur_id = pg_temp.u(4))'
]);
select pg_temp.essai('Supprimer son compte, ORGA+ remplacé', 'update participations set role = ''mjplus'' where gn_id = pg_temp.g(1) and user_id = pg_temp.u(2);
  delete from participations where gn_id = pg_temp.g(3) and user_id = pg_temp.u(1)', 1, 'aal1', 'select supprimer_mon_compte()', array[
  'le compte n''existe plus', 'not exists (select 1 from auth.users where id = pg_temp.u(1))',
  'le GN reste', 'exists (select 1 from gns where id = pg_temp.g(1) and statut = ''publie'')',
  'les fiches des joueurs restent', '(select count(*) from personnages where gn_id = pg_temp.g(1)) = 14'
], pg_temp.u(1)::text);
select pg_temp.essai('Supprimer son compte, seul admin ForgeRôle', null, 19, 'aal2', 'select supprimer_mon_compte()', null, null, true);
select pg_temp.essai('Supprimer son compte, seul admin ForgeRôle sans double authentification', null, 19, 'aal1', 'select supprimer_mon_compte()', null, null, true);
select pg_temp.essai('Supprimer son compte, admin ForgeRôle remplacé', 'update profiles set super_admin = true where id = pg_temp.u(20)', 19, 'aal2', 'select supprimer_mon_compte()', array[
  'le compte n''existe plus', 'not exists (select 1 from auth.users where id = pg_temp.u(19))',
  'l''autre admin reste', '(select super_admin from profiles where id = pg_temp.u(20))'
], pg_temp.u(19)::text);
select pg_temp.essai('Supprimer le compte d''un autre, par un ORGA+', null, 1, 'aal1', 'select supprimer_compte(pg_temp.u(4))', null, null, true);
select pg_temp.essai('Supprimer un compte, admin sans double authentification', null, 19, 'aal1', 'select supprimer_compte(pg_temp.u(4))', null, null, true);
select pg_temp.essai('Supprimer son propre compte par l''écran Admin', null, 19, 'aal2', 'select supprimer_compte(pg_temp.u(19))', null, null, true);
select pg_temp.essai('Supprimer un compte, admin', null, 19, 'aal2', 'select supprimer_compte(pg_temp.u(4))', array[
  'le compte n''existe plus', 'not exists (select 1 from auth.users where id = pg_temp.u(4))',
  'aucune trace dans les tables', 'traces pg_temp.u(4)'
], pg_temp.u(4)::text);

-- chacun peut partir, quoi qu'il ait fait sur le site (validations, réponses, invitations…) ; l'admin (19) reprend les GN
do $$ begin
  for n in 1..37 loop
    continue when n = 19;
    perform pg_temp.essai('Supprimer son compte, compte ' || n, 'insert into participations (gn_id, user_id, role) select id, pg_temp.u(19), ''mjplus'' from gns
      on conflict (gn_id, user_id) do update set role = ''mjplus''', n, 'aal1', 'select supprimer_mon_compte()', array[
      'le compte n''existe plus', 'not exists (select 1 from auth.users where id = pg_temp.u(' || n || '))',
      'aucune trace dans les tables', 'traces pg_temp.u(' || n || ')'], pg_temp.u(n)::text);
    perform pg_temp.essai('Supprimer le compte ' || n || ', admin', null, 19, 'aal2', 'select supprimer_compte(pg_temp.u(' || n || '))', array[
      'aucune trace dans les tables', 'traces pg_temp.u(' || n || ')'], pg_temp.u(n)::text);
  end loop;
end $$;

-- ---------- Clôturer, désactiver, supprimer un GN ----------
select pg_temp.essai('Clôturer un GN, par une joueuse', null, 4, 'aal1', 'select cloturer_gn(pg_temp.g(1))', null, null, true);
select pg_temp.essai('Clôturer un GN, par un simple ORGA', null, 2, 'aal1', 'select cloturer_gn(pg_temp.g(1))', null, null, true);
select pg_temp.essai('Clôturer un GN, par l''ORGA+ d''un autre GN', null, 14, 'aal1', 'select cloturer_gn(pg_temp.g(1))', null, null, true);
select pg_temp.essai('Archiver un GN sans passer par la clôture', null, 1, 'aal1', 'update gns set statut = ''archive'' where id = pg_temp.g(1)', null, null, true);
select pg_temp.essai('Clôturer un GN, par son ORGA+', null, 1, 'aal1', 'select cloturer_gn(pg_temp.g(1))', array[
  'le GN est archivé', '(select statut from gns where id = pg_temp.g(1)) = ''archive''',
  'rien n''est effacé', '(select count(*) from personnages where gn_id = pg_temp.g(1)) = 14 and (select count(*) from participations where gn_id = pg_temp.g(1)) = 24'
], pg_temp.g(1)::text);
select pg_temp.essai('GN clôturé, une joueuse change sa fiche', 'update gns set statut = ''archive'' where id = pg_temp.g(1)', 4, 'aal1',
  'update personnages set nom = ''Changé'' where gn_id = pg_temp.g(1) and joueur_id = auth.uid()', null, null, true);
select pg_temp.essai('GN clôturé, son ORGA+ le rouvre', 'update gns set statut = ''archive'' where id = pg_temp.g(1)', 1, 'aal1',
  'update gns set statut = ''publie'' where id = pg_temp.g(1)', null, null, true);
select pg_temp.essai('Désactiver un GN, par un simple ORGA', null, 2, 'aal1', 'select desactiver_gn(pg_temp.g(1))', null, null, true);
select pg_temp.essai('Désactiver un GN, par son ORGA+', null, 1, 'aal1', 'select desactiver_gn(pg_temp.g(1))', array[
  'le GN est désactivé', '(select desactive_le is not null from gns where id = pg_temp.g(1))',
  'rien n''est effacé', '(select count(*) from personnages where gn_id = pg_temp.g(1)) = 14'
], pg_temp.g(1)::text);
select pg_temp.essai('Réactiver un GN, par son ORGA+', 'update gns set desactive_le = now() where id = pg_temp.g(1)', 1, 'aal1', 'select desactiver_gn(pg_temp.g(1), false)', null, null, true);
select pg_temp.essai('Réactiver un GN, par l''admin', 'update gns set desactive_le = now() where id = pg_temp.g(1)', 19, 'aal2', 'select desactiver_gn(pg_temp.g(1), false)', array[
  'le GN est de retour', '(select desactive_le is null from gns where id = pg_temp.g(1))'], pg_temp.g(1)::text);
select pg_temp.essai('Supprimer un GN, par son ORGA+', null, 1, 'aal1', 'delete from gns where id = pg_temp.g(1)', array[
  'le GN est toujours là', 'exists (select 1 from gns where id = pg_temp.g(1))'], pg_temp.g(1)::text);
select pg_temp.essai('Supprimer un GN, par l''admin', null, 19, 'aal2', 'delete from gns where id = pg_temp.g(1)', array[
  'aucune trace dans les tables', 'traces pg_temp.g(1)',
  'les comptes des joueurs restent', '(select count(*) from auth.users where id::text like ''a0000000-%'') = (select count(*) from profiles where id::text like ''a0000000-%'') and exists (select 1 from auth.users where id = pg_temp.u(4))'
], pg_temp.g(1)::text);

-- ---------- Ménage de chaque nuit ----------
select pg_temp.essai('Ménage de nuit lancé par une joueuse', null, 4, 'aal1', 'select entretien_quotidien()', null, null, true);
-- le dernier GN du compte 36 est « La Nuit des Automates » ; Inès (4) y était aussi, mais elle joue bientôt à Valmont
create function pg_temp.vieillir(jours int) returns void language plpgsql as $$
begin
  perform set_config('session_replication_role', 'replica', true); -- sans déclencheur : ils remettraient les dates à aujourd'hui
  update coordonnees set updated_at = now() - interval '1 year', sante = 'Allergie', regime = 'Sans gluten', urgence_nom = 'Proche', urgence_telephone = '0600000000';
  update gns set date_debut = current_date - jours - 1, date_fin = current_date - jours where id in (pg_temp.g(4), pg_temp.g(6));
  update gns set statut = 'archive' where id = pg_temp.g(6);
  perform set_config('session_replication_role', 'origin', true);
end $$;
create function pg_temp.sante(n int) returns boolean language sql as $$
  select sante is not null and regime is not null and urgence_nom is not null and urgence_telephone is not null from public.coordonnees where id = pg_temp.u(n) $$;
create function pg_temp.sante_vide(n int) returns boolean language sql as $$
  select sante is null and regime is null and urgence_nom is null and urgence_telephone is null from public.coordonnees where id = pg_temp.u(n) $$;
create temp table bilan (r jsonb) on commit drop;
select pg_temp.essai('Ménage de nuit, GN fini depuis 4 mois', 'select pg_temp.vieillir(125)', null, null, 'insert into bilan select entretien_quotidien()', array[
  'aucune étape en erreur', '(select strpos(r::text, ''erreur'') = 0 from bilan)',
  'santé et urgence effacées', 'pg_temp.sante_vide(36)',
  'santé gardée pour qui joue bientôt', 'pg_temp.sante(4)',
  'le reste du profil est gardé', 'exists (select 1 from profiles p join coordonnees c using (id) where p.id = pg_temp.u(36) and p.nom <> '''')',
  'documents reçus effacés', 'not exists (select 1 from documents_recus where gn_id = pg_temp.g(6))',
  'documents reçus d''un GN à venir gardés', 'exists (select 1 from documents_recus where gn_id = pg_temp.g(1))',
  'réponses aux formulaires effacées', 'not exists (select 1 from formulaire_reponses where gn_id = pg_temp.g(6))',
  'réponses d''un GN à venir gardées', '(select count(*) from formulaire_reponses where gn_id = pg_temp.g(1)) = 17',
  'demandes de PAF solidaire oubliées', 'not exists (select 1 from paiements where gn_id = pg_temp.g(6) and solidaire_statut is not null)',
  'PAF solidaire d''un GN à venir gardée', 'exists (select 1 from paiements where gn_id = pg_temp.g(1) and solidaire_statut is not null)',
  'aucun compte supprimé', '(select count(*) from auth.users where id::text like ''a0000000-0000-4000-8000-0000000000%'') >= 37',
  'les fiches de perso restent', '(select count(*) from personnages where gn_id = pg_temp.g(6)) = 9'
]);
select pg_temp.essai('Ménage de nuit, GN fini depuis 2 mois', 'select pg_temp.vieillir(60)', null, null, 'select entretien_quotidien()', array[
  'santé et urgence gardées', 'pg_temp.sante(36)',
  'documents reçus gardés', 'exists (select 1 from documents_recus where gn_id = pg_temp.g(6))',
  'réponses aux formulaires gardées', 'exists (select 1 from formulaire_reponses where gn_id = pg_temp.g(6))'
]);
select pg_temp.essai('Ménage de nuit, un jour ordinaire', null, null, null, 'select entretien_quotidien()', null, 'n''importe quoi d''absent');
-- comptes sans connexion : 20 et 37 (aucun GN)
select pg_temp.essai('Compte inactif, premier rappel', 'update auth.users set last_sign_in_at = now() - interval ''23 months 15 days'' where id in (pg_temp.u(20), pg_temp.u(4), pg_temp.u(19))',
  null, null, 'select entretien_quotidien()', array[
  'un e-mail prévient', '(select count(*) from courriels where user_id = pg_temp.u(20) and motif = ''inactivite_1'') = 1',
  'au moins 30 jours pour revenir', '(select suppression_prevue >= current_date + 30 from relances_inactivite where user_id = pg_temp.u(20))',
  'compte gardé', 'exists (select 1 from auth.users where id = pg_temp.u(20))',
  'ni joueuse d''un GN à venir, ni admin', 'not exists (select 1 from relances_inactivite where user_id in (pg_temp.u(4), pg_temp.u(19)))'
]);
select pg_temp.essai('Compte inactif, date passée sans dernier rappel', 'update auth.users set last_sign_in_at = now() - interval ''3 years'' where id = pg_temp.u(20);
  insert into relances_inactivite (user_id, relance1_le, suppression_prevue) values (pg_temp.u(20), now() - interval ''31 days'', current_date)',
  null, null, 'select entretien_quotidien()', array[
  'compte gardé', 'exists (select 1 from auth.users where id = pg_temp.u(20))',
  'le dernier rappel part', '(select count(*) from courriels where user_id = pg_temp.u(20) and motif = ''inactivite_2'') = 1'
]);
create function pg_temp.a_supprimer(connexion interval) returns void language sql as $$
  update auth.users set last_sign_in_at = now() - connexion where id in (pg_temp.u(20), pg_temp.u(4));
  insert into relances_inactivite (user_id, relance1_le, relance2_le, suppression_prevue)
    select x, now() - interval '31 days', now() - interval '7 days', current_date from unnest(array[pg_temp.u(20), pg_temp.u(4)]) x;
$$;
select pg_temp.essai('Compte inactif, deux rappels sans réponse', 'select pg_temp.a_supprimer(''3 years'')', null, null, 'select entretien_quotidien()', array[
  'compte supprimé', 'not exists (select 1 from auth.users where id = pg_temp.u(20))',
  'aucune trace dans les tables', 'traces pg_temp.u(20)',
  'une joueuse inscrite entre-temps est gardée', 'exists (select 1 from auth.users where id = pg_temp.u(4))'
]);
select pg_temp.essai('Compte inactif, revenu avant la date', 'select pg_temp.a_supprimer(''2 days'')', null, null, 'select entretien_quotidien()', array[
  'compte gardé', 'exists (select 1 from auth.users where id = pg_temp.u(20))',
  'rappels oubliés', 'not exists (select 1 from relances_inactivite where user_id = pg_temp.u(20))'
]);

-- ---------- Lettres ----------
select pg_temp.essai('Lettre envoyée par une joueuse', null, 4, 'aal1', 'select envoyer_lettre(pg_temp.g(1), ''tous'', ''Sujet'', ''Texte'')', null, null, true);
select pg_temp.essai('Lettre envoyée par l''ORGA+ d''un autre GN', null, 14, 'aal1', 'select envoyer_lettre(pg_temp.g(1), ''tous'', ''Sujet'', ''Texte'')', null, null, true);
select pg_temp.essai('Lettre de ForgeRôle envoyée par un ORGA+', null, 1, 'aal1', 'select envoyer_lettre(null, ''tous'', ''Sujet'', ''Texte'')', null, null, true);
select pg_temp.essai('Lettre à des destinataires inconnus', null, 1, 'aal1', 'select envoyer_lettre(pg_temp.g(1), ''tout le monde'', ''Sujet'', ''Texte'')', null, null, true);
select pg_temp.essai('Sixième lettre de la journée', 'insert into lettres (gn_id, cible, sujet, corps) select pg_temp.g(1), ''tous'', ''s'', ''c'' from generate_series(1, 5)',
  1, 'aal1', 'select envoyer_lettre(pg_temp.g(1), ''tous'', ''Sujet'', ''Texte'')', null, null, true);
-- comptes qui reçoivent la lettre
create function pg_temp.recoivent() returns int[] language sql as $$
  select coalesce(array_agg(right(user_id::text, 2)::int order by user_id), '{}') from public.courriels where motif = 'lettre' and sujet like '%Essai de lettre' $$;
select pg_temp.essai('Lettre aux joueurs', 'delete from courriels; update coordonnees set lettres_gn = false where id = pg_temp.u(15)', 13, 'aal1',
  'select envoyer_lettre(pg_temp.g(2), ''joueurs'', ''Essai de lettre'', ''Texte'')', array[
  'les joueurs, sans la liste d''attente ni qui a refusé', 'pg_temp.recoivent() = array[4, 5, 7, 10, 16]',
  'le nombre noté est juste', '(select nb from lettres where sujet = ''Essai de lettre'') = 5'
]);
select pg_temp.essai('Lettre à la liste d''attente', 'delete from courriels', 13, 'aal1', 'select envoyer_lettre(pg_temp.g(2), ''attente'', ''Essai de lettre'', ''Texte'')',
  array['elle seule la reçoit', 'pg_temp.recoivent() = array[9, 17]']);
select pg_temp.essai('Lettre à un groupe', 'delete from courriels', 1, 'aal1', 'select envoyer_lettre(pg_temp.g(1), ''groupes:e0000000-0000-4000-8000-000000000003'', ''Essai de lettre'', ''Texte'')',
  array['ses membres seuls la reçoivent', 'pg_temp.recoivent() = array[4, 10, 24, 27]']);
select pg_temp.essai('Lettre au groupe d''un autre GN', 'delete from courriels', 1, 'aal1', 'select envoyer_lettre(pg_temp.g(1), ''groupes:e0000000-0000-4000-8000-000000000005'', ''Essai de lettre'', ''Texte'')',
  array['personne ne la reçoit', 'pg_temp.recoivent() = ''{}''']);
select pg_temp.essai('Lettre de ForgeRôle aux abonnés', 'delete from courriels', 19, 'aal2', 'select envoyer_lettre(null, ''abonnes'', ''Essai de lettre'', ''Texte'')',
  array['seulement qui l''a demandée', 'pg_temp.recoivent() = (select array_agg(right(id::text, 2)::int order by id) from coordonnees where lettres_forge)']);

-- ---------- Reprendre son perso dans la suite d'un GN ----------
select pg_temp.essai('Reprendre un perso vivant', null, 33, 'aal1', 'select importer_perso(pg_temp.g(5))', array[
  'nom repris, âge avancé de 5 ans', '(select nom = ''Armel Ferronnier'' and age = 45 from personnages where gn_id = pg_temp.g(5) and joueur_id = pg_temp.u(33))',
  'en brouillon, sans compétences', '(select statut = ''brouillon'' and competences = ''[]'' from personnages where gn_id = pg_temp.g(5) and joueur_id = pg_temp.u(33))',
  'l''ancienne fiche ne bouge pas', '(select age = 40 and vivant from personnages where gn_id = pg_temp.g(4) and joueur_id = pg_temp.u(33))'
], 'n''importe quoi d''absent');
select pg_temp.essai('Reprendre un perso mort', 'update personnages set vivant = false where gn_id = pg_temp.g(4) and joueur_id = pg_temp.u(33)', 33, 'aal1', 'select importer_perso(pg_temp.g(5))', null, null, true);
select pg_temp.essai('Reprendre un perso deux fois', null, 4, 'aal1', 'select importer_perso(pg_temp.g(5))', null, null, true);
select pg_temp.essai('Reprendre un perso sans être inscrit à la suite', null, 21, 'aal1', 'select importer_perso(pg_temp.g(5))', null, null, true);
select pg_temp.essai('Reprendre un perso dans un GN qui n''est pas une suite', null, 4, 'aal1', 'select importer_perso(pg_temp.g(6))', null, null, true);
\o

\pset format unaligned
\pset tuples_only on
select '::error::' || nom || ' : ' || coalesce(detail, '') from resultats where not ok;
select count(*) filter (where ok) || ' vérifications des actions irréversibles réussies sur ' || count(*) from resultats;
do $$ begin if exists (select 1 from resultats where not ok) then raise exception 'Actions irréversibles : échec'; end if; end $$;
rollback;
