import { TILE } from '../config';
import { SOLID } from '../data/maps';
import { settings } from '../input/controls';
import { soften, softTexture } from './cute';
import { type Chunk, type Each, K, type Keep, OpenWorld, PX } from './lpcOpen';

const FLOWERS = ['daisy0', 'daisy1', 'daisy2', 'flower0', 'flower1', 'flower2', 'flower3', 'flower4', 'flower5'];

/** 새 그림(Cute Fantasy)으로 그린 변경 초원 */
export class OpenCute extends OpenWorld {
  protected tiles!: CanvasImageSource;
  protected path!: HTMLCanvasElement;
  protected river!: HTMLCanvasElement;

  /** 바닥 조각. 지역에 맞게 물들여 쓸 수 있다 */
  protected tileSheet(): CanvasImageSource {
    return this.scene.textures.get('cute-tiles').getSourceImage() as HTMLImageElement;
  }

  setup(): this {
    this.tiles = this.tileSheet();
    const part = (x: number) => {
      const c = document.createElement('canvas');
      c.width = 96;
      c.height = 192;
      c.getContext('2d')!.drawImage(this.tiles, x, 0, 96, 192, 0, 0, 96, 192);
      return c;
    };
    this.path = part(0);
    this.river = part(96);
    // 절벽 · 다리는 예전 그림을 다듬어 쓴다
    const { src, autoTile } = this.art;
    const old = new Map<string, HTMLCanvasElement>();
    for (const n of ['mountains', 'bridges'] as const) {
      const img = src(n);
      old.set(n, soften(img, 0, 0, img.width, img.height, false, n === 'bridges' ? 0.8 : 0.72, n === 'bridges' ? 0.95 : 1));
    }
    this.art = { autoTile, src: (n) => (old.get(n) as unknown as HTMLImageElement) ?? src(n) };
    return super.setup();
  }

  /** 길 가장자리는 반듯하게 */
  protected frayed() {
    return false;
  }

  protected *draw(g: CanvasRenderingContext2D, X: number, Y: number, each: Each): Generator<void> {
    each(0, (x, y, dx, dy) => {
      g.drawImage(this.tiles, 192, 0, PX, PX, dx, dy, PX, PX);
      const r = this.rng(x, y, 2);
      if (r() < 0.09) g.drawImage(this.tiles, 192 + Math.floor(r() * 3) * PX, 32, PX, PX, dx, dy, PX, PX);
    });
    yield;
    const lay = (img: HTMLCanvasElement, inside: (x: number, y: number) => boolean) =>
      each(0, (x, y, dx, dy) => {
        if (!inside(x, y)) return;
        const r = this.rng(x, y, 3);
        const whole = [-1, 0, 1].every((i) => [-1, 0, 1].every((j) => inside(x + i, y + j)));
        if (whole && r() < 0.14) g.drawImage(img, Math.floor(r() * 3) * PX, 5 * PX, PX, PX, dx, dy, PX, PX);
        else this.art.autoTile(g, img, inside, x, y, dx, dy);
      });
    lay(this.river, this.isWater);
    yield;
    lay(this.path, this.isDirt);
    this.bridges(g, each);
    yield;
    this.lilies(g, X, Y, X * PX, Y * PX);
    this.drawCliffs(g, X * PX, Y * PX);
  }

  protected stand(chunk: Chunk, add: Keep) {
    const { scene, H } = this;
    const put = (x: number, y: number, frame: string, depth = y) => add(scene.add.image(x, y, 'cute-props', frame).setOrigin(0.5, 1).setScale(K).setDepth(depth));
    const isTree = (x: number, y: number) => this.at(x, y) === 'T';
    for (let y = chunk.cy * this.size; y < (chunk.cy + 1) * this.size; y++) {
      for (let x = chunk.cx * this.size; x < (chunk.cx + 1) * this.size; x++) {
        const c = this.at(x, y);
        const cx = x * TILE + TILE / 2;
        const by = y * TILE + TILE;
        const rnd = this.rng(x, y, 6);
        if (c === 'T' && !this.nearCliff(x, y)) {
          const lone = !isTree(x - 1, y) && !isTree(x + 1, y) && !isTree(x, y - 1) && !isTree(x, y + 1);
          if (!lone && (x + y) % 2 !== 0) continue;
          // 지도 맨 아래는 작은 나무로: 출구를 가리지 않게
          const low = !lone && y >= H - 1 && y <= H;
          const small = low || rnd() < 0.25;
          const t = put(cx + (lone ? 0 : (rnd() - 0.5) * 6), by + (lone ? 0 : (rnd() - 0.5) * 3), small ? 'oak-small' : 'oak');
          chunk.trees.push({ img: t, cx: t.x, half: t.displayWidth * 0.45, tall: t.displayHeight - 6 });
        } else if (y < 0 || y >= H) {
          continue;
        } else if (c === 'R' && !this.inCliff(x, y)) {
          if (this.nearCliff(x, y)) add(scene.add.image(cx, by, softTexture(scene, 'lpc-boulder')).setOrigin(0.5, 0.94).setScale(K * 1.12).setDepth(by));
          else put(cx, by, rnd() < 0.5 ? 'rock0' : 'rock1').setScale(K * 1.15);
        } else if (c === 'B') {
          put(cx, by, 'oak-small');
        } else if (c === '~') {
          const up = this.isWater(x, y - 1);
          if (settings.lowFx || rnd() > 0.45 || up === this.isWater(x, y + 1)) continue;
          const wave = add(scene.add.image(cx + (rnd() - 0.5) * 6, by - TILE / 2 + (up ? -2 : 4), '__WHITE').setDisplaySize(4 + Math.floor(rnd() * 4), 1).setTint(0x9fe4ff).setDepth(0.5).setAlpha(0));
          const tw = scene.tweens.add({ targets: wave, alpha: 0.7, x: wave.x + 3, duration: 1100 + rnd() * 900, delay: rnd() * 2200, yoyo: true, repeat: -1, repeatDelay: 500 + rnd() * 1500, ease: 'Sine.easeInOut' });
          wave.once('destroy', () => tw.remove());
        } else if (!SOLID.has(c) && !this.isDirt(x, y) && !this.isWater(x, y) && (c === ',' ? rnd() < 0.8 : c === '.' && rnd() < 0.06)) {
          const roll = rnd();
          const frame = c === '.' && roll < 0.45 ? `grass${Math.floor(rnd() * 3)}` : roll > 0.96 ? 'mushroom' : c === '.' && roll > 0.88 ? 'pebble' : FLOWERS[Math.floor(rnd() * FLOWERS.length)];
          put(cx + (rnd() - 0.5) * 8, by - 2 + (rnd() - 0.5) * 6, frame, 0.6);
        }
      }
    }
  }

  /** 손으로 놓은 소품: 새 그림에 있는 것은 새 그림으로, 없으면 다듬어서 */
  protected propLook(atlas: string, frame: string) {
    return this.scene.textures.get('cute-props').has(frame) ? { tex: 'cute-props', frame } : { tex: softTexture(this.scene, `lpc-${atlas}`, frame), frame: undefined };
  }
}
