// G05, G06, G20, G22, G23. Fixed-step scripted tests, not an unaided
// playthrough. Objective fixtures remove opponents, move the player directly
// and enter real codes. Defense runs every tick with invulnerability enabled.
import {game} from './harness.mjs';
import {missionPaths} from './mission-paths.mjs';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const {page,close}=await game({freeze:true,seed:73});
try {
  for (const faction of [null, 'bugs','tithe']) {
    const r=await page.evaluate(missionPaths,{faction,to: Number(process.env.PATH_LEVELS || 40)});
    console.log('Paths',faction||'natural',r.checks,r.types); assert.deepEqual(r.bad,[]);
  }
  await page.evaluate(()=>{
    GUIDE.end(); hideScreen(); $('hud').classList.remove('hidden');
    SAVE.graphics=graphicsPreset('Low');applyGraphics();SAVE.difficulty=1; SAVE.mods=[]; SAVE.sound=false; G.daily=false; G.wantTut=false;
    window.loadMap=(level,faction=null,clear=true)=>{
      Math.random=mulberry32(level*71+73);
      window.__faction=faction;
      clearKeys(); HUD.reset(); startMission(level); G.state='play'; G.intro=null; G.player.dropT=0;
      G.hz=null; G.t=0;
      if(clear) G.aliens.length=G.patrols.length=0;
      buildAlienGrid(); navBegin(); return G.world;
    };
    window.moveToPoint=o=>{__g.tp(o.x,o.y); G.cam.x=o.x; G.cam.y=o.y;};
    window.enterCode=o=>{ moveToPoint(o); interact(); if (!G.termPanel) throw new Error('No panel at '+o.head); for(const dir of o.code) termArrow(dir); };
    window.checkpoint=(ok,name)=>{if(!ok) throw new Error(name);};
  });
  console.log('Objectives',await page.evaluate(()=>{
    let w=loadMap(1), p=G.player, t=w.terminals[0];
    moveToPoint(t); updateMission(STEP); enterCode(t); updateMission(STEP);
    const progress=t.progress; moveToPoint(w.start); updateMission(STEP);
    checkpoint(t.progress===progress && !G.termPanel && mainCards((...x)=>x.join(' '),()=> '').includes('RETURN TO THE UPLINK'),'uplink pauses');
    moveToPoint(t); updateMission(STEP); checkpoint(t.progress>progress,'uplink resumes');
    w=loadMap(8); p=G.player;
    const cell=w.cells[0]; moveToPoint(cell); updateObjectives(STEP);
    checkpoint(cell.carried,'core pickup');
    moveToPoint({x:-250,y:w.H+200});dropCarried(p,true);
    checkpoint(cell.dropped && missionClear(w,cell.x,cell.y,16),'edge drop recovery');
    Object.assign(cell,{x:w.rocks[0].x,y:w.rocks[0].y});
    checkCoreDrops(w,1.1);
    checkpoint(missionClear(w,cell.x,cell.y,16)&&objPoints().some(q=>q[3]==='RECOVER CORE'),'blocked core recovery');
    for (const c of w.cells) { c.cool=0;moveToPoint(c); updateObjectives(STEP); moveToPoint(w.gen);updateObjectives(STEP); }
    const spin=w.gen.spin;moveToPoint(w.start);updateObjectives(STEP);
    checkpoint(w.gen.cells===3 && spin>0 && w.gen.spin===spin && !w.gen.inside,'relay pause');
    moveToPoint(w.gen);updateObjectives(STEP);checkpoint(w.gen.spin>spin,'relay resumes');
    w=loadMap(5,null,false);p=G.player;
    moveToPoint({x:G.alpha.x-100,y:G.alpha.y});updateObjectives(STEP);
    moveToPoint(w.start);updateObjectives(STEP);
    checkpoint(G.alphaLost && G.alphaPing && objPoints().some(q=>q[5]==='ping'),'Cantor reacquisition');
    // Levels alternate between the two fronts (04f campPath): 2 is the Tithe's evacuation, 27 one of the Swarm's, 3 the brood heart.
    const rescue=level=>{
      w=loadMap(level);p=G.player;const E=w.evac;
      checkpoint(E,'level '+level+' is an evacuation');
      E.dead=1;checkpoint(!missionClear(w,E.x,E.y,18),'shelter wall after casualty');E.dead=0;
      for(const n of w.nests)n.dead=true;
      enterCode({...E.con,code:E.code});
      moveToPoint(w.start);for(let i=0;i<180;i++) updateEvac(STEP,true);
      checkpoint(E.waiting && !E.group,'first group waits');
      moveToPoint(E.con);
      for(let i=0;i<4500 && !E.done;i++){navBegin(); updateEvac(STEP,true);}
      checkpoint(E.done && E.saved>=E.need,'unobstructed rescue '+E.saved);
      return {saved:E.saved, losses:E.dead};
    };
    const rescues=[2,27].map(rescue);
    w=loadMap(3);p=G.player; G.player.inv=100;
    const H=w.heart; moveToPoint({x:H.x+190,y:H.y}); updateZoom(1);
    mouse.sx=VW/2 - 190*SCALE;mouse.sy=VH/2;
    openMenu();for (const dir of SUNDER.code)menuArrow(dir);
    const target=beaconTarget(SUNDER);
    checkpoint(!target.reason && CM.ready===SUNDER,'legal Sunder '+target.reason);
    throwBeacon();
    for(let tick=0;tick<360 && !G.charge;tick++){buildAlienGrid();updateCallins(STEP);updateDemo(STEP,true);}
    const C=G.charge;
    checkpoint(C && C.reach && d2(C.x,C.y,target.x,target.y)<.01,'preview matches Sunder landing');
    enterCode(C); updateDemo(STEP,true); moveToPoint(w.start);
    for(let tick=0;tick<605;tick++){buildAlienGrid();updateDemo(STEP,true);}
    checkpoint(H.dead && !p.dead,'Sunder safe escape');
    w=loadMap(3); G.departed=true; updateDemo(STEP,true);
    checkpoint(G.result==='lose' && G.failWhy.includes('Sunder'),'unavailable charge cannot soft-lock the mission');
    return {rescues, visibleRelay:spin>0};
  }));
  for(const [level,faction] of [[7,'tithe'],[14,'bugs'],[28,'bugs']]){
    console.log('Sabotage',level,faction,await page.evaluate(({level,faction})=>{
      let w=loadMap(level,faction), s=w.sabotage, p=G.player, gate=w.gates[0], hub=s.hub;
      const trace =()=>lineOfSight(hub.x,hub.y,gate.x+gate.ca*40,gate.y+gate.sa*40);
      checkpoint(!trace() && navBlocked(gate.x,gate.y,13,false),'closed route');
      for (const side of [-1,1]){
        const edge={x:hub.x+gate.ca*55-side*gate.sa*110,y:hub.y+gate.sa*55+side*gate.ca*110};
        checkpoint(footRoutes(w)(edge,30).length>0,'flank '+side);
      }
      for(let i=0;i<4;i++)fireBullet(hub.x,hub.y,gate.a,1000,30,0,1,null,'#fff');
      for(let i=0;i<8;i++)updateBullets(STEP);
      checkpoint(gate.broken && trace() && !navBlocked(gate.x,gate.y,13,false),'live bullet breach');
      const n=G.msgs.length;damageGate(gate,150);
      checkpoint(G.msgs.length===n,'idempotent destruction');
      moveToPoint(w.start);draw(STEP); moveToPoint(hub); draw(STEP);
      checkpoint(trace() && gate.broken,'stream-out/in');
      G.noise=0;p.sprint=true;updateObjectives(STEP);checkpoint(G.noise===420,'noisy metal');
      p.sprint=false; G.noise=0;
      for(const o of s.nodes.slice(1)) { enterCode(o);updateObjectives(STEP); }
      updateObjectives(STEP);checkpoint(mainDone() && G.carried.r===1 && doneCount()===3,'silent payout');
      for(const n of w.nests) n.dead=true;checkObjectives();checkpoint(G.phase==='exfil','handoff');
      w=loadMap(level,faction);s=w.sabotage;
      checkpoint(!w.gates[0].broken && !mainDone(),'map reset');
      enterCode(s.hub);updateCircuit(w,STEP,true);moveToPoint(w.start);
      for(let i=0;i<5410;i++)updateCircuit(w,STEP,true);
      checkpoint(G.result==='lose' && !s.done && !G.carried.c,'override timeout');
      w=loadMap(level,faction);s=w.sabotage;enterCode(s.hub);
      for(let i=0;i<1450;i++)updateCircuit(w,STEP,true);
      checkpoint(mainDone() && G.carried.c===2 && !G.carried.r && !G.result,'override payout once');
      return 'quiet, loud, timeout, retry, two flanks, gate and streaming';
    },{level,faction}));
  }
  const timings=await page.evaluate(()=>{
    const times={};
    for(const [name,level,budget] of [['uplink',1,14],['relay',8,17],['shelter',27,7],['Sunder',3,9]]) {
      const w=loadMap(level,null,false), p=G.player, target=w.terminals[0] || w.gen || w.evac?.path[0] || w.heart;
      // Keep the soldier out of sight. Measure first entry into a radius
      // of 180 from an objective alarm using native patrols and live nests.
      p.inv=100;
      const dispatched=spawnGroup(target.x,target.y,6,budget);
      const assigned=G.aliens.filter(a=>a.rally);
      let first=null;
      for(let i=0;i<budget*60;i++){
        buildAlienGrid();updateAliens(STEP);
        if(assigned.some(a=>d2(a.x,a.y,target.x,target.y)<180**2)){first=+(i/60).toFixed(2);break;}
      }
      times[name]={dispatched,first,budget};
    }
    return times;
  });
  console.log('Normal defender arrival',timings);
  assert.ok(Object.values(timings).every(t=>t.dispatched>0 && t.first!==null));
  for(const scenario of ['clear','busy','late']){
    const r=await page.evaluate(scenario=>{
      const w=loadMap(1,scenario==='busy'?'tithe':'bugs',scenario!=='busy');
      const p=G.player,e=w.extract;
      __g.win(); p.inv=100; moveToPoint(e); updateZoom(1); draw(STEP); startExtraction();startExtraction();
      const n=G.aliens.length;
      const count=[0,0,0], seen=new Set(), times=[null,null,null], kinds=[new Set(),new Set(),new Set()];
      const bearings=[new Set(),new Set(),new Set()];
      // No other allied guns are present. Observe actual health changes.
      const damage=damageAlien;
      let heavy=null, max=0,shots=0,hits=0,kills=0;
      damageAlien=(a,...args)=>{
        const hp=a.hp, result=damage(a,...args);
        if(G.ally && hp>a.hp && hp>0){hits++;if(a.hp<=0)kills++;}
        return result;
      };
      for(let tick=0;tick<3780;tick++){
        if(scenario==='late' && tick===120) {moveToPoint(w.start);draw(STEP);}
        if(scenario==='late' && tick===3480) {moveToPoint(e);draw(STEP);}
        G.t+=STEP;updateZoom(STEP);buildAlienGrid();updatePlayer(STEP);updateAliens(STEP);
        buildAlienGrid();updateBullets(STEP);updateCallins(STEP);updateEffects(STEP);updateMission(STEP);
        max=Math.max(max,G.aliens.length);
        for(const a of G.aliens) if(a.push){
          const ix=a.push-1;
          if(!seen.has(a)) {
            checkpoint(!inView(a.x,a.y,0),'offscreen push '+a.push);
            const angle=Math.atan2(a.y-e.y,a.x-e.x);
            bearings[ix].add(['E','SE','S','SW','W','NW','N','NE'][(Math.round(8*angle/TAU)+8)%8]);
            seen.add(a);count[ix]++;kinds[ix].add(a.type);
          }
          if(d2(a.x,a.y,e.x,e.y)<330**2){
            if(times[ix]===null)times[ix]=+(tick*STEP).toFixed(2);
            if(a.push===3 && (a.type==='brute'||a.type==='assessor') && heavy===null)heavy=+(tick*STEP).toFixed(2);
          }
        }
      }
      checkpoint(G.shuttle?.state==='wait','shuttle landed');
      shots=G.shuttle.shots||0; const during=G.aliens.length; startExtraction();
      checkpoint(G.aliens.length===during && G.extractT<0,'no restart after landing');
      damageAlien=damage;
      moveToPoint({x:e.x-79,y:e.y});
      for(let i=0;i<35;i++) updateHeron(STEP);
      p.dead=true;updateHeron(STEP);p.dead=false;
      checkpoint(!G.result && G.shuttle.board===0,'death interrupts boarding');
      for(let i=0;i<65;i++) updateHeron(STEP);
      return {n,max,cap:2*G.maxAliens,count,times,heavy,shots,hits,kills,bearings:bearings.map(b=>[...b]),kinds:kinds.map(k=>[...k]),win:G.result==='win',expected:G.diff.extractWave};
    },scenario);
    console.log(scenario,r);
    assert.ok(r.win && r.max<=r.cap && r.count.every(n=>n===r.expected));
    assert.ok(r.times.every(t=>t!==null && t<60) && r.heavy!==null && r.heavy<60);
    assert.ok(r.shots>0 && r.hits>0 && r.kills>0);
    assert.ok(new Set(r.bearings.flat()).size>=3 && r.bearings[0].join()!==r.bearings[1].join()); // a wave comes from the one side the Heron calls out, and the side changes (06g-exits)
  }
  if(process.env.CAPTURE) {
    await mkdir('docs/missions',{recursive:true});
    for (const name of ['sabotage','routes','ramp']) {
      await page.evaluate(async name=>{
        const w=loadMap(name==='ramp'?1:7),p=G.player;
        G.t=4;w.hour=12;envStart();
        p.sprint=false;
        if(name==='ramp') {
          __g.win(); moveToPoint(w.extract); p.x-=104; p.y+=62;
          G.shuttle={x:w.extract.x,y:w.extract.y,h:0,state:'wait',t:7,board:0,ramp:1};
        } else if(name==='sabotage'){
          const g=w.gates[1];moveToPoint(w.sabotage.nodes[1]); p.x+=g.ca*169;p.y+=g.sa*169; p.ang=g.a+Math.PI;
          G.cam.x+=g.ca*60;G.cam.y+=g.sa*60;
        } else { keys.Tab=true; updateMission(STEP); }
        mouse.sx=VW*.54;mouse.sy=VH*.57;updateZoom(1);
        await new Promise(res=>paintLoadAll(paintBiomeOf(w),()=>{},15000).then(res));
        for(let i=0;i<12;i++){ AQ.deadline=performance.now()+150; updateHUD(STEP);draw(STEP); }
      },name);
      await page.waitForTimeout(400); // allow the objective panel to fade in
      await page.screenshot({path:'docs/missions/'+name+'.jpg',quality:90});
    }
  }
  console.log('Mission scenarios passed');
}finally{await close();}
