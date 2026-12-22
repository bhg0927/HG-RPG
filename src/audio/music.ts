/**
 * 배경음악: 흘려 듣기(스트리밍)로 재생하고, 곡이 바뀌거나 끝날 때 두 재생기를 겹쳐 부드럽게 넘긴다.
 * - 통째로 풀어 두면 2분 곡 하나가 40MB 를 쓰므로 <audio> 로 조금씩 받아 재생한다.
 * - 아이폰은 <audio> 의 음량을 바꿀 수 없어 Web Audio 의 음량 조절기를 거친다.
 * - 아이폰은 재생기마다 사용자 동작 안에서 한 번 재생해야 풀린다 → 첫 터치에 둘 다 깨운다.
 */
import { TRACKS, type TrackId } from '../data/music';
import { audio, audioContext, onAudioWake } from './sfx';

/** 0 = 끔, 1 = 작게, 2 = 보통, 3 = 크게 */
export const MUSIC_LEVELS = [0, 0.22, 0.42, 0.7];
export const music = { level: 1 };

/** 곡이 바뀔 때 / 되풀이할 때 겹치는 시간 (초) */
const FADE = 1.5;
const LOOP_FADE = 3;
/** 아주 짧은 무음 (재생기를 풀어 두는 데만 쓴다): 8kHz 8비트 0.05초 */
const SILENCE = `data:audio/wav;base64,${btoa('RIFF\xb4\x01\0\0WAVEfmt \x10\0\0\0\x01\0\x01\0\x40\x1f\0\0\x40\x1f\0\0\x01\0\x08\0data\x90\x01\0\0' + '\x80'.repeat(400))}`;

interface Deck {
  el: HTMLAudioElement;
  gain: GainNode;
  track: TrackId | null;
  /** 다 사라진 뒤 멈출 시각 (0 = 재생 중) */
  stopAt: number;
}

let decks: Deck[] | null = null;
let live = 0;
let want: TrackId | null = null;
let master: GainNode | null = null;
/** 싸움이 달아올랐나 (보스 체력 절반 아래): 조금 빠르고 크게 */
let hot = false;
const HOT = { rate: 1.08, vol: 1.25 };
const volOf = (id: TrackId) => (TRACKS[id].vol ?? 1) * (hot ? HOT.vol : 1);
/** 파일을 못 받은 곡은 잠시 뒤에만 다시 해 본다 */
const failedAt = new Map<TrackId, number>();

function setup(): Deck[] | null {
  if (decks) return decks;
  const c = audioContext();
  if (!c) return null;
  master = c.createGain();
  master.gain.value = MUSIC_LEVELS[music.level];
  master.connect(c.destination);
  decks = [0, 1].map(() => {
    const el = new Audio(SILENCE);
    el.preload = 'auto';
    const gain = c.createGain();
    gain.gain.value = 0;
    c.createMediaElementSource(el).connect(gain).connect(master!);
    const d: Deck = { el, gain, track: null, stopAt: 0 };
    el.addEventListener('error', () => {
      if (!d.track) return;
      failedAt.set(d.track, Date.now());
      d.track = null;
    });
    void el.play().then(() => !d.track && el.pause()).catch(() => {});
    return d;
  });
  window.setInterval(tick, 400);
  return decks;
}

function fade(d: Deck, to: number, sec: number) {
  const c = audioContext()!;
  const g = d.gain.gain;
  g.cancelScheduledValues(c.currentTime);
  g.setValueAtTime(g.value, c.currentTime);
  g.linearRampToValueAtTime(to, c.currentTime + sec);
  d.stopAt = to === 0 ? Date.now() + sec * 1000 + 100 : 0;
}

/** 쉬고 있는 재생기에서 곡을 시작하고, 지금 곡은 서서히 줄인다 */
function start(id: TrackId, sec: number) {
  const list = decks!;
  const old = list[live];
  if (old.track) fade(old, 0, sec);
  live = 1 - live;
  const d = list[live];
  if (d.track === id && old.track !== id && !d.el.ended) {
    // 방금 줄이던 곡으로 되돌아왔다: 처음부터 다시 틀지 않고 도로 키운다
    d.el.playbackRate = hot ? HOT.rate : 1;
    fade(d, volOf(id), sec);
    void d.el.play().catch(() => {});
    return;
  }
  d.track = id;
  d.el.src = `assets/music/${TRACKS[id].file}.mp3`;
  d.gain.gain.cancelScheduledValues(0);
  d.gain.gain.value = 0;
  d.el.playbackRate = hot ? HOT.rate : 1; // src 를 바꾸면 1로 돌아가므로 매번
  fade(d, volOf(id), sec);
  void d.el.play().catch(() => {});
}

function silence() {
  for (const d of decks ?? []) {
    d.el.pause();
    d.track = null;
    d.stopAt = 0;
  }
}

function tick() {
  if (!decks) return;
  for (const d of decks) {
    if (d.stopAt && Date.now() >= d.stopAt) {
      d.el.pause();
      d.track = null;
      d.stopAt = 0;
    }
  }
  if (music.level === 0 || document.visibilityState === 'hidden') return;
  const d = decks[live];
  if (want !== d.track) {
    if (want && Date.now() - (failedAt.get(want) ?? 0) > 30000) start(want, FADE);
    else if (!want && d.track && !d.stopAt) fade(d, 0, FADE);
    return;
  }
  if (!d.track) return;
  const left = d.el.duration - d.el.currentTime;
  if (d.el.ended || (Number.isFinite(left) && left <= LOOP_FADE)) start(d.track, d.el.ended ? 0.3 : LOOP_FADE);
  else if (d.el.paused) void d.el.play().catch(() => {});
}

/** 지금 나와야 할 곡을 정한다. 같은 곡이면 아무 일도 없다 (매 프레임 불러도 된다) */
export function playMusic(id: TrackId | null) {
  if (want === id) return;
  want = id;
  if (decks) tick();
}

/** 보스 체력이 절반 아래로 내려가면 음악이 거세진다 */
export function setMusicHeat(on: boolean) {
  if (hot === on) return;
  hot = on;
  const d = decks?.[live];
  if (!d?.track || d.stopAt || !on) return; // 식을 때는 곧 다른 곡으로 넘어가므로 그대로 둔다
  d.el.playbackRate = HOT.rate;
  fade(d, volOf(d.track), 0.8);
}

export function setMusicLevel(level: number) {
  music.level = Math.max(0, Math.min(MUSIC_LEVELS.length - 1, Math.round(level)));
  audio.music = music.level > 0;
  if (music.level === 0) silence();
  const c = decks && audioContext();
  if (c && master) master.gain.setTargetAtTime(MUSIC_LEVELS[music.level], c.currentTime, 0.05);
  if (decks) tick();
}

/** 게임을 켤 때 한 번: 첫 터치와 화면 전환에 맞춰 켜고 끈다 */
export function initMusic() {
  onAudioWake(() => {
    // 앱을 내렸다 올린 뒤 막혔던 재생도 다음 터치에서 이어진다
    if (music.level > 0 && setup()) tick();
  });
  document.addEventListener('visibilitychange', () => {
    if (!decks) return;
    if (document.visibilityState === 'hidden') for (const d of decks) d.el.pause();
    else tick();
  });
}

/** 점검용: 지금 상태 */
export const musicState = () => ({ want, track: decks?.[live].track ?? null, playing: !!decks && !decks[live].el.paused, time: decks?.[live].el.currentTime ?? 0, rate: decks?.[live].el.playbackRate ?? 1, active: decks?.filter((d) => !d.el.paused).length ?? 0, seek: (left: number) => { const el = decks![live].el; el.currentTime = el.duration - left; } });
