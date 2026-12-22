import Phaser from 'phaser';
import { TILE } from '../config';
import { SOLID } from '../data/maps';
import { settings } from '../input/controls';
import { ForestDecor } from './lpcForest';
import { type Chunk, CHUNK, CPX, type Each, K, type Keep, OpenWorld, PX, stamp } from './lpcOpen';
import { SwampDecor, swampMud, swampWater } from './lpcSwamp';

/** 넓은 검은 숲: 푸른 어둠, 달빛, 고사리 · 버섯 · 마른 나무 */
export class OpenForest extends OpenWorld {
  protected readonly decor: ForestDecor = this.makeDecor();
  private readonly moon = stamp(128, [[0, 'rgba(190,226,255,0.17)'], [1, 'rgba(190,226,255,0)']]);

  protected makeDecor(): ForestDecor {
    return new ForestDecor(this.scene, this.map, (x, y) => this.at(x, y));
  }

  protected override air() {
    const { scene, drift } = this;
    for (let i = 0; i < 4; i++) drift.push({ img: scene.add.image(0, 0, 'lpc-moonbeam').setBlendMode(Phaser.BlendModes.ADD).setScale(0.9 + (i % 3) * 0.2, 1.2).setDepth(8400), x: i * 197, y: i * 270, vx: 0, pulse: [0.2, 0.1] });
    for (let i = 0; i < 3; i++) drift.push({ img: scene.add.image(0, 0, 'lpc-mist').setScale(1.6 + (i % 2) * 0.5, 0.8).setAlpha(0.3).setDepth(8450), x: i * 260, y: 90 + i * 250, vx: 0.004 });
  }

  protected override *cover(g: CanvasRenderingContext2D, X: number, Y: number, each: Each): Generator<void> {
    g.save();
    g.translate(-X * PX, -Y * PX);
    this.under(g, X, Y);
    let n = 0;
    for (let y = Y - 1; y <= Y + CHUNK; y++) {
      for (let x = X - 1; x <= X + CHUNK; x++) this.decor.groundCell(g, x, y, 0, this.rng(x, y, 7), this.isDirt);
      if (++n % 6 === 0) yield;
    }
    g.restore();
    void each;
  }
  /** 풀보다 아래에 그릴 것 (늪의 널길) */
  protected under(_g: CanvasRenderingContext2D, _X: number, _Y: number) {}

  protected override *draw(g: CanvasRenderingContext2D, X: number, Y: number, each: Each): Generator<void> {
    yield* super.draw(g, X, Y, each);
    yield;
    this.night(g, X, Y, each);
  }

  /** 밤빛: 전체를 푸르게 가라앉히고, 길과 빈터에는 달빛 웅덩이 */
  protected night(g: CanvasRenderingContext2D, _X: number, _Y: number, each: Each) {
    this.shadeAll(g, '#7391a8');
    each(5, (x, y, dx, dy) => {
      const c = this.at(x, y);
      if (SOLID.has(c)) return;
      const r = this.rng(x, y, 8);
      if (r() >= (c === ':' ? 0.16 : 0.018)) return;
      const rad = 90 + r() * 70;
      g.drawImage(this.moon, dx + 16 - rad, dy + 16 - rad, rad * 2, rad * 2);
    });
  }

  protected shadeAll(g: CanvasRenderingContext2D, color: string) {
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = color;
    g.fillRect(0, 0, CPX, CPX);
    g.restore();
  }

  protected inCliff(x: number, y: number) {
    return this.cliffs.some((c) => x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1);
  }
  protected nearCliff(x: number, y: number) {
    return this.cliffs.some((c) => x >= c.x0 - 1 && x <= c.x1 + 1 && y >= c.y0 && y <= c.y1 + 4);
  }

  protected override stand(chunk: Chunk, add: Keep) {
    const { scene, decor, H } = this;
    const isTree = (x: number, y: number) => this.at(x, y) === 'T';
    const shrub = (x: number, by: number, scale: number, tint: number) => add(scene.add.image(x, by, 'lpc-shrub').setOrigin(0.5, 0.86).setScale(K * scale).setDepth(by).setTint(tint));
    for (let y = chunk.cy * CHUNK; y < (chunk.cy + 1) * CHUNK; y++) {
      for (let x = chunk.cx * CHUNK; x < (chunk.cx + 1) * CHUNK; x++) {
        const c = this.at(x, y);
        const cx = x * TILE + TILE / 2;
        const by = (y + 1) * TILE;
        const rnd = this.rng(x, y, 6);
        const leaf = decor.leafTints[Math.abs(x + y) % 4];
        if (this.special(chunk, add, c, x, y, cx, by)) continue;
        if (c === 'T' && this.nearCliff(x, y)) {
          // 굴 앞의 막힌 칸은 낮은 덤불로 채운다
          if (y > 0 && !this.inCliff(x, y)) shrub(cx, by, 0.9, leaf);
        } else if (c === 'T') {
          const lone = !isTree(x - 1, y) && !isTree(x + 1, y) && !isTree(x, y - 1) && !isTree(x, y + 1);
          if (!lone && (x + y) % 2 !== 0) continue;
          // 숲길 바로 아래의 나무는 낮게: 어두운 숲에서 길이 보이게
          const byRoad = !lone && [1, 2].some((up) => [-1, 0, 1].some((o) => ':='.includes(this.at(x + o, y - up)) || !!this.map.exits[this.at(x + o, y - up)]));
          if (byRoad || (!lone && y >= H - 1 && y <= H)) {
            shrub(cx + (rnd() - 0.5) * 5, by, 1.15, leaf);
            continue;
          }
          if (rnd() < (lone ? 0.4 : decor.deadRate)) {
            chunk.trees.push({ img: add(decor.deadTree(cx, by, rnd)), cx, half: 20, tall: 60 });
            continue;
          }
          const pine = rnd() < decor.pineRate;
          const jx = lone ? 0 : (rnd() - 0.5) * 6;
          const jy = lone ? 0 : (rnd() - 0.5) * 3;
          const t = add(
            scene.add
              .image(cx + jx, by + jy, `lpc-tree${(pine ? 2 : 0) + (rnd() < 0.5 ? 0 : 1)}`)
              .setOrigin(0.5, 126 / 136)
              .setScale(rnd() < 0.5 ? K : -K, K)
              .setDepth(by + jy)
              .setTint((pine ? decor.tints : decor.leafTints)[Math.floor(rnd() * 4)]),
          );
          chunk.trees.push({ img: t, cx: t.x, half: 24, tall: 58 });
        } else if (y < 0 || y >= H) continue;
        else if (c === 'R' && !this.inCliff(x, y)) add(scene.add.image(cx, by, this.nearCliff(x, y) ? 'lpc-boulder' : 'lpc-rock').setOrigin(0.5, 0.94).setScale(K * 1.12).setDepth(by).setTint(decor.rockTint));
        else if (c === 'B') add(decor.bush(cx, by, rnd));
        else if (c === '~') this.wave(add, x, y, cx, by, rnd);
        else this.glowing(chunk, add, c, x, y, cx, by);
      }
    }
  }

  /** 다른 것보다 먼저 볼 칸. 놓았으면 참 */
  protected special(_chunk: Chunk, _add: Keep, _c: string, _x: number, _y: number, _cx: number, _by: number) {
    return false;
  }

  protected wave(add: Keep, x: number, y: number, cx: number, by: number, rnd: () => number, tex = 'lpc-wave', alpha = 0.75) {
    if (settings.lowFx || rnd() >= 0.45) return;
    const up = this.isWater(x, y - 1);
    if (up === this.isWater(x, y + 1)) return;
    const wave = add(this.scene.add.image(cx, by - TILE / 2 + (up ? -3 : 3), tex).setScale(K).setCrop(0, 10, 32, 12).setDepth(0.5).setAlpha(0));
    const tw = this.scene.tweens.add({ targets: wave, alpha, x: cx + 4, duration: 1100 + rnd() * 900, delay: rnd() * 2200, yoyo: true, repeat: -1, repeatDelay: 500 + rnd() * 1500, ease: 'Sine.easeInOut' });
    wave.once('destroy', () => tw.remove());
  }

  /** 나무 밑의 빛나는 버섯. 반딧불 빈터에는 더 많이 */
  protected glowing(chunk: Chunk, add: Keep, c: string, x: number, y: number, cx: number, by: number) {
    const rnd = this.rng(x, y, 9);
    if (SOLID.has(c) || c === ':' || this.map.exits[c]) return;
    const rate = c === ',' ? 0.09 : this.at(x - 1, y) === 'T' || this.at(x + 1, y) === 'T' ? 0.05 : 0;
    if (rnd() >= rate) return;
    add(this.scene.add.image(cx, by - 3, 'lpc-forest', 'shroom1').setOrigin(0.5, 0.94).setScale(K).setDepth(by - 3));
    if (settings.lowFx) return;
    const img = add(this.scene.add.image(cx, by - 8, 'glow').setTint(0x46d8ff).setBlendMode(Phaser.BlendModes.ADD).setDepth(by - 2));
    chunk.pulses.push({ img, base: 0.26, amp: 0.1, speed: 0.002, seed: rnd() * 9 });
  }
}

/** 넓은 안개 늪: 탁한 물, 널빤지 다리, 독 웅덩이, 도깨비불 */
export class OpenSwamp extends OpenForest {
  private readonly wisps = new Map<Phaser.GameObjects.Image, { x: number; y: number; seed: number }>();
  private get mire() {
    return this.decor as SwampDecor;
  }

  protected override makeDecor(): ForestDecor {
    return new SwampDecor(this.scene, this.map, (x, y) => this.at(x, y));
  }
  protected override dirtSheet() {
    return swampMud(this.art.src('dirt'));
  }
  protected override waterSheet() {
    return swampWater(this.art.src('watergrass'));
  }
  protected override mud(x: number, y: number) {
    return this.mire.mud(x, y);
  }

  protected override air() {
    for (let i = 0; i < 5; i++) this.drift.push({ img: this.scene.add.image(0, 0, 'lpc-mist').setTint(0xd2e0b4).setScale(1.5 + (i % 3) * 0.35, 0.85).setAlpha(0.4).setDepth(8450), x: i * 190, y: i * 165, vx: 0.004 });
  }

  /** 널길은 cover 에서 그린다 */
  protected override bridges() {}

  protected override under(g: CanvasRenderingContext2D, X: number, Y: number) {
    this.mire.boardwalk(g, 0, (x, y) => this.rng(x, y, 10), X - 1, X + CHUNK, Y - 1, Y + CHUNK);
  }

  protected override night(g: CanvasRenderingContext2D, X: number, Y: number) {
    this.shadeAll(g, '#a3ac90');
    // 옅은 안개빛: 짙은 풀색을 누르고 물빛을 띄운다
    g.fillStyle = 'rgba(122,122,74,0.2)';
    g.fillRect(0, 0, CPX, CPX);
    g.save();
    g.translate(-X * PX, -Y * PX);
    for (let y = Y - 2; y < Y + CHUNK + 2; y++) for (let x = X - 2; x < X + CHUNK + 2; x++) if (this.at(x, y) === '%') this.mire.pool(g, x, y, 0, this.rng(x, y, 11));
    g.restore();
  }

  protected override special(chunk: Chunk, add: Keep, c: string, x: number, y: number, cx: number, by: number) {
    if (c !== '~' || y < 4 || y >= this.H) return false;
    const rnd = this.rng(x, y, 12);
    if (rnd() < 0.05 && [1, 2, 3].every((up) => this.isWater(x, y - up)) && !this.nearCliff(x, y)) {
      // 물속에 선 마른 나무 (뒤로 네 칸이 물이라 길을 가리지 않는다)
      chunk.trees.push({ img: add(this.mire.waterTree(cx, by, rnd, add)), cx, half: 20, tall: 60 });
      return true;
    }
    return false;
  }

  protected override wave(add: Keep, x: number, y: number, cx: number, by: number, rnd: () => number) {
    super.wave(add, x, y, cx, by, rnd, 'lpc-wave-swamp', 0.35);
    if (settings.lowFx || rnd() >= 0.012) return;
    const img = add(this.scene.add.image(cx, by, 'glow').setTint(0xa8ff8a).setBlendMode(Phaser.BlendModes.ADD).setScale(0.75).setDepth(by + 12));
    this.wisps.set(img, { x: cx, y: by - TILE, seed: rnd() * 9 });
    img.once('destroy', () => this.wisps.delete(img));
  }

  /** 독 웅덩이의 거품 */
  protected override glowing(_chunk: Chunk, add: Keep, c: string, x: number, y: number) {
    const rnd = this.rng(x, y, 13);
    if (c !== '%' || settings.lowFx || rnd() > 0.5) return;
    const { scene } = this;
    const bub = add(scene.add.circle(x * TILE + 8, y * TILE + 9, 1.5, 0xd3f27c, 0.9).setStrokeStyle(0.5, 0x4b6a1c, 1).setDepth(1.4).setScale(0));
    const again = () => bub.setPosition(x * TILE + 4 + Math.random() * 8, y * TILE + 6 + Math.random() * 5).setAlpha(0.9);
    const tw = scene.tweens.add({ targets: bub, scale: 1.3, alpha: { from: 0.9, to: 0 }, duration: 900, delay: rnd() * 1600, repeat: -1, repeatDelay: 500 + rnd() * 1100, onRepeat: again });
    bub.once('destroy', () => tw.remove());
  }

  protected override lively(time: number) {
    super.lively(time);
    for (const [img, w] of this.wisps) {
      const t = time * 0.0005 + w.seed;
      img.setPosition(w.x + Math.sin(t * 1.7) * 14, w.y - 4 + Math.sin(t * 2.9) * 5).setAlpha(0.4 + 0.3 * Math.sin(t * 5));
    }
  }
}
