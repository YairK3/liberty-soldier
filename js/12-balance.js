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
/* What a cache holds for you now; the pickup and its message read it. Refuse a second claim even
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
function drawCachePrompt() {
  const p=G.player;
  if (p.dead || p.dropT>0 || CM.open || G.termPanel) return; // wPrompt itself stays quiet in a vehicle or with full hands
  for (const c of G.world.caches) if (!c.open && d2(c.x,c.y,p.x,p.y)<40**2) { wPrompt(c.x, c.y+v25Lift(groundZ(c.x,c.y)+44)-(V25.on?0:26), 4); break; }
}
