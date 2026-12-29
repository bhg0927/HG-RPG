import Phaser from 'phaser';
import { TILE } from '../config';
import { tileAt, type MapDef } from '../data/maps';
import { MINE_PROPS, type TownProp } from '../data/town';
import { settings } from '../input/controls';
import { seededRng } from '../systems/loot';
import { mineTex } from './lpcMineCute';

/**
 * 바위 동굴의 새 그림 (버려진 광산 · 무쇠 채굴장).
 * X 바위 · w 바닥 · P 나무 기둥 · r h 선로 · Y 소품을 보고 바위 벽, 버팀목, 등불, 수정을 알아서 놓는다.
 * 그림 조각은 public/assets/lpc/mine.png
 */
const PX = 32;
const K = TILE / PX;
const ATLAS = 'lpc-mine';

type At = (x: number, y: number) => string | undefined;
/** 그릴 칸의 범위 */
interface Area {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export function preloadMine(scene: Phaser.Scene) {
  scene.load.atlas(ATLAS, 'assets/lpc/mine.png', 'assets/lpc/mine.json');
}

export const MINE_KEYS = [ATLAS];

export function isMine(map: MapDef) {
  return map.id === 'mine' || map.id === 'quarry';
}

/** 바위 윗면: 검은 속 + 둘레의 밝은 턱 (roof = 윗면이 있는 칸) */
export function drawRoof(g: CanvasRenderingContext2D, scene: Phaser.Scene, W: number, H: number, pad: { top: number; bottom: number }, roof: (x: number, y: number) => boolean) {
  const f = scene.textures.getFrame(mineTex(scene), 'roof');
  const inner = scene.textures.getFrame(mineTex(scene), 'inner');
  const img = f.source.image as HTMLImageElement;
  const Q = PX / 2;
  for (let y = -pad.top; y < H + pad.bottom; y++) {
    for (let x = 0; x < W; x++) {
      if (!roof(x, y)) continue;
      for (const qy of [0, 1]) {
        for (const qx of [0, 1]) {
          const h = roof(x + (qx ? 1 : -1), y);
          const v = roof(x, y + (qy ? 1 : -1));
          const d = roof(x + (qx ? 1 : -1), y + (qy ? 1 : -1));
          const sx = h && v && !d ? inner.cutX + qx * PX + qx * Q : f.cutX + (h ? 1 : qx * 2) * PX + qx * Q;
          const sy = h && v && !d ? inner.cutY + qy * PX + qy * Q : f.cutY + (v ? 1 : qy * 2) * PX + qy * Q;
          g.drawImage(img, sx, sy, Q, Q, x * PX + qx * Q, (y + pad.top) * PX + qy * Q, Q, Q);
        }
      }
    }
  }
}

/** 벽에 박힌 광석 알갱이 */
export function vein(g: CanvasRenderingContext2D, cx: number, cy: number, rnd: () => number) {
  const [dark, mid, light] = [['#5a3410', '#d89a30', '#ffe08a'], ['#1e3a70', '#5a9af0', '#d0f0ff'], ['#3a3238', '#a8a0a8', '#f0e8ec']][Math.floor(rnd() * 3)];
  const n = 4 + Math.floor(rnd() * 5);
  for (let i = 0; i < n; i++) {
    const x = Math.round(cx + (rnd() - 0.5) * 24);
    const y = Math.round(cy + (rnd() - 0.5) * 26);
    const s = 2 + Math.floor(rnd() * 3);
    g.fillStyle = dark;
    g.fillRect(x - 1, y, s + 2, s + 1);
    g.fillStyle = mid;
    g.fillRect(x, y, s, s);
    g.fillStyle = light;
    g.fillRect(x, y, Math.max(1, s - 2), 1);
  }
}

/** 선로의 방향 (함정 칸은 이웃을 따른다) */
function railDir(at: At, x: number, y: number): 'h' | 'v' | null {
  const c = at(x, y);
  if (c === 'h') return 'h';
  if (c === 'r') return 'v';
  if (c !== 'x') return null;
  if (at(x - 1, y) === 'h' || at(x + 1, y) === 'h') return 'h';
  return at(x, y - 1) === 'r' || at(x, y + 1) === 'r' ? 'v' : null;
}

export function rails(g: CanvasRenderingContext2D, scene: Phaser.Scene, map: MapDef, area: Area, Y: (y: number) => number) {
  const at = (x: number, y: number) => tileAt(map, x, y);
  const exit = (x: number, y: number) => !!map.exits[map.rows[y]?.[x] ?? ''];
  for (let y = area.y0; y <= area.y1; y++) {
    for (let x = area.x0; x <= area.x1; x++) {
      const d = railDir(at, x, y);
      if (!d) continue;
      const n = (x * 5 + y * 3) % 7;
      putMine(g, scene, `rail${d}${n === 0 ? 2 : n === 3 ? 1 : 0}`, x * PX, Y(y));
      // 방 안쪽으로 몇 칸 더 이어지다가 끊긴다
      for (const s of [-1, 1]) {
        for (let i = 1; i <= 3; i++) {
          const nx = d === 'h' ? x + s * i : x;
          const ny = d === 'v' ? y + s * i : y;
          if (railDir(at, nx, ny) || 'XPY'.includes(at(nx, ny)) || exit(nx, ny)) break;
          g.globalAlpha = 1.05 - i * 0.22;
          putMine(g, scene, `rail${d}${i === 1 ? 0 : i === 2 ? 1 : 2}`, nx * PX, Y(ny));
          g.globalAlpha = 1;
        }
      }
    }
  }
}

/** 밟을 수 있는 자국: 뼈 · 돌 부스러기 · 광석 가루 */
export function litter(g: CanvasRenderingContext2D, scene: Phaser.Scene, map: MapDef, area: Area, Y: (y: number) => number, rndAt: (x: number, y: number) => () => number) {
  for (let y = area.y0; y <= area.y1; y++) {
    for (let x = area.x0; x <= area.x1; x++) {
      const rnd = rndAt(x, y);
      const c = tileAt(map, x, y) ?? 'X';
      const r = rnd();
      const jx = x * PX + (rnd() - 0.5) * 12;
      const jy = Y(y) + (rnd() - 0.5) * 12;
      if ('XPYrhx'.includes(c) || map.exits[c]) continue;
      if (r < 0.018) putMine(g, scene, 'bones', jx, jy);
      else if (r < 0.026) putMine(g, scene, 'helm', jx, jy);
      else if (r < 0.04) putMine(g, scene, 'chunks', jx - 16, jy);
      else if (r < 0.3) {
        for (let i = 0; i < 4; i++) {
          const px = Math.round(jx + rnd() * 28);
          const py = Math.round(jy + rnd() * 28);
          const s = 2 + Math.floor(rnd() * 3);
          g.fillStyle = 'rgba(20,12,12,.5)';
          g.fillRect(px, py + s - 1, s + 1, 2);
          g.fillStyle = rnd() < 0.5 ? '#9a8878' : '#7c6a5e';
          g.fillRect(px, py, s, s);
          g.fillStyle = '#c0ae9a';
          g.fillRect(px, py, s - 1, 1);
        }
      }
    }
  }
}

export function mineExits(g: CanvasRenderingContext2D, scene: Phaser.Scene, map: MapDef, Y: (y: number) => number) {
  for (let y = 0; y < map.rows.length; y++) {
    const row = [...map.rows[y]];
    const first = row.findIndex((c) => !!map.exits[c]);
    if (first < 0) continue;
    const n = row.filter((c) => c === row[first]).length;
    const x = first * PX;
    const w = n * PX;
    if (row[first] === '>') {
      // 더 깊은 곳으로 내려가는 수직 굴
      putMine(g, scene, 'pit', x + w / 2 - 44, Y(y) + 16 - 45);
    } else if (y === map.rows.length - 1) {
      // 아래쪽 출구: 등불이 비치는 통로
      const grad = g.createLinearGradient(0, Y(y), 0, Y(y + 2));
      grad.addColorStop(0, 'rgba(255,190,110,.3)');
      grad.addColorStop(0.5, 'rgba(255,190,110,.12)');
      grad.addColorStop(1, 'rgba(0,0,0,.6)');
      g.fillStyle = grad;
      g.fillRect(x, Y(y), w, PX * 2);
      g.fillStyle = '#000';
      g.fillRect(x, Y(y + 2), w, PX * 6);
    } else {
      // 바깥으로 나가는 갱도 문: 안쪽이 환하다
      const top = Y(y) - 96;
      const cx = x + w / 2;
      putMine(g, scene, 'gate', cx - 48, top);
      const day = g.createLinearGradient(0, top + 24, 0, Y(y));
      day.addColorStop(0, '#6f8f96');
      day.addColorStop(1, '#dfeedd');
      g.fillStyle = day;
      g.beginPath();
      g.moveTo(cx - 30, top + 30);
      g.lineTo(cx, top + 21);
      g.lineTo(cx + 30, top + 30);
      g.lineTo(cx + 28, Y(y));
      g.lineTo(cx - 28, Y(y));
      g.closePath();
      g.fill();
      const beam = g.createLinearGradient(0, Y(y), 0, Y(y + 4));
      beam.addColorStop(0, 'rgba(214,238,226,.5)');
      beam.addColorStop(1, 'rgba(214,238,226,0)');
      g.fillStyle = beam;
      g.beginPath();
      g.moveTo(cx - 28, Y(y));
      g.lineTo(cx + 28, Y(y));
      g.lineTo(cx + 62, Y(y + 4));
      g.lineTo(cx - 32, Y(y + 4));
      g.closePath();
      g.fill();
    }
  }
}

/** 광산 조각 하나를 바닥 그림에 */
export function putMine(g: CanvasRenderingContext2D, scene: Phaser.Scene, name: string, x: number, y: number, sy = 0, h?: number) {
  const f = scene.textures.getFrame(mineTex(scene), name);
  const ch = h ?? f.cutHeight - sy;
  g.drawImage(f.source.image as HTMLImageElement, f.cutX, f.cutY + sy, f.cutWidth, ch, Math.round(x), Math.round(y), f.cutWidth, ch);
}

export class MineDecor {
  private readonly lamps: { img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image | null; seed: number }[] = [];
  private readonly gems: { glow: Phaser.GameObjects.Image; seed: number }[] = [];
  /** 불빛 자리 (그림 px): 바닥 그림에 빛 웅덩이를 남긴다 */
  private readonly lights: { x: number; y: number; r: number; blue?: boolean }[] = [];
  /** 벽 앞면이 차지한 칸 */
  private readonly faces = new Set<string>();
  private readonly W: number;
  private readonly H: number;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly map: MapDef,
    private readonly pad: { top: number; bottom: number },
    canvas: (key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => void,
    private readonly fade: (img: Phaser.GameObjects.Image, half: number, tall: number) => void,
  ) {
    this.H = map.rows.length;
    this.W = map.rows[0].length;
    for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) for (let i = 0; i < this.tall(x, y); i++) this.faces.add(`${x},${y - i}`);
    this.walls();
    this.objects();
    const cute = mineTex(scene) !== ATLAS;
    const key = `lpc-ground-${map.id}${cute ? '-cute' : ''}`;
    if (!scene.textures.exists(key)) canvas(key, this.W * PX, (this.H + pad.top + pad.bottom) * PX, (g) => this.ground(g));
    scene.add.image(0, -pad.top * TILE, key).setOrigin(0, 0).setScale(K).setDepth(0);
  }

  private at = (x: number, y: number) => tileAt(this.map, x, y);
  private solid = (x: number, y: number): boolean => {
    const c = this.map.rows[y]?.[x];
    if (c === undefined) return !(y >= this.H && this.map.exits[this.map.rows[this.H - 1][x]]); // 아래로 난 출구는 지도 밖까지 이어진다
    return c === 'X';
  };
  private exit = (x: number, y: number) => !!this.map.exits[this.map.rows[y]?.[x] ?? ''];

  /** 아래가 트인 벽의 앞면 높이(칸). 앞면이 아니면 0 */
  private tall(x: number, y: number): number {
    if (this.at(x, y) !== 'X' || y + 1 >= this.H || this.solid(x, y + 1)) return 0;
    let run = 1;
    while (run < 5 && this.solid(x, y - run)) run++;
    // 위쪽 방의 바닥과 맞닿으면 바위 윗면 한 칸을 남긴다
    return run >= 4 ? 3 : Math.max(1, run - 1);
  }

  private add(tex: string, cx: number, bottom: number, depth = bottom) {
    return this.scene.add.image(cx, bottom, mineTex(this.scene), tex).setOrigin(0.5, 1).setScale(K).setDepth(depth);
  }

  private glow(x: number, y: number, color: number, scale: number, depth: number) {
    if (settings.lowFx) return null;
    return this.scene.add.image(x, y, 'glow').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setScale(scale).setAlpha(0.3).setDepth(depth);
  }

  private lamp(cx: number, bottom: number, depth: number, floorY: number) {
    const img = this.add('lamp0', cx, bottom, depth);
    this.lamps.push({ img, glow: this.glow(cx, bottom - 6, 0xffa040, 1.7, depth + 0.1), seed: cx * 0.7 + bottom });
    this.lights.push({ x: cx / K, y: floorY / K, r: 165 });
  }

  private gem(cx: number, bottom: number, depth: number, big: boolean) {
    const glow = this.glow(cx, bottom - (big ? 12 : 6), 0x4aa0ff, big ? 1.6 : 1.1, depth + 0.1);
    if (glow) this.gems.push({ glow, seed: cx + bottom });
    this.lights.push({ x: cx / K, y: bottom / K + 8, r: big ? 110 : 75, blue: true });
  }

  /** 버팀목 세 칸이 들어갈 자리의 왼쪽 끝인가 */
  private frameAt = (x: number, y: number) => x % 7 === 3 && [0, 1, 2].every((i) => this.tall(x + i, y) === 3 && !this.exit(x + i, y + 1)) && this.tall(x - 1, y) > 0 && this.tall(x + 3, y) > 0;

  /** 벽 앞의 등불 · 수정 · 연장 (벽 칸 안이라 길을 막지 않는다) */
  private walls() {
    const rnd = seededRng(this.W * 71 + this.H * 3);
    for (let y = 0; y < this.H; y++) {
      for (let x = 0; x < this.W; x++) {
        const h = this.tall(x, y);
        const r = rnd();
        if (!h || this.exit(x, y + 1) || this.exit(x - 1, y + 1) || this.exit(x + 1, y + 1)) continue;
        const bottom = (y + 1) * TILE;
        const cx = x * TILE + TILE / 2;
        const rail = 'rh'.includes(this.at(x, y + 1));
        if (this.frameAt(x - 1, y)) {
          this.lamp(cx, bottom - 18, 0.8, bottom + 8);
          continue;
        }
        if (h < 3 && x % 5 === 2 && !rail) {
          this.lamp(cx, bottom - 12, 0.8, bottom + 8);
          continue;
        }
        if (this.frameAt(x, y) || this.frameAt(x - 2, y) || rail) continue;
        if (r < 0.13) {
          const big = r < 0.045;
          this.add(big ? 'crystal2' : r < 0.09 ? 'crystal0' : 'crystal1', cx, bottom + 1, 0.8);
          this.gem(cx, bottom, 0.8, big);
        } else if (r < 0.2) this.add(['pick0', 'pick2', 'shovel', 'shovelr'][Math.floor(rnd() * 4)], cx, bottom + 1, 0.8);
        else if (r < 0.3) this.add(`rock${Math.floor(rnd() * 6)}`, cx, bottom + 2, 0.8);
      }
    }
  }

  private objects() {
    for (let y = 0; y < this.H; y++) {
      for (let x = 0; x < this.W; x++) {
        // 골렘이 선 자리는 천장 틈으로 빛이 든다
        if (this.at(x, y) === 'L') this.lights.push({ x: x * PX + 16, y: y * PX + 40, r: 330 });
        if (this.at(x, y) !== 'P') continue;
        const cx = x * TILE + TILE / 2;
        const bottom = (y + 1) * TILE;
        const img = this.add('post', cx, bottom, bottom);
        this.fade(img, 9, img.displayHeight);
        this.lamp(cx, bottom - 20, bottom + 0.2, bottom + 4);
      }
    }
    for (const p of MINE_PROPS[this.map.id] ?? []) this.prop(p);
  }

  private prop(p: TownProp) {
    const cx = (p.x + (p.w ?? 1) / 2) * TILE;
    const bottom = (p.y + 1) * TILE;
    const img = this.add(p.tex, cx, bottom);
    if (img.displayHeight > 20) this.fade(img, img.displayWidth / 2 + 2, img.displayHeight);
    if (p.tex.startsWith('crystal') || p.tex === 'box2') this.gem(cx, bottom, bottom, p.tex === 'crystal2');
  }

  // ---------------------------------------------------------------------------
  // 바닥 그림 한 장
  // ---------------------------------------------------------------------------

  private ground(g: CanvasRenderingContext2D) {
    const { W, H, pad } = this;
    const rnd = seededRng(W * 97 + H * 29);
    const Y = (y: number) => (y + pad.top) * PX;
    const full = (H + pad.top + pad.bottom) * PX;
    g.fillStyle = '#000';
    g.fillRect(0, 0, W * PX, full);
    const cells = (fn: (x: number, y: number) => void) => {
      for (let y = -pad.top; y < H + pad.bottom; y++) for (let x = 0; x < W; x++) fn(x, y);
    };
    const open = (x: number, y: number) => !this.solid(x, y);

    cells((x, y) => open(x, y) && putMine(g, this.scene, 'floor', x * PX, Y(y)));
    // 흙먼지와 그늘 얼룩
    for (let i = 0; i < (W * H) / 9; i++) {
      const cx = rnd() * W * PX;
      const cy = Y(rnd() * H);
      const r = 26 + rnd() * 70;
      const c = rnd() < 0.55 ? '150,92,52' : '18,10,14';
      const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      grad.addColorStop(0, `rgba(${c},.3)`);
      grad.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = grad;
      g.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    const all = { x0: 0, x1: W - 1, y0: 0, y1: H - 1 };
    litter(g, this.scene, this.map, all, Y, () => rnd);
    rails(g, this.scene, this.map, all, Y);

    const shade = (x: number, y: number, w: number, h: number, a: number, dx: number, dy: number) => {
      const grad = g.createLinearGradient(dx < 0 ? x + w : x, y, dx > 0 ? x + w : x, dy ? y + h : y);
      grad.addColorStop(0, `rgba(10,4,6,${a})`);
      grad.addColorStop(1, 'rgba(10,4,6,0)');
      g.fillStyle = grad;
      g.fillRect(x, y, w, h);
    };
    cells((x, y) => {
      if (!open(x, y)) return;
      if (this.solid(x, y - 1)) shade(x * PX, Y(y), PX, 18, 0.55, 0, 1);
      if (this.solid(x - 1, y)) shade(x * PX, Y(y), 18, PX, 0.5, 1, 0);
      if (this.solid(x + 1, y)) shade((x + 1) * PX - 18, Y(y), 18, PX, 0.5, -1, 0);
    });

    // 벽 앞면: 모서리는 둥글게, 군데군데 나무 버팀목과 광맥
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const h = this.tall(x, y);
        if (!h) continue;
        const left = open(x - 1, y);
        const right = open(x + 1, y);
        let tex = left ? 'wall0' : right ? 'wall2' : 'wall1';
        for (const i of [0, 1, 2]) if (this.frameAt(x - i, y)) tex = `wood${i}`;
        putMine(g, this.scene, tex, x * PX, Y(y - h + 1), (3 - h) * PX, h * PX);
        if (tex.startsWith('wall') && rnd() < 0.3) vein(g, x * PX + 16, Y(y) - (h - 1.5) * 16, rnd);
      }
    }

    this.darkness(g, W * PX, full);

    drawRoof(g, this.scene, W, H, pad, (x, y) => x < 0 || x >= W || (this.solid(x, y) && !this.faces.has(`${x},${y}`)));
    mineExits(g, this.scene, this.map, Y);
  }

  private darkness(g: CanvasRenderingContext2D, w: number, h: number) {
    const dark = document.createElement('canvas');
    dark.width = w;
    dark.height = h;
    const q = dark.getContext('2d')!;
    const pool = (c: CanvasRenderingContext2D, l: { x: number; y: number }, r: number, stops: [number, string][]) => {
      const cy = l.y + this.pad.top * PX;
      const grad = c.createRadialGradient(l.x, cy, 0, l.x, cy, r);
      for (const [t, s] of stops) grad.addColorStop(t, s);
      c.fillStyle = grad;
      c.fillRect(l.x - r, cy - r, r * 2, r * 2);
    };
    q.fillStyle = mineTex(this.scene) === ATLAS ? 'rgba(14,6,18,.52)' : 'rgba(24,12,40,.4)';
    q.fillRect(0, 0, w, h);
    q.globalCompositeOperation = 'destination-out';
    for (const l of this.lights) pool(q, l, l.r, [[0, 'rgba(0,0,0,.95)'], [0.5, 'rgba(0,0,0,.5)'], [1, 'rgba(0,0,0,0)']]);
    g.drawImage(dark, 0, 0);
    for (const l of this.lights) {
      const c = l.blue ? '80,160,255' : '255,160,70';
      pool(g, l, l.r * 0.85, [[0, `rgba(${c},${l.blue ? 0.26 : 0.2})`], [1, `rgba(${c},0)`]]);
    }
  }

  update(time: number) {
    for (const l of this.lamps) {
      const f = `lamp${Math.floor(time / 140 + l.seed) % 4}`;
      if (l.img.frame.name !== f) l.img.setFrame(f);
      l.glow?.setAlpha(0.28 + 0.05 * Math.sin(time * 0.005 + l.seed) + 0.03 * Math.sin(time * 0.017 + l.seed));
    }
    for (const s of this.gems) s.glow.setAlpha(0.24 + 0.12 * Math.sin(time * 0.0018 + s.seed));
  }
}
