/**
 * 촌장: 이야기 안내 · 조작법 · 보스 각성
 */
import { MERC_PARTY2_LEVEL, MERC_SKILL_TRAIN } from '../../data/mercs';
import { SIG_STAGE } from '../../data/techs';
import { ULT_FX, ULT_LEVEL2, ULTS } from '../../data/ult';
import { persist, run } from '../../state/game';
import { AWAKEN_MAX, BOSSES, type BossId, RIFT_EVERY, RIFT_FROM, awakenScale, awakenedBoss, clearedStage, isWinterBoss, maxPick, sealedChance } from '../../systems/awaken';
import { MAX_LEVEL } from '../../systems/progression';
import { ui } from '../ui';
import { show, esc } from '../panel';
import { face } from '../parts';
import { ANSWERS, CHAPTERS } from '../../data/chapters';
import { pendingChapter, unanswered } from '../../systems/story';
import { askWinter, canPickWinter } from './winter';
import { playChapter, playLines } from './story';

/** 조작법 (엔딩 뒤 내용은 엔딩을 본 다음에만) */
function helpText(): string {
  return (
    '【조작】\n' +
    '■ 이동: 화면 왼쪽 아무 데나 누르고 끌기\n' +
    '■ 공격(큰 주황 버튼): 길게 누르면 연속 공격, 가까운 적 자동 조준. 사람 옆에선 말풍선으로 바뀌어 대화\n' +
    '■ 구르기(파란 화살표): 잠깐 무적. 바닥의 빨간 예고를 보고 회피\n' +
    '■ 버프(초록 버튼): 몇 초 동안 전력 강화. 전투 함성 · 수호 태세(Lv 8) · 질풍(Lv 14) · 원소 부여(Lv 20) · 반격 태세(Lv 25) 중 하나를 메뉴 → 스킬에서 선택\n' +
    `■ 궁극기(타오르는 버튼, Lv ${ULT_FX.level}): 화면의 적을 한꺼번에 섬멸. 대기 ${ULT_FX.cooldownMs / 1000}초, 쓰는 동안 무적. 보스는 한 번에 최대 체력의 ${Math.round(ULTS.blades.cap * 100)}%까지. Lv ${ULT_LEVEL2}에는 한 적에게 몰아치는 둘째 궁극기\n` +
    '■ 물약(빨간 병): 체력 회복. 숫자는 남은 개수\n' +
    '■ 귀환(가방 아래 푸른 소용돌이): 1.5초 가만히 있으면 요새로. 요새의 푸른 문은 떠났던 자리로\n\n' +
    '【길 찾기】\n' +
    '■ 가방 → 수첩: 지금 목표와 소문. 단서를 누르면 자세한 길\n' +
    '■ 길잡이 돌(요새의 푸른 룬 돌): 가본 지역과 시련의 굴(1층 · 5층마다)로 바로 이동\n' +
    '■ 지역 이름 옆 Lv가 나보다 높으면 주는 피해 감소, 받는 피해 증가. 너무 낮은 곳은 경험치 감소\n\n' +
    '【강해지기】\n' +
    '■ 가방 → 스킬: 스킬 포인트(★ 표시), 주력 기술(공격 버튼에 등록, 무기 숙련 1 · 3 · 6에 하나씩) · 버프 고르기, 주력 기술의 진화(무기 숙련 12), 주력 룬(레벨 5 · 15 · 30) · 궁극기 룬(레벨 30 · 50)\n' +
    '■ 의뢰 게시판(요새 북쪽): 짧은 목표를 끝내고 보상 수령. 사냥터엔 가끔 몬스터 무리와 보물 고블린 출현\n' +
    '■ 요새의 건물: 여관(골드로 바로 쉬기), 파수탑(거인 · 사냥꾼), 기사단 회관(지난 이야기), 허수아비(내 피해 재기)\n' +
    '■ 상인: 우두머리를 쓰러뜨릴 때마다 새 장비 입고\n' +
    '■ 대장간: 강화 · 제작 · 재련 · 보석 합치기 · 장비 분해 · 재료 교환\n' +
    `■ 용병대장(거대 늑대 처치 뒤): 용병 고용. 훈련 ${MERC_SKILL_TRAIN}단계에 고유 기술, 레벨 ${MERC_PARTY2_LEVEL}부터 두 명 동행, 남는 장신구를 맡길 수 있고 무기와 맞으면 조합 효과. 잡아 본 우두머리와 손실 없는 연습도 가능` +
    (run.save.flags.dragonDefeated
      ? '\n\n【엔딩 뒤】\n' +
        '■ 각성: 드래곤 급으로 강해지는 우두머리 다섯. 단계는 촌장에게서 선택\n' +
        `■ 각성 ${SIG_STAGE}단계를 잡으면 그 보스 무기의 궁극기와 주력 기술 해금, 「봉인 수호자」 세트 조각 획득\n` +
        `■ 시련의 굴 ${RIFT_FROM}층부터 ${RIFT_EVERY}층마다 보스가 지키는 「봉인의 균열」\n` +
        `■ 레벨 ${MAX_LEVEL} 뒤의 경험치는 「잔불 각인」으로\n` +
        '■ 상인의 「귀한 것」: 하루에 하나씩 입고. 대장간은 강화에 실패해도 골드 절반 환급\n' +
        '■ 칭호: 가방 → 능력에서 달기'
      : '')
  );
}

export function talkElder() {
  // 아직 못 본 이야기가 있으면 그것부터
  const next = pendingChapter(run.save);
  if (next) return playChapter(next, () => {});
  const st = run.save.story;
  const f = run.save.flags;
  const text = f.dragonDefeated
    ? '자네 덕에 드래곤은 다시 깊은 잠에 들었네. 다섯 파편이 모여 봉인은 백 년 전보다 단단해졌지.\n\n이제 자네는 견습이 아니라 이 변경의 기사일세.\n\n그래도 몬스터가 다 사라진 건 아니야. 「시련의 굴」은 여전히 깊고, 아직 못 본 장비도 많을 걸세. 도감을 채워 보는 것도 좋겠지.\n\n' + (st.forgave ? `${ANSWERS[st.forgave].after}\n\n` : '') + '화산에서 내려온 마법사 오르반이 용병대장 하르크 밑에 들어갔다네. 상인 브람도 안개 늪에서 구한 장비를 들여왔더군.'
    : f.hydraDefeated
    ? '네 번째 파편… 이제 남은 건 화산뿐이네. 드래곤이 잠든 바로 그곳 말일세.\n\n초원 북동쪽 끝, 용암이 식으며 「잿불 화산」으로 오르는 길이 열렸다네. 꼭대기 「용의 둥지」에 흑요 드래곤이 깨어나려 하고 있어.\n\n화산엔 불덩이를 쏘는 화염 정령과 불을 뿜는 드레이크가 있다네. 분화구가 붉게 달아오르면 피하게.\n\n드래곤은 불을 뿜고 나면 목의 열기 배출구가 드러난다고 하네. 그때를 노리게. 준비가 되면 가게, 기사여.\n\n늪에서 구해 낸 치유사 세린이 하르크에게 갔다더군. 다치면 치료해 줄 게야.'
    : f.golemDefeated
    ? '세 번째 파편까지… 자네가 아니었으면 이 요새는 벌써 무너졌을 걸세.\n\n네 번째 파편은 「안개 늪」에 있다네. 초원 남동쪽 끝, 물이 빠지면서 늪으로 가는 길이 드러났다더군. 늪 깊은 곳 히드라가 파편을 삼켰다는 이야기야.\n\n늪은 안개가 짙어 멀리 보이지 않고, 초록 독 웅덩이는 밟기만 해도 아프다네. 늪 마녀들은 묘한 지팡이를 쓴다더군. 하나 빼앗아 써 보는 것도 좋겠지.\n\n광산에서 풀려난 방패병이 용병대장 하르크를 찾아갔다더군. 둘이 함께라면 든든할 게야.'
    : f.wolfDefeated
    ? '두 번째 파편이로군… 검은 숲의 늑대들까지 날뛰었던 건 봉인이 흔들려서였어.\n\n세 번째 파편은 「버려진 광산」 깊은 곳에 있다네. 검은 숲 서쪽 끝에 무너졌던 갱도 입구가 늑대가 사라지면서 드러났다는군. 광산의 골렘이 심장에 파편을 품고 있다는 이야기가 있네.\n\n광산엔 쓰러져도 다시 일어나는 해골과 폭약을 놓고 도망치는 코볼트가 있다고 하니 조심하게. 바닥의 가시 함정도.\n\n요새에 용병대장 하르크가 왔다네. 혼자가 버겁다면 그를 찾아가 보게.\n\n(무기마다 숙련도 누적. 메뉴 → 능력에서 확인.)'
    : f.chiefDefeated
    ? '그 검은 파편… 봉인석이 틀림없네. 정말로 봉인이 깨지고 있는 게야.\n\n남은 파편은 검은 숲, 광산, 늪, 그리고 화산에 흩어져 있다고 전해지네. 그 길들은 아직 막혀 있지만… 때가 오면 자네가 가야 하네.\n\n초원 서쪽 가시덤불이 걷혔다네. 그 너머 「검은 숲」에 늑대 무리가 들끓는데, 무리의 우두머리가 두 번째 파편을 삼켰다는 소문이야. 늑대는 둘러싸고 번갈아 덤비니 조심하게.\n\n북동쪽 무너진 굴 「시련의 굴」도 다시 열렸네. 들어갈 때마다 모양이 바뀌고, 깊이 내려갈수록 강한 적과 좋은 장비가 기다릴 걸세.\n\n(레벨이 오르면 메뉴 → 스킬에서 포인트 사용, 대장간에서 재료로 장비 제작.)'
    : '왔는가, 견습 기사.\n\n북쪽 초원에 고블린이 들끓고 있네. 초원 끝 바위 동굴은 옛 기사단 초소의 지하로 이어지는데, 고블린 족장이 거기 눌러앉았다는군.\n\n놈을 쓰러뜨려 주게. 가기 전에 상인 브람에게 물약을 사 두고, 바닥이 빨갛게 빛나면 구르게.';
  ui.dialog({
    speaker: '촌장 에드릭',
    text: f.dragonDefeated ? `${text}\n\n…그런데 봉인석이 다시 떨리고 있네. 드래곤뿐 아니라 자네가 쓰러뜨린 다섯 우두머리가 모두 깨어났어. 이번엔 하나같이 드래곤만큼 강하고, 쓰러질 때마다 더 강해져서 돌아온다네.\n\n시련의 굴 30층부터는 5층마다 「봉인의 균열」이 길을 막는다는군.${st.seen.includes('c6') ? ' 그 안에서 단장이 아직 버티고 계시네. 우두머리를 쓰러뜨리는 것이 곧 그분을 돕는 일일세.' : ' 닫히는 균열에서 사람 목소리를 들었다는 이도 있네.'}`.replace(' 그 안에서 단장이 아직 버티고 계시네. 우두머리를 쓰러뜨리는 것이 곧 그분을 돕는 일일세.', f.namelessDefeated ? ' 단장님도 돌아오셨으니, 이제 남은 것은 꿈의 찌꺼기를 치우는 일뿐일세.' : '$&') + (f.namelessDefeated ? '\n\n겨울도 제 이름을 듣고 돌아갔네. 다만 그 꿈은 북쪽에 남아, 큰사슴과 부단장과 겨울이 다시 일어난다더군.' : '') : text,
    choices: [
      { label: '알겠습니다', action: () => {}, primary: true },
      ...(unanswered(st) ? [{ label: '숨겨 온 이야기를 듣는다', action: () => playChapter(CHAPTERS[4], () => {}) }] : []),
      ...(st.forgave === 'no' ? [{ label: '이제 용서한다고 말한다', action: forgive }] : []),
      ...(f.dragonDefeated ? [{ label: '보스 각성 단계 고르기', action: () => renderAwaken() }] : []),
      ...(canPickWinter() ? [{ label: '북쪽의 겨울 고르기', action: () => askWinter(() => ui.toast(run.save.winter.hard ? '북쪽이 「혹한」으로' : '북쪽이 「보통」으로', 'info')) }] : []),
      { label: '조작법 보기', action: () => ui.dialog({ title: '조작법', text: helpText(), choices: [{ label: '확인', action: () => {} }] }) },
    ],
  });
}

/** 나중에 마음이 바뀌면 */
function forgive() {
  run.save.story.forgave = 'yes';
  persist();
  playLines(CHAPTERS[4].name, [ANSWERS.yes.line], () => {});
}

/** 각성: 보스마다 다음에 만날 단계를 고른다 */
function renderAwaken() {
  const aw = run.save.awaken;
  const num = (n: number) => n.toLocaleString('ko-KR');
  const rows = BOSSES.filter((b) => aw[b.id].unlocked > 0).map((b) => {
    const a = aw[b.id];
    const top = maxPick(a);
    const sc = awakenScale(a.pick, isWinterBoss(b.id));
    const st = a.pick > 0 ? awakenedBoss(b.id, a.pick) : null;
    const sealed = sealedChance(a.pick, false);
    const info = st
      ? `<span>체력 <b>${num(st.hp)}</b></span><span>공격 <b>${num(st.atk)}</b></span><span>방어 <b>${num(st.def)}</b></span>
         <span>경험치 <b>×${sc.exp.toFixed(1)}</b></span><span>골드 <b>×${sc.gold.toFixed(1)}</b></span><span>전설 <b>+${sc.bonusItems}개</b></span>
         <span>공격 빠르기 <b>+${Math.round((sc.pace - 1) * 100)}%</b></span>${sealed ? `<span>봉인 세트 <b>${Math.round(sealed * 100)}%</b></span>` : ''}`
      : '';
    return `<div class="awk ${a.pick > 0 ? 'up2' : ''}"><div class="awk-top">${face(b.id)}<div class="c-main"><div class="c-title">${esc(b.short)}</div><p>처치 ${clearedStage(aw, b.id)}단계<br>열림 ${top}/${AWAKEN_MAX}단계</p></div>
      <div class="stepper"><button data-act="step" data-id="${b.id}" data-d="-1" aria-label="낮추기" ${a.pick <= 0 ? 'disabled' : ''}>−</button><b>${a.pick}</b><button data-act="step" data-id="${b.id}" data-d="1" aria-label="올리기" ${a.pick >= top ? 'disabled' : ''}>+</button></div></div>
      ${a.pick < top - 1 ? `<div class="btns"><button class="wide-btn" data-act="step" data-id="${b.id}" data-d="${top - a.pick}">가장 높은 ${top}단계로</button></div>` : ''}${info ? `<div class="awk-info">${info}</div>` : ''}</div>`;
  }).join('');
  show(
    `<h3>보스 각성</h3>
     <p class="note">열린 가장 높은 단계를 잡으면 다음 단계 개방. 0단계는 이야기에서 만난 원래 모습${aw.nameless.unlocked ? '(긴 겨울의 셋은 고른 세기 그대로)' : ''}. 각성한 보스의 세트 조각은 최종 장비에 버금가는 위력.<br><b>${SIG_STAGE}단계</b> 처치: 그 보스 무기의 궁극기, 「봉인 수호자」 세트 조각. <b>5 · 10단계</b>: 칭호</p>
     <div class="ui-scroll list">${rows}</div>`,
    {
      step: (el) => {
        const a = aw[el.dataset.id as BossId];
        a.pick = Math.max(0, Math.min(maxPick(a), a.pick + Number(el.dataset.d)));
        persist();
        renderAwaken();
      },
    },
    { closable: true, wide: true, cls: 'keep', view: 'awaken' },
  );
}
