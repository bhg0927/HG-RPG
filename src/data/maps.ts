/**
 * 지도 (글자 한 칸 = 타일 한 칸, 16px).
 *
 * 바닥   .  풀(던전에선 돌바닥)   ,  꽃   :  흙길   =  다리   w  돌바닥
 * 막힘   #  성벽   X  던전 벽   T  나무   ~  물   H  집   F  울타리
 *        R  바위   B  덤불   W  우물   P  돌기둥
 * 문     1 2 3  던전 철창 (앞 방을 비우면 열림)
 * 표시   a c d e  도착 지점    s 슬라임   g 고블린   b 박쥐   G 고블린 정예   C 고블린 족장
 *        f 늑대   k 고블린 투석병   A 거대 늑대
 *        $  보물 상자
 *        M 상인   K 대장장이   E 촌장
 * 출구   지도마다 exits 에 정한 글자
 */
export type MapId = 'town' | 'field' | 'dungeon' | 'forest' | 'den' | 'deep';
/** 미리 그려 둔 지도 ('deep' 은 들어갈 때마다 만든다) */
export type FixedMapId = Exclude<MapId, 'deep'>;

export interface ExitDef {
  to: MapId;
  arrive: string;
  /** 시련의 굴 층 */
  depth?: number;
  /** 열리는 조건 (보스 처치 플래그) */
  requires?: 'chiefDefeated' | 'wolfDefeated';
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
  /** 권장 레벨 (지역 이름 아래에 표시) */
  level?: string;
  /** 지도 전체 색 (어두운 숲 등) */
  tint?: number;
  /** 카메라 바탕색 */
  bg?: number;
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
    level: '권장 Lv 1~5',
    exits: {
      v: { to: 'town', arrive: 'a' },
      O: { to: 'dungeon', arrive: 'a' },
      Q: { to: 'deep', arrive: 'a', depth: 1, requires: 'chiefDefeated' },
      Y: { to: 'forest', arrive: 'a', requires: 'chiefDefeated' },
    },
    rows: [
      'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
      'TTTTTTTTTTTTTRRRRRRRRRTTTTTRQRTTTTTT',
      'TTT....,.....RRRROORRRR....,c...TTTT',
      'TT.....g.....RR..d...RR...g......TTT',
      'TT..B.........:::::::......B......TT',
      'TT......g.......::.......g........TT',
      'TT...T......R...::...R......T.....TT',
      'YYe.............::................TT',
      'YY.....g....g...::....g......g...TTT',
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
    level: '권장 Lv 4~7',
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

  forest: {
    id: 'forest',
    name: '검은 숲',
    floor: '.',
    tier: 4,
    level: '권장 Lv 8~12',
    tint: 0x7d8cab,
    bg: 0x16241c,
    exits: {
      y: { to: 'field', arrive: 'e' },
      O: { to: 'den', arrive: 'a' },
    },
    rows: [
      'TTTTTTTTTTTTTTTTTOOTTTTTTTTTTTTTTTTT',
      'TTTTTTTTTTTTTTTT..c.TTTTTTTTTTTTTTTT',
      'TTTTTTTTTT$...k..:....k..TTTTTTTTTTT',
      'TTTTTTT.........::.........TTTTTTTTT',
      'TTTTTB....f......:.G...f.....BTTTTTT',
      'TTTT....f...TT...:.....TT.f......TTT',
      'TTT.........TT..::.....TT.........TT',
      'TTT..R...........:..........R.....TT',
      'TTTT.....k......::......k........TTT',
      'TTTTTT..........:..............TTTTT',
      'TTTTTTTTTT....:::...TTTTTTTTTTTTTTTT',
      'TTTTTTTTTTT...:.....TTTTTTTTTTTTTTTT',
      'TTTTTTTT......:...........TTTTTTTTTT',
      'TTTTTT...f....:.....B........TTTTTTT',
      'TTTT.....f..::::.........f.....TTTTT',
      'TTT$.........:...TT.....f.......TTTT',
      'TTT....s.....:...TT..g..........TTTT',
      'TTTT.........:.............k...TTTTT',
      'TTTTTT......::........~~~.....TTTTTT',
      'TTTTTTTTT...:........~~~~~...TTTTTTT',
      'TTTTTTTTTT..:.........~~~...TTTTTTTT',
      'TTTTTTTTT...:::::...........TTTTTTTT',
      'TTTTTTT.........:::::.....k...TTTTTT',
      'TTTTT....g...B......::.........TTTTT',
      'TTTT.........f....f..:...........TTT',
      'TTT....R..........G..:.....R.....TTT',
      'TTTT......f..........::.....f....TTT',
      'TTTTT.....................s......TTT',
      'TTTTTTT....k.........::........TTTTT',
      'TTTTTTTTTT.........:::.....TTTTTTTTT',
      'TTTTTTTTTTTT......::........TTTTTTTT',
      'TTTTTTTTTT.......::.....s.....TTTTTT',
      'TTTTTTTT...s....::...........$..TTTT',
      'TTTTTT.........::....B...........TTT',
      'TTTT....B.....::.................TTT',
      'TTTT.........::::::::::::::::::::a.y',
      'TTTTT.....s.....................TTTy',
      'TTTTTTT........g......f.....TTTTTTTT',
      'TTTTTTTTTTT.................TTTTTTTT',
      'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
    ],
  },

  den: {
    id: 'den',
    name: '늑대 굴',
    floor: '.',
    tier: 5,
    level: '보스 · 권장 Lv 11+',
    tint: 0x6f7c9c,
    bg: 0x10180f,
    exits: { v: { to: 'forest', arrive: 'c' } },
    rows: [
      'TTTTTTTTTTTTTTTTTTTTTT',
      'TTTTTTTTTTTTTTTTTTTTTT',
      'TTTTTT..........TTTTTT',
      'TTTT..............TTTT',
      'TTT....R......R....TTT',
      'TTT................TTT',
      'TT..................TT',
      'TT.......,..,.......TT',
      'TT.........A........TT',
      'TT..................TT',
      'TT....,.......,.....TT',
      'TTT................TTT',
      'TTT....R......R....TTT',
      'TTTT..............TTTT',
      'TTTTTT....::....TTTTTT',
      'TTTTTTTTTT:aTTTTTTTTTT',
      'TTTTTTTTTTvvTTTTTTTTTT',
    ],
  },
};

export const SOLID = new Set(['#', 'X', 'T', '~', 'H', 'F', 'R', 'B', 'W', 'P']);
export const GATES = ['1', '2', '3'];
export const ARRIVALS = ['a', 'c', 'd', 'e'];
export const NPC_CHARS: Record<string, NpcId> = { M: 'merchant', K: 'smith', E: 'elder' };
export type NpcId = 'merchant' | 'smith' | 'elder';
/** 바닥으로 그리는 표시 글자 */
export const MARKERS = new Set(['s', 'g', 'b', 'f', 'k', 'G', 'C', 'A', '$', ...ARRIVALS, ...Object.keys(NPC_CHARS)]);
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
