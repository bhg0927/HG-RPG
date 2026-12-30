"""받은 그림(자주색 배경)을 게임 그림으로 굽는 데 함께 쓰는 것들. 그림은 (세로, 가로, RGBA) 배열이다."""
from pathlib import Path
import numpy as np
from PIL import Image
INK = (14, 7, 27)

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

def squash(p, a, b, n):
    """a~b 사이에서 n 줄을 빼어 내려앉힌다 (n < 0 이면 늘인다)"""
    rows = np.linspace(a, b, b - a - n, endpoint=False).round().astype(int)
    q = np.concatenate([p[:a], p[rows], p[b:]])
    out = np.zeros_like(p)
    if n >= 0: out[n:] = q
    else: out[:] = q[-n:]
    return out

def outline(rgb, on):
    """덩어리의 가장자리를 짙은 선으로"""
    P = np.pad(on, 1); rim = on & ~(P[:-2, 1:-1] & P[2:, 1:-1] & P[1:-1, :-2] & P[1:-1, 2:])
    rgb[rim] = INK
    return np.dstack([rgb, on * np.uint8(255)]) * on[..., None]

def lay(rows):
    """rows[줄][칸] 을 한 장으로 (게임의 새 그림은 도트 하나가 2픽셀)"""
    sheet = np.concatenate([np.concatenate(r, axis=1) for r in rows])
    return Image.fromarray(sheet).resize((sheet.shape[1] * 2, sheet.shape[0] * 2), 0)

K = np.array([[.3, .59, .11], [.9, -.75, -.15], [-.2, -.45, .65]])  # 밝기 · 붉은 정도 · 푸른 정도

def palette(pics, count):
    """함께 쓰는 색. 적게 나오는 금테 · 가죽도 자기 색을 갖게, 많이 나오는 색의 몫을 줄여 묶는다"""
    px = np.concatenate([p[p[..., 3] > 0][:, :3] for p in pics])
    u, n = np.unique(px // 8, axis=0, return_counts=True); u = u * 8.0 + 4; w = n ** 0.4
    lab = u @ K.T; mid = lab[[np.argmax(w)]]
    while len(mid) < count:
        d = ((lab[:, None] - mid) ** 2).sum(2).min(1); mid = np.vstack([mid, lab[np.argmax(d * w)]])
    for _ in range(20):
        g = ((lab[:, None] - mid) ** 2).sum(2).argmin(1)
        mid = np.array([np.average(lab[g == k], axis=0, weights=w[g == k]) if (g == k).any() else mid[k] for k in range(count)])
    return mid, np.clip(mid @ np.linalg.inv(K).T, 0, 255).round().astype(np.uint8)

def paint(p, pal, line=True):
    """색을 pal 에 맞추고 둘레선을 두른다"""
    mid, rgb = pal; on = p[..., 3] > 0; q = np.zeros((*on.shape, 3), np.uint8)
    q[on] = rgb[(((p[on][:, None, :3] @ K.T) - mid) ** 2).sum(2).argmin(1)]
    return outline(q, on) if line else np.dstack([q, on * np.uint8(255)])

def save(img, name):
    """게임 폴더에 둔다. 색이 몇십 가지뿐이라 색표로 줄여도 그림은 그대로다"""
    out = Path(__file__).parents[1] / 'public/assets/lpc' / name
    a = np.asarray(img); flat = a.reshape(-1, 4); key = flat.astype(np.uint32) @ np.array([1 << 24, 1 << 16, 1 << 8, 1], np.uint32)
    key[flat[:, 3] == 0] = 0
    u, at = np.unique(key, return_inverse=True); assert len(u) <= 256 and u[0] == 0
    p = Image.fromarray(at.reshape(a.shape[:2]).astype(np.uint8), 'P')
    p.putpalette(b''.join(bytes((int(c) >> 24, int(c) >> 16 & 255, int(c) >> 8 & 255)) for c in u))
    p.save(out, optimize=True, transparency=0)
