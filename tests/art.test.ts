// @ts-expect-error 게임 코드에는 Node 형 정보를 넣지 않는다 (테스트에서만 쓴다)
import { execSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('비공개 그림', () => {
  it('재배포가 금지된 그림이 이 저장소에 커밋되지 않는다 (docs/ART.md)', () => {
    expect(execSync('git ls-files src/art .art', { encoding: 'utf8' }).trim()).toBe('');
  });
});
