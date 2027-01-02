import assert from 'node:assert/strict';
import {game} from './harness.mjs';
import {mkdir} from 'node:fs/promises';
// Browser/UI and same-origin transport are real. Step the host manually at
// 60 Hz. Forced losses and invulnerable boarding are marked below.
const shotDir=process.env.SHOTS;
if(shotDir)await mkdir(shotDir,{recursive:true});
const shot=async(p,name)=>{if(shotDir)await p.screenshot({path:shotDir+'/'+name+'.jpg',quality:88})};
const {page:h,open,close}=await game({freeze:true,seed:2804,init:()=>{localStorage.setItem('liberty.guide.seen','1');if(!localStorage.getItem('hive_drop_v1'))localStorage.setItem('hive_drop_v1','{"diffSet":true,"tutDone":true}');}});
const btn=async(p,s)=>p.locator('#'+s).click({timeout:6000});
const wait=async(p,fn)=>p.waitForFunction(fn,null,{timeout:9000});
const personal=()=>h.evaluate(()=>JSON.stringify([SAVE.xp,SAVE.samples,SAVE.kills,SAVE.deaths,SAVE.wins,SAVE.level,SAVE.wpn,SAVE.war,SAVE.ship,SAVE.lib,SAVE.mods,SAVE.order,SAVE.daily,localStorage.getItem(SAVE_KEY)]));
async function ticks(n, assist=false) {
  return h.evaluate(({n,assist})=>{
    for(let i=0;i<n&&G.state==='play';i++){
      if(assist) G.player.inv=10;
      if(G.shuttle?.state==='wait' && assist)__g.tp(G.world.extract.x-79,G.world.extract.y);
      simulationStep();
      if((i+1)%300===0){updateHUD(STEP);draw(STEP);}
    }
    if(G.state==='play'){updateHUD(STEP);draw(STEP);}
    return {state:G.state,prep:G.arcade?.prep,n:G.aliens.length,score:G.arcade?.final?.score,win:G.arcade?.final?.win,clock:G.clock,phase:G.phase};
  },{n,assist});
}
try{
  const profile=await personal();
  await shot(h,'briefing');
  await h.evaluate(()=>openOperations());await shot(h,'operations');await btn(h,'ops-defense');
  assert.equal((await ticks(650)).n,0);
  assert(await h.evaluate(()=>{
    const old=G.lives; G.lives=0; updateReinforce(600);
    const fixed=G.lives===0; G.lives=old;return fixed;
  }));
  const first=await ticks(220);assert(first.n>0);await shot(h,'defense');
  await h.keyboard.press('Escape');await btn(h,'restartMis');if(await h.evaluate(()=>G.state==='pause'))await btn(h,'restartMis');
  assert(await h.evaluate(()=>G.arcade.prep===12&&G.clock===0));
  await h.evaluate(()=>{G.lives=0;G.player.inv=0;hurtPlayer(1e4);});
  const lost=await ticks(300);assert.equal(lost.win,false);assert.equal(lost.score,0);
  await btn(h,'padAgain');
  const won=await ticks(4800,true);assert(won.win && won.score>0 && won.clock>72);
  const high=await h.evaluate(()=>{endMission();return Arcade.best(false);});assert.equal(high,won.score);
  await btn(h,'padExit');assert.equal(await personal(),profile);
  await h.evaluate(()=>openOperations());await btn(h,'ops-defense');
  await h.keyboard.press('Escape');await btn(h,'quitBtn');if(await h.evaluate(()=>G.state!=='menu'))await btn(h,'quitBtn');
  assert.equal(await personal(),profile);
  console.log('Solo · real wave timer, restart, forced loss, protected full countdown + assisted boarding, score, exit and save isolation OK',won);
  const g=await open();
  // Add delay, jitter and out-of-order duplicates to the guest controls.
  await g.evaluate(()=>{
    const send=BroadcastChannel.prototype.postMessage;
    BroadcastChannel.prototype.postMessage=function(m){
      if(m.type!=='keys')return send.call(this,m);
      const deliver=()=>{try{send.call(this,m);}catch{}};
      setTimeout(deliver,80+(m.seq%3)*20);setTimeout(deliver,190);
    };
  });
  await h.evaluate(()=>openOperations());await btn(h,'ops-duo');await btn(h,'wingHost');
  const room=await h.locator('.wing-room output').innerText();
  const join=async()=>{
    await g.evaluate(()=>openOperations());await btn(g,'ops-duo');await btn(g,'wingJoin');
    await g.fill('#wingCode',room);await btn(g,'wingConnect');
    await wait(h,()=>Wing.online());
  };
  await join(); await btn(h,'wingLaunch');await wait(g,()=>G.state==='wing');
  // A held host key released under a modifier must not stick.
  const y=await h.evaluate(()=>G.arcade.drone.y);
  await h.keyboard.down('i');await ticks(4);await h.keyboard.down('Control');await h.keyboard.up('i');await h.keyboard.up('Control');
  const up=await h.evaluate(()=>G.arcade.drone.y);assert(up<y);
  await ticks(4);assert.equal(await h.evaluate(()=>G.arcade.drone.y),up);
  await h.keyboard.down('k');await h.keyboard.press('Escape');await btn(h,'resumeBtn');
  await ticks(4);assert.equal(await h.evaluate(()=>G.arcade.drone.y),up);await h.keyboard.up('k');
  const x=await h.evaluate(()=>G.arcade.drone.x);
  await g.keyboard.down('d');await wait(h,()=>Wing.input===8);await ticks(20);
  await g.keyboard.up('d');
  const dest=await h.evaluate(()=>G.arcade.drone.x);console.log("Wing motion",x,dest);
  assert(dest>x+55);
  await g.waitForFunction(dx=>Wing.snapshot.drone.x===dx,dest);
  await wait(h,()=>Wing.input===0);
  await h.evaluate(()=>__g.tp(G.world.extract.x-160,G.world.extract.y)); // the Control press above was a dive, and how far a dive carries is not this test's business
  const duration=await h.evaluate(()=>G.arcade.prep);
  assert.equal((await ticks(100)).prep,duration); // pilot outside circle, link must wait
  await g.keyboard.down('a');await wait(h,()=>Wing.input===4);await ticks(20);
  await g.keyboard.up('a');await wait(h,()=>Wing.input===0);
  assert(await h.evaluate(()=>Math.hypot(G.arcade.drone.x-G.world.extract.x,G.arcade.drone.y-G.world.extract.y)<115));
  console.log('Outside circle held the link. Pilot returned with guest controls.');
  await h.evaluate(()=>{const d=G.arcade.drone;const a=spawnAlien('skitter',d.x+31,d.y,true,true);a.emerge=0;});
  await g.keyboard.down('Space');await wait(h,()=>Wing.input===16);await ticks(24);
  await g.keyboard.up('Space');
  assert(await h.evaluate(()=>G.arcade.drone.heat>0&&G.arcade.drone.hp<100));
  await g.keyboard.press('Escape');await wait(h,()=>!Wing.online());
  await ticks(60);await join();await wait(g,()=>G.state==='wing');
  await h.evaluate(()=>{G.player.inv=0;hurtPlayer(10000);});
  await ticks(10);
  await wait(g,()=>Wing.snapshot.pilot.dead&&Wing.snapshot.lives===1);
  // The safety search may land the replacement outside the ring. Walk back
  // towards its centre, then exercise the entire link clock without a skip.
  await ticks(430,true);
  const returnToPad=await h.evaluate(()=>{
    const p=G.player,e=G.world.extract;
    return {dx:p.x-e.x,dy:p.y-e.y,prep:G.arcade.prep,droneHP:G.arcade.drone.hp};
  });
  console.log('Return to link',returnToPad);
  for(const [delta,lo,hi] of [[returnToPad.dx,'a','d'],[returnToPad.dy,'w','s']]){
    if(Math.abs(delta)<35)continue;
    const key=delta>0?lo:hi;
    await h.keyboard.down(key);await ticks(Math.ceil(Math.abs(delta)*60/165),true);await h.keyboard.up(key);
  }
  const linked=await ticks(645,true);
  assert.equal(linked.prep,0);
  await wait(g,()=>Wing.snapshot.prep===0&&Wing.snapshot.extract>0);
  const agreement=async()=>{
    const state=()=>{const a=Wing.snapshot;return a?[a.pilot.hp,a.lives,a.prep,a.extract,a.enemies.length,a.kills,a.result,a.final?.score]:
      [G.player.hp,G.lives,G.arcade.prep,G.extractT,G.aliens.filter(x=>x.hp>0).length,G.kills,G.result,G.arcade.final?.score];};
    await g.waitForTimeout(250);assert.deepEqual(await g.evaluate(state),await h.evaluate(state));
  };
  await agreement();await shot(g,'wing');
  const team=await ticks(4500,true);assert(team.win);
  await wait(g,()=>Wing.snapshot?.final?.win);await agreement();
  await btn(h,'padExit');await wait(g,()=>G.state==='menu');assert.equal(await personal(),profile);
  console.log('Team · 2 clients, motion, fire, damage, one reserve, disconnect, rejoin, objective, extraction, score agreement OK',team);
  await h.evaluate(()=>{G.wantTut=false;deploy();});
  assert(await h.evaluate(()=>!G.arcade&&G.phase==='obj'&&G.world.terminals.length===3&&G.lives===G.diff.lives));
  console.log('Normal deployment restored.');
  await h.evaluate(()=>{SAVE.xp=819;saveGame();});
  assert(await g.evaluate(()=>{SAVE.sound=!SAVE.sound;saveGame();return saveFailed && !!$('profileConflict') &&
    JSON.parse(localStorage.getItem(SAVE_KEY)).xp===819;}));
  console.log('Stale second window prevented from overwriting host progress.');
}finally{await close();}
