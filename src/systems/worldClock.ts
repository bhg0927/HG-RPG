/**
 * 게임 속 시계. 창을 열거나, 보스 등장 연출이거나, 앱을 내려 둔 동안에는 흐르지 않는다.
 * (Phaser 의 장면 시각은 멈춘 동안의 시간까지 한꺼번에 건너뛰어서, 기술 대기시간과 몬스터 예고가 끝나 버린다)
 */

/** 두 장면 사이가 이보다 벌어지면 멈췄던 것으로 본다 (앱을 내렸다가 돌아온 때 등) */
export const GAP_MS = 250;

export class WorldClock {
  private last: number | null = null;
  private skipped = 0;
  private held = false;

  /** 월드가 멈췄다 */
  hold() {
    this.held = true;
  }

  /** 매 프레임: 실제 시각을 게임 속 시각으로 바꾼다 */
  step(raw: number, delta: number): number {
    if (this.last !== null) {
      const gap = raw - this.skipped - this.last;
      if (this.held || gap > GAP_MS) this.skipped += Math.max(0, gap - Math.min(delta, GAP_MS));
    }
    this.held = false;
    this.last = raw - this.skipped;
    return this.last;
  }
}
