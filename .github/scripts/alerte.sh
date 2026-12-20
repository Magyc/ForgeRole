#!/usr/bin/env bash
# Envoie un e-mail d'alerte à l'admin ForgeRôle par Brevo.
# Usage : alerte.sh "Sujet" "Message"
# Destinataire : le secret GitHub ALERTE_EMAIL (sans lui, rien n'est envoyé : GitHub prévient
# quand même par e-mail le propriétaire du dépôt qu'un travail planifié a échoué).
set -u
sujet="$1"; message="$2"
if [ -z "${ALERTE_EMAIL:-}" ] || [ -z "${BREVO_API_KEY:-}" ]; then
  echo "::warning::Pas d'e-mail d'alerte : ajoutez les secrets ALERTE_EMAIL et BREVO_API_KEY."
  exit 0
fi
lien="${GITHUB_SERVER_URL:-https://github.com}/${GITHUB_REPOSITORY:-}/actions/runs/${GITHUB_RUN_ID:-}"
corps=$(jq -n --arg s "[ForgeRôle] $sujet" --arg m "$message" --arg l "$lien" --arg to "$ALERTE_EMAIL" '{
  sender: { email: "ne-pas-repondre@forgerole.fr", name: "ForgeRôle (alerte)" },
  to: [{ email: $to }], subject: $s,
  textContent: ($m + "\n\nDétails : " + $l)
}')
curl -sS -X POST https://api.brevo.com/v3/smtp/email -H "api-key: $BREVO_API_KEY" -H 'Content-Type: application/json' -d "$corps" -o /dev/null -w "Alerte envoyée (HTTP %{http_code})\n" || true
