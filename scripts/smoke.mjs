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
  await page.evaluate(() => {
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
        w.dummies = spots.map(([dx, dy]) => w.makeEnemy('goblin', p.x + dx, p.y + dy));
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
      await new Promise((r) => setTimeout(r, 1500));
      const d = before - es.reduce((s, e) => s + e.hp, 0);
      return d;
    }, [weapon, tech]);
    if (!(dealt > 0)) problems.push(`[기술] ${weapon}/${tech}: 피해 없음`);
    else console.log(`  기술 ${weapon}/${tech}: 피해 ${dealt}`);
  }
  await page.close();
}
async function menus() {
  const page = await open('메뉴');
  await go(page, 'town');
  for (const t of TABS) {
    await page.evaluate((t) => { window.rpg.ui.close(); window.rpg.ui.openMenu(t); }, t);
    await page.waitForTimeout(150);
    await shot(page, `menu-${t}`);
  }
  await page.evaluate(() => window.rpg.ui.close());
  for (const n of ['merchant', 'smith', 'elder', 'captain', 'waypoint', 'board']) {
    await page.evaluate((n) => window.rpg.ui.talk(n), n);
    await page.waitForTimeout(150);
    await shot(page, `npc-${n}`);
    await page.evaluate(() => window.rpg.ui.close());
  }
  await page.close();
}
const t0 = Date.now();
await Promise.all([maps(MAPS.slice(0, 6)), maps(MAPS.slice(6)), techs(TECHS.slice(0, 7)), techs(TECHS.slice(7)), menus()].map((p) => p.catch((e) => problems.push(`점검 중단: ${e.message.split('\n')[0]}`))));
await browser.close();
console.log(`${((Date.now() - t0) / 1000).toFixed(0)}초 · 문제 ${problems.length}개`);
for (const p of [...new Set(problems)]) console.log(' ✗', p);
process.exit(problems.length ? 1 : 0);
