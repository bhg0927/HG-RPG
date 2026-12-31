/**
 * 화면 알림 줄: 한 번에 하나씩 차례로.
 */
import { toasts } from './panel';

/** 알림 줄 (한 번에 하나) */
const TOAST_QUEUE_MAX = 5;
const toastQueue: { text: string; kind: string; color?: string }[] = [];
let toastNow: string | null = null;
let timer = 0;

function pumpToast() {
  if (toastNow !== null || !toastQueue.length) return;
  const t = toastQueue.shift()!;
  toastNow = t.text;
  const el = document.createElement('div');
  el.className = `ui-toast ${t.kind}`;
  el.textContent = t.text;
  if (t.color) el.style.borderColor = t.color;
  if (t.color && t.kind === 'item') el.style.color = t.color;
  toasts.appendChild(el);
  // 글이 길수록 오래, 뒤에 기다리는 알림이 있으면 짧게
  let ms = Math.min(4800, Math.max(2000, 1400 + t.text.length * 55));
  if (toastQueue.length) ms = Math.min(ms, t.kind === 'danger' ? 3200 : 1700);
  timer = window.setTimeout(() => {
    el.classList.add('out');
    toastNow = null;
    pumpToast();
  }, ms);
  setTimeout(() => el.remove(), ms + 450);
}

/** 기다리는 것도, 떠 있는 것도 지운다 */
export function clearToasts() {
  toastQueue.length = 0;
  clearTimeout(timer);
  toastNow = null;
  toasts?.replaceChildren();
}

export function pushToast(text: string, kind: string, color?: string) {
  if (toastNow === text || toastQueue.some((t) => t.text === text)) return;
  const t = { text, kind, color };
  if (kind === 'danger') toastQueue.unshift(t);
  else toastQueue.push(t);
  // 너무 밀리면 오래된 가벼운 알림부터 버린다
  while (toastQueue.length > TOAST_QUEUE_MAX) {
    const k = toastQueue.findIndex((q) => q.kind !== 'danger');
    toastQueue.splice(k < 0 ? 0 : k, 1);
  }
  pumpToast();
}
