-- Pour discord.py : ce que le ménage Discord doit garder (installation du serveur, GN et vitrines des vrais comptes)
-- et les salons/rôles des GN fictifs (identifiants fixes b0000000-…)
with garde as (select id, slug, discord_evenement_id from public.gns where id::text not like 'b0000000-0000-4000-8000-%')
select json_build_object(
  'garder', coalesce((select json_agg(e.value) from public.forge_reglages r, jsonb_each_text(coalesce(r.discord_bot -> 'messages', '{}')) e), '[]'),
  'evenements', coalesce((select json_agg(e) from (select discord_evenement_id as e from garde union select d.evenement_id from public.gn_discord d join garde on garde.id = d.gn_id) t
                          where e is not null), '[]'),
  -- publications qui renvoient vers un GN ou une vitrine gardés
  'liens', coalesce((select json_agg(l) from (select 'g=' || slug as l from garde
                     union select 'v=' || slug from public.partenaires where id::text not like 'c0000000-0000-4000-8000-%') t), '[]'),
  -- serveurs reliés à un GN gardé (autres que celui de ForgeRôle) : on n'y touche pas
  'serveurs', coalesce((select json_agg(distinct d.guild_id) from public.gn_discord d join garde on garde.id = d.gn_id
                        where d.guild_id is not null and d.guild_id is distinct from (select discord_bot ->> 'guild' from public.forge_reglages where id = 1)), '[]'),
  'salons', coalesce((select json_agg(distinct e.value) from public.gn_discord d, jsonb_each_text(d.salons_groupes) e
                      where d.gn_id not in (select id from garde)), '[]'),
  -- rôles des groupes seulement : Orga / Joueur / PNJ peuvent être des rôles du serveur réutilisés par le bot
  'roles', coalesce((select json_agg(distinct e.value) from public.gn_discord d, jsonb_each_text(coalesce(d.roles -> 'groupes', '{}')) e
                     where d.gn_id not in (select id from garde)), '[]'));
