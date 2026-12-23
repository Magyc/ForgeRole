-- =====================================================================
--  Site de TEST seulement : efface les données fictives avant de recréer le jeu de données.
--  Effacé : les comptes en @forgerole-test.invalid, les GN et vitrines du jeu de données (identifiants fixes)
--  et ce qui en dépend (dont les inscriptions de vrais comptes à ces GN).
--  Gardé : tout le reste, donc les vrais comptes, leurs GN, vitrines, demandes et liaisons Discord, les Réglages
--  du site (forge_reglages) et les secrets.
--  Les fichiers des lignes effacées sont notés dans fichiers_a_supprimer par la base, puis effacés de R2.
-- =====================================================================
create temp table vrais_comptes on commit drop as
  select id from auth.users where email not like '%@forgerole-test.invalid';
create temp table gn_effaces on commit drop as
  select id from public.gns where id::text like 'b0000000-0000-4000-8000-%';
-- ce qui doit rester à l'identique, contrôlé à la fin
create temp view a_garder as
  select (select count(*) from auth.users where email not like '%@forgerole-test.invalid') as comptes,
    (select count(*) from public.beta_testeurs) as testeurs,
    (select count(*) from public.gns where id::text not like 'b0000000-0000-4000-8000-%') as gns,
    (select count(*) from public.participations p join vrais_comptes v on v.id = p.user_id
      where p.gn_id::text not like 'b0000000-0000-4000-8000-%') as inscriptions,
    (select count(*) from public.personnages p join vrais_comptes v on v.id = p.joueur_id
      where p.gn_id::text not like 'b0000000-0000-4000-8000-%') as personnages,
    (select count(*) from public.partenaires where id::text not like 'c0000000-0000-4000-8000-%') as vitrines;
create temp table avant on commit drop as select * from a_garder;

-- le bot ne doit plus rien faire pour les anciens GN (le ménage Discord est fait avant par discord.py)
delete from public.discord_file where gn_id is null or gn_id in (select id from gn_effaces);
delete from public.gn_discord where gn_id in (select id from gn_effaces);
delete from public.lettres where gn_id in (select id from gn_effaces)
  or (gn_id is null and (auteur is null or auteur not in (select id from vrais_comptes)));
delete from public.stats_courriels where gn_id in (select id from gn_effaces);
delete from public.gns where id in (select id from gn_effaces);
delete from public.partenaires where id::text like 'c0000000-0000-4000-8000-%';
delete from public.demandes where email like '%@forgerole-test.invalid' or user_id in (select id from auth.users where email like '%@forgerole-test.invalid');
delete from auth.users where email like '%@forgerole-test.invalid';
-- e-mails pas encore partis (les vrais comptes n'ont pas à recevoir les messages des anciennes données)
delete from public.courriels where envoye_le is null and (gn_id in (select id from gn_effaces) or destinataire like '%.invalid');
-- marques des anciens ajouts au jeu de données
delete from public.forge_secrets where cle like 'complement\_%' or cle = 'donnees_test_stats';
-- journaux et files du bot créés par les effacements ci-dessus : inutiles
delete from public.journal where gn_id is null and auteur is null;
delete from public.discord_file where gn_id is null;

do $$
begin
  if (select a from a_garder a) is distinct from (select v from avant v) then
    raise exception 'Remise à zéro annulée : des données de vrais comptes seraient perdues';
  end if;
end $$;
drop view a_garder;
