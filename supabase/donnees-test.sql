-- =====================================================================
--  Données fictives pour la VERSION DE TEST (test.forgerole.fr) uniquement.
--  Lancé par .github/workflows/supabase.yml, seulement sur la branche test (base de test).
--  Version du jeu de données ci-dessous : tant que la base a déjà cette version, rien n'est refait
--  (les essais de Ferdi sont gardés). Pour tout remettre à zéro : augmenter la version.
--  À chaque nouvelle version, le workflow efface d'abord les publications du bot sur les serveurs
--  Discord de test (donnees-test/discord.py), dépose les images (donnees-test/images.tsv) sur R2
--  sous test/, puis ce script efface l'ancien jeu (purge.sql) et installe le nouveau (jeu.sql).
--  Pendant la bêta (des testeurs inscrits), le workflow refuse la remise à zéro, sauf si accord_beta porte la même version.
--  Les vrais comptes, leurs GN et leurs vitrines sont toujours gardés (purge.sql).
--  Comptes : adresses en @forgerole-test.invalid (aucun e-mail envoyé), sans mot de passe connu.
-- =====================================================================
\set version '3'
-- accord de l'admin ForgeRôle pour remettre à zéro CETTE version alors que des testeurs sont inscrits (sinon refusé)
\set accord_beta '3'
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
