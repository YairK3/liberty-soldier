/* Field logistics and the Cantor encounter. No new save fields. */
function supplyBrief(w) {
  const dry = w.hazard === 'heat';
  const hint = (dry ? 'Heat halves cache refills. Each item rounds up. ' : '') +
    'Gold squares restore missing supplies. A full kit gets samples. ' +
    'After departure only ground stores, dropped pods and packs remain. ' +
    'The courier wreck restores reserve ammo and one stim.';
  return '<span class="chip" data-tip="' + hint + '">' + w.caches.length + ' CACHES' + (dry ? ' · HALF STOCK' : '') + '</span>';
}
/* A refill can never throw away the bonus magazine from Engineering, or
   consume a reserve magazine a second time. Infinite weapons need nothing. */
function reserveGain(w, fraction) {
  if (!w || w.def.inf || !w.def.maxMags) return 0;
  return Math.min(Math.max(0, w.def.maxMags - w.mags), Math.ceil(w.def.maxMags * fraction));
}
function replenish(p, fraction) {
  for (const w of p.weapons) if (w) w.mags += reserveGain(w, fraction);
}
/* The label and pickup run the same pure quote. Refuse a second claim even
   if two interactions reference the same world object in a simulation tick. */
function cacheContents(p, w) {
  const k = (hasModule('logistics', 3) ? 2 : 1) * (w.hazard === 'heat' ? 0.5 : 1);
  const fraction = k * G.diff.cacheAmmo;
  const ammo = p.weapons.reduce((sum, wp) => sum + reserveGain(wp, fraction), 0);
  const dog = p.pack?.maxAmmo ? Math.min(100 * k, Math.max(0, p.pack.maxAmmo - p.pack.ammo)) : 0;
  const nades = clamp(maxNades() - p.nades, 0, Math.ceil(G.diff.cacheKit * k));
  const stims = clamp(maxStims() - p.stims, 0, Math.ceil(G.diff.cacheKit * k));
  const samples = ammo || dog || nades || stims ? 0 : (k >= 2 ? 3 : 2);
  const label = [[ammo,'MAG'],[dog,'DOG'],[nades,'NADE'],[stims,'STIM'],[samples,'SAMPLE']]
    .filter(([n]) => n).map(([n,key]) => '+' + n + ' ' + key).join('  ·  ');
  return { fraction, ammo, dog, nades, stims, samples, label };
}
function drawCacheQuote() {
  const p=G.player;
  if (p.dead || p.dropT>0 || p.mech || p.car || p.emp || CM.open || G.termPanel || carrying()) return;
  for (const c of G.world.caches) {
    const dd=d2(c.x,c.y,p.x,p.y);
    if (c.open || dd >= 145 ** 2) continue;
    const near=dd<40**2, k=navK()/(SCALE*V25.KY), y=c.y+v25Lift(groundZ(c.x,c.y)+44)-(V25.on?0:26);
    wLabel(near ? usePrompt()+' OPEN CACHE' : 'SUPPLY CACHE', c.x,y-(near?24:23)*k,near?'#ffd23c':'#e0c84a'); // drawn by 09c-markers
    wLabel(cacheContents(p,G.world).label, c.x,y,'#eff6ee');
    break;
  }
}
function fieldLabel(label,x,y,col) {
  ctx.font='bold 13px "Barlow Condensed",sans-serif';
  ctx.textAlign='center'; ctx.textBaseline='middle';
  const width=ctx.measureText(label).width+18;
  x=clamp(x,width/2+4,VW-width/2-4);
  ctx.fillStyle='rgba(12,17,23,.94)'; ctx.fillRect(x-width/2,y-10,width,20);
  ctx.fillStyle=col; ctx.fillRect(x-width/2,y-10,3,20); ctx.fillText(label,x,y+1);
}

/* A tagged patrol broadcasts its current destination for the remaining tag
   lifetime. This is its heading, not a ray that predicts a route through rock. */
function reconTrack(t) {
  const a=t.a, pt=a.patrol;
  if (!pt || !sneakOn(G.player) || a.hp<=0 || a.aggro || a.rally || a.inspectT>0 || t.t<=0) return null;
  const dx=pt.wx+a.offX-a.x, dy=pt.wy+a.offY-a.y, d=Math.hypot(dx,dy);
  if (d<20) return null;
  const k=Math.min(1,150/d);
  return { x:a.x+dx*k, y:a.y+dy*k, count:pt.members.reduce((n,m)=>n+(m.hp>0?1:0),0) };
}
function drawReconTrack(t,x,y) {
  const q=reconTrack(t);
  if (!q) return;
  const [sx,sy]=stealthScr(q.x,q.y);
  ctx.save(); ctx.globalAlpha=Math.min(1,t.t);
  ctx.lineWidth=2; ctx.strokeStyle='#83f7e0'; ctx.setLineDash([6,5]);
  ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(sx,sy);ctx.stroke();ctx.setLineDash([]);
  ctx.save();ctx.translate(sx,sy);ctx.rotate(Math.atan2(sy-y,sx-x));ctx.beginPath();
  ctx.moveTo(-9,-6);ctx.lineTo(1,0);ctx.lineTo(-9,6);ctx.stroke();ctx.restore();
  fieldLabel('PATROL  ×'+q.count,sx,sy+18,'#95ffed');ctx.restore();
}

/* Cantor. The lane and resonant impact marks are locked at wind-up. Recovery
   exposes the existing armoured brute's core. A frantic second phase adds two
   lateral impacts, but overlapping circles can still deal only one hit. */
const CANTOR={ready:5, dash:6, pulse:7, exposed:8, speed:390, dashTime:0.83, impactR:76};
function cantorRecover(a) {
  a.state=CANTOR.exposed; a.open=true;
  a.stT=a.wind=a.roared?1.45:1.9;
  a.vx=a.vy=0;
  a.marks=null;
}
function cantorStep(a,dt,p,dx,dy,dist,alive) {
  a.stT-=dt;
  FLY.x=FLY.y=FLY.s=0;
  if(!a.state){
    heavyTurn(a,dx,dy,dt,HEAVY_TURN*1.4);
    FLY.x=Math.cos(a.ang);FLY.y=Math.sin(a.ang);
    FLY.s=a.d.speed*G.diff.speed*(a.roared?1.3:1);
    if(!alive||a.stT>0||dist>390||!a.los||(G.world.h25&&h25Round(a))||Math.abs(angDiff(a.ang,Math.atan2(dy,dx)))>.55)return;
    a.chx=dx/dist; a.chy=dy/dist; a.ang=Math.atan2(dy,dx);
    a.vx=a.vy=FLY.s=0;
    if(a.songNext||dist>330){
      a.state=CANTOR.pulse;
      a.marks=[{x:p.x,y:p.y}];
      if(a.roared) for(const side of [-1,1])a.marks.push({x:p.x-a.chy*side*132,y:p.y+a.chx*side*132});
      a.stT=a.wind=a.roared?1.1:1.3;
      a.songNext=false;
    }else{
      a.state=CANTOR.ready;a.songNext=true;
      a.stT=a.wind=a.roared ? .8 : 1;
    }
    AU.play('roar',0,a.x,a.y);
  }else if(a.state===CANTOR.ready){
    if(a.stT<=0){a.state=CANTOR.dash;a.stT=CANTOR.dashTime;a.hitDone=false;}
  }else if(a.state===CANTOR.dash){
    FLY.x=a.chx;FLY.y=a.chy;FLY.s=CANTOR.speed;
    if(!a.hitDone&&alive&&dist<a.r+p.r+6){
      a.hitDone=true;bugHit(a.d.dmg*1.2,a);
    }
    if(a.stT<=0){FLY.s=0;cantorRecover(a);}
  }else if(a.state===CANTOR.pulse&&a.stT<=0){
    let hit=false;
    for(const m of a.marks){
      if(d2(m.x,m.y,p.x,p.y)<CANTOR.impactR**2)hit=true;
      burst(m.x,m.y,14,'#ffb842',140,.4,3);
      G.booms.push({x:m.x,y:m.y,r:CANTOR.impactR,t:0,max:.28,color:'255,170,70',stun:1});
    }
    if(hit&&alive&&lineOfSight(a.x,a.y,p.x,p.y))bugHit(30,a);
    AU.play('boom',0,a.x,a.y);cantorRecover(a);
  }else if(a.state===CANTOR.exposed&&a.stT<=0){
    a.open=false;a.state=0;a.stT=a.roared ? .55 : 1;
  }
}
function drawCantor() {
  const a=G.alpha, z=SCALE;
  if(!a || a.hp<=0 || !a.state || !a.aggro || G.player.dead)return;
  const [x,y]=stealthScr(a.x,a.y);
  const col=a.open?'#91ffcf':'#ffb062';
  const icon=a.open?'CORE OPEN  ×2':a.state===CANTOR.pulse?'RESONANCE':a.state===CANTOR.ready?'CHARGE':'RUSH';
  ctx.save();ctx.lineWidth=2;
  ctx.fillStyle='rgba(255,73,12,.14)';ctx.strokeStyle=col;
  if(a.state===CANTOR.ready){
    ctx.save();ctx.translate(x,y);ctx.rotate(a.ang);
    const len=CANTOR.speed*CANTOR.dashTime*z,r=(a.r+G.player.r+6)*z;
    ctx.fillRect(0,-r,len,2*r);ctx.setLineDash([9,6]);ctx.strokeRect(0,-r,len,2*r);
    ctx.setLineDash([]);
    for(let i=45;i<len-10;i+=38){
      ctx.beginPath();ctx.moveTo(i-8,-10);ctx.lineTo(i,0);ctx.lineTo(i-8,10);ctx.stroke();
    }
    ctx.restore();
  }else if(a.state===CANTOR.pulse){
    for(const m of a.marks){
      const [mx,my]=stealthScr(m.x,m.y),r=CANTOR.impactR*z;
      ctx.beginPath();ctx.arc(mx,my,r,0,TAU);ctx.fill();ctx.stroke();
      ctx.beginPath();ctx.arc(mx,my,r*clamp(a.stT/a.wind,0,1),0,TAU);ctx.stroke();
    }
  }else if(a.open){
    ctx.beginPath();ctx.arc(x,y,a.r*1.55*z,0,TAU);ctx.stroke();
  }
  if(x>-40&&x<VW+40&&y>-40&&y<VH+40){
    const by=y-a.r*z*1.6-22;
    fieldLabel((a.roared?'II   ':'I   ')+icon+'  '+Math.max(0,a.stT).toFixed(1)+'s',x,by,col);
    ctx.fillStyle='#191b20';ctx.fillRect(x-56,by+11,112,5);
    ctx.fillStyle=col;ctx.fillRect(x-56,by+11,112*clamp(a.hp/a.max,0,1),5);
  }
  ctx.restore();
}
