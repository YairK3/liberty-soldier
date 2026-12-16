// Deterministic, scripted campaign acceptance scenarios. No live play or win-rate inference.
// Run node tests/campaign.mjs [screenshot-directory]
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {game} from './harness.mjs';
const dir = process.argv[2];
if (dir) await mkdir(dir,{recursive:true});
const {page,close}=await game({freeze:true,seed:1425,init:()=>{
  localStorage.setItem('liberty.guide.seen','1');
}});
const shot=async name=>{
  if (dir) {
    await page.waitForTimeout(400);
    await page.screenshot({path:join(dir,'campaign-'+name+'.jpg'),quality:89});
  }
};
try {
  await page.evaluate(()=>GUIDE.end());
  assert.equal(await page.locator('#frontForecast').textContent().then(t=>t.includes('Win +60%')),true);
  await page.locator('#diff').fill('3');
  assert.match(await page.locator('#frontForecast').textContent(),/Win .90%/);
  await page.locator('#diff').fill('1');
  await page.evaluate(() => openOperations());
  assert.equal(await page.isDisabled('#ops-elite'),true);
  await page.click('#ops-cape');
  assert.equal(await page.isDisabled('[data-trim=aurora]'),true);
  await page.click('[data-trim=tide]');
  await page.waitForFunction(()=>$('trimFallback').hidden);
  const stats=await page.evaluate(()=>[SAVE.trim,armourWt(),armourHas('quiet'),maxNades(),G.player.hp]);
  await shot('trim');
  await page.click('#wearTrim');
  await page.click('.campaign-close');
  assert.deepEqual(await page.evaluate(()=>[SAVE.trim,armourWt(),armourHas('quiet'),maxNades(),G.player.hp]),['tide',...stats.slice(1)]);
  await page.reload();
  await page.waitForFunction(()=>!$('loading'),null,{timeout:90000});
  assert.deepEqual(await page.evaluate(()=>{
    const out = [];
    for (const n of [1,2,3]) { startMission(n); out.push(armourTrim()); }
    return [SAVE.trim,...out, ...['locked','aurora','pearl','constructor'].map(trim=>sanitizeSave({trim}).trim)];
  }),['tide','#27deff','#27deff','#27deff','issued','issued','issued','issued']);
  console.log('G26 · trim, access, fallback, reload, three biomes and unchanged kit');
  const rewards=await page.evaluate(()=>{
    replaceSave({tutDone:true, sound:false, difficulty:1,order:{k:'hunter',goal:60,prog:0,n:1,reward:{c:8,r:2}}});
    startMission(1); G.intro=null; G.state='play'; G.kills=16; G.clock=501; G.carried={c:5,r:1};
    const n=G.world.nests[0];
    for (const h of n.holes) damageHole(n,h,2000,true);
    G.result='win'; G.overT=3; pauseGame();
    if(G.state!=='over'||!G.settled) throw Error('pause bypassed pending settlement');
    const first=exportSave(); endMission();showResult(true);
    return [first===exportSave(),SAVE.samples,SAVE.war.tasks[0], SAVE.war.p[0], SAVE.wpn.rifle.k,G.xpGain,G.receipt.total,CommunityWar.stats().current.length];
  });
  assert.deepEqual(rewards,[true,{c:7,r:1},1,60,20,290,8,1]);
  if(dir) await page.waitForSelector('#medal .medal');
  await shot('results');
  await page.click('#againBtn');
  assert.match(await page.locator('#frontOrders').textContent(),/Fieldwork/);
  const stage=await page.evaluate(()=>{
    const x=[];
    startMission(1);G.carried={c:2,r:1};G.sampleDrops=[{c:5,r:2}];G.result='lose';endMission();endMission();
    x.push(G.salvage,G.receipt.total,G.xpGain,G.stealthXP,SAVE.war.tasks[0],SAVE.war.p[0],SAVE.wpn.rifle.k);
    startMission(1);G.result='win';G.optDone=true;endMission();
    x.push(G.receipt.total,SAVE.war.tasks[0],SAVE.war.p[0],SAVE.lastFront.opened);
    for(const deaths of [1,0,0]) {
      warPick(1);startMission(1);G.result='win';G.deaths=deaths;endMission();
      x.push(G.receipt.total,SAVE.war.tasks[0]);
    }
    x.push(SAVE.samples, SAVE.wpn.rifle.k);
    return x;
  });
  assert.deepEqual(stage,[3,3,50,0,1,50,20,3,2,100,2,0,2,1,3,0,3,{c:13,r:2},100]);
  console.log('G14/G15 · duplicate settlement, loss salvage, field credit, stage payouts and replay');
  await page.click('#againBtn');
  await page.click('#tRail [data-term="war"]');
  await page.mouse.move(40,40);
  await shot('routes');
  const war=await page.evaluate(()=>{
    const P = warPlanets(1), i = 0;
    replaceSave({level:1,best:2,war:{s:1,p:P.map((_,k)=>k===i?100:0),a:[{i,left:1}]}});
    const route=P[0].adj[0], before=warOpen(warState(),P,route);
    startMission(1); G.clock=121; G.state='pause';
    const submissions=CommunityWar.stats().current.length;
    quitPenalty(); quitPenalty();
    if(CommunityWar.stats().current.length !== submissions + 1) throw Error('Penalised quit counted incorrectly');
    const after=warOpen(warState(),P,route), expired=SAVE.war.p[0], report=sanitizeSave(SAVE).lastFront;
    replaceSave({level:1,best:9,war:{s:1,p:P.map(()=>100),a:[{i,left:1}]}});
    const victory=warAfterMission(1,true,1,false,()=>.99);
    return [before,after,expired,report.lost,report.quit,victory.freed,victory.defended,SAVE.level,SAVE.sector,trimAllowed(SAVE,'pearl'),warState().tasks.length];
  });
  assert.deepEqual(war,[true,true,50,[1],true,true,true,10,2,true,0]);
  console.log('G15 · expired defence, abandonment, retained lanes, sector handoff, saved report');
  await page.evaluate(()=>{
    replaceSave({sector:2,level:11,best:11,xp:9000,wpn:{rifle:{k:450,a:{optic:'scope'}}},tutDone:true,booster:'budget',sound:false});
    startMission(11);showStart();
  });
  assert.deepEqual(await page.evaluate(()=>[wpnLevel('rifle'),attEquipped('rifle'),SAVE.level,G.elite]),[6,['scope'],11,false]);
  await page.evaluate(() => openOperations());await page.click('#ops-elite');
  await shot('elite');
  await page.click('#deployElite');
  const elite=await page.evaluate(()=>{
    const x=[G.elite,G.lives];
    G.intro=null;G.optDone=true;campaignReserve();x.push(G.lives);
    G.lives=0;updateReinforce(500);campaignReserve();x.push(G.lives);
    G.optDone=false;
    G.clock=420;G.result='win';endMission();
    x.push(SAVE.elite[11],G.receipt.total,trimAllowed(SAVE,'aurora'));
    warPick(11);eliteNext=true;startMission(11);
    G.clock=445;G.result='win';endMission();
    x.push(SAVE.elite[11],G.receipt.total);
    startMission(SAVE.level);x.push(G.elite,G.lives,DIFFS[SAVE.difficulty].lives+2);
    return x;
  });
  assert.deepEqual(elite,[true,0,1,0,420,2,true,420,0,false,8,8]);
  console.log('G25 · veteran save, one-life branch, one reserve only, best time and no duplicate bonus');
  const profile=await page.evaluate(()=>{
    Math.random=mulberry32(1425);
    const r=[], cost={c:0,r:0}, gear={c:0,r:0};
    for(const t of SHIP_TIER_COST) for(const k of ['c','r']) cost[k]+=t[k]*SHIP_MODULES.length;
    for(const t of Object.values(UNLOCK_COST)) for (const k of ['c','r']) gear[k]+=t[k]||0;
    // Case study: 10 forced eight-minute wins with 20 primary kills,
    // half of the seeded map commons, one rare and no side attempts.
    replaceSave({sound:false,difficulty:1,order:{k:'hunter',goal:60,prog:0,n:1,reward:{c:8,r:2}}});
    let boughtSMG=false;
    for(let turn=1;turn<=10;turn++){
      const L=SAVE.level;
      startMission(L);
      G.clock=480;G.kills=20;G.result='win';
      for(let j=0;j<20;j++) attKill();
      G.carried.c=Math.floor(G.world.samples.filter(s=>!s.rare).length/2);
      G.carried.r=G.world.samples.some(s=>s.rare)?1:0;
      G.detected=true;G.world.nests[0].dead=true;checkObjectives();endMission();
      const buys=[];
      if(!boughtSMG && SAVE.samples.c>=UNLOCK_COST.smg.c){
        SAVE.samples.c-=UNLOCK_COST.smg.c;SAVE.unlocked.push('smg');boughtSMG=true;buys.push('SMG');
      }
      const tier=moduleLvl('armory'), t=SHIP_TIER_COST[tier];
      if(t && SAVE.samples.c>=t.c && SAVE.samples.r>=t.r){
        SAVE.samples.c-=t.c;SAVE.samples.r-=t.r;SAVE.ship.armory=tier+1;buys.push('armory '+(tier+1));
      }
      r.push([turn,L,G.faction,G.carried.c,G.carried.r,G.receipt.total,buys.join(', '),SAVE.samples.c,SAVE.samples.r,wpnLevel('rifle')]);
    }
    return {r,cost,gear};
  });
  assert.equal(profile.r[0][6],'SMG');
  assert.equal(profile.r[9][9],5);
  console.log('G14 · scripted first ten deployments',JSON.stringify(profile));
  const styles=await page.evaluate(()=>{
    const data=[];
    // Hold campaign, medal and skill constant. Change primary kills and stealth flags only.
    for(const [role,kills,direct,quiet] of [['stealth',1,0,1],['support',20,0,0],['vehicle',20,0,0],['rifle',20,20,0]]) {
      replaceSave({sound:false,difficulty:1,order:{k:'hunter',goal:60,prog:0,n:1,reward:{c:8,r:2}}});
      startMission(1); G.kills=kills;G.takedowns=quiet;G.quietObjectives=quiet;G.clock=480;
      if(role==='support'){G.player.weapons[1]=makeWeapon('mg');G.player.cur=1;}
      if(role==='vehicle')G.stratUsed=1;
      for(let j=0;j<direct;j++) attKill();
      G.result='win';endMission();
      data.push([role,G.xpGain,G.stealthXP,SAVE.wpn.rifle.k]);
    }
    return data;
  });
  assert.deepEqual(styles,[['stealth',267,15,20],['support',288,0,20],['vehicle',288,0,20],['rifle',288,0,40]]);
  console.log('G14 · role ledger',JSON.stringify(styles));
  const outage=await page.evaluate(()=>{
    CommunityWar.erase();
    replaceSave({sound:false,difficulty:1});
    startMission(1);G.result='win';G.carried={c:3,r:1};
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k.startsWith('liberty.front.v1.accepted.')) throw new Error('simulated outage');
      return original.call(this,k,v);
    };
    try { endMission(); } finally { Storage.prototype.setItem=original; }
    const p=CommunityWar.stats().pending, saved=localStorage.getItem(SAVE_KEY);
    CommunityWar.retry(); CommunityWar.retry();
    const x=JSON.parse(saved);
    return [p,G.frontDelivery,CommunityWar.stats().wins,localStorage.getItem(SAVE_KEY)===saved,x.wins,x.samples.c,x.samples.r];
  });
  assert.deepEqual(outage,[1,'pending',1,true,1,3,1]);
  const delivery=await page.evaluate(()=>{
    const before=exportSave(), now=Date.UTC(2026,0,5), week=7*86400000;
    const event={id:'a'.repeat(32),week:0,level:2,result:'win',diff:2,faction:'tithe'};
    const db=new Map(), store={ get length(){return db.size;},key:i=>Array.from(db.keys())[i],
      getItem:k=>db.get(k)||null,removeItem:k=>db.delete(k),
      setItem(k,v){ if(k.includes('accepted') && this.offline) throw new Error('outage'); db.set(k,v); }};
    store.offline=true;
    const a=CommunityWar.submit(event,store,now), q=CommunityWar.stats(store,now).pending;
    store.offline=false;CommunityWar.retry(store,now);CommunityWar.retry(store,now);
    const b=CommunityWar.submit(event,store,now);
    const packet={format:'liberty-front-1',events:[event,{...event,id:'b'.repeat(32)}]};
    const c=CommunityWar.merge(packet,store,now),d=CommunityWar.merge(packet,store,now);
    const count=CommunityWar.stats(store,now), next=CommunityWar.stats(store,now+4*week);
    const expired=CommunityWar.stats(store,now+8*week), bad=CommunityWar.submit({...event,id:'<script>'},store,now);
    return [a,q,b,c,d,count.wins,count.points,count.pending,next.previous,next.points,expired.previous,db.size,bad,exportSave()===before];
  });
  assert.deepEqual(delivery,['pending',1,'duplicate',1,0,2,16,0,2,0,0,0,'invalid',true]);
  await page.evaluate(()=>{startMission(SAVE.level);showStart();});
  await page.evaluate(() => openOperations());await page.click('#ops-war');
  const packet=await page.evaluate(()=>({format:'liberty-front-1',events:Array.from({length:5},(_,i)=>({
    id:String(i).repeat(32),week:CommunityWar.week(),level:i+1,result:'win',diff:1,faction:'bugs'
  }))}));
  const log={name:'joint.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(packet))};
  await page.setInputFiles('#frontFiles',log);
  await page.waitForFunction(()=>$('frontStatus').textContent.startsWith('5 new'));
  await page.setInputFiles('#frontFiles',log);
  await page.waitForFunction(()=>$('frontStatus').textContent.startsWith('0 new'));
  assert.equal(await page.evaluate(()=>CommunityWar.stats().wins),6);
  await shot('joint-front');
  console.log('G29 · offline queue, idempotent retry and merge, season rollover, pruning, invalid ID, personal save isolation');
} finally {await close();}
