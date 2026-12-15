import Phaser from 'phaser';
import { ui } from '../ui/ui';
import { makeTextures } from './textures';

/** 그림을 만들고 제목 화면을 띄운다 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  create() {
    makeTextures(this);
    ui.showTitle((start) => {
      this.scene.start('world', start);
    });
  }
}
