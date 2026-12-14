// Fixed-step, seeded full mission simulation. Use with both builds (root defaults to this directory's parent).
// GAME_ROOT=../original node tests/field.mjs >before.jsonl
// No edits to player, enemy, objective, ammo, timer or extraction state. The driver reads
// positions and codes directly and invokes game inputs at machine speed. No render/audio loop.
import { game } from './harness.mjs';
const { page, close } = await game({ freeze:true, root:process.env.GAME_ROOT || '.' });
function field(config) {
  const {level, difficulty, faction, seed, quiet, veteran, mods, limit} = config;
  window.__faction = faction;
  const random = Math.random;
  Math.random = mulberry32(seed);
  Object.assign(SAVE, sanitizeSave({
    level, best:level, difficulty, mods, tutDone:true, sound:false, loadout:DEFAULT_LOADOUT.slice(),
    ...(veteran ? {primary:'dmr', unlocked: START_UNLOCKED.concat('dmr','revolver'), sidearm:'revolver',
                   ship:{armory:2,logistics:1,scramblers:1}} : {})
  }));
  clearKeys();
  G.t = 0; G.daily = false; G.intro = null; G.wantTut = false;
  HUD.reset(); startMission(level); G.state='play'; input.active=true; G.started=true;
  const w=G.world, dt=1/60, Q = {ammo:0, nades:0, stims:0, resupply:0, caches:0, heavies:0, calls:0, engaged:0, spotted:null, objective:null};
  const seen=new Set(), engaged=new Set(), stages = {};
  let drag=null, dragT=0, last=null, sidestep=0, turn=1, tNext=0, retreat=null, focus=null, why='';
  const dist=(p,q)=>Math.hypot(q.x-p.x,q.y-p.y);
  const nearest=(p,list)=>list.reduce((best,q)=>!best||dist(p,q)<dist(p,best)?q:best,null);
  function aim(q,lead=0) {
    mouse.sx=clamp(VW/2+(q.x+(q.vx||0)*lead-G.cam.x)*SCALE,0,VW);
    mouse.sy=clamp(VH/2+(q.y+(q.vy||0)*lead-G.cam.y)*SCALE,0,VH);
  }
  function launch(id,q) {
    const c=CALLIN_BY_ID[id];
    if(!G.active.includes(c)||!callinReady(c)||G.time<tNext)return false;
    aim(q);
    openMenu();
    for (const ch of c.code) menuArrow(ch);
    if(CM.ready)throwBeacon();
    if(CM.ready)cancelReady();
    closeMenu(); tNext=G.time+0.45;
    if(id==='resupply')Q.resupply++;
    return true;
  }
  function goal(p) {
    if(G.phase==='exfil') {
      const e=w.extract;
      if(G.shuttle?.state==='wait')return ['board',{x:e.x-79,y:e.y},5];
      if(G.extractT<0&&!G.shuttle)return ['call',e.term,15];
      return ['hold',{x:e.x-60,y:e.y+50},40];
    }
    if(!mainDone()){
      if(w.main==='uplink') {
        const t=w.terminals.find(t=>!t.done&&t.inside)||nearest(p,w.terminals.filter(t=>!t.done));
        return [t.unlocked?'upload':'uplink',t,t.unlocked?t.r*0.5:30];
      }
      if(w.main==='cells') {
        if(carrying()||w.gen.cells===3)return ['relay',w.gen,40];
        return ['cell',nearest(p,w.cells.filter(c=>!c.delivered)),7];
      }
      if(w.main==='alpha')return G.alphaSeen?['cantor',G.alpha,210]:['track',G.alphaPing||w.den,20];
      if(w.main==='evac') {
        const E=w.evac;
        if(!E.unlocked)return ['console',E.con,15];
        const c=nearest(E.pad,E.cols.filter(c=>c.st==='run'));
        return ['escort',c?E.path[c.wp]||E.pad:E.path[0],65];
      }
      if(w.main==='demo'){
        const h=w.heart,c=G.charge;
        if(c?.armed) {
          if(!retreat){const a=Math.atan2(p.y-c.y,p.x-c.x),r=SUNDER_R+200;
            retreat={x:c.x+r*Math.cos(a),y:c.y+r*Math.sin(a)};}
          return ['escape',retreat,35];
        }
        return c?['arm',c,18]:['sunder',h,205];
      }
    }
    if(w.tower&&!w.tower.dead&&dist(p,w.tower)<500)return ['tower',w.tower,210];
    const h=nearest(p,w.nests.filter(n=>!n.dead).flatMap(n=>n.holes.filter(h=>!h.dead)));
    return h?['nest',h,220]:['wait',w.extract,60];
  }
  function think(tick){
    const p=G.player;
    for(const k in keys)keys[k]=false;
    mouse.down=mouse.consumed=false;
    if(p.dead||p.dropT>0||G.result)return;
    let [stage,q,keep]=goal(p), d=dist(p,q);
    why=stage;
    stages[stage]=(stages[stage]||0)+1;
    if(p.hp<52&&p.healT<=0&&p.stims){useStim();Q.stims++;}
    if((stage==='uplink'&&q.inside||['arm','console'].includes(stage)&&d<44)&&!G.termPanel)interact();
    if(G.termPanel){for(const c of G.termPanel.t.code)termArrow(c);}
    if(stage==='call'&&inExtractZone())launch('extract',p);
    if(stage==='sunder'&&d<270)launch('sunder',q);
    const defend=['upload','escort','hold','cantor','relay'].includes(stage);
    if(defend&&d<330)launch('sentry',{x:p.x+65,y:p.y});
    if((stage==='nest'||stage==='tower')&&d<299&&d>100&&G.time>=tNext){
      if(launch('precision',q))tNext=G.time+1.55;
      else if(p.nades){aim(q);throwGrenade();Q.nades++;tNext=G.time+1.1;}
      else if(launch('strafe',q))tNext=G.time+1.5;
    }
    if(stage!=='escape'&&stage!=='board'&&(p.nades===0||p.stims<2||p.weapons[0].mags<=1)){
      if(!drag||G.time>dragT){
        drag={x:p.x+55,y:p.y};
        if(launch('resupply',drag))dragT=G.time+5;
        else drag=null;
      }
      if(drag){q=G.pods.find(pod=>pod.kind==='supply'&&!pod.used&&dist(drag,pod)<80)||drag;keep=15;d=dist(p,q);}
    }
    if(!carrying()&&w.caches.some(c=>!c.open&&dist(p,c)<38))interact();
    let score=Infinity,foe=null;
    const gun=curWeapon();
    for(const a of G.aliens) {
      if(!seen.has(a)){seen.add(a);if(tdHeavy(a)||a.type==='spewer')Q.heavies++;}
      if(a.aggro)engaged.add(a);
      if(a.hp<=0||a.under||a.emerge>0||a.stalk&&!stalkerSeen(a))continue;
      const dd=dist(p,a);
      if(dd>460||quiet&&!a.alpha&&!a.aggro&&dd>60)continue;
      const priority=dd*(a.calling>0?0.08:a.aggro?1:1.5)*(armorFrom(a,p.x,p.y)>gun.def.pen?4:1);
      if(priority<score&&lineOfSight(p.x,p.y,a.x,a.y)){foe=a;score=priority;}
    }
    if(G.calls.caller&&focus!==G.calls.caller){focus=G.calls.caller;Q.calls++;}
    if(!G.calls.caller)focus=null;
    if(foe&&stage!=='escape'){
      const fd=dist(p,foe);
      if(stage!=='nest'&&stage!=='tower'&&stage!=='escort'&&fd>170&&fd<345&&(foe.alpha||tdHeavy(foe)))launch('precision',foe);
      aim(foe,fd/gun.def.speed*0.75);
      if(fd<42)meleeAttack();
      mouse.down=(!carrying()||gun.def.oneHand)&&armorFrom(foe,p.x,p.y)<=gun.def.pen;
    } else if(stage==='tower'){aim(q);mouse.down=true;}
    else {aim(q);if(gun.ammo<gun.def.mag*0.29&&gun.mags>0)startReload();}
    let x=0,y=0;
    if(d>keep){x=(q.x-p.x)/d;y=(q.y-p.y)/d;}
    else if(['nest','tower','cantor'].includes(stage)&&d<145){x=(p.x-q.x)/(d||1);y=(p.y-q.y)/(d||1);}
    if((stage==='hold'||stage==='cantor'||stage==='upload')&&foe&&dist(p,foe)<105){
      const r=dist(p,foe)||1;
      x-=(foe.x-p.x)/r*1.1;y-=(foe.y-p.y)/r*1.1;
    }
    if(tick%30===0){
      if(last&&(x||y)&&dist(p,last)<21&&sidestep<=0){turn=Math.random()<0.5?1:-1;sidestep=0.72;}
      last={x:p.x,y:p.y};
    }
    if(sidestep>0){sidestep-=dt;[x,y]=[-y*turn+x*0.16,x*turn+y*0.16];}
    keys.KeyW=y<-.30;keys.KeyS=y>.30;keys.KeyA=x<-.30;keys.KeyD=x>.30;
    keys.AltLeft=quiet&&!foe&&stage!=='escape'&&G.phase==='obj'&&G.aliens.some(a=>a.hp>0&&dist(p,a)<380);
    keys.ShiftLeft=(stage==='escape'||!foe&&d>250)&&!carrying()&&p.stam>0.2&&!keys.AltLeft;
  }
  for(let tick=0;tick<60*limit&&G.state==='play';tick++){
    think(tick);
    const p=G.player, gun=curWeapon(), ammo=gun.ammo;
    G.t+=dt; updateZoom(dt);buildAlienGrid();updatePlayer(dt);updateAliens(dt);buildAlienGrid();
    updateBullets(dt);updateCallins(dt);updateEffects(dt);updateMission(dt);
    Q.ammo+=Math.max(0,ammo-gun.ammo);
    const m=screenToWorld(mouse.sx,mouse.sy),k=1-Math.exp(-dt*6);
    G.cam.x=lerp(G.cam.x,p.x+(m.x-p.x)*.18,k);
    G.cam.y=lerp(G.cam.y,p.y+(m.y-p.y)*.18,k);
    if(G.detected&&Q.spotted==null)Q.spotted=Math.round(G.clock);
    if(mainDone()&&Q.objective==null)Q.objective=Math.round(G.clock);
  }
  Q.engaged=engaged.size;Q.caches=w.caches.filter(c=>c.open).length;
  Math.random=random;
  return {...config,main:w.main,result:G.result||'timeout',clock:Math.round(G.clock),...Q,
    cancelled:G.interruptions,completed:G.calls.used,deaths:G.deaths,kills:G.kills,
    xp:G.result?G.xpGain:null,stage:why,seconds:Object.fromEntries(Object.entries(stages).map(([k,v])=>[k,Math.round(v/60)]))};
}
try {
  const scenarios=[];
  for (const faction of ['bugs','tithe']) {
    // Retain the same seeds when the candidate build adds another mission.
    for (const level of faction==='bugs'?[1,8,5,2,3]:[1,3,2]) {
      for(const difficulty of [0,1,2,3]){
        scenarios.push({level,faction,difficulty,seed:14000+level,quiet:false,veteran:false,mods:[]});
      }
    }
    for(const style of [{quiet:true},{veteran:true},{mods:['swarm','frenzy']}]){
      scenarios.push({level:1,faction,difficulty:1,seed:14001,quiet:false,veteran:false,mods:[],...style});
    }
  }
  scenarios.push({ level:5, faction:'bugs', difficulty:1, seed:14005, quiet:false, veteran:true, mods:[] });
  scenarios.push({ level:1, faction:'bugs', difficulty:3, seed:14001, quiet:false, veteran:false, mods:['swarm','glass','frenzy','slow'] });
  for(const [i,c] of scenarios.entries()){
    if(process.argv.length>2&&!process.argv.slice(2).includes(String(i)))continue;
    console.log(JSON.stringify({i,...await page.evaluate(field,{...c,limit:+(process.env.LIMIT||540)})}));
  }
}finally{await close();}
