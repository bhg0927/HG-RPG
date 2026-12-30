/**
 * 구해 오는 사람들: 어디서 어떻게 구하고, 무엇을 부탁하고, 요새에서 어디에 서는지.
 * 사람을 더할 때는 PEOPLE 에 한 줄을 더한다 (이름표 · 얼굴 · 대화 · 지도 표시 · 저장이 모두 여기서 나온다).
 * 글 규칙은 이야기와 같다: 말풍선 하나에 두 문장 · 75자까지, 한 번에 다섯 개까지 (tests/people.test.ts 가 지킨다).
 */
import type { Line } from './chapters';
import type { Materials } from './crafting';
import type { NormalKind } from './foes';
import type { RegionId } from './items';

export type PersonId = 'farmer' | 'hunter' | 'charcoal' | 'peddler' | 'miner' | 'apprentice' | 'fisher' | 'monk' | 'artisan' | 'archivist' | 'sledder' | 'herbalist' | 'ringer' | 'runner';
/** 사람이 사는 넓은 지도: 다섯 지역과 얼어붙은 호수 */
export type FolkMap = RegionId | 'lake';
type Pt = readonly [number, number];

export interface Reward {
  materials?: Materials;
  /** 보석 열쇠 (종류 + 등급) */
  gems?: string[];
}

export interface Pick {
  id: string;
  label: string;
  /** 고른 뒤의 대답 */
  reply: string;
}

/** 있는 그림 한 조각 (그림판 + 이름) */
export interface Piece {
  tex: 'lpc-town' | 'lpc-mine' | 'lpc-dungeon' | 'lpc-forest';
  frame: string;
  /** 놓는 자리에서 옆 · 위로 (게임 단위) */
  dx?: number;
  up?: number;
  /** frame 뒤에 0, 1, 2… 를 붙여 움직인다 */
  frames?: number;
  tint?: number;
  /** 빛 색 */
  glow?: number;
}

/** 부탁이 끝나면 요새에 놓이는 것: 자리(칸, 아래 가운데)와 고른 것마다의 그림 */
export interface Decor {
  x: number;
  y: number;
  /** 연못: 물 그림을 깔고 밟지 못하게 한다 */
  pond?: boolean;
  picks: Record<string, Piece[]>;
}

export interface Errand {
  title: string;
  map: FolkMap;
  place: string;
  /** 찾는 자리 (칸) */
  x: number;
  y: number;
  /** 그 자리에 뜨는 이름 · 지도에 적히는 이름 */
  name: string;
  /** 그 자리에 보이는 것 (없으면 반짝임만) */
  thing?: 'dog' | Piece;
  /** 있으면 지키기: 차례로 오는 무리 */
  waves?: NormalKind[][];
  ask: Line[];
  /** 부탁을 맡은 동안 다시 말을 걸면 */
  remind: string;
  /** 그 자리에서 찾았을 때 */
  found: Line[];
  /** 돌아와서. 마지막 줄에서 고른다 */
  back: Line[];
  picks: Pick[];
  /** 나중에 다시 고르는 단추 */
  again: string;
  reward: Reward;
}

export interface PersonDef {
  id: PersonId;
  name: string;
  map: FolkMap;
  place: string;
  x: number;
  y: number;
  /** 둘러싼 몬스터: 물리쳐야 말을 걸 수 있다 */
  ring?: NormalKind[];
  /** 발자국: 처음 자리에서 그 사람이 있는 데까지 */
  trail?: Pt[];
  /** 데려다줄 곳 */
  bring?: { x: number; y: number; name: string };
  /** 발자국을 처음 찾았을 때 · 데려오다 싸움이 나면 하는 말 */
  told?: string;
  hide?: string;
  /** 멀리서 들리는 말 */
  cry: string;
  rumor: string;
  hello: Line[];
  /** 데려다준 뒤 */
  thanks?: Line[];
  reward: Reward;
  errand: Errand;
  /** 요새에서 서는 자리 (칸): 낮 · 밤 */
  day: Pt;
  night: Pt;
  decor?: Decor;
  chat: { day: string[]; night: string[] };
}

const F = '농부 마로';
const H = '사냥꾼 로웬';
const C = '숯장이 도르간';
const P = '행상 타냐';
const M = '광부 하겐';
const A = '견습 미카';
const U = '낚시꾼 울라프';
const N = '수도사 엘리안';
const B = '장인 발렌';
const I = '기록관 이졸데';
const L = '썰매꾼 아르네';
const G = '약초꾼 시그리드';
const O = '종지기 오스발';
const R = '심부름꾼 베른트';
/** 돌받침 */
const BASE: Piece = { tex: 'lpc-dungeon', frame: 'pillar1' };

export const PEOPLE: PersonDef[] = [
  {
    id: 'farmer', name: F, map: 'field', place: 'farm', x: 23, y: 98,
    ring: ['slime', 'slime', 'slime', 'goblin'],
    cry: '여기요! 도와주세요!',
    rumor: '변경 초원 「버려진 농장」에서 도와 달라는 소리가 들린다고 한다.',
    hello: [
      { who: F, mood: 'shock', text: '살았다! 두고 온 농기구를 챙기러 왔다가 이 꼴이 됐지 뭔가.' },
      { who: F, mood: 'sad', text: '이 밭은 이제 틀렸네. 요새에 빈 땅이 있다면 거기서 다시 갈아 보겠네.' },
    ],
    reward: { materials: { jelly: 6, fang: 2 } },
    errand: {
      title: '마로의 씨앗 주머니', map: 'field', place: 'flowers', x: 42, y: 114, name: '씨앗 주머니',
      ask: [
        { who: F, mood: 'sad', text: '밭은 갈아 놨는데 심을 씨앗이 없네. 도망치다 주머니를 떨어뜨렸거든.' },
        { who: F, text: '초원 남쪽 「들꽃 언덕」 꽃밭 어디쯤일 걸세. 지나는 길에 찾아봐 주겠나?' },
      ],
      remind: '씨앗 주머니는 초원 「들꽃 언덕」에 있을 걸세. 급할 것 없으니 지나는 길에 봐 주게.',
      found: [{ text: '꽃 사이에 낡은 주머니가 떨어져 있습니다. 씨앗은 젖지 않았습니다.' }],
      back: [
        { who: F, mood: 'happy', text: '이거야! 할머니 때부터 내려온 씨앗이라네.' },
        { who: F, text: '밭은 하나뿐인데 씨앗은 두 가지야. 무얼 심으면 좋겠나?' },
      ],
      picks: [
        { id: 'flower', label: '꽃을 심자', reply: '좋지! 요새에 꽃이 피는 건 십 년 만일 걸세.' },
        { id: 'crop', label: '채소를 심자', reply: '든든한 생각이야. 가을엔 모두 호박죽을 먹겠군.' },
      ],
      again: '밭을 바꿔 심자고 한다',
      reward: { materials: { ore: 3, jelly: 8 }, gems: ['emerald1'] },
    },
    day: [6.4, 19.9], night: [13.9, 20.7],
    chat: {
      day: ['흙이 좋아. 돌만 좀 골라내면 되겠어.', '슬라임이 지나간 땅이 의외로 기름지다네. 알고 싶진 않았지만.', '비가 오는 날엔 물을 안 줘도 되니 그것만큼은 좋더군.'],
      night: ['불가에 앉으니 농장 생각이 나는군. 그래도 여기 밤이 더 조용해.', '일찍 자야 하는데, 하르크 대장 이야기가 재미있어서 말이야.'],
    },
  },
  {
    id: 'hunter', name: H, map: 'field', place: 'grave', x: 14, y: 79,
    trail: [[55, 86], [49, 84], [42, 81], [33, 77], [25, 73], [17, 73]],
    bring: { x: 53, y: 88, name: '남쪽 갈림길' },
    told: '다리를 저는 발자국', hide: '숨어 있겠소!',
    cry: '거기 누구 있소?',
    rumor: '변경 초원 「남쪽 갈림길」 길잡이 돌 옆에서 다리를 저는 발자국이 서쪽으로 이어진다고 한다.',
    hello: [
      { who: H, text: '발자국을 따라왔군. 눈이 좋소.' },
      { who: H, mood: 'sad', text: '덫에 발목을 다쳐 길을 못 찾겠소. 「남쪽 갈림길」 비석까지만 같이 가 주시오.' },
    ],
    thanks: [
      { who: H, text: '여기부터는 길을 아오. 신세를 졌소.' },
      { who: H, mood: 'sad', text: '검은 숲의 내 오두막은 늑대 차지가 됐소. 당분간 요새에서 지내야겠군.' },
    ],
    reward: { materials: { fang: 8 } },
    errand: {
      title: '로웬의 사냥개', map: 'field', place: 'well', x: 80, y: 114, name: '사냥개', thing: 'dog',
      waves: [['goblin', 'goblin'], ['goblin', 'goblin', 'slime']],
      ask: [
        { who: H, text: '덫에 걸렸을 때 사냥개를 먼저 보냈소. 영리한 녀석이라 물가에 숨었을 거요.' },
        { who: H, text: '초원 남동쪽 「옛 우물」을 봐 주겠소? 고블린이 냄새를 맡기 전에.' },
      ],
      remind: '녀석은 초원 「옛 우물」 근처에 있을 거요. 고블린이 꼬일 테니 조심하시오.',
      found: [{ text: '사냥개가 손을 핥더니 요새 쪽으로 달려갑니다. 길을 아는 모양입니다.' }],
      back: [
        { who: H, mood: 'happy', text: '녀석이 먼저 와서 꼬리를 흔들더군. 고맙소.' },
        { who: H, text: '실은 아직 이름이 없소. 구해 준 사람이 지어 주는 게 좋겠지.' },
      ],
      picks: [
        { id: 'bam', label: '밤톨', reply: '밤톨. 털 색에 딱 맞는군.' },
        { id: 'wind', label: '바람', reply: '바람. 뛰는 걸 보면 그 이름이 맞소.' },
        { id: 'bori', label: '보리', reply: '보리라, 부르기 좋군. 벌써 돌아보지 않소.' },
      ],
      again: '사냥개 이름을 다시 짓는다',
      reward: { materials: { ore: 3, fang: 8 }, gems: ['topaz1'] },
    },
    day: [20.9, 17.3], night: [17.7, 21.5],
    chat: {
      day: ['발목은 거의 나았소. 활시위도 새로 걸었고.', '고블린은 바람을 등지고 다가가면 모르오. 다가가고 싶다면 말이지만.', '숲의 늑대는 무리의 맨 뒤를 보시오. 우두머리는 늘 거기 있소.'],
      night: ['밤에는 눈빛이 먼저 보이오. 보랏빛이면 사냥꾼 놈이니 조심하시오.', '불이 있으니 녀석이 먼저 잠들었소.'],
    },
  },
  {
    id: 'charcoal', name: C, map: 'forest', place: 'kiln', x: 66, y: 115,
    ring: ['wolf', 'wolf'],
    cry: '이놈들, 저리 가!',
    rumor: '검은 숲 「숯가마터」에서 연기가 다시 오르는데, 늑대 소리도 함께 들린다고 한다.',
    hello: [
      { who: C, mood: 'shock', text: '휴, 부지깽이 하나로 버티는 것도 한계였어. 고맙네.' },
      { who: C, mood: 'sad', text: '숯은 다 탔고 늑대는 또 올 테지. 요새 화덕이나 봐 주며 살아야겠어.' },
    ],
    reward: { materials: { pelt: 6 } },
    errand: {
      title: '도르간의 도끼', map: 'forest', place: 'biglog', x: 42, y: 65, name: '낡은 도끼',
      ask: [
        { who: C, mood: 'sad', text: '숯을 구우려면 도끼가 있어야 하는데 숲에 두고 왔지 뭔가.' },
        { who: C, text: '검은 숲 「쓰러진 거목」에 박아 뒀을 거야. 지나는 길에 가져다주겠나?' },
      ],
      remind: '도끼는 검은 숲 「쓰러진 거목」 둘레에 있을 거야. 천천히 봐 주게.',
      found: [{ text: '이끼 낀 통나무 곁에 자루가 반들반들한 도끼가 박혀 있습니다.' }],
      back: [
        { who: C, mood: 'happy', text: '이 자루, 아버지가 깎은 거라네. 답례로 마당에 화로를 하나 놓지.' },
        { who: C, text: '소금을 뿌리면 불이 푸르게 타거든. 어느 쪽이 좋겠나?' },
      ],
      picks: [
        { id: 'red', label: '붉은 불', reply: '역시 불은 붉어야지. 밤마다 꺼지지 않게 봐 두겠네.' },
        { id: 'blue', label: '푸른 불', reply: '눈이 높군. 멀리서도 우리 요새인 줄 알 거야.' },
      ],
      again: '화로 불빛을 바꿔 달라고 한다',
      reward: { materials: { ore: 4, pelt: 8 }, gems: ['ruby2'] },
    },
    day: [7.6, 15.6], night: [15, 21.8],
    decor: {
      x: 8.9, y: 16.3,
      picks: {
        red: [BASE, { tex: 'lpc-town', frame: 'fire', frames: 5, up: 19, glow: 0xff9040 }],
        blue: [BASE, { tex: 'lpc-town', frame: 'fire', frames: 5, up: 19, tint: 0x70b0ff, glow: 0x4090ff }],
      },
    },
    chat: {
      day: ['좋은 숯은 두드리면 쇳소리가 나지. 고른 영감도 이건 인정하더군.', '손이 검다고 놀라지 말게. 이게 원래 색이야.'],
      night: ['불은 거짓말을 안 해. 젖은 나무를 넣으면 바로 투덜대거든.', '늑대 소리가 안 들리니 오히려 잠이 안 오는군.'],
    },
  },
  {
    id: 'peddler', name: P, map: 'forest', place: 'cart', x: 107, y: 82,
    trail: [[72, 71], [78, 79], [87, 80], [96, 80]],
    told: '짐을 끌고 간 자국',
    cry: '누구 없어요?',
    rumor: '검은 숲 「숲속 갈림길」에서 동쪽으로 짐을 끌고 간 자국이 나 있다고 한다.',
    hello: [
      { who: P, mood: 'shock', text: '어머, 사람이다! 바퀴가 부러져서 꼼짝도 못 하고 있었어요.' },
      { who: P, mood: 'happy', text: '길은 알아요, 혼자 갈 용기가 없었을 뿐이죠. 요새에서 만나요!' },
    ],
    reward: { materials: { pelt: 4, fang: 6 } },
    errand: {
      title: '타냐의 짐 꾸러미', map: 'forest', place: 'ring', x: 80, y: 65, name: '짐 꾸러미', thing: { tex: 'lpc-mine', frame: 'box1' },
      waves: [['wolf', 'wolf'], ['wolf', 'wolf', 'slinger']],
      ask: [
        { who: P, mood: 'sad', text: '급히 숨느라 짐 하나를 버섯 옆에 묻어 뒀어요. 육포가 들었는데…' },
        { who: P, text: '검은 숲 「버섯 고리」예요. 꺼내면 늑대가 냄새를 맡을 테니 조심하세요.' },
      ],
      remind: '짐은 검은 숲 「버섯 고리」에 있어요. 늑대가 올 테니 준비하고 가세요!',
      found: [{ text: '꾸러미를 챙겼습니다. 육포는 몇 조각 줄어 있습니다.' }],
      back: [
        { who: P, mood: 'happy', text: '제 짐! 육포는… 뭐, 늑대도 먹고살아야죠.' },
        { who: P, text: '이제 여기서 장사를 해 볼까 해요. 수레에 어떤 깃발을 달까요?' },
      ],
      picks: [
        { id: 'red', label: '붉은 깃발', reply: '눈에 확 띄겠네요. 브람 아저씨가 샘내겠어요.' },
        { id: 'blue', label: '푸른 깃발', reply: '시원해 보여요. 비싼 물건을 파는 집 같고요.' },
      ],
      again: '수레 깃발을 바꾸자고 한다',
      reward: { materials: { ore: 4, pelt: 8 }, gems: ['sapphire2'] },
    },
    day: [19, 8.4], night: [19.8, 5.9],
    decor: {
      x: 20.9, y: 7.8,
      picks: {
        red: [{ tex: 'lpc-town', frame: 'cart' }, { tex: 'lpc-town', frame: 'banner', dx: 12, up: 6 }],
        blue: [{ tex: 'lpc-town', frame: 'cart' }, { tex: 'lpc-town', frame: 'banner-blue', dx: 12, up: 6 }],
      },
    },
    chat: {
      day: ['물건은 아직 없어요. 하지만 깃발이 있으니 반은 된 거죠.', '브람 아저씨랑은 경쟁이 아니에요. 아저씨만 그렇게 생각해요.'],
      night: ['여관 이불이 얼마나 푹신한지 아세요? 짐마차에선 상상도 못 해요.', '숲에선 밤이 무서웠는데, 여기선 밤이 제일 좋아요.'],
    },
  },
  {
    id: 'miner', name: M, map: 'mine', place: 'mess', x: 20, y: 41,
    ring: ['kobold', 'skeleton'],
    cry: '여기 사람 있다!',
    rumor: '버려진 광산 「버려진 식당」에서 누군가 냄비를 두드린다고 한다.',
    hello: [
      { who: M, mood: 'happy', text: '냄비를 두드린 보람이 있군! 사흘째 콩 통조림만 먹었어.' },
      { who: M, text: '갱도는 눈 감고도 나가지. 저 코볼트 놈들만 아니었으면 말이야.' },
    ],
    reward: { materials: { bone: 8 } },
    errand: {
      title: '하겐의 등잔', map: 'mine', place: 'lamp', x: 72, y: 23, name: '하겐의 등잔', thing: { tex: 'lpc-mine', frame: 'lampoff' },
      ask: [
        { who: M, mood: 'sad', text: '쫓기다가 등잔을 놓고 왔어. 동료들 이름을 새겨 둔 물건이야.' },
        { who: M, text: '광산 「등불 쉼터」에 있을 거야. 거기서 다들 쉬곤 했거든.' },
      ],
      remind: '등잔은 광산 「등불 쉼터」에 있을 거야. 서두를 것 없네.',
      found: [{ text: '꺼진 등잔 바닥에 이름 여섯이 새겨져 있습니다. 맨 끝이 하겐입니다.' }],
      back: [
        { who: M, mood: 'happy', text: '그대로군. 다들 먼저 빠져나갔으니 어딘가에서 잘 지낼 거야.' },
        { who: M, text: '캐 두었던 돌이 있는데 요새에 놓고 싶어. 무얼 놓을까?' },
      ],
      picks: [
        { id: 'crystal', label: '푸른 수정', reply: '갱도에서 별 대신 보던 놈이지. 여기서도 빛나는군.' },
        { id: 'gold', label: '반짝이는 광석', reply: '진짜 금은 아니야. 그래도 기분은 내야지!' },
      ],
      again: '놓아둔 돌을 바꾸자고 한다',
      reward: { materials: { ore: 8, bone: 8 }, gems: ['topaz2'] },
    },
    day: [3.8, 13.5], night: [14.6, 17.4],
    decor: { x: 2, y: 13.9, picks: { crystal: [{ tex: 'lpc-mine', frame: 'crystal2', glow: 0x58b8ff }], gold: [{ tex: 'lpc-mine', frame: 'gold' }] } },
    chat: {
      day: ['하늘이 이렇게 높았나. 아직도 고개를 숙이고 걷게 되는군.', '땅을 두드려 보면 알아. 이 요새 밑은 단단해.'],
      night: ['콩 요리만 아니면 뭐든 먹겠어.', '갱도보다 밝은 밤이라니, 사치야.'],
    },
  },
  {
    id: 'apprentice', name: A, map: 'mine', place: 'iron', x: 111, y: 69,
    trail: [[82, 77], [88, 76], [94, 73], [102, 73]],
    bring: { x: 82, y: 76, name: '아래층 갈림길' },
    told: '헤맨 듯한 작은 발자국', hide: '저 숨을게요!',
    cry: '여기가 어디지…',
    rumor: '버려진 광산 「아래층 갈림길」 길잡이 돌에서 작은 발자국이 동쪽으로 헤매고 있다고 한다.',
    hello: [
      { who: A, mood: 'shock', text: '으악, 사람이네요! 좋은 쇠를 찾다가 길을 잃었어요.' },
      { who: A, text: '「아래층 갈림길」 비석까지만 가면 돼요. 거기부턴 길을 외웠거든요.' },
    ],
    thanks: [
      { who: A, mood: 'happy', text: '비석이다! 이제 혼자 갈 수 있어요.' },
      { who: A, mood: 'happy', text: '변경 요새에 고른 아저씨 대장간이 있다죠? 거기서 일을 배울래요.' },
    ],
    reward: { materials: { ore: 4 } },
    errand: {
      title: '미카의 망치', map: 'mine', place: 'crypt', x: 15, y: 67, name: '스승의 망치', thing: { tex: 'lpc-mine', frame: 'pickl' },
      waves: [['skeleton'], ['skeleton']],
      ask: [
        { who: A, mood: 'sad', text: '스승님 망치를 잃어버렸어요. 해골한테 던지고 도망쳤거든요.' },
        { who: A, mood: 'shock', text: '광산 「광부들의 납골당」이에요. 해골들이 화가 많이 났을 텐데…' },
      ],
      remind: '망치는 광산 「광부들의 납골당」에 있어요. 해골이 또 일어날 거예요!',
      found: [{ text: '망치를 주웠습니다. 자루에 「던지지 말 것」이라고 적혀 있습니다.' }],
      back: [
        { who: A, mood: 'happy', text: '찾았다! 던진 건 스승님께 비밀이에요.' },
        { who: A, text: '고른 아저씨가 제 자리를 내준대요. 무얼 먼저 놓을까요?' },
      ],
      picks: [
        { id: 'anvil', label: '작은 모루', reply: '제 모루예요! 오늘부터 매일 두드릴 거예요.' },
        { id: 'rack', label: '무기 걸이', reply: '제가 만든 걸 꼭 걸어 둘 거예요. 언젠가는요.' },
      ],
      again: '대장간 자리를 바꾸자고 한다',
      reward: { materials: { ore: 8, bone: 8 }, gems: ['ruby2'] },
    },
    day: [19, 12.4], night: [14.4, 11.8],
    decor: { x: 18.4, y: 13.8, picks: { anvil: [{ tex: 'lpc-town', frame: 'anvil' }], rack: [{ tex: 'lpc-town', frame: 'rack' }] } },
    chat: {
      day: ['오늘 못을 서른 개 만들었어요. 스물아홉 개는 휘었지만요.', '고른 아저씨는 칭찬할 때 콧수염이 움직여요. 딱 한 번 봤어요.'],
      night: ['화덕 옆이 제일 따뜻해요. 졸다가 앞머리를 태운 적도 있어요.', '내일은 스물여덟 개만 휘게 할 거예요.'],
    },
  },
  {
    id: 'fisher', name: U, map: 'swamp', place: 'fisher', x: 83, y: 117,
    ring: ['toad', 'toad'],
    cry: '두꺼비는 안 잡아!',
    rumor: '안개 늪 「낚시꾼의 움막」에 아직 사람이 산다고 한다. 두꺼비가 더 많다고도 한다.',
    hello: [
      { who: U, mood: 'shock', text: '낚으려던 건 메기였는데, 두꺼비가 나를 낚을 뻔했구먼.' },
      { who: U, text: '물 있는 데면 어디든 좋아. 자네 요새에 물 한 바가지는 있겠지?' },
    ],
    reward: { materials: { venom: 6 } },
    errand: {
      title: '울라프의 낚싯대', map: 'swamp', place: 'raft', x: 60, y: 113, name: '낚싯대', thing: { tex: 'lpc-forest', frame: 'stick1' },
      ask: [
        { who: U, mood: 'sad', text: '낚싯대 없는 낚시꾼은 그냥 물가에 앉은 사람이지.' },
        { who: U, text: '안개 늪 「부서진 뗏목」에 두고 왔어. 물에 안 떠내려갔으면 좋겠는데.' },
      ],
      remind: '낚싯대는 안개 늪 「부서진 뗏목」에 있을 거야. 물고기는 기다려 준다네.',
      found: [{ text: '부러진 널빤지 사이에 낚싯대가 끼어 있습니다. 줄 끝에 장화가 걸려 있습니다.' }],
      back: [
        { who: U, mood: 'happy', text: '장화까지! 짝을 잃어버린 지 오 년 된 놈이야.' },
        { who: U, text: '회관 앞에 작은 못을 팠어. 물가에 무얼 심을까?' },
      ],
      picks: [
        { id: 'lily', label: '연잎을 띄우자', reply: '좋지. 개구리가 앉을 자리도 있어야 하니까.' },
        { id: 'reed', label: '갈대를 심자', reply: '바람 소리가 나겠구먼. 졸기에 딱 좋아.' },
      ],
      again: '못가를 바꿔 심자고 한다',
      reward: { materials: { ore: 5, venom: 8 }, gems: ['sapphire3'] },
    },
    day: [4.7, 7.4], night: [5.3, 11.7],
    decor: {
      x: 2.5, y: 8, pond: true,
      picks: {
        lily: [{ tex: 'lpc-forest', frame: 'lily0', dx: -7, up: 24 }, { tex: 'lpc-forest', frame: 'lily1', dx: 8, up: 17 }, { tex: 'lpc-forest', frame: 'lily1', dx: 3, up: 32 }],
        reed: [{ tex: 'lpc-forest', frame: 'reed0', dx: -14, up: 28 }, { tex: 'lpc-forest', frame: 'reed1', dx: 14, up: 26 }, { tex: 'lpc-forest', frame: 'reed0', dx: 9, up: 31 }],
      },
    },
    chat: {
      day: ['쉿, 방금 물결이 움직였어. …아니, 바람이군.', '이 못에 물고기가 있냐고? 그걸 알면 재미없지.', '두꺼비 녀석들, 여기까지 따라오진 않겠지.'],
      night: ['밤낚시는 귀로 하는 거야. 오늘은 귀도 쉬는 날이고.', '늪의 안개가 가끔 그립기도 해. 아주 가끔.'],
    },
  },
  {
    id: 'monk', name: N, map: 'swamp', place: 'chapel', x: 84, y: 73,
    trail: [[70, 58], [69, 64], [68, 69], [76, 70]],
    told: '맨발로 걸은 발자국',
    cry: '길 잃은 분입니까?',
    rumor: '안개 늪 「가운데 섬」에서 맨발 자국이 「가라앉은 예배당」 쪽으로 이어진다고 한다.',
    hello: [
      { who: N, mood: 'sad', text: '이곳을 지키던 이들은 모두 떠났습니다. 저도 이제 떠날 때가 됐군요.' },
      { who: N, text: '산 사람이 있는 곳에 불을 켜는 것이 제 일이지요. 요새로 가겠습니다.' },
    ],
    reward: { materials: { venom: 6 } },
    errand: {
      title: '엘리안의 작은 종', map: 'swamp', place: 'altar', x: 84, y: 37, name: '작은 종', thing: { tex: 'lpc-town', frame: 'waystone', tint: 0xd8b070 },
      waves: [['toad'], ['toad', 'witch']],
      ask: [
        { who: N, text: '깊은 늪에 스승님의 종이 남아 있습니다. 울리면 늪의 것들이 깨지요.' },
        { who: N, text: '안개 늪 「이끼 낀 제단」입니다. 종을 거두는 동안 지켜 주시겠습니까?' },
      ],
      remind: '종은 안개 늪 「이끼 낀 제단」에 있습니다. 부디 몸조심하십시오.',
      found: [{ text: '종을 거두자 안개가 잠깐 옅어집니다. 멀리서 낮은 소리가 한 번 울립니다.' }],
      back: [
        { who: N, mood: 'happy', text: '이 소리를 다시 들을 줄은 몰랐습니다. 감사합니다.' },
        { who: N, text: '요새에 작은 제단을 두려 합니다. 무엇으로 밝히면 좋을까요?' },
      ],
      picks: [
        { id: 'lamp', label: '따뜻한 등잔', reply: '늦게 돌아오는 분들이 길을 찾기 좋겠습니다.' },
        { id: 'stone', label: '푸른 빛돌', reply: '바람에도 꺼지지 않는 빛이군요. 좋은 뜻입니다.' },
      ],
      again: '제단의 빛을 바꾸자고 한다',
      reward: { materials: { ore: 5, venom: 8 }, gems: ['emerald3'] },
    },
    day: [20.4, 6.2], night: [10.4, 3.9],
    decor: {
      x: 21.9, y: 5.9,
      picks: {
        lamp: [BASE, { tex: 'lpc-mine', frame: 'lamp0', up: 19, glow: 0xffc060 }],
        stone: [BASE, { tex: 'lpc-mine', frame: 'crystal1', up: 19, glow: 0x58b8ff }],
      },
    },
    chat: {
      day: ['오늘도 무사히 돌아오셨군요. 그것으로 충분합니다.', '울라프 님은 낚시를 기도처럼 하십니다. 저보다 오래 앉아 계시지요.'],
      night: ['등불을 켜 두었습니다. 누구든 보고 찾아오도록요.', '별이 잘 보이는 밤입니다. 늪에서는 볼 수 없었지요.'],
    },
  },
  {
    id: 'artisan', name: B, map: 'volcano', place: 'forge', x: 38, y: 80,
    ring: ['spirit', 'spirit', 'drake'],
    cry: '화덕에서 떨어져!',
    rumor: '잿불 화산 「버려진 대장간」에서 망치 소리가 난다고 한다. 유령이라는 말도 있다.',
    hello: [
      { who: B, text: '유령 소문이 났다고? 이 불이 아까워서 남았을 뿐일세.' },
      { who: B, text: '헌데 정령 놈들이 화덕을 제 집인 줄 알더군. 나도 이제 내려가겠네.' },
    ],
    reward: { materials: { scale: 6 } },
    errand: {
      title: '발렌의 조각칼', map: 'volcano', place: 'spring', x: 84, y: 99, name: '조각칼', thing: { tex: 'lpc-mine', frame: 'pick1' },
      ask: [
        { who: B, mood: 'sad', text: '무기는 평생 만들었네. 이제 다른 걸 새겨 보고 싶은데 연장이 없어.' },
        { who: B, text: '잿불 화산 「끓는 웅덩이」에 조각칼을 담가 두었지. 날을 식히려다 잊었네.' },
      ],
      remind: '조각칼은 잿불 화산 「끓는 웅덩이」 가에 있네. 손을 데지 않게 하게.',
      found: [{ text: '웅덩이 가에 조각칼이 놓여 있습니다. 날이 새것처럼 빛납니다.' }],
      back: [
        { who: B, mood: 'happy', text: '날이 살아 있군! 요새에 첫 작품을 세우겠네.' },
        { who: B, text: '두 가지를 생각해 두었어. 자네라면 무얼 세우겠나?' },
      ],
      picks: [
        { id: 'helm', label: '기사의 투구', reply: '이름 없는 기사들을 위해서로군. 정성껏 새기지.' },
        { id: 'skull', label: '용의 뼈', reply: '이긴 자만 세울 수 있는 것이지. 하하, 마음에 드네.' },
      ],
      again: '조각을 바꿔 세우자고 한다',
      reward: { materials: { ore: 6, scale: 6 }, gems: ['ruby3'] },
    },
    day: [20.4, 13.6], night: [20.2, 12.9],
    decor: { x: 21.6, y: 13.8, picks: { helm: [BASE, { tex: 'lpc-mine', frame: 'helm', up: 18 }], skull: [BASE, { tex: 'lpc-dungeon', frame: 'skulls', up: 18 }] } },
    chat: {
      day: ['고른은 좋은 대장장이야. 말해 주지는 않겠지만.', '돌은 쇠보다 고집이 세지. 그래서 재미있네.'],
      night: ['이 화덕은 얌전하군. 화산 불은 밤에도 으르렁댔지.', '밤에는 연장을 놓는 법일세. 이 나이에 겨우 배웠네.'],
    },
  },
  {
    id: 'archivist', name: I, map: 'volcano', place: 'outpost', x: 42, y: 108,
    trail: [[56, 102], [47, 104]],
    told: '종이 조각이 함께 떨어진 발자국',
    cry: '밟지 마세요, 기록이에요!',
    rumor: '잿불 화산 「기슭 갈림길」에서 「기사단 전초기지 잔해」 쪽으로 종이 조각이 흩어져 있다고 한다.',
    hello: [
      { who: I, mood: 'sad', text: '기사단의 마지막 기록을 찾고 있었어요. 여기 있는 건 거의 다 탔네요.' },
      { who: I, text: '남은 것만이라도 옮겨 적어야 해요. 요새에 책상을 빌릴 수 있을까요?' },
    ],
    reward: { materials: { scale: 4, ore: 2 } },
    errand: {
      title: '이졸데의 기록 상자', map: 'volcano', place: 'tower', x: 16, y: 109, name: '기록 상자', thing: { tex: 'lpc-mine', frame: 'box0' },
      waves: [['spirit'], ['spirit', 'drake']],
      ask: [
        { who: I, mood: 'shock', text: '망루에 기록 상자가 하나 더 있어요. 불 정령들이 종이 냄새를 좋아해서…' },
        { who: I, text: '잿불 화산 「그을린 망루」예요. 타기 전에 지켜 주시겠어요?' },
      ],
      remind: '기록 상자는 잿불 화산 「그을린 망루」에 있어요. 불만 안 붙게 해 주세요!',
      found: [{ text: '상자는 무사합니다. 안에는 원정대 서른한 명의 식사 당번표가 들어 있습니다.' }],
      back: [
        { who: I, mood: 'happy', text: '당번표라니, 최고예요! 영웅담에는 이런 게 안 나오거든요.' },
        { who: I, text: '이제 회관 옆에 자리를 잡을게요. 책상에 무얼 올려 둘까요?' },
      ],
      picks: [
        { id: 'box', label: '기록 상자', reply: '누구나 꺼내 볼 수 있게요. 좋은 생각이에요.' },
        { id: 'lamp', label: '밤샘용 등잔', reply: '제 버릇을 벌써 아시네요. 오늘도 늦게까지 쓸게요.' },
      ],
      again: '책상 위를 바꾸자고 한다',
      reward: { materials: { ore: 6, scale: 6 }, gems: ['topaz3'] },
    },
    day: [9.8, 7.6], night: [8, 6.6],
    decor: {
      x: 9, y: 6.1,
      picks: {
        box: [{ tex: 'lpc-dungeon', frame: 'bench' }, { tex: 'lpc-mine', frame: 'box0', up: 11 }],
        lamp: [{ tex: 'lpc-dungeon', frame: 'bench' }, { tex: 'lpc-mine', frame: 'lamp0', up: 11, glow: 0xffc060 }],
      },
    },
    chat: {
      day: ['지금 이야기도 적어 둘까요? 백 년 뒤엔 다 귀한 기록이에요.', '당번표에 「막내」가 열두 번이나 나와요. 늘 설거지였네요.'],
      night: ['한 장만 더 쓰고 잘 거예요. 세 장 전에도 그랬지만요.', '촌장님이 당번표를 보시더니 한참 말씀이 없으셨어요.'],
    },
  },
  // ---- 얼어붙은 호수 (긴 겨울) ----
  {
    id: 'sledder', name: L, map: 'lake', place: 'wreck', x: 88, y: 114,
    ring: ['fox', 'fox', 'fox', 'bear'],
    cry: '여우다! 여우가 짐을 다 물어 간다!',
    rumor: '얼어붙은 호수 「뒤집힌 썰매」 쪽에서 고함 소리가 들린다고 한다.',
    hello: [
      { who: L, mood: 'shock', text: '휴, 짐보다 내가 먼저 털릴 뻔했네! 북쪽 마을로 소금을 나르던 길이야.' },
      { who: L, mood: 'sad', text: '마을은 비었더군, 다들 남쪽으로 떠난 게지. 나도 요새로 가겠네.' },
    ],
    reward: { materials: { pelt: 6, rime: 2 } },
    errand: {
      title: '아르네의 썰매 방울', map: 'lake', place: 'nets', x: 107, y: 108, name: '썰매 방울',
      waves: [['fox', 'fox'], ['fox', 'fox', 'bear']],
      ask: [
        { who: L, text: '썰매에 달던 방울을 잃어버렸네. 눈보라 속에서는 그 소리로 길을 찾거든.' },
        { who: L, text: '호수 기슭 「언 그물 말리는 터」에 걸어 둔 것 같아. 여우들이 반짝이는 걸 좋아하니 조심하게.' },
      ],
      remind: '방울은 기슭의 「언 그물 말리는 터」에 있을 거야. 여우보다 먼저 찾아 주게.',
      found: [{ text: '그물 끝에 작은 놋쇠 방울이 얼어붙어 있습니다. 흔들자 맑은 소리가 멀리까지 퍼집니다.' }],
      back: [
        { who: L, mood: 'happy', text: '이 소리야! 이제 앞이 안 보여도 돌아올 수 있어.' },
        { who: L, text: '썰매를 새로 짜는데 말이야. 짐칸에 무얼 먼저 실어 둘까?' },
      ],
      picks: [
        { id: 'wood', label: '장작', reply: '그래, 길에서 얼어 죽는 사람이 없어야지. 가득 실어 두겠네.' },
        { id: 'salt', label: '소금 통', reply: '하하, 장사꾼 마음을 아는군! 봄이 오면 제일 먼저 떠나겠네.' },
      ],
      again: '썰매의 짐을 바꾸자고 한다',
      reward: { materials: { rime: 4, pelt: 6 }, gems: ['ruby3'] },
    },
    day: [3.2, 15.6], night: [12.9, 21.4],
    decor: { x: 3.6, y: 17.2, picks: { wood: [{ tex: 'lpc-town', frame: 'logs' }], salt: [{ tex: 'lpc-town', frame: 'barrels' }] } },
    chat: {
      day: ['얼음은 소리로 알아. 쩍 하고 울면 아직 괜찮고, 조용하면 뛰어야 해.', '방울 소리가 들리면 비켜 주게. 썰매는 멈추는 게 제일 어렵거든.'],
      night: ['북쪽 밤은 여기보다 두 배는 길어. 이야깃거리도 두 배고.', '빈 마을을 지나올 때는 방울도 울리지 않더군. 기분 탓이겠지.'],
    },
  },
  {
    id: 'herbalist', name: G, map: 'lake', place: 'sleigh', x: 76, y: 77,
    trail: [[46, 86], [55, 88], [64, 89], [71, 83]],
    bring: { x: 38, y: 80, name: '얼음 낚시터' },
    told: '가늘고 급한 발자국', hide: '곰이에요? 곰이죠?',
    cry: '여기 사람 있어요!',
    rumor: '얼어붙은 호수 「낚시터 화톳불」 옆에서 가는 발자국이 동쪽으로 이어진다고 한다.',
    hello: [
      { who: G, mood: 'shock', text: '사람이다! 곰을 피해 나룻배 밑에 숨었는데 얼음이 자꾸 울어서 나갈 수가 없었어요.' },
      { who: G, text: '서쪽 「얼음 낚시터」 돌까지만 데려다주세요. 거기서부터는 단단한 길을 알아요.' },
    ],
    thanks: [
      { who: G, mood: 'happy', text: '살았어요. 얼음 밑에 피는 꽃을 따러 왔다가 제가 얼음 밑에 갈 뻔했네요.' },
      { who: G, text: '요새에 기침하는 사람이 많다면서요? 약은 제가 달일게요.' },
    ],
    reward: { materials: { jelly: 6, rime: 2 } },
    errand: {
      title: '시그리드의 얼음꽃', map: 'lake', place: 'holes', x: 104, y: 86, name: '얼음꽃',
      ask: [
        { who: G, text: '눈이 안 그치면서 기침병이 돌아요. 얼음꽃 뿌리면 금방 낫는데 제가 바구니를 두고 왔어요.' },
        { who: G, text: '호수 동쪽 「숨구멍 낚시터」 물가에 피어요. 살얼음이 많으니 오래 서 있지 마세요.' },
      ],
      remind: '얼음꽃은 「숨구멍 낚시터」 물가에 있어요. 금이 간 얼음은 빨리 지나가시고요.',
      found: [{ text: '숨구멍 가장자리에 투명한 꽃이 한 줄로 피어 있습니다. 뿌리는 뜻밖에 따뜻합니다.' }],
      back: [
        { who: G, mood: 'happy', text: '이렇게 많이요? 겨우내 쓰고도 남겠어요.' },
        { who: G, text: '다 달이기엔 아까운데, 남은 건 어떻게 할까요?' },
      ],
      picks: [
        { id: 'pot', label: '약으로 달이자', reply: '큰 솥을 걸게요. 냄새는 조금 참아 주세요.' },
        { id: 'grow', label: '화분에 심자', reply: '눈 속에서도 피는 꽃이니까요. 보는 사람도 힘이 날 거예요.' },
      ],
      again: '얼음꽃을 다르게 쓰자고 한다',
      reward: { materials: { rime: 4, jelly: 8 }, gems: ['emerald3'] },
    },
    day: [9.4, 14.7], night: [9.6, 20.4],
    decor: { x: 7.9, y: 14.7, picks: { pot: [{ tex: 'lpc-town', frame: 'fire', frames: 5, glow: 0xffa050 }], grow: [{ tex: 'lpc-mine', frame: 'crystal2', glow: 0x9fe8ff, tint: 0xd8f4ff }] } },
    chat: {
      day: ['단맛이 나는 약은 없냐고요? 그건 약이 아니라 사탕이에요.', '서리 결정은 핥지 마세요. 벌써 두 명이나 혀가 붙었어요.'],
      night: ['기침 소리가 줄었어요. 이런 밤엔 제가 제일 먼저 알아채요.', '곰은 겨울잠을 자야 하는데 다들 깨어 있어요. 곰도 피곤할 거예요.'],
    },
  },
  {
    id: 'ringer', name: O, map: 'lake', place: 'mast', x: 20, y: 52,
    ring: ['spirit', 'spirit', 'skeleton', 'skeleton'],
    cry: '물러가라, 이 불귀신들아!',
    rumor: '얼어붙은 호수 「갇힌 배의 돛대」 둘레에 푸른 불빛이 모여든다고 한다.',
    hello: [
      { who: O, text: '고맙네. 저 서릿불은 종소리를 싫어하는데, 정작 내 종이 가라앉아 버렸지.' },
      { who: O, mood: 'sad', text: '초소의 종지기였네. 종 없는 종지기라도 받아 준다면 요새로 가겠네.' },
    ],
    reward: { materials: { bone: 6, rime: 2 } },
    errand: {
      title: '오스발의 종 방망이', map: 'lake', place: 'belfry', x: 108, y: 19, name: '종 방망이',
      waves: [['skeleton', 'skeleton'], ['spirit', 'spirit', 'skeleton']],
      ask: [
        { who: O, text: '종은 호수 밑에 있지만 종 방망이는 「기울어진 종탑」에 남아 있네. 여든 해 된 참나무지.' },
        { who: O, text: '손을 대면 가라앉은 파수꾼들이 깰지도 모르네. 교대 종인 줄 알고 말일세.' },
      ],
      remind: '「기울어진 종탑」은 호수 북쪽 끝, 가라앉은 초소의 동쪽에 있네.',
      found: [{ text: '종탑 기둥에 묵직한 방망이가 묶여 있습니다. 손잡이에 당번 이름이 빼곡히 새겨져 있습니다.' }],
      back: [
        { who: O, mood: 'happy', text: '이 손때를 보게. 부단장님도 젊을 때는 당번이셨지.' },
        { who: O, text: '요새에 새 종을 달아 볼까 하네. 어떤 소리가 좋겠나?' },
      ],
      picks: [
        { id: 'bell', label: '멀리 가는 큰 종', reply: '길 잃은 사람은 모두 듣겠군. 새벽잠은 포기하게.' },
        { id: 'lamp', label: '소리 대신 등불', reply: '조용한 신호로군. 눈 오는 밤에는 그쪽이 나을지도 모르지.' },
      ],
      again: '신호를 바꾸자고 한다',
      reward: { materials: { rime: 5, bone: 6 }, gems: ['topaz3'] },
    },
    day: [14.6, 7.6], night: [13.6, 3.4],
    decor: { x: 16.4, y: 7.9, picks: { bell: [BASE, { tex: 'lpc-mine', frame: 'helm', up: 18, tint: 0xffd27a }], lamp: [BASE, { tex: 'lpc-mine', frame: 'lamp0', up: 18, glow: 0xffc060 }] } },
    chat: {
      day: ['종은 세게 친다고 멀리 가지 않네. 기다렸다 쳐야 멀리 가지.', '하루 세 번 울리면 사람들이 시간을 믿게 된다네.'],
      night: ['밤 종은 한 번만. 두 번 치면 모두 칼을 들고 뛰어나오거든.', '호수 밑의 종이 울렸다고? …나도 들은 것 같네.'],
    },
  },
  {
    id: 'runner', name: R, map: 'lake', place: 'grave', x: 40, y: 31,
    cry: '…누구신가. 교대인가?',
    rumor: '얼어붙은 호수 「이름 새긴 얼음」 앞에 한 노인이 앉아 있다고 한다.',
    hello: [
      { who: R, text: '아니, 교대일 리가 없지. 나는 40년 전 교대를 부르러 떠났던 심부름꾼일세.' },
      { who: R, mood: 'sad', text: '눈보라에 길을 잃어 봄에야 요새에 닿았네. 원정대가 전멸했다기에 말도 못 꺼냈지.' },
      { who: R, mood: 'sad', text: '해마다 여기 와서 이름을 닦는다네. 다리가 말을 안 들으니, 같이 내려가도 되겠나?' },
    ],
    reward: { materials: { rime: 4 } },
    errand: {
      title: '베른트의 못 전한 편지', map: 'lake', place: 'camp-post', x: 24, y: 19, name: '부단장의 일지',
      ask: [
        { who: R, text: '부단장님이 쓰시던 일지가 「얼음 속의 막사」에 있을 걸세. 차마 들어가 보지 못했네.' },
        { who: R, mood: 'sad', text: '무어라고 적으셨는지 알고 싶네. 나를 원망하셨대도 괜찮으이.' },
      ],
      remind: '「얼음 속의 막사」는 초소의 서쪽에 있네. 급할 것 없네, 40년을 기다렸으니.',
      found: [
        { text: '얼음 속에서 일지를 꺼냅니다. 마지막 장만 글씨가 또렷합니다.' },
        { text: '「심부름 보낸 아이가 돌아오지 않는다. 부디 따뜻한 곳에 닿았기를.」' },
      ],
      back: [
        { who: R, mood: 'sad', text: '…원망이 아니라 걱정을 하셨구먼. 이 늙은이를 아이라고 부르시다니.' },
        { who: R, text: '이 일지를 어찌하면 좋겠나?' },
      ],
      picks: [
        { id: 'keep', label: '간직하세요', reply: '그러겠네. 밤마다 한 장씩, 답장을 써 볼까 하네.' },
        { id: 'show', label: '모두 볼 수 있게 두죠', reply: '그래, 북쪽을 지킨 사람이 있었다는 걸 모두 알아야지.' },
      ],
      again: '일지를 다르게 두자고 한다',
      reward: { materials: { rime: 8 }, gems: ['sapphire3'] },
    },
    day: [17.5, 15.8], night: [10.4, 17.6],
    decor: { x: 16.9, y: 16.8, picks: { keep: [{ tex: 'lpc-mine', frame: 'box0' }], show: [BASE, { tex: 'lpc-mine', frame: 'box0', up: 18 }] } },
    chat: {
      day: ['에드릭도 40년을 숨겼다더군. 늙은이 둘이 요즘 자주 걷는다네.', '발은 느려도 심부름은 지금도 할 수 있네. 이번엔 늦지 않을 걸세.'],
      night: ['눈 오는 밤에는 아직도 뛰는 꿈을 꾼다네. 요즘은 도착하는 꿈이야.', '불가가 따뜻하구먼. 그분도 여기 앉으셨으면 좋았을 텐데.'],
    },
  },
];

export const PERSON_BY_ID = Object.fromEntries(PEOPLE.map((p) => [p.id, p])) as Record<PersonId, PersonDef>;
export const PERSON_IDS = PEOPLE.map((p) => p.id);

/** 요새의 밭 (칸): 가운데 */
export const GARDEN_AT = { x: 8.5, y: 20.5 };
