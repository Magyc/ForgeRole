#!/usr/bin/env bash
# Joue la base complète dans un Postgres vide : schema.sql deux fois (il doit pouvoir être rejoué), les données fictives,
# les droits de chacun, les actions irréversibles, la bêta, puis l'ouverture et la fermeture du compte admin fictif.
# Usage : DB_URL="adresse d'une base VIDE et locale" tests/base/verifier.sh   (psycopg2 nécessaire, PYTHON pour choisir l'interpréteur)
set -euo pipefail
cd "$(dirname "$0")/../.."
case "$DB_URL" in *supabase*) echo "Jamais sur une vraie base."; exit 1 ;; esac
sql() { psql "$DB_URL" -v ON_ERROR_STOP=1 -q "$@"; }
sql -f tests/base/supabase-local.sql
"${PYTHON:-python3}" supabase/appliquer.py supabase/schema.sql
"${PYTHON:-python3}" supabase/appliquer.py supabase/schema.sql
sql -1 -f supabase/donnees-test.sql
# remise à zéro du jeu de données : ses images, qui gardent la même adresse, ne doivent pas partir au ménage
sql -c "update public.forge_secrets set valeur = 'ancienne' where cle = 'donnees_test_version'"
sql -1 -f supabase/donnees-test.sql
test "$(sql -Atc "select count(*) from public.fichiers_a_supprimer f where exists (select 1 from public.stockage_objets s where s.cle = f.bucket || '/' || f.chemin)")" = 0 \
  || { echo "::error::Remise à zéro : des images du jeu de données seraient effacées."; exit 1; }
sql -f tests/base/droits.sql
sql -f tests/base/irreversibles.sql
sql -f supabase/donnees-test/beta.sql
sql -f supabase/donnees-test/beta.sql
sql -f tests/base/beta.sql
for i in 1 2; do sql -f tests/base/admin-fictif-ouvrir.sql; sql -f tests/base/admin-fictif-fermer.sql; done
test "$(sql -Atc "select count(*) from public.profiles where super_admin")" = 0 || { echo "::error::Le compte admin fictif garde ses droits après les tests."; exit 1; }
echo "Base : tout est bon."
