/**
 * 이야기 장면의 글. 처음 볼 때(보스 처치 창 · 서장 · 엔딩)와 기사단 회관의 「지난 이야기」가 함께 쓴다.
 * 새 장면은 이 목록에 더하기만 하면 회관에서 다시 볼 수 있다.
 */
import type { SaveData } from '../state/save';

export interface Scene {
  id: string;
  /** 회관 목록에 보일 이름 */
  name: string;
  /** 얼굴 그림 (없으면 빈칸) */
  face?: string;
  /** 본 장면인가 */
  seen: (f: SaveData['flags']) => boolean;
  pages: { title: string; text: string }[];
  /** 처음 볼 때만 덧붙이는 안내 (다시 볼 때는 뺀다) */
  guide?: string;
}

export const STORY = {
  intro: {
    id: 'intro',
    name: '서장 · 마지막 견습 기사',
    face: 'elder',
    seen: (f) => f.introSeen,
    pages: [
      {
        title: '이그나르드',
        text:
          '백 년 전, 기사단은 흑요 드래곤을 화산 깊은 곳에 봉인했습니다. 용의 진짜 이름도 함께 묻었습니다.\n\n' +
          '그 기사단도 이제는 없고, 변경 요새에 남은 것은 견습 기사인 당신 하나뿐.\n\n' +
          '그런데 요즘 들어 슬라임과 고블린이 부쩍 늘었습니다. 봉인에 금이 가고 있다는 소문이 돕니다…',
      },
    ],
  },
  chief: {
    id: 'chief',
    name: '첫 번째 파편',
    face: 'chief',
    seen: (f) => f.chiefDefeated,
    pages: [
      {
        title: '고블린 족장을 쓰러뜨렸다!',
        text:
          '족장의 목에 걸려 있던 검은 돌이 빛을 내며 부서집니다.\n\n' +
          '[봉인석 파편] 획득.\n\n' +
          '파편에서 희미한 열기가 느껴집니다. 아주 먼 곳, 화산 쪽에서 무언가가 뒤척이는 것 같습니다…',
      },
    ],
    guide: '푸른 빛의 문 너머로 요새 귀환.',
  },
  bigwolf: {
    id: 'bigwolf',
    name: '두 번째 파편',
    face: 'bigwolf',
    seen: (f) => f.wolfDefeated,
    pages: [
      {
        title: '거대 늑대를 쓰러뜨렸다!',
        text:
          '잿빛 갈기 아래에서 두 번째 [봉인석 파편]이 굴러 나옵니다. (2 / 5)\n\n' +
          '굴 안쪽 나무꾼의 오두막 터에서 커다란 양손 도끼를 찾았습니다.',
      },
    ],
    guide:
      '■ 양손 도끼: 느리지만 넓고 강한 베기, 적을 멀리 밀어냄.\n' +
      '■ 기술 「대지 강타」: 내려찍어 주변 적 기절.\n' +
      '메뉴 → 장비에서 도끼를 장착하면 싸우는 방식 변화. 숙련도는 무기마다 따로 누적.',
  },
  golem: {
    id: 'golem',
    name: '세 번째 파편',
    face: 'golem',
    seen: (f) => f.golemDefeated,
    pages: [
      {
        title: '광산의 골렘을 쓰러뜨렸다!',
        text:
          '무너진 돌 더미 속에서 심장석이 식어 갑니다. 그 안에 세 번째 [봉인석 파편]이 박혀 있었습니다. (3 / 5)\n\n' +
          '광산 입구에 갇혀 있던 방패병 브론이 풀려났습니다. 요새의 용병대장에게 가면 고용할 수 있습니다.',
      },
    ],
    guide: '■ 대장장이의 더 높은 단계 장비 제작 가능.\n■ 상점에 새 물건 입고.',
  },
  hydra: {
    id: 'hydra',
    name: '네 번째 파편',
    face: 'hydra',
    seen: (f) => f.hydraDefeated,
    pages: [
      {
        title: '늪의 히드라를 쓰러뜨렸다!',
        text:
          '마지막 머리가 진흙 속으로 무너지자 안개가 조금 걷힙니다. 히드라의 목구멍에서 네 번째 [봉인석 파편]이 나왔습니다. (4 / 5)\n\n' +
          '파편 넷이 서로 끌어당기며 뜨겁게 달아오릅니다. 남은 하나는… 화산, 드래곤이 잠든 곳에 있습니다.',
      },
    ],
    guide: '■ 대장장이의 더 높은 단계 장비 제작 가능.',
  },
  ending: {
    id: 'ending',
    name: '이그나르드, 끝',
    face: 'dragon',
    seen: (f) => f.dragonDefeated,
    pages: [
      { title: '흑요 드래곤을 쓰러뜨렸다!', text: '거대한 몸이 용암 속으로 무너지며, 마지막 다섯 번째 [봉인석 파편]이 당신의 발 앞에 떨어집니다. (5 / 5)' },
      { title: '봉인', text: '다섯 개의 파편이 서로를 끌어당기며 하나의 돌이 됩니다.\n\n돌에서 흘러나온 빛이 화산 꼭대기를 덮고, 깨어나려던 드래곤의 숨결이 천천히 잦아듭니다.\n\n식어 가는 돌 위로 옛 글자가 떠오릅니다. 「이그나르드」. 기사단이 함께 묻었던 용의 이름입니다.\n\n백 년 전 기사단이 했던 일을, 당신 혼자서 해냈습니다.' },
      { title: '변경 요새', text: '요새로 돌아오자 촌장, 상인, 대장장이, 용병들이 문 앞에 모여 있습니다.\n\n「견습 기사」라고 부르던 사람은 이제 아무도 없습니다.\n\n변경에 새 기사가 생겼습니다.' },
    ],
  },
  stag: {
    id: 'stag',
    name: '서리뿔 큰사슴',
    face: 'stag',
    seen: (f) => f.stagDefeated,
    pages: [{ title: '서리뿔 큰사슴을 쓰러뜨렸다!', text: '큰사슴이 무릎을 꿇자 벌판의 눈이 그칩니다.\n\n얼음 뿔에 낡은 매듭이 하나 묶여 있습니다. 기사단의 매듭입니다.' }],
    guide: '■ 대장간: 9단계 장비 제작 개방\n■ 큰사슴은 벌판에 다시 나타난다. 「서리뿔」 세트를 떨어뜨린다',
  },
  vice: {
    id: 'vice',
    name: '얼어붙은 부단장',
    face: 'vice',
    seen: (f) => f.viceDefeated,
    pages: [{ title: '얼어붙은 부단장을 쓰러뜨렸다!', text: '투구의 얼음이 갈라지고, 40년 만에 숨이 새어 나옵니다.\n\n「교대인가… 늦었군. 뒤를 보아라.」\n\n갑옷이 눈처럼 무너져 내리고 칼 한 자루만 남습니다.' }],
    guide: '■ 호수의 의뢰와 부단장 의뢰 개방\n■ 부단장은 망루에 다시 나타난다. 「마지막 교대」 세트를 떨어뜨린다',
  },
  winter: {
    id: 'winter',
    name: '긴 겨울, 끝',
    face: 'nameless',
    seen: (f) => f.namelessDefeated,
    pages: [
      { title: '겨울이 멎다', text: '용의 불이 왕좌를 휘감자 얼음 관이 물처럼 흘러내립니다.\n\n망토 안에는 아무도 없습니다. 이름도 얼굴도 잃은 채, 오래 울던 바람 한 줄기뿐입니다.' },
      { title: '하얀 고요', named: true, text: '돌에서 찾은 네 글자를 이어 부릅니다.\n\n「하얀 고요.」\n\n바람이 멈춥니다. 제 이름을 들은 겨울이 처음으로 조용히 내려앉습니다. 해치러 온 것이 아니라, 불러 줄 이를 찾아 헤맨 것이었습니다.' },
      { title: '대가', text: '백 년 전 기사단이 용을 봉인한 것은 옳았습니다. 다만 용의 불이 북쪽의 겨울을 막고 있었다는 것은 아무도 몰랐습니다.\n\n이제 용은 잠든 채로 숨을 쉽니다. 이름을 아는 사람이 있는 한, 불은 꺼지지 않을 것입니다.' },
      { title: '금 안의 사람', text: '용의 숨이 닿자 봉인석의 금이 안쪽에서부터 아물어 갑니다.\n\n그 틈으로 손 하나가 나옵니다. 40년을 홀로 버틴 단장의 손입니다.\n\n「…싸움은, 끝났나.」\n\n당신은 그 손을 잡아당깁니다.' },
    ] as { title: string; text: string; named?: boolean }[],
  },
} satisfies Record<string, Scene>;

export const SCENES: Scene[] = Object.values(STORY);

/** 처음 볼 때의 글: 이야기 + 안내 */
export const firstText = (s: Scene) => s.pages[0].text + (s.guide ? `\n\n${s.guide}` : '');
