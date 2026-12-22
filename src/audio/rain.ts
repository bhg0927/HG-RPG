/**
 * 빗소리: 21초짜리 녹음을 끊김 없이 되풀이한다. 크기는 「효과음」 설정을 따른다.
 * 처음 비가 올 때만 받는다.
 */
import { audio, audioContext, sfxBus } from './sfx';

/** 파일 앞뒤 1초는 이어지는 소리의 덤이다 (mp3 앞뒤 빈틈이 들리지 않게) */
const FROM = 1;
const LEN = 21;

let buf: AudioBuffer | null = null;
let loading = false;
let retryAt = 0;
let src: AudioBufferSourceNode | null = null;
let gain: GainNode | null = null;
let shown = 0;

async function load(c: AudioContext) {
  loading = true;
  try {
    const res = await fetch('assets/music/rain.mp3');
    if (!res.ok) throw new Error(String(res.status));
    buf = await c.decodeAudioData(await res.arrayBuffer());
  } catch {
    retryAt = Date.now() + 30000;
  }
  loading = false;
}

/** 빗소리 크기 0~1. 매 프레임 불러도 된다 */
export function setRain(v: number) {
  if (v === 0 && !src) return;
  const bus = sfxBus();
  if (audio.level === 0 || !bus) {
    stop();
    return;
  }
  const c = audioContext()!;
  if (!buf) {
    if (!loading && Date.now() >= retryAt) void load(c);
    return;
  }
  if (!src) {
    gain = c.createGain();
    gain.gain.value = 0;
    src = c.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.loopStart = FROM;
    src.loopEnd = FROM + LEN;
    src.connect(gain).connect(bus);
    src.start(0, FROM + Math.random() * (LEN - 1));
    shown = 0;
  }
  if (Math.abs(v - shown) < 0.01 && v !== 0) return;
  if (v === 0 && shown === 0) {
    if (gain!.gain.value < 0.002) stop();
    return;
  }
  shown = v;
  gain!.gain.setTargetAtTime(v, c.currentTime, 0.5);
}

function stop() {
  src?.stop();
  src?.disconnect();
  gain?.disconnect();
  src = gain = null;
  shown = 0;
}

/** 점검용 */
export const rainState = () => ({ playing: !!src, volume: gain?.gain.value ?? 0, loaded: !!buf });
