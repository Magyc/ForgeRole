-- =====================================================================
--  Données fictives pour la VERSION DE TEST (test.forgerole.fr) uniquement.
--  Lancé par .github/workflows/supabase.yml, seulement sur la branche test (base de test).
--  Version du jeu de données ci-dessous : tant que la base a déjà cette version, rien n'est refait
--  (les essais de Ferdi sont gardés). Pour tout remettre à zéro : augmenter la version.
--  À chaque nouvelle version, le workflow efface d'abord les publications du bot sur les serveurs
--  Discord de test (donnees-test/discord.py), dépose les images (donnees-test/images.tsv) sur R2
--  sous test/, puis ce script efface l'ancien jeu (purge.sql) et installe le nouveau (jeu.sql).
--  Pendant la bêta (des testeurs inscrits), le workflow refuse la remise à zéro.
--  Comptes : adresses en @forgerole-test.invalid (aucun e-mail envoyé), sans mot de passe connu.
-- =====================================================================
\set version '2'
select coalesce((select valeur from public.forge_secrets where cle = 'donnees_test_version'), '') = :'version' as a_jour \gset
\if :a_jour
  \echo 'Données de test déjà installées (version ' :version ') : rien à faire.'
\else
  \echo 'Installation des données de test, version ' :version
  \ir donnees-test/purge.sql
  \ir donnees-test/jeu.sql
  \echo 'Données de test installées.'
\endif
-- E-mails fictifs pour la page Statistiques (les adresses en .invalid ne reçoivent rien, donc rien n'est compté) :
-- ajoutés une seule fois, sur les cinq derniers mois.
insert into public.stats_courriels (jour, gn_id, motif, nb)
select current_date - j, g.id, m.motif, 1 + (abs(hashtext(g.slug || m.motif || j)) % m.nb)
from public.gns g
cross join (values ('inscription_validee', 4), ('lettre', 30), ('relance', 12), ('rappel_tache', 9), ('equipe_demande', 3)) m(motif, nb)
cross join generate_series(3, 150, 9) j
where g.slug in ('ombres-de-valmont', 'le-bal-des-lucioles', 'la-nuit-des-automates') and abs(hashtext(g.slug || j || m.motif)) % 3 > 0
  and not exists (select 1 from public.forge_secrets where cle = 'donnees_test_stats')
on conflict do nothing;
insert into public.forge_secrets (cle, valeur) values ('donnees_test_stats', '1') on conflict (cle) do nothing;
-- Formulaires d'exemple sur Les Ombres de Valmont : ajoutés une seule fois, sans e-mail. Inès n'a pas répondu, pour pouvoir essayer.
do $$
declare
  g uuid := (select id from public.gns where slug = 'ombres-de-valmont');
  f uuid := 'f0f0f0f0-0000-4000-8000-000000000001';
begin
  if g is null or exists (select 1 from public.forge_secrets where cle = 'donnees_test_formulaires') then return; end if;
  update public.gns set modules = coalesce(modules, '{}'::jsonb) || '{"formulaires": true}' where id = g;
  insert into public.formulaires (id, gn_id, titre, intro, pour, echeance, statut, questions) values
    (f, g, 'Vos envies de jeu', 'Pour écrire des intrigues qui vous plaisent. **Il n''y a pas de mauvaise réponse.**', 'joueurs', current_date + 30, 'ouvert',
     '[{"id":"q1","type":"choix","libelle":"Quel rythme de jeu préférez-vous ?","obligatoire":true,"options":["Calme, du temps pour discuter","Un mélange des deux","Intense, toujours une urgence"]},
       {"id":"q2","type":"multiple","libelle":"Qu''aimeriez-vous vivre ?","options":["Enquête","Secrets de famille","Romance","Société secrète"],"autre":true},
       {"id":"q3","type":"echelle","libelle":"À quel point l''horreur vous convient-elle ?","max":5,"min_texte":"Pas du tout","max_texte":"J''adore"},
       {"id":"q4","type":"long","libelle":"Une scène que vous rêvez de jouer ?","aide":"Quelques lignes suffisent."}]'),
    ('f0f0f0f0-0000-4000-8000-000000000002', g, 'Ateliers du samedi', null, 'tous', null, 'brouillon',
     '[{"id":"q1","type":"liste","libelle":"Votre atelier","obligatoire":true,"options":["Danse de salon","Escrime","Écriture de lettres"]},
       {"id":"q2","type":"nombre","libelle":"Combien d''accessoires pouvez-vous prêter ?"}]');
  insert into public.formulaire_reponses (formulaire_id, gn_id, user_id, reponses)
  select f, g, p.user_id, r.reponses
  from (values
    (5, '{"q1":"Un mélange des deux","q2":["Enquête","Romance"],"q3":"3","q4":"Une confession au coin du feu."}'::jsonb),
    (6, '{"q1":"Intense, toujours une urgence","q2":["Société secrète","Un duel"],"q3":"5"}'),
    (7, '{"q1":"Un mélange des deux","q2":["Enquête","Secrets de famille"],"q3":"4","q4":"La lecture du testament tourne mal."}'),
    (10, '{"q1":"Calme, du temps pour discuter","q2":["Secrets de famille"],"q3":"1"}')) r(n, reponses)
  join public.participations p on p.gn_id = g and p.role = 'joueur' and p.user_id = ('a0000000-0000-4000-8000-' || lpad(r.n::text, 12, '0'))::uuid;
  insert into public.forge_secrets (cle, valeur) values ('donnees_test_formulaires', '1');
end $$;
