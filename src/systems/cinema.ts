/**
 * 보스 등장 연출의 시간표 (순수 함수). 처음 만나면 길게, 다음부터는 짧게.
 */
export const INTRO = {
  long: { total: 2500, go: 600, back: 450, zoom: 1.2 },
  short: { total: 1000, go: 220, back: 220, zoom: 1.08 },
  /** 막 시작했을 때의 연타로 건너뛰지 않게 */
  skipAfter: 350,
  /** 끝난 뒤 보스가 바로 때리지 않게 */
  graceMs: 700,
};
export type IntroPlan = (typeof INTRO)['long'];
export const introPlan = (met: boolean): IntroPlan => (met ? INTRO.short : INTRO.long);

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** 카메라가 보스 쪽으로 간 정도 0(플레이어) ~ 1(보스) */
export function focusAt(p: IntroPlan, ms: number): number {
  if (ms <= 0 || ms >= p.total) return 0;
  if (ms < p.go) return ease(ms / p.go);
  if (ms > p.total - p.back) return ease((p.total - ms) / p.back);
  return 1;
}

/** 체력이 이만큼 아래면 싸움이 달아오른다 */
export const HEAT_AT = 0.5;
