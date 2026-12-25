/**
 * 시련의 굴 축복: 굴 안에서만 켜지고, 도전이 끝나면 사라진다.
 * 절반 넘게는 싸우는 방식이 바뀌는 것, 나머지는 얻는 것과 잃는 것이 함께 있는 것.
 */
export type BlessingId =
  | 'storm' | 'frost' | 'orbit' | 'meteor' | 'rebirth' | 'harvest' | 'heat' | 'opening' | 'ward' | 'crusher'
  | 'glass' | 'greed' | 'stone' | 'blood' | 'gale' | 'overload';

export interface BlessingDef {
  id: BlessingId;
  name: string;
  desc: string;
  /** 대가 (없으면 빈칸) */
  cost?: string;
  /** 장비 그림판에서 빌려 쓰는 그림 */
  art: string;
}

/** 축복 수치 (조정은 여기서) */
export const BLESS_FX = {
  storm: { count: 3, range: 80, mult: 2, cdMs: 2000 },
  frost: { slow: 0.3, ms: 2000 },
  orbit: { everyMs: 1000, radius: 34, mult: 0.7 },
  meteor: { everyMs: 7000, range: 110, radius: 30, mult: 5, delayMs: 550 },
  rebirth: { hp: 0.5 },
  harvest: { hp: 0.04 },
  heat: { per: 0.03, max: 10, ms: 8000 },
  opening: { above: 0.9, dmg: 0.6 },
  ward: { hits: 2 },
  crusher: { dmg: 0.35 },
  glass: { dmg: 0.3, taken: 1.2 },
  greed: { gold: 2, fortune: 1.5, dmg: -0.15 },
  stone: { taken: 0.7, move: 0.9 },
  blood: { leech: 0.04, hp: 0.75 },
  gale: { roll: 0.5, move: 1.15, hp: 0.85 },
  overload: { tech: 0.7, cd: 0.2, basic: -0.1 },
};

const F = BLESS_FX;
const p = (v: number) => `${Math.round(Math.abs(v) * 100)}%`;

export const BLESSINGS: BlessingDef[] = [
  { id: 'storm', name: '천둥 구르기', desc: `구르면 가까운 적 ${F.storm.count}마리에게 번개가 떨어집니다 (공격력 ${p(F.storm.mult)}, ${F.storm.cdMs / 1000}초마다)`, art: 'mistsilver_sword' },
  { id: 'frost', name: '서리 손길', desc: `때린 적이 ${F.frost.ms / 1000}초간 ${p(F.frost.slow)} 느려집니다 (보스는 절반)`, art: 'mist_charm' },
  { id: 'orbit', name: '맴도는 칼날', desc: `칼날이 1초마다 주변 적을 벱니다 (공격력 ${p(F.orbit.mult)})`, art: 'alpha_cleaver' },
  { id: 'meteor', name: '별 떨어뜨리기', desc: `${F.meteor.everyMs / 1000}초마다 가까운 적에게 별이 떨어집니다 (공격력 ${p(F.meteor.mult)})`, art: 'cinder_amulet' },
  { id: 'rebirth', name: '부활의 불씨', desc: `쓰러질 때 체력 ${p(F.rebirth.hp)}로 일어납니다 (이번 도전에 한 번)`, art: 'wyrm_heart' },
  { id: 'harvest', name: '생명 수확', desc: `적을 쓰러뜨릴 때마다 체력 ${p(F.harvest.hp)} 회복`, art: 'hydra_eye' },
  { id: 'heat', name: '사냥의 열기', desc: `적을 쓰러뜨릴 때마다 피해 +${p(F.heat.per)} (${F.heat.max}번까지 쌓이고 ${F.heat.ms / 1000}초 뒤 사라짐)`, art: 'ember_ring' },
  { id: 'opening', name: '첫 일격', desc: `체력이 ${p(F.opening.above)} 넘게 남은 적에게 피해 +${p(F.opening.dmg)}`, art: 'fang_necklace' },
  { id: 'ward', name: '수호 결계', desc: `층마다 처음 ${F.ward.hits}번의 피해를 막아 줍니다`, art: 'seal_charm' },
  { id: 'crusher', name: '분쇄', desc: `연속 공격의 묵직한 막타 피해 +${p(F.crusher.dmg)}`, art: 'golem_fist' },
  { id: 'glass', name: '유리 검', desc: `주는 피해 +${p(F.glass.dmg)}`, cost: `받는 피해 +${p(F.glass.taken - 1)}`, art: 'runed_sword' },
  { id: 'greed', name: '탐욕', desc: `골드 ${F.greed.gold}배, 전리품 운 +${p(F.greed.fortune - 1)}`, cost: `주는 피해 −${p(F.greed.dmg)}`, art: 'drakefire_ring' },
  { id: 'stone', name: '돌 갑옷', desc: `받는 피해 −${p(1 - F.stone.taken)}`, cost: `이동 속도 −${p(1 - F.stone.move)}`, art: 'guard_plate' },
  { id: 'blood', name: '피의 계약', desc: `입힌 피해의 ${p(F.blood.leech)}만큼 체력 회복`, cost: `최대 체력 −${p(1 - F.blood.hp)}`, art: 'alpha_mantle' },
  { id: 'gale', name: '질풍', desc: `구르기 대기시간 −${p(1 - F.gale.roll)}, 이동 속도 +${p(F.gale.move - 1)}`, cost: `최대 체력 −${p(1 - F.gale.hp)}`, art: 'drake_boots' },
  { id: 'overload', name: '마력 폭주', desc: `궁극기 · 상태 폭발 피해 +${p(F.overload.tech)}, 궁극기 대기 −${p(F.overload.cd)}`, cost: `공격 버튼 피해 −${p(F.overload.basic)}`, art: 'hydra_staff' },
];

export const BLESSING_BY_ID = Object.fromEntries(BLESSINGS.map((b) => [b.id, b])) as Record<BlessingId, BlessingDef>;
