/**
 * 룬 그림: 바탕색 = 종류, 테두리색 = 등급 (장비와 같은 색), 가운데는 종류마다 다른 문양.
 */
import { RUNE_GRADES, RUNE_THEMES, RUNES, runeTheme, type RuneType } from '../data/techs';
import { MAPS } from '../data/maps';
import type { RegionId } from '../data/items';
import { parseRune, runeName } from '../systems/techs';
import { esc } from './panel';

/** 24×24 칸에 선으로 그린 문양 */
const GLYPH: Record<RuneType, string> = {
  might: 'M12 3v14M8 8l4-5 4 5M7 17h10M12 17v4',
  focus: 'M12 7a5 5 0 1 0 .1 0M12 2v5M12 17v5M2 12h5M17 12h5',
  haste: 'M4 6l6 6-6 6M12 6l6 6-6 6',
  mana: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11M9 14l3 3 3-3',
  sniper: 'M4 20L19 5M12 4h8v8M5 14l5 5',
  multi: 'M12 21V11M12 11V3M12 13L5 5M12 13l7-8',
  bounce: 'M3 6l6 12 6-12 6 12',
  pierce: 'M2 12h19M16 7l5 5-5 5M8 6v12M12 6v12',
  after: 'M12 12h.1M8 8a5.6 5.6 0 0 0 0 8M16 8a5.6 5.6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14',
  ember: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-7 2 1 3 2 3 5',
  frost: 'M12 3v18M4 7.5l16 9M20 7.5l-16 9M9 4l3 3 3-3M9 20l3-3 3 3',
  shock: 'M14 2L6 13h6l-2 9 8-12h-6z',
  venom: 'M12 3v7M12 10c-5 0-7 3-7 6M12 10c5 0 7 3 7 6M5 16v4M19 16v4M12 14v7',
  bleed: 'M6 4l5 16M11 4l4 13M16 4l3 9',
  wide: 'M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5',
  thrift: 'M6 4h12M6 20h12M7 4c0 5 10 11 10 16M17 4c0 5-10 11-10 16',
  light: 'M4 19c4-1 12-4 16-14M7 14h5M9 10h6M12 6h6',
  surge: 'M3 17l6-6 4 4 8-9M15 6h6v6',
  charge: 'M12 2v4M12 18v4M2 12h4M18 12h4M12 8l4 4-4 4-4-4z',
  orbit: 'M12 10.5a1.5 1.5 0 1 0 .1 0M12 4a8 8 0 1 0 .1 0M12 3v2M5 17l2-1M19 17l-2-1',
  field: 'M3 15c0-3 4-5 9-5s9 2 9 5-4 5-9 5-9-2-9-5M8 6V3M12 7V2M16 6V3',
  ward: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z',
  flow: 'M19 8a8 8 0 0 0-14 2M5 16a8 8 0 0 0 14-2M19 3v5h-5M5 21v-5h5',
  siphon: 'M12 12a2 2 0 0 1 2 2 4 4 0 0 1-7-2 6 6 0 0 1 11-2 8 8 0 0 1-3 9',
};

export function runeGem(key: string): string {
  const r = parseRune(key)!;
  return `<span class="rune" role="img" aria-label="${esc(runeName(key))}" style="--g:${RUNES[r.type].color};--r:${RUNE_GRADES[r.grade].color}"><svg viewBox="0 0 24 24"><path d="${GLYPH[r.type]}"/></svg></span>`;
}

export const shortRune = (t: RuneType) => RUNES[t].name.replace(/의 룬$/, '');

/** 지도에 붙이는 「잘 나오는 룬」 줄 (주제가 없는 곳은 빈칸) */
export function themeHtml(mapId: string): string {
  const list = runeTheme(mapId);
  return list ? `<div class="maprunes"><b>잘 나오는 룬</b><div>${list.map((t) => `<span>${runeGem(`${t}1`)}<small>${esc(shortRune(t))}</small></span>`).join('')}</div></div>` : '';
}

/** 이 룬이 잘 나오는 지역 이름 */
export const homesOf = (t: RuneType): string[] => (Object.keys(RUNE_THEMES) as RegionId[]).filter((id) => RUNE_THEMES[id].includes(t)).map((id) => MAPS[id].name);

