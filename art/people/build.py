"""긴 겨울의 사람들: 큰 얼굴 여섯, 창병 하랄의 몸, 호수의 네 사람 몸. 받은 그림 없이 여기서 바로 그린다.

python3 art/people/build.py [폴더]   (Pillow · numpy 필요) → public/assets/lpc/{winter-busts,merc-lancer,winter-folk}.png
  winter-busts  한 칸 48도트. 한 줄에 여섯(단장 · 하랄 · 아르네 · 시그리드 · 오스발 · 베른트), 줄은 표정(보통 · 기쁨 · 슬픔 · 놀람)
  merc-lancer   한 칸 56도트, 한 줄에 여섯. 네 줄(위 · 왼쪽 · 아래 · 오른쪽)씩 걷기 여섯 / 서기 여섯 / 찌르기 다섯
  winter-folk   한 칸 32도트, 한 줄에 여섯(서기 둘 · 걷기 넷). 한 사람이 네 줄(위 · 왼쪽 · 아래 · 오른쪽): 아르네 · 시그리드 · 오스발 · 베른트
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, str(Path(__file__).parents[1]))
from bake import save

# ---------- 얼굴 붓 ----------
INK = (24, 14, 34)
MOOD = ''  # '' / happy / sad / shock
mix = lambda a, b, t: tuple(round(x + (y - x) * t) for x, y in zip(a, b))
dark = lambda c, t=0.35: mix(c, (44, 22, 58), t)
light = lambda c, t=0.35: mix(c, (255, 246, 214), t)

class Pic:
    """겹겹이 그린다. part() 하나가 한 겹이고, 겹마다 어두운 테를 두른다"""
    def __init__(self, n=48): self.n = n; self.im = Image.new('RGBA', (n, n))
    def part(self, *shapes, line=INK, rim=True):
        N = self.n; g = Image.new('RGBA', (N, N))
        for s in shapes:
            kind, pts, c = s[0], s[1], s[2]
            if kind[0] == '+':  # 이미 칠한 안쪽에만
                t = Image.new('RGBA', (N, N)); self.put(t, kind[1:], pts, c)
                a, b = g.load(), t.load()
                for y in range(N):
                    for x in range(N):
                        if a[x, y][3] and b[x, y][3]: a[x, y] = b[x, y]
            else: self.put(g, kind, pts, c)
        if rim:
            p, o = g.load(), g.copy(); q = o.load()
            for y in range(N):
                for x in range(N):
                    if not p[x, y][3] and any(0 <= x + a < N and 0 <= y + b < N and p[x + a, y + b][3] for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))): q[x, y] = (*line, 255)
            g = o
        self.im.alpha_composite(g)
    @staticmethod
    def put(im, kind, pts, c):
        d = ImageDraw.Draw(im); c = (*c, 255)
        if kind == 'p': d.polygon(pts, fill=c)
        elif kind == 'e': d.ellipse(pts, fill=c)
        elif kind == 'r': d.rectangle(pts, fill=c)
        elif kind == 'l': d.line(pts, fill=c)
        elif kind == 'd':
            for q in pts: d.point(q, fill=c)
    def on(self, *shapes):
        """맨 위에 테 없이 찍는다"""
        self.part(*shapes, rim=False)

mir = lambda pts: [(47 - x, y) for x, y in pts]
HEAD = [(13, 17), (13, 28), (14, 31), (17, 35), (21, 37), (26, 37), (30, 35), (33, 31), (34, 28), (34, 17), (30, 11), (17, 11)]

def body(p, c, collar=None, wide=0, trim=None, skin=None):
    lo = dark(c)
    p.part(('p', [(5 - wide, 47), (6 - wide, 43), (10 - wide, 40), (17, 38), (30, 38), (37 + wide, 40), (41 + wide, 43), (42 + wide, 47)], c),
           ('+p', [(30, 38), (37 + wide, 40), (42 + wide, 43), (43 + wide, 47), (33, 47)], lo), ('+l', [(8 - wide, 42), (14, 40)], light(c)))
    if skin: p.part(('p', [(18, 37), (29, 37), (27, 42), (24, 44), (23, 44), (20, 42)], dark(skin, 0.25)), rim=False)
    if collar: p.part(('p', [(15, 38), (19, 38), (23, 43), (22, 46), (15, 41)], collar), ('p', [(32, 38), (28, 38), (24, 43), (25, 46), (32, 41)], dark(collar, 0.2)))
    if trim: p.on(('l', [(24, 45), (24, 47)], trim), ('l', [(23, 45), (23, 47)], trim))

def head(p, skin, ears=True, blush=0.28, old=False, bald=False):
    lo = dark(skin, 0.24)
    if ears:
        p.part(('e', (9, 23, 14, 30), skin), ('+r', (12, 25, 13, 28), lo)); p.part(('e', (33, 23, 38, 30), lo))
    p.part(('p', HEAD, skin), ('+p', [(34, 14), (34, 30), (30, 36), (24, 38), (29, 33), (32, 28), (32, 16)], lo), *(() if bald else [('+p', [(13, 11), (34, 11), (34, 17), (28, 19), (18, 19), (13, 17)], lo)]))
    b = mix(skin, (232, 84, 72), blush)
    if blush: p.on(('r', (15, 30, 18, 31), b), ('r', (29, 30, 32, 31), b))
    p.on(('d', [(23, 29), (24, 29), (24, 28)], lo))
    if old: p.on(('d', [(15, 28), (16, 29), (31, 29), (32, 28)], lo), ('l', [(20, 17), (27, 17)], lo))

def eyes(p, iris, brow, mood='calm', skin=None, lash=False):
    """mood: calm / keen(치켜뜸) / kind(웃는 눈) / shut / worry / wide"""
    if MOOD == 'happy': mood = 'kind'
    for s in (0, 1):
        X = lambda x: 47 - x if s else x
        dot = lambda pts, c: p.on(('d', [(X(x), y) for x, y in pts], c))
        if MOOD == 'shock':  # 흰자가 크고 눈동자가 작다
            dot([(x, y) for x in (17, 18, 19, 20, 21) for y in range(23, 28)], (252, 250, 246)); dot([(17, 22), (18, 21), (19, 21), (20, 21), (21, 22), (16, 23), (18, 22), (19, 22), (20, 22)], INK)
            dot([(18, 28), (19, 28), (20, 28)], INK); dot([(17, 27), (21, 27)], INK)
            dot([(x, y) for x in (18, 19, 20) for y in (24, 25, 26)], INK); dot([(19, 26), (20, 26)], iris); dot([(18, 24) if not s else (20, 24)], (255, 255, 255))
            dot([(17, 18), (18, 17), (19, 17), (20, 17), (21, 18)], brow)
            continue
        if MOOD == 'sad':  # 눈꺼풀이 내려오고 눈썹 안쪽이 올라간다
            dot([(x, y) for x in (18, 19, 20) for y in range(25, 28)] + [(17, 25), (21, 25), (16, 26)], INK)
            dot([(17, 26), (17, 27)], (250, 246, 240)); dot([(19, 27), (20, 27)], iris); dot([(18, 26) if not s else (20, 26)], (255, 255, 255))
            dot([(16, 23), (17, 22), (18, 22), (19, 21), (20, 20), (21, 20)], brow)
            if brow[0] > 150: dot([(17, 21), (18, 21), (19, 20)], brow)
            continue
        if mood in ('kind', 'shut'):
            a = [(17, 26), (18, 25), (19, 25), (20, 25), (21, 26)] if mood == 'kind' else [(17, 26), (18, 27), (19, 27), (20, 27), (21, 26)]
            dot(a, INK); dot([(x, y + 1) for x, y in a if x in (17, 21)], INK) if mood == 'kind' else None
        else:
            top = 22 if mood == 'wide' else 24 if mood == 'keen' else 23
            p.on(*[('d', [(X(x), y) for x in (18, 19, 20) for y in range(top, 28)], INK)])
            dot([(17, y) for y in range(top + 1, 27)], (250, 246, 240))
            dot([(19, 26), (20, 26), (19, 27), (20, 27)], iris); dot([(20, 26)], light(iris))
            p.on(('d', [((18, 28)[s], top), ((18, 28)[s], top + 1)], (255, 255, 255)))
            if lash: dot([(16, top), (17, top)], INK)
            if mood == 'keen': dot([(17, 24)], INK)
        bw = {'calm': [(17, 21), (18, 20), (19, 20), (20, 20), (21, 20)], 'keen': [(16, 20), (17, 20), (18, 21), (19, 21), (20, 22), (21, 22)], 'kind': [(17, 22), (18, 21), (19, 21), (20, 21), (21, 22)], 'shut': [(17, 22), (18, 22), (19, 22), (20, 22)],
              'worry': [(16, 22), (17, 21), (18, 21), (19, 20), (20, 20), (21, 19)], 'wide': [(17, 19), (18, 18), (19, 18), (20, 18), (21, 19)]}[mood]
        dot(bw, brow); dot([(x, y - 1) for x, y in bw[1:-1]], brow) if brow[0] > 150 or mood == 'keen' else None

def mouth(p, kind, skin):
    kind = {'happy': 'grin' if kind == 'open' else 'open', 'sad': 'frown', 'shock': 'gasp'}.get(MOOD, kind)
    c = dark(mix(skin, (170, 40, 50), 0.4), 0.45)
    if kind == 'smile': p.on(('l', [(21, 33), (26, 33)], c), ('d', [(20, 32), (27, 32)], c))
    elif kind == 'grin': p.part(('p', [(20, 32), (27, 32), (26, 34), (21, 34)], (252, 246, 236)), line=c)
    elif kind == 'open': p.part(('p', [(21, 32), (26, 32), (25, 35), (22, 35)], (196, 74, 78)), line=c); p.on(('r', (22, 32, 25, 32), (252, 246, 236)))
    elif kind == 'gasp': p.part(('p', [(22, 32), (25, 32), (25, 34), (22, 34)], (150, 52, 62)), line=c)
    elif kind == 'flat': p.on(('l', [(21, 33), (26, 33)], c))
    elif kind == 'smirk': p.on(('l', [(21, 33), (25, 33)], c), ('d', [(26, 32), (27, 31)], c))
    elif kind == 'frown': p.on(('l', [(21, 32), (26, 32)], c), ('d', [(20, 33), (27, 33)], c))

def strands(p, c, lines):
    for l in lines: p.on(('l', l, c))
def crown(p, c, fringe, vol=0, shine=True, lo=None):
    """머리 위와 앞머리. fringe 는 왼쪽에서 오른쪽으로 앞머리 끝의 점들"""
    v = vol
    p.part(('p', [(11 - v, 25), (10 - v, 17), (12 - v, 10), (17, 5 - v), (21, 3 - v), (27, 3 - v), (31, 5 - v), (36 + v, 10), (37 + v, 17), (36 + v, 25)] + fringe[::-1], c),
           ('+p', [(31, 4 - v), (38 + v, 9), (38 + v, 26), (34, 26), (34, 15)], lo or dark(c)))
    if shine: p.on(('l', [(14, 11), (18, 8)], light(c)), ('l', [(15, 12), (20, 8)], light(c)), ('d', [(23, 7), (24, 7), (13, 13)], light(c)))
def beard(p, c, long=0, stache=True, mouthc=None):
    p.part(('p', [(12, 24), (14, 26), (14, 30), (17, 33), (21, 32), (26, 32), (30, 33), (33, 30), (33, 26), (35, 24), (35, 32), (32, 38 + long // 2), (27, 41 + long), (24, 42 + long), (20, 41 + long), (15, 38 + long // 2), (12, 32)], c),
           ('+p', [(35, 22), (36, 33), (32, 40 + long), (24, 43 + long), (28, 38 + long), (31, 33)], dark(c)), line=dark(c, 0.75))
    strands(p, dark(c), [[(19, 37), (20, 39 + long)], [(24, 38), (24, 40 + long)]])
    strands(p, light(c), [[(14, 33), (15, 36)], [(15, 34), (16, 37)]])
    if stache: p.part(('p', [(17, 33), (20, 31), (23, 32), (24, 32), (27, 31), (30, 33), (27, 34), (24, 33), (23, 33), (20, 34)], light(c, 0.2)), line=dark(c, 0.6))
    m = (124, 40, 48)
    if MOOD == 'happy': p.part(('p', [(21, 35), (26, 35), (25, 37), (22, 37)], (206, 82, 84)), line=dark(c, 0.75)); p.on(('l', [(21, 35), (26, 35)], (252, 246, 236)))
    elif MOOD == 'shock': p.part(('p', [(22, 35), (25, 35), (25, 37), (22, 37)], (150, 52, 62)), line=dark(c, 0.75))
    elif MOOD == 'sad': p.on(('l', [(22, 35), (25, 35)], mouthc or m), ('d', [(21, 36), (26, 36)], mouthc or m))
    elif mouthc: p.on(('l', [(22, 36), (25, 36)], mouthc))

FAIR, TAN = (250, 208, 166), (232, 176, 128)
SNOW, STEEL, GOLD = (240, 244, 252), (176, 186, 208), (236, 186, 78)

def fur(p, y=38, c=SNOW, wide=0):
    """목을 두른 털깃"""
    w = wide
    p.part(('p', [(8 - w, y + 7), (6 - w, y + 4), (9 - w, y + 2), (9 - w, y - 1), (13, y), (15, y - 3), (19, y - 1), (23, y + 1), (27, y - 1), (32, y - 3), (34, y), (38 + w, y - 1), (38 + w, y + 2), (41 + w, y + 4), (39 + w, y + 7), (34, y + 6), (31, y + 9), (27, y + 6), (24, y + 9), (20, y + 6), (16, y + 9), (13, y + 6)], c),
           ('+p', [(30, y - 3), (43 + w, y - 2), (43 + w, y + 9), (28, y + 9), (32, y + 4)], dark(c, .22)), ('+l', [(11, y + 3), (14, y + 5)], dark(c, .22)), ('+l', [(20, y + 2), (22, y + 5)], dark(c, .22)))

def leader(p):
    c, g = (92, 66, 58), (198, 200, 212)
    p.part(('p', [(1, 47), (3, 40), (12, 35), (35, 35), (44, 40), (46, 47)], (186, 46, 56)), ('+p', [(33, 34), (47, 40), (47, 47), (36, 47)], (126, 30, 50)))
    p.part(('p', [(11, 47), (13, 41), (19, 38), (28, 38), (34, 41), (36, 47)], STEEL), ('+p', [(28, 38), (36, 41), (37, 47), (29, 47)], dark(STEEL)), ('+l', [(24, 41), (24, 47)], GOLD), ('+l', [(14, 43), (19, 40)], light(STEEL, .8)))
    for s in (0, 1):
        q = [(2, 46), (3, 41), (8, 38), (14, 40), (15, 46)]
        p.part(('p', mir(q) if s else q, dark(STEEL, .2) if s else STEEL), ('+l', (mir if s else list)([(3, 45), (14, 45)]), GOLD), *([] if s else [('+l', [(5, 41), (9, 39)], light(STEEL, .9))]))
    head(p, TAN, True, .1, True)
    crown(p, c, [(13, 25), (14, 19), (17, 16), (22, 15), (27, 14), (31, 16), (33, 19), (34, 25)], 0)
    for s in (0, 1): q = [(11, 24), (11, 17), (13, 14), (14, 19), (13, 25)]; p.part(('p', mir(q) if s else q, dark(g, .25) if s else g), rim=False)
    p.on(('l', [(20, 9), (17, 14)], g), ('l', [(24, 7), (22, 13)], light(c)))
    eyes(p, (92, 130, 178), dark(c), 'calm'); beard(p, c, 0, True, (130, 52, 50))
    for s in (0, 1): q = [(13, 27), (15, 33), (18, 37)]; p.on(('l', mir(q) if s else q, g)); p.on(('l', [(x + (-1 if s else 1), y) for x, y in (mir(q) if s else q)], dark(g, .2)))
    p.on(('l', [(29, 18), (32, 29)], (246, 200, 172)), ('l', [(30, 18), (33, 29)], dark(TAN, .4)))

def harald(p):
    c, B = (246, 226, 158), (62, 132, 206)
    p.part(('p', [(37, 47), (41, 5), (43, 5), (40, 47)], (132, 84, 56))); p.part(('p', [(39, 9), (42, 0), (45, 9), (42, 12)], STEEL), ('+p', [(42, 0), (46, 9), (42, 13)], dark(STEEL)))
    body(p, (84, 98, 134), None, 1); fur(p, 37); head(p, TAN, True, .3)
    p.part(('p', [(13, 37), (17, 36), (24, 39), (30, 36), (34, 37), (33, 42), (24, 44), (14, 42)], B), ('+p', [(27, 37), (35, 36), (35, 44), (26, 44)], dark(B)), ('+l', [(15, 38), (22, 41)], light(B)))
    p.part(('p', [(16, 41), (21, 42), (21, 47), (15, 47)], B), ('+l', [(20, 42), (20, 47)], dark(B)))
    crown(p, c, [(12, 27), (14, 22), (15, 19), (19, 22), (20, 17), (25, 21), (28, 16), (31, 21), (33, 20), (35, 27)], 1, lo=(214, 172, 96))
    p.part(('p', [(14, 8), (14, 4), (18, 5), (21, 2), (24, 4), (29, 2), (31, 7)], c), ('+p', [(28, 4), (30, 2), (32, 8), (29, 8)], (214, 172, 96))); p.on(('r', (15, 6, 28, 9), c), ('l', [(17, 13), (16, 18)], (214, 172, 96)), ('l', [(23, 10), (22, 16)], (214, 172, 96)), ('l', [(28, 11), (29, 16)], (214, 172, 96)))
    eyes(p, (70, 150, 210), dark(c, .5), 'calm'); mouth(p, 'grin', TAN); p.on(('d', [(17, 29), (19, 30), (28, 30), (30, 29)], dark(TAN, .3)))

def arne(p):
    c, B = (176, 112, 58), (64, 110, 176)
    body(p, (142, 96, 66), None, 2); fur(p, 38, (226, 214, 196), 1); head(p, FAIR, False, .5); eyes(p, (96, 130, 90), c, 'kind')
    if MOOD != 'sad': mouth(p, 'open', FAIR)
    p.part(('p', [(12, 31), (15, 32), (19, 29), (23, 30), (24, 30), (28, 29), (32, 32), (35, 31), (33, 35), (28, 34), (24, 32), (23, 32), (19, 34), (14, 35)], c), ('+p', [(25, 29), (36, 30), (34, 36), (27, 34)], dark(c)), ('+l', [(16, 32), (20, 31)], light(c)), line=dark(c, .7))
    p.part(('p', [(12, 15), (12, 8), (17, 3), (23, 1), (30, 3), (35, 8), (35, 15)], B), ('+p', [(29, 2), (36, 7), (36, 16), (31, 16)], dark(B)), ('+l', [(15, 9), (20, 5)], light(B)))
    for s in (0, 1):
        q = [(8, 17), (13, 17), (14, 27), (12, 33), (8, 32), (6, 24)]; F = dark(SNOW, .22) if s else SNOW
        p.part(('p', mir(q) if s else q, F), ('+l', (mir if s else list)([(9, 22), (10, 28)]), dark(F, .2)))
    p.part(('p', [(8, 18), (8, 13), (12, 10), (17, 11), (21, 9), (27, 9), (31, 11), (36, 10), (39, 13), (39, 18), (34, 19), (29, 17), (24, 19), (18, 17), (13, 19)], SNOW), ('+p', [(31, 9), (40, 9), (40, 20), (30, 20)], dark(SNOW, .22)), *[('+l', [(x, 13), (x + 1, 15)], dark(SNOW, .2)) for x in (12, 18, 25)])

def sigrid(p):
    c, G = (188, 78, 54), (62, 132, 96)
    p.part(('p', [(12, 9), (9, 22), (11, 34), (36, 34), (38, 22), (35, 9)], dark(c, .4)))
    body(p, (232, 220, 196), None); p.part(('p', [(4, 47), (6, 41), (15, 37), (21, 41), (18, 47)], G), ('+l', [(7, 42), (14, 39)], light(G))); p.part(('p', mir([(4, 47), (6, 41), (15, 37), (21, 41), (18, 47)]), dark(G)))
    head(p, FAIR, True, .35); crown(p, c, [(12, 28), (14, 23), (17, 18), (23, 15), (24, 15), (30, 18), (33, 23), (35, 28)], 0); p.on(('l', [(24, 4), (23, 14)], dark(c)))
    for s in (0, 1):  # 땋은 머리
        for i, (x, y) in enumerate(((10, 28), (10, 33), (11, 38), (12, 43))): x = 47 - x if s else x; k = dark(c, .25) if s else c; p.part(('e', (x - 3, y - 3, x + 3, y + 3), k), ('+l', [(x - 2, y - 1), (x + 1, y + 1)], dark(k) if i % 2 else light(k, .25)))
        x = 34 if s else 13; p.part(('r', (x - 2, 46, x + 2, 47), GOLD), rim=False)
    eyes(p, (72, 150, 110), dark(c), 'calm', lash=True); mouth(p, 'smile', FAIR); p.on(('d', [(18, 30), (20, 29), (27, 29), (29, 30)], dark(FAIR, .3)))
    I = (150, 226, 250)  # 얼음꽃
    p.part(*[('e', (x - 2, y - 2, x + 2, y + 2), I) for x, y in ((34, 9), (31, 12), (37, 12), (32, 16), (36, 16))], ('+d', [(33, 8), (30, 11), (36, 11), (31, 15), (35, 15)], (255, 255, 255)), line=(48, 92, 150)); p.on(('r', (33, 12, 35, 14), (255, 236, 150)))
    p.part(('e', (22, 41, 25, 45), GOLD))

def osvald(p):
    c, M = (152, 154, 168), (206, 158, 62)
    body(p, M, None, 2); p.part(('p', [(8, 45), (12, 38), (18, 36), (24, 40), (29, 36), (35, 38), (39, 45), (31, 44), (24, 47), (16, 44)], dark(M, .12)), ('+p', [(29, 36), (40, 38), (40, 47), (27, 47)], dark(M, .4)), ('+l', [(12, 41), (17, 38)], light(M)))
    for i in range(9): x, y = 7 + i * 3, 38 + i; p.part(('e', (x, y, x + 3, y + 3), (222, 200, 156)), ('+d', [(x + 1, y + 2), (x + 2, y + 1)], (150, 116, 84)), line=(96, 66, 60))  # 어깨에 멘 밧줄
    head(p, FAIR, True, .3, True, True); p.on(('p', [(16, 13), (19, 11), (24, 11), (18, 15)], light(FAIR, .7)))
    for s in (0, 1): q = [(10, 24), (10, 19), (13, 18), (14, 22), (13, 27)]; p.part(('p', mir(q) if s else q, dark(c, .25) if s else c))
    eyes(p, (110, 100, 80), dark(c, .15), 'worry' if not MOOD else 'calm'); beard(p, c, 3, True, (140, 66, 66))

def bernt(p):
    c, V = (236, 236, 246), (128, 84, 164)
    p.part(('p', [(12, 9), (8, 24), (7, 42), (13, 46), (34, 46), (40, 42), (39, 24), (35, 9)], c), ('+p', [(33, 9), (41, 24), (41, 47), (34, 47)], dark(c, .3)), ('+l', [(9, 28), (9, 40)], dark(c, .2)))
    body(p, V, (222, 208, 236), 1); p.part(('p', [(33, 38), (37, 40), (17, 47), (10, 47)], (150, 96, 58)), ('+l', [(34, 39), (13, 47)], light((150, 96, 58)))); p.part(('r', (23, 41, 27, 45), GOLD), ('+r', (24, 42, 26, 44), (150, 96, 58)))
    head(p, TAN, False, .3); crown(p, c, [(11, 33), (14, 27), (14, 21), (17, 17), (20, 14), (24, 18), (29, 20), (33, 22), (34, 27), (36, 33)], 1); strands(p, dark(c, .25), [[(21, 5), (18, 13)], [(27, 6), (28, 17)], [(12, 20), (12, 28)]])
    p.part(('p', [(11, 13), (24, 9), (36, 13), (36, 16), (24, 12), (11, 16)], V), ('+p', [(29, 9), (37, 12), (37, 17), (30, 15)], dark(V)))
    eyes(p, (150, 104, 196), dark(c, .45), 'calm'); mouth(p, 'smirk', TAN)

def busts():
    global MOOD
    sh = Image.new('RGBA', (6 * 48, 4 * 48))
    for r, MOOD in enumerate(('', 'happy', 'sad', 'shock')):
        for i, f in enumerate((leader, harald, arne, sigrid, osvald, bernt)): p = Pic(); f(p); sh.paste(p.im, (i * 48, r * 48))
    MOOD = ''
    return sh

# ---------- 하랄의 몸 (56도트 칸, 발은 가운데 x = 28 · y = 41) ----------
SKIN, HAIR, COAT, SCARF, BOOT, WOOD = (244, 192, 146), (248, 226, 150), (84, 98, 138), (62, 136, 214), (104, 68, 56), (150, 98, 62)
HSH = (214, 172, 96)

def spear(p, x, y, dx, dy, back=12, fore=14):
    """(x, y) 를 쥔 창. (dx, dy) 는 창끝 쪽"""
    n = (dx * dx + dy * dy) ** .5; dx, dy = dx / n, dy / n; at = lambda k, s=0: (round(x + dx * k - dy * s), round(y + dy * k + dx * s))
    p.part(('l', [at(-back), at(fore)], WOOD)); p.part(('p', [at(fore - 1, -2), at(fore + 5), at(fore - 1, 2)], STEEL), ('+l', [at(fore), at(fore + 4)], light(STEEL, .9)))
    p.on(('l', [at(fore - 3, -1), at(fore - 3, 1)], SCARF))

def man(way, step=0, bob=0, pose=None, lean=0):
    """way: down / side / up. step 은 걸음(-1 · 0 · 1), pose 는 찌르기의 몇째 장면"""
    p = Pic(56); b = bob; X = lean if way == 'side' else 0; lo = dark(COAT)
    reach = None if pose is None else (-5, -6, 4, 5, 3)[pose]
    def hold():
        if way == 'side': spear(p, 32 + X, 34 + b, *((.35, -1) if reach is None else (1, 0)), *((8, 15) if reach is None else (13 - reach // 2, 10 + reach)))
        elif way == 'down': spear(p, 20 if reach is None else 22, 34 + b, *((-.12, -1) if reach is None else (0, 1)), *((7, 13) if reach is None else (6 - reach // 2, 5 + max(-3, reach // 2))))
        else: spear(p, 36 if reach is None else 33, 33 + b, .12 if reach is None else 0, -1, 7, 13 if reach is None else 14 + reach)
    if way == 'up' or (way == 'down' and reach is None): hold()
    # 다리
    if way == 'side':
        for s, c in ((-1, dark(BOOT)), (1, BOOT)): x = 27 + s * step * 3; up = 1 if step and s * step < 0 else 0; p.part(('r', (x - 1, 37, x + 1, 41 - up), c), ('+r', (x - 1, 40 - up, x + 2, 41 - up), dark(c)))
    else:
        for s in (-1, 1): x = 28 + s * 3 - (s > 0); up = 1 if step == s else 0; p.part(('r', (x - 1, 37, x + 1, 41 - up), BOOT), ('+r', (x - 1, 41 - up, x + 1, 41 - up), dark(BOOT)))
    # 몸통
    w = 4 if way == 'side' else 6
    p.part(('p', [(28 - w + X, 31 + b), (27 + w + X, 31 + b), (28 + w, 38 + b), (27 - w, 38 + b)], COAT), ('+r', (28 + w - 3 + X, 30 + b, 30 + w + X, 40 + b), lo), ('+r', (18, 36 + b, 38, 36 + b), (112, 72, 58)), *([('+r', (27, 36 + b, 28, 36 + b), GOLD)] if way == 'down' else []))
    # 목도리 자락 (뒤로 날린다)
    fl = (step + 1) // 2
    if way == 'side': p.part(('p', [(24 + X, 31 + b), (19 + X, 32 + b + fl), (17 + X, 36 + b - fl), (20 + X, 36 + b), (25 + X, 34 + b)], SCARF), ('+l', [(18 + X, 36 + b), (24 + X, 34 + b)], dark(SCARF)))
    # 털깃과 목도리
    p.part(('e', (26 - w + X, 29 + b, 29 + w + X, 34 + b), SNOW), ('+r', (29 + X, 32 + b, 38, 34 + b), dark(SNOW, .25)), ('+d', [(25 + X, 33 + b), (29 + X, 32 + b)], dark(SNOW, .25)))
    # 머리
    if way == 'up':
        p.part(('p', [(21, 24 + b), (23, 20 + b), (32, 20 + b), (34, 24 + b), (34, 29 + b), (31, 31 + b), (28, 30 + b), (24, 31 + b), (21, 29 + b)], HAIR), ('+p', [(31, 19 + b), (35, 24 + b), (35, 32 + b), (30, 32 + b), (32, 26 + b)], HSH), ('+l', [(23, 23 + b), (26, 21 + b)], light(HAIR, .8)), ('+l', [(27, 25 + b), (27, 29 + b)], HSH))
        p.part(('p', [(29, 31 + b), (32, 31 + b), (32 + fl, 37 + b), (29 + fl, 37 + b)], SCARF), ('+l', [(32, 31 + b), (32 + fl, 37 + b)], dark(SCARF)))
    else:
        o = X + (1 if way == 'side' else 0)
        p.part(('p', [(22 + o, 23 + b), (33 + o, 23 + b), (33 + o, 28 + b), (31 + o, 30 + b), (24 + o, 30 + b), (22 + o, 28 + b)], SKIN), ('+l', [(25 + o, 30 + b), (31 + o, 30 + b)], dark(SKIN, .22)))
        p.part(('p', [(24 + o, 30 + b), (31 + o, 30 + b), (31 + o, 31 + b), (24 + o, 31 + b)], SCARF), ('+r', (29 + o, 30 + b, 34 + o, 33 + b), dark(SCARF)))
        if way == 'down':
            p.part(('p', [(21, 27 + b), (21, 22 + b), (23, 20 + b), (25, 19 + b), (26, 20 + b), (29, 18 + b), (30, 20 + b), (32, 20 + b), (34, 23 + b), (34, 27 + b), (32, 23 + b), (30, 24 + b), (28, 22 + b), (26, 24 + b), (24, 23 + b)], HAIR), ('+p', [(31, 19 + b), (35, 22 + b), (35, 28 + b), (31, 24 + b)], HSH), ('+l', [(23, 22 + b), (25, 21 + b)], light(HAIR, .8)))
            p.on(('r', (25, 26 + b, 25, 27 + b), INK), ('r', (30, 26 + b, 30, 27 + b), INK), ('d', [(24, 28 + b), (31, 28 + b)], (240, 150, 118)))
        else:
            p.part(('p', [(21 + X, 28 + b), (21 + X, 22 + b), (24 + X, 20 + b), (27 + X, 18 + b), (28 + X, 20 + b), (32 + X, 19 + b), (34 + X, 23 + b), (32 + X, 25 + b), (30 + X, 24 + b), (28 + X, 26 + b), (26 + X, 25 + b), (26 + X, 29 + b), (23 + X, 30 + b)], HAIR), ('+p', [(20 + X, 25 + b), (25 + X, 26 + b), (26 + X, 31 + b), (20 + X, 31 + b)], HSH), ('+l', [(24 + X, 22 + b), (27 + X, 21 + b)], light(HAIR, .8)))
            p.on(('r', (32 + X, 26 + b, 32 + X, 27 + b), INK), ('d', [(30 + X, 28 + b)], (240, 150, 118)))
    if way == 'side' or (way == 'down' and reach is not None): hold()
    # 팔과 손
    A = lambda x, y, hx, hy: (p.part(('l', [(x, y), (hx, hy)], COAT), ('l', [(x, y + 1), (hx, hy + 1)], lo)), p.part(('r', (hx, hy, hx + 1, hy + 1), SKIN)))
    if way == 'side':
        A(27 + X, 33 + b, 31 + X, 34 + b)
        if reach is not None: A(31 + X, 33 + b, 34 + X + max(0, reach // 3), 34 + b)
    elif way == 'down':
        if reach is None: A(21, 33 + b, 19, 34 + b); A(34, 33 + b, 34, 35 + b)
        else: A(21, 33 + b, 22, 33 + b); A(33, 33 + b, 24, 36 + b)
    else: A(34, 33 + b, 35, 33 + b) if reach is None else A(33, 33 + b, 32, 32 + b); A(21, 33 + b, 20, 35 + b)
    return p.im

def lancer():
    walk = [(0, 0), (1, -1), (1, 0), (0, 0), (-1, -1), (-1, 0)]; idle = [0, 0, 0, 1, 1, 1]
    rows = []
    def add(u, s, d): rows.extend([u, [i.transpose(Image.Transpose.FLIP_LEFT_RIGHT) for i in s], d, s])
    add(*[[man(w, st, b) for st, b in walk] for w in ('up', 'side', 'down')])
    add(*[[man(w, 0, b) for b in idle] for w in ('up', 'side', 'down')])
    add(*[[man(w, 1 if i in (2, 3) else 0, 1 if i < 2 else 0, i, (-2, -2, 2, 2, 1)[i]) for i in range(5)] for w in ('up', 'side', 'down')])
    sh = Image.new('RGBA', (6 * 56, 12 * 56))
    for r, row in enumerate(rows):
        for c, im in enumerate(row): sh.paste(im, (c * 56, r * 56))
    return sh

# ---------- 호수의 네 사람 몸 (32도트 칸, 발은 가운데 x = 16 · y = 29) ----------
def folk(who, way, step=0, bob=0):
    p = Pic(32); b = bob; side, up = way == 'side', way == 'up'
    coat, boot, hair, skin = {'arne': ((146, 98, 66), (84, 64, 72), (176, 112, 58), FAIR), 'sigrid': ((62, 132, 96), (112, 76, 60), (196, 82, 54), FAIR),
                              'osvald': ((206, 158, 62), (112, 84, 70), (164, 166, 180), FAIR), 'bernt': ((128, 84, 164), (92, 66, 76), (238, 238, 248), TAN)}[who]
    trim = {'arne': (226, 214, 196), 'sigrid': GOLD, 'osvald': (222, 200, 156), 'bernt': (150, 96, 58)}[who]
    lo = dark(coat); robe = who == 'osvald'
    # 뒤로 늘어진 긴 머리 (베른트)
    if who == 'bernt' and not up: p.part(('p', [(9, 14 + b), (22, 14 + b), (22, 24 + b), (19, 25 + b), (12, 25 + b), (9, 24 + b)] if not side else [(8, 14 + b), (15, 14 + b), (14, 25 + b), (9, 25 + b), (7, 22 + b)], dark(hair, .18)))
    for s in (-1, 1):
        x, k = (15 + s * step * 2, 1 if step and s * step < 0 else 0) if side else (16 + s * 2 - (s > 0), 1 if step == s else 0)
        c = dark(boot) if side and s < 0 else boot; p.part(('r', (x - 1, 26, x + 1 if side else x + 1, 29 - k), c))
    w = 3 if side else 5
    p.part(('p', [(16 - w, 20 + b), (15 + w, 20 + b), (16 + w, 27 if robe else 26 + b), (15 - w, 27 if robe else 26 + b)], coat), ('+r', (16 + w - 2, 19, 18 + w, 29), lo))
    if who == 'arne': p.part(('r', (15 - w, 25 + b, 16 + w, 26 + b), trim), ('+r', (14 + w, 25 + b, 18 + w, 27 + b), dark(trim, .2)), rim=False)
    if who == 'sigrid' and not up: p.on(('r', (15, 21 + b, 16, 26 + b), (232, 220, 196)))
    if who in ('osvald', 'bernt'):  # 비스듬히 멘 밧줄 · 가방끈
        q = [(16 - w, 21 + b), (15 + w, 25 + b)]; p.on(('l', q if up else [(31 - x, y) for x, y in q], trim))
        if who == 'osvald': p.on(('d', [(x, y) for x, y in [(12, 21 + b), (14, 22 + b), (16, 23 + b), (18, 24 + b)] if not side], dark(trim)), ('l', [(16 - w, 24 + b), (13 + w, 24 + b)], dark(trim, .15)))
        elif not side: x = 21 if up else 8; p.part(('r', (x, 24 + b, x + 3, 27 + b), trim), ('+r', (x, 26 + b, x + 3, 27 + b), dark(trim)))
        else: p.part(('r', (11, 24 + b, 14, 27 + b), trim), ('+r', (11, 26 + b, 14, 27 + b), dark(trim)))
    # 팔
    sw = step
    if side: p.part(('r', (15 + sw, 21 + b, 16 + sw, 24 + b), dark(coat, .15)), ('r', (15 + sw, 24 + b, 16 + sw, 25 + b), skin))
    else:
        for s in (0, 1): x = 21 if s else 9; y = 24 + b + (sw if s else -sw); p.part(('r', (x, 21 + b, x + 1, y - 1), lo if s else coat), ('r', (x, y, x + 1, y), skin))
    if who == 'arne': p.part(('e', (15 - w, 18 + b, 16 + w, 22 + b), trim), ('+r', (17, 21 + b, 24, 23 + b), dark(trim, .2)))
    o = 1 if side else 0
    # 머리
    if not up:
        p.part(('p', [(11 + o, 11 + b), (20 + o, 11 + b), (21 + o, 13 + b), (21 + o, 16 + b), (19 + o, 18 + b), (12 + o, 18 + b), (10 + o, 16 + b), (10 + o, 13 + b)], skin), ('+l', [(12 + o, 18 + b), (19 + o, 18 + b)], dark(skin, .22)))
        e = [(20, 14)] if side else [(13, 14), (18, 14)]
        if who == 'arne' and not side: p.on(('d', [(12, 15 + b), (13, 14 + b), (14, 15 + b), (17, 15 + b), (18, 14 + b), (19, 15 + b)], INK))
        else: p.on(*[('r', (x, y + b, x, y + 1 + b), INK) for x, y in e])
        p.on(('d', [(18, 16 + b)] if side else [(12, 16 + b), (19, 16 + b)], (240, 156, 124)))
    H = hair; Hl, Hd = light(H, .6), dark(H, .28)
    if who == 'arne':
        if not up: p.part(('p', [(13, 17 + b), (18, 17 + b), (20, 18 + b), (11, 18 + b)] if not side else [(18, 17 + b), (21, 17 + b), (22, 18 + b), (17, 18 + b)], H), line=dark(H, .6))
        B = (64, 110, 176); p.part(('p', [(10, 11 + b), (11, 7 + b), (14, 5 + b), (17, 5 + b), (20, 7 + b), (21, 11 + b)], B), ('+p', [(17, 4 + b), (22, 7 + b), (22, 12 + b), (18, 12 + b)], dark(B)), ('+l', [(12, 8 + b), (14, 6 + b)], light(B)))
        D = dark(SNOW, .22)
        for x, c in ([(12, SNOW)] if side else [(8, SNOW), (21, D)]): p.part(('r', (x, 12 + b, x + 2, 17 + b), c))
        if up: p.part(('r', (10, 12 + b, 21, 17 + b), dark(B)), ('+r', (10, 12 + b, 17, 17 + b), B))
        p.part(('p', [(8, 10 + b), (10, 9 + b), (21, 9 + b), (23, 10 + b), (23, 11 + b), (8, 11 + b)], SNOW), ('+r', (18, 8 + b, 24, 13 + b), D), ('+d', [(12, 11 + b), (15, 10 + b)], D))
        if not up: p.on(*([('r', (20, 14 + b, 20, 15 + b), INK)] if side else [('d', [(12, 15 + b), (13, 14 + b), (14, 15 + b), (17, 15 + b), (18, 14 + b), (19, 15 + b)], INK)]))
    elif who == 'osvald':
        if up: p.part(('p', [(10, 13 + b), (11, 9 + b), (14, 7 + b), (17, 7 + b), (20, 9 + b), (21, 13 + b), (20, 18 + b), (11, 18 + b)], skin), ('+r', (9, 13 + b, 22, 19 + b), H), ('+r', (18, 13 + b, 22, 19 + b), Hd), ('+l', [(12, 10 + b), (14, 8 + b)], light(skin, .7)))
        else:
            p.part(('p', [(10 + o, 12 + b), (11 + o, 9 + b), (14 + o, 7 + b), (17 + o, 7 + b), (20 + o, 9 + b), (21 + o, 12 + b)], skin), ('+l', [(12 + o, 10 + b), (14 + o, 8 + b)], light(skin, .7))); p.on(('l', [(11 + o, 12 + b), (20 + o, 12 + b)], skin))
            if side: p.part(('r', (10, 12 + b, 14, 16 + b), H)); p.part(('p', [(14, 17 + b), (21, 17 + b), (22, 18 + b), (19, 22 + b), (16, 20 + b)], H), ('+l', [(16, 20 + b), (19, 22 + b)], Hd))
            else:
                for x, c in ((9, H), (21, Hd)): p.part(('r', (x, 12 + b, x + 1, 16 + b), c))
                p.part(('p', [(11, 17 + b), (20, 17 + b), (20, 18 + b), (17, 22 + b), (14, 22 + b), (11, 18 + b)], H), ('+p', [(17, 16 + b), (21, 16 + b), (21, 19 + b), (17, 23 + b)], Hd)); p.on(('l', [(14, 17 + b), (17, 17 + b)], light(H, .5)))
            p.on(('r', (14, 12 + b, 21, 13 + b) if side else (11, 12 + b, 20, 13 + b), skin), *[('r', (x, 14 + b, x, 15 + b), INK) for x, _ in e])
    else:
        long = who == 'bernt'
        if up: p.part(('p', [(9, 13 + b), (11, 8 + b), (14, 6 + b), (17, 6 + b), (20, 8 + b), (22, 13 + b), (22, (24 if long else 17) + b), (19, (25 if long else 19) + b), (12, (25 if long else 19) + b), (9, (24 if long else 17) + b)], H), ('+p', [(18, 5 + b), (23, 10 + b), (23, 26 + b), (19, 26 + b)], Hd), ('+l', [(12, 9 + b), (14, 7 + b)], Hl), ('+l', [(15, 14 + b), (15, 18 + b)], Hd))
        elif side: p.part(('p', [(9, 17 + b), (9, 12 + b), (11, 8 + b), (15, 6 + b), (19, 7 + b), (22, 10 + b), (22, 12 + b), (19, 12 + b), (16, 14 + b), (14, 14 + b), (14, 18 + b), (11, 18 + b)], H), ('+r', (8, 15 + b, 14, 19 + b), Hd), ('+l', [(12, 10 + b), (15, 8 + b)], Hl))
        else: p.part(('p', [(9, 16 + b), (9, 12 + b), (11, 8 + b), (14, 6 + b), (17, 6 + b), (20, 8 + b), (22, 12 + b), (22, 16 + b), (20, 13 + b), (17, 11 + b), (14, 11 + b), (11, 13 + b)], H), ('+p', [(18, 5 + b), (23, 10 + b), (23, 17 + b), (19, 12 + b)], Hd), ('+l', [(12, 9 + b), (14, 7 + b)], Hl))
        if long: V = (128, 84, 164); p.on(('l', [(10, 11 + b), (21, 11 + b)] if up else [(11, 10 + b), (20 + o, 10 + b)], V), ('l', [(18, 11 + b), (21, 11 + b)] if up else [(18, 10 + b), (20 + o, 10 + b)], dark(V)))
        else:
            for x, c in ([(12, H)] if side else [(9, H), (20, Hd)]):  # 땋은 머리
                for k in range(3): p.part(('r', (x, 17 + b + k * 2, x + 2, 18 + b + k * 2), light(c, .2) if k % 2 else c), line=dark(H, .7))
                p.on(('r', (x, 23 + b, x + 2, 23 + b), GOLD))
            x = 11 if up else 14 if side else 19; p.part(('p', [(x - 1, 9 + b), (x, 8 + b), (x + 1, 8 + b), (x + 2, 9 + b), (x + 2, 10 + b), (x + 1, 11 + b), (x, 11 + b), (x - 1, 10 + b)], (150, 226, 250)), ('+r', (x, 9 + b, x + 1, 10 + b), (255, 246, 190)), line=(48, 92, 150))
    return p.im

def folks():
    sh = Image.new('RGBA', (6 * 32, 16 * 32))
    for i, who in enumerate(('arne', 'sigrid', 'osvald', 'bernt')):
        for j, way in enumerate(('up', 'side', 'down', 'side')):
            for k, (st, b) in enumerate(((0, 0), (0, 1), (1, 0), (0, 0), (-1, 0), (0, 0))):
                im = folk(who, way, st, b); sh.paste(im.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if j == 1 else im, (k * 32, (i * 4 + j) * 32))
    return sh

if __name__ == '__main__':
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else None  # 폴더를 주면 게임에 넣지 않고 거기에 둔다
    for name, im in (('winter-busts', busts()), ('merc-lancer', lancer()), ('winter-folk', folks())):
        im = im.resize((im.width * 2, im.height * 2), Image.Resampling.NEAREST)
        im.save(out / f'{name}.png') if out else save(im, f'{name}.png')
