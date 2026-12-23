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
-- Un formulaire d'exemple avec tous les types de questions (demande de Ferdi). Inès n'y a pas répondu.
do $$
declare
  g constant uuid := 'b0000000-0000-4000-8000-000000000001';
  f constant uuid := 'f0f0f0f0-0000-4000-8000-000000000003';
  jeu text := (select valeur from public.forge_secrets where cle = 'donnees_test_version');
begin
  if exists (select 1 from public.forge_secrets where cle = 'complement_formulaires_types' and valeur = jeu)
    or not exists (select 1 from public.gns where id = g) then
    return;
  end if;
  insert into public.formulaires (id, gn_id, titre, intro, pour, echeance, statut, questions) values
    (f, g, 'Exemple : tous les types de questions', 'Ce formulaire montre **chaque type de question** possible. Il s''adresse aux joueurs et aux PNJ.', 'tous', current_date + 45, 'ouvert',
     '[{"id":"s1","type":"section","libelle":"Écrire","aide":"Un titre de partie sépare les questions d''un long formulaire."},
       {"id":"q1","type":"texte","libelle":"Réponse courte : quel surnom donner à votre personnage ?","obligatoire":true},
       {"id":"q2","type":"long","libelle":"Paragraphe : racontez un souvenir marquant de votre personnage","aide":"Quelques lignes suffisent."},
       {"id":"s2","type":"section","libelle":"Choisir"},
       {"id":"q3","type":"choix","libelle":"Choix unique : où dormirez-vous ?","obligatoire":true,"options":["Au manoir","Sous tente","Je rentre chez moi"],"autre":true},
       {"id":"q4","type":"multiple","libelle":"Cases à cocher : quels ateliers vous tentent ?","aide":"Plusieurs réponses possibles.","options":["Danse de salon","Escrime","Écriture de lettres","Spiritisme"],"autre":true},
       {"id":"q5","type":"liste","libelle":"Liste déroulante : votre taille de costume","options":["XS","S","M","L","XL","XXL"]},
       {"id":"s3","type":"section","libelle":"Mesurer"},
       {"id":"q6","type":"echelle","libelle":"Échelle : êtes-vous à l''aise avec les scènes de peur ?","max":10,"min_texte":"Pas du tout","max_texte":"Tout à fait"},
       {"id":"q7","type":"nombre","libelle":"Nombre : combien de bougies LED pouvez-vous apporter ?"},
       {"id":"q8","type":"date","libelle":"Date : quand serez-vous libre pour un appel avec l''orga ?"}]');
  insert into public.formulaire_reponses (formulaire_id, gn_id, user_id, reponses)
  select f, g, p.user_id, r.reponses
  from (values
    (5, jsonb_build_object('q1', 'Le Corbeau', 'q2', 'Le soir où il a trouvé la porte de la crypte ouverte.', 'q3', 'Au manoir', 'q4', '["Escrime","Spiritisme"]'::jsonb, 'q5', 'L', 'q6', '8', 'q7', '6', 'q8', (current_date + 10)::text)),
    (6, jsonb_build_object('q1', 'Plume', 'q2', 'Une lettre brûlée avant d''avoir été lue.', 'q3', 'Sous tente', 'q4', '["Écriture de lettres","Tarot"]'::jsonb, 'q5', 'M', 'q6', '5', 'q7', '10', 'q8', (current_date + 12)::text)),
    (7, jsonb_build_object('q1', 'La Discrète', 'q3', 'Au manoir', 'q4', '["Danse de salon","Spiritisme"]'::jsonb, 'q5', 'S', 'q6', '9', 'q8', (current_date + 10)::text)),
    (10, jsonb_build_object('q1', 'Docteur', 'q2', 'Son premier patient, qu''il n''a pas pu sauver.', 'q3', 'Chez un ami à Angers', 'q5', 'M', 'q6', '3', 'q7', '0')),
    (11, jsonb_build_object('q1', 'Le Majordome', 'q3', 'Au manoir', 'q4', '["Danse de salon"]'::jsonb, 'q5', 'XL', 'q6', '10', 'q7', '4', 'q8', (current_date + 14)::text))) r(n, reponses)
  join public.participations p on p.gn_id = g and p.role in ('joueur', 'pnj') and p.user_id = ('a0000000-0000-4000-8000-' || lpad(r.n::text, 12, '0'))::uuid;
  insert into public.forge_secrets (cle, valeur) values ('complement_formulaires_types', jeu) on conflict (cle) do update set valeur = excluded.valeur;
end $$;
commit;
