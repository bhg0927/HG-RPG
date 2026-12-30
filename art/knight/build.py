"""얼어붙은 부단장: 받은 그림 세 장(자주색 배경)을 게임이 읽는 한 벌로 굽는다.

python3 art/knight/build.py   (Pillow · numpy 필요) → art/knight/knight.png
한 칸 248, 한 줄에 10칸. 줄은 방향(위 · 왼쪽 · 아래 · 오른쪽) 순서.
  0~3째 줄: 걷기 다섯 · 베기 다섯(섬, 들기 둘, 내려벤 자세 둘)
  4~7째 줄: 쓰러짐 다섯 · 구르기 다섯
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image
HERE = Path(__file__).parent
sys.path.insert(0, str(HERE.parent))
from bake import INK, biggest, lay, mask, move, outline, over, squash
DOT = 490 / 80      # 키 80도트
C, FOOT = 124, 118  # 한 칸과 발끝 높이 (도트)
Y, X = np.mgrid[:C, :C]

read = lambda p: np.asarray(Image.open(p).convert('RGB')).astype(float)
# 제미나이의 별 표시: 배경만 있는 자리에서 얼마나 흰지 재어 두고, 같은 자리에 겹친 그림에서 그만큼 뺀다
STAR = np.zeros((640, 1493)); S = np.s_[492:549, 1345:1402]
STAR[S] = np.clip((read(HERE.parent / 'stag/views.webp')[S][..., 1] - 12) / 255, 0, 0.9)
SRC = {n: np.clip((read(HERE / f'{n}.webp') - 255 * STAR[..., None]) / (1 - STAR[..., None]), 0, 255) for n in ('views', 'walk', 'attack')}

def cut(name, x0, x1, mid, base=568):
    """x0~x1 의 사람을 잘라, 원본의 x = mid 를 칸 가운데에 놓는다"""
    a = SRC[name]; out = np.zeros((C, C, 4), np.uint8)
    for j in range(FOOT):
        ya, yb = (round(base - (FOOT - j - k) * DOT) for k in (0, 1))
        if ya < 0: continue
        for i in range(C):
            xa, xb = (round(mid + (i + k - C / 2) * DOT) for k in (0, 1))
            if xa < x0 or xb > x1: continue
            p = a[ya:yb, xa:xb].reshape(-1, 3)
            m = ~((p[:, 0] - p[:, 1] > 60) & (p[:, 2] - p[:, 1] > 50))
            if m.mean() < .5: continue
            out[j, i] = (*np.median(p[m], axis=0), 255)
    return biggest(out)

side = cut('views', 548, 930, 758)
step1, step2 = cut('walk', 95, 500, 273), cut('walk', 545, 965, 758)
kneel = cut('walk', 1020, 1480, 1262)
high, low = cut('attack', 75, 478, 250, 577), cut('attack', 440, 1070, 815, 577)
ball = cut('attack', 1095, 1440, 1268, 572)
FM, BM = 232, 1262
front, back = cut('views', 70, 530, FM), cut('views', 965, 1425, BM)

fy = lambda py: round(FOOT - (568 - py) / DOT)
fx = lambda px, mid: round(C / 2 + (px - mid) / DOT)

def leg(p, s, up):
    """한쪽 다리를 든다"""
    m = (Y >= fy(500)) & ((X < C / 2) if s < 0 else (X >= C / 2)) & (abs(X - C / 2) < 18)
    return over(move(mask(p, m), 0, -up), mask(p, ~m))
def bow(p, d, dark=False):
    """투구를 숙인다"""
    m = Y < fy(222); q = p.copy()
    if dark:
        eye = m & (Y > fy(145)) & (Y < fy(185)) & (abs(X - C / 2) < 9) & (p[..., 2] > 130) & (p[..., 2].astype(int) - p[..., 0] > 40)
        q[eye] = (30, 32, 48, 255)
    return over(mask(q, ~m), move(mask(q, m), 0, d))
# 앞 · 뒷모습의 검: 무릎 꿇은 그림의 곧은 검을 떼어 쓴다 (옆으로 뻗은 검은 그 방향에서 휘두르는 것처럼 보이지 않는다)
def upright():
    v = 568 - (FOOT - Y) * DOT; u = (X - C / 2) * DOT + 1262
    k = biggest(mask(kneel, (u < 1118) & ((u < 1100) | (v < 280) | (v > 335)) & ((u < 1096) | (v < 346))))
    ys, xs = np.where(k[..., 3]); return k[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
STAFF = upright(); GRIP = round((308 - 235) / DOT)  # 손의 높이
def put(sword, x, y):
    """검의 가운데 위를 (x, y) 에"""
    out = np.zeros((C, C, 4), np.uint8); h, w = sword.shape[:2]; x -= w // 2; h = min(h, C - y)
    out[y:y + h, x:x + w] = sword[:h]; return out
def parts(p, s, hand=False):
    """손과 검을 뗀 몸, 팔뚝. hand: 손은 남긴다"""
    u = s * (X - C / 2) * DOT; v = 568 - (FOOT - Y) * DOT; near = 118 if s > 0 else 106
    sword = (v > 372) & (v < 545) & (u > near) & ~((u < 135) & (v > 452))
    if hand: sword &= (u > 158) | (v > 430)
    fore = (v > 290) & (v <= 372) & (u > 98)
    return biggest(mask(p, ~sword)), biggest(mask(p, ~sword & ~fore)), mask(p, fore)
def lift(p, s, up):
    """검을 머리 위로 든다. 팔뚝은 어깨 위로 뒤집는다"""
    _, body, fore = parts(p, s); x = C // 2 + s * round(122 / DOT); y = fy(150) - up
    arm = np.zeros_like(p); a, b = fy(290), fy(372)
    arm[fy(150) - up:fy(150) - up + b - a] = fore[a:b][::-1]
    blade = put(STAFF[::-1], x, y - (len(STAFF) - 1 - GRIP))
    return over(arm, blade, body)
def chop(p):
    """앞모습: 몸 앞으로 내려친 검. 앞으로 뻗어 짧아 보인다"""
    body = parts(p, 1)[0]; n = len(STAFF); keep = [i for i in range(n) if i < 20 or i % 3]
    return over(body, put(STAFF[keep], C // 2 + 9, fy(375) - GRIP))

A, B = fy(490), fy(545)
s, f, b = side, front, back
bob = lambda p: squash(p, A, B, 1)
walk = lambda p: [leg(p, -1, 3), bob(p), p, leg(p, 1, 3), bob(p)]
spin = [ball] + [np.zeros_like(ball) for _ in range(3)]
ys, xs = np.where(ball[..., 3]); cy, cx = (ys.min() + ys.max()) // 2, (xs.min() + xs.max()) // 2
R = 34
for k in (1, 2, 3):  # 왼쪽으로 구르니 왼쪽으로 돈다. 바닥에 닿게 내려놓는다
    r = np.rot90(np.pad(ball, ((40, 40), (40, 40), (0, 0)))[cy + 40 - R:cy + 41 + R, cx + 40 - R:cx + 41 + R], k)
    h = np.where(r[..., 3].any(1))[0].max(); t = np.zeros((C + 80, C, 4), np.uint8)
    t[FOOT - 1 - h:FOOT - 1 - h + 2 * R + 1, C // 2 - R:C // 2 + R + 1] = r; spin[k] = t[:C]
spin.append(ball)

def fall(p, s):
    q = parts(p, s)[0]; plant = put(STAFF, C // 2, FOOT - len(STAFF))
    down = lambda d, n: over(squash(bow(q, d, s > 0), fy(430), B, n), plant) if s > 0 else squash(bow(q, d), fy(430), B, n)
    a = [p, bow(p, 3), down(4, 11), down(6, 14)]
    return a + [a[3]]
side_rows = ([step1, bob(s), step2, s, bob(s)], [s, high, move(high, 1), low, move(low, -1)], [s, squash(s, A, B, 5), kneel, kneel, kneel], spin)
front_rows = (walk(f), [f, lift(f, 1, 0), lift(f, 1, 1), chop(bow(f, 2)), chop(bow(f, 3))], fall(f, 1), spin)
back_rows = (walk(b), [b, lift(b, -1, 0), lift(b, -1, 1), bow(parts(b, -1, True)[0], 2), bow(parts(b, -1, True)[0], 3)], fall(b, -1), spin)

# 함께 쓰는 색 28가지. 적게 나오는 금테 · 가죽도 자기 색을 갖게, 많이 나오는 색의 몫을 줄여 묶는다
px = np.concatenate([p[p[..., 3] > 0][:, :3] for p in (side, front, back, high, low, kneel, ball)])
u, n = np.unique(px // 8, axis=0, return_counts=True); u = u * 8.0 + 4; w = n ** 0.4
K = np.array([[.3, .59, .11], [.9, -.75, -.15], [-.2, -.45, .65]])  # 밝기 · 붉은 정도 · 푸른 정도
lab = u @ K.T; mid = lab[[np.argmax(w)]]
while len(mid) < 28:
    d = ((lab[:, None] - mid) ** 2).sum(2).min(1); mid = np.vstack([mid, lab[np.argmax(d * w)]])
for _ in range(20):
    g = ((lab[:, None] - mid) ** 2).sum(2).argmin(1)
    mid = np.array([np.average(lab[g == k], axis=0, weights=w[g == k]) if (g == k).any() else mid[k] for k in range(28)])
PAL = np.clip(mid @ np.linalg.inv(K).T, 0, 255).round().astype(np.uint8)
def finish(p):
    on = p[..., 3] > 0; q = np.zeros((C, C, 3), np.uint8)
    q[on] = PAL[(((p[on][:, None, :3] @ K.T) - mid) ** 2).sum(2).argmin(1)]
    return outline(q, on)

sheet = []
for a, c in ((0, 1), (2, 3)):
    for d, rows in enumerate((back_rows, side_rows, front_rows, side_rows)):
        sheet.append([finish(p[:, ::-1] if d == 3 else p) for p in rows[a] + rows[c]])
lay(sheet).save(HERE / 'knight.png', optimize=True)
