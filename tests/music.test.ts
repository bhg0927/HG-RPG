// @ts-expect-error 게임 코드에는 Node 형 정보를 넣지 않는다 (테스트에서만 파일을 읽는다)
import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAPS } from '../src/data/maps';
import { MAP_TRACK, TRACKS, trackFor } from '../src/data/music';
import { exportCode, importCode, newSave } from '../src/state/save';

describe('배경음악', () => {
  it('모든 곡의 파일과 출처가 있고, 한 곡이 2.5MB 를 넘지 않는다', () => {
    const credits = readFileSync('public/assets/music/CREDITS.md', 'utf8');
    for (const t of Object.values(TRACKS)) {
      const f = `public/assets/music/${t.file}.mp3`;
      expect(existsSync(f), f).toBe(true);
      expect(statSync(f).size).toBeLessThan(2.5e6);
      expect(credits).toContain(`| ${t.file} |`);
    }
  });
  it('모든 지도에 곡이 있고, 쓰지 않는 곡은 없다', () => {
    for (const m of [...Object.keys(MAPS), 'deep']) expect(TRACKS[MAP_TRACK[m as keyof typeof MAP_TRACK]], m).toBeTruthy();
    const used = new Set([...Object.values(MAP_TRACK), ...(['chief', 'bigwolf', 'golem', 'hydra', 'dragon'] as const).map((b) => trackFor('deep', b))]);
    expect([...used].sort()).toEqual(Object.keys(TRACKS).sort());
  });
  it('보스와 싸울 때만 보스 곡이 나온다', () => {
    expect(trackFor('peak', null)).toBe('depths');
    expect(trackFor('peak', 'dragon')).toBe('dragon');
    expect(trackFor('dungeon', 'chief')).toBe('boss');
  });
  it('음량 설정이 저장되고, 예전 저장은 「작게」로 시작한다', () => {
    const s = newSave();
    s.settings.bgm = 3;
    expect(importCode(exportCode(s))!.settings.bgm).toBe(3);
    const old = newSave();
    delete (old.settings as Partial<typeof old.settings>).bgm;
    expect(importCode(exportCode(old))!.settings.bgm).toBe(1);
  });
});
