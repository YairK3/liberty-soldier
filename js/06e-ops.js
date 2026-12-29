/* ===================== operations and quick missions (added 2026-12-10, round 6) =====================
   Quick missions (w.main, picked by quickFor() inside mainFor() on about 1 in 5 maps from mission 3, and in operations):
   'blitz'  no main objective: more nests, close together (QM_BLITZ_NESTS), a 12-minute destroyer clock (w.limit), extraction opens
            when every nest, fabricator or spire is gone. Works for all three factions (new nests go through machWorld/codaWorld).
   'erad'   Eradication: a fortified field camp (w.camp: three Breakwater panels, a manned HMG, a resupply crate). Step in to start
            the defence, then kill eradNeed() enemies within ERAD_TIME while waves come from 2-3 sides (spawnGroup, so each
            faction arrives its own way). Nests are optional here (w.nestFree). The timer running out fails the mission.
   Operations (SAVE.op): a contested planet offers a chain of 2-3 missions with 1-2 operation-wide modifiers (OP_MODS, flagged
   `op` in MODIFIERS so they stay out of the briefing toggles and the Daily Op pool). SAVE.op = { lvl, name, steps, mods, i, res }.
   While SAVE.level is the operation's planet (and it isn't a Daily Op) the mission main comes from op.steps[op.i] (opMainFor).
   A loss still moves the operation on but lowers its grade; the last mission pays opPay() (samples, rare, XP, liberation).
   Hooks: 06b (mainFor → quickFor, genObjectives → opMainFor/genQuick, objStart → qmStart, mainDone, mainCards, mainShort, mainStat,
   mainBrief, objPoints, drawObjectives, objLights, objInteract, updateObjectives), 06-mission (startMission → opApplyMods, patrols ×
   d.patrol, doneCount, checkObjectives nestFree, updateClock missionLimit, endMission → opAfterMission), 04-entities (damageAlien kill →
   qmOnKill), 09-render (drawTelegraphs → qmMarks), 10-hud (op card, nest card, briefing card, results, ocIcon), 10b-warmap (info card,
   planet tag), 11-main (__g.win → qmWin), 01-core (SAVE.op), 02-data (MODIFIERS, missionLimit). */
const QUICK = ['blitz', 'erad'];
const BLITZ_LIMIT = 12 * 60, ERAD_LIMIT = 15 * 60, ERAD_TIME = 300;
const ERAD_NEED = [40, 55, 70, 85]; // enemies to kill at the camp, by difficulty (Easy .. Extreme), plus a little per mission
function eradNeed(di, level) { return ERAD_NEED[clamp(di | 0, 0, 3)] + Math.min(25, Math.round(lvlScale(level || 1) * 1.5)); }
const QM_BLITZ_NESTS = 8; // at most this many on a Blitz map (others: 5)
const OP_STEP_NAME = { uplink: 'Uplinks', cells: 'Warden relay', alpha: 'The Cantor', evac: 'Evacuation', demo: 'Brood heart', blitz: 'Blitz', erad: 'Eradication' };
const OP_NAMES = ['Iron Psalm', 'Long Vigil', 'Hollow Bell', 'Red Ledger', 'Quiet Choir', 'Stone Hymn', 'Last Lantern', 'Cold Anvil', 'Ashen Oath', 'Glass Tide', 'Low Thunder', 'Pale Harvest', 'Bright Hammer', 'Deep Chord', 'Steady Hand', 'Night Tally'];
const OP_MODS = ['slow', 'thin', 'patrol', 'frenzy', 'glass'];

/* ---------- quick missions in the main rotation ---------- */
/* from mission 3, a seeded ~20% of maps are a quick mission; never the same main as the map before (prev) */
function quickFor(level, prev) {
  if (level < 3) return null;
  const r = mulberry32((level * 6151) ^ 0x9b1172)();
  if (r >= 0.2) return null;
  let q = r < 0.1 ? 'blitz' : 'erad';
  if (q === prev) q = q === 'blitz' ? 'erad' : 'blitz';
  return q;
}

/* ---------- generation (from genObjectives) ---------- */
function qmNest(rnd, x, y, level) { // the same shape genWorld gives a nest
  const hp = 650 + lvlScale(level) * 60, creepR = 230 + rnd() * 70, eggs = [], veins = [], spores = [], holes = [], stalks = [];
  for (let k = 0; k < 5; k++) { const a = rnd() * TAU, r = 80 + rnd() * (creepR - 110); eggs.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, rot: rnd() * TAU }); }
  for (let k = 0; k < 7; k++) {
    let a = (k / 7) * TAU + rnd() * 0.6, r = 40; const pts = [Math.cos(a) * r, Math.sin(a) * r];
    while (r < creepR - 25) { r += 25 + rnd() * 25; a += (rnd() - 0.5) * 0.7; pts.push(Math.cos(a) * r, Math.sin(a) * r); }
    veins.push(pts);
  }
  for (let k = 0; k < 10; k++) { const a = rnd() * TAU, r = 60 + rnd() * (creepR - 80); spores.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, ph: rnd() * TAU }); }
  const nh = 3 + ((rnd() * 3) | 0);
  for (let tries = 0; holes.length < nh && tries < 200; tries++) {
    const a = rnd() * TAU, d = 20 + rnd() * 80, hx = x + Math.cos(a) * d, hy = y + Math.sin(a) * d;
    if (holes.some(o => d2(o.x, o.y, hx, hy) < 60 * 60)) continue;
    const hhp = 300 + lvlScale(level) * 30;
    holes.push({ x: hx, y: hy, r: 22, hp: hhp, max: hhp, dead: false, flash: 0, rot: rnd() * TAU });
  }
  for (let k = 0; k < 2; k++) { const a = rnd() * TAU, d = 110 + rnd() * 50; stalks.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, ph: rnd() * TAU }); }
  return { holes, stalks, x, y, r: 42, hp, max: hp, dead: false, spawnT: 2 + rnd() * 3, flash: 0, pulse: rnd() * TAU, creepR, creepEdge: blobRadii(rnd, 28, 0.86, 1.06), eggs, veins, spores, rot: rnd() * TAU };
}
function genQuick(w, slots, clear, level) {
  const rnd = mulberry32((level * 31337) ^ 0x0b11b2);
  w.terminals = [];
  if (w.main === 'blitz') {
    w.limit = BLITZ_LIMIT;
    const want = Math.min(QM_BLITZ_NESTS, Math.max(6, w.nests.length + 3)), base = w.nests.slice();
    for (let relax = 0; relax < 3 && w.nests.length < want; relax++) {
      for (let i = 0; i < 400 && w.nests.length < want; i++) {
        const n0 = base[(rnd() * base.length) | 0], a = rnd() * TAU, d = 430 + rnd() * (260 + relax * 200), x = n0.x + Math.cos(a) * d, y = n0.y + Math.sin(a) * d;
        if (x < 320 || y < 320 || x > w.W - 320 || y > w.H - 320) continue;
        if (d2(x, y, w.start.x, w.start.y) < (1000 - relax * 150) ** 2 || d2(x, y, w.extract.x, w.extract.y) < 750 * 750) continue;
        if (w.nests.some(n => d2(x, y, n.x, n.y) < 430 * 430) || !clear(x, y, 120 - relax * 20)) continue;
        const n = qmNest(rnd, x, y, level);
        if (w.faction === MACH_ID) machWorld({ nests: [n] }, level); else if (w.faction === CODA_ID) codaWorld({ nests: [n] }, level);
        w.nests.push(n);
        const sa = rnd() * TAU; w.samples.push({ x: x + Math.cos(sa) * 190, y: y + Math.sin(sa) * 190, rare: false, taken: false });
      }
    }
  } else if (w.main === 'erad') {
    w.limit = ERAD_LIMIT; w.nestFree = true;
    slots.sort((a, b) => d2(a.x, a.y, w.W / 2, w.H / 2) - d2(b.x, b.y, w.W / 2, w.H / 2));
    let c = null;
    for (const s of slots) { if (clear(s.x, s.y, 150)) { c = s; break; } }
    for (let i = 0; i < 400 && !c; i++) { const s = slots[0], a = rnd() * TAU, d = 100 + rnd() * 500, x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d; if (clear(x, y, 150 - i * 0.2) && !w.nests.some(n => d2(x, y, n.x, n.y) < 600 * 600)) c = { x, y }; }
    if (!c) c = slots[0];
    w.camp = { x: c.x, y: c.y, r: 150, ang: rnd() * TAU };
  }
}

/* ---------- runtime ---------- */
function qmIcons() {
  if (typeof OBJ_ICON === 'undefined' || OBJ_ICON.camp) return;
  OBJ_ICON.camp = '<path d="M24 6l20 34H4z"/><path class="h" d="M24 20l8 20H16z"/><path d="M22 2h3v8h-3z"/><path class="h" d="M25 2h9l-3 3 3 3h-9z"/>';
  OBJ_ICON.blitz = '<path d="M28 2L8 27h13l-4 19 23-28H27z"/><path class="h" d="M26 8l-3 13h7z"/>';
  OBJ_ICON.op = '<path d="M4 6h40v8L24 26 4 14z"/><path d="M4 22l20 12 20-12v8L24 42 4 30z"/><path class="h" d="M10 9h28l-14 8z"/>';
}
function qmIconKey(cls, text) {
  const t = String(text).toUpperCase();
  if (/OPERATION/.test(t)) return 'op';
  if (/ERADICAT|CAMP/.test(t)) return 'camp';
  if (/BLITZ/.test(t)) return 'blitz';
  return null;
}
/* from objStart: the camp's walls, gun and crate; a message for a Blitz */
function qmStart(w) {
  qmIcons();
  if (w.limit && w.clutch) w.clutch.hatchAt = Math.min(w.clutch.hatchAt, w.limit * 0.6); // the brood farm hatches before a short clock runs out
  if (w.main === 'blitz' && !G.tut) msg('Blitz: destroy every ' + nestWord(w, 1).toLowerCase() + ' in ' + Math.round(BLITZ_LIMIT / 60) + ' minutes', '#ff9a3a');
  const C = w.camp; if (!C) return;
  Object.assign(C, { st: 'idle', kills: 0, need: eradNeed(G.diffIdx, G.level), t: ERAD_TIME, waveT: 2, wave: 0, crateT: 0, warned: 0, done: false });
  C.crate = { x: C.x + Math.cos(C.ang + Math.PI) * 52, y: C.y + Math.sin(C.ang + Math.PI) * 52 };
  if (typeof spawnEmplace !== 'function') return;
  for (let k = 0; k < 3; k++) { // three armoured panels round the camp with gaps between them
    const a = C.ang + Math.PI / 3 + k * TAU / 3, x = C.x + Math.cos(a) * 128, y = C.y + Math.sin(a) * 128, e = spawnEmplace('barrier', x, y);
    const wa = a + Math.PI / 2; e.ang = wa; e.ux = Math.cos(wa); e.uy = Math.sin(wa); e.base = e.gun = a;
    e.x1 = x - e.ux * e.d.len / 2; e.y1 = y - e.uy * e.d.len / 2; e.x2 = x + e.ux * e.d.len / 2; e.y2 = y + e.uy * e.d.len / 2;
    e.deploy = 0; e.life = e.maxLife = 1e6; e.camp = true;
  }
  const g = spawnEmplace('hmgnest', C.x + Math.cos(C.ang) * 30, C.y + Math.sin(C.ang) * 30); // faces out through a gap
  g.base = g.gun = C.ang; g.deploy = 0; g.life = g.maxLife = 1e6; g.camp = true;
}
function qmMainDone(w) {
  if (w.main === 'blitz') return true;
  if (w.main === 'erad') return !!(w.camp && w.camp.done);
  return null;
}
function qmDone3(w) {
  if (w.main === 'blitz') { const n = w.nests.length; return n ? Math.min(3, Math.floor(3 * (n - nestsLeft()) / n)) : 3; }
  if (w.main === 'erad') { const C = w.camp; return C.done ? 3 : Math.min(2, Math.floor(3 * (C.kills || 0) / (C.need || 50))); }
  return 0;
}
function qmWin(w) { const C = w.camp; if (C) { C.done = true; C.st = 'done'; C.kills = Math.max(C.kills || 0, C.need || 0); } }
/* E at the camp crate: a full refill of ammo and grenades, then it restocks for 45 s */
function qmInteract(p) {
  const C = G.world.camp; if (!C || !C.crate || d2(p.x, p.y, C.crate.x, C.crate.y) > 42 * 42) return false;
  if (C.crateT > 0) { msg('Crate restocking: ' + Math.ceil(C.crateT) + ' s', '#9fb6c8'); AU.play('err'); return true; }
  for (const wp of p.weapons) if (wp) wp.mags = wp.def.maxMags;
  if (p.pack && p.pack.maxAmmo) p.pack.ammo = p.pack.maxAmmo;
  p.nades = maxNades(); C.crateT = 45;
  msg('Camp crate: ammo and grenades refilled', '#e0c84a'); AU.play('pickup'); burst(C.crate.x, C.crate.y, 10, '#e0c84a', 90, 0.5, 3);
  return true;
}
/* a kill near the camp while it is under attack (damageAlien) */
function qmOnKill(a) {
  const w = G.world, C = w && w.camp;
  if (!C || C.st !== 'on' || C.done || a.tut || a.type === 'writ' || G.phase !== 'obj') return; // a planted gun is no kill
  if (d2(a.x, a.y, C.x, C.y) > 1200 * 1200) return;
  C.kills++;
  if (C.kills >= C.need) { C.done = true; C.st = 'done'; G.carried.c += 2; msg('Camp held! +2 samples', '#7dff8a'); AU.play('sting'); storyLine('Oath Actual: "Ground is ours. Get to the pad."'); checkObjectives(); }
}
function updateQuick(dt, alive) {
  const w = G.world, C = w.camp, p = G.player;
  if (!C || C.done || G.phase !== 'obj' || G.tut || C.st === 'failed') return;
  C.crateT = Math.max(0, C.crateT - dt);
  if (C.st === 'idle') {
    if (alive && d2(p.x, p.y, C.x, C.y) < C.r * C.r) { C.st = 'on'; C.waveT = 2.5; msg('Hold the camp: kill ' + C.need + ' enemies', '#ff6a4a'); AU.play('alarm'); }
    return;
  }
  const L = lvlScale(G.level);
  C.t -= dt; C.waveT -= dt;
  if (C.waveT <= 0) {
    C.waveT = Math.max(5, 9 - L * 0.3) * G.diff.wave; C.wave++;
    if (G.aliens.length < G.maxAliens * 1.7) {
      const sides = G.level >= 6 ? 3 : 2, base = Math.random() * TAU;
      for (let k = 0; k < sides; k++) { const a = base + k * TAU / sides + rand(-0.3, 0.3); qmSpawn(C.x + Math.cos(a) * 650, C.y + Math.sin(a) * 650, 2 + L * 0.45, 0, 140); }
    }
  }
  if (C.t <= 60 && C.warned < 1) { C.warned = 1; msg('1 minute left to hold the camp', '#ff6b5a'); AU.play('alarm'); }
  if (C.t <= 0 && G.result == null) { C.st = 'failed'; G.result = 'lose'; G.failWhy = 'The camp timer ran out'; G.overT = 3.5; msg('Out of time. Mission failed', '#ff6b5a'); AU.play('alarm'); }
}

/* Eradication waves dig out (or drop in, or warp in) at a point near the camp. spawnGroup (06-mission) only rallies
   nearby units and nest spawns now, so the camp keeps its own spawner. Waves may pass the cap (up to 2x). */
function qmSpawn(cx, cy, n, minR, maxR) {
  n = Math.max(1, Math.round(n * G.diff.group));
  const p = G.player;
  let spawned = 0;
  for (let tries = 0; tries < 40 && spawned < n; tries++) {
    const a = Math.random() * TAU, r = rand(minR, maxR);
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (!freeSpot(x, y, 30) || d2(x, y, p.x, p.y) < 380 * 380) continue;
    if (G.faction === MACH_ID) decal(x, y, 30, '', 4); else if (G.faction === CODA_ID) codaBlinkFx(x, y); else { G.breaches.push({ x, y, t: 1.2 }); decal(x, y, 34, 'rgba(50,35,20,.5)', 2); }
    const t0 = alienType(), pack = t0 === 'hunter';
    const k = Math.min(n - spawned, pack ? 3 + ((Math.random() * 3) | 0) : 2 + ((Math.random() * 3) | 0));
    for (let i = 0; i < k; i++) {
      const al = spawnAlien(pack ? 'hunter' : i === 0 ? t0 : alienType(), x + rand(-25, 25), y + rand(-25, 25), true, true);
      if (al) { al.emerge = 0.4 + i * 0.25; if (al.d.mach) { al.dropIn = true; al.emerge = Math.min(0.55, 0.3 + i * 0.08); } else if (al.d.coda) al.warp = true; pushOut(al, al.r); spawned++; }
    }
  }
  return spawned;
}

/* ---------- HUD, briefing and markers ---------- */
function qmCards(card) {
  const w = G.world;
  if (w.main === 'blitz') { const left = Math.max(0, missionLimit() - (G.clock || 0)); return card('o' + (nestsLeft() === 0 ? ' ok' : ''), 'BLITZ', fmtTime(Math.ceil(left)), 'No main objective · clear them all'); }
  if (w.main === 'erad') {
    const C = w.camp;
    if (C.done) return card('r ok', 'ERADICATE', '✔');
    return card('r' + (C.st === 'on' && C.t < 60 ? ' act' : ''), 'ERADICATE', C.kills + '/' + C.need, C.st === 'idle' ? 'Reach the field camp' : fmtTime(Math.max(0, Math.ceil(C.t))) + ' left · waves from all sides', C.kills / C.need);
  }
  return '';
}
function qmShort() { const w = G.world; return w.main === 'blitz' ? 'BLITZ' : w.main === 'erad' ? 'KILLS ' + w.camp.kills + '/' + w.camp.need : ''; }
function qmStat() { const w = G.world; return w.main === 'blitz' ? ['Blitz', nestsLeft() + ' left'] : w.main === 'erad' ? ['Kills', w.camp.kills + '/' + w.camp.need] : null; }
function qmBrief(objRow) {
  const w = G.world; qmIcons();
  if (w.main === 'blitz') return objRow('o', 'blitz', 'Blitz', 'No main objective. ' + w.nests.length + ' ' + nestWord(w, 2).toLowerCase() + ', close together: destroy them all within ' + Math.round(BLITZ_LIMIT / 60) + ' minutes, then extract.');
  if (w.main === 'erad') { const n = eradNeed(SAVE.difficulty, w.level); return objRow('r', 'camp', 'Eradication: kill ' + n, 'Reach the field camp, then kill ' + n + ' enemies in ' + Math.round(ERAD_TIME / 60) + ' minutes while waves come from several sides. The camp has walls, a heavy gun and a resupply crate. Run out of time and the mission fails.'); }
  return '';
}
function qmNestRow(objRow, w) { return objRow('o opt', w.faction === CODA_ID ? 'spire' : w.faction === MACH_ID ? 'fab' : 'nest', w.nests.length + ' ' + nestWord(w, w.nests.length), 'Optional on this mission. They still send out enemies.', 'Optional'); }
function qmPoints(out) {
  const C = G.world.camp;
  if (C && !C.done && G.phase === 'obj') out.push([C.x, C.y, '#ff6a4a', C.st === 'on' ? 'CAMP ' + C.kills + '/' + C.need : 'FIELD CAMP', 2, 'camp']);
}
function drawQuick(vis) {
  const C = G.world.camp; if (!C || !vis(C.x, C.y, 200)) return;
  if (V25.on && pl25Hook(pl25Camp, C)) return; // 2.5D (07p-camp25)
  const t = G.t, p = G.player;
  ctx.save();
  ctx.fillStyle = 'rgba(60,46,30,.32)'; ctx.beginPath(); ctx.arc(C.x, C.y, 140, 0, TAU); ctx.fill(); // trampled ground
  ctx.strokeStyle = C.st === 'on' ? 'rgba(255,90,70,' + (0.35 + 0.25 * Math.sin(t * 4)) + ')' : C.done ? 'rgba(125,255,138,.35)' : 'rgba(255,210,60,.5)';
  ctx.lineWidth = 3; ctx.setLineDash([14, 10]); ctx.lineDashOffset = -t * 10; ctx.beginPath(); ctx.arc(C.x, C.y, C.r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  // tent
  const ta = C.ang + Math.PI * 0.62, tx = C.x + Math.cos(ta) * 62, ty = C.y + Math.sin(ta) * 62;
  ctx.translate(tx, ty); ctx.rotate(ta);
  ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.fillRect(-15, -19, 34, 40);
  ctx.fillStyle = '#5d6a3e'; ctx.fillRect(-18, -20, 36, 40); ctx.fillStyle = '#4a5530'; ctx.fillRect(-18, -20, 18, 40);
  ctx.strokeStyle = '#2c321c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(0, 20); ctx.stroke();
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.restore(); ctx.save();
  // flag on a pole
  const fa = C.ang - Math.PI * 0.62, fx = C.x + Math.cos(fa) * 70, fy = C.y + Math.sin(fa) * 70;
  ctx.fillStyle = '#c8ccd2'; ctx.fillRect(fx - 1.5, fy - 40, 3, 40);
  ctx.fillStyle = '#ffd23c'; ctx.beginPath(); ctx.moveTo(fx + 1.5, fy - 40); ctx.lineTo(fx + 24 + Math.sin(t * 5) * 2, fy - 34); ctx.lineTo(fx + 1.5, fy - 28); ctx.fill();
  // crate
  const k = C.crate;
  if (k) {
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(k.x - 13, k.y - 9, 30, 22);
    ctx.fillStyle = C.crateT > 0 ? '#6a5a3a' : '#9a7a3a'; ctx.fillRect(k.x - 15, k.y - 12, 30, 22);
    ctx.fillStyle = '#e0c84a'; ctx.fillRect(k.x - 15, k.y - 3, 30, 4); ctx.strokeStyle = '#3a2a12'; ctx.lineWidth = 1.5; ctx.strokeRect(k.x - 15, k.y - 12, 30, 22);
    if (!p.dead && d2(p.x, p.y, k.x, k.y) < 160 * 160) { ctx.textAlign = 'center'; ctx.font = '700 12px "Barlow Condensed", sans-serif'; ctx.fillStyle = '#e0c84a'; ctx.fillText(C.crateT > 0 ? 'RESTOCKING ' + Math.ceil(C.crateT) + ' s' : d2(p.x, p.y, k.x, k.y) < 42 * 42 ? '[E] RESUPPLY' : 'CAMP CRATE', k.x, k.y - 18); }
  }
  if (C.st === 'idle' && !p.dead && d2(p.x, p.y, C.x, C.y) < 600 * 600) { ctx.textAlign = 'center'; ctx.font = '800 15px "Barlow Condensed", sans-serif'; ctx.fillStyle = '#ffd23c'; ctx.fillText('STEP IN TO START THE DEFENCE', C.x, C.y - C.r - 12); }
  ctx.restore();
}
function qmLights(L, E) {
  const C = G.world.camp; if (!C) return;
  L(C.x, C.y, 210, C.st === 'on' ? '255,150,110' : '255,220,170', 0.35);
  if (C.crate) E(C.crate.x, C.crate.y - 3, 8, C.crateT > 0 ? '160,140,90' : '255,220,90', 0.6);
}
/* screen-space kill bar under the compass while the camp is under attack (drawTelegraphs) */
function qmMarks() {
  const C = G.world && G.world.camp;
  if (!C || (C.st !== 'on' && !(C.done && C.st === 'done' && G.phase === 'exfil' && (G.clock || 0) - (C.doneAt || (C.doneAt = G.clock || 0)) < 4))) return;
  const W = Math.min(420, VW * 0.4), H = 14, x = (VW - W) / 2, y = 82, f = clamp(C.kills / C.need, 0, 1);
  ctx.save();
  ctx.fillStyle = 'rgba(8,10,14,.78)'; ctx.fillRect(x - 6, y - 20, W + 12, H + 28);
  ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(x, y, W, H);
  ctx.fillStyle = C.done ? '#7dff8a' : '#ff5a4a'; ctx.fillRect(x, y, W * f, H);
  ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1; for (let i = 1; i < 10; i++) { ctx.beginPath(); ctx.moveTo(x + W * i / 10, y); ctx.lineTo(x + W * i / 10, y + H); ctx.stroke(); }
  ctx.font = '800 14px "Barlow Condensed", sans-serif'; ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left'; ctx.fillStyle = '#ffd0c8'; ctx.fillText('ERADICATE · ' + C.kills + ' / ' + C.need, x, y - 5);
  ctx.textAlign = 'right'; ctx.fillStyle = C.t < 60 && !C.done ? '#ff6b5a' : '#e8edf2'; ctx.fillText(C.done ? 'CAMP HELD' : fmtTime(Math.max(0, Math.ceil(C.t))), x + W, y - 5);
  ctx.restore();
}

/* ---------- operations ---------- */
function opPool(level) {
  const f = factionFor(level);
  return MAINS.concat(QUICK).filter(m => !((m === 'alpha' || m === 'demo') && f !== 'bugs') && !(m === 'evac' && f === CODA_ID));
}
/* the operation a planet offers (seeded by the planet and the missions played in this sector, so it changes after each mission) */
function opOffer(level, salt) {
  const r = mulberry32((level * 92821) ^ (((salt | 0) + 1) * 7919) ^ 0x0be7a7), pool = opPool(level), n = r() < 0.6 ? 3 : 2, steps = [];
  while (steps.length < n) { const left = pool.filter(m => !steps.includes(m)); steps.push(left[(r() * left.length) | 0]); }
  if (!steps.some(s => QUICK.includes(s))) steps[(r() * n) | 0] = QUICK[(r() * 2) | 0]; // every operation has a quick mission
  const nm = r() < 0.5 ? 1 : 2, mp = OP_MODS.slice(), mods = [];
  while (mods.length < nm) mods.push(mp.splice((r() * mp.length) | 0, 1)[0]);
  return { lvl: level, name: OP_NAMES[(r() * OP_NAMES.length) | 0], steps, mods, i: 0, res: [] };
}
function opSalt() { return (SAVE.war && SAVE.war.n) | 0; }
function opModPay(op) { return op.mods.reduce((s, id) => s + (modById(id) ? modById(id).pay : 0), 0); }
function opGrade(w, n) { return w >= n ? 'Flawless' : w * 2 >= n && w > 0 ? 'Solid' : w > 0 ? 'Scraped by' : 'Failed'; }
/* the end-of-operation bonus from the results so far (pure: tested in logic.mjs) */
function opPay(op, di) {
  const n = op.steps.length, w = op.res.reduce((a, b) => a + (b ? 1 : 0), 0), m = 1 + opModPay(op);
  di = clamp(di | 0, 0, 3);
  return { wins: w, n, grade: opGrade(w, n), c: Math.round(4 * w * (1 + 0.3 * di) * m), r: w >= n ? 2 : w * 2 >= n && w > 0 ? 1 : 0, xp: Math.round(90 * w * (1 + 0.25 * di)), lib: 8 * w };
}
/* the main objective for this level when an operation runs there (genObjectives) */
function opMainFor(level) {
  const o = SAVE.op;
  if (!o || (typeof G !== 'undefined' && G.daily) || o.lvl !== level) return null;
  const m = o.steps[o.i];
  return opPool(level).includes(m) ? m : null;
}
const opLive = () => !!SAVE.op && !G.daily && SAVE.op.lvl === G.level && !G.tut;
/* operation-wide modifiers join the mission's own (startMission, after the briefing modifiers) */
function opApplyMods() {
  const o = SAVE.op; if (!o || G.daily || o.lvl !== G.level) return;
  for (const id of o.mods) { const m = modById(id); if (m && !G.mods.includes(id)) { G.mods.push(id); m.apply(G.diff); G.modPay += m.pay; } }
}
let OPS_ON = false; // tests switch it on for the operations block
/* can this planet offer an operation now? */
function opCanOffer(level) {
  if (!OPS_ON) return false; // a planet is liberated by one win now, so multi-mission operations are off
  if (G.daily || SAVE.op || (typeof isRookie === 'function' && isRookie()) || typeof warState !== 'function') return false;
  const w = warState(), P = warPlanets(w.s), k = warIndexOf(level);
  if (k < 0) return false;
  const st = warStateOf(w, P, k);
  return st === 'contested' || st === 'attack';
}
function opBegin(level) {
  if (SAVE.op || typeof warPick !== 'function') return false;
  if ((level !== SAVE.level || G.daily) && !warPick(level)) return false; // deploy there first (leaves a Daily Op)
  if (!opCanOffer(level)) return false;
  SAVE.op = opOffer(level, opSalt()); SAVE.op.di = clamp(SAVE.difficulty | 0, 0, 3); saveGame();
  return true;
}
/* endMission hook: record the result, move on, and pay out at the end. Sets G.opRes for the results screen. */
function opAfterMission(win) {
  G.opRes = null;
  const o = SAVE.op;
  if (!o || G.daily || G.level !== o.lvl || G.tut) return;
  o.res.push(win ? 1 : 0); o.i++;
  const gone = typeof warIndexOf === 'function' && warIndexOf(o.lvl) < 0; // the sector was freed: the operation ends here
  const res = { name: o.name, steps: o.steps.slice(), res: o.res.slice(), mods: o.mods.slice(), win, at: o.i, done: o.i >= o.steps.length || gone };
  if (!res.done) { SAVE.level = o.lvl; SAVE.best = Math.max(SAVE.best, o.lvl); G.opRes = res; return; }
  const pay = opPay(o, G.diffIdx);
  SAVE.samples.c += pay.c; SAVE.samples.r += pay.r;
  const r0 = vetRank(); SAVE.xp += pay.xp; G.xpGain = (G.xpGain || 0) + pay.xp; if (vetRank() > r0) G.rankUp = vetRank();
  pay.libGot = 0;
  if (!gone && pay.lib && typeof warState === 'function') { // the liberation bonus lands on the operation's planet (never frees the whole sector by itself)
    const w = warState(), k = warIndexOf(o.lvl);
    if (k >= 0 && w.p[k] < 100) {
      const others = w.p.every((v, j) => j === k || v >= 100), before = w.p[k], lib0 = SAVE.lib || 0;
      w.p[k] = Math.min(others ? 99 : 100, w.p[k] + pay.lib); pay.libGot = w.p[k] - before;
      SAVE.lib = Math.min(99, warLib(w)); G.libGain = (G.libGain || 0) + (SAVE.lib - lib0);
      if (G.warRes && G.warRes.i === k) { G.warRes.to = w.p[k]; G.warRes.gain = w.p[k] - G.warRes.from; }
      if (w.p[k] >= 100 && SAVE.level === o.lvl) SAVE.level = warSuggest(k);
    }
  }
  res.pay = pay; G.opRes = res; SAVE.op = null;
}
function opAgainText() { const r = G.opRes; return r && !r.done ? 'Operation mission ' + (r.at + 1) + ' of ' + r.steps.length : ''; }
function opPips(steps, res, cur) {
  return '<span class="op-steps">' + steps.map((s, i) => '<i class="' + (i < res.length ? (res[i] ? 'w' : 'l') : i === cur ? 'c' : '') + '" data-tip="' + OP_STEP_NAME[s] + '">' + (i < res.length ? (res[i] ? '✔' : '✖') : i + 1) + ' ' + OP_STEP_NAME[s] + '</i>').join('') + '</span>';
}
function opModsHtml(mods) { return mods.map(id => { const m = modById(id); return m ? '<span class="chip op-mod" data-tip="' + m.desc + '">' + m.name + '</span>' : ''; }).join(''); }
/* Mission tab card: an offer, the running operation, or a paused one on another planet */
function opBriefHtml() {
  if (G.daily || typeof warState !== 'function' || (typeof isRookie === 'function' && isRookie())) return '';
  qmIcons();
  const o = SAVE.op;
  if (o && o.lvl === SAVE.level) {
    return '<div class="op-card on"><div class="op-h"><i>' + objIcon('op') + '</i><b>OPERATION ' + o.name.toUpperCase() + '</b><em>Mission ' + (o.i + 1) + ' of ' + o.steps.length + '</em></div>' + opPips(o.steps, o.res, o.i) +
      '<div class="op-f">' + opModsHtml(o.mods) + '<small>A failed mission lowers the grade but the operation goes on.</small><button class="op-btn x" id="opQuit">Abandon</button></div></div>';
  }
  if (o) return '<div class="op-card"><div class="op-h"><i>' + objIcon('op') + '</i><b>OPERATION ' + o.name.toUpperCase() + '</b><em>' + warInfo(o.lvl).name + ' · mission ' + (o.i + 1) + ' of ' + o.steps.length + '</em></div><div class="op-f"><small>Paused while you fight elsewhere.</small><button class="op-btn" id="opResume">Resume</button><button class="op-btn x" id="opQuit">Abandon</button></div></div>';
  if (!opCanOffer(SAVE.level)) return '';
  const f = opOffer(SAVE.level, opSalt()), best = opPay(Object.assign({}, f, { res: f.steps.map(() => 1) }), SAVE.difficulty);
  return '<div class="op-card offer"><div class="op-h"><i>' + objIcon('op') + '</i><b>OPERATION ' + f.name.toUpperCase() + '</b><em>' + f.steps.length + ' missions here, in a row</em></div>' + opPips(f.steps, [], -1) +
    '<div class="op-f">' + opModsHtml(f.mods) + '<small>Bonus at the end: up to +' + best.c + ' samples, +' + best.r + ' rare, +' + best.xp + ' XP, +' + best.lib + '% liberation</small><button class="op-btn go" id="opStart">Start operation</button></div></div>';
}
function bindOp() {
  let armed = 0;
  const s = $('opStart'), r = $('opResume'), q = $('opQuit');
  if (s) s.onclick = () => { AU.init(); if (!opBegin(SAVE.level)) { AU.play('err'); return; } AU.play('done'); startMission(SAVE.level); showStart(); };
  if (r) r.onclick = () => { AU.init(); if (!SAVE.op || (typeof warPick === 'function' && !warPick(SAVE.op.lvl))) { AU.play('err'); return; } AU.play('beep', 1); startMission(SAVE.level); showStart(); };
  if (q) q.onclick = () => {
    AU.init();
    if (!armed) { armed = setTimeout(() => { armed = 0; q.textContent = 'Abandon'; }, 4000); q.textContent = 'Click again: no bonus'; AU.play('err'); return; }
    clearTimeout(armed); SAVE.op = null; saveGame(); AU.play('beep', 0); startMission(SAVE.level); showStart();
  };
}
/* War tab: one line on the planet card, and a tag over the planet with a running operation */
function opWarHtml(level) {
  const o = SAVE.op;
  if (o && o.lvl === level) return '<span class="wm-note op">Operation ' + o.name + ': mission ' + (o.i + 1) + ' of ' + o.steps.length + '</span>';
  if (!opCanOffer(level)) return '';
  const f = opOffer(level, opSalt());
  return '<span class="wm-note op">Operation on offer: ' + f.steps.map(s => OP_STEP_NAME[s]).join(' → ') + '</span><button class="wm-go wm-op" data-lvl="' + level + '">Start operation</button>';
}
function opWarMark(g, pl, x, y, R, fs) {
  const o = SAVE.op; if (!o || o.lvl !== pl.level) return;
  const txt = 'OP ' + (o.i + 1) + '/' + o.steps.length;
  g.font = '800 ' + (fs - 2) + 'px "Barlow Condensed", sans-serif'; g.textAlign = 'center';
  const tw = g.measureText(txt).width + 10;
  g.fillStyle = 'rgba(20,16,4,.85)'; g.fillRect(x - tw / 2, y - R - 30 - fs, tw, fs + 4);
  g.strokeStyle = '#ffd23c'; g.lineWidth = 1; g.strokeRect(x - tw / 2, y - R - 30 - fs, tw, fs + 4);
  g.fillStyle = '#ffd23c'; g.fillText(txt, x, y - R - 30);
}
/* HUD card at the top of the objectives while an operation mission runs */
function opCard(card) {
  if (!opLive()) return '';
  const o = SAVE.op, w = o.res.filter(Boolean).length;
  let pips = '<span class="opips">'; for (let i = 0; i < o.steps.length; i++) pips += '<i class="' + (i < o.res.length ? (o.res[i] ? 'on' : 'off') : i === o.i ? 'cur' : '') + '"></i>'; pips += '</span>';
  return card('op', 'OPERATION ' + (o.i + 1) + '/' + o.steps.length, '', o.name.toUpperCase() + ' · ' + w + ' won · ' + o.mods.map(id => modById(id) ? modById(id).name : '').join(', ') + pips);
}
/* results: the operation's progress, or its summary when it ends (a terminal card; the class keeps "op-res end" for tests) */
function opResHtml() {
  const r = G.opRes; if (!r) return '';
  const pips = opPips(r.steps, r.res, r.done ? -1 : r.at);
  if (!r.done) return '<div class="t-panel rs-card op-res"><div class="rs-card-h"><span>Operation ' + r.name + '</span><b class="' + (r.win ? 'up' : 'down') + '">' + r.at + ' / ' + r.steps.length + '</b></div>' + pips + '<p>' + (r.win ? 'Mission won.' : 'Mission lost: the grade drops, the operation goes on.') + ' Next: ' + OP_STEP_NAME[r.steps[r.at]] + '</p></div>';
  const p = r.pay;
  return '<div class="t-panel rs-card op-res end"><div class="rs-card-h"><span>Operation ' + r.name + ' complete</span><b class="' + (p.wins ? 'up' : 'down') + '">Grade ' + p.grade.toUpperCase() + '</b></div>' + pips +
    '<p class="' + (p.wins ? 'up' : 'down') + '">' + p.wins + ' of ' + p.n + ' won' + (p.wins ? ' · +' + p.c + ' samples' + (p.r ? ', +' + p.r + ' rare' : '') + ', +' + p.xp + ' XP' + (p.libGot ? ', +' + p.libGot + '% liberation' : '') : ' · no bonus') + '</p></div>';
}
