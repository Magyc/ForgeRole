#!/usr/bin/env python3
# Génère les images ORIGINALES du jeu de données de test (photos de profil illustrées, logos, bannières,
# photos souvenir, documents PDF). Lancé à la main, une fois : les fichiers produits sont versionnés dans
# supabase/donnees-test/images/ et déposés sur R2 (préfixe test/) par le workflow de la branche test.
#   python3 supabase/donnees-test/generer-images.py
import math, os, random
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ICI = os.path.dirname(os.path.abspath(__file__))
SORTIE = os.path.join(ICI, 'images')
os.makedirs(SORTIE, exist_ok=True)
POLICES = os.path.join(ICI, '..', '..', 'css', 'polices')
TITRE = os.path.join(POLICES, 'cinzel.woff2')
TEXTE = os.path.join(POLICES, 'inter.woff2')


def police(chemin, taille):
    return ImageFont.truetype(chemin, taille)


def hexa(c):
    c = c.lstrip('#')
    return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))


def degrade(l, h, haut, bas):
    a, b = hexa(haut), hexa(bas)
    col = Image.new('RGB', (1, h))
    for y in range(h):
        t = y / max(1, h - 1)
        col.putpixel((0, y), tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3)))
    return col.resize((l, h))


def halo(img, xy, rayon, couleur, force=200):
    """lueur douce, calculée au quart de la taille puis agrandie"""
    l, h = img.size
    q = Image.new('L', (l // 4, h // 4), 0)
    d = ImageDraw.Draw(q)
    x, y = xy[0] / 4, xy[1] / 4
    r = rayon / 4
    d.ellipse((x - r, y - r, x + r, y + r), fill=force)
    q = q.filter(ImageFilter.GaussianBlur(r / 2)).resize((l, h))
    img.paste(Image.new('RGB', (l, h), hexa(couleur)), (0, 0), q)


def sauver(img, nom, qualite=86):
    chemin = os.path.join(SORTIE, nom)
    if nom.endswith('.png'):
        img.save(chemin)
    else:
        img.convert('RGB').save(chemin, quality=qualite)
    print(nom, os.path.getsize(chemin) // 1024, 'Ko')


# ---------------------------------------------------------------------
#  Photos de profil illustrées (portraits stylisés, tous différents)
# ---------------------------------------------------------------------
PEAUX = ['#f2d0b5', '#e8b996', '#d49a6a', '#b07a4f', '#8a5a3c', '#f5dcc8', '#c68b5e']
CHEVEUX = ['#2b1d14', '#5a3a22', '#a0662f', '#d8b070', '#1a1a1a', '#7b2e1e', '#b9b2a8', '#4a3425']
FONDS = [('#3b4a6b', '#1d2438'), ('#6b3b4a', '#2e1820'), ('#3b6b5a', '#16302a'), ('#6b5a3b', '#30261a'),
         ('#4a3b6b', '#1f1830'), ('#2f5f7a', '#10283a'), ('#7a4f2f', '#33200f'), ('#55606b', '#22282e')]
HABITS = ['#7a2e2e', '#2e4f7a', '#3f6b3a', '#6b4f8a', '#8a6b2e', '#2e6b6b', '#5a5a5a', '#8a3f5f']


def portrait(nom, graine, coiffure, barbe=False, lunettes=False, accessoire=None):
    rnd = random.Random(graine)
    T = 512
    haut, bas = FONDS[graine % len(FONDS)]
    img = degrade(T, T, haut, bas)
    halo(img, (T * 0.5, T * 0.38), 230, '#ffffff', 40)
    d = ImageDraw.Draw(img)
    peau = PEAUX[graine % len(PEAUX)]
    chev = CHEVEUX[(graine * 3) % len(CHEVEUX)]
    habit = HABITS[(graine * 5) % len(HABITS)]
    cx, cy = T // 2, 230
    # cheveux longs derrière la tête
    if coiffure in ('longs', 'ondules'):
        d.rounded_rectangle((cx - 120, cy - 60, cx + 120, cy + 190), 90, fill=chev)
    # épaules et cou
    d.ellipse((cx - 210, 380, cx + 210, 700), fill=habit)
    d.rectangle((cx - 38, 300, cx + 38, 400), fill=peau)
    d.polygon([(cx - 60, 392), (cx, 450), (cx + 60, 392)], fill=peau)
    # col
    col = tuple(max(0, v - 35) for v in hexa(habit))
    d.line([(cx - 95, 400), (cx, 470), (cx + 95, 400)], fill=col, width=10)
    # tête
    d.ellipse((cx - 95, cy - 120, cx + 95, cy + 110), fill=peau)
    # oreilles
    d.ellipse((cx - 108, cy - 10, cx - 78, cy + 40), fill=peau)
    d.ellipse((cx + 78, cy - 10, cx + 108, cy + 40), fill=peau)
    # coiffures
    if coiffure == 'courts':
        d.chord((cx - 100, cy - 130, cx + 100, cy + 30), 180, 360, fill=chev)
    elif coiffure == 'herisses':
        for i in range(-5, 6):
            x = cx + i * 18
            d.polygon([(x - 16, cy - 60), (x + rnd.randint(-8, 8), cy - 140 - rnd.randint(0, 20)), (x + 16, cy - 60)], fill=chev)
        d.chord((cx - 98, cy - 120, cx + 98, cy + 10), 180, 360, fill=chev)
    elif coiffure == 'chignon':
        d.ellipse((cx - 55, cy - 185, cx + 55, cy - 85), fill=chev)
        d.chord((cx - 100, cy - 128, cx + 100, cy + 40), 180, 360, fill=chev)
    elif coiffure == 'boucles':
        for a in range(0, 360, 24):
            x = cx + 95 * math.cos(math.radians(a - 180)) * 1.05
            y = cy - 30 + 80 * math.sin(math.radians(a - 180))
            if y < cy + 20:
                d.ellipse((x - 34, y - 34, x + 34, y + 34), fill=chev)
    elif coiffure in ('longs', 'ondules'):
        d.chord((cx - 102, cy - 130, cx + 102, cy + 40), 180, 360, fill=chev)
        d.pieslice((cx - 102, cy - 130, cx + 30, cy + 20), 180, 270, fill=chev)
    elif coiffure == 'rase':
        d.chord((cx - 96, cy - 122, cx + 96, cy - 10), 180, 360, fill=tuple(int(v * 0.85) for v in hexa(chev)))
    elif coiffure == 'carre':
        d.chord((cx - 104, cy - 132, cx + 104, cy + 40), 180, 360, fill=chev)
        d.rectangle((cx - 110, cy - 40, cx - 82, cy + 70), fill=chev)
        d.rectangle((cx + 82, cy - 40, cx + 110, cy + 70), fill=chev)
    # yeux, sourcils, nez, bouche
    oeil = '#2a2018'
    for s in (-1, 1):
        x = cx + s * 38
        d.ellipse((x - 9, cy - 2, x + 9, cy + 16), fill=oeil)
        d.ellipse((x - 3, cy + 1, x + 2, cy + 6), fill='#ffffff')
        d.line([(x - 18, cy - 20 + (s * rnd.randint(-2, 2))), (x + 16, cy - 22)], fill=chev, width=6)
    d.line([(cx, cy + 20), (cx - 8, cy + 48), (cx + 4, cy + 50)], fill=tuple(int(v * 0.8) for v in hexa(peau)), width=4)
    joues = tuple(min(255, int(v * 1.0)) for v in hexa('#e88a7a'))
    if graine % 2:
        halo(img, (cx - 55, cy + 45), 22, '#e88a7a', 60)
        halo(img, (cx + 55, cy + 45), 22, '#e88a7a', 60)
        d = ImageDraw.Draw(img)
    d.arc((cx - 32, cy + 50, cx + 32, cy + 82), 15, 165, fill='#7a3b33', width=5)
    if barbe:
        d.chord((cx - 92, cy + 10, cx + 92, cy + 125), 0, 180, fill=chev)
        d.ellipse((cx - 30, cy + 55, cx + 30, cy + 78), fill=peau)
        d.arc((cx - 26, cy + 52, cx + 26, cy + 76), 15, 165, fill='#7a3b33', width=5)
    if lunettes:
        for s in (-1, 1):
            x = cx + s * 38
            d.ellipse((x - 26, cy - 16, x + 26, cy + 32), outline='#1a1a1a', width=5)
        d.line([(cx - 12, cy + 4), (cx + 12, cy + 4)], fill='#1a1a1a', width=5)
    if accessoire == 'boucle':
        d.ellipse((cx - 104, cy + 40, cx - 88, cy + 56), fill='#e0b84a')
        d.ellipse((cx + 88, cy + 40, cx + 104, cy + 56), fill='#e0b84a')
    elif accessoire == 'foulard':
        d.polygon([(cx - 90, 395), (cx + 90, 395), (cx, 470)], fill='#d9a441')
    elif accessoire == 'bandeau':
        d.rectangle((cx - 100, cy - 75, cx + 100, cy - 55), fill='#c0392b')
    sauver(img, nom)


PORTRAITS = [
    ('camille', 'chignon', {}, 'boucle'), ('lucas', 'courts', {'barbe': True}, None), ('lea', 'carre', {'lunettes': True}, None),
    ('ines', 'longs', {}, 'boucle'), ('hugo', 'herisses', {}, None), ('nathan', 'rase', {'barbe': True}, None),
    ('chloe', 'boucles', {}, 'foulard'), ('theo', 'herisses', {}, 'bandeau'), ('manon', 'ondules', {'lunettes': True}, None),
    ('jules', 'courts', {'barbe': True, 'lunettes': True}, None), ('sarah', 'chignon', {}, 'foulard'), ('adam', 'boucles', {}, None),
    ('elodie', 'longs', {}, None), ('raphael', 'courts', {}, 'foulard'), ('yanis', 'rase', {}, None),
    ('zoe', 'carre', {}, 'boucle'), ('bastien', 'herisses', {'lunettes': True}, None), ('margaux', 'ondules', {}, 'boucle'),
]


# ---------------------------------------------------------------------
#  Décors des bannières (scènes nocturnes stylisées)
# ---------------------------------------------------------------------
def etoiles(d, l, h, n, graine, hmax=0.6):
    rnd = random.Random(graine)
    for _ in range(n):
        x, y = rnd.randint(0, l), rnd.randint(0, int(h * hmax))
        r = rnd.choice([1, 1, 1, 2])
        v = rnd.randint(150, 255)
        d.ellipse((x - r, y - r, x + r, y + r), fill=(v, v, min(255, v + 10)))


def collines(d, l, h, base, amplitude, couleur, graine, pas=40):
    rnd = random.Random(graine)
    pts = [(0, h)]
    y = base
    for x in range(0, l + pas, pas):
        y = base + amplitude * math.sin(x / 260 + graine) + rnd.randint(-amplitude // 4, amplitude // 4)
        pts.append((x, y))
    pts.append((l, h))
    d.polygon(pts, fill=couleur)


def manoir(d, x, y, e, couleur, fenetre):
    """silhouette de manoir gothique, base en (x, y), échelle e"""
    def r(a, b, c, dd, f=couleur):
        d.rectangle((x + a * e, y - dd * e, x + c * e, y - b * e), fill=f)
    r(-160, 0, 160, 140)
    r(-60, 140, 60, 210)
    d.polygon([(x - 70 * e, y - 210 * e), (x, y - 300 * e), (x + 70 * e, y - 210 * e)], fill=couleur)
    for s in (-1, 1):
        tx = x + s * 190 * e
        d.rectangle((tx - 35 * e, y - 230 * e, tx + 35 * e, y), fill=couleur)
        d.polygon([(tx - 45 * e, y - 230 * e), (tx, y - 330 * e), (tx + 45 * e, y - 230 * e)], fill=couleur)
    d.polygon([(x - 170 * e, y - 140 * e), (x, y - 200 * e), (x + 170 * e, y - 140 * e)], fill=couleur)
    for (fx, fy) in [(-110, 60), (-60, 60), (60, 60), (110, 60), (-20, 175), (190, 140), (-190, 100)]:
        d.rectangle((x + (fx - 9) * e, y - (fy + 26) * e, x + (fx + 9) * e, y - fy * e), fill=fenetre)


def arbre(d, x, y, hauteur, couleur):
    d.polygon([(x - hauteur * 0.25, y), (x, y - hauteur), (x + hauteur * 0.25, y)], fill=couleur)
    d.polygon([(x - hauteur * 0.2, y - hauteur * 0.35), (x, y - hauteur * 1.15), (x + hauteur * 0.2, y - hauteur * 0.35)], fill=couleur)


def engrenage(d, cx, cy, r, dents, couleur, trou=None, angle=0):
    pts = []
    for i in range(dents * 2):
        a = angle + math.pi * i / dents
        rr = r if i % 2 == 0 else r * 0.82
        for k in (-0.35, 0.35):
            aa = a + k * math.pi / dents
            pts.append((cx + rr * math.cos(aa), cy + rr * math.sin(aa)))
    d.polygon(pts, fill=couleur)
    if trou:
        d.ellipse((cx - r * 0.35, cy - r * 0.35, cx + r * 0.35, cy + r * 0.35), fill=trou)


def banniere_valmont():
    L, H = 1600, 600
    img = degrade(L, H, '#141a2e', '#3a2c3f')
    d = ImageDraw.Draw(img)
    etoiles(d, L, H, 260, 1)
    halo(img, (1250, 140), 150, '#f4ecd0', 160)
    d = ImageDraw.Draw(img)
    d.ellipse((1195, 85, 1305, 195), fill='#f1ead2')
    collines(d, L, H, 470, 30, '#1f1a2a', 2)
    manoir(d, 640, 500, 1.15, '#0d0b14', '#e8b04a')
    for x in range(40, 380, 55):
        arbre(d, x, 520, 160 + (x % 3) * 30, '#0a0910')
    for x in range(1000, 1600, 60):
        arbre(d, x, 540, 130 + (x % 4) * 25, '#0a0910')
    collines(d, L, H, 545, 12, '#08070c', 4)
    brume = Image.new('L', (L // 4, H // 4), 0)
    bd = ImageDraw.Draw(brume)
    rnd = random.Random(5)
    for _ in range(30):
        x, y = rnd.randint(0, L // 4), rnd.randint(int(H * 0.17), H // 4)
        bd.ellipse((x - 60, y - 8, x + 60, y + 8), fill=90)
    brume = brume.filter(ImageFilter.GaussianBlur(8)).resize((L, H))
    img.paste(Image.new('RGB', (L, H), (170, 160, 190)), (0, 0), brume)
    return img


def banniere_lucioles():
    L, H = 1600, 600
    img = degrade(L, H, '#0e2a2a', '#1d3b22')
    d = ImageDraw.Draw(img)
    etoiles(d, L, H, 120, 7, 0.35)
    collines(d, L, H, 430, 40, '#123020', 8)
    for x in range(-20, 1650, 45):
        arbre(d, x, 500 + (x * 7) % 40, 200 + (x * 13) % 110, '#0a1d12')
    collines(d, L, H, 520, 15, '#071409', 9)
    rnd = random.Random(11)
    lueurs = Image.new('L', (L // 4, H // 4), 0)
    ld = ImageDraw.Draw(lueurs)
    pts = [(rnd.randint(0, L), rnd.randint(200, 580)) for _ in range(140)]
    for (x, y) in pts:
        ld.ellipse((x / 4 - 3, y / 4 - 3, x / 4 + 3, y / 4 + 3), fill=200)
    lueurs = lueurs.filter(ImageFilter.GaussianBlur(3)).resize((L, H))
    img.paste(Image.new('RGB', (L, H), (230, 240, 120)), (0, 0), lueurs)
    d = ImageDraw.Draw(img)
    for (x, y) in pts:
        d.ellipse((x - 2, y - 2, x + 2, y + 2), fill='#fbffc8')
    return img


def banniere_cendres():
    L, H = 1600, 600
    img = degrade(L, H, '#2a2f3d', '#7a3b22')
    d = ImageDraw.Draw(img)
    pts = [(0, 420)]
    rnd = random.Random(3)
    for x in range(0, 1700, 120):
        pts += [(x + 60, 180 + rnd.randint(0, 160)), (x + 120, 380 + rnd.randint(0, 60))]
    pts += [(1600, 600), (0, 600)]
    d.polygon(pts, fill='#3b3f4f')
    for (x, y) in pts[1:-2:2]:
        d.polygon([(x - 45, y + 55), (x, y), (x + 45, y + 55)], fill='#e6e8ee')
    collines(d, L, H, 470, 25, '#1d1a1f', 4)
    # maison longue viking
    d.polygon([(560, 520), (700, 400), (1000, 400), (1140, 520)], fill='#120f12')
    d.rectangle((600, 500, 1100, 560), fill='#120f12')
    d.line([(690, 410), (650, 360)], fill='#120f12', width=10)
    d.line([(1010, 410), (1050, 360)], fill='#120f12', width=10)
    d.rectangle((830, 510, 870, 560), fill='#f0a040')
    halo(img, (850, 470), 170, '#ff8a30', 120)
    d = ImageDraw.Draw(img)
    collines(d, L, H, 560, 8, '#0b090b', 6)
    for _ in range(260):
        x, y = rnd.randint(0, L), rnd.randint(0, 560)
        r = rnd.choice([1, 2, 2, 3])
        d.ellipse((x - r, y - r, x + r, y + r), fill=rnd.choice(['#ffb060', '#ff7a30', '#ffd890']))
    return img


def banniere_automates(suite=False):
    L, H = 1600, 600
    img = degrade(L, H, '#2b2118', '#5e4128' if not suite else '#3d4a5e')
    d = ImageDraw.Draw(img)
    halo(img, (800, 300), 420, '#e6a85a', 90)
    d = ImageDraw.Draw(img)
    for i, (x, y, r, n) in enumerate([(220, 230, 170, 14), (470, 420, 110, 10), (1320, 220, 190, 16), (1090, 430, 90, 9), (760, 120, 70, 8)]):
        engrenage(d, x, y, r, n, '#8a6236' if i % 2 else '#a5773f', trou='#3a2a1a', angle=i)
    # toits de la ville
    x = 0
    rnd = random.Random(21 if suite else 20)
    while x < L:
        l = rnd.randint(70, 160)
        h = rnd.randint(110, 260)
        d.rectangle((x, H - h, x + l, H), fill='#1a130d')
        if rnd.random() < 0.5:
            d.rectangle((x + l // 3, H - h - 70, x + l // 3 + 22, H - h), fill='#1a130d')
            fumee = Image.new('L', (L // 4, H // 4), 0)
            fd = ImageDraw.Draw(fumee)
            for k in range(6):
                cx = (x + l // 3 + 11 + k * 14) / 4
                cy = (H - h - 90 - k * 40) / 4
                fd.ellipse((cx - 8 - k * 2, cy - 6 - k, cx + 8 + k * 2, cy + 6 + k), fill=110)
            fumee = fumee.filter(ImageFilter.GaussianBlur(4)).resize((L, H))
            img.paste(Image.new('RGB', (L, H), (120, 110, 100)), (0, 0), fumee)
            d = ImageDraw.Draw(img)
        for fy in range(H - h + 25, H - 20, 45):
            for fx in range(x + 14, x + l - 14, 32):
                if rnd.random() < 0.45:
                    d.rectangle((fx, fy, fx + 12, fy + 18), fill='#f2c46a')
        x += l + rnd.randint(0, 12)
    if suite:
        f = police(TITRE, 90)
        d.text((L - 60, 60), 'II', font=f, fill='#f2c46a', anchor='ra')
    return img


# ---------------------------------------------------------------------
#  Logos (emblèmes ronds, fond transparent)
# ---------------------------------------------------------------------
def embleme(fond, bord, dessin, texte=None, couleur_texte='#f3e6c4'):
    T = 512
    img = Image.new('RGBA', (T, T), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.ellipse((12, 12, T - 12, T - 12), fill=fond, outline=bord, width=14)
    d.ellipse((44, 44, T - 44, T - 44), outline=bord, width=4)
    dessin(d, img)
    if texte:
        f = police(TITRE, 54 if len(texte) < 10 else 40)
        d.text((T // 2, 400), texte, font=f, fill=couleur_texte, anchor='mm')
    return img


def logo_valmont():
    def dessin(d, img):
        d.ellipse((150, 90, 362, 302), fill='#e9e2c8')
        d.ellipse((190, 80, 400, 290), fill='#1b1626')
        # corbeau
        d.polygon([(150, 300), (260, 210), (320, 225), (360, 200), (345, 240), (300, 260), (250, 330), (330, 360), (210, 345)], fill='#0b0910')
        d.ellipse((310, 205, 360, 245), fill='#0b0910')
        d.polygon([(355, 220), (395, 228), (355, 236)], fill='#d9a441')
        d.ellipse((330, 215, 338, 223), fill='#d9a441')
    return embleme('#1b1626', '#a88a4c', dessin, 'VALMONT')


def logo_lucioles():
    def dessin(d, img):
        d.ellipse((150, 100, 300, 250), fill='#d8e6a0')
        d.ellipse((185, 85, 330, 230), fill='#123020')
        rnd = random.Random(4)
        for _ in range(22):
            x, y = rnd.randint(130, 380), rnd.randint(120, 330)
            r = rnd.randint(4, 10)
            d.ellipse((x - r * 2, y - r * 2, x + r * 2, y + r * 2), fill='#3f5a2a')
            d.ellipse((x - r, y - r, x + r, y + r), fill='#f4ff9a')
    return embleme('#123020', '#c8d870', dessin, 'LUCIOLES', '#f4ffcf')


def logo_cendres():
    def dessin(d, img):
        d.polygon([(110, 330), (200, 170), (250, 240), (310, 130), (402, 330)], fill='#d9dde6')
        d.polygon([(200, 170), (230, 215), (175, 215)], fill='#ffffff')
        d.polygon([(310, 130), (345, 195), (280, 190)], fill='#ffffff')
        d.line([(256, 110), (256, 350)], fill='#6b3a1e', width=16)
        d.chord((256, 120, 380, 250), 270, 90, fill='#9aa3b3')
        d.chord((132, 120, 256, 250), 90, 270, fill='#9aa3b3')
        for i in range(30):
            a = random.Random(i).random() * 6.28
            r = 90 + i * 4
            x, y = 256 + r * math.cos(a) * 0.6, 260 + r * math.sin(a) * 0.4
            d.ellipse((x - 3, y - 3, x + 3, y + 3), fill='#ff9a40')
    return embleme('#2a1a16', '#c96a2e', dessin, 'CENDRES')


def logo_automates(suite=False):
    def dessin(d, img):
        engrenage(d, 256, 220, 120, 12, '#c48a45', trou='#2b2118')
        engrenage(d, 340, 300, 55, 8, '#8a6236', trou='#2b2118', angle=0.3)
        d.ellipse((226, 190, 286, 250), fill='#f2c46a')
        d.line([(256, 220), (256, 150)], fill='#2b2118', width=8)
        d.line([(256, 220), (300, 240)], fill='#2b2118', width=8)
        if suite:
            d.text((150, 300), 'II', font=police(TITRE, 70), fill='#f2c46a', anchor='mm')
    return embleme('#2b2118', '#c48a45', dessin, 'AUTOMATES')


def logo_initiales(initiales, fond, bord, motif):
    def dessin(d, img):
        if motif == 'aiguille':
            d.line([(150, 330), (360, 120)], fill='#d9d2c2', width=10)
            d.ellipse((345, 105, 375, 135), outline='#d9d2c2', width=6)
            d.arc((120, 120, 400, 380), 200, 340, fill=bord, width=8)
        elif motif == 'marteau':
            d.rectangle((240, 170, 272, 360), fill='#8a5a3c')
            d.rounded_rectangle((170, 120, 342, 190), 12, fill='#b8bcc6')
        elif motif == 'chene':
            d.rectangle((240, 250, 272, 360), fill='#5a3a22')
            for (x, y, r) in [(256, 190, 80), (195, 230, 60), (317, 230, 60), (256, 250, 60)]:
                d.ellipse((x - r, y - r, x + r, y + r), fill='#4f7a3a')
        elif motif == 'chope':
            d.rounded_rectangle((190, 160, 300, 350), 16, fill='#d9a441')
            d.arc((270, 200, 350, 300), 270, 90, fill='#d9a441', width=18)
            d.ellipse((180, 130, 310, 190), fill='#f4efe0')
        elif motif == 'rouages':
            engrenage(d, 220, 230, 80, 10, '#c48a45', trou=fond)
            engrenage(d, 320, 290, 50, 8, '#e0b060', trou=fond, angle=0.4)
        elif motif == 'blason':
            d.polygon([(170, 120), (342, 120), (342, 250), (256, 350), (170, 250)], fill='#7a2e2e', outline=bord)
            d.ellipse((215, 170, 297, 252), fill='#e9e2c8')
            d.ellipse((240, 160, 312, 240), fill='#7a2e2e')
    return embleme(fond, bord, dessin, initiales)


def banniere_simple(haut, bas, motif, graine):
    L, H = 1600, 600
    img = degrade(L, H, haut, bas)
    d = ImageDraw.Draw(img)
    rnd = random.Random(graine)
    if motif == 'atelier':
        halo(img, (300, 420), 260, '#ff9a40', 150)
        d = ImageDraw.Draw(img)
        d.rectangle((0, 470, L, H), fill='#1b120c')
        d.polygon([(180, 470), (230, 380), (420, 380), (470, 470)], fill='#2b2b30')  # enclume
        d.rectangle((280, 470, 370, 560), fill='#2b2b30')
        for _ in range(120):
            x, y = 320 + rnd.gauss(0, 90), 360 - abs(rnd.gauss(0, 120))
            d.ellipse((x - 2, y - 2, x + 2, y + 2), fill=rnd.choice(['#ffd890', '#ff9a40']))
        for i in range(7):
            x = 700 + i * 120
            d.line([(x, 80), (x, 240 + (i % 3) * 40)], fill='#3a2a1a', width=4)
            d.rounded_rectangle((x - 30, 240 + (i % 3) * 40, x + 30, 330 + (i % 3) * 40), 10, fill=rnd.choice(['#6b4226', '#8a5a3c', '#4a2e1a']))
    elif motif == 'tissus':
        for i in range(14):
            x = i * 120 - 40
            c = rnd.choice(['#6b3b4a', '#3b4a6b', '#8a6b2e', '#2e6b6b', '#7a2e2e', '#4a3b6b'])
            pts = [(x, 0)] + [(x + 60 + 25 * math.sin(y / 60 + i), y) for y in range(0, H + 20, 20)] + [(x + 140, H), (x + 140, 0)]
            d.polygon(pts, fill=c)
        halo(img, (800, 260), 350, '#ffffff', 50)
    elif motif == 'domaine':
        halo(img, (1200, 150), 200, '#ffd890', 120)
        d = ImageDraw.Draw(img)
        collines(d, L, H, 380, 40, '#4f6b3a', graine)
        d.rectangle((560, 230, 900, 420), fill='#8a7a66')
        for x in (560, 900):
            d.rectangle((x - 40, 160, x + 40, 420), fill='#7a6a56')
            d.polygon([(x - 50, 160), (x, 80), (x + 50, 160)], fill='#5a3a2a')
        for fx in range(600, 880, 50):
            d.rectangle((fx, 280, fx + 18, 310), fill='#3a2a1a')
        for x in range(0, 1600, 70):
            if not 480 < x < 980:
                arbre(d, x, 470 + (x % 5) * 6, 150 + (x % 4) * 20, '#2f4a24')
        collines(d, L, H, 500, 15, '#3a5a2a', graine + 1)
    elif motif == 'taverne':
        d.rectangle((0, 420, L, H), fill='#2a1a10')
        halo(img, (800, 250), 420, '#ffb060', 110)
        d = ImageDraw.Draw(img)
        for i in range(5):
            y = 120 + i * 60
            d.rectangle((120, y, 1480, y + 10), fill='#4a2e1a')
            for x in range(140, 1460, 70):
                c = rnd.choice(['#a0522d', '#d9a441', '#3b6b5a', '#6b3b4a', '#c0c0c0'])
                d.rectangle((x, y - 40 + rnd.randint(0, 10), x + 40, y), fill=c)
    elif motif == 'compagnons':
        img = banniere_valmont().filter(ImageFilter.GaussianBlur(1))
        d = ImageDraw.Draw(img)
        d.rectangle((0, 0, L, H), outline='#a88a4c', width=0)
    elif motif == 'rouages':
        img = banniere_automates()
    return img


# ---------------------------------------------------------------------
#  Photos souvenir et photos de vitrine (scènes avec silhouettes)
# ---------------------------------------------------------------------
def scene(nom, haut, bas, lumiere, graine, personnes=5, decor='engrenages'):
    L, H = 1200, 800
    img = degrade(L, H, haut, bas)
    halo(img, (L * 0.5, H * 0.55), 380, lumiere, 150)
    d = ImageDraw.Draw(img)
    rnd = random.Random(graine)
    if decor == 'engrenages':
        for i in range(4):
            engrenage(d, rnd.randint(100, 1100), rnd.randint(60, 300), rnd.randint(50, 120), rnd.randint(8, 14), '#6b4a2a', trou=haut, angle=i)
    elif decor == 'bougies':
        for i in range(9):
            x = 150 + i * 110
            d.rectangle((x - 8, 560, x + 8, 620), fill='#efe6cf')
            halo(img, (x, 545), 40, '#ffcf70', 200)
            d = ImageDraw.Draw(img)
            d.ellipse((x - 5, 535, x + 5, 555), fill='#fff2c0')
    elif decor == 'stand':
        d.polygon([(250, 260), (600, 140), (950, 260)], fill='#7a2e2e')
        d.rectangle((280, 260, 920, 300), fill='#a0522d')
        d.rectangle((300, 520, 900, 560), fill='#4a2e1a')
        for x in range(320, 880, 70):
            d.rounded_rectangle((x, 450, x + 50, 520), 8, fill=rnd.choice(['#6b4226', '#8a5a3c', '#b8bcc6', '#d9a441']))
    sol = tuple(max(0, v - 20) for v in hexa(bas))
    d.rectangle((0, 640, L, H), fill=sol)
    for i in range(personnes):
        x = 140 + i * (920 // max(1, personnes - 1)) + rnd.randint(-30, 30)
        h = rnd.randint(300, 380)
        c = rnd.choice(['#1a120c', '#20160f', '#16110d'])
        d.ellipse((x - 34, 700 - h - 70, x + 34, 700 - h), fill=c)
        d.rounded_rectangle((x - 70, 700 - h - 5, x + 70, 720), 40, fill=c)
        if rnd.random() < 0.5:
            d.polygon([(x - 50, 700 - h - 40), (x, 700 - h - 120), (x + 50, 700 - h - 40)], fill=c)  # chapeau
    img = img.filter(ImageFilter.GaussianBlur(0.8))
    sauver(img, nom, 82)


# ---------------------------------------------------------------------
#  Documents (PDF d'une ou deux pages, texte original)
# ---------------------------------------------------------------------
def pdf(nom, titre, sous_titre, paragraphes, couleur='#7a2e2e'):
    pages = []
    L, H = 1240, 1754  # A4 à 150 ppp
    ft, fs, fx = police(TITRE, 58), police(TEXTE, 30), police(TEXTE, 27)
    def nouvelle():
        p = Image.new('RGB', (L, H), '#fbf7ee')
        dd = ImageDraw.Draw(p)
        dd.rectangle((0, 0, L, 18), fill=couleur)
        return p, dd
    p, dd = nouvelle()
    dd.text((110, 120), titre, font=ft, fill='#2a1d14')
    dd.text((110, 205), sous_titre, font=fs, fill=couleur)
    dd.line([(110, 260), (L - 110, 260)], fill=couleur, width=3)
    y = 310
    for para in paragraphes:
        if para.startswith('# '):
            y += 20
            dd.text((110, y), para[2:], font=police(TITRE, 38), fill=couleur)
            y += 70
            continue
        mots, ligne = para.split(), ''
        for m in mots:
            essai = (ligne + ' ' + m).strip()
            if dd.textlength(essai, font=fx) > L - 220:
                dd.text((110, y), ligne, font=fx, fill='#2a1d14')
                y += 42
                ligne = m
            else:
                ligne = essai
        if ligne:
            dd.text((110, y), ligne, font=fx, fill='#2a1d14')
            y += 42
        y += 22
        if y > H - 200:
            pages.append(p)
            p, dd = nouvelle()
            y = 140
    dd.text((L // 2, H - 80), 'Document fictif — site de test ForgeRôle', font=police(TEXTE, 22), fill='#8a7a66', anchor='mm')
    pages.append(p)
    chemin = os.path.join(SORTIE, nom)
    pages[0].save(chemin, save_all=True, append_images=pages[1:], resolution=150)
    print(nom, os.path.getsize(chemin) // 1024, 'Ko')


def manifeste():
    """images.tsv (pour le dépôt sur R2) et images-stockage.sql (compte du stockage), alignés sur jeu.sql"""
    u = lambda n: 'a0000000-0000-4000-8000-%012d' % n
    g = lambda n: 'b0000000-0000-4000-8000-%012d' % n
    v = lambda n: 'c0000000-0000-4000-8000-%012d' % n
    lignes = []
    for i, (n, *_r) in enumerate(PORTRAITS):
        lignes.append(('photos', f'{u(i + 1)}/donnees-test-avatar-{n}.jpg', f'donnees-test-avatar-{n}.jpg'))
    for k, nom in enumerate(['valmont', 'lucioles', 'cendres', 'automates', 'retour'], 1):
        lignes.append(('documents', f'{g(k)}/apparence/donnees-test-logo-{nom}.png', f'donnees-test-logo-{nom}.png'))
        lignes.append(('documents', f'{g(k)}/apparence/donnees-test-banniere-{nom}.jpg', f'donnees-test-banniere-{nom}.jpg'))
    for k, nom in enumerate(['compagnons', 'rouages', 'atelier', 'brume', 'chenes', 'taverne'], 1):
        lignes.append(('documents', f'forge/vitrines/{v(k)}/donnees-test-logo-{nom}.png', f'donnees-test-logo-{nom}.png'))
        lignes.append(('documents', f'forge/vitrines/{v(k)}/donnees-test-banniere-{nom}.jpg', f'donnees-test-banniere-{nom}.jpg'))
    lignes += [
        ('documents', f'forge/vitrines/{v(1)}/donnees-test-vitrine-compagnons-1.jpg', 'donnees-test-vitrine-compagnons-1.jpg'),
        ('documents', f'forge/vitrines/{v(3)}/donnees-test-vitrine-atelier-1.jpg', 'donnees-test-vitrine-atelier-1.jpg'),
        ('documents', f'forge/vitrines/{v(3)}/donnees-test-vitrine-atelier-2.jpg', 'donnees-test-vitrine-atelier-2.jpg'),
        ('documents', f'{g(1)}/equipe/donnees-test-avatar-camille.jpg', 'donnees-test-avatar-camille.jpg'),
        ('documents', f'{g(1)}/equipe/donnees-test-avatar-lucas.jpg', 'donnees-test-avatar-lucas.jpg'),
        ('documents', f'{g(1)}/equipe/donnees-test-avatar-lea.jpg', 'donnees-test-avatar-lea.jpg'),
        ('documents', f'{g(2)}/equipe/donnees-test-avatar-elodie.jpg', 'donnees-test-avatar-elodie.jpg'),
        ('documents', f'{g(4)}/equipe/donnees-test-avatar-raphael.jpg', 'donnees-test-avatar-raphael.jpg'),
        ('documents', f'{g(1)}/donnees-test-regles-valmont.pdf', 'donnees-test-regles-valmont.pdf'),
        ('documents', f'{g(2)}/donnees-test-reglement-lucioles.pdf', 'donnees-test-reglement-lucioles.pdf'),
        ('mj', f'{g(1)}/groupes/donnees-test-rituel-loge.pdf', 'donnees-test-rituel-loge.pdf'),
        ('mj', f'{g(1)}/scenario/donnees-test-plan-manoir.pdf', 'donnees-test-plan-manoir.pdf'),
        ('mj', f'{g(1)}/envois/{u(8)}/donnees-test-autorisation-theo.pdf', 'donnees-test-autorisation-theo.pdf'),
        ('bg', f'{g(1)}/{u(4)}/donnees-test-bg-ines.pdf', 'donnees-test-bg-ines.pdf'),
        ('bg', f'{g(1)}/{u(7)}/donnees-test-bg-chloe.pdf', 'donnees-test-bg-chloe.pdf'),
        ('bg', f'{g(4)}/{u(4)}/donnees-test-bg-automates-ines.pdf', 'donnees-test-bg-automates-ines.pdf'),
    ]
    for k in range(1, 6):
        lignes.append(('documents', f'{g(4)}/souvenir/donnees-test-souvenir-{k}.jpg', f'donnees-test-souvenir-{k}.jpg'))
    with open(os.path.join(ICI, 'images.tsv'), 'w') as f:
        f.write('# espace\tchemin\tfichier (dans images/) : déposé sur R2 sous test/ par le workflow\n')
        for e, c, fi in lignes:
            assert os.path.exists(os.path.join(SORTIE, fi)), fi
            f.write(f'{e}\t{c}\t{fi}\n')
    with open(os.path.join(ICI, 'images-stockage.sql'), 'w') as f:
        f.write('-- Fichiers du jeu de données, comptés dans le stockage (généré par generer-images.py)\n')
        f.write('insert into public.stockage_objets (cle, octets, auteur, verifie) values\n')
        f.write(',\n'.join(f"  ('{e}/{c}', {os.path.getsize(os.path.join(SORTIE, fi))}, null, true)" for e, c, fi in lignes))
        f.write('\non conflict (cle) do nothing;\n')
    print(len(lignes), 'fichiers dans images.tsv')


if __name__ == '__main__':
    for i, (n, coiffure, opts, acc) in enumerate(PORTRAITS):
        portrait(f'donnees-test-avatar-{n}.jpg', i + 3, coiffure, accessoire=acc, **opts)
    sauver(banniere_valmont(), 'donnees-test-banniere-valmont.jpg')
    sauver(banniere_lucioles(), 'donnees-test-banniere-lucioles.jpg')
    sauver(banniere_cendres(), 'donnees-test-banniere-cendres.jpg')
    sauver(banniere_automates(), 'donnees-test-banniere-automates.jpg')
    sauver(banniere_automates(True), 'donnees-test-banniere-retour.jpg')
    sauver(logo_valmont(), 'donnees-test-logo-valmont.png')
    sauver(logo_lucioles(), 'donnees-test-logo-lucioles.png')
    sauver(logo_cendres(), 'donnees-test-logo-cendres.png')
    sauver(logo_automates(), 'donnees-test-logo-automates.png')
    sauver(logo_automates(True), 'donnees-test-logo-retour.png')
    # vitrines
    sauver(logo_initiales('COMPAGNONS', '#1b1626', '#a88a4c', 'blason'), 'donnees-test-logo-compagnons.png')
    sauver(logo_initiales('ROUAGES', '#2b2118', '#c48a45', 'rouages'), 'donnees-test-logo-rouages.png')
    sauver(logo_initiales('FER & CUIR', '#2a1a10', '#c96a2e', 'marteau'), 'donnees-test-logo-atelier.png')
    sauver(logo_initiales('BRUME', '#2a2238', '#b8a0d8', 'aiguille'), 'donnees-test-logo-brume.png')
    sauver(logo_initiales('3 CHÊNES', '#1d2a16', '#9ab86a', 'chene'), 'donnees-test-logo-chenes.png')
    sauver(logo_initiales('TAVERNE', '#2a1a10', '#d9a441', 'chope'), 'donnees-test-logo-taverne.png')
    sauver(banniere_simple('#1b120c', '#3a2414', 'atelier', 1), 'donnees-test-banniere-atelier.jpg')
    sauver(banniere_simple('#2a2238', '#4a3b6b', 'tissus', 2), 'donnees-test-banniere-brume.jpg')
    sauver(banniere_simple('#7aa0c8', '#c8d8e6', 'domaine', 3), 'donnees-test-banniere-chenes.jpg')
    sauver(banniere_simple('#2a1a10', '#4a2e1a', 'taverne', 4), 'donnees-test-banniere-taverne.jpg')
    sauver(banniere_simple('#141a2e', '#3a2c3f', 'compagnons', 5), 'donnees-test-banniere-compagnons.jpg')
    sauver(banniere_simple('#2b2118', '#5e4128', 'rouages', 6), 'donnees-test-banniere-rouages.jpg')
    # photos souvenir (Nuit des Automates) et photos de vitrines
    scene('donnees-test-souvenir-1.jpg', '#2b2118', '#4a3220', '#f2b860', 1, 6)
    scene('donnees-test-souvenir-2.jpg', '#1e1a24', '#3a2c3f', '#e6a85a', 2, 3)
    scene('donnees-test-souvenir-3.jpg', '#2b2118', '#5e4128', '#ffd080', 3, 8)
    scene('donnees-test-souvenir-4.jpg', '#18141c', '#2e2430', '#ffcf70', 4, 4, 'bougies')
    scene('donnees-test-souvenir-5.jpg', '#2b2118', '#4a3220', '#f2b860', 5, 2)
    scene('donnees-test-vitrine-atelier-1.jpg', '#2a1a10', '#4a2e1a', '#ff9a40', 6, 2, 'stand')
    scene('donnees-test-vitrine-atelier-2.jpg', '#1b120c', '#3a2414', '#ffb060', 7, 1, 'stand')
    scene('donnees-test-vitrine-compagnons-1.jpg', '#18141c', '#2e2430', '#ffcf70', 8, 7, 'bougies')
    # documents
    pdf('donnees-test-regles-valmont.pdf', 'Les Ombres de Valmont', 'Règles du jeu (version 1.2)', [
        '# Le principe',
        'Une nuit, un manoir, un mort. Chaque joueur incarne un membre de la famille, un domestique ou un enquêteur venu de la ville. Le jeu dure du vendredi 21 h au dimanche midi, sans interruption.',
        '# Les indices',
        'Les indices sont des cartes cachées dans le décor, signées d\'un corbeau. Un indice trouvé se garde jusqu\'à la fin du jeu ; on peut le montrer, le cacher ou le détruire (rendez-le alors à un orga).',
        '# Les compétences',
        'Chaque compétence s\'annonce à voix basse à la personne visée. Observation : demandez à un orga ce qui cloche dans une pièce. Interrogatoire : la cible répond par oui ou par non à une question. Crochetage : ouvrez une serrure marquée d\'une pastille verte.',
        '# Sécurité',
        'Le mot « Rideau » arrête toute scène immédiatement. Le geste main sur la tête signifie hors jeu. Aucun contact physique sans l\'accord explicite des deux personnes.',
    ])
    pdf('donnees-test-bg-ines.pdf', 'Inspecteur Armand Vidal', 'Background — confidentiel', [
        'Vous êtes né à Lyon en 1871, fils d\'un horloger. Entré dans la police à vingt ans, vous avez gravi les échelons à force de patience : vous ne croyez qu\'aux faits, jamais aux fantômes.',
        'Il y a dix ans, une affaire vous a échappé : la disparition d\'une jeune domestique au service des Valmont. Le dossier a été classé sur ordre du préfet. Vous n\'avez jamais oublié son nom : Rose.',
        '# Ce que vous savez',
        'Le vieux comte vous a écrit trois semaines avant sa mort. Sa lettre, que vous gardez dans votre poche intérieure, dit seulement : « Ils savent pour Rose. Venez vite. »',
        '# Vos objectifs',
        'Découvrir qui a tué le comte. Retrouver ce qui est arrivé à Rose. Ne pas laisser la famille étouffer l\'affaire une seconde fois.',
    ], '#1e6091')
    pdf('donnees-test-bg-chloe.pdf', 'Margot Lenoir', 'Background — confidentiel', [
        'Cuisinière au manoir depuis douze ans, vous connaissez chaque couloir, chaque secret de l\'office et chaque bouteille de la cave.',
        'La nuit, vous descendez dans la crypte : vous êtes l\'une des Sœurs du Corbeau. La Loge vous a promis que votre fils serait un jour reconnu par la famille.',
        '# Vos objectifs',
        'Protéger la Loge. Obtenir du notaire une copie du testament. Ne jamais être vue près de la crypte.',
    ], '#6a3d9a')
    pdf('donnees-test-bg-automates-ines.pdf', 'Célestine Brévan', 'Background — La Nuit des Automates', [
        'Mécanicienne de génie, vous avez construit votre premier automate à douze ans. L\'Exposition des Merveilles est votre chance de convaincre la Guilde.',
    ], '#c48a45')
    pdf('donnees-test-plan-manoir.pdf', 'Plan du manoir', 'Document interne des orgas', [
        '# Rez-de-chaussée',
        'Grand salon (scène d\'ouverture), bibliothèque (coffre du comte, combinaison 1-8-7-1), office et cuisine (PNJ domestiques), serre (indice 4 dans le pot de fougère).',
        '# Étage',
        'Chambres des héritiers (une par groupe), bureau du comte (scellé jusqu\'à samedi 14 h), salle de bain (miroir à message).',
        '# Sous-sol',
        'Cave (accès libre), crypte de la Loge (fermée à clé, clé remise à Margot Lenoir).',
    ], '#5a5a5a')
    pdf('donnees-test-autorisation-theo.pdf', 'Autorisation parentale', 'Participation d\'un mineur à un GN', [
        'Je soussigné(e), parent ou tuteur légal de Théo Simon, l\'autorise à participer au GN « Les Ombres de Valmont » et confie sa responsabilité à l\'équipe organisatrice pendant la durée du jeu.',
        'Personne à prévenir en cas d\'urgence : voir le profil du joueur.',
        'Signature : (document fictif)',
    ], '#3f6b3a')
    pdf('donnees-test-rituel-loge.pdf', 'Rituel de la Loge', 'Réservé aux Frères et Sœurs du Corbeau', [
        'À minuit, la première nuit, descendez dans la crypte par l\'escalier de la cave. Venez masqués, une bougie noire à la main.',
        'La phrase de reconnaissance est : « Le corbeau veille ». La réponse : « Et jamais ne dort ».',
        '# Les trois serments',
        'Ne jamais révéler le nom d\'un frère. Protéger le secret de Rose. Obéir au Grand Corbeau jusqu\'à la lecture du testament.',
    ], '#6a3d9a')
    pdf('donnees-test-reglement-lucioles.pdf', 'Le Bal des Lucioles', 'Livret du joueur', [
        '# Bienvenue au Bal',
        'Une fois l\'an, au cœur de la forêt, les Cours de la Nuit se réunissent pour le Bal des Lucioles. Les humains invités n\'en reviennent jamais tout à fait les mêmes.',
        '# Les promesses',
        'Une promesse faite au Bal engage. Elle s\'écrit sur un ruban et se noue au poignet. Rompre une promesse coûte une lumière.',
    ], '#3f5a2a')

    manifeste()
