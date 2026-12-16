import { initAudio } from './audio/sfx';
import Phaser from 'phaser';
import { EV } from './events';
import { resetControls } from './input/controls';
import { BootScene } from './scenes/BootScene';
import { HudScene } from './scenes/HudScene';
import { WorldScene } from './scenes/WorldScene';
import { persist, run } from './state/game';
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

// 메뉴·대화창이 열리면 게임을 멈춘다
ui.onModalChange = (open) => {
  resetControls();
  game.events.emit(EV.modal, open);
  if (open) {
    if (game.scene.isActive('world')) game.scene.pause('world');
  } else if (worldRunning()) {
    if (game.scene.isPaused('world')) game.scene.resume('world');
    persist();
  }
};

ui.hooks.restartWorld = (start) => {
  if (worldRunning()) game.scene.getScene('world').scene.restart(start);
  else game.scene.start('world', start);
};

initAudio();

// 앱을 내리거나 탭을 닫을 때 저장
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && worldRunning()) persist();
});

// 개발·테스트용 접근 지점
Object.assign(window, { game, rpg: { run, ui } });
