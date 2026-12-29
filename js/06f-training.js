/* ---------- tutorial ----------
   Runs at the start of a mission (first play, or when ticked in Systems). While it runs no waves come, nests don't
   spawn and nothing notices you; the targets are frozen aliens (flag `tut`). Every step is something you do: its
   `parts` tick off the moment you do them, and the step moves on by itself. Nothing can block it: targets that are
   lost come back, ammo and grenades refill, Enter skips one step and the Skip button all of them.
   A step: { id, title, note, start(t), tick(t, dt), parts: [{ text(t), done(t) }], live, info }
     live  parts are read afresh every tick instead of latching (a code you cancel has to be typed again)
     info  a page to read: Enter moves on
   G.tut: { i, got: [] part flags, okT = pause after the last part, stepT = time on this step, targets, ... }.
   HUD: updateHUD draws tutHtml() into #tut; trainHud() sets #hud[data-tut] so hints.css can hide the panels a step
   doesn't need. trainMarks() (09-render overlay) points at the targets. */
const TUT_UP = -Math.PI / 2; // targets stand up-screen, clear of the tutorial box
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
const tutCount = t => (t.n ? '<em>' + (t.n - tutLeft(t)) + '/' + t.n + '</em>' : '');
const tutClick = () => (BIND.pad || controlLabel('Mouse0') !== 'LMB' ? '<b>LMB</b>' : '<b>left-click</b>'); // plain words unless it's bound to something else
const tutHold = (on, key) => (on ? 'Tap' : 'Hold') + ' <kbd>' + key + '</kbd>';
const TUT_STEPS = [
  { id: 'move', title: 'Get moving', note: 'A dive slips under bites and blasts.',
    parts: [
      { text: () => '<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> to move', done: t => t.moved > 150 },
      { text: () => tutHold(SAVE.controls.sprint, 'Shift') + ' to sprint', done: t => t.sprint > 0.6 },
      { text: () => '<kbd>C</kbd> to dive', done: () => G.player.diveT > 0 },
    ] },
  { id: 'shoot', title: 'Shoot', note: 'These three are frozen. The next ones won’t be.',
    start(t) {
      tutClear(t); t.reloaded = false;
      for (const s of [-0.42, 0, 0.42]) { const c = tutSpot(s ? 190 : 215, TUT_UP + s, 16); if (c) t.targets.push(tutBug('skitter', c.x, c.y, c.a + Math.PI)); }
      t.targets = t.targets.filter(Boolean); t.n = t.targets.length;
    },
    tick() { const w = G.player.weapons[0]; if (w && w.mags < 2) w.mags = 2; },
    parts: [
      { text: t => 'Aim' + (BIND.pad ? '' : ' with the mouse') + ', ' + tutClick() + ' to fire ' + tutCount(t), done: t => !!t.n && !tutLeft(t) },
      { text: () => '<kbd>R</kbd> to reload', done: t => t.got[0] && (t.reloaded || curWeapon().ammo === curWeapon().def.mag) },
    ] },
  { id: 'nade', title: 'Blow them up', note: 'Bug holes only close to explosives. Bullets do nothing.',
    start(t) { tutGroup(t, 190, 5); },
    tick() { const p = G.player; if (p.nades < 1 && !G.nades.length) p.nades = 2; },
    parts: [{ text: t => 'Aim at the group, <kbd>G</kbd> to throw' + (BIND.pad ? ' ' : ', or hold it to see the arc ') + tutCount(t), done: t => !!t.n && !tutLeft(t) }] },
  { id: 'strat', title: 'Call in a strike', note: 'Stay out of the red circle. Your own strikes hurt you too.', live: true,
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
      { text: () => tutHold(SAVE.acc.sticky, 'Space'), done: t => t.sent || CM.open || !!CM.ready },
      { text: t => (BIND.pad ? 'D-pad' : 'Type') + ' <span class="code">' + arrowsHtml(CALLIN_BY_ID.precision.code, t.sent || CM.ready ? CALLIN_BY_ID.precision.code : CM.open ? CM.input : '') + '</span>', done: t => t.sent || !!CM.ready },
      { text: () => 'Aim, ' + tutClick() + ' to throw', done: t => t.sent },
    ] },
  { id: 'patch', title: 'Patch up', note: 'Crates refill ammo, grenades and stims.',
    start(t) {
      const p = G.player; p.hp = Math.min(p.hp, 40); p.hurtT = 0.5; p.stims = Math.max(1, p.stims); HUD.trail = 100;
      AU.play('hurt'); t.stims = p.stims; tutCrate(t);
    },
    tick(t) { if (G.player.hp < 60 && G.player.stims < 1 && !t.got[0]) G.player.stims = t.stims = 1; if (t.crate && !t.crate.open && d2(t.crate.x, t.crate.y, G.player.x, G.player.y) > 600 * 600) tutCrate(t); },
    parts: [
      { text: () => '<kbd>F</kbd> to use a stim', done: t => G.player.healT > 0 || G.player.stims < t.stims },
      { text: () => 'Walk to the crate, <kbd>E</kbd> to open it', done: t => !t.crate || t.crate.open },
    ] },
  { id: 'sneak', title: 'Stay quiet', note: 'Bugs see far ahead and hardly at all behind them.',
    start(t) { tutClear(t); t.near = false; t.melee = 0; const c = tutSpot(220, TUT_UP, 16); if (c) { t.targets = [tutBug('skitter', c.x, c.y, c.a)].filter(Boolean); } t.n = 0; },
    tick(t) {
      const a = t.targets[0], p = G.player; if (!a) return;
      if (sneakOn(p) && d2(a.x, a.y, p.x, p.y) < 150 * 150) t.near = true;
      if (a.hp <= 0 && !t.melee) { this.start(t); msg('Too loud. Use the blade: <kbd>V</kbd>', '#ffd23c'); }
    },
    parts: [
      { text: () => tutHold(SAVE.controls.sneak, 'Alt') + ' and creep up behind it', done: t => t.near || t.melee > 0 },
      { text: () => '<kbd>V</kbd> for a silent kill', done: t => t.melee > 0 && !tutLeft(t) },
    ] },
  { id: 'brief', title: 'Your mission', big: true, info: true, go: 'Start the mission', parts: [],
    text: () => '<div class="tut-obj">' + tutorialObjectives(G.world) +
      '<div class="o y"><i>3</i><b>EXTRACT</b><span>Call the Heron at the landing pad, hold out for a minute, board.</span></div></div>' },
];
function tutCrate(t) {
  if (t.crate) { const i = G.world.caches.indexOf(t.crate); if (i >= 0 && !t.crate.open) G.world.caches.splice(i, 1); }
  const c = tutSpot(125, TUT_UP + 0.9, 24); t.crate = c ? { x: c.x, y: c.y, open: false, rot: 0.2 } : null;
  if (t.crate) G.world.caches.push(t.crate);
}
/* a page (Enter), or a step that has taken so long that a pad's A may skip it too (12-controls) */
function tutEnter() { const t = G.tut; return !!t && (!!TUT_STEPS[t.i]?.info || t.stepT > 30 && TUT_STEPS[t.i].id !== 'patch'); }
function tutGo(i) {
  const t = G.tut, s = TUT_STEPS[i];
  t.i = i; t.got = s.parts.map(() => false); t.okT = t.stepT = 0; t.next = false; t.mark = null; t.n = 0;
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
  if (!skipped) msg('Training complete. Good hunting', '#7dff8a');
  if (!skipped) AU.play('done');
}
function updateTutorial(dt) {
  const t = G.tut, p = G.player;
  if (!t || p.dropT > 0) { if (t) { t.next = false; t.lx = p.x; t.ly = p.y; } return; }
  t.moved += Math.hypot(p.x - t.lx, p.y - t.ly); t.lx = p.x; t.ly = p.y;
  if (p.sprint) t.sprint += dt;
  const step = TUT_STEPS[t.i];
  t.stepT = (t.stepT || 0) + dt;
  let all = !step.info;
  if (t.next) { t.next = false; t.okT = 9; }
  else if (!step.info) {
    if (step.tick) step.tick(t, dt);
    step.parts.forEach((q, j) => {
      const was = t.got[j], now = q.done(t);
      t.got[j] = step.live ? now : was || now;
      if (t.got[j] && !was && !(step.live && t.sent && j < 2)) AU.play('beep', 2);
      if (!t.got[j]) all = false;
    });
    if (all && step.settle && !step.settle(t) && t.okT < 0.1) { t.wait = (t.wait || 0) + dt; if (t.wait < 6) return; } // watch it land first
    if (all) { if (!t.okT) hintTaught(step.id); t.okT += dt; }
    else if (step.start && step.id !== 'patch' && !t.got[0] && !t.sent && tutLost(t)) step.start(t);
  }
  if (t.okT > 0.75) {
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
/* #tut: progress, title, the things to do (the next one lit, done ones ticked), one line on why */
function tutHtml() {
  const t = G.tut, s = TUT_STEPS[t.i], got = t.got || [], cur = s.parts.findIndex((q, j) => !got[j]), ok = s.parts.length && cur < 0;
  return '<div class="tut-h"><span>TRAINING</span><i class="tut-pips">' + TUT_STEPS.map((q, j) => '<u class="' + (j < t.i || j === t.i && ok ? 'on' : j === t.i ? 'cur' : '') + '"></u>').join('') + '</i><button id="tutSkip">Skip training</button></div>' +
    '<div class="tut-n' + (ok ? ' ok' : '') + '">' + s.title + '</div>' +
    (s.text ? s.text() : '<div class="tut-p">' + s.parts.map((q, j) => '<span class="' + (got[j] ? 'got' : j === cur ? 'cur' : '') + '">' + (got[j] ? '<b class="tk">✔</b>' : '') + q.text(t) + '</span>').join('') + '</div>') +
    '<div class="tut-f">' + (s.note ? '<span>' + s.note + '</span>' : '<span></span>') +
      (s.info ? '<span class="go"><kbd>Enter</kbd> ' + s.go + '</span>' : BIND.pad && !tutEnter() ? '' : '<span class="nxt"><kbd>Enter</kbd> next</span>') + '</div>';
}
let trainShown = '';
function trainHud() {
  const s = G.tut ? TUT_STEPS[G.tut.i].id : ''; if (s === trainShown) return;
  trainShown = s; const h = $('hud'); if (s) h.dataset.tut = s; else delete h.dataset.tut;
}
/* screen-space pointers at what the step is about; true while the mission's own markers should stay hidden */
function trainMarks() {
  const t = G.tut; if (!t || G.player.dropT > 0) return !!t;
  const s = TUT_STEPS[t.i]; if (s.info) return false;
  const bob = SAVE.acc.shake < 1 ? 0 : Math.sin(G.t * 5) * 3;
  ctx.save(); ctx.lineJoin = 'round';
  if (s.id === 'sneak' && t.targets[0] && t.targets[0].hp > 0) { // what it can see
    const a = t.targets[0], R = 170 * SCALE;
    ctx.save(); ctx.translate(w2sx(a.x), w2sy(a.y, groundZ(a.x, a.y))); ctx.scale(1, V25.KY); ctx.rotate(a.ang);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, -0.85, 0.85); ctx.closePath();
    ctx.fillStyle = 'rgba(255,200,60,.16)'; ctx.fill(); ctx.strokeStyle = 'rgba(255,210,60,.6)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore();
  }
  if (t.mark && tutLeft(t)) { // one mark for a group
    const x = w2sx(t.mark.x), y = w2sy(t.mark.y, groundZ(t.mark.x, t.mark.y)), r = (s.id === 'strat' ? 72 : 46) * SCALE;
    ctx.setLineDash([9, 7]); ctx.lineDashOffset = -G.t * 14; ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,210,60,.85)';
    ctx.beginPath(); groundArc(ctx, x, y, r, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    tutArrow(x, y - r * V25.KY - 14 + bob);
  } else for (const a of t.targets || []) if (a.hp > 0) tutArrow(w2sx(a.x), w2sy(a.y, groundZ(a.x, a.y)) - (a.r + 14) * SCALE * (V25.on ? 1.35 : 1) - 8 + bob);
  if (s.id === 'patch' && t.crate && !t.crate.open && t.got[0]) tutArrow(w2sx(t.crate.x), w2sy(t.crate.y, groundZ(t.crate.x, t.crate.y)) - 60 * SCALE + bob);
  ctx.restore();
  return true;
}
function tutArrow(x, y) { // a chevron over the target, or at the edge of the view pointing toward it
  const L = 60, B = VH - 270; let a = Math.PI / 2;
  if (x < L || x > VW - L || y < 70 || y > B) { const cx = clamp(x, L, VW - L), cy = clamp(y, 70, B); a = Math.atan2(y - cy, x - cx); x = cx; y = cy; }
  ctx.save(); ctx.translate(x, y); ctx.rotate(a);
  ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-7, -10); ctx.lineTo(-3, 0); ctx.lineTo(-7, 10); ctx.closePath();
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(8,10,14,.85)'; ctx.stroke(); ctx.fillStyle = '#ffd23c'; ctx.fill();
  ctx.restore();
}
