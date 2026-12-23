#!/usr/bin/env bash
# Site de TEST seulement : dépose sur R2 (sous test/) les images et documents des données fictives (images.tsv).
#   images.sh tout        dépose tout (nouvelle version du jeu de données)
#   images.sh manquantes  dépose seulement ce qui n'y est plus
# Il faut R2_ACCOUNT_ID, R2_JURIDICTION et les clés AWS_* ; lancé par .github/workflows/supabase.yml
set -euo pipefail
cd "$(dirname "$0")"
mode=${1:-manquantes}
if [ -z "${R2_ACCOUNT_ID:-}" ] || [ -z "${AWS_ACCESS_KEY_ID:-}" ]; then echo "::warning::R2 non configuré : images non déposées."; exit 0; fi
command -v aws >/dev/null || pip install --quiet awscli
if [ "${R2_JURIDICTION:-}" = "aucune" ]; then hote="$R2_ACCOUNT_ID.r2.cloudflarestorage.com"; else hote="$R2_ACCOUNT_ID.eu.r2.cloudflarestorage.com"; fi
presents=$(mktemp)
if [ "$mode" = manquantes ]; then
  for bucket in forge-public forge-fichiers; do
    aws s3api list-objects-v2 --endpoint-url "https://$hote" --bucket "$bucket" --prefix test/ --query 'Contents[].[Key]' --output text | sed "s|^|$bucket/|" >> "$presents"
  done
fi
n=0
while IFS=$'\t' read -r espace chemin fichier; do
  case "$espace" in ''|'#'*) continue ;; esac
  if [ "$espace" = documents ]; then bucket=forge-public; cle="test/$chemin"; else bucket=forge-fichiers; cle="test/$espace/$chemin"; fi
  if grep -qxF "$bucket/$cle" "$presents"; then continue; fi
  case "$fichier" in *.png) type=image/png ;; *.jpg) type=image/jpeg ;; *.pdf) type=application/pdf ;; *) type=application/octet-stream ;; esac
  aws s3api put-object --endpoint-url "https://$hote" --bucket "$bucket" --key "$cle" --body "images/$fichier" --content-type "$type" > /dev/null
  n=$((n + 1))
done < images.tsv
rm -f "$presents"
echo "$n fichier(s) déposé(s) sur R2 ($mode)."
