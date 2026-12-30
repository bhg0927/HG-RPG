/**
 * 구해 온 사람과 사냥개. 물리 몸이 없어 부딪히지도 맞지도 않는다. 걸을 곳은 부르는 쪽이 정한다.
 */
import Phaser from 'phaser';
import type { MapDef } from '../data/maps';
import type { PersonId } from '../data/people';
import { isCute } from '../scenes/cute';
import { DYES, dyedCanvas } from '../ui/dye';

export type FolkLook = PersonId | 'dog';

/** 그림에서 네 방향(위 · 왼쪽 · 아래 · 오른쪽)의 줄과 걷는 장면 */
interface Look {
  tex: string;
  /** 방향 하나의 첫 장면 */
  at: (dir: number) => number;
  idle: number[];
  walk: number[];
  /** 걷는 빠르기 (초당 장면) */
  fps: number;
  /** 발이 놓이는 높이 (그림 높이의 몇 배) */
  foot: number;
  scale: number;
  /** 이름표 높이 */
  tall: number;
}
const range = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i);
/** npc.png 의 한 줄: 방향마다 두 장면뿐이라 걸을 때도 그것으로 */
const still = (row: number): Look => ({ tex: 'lpc-npc', at: (d) => (row * 4 + d) * 2, idle: [0, 1], walk: [0, 1], fps: 5, foot: 62 / 64, scale: 0.5, tall: 27 });
/** 96×96 그림, 방향마다 한 줄씩 넷 */
const walker = (tex: string, from = 0): Look => ({ tex, at: (d) => (from + d) * 9, idle: [0], walk: range(1, 8), fps: 12, foot: 78 / 96, scale: 0.5, tall: 27 });
const LOOKS: Record<string, Look> = {
  farmer: still(4),
  hunter: walker('lpc-hunter'),
  charcoal: still(5),
  peddler: walker('lpc-folk'),
  miner: still(6),
  apprentice: walker('lpc-folk', 4),
  fisher: still(7),
  monk: still(8),
  artisan: still(9),
  archivist: walker('lpc-folk', 8),
  dog: { tex: 'lpc-dog', at: (d) => d * 5, idle: [0], walk: range(0, 5), fps: 10, foot: 64 / 80, scale: 0.4, tall: 16 },
};
/** 새 그림: 모두 한 장(cute-npc)에 있고, 사냥개만 따로 */
const CUTE_LOOKS: Record<string, Look> = {
  ...LOOKS,
  ...Object.fromEntries((['farmer', 'charcoal', 'miner', 'fisher', 'monk', 'artisan', 'hunter', 'peddler', 'apprentice', 'archivist'] as const).map((id, i) => [id, { ...still(i + 4), tex: 'cute-npc' }])),
  dog: { tex: 'cute-dog', at: (d) => d * 5, idle: [0], walk: range(0, 5), fps: 10, foot: 68 / 80, scale: 0.5, tall: 18 },
};
/** 옷 색을 바꿔 쓰는 사람: 본뜬 사람의 줄만 떼어 물들인 그림을 만들고 그것을 가리킨다 */
function lookOf(scene: Phaser.Scene, id: FolkLook, cute: boolean): Look {
  const set = cute ? CUTE_LOOKS : LOOKS;
  const dye = DYES[id];
  if (!dye) return set[id];
  const base = set[dye.base];
  const key = `${cute ? 'cute' : 'lpc'}-folk-${id}`;
  if (!scene.textures.exists(base.tex)) return base;
  if (!scene.textures.exists(key)) {
    const first = scene.textures.getFrame(base.tex, base.at(0));
    const [w, h] = [first.cutWidth, first.cutHeight];
    const n = base.at(1) - base.at(0);
    // 네 방향이 한 줄에 있거나 (npc) 한 줄씩 넷이다 (걷는 그림)
    const line = first.cutY === scene.textures.getFrame(base.tex, base.at(1)).cutY;
    const sheet = dyedCanvas(first.source.image as HTMLImageElement, 0, first.cutY, line ? w * n * 4 : w * n, line ? h : h * 4, dye);
    scene.textures.addSpriteSheet(key, sheet as unknown as HTMLImageElement, { frameWidth: w, frameHeight: h });
  }
  const step = base.at(1) - base.at(0);
  return { ...base, tex: key, at: (d) => d * step };
}
const TEXT = { fontFamily: 'system-ui, sans-serif', fontSize: '6px', color: '#ffe9b0', stroke: '#000000', strokeThickness: 2 };

export class Folk {
  readonly sprite: Phaser.GameObjects.Sprite;
  private readonly look: Look;
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly label: Phaser.GameObjects.Text;
  private readonly fresh: boolean;
  private dir = 2;
  private readonly seed = Math.random() * 1000;

  constructor(private readonly scene: Phaser.Scene, id: FolkLook, x: number, y: number, name: string) {
    this.look = lookOf(scene, id, isCute((scene as unknown as { map?: MapDef }).map));
    this.fresh = scene.textures.exists(this.look.tex);
    this.shadow = scene.add.image(x, y + 2, scene.textures.exists('lpc-shadow') ? 'lpc-shadow' : 'shadow').setScale(id === 'dog' ? 0.4 : 0.48).setDepth(1);
    // 그림을 못 받았으면 예전 주민 모습으로
    this.sprite = scene.add.sprite(x, y, this.fresh ? this.look.tex : 'npc-captain').setOrigin(0.5, this.fresh ? this.look.foot : 0.75);
    if (this.fresh) this.sprite.setScale(this.look.scale);
    this.label = scene.add.text(x, y, name, TEXT).setOrigin(0.5, 1).setResolution(6).setDepth(9000);
    this.pose(0, false);
  }

  get x() {
    return this.sprite.x;
  }
  get y() {
    return this.sprite.y;
  }

  rename(name: string) {
    this.label.setText(name);
  }

  /** (x, y) 를 바라본다 */
  face(x: number, y: number) {
    const dx = x - this.x;
    const dy = y - this.y;
    if (dx || dy) this.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 3) : dy < 0 ? 0 : 2;
  }

  moveTo(x: number, y: number) {
    this.sprite.setPosition(x, y);
  }

  /** (x, y) 쪽으로 걷는다. 닿았으면 참 */
  walk(time: number, delta: number, x: number, y: number, speed: number): boolean {
    const d = Phaser.Math.Distance.Between(this.x, this.y, x, y);
    if (d < 1.5) {
      this.pose(time, false);
      return true;
    }
    const step = Math.min(d, (speed * delta) / 1000);
    this.face(x, y);
    this.moveTo(this.x + ((x - this.x) / d) * step, this.y + ((y - this.y) / d) * step);
    this.pose(time, true);
    return false;
  }

  stand(time: number) {
    this.pose(time, false);
  }

  private pose(time: number, moving: boolean) {
    const { look, sprite } = this;
    if (this.fresh) {
      const list = moving ? look.walk : look.idle;
      sprite.setFrame(look.at(this.dir) + list[Math.floor(((time + this.seed) * (moving ? look.fps : 1.6)) / 1000) % list.length]);
    }
    sprite.setDepth(this.y);
    this.shadow.setPosition(this.x, this.y + 2);
    this.label.setPosition(this.x, this.y - look.tall);
  }

  /** 서서히 사라진다 */
  leave(ms = 500) {
    this.label.destroy();
    this.scene.tweens.add({ targets: [this.sprite, this.shadow], alpha: 0, duration: ms, onComplete: () => this.destroy() });
  }

  destroy() {
    this.sprite.destroy();
    this.shadow.destroy();
    this.label.destroy();
  }
}
