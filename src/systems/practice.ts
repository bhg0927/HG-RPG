/**
 * 훈련장 3단계: 잡아 본 우두머리와 연습 (순수 함수).
 * 보상 · 처치 기록 · 각성 단계 · 잃는 골드가 없고, 쓴 물약과 궁극기 대기시간도 끝나면 되돌린다.
 */
import type { FixedMapId, MapDef } from '../data/maps';
import { MAPS } from '../data/maps';
import { type AwakenState, BOSSES, type BossId, maxPick } from './awaken';

export interface Practice {
  id: BossId;
  /** 각성 단계 (0 = 이야기에서 만난 모습) */
  lv: number;
}

/** 어느 지도에서 싸우고 어디에 서나 (칸). 족장은 철창이 닫힌 마지막 방 안에서 바로 시작한다 */
const ARENA: Record<BossId, { map: FixedMapId; at?: { x: number; y: number } }> = {
  chief: { map: 'dungeon', at: { x: 8.5, y: 26.8 } },
  bigwolf: { map: 'den' },
  golem: { map: 'quarry' },
  hydra: { map: 'lair' },
  dragon: { map: 'peak' },
  stag: { map: 'antler' },
  vice: { map: 'watch' },
  nameless: { map: 'throne' },
};
const FLAG = { chief: 'chiefDefeated', bigwolf: 'wolfDefeated', golem: 'golemDefeated', hydra: 'hydraDefeated', dragon: 'dragonDefeated', stag: 'stagDefeated', vice: 'viceDefeated', nameless: 'namelessDefeated' } as const;

export const arenaOf = (id: BossId) => ARENA[id];

/** 연습하는 지도: 같은 방이지만 나가는 길은 모두 요새로 */
export function practiceMap(id: BossId): MapDef {
  const m = MAPS[ARENA[id].map];
  return { ...m, name: `연습 · ${m.name}`, exits: Object.fromEntries(Object.keys(m.exits).map((k) => [k, { to: 'town' as const, arrive: 'a' }])) };
}

/** 연습할 수 있는 우두머리와 고를 수 있는 가장 높은 단계 */
export function practiceList(s: { flags: Record<string, boolean>; awaken: AwakenState }): { id: BossId; max: number }[] {
  return BOSSES.filter((b) => s.flags[FLAG[b.id]]).map((b) => ({ id: b.id, max: maxPick(s.awaken[b.id]) }));
}
