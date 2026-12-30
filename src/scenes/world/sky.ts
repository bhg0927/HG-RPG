/**
 * 날씨의 화면과 소리. 빗줄기 · 재 · 불티는 화면을 덮는 무늬 한두 장을 흘려서 그린다 (알갱이를 하나씩 움직이지 않아 가볍다).
 */
import Phaser from 'phaser';
import { setRain } from '../../audio/rain';
import { sfx } from '../../audio/sfx';
import { settings } from '../../input/controls';
import { run } from '../../state/game';
import { hasSky, RAIN_SOUND, type Weather, WEATHER_NEWS, WEATHER_TINT, weatherAt } from '../../systems/weather';
import type { Stag } from '../../entities/Stag';
import { isWinterBoss } from '../../systems/awaken';
import type { Nameless } from '../../entities/Nameless';
import type { Vice } from '../../entities/Vice';
import { winterHere } from '../../systems/story';
import { mix } from '../../systems/daytime';
import { ui } from '../../ui/ui';
import type { WorldScene } from '../WorldScene';

const PAD = 24;

/** 흘러가는 무늬 한 장: 그림 · 짙기 · 초당 움직임 · 크기 · 빛나나 */
interface Layer {
  tex: string;
  alpha: number;
  vx: number;
  vy: number;
  scale: number;
  add?: boolean;
  /** 어둠(8900) 위에 그리나 */
  above?: boolean;
}
const LAYERS: Record<Weather, Layer[]> = {
  clear: [],
  rain: [{ tex: 'wx-rain', alpha: 0.55, vx: -70, vy: 430, scale: 1 }, { tex: 'wx-rain', alpha: 0.32, vx: -50, vy: 320, scale: 0.7 }],
  storm: [{ tex: 'wx-rain', alpha: 0.75, vx: -150, vy: 560, scale: 1.15 }, { tex: 'wx-rain', alpha: 0.5, vx: -110, vy: 430, scale: 0.8 }],
  downpour: [{ tex: 'wx-rain', alpha: 0.72, vx: -40, vy: 560, scale: 1.1 }, { tex: 'wx-rain', alpha: 0.48, vx: -30, vy: 430, scale: 0.75 }],
  fog: [{ tex: 'wx-fog', alpha: 0.62, vx: 9, vy: 2, scale: 3 }, { tex: 'wx-fog', alpha: 0.42, vx: -6, vy: 3, scale: 2 }],
  ash: [{ tex: 'wx-ash', alpha: 0.95, vx: 16, vy: 26, scale: 1 }, { tex: 'wx-ash', alpha: 0.65, vx: 9, vy: 17, scale: 0.7 }],
  cinder: [{ tex: 'wx-cinder', alpha: 0.9, vx: 190, vy: 46, scale: 1, add: true, above: true }, { tex: 'wx-cinder', alpha: 0.55, vx: 130, vy: 30, scale: 0.7, add: true, above: true }],
  snow: [{ tex: 'wx-snow', alpha: 0.9, vx: 10, vy: 30, scale: 1 }, { tex: 'wx-snow', alpha: 0.6, vx: 5, vy: 19, scale: 0.65 }],
  blizzard: [{ tex: 'wx-snow', alpha: 1, vx: -210, vy: 95, scale: 1.15, above: true }, { tex: 'wx-snow', alpha: 0.8, vx: -150, vy: 60, scale: 0.75, above: true }, { tex: 'wx-fog', alpha: 0.5, vx: -90, vy: 12, scale: 3 }],
};

/** 되풀이해도 이음새가 없는 무늬 (가장자리에 걸친 것은 반대쪽에도 그린다) */
function pattern(scene: Phaser.Scene, key: string, size: number, draw: (g: CanvasRenderingContext2D, rnd: () => number) => void, smooth = false) {
  if (scene.textures.exists(key)) return;
  const t = scene.textures.createCanvas(key, size, size)!;
  let s = 12345 + key.length * 77;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  draw(t.context, rnd);
  t.refresh();
  if (smooth) t.setFilter(Phaser.Textures.FilterMode.LINEAR);
}
/** 같은 것을 아홉 자리에 그려 가장자리를 잇는다 */
const wrapped = (g: CanvasRenderingContext2D, size: number, fn: () => void) => {
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
    g.save();
    g.translate(dx, dy);
    fn();
    g.restore();
  }
};

function textures(scene: Phaser.Scene) {
  pattern(scene, 'wx-rain', 128, (g, rnd) => {
    for (let i = 0; i < 46; i++) {
      const [x, y, len, a] = [rnd() * 128, rnd() * 128, 7 + rnd() * 9, 0.45 + rnd() * 0.55];
      wrapped(g, 128, () => {
        g.strokeStyle = `rgba(214,230,255,${a})`;
        g.lineWidth = 0.8;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x - len * 0.17, y + len);
        g.stroke();
      });
    }
  });
  if (!scene.textures.exists('wx-drop')) {
    const t = scene.textures.createCanvas('wx-drop', 12, 7)!;
    t.context.strokeStyle = '#dcebff';
    t.context.lineWidth = 1.4;
    t.context.beginPath();
    t.context.ellipse(6, 3.5, 5, 2.5, 0, 0, Math.PI * 2);
    t.context.stroke();
    t.refresh();
  }
  pattern(scene, 'wx-ash', 128, (g, rnd) => {
    for (let i = 0; i < 60; i++) {
      const [x, y, r, v] = [rnd() * 128, rnd() * 128, 0.9 + rnd() * 1.1, 150 + rnd() * 80];
      wrapped(g, 128, () => {
        g.fillStyle = `rgba(${v},${v * 0.95},${v * 0.92},0.85)`;
        g.fillRect(x, y, r * 1.5, r);
      });
    }
  });
  pattern(scene, 'wx-snow', 128, (g, rnd) => {
    for (let i = 0; i < 54; i++) {
      const [x, y, r] = [Math.floor(rnd() * 128), Math.floor(rnd() * 128), rnd() < 0.3 ? 2 : 1];
      g.fillStyle = `rgba(255,255,255,${0.7 + rnd() * 0.3})`;
      g.fillRect(x, y, r, r);
    }
  });
  pattern(scene, 'wx-cinder', 128, (g, rnd) => {
    for (let i = 0; i < 26; i++) {
      const [x, y, len] = [rnd() * 128, rnd() * 128, 2 + rnd() * 5];
      const color = ['255,150,50', '255,200,90', '255,96,32'][i % 3];
      wrapped(g, 128, () => {
        g.strokeStyle = `rgba(${color},0.95)`;
        g.lineWidth = 1;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x - len, y - len * 0.24);
        g.stroke();
      });
    }
  });
  pattern(scene, 'wx-fog', 128, (g, rnd) => {
    for (let i = 0; i < 26; i++) {
      const [x, y, r, a] = [rnd() * 128, rnd() * 128, 16 + rnd() * 26, 0.1 + rnd() * 0.14];
      wrapped(g, 128, () => {
        const c = g.createRadialGradient(x, y, 0, x, y, r);
        c.addColorStop(0, `rgba(206,220,226,${a})`);
        c.addColorStop(1, 'rgba(206,220,226,0)');
        g.fillStyle = c;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      });
    }
  }, true);
}

/** 지금 하늘. 긴 겨울이 오면 요새에는 늘 눈이 내리고, 고개에서는 화톳불이 꺼진 구역에 눈보라가 친다 */
function skyNow(world: WorldScene): { kind: Weather; power: number } {
  const { winter } = world;
  if (winter) return winter.storm > 0.5 ? { kind: 'blizzard', power: winter.storm * 2 - 1 } : { kind: 'snow', power: 1 - winter.storm * 2 };
  if (world.boss && isWinterBoss(world.boss.kind) && (world.boss as Stag | Vice | Nameless).raging) return { kind: 'blizzard', power: 0.7 };
  if (world.map.id === 'town' && winterHere(run.save)) return { kind: 'snow', power: 1 };
  return weatherAt(run.save.clock, world.map.id);
}

export class Sky {
  private layers: { img: Phaser.GameObjects.TileSprite; def: Layer; ox: number; oy: number }[] = [];
  private kind: Weather = 'clear';
  private low = false;
  private readonly told: { kind: Weather };
  private boltAt = 0;
  private drops: Phaser.GameObjects.Image[] = [];
  private dropAt = 0;
  /** 날씨가 화면에 곱하는 색 · 햇볕을 가리는 정도 (밤낮 화면이 읽는다) */
  tint = 0xffffff;
  gloom = 0;

  constructor(private readonly world: WorldScene) {
    // 들어올 때 이미 내리던 날씨는 따로 알리지 않는다
    this.told = { kind: hasSky(world.map.id) ? skyNow(world).kind : 'clear' };
    if (hasSky(world.map.id)) textures(world);
  }

  private set(kind: Weather) {
    this.kind = kind;
    this.low = settings.lowFx;
    for (const l of this.layers) l.img.destroy();
    const defs = settings.lowFx ? LAYERS[kind].slice(0, 1) : LAYERS[kind];
    this.layers = defs.map((def) => {
      const img = this.world.add.tileSprite(0, 0, 8, 8, def.tex).setOrigin(0, 0).setDepth(def.above ? 8910 : 8850).setTileScale(def.scale).setAlpha(0);
      if (def.add) img.setBlendMode(Phaser.BlendModes.ADD);
      return { img, def, ox: 0, oy: 0 };
    });
    this.boltAt = this.world.time.now + 5000 + Math.random() * 6000;
  }

  /** 땅에 튀는 빗방울 */
  private splash(time: number, v: { x: number; y: number; w: number; h: number }, power: number) {
    if (settings.lowFx || time < this.dropAt) return;
    this.dropAt = time + 60 / Math.max(0.2, power);
    const free = this.drops.find((d) => !d.visible);
    const d = free ?? (this.drops.length < 10 ? this.world.add.image(0, 0, 'wx-drop').setDepth(1.4) : null);
    if (!d) return;
    if (!free) this.drops.push(d);
    d.setPosition(v.x + Math.random() * v.w, v.y + Math.random() * v.h).setVisible(true).setAlpha(0.8).setScale(0.15);
    this.world.tweens.add({ targets: d, scale: 0.5, alpha: 0, duration: 320, onComplete: () => d.setVisible(false) });
  }

  /** 번개: 화면이 한 번 옅게 밝아지고, 조금 뒤 천둥 */
  private bolt(time: number) {
    if (time < this.boltAt) return;
    this.boltAt = time + 14000 + Math.random() * 16000;
    if (!settings.lowFx) this.world.cameras.main.flash(420, 120, 135, 165);
    this.world.time.delayedCall(500 + Math.random() * 1500, () => sfx('thunder'));
  }

  update(time: number, delta: number) {
    const { world } = this;
    if (!hasSky(world.map.id)) {
      setRain(0);
      return;
    }
    const { kind, power } = skyNow(world);
    if (kind !== this.told.kind) {
      this.told.kind = kind;
      if (kind !== 'clear') ui.toast(WEATHER_NEWS[kind], 'info');
    }
    if (kind !== this.kind || this.low !== settings.lowFx) this.set(kind);
    this.tint = mix(0xffffff, WEATHER_TINT[kind], power);
    this.gloom = power;
    setRain(RAIN_SOUND[kind] * power);
    if (kind === 'clear') return;
    const cam = world.cameras.main;
    const w = Math.ceil(cam.width / cam.zoom) + PAD * 2;
    const h = Math.ceil(cam.height / cam.zoom) + PAD * 2;
    const live = cam.worldView.width > 0;
    const x = (live ? cam.worldView.x : world.player.x - w / 2) - PAD;
    const y = (live ? cam.worldView.y : world.player.y - h / 2) - PAD;
    const sec = Math.min(delta, 100) / 1000;
    for (const l of this.layers) {
      const { img, def } = l;
      if (img.width !== w || img.height !== h) img.setSize(w, h);
      // 무늬는 땅에 붙어 있고(카메라가 움직여도 따라오지 않게) 바람과 함께 흐른다
      l.ox = (l.ox + def.vx * sec) % (128 * def.scale);
      l.oy = (l.oy + def.vy * sec) % (128 * def.scale);
      img.setPosition(x, y).setTilePosition((x - l.ox) / def.scale, (y - l.oy) / def.scale).setAlpha(def.alpha * power);
    }
    if (RAIN_SOUND[kind] > 0) this.splash(time, { x, y, w, h }, power);
    if (kind === 'storm' && power > 0.8) this.bolt(time);
  }
}
