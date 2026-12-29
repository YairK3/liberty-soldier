/* ---------- field tips and first-visit pointers ----------
   Field tips: one short line at the foot of #soldierLane, above the stealth meter, the first time something happens in a mission (#hint, hints.css).
   One at a time, each once per save (SAVE.hints.seen), gone the moment you do the thing. In a heavy fight only tips
   with `save` (they get you out of trouble) may show, and one of those may push a calm tip aside; that one comes back
   later unless it was up long enough to read. A new tip needs an entry in HINTS and nothing else.
     { id, min, when(p, w) -> a truthy value x (what it is about), text(x, p, w), done(x, p, w, v), snap(p) -> v }
     min   first mission where it can matter: saves from before the tips know everything up to SAVE.hints.vet
     save  may show in a heavy fight · pr  higher goes first · life  seconds on screen (9) · tag  small label
   when() runs four times a second, only for tips not shown yet. Text goes through promptText, so <kbd> shows the
   player's own keys or pad buttons. Switch and reset: Systems · Settings · Training (hintRowsHtml, hintBind).
   Pointers: a small card beside a menu item on the first visit (COACH below), only for new players. */
const HT = { w: null, list: null, cur: null, x: null, v: null, t: 0, ok: 0, gap: 0, tick: 0, bounce: 0, hm: 0, seen: null, pad: false, met: {} };
const hB = s => '<b class="hy">' + s + '</b>';
const hAny = (list, f) => { for (const q of list || []) if (f(q)) return q; return null; };
const hNear = (p, q, r) => d2(p.x, p.y, q.x, q.y) < r * r;
/* one line per enemy: what it does and where to hit it. [first mission, line, may show in a heavy fight] */
const HINT_FOES = {
  hunter: [1, 'It crouches, then leaps. Dive sideways: <kbd>C</kbd>.'],
  spitter: [1, 'Spits acid from range. Keep moving, or put a rock between you.'],
  brute: [1, 'Thick plate in front. Circle to the glowing back.', 1],
  charger: [3, 'Step out of its lane, then shoot the glowing back while it’s dazed.', 1],
  spewer: [3, 'Its bile lands in the ring. Leave the ring, and hit it from behind.', 1],
  flyer: [3, 'It hovers, screeches, then dives. Shoot it while it hovers.'],
  burrower: [5, 'It tunnels to you. Leave the shaking ground and fire once it’s up.'],
  titan: [4, 'Rifles do nothing. Rockets and heavy strikes, or its open mouth while the beam charges.', 1],
  bailiff: [2, 'A rifleman. Fight from behind rocks.'],
  shear: [2, 'Blades, and fast. Shoot it before it reaches you.'],
  assessor: [2, 'Armoured in front. The red core on its back is soft.', 1],
  levy: [4, 'Its rockets land in the ring. Keep moving, and hit it from behind.', 1],
  lien: [4, 'A drone with thin skin. Shoot it down first.'],
  sforza: [3, 'It digs in, swells and bursts. Shoot it before it reaches you.', 1],
  refrain: [5, 'Its song heals the others. Kill it first.', 1],
  legato: [7, 'Its resin snares you. Dive to break free: <kbd>C</kbd>.', 1],
  surety: [4, 'Its shield stops bullets. Get round to its side or back.', 1],
  auditor: [6, 'A sniper. Break the red beam before it locks.', 1],
  notary: [8, 'It plants guns. Kill it and they shut down.'],
  writ: [5, 'A planted gun. Shoot it, or stay out of its red line.'],
};
const HINTS = [
  // trouble: these may show in a heavy fight
  { id: 'caller', min: 1, save: 1, pr: 9, tag: 'Danger', life: 7, when: p => { const a = G.calls && G.calls.caller; return a && a.hp > 0 && a.calling > 0 && hNear(p, a, 900) ? a : 0; },
    text: a => hB(a.d.name) + ' is calling for help. Kill it before the count ends.', done: a => a.hp <= 0 || !(a.calling > 0) },
  { id: 'stim', min: 1, save: 1, pr: 8, tag: 'Hurt', when: p => p.hp < 50 && p.stims > 0 && !p.mech && !p.car, text: () => '<kbd>F</kbd> uses a stim. It heals you and fixes hurt limbs.', snap: p => p.stims, ok: (p, v) => p.stims < v },
  { id: 'empty', min: 1, save: 1, pr: 7, tag: 'Out of ammo', when: p => { const w = p.weapons[p.cur]; return p.cur === 0 && w && w.ammo + w.mags === 0 && !p.mech && !p.car && !p.emp; },
    text: p => '<kbd>3</kbd> draws your sidearm. A supply crate or Resupply refills the rest.', ok: p => p.cur !== 0 || p.weapons[0].ammo + p.weapons[0].mags > 0 },
  { id: 'steer', min: 1, save: 1, pr: 8, tag: 'Reinforced', life: 3, drop: 1, when: p => G.deaths > 0 && p.dropT > 1, text: () => 'Steer the pod with <kbd>WASD</kbd>. It crushes whatever it lands on.', ok: p => p.dropT <= 0 },
  { id: 'strat', min: 1, save: 1, pr: 6, tag: 'Call it in', life: 14, menu: 1,
    when: p => (G.aggroN || 0) >= 3 && !G.stratUsed && !jammed() ? G.active.find(c => c.cat === 'strike' && callinReady(c)) || 0 : 0,
    text: c => (SAVE.acc.sticky ? 'Tap' : 'Hold') + ' <kbd>Space</kbd>, enter <span class="code">' + arrowsHtml(c.code) + '</span>, then throw: ' + hB(c.name) + '.', snap: () => G.stratUsed || 0, ok: (p, v) => (G.stratUsed || 0) > v || G.beacons.length > 0 },
  { id: 'jam', min: 2, save: 1, pr: 5, tag: 'Jammed', when: p => !G.departed && jammed() ? (G.hz && G.hz.on > 0 && G.hz.k === 'ion' ? 'ion' : mxAny('jam', G.world, p) ? 'mast' : 'tower') : 0,
    text: x => x === 'ion' ? 'The storm blocks your stratagems. Wait it out; it lasts 15 seconds.' : x === 'mast' ? 'A jammer blocks your stratagems. Shoot its mast down.' : 'A spore tower blocks your stratagems. Blow it up, or get 50 m away.', ok: () => !jammed() },
  { id: 'armour', min: 1, save: 1, pr: 5, tag: 'Bouncing off', when: () => HT.bounce >= 2, text: () => 'That plate is too thick. Go for the back, or use grenades and heavier guns.' },
  { id: 'board', min: 1, save: 1, pr: 7, tag: 'Go', life: 14, when: () => G.shuttle && G.shuttle.state === 'wait', text: () => 'Stand on the Heron’s ramp for a second to leave.', ok: () => G.result != null },
  { id: 'injury', min: 1, save: 1, pr: 4, tag: 'Injured', when: p => p.inj && p.stims > 0 && (p.inj.leg ? 'leg' : p.inj.arm ? 'arm' : 0), text: x => (x === 'leg' ? 'A hurt leg slows you down.' : 'A hurt arm spoils your aim.') + ' A stim fixes it: <kbd>F</kbd>', ok: p => !p.inj || !p.inj.leg && !p.inj.arm },
  // the mission
  { id: 'start', min: 1, pr: 3, tag: 'First stop', life: 12, when: (p, w) => w.main === 'uplink' && G.clock > 1.5 && !doneCount(), text: () => 'Follow a blue marker to an uplink. <kbd>Tab</kbd> shows the map.', ok: (p, v, w) => !!keys.Tab || w.terminals.some(t => t.inside) },
  { id: 'uplink', min: 1, pr: 6, tag: 'Uplink', life: 12, when: (p, w) => hAny(w.terminals, t => t.inside && !t.unlocked && !t.done), text: () => '<kbd>E</kbd> opens the console. Enter the arrows it shows.', done: t => t.unlocked || t.done || !!G.termPanel },
  { id: 'hold', min: 1, pr: 6, save: 1, tag: 'Hold here', when: (p, w) => hAny(w.terminals, t => t.unlocked && !t.done && t.inside), text: () => 'Stay in the circle until the upload ends. The noise draws them in.', done: t => t.done },
  { id: 'hole', min: 1, pr: 6, tag: 'Nest', life: 12, when: (p, w) => w.faction === 'bugs' && hAny(w.nests, n => !n.dead && hNear(p, n, 330)), text: () => 'Only explosives close bug holes. Drop one in each: <kbd>G</kbd>', done: n => n.dead || n.holes.some(h => h.dead) },
  { id: 'vent', min: 2, pr: 6, tag: 'Fabricator', life: 12, when: (p, w) => w.faction === MACH_ID && hAny(w.nests, n => !n.dead && hNear(p, n, 360)), text: () => 'It builds machines until every vent is blown. Grenades fit: <kbd>G</kbd>', done: n => n.dead || n.holes.some(h => h.dead) },
  { id: 'tithe', min: 2, pr: 5, tag: 'The Tithe', life: 10, when: () => G.faction === MACH_ID && G.clock > 2, text: () => 'Machines. They shoot back, so fight from cover and flank the armoured ones.' },
  { id: 'hazard', min: 2, pr: 4, tag: 'Hazard', life: 10, when: () => (G.hz && G.clock > 14 ? HAZARDS[G.hz.k] : 0), text: h => hB(h.name) + '. ' + h.desc },
  { id: 'done', min: 1, pr: 7, tag: 'All done', life: 14, when: () => G.phase === 'exfil' && G.extractT < 0 && !G.shuttle, text: () => 'Go to the yellow marker. At the pad, call the Heron with the code on the card.', ok: () => G.extractT >= 0 || !!G.shuttle },
  { id: 'pad', min: 1, pr: 5, save: 1, tag: 'One minute', when: () => G.extractT > 0 && G.extractT < (G.extractMax || 60) - 2, text: () => 'Hold the pad. This is the time to throw everything you have left.' },
  { id: 'radar', min: 1, pr: 4, tag: 'Radar tower', when: (p, w) => hAny(w.pois, q => q.k === 'mast' && !q.on && !q.done && hNear(p, q, 230)), text: () => '<kbd>E</kbd> starts it. Stay close for 14 seconds and it finds every secret on the map.', done: q => q.on },
  // things to pick up and use
  { id: 'carry', min: 1, pr: 5, tag: 'Carrying', when: () => carrying(), text: () => 'Hands full: you’re slower and down to a sidearm. <kbd>E</kbd> puts it down.', done: () => !carrying() },
  { id: 'drops', min: 1, pr: 6, tag: 'Your samples', life: 11, when: p => G.sampleDrops.length > 0, text: () => 'They’re lying where you fell. Walk over them to get them back.', ok: () => !G.sampleDrops.length },
  { id: 'samples', min: 1, pr: 3, tag: 'Samples', when: () => G.carried.c + G.carried.r > 0, text: () => 'These buy new gear, but only if you make it out with them.' },
  { id: 'pod', min: 1, pr: 5, tag: 'New weapon', when: p => p.weapons[1] && p.cur === 1, text: () => '<kbd>Q</kbd> swaps between this and your main gun.', snap: p => p.cur, ok: (p, v) => p.cur !== v },
  { id: 'podwait', min: 1, pr: 5, tag: 'Weapon pod', when: p => hAny(G.pods, q => q.kind === 'weapon' && q.landed && !q.used && hNear(p, q, 420)), text: () => 'Walk over the pod to take the weapon.', ok: p => !!p.weapons[1] },
  { id: 'ride', min: 1, pr: 6, tag: 'Vehicle', when: p => (hAny(G.walkers, q => q.near) || hAny(G.rovers, q => q.near)) && !p.mech && !p.car, text: () => '<kbd>E</kbd> climbs in, and out again.', ok: p => !!(p.mech || p.car) },
  { id: 'mount', min: 1, pr: 6, tag: 'Gun nest', when: p => !p.emp && hAny(EMP.list, q => q.near), text: () => '<kbd>E</kbd> mans the gun. It only turns so far, so mind your back.', ok: p => !!p.emp },
  // stealth
  { id: 'knife', min: 1, pr: 6, tag: 'Unaware', when: () => STL.td, text: a => '<kbd>V</kbd> ' + (tdHeavy(a) ? 'stabs it in the back for heavy damage.' : 'kills it without a sound.'), snap: () => G.takedowns || 0, ok: (p, v) => (G.takedowns || 0) > v },
  { id: 'sus', min: 1, pr: 4, tag: 'Noticed', when: () => STL.sus > 0.3 && !STL.hunt, text: () => 'A yellow ' + hB('?') + ' heard or saw something. Get out of its sight, or sneak: <kbd>Alt</kbd>', ok: () => STL.sus < 0.12 && !STL.hunt },
  { id: 'spotted', min: 1, pr: 4, tag: 'Seen', when: () => STL.see > 0 && (G.aggroN || 0) < 5, text: () => 'A red <b class="hr">!</b> means it saw you. Break line of sight for a few seconds and it loses you.' },
  // enemies
  ...Object.keys(HINT_FOES).map(type => { const [min, line, save] = HINT_FOES[type];
    return { id: 'e-' + type, min, save, pr: save ? 5 : 3, tag: 'New enemy', life: 8, when: () => { const a = HT.met[type]; return a && a.hp > 0 ? a : 0; }, text: a => hB(a.d.name) + '. ' + line, done: a => a.hp <= 0 }; }),
];
const HINT_TAUGHT = { patch: ['stim'], strat: ['strat'], sneak: ['knife'] }; // practised in the tutorial: no need to say it again
function hintSeen(id) { if (SAVE.hints.seen[id]) return; SAVE.hints.seen[id] = 1; HT.list = null; }
function hintTaught(step) { for (const id of HINT_TAUGHT[step] || []) hintSeen(id); }
function hintOpen(h) { return !SAVE.hints.seen[h.id] && h.min > (SAVE.hints.vet || 0); }
function hintEl() {
  let el = $('hint'); if (el) return el;
  el = document.createElement('div'); el.id = 'hint'; el.setAttribute('role', 'status'); ($('soldierLane') || $('hud')).appendChild(el); return el; // under radio, barks and LOW HP (10h-alerts)
}
function hintDraw() {
  const h = HT.cur; HT.pad = BIND.pad;
  hintEl().innerHTML = '<i>' + h.tag + '</i><span>' + promptText(h.text(HT.x, G.player, G.world)) + '</span>';
}
function hintShow(h, x) {
  HT.cur = h; HT.x = x; HT.t = HT.ok = 0; HT.v = h.snap ? h.snap(G.player) : 0;
  hintDraw(); const el = hintEl(); el.className = ''; void el.offsetWidth; el.className = 'on' + (h.save ? ' hot' : '');
  AU.play('beep', 0);
}
function hintHide(read) {
  const h = HT.cur; if (!h) return;
  HT.cur = null; HT.x = null; HT.gap = h.save ? 2 : 8;
  if (read) { hintSeen(h.id); saveGame(); }
  const el = $('hint'); if (el) el.className = '';
}
/* the enemies in view right now, by type (HT.met) */
function hintMeet(p) {
  const M = HT.met; for (const k in M) M[k] = null;
  const rx = VW * 0.46 / SCALE, ry = VH * 0.42 / SCALE;
  for (const a of G.aliens) if (a.hp > 0 && !M[a.type] && HINT_FOES[a.type] && !a.colo && !a.tut && !a.under && !(a.emerge > 0) && Math.abs(a.x - p.x) < rx && Math.abs(a.y - p.y) < ry) M[a.type] = a;
}
/* every frame from updateHUD while playing */
function hintTick(dt) {
  const p = G.player, w = G.world, h = HT.cur;
  if (HT.w !== w) { HT.w = w; HT.bounce = 0; HT.gap = 1; HT.list = null; if (h) hintHide(false); return; }
  if (G.hitMark.kind === 'bounce' && G.hitMark.t > HT.hm) HT.bounce++; // a fresh ricochet of yours
  HT.hm = G.hitMark.t;
  if (h) {
    HT.t += dt;
    if (HT.ok > 0) { HT.ok += dt; if (HT.ok > 0.8) hintHide(true); return; }
    if (HT.pad !== BIND.pad) hintDraw();
    if (G.tut || G.range || G.arcade || !SAVE.hints.on || G.result != null || p.dead) { hintHide(HT.t > 2.5); return; }
    if (h.ok ? h.ok(p, HT.v, w) : h.done && h.done(HT.x, p, w, HT.v)) { HT.ok = 0.001; hintEl().classList.add('ok'); return; }
    if (HT.t > (h.life || 9)) { hintHide(true); return; }
  }
  HT.tick -= dt; HT.gap -= dt;
  if (HT.tick > 0) return;
  HT.tick = 0.25;
  if (HT.seen !== SAVE.hints || !HT.list) { HT.seen = SAVE.hints; HT.list = HINTS.filter(hintOpen); }
  if (!HT.list.length || !SAVE.hints.on || G.tut || G.range || G.arcade || G.result != null || p.dead || G.intro || G.termPanel || keys.Tab) return;
  if (h ? h.save || HT.t < 2 : HT.gap > 6) return; // a tip out of trouble waits 2 s after the last one, a calm one 8
  const calm = !h && HT.gap <= 0 && (G.aggroN || 0) <= 5 && p.hp >= 35;
  hintMeet(p);
  let best = null, bx = null;
  for (const q of HT.list) {
    if (!q.save && !calm || q === h || (p.dropT > 0) !== !!q.drop || (CM.open || CM.ready) && !q.menu || best && q.pr <= best.pr) continue;
    const x = q.when(p, w); if (x) { best = q; bx = x; }
  }
  if (!best) return;
  if (h) hintHide(HT.t > 4);
  hintShow(best, bx);
}
/* ---------- the switch (Systems · Settings · Training) ---------- */
function hintRowsHtml() {
  return sysRow('Field tips', 'A short tip the first time you meet something new', '<input type="checkbox" id="hintChk" data-nav' + (SAVE.hints.on ? ' checked' : '') + '>', 'chk', 'label') +
    sysRow('Show tips again', 'Every tip and menu pointer, from the start', TERM.btn('Reset tips', { kind: 'slate', id: 'hintReset' }));
}
function hintBind() {
  const c = $('hintChk'), r = $('hintReset');
  if (c) c.onchange = () => { SAVE.hints.on = c.checked; saveGame(); AU.init(); AU.play('beep', 3); };
  if (r) r.onclick = () => { SAVE.hints = { on: true, vet: 0, seen: {} }; if (c) c.checked = true; saveGame(); AU.init(); AU.play('beep', 3); TERM.toast('Tips will show again'); };
}

/* ---------- first-visit pointers in the ship's terminals ----------
   { id, tab (old briefing tab id, G.briefTab), when(), at: selector, side: where the card goes, text(), go: [label, tab] }
   Shown one at a time beside `at`; closed by its buttons, or by leaving the screen once it has been up for 2 s. */
const COACH = [
  { id: 'm-lost', tab: 'mission', when: () => !SAVE.wins && SAVE.deaths > 0 && SAVE.difficulty > 0, at: '#tBody .slo-dkv', side: 'below', title: 'Rough landing', text: () => 'Easy has fewer bugs and more reinforcements. You keep everything you earned.', go: ['Change difficulty', 'settings'] },
  { id: 'm-won', tab: 'mission', when: () => SAVE.wins > 0, at: '#tBody .msel-row', side: 'right', title: 'First planet freed',
    text: () => { const n = SAVE.wins === 1 ? warPlanets(warState().s).filter(q => warStateOf(warState(), warPlanets(warState().s), q.i) === 'contested') : []; return (n.length > 1 ? 'Two fronts are open now. ' : '') + 'Free all ' + CAMP_N + ' planets on a front to face the giant that holds it. Next up: <b>' + G.world.name + '</b>.'; }, go: ['Open the war map', 'war'] },
  { id: 'm-bank', tab: 'mission', when: () => SAVE.wins > 0 && SAVE.samples.c + SAVE.samples.r > 0, at: '#tRail [data-term="ship"]', side: 'right', title: 'Spend your samples',
    text: () => { const g = typeof goalGet === 'function' ? goalGet() : null; return 'You banked <b>' + SAVE.samples.c + '</b> common' + (SAVE.samples.r ? ' and <b>' + SAVE.samples.r + '</b> rare' : '') + '. Ship Management turns them into new stratagems and upgrades for every drop.' + (g ? ' ' + (g.ready ? 'You can afford <b>' : 'Closest: <b>') + g.name + '</b>.' : ''); }, go: ['Show me', 'ship'] },
  { id: 'm-squad', tab: 'loadout', when: () => SAVE.wins > 0, at: '#tBody .slo-bslot', side: 'right', title: 'Change your kit', text: () => 'Pick one of your five slots, then a card. Cards with a padlock cost samples.' },
  { id: 'm-ship', tab: 'ship', when: () => SAVE.wins > 0, at: '#smCv', side: 'inside', far: true, title: 'Ship Management', text: () => 'The Stratagems tab adds new call-ins to your loadout. Ship Module makes what you have better, for good.' },
  { id: 'm-armory', tab: 'weaponry', when: () => SAVE.wins > 0, at: '#wpyCust, #wpyAct', side: 'above', title: 'Armory', text: () => 'Kills level up the gun you carry. Each level opens parts to fit here.' },
  { id: 'm-war', tab: 'war', when: () => SAVE.wins > 0, at: '#warMap', side: 'inside', title: 'The war map', text: () => 'One win frees a planet and opens the next. The last on each front is a boss.' },
];
const CO = { cur: null, t: 0, at: null };
function coachHide(read) {
  const c = CO.cur; if (!c) return;
  CO.cur = CO.at = null; $('coach')?.remove(); document.querySelector('.coach-at')?.classList.remove('coach-at');
  if (read) { hintSeen(c.id); saveGame(); }
}
/* from GUIDE.step, each time a terminal screen opens or redraws */
function coachStep(tab) {
  if (CO.cur) { if (CO.cur.tab === tab && document.querySelector(CO.cur.at)) { coachPlace(); return; } coachHide(performance.now() - CO.t > 2000); }
  if (!SAVE.hints.on || SAVE.hints.vet || G.state !== 'menu') return;
  const c = COACH.find(q => q.tab === tab && !SAVE.hints.seen[q.id] && q.when() && document.querySelector(q.at)); if (!c) return;
  CO.cur = c; CO.t = performance.now();
  const el = document.createElement('div'); el.id = 'coach'; el.className = 't-brk s-' + c.side; el.setAttribute('role', 'status');
  el.innerHTML = '<b>' + c.title + '</b><p>' + c.text() + '</p><div>' + (c.go ? '<button class="t-btn amber" data-cgo>' + '<b>' + c.go[0] + '</b></button>' : '') + '<button class="t-btn" data-cok><b>Got it</b></button></div>';
  el.onclick = e => {
    const go = e.target.closest('[data-cgo]'); if (!go && !e.target.closest('[data-cok]')) return;
    e.stopPropagation(); AU.init(); AU.play('beep', 2); coachHide(true);
    if (go) setBriefTab(c.go[1]); else coachStep(tab);
  };
  $('shipTerm').appendChild(el); coachPlace();
}
function coachPlace() {
  const c = CO.cur, el = $('coach'), at = c && document.querySelector(c.at); if (!el || !at) return;
  document.querySelector('.coach-at')?.classList.remove('coach-at'); at.classList.add('coach-at');
  const r = at.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight, g = 14;
  let x = r.left, y = r.top;
  if (c.side === 'right') { x = r.right + g; y = r.top + Math.min(0, r.height / 2 - 30); }
  else if (c.side === 'below') { x = r.right - w; y = r.bottom + g; if (r.left < innerWidth / 2) x = r.left; }
  else if (c.side === 'above') { x = r.right - w; y = r.top - h - g; }
  else { x = c.far ? r.right - w - 18 : r.left + 18; // over a picture, in its emptier bottom corner
    y = r.bottom - h - 18; }
  el.style.left = Math.round(clamp(x, 8, innerWidth - w - 8)) + 'px'; el.style.top = Math.round(clamp(y, 8, innerHeight - h - 8)) + 'px';
}
addEventListener('resize', () => { if (CO.cur) coachPlace(); });
