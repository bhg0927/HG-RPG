"""흑요 드래곤 (sculpt.py 로 빚는다)"""
import numpy as np
from math import sin, cos, pi
from sculpt import Clay, rot, unit, noise, INK
SIZE = (140, 114, 107)  # 칸 · 바닥 줄
RAMPS = dict(scale=([(14, 9, 26), (26, 19, 44), (40, 31, 64), (58, 47, 88), (84, 71, 120), (134, 122, 172)], .4, .04), deep=([(10, 6, 20), (18, 12, 34), (29, 21, 50), (43, 33, 70), (62, 50, 94), (96, 84, 132)], .4, .04),
             belly=([(64, 28, 40), (108, 52, 50), (156, 86, 64), (200, 128, 84), (234, 176, 116)], .3), glow=([(206, 60, 22), (246, 118, 30), (255, 180, 60), (255, 232, 140), (255, 252, 226)], .2, -.08), vein=([(170, 40, 24), (224, 84, 26), (255, 150, 44), (255, 214, 110)], .3, -.04),
             horn=([(92, 48, 34), (150, 90, 38), (206, 144, 52), (242, 194, 88), (255, 236, 164)], .5), claw=([(150, 96, 44), (236, 190, 96), (255, 238, 180)], 0), tooth=([(214, 206, 200), (255, 252, 240)], 0), mouth=([(76, 14, 28), (140, 30, 38), (206, 66, 50)], 0),
             web=([(66, 12, 32), (110, 22, 36), (158, 36, 38), (200, 58, 38), (232, 90, 40)], .8), edge=([(150, 34, 34), (206, 66, 34), (244, 112, 38), (255, 158, 66), (255, 198, 110)], .7), dark=([(12, 6, 20), (22, 14, 34)], 0), eye=([(236, 104, 20), (255, 172, 36), (255, 224, 96)], 0, -.12))

def cover(heat):
    def go(mat, q, n, i):
        if mat == 'web':  # 막의 끝은 불빛이 비친다
            r = np.sqrt((q * q).sum(1)); return [('edge', r + (noise(q * .3) - .5) * 9 > 27)]
        if mat != 'scale': return []
        a = q[:, 0] / 4.2; b = np.arctan2(q[:, 2], q[:, 1]) * np.hypot(q[:, 1], q[:, 2]) / 3.7; row = np.floor(a); u = (b + row * .5) % 1 - .5; v = a - row  # 비늘
        w = .02 + .034 * heat; return [('deep', v < .1 + 1.7 * u * u), ('vein', (np.abs(noise(q * .15 + i * 4.3) - .5) < w) & (noise(q * .09 + i * 1.9 + 30) > .6 - .16 * heat) & (n[:, 1] < .75))]
    return go

def curve(P, n): return [(1 - t) ** 3 * P[0] + 3 * t * (1 - t) ** 2 * P[1] + 3 * t * t * (1 - t) * P[2] + t ** 3 * P[3] for t in np.linspace(0, 1, n)]

def dragon(low=0, pitch=0, head=(37, 60), look=-.12, jaw=0, heat=0, phi=(.9, .9), spread=1.08, feet=None, tail=0, wag=0, eyes=1, roll=0):
    """head: 머리 자리(x, y). look: 고개를 든 각. phi: 날개를 든 각(안쪽, 바깥쪽). feet: 앞오 · 앞왼 · 뒤오 · 뒤왼. heat: 가슴의 불"""
    c = Clay(1); R = rot(pitch, 0, roll); O = np.array([-14., 26 - low, 0]); B = lambda x, y, z=0: O + R @ np.array([x + 14, y - 26, z], float); X = lambda i, m=None: rot(0, 0, 0)
    fire = 'glow' if heat > .55 else 'belly'
    # 몸통
    c.egg(B(-15, 27), (14, 11.5, 11), 'scale', 0, R, 1); c.egg(B(-3, 29), (15, 11.5, 11), 'scale', 5, R, 1); c.egg(B(10, 32), (13.5, 14, 12.6), 'scale', 5, R, 1)
    # 목
    Hd = np.array([*head, 0.]); HR = rot(look); h = lambda x, y, z=0: Hd + HR @ np.array([x, y, z], float)
    a = B(15, 38); N = curve([a, a + R @ np.array([13., 9, 0]), h(-12, -9), h(-4, -1)], 9); W = np.linspace(9.4, 5.6, 9)
    for i in range(8): g = unit(N[i + 1] - N[i]); m = np.stack([g, np.cross((0, 0, 1.), g), (0, 0, 1.)], 1); c.bone(N[i], N[i + 1], W[i], W[i + 1], 'scale', 2.5, 1, m)
    # 배와 목의 판
    for j in range(5): c.egg(B(17.6 - j * 5.4 - (j == 0) * -1, 24.4 - (j > 0) * 2.8 - (j > 2) * .4 + (j == 0) * 2.4), (4, 5.4, 9.2 - abs(j - 1) * .7), 'belly', 0, R, 2)
    for j in range(4): c.egg(B(20.8 - j * .4, 40 - j * 5.2), (3.8, 3.5, 8.6 + j * .4), fire if j < 3 else 'belly', 0, R @ rot(-.3), 2)
    for i in range(1, 8): g = unit(N[min(i + 1, 8)] - N[i - 1]); d = np.array([g[1], -g[0], 0]); c.egg(N[i] + d * W[i] * .52, (2.9, W[i] * .62, W[i] * .8), 'glow' if heat > .8 or (heat > .55 and i < 4) else 'belly', 0, np.stack([g, d, (0, 0, 1.)], 1) @ np.diag([1, 1, -1]), 2)
    # 등 가시
    S = [(p, unit(N[min(i + 1, 8)] - N[max(i - 1, 0)]), W[i]) for i, p in enumerate(N)][7:0:-2] + [(B(x, y), R @ np.array([1., 0, 0]), 0) for x, y in ((9, 45), (1, 41.5), (-7, 39), (-15, 38), (-22, 35.5))]
    for j, (p, g, r) in enumerate(S): u = np.array([-g[1], g[0], 0]); q = p + u * (r - .8); l = (4.6, 5.4, 6, 6.6, 7.2, 7, 6.4, 5.6, 4.8)[min(j, 8)]; c.bone(q, q + u * l - g * l * .75, 2.1, .2, 'horn', 0, 3)
    # 꼬리
    T = curve([B(-23, 27), B(-38, 23), np.array([-42, 5 + tail * 6, wag * 8]), np.array([-51, 13 + tail * 14, wag * 20])], 11); V = np.linspace(8, 1.7, 11)
    for i in range(10):
        g = unit(T[i + 1] - T[i]); s = unit(np.cross(g, (0, 1., 0))); m = np.stack([g, np.cross(s, g), s], 1); a, b = (np.maximum(q, (-99, r * .9, -99)) for q, r in ((T[i], V[i]), (T[i + 1], V[i + 1]))); c.bone(a, b, V[i], V[i + 1], 'scale', 2, 4, m)
        if i % 2 and i < 9: u = m[:, 1]; c.bone(a + u * (V[i] - .6), a + u * (V[i] + 3.8 - i * .2) - g * 3, 1.5, .2, 'horn', 0, 3)
    g = unit(T[10] - T[9]); u = unit(np.array([-g[1], g[0], .5 * wag])); e = T[10] - g * 1; tip = e + g * 14
    c.web([(e - g * 2, e + g * 1.5 + u * 4.8, tip), (e - g * 2, tip, e + g * 1.5 - u * 4.8)], 1.1, 'horn', e, 3)
    # 다리
    for i, (x, y, z) in enumerate(feet):
        sg = 1 if i % 2 == 0 else -1; f = np.array([x, y, z], float); P = 5 + i
        if i < 2: a = B(12, 28, sg * 10.6); k = (a + f) / 2 + (-4.4, 1.6, sg * 2); c.egg(a + (0, .6, 0), (8, 9, 5.8), 'scale', 2, R, P); c.bone(a, k, 6, 4.4, 'scale', 2, P, rot(-1.3)); c.bone(k, f + (-1, 3.4, 0), 4.4, 3.6, 'scale', 2, P, rot(-1.7)); c.bone(k + (-2, 0, sg), k + (-7.4, 2.6, sg * 2.4), 1.7, .2, 'horn', 0, P)
        else: a = B(-17, 26, sg * 9.6); k = (a + f) / 2 + (6, 3.4, sg * 2.6); q = f + (-5.4, 8.4 - low * .25, 0); c.egg(a + (1.6, -1.6, 0), (10.6, 11, 6.6), 'scale', 2, R, P); c.bone(k, q, 5.4, 3.6, 'scale', 2, P, rot(-2.4)); c.bone(q, f + (-.6, 3, 0), 3.6, 3.5, 'scale', 2, P, rot(-.9))
        c.egg(f + (1.8, 2.8, 0), (5.8, 3, 4.8), 'scale', 1.4, part=P)
        for j in (-1, 0, 1): q = f + (6.4 - abs(j) * .8, 2.2, j * 3); c.egg(q, (2.5, 2.1, 1.7), 'scale', .5, part=P); c.bone(q + (1.4, .2, 0), q + (5, -1.5, j * .5), 1.35, .3, 'claw', 0, 13)
    # 날개
    for sg in (-1, 1):
        def way(p, sw):  # 바깥 · 뒤 방향
            U = unit(R @ np.array([-.16, sin(p), sg * cos(p)])); D = R @ np.array([0, -cos(p), sg * sin(p)]); return U, unit(np.array([-cos(sw), 0, 0]) + D * sin(sw))
        s = B(5, 41, sg * 8.4); U, K = way(phi[0], .74); E = s + U * 14 * spread + K * 5; wr = s + U * 27 * spread - K * 3; U2, K2 = way(phi[1], .74)
        F = [wr + (U2 * u + K2 * v) for u, v in ((30 * spread, 1), (27 * spread, 20), (15 * spread, 31), (1, 34))] + [B(-10, 34, sg * 7.6)]
        tri = [(s, E, F[4]), (E, wr, F[3]), (E, F[3], F[3] + (F[4] - F[3]) * .5 + (E - F[4]) * .16), (E, F[3] + (F[4] - F[3]) * .5 + (E - F[4]) * .16, F[4])]
        for i in range(3): M = (F[i] + F[i + 1]) / 2; M = M + (wr - M) * .24; tri += [(wr, F[i], M), (wr, M, F[i + 1])]
        P = 9 if sg > 0 else 10; c.web(tri, .55, 'web', wr, P)
        c.bone(s, E, 4.2, 2.8, 'scale', 1.4, P + 2); c.bone(E, wr, 2.9, 2, 'scale', 1, P + 2); c.bone(wr, wr - K * 5.5 + U * 2, 1.7, .3, 'horn', 0, 13)
        for q in F[:4]: c.bone(wr, wr + (q - wr) * .55 + K2 * -.8, 1.6, 1.15, 'scale', 0, P + 2); c.bone(wr + (q - wr) * .55 + K2 * -.8, q, 1.15, .5, 'scale', 0, P + 2)
    # 머리
    c.egg(h(0, 0), (8.4, 6.6, 7.4), 'scale', 2, HR, 14); c.bone(h(4, .2), h(17, -2), 5.6, 3.7, 'scale', 2.4, 14, HR); c.egg(h(18, -.8), (3.2, 2.6, 4), 'scale', 1.6, HR, 14)
    jr = rot(-jaw * .6); J = lambda x, y, z=0: h(1, -4) + HR @ (jr @ np.array([x, y, z], float)); c.bone(J(0, -1), J(15.6, -1.6), 4, 2.5, 'scale', .6, 15, HR); c.bone(J(1, -2.6), J(12.6, -3), 3, 2, fire if heat > .8 else 'belly', 0, 15, HR)
    if jaw: c.bone(h(4, -3.6), J(13, .5), 3.6, 2, 'glow' if heat > .7 else 'mouth', 0, 13)
    for sg in (-1, 1):
        # 뿔: 뒤로 뻗었다가 위로 휜다
        Q = curve([h(-3, 4.4, sg * 5), h(-13, 9, sg * 9.4), h(-19, 17, sg * 14), h(-13, 29, sg * 15)], 7); r = (3.5, 3.2, 2.8, 2.3, 1.7, 1.1, .3)
        for i in range(6): c.bone(Q[i], Q[i + 1], r[i], r[i + 1], 'horn', .3, 16, np.stack([unit(Q[i + 1] - Q[i]), (0, 1., 0), (0, 0, 1.)], 1)); i and i < 5 and c.egg(Q[i], (r[i] + .35,) * 3, 'horn', 0, part=17)
        c.bone(h(-3, -.6, sg * 6.4), h(-11, 1.4, sg * 12.4), 2, .2, 'horn', 0, 16); c.bone(h(-2, -3.6, sg * 6), h(-8.6, -5.4, sg * 10.6), 1.7, .2, 'horn', 0, 16)
        c.bone(h(2, 5, sg * 6), h(12, 3.6, sg * 3.4), 2, 1.1, 'scale', .5, 14, HR); c.bone(h(1.6, 5.4, sg * 5.4), h(-3, 8.8, sg * 7.6), 1.4, .2, 'horn', 0, 16)
        c.egg(h(8, 1.2, sg * 4.6), (3.4, 2.4, 2.4), 'dark', 0, HR, 13)
        if eyes: c.egg(h(9.2, 1.4, sg * 5.2), (2.2, 1.35 * eyes, 1.8), 'eye', 0, HR @ rot(0, sg * -.5), 18); c.mark(h(10.4, 1.6, sg * 6), HR @ np.array([.6, .1, sg * .75]), 'slit')
        c.egg(h(19.6, .9, sg * 2.2), (1.2, .8, .9), 'glow' if heat > .5 else 'dark', 0, HR, 18)
        for k, (x, l) in enumerate(((17.6, 4.4), (13.6, 2.8), (10, 3))): c.bone(h(x, -3, sg * (3 + k * .5)), h(x - .4, -3.4 - l, sg * (3.1 + k * .5)), 1.05, .3, 'tooth', 0, 13)
        if jaw:
            for x, l in ((14, 3.6), (10, 2.4)): c.bone(J(x, .4, sg * 2), J(x + .3, .6 + l, sg * 2.1), .9, .3, 'tooth', 0, 13)
    return c

def pose(name, i):
    Z = 12.5; F = lambda fx=0, hx=0, w=0: [[13 + fx, 0, Z + w], [13 + fx, 0, -Z - w], [-17 + hx, 0, Z + w], [-17 + hx, 0, -Z - w]]
    if name == 'walk':
        a = 2 * pi * i / 8; f = F(); fl = lambda o: .42 + .62 * cos(a - o)
        for q, ph in zip(f, (0, pi, pi, 0)): q[0] += cos(a + ph) * 3.4; q[1] = max(0, -sin(a + ph)) * 2.6
        return dragon(low=.9 * cos(a), head=(37 + .6 * sin(a), 59 - 1.4 * cos(a - .5)), look=-.12 + .03 * sin(a), phi=(fl(0), fl(.75) - .1), feet=f, tail=.35 * sin(a - .6), wag=.45 * sin(a)), .12
    if name == 'hit':
        up = F(); up[0][:2] = [27, 25]; up[0][2] = 13; up[1][0] = 16
        return (lambda: (dragon(phi=(.9, .8), feet=F()), .12),
                lambda: (dragon(low=1, pitch=.2, head=(31, 67), look=-.1, jaw=.6, heat=.3, phi=(1.15, 1.1), feet=up, tail=.3), .3),
                lambda: (dragon(low=6, pitch=-.1, head=(29, 48), look=-.02, jaw=.12, heat=.7, phi=(.85, .6), feet=F(3, -2, 1.5), tail=.7), .8),
                lambda: (dragon(low=4, pitch=-.06, head=(44, 47), look=-.16, jaw=1, heat=1, phi=(.62, .44), feet=F(3, -3, 1.5), tail=.6, wag=.2), 1),
                lambda: (dragon(low=3, pitch=-.04, head=(45, 49), look=-.12, jaw=1.12, heat=1, phi=(.74, .6), feet=F(3, -3, 1.5), tail=.8, wag=-.1), 1),
                lambda: (dragon(low=4.6, pitch=-.06, head=(44, 46), look=-.18, jaw=1.05, heat=1, phi=(.5, .3), feet=F(3, -3, 1.5), tail=.5, wag=-.3), 1),
                lambda: (dragon(low=9, pitch=-.12, head=(42, 30), look=-.3, jaw=.5, heat=.6, phi=(0, -.36), feet=F(4, -2, 2.5), tail=-.3, eyes=.5), .8),
                lambda: (dragon(low=4, pitch=-.03, head=(39, 48), look=-.2, heat=.2, phi=(.4, .1), feet=F(1, -1, 1)), .2))[i]()
    return (lambda: (dragon(low=-1, pitch=.1, head=(33, 66), look=.12, jaw=1, heat=.5, phi=(1.05, 1), feet=F(), tail=.6), .6),
            lambda: (dragon(low=5, pitch=.02, roll=.08, head=(35, 53), look=-.1, jaw=.7, heat=.4, phi=(.5, .2), feet=F(2, -1, 1), eyes=.6), .4),
            lambda: (dragon(low=11, pitch=-.12, roll=.05, head=(38, 34), look=-.2, jaw=.4, heat=.2, phi=(.05, -.35), feet=F(4, -3, 3), eyes=.4, tail=-.2), .2),
            lambda: (dragon(low=15, pitch=-.1, head=(40, 18), look=-.12, jaw=.2, phi=(-.2, -.55), feet=F(6, -4, 5), eyes=0, tail=-.6), .05),
            lambda: (dragon(low=16.5, pitch=-.08, head=(37, 15), look=-.06, jaw=.1, phi=(-.34, -.62), feet=F(7, -4, 6), eyes=0, tail=-.8), 0),
            lambda: (dragon(low=17, pitch=-.08, head=(36, 14), look=-.04, phi=(-.42, -.6), feet=F(7, -4, 6), eyes=0, tail=-.9), 0))[i]()

def shot(job):
    name, i, view = job; w, h, foot = SIZE; c, heat = pose(name, i)
    return c.shoot(view, w, h, foot, RAMPS, lambda k, v: [(0, 0, INK), (0, 1, INK)] if v != 'up' else [], mid=8, grain=.13, tilt=.2, cover=cover(heat))
