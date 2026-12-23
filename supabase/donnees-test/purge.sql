-- =====================================================================
--  Site de TEST seulement : efface les données fictives avant de recréer le jeu de données.
--  Gardé : les vrais comptes (dont l'admin ForgeRôle), leurs liaisons Discord, les GN où un vrai compte est inscrit,
--  les vitrines qu'il gère, ses demandes, les Réglages du site (forge_reglages, y compris la configuration du serveur
--  Discord) et les secrets.
--  Effacé : les comptes en @forgerole-test.invalid, les GN et vitrines du jeu de données (identifiants fixes) et ceux
--  qui n'ont plus aucun vrai compte, les autres demandes, les lettres de ForgeRôle et les files d'envoi.
--  Les fichiers des lignes effacées sont notés dans fichiers_a_supprimer par la base, puis effacés de R2.
-- =====================================================================
create temp table vrais_comptes on commit drop as
  select id from auth.users where email not like '%@forgerole-test.invalid';
create temp table gn_effaces on commit drop as
  select g.id from public.gns g where g.id::text like 'b0000000-0000-4000-8000-%'
    or not exists (select 1 from public.participations p join vrais_comptes v on v.id = p.user_id where p.gn_id = g.id);
-- le bot ne doit plus rien faire pour les anciens GN (le ménage Discord est fait avant par discord.py)
delete from public.discord_file;
delete from public.gn_discord where gn_id in (select id from gn_effaces);
delete from public.lettres where gn_id is null or gn_id in (select id from gn_effaces);
delete from public.journal where gn_id is null or gn_id in (select id from gn_effaces);
delete from public.stats_courriels where gn_id in (select id from gn_effaces);
delete from public.gns where id in (select id from gn_effaces);
delete from public.partenaires p where p.id::text like 'c0000000-0000-4000-8000-%'
  or not exists (select 1 from public.vitrine_gerants g join vrais_comptes v on v.id = g.user_id where g.vitrine_id = p.id);
delete from public.demandes where user_id is null or user_id not in (select id from vrais_comptes);
delete from auth.users where id not in (select id from vrais_comptes);
delete from public.relances_inactivite;
-- e-mails pas encore partis (les vrais comptes n'ont pas à recevoir les messages des anciennes données)
delete from public.courriels where envoye_le is null;
-- marques des anciens ajouts au jeu de données
delete from public.forge_secrets where cle like 'complement\_%' or cle = 'donnees_test_stats';
-- journaux et files du bot créés par les effacements ci-dessus : inutiles
delete from public.journal where gn_id is null;
delete from public.discord_file;
