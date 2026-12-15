/**
 * 지도 (글자 한 칸 = 타일 한 칸, 16px).
 *
 * 바닥   .  풀(던전에선 돌바닥)   ,  꽃   :  흙길   =  다리   w  돌바닥
 * 막힘   #  성벽   X  던전 벽   T  나무   ~  물   H  집   F  울타리
 *        R  바위   B  덤불   W  우물   P  돌기둥
 * 문     1 2 3  던전 철창 (앞 방을 비우면 열림)
 * 표시   a b c  도착 지점    s 슬라임   g 고블린   b 박쥐   G 고블린 정예   C 고블린 족장
 *        $  보물 상자
 *        M 상인   K 대장장이   E 촌장
 * 출구   지도마다 exits 에 정한 글자
 */
export type MapId = 'town' | 'field' | 'dungeon' | 'deep';
/** 미리 그려 둔 지도 ('deep' 은 들어갈 때마다 만든다) */
export type FixedMapId = Exclude<MapId, 'deep'>;

export interface ExitDef {
  to: MapId;
  arrive: string;
  /** 시련의 굴 층 */
  depth?: number;
}

export interface MapDef {
  id: MapId;
  name: string;
  /** 표시 글자 아래에 깔 바닥 */
  floor: '.' | 'w';
  /** 몬스터 강함 단계 (전리품 단계와 같음) */
  tier: number;
  safe?: boolean;
  exits: Record<string, ExitDef>;
  rows: string[];
  /** 시련의 굴 층 (고정 지도는 없음) */
  depth?: number;
}

export const MAPS: Record<FixedMapId, MapDef> = {
  town: {
    id: 'town',
    name: '변경 요새',
    floor: '.',
    tier: 0,
    safe: true,
    exits: { '^': { to: 'field', arrive: 'a' } },
    rows: [
      '###########^^###########',
      '#TT..,.....::.....,..TT#',
      '#T..HHHH...::...HHHH..T#',
      '#...HHHH...::...HHHH...#',
      '#...HHHH...::...HHHH...#',
      '#.....:....::.....:....#',
      '#.,...:::::::::::::..,.#',
      '#..........::..........#',
      '#.HHH...,..::...W...,..#',
      '#.HHH......::......HHH.#',
      '#.HHH..M...::......HHH.#',
      '#...:......::....K.HHH.#',
      '#...:::::::::::::...:..#',
      '#..........a:.......:..#',
      '#FFF.......::..E....FFF#',
      '#,...BB....::.....BB..,#',
      '#TT.......,::,.......TT#',
      '#.........,::..........#',
      '#..B...T...::...T...B..#',
      '#..........::..........#',
      '#T...,.....::.....,...T#',
      '#TT........::........TT#',
      '########################',
    ],
  },

  field: {
    id: 'field',
    name: '변경 초원',
    floor: '.',
    tier: 1,
    exits: {
      v: { to: 'town', arrive: 'a' },
      O: { to: 'dungeon', arrive: 'a' },
      Q: { to: 'deep', arrive: 'a', depth: 1 },
    },
    rows: [
      'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
      'TTTTTTTTTTTTTRRRRRRRRRTTTTTRQRTTTTTT',
      'TTT....,.....RRRROORRRR....,c...TTTT',
      'TT.....g.....RR..d...RR...g......TTT',
      'TT..B.........:::::::......B......TT',
      'TT......g.......::.......g........TT',
      'TT...T......R...::...R......T.....TT',
      'TT..............::................TT',
      'TTT....g....g...::....g......g...TTT',
      'TT.......B......::.......B........TT',
      'TT..T...........::...........T....TT',
      'TT.....R.....g..::..g.....R.......TT',
      'TT..............::................TT',
      'TTT.....,.......::.......,.......TTT',
      'TT~~~~~~~~~~~~~~==~~~~~~~~~~~~~~~~TT',
      'TT~~~~~~~~~~~~~~==~~~~~~~~~~~~~~~~TT',
      'TT..............::................TT',
      'TT...s.....B....::.....B....s.....TT',
      'TT..............::................TT',
      'TTT....R...s....::...s.....R.....TTT',
      'TT..T...........::...........T....TT',
      'TT......s.......::.......s........TT',
      'TT..,...........::...........,....TT',
      'TT.....T....B...::...B....T.......TT',
      'TT...s..........::..........s.....TT',
      'TT..............::................TT',
      'TTT.....,.......::.......,.......TTT',
      'TT..............:a................TT',
      'TTTTTTTTTTTTTTTTvvTTTTTTTTTTTTTTTTTT',
    ],
  },

  dungeon: {
    id: 'dungeon',
    name: '무너진 초소 지하',
    floor: 'w',
    tier: 2,
    exits: { '^': { to: 'field', arrive: 'd' } },
    rows: [
      'XXXXXXX^^^XXXXXXX',
      'XXwwwwwwawwwwwwXX',
      'XwwwwwwwwwwwwwwwX',
      'XwwPwwwwwwwwwPwwX',
      'XwwwwswwwwwswwwwX',
      'XwwwwwwwgwwwwwwwX',
      'XwwwwwwwwwwwwwwwX',
      'XwwPwwswwwswwPwwX',
      'XwwwwwwwwwwwwwwwX',
      'XXXXXXX111XXXXXXX',
      'XwwwwwwwwwwwwwwwX',
      'XwwgwwwwwwwwwgwwX',
      'XwwwwwwPwPwwwwwwX',
      'XwwwwswwwwwswwwwX',
      'XwwwwwwPwPwwwwwwX',
      'XwwgwwwwwwwwwgwwX',
      'XwwwwwwwwwwwwwwwX',
      'XXXXXXX222XXXXXXX',
      'XwwwwwwwwwwwwwwwX',
      'XwPwwwgwwwgwwwPwX',
      'XwwwwwwwwwwwwwwwX',
      'XwwswwwwgwwwwswwX',
      'XwwwwwwwwwwwwwwwX',
      'XwPwwwgwwwgwwwPwX',
      'XwwwwwwwwwwwwwwwX',
      'XXXXXXX333XXXXXXX',
      'XwwwwwwwwwwwwwwwX',
      'XwwPwwwwwwwwwPwwX',
      'XwwwwwwwwwwwwwwwX',
      'XwwwwwwwwwwwwwwwX',
      'XwwwwwwwCwwwwwwwX',
      'XwwwwwwwwwwwwwwwX',
      'XwwwwwwwwwwwwwwwX',
      'XwwPwwwwwwwwwPwwX',
      'XwwwwwwwwwwwwwwwX',
      'XXXXXXXXXXXXXXXXX',
    ],
  },
};

export const SOLID = new Set(['#', 'X', 'T', '~', 'H', 'F', 'R', 'B', 'W', 'P']);
export const GATES = ['1', '2', '3'];
export const ARRIVALS = ['a', 'c', 'd'];
export const NPC_CHARS: Record<string, NpcId> = { M: 'merchant', K: 'smith', E: 'elder' };
export type NpcId = 'merchant' | 'smith' | 'elder';
/** 바닥으로 그리는 표시 글자 */
export const MARKERS = new Set(['s', 'g', 'b', 'G', 'C', '$', ...ARRIVALS, ...Object.keys(NPC_CHARS)]);
export const FLOORS = new Set(['.', ',', ':', '=', 'w']);

export function tileAt(map: MapDef, tx: number, ty: number): string {
  return map.rows[ty]?.[tx] ?? '#';
}

export function findChar(map: MapDef, ch: string): { tx: number; ty: number } | null {
  for (let ty = 0; ty < map.rows.length; ty++) {
    const tx = map.rows[ty].indexOf(ch);
    if (tx >= 0) return { tx, ty };
  }
  return null;
}

/** 던전에서 몇 번째 방인지 (위에 있는 철창 줄 수) */
export function roomIndex(map: MapDef, ty: number): number {
  let n = 0;
  for (let y = 0; y < ty; y++) if (GATES.some((g) => map.rows[y].includes(g))) n++;
  return n;
}
