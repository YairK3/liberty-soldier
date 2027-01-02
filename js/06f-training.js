/* ---------- training ----------
   Runs at the start of a mission (first play, or when ticked in Systems). While it runs no waves come, nests don't
   spawn and nothing notices you; the targets are frozen aliens (flag `tut`). It is the only teaching in the game: one line at the
   top, key caps and two to four words, for the one thing to do now. Steps move on by themselves and nothing can block them:
   targets that are lost come back, ammo and grenades refill, Enter skips a step.
   A step: { id, start(t), tick(t, dt), settle(t), parts: [{ text(t), done(t) }], live }
     live  parts are read afresh every tick instead of latching (a code you cancel has to be typed again)
   G.tut: { i, got: [] part flags, okT = pause after the last part, stepT = time on this step, targets, ... }.
   HUD: updateHUD draws tutHtml() into #tut; trainHud() sets #hud[data-tut] so hints.css can hide the panels a step
   doesn't need. trainMarks() (09-render overlay) points at the one thing to do. */
const TUT_UP = -Math.PI / 2; // targets stand up-screen
/* a free spot about `dist` from the soldier in direction `ang`, in sight if there is one */
function tutSpot(dist, ang, r) {
  const p = G.player; let spare = null;
  for (let k = 0; k < 48; k++) {
    const a = ang + (k ? (k & 1 ? 1 : -1) * Math.ceil(k / 2) * 0.13 : 0), d = dist * (1 - (k % 5) * 0.07);
    const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
    if (!freeSpot(x, y, r)) continue;
    if (lineOfSight(p.x, p.y, x, y)) return { x, y, a };
    spare = spare || { x, y, a };
  }
  return spare;
}
function tutBug(type, x, y, ang) {
  const a = spawnAlien(type, x, y, false, true);
  if (a) { a.emerge = 0; a.stun = 1e9; a.tut = true; a.ang = ang; }
  return a;
}
function tutClear(t) { for (const a of t.targets || []) if (a.hp > 0) a.hp = 0; t.targets = []; } // gone without a corpse or a kill
/* a tight group round a point `dist` away; the first may be a bigger bug */
function tutGroup(t, dist, n, lead) {
  tutClear(t);
  const c = tutSpot(dist, TUT_UP, 30) || { x: G.player.x, y: G.player.y - dist }, face = Math.atan2(G.player.y - c.y, G.player.x - c.x);
  t.mark = c;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, r = i ? (lead ? 46 : 27) : 0, x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r;
    if (!i || freeSpot(x, y, 12)) t.targets.push(tutBug(!i && lead || 'skitter', x, y, face + (i % 3 - 1) * 0.5));
  }
  t.targets = t.targets.filter(Boolean); t.n = t.targets.length;
}
const tutLeft = t => (t.targets || []).filter(a => a.hp > 0).length;
const tutClick = () => (BIND.pad || controlLabel('Mouse0') !== 'LMB' ? '<kbd>LMB</kbd>' : '<kbd class="ms"><svg viewBox="0 0 16 22"><path class="b" d="M8 1a7 7 0 0 1 7 7v6A7 7 0 0 1 1 14V8a7 7 0 0 1 7-7z"/><path d="M7.5 1A7 7 0 0 0 1 8v1.5h6.5z"/></svg></kbd>'); // a mouse, unless it's bound to something else
/* a practice nest with one hole: a copy of one of the planet's own, set down `dist` away */
function tutNest(t, dist) {
  const w = G.world, m = w.nests.find(n => !n.tut && !n.dead), c = tutSpot(dist, TUT_UP, 44); tutNestOff();
  if (!m || !c) { tutGroup(t, dist, 5); return; } // a planet without nests: a group of bugs instead
  const h = { ...m.holes[0], x: c.x, y: c.y }, n = { ...m, x: c.x, y: c.y, holes: [h], stalks: [], sacs: [], eggs: [], spores: [], t25p: null, t25dead: undefined, tut: true };
  if (!n.fab && !n.spire) { n.creepCv = document.createElement('canvas'); n.creepCv.width = n.creepCv.height = 1; } // a bare hole
  w.nests.push(n); t.hole = h; t.mark = c;
}
function tutNestOff() { const N = G.world.nests, i = N.findIndex(n => n.tut); if (i >= 0) N.splice(i, 1); }
const TUT_STEPS = [
  { id: 'move', parts: [
    { text: () => (BIND.pad ? '<kbd>WASD</kbd>' : '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>') + ' Move', done: t => t.moved > 110 },
    { text: () => '<kbd>Shift</kbd> Sprint', done: t => t.sprint > 0.4 },
    { text: () => '<kbd>C</kbd> Dive', done: () => G.player.diveT > 0 },
  ] },
  { id: 'shoot',
    start(t) {
      tutClear(t); t.reloaded = false;
      for (const s of [-0.42, 0, 0.42]) { const c = tutSpot(s ? 190 : 215, TUT_UP + s, 16); if (c) t.targets.push(tutBug('skitter', c.x, c.y, c.a + Math.PI)); }
      t.targets = t.targets.filter(Boolean); t.n = t.targets.length;
    },
    tick(t, dt) {
      const p = G.player, w = p.weapons[0], left = t.targets.filter(a => a.hp > 0); if (w && w.mags < 2) w.mags = 2;
      t.blind = left.length && !left.some(a => lineOfSight(p.x, p.y, a.x, a.y)) ? (t.blind || 0) + dt : 0;
      if (t.blind > 1.5) { t.blind = 0; for (const [i, a] of left.entries()) { const c = tutSpot(190, TUT_UP + i * 0.35, 16); if (c) { a.x = c.x; a.y = c.y; a.ang = c.a + Math.PI; } } } // a rock in between: into the open
    },
    parts: [
      { text: () => tutClick() + ' Shoot', done: t => !!t.n && !tutLeft(t) },
      { text: () => '<kbd>R</kbd> Reload', done: t => t.got[0] && (t.reloaded || curWeapon().ammo === curWeapon().def.mag) },
    ] },
  { id: 'nade',
    start(t) { tutNest(t, 190); },
    tick(t) { // wandered off: a new one by you
      const p = G.player; if (p.nades < 1 && !G.nades.length) p.nades = 2;
      if (t.hole && !t.hole.dead && d2(t.hole.x, t.hole.y, p.x, p.y) > 620 * 620) tutNest(t, 190);
    },
    parts: [{ text: t => '<kbd>G</kbd> ' + (t.hole ? 'Blow up the hole' : 'Grenade'), done: t => t.hole ? t.hole.dead : !!t.n && !tutLeft(t) }] },
  { id: 'strat', live: true,
    start(t) { // on loan, whatever the loadout: fresh, and safe to throw again if it was cancelled
      G.active = [CALLIN_BY_ID.precision, ...G.active.filter(c => c.id !== 'precision')];
      tutGroup(t, 250, 5, 'brute'); t.sent = false;
    },
    tick(t) {
      if (G.beacons.length) t.sent = true;
      if (!t.sent) G.cd.precision = 0;
    },
    settle: () => !G.beacons.length && !G.strikes.length,
    parts: [
      { text: () => '<kbd>Space</kbd>' + (SAVE.acc.sticky ? '' : ' +') + ' <span class="code">' + arrowsHtml(CALLIN_BY_ID.precision.code, CM.open ? CM.input : '') + '</span> Airstrike', done: t => t.sent || !!CM.ready },
      { text: () => tutClick() + ' Throw', done: t => t.sent },
    ] },
  { id: 'patch',
    start(t) {
      const p = G.player; p.hp = Math.min(p.hp, 40); p.hurtT = 0.5; p.stims = Math.max(1, p.stims); HUD.trail = 100;
      AU.play('hurt'); t.stims = p.stims; tutCrate(t);
    },
    tick(t) { if (G.player.hp < 60 && G.player.stims < 1 && !t.got[0]) G.player.stims = t.stims = 1; if (t.crate && !t.crate.open && tutDist(t.crate) > 600) tutCrate(t); },
    parts: [
      { text: () => '<kbd>F</kbd> Heal', done: t => G.player.healT > 0 || G.player.stims < t.stims },
      { text: () => 'Follow the marker', done: t => !t.crate || t.crate.open || t.got[0] && tutDist(t.crate) < 55 },
      { text: () => '<kbd>E</kbd> Use', done: t => !t.crate || t.crate.open },
    ] },
  { id: 'melee',
    start(t) { tutClear(t); t.melee = 0; const c = tutSpot(110, TUT_UP, 16); if (c) t.targets = [tutBug('skitter', c.x, c.y, c.a)].filter(Boolean); t.n = 0; },
    tick(t) { const a = t.targets[0]; if (a && a.hp <= 0 && !t.melee) this.start(t); }, // shot instead
    parts: [{ text: () => '<kbd>V</kbd> Melee', done: t => t.melee > 0 && !tutLeft(t) }] },
  { id: 'map',
    start(t) { t.mapT = 0; },
    tick(t, dt) { if (keys.Tab) t.mapT += dt; },
    parts: [{ text: () => '<kbd>Tab</kbd> Hold for map', done: t => t.mapT > 0.3 && !keys.Tab }] },
];
const tutDist = q => Math.hypot(q.x - G.player.x, q.y - G.player.y);
function tutCrate(t) {
  if (t.crate) { const i = G.world.caches.indexOf(t.crate); if (i >= 0 && !t.crate.open) G.world.caches.splice(i, 1); }
  const c = tutSpot(330, TUT_UP + 1.1, 24); t.crate = c ? { x: c.x, y: c.y, open: false, rot: 0.2 } : null;
  if (t.crate) G.world.caches.push(t.crate);
}
/* a step that has taken so long that a pad's A may skip it too (12-controls); not where A is needed for E */
function tutEnter() { const t = G.tut; return !!t && t.stepT > 30 && TUT_STEPS[t.i].id !== 'patch'; }
function tutGo(i) {
  const t = G.tut, s = TUT_STEPS[i];
  t.i = i; t.got = s.parts.map(() => false); t.okT = t.stepT = 0; t.next = false; t.mark = t.hole = null; t.n = 0;
  if (s.id !== 'patch') t.crate = null;
  if (s.start) s.start(t);
}
function startTutorial() {
  const p = G.player;
  G.tut = { i: 0, moved: 0, lx: p.x, ly: p.y, sprint: 0, targets: [], got: [], next: false };
  tutGo(0);
}
function endTutorial(skipped) {
  const t = G.tut; if (!t) return;
  // Neither practice kills nor a late airstrike can spill into the live drop.
  clearKeys();
  startMission(G.level); HUD.reset(); trainHud();
  G.intro = null; G.player.dropT = 0.65; G.player.inv = 2;
  SAVE.tutDone = true; saveGame();
  if (!skipped) AU.play('done');
}
function updateTutorial(dt) {
  const t = G.tut, p = G.player;
  if (!t || p.dropT > 0) { if (t) { t.next = false; t.lx = p.x; t.ly = p.y; } return; }
  t.moved += Math.hypot(p.x - t.lx, p.y - t.ly); t.lx = p.x; t.ly = p.y;
  if (p.sprint) t.sprint += dt;
  const step = TUT_STEPS[t.i];
  t.stepT = (t.stepT || 0) + dt;
  let all = true;
  if (t.next) { t.next = false; t.okT = 9; }
  else {
    if (step.tick) step.tick(t, dt);
    step.parts.forEach((q, j) => {
      const was = t.got[j], now = q.done(t);
      t.got[j] = step.live ? now : was || now;
      if (t.got[j] && !was && !(step.live && t.sent && j < 1)) AU.play('beep', 2);
      if (!t.got[j]) all = false;
    });
    if (all && step.settle && !step.settle(t) && t.okT < 0.1) { t.wait = (t.wait || 0) + dt; if (t.wait < 6) return; } // watch it land first
    if (all) t.okT += dt;
    else if (step.start && step.id !== 'patch' && step.id !== 'map' && !t.hole && !t.got[0] && !t.sent && tutLost(t)) step.start(t);
  }
  if (t.okT > 0.5) {
    t.wait = 0; AU.play('ready');
    if (step.id === 'strat' || t.okT > 8) { CM.open = false; CM.ready = null; }
    if (t.i + 1 >= TUT_STEPS.length) { endTutorial(false); return; }
    tutClear(t); tutGo(t.i + 1);
  }
}
/* the targets are out of reach (you wandered off) or could not be placed: set them up again round you */
function tutLost(t) {
  const a = (t.targets || []).find(q => q.hp > 0);
  return a ? d2(a.x, a.y, G.player.x, G.player.y) > 620 * 620 : !t.n && t.stepT % 2 < 0.02;
}
/* #tut: the thing to do now, a dot per step, the key that skips it */
function tutHtml() {
  const t = G.tut, s = TUT_STEPS[t.i], got = t.got || [], cur = s.parts.findIndex((q, j) => !got[j]), ok = cur < 0;
  return '<div class="tut-l' + (ok ? ' ok' : '') + '">' + s.parts[ok ? s.parts.length - 1 : cur].text(t) + '</div>' +
    '<div class="tut-f"><i>' + TUT_STEPS.map((q, j) => '<u class="' + (j < t.i || j === t.i && ok ? 'on' : j === t.i ? 'cur' : '') + '"></u>').join('') + '</i>' +
    (BIND.pad && !tutEnter() ? '' : '<span><kbd>Enter</kbd> Skip</span>') + '</div>';
}
let trainShown = '';
function trainHud() {
  const s = G.tut ? TUT_STEPS[G.tut.i].id : ''; if (s === trainShown) return;
  trainShown = s; const h = $('hud'); if (s) h.dataset.tut = s; else delete h.dataset.tut;
}
/* one screen-space pointer at the thing to do; true while the mission's own markers should stay hidden */
function trainMarks() {
  const t = G.tut; if (!t || G.player.dropT > 0) return !!t;
  const s = TUT_STEPS[t.i]; if (s.id === 'map') return false;
  const at = (q, up) => tutArrow(w2sx(q.x), w2sy(q.y, groundZ(q.x, q.y)) - up * SCALE + (SAVE.acc.shake < 1 ? 0 : Math.sin(G.t * 5) * 3), q === t.crate && tutDist(q) > 70 ? navDist(tutDist(q)) : '');
  if (s.id === 'patch') { if (t.crate && !t.crate.open && t.got[0]) at(t.crate, 60); return true; }
  if (t.mark) { if (t.hole ? !t.hole.dead : tutLeft(t) && !t.sent) at(t.mark, t.hole ? 50 : 84); return true; }
  let a = null; for (const q of t.targets || []) if (q.hp > 0 && (!a || tutDist(q) < tutDist(a))) a = q;
  if (a) at(a, (a.r + 14) * (V25.on ? 1.35 : 1) + 8);
  return true;
}
function tutArrow(x, y, txt) { // a chevron over the target, or at the edge of the view pointing toward it
  const L = 60, T = 150, B = VH - 170; let a = Math.PI / 2, edge = false;
  if (x < L || x > VW - L || y < T || y > B) { const cx = clamp(x, L, VW - L), cy = clamp(y, T, B); a = Math.atan2(y - cy, x - cx); x = cx; y = cy; edge = true; }
  ctx.save(); ctx.translate(x, y); ctx.lineJoin = 'round';
  if (txt) { ctx.font = '700 15px "Barlow Condensed",sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(8,10,14,.85)'; ctx.fillStyle = '#fff'; const ty = edge ? 30 : -14; ctx.strokeText(txt, 0, ty); ctx.fillText(txt, 0, ty); }
  ctx.rotate(a);
  ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-8, -12); ctx.lineTo(-3, 0); ctx.lineTo(-8, 12); ctx.closePath();
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(8,10,14,.85)'; ctx.stroke(); ctx.fillStyle = '#ffd23c'; ctx.fill();
  ctx.restore();
}
