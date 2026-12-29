// Isolated fixtures for logistics, encounter transitions and faction counters.
// node tests/balance.mjs [screenshot-directory]
import { game } from './harness.mjs';
import { mkdir } from 'node:fs/promises';
const { page,close }=await game({freeze:true,seed:20261214});
const out=process.argv[2];
async function capture(file) {
  if (!out) return;
  await mkdir(out,{recursive:true});
  await page.evaluate(()=>{updateHUD(STEP);for(let i=0;i<4;i++)draw(STEP);});
  await page.waitForTimeout(200);
  await page.screenshot({path:out+'/'+file+'.jpg',quality:87});
}
try {
  await page.evaluate(()=>{
    window.checkField=(condition,text)=>{ if(!condition)throw Error(text); };
    window.stageField=(level=1,faction='bugs')=>{
      window.__faction=faction;
      Object.assign(SAVE,sanitizeSave({level,best:level,difficulty:1,sound:false,tutDone:true}));
      startMission(level); G.state='play'; G.intro=null; G.player.dropT=0; G.player.inv=0;
      G.t=1; G.shake=0; GUIDE.end(); HUD.reset(); hideScreen(); $('hud').classList.remove('hidden');
      G.aliens.length=0;G.patrols.length=0;buildAlienGrid();
      mouse.sx=VW*.7;mouse.sy=VH*.57;
      return G.player;
    };
    const p=stageField();
    const w=G.world;
    checkField(reinforceTime()===135 && callinCd(CALLIN_BY_ID.resupply)===63,'starter budgets');
    checkField(DIFFS.every((d,i)=>d.callWindup===3&&d.heavy>0&&(!i||d.pay>=DIFFS[i-1].pay&&d.xp>DIFFS[i-1].xp&&d.heavy>DIFFS[i-1].heavy)),'difficulty progression');
    p.weapons[0].mags=0; p.weapons[1]=makeWeapon('mg');
    p.weapons[1].mags=p.weapons[1].def.maxMags+1;
    p.nades=0;p.stims=0;
    const pack=makePack('dog');p.pack=pack;pack.ammo=0;
    const c=w.caches[0];c.x=p.x+30;c.y=p.y-5;
    const q=cacheContents(p,w);
    checkField(q.ammo===4 && q.nades===2 && q.stims===2 && q.dog===100 && !q.samples,'empty inventory preview');
    w.hazard='heat';const low=cacheContents(p,w);
    checkField(low.ammo===2 && low.nades===1 && low.stims===1 && low.dog===50 && supplyBrief(w).includes('HALF STOCK'),'heat shortage');
    w.hazard=null;
  });
  await capture('supply');
  await page.evaluate(()=>{
    const w=G.world,p=G.player, c=w.caches[0];
    const q=cacheContents(p,w);interact();openCache(c);
    checkField(c.open&&p.weapons[0].mags===q.ammo&&p.nades===q.nades&&p.stims===q.stims&&p.pack.ammo===q.dog,'preview matches, no duplication');
    checkField(p.weapons[1].mags===p.weapons[1].def.maxMags+1,'cache preserved engineering extra');
    const pod={x:p.x,y:p.y,kind:'supply',landed:true,life:0};
    G.pods.push(pod);updatePods(STEP);
    checkField(pod.used && p.weapons[0].mags===10 && p.stims===maxStims() && p.nades===maxNades(),'full resupply');
    const spare={...pod,used:false};G.pods.push(spare);updatePods(STEP);
    checkField(!spare.used,'pod waits while full');
    checkField(cacheContents(p,w).samples===2,'full cache gives samples');
    openCache(w.caches[1]);openCache(w.caches[1]);checkField(G.carried.c===2,'samples once only');
    p.weapons[0].mags--;p.stims--;
    const quote=cacheContents(p,w);checkField(quote.ammo===1&&quote.stims===1&&!quote.dog&&!quote.nades,'partial quote clamped');
    G.clock=MISSION_LIMIT-STEP/2;G.lives--;G.reinfT=134.99;updateClock(STEP);updateReinforce(STEP);
    checkField(G.departed&&!callinReady(CALLIN_BY_ID.resupply)&&G.lives===G.maxLives-1,'no supply or lives after departure');
    updatePods(STEP);checkField(spare.used && p.stims===maxStims(),'old pod still accessible');
    p.nades--;openCache(w.caches[2]);checkField(p.nades===maxNades(),'ground cache after departure');
    G.phase='exfil';Object.assign(p,w.extract.term);checkField(callinReady(CALLIN_BY_ID.extract),'extraction exception');
    const s=stageField();s.pack=makePack('supplypack');s.pack.charges=0;s.stims=0;
    usePack();checkField(!s.stims && !s.pack.charges,'empty pack');
    s.pack.charges=1;s.weapons[1]=makeWeapon('mg');s.weapons[1].mags=4;usePack();
    checkField(s.stims===1 && s.weapons[1].mags===4 && !s.pack.charges,'pack preserves bonus');
  });
  console.log('Supply quotes, partial and empty inventories, upgrades, departure and boarding access passed');
  await page.evaluate(()=>{
    const p=stageField();
    const a=spawnAlien('skitter',p.x+130,p.y,false);
    a.emerge=0;a.patrol={wx:a.x+200,wy:a.y+80,members:[a]};a.offX=a.offY=0;
    pingAt(a.x,a.y,a);
    const tag=PING.tags[0];checkField(!reconTrack(tag),'normal tag');
    p.sneak=true;
    checkField(reconTrack(tag).count===1 && reconTrack(tag).x>a.x,'recon heading');
    a.inspectT=2;checkField(!reconTrack(tag),'unreliable route hidden');
    a.inspectT=0;
  });
  await capture('recon');
  const mix=await page.evaluate(()=>{
    pingStep(11);checkField(!PING.tags.length,'recon expiration');
    const out=[];
    for(const f of ['bugs','tithe']){
      const p=stageField(1,f), pat={members:[],wx:p.x,wy:p.y};
      if(f==='tithe') for(let level=1;level<=21;level++)checkField(!['alpha','demo'].includes(mainFor(level)),'no Brood targets on Tithe missions');
      for(const sign of [-1,1]){
        const a=spawnAlien(f==='tithe'?'bailiff':'skitter',p.x+250,p.y+sign*35,true);
        Object.assign(a,{emerge:0,atkT:0,patrol:pat,offX:sign*20,offY:0,ang:Math.PI});
        pat.members.push(a);
      }
      buildAlienGrid();
      for(let i=0;i<60;i++){
        G.time+=STEP;buildAlienGrid();updateAliens(STEP);
        if(!i&&f==='tithe')checkField(pat.members.filter(a=>a.state===1).length===1,'one firing rank at a time');
      }
      const dist=pat.members.reduce((sum,a)=>sum+Math.hypot(a.x-p.x,a.y-p.y),0)/2;
      const bolts=BULLETS.filter(b=>b.on&&isBolt(b)).length;
      out.push([f,Math.round(dist),bolts]);
      if(f==='bugs')checkField(dist<180&&!bolts&&G.world.nests.every(n=>!n.fab),'Brood closes');
      else checkField(dist>230&&bolts&&G.world.nests.every(n=>n.fab),'Tithe standoff');
    }
    checkField(!CODA_ON,'Coda off by default');
    window.__faction='coda';checkField(factionFor(6)==='bugs','default switch prevents overrides');
    CODA_ON=true;
    const p=stageField(5,'coda'), v=spawnAlien('brute',p.x+185,p.y,true), f=spawnAlien('hunter',p.x+165,p.y,true);
    for(let level=1;level<=21;level++)checkField(!['alpha','demo','evac'].includes(mainFor(level)),'Coda-compatible objectives');
    checkField(v.type==='vigil'&&f.type==='flicker'&&G.world.nests.every(n=>n.spire),'Coda substitutions');
    const hp=v.hp;damageAlien(v,1000,1,0,false,3);
    checkField(!v.shp && v.hp===hp,'Coda shield absorbs overflow');
    updateCoda(f,STEP,p,-165,0,165,true);
    checkField(f.state===1&&freeSpot(f.tx,f.ty,f.r),'blink marker is clear');
    const tx=f.tx,ty=f.ty;
    for(let i=0;i<31;i++)updateCoda(f,STEP,p,-165,0,165,true);
    checkField(f.state===2&&f.x===tx&&f.y===ty,'announced blink landing');
    buildAlienGrid();stunArea(f.x,f.y,65,1,1,1);
    checkField(f.stun>0&&!f.state,'stun interrupts lunge');
    codaRift(p.x+300,p.y,10);
    for(let i=0;i<265;i++){buildAlienGrid();updateCodas(STEP);}
    checkField(v.shp>0&&G.aliens.length>2&&G.aliens.every(a=>a.d.coda),'shield regen and rift spawns');
    CODA_ON=false;stageField(1,'bugs');
    checkField(!G.codaRifts.length&&!G.machDrops.length&&!G.machRockets.length&&!PING.tags.length&&!G.alpha,'faction cleanup');
    return out;
  });
  console.log('Patrol recon, same-map distance and bolts, Coda and cleanup',mix);
  await page.evaluate(()=>{
    const p=stageField(5),a=G.alpha;
    checkField(a&&G.world.main==='alpha','Cantor seed');
    G.aliens.push(a);
    Object.assign(a,{aggro:true,patrol:null,x:p.x+180,y:p.y,ang:Math.PI,los:true,lastX:p.x,lastY:p.y,stT:0,losT:.3});
    G.alphaSeen=true;const B=a.boss,start=window.startCantor=id=>{a.state=CANTOR.busy;bossStart(B,BOSS_ATK.cantor.find(q=>q.id===id),p,Math.hypot(p.x-a.x,p.y-a.y));};
    const step=window.stepAlpha=n=>{for(let i=0;i<n;i++){G.t+=STEP;G.time+=STEP;buildAlienGrid();updateAliens(STEP);updateObjectives(STEP,true);}};
    step(1);start('charge');step(4);
    checkField(BOSS_Z.length===1&&BOSS_Z[0].k==='lane'&&a.chx<0&&p.hp===100,'charge warning');
  });
  await capture('charge');
  await page.evaluate(()=>{
    const p=G.player,a=G.alpha;
    const B=a.boss,step=stepAlpha;
    for(let i=0;i<200&&!a.open;i++)step(1);
    checkField(p.hp<100&&a.open&&a.state===CANTOR.open,'dash connects then leaves it winded');
    const hp=a.hp;
    const kind=damageAlien(a,10,1,0,false,1);
    checkField(kind==='crit'&&hp-a.hp===20&&armorFrom(a,p.x,p.y)===0,'double damage from front while venting');
    a.hp=a.max*.49;updateObjectives(STEP,true);
    checkField(a.roared&&B.phase===2,'phase transition');
    step(110);p.hp=100;p.ragT=0;G.aliens.length=1;
    Object.assign(a,{x:p.x+200,y:p.y,ang:Math.PI});
    bossStop(B);BOSS_Z.length=0;B.n=3;startCantor('echo');step(3);
    const marks=BOSS_Z.filter(z=>z.k==='disc');checkField(marks.length===2,'second phase marks in pairs');
    const marked=marks[0].x;
    p.x-=130;p.y+=130;step(10);checkField(marks[0].x===marked,'fixed warning');
  });
  await capture('resonance');
  await page.evaluate(()=>{
    const p=G.player,a=G.alpha,hp=p.hp;stepAlpha(52);
    checkField(p.hp===hp,'moved clear of the first pair');
    const count=G.world.samples.length;
    damageAlien(a,a.hp+1,1,0);updateObjectives(STEP,true);alphaDown(a);
    checkField(G.world.alphaDead&&G.world.samples.length===count+3&&G.radarT>44&&G.bonus.nuke===1,'one reward');
    startMission(5);
    checkField(G.alpha!==a&&G.alpha.hp===G.alpha.max&&G.miniBoss===G.alpha.boss&&!BOSS_Z.length&&!G.alpha.open&&!G.alpha.roared&&!G.bonus.nuke&&!G.radarT,'clean retry');
  });
  console.log('Cantor charge, open core, second phase, dodge, rewards and retry passed');
  const jumps = await page.evaluate(()=>{
    const before={level:G.level, faction:G.faction, diff:G.diff}, random=Math.random, jumps=[], mix=specialMix;
    specialMix=()=>{}; // the planned special enemies differ per mission on purpose (SPECIAL_PLAN); this checks the regular mix under them
    try {
      for(const faction of ['bugs','tithe'])for(const diff of DIFFS){
        G.diff=diff;G.faction=faction;
        let max=0,at=0,previous=null;
        for(let level=1;level<=SCALE_CAP+2;level++){
          G.level=level;
          let heavy=0;
          // Equally spaced quantiles isolate the tables from procedural map variance.
          let i;Math.random=()=>(i+.5)/10000;
          for(i=0;i<10000;i++){
            const type=alienType();
            if(type==='spewer'||tdHeavy({type,d:ALIENS[type]}))heavy++;
          }
          if(previous!==null&&heavy-previous>max){max=heavy-previous;at=level;}
          if(level>SCALE_CAP)checkField(heavy===previous,'composition beyond scale cap');
          previous=heavy;
        }
        checkField(max<700,'adjacent planets added seven or more percentage points of heavies');
        jumps.push([faction,diff.name,at,max/100]);
      }
      return jumps;
    } finally {Math.random=random;specialMix=mix;Object.assign(G,before);}
  });
  console.log('Largest adjacent planet jumps in heavy share [faction, tier, level, percentage points]',jumps);
} finally {await close();}
