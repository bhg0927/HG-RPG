"""골렘 「무쇠심장」과 바위 거인 셋 (sculpt.py 로 빚는다)"""
import numpy as np
from math import sin, cos, pi
from sculpt import Clay, rot, unit, noise
KINDS = 'golem', 'giant', 'crystalgiant', 'lavagiant'
SIZE = dict(golem=(72, 72, 66, 1), giant=(136, 136, 130, 1.86), crystalgiant=(136, 136, 130, 1.86), lavagiant=(136, 136, 130, 1.86))  # 칸 · 바닥 줄 · 배율
FIRE, COLD = [(196, 56, 24), (242, 112, 30), (255, 176, 58), (255, 232, 140), (255, 252, 226)], [(52, 74, 196), (70, 132, 240), (110, 200, 255), (190, 240, 255), (250, 255, 255)]
def ramps(kind):
    rock = dict(golem=[(34, 30, 50), (56, 52, 74), (84, 80, 102), (116, 112, 132), (152, 150, 166), (194, 194, 204)],
                giant=[(40, 32, 40), (68, 56, 58), (98, 84, 78), (130, 114, 100), (164, 148, 126), (200, 186, 158)],
                crystalgiant=[(30, 24, 62), (48, 42, 92), (72, 66, 126), (100, 96, 160), (134, 134, 194), (178, 182, 226)],
                lavagiant=[(24, 14, 26), (44, 26, 38), (68, 42, 52), (96, 62, 68), (128, 88, 90), (168, 124, 118)])[kind]
    glow = COLD if kind == 'crystalgiant' else FIRE
    return dict(rock=(rock, .7), dark=([(16, 10, 26), (28, 20, 40), (42, 32, 54)], 0, .1), crack=([rock[0], rock[0], rock[1]], 0, .1), glow=(glow, .3, -.2), vein=(glow[:4], .5, -.02), core=(glow, .2, -.04),
                iron=([(46, 26, 36), (80, 42, 44), (120, 66, 54), (162, 100, 72), (208, 152, 112)], .8, .13), stud=([(90, 70, 66), (214, 186, 146)], 0),
                moss=([(24, 52, 44), (38, 84, 50), (62, 122, 54), (98, 160, 62), (148, 198, 84)], 1, -.02), leaf=([(20, 58, 48), (30, 92, 54), (58, 134, 60), (104, 176, 72), (164, 212, 98)], 1.4), bark=([(48, 30, 34), (88, 56, 46), (130, 88, 62)], .8),
                petal=([(214, 96, 122), (255, 176, 176), (255, 236, 220)], 0), pollen=([(214, 150, 40), (255, 222, 104)], 0),
                ice=([(58, 60, 170), (88, 104, 214), (126, 158, 242), (176, 212, 255), (226, 244, 255), (255, 255, 255)], 0), ash=([(14, 8, 18), (30, 20, 34), (54, 38, 56), (92, 70, 92), (150, 124, 140)], 0))

def cover(kind):
    def go(mat, q, n, i):
        if mat != 'rock': return []
        out = []; z = 1.55 if kind != 'golem' else 1  # 큰 몸에는 무늬도 촘촘히
        a, b = noise(q * .15 * z + i * 5.1), noise(q * .1 * z + i * 2.3 + 40); wide = dict(golem=.026, giant=.026, crystalgiant=.026, lavagiant=.046)[kind]
        crack = (np.abs(a - .5) < wide) & (b > (.42 if kind == 'lavagiant' else .56)); out.append(('vein' if kind in ('lavagiant', 'crystalgiant') else 'crack', crack))
        if kind == 'giant': out.append(('moss', n[:, 1] + (noise(q * .32 + i) - .5) * 1.1 + (noise(q * .9 + i) - .5) * .5 > .42))
        if kind == 'golem': out.append(('moss', n[:, 1] + (noise(q * .3 + i * 3) - .5) * 1.6 > 1.2))
        return out
    return go

def golem(kind, drop=0, pitch=0, roll=0, hands=None, feet=None, nod=0, dim=0, spill=0, sway=0, fwd=0):
    """drop: 몸이 주저앉은 만큼. hands · feet: 오른쪽(+z), 왼쪽 자리. nod: 고개를 숙인 각. spill: 무너져 흩어진 정도. dim: 눈이 꺼진 정도"""
    c = Clay(1.04); R = rot(pitch, 0, roll); hip = np.array([-1 + fwd, 14 - drop * .75, sway]); B = lambda x, y, z=0: hip + R @ np.array([x, y - drop * .1, z], float)
    s = KINDS.index(kind) * 31; ROCK = 'rock'
    # 다리와 발
    for i, (x, y, z) in enumerate(feet):
        sg = 1 if i == 0 else -1; f = np.array([x, y, z], float); P = 1 + i
        c.rock((f + B(0, 0, sg * 6)) / 2 + (1.5, 1.4, sg * .8), (6.2, 6.2, 5.8), ROCK, s + 3 + i, part=P)
        c.rock(f + (1.6, 3.6, 0), (8, 4.8, 6.6), ROCK, s + 5 + i, part=P)
        for j in (-1, 0, 1): c.rock(f + (8.2, 2, j * 3.7), (2.6, 2.4, 2.1), ROCK, s + 7 + j, part=P)
    # 몸통: 골반 · 배 · 가슴 · 등
    c.rock(B(0, 1), (8.4, 6.6, 9.6), ROCK, s + 11, m=R, part=3); c.rock(B(.6, 8), (8.8, 7, 9.4), ROCK, s + 12, m=R, part=3)
    c.rock(B(-.5, 17), (11.4, 10, 14.4), ROCK, s + 13, 1.2, m=R, part=4); c.rock(B(-5.6, 20.5), (8.6, 8.8, 11.4), ROCK, s + 14, 1.2, m=R, part=4)
    for sg in (-1, 1): c.rock(B(6.6, 19.5, sg * 7.2), (5.2, 5.6, 6.2), ROCK, s + 16 + sg, m=R, part=4)
    # 심장석
    h = B(11.2, 14.2); A = R @ np.array([1., .06, 0]); c.rock(B(8.6, 14), (3.6, 7, 6.8), 'dark', s + 19, m=R, part=9)
    u, v = R @ np.array([0, 1., 0]), np.array([0, 0, 1.])
    c.add(lambda p: (np.abs((p - h) @ u) * .72 + np.abs((p - h) @ v) * .78 + np.abs((p - h) @ A) * .9 - 3.7) * .7, 'core', 0, 10, h, R)
    for j in range(6):  # 심장을 문 돌 · 쇠
        a = j * pi / 3 + pi / 6; q = u * sin(a) * 6.8 + v * cos(a) * 6.5; c.rock(B(9.6, 14.2) + q, (2.7, 2.5, 2.7), 'iron' if kind == 'golem' else ROCK, s + 70 + j, m=R, part=4)
    # 머리
    H = B(8.6, 26.4 - 1.2 * nod); M = R @ rot(-nod * .42); h2 = lambda x, y, z=0: H + M @ np.array([x, y, z], float)
    c.rock(h2(-.6, 1), (7, 6.2, 7.4), ROCK, s + 21, m=M, part=5); c.rock(h2(4.3, -.3), (3, 2.4, 6), 'dark', s + 22, m=M, part=5)
    c.rock(h2(4.4, 3.7), (3.9, 2.4, 7.2), ROCK, s + 23, m=M, part=5); c.rock(h2(3.8, -4.8), (4.4, 2.9, 6.1), ROCK, s + 24, m=M, part=6)
    for sg in (-1, 1):
        if dim < 1: c.egg(h2(6.4, .2, sg * 3), (1.5, 1.15 * (1 - dim * .5), 1.75), 'glow', 0, M @ rot(0, 0, sg * .3), 10)
        c.rock(h2(5.9, -2, sg * 4.8), (1.8, 2.8, 1.6), ROCK, s + 26, m=M, part=6)
        c.rock(h2(7.2, -2.9, sg * 2), (1, 1.5, 1), 'stud' if kind == 'golem' else ROCK, s + 28, m=M, part=6)
    c.rock(h2(6.6, -1.4, 0), (1.6, 2, 1.5), ROCK, s + 29, m=M, part=6)
    # 팔: 어깨 · 위팔 · 아래팔 · 주먹
    for i, hand in enumerate(hands):
        sg = 1 if i == 0 else -1; P = 7 + i; a = B(-1, 22.5 - spill * 5, sg * 16.4); f = np.asarray(hand, float); d = f - a; L = np.linalg.norm(d) + 1e-6
        el = a + d * .48 + np.array([-2.4, .5, sg * max(0, 27 - L) * .34]); w = unit(f - el); x = unit(np.cross(w, (0, 0, 1.))) if abs(w[2]) < .95 else np.array([1., 0, 0]); Q = np.stack([x, -w, np.cross(x, -w)], 1)
        c.rock(a, (8.4, 7.8, 8), ROCK, s + 31 + i, m=R, part=P); c.rock(a + (el - a) * .72, (5.2, 5.6, 5.2), ROCK, s + 33 + i, part=P)
        c.rock(el + (f - el) * .42, (6.8, 7.4, 6.8), ROCK, s + 35 + i, m=Q, part=P); c.rock(f, (7.6, 6.6, 7.4), ROCK, s + 37 + i, m=Q, part=P)
        for j in range(4): c.rock(f + Q @ np.array([(5.2 if j < 3 else 1), -3.2 + (0 if j < 3 else 1), (j - 1) * 4 if j < 3 else -sg * 6.4]), (2.8, 3.2, 2.2), ROCK, s + 41 + j, m=Q, part=P)
        mid = el + (f - el) * .5
        if kind == 'golem':
            c.egg(mid, (8, 1.9, 8), 'iron', 0, Q, P)
            for j in range(8): b = j * pi / 4; c.egg(mid + Q @ np.array([cos(b) * 7.9, 0, sin(b) * 7.9]), (.95, .95, .95), 'stud', 0, part=P)
            c.rock(a + R @ np.array([.4, 3.2, sg * 1.6]), (7.6, 5.4, 7.2), 'iron', s + 45, m=R @ rot(0, 0, sg * .42), part=P)
            for x0, z0 in ((5.4, -1), (5.2, 4), (-4, 2)): c.egg(a + R @ np.array([x0, 6.2, sg * z0]), (1, 1, 1), 'stud', 0, part=P)
        elif kind == 'giant':
            for j in range(4):  # 늘어진 덩굴
                b = j * 1.7 + i; t = mid + np.array([cos(b) * 5.8, 1.5, sin(b) * 5.8]); c.bone(t, t + (cos(b), -5.5 - j % 2 * 2.5, sin(b)), 1.1, .5, 'moss', 0, P)
        elif kind == 'crystalgiant':
            for j, (x0, z0, ln, r) in enumerate(((0, 1.5, 15, 3), (-4, 3.6, 10.5, 2.3), (3.6, 4.4, 9.5, 2.1), (-1.5, -3.2, 9, 2), (.6, 6.4, 8, 1.8))):
                c.ice(a + R @ np.array([x0, 4, sg * z0]), R @ np.array([x0 * .07 - .12, 1, sg * (z0 - .6) * .11]), ln, r, j)
            for j in range(3): c.ice(mid + Q @ np.array([-2 + j * 1.6, 2 - j * 3, sg * 4]), Q @ np.array([-.5 + j * .3, .5, sg]), 7.6 - j, 1.8, j)
        else:
            for j, (x0, z0, ln) in enumerate(((-1, 2, 9), (-5, 4, 7), (3.4, 4, 7))): p = a + R @ np.array([x0, 5, sg * z0]); c.bone(p, p + R @ np.array([-2.5, ln, sg * 3.4]), 2.5, .3, 'ash', 0, P)
    # 거인마다 등과 머리에 진 것
    if kind == 'giant':
        t = B(-6, 28.5, 7.5); w = R @ np.array([-.1, 1, .12]); c.bone(t, t + w * 8, 1.7, 1.15, 'bark', .6, 11); c.bone(t + w * 5, t + w * 8 + (0, 1, 4), 1, .7, 'bark', .5, 11)
        for x, y, z, r in ((0, 11, 0, 5), (-2, 9, 4.6, 3.9), (1.5, 9.4, -4.4, 3.8), (3, 12.4, 2, 3.4), (-1, 14.6, .5, 3.4)): c.egg(t + R @ np.array([x, y, z]), (r, r * .8, r), 'leaf', 1.2, part=11)
        for j, (x, z, y) in enumerate(((-1, -7, 28.6), (2.6, -10.6, 27), (-4.5, -11, 28.4))): p = B(x, y, z); q = p + R @ np.array([.3, 4.4 - j, -.5]); c.bone(p, q, .55, .5, 'moss', 0, 11); c.egg(q, (1.7, 1.1, 1.7), 'petal', 0, part=11); c.egg(q + (.5, .9, 0), (.8, .7, .8), 'pollen', 0, part=11)
        for j in range(5): p = h2(-3 + j * 1.5, 6, (j % 3 - 1) * 3.4); c.bone(p, p + (-.4, 2.6 + j % 2, (j % 3 - 1) * .8), .95, .2, 'moss', 0, 5)
    elif kind == 'crystalgiant':
        for j, (x, z, ln, r) in enumerate(((-1, 0, 9.5, 2.2), (-2.4, 4, 7, 1.7), (-2.4, -4, 7, 1.7))): c.ice(h2(x, 5, z), M @ np.array([-.24, 1, z * .09]), ln, r, j)
        for j, (y, z, ln, r) in enumerate(((27, 0, 14, 3), (24, 6, 11, 2.5), (24, -6, 11, 2.5), (18, 3, 9, 2.2), (17, -5, 8, 2))): c.ice(B(-9, y, z), R @ np.array([-.8, .85, z * .07]), ln, r, j)
    elif kind == 'lavagiant':
        for sg in (-1, 1): c.bone(h2(-.6, 4, sg * 5.6), h2(-1.4, 8, sg * 9), 2.5, 1.7, 'ash', 0, 5); c.bone(h2(-1.4, 8, sg * 9), h2(1.4, 13.4, sg * 9.8), 1.7, .3, 'ash', .4, 5)
        for j in range(7): a = j * 2 * pi / 7; c.rock(B(-7.5 + cos(a) * 4.4, 28.5 + j % 2, sin(a) * 5.8), (2.8, 4.2, 2.8), ROCK, s + 50 + j, m=R, part=11)  # 등의 분화구
        c.egg(B(-7.5, 28.6), (4.2, 3, 5.4), 'glow', 0, R, 10)
        for z in (-3, 3.4): c.bone(B(-11.8, 28, z), B(-14.2, 17, z * 1.5), 1.5, .8, 'glow', .4, 10)
    else:
        for j, (y, z, r) in enumerate(((26.5, 2, 4), (23, -7, 3.6), (19, 6, 3.4))): c.rock(B(-10.5, y, z), (r, r, r), ROCK, s + 60 + j, m=R, part=4)
    return c

def pose(kind, name, i):
    Z = 23.5; HX, HY = 5, 8.5; H = lambda a=(0, 0, 0), b=(0, 0, 0): [(HX + a[0], HY + a[1], Z + a[2]), (HX + b[0], HY + b[1], -Z - b[2])]; F = lambda a=(0, 0), b=(0, 0), w=0: [(a[0], a[1], 8.6 + w), (b[0], b[1], -8.6 - w)]
    if name == 'walk':
        if i == 0: return golem(kind, 0, -.1, 0, H(), F())
        a = 2 * pi * (i - 1) / 6; s, k = sin(a), cos(a); up = lambda v: max(0, v) * 3.4
        return golem(kind, abs(s) * -.8 + .6, -.12 - .03 * abs(s), .05 * k, H((-s * 7, up(-k) * .7, 0), (s * 7, up(k) * .7, 0)), F((s * 6, up(k)), (-s * 6, up(-k))), nod=.1 * abs(k), sway=-k * 1.1)
    if name == 'hit':
        return (lambda: golem(kind, 0, -.1, 0, H(), F()),
                lambda: golem(kind, 5, -.22, 0, H((3, 3.5, -3), (3, 3.5, -3)), F(w=1.5), nod=.4),
                lambda: golem(kind, 1.5, .1, 0, [(4, 39, 21), (4, 39, -21)], F(w=1.5), nod=-.25),
                lambda: golem(kind, -1, .18, 0, [(2, 51, 11), (2, 51, -11)], F(w=1.5), nod=-.4),
                lambda: golem(kind, 9, -.34, 0, [(24, 6, 13.5), (24, 6, -13.5)], F((-8, 0), (-8, 0), 3), nod=.1, fwd=-5),
                lambda: golem(kind, 10, -.3, 0, [(22, 6, 16.5), (22, 6, -16.5)], F((-8, 0), (-8, 0), 3), nod=.5, dim=.6, fwd=-5),
                lambda: golem(kind, 4, -.18, 0, H((8, 0, -2), (8, 0, -2)), F((-3, 0), (-3, 0), 1.5), nod=.2, fwd=-2))[i]()
    return (lambda: golem(kind, 0, -.1, 0, H(), F()),
            lambda: golem(kind, 3, .06, .12, H((-2, 3, 2), (2, -1, 1)), F(w=1), nod=-.3),
            lambda: golem(kind, 10, -.1, -.05, H((5, -2.5, -1), (6, -2.5, -1)), F((-4, 0), (3, 0), 3), nod=.5, dim=.5),
            lambda: golem(kind, 12, -.2, .05, H((8, -2.5, 0), (8, -2.5, -1)), F((-5, 0), (-3, 0), 4), nod=.9, dim=.8),
            lambda: golem(kind, 16, -.32, .14, H((9, -3, -3), (10, -3, -2)), F((-5, 0), (-1, 0), 5), nod=1.2, dim=1, spill=.8),
            lambda: golem(kind, 19, -.42, .2, H((11, -3.5, -3), (9, -3.5, -2)), F((-5, 0), (2, 0), 6), nod=1.5, dim=1, spill=1.6))[i]()

def shot(job):
    name, i, view, kind = job; w, h, foot, z = SIZE[kind]
    return pose(kind, name, i).shoot(view, w, h, foot, ramps(kind), lambda k, v: [], mid=2, grain=.13, tilt=.2, zoom=z, cover=cover(kind))
