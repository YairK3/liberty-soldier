/* ---------- first-visit pointers in the ship's menus ----------
   A small card beside a menu item on the first visit (COACH below), only for new players; SAVE.hints = { on, vet, seen }.
   There are no tips during a mission: the training (06f-training.js) is the only teaching. */
function hintSeen(id) { SAVE.hints.seen[id] = 1; }
function hintTick() {} // stubs: updateHUD (10-hud) and the Systems screen (10f-bridge) still call these
function hintRowsHtml() { return ''; }
function hintBind() {}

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
