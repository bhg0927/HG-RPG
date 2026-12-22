/**
 * 옛 그림 지역 가운데 어두운 곳의 조명. 화면에 보이는 범위만 다룬다 (폰 성능).
 */
import Phaser from 'phaser';
import type { MapId } from '../data/maps';

// ---------------------------------------------------------------------------
// 어둠과 조명
// ---------------------------------------------------------------------------

export interface LightSpot {
  x: number;
  y: number;
  r: number;
}

/** 지역별 어둠 (alpha · 색). 없는 지역은 밝다. 용암이 많은 화산은 빛이 너무 많아 느려져서 넣지 않는다 */
export const DARKNESS: Partial<Record<MapId, { alpha: number; color: number }>> = {
  deep: { alpha: 0.52, color: 0x06060c },
};

/**
 * 어둠 한 장(지도 크기)을 덮고, 매 프레임 빛이 있는 곳만 지운다.
 * 바닥의 빨간 예고가 묻히지 않게 플레이어 둘레는 넓게 밝힌다.
 */
export class Darkness {
  private readonly rt: Phaser.GameObjects.RenderTexture;
  private readonly stamp: Phaser.GameObjects.Image;
  private frame = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    w: number,
    h: number,
    private readonly cfg: { alpha: number; color: number },
  ) {
    this.rt = scene.add.renderTexture(0, 0, w, h).setOrigin(0, 0).setDepth(8900);
    this.stamp = scene.make.image({ key: 'light', add: false });
  }

  update(lights: LightSpot[]) {
    // 30fps 로 충분하다
    if (this.frame++ % 2) return;
    const v = this.scene.cameras.main.worldView;
    const rt = this.rt;
    rt.clear();
    rt.fill(this.cfg.color, this.cfg.alpha);
    for (const l of lights) {
      if (l.x + l.r < v.x || l.x - l.r > v.right || l.y + l.r < v.y || l.y - l.r > v.bottom) continue;
      this.stamp.setScale((l.r * 2) / 64);
      rt.erase(this.stamp, l.x, l.y);
    }
  }

  destroy() {
    this.rt.destroy();
    this.stamp.destroy();
  }
}
