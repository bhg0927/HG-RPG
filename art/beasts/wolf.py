"""거대 늑대와 달빛 늑대 (sculpt.py 로 빚는다)"""
import numpy as np
from math import sin, cos, pi
from sculpt import Clay, rot, unit, INK
SIZE = dict(bigwolf=(92, 92, 82, 1), moonwolf=(132, 132, 121, 1.42))  # 칸 · 바닥 줄 · 배율
BONE = [(84, 80, 104), (138, 136, 156), (190, 190, 200), (228, 230, 232), (252, 252, 248)]
def ramps(moon):
    if moon: fur, pale, bone = [(40, 50, 108), (62, 80, 146), (90, 116, 180), (124, 154, 208), (162, 192, 232), (208, 228, 250)], [(104, 124, 180), (150, 174, 216), (196, 214, 240), (232, 242, 254), (255, 255, 255)], [(96, 120, 190), (140, 178, 232), (190, 222, 250), (230, 246, 255), (255, 255, 255)]
    else: fur, pale, bone = [(20, 20, 42), (34, 36, 64), (52, 56, 90), (74, 80, 118), (102, 110, 148), (140, 150, 184)], [(66, 68, 100), (106, 112, 146), (150, 158, 186), (194, 202, 220), (230, 236, 244)], BONE
    return dict(fur=(fur, 1), pale=(pale, .9, .03), bone=(bone, 0), nose=([(12, 8, 20), (30, 28, 46), (74, 78, 104)], 0), claw=([(120, 116, 136), (214, 214, 220)], 0),
                mouth=([(84, 16, 34), (142, 30, 48), (196, 64, 76)], 0), tooth=([(206, 204, 210), (255, 252, 240)], 0))

def paints(moon):
    A, B, C = ((70, 220, 250), (232, 255, 255), (30, 110, 170)) if moon else ((255, 74, 48), (255, 214, 120), (150, 24, 36))
    D, G = (18, 14, 32), (255, 240, 164)
    def go(kind, view):
        what, side = kind; out = (-1 if side > 0 else 1) if view == 'down' else (-1 if view == 'right' else 1)  # 귀 쪽
        if what == 'moon':  # 이마의 초승달
            if view == 'down': return [(x, y, G) for x, y in ((0, -4), (1, -4), (-1, -3), (0, -3), (-2, -2), (-1, -2), (-2, -1), (-1, -1), (-2, 0), (-1, 0), (0, 1), (-1, 1), (1, 2), (0, 2), (2, 1), (2, 2), (3, 1))]
            return []
        if what == 'mark':  # 옆이마의 달빛
            return [(x * out, y, G) for x, y in ((0, -2), (1, -1), (1, 0), (1, 1), (0, 2), (2, 0))] if view in ('left', 'right') else []
        if what == 'shut': return [(-out, 0, INK), (0, 1, INK), (out, 1, INK), (2 * out, 0, INK)]
        eye = [(out * 2, -2, D), (out, -2, D), (out * 3, -2, D), (0, -1, D), (out, -1, D), (-out, 0, D), (out * 2, -1, D), (-out, 1, D), (0, 0, A), (out, 0, B), (out * 2, 0, C), (0, 1, C), (out, 1, D)]
        if moon: eye += [(out, 1, A), (0, 2, D), (out, 2, D), (out * 2, 1, D)]
        if what == 'scar': eye += [(out + (i > 2), i, c) for i, c in ((-6, (226, 118, 118)), (-5, (226, 118, 118)), (-4, (188, 78, 90)), (-3, (226, 118, 118)), (2, (226, 118, 118)), (3, (188, 78, 90)), (4, (226, 118, 118)))]
        return eye
    return go

def wolf(hip=(-13, 25), pitch=0, feet=None, neck=0, reach=0, head=0, jaw=0, tail=0, wag=0, eyes='open', back=0, flat=0, moon=False, front=False):
    """neck · reach: 고개를 올린 만큼 · 앞으로 내민 만큼. head: 고개를 든 각. tail: 꼬리를 든 정도. back: 귀를 젖힌 정도"""
    if front: tail = min(tail - .5, -.9); head = min(head, .26)  # 정면: 꼬리가 머리 위로 솟거나 턱만 보이지 않게
    c = Clay(1.12); R = rot(pitch); O = np.array([*hip, 0.]); B = lambda x, y, z=0: O + R @ np.array([x, y, z], float); rng = np.random.default_rng(4); s = 1 - .22 * flat
    c.egg(B(-1, -.5), (8.6, 8.8 * s, 7.8), 'fur', 0, R); c.egg(B(8, 1), (11, 6.6, 6.2), 'fur', 5, R)
    c.egg(B(20.5, -.6), (10.5, 10.4 * s, 9.4), 'fur', 6, R); c.egg(B(22, 5.5), (8.5, 6, 6.2), 'fur', 4, R); c.egg(B(15, -5.5 * s), (10, 4.6, 5.4), 'pale', 1.5, R)
    # 다리: 뒷다리는 무릎과 뒷발목이 엇갈려 굽는다
    for i, (x, y, z) in enumerate(feet):
        hind = i < 2; sg = 1 if z > 0 else -1; f = np.array([x, y, z], float); P = 1 + i
        if hind:
            a = B(-.5, -2.5, sg * 5.4); hock = f + (-4.2 + flat * 2, 7.6 - 5 * flat, 0); kn = (a + hock) / 2 + (5.4, 1.2, sg * .6)
            c.bone(a, kn, 6.6, 4, 'fur', 2.5, P); c.bone(kn, hock, 3.7, 2.3, 'fur', 1.8, P); c.bone(hock, f + (-.6, 1.8, 0), 2.3, 2.2, 'pale', 1, P)
            for j in range(3): q = hock + (kn - hock) * (.15 + .3 * j); c.bone(q + (-1, 0, sg), q + (-5, -2.4, sg * 1.6), 1.8, .2, 'fur', 1, P)
        else:
            a = B(22.5, -3, sg * 6.8); el = (a + f) / 2 + (-2.6, 1.4 - flat * 2, sg * .5)
            c.bone(a, el, 5.4, 3.5, 'fur', 2.6, P); c.bone(el, f + (-.4, 2, 0), 3.2, 2.3, 'fur', 1.6, P); c.bone(f + (-.6, 5.4 - 3 * flat, 0), f + (-.2, 2, 0), 2.7, 2.5, 'pale', .6, P)
            for j in range(3): q = a + (el - a) * (.4 + .3 * j); c.bone(q + (-1.6, 0, sg), q + (-5.4, -3, sg * 1.8), 2, .2, 'fur', 1, P)
        c.egg(f + (1.4, 1.9, 0), (4, 2.2, 3), 'pale', 1, part=P)
        for j in (-1, 0, 1): q = f + (4.2, 1.3, j * 1.7); c.egg(q, (1.7, 1.5, 1.1), 'pale', .3, part=P); c.bone(q + (1.2, -.2, 0), q + (2.6, -.8, 0), .7, .3, 'claw', 0, 7)
    # 목과 갈기
    Hd = B(35 + reach, 13.5) + np.array([0, neck, 0.]); HR = rot(head); base = B(22, 3)
    c.bone(base, Hd + HR @ (-3.4, -1, 0), 9.6, 6.6, 'fur', 4, m=R); A = unit(Hd - base)
    for ring, (t, r0, ln, n) in enumerate(((.92, 6.4, 6, 12), (.6, 8, 7.4, 13), (.28, 9.2, 8.6, 14), (-.06, 9.2, 8.6, 14))):
        o = base + (Hd - base) * t; u = unit(np.cross((0, 0, 1), A)); v = np.array([0, 0, 1.])
        for j in range(n):
            a = 2 * pi * (j + ring * .5) / n + rng.uniform(-.12, .12); q = u * cos(a) + v * sin(a) * 1.3; l = ln * rng.uniform(.8, 1.2); low = cos(a) if u[1] < 0 else -cos(a)
            c.bone(o + q * (r0 - 2), o + q * r0 - A * l * .9 + q * 2.4 + (0, -l * (.5 if low > -.2 else -.12), 0), 2.8, .2, 'pale' if low > .15 else 'fur', 1, 6, R)
    for j in range(9):  # 가슴 털
        a = pi * (j / 8 - .5); q = R @ np.array([.2, -cos(a), sin(a)]); o = B(28, 1); c.bone(o + q * 5, o + q * (13 - 3 * abs(sin(a))) + (0, -1.5, 0), 3.4, .2, 'pale', 1.1, 6, R)
    # 등줄기에 곤두선 털과 뼈 가시
    for j in range(8):
        x = 25 - j * 3.7; y = (10.6 if j < 3 else 9 - (j - 3) * .55) * (1 - .1 * flat)
        for sg in (-1, 1): c.bone(B(x, y - 2, sg * 2.2), B(x - 5, y + 2.6, sg * 3.6), 2.3, .2, 'fur', 1, 0, R)
        if j % 2 or front: continue  # 정면에서는 이마의 외뿔처럼 보여서 뺀다
        x -= 5; y -= .6; zz = 1.6 if j % 4 else -1.6; h = (9, 0, 10, 0, 8.5, 0, 6, 0)[j]; c.bone(B(x, y - 1, zz), B(x - h * .32, y + h * .62, zz * 1.8), 1.9, 1.35, 'bone', 0, 9); c.bone(B(x - h * .32, y + h * .62, zz * 1.8), B(x - h * .8, y + h, zz * 2.4), 1.35, .2, 'bone', .4, 9)
    for j in range(4):
        for sg in (-1, 1): x = 13 - j * 4; c.bone(B(x, 3, sg * 6), B(x - 5.4, .4 - j % 2 * 1.5, sg * 7.6), 2.4, .2, 'fur', 1.1, 0, R)
    # 꼬리: 굵은 털 뭉치
    P = [B(-7, 3), B(-15, 4 + tail * 4, wag * 3), B(-24, -5 + tail * 13, wag * 9)]
    n = 10
    for i in range(n):
        t = i / (n - 1); q = (1 - t) ** 2 * P[0] + 2 * t * (1 - t) * P[1] + t * t * P[2]; g = unit(2 * (1 - t) * (P[1] - P[0]) + 2 * t * (P[2] - P[1])); r = (2.4, 2.9, 3.5, 4, 4.3, 4.4, 4.2, 3.6, 2.8, 1.6)[i]
        q[1] = max(q[1], r * .8); mt = 'pale' if i > 6 else 'fur'; c.egg(q, (r, r, r), mt, 1.8, part=8); u = unit(np.cross(g, (.2, .1, 1))); w = np.cross(g, u)
        if i > 1:
            for j in range(5): a = 2 * pi * (j + i * .5) / 5; d = u * cos(a) + w * sin(a); c.bone(q + d * r * .5, q + d * (r + .8) + g * 4.6, r * .5, .2, 'pale' if i > 5 else 'fur', .9, 8)
    # 머리
    h = lambda x, y, z=0: Hd + HR @ np.array([x, y, z], float)
    c.egg(h(0, 0), (7.2, 6, 7.2), 'fur', 1, HR, 5); c.egg(h(3, 2.6), (4.6, 2.8, 4.6), 'fur', 2, HR, 5)
    c.bone(h(4, -.6), h(13, -2), 3.9, 2.4, 'fur', 2, 5, HR); c.bone(h(4.5, -2.6), h(12.6, -3.2), 3.3, 2.1, 'pale', .5, 5, HR)
    c.egg(h(15, -1.2), (1.6, 1.5, 1.9), 'nose', 0, HR, 8)
    for sg in (-1, 1):
        c.egg(h(1, -2.6, sg * 3.6), (4.6, 3.6, 3.4), 'pale', 1.2, HR, 5)
        for j in range(4): c.bone(h(-.6 - j * .9, -.6 - j * 1.4, sg * 5), h(-5.4 - j * .5, -3 - j * 1.9, sg * (8.8 - j * .6)), 2, .2, 'pale' if j else 'fur', .8, 5, HR)
        a = h(-2, 3.6, sg * 4.6); tip = h(-3.4 - back * 6.5, 14 - back * 6, sg * (7.6 + back * 1.5)); m = a + (tip - a) * .5
        c.bone(a, m, 3.3, 2.3, 'fur', .9, 5, HR); c.bone(m, tip, 2, .3, 'fur', .3, 5, HR); c.bone(a + HR @ (1.5, 1.4, 0), m + HR @ (1.05, 1, 0), 1.5, .8, 'pale', 0, 5, HR)
        c.egg(h(5, 2.4, sg * 3), (2.8, 1.2, 1.8), 'fur', .8, HR, 5)
        c.mark(h(6, .9, sg * 4.2), HR @ np.array([.72, .15, sg * .68]), ('shut' if eyes == 'shut' else 'scar' if sg > 0 and not moon else 'eye', sg))
        if moon: c.mark(h(1.6, 4, sg * 3.9), HR @ np.array([.1, .5, sg * .85]), ('mark', sg))
    if moon: c.mark(h(5, 4.6, 0), HR @ np.array([.8, .6, 0]), ('moon', 1))
    jr = rot(-jaw * .52); J = lambda x, y, z=0: h(3, -4) + HR @ (jr @ np.array([x, y, z], float))
    c.bone(J(0, -.6), J(8.6, -.9), 2.5, 1.5, 'pale', .4, 4, HR)
    if jaw:
        c.bone(h(5, -4.2), J(8, .5), 2, 1.2, 'mouth', 0, 8)
        for sg in (-1, 1):
            c.bone(h(12.4, -4, sg * 1.6), h(12.2, -7.4, sg * 1.6), .95, .3, 'tooth', 0, 8); c.bone(J(8.4, .2, sg * 1.2), J(8.6, 2.8, sg * 1.2), .8, .3, 'tooth', 0, 8)
            for k in range(3): c.bone(h(10 - k * 1.9, -4.4, sg * 1.9), h(9.8 - k * 1.9, -5.8, sg * 1.9), .7, .3, 'tooth', 0, 8)
    return c

def pose(name, i, moon, front):
    a = 2 * pi * i / 5; Z = 6; K = dict(moon=moon, front=front)
    F = lambda hx=0, fx=0, w=1: [[-15 + hx, 0, Z * w], [-15 + hx, 0, -Z * w], [9 + fx, 0, (Z + .6) * w], [9 + fx, 0, -(Z + .6) * w]]
    if name == 'walk':
        f = F()
        for q, ph in zip(f, (0, pi, pi * .5, pi * 1.5)): q[0] += cos(a + ph) * 5.2; q[1] = max(0, -sin(a + ph)) * 3.6
        return wolf((-13, 25 + abs(sin(a)) * .8), .02 * sin(a), f, neck=-2 + sin(2 * a) * .6, head=-.1, tail=.1 + .1 * sin(a), wag=.35 * sin(a), **K)
    if name == 'run':
        f = F(); air = max(0, sin(a + .3)) * 3.4
        for q, ph in zip(f, (.5, 0, pi + .5, pi)): q[0] += cos(a + ph) * 13; q[1] = max(0, -sin(a + ph)) * 7.5 + air * .6
        return wolf((-13 + cos(a) * 1.5, 23.5 + air), -.13 * cos(a), f, neck=-6, reach=2, head=-.02 + .08 * cos(a), jaw=.35, tail=.85 + .2 * sin(a), back=.8, **K)
    if name == 'hit':
        l = (.7, 1, 0, 0, .3)[i]; o = (0, 0, 1, .8, 0)[i]; f = F(-1 * l - 2 * o, 4 * l + 5 * o)
        if i == 2: f[2][1] = 5; f[3][1] = 7; f[3][0] += 3
        return wolf((-13 - 3 * l + 5 * o, 25 - 3 * l), -.2 * l + (.14 if i == 2 else -.08 if i == 3 else 0), f, neck=-5 * l - 2 * o, reach=-2 * l + 3 * o, head=-.1 + .14 * (i == 2) - .22 * (i == 3), jaw=(.4, 1.2, 1.5, .35, 0)[i], tail=.3 + .5 * o, back=.9 if l + o > .5 else .2, **K)
    if name == 'howl':
        u = (.1, .6, 1, 1.06, 1)[i]; return wolf((-13, 25 - 2 * u), .1 * u, F(), neck=3.5 * u, reach=-5.5 * u, head=1.02 * u, jaw=(0, .2, .9, 1.05, .8)[i], tail=.1 - .3 * u, back=.75 * u, eyes='shut' if i else 'open', **K)
    s = (0, .3, .7, 1, 1)[i]; f = F(-3 * s, 7 * s, 1 + .35 * s)
    return wolf((-13 - 2 * s, 25 - 16.5 * s), -.05 * sin(pi * s), f, neck=-2 - 8.5 * s, reach=1.5 * s, head=-.1 - .06 * s, jaw=.6 if i == 1 else 0, tail=.1 - .25 * s, back=.8 * s, eyes='shut' if i > 1 else 'open', flat=s, **K)

def shot(job):
    name, i, view, kind = job; w, h, foot, z = SIZE[kind]; moon = kind == 'moonwolf'
    return pose(name, i, moon, view == 'down').shoot(view, w, h, foot, ramps(moon), paints(moon), mid=5 * z, grain=.15, tilt=.22, zoom=z)
