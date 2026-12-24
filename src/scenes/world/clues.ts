/**
 * 넓은 지역의 이야기 단서: 명소 앞에서 반짝이고, 다가가 살펴볼 수 있다
 */
import Phaser from 'phaser';
import { TILE } from '../../config';
import { CLUES } from '../../data/chapters';
import { settings } from '../../input/controls';
import { run } from '../../state/game';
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
    const glow = world.add.image(x, y, 'glow').setTint(0xffe08a).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.45).setScale(0.7).setDepth(9000);
    const name = world.add.text(x, y - 14, c.name, { fontFamily: 'system-ui, sans-serif', fontSize: '6px', color: '#ffe9b0', stroke: '#000000', strokeThickness: 2 }).setOrigin(0.5, 1).setResolution(6).setDepth(9001);
    if (!settings.lowFx) world.tweens.add({ targets: glow, alpha: 0.9, scale: 0.95, yoyo: true, repeat: -1, duration: 900, ease: 'Sine.easeInOut' });
    marks.set(c.id, [glow, name]);
  }
  ui.hooks.clueFound = (id) => {
    for (const o of marks.get(id) ?? []) {
      world.tweens.killTweensOf(o);
      o.destroy();
    }
    marks.delete(id);
  };
}
