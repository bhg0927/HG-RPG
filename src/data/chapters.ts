/**
 * 큰 줄기 이야기: 「봉인석은 왜 금이 갔나」 다섯 장과, 넓은 지역의 명소에 놓인 단서 여섯.
 * 말풍선 하나에 두 문장까지, 한 번에 다섯 개까지 (tests/story.test.ts 가 지킨다).
 */
import type { BossFlag } from '../systems/journal';
import type { RegionId } from './items';

/** 말하는 사람이 없으면 지문 */
export type Mood = 'happy' | 'sad' | 'shock';
export interface Line {
  who?: string;
  text: string;
  /** 큰 얼굴의 표정 (없으면 평소 얼굴) */
  mood?: Mood;
  /** 5장의 물음에 이렇게 답했을 때만 (아직 답하지 않았으면 no) */
  answer?: Answer;
}
export const ME = '나';
const E = '촌장 에드릭';
export const LEADER = '단장 이졸데';
const L = LEADER;

export type ClueId = PlaceClueId | EchoId;
export type PlaceClueId = 'shrine' | 'tower' | 'gems' | 'chapel' | 'helm' | 'altar';
/** 봉인의 균열에서 듣는 목소리 (엔딩 뒤) */
export type EchoId = 'echo1' | 'echo2';
export interface Echo {
  id: EchoId;
  name: string;
  lines: Line[];
}
export interface Clue {
  id: PlaceClueId;
  map: RegionId;
  /** 명소 번호 (지도의 places) */
  place: string;
  /** 화면에 뜨는 이름 */
  name: string;
  /** 살펴보는 자리 (칸) */
  x: number;
  y: number;
  lines: Line[];
}

export const CLUES: Clue[] = [
  {
    id: 'shrine', map: 'field', place: 'shrine', name: '위령비의 글', x: 88, y: 9,
    lines: [
      { text: '「마지막 원정대, 여기서 길을 떠나다.」 날짜는 40년 전입니다.' },
      { text: '그 아래 이름이 서른한 줄 새겨져 있습니다. 맨 아래 한 줄만 누군가 끌로 깎아 냈습니다.' },
    ],
  },
  {
    id: 'tower', map: 'forest', place: 'tower', name: '벽에 새긴 글', x: 107, y: 22,
    lines: [
      { text: '「단장은 화산으로 간다. 우리는 따르지 않고 광산으로 간다.」' },
      { text: '옆에 서툰 글씨가 하나 더 있습니다. 「막내는 울면서 단장을 따라갔다.」' },
    ],
  },
  {
    id: 'gems', map: 'mine', place: 'gems', name: '수정에 새긴 그림', x: 95, y: 9,
    lines: [
      { text: '수정 벽에 거인 다섯이 새겨져 있습니다. 모두 화산을 바라보고 서 있습니다.' },
      { text: '「땅이 낳은 파수꾼들, 봉인을 둘러 지키다.」' },
    ],
  },
  {
    id: 'chapel', map: 'swamp', place: 'chapel', name: '젖은 일지', x: 84, y: 66,
    lines: [
      { text: '「화산에서 혼자 걸어 내려온 젊은 기사를 이레 동안 돌보았다.」' },
      { text: '「이름을 물어도 울기만 했다. 몸이 낫자 변경 요새 쪽으로 떠났다.」' },
    ],
  },
  {
    id: 'helm', map: 'volcano', place: 'helm', name: '녹슨 투구', x: 118, y: 101,
    lines: [
      { text: '단장의 투구입니다. 곁의 바위에 칼로 급히 새긴 글이 있습니다.' },
      { text: '「막내야, 뒤돌아보지 말고 내려가라.」' },
    ],
  },
  {
    id: 'altar', map: 'volcano', place: 'altar', name: '제단의 손자국', x: 84, y: 26,
    lines: [
      { text: '돌이 녹아 두 손자국이 남았습니다. 한 번은 힘을 끌어내려고 댄 자국입니다.' },
      { text: '그 위에 더 깊은 자국이 겹쳐 있습니다. 벌어지는 금을 온몸으로 누른 자국입니다.' },
    ],
  },
];

/** 균열의 보스를 쓰러뜨릴 때마다 앞에서부터 하나씩. 몇 층이든 상관없다 */
export const ECHOES: Echo[] = [
  {
    id: 'echo1', name: '균열 너머의 목소리',
    lines: [
      { text: '닫혀 가는 균열 너머에서 사람 목소리가 들립니다. 낮고 지친 목소리입니다.' },
      { text: '「아직 싸우는 이가 있는가. 그렇다면 나도 조금 더 버틸 수 있겠군.」' },
    ],
  },
  {
    id: 'echo2', name: '단장의 목소리',
    lines: [
      { text: '같은 목소리가 다시 들립니다. 「우두머리가 쓰러져 있는 동안에는 금이 좁아진다네.」' },
      { text: '「막내를 만나거든 전해 주게. 내려가라고 한 것을 한 번도 후회하지 않았다고.」' },
    ],
  },
];

export type ChapterId = 'c1' | 'c2' | 'c3' | 'c4' | 'c5' | 'c6' | 'w1' | 'w2' | 'w3' | 'w4';
export interface Chapter {
  id: ChapterId;
  name: string;
  /** 이 우두머리를 쓰러뜨리고 요새에 돌아오면 */
  after: BossFlag | 'namelessDefeated';
  /** 엔딩 뒤의 장: 균열의 목소리를 들은 뒤 · 5장을 본 뒤 (긴 겨울) */
  when?: 'echo' | 'snow';
  /** 아직 못 본 장에 회관이 보여 줄 말 */
  hint?: string;
  /** 회관 목록의 얼굴 */
  face: string;
  /** clue 가 있는 줄은 그 단서를 찾았을 때만 나온다 (여럿이면 먼저 맞는 것 하나) */
  lines: (Line & { clue?: ClueId })[];
}

export const CHAPTERS: Chapter[] = [
  {
    id: 'c1', name: '1장 · 초소에 남은 갑옷', after: 'chiefDefeated', face: 'elder',
    lines: [
      { who: E, mood: 'happy', text: '무사히 돌아왔구먼! 그 검은 돌은 봉인석 파편이 틀림없네.' },
      { who: ME, text: '초소에서 기사단 갑옷을 봤습니다. 백 년 전 것치고는 너무 멀쩡하던데요.' },
      { clue: 'shrine', text: '위령비에서 깎여 나간 이름 이야기를 꺼내자, 촌장이 말없이 화산 쪽 하늘을 봅니다.' },
      { who: E, mood: 'sad', text: '…40년 전 것일세. 마지막 원정대가 화산으로 가다 그 초소에 묵었지.' },
      { who: E, mood: 'sad', text: '아무도 돌아오지 못했다네. 오늘은 그만 쉬게.' },
    ],
  },
  {
    id: 'c2', name: '2장 · 갈라진 깃발', after: 'wolfDefeated', face: 'captain',
    lines: [
      { who: '용병대장 하르크', text: '숲에서 낡은 기사단 깃발 둘을 주웠네. 하나는 화산, 하나는 광산 쪽에 꽂혀 있더군.' },
      { who: ME, mood: 'shock', text: '원정대가 숲에서 둘로 갈라진 겁니까?' },
      { who: E, text: '단장의 계획에 반대한 사람들이 있었네. 그들은 단장을 떠나 광산으로 갔지.' },
      { clue: 'tower', who: ME, text: '파수탑 벽에 단장을 따라간 막내 기사 이야기가 있었습니다. 아는 사람입니까?' },
      { who: E, mood: 'sad', text: '…오래된 일일세. 세 번째 파편도 광산에 있으니 조심하게.' },
    ],
  },
  {
    id: 'c3', name: '3장 · 땅의 파수꾼', after: 'golemDefeated', face: 'smith',
    lines: [
      { who: '대장장이 고른', text: '골렘의 심장석에 기사단 망치 자국이 있어. 부수려던 게 아니라 깨우려던 자국이야.' },
      { who: E, text: '광산으로 간 이들은 거인의 힘을 빌리려 했네. 거인은 본래 봉인을 지키던 땅의 파수꾼이거든.' },
      { clue: 'gems', who: ME, text: '수정 벽의 거인들도 화산을 지켜보고 있었습니다.' },
      { who: ME, text: '그런데 왜 사람을 공격합니까?' },
      { who: E, text: '지킬 봉인이 깨져 길을 잃은 게야. 자네가 쓰러뜨리면 다시 땅속에서 잠든다네.' },
    ],
  },
  {
    id: 'c4', name: '4장 · 부러진 문장', after: 'hydraDefeated', face: 'merchant',
    lines: [
      { who: '상인 브람', text: '늪에서 건진 짐에 이런 게 있더군. 부러진 기사단 문장일세.' },
      { who: ME, mood: 'shock', text: '원정대에서 살아 돌아온 사람이 있었군요.' },
      { clue: 'chapel', who: ME, text: '예배당 일지에도 있었습니다. 젊은 기사가 변경 요새 쪽으로 떠났다고요.' },
      { text: '촌장이 문장을 받아 듭니다. 손이 떨립니다.' },
      { who: E, mood: 'sad', text: '…드래곤을 재우고 돌아오게. 그때 모두 말하겠네.' },
    ],
  },
  {
    id: 'c5', name: '5장 · 막내 기사', after: 'dragonDefeated', face: 'elder',
    lines: [
      { who: E, mood: 'sad', text: '그 막내 기사가 날세. 혼자 살아 돌아와 40년을 숨겼네.' },
      { who: E, text: '단장은 변경을 지킬 힘을 얻으려고 봉인석에 손을 댔네. 그때 금이 간 게야.' },
      { clue: 'altar', who: ME, text: '제단에 손자국이 겹쳐 있었습니다. 단장은 마지막에 그 금을 막으려 했습니다.' },
      { clue: 'helm', who: ME, mood: 'sad', text: '투구 곁에 글이 있었습니다. 뒤돌아보지 말고 내려가라고요.' },
      { who: E, mood: 'sad', text: '그래, 나를 내려보내고 제 몸으로 금을 막았네. 그 덕에 봉인이 40년을 더 버텼지.' },
      { who: E, mood: 'sad', text: '봉인을 깬 게 기사단이라고 차마 말하지 못해, 그 짐을 자네에게 지웠네. 나를 용서하겠나?' },
    ],
  },
  {
    id: 'c6', name: '뒷이야기 · 금 안의 사람', after: 'dragonDefeated', when: 'echo', face: 'elder', hint: '시련의 굴 30층부터 5층마다 있는 「봉인의 균열」을 닫아 보세요',
    lines: [
      { who: ME, mood: 'shock', text: '균열이 닫힐 때 사람 목소리를 들었습니다. 아직 싸우는 이가 있느냐고 묻더군요.' },
      { who: E, mood: 'sad', text: '…단장의 목소리일세. 40년을 그 금 안에서 버티고 계셨구먼.' },
      { clue: 'echo2', who: ME, mood: 'sad', text: '막내에게 전해 달라고 했습니다. 내려보낸 것을 한 번도 후회하지 않았다고요.' },
      { who: E, text: '우두머리들은 모두 파편을 품었던 것들일세. 용이 잠결에 뒤척이면, 그 꿈을 따라 다시 일어나는 게야.' },
      { who: E, text: '꿈은 진 싸움을 기억해 더 세져서 돌아오지. 그래도 자네가 쓰러뜨릴 때마다 단장의 짐이 가벼워진다네.' },
    ],
  },
  {
    id: 'w1', name: '긴 겨울 · 첫눈', after: 'dragonDefeated', when: 'snow', face: 'elder', hint: '드래곤을 재운 뒤 요새에서',
    lines: [
      { text: '요새에 때아닌 첫눈이 내립니다. 불을 피워도 손끝이 시리고, 눈은 그칠 기미가 없습니다.' },
      { who: E, mood: 'shock', text: '용을 완전히 재운 날부터 내리는구먼. 백 년 전 봉인한 해에도 눈이 왔다고 들었네.' },
      { clue: 'echo2', text: '균열에서 들은 단장의 목소리를 전하자, 촌장이 북쪽 하늘을 오래 바라봅니다.' },
      { who: E, mood: 'sad', text: '단장이 늘 「봉인이 단단할수록 북쪽의 겨울이 내려온다」고 하셨지. 이제야 그 뜻을 알겠네.' },
      { who: E, text: '북쪽 고개에 기사단이 지키던 화톳불이 다섯 있네. 위령비 곁 산길로 올라가 불씨를 살려 주게.' },
    ],
  },
  {
    id: 'w2', name: '긴 겨울 · 겨울의 문지기', after: 'stagDefeated', when: 'snow', face: 'elder', hint: '고개 끝의 벌판에서 돌아온 뒤',
    lines: [
      { who: ME, text: '큰사슴이 쓰러진 자리에서 눈이 그쳤습니다. 뿔에는 기사단의 낡은 매듭이 묶여 있었습니다.' },
      { who: E, mood: 'shock', text: '…부단장이 아끼던 사슴일세. 40년 전 북쪽을 살피러 떠나고는 둘 다 소식이 끊겼지.' },
      { clue: 'tower', who: ME, text: '감시탑 벽에도 있었습니다. 모두가 단장을 따라간 것은 아니라고요.' },
      { who: E, mood: 'sad', text: '그 사슴이 고개를 막고 있었다면, 겨울을 데려온 게 아니라 붙들고 있던 것인지도 모르겠네.' },
      { who: E, text: '벌판 북쪽에 얼어붙은 호수가 있네. 그 끝의 망루가 부단장이 지키던 자리일세.' },
    ],
  },
  {
    id: 'w3', name: '긴 겨울 · 마지막 교대', after: 'viceDefeated', when: 'snow', face: 'vice', hint: '호수 북쪽 망루에서 돌아온 뒤',
    lines: [
      { who: ME, text: '망루에 부단장이 있었습니다. 40년 동안 얼어붙은 채 북쪽만 보고 서 있었습니다.' },
      { who: E, mood: 'sad', text: '…교대가 끝내 가지 않았으니 자리를 뜨지 않은 게야. 그럴 분이지.' },
      { clue: 'shrine', who: ME, text: '그분 이름도 위령비에 있습니까? 이번에는 제대로 불러 드리고 싶습니다.' },
      { who: ME, mood: 'shock', text: '쓰러지면서 「뒤를 보아라」 하고 말했습니다. 망루 너머에는 눈밖에 없었는데요.' },
      { who: E, text: '그렇다면 겨울에게도 주인이 있다는 말일세. 부단장이 막고 있던 것이 그 너머에 있겠구먼.' },
    ],
  },
  {
    id: 'w4', name: '긴 겨울 · 돌아온 이름', after: 'namelessDefeated', when: 'snow', face: 'elder', hint: '망루 너머 겨울의 왕좌에서 돌아온 뒤',
    lines: [
      { text: '눈이 그친 요새의 문 앞에 낡은 갑옷 차림의 사람이 서 있습니다. 촌장이 지팡이를 떨어뜨립니다.' },
      { who: L, text: '막내야, 많이 늙었구나. 나는 하룻밤 잔 것 같은데.' },
      { who: E, mood: 'sad', text: '단장님… 40년입니다. 저는 그날 뒤도 안 돌아보고 내려왔습니다.' },
      { answer: 'yes', who: L, text: '내가 그러라고 했지. 여기 이 기사도 너를 용서했다던데, 이제 너도 너를 놓아주어라.' },
      { answer: 'no', who: L, text: '내가 그러라고 했지. 용서는 저 기사가 천천히 정할 일이고, 너는 이제 고개를 들어라.' },
      { who: L, text: '봉인은 옳았지만 용이 겨울을 막고 있던 줄은 아무도 몰랐다. 이번에는 그 값까지 위령비에 적어 두자.' },
    ],
  },
];

/** 호수의 마지막 화톳불을 살렸을 때 (컷인) */
export const LAKE_END: Line[] = [
  { text: '마지막 불이 붙자 얼음 밑에서 종소리가 한 번 울립니다. 가라앉은 초소의 종입니다.' },
  { text: '초소 벽에 이름이 줄지어 새겨져 있습니다. 맨 아랫줄은 「교대가 올 때까지」입니다.' },
  { who: ME, mood: 'shock', text: '망루에 누가 서 있다. 눈이 저렇게 쌓이도록 움직이질 않는데.' },
];

/** 고개의 화톳불을 모두 살린 뒤 */
export const PASS_END: Line[] = [
  { text: '화톳불 다섯이 이어지자 고개의 눈보라가 물러갑니다. 북쪽 끝의 얼음벽도 천천히 녹아내립니다.' },
  { text: '눈 너머로 큰 뿔의 그림자가 천천히 지나갑니다. 이쪽을 한 번 돌아봅니다.' },
  { who: ME, mood: 'shock', text: '…저게 겨울을 데려온 건가.' },
];

/** 5장의 물음에 답한 뒤. 바뀌는 것은 촌장의 말과 회관의 장면뿐이다 */
export type Answer = 'yes' | 'no';
export const ANSWERS: Record<Answer, { label: string; line: Line; after: string }> = {
  yes: {
    label: '용서합니다',
    line: { who: E, mood: 'happy', text: '고맙네. 위령비에 내 이름을 다시 새기고, 모두에게 사실대로 말하겠네.' },
    after: '위령비 맨 아래에 내 이름을 다시 새겼다네. 40년 만에 고개를 들고 다니는구먼.',
  },
  no: {
    label: '아직은 못 하겠습니다',
    line: { who: E, mood: 'sad', text: '그래야지. 용서받자고 한 말이 아니라, 자네는 알아야 했네.' },
    after: '자네 마음이 풀리지 않은 것은 아네. 그래도 요새 사람들에게 모두 사실대로 말했다네.',
  },
};
