/**
 * 넓은 지역의 이야기 단서: 명소 앞에서 반짝이고, 다가가 살펴볼 수 있다
 */
import Phaser from 'phaser';
import { TILE } from '../../config';
import { CLUES } from '../../data/chapters';
import { NAMES } from '../../data/names';
import { settings } from '../../input/controls';
import { run } from '../../state/game';
import { nextEcho } from '../../systems/story';
import { ui } from '../../ui/ui';
import type { WorldScene } from '../WorldScene';

/** 겨울의 이름을 새긴 선돌 (고개 · 호수). 찾은 뒤에도 다시 읽을 수 있다 */
function placeStones(world: WorldScene) {
  const marks = new Map<string, Phaser.GameObjects.GameObject[]>();
  for (const n of NAMES) {
    if (n.map !== world.map.id) continue;
    const x = (n.x + 0.5) * TILE;
    const y = (n.y + 0.5) * TILE;
    world.add.image(x, y + 6, standingStone(world, n.letter)).setOrigin(0.5, 1).setScale(0.5).setDepth(y + 6);
    world.npcs.push({ id: 'clue', sprite: world.add.sprite(x, y, 'px').setVisible(false) });
    if (!run.save.winter.names.includes(n.id)) marks.set(n.id, mark(world, x, y - 6, '글자가 새겨진 선돌', 0x8fd8ff));
  }
  ui.hooks.nameFound = (id) => {
    for (const o of marks.get(id) ?? []) {
      world.tweens.killTweensOf(o);
      o.destroy();
    }
    marks.delete(id);
  };
}

/** 눈 덮인 선돌과 빛나는 글자 (코드로 그림) */
function standingStone(scene: Phaser.Scene, letter: string): string {
  const key = `name-stone-${letter}`;
  if (scene.textures.exists(key)) return key;
  const t = scene.textures.createCanvas(key, 40, 64)!;
  const g = t.context;
  const r = (c: string, x: number, y: number, w: number, h: number) => ((g.fillStyle = c), g.fillRect(x * 2, y * 2, w * 2, h * 2));
  for (const [y, x, w] of [[2, 6, 7], [3, 4, 11], [4, 3, 13], [6, 2, 15], [27, 1, 17], [30, 3, 14]]) r('#232c48', x, y, w, y === 6 ? 21 : y === 27 ? 3 : 2);
  for (const [y, x, w, h] of [[3, 6, 7, 1], [4, 4, 11, 2], [6, 3, 13, 21], [27, 2, 15, 2]]) r('#7484a4', x, y, w, h);
  r('#93a4c2', 4, 6, 3, 19);
  r('#56658a', 13, 8, 3, 18);
  // 머리와 발치의 눈
  for (const [y, x, w] of [[1, 6, 7], [2, 4, 11], [3, 3, 13], [4, 3, 6], [4, 12, 4], [26, 1, 5], [27, 0, 9], [28, 0, 19], [29, 1, 17]]) r('#f4f9ff', x, y, w, 1);
  g.font = 'bold 22px system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#1c2a4c';
  g.fillText(letter, 20, 33);
  g.fillStyle = '#c8f2ff';
  g.fillText(letter, 19, 32);
  t.refresh();
  return key;
}

export function placeClues(world: WorldScene) {
  placeStones(world);
  const marks = new Map<string, Phaser.GameObjects.GameObject[]>();
  for (const c of CLUES) {
    if (c.map !== world.map.id) continue;
    const x = (c.x + 0.5) * TILE;
    const y = (c.y + 0.5) * TILE;
    world.npcs.push({ id: 'clue', sprite: world.add.sprite(x, y, 'px').setVisible(false) });
    if (run.save.story.clues.includes(c.id)) continue;
    marks.set(c.id, mark(world, x, y, c.name, 0xffe08a));
  }
  ui.hooks.clueFound = (id) => {
    for (const o of marks.get(id) ?? []) {
      world.tweens.killTweensOf(o);
      o.destroy();
    }
    marks.delete(id);
  };
}

/** 살펴볼 자리의 빛과 이름 */
function mark(world: WorldScene, x: number, y: number, text: string, color: number): Phaser.GameObjects.GameObject[] {
  const glow = world.add.image(x, y, 'glow').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.45).setScale(0.7).setDepth(9000);
  const name = world.add.text(x, y - 14, text, { fontFamily: 'system-ui, sans-serif', fontSize: '6px', color: '#ffe9b0', stroke: '#000000', strokeThickness: 2 }).setOrigin(0.5, 1).setResolution(6).setDepth(9001);
  if (!settings.lowFx) world.tweens.add({ targets: glow, alpha: 0.9, scale: 0.95, yoyo: true, repeat: -1, duration: 900, ease: 'Sine.easeInOut' });
  return [glow, name];
}

/** 균열을 닫은 자리에서 목소리가 들린다. 못 듣고 지나쳐도 다음 균열에서 다시 */
export function placeEcho(world: WorldScene, x: number, y: number) {
  const e = nextEcho(run.save);
  if (!e) return;
  const objs = mark(world, x, y, e.name, 0xb48aff);
  const npc = { id: 'clue' as const, sprite: world.add.sprite(x, y, 'px').setVisible(false) };
  world.npcs.push(npc);
  ui.hooks.clueFound = () => {
    for (const o of objs) {
      world.tweens.killTweensOf(o);
      o.destroy();
    }
    world.npcs = world.npcs.filter((n) => n !== npc);
  };
}
