/**
 * 메뉴 「설정」 탭
 */
import { view, esc, panel, type Actions } from '../panel';
import { music, setMusicLevel } from '../../audio/music';
import { audio, setIgnoreSilent, setSfxLevel, sfx, wakeAudio } from '../../audio/sfx';
import { TRACKS } from '../../data/music';
import { settings } from '../../input/controls';
import { eraseSave, persist, run, startNewGame, useSave } from '../../state/game';
import { HAS_CUTE } from '../../scenes/cute';
import { exportCode, importCode } from '../../state/save';
import { subTabs, switchRow } from '../parts';
import { renderMenu } from './index';
import { ui } from '../ui';

const CAN_VIBRATE = typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
const HAS_AUDIO_SESSION = typeof navigator !== 'undefined' && 'audioSession' in navigator;

const KEYS = [['W A S D', '이동'], ['J', '공격'], ['K', '구르기'], ['L · F', '버프'], ['U', '궁극기'], ['Q', '물약'], ['E', '대화'], ['I', '메뉴']];

export function settingsTab(acts: Actions): string {
  const s = run.save;
  const code = exportCode(s);
  const armed = view.confirm === 'reset';
  const sub = view.settingsSub;
  acts.sub = (el) => {
    view.settingsSub = el.dataset.id as typeof view.settingsSub;
    view.confirm = null;
    renderMenu();
  };
  const choice = (act: string, title: string, labels: string[], now: number) =>
    `<div class="opt"><span>${title}</span><span class="seg">${labels.map((l, i) => `<button class="${now === i ? 'on' : ''}" data-act="${act}" data-v="${i}">${l}</button>`).join('')}</span></div>`;
  const VOLUME = ['끔', '작게', '보통', '크게'];
  const game = `<h4 class="sect">게임</h4>
    ${switchRow('auto', settings.autoAttack, '자동 공격', '가까운 적을 알아서 공격')}
    ${switchRow('lowfx', settings.lowFx, '효과 줄이기', '입자와 화면 흔들림 감소. 폰이 버벅일 때')}
    ${CAN_VIBRATE ? switchRow('vib', settings.vibrate, '진동') : '<div class="opt off"><span>진동<small>이 기기의 브라우저는 미지원 (아이폰은 모두 미지원)</small></span></div>'}
    ${HAS_CUTE ? switchRow('newart', settings.newArt, '새 그림 (초원 · 요새)', '끄면 예전 그림. 지역에 다시 들어갈 때 적용') : ''}
    ${choice('night', '밤 밝기', ['어둡게', '보통', '밝게'], settings.nightLight)}
    <h4 class="sect">소리</h4>
    ${choice('bgm', '배경음악', VOLUME, music.level)}
    ${choice('sfx', '효과음', VOLUME, audio.level)}
    ${HAS_AUDIO_SESSION ? switchRow('silent', audio.ignoreSilent, '무음 모드에서도 소리', '아이폰 옆 무음 스위치를 켜 둬도 재생') : '<p class="note">아이폰은 무음 모드(옆 스위치)를 켜면 소리 없음.</p>'}`;
  const asking = view.confirm === 'import';
  const save = `<div class="line"><span>자동 저장</span><b>${s.savedAt ? esc(new Date(s.savedAt).toLocaleString('ko-KR')) : '없음'}</b></div>
    <p class="note">이 브라우저에만 보관. 브라우저 데이터를 지우거나 기기를 바꾸면 사라지므로, 저장 코드를 메모장에 따로 보관 권장.</p>
    <h4 class="sect">내보내기</h4>
    <textarea class="code" readonly rows="1">${esc(code)}</textarea>
    <button class="wide-btn primary" data-act="copy">저장 코드 복사</button>
    <h4 class="sect">불러오기</h4>
    <textarea class="code" id="import-code" rows="1" placeholder="EMBER1: 로 시작하는 저장 코드 붙여넣기">${esc(view.importDraft)}</textarea>
    ${asking ? `<p class="small lack">불러올 저장: ${esc(view.importPreview)}<br>지금 진행(Lv ${s.level} · ${s.gold.toLocaleString('ko-KR')} G)은 덮어써져 소멸. 위의 저장 코드 복사 먼저.</p>` : ''}
    <button class="wide-btn ${asking ? 'danger' : ''}" data-act="import">${asking ? '정말 덮어쓰고 불러오기' : '저장 코드로 불러오기'}</button>
    <h4 class="sect">초기화</h4>
    <button class="wide-btn ${armed ? 'danger' : 'quiet'}" data-act="reset">${armed ? '정말 지우고 처음부터' : '모든 진행 지우고 처음부터'}</button>`;
  const info = `<h4 class="sect">PC 키보드 조작</h4>
    ${KEYS.map(([k, v]) => `<div class="line"><span>${v}</span><b>${k}</b></div>`).join('')}
    <h4 class="sect">출처</h4>
      <details><summary>그림 출처</summary><p>${HAS_CUTE ? '변경 초원 · 주인공 · 슬라임 · 닭 · 돼지 — Cute Fantasy RPG, <a href="https://kenmi-art.itch.io/cute-fantasy-rpg" target="_blank" rel="noopener">Kenmi</a> (무료판, 비상업 이용. 일부 수정)<br>\n    ' : ''}Kenney — Tiny Dungeon · Tiny Town (CC0)<br>
    장비 · 재료 · 보석 아이콘 — 7Soul1 (CC0)<br>
    Liberated Pixel Cup (LPC) — Lanea Zimmerman (Sharm), Stephen Challener (Redshrike), William.Thompsonj, Charles Sanchez (CharlesGabriel), bluecarrot16, Johannes Sjölund (wulax), Michael Whitlock (bigbeargames), Matthew Krohn (makrohn), JaidynReiman, ElizaWy, Benjamin K. Smith (BenCreating), Reemax (Tuomo Untinen), Casper Nilsson, Daniel Armstrong (HughSpectrum), Xenodora, Hyptosis, Guido Bos, Daniel Eddeland (daneeklu), DarkwallLKE, Nila122, Sander Frenken (castelonia), Jetrel, Zabin, Surt, Buch, Johann Charlot, Gaurav Munjal, Ivan Voirol (Silver IV), Yar, Paulina Riva (PauR), ansimuz, Leonard Pabin, Chris Phillips, Barbara Rivera, Pierre Vigier (pvigier), Joe White, Luke Mehl, Manuel Riecke (MrBeast), Napsio (Vitruvian Studio), TheraHedwig, Evert, MuffinElZangano, Durrani, Dr. Jamgo, Ahmad3366, kheftel, Puffolotti, Buko Studios, bagzie 외<br>
    라이선스: OGA-BY 3.0 · CC-BY 3.0 · CC-BY-SA 3.0. <a href="assets/lpc/CREDITS.md" target="_blank" rel="noopener">그림별 작가·라이선스·원본 주소</a></p></details>
      <details><summary>음악 출처</summary><p>${Object.values(TRACKS).map((t) => `${esc(t.title)} — ${esc(t.by)}`).join('<br>')}<br>rain and thunders (빗소리) — kindland<br>라이선스: CC0 (OpenGameArt). <a href="assets/music/CREDITS.md" target="_blank" rel="noopener">곡별 원본 주소</a></p></details>`;
  const body = `${subTabs(sub, [{ id: 'game', label: '게임 · 소리' }, { id: 'save', label: '저장' }, { id: 'info', label: '도움말' }])}
    <div class="ui-scroll opts">${{ game, save, info }[sub]}</div>`;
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
  acts.newart = () => {
    settings.newArt = !settings.newArt;
    persist();
    renderMenu();
  };
  acts.copy = () => copyText(code);
  acts.import = () => {
    const ta = panel.querySelector<HTMLTextAreaElement>('#import-code')!;
    const data = importCode(ta.value);
    if (!data) {
      ui.toast('올바르지 않은 저장 코드', 'danger');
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
    ui.toast('저장 코드 불러오기 완료', 'good');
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
  const done = () => ui.toast('복사 완료. 메모장 등에 붙여넣어 보관', 'good');
  const fallback = () => {
    const ta = panel.querySelector<HTMLTextAreaElement>('textarea.code');
    if (!ta) return;
    ta.select();
    ta.setSelectionRange(0, text.length);
    try {
      document.execCommand('copy');
      done();
    } catch {
      ui.toast('자동 복사 불가. 글자를 길게 눌러 직접 복사', 'warn');
    }
  };
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, fallback);
  else fallback();
}
