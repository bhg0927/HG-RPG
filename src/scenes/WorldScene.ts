import { sfx } from '../audio/sfx';
import Phaser from 'phaser';
import { HORDE, TREASURE_GOB, BAT, BIGWOLF, CHAMPION, DRAGON, DRAKE, FOG, SPIRIT, VENT, GOLEM, HYDRA, KOBOLD, POISON, SKELETON, TOAD, TRAP, WITCH, DEATH_GOLD_LOSS, DROPS, ELITE, ENEMY_AI, FEEL, GOBLIN, GOLD_SLIME, SLIME, SLINGER, TILE, VIEW_TILES_WIDE, WOLF, CHIEF, deepDropTier, type DropKind, type EnemyStats } from '../config';
import { MATERIALS, MATERIAL_IDS, type MaterialId } from '../data/crafting';
import { RARITIES, WEAPON_LABEL, type Item } from '../data/items';
import { blockedLook, canRecall, entryArrive, type PortalSave } from '../systems/travel';
import { blockedAdvice, UNLOCK_NEWS, type BossFlag } from '../systems/journal';
import { shopNews } from '../data/shop';
import { GATES, MAPS, NPC_CHARS, SOLID, roomIndex, tileAt, type MapDef, type MapId, type NpcId } from '../data/maps';
import { BigWolf } from '../entities/BigWolf';
import { Companion, type CompanionHost } from '../entities/Companion';
import { Bat, Drake, Enemy, Goblin, GoldSlime, Kobold, Skeleton, Slime, Slinger, Spirit, Toad, TreasureGoblin, Witch, Wolf } from '../entities/Enemy';
import { Dragon } from '../entities/Dragon';
import { Hydra } from '../entities/Hydra';
import { Golem } from '../entities/Golem';
import { GoblinChief, type ChiefHost } from '../entities/GoblinChief';
import { Player, type ArenaApi, type BlastSpec, type StrikeSpec } from '../entities/Player';
import { EV, type FloatKind } from '../events';
import { controls, resetControls, settings, vibrate } from '../input/controls';
import { newFx, type Fx } from '../fx/fx';
import { addItem, addMasteryKill, build, codexKill, gainExp, INVENTORY_MAX, lastEmberGain, perks, persist, POTION_MAX, run, skillFx, stashItem, stats, weaponType } from '../state/game';
import { AXE, SWORD_CAP_CRIT } from '../config';
import { POWER_BY_ID, POWER_FX } from '../data/powers';
import { SET_BY_ID, SET_DROP_CHANCE, SET_OF_BASE, SET_OF_BOSS, type SetId } from '../data/sets';
import { gemColor, gemName, returnGems, rollGem, type GemSource } from '../systems/gems';
import { unlockAt } from '../systems/growth';
import { emberLeft } from '../systems/ember';
import { AWAKEN_LEVEL, awakenedBoss, awakenedExp, awakenScale, isRift, onBossKill, riftStage, sealedChance, type BossId } from '../systems/awaken';
import { earnedTitles, titleName } from '../systems/titles';
import { bossStats, deepLevel, levelGap, zoneScale } from '../systems/levels';
import { itemFrame, LOOT_ORDER } from '../ui/icons';
import { parseRune, rewardsBetween, rollRune, runeName } from '../systems/techs';
import { RUNES, SIG_OF_SET, SIG_STAGE, TECHS } from '../data/techs';
import { AWK_MULT, BASE_BY_ID } from '../data/items';
import { pointsTotal } from '../systems/skills';
import { addMaterials } from '../systems/crafting';
import { generateDungeon, generateRift } from '../systems/dungeonGen';
import { computeDamage, inSector, nearest } from '../systems/combat';
import { itemName, sellPrice } from '../systems/items';
import { COMBO_MILESTONES, COMBO_WINDOW_MS, comboExpBonus, comboMilestoneGold } from '../systems/growth';
import { activeCombos, gearBonus, healAmount, mercDamage, mercInterval, mercSkillCooldown, mercSkillReady } from '../systems/mercs';
import type { ComboId, MercId } from '../data/mercs';
import { expToNext as expToNextOf } from '../systems/progression';
import { makeItem, rollDrop, seededRng, PITY_MAX, type Drop, type DropTable } from '../systems/loot';
import { lpcReady, LpcWorld } from './lpc';
import { ui } from '../ui/ui';
import { fillQuests, questProgress, questTitle, type QuestEvent } from '../systems/quests';
import { bossRankLabel, bossRankReward, bossRankScale, rankDown, rankOf, rankUp } from '../systems/bossRank';
import { DARKNESS, Darkness, type LightSpot } from './fx';
import { auxUnlockedBetween } from '../data/aux';

export interface WorldStart {
  map: MapId;
  arrive: string;
  intro?: boolean;
  /** 시련의 굴 층 */
  depth?: number;
  /** 귀환 문으로 돌아올 때 설 자리 */
  pos?: { x: number; y: number };
}

interface Pickup {
  img: Phaser.GameObjects.Image;
  glow?: Phaser.GameObjects.Image;
  kind: 'gold' | 'potion' | 'item' | 'mat' | 'gem';
  amount: number;
  item?: Item;
  mat?: MaterialId;
  gem?: string;
  readyAt: number;
  warned?: boolean;
  /** 희귀 이상 아이템의 빛기둥 */
  beam?: Phaser.GameObjects.Image;
}

interface Gate {
  zones: Phaser.GameObjects.Zone[];
  images: Phaser.GameObjects.Image[];
  open: boolean;
}

const CAM_PAD = { top: 24, bottom: 80 };

/** 시련의 굴 한 층을 새로 만든다 */
export function makeDeepMap(depth: number, rng: () => number = Math.random): MapDef {
  const rift = isRift(depth);
  return {
    id: 'deep',
    name: rift ? `봉인의 균열 · 지하 ${depth}층` : `시련의 굴 지하 ${depth}층`,
    level: rift ? `보스 각성 ${riftStage(depth)}단계급` : `몬스터 Lv ${deepLevel(depth)}`,
    ...(rift ? { rift: true } : {}),
    art: 'lpc',
    bg: 0x000000,
    floor: 'w',
    tier: deepDropTier(depth),
    depth,
    exits: {
      '^': { to: 'field', arrive: 'c' },
      '>': { to: 'deep', arrive: 'a', depth: depth + 1 },
      Z: { to: 'town', arrive: 'a' },
    },
    rows: rift ? generateRift(rng).rows : generateDungeon(depth, rng).rows,
  };
}

/** 지도 글자 → 보스 */
const BOSS_CHARS: Record<string, BossId> = { C: 'chief', A: 'bigwolf', L: 'golem', V: 'hydra', D: 'dragon' };

type NormalKind = 'slime' | 'goblin' | 'bat' | 'wolf' | 'slinger' | 'skeleton' | 'kobold' | 'toad' | 'witch' | 'spirit' | 'drake';

interface Pool {
  x: number;
  y: number;
  r: number;
  until: number;
  atk: number;
  gfx: Phaser.GameObjects.Image;
}

interface Trap {
  img: Phaser.GameObjects.Image;
  /** 가시(x) 또는 분화구(*) */
  vent: boolean;
  x: number;
  y: number;
  phase: number;
  hitCycle: number;
}

/** 귀환 주문 시간 */
const RECALL_MS = 1500;
const entryArriveOf = (id: MapId) => (id === 'deep' ? 'a' : entryArrive(id));

const NPC_NAMES: Record<NpcId, string> = { merchant: '상인 브람', smith: '대장장이 고른', elder: '촌장 에드릭', captain: '용병대장 하르크', waypoint: '길잡이 돌', board: '의뢰 게시판' };

/**
 * 지도 하나 (요새·초원·던전). 지도를 옮길 때마다 이 장면을 다시 시작한다.
 */
export class WorldScene extends Phaser.Scene implements ArenaApi, ChiefHost {
  player!: Player;
  map!: MapDef;
  boss: Enemy | null = null;
  /** 연속 처치 (HUD가 읽는다) */
  combo = 0;
  comboUntil = 0;
  /** 지도에 들어올 때마다 1씩 (HUD가 지역 이름을 띄우는 신호) */
  entryCount = 0;
  private startInfo!: WorldStart;
  private enemies!: Phaser.Physics.Arcade.Group;
  private solids!: Phaser.Physics.Arcade.StaticGroup;
  private gates = new Map<string, Gate>();
  private roomAlive: number[] = [];
  private npcs: { id: NpcId; sprite: Phaser.GameObjects.Sprite }[] = [];
  private traps: Trap[] = [];
  private pools: Pool[] = [];
  private poisonTickAt = 0;
  private fog: Phaser.GameObjects.Image | null = null;
  /** 새 그림 지도의 배경 (예전 그림 지도면 null) */
  private lpc: LpcWorld | null = null;
  private companions: Companion[] = [];
  private combos = new Set<ComboId>();
  private comboWeapon = '';
  private pickups: Pickup[] = [];
  private portal: { x: number; y: number; gfx: Phaser.GameObjects.Ellipse } | null = null;
  /** 요새의 귀환 문 (떠났던 자리로) */
  private returnGate: { x: number; y: number; dest: PortalSave } | null = null;
  /** 귀환 주문 시전 중 */
  private recall: { until: number; hp: number; fx: Phaser.GameObjects.Ellipse } | null = null;
  private chests: { x: number; y: number; img: Phaser.GameObjects.Image; open: boolean }[] = [];
  /** 막힌 출구 (가까이 가면 말풍선) */
  private blocked: { to: MapId; requires: BossFlag; cells: { x: number; y: number }[]; cx: number; top: number; near: boolean; bubble: Phaser.GameObjects.Text | null }[] = [];
  private lockWarnedAt = 0;
  private hitStopUntil = 0;
  fx!: Fx;
  /** 지속 피해 (불씨·맹독) */
  private dots: { e: Enemy; kind: 'fire' | 'poison' | 'bleed'; until: number; next: number; perTick: number }[] = [];
  /** 불꽃 발자국 */
  private fires: { x: number; y: number; until: number; next: number; img: Phaser.GameObjects.Image }[] = [];
  private leechAcc = 0;
  /** 이 지도에 나오는 보통 몬스터 종류 (무리 습격에 쓴다) */
  private mapKinds: NormalKind[] = [];
  /** 몬스터 무리 습격 */
  private hordeAt = 0;
  private horde: { wave: number; left: Set<Enemy>; nextWaveAt: number } | null = null;
  private darkness: Darkness | null = null;
  /** 움직이지 않는 빛 (횃불·용암·분화구·문) */
  private staticLights: (LightSpot & { flicker?: boolean })[] = [];
  private lightList: LightSpot[] = [];
  private kbOwnsMove = false;
  private leaving = false;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;

  constructor() {
    super('world');
  }

  init(data: Partial<WorldStart>) {
    this.startInfo = { map: data?.map ?? 'town', arrive: data?.arrive ?? 'a', intro: data?.intro, depth: data?.depth, pos: data?.pos };
  }

  create() {
    // 장면을 다시 시작해도 같은 객체를 쓰므로 모두 초기화
    this.gates = new Map();
    this.roomAlive = [];
    this.npcs = [];
    this.traps = [];
    this.pools = [];
    this.poisonTickAt = 0;
    this.fog = null;
    this.lpc = null;
    this.companions = [];
    this.combos = new Set();
    this.comboWeapon = '';
    this.pickups = [];
    this.chests = [];
    this.blocked = [];
    this.portal = null;
    this.returnGate = null;
    this.recall = null;
    this.boss = null;
    this.combo = 0;
    this.comboUntil = 0;
    this.leaving = false;
    this.hitStopUntil = 0;
    this.dots = [];
    this.fires = [];
    this.leechAcc = 0;
    this.mapKinds = [];
    this.hordeAt = 0;
    this.horde = null;
    this.darkness = null;
    this.staticLights = [];
    resetControls();
    controls.interact = null;

    const id = this.startInfo.map;
    this.map = id === 'deep' ? makeDeepMap(this.startInfo.depth ?? 1) : MAPS[id];
    run.zoneLv = this.map.safe ? 0 : this.tierScale().level;
    run.elevated = false;
    this.solids = this.physics.add.staticGroup();
    this.enemies = this.physics.add.group();

    let arrival = this.buildMap();
    const pos = this.startInfo.pos;
    if (pos && !this.map.depth) {
      // 떠났던 칸의 가운데에 선다 (막힌 칸이면 가까운 빈 칸)
      const tx = Math.floor(pos.x / TILE);
      const ty = Math.floor(pos.y / TILE);
      const ok = (cx: number, cy: number) => {
        const ch = tileAt(this.map, cx, cy);
        return !!ch && !SOLID.has(ch) && !this.map.exits[ch];
      };
      search: for (let r = 0; r <= 3; r++) {
        for (let dy = -r; dy <= r; dy++) {
          for (let dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r || !ok(tx + dx, ty + dy)) continue;
            arrival = { x: (tx + dx) * TILE + TILE / 2, y: (ty + dy) * TILE + TILE / 2 };
            break search;
          }
        }
      }
    }
    this.player = new Player(this, arrival.x, arrival.y, this);
    this.spawnMarkers();
    this.markExits();
    this.spawnCompanion();
    if (this.map.fog) this.fog = this.add.image(arrival.x, arrival.y, 'fog').setDepth(9500).setScale(8).setAlpha(FOG.alpha);
    this.fx = newFx(this);
    this.fx.ambient(this.map.depth ? 'deep' : this.map.id);

    this.physics.add.collider(this.player, this.solids);
    this.physics.add.collider(this.enemies, this.solids);
    this.physics.add.collider(this.enemies, this.enemies);

    // 카메라
    // 위·아래로 여유를 둬서 지도 끝에서도 캐릭터가 버튼에 가려지지 않게
    const cam = this.cameras.main;
    // 요새 · 초소 지하는 성문과 계단이 상태창에 가리지 않게 위쪽을 더 보여 준다
    const padTop = ['town', 'dungeon', 'forest', 'mine', 'quarry', 'swamp', 'lair', 'volcano', 'peak', 'deep'].includes(this.map.id) && lpcReady(this) ? 46 : CAM_PAD.top;
    cam.setBounds(0, -padTop, this.map.rows[0].length * TILE, this.map.rows.length * TILE + padTop + CAM_PAD.bottom);
    cam.setBackgroundColor(this.map.bg ?? (this.map.floor === 'w' ? 0x2a1618 : 0x2d4a2b));
    cam.startFollow(this.player, true, 0.15, 0.15);
    cam.setRoundPixels(true);
    this.fitCamera();
    this.scale.on('resize', this.fitCamera, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.fitCamera, this));
    cam.fadeIn(320, 0, 0, 0);
    // 효과 줄이기: 화면 흔들림을 약하게 (한 번만 감싼다)
    const c = cam as Phaser.Cameras.Scene2D.Camera & { softShake?: boolean };
    if (!c.softShake) {
      c.softShake = true;
      const orig = cam.shake.bind(cam);
      cam.shake = ((ms: number, intensity?: number | Phaser.Math.Vector2, ...rest: unknown[]) =>
        settings.lowFx ? orig(ms * 0.6, typeof intensity === 'number' ? intensity * 0.3 : intensity, ...(rest as [])) : orig(ms, intensity, ...(rest as []))) as typeof cam.shake;
    }
    // 어두운 곳의 조명 (새 그림 지역은 자기 조명이 따로 있다)
    const dark = this.lpc || settings.lowFx ? undefined : DARKNESS[this.map.id];
    if (dark) this.darkness = new Darkness(this, this.map.rows[0].length * TILE, this.map.rows.length * TILE, dark);
    this.events.once('shutdown', () => this.darkness?.destroy());

    this.setupKeyboard();
    if (!this.scene.isActive('hud')) this.scene.launch('hud');

    // 지도별 처리
    if (this.map.safe) {
      const wasHurt = run.hp < stats().maxHp;
      run.hp = stats().maxHp;
      if (wasHurt && !this.startInfo.intro) ui.toast('요새에서 쉬어 체력을 회복했습니다');
    }
    ui.onTravel = (to, arrive, depth) => this.travel(to, arrive, depth);
    if (this.map.id !== 'town' && this.map.id !== 'deep' && !run.save.visited.includes(this.map.id)) {
      run.save.visited.push(this.map.id);
      if (run.save.visited.length > 1) this.time.delayedCall(1600, () => ui.toast(`🗿 길잡이 돌에 새 지역이 새겨졌습니다: ${this.map.name}`, 'good'));
    }
    if (pos && run.save.portal) run.save.portal = null;
    if (this.map.id === 'town') this.spawnReturnGate();
    if (this.map.id === 'forest' && !run.save.flags.forestVisited) {
      run.save.flags.forestVisited = true;
      this.time.delayedCall(800, () => ui.toast('늑대는 무리 지어 둘러쌉니다. 한 마리씩 달려드는 순간(직선 예고)을 노려 구르세요', 'warn'));
    }
    if (this.map.id === 'mine' && !run.save.flags.mineVisited) {
      run.save.flags.mineVisited = true;
      this.time.delayedCall(800, () => ui.toast('해골은 쓰러져도 다시 일어납니다. 뼈 무더기를 연속 공격 마지막 타·기술로 부수세요', 'warn'));
      this.time.delayedCall(4200, () => ui.toast('바닥의 가시 함정은 붉게 깜빡인 뒤 솟아오릅니다'));
    }
    if (this.map.id === 'swamp' && !run.save.flags.swampVisited) {
      run.save.flags.swampVisited = true;
      this.time.delayedCall(800, () => ui.toast('짙은 안개로 멀리 보이지 않습니다. 초록 독 웅덩이는 밟으면 계속 아픕니다', 'warn'));
      this.time.delayedCall(4400, () => ui.toast('늪 마녀는 붙으면 순간이동합니다. 마녀가 마법 지팡이를 갖고 있다는 소문이…'));
    }
    if (this.map.id === 'volcano' && !run.save.flags.volcanoVisited) {
      run.save.flags.volcanoVisited = true;
      this.time.delayedCall(800, () => ui.toast('용암은 건널 수 없습니다. 분화구가 붉게 달아오르면 곧 불기둥이 솟습니다', 'warn'));
    }
    if (this.map.id === 'peak') this.time.delayedCall(900, () => ui.toast('드래곤이 불을 뿜고 나면 목의 열기 배출구가 드러납니다. 그때가 기회입니다', 'warn'));
    if (this.map.id === 'lair') this.time.delayedCall(900, () => ui.toast('히드라가 진흙에서 솟아오른 직후, 머리가 땅에 박혀 무방비가 됩니다', 'warn'));
    if (this.map.id === 'quarry') this.time.delayedCall(900, () => ui.toast('골렘이 땅을 내리친 직후, 가슴의 심장석을 노리세요', 'warn'));
    this.maybeGoldSlime();
    this.maybeTreasureGoblin();
    this.scheduleHorde();
    if (run.save.quests.list.length === 0) fillQuests(run.save.quests, run.save.flags, Math.random);
    this.announceBossRank();
    if (this.map.id === 'dungeon' && !run.save.flags.dungeonVisited) {
      run.save.flags.dungeonVisited = true;
      this.time.delayedCall(700, () => ui.toast('철창 너머로 가려면 방의 몬스터를 모두 쓰러뜨리세요'));
    }
    if (this.map.depth) {
      if (this.map.depth > run.save.deepest) {
        const titles = earnedTitles(run.save);
        run.save.deepest = this.map.depth;
        this.newTitles(titles, 2500);
        if (this.map.depth > 1) this.time.delayedCall(700, () => ui.toast(`최고 기록: 지하 ${this.map.depth}층`, 'good'));
      }
      if (this.map.depth === 1) this.time.delayedCall(900, () => ui.toast('들어올 때마다 모양이 바뀝니다. 계단(▼)은 더 깊이, 푸른 문은 요새로'));
    }
    persist();
    this.entryCount++;

    if (this.startInfo.intro) this.time.delayedCall(400, () => this.playIntro());
    if (run.save.migrated) {
      const text = run.save.migrated;
      run.save.migrated = '';
      persist();
      this.time.delayedCall(500, () => ui.dialog({ title: '업데이트 안내', text, choices: [{ label: '확인', action: () => {} }] }));
    }
    // 지역 레벨 안내: 내 레벨보다 높은 곳에 들어오면 알려 준다
    if (run.zoneLv > 0 && !run.elevated) {
      const d = run.zoneLv - run.save.level;
      if (d >= 3) this.time.delayedCall(900, () => ui.toast(`${this.map.name} · 몬스터 Lv ${run.zoneLv} (나보다 ${d} 높음: 주는 피해 −${Math.round((1 - levelGap(run.save.level, run.zoneLv).dealt) * 100)}%)`, 'warn'));
      else if (d <= -6) this.time.delayedCall(900, () => ui.toast(`${this.map.name} · 몬스터 Lv ${run.zoneLv} (너무 쉬운 곳: 경험치 ${Math.round(levelGap(run.save.level, run.zoneLv).exp * 100)}%)`));
    }
  }

  private fitCamera() {
    const cam = this.cameras.main;
    cam.setSize(this.scale.width, this.scale.height);
    // 지도가 화면보다 작으면 조금 더 확대해서 빈 곳이 안 보이게
    const mapH = this.map.rows.length * TILE + CAM_PAD.top + CAM_PAD.bottom;
    const mapW = this.map.rows[0].length * TILE;
    const cover = Math.max(this.scale.height / mapH, this.scale.width / mapW);
    const zoom = Math.max(this.scale.width / (TILE * VIEW_TILES_WIDE), cover);
    // 새 그림은 정수 배로 맞춰야 점이 고르게 보인다
    const whole = Math.round(zoom) >= cover ? Math.round(zoom) : Math.ceil(zoom);
    cam.setZoom(this.lpc ? Math.max(1, whole) : zoom);
  }

  // ---------------------------------------------------------------------------
  // 지도 만들기
  // ---------------------------------------------------------------------------

  /** 바닥을 한 장의 그림(RenderTexture)으로 굽고, 막힌 칸에 충돌 상자를 만든다. 도착 위치를 돌려준다 */
  private buildMap(): { x: number; y: number } {
    const m = this.map;
    const H = m.rows.length;
    const W = m.rows[0].length;
    this.physics.world.setBounds(0, 0, W * TILE, H * TILE);
    const rt = this.add.renderTexture(0, 0, W * TILE, H * TILE).setOrigin(0, 0).setDepth(0);
    const rnd = seededRng(m.id.length * 977 + H * 31 + W);
    const floorKey = () => (m.floor === 'w' ? (rnd() < 0.3 ? 'stone1' : 'stone0') : rnd() < 0.08 ? 'flowers' : `grass${Math.floor(rnd() * 3)}`);
    let arrival = { x: (W * TILE) / 2, y: (H * TILE) / 2 };

    rt.beginDraw();
    // 1단계: 바닥
    for (let ty = 0; ty < H; ty++) {
      for (let tx = 0; tx < W; tx++) {
        const ch = m.rows[ty][tx];
        const px = tx * TILE;
        const py = ty * TILE;
        let key: string;
        if (ch === ',') key = 'flowers';
        else if (ch === ':') key = rnd() < 0.15 ? 'dirt2' : 'dirt';
        else if (ch === '=') key = 'bridge';
        else if (ch === '~') key = `water${(tx + ty) % 2}`;
        else if (ch === '&') key = `lava${(tx * 3 + ty) % 2}`;
        else if (ch === '#') key = 'wall';
        else if (ch === 'X') key = tileAt(m, tx, ty + 1) === 'X' ? 'dwall-top' : 'dwall-face';
        else if (ch === 'H') key = this.houseKey(tx, ty);
        else if (ch === 'O' || ch === 'Q') key = 'cave';
        else if (ch === '>') key = 'stairs-down';
        else if (ch === 'Z') key = floorKey();
        else if (m.exits[ch]) key = m.floor === 'w' ? 'stairs' : 'dirt';
        else key = floorKey();
        rt.batchDrawFrame(key, undefined, px, py);
        if (ch === this.startInfo.arrive) arrival = { x: px + TILE / 2, y: py + TILE * 0.7 };
      }
    }
    // 2단계: 바닥 위 물건
    for (let ty = 0; ty < H; ty++) {
      for (let tx = 0; tx < W; tx++) {
        const ch = m.rows[ty][tx];
        const px = tx * TILE;
        const py = ty * TILE;
        if (ch === 'R') rt.batchDrawFrame('rock', undefined, px, py);
        else if (ch === 'B') rt.batchDrawFrame('bush', undefined, px, py);
        else if (ch === 'F') rt.batchDrawFrame('fence', undefined, px, py);
        else if (ch === 'P') rt.batchDrawFrame('pillar', undefined, px, py);
        else if (ch === 'W') rt.batchDrawFrame('well', undefined, px, py);
        else if (ch === 'r') rt.batchDrawFrame('rail-v', undefined, px, py);
        else if (ch === 'h') rt.batchDrawFrame('rail-h', undefined, px, py);
        else if (ch === '%') rt.batchDrawFrame('poison', undefined, px, py);
      }
    }
    // 3단계: 바닥 장식 (풀포기·자갈·금 간 돌…) + 벽 아래 그늘 → 같은 타일이 반복돼 보이지 않게
    const decor = this.decorKeys();
    for (let ty = 0; ty < H; ty++) {
      for (let tx = 0; tx < W; tx++) {
        const ch = m.rows[ty][tx];
        if (SOLID.has(ch) || ch === '~' || ch === '&' || ch === '=' || ch === '%' || m.exits[ch]) continue;
        const px = tx * TILE;
        const py = ty * TILE;
        if (rnd() < 0.13) {
          const d = decor[Math.floor(rnd() * decor.length)];
          rt.batchDrawFrame(d.key, undefined, px, py, d.alpha);
        }
        const up = tileAt(m, tx, ty - 1);
        if (up && SOLID.has(up) && up !== '~' && up !== '&') rt.batchDrawFrame('ao-top', undefined, px, py);
        const left = tileAt(m, tx - 1, ty);
        if (left && (left === '#' || left === 'X' || left === 'H')) rt.batchDrawFrame('ao-left', undefined, px, py);
        const right = tileAt(m, tx + 1, ty);
        if (right && (right === '#' || right === 'X' || right === 'H')) rt.batchDrawFrame('ao-right', undefined, px + TILE - 4, py);
      }
    }
    rt.endDraw();
    if (m.tint) rt.setTint(m.tint);
    if (m.art === 'lpc' && lpcReady(this)) {
      rt.setVisible(false);
      this.lpc = new LpcWorld(this, m);
    }

    // 가시 함정 (칸마다 박자를 조금씩 어긋나게)
    for (let ty = 0; ty < H; ty++) {
      for (let tx = 0; tx < W; tx++) {
        const tc = m.rows[ty][tx];
        if (tc !== 'x' && tc !== '*') continue;
        const vent = tc === '*';
        const cyc = vent ? VENT.cycleMs : TRAP.cycleMs;
        const img = this.add.image(tx * TILE, ty * TILE, `${this.lpc ? 'lpc-' : ''}${vent ? 'vent' : 'spike'}-down`).setOrigin(0, 0).setDepth(1.2);
        if (this.lpc) img.setScale(0.5);
        this.traps.push({ img, vent, x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2, phase: ((tx * 5 + ty * 3) % 4) * (cyc / 4), hitCycle: -1 });
      }
    }

    // 요새로 가는 푸른 문
    for (let ty = 0; ty < H; ty++) {
      for (let tx = 0; tx < W; tx++) {
        if (m.rows[ty][tx] !== 'Z') continue;
        const gfx = this.add.ellipse(tx * TILE + 8, ty * TILE + 10, 14, 7, 0x5ab0ff, 0.75).setDepth(1.5);
        this.tweens.add({ targets: gfx, alpha: 0.4, scaleX: 1.15, yoyo: true, repeat: -1, duration: 700 });
      }
    }

    // 빛: 푸른 문 · 용암 · 분화구 · 던전 벽 횃불 (어두운 지역에서 어둠을 지운다)
    const dark = !this.lpc && !settings.lowFx && !!DARKNESS[m.id];
    for (let ty = 0; ty < H; ty++) {
      for (let tx = 0; tx < W; tx++) {
        const ch = m.rows[ty][tx];
        const cx = tx * TILE + TILE / 2;
        const cy = ty * TILE + TILE / 2;
        if (ch === 'Z') this.staticLights.push({ x: cx, y: cy, r: 26 });
        else if (ch === '&' && (tx + ty) % 2 === 0) this.staticLights.push({ x: cx, y: cy, r: 22, flicker: true });
        else if (ch === '*') this.staticLights.push({ x: cx, y: cy, r: 18, flicker: true });
        else if (dark && ch === 'X' && tileAt(m, tx, ty + 1) !== 'X' && tileAt(m, tx, ty + 1) !== undefined && (tx * 7 + ty * 3) % 5 === 0) {
          // 벽 앞면에 횃불
          const below = tileAt(m, tx, ty + 1)!;
          if (SOLID.has(below)) continue;
          const torch = this.add.image(cx, ty * TILE + 9, 'torch').setDepth(ty * TILE + TILE + 0.5);
          this.time.addEvent({ delay: 160 + ((tx * 13) % 7) * 20, loop: true, callback: () => torch.setTexture(torch.texture.key === 'torch' ? 'torch-w' : 'torch') });
          const glow = this.add.image(cx, ty * TILE + 6, 'glow').setTint(0xff9a40).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.55).setScale(1.1).setDepth(ty * TILE + TILE + 0.6);
          this.tweens.add({ targets: glow, alpha: 0.3, scale: 0.95, yoyo: true, repeat: -1, duration: 260 + (tx % 5) * 40 });
          this.staticLights.push({ x: cx, y: ty * TILE + 12, r: 46, flicker: true });
        }
      }
    }

    // 나무: 위로 솟아 있어서 따로 (플레이어가 뒤로 가려질 수 있게)
    for (let ty = 0; ty < H; ty++) {
      for (let tx = 0; tx < W; tx++) {
        if (this.lpc || m.rows[ty][tx] !== 'T') continue;
        const bottom = ty * TILE + TILE;
        const key = (tx * 7 + ty * 13) % 5 === 0 ? 'tree2' : 'tree';
        const tree = this.add.image(tx * TILE + TILE / 2, bottom, key).setOrigin(0.5, 1).setDepth(bottom);
        if (m.tint) tree.setTint(m.tint);
        // 바깥쪽 나무에만 그림자 (숲 안쪽은 겹쳐서 지저분해진다)
        const ring = ['T', '#'].includes(tileAt(m, tx, ty + 1) ?? '#');
        if (!ring) this.add.image(tx * TILE + TILE / 2 + 2, bottom - 1, 'shadow').setScale(1.5, 1.3).setDepth(1);
      }
    }

    // 충돌: 막힌 칸을 가로로 이어 붙여 상자 수를 줄인다
    for (let ty = 0; ty < H; ty++) {
      let start = -1;
      for (let tx = 0; tx <= W; tx++) {
        const solid = tx < W && SOLID.has(m.rows[ty][tx]);
        if (solid && start < 0) start = tx;
        if (!solid && start >= 0) {
          this.addSolid(start * TILE, ty * TILE, (tx - start) * TILE, TILE);
          start = -1;
        }
      }
    }

    // 철창
    for (const g of GATES) {
      const gate: Gate = { zones: [], images: [], open: false };
      for (let ty = 0; ty < H; ty++) {
        for (let tx = 0; tx < W; tx++) {
          if (m.rows[ty][tx] !== g) continue;
          gate.zones.push(this.addSolid(tx * TILE, ty * TILE, TILE, TILE));
          const bars = this.lpc ? this.add.image(tx * TILE, (ty + 1) * TILE, 'lpc-dungeon', 'bars').setOrigin(0, 1).setScale(0.5) : this.add.image(tx * TILE, ty * TILE, 'gate').setOrigin(0, 0);
          gate.images.push(bars.setDepth(ty * TILE + TILE));
        }
      }
      if (gate.zones.length) this.gates.set(g, gate);
    }
    return arrival;
  }

  /** 집 칸: 맨 윗줄 지붕 / 가운데 지붕 / 앞벽(가운데는 문, 사이사이 창문) */
  private houseKey(tx: number, ty: number): string {
    const m = this.map;
    let l = tx;
    let r = tx;
    while (tileAt(m, l - 1, ty) === 'H') l--;
    while (tileAt(m, r + 1, ty) === 'H') r++;
    const pos = tx === l ? 'l' : tx === r ? 'r' : 'm';
    if (tileAt(m, tx, ty + 1) !== 'H') {
      if (tx === Math.floor((l + r) / 2)) return 'house-door';
      if (pos === 'm') return 'house-window';
      return `hwall-${pos}`;
    }
    return tileAt(m, tx, ty - 1) === 'H' ? `roof2-${pos}` : `roof-${pos}`;
  }

  /** 지역에 맞는 바닥 장식 */
  private decorKeys(): { key: string; alpha: number }[] {
    const id = this.map.id;
    if (this.map.floor === 'w') {
      const base = [
        { key: 'dec-crack', alpha: 0.35 },
        { key: 'dec-pebbles', alpha: 0.9 },
      ];
      if (id === 'mine' || id === 'quarry' || id === 'deep' || id === 'den') base.push({ key: 'dec-bones', alpha: 0.85 });
      if (id === 'lair') base.push({ key: 'dec-moss', alpha: 0.9 });
      return base;
    }
    if (id === 'forest') return [{ key: 'dec-leaves', alpha: 0.9 }, { key: 'dec-tuft', alpha: 0.9 }, { key: 'dec-pebbles', alpha: 0.8 }];
    if (id === 'swamp' || id === 'lair') return [{ key: 'dec-moss', alpha: 0.9 }, { key: 'dec-tuft', alpha: 0.8 }];
    if (id === 'volcano' || id === 'peak') return [{ key: 'dec-crack', alpha: 0.45 }, { key: 'dec-pebbles', alpha: 0.9 }];
    return [{ key: 'dec-tuft', alpha: 0.95 }, { key: 'dec-tuft', alpha: 0.95 }, { key: 'dec-pebbles', alpha: 0.85 }];
  }

  private addSolid(x: number, y: number, w: number, h: number): Phaser.GameObjects.Zone {
    const z = this.add.zone(x + w / 2, y + h / 2, w, h);
    this.physics.add.existing(z, true);
    this.solids.add(z);
    return z;
  }

  /**
   * 출구를 눈에 보이게: 막힌 출구엔 장애물(가시덤불 · 잔해 · 불어난 물 · 용암),
   * 열린 바깥 출구엔 이정표 (가본 곳이면 지역 이름, 아니면 ???)
   */
  private markExits() {
    const m = this.map;
    const H = m.rows.length;
    const W = m.rows[0].length;
    const seen = new Set<string>();
    for (let ty = 0; ty < H; ty++) {
      for (let tx = 0; tx < W; tx++) {
        const ch = m.rows[ty][tx];
        const exit = m.exits[ch];
        if (!exit || seen.has(`${tx},${ty}`)) continue;
        // 같은 글자로 이어진 출구 칸을 한 묶음으로
        const cells: [number, number][] = [];
        const stack: [number, number][] = [[tx, ty]];
        seen.add(`${tx},${ty}`);
        while (stack.length) {
          const [x, y] = stack.pop()!;
          cells.push([x, y]);
          for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
            if (tileAt(m, nx, ny) !== ch || seen.has(`${nx},${ny}`)) continue;
            seen.add(`${nx},${ny}`);
            stack.push([nx, ny]);
          }
        }
        if (exit.requires && !run.save.flags[exit.requires]) this.blockExit(exit.to, exit.requires, cells);
        else if (m.floor === '.') this.signExit(exit.to, exit.depth, cells, W, H);
      }
    }
  }

  private blockExit(to: MapId, requires: BossFlag, cells: [number, number][]) {
    // 자물쇠: 지나가는 길이 아니라 "나중에 올 곳"이라는 표시
    const cx = (Math.min(...cells.map((c) => c[0])) + Math.max(...cells.map((c) => c[0])) + 1) * TILE / 2;
    const top = Math.min(...cells.map((c) => c[1])) * TILE;
    const lock = this.add
      .text(cx, top - 2, '🔒', { fontFamily: 'system-ui, sans-serif', fontSize: '12px' })
      .setOrigin(0.5, 1)
      .setResolution(6)
      .setDepth(9000);
    this.tweens.add({ targets: lock, y: lock.y - 3, yoyo: true, repeat: -1, duration: 700, ease: 'Sine.easeInOut' });
    this.blocked.push({ to, requires, cells: cells.map(([x, y]) => ({ x: x * TILE + TILE / 2, y: y * TILE + TILE / 2 })), cx, top, near: false, bubble: null });
    for (const [x, y] of cells) {
      const px = x * TILE;
      const py = y * TILE;
      if (to === 'swamp' || to === 'volcano') {
        // 바닥을 덮는 물 · 용암
        const key = to === 'swamp' ? `water${(x + y) % 2}` : `lava${(x * 3 + y) % 2}`;
        const img = this.add.image(px, py, this.lpc ? (to === 'swamp' ? 'lpc-water' : 'lpc-lava') : key).setOrigin(0, 0).setDepth(1.1);
        img.setDisplaySize(TILE, TILE);
        if (this.map.tint) img.setTint(this.map.tint);
      } else {
        const img = this.add.image(px + TILE / 2, py + TILE, this.lpc ? 'lpc-boulder' : to === 'forest' ? 'thorns' : 'rubble').setOrigin(0.5, 1).setDepth(py + TILE);
        img.setDisplaySize(TILE, TILE);
        if (this.map.tint) img.setTint(this.map.tint);
      }
    }
  }

  private signExit(to: MapId, depth: number | undefined, cells: [number, number][], W: number, H: number) {
    const xs = cells.map((c) => c[0]);
    const ys = cells.map((c) => c[1]);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const y0 = Math.min(...ys);
    const y1 = Math.max(...ys);
    const side = x0 === 0 ? 'left' : x1 === W - 1 ? 'right' : y0 === 0 ? 'top' : y1 === H - 1 ? 'bottom' : null;
    if (!side) return; // 동굴 · 계단은 그림만으로도 보인다
    const tries: [number, number][] =
      side === 'left' ? [[x1 + 1, y0 - 1], [x1 + 1, y1 + 1], [x1 + 1, y0]]
        : side === 'right' ? [[x0 - 1, y0 - 1], [x0 - 1, y1 + 1], [x0 - 1, y0]]
          : side === 'top' ? [[x0 - 1, y1 + 1], [x1 + 1, y1 + 1], [x0, y1 + 1]]
            : [[x0 - 1, y0 - 1], [x1 + 1, y0 - 1], [x0, y0 - 1]];
    const free = (cx: number, cy: number) => {
      const c = tileAt(this.map, cx, cy);
      return !SOLID.has(c) && !this.map.exits[c] && !GATES.includes(c) && !NPC_CHARS[c];
    };
    const spot = tries.find(([cx, cy]) => free(cx, cy));
    if (!spot) return;
    const known = to === 'town' || (to !== 'deep' && run.save.visited.includes(to));
    const name = to === 'deep' ? `시련의 굴 ${depth ?? 1}층` : known ? MAPS[to].name : '???';
    const arrow = { left: '←', right: '→', top: '↑', bottom: '↓' }[side];
    const sx = spot[0] * TILE + TILE / 2;
    const sy = spot[1] * TILE + TILE;
    this.add.image(sx, sy, this.lpc ? 'lpc-sign' : 'signpost').setOrigin(0.5, 1).setDepth(sy).setScale(this.lpc ? 0.5 : 1);
    this.add
      .text(sx, sy - 16, `${arrow} ${name}`, { fontFamily: 'system-ui, sans-serif', fontSize: '6px', color: known ? '#ffe9b0' : '#c9b48a', stroke: '#000000', strokeThickness: 2 })
      .setOrigin(0.5, 1)
      .setResolution(6)
      .setDepth(9000);
  }

  private spawnMarkers() {
    const m = this.map;
    for (let ty = 0; ty < m.rows.length; ty++) {
      for (let tx = 0; tx < m.rows[ty].length; tx++) {
        const ch = m.rows[ty][tx];
        if (m.exits[ch]) continue; // 출구 글자가 몬스터 글자와 겹쳐도(검은 숲의 y) 출구가 먼저
        const x = tx * TILE + TILE / 2;
        const y = ty * TILE + TILE * 0.7;
        const kinds: Record<string, NormalKind> = { s: 'slime', g: 'goblin', b: 'bat', f: 'wolf', k: 'slinger', z: 'skeleton', o: 'kobold', t: 'toad', m: 'witch', i: 'spirit', y: 'drake' };
        if (kinds[ch]) {
          if (!this.mapKinds.includes(kinds[ch])) this.mapKinds.push(kinds[ch]);
          const room = this.gates.size > 0 ? roomIndex(m, ty) : -1;
          const e = this.makeEnemy(kinds[ch], x, y, true);
          e.room = room;
          if (room >= 0) this.roomAlive[room] = (this.roomAlive[room] ?? 0) + 1;
        } else if (ch === 'G') {
          const base = this.scaled(GOBLIN.stats);
          const st = { ...base, name: ELITE.name, hp: Math.round(base.hp * ELITE.hp), atk: Math.round(base.atk * ELITE.atk), def: base.def + ELITE.def };
          const e = new Goblin(this, x, y, this, st);
          e.elite = true;
          e.setBaseTint(0xff9a8a);
          e.setTitle(ELITE.name, '#ffb0a0');
          e.aggroRange = ENEMY_AI.dungeonAggroRange;
          this.enemies.add(e);
        } else if (ch === '$') {
          const img = (this.lpc ? this.add.image(x, ty * TILE + TILE, 'lpc-forest', 'chest').setScale(0.55) : this.add.image(x, ty * TILE + TILE, 'chest')).setOrigin(0.5, 1).setDepth(ty * TILE + TILE);
          this.addSolid(tx * TILE + 2, ty * TILE + 6, TILE - 4, TILE - 6);
          this.chests.push({ x, y: ty * TILE + 10, img, open: false });
        } else if (BOSS_CHARS[ch]) {
          this.spawnBoss(BOSS_CHARS[ch], x, y);
        } else if (NPC_CHARS[ch]) {
          if (NPC_CHARS[ch] === 'captain' && !run.save.flags.wolfDefeated) continue; // 늑대를 잡으면 요새에 온다
          this.addNpc(NPC_CHARS[ch], x, ty * TILE + TILE * 0.75);
          this.addSolid(tx * TILE + 3, ty * TILE + 4, TILE - 6, TILE - 4);
        }
      }
    }
  }

  /** 보스 만들기: 원래 모습 · 각성(엔딩 뒤 고른 단계) · 균열(층에 따라) */
  private spawnBoss(id: BossId, x: number, y: number) {
    const rift = !!this.map.rift;
    const lv = rift ? riftStage(this.map.depth!) : run.save.flags.dragonDefeated ? run.save.awaken[id].pick : 0;
    const rank = rift || run.save.flags.dragonDefeated ? 0 : rankOf(run.save.bossRank, id); // 엔딩 뒤엔 각성이 대신한다
    const base = { chief: CHIEF.stats, bigwolf: BIGWOLF.stats, golem: GOLEM.stats, hydra: HYDRA.stats, dragon: DRAGON.stats }[id];
    const st = lv > 0 ? awakenedBoss(id, lv, rift ? '균열의' : '') : this.rankedBoss(bossStats(base, this.map.id), rank); // 보스 수치 = 1배 기준 × 지역 배율
    const Cls = { chief: GoblinChief, bigwolf: BigWolf, golem: Golem, hydra: Hydra, dragon: Dragon }[id];
    const boss = new Cls(this, x, y, this, st);
    boss.room = -1;
    boss.awaken = lv;
    boss.rank = rank;
    boss.rift = rift;
    boss.basePace = awakenScale(lv).pace;
    if (id === 'chief' && this.gates.has('3')) boss.aggroRange = 0; // 철창이 열리면 깨어난다
    if (lv > 0) {
      boss.setBaseTint(0xd8b0ff);
      run.zoneLv = AWAKEN_LEVEL;
      run.elevated = true;
      const sc = awakenScale(lv);
      this.time.delayedCall(700, () =>
        ui.toast(rift ? `봉인의 균열! ${st.name}이(가) 길을 막습니다. 쓰러뜨리면 창살이 열립니다 (각성 ${lv}단계급)` : `${st.name} (각성 1단계 = 드래곤 급 · 지금 체력 ×${sc.hp.toFixed(1)} · 공격 ×${sc.atk.toFixed(1)}). 단계는 촌장에게서 바꿀 수 있습니다`, 'warn'),
      );
    }
    this.boss = boss;
    this.enemies.add(boss);
  }

  /** 보스 수치: 다시 도전 단계만큼 세진다. 이름에 ★단계 */
  private rankedBoss(base: EnemyStats, rank: number): EnemyStats {
    const k = bossRankScale(rank);
    return { ...base, name: rank > 0 ? `${base.name} ${bossRankLabel(rank)}` : base.name, hp: Math.round(base.hp * k.hp), atk: Math.round(base.atk * k.atk) };
  }

  /** 보스 지도에 들어오면 지금 단계를 알려 준다 */
  private announceBossRank() {
    if (!this.boss) return;
    const rank = this.boss.rank;
    if (rank <= 0) return;
    const k = bossRankScale(rank);
    const rw = bossRankReward(rank);
    this.time.delayedCall(1800, () =>
      ui.toast(
        `다시 도전 ${bossRankLabel(rank)} · 체력 +${Math.round((k.hp - 1) * 100)}% · 공격 +${Math.round((k.atk - 1) * 100)}% · 보상 +${Math.round((rw.exp - 1) * 100)}%${rw.bonusItem === 3 ? ' · 전설 확정' : rw.bonusItem === 2 ? ' · 희귀 장비 덤' : ''}`,
        'warn',
        '#ffd27a',
      ),
    );
  }

  /** 지금 지도의 몬스터 배율 (지역 레벨 기준, systems/levels.ts) */
  private tierScale() {
    return zoneScale(this.map.id, this.map.depth ?? 0);
  }

  private scaled(base: EnemyStats): EnemyStats {
    const sc = this.tierScale();
    return { ...base, hp: Math.round(base.hp * sc.hp), atk: Math.round(base.atk * sc.atk) };
  }

  /** 보통 몬스터. canChampion 이면 낮은 확률로 강화 몬스터가 된다 */
  private makeEnemy(kind: NormalKind, x: number, y: number, canChampion = false, boost?: { hp: number; atk: number }): Enemy {
    let st = this.scaled({ slime: SLIME.stats, goblin: GOBLIN.stats, bat: BAT.stats, wolf: WOLF.stats, slinger: SLINGER.stats, skeleton: SKELETON.stats, kobold: KOBOLD.stats, toad: TOAD.stats, witch: WITCH.stats, spirit: SPIRIT.stats, drake: DRAKE.stats }[kind]);
    if (boost) st = { ...st, hp: Math.round(st.hp * boost.hp), atk: Math.round(st.atk * boost.atk) };
    const trait = canChampion && Math.random() < this.championChance() ? CHAMPION.traits[Math.floor(Math.random() * CHAMPION.traits.length)] : null;
    if (trait) {
      st = {
        ...st,
        name: `${trait.name} ${st.name}`,
        hp: Math.round(st.hp * trait.hp),
        atk: Math.round(st.atk * trait.atk),
        speed: Math.round(st.speed * trait.speed),
        knockbackTaken: st.knockbackTaken * 0.6,
      };
    }
    const Cls = { slime: Slime, goblin: Goblin, bat: Bat, wolf: Wolf, slinger: Slinger, skeleton: Skeleton, kobold: Kobold, toad: Toad, witch: Witch, spirit: Spirit, drake: Drake }[kind];
    const e = new Cls(this, x, y, this, st);
    if (this.map.floor === 'w') e.aggroRange = ENEMY_AI.dungeonAggroRange;
    if (trait) {
      e.champion = trait.name;
      e.setBaseTint(trait.tint);
      e.setTitle(st.name, '#ffd27a');
      e.setScale(1.15);
    }
    this.enemies.add(e);
    return e;
  }

  private championChance() {
    if (this.map.depth) return Math.min(0.25, 0.04 + 0.01 * this.map.depth);
    return CHAMPION.chanceByTier[this.map.tier] ?? 0;
  }

  /** 황금 슬라임: 지도에 들어올 때 낮은 확률로 어딘가에 나타난다 */
  private maybeGoldSlime() {
    const chance = GOLD_SLIME.chance[this.map.id] ?? 0;
    if (this.map.safe || Math.random() >= chance) return;
    const m = this.map;
    const spots: { x: number; y: number }[] = [];
    for (let ty = 1; ty < m.rows.length - 1; ty++) {
      for (let tx = 1; tx < m.rows[0].length - 1; tx++) {
        const ch = m.rows[ty][tx];
        if (SOLID.has(ch) || m.exits[ch] || GATES.includes(ch)) continue;
        const x = tx * TILE + TILE / 2;
        const y = ty * TILE + TILE * 0.7;
        if (Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y) > 140) spots.push({ x, y });
      }
    }
    if (!spots.length) return;
    const p = spots[Math.floor(Math.random() * spots.length)];
    const st = this.scaled(GOLD_SLIME.stats);
    const g = new GoldSlime(this, p.x, p.y, this, st);
    g.onEscape = () => ui.toast('황금 슬라임이 땅속으로 도망쳤습니다…', 'warn');
    this.enemies.add(g);
    this.time.delayedCall(1200, () => {
      sfx('goldslime');
      ui.toast('✨ 어디선가 짤랑거리는 소리가… 황금 슬라임이 나타났습니다!', 'item', '#ffd54a');
    });
  }

  /** 플레이어에게서 minDist 넘게 떨어진 빈 땅 하나 */
  private farSpot(minDist: number): { x: number; y: number } | null {
    const m = this.map;
    const spots: { x: number; y: number }[] = [];
    for (let ty = 1; ty < m.rows.length - 1; ty++) {
      for (let tx = 1; tx < m.rows[0].length - 1; tx++) {
        const ch = m.rows[ty][tx];
        if (SOLID.has(ch) || m.exits[ch] || GATES.includes(ch) || ch === '%' || ch === 'x' || ch === '*') continue;
        const x = tx * TILE + TILE / 2;
        const y = ty * TILE + TILE * 0.7;
        if (Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y) > minDist) spots.push({ x, y });
      }
    }
    return spots.length ? spots[Math.floor(Math.random() * spots.length)] : null;
  }

  /** 보물 고블린: 지도에 들어올 때 낮은 확률로. 때릴 때마다 금화, 잡으면 큰 보상 */
  private maybeTreasureGoblin() {
    const chance = TREASURE_GOB.chance[this.map.id] ?? 0;
    if (this.map.safe || this.boss || Math.random() >= chance) return;
    const p = this.farSpot(130);
    if (!p) return;
    const g = new TreasureGoblin(this, p.x, p.y, this, this.scaled(TREASURE_GOB.stats));
    let coinAt = 0;
    g.onStruck = () => {
      if (this.time.now < coinAt || !g.alive) return;
      coinAt = this.time.now + 160;
      const amount = Math.max(1, Math.round(TREASURE_GOB.coinPerHit * this.tierScale().gold * build().goldMult));
      this.spawnPickup('gold', g.x, g.y - 2, amount);
    };
    g.onEscape = () => ui.toast('보물 고블린이 금빛 문으로 사라졌습니다…', 'warn');
    this.enemies.add(g);
    this.time.delayedCall(1400, () => {
      sfx('goldslime');
      ui.toast('💰 짤랑짤랑… 자루를 멘 보물 고블린이 나타났습니다! 놓치기 전에 잡으세요', 'item', '#ffd54a');
    });
  }

  // ---------------------------------------------------------------------------
  // 몬스터 무리 습격
  // ---------------------------------------------------------------------------

  private scheduleHorde() {
    if (this.map.safe || this.boss || this.gates.size > 0 || !HORDE.maps.includes(this.map.id) || this.mapKinds.length === 0) return;
    if (Math.random() >= HORDE.chance) return;
    this.hordeAt = this.time.now + Phaser.Math.Between(HORDE.delayMs[0], HORDE.delayMs[1]);
  }

  private updateHorde(time: number) {
    if (this.hordeAt && time >= this.hordeAt && !this.horde) {
      if (this.recall || this.player.dead) {
        this.hordeAt = time + 3000;
        return;
      }
      this.hordeAt = 0;
      this.horde = { wave: 0, left: new Set(), nextWaveAt: time + 2200 };
      sfx('roar');
      this.cameras.main.shake(300, 0.005);
      ui.banner('⚔ 몬스터 무리가 몰려온다!', `${HORDE.waves}번에 걸쳐 몰려옵니다. 모두 쓰러뜨리면 보상`, '#ff9a7a');
      return;
    }
    const h = this.horde;
    if (!h || this.player.dead) return;
    for (const e of h.left) if (!e.alive) h.left.delete(e);
    if (h.left.size > 0) return;
    if (h.wave < HORDE.waves) {
      if (h.nextWaveAt === 0) {
        h.nextWaveAt = time + 1400;
        ui.toast(`${h.wave + 1}번째 무리가 옵니다!`, 'danger');
      }
      if (time < h.nextWaveAt) return;
      h.wave++;
      h.nextWaveAt = 0;
      this.spawnHordeWave(h);
      return;
    }
    this.horde = null;
    this.hordeCleared();
  }

  private spawnHordeWave(h: NonNullable<WorldScene['horde']>) {
    const n = HORDE.wave + Math.floor(Math.max(1, this.map.tier) / 2) + (h.wave - 1);
    const p = this.player;
    for (let i = 0; i < n; i++) {
      const spot = this.freeSpotNear(p.x, p.y, 55, 100);
      if (!spot) continue;
      const kind = this.mapKinds[Math.floor(Math.random() * this.mapKinds.length)];
      const portal = this.add.ellipse(spot.x, spot.y, 4, 2, 0xff5a4a, 0.6).setDepth(1.5);
      this.tweens.add({ targets: portal, width: 18, height: 8, duration: 450, ease: 'Back.easeOut' });
      // 자리를 잡아 두지 않으면 같은 프레임에 겹쳐 나온다
      const placeholder = { alive: true } as unknown as Enemy;
      h.left.add(placeholder);
      this.time.delayedCall(450 + i * 70, () => {
        portal.destroy();
        h.left.delete(placeholder);
        if (this.player.dead || this.leaving) return;
        const e = this.makeEnemy(kind, spot.x, spot.y, true);
        e.horde = true;
        e.room = -1;
        e.notice();
        h.left.add(e);
      });
    }
  }

  private hordeCleared() {
    const p = this.player;
    const b = build();
    const tier = this.map.depth ? deepDropTier(this.map.depth) : Math.max(1, this.map.tier);
    const drop = rollDrop(DROPS.chest, tier, Math.random, { itemChance: 2, luck: b.fortune * 1.5, pity: run.save.pity });
    this.trackPity(drop);
    drop.gold = Math.round(drop.gold * 2 * this.tierScale().gold * b.goldMult);
    this.spawnDrop(drop, p.x, p.y - 6, 8);
    const exp = Math.round(expToNextOf(Math.min(run.save.level, this.tierScale().level + 3)) * 0.12);
    this.floatAt(p.x, p.y - 26, `+${exp} EXP`, '#b9a6ff', 14);
    const before = run.save.level;
    if (gainExp(exp) > 0) this.levelUp(before);
    if (lastEmberGain > 0) this.emberPoint();
    this.bigMoment(0xff9a7a);
    ui.banner('⚔ 무리를 막아냈다!', '보상이 바닥에 떨어졌습니다', '#ff9a7a');
    this.questEvent({ type: 'horde' });
    persist();
  }

  // ---------------------------------------------------------------------------
  // 의뢰
  // ---------------------------------------------------------------------------

  private questEvent(ev: QuestEvent) {
    const fin = questProgress(run.save.quests, ev);
    for (const q of fin) {
      sfx('success');
      ui.toast(`📜 의뢰 완료: ${questTitle(q)} — 요새의 의뢰 게시판에서 보상을 받으세요`, 'good', '#ffe08a');
    }
    if (fin.length) persist();
  }

  private addNpc(id: NpcId, x: number, y: number) {
    const sprite = this.add.sprite(x, y, `npc-${id}`).setOrigin(0.5, 0.75).setDepth(y);
    const fresh = this.lpc?.town?.person(id, x, y) ?? false; // 새 그림이면 예전 모습은 숨긴다
    sprite.setVisible(!fresh);
    if (!fresh) this.add.image(x, y + 1, 'shadow').setDepth(1);
    this.add
      .text(x, y - (fresh ? (id === 'waypoint' || id === 'board' ? 33 : 25) : 14), NPC_NAMES[id], {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '6px',
        color: '#ffe9b0',
        stroke: '#000000',
        strokeThickness: 2,
      })
      .setOrigin(0.5, 1)
      .setResolution(6)
      .setDepth(9000);
    if (id !== 'board' && id !== 'waypoint') this.tweens.add({ targets: sprite, scaleY: 1.04, yoyo: true, repeat: -1, duration: 900 + Math.random() * 300, ease: 'Sine.easeInOut' });
    if (id === 'board') {
      // 보상을 받을 의뢰가 있으면 위에 ! 표시
      const mark = this.add.text(x, y - (fresh ? 38 : 22), '!', { fontFamily: 'system-ui, sans-serif', fontSize: '10px', color: '#ffe08a', stroke: '#000000', strokeThickness: 2 }).setOrigin(0.5, 1).setResolution(6).setDepth(9001);
      this.tweens.add({ targets: mark, y: mark.y - 3, yoyo: true, repeat: -1, duration: 500 });
      const sync = () => mark.setVisible(run.save.quests.list.some((q) => q.have >= q.need));
      sync();
      this.time.addEvent({ delay: 500, loop: true, callback: sync });
    }
    this.npcs.push({ id, sprite });
  }

  // ---------------------------------------------------------------------------
  // 입력
  // ---------------------------------------------------------------------------

  private setupKeyboard() {
    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,J,K,L,F,E,Q,R,I,SPACE,SHIFT,ESC') as Record<string, Phaser.Input.Keyboard.Key>;
    this.keys.K.on('down', () => (controls.dodgeQueued = true));
    this.keys.SHIFT.on('down', () => (controls.dodgeQueued = true));
    this.keys.L.on('down', () => (controls.skillQueued = true));
    this.keys.F.on('down', () => (controls.auxQueued = true));
    this.keys.Q.on('down', () => (controls.potionQueued = true));
    this.keys.R.on('down', () => (controls.recallQueued = true));
    this.keys.I.on('down', () => ui.openMenu());
    this.keys.ESC.on('down', () => ui.openMenu());
    const talk = () => {
      if (controls.interact) controls.interactQueued = true;
    };
    this.keys.E.on('down', talk);
    this.keys.J.on('down', talk);
    this.keys.SPACE.on('down', talk);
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
    controls.attackKey = !controls.interact && (k.J.isDown || k.SPACE.isDown);
  }

  // ---------------------------------------------------------------------------
  // 매 프레임
  // ---------------------------------------------------------------------------

  update(time: number, delta: number) {
    if (this.leaving) resetControls();
    else this.readKeyboard();

    if (this.physics.world.isPaused && time >= this.hitStopUntil) this.physics.world.resume();

    if (this.combo > 0 && time > this.comboUntil) this.combo = 0;
    this.player.tick(time, delta);
    for (const obj of this.enemies.getChildren()) (obj as Enemy).tick(time, delta, this.player);
    if (this.companions.length) {
      const w = weaponType();
      if (w !== this.comboWeapon) {
        this.comboWeapon = w;
        this.combos = new Set(activeCombos(this.companions.map((c) => c.id), w));
      }
      for (const c of this.companions) c.tick(time, delta, this.player);
    }
    this.updateTraps(time);
    this.lpc?.update(delta, this.player.x, this.player.y);
    this.updatePoison(time);
    this.updateDots(time);
    this.updateFires(time);
    this.fog?.setPosition(this.player.x, this.player.y - 4);
    this.fx.follow(this.cameras.main);
    this.updatePickups(time, delta);
    this.updateLights(time);
    if (this.leaving || this.player.dead) return;
    this.updateHorde(time);
    this.updateInteract();
    this.updateBlocked();
    this.updateRecall(time);
    this.updateChests();
    this.checkExits();
  }

  /** 어두운 지역: 빛이 있는 곳만 밝힌다 */
  private lightTick = 0;
  private updateLights(time: number) {
    if (!this.darkness || this.lightTick++ % 2) return;
    const L = this.lightList;
    L.length = 0;
    const p = this.player;
    L.push({ x: p.x, y: p.y - 4, r: p.dead ? 50 : 88 });
    for (const s of this.staticLights) L.push(s.flicker ? { x: s.x, y: s.y, r: s.r * (0.9 + 0.1 * Math.sin(time * 0.012 + s.x * 0.7)) } : s);
    for (const o of this.enemies.getChildren()) {
      const e = o as Enemy;
      if (!e.alive) continue;
      if (e === this.boss) L.push({ x: e.x, y: e.y - 6, r: 56 });
      else if (e.aggro) L.push({ x: e.x, y: e.y - 3, r: 18 });
    }
    for (const t of this.traps) if (t.vent && t.img.texture.key.endsWith('vent-up')) L.push({ x: t.x, y: t.y, r: 30 });
    for (const pk of this.pickups) if (pk.glow || pk.beam) L.push({ x: pk.img.x, y: pk.img.y, r: 14 });
    for (const f of this.fires) L.push({ x: f.x, y: f.y, r: 14 });
    if (this.portal) L.push({ x: this.portal.x, y: this.portal.y, r: 28 });
    for (const c of this.companions) L.push({ x: c.x, y: c.y - 3, r: 26 });
    this.darkness.update(L);
  }

  // ---------------------------------------------------------------------------
  // 귀환 (요새로) · 귀환 문 (떠났던 자리로)
  // ---------------------------------------------------------------------------

  /** 귀환 주문 진행도 (0~1, 시전 중이 아니면 0) — HUD 가 버튼에 그린다 */
  recallProgress(): number {
    if (!this.recall) return 0;
    return Phaser.Math.Clamp(1 - (this.recall.until - this.time.now) / RECALL_MS, 0, 1);
  }

  private updateRecall(time: number) {
    if (controls.recallQueued) {
      controls.recallQueued = false;
      if (!canRecall(this.map.id, this.map.safe)) {
        ui.toast('이미 요새 안입니다');
      } else if (!this.recall) {
        const p = this.player;
        const fx = this.add.ellipse(p.x, p.y + 2, 10, 5, 0x5ab0ff, 0.55).setDepth(p.y + 50).setStrokeStyle(1, 0xbfe2ff, 0.9);
        this.tweens.add({ targets: fx, width: 30, height: 15, duration: RECALL_MS, ease: 'Sine.easeIn' });
        p.setTint(0xbfe2ff);
        this.recall = { until: time + RECALL_MS, hp: run.hp, fx };
        sfx('recall');
        ui.toast('귀환 주문을 외웁니다… (움직이거나 맞으면 끊김)');
      }
    }
    const r = this.recall;
    if (!r) return;
    const p = this.player;
    r.fx.setPosition(p.x, p.y + 2);
    const moving = Math.hypot(controls.moveX, controls.moveY) > 0.2;
    if (moving || run.hp < r.hp) {
      r.fx.destroy();
      p.restoreTint();
      this.recall = null;
      ui.toast('귀환이 끊겼습니다', 'warn');
      return;
    }
    if (time < r.until) return;
    r.fx.destroy();
    this.recall = null;
    run.save.portal = { map: this.map.id, depth: this.map.depth, x: Math.round(p.x), y: Math.round(p.y) };
    if (!this.map.depth) delete run.save.portal.depth;
    this.cameras.main.flash(200, 120, 180, 255);
    this.travel('town', 'a');
  }

  /** 요새: 귀환한 적이 있으면 떠났던 자리로 가는 푸른 문 */
  private spawnReturnGate() {
    const dest = run.save.portal;
    if (!dest) return;
    const a = this.player;
    const x = a.x - TILE * 1.5;
    const y = a.y + TILE * 2;
    const gfx = this.add.ellipse(x, y, 20, 10, 0x5ab0ff, 0.75).setDepth(1.5);
    this.tweens.add({ targets: gfx, alpha: 0.4, scaleX: 1.15, yoyo: true, repeat: -1, duration: 700 });
    const name = dest.map === 'deep' ? `시련의 굴 지하 ${dest.depth}층` : MAPS[dest.map].name;
    this.add
      .text(x, y - 10, `↩ ${name}`, { fontFamily: 'system-ui, sans-serif', fontSize: '6px', color: '#bfe2ff', stroke: '#000000', strokeThickness: 2 })
      .setOrigin(0.5, 1)
      .setResolution(6)
      .setDepth(9000);
    this.returnGate = { x, y, dest };
  }

  private updateInteract() {
    let best: NpcId | null = null;
    let bestD = 24;
    for (const n of this.npcs) {
      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, n.sprite.x, n.sprite.y);
      if (d < bestD) {
        best = n.id;
        bestD = d;
      }
    }
    controls.interact = best;
    if (controls.interactQueued) {
      controls.interactQueued = false;
      if (best) {
        controls.attackHeld = false;
        ui.talk(best);
      }
    }
  }

  /** 막힌 출구 가까이 가면: 무엇이 막았나 → 무엇을 잡아야 열리나 → 그럼 지금은 무엇부터 */
  private updateBlocked() {
    const p = this.player;
    for (const b of this.blocked) {
      const d = Math.min(...b.cells.map((c) => Phaser.Math.Distance.Between(p.x, p.y, c.x, c.y)));
      if (!b.near && d < 64) {
        b.near = true;
        const adv = blockedAdvice(b.requires, run.save.flags, run.save.deepest);
        const t = this.add
          .text(b.cx, b.top - 12, `${blockedLook(b.to)}.\n${adv.later}\n${adv.next}\n(메뉴 → 수첩)`, {
            fontFamily: 'system-ui, sans-serif',
            fontSize: '6px',
            color: adv.isNow ? '#c8ffb0' : '#ffe9b0',
            backgroundColor: adv.isNow ? 'rgba(18,36,16,0.9)' : 'rgba(24,16,10,0.9)',
            padding: { x: 4, y: 3 },
            lineSpacing: 1,
            wordWrap: { width: 120, useAdvancedWrap: true },
          })
          .setOrigin(0.5, 1)
          .setResolution(6)
          .setDepth(9200)
          .setAlpha(0);
        // 지도 밖으로 나가지 않게
        const W = this.map.rows[0].length * TILE;
        t.x = Phaser.Math.Clamp(b.cx, t.width / 2 + 2, W - t.width / 2 - 2);
        if (t.y - t.height < 2) t.setOrigin(0.5, 0).setY(b.top + TILE + 4);
        this.tweens.add({ targets: t, alpha: 1, duration: 200 });
        b.bubble = t;
      } else if (b.near && d > 90) {
        b.near = false;
        const t = b.bubble;
        b.bubble = null;
        if (t) this.tweens.add({ targets: t, alpha: 0, duration: 250, onComplete: () => t.destroy() });
      }
    }
  }

  private updateChests() {
    const p = this.player;
    for (const c of this.chests) {
      if (c.open || Phaser.Math.Distance.Between(p.x, p.y, c.x, c.y) > 16) continue;
      c.open = true;
      if (this.lpc) c.img.setFrame('chest-open');
      else c.img.setTexture('chest-open');
      this.tweens.add({ targets: c.img, scaleY: c.img.scaleY * 1.15, yoyo: true, duration: 120 });
      vibrate(20);
      const b = build();
      const drop = rollDrop(DROPS.chest, Math.max(2, this.map.tier), Math.random, { luck: b.fortune * (b.powers.has('hunter') ? 2 : 1), pity: run.save.pity });
      this.trackPity(drop);
      drop.gold = Math.round(drop.gold * this.tierScale().gold * b.goldMult);
      this.spawnDrop(drop, c.x, c.y + 6);
      ui.toast('보물 상자를 열었습니다!', 'good');
      sfx('chest');
      this.questEvent({ type: 'chest' });
    }
  }

  private checkExits() {
    const p = this.player;
    const g = this.returnGate;
    if (g && Phaser.Math.Distance.Between(p.x, p.y, g.x, g.y) < 10) {
      const d = g.dest;
      this.returnGate = null;
      this.travel(d.map, d.map === 'deep' ? 'a' : entryArriveOf(d.map), d.depth, d.map === 'deep' ? undefined : { x: d.x, y: d.y });
      return;
    }
    if (this.portal && Phaser.Math.Distance.Between(p.x, p.y, this.portal.x, this.portal.y) < 10) {
      this.travel('town', 'a');
      return;
    }
    const ch = tileAt(this.map, Math.floor(p.x / TILE), Math.floor(p.y / TILE));
    const exit = this.map.exits[ch];
    if (!exit) return;
    if (exit.requires && !run.save.flags[exit.requires]) {
      // 보스를 잡기 전엔 막혀 있다: 왔던 쪽으로 밀어낸다
      const cx = Math.floor(p.x / TILE) * TILE + TILE / 2;
      const cy = Math.floor(p.y / TILE) * TILE + TILE / 2;
      const W = this.map.rows[0].length * TILE;
      if (cx < TILE * 2) p.x += 6;
      else if (cx > W - TILE * 2) p.x -= 6;
      else p.y += cy < TILE * 3 ? 6 : -6;
      if (this.time.now - this.lockWarnedAt > 2500) {
        this.lockWarnedAt = this.time.now;
        const adv = blockedAdvice(exit.requires, run.save.flags, run.save.deepest);
        ui.toast(`${blockedLook(exit.to)}. ${adv.later.replace('🔒 ', '')} ${adv.next}`, 'warn');
      }
      return;
    }
    this.travel(exit.to, exit.arrive, exit.depth);
  }

  travel(to: MapId, arrive: string, depth?: number, pos?: { x: number; y: number }) {
    if (this.leaving) return;
    this.leaving = true;
    this.recall?.fx.destroy();
    this.recall = null;
    ui.clearToasts();
    sfx('travel');
    resetControls();
    // 바닥에 남은 전리품은 떠나기 전에 모두 줍는다 (보스 문으로 바로 들어가도 잃지 않게)
    // 가방이 가득 차 있으면 넘치게라도 담고, 그 한계마저 넘으면 팔아서 골드로 (보석은 주머니로)
    let stashed = 0;
    let soldGold = 0;
    if (!this.player.dead) {
      for (const pk of this.pickups) {
        if (pk.kind === 'potion' && run.save.potions >= POTION_MAX) continue;
        if (pk.kind !== 'item' || !pk.item || run.save.inventory.length < INVENTORY_MAX) {
          this.collect(pk);
        } else if (stashItem(pk.item)) {
          stashed++;
          if (pk.item.rarity >= 3) run.save.stats.legendaries++;
        } else {
          returnGems(run.save.gems, pk.item);
          soldGold += sellPrice(pk.item);
        }
      }
    }
    this.pickups = [];
    run.save.gold += soldGold;
    if (stashed > 0) ui.toast(`가방이 넘쳐 장비 ${stashed}개를 더 담았습니다. 정리할 때까지 새 장비를 줍지 못합니다`, 'warn');
    if (soldGold > 0) ui.toast(`가방에 더 담을 수 없어 남은 장비를 ${soldGold} G에 팔았습니다`, 'warn');
    persist();
    const cam = this.cameras.main;
    cam.fadeOut(220, 0, 0, 0);
    cam.once('camerafadeoutcomplete', () => this.scene.restart({ map: to, arrive, depth, pos }));
  }

  // ---------------------------------------------------------------------------
  // 줍는 것들
  // ---------------------------------------------------------------------------

  private spawnPickup(kind: Pickup['kind'], x: number, y: number, amount: number, item?: Item, mat?: MaterialId, gem?: string) {
    const key = kind === 'gold' ? 'coin' : kind === 'potion' ? 'potion' : kind === 'mat' ? `mat-${mat}` : kind === 'gem' ? 'gem' : 'bag';
    // 새 그림이 있으면 화면 아이콘과 같은 그림으로 (못 불러왔으면 예전 그림 + 색 입히기)
    const art = this.textures.exists('items') && this.textures.exists('loot');
    const img = art
      ? item
        ? this.add.image(x, y, 'items', itemFrame(item.base)).setScale(0.5)
        : this.add.image(x, y, 'loot', LOOT_ORDER.indexOf(gem ?? mat ?? (kind === 'potion' ? 'potion' : 'coin'))).setScale(kind === 'gold' ? 0.3 : 0.4)
      : this.add.image(x, y, key);
    img.setDepth(y);
    let glow: Phaser.GameObjects.Image | undefined;
    if (gem) {
      const color = Phaser.Display.Color.HexStringToColor(gemColor(gem)).color;
      if (!art) img.setTint(color);
      glow = this.add.image(x, y, 'glow').setTint(color).setAlpha(0.6).setScale(0.6).setDepth(y - 0.1).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({ targets: glow, alpha: 0.2, yoyo: true, repeat: -1, duration: 500 });
    }
    if (item) {
      const color = Phaser.Display.Color.HexStringToColor(RARITIES[item.rarity].color).color;
      if (!art) img.setTint(color);
      if (item.rarity >= 1) {
        glow = this.add.image(x, y, 'glow').setTint(color).setAlpha(0.7).setDepth(y - 0.1).setBlendMode(Phaser.BlendModes.ADD);
        this.tweens.add({ targets: glow, alpha: 0.3, yoyo: true, repeat: -1, duration: 600 });
      }
    }
    const ang = Math.random() * Math.PI * 2;
    const dist = 6 + Math.random() * 12;
    const tx = x + Math.cos(ang) * dist;
    const ty = y + Math.sin(ang) * dist * 0.6;
    this.tweens.add({ targets: [img, glow].filter(Boolean), x: tx, duration: 380, ease: 'Linear' });
    this.tweens.add({ targets: [img, glow].filter(Boolean), y: { from: y, to: ty }, duration: 380, ease: 'Bounce.easeOut' });
    let beam: Phaser.GameObjects.Image | undefined;
    if (item && item.rarity >= 2) {
      // 희귀 = 파란 빛기둥, 전설 = 주황 빛기둥 + 화면 번쩍
      const color = Phaser.Display.Color.HexStringToColor(RARITIES[item.rarity].color).color;
      beam = this.add.image(tx, ty + 2, 'beam').setOrigin(0.5, 1).setTint(color).setBlendMode(Phaser.BlendModes.ADD).setDepth(9500).setScale(item.rarity >= 3 ? 1.6 : 1.1, 0);
      this.tweens.add({ targets: beam, scaleY: item.rarity >= 3 ? 1.4 : 1, duration: 420, ease: 'Back.easeOut' });
      this.tweens.add({ targets: beam, alpha: 0.55, yoyo: true, repeat: -1, duration: 500, delay: 420 });
      if (item.rarity >= 3) {
        this.legendaryMoment(tx, ty, color);
        sfx('legend');
      } else {
        vibrate(25);
        sfx('rare');
      }
    }
    this.pickups.push({ img, glow, kind, amount, item, mat, gem, readyAt: this.time.now + 450, beam });
  }

  private updatePickups(time: number, delta: number) {
    if (this.player.dead) return;
    const p = this.player;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      if (time < pk.readyAt) continue;
      const full =
        (pk.kind === 'item' && run.save.inventory.length >= INVENTORY_MAX) || (pk.kind === 'potion' && run.save.potions >= POTION_MAX);
      const d = Phaser.Math.Distance.Between(pk.img.x, pk.img.y, p.x, p.y - 3);
      if (full) {
        if (d < 12 && !pk.warned) {
          pk.warned = true;
          ui.toast(pk.kind === 'item' ? '가방이 가득 찼습니다 (메뉴에서 정리)' : '물약을 더 들 수 없습니다', 'warn');
        }
        if (d > 30) pk.warned = false;
        continue;
      }
      if (d < 7) {
        this.collect(pk);
        pk.img.destroy();
        pk.glow?.destroy();
        pk.beam?.destroy();
        this.pickups.splice(i, 1);
      } else if (d < 36) {
        const step = Math.min(d, (170 * delta) / 1000);
        const ang = Math.atan2(p.y - 3 - pk.img.y, p.x - pk.img.x);
        pk.img.x += Math.cos(ang) * step;
        pk.img.y += Math.sin(ang) * step;
        pk.glow?.setPosition(pk.img.x, pk.img.y);
        pk.beam?.setPosition(pk.img.x, pk.img.y + 2);
      }
    }
  }

  private collect(pk: Pickup) {
    const p = this.player;
    if (pk.kind === 'gold') {
      run.save.gold += pk.amount;
      sfx('coin');
      this.floatAt(p.x, p.y - 16, `+${pk.amount} G`, '#ffd54a', 13);
    } else if (pk.kind === 'mat' && pk.mat) {
      addMaterials(run.save, { [pk.mat]: pk.amount });
      sfx('item');
      this.floatAt(p.x, p.y - 16, `${MATERIALS[pk.mat].name} +${pk.amount}`, MATERIALS[pk.mat].color, 12);
    } else if (pk.kind === 'gem' && pk.gem) {
      run.save.gems[pk.gem] = (run.save.gems[pk.gem] ?? 0) + 1;
      sfx('rare');
      this.floatAt(p.x, p.y - 16, `${gemName(pk.gem)} +1`, gemColor(pk.gem), 13);
    } else if (pk.kind === 'potion') {
      run.save.potions++;
      sfx('item');
      this.floatAt(p.x, p.y - 16, '물약 +1', '#ff8a8a', 13);
    } else if (pk.item && addItem(pk.item)) {
      const r = RARITIES[pk.item.rarity];
      sfx(pk.item.rarity >= 2 ? 'rare' : 'item');
      if (pk.item.rarity >= 3) run.save.stats.legendaries++;
      const setId = SET_OF_BASE[pk.item.base];
      ui.toast(`[${r.name}] ${itemName(pk.item)} 획득${setId ? ` · 세트 「${SET_BY_ID[setId].name}」 조각` : ''}`, 'item', setId ? '#6fffd2' : r.color);
      if (pk.item.power) ui.banner(`★ ${itemName(pk.item)}`, `고유 효과 「${POWER_BY_ID[pk.item.power].name}」 — ${POWER_BY_ID[pk.item.power].desc}`, '#ffb43a');
      persist();
    }
  }

  private floatAt(x: number, y: number, text: string, color: string, size: number, kind: FloatKind = 'text') {
    const cam = this.cameras.main;
    this.game.events.emit(EV.float, (x - cam.worldView.x) * cam.zoom, (y - cam.worldView.y) * cam.zoom, text, color, size, kind);
  }

  // ---------------------------------------------------------------------------
  // ArenaApi (플레이어가 부르는 것)
  // ---------------------------------------------------------------------------

  nearestEnemy(x: number, y: number, range: number): Enemy | null {
    const alive = this.livingEnemies();
    // 뼈 무더기보다 움직이는 적을 먼저 노린다
    return nearest({ x, y }, alive.filter((e) => !e.downed), range) ?? nearest({ x, y }, alive, range);
  }

  livingEnemies(): Enemy[] {
    return this.enemies.getChildren().filter((e) => (e as Enemy).alive && !(e as Enemy).untargetable) as Enemy[];
  }

  solidAt(x: number, y: number): boolean {
    return SOLID.has(tileAt(this.map, Math.floor(x / TILE), Math.floor(y / TILE)) ?? '#');
  }

  /** 마법탄 폭발 · 서리 장판 · 충격파 */
  playerBlast(x: number, y: number, radius: number, spec: BlastSpec, only?: Enemy): number {
    let hits = 0;
    const targets = only ? [only] : this.livingEnemies();
    for (const e of targets) {
      if (!e.alive || e.untargetable) continue;
      if (spec.skip?.has(e)) continue;
      if (!only && Phaser.Math.Distance.Between(x, y, e.x, e.y) > radius + e.radius) continue;
      spec.skip?.add(e);
      this.hitEnemy(e, spec.mult, { ...spec, fromX: x, fromY: y });
      hits++;
    }
    if (hits > 0) {
      if (spec.heavy) this.hitStop(FEEL.hitStopMs);
      vibrate(FEEL.vibrateHitMs);
    }
    return hits;
  }

  playerStrike(spec: StrikeSpec): number {
    const p = this.player;
    let hits = 0;
    for (const obj of [...this.enemies.getChildren()]) {
      const e = obj as Enemy;
      if (!e.alive || e.untargetable) continue;
      if (!inSector(p, spec.angle, e, spec.reach, spec.halfAngle, e.radius)) continue;
      this.hitEnemy(e, spec.mult, { ...spec, fromX: p.x, fromY: p.y });
      hits++;
    }
    if (hits > 0) {
      this.hitStop(spec.heavy ? FEEL.heavyHitStopMs : FEEL.hitStopMs);
      vibrate(FEEL.vibrateHitMs);
      if (spec.heavy) this.cameras.main.shake(FEEL.shakeHeavy.ms, FEEL.shakeHeavy.intensity);
    }
    return hits;
  }

  /** 플레이어가 적 하나를 때림: 모든 피해 보정이 여기서 합쳐진다 */
  private hitEnemy(
    e: Enemy,
    mult: number,
    o: { heavy: boolean; knock?: number; stunMs?: number; proc?: boolean; finisher?: boolean; forceCrit?: boolean; fromX: number; fromY: number; onHit?: (e: Enemy, dmg: number) => void },
  ): number {
    const st = stats();
    const b = build();
    const pk = perks();
    const w = weaponType();
    let m = mult * (e.exposed ? e.exposeMult : 1) * b.dmgMult * levelGap(run.save.level, run.zoneLv || run.save.level).dealt * this.player.dmgBuff();
    if (b.powers.has('execute') && e.hp < e.maxHp * POWER_FX.execute.below) m *= POWER_FX.execute.mult;
    if (b.powers.has('laststand') && run.hp < st.maxHp * POWER_FX.laststand.below) m *= POWER_FX.laststand.dmg;
    if (pk.cap && w === 'axe' && e.stunned) m *= AXE.stunnedMult;
    if (e.stunned && this.mercCombo('hammer')) m *= 1.2;
    const crit = !!o.forceCrit || Math.random() < st.crit + (o.finisher ? skillFx().finisherCrit : 0);
    if (crit && pk.cap && w === 'sword') m *= SWORD_CAP_CRIT / 1.5;
    const dmg = computeDamage(st.atk, m, e.exposed ? 0 : e.stats.def, crit, Math.random());
    e.knockMult = o.knock ?? 1;
    e.takeHit(dmg, crit, Math.atan2(e.y - o.fromY, e.x - o.fromX), o.heavy);
    if (o.stunMs && e.alive) e.stun(o.stunMs);
    if (o.proc !== false) this.procs(e, dmg, crit);
    o.onHit?.(e, dmg);
    return dmg;
  }

  /** 맞힐 때 붙는 고유 효과: 흡혈 · 불씨 · 맹독 · 연쇄 번개 */
  private procs(e: Enemy, dmg: number, crit: boolean) {
    const b = build();
    if (b.powers.size === 0 && !b.poison) return;
    const st = stats();
    if (b.powers.has('leech') && !this.player.dead) {
      this.leechAcc += dmg * POWER_FX.leech.ratio;
      if (this.leechAcc >= 1) {
        const h = Math.floor(this.leechAcc);
        this.leechAcc -= h;
        this.player.hp += h;
      }
    }
    if (e.alive && b.powers.has('ignite')) this.addDot(e, 'fire', st.atk * POWER_FX.ignite.perSec * 0.5, POWER_FX.ignite.ms);
    if (e.alive && b.poison) this.addDot(e, 'poison', st.atk * 0.3 * 0.5, 3000);
    if (crit && b.powers.has('chain')) this.chainLightning(e);
  }

  /** 기술의 지속 피해 (화상 · 출혈): 초당 공격력 × perSec (0.5초마다 한 번) */
  techDot(e: Enemy, kind: 'fire' | 'bleed' | 'poison', perSec: number, ms: number) {
    this.addDot(e, kind, stats().atk * perSec * 0.5 * levelGap(run.save.level, run.zoneLv || run.save.level).dealt, ms);
  }

  enemiesNear(x: number, y: number, range: number): Enemy[] {
    return this.livingEnemies()
      .map((e) => ({ e, d: Phaser.Math.Distance.Between(x, y, e.x, e.y) }))
      .filter((o) => o.d <= range)
      .sort((a, b) => a.d - b.d)
      .map((o) => o.e);
  }

  private addDot(e: Enemy, kind: 'fire' | 'poison' | 'bleed', perTick: number, ms: number) {
    const now = this.time.now;
    const d = this.dots.find((x) => x.e === e && x.kind === kind);
    if (d) {
      d.until = now + ms;
      d.perTick = Math.max(d.perTick, perTick);
    } else {
      this.dots.push({ e, kind, until: now + ms, next: now + 500, perTick });
    }
  }

  private updateDots(time: number) {
    if (this.dots.length === 0) return;
    const mult = build().dmgMult;
    for (let i = this.dots.length - 1; i >= 0; i--) {
      const d = this.dots[i];
      if (!d.e.alive || time > d.until) {
        this.dots.splice(i, 1);
        continue;
      }
      if (time < d.next) continue;
      d.next = time + 500;
      const amount = Math.max(1, Math.round(d.perTick * mult * (100 / (100 + d.e.stats.def))));
      const color = d.kind === 'fire' ? 0xff8a3a : d.kind === 'bleed' ? 0xe04848 : 0x8ee05a;
      const p = this.add.image(d.e.x + Phaser.Math.Between(-3, 3), d.e.y - 4, 'px').setTint(color).setDepth(d.e.y + 2);
      this.tweens.add({ targets: p, y: p.y - 8, alpha: 0, duration: 380, onComplete: () => p.destroy() });
      d.e.takeDot(amount, d.kind === 'fire' ? '#ff9a50' : d.kind === 'bleed' ? '#ff6a6a' : '#9eea6a');
    }
  }

  /** 연쇄 번개: 근처 다른 적에게 튄다 */
  private chainLightning(from: Enemy) {
    const c = POWER_FX.chain;
    const others = this.livingEnemies()
      .filter((e) => e !== from && Phaser.Math.Distance.Between(e.x, e.y, from.x, from.y) <= c.range)
      .sort((a, b) => Phaser.Math.Distance.Between(a.x, a.y, from.x, from.y) - Phaser.Math.Distance.Between(b.x, b.y, from.x, from.y))
      .slice(0, c.count);
    let px = from.x;
    let py = from.y - 4;
    for (const e of others) {
      const g = this.add.graphics().setDepth(9600);
      g.lineStyle(1.5, 0xbfe6ff, 1);
      g.beginPath();
      g.moveTo(px, py);
      const tx = e.x;
      const ty = e.y - 4;
      for (let k = 1; k < 4; k++) g.lineTo(px + ((tx - px) * k) / 4 + Phaser.Math.Between(-4, 4), py + ((ty - py) * k) / 4 + Phaser.Math.Between(-4, 4));
      g.lineTo(tx, ty);
      g.strokePath();
      this.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() });
      this.hitEnemy(e, c.mult, { heavy: false, knock: 0.3, proc: false, fromX: px, fromY: py });
      px = tx;
      py = ty;
    }
    if (others.length) sfx('bolt');
  }

  /** 불꽃 발자국: 구른 자리에 잠깐 남는 불 */
  spawnFire(x: number, y: number) {
    const f = POWER_FX.flametrail;
    const img = this.add.image(x, y, 'glow').setTint(0xff6a20).setBlendMode(Phaser.BlendModes.ADD).setScale(0.55).setAlpha(0.85).setDepth(1.8);
    this.fires.push({ x, y, until: this.time.now + f.lifeMs, next: this.time.now, img });
  }

  private updateFires(time: number) {
    if (this.fires.length === 0) return;
    const f = POWER_FX.flametrail;
    for (let i = this.fires.length - 1; i >= 0; i--) {
      const fire = this.fires[i];
      if (time > fire.until) {
        fire.img.destroy();
        this.fires.splice(i, 1);
        continue;
      }
      fire.img.setAlpha(0.3 + 0.55 * ((fire.until - time) / f.lifeMs));
      if (time < fire.next) continue;
      fire.next = time + f.tickMs;
      for (const e of this.livingEnemies()) {
        if (Phaser.Math.Distance.Between(e.x, e.y, fire.x, fire.y) > f.radius + e.radius) continue;
        const amount = Math.max(1, Math.round(stats().atk * f.mult * build().dmgMult * (100 / (100 + e.stats.def))));
        e.takeDot(amount, '#ff9a50');
      }
    }
  }

  floatText(x: number, y: number, text: string, color: string, size: number) {
    this.floatAt(x, y, text, color, size);
  }

  onEnemyDot(enemy: Enemy, amount: number, color: string) {
    this.floatAt(enemy.x + Phaser.Math.Between(-4, 4), enemy.y - enemy.displayHeight, String(amount), color, 11);
  }

  private hitStop(ms: number) {
    this.hitStopUntil = Math.max(this.hitStopUntil, this.time.now + ms);
    if (!this.physics.world.isPaused) this.physics.world.pause();
  }

  onPlayerHurt(amount: number) {
    this.floatAt(this.player.x, this.player.y - 16, `-${amount}`, '#ff6b5a', 15, 'hurt');
    this.fx.burst(this.player.x, this.player.y - 5, 0xff5a4a, 7, 90);
    this.game.events.emit(EV.hurt, amount / stats().maxHp);
  }

  onPlayerHealed(amount: number) {
    this.floatAt(this.player.x, this.player.y - 16, `+${amount}`, '#7dff9a', 15);
  }

  onPlayerDead() {
    sfx('death');
    const s = run.save;
    s.stats.deaths++;
    const lost = Math.floor(s.gold * DEATH_GOLD_LOSS);
    s.gold -= lost;
    let rankNote = '';
    if (this.boss && this.boss.alive && this.boss.rank > 0) {
      const r = rankDown(s.bossRank, this.boss.kind);
      rankNote = `\n보스의 다시 도전 단계가 한 단계 내려갔습니다 (${r > 0 ? bossRankLabel(r) : '기본'}).`;
    }
    persist();
    this.time.delayedCall(900, () => {
      ui.dialog({
        title: '쓰러졌다…',
        text: `정신을 잃은 당신을 순찰병이 요새로 데려왔습니다.${lost > 0 ? `\n치료비로 ${lost} G를 냈습니다.` : ''}${rankNote}`,
        choices: [{ label: '요새에서 다시 일어나기', action: () => this.travel('town', 'a') }],
      });
    });
  }

  // ---------------------------------------------------------------------------
  // EnemyHost / ChiefHost (적이 부르는 것)
  // ---------------------------------------------------------------------------

  onEnemyDamaged(enemy: Enemy, amount: number, crit: boolean) {
    this.floatAt(enemy.x, enemy.y - (this.lpc ? enemy.headRoom : enemy.displayHeight) - 2, crit ? `${amount}!` : String(amount), crit ? '#ffd54a' : '#ffffff', crit ? 24 : 15, crit ? 'crit' : 'dmg');
  }

  onEnemyKilled(enemy: Enemy) {
    run.save.stats.kills++;
    sfx(enemy === this.boss ? 'bossDown' : 'kill');
    const codexKind = enemy.elite ? 'elite' : enemy.kind;
    if (codexKill(codexKind)) {
      this.time.delayedCall(300, () => sfx('codex'));
      this.time.delayedCall(300, () => ui.toast(`📖 도감에 새 몬스터 등록: ${enemy.elite ? '고블린 정예' : enemy.stats.name.replace(/^(단단한|흉포한|날쌘) /, '')} (공격력 +0.5%)`, 'good'));
    }
    if (enemy.room >= 0) {
      this.roomAlive[enemy.room]--;
      if (this.roomAlive[enemy.room] <= 0) this.openGate(String(enemy.room + 1));
    }

    // 연속 처치
    const now = this.time.now;
    this.combo = now <= this.comboUntil ? this.combo + 1 : 1;
    this.comboUntil = now + COMBO_WINDOW_MS;
    if (this.combo > run.save.stats.bestCombo) run.save.stats.bestCombo = this.combo;

    const sc = this.tierScale();
    const kind: DropKind = enemy.elite ? 'elite' : enemy.kind;
    const awakenLv = enemy.awaken; // 각성 · 균열 보스
    const bossTier = awakenLv > 0 ? 8 : enemy.kind === 'chief' ? 3 : enemy.kind === 'bigwolf' ? 5 : enemy.kind === 'golem' ? 6 : enemy.kind === 'hydra' ? 7 : enemy.kind === 'dragon' ? 8 : 0;
    const tier = bossTier || Math.max(1, this.map.tier);
    let table: DropTable = DROPS[kind];
    if (enemy.champion) {
      const k = CHAMPION.rewardMult;
      table = { ...table, exp: table.exp * k, gold: [table.gold[0] * k, table.gold[1] * k], itemChance: 1, minRarity: Math.max(1, table.minRarity ?? 0) as 1 };
    }
    const b = build();
    const hunter = b.powers.has('hunter');
    // 보스 다시 도전 단계: 이번 싸움의 단계로 보상을 키운다
    const rank = enemy.rank;
    const rw = bossRankReward(rank);
    const drop = rollDrop(table, tier, Math.random, {
      itemChance: (hunter ? POWER_FX.hunter.itemChance : 1) * b.fortune,
      luck: (hunter ? POWER_FX.hunter.luck : 1) * b.fortune * rw.luck,
      pity: run.save.pity,
    });
    if (rw.bonusItem) drop.items.push(makeItem(bossTier, Math.random, { minRarity: rw.bonusItem, allowBoss: true, luck: b.fortune * rw.luck }));
    if (kind === 'treasure') {
      // 보물 고블린: 장비 두 개 더
      for (let i = 0; i < 2; i++) drop.items.push(makeItem(tier, Math.random, { minRarity: 1, luck: b.fortune * 1.5 }));
    }
    this.trackPity(drop);
    if (awakenLv > 0) {
      const asc = awakenScale(awakenLv);
      // 골드는 드래곤 기준 (초반 보스도 각성하면 드래곤 급이므로)
      const dg = DROPS.dragon.gold;
      drop.gold = Math.round((dg[0] + Math.random() * (dg[1] - dg[0])) * asc.gold);
      for (let i = 0; i < asc.bonusItems; i++) drop.items.push(makeItem(8, Math.random, { minRarity: 3, allowBoss: true, luck: b.fortune }));
      if (Math.random() < sealedChance(awakenLv, enemy.rift)) {
        drop.items.push(this.setPiece('sealed', 8, b.fortune));
        this.time.delayedCall(500, () => ui.toast('봉인 수호자 세트 조각이 떨어졌습니다!', 'item', '#b48aff'));
      }
    }
    const x = enemy.x;
    const y = enemy.y;
    if (kind === 'goldslime' || kind === 'treasure') drop.gold = Math.round(drop.gold * sc.gold);
    drop.gold = Math.round(drop.gold * b.goldMult * rw.gold);
    // 보석
    const gemSrc: GemSource = bossTier || kind === 'treasure' ? 'boss' : enemy.champion || enemy.elite || kind === 'goldslime' ? 'champion' : 'normal';
    const gemTier = this.map.depth ? 2 + Math.floor(this.map.depth / 2) : tier;
    for (let i = 0; i < (bossTier ? 2 + rw.gems : 1); i++) {
      const g = rollGem(gemTier, gemSrc, Math.random, b.fortune - 1);
      if (g) this.spawnPickup('gem', x, y, 1, undefined, undefined, g);
    }
    // 기술 룬 (25레벨 지역부터: 보스 확정, 강화 몬스터 · 정예 가끔)
    if (bossTier || enemy.champion || enemy.elite) {
      const rune = rollRune(awakenLv > 0 ? AWAKEN_LEVEL + awakenLv : sc.level, bossTier ? 'boss' : 'champion', Math.random);
      if (rune) {
        run.save.techs.bag[rune] = (run.save.techs.bag[rune] ?? 0) + 1;
        this.time.delayedCall(400, () => ui.toast(`✧ ${runeName(rune)}을(를) 얻었습니다 (메뉴 → 스킬)`, 'item', RUNES[parseRune(rune)!.type].color));
      }
    }
    // 보스 세트 조각
    const setId = SET_OF_BOSS[enemy.kind];
    if (setId) {
      const firstKill = (run.save.codex.kills[enemy.kind] ?? 0) <= 1;
      if (firstKill || Math.random() < SET_DROP_CHANCE + rw.setChance) {
        const piece = this.setPiece(setId, bossTier, b.fortune);
        if (awakenLv > 0 && AWK_MULT[BASE_BY_ID[piece.base].tier]) piece.awk = true;
        drop.items.push(piece);
      }
    }
    this.spawnDrop(drop, x, y, bossTier || kind === 'goldslime' || kind === 'treasure' ? 10 : enemy.champion ? 5 : 3);
    if (kind === 'goldslime') {
      this.cameras.main.flash(200, 255, 220, 90);
      ui.toast('황금 슬라임을 잡았다! 금화가 쏟아집니다', 'item', '#ffd54a');
    } else if (kind === 'treasure') {
      this.cameras.main.flash(220, 255, 220, 90);
      this.cameras.main.shake(200, 0.006);
      ui.toast('보물 고블린을 잡았다! 자루가 터지며 보물이 쏟아집니다', 'item', '#ffd54a');
      this.questEvent({ type: 'treasure' });
    } else if (enemy.champion) {
      this.floatAt(x, y - 14, '강화 몬스터 처치!', '#ffd27a', 14);
    }

    this.player.onKill(now);
    if ((b.powers.has('corpseblast') || b.blast) && !this.player.dead) this.corpseBlast(x, y, b.powers.has('corpseblast') && b.blast);

    const heal = skillFx().healOnKillPct;
    if (heal > 0 && !this.player.dead && run.hp < stats().maxHp) {
      const before = this.player.hp;
      this.player.hp += Math.max(1, stats().maxHp * heal);
      if (this.player.hp > before) this.onPlayerHealed(this.player.hp - before);
    }

    const bonus = comboExpBonus(this.combo);
    const baseExp = awakenLv > 0 ? awakenedExp(enemy.kind as BossId, awakenLv, run.save.level) : drop.exp * sc.exp * levelGap(run.save.level, sc.level).exp;
    const exp = Math.round(baseExp * (1 + bonus) * rw.exp);
    this.floatAt(x, y - 6, `+${exp} EXP`, '#b9a6ff', 12);
    const lvBefore = run.save.level;
    const gained = gainExp(exp);
    if (gained > 0) this.levelUp(lvBefore);
    if (lastEmberGain > 0) this.emberPoint();

    const mastery = addMasteryKill();
    if (mastery !== null) {
      const name = WEAPON_LABEL[weaponType()];
      this.floatAt(this.player.x, this.player.y - 30, `${name} 숙련 ${mastery}`, '#ffb070', 16);
      const un = unlockAt(weaponType(), mastery);
      if (un) {
        this.bigMoment(0xffb070);
        ui.banner(`${name} 숙련 ${mastery} · 「${un.name}」 해금!`, un.desc, '#ffb070');
      } else {
        ui.toast(`${name} 숙련도 ${mastery} 달성! 공격력 +0.6%${mastery % 5 === 0 ? ', 치명타 +1%' : ''}`, 'good');
      }
    }

    if (COMBO_MILESTONES.includes(this.combo)) this.comboMilestone();

    this.questEvent({ type: 'kill', kind: enemy.elite ? 'goblin' : enemy.kind, champion: !!enemy.champion });
    if (this.combo >= 10) this.questEvent({ type: 'combo', n: this.combo });
    if (bossTier && !enemy.rift && !run.save.flags.dragonDefeated && enemy.kind !== 'dragon') {
      const next = rankUp(run.save.bossRank, enemy.kind);
      if (next > rank) this.time.delayedCall(3200, () => ui.toast(`다음 도전부터 ${enemy.stats.name.replace(/ ★\d+$/, '')} ${bossRankLabel(next)}: 더 세지고 보상도 커집니다`, 'info', '#ffd27a'));
    }

    if (enemy.rift) this.onRiftCleared();
    else {
      const titles = earnedTitles(run.save);
      if (enemy.kind === 'chief') this.onChiefDefeated(x, y);
      if (enemy.kind === 'bigwolf') this.onWolfDefeated(x, y);
      if (enemy.kind === 'golem') this.onGolemDefeated(x, y);
      if (enemy.kind === 'hydra') this.onHydraDefeated(x, y);
      if (enemy.kind === 'dragon') this.onDragonDefeated(x, y, awakenLv);
      else if (awakenLv > 0) this.stageUp(enemy.kind as BossId, awakenLv);
      if (bossTier) this.newTitles(titles, 4500);
    }
    if (enemy.kind === 'witch' && !run.save.flags.staffFound) this.onFirstStaff(x, y);
  }

  /** 세트 조각 하나 (아직 없는 부위를 먼저) */
  private setPiece(setId: SetId, tier: number, luck: number): Item {
    const set = SET_BY_ID[setId];
    const slots = (Object.keys(set.pieces) as (keyof typeof set.pieces)[]).filter((sl) => set.pieces[sl]?.length);
    const owned = new Set([...run.save.inventory, ...Object.values(run.save.equip)].map((it) => it?.base));
    const missing = slots.filter((sl) => !set.pieces[sl]!.some((id) => owned.has(id)));
    const pool = missing.length ? missing : slots;
    const ids = set.pieces[pool[Math.floor(Math.random() * pool.length)]]!;
    // 봉인 무기는 지금 쓰는 무기 종류로
    const mine = ids.filter((id) => (BASE_BY_ID[id].weapon ?? 'sword') === weaponType());
    const from = setId === 'sealed' && ids.length > 1 && mine.length ? mine : ids;
    return makeItem(tier, Math.random, { baseId: from[Math.floor(Math.random() * from.length)], minRarity: 2, luck });
  }

  /** 각성 단계가 열리면 알린다 */
  private stageUp(id: BossId, foughtLv: number): number | null {
    const opened = onBossKill(run.save.awaken, id, foughtLv);
    persist();
    if (opened) {
      const sig = Object.values(SIG_OF_SET).find((d) => d!.boss === id)!;
      this.time.delayedCall(1800, () => ui.banner(`${sig.who} 각성 ${opened}단계가 열렸습니다`, '다음에 만나면 더 강합니다. 단계는 촌장에게서 바꿀 수 있어요', '#d8b0ff'));
      if (foughtLv === SIG_STAGE) {
        this.time.delayedCall(6500, () => ui.banner(`고유 기술 「${TECHS[sig.tech].name}」 해금!`, `${sig.who}의 무기를 들고 메뉴 → 스킬에서 고르세요`, '#ffb43a'));
      }
    }
    return opened;
  }

  /** 새로 얻은 칭호 알림 */
  private newTitles(before: string[], delay: number) {
    const got = earnedTitles(run.save).filter((t) => !before.includes(t));
    got.forEach((t, i) => this.time.delayedCall(delay + i * 1500, () => ui.toast(`🏅 새 칭호 「${titleName(t)}」 (메뉴 → 능력에서 달기)`, 'item', '#ffd27a')));
  }

  /** 균열의 보스를 쓰러뜨림: 창살이 열리고 계단과 상자가 나온다 */
  private onRiftCleared() {
    this.openGate('1');
    this.cameras.main.flash(500, 200, 170, 255);
    persist();
    this.time.delayedCall(1200, () => ui.banner('균열이 닫혔습니다', '위쪽 창살이 열렸습니다. 상자를 열고 더 깊이 내려가세요', '#d8b0ff'));
  }

  /** 잔불 폭발 (장신구 고유 효과 · 흑요 용 세트): 쓰러진 적이 터진다 */
  private corpseBlast(x: number, y: number, big: boolean) {
    const c = POWER_FX.corpseblast;
    this.time.delayedCall(110, () => {
      if (this.player.dead || this.leaving) return;
      const r = c.radius * (big ? 1.3 : 1);
      sfx('explode');
      const boom = this.add.image(x, y - 2, 'glow').setTint(0xff7a2a).setBlendMode(Phaser.BlendModes.ADD).setScale(0.4).setDepth(9500);
      this.tweens.add({ targets: boom, scale: r / 12, alpha: 0, duration: 260, onComplete: () => boom.destroy() });
      this.playerBlast(x, y, r, { mult: c.mult * (big ? 1.4 : 1), heavy: false, knock: 1, proc: false });
    });
  }

  /** 전설 확정 카운트: 전설이 나오면 0, 아니면 장비 수만큼 + */
  private trackPity(drop: Drop) {
    for (const it of drop.items) {
      if (it.rarity >= 3) run.save.pity = 0;
      else run.save.pity = Math.min(PITY_MAX, run.save.pity + 1);
    }
  }

  /** 잔불 각인 포인트 획득 */
  private emberPoint() {
    const p = this.player;
    this.floatAt(p.x, p.y - 28, '✦ 잔불 각인 +1', '#ffb050', 16);
    sfx('levelup');
    const left = emberLeft(run.save.ember);
    ui.toast(`잔불 각인 포인트를 얻었습니다 (남은 ${left}점 · 메뉴 → 스킬)`, 'good');
  }

  /** 큰 성장 순간 연출: 번쩍 + 흔들림 + 불꽃 고리 */
  bigMoment(color: number) {
    const p = this.player;
    const c = Phaser.Display.Color.IntegerToColor(color);
    this.cameras.main.flash(320, c.red, c.green, c.blue);
    this.cameras.main.shake(220, 0.006);
    sfx('legend');
    vibrate(100);
    for (let k = 0; k < 2; k++) {
      const ring = this.add.circle(p.x, p.y - 4, 4).setStrokeStyle(3, color, 1).setDepth(p.y + 5);
      this.tweens.add({ targets: ring, radius: 40, alpha: 0, duration: 700, delay: k * 180, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
    }
    for (let i = 0; i < 20; i++) {
      const a = (Math.PI * 2 * i) / 20;
      const px = this.add.image(p.x, p.y - 6, 'px').setTint(color).setDepth(p.y + 6).setScale(1.5);
      this.tweens.add({ targets: px, x: p.x + Math.cos(a) * 34, y: p.y - 6 + Math.sin(a) * 26, alpha: 0, duration: 800, ease: 'Cubic.easeOut', onComplete: () => px.destroy() });
    }
  }

  /** 연속 처치 고비: 금화 보너스 */
  private comboMilestone() {
    const p = this.player;
    const g = comboMilestoneGold(this.combo, this.map.tier);
    this.floatAt(p.x, p.y - 34, `${this.combo} 연속 처치!`, '#ffe680', 22);
    sfx('combo');
    this.spawnDrop({ exp: 0, gold: g, items: [], potions: 0, materials: {} }, p.x, p.y - 4, 6);
    this.cameras.main.flash(120, 255, 240, 160);
    vibrate(40);
  }

  /** 전설 아이템이 떨어지는 순간: 잠깐 멈춤 + 번쩍 + 흔들림 */
  private legendaryMoment(x: number, y: number, color: number) {
    this.hitStop(260);
    const c = Phaser.Display.Color.IntegerToColor(color);
    this.cameras.main.flash(300, c.red, c.green, c.blue);
    this.cameras.main.shake(260, 0.008);
    this.floatAt(x, y - 20, '★ 전설 ★', '#ffb43a', 26);
    for (let i = 0; i < 18; i++) {
      const a = (Math.PI * 2 * i) / 18;
      const p = this.add.image(x, y, 'px').setTint(color).setDepth(9600).setScale(1.5);
      this.tweens.add({ targets: p, x: x + Math.cos(a) * 30, y: y + Math.sin(a) * 22, alpha: 0, duration: 650, ease: 'Cubic.easeOut', onComplete: () => p.destroy() });
    }
    vibrate(120);
  }

  /** 골드·물약·아이템·재료를 바닥에 흩뿌린다 */
  private spawnDrop(drop: Drop, x: number, y: number, maxCoins = 3) {
    let gold = drop.gold;
    if (gold > 0) {
      const coins = Math.min(maxCoins, Math.max(1, Math.ceil(gold / 5)));
      for (let i = 0; i < coins; i++) {
        const part = i === coins - 1 ? gold : Math.floor(drop.gold / coins);
        gold -= part;
        this.spawnPickup('gold', x, y, part);
      }
    }
    for (let i = 0; i < drop.potions; i++) this.spawnPickup('potion', x, y, 1);
    for (const item of drop.items) this.spawnPickup('item', x, y, 1, item);
    for (const m of MATERIAL_IDS) {
      const n = drop.materials[m] ?? 0;
      if (n > 0) this.spawnPickup('mat', x, y, n, undefined, m);
    }
  }

  private levelUp(from = run.save.level - 1) {
    const p = this.player;
    this.cameras.main.flash(160, 255, 240, 180);
    for (let i = 0; i < 14; i++) {
      const a = (Math.PI * 2 * i) / 14;
      const px = this.add.image(p.x, p.y - 6, 'px').setTint(0xffe680).setDepth(p.y + 6).setScale(1.5);
      this.tweens.add({ targets: px, x: p.x + Math.cos(a) * 24, y: p.y - 6 + Math.sin(a) * 18 - 8, alpha: 0, duration: 700, ease: 'Cubic.easeOut', onComplete: () => px.destroy() });
    }
    const ring = this.add.circle(p.x, p.y - 4, 4).setStrokeStyle(2, 0xffe680, 1).setDepth(p.y + 5);
    this.tweens.add({ targets: ring, radius: 26, alpha: 0, duration: 600, onComplete: () => ring.destroy() });
    this.floatAt(p.x, p.y - 22, 'LEVEL UP!', '#ffe680', 22);
    sfx('levelup');
    const pts = pointsTotal(run.save.level) - pointsTotal(from);
    ui.toast(`레벨 ${run.save.level}!${pts > 0 ? ` 스킬 포인트 +${pts} (가방 메뉴 → 스킬)` : ''}`, 'good');
    // 구간 보상 (기술 변형 · 룬 칸 · 핵심 특성 …)
    const news = [...rewardsBetween(from, run.save.level), ...auxUnlockedBetween(from, run.save.level).map((d) => `보조 기술 「${d.name}」`)];
    if (news.length) {
      this.time.delayedCall(700, () => {
        sfx('legend');
        ui.banner('새로 열렸습니다!', `${news.join(' · ')} (가방 메뉴 → 스킬)`, '#ffd27a');
      });
    }
    vibrate(60);
    persist();
  }

  private openGate(ch: string) {
    const gate = this.gates.get(ch);
    if (!gate || gate.open) return;
    gate.open = true;
    for (const z of gate.zones) z.destroy();
    for (const img of gate.images) {
      this.tweens.add({ targets: img, y: img.y - (this.lpc ? 26 : 10), alpha: 0, duration: 500, onComplete: () => img.destroy() });
    }
    this.cameras.main.shake(200, 0.004);
    if (ch === '3') {
      ui.toast('묵직한 철창이 올라갑니다… 안쪽에서 거친 숨소리가 들립니다', 'warn');
      if (this.boss) this.boss.aggroRange = 100;
    } else {
      ui.toast('철창이 열렸습니다');
    }
  }

  summonMinions(x: number, y: number) {
    const bk = this.boss?.kind;
    sfx('roar');
    ui.toast(bk === 'bigwolf' ? '거대 늑대의 울부짖음! 무리가 달려옵니다' : bk === 'hydra' ? '히드라의 포효! 늪에서 독두꺼비가 튀어나옵니다' : bk === 'dragon' ? '드래곤의 포효! 화산 곳곳에서 드레이크가 날아듭니다' : bk === 'golem' ? '골렘이 땅을 울립니다! 광산 깊은 곳에서 무언가 기어 나옵니다' : '족장의 함성! 졸개들이 몰려옵니다', 'warn');
    const kinds: NormalKind[] = bk === 'bigwolf' ? ['wolf', 'wolf', 'wolf'] : bk === 'golem' ? ['skeleton', 'kobold', 'skeleton'] : bk === 'hydra' ? ['toad', 'toad', 'toad'] : bk === 'dragon' ? ['drake', 'spirit', 'drake'] : ['goblin', 'goblin', 'slime'];
    // 각성한 보스의 졸개도 함께 강해진다 (보스 배율의 절반쯤)
    // 초반 지역 · 균열에서도 드래곤 급 졸개가 되도록 지금 지도 배율을 되돌려 맞춘다
    const aw = this.boss && this.boss.awaken > 0 ? awakenScale(this.boss.awaken) : null;
    const here = this.tierScale();
    const peak = zoneScale('peak');
    const deep = zoneScale('deep', 20);
    const boostOf = (kind: NormalKind) => {
      if (!aw) return undefined;
      const t = kind === 'goblin' || kind === 'slime' ? deep : peak; // 고블린 · 슬라임은 기본 수치가 낮다
      return { hp: (t.hp / here.hp) * Math.sqrt(aw.hp) * 1.5, atk: (t.atk / here.atk) * Math.sqrt(aw.atk) * 1.2 };
    };
    kinds.forEach((kind, i) => {
      const ang = (Math.PI * 2 * i) / kinds.length + Math.random() * 0.5;
      const sx = Phaser.Math.Clamp(x + Math.cos(ang) * 34, 30, this.map.rows[0].length * TILE - 30);
      const sy = y + Math.sin(ang) * 26;
      const portal = this.add.ellipse(sx, sy, 4, 2, 0x9b59ff, 0.6).setDepth(1.5);
      this.tweens.add({ targets: portal, width: 18, height: 8, duration: 500, ease: 'Back.easeOut' });
      this.time.delayedCall(500, () => {
        portal.destroy();
        if (this.player.dead) return;
        const e = this.makeEnemy(kind, sx, sy, false, boostOf(kind));
        e.room = -1;
        e.notice();
      });
    });
  }

  onBossPhase(phase: number) {
    if (phase === -1) {
      // 골렘 심장석 노출: 짧고 눈에 띄게
      const bk = this.boss?.kind;
      const label = bk === 'hydra' ? '무방비!' : bk === 'dragon' ? '열기 배출구 노출!' : '심장석 노출!';
      sfx('success');
      if (this.boss) this.floatAt(this.boss.x, this.boss.y - 40, label, bk === 'hydra' ? '#b8ff8a' : bk === 'dragon' ? '#ffe0a0' : '#ff9a50', 16);
      return;
    }
    sfx('phase');
    const bk = this.boss?.kind;
    if (bk === 'dragon') {
      ui.toast(phase === 3 ? '드래곤이 분노했습니다! 하늘에서 쉬지 않고 불덩이가 떨어집니다' : '드래곤의 비늘이 붉게 달아오릅니다! 더 빨라지고 유성이 늘어납니다', 'danger');
      this.cameras.main.shake(350, 0.009);
      return;
    }
    ui.toast(
      bk === 'bigwolf' ? '거대 늑대의 눈이 붉게 타오릅니다! 연속 공격이 늘어납니다' : bk === 'hydra' ? '히드라의 세 번째 머리가 깨어났습니다! 물어뜯기와 독 뱉기가 늘어납니다' : bk === 'golem' ? '골렘의 금이 붉게 달아오릅니다! 낙석이 늘어납니다' : '족장이 분노했습니다! 공격이 빨라집니다',
      'danger',
    );
    this.cameras.main.shake(250, 0.006);
  }

  onBossEnrage(enemy: Enemy) {
    sfx('roar');
    this.cameras.main.shake(400, 0.01);
    this.floatAt(enemy.x, enemy.y - 40, '광폭화!', '#ff4a3a', 18);
    ui.toast('보스가 광폭해졌습니다! 붉은 고리가 차오르면 굴러서 빠져나오세요', 'danger');
  }

  onSkeletonDown(enemy: Enemy) {
    if (!run.save.flags.golemDefeated && run.save.stats.kills < 400) this.floatAt(enemy.x, enemy.y - 16, '묵직한 공격으로 부수세요!', '#e8e2cc', 11);
  }

  // ---------------------------------------------------------------------------
  // 용병 · 함정
  // ---------------------------------------------------------------------------

  private spawnCompanion() {
    const m = run.save.mercs;
    if (this.map.safe || m.party.length === 0) return;
    m.party.forEach((id, slot) => {
      const lv = m.train[id] ?? 0;
      const skillCd = mercSkillReady(lv) ? mercSkillCooldown(id, run.save.level) : 0;
      this.companions.push(new Companion(this, this.player.x - 14 + slot * 28, this.player.y, id, this as CompanionHost, { interval: mercInterval(id, lv), skillCd, slot }));
    });
    this.comboWeapon = '';
  }

  mercCombo(id: ComboId): boolean {
    return this.companions.length > 0 && this.combos.has(id);
  }

  onTechUsed() {
    if (!this.combos.has('cover')) return;
    for (const c of this.companions) c.coverShot();
  }

  /** 용병 한 번의 피해 (방어력 · 레벨 차 반영 전) */
  private mercBase(id: MercId): number {
    const m = run.save.mercs;
    return mercDamage(stats().atk, id, m.train[id] ?? 0, { partySize: m.party.length, gear: m.gear[id], vanguard: this.combos.has('vanguard') });
  }

  mercHit(id: MercId, enemy: Enemy, fromX: number, fromY: number, stunMs?: number, mult = 1) {
    if (!enemy.alive) return;
    let m = mult * (enemy.exposed ? enemy.exposeMult : 1) * levelGap(run.save.level, run.zoneLv || run.save.level).dealt;
    if (id === 'archer' && this.combos.has('icearrow') && enemy.stunned) m *= 1.6;
    const crit = Math.random() < gearBonus(run.save.mercs.gear[id]).crit;
    const dmg = computeDamage(this.mercBase(id), m, enemy.exposed ? 0 : enemy.stats.def, crit, Math.random());
    enemy.knockMult = 0.5;
    enemy.takeHit(dmg, crit, Math.atan2(enemy.y - fromY, enemy.x - fromX), false);
    if (stunMs && enemy.alive) enemy.stun(stunMs);
  }

  mercBlast(id: MercId, x: number, y: number, radius: number, mult: number, stunMs?: number): number {
    const hit = this.enemiesNear(x, y, radius).filter((e) => !e.downed);
    for (const e of hit) this.mercHit(id, e, x, y, stunMs, mult);
    return hit.length;
  }

  healPlayer(id: MercId): number {
    const p = this.player;
    const max = stats().maxHp;
    if (p.dead || p.hp >= max * 0.5) return 0;
    const before = p.hp;
    p.hp = Math.min(max, p.hp + healAmount(max, run.save.mercs.train[id] ?? 0, run.save.mercs.gear[id]));
    const got = Math.round(p.hp - before);
    if (got > 0) this.floatAt(p.x, p.y - 20, `+${got}`, '#9effb0', 11);
    return got;
  }

  /** 독 웅덩이 (두꺼비·마녀·히드라가 남김) */
  poisonPool(x: number, y: number, radius: number, ms: number, atk: number) {
    const gfx = this.lpc ? this.add.image(x, y, 'lpc-pool').setScale((radius * 2) / 58) : this.add.image(x, y, 'pool').setScale((radius * 2) / 32);
    gfx.setDepth(1.6).setAlpha(0);
    this.tweens.add({ targets: gfx, alpha: 0.85, duration: 200 });
    this.pools.push({ x, y, r: radius, until: this.time.now + ms, atk: Math.round(atk * POISON.poolAtkMult), gfx });
  }

  private updatePoison(time: number) {
    // 사라질 웅덩이 정리
    if (this.pools.length) {
      this.pools = this.pools.filter((pl) => {
        if (time < pl.until) return true;
        this.tweens.add({ targets: pl.gfx, alpha: 0, duration: 300, onComplete: () => pl.gfx.destroy() });
        return false;
      });
    }
    if (time < this.poisonTickAt) return;
    this.poisonTickAt = time + POISON.tickMs;
    const p = this.player;
    if (p.dead) return;
    const pool = this.pools.find((pl) => Phaser.Math.Distance.Between(pl.x, pl.y, p.x, p.y) <= pl.r);
    if (pool) {
      p.hurt(pool.atk, p.x, p.y);
      return;
    }
    if (tileAt(this.map, Math.floor(p.x / TILE), Math.floor(p.y / TILE)) === '%') {
      p.hurt(Math.round(POISON.tileAtk * this.tierScale().atk), p.x, p.y);
    }
  }

  /** 마녀 순간이동용: (x, y) 에서 min~max 떨어진 빈 땅 */
  freeSpotNear(x: number, y: number, min: number, max: number): { x: number; y: number } | null {
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = min + Math.random() * (max - min);
      const sx = x + Math.cos(a) * r;
      const sy = y + Math.sin(a) * r;
      const ch = tileAt(this.map, Math.floor(sx / TILE), Math.floor(sy / TILE));
      if (ch && !SOLID.has(ch) && !this.map.exits[ch] && ch !== '%') return { x: sx, y: sy };
    }
    return null;
  }

  private updateTraps(time: number) {
    if (!this.traps.length) return;
    const p = this.player;
    for (const t of this.traps) {
      const cfg = t.vent ? VENT : TRAP;
      const art = `${this.lpc ? 'lpc-' : ''}${t.vent ? 'vent' : 'spike'}`;
      const down = `${art}-down`;
      const upKey = `${art}-up`;
      const up0 = cfg.cycleMs - cfg.upMs;
      const warn0 = up0 - cfg.warnMs;
      const local = (time + t.phase) % cfg.cycleMs;
      const cycle = Math.floor((time + t.phase) / cfg.cycleMs);
      if (local >= up0) {
        if (t.img.texture.key !== upKey) {
          t.img.setTexture(upKey).clearTint();
          if (t.vent) t.img.setOrigin(0, 0.5).setDepth(t.y + 8);
          if (Phaser.Math.Distance.Between(t.x, t.y, p.x, p.y) < 70) {
            this.cameras.main.shake(40, 0.0015);
            if (t.vent) sfx('vent');
          }
        }
        // 불기둥은 한 칸 반 크기
        const reach = t.vent ? 10 : 8;
        if (t.hitCycle !== cycle && !p.dead && Math.abs(p.x - t.x) < reach && Math.abs(p.y - t.y) < reach) {
          t.hitCycle = cycle;
          p.hurt(Math.round(cfg.atk * this.tierScale().atk), t.x, t.y - 6);
        }
      } else if (local >= warn0) {
        if (t.img.texture.key !== down) t.img.setTexture(down).setOrigin(0, 0).setDepth(1.2);
        t.img.setTint(Math.floor(local / 110) % 2 ? 0xff5040 : 0xffffff);
      } else if (t.img.texture.key !== down || t.img.isTinted) {
        t.img.setTexture(down).setOrigin(0, 0).setDepth(1.2).clearTint();
      }
    }
  }

  private onChiefDefeated(x: number, y: number) {
    const s = run.save;
    const first = !s.flags.chiefDefeated;
    s.flags.chiefDefeated = true;
    if (first) s.shards = Math.max(s.shards, 1);
    persist();

    this.openPortal(x, y);

    this.time.delayedCall(1400, () => {
      if (first) {
        ui.dialog({
          title: '고블린 족장을 쓰러뜨렸다!',
          text:
            '족장의 목에 걸려 있던 검은 돌이 빛을 내며 부서집니다.\n\n' +
            '[봉인석 파편]을 얻었습니다.\n\n' +
            '파편에서 희미한 열기가 느껴집니다. 아주 먼 곳, 화산 쪽에서 무언가가 뒤척이는 것 같습니다…\n\n' +
            '푸른 빛의 문을 지나면 요새로 돌아갑니다.',
          choices: [{ label: '확인', action: () => this.unlockNews('chiefDefeated') }],
        });
      } else {
        ui.toast('족장을 다시 쓰러뜨렸습니다. 푸른 문으로 요새에 돌아갈 수 있습니다', 'good');
      }
    });
  }

  private onWolfDefeated(x: number, y: number) {
    const s = run.save;
    const first = !s.flags.wolfDefeated;
    s.flags.wolfDefeated = true;
    if (first) {
      s.shards = Math.max(s.shards, 2);
      // 처음 잡으면 양손 도끼 확정
      this.spawnPickup('item', x, y, 1, makeItem(5, Math.random, { weapon: 'axe', minRarity: 2, allowBoss: true }));
    }
    persist();
    this.openPortal(x, y);
    this.time.delayedCall(1500, () => {
      if (first) {
        ui.dialog({
          title: '거대 늑대를 쓰러뜨렸다!',
          text:
            '잿빛 갈기 아래에서 두 번째 [봉인석 파편]이 굴러 나옵니다. (2 / 5)\n\n' +
            '굴 안쪽 나무꾼의 오두막 터에서 커다란 양손 도끼를 찾았습니다.\n\n' +
            '■ 양손 도끼: 느리지만 넓고 강하게 베고, 적을 멀리 밀어냅니다.\n' +
            '■ 기술 「대지 강타」: 내려찍어 주변 적을 기절시킵니다.\n' +
            '메뉴 → 장비에서 도끼를 장착하면 싸우는 방식이 바뀝니다. 숙련도는 무기마다 따로 쌓입니다.',
          choices: [{ label: '확인', action: () => this.unlockNews('wolfDefeated') }],
        });
      } else {
        ui.toast('거대 늑대를 다시 쓰러뜨렸습니다. 푸른 문으로 요새에 돌아갈 수 있습니다', 'good');
      }
    });
  }

  private onGolemDefeated(x: number, y: number) {
    const s = run.save;
    const first = !s.flags.golemDefeated;
    s.flags.golemDefeated = true;
    if (first) {
      s.shards = Math.max(s.shards, 3);
      this.spawnPickup('item', x, y, 1, makeItem(6, Math.random, { minRarity: 2, allowBoss: true }));
    }
    persist();
    this.openPortal(x, y);
    this.time.delayedCall(1500, () => {
      if (first) {
        ui.dialog({
          title: '광산의 골렘을 쓰러뜨렸다!',
          text:
            '무너진 돌 더미 속에서 심장석이 식어 갑니다. 그 안에 세 번째 [봉인석 파편]이 박혀 있었습니다. (3 / 5)\n\n' +
            '광산 입구에 갇혀 있던 방패병 브론이 풀려났습니다. 요새의 용병대장에게 가면 고용할 수 있습니다.\n\n' +
            '■ 대장장이가 더 높은 단계의 장비를 만들 수 있게 되었습니다.\n' +
            '■ 상점에 새 물건이 들어옵니다.',
          choices: [{ label: '확인', action: () => this.unlockNews('golemDefeated') }],
        });
      } else {
        ui.toast('골렘을 다시 쓰러뜨렸습니다. 푸른 문으로 요새에 돌아갈 수 있습니다', 'good');
      }
    });
  }

  /** 최종 보스 처치 → 엔딩 */
  private onDragonDefeated(x: number, y: number, foughtLv: number) {
    const s = run.save;
    const first = !s.flags.dragonDefeated;
    s.flags.dragonDefeated = true;
    const opened = first ? onBossKill(s.awaken, 'dragon', foughtLv) : foughtLv > 0 ? this.stageUp('dragon', foughtLv) : null;
    s.shards = Math.max(s.shards, 5);
    if (first) this.spawnPickup('item', x, y, 1, makeItem(8, Math.random, { minRarity: 3, allowBoss: true }));
    persist();
    this.cameras.main.flash(800, 255, 230, 200);
    this.cameras.main.shake(800, 0.012);
    this.openPortal(x, y);
    this.time.delayedCall(2200, () => {
      if (first) ui.ending(() => this.travel('town', 'a'));
      else if (!opened) ui.toast('드래곤을 쓰러뜨렸습니다. 푸른 문으로 요새에 돌아갈 수 있습니다', 'good');
    });
  }

  /** 첫 늪 마녀: 마법 지팡이 확정 */
  private onFirstStaff(x: number, y: number) {
    run.save.flags.staffFound = true;
    this.spawnPickup('item', x, y, 1, makeItem(7, Math.random, { weapon: 'staff', minRarity: 1 }));
    persist();
    this.time.delayedCall(600, () => {
      ui.dialog({
        title: '마녀의 지팡이를 주웠다!',
        text:
          '늪 마녀가 쓰던 지팡이에서 차가운 기운이 흐릅니다.\n\n' +
          '■ 마법 지팡이: 멀리 있는 적에게 마법탄을 쏩니다. 3번째 탄은 터지며 주변까지 맞힙니다.\n' +
          '■ 기술 「서리 장판」: 적 발밑에 얼음 장판을 깔아 여러 번 피해를 주고 얼립니다.\n' +
          '■ 한 방은 약하지만 멀리서 싸울 수 있습니다. 메뉴 → 장비에서 바꿔 들어 보세요.',
        choices: [{ label: '확인', action: () => {} }],
      });
    });
  }

  private onHydraDefeated(x: number, y: number) {
    const s = run.save;
    const first = !s.flags.hydraDefeated;
    s.flags.hydraDefeated = true;
    if (first) {
      s.shards = Math.max(s.shards, 4);
      this.spawnPickup('item', x, y, 1, makeItem(7, Math.random, { minRarity: 2, allowBoss: true }));
    }
    persist();
    this.openPortal(x, y);
    this.time.delayedCall(1500, () => {
      if (first) {
        ui.dialog({
          title: '늪의 히드라를 쓰러뜨렸다!',
          text:
            '마지막 머리가 진흙 속으로 무너지자 안개가 조금 걷힙니다. 히드라의 목구멍에서 네 번째 [봉인석 파편]이 나왔습니다. (4 / 5)\n\n' +
            '파편 넷이 서로 끌어당기며 뜨겁게 달아오릅니다. 남은 하나는… 화산, 드래곤이 잠든 곳에 있습니다.\n\n' +
            '■ 대장장이가 더 높은 단계의 장비를 만들 수 있게 되었습니다.',
          choices: [{ label: '확인', action: () => this.unlockNews('hydraDefeated') }],
        });
      } else {
        ui.toast('히드라를 다시 쓰러뜨렸습니다. 푸른 문으로 요새에 돌아갈 수 있습니다', 'good');
      }
    });
  }

  /** 보스를 처음 잡은 뒤: 어디에 새 길이 열렸는지 대략 알려 준다 */
  private unlockNews(flag: BossFlag) {
    const news = UNLOCK_NEWS[flag];
    if (!news) return;
    sfx('success');
    ui.banner('🗺 새 길이 열렸다', `${news} (메뉴 → 수첩)`, '#9fe0ff');
    this.shopArrival(flag, 1500);
  }

  /** 상인에게 새 장비가 들어왔다는 알림 */
  private shopArrival(flag: BossFlag, delay: number) {
    const g = shopNews(flag);
    if (g) this.time.delayedCall(delay, () => ui.toast(`🛒 상인 브람에게 「${MAPS[g.zone].name}」 장비가 들어왔습니다`, 'good'));
  }

  /** 보스를 잡으면 요새로 돌아가는 푸른 문 */
  private openPortal(x: number, y: number) {
    const cx = Phaser.Math.Clamp(x, 40, this.map.rows[0].length * TILE - 40);
    const gfx = this.add.ellipse(cx, y + 20, 4, 2, 0x5ab0ff, 0.75).setDepth(1.5);
    this.tweens.add({ targets: gfx, width: 20, height: 10, duration: 600, ease: 'Back.easeOut' });
    this.tweens.add({ targets: gfx, alpha: 0.45, yoyo: true, repeat: -1, duration: 700, delay: 600 });
    this.time.delayedCall(700, () => (this.portal = { x: cx, y: y + 20, gfx }));
  }

  // ---------------------------------------------------------------------------

  private playIntro() {
    ui.dialog({
      title: '용의 잔불',
      text:
        '백 년 전, 기사단은 흑요 드래곤을 화산 깊은 곳에 봉인했습니다.\n\n' +
        '그 기사단도 이제는 없고, 변경 요새에 남은 것은 견습 기사인 당신 하나뿐.\n\n' +
        '그런데 요즘 들어 슬라임과 고블린이 부쩍 늘었습니다. 봉인에 금이 가고 있다는 소문이 돕니다…',
      choices: [
        {
          label: '촌장에게 가 본다',
          action: () => {
            run.save.flags.introSeen = true;
            persist();
            ui.toast('촌장 에드릭에게 다가가 말풍선 버튼(오른쪽 아래)을 누르세요');
          },
        },
      ],
    });
  }
}
