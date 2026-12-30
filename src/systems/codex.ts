/**
 * 도감 (순수 함수): 잡은 몬스터 종류와 손에 넣은 장비 종류를 기록한다.
 * 채울수록 소소한 영구 보너스 → 수집 자체가 성장으로 이어지게.
 */
import { GIANT_DEFS } from '../data/giants';
import { BASE_BY_ID, ITEM_BASES } from '../data/items';

export interface Codex {
  /** 몬스터 종류별 처치 수 */
  kills: Record<string, number>;
  /** 손에 넣은 장비 기본형 id */
  items: string[];
}

export interface CodexMonster {
  kind: string;
  name: string;
  where: string;
  boss?: boolean;
}

export const CODEX_MONSTERS: CodexMonster[] = [
  { kind: 'slime', name: '슬라임', where: '변경 초원' },
  { kind: 'goblin', name: '고블린', where: '변경 초원 · 초소 지하' },
  { kind: 'bat', name: '박쥐', where: '버려진 광산 · 시련의 굴' },
  { kind: 'elite', name: '고블린 정예', where: '초소 지하 · 시련의 굴' },
  { kind: 'goldslime', name: '황금 슬라임', where: '어디서나 (드묾)' },
  { kind: 'treasure', name: '보물 고블린', where: '사냥터 (드묾)' },
  { kind: 'wolf', name: '늑대', where: '검은 숲' },
  { kind: 'slinger', name: '고블린 투석병', where: '검은 숲' },
  { kind: 'skeleton', name: '해골 병사', where: '버려진 광산' },
  { kind: 'kobold', name: '코볼트 광부', where: '버려진 광산' },
  { kind: 'toad', name: '독두꺼비', where: '안개 늪' },
  { kind: 'witch', name: '늪 마녀', where: '안개 늪' },
  { kind: 'spirit', name: '화염 정령', where: '잿불 화산' },
  { kind: 'drake', name: '드레이크', where: '잿불 화산' },
  { kind: 'fox', name: '눈여우', where: '얼어붙은 호수' },
  { kind: 'bear', name: '서리 곰', where: '얼어붙은 호수' },
  { kind: 'chief', name: '고블린 족장', where: '초소 지하', boss: true },
  { kind: 'bigwolf', name: '거대 늑대', where: '늑대 굴', boss: true },
  { kind: 'golem', name: '광산의 골렘', where: '무쇠 채굴장', boss: true },
  { kind: 'hydra', name: '늪의 히드라', where: '히드라의 둥지', boss: true },
  { kind: 'dragon', name: '흑요 드래곤', where: '용의 둥지', boss: true },
  { kind: 'stag', name: '서리뿔 큰사슴', where: '큰사슴의 벌판', boss: true },
  { kind: 'vice', name: '얼어붙은 부단장', where: '북쪽 망루', boss: true },
  { kind: 'nameless', name: '이름 없는 겨울', where: '겨울의 왕좌', boss: true },
  ...GIANT_DEFS.map((d) => ({ kind: d.kind, name: d.name, where: d.where, boss: true })),
];
const KINDS = new Set(CODEX_MONSTERS.map((m) => m.kind));

/** 이만큼 잡으면 도감에 ★ (보스는 1번) */
export const CODEX_MASTER_KILLS = 100;

export function newCodex(): Codex {
  return { kills: {}, items: [] };
}

/** 처치 기록. 처음 잡은 종류면 true */
export function recordKill(c: Codex, kind: string): boolean {
  if (!KINDS.has(kind)) return false;
  const first = !c.kills[kind];
  c.kills[kind] = (c.kills[kind] ?? 0) + 1;
  return first;
}

/** 장비 기록. 처음 얻은 장비면 true */
export function recordItem(c: Codex, baseId: string): boolean {
  if (!BASE_BY_ID[baseId] || c.items.includes(baseId)) return false;
  c.items.push(baseId);
  return true;
}

export interface CodexBonus {
  atkPct: number;
  hpPct: number;
  monsters: number;
  monstersTotal: number;
  items: number;
  itemsTotal: number;
}

/** 체력 +1% 를 주는 장비 종류 수 */
export const CODEX_ITEM_STEP = 8;

/** 몬스터 한 종류마다 공격력 +0.5%, 장비 8종마다 체력 +1% */
export function codexBonus(c: Codex): CodexBonus {
  const monsters = CODEX_MONSTERS.filter((m) => (c.kills[m.kind] ?? 0) > 0).length;
  const items = c.items.length;
  return {
    atkPct: monsters * 0.005,
    hpPct: Math.floor(items / CODEX_ITEM_STEP) * 0.01,
    monsters,
    monstersTotal: CODEX_MONSTERS.length,
    items,
    itemsTotal: ITEM_BASES.length,
  };
}

export function sanitizeCodex(raw: unknown): Codex {
  const out = newCodex();
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  const k = (r.kills ?? {}) as Record<string, unknown>;
  for (const kind of KINDS) {
    const v = k[kind];
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) out.kills[kind] = Math.min(1e9, Math.floor(v));
  }
  if (Array.isArray(r.items)) out.items = [...new Set(r.items.filter((i): i is string => typeof i === 'string' && !!BASE_BY_ID[i]))];
  return out;
}
