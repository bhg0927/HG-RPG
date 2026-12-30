/**
 * 배경음악 목록과 어디서 무엇이 나오는지. 파일은 public/assets/music (출처: 같은 폴더의 CREDITS.md)
 */
import { isGiant } from './giants';
import type { EnemyKind } from '../entities/Enemy';
import type { MapId } from './maps';

export type TrackId = 'town' | 'field' | 'forest' | 'mine' | 'swamp' | 'volcano' | 'depths' | 'boss' | 'boss2' | 'dragon';

export const TRACKS: Record<TrackId, { file: string; title: string; by: string; vol?: number }> = {
  town: { file: 'town', title: 'The Old Tower Inn', by: 'RandomMind' },
  field: { file: 'field', title: 'Exploration', by: 'RandomMind' },
  forest: { file: 'forest', title: 'Dark Forest Theme', by: 'cynicmusic' },
  mine: { file: 'mine', title: 'Crystal Cave', by: 'cynicmusic' },
  swamp: { file: 'swamp', title: 'Mysterious Ambience', by: 'cynicmusic' },
  volcano: { file: 'volcano', title: 'A Forgotten World', by: 'Umplix' },
  depths: { file: 'depths', title: 'Dark Cavern Ambient', by: 'Paul Wortmann' },
  boss: { file: 'boss', title: 'Battle Theme A', by: 'cynicmusic' },
  boss2: { file: 'boss2', title: 'Epic Boss Battle', by: 'SubspaceAudio (Juhani Junkala)' },
  dragon: { file: 'dragon', title: 'Determined Pursuit', by: 'Emma_MA' },
};

/** 지도의 곡. 보스 방은 싸우기 전까지 음산한 소리만 깔린다 */
export const MAP_TRACK: Record<MapId, TrackId> = {
  town: 'town',
  field: 'field',
  forest: 'forest',
  mine: 'mine',
  swamp: 'swamp',
  volcano: 'volcano',
  dungeon: 'depths',
  den: 'depths',
  quarry: 'depths',
  lair: 'depths',
  peak: 'depths',
  deep: 'depths',
  pass: 'forest',
  antler: 'depths',
  lake: 'swamp',
  watch: 'depths',
  throne: 'depths',
};

/** 지금 나와야 할 곡. boss = 싸우고 있는 보스 (없으면 null) */
export function trackFor(map: MapId, boss: EnemyKind | null): TrackId {
  if (!boss) return MAP_TRACK[map];
  if (boss === 'dragon' || boss === 'nameless') return 'dragon';
  return boss === 'golem' || boss === 'hydra' || boss === 'stag' || boss === 'vice' || isGiant(boss) ? 'boss2' : 'boss';
}
