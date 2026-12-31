/**
 * 실행 중인 게임 상태 (한 개뿐). 장면과 화면 UI가 함께 읽고 쓴다.
 */
import { music, setMusicLevel } from '../audio/music';
import { audio, setIgnoreSilent, setSfxLevel } from '../audio/sfx';
import { BASE_BY_ID, SLOTS, type Item, type Slot } from '../data/items';
import { settings } from '../input/controls';
import { masteryLevel, masteryPerks, type MasteryPerks } from '../systems/growth';
import { codexBonus, recordItem, recordKill } from '../systems/codex';
import { SIG_MAIN, type MainId } from '../data/mains';
import { masteryTechFx, runeFx, sigOf } from '../systems/techs';
import { activeUlt, type UltNumbers, ultNumbers } from '../systems/ult';
import { activeCombos } from '../systems/mercs';
import type { UltId } from '../data/ult';
import { BLESS_FX } from '../data/blessings';
import { activeEvo, mainRuneFx, mainRunes, NO_RUNES, type MainRuneFx } from '../systems/mainRunes';
import { activeMain } from '../systems/mana';
import { sellPrice, weaponTypeOf } from '../systems/items';
import { addExp, computeStats, MAX_LEVEL, type DerivedStats } from '../systems/progression';
import { buildFx, setCounts, statBonus, type BuildFx } from '../systems/build';
import { addEmberExp, emberBreaks } from '../systems/ember';
import { type BlessFx, blessFx, NO_BLESS } from '../systems/deepRun';
import { levelGap } from '../systems/levels';
import { skillEffects, type SkillEffects } from '../systems/skills';
import { rememberSold } from '../systems/services';
import { returnGems } from '../systems/gems';
import { INVENTORY_HARD_MAX, INVENTORY_MAX, keepPrev, newSave, oldRulesOf, pickSave, PREV_KEY, SAVE_KEY, type KeyValueStore, type SaveData } from './save';

export { INVENTORY_MAX };
export const POTION_MAX = 10;

function storage(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export const run = {
  save: newSave(),
  hp: 100,
  /** 마나 (저장하지 않는다: 켜면 가득) */
  mana: 60,
  /** 장비·레벨이 바뀔 때마다 증가 → 능력치 캐시 갱신 */
  version: 0,
  /** 지금 지도의 몬스터 레벨 (0 = 안전 지대) */
  zoneLv: 0,
  /** 각성 보스 · 균열이 있는 지도 (레벨 차는 zoneLv 대신 각성 기준 레벨로) */
  elevated: false,
  /** 보스 지역 (레벨이 모자라면 더 버겁다) */
  bossRoom: false,
  /** 시련의 굴 안인가 (축복은 굴 안에서만 켜진다) */
  inDeep: false,
  /** 연습 중이면 시작할 때의 물약 · 궁극기 대기시간 (끝나면 되돌린다) */
  practice: null as { potions: number; ultCd: number } | null,
};

let cachedVersion = -1;
let cachedStats: DerivedStats = computeStats(1, []);
let cachedFx: SkillEffects = skillEffects({});
let cachedBuild: BuildFx | null = null;
let cachedBless: BlessFx = NO_BLESS;
let cachedPerks: MasteryPerks = masteryPerks(0);

export function equippedItems(save: SaveData = run.save): Item[] {
  return SLOTS.map((s) => save.equip[s]).filter((i): i is Item => !!i);
}

export function stats(): DerivedStats {
  if (cachedVersion !== run.version) {
    const eq = equippedItems();
    cachedStats = computeStats(run.save.level, eq, run.save.skills, currentMasteryLevel(), statBonus(codexBonus(run.save.codex), eq, run.save.ember));
    cachedFx = skillEffects(run.save.skills);
    cachedBuild = buildFx(eq, run.save.ember, cachedFx.dmgTaken);
    cachedBless = run.inDeep && run.save.deep ? blessFx(run.save.deep.picks) : NO_BLESS;
    const opt = cachedStats.opt;
    cachedBuild = { ...cachedBuild, goldMult: cachedBuild.goldMult + opt.gold / 100, takenMult: cachedBuild.takenMult * (1 - opt.guard / 100) };
    const bl = cachedBless;
    if (bl.has.size) {
      cachedStats = { ...cachedStats, maxHp: Math.round(cachedStats.maxHp * bl.hp), moveSpeed: cachedStats.moveSpeed * bl.move };
      cachedBuild = { ...cachedBuild, dmgMult: cachedBuild.dmgMult + bl.dmg, takenMult: cachedBuild.takenMult * bl.taken, goldMult: cachedBuild.goldMult * bl.gold, fortune: cachedBuild.fortune * bl.fortune };
    }
    cachedPerks = masteryPerks(currentMasteryLevel());
    cachedVersion = run.version;
  }
  return cachedStats;
}

/** 지금 든 무기 종류 */
export function weaponType() {
  return weaponTypeOf(run.save.equip.weapon);
}

/** 지금 든 무기의 숙련 레벨 */
export function currentMasteryLevel(): number {
  return masteryLevel(run.save.mastery[weaponType()] ?? 0);
}

/** 공격 버튼에 등록한 주력 기술 (null = 평타) */
export function currentMain(): MainId | null {
  const st = run.save.techs;
  const sig = st.sigMain ? sigOf(run.save.equip.weapon?.base, run.save.awaken) : null;
  if (sig?.open) return SIG_MAIN[sig.tech];
  return activeMain(st.main, weaponType(), currentMasteryLevel());
}

/** 지금 쓰는 궁극기 */
export function currentUlt(): UltId {
  const sig = sigOf(run.save.equip.weapon?.base, run.save.awaken);
  return activeUlt(run.save.techs, weaponType(), run.save.level, sig?.open ? sig.tech : null);
}

/** 지금 궁극기의 위력 · 대기 · 범위 */
export function ultNow(id: UltId = currentUlt()): UltNumbers {
  const w = weaponType();
  const combo = activeCombos(run.save.mercs.party, w).includes('resonance') ? 0.1 : 0;
  return ultNumbers(id, { level: run.save.level, fx: skillFx(), rune: runeFx(run.save.techs, run.save.level), mastery: masteryTechFx(w, currentMasteryLevel()), techPct: build().techPct + stats().opt.ultDmg / 100, extraCd: combo + stats().opt.ultCd / 100 + (bless().has.has('overload') ? BLESS_FX.overload.cd : 0) });
}

/** 지금 주력 기술에 끼운 룬의 효과 */
export function currentMainFx(): MainRuneFx {
  const id = currentMain();
  return id ? mainRuneFx(mainRunes(run.save.techs, id, run.save.level), activeEvo(run.save.techs.evo, id, currentMasteryLevel()), run.save.techs.fxPick[id]) : NO_RUNES;
}

/** 처치 1회를 숙련도에 더한다. 숙련 레벨이 오르면 새 레벨을 돌려준다 */
export function addMasteryKill(): number | null {
  const w = weaponType();
  const before = masteryLevel(run.save.mastery[w] ?? 0);
  run.save.mastery[w] = (run.save.mastery[w] ?? 0) + 1;
  const after = masteryLevel(run.save.mastery[w]!);
  if (after > before) {
    changed();
    return after;
  }
  return null;
}

/** 스킬 트리 효과 (장비·스킬이 바뀔 때만 다시 계산) */
export function skillFx(): SkillEffects {
  stats();
  return cachedFx;
}

/** 전설 고유 효과·세트·각인 (장비가 바뀔 때만 다시 계산) */
export function build(): BuildFx {
  stats();
  return cachedBuild!;
}

/** 지금 켜진 시련의 굴 축복 (굴 밖에서는 비어 있다) */
export function bless(): BlessFx {
  stats();
  return cachedBless;
}

/** 잔불 각인 돌파 횟수 */
export function emberBreaksNow(): number {
  return emberBreaks(run.save.ember);
}

/** 끼고 있는 세트 조각 수 */
export function setCountsOf() {
  return setCounts(equippedItems());
}

/** 지금 든 무기의 숙련 해금 */
export function perks(): MasteryPerks {
  stats();
  return cachedPerks;
}

/** 도감에 처치 기록. 처음 잡은 종류면 true (능력치 다시 계산) */
export function codexKill(kind: string): boolean {
  const first = recordKill(run.save.codex, kind);
  if (first) changed();
  return first;
}

/** 지금 자리의 레벨 차 보정 */
export const gapHere = () => levelGap(run.save.level, run.zoneLv || run.save.level, run.bossRoom && !run.elevated);

export function changed() {
  run.version++;
  run.hp = Math.min(run.hp, stats().maxHp);
  run.mana = Math.min(run.mana, stats().maxMana);
}

/** 이어할 저장과, 마지막 저장이 깨졌는지 */
export const savedGame = () => pickSave(storage());

export function loadGame(): boolean {
  const { save: s, raw } = savedGame();
  if (!s) return false;
  keepPrev(storage());
  prevAt = performance.now();
  // 규칙이 바뀌어 저장을 옮길 때는 원문을 한 벌 남긴다 (옮긴 저장은 되돌릴 수 없다)
  const old = oldRulesOf(raw);
  if (old !== null) {
    try {
      storage()?.setItem(`${SAVE_KEY}-rules${old}`, raw!);
    } catch {
      /* 자리가 없으면 넘어간다 */
    }
  }
  useSave(s);
  return true;
}

export function useSave(s: SaveData) {
  run.save = s;
  run.practice = null;
  settings.autoAttack = s.settings.autoAttack;
  settings.vibrate = s.settings.vibrate;
  settings.lowFx = s.settings.lowFx;
  settings.nightLight = s.settings.nightLight;
  settings.evenPlus = s.settings.evenPlus;
  setSfxLevel(s.settings.sfx);
  setMusicLevel(s.settings.bgm);
  setIgnoreSilent(s.settings.ignoreSilent);
  run.version++;
  run.hp = stats().maxHp;
  run.mana = stats().maxMana;
  resumeClock();
}

export function startNewGame() {
  keepPrev(storage()); // 깨진 저장도 원문은 남긴다
  useSave(newSave());
  persist();
}

let lastPersist = performance.now();
/** 직전 저장은 이만큼마다 새로 남긴다 */
const PREV_MS = 5 * 60_000;
let prevAt = performance.now();
/** 저장이 되고 있는가. 바뀌면 알린다 (화면은 main.ts 가 맡는다) */
export const saving = { ok: true, onFail: () => {}, onBack: () => {} };

/** 플레이 시간 재기를 지금부터 다시 (앱을 내렸다 올렸을 때 · 저장을 새로 쓸 때). 그 사이 시간은 세지 않는다 */
export function resumeClock() {
  lastPersist = performance.now();
}

/** 저장. 실패해도 게임은 계속된다 (사생활 보호 모드 등) */
export function persist(): boolean {
  const now = performance.now();
  run.save.stats.playMs += now - lastPersist;
  lastPersist = now;
  run.save.settings = { evenPlus: settings.evenPlus, autoAttack: settings.autoAttack, vibrate: settings.vibrate, sfx: audio.level, bgm: music.level, ignoreSilent: audio.ignoreSilent, lowFx: settings.lowFx, nightLight: settings.nightLight };
  run.save.savedAt = Date.now();
  let ok = false;
  try {
    const store = storage();
    if (store && now - prevAt > PREV_MS) {
      prevAt = now;
      keepPrev(store);
    }
    store?.setItem(SAVE_KEY, JSON.stringify(run.practice ? { ...run.save, ...run.practice } : run.save)); // 연습하다 꺼도 쓴 물약은 되돌아온다
    ok = !!store;
  } catch {
    /* 아래에서 알린다 */
  }
  if (ok !== saving.ok) {
    saving.ok = ok;
    if (ok) saving.onBack();
    else saving.onFail();
  }
  return ok;
}

/** 연습을 시작하거나(처음 한 번 적어 둔다) 다시 할 때: 물약 · 궁극기를 처음대로 */
export function beginPractice() {
  run.practice ??= { potions: run.save.potions, ultCd: run.save.ultCd };
  run.save.potions = run.practice.potions;
  run.save.ultCd = 0;
  run.hp = stats().maxHp;
  run.mana = stats().maxMana;
}
export function endPractice() {
  if (run.practice) Object.assign(run.save, run.practice);
  run.practice = null;
}

export function eraseSave() {
  try {
    storage()?.removeItem(SAVE_KEY);
    storage()?.removeItem(PREV_KEY);
  } catch {
    /* 무시 */
  }
}

export function addItem(item: Item): boolean {
  if (run.save.inventory.length >= INVENTORY_MAX) return false;
  run.save.inventory.push(item);
  if (recordItem(run.save.codex, item.base)) changed();
  return true;
}

/**
 * 가방이 가득 차도 넣는다 (지도를 떠날 때 바닥에 남은 장비를 잃지 않게).
 * 넘친 동안은 새로 줍지 못하니 정리해야 한다. 한계(INVENTORY_HARD_MAX)를 넘으면 false
 */
export function stashItem(item: Item): boolean {
  if (run.save.inventory.length >= INVENTORY_HARD_MAX) return false;
  run.save.inventory.push(item);
  if (recordItem(run.save.codex, item.base)) changed();
  return true;
}

export function removeItem(uid: string): Item | null {
  const i = run.save.inventory.findIndex((it) => it.uid === uid);
  if (i < 0) return null;
  return run.save.inventory.splice(i, 1)[0];
}

/** 장비를 판다 (이미 가방에서 꺼낸 것). 보석은 주머니로, 잡화점에서 되살 수 있게 적어 둔다. 받은 골드와 돌려받은 보석 수 */
export function sellItem(item: Item): { gold: number; gems: number } {
  const gold = sellPrice(item);
  run.save.gold += gold;
  const gems = returnGems(run.save.gems, item);
  rememberSold(run.save.town, item);
  return { gold, gems };
}

/** 가방의 아이템을 장착. 원래 끼던 것은 가방으로 */
export function equip(uid: string): boolean {
  const item = run.save.inventory.find((it) => it.uid === uid);
  if (!item) return false;
  const slot = BASE_BY_ID[item.base].slot;
  removeItem(uid);
  const old = run.save.equip[slot];
  run.save.equip[slot] = item;
  if (old) run.save.inventory.push(old);
  changed();
  return true;
}

export function unequip(slot: Slot): boolean {
  const item = run.save.equip[slot];
  if (!item || run.save.inventory.length >= INVENTORY_MAX) return false;
  delete run.save.equip[slot];
  run.save.inventory.push(item);
  changed();
  return true;
}

/** 만렙 뒤 경험치 → 잔불 각인 포인트. 새로 얻은 포인트 수 */
export let lastEmberGain = 0;

/** 경험치 획득. 오른 레벨 수를 돌려준다 (만렙이면 각인 경험치로) */
export function gainExp(amount: number): number {
  lastEmberGain = 0;
  if (run.save.level >= MAX_LEVEL) {
    lastEmberGain = addEmberExp(run.save.ember, amount);
    return 0;
  }
  const r = addExp(run.save.level, run.save.exp, amount);
  run.save.level = r.level;
  run.save.exp = r.exp;
  if (r.gained > 0) {
    changed();
    run.hp = stats().maxHp; // 레벨 업 하면 체력 · 마나 회복
    run.mana = stats().maxMana;
  }
  return r.gained;
}
