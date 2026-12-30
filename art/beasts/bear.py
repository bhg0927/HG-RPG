"""서리 곰과 늙은 외눈 곰 (sculpt.py 로 빚는다)"""
import numpy as np
from math import sin, cos, pi, atan2, acos, hypot
from sculpt import Clay, rot, unit, INK
W, H, FOOT = 82, 72, 65
SNOW = [(74, 88, 142), (112, 134, 188), (156, 180, 220), (196, 214, 240), (228, 240, 252), (252, 254, 255)]
ICE = [(30, 62, 122), (44, 104, 172), (72, 156, 212), (124, 208, 238), (190, 242, 252), (248, 255, 255)]
def ramps(old=False):
    if old: fur, pale = [(38, 38, 62), (62, 64, 92), (90, 96, 124), (120, 128, 154), (152, 160, 182), (188, 196, 212)], [(66, 66, 94), (100, 104, 132), (138, 144, 168), (174, 182, 202), (208, 216, 230)]
    else: fur, pale = [(28, 30, 68), (42, 52, 100), (60, 78, 134), (82, 108, 164), (110, 142, 192), (148, 180, 218)], [(56, 66, 116), (92, 110, 162), (132, 154, 200), (170, 192, 226), (208, 224, 244)]
    return dict(fur=(fur, 1), pale=(pale, .6), snow=(SNOW, 1.1, .1), ice=(ICE, 0), nose=([(16, 12, 30), (30, 28, 52), (62, 66, 100)], 0), claw=([(120, 138, 180), (200, 218, 240), (250, 253, 255)], 0),
                mouth=([(72, 18, 40), (124, 32, 54), (176, 58, 74)], 0), tooth=([(196, 196, 206), (252, 248, 236)], 0))

def paints(old):
    A, B = ((255, 176, 48), (255, 236, 150)) if old else ((86, 214, 248), (226, 252, 255))
    D = (24, 20, 48)
    def go(kind, view):
        what, side = kind; s = 1 if view == 'right' or (view == 'down' and side < 0) else -1  # s: 바깥(코 쪽) 방향
        if view == 'down': s = -s
        if what == 'shut': return [(-s, 0, INK), (0, 1, INK), (s, 1, INK), (2 * s, 0, INK)]
        if what == 'scar': return [(-s, 0, INK), (0, 1, INK), (s, 1, INK), (2 * s, 0, INK)] + [(round(i * .45) * s + d, i, c) for i in range(-4, 5) for d, c in ((0, (238, 140, 136)), (1, (146, 58, 78)))]
        return [(-2 * s, -2, D), (-s, -2, D), (0, -1, D), (s, -1, D), (2 * s, 0, D), (-s, -1, D), (-s, 0, D), (0, 0, B), (s, 0, A), (0, 1, A), (s, 1, D), (-s, 1, D), (0, 2, D)]
    return go

def knee(a, b, l1, l2, way):
    """a 에서 b 로 가는 두 마디 다리의 무릎 자리. way 가 +1 이면 앞으로 굽는다"""
    a, b = np.asarray(a, float), np.asarray(b, float); v = b - a; d = min(max(np.linalg.norm(v), 1), l1 + l2 - .3); u = unit(v)
    q = (l1 * l1 - l2 * l2 + d * d) / (2 * d); s = unit(np.cross((0, 0, 1), u)) * way
    return a + u * q + s * max(l1 * l1 - q * q, 0) ** .5

def bear(hip=(-14, 20), pitch=0, feet=None, neck=0, head=0, jaw=0, eyes='open', old=False, flat=0, arms=None):
    """hip: 엉덩이 자리. pitch: 몸을 일으킨 정도. feet: 앞뒤 발 자리 넷 (x, y, z). head: 고개를 드는 정도"""
    c = Clay(1.24); R = rot(pitch); O = np.array([*hip, 0.]); B = lambda x, y, z=0: O + R @ np.array([x, y, z], float)
    rng = np.random.default_rng(3)
    # 몸통: 엉덩이 · 배 · 가슴 · 어깨 혹
    s = 1 - flat * .16
    c.egg(B(-2, 0), (11.6, 10.8 * s, 10.6), 'fur', 0, R); c.egg(B(9, -1), (14, 9.4 * s, 10.4), 'fur', 6, R)
    c.egg(B(22, 1), (11.5, 11.2 * s, 11), 'fur', 6, R); c.egg(B(20, 9 * s), (9, 6, 7.5), 'fur', 6, R)
    c.egg(B(9, -4), (12, 6.4 * s, 8.4), 'pale', 2, R); c.bone(B(-13, 3), B(-16.5, 2), 3.2, 2.2, 'fur', 2, m=R)
    # 다리
    for i, (x, y, z) in enumerate(feet):
        hind = i < 2; sg = 1 if z > 0 else -1; f = np.array([x, y, z], float)
        if hind: a = B(-1, -3, sg * 6.5); k = knee(a, f + (-1.5, 4, 0), 9.6, 9.2, 1); w = (7.6, 5, 4.1)
        else: a = B(23, -3, sg * 7.5); k = knee(a, f + (-1.5, 4, 0), 9.6, 9, -1); w = (6.8, 5.2, 4.5)
        if arms and not hind: up = arms; k = (a + f) / 2 + (0, 0, sg * 3.); 
        c.bone(a, k, w[0], w[1], 'fur', 2.6, 1 + i); c.bone(k, f + (-1, 4, 0) if not (arms and not hind) else f, w[1], w[2], 'fur', 2.5, 1 + i)
        if arms and not hind:
            u = unit(f - k); fw = np.array([1., 0, 0]) if abs(u[0]) < .9 else np.array([0, -1., 0])
            c.egg(f + u * 1.5, (5.4, 5.8, 5.4), 'fur', 2, part=1 + i)
            for j in (-1, 0, 1): q = f + u * 5 + (2.6, 0, j * 2.9); c.bone(q, q + u * 2.6 + fw * 1.8, 1.25, .5, 'claw', 0, 7)
            c.egg(f + fw * 3.6 + u, (2.4, 3.2, 3.2), 'pale', .5, part=1 + i)
        else:
            c.egg(f + (1.2, 3, 0), (6.6, 3.5, 5), 'fur', 2, part=1 + i)
            for j in (-1, 0, 1):
                c.egg(f + (6, 2.2, j * 2.9), (2.2, 2.1, 1.7), 'fur', .6, part=1 + i); q = f + (7.6, 1.6, j * 3); c.bone(q, q + (1.9, -.5, 0), 1, .5, 'claw', 0, 7)
        # 팔꿈치 · 종아리의 털
        for j in range(4):
            t = .15 + j * .22; q = k + (f - k) * t; c.bone(q + (-2.5, 1, sg * 1.5), q + (-6.2, -2.6, sg * 2.4), 1.9, .3, 'fur', 1.3, 1 + i)
    # 목과 갈기: 끝이 뾰족한 털 뭉치를 겹겹이
    N = B(31, 5 + neck * .5); HR = rot(head); Hd = B(37, 7) + np.array([0, neck, 0.])
    c.bone(B(22, 4), Hd + HR @ (-4, 0, 0), 11.4, 8.4, 'snow', 3, m=R)
    A = unit(Hd - B(18, 4))
    for ring, (t, r0, ln, n) in enumerate(((.98, 8.6, 6.5, 13), (.66, 10.2, 8, 14), (.34, 11.4, 9.5, 15), (.02, 12.2, 9.5, 15))):
        o = B(18, 4) + (Hd - B(18, 4)) * t; u = unit(np.cross((0, 0, 1), A)); v = np.array([0, 0, 1.])
        for j in range(n):
            a = 2 * pi * (j + ring * .5) / n + rng.uniform(-.12, .12); q = u * cos(a) + v * sin(a); l = ln * rng.uniform(.8, 1.2)
            tip = -A * l * .85 + q * 2.6 + np.array([0, -l * (.55 if q[1] < .4 else .12), 0])
            c.bone(o + q * (r0 - 2), o + q * r0 + tip, 3, .25, 'snow', 1.1, 6, R)
    for j in range(11):
        a = pi * (j / 10 - .5); q = R @ np.array([0, -cos(a), sin(a)]); o = B(29, 3); c.bone(o + q * 7, o + q * (17 - 2.5 * abs(sin(a))) + R @ (3.5, 0, 0) + (0, -2.5, 0), 4.2, .3, 'snow', 1.3, 6, R)
    # 등의 눈과 배의 털
    c.egg(B(11, 6.6 * s), (10.5, 4.4, 8), 'snow', 1.2, R)
    for j in range(6):
        x = 14 - j * 3.1
        for sg in (-1, 1): c.bone(B(x, 8.6 * s, sg * 5), B(x - 5, 5.5 * s - (j % 3) * 1.6, sg * 10.2), 2.5, .3, 'snow', 1, 0, R)
    if flat < .5:
        for j in range(8): x = 16 - j * 2.6; c.bone(B(x, -10, 0), B(x - 2.6, -13 - j % 2, (j % 3 - 1) * 3), 2.4, .3, 'pale', 1.2, 0, R)
    # 등의 얼음
    for x, z, h, r, lx, lz in ((3, 0, 15, 3.1, -.5, 0), (10, 2.5, 12, 2.7, -.25, .3), (-4, -1.5, 11, 2.6, -.75, -.15), (7, -4.5, 9, 2.2, -.4, -.7), (-1, 5, 9, 2.2, -.6, .7), (15.5, -1.5, 8.5, 2.1, -.2, -.2), (-9, 1.5, 7, 1.9, -1, .2)):
        c.ice(B(x, 8.6 * s - abs(x - 6) * .14, z), R @ np.array([lx, 1, lz]), h, r, x)
    # 머리
    h = lambda x, y, z=0: Hd + HR @ np.array([x, y, z], float)
    c.egg(h(0, 0), (9.2, 8.4, 9), 'fur', .8, HR, 5); c.egg(h(2, 3.4), (6.5, 4.6, 6.4), 'fur', 3, HR, 5)
    for sg in (-1, 1):
        c.egg(h(-1, -2.5, sg * 5), (6, 5.4, 4.2), 'fur', 2.5, HR, 5)
        c.egg(h(-2.5, 8, sg * 6.6), (2.2, 3.7, 3.4), 'fur', 1, HR, 5); c.egg(h(-1.1, 8, sg * 6.8), (1.6, 2.3, 2.1), 'pale', .3, HR, 5)
        c.egg(h(5.2, 4, sg * 3.6), (2.6, 1.5, 2.6), 'fur', 1.5, HR, 5)
        for j in range(4): c.bone(h(-1 - j, -1 - j * 1.6, sg * 7.5), h(-6 - j * .6, -4.4 - j * 1.8, sg * 10.4), 2.4, .3, 'fur', 1, 5, HR)
        c.mark(h(6.4, 2.2, sg * 5.2), HR @ np.array([.75, .1, sg * .66]), ('scar' if old and sg < 0 else 'shut' if eyes == 'shut' else 'eye', sg))
    c.bone(h(6, -1.2), h(12.6, -1.6), 5, 3.7, 'pale', 2, 5, HR); c.egg(h(9, 1), (5.5, 2.2, 2.6), 'fur', 1.2, HR, 5)
    c.egg(h(15.6, .1), (1.9, 1.8, 2.5), 'nose', 0, HR, 8)
    j = rot(-jaw * .5); J = lambda x, y, z=0: h(3, -3.5) + HR @ (j @ np.array([x, y, z], float))
    c.bone(J(0, -1.2), J(8, -1.4), 3.6, 2.5, 'pale', .5, 4, HR)
    if jaw:
        c.bone(h(5, -4.6), J(7.6, .4), 3, 2.1, 'mouth', 0, 8)
        for sg in (-1, 1): c.bone(h(13, -4, sg * 2.3), h(13, -7.6, sg * 2.3), 1.1, .4, 'tooth', 0, 8); c.bone(J(8.4, .4, sg * 1.7), J(8.4, 3, sg * 1.7), .9, .4, 'tooth', 0, 8)
    return c

def pose(name, i=0, old=False):
    a = 2 * pi * i / 5; Z = 7.5
    F = lambda hx=0, fx=0: [[-15 + hx, 0, Z], [-15 + hx, 0, -Z], [10 + fx, 0, Z + .5], [10 + fx, 0, -Z - .5]]
    if name == 'walk':
        f = F()
        for q, ph in zip(f, (0, pi, pi * .55, pi * 1.55)): q[0] += cos(a + ph) * 4.6; q[1] = max(0, -sin(a + ph)) * 3.4
        return bear((-14, 23.5 + abs(sin(a)) * .9), .02 * sin(a), f, neck=sin(2 * a) * .7 - 1, head=-.08 + .04 * sin(a), old=old)
    if name == 'run':
        f = F()
        for q, ph in zip(f, (.35, 0, pi + .5, pi)): q[0] += cos(a + ph) * 9.5; q[1] = max(0, -sin(a + ph)) * 6
        return bear((-14 + sin(a) * 1.2, 24 + sin(a) * 1.6), -.1 * cos(a), f, neck=-4, head=-.12, jaw=.8, old=old)
    if name == 'hit':
        f = F()
        if i < 3:
            p, h = ((.5, 21), (1.08, 16.5), (1.16, 17.5))[i]
            f[2:] = [[(20, 19, 14)[i], (27, 50, 54)[i], z * (1.2, 1.75, 1.95)[i]] for z in (Z, -Z)]
            for q in f[:2]: q[0] += (0, 4, 5)[i]
            return bear(((-13, -11, -10)[i], h), p, f, neck=(-2, -4, -4)[i], head=(-.05, .1, .16)[i], jaw=(.5, 1.3, 1.5)[i], arms=1, old=old)
        for q in f[2:]: q[0] += 7; q[2] *= 1.25
        k = i == 3; return bear((-13, 24 if k else 23.5), -.2 if k else -.12, f, neck=-4 if k else -3, head=-.16, jaw=1.3 if k else .8, old=old)
    s = (0, .25, .55, .9, 1)[i]; f = F(-2 * s, 5 * s)
    for q in f: q[2] *= 1 + .2 * s
    return bear((-14 - 3 * s, 23.5 - 13 * s), -.06 * sin(pi * s), f, neck=-1 - 7 * s, head=-.08 - .16 * s, jaw=.5 if i == 1 else 0, eyes='shut' if i > 1 else 'open', old=old, flat=s)

def shot(job):
    name, i, view, old = job
    return pose(name, i, old).shoot(view, W, H, FOOT, ramps(old), paints(old), mid=8)
