// 화톳불 지키기 측정: 피하지 않고 (물약은 마신다) 불 곁에서 싸우기만 하는 봇. 개발 서버를 4199 로 띄우고:  node scripts/vigil-bot.mjs
// MAP=lake 얼어붙은 호수 (불은 0~3)
// WEAPON=axe|staff · HARD=1 혹한 · TIER=9 장비 단계
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const MAP = process.env.MAP ?? 'pass';
const REPS = +(process.env.REPS ?? 2);
const b = await chromium.launch();
const one = async ([lv, fire]) => {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  p.on('pageerror', (e) => console.log('ERR', e.message));
  await p.goto('http://localhost:4199/');
  await p.waitForFunction(() => window.rpg && document.querySelector('.title-logo'), null, { timeout: 20000 });
  const out = [];
  for (let i = 0; i < REPS; i++) {
    await p.evaluate(async ([lv, fire, W, hard, tier, map]) => {
      const bal = await import('/src/systems/balance.ts');
      const { SLOTS } = await import('/src/data/items.ts');
      const { newSave } = await import('/src/state/save.ts');
      const s = (window.rpg.run.save = Object.assign(newSave(), { level: lv }));
      for (const slot of SLOTS) { const it = bal.refItem(slot, { level: lv, gearTier: tier, rarity: 2, plus: 6, masteryLv: 0, codexAtkPct: 0, gem: 0 }); if (it) s.equip[slot] = it; }
      s.skills = bal.refSkills(lv);
      if (W) { const { ITEM_BASES } = await import('/src/data/items.ts'); s.equip.weapon.base = ITEM_BASES.find((b) => b.weapon === W && b.tier === tier && !b.bossOnly && !b.region && !b.sealed).id; }
      s.mastery[W ?? 'sword'] = 3000;
      for (const k of Object.keys(s.flags)) s.flags[k] = true;
      s.winter.fires = ['foot', 'wind', 'ridge', 'cliff', 'brink'].slice(0, map === 'pass' ? fire : 5);
      s.winter.lake = map === 'lake' ? ['shore', 'angler', 'isle', 'post'].slice(0, fire) : [];
      s.winter.hard = hard;
      window.rpg.run.version++;
      window.rpg.ui.hooks.restartWorld({ map, arrive: 'a' });
      window.rpg.ui.close();
    }, [lv, fire, process.env.WEAPON, !!process.env.HARD, +(process.env.TIER ?? 8), MAP]);
    await p.waitForTimeout(900);
    await p.waitForFunction((map) => { const w = window.game.scene.getScene('world'); return w.map?.id === map && w.winter && w.player?.active && window.game.scene.isActive('world'); }, MAP);
    out.push(await p.evaluate((fire) => {
      const g = window.game, w = g.scene.getScene('world'), pl = w.player, run = window.rpg.run, C = window.rpg.controls;
      const f = w.winter.beacons[fire];
      pl.body.reset(f.x, f.y + 26);
      const cb = g.loop.callback; g.loop.callback = () => {};
      const render = g.scene.render; g.scene.render = () => {};
      let now = g.loop.time, ms = 0, hurt = 0, last = null, drink = 0;
      run.save.potions = 10;
      pl.healFull();
      const max = run.hp;
      w.winter.start(f);
      while (ms < 150000 && !f.lit && w.winter.vigil && !pl.dead) {
        now += 16.7; ms += 16.7;
        if (window.rpg.ui.isOpen()) window.rpg.ui.close();
        // 장작을 멨으면 불로, 모자라면 가까운 더미로. 돌풍이 불면 불에 붙는다
        const v = w.winter.vigil, goal = !v ? null : v.load ? { x: f.x, y: f.y + 26 } : v.cap < 1 && v.heat >= v.cap - 0.12 ? v.piles[0] : v.wind !== 'calm' && Math.hypot(pl.x - f.x, pl.y - f.y) > 32 ? { x: f.x, y: f.y + 24 } : null;
        const t = goal ? { ...goal, x: goal.x, y: goal.y, radius: -14, none: true } : w.livingEnemies().filter((e) => Math.hypot(e.x - f.x, e.y - f.y) < 100).sort((a, c) => Math.hypot(a.x - pl.x, a.y - pl.y) - Math.hypot(c.x - pl.x, c.y - pl.y))[0] ?? { x: f.x, y: f.y + 26, radius: 0, none: true };
        const dx = t.x - pl.x, dy = t.y - pl.y, d = Math.hypot(dx, dy) || 1, near = d < 22 + t.radius;
        C.moveX = near ? 0 : dx / d; C.moveY = near ? 0 : dy / d;
        C.attackHeld = near && !t.none;
        if (near && !t.none) C.buffQueued = C.ultQueued = true;
        if (run.hp < max * 0.4 && ms > drink) { C.potionQueued = true; drink = ms + 1500; }
        g.step(now, 16.7);
        const h = run.hp;
        if (last !== null && h < last) hurt += last - h;
        last = h;
      }
      g.loop.callback = cb; g.scene.render = render; C.moveX = C.moveY = 0; C.attackHeld = false;
      return `${f.lit ? '성공' : pl.dead ? '쓰러짐' : '실패'} ${(ms / 1000).toFixed(0)}초 받은 피해 = 체력(${max})의 ${Math.round((hurt / max) * 100)}% 물약 ${10 - run.save.potions}`;
    }, fire));
  }
  console.log(`Lv${lv} 화톳불 ${fire + 1}: ${out.join(' · ')}`);
  await p.close();
};
await Promise.all(JSON.parse(process.env.CASES ?? '[[48,0],[50,1],[53,2],[56,3],[59,4]]').map((r) => one(r).catch((e) => console.log(r, e.message.slice(0, 300)))));
await b.close();
