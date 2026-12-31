/**
 * 겨울의 왕좌에 까는 얼음 바닥(코드로 그림)과 왕좌(art/rooms)
 */
import Phaser from 'phaser';
import { ROOMS } from '../winterRooms';

type Px = (c: string, x: number, y: number, w: number, h: number) => void;

/** 2배로 찍은 점 그림. 게임 한 점 = 그림 두 점 */
function canvas(scene: Phaser.Scene, key: string, w: number, h: number, draw: (r: Px) => void): string {
  if (scene.textures.exists(key)) return key;
  const t = scene.textures.createCanvas(key, w * 2, h * 2)!;
  const g = t.context;
  draw((c, x, y, a, b) => ((g.fillStyle = c), g.fillRect(Math.round(x) * 2, Math.round(y) * 2, Math.round(a) * 2, Math.round(b) * 2)));
  t.refresh();
  return key;
}

/** 둥근 얼음판: 테두리 두 줄과 여덟 갈래 금 */
const plate = (scene: Phaser.Scene) =>
  canvas(scene, 'throne-floor', 196, 148, (r) => {
    const disc = (c: string, rx: number, ry: number) => {
      for (let y = -ry; y < ry; y++) {
        const half = Math.round(rx * Math.sqrt(1 - ((y + 0.5) / ry) ** 2));
        r(c, 98 - half, 74 + y, half * 2, 1);
      }
    };
    disc('#4a699c', 98, 74);
    disc('#a9c4e2', 95, 71);
    disc('#5f82b4', 86, 64);
    disc('#7e9fcb', 84, 62);
    disc('#6a8dbe', 50, 37);
    disc('#88a9d3', 48, 35);
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      const long = i % 2 === 0;
      for (let k = long ? 50 : 74; k < 84; k += 1) {
        const wob = Math.round(Math.sin(k * 0.45 + i * 2) * 1.2);
        r(long ? '#e6f4ff' : '#5f82b4', 98 + Math.cos(a) * k + wob, 74 + Math.sin(a) * k * 0.745, 1, 1);
      }
    }
    // 흩어진 눈
    for (let i = 0; i < 46; i++) {
      const a = i * 2.4;
      const k = 20 + ((i * 37) % 70);
      r('#e9f3fc', 98 + Math.cos(a) * k, 74 + Math.sin(a) * k * 0.74, 3 + (i % 5), 1 + (i % 2));
    }
  });

export function placeThrone(scene: Phaser.Scene, x: number, y: number) {
  scene.add.image(x, y + 8, plate(scene)).setScale(0.5).setDepth(0.6);
  scene.add.image(x, y - 14, ROOMS, 'throne').setOrigin(0.5, 1).setScale(0.5).setDepth(y - 18);
}

/** 가운데만 뚫린 어둠. 두 배로 늘려 쓴다 (화면 어디에 불이 있어도 끝이 보이지 않는 크기) */
export function nightTexture(scene: Phaser.Scene, safe: number): string {
  const key = 'throne-night';
  if (scene.textures.exists(key)) return key;
  const S = 640;
  const t = scene.textures.createCanvas(key, S, S)!;
  const g = t.context;
  const r = safe / 2;
  const grad = g.createRadialGradient(S / 2, S / 2, r * 0.85, S / 2, S / 2, r * 3.2);
  for (const [at, a] of [[0, 0], [0.12, 0.16], [0.35, 0.46], [1, 0.7]] as const) grad.addColorStop(at, `rgba(6, 12, 38, ${a})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  t.refresh();
  return key;
}
