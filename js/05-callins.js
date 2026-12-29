/* ===================== stratagems: loadout, arrow-code menu, beacons, strikes, pods, sentries, area effects ===================== */
const CM = G.menu;
const MAX_LOADOUT = 5;
const CALLIN_BY_ID = {};
CALLINS.forEach(c => { CALLIN_BY_ID[c.id] = c; });
/* sanity check: no code may be a prefix of another (otherwise the longer one could never be typed) */
CALLINS.forEach(a => CALLINS.forEach(b => { if (a !== b && b.code.startsWith(a.code)) console.warn('Stratagem code clash:', a.id, b.id); }));

/* the loadout picked on the briefing screen, plus extraction (always available once objectives are done) */
function cleanLoadout(list) {
  const out = [];
  for (const id of Array.isArray(list) ? list : []) if (typeof id === 'string' && Object.hasOwn(CALLIN_BY_ID, id) && CALLIN_BY_ID[id].kind !== 'extract' && !CALLIN_BY_ID[id].bonus && !out.includes(id) && out.length < MAX_LOADOUT) out.push(id);
  return out;
}
function buildActive() {
  SAVE.loadout = cleanLoadout(SAVE.loadout).filter(isUnlocked); // a locked id in an edited or damaged save isn't issued
  const bonus = CALLINS.filter(c => c.bonus && (G.bonus[c.id] || 0) > 0); // uplink rewards and objective stratagems (Sunder Charge, 06c)
  G.active = SAVE.loadout.map(id => CALLIN_BY_ID[id]).concat(bonus, [CALLIN_BY_ID.extract]);
}
/* uplink rewards */
function grantBonus(id, n) {
  G.bonus[id] = (G.bonus[id] || 0) + n;
  buildActive();
  const c = CALLIN_BY_ID[id];
  msg('Bonus: ' + c.name + ' ×' + n, '#ff9a1e');
  AU.play('pickup');
}

function inExtractZone() { // standing at the landing pad terminal
  const p = G.player, tm = G.world.extract.term;
  return !p.dead && !!tm && d2(p.x, p.y, tm.x, tm.y) < 50 * 50;
}
function callinVisible(c) { return c.kind !== 'extract' || (!G.arcade && G.phase === 'exfil'); }
function callinReady(c) {
  if (c.kind === 'extract') return !G.arcade && G.phase === 'exfil' && G.extractT < 0 && !G.shuttle && inExtractZone();
  if (c.bonus && !((G.bonus[c.id] || 0) > 0)) return false;
  if (c.uses && usesLeft(c) <= 0) return false;
  if (jammed()) return false;
  if (c.falcon) return G.falcon.rearm <= 0 && (G.falcon.uses[c.id] || 0) > 0 && (G.cd[c.id] || 0) <= 0;
  return (G.cd[c.id] || 0) <= 0;
}
/* stratagems are blocked within 500 of a living spore tower, during an ion storm, and once the destroyer has left orbit */
function jamReason() {
  const t = G.world.tower, p = G.player;
  if (G.departed) return 'The destroyer has left orbit';
  if (G.hz && G.hz.on > 0 && G.hz.k === 'ion') return 'Ion storm: stratagems offline';
  if (t && !t.dead && d2(p.x, p.y, t.x, t.y) < 500 * 500) return 'Stratagems jammed: destroy the spore tower';
  return '';
}
function jammed() { return !!jamReason(); }
/* Falcon-1: each jet strike has a few uses, then rearms on its own (Orbital Cannons and the Hangar shorten it) */
function falconRearm(c) { return (c && c.rearm || FALCON_REARM) * G.diff.cd * cdFactor() * (hasPerk('cd') ? 0.9 : 1) * (hasModule('hangar', 3) ? 0.7 : 1); }
/* the real danger area of a stratagem (matches the code that spawns the blasts), used for the aim preview and beacon */
function tgtMul() { return 1 + 0.1 * moduleLvl('targeting'); }
function strikeShape(c) {
  const k = tgtMul();
  if (c.shape) return c.shape(k); // gear packs (02c)
  switch (c.kind) {
    case 'strafe': return { len: 440 + 104 * k + 34, half: 52 * k + 17 };
    case 'napalm': return { len: 320 + 100 * k, half: 50 * k };
    case 'cluster': return { r: 150 + 50 * k };
    case 'barrage': return { r: 190 + 85 * k };
    case 'heavy': return { r: 150 * k };
    case 'precision': return { r: 75 * k };
    case 'gas': return { r: 130 * k };
    case 'stun': return { r: 180 * k };
    case 'napalm2': return { r: 175 + 58 * k };
    case 'nuke': return { r: 370 };
    case 'laser': return { r: 60 };
    case 'mines': return { r: 150 + (hasModule('robotics', 2) ? 78 : 62) };
    case 'battery': return { r: SALVO_SPREAD + SALVO_R * k }; // Battery Salvo (06d)
  }
  return c.pod === 'shield' ? { r: 115 } : arsShape(c); // round-6 strikes (05d-arsenal)
}
function inShape(sh, cx, cy, ang, px, py, pad) {
  if (!sh) return false;
  if (sh.r) return d2(px, py, cx, cy) < (sh.r + pad) ** 2;
  if (sh.along) { const dx = px - cx, dy = py - cy, u = dx * Math.cos(ang) + dy * Math.sin(ang) - sh.fwd, v = -dx * Math.sin(ang) + dy * Math.cos(ang); return Math.abs(u) < sh.len / 2 + pad && Math.abs(v) < sh.half + pad; } // a lane along the throw, starting fwd ahead (Creeping Barrage)
  const la = ang + Math.PI / 2, dx = px - cx, dy = py - cy, u = dx * Math.cos(la) + dy * Math.sin(la), v = -dx * Math.sin(la) + dy * Math.cos(la);
  return Math.abs(u) < sh.len / 2 + pad && Math.abs(v) < sh.half + pad;
}
function throwRange(c) { return c && c.range ? c.range : c && (c.kind === 'barrage' || c.kind === 'heavy' || c.kind === 'napalm2' || c.kind === 'nuke') ? 450 : 380; }
function callinCd(c) { return c.cd * G.diff.cd * cdFactor() * (hasPerk('cd') ? 0.9 : 1) * (c.id === 'resupply' && hasModule('logistics') ? 0.75 : 1); }
function usesLeft(c) { return c.uses - ((G.uses && G.uses[c.id]) || 0); } // stratagems with a per-mission limit (the walker)
function falconMax(c) { return c.falcon + Math.min(2, moduleLvl('hangar')); }
function falconReset() { G.falcon.rearm = 0; G.falcon.re = {}; for (const c of CALLINS) if (c.falcon) G.falcon.uses[c.id] = falconMax(c); }
function openMenu() {
  const p = G.player;
  if (p.dead || p.dropT > 0 || CM.ready) return;
  CM.open = true; CM.input = '';
}
function closeMenu() { CM.open = false; CM.input = ''; }
function cancelReady() { CM.ready = null; }

function notReadyReason(c) {
  if (c.kind === 'extract') return 'call it at the pad terminal';
  if (jammed()) return jamReason();
  if (c.bonus && !((G.bonus[c.id] || 0) > 0)) return 'no uses left';
  if (c.uses && usesLeft(c) <= 0) return 'no uses left';
  const cd = G.cd[c.id] || 0;
  if (c.falcon && G.falcon.re[c.id]) return 'rearming, ' + fmtTime(cd + 0.99);
  if (cd > 0) return 'ready in ' + fmtTime(cd + 0.99);
  return 'not ready';
}
const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
function menuArrow(dir, key) {
  if (!CM.open || CM.ready) return;
  const arrowKey = !!key && key.startsWith('Arrow');
  if (!CM.input) CM.via = arrowKey ? 'arrows' : 'wasd';
  if (CM.via === 'arrows' && key && !arrowKey) return; // typing with the arrows: WASD keeps moving you
  const inp = CM.input + dir;
  let match = null, any = false, waitMatch = null, anyWait = false;
  for (const c of G.active) {
    if (!callinVisible(c) || !c.code.startsWith(inp)) continue;
    if (callinReady(c)) { any = true; if (c.code === inp) match = c; }
    else { anyWait = true; if (c.code === inp) waitMatch = c; }
  }
  if (!any && waitMatch) { // a full code for something that isn't ready: say why instead of a bare buzz
    CM.input = ''; CM.err = 0.35; AU.play('err');
    msg(waitMatch.name + ': ' + notReadyReason(waitMatch), '#ff9a6a');
    return;
  }
  if (!any && anyWait) { CM.input = inp; AU.play('beep', inp.length); return; } // keep accepting arrows so the code can finish
  if (!any) {
    CM.input = ''; CM.err = 0.35; AU.play('err');
    if (G.phase === 'exfil' && CALLIN_BY_ID.extract.code.startsWith(inp) && !inExtractZone()) msg('Call extraction at the pad terminal', '#ffd23c');
    else if (jammed()) msg(jamReason(), '#ff9a3a');
    return;
  }
  CM.input = inp; AU.play('beep', inp.length);
  if (match) {
    CM.input = ''; CM.mute = {}; for (const k of MOVE_KEYS) if (keys[k]) CM.mute[k] = 1; // the last code key doesn't walk you off until released
    AU.play('lock'); CM.flashId = match.id; CM.flashT = 0.35;
    if (match.kind === 'extract') { startExtraction(); closeMenu(); }
    else { CM.ready = match; CM.open = false; mouse.consumed = true; }
  }
}

function throwBeacon() {
  const c = CM.ready, p = G.player;
  if (!c || p.dead) return;
  if (jammed() && c.kind !== 'extract') { msg(jamReason(), '#ff9a3a'); AU.play('err'); return; }
  const t = beaconTarget(c);
  if (t.reason) { msg(t.reason + ' · no charge spent', '#ff9a3a'); AU.play('err'); return; }
  G.beacons.push({ c, x: p.x, y: p.y, sx: p.x, sy: p.y, tx: t.x, ty: t.y, h: 0, t: 0,
    flight: t.flight, landed: false, timer: t.delay, delay: t.delay, ang: t.ang });
  thrBeacon(p, G.beacons[G.beacons.length - 1]); // the arm, the arc (04n-throw)
  if (c.falcon) { // jet strike: use a charge; each strike rearms on its own once its charges are gone
    G.falcon.uses[c.id]--; G.cd[c.id] = 2;
    if (G.falcon.uses[c.id] <= 0) { G.cd[c.id] = falconRearm(c); G.falcon.re[c.id] = 1; msg(c.name + ' rearming', '#ff9a6a'); }
  } else G.cd[c.id] = callinCd(c);
  if (c.uses) { G.uses[c.id] = (G.uses[c.id] || 0) + 1; if (usesLeft(c) <= 0) G.cd[c.id] = 0; }
  CM.ready = null; G.stratUsed++; awCalled(c.id); statCall(c); bark('throw');
  if (G.range?.trial === c.id) G.range.deployed = true;
  if (c.bonus) { G.bonus[c.id]--; buildActive(); }
  if (c.kind === 'nuke') { msg('NUKE INBOUND. Get clear!', '#ff5a3c'); AU.play('siren'); }
  THR.lock = 0.3; // no shot until the arm is back (04n-throw)
  AU.play('throw');
}

const GAS_BOOMS = [];
function updateCallins(dt) {
  if (G.fires.length > 80) G.fires.splice(0, G.fires.length - 80); // napalm, gas and barrage spam can't grow these without end
  if (G.gas.length > 40) G.gas.splice(0, G.gas.length - 40);
  if (G.booms.length > 80) G.booms.splice(0, G.booms.length - 80);
  for (const id in G.cd) if (G.cd[id] > 0) {
    G.cd[id] = Math.max(0, G.cd[id] - dt);
    if (G.cd[id] <= 0) { // off cooldown: refill a rearming jet strike, then ping and flash the icon if it's equipped
      const c = CALLIN_BY_ID[id];
      const wasRe = G.falcon.re[id]; if (wasRe) { delete G.falcon.re[id]; G.falcon.uses[id] = falconMax(c); }
      if (c && G.active.includes(c) && (!c.falcon || wasRe) && c.kind !== 'extract' && G.state === 'play') { AU.play('ready'); CM.flashId = id; CM.flashT = 0.6; if (c.cd >= 40 || wasRe) msg(c.name + ' ready', '#7dff8a'); }
    }
  }
  CM.err = Math.max(0, CM.err - dt);
  if (G.falcon.rearm > 0) { G.falcon.rearm -= dt; if (G.falcon.rearm <= 0) { falconReset(); msg('Falcon-1 rearmed', '#7dff8a'); } } CM.flashT = Math.max(0, (CM.flashT || 0) - dt);

  // beacons
  for (let i = G.beacons.length - 1; i >= 0; i--) {
    const b = G.beacons[i];
    b.t += dt;
    if (!b.landed) {
      const f = Math.min(1, b.t / b.flight);
      b.x = lerp(b.sx, b.tx, f); b.y = lerp(b.sy, b.ty, f); b.h = thrBeaconH(b, f);
      if (Math.random() < 0.7) part(b.x, b.y - b.h, 0, 0, 0.6, 2.6, 'rgba(200,200,200,.35)', 0.9, 6); // smoke trail
      if (f >= 1) {
        b.landed = true; b.h = 0; thrPlant(b);
        // Static terrain has already been resolved in the shared preview.
        const big = G.aliens.find(a => a.hp > 0 && (a.type === 'brute' || a.type === 'charger' || a.type === 'titan' || a.type === 'spewer' || a.d.hvy) && d2(a.x, a.y, b.x, b.y) < (a.r + 12) ** 2);
        if (big && b.c.kind !== 'pod' && b.c.kind !== 'nuke' && b.c.kind !== 'barrage') { b.stick = big; thrStick(b, big); msg('Beacon stuck to ' + (/^[aeiou]/i.test(big.d.name) ? 'an ' : 'a ') + big.d.name.toLowerCase() + '!', '#ff9a6a'); } // sticky beacon
      }
      continue;
    }
    if (b.stick && b.stick.hp > 0) { b.x = b.stick.x; b.y = b.stick.y; }
    b.timer -= dt;
    b.beepT = (b.beepT || 0) - dt;
    if (b.beepT <= 0) { AU.play('beacon', 0, b.x, b.y); b.beepT = b.timer < 1 ? 0.18 : 0.66; } // 1.5 Hz, faster in the last second
    if (b.c.kind === 'precision' && !b.whistled && b.timer <= 0.8) { b.whistled = true; AU.play('whistle', 0, b.x, b.y); }
    if (b.timer <= 0) { triggerCallin(b); G.beacons.splice(i, 1); }
  }
  // scheduled strikes
  for (let i = G.strikes.length - 1; i >= 0; i--) {
    const s = G.strikes[i];
    s.t -= dt;
    if (s.warn && !s.whistled && s.t <= (s.meteor ? 1.3 : 0.8)) { s.whistled = true; AU.play(s.meteor ? 'meteorfall' : 'whistle', 0, s.x, s.y); }
    if (s.t <= 0) {
      G.blastSrc = s.src || (s.meteor ? 'a meteor' : s.sentry ? 'your mortar sentry' : 'your own stratagem'); if (s.meteor) G.boomSnd = 'meteorhit'; G.ally = !!(s.sentry || s.meteor); fx2Kind(s.fire ? 'c' : s.sentry ? 'a' : 'b'); explode(s.x, s.y, s.r, s.dmg, true, false, s.ffMul); G.ally = false; G.blastSrc = null; G.boomSnd = null;
      if (s.fire) G.fires.push({ x: s.x, y: s.y, r: s.fire, life: 8, max: 8 });
      if (s.stunR) stunArea(s.x, s.y, s.stunR, 1.5, 1.5, 1.5); // heavy bomb after-shock
      G.strikes.splice(i, 1);
    }
  }
  for (let i = G.zones.length - 1; i >= 0; i--) { G.zones[i].life -= dt; if (G.zones[i].life <= 0) G.zones.splice(i, 1); } // danger areas stay drawn until the last bomb lands
  // jets (visual only)
  for (let i = G.jets.length - 1; i >= 0; i--) { const j = G.jets[i]; j.t += dt; if (j.t > j.max) G.jets.splice(i, 1); }
  updatePods(dt);
  updateWalkers(dt);
  updateRovers(dt);
  updateEmplace(dt); // emplacements, walls, pings (05c)
  gearRun('tick', dt); // gear packs (02c)
  updateArsenal(dt); // Kestrel missiles, Stormrod pylons, pavise, veil shells (05d)
  updateTurrets(dt);
  G.awArea = true; updateAreaEffects(dt); G.awArea = false; // fire, gas, laser and mine kills count as strikes (10g)
}

/* a line of points across the throw direction (so runs never sweep back over the thrower) */
/* time at which a jet (−1400 → +1400 along its path over 0.9 s) passes offset o of the target */
function jetT(o) { return (o + 1400) / 2800 * 0.9 + 0.04; }
function crossLine(b, n, len, fn) {
  const a = b.ang + Math.PI / 2, ca = Math.cos(a), sa = Math.sin(a);
  for (let i = 0; i < n; i++) { const o = -len / 2 + (len * i) / (n - 1); fn(b.x + ca * o, b.y + sa * o, i); }
  return a;
}
/* Targeting Computer: strikes pushed by a stratagem get a wider area (and more damage at tier 3) */
function triggerCallin(b) {
  if (typeof outAirBlock === 'function' && outAirBlock(b)) return; // 06e: flak cover shoots the jet down
  const n0 = G.strikes.length; triggerCallinRaw(b);
  const L = moduleLvl('targeting'), k = tgtMul();
  let last = 0;
  for (let i = n0; i < G.strikes.length; i++) { const s = G.strikes[i]; if (L) { s.r *= k; if (s.fire) s.fire *= k; if (s.stunR) s.stunR *= k; if (L >= 3) s.dmg *= 1.25; } last = Math.max(last, s.t); }
  if (last > 0) G.zones.push({ c: b.c, x: b.x, y: b.y, ang: b.ang, life: last + 0.15, max: last + 0.15 });
}
/* stun everything in a circle (small bugs / heavies / titans); interrupts charges and the titan's beam */
function stunArea(x, y, R, small, heavy, titan, frail) { // frail: they also take FRAIL times the damage while it lasts
  queryAliens(x, y, R + ALIEN_REACH);
  for (let n = 0; n < nearN; n++) {
    const a = G.aliens[NEAR[n]]; if (a.hp <= 0 || d2(x, y, a.x, a.y) >= (R + a.r) ** 2) continue;
    const sec = a.type === 'titan' || a.big ? titan : a.type === 'brute' || a.type === 'charger' || a.type === 'spewer' || a.d.hvy ? heavy : small;
    if (!sec) continue; // too weak to hold this one, and it doesn't break its attack either
    a.stun = Math.max(a.stun || 0, sec);
    if (frail) a.frail = Math.max(a.frail || 0, G.t + a.stun);
    if (a.alpha) { a.state = 0; a.stT = 1; a.open = false; a.marks = null; }
    else if (a.type === 'brute') a.state = 0;
    else if (a.type === 'charger') { a.state = 0; a.stT = 2; }
    else if (a.type === 'titan') { a.state = 0; a.stT = 3; }
    else if (a.d.mach || a.d.coda) { a.state = 0; a.open = false; a.chg = 0; a.burstN = 0; a.atkT = Math.max(a.atkT, 0.8); } // a stunned machine loses its aim
  }
}
function triggerCallinRaw(b) {
  const c = b.c, x = b.x, y = b.y;
  if (c.trigger) { c.trigger(b); return; } // gear packs (02c)
  if (c.kind === 'strafe') {
    const a = crossLine(b, 10, 440, (px, py, i) => G.strikes.push({ x: px + rand(-12, 12), y: py + rand(-12, 12), r: 52, dmg: 150, t: jetT(-220 + 440 * i / 9), warn: false }));
    G.jets.push({ x, y, ang: a, t: 0, max: 0.9 });
    AU.play('jet', Math.cos(a) >= 0 ? 1 : -1, x, y); AU.play('strafe', 0, x, y);
  } else if (c.kind === 'precision') {
    G.strikes.push({ x, y, r: 75, dmg: 1100, t: 0.05, warn: false });
    G.beams.push({ x, y, t: 0, max: 0.35, w: 22 }); AU.play('precision', 0, x, y);
  } else if (c.kind === 'cluster') {
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 150;
      const ja = b.ang + Math.PI / 2; G.strikes.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, r: 50, dmg: 130, t: jetT(Math.cos(a - ja) * r) + Math.random() * 0.12, warn: false });
    }
    G.jets.push({ x, y, ang: b.ang + Math.PI / 2, t: 0, max: 0.9 });
    AU.play('jet', Math.cos(b.ang + Math.PI / 2) >= 0 ? 1 : -1, x, y); AU.play('cluster', 0, x, y);
  } else if (c.kind === 'napalm') {
    const a = crossLine(b, 7, 320, (px, py, i) => G.strikes.push({ x: px, y: py, r: 45, dmg: 70, t: jetT(-160 + 320 * i / 6), warn: false, fire: 50 }));
    G.jets.push({ x, y, ang: a, t: 0, max: 0.9 });
    AU.play('jet', Math.cos(a) >= 0 ? 1 : -1, x, y); AU.play('napalm', 0, x, y);
  } else if (c.kind === 'gas') { // a toxic cloud: damage over time (ignores armour) and slows bugs
    G.gas.push({ x, y, r: 130 * tgtMul(), life: 10, max: 10 }); AU.play('gas', 0, x, y);
    for (let i = 0; i < 20; i++) { const a = Math.random() * TAU, sp = rand(40, 140); const q = part(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(1, 2), rand(20, 36), 'rgba(150,230,90,.35)', 0.95, 40); q.kind = 3; }
  } else if (c.kind === 'heavy') {
    G.strikes.push({ x, y, r: 150, dmg: 1500, t: jetT(0) + 0.06, warn: true, stunR: 270 });
    G.jets.push({ x, y, ang: b.ang + Math.PI / 2, t: 0, max: 0.9 });
    AU.play('jet', Math.cos(b.ang + Math.PI / 2) >= 0 ? 1 : -1, x, y); AU.play('heavy', 0, x, y);
  } else if (c.kind === 'napalm2') { // a 4x3 carpet of firebombs from two jets
    const ca = Math.cos(b.ang), sa = Math.sin(b.ang);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const u = (i - 1.5) * 85, v = (j - 1) * 85;
      G.strikes.push({ x: x + ca * u - sa * v + rand(-15, 15), y: y + sa * u + ca * v + rand(-15, 15), r: 48, dmg: 90, t: jetT(v) + i * 0.02, warn: false, fire: 58 });
    }
    G.jets.push({ x: x - sa * 60, y: y + ca * 60, ang: b.ang + Math.PI / 2, t: 0, max: 0.9 }, { x: x + sa * 60, y: y - ca * 60, ang: b.ang + Math.PI / 2, t: 0.1, max: 1.0 });
    AU.play('jet', 1, x, y); AU.play('napalm', 0, x, y);
  } else if (c.kind === 'nuke') {
    fx2Kind('b'); explode(x, y, 330, 4000, true);
    G.booms.push({ x, y, r: 600, t: 0, max: 1.4 }, { x, y, r: 380, t: 0, max: 1.0, color: '255,250,230' });
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, d = 120 + Math.random() * 190; G.fires.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, r: 60, life: 10, max: 10 }); }
    for (let i = 0; i < 30; i++) { const a = Math.random() * TAU, sp = rand(40, 160); part(x, y, Math.cos(a) * sp, Math.sin(a) * sp, rand(2, 4), rand(40, 80), 'rgba(55,48,44,.5)', 0.97, 60); }
    addLight(x, y, 2200, '255,210,160', 1.2, 1.5); AU.play('nuke', 0, x, y); AU.muffle(1.5);
    G.flash = 0.9; G.shake = 32;
  } else if (c.kind === 'barrage') {
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * 190;
      G.strikes.push({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, r: 85, dmg: 320, t: 0.35 + i * 0.42 + Math.random() * 0.15, warn: true }); // about 6 s, easy to walk out of
    }
    msg('Barrage incoming!', '#ff8a6a');
    AU.play('barrage', 0, x, y);
  } else if (c.kind === 'laser') {
    G.lasers.push({ x, y, life: 8, target: null, retarget: 0 });
    AU.play('laserup', 0, x, y);
  } else if (c.kind === 'stun') {
    const R = 180 * tgtMul();
    stunArea(x, y, R, 6, 3.5, 1.5, true);
    G.booms.push({ x, y, r: R, t: 0, max: 0.6, color: '120,200,255', stun: 1 });
    for (let i = 0; i < 40; i++) { const a = Math.random() * TAU, r = Math.random() * R; part(x + Math.cos(a) * r, y + Math.sin(a) * r, 0, 0, rand(0.3, 0.8), 3, '#9fe8ff', 0.9); }
    AU.play('stun', 0, x, y);
  } else if (c.kind === 'mines') {
    for (let i = 0, nm = hasModule('robotics') ? 20 : 14; i < nm; i++) {
      const a = Math.random() * TAU, r = 25 + Math.sqrt(Math.random()) * 125;
      const mx = x + Math.cos(a) * r, my = y + Math.sin(a) * r;
      if (freeSpot(mx, my, 8)) G.mines.push({ x: mx, y: my, arm: 0.7 + Math.random() * 0.3, blink: Math.random() * 3 });
    }
    burst(x, y, 20, '#ccc', 160, 0.5, 3);
    AU.play('mines', 0, x, y);
  } else if (c.kind === 'flare') { launchFlare(x, y); // 08b-daynight
  } else if (c.kind === 'battery') { poiSalvo(b); // 06d: the loaded gun battery fires
  } else if (c.kind === 'lance' || c.kind === 'creep' || c.kind === 'veil') { arsTrigger(b); // 05d-arsenal
  } else if (c.kind === 'pod') {
    G.pods.push({ kind: c.pod, x, y, ang: b.ang, source: c, fall: 1.0, landed: false, used: false, life: 0 });
    AU.play('podfall', 0, x, y);
  }
}

function updatePods(dt) {
  COMBAT.checkDrops();
  const p = G.player;
  for (let i = G.pods.length - 1; i >= 0; i--) {
    const pod = G.pods[i];
    if (!pod.landed) {
      pod.fall -= dt;
      podSparks(pod.x, pod.y, Math.max(0, pod.fall));
      if (pod.fall <= 0) {
        if (G.world.h25) Object.assign(pod, h25Pod(pod.x, pod.y, pod.source)); // 2.5D: a crater may have cut a ledge here (04m)
        if (pod.source) {
          const reason = podObstruction(pod.source, pod.x, pod.y, pod.ang);
          if (reason) { refundPod(pod.source, reason); G.pods.splice(i, 1); continue; }
        }
        pod.landed = true;
        landImpact(pod.x, pod.y, true, pod.kind === 'supply' || WEAPONS[pod.kind] || PACKS[pod.kind] ? 'petal' : null);
        if (pod.source && pod.source.land) { pod.source.land(pod); G.pods.splice(i, 1); } else // gear packs (02c): land(pod) spawns the thing
        if (pod.kind === 'sentry' || pod.kind === 'mortar' || pod.kind === 'rsentry') {
          const base = TURRET_DEF[pod.kind], am = Math.round(base.ammo * (hasModule('robotics', 2) ? 1.5 : hasModule('robotics') ? 1.25 : 1) * (hasModule('robotics', 3) ? 1.3 : 1)), lf = base.life * (hasModule('robotics') ? 1.5 : 1);
          G.turrets.push({ type: pod.kind, x: pod.x, y: pod.y, ang: 0, ammo: am, maxAmmo: am, life: lf, maxLife: lf, fireT: 1, target: null, retarget: 0, losT: 0, ringT: 3, warned: false });
          G.pods.splice(i, 1);
        } else if (pod.kind === 'walker') {
          spawnWalker(pod.x, pod.y); G.pods.splice(i, 1);
        } else if (pod.kind === 'rover') {
          spawnRover(pod.x, pod.y); G.pods.splice(i, 1);
        } else if (TOWER_DEF[pod.kind]) {
          spawnTower(pod.kind, pod.x, pod.y); G.pods.splice(i, 1); // Stormrod pylon (05d)
        } else if (EMP_DEF[pod.kind]) {
          spawnEmplace(pod.kind, pod.x, pod.y, pod.ang); G.pods.splice(i, 1); // 05c
        } else if (pod.kind === 'shield') {
          const sl = 30 * (hasModule('robotics') ? 1.5 : 1);
          G.shields.push({ x: pod.x, y: pod.y, r: 115, life: sl, max: sl });
          G.pods.splice(i, 1);
          AU.play('shieldup');
        } else if (WEAPONS[pod.kind]) {
          pod.weap = makeWeapon(pod.kind); pod.kind = 'weapon';
          if (hasModule('engineering')) pod.weap.mags = Math.min(pod.weap.def.maxMags + 1, pod.weap.mags + 1);
          if (pod.weap.def.w2) w2PodLand(pod);
        } else if (PACKS[pod.kind]) {
          pod.pack = makePack(pod.kind); pod.kind = 'pack';
        }
      }
      continue;
    }
    pod.life += dt;
    if (pod.used) { if (pod.life > 20) G.pods.splice(i, 1); continue; }
    if (p.dead || p.dropT > 0 || p.mech || p.car) continue;
    const near = d2(p.x, p.y, pod.x, pod.y) < 42 * 42;
    pod.near = near;
    if (!near) continue;
    if (pod.kind === 'supply') {
      const k = p.pack, need = p.weapons.some(w => reserveGain(w, 1)) || p.nades < maxNades() || p.stims < maxStims() || (hasModule('logistics', 2) && p.hp < 100) ||
        (k && ((k.maxAmmo && k.ammo < k.maxAmmo) || (k.def.charges && k.charges < k.def.charges + (hasModule('engineering', 2) ? 1 : 0))));
      if (!need) { if (!pod.fullMsg) { pod.fullMsg = true; msg('Resupply: already full. It waits here', '#9fd8a8'); } continue; } // don't waste the box when you're full
      pod.used = true; pod.life = 0;
      replenish(p, 1);
      p.nades = maxNades(); p.stims = maxStims(); if (hasModule('logistics', 2) && !p.dead) p.hp = 100;
      if (p.pack) { p.pack.ammo = p.pack.maxAmmo; if (p.pack.def.charges) p.pack.charges = Math.max(p.pack.charges, p.pack.def.charges + (hasModule('engineering', 2) ? 1 : 0)); }
      msg('Resupplied', '#7dff8a');
      AU.play('supply');
    } else if (pod.kind === 'weapon' && (!p.weapons[1] || p.weapons[1].ammo + p.weapons[1].mags === 0)) { // empty slot, or an empty gun: swap automatically
      pickUpWeapon(pod, i);
    } else if (pod.kind === 'pack' && !p.pack) {
      pickUpPack(pod, i);
    }
  }
}
function pickUpWeapon(pod, i) {
  if (G.pods[i] !== pod || !pod.weap || G.player.dead || G.player.dropT > 0) return;
  const p = G.player;
  const old = p.weapons[1];
  p.weapons[1] = pod.weap; p.cur = 1; p.reloadT = 0;
  if (!w2KeepPod(pod)) G.pods.splice(i, 1); // a tube pod keeps its other tubes
  if (old && old.ammo + old.mags > 0) G.pods.push({ kind: 'weapon', weap: old, x: p.x + rand(-10, 10), y: p.y + rand(-10, 10), fall: 0, landed: true, used: false, life: 0 });
  msg('Picked up ' + pod.weap.def.name, '#4fc3ff');
  AU.play('weaponup');
}
function pickUpPack(pod, i) {
  if (G.pods[i] !== pod || !pod.pack || G.player.dead || G.player.dropT > 0) return;
  const p = G.player, old = p.pack; if (p.jumpT > 0) return; // in the air on the old one: land first (a new pack doesn't know how to finish that flight)
  p.pack = pod.pack; G.pods.splice(i, 1);
  if (old) G.pods.push({ kind: 'pack', pack: old, x: p.x + rand(-10, 10), y: p.y + rand(-10, 10), fall: 0, landed: true, used: false, life: 0 });
  msg('Equipped ' + p.pack.def.name + (p.pack.id === 'jump' || p.pack.id === 'supplypack' || p.pack.def.use ? ' (X to use)' : ''), '#4fc3ff');
  AU.play('weaponup');
}
/* E: swap support weapon with one on the ground */
function interact() {
  const p = G.player;
  if (p.dead) return;
  { const c = carrying(); if (c) { dropCarried(p, true); msg(c === G.world.blackbox ? 'Black box dropped' : c.shell ? 'Shell dropped' : 'Power cell dropped'); return; } }
  if (walkerInteract(p)) return;
  if (roverInteract(p)) return;
  if (gearAny('interact', p)) return; // gear packs (02c)
  if (empInteract(p)) return; // man or leave an emplacement (05c)
  if (objInteract(p)) return;
  for (const c of G.world.caches) if (!c.open && d2(p.x, p.y, c.x, c.y) < 40 * 40) { openCache(c); return; }
  for (const t of G.world.terminals) if (t.inside && !t.unlocked && !t.done) { G.termPanel = { t, input: '', err: 0 }; AU.play('keyin', 0); return; } // uplink code panel
  for (let i = 0; i < G.pods.length; i++) {
    const pod = G.pods[i];
    if (pod.landed && pod.kind === 'weapon' && d2(p.x, p.y, pod.x, pod.y) < 42 * 42) { pickUpWeapon(pod, i); return; }
    if (pod.landed && pod.kind === 'pack' && d2(p.x, p.y, pod.x, pod.y) < 42 * 42) { pickUpPack(pod, i); return; }
  }
  gearAny('interactLast', p); // gear packs (02c): E with nothing else in reach
}

/* Cache contents are visible in drawCacheQuote before E is pressed. */
function openCache(c) {
  if (c.open) return;
  const p=G.player, q=cacheContents(p,G.world);
  c.open = true; AU.play('crateopen'); burst(c.x, c.y, 10, '#e0c84a', 90, 0.5, 3);
  orderTick('caches', 1); awTick('cache');
  replenish(p,q.fraction);
  if (q.dog) p.pack.ammo+=q.dog;
  p.nades+=q.nades; p.stims+=q.stims; G.carried.c+=q.samples;
  msg('Cache · '+q.label, q.samples ? '#7dff8a' : '#e0c84a');
}
/* nearest live alien to (x,y) between minR and maxR; avoidR skips bugs that close to the living player */
function nearestAlien(x, y, minR, maxR, avoidR) {
  queryAliens(x, y, maxR);
  let best = null, bd = maxR * maxR;
  const p = G.player, av = avoidR && !p.dead ? avoidR * avoidR : 0;
  for (let n = 0; n < nearN; n++) {
    const a = G.aliens[NEAR[n]];
    if (a.hp <= 0 || a.emerge > 0 || a.under) continue;
    if (av && d2(a.x, a.y, p.x, p.y) < av) continue;
    const dd = d2(x, y, a.x, a.y);
    if (dd < bd && dd > minR * minR) { bd = dd; best = a; }
  }
  return best;
}
const TURRET_DEF = { sentry: { ammo: 280, life: 55, range: 450, minR: 0, pen: 2 }, mortar: { ammo: 24, life: 60, range: 720, minR: 160, pen: 4 }, rsentry: { ammo: 20, life: 60, range: 650, minR: 110, pen: 4 } };
/* armour a hit from (fx,fy) would meet (same rules as damageAlien) */
function armorFrom(a, fx, fy) {
  if (a.open) return 0;
  let arm = a.d.armor || 0; const off = Math.abs(angDiff(a.ang, Math.atan2(fy - a.y, fx - a.x)));
  const fr = a.front != null ? a.front : a.d.front; // a Shield Skitter carries its own front plate (same rule as damageAlien)
  if (fr != null && off < Math.PI / 3) arm = fr; else if (a.d.back != null && off >= Math.PI / 3) arm = a.d.back;
  if (a.d.rear && off > Math.PI * 0.75) arm = 0;
  if (a.type === 'titan' && a.state >= 1 && off < 0.6) arm = 3;
  return arm;
}
/* sentry targeting: bugs threatening you first, never through rocks, no sleeping bugs far from you, no wasting rounds on armour it can't pierce.
   The mortar never aims within 130 of you and prefers clusters. Returns { a, s } (lower score = better). */
function pickTurretTarget(t) {
  const D = TURRET_DEF[t.type], p = G.player, pAlive = !p.dead && p.dropT <= 0, mortar = t.type === 'mortar', rock = t.type === 'rsentry';
  queryAliens(t.x, t.y, D.range);
  const cands = [];
  for (let n = 0; n < nearN; n++) {
    const a = G.aliens[NEAR[n]];
    if (a.hp <= 0 || a.emerge > 0 || a.under || (mortar && a.d.fly)) continue; // shells can't catch a Descant
    const dd = d2(t.x, t.y, a.x, a.y); if (dd > D.range * D.range || dd < D.minR * D.minR) continue;
    const dp = pAlive ? Math.sqrt(d2(a.x, a.y, p.x, p.y)) : 1e9;
    if (!a.aggro && dp > 300) continue; // let unaware bugs be: keeps stealth
    let s = Math.sqrt(dd);
    if (mortar) { const ix = a.x + (a.vx || 0) * 0.7, iy = a.y + (a.vy || 0) * 0.7; if (pAlive && d2(ix, iy, p.x, p.y) < 130 * 130) continue; }
    else {
      if (rock && pAlive && dp < 120) continue; // rockets don't fire at bugs on top of you
      if (dp < 160) s -= 250; if (a.aggro) s -= 120;
      const arm = armorFrom(a, t.x, t.y);
      if (D.pen < arm && !rock) continue; // no rounds into a Titan or a Skitter plate it can't dent (it fires once the side turns)
      if (rock) s += (a.d.armor || 0) >= 1 ? -350 : 200; // rockets are for heavies
    }
    cands.push([s, a]);
  }
  if (mortar) for (const c of cands) { let k = 0; for (const o of cands) if (d2(o[1].x, o[1].y, c[1].x, c[1].y) < 70 * 70) k += (o[1].d.armor || 0) >= 1 ? 2 : 1; c[0] -= k * 90; } // clusters first
  cands.sort((x, y) => x[0] - y[0]);
  for (let i = 0; i < Math.min(12, cands.length); i++) { const a = cands[i][1]; if (mortar || lineOfSight(t.x, t.y, a.x, a.y)) return { a, s: cands[i][0] }; }
  return null;
}
function updateTurrets(dt) {
  for (let i = G.turrets.length - 1; i >= 0; i--) {
    const t = G.turrets[i];
    t.life -= dt; t.fireT -= dt; t.retarget -= dt; t.losT -= dt; t.ringT -= dt;
    if (t.life <= 0 || t.ammo <= 0) {
      explode(t.x, t.y, 40, 60, false, true);
      msg((t.type === 'mortar' ? 'Mortar sentry' : t.type === 'rsentry' ? 'Rocket sentry' : 'Sentry') + (t.ammo <= 0 ? ' out of ammo' : ' offline'), '#9fb6c8');
      G.turrets.splice(i, 1); continue;
    }
    if (!t.warned && (t.life < 5 || t.ammo <= Math.ceil(t.maxAmmo * 0.1))) { t.warned = true; AU.play('turretlow', 1, t.x, t.y); }
    const mortar = t.type === 'mortar', D = TURRET_DEF[t.type], range = D.range;
    if (t.target && (t.target.hp <= 0 || d2(t.x, t.y, t.target.x, t.target.y) > (range + 20) ** 2)) t.target = null;
    if (t.target && !mortar && t.losT <= 0) { t.losT = 0.25; if (!lineOfSight(t.x, t.y, t.target.x, t.target.y)) t.target = null; }
    if (t.retarget <= 0) { // re-pick every 0.5 s even while firing; switch for a clearly better target
      t.retarget = t.target ? 0.5 : 0.2;
      const pick = pickTurretTarget(t);
      if (pick && (!t.target || pick.a === t.target || pick.s < (t.tScore == null ? 1e9 : t.tScore) - 60)) { t.target = pick.a; t.tScore = pick.s; }
      else if (!pick) t.target = null;
    }
    if (t.target) {
      const want = Math.atan2(t.target.y - t.y, t.target.x - t.x);
      const diff = angDiff(t.ang, want);
      t.ang += clamp(diff, -dt * 7, dt * 7);
      if (Math.abs(diff) < 0.15 && t.fireT <= 0) {
        if (!safeSentryShot(t)) { t.target = null; t.retarget = 0; continue; }
        t.ammo--;
        if (mortar) {
          t.fireT = 2.2 * (hasModule('robotics', 3) ? 0.77 : 1);
          // shells land where the target is heading, with a warning ring
          const lead = 1.4;
          G.strikes.push({ x: t.target.x + t.target.vx * lead * 0.5 + rand(-25, 25), y: t.target.y + t.target.vy * lead * 0.5 + rand(-25, 25), r: 70, dmg: 210, t: lead, warn: true, sentry: true, ffMul: 0.5 });
          part(t.x, t.y, 0, 0, 0.6, 14, 'rgba(200,200,200,.6)', 0.9, 20);
          addLight(t.x, t.y, 160, '255,190,120', 0.12, 1);
          AU.play('mortar', 0, t.x, t.y);
        } else if (t.type === 'rsentry') {
          t.fireT = 1.6 * (hasModule('robotics', 3) ? 0.77 : 1);
          const tb = fireBullet(t.x + Math.cos(t.ang) * 24, t.y + Math.sin(t.ang) * 24, t.ang, 620, 0, 2, 1.2, { r: 64, dmg: 300 }, '#ff8a3a'); if (tb) { tb.pen = 4; tb.impact = 400; tb.ff = 0.3; tb.src = 'your rocket sentry'; }
          part(t.x - Math.cos(t.ang) * 14, t.y - Math.sin(t.ang) * 14, -Math.cos(t.ang) * 120, -Math.sin(t.ang) * 120, 0.4, 10, 'rgba(200,200,200,.5)', 0.9, 16);
          addLight(t.x + Math.cos(t.ang) * 24, t.y + Math.sin(t.ang) * 24, 140, '255,170,90', 0.1, 1);
          AU.play('rsentry', 0, t.x, t.y);
        } else {
          t.fireT = 0.085 * (hasModule('robotics', 3) ? 0.77 : 1);
          const a = t.ang + rand(-0.04, 0.04);
          const tb = fireBullet(t.x + Math.cos(t.ang) * 22, t.y + Math.sin(t.ang) * 22, a, 1000, 26, 2, 0.5, null, '#9fe8ff'); if (tb) tb.pen = 2;
          part(t.x + Math.cos(t.ang) * 24, t.y + Math.sin(t.ang) * 24, 0, 0, 0.05, 6, '#cff4ff', 0.8);
          addLight(t.x + Math.cos(t.ang) * 24, t.y + Math.sin(t.ang) * 24, 120, '200,240,255', 0.06, 0.9);
          AU.play('sentry', 0, t.x, t.y);
        }
      }
    } else t.ang += dt * 0.6;
  }
}

/* fires, lasers, mines, shield domes */
function updateAreaEffects(dt) {
  const p = G.player, A = G.aliens;
  const pAlive = !p.dead && p.dropT <= 0;
  for (let i = G.fires.length - 1; i >= 0; i--) {
    const f = G.fires[i];
    f.life -= dt;
    if (f.life <= 0) { G.fires.splice(i, 1); continue; }
    AU.loop('fire', clamp(f.r / 60, 0.5, 1.2) * Math.min(1, f.life / 2), f.x, f.y);
    if (f.life > 2 && !g25On() && Math.random() < dt * 30) part(f.x + rand(-f.r, f.r) * 0.7, f.y + rand(-f.r, f.r) * 0.7, rand(-10, 10), rand(-40, -10), rand(0.3, 0.6), rand(4, 8), Math.random() < 0.5 ? '#ff8a2a' : '#ffd25a', 0.92);
    if (!g25On() && Math.random() < dt * (SAVE.gfx === 'low' ? 1.5 : 3) && d2(f.x, f.y, G.cam.x, G.cam.y) < 1100 * 1100) { const q = part(f.x + rand(-f.r, f.r) * 0.5, f.y + rand(-f.r, f.r) * 0.5, G.wind.x * 2 + rand(-6, 6), -rand(20, 40), rand(3, 5), f.r * 0.3, 'rgba(38,32,28,.3)', 0.985, f.r * 0.35); q.kind = 3; } // smoke column
    queryAliens(f.x, f.y, f.r + ALIEN_REACH);
    for (let n = 0; n < nearN; n++) { const a = A[NEAR[n]]; if (d2(f.x, f.y, a.x, a.y) < (f.r + a.r) ** 2) damageAlien(a, 70 * dt, 0, 0, true); }
    if (pAlive && d2(f.x, f.y, p.x, p.y) < (f.r + p.r) ** 2) { G.hitBy = f.src || 'your own fire'; G.stat.fire = 0.5; hurtPlayer(22 * dt, true); G.hitBy = null; }
  }
  for (let i = G.gas.length - 1; i >= 0; i--) {
    const g = G.gas[i]; g.life -= dt;
    if (g.life <= 0) { G.gas.splice(i, 1); continue; }
    AU.loop('gas', Math.min(1, g.life / 2), g.x, g.y);
    if (!g.lit && (G.fires.some(f => d2(f.x, f.y, g.x, g.y) < (g.r * 0.8 + f.r) ** 2) || G.booms.some(b => b.t < 0.05 && b.r >= 60 && !b.stun && d2(b.x, b.y, g.x, g.y) < (g.r * 0.8) ** 2))) { g.lit = true; GAS_BOOMS.push(g); } // gas + fire = boom
    if (Math.random() < dt * 14) { const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * g.r; const q = part(g.x + Math.cos(a) * r, g.y + Math.sin(a) * r, rand(-15, 15), rand(-15, 15), rand(1.2, 2), rand(18, 30), 'rgba(150,230,90,.22)', 0.97, 30); q.kind = 3; }
    queryAliens(g.x, g.y, g.r + ALIEN_REACH);
    for (let n = 0; n < nearN; n++) { const a = A[NEAR[n]]; if (d2(g.x, g.y, a.x, a.y) < (g.r + a.r) ** 2) { damageAlien(a, 32 * dt, 0, 0, true); a.slow = 0.3; } }
    if (pAlive && d2(g.x, g.y, p.x, p.y) < (g.r + p.r) ** 2) { G.hitBy = 'your own gas'; if (G.stat.gas < 0.05) AU.play('cough'); G.stat.gas = 0.5; hurtPlayer(7 * dt, true); G.hitBy = null; }
  }
  while (GAS_BOOMS.length) { // ignite after the loop so explode() doesn't fight the shared NEAR list
    const g = GAS_BOOMS.pop(), k = G.gas.indexOf(g); if (k >= 0) G.gas.splice(k, 1);
    G.blastSrc = 'a gas explosion'; fx2Kind('c'); explode(g.x, g.y, g.r, 180, true); G.blastSrc = null;
    G.booms.push({ x: g.x, y: g.y, r: g.r * 1.4, t: 0.05, max: 0.8, color: '190,255,90' }); G.fires.push({ x: g.x, y: g.y, r: 70, life: 6, max: 6 });
    msg('Gas ignited!', '#c8ff3a'); AU.play('bigboom', 0, g.x, g.y); addLight(g.x, g.y, 600, '210,255,120', 0.8, 1);
  }
  for (let i = G.arcs.length - 1; i >= 0; i--) { G.arcs[i].t -= dt; if (G.arcs[i].t <= 0) G.arcs.splice(i, 1); }
  for (let i = G.beams.length - 1; i >= 0; i--) { const b = G.beams[i]; b.t += dt; if (b.t > b.max) G.beams.splice(i, 1); }
  for (let i = G.lasers.length - 1; i >= 0; i--) {
    const L = G.lasers[i];
    L.life -= dt; L.retarget -= dt;
    if (L.life <= 0) { G.lasers.splice(i, 1); continue; }
    if (L.target && L.target.hp <= 0) L.target = null;
    if (L.target && pAlive && d2(L.target.x, L.target.y, p.x, p.y) < 120 * 120) L.target = null; // never chase a bug that's on you
    if (!L.target && L.retarget <= 0) { L.retarget = 0.3; L.target = nearestAlien(L.x, L.y, 0, 380, 120); }
    if (L.target) {
      const dx = L.target.x - L.x, dy = L.target.y - L.y, d = Math.hypot(dx, dy) || 1;
      const sp = Math.min(d, 150 * dt), nx = L.x + dx / d * sp, ny = L.y + dy / d * sp;
      if (!pAlive || d2(nx, ny, p.x, p.y) > 80 * 80 || d2(nx, ny, p.x, p.y) > d2(L.x, L.y, p.x, p.y)) { L.x = nx; L.y = ny; }
    }
    queryAliens(L.x, L.y, 32 + ALIEN_REACH);
    for (let n = 0; n < nearN; n++) { const a = A[NEAR[n]]; if (d2(L.x, L.y, a.x, a.y) < (32 + a.r) ** 2) damageAlien(a, 520 * dt, 0, 0, true); }
    for (const nst of G.world.nests) if (!nst.dead) for (const h of nst.holes) if (!h.dead && d2(L.x, L.y, h.x, h.y) < (32 + h.r) ** 2) damageHole(nst, h, 260 * dt, true);
    if (pAlive && d2(L.x, L.y, p.x, p.y) < (30 + p.r) ** 2) { G.hitBy = 'your orbital laser'; hurtPlayer(40 * dt, true); G.hitBy = null; }
    if (Math.random() < 0.7) { const a = Math.random() * TAU; part(L.x, L.y, Math.cos(a) * 140, Math.sin(a) * 140, 0.3, 3, Math.random() < 0.5 ? '#fff' : '#ff6a4a', 0.88); }
    if (Math.random() < dt * 8) decal(L.x + rand(-10, 10), L.y + rand(-10, 10), 22, 'rgba(20,10,5,.35)', 2);
    G.shake = Math.max(G.shake, 1.5);
    AU.loop('laser', Math.min(1, L.life), L.x, L.y);
  }
  for (let i = G.mines.length - 1; i >= 0; i--) {
    const m = G.mines[i];
    m.blink += dt;
    if (m.arm > 0) { m.arm -= dt; if (m.arm <= 0) AU.play('minearm', 0, m.x, m.y); continue; }
    let boom = false; // only bugs set mines off
    {
      queryAliens(m.x, m.y, 9 + ALIEN_REACH);
      for (let n = 0; n < nearN; n++) { const a = A[NEAR[n]]; if (a.emerge <= 0 && !a.d.fly && !a.under && d2(m.x, m.y, a.x, a.y) < (a.r + 9) ** 2) { boom = true; break; } }
    }
    if (boom) { AU.play('minetrip', 0, m.x, m.y); G.mines.splice(i, 1); G.blastSrc = 'a mine'; explode(m.x, m.y, hasModule('robotics', 2) ? 78 : 62, 280, true); G.blastSrc = null; }
  }
  for (let i = G.shields.length - 1; i >= 0; i--) {
    const s = G.shields[i]; s.life -= dt;
    if (s.life <= 0) { G.shields.splice(i, 1); burst(s.x, s.y, 30, '#9fe8ff', 160, 0.6, 3); AU.play('shielddown', 0, s.x, s.y); continue; }
    AU.loop('shield', Math.min(1, s.life), s.x, s.y);
    if (pAlive && p.hp < 100 && d2(p.x, p.y, s.x, s.y) < s.r * s.r) { p.hp = Math.min(100, p.hp + 6 * dt); if (Math.random() < dt * 6) part(p.x + rand(-10, 10), p.y + rand(-6, 6), 0, -30, 0.6, 3, '#9dffb0', 0.95); } // regroup: the dome heals
  }
}

/* uplink code: arrows (or WASD) while the panel is open; a wrong arrow resets it; damage doesn't cancel it */
function termArrow(dir) {
  const P = G.termPanel; if (!P) return;
  if (P.t.code[P.input.length] === dir) {
    P.input += dir; AU.play('keyin', P.input.length);
    if (P.input.length === P.t.code.length) { P.t.unlocked = true; G.termPanel = null; AU.play('keyok'); }
  } else { P.input = ''; P.err = 0.35; AU.play('err'); }
}

/* ---------- extraction ---------- */
function startExtraction() {
  if (G.range) return rangeBoarding();
  if (G.extractT >= 0 || G.shuttle || G.result != null) return;
  G.extractT = G.extractMax = hasBooster('pilot') ? 45 : 60; // Express Pickup booster: 45 s
  G.stratUsed++; bark('extract');
  const { x, y, titan } = G.world.extract;
  extractionWave();
  if (titan && titan.hp > 0) {
    titan.rally = { x, y };
    if (G.faction === MACH_ID) { msg('ASSESSOR PRIME DETECTED', '#ff5a48'); AU.play('dropalarm'); } else if (G.faction === CODA_ID) { msg('GREAT REQUIEM DETECTED', CODA_COL); AU.play('riftopen'); } else { msg('BILE TITAN DETECTED', '#ffb21e'); AU.play('alarm'); }
  }
  msg('Heron inbound. Hold the pad!', '#ffd23c');
  AU.play('alarm');
}
