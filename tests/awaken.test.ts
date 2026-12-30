import { describe, expect, it } from 'vitest';
import { DRAGON } from '../src/config';
import {
  AWAKEN_MAX, awakenedBoss, awakenedExp, awakenScale, BOSS_INFO, clearedStage, isRift, maxPick, newAwaken, onBossKill, riftStage, sanitizeAwaken, sealedChance, CORE_IDS, WINTER_IDS,
} from '../src/systems/awaken';
import { bossStats, levelGap, zoneScale } from '../src/systems/levels';
import { generateRift, RIFT_BOSSES } from '../src/systems/dungeonGen';
import { makeItem, seededRng } from '../src/systems/loot';
import { buildFx } from '../src/systems/build';
import { newEmber } from '../src/systems/ember';
import { newTechState, pickUlt, sigOf } from '../src/systems/techs';
import { activeUlt } from '../src/systems/ult';
import { itemName, itemStats } from '../src/systems/items';
import { earnedTitles } from '../src/systems/titles';
import { BASE_BY_ID, type Item } from '../src/data/items';
import { exportCode, importCode, newSave, normalizeSave } from '../src/state/save';

const item = (base: string): Item => ({ uid: `t-${base.replace(/_/g, '-')}`, base, rarity: 2, tier: 8, affixes: [], plus: 0 });

describe('보스 각성', () => {
  it('각성하면 초반 보스도 드래곤 급이 된다', () => {
    const dragon = bossStats(DRAGON.stats, 'peak');
    expect(awakenedBoss('dragon', 1).hp).toBe(Math.round(dragon.hp * 2.6));
    for (const id of [...CORE_IDS, ...WINTER_IDS]) expect(awakenedBoss(id, 1).hp).toBeGreaterThan(dragon.hp * 1.3);
  });

  it('단계가 오를수록 강해진다', () => {
    for (const id of [...CORE_IDS, ...WINTER_IDS]) {
      for (let lv = 2; lv <= AWAKEN_MAX; lv++) {
        const a = awakenedBoss(id, lv - 1);
        const b = awakenedBoss(id, lv);
        expect(b.hp).toBeGreaterThan(a.hp);
        expect(b.atk).toBeGreaterThan(a.atk);
        expect(b.def).toBeGreaterThan(a.def);
      }
    }
    expect(awakenScale(AWAKEN_MAX).pace).toBeLessThanOrEqual(1.4);
  });

  it('드래곤을 처음 잡으면 봉인의 다섯이 모두 1단계, 그 뒤 보스마다 따로 오른다', () => {
    const st = newAwaken();
    expect(onBossKill(st, 'chief', 0)).toBeNull(); // 엔딩 전
    expect(st.chief.unlocked).toBe(0);
    expect(onBossKill(st, 'dragon', 0)).toBe(1);
    for (const id of CORE_IDS) expect(st[id]).toEqual({ unlocked: 1, pick: 1 });
    for (const id of WINTER_IDS) expect(st[id]).toEqual({ unlocked: 0, pick: 0 });
    expect(onBossKill(st, 'chief', 1)).toBe(2);
    expect(st.dragon.unlocked).toBe(1);
    expect(clearedStage(st, 'chief')).toBe(1);
    expect(onBossKill(st, 'chief', 1)).toBeNull(); // 낮은 단계
    expect(onBossKill(st, 'chief', 0)).toBeNull(); // 원래 모습
  });

  it('긴 겨울의 셋은 겨울이 끝나면 1단계. 큰사슴 · 부단장만 잡아서는 열리지 않는다', () => {
    const st = newAwaken();
    onBossKill(st, 'dragon', 0);
    expect(onBossKill(st, 'stag', 0)).toBeNull();
    expect(onBossKill(st, 'vice', 0)).toBeNull();
    expect(st.stag.unlocked).toBe(0);
    expect(onBossKill(st, 'nameless', 0)).toBe(1);
    for (const id of WINTER_IDS) expect(st[id]).toEqual({ unlocked: 1, pick: 1 });
    expect(onBossKill(st, 'stag', 1)).toBe(2);
    expect(st.vice.unlocked).toBe(1);
    // 저장: 겨울이 끝나기 전이면 열린 단계를 믿지 않는다
    expect(sanitizeAwaken(st, true, false).stag.unlocked).toBe(0);
    expect(sanitizeAwaken(st, true, true).stag.unlocked).toBe(2);
    // 각성한 겨울 보스는 이야기의 겨울 보스보다 약하지 않다
    for (const id of WINTER_IDS) expect(awakenedBoss(id, 1).hp).toBeGreaterThan(bossStats(BOSS_INFO[id].base, id === 'stag' ? 'antler' : id === 'vice' ? 'watch' : 'throne').hp);
  });

  it('마지막 단계를 잡으면 정복으로 남고, 고르는 단계는 20까지', () => {
    const st = newAwaken();
    onBossKill(st, 'dragon', 0);
    st.dragon = { unlocked: AWAKEN_MAX, pick: AWAKEN_MAX };
    expect(onBossKill(st, 'dragon', AWAKEN_MAX)).toBeNull();
    expect(clearedStage(st, 'dragon')).toBe(AWAKEN_MAX);
    expect(maxPick(st.dragon)).toBe(AWAKEN_MAX);
    expect(onBossKill(st, 'dragon', AWAKEN_MAX)).toBeNull();
    expect(clearedStage(st, 'dragon')).toBe(AWAKEN_MAX);
  });

  it('예전 저장(드래곤 하나)은 그대로 옮기고 나머지는 1단계', () => {
    const st = sanitizeAwaken({ unlocked: 5, pick: 3 }, true);
    expect(st.dragon).toEqual({ unlocked: 5, pick: 3 });
    expect(st.chief).toEqual({ unlocked: 1, pick: 1 });
    expect(sanitizeAwaken(undefined, false)).toEqual(newAwaken());
    expect(sanitizeAwaken({ chief: { unlocked: 999, pick: -5 } }, true).chief).toEqual({ unlocked: AWAKEN_MAX + 1, pick: 0 });
    const raw = { ...newSave(), flags: { ...newSave().flags, dragonDefeated: true }, awaken: { unlocked: 4, pick: 4 } } as unknown;
    expect(normalizeSave(raw)?.awaken.dragon).toEqual({ unlocked: 4, pick: 4 });
  });

  it('만렙이어도 각성 보스 경험치는 절반까지만 줄고, 단계가 높을수록 많다', () => {
    expect(levelGap(60, 44).exp).toBe(0.1);
    expect(awakenedExp('dragon', 1, 60)).toBe(Math.round(awakenedExp('dragon', 1, 44) / 2));
    expect(awakenedExp('dragon', 5, 60)).toBeGreaterThan(awakenedExp('dragon', 1, 60));
  });
});

describe('봉인의 균열', () => {
  it('30층부터 5층마다', () => {
    expect([25, 29, 30, 31, 35, 40, 50].map(isRift)).toEqual([false, false, true, false, true, true, true]);
    expect(riftStage(30)).toBe(2);
    expect(riftStage(50)).toBe(10);
    expect(riftStage(500)).toBe(AWAKEN_MAX);
  });

  it('보스 하나, 계단은 창살 뒤에만 있다', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 80; i++) {
      const { rows, boss } = generateRift(seededRng(i * 7919 + 1));
      seen.add(boss);
      expect(new Set(rows.map((r) => r.length)).size).toBe(1);
      expect(rows.join('').split('').filter((c) => RIFT_BOSSES.includes(c))).toEqual([boss]);
      const reach = (open: boolean) => {
        const y0 = rows.findIndex((r) => r.includes('a'));
        const q: [number, number][] = [[rows[y0].indexOf('a'), y0]];
        const vis = new Set([q[0].join()]);
        let found = '';
        while (q.length) {
          const [x, y] = q.pop()!;
          found += rows[y][x];
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const c = rows[y + dy]?.[x + dx];
            const k = `${x + dx},${y + dy}`;
            if (!c || c === 'X' || c === 'P' || (c === '1' && !open) || vis.has(k)) continue;
            vis.add(k);
            q.push([x + dx, y + dy]);
          }
        }
        return found;
      };
      expect(reach(false)).not.toContain('>');
      expect(reach(false)).toContain('Z');
      expect(reach(true)).toContain('>');
    }
    expect(seen.size).toBe(5);
  });

  it('60레벨 뒤 층은 완만하게: 50층이 28층의 4배를 넘지 않는다', () => {
    const a = zoneScale('deep', 28);
    const b = zoneScale('deep', 50);
    expect(b.hp / a.hp).toBeLessThan(4);
    expect(b.hp).toBeGreaterThan(zoneScale('deep', 45).hp);
    expect(zoneScale('deep', 60).hp).toBeGreaterThan(b.hp); // 50층 뒤로도 멈추지 않는다
  });
});

describe('각성 보상', () => {
  it('봉인 세트는 3단계부터, 보통 보스 전리품에는 안 섞인다', () => {
    expect(sealedChance(2, false)).toBe(0);
    expect(sealedChance(3, false)).toBeGreaterThan(0);
    expect(sealedChance(2, true)).toBe(0.5);
    const rng = seededRng(5);
    for (let i = 0; i < 1500; i++) expect(BASE_BY_ID[makeItem(8, rng, { allowBoss: true }).base].sealed).toBeFalsy();
  });

  it('봉인 세트 효과: 2세트 궁극기 · 폭발 피해, 3세트 파동', () => {
    const two = buildFx([item('seal_blade'), item('seal_plate')], newEmber());
    expect(two.techPct).toBeCloseTo(0.25);
    expect(two.sealWave).toBe(false);
    expect(buildFx([item('seal_axe'), item('seal_plate'), item('seal_core')], newEmber()).sealWave).toBe(true);
  });

  it('고유 기술: 그 보스 3단계를 잡아야 열리고, 그 무기를 들 때만', () => {
    const aw = newAwaken();
    onBossKill(aw, 'dragon', 0);
    expect(sigOf('wyrm_staff', aw)).toMatchObject({ tech: 'sigwyrm', open: false });
    for (const lv of [1, 2, 3]) onBossKill(aw, 'dragon', lv);
    expect(sigOf('wyrm_staff', aw)?.open).toBe(true);
    expect(sigOf('chief_greatblade', aw)?.open).toBe(false);
    expect(sigOf('iron_sword', aw)).toBeNull();
    expect(sigOf('seal_blade', aw)).toBeNull();
    const st = newTechState();
    st.sigUlt = true;
    expect(activeUlt(st, 'staff', 60, 'sigwyrm')).toBe('sigwyrm');
    expect(activeUlt(st, 'staff', 60, null)).toBe('meteor');
    pickUlt(st, 'thunder', 60);
    expect(activeUlt(st, 'staff', 60, 'sigwyrm')).toBe('thunder');
  });

  it('각성한 세트 조각: 초반 보스 무기도 용 무기만큼 세지고, 저장에 남는다', () => {
    const plain = item('chief_greatblade');
    const awk = { ...plain, awk: true };
    const wyrm = itemStats(item('wyrm_fang')).atk!;
    expect(itemStats(plain).atk! / wyrm).toBeLessThan(0.4);
    for (const b of ['chief_greatblade', 'heartstone_blade']) expect(itemStats({ ...item(b), awk: true }).atk! / wyrm).toBeGreaterThan(0.9);
    expect(itemName(awk)).toContain('각성한');
    const s = newSave();
    s.inventory.push(awk, { ...item('iron_sword'), awk: true });
    const inv = importCode(exportCode(s))!.inventory;
    expect(inv[0].awk).toBe(true);
    expect(inv[1].awk).toBeUndefined(); // 보통 장비는 각성할 수 없다
  });

  it('칭호는 기록에서 계산하고, 얻지 않은 칭호는 저장에서 지운다', () => {
    const s = newSave();
    expect(earnedTitles(s)).toEqual([]);
    s.flags.dragonDefeated = true;
    onBossKill(s.awaken, 'dragon', 0);
    for (let i = 1; i <= 5; i++) onBossKill(s.awaken, 'chief', i);
    expect(earnedTitles(s)).toEqual(['knight', 'chief5']);
    s.title = 'chief5';
    s.techs.sigUlt = true;
    s.inventory.push(item('seal_core'));
    const back = importCode(exportCode(s))!;
    expect(back.title).toBe('chief5');
    expect(back.techs.sigUlt).toBe(true);
    expect(back.awaken).toEqual(s.awaken);
    expect(back.inventory.some((i) => i.base === 'seal_core')).toBe(true);
    s.title = 'all10';
    expect(importCode(exportCode(s))!.title).toBe('');
  });
});
