/**
 * 몬스터 변종: 있는 그림에 색과 행동을 하나씩 바꾼 것. 색만 봐도 무엇을 조심할지 알 수 있게 한다.
 * 도감 · 의뢰 · 전리품은 원래 종류로 친다. 수치는 원래 몬스터에 곱한다.
 */
import type { NormalKind } from './foes';

export type VariantId =
  | 'poison' | 'split' | 'mini' | 'king' | 'lancer' | 'horn' | 'chicken' | 'pig' | 'bigchicken' // 초원
  | 'blood' | 'howler' | 'bomber' | 'silver' // 검은 숲
  | 'sapper' | 'knight' | 'foreman' | 'boneking' // 광산
  | 'bloat' | 'leaper' | 'caller' | 'toadking' // 늪
  | 'bluefire' | 'ash' | 'flare' | 'lavadrake' // 화산
  | 'snowslime' | 'snowmini' | 'frostwolf' | 'frosthowl' | 'icebone' | 'whitemane' // 눈 덮인 고개
  | 'frostwisp' | 'drowned' | 'oldbear' // 얼어붙은 호수
  | 'shade' | 'moonwolf' | 'nightwitch' | 'nightdrake' // 밤
  | 'huntgoblin' | 'huntwolf' | 'huntwitch' | 'huntdrake'; // 밤의 사냥꾼

export interface Variant {
  base: NormalKind;
  name: string;
  /** 바꿀 색: 색상(0~360) · 채도 배율 · 밝기 배율. 초록 부분만 바뀐다 */
  color: [number, number, number];
  /** 초록만이 아니라 온몸을 물들인다 (이때 채도는 배율이 아니라 그대로의 값) */
  whole?: boolean;
  /** 새 그림에서 입는 모습. 새 그림을 안 쓰면 이 변종 대신 보통 몬스터가 나온다 */
  look?: string;
  /** 색을 바꾸지 않고 따로 그린 그림 (REGION_SHEETS 의 이름) */
  sheet?: string;
  /** 옛 그림에 입힐 색 */
  tint: number | null;
  scale: number;
  hp: number;
  atk: number;
  speed: number;
  /** 경험치 · 골드 배율 */
  reward: number;
  /** 이름표를 늘 띄운다 */
  title?: string;
  /** 처음 만났을 때 한 번 알려 주는 말 */
  hint?: string;
  /** 들판 강적: 오래 있다 다시 나오고, 전리품이 좋다 */
  king?: boolean;
  /** 쓰러진 자리에 남기는 것 */
  death?: 'pool' | 'blast';
  /** 쓰러지면 갈라져 나오는 것 */
  split?: [number, VariantId];
  /** 플레이어를 알아채면 둘레의 동료를 부른다 */
  rally?: boolean;
  /** 체력이 절반 아래면 이만큼 빨라진다 */
  frenzy?: number;
  /** 밤에만 나온다 */
  night?: boolean;
  /** 밤마다 지역에 하나씩 떠도는 강한 몬스터 */
  hunter?: boolean;
  /** 색을 따로 만들지 않고 이 변종의 그림을 함께 쓴다 (그림 메모리) */
  dye?: VariantId;
}

const HUNTER = { name: '밤의 사냥꾼', night: true, hunter: true, frenzy: 1.25, reward: 4, title: '#c8b4ff' } as const;

export const VARIANTS: Record<VariantId, Variant> = {
  poison: { base: 'slime', name: '독 슬라임', color: [285, 0.95, 1.05], tint: 0xd884ff, scale: 1, hp: 1.15, atk: 1, speed: 1, reward: 1.4, death: 'pool', hint: '보랏빛 독 슬라임: 쓰러진 자리에 독 웅덩이' },
  split: { base: 'slime', name: '분열 슬라임', color: [205, 1.1, 1.25], tint: 0x86d8ff, scale: 1.35, hp: 1.6, atk: 1.1, speed: 0.9, reward: 1.2, split: [2, 'mini'], hint: '푸른 분열 슬라임: 쓰러지면 둘로 분열' },
  mini: { base: 'slime', name: '작은 슬라임', color: [205, 1.1, 1.25], tint: 0x86d8ff, scale: 0.75, hp: 0.4, atk: 0.7, speed: 1.3, reward: 0.25 },
  king: { base: 'slime', name: '왕슬라임', color: [338, 1, 1.3], tint: 0xffb0c8, scale: 2.5, hp: 14, atk: 1.7, speed: 0.95, reward: 3, king: true, split: [4, 'split'], title: '#ffb0c8', hint: '못의 주인, 왕슬라임! 넓은 내려찍기, 붉은 원 밖으로 구르기' },
  lancer: { base: 'goblin', name: '고블린 돌격병', color: [6, 1, 0.95], tint: 0xff9c78, scale: 1.05, hp: 1.2, atk: 1.1, speed: 1.05, reward: 1.4, hint: '붉은 돌격병: 멀리서 곧장 돌진. 붉은 줄에서 옆으로 회피' },
  horn: { base: 'goblin', name: '고블린 나팔수', color: [46, 1.1, 1.1], tint: 0xffe06a, scale: 1, hp: 0.9, atk: 0.8, speed: 0.9, reward: 1.5, hint: '노란 나팔수: 둘레의 고블린 소집. 최우선 처치' },
  chicken: { base: 'slime', name: '들닭', color: [50, 1, 1], look: 'chicken', tint: null, scale: 1.25, hp: 0.8, atk: 0.8, speed: 1.15, reward: 0.9 },
  pig: { base: 'slime', name: '들돼지', color: [350, 1, 1], look: 'pig', tint: null, scale: 1.15, hp: 1.25, atk: 1, speed: 0.95, reward: 1.15 },
  bigchicken: { base: 'slime', name: '대장 닭', color: [50, 1, 1], look: 'chicken', tint: null, scale: 2.4, hp: 5, atk: 1.3, speed: 1, reward: 3, title: '#ffd27a', hint: '농장의 말썽꾼, 대장 닭! 높이 뛰어 덮치는 붉은 원 밖으로 구르기' },

  blood: { base: 'wolf', name: '핏빛 늑대', color: [2, 0.55, 0.9], whole: true, tint: 0xff8a7a, scale: 1.05, hp: 1.2, atk: 1.1, speed: 1, reward: 1.4, frenzy: 1.5, hint: '핏빛 늑대: 체력이 절반 아래로 떨어지면 훨씬 빨라짐. 한 번에 몰아치기' },
  howler: { base: 'wolf', name: '울음 늑대', color: [44, 0.6, 1.15], whole: true, tint: 0xffe08a, scale: 1, hp: 0.9, atk: 0.85, speed: 0.95, reward: 1.5, rally: true, hint: '금빛 울음 늑대: 숲의 늑대 소집. 최우선 처치' },
  bomber: { base: 'slinger', name: '폭탄 투석병', color: [22, 1, 1.05], tint: 0xffa860, scale: 1, hp: 1.1, atk: 1.1, speed: 0.95, reward: 1.4, death: 'blast', hint: '주황빛 폭탄 투석병: 쓰러지며 폭발. 붉은 원에서 이탈' },
  silver: { base: 'wolf', name: '은빛 우두머리', color: [205, 0.45, 1.35], whole: true, tint: 0xcfe8ff, scale: 1.75, hp: 10, atk: 1.5, speed: 1.05, reward: 3.5, king: true, rally: true, frenzy: 1.25, title: '#cfe8ff', hint: '숲의 강적, 은빛 우두머리! 달려든 직후가 빈틈' },

  sapper: { base: 'kobold', name: '코볼트 폭파꾼', color: [8, 0.6, 1], whole: true, tint: 0xff8a6a, scale: 1, hp: 1.1, atk: 1.15, speed: 1.05, reward: 1.4, death: 'blast', hint: '붉은 폭파꾼: 쓰러지며 폭발. 붉은 원에서 이탈' },
  knight: { base: 'skeleton', name: '해골 기사', color: [212, 0.45, 0.95], whole: true, tint: 0x9ac0ff, scale: 1.2, hp: 1.7, atk: 1.2, speed: 0.95, reward: 1.7, hint: '푸른 해골 기사: 몸집만큼 길고 단단한 칼. 부채꼴 예고의 옆이나 뒤로 이동' },
  foreman: { base: 'kobold', name: '코볼트 감독', color: [46, 0.65, 1.15], whole: true, tint: 0xffe06a, scale: 1.1, hp: 1.1, atk: 0.9, speed: 0.95, reward: 1.5, rally: true, hint: '노란 감독: 둘레의 몬스터 소집. 최우선 처치' },
  boneking: { base: 'skeleton', name: '왕해골', color: [276, 0.5, 1.05], whole: true, tint: 0xd8a0ff, scale: 1.8, hp: 8, atk: 1.5, speed: 1.05, reward: 3.5, king: true, rally: true, title: '#dcb4ff', hint: '광산의 강적, 왕해골! 한 번 무너져도 다시 기상. 뼈 무더기는 묵직한 공격으로 파괴' },

  bloat: { base: 'toad', name: '부푼 두꺼비', color: [18, 0.65, 1.1], whole: true, tint: 0xffa070, scale: 1.25, hp: 1.3, atk: 1.1, speed: 0.85, reward: 1.4, death: 'blast', hint: '주황빛 부푼 두꺼비: 쓰러지며 폭발. 붉은 원에서 이탈' },
  leaper: { base: 'toad', name: '날쌘 두꺼비', color: [200, 0.6, 1.1], whole: true, tint: 0x8ad0ff, scale: 0.9, hp: 0.85, atk: 1, speed: 1.55, reward: 1.3, hint: '푸른 두꺼비: 작지만 훨씬 빠른 접근' },
  caller: { base: 'witch', name: '부름 마녀', color: [46, 0.6, 1.1], whole: true, tint: 0xffe06a, scale: 1, hp: 1, atk: 0.9, speed: 1, reward: 1.5, rally: true, hint: '노란 부름 마녀: 둘레의 두꺼비 소집. 최우선 처치' },
  toadking: { base: 'toad', name: '왕두꺼비', color: [320, 0.55, 1.2], whole: true, tint: 0xffa0e0, scale: 2.2, hp: 10, atk: 1.5, speed: 0.95, reward: 3.5, king: true, rally: true, title: '#ffb4e8', hint: '늪의 강적, 왕두꺼비! 넓게 덮친 자리에 남는 독, 멀리 구르기' },

  bluefire: { base: 'spirit', name: '푸른 불꽃 정령', color: [208, 0.9, 1.05], whole: true, tint: 0x80c0ff, scale: 1.1, hp: 1.2, atk: 1.15, speed: 1.05, reward: 1.4, death: 'blast', hint: '푸른 정령: 꺼지기 직전에 폭발. 붉은 원에서 이탈' },
  ash: { base: 'drake', name: '잿빛 드레이크', color: [270, 0.25, 0.95], whole: true, tint: 0xb0a0c0, scale: 1.1, hp: 1.25, atk: 1.1, speed: 1, reward: 1.5, frenzy: 1.5, hint: '잿빛 드레이크: 체력이 절반 아래로 떨어지면 훨씬 빨라짐. 한 번에 몰아치기' },
  flare: { base: 'spirit', name: '봉화 정령', color: [50, 0.95, 1.2], whole: true, tint: 0xffe880, scale: 1, hp: 0.95, atk: 0.9, speed: 0.95, reward: 1.5, rally: true, hint: '샛노란 봉화 정령: 둘레의 몬스터 소집. 최우선 처치' },
  lavadrake: { base: 'drake', name: '용암 드레이크', color: [14, 0.95, 1.1], whole: true, tint: 0xff7040, scale: 1.9, hp: 9, atk: 1.45, speed: 1, reward: 3.5, king: true, rally: true, title: '#ffb080', hint: '화산의 강적, 용암 드레이크! 불을 뿜기 전 부채꼴 옆으로 이동' },

  snowslime: { base: 'slime', name: '눈 슬라임', color: [205, 0.4, 1.7], tint: 0xe4f4ff, scale: 1.3, hp: 1.5, atk: 1.1, speed: 0.9, reward: 1.2, split: [2, 'snowmini'], hint: '하얀 눈 슬라임: 쓰러지면 작은 눈덩이 둘로 분열' },
  snowmini: { base: 'slime', name: '눈덩이', color: [205, 0.4, 1.7], dye: 'snowslime', tint: 0xe4f4ff, scale: 0.75, hp: 0.4, atk: 0.7, speed: 1.3, reward: 0.25 },
  frostwolf: { base: 'wolf', name: '서리 늑대', color: [205, 0.35, 1.45], whole: true, tint: 0xd8f0ff, scale: 1.05, hp: 1.15, atk: 1.1, speed: 1.1, reward: 1.3, frenzy: 1.35, hint: '하얀 서리 늑대: 체력이 절반 아래로 떨어지면 빨라짐. 한 번에 몰아치기' },
  frosthowl: { base: 'wolf', name: '눈보라 울음 늑대', color: [190, 0.75, 1.2], whole: true, tint: 0x90f0ff, scale: 1.05, hp: 1, atk: 0.9, speed: 0.95, reward: 1.5, rally: true, hint: '하늘빛 울음 늑대: 눈보라 속 늑대 소집. 최우선 처치' },
  icebone: { base: 'skeleton', name: '얼어붙은 기사', color: [200, 0.5, 1.25], whole: true, tint: 0xa8dcff, scale: 1.2, hp: 1.6, atk: 1.2, speed: 0.9, reward: 1.6, hint: '얼어붙은 기사: 느리지만 길고 묵직한 칼. 부채꼴 예고의 옆이나 뒤로 이동' },
  whitemane: { base: 'wolf', name: '흰 갈기', color: [210, 0.2, 1.6], whole: true, tint: 0xf0f8ff, scale: 1.9, hp: 11, atk: 1.5, speed: 1.05, reward: 3.5, king: true, rally: true, frenzy: 1.25, title: '#e4f4ff', hint: '고개의 강적, 흰 갈기! 달려든 직후가 빈틈' },

  frostwisp: { base: 'spirit', name: '서릿불', color: [196, 0.75, 1.2], whole: true, tint: 0x9fe4ff, scale: 1, hp: 1, atk: 1, speed: 1, reward: 1.1, hint: '푸른 서릿불: 멀리서 얼음 불덩이 발사. 붙으면 약하다' },
  drowned: { base: 'skeleton', name: '가라앉은 파수꾼', color: [186, 0.4, 0.92], whole: true, tint: 0x8ad0d0, scale: 1.12, hp: 1.35, atk: 1.15, speed: 1, reward: 1.5, frenzy: 1.35, hint: '가라앉은 파수꾼: 체력이 절반 아래면 빨라짐. 뼈 무더기까지 부숴야 끝난다' },
  oldbear: { base: 'bear', sheet: 'oldbear', name: '늙은 외눈 곰', color: [214, 0.18, 1.45], whole: true, tint: 0xf0f6ff, scale: 1.4, hp: 9, atk: 1.45, speed: 1.1, reward: 3.5, king: true, frenzy: 1.25, title: '#dff0ff', hint: '호수의 강적, 늙은 외눈 곰! 내리찍고 난 직후가 빈틈' },

  shade: { base: 'goblin', name: '그림자 고블린', color: [268, 0.9, 1.1], tint: 0xc09aff, scale: 1, hp: 1.1, atk: 1.15, speed: 1.35, reward: 1.6, night: true, hint: '보랏빛 그림자 고블린: 밤에만 출몰, 빠른 걸음. 등을 보이면 위험' },
  moonwolf: { base: 'wolf', name: '달그림자 늑대', color: [262, 0.5, 1.1], whole: true, tint: 0xc0a8ff, scale: 1.05, hp: 1.15, atk: 1.15, speed: 1.1, reward: 1.6, night: true, frenzy: 1.35, hint: '보랏빛 달그림자 늑대: 체력이 절반 아래로 떨어지면 빨라짐' },
  nightwitch: { base: 'witch', name: '밤안개 마녀', color: [270, 0.6, 1.15], whole: true, tint: 0xc8a0ff, scale: 1.05, hp: 1.2, atk: 1.15, speed: 1.05, reward: 1.6, night: true, death: 'pool', hint: '보랏빛 밤안개 마녀: 쓰러진 자리에 독 웅덩이' },
  nightdrake: { base: 'drake', name: '밤불 드레이크', color: [176, 0.7, 1.1], whole: true, tint: 0x80f0e0, scale: 1.05, hp: 1.15, atk: 1.15, speed: 1.05, reward: 1.6, night: true, death: 'blast', hint: '청록빛 밤불 드레이크: 쓰러지며 폭발. 붉은 원에서 이탈' },
  huntgoblin: { ...HUNTER, base: 'goblin', dye: 'shade', color: [268, 0.9, 1.1], tint: 0xc09aff, scale: 1.6, hp: 40, atk: 3, speed: 1.2 },
  huntwolf: { ...HUNTER, base: 'wolf', dye: 'moonwolf', color: [262, 0.5, 1.1], whole: true, tint: 0xc0a8ff, scale: 1.5, hp: 13, atk: 1.8, speed: 1.1 },
  huntwitch: { ...HUNTER, base: 'witch', dye: 'nightwitch', color: [270, 0.6, 1.15], whole: true, tint: 0xc8a0ff, scale: 1.4, hp: 12, atk: 2, speed: 1.1 },
  huntdrake: { ...HUNTER, base: 'drake', dye: 'nightdrake', color: [176, 0.7, 1.1], whole: true, tint: 0x80f0e0, scale: 1.5, hp: 13, atk: 1.7, speed: 1.05 },
};

/** 지역마다 밤에 나오는 몬스터 [보통, 사냥꾼]. 그 지역에 원래 있는 몬스터여야 한다 (그림을 따로 받지 않으므로) */
export const NIGHT_FOES: Partial<Record<string, [VariantId, VariantId]>> = {
  field: ['shade', 'huntgoblin'],
  forest: ['moonwolf', 'huntwolf'],
  swamp: ['nightwitch', 'huntwitch'],
  volcano: ['nightdrake', 'huntdrake'],
};
/** 색을 입힌 그림의 이름 */
export const dyeOf = (id: VariantId): VariantId => VARIANTS[id].dye ?? id;
