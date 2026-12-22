/**
 * 밤낮의 화면: 보이는 만큼만 덮는 작은 그림 한 장에 밤 색을 칠하고, 빛이 있는 곳을 밝힌 뒤 화면에 곱한다.
 * 절반 크기로 그려 늘리므로 폰에서도 가볍다.
 */
import Phaser from 'phaser';
import { settings } from '../../input/controls';
import { run } from '../../state/game';
import { isOutdoor, mix, NIGHT_BONUS, type Phase, phaseAt, shadeAt } from '../../systems/daytime';
import { ui } from '../../ui/ui';
import type { Enemy } from '../../entities/Enemy';
import type { WorldScene } from '../WorldScene';

const PAD = 40;
/** 그림 1점이 게임 안 2점 */
const K = 2;
const MAX_LIGHTS = 26;

const multiply = (a: number, b: number) => [16, 8, 0].reduce((c, s) => c | (Math.round((((a >> s) & 255) * ((b >> s) & 255)) / 255) << s), 0);

interface Light {
  x: number;
  y: number;
  r: number;
  color: number;
}

const NEWS: Record<Phase, [string, 'info' | 'good' | 'warn']> = {
  dusk: ['🌇 해가 기웁니다. 곧 밤이 됩니다', 'info'],
  night: [`🌙 밤이 되었습니다. 몬스터가 사나워지지만 경험치 · 골드 +${Math.round((NIGHT_BONUS.exp - 1) * 100)}%, 지역 장비도 더 잘 나옵니다`, 'warn'],
  dawn: ['🌅 동이 틉니다. 밤의 몬스터가 물러갑니다', 'good'],
  day: ['☀ 아침이 밝았습니다', 'good'],
};

export class Daylight {
  private rt: Phaser.GameObjects.RenderTexture | null = null;
  private stamp: Phaser.GameObjects.Image | null = null;
  private glows: Phaser.GameObjects.Image[] = [];
  private glowAt = 0;
  private frame = 0;
  /** 한 가지 색으로만 칠해 둔 상태면 그 색 */
  private flat = -1;
  private phase: Phase;
  /** 어두운 정도 0~1 (화면 가장자리 햇볕이 읽는다) */
  dark = 0;

  constructor(private readonly world: WorldScene) {
    this.phase = phaseAt(run.save.clock).phase;
  }

  private build(w: number, h: number) {
    this.rt?.destroy();
    this.flat = -1;
    this.rt = this.world.add.renderTexture(0, 0, w, h).setOrigin(0, 0).setScale(K).setDepth(8900).setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.rt.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    this.stamp ??= this.world.make.image({ key: 'light', add: false });
  }

  private lights(time: number, v: Phaser.Geom.Rectangle): Light[] {
    const { world } = this;
    if (time >= this.glowAt) {
      // 등불 · 모닥불 · 버섯 · 길잡이 돌: 이미 빛 그림이 붙어 있는 것을 모두 빛으로 친다
      this.glowAt = time + 500;
      this.glows = world.children.list.filter((o): o is Phaser.GameObjects.Image => o instanceof Phaser.GameObjects.Image && o.texture.key === 'glow');
    }
    const out: Light[] = [];
    const see = (x: number, y: number, r: number) => x + r > v.x && x - r < v.right && y + r > v.y && y - r < v.bottom;
    const add = (x: number, y: number, r: number, color: number) => {
      if (out.length < MAX_LIGHTS && see(x, y, r)) out.push({ x, y, r, color });
    };
    const p = world.player;
    add(p.x, p.y - 4, p.dead ? 56 : 96, 0xfff4e0);
    for (const c of world.party) add(c.x, c.y - 3, 34, 0xfff0d8);
    for (const e of world.enemies.getChildren() as Enemy[]) if (e.alive && (e.aggro || e.title)) add(e.x, e.y - 4, 18 + 16 * e.size, 0xffe0d8);
    // 효과 줄이기에서는 빛 그림이 없으므로 불이 붙은 소품에서 바로
    for (const f of world.lpc?.fires() ?? []) add(f.x, f.y, 58, mix(f.color, 0xffffff, 0.45));
    for (const g of this.glows) if (g.active && g.visible && g.alpha > 0.05) add(g.x, g.y, 32 + 22 * g.scaleX, mix(g.tintTopLeft & 0xffffff, 0xffffff, 0.45));
    return out;
  }

  private announce() {
    const { phase } = phaseAt(run.save.clock);
    if (phase === this.phase) return;
    this.phase = phase;
    const [text, kind] = NEWS[phase];
    ui.toast(text, kind);
  }

  update(time: number, delta: number) {
    const { world } = this;
    run.save.clock += Math.min(delta, 100);
    if (!isOutdoor(world.map.id)) return;
    this.announce();
    const s = shadeAt(run.save.clock, world.map.id, settings.nightLight);
    this.dark = s.dark;
    world.shadeFog(s.color, Math.max(s.dark, world.sky.gloom * 0.7));
    // 흐린 하늘의 색도 함께 곱한다
    const color = multiply(s.color, world.sky.tint);
    if (color === 0xffffff) {
      this.rt?.setVisible(false);
      return;
    }
    // 두 프레임에 한 번이면 충분하다. 그림이 지도 위에 놓여 있어 카메라가 조금 움직여도 어긋나지 않는다
    if (this.frame++ % 2 && this.rt?.visible) return;
    const cam = world.cameras.main;
    const v = cam.worldView;
    const vw = cam.width / cam.zoom;
    const vh = cam.height / cam.zoom;
    const w = Math.ceil((vw + PAD * 2) / K);
    const h = Math.ceil((vh + PAD * 2) / K);
    if (!this.rt || this.rt.width !== w || this.rt.height !== h) this.build(w, h);
    const rt = this.rt!.setVisible(true);
    // 지도에 막 들어온 첫 프레임에는 카메라 자리가 아직 없다
    const ready = v.width > 0;
    const x0 = Math.floor((ready ? v.x : world.player.x - vw / 2) - PAD);
    const y0 = Math.floor((ready ? v.y : world.player.y - vh / 2) - PAD);
    rt.setPosition(x0, y0);
    if (s.dark <= 0) {
      // 낮의 흐림: 불빛이 없는 한 가지 색이라 색이 바뀔 때만 칠한다
      if (this.flat !== color) rt.fill((this.flat = color), 1);
      return;
    }
    this.flat = -1;
    rt.fill(color, 1);
    rt.beginDraw();
    for (const l of this.lights(time, new Phaser.Geom.Rectangle(x0, y0, vw + PAD * 2, vh + PAD * 2))) {
      this.stamp!.setScale((l.r * 2) / 64 / K).setTint(l.color).setAlpha(Math.min(1, s.dark * 1.2));
      rt.batchDraw(this.stamp!, (l.x - x0) / K, (l.y - y0) / K);
    }
    rt.endDraw();
  }

  destroy() {
    this.rt?.destroy();
    this.stamp?.destroy();
    this.rt = this.stamp = null;
  }
}
