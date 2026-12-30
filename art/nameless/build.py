"""이름 없는 겨울: 입체로 빚어 도트로 찍는다 (도구는 art/beasts/sculpt.py).

python3 art/nameless/build.py [폴더]   (2분쯤) → public/assets/lpc/nameless.png · nameless-face.png. 폴더를 주면 거기에 둔다.
한 줄에 8칸, 줄은 방향(위 · 왼쪽 · 아래 · 오른쪽) 순서. 0~3째 줄 떠다니기 여덟 / 4~7째 줄 공격 여덟(두 팔을 치켜들었다 내림) / 8~11째 줄 눈으로 흩어짐 여섯
"""
import os, sys
os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
from math import cos, pi, sin
from multiprocessing import Pool
from pathlib import Path
sys.path[:0] = [str(Path(__file__).parents[1] / 'beasts'), str(Path(__file__).parents[1])]
import numpy as np
from bake import lay, save
from sculpt import INK, Clay, rot, unit

W, H, FOOT = 96, 96, 91
VIEWS = 'up', 'left', 'down', 'right'
LOOK = dict(up=(-1, 0, 0), left=(.55, 0, -.84), down=(1, 0, 0), right=(.55, 0, .84))  # 옆은 얼굴이 보이게 비스듬히
CLOTH = [(18, 18, 50), (28, 34, 80), (42, 54, 114), (60, 80, 150), (88, 116, 186), (130, 162, 218)]
SNOW = [(74, 88, 142), (112, 134, 188), (156, 180, 220), (196, 214, 240), (228, 240, 252), (252, 254, 255)]
ICE = [(30, 62, 122), (44, 104, 172), (72, 156, 212), (124, 208, 238), (190, 242, 252), (248, 255, 255)]
RAMPS = dict(cloth=(CLOTH, .4, .13), lining=([(12, 10, 32), (20, 20, 52), (32, 34, 78), (50, 56, 108)], .35, .06), snow=(SNOW, 1, .05), ice=(ICE, 0), claw=(ICE[1:], 0),
             trim=([(40, 62, 120), (66, 104, 166), (104, 156, 208), (170, 214, 240)], 0, .08), void=([(5, 4, 14), (10, 8, 24)], 0))

def paint(kind, view):
    what, side = kind; A, B, C = (96, 224, 255), (236, 254, 255), (30, 84, 140)
    if what == 'gem': return []
    s = side if view == 'down' else (1 if view == 'right' else -1) * (1 if side * (1 if view == 'right' else -1) > 0 else 1)
    q = -side if view == 'down' else (-side if view == 'right' else -side)  # 화면에서 바깥쪽
    return [(0, 0, B), (-q, 0, B), (q, -1, A), (q, 0, A), (2 * q, -1, C), (-q, 1, C), (0, 1, A), (0, -1, C), (2 * q, -2, C)]

def nameless(ph=0, lift=-.15, spread=0, low=0, glide=1):
    """ph: 떠다니는 박자. lift: 팔을 든 정도 (-.3 모음 ~ 1 머리 위). spread: 팔을 벌린 정도"""
    c = Clay(); bob = sin(ph) * 1.2 - low; rng = np.random.default_rng(5)
    lean = 1.5 + glide - lift * 1.5
    Y = lambda y: y + bob
    drift = lambda t: (lean * (1 - t) * 1.3 - t * t * (5 + 2 * sin(ph - 1)) * glide, np.sin(t * 3 - ph) * 1.3 * t)
    shape = lambda t: 9 + 10.5 * t ** .8 + 4 * np.clip(t - .75, 0, 1) ** 1.2 * 3
    # 속옷과 앞이 벌어진 겉 망토, 얼어붙은 밑단
    c.robe(Y(52), 5 + bob * .4, 'lining', lambda t: shape(t) * .86, part=1, folds=8, phase=ph * .5, deep=.12, drift=drift, rag=2.4)
    c.robe(Y(54), 7 + bob * .4, 'cloth', lambda t: shape(t) * 1.04, part=2, folds=9, phase=-.6 + sin(ph) * .35, deep=.13, drift=drift, gap=.62, rag=3.4)
    c.robe(Y(54), 7 + bob * .4, 'ice', lambda t: shape(t) * 1.04, part=2, folds=9, phase=-.6 + sin(ph) * .35, deep=.13, drift=drift, gap=.62, rag=3.4, span=(.93, 1), grow=.5)
    C = np.array([lean * 1.2, Y(51), 0.])
    # 어깨와 팔
    for sg in (-1, 1):
        sh = C + (0, -1.5, sg * 11); up = max(lift, 0); down = max(-lift, 0)
        el = sh + np.array([3 + 3 * down, -9 + 14 * up, sg * (10 + spread * 3 - 2.5 * down)]); wr = el + np.array([6 + 2 * down - 3 * up, -4 + 17 * up - 3 * down + sin(ph + sg) * .7, sg * (4 + 1.5 * up + spread * 3 - 7 * down)])
        c.egg(sh, (8.5, 7.5, 8.5), 'cloth', 2, part=3); c.bone(sh, el, 6.4, 5.4, 'cloth', 3, 3, rot(pi / 2)); c.bone(el, wr, 5.2, 6.6, 'cloth', 2.4, 3, rot(pi / 2))
        u = unit(wr - el); b1 = unit(np.cross(u, (.1, .2, 1))); M = np.stack([u, b1, np.cross(u, b1)], 1)  # 소매 끝의 테와 그 안
        c.egg(wr + u * 5, (1.7, 7.4, 7.4), 'trim', 0, M, 3); c.egg(wr + u * 6, (1.5, 6, 6), 'void', 0, M, 4)
        for j in range(3): q = wr + (0, -3 - .5 * j, (j - 1) * 3.); c.bone(q, q + (-2 - j % 2, -8 - 2.5 * (j == 1) + up * 2, 0), 3, .4, 'cloth', 1.4, 3, rot(pi / 2))  # 늘어진 소매
        # 손: 길게 굽은 얼음 손톱
        h = wr + u * 7.6; c.egg(h, (3, 2.8, 3.3), 'claw', 0, part=8)
        side = unit(np.cross(u, (1, .1, 0)) if abs(u[0]) < .9 else (0, 0, 1)); hook = np.array([.75, -.35 - .3 * down + up * .1, 0])
        for j in range(4):
            a = h + side * (j - 1.5) * 2.2; d = unit(u + side * (j - 1.5) * .26 * (1 + up)); m = a + d * (5.4 + (j in (1, 2)) * 1.2); c.bone(a, m, 1.55, 1.3, 'claw', .4, 8); c.bone(m, m + unit(d + hook * .9) * 7.4, 1.3, .25, 'claw', .3, 8)
    # 털깃
    for ring, (dy, r0, ln, n) in enumerate(((.5, 17.5, 8.5, 22), (4, 14.5, 7.5, 18), (6.5, 10.5, 6, 14))):
        for j in range(n):
            a = 2 * pi * (j + ring * .5) / n + rng.uniform(-.1, .1); q = np.array([cos(a) * .86, 0, sin(a) * 1.16]); l = ln * rng.uniform(.8, 1.2)
            o = C + (0, dy, 0); c.bone(o + q * (r0 - 5), o + q * (r0 + l * .75) + (0, -l * .62, 0), 4.2, .3, 'snow', 1.2, 5)
    # 어깨 위로 솟은 얼음
    for sg in (-1, 1):
        for x, z, h, r, lx, lz in ((-3, 11, 17, 3, -.35, .55), (-1, 15.5, 12, 2.6, -.2, .95), (-6, 7, 13, 2.6, -.7, .3), (2.5, 13.5, 8.5, 2.1, .3, .7)): c.ice(C + (x, 5, sg * z), (lx, 1, sg * lz), h, r, x + z)
    # 두건과 그 안의 어둠
    D = C + (2.5 + glide * .5, 11.5 - down * 1.5, 0); R = rot(-.1 + .14 * lift); h = lambda x, y, z=0: D + R @ np.array([x, y, z], float)
    c.egg(h(-1.5, .5), (10.2, 10.6, 9.8), 'cloth', 0, R @ rot(pi / 2), 6); c.bone(h(-5, 3), h(-11, -2), 6.5, 1.5, 'cloth', 3, 6, R); c.bone(h(-3, -4), h(-4, -10), 8.5, 9, 'cloth', 3, 6, R)
    c.egg(h(4, -.6), (6.6, 7.6, 7), 'void', 0, R, 7)
    n = 18
    for j in range(n):
        p = [h(7.4 + .9 * cos(b) - .5 * abs(sin(b)), -.4 + cos(b) * 8.6 + (1.2 if j in (0,) and i == 0 else 0), sin(b) * 7.3) for i, b in enumerate((2 * pi * j / n, 2 * pi * (j + 1) / n))]
        c.bone(p[0], p[1], 1.9, 1.9, 'cloth', .8, 6)
        c.bone(p[0] + R @ (1.3, 0, 0), p[1] + R @ (1.3, 0, 0), .95, .95, 'trim', 0, 6)
    for sg in (-1, 1): c.mark(h(10.4, .4, sg * 2.9), R @ np.array([1, 0, sg * .25]), ('eye', sg))
    # 얼음 왕관
    for j in range(8):
        a = 2 * pi * j / 8; f = cos(a); big = (24, 17.5, 15, 10, 11)[min(j, 8 - j)]
        c.ice(h(-1.5 + f * 7, 6.6 - f * .2, sin(a) * 7.4), R @ np.array([f * .06 - .06, 1, sin(a) * .5]), big, 2.9 if j == 0 else 2.1, a)
    for j in range(16):
        a, b = 2 * pi * j / 16, 2 * pi * (j + 1) / 16; c.bone(h(-1.5 + cos(a) * 8.2, 6.2, sin(a) * 8.3), h(-1.5 + cos(b) * 8.2, 6.2, sin(b) * 8.3), 1.5, 1.5, 'ice', 0, 9)
    # 가슴의 이름 조각
    g = C + (14.5, -8.5, 0); c.ice(g, (.05, 1, 0), 5.5, 2.7); c.ice(g, (-.05, -1, 0), 7, 2.7)
    return c

ARM = [-.35, -.1, .55, 1, 1.04, .6, .05, -.3]
def clay(name, i):
    if name == 'walk': return nameless(2 * pi * i / 8)
    if name == 'hit': return nameless(i * .5, ARM[i], .6 * max(ARM[i], 0), glide=.6)
    return nameless(i * .6, (.1, .3, .45, .5, .5)[i], (.2, .6, 1, 1, 1)[i], glide=.3)

def shot(job):
    name, i, view = job
    if name == 'die' and i > 4: return np.zeros((H, W, 4), np.uint8)
    pic = clay(name, i).shoot(view, W, H, FOOT, RAMPS, paint, mid=3, grain=.14, tilt=.2, views=LOOK)
    if name != 'die' or i == 0: return pic
    # 밑단부터 눈송이가 되어 위로 흩어진다
    rng = np.random.default_rng(11); out = np.zeros_like(pic); keep = (0, .1, .42, .74, .93)[i]; k = rng.random((H, W)); lump = np.kron(rng.random((H // 4, W // 4)), np.ones((4, 4)))
    for y, x in np.argwhere(pic[..., 3]):
        gone = keep * 1.25 + (y / H - .55) * .7 - lump[y, x] * .3 - .02
        if k[y, x] > gone: out[y, x] = pic[y, x]; continue
        if k[y, x] * 3.2 > 1.05 - keep * .35 or (i == 4 and k[y, x] > .2): continue
        up = int(rng.random() * (4 + i * 7)); dx = int(rng.normal(0, 1 + i * 1.6)); yy, xx = y - up, x + dx
        if 0 <= yy < H and 0 <= xx < W and not out[yy, xx, 3]: out[yy, xx] = (*(SNOW[3 + (x + y) % 3] if (x * 7 + y) % 5 else ICE[3]), 255)
    return out

if __name__ == '__main__':
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    js = [(n, i, v) for n, k in (('walk', 8), ('hit', 8), ('die', 8)) for v in VIEWS for i in range(k)]
    with Pool() as pool: pics = pool.map(shot, js, 1)
    for name, rows in (('nameless', [pics[i:i + 8] for i in range(0, 96, 8)]), ('nameless-face', [[pics[16][13:47, 31:65]]])):
        im = lay(rows); im.save(out / f'{name}.png') if out else save(im, f'{name}.png')
