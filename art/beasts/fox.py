"""눈여우 (sculpt.py 로 빚는다): 흰 털에 귀 끝 · 발 · 꼬리 끝이 남색"""
import numpy as np
from math import sin, cos, pi
from sculpt import Clay, rot, unit, INK
W, H, FOOT = 64, 48, 42
WHITE = [(70, 86, 140), (118, 142, 192), (164, 188, 224), (204, 222, 244), (234, 244, 253), (254, 255, 255)]
NAVY = [(26, 28, 62), (40, 48, 92), (58, 70, 124), (84, 100, 156), (118, 136, 188)]
RAMPS = dict(fur=(WHITE, .8, .04), navy=(NAVY, .6), nose=([(16, 12, 30), (44, 42, 70)], 0), mouth=([(110, 30, 52), (176, 58, 74)], 0))

def paint(kind, view):
    what, side = kind; s = 1 if view == 'right' or (view == 'down' and side > 0) else -1
    if what == 'shut': return [(-s, 0, INK), (0, 1, INK), (s, 1, INK)]
    return [(-s, -1, INK), (0, -1, INK), (0, 0, (64, 196, 240)), (s, 0, INK), (0, 1, (30, 120, 190)), (s, 1, INK), (s, -1, INK)] if view != 'down' else \
           [(-2 * s, -2, INK), (-s, -1, INK), (0, -1, INK), (-s, 0, INK), (0, 0, (64, 196, 240)), (s, 0, INK), (0, 1, (30, 120, 190)), (-s, 1, INK)]

def fox(hip=(-6.5, 11), pitch=0, feet=None, tail=None, neck=0, head=0, jaw=0, back=0, shut=False, flat=0, brush=True):
    c = Clay(1.22); R = rot(pitch); O = np.array([*hip, 0.]); B = lambda x, y, z=0: O + R @ np.array([x, y, z], float)
    c.egg(B(0, 0), (5.2, 5, 4.4), 'fur', 0, R); c.egg(B(6, .2), (6.5, 4.2, 3.9), 'fur', 3, R); c.egg(B(12, .8), (4.9, 5, 4.4), 'fur', 3, R)
    for i, (x, y, z) in enumerate(feet):
        hind = i < 2; f = np.array([x, y, z], float); a = B(.5 if hind else 12, -1.5, z * .85); k = (a + f) / 2 + ((1.4 if hind else -.7), .6, 0)
        c.bone(a, k, 3.3 if hind else 2.7, 1.9, 'fur', 1.4, 1 + i); c.bone(k, f + (0, 1.3, 0), 1.9, 1.5, 'navy', .8, 1 + i); c.egg(f + (.9, 1.2, 0), (2.5, 1.5, 1.7), 'navy', .6, part=1 + i)
    # 가슴 털
    Hd = B(16.5, 6.8) + np.array([0, neck, 0.]); HR = rot(head)
    c.bone(B(12, 2), Hd + (-1, -1, 0), 4.6, 4, 'fur', 2, m=R)
    for r, (o, l) in enumerate((((13.5, 3), 4.6), ((14.6, 5), 3.8))):
        for j in range(9):
            a = pi * (j / 8 - .5) * 1.25; q = R @ np.array([.35, -cos(a), sin(a)]); s = B(*o); c.bone(s + q * 2.6, s + q * (3.2 + l) + (0, -.8, 0), 2.1, .2, 'fur', .7, 6, R)
    # 꼬리
    if brush:
        P = [B(-3.5, .5), *[np.asarray(t, float) for t in tail]]; n = 11; put = []
        for i in range(n):
            t = i / (n - 1); q = (1 - t) ** 2 * P[0] + 2 * t * (1 - t) * P[1] + t * t * P[2]; g = unit(2 * (1 - t) * (P[1] - P[0]) + 2 * t * (P[2] - P[1])); r = (1.6, 2.2, 2.8, 3.4, 3.9, 4.2, 4.3, 4.1, 3.6, 2.7, 1.5)[i]
            m = 'navy' if i > 8 else 'fur'; c.egg(q, (r, r, r), m, 1.6, part=7)
            if i > 1:
                u = unit(np.cross(g, (.2, .1, 1))); w = np.cross(g, u)
                for j in range(5): a = 2 * pi * (j + i * .5) / 5; d = u * cos(a) + w * sin(a); c.bone(q + d * r * .5, q + d * (r + .2) + g * 4.2, r * .5, .2, 'navy' if i > 7 else m, .8, 7)
    # 머리
    h = lambda x, y, z=0: Hd + HR @ np.array([x, y, z], float)
    c.egg(h(0, 0), (6.6, 5.7, 6.4), 'fur', .6, HR, 5)
    for sg in (-1, 1):
        c.egg(h(1.4, -1.8, sg * 3), (3.8, 3, 2.8), 'fur', 1.4, HR, 5)
        for j in range(3): c.bone(h(-.6 - j * .7, -1.4 - j, sg * 4.6), h(-3.4 - j * .4, -4 - j * 1.3, sg * (8 - j * .7)), 1.9, .2, 'fur', .7, 5, HR)
        # 귀: 뒤로 젖히면 눕는다
        tip = h(-1.6 - back * 5.5 + sg * -.9, 11.4 - back * 4.4, sg * (6.4 + back * 1.6)); a = h(-1 - sg * .9, 3.4, sg * 3.7); mid = a + (tip - a) * .56
        c.bone(a, mid, 3.3, 2.1, 'fur', .8, 5, HR); c.bone(mid, tip, 2, .5, 'navy', .3, 5, HR); c.bone(a + HR @ (1.8, 1.2, 0), mid + HR @ (1.1, .4, 0), 1.6, .9, 'navy', 0, 5, HR)
        c.mark(h(5, .9, sg * 3.3), HR @ np.array([.75, .1, sg * .66]), ('shut' if shut else 'eye', sg))
    c.bone(h(4, -1.6), h(9, -2.3), 3.7, 2.1, 'fur', 1.6, 5, HR); c.egg(h(10.9, -1.5), (1.4, 1.3, 1.5), 'nose', 0, HR, 8)
    if jaw: c.bone(h(4, -3.6), h(7.6, -4.6), 1.6, 1, 'mouth', 0, 8); c.bone(h(3.4, -4.6), h(7.6, -6.2), 1.5, .8, 'fur', 0, 4, HR)
    return c

def pose(name, i=0, brush=True):
    a = 2 * pi * i / 5; sway = (0, 1, 1.6, 1, -.6)[i]; Z = 2.8
    F = lambda hx=0, fx=0: [[-7 + hx, 0, Z], [-7 + hx, 0, -Z], [5 + fx, 0, Z], [5 + fx, 0, -Z]]
    T = lambda w=0, y=0, dx=0: ((-20 + dx, 5 - y * .2, 4 + w * 1.5), (-19.5 + dx, 24 - y, 10 + w * 2.6))
    if name == 'walk':
        f = F()
        for q, ph in zip(f, (0, pi, pi, 0)): q[0] += cos(a + ph) * 3.4; q[1] = max(0, -sin(a + ph)) * 2.2
        return fox((-6.5, 11 + abs(sin(a)) * .8), 0, f, T(sway * .3, -sway * .5), head=.03 * sin(a), brush=brush)
    if name == 'wag': return fox(feet=F(), tail=T(sway * 1.5 - .6, abs(sway)), head=.05 * (i == 2))
    if name == 'hit':
        if i in (2, 3):
            y = 5 if i == 2 else 4
            f = [[-15, y - .5, Z], [-14, y + .5, -Z], [14, y + 2, Z], [15, y + 3, -Z]]
            return fox((-8, 10 + y - (i == 3)), .1 if i == 2 else -.08, f, ((-17, 13 + y, 0), (-25, 10 + y + (i == 3) * 3, 1)), neck=-2.6, head=.05, jaw=1, back=.9)
        l = (.6, 1, 0, 0, .5)[i]; return fox((-6.5 - l, 11 - l * 1.6), -.2 * l, F(-l, 2.4 * l), T(l, l * 7), neck=-1.6 * l, head=-.1 * l, back=.4 * l)
    s = (0, .4, .75, 1, 1)[i]; f = F(-2 * s, 4.5 * s)
    for q in f: q[2] *= 1 + .5 * s
    return fox((-6.5, 11 - 6.8 * s), 0, f, T(s, 18 * s, -2 * s), neck=-3.4 * s, head=-.14 * s, back=.7 * s, shut=i > 1, flat=s)

def shot(job):
    name, i, view, brush = job
    return pose(name, i, brush).shoot(view, W, H, FOOT, RAMPS, paint, mid=3, grain=.12)
