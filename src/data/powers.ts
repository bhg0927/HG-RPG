/**
 * 전설 고유 효과. 전설 장비 하나에 하나씩 붙는다 (같은 효과는 겹쳐도 한 번만).
 * 효과는 "더 센 숫자"보다 "싸우는 방식이 바뀌는" 쪽으로 만든다.
 */
import type { Slot } from './items';

export type PowerId =
  | 'quake'
  | 'chain'
  | 'execute'
  | 'frenzy'
  | 'echo'
  | 'ignite'
  | 'flametrail'
  | 'thorns'
  | 'laststand'
  | 'aegis'
  | 'undying'
  | 'corpseblast'
  | 'leech'
  | 'midas'
  | 'hunter'
  | 'ambush';

export interface PowerDef {
  id: PowerId;
  name: string;
  desc: string;
  slot: Slot;
}

export const POWERS: PowerDef[] = [
  // 무기
  { id: 'quake', name: '대지의 울림', desc: '묵직한 막타가 주변에 충격파를 일으킵니다 (공격력 120%)', slot: 'weapon' },
  { id: 'chain', name: '연쇄 번개', desc: '치명타가 근처 적 2명에게 번개로 튑니다 (공격력 70%)', slot: 'weapon' },
  { id: 'execute', name: '처형', desc: '체력 30% 이하인 적에게 주는 피해 +60%', slot: 'weapon' },
  { id: 'frenzy', name: '광란', desc: '적을 쓰러뜨리면 4초간 공격 속도 +35%', slot: 'weapon' },
  { id: 'echo', name: '메아리', desc: '무기 기술이 잠시 뒤 한 번 더 발동합니다 (위력 60%)', slot: 'weapon' },
  { id: 'ignite', name: '불씨', desc: '맞힌 적을 3초간 불태웁니다 (초당 공격력 25%)', slot: 'weapon' },
  // 갑옷
  { id: 'flametrail', name: '불꽃 발자국', desc: '구른 자리에 불길이 남아 적을 태웁니다', slot: 'armor' },
  { id: 'thorns', name: '가시 갑주', desc: '맞으면 주변 적에게 공격력 150% 반사 피해', slot: 'armor' },
  { id: 'laststand', name: '배수진', desc: '체력 35% 이하일 때 주는 피해 +35%, 공격 속도 +25%', slot: 'armor' },
  { id: 'aegis', name: '수호의 막', desc: '12초마다 피해를 한 번 막아 주는 보호막', slot: 'armor' },
  { id: 'undying', name: '불사', desc: '쓰러질 피해를 받으면 체력 40%로 버팁니다 (90초에 한 번)', slot: 'armor' },
  // 장신구
  { id: 'corpseblast', name: '잔불 폭발', desc: '쓰러뜨린 적이 폭발합니다 (공격력 90%, 연쇄 가능)', slot: 'accessory' },
  { id: 'leech', name: '피의 갈증', desc: '입힌 피해의 3%만큼 체력 회복', slot: 'accessory' },
  { id: 'midas', name: '황금손', desc: '몬스터가 떨어뜨리는 골드 +50%', slot: 'accessory' },
  { id: 'hunter', name: '보물 사냥꾼', desc: '장비가 떨어질 확률 +40%, 희귀·전설 확률 2배', slot: 'accessory' },
  { id: 'ambush', name: '기습', desc: '구른 직후 첫 공격은 반드시 치명타 + 피해 +50%', slot: 'accessory' },
];

export const POWER_BY_ID: Record<PowerId, PowerDef> = Object.fromEntries(POWERS.map((p) => [p.id, p])) as Record<PowerId, PowerDef>;
export const POWER_IDS = POWERS.map((p) => p.id);

/** 고유 효과 수치 (조정은 여기서) */
export const POWER_FX = {
  quake: { radius: 36, mult: 1.2 },
  chain: { count: 2, range: 64, mult: 0.7 },
  execute: { below: 0.3, mult: 1.6 },
  frenzy: { ms: 4000, aspd: 0.35 },
  echo: { delayMs: 600, mult: 0.6 },
  ignite: { ms: 3000, perSec: 0.25 },
  flametrail: { lifeMs: 1500, tickMs: 300, mult: 0.4, radius: 11 },
  thorns: { radius: 40, mult: 1.5 },
  laststand: { below: 0.35, dmg: 1.35, aspd: 0.25 },
  aegis: { cooldownMs: 12000 },
  undying: { cooldownMs: 90000, hp: 0.4 },
  corpseblast: { radius: 30, mult: 0.9 },
  leech: { ratio: 0.03 },
  midas: { gold: 1.5 },
  hunter: { itemChance: 1.4, luck: 2 },
  ambush: { windowMs: 1500, mult: 1.5 },
};
