// Liberty Soldier playtest bot: plays whole missions in headless Chromium, faster than real time, and prints
// a timeline (messages, deaths, objective steps) plus a summary per mission. A tuning aid, not a pass/fail test.
//
//   node tests/playtest.mjs [level ...] [--diff=1] [--runs=1] [--tough=1] [--faction=tithe] [--shots=dir] [--d25] [--view=25d]
//                           [--seed=n] [--quiet] [--why] [--json] [--main=blitz] [--loadout=a,b,c,d,e] [--classic] [--root=dir]
//
// --d25 plays with real height (cliffs, ramps, trenches: js/04j-height.js); --seed fixes Math.random; --quiet prints summaries only,
// --exit=id plays another ending (06g-exits), --skip jumps straight to it from the farthest objective spot.
// --pause=n: walk instead of sprint and stand still n s before each new job, closer to a person (with --classic);
// --nopace = without the pacing director (06g-pacing), for before and after;
// --pace adds one JSON line per run with the threat curve (enemies hunting, once a second),
// longest lull and peak and the damage taken (docs/missions-pacing.md).
// --why logs every stuck unit. --tough scales damage to the soldier. --json prints one "JSON {...}" line per run (result, clock,
// deaths and causes, stratagems thrown, stuck units, anomalies, seconds). --main=blitz|erad|sabotage|... forces the main objective.
//
// The bot (tests/playbot.js) plays every main objective, Blitz, Eradication and both final bosses: it finds its way on a grid,
// steps or dives out of telegraphed attacks and its own strikes, types stratagem codes and throws the beacons at crowds, heavies,
// holes and boss weak points, calls support weapons and resupply and picks them up, and picks the gun that pierces its target.
// Awake bosses are fought by the simulated player of tools/boss/player.js (--skill=novice|average|good).
// One shortcut: standing on a bug hole without a grenade seals it.
// --root=dir plays the game of another checkout with this bot.
// --classic plays with the old bot instead (walks, shoots the nearest bug, no strikes or dives; also refills a dry gun), so
// numbers from before December 28 2026 can be compared.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { cantorPlayer } from '../tools/boss/cantor-sim.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = (process.argv.find(a => a.startsWith('--root=')) || '').slice(7) || join(HERE, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ogg': 'audio/ogg', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg' };
const server = createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  if (p.includes('..')) { res.writeHead(403).end(); return; }
  if (p === '' || p.endsWith('/')) p += 'index.html';
  let body; try { body = await readFile(join(ROOT, p)); } catch { res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }).end(body);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL_GAME = `http://127.0.0.1:${server.address().port}/`;

const args = process.argv.slice(2), opt = k => (args.find(a => a.startsWith('--' + k + '=')) || '').split('=')[1];
const levels = args.filter(a => /^\d+$/.test(a)).map(Number);
const TOUGH = +(opt('tough') || 1), DIFF = +(opt('diff') || 1), RUNS = +(opt('runs') || 1), SHOTS = opt('shots'), FACTION = opt('faction');
const D25 = args.includes('--d25'), CLASSIC = args.includes('--classic'), JSONL = args.includes('--json'), MAIN = opt('main'), SEED = opt('seed'), QUIET = args.includes('--quiet');
if (SHOTS) await mkdir(SHOTS, { recursive: true });
const browser = await chromium.launch();

/* everything below runs inside the page */
function stopLoop() { window.requestAnimationFrame = () => 0; } // no real-time loop: the bot steps the game itself
function installBot(CLASSIC) {
  {
    window.requestAnimationFrame = () => 0;
    const _hc = window.hurtCol; window.hurtCol = function (c, dmg, src) { const was = c.st; const r = _hc.apply(this, arguments); if (was === 'run' && c.st === 'dead') BOT.log.push([+(G.clock || 0).toFixed(1), '  (colonist died: ' + src + ', blast ' + (G.blastSrc || '-') + ')']); return r; };
    const _cb = window.chargeBlast; window.chargeBlast = function (C) { const n0 = G.aliens.filter(a => a.hp > 0).length, lured = G.aliens.filter(a => a.lure && a.hp > 0).length; const r = _cb.apply(this, arguments); BOT.log.push([+(G.clock || 0).toFixed(1), '  (charge blast: ' + (n0 - G.aliens.filter(a => a.hp > 0).length) + ' killed, ' + lured + ' lured)']); return r; };
    const B = window.BOT = { log: [], t: 0, stuck: 0, lastX: 0, lastY: 0, side: 0, sideT: 0, refills: 0, seals: 0, deaths: 0, stage: '', stageT: {}, aggroPeak: 0, aggroSum: 0, n: 0, fight: 0,
      nav: {}, watch: new Map(), watchT: 0, seen: 0, stuckN: 0, stuckBy: {}, buried: 0, buriedMe: 0 };
    const _msg = window.msg;
    window.msg = function (t, c) { B.log.push([+(G.clock || 0).toFixed(1), String(t)]); return _msg.apply(this, arguments); };
    const toScreen = (x, y) => ({ x: w2sx(x), y: w2sy(y, groundZ(x, y) + V25.AIM_Z) }); // what a player would click on, in either view
    function step(dt) {
      if (G.stop > 0) G.stop -= dt;
      G.t += dt; updateZoom(dt);
      if (G.state !== 'play') return;
      buildAlienGrid(); updatePlayer(dt); updateAliens(dt); buildAlienGrid(); updateBullets(dt); updateCallins(dt); updateEffects(dt); updateMission(dt); updateHUD(dt);
      const p = G.player, m = screenToWorld(mouse.sx, mouse.sy), k = 1 - Math.exp(-dt * 6);
      G.cam.x = lerp(G.cam.x, p.x + (m.x - p.x) * 0.18, k); G.cam.y = lerp(G.cam.y, p.y + (m.y - p.y) * 0.18, k); G.cam.z = groundZ(p.x, p.y);
    }
    function typeCode(code) { for (const ch of code) termArrow(ch); }
    function callStrat(id, x, y) { // type a stratagem code and throw the beacon at (x, y)
      const c = CALLIN_BY_ID[id]; if (!c || !callinReady(c)) return false;
      openMenu(); for (const ch of c.code) menuArrow(ch);
      if (!G.menu.ready) { closeMenu && closeMenu(); return false; }
      const s = toScreen(x, y); mouse.sx = s.x; mouse.sy = s.y; throwBeacon(); mouse.consumed = false; if (G.menu.ready) { cancelReady(); return false; } return true;
    }
    function target() { // where the bot wants to go, and what it wants to do there
      const w = G.world, p = G.player;
      if (G.phase === 'exfil') {
        const e = w.extract, X = typeof exBot === 'function' && exBot(w, p); if (X) return X; // 06g: endings that ask for more than holding
        if (G.shuttle && G.shuttle.state === 'wait') return { x: e.x - 79, y: e.y, why: 'board', tight: true };
        if (G.extractT < 0 && !G.shuttle) return { x: e.term.x, y: e.term.y, why: 'call', tight: true };
        return { x: e.x, y: e.y + 60, why: 'hold' };
      }
      const main = mainTarget(w, p); if (main) return main;
      if (typeof nestsToGo === 'function' ? !nestsToGo() : w.nestFree) return { x: w.extract.x, y: w.extract.y, why: 'wait' };
      let best = null, bd = 1e18; // then the nests, as many as the mission asks for
      for (const n of w.nests) if (!n.dead) for (const h of n.holes) if (!h.dead) { const d = d2(p.x, p.y, h.x, h.y); if (d < bd) { bd = d; best = { x: h.x, y: h.y, why: 'nest', n, h, tight: true }; } }
      return best || { x: w.extract.x, y: w.extract.y, why: 'wait' };
    }
    function mainTarget(w, p) {
      if (mainDone()) return null;
      { const m = typeof mxMain === 'function' && mxMain(w); if (m) return m.bot ? m.bot(w, p) : null; } // 06f: a mission module brings its own
      if (w.main === 'uplink') {
        let best = null, bd = 1e18;
        for (const t of w.terminals) if (!t.done) { const d = d2(p.x, p.y, t.x, t.y); if (t.unlocked && t.inside) return { x: t.x, y: t.y, why: 'upload' }; if (d < bd) { bd = d; best = { x: t.x, y: t.y, why: 'uplink', t, tight: true }; } }
        return best;
      }
      if (w.main === 'cells') {
        const g = w.gen, held = carrying();
        if (held && held !== w.blackbox) return { x: g.x, y: g.y, why: 'deliver', tight: true };
        if (g.cells >= 3) return { x: g.x, y: g.y, why: 'spin' };
        let best = null, bd = 1e18; for (const c of w.cells) if (!c.delivered) { const d = d2(p.x, p.y, c.x, c.y); if (d < bd) { bd = d; best = { x: c.x, y: c.y, why: 'core', tight: true }; } }
        return best;
      }
      if (w.main === 'alpha') {
        const a = G.alpha;
        if (G.alphaSeen && a) return { x: a.x, y: a.y, why: 'cantor', keep: 220 };
        if (G.alphaPing) return { x: G.alphaPing.x, y: G.alphaPing.y, why: 'ping' };
        return { x: w.den.x, y: w.den.y, why: 'den' };
      }
      if (w.main === 'evac') {
        const E = w.evac;
        if (!E.unlocked) return { x: E.con.x, y: E.con.y + 10, why: 'console', tight: true };
        const run = E.cols.filter(c => c.st === 'run');
        if (run.length) { let sx = 0, sy = 0; for (const c of run) { sx += c.x; sy += c.y; } return { x: sx / run.length, y: sy / run.length, why: 'escort', keep: 60 }; }
        if (E.left > 0) return { x: E.path[0].x, y: E.path[0].y, why: 'door' };
        const m = E.path[E.path.length > 2 ? 1 : 0]; return { x: (m.x + E.pad.x) / 2, y: (m.y + E.pad.y) / 2, why: 'guard' };
      }
      if (w.main === 'demo') {
        const H = w.heart, C = G.charge;
        if (C && C.armed) { const dx = p.x - C.x, dy = p.y - C.y, l = Math.hypot(dx, dy) || 1; return { x: C.x + dx / l * (SUNDER_R + 200), y: C.y + dy / l * (SUNDER_R + 200), why: 'flee', run: true }; }
        if (C && !C.unlocked) return { x: C.x, y: C.y, why: 'arm', tight: true, C };
        return { x: H.x, y: H.y, why: 'heart', keep: 200 };
      }
      if (w.main === 'sabotage') { // both fuses unseen; the loud way (the hub) after being caught there for a while
        const s = w.sabotage, h = s.hub;
        if (s.active) return { x: h.x, y: h.y, why: 'hub', keep: 60 };
        if ((B.caught || 0) > 40) return { x: h.x, y: h.y, why: 'override', tight: true, t: h };
        let best = null, bd = 1e18; for (const o of s.nodes) if (!o.hub && !o.done) { const d = d2(p.x, p.y, o.x, o.y); if (d < bd) { bd = d; best = { x: o.x, y: o.y, why: 'fuse', tight: true, quiet: true, t: o }; } }
        return best;
      }
      if (w.main === 'boss') { const b = G.colossi.find(o => !o.dead); return b ? { x: b.x, y: b.y, why: 'boss', keep: 300 } : null; }
      if (w.main === 'erad') return { x: w.camp.x, y: w.camp.y, why: 'camp', keep: 50 };
      return null;
    }
    function act(T, d, dt) { // what E and the terminal codes do at the target
      const p = G.player, w = G.world, code = () => { interact(); if (G.termPanel) typeCode(G.termPanel.t.code); };
      if ((T.why === 'uplink' || T.why === 'console' || T.why === 'arm' || T.why === 'override') && d < 40 && !G.termPanel) code();
      if (T.why === 'fuse' && d < 130) { if (sabotageExposed(p)) B.caught = (B.caught || 0) + dt; else if (d < 45 && !G.termPanel) code(); }
      if (T.use && d < 44 && !G.termPanel) code(); // mission modules (06f): press E here
      if (T.hold && d < 30) keys.KeyE = true;
      if (T.why === 'call' && d < 40) callStrat('extract', p.x, p.y);
      if (T.why === 'heart' && d < 260 && !G.charge) callStrat('sunder', w.heart.x, w.heart.y);
    }
    /* every 4 s: how many hunting ground units went nowhere although they are out of reach of their target */
    const w25 = a => G.world.h25 ? h25Clr(a.x, a.y) | 0 : -1;
    function watchStuck() {
      const p = G.player, now = new Map(), up = !p.dead && p.dropT <= 0;
      for (const a of G.aliens) {
        if (a.hp <= 0 || a.colo || a.emerge > 0 || a.d.fly || a.d.under || a.tut) continue;
        if (G.world.h25 && !h25Over(a) && h25Cliff(a.x, a.y)) B.buried++;
        if (!a.aggro || a.calling > 0 || a.stun > 0 || !up || (a.siege && !a.siege.dead)) continue; // siege: busy with the drill, the truck or a pump, not with you
        const o = B.watch.get(a), tx = a.los || a.lastX == null ? p.x : a.lastX, ty = a.los || a.lastX == null ? p.y : a.lastY;
        const reach = a.los && { spitter: 520, spewer: 640, bailiff: 620, levy: 760, assessor: 640 }[a.type] || a.r + p.r + 30, d = Math.hypot(tx - a.x, ty - a.y);
        now.set(a, { x: a.x, y: a.y, far: d > reach });
        if (o && a.type !== 'writ' && o.far && d > reach) { B.seen++; if (Math.hypot(a.x - o.x, a.y - o.y) < 20) { B.stuckN++; const k = a.type + (a.los ? ' (sees you)' : ''); B.stuckBy[k] = (B.stuckBy[k] || 0) + 1; if (window.__why) B.log.push([+(G.clock || 0).toFixed(1), '  (stuck: ' + JSON.stringify([k, a.x | 0, a.y | 0, 'to', tx | 0, ty | 0, 'd', d | 0, 'state', a.state, 'stT', +a.stT?.toFixed(1), 'stag', a.stag || 0, 'nav', a.nav && [a.nav.round, a.nav.sub && [a.nav.sub.x | 0, a.nav.sub.y | 0], a.nav.path.length], 'clr', w25(a)]) + ')']); } }
      }
      if (up && G.world.h25 && h25Cliff(p.x, p.y) && !(p.jumpT > 0)) B.buriedMe++;
      B.watch = now;
    }
    function classicBot(dt) {
      const p = G.player, w = G.world;
      for (const k in keys) keys[k] = false;
      mouse.down = false;
      if (p.dead || p.dropT > 0) return;
      let T = target(); B.stage = T.why; B.stageT[T.why] = (B.stageT[T.why] || 0) + dt;
      const d = Math.hypot(T.x - p.x, T.y - p.y);
      // actions at the target
      act(T, d, dt);
      if (T.why === 'nest' && d < 70) { killHole(T.n, T.h); B.seals++; }
      if (p.hp < 45 && p.stims > 0 && p.healT <= 0) useStim();
      // combat: the nearest bug in reach it can see
      let foe = null, fd = 1e18;
      for (const a of G.aliens) {
        if (a.hp <= 0 || a.emerge > 0 || a.under || a.tut || (a.stalk && !stalkerSeen(a))) continue;
        const dd = d2(a.x, a.y, p.x, p.y); if (dd > 420 * 420) continue;
        const s = dd * (a.aggro ? 1 : 2.5) * (a.alpha ? 0.3 : 1);
        if (s < fd && lineOfSight(p.x, p.y, a.x, a.y)) { fd = s; foe = a; }
      }
      const wpn = curWeapon();
      if (wpn && wpn.ammo <= 0 && wpn.mags <= 0 && p.reloadT <= 0) { wpn.mags = wpn.def.maxMags || 3; B.refills++; }
      if (wpn && wpn.ammo <= 0 && p.reloadT <= 0) startReload();
      if (window.__pause) { // --pause=n: a person looks around before the next job: stand still n seconds whenever the kind of job changes
        const job = T.why + (T.why === 'nest' ? w.nests.indexOf(T.n) : ''); if (job !== B.job) { B.job = job; if (!/hold|board|upload|spin|flee|arm|escort|guard|deliver/.test(T.why)) B.waitT = window.__pause; }
        if (B.waitT > 0) { B.waitT -= dt; if (!T.run && d > 60) T = { x: p.x, y: p.y, why: 'look' }; }
      }
      let aimX = T.x, aimY = T.y;
      if (foe) { const lead = 0.12; aimX = foe.x + (foe.vx || 0) * lead; aimY = foe.y + (foe.vy || 0) * lead; mouse.down = !carrying() || (wpn && wpn.def.oneHand); B.fight += dt; }
      const s = toScreen(aimX, aimY); mouse.sx = s.x; mouse.sy = s.y;
      // movement: to the target, backing off a bug that's too close, sidestepping when stuck
      let mx = 0, my = 0;
      const keep = T.keep || 0;
      const via = w.h25 && typeof h25Path === 'function' ? h25Path(B.nav, p.x, p.y, p.r, T.x, T.y, dt) : null; // 2.5D: round the cliffs
      if (via && d > 40) { const l = Math.hypot(via.x - p.x, via.y - p.y) || 1; mx = (via.x - p.x) / l; my = (via.y - p.y) / l; }
      else if (d > (T.tight ? 6 : Math.max(keep, 50))) { mx = (T.x - p.x) / d; my = (T.y - p.y) / d; }
      else if (keep && d < keep * 0.7) { mx = -(T.x - p.x) / d; my = -(T.y - p.y) / d; }
      if (foe && !T.run && !T.tight) { const fx = foe.x - p.x, fy = foe.y - p.y, fl = Math.hypot(fx, fy) || 1; if (fl < 90 + foe.r) { mx -= fx / fl * 1.2; my -= fy / fl * 1.2; } }
      B.n++;
      if (B.n % 30 === 0) { const mv = Math.hypot(p.x - B.lastX, p.y - B.lastY); if ((mx || my) && mv < 25 && !p.emp && !G.termPanel) { B.side = Math.random() < 0.5 ? 1 : -1; B.sideT = 0.9; B.sides = (B.sides || 0) + 1; } B.lastX = p.x; B.lastY = p.y; }
      if (B.sideT > 0) { B.sideT -= dt; const ox = mx, oy = my; mx = -oy * B.side + ox * 0.2; my = ox * B.side + oy * 0.2; }
      if (mx > 0.3) keys.KeyD = true; if (mx < -0.3) keys.KeyA = true; if (my > 0.3) keys.KeyS = true; if (my < -0.3) keys.KeyW = true;
      if ((T.run || (!foe && d > 400 && !window.__pause)) && p.stam > 0.3 && !carrying()) keys.ShiftLeft = true;
    }
    const walk = CLASSIC ? classicBot : smartBot(B, { toScreen, target, act });
    function bot(dt) { // a giant or a mini-boss that hunts you: the boss player of tools/boss/player.js knows its attacks and fights it until one of them is down
      const p = G.player, M = G.miniBoss, C = CLASSIC ? null : (G.colossi || []).find(c => c.awake && !c.dead) || (M && M.awake && !M.dead && M.a && M.a.aggro && Math.hypot(M.x - p.x, M.y - p.y) < 640 ? M : null);
      if (!C) return walk(dt);
      B.fighter = B.fighter || installBossPlayer({ skill: window.__skill }); B.stage = 'boss fight'; B.stageT['boss fight'] = (B.stageT['boss fight'] || 0) + dt; B.fighter.step(dt, C);
    }
    window.simRun = function (sec, dt = 1 / 30) {
      const end = B.t + sec;
      while (B.t < end && G.state === 'play') {
        const wasDead = G.player.dead, hp0 = G.player.hp;
        bot(dt); step(dt); B.t += dt;
        if (!wasDead && G.player.hp < hp0) B.dmg = (B.dmg || 0) + hp0 - Math.max(0, G.player.hp);
        if (G.result == null && (G.clock | 0) > (B.sec == null ? -1 : B.sec)) { B.sec = G.clock | 0; (B.curve = B.curve || []).push(G.phase === 'obj' ? G.aggroN || 0 : -1 - (G.aggroN || 0)); }
        if ((B.watchT += dt) >= 4) { B.watchT = 0; watchStuck(); }
        if (!wasDead && G.player.dead) { B.deaths++; B.log.push([+(G.clock || 0).toFixed(1), 'DEATH (' + (G.lastHit || '?') + ', stage ' + B.stage + ')']); }
        const ag = G.aggroN || 0; B.aggroPeak = Math.max(B.aggroPeak, ag); B.aggroSum += ag * dt;
      }
      return { state: G.state, t: B.t, clock: G.clock, result: G.result, phase: G.phase, stage: B.stage };
    };
    window.simDraw = () => { draw(1 / 60); };
  }
}

/* the objective phase of a threat curve: longest stretch with nobody hunting, longest stretch with 6+ hunting (gaps up to 3 s don't end it) */
function paceSums(curve, dmg) {
  const c = curve.filter(v => v >= 0); let lull = 0, l = 0, peak = 0, k = 0, gap = 0, hot = 0;
  for (const v of c) { l = v ? 0 : l + 1; lull = Math.max(lull, l); if (v >= 6) { hot++; k += gap + 1; gap = 0; peak = Math.max(peak, k); } else if (k && ++gap > 3) k = gap = 0; }
  const bars = []; for (let i = 0; i < c.length; i += 10) bars.push(Math.round(c.slice(i, i + 10).reduce((a, b) => a + b, 0) / Math.min(10, c.length - i)));
  return { obj: c.length, dmg: Math.round(dmg), lull, peak, quiet: Math.round(100 * c.filter(v => !v).length / Math.max(1, c.length)), hot: Math.round(100 * hot / Math.max(1, c.length)), avg: +(c.reduce((a, b) => a + b, 0) / Math.max(1, c.length)).toFixed(1), bars: bars.join(' ') };
}
/* the starter loadout; on a final boss (level 11, 12, ...) what someone who got that far would bring */
const BOSS_KIT = ['precision', 'heavy', 'rocket', 'resupply', 'sentry'];
function save(level) {
  const s = { level, best: level, wins: level - 1, difficulty: DIFF, tutDone: true }, sector = Math.ceil(level / 12);
  if (sector > 1) Object.assign(s, { sector, war: { v: 2, s: sector, n: 0, p: Array.from({ length: 12 }, (_, i) => ((sector - 1) * 12 + 1 + 2 * (i % 6) + (i / 6 | 0) < level ? 100 : 0)) } }); // later campaigns: every planet before this one is won
  const kit = opt('loadout') ? opt('loadout').split(',') : !CLASSIC && [0, 11].includes(level % 12) ? BOSS_KIT : null;
  if (kit) { s.loadout = kit; s.unlocked = ['strafe', 'barrage', 'sentry', 'mg', 'resupply', 'precision', 'cluster', 'mines', ...kit]; }
  return s;
}
async function play(level, run) {
  const T0 = Date.now();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  if (!SHOTS && !args.includes('--art')) await page.route('**/*.webp', r => r.abort()); // nothing is drawn: skip ~80 MB of art (--art loads it)
  await page.addInitScript(([s, f, d25, seed, why, main]) => { if (d25) window.__25d = true; if (why) window.__why = true; if (seed != null) { let n = seed | 0; Math.random = () => { n = (Math.imul(n, 1664525) + 1013904223) | 0; return (n >>> 0) / 4294967296; }; } localStorage.clear(); localStorage.setItem('hive_drop_v1', JSON.stringify(s)); if (f) window.__faction = f; window.__main = main; }, [save(level), FACTION, D25, SEED == null ? null : +SEED + run * 7919 + level, args.includes('--why'), MAIN]);
  await page.goto(URL_GAME + '?view=' + (opt('view') || 'top'));
  await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 });
  if (args.includes('--nopace')) await page.evaluate(() => { window.__nopace = true; });
  if (opt('pause')) await page.evaluate(n => { window.__pause = n; }, +opt('pause'));
  await page.addScriptTag({ path: join(HERE, 'playbot.js') }); await page.addScriptTag({ content: await cantorPlayer() }); await page.evaluate(k => { window.__skill = k; }, opt('skill') || 'average');
  await page.evaluate(installBot, CLASSIC);
  if (MAIN) await page.evaluate(() => { window.opMainFor = () => __main; });
  await page.evaluate(k => { const h = window.hurtPlayer; window.hurtPlayer = function (d, ...r) { const b = G.player.hp, o = h.call(this, d * k, ...r); if (G.player.hp < b) (window.__hurt = window.__hurt || []).push([G.time, b - G.player.hp]); return o; }; }, TOUGH);
  if (opt('exit')) await page.evaluate(([L, id]) => { CAMP_PLAN[L - 1].exit = id; }, [level, opt('exit')]);
  const info = await page.evaluate(() => { deploy(); G.intro = null; const w = G.world; return { main: w.main, opt: w.optional, faction: w.faction, nests: w.nests.length, hazard: w.hazard, tod: w.tod, weather: w.weather, size: w.W + 'x' + w.H }; });
  if (args.includes('--skip')) await page.evaluate(() => { const w = G.world, e = w.extract, p = G.player, q = [w.den, w.gen, w.heart, w.evac && w.evac.pad, ...w.terminals, ...w.nests, w.start].filter(Boolean).sort((a, b) => d2(b.x, b.y, e.x, e.y) - d2(a.x, a.y, e.x, e.y)).find(q => d2(q.x, q.y, e.x, e.y) < 2400 ** 2), s = missionSpot(w, q.x, q.y, 20); __g.win(); p.dropT = 0; p.x = s.x; p.y = s.y; G.cam.x = p.x; G.cam.y = p.y; });
  let r, shot = 0;
  const t0 = Date.now();
  for (let i = 0; i < 400; i++) {
    r = await page.evaluate(() => simRun(10));
    if (SHOTS && i % 12 === 6) { await page.evaluate(() => simDraw()); await page.screenshot({ path: `${SHOTS}/L${level}-r${run}-${String(shot++).padStart(2, '0')}-${r.stage}.png` }); }
    if (r.state !== 'play') break;
  }
  const out = await page.evaluate(() => ({ pace: typeof PACE === 'undefined' ? null : PACE.id, peaks: typeof PACE === 'undefined' ? 0 : PACE.n, log: BOT.log, deaths: BOT.deaths, refills: BOT.refills, seals: BOT.seals, stageT: BOT.stageT, aggroPeak: BOT.aggroPeak, aggroAvg: BOT.aggroSum / Math.max(1, BOT.t), fight: BOT.fight, seen: BOT.seen, stuck: BOT.stuckN, stuckBy: BOT.stuckBy, buried: BOT.buried, buriedMe: BOT.buriedMe, botStuck: BOT.sides || 0, kills: G.kills, lives: G.lives, liberation: G.libGain, curve: BOT.curve || [], dmg: BOT.dmg || 0, anoms: BOT.anoms || {}, casts: BOT.casts || {}, dives: BOT.dives || 0, nades: BOT.nades || 0, ff: G.ffDeaths || 0, fail: G.failWhy || '', boss: (G.colossi || []).map(b => ({ kind: b.kind, hp: Math.max(0, b.hp / b.max) }))[0] || null, sent: typeof PACE === 'object' ? PACE.log : null }));
  console.log(`\n=== Level ${level} run ${run}: ${info.main} / ${info.opt} / ${info.faction} / ${info.nests} nests / ${info.hazard || 'no hazard'} / ${info.tod} ${info.weather || ''} ===`);
  if (!QUIET) for (const [t, m] of out.log) console.log(String(t).padStart(7) + '  ' + m);
  console.log(`RESULT ${r.result} at clock ${r.clock && r.clock.toFixed(0)} s (sim ${r.t.toFixed(0)} s, real ${((Date.now() - t0) / 1000).toFixed(0)} s); deaths ${out.deaths}, kills ${out.kills}, fight ${out.fight.toFixed(0)} s, aggro peak ${out.aggroPeak} avg ${out.aggroAvg.toFixed(1)}, refills ${out.refills}, seals ${out.seals}`);
  console.log('stage time: ' + Object.entries(out.stageT).map(([k, v]) => k + ' ' + v.toFixed(0)).join(', '));
  const ex = await page.evaluate(() => { const T = G.time; return (window.__hurt || []).filter(q => q[0] > T - 60).reduce((s, q) => s + q[1], 0); });
  console.log('damage taken in the last minute: ' + ex.toFixed(0));
  console.log(`bugs stuck ${out.stuck} of ${out.seen} (${(100 * out.stuck / Math.max(1, out.seen)).toFixed(1)}%), in a cliff ${out.buried}, soldier in a cliff ${out.buriedMe}, bot sidesteps ${out.botStuck}; stuck by type: ` + (Object.entries(out.stuckBy).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(', ') || 'none'));
  if (args.includes('--pace')) console.log('PACE ' + JSON.stringify(Object.assign({ level, diff: DIFF, run, result: r.result, pace: out.pace, peaks: out.peaks, clock: Math.round(r.clock || 0), deaths: out.deaths, kills: out.kills, sent: out.sent }, paceSums(out.curve, out.dmg))));
  if (!CLASSIC) console.log('bot: ' + out.dives + ' dives, ' + out.nades + ' grenades, thrown ' + (Object.entries(out.casts).map(([k, v]) => k + ' ' + v).join(', ') || 'nothing') + (out.boss ? '; boss at ' + Math.round(out.boss.hp * 100) + '%' : '') + (out.fail ? '; failed: ' + out.fail : '') + '; anomalies ' + (Object.entries(out.anoms).map(([k, v]) => k + ' ' + v).join(', ') || 'none'));
  const view = D25 ? '25d+height' : opt('view') || 'flat';
  if (JSONL) console.log('JSON ' + JSON.stringify({ level, run, view, diff: DIFF, tough: TOUGH, seed: SEED == null ? null : +SEED, classic: CLASSIC || undefined, main: info.main, faction: info.faction, result: r.result || 'unfinished', clock: Math.round(r.clock || 0), deaths: out.deaths, causes: out.log.filter(l => l[1].startsWith('DEATH')).map(l => l[1].slice(7, -1)), ff: out.ff, kills: out.kills, stuckPct: +(100 * out.stuck / Math.max(1, out.seen)).toFixed(1), buried: out.buried, buriedMe: out.buriedMe, sidesteps: out.botStuck, casts: out.casts, dives: out.dives, nades: out.nades, seals: out.seals, refills: out.refills, boss: out.boss, fail: out.fail, stageT: Object.fromEntries(Object.entries(out.stageT).map(([k, v]) => [k, Math.round(v)])), anoms: out.anoms, errors: [...new Set(errs)], realS: Math.round((Date.now() - t0) / 1000), loadS: Math.round((t0 - T0) / 1000) }));
  if (errs.length) console.log('PAGE ERRORS:\n  ' + [...new Set(errs)].join('\n  '));
  await page.close();
  return { level, main: info.main, result: r.result, clock: r.clock, deaths: out.deaths, errs: errs.length, last: ex, kills: out.kills, stuck: out.stuck, seen: out.seen };
}

const res = [];
for (const L of levels.length ? levels : [1, 2, 3]) for (let k = 0; k < RUNS; k++) res.push(await play(L, k));
console.log('\nSUMMARY');
for (const r of res) console.log(`  L${r.level} ${r.main.padEnd(7)} ${String(r.result).padEnd(5)} ${(r.clock / 60).toFixed(1)} min, ${r.deaths} deaths, last minute ${r.last.toFixed(0)} dmg, ${r.kills} kills, stuck ${(100 * r.stuck / Math.max(1, r.seen)).toFixed(1)}%${r.errs ? ', ' + r.errs + ' page errors' : ''}`);
await browser.close(); server.close();
