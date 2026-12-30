"""눈 덮인 고개의 소품: 받은 그림 두 장(자주색 배경)을 줄여 한 장으로 모은다.

python3 art/pass/build.py   (Pillow · numpy 필요) → public/assets/winter.png · winter.json
화톳불(꺼짐 · 데워짐) · 불길 다섯 장 · 얼음에 갇힌 상자 · 얼음 기둥 셋 · 석상 · 수레
"""
import json
import sys
from pathlib import Path
import numpy as np
from PIL import Image
HERE = Path(__file__).parent
sys.path.insert(0, str(HERE.parent))
from bake import biggest, mask, paint, palette
OUT = HERE.parent.parent / 'public/assets'
SRC = {n: np.asarray(Image.open(HERE / f'{n}.webp').convert('RGB')).astype(int) for n in ('beacon', 'ice')}

def cut(name, x0, y0, x1, y1, dot):
    """(x0, y0)~(x1, y1) 를 dot 픽셀마다 한 도트로"""
    a = SRC[name]; H, W = round((y1 - y0) / dot), round((x1 - x0) / dot)
    out = np.zeros((H, W, 4), np.uint8)
    for j in range(H):
        for i in range(W):
            p = a[round(y0 + j * dot):round(y0 + (j + 1) * dot), round(x0 + i * dot):round(x0 + (i + 1) * dot)].reshape(-1, 3)
            m = ~((p[:, 0] - p[:, 1] > 60) & (p[:, 2] - p[:, 1] > 60))
            if len(p) and m.mean() >= .5: out[j, i] = (*np.median(p[m], axis=0), 255)
    return out
def trim(p):
    ys, xs = np.where(p[..., 3]); return p[ys.min():ys.max() + 1, xs.min():xs.max() + 1]

# ---------- 화톳불: 두 그림의 돌받침 가운데를 맞춘다 ----------
D = 14.5
box = lambda cx: (cx - 18 * D, 220, cx + 18 * D, 1006, D)
cold, hot = cut('beacon', *box(332)), cut('beacon', *box(881))
H, W = hot.shape[:2]; Y, X = np.mgrid[:H, :W]
r, g, b = (hot[..., k].astype(int) for k in range(3))
RIM = (605 - 220) / D  # 돌 둘레의 한가운데 높이
fire = (hot[..., 3] > 0) & (r > 185) & (r - b > 75) & (Y < RIM + 3)
flame = mask(hot, fire)
# 불길이 가리던 곳: 꺼진 그림의 돌과 장작에서 눈만 걷어 메운다
rim = ((X - W / 2 + .5) / 15) ** 2 + ((Y - RIM) / 6.6) ** 2 < 1
logs = ((X - W / 2 + .5) / 12.5) ** 2 + ((Y - RIM) / 4.6) ** 2 < 1
warm = mask(hot, ~fire)
hole = rim & (warm[..., 3] == 0)
tone = cold[..., :3].astype(int).sum(2) / 765
fill = np.where(logs[..., None], np.array([92, 58, 44]), np.array([104, 112, 122])) * (0.55 + 0.5 * tone[..., None])
warm[hole] = np.dstack([np.clip(fill, 0, 255), np.full((H, W), 255)])[hole].astype(np.uint8)
warm = biggest(warm)

def blaze(k):
    """불길 한 장: 위로 갈수록 크게 흔들린다"""
    out = np.zeros_like(flame); base = round(RIM) + 2; t = k / 5 * 2 * np.pi
    grow = 1 + 0.07 * np.sin(t)
    for y in range(H):
        up = base - y; s = base - round(up / grow) if up > 0 else y
        if 0 <= s < H: out[y] = np.roll(flame[s], round(1.7 * min(1, max(0, up) / 22) * np.sin(t + up * 0.33)), axis=0)
    return out

# ---------- 얼음 · 석상 · 수레 ----------
pics = {
    'chest-frozen': trim(cut('beacon', 1170, 490, 1740, 1010, 17)),
    'ice0': trim(cut('ice', 40, 170, 712, 1110, 24)),
    'ice1': trim(cut('ice', 40, 170, 712, 1110, 30))[:, ::-1],
    'ice2': trim(cut('ice', 770, 620, 1450, 1135, 25)),
    'statue': trim(cut('ice', 1520, 230, 2110, 1115, 20)),
    'cart': trim(cut('ice', 2140, 530, 2950, 1115, 20)),
}
stone, ice = palette([cold, warm, pics['statue'], pics['cart'], pics['chest-frozen']], 30), palette([pics['ice0'], pics['ice2']], 12)
red = palette([flame], 7)
done = {'beacon-cold': paint(cold, stone), 'beacon': paint(warm, stone), **{f'flame{k}': paint(blaze(k), red, False) for k in range(5)}}
for n, p in pics.items():
    q = paint(p, ice if n[:3] == 'ice' else stone)
    # 아래에 깔린 눈에는 짙은 둘레선을 두지 않아 땅의 눈과 이어지게 한다
    snow = (p[..., 3] > 0) & (p[..., :3].min(2) > 165) & (np.mgrid[:p.shape[0], :p.shape[1]][0] > p.shape[0] * 0.6)
    if n != 'chest-frozen': q[snow, :3] = (216, 228, 242)
    done[n] = q

# ---------- 모으기 ----------
SW = 256; x = y = tall = 0; frames = {}; sheet = Image.new('RGBA', (SW, 512))
for n, p in sorted(done.items(), key=lambda e: -e[1].shape[0]):
    im = Image.fromarray(p); im = im.resize((im.width * 2, im.height * 2), 0)
    if x + im.width > SW: x, y, tall = 0, y + tall + 2, 0
    sheet.paste(im, (x, y)); frames[n] = {'frame': {'x': x, 'y': y, 'w': im.width, 'h': im.height}}
    x += im.width + 2; tall = max(tall, im.height)
sheet = sheet.crop((0, 0, SW, y + tall)); sheet.save(OUT / 'winter.png', optimize=True)
(OUT / 'winter.json').write_text(json.dumps({'frames': frames, 'meta': {'size': {'w': SW, 'h': sheet.height}}}))
print(sheet.size, {n: (f['frame']['w'] // 2, f['frame']['h'] // 2) for n, f in frames.items()})
