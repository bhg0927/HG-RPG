"""받은 그림(자주색 배경)을 게임 그림으로 굽는 데 함께 쓰는 것들. 그림은 (세로, 가로, RGBA) 배열이다."""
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
