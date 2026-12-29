/* Alerts: what the game tells you, in one order of importance: danger > objective > trouble > gain > info > radio.
   Top lane  #alertLane (under the compass, fixed zone: 460 px wide, 60-215 px from the top at HUD size 100%):
     #center   the state that runs right now: leaving the area, acid rain, the Heron countdown (alertStrip)
     #banner   one big moment at a time: breaches, objectives done, reinforcement, departure (moment(), the AL.q queue)
     #msg      the feed: up to 3 lines from msg(); repeats merge, the rest wait their turn or go stale (alertStep)
   Bottom lane #soldierLane (over the stealth meter): radio lines and barks, then your own threats (#threatNote).
   Right column: #mission (planet, clock, kills, pods, samples) and #objectives (setCards: the task now, the rest, chips).
   msg(text, color, kind) is the only way in for the rest of the game; alertParse() decides the kind from the text.
   Moments about objectives come from watching the mission state (alertWatch), so the rules don't know about them. */
const ALERT_RANK = { danger: 4, obj: 3, warn: 2, gain: 1, info: 0, story: -1 };
const ALERT_LIFE = { danger: 4.5, obj: 4.2, warn: 3.6, gain: 3, info: 3.2, story: 6 };
const ALERT_WAIT = { danger: 8, obj: 8, warn: 4, gain: 5, info: 3, story: 30 }; // seconds a line may queue before it is old news
const AL = { q: [], cur: null, cap: 3, seq: 0, world: null, snap: null, near: { t: -9, txt: '' }, started: false };
/* lines a banner or the strip already says */
const ALERT_HIDE = /^(Uplink \S+ done|All uplinks done|(Nest|Fabricator) destroyed|Spire shattered|All (nests|fabricators|spires) |Objectives complete|Heron (inbound|on approach|landed)|Extracted!|No reinforcements left|No destroyer, no|Steer the pod|FINAL LIFE|Warden core installed|All Warden cores|Warden relay online|Cantor down|Evacuation goal met|Brood heart destroyed|Too many colonists lost|Out of time)|mission failed$|DETECTED$/;
const ALERT_BIG = /DETECTED$|^(5 min to|60 s |Destroyer gone)|\bis awake!|has seen you!|is conducting/; // these open a banner of their own

/* pure: the kind of a line, its head and the quieter rest, what it pays, and a key that is the same for repeats with other numbers */
function alertParse(text, kind) {
  text = String(text);
  const o = { kind: kind || '', head: text, rest: '', pay: '', hide: ALERT_HIDE.test(text), big: ALERT_BIG.test(text), key: text.replace(/\([^)]*\)|\d+/g, '#') };
  if (!o.kind) {
    const T = text;
    if (/^\+\d+ (rare )?samples?$/.test(T)) o.key = 'smp';
    if (/^They lost you/.test(T)) o.kind = 'info';
    else if (/refunded$|no charge spent$|hatches in/.test(T)) o.kind = 'warn';
    else if (/breach$|detected$|calling|opening a rift|storm(!| in )|tremor!|^acid rain(!| in )|on fire|frozen!|get clear|awake!|has seen you|is conducting|failed|colonist (lost|killed)|no reinforcements|no destroyer|destroyer gone|departure|hatch|shelling you|spotted you|phase ii|critical|breached|override committed|minute left/i.test(T)) o.kind = 'danger';
    else if (/injured|bleeding|shield down|buckl|empty|out of ammo|spent$|damaged|dropped$|offline|blocked|overheat|dry\b|lost\b|destroyed!|wall down|shot down:|sealed\. |bounce off|missed|too far|jammed|interrupted|ammo$/i.test(T) && !/fuse/i.test(T)) o.kind = 'warn';
    else if (/^\+|resupplied|samples? recovered|^bonus:|^picked up|^equipped|refilled|unlocked|ready$|rearmed|budget \+|patched up|^cache |secured|looted|\+\d+ (rare |common )?samples?|online\.$/i.test(T)) o.kind = 'gain';
    else if (/uplink|relay|core|colonist|shelter|cantor|brood|sunder|heart|nest|sealed|spire|prong|belfry|tower|black box|post|fuse|hub|grid|camp|pad\b|shell|radar|battery|wreck|site|link|charge|blitz|gun down|down!/i.test(T)) o.kind = 'obj';
    else o.kind = 'info';
  }
  const pay = text.match(/ ?\((\+[^)]*samples?[^)]*)\)$/); if (pay) { o.pay = pay[1]; text = text.slice(0, pay.index); }
  const cut = text.match(/ · |: (?!")| \(|[.!] (?=[A-Z])/); // head, then the quieter rest
  if (cut && cut.index > 2 && o.kind !== 'story') { const bang = text[cut.index] === '!' ? 1 : 0; o.head = text.slice(0, cut.index + bang); o.rest = text.slice(cut.index + cut[0].length).replace(/\)$/, ''); }
  else o.head = text;
  if (o.rest) o.rest = o.rest.replace(/^[a-z]/, c => c.toUpperCase());
  return o;
}
/* pure: one tick of the feed. Marks the lines on show (m.on), ages only those, lets waiting ones go stale. Returns true when the picture changed. */
function alertStep(list, dt, cap) {
  let dirty = false;
  for (const m of list) if (m.hold > 0) m.hold -= dt;
  const can = list.filter(m => !m.hide && !(m.hold > 0) && m.kind !== 'story').sort((a, b) => b.priority - a.priority || (b.on ? 1 : 0) - (a.on ? 1 : 0) || a.id - b.id);
  const show = can.slice(0, cap), story = list.find(m => m.kind === 'story'); if (story) show.push(story);
  const rush = can.length > cap ? 1.7 : 1; // a queue makes the lines on show leave sooner
  for (let i = list.length - 1; i >= 0; i--) {
    const m = list[i], on = show.includes(m);
    if (on !== !!m.on) { m.on = on; dirty = true; }
    if (on || m.hide) m.t -= m.kind === 'story' || m.hide ? dt : dt * (m.priority > 1 ? Math.min(rush, 1.3) : rush); else if (!(m.hold > 0)) { m.wait = (m.wait || 0) + dt; if (m.wait > ALERT_WAIT[m.kind]) m.t = 0; }
    if (m.t <= 0) { list.splice(i, 1); dirty = true; }
  }
  return dirty;
}
function expireMessages(dt) { if (G.msgs && G.msgs.length && alertStep(G.msgs, dt, AL.cap)) G.msgDirty = true; }

function msg(text, color, kind) {
  G.msgs = G.msgs || [];
  const a = alertParse(text, kind);
  if (text === G.breachName) { a.big = a.hide = true; a.kind = 'danger'; }
  if (a.big) a.hide = true;
  const life = ALERT_LIFE[a.kind] + Math.min(1.5, Math.max(0, text.length - 34) * 0.04);
  G.msgDirty = true;
  const dup = G.msgs.find(m => m.text === text) || G.msgs.find(m => m.key === a.key && m.kind === a.kind && !m.hide);
  if (dup) {
    dup.t = life; dup.wait = 0; dup.pop = true;
    if (a.key === 'smp') { const n = parseInt(text.slice(1), 10); if (/rare/.test(text)) dup.sr += n; else dup.sc += n; dup.count++; dup.head = alertSmp(dup); }
    else if (dup.text === text) dup.count++;
    else { dup.text = text; dup.head = a.head; dup.rest = a.rest; dup.pay = a.pay; dup.count = 1; } // the same line with a new number replaces the old one
    dup.color = color || dup.color;
  } else {
    const m = { id: ++AL.seq, text, color: color || '#fff', t: a.hide ? 1 : life, priority: ALERT_RANK[a.kind], count: 1, kind: a.kind, key: a.key, head: a.head, rest: a.rest, pay: a.pay, hide: a.hide, wait: 0 };
    if (a.key === 'smp') { const n = parseInt(text.slice(1), 10), r = /rare/.test(text); m.sc = r ? 0 : n; m.sr = r ? n : 0; }
    if (/^Bonus: /.test(text)) { m.hold = 0.35; m.head = text.slice(7); m.rest = 'Bonus stratagem'; } // an objective's banner may want to show it (alertGains)
    G.msgs.push(m);
    if (G.msgs.length > 12) { let k = 0; for (let i = 1; i < G.msgs.length - 1; i++) if (G.msgs[i].priority < G.msgs[k].priority) k = i; G.msgs.splice(k, 1); }
  }
  if (a.big && !dup) alertBig(text, a);
  else if (!dup && a.pay && a.kind !== 'story' && /down|destroyed|delivered|online|overloaded|disabled/i.test(a.head)) { // an optional objective or site paid out
    G.msgs[G.msgs.length - 1].hide = true;
    moment({ k: 'bonus', rank: 2, icon: alertIcon('obj', a.head), label: 'Optional complete', title: a.head, sub: a.rest, gains: a.pay.split(', '), life: 3.4 });
  }
}
const alertSmp = m => [m.sc ? '+' + m.sc + ' sample' + (m.sc > 1 ? 's' : '') : '', m.sr ? '+' + m.sr + ' rare' : ''].filter(Boolean).join(' · ');

/* ---------- moments: one banner at a time, the more important first ---------- */
function moment(m) {
  m = Object.assign({ rank: 2, life: 3, sub: '', gains: null, min: 1.1 }, m); m.id = ++AL.seq; m.age = 0;
  if (m.k !== 'bonus') AL.q = AL.q.filter(o => o.k !== m.k); else AL.q = AL.q.filter(o => o.title !== m.title);
  AL.q.push(m); AL.q.sort((a, b) => b.rank - a.rank || a.id - b.id);
  if (AL.q.length > 4) AL.q.length = 4;
}
function alertMoments(dt) {
  let c = AL.cur;
  if (c) {
    c.age += dt;
    const next = AL.q[0];
    if (next && next.rank > c.rank && c.age > c.min) { // danger cuts in; a completed objective comes back after it
      if (c.life - c.age > 0.8 && c.rank === 2) { AL.q.push(Object.assign(c, { life: Math.max(2, c.life - c.age), age: 0 })); }
      c = null;
    } else if (c.age > (next ? Math.min(c.life, Math.max(1.8, c.life * 0.7)) : c.life)) c = null;
    if (!c) AL.cur = null;
  }
  if (!AL.cur && AL.q.length) { AL.cur = AL.q.shift(); AL.cur.age = 0; }
  if (AL.shown !== AL.cur) { AL.shown = AL.cur; drawMoment(AL.cur); }
  AL.cap = AL.cur ? 1 : AL.strip ? 2 : 3;
}
function drawMoment(m) {
  const b = $('banner');
  if (!m) { b.classList.add('out'); return; }
  let h = '<i class="bn-ic">' + (m.dir != null ? '<svg class="bn-arrow" viewBox="0 0 48 48" style="transform:rotate(' + Math.round(m.dir * 57.3) + 'deg)"><path d="M44 24L14 40l6-16-6-16z"/></svg>' : m.icon || '') + '</i>' +
    '<div class="bn-tx"><small>' + (m.label || '') + '</small><b>' + m.title + '</b>' + (m.sub ? '<span>' + promptText(m.sub) + '</span>' : '') + '</div>';
  if (m.of) { let p = ''; if (m.of <= 8) for (let i = 0; i < m.of; i++) p += '<i class="' + (i < m.n ? 'on' : '') + (i === m.n - 1 ? ' new' : '') + '"></i>'; h += '<div class="bn-n"><b>' + m.n + '<small>/' + m.of + '</small></b>' + (p ? '<div>' + p + '</div>' : '') + '</div>'; }
  if ((m.gains && m.gains.length) || m.next) h += '<div class="bn-ft">' + (m.gains || []).map(g => '<em>' + g + '</em>').join('') + (m.next ? '<span><u>Next</u>' + m.next + '</span>' : '') + '</div>';
  const el = document.createElement('div'); el.className = 'bn ' + m.k; el.style.setProperty('--life', m.life + 's'); el.innerHTML = h + '<q></q>';
  b.replaceChildren(el); b.classList.remove('out');
}
/* a danger line that deserves a banner */
function alertBig(text, a) {
  const p = G.player;
  if (text === G.breachName) {
    const L = G.breachEv.length ? G.breachEv : (G.machDrops && G.machDrops.length) ? G.machDrops : G.codaRifts || [], b = L[L.length - 1];
    moment({ k: 'danger', rank: 3, icon: objIcon(alertFoe()), label: 'Incoming', title: text, sub: b ? alertWhere(b.x, b.y) : '', dir: b ? alertDir(b.x, b.y) : null, life: 2.8 });
  } else if (/DETECTED$/.test(text)) {
    const t = G.world.extract.titan;
    moment({ k: 'danger', rank: 3, icon: objIcon('hazard'), label: 'Heavy armour', title: a.head.replace(' DETECTED', ''), sub: t ? alertWhere(t.x, t.y) + ' · walking to the pad' : '', dir: t ? alertDir(t.x, t.y) : null, life: 3.4 });
  } else if (/^(5 min|60 s|Destroyer)/.test(text)) {
    const last = !/^5/.test(text);
    moment({ k: last ? 'danger' : 'warn', rank: last ? 3 : 2.5, icon: AL_CLOCK, label: 'Destroyer', title: /gone/.test(text) ? 'Left orbit' : /^5/.test(text) ? '5 minutes to departure' : '60 seconds to departure', sub: a.rest.replace(/^deploy/, 'Deploy').replace(/^./, c => c.toUpperCase()), life: /gone/.test(text) ? 5 : 4 });
  } else { // a colossus
    const B = (G.colossi || []).find(c => c.awake && !c.dead);
    moment({ k: 'danger', rank: 3, icon: objIcon(coloIconKey()), label: 'Colossus', title: B ? B.d.name : a.head, sub: text, dir: B && p ? alertDir(B.x, B.y) : null, life: 3.6 });
  }
}
const alertFoe = () => G.faction === 'tithe' ? 'fab' : G.faction === 'coda' ? 'spire' : 'nest';
const alertDist = (x, y) => Math.round(Math.hypot(x - G.player.x, y - G.player.y) / 10);
const alertDir = (x, y) => Math.atan2((y - G.player.y) * (V25.on ? V25.KY : 1), x - G.player.x);
const alertHead = (x, y) => COMPASS_LBL[(Math.round((Math.atan2(y - G.player.y, x - G.player.x) + Math.PI / 2) / (Math.PI / 4)) + 8) % 8];
const alertWhere = (x, y) => alertHead(x, y) + ' · ' + alertDist(x, y) + ' m';
const AL_CLOCK = '<svg viewBox="0 0 48 48"><path fill-rule="evenodd" d="M24 4a20 20 0 1 1 0 40 20 20 0 0 1 0-40zm0 5.5a14.5 14.5 0 1 0 0 29 14.5 14.5 0 0 0 0-29z"/><path class="h" d="M22 14h4v9l7 5-2.4 3.3L22 25z"/></svg>';
const AL_CHECK = '<svg viewBox="0 0 48 48"><path d="M8 25l5-5 8 8L36 11l5 5-20 22z"/></svg>';
const AL_DOT = '<svg viewBox="0 0 48 48"><path d="M24 14l10 10-10 10-10-10z"/></svg>';
let AL_NAMES = null;
function alertIcon(kind, text) {
  if (kind === 'danger') return /departure|minute/i.test(text) ? AL_CLOCK : objIcon('hazard');
  if (/^\+?.*\bsamples?\b/i.test(text) && kind === 'gain') return objIcon('samples');
  if (/reinforcement|reserve/i.test(text)) return '<svg viewBox="0 0 48 48">' + ICON.reinforce + '</svg>';
  if (!AL_NAMES) AL_NAMES = CALLINS.map(c => [c.name, c.icon]).sort((a, b) => b[0].length - a[0].length);
  const c = AL_NAMES.find(c => text.includes(c[0])); if (c && ICON[c[1]]) return '<svg viewBox="0 0 48 48">' + ICON[c[1]] + '</svg>';
  if (kind === 'obj') return objIcon(ocIcon('', text));
  if (kind === 'gain') return '<svg viewBox="0 0 48 48">' + ICON.supply + '</svg>';
  return kind === 'warn' ? objIcon('hazard') : AL_DOT;
}

/* ---------- watching the mission: objective, nest, reinforcement and end moments ---------- */
function alertSnap() { const w = G.world; return { main: mainDone(), n: doneCount(), nests: nestsToGo(), phase: G.phase, dead: !!G.player.dead, result: G.result }; }
function alertGains() { // take the bonus stratagems granted this moment out of the feed
  const g = []; for (const m of G.msgs || []) if (m.hold > 0 && !m.hide) { m.hide = true; m.t = 0.1; g.push(m.head); } return g;
}
function alertWatch() {
  const w = G.world, p = G.player;
  if (AL.world !== w || !AL.snap) { AL.world = w; AL.snap = alertSnap(); AL.q.length = 0; AL.cur = null; AL.started = false; AL.near.t = -9; return; }
  if (G.tut || G.range || G.arcade) { AL.snap = alertSnap(); return; }
  const a = AL.snap, b = alertSnap(); AL.snap = b;
  if (!AL.started && !G.intro && p.dropT <= 0 && !p.dead) { // boots on the ground: the job in one line
    AL.started = true;
    if (G.phase === 'obj' && (G.clock || 0) < 30) { const t = alertTask(); moment({ k: 'start', rank: 1, icon: t.icon, label: 'Your objective', title: t.title, sub: t.line, life: 4 }); }
  }
  if (b.phase === 'exfil' && a.phase === 'obj') { AL.cur = AL.cur && AL.cur.rank < 3 ? null : AL.cur; AL.q = AL.q.filter(m => m.k !== 'step' && m.k !== 'done'); moment({ k: 'all', rank: 2.6, icon: AL_CHECK, label: 'Mission objectives', title: 'All complete', gains: alertGains(), next: 'Pad terminal · ' + alertWhere(w.extract.term.x, w.extract.term.y), life: 5, min: 2 }); }
  else if (b.phase === 'obj') {
    const nx = () => { const t = alertTask(); return t.k === 'main' && (w.main === 'uplink' || w.main === 'cells') && t.line ? t.line : t.title + (t.d != null ? ' · ' + t.d + ' m' : ''); };
    if (b.main && !a.main) moment({ k: 'done', rank: 2, icon: AL_CHECK, label: 'Objective complete', title: alertMainName(w), gains: alertGains(), next: nx(), life: 4.6, min: 2 });
    else if (b.n > a.n && (w.main === 'uplink' || w.main === 'cells' || w.sabotage)) moment({ k: 'step', rank: 2, icon: AL_CHECK, label: alertMainName(w), title: w.sabotage ? 'Fuse cut' : w.main === 'cells' ? 'Core installed' : 'Uplink complete', n: b.n, of: w.sabotage ? 2 : 3, gains: alertGains(), next: nx(), life: 3.6 });
    if (b.nests < a.nests) {
      const of = nestNeed(w), n = of - b.nests, wd = nestWord(w, 1);
      if (!b.nests) moment({ k: 'done', rank: 2, icon: AL_CHECK, label: 'Objective complete', title: (of < w.nests.length ? 'Enough ' : 'All ') + nestWord(w, 2).toLowerCase() + ' destroyed', gains: alertGains(), next: nx(), life: 4.6, min: 2 });
      else moment({ k: 'step', rank: 2, icon: objIcon(alertFoe()), label: b.nests + ' left', title: wd + ' destroyed', n, of, life: 2.6 });
    }
  }
  if (G.extractT >= 0 && AL.cur && AL.cur.k === 'all' && !b.result) AL.cur = null; // the Heron countdown takes over
  if (a.dead && !b.dead && !b.result) {
    const last = G.departed || !G.lives;
    moment({ k: last ? 'danger' : 'reinf', rank: 2.7, icon: '<svg viewBox="0 0 48 48">' + ICON.reinforce + '</svg>', label: last ? 'No reserves left' : 'Reinforcement deployed', title: last ? 'Final life' : G.lives + ' in reserve', sub: 'Steer the pod · WASD', life: 2.8 });
  }
  if (b.result && !a.result) {
    AL.q.length = 0; AL.cur = null;
    if (b.result === 'win') { const c = G.carried; moment({ k: 'all', rank: 9, icon: AL_CHECK, label: 'Mission complete', title: 'Extracted', gains: [c.c || c.r ? c.c + ' samples' + (c.r ? ' · ' + c.r + ' rare' : '') + ' aboard' : ''].filter(Boolean), life: 9 }); }
    else moment({ k: 'danger', rank: 9, icon: objIcon('hazard'), label: 'Mission failed', title: G.failWhy || 'Mission failed', life: 9 });
  }
}
function alertMainName(w) {
  if (w.sabotage) return 'Grid offline';
  { const M = mxMain(w); if (M) return M.title || M.stat(w)[0]; }
  return { uplink: 'Upload data', cells: 'Warden relay', alpha: 'Cantor killed', evac: 'Colonists evacuated', demo: 'Brood heart broken', erad: 'Camp held', boss: w.main === 'boss' ? bossName(w) + ' killed' : '' }[w.main] || 'Main objective';
}
/* the task right now: { title, line, d (metres), icon } */
function alertNearest(L) { let b = null, bd = 1e18; for (const o of L) { const d = d2(o.x, o.y, G.player.x, G.player.y); if (d < bd) { bd = d; b = o; } } return b; }
function alertPts(w) { const M = mxMain(w), out = []; if (M && M.points) M.points(w, out); const hi = Math.max(0, ...out.map(q => q[4])); return out.filter(q => q[4] === hi).map(q => ({ x: q[0], y: q[1] })); }
function alertTask() {
  const w = G.world, p = G.player, at = o => alertDist(o.x, o.y);
  if (G.phase !== 'obj') { const t = w.extract.term; return { k: 'ex', title: 'Extract', line: 'Pad terminal · ' + at(t) + ' m', d: at(t), icon: objIcon('extract') }; }
  if (!mainDone() || w.main === 'blitz') {
    const M = mxMain(w); // 06f: a module's first card says what to do now
    if (M) { const c = []; M.cards(w, (cls, t, n, s) => { c.push([cls, t, s]); return ' '; }, () => ''); const o = c.find(q => !/\b(ok|sub)\b/.test(q[0])) || c[0] || ['', 'Main objective', ''], q = alertNearest(alertPts(w)); return { k: 'main', title: o[1].charAt(0) + o[1].slice(1).toLowerCase(), line: (o[2] || '').replace(/<[^>]+>/g, ''), d: q ? at(q) : null, icon: objIcon(ocIcon(o[0], o[1])) }; }
    if (w.main === 'blitz') { /* the nests are the job */ }
    else if (w.sabotage) return { k: 'main', title: 'Cut both fuses', line: 'Enter codes unseen', icon: objIcon('relay') };
    else if (w.main === 'uplink') {
      const o = alertNearest(w.terminals.filter(t => !t.done)), i = w.terminals.find(t => t.inside && !t.done);
      return { k: 'main', title: 'Upload data', icon: objIcon('uplink'), d: o ? at(o) : null, line: i ? !i.unlocked ? G.termPanel ? 'Type the arrow code' : 'E · open uplink ' + i.label : 'Hold uplink ' + i.label : o ? 'Go to uplink ' + o.label + ' · ' + at(o) + ' m' : '' };
    } else if (w.main === 'cells') {
      const g = w.gen, c = carrying(), held = c && c !== w.blackbox && !c.shell, o = held || g.cells >= 3 ? g : alertNearest(w.cells.filter(c => !c.delivered)) || g;
      return { k: 'main', title: 'Wake the relay', icon: objIcon('relay'), d: at(o), line: g.active ? g.inside ? 'Hold the relay' : 'Return to the relay · ' + at(g) + ' m' : (held ? 'Bring the core to the relay' : o === g ? 'Go to the relay' : 'Fetch a Warden core') + ' · ' + at(o) + ' m' };
    } else if (w.main === 'alpha') return { k: 'main', title: 'Kill the Cantor', line: G.alphaSeen ? 'Flank it, hit its back' : 'Follow its song on the map', icon: objIcon('cantor') };
    else if (w.main === 'boss') return { k: 'main', title: 'Kill the ' + bossName(w), line: 'Its lair is marked', icon: objIcon(coloIconKey()) };
    else if (w.main === 'evac') { const e = w.evac, o = e.open ? e.path[0] : e.con; return { k: 'main', title: 'Evacuate colonists', line: e.open ? 'Guard them to the lifter' : 'Open the shelter · ' + at(o) + ' m', d: at(o), icon: objIcon('evac') }; }
    else if (w.main === 'demo') return { k: 'main', title: 'Break the brood heart', line: 'Call the Sunder Charge beside it', d: at(w.heart), icon: objIcon('heart') };
    else if (w.main === 'erad') return { k: 'main', title: 'Eradicate', line: 'Reach the field camp · ' + at(w.camp) + ' m', d: at(w.camp), icon: objIcon('hazard') };
  }
  const left = nestsToGo() ? w.nests.filter(n => !n.dead) : [], n = alertNearest(left), wd = nestWord(w, left.length === 1 ? 1 : 2).toLowerCase();
  if (!n) return { k: 'nest', title: 'Go to extraction', line: '', icon: objIcon('extract') };
  const open = n.holes.filter(h => !h.dead).length, dd = at(n), hole = n.fab ? 'vent' : n.spire ? 'prong' : 'hole';
  return { k: 'nest', title: 'Destroy ' + (left.length === 1 ? 'the last ' : nestsToGo() + ' ') + wd, d: dd, icon: objIcon(alertFoe()), line: dd < 45 ? (n.spire ? 'Blast the prongs' : 'Grenade the ' + hole + 's') + ' · ' + open + ' left' : 'Nearest · ' + dd + ' m' };
}

/* ---------- the running state under the compass ---------- */
function alertStrip() {
  const h = G.hz, s = G.shuttle, w = G.world, max = G.extractMax || 60;
  if (G.player.dead || G.result != null || G.tut) return null;
  if (G.oob) return { k: 'danger', ic: 'hazard', t: 'Leaving the mission area', s: 'Turn back or be shelled', n: Math.ceil(G.oobT), f: G.oobT / 10 };
  if (s && s.state === 'wait' && s.shut) return null; // 06g-exits: the damaged Heron, its card has the numbers
  if (s && s.state === 'wait') return { k: 'go', ic: 'extract', t: 'Board the Heron', s: s.board > 0 ? 'Hold still' : 'Stand on the ramp · ' + alertDist(w.extract.x - 79, w.extract.y) + ' m', n: '', f: s.board || 0 };
  if (G.extractT >= 0) {
    const last = G.extractT <= 10, b = exBanner(); // 06g-exits: what this way out wants said here
    if (!b) return null;
    if (EX.warn > 0) return { k: 'danger', ic: 'hazard', t: 'Fire mission', s: 'Run for the pad', n: Math.ceil(EX.warn), f: EX.warn / EXB.warn };
    if (b.startsWith('NEW PAD')) return { k: 'hot', ic: 'extract', t: 'Run to the new pad', s: alertDist(w.extract.x, w.extract.y) + ' m ' + exDirName(Math.atan2(w.extract.y - G.player.y, w.extract.x - G.player.x)), n: fmtTime(G.extractT + 0.99), f: 1 - G.extractT / max };
    return { k: last ? 'hot' : 'ex', ic: 'extract', t: last ? 'Heron landing' : 'Heron inbound', s: w.extract.signal || (EX.plan.length ? exWaveLine() : 'Hold the pad'), n: fmtTime(G.extractT + 0.99), f: 1 - G.extractT / max, marks: EX.plan.map(W => (max - W.t) / max) };
  }
  if (h && h.k === 'acidrain') {
    if (h.on > 0) return TERR.exposed ? { k: 'danger', ic: 'hazard', t: 'Acid rain · exposed', s: 'Get by a big rock or under a dome', n: Math.ceil(h.on), f: h.on / 22 } : { k: 'ok', ic: 'hazard', t: 'Acid rain · sheltered', s: 'Stay put', n: Math.ceil(h.on), f: h.on / 22 };
    if (h.t <= 8) return { k: 'warn', ic: 'hazard', t: 'Acid rain incoming', s: 'Get by a big rock or under a dome', n: Math.ceil(h.t), f: h.t / 8 };
  }
  return null;
}
function drawStrip() {
  const c = $('center'), s = AL.strip = alertStrip(), id = s ? s.k + s.t : '';
  if (AL.stripId !== id) { // a new state: build it once, then only the numbers change
    AL.stripId = id; AL.sv = {};
    c.className = s ? 'st ' + s.k : '';
    c.innerHTML = s ? '<i>' + objIcon(s.ic) + '</i><div><b></b><small></small></div><em></em><q><u></u>' + (s.marks || []).map(m => '<s style="left:' + (m * 100).toFixed(1) + '%"></s>').join('') + '</q>' : '';
    if (s) { const [b, small, em, u] = ['b', 'small', 'em', 'u'].map(q => c.querySelector(q)); AL.se = { b, small, em, u }; b.textContent = s.t; }
  }
  if (!s) return;
  const v = AL.sv, e = AL.se, f = (clamp(s.f, 0, 1) * 100).toFixed(1) + '%';
  if (v.s !== s.s) e.small.textContent = v.s = s.s;
  if (v.n !== s.n) { v.n = s.n; e.em.textContent = s.n; if (s.k === 'hot' || s.k === 'danger') e.em.animate?.([{ transform: 'scale(1.25)' }, { transform: 'none' }], { duration: alertCalm() ? 0 : 260, easing: 'ease-out' }); }
  if (v.f !== f) e.u.style.width = v.f = f;
}
const AL_RM = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false }, alertCalm = () => AL_RM.matches;

/* ---------- the feed, radio and barks ---------- */
function drawFeed() {
  if (!G.msgDirty) return;
  G.msgDirty = false;
  const box = $('msg'), live = (G.msgs || []).filter(m => m.on && m.kind !== 'story');
  for (const el of [...box.children]) if (!live.includes(el._m)) { if (!el.classList.contains('out')) { el.classList.add('out'); setTimeout(() => el.remove(), 180); } }
  for (const m of live) {
    if (!m.el || !m.el.isConnected || m.el.classList.contains('out')) { const el = document.createElement('div'); el._m = m; m.el = el; m.shown = null; m.pop = false; el.className = 'al ' + m.kind; el.style.order = -m.priority; box.appendChild(el); }
    const smp = m.key === 'smp', c = G.carried, rest = smp ? c.c + c.r + ' carried' : /budget \+/.test(m.text) ? G.lives + ' in reserve' : m.rest;
    const sig = (smp ? alertSmp(m) : m.head) + '|' + rest + '|' + m.pay + '|' + m.count;
    if (sig === m.shown) continue;
    m.shown = sig;
    m.el.innerHTML = '<i>' + alertIcon(m.kind, m.text) + '</i><b>' + promptText(smp ? alertSmp(m) : m.head) + '</b>' + (rest ? '<span>' + promptText(rest) + '</span>' : '') + (m.pay ? '<em>' + m.pay + '</em>' : '') + (m.count > 1 && !smp ? '<u>×' + m.count + '</u>' : '');
    if (m.pop) { m.pop = false; m.el.classList.remove('pop'); void m.el.offsetWidth; m.el.classList.add('pop'); }
  }
  const s = (G.msgs || []).find(m => m.on && m.kind === 'story'); let h = '';
  if (s) { const q = s.text.match(/^(Commander Varga|Varga|Oath Actual|Decoded|Uplink \d): ?"?(.*?)"?$/); h = '<b>' + (q ? q[1].replace('Commander ', '') : 'Signal') + '</b><span>' + (q ? q[2].replace(/^./, c => c.toUpperCase()) : s.text) + '</span>'; }
  HUD.set('radio', 'html', h);
}
function streakHud(dt) { // kills within 2.5 s of each other chain up; shown over the weapon panel, out of the fight
  if (G.kills > (HUD.kills | 0)) {
    HUD.streak = (HUD.streakT > 0 ? HUD.streak : 0) + G.kills - (HUD.kills | 0); HUD.streakT = 2.5;
    if (HUD.streak >= 3) {
      const el = $('streak'), n = HUD.streak, tier = n >= 25 ? 4 : n >= 15 ? 3 : n >= 8 ? 2 : 1;
      el.innerHTML = '<b>×' + n + '</b><span>' + ['', 'Kill streak', 'Hot streak', 'Rampage', 'Unstoppable'][tier] + '</span><i></i>';
      el.style.bottom = Math.round($('hud').getBoundingClientRect().bottom - $('wpn').getBoundingClientRect().top + 6) + 'px'; // the panel's height changes with the gun, injuries and the window: sit on its real top edge
      el.className = 't' + tier; void el.offsetWidth; el.classList.add('pop');
    }
  }
  HUD.kills = G.kills;
  if (HUD.streakT > 0) { HUD.streakT -= dt; if (HUD.streakT <= 0) $('streak').classList.remove('pop'); }
}

/* ---------- right column: planet block and objective cards ---------- */
const AL_FLASK = '<svg viewBox="0 0 48 48">' + OBJ_ICON.samples + '</svg>';
function missionHud(dt) {
  const w = G.world, lim = missionLimit(), left = Math.max(0, lim - (G.clock || 0)), c = G.carried, last = G.departed || G.lives === 0; // destroyer countdown (shorter on Blitz and Eradication maps)
  HUD.set('mission', 'html', '<p><b>' + w.name + '</b><span class="' + (G.departed || left < 60 ? 'late' : left < 300 ? 'soon' : '') + '">' + (left < 300 || G.departed ? '<small>' + (G.departed ? 'Destroyer' : 'Departs') + '</small>' : AL_CLOCK) + (G.departed ? 'GONE' : fmtTime(Math.ceil(left))) + '</span></p>' +
    '<i class="tbar"><u style="width:' + (left / lim * 100).toFixed(0) + '%"></u></i>' +
    '<p><em>' + SKULL + G.kills + '</em>' + (G.lives != null ? '<em class="' + (last ? 'bad' : G.lives === 1 ? 'few' : '') + '"><svg viewBox="0 0 48 48">' + ICON.reinforce + '</svg>' + (last ? 'LAST' : G.lives) + '</em>' : '') +
    (c.c + c.r ? '<em class="sam">' + AL_FLASK + c.c + (c.r ? '<u>+' + c.r + '</u>' : '') + '</em>' : '') +
    '<i class="fac" style="color:' + facInfo(w.faction).col + '">' + facInfo(w.faction).short + '</i></p>');
  // cards: every card(...) call lands in L with the group it belongs to; layout decides which one is the task now
  const L = []; let grp = 'main';
  const card = (cls, text, cnt, sub, f) => { const pips = /^<span class="opips">/.test(sub || ''); L.push({ grp, cls, text, cnt: cnt == null ? '' : String(cnt), sub: pips ? '' : sub || '', pips: pips ? sub.replace(/^<span class="opips">|<\/span>$/g, '') : '', f }); return ' '; }; // truthy: callers test whether a card was drawn
  const pips = (n, of) => { let h = '<span class="opips">'; for (let i = 0; i < of; i++) h += '<i' + (i < n ? ' class="on"' : '') + '></i>'; return h + '</span>'; };
  const need = nestNeed(w), nl = nestsToGo(); let now = 'main';
  if (G.arcade) Arcade.cards(card);
  if (G.arcade && G.arcade.prep > 0) { /* the pad link replaces campaign objectives */ }
  else if (G.phase === 'obj') {
    mainCards(card, pips);
    grp = 'nest'; { const of = need || w.nests.length, gone = Math.min(of, w.nests.length - nestsLeft()); if (of) card('o' + (gone >= of ? ' ok' : '') + (need ? '' : ' opt'), 'DESTROY ' + nestWord(w, 2).toUpperCase(), gone + '/' + of, of <= 8 ? pips(gone, of) : ''); }
    if (w.main === 'blitz' || mainDone()) now = 'nest';
    grp = 'opt';
    if (w.optional === 'tower') card('o opt' + (G.optDone ? ' ok' : ''), 'SPORE TOWER', '', G.optDone ? '' : 'Jams stratagems nearby');
    else if (w.blackbox) card('y opt' + (G.optDone ? ' ok' : w.blackbox.carried ? ' act' : ''), 'BLACK BOX', '', G.optDone ? '' : w.blackbox.carried ? 'Carry it to the landing pad' : 'Find it and carry it to the pad');
    else extraOptCard(card);
    roostCard(card); coloCard(card); marshalCard(card); // 04i, 04o
    grp = 'poi'; poiCard(card); // 06d: shell carry, mast, wreck
    mxText('cards', w, card, pips, ['poi', 'event', 'core']); // 06f: sites, events
  } else if (G.result === 'win') card('y ok', 'EXTRACTED', '');
  else exCards(card); // 06g-exits: each way out has its own
  grp = 'cond';
  if (G.sampleDrops.length) { const s = alertNearest(G.sampleDrops); let n = 0; for (const o of G.sampleDrops) n += o.c + o.r; card('g act', 'SAMPLES DROPPED', n, 'Pick them up · ' + Math.round(alertDist(s.x, s.y) / 5) * 5 + ' m'); }
  if (G.hz) { const hz = HAZARDS[G.hz.k], told = G.hz.k === 'acidrain' && AL.strip && AL.strip.f != null && /^Acid/.test(AL.strip.t), hx = told ? { act: false, t: '' } : typeof hazardNote === 'function' ? hazardNote(G.hz) : null, act = hx ? hx.act : G.hz.on > 0 || G.hz.quake > 0 || G.hz.warned, hn = hx ? hx.t : G.hz.on > 0 ? 'Storm: ' + Math.ceil(G.hz.on) + ' s' : G.hz.quake > 0 ? 'Quake!' : act ? 'In ' + Math.max(1, Math.ceil(G.hz.t)) + ' s' : ''; card('hz' + (act ? ' act' : ''), hz.name.toUpperCase(), '', hn); } // acid rain, fire whirls, geysers: hazardNote (06e)
  frontCard(card);
  envCard(card); // time of day and weather (08b-daynight)
  // the task now, with what to do in a few words (refreshed 4 times a second)
  if ((AL.near.t -= dt) <= 0 || AL.near.k !== now + G.phase) { AL.near.t = 0.25; AL.near.k = now + G.phase; AL.near.v = alertTask(); }
  const head = L.find(o => o.grp === now && !/\b(ok|sub|op)\b/.test(o.cls)), T = AL.near.v;
  if (head) {
    head.sub = head.sub.replace(' · <span class="code">', ' <span class="code">'); head.cls += ' now'; head.cls = head.cls.replace(' act', '');
    if (!G.arcade && !G.tut) { if (G.phase !== 'obj') { if (!G.shuttle && G.extractT < 0) head.cnt = T.d + ' m'; } else if (T.k === (now === 'nest' ? 'nest' : 'main') && (!head.sub || w.main === 'cells')) head.sub = T.line; }
  }
  const score = o => o.cls.includes(' now') ? 0 : o.grp === now && /\bsub\b/.test(o.cls) ? 1 : /\bact\b/.test(o.cls) ? 2 : /\bok\b/.test(o.cls) ? 6 : o.grp === 'main' ? 3 : o.grp === 'cond' ? /\b(hz|env)\b/.test(o.cls) ? 7 : 5 : /\bopt\b/.test(o.cls) ? 5 : 4;
  L.forEach((o, i) => { o.s = score(o) * 100 + i; }); L.sort((a, b) => a.s - b.s);
  setCards(L);
}
/* cards are kept as elements, matched by title, and only the parts that changed are touched: a ticking timer never restarts a card's
   entry animation and bars can glide. The pause screen reads these elements (pauseObjHtml): direct children svg, span, b, small, q > u. */
function setCards(L) {
  const sig = L.map(o => o.cls + '|' + o.text + '|' + o.cnt + '|' + o.sub + '|' + o.pips + '|' + (o.f == null ? '' : o.f.toFixed(3))).join('\n');
  if (sig === cardsHtml) return;
  cardsHtml = sig;
  const box = $('objectives'), old = new Map(); for (const el of box.children) old.set(el._key, el);
  const part = (el, name, tag, html, cls) => {
    const v = el._p; if (v[name] === html) return; v[name] = html;
    let n = el._e[name];
    if (!html) { if (n) { n.remove(); el._e[name] = null; } return; }
    if (!n) { n = document.createElement(tag); if (cls) n.className = cls; el._e[name] = n; el.appendChild(n); }
    n.innerHTML = html;
  };
  let at = box.firstChild;
  for (const o of L) {
    let el = old.get(o.text);
    if (el) old.delete(o.text); else { el = document.createElement('div'); el._key = o.text; el._p = {}; el._e = {}; el.innerHTML = objIcon(ocIcon(o.cls, o.text)) + '<span>' + o.text + '</span>'; }
    if (o.grp === 'cond' && /\benv\b/.test(o.cls)) { const k = envIconKey(); if (el._ic !== k) { if (el._ic) el.firstChild.outerHTML = objIcon(k); el._ic = k; } }
    const cls = 'oc ' + o.cls; if (el.className !== cls) el.className = cls;
    part(el, 'b', 'b', /\bok\b/.test(o.cls) ? '✔' : promptText(o.cnt)); part(el, 'small', 'small', promptText(o.sub)); part(el, 'pips', 'div', o.pips, 'opips'); part(el, 'q', 'q', o.f != null ? '<u></u>' : '');
    if (o.f != null) { const wd = (clamp(o.f, 0, 1) * 100).toFixed(1) + '%', u = el._e.q.firstChild; if (u.style.width !== wd) u.style.width = wd; }
    if (at === el) at = at.nextSibling; else box.insertBefore(el, at);
  }
  for (const el of old.values()) el.remove();
}

/* ---------- once per frame, from updateHUD ---------- */
function alertsHud(dt) {
  streakHud(dt);
  alertWatch();
  drawStrip();
  alertMoments(dt);
  missionHud(dt);
  drawFeed();
  const camp = G.world.camp, low = bossBarOf() || (camp && camp.st === 'on'); // a boss or kill bar sits under the compass
  HUD.set('alertLane', 'cls', (low ? 'low' : '') + (G.intro ? ' intro' : ''));
  HUD.set('bark', 'text', G.bark && G.bark.t > 0 && !HUD_RADIO() ? '\u201C' + G.bark.text + '\u201D' : '');
}
const HUD_RADIO = () => (G.msgs || []).some(m => m.on && m.kind === 'story');
{ // the two lanes
  const hud = $('hud'), top = document.createElement('div'), low = document.createElement('div'), banner = document.createElement('div'), radio = document.createElement('div');
  top.id = 'alertLane'; low.id = 'soldierLane'; banner.id = 'banner'; banner.className = 'out'; radio.id = 'radio';
  $('msg').setAttribute('aria-live', 'polite');
  top.append($('center'), banner, $('msg')); low.append(radio, $('bark'), $('threatNote'));
  hud.append(top, low);
}
