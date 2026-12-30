/**
 * 긴 겨울: 고개와 호수의 화톳불 (지피기 · 지키기 · 녹이기), 눈보라의 흐린 시야, 호수의 살얼음, 요새에 쌓인 눈.
 */
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { DROPS, TILE } from '../../config';
import { LAKE_END, PASS_END } from '../../data/chapters';
import type { FireTrial, OpenFire } from '../../data/frozen';
import { lakeIce } from '../../data/lakeMap';
import { FIRE_FOES, FROZEN, type FrozenMap, LAST_FIRE, litFires } from '../../data/winterMaps';
import { iceSpike } from '../../entities/ice';
import type { Enemy } from '../../entities/Enemy';
import type { Bear } from '../../entities/enemies/winter';
import { resetControls, settings } from '../../input/controls';
import { build, gainExp, lastEmberGain, persist, run } from '../../state/game';
import { rollDrop } from '../../systems/loot';
import { expToNext } from '../../systems/progression';
import { BRUTE, CRACK, GUST, gustAt, LOGS, THIN, thinStep, VIGIL, vigilStep } from '../../systems/winter';
import { talkCampfire } from '../../ui/npc/campfire';
import { playLines } from '../../ui/npc/story';
import { ui } from '../../ui/ui';
import { tidy } from '../cute';
import type { WorldScene } from '../WorldScene';
import { spawnDrop, trackPity } from './loot';
import { makeEnemy, tierScale } from './spawns';

const dist = Phaser.Math.Distance.Between;
/** 눈보라가 걷히고 드리우는 빠르기 (초당) */
const CLEAR = 0.7;

interface Beacon {
  def: OpenFire;
  x: number;
  y: number;
  lit: boolean;
  flame: Phaser.GameObjects.Image;
  glow: Phaser.GameObjects.Image | null;
  name: Phaser.GameObjects.Text;
}

/** 둘레에 흩어진 장작 더미 */
interface Pile {
  x: number;
  y: number;
  parts: (Phaser.GameObjects.Image | Phaser.GameObjects.Text)[];
}
interface Vigil {
  b: Beacon;
  heat: number;
  wave: number;
  foes: Set<Enemy>;
  warnedAt: number;
  /** 지핀 뒤 지난 시간 */
  ms: number;
  /** 장작이 허락하는 불길 */
  cap: number;
  piles: Pile[];
  /** 메고 있는 장작 */
  load: Phaser.GameObjects.Image | null;
  wind: 'calm' | 'warn' | 'blow';
  /** 불을 덮치러 온 큰 곰 */
  brute: Bear | null;
  nextCrack: number;
}

const TRIAL_TEXT: Record<FireTrial, string> = {
  logs: '\n\n■ 남은 장작이 적다. 둘레에 흩어진 장작 더미를 날라 와야 불길이 끝까지 오른다.',
  gust: '\n\n■ 돌풍이 부는 자리. 바람이 불 때는 불에 바싹 붙어 몸으로 막아야 불길이 잦아들지 않는다.',
  brute: '\n\n■ 불빛을 싫어하는 큰 곰의 발자국. 곰이 불에 닿으면 불길이 줄어드니 그 전에 막아야 한다.',
  crack: '\n\n■ 불 둘레의 얼음에 금이 가 있다. 발밑에 붉은 원이 뜨면 얼음이 갈라져 솟기 전에 비켜설 것.',
};
const TRIAL_HINT: Record<FireTrial, string> = {
  logs: '둘레의 장작을 날라 와 불길을 키운다',
  gust: '돌풍이 불면 흰 고리 안으로. 몸으로 바람막이',
  brute: '두 번째 무리에 큰 곰. 불에 닿기 전에 막는다',
  crack: '발밑의 붉은 원에서 비켜서며 불을 지킨다',
};
const has = (b: Beacon, t: FireTrial) => !!b.def.trials?.includes(t);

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

/** 가운데만 맑고 둘레가 하얗게 흐린 그림 */
function whiteout(scene: Phaser.Scene): string {
  const key = 'whiteout';
  if (scene.textures.exists(key)) return key;
  const S = 128;
  const t = scene.textures.createCanvas(key, S, S)!;
  const grad = t.context.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  // 여덟 배로 키워 쓴다: 가운데 70 까지 맑고 150 부터 뿌옇다
  for (const [r, a] of [[0, 0], [70, 0], [110, 0.5], [150, 0.86], [512, 0.94]]) grad.addColorStop(r / 512, `rgba(214,226,242,${a})`);
  t.context.fillStyle = grad;
  t.context.fillRect(0, 0, S, S);
  t.refresh();
  t.setFilter(Phaser.Textures.FilterMode.LINEAR);
  return key;
}

export class WinterField {
  private readonly beacons: Beacon[];
  private readonly veil: Phaser.GameObjects.Image;
  private readonly bar: Phaser.GameObjects.Graphics;
  /** 눈보라의 세기 0~1 (하늘이 읽는다) */
  storm: number;
  /** 지금 지키는 불 */
  private vigil: Vigil | null = null;

  private readonly id: FrozenMap;
  /** 살얼음을 밟고 있은 시간 · 다시 깨질 수 있는 때 */
  private thinMs = 0;
  private thinRest = 0;
  private readonly cracks: Phaser.GameObjects.Graphics;

  constructor(private readonly world: WorldScene) {
    this.id = world.map.id as FrozenMap;
    const lit = this.kept;
    this.beacons = world.map.open!.fires!.map((def) => {
      const x = def.x * TILE + TILE / 2;
      const by = (def.y + 1) * TILE;
      world.add.image(x, by + 2, hearth(world)).setOrigin(0.5, 1).setScale(0.5).setDepth(by - 1);
      const flame = tidy(world.add.image(x, by - 2, 'lpc-town', 'fire0')).setOrigin(0.5, 1).setScale(0.62).setDepth(by);
      const glow = settings.lowFx ? null : world.add.image(x, by - 10, 'glow').setTint(0xffa050).setBlendMode(Phaser.BlendModes.ADD).setDepth(by + 1).setScale(2.2);
      const name = world.add.text(x, by - 30, '', { fontFamily: 'system-ui, sans-serif', fontSize: '6px', color: '#ffe9b0', stroke: '#000000', strokeThickness: 2 }).setOrigin(0.5, 1).setResolution(6).setDepth(9000);
      world.npcs.push({ id: 'beacon', sprite: world.add.sprite(x, by + 4, 'px').setVisible(false) });
      const b: Beacon = { def, x, y: by - 4, lit: lit.includes(def.id), flame, glow, name };
      this.show(b);
      return b;
    });
    const p = world.player;
    this.storm = FROZEN[this.id].stormy(p.x / TILE, p.y / TILE) ? 1 : 0;
    this.veil = world.add.image(p.x, p.y, whiteout(world)).setScale(8).setDepth(8870).setAlpha(0);
    this.bar = world.add.graphics().setDepth(9002);
    this.cracks = world.add.graphics().setDepth(1.3);
    ui.hooks.beacon = () => this.talk();
  }

  /** 살린 불의 목록 (저장의 것 그대로) */
  private get kept() {
    return litFires(run.save.winter, this.id);
  }

  private show(b: Beacon, heat = b.lit ? 1 : 0) {
    b.flame.setVisible(heat > 0).setScale(0.62 * (0.45 + 0.55 * heat));
    b.glow?.setVisible(heat > 0);
    b.name.setText(b.lit ? b.def.name : `꺼진 ${b.def.name}`).setColor(b.lit ? '#ffe9b0' : '#c8d8ee');
  }

  /** 살아난 불 둘레에는 몬스터가 나오지 않는다. 지키는 동안에는 그 둘레에도 */
  calm(x: number, y: number): boolean {
    if (this.vigil && dist(x, y, this.vigil.b.x, this.vigil.b.y) < VIGIL.lose) return true;
    return FROZEN[this.id].melted(Math.floor(x / TILE), Math.floor(y / TILE), this.kept);
  }

  private nearest(): Beacon {
    const p = this.world.player;
    return this.beacons.reduce((a, b) => (dist(p.x, p.y, b.x, b.y) < dist(p.x, p.y, a.x, a.y) ? b : a));
  }

  private talk() {
    const b = this.nearest();
    if (b.lit) return talkCampfire();
    if (this.vigil) return;
    ui.dialog({
      title: `꺼진 ${b.def.name}`,
      text: `옛 기사단이 지키던 화톳불. 재 밑에 불씨가 아직 남아 있다.\n\n지피면 빛을 보고 몬스터가 몰려온다. 불 곁을 ${VIGIL.ms / 1000}초 지키면 둘레의 눈과 얼음이 녹는다.${(b.def.trials ?? []).map((t) => TRIAL_TEXT[t]).join('')}`,
      choices: [
        { label: '불씨를 지핀다', primary: true, action: () => this.start(b) },
        { label: '그만두기', action: () => {} },
      ],
    });
  }

  private start(b: Beacon) {
    if (this.vigil || this.world.player.dead) return;
    this.vigil = { b, heat: 0, wave: 0, foes: new Set(), warnedAt: 0, ms: 0, cap: has(b, 'logs') ? LOGS.start : 1, piles: [], load: null, wind: 'calm', brute: null, nextCrack: CRACK.firstMs };
    if (has(b, 'logs')) this.scatter();
    sfx('roar');
    ui.banner(
      '🔥 불씨를 지켜라!',
      b.def.trials ? b.def.trials.map((t) => TRIAL_HINT[t]).join(' · ') : '불 곁에서 싸우면 불길이 오른다. 몬스터가 불에 닿으면 멈춘다',
      '#ffb070',
    );
  }

  /** 장작 더미를 불 둘레에 흩어 놓는다 */
  private scatter() {
    const { world } = this;
    const v = this.vigil!;
    for (let i = 0; i < LOGS.piles; i++) {
      const a = Math.PI * 2 * ((i + 0.5) / LOGS.piles) + (Math.random() - 0.5) * 0.5;
      const spot = world.freeSpotNear(v.b.x + Math.cos(a) * LOGS.far, v.b.y + Math.sin(a) * LOGS.far, 0, 40);
      if (!spot) continue;
      const img = tidy(world.add.image(spot.x, spot.y, 'lpc-town', 'logs')).setOrigin(0.5, 0.8).setScale(0.4).setDepth(spot.y);
      const mark = world.add.text(spot.x, spot.y - 14, '장작', { fontFamily: 'system-ui, sans-serif', fontSize: '6px', color: '#ffd9a0', stroke: '#000000', strokeThickness: 2 }).setOrigin(0.5, 1).setResolution(6).setDepth(9000);
      world.tweens.add({ targets: mark, y: mark.y - 3, yoyo: true, repeat: -1, duration: 500 });
      v.piles.push({ x: spot.x, y: spot.y, parts: [img, mark] });
    }
  }

  /** 줍고, 나르고, 넣는다 */
  private haul() {
    const { world } = this;
    const v = this.vigil!;
    const p = world.player;
    if (v.load) {
      v.load.setPosition(p.x, p.y - 26).setDepth(p.y + 2);
      if (dist(p.x, p.y, v.b.x, v.b.y) > LOGS.give) return;
      v.load.destroy();
      v.load = null;
      v.cap = Math.min(1, v.cap + LOGS.each);
      sfx('success');
      world.floatAt(v.b.x, v.b.y - 24, v.cap >= 1 ? '장작 충분!' : '장작 보충!', '#ffb070', 14);
      return;
    }
    if (v.cap >= 1) {
      for (const o of v.piles.splice(0)) for (const g of o.parts) g.destroy();
      return;
    }
    const i = v.piles.findIndex((o) => dist(p.x, p.y, o.x, o.y) < LOGS.take);
    if (i < 0) return;
    for (const g of v.piles.splice(i, 1)[0].parts) g.destroy();
    v.load = tidy(world.add.image(p.x, p.y - 26, 'lpc-town', 'logs')).setScale(0.3);
    sfx('dodge');
    world.floatAt(p.x, p.y - 30, '장작을 멨다. 화톳불로!', '#ffd9a0', 13);
  }

  /** 돌풍: 예고 → 몰아침 */
  private blow() {
    const { world } = this;
    const v = this.vigil!;
    const now = gustAt(v.ms);
    if (now !== v.wind) {
      v.wind = now;
      if (now === 'warn') world.floatAt(v.b.x, v.b.y - 52, '돌풍! 불 곁으로', '#cfe8ff', 15);
      if (now === 'blow') sfx('roar');
    }
    if (now !== 'blow' || settings.lowFx || Math.random() > 0.5) return;
    const c = world.cameras.main.worldView;
    const y = c.y + Math.random() * c.height;
    const line = world.add.rectangle(c.x - 30, y, 40 + Math.random() * 50, 1, 0xffffff, 0.7).setDepth(8880);
    world.tweens.add({ targets: line, x: c.right + 60, y: y + 24, duration: 380, onComplete: () => line.destroy() });
  }

  private stop() {
    const v = this.vigil!;
    this.vigil = null;
    this.show(v.b);
    this.bar.clear();
    v.load?.destroy();
    for (const o of v.piles) for (const g of o.parts) g.destroy();
    // 남은 무리는 여느 몬스터처럼 흩어진다
    for (const e of v.foes) if (e.alive) e.horde = false;
    if (v.brute) v.brute.lure = null;
  }

  private wave(n: number) {
    const { world } = this;
    const v = this.vigil!;
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * (i + Math.random() * 0.6)) / n;
      const spot = world.freeSpotNear(v.b.x + Math.cos(a) * 100, v.b.y + Math.sin(a) * 100, 0, 30);
      if (!spot) continue;
      world.time.delayedCall(i * 120, () => {
        if (this.vigil !== v || world.leaving || world.player.dead) return;
        const puff = world.add.ellipse(spot.x, spot.y, 5, 3, 0xe4f0ff, 0.8).setDepth(1.5);
        world.tweens.add({ targets: puff, width: 26, height: 12, alpha: 0, duration: 500, onComplete: () => puff.destroy() });
        const [kind, variant] = FIRE_FOES[this.id][i % 3];
        const e = makeEnemy(world, kind, spot.x, spot.y, false, VIGIL.foe, variant);
        e.horde = true;
        e.notice();
        v.foes.add(e);
      });
    }
  }

  /** 불빛을 싫어하는 큰 곰: 플레이어가 아니라 불을 덮치러 온다 (맞으면 플레이어에게 돌아선다) */
  private bringBrute() {
    const { world } = this;
    const v = this.vigil!;
    const a = Math.random() * Math.PI * 2;
    const spot = world.freeSpotNear(v.b.x + Math.cos(a) * 130, v.b.y + Math.sin(a) * 130, 0, 50);
    if (!spot) return;
    const e = makeEnemy(world, 'bear', spot.x, spot.y, false, { hp: BRUTE.hp, atk: BRUTE.atk }) as Bear;
    e.size = 1.35;
    e.setScale(1.35);
    e.setTitle('불을 덮치는 곰', '#ffd0a0');
    e.horde = true;
    e.notice();
    v.foes.add(e);
    v.brute = e;
    sfx('roar');
    world.cameras.main.shake(300, 0.006);
    ui.toast('큰 곰이 불을 덮치러 온다. 불에 닿기 전에 막기', 'danger');
  }

  /** 발밑의 얼음이 갈라져 솟는다 */
  private crack() {
    const { world } = this;
    const v = this.vigil!;
    v.nextCrack = v.ms + CRACK.everyMs;
    const p = world.player;
    for (let i = 0; i <= CRACK.extra; i++) {
      const [a, r] = [Math.random() * Math.PI * 2, i ? 34 + Math.random() * 34 : 0];
      iceSpike(world, p.x + Math.cos(a) * r, p.y + Math.sin(a) * r, {
        radius: CRACK.radius,
        delayMs: CRACK.delayMs,
        still: () => this.vigil === v && !world.leaving,
        onRise: (x, y) => {
          if (dist(x, y, p.x, p.y) <= CRACK.radius + 3) p.hurtTrap(tierScale(world).atk * CRACK.atk, x, y);
        },
      });
    }
  }

  /** 살얼음: 오래 밟고 있으면 금이 가다가 깨진다. 물에 빠지지는 않고 다치며 튕겨 나온다 */
  private ice(time: number, dt: number) {
    const { world } = this;
    const p = world.player;
    const thin = time > this.thinRest && !p.dead && lakeIce(Math.floor(p.x / TILE), Math.floor(p.y / TILE)) === 2;
    const before = this.thinMs;
    const step = thinStep(before, dt, thin, p.pstate === 'dodge');
    this.thinMs = step.on;
    if (before < THIN.crackMs && step.on >= THIN.crackMs) {
      sfx('hit');
      world.floatAt(p.x, p.y - 28, '쩌적…', '#bfe8ff', 13);
    }
    const g = this.cracks.clear();
    if (step.on > 0) {
      const k = step.on / THIN.breakMs;
      const hot = step.on >= THIN.crackMs;
      g.lineStyle(1, hot ? 0xff8a70 : 0xffffff, 0.85);
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + 0.3;
        const [r1, r2] = [6 + 8 * k, 8 + 20 * k];
        g.beginPath().moveTo(p.x, p.y + 2).lineTo(p.x + Math.cos(a) * r1, p.y + 2 + Math.sin(a) * r1 * 0.7).lineTo(p.x + Math.cos(a + 0.35) * r2, p.y + 2 + Math.sin(a + 0.35) * r2 * 0.7).strokePath();
      }
    }
    if (!step.broke) return;
    this.thinRest = time + THIN.restMs;
    sfx('slam');
    world.cameras.main.shake(180, 0.007);
    const hole = world.add.ellipse(p.x, p.y + 3, 34, 20, 0x1f5078, 0.9).setStrokeStyle(2, 0xe6f8ff, 1).setDepth(1.35);
    world.tweens.add({ targets: hole, alpha: 0, duration: 900, delay: 1600, onComplete: () => hole.destroy() });
    p.hurtTrap(tierScale(world).atk * THIN.atk, p.x, p.y + 4);
    world.floatAt(p.x, p.y - 30, '살얼음이 깨졌다!', '#9fd8ff', 15);
  }

  private won() {
    const { world } = this;
    const { b } = this.vigil!;
    b.lit = true;
    this.stop();
    this.kept.push(b.def.id);
    FROZEN[this.id].light(world.map, this.kept);
    const p = world.player;
    world.open!.thaw(b.def.x, b.def.y);
    world.bigMoment(0xffb050);
    const ring = world.add.circle(b.x, b.y, 10).setStrokeStyle(4, 0xffc070, 0.9).setDepth(8860);
    world.tweens.add({ targets: ring, radius: 280, alpha: 0, duration: 1500, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
    const left = this.beacons.filter((o) => !o.lit).length;
    ui.banner(`🔥 ${b.def.name} 점화!`, left ? '눈보라가 걷히고 얼음벽이 녹았다. 드러난 길잡이 돌과 상자' : LAST_FIRE[this.id].banner, '#ffb070');
    // 보상
    const s = build();
    const drop = rollDrop(DROPS.chest, world.map.tier, Math.random, { itemChance: 2, luck: s.fortune * 1.5, pity: run.save.pity });
    trackPity(drop);
    drop.gold = Math.round(drop.gold * 2 * tierScale(world).gold * s.goldMult);
    spawnDrop(world, drop, p.x, p.y - 6, 8);
    const exp = Math.round(expToNext(Math.min(run.save.level, tierScale(world).level + 3)) * 0.12);
    world.floatAt(p.x, p.y - 26, `+${exp} EXP`, '#b9a6ff', 14);
    const before = run.save.level;
    if (gainExp(exp) > 0) world.levelUp(before);
    if (lastEmberGain > 0) world.emberPoint();
    persist();
    if (!left) this.finale();
  }

  /** 모두 살렸다. 싸움이 끝난 뒤에 */
  private finale() {
    const { world } = this;
    world.time.delayedCall(3500, () => {
      if (world.leaving || world.player.dead) return;
      if (ui.isOpen() || world.livingEnemies().some((e) => e.aggro)) return this.finale();
      resetControls();
      playLines(LAST_FIRE[this.id].title, this.id === 'lake' ? LAKE_END : PASS_END, () => ui.toast(LAST_FIRE[this.id].toast, 'warn'));
    });
  }

  update(time: number, delta: number) {
    const { world } = this;
    const p = world.player;
    const dt = Math.min(delta, 100);
    // 눈보라
    const to = FROZEN[this.id].stormy(p.x / TILE, p.y / TILE) ? 1 : 0;
    this.storm = to > this.storm ? Math.min(to, this.storm + (CLEAR * dt) / 1000) : Math.max(to, this.storm - (CLEAR * dt) / 1000);
    // 지키는 불이 커질수록 앞이 트인다
    this.veil.setPosition(p.x, p.y - 4).setAlpha(this.storm * (1 - 0.6 * (this.vigil?.heat ?? 0)) * (0.94 + 0.06 * Math.sin(time * 0.0013)));
    for (const b of this.beacons) {
      if (!b.flame.visible) continue;
      const n = Math.floor(time / 110) % 5;
      if (b.flame.getData('n') !== n) tidy(b.flame.setData('n', n).setTexture('lpc-town', `fire${n}`));
      b.glow?.setAlpha(0.42 + 0.1 * Math.sin(time * 0.006 + b.x));
    }
    if (this.id === 'lake' && !ui.isOpen()) this.ice(time, dt);
    const v = this.vigil;
    if (!v || ui.isOpen()) return;
    if (p.dead) return this.stop();
    for (const e of v.foes) if (!e.alive) v.foes.delete(e);
    const next = VIGIL.waves[v.wave];
    if (next && v.heat >= next[0]) {
      v.wave++;
      if (v.wave > 1) ui.toast(v.wave === VIGIL.waves.length ? '마지막 무리 접근!' : `${v.wave}번째 무리 접근!`, 'danger');
      this.wave(next[1]);
      if (has(v.b, 'brute') && v.wave === BRUTE.wave + 1) this.bringBrute();
    }
    const d = dist(p.x, p.y, v.b.x, v.b.y);
    const smother = world.livingEnemies().some((e) => dist(e.x, e.y, v.b.x, v.b.y) < VIGIL.smother + 6 * e.size);
    v.ms += dt;
    if (has(v.b, 'logs')) this.haul();
    if (has(v.b, 'gust')) this.blow();
    if (has(v.b, 'crack') && v.ms >= v.nextCrack) this.crack();
    // 아직 맞지 않은 곰은 불로 곧장 간다
    const bear = v.brute?.alive ? v.brute : null;
    const stamp = !!bear && dist(bear.x, bear.y, v.b.x, v.b.y) < VIGIL.smother + 10;
    if (bear) bear.lure = bear.hp > bear.maxHp * 0.7 && !stamp ? v.b : null;
    const step = vigilStep(v.heat, dt, d, smother, { cap: v.cap, gust: v.wind === 'blow', brute: stamp });
    if (step.lost) {
      this.stop();
      ui.toast('불씨가 꺼졌다. 화톳불로 돌아가면 다시 지필 수 있음', 'warn');
      return;
    }
    if (stamp && time > v.warnedAt + 5000) {
      v.warnedAt = time;
      ui.toast('곰이 불을 짓밟고 있다! 때려서 떼어 내기', 'danger');
    }
    if (step.heat === v.heat && d > VIGIL.near && time > v.warnedAt + 6000) {
      v.warnedAt = time;
      ui.toast('불에서 너무 멀다! 화톳불 곁으로', 'warn');
    }
    if (v.cap < 1 && v.heat >= v.cap && step.heat === v.heat && !v.load && time > v.warnedAt + 6000) {
      v.warnedAt = time;
      ui.toast('장작이 모자라 더 오르지 않는 불길. 둘레의 장작을 날라 오자', 'warn');
    }
    const stalled = step.heat <= v.heat;
    v.heat = step.heat;
    this.show(v.b, Math.max(0.15, v.heat));
    this.draw(v, stalled);
    if (v.heat >= 1) this.won();
  }

  /** 불 위의 눈금과 지켜야 할 둘레 */
  private draw({ b, heat, cap, wind }: Vigil, stalled: boolean) {
    const g = this.bar.clear();
    const [w, x, y] = [48, b.x - 24, b.y - 46];
    g.fillStyle(0x1a1218, 0.85).fillRect(x - 1, y - 1, w + 2, 6);
    g.fillStyle(0x4a3a40, 1).fillRect(x, y, w, 4);
    g.fillStyle(stalled ? 0x8ab4e0 : 0xffa040, 1).fillRect(x, y, w * heat, 4);
    if (cap < 1) g.fillStyle(0xffe0a0, 1).fillRect(x + w * cap, y - 2, 1, 8); // 장작이 닿는 데까지
    if (wind !== 'calm') g.lineStyle(wind === 'blow' ? 2 : 1, 0xffffff, 0.9).strokeCircle(b.x, b.y, GUST.shield);
    g.lineStyle(1, stalled ? 0x9cc4f0 : 0xffb060, 0.55).strokeCircle(b.x, b.y, VIGIL.near);
  }
}

/** 요새에 쌓인 눈: 땅 위에 흰 무늬를 얹는다 */
export function snowTown(world: WorldScene) {
  const key = 'town-snow';
  if (!world.textures.exists(key)) {
    const S = 256;
    const t = world.textures.createCanvas(key, S, S)!;
    const g = t.context;
    let s = 4242;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 90; i++) {
      const [x, y, w] = [rnd() * S, rnd() * S, 8 + rnd() * 30];
      g.fillStyle = i % 3 ? '#e6eef8' : '#f8fbff';
      for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) for (let j = -4; j <= 4; j++) {
        const half = Math.round((w * Math.sqrt(1 - (j / 5) ** 2)) / 2) * 2;
        g.fillRect(Math.round((x + dx) / 2) * 2 - half, Math.round((y + dy) / 2) * 2 + j * 2, half * 2, 2);
      }
    }
    t.refresh();
  }
  world.add.tileSprite(0, 0, world.map.rows[0].length * TILE, world.map.rows.length * TILE, key).setOrigin(0, 0).setTileScale(0.5).setDepth(0.4).setAlpha(0.62);
}
