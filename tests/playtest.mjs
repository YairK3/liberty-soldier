// Liberty Soldier playtest bot: plays whole missions in headless Chromium, faster than real time, and prints
// a timeline (messages, deaths, objective steps) plus a summary per mission. A tuning aid, not a pass/fail test.
//
//   node tests/playtest.mjs [level ...] [--diff=1] [--runs=1] [--shots=dir] [--d25] [--view=25d] [--seed=n] [--quiet]
//                          [--skill=novice|average|good] [--load=starter|rockets|strikes|mg|late]
//
// --d25 plays with real height (cliffs, ramps, trenches: js/04j-height.js); --seed fixes Math.random; --quiet prints summaries only,
// --why logs every stuck unit.
// On a boss world (11, 12) and against a mini-boss (mission 5) the simulated player of tools/boss/player.js takes over for the fight, with --skill and --load.
//
// The bot walks to the objective, shoots the nearest bug it can see, uses stims, types terminal codes, throws the
// mission stratagems it needs (Sunder Charge, extraction) and boards the Heron. Two shortcuts: it seals a bug hole
// when it stands on it (as if it dropped a grenade in), and it refills a weapon that runs completely dry.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { LOADS } from '../tools/boss/boot.mjs';
import { cantorPlayer } from '../tools/boss/cantor-sim.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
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
const D25 = args.includes('--d25'), SEED = opt('seed'), QUIET = args.includes('--quiet');
const SKILL = opt('skill') || 'average', LOAD = LOADS[opt('load') || 'starter'];
if (SHOTS) await mkdir(SHOTS, { recursive: true });
const browser = await chromium.launch();

/* everything below runs inside the page */
function stopLoop() { window.requestAnimationFrame = () => 0; } // no real-time loop: the bot steps the game itself
function installBot() {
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
      const s = toScreen(x, y); mouse.sx = s.x; mouse.sy = s.y; throwBeacon(); return true;
    }
    function target() { // where the bot wants to go, and what it wants to do there
      const w = G.world, p = G.player;
      if (G.phase === 'exfil') {
        const e = w.extract;
        if (G.shuttle && G.shuttle.state === 'wait') return { x: e.x - 79, y: e.y, why: 'board', tight: true };
        if (G.extractT < 0 && !G.shuttle) return { x: e.term.x, y: e.term.y, why: 'call', tight: true };
        return { x: e.x, y: e.y + 60, why: 'hold' };
      }
      const main = mainTarget(w, p); if (main) return main;
      if (w.main === 'boss' && w.nestFree) return { x: w.extract.x, y: w.extract.y, why: 'wait' }; // the boss was the mission
      let best = null, bd = 1e18; // then the nests
      for (const n of w.nests) if (!n.dead) for (const h of n.holes) if (!h.dead) { const d = d2(p.x, p.y, h.x, h.y); if (d < bd) { bd = d; best = { x: h.x, y: h.y, why: 'nest', n, h, tight: true }; } }
      return best || { x: w.extract.x, y: w.extract.y, why: 'wait' };
    }
    function mainTarget(w, p) {
      if (mainDone()) return null;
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
      if (w.main === 'boss' && w.colo) { const C = (G.colossi || [])[0]; return { x: C && C.awake ? C.x : w.colo.x, y: C && C.awake ? C.y : w.colo.y, why: 'boss', keep: 300 }; }
      return null;
    }
    /* every 4 s: how many hunting ground units went nowhere although they are out of reach of their target */
    const w25 = a => G.world.h25 ? h25Clr(a.x, a.y) | 0 : -1;
    function watchStuck() {
      const p = G.player, now = new Map(), up = !p.dead && p.dropT <= 0;
      for (const a of G.aliens) {
        if (a.hp <= 0 || a.colo || a.emerge > 0 || a.d.fly || a.d.under || a.tut) continue;
        if (G.world.h25 && !h25Over(a) && h25Cliff(a.x, a.y)) B.buried++;
        if (!a.aggro || a.calling > 0 || a.stun > 0 || !up) continue;
        const o = B.watch.get(a), tx = a.los || a.lastX == null ? p.x : a.lastX, ty = a.los || a.lastX == null ? p.y : a.lastY;
        const reach = a.los && { spitter: 520, spewer: 640, bailiff: 620, levy: 760, assessor: 640 }[a.type] || a.r + p.r + 30, d = Math.hypot(tx - a.x, ty - a.y);
        now.set(a, { x: a.x, y: a.y, far: d > reach });
        if (o && o.far && d > reach) { B.seen++; if (Math.hypot(a.x - o.x, a.y - o.y) < 20) { B.stuckN++; const k = a.type + (a.los ? ' (sees you)' : ''); B.stuckBy[k] = (B.stuckBy[k] || 0) + 1; if (window.__why) B.log.push([+(G.clock || 0).toFixed(1), '  (stuck: ' + JSON.stringify([k, a.x | 0, a.y | 0, 'to', tx | 0, ty | 0, 'd', d | 0, 'state', a.state, 'stT', +a.stT?.toFixed(1), 'stag', a.stag || 0, 'nav', a.nav && [a.nav.round, a.nav.sub && [a.nav.sub.x | 0, a.nav.sub.y | 0], a.nav.path.length], 'clr', w25(a)]) + ')']); } }
      }
      if (up && G.world.h25 && h25Cliff(p.x, p.y) && !(p.jumpT > 0)) B.buriedMe++;
      B.watch = now;
    }
    /* the next point of the shortest way to a place, over a 40-unit grid of the whole map (searched every 5 s) */
    function wayTo(p, T) {
      const w = G.world, C = 40, W = Math.ceil(w.W / C), H = Math.ceil(w.H / C), at = (x, y) => clamp(y / C | 0, 0, H - 1) * W + clamp(x / C | 0, 0, W - 1), P = B.way;
      if (!P || P.until < B.t || d2(P.tx, P.ty, T.x, T.y) > 60 * 60) {
        const from = new Int32Array(W * H).fill(-1), goal = at(T.x, T.y), s0 = at(p.x, p.y), Q = [goal]; from[goal] = goal; // from the target outwards: every cell knows its next step
        for (let i = 0; i < Q.length && from[s0] < 0; i++) { const k = Q[i], cx = k % W, cy = k / W | 0; for (const [ox, oy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) { const x = cx + ox, y = cy + oy; if (x < 0 || y < 0 || x >= W || y >= H) continue; const n = y * W + x; if (from[n] >= 0) continue; if (n !== s0 && (!terrainRoom((x + 0.5) * C, (y + 0.5) * C, 20) || w.pois.some(q => d2(q.x, q.y, (x + 0.5) * C, (y + 0.5) * C) < 80 * 80))) continue; from[n] = k; Q.push(n); } }
        B.way = { from, tx: T.x, ty: T.y, until: B.t + 5 };
      }
      const F = B.way.from; let k = at(p.x, p.y); if (F[k] < 0) return T;
      for (let i = 0; i < 4 && F[k] !== k; i++) k = F[k];
      return { x: (k % W + 0.5) * C, y: ((k / W | 0) + 0.5) * C };
    }
    function bot(dt) {
      const p = G.player, w = G.world, M = G.miniBoss, C = (G.colossi || []).find(c => c.awake && !c.dead) || (M && M.awake && !M.dead && M.a && M.a.aggro && Math.hypot(M.x - p.x, M.y - p.y) < 640 ? M : null);
      if (C) { // the giant (or a mini-boss that hunts you) is awake: the boss player fights it until one of them is down
        B.boss = B.boss || installBossPlayer({ skill: window.__skill }); B.stage = 'boss fight'; B.stageT['boss fight'] = (B.stageT['boss fight'] || 0) + dt;
        for (const wp of p.weapons) if (wp && wp === curWeapon() && wp.ammo <= 0 && wp.mags <= 0 && wp.def.maxMags && p.cur === 0) { wp.mags = wp.def.maxMags; B.refills++; }
        B.boss.step(dt, C); return;
      }
      if (w.main === 'boss' && B.boss && mainDone()) { // the way home from a boss world: the same player, walking to the pad
        const T = target(), d = Math.hypot(T.x - p.x, T.y - p.y); B.stage = T.why; B.stageT[T.why] = (B.stageT[T.why] || 0) + dt;
        B.boss.step(dt, null, d > (T.tight ? 6 : 90) ? d > 160 ? wayTo(p, T) : T : null);
        if (T.tight && d < 60 && d > 6 && p.diveT <= 0) { for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) keys[k] = false; const mx = (T.x - p.x) / d, my = (T.y - p.y) / d; if (mx > 0.3) keys.KeyD = true; if (mx < -0.3) keys.KeyA = true; if (my > 0.3) keys.KeyS = true; if (my < -0.3) keys.KeyW = true; }
 if (T.why === 'call' && d < 40 && !p.dead && !G.menu.ready) callStrat('extract', p.x, p.y);
        return;
      }
      for (const k in keys) keys[k] = false;
      mouse.down = false;
      if (p.dead || p.dropT > 0) return;
      const T = target(); B.stage = T.why; B.stageT[T.why] = (B.stageT[T.why] || 0) + dt;
      const d = Math.hypot(T.x - p.x, T.y - p.y);
      // actions at the target
      if (T.why === 'uplink' && d < 40 && !G.termPanel) { interact(); if (G.termPanel) typeCode(G.termPanel.t.code); }
      if (T.why === 'console' && d < 40) { interact(); if (G.termPanel) typeCode(G.termPanel.t.code); }
      if (T.why === 'arm' && d < 40) { interact(); if (G.termPanel) typeCode(G.termPanel.t.code); }
      if (T.why === 'call' && d < 40) callStrat('extract', p.x, p.y);
      if (T.why === 'nest' && d < 70) { killHole(T.n, T.h); B.seals++; }
      if (T.why === 'heart' && d < 260 && !G.charge) callStrat('sunder', w.heart.x, w.heart.y);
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
      if ((T.run || (!foe && d > 400)) && p.stam > 0.3 && !carrying()) keys.ShiftLeft = true;
    }
    window.simRun = function (sec, dt = 1 / 30) {
      const end = B.t + sec;
      while (B.t < end && G.state === 'play') {
        const wasDead = G.player.dead;
        bot(dt); step(dt); B.t += dt;
        if ((B.watchT += dt) >= 4) { B.watchT = 0; watchStuck(); }
        if (!wasDead && G.player.dead) { B.deaths++; B.log.push([+(G.clock || 0).toFixed(1), 'DEATH (' + (G.lastHit || '?') + ', stage ' + B.stage + ')']); }
        const ag = G.aggroN || 0; B.aggroPeak = Math.max(B.aggroPeak, ag); B.aggroSum += ag * dt;
      }
      return { state: G.state, t: B.t, clock: G.clock, result: G.result, phase: G.phase, stage: B.stage };
    };
    window.simDraw = () => { draw(1 / 60); };
  }
}

async function play(level, run) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  page.on('pageerror', e => errs.push(e.message));
  await page.addInitScript(([s, f, d25, seed, why]) => { if (d25) window.__25d = true; if (why) window.__why = true; if (seed != null) { let n = seed | 0; Math.random = () => { n = (Math.imul(n, 1664525) + 1013904223) | 0; return (n >>> 0) / 4294967296; }; } localStorage.clear(); localStorage.setItem('hive_drop_v1', JSON.stringify(s)); if (f) window.__faction = f; }, [{ level, best: level, wins: level - 1, difficulty: DIFF, tutDone: true, primary: LOAD.primary, sidearm: LOAD.sidearm, armour: LOAD.armour, ship: LOAD.ship, loadout: LOAD.loadout, unlocked: opt('load') ? [...new Set([...LOAD.loadout, LOAD.primary, LOAD.sidearm, LOAD.armour || 'oathline', 'strafe', 'barrage', 'sentry', 'mg', 'resupply', 'precision', 'cluster', 'mines'])] : undefined }, FACTION, D25, SEED == null ? null : +SEED + run * 7919 + level, args.includes('--why')]);
  await page.goto(URL_GAME + (opt('view') ? '?view=' + opt('view') : ''));
  await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 });
  await page.addScriptTag({ content: await cantorPlayer() }); await page.evaluate(k => { window.__skill = k; }, SKILL);
  await page.evaluate(installBot);
  await page.evaluate(k => { const h = window.hurtPlayer; window.hurtPlayer = function (d, ...r) { return h.call(this, d * k, ...r); }; }, TOUGH);
  const info = await page.evaluate(() => { deploy(); G.intro = null; const w = G.world; return { main: w.main, opt: w.optional, faction: w.faction, nests: w.nests.length, hazard: w.hazard, tod: w.tod, weather: w.weather, size: w.W + 'x' + w.H }; });
  let r, shot = 0;
  const t0 = Date.now();
  for (let i = 0; i < 400; i++) {
    r = await page.evaluate(() => simRun(10));
    if (SHOTS && i % 12 === 6) { await page.evaluate(() => simDraw()); await page.screenshot({ path: `${SHOTS}/L${level}-r${run}-${String(shot++).padStart(2, '0')}-${r.stage}.png` }); }
    if (r.state !== 'play') break;
  }
  const out = await page.evaluate(() => ({ log: BOT.log, deaths: BOT.deaths, refills: BOT.refills, seals: BOT.seals, stageT: BOT.stageT, aggroPeak: BOT.aggroPeak, aggroAvg: BOT.aggroSum / Math.max(1, BOT.t), fight: BOT.fight, seen: BOT.seen, stuck: BOT.stuckN, stuckBy: BOT.stuckBy, buried: BOT.buried, buriedMe: BOT.buriedMe, botStuck: BOT.sides || 0, kills: G.kills, lives: G.lives, liberation: G.libGain }));
  console.log(`\n=== Level ${level} run ${run}: ${info.main} / ${info.opt} / ${info.faction} / ${info.nests} nests / ${info.hazard || 'no hazard'} / ${info.tod} ${info.weather || ''} ===`);
  if (!QUIET) for (const [t, m] of out.log) console.log(String(t).padStart(7) + '  ' + m);
  console.log(`RESULT ${r.result} at clock ${r.clock && r.clock.toFixed(0)} s (sim ${r.t.toFixed(0)} s, real ${((Date.now() - t0) / 1000).toFixed(0)} s); deaths ${out.deaths}, kills ${out.kills}, fight ${out.fight.toFixed(0)} s, aggro peak ${out.aggroPeak} avg ${out.aggroAvg.toFixed(1)}, refills ${out.refills}, seals ${out.seals}`);
  console.log('stage time: ' + Object.entries(out.stageT).map(([k, v]) => k + ' ' + v.toFixed(0)).join(', '));
  console.log(`bugs stuck ${out.stuck} of ${out.seen} (${(100 * out.stuck / Math.max(1, out.seen)).toFixed(1)}%), in a cliff ${out.buried}, soldier in a cliff ${out.buriedMe}, bot sidesteps ${out.botStuck}; stuck by type: ` + (Object.entries(out.stuckBy).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(', ') || 'none'));
  if (errs.length) console.log('PAGE ERRORS:\n  ' + [...new Set(errs)].join('\n  '));
  await page.close();
  return { level, main: info.main, result: r.result, clock: r.clock, deaths: out.deaths, errs: errs.length, kills: out.kills, stuck: out.stuck, seen: out.seen };
}

const res = [];
for (const L of levels.length ? levels : [1, 2, 3]) for (let k = 0; k < RUNS; k++) res.push(await play(L, k));
console.log('\nSUMMARY');
for (const r of res) console.log(`  L${r.level} ${r.main.padEnd(7)} ${String(r.result).padEnd(5)} ${(r.clock / 60).toFixed(1)} min, ${r.deaths} deaths, ${r.kills} kills, stuck ${(100 * r.stuck / Math.max(1, r.seen)).toFixed(1)}%${r.errs ? ', ' + r.errs + ' page errors' : ''}`);
await browser.close(); server.close();
