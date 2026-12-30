import { afterEach, describe, expect, it } from 'vitest';
import { PASS_END, CHAPTERS } from '../src/data/chapters';
import { findChar, MAPS, SOLID } from '../src/data/maps';
import { buildPass, FIRES, lightPass, MELT_R, melted, STORM_LEVEL, stormy } from '../src/data/passMap';
import { VARIANTS } from '../src/data/variants';
import { exportCode, importCode, newSave, normalizeSave } from '../src/state/save';
import { currentGoal, goalExit } from '../src/systems/journal';
import { openScale, zoneScale } from '../src/systems/levels';
import { pendingChapter, winterCame } from '../src/systems/story';
import { sanitizeWinter, VIGIL, vigilStep } from '../src/systems/winter';

const m = MAPS.pass;
const N = m.rows.length;
const ids = FIRES.map((f) => f.id);
/** 지금 지도에서 입구부터 걸어갈 수 있는 칸 */
function walk(from = 'a') {
  const a = findChar(m, from)!;
  const chests = new Set(m.open!.chests.map((c) => `${c.x},${c.y}`));
  const seen = new Set([`${a.tx},${a.ty}`]);
  const todo = [[a.tx, a.ty]];
  while (todo.length) {
    const [x, y] = todo.pop()!;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      const c = m.rows[ny]?.[nx];
      const k = `${nx},${ny}`;
      if (!c || SOLID.has(c) || c === '@' || seen.has(k) || chests.has(k)) continue;
      seen.add(k);
      todo.push([nx, ny]);
    }
  }
  const beside = (x: number, y: number) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => seen.has(`${x + i},${y + j}`));
  return { seen, beside };
}
afterEach(() => lightPass(m, []));

describe('눈 덮인 고개', () => {
  it('128×128 이고 언제 만들어도 같다. 구역(16칸)으로 나누어떨어진다', () => {
    expect([N, ...new Set(m.rows.map((r) => r.length))]).toEqual([128, 128]);
    expect(N % 16).toBe(0);
    expect(buildPass().rows).toEqual(m.rows);
  });
  it('화톳불을 차례로 살려야 다음 구역으로 갈 수 있다', () => {
    for (let n = 0; n <= FIRES.length; n++) {
      lightPass(m, ids.slice(0, n));
      const { beside } = walk();
      FIRES.forEach((f, i) => expect(beside(f.x, f.y), `${n}개 살렸을 때 ${f.name}`).toBe(i <= n));
    }
  });
  it('다 살리면 모든 몬스터 · 상자 · 돌 · 명소에 닿고, 얼음에 갇힌 상자는 그 전에는 못 연다', () => {
    lightPass(m, ids);
    const o = m.open!;
    const { seen, beside } = walk();
    for (const s of o.spawns) expect(seen.has(`${s.x},${s.y}`), `몬스터 ${s.x},${s.y}`).toBe(true);
    for (const c of o.chests) expect(beside(c.x, c.y), c.id).toBe(true);
    for (const s of o.stones) expect(beside(s.x, s.y), s.id).toBe(true);
    for (const p of o.places) expect([...seen].some((k) => { const [x, y] = k.split(',').map(Number); return Math.hypot(x - p.x, y - p.y) < p.r; }), p.id).toBe(true);
    lightPass(m, []);
    const cold = walk();
    for (const c of o.chests) if (c.id.startsWith('ice-')) expect(cold.beside(c.x, c.y), c.id).toBe(false);
  });
  it('길잡이 돌은 가까운 화톳불을 살려야 드러난다', () => {
    expect(m.open!.stones).toEqual([]);
    expect(m.rows.join('')).not.toMatch(/[@5-9]/);
    lightPass(m, ids.slice(0, 1));
    expect(m.open!.stones.map((s) => s.id)).toEqual(['foot']);
    expect(findChar(m, '5')).not.toBeNull();
    for (const s of m.open!.buried!) expect(melted(s.x, s.y, [s.id]), s.id).toBe(true);
    lightPass(m, ids);
    for (const s of m.open!.stones) for (const e of m.open!.spawns) expect(Math.hypot(s.x - e.x, s.y + 2 - e.y)).toBeGreaterThanOrEqual(9);
  });
  it('불이 꺼진 구역에는 눈보라가 치고 몬스터가 더 세다', () => {
    const f = FIRES[0];
    const before = m.open!.areaAt(f.x, f.y);
    expect(stormy(f.x, f.y)).toBe(true);
    lightPass(m, ids.slice(0, 1));
    expect(stormy(f.x, f.y)).toBe(false);
    expect(stormy(FIRES[1].x, FIRES[1].y)).toBe(true);
    expect(before.level - m.open!.areaAt(f.x, f.y).level).toBe(STORM_LEVEL);
  });
  it('화톳불 둘레에는 원래 몬스터가 없고, 변종은 제 종류로 나온다', () => {
    for (const s of m.open!.spawns) {
      for (const f of FIRES) expect(Math.hypot(s.x - f.x, s.y - f.y)).toBeGreaterThanOrEqual(10);
      if (s.variant) expect(VARIANTS[s.variant].base).toBe(s.kind);
    }
    expect(m.open!.spawns.filter((s) => s.variant === 'whitemane').length).toBe(1);
    expect(MELT_R).toBeGreaterThan(10);
  });
  it('세기는 같은 레벨의 시련의 굴과 같다', () => {
    const a = openScale(50, 'pass');
    const b = zoneScale('deep', 23); // 50레벨
    expect(b.level).toBe(50);
    expect([a.hp, a.atk, a.exp, a.gold]).toEqual([b.hp, b.atk, b.exp, b.gold]);
  });
  it('초원의 산길로 이어지고, 드래곤을 재워야 열린다', () => {
    expect(MAPS.field.exits.S).toMatchObject({ to: 'pass', requires: 'dragonDefeated' });
    expect(goalExit('pass', currentGoal({}).id)).toBe('v');
  });
});

describe('화톳불 지키기', () => {
  it('곁에 있고 몬스터가 불에 닿지 않을 때만 불길이 오른다. 멀어지면 꺼진다', () => {
    expect(vigilStep(0, VIGIL.ms / 2, 10, false)).toEqual({ heat: 0.5, lost: false });
    expect(vigilStep(0.5, 1000, 10, true).heat).toBe(0.5);
    expect(vigilStep(0.5, 1000, VIGIL.near + 1, false)).toEqual({ heat: 0.5, lost: false });
    expect(vigilStep(0.9, VIGIL.ms, 10, false).heat).toBe(1);
    expect(vigilStep(0.9, 1000, VIGIL.lose + 1, false)).toEqual({ heat: 0, lost: true });
  });
  it('저장: 이어지고, 순서가 어긋나거나 엔딩 전이면 버린다', () => {
    const s = newSave();
    s.flags.dragonDefeated = true;
    s.winter = { fires: ['foot', 'wind'], lake: [], hard: true, asked: true, names: ['spear', 'gust'] };
    s.explore.pass = { seen: [1], places: ['foot'], stones: ['foot', 'wind'], chests: {} };
    const back = importCode(exportCode(s))!;
    expect(back.winter).toEqual({ fires: ['foot', 'wind'], lake: [], hard: true, asked: true, names: ['spear', 'gust'] });
    expect(sanitizeWinter({ names: ['gust', 'x', 'ring', 'ring'] }, { dragonDefeated: true }).names).toEqual(['ring', 'gust']);
    expect(back.explore.pass!.stones).toEqual(['foot', 'wind']);
    expect(sanitizeWinter({ fires: ['wind', 'ridge'] }, { dragonDefeated: true }).fires).toEqual([]);
    expect(sanitizeWinter({ fires: ['foot', 'x', 'foot'] }, { dragonDefeated: true }).fires).toEqual(['foot']);
    expect(sanitizeWinter({ fires: ['foot'] }, {}).fires).toEqual([]);
    expect(sanitizeWinter({ hard: true }, {}).hard).toBe(false);
    expect(normalizeSave({})?.winter?.fires ?? []).toEqual([]);
  });
});

describe('첫눈', () => {
  it('5장을 본 뒤에 나오고, 요새의 눈도 그때부터', () => {
    const s = newSave();
    for (const c of CHAPTERS) if (!c.when) s.flags[c.after] = true;
    s.story.seen = ['c1', 'c2', 'c3', 'c4'];
    expect(pendingChapter(s)!.id).toBe('c5');
    expect(winterCame(s)).toBe(false);
    s.story.seen.push('c5');
    expect(pendingChapter(s)!.id).toBe('w1');
    expect(winterCame(s)).toBe(true);
    s.story.seen.push('w1');
    expect(pendingChapter(s)).toBeNull();
    for (const l of PASS_END) expect(l.text.length).toBeLessThanOrEqual(75);
  });
});
