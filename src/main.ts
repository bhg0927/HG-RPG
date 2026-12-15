import Phaser from 'phaser';
import { ArenaScene } from './scenes/ArenaScene';
import { BootScene } from './scenes/BootScene';
import { HudScene } from './scenes/HudScene';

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
  scene: [BootScene, ArenaScene, HudScene],
});

// 개발·테스트용 접근 지점
(window as unknown as { game: Phaser.Game }).game = game;
