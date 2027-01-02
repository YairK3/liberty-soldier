// Liberty Soldier logic tests: loads the game in headless Chromium and checks pure rules and invariants
// (save repair, stratagem codes, world generation, armour, state carry-over between missions, NaN sweep).
//
//   npm i --no-save playwright && npx playwright install chromium   (once)
//   node tests/logic.mjs
import { createServer } from 'node:http';
import { missionPaths } from './mission-paths.mjs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ogg': 'audio/ogg', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  if (p.includes('..')) { res.writeHead(403).end(); return; }
  if (p === '' || p.endsWith('/')) p += 'index.html';
  let body; try { body = await readFile(join(ROOT, p)); } catch { if (process.env.LOG404) console.error("404", p); res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }).end(body);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const URL_GAME = `http://127.0.0.1:${server.address().port}/?view=top`; // its numbers are for the flat top-down view
const failures = [], errors = [];
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) failures.push(what); };
{ // all js files share one global scope: a second function with the same name silently replaces the first (hexRgb is old and its two versions print the same)
  const seen = new Map(), twice = [];
  for (const f of (await readFile(join(ROOT, 'index.html'), 'utf8')).match(/\['[\w-]+\.js'/g).map(m => m.slice(2, -1)))
    for (const m of (await readFile(join(ROOT, 'js', f), 'utf8')).matchAll(/^(?:async )?function ([\w$]+)/gm)) { if (seen.has(m[1]) && m[1] !== 'hexRgb') twice.push(`${m[1]} (${seen.get(m[1])}, ${f})`); seen.set(m[1], f); }
  check(!twice.length, 'no function is defined twice' + (twice.length ? ': ' + twice.join(', ') : ''));
}
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => errors.push('page error: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|fonts\.g/.test(m.text())) errors.push('console error: ' + m.text()); });
await page.addInitScript(() => localStorage.clear());
await page.goto(URL_GAME);
await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 });

try {
  console.log('Stratagem codes');
  check(await page.evaluate(() => { for (const a of CALLINS) for (const b of CALLINS) if (a !== b && a.code && b.code && b.code.startsWith(a.code)) return false; return true; }), 'no stratagem code is a prefix of another');

  console.log('Save repair');
  {
    const r = await page.evaluate(() => {
      const out = {};
      out.empty = sanitizeSave(null).level === 1 && sanitizeSave('x').level === 1 && sanitizeSave([]).level === 1;
      const s = sanitizeSave({ level: 1e12, best: 'a', samples: { c: -5, r: 'z' }, medals: { 3: 'gold', x: 'gold', 4: 'blue' }, ship: ['bridge', 'cannons'], order: { k: 'kills', goal: 'x', reward: 5 }, difficulty: -2, vol: 9 });
      out.level = s.level; out.best = s.best; out.samples = s.samples; out.medals = s.medals; out.ship = s.ship; out.order = s.order; out.diff = s.difficulty; out.vol = s.vol;
      const t = sanitizeSave(JSON.parse(JSON.stringify(sanitizeSave({ level: 7, best: 9, wins: 3, ship: { cannons: 2 }, medals: { 2: 'silver' } }))));
      const evil = sanitizeSave({ level: null, vol: null, primary: 'constructor', melee: 'toString', armour: '__proto__', booster: 'valueOf', unlocked: ['constructor', 'laser'] });
      out.evil = evil.level === 1 && evil.vol === 1 && evil.primary === 'rifle' && evil.melee === 'knife' && evil.armour === 'oathline' && evil.booster === 'vitals' && evil.unlocked.join() === 'laser';
      const issued = (loadout, unlocked) => { const l = SAVE.loadout, u = SAVE.unlocked; SAVE.loadout = loadout; SAVE.unlocked = unlocked; buildActive(); const r = SAVE.loadout.join(); SAVE.loadout = l; SAVE.unlocked = u; buildActive(); return r; };
      out.locked = issued(['strafe', 'walker'], START_UNLOCKED.slice()) === 'strafe'; out.oldKeeps = issued(['strafe', 'walker'], null) === 'strafe,walker';
      const td = SAVE.tutDone, wn = SAVE.wins; SAVE.tutDone = false; SAVE.wins = 0; out.tut = tutDue(); SAVE.wins = 2; out.tutVet = !tutDue(); SAVE.tutDone = td; SAVE.wins = wn;
      out.roundtrip = t.level === 7 && t.best === 9 && t.wins === 3 && t.ship.cannons === 2 && t.medals[2] === 'silver';
      return out;
    });
    check(r.empty, 'null, strings and arrays give a default save');
    check(r.evil, 'null numbers and ids named like built-in properties fall back to the defaults');
    check(r.locked && r.oldKeeps, 'a locked stratagem is not issued, but an old save without an unlock list keeps what it had equipped');
    check(r.tut && r.tutVet, 'the tutorial is due on a first drop, not once a mission has been won');
    check(r.level === 9999 && r.best >= r.level && r.samples.c === 0 && r.samples.r === 0, 'huge levels are clamped and bad samples become 0');
    check(JSON.stringify(r.medals) === '{"3":"gold"}', 'only valid medals survive');
    check(r.ship.bridge === 2 && r.ship.cannons === 1, 'an old array ship list becomes tiers (bridge 2, others 1)');
    check(r.order === null, 'a Major Order with the wrong shape is dropped');
    check(r.diff === 0 && r.vol === 1, 'out-of-range numbers are clamped');
    check(r.roundtrip, 'a good save survives a sanitise round trip');
  }

  console.log('World generation, levels 1-40');
  {
    const r = await page.evaluate(() => {
      const bad = [];
      for (let L = 1; L <= 40; L++) {
        G.level = L; G.diff = Object.assign({ speed: 1 }, DIFFS[2]);
        const w1 = genWorld(L), w2 = genWorld(L); G.world = w1;
        const sig = w => JSON.stringify([w.name, w.start, w.extract, w.nests.map(n => [n.x, n.y]), w.hazard, w.main]);
        if (sig(w1) !== sig(w2)) bad.push(L + ': not deterministic');
        if (!freeSpot(w1.start.x, w1.start.y, 20)) bad.push(L + ': start inside a rock');
        if (!freeSpot(w1.extract.x, w1.extract.y, 20)) bad.push(L + ': extraction inside a rock');
        if (!w1.nests.length) bad.push(L + ': no nests');
        if (w1.nests.some(n => !(n.x > 0 && n.y > 0 && n.x < w1.W && n.y < w1.H))) bad.push(L + ': nest outside the map');
        if (Math.hypot(w1.start.x - w1.extract.x, w1.start.y - w1.extract.y) < 1500) bad.push(L + ': start and extraction too close');
      }
      return bad;
    });
    check(r.length === 0, 'every map is deterministic, has free start and extraction, nests inside the map' + (r.length ? ' ' + JSON.stringify(r.slice(0, 5)) : ''));
  }

  {
    const r = await page.evaluate(missionPaths, {to: 40});
    check(!r.bad.length && ['uplink', 'cells', 'alpha', 'evac', 'demo', 'sabotage'].every(k => r.types[k]),
      'all six main objective types (plus Blitz and Eradication), terminals, pickup radii and ramps reachable · ' + r.checks + ' routes ' + JSON.stringify(r.bad.slice(0,5)));
  }

  console.log('Bug mix and armour');
  {
    const r = await page.evaluate(() => {
      const out = { mix: true, kinds: {} };
      for (const L of [1, 2, 3, 6, 12, 25, 40]) {
        G.level = L; const n = {}; for (let i = 0; i < 4000; i++) { const t = alienType(); n[t] = (n[t] || 0) + 1; }
        if (!Object.keys(n).every(t => ALIENS[t])) out.mix = false;
        if (L === 1 && (n.charger || n.spewer)) out.mix = false;
      }
      startMission(5); G.diff = Object.assign({ speed: 1 }, DIFFS[2]); G.state = 'play'; G.maxAliens = 600; G.aliens.length = 0;
      const p = G.player;
      const test = (type, pen, kx, ky, ang) => { const a = spawnAlien(type, p.x + 300, p.y, true, true); a.ang = ang; a.hp = a.maxHp = 1e6; return damageAlien(a, 10, kx, ky, true, pen); };
      out.kinds.skitterHit = test('skitter', 1, 1, 0, 0);
      out.kinds.bruteRifleFront = test('brute', 1, 1, 0, Math.PI); // hit travelling +x onto a bug facing -x: from the front
      out.kinds.bruteRocketFront = test('brute', 4, 1, 0, Math.PI);
      out.kinds.bruteRear = test('brute', 1, 1, 0, 0); // facing +x, hit travelling +x: from behind
      out.kinds.fireIgnores = test('brute', null, 1, 0, Math.PI);
      return out;
    });
    check(r.mix, 'every level only picks real bugs, and level 1 has no chargers or spewers');
    check(r.kinds.skitterHit === 'hit', 'a rifle hit on a skitter is a plain hit (' + r.kinds.skitterHit + ')');
    check(r.kinds.bruteRifleFront === 'bounce', 'a rifle bounces off a brute’s front (' + r.kinds.bruteRifleFront + ')');
    check(r.kinds.bruteRocketFront !== 'bounce', 'a rocket does not bounce off a brute (' + r.kinds.bruteRocketFront + ')');
    check(r.kinds.bruteRear === 'crit', 'a hit on a brute’s back is a weak-spot hit (' + r.kinds.bruteRear + ')');
    check(r.kinds.fireIgnores !== 'bounce', 'fire ignores armour (' + r.kinds.fireIgnores + ')');
  }

  console.log('Veteran rank');
  {
    const r = await page.evaluate(() => {
      const o = {};
      o.r1 = rankOf(0).rank; o.r2 = rankOf(xpForRank(1)).rank; o.justUnder = rankOf(xpForRank(1) - 1).rank; o.max = rankOf(1e9).rank;
      SAVE.xp = 0; SAVE.prestige = 0; o.noPerk = !hasPerk('nade') && vetPay() === 0;
      SAVE.xp = [1, 2, 3].reduce((n, r) => n + xpForRank(r), 0); o.perk = hasPerk('nade') && !hasPerk('pay1') && maxNades() === 4 + Math.min(2, moduleLvl('armory')) + 1;
      SAVE.xp = 0; startMission(2); G.kills = 20; G.result = 'win'; G.carried = { c: 1, r: 0 }; endMission();
      o.gain = G.xpGain; o.after = SAVE.xp;
      SAVE.xp = 1e9; SAVE.prestige = 2; o.pay = Math.abs(vetPay() - (0.1 + 0.1 + 0.1)) < 1e-9;
      SAVE.xp = 0; SAVE.prestige = 0;
      return o;
    });
    check(r.r1 === 1 && r.r2 === 2 && r.justUnder === 1 && r.max === 20, 'ranks climb at the XP thresholds and stop at 20');
    check(r.noPerk && r.perk, 'perks unlock at their rank (grenade at rank 3, not before)');
    check(r.gain > 0 && r.after === r.gain, 'a mission pays XP, a win with 20 kills pays ' + r.gain);
    check(r.pay, 'prestige and high-rank perks add up in the sample bonus');
  }

  console.log('Commendations');
  {
    const r = await page.evaluate(() => {
      const o = {}, keep = JSON.stringify(SAVE), again = x => sanitizeSave(JSON.parse(JSON.stringify(x)));
      o.data = AW_LIST.length >= 40 && new Set(AW_LIST.map(d => d.id)).size === AW_LIST.length && AW_LIST.every(d => /^[a-z]{1,10}$/.test(d.id) && /^[a-z]{1,10}$/.test(d.key) && AW_CATS.some(c => c[0] === d.cat) && d.goals.length === 3 && d.goals[0] < d.goals[1] && d.goals[1] < d.goals[2] && d.text.includes('#') && /viewBox="0 0 48 48"/.test(awIcon(d, 1)) && !/undefined|"[BSHK]"/.test(awIcon(d, 1)));
      o.pay = AW_LIST.reduce((n, d) => n + [0, 1, 2].reduce((m, t) => m + awPay(d, t).c, 0), 0);
      // backfill: an old save's progress counts, and pays nothing
      replaceSave({ level: 12, best: 12, wins: 34, kills: 5000, deaths: 20, sector: 2, prestige: 1, samples: { c: 7, r: 2 }, medals: { 1: 'gold', 2: 'silver', 3: 'gold', 5: 'bronze' }, wpn: { dmr: { k: 900, a: {} } } });
      o.back = SAVE.samples.c === 7 && SAVE.samples.r === 2 && awTier('win') === 2 && awTier('swarm') === 2 && awTier('tithe') === 2 && awTier('gold') === 1 && awTier('dmr') === 2 && awTier('worm') === 1 && awTier('sector') === 1 && awTier('prest') === 1 && awTier('ext') === 0 && awTier('td') === 0;
      const t0 = JSON.stringify(SAVE.aw); awardsInit(); awardsStart(); o.once = JSON.stringify(SAVE.aw) === t0;
      o.trip = JSON.stringify(again(SAVE).aw) === t0;
      const bad = sanitizeSave({ aw: { n: { win: 'x', swarm: -4, '<b>': 3, hole: 7.9 }, t: { win: 9, 'a b': 1 }, s: ['nuke', 5, '<i>', 'nuke'], title: '<b>', rec: { 3: [90, 1e99, 5, 9, 'x'], x: [1], 4: 'no' } } }).aw;
      o.clean = JSON.stringify(bad) === JSON.stringify({ n: { win: 0, swarm: 0, hole: 7 }, t: { win: 3 }, s: ['nuke'], title: '', rec: { 3: [90, 1e6, 1, 3, 0, 0, 0] } });
      o.junk = [5, 'x', []].every(v => sanitizeSave({ aw: v }).aw === null);
      // a mission: events count once, a win pays each new tier once and keeps the bests
      replaceSave({ level: 1, best: 1, tutDone: true, difficulty: 2, aw: { n: { hole: 24, win: 4 }, t: {} } });
      startMission(1); G.state = 'play'; const p = G.player, foe = () => { const a = spawnAlien('skitter', p.x + 300, p.y, true); a.emerge = 0; return a; };
      p.cur = 2; damageAlien(foe(), 999, 1, 0, false, 1); G.ally = true; damageAlien(foe(), 999, 1, 0, false, 1); G.ally = false;
      G.blastSrc = 'your HG-1 Frag'; damageAlien(foe(), 999, 1, 0, false, 4); G.blastSrc = null; G.awArea = true; damageAlien(foe(), 999, 0, 0, true); G.awArea = false;
      const q = foe(); q.aggro = false; q.sus = 0; tryTakedown(q, p);
      const R = AW.run; o.kinds = R.swarm === 5 && R.side === 1 && R.ally === 1 && R.nade === 1 && R.strike === 1 && R.td === 1 && R.fist === 1;
      awTick('hole', 2);
      G.carried = { c: 0, r: 0 }; G.clock = 300; G.result = 'win'; endMission();
      const ids = G.awards.map(a => a.id), pay = G.awards.reduce((n, a) => n + a.pay.c, 0);
      o.won = ids.includes('hole1') && ids.includes('win1') && SAVE.samples.c === pay && SAVE.aw.n.win === 5 && SAVE.aw.n.hard === 1 && SAVE.aw.n.clean === 1 && G.awards.every(a => a.name && a.text && /<svg/.test(a.icon));
      o.pb = SAVE.pb.kills === G.kills && awVal(AW_BY.best) === G.kills && !('best' in SAVE.aw.n);
      o.rec = SAVE.aw.rec[1].join() === [300, G.kills, 1, 0, 0, 3, 0].join();
      const c = SAVE.samples.c; awardsAfterMission(true); o.noDouble = SAVE.samples.c === c && SAVE.aw.n.win === 5 && JSON.parse(localStorage.getItem(STORE_KEY)).aw.t.win === 1;
      // practice never counts; quitting keeps the count; the next ones are open and sorted
      G.settled = false; startMission(1); G.tut = { i: 0 }; awTick('hole', 50); o.practice = !AW.run.hole; G.tut = null; awTick('stim', 3); quitPenalty(); o.quit = SAVE.aw.n.stim === 3;
      const nx = awardsNext(5); o.next = nx.length === 5 && nx.every((a, i) => a.at < a.of && (!i || a.at / a.of <= nx[i - 1].at / nx[i - 1].of));
      // titles and trims only when earned
      SAVE.aw.title = 'worm'; const t1 = awTitle(); SAVE.aw.t.worm = 1; o.title = t1 === 'Recruit' && awTitle() === 'Choirbreaker';
      o.trim = !trimAllowed(SAVE, 'garnet') && (() => { for (const d of AW_LIST.slice(0, 12)) SAVE.aw.t[d.id] = 3; return trimAllowed(SAVE, 'garnet') && !trimAllowed(SAVE, 'cobalt'); })();
      o.stars = vetStars(VET_FULL) === 0 && vetStars(VET_FULL + VET_STAR) === 1 && rankOf(VET_FULL).rank === VET_MAX && rankOf(VET_FULL - 1).rank === VET_MAX - 1;
      o.ins = [1, 4, 5, 12, 17, 19, 20].every(k => /<svg/.test(rankInsignia(k, 3)) && !/NaN|undefined/.test(rankInsignia(k, 3)));
      // the view: every category lists its cards, a title can be worn
      G.state = 'menu'; showStart(); setBriefTab('awards');
      o.view = TERM.tabId === 'awards' && AW_CATS.every(([c]) => { TERM.go('systems', 'awards', c, true); return document.querySelectorAll('#tBody .aw-card').length === AW_LIST.filter(d => d.cat === c).length; });
      document.querySelector('#tBody [data-title="hole"]').click(); o.wear = SAVE.aw.title === 'hole' && document.querySelector('.t-rank small').textContent === 'Hole Plugger';
      setBriefTab('settings'); o.svc = !!document.querySelector('.sys-rank .rk-ins') && !!document.querySelector('#vetPrestige');
      replaceSave(JSON.parse(keep)); setBriefTab('mission'); startMission(SAVE.level); G.state = 'menu';
      return o;
    });
    check(r.data && r.pay < 400, r.pay + ' common samples in total for every commendation; each has three rising goals, text and a drawn icon');
    check(r.back && r.once && r.trip, 'an old save is credited once for what it proves, without pay, and survives a save and load');
    check(r.clean && r.junk, 'damaged commendation data is repaired or dropped');
    check(r.kinds, 'kills count for the weapon, sentry, throwable, strike or takedown that made them');
    check(r.won && r.rec && r.noDouble && r.pb, 'a win pays each new tier once and records time, kills and the medal by difficulty; the one-mission records are read from SAVE.pb');
    check(r.practice && r.quit && r.next, 'training does not count, quitting keeps the count, and the closest commendations come sorted');
    check(r.title && r.trim && r.stars && r.ins, 'titles and trims need their tiers; service stars start past the last rank');
    check(r.view && r.wear && r.svc, 'the Commendations tab lists every category, a title can be worn, and Settings shows the insignia');
    if (Object.values(r).some(v => v === false)) console.log(r);
  }

  console.log('Bug variants and music');
  {
    const r = await page.evaluate(() => {
      const o = {}; window.__faction = 'bugs'; // campaign paths: even missions are Tithe worlds
      startMission(2); G.maxAliens = 2000; G.aliens.length = 0;
      for (let i = 0; i < 300; i++) { spawnAlien('hunter', 100, 100, false, true); spawnAlien('skitter', 100, 100, false, true); }
      o.earlyVariants = G.aliens.filter(a => a.stalk || a.shield).length;
      startMission(10); G.maxAliens = 2000; G.aliens.length = 0;
      for (let i = 0; i < 300; i++) { spawnAlien('hunter', 100, 100, false, true); spawnAlien('skitter', 100, 100, false, true); }
      o.stalkers = G.aliens.filter(a => a.stalk).length; o.shields = G.aliens.filter(a => a.shield).length; o.badType = G.aliens.some(a => (a.stalk && a.type !== 'hunter') || (a.shield && a.type !== 'skitter'));
      const sh = G.aliens.find(a => a.shield); sh.hp = sh.max = 1e6; sh.ang = Math.PI;
      o.front = damageAlien(sh, 10, 1, 0, true, 1); o.back = damageAlien(sh, 10, -1, 0, true, 1); o.blast = damageAlien(sh, 10, 1, 0, true, 5);
      const st = G.aliens.find(a => a.stalk), p = G.player; st.x = p.x + 500; st.y = p.y; st.reveal = 0; st.burn = 0; st.slow = 0; st.stun = 0;
      o.hidden = !stalkerSeen(st); st.burn = 2; o.burning = stalkerSeen(st); st.burn = 0; st.x = p.x + 50; o.close = stalkerSeen(st); st.x = p.x + 500;
      damageAlien(st, 1, 1, 0, false, 5); o.hurt = stalkerSeen(st);
      window.__faction = null;
      return o;
    });
    check(r.earlyVariants === 0, 'no variants before mission 4');
    check(r.stalkers > 0 && r.shields > 0 && !r.badType, 'later missions mix in Stalkers (hunters) and Shield Skitters (' + r.stalkers + ' and ' + r.shields + ' of 300 each)');
    check(r.front === 'bounce' && r.back === 'hit' && r.blast !== 'bounce', 'a Shield Skitter bounces rifle fire from the front, not from behind, and not a blast');
    check(r.hidden && r.burning && r.close && r.hurt, 'a Stalker is hidden until it burns, comes close or is hurt');
    await page.mouse.click(300, 300);
    const au = await page.evaluate(async () => {
      AU.init(); await new Promise(r => setTimeout(r, 300)); let ok = !!AU.ctx;
      try { for (const m of [{}, { tension: 0.8 }, { boss: true }, { final: true, left: 4 }, null]) for (let i = 0; i < 20; i++) AU.update(0.05, false, false, 1, false, m); AU.play('victory'); AU.play('killtick', 5); AU.play('crit'); } catch (e) { return 'threw ' + e.message; }
      return ok ? 'ok' : 'no audio context';
    });
    check(au === 'ok', 'every music mood runs without errors (' + au + ')');
  }

  console.log('Feedback, caps and menu options');
  {
    const r = await page.evaluate(async () => {
      const o = {};
      deploy(); __g.god();
      await new Promise(res => { const t0 = performance.now(), iv = setInterval(() => { if ((G.state === 'play' && G.player.dropT <= 0 && !G.intro) || performance.now() - t0 > 15000) { clearInterval(iv); res(); } }, 100); });
      G.aliens.length = 0; G.maxAliens = 500; const p = G.player;
      G.fires.length = 0; for (let i = 0; i < 200; i++) G.fires.push({ x: 0, y: 0, r: 10, life: 9, max: 9 });
      updateCallins(0.016); o.fires = G.fires.length;
      G.fires.length = 0;
      G.stat.fire = 0.5; G.stat.gas = 0.5; G.stat.bile = 0.5; G.stat.stim = 0.5;
      const h = spawnAlien('hunter', p.x + 150, p.y, true, true); h.emerge = 0; h.stT = 0; h.atkT = 5;
      let lane = false; for (let i = 0; i < 90 && !lane; i++) { await new Promise(r => setTimeout(r, 16)); if (h.state === 1) lane = true; }
      o.lane = lane; await new Promise(r => setTimeout(r, 120)); o.statDecayed = G.stat.fire < 0.5;
      SAVE.acc.sticky = true; CM.open = false; input.onDown('Space', {}); o.open1 = CM.open; input.onUp('Space'); o.stillOpen = CM.open; input.onDown('Space', {}); o.closed = !CM.open;
      SAVE.acc.sticky = false; input.onDown('Space', {}); o.holdOpen = CM.open; input.onUp('Space'); o.holdClosed = !CM.open;
      o.sticky = sanitizeSave({ acc: { sticky: true } }).acc.sticky === true && sanitizeSave({}).acc.sticky === false;
      return o;
    });
    check(r.fires <= 80, 'the fire patch list is capped (' + r.fires + ' of 200)');
    check(r.lane, 'a hunter crouches before its leap (the warning lane is drawn from that state)');
    check(r.statDecayed, 'status washes fade out');
    check(r.open1 && r.stillOpen && r.closed, 'Toggle mode: Space opens the stratagem menu, releasing keeps it open, Space again closes it');
    check(r.holdOpen && r.holdClosed, 'Hold mode: releasing Space closes the menu');
    check(r.sticky, 'the menu option is saved and defaults to Hold');
  }

  console.log('Armour sets');
  {
    const r = await page.evaluate(() => {
      const o = {}, keep = { armour: SAVE.armour, unlocked: SAVE.unlocked && SAVE.unlocked.slice() };
      o.def = sanitizeSave({}).armour === DEFAULT_ARMOUR && sanitizeSave({ armour: 5 }).armour === DEFAULT_ARMOUR;
      const w = ARMOUR_WT[ARMOUR_BY_ID[DEFAULT_ARMOUR].wt]; o.neutral = w.spd === 1 && w.stam === 1 && w.dmg === 1 && ARMOUR_BY_ID[DEFAULT_ARMOUR].pas === 'none';
      o.valid = ARMOURS.every(a => ARMOUR_WT[a.wt] && ARMOUR_PAS[a.pas] && /^#[0-9a-f]{6}$/i.test(a.col)) && ['light', 'medium', 'heavy'].every(k => ARMOURS.filter(a => a.wt === k).length >= 2);
      o.noClash = ARMOURS.every(a => !CALLIN_BY_ID[a.id] && !WEAPONS[a.id]);
      isUnlocked('x'); SAVE.unlocked = SAVE.unlocked.filter(id => id !== 'bulwark'); SAVE.armour = 'bulwark'; o.lockedFalls = armourId() === DEFAULT_ARMOUR;
      SAVE.armour = 'nope'; o.badFalls = armourId() === DEFAULT_ARMOUR;
      const n0 = maxNades(), s0 = maxStims();
      SAVE.unlocked.push('bulwark', 'mender', 'anvil', 'skein'); SAVE.armour = 'bulwark'; o.nades = maxNades() - n0; o.heavy = armourWt().dmg < 1 && armourWt().spd < 1;
      SAVE.armour = 'mender'; o.stims = maxStims() - s0;
      SAVE.armour = 'skein'; o.light = armourWt().spd > 1 && armourWt().dmg > 1 && armourHas('quiet');
      o.tips = ARMOURS.every(a => armourTip(a).includes(ARMOUR_PAS[a.pas].name));
      SAVE.armour = keep.armour; SAVE.unlocked = keep.unlocked;
      return o;
    });
    check(r.def && r.neutral, 'the default armour is the Oath Line with no stat change or passive');
    check(r.valid && r.noClash, 'armour sets in every weight class, with valid passives, colours and unique ids');
    check(r.lockedFalls && r.badFalls, 'a locked or unknown armour falls back to the default');
    check(r.nades === 2 && r.stims === 2, 'Bandolier gives +2 grenades and Field Kit +2 stims');
    check(r.heavy && r.light, 'heavy is slower and tougher, light faster and frailer');
    check(r.tips, 'every armour tooltip names its passive');
  }

  console.log('Sidearms and throwables');
  {
    const r = await page.evaluate(() => {
      const o = {};
      const sv = sanitizeSave({ sidearm: 'revolver', nade: 'smokecan' }); o.save = sv.sidearm === 'revolver' && sv.nade === 'smokecan' && sanitizeSave({}).sidearm === 'pistol' && sanitizeSave({}).nade === 'frag';
      SAVE.sidearm = 'revolver'; SAVE.nade = 'stunnade'; o.locked = sidearmId() === 'pistol' && nadeId() === 'frag'; // locked picks fall back
      SAVE.unlocked = (SAVE.unlocked || START_UNLOCKED.slice()).concat(['revolver', 'mpistol', 'contact', 'firebrand', 'stunnade', 'smokecan']);
      SAVE.sidearm = 'mpistol'; SAVE.nade = 'smokecan'; startMission(2); G.state = 'play'; G.aliens.length = 0;
      const p = G.player; p.dropT = 0; G.intro = null;
      o.slot = p.weapons[2] && p.weapons[2].id === 'mpistol' && maxNades() === 4 + Math.min(2, moduleLvl('armory')) + THROWABLES.smokecan.extra + (hasPerk('nade') ? 1 : 0);
      swapWeapon(2); o.drawn = p.cur === 2 && p.fireT <= 0.1; swapWeapon(2); o.back = p.cur === 0;
      // a burst: one click fires exactly three rounds
      swapWeapon(2); p.fireT = 0; const w = p.weapons[2], a0 = w.ammo; mouse.down = true; mouse.consumed = false;
      for (let i = 0; i < 30; i++) updatePlayer(0.016); mouse.down = false; for (let i = 0; i < 30; i++) updatePlayer(0.016);
      o.burst = a0 - w.ammo;
      // endless spare magazines
      w.ammo = 0; const m0 = w.mags; startReload(); for (let i = 0; i < 120; i++) updatePlayer(0.016); o.inf = w.ammo === w.def.mag && w.mags === m0;
      // fires one-handed while carrying
      o.oneHand = SIDEARMS.every(k => (WEAPONS[k].oneHand || WEAPONS[k].both) && WEAPONS[k].inf && AU.names().includes(WEAPONS[k].sound));
      // out of ammo on the primary falls back to the sidearm
      swapWeapon(0); p.weapons[0].ammo = 0; p.weapons[0].mags = 0; p.fireT = 0; mouse.down = true; updatePlayer(0.016); mouse.down = false; o.fallback = p.cur === 2;
      // smoke blocks line of sight; stun grenade stuns; frag in a bug hole seals it, smoke doesn't
      const x = p.x + 300, y = p.y; o.losBefore = lineOfSight(p.x, p.y, x, y);
      nadeBlast({ x: p.x + 150, y: p.y, k: 'smokecan' }); for (let i = 0; i < 80; i++) updateSmokes(0.016);
      o.smoke = !lineOfSight(p.x, p.y, x, y);
      const b = spawnAlien('brute', p.x + 200, p.y + 200, true, true); b.emerge = 0; buildAlienGrid(); nadeBlast({ x: b.x, y: b.y, k: 'stunnade' }); o.stun = b.stun > 1.5;
      const n = G.world.nests[0], h = n.holes.find(q => !q.dead);
      G.nades.push({ x: h.x + 10, y: h.y, sx: h.x + 10, sy: h.y, tx: h.x + 10, ty: h.y, t: 0, flight: 0.01, fuse: 1.1, k: 'smokecan' });
      for (let i = 0; i < 90; i++) updateEffects(0.016); o.smokeHole = !h.dead;
      G.nades.push({ x: h.x + 10, y: h.y, sx: h.x + 10, sy: h.y, tx: h.x + 10, ty: h.y, t: 0, flight: 0.01, fuse: 1.6, k: 'frag' });
      for (let i = 0; i < 90; i++) updateEffects(0.016); o.fragHole = h.dead;
      SAVE.sidearm = 'pistol'; SAVE.nade = 'frag';
      return o;
    });
    check(r.save, 'sidearm and throwable picks survive sanitizeSave, with defaults');
    check(r.locked, 'locked picks fall back to the Steward and frag');
    check(r.slot, 'the sidearm sits in slot 3 and the throwable changes the grenade count');
    check(r.drawn && r.back, 'key 3 draws the sidearm fast and puts it away again');
    check(r.burst === 3, 'the Hornet fires a three-round burst per click (' + r.burst + ')');
    check(r.inf, 'sidearm reloads never use up spare magazines');
    check(r.oneHand, 'every sidearm is one-handed (or says it needs both hands), endless and has its own sound');
    check(r.fallback, 'an empty primary falls back to the sidearm');
    check(r.losBefore && r.smoke, 'a smoke cloud blocks line of sight');
    check(r.stun, 'a stun grenade stuns a brute');
    check(r.smokeHole && r.fragHole, 'smoke bounces off a bug hole, a frag seals it');
  }

  console.log('Walker');
  {
    const r = await page.evaluate(() => {
      const o = {};
      startMission(3); G.state = 'play'; G.aliens.length = 0; G.tut = null; const p = G.player; p.dropT = 0; G.cd = {};
      const c = CALLIN_BY_ID.walker; o.icon = !!ICON[c.icon]; o.uses = usesLeft(c) === 2 && callinReady(c);
      const wk = spawnWalker(p.x + 40, p.y); wk.deploy = 0;
      o.board = walkerInteract(p) && p.mech === wk && p.r > 13;
      const hp0 = p.hp; hurtPlayer(50, false, p.x + 30, p.y); o.soak = p.hp === hp0 && wk.hp < wk.maxHp;
      for (let i = 0; i < 4; i++) { const a = spawnAlien('skitter', wk.x + Math.cos(wk.legA) * 12, wk.y + Math.sin(wk.legA) * 12, true, true); a.emerge = 0; }
      buildAlienGrid(); walkerCrush(wk); o.crush = G.aliens.filter(a => a.hp > 0).length === 0;
      walkerKey('KeyE'); o.exit = !p.mech && p.r === 13 && wk.pilot === false;
      walkerInteract(p); hurtPlayer(1e6, false); o.eject = !p.mech && !p.dead && wk.doom > 0;
      G.uses.walker = 2; o.limit = !callinReady(c) && notReadyReason(c) === 'None left';
      startMission(4); o.clean = G.walkers.length === 0 && !G.player.mech && !(G.uses.walker);
      return o;
    });
    check(r.icon && r.uses, 'the walker stratagem has an icon and 2 uses');
    check(r.board, 'E next to a landed walker boards it (bigger hitbox)');
    check(r.soak, 'damage goes to the walker, not the pilot');
    check(r.crush, 'walking into skitters crushes them');
    check(r.exit, 'E climbs out');
    check(r.eject, 'a breached walker ejects the pilot alive and counts down to its blast');
    check(r.limit, 'no third walker in one mission');
    check(r.clean, 'walkers and uses do not carry over to the next mission');
  }

  console.log('Dustjack rover (05c-rover)');
  {
    const r = await page.evaluate(() => {
      const o = {};
      startMission(3); G.state = 'play'; G.aliens.length = 0; G.tut = null; const p = G.player; p.dropT = 0; G.cd = {}; p.inv = 0;
      const c = CALLIN_BY_ID.rover; o.icon = !!ICON[c.icon] && !!WSIL.rover; o.uses = usesLeft(c) === 3 && callinReady(c) && !!UNLOCK_COST.rover && CALLINS.indexOf(c) === CALLINS.indexOf(CALLIN_BY_ID.walker) + 1;
      // physics (pure step): accelerates along the nose up to top speed, pivots only slowly from a stop, U-turns toward the stick (no reverse gear), drifts with the handbrake
      const t = { x: 0, y: 0, a: 0, vx: 0, vy: 0, steer: 0 };
      roverStep(t, 1, 0, false, 0.5, 1); const v1 = t.vx; for (let i = 0; i < 200; i++) roverStep(t, 1, 0, false, 0.05, 1);
      o.accel = v1 > 50 && v1 < ROVER.maxSpd && Math.abs(t.vx - ROVER.maxSpd) < 1 && Math.abs(t.vy) < 1e-6;
      const s0 = { x: 0, y: 0, a: 0, vx: 0, vy: 0, steer: 0 }; roverStep(s0, 0, 1, false, 0.1, 1); o.noSpin = s0.a > 0 && s0.a < ROVER.turn * 0.1 * 0.6 + 1e-9; // S points down the screen: it turns that way, no snap
      roverStep(t, 0, 1, false, 0.1, 1); o.turn = t.a > 0.2; // fast: turns quickly toward the stick
      const b = { x: 0, y: 0, a: 0, vx: 300, vy: 0, steer: 0 }; for (let i = 0; i < 80; i++) roverStep(b, -1, 0, false, 0.05, 1);
      o.brake = Math.abs(angDiff(b.a, Math.PI)) < 0.05; o.rev = b.vx < -100 && Math.abs(b.vy) < 40; // A heads left: it swings round and drives that way
      { const d = { x: 0, y: 0, a: 0, vx: 0, vy: 0, steer: 0 }; for (let i = 0; i < 60; i++) roverStep(d, 0, -1, false, 0.05, 1); o.screenUp = d.vy < -100 && Math.abs(d.a + Math.PI / 2) < 0.05; } // W drives up the screen
      const g1 = { x: 0, y: 0, a: 0, vx: 0, vy: 300, steer: 0 }, g2 = { x: 0, y: 0, a: 0, vx: 0, vy: 300, steer: 0 };
      roverStep(g1, 0, 0, false, 0.1, 1); roverStep(g2, 0, 0, true, 0.1, 1); o.drift = Math.abs(g2.vy) > Math.abs(g1.vy) * 1.5;
      // board, soak, ram, crash, exit
      const rv = spawnRover(p.x + 30, p.y); rv.deploy = 0;
      o.board = roverInteract(p) && p.car === rv && rv.driver && p.r === ROVER.r;
      const hp0 = p.hp, rh0 = rv.hp; hurtPlayer(50, false, p.x + 30, p.y); o.soak = rv.hp < rh0 && p.hp < hp0 && hp0 - p.hp <= (rh0 - rv.hp) * 0.5;
      rv.a = 0; rv.x = p.x; rv.y = p.y;
      const sk = spawnAlien('skitter', rv.x + 30, rv.y, true, true); sk.emerge = 0; sk.d = ALIENS.skitter;
      rv.vx = 60; rv.vy = 0; buildAlienGrid(); roverRam(rv, 0.016); o.slow = sk.hp > 0;
      sk.ramT = 0; sk.x = rv.x + 30; sk.y = rv.y; rv.vx = 350; buildAlienGrid(); roverRam(rv, 0.016); o.runOver = sk.hp <= 0;
      G.aliens.length = 0;
      const br = spawnAlien('brute', rv.x + 40, rv.y, true, true); br.emerge = 0; br.x = rv.x + 40; br.y = rv.y; const bh = br.hp, ch = rv.hp;
      rv.vx = 350; buildAlienGrid(); roverRam(rv, 0.016); o.heavy = br.hp < bh && rv.hp < ch && rv.vx < 100;
      G.aliens.length = 0;
      const rk = { x: rv.x + 60, y: rv.y, r: 30 }; const keep = rocksAt; rocksAt = () => [rk]; rv.vx = 380; rv.vy = 0; const ch2 = rv.hp;
      rv.x += 30; roverCollide(rv); rocksAt = keep; o.crash = rv.vx < 0 && rv.hp < ch2 && Math.hypot(rv.x - rk.x, rv.y - rk.y) >= 30 * 0.95 + ROVER.r - 0.01;
      rv.vx = rv.vy = 0; roverKey('KeyE'); o.exit = !p.car && p.r === 13 && !rv.driver;
      // destroyed with the driver inside: ejected (alive), the rover is gone and blew up
      roverInteract(p); p.hp = 100; p.inv = 0; G.booms.length = 0; hurtPlayer(1e4 / G.diff.dmg, false); buildAlienGrid(); updateRovers(0.016);
      o.eject = !p.car && !G.rovers.includes(rv) && rv.dead && G.booms.length > 0;
      // empty rovers take blast damage; uses and rovers reset per mission
      const r2 = spawnRover(p.x + 300, p.y); r2.deploy = 0; buildAlienGrid(); explode(r2.x, r2.y, 60, 200, true, true); o.blast = r2.hp < r2.maxHp;
      G.uses.rover = 3; o.limit = !callinReady(c) && notReadyReason(c) === 'None left';
      startMission(4); o.clean = G.rovers.length === 0 && !G.player.car && !(G.uses.rover);
      return o;
    });
    check(r.icon && r.uses, 'the rover stratagem has an icon, 3 uses, an unlock cost and sits after the walker');
    check(r.accel && r.noSpin && r.turn && r.screenUp, 'it accelerates to top speed along its nose; W/A/S/D drive up/left/down/right on the screen');
    check(r.brake && r.rev, 'pushing the other way swings the rover round and drives that way (no reverse gear)');
    check(r.drift, 'the handbrake keeps sideways speed: it drifts');
    check(r.board && r.soak, 'E boards it; hits land on the rover and only a share reaches the driver');
    check(r.slow && r.runOver, 'slow bumps shove a skitter, a fast hit runs it over');
    check(r.heavy, 'ramming a brute hurts both and stops the rover');
    check(r.crash, 'a fast rock hit bounces it off and dents it');
    check(r.exit && r.eject, 'E gets out; a wrecked rover ejects the driver alive and explodes');
    check(r.blast, 'an empty rover takes blast damage');
    { // aim zoom + walker steering
      const z = await page.evaluate(() => {
        const o = {}, fac0 = window.__faction; window.__faction = 'bugs'; startMission(3); G.state = 'play'; G.aliens.length = 0; buildAlienGrid(); G.tut = null; const p = G.player; p.dropT = 0; G.intro = null;
        const run = () => { for (let i = 0; i < 200; i++) updateZoom(0.05); return G.zoom; };
        p.weapons[1] = makeWeapon('ccannon'); p.cur = 1; o.cc = run();
        p.cur = 0; o.rifle = run();
        p.weapons[1] = makeWeapon('rail'); p.cur = 1; o.rail = run();
        p.emp = { d: EMP_DEF.atnest }; o.cannon = run(); p.emp = { d: EMP_DEF.hmgnest }; o.hmg = run(); p.emp = null;
        p.cur = 0; run();
        // walker: W walks up the screen with the legs swung round quickly
        const wk = spawnWalker(p.x, p.y); wk.deploy = 0; wk.legA = 0; const y0 = wk.y; boardWalker(p, wk); p.weapons[1] = null;
        keys.KeyW = true; for (let i = 0; i < 40; i++) pilotWalker(p, 0.05); keys.KeyW = false;
        o.up = wk.y < y0 - 20 && Math.abs(wk.legA + Math.PI / 2) < 0.05 && wk.vy < -60 && Math.abs(wk.vx) < 20;
        return o;
      });
      check(z.cc < 0.5 && z.rail < 0.5 && z.cannon <= 0.42 && z.hmg < 0.55 && z.rifle > 0.99, 'long-range guns and manned emplacements pull the camera far out, the rifle does not');
      check(z.up, 'the walker walks up the screen on W with its legs swung round');
    }
    check(r.limit && r.clean, 'three per mission, nothing carries over');
  }

  console.log('Emplacements, barrier wall and pings (05c-emplace)');
  {
    const r = await page.evaluate(() => {
      const o = {};
      startMission(3); G.state = 'play'; G.aliens.length = 0; G.tut = null; const p = G.player; p.dropT = 0; p.inv = 0; G.cd = {};
      o.defs = ['hmgnest', 'atnest', 'barrier'].every(id => CALLIN_BY_ID[id] && ICON[CALLIN_BY_ID[id].icon] && UNLOCK_COST[id] && CALLIN_BY_ID[id].cat === 'defense');
      // HMG: man, heat, shield, leave
      const e = spawnEmplace('hmgnest', p.x + 40, p.y); e.deploy = 0; e.base = e.gun = 0;
      o.man = empInteract(p) && p.emp === e && e.man && Math.hypot(p.x - (e.x - e.d.seat), p.y - e.y) < 1;
      o.traverse = ['hmgnest', 'atnest'].map(id => {
        const mount = { base: 0, gun: 0 }, d = EMP_DEF[id], dt = 0.05;
        const aim = direction => {
          const want = Math.atan2(Math.sin(direction), Math.cos(direction));
          for (let i = 0; i < 20; i++) empAim(mount, d, want, dt);
          return Math.abs(angDiff(mount.gun, want)) < 1e-6;
        };
        const rate = Math.abs(empAim(mount, d, Math.PI / 4, dt) - d.turn * dt) < 1e-6;
        const steps = Array.from({ length: 8 }, (_, i) => (i + 1) * Math.PI / 4);
        const clockwise = steps.every(aim) && Math.abs(mount.gun - TAU) < 1e-6;
        const counterclockwise = steps.every(step => aim(TAU - step)) && Math.abs(mount.gun) < 1e-6;
        return { id, rate, clockwise, counterclockwise };
      });
      const h = { heat: 0, over: false, fireT: 0, coolT: 0 }; let shots = 0, t = 0;
      while (!h.over && t < 20) { if (heatStep(h, e.d, 0.016, true)) shots++; t += 0.016; }
      o.over = h.over && shots > 40 && shots < 70;
      let fired = false; for (let i = 0; i < 60; i++) fired = heatStep(h, e.d, 0.016, true) || fired; o.locked = !fired;
      for (let i = 0; i < 400; i++) heatStep(h, e.d, 0.016, false); o.cooled = !h.over && h.heat === 0;
      const hp0 = p.hp, ehp = e.hp; hurtPlayer(20, false, e.x + 200, e.y); o.shield = p.hp === hp0 && e.hp < ehp;
      hurtPlayer(20, false, e.x - 200, e.y); o.back = p.hp < hp0;
      o.swallow = empKey('KeyG') && p.emp === e; empKey('KeyE'); o.leave = !p.emp && !e.man;
      // cannon shells
      const c = { ammo: 14, load: 0 }; let n = 0; for (let i = 0; i < 2000; i++) if (shellStep(c, EMP_DEF.atnest, 0.05, true)) n++; o.shells = n === 14 && c.ammo === 0;
      // wall: blocks a hunting bug and gets chewed, stops enemy shots, takes blasts, breaks
      p.x -= 400;
      const w = spawnEmplace('barrier', p.x + 300, p.y); w.deploy = 0;
      const a = spawnAlien('skitter', w.x + 2, w.y, true, true); a.emerge = 0; a.atkT = 0; a.aggro = true;
      const whp = w.hp; empPush(a); o.block = Math.sqrt(empDist2(w, a.x, a.y)) >= w.d.th + a.r - 0.01 && w.hp < whp;
      const ca = Math.cos(w.base), sa = Math.sin(w.base);
      const b = fireBullet(w.x + ca * 80, w.y + sa * 80, w.base + Math.PI, 400, 10, 1, 2, null, '#c8ff3a'); const w1 = w.hp;
      for (let i = 0; i < 30 && b.on; i++) updateBullets(0.016); o.shot = !b.on && w.hp < w1;
      const w2 = w.hp; empBlast(w.x, w.y, 80, 300); o.blast = w.hp < w2;
      w.hp = 0; updateEmplace(0.016); o.broke = !EMP.list.includes(w);
      // pings
      o.mark = pingAt(p.x + 500, p.y, null) === 'mark' && objPoints().some(q => q[5] === 'wp');
      o.clear = pingAt(p.x + 520, p.y, null) === 'clear' && !PING.wp;
      G.aliens.length = 0; const t2 = spawnAlien('brute', p.x + 300, p.y + 300, false, true); t2.emerge = 0;
      o.pick = pingTarget(t2.x + t2.r + 5, t2.y) === t2;
      o.tag = pingAt(t2.x, t2.y, t2) === 'tag' && objPoints().some(q => q[5] === 'tag');
      o.untag = pingAt(t2.x, t2.y, t2) === 'untag' && PING.tags.length === 0;
      pingAt(t2.x, t2.y, t2); pingAt(p.x + 900, p.y, null); pingStep(PING_TAG + 0.1); o.expire = PING.tags.length === 0 && !!PING.wp;
      pingStep(PING_WP); o.expireWp = !PING.wp;
      spawnEmplace('atnest', p.x + 60, p.y); pingAt(p.x + 100, p.y, null);
      startMission(4); o.clean = EMP.list.length === 0 && !PING.wp && !G.player.emp;
      return o;
    });
    check(r.defs, 'HMG nest, Anchor cannon and Breakwater wall are defense stratagems with icons and unlock costs');
    check(r.man, 'E mans a landed gun from its seat');
    for (const { id, rate, clockwise, counterclockwise } of r.traverse) {
      check(rate && clockwise && counterclockwise, id + ' turns a full circle in both directions at its configured speed');
    }
    check(r.over && r.locked && r.cooled, 'the HMG overheats after about 55 rounds, locks until it has cooled right down');
    check(r.shield && r.back, 'frontal hits land on the gun shield, hits from behind reach the gunner');
    check(r.swallow && r.leave, 'kit keys do nothing while manning; E leaves');
    check(r.shells, 'the cannon fires exactly its 14 shells');
    check(r.block && r.shot && r.blast, 'the wall blocks and is chewed by hunting bugs, stops enemy shots and takes blast damage');
    check(r.broke, 'a wall at 0 HP is removed');
    check(r.mark && r.clear, 'a ground ping sets a waypoint marker; pinging near it clears it');
    check(r.pick && r.tag && r.untag, 'pinging a bug tags it (on the markers), pinging it again untags it');
    check(r.expire && r.expireWp, 'tags and waypoints expire on their own');
    check(r.clean, 'emplacements and pings do not carry over to the next mission');
  }

  console.log('Round-6 stratagems (05d-arsenal)');
  {
    const r = await page.evaluate(() => {
      const o = {};
      startMission(3); G.state = 'play'; G.aliens.length = 0; G.tut = null; const p = G.player; p.dropT = 0; p.inv = 0; G.cd = {};
      o.defs = ['kestrel', 'stormrod', 'lance', 'creep', 'veil', 'pavise'].every(id => CALLIN_BY_ID[id] && ICON[CALLIN_BY_ID[id].icon] && UNLOCK_COST[id] && CALLIN_BY_ID[id].desc) && WEAPONS.kestrel && PACKS.pavise && WSIL.kestrel;
      o.shapes = !!strikeShape(CALLIN_BY_ID.lance) && !!strikeShape(CALLIN_BY_ID.creep).along && !!strikeShape(CALLIN_BY_ID.veil);
      // the barrage lane starts ahead of the beacon, away from the thrower
      { const sh = strikeShape(CALLIN_BY_ID.creep); o.lane = inShape(sh, 0, 0, 0, 300, 0, 0) && !inShape(sh, 0, 0, 0, -200, 0, 0) && !inShape(sh, 0, 0, 0, 300, 300, 0); }
      // lock: small bugs never; a heavy fills over 1 s; switching starts again
      const sk = spawnAlien('skitter', p.x + 200, p.y, false, true), br = spawnAlien('brute', p.x + 200, p.y + 80, false, true);
      o.small = !arsBig(sk) && arsBig(br);
      const L = { t: null, k: 0 }; let n = 0; while (!lockStep(L, br, 0.05)) n++;
      o.lockT = n >= 18 && n <= 20; lockStep(L, sk, 0.05); o.reset = L.k < 0.1 && L.t === sk;
      // a guided missile turns into a target off to the side
      G.aliens.length = 0; const tg = spawnAlien('brute', p.x + 250, p.y + 160, false, true); tg.emerge = 0; tg.hp = tg.max = 99999;
      p.ang = 0; const b = launchMissile(p, WEAPONS.kestrel, tg); const hp0 = tg.hp;
      for (let i = 0; i < 120 && b.on; i++) { buildAlienGrid(); steerMissiles(1 / 60); updateBullets(1 / 60); }
      o.guided = tg.hp < hp0 - 1000;
      // the lance picks the heaviest enemy near the beacon on every faction
      o.lance = {};
      for (const f of ['bugs', 'tithe', 'coda']) {
        window.__faction = f; startMission(6); G.state = 'play'; G.tut = null; G.aliens.length = 0; G.maxAliens = 2000; const q = G.player; q.dropT = 0; q.inv = 0;
        const small = spawnAlien('skitter', q.x + 500, q.y, false, true), big = spawnAlien('brute', q.x + 560, q.y + 60, false, true); small.emerge = big.emerge = 0;
        big.hp = big.max = 2500; if (big.shp) big.shp = big.shMax = 300;
        buildAlienGrid(); const t = fireLance({ x: q.x + 520, y: q.y, c: CALLIN_BY_ID.lance });
        o.lance[f] = t === big && big.hp <= 0;
      }
      window.__faction = null;
      // the pylon zaps a chain of enemies, and you if you stand close
      startMission(3); G.state = 'play'; G.tut = null; G.aliens.length = 0; const q = G.player; q.dropT = 0; q.inv = 0;
      const tw = spawnTower('stormrod', q.x + 400, q.y); tw.deploy = 0;
      const hs = [0, 1, 2].map(i => { const a = spawnAlien('hunter', tw.x + 80 + i * 60, tw.y, false, true); a.emerge = 0; a.hp = a.max = 9999; return a; });
      buildAlienGrid(); o.chain = towerZap(tw) === 3 && hs.every(a => a.hp < 9999);
      G.aliens.length = 0; buildAlienGrid(); q.x = tw.x + 30; q.y = tw.y; const php = q.hp; o.self = towerZap(tw) === 'player' && q.hp < php;
      q.hp = 100; q.proneT = 1; o.prone = towerZap(tw) !== 'player'; q.proneT = 0;
      // the pavise takes frontal hits only
      q.pack = makePack('pavise'); q.ang = 0; q.hp = 100;
      hurtPlayer(30, true, q.x + 100, q.y); o.front = q.hp === 100 && q.pack.sh < q.pack.maxSh;
      hurtPlayer(30, true, q.x - 100, q.y); o.back = q.hp < 100;
      // the veil lays smoke that blocks sight, the barrage queues rows that walk away
      const sm = G.smokes.length; arsTrigger({ x: q.x, y: q.y - 300, ang: 0, c: CALLIN_BY_ID.veil }); for (let i = 0; i < 60; i++) updateArsenal(1 / 60);
      o.veil = G.smokes.length >= sm + 5;
      const s0 = G.strikes.length; arsTrigger({ x: q.x + 300, y: q.y, ang: 0, c: CALLIN_BY_ID.creep }); const rows = G.strikes.slice(s0);
      const first = rows.filter(s => s.t < 0.9), last = rows.filter(s => s.t > 7.5);
      o.creep = rows.length === 27 && first.length && last.length && Math.min(...last.map(s => s.x)) > Math.max(...first.map(s => s.x));
      spawnTower('stormrod', q.x, q.y); startMission(4); o.clean = ARS.towers.length === 0 && ARS.missiles.length === 0 && !ARS.lock.t;
      return o;
    });
    check(r.defs && r.shapes, 'six new stratagems with icons, unlock costs, descriptions and danger shapes');
    check(r.lane, 'the barrage lane runs ahead of the beacon along the throw');
    check(r.small && r.lockT && r.reset, 'only heavies lock; the lock fills in 1 s and restarts on a new target');
    check(r.guided, 'a locked Kestrel missile turns into its target');
    check(r.lance.bugs && r.lance.tithe && r.lance.coda, 'the Orbital Lance picks and kills the heaviest enemy for bugs, Tithe and Coda (' + JSON.stringify(r.lance) + ')');
    check(r.chain && r.self && r.prone, 'the Stormrod chains through enemies, zaps you up close, not when prone');
    check(r.front && r.back, 'the pavise stops frontal hits, not hits from behind');
    check(r.veil && r.creep, 'the Veil lays a smoke wall; the barrage rows walk away from you');
    check(r.clean, 'missiles, pylons and the lock do not carry over');
  }

  console.log('Descants, Belfry and Undertones');
  {
    const r = await page.evaluate(() => {
      const o = {};
      G.faction = 'bugs'; // the mix below is the Swarm's
      const mix = L => { G.level = L; const n = {}; for (let i = 0; i < 4000; i++) { const t = alienType(); n[t] = (n[t] || 0) + 1; } return n; };
      const m2 = mix(2), m4 = mix(4), m12 = mix(12);
      o.early = !m2.flyer && !m2.burrower; o.later = m4.flyer > 0 && m4.burrower > 0 && m12.flyer / 4000 < 0.09 && m12.burrower / 4000 < 0.07;
      o.roostEarly = [1, 2].every(L => !genWorld(L).roost);
      const lv = []; for (let L = 3; L <= 30; L++) { G.level = L; const a = genWorld(L), b = genWorld(L); G.world = a; if (a.roost) lv.push(L); if (JSON.stringify(a.roost) !== JSON.stringify(b.roost)) o.notDet = true; if (a.roost && !freeSpot(a.roost.x, a.roost.y, 20)) o.inRock = true; }
      o.roostSome = lv.length > 3 && lv.length < 26;
      startMission(lv[0]); G.state = 'play'; G.diff = Object.assign({ speed: 1 }, DIFFS[2]);
      const ro = G.world.roost; o.flock = G.aliens.filter(a => a.home === ro).length;
      const hp0 = ro.hp; bulletRoost({ x: ro.x, y: ro.y - 5, vx: 1, vy: 0, dmg: 50, pen: 1, from: 0 }); o.rifle = ro.hp === hp0;
      bulletRoost({ x: ro.x, y: ro.y - 70, vx: 1, vy: 0, dmg: 50, pen: 4, from: 0 }); o.heavy = ro.hp < hp0;
      const c0 = G.carried.c; explode(ro.x, ro.y, 120, 5000, false); o.down = ro.dead && G.carried.c === c0 + 3 && G.carried.r === 1;
      const p = G.player; p.dead = false; p.dropT = 0; G.aliens.length = 0; G.maxAliens = 500;
      const f = spawnAlien('flyer', p.x + 250, p.y, true, true); f.emerge = 0; f.stT = 0; G.flyDive = 0;
      let st = 0; for (let i = 0; i < 120; i++) { buildAlienGrid(); updateAliens(1 / 60); st |= 1 << f.state; }
      o.dive = (st & 2) && (st & 4) && Number.isFinite(f.tx);
      const b = spawnAlien('burrower', p.x + 400, p.y, true, true); b.emerge = 0; buildAlienGrid();
      o.underSafe = b.under && bulletAlienAt({ pierce: false }, b.x, b.y) !== b;
      b.hp = b.max = 1000; damageAlien(b, 100, 1, 0, true, 5); o.half = Math.abs(b.hp - 950) < 1e-6;
      return o;
    });
    check(r.early && r.later, 'Descants join the mix from mission 3, Undertones from 4, both at modest weights');
    check(r.roostEarly && r.roostSome && !r.notDet && !r.inRock, 'a Belfry stands on some maps from mission 3, never before, always in the same free spot');
    check(r.flock >= 3, 'a Belfry starts with Descants circling it (' + r.flock + ')');
    check(r.rifle && r.heavy && r.down, 'only pen 3+ rounds and blasts hurt a Belfry; destroying it pays samples');
    check(r.dive, 'a Descant screeches, hovers, then dives at a marked spot');
    check(r.underSafe && r.half, 'a tunnelling Undertone ignores bullets and takes half from blasts');
  }

  console.log('Carry-over between missions');
  {
    const r = await page.evaluate(() => {
      const bad = [];
      startMission(3); G.state = 'play';
      // dirty everything a mission can leave behind
      for (let i = 0; i < 20; i++) spawnAlien('skitter', G.player.x + 200, G.player.y, true, true);
      G.fires.push({ x: 0, y: 0, r: 40, t: 5 }); G.gas.push({ x: 0, y: 0, r: 40, t: 5 }); G.strikes.push({ x: 0, y: 0, t: 1 }); G.mines.push({ x: 0, y: 0 });
      G.carried = { c: 9, r: 3 }; G.kills = 44; G.clock = 900; G.deaths = 3; G.noise = 500; G.blastSrc = 'x'; G.hitMark = { t: 1 };
      G.player.hp = 3; G.player.pack = makePack('jump');
      startMission(4);
      const empty = ['fires', 'gas', 'strikes', 'mines', 'beacons', 'pods', 'turrets', 'booms', 'nades', 'smokes'];
      for (const k of empty) if (G[k].length) bad.push(k + ' not cleared (' + G[k].length + ')');
      if (G.aliens.some(a => a.aggro)) bad.push('aggro bugs kept');
      if (G.carried.c || G.carried.r) bad.push('carried samples kept');
      if (G.kills || G.clock || G.deaths) bad.push('counters kept');
      if (G.player.hp < 50) bad.push('player hp kept');
      if (G.player.pack) bad.push('pack kept');
      if (G.noise) bad.push('noise kept');
      if (G.blastSrc) bad.push('blastSrc kept');
      return bad;
    });
    check(r.length === 0, 'a new mission starts clean' + (r.length ? ' ' + JSON.stringify(r) : ''));
  }

  console.log('Stealth and reinforcement sources');
  {
    const r = await page.evaluate(() => {
      const out = {};
      SAVE.difficulty = 1;
      startMission(1);
      G.state = 'play'; G.player.dropT = 0; G.intro = null;
      const p = G.player, patrol = G.patrols[0], guard = G.aliens.find(a => a.guard);
      const [caller, victim] = patrol.members;
      // A source-free map must remain quiet past the former wave interval, even during tremors.
      G.aliens.length = 0;
      for (const n of G.world.nests) n.dead = true;
      G.hz = { k: 'tremor', t: 0, quake: 0 };
      for (let i = 0; i < 90 * 60; i++) updateMission(STEP);
      out.quiet = !G.aliens.length && !G.breachEv.length && !G.calls.used;
      G.aliens.push(victim, caller);
      Object.assign(victim, { x: p.x + 18, y: p.y, ang: 0 });
      buildAlienGrid();
      out.silent = tryTakedown(victim, p) && victim.hp <= 0 && !G.calls.caller;
      Object.assign(caller, { x: p.x + 60, y: p.y, ang: Math.PI, sus: 0.99 });
      const tick = () => { buildAlienGrid(); updateAliens(STEP); };
      tick();
      out.warning = G.calls.caller === caller && caller.calling > 2 && !G.breachEv.length;
      damageAlien(caller, 1e6, 0, 0, true);
      for (let i = 0; i < 200; i++) tick();
      out.cancel = !G.calls.caller && !G.calls.used && !G.breachEv.length;
      guard.guard.dead = false;
      G.aliens.push(guard);
      spotted(guard);
      out.cooldown = !G.calls.caller;
      G.time = G.calls.ready;
      spotted(guard);
      out.guard = G.calls.caller === guard;
      for (let i = 0; i < 181; i++) tick();
      out.complete = G.calls.used === 1 && G.breachEv.length === 1;
      G.time = G.calls.ready; G.calls.used = G.diff.callLimit;
      spotted(guard);
      out.limit = !G.calls.caller;
      startMission(1);
      out.reset = !G.calls.used && !G.calls.caller && !G.calls.ready;
      return out;
    });
    check(r.quiet, 'no timer or quake ambush in 90 seconds without active sources');
    check(r.silent && r.warning && r.cancel, 'patrol takedown is silent and killing a signalling spotter stops the call');
    check(r.guard && r.complete, 'a guard can finish one call for a breach');
    check(r.cooldown && r.limit && r.reset, 'shared cooldown and mission limit apply and reset on deployment');
  }

  console.log('Extraction on a cleared map');
  {
    const r = await page.evaluate(() => {
      SAVE.difficulty = 1;
      startMission(1);
      G.state = 'play'; G.player.dropT = 0; G.intro = null;
      __g.win();
      G.aliens.length = 0;
      const pad = G.world.extract, size = G.diff.extractWave;
      __g.tp(pad.x, pad.y);
      G.cam.x = pad.x; G.cam.y = pad.y;
      updateZoom(1); draw(STEP);
      const counts = [G.aliens.length];
      startExtraction();
      counts.push(G.aliens.length);
      const offscreen = G.aliens.every(a => !inView(a.x, a.y, a.r) && a.rally.x === pad.x && a.rally.y === pad.y);
      for (const seconds of [35, 10, 0]) {
        G.extractT = seconds + STEP / 2;
        updateMission(STEP);
        updateMission(STEP);
        counts.push(G.aliens.length);
      }
      return { counts, size, offscreen, landed: G.shuttle.state === 'wait', quiet: !G.calls.used && !G.breachEv.length };
    });
    check(r.counts.join() === [0, r.size, 2 * r.size, 3 * r.size, 3 * r.size].join(), 'three fresh extraction waves, once each (' + r.counts + ')');
    check(r.offscreen && r.landed && r.quiet, 'squads approach the pad from offscreen without a breach and stop spawning on landing');
  }

  console.log('Spawn room, extraction, aggro and targeting');
  {
    const r = await page.evaluate(() => {
      const o = {};
      SAVE.difficulty = 2; startMission(10); G.state = 'play'; G.tut = null;
      o.idle = G.aliens.length; o.cap = G.maxAliens;
      const p = G.player, n0 = G.aliens.length;
      o.wave = spawnGroup(p.x, p.y, 18); // an uplink-sized wave on a fresh map
      o.nests = Math.max(...[1, 4, 6, 10, 30].map(L => genWorld(L).nests.length));
      // a death keeps the swarm on you
      G.aliens.length = 0; const h = spawnAlien('hunter', p.x + 200, p.y, true, true); h.emerge = 0; buildAlienGrid();
      killPlayer(); updateAliens(0.016); o.aggroWhileDead = h.aggro;
      p.dead = false; p.hp = 100; p.dropT = 0; p.respawnT = 0;
      // turret targeting sees a Shield Skitter's plate
      const s = spawnAlien('skitter', p.x + 100, p.y, true, true); s.shield = true; s.front = 4; s.ang = Math.PI;
      o.plate = armorFrom(s, p.x, p.y); o.side = armorFrom(s, p.x + 100, p.y - 100);
      // firing ends a sprint
      keys.ShiftLeft = true; keys.KeyD = true; mouse.down = true; mouse.consumed = false; p.stam = 1; p.reloadT = 0; G.menu.open = false; G.menu.ready = null;
      updatePlayer(0.016); o.sprintWhileFiring = p.sprint; keys.ShiftLeft = false; keys.KeyD = false; mouse.down = false;
      // story lines wait on the game clock
      G.storyQ = []; storyLine('X'); o.queued = G.storyQ.length === 1 && G.storyQ[0].at > G.time;
      SAVE.difficulty = 1; startMission(1);
      return o;
    });
    check(r.idle <= Math.round(r.cap * 0.6), 'sleeping bugs leave room under the cap (' + r.idle + ' of ' + r.cap + ')');
    check(r.wave >= 18, 'an objective mobilises a full wave on a fresh map (' + r.wave + ' of 18)');
    check(r.nests <= 5, 'at most 5 nests (' + r.nests + ')');
    check(r.aggroWhileDead, 'hunting bugs keep hunting through a death');
    check(r.plate === 4 && r.side < 4, 'turret targeting sees the Shield Skitter plate (front ' + r.plate + ', side ' + r.side + ')');
    check(!r.sprintWhileFiring, 'pulling the trigger ends a sprint');
    check(r.queued, 'story lines are queued on the game clock');
  }

  console.log('NaN sweep');
  {
    const r = await page.evaluate(async () => {
      deploy(); __g.god();
      await new Promise(res => { const t0 = performance.now(), iv = setInterval(() => { if (G.state === 'play' && G.player.dropT <= 0 && !G.intro) { clearInterval(iv); res(); } else if (performance.now() - t0 > 15000) { clearInterval(iv); res(); } }, 100); });
      const p = G.player; for (let i = 0; i < 40; i++) { const t = Math.random() * 6.28; spawnAlien(['skitter', 'hunter', 'spitter', 'brute', 'charger', 'spewer', 'flyer', 'burrower'][i % 8], p.x + Math.cos(t) * 320, p.y + Math.sin(t) * 320, true, true); }
      let bad = 0;
      for (let f = 0; f < 240; f++) {
        await new Promise(r => setTimeout(r, 16));
        if (![p.x, p.y, p.hp].every(Number.isFinite)) bad++;
        for (const a of G.aliens) if (![a.x, a.y, a.hp, a.vx, a.vy].every(Number.isFinite)) bad++;
      }
      return { bad, n: G.aliens.length };
    });
    check(r.bad === 0 && r.n > 0, 'positions and health stay finite through a 4 s brawl (' + JSON.stringify(r) + ')');
  }

  console.log('Limb injuries');
  {
    const r = await page.evaluate(() => {
      const p = G.player, out = {}, tut = G.tut;
      injClear(p); p.dead = false; p.hp = 100;
      G.tut = { i: 0 }; out.noTut = !injure('leg', 1) && !injured('leg'); G.tut = null;
      out.legHit = injure('leg', 1) && injured('leg');
      out.armHit = injure('arm', 1) && injured('arm');
      p.walk = 0; out.legSlow = injSpeed(p, 1) < 0.8;
      out.capped = injSpeed(p, 0.3) >= 0.9 * 0.99; // stacked with a big slow the leg adds nothing more
      out.sway = (updateInjury(p, 0.016), true);
      out.chance = injChance(5) === 0 && injChance(40) > 0;
      p.hp = 100; p.stims = 1; useStim(); out.stimCures = !injured('leg') && !injured('arm') && p.stims === 0;
      p.bleed = 3; p.hp = 6; for (let i = 0; i < 100; i++) updateInjury(p, 0.05); out.bleedSafe = p.hp >= 5 && p.bleed <= 0;
      G.tut = tut; injClear(p);
      return out;
    });
    check(r.noTut, 'no injuries in the tutorial');
    check(r.legHit && r.armHit, 'legs and arms can be injured independently');
    check(r.legSlow && r.capped, 'a hurt leg slows you, capped against other slows');
    check(r.chance, 'light hits never injure, heavy ones can');
    check(r.stimCures, 'a stim at full health cures injuries');
    check(r.bleedSafe, 'bleeding stops and never kills');
  }

  // ---------- support weapons with their own mechanics (04e-weapons2.js, added 2026-12-10) ----------
  console.log('Support weapons: charge cannon, Gavel tubes, autocannon, heat beam');
  {
    const r = await page.evaluate(() => {
      const out = {}, ids = ['ccannon', 'tube', 'acannon', 'beam'];
      out.codes = ids.every(id => { const c = CALLIN_BY_ID[id]; return c && c.kind === 'pod' && WEAPONS[c.pod] && ICON[c.icon] && WSIL[c.pod] && UNLOCK_COST[id] && CALLINS.every(o => o === c || (!o.code.startsWith(c.code) && !c.code.startsWith(o.code))); });
      out.unique = new Set(CALLINS.map(c => c.code)).size === CALLINS.length;
      out.sounds = ['chargefire', 'tube', 'acannon', 'acclip', 'acbolt', 'sinkout', 'sinkin', 'vent', 'tubedrop', 'chargeready'].every(n => AU.names().includes(n));
      out.preview = ids.every(id => weaponStats(WEAPONS[id]).length === 5 && weaponPreviewHtml(id, false).includes('wp-stats'));
      // charge: let go early winds down, let go at full fires, overcharge fires by itself, then a cool-down blocks it
      const d = WEAPONS.ccannon, w = makeWeapon('ccannon');
      for (let i = 0; i < 30; i++) chargeStep(w, d, 0.02, true); const mid = w.charge;
      for (let i = 0; i < 30; i++) chargeStep(w, d, 0.02, false); out.early = mid > 0.4 && mid < 1 && w.charge === 0;
      let r1 = null; for (let i = 0; i < 70 && !r1; i++) r1 = chargeStep(w, d, 0.02, true); out.fullHold = r1 === null && w.charge === 1;
      out.release = chargeStep(w, d, 0.02, false) === 'fire';
      const w2 = makeWeapon('ccannon'); let t = 0, r2 = null; while (!r2 && t < 5) { r2 = chargeStep(w2, d, 0.02, true); t += 0.02; }
      out.over = r2 === 'fire' && Math.abs(t - (d.charge + d.over)) < 0.06;
      w2.cool = 3; out.coolBlocks = chargeStep(w2, d, 0.5, true) === null && w2.charge === 0;
      // the real trigger path: hold, let go, a piercing shot and a cool-down
      startMission(3); G.state = 'play'; G.aliens.length = 0; G.intro = null; const p = G.player; p.dropT = 0; p.dead = false;
      p.weapons[1] = makeWeapon('ccannon'); p.cur = 1; mouse.down = true; mouse.consumed = false;
      for (let i = 0; i < 70; i++) updatePlayer(0.02);
      const charged = p.weapons[1].charge; const on0 = BULLETS.filter(b => b.on).length; mouse.down = false; updatePlayer(0.02);
      out.trigger = charged === 1 && p.weapons[1].cool > d.cool - 1 && BULLETS.some(b => b.on && b.pierce && b.dmg === d.dmg) && BULLETS.filter(b => b.on).length > on0;
      for (let i = 0; i < 60; i++) w2Tick(p, 0.2); out.cooled = p.weapons[1].cool === 0;
      // beam: heats while firing, overheats at heatT, cools when idle; overheating swaps a sink, no sinks = slow vent
      const bd = WEAPONS.beam, b = makeWeapon('beam'); let tb = 0, rb = 'fire'; while (rb === 'fire') { rb = beamStep(b, bd, 0.05, true); tb += 0.05; }
      out.overheat = rb === 'over' && Math.abs(tb - bd.heatT) < 0.1;
      b.heat = 0.8; for (let i = 0; i < 40; i++) beamStep(b, bd, 0.05, false); out.beamCools = b.heat < 0.8;
      p.weapons[1] = makeWeapon('beam'); p.cur = 1; p.reloadT = 0; const bw = p.weapons[1]; bw.heat = 1; const sinks = bw.mags; mouse.down = true;
      updatePlayer(0.02); out.sinkSwap = p.reloadT > 0; for (let i = 0; i < 150 && p.reloadT > 0; i++) updatePlayer(0.02);
      out.sinkUsed = bw.mags === sinks - 1 && bw.heat < 0.2; mouse.down = false;
      bw.mags = 0; bw.heat = 1; p.reloadT = 0; mouse.down = true; updatePlayer(0.02); mouse.down = false; out.vent = bw.vent > 0 && p.reloadT === 0;
      // a beam on a bug hurts more the longer it stays on it
      p.reloadT = 0; bw.vent = 0; bw.heat = 0; bw.mags = 3; p.x = 1000; p.y = 1000; p.ang = 0; G.world.rocks.length = 0; buildAlienGrid();
      const a = spawnAlien('brute', 1100, 1000, true, true); a.hp = 1e6; a.emerge = 0; a.ang = Math.PI / 2; a.stun = 99; buildAlienGrid(); mouse.down = true;
      const hp0 = a.hp; for (let i = 0; i < 10; i++) { buildAlienGrid(); w2Fire(p, bw, bd, 0.02, false); } const early = hp0 - a.hp;
      for (let i = 0; i < 60; i++) { buildAlienGrid(); w2Fire(p, bw, bd, 0.02, false); bw.heat = 0; } const hp1 = a.hp; for (let i = 0; i < 10; i++) { buildAlienGrid(); w2Fire(p, bw, bd, 0.02, false); bw.heat = 0; }
      out.ramp = early > 0 && (hp1 - a.hp) > early * 1.8; out.rampDbg = [early, hp1 - a.hp, a.x, a.y, bw.lockT, G.aliens.length]; mouse.down = false; G.aliens.length = 0;
      // autocannon: rounds left = one clip, empty = clip, clip, bolt; a cut-short reload still needs the bolt
      const ad = WEAPONS.acannon, ac = makeWeapon('acannon');
      ac.ammo = 3; out.plan1 = JSON.stringify(clipPlan(ac, ad)) === '["clip"]'; ac.ammo = 7; out.planNone = clipPlan(ac, ad) === null;
      ac.ammo = 0; out.plan3 = JSON.stringify(clipPlan(ac, ad)) === '["clip","clip","bolt"]';
      p.weapons[1] = ac; p.cur = 1; p.reloadT = 0; const clips = ac.mags; w2StartReload(p, ac); const stages = [];
      for (let i = 0; i < 400 && p.reloadT > 0; i++) { stages.push(ac.plan && ac.plan[ac.stage]); w2ReloadTick(p, ac, 0.02); }
      out.staged = ac.ammo === 10 && ac.mags === clips - 2 && !ac.needBolt && stages.includes('clip') && stages.includes('bolt');
      ac.ammo = 0; w2StartReload(p, ac); for (let i = 0; i < 200 && ac.stage === 0; i++) w2ReloadTick(p, ac, 0.02); swapWeapon(0); swapWeapon(1);
      out.cutShort = ac.ammo === 5 && ac.needBolt && JSON.stringify(clipPlan(ac, ad)) === '["bolt"]';
      // Gavel: the pod lands with two tubes; take one, it stays; fire, the tube is dropped, walk back for the second
      p.weapons[1] = null; p.cur = 0; G.pods.length = 0; p.x = 600; p.y = 600;
      G.pods.push({ kind: 'tube', x: 1200, y: 1200, fall: 0.01, landed: false, used: false, life: 0 }); updatePods(0.02);
      const pod = G.pods[0]; out.podLand = pod.kind === 'weapon' && pod.weap.id === 'tube' && pod.stock === WEAPONS.tube.stock - 1 + (hasModule('engineering') ? 1 : 0) && pod.weap.mags === 0;
      p.x = 1200; p.y = 1200; updatePods(0.02); out.take1 = p.weapons[1] && p.weapons[1].id === 'tube' && G.pods.includes(pod) && pod.stock === WEAPONS.tube.stock - 2 + (hasModule('engineering') ? 1 : 0);
      const tube1 = p.weapons[1]; tube1.ammo = 0; tube1.spent = 0.01; const nT = W2.tubes.length; w2Tick(p, 0.05);
      out.dropped = p.weapons[1] === null && p.cur === 0 && W2.tubes.length === nT + 1;
      updatePods(0.02); out.take2 = p.weapons[1] && p.weapons[1].id === 'tube' && p.weapons[1] !== tube1 && G.pods.includes(pod);
      // resupply: sinks and clips refill, the charge cannon and tubes have nothing to refill
      out.resupply = WEAPONS.ccannon.maxMags === 0 && WEAPONS.tube.maxMags === 0 && WEAPONS.beam.maxMags > 0 && WEAPONS.acannon.maxMags > 0;
      mouse.down = false; G.pods.length = 0;
      return out;
    });
    check(r.codes && r.unique, 'the 4 new support weapons have unique codes that are no prefix of any other, icons and costs');
    check(r.sounds && r.preview, 'they have sounds and loadout previews');
    check(r.early && r.fullHold && r.release, 'charge cannon: an early release winds down, a full release fires');
    check(r.over, 'charge cannon: holding past full fires by itself');
    check(r.coolBlocks && r.trigger && r.cooled, 'charge cannon: trigger path fires a piercing shot, then cools down');
    check(r.overheat && r.beamCools, 'heat beam: overheats after its heat time and cools when idle');
    check(r.sinkSwap && r.sinkUsed && r.vent, 'heat beam: overheating uses a spare sink, or vents when there are none');
    check(r.ramp, 'heat beam: damage climbs while it stays on one bug' + (r.ramp ? '' : ' ' + JSON.stringify(r.rampDbg)));
    check(r.plan1 && r.planNone && r.plan3 && r.staged && r.cutShort, 'autocannon: clip top-up, clip-clip-bolt when empty, a cut reload still needs the bolt');
    check(r.podLand && r.take1 && r.dropped && r.take2, 'Gavel: the pod holds spare tubes, a fired tube is dropped and the next is picked up');
    check(r.resupply, 'resupply rules: sinks and clips refill, the cannon and tubes need none');
  }

  console.log('Second faction: the Tithe (04f-machines)');
  {
    const r = await page.evaluate(() => {
      const o = {}; window.__faction = null;
      o.early = factionFor(1) === 'bugs' && factionFor(2) === MACH_ID && factionFor(3) === 'bugs';
      let m = 0; for (let L = 3; L < 403; L++) { const f = factionFor(L); if (f !== factionFor(L)) o.notDet = true; if (f === MACH_ID) m++; else if (f !== 'bugs' && f !== CODA_ID) o.badId = true; }
      o.share = m / 400;
      window.__faction = 'tithe'; o.ovr = factionFor(1) === MACH_ID; window.__faction = 'bugs'; o.ovrB = false;
      window.__faction = null; for (let L = 3; L < 60; L++) if (factionFor(L) === MACH_ID) { window.__faction = null; o.ovrB = factionFor(L) === MACH_ID; window.__faction = 'bugs'; o.ovrB = o.ovrB && factionFor(L) === 'bugs'; break; }
      window.__faction = 'tithe';
      o.worlds = true;
      for (let L = 3; L <= 14; L++) { const w = genWorld(L); if (w.faction !== MACH_ID || w.main === 'alpha' || w.roost || w.optional === 'eggs' || w.optional === 'tower' || !w.nests.length || w.nests.some(n => !n.fab || n.holes.length < 2 || n.holes.length > 4 || n.eggs.length)) o.worlds = false; }
      startMission(6); G.state = 'play'; G.tut = null; G.diff = Object.assign({ speed: 1 }, DIFFS[2]); G.maxAliens = 2000; G.aliens.length = 0;
      o.gFac = G.faction === MACH_ID;
      const p = G.player; p.dropT = 0; p.dead = false;
      const sw = {}; for (const t of ['skitter', 'hunter', 'spitter', 'brute', 'charger', 'spewer', 'flyer', 'burrower']) { const a = spawnAlien(t, p.x + 600, p.y, false, true); sw[t] = a && a.type; }
      o.swapped = Object.values(sw).every(t => ALIENS[t] && ALIENS[t].mach) && sw.flyer === 'lien' && sw.brute === 'assessor' && sw.spewer === 'levy';
      const ti = spawnAlien('titan', p.x + 700, p.y, true, true); o.prime = ti.type === 'assessor' && ti.big && ti.hp > 2000;
      const mix = {}; G.level = 8; for (let i = 0; i < 3000; i++) { const t = alienType(); mix[t] = 1; } o.mix = MACH_TYPES.every(t => mix[t]) && Object.keys(mix).every(t => ALIENS[t].mach);
      // armour: the Assessor's front plate bounces medium rounds, its rear core takes crits
      G.aliens.length = 0; const as = spawnAlien('brute', p.x + 400, p.y, true, true); as.ang = 0; as.hp = as.max = 5000;
      o.front = damageAlien(as, 50, -1, 0, true, 2) === 'bounce'; o.rear = damageAlien(as, 50, 1, 0, true, 2) === 'crit' && as.hp < 5000;
      // a drop: telegraphed, then units fall in
      G.aliens.length = 0; startBreach(p.x + 500, p.y, 12); o.drop = G.machDrops.length === 1 && G.breaches.length === 0 && G.breachEv.length === 0;
      for (let i = 0; i < 360; i++) { buildAlienGrid(); updateMachines(1 / 60); updateAliens(1 / 60); }
      o.dropped = G.aliens.length >= 4 && G.aliens.every(a => a.d.mach && a.dropIn);
      // the dropship hangs around and can be shot down: rifle rounds barely scratch it, a rocket blast hurts, and the crash cancels the rest of the drop
      G.aliens.length = 0; G.machDrops.length = 0; startBreach(p.x + 500, p.y, 20); { const d = G.machDrops[0]; d.th = null; const n0 = d.n;
        for (let i = 0; i < 200; i++) { buildAlienGrid(); updateMachines(1 / 60); } const h0 = d.hp, q = shipPos(d);
        damageShip(d, 22, 1); const rifle = h0 - d.hp; shipBlast(q.x, q.y, 85, 320); const blast = h0 - rifle - d.hp;
        o.shipHover = d.spawned > 0 && d.spawned < d.n && !d.down; o.shipArmour = rifle > 0 && rifle < 5 && blast > 150;
        const aliveBefore = G.aliens.length; damageShip(d, 99999, 5); o.shipDown = d.down === 1 && d.n === d.spawned && d.spawned < n0;
        for (let i = 0; i < 120; i++) { buildAlienGrid(); updateMachines(1 / 60); } o.shipCrash = G.machDrops.length === 0; o.shipInfo = { rifle, blast, n0, sp: d.spawned, aliveBefore }; }
      G.machDrops.length = 0; G.aliens.length = 0;
      // AI: every unit type acts and fires (bolts, rockets) without NaN
      G.aliens.length = 0; p.hp = 1e9;
      for (let i = 0; i < 15; i++) { const a = spawnAlien(MACH_TYPES[i % 5], p.x + Math.cos(i) * 350, p.y + Math.sin(i) * 350, true, true); a.emerge = 0; }
      let bad = 0, bolts = 0, rockets = 0;
      for (let i = 0; i < 600; i++) { buildAlienGrid(); updateAliens(1 / 60); updateBullets(1 / 60); updateMachines(1 / 60); bolts = Math.max(bolts, BULLETS.filter(b => b.on && b.from === 1 && isBolt(b)).length); rockets = Math.max(rockets, G.machRockets.length);
        for (const a of G.aliens) if (![a.x, a.y, a.hp, a.vx, a.vy, a.ang].every(Number.isFinite)) bad++; if (![p.x, p.y].every(Number.isFinite)) bad++; }
      o.ai = bad === 0 && bolts > 0 && rockets > 0; o.aiInfo = { bad, bolts, rockets };
      // fabricators: explosives seal vents, a dead fabricator counts as a nest
      const n = G.world.nests[0], n0 = nestsLeft(), hf0 = hiveFactor();
      for (const h of n.holes) explode(h.x, h.y, 60, 2000, false);
      o.fab = n.dead && nestsLeft() === n0 - 1 && hiveFactor() < hf0;
      o.nestWord = nestWord(G.world, 2) === 'Fabricators' && enemyChip(G.world).includes('TITHE');
      window.__faction = null;
      startMission(1); o.bugsBack = G.faction === 'bugs' && G.world.nests.every(n => !n.fab) && spawnAlien('skitter', G.player.x + 600, G.player.y, false, true).type === 'skitter';
      return o;
    });
    check(r.early && !r.notDet && !r.badId, 'factionFor: odd missions are the Swarm front, even ones the Tithe front');
    check(r.share === 0.5, 'half the missions are Tithe (' + (r.share * 100).toFixed(1) + '%)');
    check(r.ovr && r.ovrB, 'window.__faction overrides the pick');
    check(r.worlds, 'Tithe maps: fabricators with 2-4 vents, no Cantor, Belfry, brood farm or spore tower');
    check(r.gFac && r.swapped && r.prime, 'bug spawns become machines on Tithe maps (the extraction titan becomes an Assessor Prime)');
    check(r.mix, 'the Tithe unit mix uses all 5 machine types and nothing else');
    check(r.front && r.rear, 'Assessor: front plate bounces medium rounds, the rear core takes crits');
    check(r.drop && r.dropped, 'a breach becomes a Collector drop that lands machines');
    check(r.shipHover && r.shipArmour, 'the dropship hovers while it drops units, is armoured against rifles and hurt by blasts');
    check(r.shipDown && r.shipCrash, 'a shot-down dropship stops its drop and crashes');
    check(r.ai, 'every machine type moves and fires bolts and rockets with no NaN (' + JSON.stringify(r.aiInfo) + ')');
    check(r.fab && r.nestWord, 'explosives in the vents destroy a fabricator, which counts as a nest');
    check(r.bugsBack, 'the next bug mission is back to normal');
  }

  console.log('Full Tithe mission in the real loop');
  {
    const r = await page.evaluate(async () => {
      window.__faction = 'tithe'; SAVE.level = 5; SAVE.best = Math.max(SAVE.best, 5);
      deploy(); __g.god();
      await new Promise(res => { const t0 = performance.now(), iv = setInterval(() => { if ((G.state === 'play' && G.player.dropT <= 0 && !G.intro) || performance.now() - t0 > 15000) { clearInterval(iv); res(); } }, 100); });
      const p = G.player, o = { fac: G.faction };
      for (let i = 0; i < 20; i++) { const t = Math.random() * 6.28; spawnAlien(MACH_TYPES[i % 5], p.x + Math.cos(t) * 360, p.y + Math.sin(t) * 360, true, true); }
      startBreach(p.x + 300, p.y + 200, 10);
      let bad = 0;
      const tick = async n => { for (let f = 0; f < n; f++) { await new Promise(r => setTimeout(r, 16)); if (![p.x, p.y, p.hp].every(Number.isFinite)) bad++; for (const a of G.aliens) if (![a.x, a.y, a.hp, a.vx, a.vy].every(Number.isFinite)) bad++; } };
      await tick(200);
      for (const n of G.world.nests) for (const h of n.holes) killHole(n, h);
      __g.win(); await tick(60);
      o.phase = G.phase; o.nests = nestsLeft();
      startExtraction(); await tick(120);
      o.bad = bad; o.n = G.aliens.length; o.prime = G.aliens.some(a => a.big) || G.level < 4;
      window.__faction = null;
      return o;
    });
    check(r.fac === 'tithe', 'an even mission is fought against the Tithe');
    check(r.bad === 0 && r.n > 0, 'a Tithe firefight, drop and extraction stay finite (' + JSON.stringify(r) + ')');
    check(r.nests === 0 && r.phase !== 'obj', 'clearing the fabricators and objectives moves on to extraction (' + r.phase + ')');
  }

  console.log('Third faction: the Coda (04h-coda)');
  {
    const r = await page.evaluate(() => {
      const o = {}; CODA_ON = true; window.__faction = null;
      const n = { bugs: 0, tithe: 0, coda: 0 }; o.early = true;
      for (let L = 1; L < 401; L++) { const f = factionFor(L); n[f] = (n[f] || 0) + 1; if (f === CODA_ID) o.early = false; }
      o.shares = { bugs: n.bugs / 400, tithe: n.tithe / 400, coda: n.coda / 400 };
      window.__faction = 'coda'; o.ovr = factionFor(1) === CODA_ID;
      o.worlds = true;
      for (let L = 4; L <= 16; L++) { const w = genWorld(L); if (w.faction !== CODA_ID || ['alpha', 'demo', 'evac'].includes(w.main) || w.roost || w.optional === 'eggs' || w.optional === 'tower' || !w.nests.length || w.nests.some(n => !n.spire || n.fab || n.holes.length < 3 || n.holes.length > 4 || n.eggs.length)) o.worlds = false; }
      o.labels = nestWord(genWorld(6), 2) === 'Spires' && enemyChip(genWorld(6)).includes('CODA');
      startMission(6); G.state = 'play'; G.tut = null; G.diff = Object.assign({ speed: 1 }, DIFFS[2]); G.maxAliens = 2000; G.aliens.length = 0;
      o.gFac = G.faction === CODA_ID;
      const p = G.player; p.dropT = 0; p.dead = false;
      const sw = {}; for (const t of ['skitter', 'hunter', 'spitter', 'brute', 'charger', 'spewer', 'flyer', 'burrower']) { const a = spawnAlien(t, p.x + 600, p.y, false, true); sw[t] = a && a.type; }
      o.swapped = Object.values(sw).every(t => ALIENS[t] && ALIENS[t].coda) && sw.skitter === 'murmur' && sw.brute === 'vigil' && sw.hunter === 'flicker' && sw.spitter === 'lyre';
      const ti = spawnAlien('titan', p.x + 700, p.y, true, true); o.great = ti.type === 'requiem' && ti.big && ti.shp > 0;
      const mix = {}; G.level = 9; for (let i = 0; i < 4000; i++) mix[alienType()] = 1; o.mix = CODA_TYPES.every(t => mix[t]) && Object.keys(mix).every(t => ALIENS[t].coda);
      // shields: small arms do half to the shield and nothing to the body until it breaks; blasts break it fast; it regenerates
      G.aliens.length = 0; const v = spawnAlien('brute', p.x + 400, p.y, true, true); v.emerge = 0; const sh0 = v.shp, hp0 = v.hp;
      const k1 = damageAlien(v, 40, -1, 0, false, 1); o.small = k1 === 'half' && Math.abs(v.shp - (sh0 - 20)) < 0.01 && v.hp === hp0;
      const s1 = v.shp; damageAlien(v, 40, -1, 0, false, 3); o.strong = Math.abs(v.shp - (s1 - 60)) < 0.01;
      damageAlien(v, 5000, -1, 0, false, 3); o.broke = v.shp === 0 && v.hp === hp0;
      damageAlien(v, 30, -1, 0, true, 2); o.body = v.hp < hp0;
      for (let i = 0; i < 60 * 7; i++) updateCodas(1 / 60); o.regen = v.shp > 0;
      // Requiem: armour 3 bounces medium rounds, the open heart takes crits
      G.aliens.length = 0; const rq = spawnAlien('requiem', p.x + 400, p.y, true, true); rq.shp = 0; rq.hp = rq.max = 9000;
      o.armour = damageAlien(rq, 50, -1, 0, true, 2) === 'bounce'; rq.open = true; o.heart = damageAlien(rq, 50, -1, 0, true, 2) === 'crit' && rq.hp === 8900; rq.open = false;
      // a breach becomes a rift
      G.aliens.length = 0; p.hp = 1e9; startBreach(p.x + 500, p.y, 12); o.rift = G.codaRifts.length === 1 && G.breachEv.length === 0 && G.machDrops.length === 0;
      for (let i = 0; i < 360; i++) { buildAlienGrid(); updateCodas(1 / 60); updateAliens(1 / 60); }
      o.warped = G.aliens.length >= 4 && G.aliens.every(a => a.d.coda && a.warp);
      // AI: every unit acts, Lyres fire orbs, Flickers blink, Requiems fire the beam, no NaN
      G.aliens.length = 0; p.hp = 1e9; p.dead = false; p.dropT = 0;
      for (let i = 0; i < 15; i++) { const a = spawnAlien(CODA_TYPES[i % 5], p.x + Math.cos(i) * 330, p.y + Math.sin(i) * 330, true, true); a.emerge = 0; }
      let bad = 0, orbs = 0, blinks = 0, beams = 0;
      for (let i = 0; i < 600; i++) { buildAlienGrid(); updateAliens(1 / 60); updateBullets(1 / 60); updateCodas(1 / 60); orbs = Math.max(orbs, BULLETS.filter(b => b.on && b.from === 1 && isOrb(b)).length);
        for (const a of G.aliens) { if (a.type === 'flicker' && a.state === 2) blinks++; if (a.type === 'requiem' && a.state === 2) beams++; if (![a.x, a.y, a.hp, a.vx, a.vy, a.ang].every(Number.isFinite)) bad++; } if (![p.x, p.y].every(Number.isFinite)) bad++; }
      o.ai = bad === 0 && orbs > 0 && blinks > 0 && beams > 0; o.aiInfo = { bad, orbs, blinks, beams };
      // spires: explosives at the prongs bring one down; it counts as a nest; kills still count
      const ns = G.world.nests[0], n0 = nestsLeft(), k0 = G.kills;
      for (const h of ns.holes) explode(h.x, h.y, 60, 2000, false);
      o.spire = ns.dead && nestsLeft() === n0 - 1;
      G.aliens.length = 0; const m = spawnAlien('murmur', p.x + 300, p.y, true, true); damageAlien(m, 999, 1, 0, true, 1); o.kills = G.kills === k0 + 1;
      const ord0 = SAVE.order; ORDERS_ON = true; SAVE.order = { k: 'hunter', goal: 60, prog: 0, n: 0, reward: 1 }; G.ord = 0; const fl = spawnAlien('flicker', p.x + 300, p.y, true, true); damageAlien(fl, 999, 1, 0, true, 1); o.order = G.ord === 1; SAVE.order = ord0; G.ord = 0; ORDERS_ON = false;
      window.__faction = null; CODA_ON = false;
      startMission(1); o.bugsBack = G.faction === 'bugs' && G.world.nests.every(n => !n.spire);
      return o;
    });
    check(r.early && r.shares.bugs === 0.5 && r.shares.tithe === 0.5, 'factionFor: the campaign has a Swarm and a Tithe front, the Coda only come by override (' + JSON.stringify(r.shares) + ')');
    check(r.ovr, 'window.__faction = "coda" overrides the pick');
    check(r.worlds && r.labels, 'Coda maps: spires with 3-4 prongs, no Cantor, brood heart, evacuation, Belfry, brood farm or spore tower');
    check(r.gFac && r.swapped && r.great && r.mix, 'bug spawns become Coda units (the extraction titan a Great Requiem), the mix uses all 5 types');
    check(r.small && r.strong && r.broke && r.body && r.regen, 'shields: half from small arms, 1.5x from blasts, guard the body until broken, then regenerate');
    check(r.armour && r.heart, 'Requiem: armour bounces medium rounds, the open heart takes double damage');
    check(r.rift && r.warped, 'a breach becomes a warp rift that brings Coda units');
    check(r.ai, 'every Coda type acts: orbs, blinks and beams with no NaN (' + JSON.stringify(r.aiInfo) + ')');
    check(r.spire && r.kills && r.order, 'explosives at the prongs shatter a spire, which counts as a nest; kills count, a Flicker kill counts for a hunter Major Order');
    check(r.bugsBack, 'the next bug mission is back to normal after a Coda one');
  }

  console.log('Full Coda mission in the real loop');
  {
    const r = await page.evaluate(async () => {
      CODA_ON = true; window.__faction = 'coda'; SAVE.level = 6; SAVE.best = Math.max(SAVE.best, 6);
      deploy(); __g.god();
      await new Promise(res => { const t0 = performance.now(), iv = setInterval(() => { if ((G.state === 'play' && G.player.dropT <= 0 && !G.intro) || performance.now() - t0 > 15000) { clearInterval(iv); res(); } }, 100); });
      const p = G.player, o = { fac: G.faction };
      for (let i = 0; i < 20; i++) { const t = Math.random() * 6.28; spawnAlien(CODA_TYPES[i % 5], p.x + Math.cos(t) * 360, p.y + Math.sin(t) * 360, true, true); }
      startBreach(p.x + 300, p.y + 200, 10);
      let bad = 0;
      const tick = async n => { for (let f = 0; f < n; f++) { await new Promise(r => setTimeout(r, 16)); if (![p.x, p.y, p.hp].every(Number.isFinite)) bad++; for (const a of G.aliens) if (![a.x, a.y, a.hp, a.vx, a.vy].every(Number.isFinite)) bad++; } };
      await tick(200);
      for (const n of G.world.nests) for (const h of n.holes) killHole(n, h);
      __g.win(); await tick(60);
      o.phase = G.phase; o.nests = nestsLeft();
      startExtraction(); await tick(120);
      o.bad = bad; o.n = G.aliens.length; o.great = G.aliens.some(a => a.big && a.type === 'requiem');
      window.__faction = null; CODA_ON = false;
      return o;
    });
    check(r.fac === 'coda', 'a Coda mission is fought against the Coda');
    check(r.bad === 0 && r.n > 0 && r.great, 'a Coda firefight, rift and extraction (with a Great Requiem) stay finite (' + JSON.stringify(r) + ')');
    check(r.nests === 0 && r.phase !== 'obj', 'shattering the spires and the objectives moves on to extraction (' + r.phase + ')');
  }

  console.log('Coda switched off (CODA_ON = false)');
  {
    const r = await page.evaluate(() => {
      const o = {}; CODA_ON = false; window.__faction = null;
      o.never = true; for (let L = 1; L < 401; L++) if (factionFor(L) === CODA_ID) o.never = false;
      window.__faction = 'coda'; o.override = factionFor(6) === 'bugs'; window.__faction = null;
      o.worlds = true; for (let L = 1; L <= 30; L++) { const w = genWorld(L); if (w.faction === CODA_ID || w.nests.some(n => n.spire)) o.worlds = false; }
      o.labels = nestWord(genWorld(7), 2) === 'Nests' && !enemyChip(genWorld(7)).includes('CODA');
      // a sector/save from before the switch: its planets now fall back to bugs and load without errors
      SAVE.level = 7; SAVE.best = 8; warValidate(); startMission(7); G.state = 'play'; G.maxAliens = 2000; G.aliens.length = 0;
      for (let i = 0; i < 12; i++) spawnAlien(alienType(), G.player.x + Math.cos(i) * 300, G.player.y + Math.sin(i) * 300, true, true);
      o.fallback = G.faction === 'bugs' && G.aliens.length > 0 && G.aliens.every(a => !a.d.coda) && G.world.nests.every(n => !n.spire);
      return o;
    });
    check(r.never && r.override, 'Coda off: factionFor never picks the Coda and window.__faction = "coda" falls back to the bugs');
    check(r.worlds && r.labels, 'Coda off: no spires or Coda chips on missions 1-30, nest labels stay Nests');
    check(r.fallback, 'Coda off: a sector saved at a Coda level falls back to bugs and loads cleanly');
  }

  // ---- Day/night cycle and visibility weather (08b-daynight) ----
  console.log('Day/night and weather');
  {
    const r = await page.evaluate(() => {
      const out = {};
      const a = envFor(7, 'snow'), b = envFor(7, 'snow');
      out.stable = JSON.stringify(a) === JSON.stringify(b) && genWorld(7).tod === a.tod && genWorld(7).hour === a.hour;
      out.m1 = envFor(1, 'spores').tod === 'day' && !envFor(1, 'spores').weather;
      let neverNight = true; for (let c = 0; c <= MISSION_LIMIT; c += 30) if (todAt((envFor(1, 'spores').hour + c / MISSION_LIMIT * TOD_SPAN) % 24) === 'night') neverNight = false;
      out.m1night = neverNight;
      const seen = new Set(), wx = new Set(); let biomeOk = true;
      for (let l = 2; l < 80; l++) { for (const bi of ['spores', 'ash', 'snow']) { const e = envFor(l, bi); seen.add(e.tod); if (e.weather) { wx.add(e.weather); if (!WEATHER_BY_BIOME[bi].includes(e.weather)) biomeOk = false; } if (!(e.hour >= 0 && e.hour < 24)) biomeOk = false; } }
      out.all = seen.size === 4 && wx.size === 4 && biomeOk;
      out.dark = dnLevel(23).dark === 1 && dnLevel(2).dark === 1 && dnLevel(12).dark === 0 && dnLevel(12).k > dnLevel(18.7).k;
      // sight multipliers: find a night mission without weather, and a day mission with fog
      const find = f => { for (let l = 2; l < 200; l++) { const pal = PALETTES[(l - 1) % PALETTES.length]; const e = envFor(l, pal.weather); if (f(e)) return l; } return 0; };
      const nl = find(e => e.tod === 'night' && !e.weather), fl = find(e => e.tod === 'day' && e.weather === 'fog' && e.hour < 13);
      startMission(nl); G.tut = null; G.clock = 0;
      out.night = envSight(G.player.x, G.player.y);
      launchFlare(G.player.x, G.player.y); FLARES[0].t = FLARE_UP + 2;
      out.flare = envSight(G.player.x, G.player.y);
      out.ambDark = ambientNow(G.world.pal);
      startMission(fl); G.tut = null; G.clock = 0; WX.dens = 1;
      out.fog = envSight(G.player.x, G.player.y);
      G.tut = { i: 0 }; out.tut = envSight(0, 0); G.tut = null;
      out.flareCode = (() => { const f = CALLINS.find(c => c.id === 'flare'); if (!f || CALLIN_BY_ID.flare !== f) return false; for (const c of CALLINS) if (c !== f && (c.code.startsWith(f.code) || f.code.startsWith(c.code))) return false; return true; })();
      out.flareIcon = !!ICON.flare && !!OBJ_ICON.moon;
      return out;
    });
    check(r.stable, 'the time of day and weather are seeded by the level (stable across calls and in genWorld)');
    check(r.m1 && r.m1night, 'mission 1 starts in daylight, has no weather and never reaches night');
    check(r.all, 'every time of day and weather turns up, and weather fits the biome');
    check(r.dark, 'night is dark and noon is the brightest');
    check(r.night > 0.55 && r.night < 0.65, 'bugs see about 40% less far at night (' + r.night.toFixed(2) + ')');
    check(r.flare > 0.95, 'standing in a flare\'s light cancels the night bonus (' + r.flare.toFixed(2) + ')');
    check(r.fog > 0.55 && r.fog < 0.75, 'fog cuts bug sight (' + r.fog.toFixed(2) + ')');
    check(r.tut === 1, 'the tutorial ignores time of day and weather');
    check(r.flareCode && r.flareIcon, 'the Lantern Flare code is unique (no prefix either way) and has an icon');
  }

  // ---- Colonist evacuation and the brood heart (06c-missions2.js, added 2026-12-10) ----
  console.log('Evacuation and brood heart');
  {
    const r = await page.evaluate(() => {
      const o = {}, seen = {};
      let prev = mainFor(1); o.rot = prev === 'uplink';
      for (let L = 2; L <= 40; L++) { const m = mainFor(L); if (m === prev && m !== 'boss') o.rot = false; prev = m; seen[m] = (seen[m] || 0) + 1; } // the two fronts end on back-to-back boss levels
      o.seen = seen;
      const sc = CALLIN_BY_ID.sunder.code; o.codeOk = CALLINS.every(c => c.id === 'sunder' || (!c.code.startsWith(sc) && !sc.startsWith(c.code))) && !['DRLUR', 'DLLRU', 'DLDRL', 'DRRLD'].some(k => k.startsWith(sc) || sc.startsWith(k));
      o.need = [0, 1, 2, 3].map(evacNeed); o.loss = [0, 1, 2, 3].map(evacLossMax);
      const lvl = k => { for (let L = 2; L <= 40; L++) if (mainFor(L) === k) return L; };
      const Le = lvl('evac'), Ld = lvl('demo');
      { const w = genWorld(Le), w0 = G.world; G.world = w; const E = w.evac; o.evacGen = !!E && w.terminals.length === 0 && E.path.length >= 2 && freeSpot(E.pad.x, E.pad.y, 30) && Math.hypot(E.pad.x - E.x, E.pad.y - E.y) > 500; G.world = w0; }
      // completion: the goal is met when enough colonists reach the pad
      startMission(Le); G.state = 'play'; G.result = null; SAVE.difficulty = 1;
      let E = G.world.evac;
      o.startCount = E.left === EVAC_TOTAL && E.saved === 0 && E.dead === 0 && !mainDone() && !G.active.some(c => c.id === 'sunder');
      E.unlocked = true; E.open = true; E.doorT = 1;
      for (let i = 0; i < E.need; i++) { const c = newColonist(E); E.cols.push(c); E.left--; evacSave(c); }
      o.done = E.done && mainDone() && doneCount() === 3 && G.result == null;
      const c0 = G.carried.c, x = newColonist(E); E.cols.push(x); evacSave(x); o.extraPays = G.carried.c === c0 + 1;
      // friendly fire counts and too many losses fail the mission
      startMission(Le); G.state = 'play'; G.result = null; E = G.world.evac; E.open = true; E.doorT = 1;
      const c = newColonist(E); E.cols.push(c); G.player.x = c.x + 2000; buildAlienGrid(); explode(c.x, c.y, 60, 500, true);
      o.blastKills = c.st === 'dead' && E.dead === 1 && G.evacFF === 1;
      const b = newColonist(E); E.cols.push(b); o.bullet = m2Bullet({ x: b.x, y: b.y, dmg: 20, from: 0 }) && Math.abs(b.hp - (EVAC.HP[1] - 20 * EVAC.FF)) < 0.01;
      for (let i = 0; E.dead <= evacLossMax(G.diffIdx) && i < 40; i++) { const q = newColonist(E); E.cols.push(q); hurtCol(q, 999, 'bug'); }
      o.fail = E.failed && G.result === 'lose' && /colonists/i.test(G.failWhy || '');
      // brood heart: the Sunder Charge is given only here; a miss refunds it, a hit completes the objective
      G.result = null; startMission(Ld); G.state = 'play'; G.result = null;
      const H = G.world.heart;
      o.sunder = G.active.some(c => c.id === 'sunder') && G.bonus.sunder === 1 && !!H;
      o.heartTough = m2Bullet({ x: H.x, y: H.y, vx: 1, vy: 0, dmg: 999, from: 2 }) && !H.dead;
      G.player.x = H.x + 3000; G.player.y = H.y;
      G.bonus.sunder = 0; buildActive(); buildAlienGrid(); chargeLand(H.x + SUNDER_R + 400, H.y); o.farFlag = G.charge && !G.charge.reach;
      buildAlienGrid(); chargeBlast(G.charge); o.refund = !H.dead && G.bonus.sunder === 1 && G.active.some(c => c.id === 'sunder');
      G.player.x = H.x + 150; G.player.y = H.y; G.player.dead = false; G.player.dropT = 0; G.player.inv = 0;
      buildAlienGrid(); chargeLand(H.x + 120, H.y); o.code = G.charge.code.length === 6 && /^[UDLR]+$/.test(G.charge.code);
      buildAlienGrid(); chargeBlast(G.charge); o.hit = H.dead && mainDone() && !G.charge; o.killsInside = G.player.dead;
      // a charge thrown right onto the heart slides off its flank, within reach of the soldier
      G.result = null; startMission(Ld); G.state = 'play'; G.result = null;
      { const H2 = G.world.heart, p = G.player; p.dead = false; p.dropT = 0; p.x = H2.x + 200; p.y = H2.y; buildAlienGrid(); chargeLand(H2.x + 3, H2.y);
        const C = G.charge; o.onHeart = Math.hypot(C.x - H2.x, C.y - H2.y) >= H2.r + p.r + 4 && C.reach;
        // armed, it draws nearby bugs in (but not the ones fighting the soldier)
        G.aliens.length = 0; C.unlocked = C.armed = true; C.t = SUNDER_T;
        const far = spawnAlien('skitter', C.x - 400, C.y, true, true), near = spawnAlien('skitter', p.x + 40, p.y, true, true); far.emerge = near.emerge = 0;
        buildAlienGrid(); chargeLure(C); o.lure = far.lure === C && !near.lure;
        const d0 = Math.hypot(far.x - C.x, far.y - C.y); for (let i = 0; i < 30; i++) { buildAlienGrid(); updateAliens(1 / 30); }
        o.lureMoves = Math.hypot(far.x - C.x, far.y - C.y) < d0 - 60; G.charge = null; }
      // evacuation pacing: the next group waits for the soldier at the door, and never comes out into bugs
      G.result = null; startMission(Le); G.state = 'play'; G.result = null; SAVE.difficulty = 1;
      { E = G.world.evac; const p = G.player, door = E.path[0]; p.dead = false; p.dropT = 0; G.aliens.length = 0;
        p.x = E.con.x; p.y = E.con.y + 12; E.unlocked = true; buildAlienGrid(); updateEvac(0.1, true); E.doorT = 1; E.relT = 0; buildAlienGrid(); updateEvac(0.1, true);
        o.first = E.group === 1;
        E.queue = 0; E.left = 16; E.cols.length = 0; E.relT = 0; p.x = door.x + 900; p.y = door.y; buildAlienGrid(); updateEvac(0.1, true);
        o.waits = E.group === 1 && E.waiting && objPoints().some(q => /WAITING/.test(q[3]));
        p.x = door.x + 100; const bug = spawnAlien('skitter', door.x - 60, door.y, false, true); bug.emerge = 0; buildAlienGrid(); updateEvac(0.1, true);
        o.hot = E.group === 1 && E.hot;
        bug.hp = 0; G.aliens.length = 0; buildAlienGrid(); updateEvac(0.1, true); o.goes = E.group === 2 && !E.waiting;
        // colonists step out of the line of fire
        const c = newColonist(E); E.cols.push(c); c.x = p.x + 100; c.y = p.y + 2; c.st = 'run'; p.ang = 0;
        for (let i = 0; i < 20; i++) { buildAlienGrid(); evacStep(c, E, 1 / 30, p, true); }
        o.dodge = Math.abs(c.y - p.y) > 20;
        // bug bites on colonists follow the difficulty like hits on the soldier
        const v = newColonist(E); E.cols.push(v); v.st = 'run'; v.x = p.x + 600; v.y = p.y + 300; const a = spawnAlien(isMach() ? 'shear' : 'skitter', v.x + 5, v.y, true, true); a.emerge = 0; a.prey = v; a.atkT = 0;
        p.x += 3000; preyMove(a, 0.01); o.biteDiff = Math.abs((EVAC.HP[1] - v.hp) - a.d.dmg * G.diff.dmg) < 0.01 && G.diff.dmg < 1; }
      // carrying a core draws the sidearm, putting it down goes back to the gun
      { const Lc = lvl('cells'); G.result = null; startMission(Lc); G.state = 'play'; G.result = null;
        const p = G.player, cell = G.world.cells[0]; p.dead = false; p.dropT = 0; G.aliens.length = 0; p.cur = 0;
        p.x = cell.x; p.y = cell.y; buildAlienGrid(); updateObjectives(0.016); o.drawn = cell.carried && p.cur === 2;
        interact(); updateObjectives(0.016); o.holstered = !cell.carried && p.cur === 0; }
      G.result = null; startMission(1); G.state = 'menu';
      return o;
    });
    check(r.rot && r.seen.evac >= 2 && r.seen.demo >= 2, 'evacuation and brood heart are in the main objective rotation, never twice in a row (' + JSON.stringify(r.seen) + ')');
    check(r.codeOk, 'the Sunder Charge code is unique and no other code is a prefix of it, or it of them');
    check(JSON.stringify(r.need) === '[10,15,16,17]' && r.loss.every((l, i) => l === 20 - r.need[i]), 'colonists needed rise with difficulty and losses allowed match (' + r.need + ')');
    check(r.evacGen, 'an evacuation map has a shelter, a route and a free lifter pad away from the shelter');
    check(r.startCount, 'an evacuation starts with 20 colonists in the shelter and no Sunder Charge');
    check(r.done && r.extraPays, 'getting the needed colonists out completes it; extra colonists pay a sample');
    check(r.blastKills && r.bullet, 'blasts and bullets hurt colonists and count as friendly fire');
    check(r.fail, 'losing too many colonists fails the mission');
    check(r.sunder && r.heartTough, 'a brood heart map hands out one Sunder Charge and the heart shrugs off bullets');
    check(r.farFlag && r.refund, 'a charge that blows up out of reach refunds the stratagem');
    check(r.code && r.hit && r.killsInside, 'a charge in reach breaks the heart, completes the objective and kills the soldier inside the blast');
    check(r.onHeart, 'a Sunder Charge thrown onto the heart lands on its flank, where it can be armed');
    check(r.lure && r.lureMoves, 'an armed charge draws nearby bugs in, but not the ones fighting the soldier');
    check(r.first && r.waits && r.hot && r.goes, 'evacuation groups wait at the door for the soldier and stay inside while bugs are there');
    check(r.dodge, 'colonists step out of the soldier\'s line of fire');
    check(r.biteDiff, 'bug bites on colonists are scaled by difficulty');
    check(r.drawn && r.holstered, 'carrying a Warden core draws the sidearm; dropping it goes back to the gun');
  }

  // ===== Points of interest (06d-poi.js) =====
  console.log('Points of interest');
  {
    const r = await page.evaluate(() => {
      const o = { gen: [], free: true };
      for (let L = 1; L <= 40; L++) {
        const w = genWorld(L), w2 = genWorld(L), ks = w.pois.map(q => q.k); G.world = w;
        if (['mast', ...sitePlan(L).old].sort().join() !== ks.slice().sort().join() || w.pois[0].k !== 'mast' || JSON.stringify(w.pois) !== JSON.stringify(w2.pois)) o.gen.push(L);
        { const m = w.pois.find(q => q.k === 'mast'), d = m && Math.hypot(m.x - w.start.x, m.y - w.start.y); if (!m || d > RADAR_NEAR[1] * 2.5) o.far = (o.far || []).concat(L + ':' + (d | 0)); }
        if (w.post && w.nests.some(n => Math.hypot(n.x - w.post.x, n.y - w.post.y) < 650)) o.post = (o.post || []).concat(L);
        for (const q of w.pois) { if (!freeSpot(q.x, q.y, 40)) o.free = false; if (q.shells && (q.shells.length !== SHELLS || q.shells.some(s => !freeSpot(s.x, s.y, 12)))) o.free = false; }
      }
      const sc = SALVO.code; o.code = CALLINS.every(c => c.id === 'salvo' || (!c.code.startsWith(sc) && !sc.startsWith(c.code)));
      startMission(4); G.state = 'play'; G.result = null;
      const p = G.player, w = G.world, P = w.pois, bat = P.find(q => q.k === 'battery'), mast = P.find(q => q.k === 'mast'), vault = P.find(q => q.k === 'vault');
      p.dropT = 0; p.dead = false; p.inv = 999; p.diveT = 0; p.ragT = 0;
      o.hidden = P.every(q => q.found === (q.k === 'mast') && !q.done) && !G.poiScan && G.poiDone === 0 && objPoints().some(q => q[5] === 'radar');
      const at = (x, y) => { p.x = x; p.y = y; buildAlienGrid(); updatePoi(0.016, true); };
      at(bat.x + 300, bat.y); o.found = bat.found && !vault.found;
      // battery: carry shells one at a time to the gun
      const s0 = bat.shells[0]; at(s0.x, s0.y); o.carry = carrying() === s0;
      at(bat.shells[1].x, bat.shells[1].y); o.oneAtATime = !bat.shells[1].carried;
      at(bat.x + 60, bat.y); o.load1 = bat.loaded === 1 && !carrying();
      for (const s of bat.shells.slice(1)) { at(s.x, s.y); at(bat.x + 60, bat.y); }
      o.armed = bat.done && G.bonus.salvo === 2 && G.active.some(c => c.id === 'salvo');
      const n0 = G.strikes.length; triggerCallin({ c: SALVO, x: bat.x + 900, y: bat.y, ang: 0 });
      o.salvo = G.strikes.length - n0 === SALVO_N && bat.salvo.length === SALVO_N && Math.abs(bat.aimTo) < 0.01 && !!strikeShape(SALVO);
      // strongbox: sealed without a mast, a grenade-sized blast breaks it and spills samples
      at(vault.x + 70, vault.y); G.termPanel = null; poiInteract(p); o.sealed = !G.termPanel && !vault.open;
      const ns = w.samples.length; p.x = vault.x + 3000; buildAlienGrid(); explode(vault.x + 40, vault.y, 110, 260, true);
      o.blast = vault.open && w.samples.length === ns + 3 && w.samples.slice(-3).some(sm => sm.rare);
      // mast: E starts it, holding near it finishes the scan and reveals every site
      at(mast.x + 50, mast.y); poiInteract(p); o.mastOn = mast.on;
      for (let i = 0; i < 1000 && !mast.done; i++) updatePoi(0.05, true);
      o.scan = mast.done && G.poiScan && P.every(q => q.found) && G.radarT > 0 && !objPoints().some(q => q[5] === 'radar');
      o.rows = poiRows()[0][1] === G.poiDone && G.poiDone === 3;
      // with a mast online the strongbox takes its code
      startMission(4); G.state = 'play'; G.result = null; G.poiScan = true;
      const p2 = G.player, v2 = G.world.pois.find(q => q.k === 'vault'); p2.dropT = 0; p2.x = v2.x + 70; p2.y = v2.y; poiInteract(p2);
      o.code6 = G.termPanel && G.termPanel.t === v2 && v2.code.length === 6;
      for (const d of v2.code) termArrow(d); updatePoi(0.016, true); o.codeOpen = v2.open;
      // Tithe maps get sites too
      window.__faction = 'tithe'; startMission(5); o.tithe = G.faction === MACH_ID && G.world.pois.length + G.world.sites.length >= 3; delete window.__faction;
      G.result = null; startMission(1); G.state = 'menu';
      return o;
    });
    check(r.gen.length === 0 && r.free, 'every map has the radar tower and the older sites its plan names (06h sitePlan) on free ground, the same each time' + (r.gen.length ? ' ' + r.gen : ''));
    check(!r.post, 'a listening post is never inside the range where a nest sends out hunting bugs' + (r.post ? ' ' + r.post : ''));
    check(!r.far, 'the radar tower stands near the landing zone on every map' + (r.far ? ' ' + r.far : ''));
    check(r.code, 'the Battery Salvo code is unique and no other code is a prefix of it, or it of them');
    check(r.hidden && r.found, 'sites start hidden and are found by walking near them; the radar tower is marked from the start');
    check(r.carry && r.oneAtATime && r.load1, 'shells are carried one at a time and load into the gun');
    check(r.armed && r.salvo, 'a fully loaded battery grants two Battery Salvos and the gun fires at the beacon');
    check(r.sealed && r.blast, 'the strongbox stays sealed without a code and a blast breaks it open for samples');
    check(r.mastOn && r.scan, 'powering the radar tower reveals every site and shows every bug for a while');
    check(r.rows, 'cleared sites are counted for the results screen');
    check(r.code6 && r.codeOpen, 'with a mast online the strongbox opens with its code');
    check(r.tithe, 'Tithe maps get points of interest too');
  }

  // ===== Enemy installations (06e-outposts.js) =====
  await page.evaluate(() => { CODA_ON = true; }); // round-6 blocks were written with the Coda on
  console.log('Enemy installations');
  {
    const r = await page.evaluate(() => {
      const o = { gen: [], far: [], kinds: {} };
      for (const fac of ['bugs', 'tithe', 'coda']) {
        window.__faction = fac;
        for (let L = 1; L <= 30; L++) {
          const w = genWorld(L), w2 = genWorld(L); G.world = w;
          if (JSON.stringify(w.outposts) !== JSON.stringify(w2.outposts) || !w.outposts.some(q => q.k === 'fort')) o.gen.push(fac + L);
          const keys = [w.start, w.extract].concat(w.terminals, w.nests, w.pois);
          for (const q of w.outposts) {
            o.kinds[fac + q.k] = 1;
            if (keys.some(k => d2(q.x, q.y, k.x, k.y) < 250 * 250) || !freeSpot(q.x, q.y, 30) || (q.k === 'aa' && d2(q.x, q.y, w.extract.x, w.extract.y) < AA_R * AA_R)) o.far.push(fac + L + q.k);
          }
        }
      }
      // the points of interest don't move when the sites are added
      { const w = genWorld(7), pois = JSON.stringify(w.pois); w.outposts = []; o.poiSame = JSON.stringify(genWorld(7).pois) === pois; }
      window.__faction = 'tithe'; startMission(8); G.state = 'play'; G.result = null; delete window.__faction;
      const p = G.player, w = G.world, S = w.outposts, aa = S.find(q => q.k === 'aa'), mo = S.find(q => q.k === 'mortar'), wt = S.find(q => q.k === 'watch'), ft = S.find(q => q.k === 'fort');
      o.have = !!(aa && mo && wt && ft);
      p.dropT = 0; p.dead = false; p.inv = 999; p.diveT = 0; p.ragT = 0;
      G.aliens.length = 0; buildAlienGrid();
      o.hidden = S.every(q => q.exit || !q.found); // the flak of a flak extraction is known from the start
      const at = (x, y, t = 0.016) => { p.x = x; p.y = y; p.vx = p.vy = 0; buildAlienGrid(); updateOutposts(t, true); };
      at(aa.x + 400, aa.y); o.found = aa.found && objPoints().some(q => q[5] === 'out');
      // AA: a jet strike inside the ring is shot down, one outside lands
      const C = CALLIN_BY_ID.strafe, n0 = G.strikes.length;
      triggerCallin({ c: C, x: aa.x + 300, y: aa.y, ang: 0 }); o.blocked = G.strikes.length === n0 && G.outFlak.length > 0;
      triggerCallin({ c: CALLIN_BY_ID.barrage || CALLIN_BY_ID.precision, x: aa.x + 300, y: aa.y, ang: 0 }); o.orbital = G.strikes.length > n0;
      const n1 = G.strikes.length; triggerCallin({ c: C, x: aa.x + AA_R + 200, y: aa.y, ang: 0 }); o.outside = G.strikes.length > n1;
      G.strikes.length = 0;
      // a big blast destroys it, and the ring lifts
      p.x = aa.x + 3000; explode(aa.x + 30, aa.y, 120, 900, true);
      o.aaDead = aa.dead && aa.done && G.outDone === 1 && !outAAAt(aa.x, aa.y);
      // mortar: shells only when a spotter has eyes on you, then a charge (E) takes it out
      at(mo.x + 600, mo.y, 0.5); for (let i = 0; i < 20; i++) updateOutposts(0.5, true); o.noSpot = G.outShells.length === 0;
      const sp = spawnAlien(alienType(), mo.x + 750, mo.y, true); if (sp) { sp.emerge = 0; sp.los = true; sp.aggro = true; }
      G.outSpotT = 0; for (let i = 0; i < 20 && !G.outShells.length; i++) { p.x = mo.x + 600; p.y = mo.y; updateOutposts(0.5, true); }
      o.shell = G.outShells.length > 0 && G.outShells.every(s => Math.hypot(s.tx - p.x, s.ty - p.y) < 200);
      G.outShells.length = 0; if (sp) sp.hp = 0; G.aliens.length = 0; buildAlienGrid();
      p.x = mo.x + OUT_DEF.mortar.solid + 20; p.y = mo.y; o.plant = outInteract(p) && G.outCharges.length === 1;
      p.x = mo.x + 3000; for (let i = 0; i < 12; i++) updateOutposts(0.5, true);
      o.charge = mo.dead && G.outCharges.length === 0;
      // watch tower: its light holding you starts a drop; the console code shuts it off
      const nb = (G.breaches || []).length, nd = (G.drops || []).length;
      wt.sweep = 0; wt.ang = 0; p.x = wt.x + 200; p.y = wt.y; wt.losT = 0;
      for (let i = 0; i < 40 && wt.cd <= 0; i++) { p.x = wt.x + 200; p.y = wt.y; wt.sweep = 0; updateOutposts(0.1, true); }
      o.spotted = wt.cd > 0 && wt.lock > 0;
      G.termPanel = null; p.x = wt.con.x; p.y = wt.con.y; o.panel = outInteract(p) && G.termPanel && G.termPanel.t === wt;
      for (const d of wt.code) termArrow(d); updateOutposts(0.016, true);
      o.hacked = wt.off && wt.done && !wt.dead && G.outDone === 3;
      // fortified camp: walls stop you, the crate pays out once
      o.guards = ft.guards.members.length >= 2 && ft.walls.length === 5;
      const s0 = ft.walls.find(s => Math.abs(s.x1 - s.x0) > 40 || Math.abs(s.y1 - s.y0) > 40), mx = (s0.x0 + s0.x1) / 2, my = (s0.y0 + s0.y1) / 2;
      p.jumpT = 0; p.x = mx + 2; p.y = my + 2; updateOutposts(0.016, true); o.wall = Math.hypot(p.x - mx, p.y - my) >= p.r + 6;
      const c0 = G.carried.c; p.nades = 0; p.x = ft.x + 10; p.y = ft.y; outInteract(p);
      o.loot = ft.open && G.carried.c > c0 && p.nades === maxNades() && G.outDone === 4;
      o.rows = outRows()[0][1] === 4 && outXp() > 0;
      o.brief = /Flak Array/.test(outBrief((c, i, t, tip) => t + tip));
      G.result = null; startMission(1); G.state = 'menu';
      return o;
    });
    check(r.gen.length === 0, 'every map gets enemy sites (at least a fortified camp), the same each time' + (r.gen.length ? ' ' + r.gen.slice(0, 8) : ''));
    check(r.far.length === 0, 'sites stay on free ground clear of the start, extraction, terminals, nests and points of interest' + (r.far.length ? ' ' + r.far.slice(0, 8) : ''));
    check(['tithe' + 'aa', 'bugs' + 'aa', 'tithe' + 'mortar', 'bugs' + 'mortar', 'tithe' + 'watch', 'coda' + 'watch', 'coda' + 'fort'].every(k => r.kinds[k]), 'each faction gets its own sites: flak and mortars for the Tithe and the Brood, watch towers for the Tithe and the Coda');
    check(r.poiSame, 'adding the sites does not move the points of interest');
    check(r.have && r.hidden && r.found, 'a mission-8 Tithe map has all four kinds; they start hidden and show once you get near');
    check(r.blocked && r.orbital && r.outside, 'a jet strike inside flak cover is shot down; orbitals and strikes outside the ring land');
    check(r.aaDead, 'explosives destroy the flak site and lift its cover');
    check(r.noSpot && r.shell, 'the mortar only fires while an enemy sees you, and lands near you');
    check(r.plant && r.charge, 'a demolition charge (E) destroys a site after its fuse');
    check(r.spotted, 'a watch tower that holds you in its light calls reinforcements');
    check(r.panel && r.hacked, 'typing the code at the tower console shuts it off');
    check(r.guards && r.wall && r.loot, 'the fortified camp has guards and walls, and its crate pays samples and refills kit');
    check(r.rows && r.brief, 'sites cleared count on the results and pay XP; the briefing lists them');
  }

  // ===== Sector war map (10b-warmap.js) =====
  await page.evaluate(() => { CODA_ON = false; });
  console.log('Campaign war map: two fronts');
  {
    const r = await page.evaluate(() => {
      const o = {}, keep = JSON.stringify(SAVE), daily = G.daily; G.daily = false;
      // layout: two fronts of CAMP_N planets per sector, Swarm on odd levels, Tithe on even, the last one a boss world
      let okLayout = true;
      for (let s = 1; s <= 6; s++) {
        const P = warPlanets(s); WAR_MEMO.delete(s); const Q = warPlanets(s);
        if (P.length !== CAMP_N * 2 || JSON.stringify(P) !== JSON.stringify(Q) || JSON.stringify(P.lanes) !== JSON.stringify(Q.lanes)) okLayout = false;
        if (P[0].level !== warBase(s) || warBase(s + 1) !== warBase(s) + CAMP_N * 2) okLayout = false;
        P.forEach((pl, i) => {
          if (pl.i !== i || pl.level !== warBase(s) + 2 * pl.k + pl.path || pl.boss !== (pl.k === CAMP_N - 1) || campBoss(pl.level) !== pl.boss) okLayout = false;
          if (factionFor(pl.level) !== (pl.path ? 'tithe' : 'bugs')) okLayout = false;
          if (i && !pl.adj.some(j => j < i)) okLayout = false; // every planet links back toward the landing planet
        });
      }
      o.layout = okLayout;
      o.boss = [11, 12].map(L => { const w = genWorld(L); return w.main + ':' + w.colo.kind + ':' + !!w.colo.boss; }).join() === 'boss:worm:true,boss:foundry:true';
      o.noGiants = [6, 7, 8, 9, 10].every(L => !genWorld(L).colo); // the colossi wait for the boss worlds
      const names = warPlanets(1).map(pl => warInfo(pl.level).name); o.names = new Set(names).size === names.length && genWorld(12).name === planetName(12);
      // save repair and migration
      const bad = sanitizeSave({ war: { s: 'x', p: [500, -3, 'a'], n: -1, v: 2 } });
      o.repair = bad.war.s === 1 && bad.war.v === 2 && JSON.stringify(bad.war.p) === '[100,0,0]' && bad.war.n === 0;
      o.oldNull = sanitizeSave({ level: 3 }).war === null && sanitizeSave(null).war === null;
      replaceSave({ level: 5, best: 5, sector: 1 });
      let w = warState(), P = warPlanets(1);
      o.migBest = w.v === 2 && w.p.join() === '100,100,0,0,0,0,100,100,0,0,0,0' && warStateOf(w, P, 2) === 'contested' && warStateOf(w, P, 8) === 'contested';
      replaceSave({ level: 30, best: 30, sector: 1, war: { s: 1, p: [100, 50, 100], a: [], n: 3 } });
      w = warState(); o.migNoFree = w.p.filter(v => v >= 100).length === 10 && !w.p[5] && !w.p[11] && (warValidate(), warIndexOf(SAVE.level) >= 0);
      // unlock rules: a fresh sector opens only the landing planet; the Tithe front opens after it
      replaceSave({ level: 1, best: 1, sector: 1 });
      w = warState(); P = warPlanets(1);
      o.freshOpen = P.filter(pl => warStateOf(w, P, pl.i) !== 'locked').map(pl => pl.i).join() === '0' && !warPick(P[1].level) && !warPick(2);
      const g1 = warAfterMission(1, false, 1, false);
      o.loss = g1.to === 0 && warState().p[0] === 0;
      const g2 = warAfterMission(1, true, 1, false);
      o.win = g2.to === 100 && g2.gain === 100 && g2.opened.length === 2 && warStateOf(warState(), P, 1) === 'contested' && warStateOf(warState(), P, CAMP_N) === 'contested' && SAVE.level === 3;
      o.replay = warAfterMission(1, true, 1, false).gain === 0 && SAVE.level === 3;
      o.libSync = SAVE.lib === warLib(warState()) && SAVE.lib === Math.floor(100 / (CAMP_N * 2));
      // finishing one front sends you to the other; both bosses free the sector
      replaceSave({ level: 11, best: 11, sector: 1, war: { v: 2, s: 1, p: P.map(pl => (pl.k < CAMP_N - 1 ? 100 : 0)), n: 9 } });
      const b1 = warAfterMission(11, true, 1, false);
      o.pathDone = b1.pathDone && b1.boss && !b1.freed && SAVE.level === 12;
      const b2 = warAfterMission(12, true, 1, false);
      o.freed = b2.freed && SAVE.sector === 2 && SAVE.lib === 0 && SAVE.level === warBase(2) && warState().p.every(v => v === 0) && warState().s === 2;
      // quitting changes nothing
      replaceSave({ level: 3, best: 3, sector: 1, war: { v: 2, s: 1, p: P.map(pl => (pl.i === 0 ? 100 : 0)), n: 1 } });
      warQuit(3); o.quit = warState().p.join() === P.map(pl => (pl.i === 0 ? 100 : 0)).join();
      replaceSave(JSON.parse(keep)); G.daily = daily;
      return o;
    });
    check(r.layout, 'every sector has a Swarm and a Tithe front of ' + 6 + ' planets each, levels following on, the last one a boss world');
    check(r.boss && r.noGiants && r.names, 'boss worlds have their faction’s colossus as the main objective; no optional giants elsewhere; planet names are unique in a sector');
    check(r.repair && r.oldNull, 'the war save is repaired, old saves have none');
    check(r.migBest && r.migNoFree, 'old saves migrate: won missions become liberated planets, never a boss world');
    check(r.freshOpen, 'a new sector opens only the landing planet; locked planets can not be picked');
    check(r.loss && r.win && r.replay, 'a loss changes nothing; one win liberates a planet and opens the next one (and the Tithe front)');
    check(r.libSync, 'the sector bar is the share of liberated planets');
    check(r.pathDone && r.freed, 'beating one boss sends you to the other front; both bosses free the sector');
    check(r.quit, 'an abandoned mission changes nothing on the war');
  }
  // ===== Weapon attachments (04g-attachments.js) =====
  console.log('Weapon attachments');
  {
    const r = await page.evaluate(() => {
      const o = {}, keep = JSON.stringify(SAVE);
      // save repair and migration
      const bad = sanitizeSave({ kills: 10, wpn: { rifle: { k: -4, a: { optic: 'scope', muzzle: 7, bogus: 'x' } }, smg: 'x' } });
      o.repair = bad.wpn.rifle.k === 0 && bad.wpn.rifle.a.optic === 'scope' && !('muzzle' in bad.wpn.rifle.a) && !('bogus' in bad.wpn.rifle.a) && !bad.wpn.smg;
      o.migrate = sanitizeSave({ kills: 300, primary: 'dmr' }).wpn.dmr.k === 150 && JSON.stringify(sanitizeSave(null).wpn) === '{}' && JSON.stringify(sanitizeSave({ kills: 0 }).wpn) === '{}';
      o.round = JSON.stringify(sanitizeSave(JSON.parse(JSON.stringify(sanitizeSave({ wpn: { rifle: { k: 99, a: { mag: 'drum' } } } })))).wpn) === '{"rifle":{"k":99,"a":{"mag":"drum"}}}';
      // levels and unlocks
      o.levels = [0, 19, 20, 59, 60, 140, 260, 450, 1e6].map(wpnLevelOf).join() === '1,1,2,2,3,4,5,6,6';
      replaceSave({ wpn: { rifle: { k: 0, a: { optic: 'scope', muzzle: 'brake', mag: 'grip' } } } });
      o.locked = attEquipped('rifle').join() === 'brake' && attDef('rifle') !== WEAPONS.rifle && attDef('shotgun') === WEAPONS.shotgun && attDef('pistol') === WEAPONS.pistol;
      o.noSet = !attSet('rifle', 'optic', 'scope') && !attSet('rifle', 'muzzle', 'drum');
      // numbers: every attachment changes something and keeps its trade-off
      const R = WEAPONS.rifle, A = id => attApply(R, [id]);
      o.drum = A('drum').mag === 45 && A('drum').reload > R.reload && A('drum').mags === R.mags - 2;
      o.quick = A('quick').mag === 21 && A('quick').reload < R.reload;
      o.hush = A('hush').noise < baseNoise(R) && A('hush').dmg < R.dmg;
      o.brake = A('brake').recoil < R.recoil && A('brake').noise > baseNoise(R);
      o.scope = A('scope').spread < R.spread && A('scope').rate > R.rate;
      o.grip = A('grip').recoil < R.recoil && A('grip').spread < R.spread;
      o.pure = R.mag === 30 && R.noise === undefined && attApply(R, []) === R;
      o.all = Object.keys(ATTACH).every(id => ATT_SLOTS.some(s => s[0] === ATTACH[id].slot) && ATT_ICON[id] && ATTACH[id].lvl >= 1 && ATTACH[id].lvl <= ATT_XP.length);
      // in a mission: fitted weapon, laser/light/sight hooks, kills level the weapon
      replaceSave({ tutDone: true, primary: 'rifle', wpn: { rifle: { k: 140, a: { optic: 'scope', mag: 'drum', under: 'lantern', muzzle: 'hider' } } } });
      startMission(2); const p = G.player;
      o.fitted = p.weapons[0].def.mag === 45 && p.weapons[0].ammo === 45 && p.weapons[0].def.att.length === 3 && attLaser() === 700 * 1.5 && attLight() === 1.45;
      DN.dark = 1; o.night = Math.abs(attSight() - 1.15) < 1e-9; DN.dark = 0; o.day = attSight() === 1;
      p.cur = 2; o.side = attLight() === 1 && attLaser() === 700; p.cur = 0;
      const k0 = SAVE.wpn.rifle.k, a = spawnAlien('skitter', p.x + 300, p.y, false); G.attB = true; damageAlien(a, 1e6, 1, 0, true); G.attB = false;
      const b = spawnAlien('skitter', p.x + 300, p.y, false); damageAlien(b, 1e6, 1, 0, true);
      o.kill = SAVE.wpn.rifle.k === k0 + 1;
      const nb = fireBullet(0, 0, 0, 1, 1, 2, 1); o.poolReset = nb.att === false; nb.on = false;
      o.hud = /att-tag/.test(attHudTag());
      // the attachment editor: Weaponry (10e-weaponry.js), primary tab, CUSTOMIZE; it redraws #attPanel after every fit, so look it up each time
      G.state = 'menu'; showStart(); WPY.sel.primary = 'rifle'; WPY.view = 'stats'; TERM.go('weaponry', 'primary', null, true);
      document.getElementById('wpyCust').click();
      const box = () => document.querySelector('#tBody #attPanel');
      o.panel = WPY.view === 'cust' && !!box() && box().querySelectorAll('.att-b').length === 4 + Object.keys(ATTACH).length && box().querySelectorAll('.att-stats div').length === 8;
      box().querySelector('[data-att="quick"]').click(); o.click = SAVE.wpn.rifle.a.mag === 'quick';
      const wr = SAVE.wpn.rifle; o.commit = Array.isArray(wr.cf) && JSON.stringify(wr.cf[wr.ci]) === JSON.stringify(wr.a); // a fit is kept in the active config
      box().querySelector('[data-slot="mag"][data-att="none"]').click(); o.clear = !SAVE.wpn.rifle.a.mag;
      box().querySelector('[data-att="hider"]').click(); o.lockClick = SAVE.wpn.rifle.a.muzzle === 'hider'; // level 4: hider (lv 5) stays as saved but is not fitted
      o.lockFit = !attEquipped('rifle').includes('hider');
      WPY.view = 'stats'; TERM.go(TERM.HOME, null, null, true);
      replaceSave(JSON.parse(keep)); startMission(1); G.state = 'menu';
      return o;
    });
    check(r.repair && r.migrate && r.round, 'weapon save data is repaired, old saves seed the primary with half their kills, and it survives a round trip');
    check(r.levels && r.locked && r.noSet, 'weapon levels follow kills; locked or misplaced attachments are never fitted');
    check(r.drum && r.quick && r.hush && r.brake && r.scope && r.grip && r.pure && r.all, 'every attachment changes the numbers with a trade-off and the base weapon is untouched');
    check(r.fitted && r.night && r.day && r.side, 'a mission fits the attachments: magazine, laser, flashlight and night sight (primary only)');
    check(r.kill && r.poolReset && r.hud, 'only primary bullet kills level the weapon; pooled bullets reset the flag; the HUD shows the glyphs');
    check(r.panel && r.click && r.commit && r.clear && r.lockClick && r.lockFit, 'the Weaponry customise panel lists every slot and stat and fits (into the active config), clears and refuses attachments');
  }

  // ===== Goals and purchases (10g-goal.js) =====
  console.log('Goals and purchases');
  {
    const r = await page.evaluate(() => {
      const keep = JSON.stringify(SAVE), o = {};
      o.def = sanitizeSave({}).goal === null && sanitizeSave({ goal: 'armory:2' }).goal === 'armory:2' && [7, 'x y', 'armory:9', { a: 1 }].every(g => sanitizeSave({ goal: g }).goal === null);
      SAVE.goal = null; SAVE.ship = {}; SAVE.unlocked = []; SAVE.samples = { c: 0, r: 0 };
      const s0 = goalGet(); SAVE.samples = { c: 500, r: 50 }; const s1 = goalGet();
      o.steady = s0.id === s1.id && !s0.pinned && !s0.ready && s0.frac === 0 && s1.ready && s1.frac === 1; // the suggestion doesn't move with the bank
      SAVE.samples = { c: 7, r: 0 }; o.pin = goalPin('armory:2'); const g = goalGet(), A = SHIP_TIER_COST;
      o.tiers = g.id === 'armory:2' && g.pinned && g.cost.c === A[0].c + A[1].c && g.cost.r === (A[0].r || 0) + (A[1].r || 0) && !g.ready && g.have.c === 7 && g.frac > 0 && g.frac < 1;
      o.off = goalPin('armory:2') === false && SAVE.goal === null;
      o.bare = goalPin('cannons') && SAVE.goal === 'cannons:1'; SAVE.ship = { cannons: 1 };
      o.owned = goalGet().id !== 'cannons:1' && goalPin('cannons:1') === false && goalPin('nonsense') === false && goalPin('constructor') === false;
      o.names = goalAll().every(id => { const i = goalInfo(id); return i && i.name && i.icon && i.cost.c + i.cost.r > 0; });
      for (const id of goalAll()) { const m = goalMod(id); if (m) SAVE.ship[m.m.id] = 3; else SAVE.unlocked.push(id); }
      SAVE.goal = null; o.done = goalGet() === null && goalTrackHtml() === '';
      // the damage panel uses damageAlien's rule: rifle pen 1 = half on light armour, nothing above
      const a = wpyArm('rifle'), d = attDef('rifle'); o.arm = a[1] === a[0] / 2 && a[2] === 0 && a[3] === 0 && Math.abs(a[0] - d.dmg * 60 / shotTicks(d.rate)) < 1e-6;
      Object.assign(SAVE, JSON.parse(keep)); saveGame(); return o;
    });
    check(r.def, 'SAVE.goal defaults to null and only keeps a well-formed id');
    check(r.steady, 'the suggested goal stays the same while samples come in');
    check(r.pin && r.tiers && r.off, 'a pinned module tier costs every tier up to it; pinning it again clears it');
    check(r.bare && r.owned, 'a bare module id pins its next tier; owned and unknown ids are never a goal');
    check(r.names, 'every locked item has a name, an icon and a price');
    check(r.done, 'with everything owned there is no goal and no tracker');
    check(r.arm, 'damage by armour follows the armour rule and the real fire rate');
  }

  // ===== Weaponry screen (10e-weaponry.js): roster, throwable numbers, weapon configs, stat rows =====
  console.log('Weaponry screen');
  {
    const r = await page.evaluate(() => {
      const o = {}, keep = JSON.stringify(SAVE), J = x => JSON.stringify(x);
      // the roster: every primary, sidearm, melee weapon, throwable and armour sits on its own tab exactly once, with card art
      const want = { primary: PRIMARIES, secondary: SIDEARMS, melee: Object.keys(MELEE), throwable: Object.keys(THROWABLES), armour: ARMOURS.map(a => a.id) };
      o.roster = [];
      for (const [tab, ids] of Object.entries(want)) {
        const items = wpyItems(tab);
        for (const id of ids) { const n = items.filter(x => x === id).length; if (n !== 1) o.roster.push(tab + ':' + id + ' x' + n); if (wpyTabOf(id) !== tab) o.roster.push(id + ' on ' + wpyTabOf(id)); }
        for (const id of items) if (!ids.includes(id)) o.roster.push(tab + ': stray ' + id);
      }
      o.tabs = WPY_TABS.map(t => t[0]).join() === Object.keys(want).join();
      o.art = Object.values(want).flat().filter(id => !/^\s*<(svg|span)\b/.test(wpyArt(id, 'card')));
      // throwables: WPY_NADE shows what nadeBlast and the throw really do (armory tier 0); explode/stunArea/nadeBlast are spied on
      replaceSave({ tutDone: true, ship: {}, unlocked: START_UNLOCKED.concat(Object.keys(THROWABLES)) });
      startMission(1); G.state = 'play'; G.intro = 0; G.aliens.length = 0;
      const p = G.player; p.dropT = 0; p.dead = false;
      const ex = window.explode, st = window.stunArea, nb = window.nadeBlast, real = {};
      let cur = null;
      try {
        window.explode = (x, y, rr, dmg) => { cur.ex.push([rr, dmg]); };
        window.stunArea = (x, y, R, small) => { cur.stun.push([R, small]); };
        for (const k of Object.keys(THROWABLES)) {
          cur = real[k] = { ex: [], stun: [] }; const f0 = G.fires.length, s0 = G.smokes.length;
          nb({ x: p.x + 3000, y: p.y, k });
          const fire = G.fires.slice(f0), smoke = G.smokes.slice(s0); G.fires.length = f0; G.smokes.length = s0;
          cur.dmg = cur.ex.reduce((m, e) => Math.max(m, e[1]), 0); // blast damage
          cur.r = Math.max(0, ...cur.ex.map(e => e[0]), ...cur.stun.map(e => e[0]), ...fire.map(f => f.r), ...smoke.map(q => q.R)); // the widest effect
          cur.dur = fire.length ? fire[0].life : cur.stun.length ? cur.stun[0][1] : smoke.length ? smoke[0].life : 0; // fire, stun on small bugs, smoke
          // the fuse: throw one 100 units (0.4 s in the air) and step it until it goes off
          let at = null; window.nadeBlast = n => { at = n.t; };
          SAVE.nade = k; p.nades = 9; G.nades.length = 0; throwGrenade();
          const n = G.nades[0]; cur.thrown = n && n.fuse; if (n) { n.tx = n.sx + 100; n.ty = n.sy; n.flight = 0.4; }
          for (let i = 0; i < 300 && at == null && n; i++) updateEffects(0.01);
          window.nadeBlast = nb; cur.at = at;
        }
      } finally { window.explode = ex; window.stunArea = st; window.nadeBlast = nb; }
      o.nade = Object.keys(THROWABLES).filter(k => {
        if (THROWABLES[k].draw || THROWABLES[k].throw) return false; // gear-pack throwables act over time: tests/gear-throwables.mjs measures those
        const N = WPY_NADE[k], R = real[k];
        return !N || N.dmg !== R.dmg || N.r !== R.r || N.dur !== R.dur || R.at == null ||
          (N.fuse ? R.thrown !== N.fuse || Math.abs(R.at - N.fuse) > 0.02 : Math.abs(R.at - 0.4) > 0.02); // fuse 0 = goes off where it lands
      }).map(k => k + ' ' + J(real[k]) + ' vs ' + J(WPY_NADE[k]));
      // weapon configs: three saved fits plus stock (3); a save without cf has its fit in config 1
      replaceSave({ tutDone: true, primary: 'rifle', loadout: DEFAULT_LOADOUT.slice(), wpn: { rifle: { k: 300, a: { optic: 'scope' } } } });
      const rec = () => SAVE.wpn.rifle;
      let s = cfgState('rifle');
      o.cfgStart = s.ci === 0 && J(s.cf) === J([{ optic: 'scope' }, {}, {}]) && !('cf' in rec()) && !('ci' in rec()); // reading writes nothing
      o.cfgSwitch = cfgSwitch('rifle', 1) && J(rec().a) === '{}' && rec().ci === 1 && J(rec().cf[0]) === J({ optic: 'scope' }) && attDef('rifle') === WEAPONS.rifle;
      o.cfgFit = attSet('rifle', 'mag', 'drum') && !!cfgCommit('rifle') && J(rec().cf[1]) === J({ mag: 'drum' }) && J(rec().cf[0]) === J({ optic: 'scope' }) && wpyStats('rifle').find(q => q.k === 'cap').v === 45;
      o.cfgBack = cfgSwitch('rifle', 0) && J(rec().a) === J({ optic: 'scope' }) && attEquipped('rifle').join() === 'scope' && J(rec().cf[1]) === J({ mag: 'drum' }) && cfgSwitch('rifle', 0) === false;
      o.cfgStock = cfgSwitch('rifle', 3) && J(rec().a) === '{}' && attDef('rifle') === WEAPONS.rifle && (s = cfgState('rifle'), s.ci === 3 && J(s.cf) === J([{ optic: 'scope' }, { mag: 'drum' }, {}]));
      const t = sanitizeSave(JSON.parse(J(SAVE))).wpn.rifle;
      o.cfgSave = J(t) === J(rec()) && t.ci === 3 && t.cf.length === 3;
      // a preset applied while on stock fits its parts; the screen shows them in the first free config
      const kit = Object.assign(currentKit('Test'), { att: ['quick'] });
      o.cfgPreset = applyKit(kit) && rec().ci === 3 && J(rec().a) === J({ mag: 'quick' }) && (s = cfgState('rifle'), s.ci === 2 && J(s.cf) === J([{ optic: 'scope' }, { mag: 'drum' }, { mag: 'quick' }]));
      // save repair: cf only as exactly three cleaned slot maps, ci 0..3 (else 0), both dropped without a valid cf
      const bad = sanitizeSave({ wpn: { rifle: { k: 5, a: { optic: 'reflex' }, cf: [{ optic: 'scope', bogus: 'x' }, 'junk', { mag: 7, under: 'grip', optic: 'x'.repeat(30) }], ci: 2 },
        smg: { k: 1, a: {}, cf: [{}, {}], ci: 1 }, dmr: { k: 1, a: {}, cf: [{}, {}, {}], ci: 7 }, shotgun: { k: 1, a: {}, ci: 2 }, pistol: { k: 1, a: {}, cf: 'x', ci: 1.5 } } }).wpn;
      o.cfgRepair = J(bad.rifle) === J({ k: 5, a: { optic: 'reflex' }, cf: [{ optic: 'scope' }, {}, { under: 'grip' }], ci: 2 }) && J(bad.smg) === J({ k: 1, a: {} }) &&
        J(bad.dmr) === J({ k: 1, a: {}, cf: [{}, {}, {}], ci: 0 }) && J(bad.shotgun) === J({ k: 1, a: {} }) && J(bad.pistol) === J({ k: 1, a: {} });
      // stat rows: six for guns and armour, five for throwables and melee, finite numbers and bar fills
      replaceSave({ tutDone: true });
      const six = PRIMARIES.concat(SIDEARMS, ARMOURS.map(a => a.id)), five = Object.keys(THROWABLES).concat(Object.keys(MELEE));
      o.rows = [];
      for (const id of six.concat(five)) {
        const rs = wpyStats(id), n = six.includes(id) ? 6 : 5;
        if (rs.length !== n) o.rows.push(id + ' has ' + rs.length + ' rows');
        for (const q of rs) if (!q.k || !q.n || typeof q.t !== 'string' || !Number.isFinite(q.v) || !Number.isFinite(q.f) || q.f < -0.01 || q.f > 1.2 || Math.abs(q.up) !== 1) o.rows.push(id + '.' + q.k + ' v ' + q.v + ' f ' + q.f);
        if (new Set(rs.map(q => q.k)).size !== rs.length) o.rows.push(id + ' repeats a row');
      }
      const v = (id, k) => wpyStats(id).find(q => q.k === k).v;
      o.armour = v('skein', 'spd') > v('oathline', 'spd') && v('oathline', 'spd') > v('anvil', 'spd') && v('skein', 'arm') < v('oathline', 'arm') && v('oathline', 'arm') < v('anvil', 'arm');
      replaceSave(JSON.parse(keep)); startMission(1); G.state = 'menu';
      return o;
    });
    check(r.tabs && r.roster.length === 0, 'every primary, sidearm, melee weapon, throwable and armour is on its Weaponry tab exactly once' + (r.roster.length ? ' ' + JSON.stringify(r.roster) : ''));
    check(r.art.length === 0, 'every Weaponry card has art' + (r.art.length ? ' ' + JSON.stringify(r.art) : ''));
    check(r.nade.length === 0, 'the throwable stats (damage, radius, effect time, fuse) match what the grenades really do' + (r.nade.length ? ' ' + JSON.stringify(r.nade) : ''));
    check(r.cfgStart && r.cfgSwitch && r.cfgFit && r.cfgBack && r.cfgStock, 'weapon configs: an old fit is config 1; switching swaps the fitted parts and keeps each config; stock fits nothing');
    check(r.cfgSave && r.cfgRepair, 'weapon configs survive a save round trip; broken ones are repaired or dropped');
    check(r.cfgPreset, 'a preset loaded while on stock shows up in a free config');
    check(r.rows.length === 0 && r.armour, 'stat rows: six for guns and armour, five for throwables and melee; lighter armour is faster and softer' + (r.rows.length ? ' ' + JSON.stringify(r.rows) : ''));
  }

  console.log('Stealth: cones, sneaking, takedowns');
  {
    const r = await page.evaluate(() => {
      const o = {};
      SAVE.difficulty = 1; window.__faction = 'bugs'; startMission(3); G.state = 'play'; G.tut = null; G.intro = 0;
      const p = G.player; p.dropT = 0; p.dead = false; p.vx = p.vy = 0;
      const clear = (x, y) => !rockHit(x, y, 30);
      let ox = 0; for (let k = 0; k < 40 && !(clear(p.x + 120, p.y) && clear(p.x + 60, p.y) && clear(p.x, p.y)); k++) { p.x += 80; ox++; }
      G.aliens.length = 0;
      // cones: the same bug, 120 away, facing toward vs away from the soldier
      o.front = coneMul({ d: {}, ang: Math.PI }, -120, 0); o.back = coneMul({ d: {}, ang: 0 }, -120, 0); o.fly = coneMul({ d: { fly: 1 }, ang: 0 }, -120, 0);
      const run = (ang, n) => { G.aliens.length = 0; const a = spawnAlien('skitter', p.x + 80, p.y, false, true); a.emerge = 0; a.ang = ang; a.wx = a.x; a.wy = a.y; a.wanderT = 99; a.lookT = 99;
        for (let i = 0; i < n; i++) { buildAlienGrid(); a.ang = ang; a.lookA = null; updateAliens(1 / 60); } return a; };
      const seenFront = run(Math.PI, 90), seenBack = run(0, 90);
      o.frontSus = seenFront.aggro || seenFront.sus > 0.5; o.backSus = !seenBack.aggro && seenBack.sus === 0;
      // sneaking: slower and seen closer than walking
      keys.KeyD = true; keys.AltLeft = true; for (let i = 0; i < 30; i++) updatePlayer(1 / 60);
      o.sneak = p.sneak && !p.sprint; const vS = Math.hypot(p.vx, p.vy); const sS = sightRange();
      keys.AltLeft = false; for (let i = 0; i < 30; i++) updatePlayer(1 / 60);
      const vW = Math.hypot(p.vx, p.vy), sW = sightRange(); keys.KeyD = false;
      o.slower = vS < vW * 0.7; o.closer = sS < sW;
      // takedown: an unaware spewer dies to one knife swing, silently; an aware one doesn't
      SAVE.melee = 'knife'; p.vx = p.vy = 0;
      G.aliens.length = 0; const s1 = spawnAlien('spewer', p.x + 30, p.y, false, true); s1.emerge = 0; s1.sus = 0; p.ang = 0; p.meleeT = 0; buildAlienGrid();
      o.prompt = takedownTarget() === s1;
      meleeAttack(); o.td = s1.hp <= 0;
      G.aliens.length = 0; const s2 = spawnAlien('spewer', p.x + 30, p.y, true, true); s2.emerge = 0; p.meleeT = 0; buildAlienGrid();
      meleeAttack(); o.noTd = s2.hp > 0;
      // a brute is only backstabbed: hurt and dazed, not killed
      G.aliens.length = 0; const b = spawnAlien('brute', p.x + 40, p.y, false, true); b.emerge = 0; b.sus = 0; p.meleeT = 0; buildAlienGrid();
      meleeAttack(); o.brute = b.hp > 0 && b.hp < b.d.hp * G.diff.hp && b.stun > 1;
      // ambush: a shot on an unaware bug hits harder than on an aware one
      G.aliens.length = 0; const u = spawnAlien('spitter', p.x + 300, p.y, false, true), w = spawnAlien('spitter', p.x + 300, p.y + 80, true, true);
      const hu = u.hp, hw = w.hp; damageAlien(u, 20, 1, 0, false, 1); damageAlien(w, 20, 1, 0, false, 1);
      o.ambush = (hu - u.hp) > (hw - w.hp) * 1.4;
      // unsuppressed gunfire: flash seen past hearing range, rounds landing nearby; a suppressor hides both
      const R = WEAPONS.rifle, H = attApply(R, ['hush']), HD = attApply(R, ['hider']);
      o.flashR = flashRange(R, 380) > 380 && flashRange(H, 190) === 0 && flashRange(HD, 323) < flashRange(R, 380) && gunSuppressed(H) && !gunSuppressed(R);
      for (let k = 0; k < 60 && !(lineOfSight(p.x, p.y, p.x + 640, p.y) && clear(p.x + 480, p.y) && clear(p.x + 600, p.y + 60)); k++) p.x += 90;
      const fresh = (dx, dy, ang) => { G.aliens.length = 0; shotsClear(); G.noise = 0; const a = spawnAlien('skitter', p.x + dx, p.y + dy, false, true); a.emerge = 0; a.ang = ang; a.wx = a.x; a.wy = a.y; a.wanderT = 99; a.lookT = 99; a.sus = 0; return a; };
      const step = a => { buildAlienGrid(); updateAliens(1 / 60); return a; };
      let a = fresh(480, 0, Math.PI); recordShot(380, p, R); step(a); o.flashSeen = !a.aggro && a.sus >= 0.7 && a.inspectT > 0 && Math.abs(a.lastX - p.x) < 1; // too far to hear (380), facing the flash
      a = fresh(480, 0, 0); recordShot(380, p, R); step(a); o.flashBack = a.sus === 0; // looking away
      a = fresh(480, 0, Math.PI); recordShot(190, p, H); step(a); o.flashHush = a.sus === 0; // suppressed: no flash
      a = fresh(300, 0, 0); recordShot(380, p, R); step(a); o.heard = !a.aggro && a.sus >= 0.7; // within earshot, even looking away
      a = fresh(300, 0, 0); recordShot(190, p, H); step(a); o.hushQuiet = a.sus === 0; // the same shot suppressed
      // a round landing 60 from a bug far out of earshot
      const land = d => { const a = fresh(600, 60, 0); const b = fireBullet(p.x + 20, p.y, 0, 5000, 1, 0, 580 / 5000); b.loud = !gunSuppressed(d); for (let i = 0; i < 10; i++) updateBullets(1 / 60);
        a.x = a.wx = b.x; a.y = a.wy = b.y + 60; o.far = b.x - p.x > 250; G.noise = 0; step(a); return a; }; // wherever the round stopped
      a = land(R); o.snap = o.far && !a.aggro && a.sus >= 0.8 && a.inspectT > 0 && a.lastX < a.x - 100; o.snapClear = SHOTS.n === 0 && SHOTS.fr === 0;
      a = land(H); o.snapHush = a.sus === 0;
      // firing for real marks rounds loud or not from the fitted muzzle
      const shoot = d => { shotsClear(); G.noise = 0; for (const b of BULLETS) b.on = false; const w0 = p.weapons[0]; p.cur = 0; w0.def = d; w0.ammo = 5; p.fireT = 0; p.reloadT = 0; p.sprint = false; mouse.down = true; mouse.consumed = false; updatePlayer(1 / 60); mouse.down = false; const b = BULLETS.find(b => b.on); return { loud: b && b.loud, fr: SHOTS.fr }; };
      G.aliens.length = 0; MEL.t = 9; const s1r = shoot(R), s1h = shoot(H); // the melee swing from above is over: it holds the gun (04n-melee)
      o.fire = s1r.loud === true && s1r.fr > 0 && s1h.loud === false && s1h.fr === 0;
      for (const b of BULLETS) b.on = false; shotsClear();
      G.aliens.length = 0; window.__faction = undefined; startMission(1); G.state = 'menu';
      return o;
    });
    check(r.front === 1 && r.back < 0.3 && r.fly === 1, 'bugs see full range ahead, a quarter behind; flyers see all round');
    check(r.frontSus && r.backSus, 'a bug facing you notices you; the same bug facing away does not');
    check(r.sneak && r.slower && r.closer, 'Alt sneaks: slower, and bugs see you closer than walking');
    check(r.prompt && r.td && r.noTd, 'melee on an unaware bug is a silent takedown (with a prompt); an aware bug just takes a hit');
    check(r.brute, 'heavies are backstabbed (hurt and dazed), not killed outright');
    check(r.ambush, 'shots on a bug that has not noticed you do more damage');
    check(r.flashR && r.fire, 'an unsuppressed gun shows a muzzle flash and fires loud rounds; a suppressor does neither');
    check(r.flashSeen && r.flashBack && r.heard, 'a bug facing an unsuppressed shot gets suspicious beyond earshot; one looking away only when it hears it');
    check(r.snap && r.snapClear, 'a loud round landing next to a bug makes it suspicious and look back along the shot');
    check(r.flashHush && r.hushQuiet && r.snapHush, 'suppressed shots at the same distances go unnoticed');
  }

  console.log('Combat feel: hit reactions, stagger, bite, corpse slide');
  {
    const r = await page.evaluate(() => {
      const o = {}, fac0 = window.__faction; window.__faction = 'bugs'; startMission(3); G.state = 'play'; G.aliens.length = 0; const p = G.player; p.dropT = 0; G.intro = 0;
      // a heavy hit staggers a light bug once, then the cooldown stops a stun-lock; small hits only jolt
      const s = spawnAlien('spitter', p.x + 600, p.y, true, true); s.emerge = 0;
      damageAlien(s, 10, 900, 0, false, 1); o.jolt = s.jolt > 0 && s.jx === 1 && !(s.stag > 0);
      G.t += 1; damageAlien(s, 50, 900, 0, false, 1); o.stag = s.stag >= STAG.min && s.stag <= STAG.max && s.atkT >= s.stag;
      const st = s.stag; damageAlien(s, 50, 900, 0, false, 1); o.noLock = s.stag === st;
      // shotgun pellets in one frame add up
      const s2 = spawnAlien('spitter', p.x + 600, p.y + 80, true, true); s2.emerge = 0; G.t += 1;
      for (let i = 0; i < 3; i++) damageAlien(s2, 16, 900, 0, false, 1); o.sum = s2.stag > 0;
      // heavies never stagger, and a leaping hunter is knocked out of its leap
      const b = spawnAlien('brute', p.x + 600, p.y - 120, true, true); G.t += 1; damageAlien(b, 200, 900, 0, false, 5); o.heavy = !(b.stag > 0) && b.jolt > 0;
      const h = spawnAlien('hunter', p.x + 600, p.y + 160, true, true); h.hp = h.max = 500; h.state = 2; G.t += 1; damageAlien(h, 50, 900, 0, false, 1); o.leap = h.state === 0 && h.stag > 0;
      // the skitter rears back before it bites, and misses if you step out of reach
      G.aliens.length = 0; const k = spawnAlien('skitter', p.x + p.r + 14, p.y, true, true); k.emerge = 0; k.atkT = 0; p.inv = 0; const hp = p.hp = 100;
      updateAliens(0.016); o.wind = k.bite > 0 && p.hp === hp;
      p.x -= 200; for (let i = 0; i < 12; i++) updateAliens(0.016); o.miss = p.hp === hp && !(k.bite > 0) && k.lunge > 0;
      p.x += 200; k.x = p.x + p.r + 12; k.y = p.y; k.atkT = 0; for (let i = 0; i < 14; i++) { k.x = p.x + p.r + 12; k.y = p.y; updateAliens(0.016); } o.bite = p.hp < hp;
      // a kill shoves the corpse along the blow; bigger bodies slide less; pooled decals start still
      const c = spawnAlien('skitter', p.x + 600, p.y + 300, true, true), cb = spawnAlien('brute', p.x + 600, p.y - 300, true, true);
      damageAlien(c, 1e6, 950, 0, true); damageAlien(cb, 1e6, 950, 0, true);
      const cs = DECALS.filter(d => d.on && d.kind === 3 && G.t - d.t0 < 0.01), sk = cs.find(d => d.type === 'skitter'), br = cs.find(d => d.type === 'brute');
      o.slide = !!sk && !!br && sk.vx > 300 && Math.abs(sk.vy) < 1 && br.vx > 0 && br.vx < sk.vx * 0.5;
      o.reset = decal(0, 0, 5, '#fff', 0).vx === 0;
      // deaths: leaving the area is named, and Tithe fire is not friendly fire
      G.ffDeaths = 0; G.lastHit = 'the Tithe'; p.dead = false; p.hp = 1; killPlayer(); o.tithe = G.ffDeaths === 0;
      G.lastHit = 'your own stratagem'; p.dead = false; killPlayer(); o.own = G.ffDeaths === 1;
      G.lastHit = 'a Bailiff bolt'; p.dead = false; killPlayer(); o.bolt = G.ffDeaths === 1;
      // explosive rounds burst at the crosshair (armAt), never closer than the minimum, and still stop on a bug in the way
      { G.aliens.length = 0; buildAlienGrid(); const ex = explode, booms = []; window.explode = (x, y, ...r) => { booms.push([x, y]); };
        const shoot = (sx, sy) => { mouse.sx = VW / 2 + sx * SCALE; mouse.sy = VH / 2 + sy * SCALE; const b = fireBullet(p.x + 20, p.y, 0, 560, 0, 0, 900 / 560, { r: 85, dmg: 1 }); armAt(b, p.x + 20, p.y, 105, 900); for (let i = 0; i < 200 && b.on; i++) updateBullets(0.016); return booms.pop(); };
        G.cam.x = p.x; G.cam.y = p.y; p.sway = 0;
        const b1 = shoot(320, 0); o.armFar = !!b1 && Math.abs(b1[0] - (p.x + 320)) < 4 && Math.abs(b1[1] - p.y) < 4;
        const b2 = shoot(30, 0); o.armMin = !!b2 && Math.abs(b2[0] - (p.x + 125)) < 4;
        const bug = spawnAlien('spitter', p.x + 200, p.y, true, true); bug.emerge = 0; buildAlienGrid();
        const b3 = shoot(400, 0); o.armHit = !!b3 && b3[0] < p.x + 220; bug.hp = 0; G.aliens.length = 0;
        window.explode = ex; }
      // a stratagem code key left muted must not stop the walker walking that way once it's released
      { G.aliens.length = 0; p.dead = false; p.hp = 100; p.ragT = 0; G.menu.open = false; G.termPanel = null; const wk = spawnWalker(p.x, p.y); if (wk) wk.deploy = 0; walkerInteract(p);
        CM.mute = { KeyW: 1 }; keys.KeyW = false; updatePlayer(0.016); const y0 = p.y; keys.KeyW = true; for (let i = 0; i < 40; i++) updatePlayer(0.016); keys.KeyW = false;
        o.unmute = !!p.mech && !CM.mute.KeyW && p.y < y0 - 5; if (p.mech) exitWalker(p, false); }
      window.__faction = fac0; startMission(1); G.state = 'menu';
      return o;
    });
    check(r.jolt && r.stag && r.noLock && r.sum, 'hits jolt bugs; a heavy hit (or a frame of pellets) staggers a light bug once, with a cooldown');
    check(r.heavy && r.leap, 'heavies only jolt; a staggered hunter drops out of its leap');
    check(r.wind && r.miss && r.bite, 'a skitter rears back before it bites and misses if you step away');
    check(r.slide && r.reset, 'kills slide the corpse along the blow, bigger bodies less');
    check(r.armFar && r.armMin && r.armHit, 'rockets and grenades burst at the crosshair, not in your face, and still stop on a bug in the way');
    check(r.unmute, 'a released code key is un-muted even while piloting a vehicle');
    check(r.tithe && r.own && r.bolt, 'Tithe and enemy fire deaths are not counted as friendly fire');
  }
  console.log('Ground navigation');
  {
    const results = await page.evaluate(() => {
      const random = Math.random, faction = window.__faction;
      const results = {};
      try {
        for (const kind of ['rocks', 'wall', 'wreck', 'gap', 'open', 'vehicle', 'fire']) {
          Math.random = mulberry32(4701);
          window.__faction = kind === 'wall' ? MACH_ID : 'bugs';
          startMission(3); G.diff = { speed: 1, ...DIFFS[1] }; G.tut = G.intro = null; G.aliens.length = 0;
          const w = G.world, p = G.player;
          Object.assign(p, { x: 2400, y: 1000, dropT: 0 });
          w.props = []; w.pois = []; w.evac = w.heart = null;
          const rocks = [];
          if (kind === 'rocks') for (const y of [935, 1000, 1065]) rocks.push({ x: 1200, y, r: 51 });
          if (kind === 'gap') for (const y of [920, 1060]) rocks.push({ x: 1200, y, r: 54 });
          w.grid.fill(rocks);
          if (kind === 'wreck') w.pois.push({ k: 'wreck', x: 1200, y: 1000 });
          if (kind === 'vehicle') G.rovers.push({ x: 1200, y: 1000, a: 0, deploy: 0 });
          if (kind === 'fire') G.fires.push({ x: 1200, y: 1000, r: 50, life: 8 });
          const wall = ['wall', 'open'].includes(kind) && spawnEmplace('barrier', 1200, 1000);
          for (let i = 0; i < 8; i++) {
            const a = spawnAlien(kind === 'wall' ? 'shear' : 'skitter', 1050 - 26 * i, 1000, false, true);
            a.emerge = 0; a.rally = { x: 1400, y: 1000 }; a.wanderT = 20; a.wx = 1400;
          }
          // Simulate a completed bite. Its countdown can end just below zero.
          if (kind === 'rocks') for (const a of G.aliens) a.bite = -0.01;
          let clips = 0, through = 0, searches = 0;
          for (let tick = 0; tick < 420; tick++) {
            if (kind === 'open' && tick === 70) EMP.list.length = 0;
            if (kind === 'vehicle' && tick < 100) G.rovers[0].y += 0.25;
            buildAlienGrid(); updateAliens(STEP);
            searches = Math.max(searches, 2 - NAV.budget);
            for (const a of G.aliens) {
              if (rocks.some(r => Math.hypot(a.x - r.x, a.y - r.y) < r.r * .95 + a.r - .01)) clips++;
              if (EMP.list.length && empDist2(wall, a.x, a.y) < (a.r + wall.d.th - .01) ** 2) clips++;
              if (kind === 'wreck' && Math.hypot(a.x - 1200, a.y - 1000) < 26 + a.r - .01) clips++;
              if (kind === 'vehicle' && Math.hypot(a.x - 1200, a.y - G.rovers[0].y) < 32) clips++;
              if (kind === 'fire' && Math.hypot(a.x - 1200, a.y - 1000) < 50) clips++;
              if (kind === 'gap' && Math.abs(a.x - 1200) < 2 && Math.abs(a.y - 990) < 10) through++;
              if (kind === 'open' && tick > 70 && Math.abs(a.x - 1200) < 2 && Math.abs(a.y - 1000) < 65) through++;
            }
            if (kind === 'wreck') solidRing(1200, 1000, 26);
          }
          results[kind] = { reached: G.aliens.filter(a => !a.rally).length, clips, through, searches };
        }
      } finally { Math.random = random; window.__faction = faction; }
      return results;
    });
    for (const [kind, r] of Object.entries(results))
      check(r.reached === 8 && !r.clips && r.searches <= 2 && (!['gap', 'open'].includes(kind) || r.through), kind + ' ' + JSON.stringify(r));
  }
  {
    const left = await page.evaluate(() => { // a Bile Titan (r 60) between boulders spaced the way genWorld spaces them
      const random = Math.random, faction = window.__faction;
      try {
        Math.random = mulberry32(4703); window.__faction = 'bugs';
        startMission(3); G.tut = G.intro = null; G.aliens.length = 0;
        const p = G.player, w = G.world;
        w.grid.fill([{ x: 1090, y: 1040, r: 59 }, { x: 1247, y: 870, r: 83 }, { x: 1259, y: 1148, r: 35 }]); w.props = []; w.pois = []; w.evac = w.heart = null;
        Object.assign(p, { x: 700, y: 1060, dropT: 0, hp: 1e9 });
        const a = spawnAlien('titan', 1200, 1001, true, true); a.emerge = 0;
        for (let i = 0; i < 900; i++) { Object.assign(p, { x: 700, y: 1060 }); buildAlienGrid(); updateAliens(STEP); }
        return a.x;
      } finally { Math.random = random; window.__faction = faction; }
    });
    check(left < 1000, 'a Bile Titan gets out from between boulders (x ' + Math.round(left) + ')');
  }
  {
    const pursuit = await page.evaluate(() => {
      const random = Math.random, faction = window.__faction;
      try {
        Math.random = mulberry32(4702);
        window.__faction = MACH_ID;
        startMission(4); G.diff = { speed: 1, ...DIFFS[1] }; G.tut = null; G.aliens.length = 0;
        const p = G.player, w = G.world;
        w.grid.fill([]); w.props = []; w.pois = []; w.evac = w.heart = null;
        Object.assign(p, { x: 1400, y: 1000, dropT: 0 });
        const a = spawnAlien('bailiff', 1000, 1000, true, true);
        a.emerge = a.atkT = 0;
        const tick = () => { buildAlienGrid(); updateAliens(STEP); };
        tick();
        const warned = a.state === 1;
        G.smokes.push({ x: 1400, y: 1000, r: 240, life: 10 });
        a.losT = 0; p.y += 150;
        for (let i = 0; i < 20; i++) tick();
        const locked = a.state === 1 && a.aimY === 1000 && a.lastY === 1000;
        for (let i = 0; i < 80; i++) tick();
        const searched = a.x > 1040 && Math.abs(a.y - 1000) < 10;
        G.smokes.length = 0;
        for (let i = 0; i < 22; i++) tick();
        return { warned, locked, searched, reacquired: a.lastY === 1150 };
      } finally { Math.random = random; window.__faction = faction; }
    });
    check(Object.values(pursuit).every(Boolean), 'Tithe warning, last seen position and reacquisition ' + JSON.stringify(pursuit));
  }

  // ===== Fort walls: enemies use the gate, vehicles stay outside the walls =====
  {
    const r = await page.evaluate(() => {
      const o = { far: [], through: [] }, hurt = hurtPlayer; hurtPlayer = () => {};
      for (const fac of ['bugs', 'tithe']) { window.__faction = fac; for (const side of ['in', 'out']) {
        startMission(5); G.state = 'play'; G.intro = null; G.hz = null; G.tut = null; G.colossi = [];
        const w = G.world, p = G.player, q = w.outposts.find(f => f.k === 'fort'), n = [[0, -1], [1, 0], [0, 1], [-1, 0]][q.gap];
        // the soldier in the yard, the pack behind the back wall; then the other way round
        const inX = q.x + n[0] * 20, inY = q.y + n[1] * 20, outX = q.x - n[0] * (q.R + 60), outY = q.y - n[1] * (q.R + 60), px = side === 'in' ? inX : outX, py = side === 'in' ? inY : outY;
        G.aliens.length = 0; p.dropT = 0; const pack = [];
        for (let i = 0; i < 4; i++) {
          const a = spawnAlien(fac === 'bugs' ? ['skitter', 'hunter', 'brute', 'charger'][i] : ['shear', 'bailiff', 'shear', 'assessor'][i], (side === 'in' ? outX : inX) + (i % 2) * 44 - 22, (side === 'in' ? outY : inY) + (i >> 1) * 44 - 22, true, true);
          a.emerge = 0; a.hp = a.max = 1e6; pack.push(a);
        }
        const got = new Set();
        for (let k = 0; k < 60 * 25 && got.size < 4; k++) {
          p.x = px; p.y = py; p.hp = 100; p.ragT = p.diveT = 0; G.stop = 0;
          for (const m of w.nests) m.spawnT = 9;
          for (const a of G.aliens) if (!pack.includes(a)) a.hp = 0;
          simulationStep();
          for (const a of pack) if (a.type === 'bailiff' || a.type === 'assessor' ? a.hp > 0 : d2(a.x, a.y, px, py) < (a.r + p.r + 40) ** 2) got.add(a); // shooters may fire over the walls
        }
        for (const a of pack) if (!got.has(a)) o.far.push(fac + ' ' + side + ' ' + a.type);
        if (side === 'in') for (const kind of ['walker', 'rover']) { // straight at the back wall from inside
          G.aliens.length = 0; p.x = q.x; p.y = q.y;
          const v = (kind === 'walker' ? spawnWalker : spawnRover)(q.x, q.y); v.deploy = 0; interact();
          const key = n[0] ? (n[0] > 0 ? 'KeyA' : 'KeyD') : n[1] > 0 ? 'KeyW' : 'KeyS', aboard = !!(p.mech || p.car); let out = false;
          for (let k = 0; k < 150; k++) { keys[key] = true; G.aliens.length = 0; simulationStep(); if (Math.max(Math.abs(v.x - q.x), Math.abs(v.y - q.y)) > q.R) out = true; }
          keys[key] = false;
          if (out || !aboard || d2(v.x, v.y, q.x, q.y) < 20 ** 2) o.through.push(fac + ' ' + kind);
          if (p.mech) exitWalker(p); if (p.car) roverKey('KeyE'); G.walkers.length = G.rovers.length = 0;
        }
      } }
      window.__faction = undefined; hurtPlayer = hurt; G.state = 'menu'; return o;
    });
    check(!r.far.length, 'enemies behind a fort wall come round through the gate' + (r.far.length ? ': ' + r.far.join(', ') : ''));
    check(!r.through.length, 'a walker and a rover are stopped by fort walls' + (r.through.length ? ': ' + r.through.join(', ') : ''));
  }
  await page.evaluate(() => { CODA_ON = true; }); // round-6 blocks were written with the Coda on
  console.log('Colossi (04i-colossi)');
  {
    const r = await page.evaluate(() => {
      const o = {}; window.__faction = null; window.__colossus = null;
      const kinds = {}; o.early = true; o.match = true;
      for (let L = 1; L <= 60; L++) { const w = genWorld(L); if (!w.colo) { if (campBoss(L)) o.match = false; continue; } if (!campBoss(L) || !w.colo.boss) o.early = false; kinds[w.colo.kind] = 1; if (COLO_KIND[w.faction] !== w.colo.kind) o.match = false; if (d2(w.colo.x, w.colo.y, w.start.x, w.start.y) < 1300 * 1300) o.match = false; }
      o.kinds = Object.keys(kinds).sort().join();
      window.__colossus = 'off'; o.off = [6, 8, 12, 16, 18].every(L => !genWorld(L).colo);
      window.__colossus = 'worm'; window.__faction = 'bugs'; o.forced = genWorld(2).colo && genWorld(2).colo.kind === 'worm';
      window.__colossus = null; window.__faction = null;
      o.order = ORDER_TYPES.some(t => t.k === 'colossus' && t.min === 6);
      // a worm in a running mission
      startMission(7); G.state = 'play'; G.tut = null; G.diff = Object.assign({ speed: 1 }, DIFFS[2]); G.aliens.length = 0; G.colossi.length = 0; G.maxAliens = 40;
      const p = G.player; p.dropT = 0; p.dead = false; p.hp = p.max = 1e9;
      const B = spawnColossus('worm', p.x + 300, p.y); buildAlienGrid();
      o.parts = B.parts.length === 12 && G.aliens.filter(a => a.colo).length === 12 && G.coloN === 12;
      for (let i = 0; i < 40; i++) spawnAlien('skitter', p.x + 900, p.y, false); o.cap = G.aliens.length - G.coloN === 40;
      o.asleep = !B.awake;
      const h = B.head; o.underSafe = damageAlien(h, 500, 1, 0, true, 5) === 'bounce' && B.hp === B.max; // can't hurt it under the ground
      h.under = false; B.state = 'arc';
      const hp0 = B.hp; damageAlien(h, 100, 1, 0, true, 1); const small = hp0 - B.hp;
      const hp1 = B.hp; damageAlien(h, 100, 1, 0, true, 5); const big = hp1 - B.hp;
      o.armour = small > 0 && small < 15 && big >= 100 && B.awake;
      B.state = 'hunt'; h.under = true;
      let bad = 0;
      for (let i = 0; i < 600; i++) { buildAlienGrid(); updateColossi(1 / 30); for (const a of B.parts) if (![a.x, a.y, a.h].every(Number.isFinite)) bad++; if (B.state === 'arc') o.surfaced = true; }
      o.bad = bad; o.engaged = coloEngaged() === B;
      const k0 = G.kills, s0 = G.world.samples.length; G.ord = 0; const ok = SAVE.order; ORDERS_ON = true; SAVE.order = { k: 'colossus', goal: 2, prog: 0, n: 1, reward: { c: 8, r: 2 } };
      coloDown(B, 1, 0); buildAlienGrid(); updateAliens(0.016);
      o.down = B.dead && G.kills === k0 + 1 && G.world.samples.length === s0 + 4 && G.ord === 1 && !G.aliens.some(a => a.colo) && !coloEngaged();
      SAVE.order = ok; ORDERS_ON = false;
      // the walking factory: chin gun shoots off, drops a squad, small arms bounce off the front
      G.aliens.length = 0; G.colossi.length = 0; G.stop = 0;
      const F = spawnColossus('foundry', p.x + 400, p.y); F.ang = Math.PI; foundryPlace(F); coloWake(F);
      const f0 = F.hp; o.front = damageAlien(F.body, 100, 1, 0, true, 2) === 'bounce' && F.hp < f0 && f0 - F.hp < 10;
      const f1 = F.hp; o.core = damageAlien(F.body, 100, -1, 0, true, 1) === 'bounce' && damageAlien(F.body, 100, -1, 0, true, 3) === 'crit' && f1 - F.hp > 100; // from behind: the core
      { updateColossi(1 / 30); buildAlienGrid(); const x = p.x; p.x -= 200; o.turret = pickTurretTarget({ type: 'rsentry', x: F.x - 300, y: F.y }); o.turret = !!o.turret && !!o.turret.a.colo; p.x = x; o.stab = F.parts.some(a => { const g = a.aggro; a.aggro = false; const r = canTakedown(a); a.aggro = g; return r; }); }
      damageAlien(F.gun, 1e6, 1, 0, true, 4); o.gun = F.gunDead && F.gun.hp <= 0 && F.hp > 0;
      { const x = p.x, y = p.y, M = p.mech = { x: F.x + 5, y: F.y }; updateColossi(1 / 60); o.hull = Math.hypot(M.x - F.x, M.y - F.y) > F.d.r && p.x === M.x; p.mech = null; p.x = x; p.y = y; }
      F.dropT = 0; let drop = 0; for (let i = 0; i < 300; i++) { buildAlienGrid(); updateColossi(1 / 30); updateAliens(1 / 30); } for (const a of G.aliens) if (a.esc === F && a.hp > 0) drop++;
      o.drop = drop >= 3 && G.aliens.every(a => a.colo || a.d.mach);
      G.aliens.length = 0; G.colossi.length = 0; updateColossi(0.016);
      return o;
    });
    check(r.early && r.match && r.kinds === 'foundry,worm', 'colossi wait only on the boss worlds, one per faction, far from the landing zone (' + r.kinds + ')');
    check(r.off && r.forced && r.order, 'window.__colossus forces or blocks it; a Major Order counts giant kills');
    check(r.parts && r.cap && r.asleep, 'a worm is 12 parts in the alien grid that do not count against the bug cap');
    check(r.underSafe && r.armour, 'it cannot be hurt underground; small arms barely scratch it, heavy rounds bite and wake it');
    check(r.surfaced && r.bad === 0 && r.engaged, 'the worm hunts and surfaces with finite positions, and the boss bar picks it up (' + r.bad + ')');
    check(r.down, 'killing it counts a kill and the Major Order, spills 4 samples and clears every part');
    check(r.hull, 'a piloted walker cannot walk through the factory');
    check(r.turret && !r.stab, 'turrets fire at an awake giant however far you stand from it, and it cannot be backstabbed');
    check(r.front && r.core && r.gun, 'the walking factory: front plate bounces light rounds, the rear core takes crits, the chin gun can be shot off');
    check(r.drop, 'the walking factory drops a squad from its belly and does not tread on it');
  }
  console.log('Planet terrain, round-6 hazards and boosters');
  {
    const r = await page.evaluate(() => {
      const chain = Array.from({ length: 6 }, (_, i) => ({ x: i * 34, y: (i % 2) * 12, r: 30 })), same = [{ x: 0, y: 0, r: 30 }, { x: 0, y: 0, r: 30 }, { x: 5, y: 0, r: 10 }];
      const inside = chain.some(q => COMBAT.openArcs(chain, q).some(([a, b]) => { for (let k = 1; k < 20; k++) { const t = a + (b - a) * k / 20, x = q.x + Math.cos(t) * q.r, y = q.y + Math.sin(t) * q.r; if (chain.some(o => o !== q && Math.hypot(o.x - x, o.y - y) < o.r - 0.2)) return true; } return false; }));
      return { inside, drawn: chain.every(q => COMBAT.openArcs(chain, q).length > 0), same: same.map(q => COMBAT.openArcs(same, q).length).join(), lone: COMBAT.openArcs([chain[0]], chain[0]).join() === '0,' + TAU };
    });
    check(!r.inside && r.drawn && r.same === '1,0,0' && r.lone, 'overlapping fire patches are outlined as one zone, not as a chain of rings (' + JSON.stringify(r) + ')');
  }
  {
    const r = await page.evaluate(() => {
      const o = {}, keep = JSON.stringify(SAVE);
      // hazard pick by biome
      const sn = hazardKeys('snow'), sp = hazardKeys('spores'), as = hazardKeys('ash');
      o.pick = !sn.includes('heat') && !sn.includes('firewhirl') && !sn.includes('acidrain') && sn.filter(k => k === 'cryo').length === 2 &&
        sp.includes('acidrain') && sp.includes('firewhirl') && !sp.includes('cryo') && as.filter(k => k === 'firewhirl').length === 2 && !as.includes('acidrain') && !as.includes('cryo');
      // terrain patches: deterministic, own RNG, clear of the start and extraction, only home kinds
      const bad = [];
      for (let L = 1; L <= 30; L++) {
        const a = genWorld(L), b = genWorld(L), kinds = TERR_BY_BIOME[a.pal.weather];
        if (JSON.stringify(a.terr) !== JSON.stringify(b.terr) || JSON.stringify(a.vents) !== JSON.stringify(b.vents)) bad.push(L + ' not deterministic');
        if (!a.terr.length) bad.push(L + ' no patches');
        if (a.terr.some(t => Math.hypot(t.x - a.start.x, t.y - a.start.y) < 380 + t.R || Math.hypot(t.x - a.extract.x, t.y - a.extract.y) < 260 + t.R)) bad.push(L + ' patch on start/extract');
        if (a.terr.some(t => !kinds.includes(t.k))) bad.push(L + ' wrong kind');
        if ((a.hazard === 'cryo') !== (a.vents.length > 0)) bad.push(L + ' vents');
      }
      o.gen = bad;
      // a patch slows the soldier (not with Sure Footing) and small bugs
      replaceSave({ tutDone: true }); startMission(3); G.state = 'play'; G.tut = null; G.aliens.length = 0;
      const p = G.player, t = G.world.terr[0]; p.dropT = 0; p.inv = 0; p.x = t.x; p.y = t.y; p.vx = p.vy = 0;
      updateTerrain(0.016); o.here = TERR.here === t && terrSpeed(p) < 0.8 && terrSpeed(p) === TERR_KIND[t.k].slow;
      const bug = spawnAlien('skitter', t.x, t.y, false); o.bug = terrBugMul(bug) < 1;
      SAVE.booster = 'surefoot'; o.lockedBoost = !hasBooster('surefoot');
      SAVE.unlocked.push('surefoot', 'lastwind', 'pilot', 'rush', 'muffle', 'sense'); o.sure = hasBooster('surefoot') && terrSpeed(p) === 1;
      // Last Wind: sprinting on empty costs health, never below 25
      SAVE.booster = 'lastwind'; p.hp = 100; o.wind = lastWind(p, 1) && p.hp === 93; p.hp = 25; o.windStop = !lastWind(p, 1);
      // Adrenal Dose and Express Pickup
      SAVE.booster = 'rush'; p.hp = 60; p.stims = 2; p.stam = 0; useStim(); o.rush = p.rushT === 6 && p.stam === 1;
      SAVE.booster = 'pilot'; EX.id = 'heron'; startExtraction(); o.pilot = G.extractT === 45 && G.extractMax === 45; G.extractT = -1; G.aliens.length = 0;
      SAVE.booster = 'vitals';
      // fire whirl: touching it sets you alight and leaves fire; water puts it out
      p.hp = 100; p.x = t.x + 700; p.y = t.y; TERR.here = null;
      G.hz = { k: 'firewhirl', t: 0, on: 0, quake: 0 }; TERR.whirls.length = 0;
      TERR.whirls.push({ x: p.x, y: p.y, vx: 0, vy: 0, tx: p.x + 500, ty: p.y, rt: 10, ft: 0, ph: 0, r: WHIRL_R });
      const f0 = G.fires.length; updateHazard(0.05); o.whirl = p.burnT > 0 && p.hp < 100 && G.fires.length > f0;
      TERR.whirls.length = 0; const wt = G.world.terr.find(q => q.k === 'water' || q.k === 'snow');
      if (wt) { p.x = wt.x; p.y = wt.y; updateTerrain(0.016); o.douse = p.burnT === 0; } else o.douse = true;
      p.burnT = 0;
      // acid rain: a warning first, then it hurts in the open but not under a shield dome
      G.hz = { k: 'acidrain', t: 7, on: 0, quake: 0, warned: false }; updateHazard(0.1); o.warn = G.hz.warned && G.hz.on === 0;
      G.hz.t = 0.01; updateHazard(0.05); o.rainOn = G.hz.on > 0;
      TERR.rainK = 1; p.x = t.x + 900; p.y = t.y + 50; p.hp = 100; updateHazard(1); o.exposed = TERR.exposed && p.hp < 100;
      G.shields.push({ x: p.x, y: p.y, r: 115, life: 10, max: 10 }); const h1 = p.hp; updateHazard(1); o.shelter = !TERR.exposed && p.hp === h1; G.shields.length = 0;
      // cryo geyser burst chills
      G.hz = { k: 'cryo', t: 0, on: 0, quake: 0 }; TERR.gey = [{ x: p.x, y: p.y, st: 2, t: 1, hitP: false }]; updateHazard(0.05); o.cryo = p.chillT > 0 && terrSpeed(p) < 0.6;
      G.hz = null; TERR.gey = [];
      // briefing: the new boosters are listed and locked ones show as locked
      replaceSave(JSON.parse(keep)); SAVE.unlocked = null; G.state = 'menu'; showStart(); setBriefTab('loadout');
      const seg = document.querySelector('#tBody'); // the booster family closes the SQUAD LOADOUT matrix (10e-loadout.js)
      o.picker = seg.querySelectorAll('.slo-bcard[data-boost]').length === Object.keys(BOOSTERS).length && !!seg.querySelector('.slo-bcard[data-boost="surefoot"].locked') && !seg.querySelector('.slo-bcard[data-boost="vitals"].locked');
      replaceSave(JSON.parse(keep)); startMission(1); G.state = 'menu';
      return o;
    });
    check(r.pick, 'hazards follow the biome: cryo only on frost, acid rain only on hive, fire whirls twice as likely on ash, no heat on frost');
    check(r.gen.length === 0, 'terrain patches are deterministic, home kinds only, clear of start and extraction; vents only with cryo' + (r.gen.length ? ' ' + JSON.stringify(r.gen.slice(0, 5)) : ''));
    check(r.here && r.bug && r.sure && r.lockedBoost, 'a patch slows the soldier and small bugs; Sure Footing ignores it; a locked booster does nothing');
    check(r.wind && r.windStop && r.rush && r.pilot, 'Last Wind burns health down to 25, Adrenal Dose refills stamina, Express Pickup makes extraction 45 s');
    check(r.whirl && r.douse, 'a fire whirl burns and sets you alight and leaves fire; water or snow puts you out');
    check(r.warn && r.rainOn && r.exposed && r.shelter, 'acid rain warns first, hurts in the open and not under a shield dome');
    check(r.cryo, 'a cryo geyser burst freezes and slows the soldier');
    check(r.picker, 'the booster picker lists every booster and locks the new ones');
  }
  // ===== Operations, Blitz and Eradication (06e-ops.js) =====
  console.log('Operations, Blitz and Eradication');
  {
    const r = await page.evaluate(() => {
      const o = {}, keep = JSON.stringify(SAVE), daily = G.daily; G.daily = false; OPS_ON = true; // operations are off in the campaign; the machinery is still tested
      // quick missions join the rotation from mission 3, never twice in a row
      const ms = []; for (let L = 1; L <= 60; L++) ms.push(mainFor(L));
      o.rotQuick = ms.includes('blitz') && ms.includes('erad') && ms.slice(0, 2).every(m => !QUICK.includes(m)) && ms.every((m, i) => !i || m !== ms[i - 1] || m === 'boss');
      // an operation picks the main objective of its planet (never on a Daily Op)
      const fake = steps => ({ lvl: 7, name: 'Test', steps, mods: ['thin'], i: 0, res: [], di: 1 });
      const facs = {};
      for (const f of ['bugs', MACH_ID, 'coda']) {
        window.__faction = f; SAVE.op = fake(['blitz', 'erad']);
        const w = genWorld(7), base = (SAVE.op = null, genWorld(7));
        const minD = Math.min(...w.nests.flatMap((a, i) => w.nests.slice(i + 1).map(b => Math.hypot(a.x - b.x, a.y - b.y))));
        facs[f] = w.main === 'blitz' && w.limit === BLITZ_LIMIT && w.nests.length >= 6 && base.nests.length <= QM_BLITZ_NESTS && minD >= 429 && !w.terminals.length &&
          w.nests.every(n => (f === MACH_ID ? n.fab : f === 'coda' ? n.spire : !n.fab && !n.spire) && Math.hypot(n.x - w.extract.x, n.y - w.extract.y) > 740);
        SAVE.op = fake(['erad', 'blitz']); const we = genWorld(7); facs[f + 'E'] = we.main === 'erad' && !!we.camp && we.nestFree && we.limit === ERAD_LIMIT && freeSpot(we.camp.x, we.camp.y, 30);
      }
      o.facs = facs;
      SAVE.op = fake(['blitz', 'erad']); G.daily = true; o.dailyNo = opMainFor(7) === null; G.daily = false;
      // Blitz: the short clock, and extraction opens once every nest is gone
      window.__faction = 'bugs'; SAVE.tutDone = true;
      startMission(7); G.state = 'play'; G.result = null;
      o.blitzClock = missionLimit() === BLITZ_LIMIT && G.mods.includes('thin') && G.diff.lives === Math.max(1, DIFFS[G.diffIdx].lives - 2) && mainDone();
      G.world.nests.slice(1).forEach(n => { n.dead = true; }); checkObjectives(); const half = G.phase === 'obj' && doneCount() < 3;
      G.world.nests[0].dead = true; checkObjectives(); o.blitzDone = half && G.phase === 'exfil';
      // Eradication: step in, kill the target number near the camp, the nests are optional
      for (const f of ['bugs', MACH_ID, 'coda']) {
        window.__faction = f; SAVE.op = fake(['erad', 'blitz']);
        startMission(7); G.state = 'play'; G.result = null; G.intro = 0;
        const C = G.world.camp, p = G.player;
        const walls = EMP.list.filter(e => e.camp && e.k === 'barrier').length, gun = EMP.list.some(e => e.camp && e.k === 'hmgnest');
        p.x = C.x; p.y = C.y; p.dropT = 0; updateQuick(0.016, true);
        const on = C.st === 'on' && C.kills === 0 && C.need === eradNeed(G.diffIdx, 7);
        C.waveT = 0; const n0 = G.aliens.length; updateQuick(0.016, true); const waves = G.aliens.length > n0;
        const a = spawnAlien('skitter', C.x + 300, C.y, true); damageAlien(a, 1e6, 1, 0, true);
        const counted = C.kills === 1;
        const far = spawnAlien('skitter', C.x + 1500, C.y, true); damageAlien(far, 1e6, 1, 0, true);
        C.kills = C.need - 1; const b = spawnAlien('skitter', C.x + 200, C.y, true); damageAlien(b, 1e6, 1, 0, true);
        o['erad' + f] = walls === 3 && gun && on && waves && counted && C.kills === C.need && C.done && G.phase === 'exfil' && nestsLeft() > 0 && doneCount() === 3;
      }
      window.__faction = 'bugs';
      startMission(7); G.state = 'play'; G.result = null; { const C = G.world.camp, p = G.player; p.x = C.x; p.y = C.y; p.dropT = 0; updateQuick(0.016, true); C.t = 0.01; updateQuick(0.05, true); o.eradFail = G.result === 'lose' && C.st === 'failed'; }
      startMission(7); { const C = G.world.camp, p = G.player; p.nades = 0; p.x = C.crate.x; p.y = C.crate.y; o.crate = qmInteract(p) && p.nades === maxNades() && C.crateT > 0; }
      // operation offers, pay and save repair
      const f1 = opOffer(12, 3), f2 = opOffer(12, 3);
      o.offer = JSON.stringify(f1) === JSON.stringify(f2) && f1.steps.length >= 2 && f1.steps.length <= 3 && new Set(f1.steps).size === f1.steps.length && f1.steps.some(s => QUICK.includes(s)) &&
        f1.mods.length >= 1 && f1.mods.length <= 2 && f1.mods.every(id => OP_MODS.includes(id) && modById(id));
      let all = true; for (let L = 3; L < 40; L++) for (let s = 0; s < 4; s++) { const f = opOffer(L, s); if (!f.steps.every(m => opPool(L).includes(m))) all = false; } o.pool = all;
      o.modsHidden = !dailyMods('2026-12-10').some(id => modById(id).op) && MODIFIERS.filter(m => m.op).length === 2;
      const pay = res => opPay(Object.assign(fake(['blitz', 'erad', 'uplink']), { res }), 1);
      const p3 = pay([1, 1, 1]), p2 = pay([1, 0, 1]), p0 = pay([0, 0, 0]);
      o.pay = p3.c > p2.c && p2.c > 0 && p0.c === 0 && p0.xp === 0 && p0.lib === 0 && p3.r === 2 && p3.grade === 'Flawless' && p0.grade === 'Failed' && p3.lib > p2.lib;
      o.save = sanitizeSave({ level: 3 }).op === null && sanitizeSave({ op: { steps: 'x' } }).op === null && sanitizeSave({ op: { lvl: 5, name: 'A', steps: ['blitz', 'cells'], mods: ['thin', 9], i: 1, res: [0] } }).op.res.join() === '0' &&
        JSON.stringify(sanitizeSave(JSON.parse(JSON.stringify(sanitizeSave({ op: fake(['erad', 'uplink', 'blitz']) })))).op.steps) === '["erad","uplink","blitz"]';
      // a whole operation through endMission: a loss moves it on, the end pays out
      replaceSave({ level: 1, best: 1, sector: 1, wins: 3, tutDone: true, difficulty: 1, samples: { c: 0, r: 0 }, loadout: DEFAULT_LOADOUT.slice() });
      const L = warPlanets(1)[0].level;
      o.canOffer = opCanOffer(L);
      G.state = 'menu'; showStart(); setBriefTab('mission'); o.offerCard = !!document.getElementById('opStart') && /OPERATION/.test(document.querySelector('.op-card').textContent);
      o.begin = opBegin(L) && !!SAVE.op && !opBegin(L);
      const op = SAVE.op, n = op.steps.length;
      startMission(L); o.firstMain = G.world.main === op.steps[0] && op.mods.every(id => G.mods.includes(id));
      G.state = 'play';
      G.result = 'win'; endMission(); o.after1 = SAVE.op && SAVE.op.i === 1 && SAVE.level === L && G.opRes && !G.opRes.done && /Operation mission 2 of/.test(document.getElementById('againBtn').textContent);
      startMission(L); o.secondMain = G.world.main === op.steps[1];
      G.result = 'lose'; endMission(); o.lossGoesOn = n === 2 ? !SAVE.op : SAVE.op.i === 2 && SAVE.op.res.join() === '1,0';
      if (n === 3) { startMission(L); G.result = 'win'; endMission(); }
      const pr = G.opRes;
      o.end = !SAVE.op && pr && pr.done && pr.pay.wins === n - 1 && pr.pay.grade === opGrade(n - 1, n) && SAVE.samples.c >= pr.pay.c && /op-res end/.test(document.body.innerHTML);
      replaceSave(JSON.parse(keep)); G.daily = daily; window.__faction = undefined; OPS_ON = false; startMission(SAVE.level); G.state = 'menu';
      return o;
    });
    check(r.rotQuick, 'Blitz and Eradication join the mission rotation from mission 3, never twice in a row');
    check(['bugs', 'tithe', 'coda'].every(f => r.facs[f] !== false) && Object.values(r.facs).every(Boolean), 'a Blitz map has more nests close together for every faction; an Eradication map has a camp ' + JSON.stringify(r.facs));
    check(r.dailyNo, 'a Daily Op ignores the running operation');
    check(r.blitzClock && r.blitzDone, 'Blitz runs a 12-minute clock with the op modifiers, and extraction opens when every nest is gone');
    check(r.eradbugs && r['erad' + 'tithe'] !== false && r.eradcoda && Object.keys(r).filter(k => k.startsWith('erad') && k !== 'eradFail').every(k => r[k]), 'Eradication: walls, gun, waves, kills near the camp count, the target opens extraction with nests alive (all factions) ' + JSON.stringify(Object.keys(r).filter(k => k.startsWith('erad')).map(k => k + ':' + r[k])));
    check(r.eradFail && r.crate, 'the camp timer running out fails the mission; the camp crate refills grenades and restocks');
    check(r.offer && r.pool && r.modsHidden, 'operation offers are seeded, 2-3 different missions with a quick one and 1-2 operation-only modifiers');
    check(r.pay && r.save, 'the operation bonus grows with wins (nothing for none); the op save is repaired and old saves have none');
    check(r.canOffer && r.offerCard && r.begin && r.firstMain, 'the briefing offers an operation; starting it sets the first mission and its modifiers');
    check(r.after1 && r.secondMain && r.lossGoesOn && r.end, 'each mission moves the operation on, a loss lowers the grade, the last one pays the bonus');
  }
  // ===== Stratagem Loadout terminal (10e-loadout.js) =====
  console.log('Stratagem Loadout terminal (10e-loadout)');
  {
    const r = await page.evaluate(() => {
      const o = {}, keep = JSON.stringify(SAVE);
      // the matrix: every pickable stratagem once, grouped by family; bonus and extraction calls never show
      const pick = CALLINS.filter(loPickable), secs = loSections(), seen = secs.flatMap(s => s.list.map(c => c.id));
      o.pickable = pick.length > 20 && pick.every(c => !c.bonus && c.kind !== 'extract') && CALLINS.filter(c => c.bonus || c.kind === 'extract').every(c => !loPickable(c));
      o.cover = seen.length === pick.length && new Set(seen).size === seen.length && pick.every(c => seen.includes(c.id)) && !CALLINS.some(c => !loPickable(c) && seen.includes(c.id));
      o.round6 = ['kestrel', 'stormrod', 'lance', 'creep', 'veil', 'pavise', 'hmgnest', 'atnest', 'barrier', 'walker', 'rover'].every(id => seen.includes(id) && secs.filter(s => s.list.some(c => c.id === id)).length === 1);
      o.families = loSection(CALLIN_BY_ID.strafe).k === 'falcon' && loSection(CALLIN_BY_ID.precision).k === 'orbital' && loSection(CALLIN_BY_ID.walker).k === 'vehicle' && loSection(CALLIN_BY_ID.rover).k === 'vehicle' &&
        loSection(CALLIN_BY_ID.mg).k === 'weapon' && loSection(CALLIN_BY_ID.kestrel).k === 'weapon' && loSection(CALLIN_BY_ID.hmgnest).k === 'defense' && loSection(CALLIN_BY_ID.pavise).k === 'pack' && secs.every(s => s.list.length && s.name);
      // titles, stats and traits
      o.data = pick.every(c => {
        const st = loStats(c), t = loTraits(c), ti = loTitle(c);
        return isFinite(st.callin) && st.callin > 0 && isFinite(st.cd) && st.cd >= 0 && typeof st.usesTxt === 'string' && st.usesTxt &&
          t.length >= 2 && t.length <= 5 && new Set(t).size === t.length && t.every(x => typeof x === 'string' && x && x === x.toUpperCase()) && typeof ti === 'string' && ti.length > 2 && ti === ti.toUpperCase();
      });
      o.pods = pick.filter(c => c.kind === 'pod').every(c => loTraits(c).includes('HELLPOD')) && loTraits(CALLIN_BY_ID.rocket).includes('ANTI-TANK') && loTraits(CALLIN_BY_ID.flame).includes('IGNORES ARMOUR') && loTitle(CALLIN_BY_ID.mg) === WEAPONS[CALLIN_BY_ID.mg.pod].name.toUpperCase();
      o.uses = loStats(CALLIN_BY_ID.walker).usesTxt === '2 PER MISSION' && /CHARGES/.test(loStats(CALLIN_BY_ID.strafe).usesTxt) && loStats(CALLIN_BY_ID.strafe).rearm && loStats(CALLIN_BY_ID.mg).usesTxt === 'UNLIMITED';
      // one pick: fill and move on, replace, remove from the active slot, swap, unequip from another slot while the active one is empty
      const a = loAssign(['strafe', null, null, null, null], 1, 'mg');
      o.add = a.slots.join() === 'strafe,mg,,,' && a.active === 2 && a.op === 'add';
      const b = loAssign(['strafe', 'mg', 'sentry', 'gas', 'resupply'], 2, 'rail');
      o.replace = b.slots.join() === 'strafe,mg,rail,gas,resupply' && b.active === 2 && b.op === 'replace';
      const c = loAssign(['strafe', 'mg', null, null, null], 1, 'mg');
      o.remove = c.slots.join() === 'strafe,,,,' && c.op === 'remove' && c.active === 1;
      const d = loAssign(['strafe', 'mg', 'sentry', null, null], 0, 'sentry');
      o.swap = d.slots.join() === 'sentry,mg,strafe,,' && d.active === 0 && d.op === 'swap';
      const e = loAssign(['strafe', 'mg', null, null, null], 3, 'strafe');
      o.unequip = e.slots.join() === ',mg,,,' && e.active === 3 && e.op === 'remove';
      const src = ['strafe', null, null, null, null]; loAssign(src, 1, 'mg'); o.pure = src.join() === 'strafe,,,,';
      // seeded fuzz: 600 picks never put a stratagem in two slots or more than MAX_LOADOUT in the loadout
      let s = loPadSlots([]), act = 0, bad = 0;
      const ids = pick.map(x => x.id), rnd = mulberry32(5);
      for (let i = 0; i < 600; i++) {
        if (rnd() < 0.2) act = (rnd() * MAX_LOADOUT) | 0;
        const step = loAssign(s, act, ids[(rnd() * ids.length) | 0]); s = step.slots; act = step.active;
        const f = s.filter(Boolean);
        if (new Set(f).size !== f.length || s.length !== MAX_LOADOUT || f.length > MAX_LOADOUT || act < 0 || act >= MAX_LOADOUT || !f.every(id => ids.includes(id))) bad++;
      }
      o.fuzz = bad === 0;
      // the screen, rendered through the ship terminal: SAVE.loadout stays compact and saved; locked stratagems are bought, not equipped
      replaceSave({ level: 3, best: 3, wins: 2, tutDone: true, samples: { c: UNLOCK_COST.napalm.c + 1, r: 0 }, loadout: ['strafe', 'precision', 'sentry', 'mg', 'resupply'] });
      LO.slots = null; G.state = 'menu'; showStart(); setBriefTab('loadout');
      const q = sel => document.querySelector('#shipTerm ' + sel), stored = () => JSON.parse(localStorage.getItem('hive_drop_v1'));
      o.term = TERM.id === 'loadout' && TERM.tabId === 'squad' && !!q('#loScreen');
      o.render = document.querySelectorAll('#shipTerm .slo-slots .slo-slot[data-slot]').length === MAX_LOADOUT && document.querySelectorAll('#shipTerm .slo-card[data-id]').length === pick.length && // booster cards carry data-boost
        pick.every(c => document.querySelectorAll('#shipTerm .slo-card[data-id="' + c.id + '"]').length === 1) && !!q('#loPrev') && !!q('#playBtn:not([disabled])') && document.querySelectorAll('#playBtn').length === 1;
      loClear(1); // clear slot 2
      o.cleared = SAVE.loadout.join() === 'strafe,sentry,mg,resupply' && LO.slots[1] === null && LO.active === 1 && stored().loadout.join() === 'strafe,sentry,mg,resupply' &&
        q('.slo-slot[data-slot="1"]').classList.contains('empty') && !q('.slo-card[data-id="precision"]').classList.contains('eq');
      const c0 = SAVE.samples.c;
      q('.slo-card[data-id="napalm"]').click();
      o.lockedNot = !isUnlocked('napalm') && !SAVE.loadout.includes('napalm') && !LO.slots.includes('napalm') && !!q('#loBuy') && SAVE.samples.c === c0;
      q('#loBuy').click();
      o.bought = SAVE.unlocked.includes('napalm') && SAVE.samples.c === c0 - UNLOCK_COST.napalm.c && SAVE.samples.r === 0 && LO.slots[1] === 'napalm' && SAVE.loadout[1] === 'napalm' &&
        stored().loadout.includes('napalm') && stored().unlocked.includes('napalm');
      const c1 = SAVE.samples.c;
      q('.slo-card[data-id="laser"]').click(); q('#loBuy').click();
      o.poor = !isUnlocked('laser') && SAVE.samples.c === c1 && !SAVE.loadout.includes('laser') && q('.slo-card[data-id="laser"]').classList.contains('locked');
      o.badge = q('.slo-card[data-id="napalm"] .slo-badge')?.textContent === '2' && q('.slo-card[data-id="napalm"]').classList.contains('eq') && q('.slo-card[data-id="strafe"] .slo-badge')?.textContent === '1' && !q('.slo-card[data-id="laser"] .slo-badge');
      replaceSave(JSON.parse(keep)); LO.slots = null; setBriefTab('mission'); startMission(SAVE.level); G.state = 'menu';
      return o;
    });
    check(r.pickable && r.cover && r.round6 && r.families, 'the loadout matrix lists every pickable stratagem in exactly one family (round 6 included), without bonus or extraction calls');
    check(r.data && r.pods && r.uses, 'every stratagem has an upper-case title, a finite call-in time and cooldown, uses and 2-5 traits; pods are Hellpods and weapon armour matches the weapon stats');
    check(r.add && r.replace && r.remove && r.swap && r.unequip && r.pure, 'a pick fills the active slot and moves on, replaces, removes, swaps or unequips without changing its input');
    check(r.fuzz, '600 seeded picks never put a stratagem in two slots or more than MAX_LOADOUT in the loadout');
    check(r.term && r.render, 'the terminal shows the slots, one card per pickable stratagem, the preview and an enabled CONFIRM LOADOUT');
    check(r.cleared, 'clearing slot 2 saves a compact loadout to SAVE and localStorage and leaves the slot empty');
    check(r.lockedNot && r.bought && r.poor && r.badge, 'a locked stratagem is not equipped; buying it costs its exact price and fills the empty slot; one you cannot afford stays locked; badges show the slot number');
  }
  { // HUD panels (10a-panels): stratagem row states, what stays while typing, every weapon and seat fills the weapon panel
    const r = await page.evaluate(() => {
      const o = {}, S = (id, q) => stratState(CALLIN_BY_ID[id], { ready: false, cd: 0, jam: false, bonus: 1, left: 1, ...q });
      o.states = S('strafe', { ready: true }) === 'ready' && S('strafe', { cd: 9 }) === 'cool' && S('strafe', { cd: 9, jam: true }) === 'jam' && S('walker', { left: 0, jam: true }) === 'out' &&
        S('nuke', { bonus: 0, ready: true }) === 'out' && S('extract', { jam: true }) === 'away' && S('extract', { ready: true, jam: true }) === 'ready';
      const a = CALLIN_BY_ID.strafe, b = CALLIN_BY_ID.nuke;
      o.shown = stratShown(a, '', null) && stratShown(a, a.code.slice(0, 2), null) && !stratShown(a, 'LL', null) && stratShown(a, 'LL', a) && !stratShown(b, '', a);
      startMission(5); G.state = 'play'; const p = G.player; p.dropT = 0; G.intro = null;
      const bad = [], look = n => { updateHUD(0.2); const t = $('roundTxt').textContent + $('magPips').textContent + $('nadeTxt').textContent + $('stimTxt').textContent + $('wPack').textContent; if (!$('roundTxt').textContent || !$('hpNum').textContent || /undefined|NaN|null|[A-Za-z]/.test(t)) bad.push(n + ':' + t); }; // numbers only, never a word
      for (const id in WEAPONS) { p.weapons[1] = makeWeapon(id); p.cur = 1; look(id); const w = p.weapons[1]; w.ammo = 0; look(id + ' empty'); w.mags = 0; look(id + ' dry'); w.mags = 2; startReload(); look(id + ' reload'); p.reloadT = 0; }
      p.cur = 0; for (const id in PACKS) { p.pack = makePack(id); look(id); }
      p.pack = null; p.nades = p.stims = 0; look('kit'); o.none = ['nadeTxt', 'stimTxt'].every(id => $(id).textContent === '0' && $(id).classList.contains('none'));
      const n = G.active.length; grantBonus('napalm2', 2); updateHUD(0.2);
      const row = document.querySelector('#callins .ci.bonus'); o.bonus = !!row && row.querySelector('.badge').textContent === '2' && G.active.length === n + 1;
      o.bad = bad; startMission(SAVE.level); G.state = 'menu'; return o;
    });
    check(r.states && r.shown, 'stratagem rows: used up beats jammed beats cooling, extraction only waits for the pad, and typing keeps the codes that fit');
    check(!r.bad.length && r.none, 'every weapon (full, empty, dry, reloading) and backpack fills the weapon panel with numbers and no words; no grenades or stims shows a red 0 ' + r.bad.slice(0, 4).join(' | '));
    check(r.bonus, 'a mission reward gets its own marked row with its uses');
  }
  // ===== Alerts (10h-alerts.js) =====
  console.log('Alerts');
  {
    const r = await page.evaluate(() => {
      const o = {}, slot = () => { updateHUD(0.2); return $('msg').textContent; }, rows = () => { updateHUD(0.2); return [...document.querySelectorAll('#objectives .oc')].map(e => e.textContent); };
      const words = L => L.every(c => c.text === c.text.toUpperCase() && c.text.split(' ').length <= 4);
      startMission(1); G.state = 'play'; G.intro = null; const p = G.player, w = G.world; p.dropT = 0; G.msgs.length = 0;
      o.quiet = slot() === '' && $('msg').offsetHeight === 0;
      msg('One', '', 'info'); msg('Two', '', 'info'); o.one = G.msgs.length === 1 && slot() === 'Two';
      msg('Jammed', '', 'warn'); msg('Small', '', 'info'); o.rank = slot() === 'Jammed'; msg('Story', '', 'story'); o.rank = o.rank && slot() === 'Jammed';
      expireMessages(1.3); msg('Later', '', 'info'); o.rank = o.rank && slot() === 'Later'; expireMessages(9); o.gone = slot() === '';
      msg('Jammed', '', 'warn'); G.oob = true; G.oobT = 7; o.strip = slot() === 'Turn back7'; G.oob = false; o.strip = o.strip && slot() === 'Jammed'; expireMessages(9);
      const L = missionLimit(); G.clock = L - 299; o.clock = /^Destroyer leaves4:59/.test(slot()); G.clock = L - 200; o.clock = o.clock && slot() === ''; G.clock = L - 40; o.clock = o.clock && /0:40$/.test(slot()); G.clock = 0;
      // the row: one order that follows the uplink from the walk there to the defence
      const t = w.terminals[0], at = () => rows().join('|'); o.row = at() === 'GO TO AN UPLINK0/3';
      t.inside = true; o.row = o.row && at() === 'OPEN THE UPLINK'; t.unlocked = true; t.progress = 0.4; o.row = o.row && at() === 'HOLD THE UPLINK40%'; const el = $('objectives').firstChild; t.progress = 0.5; o.keep = at() === 'HOLD THE UPLINK50%' && $('objectives').firstChild === el;
      t.inside = false; o.row = o.row && at() === 'RETURN TO THE UPLINK50%'; for (const q of w.terminals) q.done = true; o.nests = /^DESTROY NESTS0\//.test(at());
      const n = w.nests[0]; p.x = n.x + 200; p.y = n.y; o.nests = o.nests && at() === 'GRENADE THE HOLES' + n.holes.length; o.marked = AL.cards.filter(c => / now\b/.test(c.cls)).length === 1;
      p.x = w.start.x; p.y = w.start.y; __g.win(); o.ex = at() === 'GO TO EXTRACTION'; p.x = w.extract.x; p.y = w.extract.y; startExtraction(); G.msgs.length = 0; o.ex = o.ex && /^HOLD THE PAD$/.test(at()) && /^\d:\d\d$/.test(slot()); msg('Wave', '', 'warn'); o.ex = o.ex && /^Wave\d:\d\d$/.test(slot());
      // every mission opens with exactly one short order, and no card is a sentence
      o.bad = []; for (let l = 1; l <= 12; l++) { startMission(l); G.state = 'play'; G.intro = null; G.player.dropT = 0; updateHUD(0.2); const d = document.querySelectorAll('#objectives .oc'); if (d.length !== 1 || !AL.task || !words([AL.task])) o.bad.push(l + ' ' + (AL.task && AL.task.text)); for (const c of AL.cards) if (!words([c])) o.bad.push(l + ' ' + c.text); }
      startMission(SAVE.level); G.state = 'menu'; return o;
    });
    check(r.quiet && r.one && r.gone, 'the top of the screen is empty until something happens, shows one line, and lets it go');
    check(r.rank && r.strip, 'a more important line keeps its moment, and a running emergency wins over every notice');
    check(r.clock, 'the destroyer clock shows at five minutes and through the last one');
    check(r.row && r.keep && r.nests && r.marked && r.ex, 'the objective row gives one order that follows the mission, and a ticking count does not rebuild it');
    check(!r.bad.length, 'every mission starts with one order of at most four words ' + r.bad.join(' | '));
  }
  { // ===== Results screen (10g-stats, 10g-results): highlights, personal bests, medal gap, tips, retry =====
    console.log('Results screen');
    const r = await page.evaluate(() => {
      const o = {}, keep = JSON.stringify(SAVE), pb = { streak: 5, clutch: 20 };
      const beat = statMerge(pb, { streak: 9, blast: 4, quiet: 0, kills: 10, clutch: 30, quick: 60 }), beat2 = statMerge(pb, { streak: 9, clutch: 12, quick: 80 });
      o.pb = pb.streak === 9 && pb.blast === 4 && !pb.quiet && pb.clutch === 12 && pb.quick === 60 && Object.keys(beat).join() === 'streak' && Object.keys(beat2).join() === 'clutch';
      o.save = sanitizeSave({}).pb.streak === 0 && sanitizeSave({ pb: { streak: 7, clutch: -4, kills: 'x' } }).pb.streak === 7 && sanitizeSave({ pb: { clutch: -4, kills: 'x' } }).pb.clutch === 0 && sanitizeSave({ pb: 3 }).pb.kills === 0;
      const g = resMedalGap('silver', 0, 638, 600, 840), h = resMedalGap('bronze', 3, 850, 600, 840), i = resMedalGap('silver', 1, 500, 600, 840), k = resMedalGap('gold', 0, 500, 600, 840);
      o.gap = g.next === 'gold' && /^39 s too slow for gold$|^38 s/.test(g.text) && h.next === 'silver' && /death too many and 1\d s too slow for silver/.test(h.text) && i.text === 'One death too many for gold' && k.next === null;
      o.tips = /destroyer|clock/i.test(resTip('The destroyer left orbit', 'Charger strike')) && /Charger/.test(resTip('Out of reinforcements', 'Charger strike')) && resTip(null, null).length > 20;
      // a loss: what killed you, a retry that drops on the same planet with nothing lost, and the way back to the ship
      const run = (win, f) => { document.querySelectorAll('dialog').forEach(d => d.close()); startMission(3); G.started = true; G.state = 'play'; G.kills = 12; G.clock = 700; STATS.streak = 9; STATS.quick = 90; if (f) f(); G.result = win ? 'win' : 'lose'; endMission(); showResult.skip(); };
      replaceSave({ level: 3, best: 3, tutDone: true, diffSet: true, xp: 700, samples: { c: 3, r: 0 }, war: { v: 2, s: 1, p: [100, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], n: 1 } });
      const q = s => document.querySelector('#resTerm ' + s), war = JSON.stringify(SAVE.war.p);
      run(false, () => { G.deaths = 4; STATS.killers = { 'Charger strike': 3, 'Spitter acid': 1 }; STATS.hurt = { 'Charger strike': 300 }; });
      o.loss = !!q('#retryBtn') && !!q('#againBtn') && /Charger/.test(q('#medal').textContent) && /Charger/.test(q('.rs-tip').textContent) && !q('#libFill') && !!q('#rr0') && ![...document.querySelectorAll('#resTerm .rs-row')].some(e => /Samples|interest/i.test(e.textContent));
      const xp = SAVE.xp; q('#retryBtn').click(); // the button waits 0.6 s for keys only
      o.retry = G.state === 'play' && G.level === 3 && G.kills === 0 && !document.getElementById('resTerm') && SAVE.xp === xp && JSON.stringify(SAVE.war.p) === war && STATS.streak === 0;
      run(true, () => { G.awards = [{ id: 'a', name: 'Test medal', text: 'x', icon: '<path d="M0 0h9v9z"/>', pay: { c: 1, r: 0 } }]; });
      const nx = resNext();
      o.win = !q('#retryBtn') && q('#againBtn').textContent.includes(nx.info.name) && q('.rs-next').textContent.includes(nx.info.biome) && !!q('#libFill') && !!q('#warFill') && !!q('#medal .medal') && !!q('.rs-moments') && document.querySelectorAll('#resTerm #libFill').length === 1;
      q('#againBtn').click(); o.next = G.level === nx.level && !!document.getElementById('shipTerm');
      replaceSave(JSON.parse(keep)); startMission(SAVE.level); G.state = 'menu';
      return o;
    });
    check(r.pb && r.save, 'personal bests keep the better value (health and time: the lower), flag only beaten records and survive bad saves');
    check(r.gap && r.tips, 'the medal says what missed the next tier, and a loss gives a tip for its cause (' + JSON.stringify(r) + ')');
    check(r.loss && r.retry, 'a loss names the killer, shows only what happened and retries the same planet without touching the war or XP');
    check(r.win && r.next, 'a win names the next planet and its button goes there');
  }
  { // maps (09c-maps): the same target as the markers, everything required on it, a way there that crosses nothing solid
    const r = await page.evaluate(() => {
      const o = {}, bad = [];
      for (const l of [1, 3, 4, 5, 8]) {
        startMission(l); G.state = 'play'; G.intro = null; const p = G.player, w = G.world; p.dropT = 0; MRK.prim = null; for (let i = 0; i < 300 && !MRK.prim; i++) { simulationStep(); navRefresh(performance.now()); } MAPS.a = 1; mapReady(); mapMarks(); mapPlan();
        const T = MRK.prim, L = MAPS.list.slice(0, MAPS.n), path = MAPS.path; if (!T) { bad.push(l + ' no target'); continue; }
        if (L.filter(m => m.req && m.sh === 'diamond' && m.st === 'open').length !== (nestsToGo() ? w.nests.filter(n => !n.dead).length : 0)) bad.push(l + ' nests');
        if (!path || Math.hypot(path[path.length - 1][0] - T.tx, path[path.length - 1][1] - T.ty) > 200) bad.push(l + ' no path'); else for (let i = 1; i < path.length; i++) for (let k = 0; k <= 10; k++) { const x = lerp(path[i - 1][0], path[i][0], k / 10), y = lerp(path[i - 1][1], path[i][1], k / 10); if (w.rocks.some(q => d2(q.x, q.y, x, y) < (q.r * 0.8) ** 2)) { bad.push(l + ' through a rock'); k = 99; } }
        pingAt(w.extract.x, w.extract.y, null); navRefresh(performance.now()); mapPlan(); const e = MAPS.path && MAPS.path[MAPS.path.length - 1]; if (!e || Math.hypot(e[0] - w.extract.x, e[1] - w.extract.y) > 200 || MRK.prim.kind === 'wp') bad.push(l + ' ping'); PING.wp = null;
      }
      G.sampleDrops.push({ x: 900, y: 900, c: 3, r: 1 }); mapMarks(); o.drop = MAPS.list.slice(0, MAPS.n).some(m => m.sh === 'gem' && m.x === 900);
      const q = G.world.pois[0]; q.found = false; mapMarks(); const seen = () => MAPS.list.slice(0, MAPS.n).some(m => m.ref === q); o.hid = !seen(); q.found = true; mapMarks(); o.hid = o.hid && seen();
      MAPS.a = 0; o.bad = bad; startMission(SAVE.level); G.state = 'menu'; return o;
    });
    check(!r.bad.length && r.drop && r.hid, 'the tactical map leads to the target the markers show or to your ping, round rocks; it shows every required nest and your drops, and sites only once found ' + r.bad.join(' | '));
  }
  { // markers (09c): what to go to, where the marker sits, what a label says
    const r = await page.evaluate(() => {
      const o = {}, p = G.player, at = (x, y) => ({ x: p.x + x, y: p.y + y }), a = at(500, 0), b = at(0, 480), near = at(0, 200), cur = { kind: 'uplink', ref: a, tx: a.x, ty: a.y };
      o.pick = navPick({ kind: 'uplink', pts: [a, b] }, null) === b && navPick(null, null) === null;
      o.keep = navPick({ kind: 'uplink', pts: [a, b] }, cur) === a && navPick({ kind: 'uplink', pts: [a, near] }, cur) === near && navPick({ kind: 'nest', pts: [a, b] }, cur) === b;
      const keep = MRK.rects.slice(); MRK.rects.length = 0; MRK.rects.push({ left: VW - 200, right: VW, top: 0, bottom: VH });
      const A = navPlace(VW / 2, VH / 2, VW + 900, VH / 2, 20); o.wall = !A.in && Math.abs(A.x - (VW - 220)) < 1; o.view = navPlace(VW / 2, VH / 2, VW / 2 + 60, VH / 2, 20).in; MRK.rects.length = 0; MRK.rects.push(...keep);
      const q = wlParse('OATHKEEPER [E] BOARD'), z = wlParse('[E] PLANT CHARGE'), c = wlParse('WARDEN RELAY 1/3'); o.parse = q.use && q.pre === 'OATHKEEPER' && q.act === 'BOARD' && z.act === 'PLANT CHARGE' && !c.use && Math.abs(c.f - 1 / 3) < 1e-9 && q.rank < z.rank && z.rank < wlParse('[E] OPEN CACHE').rank;
      return o;
    });
    check(r.pick && r.keep, 'the marked target is the nearest place of the step and does not flip between two at about the same distance');
    check(r.wall && r.view && r.parse !== false, 'edge markers stop at HUD panels; labels and prompts are read into key, action and progress');
  }
  // ===== Menu and HUD size, the war table's animation (10a-scale, 10b-warscene) =====
  {
    const r = await page.evaluate(() => {
      const o = {}, keep = JSON.stringify(SAVE), was = hudSize();
      o.menu = uiFit(1440, 900) === 1 && uiFit(1280, 720) === 1 && uiFit(1920, 1080) > 1.1 && uiFit(2560, 1440) > 1.4 && uiFit(3440, 1440) === uiFit(2560, 1440);
      o.hud = hudFit('auto', 1440, 900) === 1 && hudFit('small', 1440, 900) < 1 && hudFit('large', 1440, 900) === 1.3 && hudFit('large', 2560, 1440) > hudFit('auto', 2560, 1440) && hudFit('auto', 2560, 1440) > 1.4;
      // both left panels fit one above the other, in every window
      o.fit = [[1280, 720], [1366, 768], [1440, 900], [1920, 1080], [2560, 1440], [3840, 2160]].every(([w, h]) => ['small', 'normal', 'large', 'auto'].every(s => hudFit(s, w, h) * 650 <= Math.max(h, 650) + 5));
      hudSet('large'); o.set = localStorage.getItem('liberty.hud') === 'large' && getComputedStyle(document.documentElement).getPropertyValue('--hud-k').trim() === String(hudK()); hudSet('bogus'); o.set = o.set && hudSize() === 'large'; hudSet(was);
      // a win queues the animation; an unfinished one never hides the next, and a freed sector stays up until dismissed
      replaceSave({ level: 1, best: 1, diffSet: true, war: { v: 2, s: 1, p: Array(12).fill(0), n: 0 } });
      warAfterMission(1, true, 1, false); o.win = WARFX.pending && WARFX.pending.i === 0 && WARFX.pending.opened.length === 2 && !WARFX.pending.freed;
      warSceneView(warState(), warPlanets(1)); o.win = o.win && WARFX.run && !WARFX.pending;
      SAVE.war.p = SAVE.war.p.map((v, i) => (i === 11 ? 0 : 100)); warAfterMission(12, true, 1, false);
      const s = warShown(); o.free = SAVE.sector === 2 && s.freed && s.w.s === 1 && s.P[0].level === 1;
      WARFX.pending = WARFX.run = null; o.free = o.free && !warShown().freed && warShown().w.s === 2;
      replaceSave(JSON.parse(keep)); startMission(SAVE.level); G.state = 'menu';
      return o;
    });
    check(r.menu && r.hud && r.fit && r.set, 'menus and HUD follow the window, every HUD size fits and is kept on this device (' + JSON.stringify(r) + ')');
    check(r.win && r.free, 'the war table plays each liberation once and shows a freed sector until you move on');
  }
  { // ===== Mission Prep and Squad Loadout (10h-prep): threats, readiness, suggested kit, NEW marks, card order =====
    console.log('Mission prep and kit readiness');
    const r = await page.evaluate(() => {
      const o = {}, keep = JSON.stringify(SAVE), F0 = G.faction, L0 = G.level, rnd = Math.random;
      // the intel strip lists what the spawner can send, at every level
      o.units = [];
      for (const f of ['bugs', 'tithe']) for (const L of [1, 2, 3, 4, 6, 12]) {
        G.faction = f; G.level = L; const seen = new Set(); for (let i = 0; i < 600; i++) { Math.random = () => (i + 0.5) / 600; seen.add(alienType()); } Math.random = rnd;
        const list = prepUnits(f, L, { titan: false }).map(u => u.id); if ([...seen].sort().join() !== list.sort().join()) o.units.push(f + L + ': ' + [...seen] + ' / ' + list);
      }
      G.faction = F0; G.level = L0;
      o.known = [...prepUnits('bugs', 12), ...prepUnits('tithe', 12)].every(u => PREP_UNIT[u.id] && PREP_ART.includes(u.id));
      const t = prepThreats(genWorld(5), 5, 1), kit = (loadout, nade = 'stunnade') => ({ loadout, primary: 'rifle', sidearm: 'pistol', nade, nades: 4 }), row = (k, id) => prepReady(k, t).find(q => q.k === id);
      const bare = kit([]), good = kit(['barrage', 'rocket', 'sentry', 'gas', 'lance'], 'frag');
      o.gap = row(bare, 'holes').state === 'gap' && /seals/.test(row(bare, 'holes').text) && row(bare, 'armour').state === 'gap' && row(good, 'holes').state === 'ok' && row(good, 'armour').state === 'ok' && !!prepWorst(prepReady(bare, t));
      o.nade = row(kit([], 'frag'), 'holes').state === 'thin' && /Only grenades/.test(row(kit([], 'frag'), 'holes').text);
      o.caps = CALLINS.filter(loPickable).every(c => Object.values(prepCaps(c.id)).every(v => v >= 0 && v <= 9)) && PRIMARIES.every(id => prepCaps(id).pen >= 1);
      const pool = START_UNLOCKED.filter(id => CALLIN_BY_ID[id] && loPickable(CALLIN_BY_ID[id])), k2 = kit(pool.slice(0, 2)), sg = prepSuggest(k2, t, pool, 5);
      o.suggest = sg.slots.length === 5 && new Set(sg.slots.filter(Boolean)).size === sg.slots.filter(Boolean).length && sg.slots.filter(Boolean).every(id => pool.includes(id)) && sg.nade === 'frag' &&
        prepScore({ ...k2, loadout: sg.slots.filter(Boolean), nade: sg.nade }, t) > prepScore(k2, t) && sg.slots.filter(id => id && CALLIN_BY_ID[id].cat === 'weapon').length <= 1;
      o.save = sanitizeSave({}).loSeen === null && sanitizeSave({ loSeen: ['gas', 3] }).loSeen.join() === 'gas' && sanitizeSave({ loSeen: 'x' }).loSeen === null;
      // on the screen: suggest and undo, the NEW mark, a pin with X, locked cards after owned ones
      replaceSave({ level: 5, best: 5, tutDone: true, diffSet: true, samples: { c: 6, r: 0 }, unlocked: START_UNLOCKED.concat('gas'), loSeen: START_UNLOCKED.slice(), loadout: ['resupply'] }); startMission(5); G.state = 'menu';
      document.querySelectorAll('dialog').forEach(d => d.close()); showStart(); setBriefTab('loadout');
      const key = code => dispatchEvent(new KeyboardEvent('keydown', { code, key: code, bubbles: true, cancelable: true })), before = SAVE.loadout.join();
      o.isNew = !!document.querySelector('.slo-card[data-id="gas"] .slo-new') && document.querySelectorAll('.slo-new').length === 1;
      key('KeyR'); const full = SAVE.loadout.length; key('KeyR'); o.undo = full === 5 && SAVE.loadout.join() === before;
      const cards = [...document.querySelectorAll('.slo-sec[data-k] .slo-grid')].map(g => [...g.querySelectorAll('.slo-card')].map(c => +c.classList.contains('locked')).join(''));
      o.order = cards.every(c => !/10/.test(c));
      const lk = document.querySelector('.slo-card.locked[data-id]'); lk.focus(); lk.dispatchEvent(new FocusEvent('focusin', { bubbles: true })); LO.hover = null; LO.focus = lk.dataset.id; loInfo(true); key('KeyX');
      o.pin = SAVE.goal === lk.dataset.id && !!lk.querySelector('.slo-pin') && !!document.querySelector('#loInfo .gl-pin.on') && goalGet().id === lk.dataset.id;
      document.querySelector('#loInfo .gl-pin').click(); o.unpin = !SAVE.goal && !document.querySelector('.slo-pin');
      setBriefTab('mission'); o.prep = !!document.querySelector('#prepMap .pm.lz') && document.querySelectorAll('.pf').length === prepUnits(G.world.faction, 5, { roost: !!G.world.roost }).length && !!document.querySelector('.ps-m .gold') && !!document.querySelector('.ps-q p').textContent && !!document.querySelector('#playBtn');
      o.html = []; for (let L = 1; L <= 12; L++) { startMission(L); const h = prepMissionHtml() + prepStakeHtml() + prepStoryHtml(); if (/undefined|NaN|null/.test(h)) o.html.push(L + ': ' + /.{30}(undefined|NaN|null).{20}/.exec(h)); }
      replaceSave(JSON.parse(keep)); startMission(SAVE.level); G.state = 'menu';
      return o;
    });
    check(!r.units.length && r.known, 'the intel strip lists exactly what a planet sends (' + r.units.join('; ') + ')');
    check(r.gap && r.nade && r.caps, 'readiness names gaps, thin spots and what a full kit covers');
    check(r.suggest && r.undo, 'the suggested kit uses owned items, covers more, and R puts the old one back (' + JSON.stringify(r) + ')');
    check(r.save && r.isNew && r.order, 'NEW marks only fresh unlocks, survives odd saves; locked cards follow owned ones');
    check(r.pin && r.unpin, 'X pins a locked card as the goal and a click lets it go');
    check(r.prep && !r.html.length, 'the briefing draws its map, enemies, stakes and story on every planet (' + r.html.join('; ') + ')');
  }
  console.log('Menu pointers');
  {
    const r = await page.evaluate(() => {
      const o = {}, h = s => sanitizeSave(s).hints, ids = COACH.map(q => q.id);
      o.fresh = JSON.stringify(h({})) === JSON.stringify({ on: true, vet: 0, seen: {} });
      o.old = h({ wins: 5, best: 7, level: 7 }).vet === 7 && h({ wins: 1, best: 2, level: 2 }).vet === 0; // a veteran's save
      const k = h({ wins: 9, best: 9, hints: { on: false, vet: 0, seen: { stim: 1, strat: 0, '<b>': 1 } } }); o.keep = !k.on && k.vet === 0 && Object.keys(k.seen).join() === 'stim';
      o.bad = [null, 7, 'x', [], { seen: 'x', vet: -4, on: 1 }].every(v => { const q = h({ hints: v }); return q.on && q.vet === 0 && !Object.keys(q.seen).length; });
      o.ids = new Set(ids).size === ids.length && ids.every(i => /^[a-z0-9-]{1,24}$/.test(i));
      return o;
    });
    check(r.fresh && r.old && r.keep && r.bad, 'the pointers save: new players start fresh, old saves load, the switch and shown pointers survive (' + JSON.stringify(r) + ')');
    check(r.ids, 'pointer ids are unique and savable');
  }
  await page.evaluate(() => { CODA_ON = false; });
} catch (e) {
  failures.push('crashed: ' + (e && e.message || e));
  console.log('  FAIL crashed: ' + (e && e.stack || e));
}
await browser.close(); server.close();
for (const e of new Set(errors)) { console.log('  FAIL ' + e); failures.push(e); }
console.log(failures.length ? `\n${failures.length} problem(s).` : '\nAll good.');
process.exit(failures.length ? 1 : 0);
