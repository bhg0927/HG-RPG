/**
 * 전투 판정: 플레이어 공격이 적에게 닿는 순간부터 피해 · 고유 효과 · 지속 피해 · 타격 멈춤까지.
 */
import { isGiant } from '../../data/giants';
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { AXE, FEEL, SWORD_CAP_CRIT } from '../../config';
import { ultHitDamage } from '../../data/ult';
import { BLESS_FX } from '../../data/blessings';
import { KINDLE } from '../../data/sets';
import { POWER_FX } from '../../data/powers';
import { LEGEND_FX, RESO_FX } from '../../data/runeBonds';
import { spreadField } from '../../entities/player/mainOrbs';
import type { Enemy } from '../../entities/Enemy';
import { infuseHit } from '../../entities/player/buffs';
import type { BlastSpec, StrikeSpec, UltHit } from '../../entities/player/types';
import type { WeaponType } from '../../data/items';
import { fxKey } from '../../fx/art';
import { fxOf } from '../../fx/fx';
import { vibrate } from '../../input/controls';
import type { WorldScene } from '../WorldScene';
import { bless, build, currentMainFx, currentMasteryLevel, gapHere, perks, run, skillFx, stats, weaponType } from '../../state/game';
import { farBonus, SNIPE } from '../../systems/mainRunes';
import { masteryTechFx } from '../../systems/techs';
import { computeDamage, inSector } from '../../systems/combat';
import { BURST, burstMult, deepen, heavyBurst, MAX_DEPTH, STATES, WAVE15, type StateId } from '../../systems/states';

/** 무기마다 다른 타격 불꽃 색 */
const HIT_PAL = { sword: 'steel', axe: 'earth', staff: 'arcane' } as const;

export class WorldCombat {
  /** 지속 피해 (불씨·맹독) */
  dots: { e: Enemy; kind: 'fire' | 'poison' | 'bleed'; until: number; next: number; perTick: number; stacks?: number; /** 독무로 옮겨 온 독 (또 옮지는 않는다) */ passed?: boolean; /** 끝날 때 옮아 갈 독 (궁극기 맹독 룬, 한 번만) */ pass?: { perTick: number; ms: number; range: number } }[] = [];
  /** 불꽃 발자국 */
  fires: { x: number; y: number; until: number; next: number; img: Phaser.GameObjects.Image }[] = [];
  /** 감전된 적 */
  readonly shocked = new WeakMap<Enemy, { pct: number; until: number }>();
  /** 상태 깊이 */
  private readonly depths = new WeakMap<Enemy, { n: number; next: number }>();
  /** 이번 궁극기가 이미 닿은 적 (한 번에 한 번만 터뜨린다) */
  private castSeen = new Set<Enemy>();
  private castBursts = 0;
  private lastBurstAt = 0;
  /** 묵직한 한 방으로 터진 적: 이때부터 다시 터질 수 있다 */
  private readonly burstAgain = new WeakMap<Enemy, number>();
  private wave15At = 0;
  /** 가까이에 상태가 가득 쌓인 적이 있다 (버프 버튼이 빛난다) */
  primed = false;
  private marksAt = 0;
  leechAcc = 0;
  /** 급소 찾기: 적마다 맞힌 횟수 */
  private readonly weakHits = new WeakMap<Enemy, number>();
  private nextHitStopAt = 0;
  private kindleAt = 0;
  private mainChainAt = 0;
  /** 방금 공격에 치명타가 있었나 (타격감용) */
  private critHit = false;
  hitStopUntil = 0;

  constructor(private readonly w: WorldScene) {}

  /** 마법탄 폭발 · 서리 장판 · 충격파 */
  playerBlast(x: number, y: number, radius: number, spec: BlastSpec, only?: Enemy): number {
    let hits = 0;
    const targets = only ? [only] : this.w.livingEnemies();
    for (const e of targets) {
      if (!e.alive || e.untargetable) continue;
      if (spec.skip?.has(e)) continue;
      if (!only) {
        const d = Phaser.Math.Distance.Between(x, y, e.x, e.y) - e.radius;
        if (d > radius) {
          if (spec.rim && d <= radius * LEGEND_FX.focus.rim) this.rimHit(e, spec.mult, x, y);
          continue;
        }
      }
      spec.skip?.add(e);
      this.hitEnemy(e, spec.mult, { ...spec, fromX: x, fromY: y });
      hits++;
    }
    if (hits > 0) {
      if (spec.heavy) this.hitStop(FEEL.hitStopMs);
      vibrate(FEEL.vibrateHitMs);
    }
    return hits;
  }

  /** 전설 집중: 줄어든 범위의 바깥 테두리 */
  private rimHit(e: Enemy, mult: number, fromX: number, fromY: number) {
    this.hitEnemy(e, mult * LEGEND_FX.focus.mult, { heavy: false, knock: 0.2, proc: false, fromX, fromY });
  }

  playerStrike(spec: StrikeSpec): number {
    this.critHit = false;
    const p = this.w.player;
    let hits = 0;
    for (const obj of [...this.w.enemies.getChildren()]) {
      const e = obj as Enemy;
      if (!e.alive || e.untargetable) continue;
      if (!inSector(p, spec.angle, e, spec.reach, spec.halfAngle, e.radius)) {
        if (spec.rim && inSector(p, spec.angle, e, spec.reach * LEGEND_FX.focus.rim, spec.halfAngle, e.radius)) this.rimHit(e, spec.mult, p.x, p.y);
        continue;
      }
      this.hitEnemy(e, spec.mult, { ...spec, fromX: p.x, fromY: p.y });
      hits++;
    }
    if (hits > 0) {
      this.hitStop(spec.heavy ? FEEL.heavyHitStopMs : this.critHit ? FEEL.critHitStopMs : FEEL.hitStopMs);
      vibrate(FEEL.vibrateHitMs);
      if (spec.heavy) this.w.cameras.main.shake(FEEL.shakeHeavy.ms, FEEL.shakeHeavy.intensity);
      else if (this.critHit) this.w.cameras.main.shake(FEEL.shakeCrit.ms, FEEL.shakeCrit.intensity);
    }
    return hits;
  }

  /** 궁극기가 닿는 적: 화면에 보이고, 닫힌 철창 너머가 아닌 */
  ultTargets(): Enemy[] {
    // 화면이 흔들려도 가장자리 적을 놓치지 않게 조금 넉넉히
    const v = Phaser.Geom.Rectangle.Inflate(Phaser.Geom.Rectangle.Clone(this.w.cameras.main.worldView), 14, 14);
    return this.w.livingEnemies().filter((e) => !e.untargetable && Phaser.Geom.Rectangle.Contains(v, e.x, e.y) && !this.w.gateBetween(this.w.player.y, e.y));
  }

  /** 궁극기를 모으는 동안 보통 몬스터는 굳는다 (보스는 그대로) */
  ultStagger(ms: number) {
    for (const e of this.ultTargets()) e.stun(ms);
  }

  playerUlt(list: Enemy[], mult: number, o: UltHit): number {
    const p = this.w.player;
    for (const e of list) if (e.alive) this.hitEnemy(e, mult, { heavy: true, knock: o.knock ?? (o.last ? 1.4 : 0.1), stunMs: o.stunMs, proc: false, ult: o.cap, fromX: p.x, fromY: p.y, onHit: o.onHit });
    if (list.length) {
      this.hitStop(o.last ? FEEL.heavyHitStopMs : FEEL.hitStopMs);
      vibrate(o.last ? FEEL.vibrateHurtMs : FEEL.vibrateHitMs);
    }
    return list.length;
  }

  /** 플레이어가 적 하나를 때림: 모든 피해 보정이 여기서 합쳐진다 */
  hitEnemy(
    e: Enemy,
    mult: number,
    o: { heavy: boolean; knock?: number; stunMs?: number; proc?: boolean; finisher?: boolean; forceCrit?: boolean; /** 궁극기 한 타 = 보스 상한 (최대 체력 비율) */ ult?: number; /** 상태가 터진 피해 */ burst?: boolean; main?: boolean; /** 저격의 룬 */ far?: number; defCut?: number; push?: boolean; fromX: number; fromY: number; onHit?: (e: Enemy, dmg: number) => void },
  ): number {
    const st = stats();
    const b = build();
    const pk = perks();
    const w = weaponType();
    let m = mult * (e.exposed ? e.exposeMult : 1) * b.dmgMult * gapHere().dealt * this.w.player.dmgBuff();
    const gap = o.far ? Phaser.Math.Distance.Between(this.w.player.x, this.w.player.y, e.x, e.y) : 0;
    if (o.far) m *= 1 + farBonus(o.far, gap);
    const sh = this.shocked.get(e);
    if (sh && this.w.time.now < sh.until) m *= 1 + sh.pct;
    if (b.powers.has('execute') && e.hp < e.maxHp * POWER_FX.execute.below) m *= POWER_FX.execute.mult;
    if (b.powers.has('laststand') && run.hp < st.maxHp * POWER_FX.laststand.below) m *= POWER_FX.laststand.dmg;
    if (pk.cap && w === 'axe' && e.stunned && !o.ult) m *= AXE.stunnedMult;
    if (e.stunned && this.w.mercCombo('hammer')) m *= 1.2;
    if (b.powers.has('giantslayer') && (e.champion || e.elite || isGiant(e.kind))) m *= POWER_FX.giantslayer.mult;
    if (b.powers.has('flawless') && run.hp >= st.maxHp * POWER_FX.flawless.above) m *= POWER_FX.flawless.mult;
    if (b.powers.has('venomtouch') && this.statesOf(e).length) m *= POWER_FX.venomtouch.mult;
    if (b.powers.has('coldsnap') && e.chilled) m *= POWER_FX.coldsnap.mult;
    if (b.powers.has('openguard') && (e.stunned || e.exposed)) m *= POWER_FX.openguard.mult;
    if (b.powers.has('firstsnow') && e.hp >= e.maxHp * POWER_FX.firstsnow.above) m *= POWER_FX.firstsnow.mult;
    if (b.powers.has('longnight') && (e === this.w.boss || isGiant(e.kind)) && e.fightFrom) m *= 1 + POWER_FX.longnight.per * Math.min(POWER_FX.longnight.max, Math.floor((this.w.time.now - e.fightFrom) / POWER_FX.longnight.everyMs));
    m *= this.w.player.giantBuff();
    // 장비의 피해 옵션은 서로 더한 뒤 한 번만 곱한다 (궁극기 · 상태 피해는 각자의 위력에 이미 더해져 있다)
    m *= 1 + ((o.proc !== false && !o.ult ? st.opt.mainDmg : 0) + (e === this.w.boss || isGiant(e.kind) ? st.opt.bossDmg : 0) + this.w.player.rollDmg()) / 100;
    const bl = bless().has;
    if (bl.size) {
      // 조건이 붙은 축복은 서로 더한 뒤 한 번만 곱한다 (여러 개 모아도 폭주하지 않게)
      let add = this.w.player.heatDmg();
      if (bl.has('opening') && e.hp > e.maxHp * BLESS_FX.opening.above) add += BLESS_FX.opening.dmg;
      if (bl.has('crusher') && o.finisher) add += BLESS_FX.crusher.dmg;
      if (bl.has('overload')) add += o.ult || o.burst ? BLESS_FX.overload.tech : BLESS_FX.overload.basic;
      m *= 1 + add;
    }
    const states = this.statesOf(e);
    const frozen = e.stunned;
    const now = this.w.time.now;
    const ripe = states.length > 0 && this.depthOf(e) >= MAX_DEPTH;
    // 가득 찬 적: 묵직한 한 방은 적마다 4초에 한 번, 궁극기는 언제나 터뜨린다
    const heavyPop = ripe && !!o.finisher && o.proc !== false && now >= (this.burstAgain.get(e) ?? 0);
    const full = heavyPop || (ripe && !!o.ult && !this.castSeen.has(e));
    const weak = b.powers.has('weakspot') && !o.ult && o.proc !== false && this.weakHit(e);
    if (weak) m *= POWER_FX.weakspot.mult;
    const crit = !!o.forceCrit || weak || Math.random() < st.crit + this.w.player.moonCrit() + (o.finisher ? skillFx().finisherCrit : 0) + (full ? skillFx().fullCrit : 0);
    if (crit && pk.cap && w === 'sword') m *= SWORD_CAP_CRIT / 1.5;
    const raw = computeDamage(st.atk, m, e.exposed ? 0 : e.stats.def * (1 - (o.defCut ?? 0)), crit, Math.random(), st.critDmg);
    const dmg = o.ult ? ultHitDamage(raw, e === this.w.boss, e.maxHp, o.ult) : raw;
    if (crit) this.critHit = true;
    e.knockMult = o.push && gap >= SNIPE.far ? LEGEND_FX.sniper.knock : (o.knock ?? 1);
    fxOf(this.w).hitPal = HIT_PAL[w];
    e.takeHit(dmg, crit, Math.atan2(e.y - o.fromY, e.x - o.fromX), o.heavy);
    fxOf(this.w).hitPal = 'steel';
    if (bl.has('frost') && e.alive) e.slow(BLESS_FX.frost.slow, BLESS_FX.frost.ms);
    if (o.stunMs && e.alive) e.stun(Math.round(o.stunMs * (1 + this.mastery().stunPct)));
    if (o.proc !== false) this.procs(e, dmg, crit, o.main);
    if (o.ult) this.detonate(e, states, frozen, 1, true);
    else if (o.proc !== false) {
      if (heavyPop) {
        this.burstAgain.set(e, now + BURST.againMs);
        this.detonate(e, states, frozen, heavyBurst(this.w.player.buffOn(), b.powers.has('detonator') ? POWER_FX.detonator.power : null), false);
      } else this.deepenHit(e, states.length > 0);
      if (o.finisher && pk.skill && now >= this.wave15At) {
        this.wave15At = now + WAVE15.everyMs;
        this.wave15(e, w);
      }
      const bleed = o.finisher ? skillFx().bleedPerSec : 0;
      if (bleed > 0 && e.alive) this.techDot(e, 'bleed', bleed, BURST.bleedMs);
    }
    if (o.proc !== false && !o.ult && this.w.player.buffOn('infuse')) infuseHit(this.w.player, e, now);
    o.onHit?.(e, dmg);
    return dmg;
  }

  /** 지금 묻어 있는 상태 */
  statesOf(e: Enemy): StateId[] {
    const now = this.w.time.now;
    const out: StateId[] = [];
    for (const d of this.dots) if (d.e === e && now <= d.until) out.push(d.kind === 'fire' ? 'burn' : d.kind);
    if (e.chilled) out.push('chill');
    if ((this.shocked.get(e)?.until ?? 0) > now) out.push('shock');
    return out;
  }

  private depthOf(e: Enemy): number {
    return Math.max(1, this.depths.get(e)?.n ?? 0);
  }

  private deepenHit(e: Enemy, stained: boolean) {
    const now = this.w.time.now;
    const d = this.depths.get(e);
    if (stained && d && now < d.next) return;
    this.depths.set(e, { n: deepen(d?.n ?? 0, stained), next: now + BURST.deepenMs });
  }

  private mastery() {
    return masteryTechFx(weaponType(), currentMasteryLevel());
  }

  /** 숙련 15: 검기 · 여진 · 서리 폭발 */
  private wave15(e: Enemy, w: WeaponType) {
    const p = this.w.player;
    const [x, y] = w === 'sword' ? [p.x, p.y - 3] : [e.x, e.y];
    const r = WAVE15.radius[w];
    this.w.time.delayedCall(w === 'sword' ? 90 : 260, () => {
      if (p.dead || !p.active) return;
      this.playerBlast(x, y, r, { mult: WAVE15.mult, heavy: false, knock: 0.5, proc: false, onHit: w === 'staff' ? (t) => t.alive && t.slow(WAVE15.slow, WAVE15.slowMs) : undefined });
      const f = fxOf(this.w);
      if (w === 'axe') f.groundHit(x, y, r, 'earth', { crack: 'earth', debris: 0x8a6a4a });
      else if (w === 'staff') f.play('ice', 'ice', x, y, { size: r * 2 });
      else
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI * 2 * i) / 8;
          const s = this.w.add.sprite(x, y, fxKey('slash', 'gold'), 1).setRotation(a).setScale(0.4).setDepth(p.y + 2);
          this.w.tweens.add({ targets: s, x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, alpha: 0, duration: 300, ease: 'Cubic.easeOut', onComplete: () => s.destroy() });
        }
    });
  }

  /** 궁극기를 새로 썼다 */
  newCast() {
    this.castSeen = new Set();
    this.castBursts = 0;
  }

  /** 묻어 있던 상태가 모두 터진다. 궁극기는 적마다 처음 닿을 때 한 번 (스스로 묻힌 상태는 그 궁극기로 터지지 않는다) */
  private detonate(e: Enemy, states: readonly StateId[], frozen: boolean, power: number, ult: boolean) {
    if (ult && this.castSeen.has(e)) return;
    if (ult) this.castSeen.add(e);
    if (!states.length) return;
    const now = this.w.time.now;
    if (!ult && now - this.lastBurstAt > 400) this.castBursts = 0;
    this.lastBurstAt = now;
    const fx = skillFx();
    const depth = this.depthOf(e);
    const poison = this.dots.find((d) => d.e === e && d.kind === 'poison');
    this.dots = this.dots.filter((d) => d.e !== e);
    if (poison) this.passOn(poison);
    this.shocked.delete(e);
    this.depths.delete(e);
    e.thaw();
    const nth = ++this.castBursts;
    const p = this.w.player;
    const heal = (nth <= BURST.healTargets ? fx.burstHeal + (states.includes('bleed') ? BURST.bleedHeal * (now < p.runeGuardUntil && currentMainFx().reso === 'leech' ? RESO_FX.leech.heal : 1) : 0) : 0) * power * stats().maxHp;
    if (heal > 0 && !p.dead) {
      const before = p.hp;
      p.hp = Math.min(stats().maxHp, p.hp + heal);
      if (p.hp > before) this.w.onPlayerHealed(p.hp - before);
    }
    const react = fx.chainReact && depth >= MAX_DEPTH;
    if (react && nth <= BURST.cutTargets) p.cutUlt(BURST.cutMs);
    const { x, y } = e;
    const near = this.w.enemiesNear(x, y, BURST.range).filter((n) => n !== e && !n.untargetable);
    // 때린 순간 다음에 터져야 눈에 보인다
    this.w.time.delayedCall(90, () => {
      if (p.dead || !p.active) return;
      const f = fxOf(this.w);
      if (nth === 1) {
        const top = states.reduce((a, s) => (BURST.self[s] > BURST.self[a] ? s : a));
        this.w.floatText(x, y - 42, states.length > 1 ? `연쇄 ${STATES[top].burst}` : STATES[top].burst, `#${STATES[top].color.toString(16).padStart(6, '0')}`, depth >= MAX_DEPTH ? 17 : 12);
      }
      const link = 1 + build().techPct + this.mastery().linkPct + stats().opt.stateDmg / 100;
      const hurt = (t: Enemy, m: number) => {
        if (t.active && t.alive && !t.untargetable) this.hitEnemy(t, m * link, { heavy: false, knock: 0.3, proc: false, burst: true, fromX: x, fromY: y });
      };
      hurt(e, states.reduce((sum, s) => sum + burstMult(s, depth, fx, frozen), 0) * power);
      const k = burstMult('burn', depth, fx) / BURST.self.burn * power;
      for (const s of states) {
        if (nth <= 4) f.play(s === 'chill' ? 'ice' : 'impact', s === 'chill' ? 'ice' : 'steel', x, y - 4, { size: 40 + depth * 14, depth: y + 3, tint: s === 'chill' ? undefined : STATES[s].color });
        const three = near.slice(0, BURST.spread);
        if (s === 'burn') for (const n of near) hurt(n, BURST.burnSplash * k);
        if (s === 'shock')
          for (const n of three) {
            f.lightning(x, y - 4, n.x, n.y - 4);
            hurt(n, BURST.shockArc * k);
          }
        for (const n of three) {
          if (!n.active || !n.alive) continue;
          if (s === 'shock') this.shock(n, BURST.shockPct, BURST.shockMs);
          else if (s === 'poison' && poison) this.copyPoison(n, poison);
          else if (react && s === 'chill') n.slow(0.3, 2000);
          else if (react && s === 'burn') this.techDot(n, 'fire', 0.2, 3000);
          else if (react && s === 'bleed') this.techDot(n, 'bleed', 0.2, 3000);
        }
      }
    });
  }

  private copyPoison(e: Enemy, from: { perTick: number; stacks?: number }) {
    this.addDot(e, 'poison', from.perTick, 3000);
    const d = this.dots.find((x) => x.e === e && x.kind === 'poison')!;
    d.stacks = Math.max(d.stacks ?? 0, from.stacks ?? 0);
  }

  /** 감전: 받는 피해가 늘어난다 */
  shock(e: Enemy, pct: number, ms: number) {
    const now = this.w.time.now;
    const old = this.shocked.get(e);
    this.shocked.set(e, { pct: old && old.until > now ? Math.max(old.pct, pct) : pct, until: now + ms });
  }

  /** 머리 위 표시와 버프 버튼 빛 */
  updateMarks(time: number) {
    if (time < this.marksAt) return;
    this.marksAt = time + 90;
    this.primed = false;
    const p = this.w.player;
    for (const e of this.w.livingEnemies()) {
      const st = this.statesOf(e);
      if (!st.length) this.depths.delete(e);
      e.marks = st.map((s) => STATES[s].color);
      e.markDepth = st.length ? this.depthOf(e) : 0;
      if (e.markDepth >= MAX_DEPTH && Phaser.Math.Distance.Between(p.x, p.y, e.x, e.y) < 90) this.primed = true;
    }
  }

  /** 급소 찾기: 같은 적을 몇 번째 때렸나 세고, 다섯 번째면 true */
  private weakHit(e: Enemy): boolean {
    const n = (this.weakHits.get(e) ?? 0) + 1;
    this.weakHits.set(e, n);
    return n % POWER_FX.weakspot.every === 0;
  }

  /** 맞힐 때 붙는 고유 효과: 흡혈 · 불씨 · 맹독 · 연쇄 번개 */
  procs(e: Enemy, dmg: number, crit: boolean, main = false) {
    const b = build();
    const leech = (b.powers.has('leech') ? POWER_FX.leech.ratio : 0) + (bless().has.has('blood') ? BLESS_FX.blood.leech : 0);
    if (b.powers.size === 0 && !b.poison && !leech) return;
    const st = stats();
    if (leech && !this.w.player.dead) {
      this.leechAcc += dmg * leech;
      if (this.leechAcc >= 1) {
        const h = Math.floor(this.leechAcc);
        this.leechAcc -= h;
        this.w.player.hp += h;
      }
    }
    if (e.alive && b.powers.has('ignite')) this.addDot(e, 'fire', st.atk * POWER_FX.ignite.perSec * 0.5, POWER_FX.ignite.ms);
    if (e.alive && b.poison) this.addDot(e, 'poison', st.atk * 0.3 * 0.5, 3000);
    if (crit && b.kindle && this.w.time.now >= this.kindleAt) {
      this.kindleAt = this.w.time.now + KINDLE.cdMs;
      const { x, y } = e;
      this.w.playerBlast(x, y, KINDLE.radius, { mult: KINDLE.mult, heavy: false, knock: 0.3, proc: false });
      fxOf(this.w).explode(x, y, KINDLE.radius, 'fire', 0xffa040);
    }
    if (crit && b.powers.has('chain')) {
      // 빠르게 여러 번 맞히는 주력 기술에서 번개가 쏟아지지 않게
      const now = this.w.time.now;
      if (main && now < this.mainChainAt) return;
      if (main) this.mainChainAt = now + 300;
      this.chainLightning(e);
    }
  }

  /** 기술의 지속 피해 (화상 · 출혈): 초당 공격력 × perSec (0.5초마다 한 번) */
  techDot(e: Enemy, kind: 'fire' | 'bleed' | 'poison', perSec: number, ms: number) {
    this.addDot(e, kind, stats().atk * perSec * 0.5 * gapHere().dealt, ms);
  }

  passPoison(e: Enemy, perSec: number, ms: number, range: number) {
    this.techDot(e, 'poison', perSec, ms);
    const d = this.dots.find((x) => x.e === e && x.kind === 'poison')!;
    d.pass = { perTick: stats().atk * perSec * 0.5 * gapHere().dealt, ms, range };
  }

  /** 끝난 독이 가까운 적 하나에게 옮아 간다 */
  private passOn(d: { e: Enemy; pass?: { perTick: number; ms: number; range: number } }) {
    const p = d.pass;
    if (!p) return;
    d.pass = undefined;
    const next = this.w.enemiesNear(d.e.x, d.e.y, p.range).find((n) => n !== d.e && !n.untargetable && !this.dots.some((x) => x.e === n && x.kind === 'poison'));
    if (!next) return;
    this.addDot(next, 'poison', p.perTick, p.ms);
    this.wisp(d.e, next, 0x8ee05a);
  }

  /** 쌓이는 독 (맹독의 룬) */
  stackPoison(e: Enemy, perSec: number, max: number, ms: number): number {
    const per = stats().atk * perSec * 0.5 * gapHere().dealt;
    this.addDot(e, 'poison', per, ms);
    const d = this.dots.find((x) => x.e === e && x.kind === 'poison')!;
    d.stacks = Math.min(max, (d.stacks ?? 0) + 1);
    d.perTick = Math.max(d.perTick, per * d.stacks);
    d.passed = false;
    return d.stacks;
  }

  /** 잿불 심지: 묻은 상태를 세 칸까지 */
  ripen(e: Enemy) {
    if (e.alive && this.statesOf(e).length) this.depths.set(e, { n: MAX_DEPTH, next: this.w.time.now + BURST.deepenMs });
  }

  /** 적이 죽을 때 도는 룬: 들불 · 독무 · 전설 불길 · 전설 핏빛 */
  runeKill(e: Enemy) {
    const rx = currentMainFx();
    const p = this.w.player;
    const now = this.w.time.now;
    const dot = (kind: 'fire' | 'poison' | 'bleed') => this.dots.find((d) => d.e === e && d.kind === kind && now <= d.until);
    const near = (range: number, kind: 'fire' | 'poison') => this.w.enemiesNear(e.x, e.y, range).filter((n) => n !== e && !n.untargetable).find((n) => !this.dots.some((d) => d.e === n && d.kind === kind));
    if (rx.reso === 'wildfire') spreadField(p, e.x, e.y);
    const poison = rx.reso === 'miasma' ? dot('poison') : undefined;
    const next = poison && !poison.passed ? near(RESO_FX.miasma.range, 'poison') : undefined;
    if (poison && next) {
      this.copyPoison(next, poison);
      this.dots.find((d) => d.e === next && d.kind === 'poison')!.passed = true;
      this.wisp(e, next, 0x8ee05a);
    }
    const fire = rx.legend === 'ember' ? dot('fire') : undefined;
    const lit = fire ? near(LEGEND_FX.ember.range, 'fire') : undefined;
    if (fire && lit) {
      this.addDot(lit, 'fire', fire.perTick, 3000);
      this.wisp(e, lit, 0xff9a50);
    }
    if (rx.legend === 'bleed' && dot('bleed') && p.hp < stats().maxHp) {
      const before = p.hp;
      p.hp = Math.min(stats().maxHp, p.hp + stats().maxHp * LEGEND_FX.bleed.heal);
      this.w.onPlayerHealed(p.hp - before);
    }
  }

  /** 죽은 적에게서 옮아 가는 빛 */
  private wisp(from: { x: number; y: number }, to: Enemy, color: number) {
    const g = this.w.add.image(from.x, from.y - 5, 'glow').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setScale(0.35).setDepth(9100);
    this.w.tweens.add({ targets: g, x: to.x, y: to.y - 5, duration: 260, onComplete: () => g.destroy() });
  }

  addDot(e: Enemy, kind: 'fire' | 'poison' | 'bleed', perTick: number, ms: number) {
    const now = this.w.time.now;
    const d = this.dots.find((x) => x.e === e && x.kind === kind);
    if (d) {
      d.until = now + ms;
      d.perTick = Math.max(d.perTick, perTick);
    } else {
      this.dots.push({ e, kind, until: now + ms, next: now + 500, perTick });
    }
  }

  updateDots(time: number) {
    if (this.dots.length === 0) return;
    const mult = build().dmgMult * (1 + stats().opt.stateDmg / 100);
    for (let i = this.dots.length - 1; i >= 0; i--) {
      const d = this.dots[i];
      if (!d.e.alive || time > d.until) {
        this.dots.splice(i, 1);
        this.passOn(d);
        continue;
      }
      if (time < d.next) continue;
      d.next = time + 500;
      const amount = Math.max(1, Math.round(d.perTick * mult * (100 / (100 + d.e.stats.def))));
      const color = d.kind === 'fire' ? 0xff8a3a : d.kind === 'bleed' ? 0xe04848 : 0x8ee05a;
      const p = this.w.add.image(d.e.x + Phaser.Math.Between(-3, 3), d.e.y - 4, 'px').setTint(color).setDepth(d.e.y + 2);
      this.w.tweens.add({ targets: p, y: p.y - 8, alpha: 0, duration: 380, onComplete: () => p.destroy() });
      d.e.takeDot(amount, d.kind === 'fire' ? '#ff9a50' : d.kind === 'bleed' ? '#ff6a6a' : '#9eea6a');
    }
  }

  /** 연쇄 번개: 근처 다른 적에게 튄다 */
  chainLightning(from: Enemy) {
    const c = POWER_FX.chain;
    const others = this.w.livingEnemies()
      .filter((e) => e !== from && Phaser.Math.Distance.Between(e.x, e.y, from.x, from.y) <= c.range)
      .sort((a, b) => Phaser.Math.Distance.Between(a.x, a.y, from.x, from.y) - Phaser.Math.Distance.Between(b.x, b.y, from.x, from.y))
      .slice(0, c.count);
    let px = from.x;
    let py = from.y - 4;
    for (const e of others) {
      const tx = e.x;
      const ty = e.y - 4;
      fxOf(this.w).lightning(px, py, tx, ty);
      this.hitEnemy(e, c.mult, { heavy: false, knock: 0.3, proc: false, fromX: px, fromY: py });
      px = tx;
      py = ty;
    }
    if (others.length) sfx('bolt');
  }

  /** 플레이어에게서 적에게 번개 한 줄기 */
  boltTo(e: Enemy, mult: number) {
    const p = this.w.player;
    fxOf(this.w).lightning(p.x, p.y - 8, e.x, e.y - 4);
    this.hitEnemy(e, mult, { heavy: false, knock: 0.3, proc: false, fromX: p.x, fromY: p.y });
  }

  /** 불꽃 발자국: 구른 자리에 잠깐 남는 불 */
  spawnFire(x: number, y: number) {
    const f = POWER_FX.flametrail;
    const img = this.w.add.image(x, y, 'glow').setTint(0xff6a20).setBlendMode(Phaser.BlendModes.ADD).setScale(0.55).setAlpha(0.85).setDepth(1.8);
    this.fires.push({ x, y, until: this.w.time.now + f.lifeMs, next: this.w.time.now, img });
  }

  updateFires(time: number) {
    if (this.fires.length === 0) return;
    const f = POWER_FX.flametrail;
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const fire = this.fires[i];
      if (time > fire.until) {
        fire.img.destroy();
        this.fires.splice(i, 1);
        continue;
      }
      fire.img.setAlpha(0.3 + 0.55 * ((fire.until - time) / f.lifeMs));
      if (time < fire.next) continue;
      fire.next = time + f.tickMs;
      for (const e of this.w.livingEnemies()) {
        if (Phaser.Math.Distance.Between(e.x, e.y, fire.x, fire.y) > f.radius + e.radius) continue;
        const amount = Math.max(1, Math.round(stats().atk * f.mult * build().dmgMult * (100 / (100 + e.stats.def))));
        e.takeDot(amount, '#ff9a50');
      }
    }
  }

  hitStop(ms: number) {
    const now = this.w.time.now;
    if (now < this.nextHitStopAt) return;
    this.nextHitStopAt = now + ms / FEEL.hitStopShare;
    this.hitStopUntil = Math.max(this.hitStopUntil, now + ms);
    if (!this.w.physics.world.isPaused) this.w.physics.world.pause();
  }

  /** 잔불 폭발 (장신구 고유 효과 · 흑요 용 세트): 쓰러진 적이 터진다 */
  corpseBlast(x: number, y: number, big: boolean) {
    const c = POWER_FX.corpseblast;
    this.w.time.delayedCall(110, () => {
      if (this.w.player.dead || this.w.leaving) return;
      const r = c.radius * (big ? 1.3 : 1);
      sfx('explode');
      fxOf(this.w).explode(x, y - 2, r, 'fire', 0xff7a2a);
      this.playerBlast(x, y, r, { mult: c.mult * (big ? 1.4 : 1), heavy: false, knock: 1, proc: false });
    });
  }
}
