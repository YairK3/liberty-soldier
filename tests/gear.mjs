// Seeded fixed-step input runs. No campaign balancing claims.
// CAPTURE=1 node tests/gear.mjs saves the illustrated verification record.
import { game } from './harness.mjs';
import assert from 'node:assert/strict';
// A returning player: the first-launch questions (difficulty, then the guide) belong to smoke.mjs.
const { page, close } = await game({freeze:true, seed:161027, init:()=>{
  localStorage.setItem('liberty.guide.seen','1'); localStorage.setItem('hive_drop_v1','{"level":1,"diffSet":true}');
}});
const shot = async name => {
  if (!process.env.CAPTURE) return;
  await page.waitForTimeout(240);
  await page.screenshot({path:'docs/gear/' + name + '.jpg',quality:85});
};
try {
  await page.evaluate(() => {
    if ($('guide')?.open) $('guideSkip').click();
    $('diffPick')?.close(); // the first-launch question
    replaceSave({level: 1, best: 3, wins: 1, difficulty: 1, xp: 420, samples: {c: 4, r: 2}, tutDone: true,
      wpn: {rifle:{k:150,a:{optic:'scope',mag:'drum'}}}, loadout: DEFAULT_LOADOUT.slice()});
    startMission(1); showStart();
    // The Weaponry terminal holds the gear tools; just looking at it must not touch the save.
    const seen = JSON.stringify(SAVE);
    for (const tab of ['secondary', 'throwable', 'armour', 'primary']) TERM.go('weaponry', tab, null, true);
    TERM.setCompare(true); TERM.setCompare(false);
    if (JSON.stringify(SAVE) !== seen || TERM.id !== 'weaponry' || TERM.tabId !== 'primary') throw Error('weaponry render keeps the save failed');
    window.aim = (x,y) => { mouse.sx = VW/2 + (x-G.cam.x)*SCALE; mouse.sy = VH/2 + (y-G.cam.y)*SCALE; };
    window.step = (n=1) => {
      for(let k=0;k<n;k++) {
        simulationStep();
        // No render in the loop. Age the same transient lighting as a drawn frame.
        for (const light of LIGHTS) if (light.life>0) light.life -= STEP;
      }
    };
    window.look = () => { updateHUD(STEP); draw(STEP); };
    window.must = (cond, name) => { if(!cond) throw Error(name + ' failed'); };
    window.lane = id => { startRange(id); aim(2050,1800); look(); };
  });
  await shot('loadout');
  await page.click('.wpy #compareKit'); await shot('compare');
  await page.click('.kit-dialog summary');
  await page.evaluate(() => { document.querySelector('.kit-dialog details').scrollIntoView(); });
  await shot('specialists');
  await page.evaluate(() => {
    must(document.querySelectorAll('.kit-dialog details tbody tr').length===9,'all specialist weapons');
    must(document.querySelector('.kit-dialog tr.picked').textContent.includes('45'), 'drum mag in loadout');
    must(document.querySelector('#wpyStage[data-wid="rifle"]') && document.querySelector('#wpyDetail [data-stat="cap"] b').textContent==='045', 'equipped preview');
    const d=makeWeapon('rifle').def;
    must(d.mag===45 && d.range===875 && kitTime('rifle',d,'spitter')==='0.27 s','fitted numbers');
    must(shotTicks(d.rate)===8 && d===attDef('rifle'), 'fitted tick timing');
    must(primaryTip('rifle').includes('45 rounds') && primaryTip('rifle').includes('450/min'), 'fitted tooltip');
    for (const id of PRIMARIES) {
      const stock=WEAPONS[id];
      must(shotTicks(attApply(stock,['scope']).rate)>shotTicks(stock.rate), 'scope real interval cost for '+id);
    }
    // Player-picked modifiers are gone: an old save's list must not stretch the cooldowns the menus show or the mission uses.
    SAVE.mods=['slow']; must(briefCdMul()===1 && !playerMods().length,'old modifier picks ignored'); SAVE.mods=[];
    document.querySelector('.kit-dialog').close();
    const bad = {kits:[null, 7, {name:'Test',loadout:[null,'constructor','wrong']}]};
    must(sanitizeSave(bad).kits.length===1 && sanitizeSave({}).kits.length===0,'damaged preset filtering');
    must(!cleanLoadout(['constructor','__proto__',null,{},'extract','sunder']).length,'foreign IDs');
    const old=JSON.stringify(SAVE);
    const k=currentKit('A');
    for (const v of [{primary:'dmr'},{loadout:['walker']},{att:['hider']},{att:['hush','brake']},{loadout:[]},{loadout:['bad']}]) {
      must(!applyKit({...k,...v}) && JSON.stringify(SAVE)===old, 'invalid kit atomicity');
    }
  });
  await page.click('.wpy #presetKit'); await page.fill('#kitName','Alpha <ready>');
  await page.click('#kitStore button');
  await page.evaluate(() => {
    must(SAVE.kits.length===1 && document.querySelector('#wpyKits.open .kit-use b'), 'preset SAVE button stores the kit');
    must(document.querySelector('.kit-use b').textContent==='Alpha <ready>', 'safe preset name');
    const carry = sanitizeSave(JSON.parse(localStorage.getItem(SAVE_KEY)));
    must(carry.kits[0].att.join(',')==='scope,drum','attachments saved');
    SAVE.primary='shotgun'; SAVE.loadout=['sentry']; wpnRec('rifle').a={};
    document.querySelector('.kit-use').click();
    must(primaryId()==='rifle' && SAVE.loadout.length===5 && attDef('rifle').mag===45,'preset restored');
    window.prior = JSON.stringify(SAVE); window.disk = localStorage.getItem(SAVE_KEY);
  });
  console.log('G10/G11 · equipped stats, preset restore, invalid and locked slots');
  await page.click('.wpy #practiceKit');
  await page.evaluate(() => {
    step(12); look();
    must(G.range.lane===0 && curWeapon().id==='rifle' && curWeapon().ammo===45, 'range entry');
    $('rangeFit').click(); must(curWeapon().ammo===30, 'stock toggle');
    $('rangeFit').click(); must(curWeapon().ammo===45, 'fitted toggle');
    const shot = (x,y) => { aim(x,y); mouse.down = true; mouse.consumed=false; step(1); mouse.down=false; step(35); };
    must(!$('rangeCode').querySelector('[value="walker"]'),'locked vehicle ineligible');
    const [soft, front, rear] = G.range.targets;
    shot(front.x,front.y); must(front.hp===front.max && G.hitMark.kind==='bounce','plate block');
    shot(rear.x,rear.y); must(rear.max-rear.hp===36, 'weak hit');
    shot(soft.x,soft.y); must(soft.max-soft.hp===24,'unarmoured hit');
    mouse.down=true; step(50); mouse.down=false; must(soft.hp<=0 && G.kills===1 && SAVE.wpn.rifle.k===150,'primary practice kills excluded');
    look();
  });
  await shot('range');
  await page.selectOption('#rangeGun','mg');
  await page.evaluate(() => {
    must(curWeapon().id==='mg' && curWeapon().ammo===100,'support selected');
    $('rangeReset').click(); must(curWeapon().id==='mg' && G.kills===0 && G.aliens.length===3, 'range reset');
    for(const id of [...PRIMARIES,...SIDEARMS,'mg']) {
      const d=attDef(id);
      if (!isUnlocked(id)) continue;
      const w=makeWeapon(id);
      must(w.def===d && w.ammo===d.mag && w.mags===d.mags, id+' displayed stats');
    }
    G.clock=1499; G.carried={c:40,r:30}; orderTick(SAVE.order.k,10); G.result='win'; endMission(); quitPenalty(); saveGame();
    must(!quitCounts() && G.ord===0 && JSON.stringify(SAVE)===prior && localStorage.getItem(SAVE_KEY)===disk, 'simulated reward and quit guards');
    const oldSound = SAVE.sound;
    SAVE.sound=!oldSound; saveGame();
    must(JSON.parse(localStorage.getItem(SAVE_KEY)).sound===!oldSound,'settings still save during practice');
    SAVE.sound=oldSound; saveGame();
    pauseGame(); $('quitBtn').click();
    must(!G.range && G.state==='menu' && G.player.weapons[0].ammo===45 && !G.player.weapons[1] && G.clock===0, 'pause to briefing');
    must(TERM.id==='weaponry' && document.querySelector('#tBody .wpy [data-stat="cap"] b').textContent==='045', 'back on the weaponry screen');
  });
  console.log('G27 · stock, fitted and support kit, armour, damage, reset, isolated quit and reward handling');
  await page.evaluate(() => { openOperations(); $('ops-lessons').click(); step(4); look(); });
  await shot('patrol');
  await page.evaluate(() => {
    $('rangeNext').click();must(G.range.lane===2,'skip initial drill');
    lane(1);step(370);must(!G.detected && !G.range.ended,'patrol waits for a reader');
  });
  const run = async (lane, body) => {
    if (lane>1) await page.evaluate(i=>window.lane(i),lane);
    await page.evaluate(body);
    const result = await page.evaluate(() => {
      look();
      return {won:G.range.win,ended:G.range.ended,detected:G.detected, x:G.player.x, hp:G.player.hp,
        target:G.range.targets[0]?.x, lane:G.range.lane,clock:G.clock};
    });
    assert.equal(result.lane,lane);
    assert.equal(result.clock,0);
    assert.ok(result.won,JSON.stringify(result));
    console.log('G16 ·',lane,result.ended);
  };
  await run(1, () => {
    keys.KeyD=keys.AltLeft=true;step(199);clearKeys();
  });
  await run(2, () => { keys.KeyD=keys.AltLeft=true;step(60);clearKeys();meleeAttack();step(2); });
  await run(3, () => {
    step(320);must(!G.range.win && G.range.ended && G.calls.used===1,'failed call drill');
    $('rangeReset').click();step(120);must(G.calls.caller,'real call');
    aim(1982,1800);mouse.down=true;step(31);clearKeys();
  });
  await run(4, () => { aim(1800,1800);throwGrenade();step(120);keys.KeyA=true;step(120);clearKeys();step(340); });
  await run(5, () => {
    keys.KeyW=true;step(38);keys.KeyW=false;keys.KeyD=true;step(93);
    keys.KeyD=false;keys.KeyS=true;step(38);clearKeys();
    aim(1932,1800);mouse.down=true;step(21);clearKeys();
  });
  await run(6, () => { aim(1990,1800);throwGrenade();step(125); });
  await run(7, () => { keys.KeyD=true;step(59);clearKeys();interact();step(); });
  await run(8, () => { keys.KeyD=true;step(68);clearKeys();step(3); });
  await run(9, () => { keys.KeyD=true;step(66);clearKeys();interact();must(G.termPanel,'terminal');for (const d of G.termPanel.t.code) termArrow(d);step(186); });
  await run(10, () => {
    keys.KeyD=true;step(60);clearKeys();must(inExtractZone(),'pad terminal');openMenu();
    for(const k of CALLIN_BY_ID.extract.code) menuArrow(k);
    must(G.shuttle?.state==='wait','shuttle present');
    keys.KeyA=true;step(78);clearKeys();step(90);
  });
  await shot('boarding');
  await page.evaluate(() => {
    lane(11); step(20); must(G.aliens.length===6,'controlled live group');
    killPlayer();must(!G.player.dead && G.deaths===0 && G.range.ended,'practice death');
    $('rangeExit').click();must(!G.range && G.state==='menu' && JSON.stringify(SAVE)===prior && localStorage.getItem(SAVE_KEY)===disk,'all lessons isolated');
    G.wantTut=true;deploy();G.intro=null;G.player.dropT=0;step(180);killPlayer();must(!G.player.dead && G.clock===0,'tutorial protection');
    G.kills=6;G.uses.walker=2;G.cd.sentry=60;G.strikes.push({t:3});G.carried.r=5;
    endTutorial(true);must(!G.tut && G.kills===0 && !G.uses.walker && !G.cd.sentry && G.strikes.length===0 && G.carried.r===0 && G.state==='play','fresh handoff');
    startTutorial();G.player.dropT=0;G.tut.i=TUT_STEPS.length-1;G.tut.next=true;step();
    must(!G.tut && G.state==='play' && G.clock===0,'tutorial completion');
    G.state='menu'; startMission(1);showStart();
  });
  console.log('G16/G27 · live group, lethal damage, tutorial skip, replay and handoff');
  await page.evaluate(() => {
    SAVE.unlocked.push('walker','rover','barrier');
    saveGame(); window.vehicleSave = localStorage.getItem(SAVE_KEY);
    lane(0); const p=G.player; aim(1960,1800);
    const wall=CALLIN_BY_ID.barrier, walker=CALLIN_BY_ID.walker;
    CM.ready=wall;
    const preview=beaconTarget(wall);must(!preview.reason,'clear wall preview');throwBeacon();
    const b=G.beacons[0];
    must(b.tx===preview.x && b.ty===preview.y && b.flight===preview.flight && b.delay===preview.delay && b.ang===preview.ang, 'shared target');
    p.y-=160;step(220);
    must(EMP.list.length===1 && EMP.list[0].base===preview.ang && EMP.list[0].x===preview.x && EMP.list[0].y===preview.y, 'wall orientation after moving');
    CM.ready=walker;aim(preview.x,preview.y);
    must(beaconTarget(walker).reason,'blocked preview');throwBeacon();
    must(CM.ready===walker && usesLeft(walker)===2 && !G.cd.walker && !G.beacons.length, 'blocked deployment preserves stock');
    cancelReady();must(!CM.ready && usesLeft(walker)===2,'cancelled deployment');
    aim(1990,1640); CM.ready=walker; G.departed=true;throwBeacon();
    must(usesLeft(walker)===2 && !G.beacons.length,'interrupted by departure');G.departed=false;
    const t=beaconTarget(walker); throwBeacon();must(usesLeft(walker)===1,'exactly one charge spent');
    spawnEmplace('barrier',t.x,t.y,t.ang);step(256);
    must(usesLeft(walker)===2 && !G.cd.walker && !G.walkers.length,'landing conflict refunded once');
    lane(0);CM.ready=CALLIN_BY_ID.strafe;aim(2020,1800);
    const c=CM.ready, t2=beaconTarget(c), n=G.falcon.uses[c.id];
    throwBeacon();throwBeacon();must(G.beacons.length===1 && G.falcon.uses[c.id]===n-1, 'one jet charge');
    step(47);
    must(G.strikes.length && G.strikes.every(s=>inShape(strikeShape(c),t2.x,t2.y,t2.ang,s.x,s.y,0)),'directional jet inside footprint');
    lane(0);const [target,front,rear]=G.range.targets;
    const turr={type:'sentry',x:1800,y:1800};
    must(pickTurretTarget(turr)?.a===target,'sentry chooses soft target');
    target.hp=rear.hp=0;
    must(!pickTurretTarget(turr),'sentry avoids hard plate');
    front.x=G.player.x+20;front.y=G.player.y;
    must(!safeSentryShot({...turr,type:'rsentry',target:front}) && !safeSentryShot({...turr,type:'mortar',target:front}), 'moved into unsafe radius');
    lane(0);
    $('rangeCode').value='barrier'; $('rangeCode').dispatchEvent(new Event('change'));
    openMenu();for (const dir of wall.code) menuArrow(dir);
    must(CM.ready===wall,'selected wall code');
    aim(1635,1790);look();
  });
  await shot('wall');
  await page.selectOption('#rangeCode','walker');
  await page.evaluate(() => {
    must(G.active[0].id==='walker' && !SAVE.loadout.includes('walker'),'temporary slot');
    openMenu();for(const d of CALLIN_BY_ID.walker.code)menuArrow(d);
    aim(1910,1800);throwBeacon();step(275);
    must(G.walkers.length===1 && usesLeft(CALLIN_BY_ID.walker)===1,'deployed via code');
    keys.KeyD=true;step(30);clearKeys();interact();step(10);
    must(G.player.mech && G.walkers[0].pilot,'boarded');
    look();
  });
  await shot('walker');
  await page.evaluate(() => {
    $('rangeReset').click();
    must(!G.player.mech && !G.walkers.length && usesLeft(CALLIN_BY_ID.walker)===2,'practice vehicle recovery');
    $('rangeExit').click();
    must(!G.active.some(c=>c.id==='walker') && localStorage.getItem(SAVE_KEY)===vehicleSave,'temporary slot removed');
    lane(0);
    const c = CALLIN_BY_ID.precision;
    G.world.rocks.push({x:1950,y:1800,r:22}); indexRock(G.world,G.world.rocks[0]);
    aim(1950,1800); CM.ready=c;
    const t=beaconTarget(c);
    must(t.moved && !t.reason && freeSpot(t.x,t.y,18),'adjusted strike preview');
    must(!!beaconTarget(CALLIN_BY_ID.sentry).reason,'solid pod placement');
    throwBeacon();
    step(Math.floor(t.eta*60)-2);must(!G.booms.length,'no early impact');
    step(5);must(G.booms.some(b=>b.x===t.x && b.y===t.y),'terrain-adjusted impact and delay');
    must(podDanger(1800,1800,0) && !podDanger(1831,1800,0),'pod safety radius');
    for(const power of [0,3]) {
      SAVE.ship.targeting=power;
      for(const kind of ['strafe','precision','cluster','heavy','napalm','barrage','napalm2','salvo']){
        const c = CALLIN_BY_ID[kind], sh=strikeShape(c);
        G.strikes.length=0; triggerCallin({x:2100,y:1800,ang:1.01,c});
        must(G.strikes.length && G.strikes.every(s=>inShape(sh,2100,1800,1.01,s.x,s.y,-Math.max(s.r,s.fire||0)+1e-4)),kind+' scatter and splash bounds');
      }
    }
    delete SAVE.ship.targeting; $('rangeExit').click();

  });
  console.log('G11 · preview, wall rotation, cancellation, departure, refund, charges and sentry safety');
  await page.evaluate(() => {
    // Isolate the comparison assumptions. Use real shot/reload cadence, apply
    // the emitted direct hits to fresh aware targets with no travel or spread.
    lane(0); aim(1430,1800);
    for (const id of [...PRIMARIES,'mg',...SIDEARMS]) {
      const d=attDef(id);
      for (const type of ['spitter','spewer','brute']) {
        const p=G.player, w=makeWeapon(id);
        p.cur=PRIMARIES.includes(id)?0:d.side?2:1;p.weapons[p.cur]=w;
        p.fireT=p.burstN=p.reloadT=0;p.trigLock=false;mouse.consumed=false;
        const dummy={x:1300,y:1800,ang:0,d:ALIENS[type],type,aggro:true,
          vx:0,vy:0,max:ALIENS[type].hp*DIFFS[1].hp,r:ALIENS[type].r};
        dummy.hp=dummy.max;
        let frame=0, darts=0;
        for(;frame<1200;frame++){
          mouse.down=!d.burst || !p.trigLock;const prev=G.shots;step();
          for(let k=prev;k<G.shots;k++){ damageAlien(dummy,d.dmg,type==='brute'?1:-1,0,true,d.pen); if(d.boom&&++darts%d.boom[0]===0)damageAlien(dummy,gprBoom(d.boom[0]),type==='brute'?1:-1,0,true,3); }
          if(dummy.hp<=0)break;
        }
        clearKeys();
        const observed=frame===0?'1 hit':(frame/60).toFixed(2)+' s';
        const shown=kitTime(id,d,type,type==='brute');
        must(observed===shown, id+' '+type+' expected '+shown+' observed '+observed);
      }
    }
    leaveRange();
  });
  console.log('G10 · 24 measured direct-hit timings against the comparison');
} finally { await close(); }
