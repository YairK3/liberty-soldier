/* ===================== emplacements and pings (added 2026-12-10) =====================
   hmgnest  Holdfast HMG Nest     a heavy machine gun you man with E; 120° arc, overheats, front gun shield, exposed from behind
   atnest   Anchor AT Cannon      a slow-turning anti-armour cannon you man with E; 90° arc, 14 shells, one loads every 1.5 s
   barrier  Breakwater Wall       a row of armoured panels: blocks bugs, machines and enemy shots until its HP runs out
   Ping (Z): on a bug it tags it (outline through fog and night, minimap, compass, edge marker), on the ground it sets one
   waypoint (compass, minimap, edge marker with distance). Ping the same thing again to clear it; both expire on their own.
   Loaded after 05b-walker. Hooks: 04-entities (updatePlayer → manEmplace, hurtPlayer → empShield, killPlayer, explode → empBlast,
   updateAliens → empPush, updateBullets → empBullet), 04f machBlast → empBlast, 05-callins (pod landing, updateCallins, interact),
   06-mission startMission → empReset, 09-render (drawEmplace ×2, drawPings, zoom), 10-hud (ICON, controls), 11-main (keys). */
const EMP_DEF = {
  hmgnest: { name: 'Holdfast HMG', kind: 'gun', hp: 700, life: 150, r: 20, seat: 30, muz: 62, arc: 1.05, turn: 3.2, rate: 0.07, dmg: 55, pen: 3, spread: 0.035, speed: 1300, range: 900,
    heatPer: 1 / 55, cool: 0.4, overCool: 0.42, color: '#ffcf5a', sound: 'hmg' },
  atnest: { name: 'Anchor Cannon', kind: 'cannon', hp: 900, life: 150, r: 22, seat: 33, muz: 80, arc: 0.78, turn: 1.5, rate: 1.5, ammo: 14, impact: 900, blast: { r: 48, dmg: 220 }, speed: 950, range: 1050,
    color: '#ffb347', sound: 'atgun' },
  barrier: { name: 'Breakwater Wall', kind: 'wall', hp: 1600, life: 90, len: 170, th: 9 },
};
const EMP_VS = 1.3; // gun art scale
const EMP_SHIELD = 0.9; // the gun shield covers ±0.9 rad around the barrel
const EMP_SWALLOW = ['KeyR', 'KeyG', 'KeyV', 'Digit1', 'Digit2', 'Digit3', 'KeyQ', 'KeyX']; // no reloads, grenades, melee, swaps or packs while manning
const EMP = { list: [] };
{ // defense stratagems go in after the shield dome, so the loadout picker groups them
  const NEW = [
    { id: 'hmgnest', name: 'HMG Nest', code: 'DRUDL', cd: 150, delay: 1.2, kind: 'pod', pod: 'hmgnest', icon: 'hmgnest', cat: 'defense', tint: '#7dd65a', desc: 'A heavy machine gun nest. E to man it. Fast and armour-piercing, but it overheats and your back is open.' },
    { id: 'atnest', name: 'Anchor Cannon', code: 'DRUUL', cd: 180, delay: 1.2, kind: 'pod', pod: 'atnest', icon: 'atnest', cat: 'defense', tint: '#7dd65a', desc: 'A heavy anti-armour cannon. E to man it. 14 shells, slow to turn. Cracks brutes and chargers.' },
    { id: 'barrier', name: 'Breakwater Wall', code: 'DDLRL', cd: 75, delay: 0.8, kind: 'pod', pod: 'barrier', icon: 'barrier', cat: 'defense', tint: '#7dd65a', desc: 'Armoured panels across your throw. Blocks bugs and enemy fire until it breaks. You can shoot over it.' },
  ];
  const at = CALLINS.findIndex(c => c.id === 'shield');
  CALLINS.splice(at < 0 ? CALLINS.length - 1 : at + 1, 0, ...NEW);
  for (const c of NEW) {
    CALLIN_BY_ID[c.id] = c;
    for (const o of CALLINS) if (o !== c && (o.code.startsWith(c.code) || c.code.startsWith(o.code))) console.warn('Stratagem code clash:', o.id, c.id);
  }
}
Object.assign(UNLOCK_COST, { hmgnest: { c: 6, r: 0 }, atnest: { c: 8, r: 1 }, barrier: { c: 5, r: 0 } });

const PING = { wp: null, tags: [] };
const PING_TAG = 10, PING_WP = 60, PING_MAX = 4, PING_CLEAR = 70; // tag seconds, waypoint seconds, tags at once, re-ping radius that clears the waypoint

function empReset() { empMarkers(); EMP.list.length = 0; PING.wp = null; PING.tags.length = 0; if (G.player) G.player.emp = null; }

/* ---------- pure steps (tested in logic.mjs) ---------- */
/* HMG heat: returns true when a round goes off. Overheating locks the gun until it has cooled right down. */
function heatStep(e, d, dt, trig) {
  e.fireT -= dt;
  if (e.over) { e.heat = Math.max(0, e.heat - d.overCool * dt); if (e.heat <= 0) e.over = false; return false; }
  if (trig && e.fireT <= 0) {
    e.fireT = Math.max(0, e.fireT) + d.rate; e.heat += d.heatPer; e.coolT = 0.4;
    if (e.heat >= 1) { e.heat = 1; e.over = true; }
    return true;
  }
  e.coolT -= dt; if (e.coolT <= 0) e.heat = Math.max(0, e.heat - d.cool * dt);
  return false;
}
/* cannon: one shell is ready every d.rate s; returns true when one fires */
function shellStep(e, d, dt, trig) {
  if (e.load > 0) e.load -= dt;
  if (trig && e.load <= 0 && e.ammo > 0) { e.ammo--; e.load = d.rate; return true; }
  return false;
}
/* the barrel turns toward want at d.turn rad/s, never more than d.arc from the facing it landed with */
function empAim(e, d, want, dt) {
  const tgt = e.base + clamp(angDiff(e.base, want), -d.arc, d.arc);
  e.gun += clamp(angDiff(e.gun, tgt), -d.turn * dt, d.turn * dt);
  return e.gun;
}

/* ---------- spawning ---------- */
function spawnEmplace(k, x, y) {
  const d = EMP_DEF[k], p = G.player;
  let a = p && !p.dead && d2(p.x, p.y, x, y) > 30 * 30 ? Math.atan2(y - p.y, x - p.x) : p ? p.ang : -Math.PI / 2; // faces the way it was thrown
  const e = { k, d, x, y, base: a, gun: a, hp: d.hp, maxHp: d.hp, life: d.life, maxLife: d.life, deploy: d.kind === 'wall' ? 0.7 : 1.1, man: false,
    heat: 0, over: false, coolT: 0, fireT: 0, ammo: d.ammo || 0, load: 0, hitT: 0, rec: 0, near: false, warn: false, smokeT: 0, sndT: 0, seed: Math.random() * 100 };
  if (d.kind === 'wall') {
    const wa = a + Math.PI / 2; e.ang = wa; e.ux = Math.cos(wa); e.uy = Math.sin(wa);
    e.x1 = x - e.ux * d.len / 2; e.y1 = y - e.uy * d.len / 2; e.x2 = x + e.ux * d.len / 2; e.y2 = y + e.uy * d.len / 2;
    for (let i = 0; i < 14; i++) { const t = rand(-0.5, 0.5) * d.len, q = part(x + e.ux * t, y + e.uy * t, rand(-60, 60), rand(-60, 60), 0.8, 10, 'rgba(150,135,115,.4)', 0.92, 14); q.kind = 3; }
  }
  EMP.list.push(e);
  AU.play(d.kind === 'wall' ? 'wallup' : 'empmount', 0, x, y);
  return e;
}
function empSeat(e) { return { x: e.x - Math.cos(e.gun) * e.d.seat, y: e.y - Math.sin(e.gun) * e.d.seat }; }

/* ---------- manning ---------- */
function empInteract(p) {
  if (p.emp) { leaveEmplace(p); return true; }
  if (p.mech || p.diveT > 0 || p.proneT > 0 || p.ragT > 0 || p.jumpT > 0) return false;
  let best = null, bd = 1e9;
  for (const e of EMP.list) {
    if (e.d.kind === 'wall' || e.deploy > 0 || e.hp <= 0 || e.man) continue;
    const dd = d2(p.x, p.y, e.x, e.y); if (dd < (e.d.r + 30) ** 2 && dd < bd) { bd = dd; best = e; }
  }
  if (!best) return false;
  manOn(p, best); return true;
}
function manOn(p, e) {
  p.emp = e; e.man = true; p.vx = p.vy = 0; p.reloadT = 0; p.sprint = false; p.swing = 0; p.burstN = 0;
  const s = empSeat(e); p.x = s.x; p.y = s.y;
  msg(e.d.kind === 'gun' ? 'HMG manned. E: leave' : 'Cannon manned. E: leave', '#7dd65a');
  AU.play('empmount', 1);
}
function leaveEmplace(p) {
  const e = p.emp; p.emp = null; if (!e) return;
  e.man = false;
  const s = empSeat(e), bx = Math.cos(e.gun) * 8, by = Math.sin(e.gun) * 8; p.x = s.x - bx; p.y = s.y - by; // a step back off the gun
  pushOut(p, p.r, 380);
  AU.play('equip');
}
/* keys while manning: E leaves; C/Ctrl leaves and the dive goes ahead; kit keys do nothing */
function empKey(code) {
  const p = G.player; if (!p || !p.emp) return false;
  if (code === 'KeyE') { leaveEmplace(p); return true; }
  if (code === 'KeyC' || code === 'ControlLeft' || code === 'ControlRight') { leaveEmplace(p); return false; }
  return EMP_SWALLOW.includes(code);
}
/* called from updatePlayer instead of movement and weapons */
function manEmplace(p, dt) {
  const e = p.emp;
  if (!e || e.hp <= 0 || !EMP.list.includes(e)) { p.emp = null; return false; }
  if (p.ragT > 0) { leaveEmplace(p); return false; } // a blast throws you off the gun
  p.hurtT = Math.max(0, p.hurtT - dt); p.meleeT = Math.max(0, p.meleeT - dt); p.swing = 0; p.climbT = 0;
  if (p.healT > 0) { p.healT -= dt; p.hp = Math.min(100, p.hp + 100 * dt); }
  if (p.hp < 35) { p.heartT = (p.heartT || 0) - dt; if (p.heartT <= 0) { p.heartT = 0.9; AU.play('heart'); } }
  p.stam = Math.min(1, p.stam + dt * 0.22); p.sprint = false; p.reloadT = 0; p.vx = p.vy = 0;
  if (p.pack) updatePack(p, dt);
  updateInjury(p, dt);
  const m = screenToWorld(mouse.sx, mouse.sy);
  p.ang = empAim(e, e.d, Math.atan2(m.y - e.y, m.x - e.x) + (p.sway || 0), dt);
  const s = empSeat(e); p.x = s.x; p.y = s.y;
  empFire(p, e, dt, mouse.down && !mouse.consumed && !G.menu.ready && !G.menu.open && e.deploy <= 0);
  return true;
}
function empFire(p, e, dt, trig) {
  const d = e.d, ca = Math.cos(e.gun), sa = Math.sin(e.gun), mx = e.x + ca * d.muz, my = e.y + sa * d.muz;
  if (d.kind === 'gun') {
    const was = e.over;
    if (heatStep(e, d, dt, trig)) {
      const nb = fireBullet(mx, my, e.gun + (Math.random() - 0.5) * d.spread * (1 + e.heat * 0.6), d.speed, d.dmg, 0, d.range / d.speed, null, d.color);
      if (nb) nb.pen = d.pen;
      G.shots++; e.rec = 1;
      muzzleFx(mx, my, e.gun, false); addLight(mx, my, 230, '255,200,120', 0.06, 1.3);
      { const ea = e.gun + Math.PI / 2 + rand(-0.3, 0.3); brass(e.x + ca * 4, e.y + sa * 4, ea, 2.8); }
      G.shake = Math.max(G.shake, 1.8); G.kick.x -= ca * 1.3; G.kick.y -= sa * 1.3; G.bloom = Math.min(10, G.bloom + 1.2);
      AU.play(d.sound); G.noise = Math.max(G.noise || 0, 450 * (hasModule('scramblers', 3) ? 0.7 : 1));
    }
    if (!was && e.over) { msg('HMG overheated', '#ff9a3a'); AU.play('overheat', 0, e.x, e.y); }
    if (!trig && mouse.down && e.over && e.sndT <= 0) { e.sndT = 0.5; AU.play('empty'); }
  } else {
    if (shellStep(e, d, dt, trig)) {
      const nb = fireBullet(mx, my, e.gun, d.speed, 0, 0, d.range / d.speed, d.blast, d.color);
      if (nb) { nb.impact = d.impact; nb.ipen = 5; nb.pen = 5; nb.ff = 0.4; nb.src = 'your own cannon'; }
      G.shots++; e.rec = 1;
      muzzleFx(mx, my, e.gun, true); addLight(mx, my, 320, '255,190,110', 0.1, 1.5);
      for (let i = 0; i < 8; i++) { const q = part(mx, my, Math.cos(e.gun + rand(-1.2, 1.2)) * rand(40, 120), Math.sin(e.gun + rand(-1.2, 1.2)) * rand(40, 120), 0.7, 8, 'rgba(200,195,185,.45)', 0.9, 16); q.kind = 3; }
      G.shake = Math.max(G.shake, 6); G.kick.x -= ca * 7; G.kick.y -= sa * 7;
      AU.play(d.sound); G.noise = Math.max(G.noise || 0, 600);
      if (e.ammo === 0) { msg('Cannon dry. E: leave', '#9fb6c8'); e.life = Math.min(e.life, 8); }
    } else if (trig && e.ammo <= 0 && e.sndT <= 0) { e.sndT = 0.5; AU.play('empty'); }
  }
  e.sndT -= dt;
}

/* ---------- damage ---------- */
function empHurt(e, dmg, sx, sy, quiet) {
  if (e.hp <= 0) return;
  e.hp -= dmg; e.hitT = 0.12;
  if (!quiet && sx != null) { const a = Math.atan2(sy - e.y, sx - e.x), R = e.d.kind === 'wall' ? 8 : e.d.r; burst(sx + (e.x - sx) * 0.2 - Math.cos(a) * 2, sy + (e.y - sy) * 0.2, 3, '#ffd27a', 90, 0.25, 2); if (e.sndT <= 0 && e.d.kind === 'wall') { e.sndT = 0.12; AU.play('wallhit', 0, sx, sy); } }
  if (e.man && !quiet) G.shake = Math.max(G.shake, 2);
  if (!e.warn && e.hp < e.maxHp * 0.3 && e.hp > 0) { e.warn = true; msg(e.d.kind === 'wall' ? 'Wall is buckling' : e.d.name + ' badly damaged', '#ff9a3a'); }
}
/* hurtPlayer: hits from the front land on the gun shield while you man a gun; from the side or behind you are exposed */
function empShield(p, dmg, quiet, sx, sy) {
  const e = p.emp; if (!e || quiet || sx == null) return dmg;
  if (Math.abs(angDiff(e.gun, Math.atan2(sy - e.y, sx - e.x))) > EMP_SHIELD) return dmg;
  empHurt(e, dmg, sx, sy); AU.play('ping'); return 0;
}
/* explode() and Levy rockets */
function empBlast(x, y, r, dmg) {
  for (const e of EMP.list) {
    if (e.hp <= 0) continue;
    const R = e.d.kind === 'wall' ? e.d.th : e.d.r, dd = Math.sqrt(empDist2(e, x, y));
    if (dd < r + R) empHurt(e, dmg * (1 - 0.5 * dd / (r + R)) * 0.45, x, y, true);
  }
}
/* squared distance from (x, y) to the wall's centre line or the gun's pivot */
function empDist2(e, x, y) {
  if (e.d.kind !== 'wall') return d2(x, y, e.x, e.y);
  const t = clamp((x - e.x1) * e.ux + (y - e.y1) * e.uy, 0, e.d.len);
  return d2(x, y, e.x1 + e.ux * t, e.y1 + e.uy * t);
}
/* updateBullets: an enemy shot (acid, Tithe bolts) stops on a wall or a gun body */
function empBullet(b) {
  for (const e of EMP.list) {
    if (e.hp <= 0) continue;
    const R = e.d.kind === 'wall' ? e.d.th + 3 : e.d.r;
    if (Math.abs(b.x - e.x) > 100 || Math.abs(b.y - e.y) > 100 || empDist2(e, b.x, b.y) > R * R) continue;
    empHurt(e, b.dmg * G.diff.dmg, b.x - b.vx * 0.01, b.y - b.vy * 0.01);
    return true;
  }
  return false;
}
/* pushes a circle (x, y, r) off a wall or gun body; returns true on contact */
function empPushBody(o, e, r) {
  if (e.d.kind === 'wall') {
    const t = clamp((o.x - e.x1) * e.ux + (o.y - e.y1) * e.uy, 0, e.d.len), qx = e.x1 + e.ux * t, qy = e.y1 + e.uy * t, rr = e.d.th + r;
    let dx = o.x - qx, dy = o.y - qy; const dd = dx * dx + dy * dy;
    if (dd >= rr * rr) return false;
    let dl = Math.sqrt(dd); if (dl < 0.01) { dx = -e.uy; dy = e.ux; dl = 1; }
    o.x = qx + dx / dl * rr; o.y = qy + dy / dl * rr; return true;
  }
  const rr = e.d.r + r, dx = o.x - e.x, dy = o.y - e.y, dd = dx * dx + dy * dy;
  if (dd >= rr * rr) return false;
  const dl = Math.sqrt(dd) || 1; o.x = e.x + dx / dl * rr; o.y = e.y + dy / dl * rr; return true;
}
/* updateAliens: walls and gun bodies are solid; a hunting bug (or machine) that runs into one attacks it */
function empPush(a) {
  if (!EMP.list.length || a.d.fly || a.under || a.emerge > 0) return;
  for (const e of EMP.list) {
    if (e.hp <= 0 || Math.abs(a.x - e.x) > 130 || Math.abs(a.y - e.y) > 130) continue;
    if (!empPushBody(a, e, a.r)) continue;
    if (a.aggro && a.atkT <= 0 && !a.tut) {
      const ram = a.type === 'charger' && a.state === 2;
      a.atkT = a.d.atk; empHurt(e, a.d.dmg * G.diff.dmg * (ram ? 4 : 1), a.x, a.y);
      if (e.d.kind === 'wall') { const t = clamp((a.x - e.x1) * e.ux + (a.y - e.y1) * e.uy, 0, e.d.len); a.ang = Math.atan2(e.y1 + e.uy * t - a.y, e.x1 + e.ux * t - a.x); }
      else a.ang = Math.atan2(e.y - a.y, e.x - a.x);
      if (ram) { a.state = 0; a.stT = 2.5; a.stun = 2.5; a.vx = a.vy = 0; G.shake = Math.max(G.shake, 4); AU.play('boom', 0, a.x, a.y); }
    }
  }
}

/* ---------- per frame (from updateCallins) ---------- */
function updateEmplace(dt) {
  pingStep(dt);
  const p = G.player;
  for (let i = EMP.list.length - 1; i >= 0; i--) {
    const e = EMP.list[i], d = e.d;
    e.hitT = Math.max(0, e.hitT - dt); e.rec = Math.max(0, e.rec - dt * 8); e.smokeT -= dt;
    if (e.deploy > 0) { e.deploy -= dt; if (e.deploy <= 0) { AU.play(d.kind === 'wall' ? 'wallhit' : 'empmount', 1, e.x, e.y); G.shake = Math.max(G.shake, 1.5); } }
    e.life -= dt;
    if (!e.man) { if (d.kind === 'gun') heatStep(e, d, dt, false); else if (d.kind === 'cannon' && e.load > 0) e.load -= dt; e.sndT -= dt; }
    if (e.hp <= 0 || e.life <= 0) { empRemove(e, i, e.hp <= 0); continue; }
    if (d.kind === 'gun' && e.over && Math.random() < dt * 22) { const q = part(e.x + Math.cos(e.gun) * rand(14, 40), e.y + Math.sin(e.gun) * rand(14, 40), rand(-10, 10), -rand(20, 45), 0.8, 4, 'rgba(225,225,225,.35)', 0.95, 10); q.kind = 3; } // steam off the jacket
    if (e.hp < e.maxHp * 0.4 && e.smokeT <= 0) { e.smokeT = e.hp < e.maxHp * 0.2 ? 0.08 : 0.2; const q = part(e.x + rand(-12, 12), e.y + rand(-12, 12), G.wind.x * 2 + rand(-8, 8), -rand(20, 40), 1.4, 7, 'rgba(40,36,34,.4)', 0.97, 16); q.kind = 3; }
    e.near = d.kind !== 'wall' && !e.man && e.deploy <= 0 && !p.dead && !p.mech && !p.emp && p.dropT <= 0 && d2(p.x, p.y, e.x, e.y) < (d.r + 30) ** 2;
    if (!p.dead && p.dropT <= 0 && p.emp !== e && !p.mech && !(p.jumpT > 0)) empPushBody(p, e, p.r); // solid for the soldier too
  }
}
function empRemove(e, i, broke) {
  const p = G.player;
  if (p.emp === e) leaveEmplace(p);
  EMP.list.splice(i, 1);
  if (broke) {
    blastFx(e.x, e.y, e.d.kind === 'wall' ? 50 : 40); AU.play('boom', 0, e.x, e.y);
    const n = e.d.kind === 'wall' ? 16 : 10;
    for (let k = 0; k < n; k++) {
      const t = e.d.kind === 'wall' ? rand(-0.5, 0.5) * e.d.len : 0, ox = e.d.kind === 'wall' ? e.ux * t : 0, oy = e.d.kind === 'wall' ? e.uy * t : 0;
      const a = Math.random() * TAU, s = rand(100, 240), q = part(e.x + ox, e.y + oy, Math.cos(a) * s, Math.sin(a) * s, 1.1, rand(2.5, 4.5), '#4a4e54', 0.9); q.kind = 1; q.h = 4; q.vh = rand(80, 160);
    }
    msg(e.d.kind === 'wall' ? 'Wall down' : e.d.name + ' destroyed', '#ff6b5a');
  } else {
    for (let k = 0; k < 10; k++) { const q = part(e.x + rand(-18, 18), e.y + rand(-18, 18), rand(-50, 50), rand(-50, 50), 1.2, 11, 'rgba(160,150,140,.4)', 0.94, 18); q.kind = 3; }
    AU.play('equip', 0, e.x, e.y);
  }
}

/* ---------- pings ---------- */
function pingTarget(x, y) {
  let best = null, bd = 24;
  for (const a of G.aliens) {
    if (a.hp <= 0 || a.under || a.emerge > 0 || (a.stalk && !stalkerSeen(a))) continue;
    const d = Math.hypot(a.x - x, a.y - y) - a.r; if (d < bd) { bd = d; best = a; }
  }
  return best;
}
/* returns what happened: 'tag', 'untag', 'mark' or 'clear' */
function pingAt(x, y, a) {
  if (a) {
    const i = PING.tags.findIndex(t => t.a === a);
    if (i >= 0) { PING.tags.splice(i, 1); AU.play('pingmark', 1); return 'untag'; }
    PING.tags.push({ a, t: PING_TAG, t0: G.t }); if (PING.tags.length > PING_MAX) PING.tags.shift();
    AU.play('pingtag'); return 'tag';
  }
  if (PING.wp && Math.hypot(PING.wp.x - x, PING.wp.y - y) < PING_CLEAR) { PING.wp = null; AU.play('pingmark', 1); return 'clear'; }
  const W = G.world ? G.world.W : 1e9, H = G.world ? G.world.H : 1e9;
  PING.wp = { x: clamp(x, 20, W - 20), y: clamp(y, 20, H - 20), t: PING_WP, t0: G.t }; AU.play('pingmark'); return 'mark';
}
function ping() {
  const p = G.player; if (!G.world || !p || p.dead) return null;
  const m = screenToWorld(mouse.sx, mouse.sy);
  return pingAt(m.x, m.y, pingTarget(m.x, m.y));
}
function pingStep(dt) {
  if (PING.wp && (PING.wp.t -= dt) <= 0) PING.wp = null;
  for (let i = PING.tags.length - 1; i >= 0; i--) { const t = PING.tags[i]; t.t -= dt; if (t.t <= 0 || t.a.hp <= 0) PING.tags.splice(i, 1); }
}
/* markers for the minimap, tactical map, compass and edge arrows: wrap 06b's objPoints and objMini (06b loads after this file, so empReset installs it) */
function empMarkers() {
  if (objPoints.emp) return;
  const basePoints = objPoints, baseMini = objMini;
  objPoints = function () {
    const out = basePoints();
    if (PING.wp) out.push([PING.wp.x, PING.wp.y, '#5affd2', 'WAYPOINT', 2, 'wp']);
    for (const t of PING.tags) out.push([t.a.x, t.a.y, '#ff5a3c', t.a.d.name.toUpperCase(), 1, 'tag']);
    return out;
  };
  objMini = function (c, k, pulse) {
    baseMini(c, k, pulse);
    for (const e of EMP.list) { c.fillStyle = '#7dff6a'; if (e.d.kind === 'wall') { c.strokeStyle = '#7dff6a'; c.lineWidth = 2; c.beginPath(); c.moveTo(e.x1 * k, e.y1 * k); c.lineTo(e.x2 * k, e.y2 * k); c.stroke(); } else c.fillRect(e.x * k - 2.5, e.y * k - 2.5, 5, 5); }
    c.lineWidth = 1.3;
    for (const t of PING.tags) { c.strokeStyle = '#ff5a3c'; c.beginPath(); c.arc(t.a.x * k, t.a.y * k, 4 + pulse * 1.5, 0, TAU); c.stroke(); }
    if (PING.wp) { c.strokeStyle = '#5affd2'; miniDiamond(c, PING.wp.x * k, PING.wp.y * k, 4.5 + pulse); c.stroke(); }
  };
  objPoints.emp = true;
}

/* ---------- drawing (world space) ---------- */
/* top = false: walls and unmanned guns (under the soldier); true: the manned gun (over him, so his hands sit behind the breech) */
function drawEmplace(vis, top) {
  for (const e of EMP.list) {
    if (!!top !== e.man || !vis(e.x, e.y, e.d.kind === 'wall' ? e.d.len : 80)) continue;
    if (e.d.kind === 'wall') drawWall(e); else drawGunNest(e);
  }
}
function drawWall(e) {
  const d = e.d, k = 1 - clamp(e.deploy / 0.7, 0, 1), H = 11 * k * k, L = d.len, th = d.th, n = 5, pw = L / n;
  const dmg = 1 - e.hp / e.maxHp;
  if (!paintWall(e)) { // painted art (07j) or the procedural wall
  ctx.save(); ctx.translate(e.x, e.y);
  ctx.save(); ctx.translate(5, 7); ctx.rotate(e.ang); ctx.fillStyle = 'rgba(0,0,0,' + (0.32 * k) + ')'; ctx.fillRect(-L / 2 - 2, -th - 2, L + 4, th * 2 + 4); ctx.restore(); // shadow
  for (let i = 0; i < n; i++) {
    const cx = -L / 2 + pw * (i + 0.5), dy = (i % 2 ? 1 : -1) * 0.6, w2 = pw / 2 - 1.5;
    // side faces (extruded upward)
    for (let h = 0; h <= H; h += 2) { ctx.save(); ctx.translate(0, -h); ctx.rotate(e.ang); ctx.fillStyle = h === 0 ? '#2a2e33' : '#3b4148'; ctx.fillRect(cx - w2, -th + dy, w2 * 2, th * 2); ctx.restore(); }
    ctx.save(); ctx.translate(0, -H); ctx.rotate(e.ang);
    const g = ctx.createLinearGradient(0, -th, 0, th); g.addColorStop(0, '#9aa3ad'); g.addColorStop(0.5, '#737c86'); g.addColorStop(1, '#565e67');
    ctx.fillStyle = e.hitT > 0 ? '#e8e2d8' : g; ctx.fillRect(cx - w2, -th + dy, w2 * 2, th * 2);
    ctx.fillStyle = '#e0b030'; ctx.fillRect(cx - w2, -th + dy, w2 * 2, 4); // hazard edge on the enemy side
    ctx.fillStyle = '#1e1e1e'; for (let s = -w2 + 2; s < w2 - 2; s += 7) { ctx.beginPath(); ctx.moveTo(cx + s, -th + dy); ctx.lineTo(cx + s + 3.5, -th + dy); ctx.lineTo(cx + s + 1.5, -th + dy + 4); ctx.lineTo(cx + s - 2, -th + dy + 4); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = 'rgba(20,24,28,.55)'; ctx.fillRect(cx - w2 + 3, 1 + dy, w2 * 2 - 6, 2); // panel seam
    ctx.fillStyle = '#c8ccd0'; ctx.fillRect(cx - w2 + 2, th - 4 + dy, 2, 2); ctx.fillRect(cx + w2 - 4, th - 4 + dy, 2, 2); // bolts
    if (dmg > 0.25) { // cracks spread as it takes damage
      ctx.strokeStyle = 'rgba(25,20,18,.75)'; ctx.lineWidth = 1; ctx.beginPath();
      const c = Math.min(3, Math.floor(dmg * 4)), sd = e.seed + i * 7.3;
      for (let j = 0; j < c; j++) { const ox = Math.sin(sd + j * 2.1) * w2 * 0.6, oy = Math.cos(sd * 1.7 + j) * th * 0.5; ctx.moveTo(cx + ox, oy); ctx.lineTo(cx + ox + 5, oy + 4); ctx.lineTo(cx + ox + 3, oy + 8); ctx.moveTo(cx + ox, oy); ctx.lineTo(cx + ox - 5, oy - 3); }
      ctx.stroke();
    }
    ctx.restore();
  }
  // end posts with a status light
  for (const s of [-1, 1]) {
    const px = Math.cos(e.ang) * (L / 2 + 3) * s, py = Math.sin(e.ang) * (L / 2 + 3) * s - H;
    ctx.fillStyle = '#2c3036'; ctx.beginPath(); ctx.arc(px, py + H * 0.4, 6.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#4a5058'; ctx.beginPath(); ctx.arc(px, py, 5.5, 0, TAU); ctx.fill();
    ctx.fillStyle = e.hp < e.maxHp * 0.3 ? (Math.sin(G.t * 10) > 0 ? '#ff4a32' : '#5a1a14') : '#7dff6a'; ctx.beginPath(); ctx.arc(px, py, 2.2, 0, TAU); ctx.fill();
  }
  ctx.restore();
  }
  if (e.hp < e.maxHp) empBar(e.x, Math.min(e.y1, e.y2) - 18 - H, e.hp / e.maxHp, 40); // above the top end
}
function empBar(x, y, f, w) {
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 5);
  ctx.fillStyle = f < 0.3 ? '#ff5a3c' : f < 0.6 ? '#ffc23c' : '#7dff6a'; ctx.fillRect(x - w / 2, y, w * clamp(f, 0, 1), 3);
}
function drawGunNest(e) {
  const d = e.d, at = d.kind === 'cannon', k = 1 - clamp(e.deploy / 1.1, 0, 1), R = d.r;
  if (!paintGunNest(e)) { // painted art (07j) or the procedural nest
  ctx.save(); ctx.translate(e.x, e.y); ctx.scale(EMP_VS, EMP_VS); // drawn larger than the hitbox, like the bugs
  // base: shadow, sandbag crescent toward the facing, plate and legs
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(4, 6, R + 10, R + 6, 0, 0, TAU); ctx.fill();
  ctx.save(); ctx.rotate(e.base);
  const span = d.arc + 0.35, nb = at ? 9 : 8;
  for (let i = 0; i < nb; i++) {
    const a = -span + (2 * span) * (i + 0.5) / nb, rr = R + 9;
    ctx.save(); ctx.translate(Math.cos(a) * rr, Math.sin(a) * rr); ctx.rotate(a + Math.PI / 2);
    ctx.fillStyle = '#5c5240'; ctx.beginPath(); ctx.ellipse(0, 1.5, 7.5, 5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = i % 2 ? '#8a7b5c' : '#7e7054'; ctx.beginPath(); ctx.ellipse(0, 0, 7, 4.5, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(40,32,22,.6)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-4, -1); ctx.lineTo(4, -1); ctx.stroke();
    ctx.restore();
  }
  ctx.strokeStyle = '#2a2e33'; ctx.lineWidth = at ? 4 : 3; ctx.lineCap = 'round'; ctx.beginPath(); // legs
  for (const a of at ? [0.7, -0.7, 2.4, -2.4] : [0, 2.2, -2.2]) { ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * (R + (at ? 6 : 2)), Math.sin(a) * (R + (at ? 6 : 2))); }
  ctx.stroke(); ctx.lineCap = 'butt';
  if (at) { ctx.fillStyle = '#3a3f46'; for (const a of [0.7, -0.7, 2.4, -2.4]) { ctx.beginPath(); ctx.arc(Math.cos(a) * (R + 6), Math.sin(a) * (R + 6), 3.5, 0, TAU); ctx.fill(); } }
  ctx.restore();
  ctx.fillStyle = '#30353b'; ctx.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.39; ctx.lineTo(Math.cos(a) * 12, Math.sin(a) * 12); } ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#4b525a'; ctx.beginPath(); ctx.arc(0, 0, 8, 0, TAU); ctx.fill();
  // the turning part: rises out of the pod as it deploys, recoils when it fires
  ctx.rotate(e.gun); ctx.scale(0.55 + 0.45 * k, 0.55 + 0.45 * k); ctx.translate(-e.rec * (at ? 6 : 2.5), 0);
  const hit = e.hitT > 0;
  if (at) {
    ctx.fillStyle = hit ? '#eee' : '#3c4248'; ctx.fillRect(-18, -8, 22, 16); // breech
    ctx.fillStyle = '#2a2e33'; ctx.fillRect(-22, -5, 5, 10);
    ctx.fillStyle = metalFill(0, -5, 0, 5, '#7a838c', '#545c64', '#363c42'); ctx.fillRect(2, -4.5, 54, 9); // barrel
    ctx.fillStyle = '#2f343a'; ctx.fillRect(4, 5, 30, 3); ctx.fillRect(4, -8, 30, 3); // recoil cylinders
    ctx.fillStyle = '#3a4046'; ctx.fillRect(54, -7, 10, 14); ctx.fillStyle = '#1a1d20'; ctx.fillRect(57, -7, 2, 14); ctx.fillRect(61, -7, 1.5, 14); // muzzle brake
    ctx.fillStyle = '#c9a14a'; for (let i = 0; i < Math.min(7, e.ammo); i++) ctx.fillRect(-16 + i * 3, 9, 2.2, 6); // shells in the side rack
  } else {
    ctx.fillStyle = '#2a2e33'; ctx.fillRect(-17, -7, 3, 4); ctx.fillRect(-17, 3, 3, 4); // spade grips
    ctx.fillStyle = hit ? '#eee' : '#363b41'; ctx.fillRect(-14, -5.5, 26, 11); // receiver
    ctx.fillStyle = '#5a6340'; ctx.fillRect(-9, 6, 13, 9); ctx.fillStyle = '#c9a14a'; ctx.fillRect(-6, 4, 7, 2.5); // ammo can and belt
    const hc = e.heat > 0.05 ? 'rgba(255,' + Math.round(150 - e.heat * 110) + ',60,' + (e.heat * 0.9) + ')' : null;
    ctx.fillStyle = '#4a5158'; ctx.fillRect(12, -4, 22, 8); // cooling jacket
    ctx.fillStyle = '#1e2226'; for (let x = 15; x < 32; x += 4) { ctx.beginPath(); ctx.arc(x, 0, 1.3, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#2c3136'; ctx.fillRect(34, -2, 12, 4); ctx.fillStyle = '#1a1d20'; ctx.fillRect(45, -3, 4, 6); // barrel and flash hider
    if (hc) { ctx.fillStyle = hc; ctx.fillRect(12, -4, 37, 8); }
  }
  // gun shield: a curved plate with a sight slit
  const sh = at ? 20 : 16, sx0 = at ? 6 : 8;
  ctx.fillStyle = '#3e4530'; ctx.beginPath(); ctx.moveTo(sx0 - 1, -sh); ctx.quadraticCurveTo(sx0 + 7, 0, sx0 - 1, sh); ctx.lineTo(sx0 - 5, sh); ctx.quadraticCurveTo(sx0 + 3, 0, sx0 - 5, -sh); ctx.closePath(); ctx.fill();
  ctx.fillStyle = hit ? '#fff' : '#6b7650'; ctx.beginPath(); ctx.moveTo(sx0, -sh); ctx.quadraticCurveTo(sx0 + 8, 0, sx0, sh); ctx.lineTo(sx0 - 3, sh); ctx.quadraticCurveTo(sx0 + 5, 0, sx0 - 3, -sh); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e0b030'; ctx.fillRect(sx0 - 1, -sh, 3, 3); ctx.fillRect(sx0 - 1, sh - 3, 3, 3);
  ctx.restore();
  }
  // labels and bars (not rotated)
  ctx.textAlign = 'center'; ctx.font = 'bold 11px "Barlow Condensed", sans-serif';
  if (e.near) { ctx.fillStyle = '#c8ffb8'; ctx.fillText((at ? 'CANNON' : 'HMG') + ' [E]', e.x, e.y - R * EMP_VS - 22); }
  if (e.hp < e.maxHp) empBar(e.x, e.y - R * EMP_VS - 16, e.hp / e.maxHp, 34);
  if (e.man) { // the traverse limits
    ctx.strokeStyle = 'rgba(125,255,106,.28)'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 6]); ctx.beginPath();
    for (const s of [-1, 1]) { const a = e.base + d.arc * s; ctx.moveTo(e.x + Math.cos(a) * (R + 22), e.y + Math.sin(a) * (R + 22)); ctx.lineTo(e.x + Math.cos(a) * 150, e.y + Math.sin(a) * 150); }
    ctx.stroke(); ctx.beginPath(); ctx.arc(e.x, e.y, 150, e.base - d.arc, e.base + d.arc); ctx.stroke(); ctx.setLineDash([]);
  }
}

/* ---------- screen space (after the lighting, fog and night, so tags show through them) ---------- */
function drawPings() {
  const p = G.player, Z = SCALE, sx = x => (x - G.cam.x) * Z + VW / 2, sy = y => (y - G.cam.y) * Z + VH / 2;
  ctx.textAlign = 'center'; ctx.font = '700 12px "Barlow Condensed", sans-serif';
  for (const t of PING.tags) {
    const a = t.a, x = sx(a.x), y = sy(a.y); if (x < -60 || y < -60 || x > VW + 60 || y > VH + 60) continue;
    const pop = Math.max(0, 1 - (G.t - t.t0) * 4), R = (a.r * 1.5 + 6) * Z * (1 + pop * 0.6), al = Math.min(1, t.t), c = R * 0.45;
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(G.t * 1.5) * 0.25); ctx.globalAlpha = al;
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.beginPath();
    for (const [ux, uy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { const cx = ux * R * 0.8, cy = uy * R * 0.8; ctx.moveTo(cx - ux * c, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy - uy * c); } // corner brackets
    ctx.stroke(); ctx.lineWidth = 2; ctx.strokeStyle = '#ff5a3c'; ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = al; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.fillStyle = '#ffb4a0';
    const lbl = Math.round(Math.hypot(a.x - p.x, a.y - p.y) / 10) + 'm'; ctx.strokeText(lbl, x, y - R - 6); ctx.fillText(lbl, x, y - R - 6);
    ctx.globalAlpha = 1;
  }
  const wp = PING.wp;
  if (wp) {
    const x = sx(wp.x), y = sy(wp.y), pulse = 0.5 + 0.5 * Math.sin(G.t * 4), pop = Math.max(0, 1 - (G.t - wp.t0) * 3), al = Math.min(1, wp.t / 2);
    if (x > -40 && y > -40 && x < VW + 40 && y < VH + 80) {
      ctx.globalAlpha = al;
      ctx.strokeStyle = 'rgba(90,255,210,' + (0.35 + 0.4 * pulse) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y, (14 + pulse * 6 + pop * 30) * Z, (7 + pulse * 3 + pop * 15) * Z, 0, 0, TAU); ctx.stroke();
      const g = ctx.createLinearGradient(0, y, 0, y - 70); g.addColorStop(0, 'rgba(90,255,210,.75)'); g.addColorStop(1, 'rgba(90,255,210,0)');
      ctx.fillStyle = g; ctx.fillRect(x - 1.5, y - 70, 3, 70);
      ctx.save(); ctx.translate(x, y - 46); ctx.fillStyle = '#5affd2'; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 2; miniDiamond(ctx, 0, 0, 7 + pop * 5); ctx.stroke(); ctx.fill(); ctx.restore();
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.fillStyle = '#c8fff0';
      const lbl = Math.round(Math.hypot(wp.x - p.x, wp.y - p.y) / 10) + 'm'; ctx.strokeText(lbl, x, y - 58); ctx.fillText(lbl, x, y - 58);
      ctx.globalAlpha = 1;
    }
  }
  // manned gun: heat or shells under the crosshair
  const e = p.emp; if (!e || p.dead) return;
  const cx = mouse.sx, cy = mouse.sy + 30, w = 64;
  ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(cx - w / 2 - 2, cy - 2, w + 4, 8);
  ctx.font = '700 11px "Barlow Condensed", sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)';
  let txt;
  if (e.d.kind === 'gun') {
    ctx.fillStyle = e.over ? (Math.sin(G.t * 14) > 0 ? '#ff4a32' : '#ff9a3a') : e.heat > 0.7 ? '#ffb23c' : '#ffe08a'; ctx.fillRect(cx - w / 2, cy, w * e.heat, 4);
    txt = e.over ? 'OVERHEATED' : 'HEAT';
  } else {
    ctx.fillStyle = '#ffc85a'; ctx.fillRect(cx - w / 2, cy, w * (e.load > 0 ? 1 - e.load / e.d.rate : 1), 4);
    txt = e.ammo > 0 ? 'SHELLS ' + e.ammo : 'DRY';
  }
  ctx.fillStyle = e.over || (e.d.kind === 'cannon' && e.ammo <= 0) ? '#ff6a4a' : '#e8f0e0'; ctx.strokeText(txt, cx, cy + 17); ctx.fillText(txt, cx, cy + 17);
}

/* stratagem icons (48×48, cream class h highlights), merged into ICON by 10-hud */
const EMP_ICON = {
  hmgnest: '<path d="M3 46c2-8 9-12 21-12s19 4 21 12z"/><path class="h" d="M9 42h7v2H9zM21 40h7v2h-7zM33 42h6v2h-6z"/><g transform="rotate(-32 22 28)"><path d="M8 24h18v9H8zM5 25h3v7H5z"/><path d="M26 26h14v5H26zM40 25h5v7h-5z"/><path class="h" d="M28 27h2v3h-2zM32 27h2v3h-2zM36 27h2v3h-2z"/><path d="M22 16h5v25h-5z"/></g>',
  atnest: '<path d="M4 46l9-14h5l-7 14zM44 46l-9-14h-5l7 14z"/><path d="M15 30h18v9H15z"/><g transform="rotate(-38 22 30)"><path d="M6 24h16v12H6z"/><path d="M22 26.5h16v7H22z"/><path d="M37 23.5h7v13h-7z"/><path class="h" d="M9 27h4v6H9zM39.5 23.5h1.5v13h-1.5z"/></g>',
  barrier: '<path d="M2 22h13v22H2zM17.5 22h13v22h-13zM33 22h13v22H33z"/><path class="h" d="M2 22h13v4H2zM17.5 22h13v4h-13zM33 22h13v4H33z"/><path class="h" d="M24 2l8 9h-5v7h-6v-7h-5z"/>',
};
