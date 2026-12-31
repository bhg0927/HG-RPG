/**
 * 화면 자동 점검: 모든 지도 · 모든 무기 기술 · 모든 메뉴 탭을 실제 브라우저에서 열어 보고 오류를 찾는다.
 * 규칙 테스트(npm test)는 화면이 깨지는 것을 못 잡으므로 큰 수정 전후에 돌린다.
 *
 *   1) npm run dev -- --port 4199
 *   2) npm run smoke            (캡처를 남기려면: npm run smoke -- 캡처폴더)
 *
 * Playwright 가 필요하다 (게임 자체에는 쓰지 않으므로 package.json 에는 넣지 않았다).
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');

const URL_ = process.env.SMOKE_URL ?? 'http://localhost:4199/';
const OUT = process.argv[2];
if (OUT) mkdirSync(OUT, { recursive: true });
const MAPS = ['town', 'field', 'dungeon', 'forest', 'den', 'swamp', 'lair', 'volcano', 'peak', 'pass', 'antler', 'lake', 'watch', 'throne', 'mine', 'quarry', 'deep'];
const BUFFS = ['cry', 'guard', 'gale', 'infuse', 'counter'];
const TABS = ['bag', 'skills', 'journal', 'stats', 'codex', 'settings'];
const problems = [];
const browser = await chromium.launch();

async function open(label, ctx) {
  const page = await (ctx ? ctx.newPage() : browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }));
  page.on('pageerror', (e) => (problems.push(`[${label}] ${e.message}`), process.env.SMOKE_STACK && console.log(e.stack)));
  page.on('console', (m) => m.type() === 'error' && !/favicon|404|ERR_INTERNET_DISCONNECTED|ERR_FAILED/.test(m.text()) && problems.push(`[${label}] console: ${m.text()}`));
  await page.goto(URL_);
  await page.waitForFunction(() => window.rpg && document.querySelector('.title-logo'), null, { timeout: 15000 });
  await page.evaluate(async () => {
    window.__spawn = await import('/src/scenes/world/spawns.ts');
    const s = window.rpg.run.save;
    s.level = 60; s.gold = 9999; s.potions = 5;
    for (const k of Object.keys(s.flags)) s.flags[k] = k !== 'namelessDefeated'; // 결말은 nameless 에서 따로 본다
    s.story.seen = ['c1', 'c2', 'c3', 'c4', 'c5', 'w1', 'w2', 'w3']; s.winter.asked = true; s.story.forgave = 'yes'; // 요새의 이야기 장면은 story 에서 따로 본다
    for (const w of ['sword', 'axe', 'staff']) s.mastery[w] = 20000;
    window.rpg.run.version++;
  });
  return page;
}
async function go(page, map) {
  await page.evaluate((m) => { window.rpg.ui.hooks.restartWorld({ map: m, arrive: 'a', depth: m === 'deep' ? 3 : undefined }); window.rpg.ui.close(); }, map);
  await page.waitForFunction((m) => { const w = window.game.scene.getScene('world'); return w.map?.id === m && w.player?.active && window.game.scene.isActive('world'); }, map, { timeout: 15000 });
  await page.waitForTimeout(700);
}
const shot = (page, name) => (OUT ? page.screenshot({ path: `${OUT}/${name}.png` }) : null);

async function maps(list) {
  const page = await open('지도');
  for (const m of list) { await go(page, m); await shot(page, `map-${m}`); }
  await page.close();
}
/** 버프 다섯: 버튼을 눌러 켜지는지, 효과가 실제로 드는지, 시간이 지나면 꺼지는지 */
async function buffs() {
  const page = await open('버프');
  await go(page, 'field');
  const hud = await page.evaluate(() => [...document.querySelectorAll('.hb')].filter((e) => !e.classList.contains('off')).map((e) => e.classList[1]).filter((c) => !['menu', 'recall'].includes(c)).join());
  console.log(`  전투 버튼: ${hud}`);
  if (hud !== 'attack,dodge,buff,ult,potion') problems.push(`[버프] 전투 버튼이 다름: ${hud}`);
  await shot(page, 'hud-buttons');
  for (const id of BUFFS) {
    const x = page.locator('.hb.buff');
    await page.evaluate((id) => {
      const w = window.game.scene.getScene('world');
      const p = w.player;
      if (w.open) w.open.paused = true;
      for (const e of w.livingEnemies()) if (e !== w.dummy) { e.tick = () => {}; e.body.reset(8, 8); }
      w.dummy ??= window.__spawn.makeEnemy(w, 'goblin', p.x + 22, p.y);
      w.dummy.tick = () => {}; w.dummy.maxHp = w.dummy.hp = 1e9; w.dummy.thaw(); w.combat.dots.length = 0; w.combat.shocked.delete(w.dummy);
      w.dummy.body.reset(p.x + 22, p.y); p.facing = 0;
      window.rpg.run.save.buff = id; window.rpg.run.hp = window.rpg.run.hp || 1; p.healFull();
      p.endBuff(); p.buffReadyAt = 0; p.invulnUntil = 0;
      window.__was = { dmg: p.dmgBuff(), aspd: p.aspd(w.time.now) };
    }, id);
    await page.waitForTimeout(150);
    const box = await x.boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); // 진짜로 손가락으로 누른다
    await page.waitForTimeout(250);
    await shot(page, `buff-${id}`);
    const r = await page.evaluate(async (id) => {
      const w = window.game.scene.getScene('world');
      const p = w.player;
      const e = w.dummy;
      const until = async (ms) => { const t = w.time.now + ms; const real = Date.now() + 8000; while (w.time.now < t && Date.now() < real) await new Promise((r) => setTimeout(r, 15)); };
      const out = { on: p.buffOn(id), ring: document.querySelector('.hb.buff').classList.contains('active') };
      const hurt = () => { p.invulnUntil = 0; const hp = p.hp; const e0 = e.hp; p.hurt(250, e.x, e.y); const lost = hp - p.hp; p.healFull(); return { lost, back: e0 - e.hp }; };
      if (id === 'cry') out.ok = p.dmgBuff() > window.__was.dmg && p.aspd(w.time.now) > window.__was.aspd;
      if (id === 'guard') { const a = hurt().lost; p.endBuff(); const b = hurt().lost; out.ok = Math.abs(a / b - 0.5) < 0.13; out.n = [a, b]; }
      if (id === 'gale') {
        window.rpg.controls.moveX = -1; await until(120); const fast = Math.abs(p.body.velocity.x); p.endBuff(); await until(60); const slow = Math.abs(p.body.velocity.x); window.rpg.controls.moveX = 0;
        out.ok = Math.abs(fast / slow - 1.3) < 0.03; out.n = [fast, slow];
      }
      if (id === 'infuse') {
        const seen = new Set();
        for (let i = 0; i < 16; i++) { w.combat.hitEnemy(e, 0.01, { heavy: false, knock: 0, fromX: p.x, fromY: p.y }); for (const s of w.combat.statesOf(e)) seen.add(s); await until(200); }
        out.n = [...seen]; out.ok = ['burn', 'chill', 'shock'].every((s) => seen.has(s));
      }
      if (id === 'counter') { const n = []; for (let i = 0; i < 4; i++) n.push(hurt()); out.n = n; out.ok = n.slice(0, 3).every((h) => h.lost === 0 && h.back > 0) && n[3].lost > 0; }
      // 저절로 꺼지고, 대기가 끝나기 전에는 다시 켜지지 않는다
      for (const k in p.buffEnds) p.buffEnds[k] = w.time.now + 60; await until(120); out.off = !p.buffOn();
      window.rpg.controls.buffQueued = true; await until(120); out.wait = !p.buffOn();
      return out;
    }, id);
    console.log(`  버프 ${id}: ${JSON.stringify(r)}`);
    if (!(r.on && r.ring && r.ok && r.off && r.wait)) problems.push(`[버프] ${id}: ${JSON.stringify(r)}`);
  }
  await page.close();
}
/** 주력 기술: 공격 버튼을 누르고 있으면 계속 나가며 마나를 쓰고, 바닥나면 평타로 되찾은 뒤 다시 돌아오는지 */
// v0.8 S4: 진화 18갈래 · 보스 무기 주력 5종 · 주력을 바꾸는 전설 효과
async function evos(part) {
  const page = await open(`진화 ${part}`);
  await go(page, 'field');
  await page.evaluate(() => {
    const w = window.game.scene.getScene('world');
    const { run } = window.rpg;
    if (w.open) w.open.paused = true;
    const p = w.player;
    for (const e of w.livingEnemies()) { e.tick = () => {}; e.body.reset(8, 8); }
    p.hurt = () => false;
    run.save.level = 60;
    for (const t of ['sword', 'axe', 'staff']) run.save.mastery[t] = 12 * 12 * 13 / 2;
    for (const b of Object.keys(run.save.awaken)) run.save.awaken[b].unlocked = 4;
    const home = { x: p.x, y: p.y };
    // 길 위에 세운다 (나무 속에 서면 날아가는 것이 나무에 막힌다)
    const spots = [[2, -28], [-10, -39], [14, -39]];
    window.__blocked = [[44, 14], ...spots].map(([dx, dy]) => w.solidAt(p.x + dx, p.y + dy));
    window.__foes = spots.map(([dx, dy]) => window.__spawn.makeEnemy(w, 'goblin', p.x + dx, p.y + dy));
    window.__foes.forEach((e, i) => { e.maxHp = e.hp = 1e8; e.tick = () => e.body.reset(home.x + spots[i][0], home.y + spots[i][1]); });
    const wait = async (ms) => { const t = w.time.now + ms; while (w.time.now < t) await new Promise((r) => setTimeout(r, 15)); };
    window.__wait = wait;
    // 박자 여섯 번을 쓰고 피해를 잰다. 운(치명타)은 뺀다
    window.__use = async (weapon, main, evo, powers = [], n = 6, solo = false) => {
      window.__foes.forEach((e, i) => { e.tick = () => (solo && i ? e.body.reset(home.x, home.y - 190) : e.body.reset(home.x + spots[i][0], home.y + spots[i][1])); });
      const strays = () => { for (const e of w.livingEnemies()) if (!window.__foes.includes(e)) { e.tick = () => {}; e.body.reset(8, 8); } };
      strays();
      await wait(100);
      const type = { a: 'axe', s: 'staff' }[weapon[0]] ?? 'sword';
      const slots = { twobeat: 'weapon', momentum: 'helmet', twincast: 'gloves', stride: 'boots', prism: 'ring', detonator: 'accessory' };
      const bases = { helmet: 'leather_cap', gloves: 'hide_gloves', boots: 'leather_boots', ring: 'rune_ring', accessory: 'moon_pendant' };
      const eq = { weapon: { uid: 'w', base: weapon.slice(2), rarity: 3, tier: 8, affixes: [], plus: 0 } };
      for (const x of powers) eq[slots[x]] = { ...(eq[slots[x]] ?? { uid: x, base: bases[slots[x]], rarity: 3, tier: 8, affixes: [], plus: 0 }), power: x };
      run.save.equip = eq;
      run.save.techs.sigMain = !main;
      if (main) { run.save.techs.main[type] = main; if (evo) run.save.techs.evo[main] = evo; else delete run.save.techs.evo[main]; }
      run.version++;
      const rnd = Math.random; Math.random = () => 0.65 + rnd() * 0.35;
      p.body.reset(home.x, home.y); p.mainBeat = 0; p.mainCasts = 0; p.mainRunAt = -1e9; p.manaDry = false; p.facing = 0;
      w.combat.dots.length = 0;
      for (const e of window.__foes) { e.hp = 1e8; e.thaw(); w.combat.shocked.delete(e); }
      const states = new Set();
      let walked = false;
      window.rpg.controls.attackHeld = true;
      const from = p.mainCasts;
      const end = w.time.now + 9000;
      while (p.mainCasts < from + n && w.time.now < end) { strays(); run.mana = 999; for (const e of window.__foes) for (const s of w.combat.statesOf(e)) states.add(s); if (p.whirlUntil > w.time.now) walked = true; await new Promise((r) => setTimeout(r, 10)); }
      window.rpg.controls.attackHeld = false;
      const casts = p.mainCasts;
      await wait(2400);
      Math.random = rnd;
      return { dealt: window.__foes.map((e) => Math.round(1e8 - e.hp)), casts, states: [...states], walked };
    };
  });
  const sum = (r) => r.dealt.reduce((a, b) => a + b, 0);
  const use = async (name, args) => {
    const going = page.evaluate((a) => window.__use(...a), args);
    if (name) { await page.waitForTimeout(1500); await shot(page, name); }
    return going;
  };
  const blocked = await page.evaluate(() => window.__blocked);
  if (blocked.slice(1).some(Boolean)) problems.push(`[진화] 허수아비가 막힌 칸에 서 있음: ${blocked}`);
  console.log('  막힌 칸', blocked.join(' '));
  const SETS = { 1: ['k:seal_blade', { spin: ['spin_storm', 'spin_blood'], lunge: ['lunge_flurry', 'lunge_shade'], wave: ['wave_return', 'wave_crescent'] }], 2: ['a:seal_axe', { slam: ['slam_quake', 'slam_lava'], whirl: ['whirl_typhoon', 'whirl_blades'], throw: ['throw_twin', 'throw_orbit'] }], 3: ['s:seal_staff', { fireball: ['fireball_meteor', 'fireball_scatter'], chain: ['chain_smite', 'chain_overload'], frost: ['frost_blizzard', 'frost_spike'] }] };
  if (SETS[part]) {
    const [weapon, list] = SETS[part];
    for (const [main, two] of Object.entries(list)) {
      const base = await use(null, [weapon, main, null]);
      const row = [];
      for (const evo of two) {
        const r = await use(`evo-${evo}`, [weapon, main, evo, [], 6, evo === 'chain_overload']);
        // 과부하는 혼자 남은 적에게 듣는다
        const from = evo === 'chain_overload' ? await use(null, [weapon, main, null, [], 6, true]) : base;
        const k = sum(r) / sum(from);
        row.push(`${evo} ×${k.toFixed(2)} (첫 적 ×${(r.dealt[0] / from.dealt[0]).toFixed(2)})`);
        // 한 적 피해가 메뉴에 적은 값과 맞는지. 합계는 범위 · 배치에 따라 크게 달라 크게 어긋난 것만 본다
        const told = await page.evaluate(async ([m, e]) => (await import('/src/data/evos.ts')).EVOS[m].find((d) => d.id === e).gain[0], [main, evo]);
        const one = r.dealt[0] / from.dealt[0];
        if (Math.abs(one - told) > 0.08 && evo !== 'spin_blood' /* 둘레의 적 수에 따라 다르다 */) problems.push(`[진화] ${evo}: 한 적 ×${one.toFixed(2)}, 메뉴에는 ×${told}`);
        if (!(k > 1.02 && k < 2.6)) problems.push(`[진화] ${evo}: 피해 ×${k.toFixed(2)} ${JSON.stringify([from.dealt, r.dealt])}`);
      }
      console.log(`  ${main}: ${row.join(' · ')}`);
    }
    return page.close();
  }
  if (part === 4) for (const [w, id] of [['k:chief_greatblade', 'mchief'], ['a:alpha_cleaver', 'mwolf'], ['a:golem_fist', 'mgolem'], ['s:hydra_staff', 'mhydra'], ['k:wyrm_fang', 'mwyrm']]) {
    const r = await use(`sig-${id}`, [w, null, null]);
    console.log(`  보스 주력 ${id}: 피해 ${r.dealt.join(' · ')}, ${r.casts}번`);
    if (!(r.dealt[0] > 0) || r.casts < 6 || (id !== 'mwolf' && !r.dealt.every((d) => d > 0))) problems.push(`[보스 주력] ${id}: ${JSON.stringify(r)}`);
  }
  if (part === 4) return page.close();
  const plain = await use(null, ['k:seal_blade', 'spin', null, [], 12]);
  const got = {};
  for (const x of ['twobeat', 'momentum', 'twincast', 'stride', 'prism']) got[x] = await use(null, ['k:seal_blade', 'spin', null, [x], 12]);
  const ratio = Object.fromEntries(Object.entries(got).map(([k, r]) => [k, +(sum(r) / sum(plain)).toFixed(2)]));
  const extra = await page.evaluate(async () => {
    const w = window.game.scene.getScene('world');
    const { run } = window.rpg;
    const p = w.player;
    const C = w.combat;
    const e = window.__foes[0];
    const out = {};
    for (const power of [undefined, 'detonator']) {
      run.save.equip = { weapon: run.save.equip.weapon, accessory: { uid: 'd', base: 'moon_pendant', rarity: 3, tier: 8, affixes: [], plus: 0, power } };
      run.version++;
      C.dots.length = 0; e.thaw();
      await window.__wait(400);
      w.techDot(e, 'fire', 0.01, 6000);
      for (let i = 0; i < 3; i++) { C.hitEnemy(e, 0.01, { heavy: false, knock: 0, fromX: p.x, fromY: p.y }); await window.__wait(270); }
      C.burstAgain.delete(e); C.wave15At = 1e12; p.endBuff();
      const h = e.hp;
      const luck = Math.random; Math.random = () => 0.99; // 치명타 운을 뺀다
      C.hitEnemy(e, 0.01, { heavy: true, finisher: true, knock: 0, fromX: p.x, fromY: p.y });
      Math.random = luck;
      await window.__wait(200);
      out[`det_${!!power}`] = [Math.round(h - e.hp), C.statesOf(e).length];
    }
    delete p.hurt;
    for (const power of [undefined, 'manashield']) {
      run.save.equip = { armor: { uid: 'm', base: 'leather_armor', rarity: 3, tier: 1, affixes: [], plus: 0, power } };
      run.version++;
      p.hp = 1e9; run.mana = 999; p.mana = 999;
      let hp = 0; let mana = 0;
      for (let i = 0; i < 12; i++) { p.invulnUntil = 0; p.pstate = 'normal'; p.hp = 1e9; p.mana = 999; const [a, b] = [p.hp, run.mana]; p.hurt(300, p.x + 10, p.y); hp += a - p.hp; mana += b - run.mana; }
      out[`shield_${!!power}`] = [Math.round(hp), +mana.toFixed(1)];
    }
    return out;
  });
  console.log('  전설 효과', JSON.stringify(ratio), JSON.stringify(extra), got.prism.states.join('·'), `걷기 ${plain.walked}→${got.stride.walked}`);
  if (!(ratio.momentum > 1.03 && ratio.twincast > 1.05 && ratio.twobeat > 1.03) || got.prism.states.length < 3 || plain.walked || !got.stride.walked) problems.push(`[전설] 주력 효과: ${JSON.stringify([ratio, got.prism.states, plain.walked, got.stride.walked])}`);
  if (!(extra.det_true[0] > extra.det_false[0] * 1.4) || extra.det_true[1] !== 0 || extra.det_false[1] !== 0) problems.push(`[전설] 기폭제: ${JSON.stringify(extra)}`);
  if (extra.shield_false[1] !== 0 || !(extra.shield_true[1] > 0) || !(extra.shield_true[0] < extra.shield_false[0] * 0.85)) problems.push(`[전설] 마나 방패: ${JSON.stringify(extra)}`);
  await page.close();
}

async function mains(only) {
  const page = await open('주력');
  await go(page, 'field');
  await page.evaluate(() => {
    const w = window.game.scene.getScene('world');
    if (w.open) w.open.paused = true;
    const p = w.player;
    for (const e of w.livingEnemies()) { e.tick = () => {}; e.body.reset(8, 8); }
    p.hurt = () => false;
    window.__home = { x: p.x, y: p.y };
    window.__spots = [[22, 0], [30, 12], [28, -14]];
    window.__dummies = window.__spots.map(([dx, dy]) => window.__spawn.makeEnemy(w, 'goblin', p.x + dx, p.y + dy));
    // 밀려도 제자리에 선다 (계속 미끄러지면 넓은 지도가 멀어진 몬스터로 보고 치운다)
    window.__dummies.forEach((e, i) => { const [x, y] = window.__spots[i]; e.tick = () => e.body.reset(window.__home.x + x, window.__home.y + y); });
  });
  for (const [weapon, type, ids] of [['seal_blade', 'sword', ['spin', 'lunge', 'wave']], ['seal_axe', 'axe', ['slam', 'whirl', 'throw']], ['seal_staff', 'staff', ['fireball', 'chain', 'frost']]].filter(([, t]) => t === only)) {
    for (const id of ids) {
      await page.evaluate(([weapon, type, id]) => {
        const w = window.game.scene.getScene('world');
        const { run, controls } = window.rpg;
        const p = w.player;
        run.save.equip = { ...run.save.equip, weapon: { uid: 't', base: weapon, rarity: 2, tier: 8, affixes: [], plus: 0 } };
        run.save.techs.main[type] = id;
        run.version++;
        p.body.reset(window.__home.x, window.__home.y);
        window.__dummies.forEach((e, i) => { e.body.reset(p.x + window.__spots[i][0], p.y + window.__spots[i][1]); e.maxHp = e.hp = 1e7; });
        run.mana = 45; p.manaDry = false; p.mainBeat = 0; p.nextAttackAt = 0;
        window.__seen = { min: 999, dry: 0, back: 0, max: 0 };
        window.__watch = setInterval(() => {
          const s = window.__seen;
          s.min = Math.min(s.min, run.mana);
          if (p.manaDry) s.dry++; else if (s.dry) s.back++;
        }, 40);
        controls.attackHeld = true;
      }, [weapon, type, id]);
      await page.waitForTimeout(700);
      await shot(page, `main-${id}`);
      await page.waitForFunction(() => window.__seen.dry > 0, null, { timeout: 25000 }).catch(() => {});
      await page.waitForTimeout(500);
      if (id === 'wave') await shot(page, 'main-dry');
      await page.waitForFunction(() => window.__seen.back > 0, null, { timeout: 40000 }).catch(() => {});
      const r = await page.evaluate(() => {
        window.rpg.controls.attackHeld = false;
        clearInterval(window.__watch);
        return { ...window.__seen, dealt: window.__dummies.map((e) => 1e7 - e.hp) };
      });
      console.log(`  주력 ${id}: 피해 ${r.dealt.join(' · ')}, 가장 적었던 마나 ${r.min.toFixed(1)}`);
      if (!r.dealt.some((d) => d > 0) || !r.dry || !r.back || r.min < 0) problems.push(`[주력] ${id}: ${JSON.stringify(r)}`);
      await page.waitForTimeout(900);
    }
  }
  if (only !== 'sword') return page.close();
  // 마나 전설 효과 셋: 끼웠을 때만 듣는지
  const pw = await page.evaluate(async () => {
    const { run } = window.rpg;
    const p = window.game.scene.getScene('world').player;
    const wear = (slot, base, power) => { run.save.equip = { weapon: run.save.equip.weapon, [slot]: { uid: 'pw', base, rarity: 3, tier: 6, affixes: [], plus: 0, power } }; run.version++; };
    const out = {};
    for (const power of [undefined, 'manafeast']) { wear('gloves', 'hide_gloves', power); p.manaHitAt = 1e12; run.mana = 10; p.manaHit(false, true); out[`feast_${!!power}`] = run.mana - 10; }
    p.manaHitAt = 0;
    for (const power of [undefined, 'wellspring']) { wear('ring', 'rune_ring', power); run.mana = 10; p.refillMana(1000); out[`well_${!!power}`] = run.mana - 10; }
    const { NO_RUNES } = await import('/src/systems/mainRunes.ts');
    for (const power of [undefined, 'bloodcast']) { wear('accessory', 'moon_pendant', power); run.hp = 800; run.mana = 0; p.manaDry = false; out[`blood_${!!power}`] = [p.payMain(10, NO_RUNES), run.hp]; }
    return out;
  });
  console.log('  마나 전설 효과', JSON.stringify(pw));
  if (pw.feast_false !== 0 || !(pw.feast_true > 5) || Math.abs(pw.well_true - pw.well_false * 2) > 0.01 || pw.blood_false[0] || !pw.blood_true[0] || !(pw.blood_true[1] < 800)) problems.push(`[주력] 마나 전설 효과: ${JSON.stringify(pw)}`);
  await page.close();
}
/** 주력 룬: 기술마다 맞는 룬을 셋씩 바꿔 끼우며 오류 없이 피해가 들어가는지, 모양 룬이 실제로 다르게 듣는지 */
// 상태 연계: 묻히기 → 쌓기 → 특수 기술로 터뜨리기 (상태마다), 특성 화면
async function states() {
  const page = await open('상태 연계');
  await go(page, 'field');
  const out = await page.evaluate(async () => {
    const w = window.game.scene.getScene('world');
    const { run } = window.rpg;
    if (w.open) w.open.paused = true;
    const p = w.player;
    for (const e of w.livingEnemies()) { e.tick = () => {}; e.body.reset(8, 8); }
    p.hurt = () => false;
    run.save.level = 40;
    run.save.skills = { deepcut: 3 };
    run.version++;
    const home = { x: p.x, y: p.y };
    const wait = async (ms) => { const t = w.time.now + ms; while (w.time.now < t) await new Promise((r) => setTimeout(r, 20)); };
    const spots = [[4, -30], [-22, -22], [30, -24]];
    const foes = spots.map(([dx, dy]) => window.__spawn.makeEnemy(w, 'goblin', p.x + dx, p.y + dy));
    foes.forEach((e, i) => { e.tick = (time) => { e.body.reset(home.x + spots[i][0], home.y + spots[i][1]); e.drawHpBar(w.time.now); }; });
    window.__foes = foes;
    const e = foes[0];
    const C = w.combat;
    const put = { burn: () => w.techDot(e, 'fire', 0.01, 4000), bleed: () => w.techDot(e, 'bleed', 0.01, 4000), poison: () => w.combat.stackPoison(e, 0.01, 5, 4000), chill: () => e.slow(0.3, 4000), shock: () => w.shock(e, 0.05, 4000) };
    const res = {};
    const rnd = Math.random;
    Math.random = () => 0.65 + rnd() * 0.35; // 치명타 운을 뺀다
    const hit = () => C.hitEnemy(e, 0.01, { heavy: false, knock: 0, fromX: p.x, fromY: p.y });
    const cast = async () => { const h = e.hp; const o = foes.slice(1).map((f) => f.hp); C.newCast(); C.hitEnemy(e, 0.01, { heavy: false, knock: 0, ult: 1, fromX: p.x, fromY: p.y }); const again = C.hitEnemy(e, 0.01, { heavy: false, knock: 0, ult: 1, fromX: p.x, fromY: p.y }); await new Promise((r) => w.time.delayedCall(140, r)); return { self: h - e.hp, near: foes.slice(1).map((f, i) => o[i] - f.hp), left: C.statesOf(e), spread: C.statesOf(foes[1]), again }; };
    const clean = async () => { C.dots.length = 0; for (const f of foes) { f.maxHp = f.hp = 1e7; f.thaw(); C.shocked.delete(f); } await wait(300); };
    await clean();
    res.none = await cast();
    for (const k of Object.keys(put)) {
      await clean();
      put[k]();
      res[k + 1] = await cast();
      await clean();
      put[k]();
      for (let i = 0; i < 3; i++) { hit(); await wait(270); }
      await wait(120);
      const mark = [e.markDepth, e.marks.length];
      const glow = document.querySelector('.hb.buff')?.classList.contains('prime');
      p.hp = 10;
      res[k] = { ...(await cast()), mark, glow, heal: p.hp > 10 };
    }
    // 깊은 상처: 묵직한 한 방이 출혈을 묻힌다
    await clean();
    C.hitEnemy(e, 0.01, { heavy: true, finisher: true, knock: 0, fromX: p.x, fromY: p.y });
    res.cut = C.statesOf(e);
    // 연쇄 반응: 대기가 줄고 상태가 옮는다
    await clean();
    run.save.skills = { ks_chainreact: 1 }; run.version++;
    put.burn(); put.chill();
    for (let i = 0; i < 3; i++) { hit(); await wait(270); }
    run.save.ultCd = 25000; p.ultCutLeft = 10000;
    const before = run.save.ultCd;
    res.react = { ...(await cast()), cut: before - run.save.ultCd };
    // 찍을 그림: 상태 둘이 가득 쌓인 모습
    await clean();
    for (const f of foes) { w.techDot(f, 'fire', 0.01, 60000); f.slow(0.3, 60000); w.shock(f, 0.05, 60000); f.hp = f.maxHp * 0.6; f.hpBarUntil = 1e12; }
    for (let i = 0; i < 3; i++) { for (const f of foes) C.hitEnemy(f, 0.01, { heavy: false, knock: 0, fromX: p.x, fromY: p.y }); await wait(270); }
    p.buffReadyAt = 0;
    await wait(200);
    Math.random = rnd;
    return res;
  });
  await shot(page, 'states-full');
  await page.evaluate(() => { const p = window.game.scene.getScene('world').player; const C = p.scene.combat; C.newCast(); for (const f of window.__foes) C.hitEnemy(f, 0.01, { heavy: false, knock: 0, ult: 1, fromX: p.x, fromY: p.y }); });
  await page.waitForTimeout(130);
  await shot(page, 'states-burst');
  const bad = (m) => problems.push(`[상태 연계] ${m}`);
  for (const k of ['burn', 'chill', 'shock', 'bleed', 'poison']) {
    const r = out[k];
    if (r.mark[0] !== 3 || r.mark[1] !== 1 || !r.glow) bad(`${k}: 표시 ${r.mark} 빛 ${r.glow}`);
    if (!(out[k + 1].self > out.none.self * 3 && r.self > out[k + 1].self * 1.5)) bad(`${k}: 폭발 피해 없음 ${out.none.self} → ${out[k + 1].self} → ${r.self}`);
    if (r.left.length) bad(`${k}: 터진 뒤에도 남음 ${r.left}`);
  }
  if (!out.burn.near.some((x) => x > 0) || !out.shock.near.some((x) => x > 0)) bad('둘레 피해 없음');
  if (!out.shock.spread.includes('shock') || !out.poison.spread.includes('poison')) bad('옮지 않음');
  if (!out.bleed.heal) bad('출혈 회복 없음');
  if (!out.cut.includes('bleed')) bad('깊은 상처 없음');
  if (out.react.cut < 700 || !out.react.spread.includes('burn') || !out.react.spread.includes('chill')) bad(`연쇄 반응 ${JSON.stringify(out.react)}`);
  console.log(`  상태 연계: ${['burn', 'chill', 'shock', 'bleed', 'poison'].map((k) => `${k} ${out[k + 1].self}→${out[k].self}`).join(' · ')}`);
  // 특성 화면
  await page.evaluate(() => { const { run } = window.rpg; run.save.skills = {}; run.save.freeReset = true; run.version++; });
  await page.evaluate(() => window.rpg.ui.openMenu('skills'));
  await page.click('[data-id=tree]');
  await page.click('.states summary');
  await shot(page, 'tree-top');
  await page.click('[data-act=skauto]');
  const after = await page.evaluate(() => { const b = document.querySelector('.ui-panel .ui-scroll'); b.scrollTop = 1e6; return { n: Object.values(window.rpg.run.save.skills).reduce((a, b) => a + b, 0), wide: b.scrollWidth - b.clientWidth, auto: !!document.querySelector('[data-act=skauto]') }; });
  await shot(page, 'tree-end');
  await page.click('[data-act=skreset]');
  await page.click('[data-act=skreset]');
  const reset = await page.evaluate(() => [Object.keys(window.rpg.run.save.skills).length, window.rpg.run.save.freeReset]);
  if (after.n !== 39 || after.wide > 0 || after.auto) bad(`특성 화면 ${JSON.stringify(after)}`);
  if (reset[0] !== 0 || reset[1]) bad(`무료 초기화 ${reset}`);
  await page.close();
}
async function runes(type, weapon, ids) {
  const page = await open('주력 룬');
  await go(page, 'field');
  await page.evaluate(([type, weapon]) => {
    const w = window.game.scene.getScene('world');
    const { run } = window.rpg;
    if (w.open) w.open.paused = true;
    const p = w.player;
    for (const e of w.livingEnemies()) { e.tick = () => {}; e.body.reset(8, 8); }
    p.hurt = () => false;
    run.save.equip = { ...run.save.equip, weapon: { uid: 't', base: weapon, rarity: 2, tier: 8, affixes: [], plus: 0 } };
    run.version++;
    const home = { x: p.x, y: p.y };
    const spots = [[24, 0], [58, 26], [60, -28], [88, 2]];
    window.__d = spots.map(([dx, dy]) => window.__spawn.makeEnemy(w, 'goblin', p.x + dx, p.y + dy));
    window.__d.forEach((e, i) => { e.tick = () => e.body.reset(home.x + spots[i][0], home.y + spots[i][1]); });
    // 한 박자(약 · 약 · 강)만 쏘고 적마다 받은 피해를 잰다
    window.__volley = async (id, runes, ms = 1500) => {
      const st = run.save.techs;
      st.main[type] = id;
      st.bag = Object.fromEntries(runes.map((k) => [k, 9]));
      st.mainRunes[id] = [...runes, null, null, null].slice(0, 3);
      window.rpg.controls.attackHeld = false;
      await new Promise((r) => setTimeout(r, 700));
      p.body.reset(home.x, home.y);
      p.facing = 0; p.mainBeat = 0; p.nextAttackAt = 0; p.manaDry = false; run.mana = 1e9;
      w.combat.wave15At = 1e12; // 숙련 15의 충격은 룬과 상관없으니 뺀다
      w.combat.dots.length = 0; // 앞 시험의 화상이 남아 있으면 맞은 것으로 센다
      for (const e of window.__d) { e.maxHp = e.hp = 1e7; }
      let slow = 0, stun = 0, bled = false;
      const cuts = { roll: 0, ult: 0 };
      p.cutRoll = (ms) => { cuts.roll += ms; };
      p.cutUlt = (ms) => { cuts.ult += ms; };
      const t = setInterval(() => { run.mana = 100; bled ||= w.combat.dots.some((x) => x.kind === 'bleed'); if (window.__d.some((e) => e.slowPct > 0 && w.time.now < e.slowUntil)) slow = 1; if (window.__d.some((e) => e.stunned)) stun = 1; }, 30);
      window.rpg.controls.attackHeld = true;
      const until = w.time.now + ms;
      while (w.time.now < until) await new Promise((r) => setTimeout(r, 40));
      window.rpg.controls.attackHeld = false;
      const end = w.time.now + 900;
      while (w.time.now < end) await new Promise((r) => setTimeout(r, 40));
      clearInterval(t);
      return { d: window.__d.map((e) => Math.round(1e7 - e.hp)), bleed: w.combat.dots.some((x) => x.kind === 'bleed') || bled, cuts: [cuts.roll, cuts.ult], slow, stun, shock: window.__d.some((e) => w.combat.shocked.get(e)), poison: Math.max(0, ...w.combat.dots.filter((x) => x.kind === 'poison').map((x) => x.stacks ?? 0)) };
    };
  }, [type, weapon]);
  const volley = (id, r, ms) => page.evaluate(([id, r, ms]) => window.__volley(id, r, ms), [id, r, ms]);
  const FIT = await page.evaluate(async () => {
    const m = await import('/src/systems/mainRunes.ts');
    const t = await import('/src/data/techs.ts');
    const d = await import('/src/data/mains.ts');
    return Object.fromEntries(Object.keys(d.MAINS).map((id) => [id, t.RUNE_TYPES.filter((r) => !m.misfit(r, id))]));
  });
  const hitCount = (r) => r.d.filter((x) => x > 0).length;
  for (const id of ids) {
    const fit = FIT[id];
    const tints = ['ember', 'frost', 'shock', 'venom', 'bleed'];
    const rest = fit.filter((t) => !tints.includes(t));
    const base = await volley(id, []);
    const out = [];
    for (const [i, t] of tints.entries()) {
      const set = [t, rest[(i * 2) % rest.length], rest[(i * 2 + 1) % rest.length]].map((x) => `${x}3`);
      const r = await volley(id, set, 1800);
      out.push(`${set.map((x) => x.slice(0, -1)).join('+')} ${hitCount(r)}명`);
      if (!r.d.some((x) => x > 0)) problems.push(`[주력 룬] ${id} ${set}: 피해 없음`);
      if (t === 'frost' && !r.slow) problems.push(`[주력 룬] ${id} 서리: 느려지지 않음`);
      if (t === 'shock' && !r.shock) problems.push(`[주력 룬] ${id} 감전 안 됨`);
      if (t === 'venom' && !(r.poison > 1)) problems.push(`[주력 룬] ${id} 독이 쌓이지 않음 ${r.poison}`);
      if (t === 'bleed' && !r.bleed) problems.push(`[주력 룬] ${id} 핏빛: 출혈 없음`);
      if (i < 2) await shot(page, `rune-${id}-${t}`);
    }
    for (const t of ['multi', 'bounce']) {
      if (!fit.includes(t)) continue;
      const r = await volley(id, [`${t}3`]);
      out.push(`${t} ${hitCount(base)}→${hitCount(r)}명`);
      if (hitCount(r) < hitCount(base) || (hitCount(base) < 4 && hitCount(r) <= hitCount(base))) problems.push(`[주력 룬] ${id} ${t}: 더 많이 맞히지 못함 ${base.d} → ${r.d}`);
    }
    for (const [i, t] of ['light', 'surge'].entries()) {
      const r = await volley(id, [`${t}3`], 2600);
      if (!(r.cuts[i] > 0) || r.cuts[1 - i]) problems.push(`[주력 룬] ${id} ${t}: 대기 줄임 ${r.cuts}`);
    }
    console.log(`  주력 룬 ${id}: ${out.join(' · ')}`);
  }
  await page.close();
}
/** 보이는 룬 (충전 · 위성 · 장판 · 수호): 기술마다 실제로 나가는지. 보스 무기 기술도 새 룬 다 끼워 본다 */
async function runeLooks(list) {
  const page = await open('보이는 룬');
  await go(page, 'field');
  const RUNE_SETS = await page.evaluate(async () => {
    const m = await import('/src/systems/mainRunes.ts');
    const d = await import('/src/data/mains.ts');
    return Object.fromEntries(Object.keys(d.MAINS).map((id) => [id, ['charge', 'orbit', 'field', 'ward'].filter((r) => !m.misfit(r, id))]));
  });
  await page.evaluate(() => {
    const w = window.game.scene.getScene('world');
    const { run } = window.rpg;
    if (w.open) w.open.paused = true;
    const p = w.player;
    for (const e of w.livingEnemies()) { e.tick = () => {}; e.body.reset(8, 8); }
    for (const b of Object.keys(run.save.awaken)) run.save.awaken[b].unlocked = 5;
    const hurt = p.hurt.bind(p);
    p.hurt = () => false;
    const home = { x: p.x, y: p.y };
    const spots = [[24, 0], [48, 16]];
    window.__d = spots.map(([dx, dy]) => window.__spawn.makeEnemy(w, 'goblin', p.x + dx, p.y + dy));
    window.__d.forEach((e, i) => { e.tick = () => e.body.reset(home.x + spots[i][0], home.y + spots[i][1]); });
    let calls = [];
    const blast = p.arena.playerBlast;
    p.arena.playerBlast = function (x, y, r, spec, only) { const n = blast.call(this, x, y, r, spec, only); calls.push({ r, mult: spec.mult, proc: spec.proc, n }); return n; };
    window.__look = async (id, base, type, rune) => {
      const st = run.save.techs;
      run.save.equip = { ...run.save.equip, weapon: { uid: 't', base, rarity: 2, tier: 8, affixes: [], plus: 0 } };
      st.sigMain = id[0] === 'm' && id !== 'mana'; st.main[type] = id;
      st.bag = { [`${rune}3`]: 1, venom1: 1 }; st.mainRunes[id] = [`${rune}3`, 'venom1', null];
      run.version++;
      window.rpg.controls.attackHeld = false;
      await new Promise((r) => setTimeout(r, 500));
      p.body.reset(home.x, home.y); p.facing = 0; p.mainBeat = 0; p.manaDry = false; run.mana = 100;
      p.nextAttackAt = 0; p.runeGuardUntil = p.runeGuardReadyAt = 0; p.runeAura.backAt = 0;
      w.combat.wave15At = 1e12;
      for (const e of window.__d) e.maxHp = e.hp = 1e7;
      calls = [];
      const c0 = p.mainCasts;
      window.rpg.controls.attackHeld = true;
      while (p.mainCasts === c0) await new Promise((r) => setTimeout(r, 5));
      const first = p.mainBeat;
      const t = w.time.now;
      let most = 0;
      const span = rune === 'field' ? 4200 : 2300; // 장판은 네 번 다 때릴 때까지
      while (w.time.now < t + span) { run.mana = 100; most = Math.max(most, w.children.list.filter((o) => o.type === 'Ellipse' && o.isStroked && o.depth === 1.65 && o.alpha > 0.99).length); await new Promise((r) => setTimeout(r, 30)); }
      const orbs = p.runeAura.orbs.length;
      window.rpg.controls.attackHeld = false;
      while (w.time.now < t + span + 400) await new Promise((r) => setTimeout(r, 30));
      // 화면이 버벅이면 구슬이 늦게 닿는다
      if (rune === 'orbit') while (w.time.now < t + span + 1900 && calls.filter((c) => c.r === 99 && c.n).length < 3) await new Promise((r) => setTimeout(r, 30));
      return { first, orbs, flew: p.runeAura.backAt > 0, orbHits: calls.filter((c) => c.r === 99 && c.n).length, ticks: calls.filter((c) => c.proc === false && c.n).length, most, guard: p.runeGuardUntil > 0 && p.runeGuardCut, dealt: window.__d.reduce((s, e) => s + 1e7 - e.hp, 0), main: window.rpg.run.save.techs.sigMain };
    };
    // 수호: 켜졌을 때와 아닐 때 스무 번씩 맞아 견준다
    window.__guard = () => [0, 1e12].map((until) => {
      let sum = 0;
      for (let i = 0; i < 20; i++) { p.healFull(); const was = p.hp; p.invulnUntil = 0; p.runeGuardUntil = until; p.runeGuardCut = 0.35; hurt(200, p.x + 5, p.y); sum += was - p.hp; }
      p.runeGuardUntil = 0;
      return sum;
    });
  });
  for (const [id, base, type] of list) {
    const out = [];
    for (const r of RUNE_SETS[id]) {
      const x = await page.evaluate(([a, b, c, d]) => window.__look(a, b, c, d), [id, base, type, r]);
      const bad = (m) => problems.push(`[보이는 룬] ${id} ${r}: ${m} ${JSON.stringify(x)}`);
      if (!(x.dealt > 0)) bad('피해 없음');
      if (r === 'charge' && x.first !== 0) bad('첫 공격이 묵직한 한 방이 아님');
      if (r === 'orbit' && (x.orbs !== 3 || !x.flew || x.orbHits < 3)) bad('구슬이 날아가 맞지 않음');
      if (r === 'field' && (x.ticks < 4 || x.most < 1 || x.most > 2)) bad('장판이 다름');
      if (r === 'ward' && x.guard !== 0.35) bad('수호가 켜지지 않음');
      out.push({ charge: '충전', orbit: `구슬 ${x.orbHits}`, field: `장판 ${x.ticks}`, ward: '수호' }[r]);
      await shot(page, `look-${id}-${r}`);
    }
    console.log(`  보이는 룬 ${id}: ${out.join(' · ')}`);
  }
  const [plain, less] = await page.evaluate(() => window.__guard());
  if (!(Math.abs(less / plain - 0.65) < 0.06)) problems.push(`[보이는 룬] 수호 피해 비율 ${less}/${plain}`);
  await page.close();
}
/** 룬 공명 10종 · 전설 22종: 저마다 약속한 일이 실제로 일어나는지 */
async function runeBonds(part) {
  const page = await open('룬 공명 · 전설');
  await go(page, 'field');
  const res = await page.evaluate(async (part) => {
    const w = window.game.scene.getScene('world');
    const { run } = window.rpg;
    const { MAINS } = await import('/src/data/mains.ts');
    const p = w.player;
    const cb = w.combat;
    // 화면이 멈칫하면 시계만 건너뛰고 예약된 동작은 늦으므로, 시계와 흐른 시간을 둘 다 본다
    let flowed = 0;
    w.events.on('postupdate', (_t, d) => { flowed += Math.min(d, 50); });
    const wait = (ms) => new Promise((r) => { const t = w.time.now + ms; const u = flowed + ms; const f = () => (w.time.now >= t && flowed >= u ? r() : setTimeout(f, 8)); f(); });
    const { mainRuneFx } = await import('/src/systems/mainRunes.ts');
    if (w.open) w.open.paused = true;
    for (const e of w.livingEnemies()) { e.tick = () => {}; e.body.reset(8, 8); }
    const home = { x: p.x, y: p.y };
    const hurt = p.hurt.bind(p);
    p.hurt = () => false;
    cb.wave15At = 1e12;
    let blasts = [];
    const pb = p.arena.playerBlast;
    p.arena.playerBlast = function (x, y, r, spec, only) { const n = pb.call(this, x, y, r, spec, only); blasts.push({ r, n, ...spec }); return n; };
    let foes = [];
    /** 적을 새로 세우고 룬을 끼운다. at = 주인공에서 떨어진 자리들 */
    const set = async (id, keys, at) => {
      window.rpg.controls.attackHeld = false;
      await wait(450);
      for (const e of foes) if (e.alive) { e.tick = () => {}; e.untargetable = true; e.hp = 0; e.alive = false; e.destroy(); }
      cb.dots.length = 0;
      const type = MAINS[id].weapon;
      const st = run.save.techs;
      run.save.equip = { weapon: { uid: 't', base: { sword: 'seal_blade', axe: 'seal_axe', staff: 'seal_staff' }[type], rarity: 0, tier: 8, affixes: [], plus: 0 } };
      st.sigMain = false; st.main[type] = id; delete st.evo[id];
      st.bag = Object.fromEntries(keys.map((k) => [k, 1])); st.mainRunes[id] = [...keys, null, null].slice(0, 3); st.fxPick = {};
      run.version++;
      p.body.reset(home.x, home.y); p.facing = 0; p.pstate = 'normal'; p.manaDry = false; p.manaFull = false; p.rollCharged = false; p.runeGuardUntil = p.runeGuardReadyAt = 0; p.healFull(); run.mana = 100;
      foes = at.map(([dx, dy]) => { const e = window.__spawn.makeEnemy(w, 'goblin', home.x + dx, home.y + dy); e.maxHp = e.hp = 1e7; e.tick = () => e.body.reset(home.x + dx, home.y + dy); return e; });
      await wait(60);
      blasts = [];
    };
    /** 한 번만 공격. heavy = 묵직한 한 방부터 */
    const cast = async (id, heavy, after = 700) => {
      p.mainBeat = heavy ? MAINS[id].beats.findIndex((b) => b.heavy) : 0;
      p.lastAttackAt = w.time.now; p.nextAttackAt = w.time.now;
      const c = p.mainCasts;
      window.rpg.controls.attackHeld = true;
      const end = performance.now() + 4000;
      while (p.mainCasts === c && performance.now() < end) await new Promise((r) => setTimeout(r, 4));
      window.rpg.controls.attackHeld = false;
      p.nextAttackAt = w.time.now + 1e6; // 자동 공격이 끼지 않게
      await wait(after);
      p.nextAttackAt = w.time.now;
      return p.mainCasts - c;
    };
    const kill = (e) => { e.hp = 1; e.takeDot(5, '#fff'); };
    const dot = (e, k) => cb.dots.find((d) => d.e === e && d.kind === k);
    const fields = () => w.children.list.filter((o) => o.type === 'Ellipse' && o.depth === 1.65 && o.active).length;
    const roll = async () => { p.pstate = 'normal'; p.startDodge(w.time.now); await wait(420); };
    const T = {
      reso: {
        wildfire: async () => { await set('fireball', ['ember3', 'field3'], [[45, 0], [52, 12]]); await cast('fireball', true, 700); const a = fields(); kill(foes[0]); await wait(60); return [fields() - a === 1, a, fields()]; },
        wick: async () => { await set('fireball', ['ember3', 'charge3'], [[45, 0]]); await wait(1000); p.nextAttackAt = w.time.now - 1000; p.rollCharged = true; await cast('fireball', false, 600); return [cb.depthOf(foes[0]) === 3 && !!dot(foes[0], 'fire'), cb.depthOf(foes[0])]; },
        icicle: async () => { await set('slam', ['frost3', 'after3'], [[14, 0], [44, 6]]); const hp = foes[1].hp; await cast('slam', true, 900); return [blasts.some((b) => b.r === 34 && b.n > 0) && foes[1].hp < hp, blasts.filter((b) => b.r === 34).length]; },
        thinice: async () => { await set('spin', ['frost3', 'light3'], [[0, 25]]); await roll(); return [foes[0].chilled]; },
        arc: async () => { await set('fireball', ['shock3', 'bounce3', 'focus3'], [[40, 0], [80, 0], [80, 50], [40, 60]]); for (const e of foes) w.shock(e, 0.1, 9000); await cast('fireball', false, 1200); const n = blasts.filter((b) => b.r === 99 && b.n).length; return [n === 2, n]; },
        thunder: async () => { await set('spin', ['shock3', 'orbit3'], [[18, 0]]); await cast('spin', true, 700); const n = blasts.filter((b) => b.r === 18 && b.n).length; return [n === 3, n]; },
        miasma: async () => { await set('fireball', ['venom3', 'multi3'], [[45, 0], [45, 45]]); w.stackPoison(foes[0], 0.2, 5, 4000); kill(foes[0]); const d = dot(foes[1], 'poison'); return [!!d?.passed, !!d]; },
        bog: async () => { await set('fireball', ['venom3', 'wide3'], [[45, 0], [45, 36]]); for (let i = 0; i < 4; i++) w.stackPoison(foes[0], 0.2, 5, 9000); cb.dots = cb.dots.filter((d) => d.e === foes[0]); await cast('fireball', false, 500); return [!!dot(foes[1], 'poison') && dot(foes[0], 'poison').stacks === 5, dot(foes[1], 'poison')?.stacks]; },
        oath: async () => { await set('fireball', ['bleed3', 'mana3'], [[45, 0]]); run.mana = 0; const hp = p.hp; const a = await cast('fireball', false, 200); const used = hp - p.hp; run.mana = 0; p.hp = hp; await new Promise((r) => { p.mainBeat = 0; const c = p.mainCasts; window.rpg.controls.attackHeld = true; setTimeout(() => { window.rpg.controls.attackHeld = false; r(p.mainCasts - c); }, 250); }); return [a === 1 && used > 5 && p.manaDry, a, used, p.manaDry]; },
        leech: async () => { await set('spin', ['bleed3', 'ward3'], [[18, 0]]); const heal = (guard) => { p.runeGuardUntil = guard ? w.time.now + 9999 : 0; p.hp = 100; cb.castBursts = 0; cb.detonate(foes[0], ['bleed'], false, 1, false); return p.hp - 100; }; const a = heal(false); cb.lastBurstAt = -1e9; const b = heal(true); return [b > a * 1.2, a, b]; },
      },
      legend1: {
        might: async () => { await set('spin', ['might4'], [[18, 0]]); let cut = 0; const h = cb.hitEnemy; cb.hitEnemy = function (e, m, o) { cut = Math.max(cut, o.defCut ?? 0); return h.call(this, e, m, o); }; await cast('spin', false, 400); const light = cut; await cast('spin', true, 400); delete cb.hitEnemy; return [light === 0 && cut === 0.4, light, cut]; },
        focus: async () => { await set('slam', ['focus4'], [[14, 0], [0, 0]]); const out = foes[1]; await cast('slam', true, 60); await wait(400); const rad = blasts.find((b) => b.rim)?.r; const x = home.x + 10 + rad * 1.18 + out.radius; out.tick = () => out.body.reset(x, home.y); await wait(80); const hp = out.hp; const near = foes[0].hp; await cast('slam', true, 500); const a = hp - out.hp; const b = near - foes[0].hp; return [a > 0 && a < b * 0.6, rad, a, b]; },
        haste: async () => { await set('spin', ['haste4'], []); p.mainCasts = 0; const spent = []; for (let i = 0; i < 8; i++) { run.mana = 60; const m = p.payMain(5, mainRuneFx(['haste4'])); spent.push(m ? 60 - run.mana : -1); p.mainCasts++; } return [spent.filter((x) => x === 5).length === 7 && spent[7] === 0, ...spent]; },
        mana: async () => { await set('slam', ['mana4'], [[14, 0]]); run.mana = 1e9; p.mana = 1e9; await cast('slam', true, 400); const big = blasts.find((b) => b.finisher)?.r; blasts = []; run.mana = 40; await cast('slam', true, 400); const plain = blasts.find((b) => b.finisher)?.r; return [Math.abs(big / plain - 1.4) < 0.01, big, plain]; },
        charge: async () => { await set('spin', ['charge4'], []); p.rollChargeAt = 0; p.nextAttackAt = w.time.now + 1e6; const a = p.charged(w.time.now); await roll(); const b = p.charged(w.time.now); p.rollCharged = false; await roll(); return [!a && b && !p.charged(w.time.now), a, b]; },
        sniper: async () => { await set('fireball', ['sniper4'], [[90, 0]]); await cast('fireball', true, 900); const far = foes[0].knockMult; await set('fireball', ['sniper4'], [[40, 0]]); await cast('fireball', true, 700); return [far === 2.4 && foes[0].knockMult < 1, far, foes[0].knockMult]; },
        multi: async () => { await set('wave', ['multi4'], [[60, 0]]); let most = 0; const f = () => { most = Math.max(most, w.children.list.filter((o) => o.texture?.key?.startsWith('fx-crescent') || /crescent/.test(o.texture?.key ?? '')).filter((o) => o.depth === 9000).length); }; w.events.on('update', f); await cast('wave', false, 500); w.events.off('update', f); return [most === 5, most]; },
        bounce: async () => { await set('fireball', ['bounce4', 'focus3'], [[40, 0], [80, 0], [80, 50], [40, 60]]); await cast('fireball', false, 1200); const b = blasts.filter((x) => x.r === 99 && x.n); return [b.length === 2 && Math.abs(b[1].mult / b[0].mult - 0.4) < 0.01, b.length]; },
        pierce: async () => { await set('wave', ['pierce4'], [[30, 0], [50, 0], [70, 0]]); let seen = 0; const f = () => { for (const [i, e] of foes.entries()) if (e.stunned) seen |= 1 << i; }; w.events.on('update', f); await cast('wave', false, 700); w.events.off('update', f); return [seen > 0 && (seen & (seen - 1)) === 0 && !(seen & 1), seen]; },
        after: async () => { await set('slam', ['after4'], [[14, 0]]); await cast('slam', true, 900); return [blasts.some((b) => b.knock === -0.9 && b.n > 0)]; },
        orbit: async () => { await set('spin', ['orbit4'], []); p.orbBlockAt = 0; p.runeAura.backAt = 0; const hit = (shot) => { p.invulnUntil = 0; const h = p.hp; hurt(100, p.x + 5, p.y, shot); return h - p.hp; }; const melee = hit(false); p.pstate = 'normal'; const a = hit(true); const b = hit(true); return [melee > 0 && a === 0 && b > 0, melee, a, b]; },
      },
      legend2: {
        field: async () => { await set('lunge', ['field4'], [[20, 0]]); const gain = async () => { run.mana = 10; const m = run.mana; p.refillMana(1000); return run.mana - m; }; const a = await gain(); await cast('lunge', true, 300); p.body.reset(home.x + 20, home.y); await wait(60); const b = await gain(); return [Math.abs(b / a - 1.5) < 0.02, a, b]; },
        ember: async () => { await set('fireball', ['ember4'], [[45, 0], [45, 50]]); w.techDot(foes[0], 'fire', 0.5, 4000); kill(foes[0]); return [!!dot(foes[1], 'fire')]; },
        frost: async () => {
          await set('slam', ['frost4', 'focus3'], [[14, 0], [54, 0]]);
          let ice = 0, slow = 0;
          const f = () => { if (!ice && foes[0].stunned) ice = w.time.now; if (!slow && foes[1].chilled) slow = w.time.now; };
          w.events.on('postupdate', f); await cast('slam', true, 1500); w.events.off('postupdate', f);
          return [ice > 0 && slow - ice > 550, Math.round(slow - ice)];
        },
        shock: async () => { await set('spin', ['shock4'], [[18, 0]]); let s = false; const f = () => { s ||= foes[0].stunned; }; w.events.on('update', f); await cast('spin', false, 300); w.events.off('update', f); return [s]; },
        venom: async () => { await set('spin', ['venom4'], [[30, 0]]); const sum = () => { let t = 0; for (let i = 0; i < 40; i++) { p.healFull(); const h = p.hp; p.invulnUntil = 0; hurt(250, p.x + 5, p.y); t += h - p.hp; } p.pstate = 'normal'; return t; }; const a = sum(); w.stackPoison(foes[0], 0.1, 5, 9000); const b = sum(); return [Math.abs(b / a - 0.9) < 0.05, a, b]; },
        bleed: async () => { await set('spin', ['bleed4'], [[30, 0]]); w.techDot(foes[0], 'bleed', 0.1, 4000); p.hp = 100; kill(foes[0]); return [p.hp > 105, p.hp]; },
        wide: async () => { await set('slam', ['wide4'], [[14, 0]]); await cast('slam', true, 400); const a = blasts.find((b) => b.finisher)?.r; await set('slam', ['wide3'], [[14, 0]]); await cast('slam', true, 400); const b = blasts.find((x) => x.finisher)?.r; return [Math.abs(a / b - 1.15) < 0.01, a, b]; },
        thrift: async () => { await set('spin', ['thrift4'], [[18, 0]]); run.mana = 0; const a = await cast('spin', true, 200); return [a === 1 && !p.manaDry, a]; },
        ward: async () => { await set('spin', ['ward4'], []); const hit = (g) => { p.pstate = 'normal'; p.invulnUntil = 0; p.runeGuardUntil = g ? w.time.now + 999 : 0; p.runeGuardCut = 0.3; hurt(100, p.x + 5, p.y); const s = p.pstate; p.pstate = 'normal'; return s; }; const a = hit(false); const b = hit(true); return [a === 'knock' && b === 'normal', a, b]; },
        light: async () => { await set('spin', ['light4'], []); p.lightUntil = 0; await roll(); return [p.lightUntil > w.time.now]; },
        surge: async () => { await set('spin', ['surge4'], []); run.mana = 5; p.onUlt(w.time.now); return [run.mana > 40, run.mana]; },
      },
    }[part];
    const out = {};
    for (const [k, f] of Object.entries(T)) out[k] = await f().catch((e) => [false, e.message]);
    return out;
  }, part);
  for (const [k, r] of Object.entries(res)) if (!r[0]) problems.push(`[룬 ${part}] ${k}: 듣지 않음 ${JSON.stringify(r.slice(1))}`);
  console.log(`  룬 ${part}: ${Object.values(res).filter((r) => r[0]).length}/${Object.keys(res).length}`);
  await page.close();
}
/** 궁극기 룬: 새 넷과 전설 순환 · 흡수가 실제로 듣는지 */
async function ultRunes() {
  const page = await open('궁극기 룬');
  const res = {};
  const run1 = (key, place) => page.evaluate(async ([key, place]) => {
    const w = window.game.scene.getScene('world');
    const { run, ui, controls } = window.rpg;
    const p = w.player;
    ui.close();
    let flowed = 0;
    const tick = (_t, d) => { flowed += Math.min(d, 50); };
    w.events.on('postupdate', tick);
    const wait = (ms) => new Promise((r) => { const t = w.time.now + ms; const u = flowed + ms; const f = () => (w.time.now >= t && flowed >= u ? r() : setTimeout(f, 8)); f(); });
    if (w.open) w.open.paused = true;
    run.save.equip = { weapon: { uid: 't', base: 'seal_blade', rarity: 0, tier: 8, affixes: [], plus: 0 } };
    run.save.techs.sigUlt = false; run.save.techs.ult.sword = 'blades'; run.save.techs.main = {}; run.save.techs.runes = [key, null];
    run.save.level = 60; run.save.ultCd = 0; run.version++;
    let foes = [w.boss];
    if (place === 'pack') {
      for (const e of w.livingEnemies()) { e.alive = false; e.destroy(); }
      w.combat.dots.length = 0;
      foes = [[34, 0], [60, 10]].map(([dx, dy]) => window.__spawn.makeEnemy(w, 'goblin', p.x + dx, p.y + dy));
      foes.forEach((e) => { const at = { x: e.x, y: e.y }; e.maxHp = e.hp = 1e9; e.tick = () => e.body.reset(at.x, at.y); });
    }
    if (key === 'flow4') foes[0].hp = 1;
    p.nextAttackAt = 1e12; p.healFull(); p.hp = 100; p.mana = 5;
    const hurt = p.hurt; p.hurt = () => false;
    // 흐른 시간이 아니라 실제로 건 값을 센다 (여러 창을 함께 돌리면 시계가 밀린다)
    const froze = foes.map(() => 0);
    foes.forEach((e, i) => { const f0 = e.stun; e.stun = function (ms) { froze[i] = Math.max(froze[i], ms); return f0.call(this, ms); }; });
    let cut = 0;
    const c0 = p.cutUlt; p.cutUlt = function (ms) { cut += ms; return c0.call(this, ms); };
    controls.ultQueued = true;
    for (let i = 0; i < 100 && !run.save.ultCd; i++) await new Promise((r) => setTimeout(r, 20));
    const cd0 = run.save.ultCd;
    const mana0 = run.mana;
    let early = false;
    const f = () => { if (!p.ultGuardUntil && cd0 - run.save.ultCd < 1000 && w.combat.shocked.get(foes[0])) early = true; };
    w.events.on('postupdate', f);
    await wait(1450);
    w.events.off('postupdate', f); w.events.off('postupdate', tick);
    const e = foes[0];
    const dot = (x) => w.combat.dots.find((d) => d.e === x && d.kind === 'poison');
    let out;
    const T = {
      frost3: () => (place === 'boss' ? [!e.stunned && e.chilled, e.stunned, e.chilled] : [foes.every((x) => x.stunned) && froze.every((x) => x === 2000), ...froze]),
      shock3: () => [w.combat.shocked.get(e)?.pct === 0.12, w.combat.shocked.get(e)?.pct],
      venom3: () => { const a = !!dot(e)?.pass; w.combat.dots = w.combat.dots.filter((d) => d.e === e); e.hp = 1; e.takeDot(5, '#fff'); w.combat.updateDots(w.time.now); return [a && !!dot(foes[1]) && !dot(foes[1]).pass, a, !!dot(foes[1])]; },
      ward3: () => { p.hurt = hurt; const sum = (g) => { let t = 0; for (let i = 0; i < 60; i++) { p.healFull(); const h = p.hp; p.invulnUntil = 0; const u = p.ultGuardUntil; if (!g) p.ultGuardUntil = 0; p.hurt(250, p.x + 5, p.y); p.ultGuardUntil = u; t += h - p.hp; } p.pstate = 'normal'; return t; }; const a = sum(false); const b = sum(true); const left = p.ultGuardUntil - w.time.now; return [Math.abs(b / a - 0.75) < 0.04 && left > 3500 && left <= 5000, b / a, left]; },
      flow4: () => [!e.alive && cut === 1000 && cd0 - run.save.ultCd > 2300, cut, cd0 - run.save.ultCd],
      siphon4: () => [p.hp > 100 && run.mana - mana0 > 12, p.hp, run.mana - mana0],
    };
    out = T[key]();
    p.cutUlt = c0;
    return early ? [false, '끝나기 전에 걸림'] : out;
  }, [key, place]);
  for (const k of ['frost3', 'shock3', 'venom3', 'ward3', 'flow4', 'siphon4']) {
    await go(page, 'field');
    res[k] = await run1(k, 'pack');
    if (k === 'frost3' || k === 'venom3') await shot(page, `ultrune-${k}`);
  }
  await go(page, 'peak');
  await page.evaluate(() => { const w = window.game.scene.getScene('world'); w.boss.tick = () => {}; w.player.body.reset(w.boss.x, w.boss.y + 40); });
  res.bossFrost = await run1('frost3', 'boss');
  for (const [k, r] of Object.entries(res)) if (!r[0]) problems.push(`[궁극기 룬] ${k}: 듣지 않음 ${JSON.stringify(r.slice(1))}`);
  console.log(`  궁극기 룬: ${Object.values(res).filter((r) => r[0]).length}/${Object.keys(res).length}`);
  await page.close();
}
/** 궁극기: 화면의 적 전부가 맞는지, 보스는 최대 체력 8%까지만 깎이는지, 지도를 옮겨도 대기시간이 이어지는지 */
/** 궁극기 11종: 닿아야 할 적이 모두 맞는지, 보스 상한, 상태 터뜨리기, 대기 */
async function ult(list) {
  const page = await open('궁극기');
  await page.evaluate(() => { const s = window.rpg.run.save; for (const b of Object.keys(s.awaken)) s.awaken[b] = { unlocked: 5, pick: 0 }; });
  const use = (id, weapon, place) => page.evaluate(async ([id, weapon, place]) => {
    const { ULTS } = await import('/src/data/ult.ts');
    const w = window.game.scene.getScene('world');
    const { run, ui } = window.rpg;
    const p = w.player;
    const u = ULTS[id];
    run.save.equip.weapon = { uid: 't', base: weapon, rarity: 2, tier: 8, affixes: [], plus: 0 };
    run.save.techs.sigUlt = u.weapon === null;
    if (u.weapon) run.save.techs.ult[u.weapon] = id;
    run.version++;
    ui.close();
    run.save.ultCd = 0;
    p.hurt = () => false;
    if (w.open) w.open.paused = true;
    const home = { x: p.x, y: p.y };
    let foes;
    if (place === 'boss') foes = [w.boss];
    else {
      for (const e of w.livingEnemies()) { e.alive = false; e.destroy(); }
      foes = [[34, 0], [52, 22], [56, -20], [80, 6]].map(([dx, dy]) => window.__spawn.makeEnemy(w, 'goblin', p.x + dx, p.y + dy));
      foes.forEach((e) => { const at = { x: e.x, y: e.y }; e.maxHp = e.hp = 1e7; e.tick = () => e.body.reset(at.x, at.y); });
      foes[0].maxHp = foes[0].hp = 2e7; // 집중형이 노릴 적
      for (const e of foes) { w.techDot(e, 'fire', 0.01, 9000); w.combat.depths.set(e, { n: 3, next: 0 }); }
    }
    const hp = foes.map((e) => e.hp);
    window.rpg.controls.ultQueued = true;
    // 타격과 같은 예약 시계로 기다린다 (화면이 멈칫해도 어긋나지 않게)
    const wait = (ms) => new Promise((r) => w.time.delayedCall(ms, r));
    for (let i = 0; i < 100 && !run.save.ultCd; i++) await new Promise((r) => setTimeout(r, 10));
    await wait(420 + u.gapMs * u.beats.length * 0.72);
    window.__mid = true;
    await new Promise((r) => setTimeout(r, 10));
    return { hp, max: foes[0].maxHp, name: u.name, kind: u.kind, total: u.gapMs * u.beats.length };
  }, [id, weapon, place]);
  const after = (place) => page.evaluate(async (place) => {
    const w = window.game.scene.getScene('world');
    await new Promise((r) => w.time.delayedCall(1300, r));
    const foes = place === 'boss' ? [w.boss] : w.livingEnemies();
    return { hp: foes.map((e) => e.hp), cd: window.rpg.run.save.ultCd, solid: w.solidAt?.(w.player.x, w.player.y) ?? false, states: foes.map((e) => w.combat.statesOf(e).join('+')) };
  }, place);
  for (const [id, weapon] of list) {
    await go(page, 'field');
    const a = await use(id, weapon, 'pack');
    await shot(page, `ult-${id}`);
    const b = await after('pack');
    const lost = a.hp.map((h, i) => Math.round(h - b.hp[i]));
    console.log(`  ${a.name}: 피해 ${lost.join(' · ')} · 남은 상태 ${b.states[0] || '없음'}`);
    const bad = (m) => problems.push(`[궁극기] ${id}: ${m}`);
    if (lost[0] <= 0 || (id !== 'sigwolf' && a.kind !== 'duel' && lost.some((x) => x <= 0)) || lost.filter((x) => x > 0).length < 3) bad(`빗나감 ${lost}`);
    if (a.kind === 'duel' && !(lost[0] > (lost.slice(1).reduce((a, b) => a + b, 0) / (lost.length - 1)) * 1.8)) bad(`집중되지 않음 ${lost}`);
    if (!(b.cd > 20000 && b.cd < 30000)) bad(`대기 ${b.cd}`);
    if (b.solid) bad('벽 속에 들어감');
    await go(page, 'peak');
    await page.evaluate(() => { const w = window.game.scene.getScene('world'); w.player.hurt = () => false; w.boss.tick = () => {}; w.boss.body.setVelocity(0, 0); w.player.body.reset(w.boss.x, w.boss.y + 40); });
    await page.waitForTimeout(900);
    const c = await use(id, weapon, 'boss');
    await shot(page, `ult-${id}-boss`);
    const d = await after('boss');
    const share = (c.hp[0] - d.hp[0]) / c.max;
    console.log(`    보스 최대 체력의 ${(share * 100).toFixed(1)}%`);
    if (!(share > 0.02 && share <= 0.121)) bad(`보스 피해 ${share}`);
  }
  await go(page, 'dungeon');
  const kept = await page.evaluate(() => window.rpg.run.save.ultCd);
  if (!(kept > 8000 && kept < 30000)) problems.push(`[궁극기] 지도를 옮기면 대기시간이 사라짐: ${kept}`);
  await page.close();
}
/** 몬스터 습격: 불러서 끝까지 막아 내면 보상이 떨어지는지 */
async function horde() {
  const page = await open('습격');
  await go(page, 'field');
  await page.evaluate(() => { const w = window.game.scene.getScene('world'); w.player.hurt = () => false; w.hordeAt = 1; });
  const ok = await page.waitForFunction(() => {
    const w = window.game.scene.getScene('world');
    if (w.horde) window.__h = Math.max(window.__h ?? 0, w.horde.wave);
    for (const e of w.livingEnemies()) if (e.horde) e.takeHit(1e9, false, 0, true);
    return window.__h && !w.horde;
  }, null, { timeout: 45000, // 여러 창을 함께 돌리면 게임이 느리게 흐른다
     polling: 100 }).then(() => true, () => false);
  const r = await page.evaluate(() => [window.__h ?? 0, window.game.scene.getScene('world').pickups?.length ?? 0]);
  console.log(`  습격 → ${r[0]}번째 무리까지, 떨어진 물건 ${r[1]}개`);
  if (!ok || r[0] < 2) problems.push(`[습격] 끝나지 않음: ${r}`);
  await page.close();
}

/** 넓은 초원: 구역 불러오기 · 야영지와 상자 · 변종 · 길잡이 돌 · 다시 나오기 · 지도 */
async function openField() {
  const page = await open('넓은 초원');
  const bad = (m) => problems.push(`[넓은 초원] ${m}`);
  await go(page, 'field');
  const r = await page.evaluate(async () => {
    const w = window.game.scene.getScene('world');
    const { run, ui } = window.rpg;
    const p = w.player;
    p.hurt = () => false;
    const o = w.map.open;
    const out = {};
    const wait = (ms) => new Promise((res) => w.time.delayedCall(ms, res));
    const put = async (x, y) => { p.body.reset(x * 16 + 8, y * 16 + 8); w.cameras.main.centerOn(p.x, p.y); w.lpc.open.sync(p.x, p.y, true); await wait(450); };
    const until = async (f, ms = 4000) => { for (let t = 0; t < ms; t += 100) { if (f()) return true; await wait(100); } return !!f(); };
    const chestOf = (id) => w.chests.find((c) => c.def.id === id);
    // 모든 명소를 돌아본다: 구역이 쌓이지 않고, 몬스터 수가 넘치지 않는지
    let chunks = 0, objs = 0, foes = 0;
    for (const pl of o.places) {
      await put(pl.x, pl.y + 3);
      chunks = Math.max(chunks, w.lpc.open.chunks.size); objs = Math.max(objs, w.children.list.length); foes = Math.max(foes, w.livingEnemies().length);
    }
    out.size = { chunks, objs, foes };
    out.places = `${w.open.log.places.length}/${o.places.length}`;
    // 야영지: 비우기 전에는 잠겨 있고, 비우면 열린다
    const camp = o.places.find((x) => x.id === 'camp-river');
    await put(camp.x, camp.y + 22);
    const c = o.chests.find((x) => x.id === 'camp-river');
    delete run.save.explore.field.chests[c.id];
    const crew = () => w.open.posts.filter((s) => s.def.camp === c.id && s.enemy?.alive);
    await until(() => crew().length >= 4);
    out.crew = crew().length;
    p.body.reset(c.x * 16 + 8, c.y * 16 + 22); await wait(150);
    out.locked = !chestOf(c.id).open;
    for (const s of crew()) s.enemy.takeHit(1e9, false, 0, true);
    p.body.reset(c.x * 16 + 8, c.y * 16 + 22);
    out.opened = await until(() => chestOf(c.id)?.open);
    // 다시 와도 오늘은 비어 있다. 쓰러뜨린 무리도 바로 나오지 않는다
    await put(20, 100); await put(c.x, c.y + 8);
    out.stays = chestOf(c.id).open && crew().length === 0;
    // 시간이 지나면 화면 밖에서 다시 나온다
    await put(20, 100); w.open.posts.forEach((s) => (s.readyAt = 0)); await put(camp.x, camp.y + 22);
    out.back = await until(() => crew().length >= 1);
    // 변종
    w.open.paused = true;
    for (const e of w.livingEnemies()) e.destroy();
    await put(63, 100);
    const make = (k, v, dx = 60) => window.__spawn.makeEnemy(w, k, p.x + dx, p.y, false, undefined, v);
    const kill = (e) => e.takeHit(1e9, false, 0, true);
    const pools = w.pools.length; kill(make('slime', 'poison')); out.poison = w.pools.length > pools;
    kill(make('slime', 'split')); out.split = await until(() => w.livingEnemies().filter((e) => e.variant === 'mini').length === 2);
    for (const e of w.livingEnemies()) kill(e);
    kill(make('slime', 'king', 80)); out.king = await until(() => w.livingEnemies().filter((e) => e.variant === 'split').length === 4);
    for (const e of w.livingEnemies()) e.destroy();
    const horn = make('goblin', 'horn', 70); const pal = make('goblin', undefined, 150); horn.tick = pal.tick = () => {};
    horn.notice(); out.horn = await until(() => pal.aggro);
    horn.destroy(); pal.destroy();
    const lancer = make('goblin', 'lancer', 70); lancer.notice(); let top = 0;
    await until(() => { top = Math.max(top, Math.hypot(lancer.body.velocity.x, lancer.body.velocity.y)); return top > 200; });
    out.lancer = Math.round(top); lancer.destroy();
    w.open.paused = false;
    // 길잡이 돌
    for (const s of o.stones) await put(s.x, s.y + 1);
    out.stones = run.save.explore.field.stones.length;
    await wait(200); out.talk = window.rpg.controls.interact;
    ui.hereAt = { x: p.x / 16, y: p.y / 16 }; ui.talk('waypoint');
    document.querySelector('.wnode[data-id=field]').click();
    out.rows = document.querySelectorAll('.pin').length;
    return out;
  });
  await shot(page, 'open-stones');
  await page.evaluate(() => document.querySelector(`.pin[data-at="${window.game.scene.getScene('world').map.open.stones[0].arrive}"]`).click());
  const moved = await page.waitForFunction(() => { const w = window.game.scene.getScene('world'); const s = w.map.open?.stones[0]; return s && !w.leaving && window.game.scene.isActive('world') && Math.hypot(w.player.x / 16 - s.x, w.player.y / 16 - s.y) < 5; }, null, { timeout: 8000 }).then(() => true, () => false);
  await page.waitForTimeout(500);
  await page.touchscreen.tap(53, 136);
  const big = await page.waitForSelector('.bigmap canvas', { timeout: 3000 }).then(() => true, () => false);
  await shot(page, 'open-map');
  console.log(`  넓은 초원: ${JSON.stringify(r)} 돌 이동 ${moved} 큰 지도 ${big}`);
  if (r.size.chunks > 20 || r.size.foes > 48) bad(`구역 · 몬스터가 쌓임 ${JSON.stringify(r.size)}`);
  for (const k of ['locked', 'opened', 'stays', 'back', 'poison', 'split', 'king', 'horn']) if (!r[k]) bad(`${k} 안 됨`);
  if (r.crew !== 4) bad(`야영지 무리 ${r.crew}마리`);
  if (r.lancer < 200) bad(`돌격 안 함 ${r.lancer}`);
  if (r.stones !== 3 || r.rows !== 4 || r.talk !== 'waypoint' || !moved || !big) bad('길잡이 돌 · 지도');
  if (r.places !== '18/18') bad(`명소 ${r.places}`);
  await page.close();
}

/** 넓어진 네 지역: 명소를 모두 돌고, 야영지를 비워 상자를 열고, 강적을 잡고, 길잡이 돌 지도로 다른 지역의 돌까지 이동 */
async function openRegion(map, next) {
  const page = await open(`넓은 ${map}`);
  const bad = (m) => problems.push(`[넓은 ${map}] ${m}`);
  await go(page, map);
  const r = await page.evaluate(async (map) => {
    const w = window.game.scene.getScene('world');
    const { run, ui } = window.rpg;
    const p = w.player;
    p.hurt = () => false;
    const o = w.map.open;
    const out = {};
    // 처음 얻는 장비 · 도움말 창이 뜨면 닫는다 (창이 떠 있으면 게임이 멈춘다)
    const closer = setInterval(() => window.game.scene.isPaused('world') && ui.close(), 200);
    const wait = (ms) => new Promise((res) => w.time.delayedCall(ms, res));
    const put = async (x, y) => { p.body.reset(x * 16 + 8, y * 16 + 8); w.cameras.main.centerOn(p.x, p.y); w.lpc.open.sync(p.x, p.y, true); await wait(400); };
    const until = async (f, ms = 5000) => { for (let t = 0; t < ms; t += 100) { if (f()) return true; await wait(100); } return !!f(); };
    const far = (t) => [t.x, t.y + (t.y + 24 < w.map.rows.length ? 22 : -22)];
    let chunks = 0, objs = 0, foes = 0, traps = 0;
    for (const pl of o.places) {
      await put(pl.x, pl.y + 1);
      chunks = Math.max(chunks, w.lpc.open.chunks.size); objs = Math.max(objs, w.children.list.length); foes = Math.max(foes, w.livingEnemies().length); traps = Math.max(traps, w.traps.length);
    }
    out.size = { chunks, objs, foes, traps };
    out.missed = o.places.filter((x) => !w.open.log.places.includes(x.id)).map((x) => x.id);
    out.camps = [];
    for (const camp of o.places.filter((x) => x.kind === 'camp')) {
      const c = o.chests.find((x) => x.camp === camp.id);
      delete run.save.explore[map].chests[c.id];
      const all = o.spawns.filter((s) => s.camp === camp.id).length;
      const crew = () => w.open.posts.filter((s) => s.def.camp === camp.id && s.enemy?.alive);
      // 이미 보이는 자리에는 나오지 않으므로 바깥에서 다가간다
      await put(...far(camp));
      await until(() => crew().length === all);
      const got = crew().length;
      for (const s of crew()) for (let i = 0; i < 4 && s.enemy?.alive; i++) s.enemy.takeHit(1e9, false, 0, true);
      // 해골은 다시 일어나므로 뼈 무더기까지 부순다
      await until(() => { for (const s of crew()) s.enemy.takeHit(1e9, false, 0, true); return crew().length === 0; });
      p.body.reset(c.x * 16 + 8, c.y * 16 + 22);
      const opened = await until(() => w.chests.find((x) => x.def.id === c.id)?.open);
      out.camps.push(got === all && opened ? 'ok' : `${camp.id} ${got}/${all} 상자 ${opened}`);
    }
    // 강적
    const kingAt = o.spawns.find((s) => s.elite === undefined && s.variant && ['silver', 'boneking', 'toadking', 'lavadrake'].includes(s.variant));
    await put(kingAt.x, kingAt.y + 18);
    const king = () => w.livingEnemies().find((e) => e.variant === kingAt.variant);
    out.king = await until(king);
    // 처음 잡은 강적은 지역 대표 장비를 반드시 떨어뜨리고, 주우면 도감에 오른다
    run.save.codex.items = []; run.save.inventory = [];
    const foe = king();
    for (let i = 0; i < 4 && foe?.alive; i++) foe.takeHit(1e9, false, 0, true);
    // 앞서 떨어진 장비가 바닥에 남아 있을 수 있으니, 대표 장비를 주울 때까지 하나씩 줍는다
    const sign = { forest: 'silverfang_ring', mine: 'bone_gauntlets', swamp: 'toadking_hide', volcano: 'lavadrake_ring' }[map];
    await until(() => {
      if (king()) king().takeHit(1e9, false, 0, true);
      const x = w.pickups.find((x) => x.item?.base === sign) ?? w.pickups.find((x) => x.item);
      if (x) p.body.reset(x.img.x, x.img.y);
      return run.save.inventory.some((i) => i.base === sign);
    });
    out.gear = run.save.inventory.map((i) => i.base + (i.power ? '★' : ''));
    for (const s of o.stones) await put(s.x, s.y + 1);
    out.stones = run.save.explore[map].stones.length;
    out.talk = await until(() => window.rpg.controls.interact === 'waypoint');
    ui.hereAt = { x: p.x / 16, y: p.y / 16 };
    clearInterval(closer);
    ui.close();
    return out;
  }, map);
  await page.evaluate(() => window.rpg.ui.talk('waypoint'));
  await shot(page, `way-${map}`);
  await page.click(`.wnode[data-id=${map}]`);
  const pins = await page.evaluate(() => [document.querySelectorAll('.pin').length, document.querySelectorAll('.pin[disabled]').length]);
  await shot(page, `way-${map}-in`);
  // 다른 지역의 돌로
  await page.evaluate((next) => { const M = window.rpg.run.save; M.visited.push(next); M.explore[next] = { seen: [0, 1, 2], places: [], stones: ['zz'], chests: {} }; }, next);
  await page.click('[data-act=back]');
  await page.click(`.wnode[data-id=${next}]`);
  await page.click('.pin');
  const moved = await page.waitForFunction((next) => { const w = window.game.scene.getScene('world'); return w.map?.id === next && !w.leaving && w.player?.active && w.open; }, next, { timeout: 10000 }).then(() => true, () => false);
  console.log(`  넓은 ${map}: ${JSON.stringify(r)} 돌 ${pins} 이동 ${moved}`);
  if (r.size.chunks > 20 || r.size.foes > 48) bad(`구역 · 몬스터가 쌓임 ${JSON.stringify(r.size)}`);
  if (r.missed.length) bad(`못 들른 명소 ${r.missed}`);
  if (r.camps.some((c) => c !== 'ok')) bad(`야영지 ${r.camps}`);
  if (!r.king) bad('강적 없음');
  if (!r.gear.includes({ forest: 'silverfang_ring★', mine: 'bone_gauntlets★', swamp: 'toadking_hide★', volcano: 'lavadrake_ring★' }[map])) bad(`대표 장비 없음 ${r.gear}`);
  if (r.stones !== 3 || !r.talk || pins[0] !== 4 || pins[1] !== 1 || !moved) bad('길잡이 돌 · 지도 이동');
  if (['mine', 'volcano'].includes(map) && !r.size.traps) bad('함정 없음');
  await page.close();
}

/** 지역별 그림: 두 바퀴 돌아도 메모리가 늘지 않고, 인터넷이 끊겨도 모두 새 그림으로 나오는지 */
async function regionArt() {
  const page = await open('지역 그림');
  await page.evaluate(() => { const m = window.rpg.run.save.mercs; m.owned = ['archer', 'mage']; m.party = ['archer', 'mage']; });
  await page.context().setOffline(true); // 켠 뒤로는 인터넷 없이
  const tour = ['town', 'field', 'dungeon', 'forest', 'den', 'mine', 'quarry', 'swamp', 'lair', 'volcano', 'peak', 'pass', 'antler', 'lake', 'watch', 'throne', 'deep'];
  const sums = [];
  const slow = [];
  for (const round of [1, 2]) {
    let top = 0;
    const row = [];
    for (const m of tour) {
      const t = Date.now();
      await page.evaluate((m) => { window.rpg.ui.hooks.restartWorld({ map: m, arrive: 'a', depth: m === 'deep' ? (window.__d = (window.__d ?? 13) + 12) : undefined }); window.rpg.ui.close(); }, m);
      await page.waitForFunction((m) => { const w = window.game.scene.getScene('world'); return w.map?.id === m && w.ready && w.player?.active; }, m, { timeout: 15000 });
      slow.push(Date.now() - t);
      const r = await page.evaluate(async () => {
        const w = window.game.scene.getScene('world');
        w.player.hurt = () => false;
        if (w.boss) w.summonMinions(w.boss.x, w.boss.y);
        await new Promise((res) => setTimeout(res, 900));
        let mem = 0;
        for (const t of Object.values(window.game.textures.list)) for (const s of t.source) mem += (s.width * s.height * 4) / 1048576;
        const old = [...w.enemies.getChildren()].filter((e) => e.alive && !e.skin && e.texture.key !== 'px').map((e) => e.kind); // px: 허수아비의 투명한 판정
        for (const c of w.companions) if (!c.skin) old.push(c.id);
        return { mem, old, n: w.enemies.getLength(), mercs: w.companions.length };
      });
      if (r.old.length) problems.push(`[지역 그림] ${m}: 예전 그림 ${r.old}`);
      if (m !== 'town' && r.mercs !== 2) problems.push(`[지역 그림] ${m}: 용병 ${r.mercs}명`);
      row.push(`${m} ${r.mem.toFixed(0)}`);
      top = Math.max(top, r.mem);
    }
    sums.push(top);
    console.log(`  그림 메모리 ${round}바퀴 (MB): ${row.join(' · ')}`);
  }
  if (sums[1] > sums[0] + 12) problems.push(`[지역 그림] 메모리가 늘어남 ${sums}`);
  await page.close();
  // 켤 때 파일을 못 받았고 다시 받기도 안 되면: 멈추지 않고 예전 그림으로
  const p2 = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  p2.on('pageerror', (e) => problems.push(`[그림 없음] ${e.message}`));
  await p2.route(/\/wolf\.png$/, (r) => r.abort());
  await p2.goto(URL_);
  await p2.waitForFunction(() => window.rpg && document.querySelector('.title-logo'), null, { timeout: 15000 });
  await go(p2, 'forest');
  const mix = await p2.evaluate(() => { const w = window.game.scene.getScene('world'); return [w.livingEnemies().filter((e) => e.kind === 'wolf').every((e) => !e.skin && e.visible), w.livingEnemies().filter((e) => e.kind === 'slinger').every((e) => e.skin)]; });
  if (!mix[0] || !mix[1]) problems.push(`[그림 없음] 늑대만 예전 그림이어야 함 ${mix}`);
  await p2.close();
}

/** 창 안의 갈래 단추를 차례로 눌러 본다 (오류 · 화면 밖으로 넘치는 글) */
async function insides(page, name) {
  const n = await page.evaluate(() => document.querySelectorAll('.ui-panel .chip[data-act=sub], .ui-panel .npc-head ~ .head .tab').length);
  for (let i = 0; i < Math.max(1, n); i++) {
    const bad = await page.evaluate((i) => {
      document.querySelectorAll('.ui-panel .chip[data-act=sub], .ui-panel .npc-head ~ .head .tab')[i]?.click();
      const r = document.querySelector('.ui-panel')?.getBoundingClientRect();
      if (!r) return '창이 닫힘';
      const e = [...document.querySelectorAll('.ui-panel *:not(.hero-img)')].find((x) => { const b = x.getBoundingClientRect(); return b.width && (b.right > r.right + 1 || b.left < r.left - 1); });
      return e ? `넘침: ${e.className} ${e.textContent.slice(0, 20)}` : '';
    }, i);
    if (bad) problems.push(`${name} ${i + 1}번째 화면 ${bad}`);
    if (n) await shot(page, `${name}-${i + 1}`);
  }
}

async function menus() {
  const page = await open('메뉴');
  await go(page, 'town');
  for (const t of TABS) {
    await page.evaluate((t) => { window.rpg.ui.close(); window.rpg.ui.openMenu(t); }, t);
    await page.waitForTimeout(150);
    await shot(page, `menu-${t}`);
    await insides(page, `menu-${t}`);
    if (t !== 'skills') continue;
    await page.click('[data-act=sub][data-id=tech]');
    for (const k of ['buff', 'ult', 'main']) {
      await page.click(`[data-act=slot][data-id=${k}]`);
      await shot(page, `menu-skills-${k}`);
      const [seen, wide] = await page.evaluate(() => { const e = document.querySelector('.ui-panel .ui-scroll'); return [e.dataset.slot, e.scrollWidth - e.clientWidth]; });
      if (seen !== k || wide > 0) problems.push(`[메뉴] 스킬 칸 ${k} 이 열리지 않음`);
    }
    // 궁극기 고르기와 룬 끼우기가 저장되는가
    await page.evaluate(() => { const s = window.rpg.run.save; s.techs.bag = { might2: 1, flow1: 3, multi1: 1 }; window.rpg.ui.openMenu('skills'); });
    await page.click('[data-act=slot][data-id=ult]');
    await page.click('[data-act=look][data-id=moonflash]');
    await page.click('[data-act=ult][data-id=moonflash]');
    await page.click('[data-act=torune]');
    await page.click('.picks [data-k=might2]');
    await page.click('[data-act=runeon][data-k=might2]');
    await shot(page, 'menu-skills-ult-rune');
    const got = await page.evaluate(() => { const t = window.rpg.run.save.techs; const r = [t.ult.sword, t.runes[0], !!document.querySelector('.picks .lock[data-k=multi1]')]; t.ult = {}; t.runes = [null, null]; t.bag = {}; return r; });
    if (got[0] !== 'moonflash' || got[1] !== 'might2' || !got[2]) problems.push(`[메뉴] 궁극기 고르기 ${got}`);
    // 주공격 룬: 끼우기 → 빼기, 특성: 배우기 → 핵심 특성 고르기
    const steps = await page.evaluate(() => {
      const s = window.rpg.run.save;
      const old = structuredClone({ techs: s.techs, skills: s.skills, level: s.level, mastery: s.mastery });
      const go = (q) => { const e = document.querySelector(`.ui-panel ${q}`); if (!e) throw new Error(`없음: ${q}`); e.click(); };
      const out = [];
      s.level = 40; s.skills = {}; s.mastery.sword = 9000; s.techs.main.sword = 'wave'; s.techs.bag = { ember1: 1 }; s.techs.gift = true;
      window.rpg.ui.openMenu('skills');
      go('[data-act=runefor][data-id=main]'); go('.picks [data-k=ember1]'); go('[data-act=mruneon]');
      out.push(s.techs.mainRunes.wave?.[0] === 'ember1');
      go('[data-act=mruneoff]'); out.push(!s.techs.mainRunes.wave?.[0]);
      go('[data-act=sub][data-id=tech]'); go('[data-act=slot][data-id=main]'); go('.evo'); out.push(!!s.techs.evo.wave);
      go('[data-act=look][data-id=spin]'); go('[data-act=main]'); out.push(s.techs.main.sword === 'spin');
      go('[data-act=sub][data-id=tree]');
      const learn = (id, n) => { go(`[data-act=node][data-id=${id}]`); for (let i = 0; i < n; i++) go('[data-act=learn]'); };
      learn('sharp', 3); learn('precision', 2); learn('finisher', 2);
      go('.kslot.can'); go('[data-act=node][data-id=ks_tempest]'); go('[data-act=learn]');
      out.push(s.skills.ks_tempest === 1 && s.skills.finisher === 2);
      Object.assign(s, old);
      window.rpg.ui.openMenu('skills'); go('[data-act=sub][data-id=tech]');
      return out;
    });
    if (steps.some((x) => !x)) problems.push(`[메뉴] 룬 · 진화 · 기술 · 특성 고르기 ${steps}`);
  }
  await page.evaluate(() => window.rpg.ui.close());
  for (const n of ['merchant', 'smith', 'elder', 'captain', 'waypoint', 'board', 'campfire', 'inn', 'hall', 'tower']) {
    await page.evaluate((n) => window.rpg.ui.talk(n), n);
    await page.waitForTimeout(150);
    await shot(page, `npc-${n}`);
    if (['merchant', 'smith', 'captain'].includes(n)) await page.evaluate(() => document.querySelector('.ui-panel [data-act=c0]')?.click());
    await insides(page, `npc-${n}`);
    await page.evaluate(() => window.rpg.ui.close());
  }
  await page.close();
}
/** 새 부위 전설 효과: 끼웠을 때만 켜지는지, 실제 게임 안에서 하나씩 */
/** 장비 옵션 15종이 실제로 듣는가 + 재련 화면(범위 · 전용 · 잠금) · 비교 세 줄 */
async function options() {
  const page = await open('장비 옵션');
  await go(page, 'field');
  const r = await page.evaluate(async () => {
    const w = window.game.scene.getScene('world');
    const { run, controls } = window.rpg;
    const G = await import('/src/state/game.ts');
    const p = w.player;
    const wait = (ms) => new Promise((res) => w.time.delayedCall(ms, res));
    const put = (stat, value) => {
      run.save.equip = { weapon: { uid: 't', base: 'seal_blade', rarity: 2, tier: 8, affixes: [], plus: 0 }, ring: { uid: 'r', base: 'drakefire_ring', rarity: 2, tier: 8, plus: 0, affixes: stat ? [{ stat, value }] : [] } };
      run.version++;
    };
    if (w.open) w.open.paused = true;
    for (const e of w.livingEnemies()) { e.tick = () => {}; e.body.reset(8, 8); }
    const foe = window.__spawn.makeEnemy(w, 'goblin', p.x + 20, p.y);
    foe.tick = () => {}; foe.maxHp = foe.hp = 1e9;
    w.onEnemyDamaged = () => {};
    const near = (a, b) => Math.abs(a / b - 1) < 0.02;
    const hit = (o = {}, rnd = 0.999) => { const m = Math.random; Math.random = () => rnd; const d = w.combat.hitEnemy(foe, 100, { heavy: false, fromX: p.x, fromY: p.y, ...o }); Math.random = m; return d; };
    // 옵션을 뺐을 때와 끼웠을 때의 비율
    const ratio = async (stat, v, f) => { put(); const a = await f(); put(stat, v); const b = await f(); return b / a; };
    const out = {};
    out.mainDmg = near(await ratio('mainDmg', 10, () => hit()), 1.1) && near(await ratio('mainDmg', 10, () => hit({ proc: false })), 1);
    out.critDmg = near(await ratio('critDmg', 21, () => hit({ forceCrit: true })), 1 + 0.21 / 1.5);
    w.boss = foe; out.bossDmg = near(await ratio('bossDmg', 10, () => hit()), 1.1); w.boss = null; out.bossDmg &&= near(await ratio('bossDmg', 10, () => hit()), 1);
    const roll = async () => { p.dodgeReadyAt = 0; controls.dodgeQueued = true; await wait(500); return hit(); };
    out.rollDmg = near(await ratio('rollDmg', 10, roll), 1.1); await wait(2300); out.rollDmg &&= near(await ratio('rollDmg', 10, () => hit()), 1);
    const dot = async () => { w.combat.dots.length = 0; const h = foe.hp; w.combat.techDot(foe, 'fire', 100, 650); await wait(900); return h - foe.hp; };
    out.stateDmg = near(await ratio('stateDmg', 20, dot), 1.2);
    out.dodgeCd = near(await ratio('dodgeCd', 10, async () => { await wait(300); p.dodgeReadyAt = 0; const { PLAYER } = await import('/src/config.ts'); p.startDodge(w.time.now); const d = p.dodgeReadyAt - w.time.now - PLAYER.dodge.duration; await wait(400); return d; }), 0.9);
    const sturdy = async (f) => { p.hp = G.stats().maxHp; p.invulnUntil = 0; p.pstate = 'normal'; await wait(30); p.invulnUntil = 0; const m = Math.random; let n = 0; Math.random = () => (n++ ? m() : 0.5); /* 첫 난수(피해 흔들림)만 고정 */ const h = p.hp; f(); Math.random = m; return h - p.hp; };
    const pain = () => G.stats().def + 60;
    out.trapRes = near(await ratio('trapRes', 25, () => sturdy(() => p.hurtTrap(pain() * 4, p.x, p.y))), 0.75) && near(await ratio('trapRes', 25, () => sturdy(() => p.hurt(pain() * 4, p.x, p.y))), 1);
    out.guard = Math.abs((await ratio('guard', 8, () => sturdy(() => p.hurt(pain() * 4, p.x, p.y)))) - 0.92) < 0.02;
    const buff = async (what) => { p.endBuff(); p.useBuff(w.time.now); return (what === 'ms' ? Math.max(...Object.values(p.buffEnds)) : p.buffReadyAt) - w.time.now; };
    out.buffMs = near(await ratio('buffMs', 15, () => buff('ms')), 1.15);
    out.buffCd = near(await ratio('buffCd', 10, () => buff('cd')), 0.9);
    out.potion = near(await ratio('potion', 25, async () => { run.save.potions = 5; p.potionReadyAt = 0; p.hp = 10; p.drinkPotion(w.time.now); return p.hp - 10; }), 1.25);
    out.killHp = await (async () => { put('killHp', 12); p.hp = 50; p.onKill(w.time.now); return Math.round(p.hp) === 62; })();
    out.gold = near(await ratio('gold', 20, async () => G.build().goldMult), 1.2);
    out.ultDmg = near(await ratio('ultDmg', 15, async () => G.ultNow('blades').dmg), 1.15);
    out.ultCd = near(await ratio('ultCd', 8, async () => G.ultNow('blades').cooldownMs), 0.92);
    return out;
  });
  console.log('  장비 옵션', JSON.stringify(r));
  for (const [k, ok] of Object.entries(r)) if (!ok) problems.push(`[장비 옵션] ${k}: 듣지 않음`);
  // 재련: 한 줄 잠그기
  await page.evaluate(async () => {
    const { run, ui } = window.rpg;
    const L = await import('/src/systems/loot.ts');
    const rng = L.seededRng(4);
    const s = run.save;
    s.equip = {}; s.inventory = [];
    for (const slot of ['weapon', 'armor', 'accessory', 'helmet', 'gloves', 'boots', 'ring']) { s.equip[slot] = L.makeItem(8, rng, { slot, rarity: 3 }); s.inventory.push(L.makeItem(8, rng, { slot, rarity: 2 })); }
    s.gold = 999; s.materials = { ore: 50 };
    run.version++;
    ui.talk('smith');
  });
  await page.waitForTimeout(200);
  await page.evaluate(() => document.querySelector('.ui-panel [data-act=c0]')?.click());
  await page.waitForTimeout(200);
  await page.click('[data-act=tab][data-tab=reroll]', { timeout: 4000 });
  await page.click('[data-act=lock][data-slot=weapon][data-i="1"]', { timeout: 4000 });
  const read = () => page.evaluate(() => ({ a: window.rpg.run.save.equip.weapon.affixes.map((x) => `${x.stat}${x.value}`), gold: window.rpg.run.save.gold, ore: window.rpg.run.save.materials.ore, on: document.querySelectorAll('.lockline.on').length }));
  const before = await read();
  await shot(page, 'option-reroll');
  await page.click('[data-act=reroll][data-slot=weapon]', { timeout: 4000 });
  const after = await read();
  if (after.a[1] !== before.a[1] || after.a.join() === before.a.join() || before.gold - after.gold !== 60 || before.ore - after.ore !== 4 || after.on !== 1) problems.push(`[장비 옵션] 잠그고 재련: ${JSON.stringify({ before, after })}`);
  await insides(page, 'option-reroll');
  await page.evaluate(() => { window.rpg.ui.close(); window.rpg.ui.openMenu('bag'); });
  for (const i of [4, 5]) {
    await page.evaluate((i) => document.querySelector(`.tile[data-uid="${window.rpg.run.save.inventory[i].uid}"]`).click(), i);
    await shot(page, `option-compare-${i}`);
    await insides(page, `option-compare-${i}`);
    if ((await page.locator('.dock .sides div').count()) !== 3) problems.push('[장비 옵션] 비교 세 줄이 없음');
    await page.click('.dock [data-act=more]');
    await shot(page, `option-compare-${i}-more`);
    if ((await page.locator('.pop .cmp tr').count()) < 3) problems.push('[장비 옵션] 자세한 비교표가 없음');
    await page.click('.pop [data-act=less]');
  }
  // 강화 맞춰 비교: 켜면 낮은 쪽이 같은 강화로 계산되고, 장비 자체는 그대로
  const even = await page.evaluate(() => {
    const s = window.rpg.run.save;
    const it = { ...s.equip.weapon, uid: 'even-test', plus: 0 };
    const was = s.equip.weapon.plus;
    s.equip.weapon.plus = 7; s.inventory.push(it); window.rpg.run.version++;
    window.rpg.ui.close(); window.rpg.ui.openMenu('bag');
    const gain = () => document.querySelector('.dock .gain-tag').textContent;
    document.querySelector('.tile[data-uid="even-test"]').click();
    const off = gain();
    document.querySelector('.dock [data-act=even]').click();
    const on = gain();
    const kept = [s.equip.weapon.plus, it.plus].join() === '7,0' && s.settings.evenPlus;
    document.querySelector('.bag-head [data-act=even]').click();
    s.equip.weapon.plus = was; s.inventory.splice(s.inventory.indexOf(it), 1); window.rpg.run.version++;
    window.rpg.ui.close(); window.rpg.ui.openMenu('bag');
    return { off, on, kept };
  });
  if (!even.off.includes('▼') || !even.on.includes('그대로') || !even.kept) problems.push(`[장비 옵션] 강화 맞춰 비교 ${JSON.stringify(even)}`);
  // 위 칸을 누르면 그 부위만, 갈아입으면 가방의 것과 바뀐다
  const swap = await page.evaluate(() => {
    const s = window.rpg.run.save;
    const go = (q) => { const e = document.querySelector(`.ui-panel ${q}`); if (!e) throw new Error(`없음: ${q}`); e.click(); };
    const uid = s.inventory.find((i) => document.querySelector(`.tile[data-uid="${i.uid}"]`))?.uid;
    go('[data-act=slotpick][data-slot=boots]');
    const only = document.querySelectorAll('.ui-panel .tile').length;
    const next = document.querySelector('.ui-panel .tile').dataset.uid;
    go('.tile'); go('.dock [data-act=equip]');
    const on = s.equip.boots.uid === next;
    go('[data-act=allbag]');
    return { uid: !!uid, only, on, all: document.querySelectorAll('.ui-panel .tile').length === s.inventory.length };
  });
  if (!swap.uid || swap.only !== 1 || !swap.on || !swap.all) problems.push(`[장비 옵션] 부위 고르기 · 장착 ${JSON.stringify(swap)}`);
  await page.evaluate(() => { window.rpg.ui.close(); window.rpg.ui.openMenu('stats'); });
  // 능력치를 하나씩 눌러도 설명이 비지 않는가
  const blank = await page.evaluate(() => [...document.querySelectorAll('.sgroup [data-act=stat]')].map((e) => e.dataset.id).filter((id) => { document.querySelector(`.sgroup [data-id=${id}]`).click(); return !document.querySelector('.dock p')?.textContent.trim(); }));
  if (blank.length) problems.push(`[능력] 설명이 빈 능력치 ${blank}`);
  await shot(page, 'option-stats');
  await page.close();
}

async function powers() {
  const page = await open('전설 효과');
  await go(page, 'field');
  const r = await page.evaluate(async () => {
    const w = window.game.scene.getScene('world');
    const { run, controls } = window.rpg;
    const p = w.player;
    const BASE = { helmet: 'drake_helm', gloves: 'drake_gauntlets', boots: 'drake_boots', ring: 'drakefire_ring' };
    const wait = (ms) => new Promise((res) => w.time.delayedCall(ms, res));
    const now = () => w.time.now;
    const wear = (slot, power) => {
      for (const k of Object.keys(BASE)) delete run.save.equip[k];
      run.save.equip.weapon = { uid: 't', base: 'seal_blade', rarity: 2, tier: 8, affixes: [], plus: 0 };
      delete run.save.equip.armor; delete run.save.equip.accessory;
      if (slot) run.save.equip[slot] = { uid: 'x', base: BASE[slot], rarity: 3, tier: 8, affixes: [], plus: 0, power };
      run.version++;
    };
    if (w.open) w.open.paused = true; // 넓은 지도: 몬스터를 더 내보내지 않게
        for (const e of w.livingEnemies()) { e.tick = () => {}; e.body.reset(8, 8); }
    const home = { x: p.x, y: p.y };
    const es = [[18, 0], [24, 10], [22, -12]].map(([dx, dy]) => window.__spawn.makeEnemy(w, 'goblin', p.x + dx, p.y + dy));
    for (const e of es) { e.realTick = e.tick.bind(e); e.tick = () => {}; }
    const reset = (gap = 0) => {
      p.pstate = 'normal'; p.setAlpha(1); p.body.reset(home.x, home.y); p.facing = 0;
      p.buffReadyAt = p.dodgeReadyAt = p.potionReadyAt = p.invulnUntil = p.nextAttackAt = p.attackLockUntil = 0;
      controls.moveX = controls.moveY = 0;
      es.forEach((e, i) => { e.body.reset(home.x + 18 + gap + i * 3, home.y + (i - 1) * 11); e.maxHp = e.hp = 1e7; e.knockUntil = 0; e.stunStars?.destroy(); e.stunStars = undefined; e.slowUntil = 0; });
      run.hp = 1e9; p.healFull();
    };
    const press = async (k, ms) => { controls[k] = true; await wait(ms); };
    /** 효과를 끼웠을 때와 뺐을 때의 결과를 나란히 */
    const both = async (slot, power, f) => {
      const out = [];
      for (const on of [false, true]) { wear(on ? slot : null, power); reset(); out.push(await f()); }
      return out;
    };
    const out = {};
    // 강철 의지: 큰 피해 뒤 두 번째 피해가 줄어든다
    out.ironwill = await both('helmet', 'ironwill', async () => {
      const hit = () => { p.invulnUntil = 0; p.pstate = 'normal'; const b = p.hp; p.hurt(run.hp * 0.9 + 60, home.x + 9, home.y); return b - p.hp; };
      hit(); const max = p.hp; p.healFull(); return max > 0 && now() < p.ironUntil;
    });
    out.potionburst = await both('helmet', 'potionburst', async () => { run.hp = 10; run.save.potions = 5; await press('potionQueued', 120); return es.every((e) => e.hp < 1e7 && e.stunned); });
    out.recover = await both('helmet', 'recover', async () => { run.hp = 10; p.lastHurtAt = now() - 6000; p.recoverAt = 0; await wait(150); return p.hp > 10; });
    out.magnet = await both('gloves', 'magnet', async () => {
      es.forEach((e, i) => e.body.reset(home.x + 48, home.y + (i - 1) * 10));
      p.comboIndex = 2; p.lastAttackAt = now(); controls.attackHeld = true; await wait(60); controls.attackHeld = false; await wait(250);
      return es[1].x < home.x + 46 && es[1].hp < 1e7;
    });
    out.weakspot = await both('gloves', 'weakspot', async () => {
      const d = []; for (let i = 0; i < 5; i++) d.push(w.combat.hitEnemy(es[0], 1, { heavy: false, fromX: p.x, fromY: p.y }));
      return w.combat.weakHits.has(es[0]) && d[4] > Math.min(...d.slice(0, 4)) * 1.5;
    });
    out.giantslayer = await both('gloves', 'giantslayer', async () => {
      const avg = (e) => { let s = 0; for (let i = 0; i < 300; i++) s += w.combat.hitEnemy(e, 1, { heavy: false, forceCrit: true, fromX: p.x, fromY: p.y }); return s; };
      const plain = avg(es[0]); es[1].champion = '점검'; const ch = avg(es[1]); es[1].champion = null; return ch / plain > 1.2;
    });
    out.doubleroll = await both('boots', 'doubleroll', async () => { 
      p.extraRollAt = 0; controls.dodgeQueued = true;
      while (p.pstate !== 'dodge') await wait(10);
      while (p.pstate === 'dodge') await wait(10);
      // 구르기가 끝나자마자 다시: 대기시간이 남아 있을 때만 의미가 있다
      // (점검이 밀려 대기시간이 끝난 뒤에 구른 것은 치지 않는다: 새로 구른 순간이 첫 대기시간 안이어야 한다)
      const first = p.dodgeReadyAt; controls.dodgeQueued = true;
      while (now() < first && p.dodgeReadyAt === first) await wait(5);
      const again = p.dodgeReadyAt > first && p.pstate === 'dodge' && now() < first;
      controls.dodgeQueued = false; while (p.pstate === 'dodge') await wait(10);
      return again;
    });
    await wait(400);
    out.frostwake = await both('boots', 'frostwake', async () => {
      es.forEach((e) => { e.aggro = true; }); await press('dodgeQueued', 300);
      const e = es[1]; e.body.reset(p.x + 70, p.y); e.think = () => e.moveToward(p.x, p.y, 100); e.realTick(now(), 16, p); const v = Math.abs(e.body.velocity.x); e.body.reset(home.x, home.y);
      return v > 0 && v < 60;
    });
    out.perfect = await both('boots', 'perfect', async () => { controls.dodgeQueued = true; await wait(50); p.hurt(10, p.x + 5, p.y); return es.every((e) => e.stunned); });
    await wait(400);
    out.quickaux = await both('ring', 'quickaux', async () => { run.save.buff = 'cry'; p.buffReadyAt = 0; await press('buffQueued', 60); const c = p.buffCooldown; p.endBuff(); await wait(100); return Math.abs(c - 20000 * 0.75 * 0.9) < 1; /* 검 숙련 50이 10% 더 줄인다 */ });
    out.resonant = await both('ring', 'resonant', async () => { run.save.ultCd = 25000; p.ultCutLeft = 10000; p.ultSeen = new Set(); es.slice(0, 3).forEach((e) => p.ultHit(e)); return run.save.ultCd <= 21000; });
    out.afterglow = await both('ring', 'afterglow', async () => { run.save.ultCd = 0; const a = p.aspd(now()); await press('ultQueued', 100); return p.aspd(now()) > a * 1.1; });
    return out;
  });
  for (const [k, v] of Object.entries(r)) if (v[0] || !v[1]) problems.push(`[전설 효과] ${k}: 뺐을 때 ${v[0]}, 끼웠을 때 ${v[1]}`);
  console.log(`  전설 효과 ${Object.values(r).filter((v) => !v[0] && v[1]).length}/${Object.keys(r).length}종 확인`);
  await page.close();
}
/** 시련의 굴: 입구에서 층 고르기 → 축복 셋 → 층마다 몬스터 → 축복 작동 → 요새 왕복 → 쓰러지면 끝 */
async function deep() {
  const page = await open('시련의 굴');
  const bad = (m) => problems.push(`[시련의 굴] ${m}`);
  const at = (map, depth) => page.waitForFunction(([m, d]) => { const w = window.game.scene.getScene('world'); return w.map?.id === m && (!d || w.map.depth === d) && w.player?.active && !w.leaving && window.game.scene.isActive('world') | window.game.scene.isPaused('world'); }, [map, depth], { timeout: 15000 });
  const enter = async (depth) => { await page.evaluate((d) => { window.rpg.ui.close(); window.rpg.ui.hooks.restartWorld({ map: 'deep', arrive: 'a', depth: d }); }, depth); await at('deep', depth); };
  /** 열린 축복 창에서 첫 번째를 계속 고른다. 고른 수 */
  const pick = async () => {
    await page.waitForSelector('.bless-card', { timeout: 8000 }).catch(() => bad('축복 창이 안 뜸'));
    let n = 0;
    while (await page.evaluate(() => { const b = document.querySelector('.bless-card'); b?.click(); return !!b; })) n++;
    return n;
  };
  // 들판 입구로 걸어 들어가면 층을 묻는다
  // 체력을 채운다 (레벨만 올린 채라 1/8 뿐이면, 느린 컴퓨터에서 축복 창이 뜨기 전에 쓰러진다)
  await page.evaluate(() => { window.rpg.run.save.deepest = 47; window.rpg.run.hp = 99999; });
  await go(page, 'field');
  await page.evaluate(() => { const w = window.game.scene.getScene('world'); w.player.hurt = () => false; w.map.rows.forEach((r, y) => { const x = r.indexOf('Q'); if (x >= 0) w.player.body.reset(x * 16 + 8, y * 16 + 10); }); });
  await page.waitForSelector('.floors button', { timeout: 8000 }).catch(() => bad('입구에서 층을 안 물어봄'));
  await shot(page, 'deep-gate');
  await page.evaluate(() => document.querySelector('.floors [data-d="25"]').click());
  await at('deep', 25);
  await page.waitForSelector('.bless-card', { timeout: 8000 }).catch(() => {});
  await shot(page, 'deep-bless');
  const first = await pick();
  if (first !== 3) bad(`25층 시작인데 축복 ${first}개`);
  // 요새에 다녀와도 이어진다
  await go(page, 'town');
  const town = await page.evaluate(() => { const s = window.rpg.run.save; return [s.portal?.map, s.portal?.depth, s.deep?.picks.length, window.rpg.run.inDeep]; });
  if (town.join() !== 'deep,25,3,false') bad(`요새에서 이어지지 않음: ${town}`);
  await enter(25);
  for (const d of [26, 27, 28]) await enter(d);
  if ((await pick()) !== 1) bad('28층에서 축복 하나가 아님');
  // 층마다 나오는 몬스터 (그림이 없는 몬스터가 없는지까지)
  const kinds = new Set();
  for (const d of [3, 8, 15, 25, 36, 47]) {
    await enter(d);
    const r = await page.evaluate(() => { const w = window.game.scene.getScene('world'); w.player.hurt = () => false; return w.livingEnemies().map((e) => [e.kind, !!e.skin]); });
    for (const [k, skin] of r) { kinds.add(k); if (!skin) bad(`${k} 새 그림 없음`); }
    if (d >= 5) await pick();
    await page.waitForTimeout(300);
    await shot(page, `deep-${d}`);
  }
  // 축복마다 켜지는지
  const r = await page.evaluate(async () => {
    const w = window.game.scene.getScene('world');
    const { run, controls } = window.rpg;
    const p = w.player;
    delete p.hurt;
    const wait = (ms) => new Promise((res) => w.time.delayedCall(ms, res));
    if (w.open) w.open.paused = true; // 넓은 지도: 몬스터를 더 내보내지 않게
        for (const e of w.livingEnemies()) { e.tick = () => {}; e.body.reset(8, 8); }
    run.save.equip = { weapon: { uid: 't', base: 'seal_blade', rarity: 2, tier: 8, affixes: [], plus: 0 } };
    run.save.mercs.party = [];
    const home = { x: p.x, y: p.y };
    const es = [0, 1, 2].map((i) => window.__spawn.makeEnemy(w, 'goblin', p.x + 16, p.y + (i - 1) * 10));
    for (const e of es) e.tick = () => {};
    const hit = (e, o = {}) => { let s = 0; for (let i = 0; i < 200; i++) s += w.combat.hitEnemy(e, 1, { heavy: false, forceCrit: true, fromX: p.x, fromY: p.y, ...o }); return s; };
    const both = async (id, f) => {
      const out = [];
      for (const on of [false, true]) {
        run.save.deep.picks = on ? [id] : []; run.save.deep.reborn = false; run.version++;
        p.pstate = 'normal'; p.body.reset(home.x, home.y);
        p.dodgeReadyAt = p.invulnUntil = p.buffReadyAt = p.orbitAt = p.meteorAt = p.stormAt = p.wardUsed = p.heatUntil = 0;
        es.forEach((e, i) => { e.body.reset(home.x + 16, home.y + (i - 1) * 10); e.maxHp = e.hp = 1e8; e.slowUntil = 0; });
        p.healFull();
        out.push(await f());
      }
      return out;
    };
    const more = (a, k) => a[1] / a[0] > k;
    const hurt = () => es.some((e) => e.hp < 1e8);
    const out = {};
    const flag = async (id, f) => { const v = await both(id, f); out[id] = !v[0] && v[1]; };
    await flag('storm', async () => { controls.dodgeQueued = true; await wait(80); const h = hurt(); await wait(300); return h; });
    await flag('frost', async () => { hit(es[0]); return w.time.now < es[0].slowUntil; });
    await flag('orbit', async () => { await wait(80); return hurt(); });
    await flag('meteor', async () => { await wait(750); return hurt(); });
    await flag('harvest', async () => { run.hp = 10; p.onKill(w.time.now); return run.hp > 10; });
    await flag('ward', async () => !p.hurt(10, p.x + 5, p.y));
    await flag('rebirth', async () => { run.hp = 1; const over = w.onPlayerDead; w.onPlayerDead = () => {}; p.hurt(1e5, p.x + 5, p.y); w.onPlayerDead = over; const ok = run.hp > 1 && p.pstate !== 'dead'; p.pstate = 'normal'; p.setAngle(0); return ok; });
    out.heat = more(await both('heat', async () => { for (let i = 0; i < 12; i++) p.onKill(w.time.now); return hit(es[0]); }), 1.2);
    out.opening = more(await both('opening', async () => hit(es[0])), 1.4);
    out.crusher = more(await both('crusher', async () => hit(es[0], { finisher: true })), 1.25);
    out.glass = more(await both('glass', async () => hit(es[0])), 1.2);
    out.overload = more(await both('overload', async () => hit(es[0], { ult: 1 })), 1.5) && !more(await both('overload', async () => hit(es[0])), 0.95);
    out.stone = !more(await both('stone', async () => { p.invulnUntil = 0; const b = run.hp; p.hurt(200, p.x + 5, p.y); return b - run.hp; }), 0.85);
    out.greed = more(await both('greed', async () => hit(es[0])), 0.7) && !more(await both('greed', async () => hit(es[0])), 0.95);
    await flag('blood', async () => { run.hp = 10; hit(es[0]); return run.hp > 10; });
    out.gale = !more(await both('gale', async () => { const t = w.time.now; controls.dodgeQueued = true; await wait(60); const c = p.dodgeReadyAt - t; await wait(300); return c; }), 0.8);
    return out;
  });
  for (const [k, ok] of Object.entries(r)) if (!ok) bad(`축복 ${k} 안 켜짐`);
  // 쓰러지면 도전이 끝난다
  await page.evaluate(() => { const w = window.game.scene.getScene('world'); window.rpg.run.save.deep.picks = []; window.rpg.run.version++; w.player.invulnUntil = 0; w.player.pstate = 'normal'; window.rpg.run.hp = 1; w.player.hurt(1e6, w.player.x + 5, w.player.y); });
  if (await page.evaluate(() => window.rpg.run.save.deep !== null || window.rpg.run.save.deepest !== 47)) bad('쓰러졌는데 도전이 남거나 기록이 바뀜');
  console.log(`  시련의 굴: 몬스터 ${kinds.size}종, 축복 ${Object.values(r).filter(Boolean).length}/${Object.keys(r).length}종 확인`);
  if (kinds.size < 9) bad(`몬스터가 ${kinds.size}종뿐`);
  await page.close();
}
/** 모든 지도의 모든 출구를 실제로 걸어서 밟아 본다 (순간이동으로는 막힌 길을 못 잡는다) */
async function exits(list) {
  const page = await open('출구');
  let n = 0;
  for (const m of list) {
    await go(page, m);
    const r = await page.evaluate(async () => {
      const w = window.game.scene.getScene('world');
      const p = w.player;
      const { controls } = window.rpg;
      p.hurt = () => false;
      for (const e of w.livingEnemies()) { e.tick = () => {}; e.body.enable = false; }
      const went = [];
      let hit = null;
      w.travel = (to) => { hit = to; };
      const { SOLID } = await import('/src/data/maps.ts');
      const rows = w.map.rows;
      for (const [ch, ex] of Object.entries(w.map.exits)) {
        // 출구 칸 옆의 빈 칸에서 출구 쪽으로 걷는다
        let from = null;
        rows.forEach((row, y) => [...row].forEach((c, x) => {
          if (c !== ch || from) return;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const o = rows[y + dy]?.[x + dx];
            if (o && !SOLID.has(o) && !w.map.exits[o]) { from = [x + dx, y + dy, -dx, -dy]; break; }
          }
        }));
        hit = null;
        if (from) {
          p.body.reset(from[0] * 16 + 8, from[1] * 16 + 8);
          for (let i = 0; i < 40 && !hit; i++) { controls.moveX = from[2]; controls.moveY = from[3]; await new Promise((res) => setTimeout(res, 50)); }
          controls.moveX = controls.moveY = 0;
        }
        went.push([ex.to, hit]);
      }
      return went;
    });
    for (const [to, hit] of r) { n++; if (hit !== to) problems.push(`[출구] ${m} → ${to} 로 걸어갈 수 없음`); }
  }
  console.log(`  출구 ${n}곳 걸어서 확인`);
  await page.close();
}
/** 배경음악: 첫 터치에 켜지고, 지도 · 보스에 맞춰 바뀌고, 끝에서 이어지고, 실제로 소리가 나는지 */
async function music() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  // 스피커로 나가는 소리의 크기를 옆에서 잰다
  await ctx.addInitScript(() => {
    const orig = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (to, ...a) {
      if (to instanceof AudioDestinationNode) {
        // 게임 엔진도 소리 장치를 따로 만들어 두므로 장치마다 하나씩 잰다
        window.__an ??= [];
        let an = window.__an.find((x) => x.context === this.context);
        if (!an) window.__an.push((an = this.context.createAnalyser()));
        orig.call(this, an);
      }
      return orig.call(this, to, ...a);
    };
  });
  const page = await open('음악', ctx);
  const state = () => page.evaluate(async () => {
    const { musicState } = await import('/src/audio/music.ts');
    const b = new Float32Array(2048); let peak = 0;
    for (let i = 0; i < 12; i++) { for (const an of window.__an ?? []) { an.getFloatTimeDomainData(b); for (const v of b) peak = Math.max(peak, Math.abs(v)); } await new Promise((r) => setTimeout(r, 40)); }
    const m = musicState(); return { want: m.want, track: m.track, playing: m.playing, time: m.time, active: m.active, peak };
  });
  const expectTrack = async (id, what) => {
    await page.waitForTimeout(3000);
    const s = await state();
    if (s.track !== id || !s.playing || s.time < 0.5 || s.peak < 0.002 || s.active !== 1) problems.push(`[음악] ${what}: ${JSON.stringify(s)}`);
    return s;
  };
  await page.evaluate(async () => (await import('/src/audio/sfx.ts')).setSfxLevel(0));
  if ((await state()).track) problems.push('[음악] 터치 전에 켜짐');
  await go(page, 'town');
  await page.touchscreen.tap(195, 300);
  await expectTrack('town', '요새');
  for (const [m, t] of [['field', 'field'], ['forest', 'forest'], ['mine', 'mine'], ['swamp', 'swamp'], ['volcano', 'volcano']]) { await go(page, m); await expectTrack(t, m); }
  await page.evaluate(async () => (await import('/src/audio/music.ts')).musicState().seek(3.2));
  await page.waitForTimeout(1500);
  const loop = await expectTrack('volcano', '되풀이');
  if (loop.time > 20) problems.push(`[음악] 되풀이하지 않음 ${JSON.stringify(loop)}`);
  await go(page, 'peak');
  await expectTrack('depths', '용의 둥지');
  await page.evaluate(() => { const w = window.game.scene.getScene('world'); w.player.hurt = () => false; w.boss.notice(); });
  await expectTrack('dragon', '드래곤과 싸움');
  await page.evaluate(() => { window.game.scene.getScene('world').boss.alive = false; });
  await expectTrack('depths', '드래곤을 쓰러뜨림');
  await page.evaluate(async () => (await import('/src/audio/music.ts')).setMusicLevel(0));
  await page.waitForTimeout(500);
  const off = await state();
  if (off.active || off.peak > 0.001) problems.push(`[음악] 꺼도 소리가 남 ${JSON.stringify(off)}`);
  await page.evaluate(async () => (await import('/src/audio/music.ts')).setMusicLevel(2));
  await expectTrack('depths', '다시 켬');
  await ctx.close();
  console.log('  배경음악 곡 바뀜 · 되풀이 · 끄기 확인');
}
/** 밤낮: 밤 몬스터 · 사냥꾼 · 동틀 때 · 쉬기 · 땅속은 그대로 */
async function night(map) {
  const page = await open(`밤 ${map}`);
  const MIN = 60000;
  await page.evaluate((c) => { window.rpg.run.save.clock = c; }, 18 * MIN);
  await go(page, map);
  const r = await page.evaluate(async ([region, MIN]) => {
    const w = window.game.scene.getScene('world');
    const s = window.rpg.run.save;
    const { VARIANTS, NIGHT_FOES } = await import('/src/data/variants.ts');
    const { NIGHT_SHARE } = await import('/src/systems/daytime.ts');
    const wait = (ms) => new Promise((res) => setTimeout(res, ms));
    const until = async (f, ms = 6000) => { for (let t = 0; t < ms; t += 100) { if (f()) return true; await wait(100); } return false; };
    w.player.hurt = () => false;
    const out = {};
    // 밤 몬스터가 설 자리 옆으로 간다
    const post = w.map.open.spawns.find((d) => !d.camp && !d.variant && !d.elite && ((d.x * 37 + d.y * 91) % 100) / 100 < NIGHT_SHARE);
    const spot = w.freeSpotNear(post.x * 16 + 8, post.y * 16 + 8, 20, 60) ?? { x: post.x * 16, y: post.y * 16 };
    out.start = { x: spot.x, y: spot.y };
    w.player.body.reset(spot.x, spot.y);
    const [foe, hunter] = NIGHT_FOES[region];
    // 화면 안에서는 새로 나오지 않으므로 멀리서 다가온다
    w.open.posts.forEach((p) => { if (p.enemy) { p.enemy.destroy(); p.enemy.alive = false; p.enemy = null; } p.readyAt = 0; });
    w.open.populate(true);
    out.foe = await until(() => { w.open.populate(true); return w.livingEnemies().some((e) => e.variant === foe); });
    w.open.hunterAt = 0;
    out.hunter = await until(() => w.open.hunter?.alive);
    if (out.hunter) {
      const h = w.open.hunter;
      out.elite = h.champion === '밤' && h.variant === hunter;
      const exp = s.stats.kills;
      // 특기: 알아챈 뒤 쓰고, 지친 틈이 생기고, 놓치면 땅 위의 것과 감춘 모습이 모두 돌아온다
      const trick = h.trick, p = w.player;
      const hold = () => { const q = h.untargetable ? null : w.openSpotNear(p.x, p.y, 35, 60); if (q && Math.hypot(h.x - p.x, h.y - p.y) > 120) h.setPosition(q.x, q.y); };
      const near = w.openSpotNear(p.x, p.y, 35, 60); if (near) h.setPosition(near.x, near.y);
      h.notice(); await wait(100);
      for (const late of [false, true]) {
        if (late) h.hp = h.maxHp * 0.4;
        const n = trick.used;
        trick.nextAt = w.time.now;
        out[late ? 'trick2' : 'trick'] = await until(() => { hold(); return trick.used > n && !trick.busy && h.exposed && !h.untargetable && h.alpha === 1; }, 12000);
        out[late ? 'rest2' : 'rest'] = await until(() => !h.exposed, 5000);
      }
      trick.nextAt = w.time.now; hold();
      await until(() => trick.busy, 3000); await wait(400);
      h.calm(); await wait(100);
      out.stops = !trick.busy && !trick.dark && !h.untargetable && h.alpha === 1 && !trick.marks.length;
      h.takeHit(1, false, 0, true); h.stun(1000);
      out.steady = h.knockUntil <= w.time.now && !h.stunned;
      h.takeDamage?.(1e9, w.player.x, w.player.y, 0);
      if (h.alive) { h.hp = 0; h.die(); }
      await wait(300);
      out.killed = s.stats.kills > exp && s.hunted[region] === 0;
      w.open.hunterAt = 0;
      await wait(700);
      out.once = !w.open.hunter?.alive;
    }
    const rt = w.daylight.rt;
    out.shade = !!rt?.visible && w.daylight.dark === 1;
    // 동이 트면 물러간다
    s.clock = 22.2 * MIN;
    out.dawn = await until(() => { for (const e of w.livingEnemies()) if (e.variant && VARIANTS[e.variant].night) { e.calm(); e.aggroRange = 0; } return !w.livingEnemies().some((e) => e.variant && VARIANTS[e.variant].night); });
    s.clock = 24.5 * MIN;
    await wait(300);
    out.day = !rt.visible;
    // 야영지 모닥불: 비우기 전에는 못 쉬고, 비우면 밤까지, 곧바로 다시는 못 쉰다
    const fire = w.npcs.find((n) => n.id === 'campfire');
    const calmAll = () => { for (const e of w.livingEnemies()) { e.tick = () => {}; e.aggro = false; } };
    w.player.body.reset(fire.sprite.x, fire.sprite.y + 14);
    await wait(1500);
    w.open.posts.forEach((p) => { p.readyAt = 0; });
    w.open.populate(true);
    calmAll();
    out.blocked = !!window.rpg.ui.hooks.restBlock();
    w.open.paused = true;
    for (const e of w.livingEnemies()) { e.destroy(); e.alive = false; }
    await wait(500);
    out.free = window.rpg.ui.hooks.restBlock() === null;
    window.rpg.ui.talk('campfire');
    document.querySelector('[data-act="c0"]').click();
    out.rested = await until(() => s.clock >= 39 * MIN && s.clock < 40 * MIN, 5000);
    await wait(800);
    window.rpg.ui.talk('campfire');
    out.again = document.body.innerText.includes('조금 전 휴식');
    window.rpg.ui.close();
    return out;
  }, [map, MIN]);
  for (const [k, v] of Object.entries(r)) if (v === false) problems.push(`[밤 ${map}] ${k} 안 됨`);
  await page.evaluate((c) => { window.rpg.run.save.clock = c; }, 18 * MIN);
  await go(page, 'mine');
  if (await page.evaluate(() => { const d = window.game.scene.getScene('world').daylight; return !!d.rt?.visible || d.dark > 0; })) problems.push('[밤] 광산이 어두워짐');
  await page.close();
  console.log(`  밤 ${map}: ${Object.entries(r).filter(([, v]) => v === true).length}가지 확인`);
}
/** 날씨: 곳마다 무늬 · 색 · 빗소리가 나오고, 땅속과 맑은 날에는 없어지는지 */
async function weather() {
  const page = await open('날씨');
  // 드래곤을 재운 뒤의 요새에는 늘 눈이 온다 (winter 에서 본다)
  await page.evaluate(() => { const s = window.rpg.run.save; s.flags.dragonDefeated = false; s.story.seen = ['c1', 'c2', 'c3', 'c4']; });
  const check = async (map, kind, low = false) => {
    const clock = await page.evaluate(async ([m, k]) => { const W = await import('/src/systems/weather.ts'); for (let n = 1; n < 999; n++) { const c = n * W.SPELL_MS + W.SPELL_MS * 0.4; if (W.weatherAt(c, m).kind === k) return c; } }, [map, kind]);
    await page.evaluate(async ([c, low]) => { window.rpg.run.save.clock = c; (await import('/src/input/controls.ts')).settings.lowFx = low; }, [clock, low]);
    await go(page, map);
    if (map === 'town' && kind === 'rain') await page.touchscreen.tap(195, 300);
    await page.waitForTimeout(1800);
    const r = await page.evaluate(async () => { const w = window.game.scene.getScene('world'); const { rainState } = await import('/src/audio/rain.ts'); const l = w.sky.layers; const a = l.map((x) => x.img.tilePositionY); await new Promise((f) => setTimeout(f, 200)); return { n: l.length, moves: l.every((x, i) => x.img.tilePositionY !== a[i]), alpha: l.every((x) => x.img.alpha > 0.2), tint: w.sky.tint, rain: rainState() }; });
    const wet = ['rain', 'storm', 'downpour'].includes(kind);
    const want = kind === 'clear' ? 0 : low ? 1 : 2;
    if (r.n !== want || !r.moves || !r.alpha || (kind === 'clear') !== (r.tint === 0xffffff) || (wet ? r.rain.volume < 0.2 : r.rain.volume > 0.15)) problems.push(`[날씨] ${map} ${kind}: ${JSON.stringify(r)}`);
  };
  for (const [m, k, low] of [['town', 'rain'], ['field', 'storm'], ['field', 'clear'], ['forest', 'fog'], ['forest', 'rain', true], ['swamp', 'downpour'], ['volcano', 'ash'], ['volcano', 'cinder']]) await check(m, k, low);
  // 번개와 천둥 (바로 치게 해서 오류가 없는지)
  await check('field', 'storm');
  await page.evaluate(() => { window.game.scene.getScene('world').sky.boltAt = 0; });
  await page.waitForTimeout(2300);
  await go(page, 'mine');
  await page.waitForTimeout(2500);
  const m = await page.evaluate(async () => ({ n: window.game.scene.getScene('world').sky.layers.length, rain: (await import('/src/audio/rain.ts')).rainState() }));
  if (m.n || m.rain.playing) problems.push(`[날씨] 광산에 비: ${JSON.stringify(m)}`);
  await page.close();
  console.log('  날씨 7가지 · 효과 줄이기 · 번개 · 땅속 확인');
}
/** 보스 등장: 다섯 보스 모두 멈춤 → 비추기 → 다시 움직임, 짧은 판, 건너뛰기, 절반 체력 */
async function cinema(list) {
  const page = await open('보스 등장');
  await page.touchscreen.tap(5, 5);
  for (const [map, kind] of list) {
    await page.evaluate(() => { const s = window.rpg.run.save; s.codex.kills = {}; s.met = []; });
    const view = () => page.evaluate(async () => { const w = window.game.scene.getScene('world'); const h = window.game.scene.getScene('hud'); const { cutscene } = await import('/src/input/controls.ts'); const c = w.cameras.main; const v = c.worldView; return { on: cutscene.on, paused: window.game.scene.isPaused('world'), hp: window.rpg.run.hp, bx: w.boss.x, by: w.boss.y, dx: Math.abs(v.centerX - w.boss.x), dy: Math.abs(v.centerY - w.boss.y), pdx: Math.abs(v.centerX - w.player.x), zoom: c.zoom, heat: h.heat.alpha, rest: w.boss.nextAttackAt - w.time.now }; });
    const wake = async () => { await page.evaluate(() => { const w = window.game.scene.getScene('world'); const b = w.boss; const spot = w.freeSpotNear(b.x, b.y, 60, 90); w.player.body.reset(spot.x, spot.y); w.player.hurt = () => false; }); await page.waitForTimeout(500); await page.evaluate(() => window.game.scene.getScene('world').boss.notice()); };
    const bad = (what, v) => problems.push(`[보스 등장] ${kind} ${what}: ${JSON.stringify(v)}`);
    // 들어서자마자 깨어나는 보스(늑대)도 있으므로 연출이 끝나기를 기다렸다가 처음부터 다시 본다
    const settle = () => page.waitForFunction(() => { const h = window.game.scene.getScene('hud'); const w = window.game.scene.getScene('world'); return !h.cinema.on && !(w.boss.aggro && h.bossIntroSeen !== w.entryCount) && window.game.scene.isActive('world'); }, null, { timeout: 5000 });
    const lit = async () => { const f = await page.evaluate(() => { const h = window.game.scene.getScene('hud'); return h.cinema.on && window.game.scene.getScene('world').cameras.main.fadeEffect.isRunning; }); if (f) bad('어두운 채로 시작', f); };
    await go(page, map);
    await lit();
    await settle();
    const zoom = (await view()).zoom;
    await page.evaluate(() => { const w = window.game.scene.getScene('world'); w.boss.aggroRange = 0; w.boss.calm(); window.game.scene.getScene('hud').bossIntroSeen = -1; window.rpg.run.save.met = []; });
    // 연출이 시작되고 ms 가 지날 때까지 (바쁜 컴퓨터에서는 늦게 시작한다)
    const began = (ms) => page.waitForFunction((t) => { const h = window.game.scene.getScene('hud'); return h.cinema.on && h.time.now - h.cinema.from > t; }, ms, { timeout: 5000, polling: 30 }).catch(() => {});
    await wake();
    await began(1100);
    const mid = await view();
    if (!mid.on || !mid.paused || mid.zoom <= zoom) bad('비추지 않음', mid);
    if (OUT) await shot(page, `boss-${kind}`);
    await settle().catch(() => {});
    const end = await view();
    if (end.on || end.paused || Math.abs(end.zoom - zoom) > 0.001) bad('안 끝남', end);
    // 연출이 끝나면 보스가 다시 공격한다
    await page.waitForFunction(() => { const w = window.game.scene.getScene('world'); const b = w.boss; w.player.body.reset(b.x + 30, b.y + 20); return b.s !== 'chase'; }, null, { timeout: 8000 }).catch(() => bad('연출 뒤 공격하지 않음', end));
    // 절반 체력
    await page.evaluate(() => { const b = window.game.scene.getScene('world').boss; b.hp = Math.floor(b.maxHp * 0.45); });
    await page.waitForFunction(() => window.game.scene.getScene('hud').heat.alpha >= 0.2, null, { timeout: 4000 }).catch(() => {});
    const hot = await view();
    const rate = await page.evaluate(async () => (await import('/src/audio/music.ts')).musicState().rate);
    if (hot.heat < 0.15 || rate <= 1) bad('달아오르지 않음', { ...hot, rate });
    if (OUT) await shot(page, `boss-${kind}-hot`);
    // 두 번째: 1초, 눌러서 건너뛰기
    await go(page, map);
    if ((await view()).heat > 0.05) bad('빛이 남음', await view());
    await lit();
    await settle();
    await page.evaluate(() => { const w = window.game.scene.getScene('world'); w.boss.aggroRange = 0; w.boss.calm(); window.game.scene.getScene('hud').bossIntroSeen = -1; });
    await wake();
    await began(400);
    if (!(await view()).on) bad('두 번째 연출이 없음', await view());
    await page.touchscreen.tap(200, 200);
    await page.waitForTimeout(120);
    const cut = await view();
    if (cut.on || cut.paused) bad('건너뛰기 안 됨', cut);
    if (cut.rest < 300) bad('끝나자마자 공격', cut);
  }
  // 연출 도중 지도를 떠나도 멈춘 채로 남지 않는다
  await page.evaluate(() => { window.rpg.run.save.met = []; window.rpg.run.save.codex.kills = {}; });
  await go(page, list[0][0]);
  await page.evaluate(() => window.game.scene.getScene('world').boss.notice());
  await page.waitForTimeout(600);
  await go(page, 'town');
  await page.waitForTimeout(300);
  if (!(await page.evaluate(() => window.game.scene.isActive('world')))) problems.push('[보스 등장] 연출 중 떠난 뒤 멈춤');
  await page.close();
  console.log(`  보스 등장 ${list.map(([, k]) => k).join(' · ')} 확인`);
}
/** 거인: 자고 · 깨고 · 싸우고 · 그만두고 · 쓰러지고 · 다음 날 다시 */
async function giant(region) {
  const page = await open(`거인 ${region}`);
  const bad = (m) => problems.push(`[거인 ${region}] ${m}`);
  await go(page, region);
  const r = await page.evaluate(async () => {
    const w = window.game.scene.getScene('world');
    const { run, ui } = window.rpg;
    const { DAY_MS, phaseAt } = await import('/src/systems/daytime.ts');
    const p = w.player;
    const s = run.save;
    p.hurt = () => false;
    const out = {};
    const L = w.open.giants;
    const { giantGear } = await import('/src/systems/giants.ts');
    const { moves } = L.def, [cx, cy] = [L.def.x * 16, L.def.y * 16];
    const kinds = [...new Set([...moves.near, ...moves.mid, ...moves.far, moves.big])];
    const wait = (ms) => new Promise((res) => w.time.delayedCall(ms, res));
    const until = async (f, ms = 9000) => { for (let t = 0; t < ms; t += 100) { if (f()) return true; await wait(100); } return !!f(); };
    const at = (phase, plus) => { let c = 0; while (phaseAt(c).phase !== phase) c += 1000; return c + plus; };
    s.level = L.def.level;
    s.clock = at('day', 60000);
    p.body.reset(cx, cy + 176);
    out.sleep = await until(() => L.giant?.sleeping && L.state === 'asleep');
    const g = L.giant;
    out.quiet = !g.aggro && w.boss !== g;
    s.clock = at('day', 125000);
    out.wake = await until(() => !g.sleeping && L.state === 'awake');
    g.notice();
    out.fight = await until(() => w.boss === g && run.zoneLv === L.def.level);
    // 모든 공격을 한 번씩: 예고가 뜨고 스스로 끝난다
    const seen = new Set();
    let turn = 0;
    g.phase = 2; g.crashAt = 0;
    // 아직 안 본 공격만 고르게 해서 운에 기대지 않는다
    const all = { ...moves };
    await until(() => { const left = kinds.filter((k) => !seen.has(k) && k !== all.big); if (left.length) moves.near = moves.mid = moves.far = left; p.body.reset(g.x + [30, 75, 115][((turn += 1) % 48) >> 4], g.y + 20); g.nextAttackAt = Math.min(g.nextAttackAt, w.time.now + 100); seen.add(g.s); return kinds.every((k) => seen.has(k)); }, 45000);
    Object.assign(moves, all);
    out.attacks = kinds.filter((k) => !seen.has(k)).join(',') || 'ok';
    // 위에서 멀찍이 세워 둔 채면 싸움터를 벗어난 것으로 쳐서 싸움이 끝나 버릴 수 있다
    p.body.reset(cx, cy + 40);
    g.takeHit(g.maxHp * 0.21 + 500, false, 0, true);
    out.kneel = await until(() => g.exposed && g.s === 'kneel');
    // 멀리 달아나면 그만두고 체력을 되찾는다
    p.body.reset(cx, cy + (L.def.leash + 5) * 16);
    out.quit = await until(() => w.boss !== g && g.hp === g.maxHp && run.zoneLv !== L.def.level);
    p.body.reset(cx, cy + 144);
    g.notice();
    await until(() => w.boss === g);
    s.codex.kills[L.def.kind] = 0;
    const h0 = s.hearts, inv = s.inventory.length;
    g.takeHit(1e9, false, 0, true);
    out.gone = await until(() => L.state === 'gone' && w.boss === null);
    out.hearts = s.hearts - h0;
    const gear = () => s.inventory.slice(inv).some((i) => giantGear(L.region).some((b) => b.id === i.base));
    out.gear = await until(() => { if (ui.isOpen()) ui.close(); const k = w.pickups?.find?.((x) => x.kind === 'item'); if (k) p.body.reset(k.img?.x ?? g.x, k.img?.y ?? g.y); else p.body.reset(g.x, g.y); return gear(); });
    await wait(600);
    out.once = !L.giant;
    out.title = s.codex.kills[L.def.kind] === 1;
    s.clock += DAY_MS;
    out.back = await until(() => L.giant?.alive && L.state === 'awake');
    // 싸우는 중에는 밤이 되어도 자러 가지 않고, 싸움이 끝나야 잔다
    p.body.reset(cx, cy + 144);
    L.giant.notice();
    await until(() => w.boss === L.giant);
    s.clock = at('night', 1000) + DAY_MS;
    await wait(700);
    out.stays = !L.giant.sleeping;
    p.body.reset(cx, cy + (L.def.leash + 5) * 16);
    out.night = await until(() => L.giant?.sleeping && L.state === 'asleep');
    return out;
  });
  for (const [k, v] of Object.entries(r)) if (!(v === true || (k === 'hearts' && v === 1) || (k === 'attacks' && v === 'ok'))) bad(`${k}: ${v}`);
  console.log(`  거인 ${region} ${JSON.stringify(r)}`);
  await page.close();
}
/** 거인 장비 효과 여덟 가지와 대장간의 거인 탭 */
async function giantGear() {
  const page = await open('거인 장비');
  await go(page, 'field');
  const r = await page.evaluate(async () => {
    const w = window.game.scene.getScene('world'), p = w.player;
    const { run, ui } = window.rpg;
    const { ITEM_BASES } = await import('/src/data/items.ts');
    const { makeItem } = await import('/src/systems/loot.ts');
    const { stats } = await import('/src/state/game.ts');
    const out = {};
    const wait = (ms) => new Promise((res) => w.time.delayedCall(ms, res));
    const wear = (id) => {
      const b = ITEM_BASES.find((x) => x.id === id);
      run.save.equip = { ...run.save.equip, helmet: undefined, gloves: undefined, boots: undefined, ring: undefined, accessory: undefined };
      let it; for (let i = 0; i < 400 && it?.base !== id; i++) it = makeItem(b.tier, Math.random, { base: id, rarity: 3 });
      run.save.equip[b.slot] = { ...it, base: id, rarity: 3, power: b.power };
      run.version++;
    };
    const near = (a, b) => Math.abs(a - b) < 0.02;
    run.save.level = 40;
    const foe = w.livingEnemies()[0];
    foe.maxHp = foe.hp = 1e9; foe.stats = { ...foe.stats, def: 0 };
    // 치명타 · 흔들림을 없애고 한 대의 피해를 잰다
    const hit = () => { const rnd = Math.random; const told = w.onEnemyDamaged; w.onEnemyDamaged = () => {}; /* 숫자 그림 이름이 난수라 겹친다 */ Math.random = () => 0.999; const d = w.combat.hitEnemy(foe, 1, { heavy: false, proc: false, fromX: p.x, fromY: p.y }); Math.random = rnd; w.onEnemyDamaged = told; return d; };
    p.hp = 1e9; wear('geode_ring'); p.hp = stats().maxHp; const full = hit(); p.hp = stats().maxHp * 0.5; out.flawless = near(full / hit(), 1.12);
    wear('mirefang_gloves'); const dry = hit(); foe.slow(0.8, 3000); const states = w.combat.statesOf(foe).length; out.venomtouch = states > 0 && near(hit() / dry, 1.12); foe.thaw();
    wear('moonpaw_boots'); const calm = p.giantBuff(); p.endDodge(w.time.now); out.moonstep = calm === 1 && near(p.giantBuff(), 1.1);
    wear('moonhide_hood'); p.howlUntil = 0; out.moonhowl = p.moonCrit() === 0; run.mana = 999; p.buffReadyAt = 0; for (let i = 0; i < 30 && !p.moonCrit(); i++) { run.mana = 999; window.rpg.controls.buffQueued = true; await wait(100); } out.moonhowl &&= p.moonCrit() > 0.1;
    wear('magma_fists'); p.lastHurtAt = w.time.now - 11000; const born = p.bornAt; p.bornAt = -1e9; out.unbroken = near(p.giantBuff(), 1.08); p.lastHurtAt = w.time.now; out.unbroken &&= p.giantBuff() === 1; p.bornAt = born;
    wear('mirescale_helm'); p.hp = stats().maxHp * 0.3; const h0 = p.hp; p.onKill(w.time.now); const small = p.hp - h0; const h1 = p.hp; p.onKill(w.time.now, true); out.regrowth = near(small / stats().maxHp, 0.02) && near((p.hp - h1) / stats().maxHp, 0.2);
    const smack = async () => { p.hp = stats().maxHp; p.invulnUntil = 0; p.knockUntil = 0; await wait(50); p.invulnUntil = 0; p.pstate = 'idle'; p.hurt(stats().def + 5, p.x + 10, p.y); return p.knockUntil > w.time.now; };
    wear('geode_ring'); const pushed = await smack(); await wait(900); wear('bedrock_boots'); out.steadfast = pushed && !(await smack());
    await wait(900); wear('coreflame_charm'); p.cinderAt = 0; foe.setPosition(p.x + 20, p.y); foe.body.reset(p.x + 20, p.y); p.hp = stats().maxHp * 0.505; p.invulnUntil = 0; const f0 = foe.hp; p.hurt(stats().def + stats().maxHp * 0.1, p.x + 10, p.y); out.cinderheart = p.cinderAt > w.time.now && foe.hp < f0;
    // 대장간: 잡아 본 거인의 장비만 만들 수 있다
    run.save.giants = { field: 1 }; run.save.hearts = 9;
    ui.talk('smith');
    await new Promise((res) => setTimeout(res, 300));
    document.querySelector('.ui-panel [data-act=c0]')?.click();
    await new Promise((res) => setTimeout(res, 200));
    document.querySelector('.ui-panel [data-act=tab][data-tab=giant]')?.click();
    await new Promise((res) => setTimeout(res, 200));
    out.smith = document.querySelectorAll('.ui-panel .card.lock').length === 8 && document.querySelector('.ui-panel').textContent.includes('이끼바위 갑옷');
    if (!out.smith) out.smith = document.querySelector('.ui-panel').textContent.slice(0, 300);
    return out;
  });
  await shot(page, 'giant-smith');
  for (const [k, v] of Object.entries(r)) if (v !== true) problems.push(`[거인 장비] ${k}: ${v}`);
  console.log(`  거인 장비 ${JSON.stringify(r)}`);
  await page.close();
}
const t0 = Date.now();
/** 요새의 편의 기능: 대장간 · 잡화점 · 여관 · 파수탑 · 회관 · 허수아비를 처음부터 쓸 수 있는가 */
async function services() {
  const page = await open('요새');
  const bad = (t) => problems.push(`[요새] ${t}`);
  const text = () => page.evaluate(() => document.querySelector('.ui-modal:not(.hidden) .ui-panel')?.textContent ?? '');
  const click = async (sel) => {
    const ok = await page.evaluate((q) => { const b = document.querySelector(`.ui-panel ${q}`); if (!b || b.disabled) return false; b.click(); return true; }, sel);
    if (!ok) bad(`누를 수 없음: ${sel}`);
    await page.waitForTimeout(120);
  };
  const talk = (n) => page.evaluate((n) => { window.rpg.ui.close(); window.rpg.ui.talk(n); }, n);
  const settled = async (n) => {
    await page.waitForFunction((n) => { const w = window.game.scene.getScene('world'); return w.entryCount > n && w.player?.active && window.game.scene.isActive('world') && !w.leaving; }, n, { timeout: 15000 });
    await page.waitForTimeout(500);
  };
  /** 넘치는 데가 없나 본 뒤 (갈래를 모두 넘겨 본다) 보던 갈래로 돌아와 찍는다 */
  const look = async (name, back) => { await insides(page, name); if (back) await click(back); await shot(page, name); };
  const entries = () => page.evaluate(() => window.game.scene.getScene('world').entryCount);
  await page.evaluate(() => {
    const s = window.rpg.run.save;
    s.gold = 44000; s.visited = ['field', 'forest', 'mine', 'swamp', 'volcano']; s.deepest = 0;
    s.materials = { jelly: 60, fang: 48, pelt: 32, bone: 56, venom: 60, ore: 20 };
    s.portal = { map: 'field', x: 400, y: 400 };
    s.codex.kills.giant = 2; s.giants.field = 0;
    s.inventory = [0, 1, 2, 3].map((r) => ({ uid: `t${r}`, base: 'iron_sword', rarity: r, tier: 3, affixes: [], plus: 0, ...(r === 3 ? { power: 'twobeat' } : {}) }));
  });
  await go(page, 'town');
  await shot(page, 'services-town');
  for (const [n, want] of [['merchant', '물약'], ['smith', '강화'], ['captain', '동행'], ['campfire', '쉬']]) {
    await talk(n);
    if (n !== 'campfire') await click('[data-act=c0]');
    if (!(await text()).includes(want)) bad(`${n}: 기능이 안 보임`);
  }
  // 대장간: 분해 · 교환
  await talk('smith'); await click('[data-act=c0]'); await click('[data-tab=mat]'); await click('[data-act=sub][data-id=break]');
  await look('services-break', '[data-act=sub][data-id=break]');
  await click('[data-act=break][data-uid=t2]'); await click('[data-act=break][data-uid=t2]');
  await click('[data-act=sub][data-id=swap]'); await look('services-swap', '[data-act=sub][data-id=swap]');
  await click('[data-act=from][data-id=fang]'); await click('[data-act=swap][data-id=pelt][data-n="1"]');
  const m = await page.evaluate(() => { const { materials: m, inventory } = window.rpg.run.save; return [inventory.length, m.fang, m.pelt, m.ore]; });
  if (m.join() !== '3,47,33,21') bad(`분해 · 교환 결과가 다름: ${m}`);
  // 잡화점: 팔고 되사기
  await talk('merchant'); await click('[data-act=c0]'); await click('[data-tab=sell]');
  const g0 = await page.evaluate(() => window.rpg.run.save.gold);
  await click('[data-act=sell][data-uid=t3]'); await click('[data-act=sell][data-uid=t3]');
  await click('[data-tab=back]'); await look('services-back', '[data-tab=back]');
  await click('[data-act=back][data-uid=t3]');
  const b = await page.evaluate(() => [window.rpg.run.save.gold, window.rpg.run.save.inventory.some((i) => i.uid === 't3' && i.power === 'twobeat')]);
  if (b[0] !== g0 || !b[1]) bad(`되사기 결과가 다름: ${b}`);
  // 여관: 쉬면 낮밤이 바뀌고 값을 낸다. 바로 뒤 모닥불은 기다리게 한다
  await talk('inn'); await look('services-inn');
  const c0 = await page.evaluate(() => [window.rpg.run.save.clock, window.rpg.run.save.gold]);
  await click('[data-act=rest]'); await page.waitForTimeout(1800);
  const r1 = await page.evaluate(() => [window.rpg.run.save.clock, window.rpg.run.save.gold]);
  if (!(r1[0] > c0[0] + 60000) || !(r1[1] < c0[1])) bad(`여관에서 쉬기가 안 됨: ${c0} → ${r1}`);
  await talk('campfire');
  if (!(await text()).includes('조금 전 휴식')) bad('여관에서 쉰 뒤 모닥불이 기다리게 하지 않음');
  await page.evaluate(() => { window.rpg.run.save.restAt = 0; });
  await talk('campfire'); await click('[data-act=c0]'); await page.waitForTimeout(1800);
  const c2 = await page.evaluate(() => [window.rpg.run.save.clock, window.rpg.run.save.gold]);
  if (!(c2[0] > r1[0] + 60000) || c2[1] !== r1[1]) bad(`모닥불에서 쉬기가 안 됨: ${r1} → ${c2}`);
  // 대장간 제작: 물약은 없고 장비만. 광산에 가 봤으면 박쥐 날개로 바꿀 수 있다
  await talk('smith'); await click('[data-act=c0]'); await click('[data-tab=craft]'); await look('services-craft', '[data-tab=craft]');
  if ((await page.$$('[data-act=craft]')).length !== 9) bad('제작 목록이 9개가 아님');
  // 파수탑 · 회관
  await talk('tower'); await look('services-tower');
  if (!(await text()).includes('사냥꾼')) bad('파수탑에 사냥꾼이 없음');
  await talk('hall'); await look('services-hall');
  await click('[data-act=replay][data-id=ending]');
  for (let i = 0; i < 3; i++) await click('[data-act=c0]');
  if (!(await text()).includes('기사단 회관')) bad('이야기를 다 본 뒤 회관으로 안 돌아옴');
  // 훈련장: 허수아비를 때리면 피해가 쌓이고, 쓰러지거나 쫓아오지 않는다
  await page.evaluate(() => { window.rpg.ui.close(); const w = window.game.scene.getScene('world'); const d = w.livingEnemies()[0]; window.__d = d; w.player.body.reset(d.x - 20, d.y); });
  const d = await page.evaluate(async () => {
    const w = window.game.scene.getScene('world');
    const kills = window.rpg.run.save.stats.kills;
    const at = [window.__d.x, window.__d.y];
    const end = w.time.now + 11500;
    while (w.time.now < end) { window.rpg.controls.attackHeld = true; await new Promise((r) => setTimeout(r, 60)); }
    window.rpg.controls.attackHeld = false;
    return { last: window.__d.meter.last, alive: window.__d.alive, moved: Math.hypot(window.__d.x - at[0], window.__d.y - at[1]), kills: window.rpg.run.save.stats.kills - kills, block: window.rpg.ui.hooks.restBlock() };
  });
  await shot(page, 'services-dummy');
  if (!(d.last?.perSec > 0) || !d.alive || d.moved > 1 || d.kills || d.block) bad(`허수아비: ${JSON.stringify(d)}`);
  else console.log(`  허수아비: 10초 ${d.last.total} · 초당 ${d.last.perSec}`);
  await page.close();
}
/** 이야기: 단서 여섯 · 요새 장면 다섯 · 건너뛰기 · 촌장에게 한 대답 · 회관에서 다시 보기 */
async function story() {
  const page = await open('이야기');
  const bad = (t) => problems.push(`[이야기] ${t}`);
  const text = () => page.evaluate(() => document.querySelector('.ui-modal:not(.hidden) .ui-panel')?.textContent ?? '');
  const save = (f, a) => page.evaluate(f, a);
  const click = async (sel) => {
    if (!(await page.evaluate((q) => { const b = document.querySelector(`.ui-panel ${q}`); b?.click(); return !!b; }, sel))) bad(`단추가 없음: ${sel}`);
    await page.waitForTimeout(80);
  };
  const wait = (f) => page.waitForFunction(f, null, { timeout: 8000 }).then(() => true, () => false);
  const isScene = () => wait(() => !!document.querySelector('.ui-modal:not(.hidden) .ui-panel.scene'));
  const FLAGS = ['chiefDefeated', 'wolfDefeated', 'golemDefeated', 'hydraDefeated', 'dragonDefeated'];
  await save(() => { const s = window.rpg.run.save; s.story = { seen: [], clues: [], forgave: '' }; for (const k of ['chiefDefeated', 'wolfDefeated', 'golemDefeated', 'hydraDefeated', 'dragonDefeated', 'stagDefeated', 'namelessDefeated', 'viceDefeated']) s.flags[k] = false; s.visited = ['field', 'forest', 'mine', 'swamp', 'volcano']; });
  // 단서: 실제로 그 자리에 서서 버튼으로 읽는다
  const clues = await page.evaluate(async () => (await import('/src/data/chapters.ts')).CLUES.map(({ id, map, x, y }) => ({ id, map, x, y })));
  let at = '';
  for (const c of clues) {
    if (at !== c.map) await go(page, (at = c.map));
    await page.evaluate((c) => { const w = window.game.scene.getScene('world'); w.open.paused = true; for (const e of w.livingEnemies()) { e.destroy(); e.alive = false; } w.player.body.reset((c.x + 0.5) * 16, (c.y + 1) * 16); }, c);
    await page.waitForTimeout(700);
    const near = await page.evaluate(() => window.rpg.controls.interact);
    if (near !== 'clue') { bad(`${c.id}: 다가가도 살펴보기가 안 뜸 (${near})`); continue; }
    await shot(page, `story-clue-${c.id}`);
    if (c.id === 'shrine') {
      // 싸우는 동안에는 공격 버튼 그대로
      const r = await page.evaluate(async () => { const w = window.game.scene.getScene('world'); const e = window.__spawn.makeEnemy(w, 'slime', w.player.x + 90, w.player.y); e.notice(); await new Promise((r) => setTimeout(r, 250)); const i = window.rpg.controls.interact; e.destroy(); e.alive = false; return i; });
      if (r === 'clue') bad('싸우는 중에 공격 버튼이 살펴보기로 바뀜');
      await page.waitForTimeout(300);
    }
    await page.evaluate(() => { window.rpg.controls.interactQueued = true; });
    if (!(await isScene())) { bad(`${c.id}: 읽을 글이 안 나옴`); continue; }
    if (c.id === 'altar') await shot(page, 'story-read');
    for (let i = 0; i < 2; i++) await click('[data-act=next]');
    if (!(await save((id) => window.rpg.run.save.story.clues.includes(id), c.id))) bad(`${c.id}: 기록되지 않음`);
  }
  // 장면: 우두머리를 하나씩 잡고 요새로. 2장은 건너뛴다
  for (let i = 0; i < 5; i++) {
    await save((k) => { window.rpg.run.save.flags[k] = true; }, FLAGS[i]);
    await go(page, 'town');
    if (!(await isScene())) { bad(`${i + 1}장이 안 나옴`); continue; }
    if (!(await text()).startsWith(`${i + 1}장`)) bad(`${i + 1}장 차례에 다른 글: ${(await text()).slice(0, 20)}`);
    await insides(page, `story-${i + 1}장`);
    if (i === 1) await click('[data-act=skip]');
    else for (let k = 0; k < (i === 4 ? 4 : 5); k++) { if (k < 5) await shot(page, `story-${i + 1}-${k + 1}`); await click('[data-act=next]'); }
    if (i === 4) {
      await click('[data-act=c1]');
      if (!(await text()).includes('용서하겠나')) bad('연달아 누르면 대답까지 눌림');
      await page.waitForTimeout(650);
      await shot(page, 'story-ask');
      await click('[data-act=c1]');
      if (!(await text()).includes('그래야지')) bad('대답에 맞는 말이 안 나옴');
      await click('[data-act=next]');
    }
    if (await page.evaluate(() => window.rpg.ui.isOpen())) bad(`${i + 1}장이 안 끝남: ${await text()}`);
  }
  const st = await save(() => window.rpg.run.save.story);
  if (st.seen.join() !== 'c1,c2,c3,c4,c5' || st.forgave !== 'no' || st.clues.length !== 6) bad(`기록이 다름: ${JSON.stringify(st)}`);
  // 5장 다음은 긴 겨울의 첫눈
  await go(page, 'town');
  if (!(await isScene()) || !(await text()).includes('첫눈')) bad('5장 뒤에 첫눈이 안 나옴');
  for (let i = 0; i < 4; i++) await click('[data-act=next]');
  await go(page, 'town'); await page.waitForTimeout(1500);
  if (await page.evaluate(() => window.rpg.ui.isOpen())) bad('본 장면이 되풀이됨');
  // 마음을 바꾸면 촌장의 말도 바뀐다
  await page.evaluate(() => window.rpg.ui.talk('elder'));
  if (!(await text()).includes('풀리지 않은')) bad('촌장의 말이 대답과 다름');
  await page.evaluate(() => [...document.querySelectorAll('.ui-panel button')].find((b) => b.textContent.includes('용서')).click());
  await click('[data-act=next]');
  if ((await save(() => window.rpg.run.save.story.forgave)) !== 'yes') bad('용서로 바꾸지 못함');
  // 회관
  await page.evaluate(() => window.rpg.ui.talk('hall'));
  await insides(page, 'story-hall'); await shot(page, 'story-hall');
  await click('[data-act=chapter][data-id=c5]');
  for (let i = 0; i < 7; i++) await click('[data-act=next]');
  await click('[data-act=clue][data-id=helm]'); await click('[data-act=skip]');
  if (!(await text()).includes('옛 기사단의 단서')) bad('다시 본 뒤 회관으로 안 돌아옴');
  await page.close();
}
/** 구해 오는 사람들: 둘러싼 몬스터 → 구조, 발자국 → 데려다주기, 부탁(찾기 · 지키기 · 고르기), 요새의 모습 */
async function people() {
  const page = await open('사람');
  const bad = (t) => problems.push(`[사람] ${t}`);
  const text = () => page.evaluate(() => document.querySelector('.ui-modal:not(.hidden) .ui-panel')?.textContent ?? '');
  const st = () => page.evaluate(() => JSON.parse(JSON.stringify(window.rpg.run.save.people)));
  const click = async (sel) => {
    if (!(await page.evaluate((q) => { const b = document.querySelector(`.ui-panel ${q}`); b?.click(); return !!b; }, sel))) bad(`단추가 없음: ${sel}`);
    await page.waitForTimeout(80);
  };
  const wait = (f, a, ms = 9000) => page.waitForFunction(f, a, { timeout: ms }).then(() => true, () => false);
  const scene = () => wait(() => !!document.querySelector('.ui-modal:not(.hidden) .ui-panel.scene'));
  /** 말풍선을 끝까지 넘기고, 고를 것이 있으면 고른다 */
  const read = async (pick) => {
    for (let i = 0; i < 6 && (await page.evaluate(() => !!document.querySelector('.ui-modal:not(.hidden) .ui-panel [data-act=next]'))); i++) await click('[data-act=next]');
    if (pick) { await page.waitForTimeout(650); await click(`[data-act=${pick}]`); }
  };
  /** 칸에 서기. 둘레의 다른 몬스터는 치운다 (구할 사람을 둘러싼 무리는 두고) */
  const stand = (x, y) => page.evaluate(([x, y]) => { const w = window.game.scene.getScene('world'); w.player.body.reset((x + 0.5) * 16, (y + 0.5) * 16); w.player.hurt = () => false; }, [x, y]);
  const clear = () => page.evaluate(() => { const w = window.game.scene.getScene('world'); for (const e of [...w.enemies.getChildren()]) if (e.alive) { e.alive = false; e.destroy(); } });
  /** 무리를 계속 치우며 말을 걸 수 있을 때까지 */
  const beat = async (npc) => {
    for (let i = 0; i < 40; i++) {
      if ((await page.evaluate(() => window.rpg.controls.interact)) === npc) return true;
      await clear();
      await page.waitForTimeout(250);
    }
    return false;
  };
  const talk = () => page.evaluate(() => { window.rpg.controls.interactQueued = true; });

  await page.evaluate(() => { window.rpg.run.save.visited = ['field']; window.rpg.run.save.clock = 0; });
  await go(page, 'town');
  if ((await page.evaluate(() => window.game.scene.getScene('world').npcs.filter((n) => ['farmer', 'hunter', 'dog'].includes(n.id)).length)) !== 0) bad('구하지 않았는데 요새에 있음');
  // 농부: 둘러싼 몬스터
  await go(page, 'field');
  await clear();
  await stand(23, 101);
  if (!(await wait(() => window.game.scene.getScene('world').livingEnemies().filter((e) => e.aggro).length >= 4))) bad('농부를 둘러싼 무리가 없음');
  await page.waitForTimeout(300);
  await shot(page, 'people-ring');
  if ((await page.evaluate(() => window.rpg.controls.interact)) === 'farmer') bad('물리치기 전에 말을 걸 수 있음');
  await stand(23, 99);
  if (!(await beat('farmer'))) bad('물리쳐도 농부에게 말을 걸 수 없음');
  await talk();
  if (!(await scene())) bad('농부의 말이 안 나옴');
  await insides(page, 'people-hello'); await shot(page, 'people-hello');
  await read();
  await page.waitForTimeout(600);
  await shot(page, 'people-saved');
  if ((await st()).farmer.at !== 1) bad('농부를 구하지 못함');
  // 사냥꾼: 발자국을 따라가서 데려온다
  const { trail, x, y, bring } = await page.evaluate(async () => (await import('/src/data/people.ts')).PERSON_BY_ID.hunter);
  for (const [i, [tx, ty]] of trail.entries()) {
    await stand(tx, ty); await page.waitForTimeout(350); await clear();
    if (i < 2) await shot(page, `people-trail-${i}`);
    const at = await page.evaluate(async () => (await import('/src/ui/regionMap.ts')).trace.at);
    if (!at || (at.x === tx && at.y === ty)) bad(`발자국 ${i}: 다음 자리가 안 나옴`);
  }
  await stand(x + 1, y);
  if (!(await beat('hunter'))) bad('사냥꾼에게 말을 걸 수 없음');
  await talk(); await scene();
  await read('c0');
  await page.waitForTimeout(300);
  // 싸움이 나면 멈춰 서고, 끝나면 다시 따라온다
  const step = await page.evaluate(async () => {
    const w = window.game.scene.getScene('world');
    const f = () => ({ x: w.folk.follow.folk.x, y: w.folk.follow.folk.y });
    const e = window.__spawn.makeEnemy(w, 'slime', w.player.x + 60, w.player.y); e.notice(); e.tick = () => {};
    await new Promise((r) => setTimeout(r, 300));
    const a = f(); w.player.body.reset(w.player.x, w.player.y - 60);
    await new Promise((r) => setTimeout(r, 700));
    const b = f(); e.alive = false; e.destroy();
    await new Promise((r) => setTimeout(r, 900));
    const c = f();
    return [Math.hypot(a.x - b.x, a.y - b.y), Math.hypot(c.x - b.x, c.y - b.y)];
  });
  if (step[0] > 1) bad(`싸우는 중에 움직임 ${step[0]}`);
  if (step[1] < 10) bad(`싸움이 끝나도 안 따라옴 ${step[1]}`);
  await shot(page, 'people-follow');
  await clear();
  await stand(bring.x, bring.y + 2);
  if (!(await scene())) bad('다 와도 말이 안 나옴');
  await read();
  await page.waitForTimeout(400);
  await shot(page, 'people-arrived');
  if ((await st()).hunter.at !== 1) bad('사냥꾼을 구하지 못함');
  // 함께 요새로 돌아가도 구한 것
  await page.evaluate(() => { window.rpg.run.save.people.hunter.at = 0; });
  await go(page, 'field');
  await stand(x + 1, y); await beat('hunter'); await talk(); await scene(); await read('c0');
  const n = await page.evaluate(() => { const w = window.game.scene.getScene('world'); window.rpg.ui.onTravel('town', 'a'); return w.entryCount; });
  await wait((n) => window.game.scene.getScene('world').entryCount > n, n);
  if (!(await scene())) bad('함께 요새로 돌아왔는데 말이 없음');
  await read();
  await page.waitForTimeout(500);
  if ((await st()).hunter.at !== 1) bad('함께 돌아왔는데 구한 것이 아님');
  // 부탁을 맡는다
  const chat = async (id, pick) => { await page.evaluate((id) => { window.rpg.ui.close(); window.rpg.ui.talk(id); }, id); if (pick) await read(pick); };
  await stand(8, 18); await page.waitForTimeout(500); await shot(page, 'people-home');
  await chat('farmer', 'c0'); await chat('hunter', 'c0');
  if ((await st()).farmer.at !== 2 || (await st()).hunter.at !== 2) bad(`부탁을 못 맡음 ${JSON.stringify(await st())}`);
  await page.evaluate(() => { window.rpg.ui.openMenu('journal'); });
  await click('[data-tab=journal]');
  if (!(await text()).includes('마로의 부탁')) bad('수첩에 부탁이 없음');
  await insides(page, 'people-notes'); await click('[data-tab=journal]'); await shot(page, 'people-notes');
  await page.evaluate(() => window.rpg.ui.close());
  // 찾기: 씨앗 · 지키기: 사냥개
  const er = await page.evaluate(async () => (await import('/src/data/people.ts')).PEOPLE.filter((p) => p.map === 'field').map((p) => [p.id, p.errand.x, p.errand.y]));
  await go(page, 'field');
  for (const [id, ex, ey] of er) {
    await clear(); await stand(ex, ey + 1); await page.waitForTimeout(700);
    await shot(page, `people-errand-${id}`);
    if (id === 'hunter' && (await page.evaluate(() => window.rpg.controls.interact)) === 'errand') bad('지키기 전에 데려갈 수 있음');
    if (!(await beat('errand'))) { bad(`${id}: 부탁한 것에 다가갈 수 없음`); continue; }
    await talk(); await scene(); await read();
    if ((await st())[id].at !== 3) bad(`${id}: 찾은 것으로 안 됨`);
  }
  await go(page, 'town');
  await chat('farmer'); await read(); await page.waitForTimeout(650); await insides(page, 'people-pick'); await shot(page, 'people-pick'); await click('[data-act=c0]'); await read();
  await chat('hunter', 'c0'); await read();
  const end = await st();
  if (end.farmer.at !== 4 || end.farmer.pick !== 'flower' || end.hunter.pick !== 'bam') bad(`부탁이 안 끝남 ${JSON.stringify(end)}`);
  await stand(8, 18); await page.waitForTimeout(700); await shot(page, 'people-garden');
  await stand(19, 16); await page.waitForTimeout(700); await shot(page, 'people-dog');
  await page.evaluate(() => window.rpg.ui.talk('dog'));
  // 채소로 바꾸고, 밤에는 불가로 걸어간다
  await chat('farmer'); await click('[data-act=c1]'); await read('c1'); await read();
  if ((await st()).farmer.pick !== 'crop') bad('밭을 바꾸지 못함');
  await stand(8, 18); await page.waitForTimeout(500); await shot(page, 'people-crop');
  await page.evaluate(() => { window.rpg.run.save.clock = 17 * 60000; });
  await stand(16, 18);
  const far = () => { const w = window.game.scene.getScene('world'); const f = w.npcs.find((q) => q.id === 'farmer').sprite; return Math.hypot(f.x - 16.5 * 16, f.y - 20.5 * 16) < 50; };
  if (!(await wait(far, null, 15000))) bad('밤에 모닥불가로 안 감');
  await shot(page, 'people-night');
  await page.close();
}
/** 나머지 여덟 사람: 지역마다 구하기 → 부탁 → 고르기 → 요새의 모습 */
async function people2(part) {
  const page = await open(`사람 ${part}`);
  const bad = (t) => problems.push(`[사람 ${part}] ${t}`);
  const defs = await page.evaluate(async () => JSON.parse(JSON.stringify((await import('/src/data/people.ts')).PEOPLE)));
  const list = defs.filter((p) => [['forest', 'mine'], ['swamp', 'volcano'], ['lake']][part - 1].includes(p.map));
  const at = (id) => page.evaluate((id) => window.rpg.run.save.people[id].at, id);
  const near = () => page.evaluate(() => window.rpg.controls.interact);
  const stand = (x, y) => page.evaluate(([x, y]) => { const w = window.game.scene.getScene('world'); w.player.hurt = () => false; w.player.body.reset((x + 0.5) * 16, (y + 0.5) * 16); }, [x, y]);
  const clear = () => page.evaluate(() => { const w = window.game.scene.getScene('world'); for (const e of [...w.enemies.getChildren()]) if (e.alive) { e.destroy(); e.alive = false; } });
  const beat = async (npc) => { for (let i = 0; i < 40; i++) { if ((await near()) === npc) return true; await clear(); await page.waitForTimeout(200); } bad(`${npc}: 말을 걸 수 없음 (${await near()})`); return false; };
  const scene = (who) => page.waitForFunction(() => !!document.querySelector('.ui-modal:not(.hidden) .ui-panel.scene'), null, { timeout: 8000 }).catch(() => bad(`${who}: 말이 안 나옴`));
  const press = (q) => page.evaluate((q) => { const b = document.querySelector(`.ui-modal:not(.hidden) .ui-panel ${q}`); b?.click(); return !!b; }, q);
  const read = async (pick, name) => {
    for (let i = 0; i < 6; i++) { if (name && i === 0) await shot(page, name); if (!(await press('[data-act=next]'))) break; await page.waitForTimeout(60); }
    if (pick) { await page.waitForTimeout(650); if (name) await insides(page, name); if (!(await press(`[data-act=${pick}]`))) bad(`고를 단추가 없음 ${pick}`); await page.waitForTimeout(80); }
  };
  const talk = async (who) => { await page.evaluate(() => { window.rpg.controls.interactQueued = true; }); await scene(who); };
  const walkTo = async (map, x, y, npc, name) => {
    if ((await page.evaluate(() => window.game.scene.getScene('world').map?.id)) !== map) await go(page, map);
    await clear(); await stand(x, y + 1); await page.waitForTimeout(500); await shot(page, name);
    return beat(npc);
  };
  await page.evaluate(() => { window.rpg.run.save.clock = 0; window.rpg.run.save.visited = ['field', 'forest', 'mine', 'swamp', 'volcano']; window.rpg.run.save.winter.lake = ['shore', 'angler', 'isle', 'post']; });
  for (const p of list) {
    if (!(await walkTo(p.map, p.x, p.y, p.id, `folk-${p.id}-1`))) continue;
    await talk(p.id); await read(p.bring && 'c0', `folk-${p.id}-2`);
    if (p.bring) { await page.waitForTimeout(200); await clear(); await stand(p.bring.x, p.bring.y + 2); await scene(p.id); await read(); }
    if ((await at(p.id)) !== 1) bad(`${p.id}: 구하지 못함`);
    await page.evaluate((id) => window.rpg.ui.talk(id), p.id); await read('c0');
    if ((await at(p.id)) !== 2) bad(`${p.id}: 부탁을 못 맡음`);
  }
  for (const p of list) {
    // 맡은 뒤 그 지도에 다시 들어가야 부탁한 것이 놓인다
    if (!page.placed?.includes(p.errand.map)) { await go(page, p.errand.map); page.placed = [...(page.placed ?? []), p.errand.map]; }
    if (!(await walkTo(p.errand.map, p.errand.x, p.errand.y, 'errand', `folk-${p.id}-3`))) continue;
    await talk(p.id); await read();
    if ((await at(p.id)) !== 3) bad(`${p.id}: 찾지 못함`);
  }
  await go(page, 'town');
  for (const p of list) { await page.evaluate((id) => window.rpg.ui.talk(id), p.id); await read('c0', `folk-${p.id}-4`); await read(); if ((await at(p.id)) !== 4) bad(`${p.id}: 부탁이 안 끝남`); }
  await page.waitForTimeout(4500);
  for (const p of list) { await stand(p.day[0] - 0.5, p.day[1] - 0.3); await page.waitForTimeout(500); if ((await near()) !== p.id) bad(`${p.id}: 요새에서 말을 걸 수 없음 (${await near()})`); await shot(page, `folk-${p.id}-5`); }
  // 다른 것으로 바꾸기
  for (const p of list) { await page.evaluate((id) => window.rpg.ui.talk(id), p.id); await press('[data-act=c1]'); await read('c1'); await read(); if ((await page.evaluate((id) => window.rpg.run.save.people[id].pick, p.id)) !== p.errand.picks[1].id) bad(`${p.id}: 바꾸지 못함`); }
  // 열 사람이 모두 사는 요새: 원래 있던 사람 · 건물에도 말을 걸 수 있다
  await page.evaluate(async () => { const { PEOPLE } = await import('/src/data/people.ts'); for (const p of PEOPLE) window.rpg.run.save.people[p.id] = { at: 4, pick: p.errand.picks[0].id }; });
  for (const [time, clock] of [['day', 0], ['night', 17 * 60000]]) {
    await page.evaluate((c) => { window.rpg.run.save.clock = c; }, clock);
    await go(page, 'town');
    const lost = await page.evaluate(async () => {
      const w = window.game.scene.getScene('world'); const out = [];
      for (const n of [...w.npcs]) { if (n.id === 'dog') continue; w.player.body.reset(n.sprite.x, n.sprite.y + 9); await new Promise((r) => setTimeout(r, 120)); if (window.rpg.controls.interact !== n.id) { w.player.body.reset(n.sprite.x + 4, n.sprite.y + 2); await new Promise((r) => setTimeout(r, 120)); } if (window.rpg.controls.interact !== n.id) out.push(`${n.id}→${window.rpg.controls.interact}`); }
      return out;
    });
    if (lost.length) bad(`${time}: 가려져 말을 걸 수 없음 ${lost}`);
    await shot(page, `folk-town-${time}-${part}`);
  }
  await page.evaluate(() => { window.rpg.ui.openMenu('journal'); }); await press('[data-tab=journal]'); await shot(page, `folk-journal-${part}`);
  await page.close();
}
/** 엔딩 뒤: 강화 환급 · 귀한 물건 · 식사 · 날씨 */
async function final() {
  const page = await open('엔딩 뒤');
  const bad = (t) => problems.push(`[엔딩 뒤] ${t}`);
  const text = () => page.evaluate(() => document.querySelector('.ui-modal:not(.hidden) .ui-panel')?.textContent ?? '');
  const click = async (sel) => {
    if (!(await page.evaluate((q) => { const b = document.querySelector(`.ui-panel ${q}`); if (!b || b.disabled) return false; b.click(); return true; }, sel))) bad(`누를 수 없음: ${sel}`);
    await page.waitForTimeout(120);
  };
  const talk = (n) => page.evaluate((n) => { window.rpg.ui.close(); window.rpg.ui.talk(n); }, n);
  const save = (f, a) => page.evaluate(f, a);
  const entries = () => save(() => window.game.scene.getScene('world').entryCount);
  await save(() => {
    const s = window.rpg.run.save;
    s.gold = 24000; s.materials = { scale: 10 }; s.visited = ['field', 'forest', 'mine', 'swamp', 'volcano']; s.clock = 5 * 60000;
    s.inventory = [];
  });
  await go(page, 'town');
  await shot(page, 'final-gate');
  for (const [name, x, y] of [['smith', 14, 13], ['yard', 18, 19]]) { await save(([x, y]) => window.game.scene.getScene('world').player.body.reset(x * 16, y * 16), [x, y]); await page.waitForTimeout(700); await shot(page, `final-${name}`); }
  // 대장간: 실패하면 절반
  await save(() => { window.rpg.run.save.equip.weapon.plus = 8; window.rpg.run.version++; });
  await save(() => { const s = window.rpg.run.save; window.__inv = s.inventory; s.inventory = [{ ...s.equip.weapon, uid: 'mv', gems: [], plus: 9 }]; });
  await talk('smith'); await click('[data-act=c0]'); await shot(page, 'final-enhance-move'); await insides(page, 'final-enhance-move');
  await talk('smith'); await click('[data-act=c0]');
  await click('[data-act=move][data-slot=weapon]'); await click('[data-act=move][data-slot=weapon]');
  if ((await save(() => { const s = window.rpg.run.save; const r = `${s.equip.weapon.plus},${s.inventory[0].plus}`; s.equip.weapon.plus = 8; s.inventory = window.__inv; window.rpg.run.version++; return r; })) !== '9,0') bad('강화 옮기기가 안 됨');
  await talk('smith'); await click('[data-act=c0]'); await shot(page, 'final-enhance');
  const g0 = await save(() => window.rpg.run.save.gold);
  const cost = await save(async () => { const { enhanceCost } = await import('/src/systems/items.ts'); return enhanceCost(window.rpg.run.save.equip.weapon); });
  await save(() => { window.__r = Math.random; Math.random = () => 0.99; }); await click('[data-act=enh][data-slot=weapon]'); await save(() => { Math.random = window.__r; });
  const g1 = await save(() => window.rpg.run.save.gold);
  if (g0 - g1 !== cost - Math.floor(cost / 2)) bad(`환급이 다름: ${g0} → ${g1} (값 ${cost})`);
  // 잡화점: 네 종류를 하나씩
  const days = await save(async () => { const { fineOf } = await import('/src/systems/services.ts'); const out = {}; for (let d = 0; d < 60; d++) out[fineOf(d).kind] ??= d; return Object.entries(out).sort((a, b) => a[1] - b[1]); });
  if (days.length !== 4) bad('귀한 물건 종류가 모자람');
  for (const [kind, day] of days) {
    await save((d) => { window.rpg.run.save.clock = d * 24 * 60000 + 60000; }, day);
    await talk('merchant'); await click('[data-act=c0]'); await click('[data-tab=fine]'); await insides(page, `final-fine-${kind}`); await click('[data-tab=fine]'); await shot(page, `final-fine-${kind}`);
    await click('[data-act=fine]');
    if (!(await text()).includes('샀음')) bad(`${kind}: 하루에 하나가 아님`);
  }
  const got = await save(() => { const s = window.rpg.run.save; return [s.inventory.length, s.materials.ore, Object.keys(s.gems).filter((k) => k.endsWith('4')).length]; });
  if (got[0] !== 1 || got[1] !== 10 || got[2] < 1) bad(`산 것이 안 들어옴: ${got}`);
  // 파수탑 · 회관
  await talk('tower'); await insides(page, 'final-tower'); await save(() => { const e = document.querySelector('.ui-panel .ui-scroll'); e.scrollTop = 1e5; });
  await shot(page, 'final-tower');
  await talk('hall'); await insides(page, 'final-hall'); await save(() => { const e = document.querySelector('.ui-panel .ui-scroll'); e.scrollTop = 1e5; }); await shot(page, 'final-hall');
  await click('[data-act=chapter][data-id=c5]'); await click('[data-act=skip]');
  if (!(await text()).includes('기사단 회관')) bad('다시 본 뒤 회관으로 안 돌아옴');
  await page.close();
}

/** 우두머리와 연습: 이겨도 져도 저장이 그대로인가 */
async function practice(ids) {
  const page = await open(`연습 ${ids}`);
  const bad = (t) => problems.push(`[연습] ${t}`);
  const text = () => page.evaluate(() => document.querySelector('.ui-modal:not(.hidden) .ui-panel')?.textContent ?? '');
  const click = (sel) => page.evaluate((q) => { const b = document.querySelector(`.ui-panel ${q}`); b?.click(); return !!b; }, sel);
  const settled = async (n) => { await page.waitForFunction((n) => { const w = window.game.scene.getScene('world'); return w.entryCount > n && w.player?.active && window.game.scene.isActive('world') && !w.leaving; }, n, { timeout: 15000 }); await page.waitForTimeout(400); };
  const entries = () => page.evaluate(() => window.game.scene.getScene('world').entryCount);
  await page.evaluate(() => {
    const s = window.rpg.run.save;
    s.flags.namelessDefeated = true; s.story.seen.push('w4');
    s.visited = ['field', 'forest', 'mine', 'swamp', 'volcano', 'den', 'quarry', 'lair', 'peak', 'dungeon', 'antler', 'watch', 'throne']; s.potions = 5; s.ultCd = 7000; s.portal = { map: 'field', x: 400, y: 400, rev: 1 };
    for (const k of Object.keys(s.awaken)) s.awaken[k] = { unlocked: 4, pick: 2 };
  });
  await go(page, 'town');
  // 흐르는 시간과 등장 연출 기록은 빼고 견준다
  const snap = () => page.evaluate(() => { const { clock, savedAt, stats, met, settings, ultCd, ...s } = JSON.parse(JSON.stringify(window.rpg.run.save)); return JSON.stringify({ ...s, stats: { ...stats, playMs: 0 } }); });
  const before = await snap();
  const stored = () => page.evaluate(async () => { window.rpg.persist?.(); const { SAVE_KEY } = await import('/src/state/save.ts'); return JSON.parse(localStorage.getItem(SAVE_KEY)); });
  for (const id of ids) {
    let n = await entries();
    await page.evaluate(() => { window.rpg.ui.close(); window.rpg.ui.talk('captain'); });
    await page.evaluate(() => [...document.querySelectorAll('.ui-panel button')].find((b) => b.textContent.includes('연습'))?.click());
    if (id === ids[0]) { await insides(page, 'practice-menu'); await shot(page, 'practice-menu'); }
    await click(`[data-act=step][data-id=${id}][data-d="1"]`);
    await click(`[data-act=go][data-id=${id}]`);
    await settled(n);
    const st = await page.evaluate(() => { const w = window.game.scene.getScene('world'); return { boss: w.boss?.kind, lv: w.boss?.awaken, n: w.livingEnemies().length, d: Math.hypot(w.boss.x - w.player.x, w.boss.y - w.player.y), ult: window.rpg.run.save.ultCd }; });
    if (st.boss !== id || st.lv !== 3 || st.n !== 1 || st.ult) bad(`${id}: 시작이 다름 ${JSON.stringify(st)}`);
    await page.waitForTimeout(1500);
    await shot(page, `practice-${id}`);
    await page.evaluate(() => { const w = window.game.scene.getScene('world'); w.player.body.reset(w.boss.x, w.boss.y + 60); });
    await page.waitForFunction(() => window.game.scene.getScene('world').boss.aggro, null, { timeout: 12000 }).catch(() => bad(`${id}: 덤비지 않음`));
    // 물약을 쓰고, 졸개를 부르고, 도중에 저장해도 원래 물약이 남는다
    await page.evaluate(() => { const w = window.game.scene.getScene('world'); window.rpg.run.save.potions = 2; w.summonMinions(w.player.x, w.player.y); });
    await page.waitForTimeout(900);
    if ((await stored()).potions !== 5) bad(`${id}: 연습 중 저장에 쓴 물약이 남음`);
    await page.evaluate(() => { const w = window.game.scene.getScene('world'); for (const e of w.livingEnemies()) if (e !== w.boss) e.takeHit(1e9, false, 0, false); });
    // 이기기 → 다시 → 쓰러지기 → 요새로
    await page.evaluate(() => { const w = window.game.scene.getScene('world'); w.player.invulnUntil = Infinity; const hit = () => { if (!w.boss.alive) return; w.boss.takeHit(1e9, false, 0, true); setTimeout(hit, 150); }; hit(); });
    // 이름 없는 겨울은 긴 밤 두 번을 지나야 쓰러진다
    await page.waitForFunction(() => window.rpg.ui.isOpen(), null, { timeout: id === 'nameless' ? 90000 : 15000 }).catch(() => {});
    if (!(await text()).includes('연습 종료: 승리')) { bad(`${id}: 이긴 창이 안 뜸 ${(await text()).slice(0, 40)}`); }
    if (id === ids[0]) await shot(page, 'practice-win');
    n = await entries();
    await click('[data-act=c0]'); await settled(n);
    const again = await page.evaluate(() => { const w = window.game.scene.getScene('world'); return [w.boss?.kind, window.rpg.run.save.potions, w.player.dead]; });
    if (again.join() !== `${id},5,false`) bad(`${id}: 다시 연습이 다름 ${again}`);
    await page.evaluate(() => { const w = window.game.scene.getScene('world'); w.player.invulnUntil = 0; const hit = () => { if (w.player.dead || w.leaving) return; w.player.invulnUntil = 0; w.player.hurt(1e6, w.player.x + 5, w.player.y); setTimeout(hit, 100); }; hit(); });
    await page.waitForFunction(() => window.rpg.ui.isOpen(), null, { timeout: 15000 }).catch(() => {});
    if (!(await text()).includes('연습 종료: 패배')) bad(`${id}: 진 창이 안 뜸`);
    n = await entries();
    await click('[data-act=c1]'); await settled(n);
    const map = await page.evaluate(() => { const w = window.game.scene.getScene('world'); return [w.map.id, !!w.returnGate, w.player.dead, w.practice]; });
    if (map.join() !== 'town,true,false,') bad(`${id}: 돌아온 요새가 다름 ${map}`);
    const after = await snap();
    if (after !== before) { const [a, b] = [JSON.parse(before), JSON.parse(after)]; bad(`${id}: 저장이 바뀜 ${Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map((k) => `${k} ${JSON.stringify(a[k])?.slice(0, 60)} → ${JSON.stringify(b[k])?.slice(0, 60)}`)}`); }
    // 귀환 버튼 · 나가는 길로도 그만둘 수 있다
    if (id !== ids[0]) continue;
    n = await entries();
    await page.evaluate((id) => window.rpg.ui.hooks.practice(id, 0), id); await settled(n); n = await entries();
    await page.evaluate(() => { const w = window.game.scene.getScene('world'); const go = () => { if (w.leaving) return; w.player.invulnUntil = Infinity; if (!w.recall) window.rpg.controls.recallQueued = true; setTimeout(go, 300); }; go(); });
    await settled(n);
    if ((await page.evaluate(() => window.game.scene.getScene('world').map.id)) !== 'town' || (await snap()) !== before) bad(`${id}: 귀환으로 그만두기가 다름`);
  }
  await page.close();
}

/** 뒷이야기: 균열을 닫으면 목소리가 들리고, 요새에서 촌장과 이야기한다 */
async function echo() {
  const page = await open('균열');
  const bad = (t) => problems.push(`[균열] ${t}`);
  const text = () => page.evaluate(() => document.querySelector('.ui-modal:not(.hidden) .ui-panel')?.textContent ?? '');
  const click = async (sel) => { if (!(await page.evaluate((q) => { const b = document.querySelector(`.ui-panel ${q}`); b?.click(); return !!b; }, sel))) bad(`단추가 없음: ${sel}`); await page.waitForTimeout(100); };
  await page.evaluate(() => { const s = window.rpg.run.save; s.deepest = 40; });
  for (const [i, depth] of [30, 35, 40].entries()) {
    await page.evaluate((d) => { const s = window.rpg.run.save; s.deep = null; window.rpg.ui.hooks.restartWorld({ map: 'deep', arrive: 'a', depth: d }); window.rpg.ui.close(); }, depth);
    await page.waitForFunction((d) => { const w = window.game.scene.getScene('world'); return w.map?.depth === d && w.player?.active && window.game.scene.isActive('world'); }, depth, { timeout: 15000 }).catch(() => {});
    // 축복 고르기가 뜨면 모두 고른다
    await page.waitForFunction(() => window.rpg.ui.isOpen(), null, { timeout: 5000 }).catch(() => {});
    for (let k = 0; k < 20 && (await page.evaluate(() => window.rpg.ui.isOpen())); k++) { await page.evaluate(() => document.querySelector('.ui-panel [data-act]:not([disabled])')?.click()); await page.waitForTimeout(150); }
    await page.evaluate(() => { const w = window.game.scene.getScene('world'); w.player.invulnUntil = Infinity; const hit = () => { if (!w.boss?.alive) return; w.boss.takeHit(1e9, false, 0, true); setTimeout(hit, 150); }; hit(); });
    await page.waitForFunction(() => !window.game.scene.getScene('world').boss.alive, null, { timeout: 15000 }).catch(() => bad(`${depth}층 보스가 안 쓰러짐`));
    await page.waitForTimeout(900);
    const at = await page.evaluate(() => { const w = window.game.scene.getScene('world'); const c = w.npcs.find((n) => n.id === 'clue'); if (c) w.player.body.reset(c.sprite.x, c.sprite.y + 6); return !!c; });
    if (at !== i < 2) { bad(`${depth}층: 목소리 자리 ${at}`); continue; }
    if (!at) continue;
    await page.waitForTimeout(400);
    if (depth === 30) await shot(page, 'echo-place');
    await page.evaluate(() => { window.rpg.controls.interactQueued = true; });
    await page.waitForFunction(() => !!document.querySelector('.ui-modal:not(.hidden) .ui-panel.scene'), null, { timeout: 5000 }).catch(() => bad(`${depth}층: 글이 안 나옴`));
    await shot(page, `echo-read-${depth}`);
    await click('[data-act=next]'); await click('[data-act=next]');
    await page.waitForTimeout(300);
    const st = await page.evaluate(() => [window.rpg.run.save.story.clues.join(), window.game.scene.getScene('world').npcs.some((n) => n.id === 'clue')]);
    if (st[0] !== ['echo1', 'echo1,echo2'][i] || st[1]) bad(`${depth}층: 기록이 다름 ${st}`);
    if (i) continue;
    await go(page, 'town');
    await page.waitForFunction(() => !!document.querySelector('.ui-modal:not(.hidden) .ui-panel.scene'), null, { timeout: 8000 }).catch(() => bad('뒷이야기 장면이 안 나옴'));
    if (!(await text()).includes('금 안의 사람')) bad('다른 장면');
    for (let k = 0; k < 4; k++) { await insides(page, `echo-scene-${k}`); await shot(page, `echo-scene-${k}`); await click('[data-act=next]'); }
    if (!(await page.evaluate(() => window.rpg.run.save.story.seen.includes('c6')))) bad('장면이 기록되지 않음');
    await page.evaluate(() => { window.rpg.run.save.flags.namelessDefeated = false; window.rpg.ui.talk('elder'); });
    if (!(await text()).includes('버티고 계시네')) bad('촌장의 말이 그대로');
  }
  await page.close();
}
/** 긴 겨울: 첫눈 장면 → 요새의 눈 → 화톳불 지피기 · 지키기 → 녹은 땅과 돌 → 마지막 장면. 예전 그림은 src/art/cute 없이 돌려 본다 */
async function winter() {
  const label = '긴 겨울';
  const page = await open(label);
  await page.evaluate(() => { const s = window.rpg.run.save; s.story.seen = s.story.seen.filter((c) => c !== 'w1'); });
  await go(page, 'town');
  await page.waitForFunction(() => document.body.textContent.includes('긴 겨울 · 첫눈'), null, { timeout: 8000 });
  await shot(page, `winter-snow`);
  for (let i = 0; i < 6; i++) { await page.evaluate(() => document.querySelector('[data-act=next]')?.click()); await page.waitForTimeout(120); }
  if (!(await page.evaluate(() => window.rpg.run.save.story.seen.includes('w1')))) problems.push(`[${label}] 첫눈 장면이 끝나지 않음`);
  await go(page, 'pass');
  for (const [i, id] of ['foot', 'wind', 'ridge', 'cliff', 'brink'].entries()) {
    await page.evaluate((i) => {
      const w = window.game.scene.getScene('world');
      w.open.paused = true;
      for (const e of w.livingEnemies()) { e.alive = false; e.destroy(); }
      const f = w.winter.beacons[i];
      w.player.body.reset(f.x, f.y + 26); w.player.hurt = () => false;
      window.rpg.ui.talk('beacon');
    }, i);
    await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('지핀다'))?.click());
    // 벼랑: 장작을 실제로 날라 본다. 끝: 돌풍이 부는 순간을 찍는다
    if (id === 'cliff') {
      await page.evaluate(() => { const w = window.game.scene.getScene('world'); const o = w.winter.vigil.piles[0]; w.player.body.reset(o.x, o.y); });
      await page.waitForFunction(() => window.game.scene.getScene('world').winter.vigil.load, null, { timeout: 4000 });
      await shot(page, 'winter-logs');
      const cap = await page.evaluate(() => { const w = window.game.scene.getScene('world'); const v = w.winter.vigil; w.player.body.reset(v.b.x, v.b.y + 26); return v.cap; });
      await page.waitForFunction((cap) => window.game.scene.getScene('world').winter.vigil.cap > cap, cap, { timeout: 4000 });
      await page.evaluate(() => { window.game.scene.getScene('world').winter.vigil.cap = 1; });
    }
    if (id === 'brink') {
      await page.evaluate(() => { window.game.scene.getScene('world').winter.vigil.ms = 4900; });
      await page.waitForFunction(() => window.game.scene.getScene('world').winter.vigil.wind === 'blow', null, { timeout: 4000 });
      await shot(page, 'winter-gust');
    }
    await page.waitForFunction(() => window.game.scene.getScene('world').livingEnemies().filter((e) => e.horde).length >= 3, null, { timeout: 8000 });
    await shot(page, `winter-vigil-${id}`);
    await page.evaluate(() => { const w = window.game.scene.getScene('world'); w.winter.vigil.wave = 9; w.winter.vigil.heat = 0.999; for (const e of w.livingEnemies()) { e.alive = false; e.destroy(); } });
    await page.waitForFunction((id) => window.rpg.run.save.winter.fires.includes(id), id, { timeout: 5000 });
    await page.waitForTimeout(1200);
    await shot(page, `winter-lit-${id}`);
  }
  const r = await page.evaluate(() => { const w = window.game.scene.getScene('world'); return { stones: w.npcs.filter((n) => n.id === 'waypoint').length, ice: w.map.rows.join('').includes('IIIII'), storm: w.winter.storm }; });
  if (r.stones !== 5 || r.ice) problems.push(`[${label}] 다 살린 뒤의 고개가 다름: ${JSON.stringify(r)}`);
  await page.waitForFunction(() => document.body.textContent.includes('큰 뿔의 그림자') || document.body.textContent.includes('눈보라가 물러갑니다'), null, { timeout: 12000 });
  for (let i = 0; i < 4; i++) { await page.evaluate(() => document.querySelector('[data-act=next]')?.click()); await page.waitForTimeout(120); }
  await stag(page, label);
  await page.close();
}
/** 큰사슴: 돌진이 기둥에 막히면 멍해지고, 쓰러뜨리면 기록 · 장비 · 새 장면. 대장간의 승급까지 */
async function stag(page, label) {
  const bad = (t) => problems.push(`[${label}] 큰사슴: ${t}`);
  await page.evaluate(() => { const s = window.rpg.run.save; s.level = 62; s.flags.stagDefeated = false; s.story.seen = s.story.seen.filter((c) => c !== 'w2'); });
  await go(page, 'antler');
  await page.waitForFunction(() => window.game.scene.getScene('world').boss?.kind === 'stag', null, { timeout: 8000 });
  await page.waitForTimeout(900);
  await shot(page, 'stag-room');
  await page.evaluate(() => { const w = window.game.scene.getScene('world'); const b = w.boss; w.player.hurt = () => false; const p = b.pillars[0]; const a = Math.atan2(p.y - b.y, p.x - b.x); w.player.body.reset(p.x + Math.cos(a) * 24, p.y + Math.sin(a) * 24); b.notice(); b.chargesLeft = 1; b.halt(); b.nextAttackAt = Infinity; b.charge(w.time.now, w.player); });
  await page.waitForTimeout(500);
  await shot(page, 'stag-charge');
  await page.waitForFunction(() => window.game.scene.getScene('world').boss.exposed, null, { timeout: 4000 }).catch(() => bad('기둥에 부딪혀도 멍해지지 않음'));
  await shot(page, 'stag-stunned');
  await page.evaluate(() => { const b = window.game.scene.getScene('world').boss; b.hp = b.maxHp * 0.49; });
  await page.waitForFunction(() => window.game.scene.getScene('world').boss.raging, null, { timeout: 9000 }).catch(() => bad('2단계가 안 됨'));
  await page.waitForTimeout(1500);
  await shot(page, 'stag-rage');
  await page.evaluate(() => { const w = window.game.scene.getScene('world'); w.boss.hp = 1; });
  await page.waitForFunction(() => { const w = window.game.scene.getScene('world'); if (w.boss?.alive) { w.boss.hp = 1; w.playerBlast(w.boss.x, w.boss.y, 60, { mult: 9, heavy: true, knock: 0, proc: false }); } return window.rpg.run.save.flags.stagDefeated; }, null, { timeout: 8000, polling: 200 }).catch(() => bad('쓰러뜨려도 기록이 없음'));
  await page.waitForFunction(() => document.body.textContent.includes('낡은 매듭'), null, { timeout: 8000 }).catch(() => bad('처치 장면이 없음'));
  await shot(page, 'stag-down');
  await page.evaluate(() => window.rpg.ui.close());
  await go(page, 'town');
  await page.waitForFunction(() => document.body.textContent.includes('겨울의 문지기'), null, { timeout: 8000 }).catch(() => bad('요새 장면이 없음'));
  for (let i = 0; i < 7; i++) { await page.evaluate(() => document.querySelector('[data-act=next]')?.click()); await page.waitForTimeout(120); }
  await page.evaluate(() => {
    const { run, ui } = window.rpg; const s = run.save;
    s.equip.weapon = { uid: 'r1', base: 'obsidian_sword', rarity: 2, tier: 8, affixes: [{ stat: 'atk', value: 5 }], plus: 6 };
    s.equip.ring = { uid: 'r2', base: 'drakefire_ring', rarity: 2, tier: 8, affixes: [], plus: 3 };
    s.materials.rime = 12; s.materials.ore = 20; s.gold = 90000; run.version++;
    ui.talk('smith');
  });
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('대장간 열기'))?.click());
  await page.waitForTimeout(300);
  await shot(page, 'smith-rise');
  await page.evaluate(() => document.querySelector('[data-act=rise]')?.click());
  if (await page.evaluate(() => window.rpg.run.save.equip.weapon.up)) bad('한 번 눌러 승급됨');
  await page.evaluate(() => document.querySelector('[data-act=rise]')?.click());
  const it = await page.evaluate(() => { const s = window.rpg.run.save; return [s.equip.weapon.up, s.equip.weapon.plus, s.equip.weapon.affixes.length, s.materials.rime, s.gold]; });
  if (it.join() !== 'true,6,1,2,85000') bad(`승급 결과가 다름 ${it}`);
  await shot(page, 'smith-rose');
  // 버프 둘째 칸 (레벨 65): 메뉴에서 고르고, 버튼 한 번에 둘 다 켜진다
  await page.evaluate(() => { const { run, ui } = window.rpg; ui.close(); run.save.level = 70; run.save.buff = 'cry'; run.save.buff2 = ''; run.version++; ui.openMenu('skills'); document.querySelector('[data-act=slot][data-id=buff]')?.click(); document.querySelector('[data-act=look][data-id=guard]')?.click(); document.querySelector('[data-act=buff2][data-id=guard]')?.click(); });
  await page.waitForTimeout(400);
  await shot(page, 'buff-two');
  await page.evaluate(() => { window.rpg.ui.close(); window.rpg.controls.buffQueued = true; });
  await page.waitForFunction(() => { const p = window.game.scene.getScene('world').player; return p.buffOn('cry') && p.buffOn('guard'); }, null, { timeout: 4000 }).catch(() => bad('버프 둘이 함께 켜지지 않음'));
  // 처음 고개에 들어갈 때 겨울의 세기를 묻는다
  await page.evaluate(() => { window.rpg.run.save.winter = { fires: [], lake: [], hard: false, asked: false, names: [] }; });
  await go(page, 'pass');
  await page.waitForFunction(() => document.body.textContent.includes('북쪽의 겨울'), null, { timeout: 6000 }).catch(() => bad('겨울 고르기 창이 없음'));
  await shot(page, 'winter-ask');
  await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '혹한')?.click());
  await page.waitForTimeout(1500);
  const lv = await page.evaluate(() => { const w = window.game.scene.getScene('world'); return [w.map.id, 0, w.map.open.areaAt(w.player.x / 16, w.player.y / 16).level, window.rpg.ui.isOpen()]; });
  if (lv[2] < 60 || lv[3]) bad(`혹한으로 바뀌지 않음 ${lv}`);
}
/** 긴 겨울 2막: 호수의 화톳불(곰 · 갈라지는 얼음) · 살얼음 · 몬스터 */
async function lake() {
  const label = '호수';
  const bad = (t) => problems.push(`[${label}] ${t}`);
  const page = await open(label);
  await page.evaluate(() => { const s = window.rpg.run.save; s.level = 70; s.flags.stagDefeated = true; s.winter.fires = ['foot', 'wind', 'ridge', 'cliff', 'brink']; s.winter.lake = []; s.winter.asked = true; });
  await go(page, 'lake');
  const kinds = await page.evaluate(() => { const o = window.game.scene.getScene('world').map.open; return [...new Set(o.spawns.map((s) => s.variant ?? s.kind))]; });
  for (const k of ['fox', 'bear', 'frostwisp', 'drowned', 'oldbear']) if (!kinds.includes(k)) bad(`${k} 가 없음`);
  // 여우 · 곰 · 늙은 곰: 공격까지 실제로 돌려 본다
  await page.evaluate(async () => {
    const { makeEnemy } = window.__spawn; const w = window.game.scene.getScene('world'); const p = w.player;
    w.open.paused = true; for (const e of w.livingEnemies()) { e.alive = false; e.destroy(); }
    p.body.reset(64.5 * 16, 104 * 16); window.__hits = 0; p.hurt = () => { window.__hits++; return true; };
    window.__foes = [makeEnemy(w, 'fox', p.x + 50, p.y - 26), makeEnemy(w, 'fox', p.x - 54, p.y - 20), makeEnemy(w, 'bear', p.x + 40, p.y + 34), makeEnemy(w, 'bear', p.x - 60, p.y + 50, false, undefined, 'oldbear')];
    for (const e of window.__foes) e.notice();
  });
  await page.waitForTimeout(900);
  await shot(page, 'lake-foes');
  await page.waitForFunction(() => window.__hits >= 2, null, { timeout: 12000 }).catch(() => bad('여우와 곰이 때리지 못함'));
  await shot(page, 'lake-foes2');
  // 살얼음: 서 있으면 깨지고, 단단한 얼음에서는 아무 일도 없다
  const thin = await page.evaluate(async () => {
    const { lakeIce } = await import('/src/data/lakeMap.ts'); const w = window.game.scene.getScene('world'); const p = w.player;
    for (const e of w.livingEnemies()) { e.alive = false; e.destroy(); }
    let best = null; for (let y = 72; y < 95; y++) for (let x = 20; x < 100; x++) if ([-1, 0, 1].every((i) => [-1, 0, 1].every((j) => lakeIce(x + i, y + j) === 2)) && !w.solidAt(x * 16 + 8, y * 16 + 8)) best ??= [x, y];
    if (!best) return false; window.__hits = 0; p.body.reset(best[0] * 16 + 8, best[1] * 16 + 8); return best;
  });
  if (!thin) bad('살얼음이 없음');
  await page.waitForTimeout(1250);
  await shot(page, 'lake-thin');
  await page.waitForFunction(() => window.__hits === 1, null, { timeout: 4000 }).catch(() => bad('살얼음이 깨지지 않음'));
  await shot(page, 'lake-broke');
  for (const [i, id] of ['shore', 'angler', 'isle', 'post'].entries()) {
    await page.evaluate((i) => {
      const w = window.game.scene.getScene('world'); w.open.paused = true;
      for (const e of w.livingEnemies()) { e.alive = false; e.destroy(); }
      const f = w.winter.beacons[i]; window.__hits = 0;
      w.player.body.reset(f.x, f.y + 26); window.rpg.ui.talk('beacon');
    }, i);
    await shot(page, `lake-ask-${id}`);
    await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('지핀다'))?.click());
    if (id === 'shore' || id === 'post') {
      await page.evaluate(() => { window.game.scene.getScene('world').winter.vigil.heat = 0.36; });
      await page.waitForFunction(() => window.game.scene.getScene('world').winter.vigil?.brute, null, { timeout: 5000 }).catch(() => bad('큰 곰이 오지 않음'));
      await page.evaluate(() => { const w = window.game.scene.getScene('world'); const v = w.winter.vigil; for (const e of v.foes) if (e !== v.brute) { e.alive = false; e.destroy(); } });
      await page.waitForFunction(() => { const v = window.game.scene.getScene('world').winter.vigil; const b = v.brute; return b && Math.hypot(b.x - v.b.x, b.y - v.b.y) < 34; }, null, { timeout: 9000 }).catch(() => bad('곰이 불까지 오지 않음'));
      const h0 = await page.evaluate(() => window.game.scene.getScene('world').winter.vigil.heat);
      await page.waitForTimeout(700);
      await shot(page, `lake-brute-${id}`);
      if ((await page.evaluate(() => window.game.scene.getScene('world').winter.vigil.heat)) >= h0) bad('곰이 짓밟아도 불길이 줄지 않음');
    }
    if (id === 'angler' || id === 'post') {
      await page.evaluate(() => { const v = window.game.scene.getScene('world').winter.vigil; v.nextCrack = 0; });
      await page.waitForTimeout(500);
      await shot(page, `lake-crack-${id}`);
      await page.waitForFunction(() => window.__hits > 0, null, { timeout: 5000 }).catch(() => bad('갈라지는 얼음에 맞지 않음'));
    }
    await page.evaluate(() => { const w = window.game.scene.getScene('world'); w.winter.vigil.cap = 1; w.winter.vigil.wave = 9; w.winter.vigil.heat = 0.999; for (const e of w.livingEnemies()) { e.alive = false; e.destroy(); } });
    await page.waitForFunction((id) => window.rpg.run.save.winter.lake.includes(id), id, { timeout: 5000 });
    await page.waitForTimeout(1200);
    await shot(page, `lake-lit-${id}`);
  }
  if (await page.evaluate(() => window.game.scene.getScene('world').npcs.filter((n) => n.id === 'waypoint').length) !== 4) bad('길잡이 돌이 넷이 아님');
  await page.waitForFunction(() => document.body.textContent.includes('종소리가 한 번'), null, { timeout: 12000 }).catch(() => bad('마지막 장면이 없음'));
  await shot(page, 'lake-end');
  await page.close();
}
/** 얼어붙은 부단장: 때리면 되갚고, 기다리면 무너진다 · 2단계 · 졸개 · 처치 장면 · 요새의 장 · 창병 */
/** 긴 겨울 종막: 이름 돌 · 겨울의 왕좌 · 긴 밤 · 용의 불 · 결말 · 각성 */
async function nameless() {
  const page = await open('겨울의 왕좌');
  const st = (f, a) => page.evaluate(f, a);
  const bad = (m) => problems.push(`[nameless] ${m}`);
  await st(() => { const s = window.rpg.run.save; s.level = 80; s.met = ['stag', 'vice', 'nameless']; for (const k of ['chiefDefeated', 'wolfDefeated', 'golemDefeated', 'hydraDefeated', 'dragonDefeated', 'stagDefeated', 'viceDefeated']) s.flags[k] = true; s.flags.namelessDefeated = false; for (const k in s.awaken) if (!['stag', 'vice', 'nameless'].includes(k)) s.awaken[k] = { unlocked: 1, pick: 1 }; s.story.seen = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'w1', 'w2', 'w3']; s.story.forgave = 'yes'; s.winter = { fires: ['foot', 'wind', 'ridge', 'cliff', 'brink'], lake: [], hard: false, asked: true, names: [] }; window.rpg.run.hp = 99999; });
  // 이름 돌 넷
  for (const [map, x, y, letter] of [['pass', 17, 84, '하'], ['pass', 112, 38, '얀'], ['lake', 45, 32, '고'], ['lake', 111, 16, '요']]) {
    await go(page, map);
    await st(([x, y]) => window.game.scene.getScene('world').player.body.reset(x * 16 + 8, y * 16 + 24), [x, y]);
    await page.waitForTimeout(700);
    if (letter !== '얀') await shot(page, `nameless-stone-${letter}`);
    await st(([x, y]) => { const { ui } = window.rpg; ui.close(); ui.hereAt = { x: x + 0.5, y: y + 1 }; ui.talk('clue'); }, [x, y]);
    await page.waitForTimeout(150);
    if (!(await st(() => document.body.textContent)).includes(`「${letter}」`)) bad(`${letter} 돌의 글이 안 나옴`);
    for (let i = 0; i < 3; i++) { await st(() => document.querySelector('[data-act=next]')?.click()); await page.waitForTimeout(100); }
  }
  const got = await st(() => window.rpg.run.save.winter.names.join());
  if (got !== 'ring,spear,breath,gust') bad(`이름 조각 ${got}`);
  await st(() => { window.rpg.run.save.winter.names = []; });
  await go(page, 'throne');
  await page.waitForFunction(() => window.game.scene.getScene('world').boss?.kind === 'nameless', null, { timeout: 8000 });
  await page.waitForTimeout(900);
  await shot(page, 'nameless-room');
  await st(() => { const w = window.game.scene.getScene('world'); const b = w.boss, p = w.player; window.__hits = 0; p.hurt = (a) => { if (Math.abs(a - b.stats.atk * 0.55) < 0.01) window.__hits++; return true; }; b.maxHp = b.hp = 1e7; b.notice(); p.body.reset(b.x, b.y + 40); });
  for (const [name, s, ms, y] of [['claw', 'claw', 400, 34], ['ring', 'ringWind', 1500, 90], ['spear', 'spearWind', 1700, 80], ['breath', 'breathWind', 1200, 80], ['gust', 'gustWind', 1700, 80]]) {
    await st(([name, y]) => { const w = window.game.scene.getScene('world'); const b = w.boss, p = w.player; const t = w.time.now; p.body.reset(b.x, b.y + y); const r = Math.random; const pool = y < 60 ? ['claw', 'claw', 'ring', 'breath', 'gust'] : ['ring', 'spear', 'breath', 'gust', 'spear']; b.lastMove = ''; Math.random = () => (pool.indexOf(name) + 0.5) / pool.length; b.choose(t, y, p); Math.random = r; }, [name, y]);
    const now = await st(() => window.game.scene.getScene('world').boss.s);
    if (now !== s) bad(`${name}: ${now}`);
    await page.waitForTimeout(ms);
    await shot(page, `nameless-${name}`);
    await page.waitForFunction(() => ['chase', 'recover'].includes(window.game.scene.getScene('world').boss.s), null, { timeout: 8000 }).catch(() => bad(`${name} 가 끝나지 않음`));
  }
  // 밤을 건너뛰고 쓰러지지 않는다
  await st(() => { const b = window.game.scene.getScene('world').boss; b.exposed = false; b.takeHit(9.9e6, false, 0, false); });
  const kept = await st(() => { const b = window.game.scene.getScene('world').boss; return b.hp / b.maxHp; });
  if (kept < 0.6 || kept > 0.66) bad(`첫 밤 앞의 체력 ${kept}`);
  const night = async (n) => {
    await page.waitForFunction(() => window.game.scene.getScene('world').boss.haven, null, { timeout: 14000 }).catch(() => bad(`${n}째 밤이 안 옴`));
    await st(() => { const w = window.game.scene.getScene('world'); w.time.paused = false; const h = w.boss.haven; w.player.body.reset(h.x, h.y + 18); window.__hits = 0; });
    await page.waitForTimeout(2300);
    const warm = await st(() => window.__hits);
    if (warm) bad(`불 곁에서 ${warm}번 얼었다`);
    await shot(page, `nameless-night${n}`);
    await st(() => { const w = window.game.scene.getScene('world'); window.__stay = setInterval(() => { const h = w.boss?.haven; if (h) w.player.body.reset(h.x, h.y + 18); }, 60); });
  };
  await night(1);
  await page.waitForFunction(() => window.game.scene.getScene('world').boss.exposed, null, { timeout: 30000 }).catch(() => bad('밤이 끝나도 빈틈이 없음'));
  await st(() => clearInterval(window.__stay));
  await st(() => { const b = window.game.scene.getScene('world').boss; b.hp = b.maxHp * 0.32; });
  await night(2);
  await page.waitForFunction(() => window.game.scene.getScene('world').boss.s === 'call', null, { timeout: 30000 }).catch(() => bad('이름을 부르지 않음'));
  await page.waitForTimeout(700);
  await shot(page, 'nameless-call');
  await st(() => clearInterval(window.__stay));
  await page.waitForFunction(() => window.game.scene.getScene('world').boss.exposed, null, { timeout: 4000 }).catch(() => bad('용의 불이 안 옴'));
  await shot(page, 'nameless-dragon');
  await st(() => { window.game.scene.getScene('world').boss.brightAt = 0; });
  await page.waitForFunction(() => window.game.scene.getScene('world').boss.beacon, null, { timeout: 14000 }).catch(() => bad('밝게 타는 화로가 없음'));
  await page.waitForTimeout(600);
  await shot(page, 'nameless-ready');
  await st(() => { const w = window.game.scene.getScene('world'); const f = w.boss.beacon; w.player.body.reset(f.x, f.y + 18); });
  await page.waitForFunction(() => window.game.scene.getScene('world').boss.exposed, null, { timeout: 3000 }).catch(() => bad('화로에 서도 불이 안 옴'));
  await st(() => { window.rpg.run.save.winter.names = ['ring', 'spear', 'breath', 'gust']; });
  await page.waitForFunction(() => { const w = window.game.scene.getScene('world'); if (w.boss?.alive) { w.boss.hp = 1; w.playerBlast(w.boss.x, w.boss.y, 60, { mult: 9, heavy: true, knock: 0, proc: false }); } return window.rpg.run.save.flags.namelessDefeated; }, null, { timeout: 8000 }).catch(() => bad('쓰러지지 않음'));
  await page.waitForTimeout(900);
  await shot(page, 'nameless-down');
  for (let i = 0; i < 4; i++) {
    await page.waitForFunction((t) => document.body.textContent.includes(t), ['얼음 관이 물처럼', '하얀 고요', '대가', '단장의 손'][i], { timeout: 8000 }).catch(() => bad(`결말 ${i + 1}쪽이 없음`));
    await shot(page, `nameless-end${i + 1}`);
    await st(() => document.querySelector('.btns .primary')?.click());
    await page.waitForTimeout(150);
  }
  if (!(await st(() => document.body.textContent)).includes('긴 겨울, 끝')) bad('기록 화면이 없음');
  await shot(page, 'nameless-credits');
  await st(() => document.querySelector('[data-act=done]')?.click());
  await page.waitForFunction(() => window.game.scene.getScene('world').map?.id === 'town' && document.body.textContent.includes('돌아온 이름'), null, { timeout: 9000 }).catch(() => bad('재회 장면이 없음'));
  await page.waitForTimeout(500);
  await shot(page, 'nameless-w4');
  for (let i = 0; i < 6; i++) { await st(() => document.querySelector('[data-act=next]')?.click()); await page.waitForTimeout(120); if (i === 0 || i === 2) await shot(page, `nameless-w4-${i}`); }
  await st(() => window.rpg.ui.close());
  await shot(page, 'nameless-town');
  await st(() => window.rpg.ui.talk('elder'));
  await page.waitForTimeout(200);
  await st(() => [...document.querySelectorAll('button')].find((b) => b.textContent.includes('각성 단계'))?.click());
  await page.waitForTimeout(200);
  if (!(await st(() => document.body.textContent)).includes('이름 없는 겨울')) bad('각성 목록에 없음');
  await shot(page, 'nameless-awaken');
  await st(() => { window.rpg.ui.close(); window.rpg.ui.talk('hall'); });
  await page.waitForTimeout(200);
  await shot(page, 'nameless-hall');
  // 각성한 겨울, 이름 넷을 아는 채로
  await go(page, 'throne');
  await page.waitForFunction(() => window.game.scene.getScene('world').boss?.awaken === 1, null, { timeout: 8000 }).catch(() => bad('각성한 모습이 아님'));
  await page.waitForTimeout(700);
  await shot(page, 'nameless-awake');
  await page.close();
}

async function vice() {
  const label = '부단장';
  const bad = (t) => problems.push(`[${label}] ${t}`);
  const page = await open(label);
  const st = (f) => page.evaluate(f);
  await st(() => { const s = window.rpg.run.save; s.level = 76; s.flags.stagDefeated = true; s.flags.viceDefeated = false; s.mercs.owned = ['lancer']; s.mercs.party = ['lancer']; s.mercs.train.lancer = 6; s.story.seen = s.story.seen.filter((c) => c !== 'w3'); });
  // 북쪽에서 들어온 벌판에는 큰사슴이 없다
  await st(() => { window.rpg.ui.hooks.restartWorld({ map: 'antler', arrive: 'c' }); window.rpg.ui.close(); });
  await page.waitForFunction(() => { const w = window.game.scene.getScene('world'); return w.map?.id === 'antler' && w.player?.active && window.game.scene.isActive('world'); }, null, { timeout: 9000 });
  if (await st(() => !!window.game.scene.getScene('world').boss)) bad('북쪽에서 온 벌판에 큰사슴이 있음');
  await go(page, 'watch');
  await page.waitForFunction(() => window.game.scene.getScene('world').boss?.kind === 'vice', null, { timeout: 8000 });
  await page.waitForTimeout(900);
  await shot(page, 'vice-room');
  await st(() => { const w = window.game.scene.getScene('world'); const b = w.boss, p = w.player; window.__hits = 0; p.hurt = () => { window.__hits++; return true; }; b.maxHp = b.hp = 1e7; b.notice(); p.body.reset(b.x, b.y + 34); });
  const seen = {};
  // 하는 짓을 하나씩 시켜 본다
  for (const [name, s, ms] of [['combo', 'combo', 300], ['wave', 'waveWind', 1500], ['thrust', 'thrustWind', 500]]) {
    await page.evaluate(([name]) => { const w = window.game.scene.getScene('world'); const b = w.boss, p = w.player; const t = w.time.now; p.body.reset(b.x, b.y + (name === 'combo' ? 30 : 90)); const r = Math.random; const c = b.choose; b.rollAt = 1e12; b.guardAt = 1e12; b.s = 'chase'; b.last = name === 'wave' ? 'thrust' : 'wave'; if (name === 'combo') Math.random = () => 0; c.call(b, t, name === 'combo' ? 30 : 90, p); Math.random = r; }, [name]);
    const now = await st(() => window.game.scene.getScene('world').boss.s);
    if (now !== s) bad(`${name}: ${now}`);
    seen[name] = now;
    await page.waitForTimeout(ms);
    await shot(page, `vice-${name}`);
    await page.waitForFunction(() => ['chase', 'recover'].includes(window.game.scene.getScene('world').boss.s), null, { timeout: 6000 }).catch(() => bad(`${name} 가 끝나지 않음`));
  }
  const guard = () => st(() => { const w = window.game.scene.getScene('world'); const b = w.boss; w.companions.forEach((c) => c.destroy()); w.companions = []; b.nextAttackAt = 1e12; b.s = 'guardIn'; b.stateUntil = w.time.now + 300; w.player.lastAttackAt = -1e9; });
  await guard();
  await page.waitForFunction(() => window.game.scene.getScene('world').boss.guarding, null, { timeout: 4000 });
  await shot(page, 'vice-guard');
  await st(() => { const w = window.game.scene.getScene('world'); w.player.lastAttackAt = w.time.now; w.boss.takeHit(10, false, 0, false); });
  await page.waitForFunction(() => window.game.scene.getScene('world').boss.s === 'counter', null, { timeout: 2000 }).catch(() => bad('때려도 되갚지 않음'));
  await page.waitForFunction(() => window.game.scene.getScene('world').boss.s !== 'counter', null, { timeout: 3000 });
  await guard();
  await page.waitForFunction(() => window.game.scene.getScene('world').boss.exposed, null, { timeout: 5000 }).catch(() => bad('기다려도 빈틈이 없음'));
  await shot(page, 'vice-open');
  await st(() => { const b = window.game.scene.getScene('world').boss; b.hp = b.maxHp * 0.49; b.nextAttackAt = 0; });
  await page.waitForFunction(() => { const w = window.game.scene.getScene('world'); return w.boss.raging && w.livingEnemies().some((e) => e.variant === 'drowned'); }, null, { timeout: 14000 }).catch(() => bad('2단계나 졸개가 안 나옴'));
  await page.waitForTimeout(1200);
  await shot(page, 'vice-rage');
  await page.waitForFunction(() => { const w = window.game.scene.getScene('world'); if (w.boss?.alive) { w.boss.hp = 1; w.playerBlast(w.boss.x, w.boss.y, 60, { mult: 9, heavy: true, knock: 0, proc: false }); } return window.rpg.run.save.flags.viceDefeated; }, null, { timeout: 9000, polling: 200 }).catch(() => bad('처치가 기록되지 않음'));
  await page.waitForFunction(() => document.body.textContent.includes('뒤를 보아라'), null, { timeout: 8000 }).catch(() => bad('처치 장면이 없음'));
  await shot(page, 'vice-down');
  await st(() => window.rpg.ui.close());
  await go(page, 'town');
  await page.waitForFunction(() => document.body.textContent.includes('마지막 교대'), null, { timeout: 8000 }).catch(() => bad('요새 장면이 없음'));
  await shot(page, 'vice-chapter');
  for (let i = 0; i < 7; i++) { await st(() => document.querySelector('[data-act=next]')?.click()); await page.waitForTimeout(120); }
  // 세트: 굴러서 흘리면 받아치기
  await st(() => { const { run, ui } = window.rpg; ui.close(); const s = run.save; const it = (base) => ({ uid: base, base, rarity: 3, tier: 9, affixes: [], plus: 0 }); s.equip.weapon = it('vice_blade'); s.equip.armor = it('watch_coat'); s.equip.accessory = it('watch_bell'); run.version++; ui.openMenu('bag'); });
  await page.waitForTimeout(300);
  await shot(page, 'vice-set');
  const buff = await st(() => { window.rpg.ui.close(); const p = window.game.scene.getScene('world').player; const a = p.dmgBuff(); p.pstate = 'dodge'; p.perfectDodge(p.scene.time.now); p.pstate = 'normal'; return p.dmgBuff() / a; });
  if (Math.abs(buff - 1.3) > 0.01) bad(`받아치기 세트 배율 ${buff}`);
  await st(() => window.rpg.ui.talk('captain'));
  await page.waitForTimeout(200);
  await st(() => [...document.querySelectorAll('button')].find((b) => /용병/.test(b.textContent))?.click());
  await page.waitForTimeout(300);
  await st(() => [...document.querySelectorAll('.merc')].at(-1)?.scrollIntoView());
  await shot(page, 'lancer-card');
  // 창병이 줄지어 선 적을 한꺼번에 찌른다
  await go(page, 'lake');
  const n = await st(async () => { const { makeEnemy } = window.__spawn; const w = window.game.scene.getScene('world'); const p = w.player; for (const e of w.livingEnemies()) { e.alive = false; e.destroy(); } w.open.paused = true; const es = [30, 46, 62].map((d) => makeEnemy(w, 'bear', p.x + d, p.y - 40)); return w.mercLine('lancer', p.x, p.y - 40, 0, 62, 9, 1) + '/' + es.filter((e) => e.hp < e.maxHp).length; });
  if (n !== '3/3') bad(`창이 꿰뚫은 수 ${n}`);
  await page.waitForTimeout(1100);
  await shot(page, 'lancer-fight');
  await page.close();
}
const jobs = {
  winter, lake, vice, nameless, people4: () => people2(3),
  final, practice1: () => practice(['chief', 'bigwolf', 'golem']), practice2: () => practice(['hydra', 'dragon']), practice3: () => practice(['stag', 'vice', 'nameless']), echo,
  people, people2: () => people2(1), people3: () => people2(2),
  story,
  services,
  maps1: () => maps(MAPS.slice(0, 6)), maps2: () => maps(MAPS.slice(6)), buffs,
  forest: () => openRegion('forest', 'mine'), mine: () => openRegion('mine', 'swamp'), swamp: () => openRegion('swamp', 'volcano'), volcano: () => openRegion('volcano', 'forest'),
  giantGear, giant: () => giant('field'), giant2: async () => { await giant('forest'); await giant('mine'); }, giant3: async () => { await giant('swamp'); await giant('volcano'); }, ult1: () => ult([['blades', 'seal_blade'], ['moonflash', 'seal_blade'], ['quake', 'seal_axe'], ['mountain', 'seal_axe']]), ult2: () => ult([['meteor', 'seal_staff'], ['thunder', 'seal_staff'], ['sigchief', 'chief_greatblade'], ['sigwolf', 'alpha_cleaver']]), ult3: () => ult([['siggolem', 'golem_fist'], ['sighydra', 'hydra_staff'], ['sigwyrm', 'wyrm_staff']]), runes1: () => runes('sword', 'seal_blade', ['spin', 'lunge', 'wave']), runes2: () => runes('axe', 'seal_axe', ['slam', 'whirl', 'throw']), runes3: () => runes('staff', 'seal_staff', ['fireball', 'chain', 'frost']),
  ultrunes: () => ultRunes(),
  bonds1: () => runeBonds('reso'), bonds2: () => runeBonds('legend1'), bonds3: () => runeBonds('legend2'),
  looks1: () => runeLooks([['spin', 'seal_blade', 'sword'], ['lunge', 'seal_blade', 'sword'], ['wave', 'seal_blade', 'sword'], ['mchief', 'chief_greatblade', 'sword']]),
  looks2: () => runeLooks([['slam', 'seal_axe', 'axe'], ['whirl', 'seal_axe', 'axe'], ['throw', 'seal_axe', 'axe'], ['mwolf', 'alpha_cleaver', 'axe'], ['mgolem', 'golem_fist', 'axe']]),
  looks3: () => runeLooks([['fireball', 'seal_staff', 'staff'], ['chain', 'seal_staff', 'staff'], ['frost', 'seal_staff', 'staff'], ['mhydra', 'hydra_staff', 'staff'], ['mwyrm', 'wyrm_staff', 'staff']]),
  states, evos1: () => evos(1), evos2: () => evos(2), evos3: () => evos(3), evos4: () => evos(4), evos5: () => evos(5), mains1: () => mains('sword'), mains2: () => mains('axe'), mains3: () => mains('staff'), menus, horde, openField, regionArt, powers, options, deep, music, weather,
  cinema1: () => cinema([['dungeon', 'chief'], ['den', 'bigwolf'], ['quarry', 'golem']]), cinema2: () => cinema([['lair', 'hydra'], ['peak', 'dragon']]),
  night1: async () => { await night('field'); await night('forest'); }, night2: async () => { await night('swamp'); await night('volcano'); }, exits: () => exits(MAPS.filter((m) => m !== 'deep')),
};
// 하나만 돌리려면: SMOKE_ONLY=openField npm run smoke
const only = process.env.SMOKE_ONLY?.split(',');
await Promise.all(Object.entries(jobs).filter(([k]) => !only || only.includes(k)).map(([, f]) => f().catch((e) => problems.push(`점검 중단: ${e.message.split('\n')[0]}`))));
await browser.close();
console.log(`${((Date.now() - t0) / 1000).toFixed(0)}초 · 문제 ${problems.length}개`);
for (const p of [...new Set(problems)]) console.log(' ✗', p);
process.exit(problems.length ? 1 : 0);
