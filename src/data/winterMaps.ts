/**
 * 화톳불이 있는 지도들을 한데 (긴 겨울). 저장에는 지도마다 살린 불의 목록이 따로 있다: 고개 winter.fires · 호수 winter.lake
 */
import { LAKE } from './lakeMap';
import { PASS } from './passMap';
import type { NormalKind } from './foes';
import type { VariantId } from './variants';
import type { WinterSave } from '../systems/winter';

export type FrozenMap = 'pass' | 'lake';
export const FROZEN = { pass: PASS, lake: LAKE } as const;
/** 불을 덮치러 오는 무리: [종류, 변종] 을 차례로 */
export const FIRE_FOES: Record<FrozenMap, [NormalKind, VariantId | undefined][]> = {
  pass: [['wolf', 'frostwolf'], ['slime', 'snowslime'], ['skeleton', 'icebone']],
  lake: [['fox', undefined], ['spirit', 'frostwisp'], ['skeleton', 'drowned']],
};
/** 마지막 불까지 살렸을 때 */
export const LAST_FIRE: Record<FrozenMap, { banner: string; title: string; toast: string }> = {
  pass: { banner: '고개의 눈보라가 모두 걷히고 북쪽 끝의 길이 열렸다', title: '긴 겨울 · 고개 끝', toast: '북쪽 끝의 얼음벽이 녹았다. 그 너머에 서리뿔 큰사슴' },
  lake: { banner: '호수의 눈보라가 모두 걷히고 망루로 가는 길이 열렸다', title: '긴 겨울 · 호수 끝', toast: '북쪽 끝의 얼음벽이 녹았다. 그 너머 망루에 얼어붙은 부단장' },
};
export const isFrozen = (map: string): map is FrozenMap => map in FROZEN;
/** 살린 화톳불의 목록 (저장의 것 그대로) */
export const litFires = (w: WinterSave, map: FrozenMap): string[] => (map === 'pass' ? w.fires : w.lake);
