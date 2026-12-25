/**
 * 전투 버튼 그림: 16×16 도트를 32×32 로 다듬고 빛 · 그늘을 넣어 새 배경 그림과 결을 맞춘다. 궁극기 그림은 여기서 그린다.
 */
import type Phaser from 'phaser';

const cache = new Map<string, string>();
let textures: Phaser.Textures.TextureManager;

/** 게임이 켜질 때 한 번: 그림을 꺼내 올 곳 */
export function bindIcons(t: Phaser.Textures.TextureManager) {
  textures = t;
}

function canvas(n: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingEnabled = false;
  return [c, g];
}

/** 대각선 계단을 다듬으며 두 배로 (Scale2x) */
function scale2x(src: ImageData, n: number): ImageData {
  const s = new Uint32Array(src.data.buffer);
  const out = new ImageData(n * 2, n * 2);
  const o = new Uint32Array(out.data.buffer);
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= n || y >= n ? 0 : s[y * n + x]);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const p = at(x, y);
      const a = at(x, y - 1);
      const b = at(x + 1, y);
      const c = at(x - 1, y);
      const d = at(x, y + 1);
      const i = y * 2 * n * 2 + x * 2;
      o[i] = c === a && c !== d && a !== b ? a : p;
      o[i + 1] = a === b && a !== c && b !== d ? b : p;
      o[i + n * 2] = d === c && d !== b && c !== a ? c : p;
      o[i + n * 2 + 1] = b === d && b !== a && d !== c ? d : p;
    }
  return out;
}

/** 왼쪽 위에서 빛: 테두리 바로 안쪽을 밝게 · 어둡게 */
function shade(img: ImageData, n: number) {
  const src = new Uint8ClampedArray(img.data);
  const dark = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= n || y >= n) return true;
    const i = (y * n + x) * 4;
    return src[i + 3] < 40 || src[i] + src[i + 1] + src[i + 2] < 150;
  };
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (dark(x, y)) continue;
      const i = (y * n + x) * 4;
      const k = 1.06 - (y / n) * 0.2 + (dark(x - 1, y) || dark(x, y - 1) ? 0.16 : 0) - (dark(x + 1, y) || dark(x, y + 1) ? 0.26 : 0);
      for (let c = 0; c < 3; c++) img.data[i + c] = src[i + c] * k;
    }
}

function smooth(key: string): string {
  const src = textures.get(key).getSourceImage() as HTMLCanvasElement;
  const n = src.width;
  const [, g] = canvas(n);
  g.drawImage(src, 0, 0);
  const img = scale2x(g.getImageData(0, 0, n, n), n);
  shade(img, n * 2);
  const [c2, g2] = canvas(n * 2);
  g2.putImageData(img, 0, 0);
  return c2.toDataURL();
}

/** 궁극기 그림: 전투 효과와 같은 그림으로 만든다 */
function ultIcon(key: string): string {
  const [c, g] = canvas(64);
  g.imageSmoothingEnabled = true;
  const put = (tex: string, frame: number, x: number, y: number, w: number, rot = 0) => {
    const f = textures.getFrame(tex, frame);
    const h = (w * f.cutHeight) / f.cutWidth;
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.drawImage(f.source.image as CanvasImageSource, f.cutX, f.cutY, f.cutWidth, f.cutHeight, -w / 2, -h / 2, w, h);
    g.restore();
  };
  if (key === 'ico-ult-sword') {
    put('fx-shock-gold', 2, 32, 52, 60);
    put('fx-blade-gold', 0, 14, 28, 12, 0.22);
    put('fx-blade-gold', 0, 50, 28, 12, -0.22);
    put('fx-blade-gold', 0, 32, 30, 17);
  } else if (key === 'ico-ult-sword2') {
    put('fx-spin-ice', 2, 32, 34, 58);
    put('fx-slash-steel', 1, 30, 30, 58, -0.7);
    put('fx-slash-gold', 1, 34, 34, 52, 2.3);
  } else if (key === 'ico-ult-axe2') {
    put('fx-crack-fire', 0, 32, 46, 62);
    put('fx-impact-gold', 1, 32, 32, 62);
    put('fx-blast-fire', 1, 32, 34, 34);
  } else if (key === 'ico-ult-staff2') {
    put('fx-shock-arcane', 2, 32, 50, 56);
    put('fx-impact-arcane', 1, 32, 40, 46);
    g.lineJoin = 'round';
    for (const [w, col] of [[11, '#2a4ac0'], [6, '#8fc8ff'], [2.5, '#ffffff']] as const) {
      g.strokeStyle = col;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(42, 3);
      g.lineTo(26, 24);
      g.lineTo(38, 25);
      g.lineTo(29, 48);
      g.stroke();
    }
  } else if (key === 'ico-ult-axe') {
    put('fx-shock-fire', 2, 32, 44, 66);
    put('fx-crack-fire', 0, 32, 46, 60);
    put('fx-blast-fire', 2, 32, 30, 44);
  } else {
    put('fx-orb-violet', 0, 17, 20, 36, 2.2);
    put('fx-orb-fire', 0, 48, 16, 34, 2.2);
    put('fx-orb-fire', 0, 34, 38, 58, 2.2);
  }
  return c.toDataURL();
}

/** 그림 이름 → 버튼에 넣을 주소 */
export function pixelIcon(key: string): string {
  let url = cache.get(key);
  if (!url) {
    url = key.startsWith('ico-ult-') ? ultIcon(key) : smooth(key);
    cache.set(key, url);
  }
  return url;
}
