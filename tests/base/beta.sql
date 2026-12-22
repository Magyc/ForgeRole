-- Règles de la bêta (version de test) : joué sur une base locale après droits.sql et donnees-test/beta.sql, puis annulé.
\set ON_ERROR_STOP 1
begin;
create temp table resultats (nom text, ok boolean, detail text) on commit drop;
create function pg_temp.u(n int) returns uuid language sql as $$ select ('a0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.devenir(qui uuid, aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', case when qui is null then '' else json_build_object('sub', qui, 'role', 'authenticated', 'aal', aal)::text end, true) $$;
create function pg_temp.verifier(nom text, ok boolean, detail text default '') returns void language sql as $$ insert into resultats values ($1, coalesce($2, false), $3) $$;
-- message d'erreur d'une requête (null si elle passe ; elle est alors gardée)
create function pg_temp.erreur(requete text) returns text language plpgsql as $$
begin execute requete; return null; exception when others then return sqlerrm; end $$;
update public.forge_secrets set valeur = 'CODE-DE-TEST' where cle = 'beta_code';
update public.forge_reglages set beta = jsonb_build_object('fin', current_date + 30, 'max', 2) where id = 1;

\o /dev/null
-- Création de compte, comme le fait Supabase (rôle supabase_auth_admin)
grant usage on schema public, auth to supabase_auth_admin;
grant select, insert on auth.users to supabase_auth_admin;
grant insert on resultats to supabase_auth_admin;
create function pg_temp.compte(n int, code text) returns text language plpgsql as $$
begin
  insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
    values (('99999999-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'testeur' || n || '@exemple.fr', now(), jsonb_build_object('prenom', 'Testeur', 'nom', n, 'code_beta', code));
  return null;
exception when others then return sqlerrm; end $$;
create temp table essais (n int, r text) on commit drop;
grant all on essais to supabase_auth_admin;
set local session authorization supabase_auth_admin;
insert into essais values (1, pg_temp.compte(1, 'faux')), (2, pg_temp.compte(1, null)), (3, pg_temp.compte(1, ' code-de-test ')), (4, pg_temp.compte(2, 'CODE-DE-TEST')), (5, pg_temp.compte(3, 'CODE-DE-TEST'));
reset session authorization;
select pg_temp.verifier('Mauvais code refusé', r like 'Code bêta incorrect%', r) from essais where n = 1;
select pg_temp.verifier('Code absent refusé', r like 'Code bêta incorrect%', r) from essais where n = 2;
select pg_temp.verifier('Bon code accepté', r is null, r) from essais where n in (3, 4);
select pg_temp.verifier('Bêta complète', r like 'La bêta est complète%', r) from essais where n = 5;

-- GN créés et publiés par un testeur
select pg_temp.devenir('99999999-0000-4000-8000-000000000001');
set local role authenticated;
select public.creer_gn_beta('Essai', 'essai-beta');
update public.gns set statut = 'publie' where slug = 'essai-beta';
reset role;
select pg_temp.verifier('Un testeur publie son GN', (select statut from public.gns where slug = 'essai-beta') = 'publie');
select pg_temp.verifier('Il en est l''ORGA+', exists (select 1 from public.mes_gn_beta()));
select pg_temp.verifier('Il ne se nomme pas admin', pg_temp.erreur('select public.etat_beta()') like 'Réservé%');
select pg_temp.verifier('5 GN au plus', pg_temp.erreur($q$do $x$ begin for i in 1..5 loop perform public.creer_gn_beta('N', 'essai-n' || i); end loop; end $x$$q$) like 'Vous avez déjà créé 5 GN%');
-- un autre testeur s'inscrit ; il ne touche pas au GN
select pg_temp.devenir('99999999-0000-4000-8000-000000000002');
select public.rejoindre_gn((select id from public.gns where slug = 'essai-beta'));
select pg_temp.verifier('Un inscrit ne publie pas le GN', not public.beta_publie((select id from public.gns where slug = 'essai-beta')));
-- GN fictifs protégés, même pour leur ORGA+
select pg_temp.devenir(pg_temp.u(1));
select pg_temp.verifier('GN fictif non désactivable', pg_temp.erreur($$select public.desactiver_gn('b0000000-0000-4000-8000-000000000001')$$) like 'Les GN fictifs%');

-- E-mails : comptes de la version de test seulement
select pg_temp.devenir('99999999-0000-4000-8000-000000000001');
delete from public.courriels;
delete from public.participations where user_id = '99999999-0000-4000-8000-000000000002';
select pg_temp.verifier('Import : adresse extérieure refusée, testeur invité', r ->> 'invites' = '1' and jsonb_array_length(r -> 'invalides') = 1, r::text)
  from (select public.importer_joueurs((select id from public.gns where slug = 'essai-beta'), '[{"email":"dehors@exemple.fr"},{"email":"testeur2@exemple.fr"}]') as r) x;
select pg_temp.verifier('Un seul e-mail, vers le testeur', (select string_agg(destinataire, ',') from public.courriels) = 'testeur2@exemple.fr', (select string_agg(destinataire, ',') from public.courriels));
select pg_temp.verifier('20 e-mails par jour', (select courriels_par_jour from public.forge_reglages) = 20);
select pg_temp.verifier('500 Mo de fichiers', public.reserver_stockage(null, 'documents', array(select 'x/' || i from generate_series(1, 11) i), array(select 50000000::bigint from generate_series(1, 11))) like '%plein%');

-- Réglages et effacement par l'admin (double authentification)
select pg_temp.devenir(null);
update public.profiles set super_admin = true where id = pg_temp.u(19);
select pg_temp.devenir(pg_temp.u(19), 'aal2');
select public.regler_beta(current_date + 10, 50, 'NOUVEAU-CODE');
select pg_temp.verifier('L''admin lit le code et compte les testeurs', e ->> 'code' = 'NOUVEAU-CODE' and e ->> 'testeurs' = '2' and e ->> 'gns' = '1', e::text) from (select public.etat_beta() as e) x;
select pg_temp.verifier('La bêta ne se ferme pas depuis le site', pg_temp.erreur('update public.forge_reglages set beta = null') like 'La bêta%');
select pg_temp.devenir(null);
create temp table avant on commit drop as select (select count(*) from auth.users) as comptes, (select count(*) from public.gns) as gns;
select public.nettoyage_beta();
select pg_temp.verifier('Rien d''effacé avant la date', (select count(*) from public.beta_testeurs) = 2);
update public.forge_reglages set beta = jsonb_build_object('fin', current_date - 7, 'max', 50);
select public.nettoyage_beta();
select pg_temp.verifier('Testeurs et leurs GN effacés, le reste gardé', (select count(*) from auth.users) = comptes - 2 and (select count(*) from public.gns) = gns - 1 and not exists (select 1 from public.beta_testeurs)) from avant;
-- Hors bêta (vrai site) : rien ne change
update public.forge_reglages set beta = null;
select pg_temp.verifier('Hors bêta : comptes libres, 9 Go', public.beta_refus(null) is null and public.beta_adresse_ok('x@exemple.fr') and (public.stockage_limites() ->> 'plafond')::bigint = 9000000000);
select pg_temp.devenir(pg_temp.u(1));
select pg_temp.verifier('Hors bêta : pas de création libre de GN', pg_temp.erreur($$select public.creer_gn_beta('N', 'n')$$) like 'La création libre%');
select pg_temp.devenir(null);
\o
\pset format unaligned
\pset tuples_only on
select '::error::Bêta, ' || nom || ' : ' || coalesce(detail, '') from resultats where not ok;
select count(*) filter (where ok) || ' vérifications de la bêta réussies sur ' || count(*) from resultats;
do $$ begin if exists (select 1 from resultats where not ok) then raise exception 'Vérification de la bêta : échec'; end if; end $$;
rollback;
