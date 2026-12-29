/** 새 그림으로 그린 검은 숲: 푸른 밤빛, 침엽수와 참나무, 빛나는 버섯 */
import Phaser from 'phaser';
import { TILE } from '../config';
import { SOLID } from '../data/maps';
import { settings } from '../input/controls';
import { softTexture } from './cute';
import { drawBones } from './lpcDungeonCute';
import { type Chunk, CPX, type Each, K, type Keep, PX, stamp } from './lpcOpen';
import { OpenCute } from './lpcOpenCute';

const NIGHT = '#7f9cc4';

export class OpenForestCute extends OpenCute {
  /** 나무 · 바위 · 다듬은 소품에 입히는 색, 마른 나무(무리 · 외톨이)와 침엽수가 나올 비율 */
  protected readonly look = { pine: [0x8fb4c8, 0x7fa6c0, 0x9cbcc4], leaf: [0x7896b4, 0x6c8cac], rock: 0x9fb4d8, old: 0xa8bcd8, prop: 0xb4c6e0, dead: [0.05, 0.35], pineRate: 0.79 };
  private readonly moon = stamp(64, [[0, 'rgba(190,226,255,0.16)'], [1, 'rgba(190,226,255,0)']]);

  protected override air() {
    const { scene, drift } = this;
    for (let i = 0; i < 4; i++) drift.push({ img: scene.add.image(0, 0, 'lpc-moonbeam').setBlendMode(Phaser.BlendModes.ADD).setScale(0.9 + (i % 3) * 0.2, 1.2).setDepth(8400), x: i * 197, y: i * 270, vx: 0, pulse: [0.14, 0.07] });
    for (let i = 0; i < 3; i++) drift.push({ img: scene.add.image(0, 0, 'lpc-mist').setScale(1.6 + (i % 2) * 0.5, 0.8).setAlpha(0.22).setDepth(8450), x: i * 260, y: 90 + i * 250, vx: 0.004 });
  }

  protected override *draw(g: CanvasRenderingContext2D, X: number, Y: number, each: Each): Generator<void> {
    yield* super.draw(g, X, Y, each);
    yield;
    this.night(g, X, Y, each);
  }

  /** 밤빛: 푸르게 가라앉히고 군데군데 달빛 웅덩이 */
  protected night(g: CanvasRenderingContext2D, _X: number, _Y: number, each: Each) {
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = NIGHT;
    g.fillRect(0, 0, CPX, CPX);
    g.restore();
    // 물은 새 그림의 파랑이 밤에 튀므로 한 번 더 가라앉힌다
    each(0, (x, y, dx, dy) => {
      if (!this.isWater(x, y) || this.at(x, y) === '=') return;
      g.fillStyle = 'rgba(20,44,74,0.38)';
      g.fillRect(dx, dy, PX, PX);
    });
    each(5, (x, y, dx, dy) => {
      const c = this.at(x, y);
      const r = this.rng(x, y, 8);
      if (SOLID.has(c) || r() >= (c === ':' ? 0.1 : 0.012)) return;
      const rad = 80 + r() * 60;
      g.drawImage(this.moon, dx + PX / 2 - rad, dy + PX / 2 - rad * 0.7, rad * 2, rad * 1.4);
    });
  }

  protected override stand(chunk: Chunk, add: Keep) {
    const { scene, H, look } = this;
    const put = (x: number, y: number, frame: string, tint: number, depth = y) => add(scene.add.image(x, y, 'cute-props', frame).setOrigin(0.5, 1).setScale(K).setDepth(depth).setTint(tint));
    const old = (x: number, y: number, frame: string, depth = y) => add(scene.add.image(x, y, softTexture(scene, 'lpc-forest', frame)).setOrigin(0.5, 1).setScale(K).setDepth(depth).setTint(look.old));
    const isTree = (x: number, y: number) => this.at(x, y) === 'T';
    for (let y = chunk.cy * this.size; y < (chunk.cy + 1) * this.size; y++) {
      for (let x = chunk.cx * this.size; x < (chunk.cx + 1) * this.size; x++) {
        const c = this.at(x, y);
        const cx = x * TILE + TILE / 2;
        const by = (y + 1) * TILE;
        const rnd = this.rng(x, y, 6);
        const pick = <T>(l: readonly T[]) => l[Math.floor(rnd() * l.length)];
        if (c === 'T' && this.nearCliff(x, y)) {
          if (y > 0 && !this.inCliff(x, y)) put(cx, by, 'pine-small', pick(look.pine));
        } else if (c === 'T') {
          const lone = !isTree(x - 1, y) && !isTree(x + 1, y) && !isTree(x, y - 1) && !isTree(x, y + 1);
          if (!lone && (x + y) % 2 !== 0) continue;
          // 숲길 바로 아래와 지도 맨 아래는 작은 나무로: 길이 보이게
          const byRoad = !lone && [1, 2].some((up) => [-1, 0, 1].some((o) => ':='.includes(this.at(x + o, y - up)) || !!this.map.exits[this.at(x + o, y - up)]));
          if (byRoad || (!lone && y >= H - 1 && y <= H)) {
            put(cx + (rnd() - 0.5) * 5, by, rnd() < 0.7 ? 'pine-small' : 'oak-small', pick(look.pine));
            continue;
          }
          const r = rnd();
          const [px, py] = [cx + (lone ? 0 : (rnd() - 0.5) * 6), by + (lone ? 0 : (rnd() - 0.5) * 3)];
          const t = r < look.dead[lone ? 1 : 0] ? old(px, py, pick(['dead1', 'dead3', 'dead4'])) : rnd() < look.pineRate ? put(px, py, pick(['pine0', 'pine0', 'pine1']), pick(look.pine)) : put(px, py, 'oak', pick(look.leaf));
          chunk.trees.push({ img: t, cx: t.x, half: t.displayWidth * 0.45, tall: t.displayHeight - 6 });
        } else if (y < 0 || y >= H) continue;
        else if (c === 'R' && !this.inCliff(x, y)) {
          if (this.nearCliff(x, y)) add(scene.add.image(cx, by, softTexture(scene, 'lpc-boulder')).setOrigin(0.5, 0.94).setScale(K * 1.12).setDepth(by).setTint(look.rock));
          else put(cx, by, rnd() < 0.5 ? 'rock0' : 'rock1', look.rock).setScale(K * 1.15);
        } else if (c === 'B') {
          if (rnd() < 0.35) put(cx, by, 'stump1', look.old);
          else put(cx, by, 'pine-small', pick(look.pine));
        } else if (!SOLID.has(c) && c !== '%' && !this.isDirt(x, y) && !this.isWater(x, y)) {
          const edge = isTree(x - 1, y) || isTree(x + 1, y);
          const r = rnd();
          const [px, py] = [cx + (rnd() - 0.5) * 8, by - 2 + (rnd() - 0.5) * 6];
          if (r < (c === ',' ? 0.12 : edge ? 0.05 : 0)) {
            old(px, py, 'shroom1').clearTint();
            if (settings.lowFx) continue;
            const img = add(scene.add.image(px, py - 5, 'glow').setTint(0x46d8ff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.3).setDepth(py + 1));
            chunk.pulses.push({ img, base: 0.28, amp: 0.1, speed: 0.002, seed: rnd() * 9 });
          } else if (r < (edge ? 0.3 : 0.1)) {
            if (rnd() < 0.45) old(px, py, pick(['fern0', 'fern1', 'fern2', 'fern3']), 0.6);
            else put(px, py, pick(['grass0', 'grass1', 'grass2', 'mushroom', 'pebble', 'daisy0']), look.rock, 0.6);
          }
        }
      }
    }
  }

  protected override placed(chunk: Chunk, add: Keep) {
    super.placed(chunk, (o) => {
      const img = add(o) as unknown as Phaser.GameObjects.Image;
      if (img.texture?.key !== 'glow') img.setTint(this.look.prop);
      return o;
    });
  }
}

/** 늑대 굴: 숲속 빈터. 가운데에 달빛이 고이고 뼈가 흩어져 있다 */
export class DenCute extends OpenForestCute {
  private readonly pool = stamp(128, [[0, 'rgba(200,230,255,0.26)'], [0.6, 'rgba(200,230,255,0.12)'], [1, 'rgba(200,230,255,0)']]);

  protected override *draw(g: CanvasRenderingContext2D, X: number, Y: number, each: Each): Generator<void> {
    yield* super.draw(g, X, Y, each);
    const free = (x: number, y: number) => x >= 0 && y >= 0 && x < this.W && y < this.H && !SOLID.has(this.at(x, y));
    g.globalAlpha = 0.85;
    each(0, (x, y, dx, dy) => {
      const r = this.rng(x, y, 31);
      // 바위와 나무에 가리지 않는 칸에만
      if (!free(x, y) || !free(x, y + 1) || !free(x, y + 2) || this.isDirt(x, y) || r() > 0.06) return;
      drawBones(g, dx / 2, dy / 2, r());
    });
    g.globalAlpha = 1;
    const [cx, cy] = [(this.W / 2 - X) * PX, (8.5 - Y) * PX];
    g.drawImage(this.pool, cx - 300, cy - 210, 600, 420);
  }
}
