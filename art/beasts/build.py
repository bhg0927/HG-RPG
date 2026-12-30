"""서리 곰 · 눈여우: 받은 그림 없이 여기서 바로 그린다 (큰 머리에 짧은 다리, 늑대와 같은 그림체).

python3 art/beasts/build.py   (Pillow · numpy 필요) → public/assets/lpc/{bear,oldbear,fox}.png · {bear,fox}-face.png
한 줄에 10칸. 줄은 방향(위 · 왼쪽 · 아래 · 오른쪽) 순서.
  곰(과 늙은 외눈 곰) 0~3째 줄: 걷기 다섯 · 내리찍기 다섯(일어섬, 치켜듦 둘, 내리찍음 둘) / 4~7째 줄: 쓰러짐 다섯 · 달리기 다섯
  여우 0~3째 줄: 걷기 다섯 · 덮치기 다섯(웅크림 둘, 뛰어듦 둘, 내려섬)      / 4~7째 줄: 쓰러짐 다섯 · 꼬리 흔들기 다섯
"""
import sys
from math import cos, pi, sin
from pathlib import Path
import numpy as np
sys.path.insert(0, str(Path(__file__).parents[1]))
from bake import INK, lay, outline, save


class Pen:
    """(0, 0) = 두 발 사이 바닥. 오른쪽이 +x, 위가 +y. 한 단위가 도트 하나. 나중에 그린 것이 앞에 온다"""
    def __init__(self, w, h, foot):
        self.y, self.x = np.mgrid[:h, :w].astype(float)
        self.x += .5 - w / 2; self.y = foot - self.y - .5
        self.rgb = np.zeros((h, w, 3), np.uint8); self.on = np.zeros((h, w), bool)

    def put(self, m, light, c, seam=True):
        """m 자리에 칠한다. light 가 클수록 밝은 색. 다른 몸 위에 겹치면 둘레에 짙은 이음선을 남긴다"""
        hi, md, lo = c[:3]
        if seam:
            p = np.pad(m, 1); near = p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
            self.rgb[near & ~m & self.on] = c[3] if len(c) > 3 else lo
        self.rgb[m] = md; self.rgb[m & (light > .3)] = hi; self.rgb[m & (light < -.32)] = lo
        self.on |= m

    def oval(self, cx, cy, rx, ry, c, rot=0, seam=True, shift=0):
        k, z = cos(rot), sin(rot); dx, dy = self.x - cx, self.y - cy
        u, v = (dx * k + dy * z) / rx, (dy * k - dx * z) / ry
        self.put(u * u + v * v <= 1, dy / max(rx, ry) * 1.05 - dx / max(rx, ry) * .35 + shift, c, seam)

    def limb(self, a, b, ra, rb, c, seam=True, shift=0):
        """a 에서 b 로 이어지는 다리. 굵기가 ra 에서 rb 로 바뀐다"""
        (ax, ay), (bx, by) = a, b; vx, vy = bx - ax, by - ay; n = vx * vx + vy * vy or 1
        t = np.clip(((self.x - ax) * vx + (self.y - ay) * vy) / n, 0, 1); r = ra + (rb - ra) * t
        dx, dy = self.x - ax - t * vx, self.y - ay - t * vy
        self.put(dx * dx + dy * dy <= r * r, (dy * .5 - dx * .8) / r * .7 + shift, c, seam)

    def poly(self, pts, c, seam=True, shift=0, tilt=1, both=False):
        """both 면 왼쪽과 오른쪽을 똑같이 (앞모습의 얼굴)"""
        m = np.zeros_like(self.on); n = len(pts)
        for i in range(n):
            (ax, ay), (bx, by) = pts[i], pts[(i + 1) % n]
            if ay != by: m ^= ((ay > self.y) != (by > self.y)) & (self.x < (bx - ax) * (self.y - ay) / (by - ay) + ax)
        if both: m |= m[:, ::-1]
        xs, ys = zip(*pts); h = (max(ys) - min(ys)) or 1; w = (max(xs) - min(xs)) or 1
        self.put(m, tilt * ((self.y - min(ys)) / h - .55) - (self.x - (max(xs) + min(xs)) / 2) / w * .6 + shift, c, seam)

    def dot(self, x, y, w, h, c):
        """왼쪽 아래가 (x, y) 인 네모. 이미 칠한 몸 위에만"""
        x, y = round(x), round(y)
        m = (self.x > x) & (self.x < x + w) & (self.y > y) & (self.y < y + h)
        self.rgb[m & self.on] = c

    def done(self): return outline(self.rgb.copy(), self.on)


def turned(p, a, at):
    """머리처럼 한 덩어리로 기우는 것의 점을 at 둘레로 돌린다"""
    k, z = cos(a), sin(a)
    return lambda x, y: (at[0] + x * k - y * z, at[1] + x * z + y * k)

SNOW = ((248, 252, 255), (208, 224, 244), (156, 182, 220), (92, 112, 160))
ICE = ((222, 250, 255), (126, 212, 240), (64, 142, 198), (44, 72, 122))
MOUTH = ((168, 52, 68), (134, 36, 54), (98, 28, 46))
TOOTH = (252, 248, 236)
EYE = (120, 236, 255)

# ---------- 서리 곰 ----------
FUR = ((122, 146, 190), (88, 110, 156), (60, 76, 120), (40, 48, 88))
FAR = ((74, 92, 138), (60, 76, 120), (46, 58, 98), (36, 42, 78))
PAD = ((204, 216, 236), (168, 184, 212), (126, 144, 182), (60, 72, 116))
BW, BH, BF = 82, 72, 68

def paw(v, x, y, c, r=5, claws=True, front=False):
    v.oval(x, y + 3.2, r, 3.4, c)
    if claws:
        for i in (-1, 0, 1): v.dot(x + i * 3 - .5 + (0 if front else 1.4), y - .3, 1, 2, ICE[0])

def crystals(v, at):
    for x, y, h, lean in at: v.poly([(x - 3.4, y - 1), (x + 3.4, y - 1.4), (x + 1.8 + lean * .7, y + h * .72), (x + lean, y + h * 1.08), (x - 1.8 + lean * .7, y + h * .6)], ICE, tilt=.8)

WOUND = ((226, 128, 128), (150, 62, 82))
def scar(v, x, y):
    """감긴 눈과 그 위를 비스듬히 지나는 흉터. (x, y) 는 눈 가운데"""
    v.dot(x - 2, y, 4, 1, INK)
    for i in range(-4, 6): v.dot(x + i * .4 - .5, y + i, 1, 1, WOUND[0]); v.dot(x + i * .4 + .5, y + i, 1, 1, WOUND[1])

def bear_head(v, x, y, a=0, jaw=0, shut=False):
    r = turned(None, a, (x, y))
    v.oval(*r(-1, 9.4), 3.6, 3.6, FAR)
    if jaw: v.oval(*r(8.6, -6 - jaw * 1.4), 5.4, 2.6, PAD, a - .25 * jaw); v.oval(*r(9, -4.6 - jaw * .6), 4.6, 1.2 + jaw, MOUTH, a, seam=False)
    v.oval(x, y, 11.6, 10.4, FUR, a)
    v.oval(*r(-6.6, 9), 4, 4, FUR); v.oval(*r(-6.4, 8.8), 2, 2, PAD, seam=False, shift=-.3)
    v.oval(*r(9.4, -2.8), 6.8, 4.7, PAD, a)
    nx, ny = r(13.6, -.6); v.dot(nx - 1.4, ny - .4, 4, 3, INK)
    if jaw:
        for q in (7, 11.5): tx, ty = r(q, -7); v.dot(tx, ty, 1, 3, TOOTH)
    ex, ey = r(4.4, 2.2)
    if SCAR: scar(v, ex + .5, ey)
    elif shut: v.dot(ex - 1, ey, 4, 1, INK)
    else: v.dot(ex - 1, ey - 1, 3, 4, INK); v.dot(ex, ey - 1, 2, 2, EYE); v.dot(ex - 2, ey + 3, 2, 1, INK); v.dot(ex + 2, ey + 1, 1, 1, INK)

def mane(v, pts): v.poly(pts, SNOW, tilt=1.1)

def bear_side(ph=0, run=0, lean=0, down=0, jaw=0, shut=False, dip=0):
    """네 발로 선 옆모습. down 만큼 배를 깔고 내려앉는다"""
    v = Pen(BW, BH, BF); a = sin(ph * 2 * pi / 5); b = cos(ph * 2 * pi / 5)
    amp = 3.4 + run * 5.5; up = abs(a) * (.8 + run * 2.2) - down * 9 - lean * .5; lift = lambda k: max(0, k) * (2.4 + run * 2)
    hind, fore = (-18, 11) if not run else (-17, 11)
    if run: far, near = ((-b, b * .9), (-a * .9 - b * .3, a))
    else: far, near = (a, -a), (-a, a)
    def legs(ks, c, off, pc):
        for x0, k in ((hind + off, ks[0]), (fore + off, ks[1])):
            if down > .6: v.oval(x0 + 5, 3.4, 7.5, 3.4, pc); continue
            x, y = x0 + k * amp, lift(k) * .8
            v.limb((x0, 15 + up), (x, y + 4), 6.6, 4.9, c); paw(v, x + 1.4, y, pc, 5.4)
    v.oval(-29, 21 + up, 3.6, 3.6, FUR)
    legs(far, FAR, 6, FAR)
    v.oval(-9, 20.5 + up, 20, 12.6 - down, FUR)
    v.oval(-17, 18.5 + up, 12, 11.4 - down * .8, FUR, seam=False)
    crystals(v, [(-22, 28 + up, 7, -3.4), (-14.5, 31 + up, 10, -3.6), (-7, 32 + up, 8, -2.6)])
    v.oval(8, 23 + up, 13.6, 12.8 - down, FUR, seam=False)
    legs(near, FUR, 0, FUR)
    m = up
    mane(v, [(-9, 31 + m), (-2, 36 + m), (7, 38.5 + m), (16, 37 + m), (23, 30 + m), (24, 17 + m), (20, 11 + m + down * 3), (17, 17 + m), (13, 9 + m + down * 4), (9.5, 17 + m), (5, 11 + m + down * 3), (3, 19 + m), (-3, 15 + m + down * 2), (-3, 23 + m), (-10, 21 + m), (-7, 26 + m)])
    bear_head(v, 22 + run * 2 + lean * 1.5, 25 + up - dip - lean * 3.4, -.1 * lean - .02 * dip, jaw, shut)
    return v.done()

def bear_up(stage):
    """뒷발로 일어선 옆모습. 0 = 일어서는 중, 1 = 두 앞발을 치켜듦, 2 = 더 높이"""
    v = Pen(BW, BH, BF); h = (0, 6, 7)[stage]; t = (.5, .1, .02)[stage]
    paw(v, -4, 0, FAR, 6); v.limb((-6, 14), (-5, 5), 7, 5.4, FAR)
    arm = [((10, 34), (24, 32)), ((9, 41), (24, 57)), ((8, 42), (22, 62))][stage]
    v.limb(*arm, 5.6, 5, FAR); v.oval(arm[1][0] + 1, arm[1][1] + 1, 5.8, 5.4, FAR)
    v.oval(-13, 11, 3.4, 3.4, FUR)
    v.oval(-4 + t * 6, 23 + h / 2, 14, 17 + h / 2, FUR, -t * .8)
    v.oval(3 + t * 6, 21 + h / 2, 7, 12, PAD, -t * .6, seam=False)
    crystals(v, [(-15, 25 + h, 8, -7), (-13 + t * 4, 33 + h, 9, -7)])
    v.limb((-8, 13), (-6, 5), 8, 6, FUR); paw(v, -4, 0, FUR, 7)
    hx, hy = 5 + t * 14, 45 + h - t * 8
    mane(v, [(-13 + t * 10, 36 + h), (-9 + t * 10, 45 + h), (-1 + t * 10, 50 + h), (10 + t * 8, 48 + h), (14 + t * 8, 36 + h), (11 + t * 8, 28 + h), (7 + t * 8, 35 + h), (3 + t * 8, 25 + h), (-1 + t * 8, 34 + h), (-6 + t * 8, 27 + h), (-7 + t * 8, 34 + h)])
    bear_head(v, hx, hy, .12 - t * .4, 1.3 if stage else .5)
    arm = [((2, 33), (17, 27)), ((-3, 40), (-8, 59)), ((-3, 41), (-11, 61))][stage]
    v.limb(*arm, 6.2, 5.4, FUR); px, py = arm[1]; v.oval(px, py + 1, 6.4, 6, FUR)
    for i in (-1, 0, 1): v.dot(px + 5 - abs(i), py + 1 + i * 3, 2, 1, ICE[0])
    return v.done()

def bear_slam(low):
    """두 앞발을 내리찍은 순간"""
    v = Pen(BW, BH, BF)
    v.limb((-12, 17), (-15, 5), 7, 5.4, FAR); paw(v, -14, 0, FAR)
    v.limb((13, 18), (30, 5), 6, 5.2, FAR); paw(v, 31, 0, FAR, 6)
    v.oval(-25, 27 - low, 3.4, 3.4, FUR); v.oval(-8, 22 - low, 19, 12.6, FUR, -.2); v.oval(-14, 21 - low, 12, 12, FUR, seam=False)
    crystals(v, [(-22, 31 - low, 7, -3), (-14, 33 - low, 10, -3), (-6, 32 - low, 8, -2)])
    v.limb((-17, 17), (-20, 5), 8, 6, FUR); paw(v, -19, 0, FUR, 6)
    m = -low - 2
    mane(v, [(-7, 32 + m), (1, 36 + m), (11, 36 + m), (20, 31 + m), (24, 20 + m), (20, 11 + m), (16, 17 + m), (12, 9 + m), (8, 17 + m), (4, 11 + m), (2, 19 + m), (-4, 16 + m), (-3, 23 + m), (-9, 23 + m)])
    v.limb((9, 19), (24, 5), 6.6, 5.6, FUR); paw(v, 25, 0, FUR, 6.8)
    bear_head(v, 21, 22 - low, -.16, 1)
    return v.done()

def ruff(v, y, w, h, n, c=SNOW):
    """얼굴 둘레의 뾰족한 갈기 (앞 · 뒷모습)"""
    pts = []
    for i in range(n * 2):
        a = pi * i / n + pi / 2; k = 1 if i % 2 == 0 else .8
        pts.append((cos(a) * w * k, y + sin(a) * h * k))
    v.poly(pts, c, tilt=1.1)

def bear_face(v, y, jaw=0, shut=False, tilt=0):
    for q in (-1, 1): v.oval(q * 9.6, y + 9, 4.3, 4.3, FUR); v.oval(q * 9.6, y + 8.6, 2.2, 2.2, PAD, seam=False, shift=-.3)
    v.oval(0, y, 14, 11.2, FUR)
    if jaw: v.oval(0, y - 8 - jaw, 5.4, 3 + jaw, MOUTH)
    v.oval(0, y - 4, 7.4, 5.2, PAD); v.dot(-3, y - 2, 6, 3, INK); v.dot(-2, y, 2, 1, (92, 98, 130))
    if jaw:
        for q in (-4, 3): v.dot(q, y - 10, 1, 3, TOOTH)
    else: v.dot(-1, y - 6, 2, 3, PAD[3])
    for q in (-1, 1):
        x = -9 if q < 0 else 5
        if OLD and q > 0: scar(v, x + 2, y + 1); continue
        if shut: v.dot(x, y + 2, 4, 1, INK); continue
        v.dot(x, y, 4, 3, INK); v.dot(x + 1, y, 2, 2, EYE)
        for i in range(5): v.dot(q * (3.5 + i) - .5, y + 1 + i * .8, 1, 2, INK)  # 치켜 올라간 눈썹

def bear_front(ph=0, run=0, down=0, jaw=0, shut=False, dip=0):
    v = Pen(BW, BH, BF); a = sin(ph * 2 * pi / 5); up = abs(a) * (.8 + run * 1.6) - down * 8
    for q in (-1, 1): v.limb((q * 12, 14 + up), (q * 13, 4 + max(0, -q * a) * 2), 6, 4.6, FAR)
    crystals(v, [(-4.5, 36 + up, 8, -1.5), (4.5, 36 + up, 8, 1.5), (0, 36 + up, 13, 0)])
    v.oval(0, 19 + up, 18, 14 - down, FUR)
    for q in (-1, 1):
        k = max(0, q * a) * (3 + run * 3)
        if down > .6: v.oval(q * 13, 3.6, 7.4, 3.6, FUR); [v.dot(q * 13 - 4 + i * 3, 0, 1, 2, ICE[0]) for i in range(3)]; continue
        v.limb((q * 9.5, 14 + up), (q * 10, k + 4), 6.6, 5.4, FUR); paw(v, q * 10, k, FUR, 6.2, front=True)
    ruff(v, 23 + up - dip, 22, 19 - down * 2, 9)
    bear_face(v, 26 + up - dip - run * 2, jaw, shut)
    return v.done()

def bear_front_up(stage):
    v = Pen(BW, BH, BF); h = (0, 6, 7)[stage]
    for q in (-1, 1): v.limb((q * 8, 12), (q * 10, 5), 7.4, 6, FUR); paw(v, q * 11, 0, FUR, 7, front=True)
    arms = [((13, 32), (21, 27)), ((14, 38), (24, 55)), ((14, 39), (22, 60))][stage]
    v.oval(0, 22 + h / 2, 16.5, 18 + h / 2, FUR); v.oval(0, 18 + h / 2, 10, 13 + h / 3, PAD, seam=False)
    ruff(v, 42 + h, 21, 18, 9)
    bear_face(v, 45 + h, 1.4 if stage else .5)
    for q in (-1, 1):
        (ax, ay), (bx, by) = arms; v.limb((q * ax, ay), (q * bx, by), 6, 5.4, FUR); v.oval(q * bx, by + 1, 6.6, 6.2, FUR); v.oval(q * bx, by, 3.2, 2.6, PAD, seam=False)
        for i in (-1, 0, 1): v.dot(q * bx - .5 + i * 3, by + 5 - abs(i), 1, 2, ICE[0])
    return v.done()

def bear_front_slam(low):
    v = Pen(BW, BH, BF)
    for q in (-1, 1): v.limb((q * 13, 16), (q * 15, 5), 6.4, 5, FAR)
    crystals(v, [(-5, 38 - low, 9, -2), (5, 38 - low, 9, 2), (0, 39 - low, 13, 0)])
    v.oval(0, 24 - low, 18, 14.5, FUR); ruff(v, 25 - low, 22, 18, 9); bear_face(v, 23 - low, 1.2)
    for q in (-1, 1): v.limb((q * 16, 17), (q * 15, 5), 6.4, 6, FUR); paw(v, q * 15, -.4, FUR, 8, front=True)
    return v.done()

def bear_back(ph=0, run=0, down=0, up_=0, dip=0):
    """뒷모습. up_ = 일어선 정도"""
    v = Pen(BW, BH, BF); a = sin(ph * 2 * pi / 5); up = abs(a) * (.8 + run * 1.6) - down * 8; h = up_ * 12
    if up_:
        for q in (-1, 1): bx, by = (22, 28) if up_ < .8 else (23, 58); v.limb((q * 13, 33 + h / 2), (q * bx, by), 6, 5.4, FUR); v.oval(q * bx, by + 1, 6.4, 6, FUR)
    y = 30 + up - dip + h * 1.6
    for q in (-1, 1): v.oval(q * 9.4, y + 8, 4.2, 4.2, FUR)
    v.oval(0, y, 13.6, 10.6, FUR)
    if not up_:
        for q in (-1, 1): v.limb((q * 13, 13 + up), (q * 13.5, 4), 5.6, 4.6, FAR)
    ruff(v, 25 + up - dip * .5 + h * 1.4, 19, 13.5 - down, 9)
    v.oval(0, 17.5 + up + h * .4, 17.5, 14.5 - down * 1.4 + h * .5, FUR)
    crystals(v, [(-7, 24 + up + h, 8, -3), (0, 27 + up + h, 11, 0), (7, 24 + up + h, 8, 3)])
    for q in (-1, 1):
        k = max(0, -q * a) * (3 + run * 3)
        if down > .6: v.oval(q * 12, 3.4, 7, 3.4, FUR); continue
        v.limb((q * 9.5, 12 + up), (q * 10, k + 4), 7.2, 5.4, FUR); v.oval(q * 10, k + 3, 6, 3.2, FUR)
    v.oval(0, 14 + up, 3.6, 3.6, PAD)
    return v.done()

N = range(5)
def rows(left, right):
    """[위, 옆, 아래] 다섯 장씩 두 묶음을 네 줄로"""
    flip = lambda ps: [p[:, ::-1] for p in ps]
    (u, s, d), (u2, s2, d2) = left, right
    return [u + u2, flip(s) + flip(s2), d + d2, s + s2]

fall = [dict(), dict(dip=4, down=.2), dict(dip=5, down=.5), dict(dip=3, down=1), dict(dip=4, down=1)]
eyes = [False, False, True, True, True]
def bears():
    def side():  # 오른쪽을 보는 옆모습 네 묶음
        return ([bear_side(i) for i in N], [bear_up(0), bear_up(1), bear_up(2), bear_slam(2), bear_slam(1)],
                [bear_side(shut=e, **f) for f, e in zip(fall, eyes)], [bear_side(i, 1, lean=1, jaw=.6) for i in N])
    global SCAR
    s = l = side()
    if OLD: SCAR = True; l = side(); SCAR = False  # 왼쪽을 보면 먼 눈 쪽이 보인다
    flip = lambda ps: [p[:, ::-1] for p in ps]
    up = ([bear_back(i) for i in N], [bear_back(up_=u, dip=d) for u, d in ((.4, 0), (1, 0), (1, -1), (0, 5), (0, 4))], [bear_back(**f) for f in fall], [bear_back(i, 1, dip=3) for i in N])
    dn = ([bear_front(i) for i in N], [bear_front_up(0), bear_front_up(1), bear_front_up(2), bear_front_slam(2), bear_front_slam(1)],
          [bear_front(shut=e, **f) for f, e in zip(fall, eyes)], [bear_front(i, 1, jaw=.8, dip=2) for i in N])
    return [r for a, b in ((0, 1), (2, 3)) for r in (up[a] + up[b], flip(l[a]) + flip(l[b]), dn[a] + dn[b], s[a] + s[b])]

OLD = SCAR = False
bear, bear_face_im = bears(), bear_front()
# 늙은 외눈 곰: 바랜 잿빛 털, 호박색 눈 하나, 먼 왼눈을 가로지르는 흉터
KEEP = FUR, FAR, EYE
FUR, FAR, EYE = ((178, 188, 206), (142, 152, 176), (102, 112, 140), (58, 64, 94)), ((122, 132, 158), (102, 112, 140), (82, 90, 118), (50, 56, 84)), (255, 190, 70)
OLD = True
oldbear = bears()
OLD = False
FUR, FAR, EYE = KEEP

# ---------- 눈여우 ----------
WHITE = ((250, 253, 255), (206, 224, 246), (148, 176, 216), (84, 104, 152))
NAVY = ((86, 102, 152), (62, 76, 122), (44, 54, 94), (34, 38, 72))
FW, FH, FF = 64, 48, 44

def brushtail(v, pts, radii, tip=3):
    """이어진 동그라미로 부푼 꼬리를. 끝의 몇 개는 남색"""
    n = len(pts)
    for i, ((x, y), r) in enumerate(zip(pts, radii)): v.oval(x, y, r, r, NAVY if i >= n - tip else WHITE, seam=i == 0)

def curve(a, b, c, n=12): return [((1 - t) ** 2 * a[0] + 2 * t * (1 - t) * b[0] + t * t * c[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * b[1] + t * t * c[1]) for t in np.linspace(0, 1, n)]
PUFF = [1.8, 2.4, 3, 3.5, 4, 4.4, 4.6, 4.5, 4.1, 3.4, 2.6, 1.6]

def fox_head(v, x, y, a=0, jaw=0, shut=False, back=0):
    r = turned(None, a, (x, y))
    ear = lambda q: ([r(q - 3.8, 2.6), r(q + 3.4, 3.4), r(q + .4 - back * 5, 12.6 - back * 4), r(q - 1.2 - back * 5, 12.6 - back * 4)], [r(q - 2.6 - back * 3, 8.4 - back * 2), r(q + 1.8 - back * 3, 8.6 - back * 2), r(q + .4 - back * 5, 12.6 - back * 4), r(q - 1.2 - back * 5, 12.6 - back * 4)])
    e, t = ear(2.4); v.poly(e, NAVY); v.poly(t, NAVY, False, -.4)
    if jaw: v.poly([r(3, -2.6), r(10.4, -4.6), r(4, -5.4)], WHITE); v.dot(*r(6, -4), 3, 1, MOUTH[0])
    v.poly([r(2, 2.4), r(6, 1.4), r(12.4, -1.8), r(12, -3.4), r(3, -4.4)], WHITE)
    v.oval(x, y, 6.6, 5.6, WHITE, a, seam=False)
    v.poly([r(-6.4, 0), r(-1, -1), r(1, -4), r(-2.6, -7.6), r(-3.2, -5.2), r(-6.4, -5.8), r(-5.8, -3)], WHITE, False, -.15)
    e, t = ear(-2.6); v.poly(e, WHITE); v.poly(t, NAVY, False)
    nx, ny = r(12, -2); v.dot(nx - 1, ny - .4, 2, 2, INK)
    ex, ey = r(3.2, .4)
    if shut: v.dot(ex - 1, ey, 3, 1, INK)
    else: v.dot(ex - 1, ey - 1, 3, 3, INK); v.dot(ex, ey - 1, 1, 2, (40, 190, 236)); v.dot(ex - 2, ey + 1, 1, 1, INK)

def fox_side(ph=0, low=0, stretch=0, wag=0, jaw=0, shut=False, flat=0, air=0):
    v = Pen(FW, FH, FF); a = sin(ph * 2 * pi / 5); up = abs(a) * .8 - low * 3.4 - flat * 5.4 + air
    s = stretch * 2
    end = (-23 - s, 9 + up + wag) if stretch else (-18, 24 + up + wag * 1.4 - low * 6 - flat * 14)
    ctl = (-16 - s, 10 + up) if stretch else (-20 - flat * 4, 8 + up - wag * .6)
    brushtail(v, curve((-7 - s, 10 + up), ctl, end), PUFF)
    def leg(x, k, c):
        if flat > .6: return
        if stretch: fx, fy = (x + 9 if x > 0 else x - 9), air + (3 if x > 0 else 1)
        else: fx, fy = x + k * 3 + (1.6 * low if x > 0 else 0), max(0, k) * 1.8
        v.limb((x, 8.4 + up), (fx, fy + 1.4), 2.5, 1.5, WHITE if c else NAVY); v.limb(((x + fx) / 2 + (fx - x) * .25, (8.4 + up) * .28 + fy * .72 + .8), (fx + .7, fy + 1.2), 1.7, 1.5, NAVY, False)
    leg(-5 - s, a, False); leg(6 + s, -a, False)
    v.oval(-1, 9.8 + up, 9 + s, 4.6 - flat * .4, WHITE)
    v.oval(-6 - s, 9.4 + up, 4.6, 4.6 - flat * .4, WHITE, seam=False)
    leg(-7 - s, -a, True); leg(4 + s, a, True)
    if flat > .6: v.limb((6, 1.8), (12, 1.6), 1.7, 1.5, NAVY); v.limb((-6, 1.8), (-1, 1.6), 1.7, 1.5, NAVY)
    v.poly([(1 + s, 14 + up), (9 + s, 14 + up), (9.6 + s, 8 + up), (7.4 + s, 9 + up), (6 + s, 5.4 + up), (4 + s, 8.4 + up), (1.6 + s, 7 + up)], WHITE, not stretch, tilt=.8)
    fox_head(v, 9 + s + low * 1.6 + flat, 16.6 + up - low * 2.4 - flat * 5.2 - stretch * 2.6, -.12 * low - .06 * flat, jaw, shut, back=max(stretch, flat * .7, low * .4))
    return v.done()

def fox_ears(v, y, back, inner=True):
    w = back * 4
    v.poly([(8, y + 1), (.8, y + 4.6), (5.4 + w, y + 13 - w), (7 + w, y + 13 - w)], WHITE, both=True)
    if inner: v.poly([(6.2, y + 3), (3, y + 4.4), (5.8 + w * .8, y + 10 - w)], NAVY, False, -.3, both=True)
    v.poly([(7.4 + w * .6, y + 8.6 - w * .5), (3.4 + w * .6, y + 9 - w * .5), (5.4 + w, y + 13 - w), (7 + w, y + 13 - w)], NAVY, False, both=True)

def fox_front(ph=0, low=0, wag=0, jaw=0, shut=False, flat=0, air=0, back=0, tail=True):
    v = Pen(FW, FH, FF); a = sin(ph * 2 * pi / 5); up = abs(a) * .7 - low * 3 - flat * 5 + air
    if tail: brushtail(v, curve((4, 9 + up), (15 + wag, 9 + up), (14 + wag * 1.6, 25 + up - flat * 12 - low * 4)), PUFF)
    for q in (-1, 1): v.limb((q * 4.4, 7 + up), (q * 5, 1.6 + max(0, -q * a) * 1.6 + air), 2.2, 1.6, NAVY)
    v.oval(0, 8.6 + up, 6.4, 5.6 - flat, WHITE)
    for q in (-1, 1):
        k = max(0, q * a) * 2 + air * 1.3
        if flat > .6: v.oval(q * 5, 1.7, 3, 1.6, NAVY); continue
        v.limb((q * 2.6, 7 + up), (q * 3, k + 1.5), 2.1, 1.7, WHITE); v.limb((q * 3, k + 3), (q * 3, k + 1.4), 1.8, 1.7, NAVY, False)
    v.poly([(-5, 13 + up), (5, 13 + up), (4.6, 8 + up), (2.4, 8.6 + up), (0, 4.6 + up), (-2.4, 8.6 + up), (-4.6, 8 + up)], WHITE, tilt=.8)
    y = 16 + up - low * 1.4 - flat * 2
    fox_ears(v, y, back)
    v.poly([(8, y + 2), (5.6, y + 5.2), (-1, y + 5.2), (-1, y - 7), (3, y - 5.4), (6.6, y - 6), (7, y - 2.8), (10, y - 3)], WHITE, tilt=.9, shift=.15, both=True)
    v.poly([(-1, y + 5), (3.4, y + 5), (1.2, y - 1), (-1, y - 1)], (WHITE[1], WHITE[1], WHITE[1]), False, both=True)
    if jaw: v.dot(-1, y - 6, 3, 2, MOUTH[0])
    v.dot(-1, y - 4, 2, 2, INK)
    for q in (-1, 1):
        x = -6 if q < 0 else 3
        if shut: v.dot(x, y, 3, 1, INK); continue
        v.dot(x, y - 1, 3, 3, INK); v.dot(x + (1 if q > 0 else 1), y - 1, 1, 2, (40, 190, 236)); v.dot(x + (-1 if q < 0 else 3), y + 1, 1, 1, INK)
    return v.done()

def fox_back(ph=0, low=0, wag=0, flat=0, air=0, back=0):
    v = Pen(FW, FH, FF); a = sin(ph * 2 * pi / 5); up = abs(a) * .7 - low * 3 - flat * 5 + air
    y = 18 + up - low * 1.6 - flat * 2
    fox_ears(v, y, back, False)
    v.oval(0, y, 7.4, 5.8, WHITE)
    for q in (-1, 1): v.limb((q * 4, 7 + up), (q * 4.6, 1.6 + max(0, q * a) * 1.6 + air), 2, 1.6, NAVY)
    v.oval(0, 9.4 + up, 6.4, 6.4 - flat, WHITE)
    for q in (-1, 1):
        k = max(0, -q * a) * 2 + air
        if flat > .6: v.oval(q * 5, 1.7, 3, 1.6, NAVY); continue
        v.limb((q * 3.2, 7 + up), (q * 3.4, k + 1.5), 2.6, 1.7, WHITE); v.limb((q * 3.4, k + 3), (q * 3.4, k + 1.4), 1.8, 1.7, NAVY, False)
    brushtail(v, curve((0, 10 + up), (-5 - wag, 6 + up), (6 + wag * 3, 15 + up - flat * 6 - low * 3)), PUFF)
    return v.done()

sway = [0, 1, 1.6, 1, -.6]
prey = [dict(low=.6), dict(low=1), dict(stretch=1, air=4, jaw=1), dict(stretch=1, air=3, jaw=1), dict(low=.5)]
less = lambda f, *ks: {k: v for k, v in f.items() if k in ks}
bk = lambda f: .9 if 'stretch' in f else f.get('low', 0) * .4
die = [dict(), dict(low=.5), dict(low=1), dict(flat=1), dict(flat=1)]
fox = rows(([fox_back(i, wag=sway[i] * .4) for i in N], [fox_side(i, wag=sway[i] * .5) for i in N], [fox_front(i, wag=sway[i] * .4) for i in N]),
           ([fox_back(back=bk(f), **less(f, 'low', 'air')) for f in prey], [fox_side(**f) for f in prey], [fox_front(back=bk(f), **less(f, 'low', 'air', 'jaw')) for f in prey]))
fox += rows(([fox_back(**f) for f in die], [fox_side(shut=e, **f) for f, e in zip(die, eyes)], [fox_front(shut=e, **f) for f, e in zip(die, eyes)]),
            ([fox_back(wag=w) for w in sway], [fox_side(wag=w) for w in sway], [fox_front(wag=w) for w in sway]))

if __name__ == '__main__':
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else None  # 폴더를 주면 게임에 넣지 않고 거기에 둔다
    for name, sheet, front, crop in (('bear', bear, bear_face_im, np.s_[15:65, 16:66]), ('oldbear', oldbear, None, None), ('fox', fox, fox_front(tail=False), np.s_[13:41, 18:46])):
        for n, im in ((name, sheet), *([(f'{name}-face', [[front[crop]]])] if crop else [])):
            im = lay(im); im.save(out / f'{n}.png') if out else save(im, f'{n}.png')
