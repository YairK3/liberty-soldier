/* ===================== mission plan and mission modules =====================
   CAMP_PLAN says what each of the 12 missions of a sector is about: main objective, side objective, how many nests must go,
   which extraction it ends on, how the pressure is paced. genObjectives reads it through mainFor() and planFor().
   MX is the registry every newer objective, side objective, site, event and extraction plugs into, so a new one is one file
   and one mxAdd() call instead of an edit in ten places. docs/mission-modules.md has the contract and an example.

   A module: mxAdd({ id, kind: 'main' | 'opt' | 'poi' | 'event' | 'exit' | 'core', on(w), ...hooks }). A hook runs only while on(w) is
   true ('main' defaults to w.main === id, 'opt' to w.optional === id, 'core' to always). Hooks, all optional:
     fac                        'main': ['bugs'], ['tithe'] or both: the enemies it works with (left out = any)
     gen(w, level, c)           place it; 'main': c = { rnd, clear(x, y, pad), around(x, y, lo, hi, pad), slots }; 'opt': also spot(minStart, pad);
                                the rest: c = { rnd, clear, spot(minStart, pad, gap) or null }, and gen decides itself whether this map gets one
     keep(w)                    [[x, y, r], ...] ground nothing else may use: terrain, scenery, cliffs, craters, sites, call-ins
     solid(w)                   [[x, y, r], ...] solid right now: soldier, enemies, paths, pickups
     room(w)                    how many waiting enemies start() places: the nests and patrols leave that many places under the idle cap
     start(w)                   mission start: reset ALL runtime state here (a retry reuses nothing)
     update(w, dt, alive)       every frame of a mission, both phases (check G.phase yourself)
     done(w), done3(w), win(w)  'main': finished?; progress 0..3; debug: finish it now
     interact(w, p)             E pressed; true = used
     carried(w)                 the thing in the soldier's hands, or null (it needs .carried, .x, .y, .cool, .dropped)
     carryUse(w, p)             E pressed with full hands, before the thing is put down; true = used
     bullet(w, b), blast(w, x, y, r, dmg)  a non-enemy round at (b.x, b.y): true = stopped; any explosion
     foeBullet(w, b)            an enemy round: true = stopped
     kill(w, a)                 an enemy died
     jam(w, p)                  why call-ins are down for the soldier now (a short sentence), or nothing
     busy(w)                    true during an active defence of yours: no surprise event starts or runs down its clock (06g-events)
     cards(w, card, pips), short(w), stat(w), brief(w, objRow), icon(cls, text)   HUD cards, map header, pause tile [label, value], briefing tile, OBJ_ICON key
     points(w, out)             map marks: out.push([x, y, colour, name, priority 1-3, tag]); 2 and up = part of the main objective, unless the tag is 'opt' or 'event'
     next(w, p)                 'main': the one place to go now: navStep(kind, icon, [places that would do]) (09c-markers), or null for nowhere
     mini(w, c, k, pulse), tactical(w, c, ox, oy, k, pulse)   extra drawing on the two maps, no words
     draw(w, vis), air(w, vis), marks(w), lights(w, L, E)   world under units (use v25Put for anything standing), over units, screen space, light and glow map; no words, rings or bars: 09a-clean
     sky(w, vis)                high in the air: over the rocks too
     sheets(w, L)               2.5D: push the p25 sheet names it needs
     callin(w, b)               a landed beacon whose stratagem kind is the module's own (b = { c, x, y, ang }); true = handled
     shot(w)                    'main': zoom floor for a big moment (1 = nothing); in 2.5D first call dirSee(x, y, top, r) for what must be in the picture
     bot(w, p)                  tests/playtest.mjs: { x, y, why, tight?, keep?, use? } or null; use: true = press E there (and type the code) */
const MX = { all: [], by: {}, siege: [], keepW: null, keepL: null };
function mxAdd(m) {
  if (MX.by[m.id]) throw new Error('mission module twice: ' + m.id);
  if (!m.on) m.on = m.kind === 'main' ? w => w.main === m.id : m.kind === 'opt' ? w => w.optional === m.id : m.kind === 'core' ? () => true : w => !!w[m.id];
  MX.all.push(m); MX.by[m.id] = m;
  return m;
}
const mxMain = w => { const m = MX.by[w.main]; return m && m.kind === 'main' ? m : null; };
/* sites, events and extractions place themselves after the objectives and the old points of interest (genWorld) */
function mxGen(w, level) {
  const clear = (x, y, pad) => !arenaIn(w, x, y, pad + 100) && x > 240 && y > 240 && x < w.W - 240 && y < w.H - 240 && !w.rocks.some(r => d2(x, y, r.x, r.y) < (r.r + pad) ** 2) &&
    ![...w.pools, ...w.maws].some(q => d2(x, y, q.x, q.y) < (q.r + pad) ** 2) && !w.props.some(o => d2(x, y, o.x, o.y) < (pad + 60) ** 2);
  const E = w.evac, fixed = [w.start, w.extract, w.tower, w.blackbox, w.gen, w.den, w.clutch, w.post, w.roost, w.heart, w.camp, E, E && E.pad]
    .concat(w.terminals, w.cells || [], w.sabotage ? w.sabotage.nodes : [], w.nests, w.pois || []).filter(Boolean);
  MX.all.forEach((m, i) => {
    if (!m.gen || m.kind === 'main' || m.kind === 'opt') return;
    let h = 7; for (const ch of m.id) h = (h * 31 + ch.charCodeAt(0)) | 0;
    const rnd = mulberry32((level * 7919) ^ h);
    /* a clear spot at least `gap` from everything placed so far and minStart from the landing zone, or null */
    const spot = (minStart, pad, gap = 420) => {
      const keys = fixed.concat(mxKeep(w).map(q => ({ x: q[0], y: q[1] })));
      for (let k = 0; k < 900; k++) {
        const f = k < 400 ? 1 : k < 650 ? 0.75 : 0.55, x = 300 + rnd() * (w.W - 600), y = 300 + rnd() * (w.H - 600);
        if (d2(x, y, w.start.x, w.start.y) < (minStart * f) ** 2 || keys.some(q => d2(x, y, q.x, q.y) < (gap * f) ** 2) || !clear(x, y, pad)) continue;
        return { x, y };
      }
      return null;
    };
    m.gen(w, level, { rnd, clear, spot });
  });
}
/* run a hook of every active module; the first truthy result wins when `any` */
function mxAny(hook, w, a, b, c, d) { for (const m of MX.all) if (m[hook] && m.on(w)) { const r = m[hook](w, a, b, c, d); if (r) return r; } return null; }
function mxRun(hook, w, a, b, c, d, e, f) { for (const m of MX.all) if (m[hook] && m.on(w)) m[hook](w, a, b, c, d, e, f); }
function mxText(hook, w, a, b, kinds) { let h = ''; for (const m of MX.all) if (m[hook] && (!kinds || kinds.includes(m.kind)) && m.on(w)) h += m[hook](w, a, b) || ''; return h; }
function mxKeep(w) { const out = []; for (const m of MX.all) if (m.keep && m.on(w)) out.push(...m.keep(w)); return out; }
function mxSolid(w) { const out = []; for (const m of MX.all) if (m.solid && m.on(w)) out.push(...m.solid(w)); return out; }
function mxRoom(w) { let n = 0; for (const m of MX.all) if (m.room && m.on(w)) n += m.room(w); return n; }
function mxIcon(cls, text) { for (const m of MX.all) if (m.icon && m.on(G.world)) { const k = m.icon(cls, text); if (k) return k; } return null; }

/* ---------- the twelve missions ---------- */
/* title = the name on the briefing; hook = one line on what makes it different; main / opt = objective ids; nests = how many must be
   destroyed (99 = all, 0 = none, they are optional); exit = extraction id (MX kind 'exit'; 'heron' = the plain one);
   pace = pacing profile (06g-pacing); events = ids the event director may pick, in order of taste (06g-events).
   An id with no module yet falls back to the old rotation, so a plan line can land before its objective does. */
const CAMP_PLAN = [
  { title: 'First Signal', hook: 'Wake three uplinks and get out alive', main: 'uplink', opt: 'blackbox', nests: 99, exit: 'heron', pace: 'calm' },
  { title: 'Night Lifters', hook: 'Walk twenty colonists out under meteor fire', main: 'evac', opt: 'bounty', nests: 2, exit: 'waveoff', pace: 'hunted' },
  { title: 'Cold Heart', hook: 'Put a charge on the brood heart and run', main: 'demo', opt: 'choir', nests: 3, exit: 'burn', pace: 'swarm' },
  { title: 'The Long Haul', hook: 'Bring a crawling hauler across the map', main: 'convoy', opt: 'triangle', nests: 2, exit: 'flak', pace: 'ambush' },
  { title: 'The Cantor', hook: 'Track a giant by its song and kill it', main: 'alpha', opt: 'hoard', nests: 3, exit: 'wounded', pace: 'hunt' },
  { title: 'Black Ledger', hook: 'Rob the Tithe, then outrun everything it owns', main: 'heist', opt: 'depot', nests: 0, exit: 'heron', pace: 'stealth' },
  { title: 'Dead Circuit', hook: 'Cut the grid unseen, or hold the hub loud', main: 'sabotage', opt: 'bounty', nests: 2, exit: 'waveoff', pace: 'stealth' },
  { title: 'The Old Voice', hook: 'Carry three Warden cores through a war', main: 'cells', opt: 'captives', nests: 2, exit: 'flak', pace: 'swarm' },
  { title: 'Deep Bore', hook: 'Keep a drill alive all the way down', main: 'drill', opt: 'triangle', nests: 2, exit: 'laststand', pace: 'siege' },
  { title: 'Sky Hammer', hook: 'Take a cannon and shoot a ship out of the sky', main: 'skygun', opt: 'depot', nests: 2, exit: 'wounded', pace: 'war' },
  { title: 'Diapason', hook: 'Kill what sings under the ground', main: 'boss', opt: null, nests: 0, exit: 'burn', pace: 'boss' },
  { title: 'Escheat', hook: 'Bring down the walking foundry', main: 'boss', opt: null, nests: 0, exit: 'heron', pace: 'boss' },
];
const NEW_MAINS = { bugs: ['drill', 'convoy'], tithe: ['convoy', 'heist', 'skygun'], coda: [] };
/* the plan line of a level: sector 1 follows it exactly; later sectors keep the old rotation (with the newer objectives mixed in)
   and only borrow the pacing and the nest count that suit their main objective */
function planFor(level) {
  if (level >= 1 && level <= CAMP_PLAN.length) return CAMP_PLAN[level - 1];
  const m = mainFor(level);
  return CAMP_PLAN.find(q => q.main === m && (m !== 'boss' || q === CAMP_PLAN[(level - 1) % 12])) || CAMP_PLAN[0];
}
/* the main objective the plan wants, or null (then 06b's rotation decides) */
function planMain(level) {
  const ok = (id, f) => { // known, and made for this enemy
    const m = MX.by[id], fac = m ? m.fac : { alpha: ['bugs'], demo: ['bugs'], evac: ['bugs', 'tithe'] }[id];
    return !!id && (MAINS.includes(id) || id === 'sabotage' || !!(m && m.kind === 'main')) && (!fac || fac.includes(f));
  };
  if (level <= CAMP_PLAN.length) { const id = CAMP_PLAN[level - 1].main; return id !== 'boss' && ok(id, factionFor(level)) ? id : null; }
  const pick = L => { const r = mulberry32((L * 24593) ^ 0x71a9), pool = (NEW_MAINS[factionFor(L)] || []).filter(id => ok(id, factionFor(L))); return r() > 0.28 || !pool.length ? null : pool[(r() * pool.length) | 0]; };
  const id = pick(level); return level % 7 && id !== pick(level - 1) ? id : null;
}
/* the plan's own words for a mission, only in the first sector (later ones have no names) */
function planName(level) { return !G.daily && !G.elite && !G.arcade && CAMP_PLAN[level - 1] || null; }
function planTitleHtml() { const q = planName(G.level); return q ? '<div class="br-title"><b>' + q.title + '</b><span>' + q.hook + '</span></div>' : ''; }
/* how many nests still have to go before extraction opens */
function nestNeed(w) { return w.nestFree ? 0 : Math.min(w.nests.length, w.nestNeed == null ? 99 : w.nestNeed); }
function nestsToGo() { const w = G.world; return Math.max(0, nestNeed(w) - (w.nests.length - nestsLeft())); }

/* ---------- sieges: enemies that go for a thing instead of the soldier ----------
   target T = { x, y, r, hp, max, dead, hurt(dmg, a) }. siegeSend(T, enemies) or siegePull(T, R, n) hand it attackers. They turn on the
   soldier when he gets in their face and go back to T when he leaves. Flyers and tunnellers never siege. */
const SIEGE = { x: 0, y: 0, s: 0 };
function siegeSend(T, list) { let n = 0; for (const a of list) if (a && a.hp > 0 && !a.d.fly && !a.d.under && !a.d.sp && !a.colo && !a.alpha && !a.tut && !a.big) { a.siege = T; a.rally = a.prey = null; n++; } return n; }
function siegePull(T, R, max) { // idle, rallied and hunting enemies within R of T, nearest first, until `max` are on it
  let on = 0; const free = [];
  for (const a of G.aliens) {
    if (a.hp <= 0 || a.emerge > 0) continue;
    if (a.siege === T) { on++; continue; }
    if (a.siege || a.prey || a.lure || a.calling > 0 || (a.state | 0) || (!a.aggro && !a.rally)) continue;
    const d = d2(a.x, a.y, T.x, T.y); if (d < R * R && d < d2(a.x, a.y, G.player.x, G.player.y)) free.push([d, a]);
  }
  free.sort((p, q) => p[0] - q[0]);
  return on + siegeSend(T, free.slice(0, Math.max(0, max - on)).map(q => q[1]));
}
const siegeRange = a => ({ spitter: 300, bailiff: 300, spewer: 420, levy: 440, assessor: 260 })[a.type] || 0;
/* from updateAliens: writes SIEGE and returns true while the unit is busy with its target */
function siegeMove(a, dt) {
  const T = a.siege, p = G.player;
  if (!T || T.dead || T.hp <= 0 || G.result != null) { a.siege = null; return false; }
  a.siegeRest = Math.max(0, (a.siegeRest || 0) - dt);
  if (a.siegeRest > 0) return false;
  if (!p.dead && p.dropT <= 0 && d2(a.x, a.y, p.x, p.y) < (a.r + 85) ** 2) { a.siegeRest = 3; a.aggro = true; return false; }
  const dx = T.x - a.x, dy = T.y - a.y, d = Math.hypot(dx, dy) || 1, keep = siegeRange(a), heavy = tdHeavy(a);
  a.state = 0;
  if (heavy) heavyTurn(a, dx, dy, dt, HEAVY_TURN * 1.5); else a.ang += angDiff(a.ang, Math.atan2(dy, dx)) * Math.min(1, dt * 8);
  SIEGE.x = dx / d; SIEGE.y = dy / d; SIEGE.s = a.d.speed * G.diff.speed;
  if (keep && d < keep + T.r && lineOfSight(a.x, a.y, T.x, T.y)) {
    SIEGE.s = 0;
    if (a.atkT <= 0) {
      a.atkT = Math.max(1.4, a.d.atk) * rand(0.85, 1.15);
      const an = Math.atan2(dy, dx), mach = a.d.mach;
      fireBullet(a.x + Math.cos(an) * a.r * 1.3, a.y + Math.sin(an) * a.r * 1.3, an, mach ? 560 : 380, a.d.dmg, 1, 1.8, null, mach ? BOLT_COL : '#c8ff3a');
      AU.play(mach ? 'bolt' : 'acid', 0, a.x, a.y);
    }
  } else if (!keep && d < a.r + T.r + 8) {
    SIEGE.s = 0;
    if (a.atkT <= 0) { a.atkT = a.d.atk; T.hurt(a.d.dmg * G.diff.dmg, a); burst(a.x + dx / d * a.r, a.y + dy / d * a.r, 4, '#ffb060', 70, 0.3, 2); }
  }
  return true;
}
/* an enemy round that flies into a siege target hurts it (updateBullets) */
function siegeBullet(b) {
  for (const T of MX.siege) if (!T.dead && T.hp > 0 && d2(b.x, b.y, T.x, T.y) < T.r * T.r) { T.hurt(b.dmg, null); burst(b.x, b.y, 5, '#ffb060', 80, 0.3, 2); return true; }
  return false;
}

/* ---------- runtime glue (called from the shared files) ---------- */
function mxStart(w) {
  MX.siege.length = 0; // a module pushes its siege target here in start()
  mxRun('start', w);
}
function mxUpdate(w, dt, alive) {
  mxRun('update', w, dt, alive);
  for (const q of mxSolid(w)) if (d2(q[0], q[1], G.player.x, G.player.y) < 1400 * 1400) solidRing(q[0], q[1], q[2]);
}
function mxNear(o, p, r) { return d2(o.x, o.y, p.x, p.y) < r * r; }
/* the arrow-code panel for any object: give it .code, .head and .unlocked first */
function mxCode(n) { let s = ''; for (let i = 0; i < n; i++) s += 'UDLR'[(Math.random() * 4) | 0]; return s; }
function mxPanel(t) { G.termPanel = { t, input: '', err: 0 }; AU.play('beep', 0); return true; }
