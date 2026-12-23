-- =====================================================================
--  Jeu de données fictif complet du SITE DE TEST (test.forgerole.fr), version 3 (23/12/2026).
--  Joué par donnees-test.sql après purge.sql. Identifiants fixes, pour que les images déposées
--  sur R2 par le workflow (images.tsv) retombent sur les bons dossiers.
--  Comptes : adresses en @forgerole-test.invalid (jamais d'e-mail envoyé), mot de passe tiré au sort et gardé nulle part.
--  L'Admin ForgeRôle les ouvre par « Changer de compte » (fonction serveur forge-comptes-test).
--  Les dates sont relatives au jour où le jeu est installé.
-- =====================================================================

create or replace function pg_temp.u(n int) returns uuid language sql immutable as
$$ select ('a0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function pg_temp.g(n int) returns uuid language sql immutable as
$$ select ('b0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function pg_temp.v(n int) returns uuid language sql immutable as
$$ select ('c0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function pg_temp.p(n int) returns uuid language sql immutable as
$$ select ('d0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function pg_temp.gr(n int) returns uuid language sql immutable as
$$ select ('e0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function pg_temp.c(n int) returns uuid language sql immutable as
$$ select ('f0000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
create or replace function pg_temp.a(n int) returns uuid language sql immutable as
$$ select ('a1000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;

-- ---------------------------------------------------------------------
--  1. Comptes
-- ---------------------------------------------------------------------
create or replace function pg_temp.compte(n int, prenom text, nom text, ident text, naissance date, photo boolean,
                                          cree_il_y_a int, vu_il_y_a int, complet boolean default true)
returns void language plpgsql as $$
declare
  uid uuid := pg_temp.u(n);
  adresse text := ident || '@forgerole-test.invalid';
begin
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at, last_sign_in_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', adresse,
          extensions.crypt(gen_random_uuid()::text || gen_random_uuid()::text, extensions.gen_salt('bf')), now() - cree_il_y_a * interval '1 day',
          '{"provider":"email","providers":["email"]}', '{"cgu_acceptees_le":"oui"}',
          now() - cree_il_y_a * interval '1 day', now(), case when vu_il_y_a is not null then now() - vu_il_y_a * interval '1 day' end,
          '', '', '', '');
  insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), uid::text, uid, jsonb_build_object('sub', uid::text, 'email', adresse, 'email_verified', true),
          'email', now(), now(), now());
  update public.profiles set prenom = compte.prenom, nom = compte.nom,
         photo_chemin = case when photo then uid || '/donnees-test-avatar-' || split_part(ident, '.', 1) || '.jpg' end,
         created_at = now() - cree_il_y_a * interval '1 day'
   where id = uid;
  update public.coordonnees set date_naissance = naissance,
         telephone = case when complet then '06 12 34 ' || lpad((n * 7 % 100)::text, 2, '0') || ' ' || lpad(n::text, 2, '0') end,
         discord = case when complet then lower(translate(prenom, 'éèêëàâîïôöûüç', 'eeeeaaiioouuc')) || '_' || (1000 + n * 37) end,
         urgence_nom = case when complet then 'Proche de ' || prenom end,
         urgence_telephone = case when complet then '07 98 76 ' || lpad((n * 3 % 100)::text, 2, '0') || ' ' || lpad(n::text, 2, '0') end,
         cgu_acceptees_le = now() - cree_il_y_a * interval '1 day',
         lettres_forge = n % 3 = 0
   where id = uid;
end;
$$;

\o /dev/null
select pg_temp.compte(1, 'Camille', 'Durand', 'camille.durand', '1988-04-12', true, 120, 0);
select pg_temp.compte(2, 'Lucas', 'Martin', 'lucas.martin', '1992-09-30', true, 118, 1);
select pg_temp.compte(3, 'Léa', 'Robert', 'lea.robert', '1996-11-17', true, 110, 2);
select pg_temp.compte(4, 'Inès', 'Bernard', 'ines.bernard', '1995-01-21', true, 200, 0);
select pg_temp.compte(5, 'Hugo', 'Petit', 'hugo.petit', '1999-06-03', true, 90, 3);
select pg_temp.compte(6, 'Nathan', 'Richard', 'nathan.richard', '1990-02-08', true, 190, 6);
select pg_temp.compte(7, 'Chloé', 'Moreau', 'chloe.moreau', '1997-07-25', true, 85, 1);
select pg_temp.compte(8, 'Théo', 'Simon', 'theo.simon', (current_date - interval '16 years 4 months')::date, true, 40, 4);
select pg_temp.compte(9, 'Manon', 'Laurent', 'manon.laurent', '1993-12-01', true, 30, 2);
select pg_temp.compte(10, 'Jules', 'Lefebvre', 'jules.lefebvre', '1986-08-19', true, 150, 1);
select pg_temp.compte(11, 'Sarah', 'Michel', 'sarah.michel', '1994-05-09', true, 75, 5);
select pg_temp.compte(12, 'Adam', 'Garcia', 'adam.garcia', '2000-10-22', true, 180, 9);
select pg_temp.compte(13, 'Élodie', 'Fontaine', 'elodie.fontaine', '1989-03-27', true, 210, 0);
select pg_temp.compte(14, 'Raphaël', 'Girard', 'raphael.girard', '1984-06-15', true, 260, 1);
select pg_temp.compte(15, 'Yanis', 'Benali', 'yanis.benali', '1998-09-04', true, 170, 3);
select pg_temp.compte(16, 'Zoé', 'Lambert', 'zoe.lambert', '2002-02-14', true, 60, 2);
select pg_temp.compte(17, 'Bastien', 'Roux', 'bastien.roux', '1991-07-30', true, 12, 1);
select pg_temp.compte(18, 'Margaux', 'Leroy', 'margaux.leroy', '1987-10-08', true, 95, 2);
select pg_temp.compte(19, 'Paul', 'Nouveau', 'paul.nouveau', '2001-05-19', false, 1, null, false);
select pg_temp.compte(20, 'Gaston', 'Dormant', 'gaston.dormant', '1979-01-03', false, 760, 700, false);
\o

-- quelques précisions de profil
update public.coordonnees set regime = 'Végétarien' where id in (pg_temp.u(4), pg_temp.u(9), pg_temp.u(16));
update public.coordonnees set regime = 'Sans gluten' where id = pg_temp.u(6);
update public.coordonnees set sante = 'Asthme léger : ventoline dans mon sac.', consentement_sante_le = now() - interval '20 days' where id = pg_temp.u(5);
update public.coordonnees set sante = 'Allergie aux arachides (stylo d''adrénaline sur moi).', consentement_sante_le = now() - interval '30 days' where id = pg_temp.u(8);
update public.coordonnees set accord_parental_le = now() - interval '30 days', urgence_nom = 'Hélène Simon (mère)' where id = pg_temp.u(8);
update public.coordonnees set remarques = 'Je dors mal en dortoir, une tente me va très bien.' where id = pg_temp.u(6);
update public.coordonnees set lettres_gn = false where id = pg_temp.u(12);
-- Gaston ne s'est pas connecté depuis presque 2 ans : premier rappel avant suppression envoyé
insert into public.relances_inactivite (user_id, relance1_le, suppression_prevue)
values (pg_temp.u(20), now() - interval '3 days', now() + interval '27 days');

-- ---------------------------------------------------------------------
--  2. Vitrines : 2 associations, 4 partenaires
-- ---------------------------------------------------------------------
insert into public.partenaires (id, nom, slug, genre, categorie, ville, accroche, description, site_url, logo_chemin, banniere_chemin,
                                accent, contenu, peut_creer_gn, valide_le, created_at)
values
  (pg_temp.v(1), 'Les Compagnons de Valmont', 'les-compagnons-de-valmont', 'association', 'association', 'Annecy',
   'Association de GN en Haute-Savoie depuis 2015',
   E'Nous organisons **deux GN par an**, des soirées enquête et des ateliers costume.\n\n## Ce que nous proposons\n- Des GN d''enquête et d''horreur gothique\n- Des ateliers *couture* et *maquillage* un samedi par mois\n- Un prêt de costumes pour les nouveaux joueurs\n\n> Nouveaux joueurs bienvenus : notre premier GN est pensé pour découvrir.',
   'https://compagnons-valmont.example', 'forge/vitrines/' || pg_temp.v(1) || '/donnees-test-logo-compagnons.png',
   'forge/vitrines/' || pg_temp.v(1) || '/donnees-test-banniere-compagnons.jpg', '#a88a4c',
   jsonb_build_object('zone', 'Haute-Savoie et Savoie',
     'bureau', jsonb_build_array(jsonb_build_object('nom', 'Camille Durand', 'role', 'Présidente'),
                                 jsonb_build_object('nom', 'Lucas Martin', 'role', 'Trésorier'),
                                 jsonb_build_object('nom', 'Léa Robert', 'role', 'Secrétaire')),
     'email_contact', 'contact@forgerole-test.invalid', 'adhesion_url', 'https://www.helloasso.com/associations/exemple',
     'discord_url', 'https://discord.gg/exemple-compagnons',
     'photos', jsonb_build_array('forge/vitrines/' || pg_temp.v(1) || '/donnees-test-vitrine-compagnons-1.jpg'),
     'liens', jsonb_build_array(jsonb_build_object('libelle', 'Instagram', 'url', 'https://instagram.com/exemple'))),
   true, now() - interval '100 days', now() - interval '110 days'),
  (pg_temp.v(2), 'Rouages & Vapeur', 'rouages-et-vapeur', 'association', 'association', 'Saint-Étienne',
   'Collectif steampunk : GN, ateliers et conventions',
   E'Rouages & Vapeur rassemble des passionnés d''**uchronie victorienne**. Nous avons créé *La Nuit des Automates* en 2026 et préparons sa suite.\n\nAteliers de fabrication d''accessoires (laiton, cuir, électronique simple) tous les mois.',
   'https://rouages-vapeur.example', 'forge/vitrines/' || pg_temp.v(2) || '/donnees-test-logo-rouages.png',
   'forge/vitrines/' || pg_temp.v(2) || '/donnees-test-banniere-rouages.jpg', '#c48a45',
   jsonb_build_object('zone', 'Loire, Rhône, Auvergne',
     'bureau', jsonb_build_array(jsonb_build_object('nom', 'Raphaël Girard', 'role', 'Président')),
     'email_contact', 'bonjour@forgerole-test.invalid', 'adhesion_url', 'https://www.helloasso.com/associations/exemple-rouages'),
   true, now() - interval '200 days', now() - interval '250 days'),
  (pg_temp.v(3), 'Atelier Fer & Cuir', 'atelier-fer-et-cuir', 'partenaire', 'artisan', 'Lyon',
   'Armures et accessoires en cuir, sur mesure',
   E'Ceintures, bracelets, sacoches et pièces d''armure **façonnées à la main**.\n\nRéparations express sur les GN où nous tenons un stand.',
   'https://fer-et-cuir.example', 'forge/vitrines/' || pg_temp.v(3) || '/donnees-test-logo-atelier.png',
   'forge/vitrines/' || pg_temp.v(3) || '/donnees-test-banniere-atelier.jpg', '#c96a2e',
   jsonb_build_object('zone', 'Auvergne-Rhône-Alpes, envoi partout en France',
     'photos', jsonb_build_array('forge/vitrines/' || pg_temp.v(3) || '/donnees-test-vitrine-atelier-1.jpg',
                                 'forge/vitrines/' || pg_temp.v(3) || '/donnees-test-vitrine-atelier-2.jpg'),
     'evenements', jsonb_build_array(
       jsonb_build_object('titre', 'Fête médiévale de Pérouges', 'type', 'fete', 'date_debut', (current_date + 120)::text,
                          'date_fin', (current_date + 121)::text, 'lieu', 'Pérouges (01)', 'description', 'Stand et démonstrations de forge.'),
       jsonb_build_object('titre', 'Salon du GN de Lyon', 'type', 'salon', 'date_debut', (current_date + 45)::text, 'lieu', 'Lyon (69)', 'url', 'https://salon-gn.example'))),
   false, now() - interval '80 days', now() - interval '90 days'),
  (pg_temp.v(4), 'Les Fils de Brume', 'les-fils-de-brume', 'partenaire', 'costumier', 'Nantes',
   'Costumes de GN, création et location',
   E'Création et **location de costumes** pour joueurs et PNJ, de la cape de voyage à la robe de bal.\n\nForfaits PNJ pour les associations.',
   'https://fils-de-brume.example', 'forge/vitrines/' || pg_temp.v(4) || '/donnees-test-logo-brume.png',
   'forge/vitrines/' || pg_temp.v(4) || '/donnees-test-banniere-brume.jpg', '#b8a0d8',
   jsonb_build_object('zone', 'Grand Ouest',
     'evenements', jsonb_build_array(
       jsonb_build_object('titre', 'Marché de Noël féerique', 'type', 'marche', 'date_debut', (current_date + 5)::text, 'lieu', 'Nantes (44)'),
       jsonb_build_object('titre', 'Le Bal des Lucioles', 'type', 'gn', 'date_debut', (current_date + 25)::text, 'lieu', 'Forêt du Gâvre (44)', 'description', 'Location de costumes féeriques sur place.'))),
   false, now() - interval '60 days', now() - interval '70 days'),
  (pg_temp.v(5), 'Domaine des Trois Chênes', 'domaine-des-trois-chenes', 'partenaire', 'lieu', 'Ardèche',
   'Château et forêt pour GN jusqu''à 120 joueurs',
   E'Bâtiments médiévaux, **40 hectares de bois**, couchage en dur pour 80 personnes et cuisine collective.',
   'https://trois-chenes.example', 'forge/vitrines/' || pg_temp.v(5) || '/donnees-test-logo-chenes.png',
   'forge/vitrines/' || pg_temp.v(5) || '/donnees-test-banniere-chenes.jpg', '#9ab86a',
   jsonb_build_object('zone', 'Ardèche, Drôme'), false, now() - interval '50 days', now() - interval '55 days'),
  (pg_temp.v(6), 'La Taverne du Rôliste', 'la-taverne-du-roliste', 'partenaire', 'boutique', 'Lille',
   'Boutique de jeux, armes en mousse et maquillage',
   E'Armes en mousse, latex, maquillage FX et petit matériel de GN. **Remise de 10 %** pour les associations.',
   'https://taverne-roliste.example', 'forge/vitrines/' || pg_temp.v(6) || '/donnees-test-logo-taverne.png',
   'forge/vitrines/' || pg_temp.v(6) || '/donnees-test-banniere-taverne.jpg', '#d9a441',
   '{}'::jsonb, false, now() - interval '40 days', now() - interval '45 days');

insert into public.vitrine_gerants (vitrine_id, user_id) values
  (pg_temp.v(1), pg_temp.u(1)), (pg_temp.v(2), pg_temp.u(14)), (pg_temp.v(3), pg_temp.u(10)), (pg_temp.v(4), pg_temp.u(18));

-- modifications en attente : l'Atelier a soumis une nouvelle accroche et un événement (à valider par l'admin) ;
-- Les Fils de Brume ont vu une modification refusée (motif visible dans Ma vitrine)
insert into public.vitrine_brouillons (vitrine_id, donnees, statut, soumis_le, soumis_par, updated_par)
select pg_temp.v(3), public.vitrine_en_ligne(pg_temp.v(3)) || jsonb_build_object(
  'accroche', 'Armures, sacoches et accessoires en cuir, sur mesure depuis 2012',
  'contenu', (public.vitrine_en_ligne(pg_temp.v(3)) -> 'contenu') || jsonb_build_object(
    'liens', jsonb_build_array(jsonb_build_object('libelle', 'Instagram', 'url', 'https://instagram.com/exemple-fer-cuir')),
    'evenements', (public.vitrine_en_ligne(pg_temp.v(3)) #> '{contenu,evenements}') || jsonb_build_array(
      jsonb_build_object('titre', 'Les Ombres de Valmont', 'type', 'gn', 'date_debut', (current_date + 60)::text,
                         'lieu', 'Stand sur le camp', 'description', 'Réparations et retouches pendant le jeu.')))),
  'soumis', now() - interval '1 day', pg_temp.u(10), pg_temp.u(10);
insert into public.vitrine_brouillons (vitrine_id, donnees, statut, motif_refus, soumis_le, soumis_par, traite_le, updated_par)
select pg_temp.v(4), public.vitrine_en_ligne(pg_temp.v(4)) || jsonb_build_object('accroche', 'LES MEILLEURS COSTUMES DE FRANCE !!! PROMO -50 %'),
  'refuse', 'Merci d''éviter les majuscules et les promotions dans l''accroche : décrivez simplement votre activité.',
  now() - interval '6 days', pg_temp.u(18), now() - interval '5 days', pg_temp.u(18);

-- abonnements (affichés si l'interrupteur « abonnements » est allumé dans Réglages du site)
insert into public.abonnements (vitrine_id, formule, montant, debut, fin, encart, paye_le, note) values
  (pg_temp.v(3), 'Encart annuel', 60, current_date - 345, current_date + 20, true, current_date - 346, 'Commande HelloAsso fictive n° 1042'),
  (pg_temp.v(4), 'Encart annuel', 60, current_date - 380, current_date - 15, true, current_date - 381, 'Non renouvelé'),
  (pg_temp.v(1), 'Adhésion association', 20, current_date - 60, current_date + 305, false, current_date - 60, null);
-- encart offert sans abonnement (réglé à la main par l'admin)
update public.partenaires set encart_jusqu_au = current_date + 90 where id = pg_temp.v(5);

-- ---------------------------------------------------------------------
--  3. Les GN
-- ---------------------------------------------------------------------
insert into public.gns (id, slug, nom, sous_titre, statut, date_debut, date_fin, lieu, presentation, infos_pratiques,
                        points_competences, places_max, places_pnj, prix_joueur, prix_pnj, billetterie_url, inscription_mode,
                        age_min, accent, ambiance, logo_chemin, banniere_chemin, modules, association_id, champs_fiche, created_at)
values
  -- A. Publié, presque tous les modules : le GN « vitrine » pour tout essayer
  (pg_temp.g(1), 'ombres-de-valmont', 'Les Ombres de Valmont', 'GN d''enquête gothique', 'brouillon',
   current_date + 60, current_date + 62, 'Manoir de Valmont, Angers (fictif)',
   E'Un manoir isolé, une famille rongée par ses secrets, et **une nuit** pour découvrir qui a tué le vieux comte.\n\n## L''univers\n1888. Le comte Aurèle de Valmont est retrouvé mort dans sa bibliothèque, la veille de la lecture de son testament. Héritiers, domestiques et enquêteurs se retrouvent enfermés au manoir par la tempête.\n\n## Ce qui vous attend\n- Une enquête à indices cachés dans tout le manoir\n- Des secrets de famille et une ||société secrète||\n- Du jeu d''ambiance à la bougie\n\n> « Dans cette maison, même les murs ont des oreilles. »',
   E'**Arrivée** le vendredi à partir de 17 h, fin du jeu le dimanche à midi.\n\nRepas compris, couchage en dortoir ou en chambre. Voir la page *Venir au GN* une fois inscrit.',
   10, 20, 6, '95 €', 'Gratuit', 'https://www.helloasso.com/associations/exemple/evenements/valmont', 'directe',
   16, '#a0522d', 'brume', pg_temp.g(1) || '/apparence/donnees-test-logo-valmont.png', pg_temp.g(1) || '/apparence/donnees-test-banniere-valmont.jpg',
   '{"liens": true, "paiements": true, "logistique": true, "trombi": true, "envois": true, "dotations": true, "partenaires": true}'::jsonb,
   pg_temp.v(1),
   '[{"cle": "concept", "libelle": "Concept en une phrase", "type": "texte", "obligatoire": true},
     {"cle": "description", "libelle": "Histoire, caractère, envies de jeu", "type": "long", "obligatoire": true},
     {"cle": "origine", "libelle": "Origine sociale", "type": "choix", "options": "Noblesse, Bourgeoisie, Peuple, Inconnue"},
     {"cle": "peur", "libelle": "Ce que votre perso redoute le plus", "type": "texte", "aide": "Une peur, un secret, une personne…"}]'::jsonb,
   now() - interval '100 days'),
  -- B. Publié et complet, avec liste d'attente et groupes d'amis
  (pg_temp.g(2), 'le-bal-des-lucioles', 'Le Bal des Lucioles', 'GN féerique en forêt', 'brouillon',
   current_date + 25, current_date + 26, 'Forêt du Gâvre (fictif)',
   E'Une fois l''an, au cœur de la forêt, les **Cours de la Nuit** se réunissent pour le Bal des Lucioles.\n\nLes humains invités n''en reviennent jamais tout à fait les mêmes. Un GN court (un week-end), centré sur les promesses, les masques et la danse.\n\n-# Petit GN de 6 joueurs : les places partent vite.',
   E'Tenue de bal conseillée, masque fourni. Pique-nique du samedi midi à apporter.',
   10, 6, 2, '45 €', '15 €', null, 'directe',
   18, '#9ec85a', 'foret', pg_temp.g(2) || '/apparence/donnees-test-logo-lucioles.png', pg_temp.g(2) || '/apparence/donnees-test-banniere-lucioles.jpg',
   '{"attente": true, "tablees": true, "competences": false, "securite": false, "groupes": false}'::jsonb, null, null,
   now() - interval '70 days'),
  -- C. Brouillon (visible des seuls orgas) : pour essayer l'assistant « GN prêt » et la publication
  (pg_temp.g(3), 'cendres-du-nord', 'Les Cendres du Nord', 'GN viking (en préparation)', 'brouillon',
   current_date + 200, current_date + 203, 'Domaine des Trois Chênes (fictif)',
   E'Le Jarl est mort, la glace avance, et les clans se réunissent au **Thing** pour choisir qui mènera le peuple vers le sud.\n\n*Présentation à compléter.*',
   null, 12, 40, 10, '140 €', '40 €', null, 'directe',
   null, '#c96a2e', 'braise', pg_temp.g(3) || '/apparence/donnees-test-logo-cendres.png', pg_temp.g(3) || '/apparence/donnees-test-banniere-cendres.jpg',
   '{}'::jsonb, pg_temp.v(1), null, now() - interval '20 days'),
  -- D. Passé et archivé : retours, page souvenir, statut vivant/mort des persos
  (pg_temp.g(4), 'la-nuit-des-automates', 'La Nuit des Automates', 'GN steampunk', 'archive',
   current_date - 95, current_date - 93, 'Ancienne manufacture, Saint-Étienne (fictif)',
   E'Paris, 1899 : l''**Exposition des Merveilles** ouvre ses portes pour une seule nuit. Inventeurs, mécènes et espions s''y disputent le secret des automates pensants.',
   null, 12, 30, 8, '80 €', 'Gratuit', null, 'directe',
   null, '#c48a45', 'braise', pg_temp.g(4) || '/apparence/donnees-test-logo-automates.png', pg_temp.g(4) || '/apparence/donnees-test-banniere-automates.jpg',
   '{"retours": true, "souvenir": true, "trombi": true}'::jsonb, pg_temp.v(2), null, now() - interval '240 days'),
  -- E. Suite du GN passé, inscription par code ou invitation : reprise des persos vivants (+5 ans)
  (pg_temp.g(5), 'le-retour-des-automates', 'Le Retour des Automates', 'GN steampunk, suite de La Nuit des Automates', 'brouillon',
   current_date + 150, current_date + 152, 'Ancienne manufacture, Saint-Étienne (fictif)',
   E'Cinq ans ont passé depuis la Nuit des Automates. Les machines pensantes ont disparu… **presque toutes**.\n\nLes personnages vivants de la première nuit peuvent être repris : ils ont vieilli de 5 ans.',
   null, 12, 30, 8, '85 €', 'Gratuit', null, 'invitation',
   null, '#6f8fb0', 'nuit', pg_temp.g(5) || '/apparence/donnees-test-logo-retour.png', pg_temp.g(5) || '/apparence/donnees-test-banniere-retour.jpg',
   '{"trombi": true}'::jsonb, pg_temp.v(2), null, now() - interval '15 days');
update public.gns set suite_de = pg_temp.g(4), annees_ecoulees = 5 where id = pg_temp.g(5);
insert into public.gn_codes (gn_id, code) values (pg_temp.g(5), 'ENGRENAGE');
insert into public.gn_discord (gn_id, url, public) values
  (pg_temp.g(1), 'https://discord.gg/exemple-valmont', false),
  (pg_temp.g(2), 'https://discord.gg/exemple-lucioles', true);

-- ---------------------------------------------------------------------
--  4. Règles : archétypes, compétences, tâches
-- ---------------------------------------------------------------------
insert into public.archetypes (id, gn_id, nom, description) values
  (pg_temp.a(1), pg_temp.g(1), 'Enquêteur', 'Fouille, interroge, recoupe les indices.'),
  (pg_temp.a(2), pg_temp.g(1), 'Héritier', 'Membre de la famille, avec des secrets à protéger.'),
  (pg_temp.a(3), pg_temp.g(1), 'Domestique', 'Connaît chaque couloir du manoir et tout ce qui s''y murmure.'),
  (pg_temp.a(4), pg_temp.g(3), 'Guerrier', 'Défend le clan, l''épée à la main.'),
  (pg_temp.a(5), pg_temp.g(3), 'Völva', 'Voyante qui lit les runes et parle aux esprits.'),
  (pg_temp.a(6), pg_temp.g(4), 'Inventeur', 'Construit, répare et sabote les machines.'),
  (pg_temp.a(7), pg_temp.g(4), 'Mécène', 'Finance, intrigue et achète les secrets.'),
  (pg_temp.a(8), pg_temp.g(5), 'Inventeur', 'Construit, répare et sabote les machines.'),
  (pg_temp.a(9), pg_temp.g(5), 'Mécène', 'Finance, intrigue et achète les secrets.');
insert into public.competences (id, gn_id, nom, cout, archetype_id, description, effet) values
  (pg_temp.c(1), pg_temp.g(1), 'Observation', 2, null, 'Repérer un détail anormal dans une pièce.', 'Demandez à un orga ce qui cloche dans la pièce où vous êtes.'),
  (pg_temp.c(2), pg_temp.g(1), 'Interrogatoire', 3, pg_temp.a(1), 'Obliger quelqu''un à répondre.', 'La cible répond par oui ou par non à une question, sans mentir.'),
  (pg_temp.c(3), pg_temp.g(1), 'Généalogie', 2, pg_temp.a(2), 'Connaître les liens cachés de la famille.', 'Recevez l''arbre généalogique secret au début du jeu.'),
  (pg_temp.c(4), pg_temp.g(1), 'Crochetage', 3, null, 'Ouvrir une serrure simple.', 'Ouvrez les serrures marquées d''une pastille verte.'),
  (pg_temp.c(5), pg_temp.g(1), 'Discrétion', 2, pg_temp.a(3), 'Passer inaperçu.', 'Main levée, poing fermé : on ne vous voit pas tant que vous ne parlez pas.'),
  (pg_temp.c(6), pg_temp.g(1), 'Premiers soins', 1, null, 'Gestes qui sauvent.', 'Relevez une personne à terre après 1 minute de soins.'),
  (pg_temp.c(7), pg_temp.g(1), 'Déduction', 4, pg_temp.a(1), 'Relier les indices entre eux.', 'Une fois par jour, un orga vous confirme si deux indices sont liés.'),
  (pg_temp.c(8), pg_temp.g(3), 'Combat au bouclier', 2, pg_temp.a(4), 'Mur de boucliers.', 'Bloque les coups portés de face.'),
  (pg_temp.c(9), pg_temp.g(3), 'Lecture des runes', 3, pg_temp.a(5), 'Interroger le destin.', 'Une fois par jour, tirez une rune auprès d''un orga.'),
  (pg_temp.c(10), pg_temp.g(4), 'Mécanique', 2, pg_temp.a(6), 'Réparer un automate.', null),
  (pg_temp.c(11), pg_temp.g(4), 'Négoce', 2, pg_temp.a(7), 'Acheter ce qui ne se vend pas.', null),
  (pg_temp.c(12), pg_temp.g(5), 'Mécanique', 2, pg_temp.a(8), 'Réparer un automate.', null),
  (pg_temp.c(13), pg_temp.g(5), 'Négoce', 2, pg_temp.a(9), 'Acheter ce qui ne se vend pas.', null);
update public.competences set prerequis_id = pg_temp.c(1) where id = pg_temp.c(7);

insert into public.taches (gn_id, ordre, titre, verification, description, echeance) values
  (pg_temp.g(1), 1, 'Compléter mon profil', 'profil_complet', 'Téléphone et contact d''urgence.', null),
  (pg_temp.g(1), 2, 'Faire valider mon inscription', 'inscription_validee', 'Un orga vérifie vos informations.', null),
  (pg_temp.g(1), 3, 'Envoyer ma fiche aux orgas', 'fiche_envoyee', 'Choisissez vos compétences puis « Envoyer aux ORGA ».', current_date + 20),
  (pg_temp.g(1), 4, 'Obtenir la validation de ma fiche', 'fiche_validee', 'Votre référent puis un ORGA+ la valident.', current_date + 30),
  (pg_temp.g(1), 5, 'Lire mon BG', 'bg_recu', 'Il apparaît dans « Mon BG » après validation.', null),
  (pg_temp.g(1), 6, 'Remplir « Venir au GN »', 'logistique_remplie', 'Arrivée, repas, couchage, covoiturage.', current_date + 46),
  (pg_temp.g(1), 7, 'Lire les règles du jeu', 'manuelle', 'Le PDF est dans les documents du GN.', current_date + 3),
  (pg_temp.g(1), 8, 'Préparer mon costume', 'manuelle', 'Inspirations : fin XIXe, sombre, élégant.', current_date + 55),
  (pg_temp.g(2), 1, 'Compléter mon profil', 'profil_complet', null, null),
  (pg_temp.g(2), 2, 'Envoyer ma fiche', 'fiche_envoyee', null, current_date + 10),
  (pg_temp.g(2), 3, 'Trouver mon masque', 'manuelle', 'Ou empruntez-en un à l''accueil.', current_date + 20),
  (pg_temp.g(5), 1, 'Compléter mon profil', 'profil_complet', null, null),
  (pg_temp.g(5), 2, 'Reprendre ou créer mon personnage', 'fiche_envoyee', 'Les persos vivants de la Nuit des Automates peuvent être importés.', current_date + 90);

-- ---------------------------------------------------------------------
--  5. Inscriptions (rôles, validations, liste d'attente)
-- ---------------------------------------------------------------------
insert into public.participations (gn_id, user_id, role, inscription_valide_le, inscription_valide_par, liste_attente, droits, trombi_accord, created_at, remarques_gn) values
  -- Valmont : 1 ORGA+, 2 ORGA aux droits différents, 7 joueurs, 2 PNJ
  (pg_temp.g(1), pg_temp.u(1), 'mjplus', null, null, false, '{}', true, now() - interval '100 days', null),
  (pg_temp.g(1), pg_temp.u(2), 'mj', null, null, false, '{"tous_joueurs": true, "questions": true, "annonces": true}', true, now() - interval '95 days', null),
  (pg_temp.g(1), pg_temp.u(3), 'mj', null, null, false, '{"inscriptions": true, "paiements": true, "dotations": true, "groupes": true}', false, now() - interval '90 days', null),
  (pg_temp.g(1), pg_temp.u(4), 'joueur', now() - interval '40 days', pg_temp.u(1), false, '{}', true, now() - interval '45 days', null),
  (pg_temp.g(1), pg_temp.u(5), 'joueur', now() - interval '30 days', pg_temp.u(3), false, '{}', false, now() - interval '35 days', 'Arrivera le samedi matin si son train a du retard.'),
  (pg_temp.g(1), pg_temp.u(6), 'joueur', now() - interval '28 days', pg_temp.u(3), false, '{}', true, now() - interval '33 days', null),
  (pg_temp.g(1), pg_temp.u(7), 'joueur', now() - interval '25 days', pg_temp.u(1), false, '{}', true, now() - interval '30 days', null),
  (pg_temp.g(1), pg_temp.u(8), 'joueur', now() - interval '15 days', pg_temp.u(1), false, '{}', false, now() - interval '20 days', 'Mineur : autorisation parentale demandée.'),
  (pg_temp.g(1), pg_temp.u(9), 'joueur', null, null, false, '{}', false, now() - interval '2 days', null),
  (pg_temp.g(1), pg_temp.u(10), 'joueur', now() - interval '10 days', pg_temp.u(3), false, '{}', true, now() - interval '12 days', null),
  (pg_temp.g(1), pg_temp.u(11), 'pnj', now() - interval '20 days', pg_temp.u(1), false, '{}', true, now() - interval '22 days', null),
  (pg_temp.g(1), pg_temp.u(12), 'pnj', now() - interval '18 days', pg_temp.u(1), false, '{}', false, now() - interval '19 days', null),
  -- Lucioles : 6 places, toutes prises ; 2 personnes en liste d'attente (par ordre d'arrivée) ; 1 PNJ
  (pg_temp.g(2), pg_temp.u(13), 'mjplus', null, null, false, '{}', true, now() - interval '70 days', null),
  (pg_temp.g(2), pg_temp.u(4), 'joueur', now() - interval '50 days', pg_temp.u(13), false, '{}', true, now() - interval '55 days', null),
  (pg_temp.g(2), pg_temp.u(5), 'joueur', now() - interval '48 days', pg_temp.u(13), false, '{}', false, now() - interval '52 days', null),
  (pg_temp.g(2), pg_temp.u(7), 'joueur', now() - interval '47 days', pg_temp.u(13), false, '{}', true, now() - interval '50 days', null),
  (pg_temp.g(2), pg_temp.u(10), 'joueur', now() - interval '40 days', pg_temp.u(13), false, '{}', true, now() - interval '42 days', null),
  (pg_temp.g(2), pg_temp.u(15), 'joueur', now() - interval '35 days', pg_temp.u(13), false, '{}', true, now() - interval '38 days', null),
  (pg_temp.g(2), pg_temp.u(16), 'joueur', now() - interval '30 days', pg_temp.u(13), false, '{}', true, now() - interval '31 days', null),
  (pg_temp.g(2), pg_temp.u(9), 'joueur', null, null, true, '{}', false, now() - interval '6 days', null),
  (pg_temp.g(2), pg_temp.u(17), 'joueur', null, null, true, '{}', false, now() - interval '3 days', null),
  (pg_temp.g(2), pg_temp.u(11), 'pnj', now() - interval '20 days', pg_temp.u(13), false, '{}', true, now() - interval '21 days', null),
  -- Cendres du Nord (brouillon) : l'équipe seulement
  (pg_temp.g(3), pg_temp.u(1), 'mjplus', null, null, false, '{}', false, now() - interval '20 days', null),
  (pg_temp.g(3), pg_temp.u(3), 'mj', null, null, false, '{"regles": true}', false, now() - interval '18 days', null),
  -- Nuit des Automates (passé)
  (pg_temp.g(4), pg_temp.u(14), 'mjplus', null, null, false, '{}', true, now() - interval '240 days', null),
  (pg_temp.g(4), pg_temp.u(4), 'joueur', now() - interval '160 days', pg_temp.u(14), false, '{}', true, now() - interval '170 days', null),
  (pg_temp.g(4), pg_temp.u(6), 'joueur', now() - interval '150 days', pg_temp.u(14), false, '{}', true, now() - interval '160 days', null),
  (pg_temp.g(4), pg_temp.u(13), 'joueur', now() - interval '150 days', pg_temp.u(14), false, '{}', true, now() - interval '155 days', null),
  (pg_temp.g(4), pg_temp.u(15), 'joueur', now() - interval '140 days', pg_temp.u(14), false, '{}', false, now() - interval '150 days', null),
  (pg_temp.g(4), pg_temp.u(12), 'pnj', now() - interval '130 days', pg_temp.u(14), false, '{}', true, now() - interval '135 days', null),
  -- Retour des Automates (suite, sur code ENGRENAGE ou invitation)
  (pg_temp.g(5), pg_temp.u(14), 'mjplus', null, null, false, '{}', true, now() - interval '15 days', null),
  (pg_temp.g(5), pg_temp.u(4), 'joueur', now() - interval '8 days', pg_temp.u(14), false, '{}', true, now() - interval '10 days', null),
  (pg_temp.g(5), pg_temp.u(15), 'joueur', null, null, false, '{}', false, now() - interval '4 days', null);

insert into public.referents (gn_id, joueur_id, mj_id) values
  (pg_temp.g(1), pg_temp.u(4), pg_temp.u(2)), (pg_temp.g(1), pg_temp.u(5), pg_temp.u(2)), (pg_temp.g(1), pg_temp.u(6), pg_temp.u(2)),
  (pg_temp.g(1), pg_temp.u(7), pg_temp.u(3)), (pg_temp.g(1), pg_temp.u(8), pg_temp.u(3)), (pg_temp.g(1), pg_temp.u(10), pg_temp.u(3));

-- groupes et factions de Valmont (avant les annonces, documents et tâches qui les ciblent)
insert into public.groupes (id, gn_id, nom, genre, description, couleur, secret, membres_visibles, ordre) values
  (pg_temp.gr(1), pg_temp.g(1), 'Famille de Valmont', 'groupe', 'Les héritiers du comte, réunis pour la lecture du testament.', '#a0522d', false, true, 1),
  (pg_temp.gr(2), pg_temp.g(1), 'Domesticité', 'groupe', 'Ceux qui servent au manoir et en connaissent tous les couloirs.', '#6b8e23', false, true, 2),
  (pg_temp.gr(3), pg_temp.g(1), 'Les Enquêteurs', 'faction', 'Venus de la ville pour faire la lumière sur la mort du comte.', '#1e6091', false, false, 3),
  (pg_temp.gr(4), pg_temp.g(1), 'La Loge du Corbeau', 'faction', 'Société secrète qui se réunit sous le manoir depuis deux siècles.', '#6a3d9a', true, true, 4);
insert into public.groupe_membres (groupe_id, user_id, gn_id) values
  (pg_temp.gr(1), pg_temp.u(5), pg_temp.g(1)), (pg_temp.gr(1), pg_temp.u(6), pg_temp.g(1)),
  (pg_temp.gr(2), pg_temp.u(7), pg_temp.g(1)), (pg_temp.gr(2), pg_temp.u(8), pg_temp.g(1)), (pg_temp.gr(2), pg_temp.u(11), pg_temp.g(1)),
  (pg_temp.gr(3), pg_temp.u(4), pg_temp.g(1)), (pg_temp.gr(3), pg_temp.u(10), pg_temp.g(1)),
  (pg_temp.gr(4), pg_temp.u(7), pg_temp.g(1)), (pg_temp.gr(4), pg_temp.u(5), pg_temp.g(1)), (pg_temp.gr(4), pg_temp.u(12), pg_temp.g(1));
-- invitations envoyées par l'orga (import d'une liste) : une en attente, une utilisée
insert into public.invitations_gn (gn_id, email, prenom, nom, role, valider, invite_par, envoye_le, nb_envois, utilisee_par, utilisee_le) values
  (pg_temp.g(1), 'alice.invitee@forgerole-test.invalid', 'Alice', 'Invitée', 'joueur', true, pg_temp.u(1), now() - interval '4 days', 1, null, null),
  (pg_temp.g(1), 'bruno.renfort@forgerole-test.invalid', 'Bruno', 'Renfort', 'pnj', true, pg_temp.u(1), null, 0, null, null),
  (pg_temp.g(5), 'ines.bernard@forgerole-test.invalid', 'Inès', 'Bernard', 'joueur', true, pg_temp.u(14), now() - interval '12 days', 1, pg_temp.u(4), now() - interval '10 days'),
  (pg_temp.g(5), 'bastien.roux@forgerole-test.invalid', 'Bastien', 'Roux', 'joueur', false, pg_temp.u(14), now() - interval '2 days', 2, null, null);

-- ---------------------------------------------------------------------
--  6. Personnages, fiches PNJ, fiches secrètes des orgas
-- ---------------------------------------------------------------------
insert into public.personnages (id, gn_id, joueur_id, nom, concept, description, champs, statut, archetype_id, competences, sexe, age, vivant,
                                valide_referent_par, valide_referent_le, valide_mjplus_par, valide_mjplus_le, commentaire_mj, updated_at) values
  (pg_temp.p(1), pg_temp.g(1), pg_temp.u(4), 'Inspecteur Armand Vidal', 'Policier venu de la ville, qui ne croit pas aux fantômes',
   'Méthodique, têtu, hanté par une affaire classée il y a dix ans.', '{"origine": "Bourgeoisie", "peur": "Qu''on étouffe encore la vérité"}',
   'valide', pg_temp.a(1), jsonb_build_array(pg_temp.c(1), pg_temp.c(2), pg_temp.c(6)), 'homme', 42, true,
   pg_temp.u(2), now() - interval '20 days', pg_temp.u(1), now() - interval '19 days', 'Très beau perso, on a de quoi le nourrir !', now() - interval '19 days'),
  (pg_temp.p(2), pg_temp.g(1), pg_temp.u(5), 'Éloïse de Valmont', 'Nièce du comte, revenue pour l''héritage',
   'Charmante en public, prête à tout en privé.', '{"origine": "Noblesse", "peur": "Être déshéritée"}',
   'soumis', pg_temp.a(2), jsonb_build_array(pg_temp.c(3), pg_temp.c(4)), 'femme', 26, true,
   null, null, null, null, null, now() - interval '2 days'),
  (pg_temp.p(3), pg_temp.g(1), pg_temp.u(6), 'Basile Ferrand', 'Notaire de la famille', 'Il sait ce que dit le testament.',
   '{"origine": "Bourgeoisie"}', 'brouillon', null, jsonb_build_array(pg_temp.c(1)), 'homme', 58, true,
   null, null, null, null, null, now() - interval '9 days'),
  (pg_temp.p(4), pg_temp.g(1), pg_temp.u(7), 'Margot Lenoir', 'Cuisinière, et Sœur du Corbeau',
   'Douze ans au service du manoir. Rien ne lui échappe à l''office.', '{"origine": "Peuple", "peur": "Que son fils apprenne la vérité"}',
   'soumis', pg_temp.a(3), jsonb_build_array(pg_temp.c(5), pg_temp.c(6)), 'femme', 39, true,
   pg_temp.u(3), now() - interval '3 days', null, null, 'Validé de mon côté, à toi Camille.', now() - interval '3 days'),
  (pg_temp.p(5), pg_temp.g(1), pg_temp.u(8), 'Gaspard', 'Le petit commis', 'Curieux, il écoute aux portes.',
   '{"origine": "Peuple"}', 'valide', pg_temp.a(3), jsonb_build_array(pg_temp.c(5)), 'homme', 15, true,
   pg_temp.u(3), now() - interval '8 days', pg_temp.u(1), now() - interval '7 days', null, now() - interval '7 days'),
  (pg_temp.p(6), pg_temp.g(1), pg_temp.u(10), 'Professeur Aldric Morel', 'Occultiste invité par le comte', 'Spécialiste des sociétés secrètes.',
   '{"origine": "Inconnue"}', 'brouillon', pg_temp.a(1), '[]', 'non_genre', 50, true,
   null, null, null, null, null, now() - interval '1 day'),
  (pg_temp.p(7), pg_temp.g(2), pg_temp.u(4), 'Ondine des Saules', 'Humaine invitée qui a déjà fait une promesse', null,
   '{}', 'valide', null, '[]', 'femme', 23, true, pg_temp.u(13), now() - interval '10 days', pg_temp.u(13), now() - interval '10 days', null, now() - interval '10 days'),
  (pg_temp.p(8), pg_temp.g(2), pg_temp.u(7), 'Mirelle', 'Luciole messagère de la Cour d''Été', null,
   '{}', 'soumis', null, '[]', 'femme', null, true, null, null, null, null, null, now() - interval '4 days'),
  (pg_temp.p(9), pg_temp.g(2), pg_temp.u(15), 'Sire Ronce', 'Chevalier de la Cour des Ronces', null,
   '{}', 'brouillon', null, '[]', 'homme', null, true, null, null, null, null, null, now() - interval '6 days'),
  -- Nuit des Automates : statuts finaux fixés à la clôture (vivant ou mort)
  (pg_temp.p(10), pg_temp.g(4), pg_temp.u(4), 'Célestine Brévan', 'Mécanicienne de génie', 'Son automate a gagné le grand prix.',
   '{}', 'valide', pg_temp.a(6), jsonb_build_array(pg_temp.c(10)), 'femme', 31, true,
   pg_temp.u(14), now() - interval '120 days', pg_temp.u(14), now() - interval '120 days', null, now() - interval '92 days'),
  (pg_temp.p(11), pg_temp.g(4), pg_temp.u(6), 'Corentin Fauche', 'Espion de la Couronne', 'Démasqué à l''aube.',
   '{}', 'valide', pg_temp.a(7), jsonb_build_array(pg_temp.c(11)), 'homme', 45, false,
   pg_temp.u(14), now() - interval '118 days', pg_temp.u(14), now() - interval '118 days', 'Mort héroïque dans la salle des machines.', now() - interval '92 days'),
  (pg_temp.p(12), pg_temp.g(4), pg_temp.u(13), 'Lady Opaline Vance', 'Mécène excentrique', null,
   '{}', 'valide', pg_temp.a(7), jsonb_build_array(pg_temp.c(11)), 'femme', 52, true,
   pg_temp.u(14), now() - interval '115 days', pg_temp.u(14), now() - interval '115 days', null, now() - interval '92 days'),
  (pg_temp.p(13), pg_temp.g(4), pg_temp.u(15), 'Octave Rivet', 'Apprenti horloger', null,
   '{}', 'valide', pg_temp.a(6), jsonb_build_array(pg_temp.c(10)), 'homme', 19, true,
   pg_temp.u(14), now() - interval '110 days', pg_temp.u(14), now() - interval '110 days', null, now() - interval '92 days');
-- Retour des Automates : Inès a repris Célestine (5 ans de plus) ; Yanis peut encore importer Octave
insert into public.personnages (id, gn_id, joueur_id, nom, concept, description, statut, archetype_id, competences, sexe, age, vivant, importe_de, updated_at)
values (pg_temp.p(14), pg_temp.g(5), pg_temp.u(4), 'Célestine Brévan', 'Mécanicienne de génie', 'Son automate a gagné le grand prix.',
        'brouillon', pg_temp.a(8), jsonb_build_array(pg_temp.c(12)), 'femme', 36, true, pg_temp.p(10), now() - interval '9 days');

insert into public.fiches_pnj (gn_id, user_id, champs) values
  (pg_temp.g(1), pg_temp.u(11), '{"disponibilites": "Tout le week-end", "roles": "Rôles parlants, domestiques, un fantôme si possible !", "experience": "Une dizaine de GN comme PNJ", "costume": "Tenue de cuisinière, tablier, bonnet", "limites": "Pas de course de nuit (genou fragile)"}'),
  (pg_temp.g(1), pg_temp.u(12), '{"disponibilites": "Samedi seulement", "roles": "Combat, figuration", "experience": "Débutant", "costume": "Costume noir", "limites": ""}'),
  (pg_temp.g(2), pg_temp.u(11), '{"disponibilites": "Tout le week-end", "roles": "Créatures de la forêt", "experience": "Une dizaine de GN", "costume": "Ailes et maquillage", "limites": ""}');

insert into public.secrets_mj (gn_id, joueur_id, annees_vie, traits_secrets, notes, note_points) values
  (pg_temp.g(1), pg_temp.u(4), null, 'Est le demi-frère caché d''Éloïse (il l''ignore).', 'Lui glisser la lettre de Rose samedi soir.', null),
  (pg_temp.g(1), pg_temp.u(7), null, 'Membre de la Loge du Corbeau.', 'Clé de la crypte remise au début du jeu.', '+2 points accordés pour le costume'),
  (pg_temp.g(1), pg_temp.u(5), null, 'A falsifié une page du testament.', null, null);

-- ---------------------------------------------------------------------
--  7. Fichiers : BG, documents publics, documents internes, documents envoyés
-- ---------------------------------------------------------------------
insert into public.bg_fichiers (gn_id, joueur_id, nom, chemin, valide_referent_par, valide_referent_le, valide_mjplus_par, valide_mjplus_le, created_at) values
  (pg_temp.g(1), pg_temp.u(4), 'BG Armand Vidal.pdf', pg_temp.g(1) || '/' || pg_temp.u(4) || '/donnees-test-bg-ines.pdf',
   pg_temp.u(2), now() - interval '14 days', pg_temp.u(1), now() - interval '13 days', now() - interval '15 days'),
  (pg_temp.g(1), pg_temp.u(7), 'BG Margot Lenoir.pdf', pg_temp.g(1) || '/' || pg_temp.u(7) || '/donnees-test-bg-chloe.pdf',
   pg_temp.u(3), now() - interval '2 days', null, null, now() - interval '2 days'),
  (pg_temp.g(4), pg_temp.u(4), 'BG Célestine Brévan.pdf', pg_temp.g(4) || '/' || pg_temp.u(4) || '/donnees-test-bg-automates-ines.pdf',
   pg_temp.u(14), now() - interval '110 days', pg_temp.u(14), now() - interval '110 days', now() - interval '112 days');

insert into public.documents (gn_id, titre, description, nom, chemin, cible_groupes, created_at) values
  (pg_temp.g(1), 'Règles du jeu', 'À lire avant de venir : indices, compétences, sécurité.', 'Règles Valmont.pdf',
   pg_temp.g(1) || '/donnees-test-regles-valmont.pdf', null, now() - interval '60 days'),
  (pg_temp.g(1), 'Rituel de la Loge', 'Réservé aux membres de la Loge du Corbeau.', 'Rituel de la Loge.pdf',
   pg_temp.g(1) || '/groupes/donnees-test-rituel-loge.pdf', array[pg_temp.gr(4)], now() - interval '10 days'),
  (pg_temp.g(2), 'Livret du joueur', 'L''univers du Bal et les promesses.', 'Livret Lucioles.pdf',
   pg_temp.g(2) || '/donnees-test-reglement-lucioles.pdf', null, now() - interval '40 days');

insert into public.mj_fichiers (gn_id, categorie, titre, description, nom, chemin, auteur, created_at) values
  (pg_temp.g(1), 'Scénario', 'Plan du manoir', 'Pièces, indices et accès (document interne).', 'Plan du manoir.pdf',
   pg_temp.g(1) || '/scenario/donnees-test-plan-manoir.pdf', 'Camille Durand', now() - interval '50 days');

insert into public.documents_demandes (id, gn_id, titre, consigne, pour, obligatoire, echeance, ordre) values
  (pg_temp.c(101), pg_temp.g(1), 'Autorisation parentale', 'Signée par un parent ou tuteur, en PDF ou en photo.', 'mineurs', true, current_date + 30, 1),
  (pg_temp.c(102), pg_temp.g(1), 'Photo pour le trombinoscope', 'Une photo de vous en costume, si vous le souhaitez.', 'tous', false, current_date + 50, 2);
insert into public.documents_recus (demande_id, gn_id, user_id, nom, chemin, statut, depose_le) values
  (pg_temp.c(101), pg_temp.g(1), pg_temp.u(8), 'Autorisation Théo.pdf', pg_temp.g(1) || '/envois/' || pg_temp.u(8) || '/donnees-test-autorisation-theo.pdf', 'recu', now() - interval '1 day');

-- ---------------------------------------------------------------------
--  8. Équipe publique, FAQ, annonces (Markdown), lettres d'infos
-- ---------------------------------------------------------------------
insert into public.equipe (gn_id, nom, role_orga, bio, photo_chemin, ordre) values
  (pg_temp.g(1), 'Camille Durand', 'Scénario et coordination', 'Organise des GN depuis 2012. Aime les manoirs qui grincent.', pg_temp.g(1) || '/equipe/donnees-test-avatar-camille.jpg', 1),
  (pg_temp.g(1), 'Lucas Martin', 'Référent joueurs, bien-être', 'Votre contact pour toute question avant et pendant le jeu.', pg_temp.g(1) || '/equipe/donnees-test-avatar-lucas.jpg', 2),
  (pg_temp.g(1), 'Léa Robert', 'Inscriptions et logistique', 'Elle sait où vous dormez (et ce que vous mangez).', pg_temp.g(1) || '/equipe/donnees-test-avatar-lea.jpg', 3),
  (pg_temp.g(2), 'Élodie Fontaine', 'Orga unique', 'Couturière, danseuse et conteuse.', pg_temp.g(2) || '/equipe/donnees-test-avatar-elodie.jpg', 1),
  (pg_temp.g(4), 'Raphaël Girard', 'Scénario et décors', 'Fabrique des automates en carton depuis l''enfance.', pg_temp.g(4) || '/equipe/donnees-test-avatar-raphael.jpg', 1);

insert into public.faq (gn_id, rubrique, question, reponse, ordre) values
  (pg_temp.g(1), 'Inscription', 'Puis-je venir à 16 ans ?', 'Oui, avec une **autorisation parentale** à déposer dans « Documents à envoyer ».', 0),
  (pg_temp.g(1), 'Inscription', 'Quand saurai-je si mon inscription est validée ?', 'Sous une semaine en général : vous recevez un e-mail dès qu''un orga l''a validée.', 1),
  (pg_temp.g(1), 'Sur place', 'Faut-il apporter son couchage ?', 'Oui : duvet et oreiller. Les lits sont fournis.', 2),
  (pg_temp.g(1), 'Sur place', 'Les repas sont-ils compris ?', 'Tous les repas du vendredi soir au dimanche midi. Indiquez votre régime dans votre profil.', 3),
  (pg_temp.g(2), 'Inscription', 'Le GN est complet, que faire ?', 'Inscrivez-vous en **liste d''attente** : les places libérées sont proposées par ordre d''arrivée.', 0),
  (pg_temp.g(2), 'Costume', 'Faut-il un costume de fée ?', 'Non ! Une tenue de soirée suffit pour les humains invités.', 1);

insert into public.annonces (gn_id, titre, contenu, cible_groupes, publie_le, created_at) values
  (pg_temp.g(1), 'Bienvenue au manoir !', E'Bonjour à toutes et à tous,\n\nLes inscriptions sont **ouvertes** ! Voici les prochaines étapes :\n1. Complétez votre profil\n2. Créez votre fiche de personnage\n3. Remplissez *Venir au GN* avant la date limite\n\nÀ bientôt dans les couloirs du manoir.\n— Camille', null, now() - interval '40 days', now() - interval '40 days'),
  (pg_temp.g(1), 'Les BG arrivent', E'Les premiers **BG** sont en ligne dans « Mon BG » pour les fiches validées.\n\n> Lisez-le bien : certains détails comptent plus qu''il n''y paraît.\n\nLe reste arrive d''ici deux semaines.', null, now() - interval '12 days', now() - interval '12 days'),
  (pg_temp.g(1), 'Réunion de la Loge', E'Frères et sœurs du Corbeau : rendez-vous dans la **crypte** à minuit, le premier soir. Venez masqués.\n\n||Le mot de passe est « Nevermore ».||', array[pg_temp.gr(4)], now() - interval '5 days', now() - interval '5 days'),
  (pg_temp.g(1), 'Dernières infos avant le jeu', E'## Le planning\n- **Vendredi 17 h** : accueil\n- **21 h** : début du jeu\n- **Dimanche 12 h** : fin et repas\n\nPensez à votre lampe frontale !', null, now() + interval '50 days', now() - interval '1 day'),
  (pg_temp.g(2), 'Le Bal est complet !', E'Merci à vous six ! Les personnes en **liste d''attente** seront prévenues si une place se libère.\n\nPensez à créer votre groupe d''amis dans « Mon inscription ».', null, now() - interval '20 days', now() - interval '20 days'),
  (pg_temp.g(5), 'Reprenez vos personnages', E'Les personnages **vivants** de la Nuit des Automates peuvent être repris : ils ont vieilli de 5 ans.\n\nBouton « Reprendre un personnage » dans Ma fiche.', null, now() - interval '9 days', now() - interval '9 days');

insert into public.lettres (gn_id, cible, sujet, corps, nb, auteur, created_at) values
  (pg_temp.g(1), 'tous', 'Valmont : plus que deux mois !', E'Bonjour,\n\nLe manoir vous attend dans **deux mois**. Pensez à envoyer votre fiche avant le 10.\n\nL''équipe', 9, pg_temp.u(1), now() - interval '3 days'),
  (null, 'abonnes', 'Nouveautés de ForgeRôle', E'Bonjour,\n\nNouveau ce mois-ci : les **partenaires présents** sur les GN et la mise en forme des textes.\n\nBon jeu !', 6, null, now() - interval '7 days');
insert into public.relances (gn_id, quoi, nb, auteur, created_at) values (pg_temp.g(1), 'fiche_envoyee', 3, pg_temp.u(1), now() - interval '6 days');

-- ---------------------------------------------------------------------
--  9. Charte et bien-être, droit à l'image (Valmont, Automates)
-- ---------------------------------------------------------------------
insert into public.chartes (gn_id, version, blocs, publiee_par, created_at) values
  (pg_temp.g(1), 1, '[{"titre": "Règlement", "texte": "Respect du lieu et des horaires. Pas d''alcool pendant le jeu."},
                     {"titre": "Sécurité", "texte": "Le mot **Rideau** arrête toute scène. Main sur la tête = hors jeu."}]', pg_temp.u(1), now() - interval '60 days'),
  (pg_temp.g(1), 2, '[{"titre": "Règlement", "texte": "Respect du lieu et des horaires. Pas d''alcool pendant le jeu."},
                     {"titre": "Sécurité", "texte": "Le mot **Rideau** arrête toute scène. Main sur la tête = hors jeu."},
                     {"titre": "Mots de sécurité", "texte": "- **Rideau** : on arrête tout\n- **Doucement** : on baisse l''intensité\n- **Plus fort** : vous pouvez y aller"},
                     {"titre": "Consentement", "texte": "Aucun contact physique sans l''accord explicite des deux personnes. On demande avant, on respecte un non."}]', pg_temp.u(2), now() - interval '30 days');
insert into public.charte_acceptations (gn_id, user_id, version, accepte_le) values
  (pg_temp.g(1), pg_temp.u(4), 2, now() - interval '29 days'), (pg_temp.g(1), pg_temp.u(5), 1, now() - interval '35 days'),
  (pg_temp.g(1), pg_temp.u(7), 2, now() - interval '28 days'), (pg_temp.g(1), pg_temp.u(8), 2, now() - interval '20 days'),
  (pg_temp.g(1), pg_temp.u(10), 2, now() - interval '12 days'), (pg_temp.g(1), pg_temp.u(11), 2, now() - interval '22 days'),
  (pg_temp.g(1), pg_temp.u(12), 2, now() - interval '19 days'), (pg_temp.g(1), pg_temp.u(9), 2, now() - interval '2 days');
insert into public.referents_bienetre (gn_id, user_id, contact) values (pg_temp.g(1), pg_temp.u(2), 'Lucas, au 06 12 34 14 02 ou au poste d''accueil');
insert into public.signalements_bienetre (id, gn_id, auteur, anonyme, moment, message, statut, created_at) values
  (pg_temp.c(201), pg_temp.g(1), pg_temp.u(4), false, 'avant', 'Un joueur insiste en message privé pour que nos persos aient une relation amoureuse, alors que j''ai dit non.', 'en_cours', now() - interval '4 days'),
  (pg_temp.c(202), pg_temp.g(1), null, true, 'avant', 'Signalement anonyme fictif : le lieu a-t-il un accès pour fauteuil roulant ?', 'nouveau', now() - interval '1 day');
insert into public.signalement_messages (signalement_id, auteur, du_referent, texte, created_at) values
  (pg_temp.c(201), pg_temp.u(2), true, 'Merci de nous l''avoir dit. Je lui écris aujourd''hui, sans citer ton nom.', now() - interval '3 days'),
  (pg_temp.c(201), pg_temp.u(4), false, 'Merci beaucoup, c''est réglé de mon côté.', now() - interval '2 days');
insert into public.droits_image (gn_id, user_id, choix, choisi_le) values
  (pg_temp.g(1), pg_temp.u(4), 'oui', now() - interval '29 days'), (pg_temp.g(1), pg_temp.u(5), 'non', now() - interval '35 days'),
  (pg_temp.g(1), pg_temp.u(6), 'interne', now() - interval '30 days'), (pg_temp.g(1), pg_temp.u(7), 'oui', now() - interval '28 days'),
  (pg_temp.g(1), pg_temp.u(10), 'oui', now() - interval '12 days'), (pg_temp.g(1), pg_temp.u(11), 'oui', now() - interval '22 days'),
  (pg_temp.g(4), pg_temp.u(4), 'oui', now() - interval '160 days'), (pg_temp.g(4), pg_temp.u(6), 'oui', now() - interval '150 days'),
  (pg_temp.g(4), pg_temp.u(13), 'oui', now() - interval '150 days'), (pg_temp.g(4), pg_temp.u(15), 'interne', now() - interval '140 days'),
  (pg_temp.g(4), pg_temp.u(12), 'oui', now() - interval '135 days');

-- ---------------------------------------------------------------------
--  10. Tâche ciblée, liens entre persos, groupes d'amis
-- ---------------------------------------------------------------------
insert into public.taches (gn_id, titre, description, verification, echeance, ordre, cible_groupes) values
  (pg_temp.g(1), 'Préparer l''arbre généalogique', 'Mettez-vous d''accord entre héritiers sur qui est le cousin de qui.', 'manuelle', current_date + 40, 10, array[pg_temp.gr(1)]);
insert into public.taches_faites (tache_id, joueur_id, gn_id, fait_le)
select t.id, j, pg_temp.g(1), now() - interval '2 days'
from public.taches t, unnest(array[pg_temp.u(4), pg_temp.u(7), pg_temp.u(10)]) j
where t.gn_id = pg_temp.g(1) and t.titre = 'Lire les règles du jeu';

insert into public.liens_persos (gn_id, de, vers, type, description, reciproque, connu) values
  (pg_temp.g(1), pg_temp.u(4), pg_temp.u(5), 'rival', 'Il la soupçonne depuis le premier jour.', false, true),
  (pg_temp.g(1), pg_temp.u(5), pg_temp.u(6), 'famille', 'Le notaire est son parrain.', true, true),
  (pg_temp.g(1), pg_temp.u(7), pg_temp.u(8), 'secret', 'Margot sait que Gaspard est le fils du comte.', false, false),
  (pg_temp.g(1), pg_temp.u(10), pg_temp.u(4), 'allie', 'Le professeur a écrit à l''inspecteur.', true, true),
  (pg_temp.g(1), pg_temp.u(5), pg_temp.u(4), 'dette', 'L''inspecteur lui a sauvé la mise à Paris.', false, true);

insert into public.tablees (id, gn_id, nom, cree_par, note_orga, created_at) values
  (pg_temp.c(301), pg_temp.g(2), 'Les Lanternes', pg_temp.u(4), 'Même tente si possible.', now() - interval '45 days'),
  (pg_temp.c(302), pg_temp.g(2), 'Cour des Ronces', pg_temp.u(15), null, now() - interval '30 days');
insert into public.tablee_membres (tablee_id, gn_id, user_id, rejoint_le) values
  (pg_temp.c(301), pg_temp.g(2), pg_temp.u(4), now() - interval '45 days'), (pg_temp.c(301), pg_temp.g(2), pg_temp.u(7), now() - interval '44 days'),
  (pg_temp.c(301), pg_temp.g(2), pg_temp.u(16), now() - interval '30 days'),
  (pg_temp.c(302), pg_temp.g(2), pg_temp.u(15), now() - interval '30 days'), (pg_temp.c(302), pg_temp.g(2), pg_temp.u(5), now() - interval '29 days');

-- ---------------------------------------------------------------------
--  11. Paiements, logistique (« Venir au GN »), dotations de matériel
-- ---------------------------------------------------------------------
insert into public.paiements (gn_id, user_id, montant_du, montant_paye, moyen, reference, note, maj_par) values
  (pg_temp.g(1), pg_temp.u(4), 95, 95, 'HelloAsso', 'HA-10021', null, pg_temp.u(3)),
  (pg_temp.g(1), pg_temp.u(5), 95, 50, 'Virement', null, 'Reste 45 € à payer sur place', pg_temp.u(3)),
  (pg_temp.g(1), pg_temp.u(6), 95, 0, null, null, null, pg_temp.u(3)),
  (pg_temp.g(1), pg_temp.u(7), 95, 95, 'HelloAsso', 'HA-10034', null, pg_temp.u(3)),
  (pg_temp.g(1), pg_temp.u(8), 70, 70, 'Chèque', null, 'Tarif réduit mineur', pg_temp.u(3)),
  (pg_temp.g(1), pg_temp.u(10), 95, 95, 'Espèces', null, null, pg_temp.u(3));

update public.gns set
  repas = array['Vendredi soir', 'Samedi matin', 'Samedi midi', 'Samedi soir', 'Dimanche matin', 'Dimanche midi'],
  couchages = array['Dortoir du manoir', 'Chambre (4 places)', 'Tente (j''apporte la mienne)', 'Je dors ailleurs']
where id = pg_temp.g(1);
insert into public.logistique_reglages (gn_id, reglages) values (pg_temp.g(1), jsonb_build_object(
  'adresse', 'Manoir de Valmont, 12 route des Ombres, 49000 Angers (fictif)',
  'accueil', 'Vendredi de 17 h à 21 h, samedi de 8 h 30 à 9 h 30.',
  'acces', 'Parking dans la cour. Gare d''Angers à 15 km : navette le vendredi à 18 h sur demande.',
  'a_apporter', E'Duvet et oreiller\nLampe frontale\nCostume et accessoires\nGourde',
  'date_limite', to_char(current_date + 46, 'YYYY-MM-DD'), 'verrou', false,
  'capacites', jsonb_build_object('Dortoir du manoir', 12, 'Chambre (4 places)', 4),
  'montage', 'Jeudi après-midi et vendredi matin : décors, éclairage, cuisine.',
  'rangement', 'Dimanche de 14 h à 17 h.'));
insert into public.logistique (gn_id, user_id, arrivee_jour, arrivee_heure, depart_jour, depart_heure, repas, couchage, covoit, covoit_ville,
                               covoit_places, covoit_contact, covoit_visible, aide_avant, aide_apres, aide_note, place, rempli_le) values
  (pg_temp.g(1), pg_temp.u(4), current_date + 59, '15:00', current_date + 62, '17:00', array['Vendredi soir', 'Samedi matin', 'Samedi midi', 'Samedi soir', 'Dimanche matin', 'Dimanche midi'],
   'Dortoir du manoir', 'propose', 'Nantes', 3, 'Discord : voir mon profil', true, true, true, 'Bricolage et électricité.', 'Dortoir, lit 3', now() - interval '10 days'),
  (pg_temp.g(1), pg_temp.u(5), current_date + 61, '09:00', current_date + 62, '15:00', array['Samedi midi', 'Samedi soir', 'Dimanche matin', 'Dimanche midi'],
   'Dortoir du manoir', 'cherche', 'Nantes', null, null, true, false, false, null, null, now() - interval '8 days'),
  (pg_temp.g(1), pg_temp.u(6), current_date + 60, '19:00', current_date + 62, '15:00', array['Vendredi soir', 'Samedi matin', 'Samedi midi', 'Samedi soir', 'Dimanche matin', 'Dimanche midi'],
   'Tente (j''apporte la mienne)', 'cherche', 'Rennes', null, null, true, false, true, 'Rangement de la cuisine.', null, now() - interval '7 days'),
  (pg_temp.g(1), pg_temp.u(7), current_date + 60, '18:00', current_date + 62, '15:00', array['Vendredi soir', 'Samedi matin', 'Samedi midi', 'Samedi soir', 'Dimanche matin', 'Dimanche midi'],
   'Chambre (4 places)', null, null, null, null, false, true, false, 'Décoration de l''office.', 'Chambre bleue', now() - interval '6 days'),
  (pg_temp.g(1), pg_temp.u(11), current_date + 59, '10:00', current_date + 62, '18:00', array['Vendredi soir', 'Samedi matin', 'Samedi midi', 'Samedi soir', 'Dimanche matin', 'Dimanche midi'],
   'Chambre (4 places)', 'propose', 'Rennes', 2, 'Écrire à Sarah sur Discord', true, true, true, 'Cuisine !', 'Chambre bleue', now() - interval '9 days');

insert into public.dotations (gn_id, source, pour, objet, quantite, note) values
  (pg_temp.g(1), 'base', 'joueurs', 'Bourse de 10 écus', 1, null),
  (pg_temp.g(1), 'base', 'joueurs', 'Bougie', 2, null),
  (pg_temp.g(1), 'base', 'tous', 'Livret de règles imprimé', 1, 'À rendre à la fin du jeu'),
  (pg_temp.g(1), 'base', 'pnj', 'Brassard PNJ', 1, null);
insert into public.dotations (gn_id, source, archetype_id, objet, quantite) values
  (pg_temp.g(1), 'archetype', pg_temp.a(1), 'Carnet d''enquête', 1),
  (pg_temp.g(1), 'archetype', pg_temp.a(1), 'Loupe', 1),
  (pg_temp.g(1), 'archetype', pg_temp.a(2), 'Chevalière de la famille', 1),
  (pg_temp.g(1), 'archetype', pg_temp.a(3), 'Tablier', 1);
insert into public.dotations (gn_id, source, competence_id, objet, quantite, note) values
  (pg_temp.g(1), 'competence', pg_temp.c(1), 'Carte indice', 3, null),
  (pg_temp.g(1), 'competence', pg_temp.c(2), 'Jeton de question', 3, null),
  (pg_temp.g(1), 'competence', pg_temp.c(3), 'Arbre généalogique (document)', 1, null),
  (pg_temp.g(1), 'competence', pg_temp.c(4), 'Jeu de crochets (accessoire)', 1, 'Prêté : à rendre'),
  (pg_temp.g(1), 'competence', pg_temp.c(6), 'Bandages', 4, null);
insert into public.dotations (gn_id, source, groupe_id, pour, objet, quantite, note) values
  (pg_temp.g(1), 'groupe', pg_temp.gr(2), 'tous', 'Trousseau de clés du manoir', 1, 'Prêté : à rendre'),
  (pg_temp.g(1), 'groupe', pg_temp.gr(4), 'tous', 'Masque de corbeau', 1, null),
  (pg_temp.g(1), 'groupe', pg_temp.gr(4), 'tous', 'Bougie noire', 1, 'Pour les réunions de la Loge');
insert into public.dotations (gn_id, source, user_id, objet, quantite, note) values
  (pg_temp.g(1), 'special', pg_temp.u(7), 'Clé de la crypte', 1, 'À remettre en main propre au début du jeu'),
  (pg_temp.g(1), 'special', pg_temp.u(4), 'Lettre du comte', 1, null);
insert into public.dotations_remises (gn_id, user_id, remis_le, remis_par) values (pg_temp.g(1), pg_temp.u(4), now() - interval '1 day', pg_temp.u(3));

-- ---------------------------------------------------------------------
--  12. Partenaires présents sur les GN
-- ---------------------------------------------------------------------
insert into public.gn_partenaires (gn_id, partenaire_id, statut, presence, message, demande_par, decide_par, decide_le, logistique, emplacement) values
  (pg_temp.g(1), pg_temp.v(3), 'accepte', 'Stand de cuir et de forge sur le camp, réparations pendant le jeu', null, pg_temp.u(10), pg_temp.u(1), now() - interval '10 days',
   jsonb_build_object('arrivee_jour', (current_date + 60)::text, 'arrivee_heure', '14:00', 'depart_jour', (current_date + 62)::text, 'depart_heure', '18:00',
                      'electricite', true, 'repas', true, 'couchage', false, 'besoins', '2 personnes. Barnum de 3 x 3 m, accès voiture pour décharger.'),
   'À côté de la taverne'),
  (pg_temp.g(1), pg_temp.v(4), 'demande', 'Location de costumes pour les PNJ', 'Bonjour ! Nous pouvons habiller vos PNJ et faire des retouches sur place.', pg_temp.u(18), null, null, '{}', null),
  (pg_temp.g(1), pg_temp.v(6), 'invite', 'Boutique : latex, maquillage, accessoires', 'On aimerait vous avoir sur le camp le samedi.', null, pg_temp.u(1), null, '{}', null),
  (pg_temp.g(2), pg_temp.v(4), 'accepte', 'Location de costumes féeriques', null, pg_temp.u(18), pg_temp.u(13), now() - interval '15 days',
   jsonb_build_object('arrivee_jour', (current_date + 25)::text, 'arrivee_heure', '10:00', 'electricite', false, 'repas', true, 'couchage', true, 'besoins', '1 personne, une table.'), 'Clairière d''accueil');

-- ---------------------------------------------------------------------
--  13. GN passé : retours, page souvenir, signalement de photo
-- ---------------------------------------------------------------------
insert into public.retours (gn_id, user_id, note, reponses, anonyme, citation_ok, created_at) values
  (pg_temp.g(4), pg_temp.u(4), 5, '{"aime": "La scène finale dans la salle des machines, j''en ai encore des frissons.", "ameliorer": "Un peu plus de lumière dans les couloirs.", "logistique": "Repas excellents !", "revenir": "Oui sans hésiter"}', false, true, now() - interval '88 days'),
  (pg_temp.g(4), pg_temp.u(6), 4, '{"aime": "Être démasqué à l''aube, quel panache.", "ameliorer": "Le samedi après-midi était un peu long.", "logistique": "Couchage froid", "revenir": "Peut-être"}', true, false, now() - interval '87 days'),
  (pg_temp.g(4), pg_temp.u(15), 5, '{"aime": "Les automates qui bougeaient vraiment !", "ameliorer": "", "logistique": "Parfait", "revenir": "Oui sans hésiter"}', false, true, now() - interval '85 days');
update public.gns set souvenir = jsonb_build_object(
  'publie', true,
  'texte', E'Merci à toutes et à tous pour cette **Nuit des Automates** inoubliable.\n\nTrente inventeurs, mécènes et espions, une manufacture en ébullition, et un automate qui a fini par penser tout seul. Rendez-vous pour *Le Retour des Automates* !',
  'photos', jsonb_build_array(
    jsonb_build_object('chemin', pg_temp.g(4) || '/souvenir/donnees-test-souvenir-1.jpg', 'legende', 'L''ouverture de l''Exposition'),
    jsonb_build_object('chemin', pg_temp.g(4) || '/souvenir/donnees-test-souvenir-2.jpg', 'legende', 'Complot dans la galerie'),
    jsonb_build_object('chemin', pg_temp.g(4) || '/souvenir/donnees-test-souvenir-3.jpg', 'legende', 'La salle des machines'),
    jsonb_build_object('chemin', pg_temp.g(4) || '/souvenir/donnees-test-souvenir-4.jpg', 'legende', 'Veillée aux chandelles'),
    jsonb_build_object('chemin', pg_temp.g(4) || '/souvenir/donnees-test-souvenir-5.jpg', 'legende', 'Le duel de l''aube')),
  'citations', jsonb_build_array(
    jsonb_build_object('texte', 'La scène finale dans la salle des machines, j''en ai encore des frissons.', 'auteur', 'Inès'),
    jsonb_build_object('texte', 'Les automates qui bougeaient vraiment !', 'auteur', 'Yanis')),
  'liens', jsonb_build_array(jsonb_build_object('libelle', 'Album photo complet (exemple)', 'url', 'https://photos.example/nuit-des-automates')))
where id = pg_temp.g(4);
insert into public.signalements_photos (gn_id, auteur, type, cible, motif, statut, created_at) values
  (pg_temp.g(4), pg_temp.u(15), 'photo', pg_temp.g(4) || '/souvenir/donnees-test-souvenir-5.jpg',
   'Je suis au premier plan et j''avais choisi « entre participants seulement ».', 'nouveau', now() - interval '2 days');

-- ---------------------------------------------------------------------
--  14. Demandes à l'admin ForgeRôle et questions aux orgas
-- ---------------------------------------------------------------------
insert into public.demandes (id, motif, nom, email, sujet, message, details, user_id, statut, gn_id, created_at) values
  (pg_temp.c(401), 'creer_gn', 'Association Les Rôlistes du Lac', 'roliste-du-lac@forgerole-test.invalid', 'Héberger notre GN',
   'Bonjour, nous organisons un GN de 60 joueurs au printemps près d''Annecy. Pouvons-nous utiliser ForgeRôle ?', '{}', null, 'nouvelle', null, now() - interval '1 day'),
  (pg_temp.c(402), 'partenariat', 'Boutique Le Dé Pipé', 'de-pipe@forgerole-test.invalid', 'Encart sur le site',
   'Bonjour, nous vendons des jeux et du matériel de GN à Grenoble. Comment apparaître dans l''annuaire ?', '{}', null, 'en_cours', null, now() - interval '6 days'),
  (pg_temp.c(403), 'technique', 'Paul Nouveau', 'paul.nouveau@forgerole-test.invalid', 'Je ne reçois pas l''e-mail de confirmation',
   'J''ai créé mon compte mais je ne vois pas l''e-mail.', '{}', pg_temp.u(19), 'traitee', null, now() - interval '1 day'),
  (pg_temp.c(404), 'suggestion', 'Inès Bernard', 'ines.bernard@forgerole-test.invalid', 'Mode clair',
   'Ce serait bien d''avoir un thème clair pour lire les BG en plein jour.', '{"genre": "idee", "page": "bg", "role": "joueur"}', pg_temp.u(4), 'nouvelle', null, now() - interval '3 hours'),
  (pg_temp.c(405), 'question', 'Hugo Petit', 'hugo.petit@forgerole-test.invalid', 'Arrivée le samedi',
   'Bonjour, je ne pourrai arriver que le samedi matin. Est-ce que je rate quelque chose d''important ?', '{}', pg_temp.u(5), 'en_cours', pg_temp.g(1), now() - interval '2 days'),
  (pg_temp.c(406), 'question', 'Manon Laurent', 'manon.laurent@forgerole-test.invalid', 'Une place va se libérer ?',
   'Bonjour, je suis en liste d''attente : avez-vous des désistements ?', '{}', pg_temp.u(9), 'nouvelle', pg_temp.g(2), now() - interval '5 hours'),
  (pg_temp.c(407), 'autre', 'Visiteur', 'visiteur@forgerole-test.invalid', 'Merci',
   'Juste un mot pour dire que le site est super.', '{}', null, 'archivee', null, now() - interval '20 days');
insert into public.demandes_notes (demande_id, notes) values
  (pg_temp.c(402), 'Leur proposer de créer une vitrine. Relancer s''ils ne répondent pas sous 15 jours.');
insert into public.demande_messages (demande_id, auteur, de_la_forge, texte, envoye_le, created_at) values
  (pg_temp.c(402), null, true, 'Bonjour ! Le plus simple est de créer un compte puis une vitrine depuis la page Partenaires. Nous la validons ensuite.', now() - interval '5 days', now() - interval '5 days'),
  (pg_temp.c(402), null, false, 'Merci, nous allons regarder ça cette semaine.', null, now() - interval '4 days'),
  (pg_temp.c(403), null, true, 'Bonjour Paul, l''e-mail était dans vos indésirables : votre compte est maintenant confirmé.', now() - interval '20 hours', now() - interval '20 hours'),
  (pg_temp.c(405), pg_temp.u(2), true, 'Pas de souci Hugo : on te fera un résumé à ton arrivée, et ton perso peut arriver par la diligence du matin !', now() - interval '1 day', now() - interval '1 day');

\ir jeu-suite.sql

-- ---------------------------------------------------------------------
--  15. Fichiers déposés : comptés dans le stockage (tailles réelles, dans images-stockage.sql)
-- ---------------------------------------------------------------------
\ir images-stockage.sql
\ir images-garder.sql

-- Publication des 4 GN ouverts en dernier : le bot les annonce dans #calendrier-des-gn et crée leur événement Discord
-- (comme quand un orga publie un GN). Les Cendres du Nord restent en brouillon pour essayer la publication.
update public.gns set statut = 'publie' where id in (pg_temp.g(1), pg_temp.g(2), pg_temp.g(5), pg_temp.g(6));

-- Pas d'e-mail pour ces données fictives (les vrais comptes, dont l'admin, ne sont pas dérangés) ;
-- côté Discord, on garde seulement les publications publiques (calendrier, événements, vitrines, partenaires présents).
delete from public.courriels where created_at >= now();
delete from public.discord_file where cree_le >= now()
  and quoi not in ('calendrier', 'evenement', 'partenaire', 'presence_partenaire', 'evenement_partenaire');
delete from public.journal where created_at >= now() and auteur is null;

insert into public.forge_secrets (cle, valeur) values ('donnees_test_version', :'version')
on conflict (cle) do update set valeur = excluded.valeur;
