/**
 * 메뉴 「설정」 탭
 */
import { view, esc, panel, type Actions } from '../panel';
import { audio, setIgnoreSilent, setSfxLevel, sfx } from '../../audio/sfx';
import { settings } from '../../input/controls';
import { eraseSave, persist, run, startNewGame, useSave } from '../../state/game';
import { exportCode, importCode } from '../../state/save';
import { renderMenu } from './index';
import { ui } from '../ui';

const CAN_VIBRATE = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
const HAS_AUDIO_SESSION = typeof navigator !== 'undefined' && 'audioSession' in navigator;

export function settingsTab(acts: Actions): string {
  const s = run.save;
  const code = exportCode(s);
  const armed = view.confirm === 'reset';
  const body = `<div class="ui-scroll">
    <div class="set-row"><span>자동 공격 <small class="muted">(가까운 적을 알아서 공격)</small></span>
      <button class="toggle ${settings.autoAttack ? 'on' : ''}" data-act="auto">${settings.autoAttack ? '켬' : '끔'}</button></div>
    <div class="set-row"><span>효과음</span><span class="seg">${['끔', '작게', '보통', '크게']
      .map((l, i) => `<button class="toggle ${audio.level === i ? 'on' : ''}" data-act="sfx" data-v="${i}">${l}</button>`)
      .join('')}</span></div>
    ${
      HAS_AUDIO_SESSION
        ? `<div class="set-row"><span>무음 모드에서도 소리 <small class="muted">(아이폰 옆 무음 스위치를 켜 둬도 재생)</small></span>
      <button class="toggle ${audio.ignoreSilent ? 'on' : ''}" data-act="silent">${audio.ignoreSilent ? '켬' : '끔'}</button></div>`
        : '<p class="muted small">아이폰은 무음 모드(옆 스위치)를 켜면 효과음이 들리지 않습니다.</p>'
    }
    ${
      CAN_VIBRATE
        ? `<div class="set-row"><span>진동</span>
      <button class="toggle ${settings.vibrate ? 'on' : ''}" data-act="vib">${settings.vibrate ? '켬' : '끔'}</button></div>`
        : '<p class="muted small">진동: 이 기기의 브라우저는 진동을 지원하지 않습니다 (아이폰은 크롬·사파리 모두 미지원).</p>'
    }
    <div class="set-row"><span>효과 줄이기 <small class="muted">(폰이 버벅이면 켜기: 입자·화면 흔들림·공기 효과를 줄임)</small></span>
      <button class="toggle ${settings.lowFx ? 'on' : ''}" data-act="lowfx">${settings.lowFx ? '켬' : '끔'}</button></div>
    <h4>저장</h4>
    <p class="muted small">게임은 이 브라우저에 자동 저장됩니다 (마지막 저장: ${s.savedAt ? esc(new Date(s.savedAt).toLocaleString('ko-KR')) : '없음'}).
    브라우저 데이터를 지우거나 다른 브라우저·홈 화면 앱으로 옮기면 저장이 따로 놀 수 있으니, 가끔 <b>저장 코드</b>를 복사해 메모장에 보관하세요.</p>
    <textarea class="code" readonly rows="3">${esc(code)}</textarea>
    <div class="btns"><button data-act="copy">저장 코드 복사</button></div>
    <h4>저장 코드로 불러오기</h4>
    <textarea class="code" id="import-code" rows="3" placeholder="EMBER1: 로 시작하는 코드를 붙여넣기">${esc(view.importDraft)}</textarea>
    ${view.confirm === 'import' ? `<p class="small lack">불러올 저장: ${esc(view.importPreview)}<br>지금 진행(Lv ${s.level} · ${s.gold.toLocaleString('ko-KR')} G)은 덮어써져 사라집니다. 먼저 위의 저장 코드를 복사해 두세요.</p>` : ''}
    <div class="btns"><button class="${view.confirm === 'import' ? 'danger' : ''}" data-act="import">${view.confirm === 'import' ? '정말 덮어쓰고 불러오기' : '불러오기'}</button></div>
    <h4>처음부터</h4>
    <div class="btns"><button class="${armed ? 'danger' : ''}" data-act="reset">${armed ? '정말 지우고 처음부터' : '모든 진행 지우기'}</button></div>
    <p class="muted small">조작: 왼쪽 화면 드래그 = 이동 · 공격 버튼 길게 = 연속 공격 · PC는 WASD / J 공격 / K 구르기 / L 기술 / Q 물약 / E 대화 / I 메뉴</p>
    <h4>그림 출처</h4>
    <p class="muted small">Kenney — Tiny Dungeon · Tiny Town (CC0)<br>
    장비 · 재료 · 보석 아이콘 — 7Soul1 (CC0)<br>
    Liberated Pixel Cup (LPC) — Lanea Zimmerman (Sharm), Stephen Challener (Redshrike), William.Thompsonj, Charles Sanchez (CharlesGabriel), bluecarrot16, Johannes Sjölund (wulax), Michael Whitlock (bigbeargames), Matthew Krohn (makrohn), JaidynReiman, ElizaWy, Benjamin K. Smith (BenCreating), Reemax (Tuomo Untinen), Casper Nilsson, Daniel Armstrong (HughSpectrum), Xenodora, Hyptosis, Guido Bos, Daniel Eddeland (daneeklu), DarkwallLKE, Nila122, Sander Frenken (castelonia), Jetrel, Zabin, Surt, Buch, Johann Charlot, Gaurav Munjal, Ivan Voirol (Silver IV), Yar, Paulina Riva (PauR), ansimuz, Leonard Pabin, Chris Phillips, Barbara Rivera, Pierre Vigier (pvigier), Joe White, Luke Mehl, Manuel Riecke (MrBeast), Napsio (Vitruvian Studio), TheraHedwig, Evert, MuffinElZangano, Durrani, Dr. Jamgo, Ahmad3366, kheftel, Puffolotti, Buko Studios, bagzie 외<br>
    라이선스: OGA-BY 3.0 · CC-BY 3.0 · CC-BY-SA 3.0. <a href="assets/lpc/CREDITS.md" target="_blank" rel="noopener" style="color:#ffd98a">그림별 작가·라이선스·원본 주소</a></p>
  </div>`;
  acts.auto = () => {
    settings.autoAttack = !settings.autoAttack;
    renderMenu();
  };
  acts.sfx = (el) => {
    setSfxLevel(Number(el.dataset.v));
    persist();
    renderMenu();
    sfx('coin');
  };
  acts.silent = () => {
    setIgnoreSilent(!audio.ignoreSilent);
    persist();
    renderMenu();
  };
  acts.vib = () => {
    settings.vibrate = !settings.vibrate;
    renderMenu();
  };
  acts.lowfx = () => {
    settings.lowFx = !settings.lowFx;
    persist();
    renderMenu();
  };
  acts.copy = () => copyText(code);
  acts.import = () => {
    const ta = panel.querySelector<HTMLTextAreaElement>('#import-code')!;
    const data = importCode(ta.value);
    if (!data) {
      ui.toast('저장 코드가 올바르지 않습니다', 'danger');
      return;
    }
    if (view.confirm !== 'import' || ta.value !== view.importDraft) {
      // 한 번 더 눌러야 덮어쓴다
      view.importDraft = ta.value;
      view.importPreview = `Lv ${data.level} · ${data.gold.toLocaleString('ko-KR')} G · 봉인석 파편 ${data.shards}/5`;
      view.confirm = 'import';
      renderMenu();
      return;
    }
    view.importDraft = '';
    view.importPreview = '';
    view.confirm = null;
    useSave(data);
    persist();
    ui.close();
    ui.toast('저장 코드를 불러왔습니다', 'good');
    ui.hooks.restartWorld({ map: 'town', arrive: 'a' });
  };
  acts.reset = () => {
    if (view.confirm !== 'reset') {
      view.confirm = 'reset';
      renderMenu();
      return;
    }
    view.confirm = null;
    eraseSave();
    startNewGame();
    ui.close();
    ui.hooks.restartWorld({ map: 'town', arrive: 'a', intro: true });
  };
  return body;
}

function copyText(text: string) {
  const done = () => ui.toast('복사했습니다. 메모장 등에 붙여넣어 보관하세요', 'good');
  const fallback = () => {
    const ta = panel.querySelector<HTMLTextAreaElement>('textarea.code');
    if (!ta) return;
    ta.select();
    ta.setSelectionRange(0, text.length);
    try {
      document.execCommand('copy');
      done();
    } catch {
      ui.toast('자동 복사가 안 됩니다. 글자를 길게 눌러 직접 복사하세요', 'warn');
    }
  };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, fallback);
  else fallback();
}
