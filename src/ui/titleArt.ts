/** 첫 화면의 밤 풍경: 별하늘, 불을 뿜는 화산, 언덕에서 모닥불을 쬐는 주인공 */
import { settings } from '../input/controls';
import { HAS_CUTE, urlOf } from '../scenes/cute';
import { type Ctx, dither, hash, noise, Pen, pine, rgb, sheet, sprite } from './dots';

/** 도트 하나의 화면 크기 */
const DOT = 3;
/** 단추가 놓일 어두운 땅의 높이 (화면 px) */
const LAND = 272;

const SKY = ['#0b0a1c', '#15112c', '#251741', '#43204f', '#742f4e', '#b04a40', '#e0743a'].map(rgb);

function paintSky(g: Ctx, W: number, H: number, base: number) {
  const img = g.createImageData(W, H);
  const [cx, cy] = [Math.round(W * 0.6), base - 58];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const glow = Math.max(0, 1 - Math.hypot((x - cx) * 0.9, y - cy) / 62);
      const v = Math.min(SKY.length - 1.01, Math.max(0, (y / base) ** 1.7 * 4.6 + glow * 2.6));
      const i = Math.floor(v);
      img.data.set([...SKY[dither(x, y, v - i) ? i + 1 : i], 255], (y * W + x) * 4);
    }
  }
  g.putImageData(img, 0, 0);
  const p = new Pen(g);
  for (let i = 0; i < 70; i++) {
    const x = Math.floor(hash(i, 1) * W);
    const y = Math.floor(hash(i, 2) ** 1.4 * base * 0.55);
    // 제목 자리는 비운다
    if (y > H * 0.09 && y < H * 0.22 && x > W * 0.18 && x < W * 0.82) continue;
    p.r(x, y, 1, 1, i % 4 ? '#8f86b4' : '#fff2d0');
    if (i % 17 === 0) p.r(x - 1, y, 3, 1, '#c8bce0').r(x, y - 1, 1, 3, '#c8bce0').r(x, y, 1, 1, '#ffffff');
  }
  // 초승달
  const mx = Math.round(W * 0.14);
  for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) if (Math.hypot(x, y) < 7.3 && Math.hypot(x - 3.4, y + 2) > 6.2) p.r(mx + x, 13 + y, 1, 1, '#ffe9b8');
}

function paintLand(g: Ctx, W: number, H: number, base: number) {
  const p = new Pen(g);
  const ridge = (y0: number, amp: number, step: number, c: string, lite: string, s: number) => {
    for (let x = 0; x < W; x++) {
      const y = Math.round(y0 - noise(x / step, s, s) * amp - noise(x / 5, s, s + 1) * 3);
      p.r(x, y, 1, H - y, c).r(x, y, 1, 1, lite);
    }
  };
  ridge(base - 14, 34, 17, '#3a1f42', '#63304f', 3);
  // 화산
  const cx = Math.round(W * 0.6);
  const top = base - 58;
  for (let i = 0; i < 66; i++) {
    const w = 6 + i * 0.62 + (i > 40 ? (i - 40) * 0.5 : 0);
    const l = Math.round(cx - w - hash(i >> 1, 3) * 1.6);
    const r = Math.round(cx + w + hash(i >> 1, 4) * 1.6);
    p.r(l, top + i, r - l, 1, '#2b1630').r(l, top + i, Math.max(1, Math.round(w * 0.35)), 1, '#4a2440');
  }
  p.r(cx - 6, top - 1, 13, 2, '#ffd86a').r(cx - 5, top + 1, 11, 1, '#ff8a2c');
  const flow = (x0: number, n: number, s: number) => {
    let x = x0;
    for (let i = 0; i < n; i++) {
      if (i % 4 === 0) x += Math.round((hash(i, s) - 0.45) * 3);
      p.r(cx + x - 1, top + 2 + i, 3, 1, '#e0481c').r(cx + x, top + 2 + i, 1, 1, i < n * 0.5 ? '#ffc24a' : '#ff8a2c');
    }
  };
  flow(0, 50, 1);
  flow(-4, 27, 2);
  flow(4, 34, 5);
  // 연기
  for (let i = 0; i < 9; i++) p.disc(cx + 4 + i * 3.4 + hash(i, 6) * 4, top - 6 - i * 5, 3 + i * 0.7, 2 + i * 0.35, i < 3 ? '#8a3f48' : '#4d2b4c');
  ridge(base + 2, 15, 13, '#1f1430', '#3c2340', 8);
  // 솔숲
  const trees = [pine(20, '#14182c', '#1f2a3c', '#0c0d1c'), pine(15, '#14182c', '#1f2a3c', '#0c0d1c'), pine(26, '#12152a', '#1c2638', '#0c0d1c')];
  for (let x = -8; x < W + 6; x += 6) {
    const mid = Math.abs(x - W * 0.48) / W;
    if (mid < 0.2) continue;
    const t = trees[Math.floor(hash(x, 12) * (mid > 0.33 ? 3 : 2))];
    g.drawImage(t, x, base + 7 - t.height + Math.round(hash(x, 13) * 4));
  }
  // 앞 언덕: 불빛이 닿는 곳만 풀색이 살아난다
  const fx = Math.round(W * 0.5);
  const fy = base + 7;
  for (let y = base - 1; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (y < base + 3 - Math.sin((x / W) * Math.PI) * 4 + noise(x / 7, 1, 9) * 3) continue;
      const lit = 1 - Math.hypot((x - fx) / 46, (y - fy) / 17);
      const c = lit > 0.62 && dither(x, y, (lit - 0.62) * 3.2) ? '#a08a48' : lit > 0.3 && dither(x, y, (lit - 0.3) * 2.6) ? '#5c6a3c' : lit > 0 && dither(x, y, lit * 3) ? '#2f4636' : '#17202c';
      p.r(x, y, 1, 1, hash(x, y, 14) < 0.03 ? '#24323a' : c);
    }
  }
}

const FLAMES = [0, 1, 2, 3].map((f) => () =>
  sprite(17, 22, '#7a2414', (p) => {
    p.r(2, 18, 13, 2, '#7a4a2c').r(4, 17, 9, 1, '#9a6238').r(3, 20, 4, 1, '#5a3520').r(10, 20, 4, 1, '#5a3520');
    const s = [0, 1, 0, -1][f];
    p.disc(8, 14, 5, 4, '#f0521e').disc(8 + s, 10, 3, 5, '#f0521e').r(8 + s * 2, 3 + (f % 2), 1, 4, '#f0521e').r(5 - s, 7 + (f % 3), 1, 3, '#f0521e');
    p.disc(8, 15, 3, 3, '#ffa030').disc(8 + s, 12, 2, 3, '#ffa030').disc(8, 16, 2, 2, '#ffe890').r(8, 12, 1, 3, '#ffe890');
  }));

/** 바탕을 만들어 root 맨 앞에 넣는다 */
export function titleBackdrop(root: HTMLElement, low: boolean): HTMLDivElement {
  root.querySelector('.title-bg')?.remove();
  const bg = document.createElement('div');
  bg.className = 'title-bg';
  const w = root.clientWidth || window.innerWidth;
  const h = root.clientHeight || window.innerHeight;
  const W = Math.ceil(w / DOT);
  const H = Math.ceil(h / DOT);
  const base = H - Math.round(LAND / DOT);
  const [c, g] = sheet(W, H);
  paintSky(g, W, H, base);
  paintLand(g, W, H, base);
  c.className = 'tb-scene';
  const embers = Array.from({ length: low ? 6 : 20 }, () => {
    const dur = 5 + Math.random() * 6;
    const size = Math.random() < 0.7 ? DOT : DOT * 2;
    return `<i style="left:${(Math.random() * 100).toFixed(1)}%;width:${size}px;height:${size}px;animation-duration:${dur.toFixed(1)}s;animation-delay:${(-Math.random() * dur).toFixed(1)}s;--dx:${((Math.random() - 0.5) * 60).toFixed(0)}px"></i>`;
  }).join('');
  const cute = HAS_CUTE && settings.newArt;
  const px = (n: number) => `${n * DOT}px`;
  const fx = Math.round(W * 0.5);
  bg.innerHTML = `<div class="tb-embers">${embers}</div>
    <div class="tb-hero ${cute ? 'cute' : ''}" style="left:${px(fx - 17)};top:${px(base + 9)};background-image:url('${cute ? urlOf('hero-bare') : 'assets/lpc/knight-bare.png'}')"></div>`;
  bg.prepend(c);
  // 날아가는 용
  const [d, dg] = sheet(40, 17);
  dg.scale(1 / 3, 1 / 3);
  dg.fillStyle = '#0a0714';
  dg.fill(new Path2D('M60 26 C52 14 40 6 22 4 C30 10 34 14 36 20 C28 16 16 16 4 20 C18 22 30 26 40 30 C46 31 52 31 56 30 L50 40 L58 34 L62 44 L64 32 C70 33 78 33 84 30 C94 26 106 22 116 20 C104 16 92 16 84 20 C86 14 90 10 98 4 C80 6 68 14 60 26 Z'));
  const px4 = dg.getImageData(0, 0, 40, 17);
  for (let i = 3; i < px4.data.length; i += 4) px4.data[i] = px4.data[i] > 110 ? 255 : 0;
  dg.putImageData(px4, 0, 0);
  d.className = 'tb-wyrm';
  c.after(d);
  // 모닥불
  const [f, fg] = sheet(17, 22);
  f.className = 'tb-fire';
  f.style.cssText = `left:${px(fx - 2)};top:${px(base + 11 - 22)};width:${px(17)};height:${px(22)}`;
  const frames = FLAMES.map((m) => m());
  let n = 0;
  const burn = () => {
    fg.clearRect(0, 0, 17, 22);
    fg.drawImage(frames[n++ % 4], 0, 0);
  };
  burn();
  const timer = setInterval(() => (bg.isConnected ? burn() : clearInterval(timer)), low ? 260 : 140);
  bg.append(f);
  root.prepend(bg);
  return bg;
}
