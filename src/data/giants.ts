/**
 * 거대 필드 보스 「거인」: 어디에 살고, 얼마나 세고, 무엇을 주는지. 수치 조정은 이 파일에서.
 * 하루의 흐름과 보상 규칙은 systems/giants.ts
 */
import type { EnemyStats } from '../config';
import type { RegionId } from './items';

export interface GiantDef {
  name: string;
  /** 권장 레벨. 싸우는 동안에는 구역 레벨 대신 이 값으로 레벨 차를 셈한다 */
  level: number;
  /** 싸움터 한가운데 (칸) */
  x: number;
  y: number;
  /** 거인이 걸어 다니는 반지름 · 이만큼 멀어지면 싸움을 그만둔다 (칸) */
  roam: number;
  leash: number;
  /** 장비 단계 (전리품) */
  tier: number;
  stats: EnemyStats;
  /** 멀리서 깨어났을 때의 알림 */
  wake: string;
}

export const GIANTS: Partial<Record<RegionId, GiantDef>> = {
  field: {
    name: '이끼 거인',
    level: 10,
    x: 37,
    y: 31,
    roam: 7,
    leash: 14,
    tier: 4,
    stats: { name: '들판의 거인 「이끼 거인」', hp: 23000, atk: 108, def: 14, speed: 30, radius: 12, knockbackTaken: 0 },
    wake: '땅이 울립니다… 옛 전쟁터에서 이끼 거인이 깨어났습니다',
  },
};

/** 이 레벨부터 멀리서도 깨어난 것을 알린다 (막 시작한 사람을 놀라게 하지 않게) */
export const GIANT_TELL_LV = 7;

const deg = (d: number) => (d * Math.PI) / 180;
/** 공격. 모두 붉은 예고가 먼저 뜬다 (시간은 ms, 거리는 px) */
export const GIANT = {
  /** 발 구르기: 발밑 원 */
  stomp: { radius: 58, windup: 1150, mult: 1 },
  /** 팔 휘두르기: 앞쪽 부채꼴. 다리 사이나 등 뒤로 피한다 */
  sweep: { reach: 88, halfAngle: deg(62), windup: 1000, mult: 1.05 },
  /** 바위 던지기: 멀리 있으면. 떨어진 바위는 잠시 남는다 */
  rock: { radius: 24, windup: 1250, mult: 0.85, stayMs: 6000, more: 2, spread: 46 },
  /** 땅 가르기: 앞으로 곧게 */
  crack: { length: 200, width: 30, windup: 1150, mult: 1.1 },
  /** 덮치기: 체력이 절반 아래일 때만. 크지만 예고가 길고, 끝나면 한참 못 일어난다 */
  crash: { radius: 98, ahead: 34, windup: 2300, mult: 1.7, everyMs: 14000, restMs: 2200 },
  /** 다리에 피해가 쌓이면 (최대 체력의 비율) 무릎을 꿇고 심장석이 드러난다 */
  kneel: { at: 0.2, ms: 6000, mult: 1.5 },
  recoverMs: 850,
  gapMs: [500, 950] as [number, number],
  phase2: { below: 0.5, pace: 1.15 },
};

/** 거인 장비와 바꾸는 데 드는 심장석 */
export const HEART_COST = 3;
/** 두 번째부터 거인 장비가 바로 나올 확률 */
export const GIANT_GEAR_CHANCE = 0.25;
