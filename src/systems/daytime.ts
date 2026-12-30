/**
 * 하루의 흐름 (순수 함수): 낮 → 노을 → 밤 → 새벽. 시각은 게임을 하는 동안에만 흐른다.
 */
import type { MapId } from '../data/maps';

export type Phase = 'day' | 'dusk' | 'night' | 'dawn';
const MIN = 60000;
/** 때마다의 길이 */
export const PHASES: [Phase, number][] = [['day', 12 * MIN], ['dusk', 3 * MIN], ['night', 7 * MIN], ['dawn', 2 * MIN]];
export const DAY_MS = PHASES.reduce((s, [, ms]) => s + ms, 0);

/** 밤에 바깥에서 얻는 덤 */
export const NIGHT_BONUS = { exp: 1.2, gold: 1.2, regional: 1.5 };
/** 보통 몬스터 자리 가운데 밤에 밤 몬스터로 바뀌는 비율 */
export const NIGHT_SHARE = 0.4;
/** 모닥불에서 다시 쉴 수 있을 때까지 (플레이 시간) */
export const REST_MS = 10 * MIN;

/** 하늘이 보이는 곳의 밤 색 (화면에 곱한다). 나머지 지도는 땅속이라 밤낮이 없다 */
export const NIGHT_COLOR: Partial<Record<MapId, number>> = {
  town: 0x5664a6,
  field: 0x4c5c9e,
  forest: 0x6070ac, // 숲은 원래 어두워서 조금 밝게
  swamp: 0x586e98,
  volcano: 0x84648a,
  pass: 0x6478b8, // 눈빛이 밝혀 준다
  antler: 0x6478b8,
  lake: 0x6a80c0,
  watch: 0x6478b8,
  throne: 0x5c70b4,
};
const DUSK = 0xffb48c;
const DAWN = 0xb4bce8;
/** 설정 「밤 밝기」: 색을 흰빛 쪽으로 이만큼 당긴다 (어둡게 · 보통 · 밝게) */
export const NIGHT_LIFT = [0, 0.2, 0.42];

export const isOutdoor = (map: MapId) => map in NIGHT_COLOR;
export const dayIndex = (clock: number) => Math.floor(clock / DAY_MS);

/** 지금 때와 그 안에서의 진행 (0~1) */
export function phaseAt(clock: number): { phase: Phase; at: number; left: number } {
  let t = ((clock % DAY_MS) + DAY_MS) % DAY_MS;
  for (const [phase, ms] of PHASES) {
    if (t < ms) return { phase, at: t / ms, left: ms - t };
    t -= ms;
  }
  return { phase: 'day', at: 0, left: PHASES[0][1] };
}

export const isNight = (clock: number) => phaseAt(clock).phase === 'night';
/** 밤이고 바깥인가 (밤 보상 · 밤 몬스터) */
export const nightHere = (map: MapId, clock: number) => isOutdoor(map) && isNight(clock);

export function mix(a: number, b: number, k: number): number {
  const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** 화면에 곱할 색과 어두운 정도(0~1). 낮에는 흰색 */
export function shadeAt(clock: number, map: MapId, bright = 1): { color: number; dark: number } {
  const night = mix(NIGHT_COLOR[map] ?? 0xffffff, 0xffffff, NIGHT_LIFT[bright] ?? NIGHT_LIFT[1]);
  const { phase, at } = phaseAt(clock);
  const half = (from: number, via: number, to: number) => (at < 0.5 ? mix(from, via, at * 2) : mix(via, to, at * 2 - 1));
  if (!isOutdoor(map) || phase === 'day') return { color: 0xffffff, dark: 0 };
  if (phase === 'dusk') return { color: half(0xffffff, DUSK, night), dark: at };
  if (phase === 'dawn') return { color: half(night, DAWN, 0xffffff), dark: 1 - at };
  return { color: night, dark: 1 };
}

/** 쉬고 난 뒤의 시각: 밝을 때 쉬면 밤이 시작될 때, 밤에 쉬면 다음 날 아침 */
export function restTo(clock: number): { clock: number; to: 'night' | 'day' } {
  const { phase } = phaseAt(clock);
  const start = dayIndex(clock) * DAY_MS;
  if (phase === 'day' || phase === 'dusk') return { clock: start + PHASES[0][1] + PHASES[1][1], to: 'night' };
  return { clock: start + DAY_MS, to: 'day' };
}
