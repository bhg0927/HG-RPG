/**
 * 거대 필드 보스 「거인」: 어디에 살고, 얼마나 세고, 어떻게 싸우는지. 수치 조정은 이 파일에서.
 * 하루의 흐름과 보상 규칙은 systems/giants.ts
 */
import type { EnemyStats } from '../config';
import type { RegionId } from './items';

const deg = (d: number) => (d * Math.PI) / 180;

/** 몬스터 종류 이름 = 그림 파일 이름 */
export type GiantKind = 'giant' | 'moonwolf' | 'crystalgiant' | 'mirehydra' | 'lavagiant';

/**
 * 공격. 모두 붉은 예고가 먼저 뜬다 (시간은 ms, 거리는 px). 거인마다 tune 으로 바꿔 쓴다
 */
export const GIANT = {
  /** 발 구르기: 발밑 원 */
  stomp: { radius: 58, windup: 1150, mult: 1 },
  /** 팔 휘두르기: 앞쪽 부채꼴. 다리 사이나 등 뒤로 피한다 */
  sweep: { reach: 88, halfAngle: deg(62), windup: 1000, mult: 1.05 },
  /** 멀리서 떨어뜨리기: n = [처음, 분노한 뒤]. after 는 떨어진 자리에 남는 것 (바위 · 터지는 수정 · 웅덩이) */
  rock: { radius: 24, windup: 1250, mult: 0.85, stayMs: 6000, n: [1, 3] as [number, number], spread: 46, after: 'rock' as 'rock' | 'burst' | 'pool' | 'none' },
  /** 땅 가르기: 앞으로 곧게. lines 갈래, burnMs 동안 불타는 자국 */
  crack: { length: 200, width: 30, windup: 1150, mult: 1.1, lines: 1, fan: deg(32), burnMs: 0 },
  /** 뛰어 덮치기: 서 있던 자리로 */
  pounce: { radius: 44, windup: 950, leapMs: 360, mult: 1 },
  /** 달려들기: 곧게 달린다 */
  dash: { length: 170, width: 38, windup: 850, runMs: 330, mult: 1.1 },
  /** 덮치기: 체력이 절반 아래일 때만. 크지만 예고가 길고, 끝나면 한참 못 일어난다 */
  crash: { radius: 98, ahead: 34, windup: 2300, mult: 1.7, everyMs: 14000, restMs: 2200 },
  /** 휩쓸기: 체력이 절반 아래일 때만. 몸 곁(inner)만 안전하다 */
  flood: { inner: 50, radius: 165, windup: 2500, mult: 1.6, everyMs: 14000, restMs: 2400 },
  /** 다리에 피해가 쌓이면 (최대 체력의 비율) 무릎을 꿇고 심장석이 드러난다 */
  kneel: { at: 0.2, ms: 6000, mult: 1.5 },
  /** 땅에 남은 독 · 용암: 밟고 있으면 */
  pool: { mult: 0.3, tickMs: 700, ms: 4500, radius: 17 },
  recoverMs: 850,
  gapMs: [500, 950] as [number, number],
  phase2: { below: 0.5, pace: 1.15 },
};
type Tune = { [K in keyof typeof GIANT]?: (typeof GIANT)[K] extends number | unknown[] ? (typeof GIANT)[K] : Partial<(typeof GIANT)[K]> };
export type GiantAttack = 'stomp' | 'sweep' | 'rock' | 'crack' | 'pounce' | 'dash' | 'crash' | 'flood';

export interface GiantDef {
  kind: GiantKind;
  name: string;
  /** 도감에 적을 사는 곳 */
  where: string;
  title: string;
  /** 권장 레벨. 싸우는 동안에는 구역 레벨 대신 이 값으로 레벨 차를 셈한다 */
  level: number;
  /** 싸움터 한가운데 (칸) */
  x: number;
  y: number;
  /** 거인이 걸어 다니는 반지름 (0 = 제자리) · 이만큼 멀어지면 싸움을 그만둔다 (칸) */
  roam: number;
  leash: number;
  /** 장비 단계 (전리품) */
  tier: number;
  stats: EnemyStats;
  /** 가까이 · 중간 · 멀리서 쓰는 공격과, 분노한 뒤의 큰 공격 */
  moves: { near: GiantAttack[]; mid: GiantAttack[]; far: GiantAttack[]; big: 'crash' | 'flood' };
  tune?: Tune;
  look: {
    /** 그림 크기, 그림자 폭 */
    size: number;
    shadow: number;
    /** 공격 동작 전체 = 예고 시간 × 이 값 (그림마다 내려치는 순간이 다르다) */
    smash: number;
    /** 무릎 꿇은 그림 · 큰 공격 뒤 지친 그림 (쓰러지는 동작의 몇 번째) */
    kneel: number;
    tired: number;
    /** 심장석 높이 (키의 비율) */
    core: number;
    /** 흙먼지 · 휘두르기 · 떨어지는 것 · 땅에 남는 것 */
    dust: [number, number, number];
    slash: number;
    rock: number;
    pool: number;
    /** 분위기 색 (체력 막대 · 처치 연출) */
    glow: number;
  };
  say: { wake: string; tip: string; kneel: string; big: string; rage: string; quit: string };
}

const STONE = { size: 1.5, shadow: 0.55, smash: 7 / 4, kneel: 2, tired: 3, core: 0.27 };

export const GIANTS: Partial<Record<RegionId, GiantDef>> = {
  field: {
    kind: 'giant',
    name: '이끼 거인',
    where: '변경 초원 · 옛 전쟁터',
    title: '거인을 무릎 꿇린 자',
    level: 10,
    x: 37,
    y: 31,
    roam: 7,
    leash: 14,
    tier: 4,
    stats: { name: '들판의 거인 「이끼 거인」', hp: 23000, atk: 108, def: 14, speed: 30, radius: 12, knockbackTaken: 0 },
    moves: { near: ['stomp', 'sweep', 'stomp', 'sweep', 'crack'], mid: ['sweep', 'crack', 'rock'], far: ['rock', 'crack'], big: 'crash' },
    look: { ...STONE, dust: [0x8a7a58, 0x5c5040, 0x7a9a4a], slash: 0xd6e8b0, rock: 0xb4b894, pool: 0, glow: 0x9be05a },
    say: {
      wake: '땅이 울립니다… 옛 전쟁터에서 이끼 거인이 깨어났습니다',
      tip: '다리를 계속 때리면 무릎을 꿇고 가슴의 심장석이 드러납니다',
      kneel: '심장석 노출! 몰아치세요',
      big: '덮쳐 온다! 멀리 달아나세요',
      rage: '거인이 분노합니다! 온몸으로 덮쳐 오니 크게 물러서세요',
      quit: '거인이 발길을 돌렸습니다. 상처는 이끼가 메웁니다',
    },
  },
  forest: {
    kind: 'moonwolf',
    name: '달빛 늑대',
    where: '검은 숲 · 늑대 뼈밭',
    title: '달을 쫓은 자',
    level: 19,
    x: 37,
    y: 33,
    roam: 6,
    leash: 13,
    tier: 5,
    stats: { name: '숲의 거인 「달빛 늑대」', hp: 44000, atk: 183, def: 20, speed: 46, radius: 12, knockbackTaken: 0 },
    moves: { near: ['sweep', 'pounce', 'sweep', 'dash'], mid: ['pounce', 'dash', 'rock'], far: ['dash', 'rock', 'pounce'], big: 'crash' },
    tune: {
      sweep: { reach: 72, windup: 820, mult: 0.95 },
      rock: { radius: 22, windup: 900, n: [3, 5], spread: 40, after: 'none', mult: 0.75 },
      crash: { radius: 88, ahead: 0, windup: 2100, restMs: 2200 },
      gapMs: [350, 700],
      recoverMs: 700,
    },
    look: { size: 1.5, shadow: 0.62, smash: 2, kneel: 2, tired: 3, core: 0.3, dust: [0x6a7a88, 0x46586a, 0xbfe0f0], slash: 0xc8f0ff, rock: 0xbfe8ff, pool: 0, glow: 0x9fdcff },
    say: {
      wake: '숲이 숨을 죽입니다… 늑대 뼈밭에서 달빛 늑대가 깨어났습니다',
      tip: '달려든 뒤가 빈틈입니다. 계속 때리면 쓰러져 심장석이 드러납니다',
      kneel: '쓰러졌다! 심장석을 노리세요',
      big: '높이 뛰어오른다! 원 밖으로 달아나세요',
      rage: '달빛 늑대가 달을 부릅니다! 달빛이 더 많이 떨어집니다',
      quit: '달빛 늑대가 뼈밭으로 돌아갔습니다. 달빛이 상처를 아뭅니다',
    },
  },
  mine: {
    kind: 'crystalgiant',
    name: '수정 거인',
    where: '버려진 광산 · 수정 동굴',
    title: '수정을 깨뜨린 자',
    level: 28,
    x: 98,
    y: 16,
    roam: 5,
    leash: 13,
    tier: 6,
    stats: { name: '광산의 거인 「수정 거인」', hp: 77000, atk: 336, def: 30, speed: 28, radius: 12, knockbackTaken: 0 },
    moves: { near: ['stomp', 'crack', 'sweep', 'crack'], mid: ['crack', 'rock', 'sweep'], far: ['rock', 'crack'], big: 'crash' },
    tune: { crack: { lines: 3, width: 24, length: 180, windup: 1250, mult: 1 }, rock: { n: [2, 4], after: 'burst', stayMs: 1500, radius: 20, mult: 0.75 } },
    look: { ...STONE, dust: [0x5a5a80, 0x8a7ae0, 0x9fe8ff], slash: 0xc0b8ff, rock: 0xa8b0ff, pool: 0, glow: 0x9a8aff },
    say: {
      wake: '갱도가 떨립니다… 수정 동굴에서 수정 거인이 깨어났습니다',
      tip: '떨어진 수정은 잠시 뒤 터집니다. 가시 사이의 틈으로 비키세요',
      kneel: '수정이 갈라졌다! 심장석을 노리세요',
      big: '무너져 내린다! 멀리 달아나세요',
      rage: '수정 거인이 빛을 뿜습니다! 떨어지는 수정이 늘어납니다',
      quit: '수정 거인이 동굴로 돌아갔습니다. 금 간 자리에 수정이 다시 자랍니다',
    },
  },
  swamp: {
    kind: 'mirehydra',
    name: '늪의 어미',
    where: '안개 늪 · 갈대섬',
    title: '늪을 잠재운 자',
    level: 37,
    x: 115,
    y: 63,
    roam: 0,
    leash: 14,
    tier: 7,
    stats: { name: '늪의 거인 「늪의 어미」', hp: 110000, atk: 567, def: 38, speed: 0, radius: 16, knockbackTaken: 0 },
    moves: { near: ['stomp', 'sweep', 'rock', 'crack'], mid: ['sweep', 'crack', 'rock'], far: ['rock', 'crack'], big: 'flood' },
    tune: {
      stomp: { radius: 62, windup: 1100 },
      sweep: { reach: 104, halfAngle: deg(48), windup: 950 },
      crack: { lines: 2, fan: deg(26), width: 28, length: 190, windup: 1100, mult: 1 },
      rock: { n: [3, 5], after: 'pool', radius: 20, windup: 1150, mult: 0.7, spread: 52 },
    },
    look: { size: 1.7, shadow: 0.78, smash: 1.6, kneel: 3, tired: 2, core: 0.22, dust: [0x5a7048, 0x6a4a80, 0x9a7ac0], slash: 0xe0b8ff, rock: 0xb070ff, pool: 0x8a4ad0, glow: 0xb07aff },
    say: {
      wake: '늪이 끓어오릅니다… 갈대섬에서 늪의 어미가 고개를 들었습니다',
      tip: '한자리에서 움직이지 않습니다. 독 웅덩이를 피해 돌면서 때리세요',
      kneel: '머리를 떨궜다! 심장석을 노리세요',
      big: '늪이 뒤집힌다! 몸 바로 곁으로 붙으세요',
      rage: '늪의 어미가 울부짖습니다! 큰 물결이 오면 달아나지 말고 몸 곁으로',
      quit: '늪의 어미가 고개를 돌렸습니다. 상처가 아뭅니다',
    },
  },
  volcano: {
    kind: 'lavagiant',
    name: '용암 거인',
    where: '잿불 화산 · 봉인의 제단',
    title: '용암을 식힌 자',
    level: 47,
    x: 76,
    y: 35,
    roam: 6,
    leash: 14,
    tier: 8,
    stats: { name: '화산의 거인 「용암 거인」', hp: 157000, atk: 646, def: 48, speed: 31, radius: 12, knockbackTaken: 0 },
    moves: { near: ['stomp', 'sweep', 'crack', 'sweep'], mid: ['crack', 'sweep', 'rock'], far: ['rock', 'crack'], big: 'crash' },
    tune: { crack: { burnMs: 3500, width: 28, length: 190 }, rock: { n: [2, 4], after: 'pool', radius: 22, mult: 0.8 }, crash: { mult: 1.6 } },
    look: { ...STONE, dust: [0x3a2a28, 0xff7a20, 0xffc040], slash: 0xffb060, rock: 0xff7a30, pool: 0xff5a10, glow: 0xff7a20 },
    say: {
      wake: '땅이 달아오릅니다… 봉인의 제단 앞에서 용암 거인이 깨어났습니다',
      tip: '갈라진 땅은 한동안 불탑니다. 불이 없는 쪽으로 돌면서 때리세요',
      kneel: '몸이 식었다! 심장석을 노리세요',
      big: '덮쳐 온다! 멀리 달아나세요',
      rage: '용암 거인이 끓어오릅니다! 떨어지는 불덩이가 늘어납니다',
      quit: '용암 거인이 돌아갔습니다. 식은 몸이 다시 달아오릅니다',
    },
  },
};

export const GIANT_DEFS = Object.values(GIANTS);
const KINDS = new Set<string>(GIANT_DEFS.map((d) => d.kind));
export const isGiant = (kind: string | undefined): kind is GiantKind => !!kind && KINDS.has(kind);
export const giantOf = (kind: string | undefined): GiantDef | undefined => GIANT_DEFS.find((d) => d.kind === kind);

/** 이 레벨부터 멀리서도 깨어난 것을 알린다 (막 온 사람을 놀라게 하지 않게) */
export const tellLevel = (d: GiantDef) => d.level - 3;

/** 거인 장비와 바꾸는 데 드는 심장석 */
export const HEART_COST = 3;
/** 두 번째부터 거인 장비가 바로 나올 확률 */
export const GIANT_GEAR_CHANCE = 0.25;
