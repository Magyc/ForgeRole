-- Qui peut lire et modifier quoi : joué sur une base locale contenant les données fictives, puis tout est annulé.
-- Comptes : 1 Camille (ORGA+ de Valmont), 2 Lucas (ORGA, référent bien-être), 4 Inès, 5 Hugo (joueurs), 19 Paul (aucun GN).
\set ON_ERROR_STOP 1
begin;
create temp table resultats (nom text, ok boolean, detail text) on commit drop;
-- Le jeu de données montre tout : chaque module du site a des lignes (les autres tables se remplissent à l'usage)
do $$
declare
  t text;
  pleine boolean;
begin
  foreach t in array array['abonnements', 'annonces', 'archetypes', 'bg_fichiers', 'chartes', 'competences', 'demande_messages', 'demandes_notes', 'documents',
    'documents_recus', 'dotations', 'dotations_remises', 'droits_image', 'equipe', 'faq', 'fiches_pnj', 'formulaire_reponses', 'gn_partenaires', 'groupe_membres',
    'invitations_gn', 'journal', 'liens_persos', 'logistique', 'logistique_reglages', 'mj_fichiers', 'paiements', 'personnages', 'referents', 'referents_bienetre',
    'relances', 'relances_inactivite', 'retours', 'secrets_mj', 'signalement_messages', 'signalements_photos', 'stats_courriels', 'tablee_membres', 'taches_faites',
    'vitrine_brouillons', 'vitrine_gerants'] loop
    execute format('select exists (select 1 from %I)', t) into pleine;
    insert into resultats values ('Jeu de données : ' || t, pleine, 'table vide');
  end loop;
end $$;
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
-- Fichiers : un chemin reste dans le dossier de son GN ou de son compte
select pg_temp.refuse('Document : fichier d''un autre GN', 1, format('insert into documents (gn_id, titre, nom, chemin) values (%L, %L, %L, %L)', pg_temp.g(1), 'X', 'x.pdf', pg_temp.g(2) || '/x.pdf'));
select pg_temp.refuse('Document ciblé : fichier hors du dossier des groupes', 1, format('insert into documents (gn_id, titre, nom, chemin, cible_groupes) select %1$L, %2$L, %3$L, %4$L, array[id] from groupes where gn_id = %1$L limit 1', pg_temp.g(1), 'X', 'x.pdf', pg_temp.g(1) || '/envois/x.pdf'));
select pg_temp.accepte('Document : fichier de son GN', 1, format('insert into documents (gn_id, titre, nom, chemin) values (%L, %L, %L, %L)', pg_temp.g(1), 'X', 'x.pdf', pg_temp.g(1) || '/x.pdf'));
select pg_temp.refuse('Document interne : fichier d''un autre GN', 1, format('insert into mj_fichiers (gn_id, categorie, titre, nom, chemin) values (%L, %L, %L, %L, %L)', pg_temp.g(1), 'Autre', 'X', 'x.pdf', pg_temp.g(2) || '/autre/x.pdf'));
select pg_temp.refuse('Équipe : photo d''un autre GN', 1, format('update equipe set photo_chemin = %L where gn_id = %L', pg_temp.g(2) || '/equipe/x.jpg', pg_temp.g(1)));
select pg_temp.refuse('GN : logo d''un autre GN', 1, format('update gns set logo_chemin = %L where id = %L', pg_temp.g(2) || '/apparence/x.png', pg_temp.g(1)));
select pg_temp.refuse('GN : photo souvenir d''un autre GN', 1, format('update gns set souvenir = %L where id = %L', '{"photos": [{"chemin": "' || pg_temp.g(2) || '/souvenir/x.jpg"}]}', pg_temp.g(1)));
select pg_temp.accepte('GN : son propre logo', 1, format('update gns set logo_chemin = %L where id = %L', pg_temp.g(1) || '/apparence/x.png', pg_temp.g(1)));
select pg_temp.refuse('Profil : photo d''un autre compte', 4, format('update profiles set photo_chemin = %L where id = auth.uid()', pg_temp.u(5) || '/x.jpg'));
select pg_temp.accepte('Profil : sa propre photo', 4, 'update profiles set photo_chemin = auth.uid() || ''/x.jpg'' where id = auth.uid()');
-- Dates et suivi tenus par la base
select pg_temp.voit('L''ordre d''arrivée ne se change pas', 9, 'update participations set created_at = now() - interval ''10 years'' where user_id = auth.uid() returning (created_at < now() - interval ''9 years'')::int::bigint', 0);
select pg_temp.voit('Une réponse porte la date du jour', 5, format('insert into demande_messages (demande_id, auteur, de_la_forge, texte, created_at) select id, auth.uid(), false, %L, now() - interval ''5 days'' from demandes where user_id = auth.uid() limit 1 returning (created_at < now() - interval ''1 day'')::int::bigint', 'X'), 0);
select pg_temp.voit('L''événement Discord d''un GN n''est tenu que par le bot', 1, format('update gns set discord_evenement_id = %L where id = %L returning (discord_evenement_id is not distinct from %L)::int::bigint', '123', pg_temp.g(1), '123'), 0);
select pg_temp.voit('Une question garde l''adresse de son auteur', 1, format('update demandes set email = %L, statut = %L where gn_id = %L returning (email = %L)::int::bigint', 'x@exemple.fr', 'traitee', pg_temp.g(1), 'x@exemple.fr'), 0);
select pg_temp.accepte('Un ORGA+ change le statut d''une question', 1, format('update demandes set statut = %L where gn_id = %L', 'traitee', pg_temp.g(1)));
select pg_temp.accepte('Un ORGA+ écrit une note interne', 1, format('insert into demandes_notes (demande_id, notes) select id, %L from demandes where gn_id = %L limit 1 on conflict (demande_id) do update set notes = excluded.notes', 'Note', pg_temp.g(1)));
\o
insert into demandes_notes (demande_id, notes) select id, 'Note' from demandes where user_id = pg_temp.u(5) on conflict (demande_id) do nothing;
\o /dev/null
select pg_temp.voit('L''auteur d''une demande ne lit pas les notes internes', 5, 'select count(*) from demandes_notes', 0);
select pg_temp.voit('L''ORGA+ les lit', 1, 'select sign(count(*))::bigint from demandes_notes', 1);
select pg_temp.refuse('L''ORGA+ d''un autre GN n''en écrit pas', 14, format('insert into demandes_notes (demande_id, notes) select %L, %L', (select id from demandes where user_id = pg_temp.u(5) and gn_id = pg_temp.g(1) limit 1), 'X'));
-- Retiré par l'orga : l'invitation personnelle déjà utilisée ne sert plus
\o
create temp table invitation_essai on commit drop as select gen_random_uuid() as jeton;
insert into invitations_gn (gn_id, email, role, valider, jeton, utilisee_par, utilisee_le) select pg_temp.g(1), 'nathan.richard@forgerole-test.invalid', 'joueur', true, jeton, pg_temp.u(6), now() from invitation_essai;
create temp table avant_retrait on commit drop as select * from participations where gn_id = pg_temp.g(1) and user_id = pg_temp.u(6);
select pg_temp.devenir(1, 'aal1');
select retirer_du_gn(pg_temp.g(1), pg_temp.u(6), 'Essai');
select pg_temp.redevenir();
\o /dev/null
insert into resultats select 'Retiré du GN : son invitation est effacée', count(*) = 0, count(*)::text from invitations_gn where gn_id = pg_temp.g(1) and utilisee_par = pg_temp.u(6);
insert into participations select * from avant_retrait;
-- PAF solidaire : toujours validée par un orga ; prix fixe de 65 €, deux places ; discrétion de la demande
\o
update gns set modules = modules || '{"solidaire": true, "paiements": true}', solidaire_prix = 65, solidaire_places = 2 where id = pg_temp.g(1);
delete from paiements where gn_id = pg_temp.g(1);
create function pg_temp.essai(n int, requete text) returns text language plpgsql as $$
declare r text;
begin
  perform pg_temp.devenir(n, 'aal1');
  begin
    execute requete into r;
  exception when others then r := 'refus';
  end;
  perform pg_temp.redevenir();
  return r;
end $$;
create function pg_temp.demande(n int) returns text language sql as $$ select pg_temp.essai(n, format('select demander_solidaire(%L)', pg_temp.g(1))) $$;
create function pg_temp.etat(n int) returns text language sql as $$
  select concat_ws(' ', coalesce(solidaire_statut, '-'), solidaire_prix::int, 'du', montant_du::int) from paiements where user_id = pg_temp.u(n) and gn_id = pg_temp.g(1) $$;
create function pg_temp.egal(nom text, r text, attendu text) returns void language sql as $$
  insert into resultats values ('PAF solidaire : ' || nom, r is not distinct from attendu, format('%s au lieu de %s', r, attendu)) $$;
select pg_temp.egal('même au prix fixe, rien sans l''orga', pg_temp.demande(5) || ' / ' || pg_temp.etat(5), 'demande / demande du');
select pg_temp.egal('deuxième demande', pg_temp.demande(6), 'demande');
select pg_temp.egal('pas de demande sans être inscrit', pg_temp.demande(19), 'refus');
select pg_temp.demande(7);
\o /dev/null
select pg_temp.voit('PAF solidaire : un joueur ne voit que sa ligne', 5, 'select count(*) from paiements', 1);
select pg_temp.voit('PAF solidaire : un ORGA sans les paiements ne voit rien', 2, format('select (select count(*) from paiements where gn_id = %1$L) + (select count(*) from paiements_gn(%1$L))', pg_temp.g(1)), 0);
select pg_temp.voit('PAF solidaire : un ORGA chargé des paiements voit les demandes', 3, format('select count(*) from paiements_gn(%L) where solidaire_statut = %L', pg_temp.g(1), 'demande'), 3);
select pg_temp.refuse('PAF solidaire : un joueur ne fixe pas son tarif', 6, format('select proposer_solidaire(%L, auth.uid(), 10)', pg_temp.g(1)));
select pg_temp.refuse('PAF solidaire : un joueur n''accepte rien avant la proposition', 6, format('select repondre_solidaire(%L, true)', pg_temp.g(1)));
select pg_temp.refuse('PAF solidaire : un ORGA sans les paiements ne propose rien', 2, format('select proposer_solidaire(%L, %L, 10)', pg_temp.g(1), pg_temp.u(6)));
select pg_temp.refuse('PAF solidaire : l''état ne se change pas en écrivant dans la table', 1, format('update paiements set solidaire_statut = %L where user_id = %L and gn_id = %L', 'accepte', pg_temp.u(6), pg_temp.g(1)));
select pg_temp.accepte('Le suivi des paiements reste modifiable', 3, format('update paiements set montant_paye = 20 where user_id = %L and gn_id = %L', pg_temp.u(5), pg_temp.g(1)));
select pg_temp.voit('PAF solidaire : un visiteur voit les places restantes', null, format('select solidaire_restantes(%L)', pg_temp.g(1)), 2);
\o
select pg_temp.essai(3, format('select proposer_solidaire(%L, %L, 65)', pg_temp.g(1), pg_temp.u(5)));
select pg_temp.egal('validée au prix fixe', pg_temp.etat(5), 'accepte 65 du 65');
select pg_temp.essai(3, format('select proposer_solidaire(%L, %L, 50)', pg_temp.g(1), pg_temp.u(6)));
select pg_temp.egal('tarif proposé, le prix normal reste dû en attendant', pg_temp.etat(6), 'propose 50 du');
select pg_temp.egal('plus de place, plus de nouvelle demande', pg_temp.demande(8), 'refus');
select pg_temp.essai(6, format('select repondre_solidaire(%L, true)', pg_temp.g(1)));
select pg_temp.egal('tarif accepté', pg_temp.etat(6), 'accepte 50 du 50');
select pg_temp.essai(6, format('select repondre_solidaire(%L, false)', pg_temp.g(1)));
select pg_temp.egal('renoncer revient au prix normal', pg_temp.etat(6), '- du');
select pg_temp.essai(3, format('select proposer_solidaire(%L, %L, null)', pg_temp.g(1), pg_temp.u(7)));
select pg_temp.egal('demande refusée, pas de nouvelle demande', pg_temp.etat(7) || ' / ' || pg_temp.demande(7), 'refuse du / refus');
select pg_temp.essai(3, format('select proposer_solidaire(%L, %L, 40)', pg_temp.g(1), pg_temp.u(7)));
select pg_temp.essai(3, format('update paiements set montant_paye = 40 where user_id = %L and gn_id = %L returning 1', pg_temp.u(7), pg_temp.g(1)));
select pg_temp.egal('payer après une proposition, c''est l''accepter', pg_temp.etat(7), 'accepte 40 du 40');
update gns set date_debut = current_date - 130, date_fin = current_date - 128 where id = pg_temp.g(1);
select nettoyage_solidaire();
select pg_temp.egal('demandes oubliées 3 mois après, montants gardés',
  (select count(solidaire_statut) || ' ' || sum(montant_paye)::int from paiements where gn_id = pg_temp.g(1)), '0 40');
update gns set date_debut = current_date + 60, date_fin = current_date + 62 where id = pg_temp.g(1);
\o /dev/null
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
-- Formulaires : Camille en ouvre un pour les joueurs de Valmont, un pour la Loge (groupe secret : 7 Chloé, pas 4 Inès), un anonyme
\o
update gns set modules = modules || '{"formulaires": true}' where id = pg_temp.g(1);
create function pg_temp.f(n int) returns uuid language sql as $$ select ('f0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
insert into formulaires (id, gn_id, titre, questions, cible_groupes, pour, anonyme, echeance)
  select pg_temp.f(n), pg_temp.g(1), 'Essai ' || n,
    '[{"id": "a", "type": "choix", "libelle": "Q1", "options": ["Oui", "Non"], "obligatoire": true}, {"id": "b", "type": "multiple", "libelle": "Q2", "options": ["X", "Y"], "autre": true}]',
    case when n = 2 then (select array_agg(id) from groupes where gn_id = pg_temp.g(1) and secret) end, case when n = 2 then 'tous' else 'joueurs' end, n = 3, case when n = 4 then current_date - 3 end
  from generate_series(1, 5) n;
update formulaires set statut = 'ouvert' where id in (pg_temp.f(1), pg_temp.f(2), pg_temp.f(3), pg_temp.f(4));
\o /dev/null
create function pg_temp.rep(n int, r text) returns text language sql as $$ select format('select 1 from (select repondre_formulaire(%L, %L)) x', pg_temp.f(n), r) $$;
select pg_temp.voit('Formulaires : un joueur voit ceux qui le concernent, pas les brouillons', 4, $$select count(*) from formulaires where titre like 'Essai%'$$, 3);
select pg_temp.voit('Formulaires : un membre du groupe visé voit aussi le sien', 7, $$select count(*) from formulaires where titre like 'Essai%'$$, 4);
select pg_temp.voit('Formulaires : un ORGA sans cette responsabilité n''en voit aucun', 2, 'select count(*) from formulaires', 0);
select pg_temp.voit('Formulaires : un inconnu n''en voit aucun', 19, 'select count(*) from formulaires', 0);
select pg_temp.refuse('Formulaires : un joueur n''en crée pas', 4, format('insert into formulaires (gn_id, titre) values (%L, %L)', pg_temp.g(1), 'X'));
select pg_temp.accepte('Formulaires : un joueur répond', 4, pg_temp.rep(1, '{"a": "Oui", "b": ["X", "Autre chose"]}'));
select pg_temp.refuse('Formulaires : question obligatoire', 4, pg_temp.rep(1, '{"b": ["X"]}'));
select pg_temp.refuse('Formulaires : choix inventé', 4, pg_temp.rep(1, '{"a": "Peut-être"}'));
select pg_temp.refuse('Formulaires : pas de réponse à celui d''un groupe secret', 4, pg_temp.rep(2, '{"a": "Oui"}'));
select pg_temp.refuse('Formulaires : pas de réponse après la date limite', 4, pg_temp.rep(4, '{"a": "Oui"}'));
select pg_temp.refuse('Formulaires : pas de réponse à un brouillon', 4, pg_temp.rep(5, '{"a": "Oui"}'));
select pg_temp.refuse('Formulaires : pas d''écriture directe', 4, format('insert into formulaire_reponses (formulaire_id, gn_id, user_id) values (%L, %L, auth.uid())', pg_temp.f(1), pg_temp.g(1)));
\o
insert into formulaire_reponses (formulaire_id, gn_id, user_id, reponses)
  select f, pg_temp.g(1), u, '{"a": "Oui"}' from unnest(array[pg_temp.f(1), pg_temp.f(3)]) f, unnest(array[pg_temp.u(4), pg_temp.u(5)]) u;
\o /dev/null
select pg_temp.voit('Formulaires : un joueur ne lit que ses réponses', 4, 'select count(*) from formulaire_reponses', 2);
select pg_temp.voit('Formulaires : l''ORGA+ lit les réponses, avec les noms', 1, format('select count(user_id) from reponses_formulaire(%L)', pg_temp.f(1)), 2);
select pg_temp.voit('Formulaires : l''ORGA+ ne contourne pas l''anonymat par la table', 1, 'select count(*) from formulaire_reponses', 0);
select pg_temp.voit('Formulaires : anonyme, rien avant 3 réponses', 1, format('select count(*) from reponses_formulaire(%L)', pg_temp.f(3)), 0);
select pg_temp.voit('Formulaires : anonyme, pas de liste de qui a répondu', 1, format('select count(*) from suivi_formulaire(%L)', pg_temp.f(3)), 0);
select pg_temp.voit('Formulaires : anonyme, le nombre reste connu', 1, format('select reponses from compteurs_formulaires(%L) where id = %L', pg_temp.g(1), pg_temp.f(3)), 2);
\o
insert into formulaire_reponses (formulaire_id, gn_id, user_id, reponses) values (pg_temp.f(3), pg_temp.g(1), pg_temp.u(7), '{"a": "Non"}');
\o /dev/null
select pg_temp.voit('Formulaires : anonyme, 3 réponses sans nom', 1, format('select count(*) filter (where user_id is null and nom is null and maj_le is null) from reponses_formulaire(%L)', pg_temp.f(3)), 3);
select pg_temp.refuse('Formulaires : l''anonymat promis ne se lève pas', 1, format('update formulaires set anonyme = false where id = %L', pg_temp.f(3)));
select pg_temp.refuse('Formulaires : un joueur ne lit pas les réponses des autres', 4, format('select * from reponses_formulaire(%L)', pg_temp.f(1)));
select pg_temp.voit('Formulaires : un joueur ne voit pas qui a répondu', 4, format('select count(*) from suivi_formulaire(%L)', pg_temp.f(1)), 0);
select pg_temp.accepte('Formulaires : l''ORGA+ publie un brouillon et prévient', 1, format('select publier_formulaire(%L, true)', pg_temp.f(5)));
select pg_temp.refuse('Formulaires : l''ORGA+ d''un autre GN ne publie pas', 14, format('select publier_formulaire(%L, true)', pg_temp.f(5)));
select pg_temp.accepte('Formulaires : l''ORGA+ relance', 1, format('select relancer_formulaire(%L)', pg_temp.f(1)));
\o
update participations set droits = droits || '{"formulaires": true}' where gn_id = pg_temp.g(1) and user_id = pg_temp.u(2);
\o /dev/null
select pg_temp.voit('Formulaires : un ORGA chargé des formulaires lit les réponses', 2, format('select count(*) from reponses_formulaire(%L)', pg_temp.f(1)), 2);
-- Validation simple ou double (réglage du GN), essayée sur la fiche et un BG d'Hugo (5), par Camille (1, ORGA+)
\o
update personnages set statut = 'soumis', valide_referent_le = null, valide_referent_par = null, valide_mjplus_le = null, valide_mjplus_par = null
  where gn_id = pg_temp.g(1) and joueur_id = pg_temp.u(5);
delete from referents where gn_id = pg_temp.g(1) and joueur_id = pg_temp.u(5);
create function pg_temp.valide(colonne text, quand timestamptz) returns text language sql as $$
  select format('update personnages set %I = %L where gn_id = %L and joueur_id = %L returning (statut = %L)::int + (valide_referent_le is not null)::int + (valide_mjplus_le is not null)::int',
    colonne, quand, pg_temp.g(1), pg_temp.u(5), 'valide') $$;
\o /dev/null
select pg_temp.voit('Validation double : l''ORGA+ seul ne suffit pas', 1, pg_temp.valide('valide_mjplus_le', now()), 1);
select pg_temp.refuse('Validation simple : un joueur ne change pas le réglage', 5, format('update gns set validation_simple = true where id = %L', pg_temp.g(1)));
\o
update personnages set valide_mjplus_le = null where gn_id = pg_temp.g(1) and joueur_id = pg_temp.u(5);
update gns set validation_simple = true where id = pg_temp.g(1);
\o /dev/null
select pg_temp.voit('Validation simple : un joueur ne valide pas sa fiche', 5, pg_temp.valide('valide_mjplus_le', now()), 0);
select pg_temp.refuse('Validation simple : un ORGA qui n''est pas son référent ne valide pas', 2, pg_temp.valide('valide_referent_le', now()));
select pg_temp.voit('Validation simple : l''ORGA+ suffit, la fiche est validée', 1, pg_temp.valide('valide_mjplus_le', now()), 3);
select pg_temp.voit('Validation simple : retirer une validation retire tout', 1, pg_temp.valide('valide_referent_le', null), 0);
\o
insert into bg_fichiers (id, gn_id, joueur_id, nom, chemin) values ('d0000000-0000-4000-8000-000000000998', pg_temp.g(1), pg_temp.u(5), 'essai.pdf', pg_temp.g(1) || '/essai-simple.pdf');
\o /dev/null
select pg_temp.voit('Validation simple : un BG validé une fois l''est pour tous', 1, 'update bg_fichiers set valide_mjplus_le = now() where id = ''d0000000-0000-4000-8000-000000000998'' returning (valide_referent_le is not null)::int', 1);
select pg_temp.voit('Validation simple : le joueur voit ce BG', 5, 'select count(*) from bg_fichiers where id = ''d0000000-0000-4000-8000-000000000998''', 1);
\o
update gns set validation_simple = false where id = pg_temp.g(1);
\o /dev/null
-- BG : plus d'accès après avoir quitté le GN
select pg_temp.voit('Un joueur lit son BG validé', 4, format('select sign(count(*))::bigint from bg_fichiers where gn_id = %L and joueur_id = auth.uid() and droit_fichier(''bg'', chemin, ''lire'')', pg_temp.g(1)), 1);
\o
delete from participations where gn_id = pg_temp.g(1) and user_id = pg_temp.u(4);
create temp table bg_quitte on commit drop as select chemin from bg_fichiers where gn_id = pg_temp.g(1) and joueur_id = pg_temp.u(4);
grant select on bg_quitte to authenticated;
\o /dev/null
insert into resultats select 'Parti du GN : ses réponses aux formulaires sont effacées', count(*) = 0, count(*)::text from formulaire_reponses where user_id = pg_temp.u(4);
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
-- 3 mois après la fin d'un GN (La Nuit des Automates, 14 Raphaël en est l'ORGA+), il n'ouvre plus les coordonnées de ses inscrits
select pg_temp.voit('GN fini depuis 3 mois : ses orgas ne voient plus les coordonnées', 14, format('select count(*) from coordonnees where id = %L', pg_temp.u(35)), 0);
select pg_temp.voit('GN fini depuis 3 mois : ses orgas gardent les noms', 14, format('select count(*) from profiles where id = %L', pg_temp.u(35)), 1);
select pg_temp.voit('Un autre GN à venir ouvre les coordonnées', 14, format('select count(*) from coordonnees where id = %L', pg_temp.u(33)), 1);
select pg_temp.voit('GN fini depuis 3 mois : paiements sans e-mail', 14, format('select count(email) from paiements_gn(%L)', pg_temp.g(4)), 0);
select pg_temp.voit('GN fini depuis 3 mois : logistique sans régime ni téléphone', 14, format('select count(regime) + count(telephone) from logistique_gn(%L)', pg_temp.g(4)), 0);
select pg_temp.voit('GN à venir : logistique avec téléphones', 1, format('select (count(telephone) > 0)::int from logistique_gn(%L)', pg_temp.g(1)), 1);
select pg_temp.voit('GN fini depuis 3 mois : chacun garde ses propres coordonnées', 35, 'select count(*) from coordonnees', 1);
select pg_temp.refuse('GN fini depuis 3 mois : l''ORGA+ ne change plus les dates', 14, format('update gns set date_fin = current_date where id = %L', pg_temp.g(4)));
select pg_temp.refuse('GN fini depuis 3 mois : l''ORGA+ n''efface pas les dates', 14, format('update gns set date_debut = null, date_fin = null where id = %L', pg_temp.g(4)));
select pg_temp.accepte('GN fini depuis 3 mois : l''ORGA+ modifie le reste', 14, format('update gns set sous_titre = ''x'' where id = %L', pg_temp.g(4)));
select pg_temp.accepte('GN à venir : l''ORGA+ change les dates', 1, format('update gns set date_fin = date_fin + 1 where id = %L', pg_temp.g(1)));
-- Lectures groupées : mes_gns et profils_visibles répondent comme les fonctions ligne par ligne, pour chaque compte fictif
do $$
declare
  u int;
  ecarts int := 0;
begin
  for u in 1..37 loop
    perform pg_temp.devenir(u, 'aal1');
    select ecarts + count(*) into ecarts from gns g where
      (g.id = any(mes_gns('membre'))) is distinct from is_membre(g.id) or (g.id = any(mes_gns('staff'))) is distinct from is_staff(g.id)
      or (g.id = any(mes_gns('mjplus'))) is distinct from is_mjplus(g.id) or (g.id = any(mes_gns('inscriptions'))) is distinct from a_droit(g.id, 'inscriptions')
      or (g.id = any(mes_gns('paiements'))) is distinct from a_droit(g.id, 'paiements');
    perform pg_temp.redevenir();
    perform set_config('request.jwt.claims', json_build_object('sub', pg_temp.u(u), 'role', 'authenticated', 'aal', 'aal1')::text, true);
    select ecarts + count(*) into ecarts from profiles p where p.id <> pg_temp.u(u) and (
      (p.id in (select profils_visibles(false))) is distinct from voit_profil(p.id) or (p.id in (select profils_visibles(true))) is distinct from voit_coordonnees(p.id));
  end loop;
  insert into resultats values ('Lectures groupées : mêmes droits que ligne par ligne', ecarts = 0, ecarts || ' écart(s)');
end $$;
insert into resultats select 'Fonctions de trigger : pas appelables depuis le site', count(*) = 0, string_agg(p.proname, ', ')
  from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prorettype = 'trigger'::regtype and has_function_privilege('anon', p.oid, 'execute');
-- Toutes les tables sont protégées
insert into resultats select 'Table protégée (RLS) : ' || tablename, rowsecurity, 'RLS désactivée' from pg_tables where schemaname = 'public';
\o

\pset format unaligned
\pset tuples_only on
select '::error::' || nom || ' : ' || detail from resultats where not ok;
select count(*) filter (where ok) || ' vérifications des droits réussies sur ' || count(*) from resultats;
do $$ begin if exists (select 1 from resultats where not ok) then raise exception 'Vérification des droits : échec'; end if; end $$;
rollback;
