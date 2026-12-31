import { initMusic } from './audio/music';
import { initAudio } from './audio/sfx';
import Phaser from 'phaser';
import { EV } from './events';
import { controls, cutscene, resetControls } from './input/controls';
import { BootScene } from './scenes/BootScene';
import { HudScene } from './scenes/HudScene';
import { WorldScene } from './scenes/WorldScene';
import { persist, resumeClock, run, saving } from './state/game';
import { ui } from './ui/ui';

const debug = new URLSearchParams(location.search).has('debug');

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#14110f',
  pixelArt: true,
  scale: {
    mode: Phaser.Scale.RESIZE,
    width: window.innerWidth,
    height: window.innerHeight,
  },
  input: { activePointers: 4 },
  physics: {
    default: 'arcade',
    arcade: { debug },
  },
  scene: [BootScene, WorldScene, HudScene],
});

const worldRunning = () => game.scene.isActive('world') || game.scene.isPaused('world');

// 폰을 가로로 돌리면 "세로로 돌려 주세요" 안내를 띄우고 게임을 멈춘다 (PC 는 해당 없음)
const landscape = window.matchMedia('(orientation: landscape) and (pointer: coarse) and (max-height: 540px)');
const rotateNote = document.createElement('div');
rotateNote.id = 'rotate-note';
rotateNote.innerHTML = '<div><div class="ico">📱↻</div>폰을 <b>세로</b>로 회전<br><small>세로 한 손 화면 전용 게임</small></div>';
document.body.appendChild(rotateNote);

/** 창이 없고 세로 화면일 때만 게임이 움직인다 */
function syncWorld() {
  const hold = ui.isOpen() || landscape.matches || cutscene.on;
  if (hold) {
    if (game.scene.isActive('world')) game.scene.pause('world');
  } else if (worldRunning() && game.scene.isPaused('world')) {
    game.scene.resume('world');
  }
}

// 메뉴·대화창이 열리면 게임을 멈춘다
ui.onModalChange = (open) => {
  resetControls();
  game.events.emit(EV.modal, open);
  syncWorld();
  if (!open && worldRunning()) persist();
};

game.events.on(EV.cutscene, syncWorld);

// 지도에 들어올 때도 맞춰 둔다 (가로로 든 채 이어하기 등)
game.events.once('ready', () => game.scene.getScene('world').events.on('create', syncWorld));

landscape.addEventListener('change', () => {
  resetControls();
  game.events.emit(EV.modal, landscape.matches);
  syncWorld();
});

ui.hooks.restartWorld = (start) => {
  document.querySelector('.title-bg')?.remove();
  document.querySelector('.ui-modal')?.classList.remove('on-title');
  if (worldRunning()) game.scene.getScene('world').scene.restart(start);
  else game.scene.start('world', start);
};

initAudio();
initMusic();

// 저장이 안 되면 곧바로, 그 뒤로는 되살아날 때까지 가끔 알린다
const warnSave = () => {
  if (!saving.ok) ui.toast('저장 실패! 지금 끄면 진행이 사라진다. 메뉴 → 설정 → 저장에서 저장 코드를 복사해 보관', 'danger');
};
saving.onFail = warnSave;
saving.onBack = () => ui.toast('저장이 다시 된다', 'good');
setInterval(warnSave, 180_000);

// 앱을 내리거나 탭을 닫을 때 저장
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && worldRunning()) persist();
  // 내려 둔 동안은 플레이 시간에 넣지 않는다
  if (document.visibilityState === 'visible') resumeClock();
});

// 개발·테스트용 접근 지점
Object.assign(window, { game, rpg: { run, ui, controls } });
