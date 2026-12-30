/**
 * 겨울의 왕좌에 까는 얼음 바닥과 왕좌 (코드로 그림)
 */
import Phaser from 'phaser';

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
    disc('#7d9fca', 98, 74);
    disc('#c6dcf2', 95, 71);
    disc('#8fb0d8', 86, 64);
    disc('#b4cfec', 84, 62);
    disc('#a4c3e6', 50, 37);
    disc('#b9d4ef', 48, 35);
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      const long = i % 2 === 0;
      for (let k = long ? 50 : 74; k < 84; k += 1) {
        const wob = Math.round(Math.sin(k * 0.45 + i * 2) * 1.2);
        r(long ? '#e6f4ff' : '#8fb0d8', 98 + Math.cos(a) * k + wob, 74 + Math.sin(a) * k * 0.745, 1, 1);
      }
    }
    // 흩어진 눈
    for (let i = 0; i < 46; i++) {
      const a = i * 2.4;
      const k = 20 + ((i * 37) % 70);
      r('#e9f3fc', 98 + Math.cos(a) * k, 74 + Math.sin(a) * k * 0.74, 3 + (i % 5), 1 + (i % 2));
    }
  });

/** 얼음 기둥이 부챗살로 선 왕좌 */
const chair = (scene: Phaser.Scene) =>
  canvas(scene, 'throne-chair', 76, 78, (r) => {
    const shard = (x: number, top: number, w: number, foot: number) => {
      for (let y = top; y < foot; y++) {
        const k = Math.min(1, (y - top) / 16);
        const half = Math.max(1, (w / 2) * k);
        r('#1f3566', x - half - 1, y, half * 2 + 2, 1);
        r('#4f86c4', x - half, y, half * 2, 1);
        r('#a9dcf8', x - half, y, Math.max(1, half * 0.7), 1);
        r('#eefaff', x - half, y, 1, 1);
        r('#2f5a9c', x + half - Math.max(1, half * 0.5), y, Math.max(1, half * 0.5), 1);
      }
    };
    shard(8, 34, 10, 72);
    shard(68, 34, 10, 72);
    shard(18, 18, 12, 72);
    shard(58, 18, 12, 72);
    shard(28, 6, 12, 70);
    shard(48, 6, 12, 70);
    shard(38, 0, 14, 66);
    // 앉는 자리 (비어 있다)
    r('#16264c', 23, 34, 30, 32);
    r('#0e1836', 26, 36, 24, 22);
    r('#1f3566', 18, 56, 40, 16);
    r('#6ea6da', 19, 56, 38, 3);
    r('#3b6cae', 19, 59, 38, 9);
    r('#28508c', 19, 68, 38, 4);
    // 쌓인 눈
    for (const [x, y, w] of [[2, 71, 72], [0, 73, 76], [4, 75, 68], [17, 55, 9], [50, 55, 9], [30, 65, 16]]) r('#f4f9ff', x, y, w, 2);
  });

export function placeThrone(scene: Phaser.Scene, x: number, y: number) {
  scene.add.image(x, y + 8, plate(scene)).setScale(0.5).setDepth(0.6);
  scene.add.image(x, y - 14, chair(scene)).setOrigin(0.5, 1).setScale(0.5).setDepth(y - 18);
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
