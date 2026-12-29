import { DUMMY_MS } from '../data/services';
import type { EnemyStats } from '../config';
import { DamageMeter } from '../systems/services';
import { Enemy, type EnemyHost } from './Enemy';

const STATS: EnemyStats = { name: '허수아비', hp: 1e9, atk: 0, def: 0, speed: 0, radius: 8, knockbackTaken: 0 } as EnemyStats;
const num = (n: number) => n.toLocaleString('ko-KR');

/**
 * 훈련장의 허수아비: 움직이지도 쓰러지지도 않고, 맞은 피해를 10초 동안 센다. 보상도 처치 기록도 없다.
 * (종류는 고블린으로 둔다. 상태 이상 등 전투 판정이 보통 몬스터처럼 돌게)
 */
export class Dummy extends Enemy {
  readonly kind = 'goblin' as const;
  private readonly meter = new DamageMeter(DUMMY_MS);
  private readonly at: { x: number; y: number };
  private shown = '';

  constructor(host: EnemyHost & Phaser.Scene, x: number, y: number, private readonly done: (perSec: number) => void) {
    super(host, x, y, 'px', STATS, host);
    this.at = { x, y };
    this.showHpBar = false;
    this.staggerable = false;
    this.shadowImg.setVisible(false);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setCircle(STATS.radius, 0.5 - STATS.radius, 0.5 - STATS.radius);
    this.setVisible(false); // 과녁 그림은 요새 소품이 그린다
    this.label('허수아비');
  }

  get headRoom() {
    return 26;
  }

  /** 밀리지 않게 고정한다 (무리에 넣으면 몸의 설정이 처음으로 돌아가므로 넣은 뒤에 부른다) */
  anchor() {
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setImmovable(true);
    body.moves = false;
  }

  private label(text: string) {
    if (text === this.shown) return;
    this.shown = text;
    this.setTitle(text, '#ffe9b0');
    this.title!.setAlign('center').setPosition(this.at.x, this.at.y - 24);
  }

  /** 싸움이 아니므로 알아채지 않는다 (쉬기를 막지 않게) */
  notice() {}
  stun() {}
  protected think() {}

  private count(amount: number) {
    if (this.meter.tick(this.scene.time.now)) this.finish();
    this.meter.add(this.scene.time.now, amount);
    this.hp = this.maxHp;
  }

  private finish() {
    const r = this.meter.last!;
    this.done(r.perSec);
  }

  takeHit(amount: number, crit: boolean, fromAngle: number, heavy: boolean) {
    super.takeHit(amount, crit, fromAngle, heavy);
    this.count(amount);
  }

  takeDot(amount: number, color: string) {
    super.takeDot(amount, color);
    this.count(amount);
  }

  tick(time: number) {
    this.setPosition(this.at.x, this.at.y);
    if (this.meter.tick(time)) this.finish();
    const { last } = this.meter;
    if (this.meter.running) this.label(`${Math.ceil(this.meter.left(time) / 1000)}초 · 합계 ${num(this.meter.total)}`);
    else this.label(last ? `허수아비\n10초 합계 ${num(last.total)}\n초당 ${num(last.perSec)}` : '허수아비');
  }
}
