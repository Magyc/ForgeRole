-- Inventaire de la base de TEST (aucune donnée personnelle : des nombres et des noms fictifs seulement)
select 'comptes fictifs' as quoi, count(*) from auth.users where email like '%@forgerole-test.invalid'
union all select 'autres comptes', count(*) from auth.users where email not like '%@forgerole-test.invalid'
union all select 'admins', count(*) from public.profiles where super_admin
union all select 'gns', count(*) from public.gns
union all select 'partenaires', count(*) from public.partenaires
union all select 'demandes', count(*) from public.demandes
union all select 'abonnements', count(*) from public.abonnements
union all select 'stockage_objets', count(*) from public.stockage_objets
union all select 'fichiers_a_supprimer', count(*) from public.fichiers_a_supprimer
union all select 'lettres', count(*) from public.lettres
union all select 'courriels', count(*) from public.courriels
union all select 'discord_comptes', count(*) from public.discord_comptes
union all select 'discord_file', count(*) from public.discord_file;
select case when g.id::text like 'b0000000-0000-4000-8000-%' then g.slug else '(GN d''un vrai compte)' end as slug, g.statut, (select count(*) from public.participations p where p.gn_id = g.id) as inscrits,
       (select count(*) from public.participations p join auth.users u on u.id = p.user_id where p.gn_id = g.id and u.email not like '%@forgerole-test.invalid') as vrais,
       d.guild_id is not null as discord_relie, d.evenement_id is not null as evenement
from public.gns g left join public.gn_discord d on d.gn_id = g.id order by g.created_at;
select case when p.id::text like 'c0000000-0000-4000-8000-%' then p.nom else '(vitrine d''un vrai compte)' end as nom, p.genre, (select count(*) from public.vitrine_gerants v join auth.users u on u.id = v.user_id where v.vitrine_id = p.id and u.email not like '%@forgerole-test.invalid') as gerants_vrais from public.partenaires p;
select split_part(cle, '/', 1) as espace, count(*), sum(octets) from public.stockage_objets group by 1;
select (select count(*) from public.stockage_objets s where s.auteur in (select id from auth.users where email like '%@forgerole-test.invalid')) as objets_fictifs;
select jsonb_object_keys(discord_bot) as cle_bot from public.forge_reglages;
select jsonb_object_keys(discord_bot -> 'salons') as salon from public.forge_reglages;
select discord_bot -> 'messages' as messages_gardes from public.forge_reglages;
select discord_bot ->> 'guild_nom' as serveur, dons_actifs, abonnements_actifs from public.forge_reglages;
