/**
 * 지도 (글자 한 칸 = 타일 한 칸, 16px).
 *
 * 바닥   .  풀(던전에선 돌바닥)   ,  꽃   :  흙길   =  다리   w  돌바닥
 * 막힘   #  성벽   X  던전 벽   T  나무   ~  물   H  집   F  울타리
 *        R  바위   B  덤불   W  우물   P  돌기둥   Y  소품 (자리와 모습은 data/town.ts)
 * 문     1 2 3  던전 철창 (앞 방을 비우면 열림)
 * 표시   a c d e  도착 지점    s 슬라임   g 고블린   b 박쥐   G 고블린 정예   C 고블린 족장
 *        f 늑대   k 고블린 투석병   A 거대 늑대
 *        z 해골 병사   o 코볼트 광부   L 광산의 골렘   x 가시 함정 (밟을 수 있음)
 *        r h  광차 선로 (세로/가로, 바닥)   N 용병대장
 *        t 독두꺼비   m 늪 마녀   V 늪의 히드라   % 독 웅덩이 (밟을 수 있지만 독)
 *        i 화염 정령   y 드레이크   D 흑요 드래곤   & 용암 (막힘)   * 분화구 (주기적으로 불기둥)
 *        $  보물 상자
 *        M 상인   K 대장장이   E 촌장   ! 의뢰 게시판
 * 출구   지도마다 exits 에 정한 글자
 */
import { ZONE_LEVEL } from '../systems/levels';
export type MapId = 'town' | 'field' | 'dungeon' | 'forest' | 'den' | 'mine' | 'quarry' | 'swamp' | 'lair' | 'volcano' | 'peak' | 'deep';
/** 미리 그려 둔 지도 ('deep' 은 들어갈 때마다 만든다) */
export type FixedMapId = Exclude<MapId, 'deep'>;

export interface ExitDef {
  to: MapId;
  arrive: string;
  /** 시련의 굴 층 */
  depth?: number;
  /** 열리는 조건 (보스 처치 플래그) */
  requires?: 'chiefDefeated' | 'wolfDefeated' | 'golemDefeated' | 'hydraDefeated' | 'dragonDefeated';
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
  /** 봉인의 균열 (시련의 굴 보스 방) */
  rift?: boolean;
  /** 안개: 플레이어 둘레만 보인다 */
  fog?: boolean;
  /** 새 그림(LPC 32×32)으로 그리는 지도 */
  art?: 'lpc';
}

export const MAPS: Record<FixedMapId, MapDef> = {
  town: {
    id: 'town',
    name: '변경 요새',
    floor: '.',
    tier: 0,
    safe: true,
    art: 'lpc',
    exits: { '^': { to: 'field', arrive: 'a' } },
    rows: [
      '###########^^###########',
      '#TT..,.....::.....,..TT#',
      '#T..HHHH...::...HHHH..T#',
      '#...HHHH...::...HHHH...#',
      '#...HHHH..Y::Y..HHHH...#',
      '#.....:....::.!...:....#',
      '#.,...:::::::::::::..,.#',
      '#..........::..........#',
      '#.HHH...,..::...WW..,..#',
      '#.HHH.YYY.Y::Y.....HHH.#',
      '#.HHH..M...::..YY..HHH.#',
      '#..:.......::...YK.HHH.#',
      '#..::::::::::::::...:..#',
      '#.......@..a:.......:..#',
      '#FFF.......::..E....FFF#',
      '#,...BB....::.....BB..,#',
      '#TT........::........TT#',
      '#....Y....,::.....YY...#',
      '#..B...T..Y::Y..T...B..#',
      '#..YY......::..N.Y..Y..#',
      '#T...YY....::...Y.Y...T#',
      '#TT........::........TT#',
      '########################',
    ],
  },

  field: {
    id: 'field',
    name: '변경 초원',
    floor: '.',
    tier: 1,
    level: `권장 Lv 1~${ZONE_LEVEL.dungeon - 1}`,
    art: 'lpc',
    exits: {
      v: { to: 'town', arrive: 'a' },
      O: { to: 'dungeon', arrive: 'a' },
      Q: { to: 'deep', arrive: 'a', depth: 1, requires: 'chiefDefeated' },
      Y: { to: 'forest', arrive: 'a', requires: 'chiefDefeated' },
      J: { to: 'swamp', arrive: 'a', requires: 'golemDefeated' },
      U: { to: 'volcano', arrive: 'a', requires: 'hydraDefeated' },
    },
    rows: [
      'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
      'TTTTTTTTTTTTTRRRRRRRRRTTTTTRQRTTTTTT',
      'TTT....,.....RRRROORRRR....,c...TTTT',
      'TT.....g.....RR..d...RR...g......TTT',
      'TT..B.........:::::::......B.....nUU',
      'TT......g.......::.......g........UU',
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
      'TT..T...........::...........T...qJJ',
      'TT......s.......::.......s........JJ',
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
    level: `보스 · 권장 Lv ${ZONE_LEVEL.dungeon}+`,
    art: 'lpc',
    bg: 0x120f19,
    exits: { '^': { to: 'field', arrive: 'd' } },
    rows: [
      'XXXXXXX^^^XXXXXXX',
      'XXYwwwwwawwwYYYXX',
      'XwwwwwwwwwwwwwwwX',
      'XwwPwwwwwwwwwPwwX',
      'XwwwwswwwwwswwwwX',
      'XwwwwwwwgwwwwwwwX',
      'XwwwwwwwwwwwwwwwX',
      'XwwPwwswwwswwPwwX',
      'XYYwwwwwwwwwwwwwX',
      'XXXXXXX111XXXXXXX',
      'XwwwwwwwwwwwwwYwX',
      'XwwgwwwwwwwwwgwwX',
      'XwwwwwwPwPwwwwwwX',
      'XwwwwswwwwwswwwwX',
      'XwwwwwwPwPwwwwwwX',
      'XwwgwwwwwwwwwgwwX',
      'XYwwwwwwwwwwwwYYX',
      'XXXXXXX222XXXXXXX',
      'XYwwwwwwwwwwwwwYX',
      'XwPwwwgwwwgwwwPwX',
      'XwwwwwwwwwwwwwwwX',
      'XwwswwwwgwwwwswwX',
      'XwwwwwwwwwwwwwwwX',
      'XwPwwwgwwwgwwwPwX',
      'XwwwwwwwwwwwwwwwX',
      'XXXXXXX333XXXXXXX',
      'XYwwwwwwwwwwwwwYX',
      'XwwPwwwwwwwwwPwwX',
      'XwwwwwwwwwwwwwwwX',
      'XwwwwwwwwwwwwwwwX',
      'XwwwwwwwCwwwwwwwX',
      'XwwwwwwwwwwwwwwwX',
      'XwwwwwwwwwwwwwwwX',
      'XwwPwwwwwwwwwPwwX',
      'XYwwwwwwwwwwwwwYX',
      'XXXXXXXXXXXXXXXXX',
    ],
  },

  forest: {
    id: 'forest',
    name: '검은 숲',
    floor: '.',
    tier: 4,
    level: `권장 Lv ${ZONE_LEVEL.forest}~${ZONE_LEVEL.den}`,
    tint: 0x7d8cab,
    bg: 0x16241c,
    art: 'lpc',
    exits: {
      '<': { to: 'field', arrive: 'e' },
      O: { to: 'den', arrive: 'a' },
      U: { to: 'mine', arrive: 'a', requires: 'wolfDefeated' },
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
      'UUd.............:::::.....k...TTTTTT',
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
      'TTTT.........::::::::::::::::::::a.<',
      'TTTTT.....s.....................TTT<',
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
    level: `보스 · 권장 Lv ${ZONE_LEVEL.den}+`,
    tint: 0x6f7c9c,
    bg: 0x10180f,
    art: 'lpc',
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

  swamp: {
    id: 'swamp',
    name: '안개 늪',
    floor: '.',
    tier: 7,
    level: `권장 Lv ${ZONE_LEVEL.swamp}~${ZONE_LEVEL.lair}`,
    tint: 0x8fa890,
    bg: 0x0f1a16,
    fog: true,
    exits: {
      j: { to: 'field', arrive: 'q' },
      O: { to: 'lair', arrive: 'a' },
    },
    rows: [
      'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
      'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
      'TT~~~~~~~~~~~~~~~~~~~~~~~~~~~OO~~B~~~~TT',
      'TT~~~~~~~~~~~~~~~~~~~~~~~~.......t.~~~TT',
      'TT~~~~~~~~~~~~~~~~~~~~~~~~....c...~~~~TT',
      'TT~~~~.....B~~~~.~...~~~~~.%%...%..~~~TT',
      'TT~~~....t...~~.....%~~~~~~........~~~TT',
      'TT~~~R.%.$..~~~.....%t.~~~.......~~~~~TT',
      'TT~~~..%....==.R........~~~~~..B%.~~~~TT',
      'TT~~~.tm...==..........%~~~~~~==~~~~~~TT',
      'TT~~~~~~.~~~~~.m.......~~~~~~~===~~~~~TT',
      'TT~~~~~~~~~~~~B$.t....t==~~~~~.m=.~~~~TT',
      'TT~~~~~~~~~~~~........=====.......~.~~TT',
      'TT~~~~~~~~~~~~~~~~=.~~~~===.........~~TT',
      'TT~~~~~~~~~~~~~~~~==~~~~~~=.........~~TT',
      'TT~~~~~~~~~~~~~~~~===~~~~~..........~~TT',
      'TT~~~~~~~~~~~~~~~~~==~~~~~~.........~~TT',
      'TT~~~~~~~~~~~~~~~....~.~~~=........t~~TT',
      'TT~~~~~~.~~~~~~~.......====%=......~~~TT',
      'TT~~~~.....~~~~........====~~~...~~~~~TT',
      'TT~~.%.m..t.~~~$..B.....~~~~~~~~~~~~~~TT',
      'TT~~.t.%.....==..m......~~~~~~~~~~~~~~TT',
      'TT~.%...tB...===.......~~~~~~~~~~~~~~~TT',
      'TT~~.........~~~~~%..~~~~~~~~~~~~~~~~~TT',
      'TT~~~R.......~~~~~~.~~~~~~~~~~~.~~~~~~TT',
      'TT~~~..t..%.~~~~~~~~~~~~~~~m%...%~.~~~TT',
      'TT~~~~~.~.===~~~~~~~~~~~~~~........~~~TT',
      'TT~~~~~~~~===~~~~~~~~~~~~~.........~~~TT',
      'TT~~~~~~~~~===...~~~~~~~~~.........~~~TT',
      'TT~~~~~~~~~.....%%~~~~====..........~~TT',
      'TT~~~~~~~~%......R.========....%..~~~~TT',
      'TT~~~~~~~~........======~~....t...~~~~TT',
      'TT~~~~~.~~~........~~~~~~~~~~.~.==~~~~TT',
      'TT~..t..$~=.......~~~~~~~~~~~~~===~~~~TT',
      'TT......%.==...~~.~~~~~~~~~~~~~~=.~.~~TT',
      'TT........==~~~~~~~~~~~~~~~~~~~..t..~~TT',
      'TT...R....~~~~~~~~~~~~~~~~~~~~......t~TT',
      'jja.......~~~~~~~~~~~~~~~~~~~~.m....B~TT',
      'jj........~~~~~~~~~~~~~~~~~~~~B......~TT',
      'TT....B...~~~~~~~~~~~~~~~~~~~~~...B.~~TT',
      'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
      'TTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTTT',
    ],
  },
  lair: {
    id: 'lair',
    name: '히드라의 둥지',
    floor: '.',
    tier: 7,
    level: `보스 · 권장 Lv ${ZONE_LEVEL.lair}+`,
    tint: 0x7f9a84,
    bg: 0x0c1410,
    exits: {
      j: { to: 'swamp', arrive: 'c' },
    },
    rows: [
      'TTTTTTTTTTTTTTTTTTTTTTTTTT',
      'TTTTTTTTTTTTTTTTTTTTTTTTTT',
      'TT......................TT',
      'TT.~~~..............~~~.TT',
      'TT~~~~~............~~~~~TT',
      'TT.~~~..............~~~.TT',
      'TT......................TT',
      'TT......%........%......TT',
      'TT..........V...........TT',
      'TT......................TT',
      'TT......................TT',
      'TT......................TT',
      'TT.....%..........%.....TT',
      'TT......................TT',
      'TT..........%...........TT',
      'TT......................TT',
      'TT.~~~..............~~~.TT',
      'TT~~~~~............~~~~~TT',
      'TT.~~~..............~~~.TT',
      'TT......................TT',
      'TT...........c..........TT',
      'TT..........a...........TT',
      'TTTTTTTTTTTTjjTTTTTTTTTTTT',
      'TTTTTTTTTTTTTTTTTTTTTTTTTT',
    ],
  },
  volcano: {
    id: 'volcano',
    name: '잿불 화산',
    floor: 'w',
    tier: 8,
    level: `권장 Lv ${ZONE_LEVEL.volcano}~${ZONE_LEVEL.peak}`,
    tint: 0x8a7c7c,
    bg: 0x1a0806,
    exits: {
      u: { to: 'field', arrive: 'n' },
      '>': { to: 'peak', arrive: 'a' },
    },
    rows: [
      'XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX',
      'XXXXXXXXXXXXXXXXXXX>>XXXXXXXXXXXXXXXXXXX',
      'XXwwwwwwwwiRwwwwRwwwwwwwwwwwwwwwwwwwwwXX',
      'XXwwwwwwwwywwwwwwww&c&wwwwwwwwwwwwwwwwXX',
      'XXwwwwwwwwwwwwwwwww&&&wwwwwwwwwwwwwwwwXX',
      'XXwwwwwwww$ww*wwwww&&&wwwwwwwwwwwwwwwwXX',
      'XXwwwwwwwwwwwwwwwwwwwwwwwwwwywwwwwwwwwXX',
      'XXww&&==wwwwww*wwwwwww&&&&wwwwwwwwRwwwXX',
      'XX&&&&====wwwwwwwwww&&&&&&&=wwwwwwwwwwXX',
      'XX&&&&====&wwwwwwww=&&&&&&&==wwwwwwww&XX',
      'XX&&wwww==&&&wwww&==&&wwyw&==&=wwww&&&XX',
      'XXwwwwwwww&&&&&&&&==wwwwwwww=&==&&&&&&XX',
      'XXP*wwwwwww&&&&&&&=wwwww*wwww&==&&&&&&XX',
      'XXwwwwwwwwwww&&&&wiwwwwwwwwwwww=&&&&&&XX',
      'XXwwwww&&&wwwwwwwwwwwwwwwwwww&&&&&&&&&XX',
      'XXwwwi&&&&&iwwwwwwwwwwwwwwwPw&&&&&&&&&XX',
      'XXwwwww&&&wwwwwwwwwwwwww*wwww&&&&&&&&&XX',
      'XXww*wwwwRwwwwwwwwwwwwwwwwwwwww&&&&&&&XX',
      'XXwwwwwww&&&&wwwwwwwwwwwwww==&&&&&&&&&XX',
      'XXwwwww=&&&&&&wiwwwwwwwyw&&==&&&&&&&&&XX',
      'XXwww&==&&&&&&&&ww$wwww&&&&==&&&&&&&&&XX',
      'XXww&&==&wwww&&&&&wwww&&&&&wwww&&&&&P&XX',
      'XX&&&&=wwwwwww&&&&==&&&&&wwwwwww&&&&&&XX',
      'XX&&&*wwwwwwwwww&&==&&&wwwwwwwwwww&&&&XX',
      'XX&&wwwwwwwwywwwww==&&wwwwwww&&&w*ww&&XX',
      'XXwwywwwwww&&&ww*wwwwywwwwww&&&&&wwwwwXX',
      'XXwwiwwwww&&&&&wwwwwwwwwwwwww&&&wwPwwwXX',
      'XXwwwwwwwww&&&wwwwwwwwwiw*wwwwwwwwwwwwXX',
      'XXwwwwwwwwwwwwwwwwwwwwwwwwwwww*wwwwwwwXX',
      'XXwwwwwwwiRww&&&&wwwwwwwwwiwwww&&&&wwwXX',
      'XXwwRwwwwww&&&&&&&&wwwwwwwwww&&&&&&&&wXX',
      'XXwwwwwwww&&&&&&&&&&wwwwwwww=&&&&&&&&&XX',
      'XX&&wwww&&&&&wwwP&&&&&wwRw&==&&wwww&&&XX',
      'XX&&&&==&&&ww*wwwww&&&&&&&&==wwwwwwww&XX',
      'XX&&&&==&&wwwwww*www&&&&&&&=wwwwwwwwwwXX',
      'XXww&&==wwwwwR*wwwwwww&&&&wPwwwwwwwwwwXX',
      'XXwwwwwwwwwwwwwwwww&&&wwww*wwwwwwwwwwwXX',
      'XXwwwwwwwwwwwwwwwww&&&wwwwwwwwwwwwwwwwXX',
      'XXwwwwwwwiwwwwwwwww&&&wwwwwwwwwwwwwwwwXX',
      'XXwwwwwwwwwwwwwwwwwawwwwwwwwwwwww$wwwwXX',
      'XXXXXXXXXXXXXXXXXXXuuXXXXXXXXXXXXXXXXXXX',
      'XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX',
    ],
  },
  peak: {
    id: 'peak',
    name: '용의 둥지',
    floor: 'w',
    tier: 8,
    level: `최종 보스 · 권장 Lv ${ZONE_LEVEL.peak}+`,
    tint: 0x7c6e6e,
    bg: 0x140504,
    exits: {
      u: { to: 'volcano', arrive: 'c' },
    },
    rows: [
      'XXXXXXXXXXXXXXXXXXXXXXXXXXXX',
      'XXXXXXXXXXXXXXXXXXXXXXXXXXXX',
      'XXwwwwwwwwwwwwwwwwwwwwwwwwXX',
      'XXwwwwwwwwwwwwwwwwwwwwwwwwXX',
      'XXww&&&wwwwwwwwwwwwww&&&wwXX',
      'XXw&&&&&wwwwwwwwwwww&&&&&wXX',
      'XXww&&&wwwwwwwwwwwwww&&&wwXX',
      'XXwwwwwwwwwwwwwwwwwwwwwwwwXX',
      'XXwwwwwwwwwwwDwwwwwwwwwwwwXX',
      'XXwwwwwww*wwwwwwww*wwwwwwwXX',
      'XXwwwwwwwwwwwwwwwwwwwwwwwwXX',
      'XXwwwwwwwwwwwwwwwwwwwwwwwwXX',
      'XXwwwwwwwwwwwwwwwwwwwwwwwwXX',
      'XXwwwwwwwwwwwwwwwwwwwwwwwwXX',
      'XXwwwwwwwwwwwwwwwwwwwwwwwwXX',
      'XXwwwwwww*wwwwwwww*wwwwwwwXX',
      'XXwwwwwwwwwwwwwwwwwwwwwwwwXX',
      'XXwwwwwwwwwwwwwwwwwwwwwwwwXX',
      'XXww&&&wwwwwwwwwwwwww&&&wwXX',
      'XXw&&&&&wwwwwwwwwwww&&&&&wXX',
      'XXww&&&wwwwwwwwwwwwww&&&wwXX',
      'XXwwwwwwwwwwwwwwwwwwwwwwwwXX',
      'XXwwwwwwwwwwwwcwwwwwwwwwwwXX',
      'XXwwwwwwwwwwwawwwwwwwwwwwwXX',
      'XXXXXXXXXXXXXuuXXXXXXXXXXXXX',
      'XXXXXXXXXXXXXXXXXXXXXXXXXXXX',
    ],
  },
  mine: {
    id: 'mine',
    name: '버려진 광산',
    floor: 'w',
    tier: 6,
    level: `권장 Lv ${ZONE_LEVEL.mine}~${ZONE_LEVEL.quarry}`,
    art: 'lpc',
    bg: 0x000000,
    exits: {
      u: { to: 'forest', arrive: 'd' },
      '>': { to: 'quarry', arrive: 'a' },
    },
    rows: [
      'XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX',
      'XuuXXXXXXXXXXXXXXXXXXYYwwwwwwwwwwww$wX',
      'XwawwwwwwYYXXXXXXXXXXwwwwwwwowwwwwzwwX',
      'XwwwwwwwwwwXXXXXXXXXXwwwwPwwwwwwPwwwwX',
      'XwwwwwzwwwwhhhxhhxhhhwwwzwwwwwwwwwwwwX',
      'XwwwwwwwwwwhhhhxhhhhhwwwwwwwwwzwwwwwwX',
      'XwwwwwwwowwXXXXXXXXXXwwwwPwwwwwwPwwwwX',
      'XYwwwwwwwwYXXXXXXXXXXwwwwwwwwwwwwwwowX',
      'XXXXXXXXXXXXXXXXXXXXXYwwwwwwwwwwwwwwYX',
      'XXXXXXXXXXXXXXXXXXXXXXXXXXXXrrXXXXXXXX',
      'XXXXXXXXXXXXXXXXXXXXXXXXXXXXrrXXXXXXXX',
      'XXXXXXXXXXXXXXXXXXXXXXXXXXXXxrXXXXXXXX',
      'XXXXXXXXXXXXXXXXXXXXXXXXXXXXrxXXXXXXXX',
      'XXXXXXXXXXXXXXXXXXXXXXXXXXXXrrXXXXXXXX',
      'XYYwwwwwwwwwYXXXXXXXXXXXXXXXrrXXXXXXXX',
      'XwwwwwwwwwwwwXXXXXYYwwwwwwwwwwwwwwwwYX',
      'XwwzwwwwwwwowXXXXXwwwwwwwwwwwwowwwwwwX',
      'XwwwwwwwwwwwwXXXXXwwwwwwwwzwwwwwwwwwwX',
      'XwwwPwwwwPwwwhhxhhwwwwPwwwwwwwwwPwwwwX',
      'XwwwwwwwwwwwwhhhxhwwwwwwwwwwwGwwwwwwwX',
      'XwowwwwwwwwwwXXXXXwwzwwwwwwwwwwwwwwwwX',
      'XwwwwwwwwwzwwXXXXXwwwwwwowwwwwwwwwzwwX',
      'XwwwwwwwwwwwwXXXXXYwwwwwwwwwwwwwwwwYYX',
      'XwwwPwwwwPwwwXXXXXXXXXXXXXXXXXXXXXXXXX',
      'XwwwwwwwwwwwwXXXXXXXXXXXXXXXXXXXXXXXXX',
      'XwwwwwzwwwwwwXXXXXXXXXXXXXXXXXXXXXXXXX',
      'X$wwwwwwwwwYYXXXXXXXXXXXXXXXYYwwwwwwwX',
      'XXXXXrrXXXXXXXXXXXXXXXXXXXXXwwwwwwww$X',
      'XXXXXxrXXXXXXXXXXXXXXXXXXXXXwwwzwwwwwX',
      'XXXXXrxXXXXXXXXXXXXXXXXXXXXXwwwwwwwwwX',
      'XXXXXrrXXXXXXXXXXXXXXXXXXXXXwwwwwGwwwX',
      'XYwwwwwwwwwwYYwwwwwwwwwwYXXXwwowwwwwwX',
      'XwwwwwwwwwwwwwwwwwwzwwwwwXXXwwwwwwwwwX',
      'XwwwzwwwwwwwxwwwwwwwwwwwwXXXwwwwwwwwwX',
      'XwwwwwwwPxwwwwwwPwwwwwwwwhxhwwwwwwzwwX',
      'XwwwwwwwwwwwwwwwwwwwowwwwhhhwwwwwwwwwX',
      'XwwwwwwwwwwwzwwxwwwwwwcwwXXXwwwwwww$wX',
      'Xwwwwwwwwwwwwwwwwwwwww>>wXXXYwwwwwwwwX',
      'Xw$wwwwwwwwwwwowwwwwwwwwwXXXXXXXXXXXXX',
      'XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX',
    ],
  },

  quarry: {
    id: 'quarry',
    name: '광산 심층 · 무쇠 채굴장',
    floor: 'w',
    tier: 6,
    level: `보스 · 권장 Lv ${ZONE_LEVEL.quarry}+`,
    art: 'lpc',
    bg: 0x000000,
    exits: { u: { to: 'mine', arrive: 'c' } },
    rows: [
      'XXXXXXXXXXXXXXXXXXXXXXXX',
      'XYYwwwwwwwwwwwwwwwwwwYYX',
      'XwwwwwwwwwwwwwwwwwwwwwwX',
      'XwwwwwwwwwwwwwwwwwwwwwwX',
      'XwwwPwwwwwwwwwwwwwwPwwwX',
      'XwwwwwwwwwwwwwwwwwwwwwwX',
      'XwwwwwwwwwwwwwwwwwwwwwwX',
      'XwwwwwwwwwwwwwwwwwwwwwwX',
      'XwwwwwwwwwwLwwwwwwwwwwwX',
      'XwwwwwwwwwwwwwwwwwwwwwwX',
      'XYwwwwwwwwwwwwwwwwwwwwYX',
      'XwwwwwwwwwwwwwwwwwwwwwwX',
      'XwwwwwwwwwwwwwwwwwwwwwwX',
      'XwwwwwwwwwwwwwwwwwwwwwwX',
      'XwwwwwwwwwwwwwwwwwwwwwwX',
      'XwwwPwwwwwwwwwwwwwwPwwwX',
      'XwwwwwwwwwwwwwwwwwwwwwwX',
      'XwwwwwwwwwwwwwwwwwwwwwwX',
      'XwwwwwwwwwwwcwwwwwwwwwwX',
      'XwwwwwwwwwwawwwwwwwwwwwX',
      'XYwwwwwwwwwwwwwwwwwwwwYX',
      'XXXXXXXXXXXuuXXXXXXXXXXX',
    ],
  },
};

export const SOLID = new Set(['#', 'X', 'T', '~', 'H', 'F', 'R', 'B', 'W', 'P', 'Y', '&']);
export const GATES = ['1', '2', '3'];
export const ARRIVALS = ['a', 'c', 'd', 'e', 'q', 'n'];
/** 밟을 수 있는 장식 (선로, 함정) */
export const DECOR_FLOORS = ['r', 'h', 'x', '%', '*'];
export const NPC_CHARS: Record<string, NpcId> = { M: 'merchant', K: 'smith', E: 'elder', N: 'captain', '@': 'waypoint', '!': 'board' };
export type NpcId = 'merchant' | 'smith' | 'elder' | 'captain' | 'waypoint' | 'board';
/** 바닥으로 그리는 표시 글자 */
export const MARKERS = new Set(['s', 'g', 'b', 'f', 'k', 'z', 'o', 't', 'm', 'i', 'y', 'G', 'C', 'A', 'L', 'V', 'D', '$', ...ARRIVALS, ...Object.keys(NPC_CHARS)]);
export const FLOORS = new Set(['.', ',', ':', '=', 'w', 'r', 'h', 'x', '%', '*']);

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
