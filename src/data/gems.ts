/**
 * 보석. 희귀 장비에 홈 1개, 전설 장비에 홈 2개 (일곱 칸이면 최대 14개라 하나하나는 작다).
 * 같은 보석 3개를 합치면 한 등급 위 보석 1개 (등급이 오를수록 크게 뛴다).
 */
import type { StatKey } from './items';

export type GemType = 'ruby' | 'sapphire' | 'emerald' | 'topaz';
export const GEM_TYPES: GemType[] = ['ruby', 'sapphire', 'emerald', 'topaz'];
export const GEM_MAX_GRADE = 5;
export const GEM_GRADE_NAMES = ['', '조각난', '흠집 난', '', '완벽한', '왕실의'];

export interface GemDef {
  name: string;
  stat: StatKey;
  /** 등급 1~5 수치 */
  values: number[];
  color: string;
}

export const GEMS: Record<GemType, GemDef> = {
  ruby: { name: '루비', stat: 'atk', values: [1, 2, 4, 7, 12], color: '#ff5a6a' },
  sapphire: { name: '사파이어', stat: 'crit', values: [1, 2, 3, 4, 5], color: '#5aa9ff' },
  emerald: { name: '에메랄드', stat: 'hp', values: [5, 11, 22, 40, 70], color: '#4fdc8a' },
  topaz: { name: '토파즈', stat: 'def', values: [1, 2, 4, 6, 10], color: '#ffc94a' },
};

/** 합치기 비용 (n등급 3개 → n+1등급) */
export function mergeGold(grade: number): number {
  return 40 * grade * grade;
}

/** 보석 빼기 비용 */
export function unsocketGold(grade: number): number {
  return 30 * grade;
}
