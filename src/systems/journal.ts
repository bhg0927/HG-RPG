/**
 * 모험 수첩 (순수 함수): 지금 목표를 "소문"으로 흘리고, 원하면 더 자세한 "단서"를 보여 준다.
 * 보스를 처음 쓰러뜨렸을 때 열린 길의 대략적 방향(새 소식)도 여기서 정한다.
 */
import { ZONE_LEVEL } from './levels';
import { LAKE_FIRES } from '../data/lakeMap';
import { FIRES } from '../data/passMap';
import { type ExitDef, type MapId, MAPS } from '../data/maps';
import { eulReul } from './travel';

type Flags = Record<string, boolean>;
export type BossFlag = NonNullable<ExitDef['requires']>;

export interface Goal {
  /** 목표가 바뀌었는지 알아보는 데 쓴다 */
  id: string;
  title: string;
  /** 소문: 어디쯤인지만 (탐험 느낌을 남긴다) */
  rumor: string;
  /** 단서: 누르면 보이는 자세한 길 */
  clue: string;
  /** 이 목표를 이루면 켜지는 깃발 */
  boss?: BossFlag;
  /** 어디로 가면 되나 (짧게) */
  where: string;
}

export function currentGoal(f: Flags, deepest = 0): Goal {
  if (!f.chiefDefeated) {
    return {
      id: 'chief',
      boss: 'chiefDefeated',
      where: `초원 북쪽 끝 바위 동굴 · 권장 Lv ${ZONE_LEVEL.dungeon}`,
      title: '고블린 족장 (봉인석 파편 1 / 5)',
      rumor: '초원 북쪽 끝 바위 동굴이 옛 기사단 초소의 지하로 이어진다. 고블린 족장이 거기 눌러앉았다고 한다.',
      clue: '요새 북쪽 문 → 변경 초원 → 가운데 흙길을 따라 강의 다리를 건너 맨 위까지. 바위 사이 동굴이 「무너진 초소 지하」. 방의 몬스터를 모두 쓰러뜨리면 다음 철창이 열린다.',
    };
  }
  if (!f.wolfDefeated) {
    return {
      id: 'wolf',
      boss: 'wolfDefeated',
      where: `초원 서쪽 → 검은 숲 맨 위 동굴 · 권장 Lv ${ZONE_LEVEL.den}`,
      title: '늑대 우두머리 (봉인석 파편 2 / 5)',
      rumor: '초원 서쪽을 막던 가시덤불이 걷혔다. 그 너머 검은 숲, 늑대 무리의 우두머리가 두 번째 파편을 삼켰다고 한다.',
      clue: '변경 초원 왼쪽 끝(강 북쪽) → 「검은 숲」. 가운데 갈림길에서 위쪽 길로 개울을 건너 끝까지 가면 동굴 「늑대 굴」.',
    };
  }
  if (!f.golemDefeated) {
    return {
      id: 'golem',
      boss: 'golemDefeated',
      where: `검은 숲 서쪽 끝 갱도 → 광산 깊은 곳 · 권장 Lv ${ZONE_LEVEL.quarry}`,
      title: '광산의 골렘 (봉인석 파편 3 / 5)',
      rumor: '늑대가 사라진 뒤로, 검은 숲 서쪽 끝 무너졌던 갱도에서 쇠 부딪는 소리가 들린다고 한다.',
      clue: '검은 숲 왼쪽 끝 가운데쯤의 갱도 → 「버려진 광산」. 큰 방들이 갱도로 이어지니 선로를 따라 오른쪽 아래 끝까지 가서 수직굴로 내려가면 채석장, 거기 골렘이 있다.',
    };
  }
  if (!f.hydraDefeated) {
    return {
      id: 'hydra',
      boss: 'hydraDefeated',
      where: `초원 남동쪽 → 안개 늪 맨 위 · 권장 Lv ${ZONE_LEVEL.lair}`,
      title: '늪의 히드라 (봉인석 파편 4 / 5)',
      rumor: '초원 남동쪽, 강 아래쪽에서 물이 빠지며 안개 낀 늪으로 가는 길이 드러났다고 한다. 히드라가 파편을 삼켰다는 이야기다.',
      clue: '변경 초원에서 강을 건너 남쪽 → 오른쪽 끝 → 「안개 늪」. 다리를 건너며 계속 위로 올라가면 맨 위 동굴이 「히드라의 둥지」.',
    };
  }
  if (!f.dragonDefeated) {
    return {
      id: 'dragon',
      boss: 'dragonDefeated',
      where: `초원 북동쪽 → 잿불 화산 꼭대기 · 권장 Lv ${ZONE_LEVEL.peak}`,
      title: '흑요 드래곤 (봉인석 파편 5 / 5)',
      rumor: '초원 북동쪽 끝, 용암이 식으며 화산으로 오르는 길이 열렸다. 꼭대기에서 드래곤이 깨어나려 한다.',
      clue: '변경 초원 강 북쪽 오른쪽 끝 → 「잿불 화산」. 화산 맨 위 계단을 오르면 「용의 둥지」.',
    };
  }
  return {
    id: 'deep',
    where: '초원 북동쪽 시련의 굴',
    title: '시련의 굴 · 도감 채우기',
    rumor: '드래곤은 다시 잠들었지만, 우두머리 다섯이 모두 드래곤만큼 강하게 깨어났다(촌장에게서 각성 단계 고르기). 초원 북동쪽 「시련의 굴」은 30층부터 5층마다 「봉인의 균열」이 길을 막는다.',
    clue: `변경 초원 위쪽 오른편 바위 굴이 「시련의 굴」. 들어갈 때마다 모양이 바뀐다. 최고 기록: ${deepest ? `지하 ${deepest}층` : '없음'} (길잡이 돌로 5층마다 바로 이동).`,
  };
}

/** 목표마다 가야 할 지도 */
export const GOAL_MAP: Record<string, MapId> = { chief: 'dungeon', wolf: 'den', golem: 'quarry', hydra: 'lair', dragon: 'peak', deep: 'deep' };

/** 이 지도에서 목표로 가려면 어느 출구로 나가나 (지도 표시용 글자). 길이 이어진 순서대로 찾아 첫 출구를 돌려준다 */
export function goalExit(from: MapId, goalId: string): string | null {
  const to = GOAL_MAP[goalId];
  if (from === 'deep' || from === to) return null;
  const seen = new Set<MapId>([from]);
  let edge: { map: MapId; first: string }[] = Object.entries(MAPS[from].exits).map(([ch, ex]) => ({ map: ex.to, first: ch }));
  while (edge.length) {
    const next: typeof edge = [];
    for (const e of edge) {
      if (e.map === to) return e.first;
      if (seen.has(e.map) || e.map === 'deep') continue;
      seen.add(e.map);
      for (const ex of Object.values(MAPS[e.map].exits)) next.push({ map: ex.to, first: e.first });
    }
    edge = next;
  }
  return null;
}

/** 곁가지 소문 (지금 해 볼 만한 것) */
export function sideNotes(f: Flags, o: { mercOwned: boolean; level: number; fires?: number; lake?: number }): string[] {
  const out: string[] = [];
  if (f.wolfDefeated && !o.mercOwned) out.push('용병대장 하르크가 요새에 와 있다. 돈을 내면 사냥터까지 함께 간다.');
  if (f.golemDefeated && !f.staffFound) out.push('안개 늪의 마녀들이 묘한 지팡이를 쓴다고 한다. 하나 빼앗아 볼까?');
  if (f.chiefDefeated && o.level < 40) out.push('시련의 굴은 깊이 내려갈수록 좋은 장비가 나온다고 한다.');
  if (o.level >= 25 && !f.dragonDefeated) out.push('버프 전부 해금. 메뉴 → 스킬에서 싸우는 방식에 맞게 선택.');
  if (f.dragonDefeated) out.push('각성한 우두머리를 3단계까지 쓰러뜨리면, 그 우두머리의 무기에 잠든 고유 기술이 깨어난다고 한다.');
  if (f.dragonDefeated && o.fires !== undefined && o.fires < FIRES.length) out.push(`초원 북쪽, 위령비 곁의 산길이 눈 덮인 고개로 이어진다. 살려 낸 화톳불 ${o.fires} / ${FIRES.length}.`);
  if (o.fires === FIRES.length && !f.stagDefeated) out.push('고개 북쪽 끝의 얼음벽이 녹았다. 그 너머 벌판에서 서리뿔 큰사슴이 기다린다.');
  if (f.stagDefeated && o.lake !== undefined && o.lake < LAKE_FIRES.length) out.push(`큰사슴의 벌판 북쪽 끝이 얼어붙은 호수로 이어진다. 살려 낸 화톳불 ${o.lake} / ${LAKE_FIRES.length}.`);
  if (o.lake === LAKE_FIRES.length && !f.viceDefeated) out.push('호수 북쪽 끝의 얼음이 녹았다. 그 너머 망루에 아직도 누가 서 있다.');
  if (f.viceDefeated && !f.namelessDefeated) out.push('부단장이 지키던 북쪽 길이 열렸다. 그 끝에 이름 없는 겨울이 앉아 있다. 이름 조각을 찾으면 공격이 하나씩 약해진다.');
  if (f.namelessDefeated) out.push('겨울은 돌아갔지만 큰사슴과 부단장, 겨울의 꿈은 남았다. 촌장에게서 각성 단계를 고를 수 있다.');
  return out;
}

/** 보스를 처음 쓰러뜨렸을 때: 어디에 새 길이 열렸는지 (대략적인 방향만) */
export const UNLOCK_NEWS: Partial<Record<BossFlag, string>> = {
  chiefDefeated: '초원 서쪽의 가시덤불이 걷히고, 북동쪽 바위 굴도 다시 열렸다는 소식.',
  wolfDefeated: '검은 숲 서쪽 끝, 무너졌던 갱도 입구가 드러났다는 소식.',
  golemDefeated: '초원 남동쪽 강 아래에서 물이 빠지는 소리가 들린다는 소식.',
  hydraDefeated: '초원 북동쪽 끝의 용암이 식어 화산으로 오를 수 있게 되었다는 소식.',
  dragonDefeated: '초원 북쪽, 위령비 곁의 막혀 있던 산길이 드러났다는 소식.',
  stagDefeated: '큰사슴의 벌판 북쪽, 얼어붙은 호수로 내려가는 길이 열렸다는 소식.',
  viceDefeated: '북쪽 망루의 뒤, 아무도 돌아오지 않은 길이 열렸다는 소식.',
};

const BOSS_NAME: Record<BossFlag, string> = {
  chiefDefeated: '고블린 족장',
  wolfDefeated: '거대 늑대',
  golemDefeated: '광산의 골렘',
  hydraDefeated: '늪의 히드라',
  dragonDefeated: '흑요 드래곤',
  stagDefeated: '서리뿔 큰사슴',
  viceDefeated: '얼어붙은 부단장',
};

/**
 * 막힌 길 앞에서: "나중에 올 곳이구나 → 그럼 지금은 뭘 먼저?" 로 이어지는 말풍선 글.
 * 막힌 길을 여는 보스가 바로 지금 목표인지, 그 전에 할 일이 남았는지에 따라 달라진다.
 */
export function blockedAdvice(requires: BossFlag, f: Flags, deepest = 0): { later: string; next: string; isNow: boolean } {
  const goal = currentGoal(f, deepest);
  const isNow = goal.boss === requires;
  const later = `🔒 ${eulReul(BOSS_NAME[requires])} 쓰러뜨리면 열릴 것 같다.`;
  const next = isNow
    ? `▶ 바로 지금 목표! ${goal.where}`
    : `▶ 아직 이르다. 먼저: ${goal.title.replace(/ \(.*\)$/, '')} — ${goal.where}`;
  return { later, next, isNow };
}
