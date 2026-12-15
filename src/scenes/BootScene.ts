import Phaser from 'phaser';

/**
 * M0용 임시 그림을 코드로 만든다 (외부 이미지 파일 없음).
 * M1부터 무료 픽셀아트 에셋으로 교체할 예정.
 */

type Palette = Record<string, number>;

/** 문자 지도로 픽셀아트 텍스처 만들기. '.' = 투명 */
function pixelTexture(scene: Phaser.Scene, key: string, rows: string[], palette: Palette): void {
  const w = rows[0].length;
  rows.forEach((r, i) => {
    if (r.length !== w) throw new Error(`${key} ${i}번째 줄 길이가 ${r.length} (기대 ${w})`);
  });
  const g = scene.add.graphics();
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      const color = palette[ch];
      if (color === undefined) throw new Error(`${key}: 팔레트에 없는 문자 '${ch}'`);
      g.fillStyle(color, 1);
      g.fillRect(x, y, 1, 1);
    }
  });
  g.generateTexture(key, w, rows.length);
  g.destroy();
}

function drawTexture(scene: Phaser.Scene, key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void) {
  const g = scene.add.graphics();
  draw(g);
  g.generateTexture(key, w, h);
  g.destroy();
}

/** 결정적 난수 (매번 같은 모양의 풀밭) */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  create() {
    // 견습 기사
    pixelTexture(this, 'player', [
      '......RR........',
      '.....HHHHHH.....',
      '....HhhhhhhH....',
      '....HhVVVVhH....',
      '....HhhhhhhH....',
      '.....HHHHHH.....',
      '....BBBBBBBB....',
      '...SBbbbbbbBS...',
      '...SBbYYbbbBS...',
      '...SBbbbbbbBS...',
      '....BBBBBBBB....',
      '....BLLLLLLB....',
      '.....PP..PP.....',
      '.....PP..PP.....',
      '.....KK..KK.....',
      '................',
    ], {
      R: 0xd64545, H: 0x4a5160, h: 0xc8ced8, V: 0x1d2028, B: 0x1f3a6b, b: 0x3b6fd1,
      Y: 0xf2c14e, S: 0xaab3bf, L: 0x6b4a2b, P: 0x4a4f5a, K: 0x3a2a1c,
    });

    pixelTexture(this, 'slime', [
      '....OOOOOOOO....',
      '..OOggggggllOO..',
      '.OggggggggglllO.',
      'OgggggggggggllgO',
      'OggWWgggggWWgggO',
      'OggWDgggggWDgggO',
      'OggggggggggggggO',
      'OggggggMMggggggO',
      'OddgggggggggggdO',
      '.OdddggggggdddO.',
      '..OOddddddddOO..',
      '....OOOOOOOO....',
    ], { O: 0x1e5631, g: 0x4caf50, l: 0xa5e8a8, d: 0x2e7d32, W: 0xffffff, D: 0x102010, M: 0x1b3d1f });

    pixelTexture(this, 'goblin', [
      '................',
      '.....OOOOOO.....',
      'OO..OggggggO..OO',
      'OgOOggggggggOOgO',
      '.OggRRggggRRggO.',
      '..OggggNNggggO..',
      '...OgTTTTTTgO...',
      '....OOOOOOOO....',
      '...OvvvvvvvvO...',
      '..gOvvvvvvvvOg..',
      '..gOvvLLLLvvOgs.',
      '...OvvvvvvvvO.s.',
      '....OccOOccO....',
      '....OccO.OccO...',
      '...OOOO..OOOO...',
      '................',
    ], {
      O: 0x1a2b12, g: 0x7cb342, R: 0xff3b30, N: 0x558b2f, T: 0xf5f5dc,
      v: 0x6d4c41, L: 0x3e2723, c: 0x4e342e, s: 0xcfd8dc,
    });

    pixelTexture(this, 'sword', [
      '..G...........',
      'hhGssssssssssw',
      '..G...........',
    ], { h: 0x5d4037, G: 0xf2c14e, s: 0xdfe6ee, w: 0xffffff });

    // 풀밭 (32x32 반복 타일)
    drawTexture(this, 'grass', 32, 32, (g) => {
      const rnd = seeded(7);
      g.fillStyle(0x4d7a3a, 1);
      g.fillRect(0, 0, 32, 32);
      for (let i = 0; i < 70; i++) {
        g.fillStyle(rnd() < 0.5 ? 0x5a8a44 : 0x426b32, 1);
        g.fillRect(Math.floor(rnd() * 32), Math.floor(rnd() * 32), 1, 1 + Math.floor(rnd() * 2));
      }
      if (rnd() < 0.9) {
        g.fillStyle(0xe8d36a, 1);
        g.fillRect(Math.floor(rnd() * 30), Math.floor(rnd() * 30), 1, 1);
      }
    });

    // 성벽 돌
    drawTexture(this, 'wall', 16, 16, (g) => {
      g.fillStyle(0x6b6f78, 1);
      g.fillRect(0, 0, 16, 16);
      g.fillStyle(0x50545c, 1);
      g.fillRect(0, 7, 16, 1);
      g.fillRect(0, 15, 16, 1);
      g.fillRect(7, 0, 1, 7);
      g.fillRect(3, 8, 1, 7);
      g.fillRect(12, 8, 1, 7);
      g.fillStyle(0x858a94, 1);
      g.fillRect(1, 1, 5, 1);
      g.fillRect(9, 1, 5, 1);
      g.fillRect(5, 9, 6, 1);
    });

    drawTexture(this, 'rock', 16, 14, (g) => {
      g.fillStyle(0x3d3f45, 1);
      g.fillEllipse(8, 8, 16, 12);
      g.fillStyle(0x7a7e88, 1);
      g.fillEllipse(8, 7, 14, 10);
      g.fillStyle(0x9aa0ab, 1);
      g.fillEllipse(6, 5, 6, 3);
    });

    drawTexture(this, 'bush', 16, 14, (g) => {
      g.fillStyle(0x234d20, 1);
      g.fillCircle(5, 8, 5);
      g.fillCircle(11, 8, 5);
      g.fillCircle(8, 5, 5);
      g.fillStyle(0x2f6b2a, 1);
      g.fillCircle(6, 7, 3);
      g.fillCircle(10, 5, 3);
    });

    drawTexture(this, 'shadow', 12, 5, (g) => {
      g.fillStyle(0x000000, 0.3);
      g.fillEllipse(6, 2.5, 12, 5);
    });

    // 베기 궤적 (오른쪽을 향한 초승달)
    drawTexture(this, 'slash', 40, 40, (g) => {
      g.lineStyle(4, 0xffffff, 0.95);
      g.beginPath();
      g.arc(20, 20, 15, -1.15, 1.15);
      g.strokePath();
      g.lineStyle(2, 0xfff3c4, 0.8);
      g.beginPath();
      g.arc(20, 20, 11, -0.9, 0.9);
      g.strokePath();
    });

    drawTexture(this, 'enemy-slash', 40, 40, (g) => {
      g.lineStyle(3, 0xff5a4a, 0.95);
      g.beginPath();
      g.arc(20, 20, 15, -1.0, 1.0);
      g.strokePath();
    });

    drawTexture(this, 'px', 2, 2, (g) => {
      g.fillStyle(0xffffff, 1);
      g.fillRect(0, 0, 2, 2);
    });

    this.scene.start('arena');
  }
}
