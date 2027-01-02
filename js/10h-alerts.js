/* What the game tells you during a mission, kept to two lines:
   #msg         the slot at the top centre, one line, empty almost always. A running emergency (alertStrip: turn back, take cover, the Heron's
                timer, the last minute before departure) wins; else the last msg() for a few seconds (G.msgs, never more than one).
                While only the Heron's timer runs, a notice borrows the words next to the number.
   #objectives  the row under the minimap: icon, the order for this moment (alertTask), a count. It pulses when the order changes.
   msg(text, color, kind) is the only way in for the rest of the game; kind = 'danger' | 'warn' | 'info'.
   Ten times a second missionCards() collects every card(cls, text, cnt) of the mission into AL.cards = [{ cls, text, cnt, grp, icon }] (grp: main, nest,
   opt, poi); the tactical map and the pause screen list them, and the card of the current order carries the class 'now'. */
const ALERT_RANK = { danger: 2, warn: 1, info: 0 }, ALERT_LIFE = { danger: 3, warn: 2.5, info: 2.5 };
const AL = { cards: [], task: null, t: 0, world: null, phase: '', dead: false, over: false, strip: null, id: '', sv: {}, row: '' };

/* ---------- notices ---------- */
function msg(text, color, kind) {
  if (kind === 'story') return;
  if (!(kind in ALERT_RANK)) kind = 'info';
  const L = G.msgs = G.msgs || [], cur = L[0], rank = ALERT_RANK[kind], life = ALERT_LIFE[kind]; text = String(text);
  if (cur && cur.text !== text && cur.rank > rank && cur.age < 1.2) return; // the more important line keeps its moment
  let dir = null;
  if (text === G.breachName) { const b = [G.breachEv, G.machDrops, G.codaRifts].map(q => q && q[q.length - 1]).find(Boolean); if (b) dir = alertDir(b.x, b.y); text = isMach() ? 'Enemy drop' : 'Breach'; kind = 'danger'; }
  L.length = 0; L.push({ text, kind, rank, t: life, age: 0, dir });
}
function expireMessages(dt) { const m = G.msgs && G.msgs[0]; if (m) { m.age += dt; if ((m.t -= dt) <= 0) G.msgs.shift(); } }
const alertDir = (x, y) => Math.atan2((y - G.player.y) * (V25.on ? V25.KY : 1), x - G.player.x);

/* ---------- the running emergency: { k (colour), ic, t (words), n (number), f (bar 0..1) } ---------- */
function alertStrip() {
  const h = G.hz, rain = h && h.k === 'acidrain' ? h : null, w = G.world, lim = missionLimit(), left = lim - (G.clock || 0), C = w.camp;
  if (G.player.dead || G.result != null || G.tut) return null;
  if (G.oob) return { k: 'danger', ic: 'hazard', t: 'Turn back', n: Math.ceil(G.oobT), f: G.oobT / 10 };
  if (rain && rain.on > 0 && TERR.exposed) return { k: 'danger', ic: 'hazard', t: 'Get under cover', n: Math.ceil(rain.on), f: rain.on / 22 };
  if (G.extractT >= 0 && EX.phase !== 'flak') return EX.warn > 0 ? { k: 'danger', ic: 'hazard', t: 'Run to the pad', n: Math.ceil(EX.warn), f: EX.warn / EXB.warn } :
    { k: G.extractT <= 10 ? 'go' : 'ex', ic: 'extract', t: '', n: fmtTime(G.extractT + 0.99), f: 1 - G.extractT / (G.extractMax || 60) };
  if (C && C.st === 'on' && !C.done && C.t < 60) return { k: 'danger', ic: 'hazard', t: C.need - C.kills + ' kills to go', n: Math.ceil(C.t), f: C.t / 60 };
  if (!G.range && !G.arcade) { // the destroyer's clock: a reminder at five minutes, then the whole last minute
    if (left <= 0 && left > -5) return { k: 'danger', ic: 'clock', t: 'Last life, no stratagems', n: '', f: 0 };
    if (left > 0 && (left <= 60 || left <= 300 && left > 294)) return { k: left <= 60 ? 'danger' : 'warn', ic: 'clock', t: 'Destroyer leaves', n: fmtTime(Math.ceil(left)), f: left <= 60 ? left / 60 : 0 };
  }
  if (rain && rain.on > 0) return { k: 'ok', ic: 'hazard', t: 'Stay under cover', n: Math.ceil(rain.on), f: rain.on / 22 };
  if (rain && rain.t <= 8) return { k: 'warn', ic: 'hazard', t: 'Acid rain: find cover', n: Math.ceil(rain.t), f: rain.t / 8 };
  return null;
}
const AL_IC = {
  clock: '<svg viewBox="0 0 48 48"><path fill-rule="evenodd" d="M24 4a20 20 0 1 1 0 40 20 20 0 0 1 0-40zm0 5.5a14.5 14.5 0 1 0 0 29 14.5 14.5 0 0 0 0-29z"/><path class="h" d="M22 14h4v9l7 5-2.4 3.3L22 25z"/></svg>',
  arrow: '<svg viewBox="0 0 48 48"><path d="M44 24L14 40l6-16-6-16z"/></svg>',
};
function drawSlot() {
  const s = AL.strip = alertStrip(), m = G.msgs && G.msgs[0], el = $('msg'), v = AL.sv;
  const note = m && (!s || s.k === 'ex' || s.k === 'go') ? m : null, k = s ? 'st ' + s.k : note ? 'nt ' + note.kind : '', ic = s ? s.ic : note && note.dir != null ? 'arrow' : note && note.kind === 'danger' ? 'hazard' : '';
  const id = k + ic + (s ? '' : note ? note.text : '');
  if (id !== AL.id) { // a new line: built once, then only what changes is touched
    AL.id = id; AL.sv = {}; el.className = k;
    el.innerHTML = id ? (ic ? '<i>' + (AL_IC[ic] || objIcon(ic)) + '</i>' : '') + '<b></b><em></em>' + (s ? '<q><u></u></q>' : '') : '';
    if (ic === 'arrow') el.firstChild.style.transform = 'rotate(' + Math.round(note.dir * 57.3) + 'deg)';
    AL.b = el.querySelector('b'); AL.em = el.querySelector('em'); AL.u = el.querySelector('u');
    if (id) return drawSlot();
  }
  if (!id) return;
  const t = note ? note.text : s.t, n = s ? String(s.n) : '', f = s ? (clamp(s.f, 0, 1) * 100).toFixed(1) + '%' : '';
  if (v.t !== t) AL.b.innerHTML = promptText(v.t = t);
  if (v.n !== n) AL.em.textContent = v.n = n;
  if (s && v.f !== f) AL.u.style.width = v.f = f;
}

/* ---------- the order of the moment: { text, cnt, icon } ---------- */
const alertNear = (o, r) => d2(o.x, o.y, G.player.x, G.player.y) < r * r;
function alertNearest(L) { let b = null, bd = 1e18; for (const o of L) { const d = d2(o.x, o.y, G.player.x, G.player.y); if (d < bd) { bd = d; b = o; } } return b; }
function alertClassic(w) { // the mains without a module of their own (06b, 06c, 06e, 12-mission)
  const pc = f => Math.floor(f * 100) + '%';
  if (w.sabotage) { const s = w.sabotage, h = s.hub; return !s.active ? { text: 'CUT BOTH FUSES', cnt: s.count + '/2', icon: 'relay' } : { text: h.inside ? 'HOLD THE HUB' : 'RETURN TO THE HUB', cnt: h.inside ? pc(h.progress) : Math.ceil(s.left) + ' s', icon: 'relay' }; }
  if (w.main === 'uplink') {
    const i = w.terminals.find(t => t.inside && !t.done), half = w.terminals.find(t => !t.done && t.unlocked && !t.inside);
    return i ? { text: i.unlocked ? 'HOLD THE UPLINK' : 'OPEN THE UPLINK', cnt: i.unlocked ? pc(i.progress) : '', icon: 'uplink' } : half ? { text: 'RETURN TO THE UPLINK', cnt: pc(half.progress), icon: 'uplink' } : { text: 'GO TO AN UPLINK', cnt: doneCount() + '/3', icon: 'uplink' };
  }
  if (w.main === 'cells') { const g = w.gen, c = carrying(); return g.active ? { text: g.inside ? 'HOLD THE RELAY' : 'RETURN TO THE RELAY', cnt: pc(g.spin), icon: 'relay' } : { text: c && c !== w.blackbox && !c.shell ? 'CARRY CORE TO RELAY' : 'FETCH A CORE', cnt: g.cells + '/3', icon: 'relay' }; }
  if (w.main === 'alpha') return { text: G.alphaSeen ? 'KILL THE CANTOR' : 'FIND THE CANTOR', cnt: '', icon: 'cantor' };
  if (w.main === 'boss') return { text: 'KILL THE ' + bossName(w).toUpperCase(), cnt: '', icon: coloIconKey() };
  if (w.main === 'evac') { const E = w.evac; return { text: !E.open ? 'OPEN THE SHELTER' : E.hot ? 'CLEAR THE DOOR' : E.waiting ? 'RETURN TO THE DOOR' : 'GUARD THE COLONISTS', cnt: E.open ? E.saved + '/' + E.need : '', icon: 'evac' }; }
  if (w.main === 'demo') { const C = G.charge; return { text: C ? C.armed ? 'GET CLEAR' : 'ARM THE CHARGE' : alertNear(w.heart, 600) ? 'CALL IN THE CHARGE' : 'GO TO THE HEART', cnt: C && C.armed ? Math.ceil(Math.max(0, C.t)) + ' s' : '', icon: 'heart' }; }
  if (w.main === 'erad') { const C = w.camp; return { text: C.st === 'idle' ? 'GO TO THE CAMP' : 'HOLD THE CAMP', cnt: C.st === 'idle' ? '' : C.kills + '/' + C.need, icon: 'camp' }; }
  return null;
}
function alertNest(w) { // at a nest the row says what opens it: bullets don't
  const n = alertNearest(w.nests.filter(n => !n.dead)); if (!n) return null;
  if (alertNear(n, 450)) return { text: n.spire ? 'BLAST THE PRONGS' : n.fab ? 'GRENADE THE VENTS' : 'GRENADE THE HOLES', cnt: n.holes.filter(h => !h.dead).length, icon: 'nade' };
  const of = nestNeed(w) || w.nests.length; return { text: 'DESTROY ' + nestWord(w, 2).toUpperCase(), cnt: Math.min(of, w.nests.length - nestsLeft()) + '/' + of, icon: n.fab ? 'fab' : n.spire ? 'spire' : 'nest' };
}
const alertOpen = o => !/\b(ok|sub|op)\b/.test(o.cls), alertAct = o => /\bact\b/.test(o.cls) && !/\bok\b/.test(o.cls);
function alertTask() { // needs fresh AL.cards; marks the card it speaks for with 'now'
  const w = G.world, L = AL.cards, of = g => L.filter(o => o.grp === g), say = (o, t) => { if (o) { o.cls += ' now'; if (t) Object.assign(o, t); } return o || t || null; };
  if (G.result != null) return null;
  if (G.phase !== 'obj' || G.arcade) {
    const o = of('main').find(alertOpen) || null;
    return say(o, G.phase !== 'obj' && !G.arcade && !G.shuttle && G.extractT < 0 && !alertNear(w.extract.term, 260) ? { text: 'GO TO EXTRACTION', cnt: '', icon: 'extract' } : null);
  }
  const main = of('main'), classic = !mainDone() && !mxMain(w) ? alertClassic(w) : null;
  let head = mainDone() && w.main !== 'blitz' ? null : main.find(o => alertAct(o) && !/\bop\b/.test(o.cls)) || main.find(alertOpen), busy = classic ? /^(HOLD|RETURN|OPEN|CARRY|GET|ARM)/.test(classic.text) : head && alertAct(head);
  if (!busy) { const o = L.find(o => (o.grp === 'opt' || o.grp === 'poi') && alertAct(o)); if (o) return say(o); } // a side job that runs on a clock right now
  if (w.main !== 'blitz' && !mainDone()) return say(head, classic);
  return say(of('nest')[0], nestsToGo() || w.main === 'blitz' ? alertNest(w) : null);
}

/* ---------- the cards behind it ---------- */
function missionCards() {
  const w = G.world, L = []; let grp = 'main';
  const card = (cls, text, cnt) => { L.push({ grp, cls, text, cnt: cnt == null ? '' : String(cnt), icon: ocIcon(cls, text) }); return ' '; }, none = () => ''; // truthy: callers test whether a card was drawn
  if (G.arcade) Arcade.cards(card);
  if (G.arcade && G.arcade.prep > 0) { /* the pad link replaces campaign objectives */ }
  else if (G.phase === 'obj') {
    mainCards(card, none);
    grp = 'nest'; { const need = nestNeed(w), of = need || w.nests.length, gone = Math.min(of, w.nests.length - nestsLeft()); if (of) card('o' + (gone >= of ? ' ok' : '') + (need ? '' : ' opt'), 'DESTROY ' + nestWord(w, 2).toUpperCase(), gone + '/' + of); }
    grp = 'opt';
    if (w.optional === 'tower') card('o opt' + (G.optDone ? ' ok' : ''), 'DESTROY THE SPORE TOWER');
    else if (w.blackbox) card('y opt' + (G.optDone ? ' ok' : w.blackbox.carried ? ' act' : ''), w.blackbox.carried ? 'CARRY BOX TO PAD' : 'FIND THE BLACK BOX');
    else extraOptCard(card);
    roostCard(card); coloCard(card); marshalCard(card); // 04i, 04o
    grp = 'poi'; poiCard(card); // 06d: shell carry, mast, wreck
    mxText('cards', w, card, none, ['poi', 'event', 'core']); // 06f: sites, events
  } else if (G.result !== 'win') exCards(card); // 06g-exits: each way out has its own
  AL.cards = L;
}
const AL_NADE = '<svg viewBox="0 0 16 16"><path d="M8 4.2a5.4 5.4 0 1 1 0 10.8A5.4 5.4 0 0 1 8 4.2zM6.2 1h3.6v2.6H6.2zM10.5 1.6l3 1.4-.8 1.4-2.6-1z"/></svg>';
function drawRow() {
  const T = AL.task, el = $('objectives'), tone = T ? (/\b[bgyor]\b/.exec(T.cls || '') || ['y'])[0] : '', ic = T ? T.icon || 'order' : '', key = T ? tone + ic + T.text : '';
  if (key !== AL.row) {
    const first = !AL.row; AL.row = key; AL.cnt = null;
    el.innerHTML = T ? '<div class="oc ' + tone + (first ? '' : ' new') + '">' + (ic === 'nade' ? AL_NADE : objIcon(ic)) + '<span>' + T.text + '</span><b></b></div>' : '';
  }
  if (!T) return;
  const s = AL.strip, n = s && String(T.cnt) === String(s.n) ? '' : String(T.cnt == null ? '' : T.cnt); // the slot already counts this down
  if (n !== AL.cnt) el.querySelector('b').textContent = AL.cnt = n;
}

/* ---------- once per frame, from updateHUD ---------- */
function alertsHud(dt) {
  const w = G.world, p = G.player;
  if (AL.world !== w) { AL.world = w; AL.t = 0; AL.dead = !!p.dead; AL.over = G.result != null; AL.row = ''; $('objectives').textContent = ''; }
  if (AL.dead && !p.dead && G.result == null && !G.tut && !G.range) { // back in a pod
    if (G.departed || !G.lives) msg('Last life', '', 'danger'); else if (G.deaths === 1 && !SAVE.deaths) msg('Steer: <kbd>WASD</kbd>', '', 'info');
  }
  AL.dead = !!p.dead;
  if (G.result != null && !AL.over && G.result !== 'win' && G.failWhy) { G.msgs.length = 0; msg(G.failWhy, '', 'danger'); G.msgs[0].t = 9; }
  AL.over = G.result != null;
  drawSlot();
  if ((AL.t -= dt) <= 0 || AL.phase !== G.phase + G.result) { AL.t = 0.1; AL.phase = G.phase + G.result; missionCards(); AL.task = alertTask(); drawRow(); }
}
function alertsReset() { AL.id = AL.row = null; AL.cnt = null; AL.t = 0; } // from HUD.invalidate: key names or the HUD size changed

/* no longer shown; kept while other files still call them */
function moment() {}
function streakHud() {}
$('msg').setAttribute('aria-live', 'polite');
