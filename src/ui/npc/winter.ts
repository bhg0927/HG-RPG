/**
 * 북쪽의 겨울 세기: 보통 / 혹한. 처음 들어갈 때 묻고, 그 뒤로는 촌장에게서 바꾼다.
 */
import { persist, run } from '../../state/game';
import { HARD_FROM } from '../../systems/winter';
import { ui } from '../ui';

/** 고를 수 있나 (레벨이 모자라면 보통만) */
export const canPickWinter = () => run.save.flags.dragonDefeated && (run.save.level >= HARD_FROM || run.save.winter.hard);

/** done: 겨울이 바뀌었을 때만 부른다 */
export function askWinter(done: () => void) {
  const w = run.save.winter;
  const pick = (hard: boolean) => {
    const turned = w.hard !== hard;
    w.hard = hard;
    w.asked = true;
    persist();
    if (turned) done();
  };
  ui.dialog({
    title: '북쪽의 겨울',
    text:
      `지금은 「${w.hard ? '혹한' : '보통'}」. 화톳불과 상자의 기록은 그대로 이어지고, 언제든 촌장에게서 바꿀 수 있다.\n\n` +
      '■ 보통: 고개 Lv 48~62, 호수 Lv 64~76\n' +
      '■ 혹한: 고개 Lv 60~68, 호수 Lv 70~78. 서리 결정이 더 자주 떨어진다',
    choices: [
      { label: '보통', primary: !w.hard, action: () => pick(false) },
      { label: '혹한', primary: w.hard, action: () => pick(true) },
    ],
  });
}
