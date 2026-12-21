-- =====================================================================
--  Données fictives pour la VERSION DE TEST (test.forgerole.fr) uniquement.
--  Lancé par .github/workflows/supabase.yml, seulement sur la branche test (base de test).
--  Version du jeu de données ci-dessous : tant que la base a déjà cette version, rien n'est refait
--  (les essais de Ferdi sont gardés). Pour tout remettre à zéro : augmenter la version.
--  À chaque nouvelle version, le workflow efface d'abord les publications du bot sur les serveurs
--  Discord de test (donnees-test/discord.py), dépose les images (donnees-test/images.tsv) sur R2
--  sous test/, puis ce script efface l'ancien jeu (purge.sql) et installe le nouveau (jeu.sql).
--  Comptes : mot de passe TestForge2026, adresses en @forgerole-test.invalid (aucun e-mail envoyé).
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
