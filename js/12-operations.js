/* Optional activities live behind one briefing button. Scripts register actions
   before boot. The modal goes away before a drill creates a new session. */
const OPS_ART = {
  range:'M22 3v10m0 18v10M3 22h10m18 0h10M6 22a16 16 0 1 0 32 0 16 16 0 1 0-32 0m11 0a5 5 0 1 0 10 0 5 5 0 1 0-10 0',
  lessons:'M22 12Q16 6 4 8v25q11-2 18 4 7-6 18-4V8q-12-2-18 4v25m-12-22 6 1m-6 6 6 1m12-7 6-1m-6 8 6-1',
  defense:'M22 4 38 10v12q0 11-16 18Q6 33 6 22V10ZM14 27l8-7 8 7m-16-7 8-7 8 7',
  duo:'M4 19h13l5 6 5-6h13l-6 10-12 6-12-6ZM22 5v10m-9-5 3 5m15-5-3 5',
  elite:'M22 2l5 13 14 1-11 9 3 14-11-8-11 8 3-14-11-9 14-1Z',
  war:'M5 22a17 17 0 1 0 34 0 17 17 0 1 0-34 0M22 5q-17 17 0 34 17-17 0-34M6 18h32M6 26h32',
  cape:'M14 6l8 4 8-4 7 30-15 4-15-4ZM14 6l-4 7 12 5 12-5-4-7m-13 11-2 12m12-12 2 12'
};
const OPS_HINTS = { grid: () => DLG.hint(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], 'Move', 'ArrowDown') + DLG.hint('1–9', 'Quick launch') + DLG.hint('Enter', 'Launch', 'Enter'), lobby: () => DLG.hint('Tab', 'Next field') + DLG.hint('Enter', 'Confirm', 'Enter') };
const OPS_GLYPH_DUO = '<path d="M2 9h7l3 3.5L15 9h7l-3.5 5.5L12 18l-6.5-3.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 2v5M7 4l1.5 3M17 4l-1.5 3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>';
function opsDialog(title, content, o = {}) {
  const dlg = document.createElement('dialog');
  dlg.className = 'ops-panel t-dlg t-brk' + (o.cls ? ' ' + o.cls : '');
  dlg.setAttribute('aria-labelledby','ops-title');
  dlg.innerHTML = DLG.head({ id: 'ops-title', title, sub: o.sub || 'Liberty Command', glyph: o.glyph || DLG_GLYPH.ops, close: 'Back', closeCls: 'ops-close', closeAria: 'Back to briefing' }) +
    '<div class="dlg-body">' + content + '</div>' + DLG.foot((o.hints || OPS_HINTS.lobby)(), o.actions);
  document.body.append(dlg);
  dlg.querySelector('.ops-close').onclick = () => dlg.close();
  DLG.wire(dlg);
  dlg.onkeydown = e => {
    e.stopPropagation();
    if (o.onKey) o.onKey(e);
    else if (e.code === 'Enter' && e.target === dlg) dlg.querySelector('.dlg-body button:enabled')?.click(); // a footer hint click
  };
  dlg.onclose = () => dlg.remove();
  dlg.showModal();
  return dlg;
}
function openOperations() {
  GUIDE.end();
  AU.init(); AU.play('beep');
  let grid;
  const choices = () => [...grid.querySelectorAll('.ops-choice:enabled')];
  const dlg = opsDialog('Operations','<div class="ops-grid"></div>', { sub: 'Liberty Command · optional activities', cls: 'ops-menu', hints: OPS_HINTS.grid,
    onKey: e => {
      const n = /^Digit[1-9]$/.test(e.code) && grid.children[+e.code.slice(5) - 1];
      if (n) { e.preventDefault(); if (!e.repeat && !n.disabled) n.click(); }
      else if (DLG.grid(dlg, choices(), e)) { e.preventDefault(); AU.play('beep', 0); }
      else if (e.code === 'Enter' && e.target === dlg) (grid.querySelector('.ops-choice:focus') || choices()[0])?.click();
    } });
  const order = Object.keys(OPS_ART);
  grid = dlg.querySelector('.ops-grid');
  const items = OPS_ACTIONS.slice().sort((a,b)=>order.indexOf(a.icon)-order.indexOf(b.icon));
  items.forEach((item, i) => {
    const b = document.createElement('button');
    b.className='ops-choice'; b.id='ops-'+item.id;
    b.innerHTML='<span class="ops-ico"><svg viewBox="0 0 44 44" aria-hidden="true"><path d="'+OPS_ART[item.icon]+'"/></svg></span><span class="ops-txt"><b></b><small></small></span><i class="ops-n"></i>';
    b.querySelector('b').textContent = item.title;
    b.querySelector('small').textContent = typeof item.caption === 'function' ? item.caption() : item.caption;
    b.disabled=typeof item.disabled === 'function' ? item.disabled() : !!item.disabled;
    b.querySelector('.ops-n').innerHTML = b.disabled ? (typeof TERM !== 'undefined' ? TERM.LOCK : '') + 'Locked' : i < 9 ? DLG.kc(String(i + 1)) : '';
    b.onclick=()=>{dlg.close();dlg.remove();clearKeys();item.run();};
    grid.appendChild(b);
  });
  grid.querySelector('button:enabled')?.focus();
}

// G30. A short defense on the first planet, using the real enemies, landing,
// supply timers and ramp. Records are deliberately outside the campaign save.
const Arcade = (() => {
  let previous;
  function recordKey(duo) { return 'liberty.pad.v1.' + (duo ? 'team' : 'solo') + '.' + SAVE.difficulty; }
  function best(duo) {
    try { return clamp(Math.floor(Number(localStorage.getItem(recordKey(duo)))||0),0,1e7); } catch { return 0; }
  }
  function launch(duo=false) {
    if (duo) Wing.clearHost();
    if (!previous) previous={daily:G.daily, tut:G.wantTut };
    // Modifiers belong to the campaign. Keep the chosen kit, difficulty and ship.
    G.daily=false; G.wantTut=false; G.arcade={duo,prep:duo?10:12,final:null};
    GUIDE.end(); AU.init(); hideScreen(); clearKeys(); HUD.reset();
    $('hud').classList.remove('hidden');
    const mods=SAVE.mods; SAVE.mods=[];
    try { startMission(1); } finally { SAVE.mods=mods; }
    const w=G.world, e=w.extract, p=G.player;
    G.aliens.length=G.patrols.length=0;
    w.terminals.length=w.nests.length=w.samples.length=w.pois.length=w.sites.length=0;
    for(const k of ['post','tower','blackbox','clutch','roost','optional','radar']) delete w[k];
    G.hz=null; G.storyQ=[]; G.intro=null; G.phase='exfil';
    G.lives=G.maxLives=duo?2:1;
    Object.assign(p,{x:e.x,y:e.y,dropT:0,inv:1.5});
    w.start={x:e.x,y:e.y};
    G.cam.x=e.x; G.cam.y=e.y; G.zoom=1; SCALE=BASE_SCALE;
    G.started=true; G.state='play'; input.active=true;
    G.arcade.drone={x:e.x+54,y:e.y-10,ang:0,cd:0,hp:100,rebuild:0,guard:1.5,heat:0,lock:0};
    buildMinimapBase();buildAlienGrid();
    msg(duo?'Hold the link circle together. The Heron will launch automatically.':'Set your defenses. The Heron will launch in 12 seconds.','#ffd23c');
    if (duo) Wing.publish();
  }
  function step(dt) {
    const a=G.arcade;
    if (a.final || G.result) return;
    if (a.duo) Wing.step(a.drone,dt);
    if (a.prep>0) {
      const pad=G.world.extract, near=p=>d2(p.x,p.y,pad.x,pad.y)<115*115;
      const holding = !G.player.dead && near(G.player);
      if (!a.duo || holding || (Wing.online() && near(a.drone) && a.drone.hp>0)) {
        a.prep=Math.max(0,a.prep-dt);
        if (!a.prep && G.extractT<0 && !G.shuttle) startExtraction();
      }
    }
  }
  function cards(card) {
    const a=G.arcade;
    let s=a.duo?card('b','WING '+Wing.code(), Wing.online() ? (a.drone.hp ? Math.ceil(a.drone.hp)+' HP' : 'Rebooting') : 'Offline',
        'I J K L · move &nbsp; O · assist'): '';
    if (a.prep>0) s+=card('y act',a.duo?'HOLD LINK CIRCLE':'PREPARE PAD',Math.ceil(a.prep)+'s','Automatic call · 3 waves',1-a.prep/(a.duo?10:12));
    return s;
  }
  function draw() {
    const a=G.arcade;
    if (a.prep>0) drawLink(G.world.extract,a.prep,a.duo);
    if (a.duo && Wing.online()) Wing.drawDrone(a.drone);
  }
  function drawLink(p,t,duo) {
    ctx.save();
    ctx.beginPath();ctx.arc(p.x,p.y,115,0,TAU);
    ctx.strokeStyle='rgba(255,240,145,.5)';ctx.lineWidth=2;ctx.setLineDash([7,7]);ctx.stroke();
    ctx.setLineDash([]);ctx.beginPath();ctx.arc(p.x,p.y,115,-Math.PI/2,TAU*(1-t/(duo?10:12))-Math.PI/2);
    ctx.lineWidth=5;ctx.strokeStyle='#ffd23c';ctx.stroke();
    ctx.restore();
  }
  function finish() {
    const a=G.arcade;
    if (a.final) return;
    const win=G.result==='win', time=Math.ceil(G.clock);
    // No bonus for waiting or respawning. Scores can only post on a win.
    const score=win?Math.round((1000+10*G.kills+100*G.lives+Math.max(0,120-time)*5)*(1+G.diffIdx*.25)):0;
    let high=best(a.duo), stored=true;
    if (score>high) {
      try { localStorage.setItem(recordKey(a.duo),String(score)); high=score; } catch {stored=false;}
    }
    a.final={score,win,high,time}; G.state='over'; G.overT=-1;
    input.active=false; clearKeys(); $('hud').classList.add('hidden');
    if (a.duo) Wing.publish();
    showScreen('<div class="ops-result"><small>'+ (a.duo?'WING PAIR':'SOLO DEFENSE')+' · '+DIFFS[G.diffIdx].name+'</small>'+
        '<h2>'+(win?'Extracted':'Pad lost')+'</h2><strong>'+score+' PTS</strong>'+
        '<p>'+G.kills+' kills &nbsp; · &nbsp; '+G.deaths+' deaths &nbsp; · &nbsp; '+fmtTime(time)+'</p>'+
        '<p>'+(stored?'Personal best '+high:'Record storage unavailable')+' · Campaign unchanged</p>'+
        '<button class="big" id="padAgain">Retry defense</button><button class="big alt" id="padExit">Back to briefing</button></div>','ops-end');
    $('padAgain').onclick=restart; $('padExit').onclick=exit;
  }
  function restart() { launch(G.arcade.duo); }
  function exit() {
    if (G.arcade?.duo) Wing.stop();
    G.arcade=null; G.daily=previous.daily; G.wantTut=previous.tut;previous=null;
    G.state='menu';G.started=false;input.active=false;clearKeys();
    $('hud').classList.add('hidden');startMission(missionLevel());showStart();
  }
  return {launch,cards,step,finish,draw,drawLink,restart,exit,best};
})();
OPS_ACTIONS.push({id:'defense',title:'Extraction defense',icon:'defense',
  caption:()=> '12 seconds to prepare. Hold for 60, then board. Best on '+DIFFS[SAVE.difficulty].name+' · '+Arcade.best(false),run:()=>Arcade.launch()});

// G28. Same-browser co-op lab. Only the host advances the simulation. Clients send
// a bit mask, never coordinates, damage, rewards or arbitrary game actions.
const Wing = (() => {
  const bits={KeyI:1,KeyK:2,KeyJ:4,KeyL:8,KeyO:16};
  const aliases={KeyW:1,KeyS:2,KeyA:4,KeyD:8,Space:16};
  let room='', channel, timer, host=false, guestId='', peer='', lastSeen=-Infinity;
  let sequence=0, accepted=0, received=0, inbox=0, held=0, current=null, bar=null, lobby=null;
  const retired=new Set();
  const clearHost=()=>{held=0;inbox=0;};
  const stamp=()=>performance.now();
  const code=()=>room;
  const online=()=>!!peer && stamp()-lastSeen<2200;
  const random=()=>crypto.getRandomValues(new Uint32Array(1))[0].toString(36).padStart(7,'0').toUpperCase();
  const send=msg=>channel?.postMessage(msg);
  const touch=()=>{lastSeen=stamp();};
  const close=()=>{
    clearInterval(timer);channel?.close();channel=null;retired.clear();
    peer=room=guestId=''; inbox=held=accepted=received=sequence=0; lastSeen=-Infinity;
    bar?.remove();bar=null;current=null;host=false;
    lobby?.close();lobby?.remove();lobby=null;
  };
  function stop(){
    if(channel) send(host?{type:'end'}:{type:'bye',id:guestId});
    close();
  }
  function leave(){
    const playing=G.state==='wing';
    stop();clearKeys();
    if(playing){G.state='menu';startMission(missionLevel());showStart();}
  }
  function listen(key,authority){
    room=key; host=authority; channel=new BroadcastChannel('liberty.pad.1.'+key);
    channel.onmessage=({data:m})=>{
      if(!m||!channel) return;
      if (host) {
        if (retired.has(m.id)) return;
        if (m.type==='bye'&&m.id===peer) {
          retired.add(peer);
          if(retired.size>64)retired.delete(retired.values().next().value);
          peer='';inbox=0;return;
        }
        if(m.type!=='keys'||typeof m.id!=='string'||!/^[0-9A-Z]{7}$/.test(m.id)||
          !Number.isSafeInteger(m.seq)||!Number.isInteger(m.mask)||m.mask<0||m.mask>31)return;
        if(online()&&m.id!==peer)return;
        if(m.id!==peer){if(peer)retired.add(peer);accepted=0;peer=m.id;}
        if(m.seq<=accepted)return;
        touch();accepted=m.seq;inbox=m.mask;
      } else {
        if(m.type==='end'){leave();return;}
        if(m.type!=='state'||m.to!==guestId||!Number.isSafeInteger(m.seq)||m.seq<=received)return;
        touch();received=m.seq;
        if(m.data) {
          if(G.state!=='wing')enterViewer();
          current=m.data;render(current);
        } else if(lobby) lobby.querySelector('[role=status]').textContent='Linked. Waiting for the host to launch.';
      }
    };
    timer=setInterval(authority?publish:inputPacket,50);
    if(!authority)inputPacket();
  }
  function inputPacket() {
    send({type:'keys',id:guestId,seq:++sequence,mask:held});
    if(bar&&stamp()-lastSeen>2400)bar.querySelector('span').textContent='Connection interrupted. Trying to reconnect…';
  }
  function publish(){
    if(!host||!channel)return;
    const live=online();
    if(lobby){
      lobby.querySelector('[role=status]').textContent=live?'Wing linked. Ready to drop.':'Waiting for the wing pilot to join…';
      lobby.querySelector('#wingLaunch').disabled=!live;
    }
    if(!live)return;
    const a=G.arcade;
    const p=G.player;
    // Full replaceable packets let a joining client recover after any missed frame.
    send({type:'state',seq:++sequence,to:peer,data:!a?.duo?null:{
      time:G.time,prep:a.prep,phase:G.phase,paused:G.state==='pause',result:G.result,final:a.final,
      pilot:{x:p.x,y:p.y,hp:p.hp,ang:p.ang,vx:p.vx,vy:p.vy,walk:p.walk,dead:p.dead,dropT:p.dropT,
        sprint:p.sprint,ragT:p.ragT,ragAng:p.ragAng,diveT:p.diveT,diveA:p.diveA,proneT:p.proneT,
        reinforce:p.reinforce,inv:p.inv,climbT:p.climbT,jumpT:p.jumpT,jumpMax:p.jumpMax,inj:p.inj,
        car:p.car?{...p.car,driver:true}:null,mech:p.mech?{...p.mech,pilot:true}:null},
      drone:a.drone, kills:G.kills, lives:G.lives, extract:G.extractT,shuttle:G.shuttle,
      enemies:G.aliens.filter(x=>x.hp>0).map(x=>[x.type,x.x,x.y,x.hp,x.r,x.ang,x.gait||0,x.state,x.flash,x.emerge,x.h||0,x.calling||0,x.callMax||3]),
      shots:BULLETS.filter(b=>b.on).map(b=>[b.x,b.y,b.vx,b.vy,b.from]),
      areas:[...G.strikes,...G.fires,...G.gas,...G.puddles].map(x=>[x.x,x.y,x.r||30]),
      stations:[...G.turrets,...G.shields,...EMP.list].map(x=>[x.x,x.y,x.r||16])
    }});
  }
  function pair(isHost){
    const body=isHost?'<p>Keep this window visible. In another window of the same browser profile, open Operations → Local co-op → Join and enter this code.</p><div class="wing-room"><output></output><button class="wing-primary" id="wingLaunch" disabled>Launch defense</button></div>':
      '<p>Use the seven characters shown on the host screen. Keep both windows visible. To reconnect, join the same room again.</p><div class="wing-room"><input aria-label="Room code" id="wingCode" maxlength="7" autocomplete="off" placeholder="CODE"><button class="wing-primary" id="wingConnect">Connect</button></div>';
    const dlg=lobby=opsDialog(isHost?'Host defense':'Join defense','<div class="wing-pair">'+body+'<div role="status"></div></div>',{sub:'Local co-op · '+(isHost?'room host':'wing pilot'),glyph:OPS_GLYPH_DUO});
    dlg.onclose=()=>{if(lobby===dlg){lobby=null;stop();}dlg.remove();};
    if(isHost){
      listen(random(),true);
      dlg.querySelector('output').textContent=room;
      $('wingLaunch').onclick=()=>{if(!online())return;lobby=null;dlg.close();Arcade.launch(true);};
    }else{
      const field=$('wingCode');field.focus();
      field.addEventListener('keydown',e=>{if(e.key==='Enter')$('wingConnect').click();});
      $('wingConnect').onclick=()=>{
        const k=field.value.trim().toUpperCase(),status=dlg.querySelector('[role=status]');
        if(!/^[A-Z0-9]{7}$/.test(k)){status.textContent='Enter the full seven-character code.';return;}
        if(channel){send({type:'bye',id:guestId});channel.close();clearInterval(timer);}
        guestId=random();received=0;listen(k,false);
        status.textContent='Searching locally. Check the code if the link stays offline.';
      };
    }
  }
  function open() {
    const dlg=opsDialog('Local co-op','<div class="wing-pair"><p>Defend one landing zone in two windows on this computer. The host plays the soldier. A second pilot flies a support drone.</p>'+
      '<p>Use <kbd>I</kbd> <kbd>J</kbd> <kbd>K</kbd> <kbd>L</kbd> to fly and hold <kbd>O</kbd> to engage nearby targets. Both pilots can use the host keyboard. In the wing window, WASD and Space also work.</p>'+
      '<p>Hold the gold circle for 10 seconds. Cover the soldier until they board the Heron. Team records are separate from campaign progress.</p>'+
      '<div class="wing-room"><button id="wingHost" class="wing-primary">Host</button><button id="wingJoin">Join</button></div></div>',{sub:'Operations · two windows, one computer',glyph:OPS_GLYPH_DUO});
    $('wingHost').onclick=()=>{dlg.close();dlg.remove();pair(true);};
    $('wingJoin').onclick=()=>{dlg.close();dlg.remove();pair(false);};
  }
  function key(e,on) {
    const viewer=G.state==='wing';
    if(!viewer&&!G.arcade?.duo)return;
    if(viewer&&on&&e.code==='Escape'){e.stopImmediatePropagation();leave();return;}
    const bit=bits[e.code]||(viewer&&aliases[e.code]);
    if(!bit)return;
    // A release still counts after a modifier change, pause or result screen.
    if(!on&&!(held&bit))return;
    if(on&&(e.target?.closest?.('dialog[open]')||e.ctrlKey||e.metaKey||e.altKey))return;
    if(on&&!viewer&&(G.state!=='play'||BIND.physical.has(e.code)))return;
    e.preventDefault(); e.stopImmediatePropagation();
    held=on?held|bit:held&~bit;
    if(viewer&&!e.repeat)inputPacket();
  }
  addEventListener('keydown',e=>key(e,true),true);
  addEventListener('keyup',e=>key(e,false),true);
  addEventListener('blur',()=>{held=0;if(G.state==='wing')inputPacket();});
  addEventListener('pagehide',()=>{if(channel)stop();});
  function step(d,dt) {
    if(!online())return;
    const mask=held|(stamp()-lastSeen<250?inbox:0);
    const e=G.world.extract;
    if(d.hp<=0) {
      if((d.rebuild-=dt)<=0) Object.assign(d,{x:e.x+45,y:e.y,hp:100,guard:2,heat:0,lock:0});
      return;
    }
    const x=Number(!!(mask&8))-Number(!!(mask&4)), y=Number(!!(mask&2))-Number(!!(mask&1));
    const move=215*dt/(Math.hypot(x,y)||1);
    d.x+=x*move; d.y+=y*move;
    const r=Math.hypot(d.x-e.x,d.y-e.y);
    if(r>390){d.x=e.x+(d.x-e.x)*390/r;d.y=e.y+(d.y-e.y)*390/r;}
    d.guard-=dt; d.cd-=dt; d.lock-=dt; d.heat=Math.max(0,d.heat-dt*.35);
    if(d.guard<=0) {
      const close=nearestAlien(d.x,d.y,-.01,36);
      if(close||G.fires.some(f=>d2(d.x,d.y,f.x,f.y)<f.r*f.r)){
        d.hp=Math.max(0,d.hp-20);d.guard=.55;
        if(!d.hp){d.rebuild=6;msg('Wing offline · reboot in 6 s','#82dfff');return;}
      }
    }
    if((mask&16)&&d.cd<=0&&d.lock<=0){
      const t=nearestAlien(d.x,d.y,0,330);
      d.cd=.14;
      if(t&&lineOfSight(d.x,d.y,t.x,t.y)){
        d.ang=Math.atan2(t.y-d.y,t.x-d.x);d.heat+=.115;
        const b=fireBullet(d.x,d.y,d.ang,1040,25,2,.36,null,'#70f8ff');if(b)b.pen=2;
        if(d.heat>=1)d.lock=2;
      }
    }else if(x||y)d.ang=Math.atan2(y,x);
  }
  function drawDrone(d) {
    ctx.save();ctx.translate(d.x,d.y);
    ctx.lineWidth=2;ctx.strokeStyle=d.hp>0?'#71f5ff':'#ff785e';ctx.beginPath();ctx.arc(0,0,21,0,TAU);ctx.stroke();
    if(d.hp>0 && pvOk('v-dog'))pvRot(ctx,'v-dog',0,0,d.ang,0,0,1.2);
    ctx.fillStyle='#0a1822';ctx.fillRect(-22,-39,44,15);ctx.font='bold 12px "Barlow Condensed",sans-serif';
    ctx.fillStyle=d.lock>0?'#ffad62':'#95f5ff';ctx.textAlign='center';
    ctx.fillText(!d.hp?Math.ceil(d.rebuild)+' s':d.lock>0?'COOL':'02  WING',0,-28);
    ctx.fillRect(-19,-24,38*Math.min(1,d.heat),2);
    ctx.restore();
  }
  function enterViewer(){
    lobby?.close();lobby=null;
    GUIDE.end();hideScreen();clearKeys();input.active=false;
    G.state='wing';startMission(1);G.state='wing';
    G.world.nests.length=0;G.aliens.length=0;
    bar=document.createElement('div');bar.className='wing-bar';
    bar.innerHTML='<b>02 / WING</b><span></span><button>Leave · Esc</button>';
    bar.querySelector('button').onclick=leave;
    document.body.appendChild(bar);
  }
  // Render a second camera from state. No local RNG, damage, AI or reward processing.
  function render(m){
    const d=m.drone, w=G.world, e=w.extract;
    G.phase=m.phase;G.time=G.t=m.time;G.cam.x=(e.x+d.x)*.5;G.cam.y=(e.y+d.y)*.5;G.extractT=m.extract;G.shuttle=m.shuttle;
    Object.assign(G.player,m.pilot);G.result=m.result;G.lives=m.lives;G.kills=m.kills;
    G.aliens=m.enemies.map(([type,x,y,hp,r,ang,gait,state,flash,emerge,h,calling,callMax])=>
      ({type,x,y,hp,r,ang,gait,state,flash,emerge,h,calling,callMax,leg:gait,d:ALIENS[type]}));
    const s=SCALE=Math.min(VH,VW)/850;
    const l=G.cam.x-VW/(2*s),t=G.cam.y-VH/(2*s),r=2*G.cam.x-l,b=2*G.cam.y-t;
    const vis=(x,y,rad=0)=>x+rad>l&&x-rad<r&&y+rad>t&&y-rad<b;
    ctx.setTransform(DPR*s,0,0,DPR*s,-l*DPR*s,-t*DPR*s);
    ctx.fillStyle='#101720';ctx.fillRect(l,t,r-l,b-t);
    AQ.deadline=stamp()+10;drawGround(w,vis,l,t,r,b);
    drawOutside(w,l,t,r,b);drawExtractPad(e,true);
    for(const q of w.rocks)if(vis(q.x,q.y,q.r+30))drawRock(q);
    if(m.prep>0)Arcade.drawLink(e,m.prep,true);
    for(const [arr,col] of [[m.areas,'#fc7757'],[m.stations,'#70ef9b']]){
      ctx.strokeStyle=col;ctx.lineWidth=3;
      for(const [x,y,radius] of arr){ctx.beginPath();ctx.arc(x,y,radius,0,TAU);ctx.stroke();}
    }
    P25.on=false;for(const a of G.aliens)if(vis(a.x,a.y,a.r*3))drawAlien(a);P25.on=V25.on;
    for(const [x,y,vx,vy,from] of m.shots){
      ctx.strokeStyle=from===1?'#ff6543':'#fff6c6';ctx.lineWidth=3;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-vx*.02,y-vy*.02);ctx.stroke();
    }
    if(!m.pilot.dead && m.shuttle?.state!=='leave')drawPlayer(G.player);
    if(m.shuttle)drawHeron(m.shuttle);
    drawDrone(d);
    const text=m.final?(m.final.win?'Extracted':'Pad lost')+' · '+m.final.score+' PTS':m.paused?'Host paused':
      m.prep>0?'Hold the circle · '+Math.ceil(m.prep)+' s':m.extract>=0?'Hold the pad · '+Math.ceil(m.extract)+' s':m.result==='win'?'Extracted':'Cover boarding';
    bar.querySelector('span').textContent=text+'   /   Wing '+d.hp+'   /   Soldier '+Math.max(0,Math.ceil(m.pilot.hp))+'   /   Reserve '+m.lives+'   /   Kills '+m.kills;
  }
  return {open,stop,publish,code,online,drawDrone,step,clearHost,get snapshot(){return current;},get input(){return inbox;}};
})();
OPS_ACTIONS.push({id:'duo',title:'Local co-op',icon:'duo',caption:()=>typeof BroadcastChannel==='undefined'||location.protocol==='file:'?
  'Run the local server for two-window play.':'Soldier and drone pilot. Two windows on one computer. Team best · '+Arcade.best(true),
  run:Wing.open,disabled:()=>typeof BroadcastChannel==='undefined'||location.protocol==='file:'});
