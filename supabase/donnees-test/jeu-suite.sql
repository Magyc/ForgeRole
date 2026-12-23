-- =====================================================================
--  Suite du jeu de données fictif (joué par jeu.sql, dans la même transaction, avec ses fonctions pg_temp) :
--  des figurants pour remplir les listes, un GN qui commence dans 4 jours avec tous les modules, un GN désactivé,
--  et les cas que jeu.sql ne montre pas (refus, relances, PAF solidaire, formulaires, statistiques…).
-- =====================================================================

-- ---------------------------------------------------------------------
--  A. Figurants : comptes 21 à 37, sans photo, absents du menu « Changer de compte »
-- ---------------------------------------------------------------------
\o /dev/null
select pg_temp.compte(21, 'Agathe', 'Vasseur', 'agathe.vasseur', '1993-03-14', false, 80, 2);
select pg_temp.compte(22, 'Baptiste', 'Collin', 'baptiste.collin', '1985-11-02', false, 78, 5);
select pg_temp.compte(23, 'Clara', 'Meunier', 'clara.meunier', '1998-01-30', false, 74, 1);
select pg_temp.compte(24, 'Damien', 'Perrot', 'damien.perrot', '1979-07-08', false, 70, 12);
select pg_temp.compte(25, 'Emma', 'Barbier', 'emma.barbier', '2001-12-19', false, 66, 3);
select pg_temp.compte(26, 'Florian', 'Schmitt', 'florian.schmitt', '1991-05-27', false, 61, 7);
select pg_temp.compte(27, 'Garance', 'Pichon', 'garance.pichon', '1996-09-11', false, 57, 4);
select pg_temp.compte(28, 'Hakim', 'Daoud', 'hakim.daoud', '1988-02-03', false, 52, 2);
select pg_temp.compte(29, 'Iris', 'Marchand', 'iris.marchand', '1994-08-21', false, 44, 6);
select pg_temp.compte(30, 'Joris', 'Le Goff', 'joris.legoff', '1990-10-16', false, 5, 1);
select pg_temp.compte(31, 'Karim', 'Haddad', 'karim.haddad', '1987-06-06', false, 64, 9);
select pg_temp.compte(32, 'Louise', 'Carpentier', 'louise.carpentier', '1999-04-25', false, 48, 3);
select pg_temp.compte(33, 'Maël', 'Kervella', 'mael.kervella', '1995-12-12', false, 185, 20);
select pg_temp.compte(34, 'Nora', 'Bensalem', 'nora.bensalem', '1992-07-01', false, 182, 14);
select pg_temp.compte(35, 'Oscar', 'Vidal', 'oscar.vidal', '1983-03-09', false, 178, 31);
select pg_temp.compte(36, 'Pauline', 'Guérin', 'pauline.guerin', '2000-06-28', false, 176, 40);
select pg_temp.compte(37, 'Rose', 'Ancienne', 'rose.ancienne', '1975-02-17', false, 800, 725, false);
\o
update public.coordonnees set regime = 'Végétarien' where id in (pg_temp.u(23), pg_temp.u(29));
update public.coordonnees set regime = 'Sans lactose' where id = pg_temp.u(26);
update public.coordonnees set regime = 'Sans porc' where id in (pg_temp.u(28), pg_temp.u(31));
update public.coordonnees set sante = 'Diabète de type 1 : je gère seul, sucre dans ma sacoche.', consentement_sante_le = now() - interval '15 days' where id = pg_temp.u(24);
-- pseudos : Chloé montre le sien aux autres joueurs, Clara le garde pour les orgas
update public.profiles set pseudo = 'Corneille', afficher_pseudo = true where id = pg_temp.u(7);
update public.profiles set pseudo = 'Clarabelle', afficher_pseudo = false where id = pg_temp.u(23);
-- Rose a reçu les deux rappels : son compte est supprimé dans quelques jours
insert into public.relances_inactivite (user_id, relance1_le, relance2_le, suppression_prevue)
values (pg_temp.u(37), now() - interval '25 days', now() - interval '2 days', current_date + 5);

-- Valmont : 10 joueurs et 2 PNJ de plus (17 places prises sur 20). Joris vient de s'inscrire, Iris attend sa validation.
insert into public.participations (gn_id, user_id, role, inscription_valide_le, inscription_valide_par, droits, trombi_accord, created_at)
select pg_temp.g(1), pg_temp.u(n), case when n > 30 then 'pnj' else 'joueur' end,
       case when n not in (29, 30) then now() - (60 - n) * interval '1 day' end, case when n not in (29, 30) then pg_temp.u(3) end,
       '{}', n % 2 = 1, now() - (62 - n) * interval '1 day'
from generate_series(21, 32) n;
update public.participations set created_at = now() - interval '20 minutes' where gn_id = pg_temp.g(1) and user_id = pg_temp.u(30);
insert into public.referents (gn_id, joueur_id, mj_id)
select pg_temp.g(1), pg_temp.u(n), pg_temp.u(case when n % 2 = 0 then 2 else 3 end) from generate_series(21, 28) n;
insert into public.groupe_membres (groupe_id, user_id, gn_id) values
  (pg_temp.gr(1), pg_temp.u(21), pg_temp.g(1)), (pg_temp.gr(1), pg_temp.u(22), pg_temp.g(1)), (pg_temp.gr(1), pg_temp.u(25), pg_temp.g(1)),
  (pg_temp.gr(2), pg_temp.u(23), pg_temp.g(1)), (pg_temp.gr(2), pg_temp.u(26), pg_temp.g(1)), (pg_temp.gr(2), pg_temp.u(32), pg_temp.g(1)),
  (pg_temp.gr(3), pg_temp.u(24), pg_temp.g(1)), (pg_temp.gr(3), pg_temp.u(27), pg_temp.g(1)), (pg_temp.gr(4), pg_temp.u(28), pg_temp.g(1));
insert into public.personnages (gn_id, joueur_id, nom, concept, description, champs, statut, archetype_id, competences, sexe, age,
                                valide_referent_par, valide_referent_le, valide_mjplus_par, valide_mjplus_le, updated_at)
select pg_temp.g(1), pg_temp.u(n), nom, concept, description, jsonb_build_object('origine', origine), statut, pg_temp.a(arch),
       (select coalesce(jsonb_agg(pg_temp.c(x)), '[]') from unnest(comps) x), sexe, age,
       case when statut = 'valide' then pg_temp.u(case when n % 2 = 0 then 2 else 3 end) end, case when statut = 'valide' then now() - interval '9 days' end,
       case when statut = 'valide' then pg_temp.u(1) end, case when statut = 'valide' then now() - interval '8 days' end, now() - (n - 19) * interval '1 day'
from (values
  (21, 'Hortense de Valmont', 'La sœur aînée, gardienne des usages', 'Elle dirige la maison depuis vingt ans.', 'Noblesse', 'valide', 2, array[3, 6], 'femme', 61),
  (22, 'Ferdinand Aubry', 'Le gendre ruiné', 'Il compte sur le testament pour payer ses dettes.', 'Bourgeoisie', 'soumis', 2, array[3, 4], 'homme', 44),
  (23, 'Suzon', 'Femme de chambre et confidente', 'Elle a lu des lettres qu''elle n''aurait pas dû lire.', 'Peuple', 'valide', 3, array[1, 5], 'femme', 22),
  (24, 'Docteur Émile Garnier', 'Le médecin qui a constaté le décès', 'Il a un doute, et il a peur de le dire.', 'Bourgeoisie', 'valide', 1, array[6, 1], 'homme', 55),
  (25, 'Blanche de Valmont', 'La cadette, revenue du couvent', null, 'Noblesse', 'brouillon', 2, array[]::int[], 'femme', 19),
  (26, 'Anselme', 'Palefrenier taiseux', 'Il a vu quelqu''un sortir par la cour cette nuit-là.', 'Peuple', 'soumis', 3, array[5], 'homme', 33),
  (27, 'Joséphine Carrel', 'Journaliste au Petit Écho', 'Elle flaire le scandale à dix lieues.', 'Peuple', 'valide', 1, array[2, 1], 'femme', 29),
  (28, 'Le Voyageur', 'Un inconnu arrivé avec la brume', 'Personne ne se souvient de l''avoir invité.', 'Inconnue', 'soumis', null, array[1, 4], 'non_genre', null)
) t(n, nom, concept, description, origine, statut, arch, comps, sexe, age);
insert into public.fiches_pnj (gn_id, user_id, champs) values
  (pg_temp.g(1), pg_temp.u(31), '{"disponibilites": "Tout le week-end", "roles": "Combat, monstres", "experience": "Cinq GN", "costume": "Redingote", "limites": ""}');
insert into public.charte_acceptations (gn_id, user_id, version, accepte_le)
select pg_temp.g(1), pg_temp.u(n), case when n in (22, 25) then 1 else 2 end, now() - (62 - n) * interval '1 day' from generate_series(21, 32) n where n <> 26;
insert into public.droits_image (gn_id, user_id, choix, choisi_le)
select pg_temp.g(1), pg_temp.u(n), (array['oui', 'interne', 'oui', 'non'])[1 + n % 4], now() - (62 - n) * interval '1 day' from generate_series(21, 32) n where n not in (25, 30);
insert into public.paiements (gn_id, user_id, montant_du, montant_paye, moyen, reference, note, maj_par)
select pg_temp.g(1), pg_temp.u(n), 95, case when n % 3 = 0 then 0 when n % 3 = 1 then 95 else 30 end,
       case n % 3 when 1 then 'HelloAsso' when 2 then 'Virement' end, case when n % 3 = 1 then 'HA-101' || n end, case when n % 3 = 2 then 'Acompte' end, pg_temp.u(3)
from generate_series(21, 28) n;
insert into public.logistique (gn_id, user_id, arrivee_jour, arrivee_heure, depart_jour, depart_heure, repas, couchage, covoit, covoit_ville, covoit_places,
                               covoit_visible, aide_avant, aide_apres, remarques, rempli_le)
select pg_temp.g(1), pg_temp.u(n), current_date + 60, make_time(17 + n % 4, (n % 2) * 30, 0), current_date + 62, '15:00',
       array['Vendredi soir', 'Samedi matin', 'Samedi midi', 'Samedi soir', 'Dimanche matin', 'Dimanche midi'],
       case when n = 24 then 'Chambre (4 places)' when n = 27 then 'Je dors ailleurs' else 'Dortoir du manoir' end,
       case n % 4 when 0 then 'propose' when 1 then 'cherche' end, case n % 4 when 0 then 'Tours' when 1 then 'Le Mans' end, case when n % 4 = 0 then 2 end,
       true, n % 5 = 0, n % 3 = 0, case when n = 27 then 'Je repars dormir à Angers chaque soir.' end, now() - (30 - n) * interval '1 day'
from generate_series(21, 28) n where n <> 26;

-- La Nuit des Automates : 11 anciens joueurs de plus ; qui était là, leurs retours
insert into public.participations (gn_id, user_id, role, inscription_valide_le, inscription_valide_par, droits, trombi_accord, created_at)
select pg_temp.g(4), pg_temp.u(n), 'joueur', now() - interval '140 days', pg_temp.u(14), '{}', true, now() - interval '150 days'
from unnest(array[21, 22, 23, 24, 25, 26, 27, 33, 34, 35, 36]) n;
insert into public.personnages (gn_id, joueur_id, nom, concept, statut, archetype_id, competences, sexe, age, vivant, valide_referent_par, valide_referent_le,
                                valide_mjplus_par, valide_mjplus_le, updated_at)
select pg_temp.g(4), pg_temp.u(n), nom, concept, 'valide', pg_temp.a(arch), jsonb_build_array(pg_temp.c(arch + 4)), sexe, age, vivant,
       pg_temp.u(14), now() - interval '115 days', pg_temp.u(14), now() - interval '115 days', now() - interval '92 days'
from (values
  (33, 'Armel Ferronnier', 'Fondeur de cloches et de canons', 6, 'homme', 40, true), (34, 'Zélie Mirecourt', 'Aéronaute en quête de financement', 6, 'femme', 28, true),
  (35, 'Baron Von Klug', 'Collectionneur sans scrupule', 7, 'homme', 57, false), (36, 'Prudence Ardent', 'Attachée de presse de l''Exposition', 7, 'femme', 25, true)
) t(n, nom, concept, arch, sexe, age, vivant);
insert into public.logistique (gn_id, user_id, arrivee_jour, depart_jour, rempli_le, arrive_le, arrive_par)
select pg_temp.g(4), pg_temp.u(n), current_date - 95, current_date - 93, now() - interval '110 days', now() - interval '95 days', pg_temp.u(14) from generate_series(33, 36) n;
insert into public.retours (gn_id, user_id, note, reponses, anonyme, citation_ok, created_at)
select pg_temp.g(4), pg_temp.u(n), note, jsonb_build_object('aime', aime, 'ameliorer', ameliorer, 'logistique', '', 'revenir', revenir), anonyme, not anonyme, now() - interval '86 days'
from (values
  (21, 4, 'L''ambiance sonore, incroyable.', 'Plus d''intrigues pour les mécènes.', 'Oui sans hésiter', false),
  (24, 3, 'Les décors.', 'Le jeu a démarré tard.', 'Peut-être', true), (34, 5, 'Mon procès devant l''Académie !', '', 'Oui sans hésiter', false),
  (35, 2, 'La cuisine.', 'Je me suis senti isolé le samedi.', 'Non', true)) t(n, note, aime, ameliorer, revenir, anonyme);
insert into public.signalements_photos (gn_id, auteur, type, cible, motif, statut, reponse, created_at, traite_le, traite_par) values
  (pg_temp.g(4), pg_temp.u(34), 'photo', pg_temp.g(4) || '/souvenir/donnees-test-souvenir-ancienne.jpg', 'On voit mon visage de près, je préfère ne pas y être.',
   'retiree', 'C''est fait, la photo est retirée. Désolé !', now() - interval '60 days', now() - interval '59 days', pg_temp.u(14)),
  (pg_temp.g(4), pg_temp.u(33), 'lien', 'https://photos.example/nuit-des-automates', 'L''album est-il bien réservé aux participants ?',
   'gardee', 'Oui, il faut le mot de passe donné à la fin du jeu.', now() - interval '58 days', now() - interval '57 days', pg_temp.u(14));
insert into public.signalements_bienetre (gn_id, auteur, anonyme, moment, message, statut, created_at) values
  (pg_temp.g(4), pg_temp.u(35), false, 'apres', 'Je suis rentré un peu vidé, j''aurais aimé un temps de retour au calme.', 'traite', now() - interval '90 days'),
  (pg_temp.g(1), pg_temp.u(23), false, 'pendant', 'Question pour le jeu : où trouver le référent pendant la nuit ?', 'traite', now() - interval '9 days');

-- Le Retour des Automates : deux anciens déjà revenus, une charte
insert into public.participations (gn_id, user_id, role, inscription_valide_le, inscription_valide_par, droits, created_at) values
  (pg_temp.g(5), pg_temp.u(33), 'joueur', now() - interval '6 days', pg_temp.u(14), '{}', now() - interval '7 days'),
  (pg_temp.g(5), pg_temp.u(34), 'joueur', null, null, '{}', now() - interval '1 day');
insert into public.chartes (gn_id, version, blocs, publiee_par, created_at) values
  (pg_temp.g(5), 1, '[{"titre": "Règlement", "texte": "Pas de flamme nue dans la manufacture. Les machines étiquetées **rouge** ne se touchent pas."},
                     {"titre": "Mots de sécurité", "texte": "**Rideau** arrête tout, tout de suite."}]', pg_temp.u(14), now() - interval '14 days');
insert into public.charte_acceptations (gn_id, user_id, version, accepte_le)
select pg_temp.g(5), pg_temp.u(n), 1, now() - interval '6 days' from unnest(array[4, 33]) n;

-- Le Bal des Lucioles : validation simple (un seul clic valide une fiche), infos pratiques
update public.gns set validation_simple = true where id = pg_temp.g(2);
insert into public.logistique_reglages (gn_id, reglages) values
  (pg_temp.g(2), '{"adresse": "Maison forestière, route du Gâvre, 44130 Blain (fictif)", "accueil": "Samedi à partir de 10 h.", "acces": "Parking à 300 m, chemin non éclairé.", "a_apporter": "Tenue de bal\nChaussures de marche\nPique-nique du samedi midi"}'),
  (pg_temp.g(5), '{"adresse": "Ancienne manufacture, 42000 Saint-Étienne (fictif)", "accueil": "Précisions deux mois avant le jeu."}');

-- ---------------------------------------------------------------------
--  B. La Dernière Relève : commence dans 4 jours, tous les modules, validation simple (accueil, matériel, fin du GN)
-- ---------------------------------------------------------------------
insert into public.gns (id, slug, nom, sous_titre, statut, date_debut, date_fin, lieu, presentation, points_competences, places_max, places_pnj,
                        prix_joueur, prix_pnj, inscription_mode, age_min, accent, ambiance, modules, champs_pnj, champs_retour, validation_simple,
                        solidaire_prix, solidaire_places, repas, couchages, created_at) values
  (pg_temp.g(6), 'la-derniere-releve', 'La Dernière Relève', 'GN post-apocalyptique', 'brouillon', current_date + 4, current_date + 6, 'Fort de la Pointe (fictif)',
   E'Quarante ans après le Grand Silence, une radio s''est remise à émettre depuis le **Fort de la Pointe**.\n\nTrois communautés envoient chacune une équipe. Une seule pourra prendre la relève.',
   8, 12, 4, '70 €', '20 €', 'directe', 18, '#8a9a5b', 'brume',
   '{"pnj": true, "groupes": true, "tablees": true, "paiements": true, "solidaire": true, "trombi": true, "securite": true, "faq": true, "taches": true, "formulaires": true, "envois": true, "competences": true, "bg": true, "dotations": true, "liens": true, "documents": true, "logistique": true, "partenaires": true, "retours": true, "souvenir": true, "attente": true}',
   '[{"cle": "disponibilites", "libelle": "Quand êtes-vous là ?", "type": "choix", "options": "Tout le week-end, Samedi, Dimanche", "obligatoire": true}, {"cle": "limites", "libelle": "Ce que vous préférez éviter", "type": "long"}]',
   '[{"cle": "aime", "libelle": "Votre meilleur moment", "type": "long"}, {"cle": "rythme", "libelle": "Le rythme du jeu", "type": "choix", "options": "Trop lent, Parfait, Trop intense"}]',
   true, 45, 2, array['Vendredi soir', 'Samedi', 'Dimanche matin'], array['Casemate', 'Tente'], now() - interval '65 days');
insert into public.archetypes (id, gn_id, nom, description) values
  (pg_temp.a(10), pg_temp.g(6), 'Éclaireur', 'Ouvre la voie et lit les traces.'), (pg_temp.a(11), pg_temp.g(6), 'Bricoleuse', 'Répare tout avec presque rien.');
insert into public.competences (id, gn_id, nom, cout, archetype_id, description, effet) values
  (pg_temp.c(14), pg_temp.g(6), 'Orientation', 2, pg_temp.a(10), 'Ne jamais se perdre.', 'Un orga vous indique la bonne direction, une fois par demi-journée.'),
  (pg_temp.c(15), pg_temp.g(6), 'Radio', 3, pg_temp.a(11), 'Capter et émettre.', 'Écoutez un message orga à heure fixe.'),
  (pg_temp.c(16), pg_temp.g(6), 'Troc', 1, null, 'Obtenir un meilleur prix.', null);
insert into public.participations (gn_id, user_id, role, inscription_valide_le, inscription_valide_par, liste_attente, droits, trombi_accord, created_at) values
  (pg_temp.g(6), pg_temp.u(16), 'mjplus', null, null, false, '{}', true, now() - interval '65 days'),
  (pg_temp.g(6), pg_temp.u(17), 'mj', null, null, false, '{"inscriptions": true, "formulaires": true}', true, now() - interval '11 days');
insert into public.participations (gn_id, user_id, role, inscription_valide_le, inscription_valide_par, droits, trombi_accord, created_at)
select pg_temp.g(6), pg_temp.u(n), case when n in (12, 31) then 'pnj' else 'joueur' end, now() - interval '30 days', pg_temp.u(16), '{}', n % 2 = 0, now() - interval '35 days'
from unnest(array[6, 7, 9, 15, 21, 22, 23, 24, 25, 12, 31]) n;
insert into public.referents (gn_id, joueur_id, mj_id) select pg_temp.g(6), pg_temp.u(n), pg_temp.u(17) from unnest(array[6, 7, 9, 15]) n;
insert into public.groupes (id, gn_id, nom, genre, description, couleur, secret, membres_visibles, ordre) values
  (pg_temp.gr(5), pg_temp.g(6), 'Ceux du Barrage', 'faction', 'Ils ont l''eau et l''électricité.', '#1e6091', false, true, 1),
  (pg_temp.gr(6), pg_temp.g(6), 'La Caravane', 'faction', 'Nomades et marchands.', '#c96a2e', false, true, 2);
insert into public.groupe_membres (groupe_id, user_id, gn_id)
select pg_temp.gr(case when n % 2 = 0 then 5 else 6 end), pg_temp.u(n), pg_temp.g(6) from unnest(array[6, 7, 9, 15, 21, 22, 23, 24, 25]) n;
insert into public.personnages (gn_id, joueur_id, nom, concept, description, statut, archetype_id, competences, sexe, age, valide_referent_par, valide_referent_le,
                                valide_mjplus_par, valide_mjplus_le, updated_at)
select pg_temp.g(6), pg_temp.u(n), nom, concept, 'Envoyé par les siens au Fort de la Pointe.', case when n = 9 then 'soumis' else 'valide' end, pg_temp.a(arch),
       jsonb_build_array(pg_temp.c(arch + 4), pg_temp.c(16)), sexe, age, case when n <> 9 then pg_temp.u(16) end, case when n <> 9 then now() - interval '12 days' end,
       case when n <> 9 then pg_temp.u(16) end, case when n <> 9 then now() - interval '12 days' end, now() - interval '12 days'
from (values (6, 'Rouille', 'Ancien garde du Barrage', 10, 'homme', 47), (7, 'Fusible', 'Électricienne autodidacte', 11, 'femme', 26), (9, 'La Doyenne', 'Mémoire vivante de la Caravane', 11, 'femme', 70),
  (15, 'Boussole', 'Pisteur solitaire', 10, 'homme', 30), (21, 'Sel', 'Marchande de sel', 10, 'femme', 35), (22, 'Bidon', 'Porteur d''eau', 10, 'homme', 41), (23, 'Étincelle', 'Apprentie radio', 11, 'femme', 18),
  (24, 'Docteur Plâtre', 'Rebouteux', 11, 'homme', 52), (25, 'Mouette', 'Vigie', 10, 'femme', 21)) t(n, nom, concept, arch, sexe, age);
insert into public.fiches_pnj (gn_id, user_id, champs) values
  (pg_temp.g(6), pg_temp.u(12), '{"disponibilites": "Samedi", "limites": "Pas de contact au sol"}'), (pg_temp.g(6), pg_temp.u(31), '{"disponibilites": "Tout le week-end"}');
insert into public.liens_persos (gn_id, de, vers, type, description, reciproque, connu) values
  (pg_temp.g(6), pg_temp.u(7), pg_temp.u(15), 'amour', 'Ils s''écrivent par radio sans s''être jamais vus.', true, true),
  (pg_temp.g(6), pg_temp.u(9), pg_temp.u(21), 'autre', 'La Doyenne lui a appris à lire.', false, true);
insert into public.chartes (gn_id, version, blocs, publiee_par, created_at) values
  (pg_temp.g(6), 1, '[{"titre": "Sécurité", "texte": "Les remparts sont interdits la nuit. **Stop** arrête toute scène."}]', pg_temp.u(16), now() - interval '60 days');
insert into public.charte_acceptations (gn_id, user_id, version, accepte_le)
select pg_temp.g(6), user_id, 1, created_at from public.participations where gn_id = pg_temp.g(6) and role in ('joueur', 'pnj');
insert into public.droits_image (gn_id, user_id, choix, choisi_le)
select pg_temp.g(6), user_id, 'oui', created_at from public.participations where gn_id = pg_temp.g(6) and role in ('joueur', 'pnj');
insert into public.referents_bienetre (gn_id, user_id, contact) values (pg_temp.g(6), pg_temp.u(16), 'Zoé, brassard violet, à l''accueil');
insert into public.taches (gn_id, ordre, titre, verification, description, echeance) values
  (pg_temp.g(6), 1, 'Compléter mon profil', 'profil_complet', null, null), (pg_temp.g(6), 2, 'Remplir « Venir au GN »', 'logistique_remplie', null, current_date - 3),
  (pg_temp.g(6), 3, 'Vérifier mon équipement', 'manuelle', 'Lampe, gants, bonnes chaussures.', current_date + 3);
insert into public.taches_faites (tache_id, joueur_id, gn_id, fait_le)
select t.id, pg_temp.u(j), t.gn_id, now() - interval '1 day' from public.taches t, unnest(array[6, 15, 21, 24]) j where t.gn_id = pg_temp.g(6) and t.verification = 'manuelle';
insert into public.faq (gn_id, rubrique, question, reponse, ordre) values (pg_temp.g(6), 'Sur place', 'Y a-t-il du réseau ?', 'Non, et c''est voulu : prévenez vos proches.', 0);
insert into public.logistique_reglages (gn_id, reglages) values (pg_temp.g(6), jsonb_build_object(
  'adresse', 'Fort de la Pointe, 29000 Quimper (fictif)', 'accueil', 'Vendredi de 16 h à 20 h.', 'acces', 'Dernier kilomètre à pied.', 'a_apporter', E'Duvet chaud\nLampe\nGobelet',
  'date_limite', to_char(current_date - 3, 'YYYY-MM-DD'), 'verrou', true, 'capacites', '{"Casemate": 10}'::jsonb));
-- arrivées réparties ; le plan de couchage est fait
insert into public.logistique (gn_id, user_id, arrivee_jour, arrivee_heure, depart_jour, depart_heure, repas, couchage, place, aide_avant, aide_apres, rempli_le)
select pg_temp.g(6), pg_temp.u(n), current_date + 4, make_time(16 + n % 4, 0, 0), current_date + 6, '14:00', array['Vendredi soir', 'Samedi', 'Dimanche matin'],
       case when n % 5 = 0 then 'Tente' else 'Casemate' end, case when n % 5 > 0 then 'Casemate ' || (1 + n % 2) end, n % 3 = 0, n % 4 = 0, now() - interval '10 days'
from unnest(array[6, 7, 9, 15, 21, 22, 23, 24, 12, 31]) n;
insert into public.dotations (gn_id, source, pour, objet, quantite, note) values
  (pg_temp.g(6), 'base', 'tous', 'Ration', 3, null), (pg_temp.g(6), 'base', 'joueurs', 'Jeton de troc', 5, null), (pg_temp.g(6), 'base', 'pnj', 'Gilet PNJ', 1, 'À rendre');
insert into public.dotations (gn_id, source, competence_id, objet, quantite) values (pg_temp.g(6), 'competence', pg_temp.c(15), 'Radio (accessoire)', 1);
-- PAF solidaire : les quatre situations
insert into public.paiements (gn_id, user_id, montant_du, montant_paye, moyen, note, solidaire_statut, solidaire_prix, maj_par) values
  (pg_temp.g(6), pg_temp.u(6), 70, 85, 'HelloAsso', '15 € de plus pour la PAF solidaire', null, null, pg_temp.u(16)),
  (pg_temp.g(6), pg_temp.u(7), 45, 45, 'HelloAsso', null, 'accepte', 45, pg_temp.u(16)), (pg_temp.g(6), pg_temp.u(9), null, 0, null, null, 'demande', null, null),
  (pg_temp.g(6), pg_temp.u(15), null, 0, null, null, 'propose', 50, pg_temp.u(16)), (pg_temp.g(6), pg_temp.u(21), 70, 70, 'Chèque', null, 'refuse', null, pg_temp.u(16)),
  (pg_temp.g(6), pg_temp.u(22), 70, 70, 'HelloAsso', null, null, null, pg_temp.u(16)), (pg_temp.g(6), pg_temp.u(23), 70, 0, null, null, null, null, pg_temp.u(16));
insert into public.annonces (gn_id, titre, contenu, publie_le, created_at, email_cible, email_envoye_le) values
  (pg_temp.g(6), 'Dernières consignes', E'On y est presque !\n\n- Arrivée **vendredi entre 16 h et 20 h**\n- Le dernier kilomètre se fait à pied\n- Prévoyez du chaud', now() - interval '1 day', now() - interval '1 day', 'tous', now() - interval '1 day');
insert into public.tablees (id, gn_id, nom, cree_par, created_at) values (pg_temp.c(303), pg_temp.g(6), 'Les Rennais', pg_temp.u(6), now() - interval '30 days');
insert into public.tablee_membres (tablee_id, gn_id, user_id, rejoint_le) select pg_temp.c(303), pg_temp.g(6), pg_temp.u(n), now() - interval '29 days' from unnest(array[6, 21, 22]) n;
-- documents à recevoir : validé, refusé, en attente
insert into public.documents_demandes (id, gn_id, titre, consigne, pour, obligatoire, echeance, ordre) values
  (pg_temp.c(103), pg_temp.g(6), 'Attestation d''assurance', 'Responsabilité civile, au nom du participant.', 'tous', true, current_date + 2, 1);
insert into public.documents_recus (demande_id, gn_id, user_id, nom, chemin, statut, motif, depose_le, traite_le, traite_par)
select pg_temp.c(103), pg_temp.g(6), pg_temp.u(n), 'Attestation.pdf', pg_temp.g(6) || '/envois/' || pg_temp.u(n) || '/donnees-test-attestation.pdf', statut,
       case when statut = 'refuse' then 'L''attestation est périmée depuis janvier : pouvez-vous envoyer la nouvelle ?' end, now() - interval '6 days',
       case when statut <> 'recu' then now() - interval '5 days' end, case when statut <> 'recu' then pg_temp.u(17) end
from (values (6, 'valide'), (7, 'refuse'), (15, 'recu'), (21, 'valide')) t(n, statut);

-- C. Un GN désactivé par son ORGA+ (invisible de tous, que l'admin peut réactiver ou supprimer)
insert into public.gns (id, slug, nom, sous_titre, statut, date_debut, date_fin, lieu, presentation, places_max, prix_joueur, desactive_le, desactive_par, created_at) values
  (pg_temp.g(7), 'le-festin-des-corbeaux', 'Le Festin des Corbeaux', 'GN médiéval (annulé)', 'publie', current_date + 90, current_date + 91, 'Lieu perdu (fictif)',
   'Le lieu s''est désisté, le projet est en pause.', 25, '60 €', now() - interval '8 days', pg_temp.u(13), now() - interval '50 days');
insert into public.participations (gn_id, user_id, role, droits, created_at) values (pg_temp.g(7), pg_temp.u(13), 'mjplus', '{}', now() - interval '50 days');

-- ---------------------------------------------------------------------
--  D. PAF solidaire et formulaires sur Valmont
-- ---------------------------------------------------------------------
-- 65 € pour 3 personnes. Inès a payé 110 € (15 € de plus que le prix), Hugo a la PAF solidaire, Nathan attend une proposition
update public.gns set modules = modules || '{"solidaire": true, "formulaires": true}', solidaire_prix = 65, solidaire_places = 3 where id = pg_temp.g(1);
update public.paiements set montant_paye = 110 where gn_id = pg_temp.g(1) and user_id = pg_temp.u(4);
update public.paiements set montant_du = 65, montant_paye = 50, note = 'Reste 15 € à payer sur place', solidaire_statut = 'accepte', solidaire_prix = 65
  where gn_id = pg_temp.g(1) and user_id = pg_temp.u(5);
update public.paiements set montant_du = null, montant_paye = 0, solidaire_statut = 'demande' where gn_id = pg_temp.g(1) and user_id = pg_temp.u(6);

create or replace function pg_temp.f(n int) returns uuid language sql immutable as
$$ select ('f0f0f0f0-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid $$;
insert into public.formulaires (id, gn_id, titre, intro, pour, cible_groupes, anonyme, echeance, statut, ouvert_le, created_at, questions) values
  (pg_temp.f(1), pg_temp.g(1), 'Vos envies de jeu', 'Pour écrire des intrigues qui vous plaisent. **Il n''y a pas de mauvaise réponse.**', 'joueurs', null, false, current_date + 30, 'ouvert', now() - interval '8 days', now() - interval '9 days',
   '[{"id":"q1","type":"choix","libelle":"Quel rythme de jeu préférez-vous ?","obligatoire":true,"options":["Calme, du temps pour discuter","Un mélange des deux","Intense, toujours une urgence"]},
     {"id":"q2","type":"multiple","libelle":"Qu''aimeriez-vous vivre ?","options":["Enquête","Secrets de famille","Romance","Société secrète"],"autre":true},
     {"id":"q3","type":"echelle","libelle":"À quel point l''horreur vous convient-elle ?","max":5,"min_texte":"Pas du tout","max_texte":"J''adore"},
     {"id":"q4","type":"long","libelle":"Une scène que vous rêvez de jouer ?","aide":"Quelques lignes suffisent."}]'),
  (pg_temp.f(2), pg_temp.g(1), 'Ateliers du samedi', null, 'tous', null, false, null, 'brouillon', null, now() - interval '3 days',
   '[{"id":"q1","type":"liste","libelle":"Votre atelier","obligatoire":true,"options":["Danse de salon","Escrime","Écriture de lettres"]},
     {"id":"q2","type":"nombre","libelle":"Combien d''accessoires pouvez-vous prêter ?"}]'),
  (pg_temp.f(3), pg_temp.g(1), 'Exemple : tous les types de questions', 'Ce formulaire montre **chaque type de question** possible. Il s''adresse aux joueurs et aux PNJ.', 'tous', null, false, current_date + 45, 'ouvert', now() - interval '4 days', now() - interval '5 days',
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
     {"id":"q8","type":"date","libelle":"Date : quand serez-vous libre pour un appel avec l''orga ?"}]'),
  (pg_temp.f(4), pg_temp.g(1), 'Vos peurs et vos limites', 'Réponses **anonymes** : personne ne saura qui a écrit quoi.', 'joueurs', null, true, current_date + 20, 'ouvert', now() - interval '6 days', now() - interval '6 days',
   '[{"id":"q1","type":"multiple","libelle":"Que préférez-vous ne pas croiser en jeu ?","options":["Araignées","Enfermement","Sang","Cris"],"autre":true},{"id":"q2","type":"long","libelle":"Autre chose à nous dire ?"}]'),
  (pg_temp.f(5), pg_temp.g(1), 'L''arbre de la famille', null, 'joueurs', array[pg_temp.gr(1)], false, current_date - 2, 'clos', now() - interval '20 days', now() - interval '21 days',
   '[{"id":"q1","type":"texte","libelle":"De qui êtes-vous l''héritier ?","obligatoire":true}]'),
  (pg_temp.f(6), pg_temp.g(6), 'Pour l''équipe cuisine', null, 'tous', null, false, current_date + 2, 'ouvert', now() - interval '2 days', now() - interval '2 days',
   '[{"id":"q1","type":"choix","libelle":"Café ou thé ?","obligatoire":true,"options":["Café","Thé","Rien"]}]');
insert into public.formulaire_reponses (formulaire_id, gn_id, user_id, reponses)
select pg_temp.f(f), pg_temp.g(case when f = 6 then 6 else 1 end), pg_temp.u(n), r
from (values
  (1, 5, '{"q1":"Un mélange des deux","q2":["Enquête","Romance"],"q3":"3","q4":"Une confession au coin du feu."}'::jsonb),
  (1, 6, '{"q1":"Intense, toujours une urgence","q2":["Société secrète","Un duel"],"q3":"5"}'),
  (1, 7, '{"q1":"Un mélange des deux","q2":["Enquête","Secrets de famille"],"q3":"4","q4":"La lecture du testament tourne mal."}'),
  (1, 10, '{"q1":"Calme, du temps pour discuter","q2":["Secrets de famille"],"q3":"1"}'),
  (1, 21, '{"q1":"Calme, du temps pour discuter","q2":["Secrets de famille","Romance"],"q3":"2"}'),
  (1, 24, '{"q1":"Un mélange des deux","q2":["Enquête"],"q3":"3","q4":"Une autopsie qui révèle tout."}'),
  (3, 5, jsonb_build_object('q1', 'Le Corbeau', 'q2', 'Le soir où il a trouvé la porte de la crypte ouverte.', 'q3', 'Au manoir', 'q4', '["Escrime","Spiritisme"]'::jsonb, 'q5', 'L', 'q6', '8', 'q7', '6', 'q8', (current_date + 10)::text)),
  (3, 6, jsonb_build_object('q1', 'Plume', 'q2', 'Une lettre brûlée avant d''avoir été lue.', 'q3', 'Sous tente', 'q4', '["Écriture de lettres","Tarot"]'::jsonb, 'q5', 'M', 'q6', '5', 'q7', '10', 'q8', (current_date + 12)::text)),
  (3, 7, jsonb_build_object('q1', 'La Discrète', 'q3', 'Au manoir', 'q4', '["Danse de salon","Spiritisme"]'::jsonb, 'q5', 'S', 'q6', '9', 'q8', (current_date + 10)::text)),
  (3, 10, jsonb_build_object('q1', 'Docteur', 'q2', 'Son premier patient, qu''il n''a pas pu sauver.', 'q3', 'Chez un ami à Angers', 'q5', 'M', 'q6', '3', 'q7', '0')),
  (3, 11, jsonb_build_object('q1', 'Le Majordome', 'q3', 'Au manoir', 'q4', '["Danse de salon"]'::jsonb, 'q5', 'XL', 'q6', '10', 'q7', '4', 'q8', (current_date + 14)::text)),
  (4, 7, '{"q1":["Araignées"]}'), (4, 10, '{"q1":["Enfermement","Cris"],"q2":"Prévenez-moi avant les scènes dans la crypte."}'),
  (4, 22, '{"q1":["Sang"]}'), (4, 27, '{"q1":["Araignées","Clowns"]}'),
  (5, 5, '{"q1":"De ma mère, la sœur du comte."}'), (5, 21, '{"q1":"Du comte lui-même, je suis l''aînée."}'),
  (6, 6, '{"q1":"Café"}'), (6, 21, '{"q1":"Thé"}')) t(f, n, r);

-- ---------------------------------------------------------------------
--  E. Le reste : partenaire refusé, vitrine en brouillon, demande devenue GN, journal, statistiques
-- ---------------------------------------------------------------------
insert into public.gn_partenaires (gn_id, partenaire_id, statut, presence, message, motif_refus, demande_par, decide_par, decide_le) values
  (pg_temp.g(6), pg_temp.v(3), 'refuse', 'Stand de cuir', 'Bonjour, avez-vous une place pour nous ?', 'Le fort n''est accessible qu''à pied : impossible d''y amener un stand.', pg_temp.u(10), pg_temp.u(16), now() - interval '20 days');
insert into public.vitrine_brouillons (vitrine_id, donnees, statut, updated_par)
select pg_temp.v(1), public.vitrine_en_ligne(pg_temp.v(1)) || '{"accroche": "Association de GN en Haute-Savoie, dix ans déjà !"}', 'brouillon', pg_temp.u(1);
insert into public.demandes (id, motif, nom, email, sujet, message, details, user_id, statut, gn_cree, created_at) values
  (pg_temp.c(408), 'creer_gn', 'Camille Durand', 'camille.durand@forgerole-test.invalid', 'Un GN viking', 'Bonjour, nous préparons un GN viking pour l''été.',
   '{"nom_gn": "Les Cendres du Nord", "asso": "Les Compagnons de Valmont", "joueurs": "40"}', pg_temp.u(1), 'traitee', pg_temp.g(3), now() - interval '21 days');
insert into public.journal (gn_id, auteur, table_nom, operation, cible, champs, created_at) values
  (pg_temp.g(1), pg_temp.u(1), 'personnages', 'UPDATE', pg_temp.u(4), array['statut', 'valide_mjplus_le'], now() - interval '19 days'),
  (pg_temp.g(1), pg_temp.u(3), 'participations', 'UPDATE', pg_temp.u(10), array['inscription_valide_le'], now() - interval '10 days'),
  (pg_temp.g(1), pg_temp.u(3), 'paiements', 'UPDATE', pg_temp.u(5), array['montant_paye'], now() - interval '4 days'),
  (pg_temp.g(6), pg_temp.u(16), 'annonces', 'INSERT', null, null, now() - interval '1 day');
-- e-mails fictifs de la page Statistiques, sur cinq mois (les adresses en .invalid ne reçoivent rien, donc rien n'est compté tout seul)
insert into public.stats_courriels (jour, gn_id, motif, nb)
select current_date - j, g.id, m.motif, 1 + (abs(hashtext(g.slug || m.motif || j)) % m.nb)
from public.gns g
cross join (values ('inscription_validee', 4), ('lettre', 30), ('relance', 12), ('rappel_tache', 9), ('equipe_demande', 3)) m(motif, nb)
cross join generate_series(3, 150, 9) j
where g.id in (pg_temp.g(1), pg_temp.g(2), pg_temp.g(4), pg_temp.g(6)) and abs(hashtext(g.slug || j || m.motif)) % 3 > 0
on conflict do nothing;
