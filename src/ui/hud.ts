/**
 * 전투 화면 표시(상태창 · 보스 체력 · 버튼 모양 · 큰 글씨). 누르는 판정은 HudScene 이 하고, 여기는 보이는 것만 맡는다.
 * 게임 캔버스는 화면 점보다 거칠게 그려지므로, 글자와 버튼은 HTML 로 얹어 폰에서도 또렷하게 한다.
 * 값이 바뀔 때만 고쳐서 매 프레임 불러도 가볍다.
 */
import './hud.css';
import type { Phase } from '../systems/daytime';
import { ui } from './ui';

export type BtnId = 'attack' | 'dodge' | 'buff' | 'ult' | 'potion' | 'menu' | 'recall';

interface BtnView {
  el: HTMLElement;
  ico: HTMLElement;
  num: HTMLElement;
  badge: HTMLElement;
  shown: Map<string, string | number | boolean>;
}

const BTNS: BtnId[] = ['attack', 'dodge', 'buff', 'ult', 'potion', 'menu', 'recall'];

export class HudView {
  private readonly el: HTMLElement;
  private readonly btn = {} as Record<BtnId, BtnView>;
  private readonly seen = new Map<string, string>();
  private readonly q: (sel: string) => HTMLElement;
  private bossTrail = 1;
  private hpTrail = 1;

  constructor() {
    const root = ui.root();
    root.querySelector('.hud')?.remove();
    this.el = document.createElement('div');
    this.el.className = 'hud';
    this.el.innerHTML = `
      <div class="hud-status frame">
        <div class="hud-lv"><b></b></div>
        <div class="hud-bars">
          <div class="bar hp"><i class="trail"></i><i class="fill"></i><span></span></div>
          <div class="bar mp"><i class="fill"></i><span></span></div>
          <div class="bar exp"><i class="fill"></i></div>
          <div class="hud-line"><span class="gold"></span><span class="power"></span></div>
        </div>
      </div>
      <div class="hud-boss"><div class="name"></div><div class="bar boss"><i class="trail"></i><i class="fill"></i><span></span></div></div>
      <div class="hud-clock"></div>
      <div class="hud-skip">화면을 누르면 건너뛰기</div>
      <div class="hud-zone"><b></b><small></small></div>
      <div class="hud-ult"><small>궁극기</small><b></b></div>
      <div class="hud-combo"><b></b><small></small></div>
      ${BTNS.map((b) => `<div class="hb ${b}"><span class="hb-ico"></span><span class="hb-cd"></span><span class="hb-num"></span><span class="hb-badge"></span></div>`).join('')}`;
    root.prepend(this.el);
    this.q = (sel) => this.el.querySelector<HTMLElement>(sel)!;
    for (const id of BTNS) {
      const el = this.q(`.hb.${id}`);
      this.btn[id] = { el, ico: el.querySelector('.hb-ico')!, num: el.querySelector('.hb-num')!, badge: el.querySelector('.hb-badge')!, shown: new Map() };
    }
  }

  /** 달라졌을 때만 true */
  private changed(key: string, v: string): boolean {
    if (this.seen.get(key) === v) return false;
    this.seen.set(key, v);
    return true;
  }

  private text(sel: string, v: string) {
    if (this.changed(sel, v)) this.q(sel).textContent = v;
  }

  private width(sel: string, ratio: number) {
    const v = `${(Math.min(1, Math.max(0, ratio)) * 100).toFixed(1)}%`;
    if (this.changed('w' + sel, v)) this.q(sel).style.width = v;
  }

  get root() {
    return this.el;
  }

  // ---- 해 · 달 ----
  placeClock(x: number, y: number) {
    const st = this.q('.hud-clock').style;
    st.left = `${x - 14}px`;
    st.top = `${y - 14}px`;
  }

  /** 지금 때와 남은 만큼 (둘레의 고리가 줄어든다) */
  clock(p: { phase: Phase; at: number }) {
    const el = this.q('.hud-clock');
    if (this.changed('clock', p.phase)) {
      el.className = `hud-clock ${p.phase}`;
      el.innerHTML = p.phase === 'night' ? '<svg viewBox="0 0 24 24"><path d="M15.5 4a8.5 8.5 0 1 0 5 13.2A7 7 0 0 1 15.5 4z"/></svg>' : `<svg viewBox="0 0 24 24"><circle cx="12" cy="${p.phase === 'day' ? 12 : 15}" r="4.6"/><path d="${p.phase === 'day' ? 'M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2' : 'M12 5v3M3.5 15h2M18.5 15h2M6 9l1.6 1.6M18 9l-1.6 1.6M3 20h18'}"/></svg>`;
    }
    const left = `${Math.round((1 - p.at) * 60) * 6}deg`;
    if (this.changed('clockring', left)) el.style.setProperty('--left', left);
  }

  setTop(top: number) {
    this.el.style.setProperty('--top', `${top}px`);
  }

  // ---- 버튼 ----
  place(id: BtnId, x: number, y: number, r: number) {
    const s = this.btn[id].el.style;
    s.left = `${x - r}px`;
    s.top = `${y - r}px`;
    s.setProperty('--d', `${r * 2}px`);
  }

  private flag(id: BtnId, cls: string, on: boolean) {
    const b = this.btn[id];
    if (b.shown.get(cls) === on) return;
    b.shown.set(cls, on);
    b.el.classList.toggle(cls, on);
  }

  show(id: BtnId, on: boolean) {
    this.flag(id, 'off', !on);
  }

  press(id: BtnId, on: boolean) {
    this.flag(id, 'down', on);
  }

  /** 지금 쓰면 좋다는 빛 */
  prime(id: BtnId, on: boolean) {
    this.flag(id, 'prime', on);
  }

  /** 버프가 켜져 있는 동안 */
  active(id: BtnId, on: boolean) {
    this.flag(id, 'active', on);
  }

  dim(id: BtnId, on: boolean) {
    this.flag(id, 'dim', on);
  }

  /** 공격 버튼 둘레의 마나 고리. null = 주력 기술 없음, dry = 바닥나서 평타가 나가는 중 */
  manaRing(ratio: number | null, dry: boolean) {
    this.flag('attack', 'has-mana', ratio !== null);
    this.flag('attack', 'dry', dry);
    const v = `${(Math.round((ratio ?? 0) * 60) / 60).toFixed(3)}turn`;
    if (this.changed('manaring', v)) this.btn.attack.el.style.setProperty('--mana', v);
  }

  icon(id: BtnId, key: string, html: () => string) {
    const b = this.btn[id];
    if (b.shown.get('icon') === key) return;
    b.shown.set('icon', key);
    b.ico.innerHTML = html();
  }

  badge(id: BtnId, v: string) {
    const b = this.btn[id];
    if (b.shown.get('badge') === v) return;
    b.shown.set('badge', v);
    b.badge.textContent = v;
  }

  /** 남은 대기시간: 어두운 부채꼴 + 남은 초. 끝나는 순간 반짝 */
  cooldown(id: BtnId, ratio: number, leftMs: number) {
    const b = this.btn[id];
    const step = ratio <= 0 ? 0 : Math.max(1, Math.round(ratio * 72));
    if (b.shown.get('cd') !== step) {
      const was = b.shown.get('cd');
      b.shown.set('cd', step);
      b.el.style.setProperty('--cd', `${step / 72}turn`);
      this.flag(id, 'cooling', step > 0);
      if (step === 0 && was !== undefined) {
        b.el.classList.remove('ready');
        void b.el.offsetWidth;
        b.el.classList.add('ready');
      }
    }
    const txt = ratio <= 0 || leftMs < 400 ? '' : leftMs < 3000 ? (leftMs / 1000).toFixed(1) : String(Math.ceil(leftMs / 1000));
    if (b.shown.get('num') !== txt) {
      b.shown.set('num', txt);
      b.num.textContent = txt;
    }
  }

  // ---- 상태창 ----
  status(o: { level: number; hp: number; maxHp: number; mana: number; maxMana: number; exp: number; gold: number; power: number; title: string }) {
    const r = o.hp / o.maxHp;
    this.text('.hud-lv b', String(o.level));
    this.text('.bar.hp span', `${o.hp} / ${o.maxHp}`);
    this.width('.bar.hp .fill', r);
    if (this.changed('low', String(r <= 0.3))) this.q('.bar.hp').classList.toggle('low', r <= 0.3);
    // 깎인 만큼 밝은 자국이 뒤따라 줄어든다
    this.hpTrail = Math.max(r, this.hpTrail - 0.012);
    this.width('.bar.hp .trail', this.hpTrail);
    this.width('.bar.mp .fill', o.mana / o.maxMana);
    this.text('.bar.mp span', `${Math.floor(o.mana)} / ${o.maxMana}`);
    this.width('.bar.exp .fill', o.exp);
    const turn = `${o.exp.toFixed(2)}turn`;
    if (this.changed('exp', turn)) this.q('.hud-lv').style.setProperty('--turn', turn);
    this.text('.hud-line .gold', o.gold.toLocaleString('ko-KR'));
    this.text('.hud-line .power', `전투력 ${o.power.toLocaleString('ko-KR')}`);
    if (this.changed('title', o.title)) this.q('.hud-status').dataset.title = o.title;
  }

  powerChange(diff: number) {
    const d = document.createElement('span');
    d.className = `power-pop ${diff > 0 ? 'up' : 'down'}`;
    d.textContent = `${diff > 0 ? '▲' : '▼'}${Math.abs(diff)}`;
    this.q('.hud-status').append(d);
    setTimeout(() => d.remove(), 1700);
  }

  /** null = 숨김 */
  boss(o: { name: string; ratio: number; enraged: boolean } | null) {
    const on = !!o;
    if (this.changed('boss', String(on))) {
      this.q('.hud-boss').classList.toggle('on', on);
      this.bossTrail = 1;
    }
    if (!o) return;
    this.text('.hud-boss .name', o.name);
    this.text('.bar.boss span', `${Math.max(1, Math.ceil(o.ratio * 100))}%`);
    this.width('.bar.boss .fill', o.ratio);
    this.bossTrail = Math.max(o.ratio, this.bossTrail - 0.004);
    this.width('.bar.boss .trail', this.bossTrail);
    if (this.changed('rage', String(o.enraged))) this.q('.hud-boss').classList.toggle('rage', o.enraged);
  }

  // ---- 큰 글씨 ----
  private replay(sel: string) {
    const el = this.q(sel);
    el.classList.remove('play');
    void el.offsetWidth;
    el.classList.add('play');
  }

  zone(name: string, sub: string) {
    const b = this.q('.hud-zone b');
    b.textContent = name;
    // 긴 이름은 한 줄에 들어올 때까지 글자를 줄인다
    b.style.fontSize = '';
    for (let px = 26; px >= 15 && b.offsetWidth > window.innerWidth - 24; px--) b.style.fontSize = `${px}px`;
    this.q('.hud-zone small').textContent = sub;
    this.replay('.hud-zone');
  }

  /** 보스 등장 연출 동안 버튼과 상태창을 흐린다 */
  cinema(on: boolean) {
    this.el.classList.toggle('cine', on);
  }

  hideZone() {
    this.q('.hud-zone').classList.remove('play');
  }

  ult(name: string, color: number) {
    this.q('.hud-ult').style.setProperty('--c', `#${color.toString(16).padStart(6, '0')}`);
    this.q('.hud-ult b').textContent = name;
    this.replay('.hud-ult');
  }

  combo(n: number, bonus: string) {
    const el = this.q('.hud-combo');
    if (n < 3) {
      el.classList.remove('play');
      return;
    }
    this.q('.hud-combo b').textContent = `${n} 연속!`;
    this.q('.hud-combo small').textContent = bonus;
    el.dataset.tier = n >= 50 ? '3' : n >= 25 ? '2' : n >= 10 ? '1' : '0';
    this.replay('.hud-combo');
  }

  comboFading(on: boolean) {
    if (this.changed('fade', String(on))) this.q('.hud-combo').classList.toggle('fading', on);
  }
}
