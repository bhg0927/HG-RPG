/**
 * 효과음: 파일 없이 Web Audio 로 그때그때 합성한다.
 * - 아이폰(사파리·크롬 모두 WebKit)은 화면을 한 번 터치해야 소리가 켜진다 → 첫 터치에 깨운다.
 * - 같은 소리가 한꺼번에 몰리면 시끄럽고 느려지므로 소리마다 최소 간격과 전체 동시 발음 수를 제한한다.
 */

export type SfxName =
  | 'swing'
  | 'heavy'
  | 'hit'
  | 'crit'
  | 'kill'
  | 'hurt'
  | 'dodge'
  | 'spin'
  | 'slam'
  | 'frost'
  | 'bolt'
  | 'ultCharge'
  | 'ultEnd'
  | 'blast'
  | 'potion'
  | 'coin'
  | 'item'
  | 'rare'
  | 'legend'
  | 'levelup'
  | 'combo'
  | 'codex'
  | 'chest'
  | 'roar'
  | 'phase'
  | 'bossDown'
  | 'death'
  | 'click'
  | 'success'
  | 'fail'
  | 'recall'
  | 'travel'
  | 'goldslime'
  | 'explode'
  | 'vent'
  | 'thunder'
  // 주공격 기술
  | 'gust'
  | 'thrust'
  | 'cast'
  | 'zap'
  | 'bite'
  | 'catch'
  | 'flame';

/** 0 = 끔, 1 = 작게, 2 = 보통, 3 = 크게 */
export const SFX_LEVELS = [0, 0.3, 0.55, 0.85];

export const audio = {
  level: 2,
  /** 아이폰 무음 모드에서도 소리 내기 (지원하는 기기만) */
  ignoreSilent: false,
  /** 배경음악을 켜 두었나 (효과음을 꺼도 소리 장치는 필요하다) */
  music: true,
};

const wakers: (() => void)[] = [];
/** 첫 터치 · 키 입력마다, 사용자 동작 안에서 부를 일 */
export const onAudioWake = (fn: () => void) => wakers.push(fn);
/** 효과음 크기를 따르는 출구. 아직 소리가 켜지지 않았으면 null */
export const sfxBus = () => (ctx?.state === 'running' ? master : null);
/** 배경음악과 함께 쓰는 소리 장치 */
export const audioContext = () => create();

type Ctx = AudioContext;
let ctx: Ctx | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let voices = 0;
const MAX_VOICES = 18;
const lastAt = new Map<SfxName, number>();
const MIN_GAP: Partial<Record<SfxName, number>> = { hit: 45, crit: 60, swing: 60, coin: 60, kill: 50, hurt: 120, bolt: 70, vent: 250, explode: 90, zap: 60, flame: 120, catch: 80 };

function create(): Ctx | null {
  if (ctx) return ctx;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
  } catch {
    return null;
  }
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  master = ctx.createGain();
  master.gain.value = SFX_LEVELS[audio.level] ?? 0.55;
  master.connect(comp).connect(ctx.destination);
  const len = Math.floor(ctx.sampleRate * 0.6);
  noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return ctx;
}

function applySession() {
  const nav = navigator as unknown as { audioSession?: { type: string } };
  if (!nav.audioSession) return;
  // ambient: 무음 스위치를 따르고, 듣던 다른 앱의 음악을 끊지 않는다
  try {
    nav.audioSession.type = audio.ignoreSilent ? 'playback' : 'ambient';
  } catch {
    /* 지원하지 않으면 그냥 둔다 */
  }
}

/** 소리를 깨운다. 아이폰은 사용자 동작(터치 · 키) 안에서 불러야 한다 */
export function wakeAudio() {
  if (audio.level === 0 && !audio.music) return;
  const c = create();
  if (!c) return;
  applySession();
  if (c.state !== 'running') void c.resume().catch(() => {});
  for (const fn of wakers) fn();
}

export function initAudio() {
  for (const ev of ['pointerdown', 'touchend', 'keydown']) window.addEventListener(ev, wakeAudio, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.visibilityState === 'hidden') void ctx.suspend().catch(() => {});
    else if (audio.level > 0 || audio.music) void ctx.resume().catch(() => {});
  });
}

export function setSfxLevel(level: number) {
  audio.level = Math.max(0, Math.min(SFX_LEVELS.length - 1, Math.round(level)));
  if (master && ctx) master.gain.setTargetAtTime(SFX_LEVELS[audio.level], ctx.currentTime, 0.02);
}

export function setIgnoreSilent(on: boolean) {
  audio.ignoreSilent = on;
  if (ctx) applySession();
}

// ---- 소리 재료 ----

interface ToneOpt {
  f: number;
  to?: number;
  dur: number;
  type?: OscillatorType;
  vol?: number;
  at?: number;
  attack?: number;
}

function tone(o: ToneOpt) {
  const c = ctx!;
  const t0 = c.currentTime + (o.at ?? 0);
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = o.type ?? 'square';
  osc.frequency.setValueAtTime(o.f, t0);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t0 + o.dur);
  const v = o.vol ?? 0.2;
  const a = o.attack ?? 0.005;
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(v, t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
  osc.connect(g).connect(master!);
  voices++;
  osc.onended = () => voices--;
  osc.start(t0);
  osc.stop(t0 + o.dur + 0.02);
}

interface NoiseOpt {
  dur: number;
  f: number;
  to?: number;
  q?: number;
  vol?: number;
  at?: number;
  type?: BiquadFilterType;
}

function noise(o: NoiseOpt) {
  const c = ctx!;
  const t0 = c.currentTime + (o.at ?? 0);
  const src = c.createBufferSource();
  src.buffer = noiseBuf;
  const flt = c.createBiquadFilter();
  flt.type = o.type ?? 'bandpass';
  flt.Q.value = o.q ?? 1;
  flt.frequency.setValueAtTime(o.f, t0);
  if (o.to) flt.frequency.exponentialRampToValueAtTime(Math.max(30, o.to), t0 + o.dur);
  const g = c.createGain();
  const v = o.vol ?? 0.3;
  g.gain.setValueAtTime(v, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
  src.connect(flt).connect(g).connect(master!);
  voices++;
  src.onended = () => voices--;
  src.start(t0);
  src.stop(t0 + o.dur + 0.02);
}

const notes = (fs: number[], gap: number, o: Omit<ToneOpt, 'f' | 'at'>) => fs.forEach((f, i) => tone({ ...o, f, at: i * gap }));

const SOUNDS: Record<SfxName, () => void> = {
  swing: () => noise({ dur: 0.12, f: 900, to: 2600, q: 1.2, vol: 0.16 }),
  heavy: () => {
    noise({ dur: 0.2, f: 500, to: 1800, q: 1, vol: 0.22 });
    tone({ f: 140, to: 80, dur: 0.18, type: 'triangle', vol: 0.15 });
  },
  hit: () => {
    noise({ dur: 0.07, f: 1600, q: 0.8, vol: 0.28 });
    tone({ f: 190, to: 70, dur: 0.1, type: 'square', vol: 0.13 });
  },
  crit: () => {
    tone({ f: 120, to: 45, dur: 0.18, type: 'sine', vol: 0.3 });
    noise({ dur: 0.1, f: 2400, q: 0.9, vol: 0.32 });
    tone({ f: 260, to: 110, dur: 0.12, type: 'square', vol: 0.16 });
    tone({ f: 1760, to: 1320, dur: 0.12, type: 'triangle', vol: 0.12, at: 0.01 });
  },
  kill: () => {
    tone({ f: 520, to: 180, dur: 0.16, type: 'square', vol: 0.12 });
    noise({ dur: 0.12, f: 700, to: 300, q: 1, vol: 0.14 });
  },
  hurt: () => {
    tone({ f: 160, to: 70, dur: 0.22, type: 'sawtooth', vol: 0.18 });
    noise({ dur: 0.12, f: 400, q: 0.7, vol: 0.2 });
  },
  dodge: () => noise({ dur: 0.18, f: 1800, to: 500, q: 0.9, vol: 0.14 }),
  spin: () => {
    noise({ dur: 0.35, f: 600, to: 3000, q: 1.5, vol: 0.2 });
    tone({ f: 300, to: 600, dur: 0.3, type: 'triangle', vol: 0.08 });
  },
  slam: () => {
    tone({ f: 110, to: 40, dur: 0.4, type: 'sine', vol: 0.4 });
    noise({ dur: 0.3, f: 300, to: 80, q: 0.7, vol: 0.3, type: 'lowpass' });
  },
  ultCharge: () => {
    tone({ f: 80, to: 520, dur: 0.5, type: 'sawtooth', vol: 0.12, attack: 0.2 });
    noise({ dur: 0.5, f: 300, to: 4000, q: 1.5, vol: 0.16 });
    notes([523, 784, 1046], 0.12, { dur: 0.3, type: 'triangle', vol: 0.1 });
  },
  ultEnd: () => {
    tone({ f: 120, to: 28, dur: 0.9, type: 'sine', vol: 0.5 });
    noise({ dur: 0.9, f: 900, to: 50, q: 0.5, vol: 0.42, type: 'lowpass' });
    noise({ dur: 0.25, f: 3000, to: 600, q: 0.8, vol: 0.2 });
  },
  frost: () => notes([1320, 1760, 2093, 2637], 0.04, { dur: 0.25, type: 'triangle', vol: 0.08 }),
  bolt: () => tone({ f: 900, to: 1600, dur: 0.12, type: 'triangle', vol: 0.1 }),
  blast: () => {
    noise({ dur: 0.22, f: 1200, to: 300, q: 0.8, vol: 0.22 });
    tone({ f: 600, to: 200, dur: 0.18, type: 'triangle', vol: 0.1 });
  },
  potion: () => notes([392, 523, 659, 784], 0.06, { dur: 0.12, type: 'sine', vol: 0.14 }),
  coin: () => {
    tone({ f: 1318, dur: 0.07, type: 'square', vol: 0.07 });
    tone({ f: 1975, dur: 0.14, type: 'square', vol: 0.07, at: 0.06 });
  },
  item: () => notes([660, 880], 0.07, { dur: 0.14, type: 'triangle', vol: 0.12 }),
  rare: () => notes([660, 830, 990, 1320], 0.07, { dur: 0.22, type: 'triangle', vol: 0.12 }),
  legend: () => {
    notes([523, 659, 784, 1046, 1318, 1568], 0.08, { dur: 0.45, type: 'triangle', vol: 0.13 });
    notes([2093, 2637, 3136], 0.12, { dur: 0.6, type: 'sine', vol: 0.05 });
    tone({ f: 130, dur: 0.9, type: 'sine', vol: 0.18, attack: 0.05 });
  },
  levelup: () => {
    notes([523, 659, 784, 1046], 0.09, { dur: 0.25, type: 'square', vol: 0.08 });
    tone({ f: 1046, dur: 0.5, type: 'triangle', vol: 0.12, at: 0.36 });
    tone({ f: 1318, dur: 0.5, type: 'triangle', vol: 0.1, at: 0.36 });
  },
  combo: () => notes([784, 1046, 1318], 0.05, { dur: 0.15, type: 'square', vol: 0.07 }),
  codex: () => notes([880, 1175, 1480], 0.08, { dur: 0.2, type: 'sine', vol: 0.12 }),
  chest: () => {
    tone({ f: 200, to: 320, dur: 0.12, type: 'square', vol: 0.08 });
    notes([784, 988, 1175], 0.06, { dur: 0.16, type: 'triangle', vol: 0.1 });
  },
  roar: () => {
    tone({ f: 90, to: 55, dur: 0.9, type: 'sawtooth', vol: 0.22, attack: 0.08 });
    noise({ dur: 0.8, f: 500, to: 150, q: 0.6, vol: 0.18, type: 'lowpass' });
  },
  phase: () => {
    tone({ f: 70, to: 45, dur: 1.1, type: 'sawtooth', vol: 0.22, attack: 0.1 });
    notes([220, 207, 196], 0.18, { dur: 0.35, type: 'square', vol: 0.08 });
  },
  bossDown: () => {
    noise({ dur: 0.8, f: 400, to: 60, q: 0.5, vol: 0.3, type: 'lowpass' });
    notes([392, 523, 659, 784, 1046], 0.12, { dur: 0.5, type: 'square', vol: 0.08 });
    tone({ f: 1046, dur: 1.2, type: 'triangle', vol: 0.12, at: 0.6 });
    tone({ f: 784, dur: 1.2, type: 'triangle', vol: 0.1, at: 0.6 });
  },
  death: () => notes([392, 330, 262, 196], 0.18, { dur: 0.35, type: 'triangle', vol: 0.14 }),
  click: () => tone({ f: 1200, dur: 0.03, type: 'square', vol: 0.04 }),
  success: () => notes([660, 990, 1320], 0.07, { dur: 0.2, type: 'square', vol: 0.08 }),
  fail: () => {
    tone({ f: 220, to: 110, dur: 0.3, type: 'sawtooth', vol: 0.12 });
    noise({ dur: 0.15, f: 2500, q: 2, vol: 0.12, at: 0.05 });
  },
  recall: () => {
    tone({ f: 300, to: 1200, dur: 1.4, type: 'sine', vol: 0.08, attack: 0.3 });
    notes([660, 880, 1100], 0.35, { dur: 0.4, type: 'triangle', vol: 0.05 });
  },
  travel: () => noise({ dur: 0.4, f: 400, to: 2400, q: 2, vol: 0.12 }),
  goldslime: () => notes([1568, 1976, 2349, 1976, 2349, 2637], 0.06, { dur: 0.1, type: 'square', vol: 0.05 }),
  explode: () => {
    noise({ dur: 0.45, f: 600, to: 60, q: 0.5, vol: 0.35, type: 'lowpass' });
    tone({ f: 90, to: 35, dur: 0.35, type: 'sine', vol: 0.3 });
  },
  thunder: () => {
    // 갈라지는 소리가 짧게, 낮은 울림이 길게 (소음 재료가 0.6초라 겹쳐 잇는다)
    noise({ dur: 0.3, f: 1400, to: 300, q: 0.4, vol: 0.12 });
    for (let i = 0; i < 6; i++) noise({ dur: 0.58, f: 220 - i * 20, to: 70, q: 0.4, vol: 0.34 * 0.78 ** i, type: 'lowpass', at: 0.08 + i * 0.3 });
    tone({ f: 58, to: 32, dur: 1.8, type: 'sine', vol: 0.16, at: 0.1 });
  },
  vent: () => noise({ dur: 0.5, f: 300, to: 1200, q: 0.8, vol: 0.12 }),
  gust: () => {
    noise({ dur: 0.1, f: 1400, to: 3400, q: 1.4, vol: 0.14 });
    noise({ dur: 0.3, f: 2600, to: 700, q: 1.8, vol: 0.13, at: 0.05 });
  },
  thrust: () => {
    noise({ dur: 0.09, f: 1200, to: 4200, q: 1.8, vol: 0.2 });
    tone({ f: 1500, to: 2400, dur: 0.08, type: 'triangle', vol: 0.05 });
  },
  cast: () => {
    noise({ dur: 0.24, f: 300, to: 1500, q: 0.8, vol: 0.2 });
    tone({ f: 180, to: 420, dur: 0.18, type: 'triangle', vol: 0.1 });
  },
  zap: () => {
    noise({ dur: 0.1, f: 4200, to: 1800, q: 0.7, vol: 0.16 });
    tone({ f: 1700, to: 240, dur: 0.12, type: 'sawtooth', vol: 0.06 });
  },
  bite: () => {
    noise({ dur: 0.05, f: 2600, q: 1.2, vol: 0.22, at: 0.03 });
    tone({ f: 240, to: 90, dur: 0.1, type: 'sawtooth', vol: 0.1 });
  },
  catch: () => {
    tone({ f: 420, to: 260, dur: 0.06, type: 'square', vol: 0.05 });
    noise({ dur: 0.05, f: 1800, q: 1, vol: 0.1 });
  },
  flame: () => noise({ dur: 0.34, f: 420, to: 1100, q: 0.5, vol: 0.18 }),
};

export function sfx(name: SfxName) {
  if (audio.level === 0 || !ctx || !master || ctx.state !== 'running') return;
  if (voices > MAX_VOICES) return;
  const now = performance.now();
  const gap = MIN_GAP[name] ?? 30;
  if (now - (lastAt.get(name) ?? -1e9) < gap) return;
  lastAt.set(name, now);
  try {
    SOUNDS[name]();
  } catch {
    /* 소리 실패는 게임에 영향 없게 */
  }
}
