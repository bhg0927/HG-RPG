/**
 * 돌로 두른 화톳불 자리: 고개와 호수의 화톳불, 왕좌의 화로가 함께 쓴다.
 */
import Phaser from 'phaser';
import { settings } from '../../input/controls';
import { tidy } from '../cute';

/** 돌로 두른 화톳불 자리 (코드로 그림) */
function hearth(scene: Phaser.Scene): string {
  const key = 'beacon-hearth';
  if (scene.textures.exists(key)) return key;
  const t = scene.textures.createCanvas(key, 56, 40)!;
  const g = t.context;
  const r = (c: string, x: number, y: number, w: number, h: number) => ((g.fillStyle = c), g.fillRect(x * 2, y * 2, w * 2, h * 2));
  // 재 · 엇갈린 장작 · 둥글게 두른 돌
  for (const [y, x, w] of [[6, 7, 14], [7, 5, 18], [8, 4, 20], [9, 4, 20], [10, 4, 20], [11, 5, 18], [12, 7, 14]]) r('#3a3440', x, y, w, 1);
  for (const [y, x, w] of [[8, 8, 12], [9, 7, 14], [10, 8, 12]]) r('#6a6474', x, y, w, 1);
  for (let k = 0; k < 9; k++) {
    for (const [x, c] of [[9 + k, '#8a5c3c'], [17 - k, '#74492e']] as const) {
      const y = 4 + Math.round(k * 0.7);
      r('#2a1c18', x - 1, y - 1, 4, 4);
      r(c, x, y, 2, 2);
    }
  }
  const stones = [[8, 4], [12, 3], [16, 4], [4, 6], [20, 6], [2, 9], [22, 9], [4, 12], [20, 12], [8, 14], [12, 15], [16, 14]];
  for (const [n, [x, y]] of stones.entries()) {
    if (n < 3) continue; // 뒤쪽 돌은 장작에 가린다
    r('#262030', x - 1, y - 1, 6, 5);
    r('#8890a4', x, y, 4, 3);
    r(n % 2 ? '#eef4fb' : '#bcc5d6', x, y, 4, 1);
  }
  t.refresh();
  return key;
}

export interface Hearth {
  base: Phaser.GameObjects.Image;
  flame: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image | null;
}

/** 자리 하나를 놓는다. x 는 가운데, by 는 아랫변 */
export function placeHearth(scene: Phaser.Scene, x: number, by: number): Hearth {
  const base = scene.add.image(x, by + 2, hearth(scene)).setOrigin(0.5, 1).setScale(0.5).setDepth(by - 1);
  const flame = tidy(scene.add.image(x, by - 2, 'lpc-town', 'fire0')).setOrigin(0.5, 1).setScale(0.62).setDepth(by);
  const glow = settings.lowFx ? null : scene.add.image(x, by - 10, 'glow').setTint(0xffa050).setBlendMode(Phaser.BlendModes.ADD).setDepth(by + 1).setScale(2.2);
  return { base, flame, glow };
}

/** 불길의 크기 (0 이면 꺼진다) */
export function setHeat({ flame, glow }: Pick<Hearth, 'flame' | 'glow'>, heat: number) {
  flame.setVisible(heat > 0).setScale(0.62 * (0.45 + 0.55 * heat));
  glow?.setVisible(heat > 0);
}

/** 불꽃이 너울거린다 (매 프레임) */
export function flicker({ flame, glow }: Pick<Hearth, 'flame' | 'glow'>, time: number) {
  if (!flame.visible) return;
  const n = Math.floor(time / 110) % 5;
  if (flame.getData('n') !== n) tidy(flame.setData('n', n).setTexture('lpc-town', `fire${n}`));
  glow?.setAlpha(0.42 + 0.1 * Math.sin(time * 0.006 + flame.x));
}
