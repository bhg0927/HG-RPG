/**
 * 스킬 트리. 40레벨까지 레벨마다 1점, 그 뒤 2레벨마다 1점 (60레벨에 49점).
 * 세 갈래: 주력 / 버프 · 궁극(상태 터뜨리기 포함) / 생존. 전부 찍으려면 80점이 넘게 필요해서 고르는 재미가 있다.
 * 맨 아래 「핵심 특성」은 갈래마다 하나만 고를 수 있고, 싸우는 방식을 바꾼다.
 */
export type SkillId =
  | 'sharp'
  | 'precision'
  | 'finisher'
  | 'spin_power'
  | 'spin_fast'
  | 'spin_wide'
  | 'vigor'
  | 'guard'
  | 'lifesteal'
  | 'focus'
  | 'deepcut'
  | 'burst'
  | 'exploit'
  | 'harvest'
  | 'ks_devotion'
  | 'ks_chainreact'
  | 'ks_executioner'
  | 'ks_tempest'
  | 'ks_vortex'
  | 'ks_flow'
  | 'ks_bulwark'
  | 'ks_dancer';

export interface SkillDef {
  id: SkillId;
  name: string;
  /** 한 단계당 효과 설명 */
  per: string;
  max: number;
  /** 0 = 주력, 1 = 버프 · 궁극, 2 = 생존 */
  col: number;
  row: number;
  requires?: { id: SkillId; rank: number };
  /** 핵심 특성: 같은 갈래에서 하나만 */
  keystone?: boolean;
  /** 필요 레벨 */
  minLevel?: number;
}

export const KEYSTONE_LEVEL = 20;

export const SKILLS: SkillDef[] = [
  { id: 'sharp', name: '날카로운 날', per: '공격력 +3%', max: 10, col: 0, row: 0 },
  { id: 'precision', name: '급소 찌르기', per: '치명타 확률 +2%', max: 8, col: 0, row: 1, requires: { id: 'sharp', rank: 3 } },
  { id: 'finisher', name: '마무리 일격', per: '묵직한 한 방 피해 +25%', max: 5, col: 0, row: 2, requires: { id: 'precision', rank: 2 } },
  { id: 'focus', name: '주력 연마', per: '주력 기술 피해 +4%', max: 5, col: 0, row: 3, requires: { id: 'sharp', rank: 3 } },
  { id: 'deepcut', name: '깊은 상처', per: '묵직한 한 방에 3초 출혈 (초당 공격력 8%)', max: 3, col: 0, row: 4, requires: { id: 'finisher', rank: 1 } },
  { id: 'spin_power', name: '궁극 연마', per: '궁극기 피해 +12%', max: 5, col: 1, row: 0 },
  { id: 'spin_fast', name: '숨 고르기', per: '버프 대기 -1초, 궁극기 대기 -0.5초', max: 4, col: 1, row: 1, requires: { id: 'spin_power', rank: 1 } },
  { id: 'spin_wide', name: '긴 호흡', per: '버프 지속 +0.7초', max: 3, col: 1, row: 2, requires: { id: 'spin_fast', rank: 2 } },
  { id: 'burst', name: '터뜨리기', per: '상태가 터지는 피해 +15%', max: 5, col: 1, row: 3, requires: { id: 'spin_power', rank: 1 } },
  { id: 'exploit', name: '빈틈 노리기', per: '상태가 가득 찬 적을 터뜨리는 공격의 치명타 +10%', max: 3, col: 1, row: 4, requires: { id: 'burst', rank: 2 } },
  { id: 'vigor', name: '단련된 몸', per: '최대 체력 +5%', max: 10, col: 2, row: 0 },
  { id: 'guard', name: '철벽', per: '방어력 +2', max: 8, col: 2, row: 1, requires: { id: 'vigor', rank: 3 } },
  { id: 'lifesteal', name: '전투의 숨결', per: '적을 쓰러뜨리면 최대 체력의 2% 회복', max: 3, col: 2, row: 2, requires: { id: 'guard', rank: 2 } },
  { id: 'harvest', name: '거두는 손', per: '상태를 터뜨린 적마다 최대 체력의 0.7% 회복 (셋까지)', max: 3, col: 2, row: 3, requires: { id: 'vigor', rank: 3 } },
  // 핵심 특성
  { id: 'ks_executioner', name: '처형자', per: '묵직한 한 방 피해 +60%, 치명타 확률 +25%', max: 1, col: 0, row: 5, keystone: true, minLevel: KEYSTONE_LEVEL, requires: { id: 'finisher', rank: 2 } },
  { id: 'ks_tempest', name: '질풍', per: '공격 속도 +20%, 이동 속도 +10%', max: 1, col: 0, row: 5, keystone: true, minLevel: KEYSTONE_LEVEL, requires: { id: 'finisher', rank: 2 } },
  { id: 'ks_devotion', name: '한 우물', per: '주력 기술 피해 +20%, 궁극기 · 상태 폭발 피해 -40%', max: 1, col: 0, row: 5, keystone: true, minLevel: KEYSTONE_LEVEL, requires: { id: 'focus', rank: 3 } },
  { id: 'ks_vortex', name: '소용돌이', per: '버프가 켜진 동안 피해 +15%. 버프와 궁극기가 적을 끌어당김', max: 1, col: 1, row: 5, keystone: true, minLevel: KEYSTONE_LEVEL, requires: { id: 'spin_wide', rank: 1 } },
  { id: 'ks_flow', name: '기술 순환', per: '적을 쓰러뜨릴 때마다 궁극기 대기 -0.7초 (아무리 줄여도 20초)', max: 1, col: 1, row: 5, keystone: true, minLevel: KEYSTONE_LEVEL, requires: { id: 'spin_wide', rank: 1 } },
  { id: 'ks_chainreact', name: '연쇄 반응', per: '가득 쌓인 상태를 터뜨리면 둘레 적에게 그 상태가 옮고, 궁극기 대기 -0.8초 (셋까지)', max: 1, col: 1, row: 5, keystone: true, minLevel: KEYSTONE_LEVEL, requires: { id: 'burst', rank: 3 } },
  { id: 'ks_bulwark', name: '불굴', per: '최대 체력 +20%, 받는 피해 -12%', max: 1, col: 2, row: 5, keystone: true, minLevel: KEYSTONE_LEVEL, requires: { id: 'lifesteal', rank: 1 } },
  { id: 'ks_dancer', name: '바람걸음', per: '구르기 대기 -45%, 구르며 지나친 적에게 공격력 80% 피해', max: 1, col: 2, row: 5, keystone: true, minLevel: KEYSTONE_LEVEL, requires: { id: 'lifesteal', rank: 1 } },
];

export const SKILL_BY_ID: Record<SkillId, SkillDef> = Object.fromEntries(SKILLS.map((s) => [s.id, s])) as Record<SkillId, SkillDef>;
export const SKILL_COLUMNS = ['주력', '버프 · 궁극', '생존'];

export type SkillRanks = Partial<Record<SkillId, number>>;
