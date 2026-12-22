#!/usr/bin/env bash
# Sauvegarde chiffrée de la base de test (bêta) vers R2 : même bucket, même chiffrement, même nettoyage que la prod
set -euo pipefail
f="test-forgerole-$(date -u +%F).sql.gz.gpg"
docker run --rm -e DB_URL_TEST postgres:17 sh -c 'pg_dump "$DB_URL_TEST" --no-owner --no-privileges --schema=public --schema=auth' \
  | gzip -9 \
  | gpg --batch --yes --pinentry-mode loopback --passphrase "$PHRASE" --symmetric --cipher-algo AES256 -o "$f"
ls -la "$f"
if [ "$R2_JURIDICTION" = "aucune" ]; then ep="https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com"; else ep="https://$R2_ACCOUNT_ID.eu.r2.cloudflarestorage.com"; fi
aws s3 cp "$f" "s3://forge-sauvegardes/$f" --endpoint-url "$ep"
