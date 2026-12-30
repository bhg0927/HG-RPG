/**
 * 돌로 두른 화톳불 자리: 고개와 호수의 화톳불, 왕좌의 화로가 함께 쓴다.
 */
import Phaser from 'phaser';
import { settings } from '../../input/controls';
import { WINTER } from '../lpcPass';

export interface Hearth {
  base: Phaser.GameObjects.Image;
  flame: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image | null;
}

/** 자리 하나를 놓는다. x 는 가운데, by 는 아랫변 */
export function placeHearth(scene: Phaser.Scene, x: number, by: number): Hearth {
  const base = scene.add.image(x, by + 2, WINTER, 'beacon-cold').setOrigin(0.5, 1).setScale(0.5).setDepth(by);
  // 불길은 장작 자리를 밑동으로 커진다 (한 칸 54도트 가운데 아래에서 25)
  const flame = scene.add.image(x, by + 2 - 25, WINTER, 'flame0').setOrigin(0.5, 1 - 25 / 54).setScale(0.5).setDepth(by + 0.1);
  const glow = settings.lowFx ? null : scene.add.image(x, by - 30, 'glow').setTint(0xffa050).setBlendMode(Phaser.BlendModes.ADD).setDepth(by + 1).setScale(2.6);
  return { base, flame, glow };
}

/** 불길의 크기 (0 이면 꺼진다) */
export function setHeat({ base, flame, glow }: Hearth, heat: number) {
  base.setFrame(heat > 0 ? 'beacon' : 'beacon-cold');
  flame.setVisible(heat > 0).setScale(0.5 * (0.45 + 0.55 * heat));
  glow?.setVisible(heat > 0);
}

/** 불꽃이 너울거린다 (매 프레임) */
export function flicker({ flame, glow }: Pick<Hearth, 'flame' | 'glow'>, time: number) {
  if (!flame.visible) return;
  const n = Math.floor(time / 110) % 5;
  if (flame.getData('n') !== n) flame.setData('n', n).setFrame(`flame${n}`);
  glow?.setAlpha(0.42 + 0.1 * Math.sin(time * 0.006 + flame.x));
}
