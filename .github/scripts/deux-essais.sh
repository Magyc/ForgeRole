#!/usr/bin/env bash
# Joue une commande et, si elle échoue, la rejoue une fois après une pause : un incident passager ne déclenche pas d'alerte.
# Usage : deux-essais.sh <pause en secondes> commande [arguments…]
set -u
pause="$1"; shift
"$@" && exit 0
echo "::warning::Premier essai raté, on recommence dans $pause secondes."
sleep "$pause"
exec "$@"
