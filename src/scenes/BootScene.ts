import Phaser from 'phaser';
import { bindIcons } from '../ui/pixelIcons';
import { ui } from '../ui/ui';
import { makeFxArt } from '../fx/art';
import { makeLpcTextures, preloadLpc } from './lpc';
import { makeTextures, SHEETS } from './textures';

/** 그림을 만들고 제목 화면을 띄운다 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload() {
    for (const sh of Object.values(SHEETS)) this.load.spritesheet(sh.key, sh.url, { frameWidth: 16, frameHeight: 16 });
    preloadLpc(this);
  }

  create() {
    makeTextures(this);
    makeLpcTextures(this);
    makeFxArt(this);
    bindIcons(this.textures);
    ui.showTitle((start) => {
      this.scene.start('world', start);
    });
  }
}
