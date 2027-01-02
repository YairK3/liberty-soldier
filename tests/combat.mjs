// node tests/combat.mjs — scripted, fixed-seed combat and recovery fixtures.
// CAPTURE=1 writes the two preset comparisons and the dead screen to docs/combat.
import assert from 'node:assert/strict';
import { game } from './harness.mjs';
const fixture = await game({freeze:true, seed:31808, init:()=>{
  // Measure the actual WebAudio graph at the master, before Chrome mutes stdout.
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (out, ...args) {
    if (out instanceof AudioDestinationNode) {
      const meter = this.context.createAnalyser();
      meter.fftSize = 4096; connect.call(this, meter); window.meter = meter;
    }
    return connect.call(this, out, ...args);
  };
  const start = AudioBufferSourceNode.prototype.start;
  window.loopCount = 0;
  AudioBufferSourceNode.prototype.start = function (...args) {
    if (this.loop) window.loopCount++;
    return start.call(this, ...args);
  };
}});
const { page, close } = fixture;
const check = (r) => {
  for (const [label, pass] of Object.entries(r)) {
    assert.equal(pass,true,label); console.log('  ok  '+label);
  }
};
try {
  await page.evaluate(()=>{
    SAVE.sound=false; SAVE.difficulty=1; G.wantTut=false;
    deploy(); G.intro=null; G.zoom=1;
  });
  for (const preset of ['Low','High']) {
    const result = await page.evaluate(preset=>{
      SAVE.graphics=graphicsPreset(preset);
      SAVE.acc.flash=SAVE.acc.shake=0;
      applyGraphics();
      const real=window.__statHurt||(window.__statHurt=statHurt); window.HURT=[]; statHurt=(src,hp)=>{HURT.push({src,hp}); real(src,hp);};
      window.__faction='bugs'; startMission(1); G.state='play'; G.intro=null;
      G.aliens.length=0; G.patrols.length=0; G.t=G.time=20;
      const p=G.player, x=p.x, y=p.y, o={};
      p.dropT=0; p.inv=0;
      const place=(type,dx,dy,ang)=>Object.assign(spawnAlien(type,x+dx,y+dy,true,true), {ang,emerge:0});
      const brute=place('brute',145,-33,Math.PI);
      o.blocked=damageAlien(brute,22,100,0,false,1)==='bounce' && !brute.plateDamage && brute.cue==='bounce' && brute.hp===brute.max;
      const charger=place('charger',-172,55,0);
      o.plate=damageAlien(charger,charger.max*.46,-100,0,false,4)==='hit' && charger.broken && charger.cue==='broken';
      o.local=damageAlien(charger,22,-100,0,false,1)==='half' && ALIENS.charger.front===3;
      const rear=place('brute',140,105,0);
      o.weak=damageAlien(rear,14,100,0,false,1)==='crit' && rear.cue==='weak';
      const spitter=place('spitter',-40,-90,0);
      o.stagger=damageAlien(spitter,STAG.dmg+1,-100,0,false,2)==='hit' && spitter.stag>0 && spitter.cue==='stagger';
      const threat=place('hunter',-125,-65,0); threat.state=1; threat.chx=.94; threat.chy=.34;
      G.gas.push({x:x-220,y:y-55,r:55,life:7,max:10});
      G.fires.push({x:x+28,y:y+120,r:52,life:7,max:10});
      G.mines.push({x:x-68,y:y+68,arm:0,blink:0});
      fireBullet(x+69,y+26,Math.PI,500,10,1,1,null,'#c8ff3a');
      fireBullet(x-48,y+20,Math.PI,920,20,0,.9,null,'#ffe27a');
      blastFx(x+46,y+21,86); blastFx(x-86,y-36,75);
      G.booms.forEach(b=>{b.t=.15;});
      mouse.sx=VW/2+145*SCALE; mouse.sy=VH/2-33*SCALE;
      G.hitMark={kind:'bounce',t:.18};
      p.pack=makePack('shieldpack'); p.pack.sh=5;
      hurtPlayer(20,false,x+120,y-100,'Spitter acid');
      o.shield=p.pack.sh===0 && HURT.length===2 && HURT[0].hp===0 && HURT[1].hp>0 && HURT[1].src==='Spitter acid';
      updateHUD(1/60); draw(.016);
      o.overlay=SAVE.gfx===preset.toLowerCase() && !SAVE.sound;
      return o;
    },preset);
    console.log(preset); check(result);
    if (process.env.CAPTURE) await page.screenshot({path:'docs/combat/'+preset.toLowerCase()+'.jpg',quality:91});
  }

  check(await page.evaluate(()=>{
    const p=G.player, o={}; G.time+=1; G.t+=1;
    const gear=p.weapons[1]=makeWeapon('mg'); gear.ammo=31;
    G.carried={c:4,r:1}; p.inj={arm:true,leg:false};
    hurtPlayer(20,false,p.x-50,p.y,'Brute strike');
    G.time+=1; G.t+=1;
    G.termPanel={t:{},input:'U',err:0}; mouse.down=keys.KeyE=true;
    G.lives=1; G.blastSrc='your grenade'; buildAlienGrid(); explode(p.x,p.y,75,490,true); G.blastSrc=null;
    o.cause=p.dead && p.recap.self && p.recap.src==='your grenade' && G.ffDeaths===1;
    o.exactHP=Math.abs(HURT.reduce((sum,e)=>sum+e.hp,0)-100)<1e-6;
    o.controls=!G.termPanel && !keys.KeyE && !mouse.down;
    killPlayer();
    o.once=G.deaths===1 && G.lives===0 && G.pods.length===2 && G.sampleDrops.length===1 && G.sampleDrops[0].r===1;
    updateHUD(1/60); draw(.016);
    return o;
  }));
  if (process.env.CAPTURE) await page.screenshot({path:'docs/combat/dead.jpg',quality:91});
  check(await page.evaluate(()=>{
    SAVE.graphics=graphicsPreset('Low'); applyGraphics();
    const p=G.player;
    updateHUD(1/60); draw(.016);
    return {lowDead:SAVE.gfx==='low' && p.dead && p.recap.self && !SAVE.sound};
  }));
  if (process.env.CAPTURE) await page.screenshot({path:'docs/combat/dead-low.jpg',quality:91});

  check(await page.evaluate(()=>{
    const o={},p=G.player, x=p.x, y=p.y, dt=1/60;
    G.aliens.length=0;
    for(let i=0;i<22;i++) spawnAlien('hunter',x+35*Math.cos(i),y+35*Math.sin(i),true,true);
    const w=G.world, t=w.terminals[0]; t.unlocked=true; t.progress=.6;
    G.fires.push({x,y,r:160,life:7,max:10});
    G.phase="exfil"; G.extractT=G.extractMax=28;
    buildAlienGrid();
    for(let i=0;i<245 && p.dead;i++) updatePlayer(dt);
    o.reinforce=!p.dead && p.dropT>2.7 && !p.inj && !p.recap && !G.lastHit;
    o.safe=missionClear(w,p.x,p.y,17) && Math.hypot(p.x-x,p.y-y)>180;
    const before=p.x; keys.KeyD=true; updatePlayer(dt); keys.KeyD=false;
    o.steer=p.x>before;
    G.gas.push({x:p.x,y:p.y,r:45,life:8}); updatePlayer(dt);
    o.warning=p.landingWarning==='Gas'; G.gas.length=0;
    for(let i=0;i<175 && p.dropT>0;i++) updatePlayer(dt);
    hurtPlayer(15);
    o.protection=p.inv===1.5 && p.hp===100 && !p.reinforce;
    for(let i=0;i<89;i++) updatePlayer(dt);
    hurtPlayer(15); o.duration=p.hp===100;
    for(let i=0;i<2;i++) updatePlayer(dt); hurtPlayer(15);
    o.expires=p.hp<100;
    const pod=G.pods.find(q=>q.kind==='weapon'), gun=pod.weap, pack=G.pods.find(q=>q.kind==='pack').pack;
    p.x=pod.x; p.y=pod.y; updatePods(dt); updateMission(dt);
    pickUpWeapon(pod,0); updatePods(dt); updateMission(dt);
    o.recovery=G.pods.length===0 && p.weapons[1]===gun && gun.ammo===31 && p.pack===pack && G.carried.c===4 && G.carried.r===1 && G.sampleDrops.length===0;
    o.continuity=t.progress===.6 && G.extractT<28 && G.extractT>27;
    p.pack=null; hurtPlayer(500);
    o.final=G.result==='lose' && G.deaths===2 && G.failWhy==='Out of reinforcements';
    const beforeBank=SAVE.samples.c; endMission();
    o.salvage=G.salvage===2 && SAVE.samples.c===beforeBank+2;
    return o;
  }));

  check(await page.evaluate(()=>{
    const o={}; window.__faction='tithe'; startMission(4); G.state='play'; G.intro=null;
    const p=G.player;
    o.reset=!p.recap && !G.sampleDrops.length && !G.pods.length && !G.lastHit && !G.lastCause;
    p.dropT=0; G.aliens.length=0;
    const row=spawnAlien('assessor',p.x+120,p.y,true,true);
    row.ang=Math.PI;
    damageAlien(row,row.max*.46,100,0,false,4);
    o.machine=row.broken && row.front===1;
    const shot=fireBullet(p.x+20,p.y,Math.PI,550,999,1,1.4,null,BOLT_COL);
    shot.src='a Bailiff bolt'; buildAlienGrid(); updateBullets(.016);
    o.bolt=p.dead && p.recap.src==='a Bailiff bolt' && !p.recap.self && !G.ffDeaths;
    respawn(); G.shuttle={state:'wait',t:0,x:0,y:0,ramp:1,board:0}; p.x=G.world.extract.x-79;p.y=G.world.extract.y;
    updateHeron(1.1); o.noPodWin=G.shuttle.board===0 && !G.result;
    p.dropT=0; p.inv=0; G.clock=MISSION_LIMIT-.01; updateClock(.05); hurtPlayer(999,false,null,null,'Assessor strike');
    o.departed=G.departed && G.result==='lose' && p.recap && !p.recap.self && G.failWhy.includes('destroyer');
    startMission(1); G.state='play'; G.player.dropT=0; G.player.x=-340;
    G.carried={c:1,r:0}; G.player.weapons[1]=makeWeapon('rocket'); killPlayer();
    o.edge=G.pods.concat(G.sampleDrops).every(q=>missionClear(G.world,q.x,q.y,17));
    G.pods[0].x=-99; G.time+=1.5; updatePods(.016);
    o.repair=missionClear(G.world,G.pods[0].x,G.pods[0].y,17);
    startMission(1); G.state='play'; G.player.dropT=0;
    const u=G.player;
    u.weapons[0].ammo=8; const play=AU.play; let low=0; AU.play=function(n){if(n==='lowmag')low++; return play.apply(AU,arguments);}; mouse.down=true; updatePlayer(.016); mouse.down=false; AU.play=play;
    o.ammo=u.weapons[0].ammo===7 && low===1;
    G.time+=1; hurtPlayer(3,false,null,null,'a Bailiff bolt');
    G.time+=10; HURT.length=0; G.fires.push({x:u.x,y:u.y,r:55,life:9,max:9,src:'Tithe wreck fire'});
    for (let n=0;n<30;n++) {updateAreaEffects(1/60); G.time+=1/60;}
    o.chip=HURT.length>0 && HURT.every(h=>h.src==='Tithe wreck fire') && HURT.reduce((n,h)=>n+h.hp,0)>1;
    G.charge={x:u.x,y:u.y,armed:true};
    const q=COMBAT.landing(u);
    o.sunder=Math.hypot(q.x-u.x,q.y-u.y)>SUNDER_R+u.r;
    return o;
  }));

  // The defeat above opened the results screen, whose rows tick as they count up. Leave it the way a player does.
  await page.evaluate(()=>$('againBtn').click());
  await page.waitForFunction(()=>!$('resTerm') && !showResult.stop);
  // WebAudio tests look for gain actually reaching silence, measured peaks
  // and any increase in looping-source count on identical mission restarts.
  await page.evaluate(()=>{ SAVE.sound=true; SAVE.vol=SAVE.sfxVol=1; SAVE.musVol=0; AU.init(); });
  await page.mouse.click(640,360);
  const audio=await page.evaluate(async()=>{
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    const samples=new Float32Array(meter.fftSize);
    const peak=()=>{meter.getFloatTimeDomainData(samples);let max=0;for(const v of samples)max=Math.max(max,Math.abs(v));return max;};
    const wake=()=>{AU.update(1/60,false,false,0,false,{live:true,biome:'hive'});};
    const maxOver=async frames=>{let max=0;for(let i=0;i<frames;i++){await wait(24);max=Math.max(max,peak());}return max;};
    await AU.ctx.resume();
    startMission(1); G.state='play'; wake(); AU.play('lowmag');
    const quiet=await maxOver(8);
    AU.loop('fire'); wake();
    const first=window.loopCount;
    for (let n=0;n<4;n++){
      startMission(n+1); G.state='play'; AU.loop('fire'); wake(); await wait(32);
    }
    const repeated=window.loopCount;
    for(let i=0;i<20;i++){AU.play('boom'); AU.play('bigboom'); AU.play('bolt');}
    for(const s of ['bugcall','machinecall','codacall','fracture','landwarn']) AU.play(s);
    const crowd=await maxOver(12);
    SAVE.sound=false; AU.applyVol(true); wake(); await wait(460); const muted=peak();
    SAVE.sound=true; SAVE.sfxVol=0; AU.applyVol(true); wake(); await wait(360); AU.play('lowmag'); const effectsOff=await maxOver(6);
    SAVE.sfxVol=1; AU.applyVol(true); AU.play('barrage'); AU.loop('fire'); wake();
    await wait(70); G.state='pause'; wake(); await wait(680); const pause=peak();
    // Only what the last mission left ringing counts here: the new one's own drop pod, planet bed and game loop are held silent meanwhile.
    const live=AU.update, play=AU.play; AU.kit.amb.disconnect(); AU.play=()=>{}; startMission(1); G.state='play'; G.intro=null; G.player.dropT=0; live(1/60,false,false,0,false,{live:false}); AU.update=()=>{};
    await wait(470); const reset=peak(); AU.update=live; AU.play=play;
    return {quiet,crowd,muted,effectsOff,pause,reset,first,repeated};
  });
  console.log('WebAudio',audio);
  check({
    audible: audio.quiet>0 && audio.crowd>0, peak: Math.max(audio.quiet,audio.crowd)<1,
    muted: audio.muted<.001 && audio.effectsOff<.001, loops: audio.first===audio.repeated,
    pause:audio.pause<.003, reset: audio.reset<.003
  });
} finally { await close(); }
