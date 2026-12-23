/**
 * 주력 기술의 진화 (v0.8 S4): 기술마다 두 갈래 중 하나. 언제든 공짜로 바꾼다.
 * 동작은 entities/player/main.ts · mainEvo.ts, 여기는 목록과 수치.
 */
import type { MainId } from './mains';

export type EvoId =
  | 'spin_storm' | 'spin_blood' | 'lunge_flurry' | 'lunge_shade' | 'wave_return' | 'wave_crescent'
  | 'slam_quake' | 'slam_lava' | 'whirl_typhoon' | 'whirl_blades' | 'throw_twin' | 'throw_orbit'
  | 'fireball_meteor' | 'fireball_scatter' | 'chain_smite' | 'chain_overload' | 'frost_blizzard' | 'frost_spike';

export interface EvoDef {
  id: EvoId;
  name: string;
  desc: string;
  /** 피해가 몇 배가 되나: [한 적, 무리 넷] (아래 수치로 어림한 값, 밸런스 계산과 화면 표시용) */
  gain: [number, number];
}

/** 진화가 열리는 무기 숙련 */
export const EVO_MASTERY = 12;

/** 수치. 비율은 모두 그 공격 한 번의 피해에 대한 것 */
export const EVO_FX = {
  spin_storm: { count: 6, mult: 0.45, radius: 10, range: 74, speed: 240 },
  spin_blood: { dmg: 1.08, packDmg: 1.2, pack: 3, heal: 0.002, healMax: 4, knock: -0.6 },
  lunge_flurry: { hits: 2, mult: 0.25, gapMs: 90 },
  lunge_shade: { mult: 0.2, radius: 26, delayMs: 350 },
  wave_return: { mult: 0.22 },
  wave_crescent: { width: 1.6, range: 0.7, dmg: 1.15 },
  slam_quake: { steps: [26, 48, 70], radius: 21, mult: 0.4, gapMs: 110 },
  slam_lava: { ticks: 5, tickMs: 400, mult: 0.12 },
  whirl_typhoon: { range: 1.2, dmg: 1.08, knock: -0.45 },
  whirl_blades: { count: 3, mult: 0.8, radius: 12, range: 80, speed: 250 },
  throw_twin: { mult: 0.62, angle: 0.16, radius: 1.3 },
  throw_orbit: { ticks: 3, tickMs: 240, mult: 0.08, radius: 22 },
  fireball_meteor: { mult: 1.4, radius: 1.5, delayMs: 320 },
  fireball_scatter: { count: 3, mult: 0.22, alone: 0.2, range: 74 },
  chain_smite: { mult: 0.55, radius: 32 },
  chain_overload: { mult: 0.1 },
  frost_blizzard: { ticks: 5, dmg: 0.75 },
  frost_spike: { mult: 0.6, radius: 1.2 },
} as const;

const e = (id: EvoId, name: string, desc: string, one: number, pack: number): EvoDef => ({ id, name, desc, gain: [one, pack] });

export const EVOS: Partial<Record<MainId, [EvoDef, EvoDef]>> = {
  spin: [
    e('spin_storm', '칼날 폭풍', '묵직한 한 방이 칼바람 여섯 줄기를 사방으로 뿜습니다 (각 45%)', 1.18, 1.35),
    e('spin_blood', '피의 소용돌이', '적을 끌어당기며 맞힌 적마다 체력 0.2% 회복. 피해 +8%, 셋 이상을 베면 +20%', 1.08, 1.2),
  ],
  lunge: [
    e('lunge_flurry', '연속 찌르기', '묵직한 한 방이 두 번 더 찌릅니다 (각 25%)', 1.22, 1.22),
    e('lunge_shade', '그림자 베기', '찌른 자리에 남은 잔상이 잠시 뒤 둘레를 벱니다 (20%)', 1.18, 1.3),
  ],
  wave: [
    e('wave_return', '되돌아오는 칼바람', '칼바람이 끝까지 갔다가 되돌아오며 한 번 더 벱니다 (22%)', 1.2, 1.22),
    e('wave_crescent', '초승달', '훨씬 넓고 짧은 칼바람. 폭 +60%, 거리 −30%, 피해 +15%', 1.15, 1.35),
  ],
  slam: [
    e('slam_quake', '지진', '묵직한 한 방이 앞으로 세 번 번져 나갑니다 (40%)', 1.15, 1.25),
    e('slam_lava', '용암 균열', '묵직한 한 방 자리가 2초 동안 들끓으며 태웁니다 (다섯 번, 각 12%)', 1.24, 1.2),
  ],
  whirl: [
    e('whirl_typhoon', '태풍', '도는 범위 +20%, 피해 +8%, 둘레의 적을 계속 끌어당깁니다', 1.08, 1.3),
    e('whirl_blades', '칼날 흩뿌리기', '묵직한 한 방마다 도끼날 셋이 날아갑니다. 하나는 가까운 적에게 (각 80%)', 1.22, 1.3),
  ],
  throw: [
    e('throw_twin', '쌍도끼', '도끼 두 자루를 나란히 던집니다. 날이 30% 더 큽니다 (각 62%)', 1.24, 1.12),
    e('throw_orbit', '맴도는 도끼', '처음 맞힌 적 곁에서 도끼가 세 바퀴 맴돕니다 (바퀴마다 8%)', 1.24, 1.2),
  ],
  fireball: [
    e('fireball_meteor', '유성', '묵직한 한 방이 하늘에서 떨어지는 유성이 됩니다. 피해 +40%, 범위 +50%', 1.17, 1.4),
    e('fireball_scatter', '흩어지는 불씨', '터진 자리에서 불씨가 다른 적 셋에게 튑니다 (22%). 다른 적이 없으면 같은 적에게 20%', 1.2, 1.4),
  ],
  chain: [
    e('chain_smite', '낙뢰', '묵직한 한 방에 첫 적 머리 위로 벼락이 떨어져 둘레까지 칩니다 (55%)', 1.23, 1.25),
    e('chain_overload', '과부하', '더 튈 적이 없으면 남은 번개가 마지막 적에게 몰립니다 (하나마다 10%)', 1.28, 1.05),
  ],
  frost: [
    e('frost_blizzard', '눈보라', '장판이 오래 남아 다섯 번 때립니다. 한 번의 피해 −25%', 1.25, 1.25),
    e('frost_spike', '얼음 기둥', '묵직한 장판이 끝날 때 얼음 기둥이 솟습니다 (60%, 범위 +20%)', 1.24, 1.2),
  ],
};

export const evosOf = (id: MainId): readonly EvoDef[] => EVOS[id] ?? [];
const BY_ID = new Map(Object.values(EVOS).flat().map((d) => [d.id, d]));
export const evoDef = (id: EvoId): EvoDef => BY_ID.get(id)!;
