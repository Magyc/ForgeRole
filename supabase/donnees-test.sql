-- =====================================================================
--  Données fictives pour la VERSION DE TEST (test.forgerole.fr) uniquement.
--  Lancé par .github/workflows/donnees-test.yml, qui n'a accès qu'à la base de test.
--  Peut être relancé : ne fait rien si les comptes fictifs existent déjà.
--  Tous les comptes : mot de passe TestForge2026, adresses en @forgerole-test.invalid
--  (aucun e-mail ne leur est jamais envoyé).
-- =====================================================================
do $$
declare
  mdp text := 'TestForge2026';
  gens text[][] := array[
    -- prénom, nom, rôle (orga = ORGA+ de Valmont, mj = ORGA, joueur, pnj), date de naissance
    array['Camille', 'Durand', 'mjplus', '1988-04-12'],
    array['Lucas', 'Martin', 'mj', '1992-09-30'],
    array['Inès', 'Bernard', 'joueur', '1995-01-21'],
    array['Hugo', 'Petit', 'joueur', '1999-06-03'],
    array['Léa', 'Robert', 'joueur', '2001-11-17'],
    array['Nathan', 'Richard', 'joueur', '1990-02-08'],
    array['Chloé', 'Moreau', 'joueur', '1997-07-25'],
    array['Théo', 'Simon', 'joueur', '2003-03-14'],
    array['Manon', 'Laurent', 'joueur', '1993-12-01'],
    array['Jules', 'Lefebvre', 'joueur', '1986-08-19'],
    array['Sarah', 'Michel', 'pnj', '1994-05-09'],
    array['Adam', 'Garcia', 'pnj', '2000-10-22']];
  i int;
  uid uuid;
  ids uuid[] := '{}';
  adresse text;
  valmont uuid;
  chrono uuid;
  ombre uuid; lame uuid;
begin
  if exists (select 1 from auth.users where email like '%@forgerole-test.invalid') then
    raise notice 'Données de test déjà présentes : rien à faire.';
    return;
  end if;

  -- 1. Comptes (connexion possible avec le mot de passe ci-dessus)
  for i in 1 .. array_length(gens, 1) loop
    uid := gen_random_uuid();
    adresse := lower(translate(gens[i][1], 'éèêëàâîïôöûüç', 'eeeeaaiioouuc')) || '.' || lower(gens[i][2]) || '@forgerole-test.invalid';
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at, last_sign_in_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', adresse,
            extensions.crypt(mdp, extensions.gen_salt('bf')), now(),
            '{"provider":"email","providers":["email"]}', '{"cgu_acceptees_le":"oui"}',
            now() - (i * interval '3 days'), now(), now() - (i * interval '2 days'), '', '', '', '');
    insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), uid::text, uid, jsonb_build_object('sub', uid::text, 'email', adresse, 'email_verified', true),
            'email', now(), now(), now());
    update public.profiles set prenom = gens[i][1], nom = gens[i][2] where id = uid;
    update public.coordonnees set date_naissance = gens[i][4]::date,
           telephone = '06 00 00 00 ' || lpad(i::text, 2, '0'),
           discord = lower(gens[i][1]) || '#' || (1000 + i),
           urgence_nom = 'Contact de ' || gens[i][1], urgence_telephone = '07 00 00 00 ' || lpad(i::text, 2, '0'),
           regime = case when i % 4 = 0 then 'Végétarien' end
     where id = uid;
    ids := ids || uid;
  end loop;

  -- 2. Un GN de plus : Les Ombres de Valmont
  insert into public.gns (slug, nom, sous_titre, statut, presentation, date_debut, date_fin, lieu,
                          places_max, places_pnj, prix_joueur, prix_pnj)
  values ('ombres-de-valmont', 'Les Ombres de Valmont', 'GN d''enquête gothique', 'publie',
          'Un manoir isolé, une famille rongée par ses secrets, et une nuit pour découvrir qui a tué le vieux comte. GN fictif du site de test.',
          current_date + 75, current_date + 77, 'Manoir de Valmont (fictif)', 20, 5, '95 €', 'Gratuit')
  returning id into valmont;
  insert into public.archetypes (gn_id, nom, description) values
    (valmont, 'Enquêteur', 'Fouille, interroge, recoupe les indices.') returning id into ombre;
  insert into public.archetypes (gn_id, nom, description) values
    (valmont, 'Héritier', 'Membre de la famille, avec des secrets à protéger.') returning id into lame;
  insert into public.competences (gn_id, nom, cout, archetype_id, description) values
    (valmont, 'Observation', 2, null, 'Repérer un détail anormal dans une pièce.'),
    (valmont, 'Interrogatoire', 3, ombre, 'Obliger un personnage à répondre à une question par oui ou non.'),
    (valmont, 'Généalogie', 2, lame, 'Connaître les liens cachés de la famille.'),
    (valmont, 'Crochetage', 3, null, 'Ouvrir une serrure simple.');

  -- 3. Équipe orga et inscriptions
  insert into public.participations (gn_id, user_id, role) values
    (valmont, ids[1], 'mjplus'), (valmont, ids[2], 'mj');
  insert into public.participations (gn_id, user_id, role, inscription_valide_le, created_at)
    select valmont, ids[k], 'joueur', case when k <= 6 then now() - interval '5 days' end, now() - (k * interval '1 day')
    from generate_series(3, 8) k;
  insert into public.participations (gn_id, user_id, role) values (valmont, ids[11], 'pnj'), (valmont, ids[12], 'pnj');
  insert into public.referents (gn_id, joueur_id, mj_id)
    select valmont, ids[k], ids[2] from generate_series(3, 5) k;

  -- personnages : un validé, un soumis, des brouillons
  insert into public.personnages (gn_id, joueur_id, nom, concept, description, statut, archetype_id)
  values
    (valmont, ids[3], 'Inspecteur Armand Vidal', 'Policier venu de la ville', 'Méthodique, ne croit pas aux fantômes.', 'valide', ombre),
    (valmont, ids[4], 'Éloïse de Valmont', 'Nièce du comte', 'Revenue au manoir pour l''héritage.', 'soumis', lame),
    (valmont, ids[5], 'Basile Ferrand', 'Notaire de la famille', 'Il sait ce que dit le testament.', 'brouillon', null),
    (valmont, ids[6], 'Agathe Roux', 'Gouvernante', 'Au service de la famille depuis trente ans.', 'brouillon', null);

  -- 4. Quelques joueurs aussi sur Chronophages, s'il existe
  select id into chrono from public.gns where slug = 'chronophages';
  if chrono is not null then
    insert into public.participations (gn_id, user_id, role)
      select chrono, ids[k], 'joueur' from generate_series(7, 10) k
      on conflict do nothing;
    insert into public.participations (gn_id, user_id, role) values (chrono, ids[1], 'mj')
      on conflict do nothing;
  end if;

  -- 5. Un GN en brouillon et une demande de contact
  insert into public.gns (slug, nom, sous_titre, statut, date_debut, date_fin, places_max)
  values ('cendres-du-nord', 'Les Cendres du Nord', 'GN viking (brouillon)', 'brouillon', current_date + 200, current_date + 202, 40);
  insert into public.participations (gn_id, user_id, role)
    select id, ids[1], 'mjplus' from public.gns where slug = 'cendres-du-nord';
  insert into public.demandes (motif, nom, email, sujet, message)
  values ('creer_gn', 'Association Les Rôlistes du Lac', 'contact@forgerole-test.invalid', 'Héberger notre GN',
          'Bonjour, nous organisons un GN de 60 joueurs au printemps. Pouvons-nous utiliser ForgeRôle ?');

  raise notice 'Données de test créées : % comptes, GN « Les Ombres de Valmont » et « Les Cendres du Nord ».', array_length(ids, 1);
end;
$$;

-- 6. Partenaires fictifs (annuaire et encarts), ajoutés une seule fois
do $$
begin
  if exists (select 1 from public.partenaires) then
    return;
  end if;
  insert into public.partenaires (nom, categorie, ville, accroche, description, site_url, encart_jusqu_au) values
    ('Atelier Fer & Cuir', 'artisan', 'Lyon', 'Armures et accessoires en cuir, sur mesure',
     'Ceintures, bracelets, sacoches et pièces d''armure façonnées à la main.', 'https://fer-et-cuir.example', current_date + 200),
    ('Les Fils de Brume', 'costumier', 'Nantes', 'Costumes de GN et location',
     'Création et location de costumes pour joueurs et PNJ.', 'https://fils-de-brume.example', current_date + 20),
    ('Domaine des Trois Chênes', 'lieu', 'Ardèche', 'Château et forêt pour GN jusqu''à 120 joueurs',
     'Bâtiments médiévaux, 40 hectares de bois, couchage en dur.', 'https://trois-chenes.example', null),
    ('La Taverne du Rôliste', 'boutique', 'Lille', 'Boutique de jeux, latex et accessoires',
     'Armes en mousse, maquillage et matériel de GN.', 'https://taverne-roliste.example', null);
  insert into public.gn_discord (gn_id, url, public)
    select id, 'https://discord.gg/exemple-test', false from public.gns where slug = 'ombres-de-valmont'
    on conflict do nothing;
end;
$$;

-- 7. Vitrines (lot L), ajoutées une seule fois :
--    Camille gère l'association « Les Compagnons de Valmont » (droit de créer ses GN, rattachée à Valmont) ;
--    Jules gère l'« Atelier Fer & Cuir », avec des modifications soumises qui attendent la validation.
do $$
declare
  camille uuid := (select id from auth.users where email = 'camille.durand@forgerole-test.invalid');
  jules uuid := (select id from auth.users where email = 'jules.lefebvre@forgerole-test.invalid');
  asso uuid;
  atelier uuid := (select id from public.partenaires where nom = 'Atelier Fer & Cuir' limit 1);
begin
  if exists (select 1 from public.vitrine_gerants) or camille is null or jules is null then
    return;
  end if;
  insert into public.partenaires (nom, genre, categorie, ville, accroche, description, peut_creer_gn, valide_le, contenu)
  values ('Les Compagnons de Valmont', 'association', 'association', 'Annecy', 'Association de GN en Haute-Savoie depuis 2015',
          'Nous organisons deux GN par an, des soirées enquête et des ateliers costume. Nouveaux joueurs bienvenus !', true, now(),
          jsonb_build_object('zone', 'Haute-Savoie et Savoie',
            'bureau', jsonb_build_array(jsonb_build_object('nom', 'Camille Durand', 'role', 'Présidente'),
                                        jsonb_build_object('nom', 'Lucas Martin', 'role', 'Trésorier')),
            'email_contact', 'contact@forgerole-test.invalid', 'adhesion_url', 'https://www.helloasso.com/exemple',
            'liens', jsonb_build_array(jsonb_build_object('libelle', 'Facebook', 'url', 'https://facebook.com/exemple'))))
  returning id into asso;
  insert into public.vitrine_gerants (vitrine_id, user_id) values (asso, camille);
  update public.gns set association_id = asso where slug in ('ombres-de-valmont', 'cendres-du-nord');
  if atelier is not null then
    insert into public.vitrine_gerants (vitrine_id, user_id) values (atelier, jules);
    update public.partenaires set contenu = jsonb_build_object('zone', 'Auvergne-Rhône-Alpes, envoi partout en France'), valide_le = now()
      where id = atelier;
    insert into public.vitrine_brouillons (vitrine_id, donnees, statut, soumis_le, soumis_par)
    select atelier, public.vitrine_en_ligne(atelier) || jsonb_build_object(
      'accroche', 'Armures, sacoches et accessoires en cuir, sur mesure depuis 2012',
      'contenu', jsonb_build_object('zone', 'Auvergne-Rhône-Alpes, envoi partout en France',
        'liens', jsonb_build_array(jsonb_build_object('libelle', 'Instagram', 'url', 'https://instagram.com/exemple')),
        'evenements', jsonb_build_array(
          jsonb_build_object('titre', 'Fête médiévale de Pérouges', 'type', 'fete', 'date_debut', (current_date + 120)::text,
                             'date_fin', (current_date + 121)::text, 'lieu', 'Pérouges (01)'),
          jsonb_build_object('titre', 'Les Ombres de Valmont', 'type', 'gn', 'date_debut', (current_date + 60)::text,
                             'lieu', 'Stand sur le camp', 'description', 'Réparations et retouches pendant le jeu.')))),
      'soumis', now(), jules;
  end if;
end;
$$;

-- 8. Lot O : FAQ, groupe d'amis et invitations importées à Valmont, ajoutés une seule fois
do $$
declare
  v uuid := (select id from public.gns where slug = 'ombres-de-valmont');
  ines uuid := (select id from auth.users where email = 'ines.bernard@forgerole-test.invalid');
  hugo uuid := (select id from auth.users where email = 'hugo.petit@forgerole-test.invalid');
  camille uuid := (select id from auth.users where email = 'camille.durand@forgerole-test.invalid');
  t uuid;
begin
  if v is null or ines is null or exists (select 1 from public.faq where gn_id = v) then
    return;
  end if;
  insert into public.faq (gn_id, rubrique, question, reponse, ordre) values
    (v, 'Inscription', 'Puis-je venir avec des amis ?', 'Oui : dans « Mon inscription », créez un groupe d''amis et envoyez-leur le lien. Nous essaierons de vous loger ensemble et de lier vos personnages.', 0),
    (v, 'Inscription', 'Quand saurai-je si mon inscription est validée ?', 'Sous une semaine en général : vous recevez un e-mail dès qu''un orga l''a validée.', 1),
    (v, 'Sur place', 'Faut-il apporter son couchage ?', 'Oui, duvet et oreiller. Les lits sont fournis dans les dortoirs.', 2),
    (v, 'Sur place', 'Les repas sont-ils compris ?', 'Tous les repas du vendredi soir au dimanche midi sont compris dans le prix. Signalez votre régime dans votre profil.', 3);
  if hugo is not null and exists (select 1 from public.participations where gn_id = v and user_id = ines)
     and exists (select 1 from public.participations where gn_id = v and user_id = hugo) then
    insert into public.tablees (gn_id, nom, cree_par, note_orga) values (v, 'Les Lanternes', ines, 'Même dortoir si possible')
      returning id into t;
    insert into public.tablee_membres (tablee_id, gn_id, user_id) values (t, v, ines), (t, v, hugo);
  end if;
  insert into public.invitations_gn (gn_id, email, prenom, nom, role, valider, invite_par, envoye_le, nb_envois) values
    (v, 'alice.nouvelle@forgerole-test.invalid', 'Alice', 'Nouvelle', 'joueur', true, camille, now(), 1),
    (v, 'bruno.pnj@forgerole-test.invalid', 'Bruno', 'Renfort', 'pnj', true, camille, null, 0)
    on conflict do nothing;
end;
$$;

-- 8. Groupes et factions (lot P), ajoutés une seule fois dans Les Ombres de Valmont :
--    deux groupes (Famille de Valmont, Domesticité), une faction publique (Les Enquêteurs)
--    et une faction secrète (La Loge du Corbeau), avec une annonce et une tâche ciblées.
do $$
declare
  valmont uuid := (select id from public.gns where slug = 'ombres-de-valmont');
  famille uuid; domestiques uuid; enqueteurs uuid; loge uuid;
  -- une personne fictive, si elle est joueur ou PNJ de Valmont
  qui text;
  u uuid;
  repartition text[][] := array[
    array['hugo.petit', 'famille'], array['manon.laurent', 'famille'], array['nathan.richard', 'domestiques'],
    array['sarah.michel', 'domestiques'], array['ines.bernard', 'enqueteurs'], array['jules.lefebvre', 'enqueteurs'],
    array['chloe.moreau', 'loge'], array['theo.simon', 'loge'], array['hugo.petit', 'loge']];
  i int;
begin
  if valmont is null or exists (select 1 from public.groupes where gn_id = valmont) then
    return;
  end if;
  insert into public.groupes (gn_id, nom, genre, description, couleur, ordre) values
    (valmont, 'Famille de Valmont', 'groupe', 'Les héritiers du comte, réunis au manoir pour la lecture du testament.', '#a0522d', 1)
    returning id into famille;
  insert into public.groupes (gn_id, nom, genre, description, couleur, ordre) values
    (valmont, 'Domesticité', 'groupe', 'Ceux qui servent au manoir et en connaissent tous les couloirs.', '#6b8e23', 2)
    returning id into domestiques;
  insert into public.groupes (gn_id, nom, genre, description, couleur, ordre) values
    (valmont, 'Les Enquêteurs', 'faction', 'Venus de la ville pour faire la lumière sur la mort du comte.', '#1e6091', 3)
    returning id into enqueteurs;
  insert into public.groupes (gn_id, nom, genre, description, couleur, secret, ordre) values
    (valmont, 'La Loge du Corbeau', 'faction', 'Société secrète qui se réunit sous le manoir depuis deux siècles.', '#6a3d9a', true, 4)
    returning id into loge;
  for i in 1 .. array_length(repartition, 1) loop
    select p.user_id into u from public.participations p join auth.users a on a.id = p.user_id
      where p.gn_id = valmont and p.role in ('joueur', 'pnj') and a.email = repartition[i][1] || '@forgerole-test.invalid';
    if u is not null then
      insert into public.groupe_membres (groupe_id, user_id, gn_id)
        values (case repartition[i][2] when 'famille' then famille when 'domestiques' then domestiques
                                       when 'enqueteurs' then enqueteurs else loge end, u, valmont)
        on conflict do nothing;
    end if;
  end loop;
  insert into public.annonces (gn_id, titre, contenu, cible_groupes) values
    (valmont, 'Réunion de la Loge', 'Frères et sœurs du Corbeau : rendez-vous dans la crypte à minuit, le premier soir. Venez masqués.', array[loge]);
  insert into public.taches (gn_id, titre, description, verification, echeance, ordre, cible_groupes) values
    (valmont, 'Préparer l''arbre généalogique', 'Mettez-vous d''accord entre héritiers sur qui est le cousin de qui.', 'manuelle', current_date + 40, 10, array[famille]);
end;
$$;

-- 9. Lot T : « Venir au GN » activé dans Les Ombres de Valmont, ajouté une seule fois :
--    infos pratiques, repas, couchages avec capacité, et les réponses de quelques inscrits
--    (arrivées étalées, covoiturages, bénévoles au montage et au rangement, une place attribuée).
do $$
declare
  v uuid := (select id from public.gns where slug = 'ombres-de-valmont');
  d date;
  f date;
  qui text[][] := array[
    -- e-mail, jour d'arrivée (décalage depuis le début), heure, couchage, covoit, ville, places, aide avant, aide après
    array['ines.bernard', '-1', '15:00', 'Dortoir du manoir', 'propose', 'Nantes', '3', 'oui', 'non'],
    array['hugo.petit', '0', '18:30', 'Dortoir du manoir', 'cherche', 'Nantes', '', 'non', 'oui'],
    array['nathan.richard', '0', '19:00', 'Tente (j''apporte la mienne)', 'cherche', 'Rennes', '', 'non', 'non'],
    array['chloe.moreau', '0', '20:00', 'Chambre (4 places)', '', '', '', 'oui', 'oui'],
    array['theo.simon', '1', '09:00', 'Je dors ailleurs', 'cherche', 'Angers', '', 'non', 'non'],
    array['sarah.michel', '-1', '10:00', 'Chambre (4 places)', 'propose', 'Rennes', '2', 'oui', 'non']];
  i int;
  u uuid;
begin
  if v is null or exists (select 1 from public.logistique_reglages where gn_id = v) then
    return;
  end if;
  select date_debut, date_fin into d, f from public.gns where id = v;
  update public.gns set
    modules = coalesce(modules, '{}'::jsonb) || '{"logistique": true}'::jsonb,
    repas = array['Vendredi soir', 'Samedi matin', 'Samedi midi', 'Samedi soir', 'Dimanche matin', 'Dimanche midi'],
    couchages = array['Dortoir du manoir', 'Chambre (4 places)', 'Tente (j''apporte la mienne)', 'Je dors ailleurs']
  where id = v;
  insert into public.logistique_reglages (gn_id, reglages) values (v, jsonb_build_object(
    'adresse', 'Manoir de Valmont, 12 route des Ombres, 49000 Angers (fictif)',
    'accueil', 'Vendredi de 17 h à 21 h, samedi de 8 h 30 à 9 h 30.',
    'acces', 'Parking dans la cour. Gare d''Angers à 15 km : navette le vendredi à 18 h sur demande.',
    'a_apporter', E'Duvet et oreiller\nLampe frontale\nCostume et accessoires\nGourde',
    'date_limite', to_char(d - 14, 'YYYY-MM-DD'),
    'verrou', false,
    'capacites', jsonb_build_object('Dortoir du manoir', 12, 'Chambre (4 places)', 4),
    'montage', 'Jeudi après-midi et vendredi matin : décors, éclairage, cuisine.',
    'rangement', 'Dimanche de 14 h à 17 h.'));
  for i in 1 .. array_length(qui, 1) loop
    select p.user_id into u from public.participations p join auth.users a on a.id = p.user_id
      where p.gn_id = v and not p.liste_attente and a.email = qui[i][1] || '@forgerole-test.invalid';
    if u is not null then
      insert into public.logistique (gn_id, user_id, arrivee_jour, arrivee_heure, depart_jour, depart_heure, repas, couchage,
                                     covoit, covoit_ville, covoit_places, covoit_contact, covoit_visible, aide_avant, aide_apres, aide_note,
                                     place, rempli_le)
      values (v, u, d + qui[i][2]::int, qui[i][3]::time, f, case when qui[i][9] = 'oui' then '17:00'::time else '15:00'::time end,
              case when qui[i][2]::int > 0 then array['Samedi midi', 'Samedi soir', 'Dimanche matin', 'Dimanche midi']
                   else array['Vendredi soir', 'Samedi matin', 'Samedi midi', 'Samedi soir', 'Dimanche matin', 'Dimanche midi'] end,
              qui[i][4], nullif(qui[i][5], ''), nullif(qui[i][6], ''), nullif(qui[i][7], '')::int,
              case when qui[i][5] <> '' then 'Discord : voir mon profil' end, qui[i][5] <> '',
              qui[i][8] = 'oui', qui[i][9] = 'oui', case when qui[i][8] = 'oui' or qui[i][9] = 'oui' then 'Bricolage, je peux venir dès jeudi.' end,
              case when qui[i][1] = 'ines.bernard' then 'Dortoir, lit 3' end, now())
      on conflict (gn_id, user_id) do nothing;
    end if;
  end loop;
end;
$$;

-- 10. Lot U : dotations de matériel activées dans Les Ombres de Valmont, ajoutées une seule fois :
--     un peu de matériel pour tous, par archétype, par compétence et deux dotations spéciales ;
--     quelques compétences cochées sur les fiches pour que les totaux soient parlants.
do $$
declare
  v uuid := (select id from public.gns where slug = 'ombres-de-valmont');
  enq uuid; her uuid;
  c_obs uuid; c_int uuid; c_gen uuid; c_cro uuid;
  qui uuid;
begin
  if v is null or exists (select 1 from public.dotations where gn_id = v) then
    return;
  end if;
  update public.gns set modules = coalesce(modules, '{}'::jsonb) || '{"dotations": true}'::jsonb where id = v;
  select id into enq from public.archetypes where gn_id = v and nom = 'Enquêteur';
  select id into her from public.archetypes where gn_id = v and nom = 'Héritier';
  select id into c_obs from public.competences where gn_id = v and nom = 'Observation';
  select id into c_int from public.competences where gn_id = v and nom = 'Interrogatoire';
  select id into c_gen from public.competences where gn_id = v and nom = 'Généalogie';
  select id into c_cro from public.competences where gn_id = v and nom = 'Crochetage';
  -- compétences sur les fiches (seulement celles qui n'en ont pas encore)
  update public.personnages set competences = jsonb_build_array(c_obs, c_int) where gn_id = v and nom = 'Inspecteur Armand Vidal' and competences = '[]'::jsonb;
  update public.personnages set competences = jsonb_build_array(c_gen, c_cro) where gn_id = v and nom = 'Éloïse de Valmont' and competences = '[]'::jsonb;
  update public.personnages set competences = jsonb_build_array(c_obs) where gn_id = v and nom = 'Basile Ferrand' and competences = '[]'::jsonb;
  update public.personnages set competences = jsonb_build_array(c_cro) where gn_id = v and nom = 'Agathe Roux' and competences = '[]'::jsonb;
  insert into public.dotations (gn_id, source, pour, objet, quantite, note) values
    (v, 'base', 'joueurs', 'Bourse de 10 écus', 1, null),
    (v, 'base', 'joueurs', 'Bougie', 2, null),
    (v, 'base', 'tous', 'Livret de règles imprimé', 1, 'À rendre à la fin du jeu'),
    (v, 'base', 'pnj', 'Brassard PNJ', 1, null);
  insert into public.dotations (gn_id, source, archetype_id, objet, quantite) values
    (v, 'archetype', enq, 'Carnet d''enquête', 1),
    (v, 'archetype', enq, 'Loupe', 1),
    (v, 'archetype', her, 'Chevalière de la famille', 1);
  insert into public.dotations (gn_id, source, competence_id, objet, quantite, note) values
    (v, 'competence', c_obs, 'Carte indice', 3, null),
    (v, 'competence', c_int, 'Jeton de question', 3, null),
    (v, 'competence', c_gen, 'Arbre généalogique (document)', 1, null),
    (v, 'competence', c_cro, 'Jeu de crochets (accessoire)', 1, 'Prêté : à rendre');
  select u.id into qui from auth.users u where u.email = 'chloe.moreau@forgerole-test.invalid';
  if public.participe(v, qui) then
    insert into public.dotations (gn_id, source, user_id, objet, quantite, note)
      values (v, 'special', qui, 'Lettre scellée du comte', 1, 'À remettre en main propre au début du jeu');
  end if;
  select u.id into qui from auth.users u where u.email = 'sarah.michel@forgerole-test.invalid';
  if public.participe(v, qui) then
    insert into public.dotations (gn_id, source, user_id, objet, quantite) values (v, 'special', qui, 'Tablier de cuisinière', 1);
  end if;
  select u.id into qui from auth.users u where u.email = 'ines.bernard@forgerole-test.invalid';
  if public.participe(v, qui) then
    insert into public.dotations_remises (gn_id, user_id) values (v, qui) on conflict do nothing;
  end if;
end;
$$;

-- 11. Dotations par groupe ou faction (20/12) : la Domesticité et la Loge du Corbeau (secrète) ont leur matériel,
--     ajouté une seule fois.
do $$
declare
  v uuid := (select id from public.gns where slug = 'ombres-de-valmont');
  dom uuid; loge uuid;
begin
  if v is null or exists (select 1 from public.dotations where gn_id = v and source = 'groupe') then
    return;
  end if;
  select id into dom from public.groupes where gn_id = v and nom = 'Domesticité';
  select id into loge from public.groupes where gn_id = v and nom = 'La Loge du Corbeau';
  if dom is not null then
    insert into public.dotations (gn_id, source, groupe_id, objet, quantite, note) values
      (v, 'groupe', dom, 'Trousseau de clés du manoir', 1, 'Prêté : à rendre');
  end if;
  if loge is not null then
    insert into public.dotations (gn_id, source, groupe_id, objet, quantite, note) values
      (v, 'groupe', loge, 'Masque de corbeau', 1, null),
      (v, 'groupe', loge, 'Bougie', 1, 'Pour les réunions de la Loge');
  end if;
end;
$$;

-- 11. Partenaires présents : module activé dans Les Ombres de Valmont, ajouté une seule fois :
--     l'Atelier Fer & Cuir (géré par Jules) est accepté, Les Fils de Brume attendent la réponse de l'orga,
--     La Taverne du Rôliste est invitée par l'orga.
do $$
declare
  v uuid := (select id from public.gns where slug = 'ombres-de-valmont');
  atelier uuid := (select id from public.partenaires where slug = 'atelier-fer-cuir');
  fils uuid := (select id from public.partenaires where slug = 'les-fils-de-brume');
  taverne uuid := (select id from public.partenaires where slug = 'la-taverne-du-roliste');
begin
  if v is null or atelier is null or exists (select 1 from public.gn_partenaires where gn_id = v) then
    return;
  end if;
  update public.gns set modules = coalesce(modules, '{}'::jsonb) || '{"partenaires": true}'::jsonb where id = v;
  insert into public.gn_partenaires (gn_id, partenaire_id, statut, presence, message, decide_le, discord_le) values
    (v, atelier, 'accepte', 'Stand de cuir et de forge sur le camp, réparations pendant le jeu', null, now(), now());
  if fils is not null then
    insert into public.gn_partenaires (gn_id, partenaire_id, statut, presence, message, discord_le) values
      (v, fils, 'demande', 'Location de costumes pour les PNJ', 'Bonjour ! Nous pouvons habiller vos PNJ et faire des retouches sur place.', now());
  end if;
  if taverne is not null then
    insert into public.gn_partenaires (gn_id, partenaire_id, statut, presence, message, discord_le) values
      (v, taverne, 'invite', 'Boutique : latex, maquillage, accessoires', 'On aimerait vous avoir sur le camp le samedi.', now());
  end if;
end;
$$;

-- 12. Partenaires présents, infos pratiques : l'Atelier a rempli les siennes, l'orga lui a donné un emplacement (une seule fois)
update public.gn_partenaires set
  logistique = '{"arrivee_heure": "14:00", "depart_heure": "18:00", "electricite": true, "repas": true, "couchage": false, "besoins": "2 personnes. Un emplacement de 3 x 3 m pour notre barnum, accès voiture pour décharger."}'::jsonb
    || jsonb_build_object('arrivee_jour', (select date_debut::text from public.gns where id = gn_id), 'depart_jour', (select coalesce(date_fin, date_debut)::text from public.gns where id = gn_id)),
  emplacement = 'À côté de la taverne'
where partenaire_id = (select id from public.partenaires where slug = 'atelier-fer-cuir')
  and gn_id = (select id from public.gns where slug = 'ombres-de-valmont')
  and logistique = '{}'::jsonb and emplacement is null;

-- 13. Jours et heures d'arrivée et de départ ajoutés ensuite : l'Atelier les reçoit s'il ne les a pas (une seule fois)
update public.gn_partenaires set logistique = logistique || jsonb_build_object(
    'arrivee_jour', (select date_debut::text from public.gns where id = gn_id), 'arrivee_heure', '14:00',
    'depart_jour', (select coalesce(date_fin, date_debut)::text from public.gns where id = gn_id), 'depart_heure', '18:00')
where partenaire_id = (select id from public.partenaires where slug = 'atelier-fer-cuir')
  and gn_id = (select id from public.gns where slug = 'ombres-de-valmont')
  and statut = 'accepte' and not (logistique ? 'arrivee_jour');

-- 14. Dons et abonnements (interrupteurs laissés éteints : l'admin les allume dans Réglages du site pour essayer).
--     Coûts et formules d'exemple, et un abonnement de l'Atelier (avec encart) qui se termine dans 20 jours.
update public.forge_reglages set
  dons_couts = '[{"libelle": "Nom de domaine forgerole.fr", "montant": 12}, {"libelle": "Réserve pour passer aux offres payantes si besoin", "montant": 60}]'::jsonb,
  dons_recus = 30, dons_periode = '2027', dons_maj_le = current_date,
  dons_merci = 'Merci à toutes celles et ceux qui font vivre ForgeRôle !',
  dons_donateurs = '["Camille", "Les Compagnons de Valmont"]'::jsonb,
  don_url = coalesce(don_url, 'https://www.helloasso.com/'),
  tarifs = '[{"nom": "Encart annuel", "pour": "partenaire", "prix": "60 € / an", "encart": true, "url": "https://www.helloasso.com/", "description": "Votre encart en bas des pages publiques, à tour de rôle, pendant un an."},
             {"nom": "Adhésion association", "pour": "association", "prix": "20 € / an", "encart": false, "url": "https://www.helloasso.com/", "description": "Soutenez ForgeRôle et rejoignez la communauté des associations."}]'::jsonb,
  tarifs_texte = 'La vitrine dans l''annuaire est gratuite. Les formules ci-dessous ajoutent une mise en avant ou une adhésion, et aident à payer le site.'
where id = 1 and dons_couts = '[]'::jsonb and tarifs = '[]'::jsonb;

insert into public.abonnements (vitrine_id, formule, montant, debut, fin, encart, paye_le, note)
select p.id, 'Encart annuel', 60, current_date - 345, current_date + 20, true, current_date - 346, 'Commande HelloAsso fictive n° 0001'
from public.partenaires p
where p.slug = 'atelier-fer-cuir' and not exists (select 1 from public.abonnements);
