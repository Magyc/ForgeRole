-- Qui peut lire et modifier quoi : joué sur une base locale contenant les données fictives, puis tout est annulé.
-- Comptes : 1 Camille (ORGA+ de Valmont), 2 Lucas (ORGA, référent bien-être), 4 Inès, 5 Hugo (joueurs), 19 Paul (aucun GN).
\set ON_ERROR_STOP 1
begin;
create temp table resultats (nom text, ok boolean, detail text) on commit drop;
create function pg_temp.u(n int) returns uuid language sql as $$ select ('a0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create function pg_temp.g(n int) returns uuid language sql as $$ select ('b0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;

-- Ouvre une session comme le fait Supabase ; n null = visiteur sans compte
create function pg_temp.devenir(n int, aal text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', case when n is null then '{"role":"anon"}'
    else json_build_object('sub', pg_temp.u(n), 'role', 'authenticated', 'aal', aal)::text end, true);
  execute 'set local role ' || case when n is null then 'anon' else 'authenticated' end;
end $$;
create function pg_temp.redevenir() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '', true);
end $$;

-- La requête rend le nombre attendu
create function pg_temp.voit(nom text, n int, requete text, attendu bigint, aal text default 'aal1') returns void language plpgsql as $$
declare r bigint; erreur text;
begin
  begin
    perform pg_temp.devenir(n, aal);
    execute requete into r;
  exception when others then erreur := sqlerrm;
  end;
  perform pg_temp.redevenir();
  insert into resultats values (nom, erreur is null and r = attendu, coalesce(erreur, format('%s au lieu de %s', r, attendu)));
end $$;

-- L'écriture ne change rien (aucune ligne, ou refus de la base) ; une autre erreur (colonne inconnue…) est un échec du test
create function pg_temp.refuse(nom text, n int, requete text, aal text default 'aal1') returns void language plpgsql as $$
declare lignes bigint; etat text; erreur text;
begin
  begin
    perform pg_temp.devenir(n, aal);
    execute requete;
    get diagnostics lignes = row_count;
    if lignes > 0 then raise exception using errcode = 'TT001', message = format('%s ligne(s) modifiée(s)', lignes); end if;
  exception when others then etat := sqlstate; erreur := sqlerrm;
  end;
  perform pg_temp.redevenir();
  insert into resultats values (nom, etat is null or etat in ('42501', 'P0001'), coalesce(erreur, 'aucune ligne'));
end $$;

-- L'écriture passe (puis elle est annulée)
create function pg_temp.accepte(nom text, n int, requete text, aal text default 'aal1') returns void language plpgsql as $$
declare lignes bigint; erreur text;
begin
  begin
    perform pg_temp.devenir(n, aal);
    execute requete;
    get diagnostics lignes = row_count;
    raise exception using errcode = 'TT001', message = lignes::text;
  exception when sqlstate 'TT001' then null; when others then erreur := sqlerrm;
  end;
  perform pg_temp.redevenir();
  insert into resultats values (nom, erreur is null and lignes > 0, coalesce(erreur, format('%s ligne(s)', lignes)));
end $$;

\o /dev/null
-- Visiteurs
select pg_temp.voit('Un visiteur ne voit pas les coordonnées', null, 'select count(*) from coordonnees', 0);
select pg_temp.voit('Un visiteur ne voit pas les GN en brouillon', null, $$select count(*) from gns where statut = 'brouillon'$$, 0);
select pg_temp.refuse('Un visiteur ne lit pas les secrets du serveur', null, 'select * from forge_secrets');
-- Joueurs
select pg_temp.voit('Un joueur ne voit que ses coordonnées', 4, 'select count(*) from coordonnees', 1);
select pg_temp.voit('Un joueur ne voit pas les fiches secrètes', 4, 'select count(*) from secrets_mj', 0);
select pg_temp.voit('Un joueur ne voit pas les fiches des autres', 4, 'select count(*) from personnages where joueur_id <> auth.uid()', 0);
select pg_temp.voit('Un joueur ne voit pas les documents internes', 4, 'select count(*) from mj_fichiers', 0);
select pg_temp.voit('Un joueur ne voit pas les codes d''invitation', 4, 'select count(*) from gn_codes', 0);
select pg_temp.voit('Un joueur ne voit pas les groupes secrets des autres', 4, $$select count(*) from groupes where secret$$, 0);
select pg_temp.refuse('Un joueur ne devient pas ORGA+', 4, $$update participations set role = 'mjplus' where user_id = auth.uid()$$);
select pg_temp.refuse('Un joueur ne se nomme pas admin ForgeRôle', 4, $$update profiles set super_admin = true where id = auth.uid()$$);
select pg_temp.refuse('Un joueur ne modifie pas le profil d''un autre', 4, format('update profiles set nom = %L where id = %L', 'X', pg_temp.u(5)));
select pg_temp.refuse('Un joueur ne modifie pas un GN', 4, $$update gns set nom = 'X'$$);
select pg_temp.refuse('Un joueur ne publie pas d''annonce', 4, format('insert into annonces (gn_id, titre, contenu) values (%L, %L, %L)', pg_temp.g(1), 'X', 'X'));
select pg_temp.refuse('Un joueur ne s''inscrit pas sans passer par l''inscription', 19, format('insert into participations (gn_id, user_id, role) values (%L, auth.uid(), %L)', pg_temp.g(1), 'joueur'));
select pg_temp.accepte('Un joueur modifie son profil', 4, $$update profiles set nom = 'X' where id = auth.uid()$$);
-- Fichiers déjà validés : figés
select pg_temp.voit('Un inscrit peut remplacer un document pas encore validé', 8, format('select droit_fichier(%L, %L, %L)::int::bigint', 'mj', pg_temp.g(1) || '/envois/' || pg_temp.u(8) || '/essai.pdf', 'ecrire'), 1);
\o
insert into documents_demandes (id, gn_id, titre) values ('d0000000-0000-4000-8000-000000000999', pg_temp.g(1), 'Essai');
set local session_replication_role = replica;
insert into documents_recus (gn_id, demande_id, user_id, nom, chemin, statut)
  values (pg_temp.g(1), 'd0000000-0000-4000-8000-000000000999', pg_temp.u(8), 'essai.pdf', pg_temp.g(1) || '/envois/' || pg_temp.u(8) || '/essai.pdf', 'valide');
set local session_replication_role = origin;
\o /dev/null
select pg_temp.voit('Document validé : la personne ne le remplace plus', 8, format('select droit_fichier(%L, %L, %L)::int::bigint', 'mj', pg_temp.g(1) || '/envois/' || pg_temp.u(8) || '/essai.pdf', 'ecrire'), 0);
select pg_temp.voit('Document validé : la personne ne l''efface plus', 8, format('select droit_fichier(%L, %L, %L)::int::bigint', 'mj', pg_temp.g(1) || '/envois/' || pg_temp.u(8) || '/essai.pdf', 'supprimer'), 0);
select pg_temp.voit('Document validé : la personne le lit toujours', 8, format('select droit_fichier(%L, %L, %L)::int::bigint', 'mj', pg_temp.g(1) || '/envois/' || pg_temp.u(8) || '/essai.pdf', 'lire'), 1);
select pg_temp.voit('Document validé : l''ORGA+ peut l''effacer', 1, format('select droit_fichier(%L, %L, %L)::int::bigint', 'mj', pg_temp.g(1) || '/envois/' || pg_temp.u(8) || '/essai.pdf', 'supprimer'), 1);
select pg_temp.voit('Un BG enregistré ne se remplace pas', 1, 'select count(*) from bg_fichiers where droit_fichier(''bg'', chemin, ''ecrire'')', 0);
select pg_temp.voit('Un ORGA+ dépose un nouveau BG', 1, format('select droit_fichier(%L, %L, %L)::int::bigint', 'bg', pg_temp.g(1) || '/' || pg_temp.u(4) || '/nouveau.pdf', 'ecrire'), 1);
-- Demandes : toujours au nom du compte connecté
select pg_temp.voit('Une demande porte l''adresse du compte', 4, $$select count(*) from demandes where id = envoyer_demande('question', 'Faux Nom', 'autre@exemple.fr', 'S', 'M') and email = 'autre@exemple.fr'$$, 0);
select pg_temp.refuse('Une vitrine masquée ne se lit pas par une fonction interne', null, 'select vitrine_en_ligne(id) from partenaires');
insert into resultats select 'Recherche de joueurs : ni GN sur invitation, ni décoché, ni passé, ni complet', count(*) = 0, count(*)::text
  from discord_gns_recherche() r join gns g using (slug)
  where g.inscription_mode <> 'directe' or not g.discord_recherche or g.statut <> 'publie' or g.date_debut <= current_date or (r.reste_joueurs = 0 and r.reste_pnj = 0);
insert into resultats select 'Discord : pas de tâche de fiche ni de BG pour un PNJ', count(*) = 0, count(*)::text
  from jsonb_array_elements(discord_taches(pg_temp.u(11), pg_temp.g(1))) x
  join taches t on t.gn_id = pg_temp.g(1) and t.titre = x ->> 'titre' and t.verification in ('fiche_envoyee', 'fiche_validee', 'bg_recu');
-- Orgas : seulement leur GN
select pg_temp.accepte('Un ORGA+ modifie son GN', 1, format('update gns set sous_titre = %L where id = %L', 'X', pg_temp.g(1)));
select pg_temp.refuse('Un ORGA+ ne modifie pas le GN des autres', 1, format('update gns set sous_titre = %L where id = %L', 'X', pg_temp.g(2)));
select pg_temp.voit('Un ORGA+ ne voit pas les fiches des autres GN', 1, format('select count(*) from personnages where gn_id = %L', pg_temp.g(4)), 0);
select pg_temp.refuse('Un ORGA ne modifie pas le GN', 2, format('update gns set sous_titre = %L where id = %L', 'X', pg_temp.g(1)));
select pg_temp.voit('Un ORGA+ qui n''est pas référent ne lit pas les signalements bien-être', 1, 'select count(*) from signalements_bienetre', 0);
select pg_temp.voit('Le référent bien-être les lit', 2, 'select sign(count(*))::bigint from signalements_bienetre', 1);
select pg_temp.voit('Un ORGA+ ne voit pas les demandes reçues par ForgeRôle', 1, 'select count(*) from demandes where gn_id is null and user_id is distinct from auth.uid()', 0);
-- Admin ForgeRôle : ses droits n'existent qu'avec la double authentification
\o
update profiles set super_admin = true where id = pg_temp.u(19);
\o /dev/null
select pg_temp.voit('Admin sans double authentification : pas de droits', 19, 'select is_super_admin()::int::bigint', 0);
select pg_temp.voit('Admin sans double authentification : pas de coordonnées', 19, 'select count(*) from coordonnees', 1);
select pg_temp.refuse('Admin sans double authentification : réglages fermés', 19, $$update forge_reglages set dons_actifs = true$$);
select pg_temp.voit('Admin avec double authentification : droits actifs', 19, 'select is_super_admin()::int::bigint', 1, 'aal2');
select pg_temp.accepte('Admin avec double authentification : réglages ouverts', 19, $$update forge_reglages set dons_actifs = true$$, 'aal2');
select pg_temp.voit('Admin : ne lit pas les signalements bien-être', 19, 'select count(*) from signalements_bienetre', 0, 'aal2');
-- Statistiques : réservées à l'admin, un e-mail parti est compté pour son GN
select pg_temp.refuse('Un ORGA+ n''ouvre pas les statistiques de ForgeRôle', 1, 'select stats_detaillees()');
select pg_temp.refuse('Un ORGA+ ne lit pas le compte des e-mails', 1, 'select * from stats_courriels');
select pg_temp.voit('L''admin ouvre les statistiques, avec tous les GN', 19, 'select (jsonb_array_length(stats_detaillees() -> ''gns'') = (select count(*) from gns))::int::bigint', 1, 'aal2');
delete from stats_courriels;
select ajouter_courriel(null, 'a@exemple.fr', 'S', 'C', 'inscription_validee', lien_gn(pg_temp.g(1), 'accueil'));
select ajouter_courriel(null, 'a@exemple.fr', 'S', 'C', 'bienetre', lien_gn(pg_temp.g(1), 'bienetre/x'));
select ajouter_courriel(null, 'a@exemple.fr', 'S', 'C', 'retrait_gn', null, null, pg_temp.g(1));
select ajouter_courriel(null, 'a@exemple.fr', 'S', 'C', 'stockage', 'espace.html#site');
update courriels set envoye_le = now() where destinataire = 'a@exemple.fr';
update courriels set envoye_le = now() + interval '1 minute' where destinataire = 'a@exemple.fr';
insert into resultats select 'E-mails comptés une fois, par GN', count(*) filter (where gn_id = pg_temp.g(1)) = 3 and sum(nb) = 4, sum(nb)::text from stats_courriels;
insert into resultats select 'E-mails bien-être sans leur type dans les statistiques', count(*) = 0, count(*)::text from stats_courriels where motif = 'bienetre';
-- BG : plus d'accès après avoir quitté le GN
select pg_temp.voit('Un joueur lit son BG validé', 4, format('select sign(count(*))::bigint from bg_fichiers where gn_id = %L and joueur_id = auth.uid() and droit_fichier(''bg'', chemin, ''lire'')', pg_temp.g(1)), 1);
\o
delete from participations where gn_id = pg_temp.g(1) and user_id = pg_temp.u(4);
create temp table bg_quitte on commit drop as select chemin from bg_fichiers where gn_id = pg_temp.g(1) and joueur_id = pg_temp.u(4);
grant select on bg_quitte to authenticated;
\o /dev/null
select pg_temp.voit('Parti du GN : il ne voit plus son BG', 4, format('select count(*) from bg_fichiers where gn_id = %L', pg_temp.g(1)), 0);
select pg_temp.voit('Parti du GN : il ne lit plus le fichier', 4, 'select count(*) from bg_quitte where droit_fichier(''bg'', chemin, ''lire'')', 0);
-- Photo signalée puis retirée par l'ORGA+ : son fichier est à effacer du stockage
\o
create temp table photo_signalee on commit drop as select id, gn_id, cible from signalements_photos where statut = 'nouveau' and type = 'photo' limit 1;
grant select on photo_signalee to authenticated;
select pg_temp.devenir(14, 'aal1');
select traiter_signalement_photo((select id from photo_signalee), 'retiree', null);
select pg_temp.redevenir();
\o /dev/null
insert into resultats select 'Photo retirée : plus sur la page souvenir', count(*) = 0, count(*)::text
  from photo_signalee s join gns g on g.id = s.gn_id, jsonb_array_elements(g.souvenir -> 'photos') p where p ->> 'chemin' = s.cible;
insert into resultats select 'Photo retirée : fichier à effacer du stockage', count(*) = 1, count(*)::text
  from photo_signalee s join fichiers_a_supprimer f on f.bucket = 'documents' and f.chemin = s.cible;
-- Toutes les tables sont protégées
insert into resultats select 'Table protégée (RLS) : ' || tablename, rowsecurity, 'RLS désactivée' from pg_tables where schemaname = 'public';
\o

\pset format unaligned
\pset tuples_only on
select '::error::' || nom || ' : ' || detail from resultats where not ok;
select count(*) filter (where ok) || ' vérifications des droits réussies sur ' || count(*) from resultats;
do $$ begin if exists (select 1 from resultats where not ok) then raise exception 'Vérification des droits : échec'; end if; end $$;
rollback;
