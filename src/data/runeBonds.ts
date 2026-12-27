/**
 * 룬 공명(두 룬이 만나면 켜지는 덤)과 전설 룬의 고유 효과 (v1.3 R3).
 * 한 기술에서 공명 하나 · 전설 효과 하나만 듣는다.
 */
import type { RuneType } from './techs';

export type ResoId = 'wildfire' | 'wick' | 'icicle' | 'thinice' | 'arc' | 'thunder' | 'miasma' | 'bog' | 'oath' | 'leech';

export interface ResoDef {
  name: string;
  /** 짝 (앞이 속성 룬) */
  pair: readonly [RuneType, RuneType];
  desc: string;
}

/** 공명 수치 */
export const RESO_FX = {
  wildfire: { size: 0.7, ticks: 2 },
  icicle: { radius: 34, mult: 0.25 },
  thinice: { radius: 42, slow: 0.35, ms: 1000 },
  arc: { mult: 0.5 },
  thunder: { radius: 18, mult: 0.12 },
  miasma: { range: 70 },
  bog: { range: 42, targets: 2, everyMs: 1000 },
  oath: { casts: 1, mult: 0.8, hp: 0.015, above: 0.3 },
  leech: { heal: 1.5 },
};

export const RESOS: Record<ResoId, ResoDef> = {
  wildfire: { name: '들불', pair: ['ember', 'field'], desc: '장판 위에서 적이 죽으면 그 자리에 작은 장판이 하나 더 생김' },
  wick: { name: '잿불 심지', pair: ['ember', 'charge'], desc: '충전한 한 방이 화상을 바로 세 칸까지 채움' },
  icicle: { name: '빙렬', pair: ['frost', 'after'], desc: '언 적에게 여진이 닿으면 얼음 파편이 둘레의 적을 때림' },
  thinice: { name: '살얼음', pair: ['frost', 'light'], desc: '구르기를 시작하고 끝낸 자리 둘레의 적이 1초간 느려짐' },
  arc: { name: '연쇄 방전', pair: ['shock', 'bounce'], desc: '튄 공격이 감전된 적을 맞히면 한 번 더 튐 (피해 절반)' },
  thunder: { name: '뇌운', pair: ['shock', 'orbit'], desc: '구슬이 맞은 자리에 작은 번개가 떨어짐' },
  miasma: { name: '독무', pair: ['venom', 'multi'], desc: '중독된 적이 죽으면 독이 가까운 적 하나에게 옮음' },
  bog: { name: '독늪', pair: ['venom', 'wide'], desc: '독 5중첩인 적을 때리면 둘레의 적 최대 2마리에게 독 1중첩' },
  oath: { name: '피의 맹세', pair: ['bleed', 'mana'], desc: '마나가 바닥나도 체력 1.5%로 한 번 더 공격 (피해 80%, 체력 30% 초과일 때, 바닥날 때마다 1회)' },
  leech: { name: '흡혈 방패', pair: ['bleed', 'ward'], desc: '수호가 켜진 동안 「파열」의 체력 회복 1.5배' },
};
export const RESO_IDS = Object.keys(RESOS) as ResoId[];

/** 전설 룬 효과의 수치 */
export const LEGEND_FX = {
  might: { defCut: 0.4 },
  /** rim: 줄기 전 범위까지의 배율 */
  focus: { rim: 1 / 0.75, mult: 0.2 },
  haste: { every: 8 },
  mana: { range: 1.4 },
  charge: { everyMs: 4000 },
  sniper: { knock: 2.4 },
  multi: { count: 5, dmg: 0.92 },
  bounce: { mult: 0.4 },
  pierce: { stunMs: 500, everyMs: 4000 },
  after: { knock: -0.9 },
  orbit: { everyMs: 5000 },
  field: { regen: 1.5 },
  ember: { range: 70 },
  frost: { radius: 42, slow: 0.35, ms: 1000 },
  shock: { stunMs: 250, everyMs: 5000 },
  venom: { taken: 0.9, range: 110 },
  bleed: { heal: 0.02 },
  wide: { range: 1.15 },
  light: { ms: 1000, speed: 1.25 },
  surge: { mana: 0.5 },
};

/** 전설 룬: 수치는 희귀와 같고 이 효과가 붙는다. 순환 · 흡수는 궁극기에서, 나머지는 주공격에서만 듣는다 */
export const LEGENDS: Partial<Record<RuneType, string>> = {
  might: '묵직한 한 방이 적 방어력 40%를 무시',
  focus: '줄어든 범위의 바깥 테두리에도 피해 20%',
  haste: '여덟 번째 공격마다 마나를 쓰지 않음',
  mana: '마나가 가득할 때 싸움을 시작하면 첫 묵직한 한 방의 범위 +40%',
  charge: '구른 직후에도 바로 충전됨 (4초에 한 번)',
  sniper: '멀리서 묵직한 한 방을 맞히면 적을 크게 밀어냄 (보스 제외)',
  multi: '다섯 갈래로 발사 (피해 −8%)',
  bounce: '한 번 더 튐 (그 피해의 40%)',
  pierce: '꿰뚫은 마지막 적이 0.5초 묶임 (적마다 4초에 한 번, 보스 제외)',
  after: '여진이 적을 가운데로 끌어당김',
  orbit: '구슬이 떠 있으면 적이 쏘거나 던진 것 하나를 막음 (5초에 한 번)',
  field: '내 장판 위에 서 있으면 저절로 차는 마나 +50%',
  ember: '화상 입은 적이 죽으면 가까운 적 하나에게 불이 옮음',
  frost: '언 적이 풀릴 때 둘레의 적이 1초간 느려짐',
  shock: '감전된 적의 행동이 끊김 (적마다 5초에 한 번, 보스 제외)',
  venom: '중독된 적이 가까이 있으면 받는 피해 −10%',
  bleed: '출혈 입은 적이 죽으면 체력 2% 회복',
  wide: '묵직한 한 방의 범위 +15% 더',
  thrift: '마나가 바닥나도 묵직한 한 방까지는 이어서 공격',
  ward: '수호가 켜진 동안 맞아도 밀려나지 않고 공격이 끊기지 않음',
  light: '구른 뒤 1초간 이동 속도 +25%',
  surge: '궁극기를 쓰면 마나 절반 회복',
  flow: '궁극기로 적을 쓰러뜨릴 때마다 대기 −1초 (최소 20초)',
  siphon: '체력을 회복할 때 마나도 같은 비율로 회복',
};
