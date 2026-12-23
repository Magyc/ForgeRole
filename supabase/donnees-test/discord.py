#!/usr/bin/env python3
# Ménage Discord de la VERSION DE TEST : messages, fils et événements publiés par le bot « ForgeRôle Test ».
# Utilisé par .github/workflows/supabase.yml (branche test seulement, jeton DISCORD_BOT_TOKEN du bot de test).
#   python3 discord.py inventaire garder.json   -> compte ce qui serait effacé, sans rien toucher
#   python3 discord.py nettoyer garder.json     -> efface
# garder.json : {"garder": ["id", ...], "salons": ["id", ...], "roles": ["id", ...]}
#   garder = messages et fils d'installation du serveur (bienvenue, liens, « À lire » des forums) : jamais effacés
#   evenements, liens, serveurs = ce qui concerne les GN et vitrines des vrais comptes : jamais effacé
#   salons / roles = salons et rôles créés pour les GN fictifs (effacés en mode nettoyer)
# Ne touche à rien qui n'a pas été publié par le bot lui-même.
import json, os, re, sys, time, urllib.request, urllib.error

API = 'https://discord.com/api/v10'
JETON = os.environ.get('DISCORD_BOT_TOKEN', '')
MODE = sys.argv[1] if len(sys.argv) > 1 else 'inventaire'
CONF = json.load(open(sys.argv[2])) if len(sys.argv) > 2 else {}
GARDER = set(CONF.get('garder') or [])
EVENEMENTS = set(CONF.get('evenements') or [])
SERVEURS = set(CONF.get('serveurs') or [])
LIENS = [re.compile(re.escape(x) + r'(?![\w-])') for x in CONF.get('liens') or []]
EFFACER = MODE == 'nettoyer'


# Ce message renvoie-t-il vers un GN ou une vitrine à garder ?
def a_garder(m):
    texte = json.dumps(m)
    return any(x.search(texte) for x in LIENS)


def appel(methode, chemin, corps=None):
    for _ in range(8):
        req = urllib.request.Request(API + chemin, method=methode, data=None if corps is None else json.dumps(corps).encode())
        req.add_header('Authorization', f'Bot {JETON}')
        req.add_header('User-Agent', 'DiscordBot (https://forgerole.fr, 1.0)')
        req.add_header('X-Audit-Log-Reason', 'ForgeRole%20%3A%20remise%20a%20zero%20du%20site%20de%20test')
        if corps is not None:
            req.add_header('Content-Type', 'application/json')
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                t = r.read()
                return json.loads(t) if t else None
        except urllib.error.HTTPError as e:
            t = e.read()
            if e.code == 429:
                time.sleep(min(float(json.loads(t or b'{}').get('retry_after', 1)), 30) + 0.2)
                continue
            if e.code == 404:
                return None
            print(f'  ! Discord {e.code} {methode} {chemin} : {t[:200]!r}')
            return None
    return None


if not JETON:
    print('Pas de jeton de bot : rien à faire.')
    sys.exit(0)

moi = appel('GET', '/users/@me')
if not moi:
    print('Jeton refusé par Discord.')
    sys.exit(0)
bot = moi['id']
print(f"Bot : {moi.get('username')} ({bot}) — mode {MODE}")
total = {'messages': 0, 'fils': 0, 'evenements': 0, 'salons': 0, 'roles': 0}

for g in appel('GET', '/users/@me/guilds') or []:
    gid = g['id']
    if gid in SERVEURS:
        print('Un serveur relié au GN d\'un vrai compte : laissé tel quel.')
        continue
    print(f"Serveur « {g['name']} »")
    salons = appel('GET', f'/guilds/{gid}/channels') or []
    # 1. événements créés par le bot
    for ev in appel('GET', f'/guilds/{gid}/scheduled-events') or []:
        if ev.get('creator_id') == bot and ev['id'] not in EVENEMENTS and not a_garder(ev):
            total['evenements'] += 1
            print(f"  événement : {ev.get('name')}")
            if EFFACER:
                appel('DELETE', f"/guilds/{gid}/scheduled-events/{ev['id']}")
    # 2. fils (forums) ouverts par le bot, sauf les fils épinglés « À lire »
    fils = list((appel('GET', f'/guilds/{gid}/threads/active') or {}).get('threads', []))
    for s in salons:
        if s['type'] in (0, 5, 15):
            fils += (appel('GET', f"/channels/{s['id']}/threads/archived/public?limit=100") or {}).get('threads', [])
    vus = set()
    for f in fils:
        if f['id'] in vus:
            continue
        vus.add(f['id'])
        if f.get('owner_id') == bot and f['id'] not in GARDER:
            if LIENS and any(a_garder(m) for m in appel('GET', f"/channels/{f['id']}/messages?limit=100") or []):
                GARDER.add(f['id'])
                continue
            total['fils'] += 1
            print(f"  fil : {f.get('name')}")
            if EFFACER:
                appel('DELETE', f"/channels/{f['id']}")
    # 3. messages du bot dans les salons texte et annonces (et les fils restants)
    lieux = [s for s in salons if s['type'] in (0, 5)] + [f for f in fils if f['id'] in GARDER or f.get('owner_id') != bot]
    for s in lieux:
        a_effacer, avant = [], None
        while True:
            q = f"/channels/{s['id']}/messages?limit=100" + (f'&before={avant}' if avant else '')
            page = appel('GET', q) or []
            if not page:
                break
            for m in page:
                if m['author']['id'] == bot and m['id'] not in GARDER and m.get('type') in (0, 19, 20, 21) and not a_garder(m):
                    a_effacer.append(m['id'])
            avant = page[-1]['id']
            if len(page) < 100:
                break
        if a_effacer:
            total['messages'] += len(a_effacer)
            print(f"  #{s.get('name')} : {len(a_effacer)} message(s)")
            if EFFACER:
                # messages de moins de 14 jours : effacés par paquets de 100 ; sinon un par un
                recents = [i for i in a_effacer if (time.time() * 1000 - ((int(i) >> 22) + 1420070400000)) < 13.5 * 86400000]
                anciens = [i for i in a_effacer if i not in recents]
                for k in range(0, len(recents), 100):
                    lot = recents[k:k + 100]
                    if len(lot) == 1:
                        appel('DELETE', f"/channels/{s['id']}/messages/{lot[0]}")
                    else:
                        appel('POST', f"/channels/{s['id']}/messages/bulk-delete", {'messages': lot})
                for i in anciens:
                    appel('DELETE', f"/channels/{s['id']}/messages/{i}")
    # 4. salons et rôles créés pour les GN fictifs
    ids_salons = {s['id']: s for s in salons}
    for sid in CONF.get('salons') or []:
        if sid in ids_salons:
            total['salons'] += 1
            print(f"  salon de GN fictif : {ids_salons[sid].get('name')}")
            if EFFACER:
                appel('DELETE', f'/channels/{sid}')
    roles = {r['id']: r for r in appel('GET', f'/guilds/{gid}/roles') or []}
    for rid in CONF.get('roles') or []:
        if rid in roles:
            total['roles'] += 1
            print(f"  rôle de GN fictif : {roles[rid].get('name')}")
            if EFFACER:
                appel('DELETE', f'/guilds/{gid}/roles/{rid}')

print(('Effacé : ' if EFFACER else 'À effacer : ') + ', '.join(f'{v} {k}' for k, v in total.items()))
