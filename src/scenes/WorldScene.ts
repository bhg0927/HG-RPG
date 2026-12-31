import Phaser from 'phaser';
import { sfx } from '../audio/sfx';
import { CHAMPION, DEATH_GOLD_LOSS, DEEP_BODY, DROPS, type DropKind, FOG, OPEN, POISON, TILE, VIEW_TILES_WIDE, deepDropTier } from '../config';
import { buffsUnlockedBetween } from '../data/buffs';
import { type MaterialId } from '../data/crafting';
import { AWK_MULT, BASE_BY_ID, EXTRA_SLOTS, type Item, WEAPON_LABEL } from '../data/items';
import { type LairBoss, MINIONS, type NormalKind } from '../data/foes';
import { isRoom } from './winterRooms';
import { MAPS, type MapDef, type MapId, type NpcId, SOLID, tileAt } from '../data/maps';
import type { ComboId, MercId } from '../data/mercs';
import { POWER_FX } from '../data/powers';
import { SET_DROP_CHANCE, SET_OF_BOSS } from '../data/sets';
import { RUNES, runeTheme, LEGEND_DROP } from '../data/techs';
import { Companion, type CompanionHost } from '../entities/Companion';
import { Enemy } from '../entities/Enemy';
import { type ChiefHost } from '../entities/GoblinChief';
import { Player } from '../entities/Player';
import type { ArenaApi, BlastSpec, StrikeSpec, UltHit } from '../entities/player/types';
import { EV, type FloatKind } from '../events';
import { Fx, newFx } from '../fx/fx';
import { controls, resetControls, settings, vibrate } from '../input/controls';
import { DARKNESS, Darkness, type LightSpot } from './fx';
import { chooseArt, isCute, tidy, tidyKey } from './cute';
import { LpcWorld, lpcReady } from './lpc';
import { prepareRegion } from './regionArt';
import { WorldCombat } from './world/combat';
import { beginPractice, endPractice, INVENTORY_MAX, POTION_MAX, addMasteryKill, build, changed, codexKill, gainExp, gapHere, lastEmberGain, persist, run, sellItem, skillFx, stashItem, stats, weaponType } from '../state/game';
import { BOSS_INFO, awakenLevelOf, type BossId, awakenScale, awakenedExp, isRift, riftStage, sealedChance, isWinterBoss } from '../systems/awaken';
import { nameSoFar } from '../systems/names';
import type { WinterBeat } from '../entities/Nameless';
import { computeDamage, nearest } from '../systems/combat';
import { enterFloor, picksDue } from '../systems/deepRun';
import { generateDungeon, generateRift } from '../systems/dungeonGen';
import { emberLeft } from '../systems/ember';
import { type GemSource, rollGem } from '../systems/gems';
import { DOORS, DUMMY_AT, TOWN_PROPS } from '../data/town';
import { arenaOf, type Practice, practiceMap } from '../systems/practice';
import { Dummy } from '../entities/Dummy';
import { pendingChapter, winterHere } from '../systems/story';
import { firstText, STORY } from '../data/story';
import { NIGHT_BONUS, nightHere, restTo } from '../systems/daytime';
import { Sky } from './world/sky';
import { Daylight } from './world/daylight';
import { playMusic } from '../audio/music';
import { trackFor } from '../data/music';
import { COMBO_MILESTONES, COMBO_WINDOW_MS, comboExpBonus, comboMilestoneGold, unlockAt } from '../systems/growth';
import { type BossFlag } from '../systems/journal';
import { deepLevel, isBossRoom, setWinterHard, winterHard, levelGap, zoneScale } from '../systems/levels';
import { type DropTable, makeItem, rollDrop } from '../systems/loot';
import { WorldClock } from '../systems/worldClock';
import { activeCombos, gearBonus, healAmount, mercDamage, mercInterval, mercSkillPower, mercSkillCooldown, mercSkillReady } from '../systems/mercs';
import { type QuestEvent, fillQuests, questProgress, questTitle } from '../systems/quests';
import { pointsTotal } from '../systems/skills';
import { EVO_MASTERY } from '../data/evos';
import { mainUnlockedAt } from '../data/mains';
import { hasRuneType, parseRune, rewardsBetween, rollRune, runeName } from '../systems/techs';
import { earnedTitles } from '../systems/titles';
import { PERSON_IDS } from '../data/people';
import { type PortalSave } from '../systems/travel';
import { ui } from '../ui/ui';
import { buildMap } from './world/mapBuild';
import { onWolfDefeated, onDragonDefeated, onHydraDefeated, stageUp, onChiefDefeated, onRiftCleared, onGolemDefeated, onFirstStaff, onNamelessDefeated, onStagDefeated, onViceDefeated, openGate, newTitles } from './world/bossStory';
import { spawnMarkers, FOE_STATS, tierScale, maybeTreasureGoblin, maybeGoldSlime, makeEnemy } from './world/spawns';
import { updateRecall, updateBlocked, markExits, spawnReturnGate, checkExits, RECALL_MS } from './world/exits';
import { updateChests, dropRegional, spawnPickup, trackPity, setPiece, spawnDrop, collect, updatePickups } from './world/loot';
import { scheduleHorde, updateHorde } from './world/horde';
import { updatePoison, updateTraps } from './world/hazards';
import { HARD_FROM } from '../systems/winter';
import { askWinter } from '../ui/npc/winter';
import { snowTown, WinterField } from './world/winter';
import { FROZEN, litFires } from '../data/winterMaps';
import { OpenField } from './world/open';
import { FieldPeople } from './world/people';
import { TownPeople } from './world/townPeople';
import type { OpenChest } from '../data/openKit';
import { VARIANTS } from '../data/variants';
import { GIANTS, giantOf, isGiant } from '../data/giants';
import type { RegionId } from '../data/items';
import { mobExp, rewardScale } from '../systems/levels';

export interface WorldStart {
  map: MapId;
  arrive: string;
  intro?: boolean;
  /** 시련의 굴 층 */
  depth?: number;
  /** 귀환 문으로 돌아올 때 설 자리 */
  pos?: { x: number; y: number };
  /** 요새에서 건물을 지은 뒤 같은 자리에 다시 그리는 것 (귀환 문을 지우지 않는다) */
  /** 훈련장의 우두머리 연습 */
  practice?: Practice;
}

export interface Pickup {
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

export interface Gate {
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
    rows: rift ? generateRift(rng, run.save.flags.namelessDefeated).rows : generateDungeon(depth, rng).rows,
  };
}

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

/** 싸우는 동안에는 말을 걸 수 없는 것 */
const QUIET = new Set<NpcId>(['clue', 'beacon', 'errand', ...PERSON_IDS]);
const NPC_NAMES: Partial<Record<NpcId, string>> = { merchant: '상인 브람', smith: '대장장이 고른', elder: '촌장 에드릭', captain: '용병대장 하르크', waypoint: '길잡이 돌', board: '의뢰 게시판', campfire: '모닥불', clue: '', beacon: '', inn: '여관', hall: '기사단 회관', tower: '파수탑' };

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
  startInfo!: WorldStart;
  /** 우두머리와 연습 중 (보상 · 기록 · 벌칙 없음) */
  practice: Practice | null = null;
  enemies!: Phaser.Physics.Arcade.Group;
  solids!: Phaser.Physics.Arcade.StaticGroup;
  gates = new Map<string, Gate>();
  roomAlive: number[] = [];
  npcs: { id: NpcId; sprite: Phaser.GameObjects.Sprite }[] = [];
  traps: Trap[] = [];
  pools: Pool[] = [];
  poisonTickAt = 0;
  private fog: Phaser.GameObjects.Image | null = null;
  /** 새 그림 지도의 배경 (예전 그림 지도면 null) */
  lpc: LpcWorld | null = null;
  private companions: Companion[] = [];
  /** 구할 사람 · 요새에 사는 사람 */
  private folk: FieldPeople | TownPeople | null = null;
  private combos = new Set<ComboId>();
  private comboWeapon = '';
  pickups: Pickup[] = [];
  portal: { x: number; y: number; gfx: Phaser.GameObjects.Ellipse } | null = null;
  /** 요새의 귀환 문 (떠났던 자리로) */
  returnGate: { x: number; y: number; dest: PortalSave } | null = null;
  /** 귀환 주문 시전 중 */
  recall: { until: number; hp: number; fx: Phaser.GameObjects.Ellipse } | null = null;
  chests: { x: number; y: number; img: Phaser.GameObjects.Image; open: boolean; def?: OpenChest }[] = [];
  /** 넓은 지도의 살림 (다른 지도면 null) */
  open: OpenField | null = null;
  /** 눈 덮인 고개의 화톳불과 눈보라 */
  winter: WinterField | null = null;
  /** 막힌 출구 (가까이 가면 말풍선) */
  blocked: { to: MapId; requires: BossFlag; parts: Phaser.GameObjects.GameObject[]; cells: { x: number; y: number }[]; cx: number; top: number; near: boolean; bubble: Phaser.GameObjects.Text | null }[] = [];
  lockWarnedAt = 0;
  fx!: Fx;
  /** 전투 판정 · 지속 피해 (지도에 들어올 때마다 새로) */
  combat!: WorldCombat;
  /** 이 지도에 나오는 보통 몬스터 종류 (무리 습격에 쓴다) */
  mapKinds: NormalKind[] = [];
  /** 몬스터 무리 습격 */
  hordeAt = 0;
  horde: { wave: number; left: Set<Enemy>; nextWaveAt: number } | null = null;
  private darkness: Darkness | null = null;
  daylight!: Daylight;
  sky!: Sky;
  /** 움직이지 않는 빛 (횃불·용암·분화구·문) */
  staticLights: (LightSpot & { flicker?: boolean })[] = [];
  private lightList: LightSpot[] = [];
  private kbOwnsMove = false;
  leaving = false;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;

  /** 굴 입구에서 이미 물어봤나 */
  deepAsked = false;

  /** 떨어질 차례를 기다리는 장비 (떨어지기 전에 지도를 떠나도 챙긴다) */
  owed: { item: Item; x: number; y: number }[] = [];

  constructor() {
    super('world');
    // 창이 열려 멈춘 동안에는 게임 속 시각도 멈춘다 (update 의 time 과 this.time.now 가 모두 이 시각)
    const clock = new WorldClock();
    const { step, pause } = this.sys;
    this.sys.step = (time: number, delta: number) => step.call(this.sys, clock.step(time, delta), delta);
    this.sys.pause = (data?: object) => {
      clock.hold();
      return pause.call(this.sys, data);
    };
  }

  init(data: Partial<WorldStart>) {
    this.startInfo = { map: data?.map ?? 'town', arrive: data?.arrive ?? 'a', intro: data?.intro, depth: data?.depth, pos: data?.pos, practice: data?.practice };
    const id = this.startInfo.map;
    this.practice = data?.practice ?? null;
    this.map = this.practice ? practiceMap(this.practice.id) : id === 'deep' ? makeDeepMap(this.startInfo.depth ?? 1) : MAPS[id];
  }

  /** 이 지도에 필요한 그림만 올린다. 다 올라온 뒤 create 가 불린다 */
  preload() {
    prepareRegion(this, this.map, run.save.mercs.party);
  }

  /** 지도가 다 준비됐나 (그림을 올리는 동안에는 거짓). 창이 열려 멈춘 것은 준비된 것으로 본다 */
  get ready(): boolean {
    const st = this.sys.settings.status;
    return st === Phaser.Scenes.RUNNING || st === Phaser.Scenes.PAUSED;
  }

  create() {
    chooseArt(this);
    // 장면을 다시 시작해도 같은 객체를 쓰므로 모두 초기화
    this.gates = new Map();
    this.roomAlive = [];
    this.npcs = [];
    this.traps = [];
    this.pools = [];
    this.poisonTickAt = 0;
    this.fog = null;
    this.lpc = null;
    this.open = null;
    this.winter = null;
    setWinterHard(run.save.winter.hard);
    for (const id of ['pass', 'lake'] as const) FROZEN[id].light(MAPS[id], litFires(run.save.winter, id));
    this.companions = [];
    this.folk = null;
    this.combos = new Set();
    this.comboWeapon = '';
    this.pickups = [];
    this.owed = [];
    this.chests = [];
    this.blocked = [];
    this.portal = null;
    this.returnGate = null;
    this.deepAsked = false;
    this.recall = null;
    this.boss = null;
    this.combo = 0;
    this.comboUntil = 0;
    this.leaving = false;
    this.combat = new WorldCombat(this);
    this.mapKinds = [];
    this.hordeAt = 0;
    this.horde = null;
    this.darkness = null;
    this.staticLights = [];
    resetControls();
    controls.interact = null;

    // 시련의 굴: 하던 도전을 잇거나 새로 시작한다. 축복은 굴 안에서만 켜진다
    if (this.map.depth) {
      run.save.deep = enterFloor(run.save.deep, this.map.depth, Math.random() * 1e9);
      run.save.deepest = Math.max(run.save.deepest, 1);
    }
    if (run.inDeep || this.map.depth) {
      run.inDeep = !!this.map.depth;
      changed();
    }
    run.zoneLv = this.map.safe ? 0 : tierScale(this).level;
    run.elevated = false;
    run.bossRoom = isBossRoom(this.map.id);
    this.solids = this.physics.add.staticGroup();
    this.enemies = this.physics.add.group();

    if (this.practice) beginPractice();
    else endPractice();
    let arrival = buildMap(this);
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
    if (this.map.open) {
      this.open = new OpenField(this);
      run.zoneLv = this.open.area.level;
      this.folk = new FieldPeople(this);
      if (this.map.open.fires) this.winter = new WinterField(this);
    } else spawnMarkers(this);
    markExits(this);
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
    const padTop = ['town', 'dungeon', 'forest', 'mine', 'quarry', 'swamp', 'lair', 'volcano', 'peak', 'pass', 'antler', 'lake', 'watch', 'throne', 'deep'].includes(this.map.id) && lpcReady(this) ? (isRoom(this.map) ? 104 : 46) : CAM_PAD.top; // 겨울 보스방은 위쪽 벽의 탑과 종이 체력바에 가리지 않게 더 보여 준다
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
    this.sky = new Sky(this);
    this.daylight = new Daylight(this);
    const day = this.daylight;
    this.events.once('shutdown', () => day.destroy());
    if (this.map.id === 'town') for (const f of TOWN_PROPS) if (f.tex === 'fire') this.addNpc('campfire', (f.x + 0.5) * TILE, f.y * TILE + TILE * 0.75);
    this.resting = false;
    if (this.map.id === 'town') {
      this.setupTown();
      if (winterHere(run.save)) snowTown(this);
      this.folk = new TownPeople(this);
    }
    ui.hooks.restBlock = () => (this.livingEnemies().some((e) => e.aggro) ? '적에게 노려지는 중, 휴식 불가.' : (this.open?.restBlock() ?? null));
    ui.hooks.rest = (price = 0) => this.rest(price);

    this.setupKeyboard();
    if (!this.scene.isActive('hud')) this.scene.launch('hud');

    // 지도별 처리
    if (this.map.safe) {
      const wasHurt = run.hp < stats().maxHp;
      run.hp = stats().maxHp;
      run.mana = stats().maxMana;
      if (wasHurt && !this.startInfo.intro) ui.toast('요새에서 휴식, 체력 회복');
    }
    ui.here = this.map.id;
    ui.onTravel = (to, arrive, depth) => this.travel(to, arrive, depth);
    if (this.map.id !== 'town' && this.map.id !== 'deep' && !run.save.visited.includes(this.map.id)) {
      run.save.visited.push(this.map.id);
      if (run.save.visited.length > 1) this.time.delayedCall(1600, () => ui.toast(`🗿 길잡이 돌에 새 지역 추가: ${this.map.name}`, 'good'));
    }
    if (pos && run.save.portal && !this.practice) run.save.portal = null;
    if (this.map.id === 'town') {
      // 굴에서 껐거나 푸른 문으로 나왔어도 하던 층으로 돌아갈 수 있게
      const dr = run.save.deep;
      if (dr && (!run.save.portal || run.save.portal.map === 'deep')) run.save.portal = { map: 'deep', depth: dr.floor, x: 0, y: 0 };
      spawnReturnGate(this);
      this.townNews();
    }
    if (this.map.id === 'forest' && !run.save.flags.forestVisited) {
      run.save.flags.forestVisited = true;
      this.time.delayedCall(800, () => ui.toast('늑대는 무리 지어 포위. 한 마리씩 달려드는 순간(직선 예고)에 구르기', 'warn'));
    }
    if (this.map.id === 'mine' && !run.save.flags.mineVisited) {
      run.save.flags.mineVisited = true;
      this.time.delayedCall(800, () => ui.toast('해골은 쓰러져도 다시 기상. 뼈 무더기를 연속 공격 마지막 타·기술로 파괴', 'warn'));
      this.time.delayedCall(4200, () => ui.toast('바닥의 가시 함정: 붉게 깜빡인 뒤 솟아오름'));
    }
    if (this.map.id === 'swamp' && !run.save.flags.swampVisited) {
      run.save.flags.swampVisited = true;
      this.time.delayedCall(800, () => ui.toast('짙은 안개로 좁아진 시야. 초록 독 웅덩이는 밟는 동안 계속 피해', 'warn'));
      this.time.delayedCall(4400, () => ui.toast('늪 마녀는 붙으면 순간이동. 마녀가 마법 지팡이를 갖고 있다는 소문…'));
    }
    if (this.map.id === 'antler' && !this.practice) this.time.delayedCall(900, () => ui.toast('돌진 예고선이 뜨면 얼음 기둥 뒤로. 기둥을 들이받은 큰사슴은 멍해진다', 'warn'));
    if (this.map.id === 'throne' && !this.practice) {
      const n = run.save.winter.names.length;
      this.time.delayedCall(900, () => ui.toast(n ? `찾아낸 이름 「${nameSoFar(run.save.winter.names)}」. 공격 ${n}가지가 약해진다` : '이름을 모르는 겨울. 고개와 호수의 선돌에 이름 조각이 있다고 한다', n ? 'good' : 'warn'));
    }
    if (this.map.id === 'watch' && this.startInfo.arrive !== 'c') this.time.delayedCall(900, () => ui.toast('푸른 고리가 뜨면 손을 멈추기. 참고 기다리면 자세가 무너진다', 'warn'));
    if (this.map.id === 'lake' && run.save.winter.lake.length < 2) this.time.delayedCall(900, () => ui.toast('금이 간 짙은 얼음은 살얼음. 오래 서 있으면 깨진다', 'warn'));
    if (this.map.id === 'pass' && !run.save.winter.asked && !run.save.winter.fires.length && run.save.level >= HARD_FROM) this.time.delayedCall(700, () => askWinter(() => this.scene.restart(this.startInfo)));
    else if (this.map.id === 'pass' && !run.save.winter.fires.length) this.time.delayedCall(900, () => ui.toast('앞을 가리는 눈보라. 지도의 하늘빛 표시를 따라 꺼진 화톳불부터 찾기', 'warn'));
    if (this.map.id === 'volcano' && !run.save.flags.volcanoVisited) {
      run.save.flags.volcanoVisited = true;
      this.time.delayedCall(800, () => ui.toast('용암은 통행 불가. 분화구가 붉게 달아오르면 곧 불기둥', 'warn'));
    }
    if (this.practice) this.practiceFrom = this.time.now;
    else if (this.map.id === 'peak') this.time.delayedCall(900, () => ui.toast('드래곤이 불을 뿜고 나면 목의 열기 배출구 노출. 그때가 기회', 'warn'));
    if (this.map.id === 'lair') this.time.delayedCall(900, () => ui.toast('히드라가 진흙에서 솟아오른 직후, 머리가 땅에 박혀 무방비', 'warn'));
    if (this.map.id === 'quarry') this.time.delayedCall(900, () => ui.toast('골렘이 땅을 내리친 직후, 가슴의 심장석이 약점', 'warn'));
    maybeGoldSlime(this);
    maybeTreasureGoblin(this);
    scheduleHorde(this);
    if (run.save.quests.list.length === 0) fillQuests(run.save.quests, run.save.flags, Math.random);
    if (this.map.id === 'dungeon' && !run.save.flags.dungeonVisited) {
      run.save.flags.dungeonVisited = true;
      this.time.delayedCall(700, () => ui.toast('철창을 여는 조건: 방의 몬스터 전멸'));
    }
    if (this.map.depth) {
      if (this.map.depth > run.save.deepest) {
        const titles = earnedTitles(run.save);
        run.save.deepest = this.map.depth;
        newTitles(this, titles, 2500);
        if (this.map.depth > 1) this.time.delayedCall(700, () => ui.toast(`최고 기록: 지하 ${this.map.depth}층`, 'good'));
      }
      if (this.map.depth === 1) this.time.delayedCall(900, () => ui.toast('들어올 때마다 바뀌는 굴. 계단(▼)은 더 깊이, 푸른 문은 요새로'));
      this.askBlessings();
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
      if (d >= 3) this.time.delayedCall(900, () => ui.toast(`${this.map.name} · 몬스터 Lv ${run.zoneLv} (나보다 ${d} 높음: 주는 피해 −${Math.round((1 - gapHere().dealt) * 100)}%)`, 'warn'));
      else if (d <= -6) this.time.delayedCall(900, () => ui.toast(`${this.map.name} · 몬스터 Lv ${run.zoneLv} (너무 쉬운 곳: 경험치 ${Math.round(levelGap(run.save.level, run.zoneLv).exp * 100)}%)`));
    }
  }

  /** 고를 축복이 있으면 고르게 한다 (고르는 동안 게임은 멈춘다) */
  private askBlessings() {
    if (!run.save.deep || picksDue(run.save.deep) <= 0) return;
    this.time.delayedCall(450, () => {
      if (this.player.dead || this.leaving) return;
      resetControls();
      ui.pickBlessings(() => {
        this.bigMoment(0xffd27a);
        ui.toast('축복 획득 (메뉴 → 능력에서 확인)', 'good', '#ffd27a');
      });
    });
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
  // 의뢰
  // ---------------------------------------------------------------------------

  questEvent(ev: QuestEvent) {
    const fin = questProgress(run.save.quests, ev);
    for (const q of fin) {
      sfx('success');
      ui.toast(`📜 의뢰 완료: ${questTitle(q)} — 요새의 의뢰 게시판에서 보상 수령`, 'good', '#ffe08a');
    }
    if (fin.length) persist();
  }

  /** 동행 중인 용병 */
  get party(): readonly Companion[] {
    return this.companions;
  }

  /** 거인과 싸우는 동안 안개를 밀어내 온몸이 보이게 한다 */
  openFog(on: boolean) {
    if (this.fog) this.tweens.add({ targets: this.fog, scale: on ? 13 : 8, duration: 900 });
  }

  /** 늪의 안개: 밤에는 어둠과 겹쳐 앞이 안 보이므로 물들이면서 옅게 */
  shadeFog(color: number, dark: number) {
    this.fog?.setTint(color).setAlpha(FOG.alpha * (1 - 0.6 * dark));
  }

  /** 요새: 건물 앞에서 말 걸기 · 허수아비 */
  private setupTown() {
    for (const id of ['inn', 'hall', 'tower'] as const) this.addNpc(id, DOORS[id].x - (id !== 'tower' && isCute(this.map) ? 13 : 0), DOORS[id].y); // 새 그림은 문이 조금 왼쪽에
    ui.hooks.practice = (id, lv) => this.startPractice({ id, lv });
    const dummy = new Dummy(this, (DUMMY_AT.x + 0.5) * TILE, (DUMMY_AT.y + 0.6) * TILE, (n) => ui.toast(`허수아비 10초 측정: 초당 피해 ${n.toLocaleString('ko-KR')} (방어력 0 · 레벨 차 없음)`, 'good'));
    this.enemies.add(dummy);
    dummy.anchor();
  }

  /** 연습을 시작한다 · 같은 상대와 다시 한다 */
  private startPractice(practice: Practice) {
    if (this.leaving) return;
    this.leaving = true;
    ui.clearToasts();
    sfx('travel');
    resetControls();
    persist();
    const { map, at } = arenaOf(practice.id);
    const cam = this.cameras.main;
    cam.fadeOut(260, 0, 0, 0);
    cam.once('camerafadeoutcomplete', () => this.scene.restart({ map, arrive: 'a', pos: at && { x: at.x * TILE, y: at.y * TILE }, practice }));
  }

  private practiceFrom = 0;
  /** 연습이 끝났다 (이기거나 쓰러지거나). 다시 하거나 요새로 */
  private practiceOver(won: boolean) {
    const p = this.practice!;
    const sec = Math.round((this.time.now - this.practiceFrom) / 1000);
    const left = this.boss?.alive ? Math.max(1, Math.round((this.boss.hp / this.boss.maxHp) * 100)) : 0;
    if (won) this.player.invulnUntil = Infinity; // 남은 졸개에게 쓰러지지 않게
    this.time.delayedCall(won ? 1400 : 900, () => {
      if (this.leaving) return;
      resetControls();
      const name = `${BOSS_INFO[p.id].short}${p.lv ? ` 각성 ${p.lv}단계` : ''}`;
      ui.dialog({
        title: won ? '연습 종료: 승리' : '연습 종료: 패배',
        text: `${name}\n걸린 시간 ${Math.floor(sec / 60)}분 ${sec % 60}초${won ? '' : `, 남은 체력 ${left}%`}\n\n쓴 물약과 궁극기는 원상 복구.`,
        choices: [
          { label: '다시 연습', primary: true, action: () => this.startPractice(p) },
          { label: '요새로', action: () => this.travel('town', 'a') },
        ],
      });
    });
  }

  /** 요새에 들어왔을 때: 아직 못 본 이야기 */
  private townNews() {
    if (run.save.migrated) return;
    const scene = pendingChapter(run.save);
    if (!scene) return;
    this.time.delayedCall(900, () => {
      if (this.leaving || ui.isOpen()) return; // 다음에 들어올 때 다시
      resetControls();
      ui.chapter(scene, () => scene.id === 'c5' && this.townNews()); // 5장이 끝나면 곧 첫눈
    });
  }

  private resting = false;
  /** 모닥불 · 여관에서 쉬기 */
  private rest(price: number) {
    if (this.resting) return;
    this.resting = true;
    const cam = this.cameras.main;
    cam.fadeOut(500, 0, 0, 0);
    this.time.delayedCall(700, () => {
      this.resting = false;
      const { clock } = restTo(run.save.clock);
      run.save.gold = Math.max(0, run.save.gold - price); // 값은 정말 쉴 때 낸다 (그 사이 요새를 나가면 내지 않는다)
      persist();
      run.save.clock = clock;
      run.save.restAt = Math.max(1, Math.floor(run.save.stats.playMs));
      if (!this.player.dead) this.player.hp = stats().maxHp;
      persist();
      // 그새 지도를 떠나는 중이면 밝히지 않는다 (떠나는 어두워짐이 끊기면 이동이 끝나지 않는다)
      if (!this.leaving) cam.fadeIn(700, 0, 0, 0);
      sfx('success');
    });
  }

  addNpc(id: NpcId, x: number, y: number) {
    if (id === 'campfire' || id === 'inn' || id === 'hall' || id === 'tower') {
      // 불 그림은 이미 있으니 말을 걸 자리와 이름만
      const sprite = this.add.sprite(x, y, 'px').setVisible(false);
      this.add.text(x, y - (id === 'campfire' ? 22 : 24), NPC_NAMES[id] ?? '', { fontFamily: 'system-ui, sans-serif', fontSize: '6px', color: '#ffe9b0', stroke: '#000000', strokeThickness: 2 }).setOrigin(0.5, 1).setResolution(6).setDepth(9000);
      this.npcs.push({ id, sprite });
      return;
    }
    const sprite = this.add.sprite(x, y, `npc-${id}`).setOrigin(0.5, 0.75).setDepth(y);
    const stone = !!this.lpc?.open && id === 'waypoint';
    if (stone) {
      tidy(this.add.image(x, y + 4, 'lpc-town', 'waystone')).setOrigin(0.5, 1).setScale(0.5).setDepth(y + 4);
      if (!settings.lowFx) {
        const glow = this.add.image(x, y - 14, 'glow').setTint(0x6ac8ff).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.25).setDepth(y + 5);
        this.tweens.add({ targets: glow, alpha: 0.5, yoyo: true, repeat: -1, duration: 1300, ease: 'Sine.easeInOut' });
      }
    }
    const fresh = stone || (this.lpc?.town?.person(id, x, y) ?? false); // 새 그림이면 예전 모습은 숨긴다
    sprite.setVisible(!fresh);
    if (!fresh) this.add.image(x, y + 1, 'shadow').setDepth(1);
    this.add
      .text(x, y - (fresh ? (id === 'waypoint' || id === 'board' ? 33 : 25) : 14), NPC_NAMES[id] ?? '', {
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
    this.keys = kb.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,J,K,L,F,U,E,Q,R,I,SPACE,SHIFT,ESC') as Record<string, Phaser.Input.Keyboard.Key>;
    this.keys.K.on('down', () => (controls.dodgeQueued = true));
    this.keys.SHIFT.on('down', () => (controls.dodgeQueued = true));
    this.keys.L.on('down', () => (controls.buffQueued = true));
    this.keys.F.on('down', () => (controls.buffQueued = true));
    this.keys.U.on('down', () => (controls.ultQueued = true));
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

    if (this.physics.world.isPaused && time >= this.combat.hitStopUntil) this.physics.world.resume();

    if (!this.player.dead) {
      this.sky.update(time, delta);
      this.daylight.update(time, delta);
    }
    playMusic(trackFor(this.map.id, this.boss?.alive && this.boss.aggro ? this.boss.kind : null));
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
    updateTraps(this, time);
    this.lpc?.update(delta, this.player.x, this.player.y);
    updatePoison(this, time);
    this.combat.updateDots(time);
    this.combat.updateMarks(time);
    this.combat.updateFires(time);
    this.fog?.setPosition(this.player.x, this.player.y - 4);
    this.fx.follow(this.cameras.main);
    updatePickups(this, time, delta);
    this.updateLights(time);
    if (this.leaving || this.player.dead) return;
    updateHorde(this, time);
    this.open?.update(time);
    this.winter?.update(time, delta);
    this.folk?.update(time, delta);
    this.open?.giants.camera();
    this.updateInteract();
    updateBlocked(this);
    updateRecall(this, time);
    updateChests(this);
    checkExits(this);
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
    for (const f of this.combat.fires) L.push({ x: f.x, y: f.y, r: 14 });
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

  private updateInteract() {
    let best: NpcId | null = null;
    let bestD = 24;
    const calm = !this.map.open || !this.livingEnemies().some((e) => e.aggro);
    for (const n of this.npcs) {
      if (QUIET.has(n.id) && !calm) continue; // 싸우는 동안에는 공격 버튼을 빼앗지 않는다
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
        ui.hereAt = { x: this.player.x / TILE, y: this.player.y / TILE };
        ui.talk(best);
      }
    }
  }

  travel(to: MapId, arrive: string, depth?: number, pos?: { x: number; y: number }) {
    if (this.leaving) return;
    this.leaving = true;
    if (this.folk instanceof FieldPeople) this.folk.depart(to);
    this.player.invulnUntil = Infinity; // 화면이 어두워지는 동안 맞아 죽지 않게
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
      for (const o of this.owed) spawnPickup(this, 'item', o.x, o.y, 1, o.item);
      for (const pk of this.pickups) {
        if (pk.kind === 'potion' && run.save.potions >= POTION_MAX) continue;
        if (pk.kind !== 'item' || !pk.item || run.save.inventory.length < INVENTORY_MAX) {
          collect(this, pk);
        } else if (stashItem(pk.item)) {
          stashed++;
          if (pk.item.rarity >= 3) run.save.stats.legendaries++;
        } else {
          soldGold += sellItem(pk.item).gold;
        }
      }
    }
    this.pickups = [];
    if (stashed > 0) ui.toast(`가방이 넘쳐 장비 ${stashed}개 초과 보관. 정리할 때까지 새 장비 획득 불가`, 'warn');
    if (soldGold > 0) ui.toast(`가방에 더 담을 수 없어 남은 장비를 ${soldGold} G에 판매`, 'warn');
    persist();
    const cam = this.cameras.main;
    cam.fadeOut(220, 0, 0, 0);
    cam.once('camerafadeoutcomplete', () => this.scene.restart({ map: to, arrive, depth, pos }));
  }

  // ---------------------------------------------------------------------------
  // 줍는 것들
  // ---------------------------------------------------------------------------

  floatAt(x: number, y: number, text: string, color: string, size: number, kind: FloatKind = 'text') {
    const cam = this.cameras.main;
    this.game.events.emit(EV.float, (x - cam.worldView.x) * cam.zoom, (y - cam.worldView.y) * cam.zoom, text, color, size, kind);
  }

  // ---------------------------------------------------------------------------
  // ArenaApi (플레이어가 부르는 것)
  // ---------------------------------------------------------------------------

  playerBlast(x: number, y: number, radius: number, spec: BlastSpec, only?: Enemy): number {
    return this.combat.playerBlast(x, y, radius, spec, only);
  }

  boltTo(e: Enemy, mult: number) {
    this.combat.boltTo(e, mult);
  }

  ultTargets(): Enemy[] {
    return this.combat.ultTargets();
  }

  playerUlt(list: Enemy[], mult: number, o: UltHit): number {
    return this.combat.playerUlt(list, mult, o);
  }

  onUltStart(name: string, color: number, ms: number) {
    this.combat.newCast();
    this.combat.ultStagger(ms);
    this.game.events.emit(EV.ult, name, color, ms);
  }

  /** 두 높이 사이에 닫힌 철창이 있는가 (궁극기가 다음 방까지 닿지 않게) */
  gateBetween(y0: number, y1: number): boolean {
    const lo = Math.min(y0, y1);
    const hi = Math.max(y0, y1);
    for (const g of this.gates.values()) if (!g.open && g.zones.some((z) => z.y > lo && z.y < hi)) return true;
    return false;
  }

  playerStrike(spec: StrikeSpec): number {
    return this.combat.playerStrike(spec);
  }

  passPoison(e: Enemy, perSec: number, ms: number, range: number) {
    this.combat.passPoison(e, perSec, ms, range);
  }

  stackPoison(e: Enemy, perSec: number, max: number, ms: number) {
    return this.combat.stackPoison(e, perSec, max, ms);
  }

  statesOf(e: Enemy) {
    return this.combat.statesOf(e);
  }

  ripen(e: Enemy) {
    this.combat.ripen(e);
  }

  shock(e: Enemy, pct: number, ms: number) {
    this.combat.shock(e, pct, ms);
  }

  techDot(e: Enemy, kind: 'fire' | 'bleed' | 'poison', perSec: number, ms: number) {
    this.combat.techDot(e, kind, perSec, ms);
  }

  spawnFire(x: number, y: number) {
    this.combat.spawnFire(x, y);
  }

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

  enemiesNear(x: number, y: number, range: number): Enemy[] {
    return this.livingEnemies()
      .map((e) => ({ e, d: Phaser.Math.Distance.Between(x, y, e.x, e.y) }))
      .filter((o) => o.d <= range)
      .sort((a, b) => a.d - b.d)
      .map((o) => o.e);
  }

  floatText(x: number, y: number, text: string, color: string, size: number) {
    this.floatAt(x, y, text, color, size);
  }

  /** 넓은 지도에서 싸우지 않을 때는 빨리 걷는다 */
  roamSpeed(lastFightAt: number): number {
    return this.open?.roaming(lastFightAt) ? OPEN.roamSpeed : 1;
  }

  rally(x: number, y: number, range: number, cry = '뿌우우-!') {
    sfx('roar');
    this.floatAt(x, y - 24, cry, '#ffe06a', 16);
    for (const e of this.enemiesNear(x, y, range)) e.notice();
  }

  onEnemyDot(enemy: Enemy, amount: number, color: string) {
    this.floatAt(enemy.x + Phaser.Math.Between(-4, 4), enemy.y - enemy.displayHeight, String(amount), color, 11);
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
    if (this.practice) return this.practiceOver(false);
    const s = run.save;
    s.stats.deaths++;
    const lost = Math.floor(s.gold * DEATH_GOLD_LOSS);
    s.gold -= lost;
    // 굴에서 쓰러지면 도전이 끝난다
    let deepNote = '';
    if (this.map.depth && s.deep) {
      deepNote = `\n\n이번 도전: 지하 ${s.deep.start}층 → ${s.deep.floor}층, 축복 ${s.deep.picks.length}개. 축복은 사라졌지만 최고 기록(${s.deepest}층)은 유지.`;
      s.deep = null;
      if (s.portal?.map === 'deep') s.portal = null;
    }
    persist();
    this.time.delayedCall(900, () => {
      ui.dialog({
        title: '쓰러졌다…',
        text: `정신을 잃은 뒤, 순찰병의 손에 요새로 귀환.${lost > 0 ? `\n치료비로 ${lost} G 지불.` : ''}${deepNote}`,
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
    if (this.practice) {
      // 보상도 기록도 없다. 싸움에 쓰이는 처치 효과(회복 · 폭발)만 그대로
      sfx(enemy === this.boss ? 'bossDown' : 'kill');
      this.killEffects(enemy);
      if (enemy === this.boss && !this.player.dead) this.practiceOver(true);
      return;
    }
    run.save.stats.kills++;
    sfx(enemy === this.boss ? 'bossDown' : 'kill');
    const codexKind = enemy.elite ? 'elite' : enemy.kind;
    if (codexKill(codexKind)) {
      this.time.delayedCall(300, () => sfx('codex'));
      this.time.delayedCall(300, () => ui.toast(`📖 도감에 새 몬스터 등록: ${enemy.elite ? '고블린 정예' : (enemy.variant ? FOE_STATS[VARIANTS[enemy.variant].base].name : enemy.stats.name).replace(/^(단단한|흉포한|날쌘) /, '')} (공격력 +0.5%)`, 'good'));
    }
    if (enemy.room >= 0) {
      this.roomAlive[enemy.room]--;
      if (this.roomAlive[enemy.room] <= 0) openGate(this, String(enemy.room + 1));
    }

    // 연속 처치
    const now = this.time.now;
    this.combo = now <= this.comboUntil ? this.combo + 1 : 1;
    this.comboUntil = now + COMBO_WINDOW_MS;
    if (this.combo > run.save.stats.bestCombo) run.save.stats.bestCombo = this.combo;

    const giant = isGiant(enemy.kind);
    const sc = giant ? { ...tierScale(this, enemy), ...rewardScale(run.zoneLv), level: run.zoneLv } : tierScale(this, enemy);
    const kind: DropKind = enemy.elite ? 'elite' : enemy.kind;
    const awakenLv = enemy.awaken; // 각성 · 균열 보스
    const bossTier = awakenLv > 0 ? (isWinterBoss(enemy.kind) ? 9 : 8) : enemy.kind === 'chief' ? 3 : enemy.kind === 'bigwolf' ? 5 : enemy.kind === 'golem' ? 6 : enemy.kind === 'hydra' ? 7 : enemy.kind === 'dragon' ? 8 : isWinterBoss(enemy.kind) ? 9 : 0;
    const tier = bossTier || (giant ? GIANTS[this.map.id as RegionId]!.tier : Math.max(1, this.map.tier));
    let table: DropTable = DROPS[kind];
    // 고개와 호수의 몬스터는 서리 결정을 떨어뜨린다 (승급 재료)
    if (this.winter && !bossTier) table = { ...table, materials: [...(table.materials ?? []), enemy.champion || enemy.elite ? { id: 'rime', chance: 1, min: 2, max: 3 } : { id: 'rime', chance: winterHard() ? 0.35 : 0.25, min: 1, max: 1 }] };
    const body = this.map.depth || this.map.body ? DEEP_BODY[kind] : undefined;
    if (body) table = { ...table, exp: (this.map.depth ? 10 : mobExp(sc.level)) * body.reward, gold: [4 * body.reward, 8 * body.reward], itemChance: Math.max(0.1, table.itemChance) };
    if (enemy.champion) {
      const k = CHAMPION.rewardMult;
      table = { ...table, exp: table.exp * k, gold: [table.gold[0] * k, table.gold[1] * k], itemChance: 1, minRarity: Math.max(1, table.minRarity ?? 0) as 1 };
    }
    if (enemy.rewardMult !== 1) {
      const k = enemy.rewardMult;
      table = { ...table, exp: table.exp * k, gold: [table.gold[0] * k, table.gold[1] * k], itemChance: Math.min(1, table.itemChance * k) };
    }
    const b = build();
    const hunter = b.powers.has('hunter');
    const drop = rollDrop(table, tier, Math.random, {
      itemChance: (hunter ? POWER_FX.hunter.itemChance : 1) * b.fortune,
      luck: (hunter ? POWER_FX.hunter.luck : 1) * b.fortune,
      pity: run.save.pity,
    });
    if (kind === 'treasure') {
      // 보물 고블린: 장비 두 개 더
      for (let i = 0; i < 2; i++) drop.items.push(makeItem(tier, Math.random, { minRarity: 1, luck: b.fortune * 1.5 }));
    }
    trackPity(drop);
    // 지역 한정 장비
    if (this.open && !bossTier && enemy.variant !== 'mini') {
      const king = !!enemy.variant && !!VARIANTS[enemy.variant].king;
      dropRegional(this, drop, king ? 'king' : enemy.variant && VARIANTS[enemy.variant].hunter ? 'camp' : enemy.elite || enemy.champion ? 'elite' : 'mob', b.fortune);
    }
    // 보스는 새 부위(투구 · 장갑 · 신발 · 반지)도 하나 준다
    if (bossTier) {
      const slot = EXTRA_SLOTS[Math.floor(Math.random() * EXTRA_SLOTS.length)];
      drop.items.push(makeItem(bossTier, Math.random, { slot, minRarity: awakenLv > 0 ? 3 : (table.minRarity ?? 1), luck: b.fortune }));
    }
    if (awakenLv > 0) {
      const asc = awakenScale(awakenLv, isWinterBoss(enemy.kind));
      // 골드는 드래곤 기준 (초반 보스도 각성하면 드래곤 급이므로)
      const dg = isWinterBoss(enemy.kind) ? DROPS[enemy.kind].gold : DROPS.dragon.gold;
      drop.gold = Math.round((dg[0] + Math.random() * (dg[1] - dg[0])) * asc.gold);
      for (let i = 0; i < asc.bonusItems; i++) drop.items.push(makeItem(bossTier, Math.random, { minRarity: 3, allowBoss: true, luck: b.fortune }));
      if (Math.random() < sealedChance(awakenLv, enemy.rift)) {
        drop.items.push(setPiece('sealed', 8, b.fortune));
        this.time.delayedCall(500, () => ui.toast('봉인 수호자 세트 조각 등장!', 'item', '#b48aff'));
      }
    }
    const x = enemy.x;
    const y = enemy.y;
    if (kind === 'goldslime' || kind === 'treasure') drop.gold = Math.round(drop.gold * sc.gold);
    const night = nightHere(this.map.id, run.save.clock);
    if (giant) drop.gold = Math.round(drop.gold * sc.gold);
    drop.gold = Math.round(drop.gold * b.goldMult * (night ? NIGHT_BONUS.gold : 1));
    // 보석
    const gemSrc: GemSource = bossTier || giant || kind === 'treasure' ? 'boss' : enemy.champion || enemy.elite || kind === 'goldslime' ? 'champion' : 'normal';
    const gemTier = this.map.depth ? 2 + Math.floor(this.map.depth / 2) : tier;
    for (let i = 0; i < (bossTier ? 3 : giant ? 2 : 1); i++) {
      const g = rollGem(gemTier, gemSrc, Math.random, b.fortune - 1);
      if (g) spawnPickup(this, 'gem', x, y, 1, undefined, undefined, g);
    }
    // 기술 룬 (보스 확정, 강화 몬스터 · 정예 가끔)
    if (bossTier || enemy.champion || enemy.elite) {
      const rune = rollRune(awakenLv > 0 ? awakenLevelOf(enemy.kind, enemy.rift) + awakenLv : sc.level, bossTier ? 'boss' : 'champion', Math.random, { theme: runeTheme(this.map.id), has: (t) => hasRuneType(run.save.techs, t), legend: awakenLv >= LEGEND_DROP.stage });
      if (rune) {
        run.save.techs.bag[rune] = (run.save.techs.bag[rune] ?? 0) + 1;
        this.time.delayedCall(400, () => ui.toast(`✧ ${runeName(rune)} 획득 (메뉴 → 스킬)`, 'item', RUNES[parseRune(rune)!.type].color));
      }
    }
    // 보스 세트 조각
    const setId = SET_OF_BOSS[enemy.kind];
    if (setId) {
      const firstKill = (run.save.codex.kills[enemy.kind] ?? 0) <= 1;
      if (firstKill || Math.random() < SET_DROP_CHANCE) {
        const piece = setPiece(setId, bossTier, b.fortune);
        if (awakenLv > 0 && AWK_MULT[BASE_BY_ID[piece.base].tier]) piece.awk = true;
        drop.items.push(piece);
      }
    }
    spawnDrop(this, drop, x, y, bossTier || giant || kind === 'goldslime' || kind === 'treasure' ? 10 : enemy.champion ? 5 : 3);
    if (kind === 'goldslime') {
      this.cameras.main.flash(200, 255, 220, 90);
      ui.toast('황금 슬라임 처치! 쏟아지는 금화', 'item', '#ffd54a');
    } else if (kind === 'treasure') {
      this.cameras.main.flash(220, 255, 220, 90);
      this.cameras.main.shake(200, 0.006);
      ui.toast('보물 고블린 처치! 자루가 터지며 쏟아지는 보물', 'item', '#ffd54a');
      this.questEvent({ type: 'treasure' });
    } else if (enemy.champion) {
      this.floatAt(x, y - 14, '강화 몬스터 처치!', '#ffd27a', 14);
    }

    this.open?.onKilled(enemy);
    this.killEffects(enemy);

    const bonus = comboExpBonus(this.combo);
    const baseExp = awakenLv > 0 ? awakenedExp(enemy.kind as BossId, awakenLv, run.save.level, enemy.rift) : drop.exp * sc.exp * levelGap(run.save.level, sc.level).exp;
    const exp = Math.round(baseExp * (1 + bonus) * (night ? NIGHT_BONUS.exp : 1));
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
      const main = mainUnlockedAt(weaponType(), mastery);
      if (main) {
        // 처음 열린 주력 기술은 바로 공격 버튼에 넣어 준다 (그 뒤로는 직접 고른다)
        const first = !run.save.techs.main[weaponType()] && main.mastery === 1;
        if (first) run.save.techs.main[weaponType()] = main.id;
        this.bigMoment(0x8ac8ff);
        ui.banner(`주력 기술 「${main.name}」 해금!`, first ? '공격 버튼을 누르고 있으면 연속 발동. 마나가 바닥나면 평타로 회복' : `${main.desc} (메뉴 → 스킬에서 고르기)`, '#8ac8ff');
      } else if (mastery === EVO_MASTERY) {
        this.bigMoment(0xffd27a);
        ui.banner(`${name} 숙련 ${mastery} · 주력 기술 진화!`, '기술마다 두 갈래 중 하나. 메뉴 → 스킬에서 선택, 언제든 변경', '#ffd27a');
      } else if (un) {
        this.bigMoment(0xffb070);
        ui.banner(`${name} 숙련 ${mastery} · 「${un.name}」 해금!`, un.desc, '#ffb070');
      } else {
        ui.toast(`${name} 숙련도 ${mastery} 달성! 공격력 +0.6%${mastery % 5 === 0 ? ', 치명타 +1%' : ''}`, 'good');
      }
    }

    if (COMBO_MILESTONES.includes(this.combo)) this.comboMilestone();

    this.questEvent({ type: 'kill', kind: enemy.elite ? 'goblin' : enemy.kind, champion: !!enemy.champion, map: this.map.id });
    if (this.combo >= 10) this.questEvent({ type: 'combo', n: this.combo });
    if (enemy.rift) onRiftCleared(this, x, y);
    else {
      const titles = earnedTitles(run.save);
      if (enemy.kind === 'chief') onChiefDefeated(this, x, y);
      if (enemy.kind === 'bigwolf') onWolfDefeated(this, x, y);
      if (enemy.kind === 'golem') onGolemDefeated(this, x, y);
      if (enemy.kind === 'hydra') onHydraDefeated(this, x, y);
      if (enemy.kind === 'stag') onStagDefeated(this, x, y);
      if (enemy.kind === 'vice') onViceDefeated(this, x, y);
      if (enemy.kind === 'nameless') onNamelessDefeated(this, x, y, awakenLv);
      else if (enemy.kind === 'dragon') onDragonDefeated(this, x, y, awakenLv);
      else if (awakenLv > 0) stageUp(this, enemy.kind as BossId, awakenLv);
      if (bossTier || giant) newTitles(this, titles, 4500);
    }
    if (enemy.kind === 'witch' && !run.save.flags.staffFound) onFirstStaff(this, x, y);
  }

  /** 처치했을 때 도는 능력: 회복 · 재사용 단축 · 시체 폭발 */
  private killEffects(enemy: Enemy) {
    const b = build();
    this.player.onKill(this.time.now, enemy === this.boss || isGiant(enemy.kind));
    if (!this.player.dead) this.combat.runeKill(enemy);
    if ((b.powers.has('corpseblast') || b.blast) && !this.player.dead) this.combat.corpseBlast(enemy.x, enemy.y, b.powers.has('corpseblast') && b.blast);
    const heal = skillFx().healOnKillPct;
    if (heal > 0 && !this.player.dead && run.hp < stats().maxHp) {
      const before = this.player.hp;
      this.player.hp += Math.max(1, stats().maxHp * heal);
      if (this.player.hp > before) this.onPlayerHealed(this.player.hp - before);
    }
  }

  /** 잔불 각인 포인트 획득 */
  emberPoint() {
    const p = this.player;
    this.floatAt(p.x, p.y - 28, '✦ 잔불 각인 +1', '#ffb050', 16);
    sfx('levelup');
    const left = emberLeft(run.save.ember);
    ui.toast(`잔불 각인 포인트 획득 (남은 ${left}점 · 메뉴 → 스킬)`, 'good');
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
    spawnDrop(this, { exp: 0, gold: g, items: [], potions: 0, materials: {} }, p.x, p.y - 4, 6);
    this.cameras.main.flash(120, 255, 240, 160);
    vibrate(40);
  }

  levelUp(from = run.save.level - 1) {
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
    const news = [...rewardsBetween(from, run.save.level), ...buffsUnlockedBetween(from, run.save.level).map((d) => `버프 「${d.name}」`)];
    if (news.length) {
      this.time.delayedCall(700, () => {
        sfx('legend');
        ui.banner('새로운 해금!', `${news.join(' · ')} (가방 메뉴 → 스킬)`, '#ffd27a');
      });
    }
    vibrate(60);
    persist();
  }

  summonMinions(x: number, y: number) {
    const bk = this.boss?.kind;
    sfx('roar');
    if (bk !== 'nameless') ui.toast(bk === 'vice' ? '울리는 종소리! 얼음 밑에서 올라오는 가라앉은 파수꾼' : bk === 'stag' ? '큰사슴의 긴 울음! 눈 속에서 뛰쳐나오는 서리 늑대' : bk === 'bigwolf' ? '거대 늑대의 울부짖음! 달려오는 무리' : bk === 'hydra' ? '히드라의 포효! 늪에서 튀어나오는 독두꺼비' : bk === 'dragon' ? '드래곤의 포효! 화산 곳곳에서 날아드는 드레이크' : bk === 'golem' ? '골렘의 땅울림! 광산 깊은 곳에서 기어 나오는 무언가' : '족장의 함성! 몰려오는 졸개들', 'warn');
    const kinds = MINIONS[(bk ?? 'chief') as LairBoss];
    // 각성한 보스의 졸개도 함께 강해진다 (보스 배율의 절반쯤)
    // 초반 지역 · 균열에서도 드래곤 급 졸개가 되도록 지금 지도 배율을 되돌려 맞춘다
    const aw = this.boss && this.boss.awaken > 0 && !isWinterBoss(this.boss.kind) ? awakenScale(this.boss.awaken) : null;
    const here = tierScale(this);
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
        const e = makeEnemy(this, kind, sx, sy, false, boostOf(kind), bk === 'stag' || (bk === 'nameless' && kind === 'wolf') ? 'frostwolf' : bk === 'vice' || bk === 'nameless' ? 'drowned' : undefined);
        e.room = -1;
        e.notice();
      });
    });
  }

  onGiantKneel(giant: Enemy) {
    sfx('success');
    this.floatAt(giant.x, giant.y - giant.headRoom * 0.7, giantOf(giant.kind)!.say.kneel, '#ffb060', 18);
  }

  onGiantCrash(giant: Enemy) {
    this.floatAt(giant.x, giant.y - giant.headRoom * 0.8, giantOf(giant.kind)!.say.big, '#ff6a5a', 17);
  }

  onBossPhase(phase: number) {
    if (phase === -2) {
      // 부단장의 받아치기 자세
      if (this.boss) this.floatAt(this.boss.x, this.boss.y - 46, '받아치기 자세! 공격 멈춤', '#9fe0ff', 16);
      return;
    }
    if (phase === -1) {
      // 골렘 심장석 노출: 짧고 눈에 띄게
      const bk = this.boss?.kind;
      const label = bk === 'vice' ? '자세가 무너졌다!' : bk === 'stag' ? '멍해진 큰사슴!' : bk === 'hydra' ? '무방비!' : bk === 'dragon' ? '열기 배출구 노출!' : '심장석 노출!';
      sfx('success');
      if (this.boss) this.floatAt(this.boss.x, this.boss.y - 40, label, bk === 'hydra' ? '#b8ff8a' : bk === 'dragon' ? '#ffe0a0' : '#ff9a50', 16);
      return;
    }
    sfx('phase');
    const bk = this.boss?.kind;
    if (bk === 'dragon') {
      ui.toast(phase === 3 ? '드래곤의 분노! 하늘에서 쉬지 않고 떨어지는 불덩이' : '붉게 달아오른 드래곤의 비늘! 속도 상승, 유성 증가', 'danger');
      this.cameras.main.shake(350, 0.009);
      return;
    }
    ui.toast(
      bk === 'vice' ? '망루에 몰아치는 눈보라! 찌르기 두 번, 얼음 물결 다섯 갈래' : bk === 'stag' ? '큰사슴의 뿔에 휘감기는 눈보라! 새로 솟는 얼음 기둥, 연달아 두 번 돌진' : bk === 'bigwolf' ? '붉게 타오르는 거대 늑대의 눈! 연속 공격 증가' : bk === 'hydra' ? '깨어난 히드라의 세 번째 머리! 물어뜯기와 독 뱉기 증가' : bk === 'golem' ? '붉게 달아오른 골렘의 금! 낙석 증가' : isGiant(bk) ? giantOf(bk)!.say.rage : '족장의 분노! 공격 속도 상승',
      'danger',
    );
    this.cameras.main.shake(250, 0.006);
  }

  /** 바람에 밀린다. 벽 · 얼음 · 출구 쪽으로는 밀리지 않는다 */
  pushPlayer(dx: number, dy: number) {
    const p = this.player;
    const open = (x: number, y: number) => [-5, 5].every((k) => !this.solidAt(x + k, y - 3) && !this.solidAt(x + k, y + 4) && !this.map.exits[tileAt(this.map, Math.floor(x / TILE), Math.floor((y + 10) / TILE)) ?? '']);
    if (open(p.x + dx, p.y)) p.x += dx;
    if (open(p.x, p.y + dy)) p.y += dy;
  }

  /** 겨울의 왕좌: 싸움의 고비마다 */
  onWinterBeat(beat: WinterBeat) {
    const { boss: b, player: p } = this;
    if (beat === 'night') ui.banner('긴 밤이 내려온다', '타오르는 화로 곁으로! 불은 차례로 옮겨 붙는다', '#9fc8ff');
    else if (beat === 'dawn') {
      sfx('success');
      if (b) this.floatAt(b.x, b.y - 52, '밤이 걷혔다! 빈틈!', '#ffd27a', 16);
    } else if (beat === 'call') {
      sfx('roar');
      this.floatAt(p.x, p.y - 34, '「이그나르드!」', '#ffb43a', 22);
      this.cameras.main.flash(900, 255, 170, 80);
      ui.banner('이그나르드', '이름을 들은 용이 잠결에 숨을 내쉰다. 화로 넷이 모두 살아났다', '#ffb43a');
    } else if (beat === 'ready') ui.toast('🔥 화로 하나가 밝게 타오른다! 그 불에 다가서면 용의 불이 겨울을 덮친다', 'warn');
    else if (b) this.floatAt(b.x, b.y - 52, '얼음이 녹는다!', '#ffb060', 17);
  }

  onBossEnrage(enemy: Enemy) {
    sfx('roar');
    this.cameras.main.shake(400, 0.01);
    this.floatAt(enemy.x, enemy.y - 40, '광폭화!', '#ff4a3a', 18);
    ui.toast('보스 광폭화! 붉은 고리가 차오르면 굴러서 탈출', 'danger');
  }

  onSkeletonDown(enemy: Enemy) {
    if (!run.save.flags.golemDefeated && run.save.stats.kills < 400) this.floatAt(enemy.x, enemy.y - 16, '묵직한 공격으로 파괴!', '#e8e2cc', 11);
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
      this.companions.push(new Companion(this, this.player.x - 14 + slot * 28, this.player.y, id, this as CompanionHost, { interval: mercInterval(id, lv), skillCd, power: mercSkillPower(run.save.level), slot }));
    });
    this.comboWeapon = '';
  }

  mercCombo(id: ComboId): boolean {
    return this.companions.length > 0 && this.combos.has(id);
  }

  onBuffUsed() {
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
    let m = mult * (enemy.exposed ? enemy.exposeMult : 1) * gapHere().dealt;
    if (id === 'archer' && this.combos.has('icearrow') && enemy.stunned) m *= 1.6;
    if (id === 'lancer' && (enemy.stunned || enemy.exposed)) m *= 1.6; // 조합 「틈새 찌르기」
    const crit = Math.random() < gearBonus(run.save.mercs.gear[id]).crit;
    const dmg = computeDamage(this.mercBase(id), m, enemy.exposed ? 0 : enemy.stats.def, crit, Math.random());
    enemy.knockMult = 0.5;
    enemy.takeHit(dmg, crit, Math.atan2(enemy.y - fromY, enemy.x - fromX), false);
    if (stunMs && enemy.alive) enemy.stun(stunMs);
  }

  mercLine(id: MercId, x: number, y: number, angle: number, length: number, width: number, mult: number, stunMs?: number): number {
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const hit = this.livingEnemies().filter((e) => {
      const [dx, dy] = [e.x - x, e.y - y];
      const along = dx * c + dy * s;
      return !e.downed && !e.untargetable && along > -e.radius && along < length + e.radius && Math.abs(dy * c - dx * s) < width + e.radius;
    });
    for (const e of hit) this.mercHit(id, e, x, y, stunMs, mult);
    return hit.length;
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
    p.hp = Math.min(max, p.hp + healAmount(max, run.save.mercs.train[id] ?? 0, run.save.mercs.gear[id]) * mercSkillPower(run.save.level));
    const got = Math.round(p.hp - before);
    if (got > 0) this.floatAt(p.x, p.y - 20, `+${got}`, '#9effb0', 11);
    return got;
  }

  /** 독 웅덩이 (두꺼비·마녀·히드라가 남김) */
  poisonPool(x: number, y: number, radius: number, ms: number, atk: number) {
    const gfx = this.lpc ? this.add.image(x, y, tidyKey(this, 'lpc-pool')).setScale((radius * 2) / 58) : this.add.image(x, y, 'pool').setScale((radius * 2) / 32);
    gfx.setDepth(1.6).setAlpha(0);
    this.tweens.add({ targets: gfx, alpha: 0.85, duration: 200 });
    this.pools.push({ x, y, r: radius, until: this.time.now + ms, atk: Math.round(atk * POISON.poolAtkMult), gfx });
  }

  /** 마녀 순간이동용: (x, y) 에서 min~max 떨어진 빈 땅 */
  /** 곧장 걸어갈 수 있는 빈자리 (물 건너나 벽 뒤가 아닌). 없으면 null */
  openSpotNear(x: number, y: number, min: number, max: number): { x: number; y: number } | null {
    for (let i = 0; i < 12; i++) {
      const s = this.freeSpotNear(x, y, min, max);
      if (!s) return null;
      const n = Math.ceil(Math.hypot(s.x - x, s.y - y) / 6);
      const clear = Array.from({ length: n }, (_, k) => tileAt(this.map, Math.floor((x + ((s.x - x) * k) / n) / TILE), Math.floor((y + ((s.y - y) * k) / n) / TILE))).every((c) => c && !SOLID.has(c));
      if (clear) return s;
    }
    return null;
  }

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

  // ---------------------------------------------------------------------------

  private playIntro() {
    ui.dialog({
      title: STORY.intro.pages[0].title,
      text: firstText(STORY.intro),
      choices: [
        {
          label: '촌장에게 가 본다',
          action: () => {
            run.save.flags.introSeen = true;
            persist();
            ui.toast('촌장 에드릭에게 다가가 말풍선 버튼(오른쪽 아래) 누르기');
          },
        },
      ],
    });
  }
}
