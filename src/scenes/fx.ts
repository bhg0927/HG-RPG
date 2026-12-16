/**
 * 분위기 연출: 지역마다 떠다니는 입자, 어두운 곳의 조명.
 * 둘 다 화면에 보이는 범위만 다룬다 (폰 성능).
 */
import Phaser from 'phaser';
import type { MapId } from '../data/maps';

// ---------------------------------------------------------------------------
// 떠다니는 입자
// ---------------------------------------------------------------------------

interface Mote {
  img: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  life: number;
  age: number;
  /** 반짝임 (반딧불) */
  blink: number;
  baseAlpha: number;
}

interface AmbientStyle {
  count: number;
  colors: number[];
  /** 속도 범위 */
  vx: [number, number];
  vy: [number, number];
  life: [number, number];
  scale: [number, number];
  alpha: number;
  glow?: boolean;
  blink?: boolean;
  /** 화면 아래에서 솟아오름 (불씨) */
  rise?: boolean;
}

const STYLES: Partial<Record<MapId, AmbientStyle[]>> = {
  town: [{ count: 8, colors: [0xffffff, 0xffe9b0, 0xffc8e0], vx: [4, 10], vy: [-2, 4], life: [5000, 9000], scale: [0.5, 0.8], alpha: 0.7 }],
  field: [{ count: 14, colors: [0xffffff, 0xfff3a0, 0xffd0e8], vx: [5, 14], vy: [-3, 5], life: [5000, 9000], scale: [0.5, 0.9], alpha: 0.75 }],
  forest: [
    { count: 14, colors: [0xd8ff7a, 0xfff07a], vx: [-6, 6], vy: [-6, 4], life: [3000, 6000], scale: [0.6, 0.9], alpha: 0.9, glow: true, blink: true },
    { count: 6, colors: [0xb0502a, 0xd8902a], vx: [3, 8], vy: [6, 12], life: [5000, 8000], scale: [0.6, 1], alpha: 0.8 },
  ],
  den: [{ count: 10, colors: [0xbab0a0, 0x8a8070], vx: [-3, 3], vy: [-2, 2], life: [4000, 8000], scale: [0.4, 0.7], alpha: 0.5 }],
  dungeon: [{ count: 12, colors: [0xd8cfb5, 0xa89a80], vx: [-3, 3], vy: [-3, 1], life: [4000, 8000], scale: [0.4, 0.7], alpha: 0.5 }],
  deep: [{ count: 12, colors: [0xd8cfb5, 0x9ab0d0], vx: [-3, 3], vy: [-3, 1], life: [4000, 8000], scale: [0.4, 0.7], alpha: 0.5 }],
  mine: [{ count: 14, colors: [0xd8c8a8, 0xb09a78], vx: [-4, 4], vy: [-2, 3], life: [4000, 8000], scale: [0.4, 0.8], alpha: 0.55 }],
  quarry: [{ count: 14, colors: [0xd8c8a8, 0xb09a78], vx: [-4, 4], vy: [-2, 3], life: [4000, 8000], scale: [0.4, 0.8], alpha: 0.55 }],
  swamp: [{ count: 16, colors: [0xb8ff8a, 0x8ae05a, 0xe0ffa0], vx: [-3, 3], vy: [-10, -4], life: [3000, 6000], scale: [0.5, 0.8], alpha: 0.75, glow: true, blink: true }],
  lair: [{ count: 16, colors: [0xb8ff8a, 0x8ae05a], vx: [-3, 3], vy: [-10, -4], life: [3000, 6000], scale: [0.5, 0.8], alpha: 0.75, glow: true, blink: true }],
  volcano: [
    { count: 16, colors: [0xffd040, 0xff8a30, 0xff5020], vx: [-5, 5], vy: [-22, -10], life: [2000, 4000], scale: [0.5, 0.9], alpha: 0.95, glow: true, rise: true },
    { count: 12, colors: [0x6a6060, 0x9a9090], vx: [2, 8], vy: [6, 14], life: [5000, 8000], scale: [0.5, 0.8], alpha: 0.6 },
  ],
  peak: [
    { count: 18, colors: [0xffd040, 0xff8a30, 0xff5020], vx: [-5, 5], vy: [-24, -12], life: [2000, 4000], scale: [0.5, 1], alpha: 0.95, glow: true, rise: true },
    { count: 10, colors: [0x6a6060, 0x9a9090], vx: [2, 8], vy: [6, 14], life: [5000, 8000], scale: [0.5, 0.8], alpha: 0.6 },
  ],
};

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Ambient {
  private motes: { m: Mote; st: AmbientStyle }[] = [];

  constructor(private readonly scene: Phaser.Scene, mapId: MapId) {
    const styles = STYLES[mapId] ?? [];
    for (const st of styles) {
      for (let i = 0; i < st.count; i++) {
        const img = scene.add.image(0, 0, st.glow ? 'glow' : 'px').setDepth(9400);
        if (st.glow) img.setBlendMode(Phaser.BlendModes.ADD);
        const m: Mote = { img, vx: 0, vy: 0, life: 1, age: 0, blink: Math.random() * 6, baseAlpha: st.alpha };
        this.respawn(m, st, true);
        this.motes.push({ m, st });
      }
    }
  }

  private respawn(m: Mote, st: AmbientStyle, anywhere: boolean) {
    const v = this.scene.cameras.main.worldView;
    const x = v.x + Math.random() * v.width;
    const y = st.rise && !anywhere ? v.bottom - Math.random() * 20 : v.y + Math.random() * v.height;
    m.vx = rnd(st.vx[0], st.vx[1]);
    m.vy = rnd(st.vy[0], st.vy[1]);
    m.life = rnd(st.life[0], st.life[1]);
    m.age = anywhere ? Math.random() * m.life : 0;
    const sc = rnd(st.scale[0], st.scale[1]) * (st.glow ? 0.18 : 1);
    m.img.setPosition(x, y).setScale(sc).setTint(st.colors[Math.floor(Math.random() * st.colors.length)]).setAlpha(0);
  }

  update(delta: number) {
    const v = this.scene.cameras.main.worldView;
    const dt = delta / 1000;
    for (const { m, st } of this.motes) {
      m.age += delta;
      m.img.x += m.vx * dt + Math.sin((m.age + m.blink * 1000) * 0.002) * 0.08;
      m.img.y += m.vy * dt;
      const out = m.img.x < v.x - 20 || m.img.x > v.right + 20 || m.img.y < v.y - 20 || m.img.y > v.bottom + 20;
      if (m.age >= m.life || out) {
        this.respawn(m, st, out && !st.rise);
        continue;
      }
      // 나타났다 사라지기
      const t = m.age / m.life;
      let a = m.baseAlpha * Math.min(1, t * 5, (1 - t) * 5);
      if (st.blink) a *= 0.45 + 0.55 * Math.abs(Math.sin(m.age * 0.003 + m.blink));
      m.img.setAlpha(a);
    }
  }
}

// ---------------------------------------------------------------------------
// 어둠과 조명
// ---------------------------------------------------------------------------

export interface LightSpot {
  x: number;
  y: number;
  r: number;
}

/** 지역별 어둠 (alpha · 색). 없는 지역은 밝다 */
export const DARKNESS: Partial<Record<MapId, { alpha: number; color: number }>> = {
  dungeon: { alpha: 0.5, color: 0x0a0608 },
  den: { alpha: 0.42, color: 0x06080a },
  deep: { alpha: 0.52, color: 0x06060c },
  mine: { alpha: 0.55, color: 0x0a0806 },
  quarry: { alpha: 0.45, color: 0x0a0806 },
  volcano: { alpha: 0.32, color: 0x1a0402 },
  peak: { alpha: 0.3, color: 0x1a0402 },
};

/**
 * 어둠 한 장(지도 크기)을 덮고, 매 프레임 빛이 있는 곳만 지운다.
 * 바닥의 빨간 예고가 묻히지 않게 플레이어 둘레는 넓게 밝힌다.
 */
export class Darkness {
  private readonly rt: Phaser.GameObjects.RenderTexture;
  private readonly stamp: Phaser.GameObjects.Image;
  private frame = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    w: number,
    h: number,
    private readonly cfg: { alpha: number; color: number },
  ) {
    this.rt = scene.add.renderTexture(0, 0, w, h).setOrigin(0, 0).setDepth(8900);
    this.stamp = scene.make.image({ key: 'light', add: false });
  }

  update(lights: LightSpot[]) {
    // 30fps 로 충분하다
    if (this.frame++ % 2) return;
    const v = this.scene.cameras.main.worldView;
    const rt = this.rt;
    rt.clear();
    rt.fill(this.cfg.color, this.cfg.alpha);
    for (const l of lights) {
      if (l.x + l.r < v.x || l.x - l.r > v.right || l.y + l.r < v.y || l.y - l.r > v.bottom) continue;
      this.stamp.setScale((l.r * 2) / 64);
      rt.erase(this.stamp, l.x, l.y);
    }
  }

  destroy() {
    this.rt.destroy();
    this.stamp.destroy();
  }
}
