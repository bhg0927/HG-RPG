/**
 * 저장 데이터 형식, 검증, 저장 코드(내보내기/가져오기). 순수 함수 위주.
 */
import { canRise } from '../systems/items';
import { sanitizeWinter, type WinterSave } from '../systems/winter';
import { GIANT_DEFS } from '../data/giants';
import type { RegionId } from '../data/items';
import { ULT_FX, ULT_LEVEL2, ULTS } from '../data/ult';
import { SET_OF_BASE } from '../data/sets';
import { AWK_MULT, BASE_BY_ID, EXTRA_SLOTS, SLOT_LABEL, MAX_PLUS, AFFIXES, type Affix, OWN_RARITY, SLOT_AFFIXES, SLOTS, type Item, type Slot, type StatKey } from '../data/items';
import { MATERIAL_IDS, type MaterialId, MATERIALS, type Materials } from '../data/crafting';
import type { SkillRanks } from '../data/skills';
import type { Mastery } from '../systems/growth';
import { fitParty, newMercState, sanitizeMercs, type MercState } from '../systems/mercs';
import { recordItem, sanitizeCodex, type Codex } from '../systems/codex';
import { addExp, MAX_LEVEL } from '../systems/progression';
import { sanitizePortal, sanitizeVisited, visitedFromFlags, type PortalSave } from '../systems/travel';
import type { FixedMapId } from '../data/maps';
import { fitRanks, sanitizeRanks } from '../systems/skills';
import { legacyEmberExp, newEmber, sanitizeEmber, type EmberState } from '../systems/ember';
import { BOSS_IDS, newAwaken, sanitizeAwaken, type AwakenState } from '../systems/awaken';
import { sanitizeTitle } from '../systems/titles';
import { newTechState, sanitizeTechs, type TechState } from '../systems/techs';
import { sanitizeGemBag, socketCount, type GemBag } from '../systems/gems';
import { type DeepRun, sanitizeDeepRun } from '../systems/deepRun';
import { POWER_BY_ID, type PowerId } from '../data/powers';
import { makeItem, rollPower, seededRng } from '../systems/loot';
import { newQuestState, sanitizeQuests, type QuestState } from '../systems/quests';
import { type ExploreLog, sanitizeExplore } from '../systems/explore';
import { sanitizeBuff, sanitizeBuff2, type BuffId } from '../data/buffs';
import { newTown, rebuildRefund, sanitizeTown, type TownState } from '../systems/services';
import { newPeople, type PeopleState, sanitizePeople } from '../systems/people';
import { newStory, passedChapters, sanitizeStory, type StoryState } from '../systems/story';

export const SAVE_KEY = 'hg-rpg-save-v1';
export const SAVE_VERSION = 1;
/**
 * 밸런스 규칙 판. 2 = 만렙 60 · 지역 레벨 (v0.3), 4 = 장비 일곱 칸 (v0.4), 5 = 주력 기술 · 마나, 6 = 주력 룬 (v0.8).
 * 예전 판 저장은 불러올 때 한 번 옮긴다: 레벨은 그대로, 잔불 각인 포인트는 경험치로 돌려받는다.
 */
export const RULES_VERSION = 23;
/** 가방 칸 */
export const INVENTORY_MAX = 48;
/** 가방이 넘쳐도 버리지 않고 담아 두는 한계 (저장 검증과 같은 값) */
export const INVENTORY_HARD_MAX = 80;

export interface SaveData {
  v: number;
  level: number;
  exp: number;
  gold: number;
  potions: number;
  inventory: Item[];
  equip: Partial<Record<Slot, Item>>;
  flags: {
    introSeen: boolean;
    chiefDefeated: boolean;
    dungeonVisited: boolean;
    forestVisited: boolean;
    wolfDefeated: boolean;
    mineVisited: boolean;
    golemDefeated: boolean;
    swampVisited: boolean;
    staffFound: boolean;
    hydraDefeated: boolean;
    volcanoVisited: boolean;
    dragonDefeated: boolean;
    /** 서리뿔 큰사슴 (긴 겨울 1막) */
    stagDefeated: boolean;
    /** 얼어붙은 부단장 (긴 겨울 2막) */
    viceDefeated: boolean;
    /** 이름 없는 겨울 (긴 겨울 종막) */
    namelessDefeated: boolean;
  };
  shards: number;
  /** 스킬 트리 단계 */
  skills: SkillRanks;
  /** 특성을 공짜로 한 번 초기화할 수 있다 (특성이 바뀐 업데이트 뒤) */
  freeReset: boolean;
  /** 재료 개수 */
  materials: Materials;
  /** 시련의 굴 최고 층 */
  deepest: number;
  /** 시련의 굴에서 하던 도전 (없으면 null) */
  deep: DeepRun | null;
  /** 무기별 처치 수 (숙련도) */
  mastery: Mastery;
  /** 용병 */
  mercs: MercState;
  /** 도감 */
  codex: Codex;
  /** 가본 지역 (길잡이 돌) */
  visited: FixedMapId[];
  /** 귀환 문: 요새로 돌아오기 전 자리 */
  portal: PortalSave | null;
  /** 보석 주머니 */
  gems: GemBag;
  /** 잔불 각인 (만렙 이후 성장) */
  ember: EmberState;
  /** 보스별 각성 단계 (엔딩 뒤 재도전) */
  awaken: AwakenState;
  /** 달고 있는 칭호 ('' = 없음) */
  title: string;
  /** 전설 없이 떨어진 장비 수 */
  pity: number;
  /** 고른 주력 · 궁극기 · 룬 */
  techs: TechState;
  /** 밸런스 규칙 판 (RULES_VERSION) */
  rules: number;
  /** 규칙이 바뀌어 옮긴 내용 (불러온 뒤 한 번 알려 준다) */
  migrated: string;
  /** 모험 수첩에서 마지막으로 본 목표 (새 목표면 메뉴에 표시) */
  journalSeen: string;
  /** 의뢰 게시판 */
  quests: QuestState;
  /** 고른 버프 */
  buff: BuffId;
  /** 둘째 칸의 버프 (레벨 65부터, 없으면 '') */
  buff2: BuffId | '';
  /** 궁극기 남은 대기시간 (ms). 지도를 옮기거나 껐다 켜도 이어진다 */
  ultCd: number;
  stats: { kills: number; deaths: number; playMs: number; bestCombo: number; legendaries: number };
  settings: { autoAttack: boolean; vibrate: boolean; sfx: number; bgm: number; ignoreSilent: boolean; lowFx: boolean; nightLight: number; evenPlus: boolean };
  /** 넓은 지도의 탐험 기록 */
  explore: ExploreLog;
  /** 등장 연출을 길게 본 보스 */
  met: string[];
  /** 게임 속 시각 (ms, 처음부터 흐른 만큼) */
  clock: number;
  /** 모닥불에서 마지막으로 쉰 때 (플레이 시간) */
  restAt: number;
  /** 지역마다 「밤의 사냥꾼」을 마지막으로 잡은 날 */
  /** 긴 겨울: 살려 낸 화톳불 */
  winter: WinterSave;
  hunted: Partial<Record<RegionId, number>>;
  /** 지역마다 거인을 마지막으로 잡은 날 */
  giants: Partial<Record<RegionId, number>>;
  /** 거인의 심장석 */
  hearts: number;
  /** 요새: 최근에 판 장비 */
  town: TownState;
  /** 본 이야기 · 찾은 단서 · 촌장에게 한 대답 */
  story: StoryState;
  /** 구해 온 사람과 부탁 */
  people: PeopleState;
  savedAt: number;
}

export function newSave(): SaveData {
  return {
    v: SAVE_VERSION,
    level: 1,
    exp: 0,
    gold: 50,
    potions: 3,
    inventory: [],
    equip: {
      weapon: { uid: 'start-sword', base: 'rusty_sword', rarity: 0, tier: 0, affixes: [], plus: 0 },
      armor: { uid: 'start-armor', base: 'padded_armor', rarity: 0, tier: 0, affixes: [], plus: 0 },
    },
    flags: { introSeen: false, chiefDefeated: false, dungeonVisited: false, forestVisited: false, wolfDefeated: false, mineVisited: false, golemDefeated: false, swampVisited: false, staffFound: false, hydraDefeated: false, volcanoVisited: false, dragonDefeated: false, stagDefeated: false, viceDefeated: false, namelessDefeated: false },
    shards: 0,
    skills: {},
    freeReset: false,
    materials: {},
    deepest: 0,
    deep: null,
    mastery: {},
    mercs: newMercState(),
    codex: { kills: {}, items: ['rusty_sword', 'padded_armor'] },
    visited: [],
    portal: null,
    gems: {},
    ember: newEmber(),
    awaken: newAwaken(),
    title: '',
    pity: 0,
    techs: newTechState(),
    rules: RULES_VERSION,
    migrated: '',
    journalSeen: '',
    quests: newQuestState(),
    buff: 'cry',
    buff2: '',
    ultCd: 0,
    stats: { kills: 0, deaths: 0, playMs: 0, bestCombo: 0, legendaries: 0 },
    settings: { autoAttack: false, vibrate: true, sfx: 2, bgm: 1, ignoreSilent: false, lowFx: false, nightLight: 1, evenPlus: false },
    explore: {},
    met: [],
    clock: 0,
    restAt: 0,
    winter: { fires: [], lake: [], hard: false, asked: false, names: [] },
    hunted: {},
    giants: {},
    hearts: 0,
    town: newTown(),
    story: newStory(),
    people: newPeople(),
    savedAt: 0,
  };
}

const num = (v: unknown, def: number, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.floor(v))) : def;
const bool = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def);

/** 외부에서 온 아이템 검증. 이상하면 null */
export function sanitizeItem(raw: unknown): Item | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.base !== 'string' || !BASE_BY_ID[r.base]) return null;
  const uid = typeof r.uid === 'string' && /^[a-z0-9-]{1,40}$/i.test(r.uid) ? r.uid : null;
  if (!uid) return null;
  const affixes = Array.isArray(r.affixes)
    ? r.affixes
        .filter((a): a is { stat: StatKey; value: number } => !!a && typeof a === 'object' && (a as { stat: string }).stat in AFFIXES)
        .map((a) => ({ stat: a.stat, value: num(a.value, 0, 0, 999), own: (a as Affix).own === true }))
    : [];
  const rarity = num(r.rarity, 0, 0, 3) as Item['rarity'];
  const mine = affixes.find((a) => a.own && rarity >= OWN_RARITY && (SLOT_AFFIXES[BASE_BY_ID[r.base as string].slot].own as readonly StatKey[]).includes(a.stat));
  const item: Item = {
    uid,
    base: r.base,
    rarity,
    tier: num(r.tier, 0, 0, 12),
    affixes: [...affixes.filter((a) => a !== mine).slice(0, 3).map((a): Affix => ({ stat: a.stat, value: a.value })), ...(mine ? [{ stat: mine.stat, value: mine.value, own: true } as const] : [])],
    plus: num(r.plus, 0, 0, MAX_PLUS),
  };
  const slot = BASE_BY_ID[r.base].slot;
  const own = BASE_BY_ID[r.base].power;
  if (own) item.power = own;
  else if (item.rarity >= 3) {
    // 고유 효과가 생기기 전 전설: 부위에 맞는 효과를 하나 붙여 준다 (uid 로 정해서 매번 같게)
    const p = typeof r.power === 'string' && r.power in POWER_BY_ID && POWER_BY_ID[r.power as PowerId].slot === slot ? (r.power as PowerId) : null;
    item.power = p ?? rollPower(slot, uidRng(uid));
  }
  if (r.awk === true && AWK_MULT[BASE_BY_ID[r.base].tier] && SET_OF_BASE[r.base]) item.awk = true;
  if (r.up === true && canRise(item)) item.up = true;
  if (Array.isArray(r.gems)) {
    const gems = r.gems.filter((g): g is string => typeof g === 'string' && /^(ruby|sapphire|emerald|topaz)[1-5]$/.test(g)).slice(0, socketCount(item));
    if (gems.length) item.gems = gems;
  }
  return item;
}

function uidRng(uid: string) {
  let h = 2166136261;
  for (let i = 0; i < uid.length; i++) h = Math.imul(h ^ uid.charCodeAt(i), 16777619);
  let s = h >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 어떤 값이 와도 올바른 저장 데이터로 정리한다. 형식이 아예 아니면 null */
export function normalizeSave(raw: unknown): SaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.v !== SAVE_VERSION) return null;
  const d = newSave();
  d.level = num(r.level, 1, 1, MAX_LEVEL);
  d.exp = num(r.exp, 0, 0, 1e9);
  d.gold = num(r.gold, 0, 0, 1e9);
  d.potions = num(r.potions, 0, 0, 99);
  d.inventory = Array.isArray(r.inventory) ? r.inventory.map(sanitizeItem).filter((i): i is Item => i !== null).slice(0, INVENTORY_HARD_MAX) : [];
  d.equip = {};
  const eq = (r.equip ?? {}) as Record<string, unknown>;
  for (const slot of SLOTS) {
    const item = sanitizeItem(eq[slot]);
    if (item && BASE_BY_ID[item.base].slot === slot) d.equip[slot] = item;
  }
  const f = (r.flags ?? {}) as Record<string, unknown>;
  d.flags = {
    introSeen: bool(f.introSeen, false),
    chiefDefeated: bool(f.chiefDefeated, false),
    dungeonVisited: bool(f.dungeonVisited, false),
    forestVisited: bool(f.forestVisited, false),
    wolfDefeated: bool(f.wolfDefeated, false),
    mineVisited: bool(f.mineVisited, false),
    golemDefeated: bool(f.golemDefeated, false),
    swampVisited: bool(f.swampVisited, false),
    staffFound: bool(f.staffFound, false),
    hydraDefeated: bool(f.hydraDefeated, false),
    volcanoVisited: bool(f.volcanoVisited, false),
    dragonDefeated: bool(f.dragonDefeated, false),
    stagDefeated: bool(f.dragonDefeated, false) && bool(f.stagDefeated, false),
    viceDefeated: bool(f.dragonDefeated, false) && bool(f.stagDefeated, false) && bool(f.viceDefeated, false),
    namelessDefeated: ['dragonDefeated', 'stagDefeated', 'viceDefeated', 'namelessDefeated'].every((k) => bool(f[k], false)),
  };
  d.mercs = sanitizeMercs(r.mercs, sanitizeItem);
  fitParty(d.mercs, d.level);
  d.codex = sanitizeCodex(r.codex);
  // 도감이 생기기 전 저장: 지금 가진 장비로 채운다
  if (!r.codex) for (const it of [...d.inventory, ...Object.values(d.equip)]) if (it) recordItem(d.codex, it.base);
  d.visited = r.visited === undefined ? visitedFromFlags(d.flags) : sanitizeVisited(r.visited);
  d.portal = sanitizePortal(r.portal);
  d.shards = num(r.shards, 0, 0, 99);
  d.skills = fitRanks(d.level, sanitizeRanks(r.skills));
  d.gems = sanitizeGemBag(r.gems);
  d.ember = sanitizeEmber(r.ember);
  d.awaken = sanitizeAwaken(r.awaken, d.flags.dragonDefeated, d.flags.namelessDefeated);
  d.pity = num(r.pity, 0, 0, 999);
  d.techs = sanitizeTechs(r.techs);
  d.rules = num(r.rules, 1, 1, RULES_VERSION);
  d.migrated = typeof r.migrated === 'string' ? r.migrated.slice(0, 6600) : '';
  if (d.rules < 2) migrateRules2(d);
  if (d.rules < 3) migrateRules3(d);
  if (d.rules < 4) migrateRules4(d);
  if (d.rules < 5) migrateRules5(d);
  if (d.rules < 6) migrateRules6(d);
  d.freeReset = r.freeReset === true;
  if (d.rules < 7) migrateRules7(d);
  if (d.rules < 8) migrateRules8(d);
  if (d.rules < 9) migrateRules9(d);
  d.town = sanitizeTown(r.town, sanitizeItem);
  d.story = sanitizeStory(r.story, d.flags);
  d.people = sanitizePeople(r.people);
  d.winter = sanitizeWinter(r.winter, d.flags);
  if (d.rules < 11) migrateRules11(d);
  if (d.rules < 13) migrateRules13(d);
  if (d.rules < 14) migrateRules14(d);
  if (d.rules < 15) migrateRules15(d);
  if (d.rules < 16) migrateRules16(d);
  if (d.rules < 17) migrateRules17(d);
  if (d.rules < 18) migrateRules18(d);
  d.journalSeen = typeof r.journalSeen === 'string' && /^[a-z]{1,20}$/.test(r.journalSeen) ? r.journalSeen : '';
  d.quests = sanitizeQuests(r.quests);
  d.buff = sanitizeBuff(r.buff, r.aux);
  d.buff2 = sanitizeBuff2(r.buff2);
  d.ultCd = num(r.ultCd, 0, 0, ULT_FX.cooldownMs);
  const mats = (r.materials ?? {}) as Record<string, unknown>;
  d.materials = {};
  for (const m of MATERIAL_IDS) {
    const n = num(mats[m], 0, 0, 999);
    if (n > 0) d.materials[m] = n;
  }
  if (d.rules < 19) migrateRules19(d, r.town); // 재료를 읽은 뒤에 돌려준다
  if (d.rules < 20) migrateRules20(d);
  if (d.rules < 21) migrateRules21(d);
  if (d.rules < 22) migrateRules22(d);
  if (d.rules < 23) migrateRules23(d);
  d.deepest = num(r.deepest, 0, 0, 999);
  d.deep = sanitizeDeepRun(r.deep, d.deepest);
  const ms = (r.mastery ?? {}) as Record<string, unknown>;
  d.mastery = {};
  for (const w of ['sword', 'axe', 'staff'] as const) {
    const n = num(ms[w], 0, 0, 1e9);
    if (n > 0) d.mastery[w] = n;
  }
  const s = (r.stats ?? {}) as Record<string, unknown>;
  d.stats = {
    kills: num(s.kills, 0, 0, 1e9),
    deaths: num(s.deaths, 0, 0, 1e9),
    playMs: num(s.playMs, 0, 0, 1e12),
    bestCombo: num(s.bestCombo, 0, 0, 1e9),
    legendaries: num(s.legendaries, 0, 0, 1e9),
  };
  const st = (r.settings ?? {}) as Record<string, unknown>;
  d.settings = { evenPlus: bool(st.evenPlus, false), autoAttack: bool(st.autoAttack, false), vibrate: bool(st.vibrate, true), sfx: num(st.sfx, 2, 0, 3), bgm: num(st.bgm, 1, 0, 3), ignoreSilent: bool(st.ignoreSilent, false), lowFx: bool(st.lowFx, false), nightLight: num(st.nightLight, 1, 0, 2) };
  d.explore = sanitizeExplore(r.explore);
  d.met = Array.isArray(r.met) ? [...BOSS_IDS, ...GIANT_DEFS.map((g) => g.kind)].filter((b) => (r.met as unknown[]).includes(b)) : [];
  d.clock = num(r.clock, 0, 0, 1e12);
  d.restAt = num(r.restAt, 0, 0, d.stats.playMs);
  const hunted = (r.hunted ?? {}) as Record<string, unknown>;
  for (const k of ['field', 'forest', 'swamp', 'volcano'] as const) {
    const n = num(hunted[k], -1, -1, 1e9);
    if (n >= 0) d.hunted[k] = n;
  }
  const giants = (r.giants ?? {}) as Record<string, unknown>;
  for (const k of ['field', 'forest', 'mine', 'swamp', 'volcano'] as const) {
    const n = num(giants[k], -1, -1, 1e9);
    if (n >= 0) d.giants[k] = n;
  }
  d.title = sanitizeTitle(r.title, d); // 칭호 조건이 보는 기록(사냥 · 거인 등)을 모두 읽은 뒤에
  d.hearts = num(r.hearts, 0, 0, 999);
  d.savedAt = num(r.savedAt, 0, 0, 1e15);
  return d;
}

/** 만렙 40 → 60: 잔불 각인 포인트를 경험치로 돌려받는다 */
function migrateRules2(d: SaveData) {
  const refund = legacyEmberExp(d.ember);
  const before = d.level;
  if (refund > 0) {
    const r = addExp(d.level, d.exp, refund);
    d.level = r.level;
    d.exp = r.exp;
  }
  const pts = d.ember.earned;
  d.ember = newEmber();
  d.skills = fitRanks(d.level, d.skills);
  d.rules = 2;
  d.migrated =
    '성장 규칙 변경 (만렙 40 → 60).\n\n' +
    '■ 지역마다 몬스터 레벨 추가. 나보다 레벨이 높은 곳은 버겁고, 레벨을 올리면 수월.\n' +
    '■ 잔불 각인은 이제 60레벨부터 해금.' +
    (pts > 0 ? `\n■ 모아 둔 각인 ${pts}점은 경험치로 환급: 레벨 ${before} → ${d.level}` : '') +
    '\n■ 회차 폐지. 드래곤을 잡으면 보스마다 단계를 올리는 「각성」으로 대체.\n■ 보스와 몬스터 강화. 막히면 레벨 상승이나 장비 교체 권장.';
}

/** 공격 속도 조정 · 필살기 추가 안내 */
function migrateRules3(d: SaveData) {
  d.rules = 3;
  const text =
    '■ 공격이 조금 느려진 대신 한 방이 강해짐. 공격 속도 보너스는 서로 더하는 방식, 최대 기본의 1.6배.\n' +
    `■ 필살기 추가 (레벨 ${ULT_FX.level}부터). 화면의 적을 한꺼번에 쓸어버리는 기술.`;
  d.migrated = d.migrated ? `${d.migrated}\n\n${text}` : text;
}

/** 장비 일곱 칸: 옵션 수치를 절반으로, 새 칸은 진행도에 맞는 장비로 채워 준다 */
function migrateRules4(d: SaveData) {
  for (const it of [...d.inventory, ...Object.values(d.equip), ...Object.values(d.mercs.gear)]) {
    if (it) it.affixes = it.affixes.map((a) => ({ ...a, value: Math.max(1, Math.round(a.value / 2)) }));
  }
  const f = d.flags;
  const tier = f.dragonDefeated ? 8 : f.hydraDefeated ? 7 : f.golemDefeated ? 6 : f.wolfDefeated ? 5 : f.chiefDefeated ? 4 : f.dungeonVisited ? 2 : 1;
  // 쓰던 장비만큼 강화된 것으로 (무기 · 갑옷 · 장신구의 평균, 최대 +8)
  const old = [d.equip.weapon, d.equip.armor, d.equip.accessory];
  const plus = Math.min(8, Math.round(old.reduce((s, i) => s + (i?.plus ?? 0), 0) / old.length));
  // 저장을 여러 번 읽어도 같은 장비가 나오게 난수를 고정한다
  const rng = seededRng(400 + tier);
  for (const slot of EXTRA_SLOTS) {
    if (d.equip[slot]) continue;
    const it: Item = { ...makeItem(tier, rng, { slot, rarity: 2 }), uid: `gift4-${slot}`, plus };
    d.equip[slot] = it;
    recordItem(d.codex, it.base);
  }
  d.rules = 4;
  const text =
    `■ 장비 칸 넷 추가: ${EXTRA_SLOTS.map((s) => SLOT_LABEL[s]).join(' · ')}. 지금 진행도에 맞는 희귀 장비를 하나씩 장착 완료.\n` +
    '■ 칸이 는 만큼 옵션과 보석 하나하나의 수치는 절반, 몬스터와 보스는 강화. 무기 · 갑옷 · 장신구의 기본 능력치는 그대로.\n' +
    '■ 치명타가 상한(60%)을 넘으면 넘친 만큼의 절반이 치명타 피해로 전환.\n' +
    `■ 가방이 ${INVENTORY_MAX}칸으로 확장, 대장간에서 강화 단계를 다른 장비로 이전 가능.`;
  d.migrated = d.migrated ? `${d.migrated}\n\n${text}` : text;
}

/** 주력 기술 · 마나 안내 (고른 기술 · 룬은 특수 기술에 그대로) */
function migrateRules5(d: SaveData) {
  d.rules = 5;
  const text =
    '■ 공격 버튼에 「주력 기술」 등록 가능. 메뉴 → 스킬 → 기술에서 선택, 누르고 있으면 평타처럼 연속 발동. 고르지 않으면 지금처럼 평타.\n' +
    '■ 주력 기술은 마나 소모. 바닥나면 같은 버튼에서 평타로 마나 회복, 차면 다시 주력 기술.\n' +
    '■ 장비에 마나 옵션 넷(최대 · 초당 회복 · 적중 시 · 처치 시) 추가, 모든 반지에 마나 회복 부여. 옵션은 대장간 재련으로 변경 가능.\n' +
    '■ 전에 쓰던 무기 기술은 「특수 기술」로 이름만 변경. 특성 「기술 강화」가 일부 기술에만 듣던 오류 수정.';
  d.migrated = d.migrated ? `${d.migrated}\n\n${text}` : text;
}

/** 구해 오는 사람들: 하던 저장도 처음부터 (놓친 것 없음). 12판은 초원의 두 사람만 있었다 */
function migrateRules13(d: SaveData) {
  const text =
    d.rules < 12
      ? '■ 다섯 지역에 도움을 기다리는 사람이 둘씩, 모두 열 명. 구하면 요새에 살면서 부탁을 의뢰 (메뉴 → 수첩의 「사람과 부탁」). 구하지 않아도 끝까지 진행 가능.'
      : '■ 검은 숲 · 광산 · 늪 · 화산에도 구할 사람 둘씩 추가 (메뉴 → 수첩의 「사람과 부탁」). 초원에서 구한 사람은 그대로.';
  d.rules = 13;
  d.migrated = d.migrated ? `${d.migrated}\n\n${text}` : text;
}

/** 스킬 버튼을 셋으로: 특수 기술을 없애고 보조 기술은 버프가 된다 (옮기는 것은 sanitizeBuff) */
function migrateRules14(d: SaveData) {
  d.rules = 14;
  d.freeReset ||= Object.keys(d.skills).length > 0;
  const text =
    '■ 스킬 버튼 셋으로 개편: 주공격 · 버프 · 궁극기. 특수 기술 버튼 폐지.\n' +
    '■ 보조 기술은 버프로 전환. 돌진 베기는 「질풍」, 화염병은 「원소 부여」로 변경. 아직 레벨이 모자라면 「전투 함성」 발동.\n' +
    `■ 필살기는 「궁극기」로 이름이 바뀌고 대기시간이 ${ULT_FX.cooldownMs / 1000}초로 단축. 보스에게는 한 번에 최대 체력의 ${Math.round(ULTS.blades.cap * 100)}%까지 적용.\n` +
    `■ 레벨 ${ULT_LEVEL2}에 무기마다 둘째 궁극기 해금. 한 적에게 몰아쳐 보스에게 강력. 보스 무기의 고유 기술은 그 무기의 궁극기로 전환, 특수 기술에 끼운 룬은 궁극기에 적용.\n` +
    '■ 머리 위 칸이 다 찬 적은 묵직한 한 방에 폭발. 버프가 켜져 있으면 훨씬 세게, 궁극기는 맞은 적을 모두 폭발.\n' +
    '■ 특성 「연계」 갈래가 「버프 · 궁극」으로 변경. 찍어 둔 특성은 그대로 새 효과로 전환, 특성 초기화 한 번 무료.\n' +
    '■ 장비 옵션 25종으로 확장, 부위마다 다른 구성 (장갑은 때리는 힘, 신발은 구르기, 투구는 버프, 반지는 궁극기). 희귀 · 전설에는 부위 전용 옵션 한 줄 추가. 가진 장비의 옵션은 그대로, 대장간에서 재련하면 새 옵션 등장. 한 줄을 잠그고 나머지만 다시 뽑기 가능.';
  d.migrated = d.migrated ? `${d.migrated}\n\n${text}` : text;
}

/** 룬 다변화 1단계: 묶음마다 하나 (겹친 것은 sanitizeMainRunes 가 앞 칸만 남긴다) */
function migrateRules15(d: SaveData) {
  d.rules = 15;
  const text =
    '■ 룬을 힘 · 모양 · 속성 · 도움 네 묶음으로 구분. 주공격에는 묶음마다 하나씩만 장착 가능. 겹치게 끼운 룬은 앞 칸만 남기고 빠졌고, 빠진 룬은 가방에 그대로 보관.\n' +
    '■ 새 룬 5종: 마력 · 저격 · 핏빛 · 경쾌 · 기세. 룬 등급 이름은 장비처럼 일반 · 고급 · 희귀로 변경. 위력 · 불길은 조금 강해지고 희귀 맹독은 조금 약해짐.\n' +
    '■ 지역마다 잘 나오는 룬이 따로 있음 (지도에 표시). 같은 등급의 남는 룬 5개는 원하는 룬 하나로 교환 가능. 메뉴 → 스킬 → 룬.';
  d.migrated = d.migrated ? `${d.migrated}\n\n${text}` : text;
}

/** 룬 다변화 2단계: 새 룬만 는다 */
function migrateRules16(d: SaveData) {
  d.rules = 16;
  const text = '■ 새 룬 4종: 충전(쉬었다 치면 강한 한 방) · 위성(몸을 도는 구슬) · 장판(맞은 자리에 남는 피해) · 수호(맞히면 피해 감소). 지역마다 잘 나오는 룬도 조금 변경.';
  d.migrated = d.migrated ? `${d.migrated}\n\n${text}` : text;
}

/** 룬 다변화 3단계: 공명 · 전설 */
function migrateRules17(d: SaveData) {
  d.rules = 17;
  const text = '■ 룬 공명 10종: 정해진 두 룬을 한 기술에 함께 끼우면 덤 효과. 목록은 메뉴 → 스킬 → 룬 맨 아래.\n■ 전설 룬: 같은 희귀 룬 3개를 합치거나 각성 3단계 이상의 보스에게서 가끔. 수치는 희귀와 같고 고유 효과 추가.\n■ 희귀 감전의 룬 12 → 11%.';
  d.migrated = d.migrated ? `${d.migrated}\n\n${text}` : text;
}

/** 룬 다변화 4단계: 궁극기 룬 */
function migrateRules18(d: SaveData) {
  d.rules = 18;
  const text = '■ 궁극기 룬 4종 추가: 서리 · 감전 · 맹독 · 수호의 룬을 궁극기에도 끼우기 가능. 주공격과는 효과가 다름.\n■ 순환 · 흡수의 룬도 전설 합치기 가능.';
  d.migrated = d.migrated ? `${d.migrated}\n\n${text}` : text;
}

/** 요새 재건을 없앴다: 요새는 늘 온전하고, 건물에 쓴 골드와 재료는 모두 돌려준다 */
function migrateRules19(d: SaveData, town: unknown) {
  d.rules = 19;
  const back = rebuildRefund(town);
  d.gold += back.gold;
  const mats = Object.entries(back.materials) as [MaterialId, number][];
  for (const [m, n] of mats) d.materials[m] = Math.min(999, (d.materials[m] ?? 0) + n);
  const text =
    '■ 요새 재건 폐지. 요새는 처음부터 온전한 모습이고, 분해 · 재료 교환 · 되사기 · 여관 · 허수아비 · 파수탑 · 기사단 회관은 바로 이용 가능. 상점의 「귀한 것」과 강화 실패 시 골드 절반 환급은 드래곤을 잡은 뒤부터.' +
    (back.gold ? `\n■ 재건에 쓴 골드와 재료 전부 환급: ${back.gold.toLocaleString('ko-KR')} G · ${mats.map(([m, n]) => `${MATERIALS[m].name} ${n}`).join(' · ')}` : '');
  d.migrated = d.migrated ? `${d.migrated}\n\n${text}` : text;
}

/** 겹치는 기능을 없앴다: 보스 다시 도전 단계 · 여관 식사 · 재료 구매 */
function migrateRules20(d: SaveData) {
  d.rules = 20;
  const text =
    '■ 겹치는 기능 정리: 여관 식사와 상점의 재료 구매 종료. 재료는 대장간 → 재료에서 교환.' +
    (d.flags.dragonDefeated ? '' : '\n■ 보스 다시 도전 단계(★) 폐지. 드래곤을 잡기 전의 우두머리는 늘 처음 만났을 때의 강함.') +
    '\n■ 대장간의 강화 옮기기는 「강화」, 분해와 교환은 「재료」 탭으로 이동.';
  d.migrated = d.migrated ? `${d.migrated}\n\n${text}` : text;
}

/** 긴 겨울 1막: 만렙 60 → 80 */
function migrateRules21(d: SaveData) {
  d.rules = 21;
  if (d.level < 44) return; // 아직 멀었다
  const text =
    '■ 최고 레벨 60 → 80. 44레벨부터는 레벨이 전보다 빨리 오른다.' +
    (d.ember.earned > 0 ? '\n■ 이미 찍은 잔불 각인은 그대로. 새 포인트는 레벨 80부터 다시 쌓인다.' : '') +
    (d.flags.dragonDefeated ? '\n■ 눈 덮인 고개가 끝까지 열렸다. 화톳불 다섯과 새 우두머리, 9단계 장비, 대장간의 「승급」.' : '');
  d.migrated = d.migrated ? `${d.migrated}\n\n${text}` : text;
}

/** 긴 겨울 2막: 얼어붙은 호수 */
function migrateRules22(d: SaveData) {
  d.rules = 22;
  if (!d.flags.dragonDefeated) return; // 겨울은 아직이다
  const text =
    '■ 눈 덮인 고개의 몬스터 경험치가 크게 올랐다 (48~62레벨에서 약 4배).' +
    // 큰사슴을 아직 못 잡았으면 잡은 뒤 이야기로 알게 된다
    (d.flags.stagDefeated ? '\n■ 큰사슴의 벌판 북쪽에 얼어붙은 호수가 열렸다. 화톳불 넷과 새 우두머리, 도움을 기다리는 네 사람.\n■ 용병대장에게 다섯째 용병 「창병 하랄」이 왔다.' : '');
  d.migrated = d.migrated ? `${d.migrated}\n\n${text}` : text;
}

/** 긴 겨울 종막: 겨울의 왕좌 */
function migrateRules23(d: SaveData) {
  d.rules = 23;
  if (!d.flags.stagDefeated) return; // 고개를 넘기 전에는 미리 알리지 않는다
  const text =
    '■ 고개와 호수에 겨울의 이름을 나누어 새긴 선돌 넷이 있다. 찾을수록 마지막 우두머리의 공격이 하나씩 약해진다.' +
    (d.flags.viceDefeated ? '\n■ 북쪽 망루의 뒤로 길이 열렸다. 긴 겨울의 마지막 우두머리가 기다린다.' : '');
  d.migrated = d.migrated ? `${d.migrated}\n\n${text}` : text;
}

/** 이야기: 이미 지나온 장은 틀지 않고 회관의 「지난 이야기」에 모아 둔다 */
function migrateRules11(d: SaveData) {
  d.rules = 11;
  d.story.seen = passedChapters(d.flags);
  const n = d.story.seen.length;
  const text =
    '■ 「봉인석은 왜 금이 갔나」를 따라가는 이야기 다섯 장 추가. 우두머리를 쓰러뜨리고 요새에 돌아오면 짧은 장면 재생.\n' +
    '■ 넓은 지역의 명소 여섯 곳에 숨은 단서. 반짝이는 자리로 다가가 조사. 못 찾아도 이야기는 계속.' +
    (n ? `\n■ 이미 지나온 ${n}장은 기사단 회관의 「지난 이야기」에서 다시 보기 가능.` : '') +
    (n === 5 ? ' 촌장에게 따로 들을 이야기 있음.' : '');
  d.migrated = d.migrated ? `${d.migrated}\n\n${text}` : text;
}

/** 주력 룬 안내 (가진 룬 · 특수 칸은 그대로) */
function migrateRules9(d: SaveData) {
  d.rules = 9;
  const text =
    '■ 주력 기술 진화 추가. 무기 숙련 12부터 기술마다 두 갈래 중 하나 선택, 언제든 무료 변경 (메뉴 → 스킬 → 기술).\n' +
    '■ 보스 무기에 그 보스의 주력 기술 추가. 고유 기술처럼 그 보스를 각성 3단계에서 쓰러뜨리면 해금.\n' +
    '■ 주력 기술의 쓰임을 바꾸는 전설 효과 7종을 전설 장비에 추가.';
  d.migrated = d.migrated ? `${d.migrated}\n\n${text}` : text;
}
function migrateRules8(d: SaveData) {
  d.rules = 8;
  const text = '■ 주력 기술 · 룬 · 상태 연계로 세진 만큼 몬스터와 보스의 체력 상향 (몬스터 1.1~1.5배, 보스 1~1.5배). 공격력은 그대로. 메뉴 → 스킬에서 주력 기술을 등록하면 전보다 빠른 처치.';
  d.migrated = d.migrated ? `${d.migrated}\n\n${text}` : text;
}
function migrateRules7(d: SaveData) {
  d.rules = 7;
  d.freeReset = Object.keys(d.skills).length > 0;
  const text =
    '■ 상태 연계 추가. 화상 · 한기 · 감전 · 출혈 · 중독이 묻은 적을 때리면 머리 위 칸이 셋까지 차고, 특수 기술로 맞히면 찬 만큼 강하게 폭발. 특수 버튼이 빛날 때가 가장 강력.\n' +
    '■ 새 특성 5개와 핵심 특성 2개 추가. 찍어 둔 특성은 그대로, 새로 고를 수 있게 특성 초기화 한 번 무료.';
  d.migrated = d.migrated ? `${d.migrated}\n\n${text}` : text;
}
function migrateRules6(d: SaveData) {
  d.rules = 6;
  const text =
    '■ 주력 기술에도 룬 장착 가능 (칸은 레벨 5 · 15 · 30). 세 갈래로 나가기, 튕기기, 얼리기처럼 기술의 모양과 속성을 바꾸는 룬 10종 추가. 장착은 메뉴 → 스킬 → 룬.\n' +
    '■ 룬 배치는 기술마다 따로 기억, 룬 하나를 여러 주력 기술에 함께 장착 가능. 갖고 있던 위력 · 확장 · 불길의 룬도 사용 가능.\n' +
    '■ 모든 지역에서 룬 획득 가능. 레벨 5부터는 같은 화면에서 첫 룬 하나 선택.';
  d.migrated = d.migrated ? `${d.migrated}\n\n${text}` : text;
}

/** 저장 원문이 옛 규칙이면 그 판 번호, 아니면 null (옮기기 전에 원문을 따로 남겨 두려고) */
export function oldRulesOf(json: string | null): number | null {
  if (!json) return null;
  try {
    const r = JSON.parse(json) as Record<string, unknown> | null;
    if (r?.v !== SAVE_VERSION) return null;
    const v = num(r.rules, 1, 1, RULES_VERSION);
    return v < RULES_VERSION ? v : null;
  } catch {
    return null;
  }
}

export function parseSave(json: string | null): SaveData | null {
  if (!json) return null;
  try {
    return normalizeSave(JSON.parse(json));
  } catch {
    return null;
  }
}

// ---- 저장 코드: JSON → UTF-8 → base64 ----
const CODE_PREFIX = 'EMBER1:';

function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function fromBase64(b64: string): string {
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

export function exportCode(save: SaveData): string {
  return CODE_PREFIX + toBase64(JSON.stringify(save));
}

export function importCode(code: string): SaveData | null {
  const trimmed = code.replace(/\s+/g, '');
  if (!trimmed.startsWith(CODE_PREFIX)) return null;
  try {
    return parseSave(fromBase64(trimmed.slice(CODE_PREFIX.length)));
  } catch {
    return null;
  }
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** 직전 저장 (마지막 저장이 깨졌을 때 되살린다) · 읽지 못한 저장의 원문 */
export const PREV_KEY = `${SAVE_KEY}-prev`;
export const BROKEN_KEY = `${SAVE_KEY}-broken`;

/** 읽을 수 있는 저장을 고른다. lost: 마지막 저장이 있는데 읽지 못했다 */
export function pickSave(store: Pick<KeyValueStore, 'getItem'> | null): { save: SaveData | null; raw: string | null; from: 'last' | 'prev' | null; lost: boolean } {
  const read = (key: string) => {
    try {
      return store?.getItem(key) ?? null;
    } catch {
      return null;
    }
  };
  const last = read(SAVE_KEY);
  const save = parseSave(last);
  if (save) return { save, raw: last, from: 'last', lost: false };
  const lost = !!last;
  const prevRaw = lost ? read(PREV_KEY) : null;
  const prev = parseSave(prevRaw);
  return { save: prev, raw: prevRaw, from: prev ? 'prev' : null, lost };
}

/** 지금 적힌 저장을 직전 저장으로 옮겨 둔다. 읽지 못하는 것이면 직전 저장을 건드리지 않고 따로 남긴다 */
export function keepPrev(store: KeyValueStore | null): void {
  try {
    const raw = store?.getItem(SAVE_KEY);
    if (raw) store!.setItem(parseSave(raw) ? PREV_KEY : BROKEN_KEY, raw);
  } catch {
    /* 자리가 없으면 넘어간다 */
  }
}
