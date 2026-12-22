/**
 * 메뉴 「설정」 탭
 */
import { view, esc, panel, type Actions } from '../panel';
import { music, setMusicLevel } from '../../audio/music';
import { audio, setIgnoreSilent, setSfxLevel, sfx, wakeAudio } from '../../audio/sfx';
import { TRACKS } from '../../data/music';
import { settings } from '../../input/controls';
import { eraseSave, persist, run, startNewGame, useSave } from '../../state/game';
import { exportCode, importCode } from '../../state/save';
import { switchRow } from '../parts';
import { renderMenu } from './index';
import { ui } from '../ui';

const CAN_VIBRATE = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
const HAS_AUDIO_SESSION = typeof navigator !== 'undefined' && 'audioSession' in navigator;

export function settingsTab(acts: Actions): string {
  const s = run.save;
  const code = exportCode(s);
  const armed = view.confirm === 'reset';
  const block = (title: string, inner: string) => `<h4 class="sect">${title}</h4><div class="opts">${inner}</div>`;
  const body = `<div class="ui-scroll">
    ${block(
      '게임',
      switchRow('auto', settings.autoAttack, '자동 공격', '가까운 적을 알아서 공격') +
        switchRow('lowfx', settings.lowFx, '효과 줄이기', '폰이 버벅이면 켜세요. 입자와 화면 흔들림이 줄어듭니다') +
        `<div class="opt"><span>밤 밝기</span><span class="seg">${['어둡게', '보통', '밝게'].map((l, i) => `<button class="${settings.nightLight === i ? 'on' : ''}" data-act="night" data-v="${i}">${l}</button>`).join('')}</span></div>` +
        (CAN_VIBRATE ? switchRow('vib', settings.vibrate, '진동') : '<div class="opt off"><span>진동<small>이 기기의 브라우저는 지원하지 않습니다 (아이폰은 모두 미지원)</small></span></div>'),
    )}
    ${block(
      '소리',
      `<div class="opt"><span>배경음악</span><span class="seg">${['끔', '작게', '보통', '크게'].map((l, i) => `<button class="${music.level === i ? 'on' : ''}" data-act="bgm" data-v="${i}">${l}</button>`).join('')}</span></div>` +
        `<div class="opt"><span>효과음</span><span class="seg">${['끔', '작게', '보통', '크게'].map((l, i) => `<button class="${audio.level === i ? 'on' : ''}" data-act="sfx" data-v="${i}">${l}</button>`).join('')}</span></div>` +
        (HAS_AUDIO_SESSION
          ? switchRow('silent', audio.ignoreSilent, '무음 모드에서도 소리', '아이폰 옆 무음 스위치를 켜 둬도 재생')
          : '<p class="note">아이폰은 무음 모드(옆 스위치)를 켜면 소리가 들리지 않습니다.</p>'),
    )}
    ${block(
      '저장',
      `<p class="note">이 브라우저에 자동 저장됩니다 (마지막 ${s.savedAt ? esc(new Date(s.savedAt).toLocaleString('ko-KR')) : '없음'}). 브라우저 데이터를 지우거나 다른 기기로 옮기면 사라지니, 가끔 저장 코드를 복사해 메모장에 보관하세요.</p>
      <textarea class="code" readonly rows="2">${esc(code)}</textarea>
      <button class="wide-btn primary" data-act="copy">저장 코드 복사</button>
      <textarea class="code" id="import-code" rows="2" placeholder="EMBER1: 로 시작하는 저장 코드를 붙여넣기">${esc(view.importDraft)}</textarea>
      ${view.confirm === 'import' ? `<p class="small lack">불러올 저장: ${esc(view.importPreview)}<br>지금 진행(Lv ${s.level} · ${s.gold.toLocaleString('ko-KR')} G)은 덮어써져 사라집니다. 먼저 위의 저장 코드를 복사해 두세요.</p>` : ''}
      <button class="wide-btn ${view.confirm === 'import' ? 'danger' : ''}" data-act="import">${view.confirm === 'import' ? '정말 덮어쓰고 불러오기' : '저장 코드로 불러오기'}</button>
      <button class="wide-btn ${armed ? 'danger' : 'quiet'}" data-act="reset">${armed ? '정말 지우고 처음부터' : '모든 진행 지우고 처음부터'}</button>`,
    )}
    ${block('도움말', `<details><summary>PC 키보드 조작</summary><p>WASD 이동, J 공격, K 구르기, L 무기 기술, F 보조 기술, U 필살기, Q 물약, E 대화, I 메뉴</p></details>
      <details><summary>그림 출처</summary><p>Kenney — Tiny Dungeon · Tiny Town (CC0)<br>
    장비 · 재료 · 보석 아이콘 — 7Soul1 (CC0)<br>
    Liberated Pixel Cup (LPC) — Lanea Zimmerman (Sharm), Stephen Challener (Redshrike), William.Thompsonj, Charles Sanchez (CharlesGabriel), bluecarrot16, Johannes Sjölund (wulax), Michael Whitlock (bigbeargames), Matthew Krohn (makrohn), JaidynReiman, ElizaWy, Benjamin K. Smith (BenCreating), Reemax (Tuomo Untinen), Casper Nilsson, Daniel Armstrong (HughSpectrum), Xenodora, Hyptosis, Guido Bos, Daniel Eddeland (daneeklu), DarkwallLKE, Nila122, Sander Frenken (castelonia), Jetrel, Zabin, Surt, Buch, Johann Charlot, Gaurav Munjal, Ivan Voirol (Silver IV), Yar, Paulina Riva (PauR), ansimuz, Leonard Pabin, Chris Phillips, Barbara Rivera, Pierre Vigier (pvigier), Joe White, Luke Mehl, Manuel Riecke (MrBeast), Napsio (Vitruvian Studio), TheraHedwig, Evert, MuffinElZangano, Durrani, Dr. Jamgo, Ahmad3366, kheftel, Puffolotti, Buko Studios, bagzie 외<br>
    라이선스: OGA-BY 3.0 · CC-BY 3.0 · CC-BY-SA 3.0. <a href="assets/lpc/CREDITS.md" target="_blank" rel="noopener">그림별 작가·라이선스·원본 주소</a></p></details>
      <details><summary>음악 출처</summary><p>${Object.values(TRACKS).map((t) => `${esc(t.title)} — ${esc(t.by)}`).join('<br>')}<br>rain and thunders (빗소리) — kindland<br>라이선스: CC0 (OpenGameArt). <a href="assets/music/CREDITS.md" target="_blank" rel="noopener">곡별 원본 주소</a></p></details>`)}
  </div>`;
  acts.auto = () => {
    settings.autoAttack = !settings.autoAttack;
    persist();
    renderMenu();
  };
  acts.sfx = (el) => {
    setSfxLevel(Number(el.dataset.v));
    persist();
    renderMenu();
    sfx('coin');
  };
  acts.bgm = (el) => {
    setMusicLevel(Number(el.dataset.v));
    wakeAudio();
    persist();
    renderMenu();
  };
  acts.night = (el) => {
    settings.nightLight = Number(el.dataset.v);
    persist();
    renderMenu();
  };
  acts.silent = () => {
    setIgnoreSilent(!audio.ignoreSilent);
    persist();
    renderMenu();
  };
  acts.vib = () => {
    settings.vibrate = !settings.vibrate;
    persist();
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
