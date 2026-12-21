-- Pour discord.py : ce que le ménage Discord doit garder (installation du serveur) et les salons/rôles des GN fictifs
select json_build_object(
  'garder', coalesce((select json_agg(e.value) from public.forge_reglages r, jsonb_each_text(coalesce(r.discord_bot -> 'messages', '{}')) e), '[]'),
  'salons', coalesce((select json_agg(distinct e.value) from public.gn_discord d, jsonb_each_text(d.salons_groupes) e), '[]'),
  -- rôles des groupes seulement : Orga / Joueur / PNJ peuvent être des rôles du serveur réutilisés par le bot
  'roles', coalesce((select json_agg(distinct e.value) from public.gn_discord d, jsonb_each_text(coalesce(d.roles -> 'groupes', '{}')) e), '[]'));
