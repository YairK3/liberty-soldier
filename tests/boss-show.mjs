// The show round a boss fight (js/09c-boss-show.js) in both views, driven through the real frame() with a hand-made clock: the entrance
// runs once, can be skipped and protects the soldier; nothing (time, camera, HUD) stays stuck when he dies, the mission ends or is quit,
// or the game is paused in the middle; phases, staggers, the death card and the health bar.
//   node tests/boss-show.mjs                      the checks          (SHOW_GL=1 runs on GLX)
//   node tests/boss-show.mjs <dir> [view] [scene,scene] [WxH]         stills: wake, card, bar, phase, armour, weak, stagger, blow, white, dead, mini
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const [dir, onlyView, onlyScene, size] = process.argv.slice(2), root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ogg': 'audio/ogg', '.webp': 'image/webp', '.json': 'application/json', '.woff2': 'font/woff2' };
const server = createServer(async (q, r) => { try { const u = new URL(q.url, 'http://x'), f = resolve(root, '.' + (u.pathname === '/' ? '/index.html' : decodeURIComponent(u.pathname))); if (!f.startsWith(root + sep)) throw 0; const b = await readFile(f); r.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' }).end(b); } catch { r.writeHead(404).end(); } });
await new Promise(r => server.listen(0, '127.0.0.1', r));
const gl = !!process.env.SHOW_GL, [vw, vh] = (size || (dir ? '1600x900' : '1280x720')).split('x').map(Number), errors = [];
const browser = await chromium.launch(gl ? { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {});
const ok = (c, what) => { console.log((c ? '  ok   ' : '  FAIL ') + what); if (!c) process.exitCode = 1; };
async function open(view, lv) {
  const page = await browser.newPage({ viewport: { width: vw, height: vh } });
  page.on('pageerror', e => errors.push(view + ': ' + (e.stack || e.message)));
  await page.route('https://fonts.googleapis.com/**', r => r.fulfill({ contentType: 'text/css', body: '' }));
  await page.addInitScript(lv => {
    localStorage.setItem('liberty.guide.seen', '1'); localStorage.setItem('hive_drop_v1', JSON.stringify({ level: lv, best: 12, tutDone: true, diffSet: true }));
    const raf = requestAnimationFrame.bind(window); window.requestAnimationFrame = f => window.__manual && (typeof nextFrame !== 'undefined' && f === nextFrame || f.name === 'frame') ? 0 : raf(f);
  }, lv);
  await page.goto(`http://127.0.0.1:${server.address().port}/?${view === '25d' ? 'view=25d&' : ''}${gl ? 'webgl' : ''}`);
  await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 });
  await page.evaluate(() => {
    window.__manual = true; window.realDraw = draw; window.NOW = performance.now();
    // the soldier, `off` units from the lair, everything else quiet; the boss is awake once `wake` is set
    window.go = (lv, wake = true, off = 420) => {
      G.state = 'menu'; Math.random = mulberry32(9); SAVE.level = lv; startMission(lv); G.wantTut = false; deploy(); G.intro = null; const w = G.world, p = G.player; w.weather = null; if (typeof WX !== 'undefined') WX.dens = 0; G.hz = null;
      p.dropT = 0; p.inv = 0; p.hp = 100; p.dead = false; p.x = w.den.x - off * 0.75; p.y = w.den.y + off * 0.66; G.patrols.length = 0; for (const a of G.aliens) if (!a.colo) a.hp = 0; for (const n of w.nests) n.dead = true;
      G.cam.x = p.x; G.cam.y = p.y; G.cam.z = groundZ(p.x, p.y); mouse.sx = VW / 2 + 120; mouse.sy = VH / 2 - 60; mouse.down = false; G.msgs.length = 0; lastT = NOW; stepDebt = 0;
      const B = G.colossi[0]; B.dropT = 99; B.gunT = 99; if (wake) coloWake(B); return B;
    };
    window.run = (sec, each, keep = true) => { const n = Math.round(sec * 60); for (let i = 0; i < n; i++) { NOW += 1000 / 60; frame(NOW); for (const a of G.aliens) if (!a.colo) a.hp = 0; if (keep && G.player.hp < 60 && !G.player.dead) G.player.hp = 100; if (each && each(i) === false) break; } };
    window.calm = () => ({ k: SHOW.k, mul: SHOW.mul, cam: SHOW.cam, cine: $('hud').classList.contains('cine'), s: showScale(), z: +(SCALE / showBaseScale()).toFixed(4) });
    window.isCalm = () => { const c = calm(); return !c.k && c.mul === 1 && !c.cam && !c.cine && c.s === 1 && c.z === 1; };
    window.noDraw = () => { draw = () => { drawBossShowState(); }; }; window.drawBossShowState = () => { const c = SHOW.w === G.world && bossShowCine() && (G.state === 'play' || G.state === 'pause'); SHOW.cine = c; $('hud').classList.toggle('cine', c); };
    window.dist = () => Math.hypot(w2sx(G.player.x) - VW / 2, w2sy(G.player.y, groundZ(G.player.x, G.player.y)) - VH / 2);
  });
  return page;
}
try {
  if (dir) { await stills(); } else for (const view of ['top', '25d']) {
    const page = await open(view, 11);
    const r = await page.evaluate(async view => {
      noDraw(); const o = {};
      for (const lv of [11, 12]) {
        const q = o[lv] = {}, W = lv === 11; let B = go(lv), p = G.player; const t0 = G.time, hp0 = p.hp; let n = 0, slow = 0, moved = 0, onB = 0, up = false, cine = 0;
        run(6, i => { n = i; if (bossShowCine()) cine++; if (showScale() < 0.5) slow++; if (SHOW.k) { hurtPlayer(500, false, 0, 0); moved = Math.max(moved, dist()); if (SHOW.e > 0.95) { const at = showAt(B); if (Math.abs(w2sx(at.x) - VW / 2) < VW * 0.25) onB++; } if (coloSurfaced(B)) up = true; } return !!SHOW.k || i < 5; }, false);
        q.sec = n / 60; q.slow = slow / 60; q.hp = p.hp === hp0 && !p.dead; q.moved = moved; q.onB = onB / 60; q.up = up; q.cine = cine / 60; q.sim = G.time - t0;
        q.grace = bossShowSafe(); run(1.3); q.graceEnd = !bossShowSafe(); q.calm = isCalm(); run(1.2); q.back = dist() / VH; q.why = JSON.stringify(calm());
        hurtPlayer(10, false, 0, 0); q.hurts = p.hp < 100;
        B.awake = false; coloWake(B); q.once = !SHOW.k; // a second time in the same mission
        // phase: a shove, a short slow motion, the banner; no cinematic, and the soldier can be hurt
        G.storyQ.length = 0; run(3); bossPhase(B, 2); q.phase = !SHOW.k && !!SHOW.ban && showScale() < 0.6 && G.storyQ.length === 1 && !bossShowSafe(); const l2 = G.storyQ[0] && G.storyQ[0].t; run(3); q.phaseEnd = isCalm() && !SHOW.ban; bossPhase(B, 3); q.lines = G.storyQ.concat(G.msgs.map(m => ({ t: m.text }))).some(m => m.t !== l2 && /Varga|Oath/.test(m.t)); run(3);
        B.stagCd = 0; B.phaseT = 0; q.stag = bossStagger(B, 2, 'Test') && showScale() < 0.6; run(1); q.stagEnd = isCalm(); run(3);
        // death
        const best = SAVE.bossBest; for (const k in best) delete best[k]; let white = 0, card = '', foes = p.hp; coloDown(B, 1, 0); q.downK = SHOW.k; n = 0;
        run(10, i => { n = i; if (SHOW.wt) white = SHOW.wt; if (SHOW.card) card = SHOW.card.a + ' ' + SHOW.card.b + ' ' + SHOW.card.foot; hurtPlayer(500, false, 0, 0); return !!SHOW.k; }, false);
        q.down = n / 60; q.white = white; q.card = card; q.alive = !p.dead && p.hp === foes; run(1.5); q.downCalm = isCalm(); q.best = Object.entries(best).join();
        // skipping: not in the first moments, then at once; Esc skips and does not pause
        B = go(lv); run(0.3); q.early = !bossShowSkip() && SHOW.k === 'wake'; run(0.8); dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true, cancelable: true })); q.esc = G.state === 'play' && SHOW.skip; run(0.7); q.skip = isCalm();
        B = go(lv); run(1); dispatchEvent(new MouseEvent('mousedown', { button: 0 })); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true })); dispatchEvent(new MouseEvent('mouseup', { button: 0 })); run(0.3); q.click = SHOW.k === 'wake' && !SHOW.skip;
        dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', bubbles: true, cancelable: true })); q.click = q.click && SHOW.skip && !CM.open; run(0.7); q.click = q.click && isCalm();
        // two giants at once: the second wakes during the first one's entrance, one dies while the other lives, then both in one step
        { const A = go(lv); run(1); const C = spawnColossus(lv === 11 ? 'foundry' : 'worm', A.x + 700, A.y + 200); C.dropT = C.gunT = 99; if (!C.awake) coloWake(C); q.two = []; let n2 = 0; run(9, () => { n2++; return !!SHOW.k; }); if (n2 > 8 * 60 || !isCalm()) q.two.push('stuck after two entrances');
          C.x = G.player.x + 200; C.y = G.player.y; coloDown(A, 1, 0); run(1); if (SHOW.B !== A || !coloEngaged()) q.two.push('no card or no bar for the living one'); run(9); if (!isCalm() || bossBarOf() !== C) q.two.push('after the first ' + JSON.stringify(calm()));
          const A2 = go(lv), C2 = spawnColossus(lv === 11 ? 'foundry' : 'worm', A2.x + 300, A2.y); run(4.5); coloDown(A2, 1, 0); coloDown(C2, 1, 0); killPlayer(); run(9, null, false); if (!isCalm()) q.two.push('all dead at once ' + JSON.stringify(calm())); }
        // calm: the camera stays with the soldier
        SAVE.acc.kick = 0; B = go(lv); let far = 0, z = 0; run(3.4, () => { far = Math.max(far, SHOW.cam ? 1 : 0); z = Math.max(z, Math.abs(SHOW.mul - 1)); }); q.still = !far && !z; run(2); q.still = q.still && isCalm(); SAVE.acc.kick = 1;
        // cut off in the middle, at several moments
        q.cut = []; for (const what of ['die', 'result', 'quit', 'pause', 'restart', 'over']) for (const at of [0.2, 1.4, 3.1]) for (const which of ['wake', 'down']) {
          B = go(lv, which === 'wake'); p = G.player; if (which === 'down') { SHOW.seen[B.kind] = true; coloWake(B); run(0.2); coloDown(B, 1, 0); } run(at); if (!SHOW.k) { q.cut.push('no show ' + which + at); continue; }
          if (what === 'die') { killPlayer(); run(1.2, null, false); } else if (what === 'result') { G.result = 'win'; G.overT = 9; run(1.2); }
          else if (what === 'quit') { G.state = 'menu'; run(0.1); drawBossShowState(); } else if (what === 'over') { G.state = 'over'; run(0.1); drawBossShowState(); }
          else if (what === 'restart') { B = go(lv, false, 1500); run(0.1); }
          else { const c0 = G.cam.x, s0 = SCALE, t1 = SHOW.t; pauseGame(); run(2); if (G.state !== 'pause' || SHOW.t !== t1 || G.cam.x !== c0 || SCALE !== s0) q.cut.push('moved while paused'); resumeGame(); run(8); }
          if (!isCalm() && !(what === 'quit' || what === 'over' ? SHOW.mul === 1 && !SHOW.k && !SHOW.cam : false)) q.cut.push(what + ' ' + which + ' ' + at + ' ' + JSON.stringify(calm()));
          G.result = null; if (G.state !== 'play') { document.getElementById('screen').classList.add('hidden'); }
        }
        // stepped without frame(), as the bot and other tests do
        B = go(lv); for (let i = 0; i < 60 * 8; i++) { simulationStep(); camFollow(1 / 60); } q.steps = !SHOW.k && SHOW.mul === 1;
        SAVE.acc.stop = false; B = go(lv); let mn = 1; run(5, () => { mn = Math.min(mn, showScale()); }); q.noSlow = mn === 1 && isCalm(); SAVE.acc.stop = true;
      }
      { // a mini-boss through the same functions
        go(11, false, 850); const p = G.player, m = G.miniBoss = { name: 'Cantor', col: '#c47aff', hp: 900, max: 1000, ghost: 1000, phase: 1, phases: [0.5], kind: 'cantor', x: p.x + 300, y: p.y - 60, awake: true, dead: false, epithet: 'Voice of the brood' };
        bossShowWake(m); o.miniQuiet = !SHOW.k; o.miniBar = bossBarOf() === m; bossShowPhase(m, 2); o.miniPh = SHOW.ban && SHOW.ban.txt; run(3); m.dead = true; bossShowDown(m); o.miniDown = !SHOW.k && SHOW.ban.txt; o.miniGone = !bossBarOf(); run(3);
        m.dead = false; m.intro = true; bossShowWake(m); o.miniIntro = SHOW.k === 'wake'; run(5); bossShowStagger(m, 3, 'Shield broken'); o.miniStag = stagLeft(m) > 2.9; run(4); o.miniStag = o.miniStag && stagLeft(m) === 0; m.dead = true; bossShowDown(m); o.miniEnd = SHOW.k === 'down'; o.miniWhy = [p.dead, p.dropT, G.result, G.state, p.hp, G.lastCause].join(); run(10); o.miniCalm = isCalm(); G.miniBoss = null;
      }
      { const s = sanitizeSave({ bossBest: { worm1: 200, 'x!': 5, foundry2: 'a', foundry3: -4 } }); o.save = JSON.stringify(s.bossBest); }
      return o;
    }, view);
    for (const lv of [11, 12]) { const q = r[lv], N = view + ' ' + (lv === 11 ? 'Diapason' : 'Escheat') + ': ';
      ok(q.sec > 2.5 && q.sec < 3.9 && q.slow > 1 && q.cine > 2.5, N + 'the entrance runs ' + q.sec.toFixed(1) + ' s, ' + q.slow.toFixed(1) + ' s of it slowed (' + q.sim.toFixed(1) + ' s of game time)');
      ok(q.moved > 150 && q.onB > 1.5 && q.up, N + 'the camera goes to the boss, above ground (' + q.moved.toFixed(0) + ' px, on it for ' + q.onB.toFixed(1) + ' s)');
      ok(q.hp && q.grace && q.graceEnd && q.hurts, N + 'the soldier is safe during it and a second after, not longer');
      ok(q.calm && q.back < 0.45, N + 'then time, zoom and camera are his again (' + q.back.toFixed(2) + ' ' + q.why + ')'); ok(q.once, N + 'it plays once a mission');
      ok(q.phase && q.phaseEnd && q.lines, N + 'phase changes: banner, slow motion, a different line each'); ok(q.stag && q.stagEnd, N + 'stagger');
      ok(q.downK === 'down' && q.down > 4 && q.down < 8.9 && q.white > 1.4 && q.alive && q.downCalm, N + 'death: ' + q.down.toFixed(1) + ' s, white at ' + q.white.toFixed(1) + ' s, card "' + q.card + '", best ' + q.best);
      ok(q.early && q.esc && q.skip && q.click, N + 'Esc or Space skips it without pausing or opening the menu; walking and shooting do not'); ok(!q.two.length, N + 'two giants at once ' + q.two.join('; ')); ok(q.still, N + 'with camera kick off the camera stays on the soldier'); ok(!q.cut.length, N + 'dying, winning, quitting, restarting or pausing in the middle leaves nothing stuck ' + q.cut.join('; '));
      ok(q.steps && q.noSlow, N + 'ends when only the simulation is stepped; no slow motion with hitstop off'); }
    ok(r.miniQuiet && r.miniBar && r.miniPh === 'PHASE 2' && r.miniDown === 'CANTOR DOWN' && r.miniGone && r.miniIntro && r.miniEnd && r.miniCalm && r.miniStag, view + ' mini-boss: bar, banners, the full show only with intro: true ' + JSON.stringify(Object.fromEntries(Object.entries(r).filter(([k]) => k.startsWith("mini")))));
    ok(r.save === '{"worm1":200}', view + ' best times survive a save check, junk does not');
    const d = await page.evaluate(() => { draw = realDraw; const o = {}; for (const lv of [11, 12]) { SAVE.gfx = lv === 11 ? 'high' : 'low'; const B = go(lv); let n = 0; const real = draw; draw = dt => { if (n++ % 12 === 0) real(dt); }; run(4.8); const p = G.player; p.x = B.x + 200; bossPhase(B, 2); run(1); B.stagCd = B.phaseT = 0; bossStagger(B, 1); B.broke = [0, 1, 0, 1]; B.legHp = [5, 3, 0, 5]; B.legBroke = [0, 0, 1, 0]; run(1.5);
      real(0); const y0 = SHOW.y0 + 50; msg('A message'); updateHUD(0.016); run(0.4); real(0); o[lv] = [SHOW.y0, $('compass').getBoundingClientRect().bottom, y0, $('msg').getBoundingClientRect().top, !!bossBarOf()]; coloDown(B, 1, 0); run(9); draw = real; real(0); o[lv].push(isCalm(), $('msg').style.marginTop); } SAVE.gfx = 'high'; return o; });
    for (const lv of [11, 12]) ok(d[lv][0] >= d[lv][1] && d[lv][3] >= d[lv][2] - 1 && d[lv][4] && d[lv][5] && !d[lv][6], view + ' the bar hangs under the compass and messages start under it (' + d[lv].join(' ') + ')');
    // small windows, and with the compass switched off: the bar touches neither the side panels nor the compass, messages stay below it
    for (const [w, h] of [[1920, 1080], [1280, 720], [960, 540], [800, 450], [640, 400]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(150);
      const q = await page.evaluate(() => { draw = realDraw; const B = go(11); SHOW.k = ''; run(0.4, () => { SHOW.k = ''; }); msg('A message'); updateHUD(0.016); SHOW.rectT = -1; B.x = G.player.x + 200; B.y = G.player.y; for (let i = 0; i < 8; i++) { G.t += 0.05; realDraw(0); } const c = $('hud').parentElement; void c; const W = SHOW.barW, L = VW / 2 - W / 2, R = L + W, T = SHOW.y0, bot = T + 50, hit = id => { const e = $(id), q = e && e.getBoundingClientRect(); return !!q && q.width > 0 && q.right > L && q.left < R && q.bottom > T && q.top < bot; };
        return { W, T, hits: ['strat', 'mini', 'mission', 'objectives', 'compass', 'wpn', 'msg'].filter(hit), m: $('msg').getBoundingClientRect().top, bot, on: !!bossBarOf() }; });
      ok(q.on && !q.hits.length && q.m >= q.bot - 1, view + ' ' + w + 'x' + h + ': bar ' + q.W + ' px wide at ' + q.T + ', messages from ' + Math.round(q.m) + (q.hits.length ? ', touches ' + q.hits : '')); }
    await page.setViewportSize({ width: vw, height: vh }); await page.emulateMedia({ reducedMotion: 'reduce' }); ok(await page.evaluate(() => { draw = () => {}; go(11); let m = 0; run(3, () => { if (SHOW.cam) m = 1; }); return SHOW.k === 'wake' && !m; }), view + ' prefers-reduced-motion keeps the camera on the soldier');
    await page.close();
  }
  for (const e of errors) console.log('  FAIL ' + e); ok(!errors.length, 'no page errors');
} finally { await browser.close(); server.close(); }

async function stills() {
  await mkdir(dir, { recursive: true }); const want = onlyScene ? onlyScene.split(',') : ['wake', 'card', 'bar', 'phase', 'armour', 'weak', 'stagger', 'blow', 'white', 'dead'];
  for (const view of onlyView && onlyView !== 'all' ? [onlyView] : ['top', '25d']) for (const lv of process.env.LV ? [+process.env.LV] : [11, 12]) {
    const page = await open(view, lv);
    for (const sc of want) {
      const info = await page.evaluate(async ([lv, sc]) => {
        let acc = 0, nd = 0; draw = dt => { acc += dt; if (SHOW.k === 'down' && ++nd % (V25.on ? 24 : 8) === 0) { realDraw(acc); acc = 0; } }; const B = go(lv, false), p = G.player, W = lv === 11;
        for (let i = 0; i < 300 && V25.on && !(W ? d25Ready() : e25Ready()); i++) await new Promise(r => setTimeout(r, 100));
        const live = () => { SHOW.seen[B.kind] = true; coloWake(B); run(0.5); };
        const near = () => { p.x = B.x - 230; p.y = B.y + 190; };
        if (sc === 'wake') { coloWake(B); run(1); } else if (sc === 'card') { coloWake(B); run(2.4); }
        else if (sc === 'mini') { const m = G.miniBoss = { name: 'Marshal', col: '#ff5a48', hp: 620, max: 1000, ghost: 1000, phase: 1, phases: [0.5], kind: 'marshal', x: p.x + 260, y: p.y - 60, awake: true, intro: true, epithet: 'Collector of debts' }; B.x += 3000; coloPlace(B, 0); bossShowWake(m); run(2.4); }
        else { live(); near(); if (W) { B.n = 2; B.stT = 0; for (let i = 0; i < 400 && !(B.state === 'rear' && B.hold < 2.4); i++) run(1 / 60, () => { p.ragT = 0; }); } else run(2.5, () => near());
          B.hp = B.max * 0.8; run(0.8); 
          if (sc === 'bar') { B.hp = B.max * 0.52; B.phase = 2; B.broke = [0, 1, 0, 0, 1, 1]; B.legHp = [900, 900, 900, 900]; realDraw(0); B.legHp = [900, 380, 0, 900]; B.legBroke = [0, 0, 1, 0]; B.gunHp *= 0.6; run(0.1); }
          if (sc === 'phase') { B.hp = B.max * 0.66; bossPhase(B, 2); run(0.45); }
          if (sc === 'armour') { realDraw(0); B.phase = 2; B.hp = B.max * 0.5; realDraw(0); bossShowHit(B, 'bounce'); run(0.05); } if (sc === 'weak') { realDraw(0); B.phase = 3; B.hp = B.max * 0.2; realDraw(0); bossShowHit(B, 'crit'); run(0.03); }
          if (sc === 'stagger') { B.phase = 2; B.hp = B.max * 0.5; bossStagger(B, 5, W ? 'Thumper' : 'Leg broken'); run(1.6); }
          if (sc === 'blow') { coloDown(B, 1, 0); run(0.6); } if (sc === 'white') { coloDown(B, 1, 0); run(9, () => !SHOW.wt || SHOW.t < SHOW.wt + 0.3); } if (sc === 'dead') { coloDown(B, 1, 0); run(9, () => !SHOW.wt || SHOW.t < SHOW.wt + 2.2); } }
        await document.fonts.load('700 40px Rajdhani'); await document.fonts.load('600 40px Rajdhani');
        for (let i = 0; i < 30; i++) { if (typeof AQ !== 'undefined') AQ.deadline = -1; realDraw(0); await new Promise(r => setTimeout(r, 5)); } if (G.state === 'play') updateHUD(0); for (let i = 0; i < 8; i++) { G.t += 0.03; realDraw(0); } await new Promise(r => setTimeout(r, 350));
        return { k: SHOW.k, t: +SHOW.t.toFixed(2), st: B.state, dt: +B.deadT.toFixed(2), z: +(SCALE / BASE_SCALE).toFixed(2) };
      }, [lv, sc]);
      const f = join(dir, `${view}-${lv === 11 ? 'worm' : 'foundry'}-${sc}.jpg`); await page.screenshot({ path: f, type: 'jpeg', quality: 86, timeout: 120000 }); console.log(f, JSON.stringify(info));
    }
    await page.close();
  }
  for (const e of new Set(errors)) console.log('  FAIL ' + e);
}
void assert;
