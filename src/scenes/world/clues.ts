/**
 * 넓은 지역의 이야기 단서: 명소 앞에서 반짝이고, 다가가 살펴볼 수 있다
 */
import Phaser from 'phaser';
import { TILE } from '../../config';
import { CLUES } from '../../data/chapters';
import { settings } from '../../input/controls';
import { run } from '../../state/game';
import { nextEcho } from '../../systems/story';
import { ui } from '../../ui/ui';
import type { WorldScene } from '../WorldScene';

export function placeClues(world: WorldScene) {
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
