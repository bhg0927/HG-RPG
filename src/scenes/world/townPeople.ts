/**
 * 요새에 사는 구해 온 사람들: 낮에는 일터, 밤에는 모닥불가. 밭과 사냥개도 여기서 놓는다.
 */
import { tidy, tidyKey } from '../cute';
import Phaser from 'phaser';
import { sfx } from '../../audio/sfx';
import { TILE } from '../../config';
import { type Decor, GARDEN_AT, PERSON_BY_ID, type PersonDef, type PersonId } from '../../data/people';
import { Folk } from '../../entities/Folk';
import { settings } from '../../input/controls';
import { run } from '../../state/game';
import { isNight } from '../../systems/daytime';
import { hasWord, saved, STEP } from '../../systems/people';
import { seededRng } from '../../systems/loot';
import { ui } from '../../ui/ui';
import type { WorldScene } from '../WorldScene';
import { addSolid } from './mapBuild';
import { cameHome } from './people';

const spot = (p: PersonDef) => {
  const [x, y] = isNight(run.save.clock) ? p.night : p.day;
  return { x: x * TILE, y: y * TILE };
};

/** 밭: 있는 흙 그림 위에 고른 것을 줄지어 심는다. 아직 못 골랐으면 빈 고랑 */
function gardenTex(scene: Phaser.Scene, pick: string): string {
  const key = `garden-${pick || 'bare'}`;
  if (scene.textures.exists(key)) return key;
  const t = scene.textures.createCanvas(key, 96, 96)!;
  const g = t.getContext();
  g.drawImage(scene.textures.get('lpc-src-dirt').getSourceImage() as HTMLImageElement, 0, 64, 96, 96, 0, 0, 96, 96);
  const px = (x: number, y: number, w: number, h: number, c: string) => {
    g.fillStyle = c;
    g.fillRect(Math.round(x), Math.round(y), w, h);
  };
  const rnd = seededRng(7);
  const petals = ['#ff8ab0', '#ffd24a', '#f4f0ff', '#b48cff'];
  for (let row = 0; row < 4; row++) {
    const y = 26 + row * 16;
    px(14, y, 68, 5, '#7a5230');
    px(14, y + 5, 68, 2, '#5e3d22');
    if (!pick) continue;
    for (let i = 0; i < 6; i++) {
      const x = 17 + i * 11.4 + rnd() * 2;
      if (pick === 'flower') {
        const c = petals[(row + i) % petals.length];
        px(x + 1, y - 4, 2, 7, '#3f8a3a');
        px(x - 1, y, 2, 2, '#58ad48');
        px(x, y - 9, 4, 6, c);
        px(x - 1, y - 8, 6, 4, c);
        px(x + 1, y - 7, 2, 2, c === '#ffd24a' ? '#a8641c' : '#ffd24a');
      } else if (row % 2) {
        // 호박
        px(x - 3, y - 1, 5, 2, '#4a9440');
        px(x - 1, y - 5, 8, 7, '#a8501a');
        px(x, y - 5, 6, 6, '#e8862c');
        px(x + 2, y - 5, 1, 6, '#c46a20');
        px(x + 2, y - 7, 2, 2, '#4a7a34');
      } else {
        // 배추
        px(x - 1, y - 4, 8, 7, '#2f6e34');
        px(x, y - 5, 6, 6, '#62b04c');
        px(x + 1, y - 4, 3, 3, '#a8dc7c');
      }
    }
  }
  t.refresh();
  return key;
}

/** 작은 못: 있는 물 그림의 네 모서리를 이어 붙인다 (3×2.6칸) */
function pondTex(scene: Phaser.Scene): string {
  const key = 'town-pond';
  if (scene.textures.exists(key)) return key;
  const t = scene.textures.createCanvas(key, 96, 96)!;
  t.getContext().drawImage(scene.textures.get('lpc-src-watergrass').getSourceImage() as HTMLImageElement, 0, 64, 96, 96, 0, 0, 96, 96);
  // 둘레의 민 풀색은 비워서 요새 바닥이 그대로 보이게 (풀잎만 남는다)
  const d = t.getContext().getImageData(0, 0, 96, 96);
  const [r, g, b] = d.data;
  for (let i = 0; i < d.data.length; i += 4) if (d.data[i] === r && d.data[i + 1] === g && d.data[i + 2] === b) d.data[i + 3] = 0;
  t.getContext().putImageData(d, 0, 0);
  t.refresh();
  return key;
}

/** 불꽃처럼 움직이는 소품 */
interface Moving {
  img: Phaser.GameObjects.Image;
  tex: string;
  name: string;
  n: number;
  at: number;
}

export class TownPeople {
  private readonly people: { p: PersonDef; folk: Folk; mark: Phaser.GameObjects.Text }[] = [];
  private garden: Phaser.GameObjects.Image | null = null;
  /** 부탁이 끝난 사람이 놓은 것 */
  private readonly decor = new Map<PersonId, { pick: string; objs: Phaser.GameObjects.Image[]; moving: Moving[] }>();
  private ponded = false;
  private dog: { folk: Folk; x: number; y: number; nextAt: number } | null = null;

  constructor(private readonly world: WorldScene) {
    for (const p of saved(run.save.people)) this.add(p);
    this.refresh();
    ui.hooks.folkHome = () => this.refresh();
    ui.hooks.petDog = () => this.pet();
    // 데려오던 사람과 함께 돌아왔다
    const id = cameHome.shift();
    cameHome.length = 0;
    if (!id || run.save.people[id].at !== STEP.away) return;
    const greet = () => {
      if (world.leaving) cameHome.push(id); // 벌써 나가는 중이면 다음에 들어올 때
      else if (ui.isOpen()) world.time.delayedCall(400, greet);
      else ui.brought(id);
    };
    world.time.delayedCall(700, greet);
  }

  private add(p: PersonDef) {
    const { x, y } = spot(p);
    const folk = new Folk(this.world, p.id, x, y, p.name);
    const mark = this.world.add.text(x, y, '!', { fontFamily: 'system-ui, sans-serif', fontSize: '10px', color: '#ffe08a', stroke: '#000000', strokeThickness: 2 }).setOrigin(0.5, 1).setResolution(6).setDepth(9001);
    this.people.push({ p, folk, mark });
    this.world.npcs.push({ id: p.id, sprite: folk.sprite });
  }

  /** 새로 온 사람 · 밭 · 사냥개를 지금 저장에 맞춘다 */
  private refresh() {
    const { world } = this;
    const st = run.save.people;
    for (const p of saved(st)) if (!this.people.some((q) => q.p === p)) this.add(p);
    for (const p of saved(st)) if (p.decor && st[p.id].pick) this.put(p.id, p.decor, st[p.id].pick);
    if (st.farmer.at > 0 && world.textures.exists('lpc-src-dirt')) {
      const tex = tidyKey(world, gardenTex(world, st.farmer.pick));
      this.garden ??= world.add.image(GARDEN_AT.x * TILE, GARDEN_AT.y * TILE, tex).setScale(0.5).setDepth(1.05);
      this.garden.setTexture(tex);
    }
    if (st.hunter.at >= STEP.found) {
      const name = PERSON_BY_ID.hunter.errand.picks.find((o) => o.id === st.hunter.pick)?.label ?? '사냥개';
      if (!this.dog) {
        const { x, y } = spot(PERSON_BY_ID.hunter);
        this.dog = { folk: new Folk(world, 'dog', x - 16, y + 5, name), x: x - 16, y: y + 5, nextAt: 0 };
        world.npcs.push({ id: 'dog', sprite: this.dog.folk.sprite });
      } else this.dog.folk.rename(name);
    }
  }

  private put(id: PersonId, d: Decor, pick: string) {
    const { world } = this;
    const old = this.decor.get(id);
    if (old?.pick === pick || !world.lpc) return;
    for (const o of old?.objs ?? []) o.destroy();
    const x = d.x * TILE;
    const y = d.y * TILE;
    if (d.pond && !this.ponded) {
      this.ponded = true;
      world.add.image(x, y - 24, tidyKey(world, pondTex(world))).setScale(0.5).setDepth(1.05);
      addSolid(world, x - 16, y - 40, 32, 30);
    }
    const made = { pick, objs: [] as Phaser.GameObjects.Image[], moving: [] as Moving[] };
    d.picks[pick].forEach((q, i) => {
      const px = x + (q.dx ?? 0);
      const py = y - (q.up ?? 0);
      const img = tidy(world.add.image(px, py, q.tex, q.frames ? `${q.frame}0` : q.frame)).setOrigin(0.5, 1).setScale(0.5).setTint(q.tint ?? 0xffffff);
      img.setDepth(d.pond ? 1.1 + i * 0.01 : y + i * 0.01);
      made.objs.push(img);
      if (q.frames) made.moving.push({ img, tex: q.tex, name: q.frame, n: q.frames, at: 0 });
      if (q.glow && !settings.lowFx) made.objs.push(world.add.image(px, py - 8, 'glow').setTint(q.glow).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.3).setScale(0.8).setDepth(y + 1));
    });
    this.decor.set(id, made);
  }

  private pet() {
    if (!this.dog) return;
    const { x, y } = this.dog.folk;
    sfx('coin');
    this.world.floatAt(x, y - 20, '♥', '#ff9ab8', 18);
    ui.toast(['멍! 세차게 흔드는 꼬리', '손에 비비는 머리', '배를 보이며 벌러덩'][Math.floor(Math.random() * 3)], 'good');
  }

  update(time: number, delta: number) {
    const { x: px, y: py } = this.world.player;
    for (const q of this.people) {
      const to = spot(q.p);
      const near = Phaser.Math.Distance.Between(px, py, q.folk.x, q.folk.y) < 46;
      if (near) {
        q.folk.face(px, py);
        q.folk.stand(time);
      } else if (q.folk.walk(time, delta, to.x, to.y, 34)) q.folk.face(q.folk.x, q.folk.y + 1);
      q.mark.setPosition(q.folk.x, q.folk.y - 34 + Math.sin(time * 0.006) * 1.5).setVisible(hasWord(run.save.people[q.p.id]));
    }
    for (const m of this.decor.values())
      for (const f of m.moving) {
        const at = Math.floor(time / 110) % f.n;
        if (at !== f.at) tidy(f.img.setTexture(f.tex, `${f.name}${at}`));
        f.at = at;
      }
    const d = this.dog;
    if (!d) return;
    const owner = this.people.find((q) => q.p.id === 'hunter')!.folk;
    if (time > d.nextAt) {
      // 주인 곁을 어슬렁거린다
      d.nextAt = time + 2500 + Math.random() * 4000;
      const a = Math.random() * Math.PI * 2;
      const s = { x: owner.x + Math.cos(a) * 22, y: owner.y + Math.sin(a) * 13 };
      if (!this.world.solidAt(s.x, s.y)) Object.assign(d, s);
    }
    if (Phaser.Math.Distance.Between(px, py, d.folk.x, d.folk.y) < 26) {
      d.folk.face(px, py);
      d.folk.stand(time);
    } else d.folk.walk(time, delta, d.x, d.y, 42);
  }
}

