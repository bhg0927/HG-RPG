import { describe, expect, it } from 'vitest';
import { BUFFS } from '../src/data/buffs';
import { MAINS } from '../src/data/mains';
import { SKILL_BY_ID, type SkillId } from '../src/data/skills';
import { ULTS } from '../src/data/ult';
import textures from '../src/scenes/textures.ts?raw';
import { perAt } from '../src/systems/skills';
import pixelIcons from '../src/ui/pixelIcons.ts?raw';

describe('스킬 화면', () => {
  it('단계만큼 곱한 효과를 보여 준다 (시간은 그대로)', () => {
    const at = (id: SkillId, n: number) => perAt(SKILL_BY_ID[id].per, n);
    expect(at('sharp', 9)).toBe('공격력 +27%');
    expect(at('spin_fast', 3)).toBe('버프 대기 -3초, 궁극기 대기 -1.5초');
    expect(at('deepcut', 2)).toBe('묵직한 한 방에 3초 출혈 (초당 공격력 16%)');
    expect(at('harvest', 3)).toBe('상태를 터뜨린 적마다 최대 체력의 2.1% 회복 (최대 3마리)');
  });
  it('기술 · 버프 · 궁극기의 그림이 모두 있다', () => {
    const code = textures + pixelIcons;
    const icons = [...Object.values(MAINS), ...Object.values(BUFFS), ...Object.values(ULTS)].map((d) => d.icon);
    // 보스 기술은 'ico-sig이름' 을 이어 붙여 만들고, 지팡이 첫 궁극기는 궁극기 그림의 마지막 갈래에서 그린다
    expect(icons.filter((k) => !k.startsWith('ico-sig') && k !== 'ico-ult-staff' && !code.includes(`'${k}'`))).toEqual([]);
  });
});
