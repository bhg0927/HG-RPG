/**
 * 어느 지도에 누가 나오나 (순수 함수). 몬스터를 두는 일과, 그 지도에 필요한 그림만 불러오는 일이 같은 표를 쓴다.
 */
import type { BossId } from '../systems/awaken';
import type { MapDef } from './maps';
import type { MercId } from './mercs';
import { NIGHT_FOES, VARIANTS, type VariantId } from './variants';

export type NormalKind = 'slime' | 'goblin' | 'bat' | 'wolf' | 'slinger' | 'skeleton' | 'kobold' | 'toad' | 'witch' | 'spirit' | 'drake' | 'fox' | 'bear';

/** 방에서 기다리는 우두머리. 긴 겨울의 셋은 9단계 전리품을 주고 레벨 80으로 각성한다 */
export type LairBoss = BossId;

/** 지도 글자 → 몬스터 */
export const FOE_CHARS: Record<string, NormalKind> = { s: 'slime', g: 'goblin', b: 'bat', f: 'wolf', k: 'slinger', z: 'skeleton', o: 'kobold', t: 'toad', m: 'witch', i: 'spirit', y: 'drake' };

/** 지도 글자 → 보스 */
export const BOSS_CHARS: Record<string, LairBoss> = { C: 'chief', A: 'bigwolf', L: 'golem', V: 'hydra', D: 'dragon', l: 'stag', ';': 'vice', '?': 'nameless' };

/** 보스가 부르는 졸개 */
export const MINIONS: Record<LairBoss, NormalKind[]> = {
  chief: ['goblin', 'goblin', 'slime'],
  bigwolf: ['wolf', 'wolf', 'wolf'],
  golem: ['skeleton', 'kobold', 'skeleton'],
  hydra: ['toad', 'toad', 'toad'],
  dragon: ['drake', 'spirit', 'drake'],
  stag: ['wolf', 'wolf', 'wolf'],
  vice: ['skeleton', 'skeleton', 'skeleton'],
  nameless: ['wolf', 'skeleton', 'wolf'],
};

/** 지역에 들어갈 때만 올리는 큰 그림: 파일 이름 → 한 칸 크기 */
export const REGION_SHEETS: Record<string, [number, number]> = {
  chief: [192, 192],
  wolf: [64, 80],
  bigwolf: [184, 184],
  slinger: [64, 64],
  golem: [144, 144],
  skeleton: [128, 128],
  kobold: [128, 128],
  toad: [120, 144],
  witch: [128, 128],
  hydra: [192, 176],
  dragon: [280, 228],
  stag: [264, 264],
  vice: [248, 224],
  nameless: [192, 192],
  bear: [164, 144],
  oldbear: [164, 144],
  fox: [128, 96],
  moonwolf: [264, 264],
  crystalgiant: [272, 272],
  mirehydra: [192, 176],
  lavagiant: [272, 272],
  giant: [272, 272], // 거인의 터에 다가갈 때만 (scenes/world/giant.ts)
  drake: [104, 82],
  spirit: [64, 80],
  bat: [96, 96],
  'merc-archer': [96, 96],
  'merc-warden': [96, 96],
  'merc-healer': [96, 96],
  'merc-mage': [96, 96],
  'merc-lancer': [112, 112],
};

/** 이 지도에 나오는 모두 (보스가 부르는 졸개까지) */
export function castOf(map: Pick<MapDef, 'rows' | 'exits' | 'open'>): Set<NormalKind | LairBoss> {
  const out = new Set<NormalKind | LairBoss>();
  for (const ch of new Set(map.rows.join(''))) {
    if (map.exits[ch]) continue; // 출구 글자가 몬스터 글자와 겹쳐도 출구가 먼저
    if (FOE_CHARS[ch]) out.add(FOE_CHARS[ch]);
    const boss = BOSS_CHARS[ch];
    if (boss) for (const k of [boss, ...MINIONS[boss]]) out.add(k);
  }
  for (const s of map.open?.spawns ?? []) out.add(s.kind); // 넓은 지도는 몬스터 자리를 따로 적는다
  return out;
}

/** 이 지도에 나오는 변종 (갈라져 나오는 것까지) */
export function variantsOf(map: Pick<MapDef, 'open'> & { id?: string }): Set<VariantId> {
  const out = new Set<VariantId>();
  const add = (id?: VariantId) => {
    if (!id || out.has(id)) return;
    out.add(id);
    add(VARIANTS[id].split?.[1]);
  };
  for (const s of map.open?.spawns ?? []) add(s.variant);
  if (map.open && map.id) for (const id of NIGHT_FOES[map.id] ?? []) add(id);
  return out;
}

/** 이 지도에 필요한 큰 그림 */
export function sheetsFor(map: Pick<MapDef, 'rows' | 'exits' | 'safe' | 'open'>, party: MercId[]): string[] {
  const names: string[] = [...castOf(map)];
  for (const id of variantsOf(map)) names.push(VARIANTS[id].sheet ?? '');
  if (!map.safe) names.push(...party.map((id) => `merc-${id}`));
  return names.filter((n) => n in REGION_SHEETS);
}
