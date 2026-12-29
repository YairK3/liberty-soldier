/* Field logistics (the Cantor is in 04o-cantor). No new save fields. */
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
