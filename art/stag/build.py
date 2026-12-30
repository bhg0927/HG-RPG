"""서리뿔 큰사슴: 받은 그림 세 장(자주색 배경)을 게임이 읽는 한 벌로 굽는다.

python3 art/stag/build.py   (Pillow · numpy 필요) → art/stag/stag.png
한 칸 264, 한 줄에 10칸. 줄은 방향(위 · 왼쪽 · 아래 · 오른쪽) 순서로 moonwolf 와 같다.
  0~3째 줄: 걷기 다섯 · 돌진 다섯(겨눔 둘, 달리기 둘, 멈춤)
  4~7째 줄: 쓰러짐 다섯 · 발 구르기 다섯(섬, 들기, 높이, 내려찍기, 섬)
"""
from pathlib import Path
import numpy as np
from PIL import Image
HERE = Path(__file__).parent
DOT = 14 / 3      # 받은 그림의 도트 하나 (px)
C, FOOT = 132, 126  # 한 칸과 발끝 높이 (도트)
BASE = 602        # 받은 그림의 발끝 (px)
INK = (14, 7, 27)

def load(name):
    a = np.asarray(Image.open(HERE / f'{name}.webp').convert('RGB')).astype(int)
    if name == 'charge':  # 엉덩이에 겹친 별 모양 표시를 털색으로 덮는다
        a = a.copy(); y, x = np.mgrid[:a.shape[0], :a.shape[1]]
        near = (abs(x - 1373) < 27) & (abs(y - 520) < 27)
        fur = np.median(a[470:492, 1360:1390].reshape(-1, 3), axis=0)
        a[near & (a.sum(2) > fur.sum() + 12)] = fur
    return a
SRC = {n: load(n) for n in ('views', 'walk', 'charge')}

def biggest(p):
    """가장 큰 덩어리만 남긴다 (옆 사슴의 조각 · 별 표시를 지운다)"""
    left = {(int(y), int(x)) for y, x in np.argwhere(p[..., 3])}; best = set()
    while left:
        part, todo = set(), [left.pop()]
        while todo:
            y, x = todo.pop(); part.add((y, x))
            for q in ((y + dy, x + dx) for dy in (-1, 0, 1) for dx in (-1, 0, 1)):
                if q in left: left.remove(q); todo.append(q)
        if len(part) > len(best): best = part
    out = np.zeros_like(p)
    for q in best: out[q] = p[q]
    return out

def cut(name, x0, x1, right=None, left=None):
    """x0~x1 의 사슴 하나를 칸에 놓는다. left/right: 원본의 이 x 가 칸의 몇째 도트인가 (x, 도트)"""
    a = SRC[name]; px, at = left or right
    out = np.zeros((C, C, 4), np.uint8)
    for j in range(C):
        y0 = BASE - (FOOT - j) * DOT
        ya, yb = round(y0), round(y0 + DOT)
        if ya < 0 or j >= FOOT: continue
        for i in range(C):
            xs = px + (i - at) * DOT; xa, xb = round(xs), round(xs + DOT)
            if xa < x0 or xb > x1: continue
            p = a[ya:yb, xa:xb].reshape(-1, 3)
            m = ~((p[:, 0] - p[:, 1] > 70) & (p[:, 2] - p[:, 1] > 60))
            if m.mean() < .5: continue
            out[j, i, :3] = np.median(p[m], axis=0); out[j, i, 3] = 255
    return biggest(out)

L = 14  # 옆모습 코끝
stand = cut('views', 495, 1000, left=(504, L))
step1 = cut('walk', 10, 502, left=(19, L))
step2 = cut('walk', 498, 990, left=(504, L))
TAIL = L + (983 - 504) / DOT
aim = cut('walk', 940, 1485, right=(1471, TAIL))
run = cut('charge', 25, 560, right=(493, TAIL))
rear = cut('charge', 575, 925, left=(846, L + (902 - 504) / DOT - 6))
lie = cut('charge', 950, 1465, right=(1453, TAIL - 4))
front = cut('views', 25, 440, left=(229, C / 2))
back = cut('views', 1060, 1465, left=(1264.5, C / 2))
# 뒷모습 곁의 별 표시: 몸과 떨어진 것은 배경으로 이미 지워진다

def move(p, dx=0, dy=0):
    out = np.zeros_like(p); h, w = p.shape[:2]
    out[max(0, dy):h + min(0, dy), max(0, dx):w + min(0, dx)] = p[max(0, -dy):h - max(0, dy), max(0, -dx):w - max(0, dx)]
    return out
def over(*ls):
    out = np.zeros_like(ls[0])
    for l in ls: m = l[..., 3] > 0; out[m] = l[m]
    return out
def mask(p, m):
    q = p.copy(); q[~m] = 0; return q
Y, X = np.mgrid[:C, :C]
def shear(p, top, k, lift=0):
    """top 아래를 아래로 갈수록 k 도트까지 옆으로 민다"""
    out = np.zeros_like(p)
    for y in range(C):
        t = max(0, min(1, (y - top) / (FOOT - top)))
        d = round(k * t); u = y - round(lift * t)
        if 0 <= u: out[u] = np.maximum(out[u], np.roll(p[y], d, axis=0))
    return out
sx = lambda px: L + (px - 504) / DOT        # 옆모습의 원본 x → 도트
sy = lambda py: FOOT - (BASE - py) / DOT    # 원본 y → 도트

# 옆모습: 앞으로 딛는 반대쪽 걸음 (선 그림의 다리를 옮긴다)
def stride():
    low = Y >= sy(487)
    mid = np.where(Y >= sy(576), sx(682), sx(692))  # 발굽은 앞으로 조금 나와 있다
    nf, ff = low & (X >= mid) & (X < sx(760)), low & (X < mid)
    fh, nh = low & (X >= sx(805)) & (X < sx(893)), low & (X >= sx(893))
    body = mask(stand, ~low)
    t = round(sy(487))
    return biggest(over(shear(mask(stand, ff), t, 10), shear(mask(stand, fh), t, 7), body, shear(mask(stand, nf), t, -9), shear(mask(stand, nh), t, -8)))

# 앞 · 뒷모습
fy = lambda py: round(sy(py))
def hoof(p, side, up):
    """한쪽 다리를 든다"""
    leg = (Y >= fy(500)) & ((X < C / 2) if side < 0 else (X >= C / 2))
    keep = mask(p, ~leg); l = mask(p, leg)
    return over(move(l, 0, -up), keep)
def squash(p, a, b, n):
    """a~b 사이에서 n 줄을 빼어 내려앉힌다 (n < 0 이면 늘인다)"""
    rows = np.linspace(a, b, b - a - n, endpoint=False).round().astype(int)
    q = np.concatenate([p[:a], p[rows], p[b:]])
    out = np.zeros_like(p)
    if n >= 0: out[n:] = q
    else: out[:] = q[-n:]
    return out
FX = lambda px: C / 2 + (px - 229) / DOT
face = (Y < fy(268)) | ((Y < fy(346)) & (abs(X - C / 2) < 12.5) & (Y < fy(346) - np.maximum(0, abs(X - C / 2) - 6) * 1.3))
def nod(p, d, eyes=True):
    """고개를 숙인다 (앞모습)"""
    head, rest = mask(p, face), mask(p, ~face)
    top = (Y >= fy(262)) & (Y < fy(346)) & (abs(X - C / 2) < 12)
    fill = np.zeros_like(p); fill[top] = (*p[fy(400), 50 if p[fy(400), 50, 3] else 48][:3], 255)
    if not eyes: head = shut(head)
    return over(fill, rest, move(head, 0, d))
def shut(p):
    q = p.copy(); fur = p[fy(300), C // 2 - 7].copy()
    for x0, x1 in ((177, 208), (250, 281)):
        a, b = round(FX(x0)), round(FX(x1))
        q[fy(254):fy(279), a + 1:b] = fur; q[fy(270), a + 2:b - 1] = (*INK, 255)
    return q
neck = Y < fy(275)
def dip(p, d):
    """뒷모습: 고개가 몸 앞으로 내려간다"""
    return over(move(mask(p, neck), 0, d), mask(p, ~neck))
def paws(p, body, up):
    """앞모습 발 구르기: 몸이 솟고 앞다리가 들린다. 그 뒤에 어둡게 칠한 뒷다리가 바닥을 딛는다"""
    low = Y >= fy(490)
    leg = low & (abs(X - C / 2) > 6)
    fore, top = mask(p, leg), mask(p, ~low)
    hind = over(*[move(over(move(mask(fore, X < C / 2), 3), move(mask(fore, X >= C / 2), -3)), 0, -k) for k in range(body + 6, -1, -3)])
    hind[..., :3] = hind[..., :3] * 0.72
    return over(hind, move(fore, 0, -body - up), move(top, 0, -body))

s, f, b = stand, front, back
walk = lambda p: [hoof(p, -1, 4), move(squash(p, fy(500), fy(560), 1), 0, 0), p, hoof(p, 1, 4), squash(p, fy(500), fy(560), 1)]
A, B = fy(490), fy(575)
side_rows = ([step1, squash(s, fy(500), fy(570), 1), step2, stride(), squash(s, fy(500), fy(570), 1)],
             [squash(aim, fy(480), fy(570), 1), squash(aim, fy(480), fy(570), 4), run, move(run, -2, -4), s],
             [s, squash(s, fy(490), fy(575), 5), squash(s, fy(490), fy(575), 11), lie, lie],
             [squash(s, fy(490), fy(575), 3), rear, move(rear, 0, -1), squash(aim, fy(480), fy(570), 6), s])
front_rows = (walk(f), [nod(f, 8), squash(nod(f, 13), A, B, 4), nod(hoof(f, -1, 7), 13), nod(hoof(f, 1, 7), 13), f],
              [f, squash(nod(f, 4), A, B, 5), squash(nod(f, 9, False), A, B, 11), squash(nod(f, 15, False), A, B, 17), squash(nod(f, 16, False), A, B, 17)],
              [squash(f, A, B, 3), paws(nod(f, 5), 6, 5), paws(nod(f, 7), 10, 9), squash(nod(f, 12), A, B, 6), f])
back_rows = (walk(b), [dip(b, 8), squash(dip(b, 13), A, B, 4), dip(hoof(b, -1, 7), 13), dip(hoof(b, 1, 7), 13), b],
             [b, squash(dip(b, 4), A, B, 5), squash(dip(b, 9), A, B, 11), squash(dip(b, 14), A, B, 17), squash(dip(b, 15), A, B, 17)],
             [squash(b, A, B, 3), squash(b, A, B, -3), squash(b, A, B, -5), squash(dip(b, 12), A, B, 6), b])

# 모든 칸이 함께 쓰는 색 (22색) + 짙은 둘레선
al = np.concatenate([p[p[..., 3] > 0][:, :3] for p in (stand, front, back, aim, run, lie)])
n = len(al) // 400
pal = Image.fromarray(al[:n * 400].reshape(n, 400, 3)).quantize(22, method=Image.Quantize.MEDIANCUT, dither=0)
def finish(p):
    on = p[..., 3] > 0; q = np.array(Image.fromarray(p[..., :3]).quantize(palette=pal, dither=0).convert('RGB'))
    P = np.pad(on, 1); rim = on & ~(P[:-2, 1:-1] & P[2:, 1:-1] & P[1:-1, :-2] & P[1:-1, 2:])
    q[rim] = INK
    return np.dstack([q, on * np.uint8(255)]) * on[..., None]
sheet = np.zeros((C * 8, C * 10, 4), np.uint8)
for half, (a, c) in enumerate(((0, 1), (2, 3))):
    flip = lambda l: [p[:, ::-1] for p in l]
    for d, rows in enumerate((back_rows, side_rows, front_rows, side_rows)):
        cells = rows[a] + rows[c]
        if d == 3: cells = flip(cells)
        for i, p in enumerate(cells): sheet[(half * 4 + d) * C:(half * 4 + d + 1) * C, i * C:(i + 1) * C] = finish(p)
Image.fromarray(sheet).resize((C * 20, C * 16), 0).save(HERE / 'stag.png', optimize=True)
