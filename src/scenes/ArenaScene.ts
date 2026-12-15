import Phaser from 'phaser';
import { FEEL, PLAYER, SPAWN, TILE, VIEW_TILES_WIDE, WORLD } from '../config';
import { Enemy, Goblin, Slime, type EnemyHost } from '../entities/Enemy';
import { Player, type ArenaApi, type StrikeSpec } from '../entities/Player';
import { controls, vibrate } from '../input/controls';
import { computeDamage, inSector, nearest, targetAlive } from '../systems/combat';

/** 장면 사이에 주고받는 이벤트 (game.events 로 보낸다) */
export const EV = {
  damage: 'rpg:damage', // (screenX, screenY, amount, crit)
  hp: 'rpg:hp',
  kills: 'rpg:kills',
  dead: 'rpg:dead', // ({ kills, seconds })
  restart: 'rpg:restart',
} as const;

/**
 * M0 조작감 시험장: 성벽으로 둘러싼 풀밭에서 슬라임·고블린이 계속 나온다.
 */
export class ArenaScene extends Phaser.Scene implements ArenaApi, EnemyHost {
  player!: Player;
  private enemies!: Phaser.Physics.Arcade.Group;
  private obstacles!: Phaser.Physics.Arcade.StaticGroup;
  private obstaclePoints: { x: number; y: number }[] = [];
  kills = 0;
  private startedAt = 0;
  private nextSpawnAt = 0;
  private pendingSpawns = 0;
  private hitStopUntil = 0;
  private kbOwnsMove = false;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;

  constructor() {
    super('arena');
  }

  create() {
    this.kills = 0;
    this.pendingSpawns = 0;
    this.obstaclePoints = [];
    this.startedAt = this.time.now;
    this.nextSpawnAt = this.time.now + 600;
    Object.assign(controls, { moveX: 0, moveY: 0, attackHeld: false, attackKey: false, dodgeQueued: false, skillQueued: false });

    // ---- 맵 ----
    this.physics.world.setBounds(TILE, TILE, WORLD.w - TILE * 2, WORLD.h - TILE * 2);
    this.add.tileSprite(0, 0, WORLD.w, WORLD.h, 'grass').setOrigin(0, 0).setDepth(0);
    for (let x = 0; x < WORLD.w; x += TILE) {
      this.add.image(x, 0, 'wall').setOrigin(0, 0).setDepth(0.5);
      this.add.image(x, WORLD.h - TILE, 'wall').setOrigin(0, 0).setDepth(WORLD.h);
    }
    for (let y = TILE; y < WORLD.h - TILE; y += TILE) {
      this.add.image(0, y, 'wall').setOrigin(0, 0).setDepth(0.5);
      this.add.image(WORLD.w - TILE, y, 'wall').setOrigin(0, 0).setDepth(0.5);
    }

    this.obstacles = this.physics.add.staticGroup();
    const rnd = new Phaser.Math.RandomDataGenerator(['m0-arena']);
    const cx = WORLD.w / 2;
    const cy = WORLD.h / 2;
    let placed = 0;
    for (let tries = 0; placed < 16 && tries < 400; tries++) {
      const x = rnd.between(TILE * 2, WORLD.w - TILE * 2);
      const y = rnd.between(TILE * 2, WORLD.h - TILE * 2);
      if (Phaser.Math.Distance.Between(x, y, cx, cy) < 70) continue;
      if (this.obstaclePoints.some((p) => Phaser.Math.Distance.Between(p.x, p.y, x, y) < 40)) continue;
      const o = this.obstacles.create(x, y, rnd.frac() < 0.5 ? 'rock' : 'bush') as Phaser.Physics.Arcade.Image;
      o.setOrigin(0.5, 0.7).setDepth(y);
      (o.body as Phaser.Physics.Arcade.StaticBody).setCircle(6, 2, 4);
      o.refreshBody();
      (o.body as Phaser.Physics.Arcade.StaticBody).setCircle(6, 2, 4);
      this.obstaclePoints.push({ x, y });
      placed++;
    }

    // ---- 플레이어와 적 ----
    this.player = new Player(this, cx, cy, this);
    this.enemies = this.physics.add.group();
    this.physics.add.collider(this.player, this.obstacles);
    this.physics.add.collider(this.enemies, this.obstacles);
    this.physics.add.collider(this.enemies, this.enemies);

    // ---- 카메라 ----
    const cam = this.cameras.main;
    cam.setBounds(0, 0, WORLD.w, WORLD.h);
    cam.startFollow(this.player, true, 0.15, 0.15);
    cam.setRoundPixels(true);
    this.fitCamera();
    this.scale.on('resize', this.fitCamera, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.fitCamera, this));

    // ---- 키보드 (PC에서 시험할 때) ----
    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,J,K,L,SPACE,SHIFT') as Record<string, Phaser.Input.Keyboard.Key>;
    this.keys.K.on('down', () => (controls.dodgeQueued = true));
    this.keys.SHIFT.on('down', () => (controls.dodgeQueued = true));
    this.keys.L.on('down', () => (controls.skillQueued = true));

    if (!this.scene.isActive('hud')) this.scene.launch('hud');
    else this.game.events.emit(EV.restart);
    this.game.events.emit(EV.hp, this.player.hp);
    this.game.events.emit(EV.kills, 0);
  }

  private fitCamera() {
    const cam = this.cameras.main;
    cam.setSize(this.scale.width, this.scale.height);
    cam.setZoom(this.scale.width / (TILE * VIEW_TILES_WIDE));
  }

  update(time: number, delta: number) {
    this.readKeyboard();

    // 타격 멈춤 풀기
    if (this.physics.world.isPaused && time >= this.hitStopUntil) this.physics.world.resume();

    this.player.tick(time, delta);
    for (const obj of this.enemies.getChildren()) (obj as Enemy).tick(time, delta, this.player);
    this.spawner(time);
  }

  private readKeyboard() {
    const k = this.keys;
    const x = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
    const y = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
    if (x || y) {
      const len = Math.hypot(x, y);
      controls.moveX = x / len;
      controls.moveY = y / len;
      this.kbOwnsMove = true;
    } else if (this.kbOwnsMove) {
      controls.moveX = 0;
      controls.moveY = 0;
      this.kbOwnsMove = false;
    }
    controls.attackKey = k.J.isDown || k.SPACE.isDown;
  }

  // ---------- 적 등장 ----------
  private aliveCount() {
    return this.enemies.getChildren().filter((e) => (e as Enemy).alive).length;
  }

  private spawner(time: number) {
    if (this.player.dead || time < this.nextSpawnAt) return;
    this.nextSpawnAt = time + SPAWN.intervalMs;
    const want = targetAlive(this.kills, SPAWN.startAlive, SPAWN.growEveryKills, SPAWN.maxAlive);
    if (this.aliveCount() + this.pendingSpawns >= want) return;

    const b = this.physics.world.bounds;
    for (let tries = 0; tries < 30; tries++) {
      const x = Phaser.Math.Between(b.x + 12, b.right - 12);
      const y = Phaser.Math.Between(b.y + 12, b.bottom - 12);
      if (Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y) < SPAWN.minDistFromPlayer) continue;
      if (this.obstaclePoints.some((p) => Phaser.Math.Distance.Between(p.x, p.y, x, y) < 16)) continue;
      this.spawnWithPortal(x, y, Math.random() < SPAWN.goblinRatio ? 'goblin' : 'slime');
      return;
    }
  }

  private spawnWithPortal(x: number, y: number, kind: 'slime' | 'goblin') {
    this.pendingSpawns++;
    const portal = this.add.ellipse(x, y, 4, 2, 0x9b59ff, 0.6).setDepth(1.5);
    this.tweens.add({ targets: portal, width: 18, height: 8, duration: SPAWN.portalMs, ease: 'Back.easeOut' });
    this.time.delayedCall(SPAWN.portalMs, () => {
      portal.destroy();
      this.pendingSpawns--;
      if (this.player.dead) return;
      const e = kind === 'goblin' ? new Goblin(this, x, y, this) : new Slime(this, x, y, this);
      this.enemies.add(e);
      e.setAlpha(0);
      this.tweens.add({ targets: e, alpha: 1, duration: 200 });
    });
  }

  // ---------- ArenaApi (플레이어가 부르는 것) ----------
  nearestEnemy(x: number, y: number, range: number): Enemy | null {
    const alive = this.enemies.getChildren().filter((e) => (e as Enemy).alive) as Enemy[];
    return nearest({ x, y }, alive, range);
  }

  playerStrike(spec: StrikeSpec): number {
    const p = this.player;
    let hits = 0;
    for (const obj of [...this.enemies.getChildren()]) {
      const e = obj as Enemy;
      if (!e.alive) continue;
      if (!inSector(p, spec.angle, e, spec.reach, spec.halfAngle, e.radius)) continue;
      const crit = Math.random() < PLAYER.critChance;
      const dmg = computeDamage(PLAYER.atk, spec.mult, e.stats.def, crit, Math.random());
      e.takeHit(dmg, crit, Math.atan2(e.y - p.y, e.x - p.x), spec.heavy);
      hits++;
    }
    if (hits > 0) {
      this.hitStop(spec.heavy ? FEEL.heavyHitStopMs : FEEL.hitStopMs);
      vibrate(FEEL.vibrateHitMs);
      if (spec.heavy) this.cameras.main.shake(FEEL.shakeHeavy.ms, FEEL.shakeHeavy.intensity);
    }
    return hits;
  }

  private hitStop(ms: number) {
    this.hitStopUntil = Math.max(this.hitStopUntil, this.time.now + ms);
    if (!this.physics.world.isPaused) this.physics.world.pause();
  }

  onPlayerHurt() {
    this.game.events.emit(EV.hp, this.player.hp);
  }

  onPlayerDead() {
    this.game.events.emit(EV.hp, 0);
    this.time.delayedCall(700, () => {
      this.game.events.emit(EV.dead, { kills: this.kills, seconds: Math.floor((this.time.now - this.startedAt) / 1000) });
    });
  }

  // ---------- EnemyHost (적이 부르는 것) ----------
  onEnemyDamaged(enemy: Enemy, amount: number, crit: boolean) {
    const cam = this.cameras.main;
    const sx = (enemy.x - cam.worldView.x) * cam.zoom;
    const sy = (enemy.y - 14 - cam.worldView.y) * cam.zoom;
    this.game.events.emit(EV.damage, sx, sy, amount, crit);
  }

  onEnemyKilled() {
    this.kills++;
    this.game.events.emit(EV.kills, this.kills);
  }
}
