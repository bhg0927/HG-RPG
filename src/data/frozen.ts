/**
 * 화톳불로 녹이는 지도(눈 덮인 고개 · 얼어붙은 호수)의 공통 규칙.
 * 구역마다 화톳불이 하나 있고, 살리면 그 구역의 눈보라가 걷히고 둘레(MELT_R)의 얼음이 녹는다.
 */
import { winterHard } from '../systems/levels';
import type { OpenArea, OpenInfo } from './openKit';

/** 화톳불을 살리면 이만큼(칸) 눈이 녹는다 */
export const MELT_R = 18;
/** 눈보라가 치는 구역은 몬스터 레벨이 이만큼 높다 (경험치도 그만큼) */
export const STORM_LEVEL = 2;

/**
 * 지킬 때 더 붙는 조건. logs: 장작을 날라 와야 불길이 오른다 · gust: 돌풍 때 몸으로 막아야 한다 ·
 * brute: 마지막 무리와 함께 큰 곰이 와서 불을 덮친다 · crack: 발밑의 얼음이 갈라져 솟는다
 */
export type FireTrial = 'logs' | 'gust' | 'brute' | 'crack';
export interface OpenFire<Id extends string = string> {
  id: Id;
  name: string;
  x: number;
  y: number;
  trials?: FireTrial[];
}
/** hard: 혹한일 때의 레벨 */
export interface FrozenArea extends OpenArea {
  fire: string;
  hard: number;
}
export interface FrozenBase {
  rows: string[];
  open: OpenInfo;
  /** 얼음 밑의 바닥이 길인 칸 */
  path: Set<string>;
}

export class Frozen {
  /** 지금 살아 있는 화톳불 (저장을 불러올 때 · 새로 지필 때 light 가 바꾼다) */
  private lit: readonly string[] = [];
  private readonly base: FrozenBase;

  constructor(
    readonly fires: readonly OpenFire[],
    private readonly areas: FrozenArea[],
    private readonly zoneOf: (tx: number, ty: number) => number,
    build: (areaAt: OpenInfo['areaAt']) => FrozenBase,
  ) {
    this.base = build(this.areaAt);
  }

  readonly areaAt = (tx: number, ty: number): OpenArea => {
    const { id, fire, name, level, hard } = this.areas[this.zoneOf(tx, ty)];
    const lv = winterHard() ? hard : level;
    return this.lit.includes(fire) ? { id, name, level: lv } : { id: `${id}-storm`, name: `${name.replace('고개 ', '')} · 눈보라`, level: lv + STORM_LEVEL };
  };

  /** 이 자리에 눈보라가 치나 */
  readonly stormy = (tx: number, ty: number) => !this.lit.includes(this.areas[this.zoneOf(tx, ty)].fire);

  readonly melted = (x: number, y: number, ids: readonly string[]) => this.fires.some((f) => ids.includes(f.id) && Math.hypot(x - f.x, y - f.y) <= MELT_R);

  /** 화톳불을 살린 만큼 녹은 지도. 돌은 가까운 화톳불을 살려야 눈 밑에서 드러난다 */
  readonly rows = (ids: readonly string[]): string[] => {
    const { base } = this;
    const rows = base.rows.map((r) => [...r]);
    rows.forEach((r, y) => r.forEach((c, x) => {
      if (c === 'I' && this.melted(x, y, ids)) r[x] = base.path.has(`${x},${y}`) ? ':' : '.';
    }));
    for (const s of base.open.stones) if (!ids.includes(s.id)) {
      rows[s.y][s.x] = '.';
      rows[s.y + 2][s.x] = '.';
    }
    return rows.map((r) => r.join(''));
  };

  /** 화톳불의 상태를 지도에 옮긴다. 지도(MAPS 의 것)를 그대로 고친다 */
  readonly light = (map: { rows: string[]; open?: OpenInfo }, ids: readonly string[]) => {
    this.lit = this.fires.map((f) => f.id).filter((id) => ids.includes(id));
    map.rows = this.rows(this.lit);
    map.open!.stones = this.base.open.stones.filter((s) => this.lit.includes(s.id));
    map.open!.heat = this.fires.filter((f) => this.lit.includes(f.id)).map((f) => ({ x: f.x, y: f.y, r: MELT_R }));
  };

  /** 불이 모두 꺼진 처음 모습 */
  fresh(): { rows: string[]; open: OpenInfo } {
    const m = { rows: this.base.rows, open: { ...this.base.open } };
    this.light(m, []);
    return m;
  }
}

/** 아직 얼음에 갇혀 있는 상자인가 */
export const iced = (rows: readonly string[], c: { x: number; y: number }) => rows[c.y + 1]?.[c.x] === 'I' && rows[c.y - 1]?.[c.x] === 'I';
