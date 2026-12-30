// 보스전 자동 조종 측정 (난이도 확인용). 개발 서버를 4199 로 띄우고:
//   LV='{"golem":{"rush":19,"mid":22,"grown":25}}' node scripts/boss-bot.mjs golem rush,mid,grown 0.65 12
// rush 앞 지역 장비로 바로 감 · mid 절반 성장 · grown 그 지역을 다 돈 상태. 0.65 = 공격을 피하는 비율 (가정)
// MAIN=wave RUNES=ember,power,haste 로 주력 기술과 룬을 쓴다 (없으면 평타만)
// 등급을 붙여도 된다 (RUNES=might4,shock3,orbit3)
// URUNES=frost3,ward3 궁극기 룬 (레벨 30 · 50부터)
// EVO=wave_return 진화 (숙련 12부터)
// WEAPON=axe|staff · HARD=1 혹한 · AWAKEN=5 각성 단계 · TOP=1 다 갖춘 9단계 전설 +8
// NAMES=4 찾은 겨울의 이름 조각 수
// POTS 물약 수 · GAP 레벨 차 보정 · BM 보스 [체력, 공격] 배율을 바꿔 시험할 수 있다 (게임 파일은 그대로)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [,,bosses,cases,skills,reps]=process.argv;
const B={chief:['dungeon',1,2],bigwolf:['den',3,5],golem:['quarry',5,6],hydra:['lair',6,7],dragon:['peak',7,8],stag:['antler',8,9],vice:['watch',9,9],nameless:['throne',9,9],giant:['field',2,3],moonwolf:['forest',3,4],crystalgiant:['mine',5,5],mirehydra:['swamp',6,6],lavagiant:['volcano',7,7]}; // 뒤의 다섯은 지역의 거인 (rush 는 앞 지역 장비)
const BEFORE={giant:'chief',moonwolf:'bigwolf',crystalgiant:'golem',mirehydra:'hydra',lavagiant:'dragon'};
const L=JSON.parse(process.env.LV);
const b=await chromium.launch();
await Promise.all(bosses.split(',').map(async(boss)=>{let p;const fresh=async()=>{await p?.close();p=await b.newPage({viewport:{width:390,height:844}});p.on('pageerror',e=>console.log('ERR',boss,e.message));await p.goto(process.env.BOT_URL??'http://localhost:4199/');await p.waitForFunction(()=>window.rpg&&document.querySelector('.title-logo'),null,{timeout:9000});await p.evaluate(([g,m,n,mn,ru,ev,ur,x])=>{window.__gap=g;window.__bm=m;window.__pots=n;window.__main=mn;window.__runes=ru;window.__evo=ev;window.__urunes=ur;Object.assign(window,x)},[JSON.parse(process.env.GAP??'{}'),JSON.parse(process.env.BM??'{}'),+(process.env.POTS??10),process.env.MAIN,(process.env.RUNES??'ember,power,haste').split(','),process.env.EVO,process.env.URUNES?.split(','),{__weapon:process.env.WEAPON,__hard:!!process.env.HARD,__awaken:+(process.env.AWAKEN??0),__top:!!process.env.TOP,__names:+(process.env.NAMES??0)}]);};await fresh();
for(const c of cases.split(','))for(const av of skills.split(',').map(Number)){const rs=[];let miss=0;for(let i=0;i<+reps;i++){
const [map,t0,t1]=B[boss];const lv=L[boss][c];
await p.evaluate(async([map,boss,c,lv,t0,t1,as])=>{const bal=await import('/src/systems/balance.ts');const {SLOTS}=await import('/src/data/items.ts');const {masteryLevel}=await import('/src/systems/growth.ts');
const {newSave}=await import('/src/state/save.ts');const run=window.rpg.run;const s=run.save=Object.assign(newSave(),{level:lv,potions:10});
const GD=(await import('/src/data/giants.ts')).giantOf(boss);window.__giant=GD;const dt=await import('/src/systems/daytime.ts');if(window.__giant){let c=0;while(dt.phaseAt(c).phase!=='day')c+=1000;s.clock=c+130000;if(c>=0&&lv>=8)s.flags.chiefDefeated=true}
const order=['chief','bigwolf','golem','hydra','dragon','stag','vice','nameless'],fl=['chiefDefeated','wolfDefeated','golemDefeated','hydraDefeated','dragonDefeated','stagDefeated','viceDefeated'];order.forEach((k,i)=>{if(i<order.indexOf(as)&&fl[i])s.flags[fl[i]]=true});s.met=order;
const g=c==='rush'?(boss==='chief'||boss==='giant'?[1,1,1]:[t0,2,4]):c==='mid'?[t1,1,3]:[t1,2,4];const gem=g[0]>=7?3:g[0]>=4?2:1;
for(const sl of SLOTS){const it=bal.refItem(sl,{level:lv,gearTier:g[0],rarity:g[1],plus:g[2],masteryLv:0,codexAtkPct:0,gem:c==='rush'&&boss==='chief'?0:c==='mid'?Math.max(0,gem-1):gem});if(it)s.equip[sl]=it}
if(window.__top)for(const sl of SLOTS){const it=bal.refItem(sl,{level:lv,gearTier:9,rarity:3,plus:8,masteryLv:0,codexAtkPct:0,gem:4,bossGear:true});if(it)s.equip[sl]=it}
const W=window.__weapon;if(W){const {BASE_BY_ID,ITEM_BASES}=await import('/src/data/items.ts');const o=s.equip.weapon,t=BASE_BY_ID[o.base];const alt=ITEM_BASES.filter(x=>x.weapon===W&&!x.region&&!x.sealed&&!!x.bossOnly===!!t.bossOnly&&x.tier<=t.tier).sort((a,b)=>b.tier-a.tier)[0];o.base=alt.id}
if(window.__awaken){for(const f of [...fl,'namelessDefeated'])s.flags[f]=true;for(const k in s.awaken)s.awaken[k]={unlocked:window.__awaken,pick:window.__awaken}}
if(window.__names)s.winter.names=['ring','spear','breath','gust'].slice(0,window.__names);
if(window.__hard){s.winter.hard=true;(await import('/src/systems/levels.ts')).setWinterHard(true)}
s.skills=bal.refSkills(lv);let k=0;while(masteryLevel(k)<Math.floor(lv/3))k+=5;s.mastery[W??'sword']=k;
if(window.__main){const n=lv>=30?3:lv>=15?2:lv>=5?1:0,gr=lv>=30?2:1;const r=window.__runes.slice(0,n).map(x=>/\d$/.test(x)?x:x+gr);s.techs.main[W??'sword']=window.__main;if(window.__evo)s.techs.evo[window.__main]=window.__evo;s.techs.bag=Object.fromEntries(r.map(x=>[x,1]));s.techs.mainRunes[window.__main]=[...r,null,null,null].slice(0,3)}
if(window.__urunes)s.techs.runes=[...window.__urunes,null,null].slice(0,2);
if(s.flags.wolfDefeated){s.mercs.owned=['archer'];if(s.flags.golemDefeated)s.mercs.owned.push('warden');s.mercs.party=s.mercs.owned.slice(0,lv>=30?2:1);for(const m of s.mercs.owned)s.mercs.train[m]=2}if(window.__nomerc)s.mercs.party=[];
run.version++;run.hp=99999;window.rpg.ui.hooks.restartWorld({map,arrive:'a'});window.rpg.ui.close();const LV=await import('/src/systems/levels.ts');Object.assign(LV.BOSS_GAP,window.__gap??{});const G=await import('/src/state/game.ts');window.__st=()=>G.stats().maxHp},[map,boss,c,lv,t0,t1,BEFORE[boss]??boss]);
if(!(await p.waitForFunction(m=>{const w=window.game.scene.getScene('world');return w.map?.id===m&&w.player?.active&&(w.boss?.alive||(window.__giant&&(w.player.dead||w.player.body.reset(window.__giant.x*16,(window.__giant.y+6)*16),w.open?.giants.giant?.notice(),0)))&&window.game.scene.isActive('world')},map,{timeout:4000}).then(()=>1,()=>0)||(await fresh(),i--,0))){if(++miss>8)break;continue}await p.waitForTimeout(400);
rs.push(await p.evaluate(async([av])=>{const g=window.game,w=g.scene.getScene('world'),pl=w.player,bo=w.boss,run=window.rpg.run,C=window.rpg.controls,ui=window.rpg.ui;
const {PLAYER}=await import('/src/config.ts');
for(const gt of (window.__giant?[]:w.gates?.values?.()??[])){gt.open=true;gt.zones?.forEach(z=>z.body&&(z.body.enable=false))}
const spot=w.freeSpotNear(bo.x,bo.y,50,80)??{x:bo.x,y:bo.y+60};pl.body.reset(spot.x,spot.y);
const cb=g.loop.callback;g.loop.callback=()=>{};const rn=g.scene.render;g.scene.render=()=>{};const dn=Date.now;let now=g.loop.time,base=dn(),v=0;Date.now=()=>base+v;
let avoid=0,taken=0,dodged=0,pause=0,dmg=0,side=1;const h=pl.hurt.bind(pl);pl.hurt=(a,x,y)=>{const t=w.time.now;if(t<avoid)return false;if(pl.dead||pl.invulnerable)return false;if(Math.random()<av){dodged++;avoid=t+600;pause=t+700;side=-side;return false}const hp=pl.hp;const r=h(a,x,y);if(hp>pl.hp){taken++;dmg+=(hp-pl.hp)}return r};
{const bm=(window.__bm??{})[bo.kind];if(bm){bo.maxHp=Math.round(bo.maxHp*bm[0]);bo.hp=bo.maxHp;bo.stats.hp=bo.maxHp;bo.stats.atk=Math.round(bo.stats.atk*bm[1])}}run.hp=window.__st();run.save.potions=window.__pots??10;const p0=run.save.potions,hp0=bo.maxHp;bo.notice();const r0=dn();let ms=0,active=0,drink=0;
while(ms<(window.__max??240000)&&bo.alive&&!pl.dead){now+=16.7;v+=16.7;ms+=16.7;if(g.scene.isActive('world')&&!g.scene.isPaused('world')){active+=16.7;const t=w.time.now;
 let tgt=bo;if(bo.untargetable){tgt=w.nearestEnemy(pl.x,pl.y,120)??bo}
 const dx=tgt.x-pl.x,dy=tgt.y-pl.y,d=Math.hypot(dx,dy)||1,reach=20+tgt.radius;if(bo.guarding&&!window.__g){window.__g=Math.random()<av?2:1}else if(!bo.guarding)window.__g=0;const duty=(active%3000)<2100&&t>pause&&window.__g!==2;
 const hv=bo.haven??(bo.exposed?null:bo.beacon),hd=hv?Math.hypot(hv.x-pl.x,hv.y+14-pl.y):0;
 if(hv&&hd>16){C.moveX=(hv.x-pl.x)/hd;C.moveY=(hv.y+14-pl.y)/hd;C.attackHeld=false}else if(hv&&d>reach){C.moveX=C.moveY=0;C.attackHeld=false}
 else if(t<pause){C.moveX=-dy/d*side;C.moveY=dx/d*side;C.attackHeld=false}else if(d>reach){C.moveX=dx/d;C.moveY=dy/d;C.attackHeld=false}else{C.moveX=0;C.moveY=0;C.attackHeld=duty;if(duty){C.buffQueued=true;C.ultQueued=true}}
 if(run.hp<pl_max()*0.4&&t>drink){C.potionQueued=true;drink=t+1500}}
 else if(ui.isOpen())ui.close();
 g.step(now,16.7);w.cameras.main.preRender?.();}
function pl_max(){return window.__st()}
const out={win:!bo.alive,dead:pl.dead,ms:Math.round(ms/1000),d:Math.round(Math.hypot(bo.x-pl.x,bo.y-pl.y)),st:bo.s,pausedW:g.scene.isPaused('world'),open:ui.isOpen(),hp:Math.round(run.hp),sec:Math.round(active/1000),left:Math.round(bo.hp/bo.maxHp*100),pot:p0-run.save.potions,max:window.__st(),taken,dodged,hit:Math.round(dmg/Math.max(1,taken)/window.__st()*100),real:dn()-r0};
C.attackHeld=false;C.moveX=C.moveY=0;Date.now=dn;g.scene.render=rn;g.loop.callback=cb;return out},[av]).catch(e=>({err:e.message.slice(0,300)})));}
const ok=rs.filter(r=>!r.err&&(r.win||r.dead)),a=k=>{const x=ok.map(r=>r[k]).sort((m,n)=>m-n);return x[x.length>>1]};const w=ok.filter(r=>r.win);for(const r of ok)if(!r.win&&!r.dead)console.log('  멈춤',JSON.stringify(r));const e=rs.find(r=>r.err);if(e)console.log(e.err);console.log([boss,c,'Lv'+L[boss][c],'회피'+av,'승'+Math.round(w.length/ok.length*100)+'%','시간'+a('sec'),'물약'+a('pot'),'한방'+a('hit')+'%','맞음'+a('taken'),'남은체력'+a('left')+'%','n'+ok.length].join(' '));}
await p.close()}));await b.close();
