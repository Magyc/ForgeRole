-- =====================================================================
--  Site de TEST seulement : ajouts au jeu de données, sans remise à zéro.
--  Joué à chaque publication sur la branche test ; chaque bloc ne sert qu'une fois par version
--  du jeu de données (la marque « complement_… » retient la version), les essais faits ensuite sont gardés.
-- =====================================================================
\set ON_ERROR_STOP 1
begin;
-- PAF solidaire sur Valmont : 65 € pour 3 personnes. Inès a payé 110 € (15 € de plus que le prix),
-- Hugo a la PAF solidaire à 65 €, une troisième personne attend une proposition de l'orga.
do $$
declare
  g constant uuid := 'b0000000-0000-4000-8000-000000000001';
  u constant text := 'a0000000-0000-4000-8000-0000000000';
  jeu text := (select valeur from public.forge_secrets where cle = 'donnees_test_version');
begin
  if jeu is null then
    raise exception 'Base sans données fictives : refusé.';
  end if;
  if exists (select 1 from public.forge_secrets where cle = 'complement_solidaire' and valeur = jeu) then
    return;
  end if;
  update public.gns set modules = coalesce(modules, '{}') || '{"solidaire": true, "paiements": true}', solidaire_prix = 65, solidaire_places = 3
    where id = g;
  update public.paiements set montant_du = 95, montant_paye = 110 where gn_id = g and user_id = (u || '04')::uuid;
  update public.paiements set montant_du = 65, montant_paye = 50, note = 'Reste 15 € à payer sur place', solidaire_statut = 'accepte', solidaire_prix = 65
    where gn_id = g and user_id = (u || '05')::uuid;
  update public.paiements set montant_du = null, montant_paye = 0, solidaire_statut = 'demande', solidaire_prix = null
    where gn_id = g and user_id = (u || '06')::uuid;
  insert into public.forge_secrets (cle, valeur) values ('complement_solidaire', jeu) on conflict (cle) do update set valeur = excluded.valeur;
end $$;
-- Formulaires d'exemple sur Les Ombres de Valmont : sans e-mail. Inès n'a pas répondu, pour pouvoir essayer.
do $$
declare
  g constant uuid := 'b0000000-0000-4000-8000-000000000001';
  f constant uuid := 'f0f0f0f0-0000-4000-8000-000000000001';
  jeu text := (select valeur from public.forge_secrets where cle = 'donnees_test_version');
begin
  if exists (select 1 from public.forge_secrets where cle = 'complement_formulaires' and valeur = jeu)
    or not exists (select 1 from public.gns where id = g) then
    return;
  end if;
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
  insert into public.forge_secrets (cle, valeur) values ('complement_formulaires', jeu) on conflict (cle) do update set valeur = excluded.valeur;
end $$;
commit;
