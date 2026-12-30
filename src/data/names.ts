/**
 * 겨울의 이름 조각 (긴 겨울 종막): 고개와 호수의 네 돌에 글자가 하나씩 새겨져 있다.
 * 찾을수록 「이름 없는 겨울」의 공격이 하나씩 약해진다. 못 찾아도 이길 수 있다.
 */
import type { Line } from './chapters';
import type { FrozenMap } from './winterMaps';

export type WinterMove = 'ring' | 'spear' | 'breath' | 'gust';
export interface NamePiece {
  id: WinterMove;
  /** 새겨진 글자 */
  letter: string;
  map: FrozenMap;
  /** 명소 번호 (지도의 places) */
  place: string;
  /** 돌이 선 칸 */
  x: number;
  y: number;
  /** 약해지는 공격과, 어떻게 */
  move: string;
  weak: string;
  lines: Line[];
}

export const NAMES: NamePiece[] = [
  {
    id: 'ring', letter: '하', map: 'pass', place: 'shrine', x: 17, y: 84, move: '서리 고리', weak: '고리의 틈이 넓어지고 한 겹만 퍼진다',
    lines: [
      { text: '돌무덤 곁의 선돌에서 눈을 털어 내자 큰 글자 하나가 드러납니다. 「하」.' },
      { text: '그 밑에 작은 글씨가 있습니다. 「우리가 봉인한 것은 용만이 아니다. 용이 막고 있던 것의 이름을 여기 나누어 둔다.」' },
    ],
  },
  {
    id: 'spear', letter: '얀', map: 'pass', place: 'fall', x: 112, y: 38, move: '얼음 창', weak: '떨어지는 창이 절반으로 줄어든다',
    lines: [
      { text: '얼어붙은 폭포 옆 선돌에 큰 글자 하나가 새겨져 있습니다. 「얀」.' },
      { text: '「이름을 잃은 것은 스스로 멈추지 못한다.」 끌 자국이 깊고 급합니다.' },
    ],
  },
  {
    id: 'breath', letter: '고', map: 'lake', place: 'grave', x: 45, y: 32, move: '겨울 숨결', weak: '숨결이 좁고 짧아진다',
    lines: [
      { text: '이름을 새긴 얼음들 사이에 돌이 하나 서 있습니다. 사람 이름이 아니라 글자 하나뿐입니다. 「고」.' },
      { text: '「용의 불이 잠들면 그것이 내려온다. 그날이 오면 누군가 이름을 불러 주기를.」' },
    ],
  },
  {
    id: 'gust', letter: '요', map: 'lake', place: 'belfry', x: 111, y: 16, move: '눈보라', weak: '밀어내는 바람이 약해진다',
    lines: [
      { text: '기울어진 종탑 뒤에 선돌이 있습니다. 새겨진 글자는 「요」.' },
      { text: '「불러 주면 돌아갈 것이다. 본디 그것은 해치는 것이 아니라 잠재우는 것이었다.」' },
    ],
  },
];
export const NAME_IDS = NAMES.map((n) => n.id);
/** 네 글자를 이은 겨울의 이름 */
export const WINTER_NAME = '하얀 고요';
