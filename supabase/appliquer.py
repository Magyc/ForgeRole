"""Applique supabase/schema.sql en un seul envoi (lancé par .github/workflows/supabase.yml).

psql envoie le fichier instruction par instruction : un aller-retour entre GitHub et la base pour chacune,
soit 1 min 30 à 3 min dans une seule transaction, pendant laquelle les tables modifiées sont verrouillées
et le site ne répond plus. Ici tout part d'un coup : quelques secondes. Même garantie : tout passe ou rien ne change.

Adresse de la base dans la variable DB_URL. Usage : python3 supabase/appliquer.py supabase/schema.sql
"""
import os
import sys
import time

import psycopg2

with open(sys.argv[1], encoding='utf-8') as f:
    sql = f.read()

# Tout est dans une seule transaction : si le site ou une tâche planifiée bloque la base au même moment
# (interblocage, table occupée), rien n'a changé et on peut recommencer.
ESSAIS = 4
for essai in range(1, ESSAIS + 1):
    connexion = psycopg2.connect(os.environ['DB_URL'], connect_timeout=30)
    debut = time.monotonic()
    try:
        # « with » : valide la transaction à la fin, l'annule si une instruction échoue
        with connexion, connexion.cursor() as c:
            # une table occupée trop longtemps : on abandonne plutôt que de bloquer le site derrière nous
            c.execute("set local lock_timeout = '60s'")
            c.execute(sql)
        break
    except (psycopg2.errors.DeadlockDetected, psycopg2.errors.LockNotAvailable) as e:
        if essai == ESSAIS:
            print(f'::error::Base inchangée après {ESSAIS} essais : {str(e).strip()}')
            sys.exit(1)
        print(f'Base occupée (essai {essai} sur {ESSAIS}), nouvel essai dans {5 * essai} s.')
        time.sleep(5 * essai)
    except psycopg2.Error as e:
        print(f'::error::Base inchangée : {str(e).strip()}')
        sys.exit(1)
    finally:
        connexion.close()
print(f'Base à jour en {time.monotonic() - debut:.1f} s.')
