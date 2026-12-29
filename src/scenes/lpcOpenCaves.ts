import Phaser from 'phaser';
import { TILE } from '../config';
import { SOLID, tileAt } from '../data/maps';
import { settings } from '../input/controls';
import { softTexture } from './cute';
import { litter, mineExits, putMine, rails, vein } from './lpcMine';
import { mineTex } from './lpcMineCute';
import { canvas, type Chunk, CHUNK, CPX, type Each, K, type Keep, OpenWorld, PX, stamp } from './lpcOpen';
import { ashen, causeway, crack, crust, pebbles, volcanoExits } from './lpcVolcano';

const ATLAS = 'lpc-mine';

/** 바위 벽으로 둘러싸인 넓은 지도의 공통: 벽 앞면 · 윗면 · 그늘 */
abstract class OpenRock extends OpenWorld {
  /** 칸마다 벽 앞면의 높이 (0 = 앞면 아님) */
  private faceH!: Uint8Array;
  /** 벽 앞면이 덮은 칸 */
  private faced!: Uint8Array;
  protected sheet!: CanvasImageSource;

  override setup(): this {
    const { W, H } = this;
    this.faceH = new Uint8Array(W * H);
    this.faced = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const h = this.tall(x, y);
        this.faceH[y * W + x] = h;
        for (let i = 0; i < h && y - i >= 0; i++) this.faced[(y - i) * W + x] = 1;
      }
    }
    this.sheet = this.rockSheet();
    this.begin();
    return this;
  }
  /** 불빛 자리 따위를 미리 셈한다 */
  protected begin() {}
  protected rockSheet(): CanvasImageSource {
    return this.scene.textures.getFrame(mineTex(this.scene), 'roof').source.image as HTMLImageElement;
  }

  protected cell(x: number, y: number): string | undefined {
    return tileAt(this.map, x, y);
  }
  protected abstract solid(x: number, y: number): boolean;
  protected abstract tall(x: number, y: number): number;
  protected face(x: number, y: number) {
    return x < 0 || y < 0 || x >= this.W || y >= this.H ? 0 : this.faceH[y * this.W + x];
  }
  private roof = (x: number, y: number) => x < 0 || x >= this.W || (this.solid(x, y) && !(y >= 0 && y < this.H && this.faced[y * this.W + x]));

  protected tile(g: CanvasRenderingContext2D, name: string, dx: number, dy: number, sy = 0, h?: number) {
    const f = this.scene.textures.getFrame(mineTex(this.scene), name);
    const ch = h ?? f.cutHeight - sy;
    g.drawImage(this.sheet, f.cutX, f.cutY + sy, f.cutWidth, ch, dx, dy, f.cutWidth, ch);
  }

  /** 바위 윗면: 검은 속 + 둘레의 밝은 턱 */
  protected roofs(g: CanvasRenderingContext2D, each: Each) {
    const f = this.scene.textures.getFrame(mineTex(this.scene), 'roof');
    const inner = this.scene.textures.getFrame(mineTex(this.scene), 'inner');
    const Q = PX / 2;
    const { roof } = this;
    each(0, (x, y, dx, dy) => {
      if (!roof(x, y)) return;
      for (const qy of [0, 1]) {
        for (const qx of [0, 1]) {
          const h = roof(x + (qx ? 1 : -1), y);
          const v = roof(x, y + (qy ? 1 : -1));
          const nook = h && v && !roof(x + (qx ? 1 : -1), y + (qy ? 1 : -1));
          const sx = nook ? inner.cutX + qx * PX + qx * Q : f.cutX + (h ? 1 : qx * 2) * PX + qx * Q;
          const sy = nook ? inner.cutY + qy * PX + qy * Q : f.cutY + (v ? 1 : qy * 2) * PX + qy * Q;
          g.drawImage(this.sheet, sx, sy, Q, Q, dx + qx * Q, dy + qy * Q, Q, Q);
        }
      }
    });
  }

  /** 안쪽(아래 · 옆)으로 옅어지는 벽 그늘 */
  protected shades(g: CanvasRenderingContext2D, each: Each, sides: boolean, color: string, a: number) {
    const shade = (x: number, y: number, w: number, h: number, x0: number, y0: number, x1: number, y1: number) => {
      const grad = g.createLinearGradient(x0, y0, x1, y1);
      grad.addColorStop(0, `rgba(${color},${a})`);
      grad.addColorStop(1, `rgba(${color},0)`);
      g.fillStyle = grad;
      g.fillRect(x, y, w, h);
    };
    each(0, (x, y, dx, dy) => {
      if (this.solid(x, y)) return;
      if (this.solid(x, y - 1)) shade(dx, dy, PX, 20, 0, dy, 0, dy + 20);
      if (!sides) return;
      if (this.solid(x - 1, y)) shade(dx, dy, 18, PX, dx, 0, dx + 18, 0);
      if (this.solid(x + 1, y)) shade(dx + PX - 18, dy, 18, PX, dx + PX, 0, dx + PX - 18, 0);
    });
  }

  /** 출구 그림이 이 구역에 닿나 */
  protected nearExit(X: number, Y: number) {
    return this.exitCells.some(([x, y]) => x > X - 6 && x < X + CHUNK + 6 && y > Y - 6 && y < Y + CHUNK + 6);
  }
  private readonly exitCells: [number, number][] = this.map.rows.flatMap((r, y) => [...r].flatMap((c, x) => (this.map.exits[c] ? [[x, y] as [number, number]] : [])));

  protected override air() {}
}

interface Light {
  x: number;
  y: number;
  r: number;
  blue: boolean;
}

/** 넓은 버려진 광산: 어둠 속 등불과 수정, 선로 */
export class OpenMine extends OpenRock {
  private readonly lights: Light[] = [];
  /** 구역마다 벽에 거는 것 */
  private readonly walls = new Map<string, { tex: string; x: number; y: number; dy: number; lamp?: boolean; gem?: boolean }[]>();
  private readonly dark = canvas(CPX, CPX);
  private readonly hole = stamp(128, [[0, 'rgba(0,0,0,.95)'], [0.5, 'rgba(0,0,0,.5)'], [1, 'rgba(0,0,0,0)']]);
  private readonly warm = stamp(128, [[0, 'rgba(255,160,70,.2)'], [1, 'rgba(255,160,70,0)']]);
  private readonly cold = stamp(128, [[0, 'rgba(80,160,255,.26)'], [1, 'rgba(80,160,255,0)']]);
  private readonly dust = stamp(64, [[0, 'rgba(150,92,52,.3)'], [1, 'rgba(150,92,52,0)']]);
  private readonly soot = stamp(64, [[0, 'rgba(18,10,14,.3)'], [1, 'rgba(18,10,14,0)']]);
  private readonly lamps = new Set<{ img: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image | null; seed: number }>();

  protected override solid(x: number, y: number) {
    return (this.cell(x, y) ?? 'X') === 'X';
  }
  private isExit(x: number, y: number) {
    return !!this.map.exits[this.cell(x, y) ?? ''];
  }
  protected override tall(x: number, y: number) {
    if (this.cell(x, y) !== 'X' || y + 1 >= this.H || this.solid(x, y + 1)) return 0;
    let run = 1;
    while (run < 5 && this.solid(x, y - run)) run++;
    // 위쪽 방의 바닥과 맞닿으면 바위 윗면 한 칸을 남긴다
    return run >= 4 ? 3 : Math.max(1, run - 1);
  }
  /** 버팀목 세 칸이 들어갈 자리의 왼쪽 끝인가 */
  private frameAt(x: number, y: number) {
    return x % 7 === 3 && [0, 1, 2].every((i) => this.face(x + i, y) === 3 && !this.isExit(x + i, y + 1)) && this.face(x - 1, y) > 0 && this.face(x + 3, y) > 0;
  }

  /** 벽 앞의 등불 · 수정 · 연장, 기둥의 등불, 놓인 수정의 자리 */
  protected override begin() {
    const { W, H, lights } = this;
    const hang = (tex: string, x: number, y: number, dy: number, more = {}) => {
      const k = `${Math.floor(x / CHUNK)},${Math.floor(y / CHUNK)}`;
      this.walls.set(k, [...(this.walls.get(k) ?? []), { tex, x, y, dy, ...more }]);
    };
    const lit = (x: number, y: number, r: number, blue = false) => lights.push({ x: x * PX + 16, y: (y + 1) * PX + (blue ? 8 : 16), r, blue });
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (this.cell(x, y) === 'P') lit(x, y, 165);
        const h = this.face(x, y);
        if (!h || [-1, 0, 1].some((i) => this.isExit(x + i, y + 1))) continue;
        const rnd = this.rng(x, y, 20);
        const r = rnd();
        const rail = 'rh'.includes(this.cell(x, y + 1) ?? ' ');
        if (this.frameAt(x - 1, y) || (h < 3 && x % 5 === 2 && !rail)) {
          hang('lamp0', x, y, h < 3 ? -12 : -18, { lamp: true });
          lit(x, y, 165);
        } else if (this.frameAt(x, y) || this.frameAt(x - 2, y) || rail) continue;
        else if (r < 0.13) {
          const big = r < 0.045;
          hang(big ? 'crystal2' : r < 0.09 ? 'crystal0' : 'crystal1', x, y, 1, { gem: true });
          lit(x, y, big ? 110 : 75, true);
        } else if (r < 0.2) hang(['pick0', 'pick2', 'shovel', 'shovelr'][Math.floor(rnd() * 4)], x, y, 1);
        else if (r < 0.3) hang(`rock${Math.floor(rnd() * 6)}`, x, y, 2);
      }
    }
    for (const p of this.map.open!.props) {
      if (p.tex.startsWith('crystal')) lit(p.x, p.y, p.tex === 'crystal2' ? 110 : 75, true);
      if (p.tex === 'fire') lit(p.x, p.y, 230);
    }
  }

  protected override *draw(g: CanvasRenderingContext2D, X: number, Y: number, each: Each): Generator<void> {
    const { scene, map } = this;
    const abs = (fn: () => void) => {
      g.save();
      g.translate(-X * PX, -Y * PX);
      fn();
      g.restore();
    };
    const area = { x0: X - 1, x1: X + CHUNK, y0: Y - 1, y1: Y + CHUNK };
    const py = (y: number) => y * PX;
    g.fillStyle = '#000';
    g.fillRect(0, 0, CPX, CPX);
    each(0, (x, y, dx, dy) => !this.solid(x, y) && this.tile(g, 'floor', dx, dy));
    this.blots(X, Y, 96, 100, 21, (x, y, r) => {
      const rad = 26 + r() * 70;
      g.drawImage(r() < 0.55 ? this.dust : this.soot, x - rad, y - rad, rad * 2, rad * 2);
    });
    yield;
    abs(() => {
      // 방이 넓어 뼈가 너무 많아 보이므로 절반은 돌 부스러기로
      litter(g, scene, map, area, py, (x, y) => {
        const r = this.rng(x, y, 22);
        const first = r();
        let used = false;
        const kind = first < 0.04 && r() < 0.55 ? 0.2 : first;
        return () => (used ? r() : ((used = true), kind));
      });
      rails(g, scene, map, { x0: X - 4, x1: X + CHUNK + 3, y0: Y - 4, y1: Y + CHUNK + 3 }, py);
    });
    yield;
    this.shades(g, each, true, '10,4,6', 0.5);
    yield;
    // 벽 앞면: 모서리는 둥글게, 군데군데 나무 버팀목과 광맥 (구역 아래쪽의 벽이 위로 올라오므로 세 칸 더)
    for (let y = Y; y < Y + CHUNK + 3; y++) {
      for (let x = X; x < X + CHUNK; x++) {
        const h = this.face(x, y);
        if (!h) continue;
        let tex = !this.solid(x - 1, y) ? 'wall0' : !this.solid(x + 1, y) ? 'wall2' : 'wall1';
        for (const i of [0, 1, 2]) if (this.frameAt(x - i, y)) tex = `wood${i}`;
        const dx = (x - X) * PX;
        this.tile(g, tex, dx, (y - h + 1 - Y) * PX, (3 - h) * PX, h * PX);
        const rnd = this.rng(x, y, 23);
        if (tex.startsWith('wall') && rnd() < 0.3) vein(g, dx + 16, (y - Y) * PX - (h - 1.5) * 16, rnd);
      }
    }
    yield;
    this.darkness(g, X, Y);
    yield;
    this.roofs(g, each);
    if (this.nearExit(X, Y)) abs(() => mineExits(g, scene, map, py));
  }

  private darkness(g: CanvasRenderingContext2D, X: number, Y: number) {
    const near = this.lights.map((l) => ({ ...l, x: l.x - X * PX, y: l.y - Y * PX })).filter((l) => l.x > -l.r && l.y > -l.r && l.x < CPX + l.r && l.y < CPX + l.r);
    const q = this.dark.g;
    q.globalCompositeOperation = 'copy';
    q.fillStyle = mineTex(this.scene) === ATLAS ? 'rgba(14,6,18,.52)' : 'rgba(24,12,40,.4)';
    q.fillRect(0, 0, CPX, CPX);
    q.globalCompositeOperation = 'destination-out';
    for (const l of near) q.drawImage(this.hole, l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
    g.drawImage(this.dark.c, 0, 0);
    for (const l of near) {
      const r = l.r * 0.85;
      g.drawImage(l.blue ? this.cold : this.warm, l.x - r, l.y - r, r * 2, r * 2);
    }
  }

  private glow(add: Keep, x: number, y: number, color: number, scale: number, depth: number) {
    return settings.lowFx ? null : add(this.scene.add.image(x, y, 'glow').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setScale(scale).setAlpha(0.3).setDepth(depth));
  }
  private lamp(add: Keep, cx: number, bottom: number, depth: number) {
    const img = add(this.scene.add.image(cx, bottom, mineTex(this.scene), 'lamp0').setOrigin(0.5, 1).setScale(K).setDepth(depth));
    const l = { img, glow: this.glow(add, cx, bottom - 6, 0xffa040, 1.7, depth + 0.1), seed: cx * 0.7 + bottom };
    this.lamps.add(l);
    img.once('destroy', () => this.lamps.delete(l));
  }
  private gem(chunk: Chunk, add: Keep, cx: number, bottom: number, depth: number, big: boolean) {
    const img = this.glow(add, cx, bottom - (big ? 12 : 6), 0x4aa0ff, big ? 1.6 : 1.1, depth + 0.1);
    if (img) chunk.pulses.push({ img, base: 0.24, amp: 0.12, speed: 0.0018, seed: cx + bottom });
  }

  protected override stand(chunk: Chunk, add: Keep) {
    const { scene } = this;
    for (const w of this.walls.get(`${chunk.cx},${chunk.cy}`) ?? []) {
      const cx = w.x * TILE + TILE / 2;
      const bottom = (w.y + 1) * TILE + w.dy;
      if (w.lamp) {
        this.lamp(add, cx, bottom, 0.8);
        continue;
      }
      add(scene.add.image(cx, bottom, mineTex(scene), w.tex).setOrigin(0.5, 1).setScale(K).setDepth(0.8));
      if (w.gem) this.gem(chunk, add, cx, bottom, 0.8, w.tex === 'crystal2');
    }
    for (let y = chunk.cy * CHUNK; y < (chunk.cy + 1) * CHUNK; y++) {
      for (let x = chunk.cx * CHUNK; x < (chunk.cx + 1) * CHUNK; x++) {
        if (this.cell(x, y) !== 'P') continue;
        const cx = x * TILE + TILE / 2;
        const bottom = (y + 1) * TILE;
        const img = add(scene.add.image(cx, bottom, mineTex(scene), 'post').setOrigin(0.5, 1).setScale(K).setDepth(bottom));
        chunk.trees.push({ img, cx, half: 9, tall: img.displayHeight });
        this.lamp(add, cx, bottom - 20, bottom + 0.2);
      }
    }
    for (const p of this.map.open!.props) {
      if (Math.floor(p.x / CHUNK) !== chunk.cx || Math.floor(p.y / CHUNK) !== chunk.cy) continue;
      if (p.tex.startsWith('crystal') || p.tex === 'box2') this.gem(chunk, add, (p.x + p.w / 2) * TILE, (p.y + 1) * TILE, (p.y + 1) * TILE, p.tex === 'crystal2');
    }
  }

  /** 손으로 놓은 소품도 같은 그림에서 */
  protected override propLook(atlas: string, frame: string) {
    const tex = mineTex(this.scene);
    if (tex === ATLAS) return super.propLook(atlas, frame);
    return atlas === 'mine' ? { tex, frame } : { tex: softTexture(this.scene, `lpc-${atlas}`, frame), frame: undefined };
  }

  protected override lively(time: number) {
    super.lively(time);
    for (const l of this.lamps) {
      const f = `lamp${Math.floor(time / 140 + l.seed) % 4}`;
      if (l.img.frame.name !== f) l.img.setFrame(f);
      l.glow?.setAlpha(0.28 + 0.05 * Math.sin(time * 0.005 + l.seed) + 0.03 * Math.sin(time * 0.017 + l.seed));
    }
  }
}

export interface LavaKit {
  crack: typeof crack;
  pebbles: typeof pebbles;
  crust: typeof crust;
  causeway: typeof causeway;
  exits: typeof volcanoExits;
  bones: (g: CanvasRenderingContext2D, x: number, y: number, rnd: () => number) => void;
  sheet: () => CanvasImageSource;
  pillar: string;
}

/** 넓은 잿불 화산: 잿빛 바위, 용암, 돌다리, 흑요석 기둥 */
export class OpenVolcano extends OpenRock {
  protected readonly soot: HTMLCanvasElement = stamp(96, [[0, 'rgba(12,6,10,.34)'], [1, 'rgba(12,6,10,0)']]);
  private readonly pale = stamp(96, [[0, 'rgba(190,150,140,.16)'], [1, 'rgba(190,150,140,0)']]);
  /** 바닥에 얹는 그림들. 새 그림은 이것만 바꿔 끼운다 */
  protected readonly kit: LavaKit = { crack, pebbles, crust, causeway, exits: volcanoExits, bones: (g, x, y) => putMine(g, this.scene, 'bones', x, y), sheet: () => this.art.src('lava'), pillar: 'lpc-obelisk' };
  private readonly heat = stamp(92, [[0, 'rgba(255,84,20,.075)'], [1, 'rgba(255,84,20,0)']]);

  private isExit(x: number, y: number) {
    return !!this.map.exits[this.cell(x, y) ?? ''];
  }
  protected override solid(x: number, y: number): boolean {
    const c = this.cell(x, y);
    if (c === undefined || y >= this.H) return !(y >= this.H && this.isExit(x, this.H - 2)); // 지도 아래쪽 바깥은 바위
    if (y === this.H - 1 && this.isExit(x, y - 1)) return false; // 아래 출구 앞은 지도 끝까지 트인다
    return c === 'X' || (y < 3 && this.isExit(x, y));
  }
  protected override tall(x: number, y: number) {
    if (!this.solid(x, y) || y + 1 >= this.H || this.solid(x, y + 1)) return 0;
    return y < 3 ? 3 : 1;
  }
  /** 갈색 바위 조각을 통째로 잿빛으로 바꿔 둔다 */
  protected override rockSheet() {
    const img = super.rockSheet() as HTMLImageElement;
    const { c, g } = canvas(img.width, img.height);
    g.drawImage(img, 0, 0);
    ashen(g, img.width, img.height, false);
    return c;
  }
  protected lava = (x: number, y: number) => {
    const c = this.cell(x, y);
    return c === '&' || c === '=';
  };
  /** 두 칸 폭이 안 되는 끄트머리는 작은 웅덩이로 */
  private wide = (x: number, y: number) => this.lava(x, y) && [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([a, b]) => [0, 1].every((i) => [0, 1].every((j) => this.lava(x + a + i, y + b + j))));
  private shore(x: number, y: number) {
    return this.cell(x, y) === '&' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !this.lava(x + a, y + b));
  }

  protected override *draw(g: CanvasRenderingContext2D, X: number, Y: number, each: Each): Generator<void> {
    const abs = (fn: () => void) => {
      g.save();
      g.translate(-X * PX, -Y * PX);
      fn();
      g.restore();
    };
    const area = { x0: X - 1, x1: X + CHUNK, y0: Y - 1, y1: Y + CHUNK };
    const py = (y: number) => y * PX;
    const at = (x: number, y: number) => this.cell(x, y);
    g.fillStyle = '#000';
    g.fillRect(0, 0, CPX, CPX);
    each(0, (x, y, dx, dy) => !this.solid(x, y) && this.tile(g, 'floor', dx, dy));
    for (let y = Y; y < Y + CHUNK + 3; y++) {
      for (let x = X; x < X + CHUNK; x++) {
        const h = this.face(x, y);
        if (h) this.tile(g, !this.solid(x - 1, y) ? 'wall0' : !this.solid(x + 1, y) ? 'wall2' : 'wall1', (x - X) * PX, (y - h + 1 - Y) * PX, (3 - h) * PX, h * PX);
      }
    }
    yield;
    // 재와 그을음
    this.blots(X, Y, 96, 112, 30, (x, y, r) => {
      const rad = 30 + r() * 80;
      g.drawImage(r() < 0.6 ? this.soot : this.pale, x - rad, y - rad, rad * 2, rad * 2);
    });
    abs(() => {
      for (let y = area.y0 - 1; y <= area.y1 + 1; y++) {
        for (let x = area.x0 - 1; x <= area.x1 + 1; x++) {
          const c = this.cell(x, y);
          if (!c || SOLID.has(c) || c === '=' || c === '*' || this.map.exits[c]) continue;
          const rnd = this.rng(x, y, 31);
          const r = rnd();
          const near = [-1, 0, 1].some((a) => [-1, 0, 1].some((b) => at(x + a, y + b) === '&'));
          if (r < (near ? 0.11 : 0.016)) this.kit.crack(g, x * PX + rnd() * 24, py(y) + 6 + rnd() * 20, rnd);
          else if (r < 0.4) this.kit.pebbles(g, x * PX, py(y), rnd);
          else if (r > 0.993) this.kit.bones(g, x * PX, py(y), rnd);
        }
      }
    });
    yield;
    this.shades(g, each, false, '8,3,6', 0.6);
    const sheet = this.kit.sheet();
    each(0, (x, y, dx, dy) => {
      if (!this.lava(x, y)) return;
      if (this.wide(x, y)) this.art.autoTile(g, sheet, this.wide, x, y, dx, dy);
      else g.drawImage(sheet, 0, 0, PX, PX, dx, dy, PX, PX);
    });
    yield;
    abs(() => {
      this.kit.crust(g, at, area, py, (x, y) => this.rng(x, y, 32));
      this.kit.causeway(g, at, area, py, (x, y) => this.rng(x, y, 33));
    });
    yield;
    g.save();
    g.globalCompositeOperation = 'lighter';
    each(3, (x, y, dx, dy) => {
      if (this.shore(x, y)) g.drawImage(this.heat, dx + 16 - 92, dy + 16 - 92);
    });
    g.restore();
    // 바위 윗면은 맨 나중에 덮는다 (빛과 그을음이 벽 밖으로 번지지 않게)
    this.roofs(g, each);
    if (this.nearExit(X, Y)) abs(() => this.kit.exits(g, this.map, py));
  }

  protected override stand(chunk: Chunk, add: Keep) {
    const { scene } = this;
    const glow = (x: number, y: number, scale: number, base: number, seed: number) => {
      const img = add(scene.add.image(x, y, 'glow').setTint(0xff6a24).setBlendMode(Phaser.BlendModes.ADD).setScale(scale).setAlpha(base).setDepth(0.9));
      chunk.pulses.push({ img, base, amp: 0.09, speed: 0.0022, seed });
    };
    for (let y = chunk.cy * CHUNK; y < (chunk.cy + 1) * CHUNK; y++) {
      for (let x = chunk.cx * CHUNK; x < (chunk.cx + 1) * CHUNK; x++) {
        const c = this.cell(x, y);
        const cx = x * TILE + TILE / 2;
        const by = (y + 1) * TILE;
        const rnd = this.rng(x, y, 34);
        if (c === 'P') {
          const img = add(scene.add.image(cx, by, `${this.kit.pillar}${(x + y) % 2}`).setOrigin(0.5, 0.96).setScale(K).setDepth(by));
          chunk.trees.push({ img, cx, half: 11, tall: img.displayHeight });
          if (!settings.lowFx) glow(cx, by - 3, 1.1, 0.24, x + y);
        } else if (c === 'R') add(scene.add.image(cx, by, mineTex(scene), `rock${Math.floor(rnd() * 6)}`).setOrigin(0.5, 0.96).setScale(K * 1.25).setDepth(by).setTint(0x9a8890));
        else if (c === '&' && !settings.lowFx) {
          const edge = this.shore(x, y);
          if (edge && (x * 7 + y * 5) % 11 === 0) glow(cx, by - 8, 2.3, 0.2, x * 1.3 + y);
          if (edge || rnd() > 0.1) continue;
          const bub = add(scene.add.circle(cx, by - 8, 2.4, 0xffc850, 1).setStrokeStyle(0.7, 0x9a2410, 1).setDepth(0.7).setScale(0));
          const move = () => bub.setPosition(cx + (Math.random() - 0.5) * 12, by - 8 + (Math.random() - 0.5) * 10);
          const tw = scene.tweens.add({ targets: bub, scale: { from: 0, to: 1.25 }, alpha: { from: 1, to: 0.1 }, duration: 1100, delay: rnd() * 2500, repeat: -1, repeatDelay: 500 + rnd() * 1800, ease: 'Quad.easeIn', onRepeat: move });
          bub.once('destroy', () => tw.remove());
        }
      }
    }
  }
}
