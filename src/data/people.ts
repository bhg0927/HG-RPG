/**
 * 구해 오는 사람들: 어디서 어떻게 구하고, 무엇을 부탁하고, 요새에서 어디에 서는지.
 * 사람을 더할 때는 PEOPLE 에 한 줄을 더한다 (이름표 · 얼굴 · 대화 · 지도 표시 · 저장이 모두 여기서 나온다).
 * 글 규칙은 이야기와 같다: 말풍선 하나에 두 문장 · 75자까지, 한 번에 다섯 개까지 (tests/people.test.ts 가 지킨다).
 */
import type { Line } from './chapters';
import type { Materials } from './crafting';
import type { NormalKind } from './foes';
import type { RegionId } from './items';

export type PersonId = 'farmer' | 'hunter';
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

export interface Errand {
  title: string;
  map: RegionId;
  place: string;
  /** 찾는 자리 (칸) */
  x: number;
  y: number;
  /** 그 자리에 뜨는 이름 · 지도에 적히는 이름 */
  name: string;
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
  map: RegionId;
  place: string;
  x: number;
  y: number;
  /** 둘러싼 몬스터: 물리쳐야 말을 걸 수 있다 */
  ring?: NormalKind[];
  /** 발자국: 처음 자리에서 그 사람이 있는 데까지 */
  trail?: Pt[];
  /** 데려다줄 곳 */
  bring?: { x: number; y: number; name: string };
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
  chat: { day: string[]; night: string[] };
}

const F = '농부 마로';
const H = '사냥꾼 로웬';

export const PEOPLE: PersonDef[] = [
  {
    id: 'farmer', name: F, map: 'field', place: 'farm', x: 23, y: 98,
    ring: ['slime', 'slime', 'slime', 'goblin'],
    cry: '여기요! 도와주세요!',
    rumor: '변경 초원 「버려진 농장」에서 도와 달라는 소리가 들린다고 한다.',
    hello: [
      { who: F, text: '살았다! 두고 온 농기구를 챙기러 왔다가 이 꼴이 됐지 뭔가.' },
      { who: F, text: '이 밭은 이제 틀렸네. 요새에 빈 땅이 있다면 거기서 다시 갈아 보겠네.' },
    ],
    reward: { materials: { jelly: 6, fang: 2 } },
    errand: {
      title: '마로의 씨앗 주머니', map: 'field', place: 'flowers', x: 42, y: 114, name: '씨앗 주머니',
      ask: [
        { who: F, text: '밭은 갈아 놨는데 심을 씨앗이 없네. 도망치다 주머니를 떨어뜨렸거든.' },
        { who: F, text: '초원 남쪽 「들꽃 언덕」 꽃밭 어디쯤일 걸세. 지나는 길에 찾아봐 주겠나?' },
      ],
      remind: '씨앗 주머니는 초원 「들꽃 언덕」에 있을 걸세. 급할 것 없으니 지나는 길에 봐 주게.',
      found: [{ text: '꽃 사이에 낡은 주머니가 떨어져 있습니다. 씨앗은 젖지 않았습니다.' }],
      back: [
        { who: F, text: '이거야! 할머니 때부터 내려온 씨앗이라네.' },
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
    cry: '거기 누구 있소?',
    rumor: '변경 초원 「남쪽 갈림길」 길잡이 돌 옆에서 다리를 저는 발자국이 서쪽으로 이어진다고 한다.',
    hello: [
      { who: H, text: '발자국을 따라왔군. 눈이 좋소.' },
      { who: H, text: '덫에 발목을 다쳐 길을 못 찾겠소. 「남쪽 갈림길」 비석까지만 같이 가 주시오.' },
    ],
    thanks: [
      { who: H, text: '여기부터는 길을 아오. 신세를 졌소.' },
      { who: H, text: '검은 숲의 내 오두막은 늑대 차지가 됐소. 당분간 요새에서 지내야겠군.' },
    ],
    reward: { materials: { fang: 8 } },
    errand: {
      title: '로웬의 사냥개', map: 'field', place: 'well', x: 80, y: 114, name: '사냥개',
      waves: [['goblin', 'goblin'], ['goblin', 'goblin', 'slime']],
      ask: [
        { who: H, text: '덫에 걸렸을 때 사냥개를 먼저 보냈소. 영리한 녀석이라 물가에 숨었을 거요.' },
        { who: H, text: '초원 남동쪽 「옛 우물」을 봐 주겠소? 고블린이 냄새를 맡기 전에.' },
      ],
      remind: '녀석은 초원 「옛 우물」 근처에 있을 거요. 고블린이 꼬일 테니 조심하시오.',
      found: [{ text: '사냥개가 손을 핥더니 요새 쪽으로 달려갑니다. 길을 아는 모양입니다.' }],
      back: [
        { who: H, text: '녀석이 먼저 와서 꼬리를 흔들더군. 고맙소.' },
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
];

export const PERSON_BY_ID = Object.fromEntries(PEOPLE.map((p) => [p.id, p])) as Record<PersonId, PersonDef>;
export const PERSON_IDS = PEOPLE.map((p) => p.id);

/** 요새의 밭 (칸): 가운데 */
export const GARDEN_AT = { x: 8.5, y: 20.5 };
