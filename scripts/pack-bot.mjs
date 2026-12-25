// 무리 전투 측정: 그 지역 몬스터 넷을 초원 공터(지형에 막히지 않게)에 불러 모두 잡는 시간. 개발 서버를 4199 로 띄우고:
//   node scripts/pack-bot.mjs            평타만
//   EVO=wave_return 진화 (숙련 12부터)
//   MAIN=wave RUNES=ember,power,haste node scripts/pack-bot.mjs   주력 기술 · 룬
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROWS = [['field', 3, 0, ['slime', 'goblin']], ['forest', 12, 3, ['wolf', 'slinger']], ['mine', 20, 5, ['skeleton', 'kobold']], ['swamp', 29, 6, ['toad', 'witch']], ['volcano', 39, 7, ['spirit', 'drake']]];
const REPS = +(process.env.REPS ?? 6);
const b = await chromium.launch();
const one = async ([map, lv, tier, kinds]) => {
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  p.on('pageerror', (e) => console.log('ERR', map, e.message));
  await p.goto('http://localhost:4199/');
  await p.waitForFunction(() => window.rpg && document.querySelector('.title-logo'), null, { timeout: 15000 });
  await p.evaluate(async ([map, lv, tier, main, runes, evo]) => {
    const bal = await import('/src/systems/balance.ts');
    const { SLOTS } = await import('/src/data/items.ts');
    const { masteryLevel } = await import('/src/systems/growth.ts');
    const { newSave } = await import('/src/state/save.ts');
    const run = window.rpg.run;
    const s = (run.save = Object.assign(newSave(), { level: lv }));
    for (const slot of SLOTS) { const it = bal.refItem(slot, { level: lv, gearTier: tier, rarity: 1, plus: 2, masteryLv: 0, codexAtkPct: 0, gem: 0 }); if (it) s.equip[slot] = it; }
    s.skills = bal.refSkills(lv);
    let k = 0;
    while (masteryLevel(k) < Math.floor(lv / 3)) k += 5;
    s.mastery.sword = k;
    if (main) {
      const n = lv >= 30 ? 3 : lv >= 15 ? 2 : lv >= 5 ? 1 : 0;
      const r = runes.slice(0, n).map((x) => x + (lv >= 30 ? 2 : 1));
      s.mastery.sword = Math.max(k, 5000); // 칼바람은 숙련 6부터
      s.techs.main.sword = main;
      if (evo) s.techs.evo[main] = evo;
      s.techs.bag = Object.fromEntries(r.map((x) => [x, 1]));
      s.techs.mainRunes[main] = [...r, null, null, null].slice(0, 3);
    }
    run.version++;
    window.rpg.ui.hooks.restartWorld({ map: 'field', arrive: 'a' });
    window.rpg.ui.close();
  }, [map, lv, tier, process.env.MAIN, (process.env.RUNES ?? 'ember,power,haste').split(','), process.env.EVO]);
  await p.waitForFunction((m) => { const w = window.game.scene.getScene('world'); return w.map?.id === m && w.player?.active && w.player.body; }, 'field', { timeout: 9000 });
  await p.waitForTimeout(400);
  const r = await p.evaluate(async ([kinds, reps, map, lv]) => {
    const { zoneScale } = await import('/src/systems/levels.ts');
    const { tierScale } = await import('/src/scenes/world/spawns.ts');
    const { makeEnemy } = await import('/src/scenes/world/spawns.ts');
    const g = window.game, w = g.scene.getScene('world'), pl = w.player, run = window.rpg.run, C = window.rpg.controls;
    if (w.open) w.open.paused = true;
    pl.hurt = () => false;
    const home = { x: pl.x, y: pl.y };
    const cb = g.loop.callback; g.loop.callback = () => {};
    const render = g.scene.render; g.scene.render = () => {};
    let now = g.loop.time;
    const at = { x: home.x, y: home.y - 60 };
    const boost = { hp: zoneScale(map).hp / tierScale(w, at).hp, atk: 1 };
    const secs = [];
    for (let i = 0; i < reps; i++) {
      for (const e of w.livingEnemies()) { e.alive = false; e.destroy(); }
      pl.body.reset(home.x, home.y);
      run.mana = 1e9;
      // 무리를 10초마다 만난다고 보면 버프는 두 번에 한 번, 궁극기는 세 번에 한 번
      pl.buffReadyAt = i % 2 ? 1e12 : 0; pl.endBuff(); run.save.ultCd = i % 3 ? 30000 : 0;
      const foes = [0, 1, 2, 3].map((n) => makeEnemy(w, kinds[n % 2], home.x + Math.cos(n * 1.57) * 40, home.y - 60 + Math.sin(n * 1.57) * 34, false, boost));
      let ms = 0;
      while (ms < 90000 && foes.some((e) => e.alive)) {
        now += 16.7; ms += 16.7;
        if (!g.scene.isActive('world')) window.rpg.ui.close();
        const t = foes.filter((e) => e.alive).sort((a, c) => Math.hypot(a.x - pl.x, a.y - pl.y) - Math.hypot(c.x - pl.x, c.y - pl.y))[0];
        const dx = t.x - pl.x, dy = t.y - pl.y, d = Math.hypot(dx, dy) || 1, near = d < 22 + t.radius;
        C.moveX = near ? 0 : dx / d; C.moveY = near ? 0 : dy / d;
        C.attackHeld = near || !!run.save.techs.main.sword;
        if (near) C.buffQueued = C.ultQueued = true;
        run.zoneLv = lv;
        g.step(now, 16.7);
      }
      secs.push(ms / 1000);
    }
    g.loop.callback = cb; g.scene.render = render;
    const mid = (l) => l.sort((a, c) => a - c)[l.length >> 1] ?? 0;
    const has = lv >= 15;
    const dry = secs.filter((_, i) => !has || i % 3);
    return [mid(dry), dry.filter((x) => x >= 89).length, dry.length, mid(secs.filter((_, i) => has && i % 3 === 0))];
  }, [kinds, REPS, map, lv]);
  console.log(`${map} Lv${lv} 무리 넷: 궁극기 없이 가운데 ${r[0].toFixed(1)}초 (90초 넘김 ${r[1]}/${r[2]}) · 궁극기로 ${r[3].toFixed(1)}초`);
  await p.close();
};
await Promise.all(ROWS.map((r) => one(r).catch((e) => console.log(r[0], e.message.slice(0, 200)))));
await b.close();
