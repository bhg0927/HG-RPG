/**
 * 이동 편의 (순수 함수): 요새의 길잡이 돌(가본 지역으로 바로 이동)과 귀환 문(요새 → 떠났던 자리).
 */
import { TILE } from '../config';
import { findChar, MAPS, type ExitDef, type FixedMapId, type MapId } from '../data/maps';

/** 길잡이 돌에 나오는 지역 (이야기 순서) */
export const WAYPOINT_IDS: FixedMapId[] = ['field', 'dungeon', 'forest', 'den', 'mine', 'quarry', 'swamp', 'lair', 'volcano', 'peak', 'pass', 'antler', 'lake', 'watch', 'throne'];

/** 시련의 굴은 1층과 5층마다 바로 갈 수 있다 */
export const DEEP_WAYPOINT_STEP = 5;

/** 귀환 문: 요새로 돌아오기 전에 있던 자리 */
export interface PortalSave {
  map: MapId;
  depth?: number;
  x: number;
  y: number;
  /** 넓은 지도의 판 (지도가 바뀌면 옛 자리를 쓰지 않는다) */
  rev?: number;
}

/** 다른 지도에서 이 지도로 들어올 때 서는 자리 (출구 정의에서 찾는다) */
export function entryArrive(id: FixedMapId): string {
  for (const m of Object.values(MAPS)) {
    for (const ex of Object.values(m.exits)) if (ex.to === id) return ex.arrive;
  }
  return 'a';
}

/** 가본 지역 기록이 없던 예전 저장: 진행 깃발로 짐작해 채운다 */
export function visitedFromFlags(f: Record<string, boolean>): FixedMapId[] {
  const out: FixedMapId[] = [];
  const add = (id: FixedMapId, ok: boolean) => ok && out.push(id);
  add('field', f.introSeen || f.chiefDefeated);
  add('dungeon', f.dungeonVisited || f.chiefDefeated);
  add('forest', f.forestVisited || f.wolfDefeated);
  add('den', f.wolfDefeated);
  add('mine', f.mineVisited || f.golemDefeated);
  add('quarry', f.golemDefeated);
  add('swamp', f.swampVisited || f.hydraDefeated);
  add('lair', f.hydraDefeated);
  add('volcano', f.volcanoVisited || f.dragonDefeated);
  add('peak', f.dragonDefeated);
  add('antler', f.stagDefeated);
  add('watch', f.viceDefeated);
  add('throne', f.namelessDefeated);
  return out;
}

export function sanitizeVisited(raw: unknown): FixedMapId[] {
  if (!Array.isArray(raw)) return [];
  const ok = new Set<string>(WAYPOINT_IDS);
  return [...new Set(raw.filter((v): v is FixedMapId => typeof v === 'string' && ok.has(v)))];
}

export function sanitizePortal(raw: unknown): PortalSave | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const map = r.map;
  if (typeof map !== 'string' || map === 'town' || !(map === 'deep' || map in MAPS)) return null;
  const x = Number(r.x);
  const y = Number(r.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const depth = map === 'deep' ? Math.max(1, Math.min(999, Math.floor(Number(r.depth) || 1))) : undefined;
  const open = map === 'deep' ? undefined : MAPS[map as FixedMapId].open;
  if (open) {
    // 지도가 넓어지거나 바뀌기 전에 저장한 자리는 입구로
    const a = findChar(MAPS[map as FixedMapId], 'a')!;
    const at = r.rev === open.rev ? { x, y } : { x: a.tx * TILE + TILE / 2, y: a.ty * TILE + TILE / 2 };
    return { map: map as MapId, ...at, rev: open.rev };
  }
  return depth ? { map: map as MapId, depth, x, y } : { map: map as MapId, x, y };
}

/** 시련의 굴에서 바로 갈 수 있는 층 */
export function deepWaypoints(deepest: number): number[] {
  if (deepest < 1) return [];
  const out = [1];
  for (let d = DEEP_WAYPOINT_STEP; d <= deepest; d += DEEP_WAYPOINT_STEP) out.push(d);
  return out;
}

/** 이 지도에서 귀환할 수 있나 (요새 안에서는 안 됨) */
export function canRecall(map: MapId, safe?: boolean): boolean {
  return map !== 'town' && !safe;
}

/** 받침에 맞는 목적격 조사 (족장을 · 늑대를) */
export function eulReul(word: string): string {
  const c = word.charCodeAt(word.length - 1) - 0xac00;
  return word + (c >= 0 && c < 11172 && c % 28 !== 0 ? '을' : '를');
}

const BOSS_OF_FLAG: Record<NonNullable<ExitDef['requires']>, string> = {
  chiefDefeated: '고블린 족장',
  wolfDefeated: '거대 늑대',
  golemDefeated: '광산의 골렘',
  hydraDefeated: '늪의 히드라',
  dragonDefeated: '흑요 드래곤',
  stagDefeated: '서리뿔 큰사슴',
  viceDefeated: '얼어붙은 부단장',
};

/** 막힌 출구가 어떻게 막혀 있나 */
export function blockedLook(to: MapId): string {
  return to === 'forest'
      ? '길을 막은 가시덤불'
      : to === 'swamp'
        ? '불어난 물에 잠긴 길'
        : to === 'volcano'
          ? '길을 막은 들끓는 용암'
          : to === 'mine'
            ? '막혀 버린 무너진 갱도 입구'
            : to === 'pass'
              ? '오래전에 무너진 산길'
              : to === 'lake'
                ? '큰사슴이 지키는 북쪽 길'
                : to === 'throne'
                  ? '부단장이 막고 선 북쪽 길'
              : '길을 막은 무너진 돌무더기';
}

/** 아직 막힌 출구에 닿았을 때 안내 문구 (어느 보스를 잡아야 열리는지) */
export function lockedExitHint(exit: ExitDef): string {
  const what = blockedLook(exit.to);
  return exit.requires ? `${what}. (${eulReul(BOSS_OF_FLAG[exit.requires])} 쓰러뜨리면 열림 · 메뉴 → 수첩)` : `${what}.`;
}
