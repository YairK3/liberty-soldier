// Accelerated long-play stress fixture. The 60 Hz world always advances in full.
// The driver teleports, protects HP, forces extraction and injects strike effects.
// Sparse drawing is intentional. For real-time frame pacing use smoke + scenes.
import {game} from './harness.mjs';
import assert from 'node:assert/strict';
const {page,context,close}=await game({freeze:true,seed:4909,init:()=>{localStorage.setItem('liberty.guide.seen','1');
  if(!localStorage.getItem('hive_drop_v1'))localStorage.setItem('hive_drop_v1','{"diffSet":true}');}});
try{
  const session=await context.newCDPSession(page);
  const mem=async label=>{
    await session.send('HeapProfiler.collectGarbage');
    const {usedSize,backingStorageSize}=await session.send('Runtime.getHeapUsage');
    const stats=await page.evaluate(()=>({
      t:Math.floor(G.time),level:G.level,preset:SAVE.graphics.preset,tiles:GT.map.size,
      decals:DECALS.length, effects:PARTS.length, reliefMiB:+(reliefPixels*4/1048576).toFixed(1),
      scarCount:G.world.scars?.length,actors:G.aliens.length,cap:G.maxAliens*2,
      lights:FX.lights?.length,clock:G.clock,departed:G.departed
    }));
    console.log(JSON.stringify({label,...stats,heapMiB:+(usedSize/1048576).toFixed(2),backingMiB:+(backingStorageSize/1048576).toFixed(2)}));
    assert(stats.actors<=stats.cap+1&&stats.reliefMiB<=48.1);
    return stats;
  };
  await page.evaluate(()=>{
    SAVE.sound=false; SAVE.difficulty=1;G.wantTut=false;deploy();
    G.intro=null;G.player.dropT=0;SAVE.graphics=graphicsPreset('Low');applyGraphics();
    window.longRun=(frames,seconds)=>{
      let peak=0,largest=0;
      for(let i=0;i<frames;i++){
        if(i%600===0){
          const t=Math.floor(G.time/10),x=400+(t*377)%2700;
          __g.tp(x,1000+(t*211)%1700);G.cam.x=G.player.x;G.cam.y=G.player.y;
          if(t%4===0)for(let n=0;n<8;n++)G.strikes.push({x:x+n*27-108,y:G.cam.y+85,r:80,dmg:150,t:.08,warn:true});
        }
        G.player.inv=5;simulationStep();
        if(i%600===6){
          updateHUD(STEP);draw(STEP);peak=Math.max(peak,GT.map.size);largest=Math.max(largest,G.aliens.length);
          if(G.state!=='play'||!G.aliens.concat([G.player]).every(a=>[a.x,a.y,a.hp].every(Number.isFinite)))throw Error('Non-finite actor or premature end');
        }
      }
      if(G.clock+1<seconds)throw Error('Clock did not advance');
      return {peak,largest};
    };
    draw(STEP);
  });
  await mem('initial');
  for(let i=1;i<=5;i++){
    const high=await page.evaluate(i=>longRun(60*301,301*i),i);
    console.log(JSON.stringify({interval:i,...high}));
    const stats=await mem('long');
    if(i===5)assert(stats.departed);
  }
  for(const [width,height,preset] of [[800,600,'Low'],[1920,800,'Auto'],[1280,720,'High']]){
    await page.setViewportSize({width,height});
    await page.evaluate(preset=>{
      SAVE.graphics=graphicsPreset(preset);applyGraphics();
      for (const level of [1,2,3,5,7,1]){
        startMission(level);G.state='play';G.intro=null;G.player.dropT=0;
        if(G.shuttle||G.sampleDrops.length||G.strikes.length||G.extractT>=0||G.calls.used)throw Error('Dirty deployment');
        for(let i=0;i<60;i++)simulationStep();
        updateHUD(1/60);draw(STEP);
      }
      __g.win();const e=G.world.extract;__g.tp(e.x,e.y);G.cam.x=e.x;G.cam.y=e.y;draw(STEP);
      startExtraction();
      for(let i=0;i<3630;i++){
        G.player.inv=10;simulationStep();
        if(i%120===0){updateHUD(STEP);draw(STEP);}
      }
      if(G.shuttle?.state!=='wait')throw Error('Shuttle failed to arrive');
    },preset);
    await mem('six deployments and extraction '+width+'x'+height);
  }
} finally{await close();}
