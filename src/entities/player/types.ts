/**
 * 플레이어와 지도 장면이 주고받는 형식.
 */
import type { ComboId } from '../../data/mercs';
import type { StateId } from '../../systems/states';
import type { Enemy } from '../Enemy';

export interface StrikeSpec {
  reach: number;
  halfAngle: number;
  mult: number;
  angle: number;
  heavy: boolean;
  /** 밀쳐내기 배율 */
  knock?: number;
  /** 맞은 적 기절 시간 */
  stunMs?: number;
  /** 고유 효과(번개·불씨·흡혈)를 일으키는가 (기본 true) */
  proc?: boolean;
  /** 연속 공격의 막타 */
  finisher?: boolean;
  /** 기술로 맞힘 (룬 · 숙련 효과) */
  /** 주력 기술로 맞힘: 연쇄 번개는 0.3초마다 한 번만 */
  main?: boolean;
  /** 맞힌 직후 (적, 피해) */
  onHit?: (e: Enemy, dmg: number) => void;
  /** 반드시 치명타 */
  forceCrit?: boolean;
  /** 저격의 룬: 멀리 있는 적에게 더 주는 피해 (최대) */
  far?: number;
  /** 전설 집중 · 위력 · 저격: 테두리 피해 · 방어력 무시 · 멀리서 밀어냄 */
  rim?: boolean;
  defCut?: number;
  push?: boolean;
}

/** 범위 공격 (마법탄 폭발·서리 장판) */
export interface BlastSpec {
  mult: number;
  heavy: boolean;
  knock?: number;
  stunMs?: number;
  proc?: boolean;
  finisher?: boolean;
  forceCrit?: boolean;
  /** 이미 맞은 적 (구르기 공격처럼 한 번만 맞히기) */
  skip?: Set<Enemy>;
  /** 주력 기술로 맞힘: 연쇄 번개는 0.3초마다 한 번만 */
  main?: boolean;
  /** 저격의 룬: 멀리 있는 적에게 더 주는 피해 (최대) */
  far?: number;
  /** 전설 집중 · 위력 · 저격: 테두리 피해 · 방어력 무시 · 멀리서 밀어냄 */
  rim?: boolean;
  defCut?: number;
  push?: boolean;
  onHit?: (e: Enemy, dmg: number) => void;
}

export interface UltHit {
  last: boolean;
  cap: number;
  knock?: number;
  stunMs?: number;
  onHit?: (e: Enemy) => void;
}

/** 플레이어가 지도 장면(WorldScene)에 요청하는 것들 */
export interface ArenaApi {
  nearestEnemy(x: number, y: number, range: number): Enemy | null;
  playerStrike(spec: StrikeSpec): number;
  /** (x, y) 둘레 radius 안의 적에게 피해. only 가 있으면 그 적만 */
  playerBlast(x: number, y: number, radius: number, spec: BlastSpec, only?: Enemy): number;
  solidAt(x: number, y: number): boolean;
  /** 이동 속도 배율 (넓은 지도에서 싸우지 않을 때 1보다 크다) */
  roamSpeed(lastFightAt: number): number;
  onPlayerHurt(amount: number): void;
  onPlayerDead(): void;
  onPlayerHealed(amount: number): void;
  /** 불꽃 발자국 */
  spawnFire(x: number, y: number): void;
  /** 화면 알림 글자 */
  floatText(x: number, y: number, text: string, color: string, size: number): void;
  /** 살아 있는 적 (가까운 순) */
  enemiesNear(x: number, y: number, range: number): Enemy[];
  /** 지속 피해: 초당 공격력 × perSec */
  techDot(e: Enemy, kind: 'fire' | 'bleed' | 'poison', perSec: number, ms: number): void;
  /** 끝나거나 적이 죽으면 가까운 적 하나에게 옮는 독 */
  passPoison(e: Enemy, perSec: number, ms: number, range: number): void;
  /** 쌓이는 독: 한 번 쌓일 때마다 초당 공격력 × perSec. 쌓인 수를 돌려준다 */
  stackPoison(e: Enemy, perSec: number, max: number, ms: number): number;
  /** 지금 묻어 있는 상태 */
  statesOf(e: Enemy): StateId[];
  /** 묻은 상태를 세 칸까지 채운다 */
  ripen(e: Enemy): void;
  /** 감전: 받는 모든 피해가 늘어난다 */
  shock(e: Enemy, pct: number, ms: number): void;
  /** 지금 켜진 용병 조합 */
  mercCombo(id: ComboId): boolean;
  /** 궁극기가 닿을 수 있는 적: 화면에 보이고, 닫힌 철창 너머가 아닌 */
  ultTargets(): Enemy[];
  /** 궁극기 한 타. cap = 보스가 이 한 타에 받는 상한 (최대 체력 비율) */
  playerUlt(list: Enemy[], mult: number, o: UltHit): number;
  /** 궁극기 시작 연출 */
  onUltStart(name: string, color: number, ms: number): void;
  /** 내가 버프를 썼다 (엄호 사격) */
  onBuffUsed(): void;
  /** 번개 한 줄기 (천둥 구르기) */
  boltTo(e: Enemy, mult: number): void;
}
