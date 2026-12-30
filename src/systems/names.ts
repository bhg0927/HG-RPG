/**
 * 겨울의 이름 조각을 찾는 규칙 (순수 함수)
 */
import { MAPS } from '../data/maps';
import { type NamePiece, NAMES, type WinterMove } from '../data/names';

/** 살펴본 자리에서 가장 가까운 돌 */
export function nameAt(map: string, x: number, y: number): NamePiece | null {
  const d = (n: NamePiece) => Math.hypot(n.x + 0.5 - x, n.y + 0.5 - y);
  return NAMES.filter((n) => n.map === map && d(n) < 4).sort((a, b) => d(a) - d(b))[0] ?? null;
}

/** 지금까지 모은 이름: 못 찾은 글자는 빈칸으로 */
export const nameSoFar = (found: readonly WinterMove[]): string => {
  const c = NAMES.map((n) => (found.includes(n.id) ? n.letter : '□'));
  return `${c[0]}${c[1]} ${c[2]}${c[3]}`;
};

/** 수첩에 적는 줄: 가 본 곳에 남은 돌 */
export const nameNotes = (s: { visited: string[]; winter: { names: WinterMove[] } }): string[] =>
  NAMES.filter((n) => s.visited.includes(n.map) && !s.winter.names.includes(n.id)).map((n) => `${MAPS[n.map].name} 「${MAPS[n.map].open!.places.find((p) => p.id === n.place)!.name}」 곁에 글자가 새겨진 선돌이 있다고 한다.`);
