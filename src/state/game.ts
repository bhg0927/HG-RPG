/**
 * 실행 중인 게임 상태 (한 개뿐). 장면과 화면 UI가 함께 읽고 쓴다.
 */
import { audio, setIgnoreSilent, setSfxLevel } from '../audio/sfx';
import { BASE_BY_ID, SLOTS, type Item, type Slot } from '../data/items';
import { settings } from '../input/controls';
import { masteryLevel } from '../systems/growth';
import { codexBonus, recordItem, recordKill } from '../systems/codex';
import { weaponTypeOf } from '../systems/items';
import { addExp, computeStats, type DerivedStats } from '../systems/progression';
import { skillEffects, type SkillEffects } from '../systems/skills';
import { newSave, parseSave, SAVE_KEY, type KeyValueStore, type SaveData } from './save';

export const INVENTORY_MAX = 30;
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
  /** 장비·레벨이 바뀔 때마다 증가 → 능력치 캐시 갱신 */
  version: 0,
};

let cachedVersion = -1;
let cachedStats: DerivedStats = computeStats(1, []);
let cachedFx: SkillEffects = skillEffects({});

export function equippedItems(save: SaveData = run.save): Item[] {
  return SLOTS.map((s) => save.equip[s]).filter((i): i is Item => !!i);
}

export function stats(): DerivedStats {
  if (cachedVersion !== run.version) {
    cachedStats = computeStats(run.save.level, equippedItems(), run.save.skills, currentMasteryLevel(), codexBonus(run.save.codex));
    cachedFx = skillEffects(run.save.skills);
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

/** 도감에 처치 기록. 처음 잡은 종류면 true (능력치 다시 계산) */
export function codexKill(kind: string): boolean {
  const first = recordKill(run.save.codex, kind);
  if (first) changed();
  return first;
}

export function changed() {
  run.version++;
  run.hp = Math.min(run.hp, stats().maxHp);
}

export function hasSave(): boolean {
  return parseSave(storage()?.getItem(SAVE_KEY) ?? null) !== null;
}

export function loadGame(): boolean {
  const s = parseSave(storage()?.getItem(SAVE_KEY) ?? null);
  if (!s) return false;
  useSave(s);
  return true;
}

export function useSave(s: SaveData) {
  run.save = s;
  settings.autoAttack = s.settings.autoAttack;
  settings.vibrate = s.settings.vibrate;
  setSfxLevel(s.settings.sfx);
  setIgnoreSilent(s.settings.ignoreSilent);
  run.version++;
  run.hp = stats().maxHp;
}

export function startNewGame() {
  useSave(newSave());
  persist();
}

let lastPersist = performance.now();

/** 저장. 실패해도 게임은 계속된다 (사생활 보호 모드 등) */
export function persist(): boolean {
  const now = performance.now();
  run.save.stats.playMs += now - lastPersist;
  lastPersist = now;
  run.save.settings = { autoAttack: settings.autoAttack, vibrate: settings.vibrate, sfx: audio.level, ignoreSilent: audio.ignoreSilent };
  run.save.savedAt = Date.now();
  try {
    storage()?.setItem(SAVE_KEY, JSON.stringify(run.save));
    return true;
  } catch {
    return false;
  }
}

export function eraseSave() {
  try {
    storage()?.removeItem(SAVE_KEY);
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

export function removeItem(uid: string): Item | null {
  const i = run.save.inventory.findIndex((it) => it.uid === uid);
  if (i < 0) return null;
  return run.save.inventory.splice(i, 1)[0];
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

/** 경험치 획득. 오른 레벨 수를 돌려준다 */
export function gainExp(amount: number): number {
  const r = addExp(run.save.level, run.save.exp, amount);
  run.save.level = r.level;
  run.save.exp = r.exp;
  if (r.gained > 0) {
    changed();
    run.hp = stats().maxHp; // 레벨 업 하면 체력 회복
  }
  return r.gained;
}
