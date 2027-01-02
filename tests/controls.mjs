/* G07/G13/G17/G19. Playwright keyboard, mouse and simulated standard pad.
   Frozen rendering, manually advanced integration and test fixtures throughout. */
import {game} from './harness.mjs';
import assert from 'node:assert/strict';
const {page,close} = await game({freeze:true, seed:71913, init:()=>{localStorage.setItem('liberty.guide.seen','1');if(!localStorage.getItem('hive_drop_v1'))localStorage.setItem('hive_drop_v1','{"diffSet":true}');}});
const run = fn => page.evaluate(fn);
const key = k => page.keyboard.press(k);
const bind = async (code, k) => { await page.click('[data-action="'+code+'"]'); await key(k); };
const shot = name=>page.screenshot({path:'docs/controls/'+name+'.jpg',quality:85});
try {
  await run(()=>setBriefTab('controls')); 
  await shot('bindings');
  await bind('KeyW','i'); await bind('KeyS','k'); await bind('KeyD','l'); await bind('KeyA','j');
  await bind('KeyE','u'); await bind('Space','h');
  await bind('KeyR','Enter'); assert.ok(await run(()=>BIND.waiting==='KeyR'&&SAVE.controls.bind.KeyR==='KeyR')); // reserved: still listening
  await key('Escape'); assert.ok(await run(()=>!BIND.waiting&&TERM.id==='settings'));
  await page.click('[data-action="KeyR"]'); await page.click('.opt-row:has([data-action="KeyX"]) > span'); // a click elsewhere gives up, and a double click binds nothing
  assert.ok(await run(()=>!BIND.waiting&&SAVE.controls.bind.Mouse0==='Mouse0'));
  await page.dblclick('[data-action="KeyX"]'); assert.ok(await run(()=>SAVE.controls.bind.KeyX==='KeyX')); await key('Escape');
  await bind('KeyR','g'); // taken: the two swap
  assert.ok(await run(()=>SAVE.controls.bind.KeyR==='KeyG'&&SAVE.controls.bind.KeyG==='KeyR'));
  await page.click('[data-action="KeyV"]'); await page.mouse.click(410,500,{button:'right'});
  assert.ok(await run(()=>SAVE.controls.bind.KeyV==='Mouse2'&&SAVE.controls.bind.Mouse2==='KeyV'));
  for (const k of ['focus','sprint','sneak']) await page.click('[data-opt="'+k+'"] [data-v="1"]');
  await run(()=>{SAVE.controls.quick=true;SAVE.controls.map=115;saveGame();setBriefTab('settings');}); // options of older saves without a row still count
  await page.click('[data-opt="flash"] [data-v="0"]'); assert.ok(await run(()=>SAVE.acc.flash===0&&SAVE.controls.blast===.3)); await page.click('[data-opt="flash"] [data-v="2"]');
  await page.click('[data-opt="shake"] [data-v="0"]'); assert.ok(await run(()=>SAVE.acc.shake===0&&SAVE.acc.kick===0&&!SAVE.acc.stop)); await page.click('[data-opt="shake"] [data-v="2"]');
  await page.click('[data-opt="hud"] [data-v="2"]');
  assert.ok(await run(()=>localStorage.getItem('liberty.hud')==='large' && hudK()>1 && getComputedStyle($('hud')).getPropertyValue('--hud-scale').trim()===String(hudK()) && SAVE.controls.hud===130));
  await shot('assist');
  assert.ok(await run(()=>sanitizeSave({controls:{bind:{KeyW:'Enter'}}}).controls.bind.KeyW==='KeyW' &&
    sanitizeSave({controls:{bind:{KeyE:'KeyR'}}}).controls.bind.KeyE==='KeyE' &&
    sanitizeSave({controls:{hud:Infinity,map:-1}}).controls.map===100));
  await page.reload(); await page.waitForFunction(()=>!$('loading'));
  assert.ok(await run(()=>SAVE.controls.bind.KeyE==='KeyU' && SAVE.controls.focus && SAVE.controls.map===115 &&
    usePrompt()==='[U]' && promptText('<kbd>WASD</kbd> <kbd>Space</kbd> <b>V</b>')==='<kbd>I J K L</kbd> <kbd>H</kbd> <b>RMB</b>'));
  await run(()=>{G.wantTut=false;deploy(); G.player.dropT=0; G.intro=null; G.aliens.length=0; G.hz=null;});
  await page.mouse.click(530,270,{button:'right'});
  assert.ok(await run(()=>G.player.meleeT>0));
  await key('Shift'); assert.ok(await run(()=>keys.ShiftLeft));
  await key('Alt'); await key('v');
  assert.ok(await run(()=>!keys.ShiftLeft && keys.AltLeft && mouse.focus));
  assert.ok(await run(()=>{
    G.tut={i:0}; updateHUD(.11);
    const labels=Array.from($('tut').querySelectorAll('kbd')).map(el=>el.textContent);
    G.tut=null; updateHUD(.11);
    return labels.join('').startsWith('IJKL');
  }));
  await page.keyboard.down('Shift'); await page.keyboard.down('Tab');
  assert.ok(await run(()=>keys.Tab));
  await page.keyboard.up('Tab'); await page.keyboard.up('Shift');
  assert.ok(await run(()=>dispatchEvent(new KeyboardEvent('keydown',{code:'Tab',key:'Tab',altKey:true,cancelable:true}))
    && !keys.Tab && !Object.values(keys).some(Boolean)));
  await page.keyboard.down('i'); await page.mouse.down();
  await run(()=>window.dispatchEvent(new Event('blur')));
  assert.ok(await run(()=>G.state==='pause'&&!Object.values(keys).some(Boolean)&&!mouse.down&&!mouse.focus&&!BIND.down.size));
  await page.mouse.up(); await page.keyboard.up('i'); await key('Escape');
  await run(()=>dispatchEvent(new KeyboardEvent('keydown',{code:'KeyI',key:'й'})));
  assert.ok(await run(()=>keys.KeyW)); await run(()=>clearKeys());
  await page.keyboard.down('h'); await key('1'); await page.keyboard.up('h');
  assert.ok(await run(()=>CM.ready===G.active[0])); await key('Escape');
  console.log('Bindings, mouse conflict and swap, persistence, repair, layout, toggles, blur, Shift + Tab and quick call passed');

  const motion=await run(()=>{
    const rows = [];
    for (const fps of [30,60,120]) {
      startMission(1); G.aliens.length=0; G.intro=null; G.hz=null;
      const p=G.player; p.dropT=0; WX.px=WX.py=0;
      G.world.grid.forEach(row=>row.length=0);
      keys.KeyD=true; keys.ShiftLeft=true;
      let dives=0, t=0;
      for(let frame=0;frame<fps*3;frame++){
        for(let i=Math.floor(frame*60/fps);i<Math.floor((frame+1)*60/fps);i++){
          if(t===12) pressAction('KeyC','KeyC');
          if(t===84) pressAction('KeyC','KeyC');
          if(t===94) releaseAction('KeyC');
          if (p.diveT===.45) dives++;
          t++;updatePlayer(1/60);
        }
      }
      rows.push([p.x,p.y,p.stam,p.diveT,p.proneT,dives]);
    }
    return rows;
  });
  assert.deepEqual(motion[0],motion[1]); assert.deepEqual(motion[1],motion[2]);
  assert.ok(motion[0][3]<=0&&motion[0][4]<=0&&motion[0][5]===1);
  const walk=await run(()=>{
    const p=G.player; p.stam=.015; updatePlayer(1/60);
    const held=!p.sprint; for(let t=0;t<60;t++)updatePlayer(1/60);
    const regen=!p.sprint&&p.stam>.1; clearKeys(); p.vx=p.vy=0;
    const w=curWeapon(); w.ammo=2; startReload(); startDive();
    const rl=p.reloadT; updatePlayer(1/60);
    const diveReload=p.reloadT>0&&p.reloadT<rl;swapWeapon(2);
    const swap=p.cur===2&&!p.reloadT;
    const ox=p.x,oy=p.y;
    const block={x:ox+50,y:oy,r:30}, save=rocksAt;
    rocksAt=()=>[block];
    let legal=true;
    for(let t=0;t<55;t++){moveOnFoot(p,3,0);if(Math.hypot(p.x-block.x,p.y-block.y)<41.49)legal=false;}
    const around=p.x>block.x+42;
    p.x=ox;p.y=oy;
    rocksAt=()=>[{x:ox+50,y:oy-42,r:30},{x:ox+50,y:oy+42,r:30}];
    for(let i=0;i<50;i++)moveOnFoot(p,3,0);
    const gap=p.x>ox+142;
    rocksAt=save;
    const brute=spawnAlien('brute',p.x+17,p.y,true,true);brute.emerge=0;brute.r=25;buildAlienGrid();
    const aim=Math.abs(closeAim(p,{x:p.x-3,y:p.y}))<.1;
    return {held,regen,diveReload,swap,legal,around,gap,aim};
  });
  assert.ok(Object.values(walk).every(Boolean), JSON.stringify(walk));
  console.log('Movement at 30/60/120 groupings, one dive, fatigue and reload overlap, corner, 27-unit gap and close aim passed');

  const vehicles=await run(()=>{
    const o={}, step=1/60;
    function reset(){
      startMission(3);G.state='play';G.aliens.length=0;G.intro=null;G.hz=null;
      const p=G.player;p.dropT=0;p.inv=0;G.world.grid.forEach(row=>row.length=0);buildAlienGrid();return p;
    }
    for(const type of ['walker','rover','hmgnest','atnest']){
      const p=reset(),x=p.x+40,y=p.y;
      const mech=type==='walker',car=type==='rover';
      const v=mech?spawnWalker(x,y):car?spawnRover(x,y):spawnEmplace(type,x,y);
      const enter=()=>mech?walkerInteract(p):car?roverInteract(p):empInteract(p);
      const exit=()=>mech?exitWalker(p,false):car?exitRover(p,false):leaveEmplace(p);
      const seated=()=>!!(p.mech||p.car||p.emp);
      v.deploy=0;
      const save=rocksAt;
      rocksAt=()=>[{x:x-20,y,r:9}]; enter(); o[type+'Denied']=!seated(); rocksAt=save;
      enter();o[type+'Entered']=seated();
      if(!mech&&!car){
        const wall=[{x:x+55,y,r:11}];rocksAt=()=>wall;
        const a=v.gun;let clear=true;
        for(let i=1;i<=360;i++){
          const angle=a+i*Math.PI/180;
          mouse.sx=VW/2+(x-G.cam.x+Math.cos(angle)*100)*SCALE;
          mouse.sy=VH/2+(y-G.cam.y+Math.sin(angle)*100)*SCALE;
          manEmplace(p,step);
          if(!terrainRoom(p.x,p.y,p.r,v))clear=false;
        }
        o[type+'Rotation']=v.gun-a>6.24&&clear;
        updateHUD(step);o[type+'HUD']=$('slot').textContent==='MOUNT'&&$('hpNum').textContent===String(v.hp);
      }
      rocksAt=()=>[{x,y,r:62}];exit();
      o[type+'Blocked']=seated()&&G.msgs.some(m=>m.text.startsWith('Exit blocked'));
      rocksAt=save;exit();o[type+'Exit']=!seated()&&freeSpot(p.x,p.y,p.r);
      enter();o[type+'Reentry']=seated();
      if(mech) {
        walkerHurt(v,v.hp*.75,false,x+20,y);o.damage=v.driveHit&&v.feedHit;
        walkerDown(v);
      } else if(car) { hurtPlayer(1e5,false); updateRovers(step); }
      else {v.hp=0;updateEmplace(step);}
      o[type+'Ejected']=!seated()&&!p.dead&&p.r===13&&freeSpot(p.x,p.y,p.r);
    }
    const p=reset(),v=spawnRover(p.x,p.y); v.deploy=0;v.a=0;v.vx=400;
    roverStep(v,0,0,true,.5,1);o.stop=roverSpeed(v)<1;
    const x=v.x,y=v.y,save=rocksAt;
    rocksAt=()=>[{x:x+86,y,r:30}];v.vx=1100;roverMove(v,.1);o.wall=v.x<=x+86-(30*.95+ROVER.r)&&v.vx<0;
    rocksAt=()=>[{x:x+60,y,r:22}];v.x=x;v.y=y;v.vx=380;
    for(let i=0;i<28;i++)roverMove(v,step);o.rubble=v.x>x+100;
    rocksAt=save;reset();o.clean=!G.rovers.length&&!G.walkers.length&&!EMP.list.length;
    return o;
  });
  assert.ok(Object.values(vehicles).every(Boolean), JSON.stringify(vehicles));
  console.log('Walker / rover / HMG / cannon clearance, ejection, full traversal, braking, rubble, high speed and reset passed');

  const gamepad=await run(()=>{
    const p=G.player,dt=1/60;
    const pad=(buttons=[],axes=[0,0,0,0])=>controlPad({axes},i=>buttons.includes(i));
    pad([7],[1,0,0,-1]);updatePlayer(dt);const stick=p.vx>0&&mouse.sy<VH/2&&mouse.down;
    pad();const up=!keys.KeyD&&!mouse.down;
    const t={code:'UDLR',unlocked:false};G.termPanel={t,input:''};
    for(const i of [12,13,14,15]){pad([i]);pad();}
    const menu=t.unlocked&&!G.termPanel;
    pad([4]);for(const d of G.active[0].code){pad([4,{U:12,D:13,L:14,R:15}[d]]);pad([4]);}pad();
    const code=CM.ready===G.active[0];pad([1]);pad();
    const car=spawnRover(p.x+30,p.y);car.deploy=0;pad([0]);pad();const drive=p.car===car;pad([0]);pad();
    const exit=!p.car;
    useDevice(false);return {stick,up,menu,code,drive,exit};
  });
  assert.ok(Object.values(gamepad).every(Boolean), JSON.stringify(gamepad));
  console.log('Simulated pad sticks, trigger, D-pad codes, call-ins and rover entry/exit passed');

  // Input-focused campaign pass. Teleport to each terminal and the extraction terminal,
  // suppress hostiles and mark nests destroyed. Every terminal uses rebound keys.
  const codes=await run(()=>{
    startMission(1);G.state='play';G.intro=null;G.player.dropT=0;G.aliens.length=0;G.hz=null;
    for(const n of G.world.nests)n.dead=true;
    return G.world.terminals.map(t=>t.code);
  });
  assert.equal(codes.length,3);
  const enter=async code=>{for (const ch of code)await key(({U:'i',L:'j',D:'k',R:'l'})[ch]);};
  for (const [i,code] of codes.entries()) {
    await page.evaluate(i=>{const t=G.world.terminals[i]; __g.tp(t.x,t.y); updateMission(1/60);},i);
    await key('u'); await enter(code);
    assert.ok(await page.evaluate(i=>{for(let f=0;f<965;f++)updateMission(1/60);return G.world.terminals[i].done;},i));
  }
  await run(()=>{const e=G.world.extract.term;__g.tp(e.x,e.y);});
  await page.keyboard.down('h');await enter('ULDRU');await page.keyboard.up('h');
  assert.ok(await run(()=>G.extractT===60));
  assert.ok(await run(()=>{
    const e=G.world.extract;__g.tp(e.x-79,e.y);buildAlienGrid();
    for(let i=0;i<3700;i++)updateMission(1/60);
    return G.result==='win';
  }));
  console.log('Scripted M1 using IJKL, U and H for all three uplinks, full mission countdown and boarding passed');
  await run(()=>{
    startMission(3);G.intro=null;G.state='play';G.player.dropT=0;G.aliens.length=0;
    const p=G.player,a=spawnAlien('hunter',p.x+180,p.y-25,true,true); a.emerge=0;a.calling=2.6;G.calls.caller=a;buildAlienGrid();
    p.hp=21;p.inj={leg:true,arm:true};p.bleed=4;G.stat.gas=.4;G.extractT=20;G.phase='exfil';
    for(let i=0;i<8;i++)blastFx(p.x+70*Math.cos(i),p.y+80*Math.sin(i),74);
    msg('Extraction deadline · hold the pad');msg('Arm injured');msg('Arm injured');msg('Shield down!');msg('Spare ammo');msg('No reinforcements left.');
    updateHUD(.11);
  });
  assert.ok(await run(()=>$('threatNote').textContent.includes('CALL')&&$('threatNote').textContent.includes('LOW HP')&&G.msgs.some(m=>m.count===2)));
  for(const [width,height] of [[840,510],[1920,810]]) {
    await page.setViewportSize({width,height});
    await page.waitForFunction(()=>VW===innerWidth && VH===innerHeight);
    await run(()=>{resize();G.player.noteT=0;updateHUD(.12);draw(1/60);});
    await page.waitForTimeout(360);
    const rect=await run(()=>['wpn','mini','mission','objectives','threatNote','conditionNote','center'].map(id=>{
      const r=$(id).getBoundingClientRect();return [id,r.x,r.y,r.right,r.bottom];}));
    assert.ok(rect.every(([,x,y,right,bottom])=>x>=0&&y>=0&&right<=width+.1&&bottom<=height+.1),JSON.stringify(rect));
    assert.ok(await run(()=>{
      const panel=$('wpn').getBoundingClientRect(),box=$('wAlt').getBoundingClientRect();
      const world=ctx.getImageData(Math.floor(cv.width/2),Math.floor(cv.height/2),4,4).data;
      return world.some((x,i)=>i%4!==3 && x>0) && box.right<=panel.right && box.bottom<=panel.bottom;
    }));
    await shot('alerts-'+width);
  }
  await page.setViewportSize({width:840,height:510});
  await run(()=>{
    window.testPad={buttons:Array.from({length:16},()=>({pressed:false})),axes:[0,0,0,0]};
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[window.testPad]});
    watchGraphicsPad();
  });
  const padTap=async i=>{
    await page.evaluate(i=>testPad.buttons[i].pressed=true,i);
    await page.waitForFunction(i=>!!(PAD_INPUT.last & (1<<i)),i);
    await page.evaluate(i=>testPad.buttons[i].pressed=false,i);
    await page.waitForFunction(()=>!PAD_INPUT.last);
  };
  await padTap(9);assert.ok(await run(()=>G.state==='pause'));
  await run(()=>$('settingsBtn').focus());
  await padTap(0);assert.ok(await run(()=>$('settings').open));
  await padTap(4);assert.ok(await run(()=>$('settings').textContent.includes('D-pad')===false && document.querySelector('#settings [data-binding="KeyR"]').textContent==='X')); // LB wraps to CONTROLS, which shows the pad's buttons
  await padTap(1);assert.ok(await run(()=>!$('settings') && G.state==='pause' && document.activeElement.id==='settingsBtn'));
  await padTap(9);assert.ok(await run(()=>G.state==='play'));
  await run(()=>delete navigator.getGamepads);
  console.log('Polled simulated gamepad pause, settings navigation, select, cancel and resume passed');
  await key('Escape'); await page.click('#settingsBtn'); await page.click('[data-stab="controls"]'); await page.click('#controlReset');
  assert.ok(await run(()=>SAVE.controls.bind.KeyE==='KeyE'&&SAVE.controls.bind.KeyV==='KeyV'));
  await key('Escape'); await page.click('#resumeBtn');
  assert.ok(await run(()=>G.state==='play'));
  console.log('Multisize alerts, priority, grouping, pause, reset and resume passed');
} finally { await close(); }
