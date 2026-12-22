#!/usr/bin/env bash
# Attend que test.forgerole.fr serve bien les fichiers de ce commit, et que la base de test ait fini sa mise à jour.
# Un autre envoi arrivé entre-temps annule ces tests (voir concurrency dans tests.yml).
set -uo pipefail
cd "$(dirname "$0")/.."
site=https://test.forgerole.fr
publie() {
  for f in espace.html js/espace.js js/ui.js css/style.css; do
    # ?t= : évite une ancienne copie gardée en mémoire par Cloudflare
    curl -sSL --max-time 20 "$site/$f?t=$RANDOM$RANDOM" | cmp -s - "$f" || { echo "  $f pas encore à jour"; return 1; }
  done
}
base_prete() {
  local reste
  reste=$(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/supabase.yml/runs?branch=$GITHUB_REF_NAME&per_page=10" \
    --jq '[.workflow_runs[] | select(.status != "completed")] | length') || return 1
  [ "$reste" = 0 ] || { echo "  mise à jour de la base en cours"; return 1; }
}
sleep 20 # le temps que l'autre travail démarre
for _ in $(seq 60); do
  if publie && base_prete; then echo "Site et base à jour."; exit 0; fi
  sleep 15
done
echo "::error::Après 15 minutes, test.forgerole.fr n'a pas la version publiée (ou la base n'a pas fini sa mise à jour)."
exit 1
