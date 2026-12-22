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
const MAPS = ['town', 'field', 'dungeon', 'forest', 'den', 'swamp', 'lair', 'volcano', 'peak', 'mine', 'quarry', 'deep'];
const TECHS = [
  ['seal_blade', 'spin'], ['seal_blade', 'lunge'], ['seal_blade', 'parry'],
  ['seal_axe', 'slam'], ['seal_axe', 'whirl'], ['seal_axe', 'throw'],
  ['seal_staff', 'frost'], ['seal_staff', 'fireball'], ['seal_staff', 'chain'],
  ['chief_greatblade', 'sig'], ['alpha_cleaver', 'sig'], ['golem_fist', 'sig'], ['hydra_staff', 'sig'], ['wyrm_fang', 'sig'],
];
const TABS = ['bag', 'skills', 'journal', 'stats', 'codex', 'settings'];
const problems = [];
const browser = await chromium.launch();

async function open(label) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true });
  page.on('pageerror', (e) => problems.push(`[${label}] ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !/favicon|404/.test(m.text()) && problems.push(`[${label}] console: ${m.text()}`));
  await page.goto(URL_);
  await page.waitForFunction(() => window.rpg && document.querySelector('.title-logo'), null, { timeout: 15000 });
  await page.evaluate(async () => {
    window.__spawn = await import('/src/scenes/world/spawns.ts');
    const s = window.rpg.run.save;
    s.level = 60; s.gold = 9999; s.potions = 5;
    for (const k of Object.keys(s.flags)) s.flags[k] = true;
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
/** 허수아비 셋을 옆에 세우고 기술을 써서 피해가 들어가는지 */
async function techs(list) {
  const page = await open('기술');
  await go(page, 'field');
  for (const [weapon, tech] of list) {
    const dealt = await page.evaluate(async ([weapon, tech]) => {
      const w = window.game.scene.getScene('world');
      const run = window.rpg.run;
      run.save.equip.weapon = { uid: 't', base: weapon, rarity: 2, tier: 8, affixes: [], plus: 0 };
      run.save.techs.sig = tech === 'sig';
      if (tech === 'sig') run.save.awaken = JSON.parse(JSON.stringify(run.save.awaken), (k, v) => (typeof v === 'number' ? 9 : v));
      else run.save.techs.pick[{ seal_blade: 'sword', seal_axe: 'axe', seal_staff: 'staff' }[weapon]] = tech;
      run.version++;
      const p = w.player;
      const spots = [[18, 0], [24, 10], [22, -12]];
      if (!w.dummies) {
        // 원래 있던 몬스터는 멈춰 세우고 멀리 치운다. 허수아비는 움직이지 않는다
        for (const e of w.livingEnemies()) { e.tick = () => {}; e.body.reset(8, 8); }
        w.dummies = spots.map(([dx, dy]) => window.__spawn.makeEnemy(w, 'goblin', p.x + dx, p.y + dy));
        for (const e of w.dummies) e.tick = () => {};
        p.hurt = () => false;
        w.home = { x: p.x, y: p.y };
      }
      p.body.reset(w.home.x, w.home.y);
      const es = w.dummies;
      es.forEach((e, i) => { e.body.reset(p.x + spots[i][0], p.y + spots[i][1]); e.maxHp = e.hp = 1e7; });
      p.facing = 0; p.skillReadyAt = 0; p.nextAttackAt = 0;
      window.rpg.controls.skillQueued = true;
      const before = es.reduce((s, e) => s + e.hp, 0);
      await new Promise((r) => setTimeout(r, 260));
      // 컴퓨터가 바쁘면 게임이 느리게 흐른다: 피해가 들어올 때까지 최대 6초 기다린다
      for (let i = 0; i < 60 && es.reduce((s, e) => s + e.hp, 0) === before; i++) await new Promise((r) => setTimeout(r, 100));
      await new Promise((r) => setTimeout(r, 900));
      const d = before - es.reduce((s, e) => s + e.hp, 0);
      return d;
    }, [weapon, tech]);
    if (!(dealt > 0)) problems.push(`[기술] ${weapon}/${tech}: 피해 없음`);
    else console.log(`  기술 ${weapon}/${tech}: 피해 ${dealt}`);
  }
  await page.close();
}
/** 필살기: 화면의 적 전부가 맞는지, 보스는 최대 체력 12%까지만 깎이는지, 지도를 옮겨도 대기시간이 이어지는지 */
async function ult() {
  const page = await open('필살기');
  const use = (weapon) => page.evaluate(async (weapon) => {
    const w = window.game.scene.getScene('world');
    const run = window.rpg.run;
    run.save.equip.weapon = { uid: 't', base: weapon, rarity: 2, tier: 8, affixes: [], plus: 0 };
    run.version++;
    run.save.ultCd = 0;
    w.player.hurt = () => false;
    const v = w.cameras.main.worldView;
    const seen = w.livingEnemies().filter((e) => !e.untargetable && v.contains(e.x, e.y) && !w.gateBetween(w.player.y, e.y));
    for (const e of seen) { e.tick = () => {}; if (e !== w.boss) e.maxHp = e.hp = 1e7; }
    const b = w.boss && seen.includes(w.boss) ? { hp: w.boss.hp, max: w.boss.maxHp } : null;
    window.rpg.controls.ultQueued = true;
    for (let i = 0; i < 80 && (run.save.ultCd === 0 || run.save.ultCd > 60000 - 1500); i++) await new Promise((r) => setTimeout(r, 100));
    return { seen: seen.length, missed: seen.filter((e) => e !== w.boss && e.hp >= 1e7).length, cd: run.save.ultCd, boss: b && (b.hp - w.boss.hp) / b.max };
  }, weapon);
  for (const weapon of ['seal_blade', 'seal_axe', 'seal_staff']) {
    await go(page, 'field');
    const r = await use(weapon);
    console.log(`  필살기 ${weapon}: 화면의 적 ${r.seen}마리, 빗나감 ${r.missed}`);
    if (!r.seen || r.missed || !(r.cd > 50000)) problems.push(`[필살기] ${weapon}: ${JSON.stringify(r)}`);
    await shot(page, `ult-${weapon}`);
  }
  await go(page, 'dungeon');
  const kept = await page.evaluate(() => window.rpg.run.save.ultCd);
  if (!(kept > 40000 && kept < 60000)) problems.push(`[필살기] 지도를 옮기면 대기시간이 사라짐: ${kept}`);
  await go(page, 'peak');
  await page.evaluate(() => { const w = window.game.scene.getScene('world'); w.player.hurt = () => false; w.boss.tick = () => {}; w.player.body.reset(w.boss.x, w.boss.y + 40); });
  await page.waitForTimeout(900);
  const b = await use('seal_blade');
  console.log(`  필살기 → 보스: 최대 체력의 ${(b.boss * 100).toFixed(1)}%`);
  if (!(b.boss > 0.02 && b.boss <= 0.121)) problems.push(`[필살기] 보스 피해 이상: ${JSON.stringify(b)}`);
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
  }, null, { timeout: 20000, polling: 100 }).then(() => true, () => false);
  const r = await page.evaluate(() => [window.__h ?? 0, window.game.scene.getScene('world').pickups?.length ?? 0]);
  console.log(`  습격 → ${r[0]}번째 무리까지, 떨어진 물건 ${r[1]}개`);
  if (!ok || r[0] < 2) problems.push(`[습격] 끝나지 않음: ${r}`);
  await page.close();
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
  }
  await page.evaluate(() => window.rpg.ui.close());
  for (const n of ['merchant', 'smith', 'elder', 'captain', 'waypoint', 'board']) {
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
    for (const e of w.livingEnemies()) { e.tick = () => {}; e.body.reset(8, 8); }
    const home = { x: p.x, y: p.y };
    const es = [[18, 0], [24, 10], [22, -12]].map(([dx, dy]) => window.__spawn.makeEnemy(w, 'goblin', p.x + dx, p.y + dy));
    for (const e of es) { e.realTick = e.tick.bind(e); e.tick = () => {}; }
    const reset = (gap = 0) => {
      p.pstate = 'normal'; p.setAlpha(1); p.body.reset(home.x, home.y); p.facing = 0;
      p.skillReadyAt = p.dodgeReadyAt = p.potionReadyAt = p.auxReadyAt = p.invulnUntil = p.nextAttackAt = p.attackLockUntil = 0;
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
      const waiting = now() < p.dodgeReadyAt - 100; const first = p.dodgeReadyAt; controls.dodgeQueued = true; await wait(60);
      return waiting && p.dodgeReadyAt > first;
    });
    await wait(400);
    out.frostwake = await both('boots', 'frostwake', async () => {
      es.forEach((e) => { e.aggro = true; }); await press('dodgeQueued', 300);
      const e = es[1]; e.body.reset(p.x + 70, p.y); e.think = () => e.moveToward(p.x, p.y, 100); e.realTick(now(), 16, p); const v = Math.abs(e.body.velocity.x); e.body.reset(home.x, home.y);
      return v > 0 && v < 60;
    });
    out.perfect = await both('boots', 'perfect', async () => { controls.dodgeQueued = true; await wait(50); p.hurt(10, p.x + 5, p.y); return es.every((e) => e.stunned); });
    await wait(400);
    out.quickaux = await both('ring', 'quickaux', async () => { run.save.aux = 'dash'; await press('auxQueued', 60); const c = p.auxCooldown; await wait(300); return c === 4500; });
    out.resonant = await both('ring', 'resonant', async () => { run.save.techs.pick.sword = 'spin'; const t = now(); await press('skillQueued', 400); return p.skillReadyAt - t < p.skillCooldown - 800 && p.techTargets.size === 3; });
    out.afterglow = await both('ring', 'afterglow', async () => { run.save.ultCd = 0; const a = p.aspd(now()); await press('ultQueued', 100); return p.aspd(now()) > a * 1.1; });
    return out;
  });
  for (const [k, v] of Object.entries(r)) if (v[0] || !v[1]) problems.push(`[전설 효과] ${k}: 뺐을 때 ${v[0]}, 끼웠을 때 ${v[1]}`);
  console.log(`  전설 효과 ${Object.values(r).filter((v) => !v[0] && v[1]).length}/${Object.keys(r).length}종 확인`);
  await page.close();
}
const t0 = Date.now();
await Promise.all([maps(MAPS.slice(0, 6)), maps(MAPS.slice(6)), techs(TECHS.slice(0, 7)), techs(TECHS.slice(7)), ult(), menus(), horde(), powers()].map((p) => p.catch((e) => problems.push(`점검 중단: ${e.message.split('\n')[0]}`))));
await browser.close();
console.log(`${((Date.now() - t0) / 1000).toFixed(0)}초 · 문제 ${problems.length}개`);
for (const p of [...new Set(problems)]) console.log(' ✗', p);
process.exit(problems.length ? 1 : 0);
