/**
 * 날씨 (순수 함수). 게임 속 시각에서 바로 정해지므로 저장할 것이 없고, 껐다 켜도 같은 날씨가 이어진다.
 * 보기와 소리만 바꾸고 전투 수치는 건드리지 않는다.
 */
import type { MapId } from '../data/maps';

export type Weather = 'clear' | 'rain' | 'storm' | 'fog' | 'downpour' | 'ash' | 'cinder' | 'snow' | 'blizzard';

/** 한 날씨가 이어지는 시간 · 바뀔 때 스며드는 시간 */
export const SPELL_MS = 6 * 60000;
export const BLEND_MS = 15000;

/** 곳마다 나오는 날씨와 비율 (합 1). 요새와 초원은 하늘이 같다 */
const SKY: Partial<Record<MapId, [Weather, number][]>> = {
  field: [['clear', 0.67], ['rain', 0.21], ['storm', 0.12]],
  forest: [['clear', 0.67], ['fog', 0.2], ['rain', 0.13]],
  swamp: [['clear', 0.6], ['downpour', 0.4]], // 맑아도 늪의 안개는 늘 있다
  volcano: [['clear', 0.62], ['ash', 0.24], ['cinder', 0.14]],
  pass: [['snow', 1]], // 눈보라는 화톳불이 꺼진 구역에만 (scenes/world/winter.ts)
};
const skyOf = (map: MapId): MapId => (map === 'town' ? 'field' : map);
export const hasSky = (map: MapId) => !!SKY[skyOf(map)];
export const skyTable = (map: MapId) => SKY[skyOf(map)] ?? [];

/** 정수 둘 → 0~1 (늘 같은 값) */
function hash(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

function spell(map: MapId, n: number): Weather {
  const sky = skyOf(map);
  const table = SKY[sky];
  if (!table || n <= 0) return 'clear'; // 처음 6분은 맑다
  let r = hash(n, sky.charCodeAt(0) * 31 + sky.length);
  for (const [w, p] of table) {
    if (r < p) return w;
    r -= p;
  }
  return 'clear';
}

/** 지금 날씨와 세기(0~1). 바뀌는 앞뒤에서 스며들고 사라진다 */
export function weatherAt(clock: number, map: MapId): { kind: Weather; power: number } {
  const n = Math.floor(clock / SPELL_MS);
  const t = clock - n * SPELL_MS;
  const kind = spell(map, n);
  if (kind === 'clear') return { kind, power: 0 };
  const into = spell(map, n - 1) === kind ? 1 : Math.min(1, t / BLEND_MS);
  const out = spell(map, n + 1) === kind ? 1 : Math.min(1, (SPELL_MS - t) / BLEND_MS);
  return { kind, power: Math.min(into, out) };
}

/** 지금 날씨와 다음 날씨, 바뀔 때까지 남은 시간 (파수탑 3단계) */
export function forecast(clock: number, map: MapId): { now: Weather; next: Weather; left: number } {
  const n = Math.floor(clock / SPELL_MS);
  return { now: spell(map, n), next: spell(map, n + 1), left: (n + 1) * SPELL_MS - clock };
}
export const WEATHER_NAME: Record<Weather, string> = { clear: '맑음', rain: '비', storm: '천둥비', fog: '짙은 안개', downpour: '장대비', ash: '화산재', cinder: '불티 폭풍', snow: '눈', blizzard: '눈보라' };

/** 화면에 곱하는 색 (흐린 하늘) */
export const WEATHER_TINT: Record<Weather, number> = {
  clear: 0xffffff,
  rain: 0xbcc8dc,
  storm: 0x98a6c4,
  fog: 0xc8d2d8,
  downpour: 0xb0c4c0,
  ash: 0xcac0bc,
  cinder: 0xf0b8a0,
  snow: 0xe6eefa,
  blizzard: 0xbccbe4,
};
/** 빗소리 크기 */
export const RAIN_SOUND: Record<Weather, number> = { clear: 0, rain: 0.55, storm: 0.9, fog: 0, downpour: 0.9, ash: 0, cinder: 0, snow: 0, blizzard: 0 };

export const WEATHER_NEWS: Record<Exclude<Weather, 'clear'>, string> = {
  rain: '🌧 내리기 시작한 비',
  storm: '⛈ 천둥과 함께 쏟아지는 비',
  fog: '🌫 숲에 깔리는 짙은 안개',
  downpour: '🌧 늪에 쏟아지는 장대비',
  ash: '🌋 흩날리는 화산재',
  cinder: '🔥 몰아치는 불티 폭풍',
  snow: '❄ 조용히 내리는 눈',
  blizzard: '❄ 앞을 가리는 눈보라',
};
