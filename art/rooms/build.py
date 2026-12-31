"""긴 겨울 보스방 셋의 꾸밈: 받은 그림 없이 짐승과 같은 도구로 빚는다 (art/beasts/sculpt.py).

python3 art/rooms/build.py [폴더]   (Pillow · numpy 필요, 1분 안쪽) → public/assets/winter-rooms.png · winter-rooms.json
벌판: 뿔을 건 고목 · 떨어진 뿔 · 뼈를 얹은 돌무더기 / 망루: 무너진 탑 · 종 · 깃발 · 돌벽 셋 · 돌기둥 · 꽂힌 칼 / 왕좌: 얼음 기둥 · 부러진 기둥 · 왕좌
놓는 자리는 src/scenes/winterRooms.ts
"""
import json
import sys
from math import cos, pi, sin
from multiprocessing import Pool
from pathlib import Path
import numpy as np
from PIL import Image
HERE = Path(__file__).parent
sys.path.insert(0, str(HERE.parent / 'beasts'))
from sculpt import Clay, noise, rot, unit
SNOW = [(120, 142, 186), (158, 180, 214), (196, 214, 236), (226, 236, 248), (250, 253, 255)]
RAMPS = dict(snow=(SNOW, .3, -.05), stone=([(34, 34, 56), (54, 56, 82), (80, 84, 112), (110, 116, 142), (144, 152, 176), (184, 192, 210)], .8), seam=([(26, 24, 44), (38, 38, 60)], 0),
             bark=([(30, 20, 36), (52, 38, 54), (78, 60, 74), (108, 88, 98), (144, 124, 130)], 1.6), wood=([(40, 24, 34), (68, 44, 48), (100, 68, 62), (136, 98, 80), (172, 132, 104)], 1.4),
             antler=([(84, 70, 84), (134, 116, 118), (184, 168, 158), (224, 212, 196), (250, 244, 230)], .4), bone=([(96, 88, 108), (150, 146, 156), (200, 198, 202), (236, 236, 234)], .3), hole=([(18, 12, 28), (32, 24, 44)], 0),
             bell=([(40, 38, 44), (66, 74, 70), (98, 112, 92), (150, 146, 96), (214, 190, 120)], .8), iron=([(34, 34, 52), (62, 64, 88), (98, 104, 130), (150, 158, 182), (212, 222, 236)], .3), cloth=([(44, 18, 42), (82, 26, 50), (126, 38, 56), (172, 58, 64), (206, 98, 88)], .7), gold=([(120, 82, 60), (196, 150, 84), (240, 208, 130)], 0),
             ice=([(34, 64, 124), (54, 98, 164), (84, 140, 200), (128, 184, 226), (182, 220, 244), (232, 248, 255)], .35), deep=([(20, 30, 74), (32, 50, 108), (48, 76, 144), (74, 112, 180)], .3), glow=([(96, 170, 236), (150, 214, 250), (214, 244, 255)], 0, -.2))

def cover(mat, q, n, i):
    """위를 보는 면에 눈이 쌓인다"""
    if mat in ('snow', 'glow', 'hole', 'cloth', 'gold', 'seam'): return []
    out = []
    if mat == 'stone': out.append(('seam', np.abs(noise(q * .24 + i * 3.1) - .5) < .02))
    if mat == 'ice': out.append(('glow', np.abs(noise(q * .16 + i * 2.7) - .5) < .014))
    return out + [('snow', n[:, 1] + (noise(q * .35 + i) - .5) * .7 > (.62 if mat != 'ice' else .8))]

def heap(c, w, d=5, h=3, z=0):
    """발치에 쌓인 눈"""
    for j in range(5): a = (j - 2) / 2; c.egg((z + (j % 2) * 2, 0, a * w), (d, h * (1.1 - .5 * abs(a)), w * .42), 'snow', 3)

def horn(c, at, side, s=1, m=np.eye(3), lie=False):
    """사슴뿔 한 짝. 위로 뻗으며 가지를 친다"""
    P = [np.array(q, float) * s for q in ((0, 0, 0), (-1, 6, 5), (0, 14, 9), (1, 23, 9), (0, 31, 5))]; at = np.asarray(at, float); w = lambda q: at + m @ (q * (1, 1, side))
    for i in range(4): c.bone(w(P[i]), w(P[i + 1]), (2.2 - .4 * i) * s, (1.8 - .4 * i) * s, 'antler', .4)
    for i, v in ((1, (5, 7, 0)), (2, (2, 6, 8)), (2, (3, 9, -4)), (3, (1, 7, 6))): c.bone(w(P[i]), w(P[i] + np.array(v, float) * s), 1.3 * s, .25, 'antler', .3)

def oldtree():
    c = Clay()
    T = [(0, 0, 0), (0, 16, 2), (-1, 32, -1), (0, 48, 3), (0, 62, 1)]
    for i in range(4): c.bone(T[i], T[i + 1], 8.4 - i * 1.7, 6.8 - i * 1.6, 'bark', 2, 1, rot(pi / 2))
    for a in range(6): b = a * pi / 3 + .3; c.bone((cos(b) * 3, 5, sin(b) * 3), (cos(b) * 13, -1, sin(b) * 15), 4, 1.4, 'bark', 3, 1)
    B = [((0, 34, -2), (3, 46, -20), (2, 60, -30)), ((0, 40, 2), (4, 50, 20), (0, 58, 33)), ((0, 52, 2), (-3, 68, -12), (-2, 82, -16)), ((0, 58, 2), (2, 72, 12), (0, 86, 14)), ((0, 26, 3), (5, 32, 15), (6, 42, 22)), ((3, 46, -20), (5, 48, -30), (3, 52, -38)), ((4, 50, 20), (0, 62, 22), (0, 72, 25)), ((-3, 68, -12), (0, 72, -22), (0, 80, -27)), ((2, 72, 12), (3, 78, 2), (0, 90, 0)), ((4, 50, 20), (5, 48, 30), (4, 50, 39))]
    for k, (a, b, d) in enumerate(B): r = 3.4 if k < 5 else 1.9; c.bone(a, b, r, r * .72, 'bark', 1.6, 2, rot(1)); c.bone(b, d, r * .72, .5, 'bark', 1, 2, rot(1))
    for a, b, d in B: c.egg((np.array(b) + d) / 2 + (0, 1.4, 0), (2.4, 1.7, 4.6), 'snow', 1.4)
    horn(c, (7, 27, -2), -1, .66, rot(-.3)); horn(c, (7, 27, 2), 1, .66, rot(-.3)); c.egg((8.4, 24, 0), (3, 5, 3.4), 'bone', 1); c.egg((9.6, 20, 0), (2.6, 3.4, 2), 'bone', 1.4)  # 걸어 둔 큰사슴의 머리뼈
    for s in (-1, 1): c.egg((11, 25, s * 2), (1.2, 1.4, 1), 'hole', 0)
    for y, z, l in ((56, -26, 12), (54, 27, 14), (45, 19, 9)): c.bone((3, y, z), (3, y - l, z), .8, .8, 'cloth', 0); c.egg((3, y - l, z), (1.3, 1.6, 1.3), 'gold', 0)
    heap(c, 18, 8, 4); return c
def antlers():
    c = Clay(); lay = lambda s: np.array([(.3, .9, -.2 * s), (.3, .34, .92 * s), (.1, .95, .1)]).T  # 눈밭에 옆으로 누운 뿔
    horn(c, (2, 4, -1), -1, .92, lay(-1)); horn(c, (8, 3, 3), 1, .8, lay(1)); heap(c, 17, 6, 3); return c
def cairn():
    c = Clay()
    for j, (x, y, z, r) in enumerate(((0, 4, -7, 6), (1, 4, 6, 6.6), (-3, 9, 0, 7), (1, 14, -2, 5.4), (0, 14, 5, 4.4), (0, 19, 1, 4.6))): c.rock((x, y, z), (r, r * .78, r * 1.1), 'stone', j + 3)
    c.egg((3, 26, 0), (4, 4, 4), 'bone', 1); c.egg((7, 23, 0), (4.4, 2.6, 2.6), 'bone', 2)
    for s in (-1, 1): c.egg((6, 26.4, s * 2.6), (1.5, 1.4, 1.2), 'hole', 0); horn(c, (2, 28, s * 2.4), s, .5)
    heap(c, 11); return c

def masonry(c, x0, x1, top, depth=5, seed=0, z0=0):
    """돌을 엇갈려 쌓은 벽. top(z) 는 그 자리의 높이"""
    g = np.random.default_rng(seed); H = 6.4
    for row in range(16):
        z = x0 - (row % 2) * 4.6
        while z < x1:
            w = 9.2; a, b = max(z, x0), min(z + w, x1); mid = (a + b) / 2; y = row * H + H / 2
            if b - a > 1.5 and y < top(mid): j = g.normal(0, .3, 3); c.box((z0 + j[0], y, mid), (depth + j[1], H / 2 - .1, (b - a) / 2 - .12), 'stone', .9, 0, rot(0, j[2] * .05))
            z += w
def wall(kind):
    c = Clay(); top = dict(wall0=lambda z: 34, wall1=lambda z: 33 - 13 * (z > 4) - 7 * (z > 10), wall2=lambda z: 14 + 12 * (z < -8), low0=lambda z: 14, low1=lambda z: 13 - 6 * (abs(z) < 7))[kind]
    masonry(c, -16.4, 16.4, top, 5, len(kind) + ord(kind[-1]))
    if kind == 'wall0':
        for z in (-12, 0, 12): c.box((0, 38, z), (5.4, 4, 3.8), 'stone', .9)
    if kind == 'wall2': c.rock((8, 3, 8), (5, 4, 6), 'stone', 4); c.rock((9, 2, -3), (3.4, 3, 4), 'stone', 9)
    heap(c, 16, 7, 3.4); return c
def post():
    c = Clay(); masonry(c, -8.4, 8.4, lambda z: 22, 8, 5); heap(c, 8, 9, 2.4); return c
def tower():
    c = Clay(); g = np.random.default_rng(3); R = 26; H = 7
    for row in range(15):
        for j in range(16):
            a = (j + row % 2 * .5) * pi / 8; top = 98 - 46 * max(0, cos(a - .5) * .4 + sin(a) * .75) - 8 * (j % 2)
            y = row * H + H / 2
            if y > top or cos(a) < -.55 or (row in (5, 6, 7) and abs(((a + pi) % (2 * pi)) - pi + .35) < .17): continue
            r = R - row * .22 + g.normal(0, .35); c.box((cos(a) * r, y, sin(a) * r), (4.4, H / 2 - .12, r * .19), 'stone', .9, 0, rot(0, -a))
    c.add(lambda p: np.maximum(np.hypot(p[:, 0], p[:, 2]) - 21, p[:, 1] - 46), 'hole', 0, 0, (0, 0, 0), np.eye(3))
    c.box((26, 9, 0), (5, 10, 7), 'hole', 1); c.box((29, 9, 0), (2.4, 9, 6), 'wood', .4)
    for z in (-3, 0.2, 3.4): c.box((31, 9, z), (.7, 9, .3), 'hole', .1)
    for y in (5, 13): c.box((31.4, y, 0), (.7, .9, 6), 'iron', .2)
    for z, y, l in ((12, 48, 26), (15, 44, 20)): c.bone((14, y, z), (22, y + l * .5, z + 9), 1.7, 1.4, 'wood', 0)  # 부러진 들보
    for j, (x, z, r) in enumerate(((31, 20, 7), (35, 11, 4.6), (24, 29, 6), (33, -22, 4))): c.rock((x, r * .6, z), (r, r * .8, r), 'stone', j)
    heap(c, 29, 9, 4, 26); return c
def bell():
    c = Clay()
    for z in (-19, 19): c.box((0, 26, z), (2.8, 27, 2.8), 'wood', .5); c.bone((0, 34, z), (0, 47, z * .5), 1.8, 1.6, 'wood', 0); c.bone((0, 14, z), (9, 0, z), 1.8, 1.8, 'wood', 0); c.rock((1, 2, z), (6, 3.6, 6), 'stone', int(z) + 30)
    c.box((0, 51, 0), (3.4, 3, 26), 'wood', .6, 0, rot(0, 0, .05)); c.box((0, 46, 0), (1.4, 3.4, 1.6), 'iron', .3)
    def f(p): y = p[:, 1]; t = np.clip((44 - y) / 22, 0, 1); R = 4.6 + 4.4 * t + 4.6 * t ** 5; return np.maximum(np.hypot(p[:, 0], p[:, 2]) - R, np.maximum(y - 44, 22 - y)) * .7
    c.add(f, 'bell', 0, 3, (0, 30, 0), rot(pi / 2)); c.egg((0, 44, 0), (4.8, 2.4, 4.8), 'bell', 1, part=3); c.egg((0, 20.4, 0), (2.4, 2.8, 2.4), 'iron', 0)
    for y, r in ((27, 11.2), (39, 6.6)): c.egg((0, y, 0), (r, .9, r), 'gold', 0, part=3)
    for j in range(9): z = -22 + j * 5.5; c.bone((2, 49, z), (2, 45 - (j * 7) % 9, z), 1.6, .9, 'ice', 0)
    for j in range(6): a = -1.1 + j * .44; c.bone((cos(a) * 12, 23, sin(a) * 12), (cos(a) * 12, 18 - (j * 5) % 6, sin(a) * 12), 1.6, .9, 'ice', 0)
    heap(c, 21, 8, 3.6); return c
def banner():
    c = Clay(); c.bone((0, 0, -6), (0, 58, -7), 1.4, 1.2, 'wood', 0); c.bone((0, 53, -8), (0, 54, 12), 1.1, .9, 'wood', 0); c.rock((0, 60, -7), (1.6, 3.4, 1.6), 'iron', 2)
    def f(p):
        y, z = p[:, 1], p[:, 2]; low = 22 + 6 * np.abs(((z * .23) % 1) * 2 - 1) + 5 * (z > 6); hole = np.hypot(y - 31, z - 5) - 2.4
        return np.maximum(np.maximum(np.abs(p[:, 0] - 1.6 * np.sin(z * .5 + y * .06)) - .8, np.abs(z - 2.6) - 8), np.maximum(np.maximum(y - 53, low - y), -hole)) * .6
    c.add(f, 'cloth', 0, 2, (0, 40, 0), np.eye(3))
    for a, b in (((3, 47, 2.6), (3, 36, 2.6)), ((3, 43, -1), (3, 43, 6.2))): c.bone(a, b, .9, .9, 'gold', 0, 3)
    for j in range(5): z = -4 + j * 3.6; c.bone((1.4, 26 + (j * 3) % 5, z), (1.4, 22 - (j * 5) % 4, z), 1.4, .9, 'ice', 0)
    c.rock((0, 2, -6), (5, 3.4, 6), 'stone', 8); heap(c, 7); return c
def swords():
    c = Clay()
    for z, t, h, x in ((-8, .2, 27, 0), (7, -.16, 33, -2)):
        m = rot(0, 0, t); o = np.array([x, 0, z]); q = lambda y: o + m @ np.array([0, y, 0], float)
        c.box(q(h * .36), (1, h * .36, 2.4), 'iron', .3, 0, m); c.box(q(h * .74), (1.6, 1.3, 6), 'gold', .3, 0, m); c.bone(q(h * .76), q(h), 1.4, 1.4, 'wood', 0); c.egg(q(h + 1), (2, 2, 2), 'iron', 0)
    c.egg((7, 5, 1), (5.4, 5.4, 5.2), 'iron', 0); c.box((11.6, 4.4, 1), (1.4, 1, 3.6), 'hole', .2); heap(c, 13, 6, 4); return c

def column():
    c = Clay(); c.box((0, 4, 0), (11, 4, 11), 'stone', 1); c.box((0, 9.6, 0), (9.4, 2, 9.4), 'stone', .8)
    for j in range(6):  # 비틀린 여섯 모 기둥
        a = j * .22; y = 11 + j * 10.6
        def f(p, y=y, a=a):
            x, z = p[:, 0] * cos(a) - p[:, 2] * sin(a), p[:, 0] * sin(a) + p[:, 2] * cos(a); u, v = np.abs(x), np.abs(z); r = 7.2 - .12 * (p[:, 1] - 11) * .25
            return np.maximum(np.maximum(u, u * .5 + v * .866) - r, np.abs(p[:, 1] - y - 5.2) - 5.4) * .8
        c.add(f, 'ice', 0, j, (0, y, 0), rot(0, a))
    c.box((0, 77, 0), (9, 2.4, 9), 'stone', .8); c.box((0, 81, 0), (11, 2.4, 11), 'stone', .8)
    for j in range(7): z = -9 + j * 3; c.bone((9, 76, z), (8.6, 68 - (j * 7) % 8, z), 1.5, .2, 'ice', 0)
    for z, h, s in ((-9, 15, -.3), (9, 19, .3), (4, 11, .1)): c.ice((6, 2, z), (.25, 1, s), h, 3, z)
    heap(c, 12, 11, 3); return c
def broken():
    c = Clay(); c.box((0, 4, 0), (11, 4, 11), 'stone', 1); c.box((0, 9.6, 0), (9.4, 2, 9.4), 'stone', .8); c.rock((0, 18, 0), (7.4, 9, 7.4), 'ice', 5); c.ice((0, 18, -2), (.1, 1, -.15), 20, 4.6); c.ice((1, 17, 3), (.1, 1, .2), 14, 4)
    c.rock((9, 4, 14), (6, 5, 7), 'ice', 8); c.rock((13, 2.6, -9), (4, 3.4, 5), 'ice', 11); heap(c, 15, 9, 3.4); return c
def throne():
    c = Clay()
    for j, (w, d, y) in enumerate(((40, 20, 2.6), (33, 15, 7.4), (26, 10, 12.2))): c.box((0 - j * 2, y, 0), (d, 2.6, w), 'stone', .7); c.box((d - j * 2 + .2, y + .6, 0), (.5, .6, w - 2), 'glow', .2)
    c.box((-6, 25, 0), (9, 11, 13), 'deep', 1); c.box((-4, 35.5, 0), (9, 1.6, 12.4), 'ice', .8); c.box((-13, 52, 0), (3, 26, 13), 'deep', 1); c.box((-10, 53, 0), (1, 18, 8.4), 'glow', .5); c.box((-9.4, 53, 0), (1, 16.6, 7), 'deep', .5)
    for s in (-1, 1):
        c.box((-4, 40, s * 15), (9.6, 2.6, 3.4), 'ice', .9); c.box((3, 30, s * 15), (2.6, 10, 2.8), 'ice', .8); c.rock((6, 43, s * 15), (3.6, 3.8, 3.8), 'ice', 5 + s)
        for j, (z, h, r, t) in enumerate(((14, 52, 4.6, .1), (20, 42, 4, .22), (26, 31, 3.6, .36), (31, 21, 3, .5))): c.ice((-14 - j, 24 - j * 4, s * z), (-.05, 1, s * t), h, r, j)
        c.ice((4, 12, s * 23), (.2, 1, s * .3), 14, 3, 1)
    for z, h in ((0, 28), (-7, 19), (7, 19)): c.ice((-13, 74, z), (0, 1, z * .03), h, 4 if z == 0 else 3, z)
    c.rock((-10, 73, 0), (2.4, 4, 3.6), 'glow', 3)
    for j in range(8): z = -24 + j * 6.8; c.bone((9, 12, z), (9.4, 7 - j % 3, z), 1.4, .2, 'ice', 0)
    heap(c, 38, 12, 3, 12); return c
# 이름: (빚는 법, 칸 너비 · 높이 · 바닥 줄)
ALL = dict(oldtree=(oldtree, 96, 112, 106), antlers=(antlers, 56, 36, 32), cairn=(cairn, 48, 54, 49), tower=(tower, 84, 116, 108), bell=(bell, 64, 68, 63), banner=(banner, 36, 76, 72), swords=(swords, 40, 42, 38), post=(post, 24, 36, 31), column=(column, 36, 98, 92), broken=(broken, 52, 52, 47), throne=(throne, 92, 116, 110),
           **{k: ((lambda k=k: wall(k)), 38, 54, 49) for k in ('wall0', 'wall1', 'wall2', 'low0', 'low1')})
def shot(name):
    f, w, h, foot = ALL[name]; p = f().shoot('down', w, h, foot, RAMPS, lambda k, v: [], tilt=.3, grain=.13, cover=cover)
    ys, xs = np.where(p[..., 3]); return name, p[ys.min():ys.max() + 1, xs.min():xs.max() + 1]

if __name__ == '__main__':
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE.parents[1] / 'public/assets'
    with Pool() as pool: done = pool.map(shot, list(ALL), 1)
    SW = 512; x = y = tall = 0; frames = {}; sheet = Image.new('RGBA', (SW, 2048))
    for n, p in sorted(done, key=lambda e: -e[1].shape[0]):
        im = Image.fromarray(p); im = im.resize((im.width * 2, im.height * 2), 0)
        if x + im.width > SW: x, y, tall = 0, y + tall + 2, 0
        sheet.paste(im, (x, y)); frames[n] = {'frame': {'x': x, 'y': y, 'w': im.width, 'h': im.height}}; x += im.width + 2; tall = max(tall, im.height)
    sheet = sheet.crop((0, 0, SW, y + tall)); sheet.quantize(256, method=2, dither=0).save(out / 'winter-rooms.png', optimize=True)
    (out / 'winter-rooms.json').write_text(json.dumps({'frames': frames, 'meta': {'size': {'w': SW, 'h': sheet.height}}}))
    print(sheet.size, {n: (f['frame']['w'] // 2, f['frame']['h'] // 2) for n, f in frames.items()})
