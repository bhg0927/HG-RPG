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
  | 'ambush'
  | 'ironwill'
  | 'potionburst'
  | 'recover'
  | 'magnet'
  | 'weakspot'
  | 'giantslayer'
  | 'doubleroll'
  | 'frostwake'
  | 'perfect'
  | 'quickaux'
  | 'resonant'
  | 'afterglow'
  | 'stoneskin'
  | 'stomp'
  | 'moonhowl'
  | 'moonstep'
  | 'flawless'
  | 'steadfast'
  | 'regrowth'
  | 'venomtouch'
  | 'unbroken'
  | 'cinderheart'
  | 'bloodcast'
  | 'manafeast'
  | 'wellspring'
  | 'twobeat'
  | 'manashield'
  | 'detonator'
  | 'momentum'
  | 'twincast'
  | 'stride'
  | 'prism'
  | 'coldsnap'
  | 'openguard'
  | 'firstsnow'
  | 'snowcoat'
  | 'icestep'
  | 'longnight';

export interface PowerDef {
  id: PowerId;
  name: string;
  desc: string;
  slot: Slot;
  /** 정해진 장비에만 붙는다 (전설에 무작위로 붙지 않는다) */
  only?: boolean;
}

export const POWERS: PowerDef[] = [
  // 무기
  { id: 'quake', name: '대지의 울림', desc: '묵직한 막타에 주변 충격파 (공격력 120%)', slot: 'weapon' },
  { id: 'chain', name: '연쇄 번개', desc: '치명타가 근처 적 2명에게 번개로 튐 (공격력 70%)', slot: 'weapon' },
  { id: 'execute', name: '처형', desc: '체력 30% 이하인 적에게 주는 피해 +60%', slot: 'weapon' },
  { id: 'frenzy', name: '광란', desc: '적을 쓰러뜨리면 4초간 공격 속도 +30%', slot: 'weapon' },
  { id: 'echo', name: '메아리', desc: '궁극기의 마지막 한 방이 잠시 뒤 한 번 더 (궁극기 피해의 40%)', slot: 'weapon' },
  { id: 'ignite', name: '불씨', desc: '맞힌 적 3초간 화상 (초당 공격력 25%)', slot: 'weapon' },
  { id: 'coldsnap', name: '얼어붙은 칼날', desc: '느려진 적에게 주는 피해 +18%', slot: 'weapon' },
  // 갑옷
  { id: 'flametrail', name: '불꽃 발자국', desc: '구른 자리에 불길이 남아 적을 태움', slot: 'armor' },
  { id: 'thorns', name: '가시 갑주', desc: '맞으면 주변 적에게 공격력 150% 반사 피해', slot: 'armor' },
  { id: 'laststand', name: '배수진', desc: '체력 35% 이하일 때 주는 피해 +35%, 공격 속도 +25%', slot: 'armor' },
  { id: 'aegis', name: '수호의 막', desc: '12초마다 피해를 한 번 막아 주는 보호막', slot: 'armor' },
  { id: 'stoneskin', name: '바위 살갗', desc: '제자리에 0.8초 이상 서 있으면 받는 피해 −25% (공격해도 유지)', slot: 'armor', only: true },
  { id: 'undying', name: '불사', desc: '쓰러질 피해를 받으면 체력 40%로 버팀 (90초에 한 번)', slot: 'armor' },
  { id: 'snowcoat', name: '눈 이불', desc: '4초 동안 맞지 않았으면 다음에 받는 피해 −45%', slot: 'armor' },
  // 장신구
  { id: 'corpseblast', name: '잔불 폭발', desc: '쓰러뜨린 적 폭발 (공격력 90%, 연쇄 가능)', slot: 'accessory' },
  { id: 'leech', name: '피의 갈증', desc: '입힌 피해의 3%만큼 체력 회복', slot: 'accessory' },
  { id: 'midas', name: '황금손', desc: '몬스터가 떨어뜨리는 골드 +50%', slot: 'accessory' },
  { id: 'hunter', name: '보물 사냥꾼', desc: '장비가 떨어질 확률 +40%, 희귀·전설 확률 2배', slot: 'accessory' },
  { id: 'ambush', name: '기습', desc: '구른 직후 첫 공격은 반드시 치명타 + 피해 +50%', slot: 'accessory' },
  { id: 'bloodcast', name: '핏빛 시전', desc: '마나가 부족하면 최대 체력의 2%로 주력 기술 사용 (체력 30% 초과 시)', slot: 'accessory' },
  { id: 'cinderheart', name: '타오르는 심장', desc: '체력이 절반 아래로 떨어지면 주변에 불길 폭발 (공격력 300%, 20초마다)', slot: 'accessory', only: true },
  // 투구
  { id: 'moonhowl', name: '달의 부름', desc: '버프를 쓰면 4초간 치명타 확률 +15%', slot: 'helmet', only: true },
  { id: 'regrowth', name: '되살아나는 살', desc: '적을 쓰러뜨리면 체력 2% 회복 (거인 · 보스는 20%)', slot: 'helmet', only: true },
  { id: 'ironwill', name: '강철 의지', desc: '한 번에 체력 20% 이상을 잃으면 3초간 받는 피해 −50%', slot: 'helmet' },
  { id: 'potionburst', name: '끓는 물약', desc: '물약을 마시면 주변 적을 밀쳐 내고 1초 기절 (공격력 150%)', slot: 'helmet' },
  { id: 'recover', name: '고요한 숨', desc: '5초 동안 맞지 않으면 1초마다 체력 1.5% 회복', slot: 'helmet' },
  { id: 'firstsnow', name: '첫눈', desc: '체력이 95% 이상인 적에게 주는 피해 +30%', slot: 'helmet' },
  // 장갑
  { id: 'venomtouch', name: '독 묻은 손', desc: '화상 · 독 · 출혈 · 한기 · 감전에 걸린 적에게 주는 피해 +12%', slot: 'gloves', only: true },
  { id: 'unbroken', name: '식지 않는 주먹', desc: '5초 동안 맞지 않을 때마다 주는 피해 +4% (최대 +16%, 맞으면 초기화)', slot: 'gloves', only: true },
  { id: 'magnet', name: '끌어당기는 손', desc: '묵직한 막타가 주변 적을 끌어모음 (공격력 30%)', slot: 'gloves' },
  { id: 'weakspot', name: '급소 찾기', desc: '같은 적을 5번째 때릴 때마다 반드시 치명타 + 피해 +40%', slot: 'gloves' },
  { id: 'giantslayer', name: '거인 사냥', desc: '강화 몬스터 · 정예 · 거인에게 주는 피해 +25%', slot: 'gloves' },
  { id: 'manafeast', name: '탐식의 손', desc: '묵직한 한 방 적중 시 최대 마나의 10% 회복', slot: 'gloves' },
  { id: 'openguard', name: '틈 찌르기', desc: '기절했거나 빈틈이 드러난 적에게 주는 피해 +25%', slot: 'gloves' },
  // 신발
  { id: 'moonstep', name: '달빛 걸음', desc: '구른 뒤 2초 동안 이동 속도 +20%, 주는 피해 +10%', slot: 'boots', only: true },
  { id: 'steadfast', name: '버티는 발', desc: '맞아도 밀려나지 않고, 하던 공격도 끊기지 않음', slot: 'boots', only: true },
  { id: 'stomp', name: '거인의 발걸음', desc: '구르기가 끝난 자리에 충격파 (공격력 80%, 2.5초마다)', slot: 'boots', only: true },
  { id: 'doubleroll', name: '두 번 구르기', desc: '구른 직후 한 번 더 구르기 가능 (4초마다)', slot: 'boots' },
  { id: 'frostwake', name: '서리 발자국', desc: '구르며 지나친 적 3초간 50% 느려짐 (보스는 25%)', slot: 'boots' },
  { id: 'perfect', name: '찰나', desc: '공격을 굴러서 흘려 내면 주변 적 1.2초 기절 (보스는 느려짐, 4초마다)', slot: 'boots' },
  { id: 'icestep', name: '얼음 가르기', desc: '구르며 지나친 적이 0.5초 기절 (보스 제외, 구를 때마다 적마다 한 번)', slot: 'boots' },
  // 반지
  { id: 'flawless', name: '흠 없는 수정', desc: '체력이 80% 이상일 때 주는 피해 +12%', slot: 'ring', only: true },
  { id: 'quickaux', name: '능숙한 손놀림', desc: '버프 대기시간 −25%', slot: 'ring' },
  { id: 'resonant', name: '공명', desc: '궁극기로 적 3마리 이상을 맞히면 궁극기 대기 −4초', slot: 'ring' },
  { id: 'afterglow', name: '잔광', desc: '궁극기를 쓰면 8초간 공격 속도 +25%', slot: 'ring' },
  { id: 'wellspring', name: '마르지 않는 샘', desc: '마나가 절반 아래면 초당 마나 회복 2배', slot: 'ring' },
  { id: 'longnight', name: '긴 밤의 고리', desc: '보스 · 거인과 싸움이 8초 이어질 때마다 주는 피해 +1% (최대 +8%)', slot: 'ring' },
  // 주력 기술의 쓰임을 바꾸는 효과 (부위마다 하나)
  { id: 'twobeat', name: '두 박자', desc: '주력 기술의 묵직한 한 방이 세 번째 대신 두 번째마다 발동', slot: 'weapon' },
  { id: 'manashield', name: '마나 방패', desc: '받는 피해의 30%를 마나로 대신 소모 (마나가 남아 있을 때)', slot: 'armor' },
  { id: 'detonator', name: '기폭제', desc: '버프 없이도 묵직한 한 방이 상태를 75%로 터뜨림 (기본 40%)', slot: 'accessory' },
  { id: 'momentum', name: '몰아치기', desc: '주력 기술을 이어 쓸 때마다 피해 +1.2% (최대 +12%, 1.5초 쉬면 초기화)', slot: 'helmet' },
  { id: 'twincast', name: '쌍둥이 손', desc: '주력 기술 네 번마다 한 번 더 발동 (위력 50%, 마나 없음)', slot: 'gloves' },
  { id: 'stride', name: '멈추지 않는 발', desc: '주력 기술을 쓰면서 이동 가능', slot: 'boots' },
  { id: 'prism', name: '무지개 고리', desc: '주력 기술에 화상 · 한기 · 감전이 돌아가며 부여 (속성 룬과 함께 적용)', slot: 'ring' },
];

export const POWER_BY_ID: Record<PowerId, PowerDef> = Object.fromEntries(POWERS.map((p) => [p.id, p])) as Record<PowerId, PowerDef>;

/** 고유 효과 수치 (조정은 여기서) */
export const POWER_FX = {
  quake: { radius: 36, mult: 1.2 },
  chain: { count: 2, range: 64, mult: 0.7 },
  execute: { below: 0.3, mult: 1.6 },
  frenzy: { ms: 4000, aspd: 0.3 },
  echo: { delayMs: 600, mult: 0.4 },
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
  ironwill: { loss: 0.2, ms: 3000, taken: 0.5 },
  potionburst: { radius: 50, mult: 1.5, stunMs: 1000 },
  recover: { afterMs: 5000, tickMs: 1000, ratio: 0.015 },
  magnet: { radius: 50, mult: 0.3, knock: -1.3 },
  weakspot: { every: 5, mult: 1.4 },
  giantslayer: { mult: 1.25 },
  doubleroll: { cooldownMs: 4000 },
  frostwake: { radius: 14, ms: 3000, slow: 0.5 },
  perfect: { radius: 60, stunMs: 1200, slow: 0.5, slowMs: 2000, cooldownMs: 4000 },
  quickaux: { cdPct: 0.25 },
  resonant: { targets: 3, refundMs: 4000 },
  afterglow: { ms: 8000, aspd: 0.25 },
  stoneskin: { afterMs: 800, taken: 0.75 },
  stomp: { radius: 34, mult: 0.8, cooldownMs: 2500 },
  moonhowl: { ms: 4000, crit: 0.15 },
  moonstep: { ms: 2000, speed: 1.2, mult: 1.1 },
  flawless: { above: 0.8, mult: 1.12 },
  regrowth: { hp: 0.02, bossHp: 0.2 },
  venomtouch: { mult: 1.12 },
  unbroken: { everyMs: 5000, per: 0.04, max: 4 },
  cinderheart: { below: 0.5, radius: 52, mult: 3, cooldownMs: 20000 },
  bloodcast: { hp: 0.02, above: 0.3 },
  manafeast: { mana: 0.1 },
  wellspring: { below: 0.5, mult: 2 },
  manashield: { share: 0.3 },
  detonator: { power: 0.75 },
  momentum: { per: 0.012, max: 10, resetMs: 1500 },
  twincast: { every: 4, mult: 0.5, delayMs: 140 },
  coldsnap: { mult: 1.18 },
  openguard: { mult: 1.25 },
  firstsnow: { above: 0.95, mult: 1.3 },
  snowcoat: { afterMs: 4000, taken: 0.55 },
  icestep: { radius: 13, stunMs: 500 },
  longnight: { everyMs: 8000, per: 0.01, max: 8 },
  prism: { burnPerSec: 0.12, burnMs: 3000, slow: 0.15, slowMs: 2000, shock: 0.04, shockMs: 3000 },
};
