/**
 * 스킬 트리 (검과 방패). 레벨이 오를 때마다 스킬 포인트 1.
 * 세 갈래: 공격 / 기술 / 생존. 위 칸을 일정 단계 배워야 아래 칸이 열린다.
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
  | 'lifesteal';

export interface SkillDef {
  id: SkillId;
  name: string;
  /** 한 단계당 효과 설명 */
  per: string;
  max: number;
  /** 0 = 공격, 1 = 기술, 2 = 생존 */
  col: number;
  row: number;
  requires?: { id: SkillId; rank: number };
}

export const SKILLS: SkillDef[] = [
  { id: 'sharp', name: '날카로운 검', per: '공격력 +5%', max: 5, col: 0, row: 0 },
  { id: 'precision', name: '급소 찌르기', per: '치명타 확률 +3%', max: 5, col: 0, row: 1, requires: { id: 'sharp', rank: 2 } },
  { id: 'finisher', name: '마무리 일격', per: '3번째 베기 피해 +25%', max: 3, col: 0, row: 2, requires: { id: 'precision', rank: 2 } },
  { id: 'spin_power', name: '회전 베기 강화', per: '회전 베기 피해 +35%', max: 3, col: 1, row: 0 },
  { id: 'spin_fast', name: '연속 회전', per: '회전 베기 대기 -0.5초', max: 3, col: 1, row: 1, requires: { id: 'spin_power', rank: 1 } },
  { id: 'spin_wide', name: '큰 회전', per: '회전 베기 범위 +15%', max: 2, col: 1, row: 2, requires: { id: 'spin_fast', rank: 2 } },
  { id: 'vigor', name: '단련된 몸', per: '최대 체력 +6%', max: 5, col: 2, row: 0 },
  { id: 'guard', name: '철벽', per: '방어력 +2', max: 5, col: 2, row: 1, requires: { id: 'vigor', rank: 2 } },
  { id: 'lifesteal', name: '전투의 숨결', per: '적을 쓰러뜨리면 최대 체력의 2% 회복', max: 3, col: 2, row: 2, requires: { id: 'guard', rank: 2 } },
];

export const SKILL_BY_ID: Record<SkillId, SkillDef> = Object.fromEntries(SKILLS.map((s) => [s.id, s])) as Record<SkillId, SkillDef>;
export const SKILL_COLUMNS = ['공격', '기술', '생존'];

export type SkillRanks = Partial<Record<SkillId, number>>;
