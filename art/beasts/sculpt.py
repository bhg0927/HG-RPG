"""짐승을 입체로 빚어 도트로 찍는 도구.
덩어리(타원 · 뼈대 · 털 뭉치 · 얼음)를 부드럽게 이어 붙이고, 빛을 비춘 다음, 정해진 색 몇 단으로 떨어뜨린다.
짐승은 +x 를 보고 서고, 위가 +y, +z 가 짐승의 오른쪽. 한 단위가 도트 하나."""
import numpy as np
from math import cos, sin, pi
INK = (14, 7, 27)
SS = 3  # 도트 하나를 3 × 3 으로 나눠 본다
unit = lambda v: np.asarray(v, float) / (np.linalg.norm(v) or 1)
VIEW = dict(up=(-1, 0, 0), left=(0, 0, -1), down=(1, 0, 0), right=(0, 0, 1))

def rot(z=0, y=0, x=0):
    cz, sz, cy, sy, cx, sx = cos(z), sin(z), cos(y), sin(y), cos(x), sin(x)
    return np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]]) @ np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]) @ np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])

G = np.random.default_rng(7).random((32, 32, 32))
def noise(p):
    i = np.floor(p).astype(int); f = p - i; f = f * f * (3 - 2 * f); i &= 31; j = (i + 1) & 31; out = 0
    for a, wa in ((i, 1 - f), (j, f)):
        for b, wb in ((i, 1 - f), (j, f)):
            for c, wc in ((i, 1 - f), (j, f)): out = out + G[a[:, 0], b[:, 1], c[:, 2]] * wa[:, 0] * wb[:, 1] * wc[:, 2]
    return out

class Clay:
    def __init__(self, wide=1): self.wide = wide; self.parts = []; self.marks = []
    def add(self, f, mat, k, part, at, m): self.parts.append((f, mat, k, part, np.asarray(at, float), m))
    def egg(self, at, r, mat, k=3, m=np.eye(3), part=0):
        at, r = np.asarray(at, float), np.asarray(r, float)
        def f(p):
            q = (p - at) @ m; a = np.sqrt(((q / r) ** 2).sum(1)) + 1e-9; b = np.sqrt(((q / r ** 2) ** 2).sum(1)) + 1e-9
            return a * (a - 1) / b
        self.add(f, mat, k, part, at, m)
    def bone(self, a, b, ra, rb, mat, k=3, part=0, m=np.eye(3)):
        a, b = np.asarray(a, float), np.asarray(b, float); v = b - a; n = v @ v + 1e-9
        def f(p):
            q = p - a; t = np.clip(q @ v / n, 0, 1); d = q - t[:, None] * v
            return np.sqrt((d * d).sum(1)) - (ra + (rb - ra) * t)
        self.add(f, mat, k, part, a, m)
    def rock(self, at, r, mat, seed=0, k=0, m=np.eye(3), part=0, sides=17, cut=.2):
        """면이 깎인 바위"""
        at, r = np.asarray(at, float), np.asarray(r, float); g = np.random.default_rng(seed); i = np.arange(sides) + .5
        y = 1 - 2 * i / sides; a = i * 2.39996 + seed; n = np.stack([np.sqrt(1 - y * y) * np.cos(a), y, np.sqrt(1 - y * y) * np.sin(a)], 1) + g.normal(0, .17, (sides, 3))
        n /= np.linalg.norm(n, axis=1)[:, None]; h = 1 - g.random(sides) * cut; n = n / r; s = r.min()
        self.add(lambda p: (((p - at) @ m) @ n.T - h).max(1) * s, mat, k, part, at, m)
    def web(self, tris, thick, mat, at, part=0, m=np.eye(3)):
        """얇은 막: 세모 여럿을 이은 것 (날개 막 · 꼬리 끝)"""
        T = []
        for a, b, c in tris:
            a, b, c = (np.asarray(q, float) for q in (a, b, c)); n = np.cross(b - a, c - a); L = np.linalg.norm(n)
            if L > 1e-6: T.append((a, b, c, n / L))
        def f(p):
            out = np.full(len(p), 1e6)
            for a, b, c, n in T:
                inside = np.ones(len(p), bool); near = np.full(len(p), 1e9)
                for u, v in ((a, b), (b, c), (c, a)):
                    e = v - u; q = p - u; inside &= q @ np.cross(n, e) >= 0; t = np.clip(q @ e / (e @ e), 0, 1); d = q - t[:, None] * e; near = np.minimum(near, (d * d).sum(1))
                h = (p - a) @ n; out = np.minimum(out, np.where(inside, h * h, near))
            return np.sqrt(out) - thick
        self.add(f, mat, 0, part, at, m)
    def box(self, at, half, mat, edge=.6, k=0, m=np.eye(3), part=0):
        """모서리를 조금 깎은 네모 (돌벽 · 나무)"""
        at, half = np.asarray(at, float), np.asarray(half, float) - edge
        def f(p):
            q = np.abs((p - at) @ m) - half; return np.sqrt((np.maximum(q, 0) ** 2).sum(1)) + np.minimum(q.max(1), 0) - edge
        self.add(f, mat, k, part, at, m)
    def ice(self, at, way, h, r, spin=0, mat='ice'):
        """여섯 모난 얼음 기둥. 끝이 뾰족하다"""
        at = np.asarray(at, float); w = unit(way); u = unit(np.cross(w, (.3, .1, 1))); v = np.cross(w, u)
        u, v = u * cos(spin) + v * sin(spin), v * cos(spin) - u * sin(spin)
        def f(p):
            q = p - at; t = q @ w / h; a, b = np.abs(q @ u), np.abs(q @ v)
            side = np.maximum(a, a * .5 + b * .866); wide = r * np.where(t < .62, 1 - t * .22, .864 * (1 - t) / .38)
            return np.maximum(side - wide, -q @ w - 3) * .72
        self.add(f, mat, 0, 9, at, np.eye(3))
    def robe(self, top, low, mat, shape, k=0, part=0, folds=9, deep=.1, phase=0, drift=lambda t: (0, 0), span=(0, 1), grow=0, gap=0, rag=3, flat=.86):
        """주름진 천. shape(t) 는 위(0)에서 밑단(1)까지의 반지름, drift(t) 는 끌리는 만큼, gap 은 앞이 벌어진 각도, rag 는 밑단이 찢어진 정도"""
        def f(p):
            t = (top - p[:, 1]) / (top - low); u = np.clip(t, 0, 1.1); dx, dz = drift(u)
            x, z = (p[:, 0] - dx) / flat, p[:, 2] - dz; th = np.arctan2(z, x); r = np.sqrt(x * x + z * z)
            wave = np.sin(th * folds + phase + u * 1.4) * .65 + np.sin(th * (folds * 2 - 5) - phase + 2) * .35
            R = shape(u) * (1 + deep * u * wave) + grow
            edge = low + rag * (np.abs(((th * 11 / pi + phase * .1) % 2) - 1) * 2 - 1 + np.sin(th * 5 + 1) * .8)
            d = np.maximum(r - R, np.maximum(p[:, 1] - top + span[0] * (top - low), edge + (1 - span[1]) * (top - low) - p[:, 1]))
            if gap: d = np.maximum(d, (gap * (.35 + .65 * u) - np.abs(th)) * np.maximum(r, 4) * .8)
            return d * .6
        self.add(f, mat, k, part, (0, low, 0), rot(pi / 2))
    def mark(self, at, face, kind): self.marks.append((np.asarray(at, float) * (1, 1, self.wide), unit(face), kind))

    def field(self, p, full=False):
        ground = -p[:, 1]; p = p / (1, 1, self.wide)
        d = np.full(len(p), 1e3); raw = np.full(len(p), 1e3); who = np.zeros(len(p), int)
        for i, (f, _, k, _, _, _) in enumerate(self.parts):
            e = f(p)
            if full: n = e < raw; raw[n] = e[n]; who[n] = i
            if k: h = np.maximum(k - np.abs(d - e), 0) / k; d = np.minimum(d, e) - h * h * k * .25
            else: d = np.minimum(d, e)
        d = np.maximum(d, ground)  # 땅 밑으로는 내려가지 않는다
        return (d, who) if full else d

    def shoot(self, view, w, h, foot, ramps, paint, tilt=.24, mid=0, grain=.16, light=(-.42, .78, .5), views=VIEW, zoom=1, cover=None):
        """view 쪽에서 본 도트 그림. ramps[재질] = 어두운 색부터 밝은 색까지"""
        o = unit(views[view]); y = np.array([0, 1., 0]); back = o * cos(tilt) + y * sin(tilt)
        up = y * cos(tilt) - o * sin(tilt); right = np.cross(y, o)
        base = foot - mid * abs(o[0]) * o[0] * sin(tilt)  # 앞뒤로 긴 몸을 칸 가운데로
        gy, gx = np.mgrid[:h * SS, :w * SS]; sx = ((gx + .5) / SS - w / 2).ravel() / zoom; sy = (base - (gy + .5) / SS).ravel() / zoom
        start = sx[:, None] * right + sy[:, None] * up + 70 * back
        far = np.zeros(len(sx)); go = np.arange(len(sx)); hit = np.zeros(len(sx), bool)
        for _ in range(70):
            d = self.field(start[go] - far[go, None] * back); far[go] += np.maximum(d * .9, .04)
            done = d < .06; hit[go[done]] = True; go = go[~done & (far[go] < 140)]
            if not len(go): break
        at = np.flatnonzero(hit); p = start[at] - far[at, None] * back
        _, who = self.field(p, True); e = .35
        n = np.stack([self.field(p + e * q) - self.field(p - e * q) for q in np.eye(3)], 1); n /= np.linalg.norm(n, axis=1)[:, None] + 1e-9
        L = unit(light); L = L[0] * right + L[1] * up + L[2] * back
        lit = n @ L * .5 + .5
        hollow = np.clip(self.field(p + n * 3.2) / 3.2, 0, 1) * .6 + np.clip(self.field(p + n * 7) / 7, 0, 1) * .4
        low = np.clip(p[:, 1] / 26, 0, 1)
        lum = lit * (.62 + .38 * hollow) + .07 * low - .05 - np.clip((far[at] - 70) / 9, 0, 1) * .13 * abs(o[2])
        mats = list(ramps); dim = np.array([ramps[k][2] if len(ramps[k]) > 2 else 0 for k in mats]); mi = np.array([mats.index(q[1]) for q in self.parts])[who]; part = np.array([q[3] for q in self.parts])[who]
        if cover:  # 이끼 · 금처럼 겉에 덮이는 것: cover(재질, 덩어리에서 본 자리, 면의 방향, 덩어리 번호) → 바뀐 재질
            for i in np.unique(who):
                _, mat, _, _, a, m = self.parts[i]; s = np.flatnonzero(who == i); q = (p[s] / (1, 1, self.wide) - a) @ m
                for name, sel in cover(mat, q, n[s], i): mi[s[sel]] = mats.index(name)
        lum = lum - dim[mi]
        # 털결: 몸을 따라 뒤 · 아래로 길게 늘인 무늬. 덩어리에 붙어 함께 움직인다
        for i in np.unique(who):
            _, mat, _, _, a, m = self.parts[i]; s = who == i
            if not ramps[mat][1]: continue
            q = (p[s] / (1, 1, self.wide) - a) @ m; q = q @ rot(.5).T
            lum[s] += ramps[mat][1] * grain * ((noise(q * (.2, .62, .62) + i * 3.7) - .5) * 1.5 + (noise(q * (.11, .3, .3) + 9 + i) - .5))
        N = w * h; dot = (at // (w * SS) // SS) * w + (at % (w * SS)) // SS
        count = np.bincount(dot, minlength=N); on = count >= SS * SS / 2
        M = len(mats); votes = np.bincount(dot * M + mi, minlength=N * M).reshape(N, M); best = votes.argmax(1)
        same = mi == best[dot]; c = np.maximum(np.bincount(dot[same], minlength=N), 1)
        avg = lambda v: np.bincount(dot[same], v[same], minlength=N) / c
        lum, z = avg(lum).reshape(h, w), avg(far[at]).reshape(h, w); pt = np.rint(avg(part.astype(float))).reshape(h, w)
        on, best = on.reshape(h, w), best.reshape(h, w); z[~on] = 1e3
        step = np.zeros((h, w), int); size = np.zeros((h, w), int)
        for i, k in enumerate(mats):
            s = best == i; r = ramps[k][0]; size[s] = len(r); step[s] = np.clip(((lum[s] - .2) / .68 * len(r)).astype(int), 0, len(r) - 1)
        # 외톨이 도트를 이웃에 맞춘다
        for _ in range(2):
            P = np.pad(step, 1, mode='edge'); B = np.pad(best, 1, constant_values=-1); nb = [(P[1 + a:h + 1 + a, 1 + b:w + 1 + b], B[1 + a:h + 1 + a, 1 + b:w + 1 + b]) for a, b in ((0, 1), (0, -1), (1, 0), (-1, 0))]
            alone = np.all([(q != step) | (t != best) for q, t in nb], 0); mean = np.rint(np.mean([np.where(t == best, q, step) for q, t in nb], 0)).astype(int)
            step = np.where(alone, mean, step)
        # 앞 덩어리 뒤로 들어가는 자리는 짙게
        Z = np.pad(z, 1, constant_values=1e3); T = np.pad(pt, 1, mode='edge'); gap = np.zeros((h, w)); seam = np.zeros((h, w), bool)
        for a, b in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            zz = Z[1 + a:h + 1 + a, 1 + b:w + 1 + b]; gap = np.maximum(gap, np.where(zz < 900, z - zz, 0))
            seam |= (T[1 + a:h + 1 + a, 1 + b:w + 1 + b] != pt) & (z - zz > .6) & (zz < 900)
        step = np.where(gap > 4.5, 0, np.where((gap > 2.4) | seam, np.minimum(step, 1), step))
        rgb = np.zeros((h, w, 3), np.uint8)
        for i, k in enumerate(mats): s = (best == i) & on; rgb[s] = np.array(ramps[k][0], np.uint8)[step[s]]
        P = np.pad(on, 1); rim = on & ~(P[:-2, 1:-1] & P[2:, 1:-1] & P[1:-1, :-2] & P[1:-1, 2:]); rgb[rim] = INK
        for a, face, kind in self.marks:  # 눈처럼 도트를 손으로 찍는 것
            x, yy, dep = a @ right * zoom + w / 2, base - a @ up * zoom, 70 - a @ back; ix, iy = int(x), int(yy)
            if face @ back < .12 or not (2 < ix < w - 3 and 2 < iy < h - 3) or not on[iy, ix] or z[iy, ix] < dep - 4: continue
            for dx, dy, col in paint(kind, view):
                if 0 <= iy + dy < h and 0 <= ix + dx < w and on[iy + dy, ix + dx]: rgb[iy + dy, ix + dx] = col
        return np.dstack([rgb, on * np.uint8(255)])
