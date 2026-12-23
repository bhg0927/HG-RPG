/**
 * 밤의 사냥꾼: 지역마다 하나씩 가진 특기. 수치 조정은 이 파일에서.
 * 평소 움직임은 바탕이 된 몬스터와 같고, 특기를 쓰고 나면 잠깐 지쳐 빈틈이 생긴다.
 */
import type { VariantId } from './variants';

export type TrickId = 'vanish' | 'phantoms' | 'curtain' | 'nightfire';

export interface HunterDef {
  trick: TrickId;
  /** 나타날 때 */
  tell: string;
  /** 특기를 시작할 때 머리 위에 */
  cry: string;
}

export const HUNTERS: Partial<Record<VariantId, HunterDef>> = {
  huntgoblin: { trick: 'vanish', tell: '그림자 속으로 사라졌다가 곁에서 튀어나옵니다', cry: '스르륵…' },
  huntwolf: { trick: 'phantoms', tell: '사라진 뒤 그림자 늑대들이 차례로 가로지릅니다', cry: '아우우-!' },
  huntwitch: { trick: 'curtain', tell: '둘레를 어둡게 덮고 저주를 떨어뜨립니다. 멈추지 말고 걸으세요', cry: '어두워져라…' },
  huntdrake: { trick: 'nightfire', tell: '불 고리로 둘러쌉니다. 고리가 끊긴 쪽으로 빠져나오세요', cry: '크아앙-!' },
};

/** 시간은 ms, 거리는 px. [처음, 체력이 절반 아래일 때] */
export const TRICK = {
  /** 알아챈 뒤 첫 특기까지, 그다음부터의 간격 */
  firstMs: 3500,
  everyMs: [8000, 6500] as [number, number],
  /** 특기 뒤 지친 시간과 그동안 받는 피해 */
  tiredMs: 2200,
  tiredMult: 1.3,
  /** 사라졌다가 곁에서 내려치기 */
  vanish: { hideMs: 800, windup: 750, radius: 34, mult: 1.3, n: [1, 2] as [number, number] },
  /** 그림자들이 나를 지나 곧게 가로지른다 */
  phantoms: { hideMs: 500, windup: 850, gapMs: 520, reach: 78, width: 22, mult: 1, n: [3, 5] as [number, number] },
  /** 어둠이 내리고, 서 있는 자리마다 저주 */
  curtain: { fadeMs: 500, windup: 850, gapMs: 700, radius: 25, mult: 1, n: [4, 6] as [number, number] },
  /** 끊긴 데가 있는 불 고리 뒤에 가운데가 터진다 */
  nightfire: { ring: 58, dot: 14, count: 12, gap: 4, windup: 900, burnMs: 1700, burnMult: 0.4, blast: 45, blastMs: 2300, mult: 1.3, n: [1, 2] as [number, number] },
};
