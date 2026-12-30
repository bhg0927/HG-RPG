/**
 * 있는 사람 그림의 옷 색만 바꿔 새 사람을 만든다 (긴 겨울의 네 사람과 단장).
 * 결과는 게임 안에서만 만들어지고 파일로 남지 않는다. 살갗 · 둘레선 · 회색은 그대로 둔다.
 */
export interface Dye {
  /** 본뜰 사람 */
  base: string;
  /** 옷 색: 색상(0~360) · 채도 배율 · 밝기 배율 */
  hue: number;
  sat: number;
  lum: number;
  /** 머리 · 수염의 색 (없으면 그대로). 갈색 · 노란색 계열의 진한 점을 바꾼다 */
  hair?: [number, number, number];
}

export function dyeData(d: Uint8ClampedArray, o: Dye) {
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 40) continue;
    const [r, g, b] = [d[i] / 255, d[i + 1] / 255, d[i + 2] / 255];
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    const c = max - min;
    if (l < 0.13 || c < 0.07) continue;
    const h = 60 * (max === r ? ((g - b) / c + 6) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4);
    const s = c / (1 - Math.abs(2 * l - 1) || 1);
    const warm = h < 48 || h > 345;
    if (warm && l > 0.52) continue; // 살갗
    let to: [number, number, number];
    if (warm) {
      if (!o.hair) continue;
      to = [o.hair[0], Math.min(1, s * o.hair[1]), Math.min(0.95, l * o.hair[2])];
    } else to = [o.hue, Math.min(1, s * o.sat), Math.min(0.95, l * o.lum)];
    const [H, S, L] = to;
    const a = S * Math.min(L, 1 - L);
    const f = (n: number) => {
      const k = (n + H / 30) % 12;
      return 255 * (L - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
    };
    d[i] = f(0);
    d[i + 1] = f(8);
    d[i + 2] = f(4);
  }
}

/** 그림의 네모 하나를 물들인 새 캔버스 */
export function dyedCanvas(src: CanvasImageSource, x: number, y: number, w: number, h: number, o: Dye): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(src, x, y, w, h, 0, 0, w, h);
  const img = g.getImageData(0, 0, w, h);
  dyeData(img.data, o);
  g.putImageData(img, 0, 0);
  return c;
}

/** 긴 겨울에 구하는 네 사람과, 돌아온 단장 */
export const DYES: Record<string, Dye> = {
  sledder: { base: 'hunter', hue: 205, sat: 1.1, lum: 1.15, hair: [28, 0.9, 1.35] },
  herbalist: { base: 'peddler', hue: 150, sat: 0.8, lum: 1.0, hair: [12, 1.1, 1.05] },
  ringer: { base: 'monk', hue: 42, sat: 0.9, lum: 1.0, hair: [212, 0.45, 1.0] },
  runner: { base: 'fisher', hue: 268, sat: 0.6, lum: 0.9, hair: [210, 0.25, 1.5] },
  // 봉인석의 금 안에서 돌아온 단장
  leader: { base: 'hunter', hue: 226, sat: 1.7, lum: 0.95 },
};
