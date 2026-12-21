-- =====================================================================
--  Site de TEST seulement : efface toutes les données fictives avant de recréer le jeu de données.
--  Gardé : les vrais comptes (dont l'admin ForgeRôle), leurs liaisons Discord, les Réglages du site
--  (forge_reglages, y compris la configuration du serveur Discord) et les secrets.
--  Effacé : tous les GN (et tout ce qui en dépend), les comptes en @forgerole-test.invalid,
--  toutes les vitrines (partenaires, associations, abonnements), demandes, lettres, journaux et files d'envoi.
--  Les fichiers des lignes effacées sont notés dans fichiers_a_supprimer par la base, puis effacés de R2.
-- =====================================================================
-- le bot ne doit plus rien faire pour les anciens GN (le ménage Discord est fait avant par discord.py)
delete from public.discord_file;
delete from public.gn_discord;
delete from public.gns;
delete from auth.users where email like '%@forgerole-test.invalid';
delete from public.partenaires;
delete from public.demandes;
delete from public.lettres;
delete from public.relances_inactivite;
delete from public.journal;
-- e-mails pas encore partis (les vrais comptes n'ont pas à recevoir les messages des anciennes données)
delete from public.courriels where envoye_le is null;
-- files du bot créées par les effacements ci-dessus : inutiles
delete from public.discord_file;
