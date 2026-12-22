#!/usr/bin/env bash
# Sauvegarde chiffrée des bases vers R2 (voir .github/workflows/sauvegarde.yml)
    set -euo pipefail
    if [ -z "$PHRASE" ]; then echo "::error::Ajoutez le secret SAUVEGARDE_MOT_DE_PASSE (les sauvegardes sont toujours chiffrées)."; exit 1; fi
    f="forgerole-$(date -u +%F).sql.gz.gpg"
    docker run --rm -e DB_URL postgres:17 sh -c 'pg_dump "$DB_URL" --no-owner --no-privileges --schema=public --schema=auth' \
      | gzip -9 \
      | gpg --batch --yes --pinentry-mode loopback --passphrase "$PHRASE" --symmetric --cipher-algo AES256 -o "$f"
    ls -la "$f"
    if [ "$R2_JURIDICTION" = "aucune" ]; then ep="https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com"; else ep="https://$R2_ACCOUNT_ID.eu.r2.cloudflarestorage.com"; fi
    aws s3 cp "$f" "s3://forge-sauvegardes/$f" --endpoint-url "$ep"
    # on garde 30 jours de sauvegardes
    limite=$(date -u -d '30 days ago' +%F)
    aws s3 ls "s3://forge-sauvegardes/" --endpoint-url "$ep" | awk '{print $4}' | while read -r nom; do
      jour=$(echo "$nom" | grep -oE '[0-9]{4}-[0-9]{2}-[0-9]{2}' || true)
      if [ -n "$jour" ] && [[ "$jour" < "$limite" ]]; then aws s3 rm "s3://forge-sauvegardes/$nom" --endpoint-url "$ep"; fi
    done
    # et jamais plus de 1 Go en tout (les plus anciennes partent d'abord), pour rester dans l'offre gratuite
    aws s3 ls "s3://forge-sauvegardes/" --endpoint-url "$ep" | sort -k4 | awk '{print $3, $4}' > liste.txt
    total=$(awk '{s+=$1} END {print s+0}' liste.txt)
    while [ "$total" -gt 1000000000 ] && [ "$(wc -l < liste.txt)" -gt 1 ]; do
      read -r octets nom < liste.txt
      aws s3 rm "s3://forge-sauvegardes/$nom" --endpoint-url "$ep"
      total=$((total - octets)); sed -i 1d liste.txt
    done
    # place prise par les sauvegardes : comptée dans la jauge de stockage du site
    docker run --rm -e DB_URL postgres:17 psql "$DB_URL" -v ON_ERROR_STOP=1 -q \
      -c "insert into public.forge_secrets (cle, valeur) values ('sauvegardes_octets', '$total') on conflict (cle) do update set valeur = excluded.valeur"
