/**
 * 모닥불에서 쉬기: 체력을 채우고 밤이나 아침으로 넘긴다.
 */
import { persist, run } from '../../state/game';
import { phaseAt, REST_MS, restTo } from '../../systems/daytime';
import { ui } from '../ui';

export function talkCampfire() {
  persist(); // 플레이 시간을 지금까지로 맞춘다
  const s = run.save;
  const wait = s.restAt > 0 ? s.restAt + REST_MS - s.stats.playMs : 0;
  const block = ui.hooks.restBlock();
  if (block || wait > 0) {
    ui.dialog({ title: '모닥불', text: block ?? `조금 전에 쉬었습니다. ${Math.ceil(wait / 60000)}분쯤 뒤에 다시 쉴 수 있습니다.`, choices: [{ label: '확인', action: () => {} }] });
    return;
  }
  const { to } = restTo(s.clock);
  const { left } = phaseAt(s.clock);
  ui.dialog({
    title: '모닥불',
    text: `${to === 'night' ? '밤이 될 때까지 쉬어 갈까요?\n밤에는 몬스터가 사납지만 보상이 좋습니다.' : `아침까지 쉬어 갈까요?${phaseAt(s.clock).phase === 'night' ? `\n그냥 두면 ${Math.ceil(left / 60000)}분쯤 뒤에 동이 틉니다.` : ''}`}\n\n체력이 가득 차고, 한 번 쉬면 10분 동안은 다시 쉴 수 없습니다.`,
    choices: [
      { label: to === 'night' ? '밤까지 쉬기' : '아침까지 쉬기', primary: true, action: () => ui.hooks.rest() },
      { label: '그만두기', action: () => {} },
    ],
  });
}
