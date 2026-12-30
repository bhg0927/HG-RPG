import Phaser from 'phaser';
import { TILE } from '../config';
import type { OpenProp } from '../data/openKit';
import { SOLID, tileAt, type MapDef } from '../data/maps';
import { settings } from '../input/controls';
import { seededRng } from '../systems/loot';

/**
 * 넓은 지도의 배경: 16×16칸 구역으로 잘라, 화면 둘레의 구역만 만들고 멀어지면 지운다.
 * 바닥 그림은 한 프레임에 몇 ms 씩만 나눠 그려서 걷는 동안 멈칫하지 않게 한다.
 * 난수는 모두 칸 자리에서 뽑으므로, 어느 구역을 먼저 그려도 경계가 이어진다.
 */
export const PX = 32;
export const K = TILE / PX;
/** 구역 한 변 (칸) */
export const CHUNK = 16;
export const CPX = CHUNK * PX;
const CW = CHUNK * TILE;
/** 화면 밖 이만큼까지 미리 만들고, 이보다 멀어지면 지운다 (게임 단위) */
const LOAD_PAD = 170;
const DROP_PAD = 330;
/** 한 프레임에 바닥을 그리는 시간 (ms) */
const BUDGET = 3;
const GROUND = 'open-ground-';

type Mask = (x: number, y: number) => boolean;
type AutoTile = (g: CanvasRenderingContext2D, img: CanvasImageSource, inside: Mask, x: number, y: number, dx: number, dy: number) => void;
export interface Cliff {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  caves: number[];
}
export interface OpenArt {
  src: (n: 'grass' | 'watergrass' | 'dirt' | 'bridges' | 'mountains' | 'lava') => HTMLImageElement;
  autoTile: AutoTile;
}
export type Rnd = () => number;
/** 구역 안팎 pad 칸까지 한 칸씩 (dx, dy 는 구역 그림 안의 자리) */
export type Each = (pad: number, fn: (x: number, y: number, dx: number, dy: number) => void) => void;
export type Keep = <T extends Phaser.GameObjects.GameObject>(o: T) => T;
interface Tall {
  img: Phaser.GameObjects.Image;
  cx: number;
  half: number;
  tall: number;
}
export interface Chunk {
  cx: number;
  cy: number;
  objs: Phaser.GameObjects.GameObject[];
  trees: Tall[];
  moving: { img: Phaser.GameObjects.Image; p: OpenProp; glow: Phaser.GameObjects.Image | null }[];
  /** 은은하게 밝아졌다 어두워지는 빛 */
  pulses: { img: Phaser.GameObjects.Image; base: number; amp: number; speed: number; seed: number }[];
  /** 바닥 그림 자리 번호 */
  slot: number;
  job: Generator<void> | null;
}

/** 넓은 지도의 바닥 그림을 모두 지운다 (다른 지도로 갈 때) */
export function freeOpenGround(scene: Phaser.Scene) {
  for (const k of scene.textures.getTextureKeys()) if (k.startsWith(GROUND)) scene.textures.remove(k);
}

export const canvas = (w: number, h: number, read = false) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: read })!;
  g.imageSmoothingEnabled = false;
  return { c, g };
};

/** 가운데에서 가장자리로 옅어지는 동그라미 (미리 만들어 두고 찍는다) */
export function stamp(r: number, stops: [number, string][], from = 0) {
  const { c, g } = canvas(r * 2, r * 2);
  const grad = g.createRadialGradient(r, r, from, r, r, r);
  for (const [o, col] of stops) grad.addColorStop(o, col);
  g.fillStyle = grad;
  g.fillRect(0, 0, r * 2, r * 2);
  return c;
}

/** 초원. 숲 · 늪은 lpcOpenWoods.ts, 광산 · 화산은 lpcOpenCaves.ts 가 이어받아 그림만 바꾼다 */
export class OpenWorld {
  readonly chunks = new Map<string, Chunk>();
  protected readonly W: number;
  protected readonly H: number;
  private readonly free: number[] = [];
  private slots = 0;
  /** 흙길 · 물 칸 (지도 밖 여백 포함) */
  private readonly dirt: Uint8Array;
  private readonly water: Uint8Array;
  /** 화면을 따라다니며 흐르는 것 (구름 · 안개 · 달빛) */
  protected readonly drift: { img: Phaser.GameObjects.Image; x: number; y: number; vx: number; pulse?: [number, number] }[] = [];
  private light!: HTMLCanvasElement;
  private shade!: HTMLCanvasElement;
  private wood!: HTMLCanvasElement;
  private dirtPx!: Uint8ClampedArray;
  private dirtImg!: HTMLCanvasElement;
  private noise!: Float32Array;
  private readonly tmp = canvas(PX, PX, true);
  private waterTex!: CanvasImageSource;
  private readonly propsAt = new Map<string, OpenProp[]>();
  /** 구역이 생기고 사라질 때 (충돌 상자 · 상자) */
  onLoad: (c: Chunk) => void = () => {};
  onDrop: (c: Chunk) => void = () => {};

  constructor(protected readonly scene: Phaser.Scene, protected readonly map: MapDef, protected art: OpenArt, protected readonly cliffs: Cliff[]) {
    this.H = map.rows.length;
    this.W = map.rows[0].length;
    const size = (this.W + 4) * (this.H + 24);
    this.dirt = new Uint8Array(size);
    this.water = new Uint8Array(size);
    for (const p of map.open?.props ?? []) {
      const k = `${Math.floor(p.x / CHUNK)},${Math.floor(p.y / CHUNK)}`;
      this.propsAt.set(k, [...(this.propsAt.get(k) ?? []), p]);
    }
  }

  /** 그리기 준비. 만든 뒤 한 번 부른다 */
  setup(): this {
    this.light = stamp(128, [[0, 'rgba(206,226,90,0.3)'], [1, 'rgba(196,220,84,0)']]);
    this.shade = stamp(128, [[0, 'rgba(10,60,50,0.2)'], [1, 'rgba(10,60,50,0)']]);
    this.wood = stamp(40, [[0, 'rgba(6,30,22,0.42)'], [1, 'rgba(6,30,22,0)']], 4);

    // 흙 무늬 한 장 (구역 크기로 되풀이)
    const d = canvas(CPX, CPX, true);
    const rnd = seededRng(77);
    const path = this.dirtSheet();
    for (let y = 0; y < CPX; y += PX) {
      for (let x = 0; x < CPX; x += PX) {
        const varied = rnd() < 0.35;
        d.g.drawImage(path, varied ? (1 + Math.floor(rnd() * 2)) * PX : PX, (varied ? 5 : 3) * PX, PX, PX, x, y, PX, PX);
      }
    }
    this.dirtImg = d.c;
    this.dirtPx = d.g.getImageData(0, 0, CPX, CPX).data;
    this.noise = Float32Array.from({ length: 4096 }, () => rnd());
    this.waterTex = this.waterSheet();
    this.fillMasks();
    if (!settings.lowFx) this.air();
    return this;
  }

  protected dirtSheet(): CanvasImageSource {
    return this.art.src('dirt');
  }
  protected waterSheet(): CanvasImageSource {
    return this.art.src('watergrass');
  }
  /** 구름 그림자 */
  protected air() {
    for (let i = 0; i < 4; i++) this.drift.push({ img: this.scene.add.image(0, 0, 'lpc-cloud').setScale(1.1 + (i % 2) * 0.4).setAlpha(0.42).setDepth(8500), x: i * 230, y: i * 310, vx: 0.006 });
  }

  // ---------- 칸 ----------

  /** 지도 밖은 가장자리 칸이 이어진 것으로 본다 */
  protected at(x: number, y: number): string {
    return tileAt(this.map, Phaser.Math.Clamp(x, 0, this.W - 1), Phaser.Math.Clamp(y, 0, this.H - 1));
  }
  private idx(x: number, y: number) {
    return (Phaser.Math.Clamp(y, -12, this.H + 11) + 12) * (this.W + 4) + Phaser.Math.Clamp(x, -2, this.W + 1) + 2;
  }
  protected isDirt = (x: number, y: number) => this.dirt[this.idx(x, y)] === 1;
  protected isWater = (x: number, y: number) => this.water[this.idx(x, y)] === 1;
  protected readonly size = CHUNK;
  protected inCliff(x: number, y: number) {
    return this.cliffs.some((c) => x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1);
  }
  protected nearCliff(x: number, y: number) {
    return this.cliffs.some((c) => x >= c.x0 - 1 && x <= c.x1 + 1 && y >= c.y0 && y <= c.y1 + 4);
  }
  protected rng(x: number, y: number, salt: number) {
    return seededRng((Math.imul(x + 911, 73856093) ^ Math.imul(y + 577, 19349663) ^ Math.imul(salt, 83492791)) >>> 0);
  }

  /** 길이 아닌데도 흙인 칸 (늪의 진흙) */
  protected mud(_x: number, _y: number) {
    return false;
  }

  /** 길가의 풀 칸이 흙으로 해어졌나 */
  protected frayed(x: number, y: number) {
    return '.,'.includes(this.at(x, y)) && (this.at(x - 1, y) === ':' || this.at(x + 1, y) === ':') && this.rng(x, y, 1)() < 0.38;
  }

  private fillMasks() {
    const { map, W, H } = this;
    this.dirt.fill(0);
    this.water.fill(0);
    for (let y = -12; y < H + 12; y++) {
      for (let x = -2; x < W + 2; x++) {
        const c = this.at(x, y);
        const near = '567890'.includes(c) || 'acdenqp'.includes(c) ? [this.at(x - 1, y), this.at(x + 1, y), this.at(x, y - 1)].includes(':') : false;
        const atCave = y > 0 && !'OQ'.includes(c) && 'OQ'.includes(this.at(x, y - 1));
        if (c === ':' || near || atCave || (map.exits[c] && !'OQ'.includes(c))) this.dirt[this.idx(x, y)] = 1;
        else if (this.mud(x, y)) this.dirt[this.idx(x, y)] = 1;
        else if (this.frayed(x, y)) this.dirt[this.idx(x, y)] = 1;
        if (c === '~' || c === '=') this.water[this.idx(x, y)] = 1;
      }
    }
  }

  // ---------- 구역 ----------

  /** 화면이 비추는 범위 (지도 끝에서는 카메라가 멈춘다) */
  view(px: number, py: number, pad: number) {
    const cam = this.scene.cameras.main;
    const w = this.scene.scale.width / cam.zoom / 2;
    const h = this.scene.scale.height / cam.zoom / 2;
    const cx = Phaser.Math.Clamp(px, Math.min(w, this.W * CW), Math.max(w, this.W * TILE - w));
    const cy = Phaser.Math.Clamp(py, h - 48, Math.max(h - 48, this.H * TILE - h + 90));
    return { x0: cx - w - pad, x1: cx + w + pad, y0: cy - h - pad, y1: cy + h + pad };
  }

  /** 이 자리의 구역이 만들어져 있나 (충돌 상자가 있어야 몬스터를 둔다) */
  has(x: number, y: number) {
    return this.chunks.has(`${Math.floor(x / CW)},${Math.floor(y / CW)}`);
  }

  /** 필요한 구역을 만들고, 먼 구역을 지운다. all 이면 바닥까지 한 번에 */
  sync(px: number, py: number, all = false) {
    const far = this.view(px, py, DROP_PAD);
    for (const [k, c] of this.chunks) {
      if ((c.cx + 1) * CW < far.x0 || c.cx * CW > far.x1 || (c.cy + 1) * CW < far.y0 || c.cy * CW > far.y1) this.drop(k, c);
    }
    const v = this.view(px, py, LOAD_PAD);
    const want: [number, number, number][] = [];
    for (let cy = Math.max(-1, Math.floor(v.y0 / CW)); cy <= Math.min(Math.ceil(this.H / CHUNK), Math.floor(v.y1 / CW)); cy++) {
      for (let cx = Math.max(0, Math.floor(v.x0 / CW)); cx <= Math.min(Math.ceil(this.W / CHUNK) - 1, Math.floor(v.x1 / CW)); cx++) {
        if (!this.chunks.has(`${cx},${cy}`)) want.push([cx, cy, Math.hypot((cx + 0.5) * CW - px, (cy + 0.5) * CW - py)]);
      }
    }
    want.sort((a, b) => a[2] - b[2]);
    // 물체를 세우는 일도 한 프레임에 한 구역씩
    for (const [cx, cy] of all ? want : want.slice(0, 1)) this.load(cx, cy);
    const until = performance.now() + BUDGET;
    const jobs = [...this.chunks.values()].filter((c) => c.job).sort((a, b) => Math.hypot((a.cx + 0.5) * CW - px, (a.cy + 0.5) * CW - py) - Math.hypot((b.cx + 0.5) * CW - px, (b.cy + 0.5) * CW - py));
    for (const c of jobs) {
      while (c.job && (all || performance.now() < until)) if (c.job.next().done) c.job = null;
      if (!all && performance.now() >= until) break;
    }
  }

  private culledAt = { x: -1e9, y: -1e9, n: -1 };
  /** 화면 밖 물체는 그리지 않는다. 조금(16px) 움직였거나 구역이 바뀌었을 때만 다시 가린다 */
  private cull(px: number, py: number) {
    const at = this.culledAt;
    let n = 0;
    for (const c of this.chunks.values()) n += c.objs.length;
    if (n === at.n && Math.abs(px - at.x) < 16 && Math.abs(py - at.y) < 16) return;
    this.culledAt = { x: px, y: py, n };
    const v = this.view(px, py, 48);
    const cam = this.scene.cameras.main.id;
    for (const c of this.chunks.values()) {
      for (const o of c.objs as Phaser.GameObjects.Image[]) {
        const w = o.displayWidth ?? 0;
        const h = o.displayHeight ?? 0;
        // visible 은 물체마다 따로 쓰므로 카메라 거르개로 가린다
        o.cameraFilter = o.x + w < v.x0 || o.x - w > v.x1 || o.y + h < v.y0 || o.y - h > v.y1 ? cam : 0;
      }
    }
  }

  private load(cx: number, cy: number) {
    const slot = this.free.pop() ?? this.slots++;
    const c: Chunk = { cx, cy, objs: [], trees: [], moving: [], pulses: [], slot, job: null };
    this.chunks.set(`${cx},${cy}`, c);
    this.props(c);
    c.job = this.paint(c);
    this.onLoad(c);
  }

  /** 지도의 글자가 바뀌었다 (눈이 녹았다): 그 둘레의 구역을 새로 만든다 */
  remake(x: number, y: number, r: number, px: number, py: number) {
    this.fillMasks();
    for (const [k, c] of this.chunks) if ((c.cx + 1) * CHUNK >= x - r && c.cx * CHUNK <= x + r && (c.cy + 1) * CHUNK >= y - r && c.cy * CHUNK <= y + r) this.drop(k, c);
    this.sync(px, py, true);
  }

  private drop(key: string, c: Chunk) {
    this.chunks.delete(key);
    this.onDrop(c);
    for (const o of c.objs) o.destroy();
    this.free.push(c.slot);
  }

  // ---------- 바닥 ----------

  private *paint(chunk: Chunk): Generator<void> {
    const { scene } = this;
    const key = `${GROUND}${chunk.slot}`;
    const tex = scene.textures.exists(key) ? (scene.textures.get(key) as Phaser.Textures.CanvasTexture) : scene.textures.createCanvas(key, CPX, CPX)!;
    const g = tex.context;
    g.imageSmoothingEnabled = false;
    const X = chunk.cx * CHUNK;
    const Y = chunk.cy * CHUNK;
    const each: Each = (pad, fn) => {
      for (let y = Y - pad; y < Y + CHUNK + pad; y++) for (let x = X - pad; x < X + CHUNK + pad; x++) fn(x, y, (x - X) * PX, (y - Y) * PX);
    };
    yield* this.draw(g, X, Y, each);
    tex.refresh();
    const img = scene.add.image(chunk.cx * CW, chunk.cy * CW, key).setOrigin(0, 0).setScale(K).setDepth(0);
    chunk.objs.push(img);
  }

  /** 띄엄띄엄 놓인 얼룩: S px 마다 하나씩, 자리와 크기를 뽑아 준다 */
  protected blots(X: number, Y: number, S: number, reach: number, salt: number, fn: (x: number, y: number, r: Rnd) => void) {
    const ox = X * PX;
    const oy = Y * PX;
    for (let sy = Math.floor((oy - reach) / S); sy * S < oy + CPX + reach; sy++) {
      for (let sx = Math.floor((ox - reach) / S); sx * S < ox + CPX + reach; sx++) {
        const r = this.rng(sx, sy, salt);
        const x = (sx + r()) * S - ox;
        fn(x, (sy + r()) * S - oy, r);
      }
    }
  }

  /** 구역 하나의 바닥 (X, Y 는 왼쪽 위 칸) */
  protected *draw(g: CanvasRenderingContext2D, X: number, Y: number, each: Each): Generator<void> {
    const { art } = this;
    const ox = X * PX;
    const oy = Y * PX;
    const grass = art.src('grass');
    each(0, (x, y, dx, dy) => {
      const r = this.rng(x, y, 2);
      if (r() < 0.3) g.drawImage(grass, Math.floor(r() * 3) * PX, 5 * PX, PX, PX, dx, dy, PX, PX);
      else g.drawImage(grass, PX, 3 * PX, PX, PX, dx, dy, PX, PX);
    });
    // 물은 햇볕보다 먼저: 물가의 풀빛이 둘레와 이어지게
    const water = this.waterTex;
    each(0, (x, y, dx, dy) => {
      if (this.isWater(x, y)) art.autoTile(g, water, this.isWater, x, y, dx, dy);
    });
    yield;
    // 햇볕이 드는 곳과 그늘진 곳
    this.blots(X, Y, 176, 200, 3, (x, y, r) => {
      const rad = 60 + r() * 130;
      g.drawImage(r() < 0.7 ? this.light : this.shade, x - rad, y - rad, rad * 2, rad * 2);
    });
    yield;
    yield* this.road(g, X, Y);
    this.bridges(g, each);
    yield;
    // 숲 바닥 그늘
    each(1, (x, y, dx, dy) => {
      if (this.at(x, y) === 'T') g.drawImage(this.wood, dx - 24, dy - 24);
    });
    yield;
    yield* this.cover(g, X, Y, each);
    this.drawCliffs(g, ox, oy);
  }

  /** 풀밭 위에 얹는 것: 꽃 · 연잎 */
  protected *cover(g: CanvasRenderingContext2D, X: number, Y: number, each: Each): Generator<void> {
    each(1, (x, y, dx, dy) => this.flower(g, x, y, dx, dy));
    yield;
    this.lilies(g, X, Y, X * PX, Y * PX);
  }

  protected bridges(g: CanvasRenderingContext2D, each: Each) {
    const bridge = this.art.src('bridges');
    each(1, (x, y, dx, dy) => {
      if (this.at(x, y) !== '=' || y < 0 || y >= this.H) return;
      const sx = this.at(x - 1, y) !== '=' ? 128 : 160;
      g.drawImage(bridge, sx, 134, PX, PX, dx, dy, PX, PX);
      if (this.at(x, y - 1) !== '=') g.drawImage(bridge, sx, 134, PX, 14, dx, dy - 14, PX, 14);
      if (this.at(x, y + 1) !== '=') {
        g.fillStyle = 'rgba(0,0,0,0.3)';
        g.fillRect(dx, dy + PX + 12, PX, 5);
        g.drawImage(bridge, sx, 176, PX, 16, dx, dy + PX - 2, PX, 16);
      }
    });
  }

  /** 흙길: 칸 네 개가 만나는 자리마다, 모두 흙이면 그대로 붙이고 가장자리만 픽셀로 다듬는다 */
  private *road(g: CanvasRenderingContext2D, X: number, Y: number): Generator<void> {
    const at = (a: number, b: number) => this.noise[((b & 63) << 6) | (a & 63)];
    const noise = (x: number, y: number) => {
      const ix = Math.floor(x);
      const iy = Math.floor(y);
      const fx = x - ix;
      const fy = y - iy;
      return (at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy;
    };
    const H = PX / 2;
    const mod = (v: number) => ((v % CPX) + CPX) % CPX;
    let edge = 0;
    for (let iy = Y - 1; iy < Y + CHUNK; iy++) {
      for (let ix = X - 1; ix < X + CHUNK; ix++) {
        const a = this.isDirt(ix, iy) ? 1 : 0;
        const b = this.isDirt(ix + 1, iy) ? 1 : 0;
        const c = this.isDirt(ix, iy + 1) ? 1 : 0;
        const d = this.isDirt(ix + 1, iy + 1) ? 1 : 0;
        const n = a + b + c + d;
        if (!n) continue;
        // 네 칸 한가운데를 중심으로 한 32×32 자리
        const wx = ix * PX + H;
        const wy = iy * PX + H;
        const image = n < 4 ? this.tmp.g.createImageData(PX, PX) : null;
        if (!image) {
          // 되풀이 무늬의 이음매에 걸치므로 넷으로 나눠 붙인다
          for (const qy of [0, H]) for (const qx of [0, H]) g.drawImage(this.dirtImg, mod(wx + qx), mod(wy + qy), H, H, wx + qx - X * PX, wy + qy - Y * PX, H, H);
          continue;
        }
        const out = image.data;
        for (let y = 0; y < PX; y++) {
          const fy = y / PX;
          for (let x = 0; x < PX; x++) {
            const fx = x / PX;
            const base = (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
            if (base < 0.1) continue;
            const v = base - 0.44 + (noise((wx + x) / 15, (wy + y) / 15) - 0.5) * 0.42 + (noise((wx + x) / 4, (wy + y) / 4 + 9) - 0.5) * 0.26;
            if (v <= -0.035) continue;
            const o = (y * PX + x) * 4;
            if (v < 0) {
              out[o] = 44;
              out[o + 1] = 60;
              out[o + 2] = 26;
              out[o + 3] = 110;
              continue;
            }
            const s = (mod(wy + y) * CPX + mod(wx + x)) * 4;
            // 가장자리로 갈수록 젖은 흙빛
            const k = v < 0.045 ? 0.62 : v < 0.1 ? 0.78 : v < 0.16 ? 0.9 : 1;
            out[o] = this.dirtPx[s] * k;
            out[o + 1] = this.dirtPx[s + 1] * (k < 1 ? k - 0.04 : 1);
            out[o + 2] = this.dirtPx[s + 2] * (k < 1 ? k - 0.05 : 1);
            out[o + 3] = 255;
          }
        }
        this.tmp.g.putImageData(image, 0, 0);
        g.drawImage(this.tmp.c, wx - X * PX, wy - Y * PX);
        if (++edge % 12 === 0) yield;
      }
    }
    yield;
  }

  private static readonly PETALS = [['#fff6d8', '#f2b632'], ['#ff9fb6', '#fff2b0'], ['#a9c8ff', '#fff7c8'], ['#ffd84f', '#c56a18']];

  /** 작은 꽃과 풀포기 */
  private flower(g: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number) {
    const c = this.at(x, y);
    if (y < 0 || y >= this.H || SOLID.has(c) || this.isDirt(x, y) || this.isWater(x, y)) return;
    const rnd = this.rng(x, y, 4);
    const n = c === ',' ? 7 : rnd() < 0.13 ? 2 + Math.floor(rnd() * 3) : 0;
    if (!n) return;
    const [petal, core] = OpenWorld.PETALS[Math.floor(rnd() * 4)];
    const spread = c === ',' ? 44 : 26;
    for (let i = 0; i < n; i++) {
      const px = Math.round(dx + 16 + (rnd() - 0.5) * spread);
      const py = Math.round(dy + 16 + (rnd() - 0.5) * spread);
      g.fillStyle = '#1c5a26';
      g.fillRect(px, py + 2, 1, 4);
      g.fillStyle = 'rgba(10,40,20,0.4)';
      g.fillRect(px - 2, py + 5, 5, 1);
      g.fillStyle = petal;
      g.fillRect(px - 1, py - 1, 3, 3);
      g.fillRect(px, py - 2, 1, 5);
      g.fillRect(px - 2, py, 5, 1);
      g.fillStyle = core;
      g.fillRect(px, py, 1, 1);
    }
  }

  /** 못에 뜬 연잎 (강에는 두지 않는다) */
  protected lilies(g: CanvasRenderingContext2D, X: number, Y: number, ox: number, oy: number) {
    for (const p of this.map.open?.places ?? []) {
      if (p.id !== 'pond' && p.id !== 'king') continue;
      for (let y = Math.max(Y - 1, p.y - p.r); y <= Math.min(Y + CHUNK, p.y + p.r); y++) {
        for (let x = Math.max(X - 1, p.x - p.r); x <= Math.min(X + CHUNK, p.x + p.r); x++) {
          const r = this.rng(x, y, 5);
          if (!this.isWater(x, y) || r() > 0.3) continue;
          const f = this.scene.textures.getFrame('lpc-forest', r() < 0.5 ? 'lily0' : 'lily1');
          g.drawImage(f.source.image as HTMLImageElement, f.cutX, f.cutY, f.cutWidth, f.cutHeight, x * PX - ox + 2, y * PX - oy + 4, f.cutWidth, f.cutHeight);
        }
      }
    }
  }

  protected drawCliffs(g: CanvasRenderingContext2D, ox: number, oy: number) {
    const m = this.art.src('mountains');
    const put = (c: number, r: number, x: number, y: number, h = PX) => g.drawImage(m, c * PX, r * PX, PX, h, x * PX - ox, y * PX - oy, PX, h);
    for (const cl of this.cliffs) {
      if ((cl.x1 + 1) * PX < ox || cl.x0 * PX > ox + CPX || (cl.y1 + 3) * PX < oy || (cl.y1 - 3) * PX > oy + CPX) continue;
      const lip = cl.y1 - 1;
      for (let x = cl.x0; x <= cl.x1; x++) {
        const c = x === cl.x0 ? 5 : x === cl.x1 ? 7 : 6;
        put(c, 0, x, lip - 1);
        put(c, 2, x, lip);
        put(c, 3, x, cl.y1);
        put(c, 4, x, cl.y1 + 1, 12);
      }
      cl.caves.forEach((x, i) => {
        put(1 + Math.min(i, 1), 5, x, lip);
        put(1 + Math.min(i, 1), 6, x, lip + 1);
        put(1 + Math.min(i, 1), 7, x, lip + 2, 12);
      });
    }
  }

  // ---------- 서 있는 것 ----------

  private props(chunk: Chunk) {
    const add: Keep = (o) => {
      chunk.objs.push(o);
      return o;
    };
    this.stand(chunk, add);
    this.placed(chunk, add);
  }

  /** 나무 · 바위 · 물결 */
  protected stand(chunk: Chunk, add: Keep) {
    const { scene, H } = this;
    const isTree = (x: number, y: number) => this.at(x, y) === 'T';
    for (let y = chunk.cy * CHUNK; y < (chunk.cy + 1) * CHUNK; y++) {
      for (let x = chunk.cx * CHUNK; x < (chunk.cx + 1) * CHUNK; x++) {
        const c = this.at(x, y);
        if (!'TRB~'.includes(c)) continue;
        const cx = x * TILE + TILE / 2;
        const by = y * TILE + TILE;
        const rnd = this.rng(x, y, 6);
        if (c === 'T' && !this.nearCliff(x, y)) {
          const lone = !isTree(x - 1, y) && !isTree(x + 1, y) && !isTree(x, y - 1) && !isTree(x, y + 1);
          if (!lone && (x + y) % 2 !== 0) continue;
          // 지도 맨 아래는 낮은 덤불로: 출구를 가리지 않게
          if (!lone && y >= H - 1 && y <= H) {
            add(scene.add.image(cx + (rnd() - 0.5) * 5, by, 'lpc-shrub').setOrigin(0.5, 0.86).setScale(K * 1.15).setDepth(by));
            continue;
          }
          const pine = rnd() < (lone ? 0.25 : 0.42);
          const jx = lone ? 0 : (rnd() - 0.5) * 6;
          const jy = lone ? 0 : (rnd() - 0.5) * 3;
          const t = add(
            scene.add
              .image(cx + jx, by + jy, `lpc-tree${(pine ? 2 : 0) + (rnd() < 0.5 ? 0 : 1)}`)
              .setOrigin(0.5, 126 / 136)
              .setScale(rnd() < 0.5 ? K : -K, K)
              .setDepth(by + jy)
              .setTint([0xffffff, 0xeaf2e0, 0xdfe9d6, 0xfff2d2][Math.floor(rnd() * 4)]),
          );
          chunk.trees.push({ img: t, cx: t.x, half: 24, tall: 58 });
        } else if (y < 0 || y >= H) {
          continue;
        } else if (c === 'R' && !this.inCliff(x, y)) {
          add(scene.add.image(cx, by, this.nearCliff(x, y) ? 'lpc-boulder' : 'lpc-rock').setOrigin(0.5, 0.94).setScale(K * 1.12).setDepth(by));
        } else if (c === 'B') {
          add(scene.add.image(cx, by, 'lpc-bush').setOrigin(0.5, 0.86).setScale(K).setDepth(by));
        } else if (c === '~' && !settings.lowFx && rnd() < 0.45) {
          const up = this.isWater(x, y - 1);
          if (up === this.isWater(x, y + 1)) continue;
          const wave = add(scene.add.image(cx, by - TILE / 2 + (up ? -3 : 3), 'lpc-wave').setScale(K).setCrop(0, 10, 32, 12).setDepth(0.5).setAlpha(0));
          const tw = scene.tweens.add({ targets: wave, alpha: 0.75, x: cx + 4, duration: 1100 + rnd() * 900, delay: rnd() * 2200, yoyo: true, repeat: -1, repeatDelay: 500 + rnd() * 1500, ease: 'Sine.easeInOut' });
          wave.once('destroy', () => tw.remove());
        }
      }
    }
  }

  /** 소품 그림의 이름 */
  protected propLook(atlas: string, frame: string): { tex: string; frame: string | undefined } {
    return { tex: `lpc-${atlas}`, frame };
  }

  /** 지도에 손으로 놓은 소품 */
  protected placed(chunk: Chunk, add: Keep) {
    const { scene } = this;
    for (const p of this.propsAt.get(`${chunk.cx},${chunk.cy}`) ?? []) {
      const cx = (p.x + p.w / 2) * TILE;
      const bottom = (p.y + 1) * TILE;
      const flat = this.at(p.x, p.y) !== 'Y';
      const look = this.propLook(p.atlas, p.frames ? `${p.tex}0` : p.tex);
      const img = add(scene.add.image(cx, bottom + 1, look.tex, look.frame).setOrigin(0.5, 1).setScale(K).setDepth(flat ? 0.6 : bottom));
      if (p.tall) chunk.trees.push({ img, cx, half: img.displayWidth / 2, tall: img.displayHeight });
      if (!p.frames) continue;
      const glow = p.glow && !settings.lowFx ? add(scene.add.image(cx, bottom - 8, 'glow').setTint(p.glow).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.3).setDepth(bottom + 1)) : null;
      chunk.moving.push({ img, p, glow });
    }
  }

  // ---------- 매 프레임 ----------

  /** 깜박이고 떠다니는 것 */
  protected lively(time: number) {
    for (const c of this.chunks.values()) for (const p of c.pulses) p.img.setAlpha(p.base + p.amp * Math.sin(time * p.speed + p.seed));
  }

  update(delta: number, px: number, py: number) {
    this.sync(px, py);
    this.cull(px, py);
    this.lively(this.scene.time.now);
    const time = this.scene.time.now;
    // 구름 · 안개는 플레이어 둘레를 돌며 흐른다
    const span = 760;
    const wrap = (v: number, mid: number) => mid - span / 2 + ((((v - mid + span / 2) % span) + span) % span);
    for (const d of this.drift) {
      d.img.setPosition(wrap(d.x + time * d.vx, px), wrap(d.y, py));
      if (d.pulse) d.img.setAlpha(d.pulse[0] + d.pulse[1] * Math.sin(time * 0.0006 + d.x));
    }
    for (const c of this.chunks.values()) {
      for (const m of c.moving) {
        const f = `${m.p.tex}${Math.floor((time * (m.p.fps ?? 6)) / 1000 + m.p.x) % m.p.frames!}`;
        const look = this.propLook(m.p.atlas, f);
        if (look.frame === undefined ? m.img.texture.key !== look.tex : m.img.frame.name !== f) m.img.setTexture(look.tex, look.frame);
        m.glow?.setAlpha(0.27 + 0.07 * Math.sin(time * 0.006 + m.p.x));
      }
      for (const t of c.trees) {
        const { img } = t;
        const hides = img.depth > py && img.depth - py < t.tall && Math.abs(t.cx - px) < t.half;
        const to = hides ? 0.38 : 1;
        if (img.alpha !== to) img.setAlpha(Math.abs(img.alpha - to) < 0.03 ? to : Phaser.Math.Linear(img.alpha, to, Math.min(1, delta * 0.012)));
      }
    }
  }
}
