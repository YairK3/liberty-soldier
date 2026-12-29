// Liberty Soldier smoke test: boots the game in headless Chromium and plays through the main flows.
// Fails (exit code 1) on any page error or console error, or when a check below doesn't hold.
//
//   npm i --no-save playwright && npx playwright install chromium   (once)
//   node tests/smoke.mjs
//
// It serves the repository itself on a free port, so run it from anywhere inside the repo.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.json': 'application/json', '.svg': 'image/svg+xml' };

const server = createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  if (p.includes('..')) { res.writeHead(403).end(); return; }
  if (p === '' || p.endsWith('/')) p += 'index.html';
  try { const body = await readFile(join(ROOT, p)); res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }).end(body); }
  catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const VIEW = process.env.VIEW || 'top'; // VIEW=25d plays the same in the tilted view
const URL_GAME = `http://127.0.0.1:${server.address().port}/?view=${VIEW}`;

const failures = [], errors = [];
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) failures.push(what); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await chromium.launch();

async function open(save, viewport = { width: 1280, height: 720 }, firstVisit = false) {
  const page = await browser.newPage({ viewport });
  page.on('pageerror', e => errors.push('page error: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|fonts\.g/.test(m.text())) errors.push('console error: ' + m.text()); });
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + new URL(r.url()).pathname); }); // the game asks for a file that isn't there
  await page.addInitScript(({ save, firstVisit }) => {
    if (!firstVisit) localStorage.setItem('liberty.guide.seen', '1');
    if (save) localStorage.setItem('hive_drop_v1', JSON.stringify(save));
  }, { save, firstVisit });
  await page.goto(URL_GAME);
  await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 });
  return page;
}
const deploy = async page => { await page.evaluate(() => deploy()); await page.waitForFunction(() => G.state === 'play' && G.player.dropT <= 0 && !G.intro, null, { timeout: 90000 }); };

try {
  // Measure native output first, then let the normal controller adapt to the same swarm.
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
    await page.addInitScript(() => {
      localStorage.setItem('liberty.guide.seen', '1');
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = callback => callback.name === 'frame' ? 0 : raf(callback);
    });
    await page.goto(URL_GAME);
    await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 });
    const metrics = await page.evaluate(async () => {
      Math.random = mulberry32(47);
      SAVE.gfx = 'high';
      G.wantTut = false;
      deploy();
      G.intro = null;
      G.player.dropT = 0;
      G.zoom = VIEW_ZOOM;
      SCALE = BASE_SCALE * G.zoom;
      const { x, y } = G.player;
      G.aliens.length = 0;
      for (let i = 0; i < 40; i++) {
        const type = ['skitter', 'skitter', 'hunter', 'spitter', 'brute'][i % 5];
        const a = spawnAlien(type, x + i % 8 * 70 - 240, y + Math.floor(i / 8) * 75 - 150, true, true);
        a.emerge = 0;
      }
      buildAlienGrid();
      const results = { width: cv.width, height: cv.height, bugs: G.aliens.length, painted: !!pimg('sw-skitter-f') };
      for (const mode of ['full', 'repeat', 'adaptive', 'steady']) {
        const adaptive = mode === 'adaptive' || mode === 'steady';
        const frames = adaptive ? 180 : 60;
        const intervals = [], work = [];
        let last;
        for (let i = mode === 'adaptive' ? -96 : -12; i < frames; i++) {
          const now = await new Promise(requestAnimationFrame);
          if (i >= 0) intervals.push(now - last);
          const elapsed = (now - last) / 1000;
          last = now;
          const start = performance.now();
          G.t = 20 + i / 60;
          G.cam.x = x + 95 * Math.sin(i / 32);
          G.cam.y = y + 25 * Math.cos(i / 18);
          for (const a of G.aliens) { a.gait = i / 9 + a.x; a.ang = i * 0.024 + a.y; }
          updateHUD(1 / 60);
          draw(1 / 60);
          const ms = performance.now() - start;
          if (adaptive && elapsed > 0) {
            autoQuality(elapsed, ms);
            syncGlass();
          }
          if (i >= 0) work.push(ms);
        }
        let worst = 0;
        for (let i = 30; i <= frames; i++) {
          worst = Math.max(worst, intervals.slice(i - 30, i).reduce((a, b) => a + b));
        }
        intervals.sort((a, b) => a - b);
        work.sort((a, b) => a - b);
        results[mode] = {
          slowest30: +(30000 / worst).toFixed(1),
          fps: +(frames * 1000 / intervals.reduce((a, b) => a + b)).toFixed(1),
          p95: +intervals[Math.ceil(frames * 0.95) - 1].toFixed(1),
          cpu: +work[frames / 2 - 1].toFixed(1),
          width: cv.width, height: cv.height, lighting: fxOn(), simpleLegs: AQ.simpleLegs
        };
      }
      return results;
    });
    console.log('RENDER_BENCH', JSON.stringify(metrics));
    check(metrics.steady.lighting, 'adaptive mode keeps high graphics lighting enabled');
    const recovered = await page.evaluate(() => {
      aqReset(false);
      for (let i = 0; i < 150; i++) autoQuality(0.08, 60);
      const reduced = fxOn() && AQ.simpleLegs && QUALITY < 1;
      for (let i = 0; i < 5100; i++) autoQuality(1 / 60, 5);
      return reduced && fxOn() && !AQ.simpleLegs && QUALITY === 1 && !AQ.glassOff;
    });
    check(recovered, 'sustained headroom restores all quality levels within the mission');
    await page.close();
  }
  // Keep the real game loop running long enough for patrols, waves and caches
  // to build up. Drive the same route even if collisions or dropped frames vary.
  {
    const page = await open({ level: 5, best: 5, difficulty: 2, tutDone: true });
    await page.evaluate(() => { Math.random = mulberry32(47); });
    await deploy(page);
    const metrics = await page.evaluate(async () => {
      __g.god();
      const frameTime = () => new Promise(requestAnimationFrame);
      const start = await frameTime();
      let last = start, prevX = G.player.x, crossed = false, returned = false;
      const results = {};
      for (const [phase, until] of [['warmup', 78], ['interior', 90], ['approach', 96], ['edge', 108]]) {
        const times = [last], gaps = [];
        let longest = 0, spike;
        while (last - start < until * 1000) {
          const t = (last - start) / 1000;
          // Traverse the interior, head west at 90 s, then weave across x=0.
          const x = t < 90 ? 900 + 160 * Math.abs(t % 12 - 6)
            : t < 96 ? 900 - 160 * (t - 90)
            : -60 + 160 * Math.abs((t - 94) % 4 - 2);
          keys.KeyA = x < prevX;
          keys.KeyD = !keys.KeyA;
          prevX = x;
          __g.tp(x, G.world.H / 2);
          const now = await frameTime();
          if (G.state !== 'play' || G.player.dead) throw new Error('Edge benchmark left gameplay');
          if (G.oob) crossed = true;
          else if (crossed) returned = true;
          if (now - last > longest) {
            longest = now - last;
            spike = { at: +t.toFixed(2), ms: +longest.toFixed(1), tiles: GT.map.size,
              bugs: G.aliens.length, height: cv.height, lighting: fxOn() };
          }
          gaps.push(now - last);
          times.push(now);
          last = now;
        }
        let worst = 0;
        for (let i = 30; i < times.length; i++) worst = Math.max(worst, times[i] - times[i - 30]);
        gaps.sort((a, b) => a - b);
        results[phase] = {
          fps: +(1000 * gaps.length / (last - times[0])).toFixed(1),
          slowest30: worst ? +(30000 / worst).toFixed(1) : null,
          p95: +gaps[Math.ceil(gaps.length * 0.95) - 1].toFixed(1),
          over50ms: gaps.filter(ms => ms > 50).length, spike,
          width: cv.width, height: cv.height, bugs: G.aliens.length, lighting: fxOn()
        };
      }
      return { ...results, crossed, returned, gameSeconds: Math.round(G.time) };
    });
    console.log('EDGE_BENCH', JSON.stringify(metrics));
    check(metrics.crossed && metrics.returned, 'crossed the mission boundary and returned after 90 s');
    await page.close();
  }
  console.log('Briefing');
  {
    const page = await open(null, { width: 800, height: 600 }, true);
    check(await page.isVisible('#diffPick[open]') && !await page.isVisible('#guide[open]'), 'first launch asks for the difficulty before anything else');
    await page.click('#diffPick .dd-card[data-dd="2"]');
    await page.keyboard.press('Enter');
    check(await page.evaluate(() => SAVE.difficulty === 2 && SAVE.diffSet && JSON.parse(localStorage.getItem('hive_drop_v1')).diffSet === true), 'the picked difficulty is saved');
    check(await page.waitForFunction(() => G.state === 'play' && !!G.tut && !document.querySelector('dialog[open]'), null, { timeout: 60000 }).then(() => true, () => false), 'the answer drops a new player straight into the training');
    await page.reload();
    await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 });
    check(!await page.isVisible('#guide[open]') && !await page.isVisible('#diffPick[open]') && !await page.isVisible('.guide-step'), 'return visits skip the difficulty question, the guide and highlights');
    await page.click('#shipTerm [data-ttab="squad"]', { force: true }); // aria-disabled: a click is refused with a toast
    check(await page.evaluate(() => TERM.tabId === 'prep'), 'SQUAD LOADOUT stays locked until the mission is confirmed');
    await page.click('#howBtn');
    await page.keyboard.press('ArrowRight');
    check((await page.textContent('#guideCount')).startsWith('2 /'), 'keyboard advances the guide');
    await page.keyboard.press('ArrowLeft');
    check(await page.isDisabled('#guideBack'), 'Back stops at the first card');
    for (let i = 0; i < 12 && await page.isVisible('#guide[open]'); i++) await page.click('#guideNext');
    check(!await page.isVisible('#guide[open]'), 'the briefing reopens the full guide');
    check(await page.evaluate(() => G.state === 'menu' && !!document.getElementById('playBtn')), 'a new player lands on the briefing with a deploy button');
    check(await page.evaluate(() => !document.getElementById('restartBtn')), 'a new player sees no Restart campaign button');
    await page.close();
  }
  console.log('Ship terminal keys');
  {
    const page = await open({ level: 2, best: 2, wins: 1, tutDone: true });
    const now = () => page.evaluate(() => ({ id: TERM.id, tab: TERM.tabId, cmp: document.getElementById('shipTerm').classList.contains('t-compare'), state: G.state }));
    const press = async (...ks) => { for (const k of ks) await page.keyboard.press(k); return now(); };
    const f = await page.evaluate(() => {
      const t = document.getElementById('shipTerm');
      TERM.go('loadout', null, null, true); document.activeElement?.blur?.();
      return { frame: !!t && ['tTabs', 'tRail', 'tBody', 'tFoot'].every(id => t.contains(document.getElementById(id))), order: Object.values(TERM.defs).sort((a, b) => a.order - b.order).map(d => d.id) };
    });
    check(f.frame, 'the ship terminal has header tabs, a terminal rail, a body and a footer');
    const L = f.order, h = L.indexOf('loadout'), t = [await press('KeyT'), await press('Shift+KeyT'), await press('Shift+KeyT')];
    check(t[0].id === L[(h + 1) % L.length] && t[1].id === 'loadout' && t[2].id === L[(h + L.length - 1) % L.length], 'T steps to the next terminal and Shift+T goes back');
    let s = await press('Escape'), s2 = await press('Escape');
    check(s.id === 'loadout' && s2.id === 'loadout' && s.state === 'menu' && s2.state === 'menu' && await page.isVisible('#shipTerm'), 'Esc returns to the loadout terminal and never leaves the menu');
    await page.evaluate(() => { // temporary terminals: one with compare info, one without
      const render = () => '<div class="t-view"><button data-nav>x</button></div>', tabs = [['a', 'A'], ['b', 'B']];
      TERM.add('ztest', { title: 'ZTEST', short: 'Z', order: 99, tabs, compare: () => true, render });
      TERM.add('zplain', { title: 'ZPLAIN', short: 'P', order: 98, tabs, render });
      TERM.go('ztest', 'a', null, true);
    });
    const e = [await press('KeyE'), await press('KeyE'), await press('KeyQ')];
    check(e.every(x => x.id === 'ztest') && e.map(x => x.tab).join() === 'b,a,b', 'E and Q switch the header tabs and wrap');
    const d = [await press('Digit1'), await press('Digit2'), await press('Digit3')];
    check(d.map(x => x.tab).join() === 'a,b,b', 'digit keys pick a tab; a missing one does nothing');
    const c = [await press('Tab'), await press('Escape'), await press('Tab'), await press('Tab')];
    await page.evaluate(() => TERM.go('zplain', 'a', null, true));
    const p = await press('Tab');
    check(c[0].cmp && c[1].id === 'ztest' && !c[1].cmp && c[2].cmp && !c[3].cmp && !p.cmp && !await page.evaluate(() => TERM.compare), 'Tab toggles compare only where the screen has it, and Esc closes compare first');
    await page.evaluate(() => { TERM.go('ztest', 'a', null, true); const g = document.createElement('dialog'); g.id = 'zdlg'; g.textContent = 'test'; document.body.appendChild(g); g.showModal(); });
    s = await press('KeyE', 'Digit2', 'KeyT', 'Tab', 'Escape');
    check(s.id === 'ztest' && s.tab === 'a' && !s.cmp && s.state === 'menu', 'terminal keys do nothing while a dialog is open');
    check(await page.evaluate(() => { document.getElementById('zdlg').remove(); delete TERM.defs.ztest; delete TERM.defs.zplain; TERM.go('loadout'); return TERM.id === 'loadout' && !document.querySelector('[data-term^="z"]'); }), 'the temporary terminals are removed');
    await page.close();
  }
  {
    const page = await open({ level: 2, best: 2, wins: 1, tutDone: true, samples: { c: 10, r: 0 } });
    // armour lives on the Weaponry terminal's ARMOUR tab (10e-weaponry.js): select a card, then EQUIP buys and wears it
    const card = id => '#tBody .wpy-card[data-wid="' + id + '"]';
    const a0 = await page.evaluate(() => {
      TERM.go('weaponry', 'armour');
      const medium = [...document.querySelectorAll('#tBody .wpy-card')].map(c => c.dataset.wid).join();
      const all = [];
      for (const wt of ['light', 'medium', 'heavy']) { document.querySelector('#tBody .t-cat[data-tcat="' + wt + '"]').click(); all.push(...document.querySelectorAll('#tBody .wpy-card')); }
      document.querySelector('#tBody .t-cat[data-tcat="medium"]').click();
      const cards = [...document.querySelectorAll('#tBody .wpy-card')], oath = document.querySelector('#tBody .wpy-card[data-wid="oathline"]');
      return { tab: document.getElementById('shipTerm').dataset.tab, medium, sets: new Set(all.map(c => c.dataset.wid)).size, cards: cards.length, eq: cards.filter(c => c.classList.contains('eq')).map(c => c.dataset.wid), badge: !!oath && !!oath.querySelector('.t-badge.eq') };
    });
    check(a0.tab === 'armour' && a0.medium === 'oathline,mender,sapper,oathlast' && a0.sets === 12 && a0.cards === 4 && a0.eq.join() === 'oathline' && a0.badge, 'the Weaponry ARMOUR tab shows one weight class at a time, twelve sets in all, with the Oath Line equipped (' + JSON.stringify(a0) + ')');
    await page.click('#tBody .t-cat[data-tcat="heavy"]');
    await page.click(card('bulwark'));
    const picked = await page.evaluate(() => ({ sel: document.querySelector('#tBody .wpy-card.on').dataset.wid, arm: SAVE.armour, c: SAVE.samples.c }));
    await page.click('#wpyEquip'); // UNLOCK, then the same button is EQUIP NOW
    const own1 = await page.evaluate(() => ({ arm: SAVE.armour, own: SAVE.unlocked.includes('bulwark'), mo: !!document.querySelector('.gl-mo'), btn: document.querySelector('#wpyEquip').textContent }));
    await page.click('#wpyEquip');
    const bought = await page.evaluate(() => { const b = document.querySelector('#tBody .wpy-card[data-wid="bulwark"]'); return { arm: SAVE.armour, c: SAVE.samples.c, eq: b.classList.contains('eq') && !b.classList.contains('locked') && !!b.querySelector('.t-badge.eq'), oath: !!document.querySelector('#tBody .wpy-card[data-wid="oathline"]')?.classList.contains('eq') }; });
    await page.click(card('anvil'));
    await page.click('#wpyEquip'); // 4 samples can't buy the Anvil (8 + 1 rare)
    const poor = await page.evaluate(() => { const b = document.querySelector('#tBody .wpy-card[data-wid="anvil"]'); return { arm: SAVE.armour, c: SAVE.samples.c, locked: b.classList.contains('locked') && !b.classList.contains('eq') && !SAVE.unlocked.includes('anvil') }; });
    check(picked.sel === 'bulwark' && picked.arm === 'oathline' && picked.c === 10, 'clicking an armour card only selects it');
    check(own1.arm === 'oathline' && own1.own && own1.mo && /EQUIP NOW/.test(own1.btn) && bought.arm === 'bulwark' && bought.c === 4 && bought.eq && !bought.oath, 'UNLOCK buys the set, EQUIP NOW wears it (' + JSON.stringify(bought) + ')');
    check(poor.arm === 'bulwark' && poor.c === 4 && poor.locked, 'a set you cannot afford stays locked (' + JSON.stringify(poor) + ')');
    const d = await page.evaluate(() => {
      const o = { samples: document.querySelectorAll('#screen .t-cur').length + document.querySelectorAll('#screen .lo-samples').length, hzChip: !!document.querySelector('.br-chips .chip.hz'), moWhy: !!document.querySelector('.mo-why') };
      setBriefTab('settings'); o.settings = !!document.querySelector('#shipTerm[data-term="systems"] #tutChk') && !!document.querySelector('#shipTerm #restartBtn');
      setBriefTab('mission'); o.settings = o.settings && !document.querySelector('#tBody #tutChk, #tBody #restartBtn');
      // MISSION PREP: no drop kit, difficulty slider, modifiers, Major Order or planet orders; one CONFIRM MISSION button
      setBriefTab('mission'); const b = document.querySelector('#tBody');
      o.clean = !b.querySelector('.slo-ks, #diff, #modRow, .mod, .mo-card, .front-orders, #dailyBtn') && !document.querySelector('.brief-foot') &&
        !document.querySelector('#tFoot [data-act="term"], #tFoot #opsBtn');
      o.confirm = !!b.querySelector('#playBtn[data-step="prep"]:not([disabled])') && document.querySelectorAll('#playBtn').length === 1;
      return o;
    });
    check(d.samples === 1 && !d.hzChip && !d.moWhy, 'the briefing shows the sample bank once, no hazard pill and no Major Order boilerplate');
    check(d.settings, 'the tutorial toggle and Restart campaign live on the Settings tab');
    check(d.clean, 'MISSION PREP has no drop kit, difficulty slider, modifiers, orders or Terminals/Operations footer hints');
    check(d.confirm, 'MISSION PREP has one CONFIRM MISSION button');
    await deploy(page);
    check(await page.evaluate(() => armourId() === 'bulwark' && G.player.nades === maxNades() - 1 && maxNades() >= 6), 'the mission starts in the bought armour with its extra grenades');
    await page.close();
  }

  console.log('Stratagem Loadout terminal: keyboard and mouse');
  {
    const page = await open({ level: 3, best: 3, wins: 2, tutDone: true, loadout: ['strafe', 'precision', 'sentry', 'mg'] });
    const st = () => page.evaluate(() => ({ id: TERM.id, tab: TERM.tabId, active: LO.active, slots: (LO.slots || []).slice(), save: SAVE.loadout.slice(),
      stored: (JSON.parse(localStorage.getItem('hive_drop_v1') || '{}').loadout || []).join(), cmp: document.getElementById('shipTerm').classList.contains('t-compare'),
      focus: document.activeElement && document.activeElement.isConnected && document.activeElement.closest('#shipTerm') ? document.activeElement.dataset.id || null : null }));
    const uniq = a => new Set(a).size === a.length;
    let s = await st();
    check(s.id === 'loadout' && s.tab === 'prep', 'the briefing opens on MISSION PREP of the Stratagem Loadout terminal');
    await page.keyboard.press('KeyE');
    check((await st()).tab === 'prep', 'E cannot skip to SQUAD LOADOUT before the mission is confirmed');
    await page.keyboard.press('KeyF');
    await page.waitForFunction(() => TERM.tabId === 'squad', null, { timeout: 30000 });
    s = await st();
    check(s.tab === 'squad' && s.active === 4 && await page.isVisible('#shipTerm .slo-slot[data-slot="4"].act'), 'F (CONFIRM MISSION) opens SQUAD LOADOUT with the first empty slot active');
    await page.click('#shipTerm .slo-card[data-id="barrage"]');
    s = await st();
    check(s.save.join() === 'strafe,precision,sentry,mg,barrage' && s.stored === s.save.join() && uniq(s.save), 'clicking a card fills the active slot and saves the loadout');
    check(s.focus === 'barrage', 'the clicked card keeps keyboard focus (the screen is patched, not re-rendered)');
    await page.click('#shipTerm .slo-slot[data-slot="1"]');
    await page.click('#shipTerm .slo-card[data-id="sentry"]'); // equipped in slot 3: swaps with slot 2
    s = await st();
    check(s.active === 1 && s.save.join() === 'strafe,sentry,precision,mg,barrage' && s.stored === s.save.join() && uniq(s.save), 'picking a stratagem from another slot swaps the two, never a duplicate');
    await page.keyboard.press('Delete');
    s = await st();
    check(s.slots[1] === null && s.save.join() === 'strafe,precision,mg,barrage' && s.stored === s.save.join() && await page.isVisible('#shipTerm .slo-slot[data-slot="1"].empty'), 'Delete clears the active slot and saves a compact loadout');
    await page.keyboard.press('Tab');
    const cmpOn = (await st()).cmp;
    await page.keyboard.press('Tab');
    check(cmpOn && !(await st()).cmp, 'Tab turns compare on and off');
    await page.keyboard.press('Escape');
    check((await st()).tab === 'prep' && await page.isVisible('#shipTerm #playBtn[data-step="prep"]'), 'Esc goes back one step to MISSION PREP');
    await page.keyboard.press('KeyE');
    check((await st()).tab === 'squad' && await page.isVisible('#shipTerm #playBtn[data-step="squad"]:not([disabled])'), 'once confirmed, E returns to SQUAD LOADOUT with the drop button ready');
    await page.click('#shipTerm #playBtn');
    let started = true;
    try { await page.waitForFunction(() => G.state === 'play', null, { timeout: 60000 }); } catch { started = false; }
    check(started && await page.evaluate(() => SAVE.loadout.join() === 'strafe,precision,mg,barrage' && SAVE.loadout.every(id => G.active.some(c => c.id === id))), 'DROP INTO PLANET starts the drop with the picked stratagems');
    await page.close();
  }

  console.log('Ship Management purchases');
  {
    const page = await open({ level: 3, best: 3, wins: 2, tutDone: true });
    const buy = async i => { await page.click(`#tBody .sm-row[data-i="${i}"]`); await page.click('#smBuy'); };
    const bank = () => page.evaluate(() => ({ c: SAVE.samples.c, r: SAVE.samples.r }));
    check(await page.evaluate(() => { TERM.go('ship', 'destroyer'); return document.querySelectorAll('#tBody .sm-row').length; }) === 7, 'the Destroyer tab lists seven departments');
    const s = await page.evaluate(() => { // a locked permit: step through the departments until one has some
      SAVE.samples = { c: 900, r: 90 }; TERM.go('ship', 'stratagems');
      for (let n = 0; n < SM_DEPTS.length && !document.querySelector('#tBody .sm-row.lock'); n++) TERM.cat(1);
      const i = +document.querySelector('#tBody .sm-row.lock').dataset.i;
      return { i, id: smRows('stratagems')[i].key, cost: UNLOCK_COST[smRows('stratagems')[i].key] };
    });
    await buy(s.i);
    const b1 = await bank();
    check(await page.evaluate(id => isUnlocked(id) && JSON.parse(localStorage.getItem('hive_drop_v1')).unlocked.includes(id), s.id) && b1.c === 900 - s.cost.c && b1.r === 90 - s.cost.r, 'buying a locked permit (' + s.id + ') unlocks it, spends its cost and saves');
    const m = await page.evaluate(() => { // a module below tier 2, and its row two tiers up
      TERM.go('ship', 'module');
      for (let n = 0; n < SM_DEPTS.length && !smRows('module').some(r => r.L < 2); n++) TERM.cat(1);
      const i = smRows('module').findIndex(r => r.L < 2 && r.t === r.L + 2), r = smRows('module')[i];
      return { i, id: r.m.id, L: r.L, cost: SHIP_TIER_COST[r.L] };
    });
    await buy(m.i);
    const b2 = await bank();
    check(await page.evaluate(m => moduleLvl(m.id) === m.L && +document.querySelector('#tBody .sm-row.on.next')?.dataset.i === m.i - 1, m) && b2.c === b1.c && b2.r === b1.r, 'a tier out of order is refused, spends nothing and selects the tier that comes next');
    await page.click('#smBuy');
    const b3 = await bank();
    check(await page.evaluate(m => SAVE.ship[m.id] === m.L + 1, m) && b3.c === b2.c - m.cost.c && b3.r === b2.r - m.cost.r, 'the next tier of ' + m.id + ' installs and spends its cost');
    await page.evaluate(() => { SAVE.samples = { c: 0, r: 0 }; });
    await buy(m.i); // now the next tier
    const z = await page.evaluate(m => ({ same: SAVE.ship[m.id] === m.L + 1 && SAVE.samples.c === 0 && SAVE.samples.r === 0, toast: /Not enough/i.test(document.querySelector('#tBody .t-toast.bad')?.textContent) }), m);
    check(z.same, 'with no samples a purchase is refused and nothing changes');
    check(z.toast, 'a refused purchase says why (Not enough samples)');
    await page.close();
  }

  console.log('Weapon attachments');
  {
    const page = await open({ level: 2, best: 2, wins: 1, kills: 0, tutDone: true, wpn: { rifle: { k: 70, a: {} } } });
    // the attachment editor is CUSTOMIZE on the Weaponry PRIMARY tab (#tBody: the hidden legacy Loadout copy has its own #attPanel)
    await page.evaluate(() => TERM.go('weaponry', 'primary'));
    const pre = await page.evaluate(() => ({ sel: document.querySelector('#tBody .wpy-card.on').dataset.wid, panel: !!document.querySelector('#tBody #attPanel') }));
    await page.click('#wpyCust');
    const r = await page.evaluate(() => {
      const box = document.querySelector('#tBody #attPanel'), o = {};
      const b = box && box.getBoundingClientRect();
      o.panel = !!box && box.offsetHeight > 0 && b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight && box.querySelectorAll('.att-stats .att-r, .att-stats > *').length > 0;
      return o;
    });
    for (const att of ['quick', 'hush', 'scope']) await page.click('#tBody #attPanel [data-att="' + att + '"]');
    Object.assign(r, await page.evaluate(() => ({
      fit: SAVE.wpn.rifle.a.mag === 'quick' && SAVE.wpn.rifle.a.muzzle === 'hush' && !SAVE.wpn.rifle.a.optic, // level 3: the scope (level 4) stays locked
      locked: document.querySelector('#tBody #attPanel [data-att="scope"]').classList.contains('locked'),
      saved: JSON.parse(localStorage.getItem('hive_drop_v1')).wpn.rifle.a.mag === 'quick',
    })));
    check(pre.sel === 'rifle' && !pre.panel && r.panel, 'CUSTOMIZE opens the attachment editor inside the window');
    check(r.fit && r.locked && r.saved, 'the customise panel fits unlocked parts, refuses locked ones and saves');
    await deploy(page);
    await page.waitForTimeout(400);
    check(await page.evaluate(() => G.player.weapons[0].def.mag === 21 && G.player.weapons[0].def.noise === 190 && document.querySelectorAll('#wSil .att-tag svg').length === 2), 'the mission starts with the fitted rifle and the HUD shows its parts');
    await page.close();
  }

  console.log('Weaponry screen (real keyboard)');
  {
    const page = await open({ level: 2, best: 2, wins: 1, tutDone: true, samples: { c: 20, r: 0 }, wpn: { rifle: { k: 70, a: { mag: 'quick' } } } });
    await page.evaluate(() => TERM.go('weaponry', 'primary'));
    const key = k => page.keyboard.press(k);
    const st = () => page.evaluate(() => {
      const t = document.getElementById('shipTerm'), c = document.querySelector('#tBody .wpy-card.on'), cat = document.querySelector('#tBody .t-cat.on'), f = document.activeElement;
      const r = (SAVE.wpn && SAVE.wpn.rifle) || {}, cfg = document.querySelector('#wpyStage [data-cfg].on');
      return { term: t.dataset.term, tab: t.dataset.tab, sel: c && c.dataset.wid, cat: cat && cat.dataset.tcat, focus: f && f.dataset ? f.dataset.wid || f.id : '',
        side: SAVE.sidearm, c: SAVE.samples.c, mp: SAVE.unlocked.includes('mpistol'), rev: SAVE.unlocked.includes('revolver'), view: WPY.view,
        ci: r.ci, a: JSON.stringify(r.a || {}), cf: JSON.stringify(r.cf || null), cfgOn: cfg ? +cfg.dataset.cfg : null, cmp: t.classList.contains('t-compare') };
    });
    // Q / E switch tabs
    await key('e'); const e1 = await st(); await key('e'); const e2 = await st(); await key('q'); await key('q'); const q2 = await st();
    check(e1.tab === 'secondary' && e1.sel === 'pistol' && e2.tab === 'melee' && q2.tab === 'primary' && q2.sel === 'rifle', 'E and Q switch the Weaponry tabs (' + [e1.tab, e2.tab, q2.tab].join(' → ') + ')');
    // Z / C pick the first card of the next category; arrows move the selection on screen
    await key('c'); const c1 = await st(); await key('z'); const z1 = await st();
    check(c1.cat === 'sg' && c1.sel === 'shotgun' && z1.cat === 'ar' && z1.sel === 'rifle', 'C and Z change the category and select its card');
    const shown = await page.evaluate(() => [...document.querySelectorAll('#tBody .wpy-card')].map(c => c.dataset.wid).join());
    check(shown === 'rifle,needle', 'the grid shows only the open category (' + shown + ')');
    // Enter on the SECONDARY tab: refuses what you can't afford, buys what you can, equips what you own
    await key('e'); await key('ArrowRight'); const rev = await st(); await key('ArrowLeft'); const l1 = await st(); await key('ArrowRight'); await key('Enter'); const revE = await st();
    check(rev.focus === 'revolver' && l1.sel === 'pistol' && l1.focus === 'pistol', 'the arrow keys move the selection between the cards of a category (' + rev.sel + ' ' + l1.sel + ')');
    check(rev.sel === 'revolver' && !revE.rev && revE.side === 'pistol' && revE.c === 20, 'Enter on a sidearm you cannot afford changes nothing');
    await key('c'); const mp = await st(); await key('Enter'); const mpB = await st(); await key('Enter'); const mpE = await st();
    check(mp.sel === 'mpistol' && mpB.mp && mpB.side === 'pistol' && mpE.mp && mpE.side === 'mpistol' && mpE.c === 15 && await page.isVisible('#tBody .wpy-card.eq[data-wid="mpistol"] .t-badge.eq'), 'Enter buys a locked sidearm with samples, Enter again equips it (' + JSON.stringify({ side: mpE.side, c: mpE.c }) + ')');
    await key('z'); await key('Enter'); const pE = await st();
    check(pE.sel === 'pistol' && pE.side === 'pistol' && pE.c === 15, 'Enter equips an owned sidearm');
    // R cycles the rifle's configs: 1 → 2 (empty), F customises config 2 by keyboard, Esc closes the editor first
    await key('q'); const rifle0 = await st();
    await key('r'); const cfg2 = await st();
    check(rifle0.sel === 'rifle' && cfg2.ci === 1 && cfg2.a === '{}' && cfg2.cfgOn === 1 && JSON.parse(cfg2.cf)[0].mag === 'quick', 'R switches the rifle to config 2 and the fitted parts follow (' + cfg2.a + ')');
    await key('ArrowRight'); await key('ArrowLeft'); // the rifle card has keyboard focus, as after any arrow move
    await key('f'); const cust = await st();
    const head = await page.evaluate(() => { const p = document.querySelector('#tBody #attPanel'); return p && p.offsetHeight > 0 ? p.querySelector('.t-div').textContent : ''; });
    check(cust.view === 'cust' && /CONFIG 2/.test(head), 'F opens the attachment editor on the active config (' + head + ')');
    await key('ArrowDown'); await key('ArrowRight'); await key('Enter'); // muzzle row → Brakeline (level 1)
    const fit = await st();
    check(JSON.parse(fit.a).muzzle === 'brake' && JSON.parse(fit.cf)[1].muzzle === 'brake' && fit.side === 'pistol', 'arrows and Enter in the editor fit the highlighted part, even with a card focused (' + fit.a + ')');
    await key('Escape'); const esc1 = await st();
    check(esc1.term === 'weaponry' && esc1.view === 'stats' && !await page.isVisible('#tBody #attPanel'), 'Esc closes the attachment editor before leaving the screen');
    const cyc = [];
    for (let i = 0; i < 4; i++) { await key('r'); cyc.push(await st()); }
    const follows = cyc.every(s => s.cfgOn === s.ci && s.a === (s.ci < 3 ? JSON.stringify(JSON.parse(s.cf)[s.ci]) : '{}'));
    check(cyc.map(s => s.ci).join() === '2,3,0,1' && follows && cyc[1].a === '{}' && JSON.parse(cyc[2].a).mag === 'quick', 'R cycles configs 3, stock (no parts), 1 and 2, and the fitted parts follow (' + cyc.map(s => s.ci + ':' + s.a).join(' ') + ')');
    // Tab toggles compare: deltas against the carried rifle
    await key('c'); await key('Tab');
    const cmp = await page.evaluate(() => ({ on: document.getElementById('shipTerm').classList.contains('t-compare'), moved: document.querySelectorAll('#wpyDetail .t-delta.up, #wpyDetail .t-delta.down').length, vs: (document.querySelector('#wpyDetail .wpy-vs') || {}).textContent || '' }));
    const cmpVis = await page.isVisible('#wpyDetail .t-delta');
    await key('Tab'); const cmpOff = await st(); const offVis = await page.isVisible('#wpyDetail .t-delta');
    check(cmp.on && cmpVis && cmp.moved > 0 && /VS/.test(cmp.vs) && !cmpOff.cmp && !offVis, 'Tab toggles compare: the shotgun shows deltas against the rifle (' + JSON.stringify(cmp) + ')');
    await key('z');
    // P opens the presets drawer; typing a name and Enter saves the kit
    await key('p');
    await page.waitForFunction(() => document.getElementById('wpyKits').classList.contains('open') && document.activeElement && document.activeElement.id === 'kitName', null, { timeout: 30000 }).catch(() => {});
    await page.keyboard.type('Bug Hunt'); await key('Enter');
    const kit = await page.evaluate(() => ({ names: SAVE.kits.map(k => k.name), rows: document.querySelectorAll('#tBody #kitList .kit-use').length, stored: (JSON.parse(localStorage.getItem('hive_drop_v1')).kits || []).length, note: (document.querySelector('#tBody #kitNote') || {}).textContent }));
    check(kit.names.join() === 'Bug Hunt' && kit.rows === 1 && kit.stored === 1, 'the presets drawer saves the kit under a typed name (' + JSON.stringify(kit) + ')');
    await key('Escape'); const esc2 = await st(); const drawer = await page.evaluate(() => document.getElementById('wpyKits').classList.contains('open'));
    await key('Escape'); const esc3 = await st();
    check(esc2.term === 'weaponry' && !drawer && esc3.term === 'loadout', 'Esc closes the drawer, then leaves Weaponry for the Loadout terminal');
    await page.close();
  }

  console.log('Fighting (mission 5, Hard, a bot shoots and throws stratagems for 20 s)');
  {
    const page = await open({ level: 5, best: 5, difficulty: 2, tutDone: true });
    await deploy(page);
    await page.evaluate(() => {
      __g.god();
      const start = performance.now();
      window.fightFrames = [];
      requestAnimationFrame(function sample(now) {
        if (now - start >= 3000) window.fightFrames.push(now);
        if (now - start < 20000) requestAnimationFrame(sample);
      });
      const near = n => { for (let i = 0; i < n; i++) { const t = Math.random() * 6.28, r = 260 + Math.random() * 140, x = G.player.x + Math.cos(t) * r, y = G.player.y + Math.sin(t) * r; if (freeSpot(x, y, 16)) spawnAlien(i % 4 ? 'skitter' : 'hunter', x, y, true, true); } };
      near(10); setInterval(() => { if (G.state === 'play') near(4); }, 4000); // something to fight (forced past the bug cap, which the planet's own bugs already fill)
      setInterval(() => {
        if (G.state !== 'play') return; const p = G.player; if (p.dead) return; p.hp = 1e9;
        let best = null, bd = 1e9; for (const a of G.aliens) { const d = Math.hypot(a.x - p.x, a.y - p.y); if (d < bd) { bd = d; best = a; } }
        if (best && bd < 500) { mouse.sx = VW / 2 + (best.x - G.cam.x) * SCALE; mouse.sy = VH / 2 + (best.y - G.cam.y) * SCALE; mouse.down = true; mouse.consumed = false; } else mouse.down = false;
        const w = curWeapon(); if (w.ammo <= 0) { if (w.mags <= 0) w.mags = 5; startReload(); }
        const t = G.world.terminals.find(t => !t.done) || G.world.extract;
        for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD']) keys[k] = false;
        const lift = CM.mute && Object.keys(CM.mute).length; // after a code the held move keys stay muted until released: let go for a tick, as a player would
        const dx = t.x - p.x, dy = t.y - p.y; if (!lift) { if (Math.abs(dx) > 60) keys[dx > 0 ? 'KeyD' : 'KeyA'] = true; if (Math.abs(dy) > 60) keys[dy > 0 ? 'KeyS' : 'KeyW'] = true; }
        if (Math.random() < 0.02) throwGrenade();
      }, 50);
      setInterval(() => {
        if (G.state !== 'play' || G.player.dead) return;
        const ready = G.active.filter(c => callinReady(c) && c.kind !== 'extract'); if (!ready.length) return;
        const c = ready[(Math.random() * ready.length) | 0];
        openMenu(); for (const ch of c.code) menuArrow(ch, 'Arrow' + { U: 'Up', D: 'Down', L: 'Left', R: 'Right' }[ch]);
        if (CM.ready) { mouse.sx = VW / 2 + 220; mouse.sy = VH / 2; throwBeacon(); }
        if (CM.ready) cancelReady(); // the throw was refused (jammed near a spore tower): drop the beacon, or it blocks the gun and every later code
        closeMenu();
      }, 1200);
    });
    await sleep(20000);
    const s = await page.evaluate(() => ({ state: G.state, strat: G.stratUsed, shots: G.shots }));
    console.log('FIGHT_BENCH', await page.evaluate(() => {
      const times = window.fightFrames;
      let worst = 0;
      for (let i = 30; i < times.length; i++) worst = Math.max(worst, times[i] - times[i - 30]);
      return JSON.stringify({
        fps: (1000 * (times.length - 1) / (times.at(-1) - times[0])).toFixed(1),
        slowest30: (30000 / worst).toFixed(1), width: cv.width, height: cv.height, lighting: fxOn()
      });
    }));
    check(s.state === 'play', 'still playing after 20 s of fighting');
    check(s.shots > 20, 'the soldier fired (' + s.shots + ' shots)');
    check(s.strat >= 3, 'stratagems were called in (' + s.strat + ')');
    await page.close();
  }

  console.log('Pause, tactical map');
  {
    const page = await open({ level: 3, best: 3, difficulty: 1, tutDone: true });
    await deploy(page);
    await page.keyboard.down('Tab'); await sleep(400); await page.keyboard.up('Tab');
    await page.keyboard.press('Escape'); await sleep(300);
    check(await page.evaluate(() => G.state === 'pause' && !document.getElementById('screen').classList.contains('hidden')), 'Esc pauses and shows the pause screen');
    await page.click('#howBtn');
    await page.keyboard.press('Escape');
    check(await page.evaluate(() => G.state === 'pause' && !document.querySelector('#guide[open]')), 'Escape closes How to play without resuming');
    await page.keyboard.press('Escape'); await sleep(300);
    check(await page.evaluate(() => G.state === 'play'), 'Esc again resumes');
    await page.close();
  }

  console.log('Points of interest: carry a shell, fire the battery, map with sites');
  {
    const page = await open({ level: 4, best: 4, difficulty: 1, tutDone: true });
    await deploy(page);
    await page.evaluate(() => { __g.god(); G.aliens.length = 0; const s = G.world.pois.find(q => q.k === 'battery').shells[0]; __g.tp(s.x, s.y); }); await sleep(300);
    check(await page.evaluate(() => !!(carrying() && carrying().shell)), 'walking over a shell picks it up');
    await page.evaluate(() => { const b = G.world.pois.find(q => q.k === 'battery'); G.aliens.length = 0; __g.tp(b.x + 60, b.y); }); await sleep(300);
    check(await page.evaluate(() => G.world.pois.find(q => q.k === 'battery').loaded === 1 && !carrying()), 'carrying it to the gun loads it');
    await page.evaluate(() => { const b = G.world.pois.find(q => q.k === 'battery'); for (const s of b.shells) if (!s.loaded) { s.loaded = true; b.loaded++; } b.done = true; grantBonus('salvo', 1); G.cd.salvo = 0; G.hz = null; CM.ready = null; openMenu(); for (const k of SALVO.code) menuArrow(k); });
    check(await page.evaluate(() => CM.ready && CM.ready.id === 'salvo'), 'the Battery Salvo code readies a beacon');
    await page.evaluate(() => { const p = G.player; triggerCallin({ c: SALVO, x: p.x + 300, y: p.y, ang: 0 }); }); await sleep(2500);
    await page.keyboard.down('Tab'); await sleep(400); await page.keyboard.up('Tab');
    check(await page.evaluate(() => G.state === 'play'), 'the salvo lands and the tactical map draws the sites without errors');
    await page.close();
  }

  console.log('Point-blank shots');
  {
    const page = await open({ level: 1, best: 1, difficulty: 1, tutDone: true });
    await deploy(page);
    const dmg = await page.evaluate(async () => {
      const p = G.player; __g.god(); G.aliens.length = 0; p.x = G.world.start.x; p.y = G.world.start.y; p.ang = 0;
      const a = spawnAlien('skitter', p.x + 10, p.y, false, true); a.emerge = 0; a.stun = 1e9; const hp0 = a.hp;
      const aim = () => { a.x = p.x + 10; a.y = p.y; mouse.sx = VW / 2 + (a.x - G.cam.x) * SCALE; mouse.sy = VH / 2 + (a.y - G.cam.y) * SCALE; };
      aim(); await new Promise(r => setTimeout(r, 80)); aim(); mouse.down = true; mouse.consumed = false;
      for (let k = 0; k < 10; k++) { await new Promise(r => setTimeout(r, 30)); aim(); }
      mouse.down = false; return hp0 - Math.max(0, a.hp);
    });
    check(dmg > 0, 'a bug overlapping the soldier takes damage (' + Math.round(dmg) + ')');
    await page.close();
  }

  console.log('Win: objectives, extraction, boarding, results, next mission');
  {
    const page = await open({ level: 4, best: 4, difficulty: 1, tutDone: true });
    await deploy(page);
    await page.evaluate(() => { __g.god(); __g.win(); const e = G.world.extract; __g.tp(e.term ? e.term.x : e.x, e.term ? e.term.y : e.y); });
    await sleep(300);
    check(await page.evaluate(() => { EX.id = 'heron'; return G.phase === 'exfil'; }), 'objectives done switches to extraction');
    await page.evaluate(() => { openMenu(); for (const ch of CALLIN_BY_ID.extract.code) menuArrow(ch, 'Arrow' + { U: 'Up', D: 'Down', L: 'Left', R: 'Right' }[ch]); closeMenu(); });
    await sleep(200);
    check(await page.evaluate(() => G.extractT > 0), 'the extraction code calls the Heron');
    await page.evaluate(() => { G.extractT = 1.5; setInterval(() => { if (G.state !== 'play') return; __g.god(); const e = G.world.extract; __g.tp(e.x - 79, e.y); }, 100); });
    await page.waitForFunction(() => G.state === 'over', null, { timeout: 30000 });
    check(await page.evaluate(() => G.result === 'win' && SAVE.level === 6 && !!document.getElementById('againBtn')), 'boarding wins, the save moves to the next planet on the Tithe front (mission 6) and the result screen shows');
    await page.evaluate(() => document.getElementById('againBtn').click()); await sleep(500);
    check(await page.evaluate(() => G.state === 'menu' && G.level === 6), 'the result screen goes back to the briefing for mission 6');
    await page.close();
  }

  console.log('Objectives: power cells, alpha hunt, egg clutch, listening post');
  {
    let page = await open(null);
    const pick = await page.evaluate(() => { const r = {}; for (let L = 2; L <= 30; L++) { const m = mainFor(L); if (!r[m]) r[m] = L; const o = genWorld(L).optional; if (!r[o]) r[o] = L; } return r; });
    await page.close();
    check(pick.cells && pick.alpha && pick.evac && pick.demo && pick.eggs && pick.post, 'missions 2-30 include every new objective (' + JSON.stringify(pick) + ')');
    const lvl = async L => { page = await open({ level: L, best: L, sector: Math.floor((L - 1) / 12) + 1, difficulty: 1, tutDone: true }); await deploy(page); await page.evaluate(() => __g.god()); };
    await lvl(pick.cells);
    for (let i = 0; i < 3; i++) {
      await page.evaluate(i => { const c = G.world.cells[i]; G.aliens.length = 0; __g.tp(c.x, c.y); }, i); await sleep(250);
      check(await page.evaluate(i => G.world.cells[i].carried, i), 'walking over power cell ' + (i + 1) + ' picks it up');
      await page.evaluate(() => { const g = G.world.gen; G.aliens.length = 0; __g.tp(g.x, g.y); }); await sleep(250);
      check(await page.evaluate(i => G.world.cells[i].delivered, i), 'carrying it to the generator installs it');
    }
    await page.evaluate(() => { G.world.gen.spin = 0.98; G.world.nests.forEach(n => { n.dead = true; n.holes.forEach(h => { h.dead = true; }); }); }); await page.waitForFunction(() => G.world.gen.done && G.phase === 'exfil', null, { timeout: 30000 }).catch(() => {}); // game time can lag real time on a slow runner
    check(await page.evaluate(() => G.world.gen.done && G.phase === 'exfil'), 'the generator spins up and the mission moves to extraction');
    await page.close();
    await lvl(pick.alpha);
    const a0 = await page.evaluate(() => ({ ok: !!G.alpha && G.alpha.alpha && G.alpha.hp > ALIENS.brute.hp * 2.5, n: G.world.samples.length }));
    check(a0.ok, 'an alpha mission spawns a big brute');
    await page.evaluate(() => { const a = G.alpha; a.hp = 1; damageAlien(a, 50, 1, 0); }); await page.waitForFunction(() => G.world.alphaDead, null, { timeout: 30000 }).catch(() => {}); // a slow runner may not have stepped a frame yet
    check(await page.evaluate(n => G.world.alphaDead && G.world.samples.length === n + 3, a0.n), 'killing the alpha completes it and drops samples');
    await page.close();
    await lvl(pick.eggs);
    await page.evaluate(() => { const c = G.world.clutch; explode(c.x, c.y, 90, 600, false); }); await sleep(300);
    check(await page.evaluate(() => G.world.clutch.done && G.optDone), 'a blast on the egg clutch destroys it');
    await page.close();
    await lvl(pick.post);
    await page.evaluate(() => { const po = G.world.post; G.aliens.length = 0; G.breachEv.length = 0; __g.tp(po.x, po.y); }); await sleep(200);
    await page.evaluate(() => { interact(); window.__hold = setInterval(() => { const po = G.world.post; G.aliens.length = 0; __g.tp(po.x, po.y); }, 100); });
    await page.waitForFunction(() => G.world.post.done, null, { timeout: 30000 }).catch(() => {});
    check(await page.evaluate(() => G.world.post.done && G.intel), 'planting the listening post unseen completes it');
    await page.close();
    // evacuation (06c): the console opens the shelter and colonists come out
    await lvl(pick.evac);
    await page.evaluate(() => { const E = G.world.evac; G.aliens.length = 0; __g.tp(E.con.x, E.con.y + 12); interact(); const P = G.termPanel; if (P) for (const ch of P.t.code) termArrow(ch); });
    await page.waitForFunction(() => G.world.evac.cols.length > 0, null, { timeout: 30000 }).catch(() => {});
    check(await page.evaluate(() => G.world.evac.open && G.world.evac.cols.length > 0 && /EVACUATE/.test(document.getElementById('objectives').textContent)), 'typing the shelter code opens it and colonists run out');
    await page.close();
  }

  console.log('Loss: out of reinforcements with samples carried');
  {
    const page = await open({ level: 2, best: 2, difficulty: 1, tutDone: true, samples: { c: 10, r: 0 } });
    await deploy(page);
    await page.evaluate(() => { G.carried.c = 9; G.carried.r = 2; G.lives = 0; G.player.inv = 0; hurtPlayer(9999); });
    await page.waitForFunction(() => G.state === 'over', null, { timeout: 30000 });
    const r = await page.evaluate(() => ({ result: G.result, lost: G.samples, salvage: G.salvage, bank: SAVE.samples.c }));
    check(r.result === 'lose', 'dying with no reinforcements loses the mission');
    check(r.lost === 11 && r.salvage === 4 && r.bank === 14, 'lost samples are counted and half the common ones salvaged (' + JSON.stringify(r) + ')');
    await page.close();
  }

  console.log('Save hardening');
  {
    const bad = { level: 'x', best: -4, wins: 'many', samples: 7, unlocked: 'nope', order: { k: 'kills' }, medals: { a: 1, 3: 'gold', 4: 'purple' }, ship: [], acc: { shake: 9 }, difficulty: 99, daily: 5, mods: 'x' };
    const page = await open(bad);
    const r = await page.evaluate(() => ({ lvl: SAVE.level, best: SAVE.best, wins: SAVE.wins, samples: SAVE.samples, unl: SAVE.unlocked, order: SAVE.order, medals: SAVE.medals, acc: SAVE.acc, diff: SAVE.difficulty, daily: SAVE.daily, mods: SAVE.mods, menu: G.state }));
    check(r.menu === 'menu' && r.lvl === 1 && r.best === 1 && r.wins === 0, 'a save full of wrong types still boots with sane numbers');
    check(r.samples.c === 0 && Array.isArray(r.unl) && !!r.order && typeof r.order.reward === 'object' && r.diff === 3, 'bad samples, unlocks, orders and difficulty are repaired');
    check(JSON.stringify(r.medals) === '{"3":"gold"}' && r.acc.shake === 1 && Array.isArray(r.mods) && Object.keys(r.daily).length === 0, 'bad medals, accessibility, mods and daily scores are repaired');
    await deploy(page);
    check(await page.evaluate(() => { saveGame(); return !saveFailed; }), 'a repaired save deploys and saves');
    await page.close();
  }

  console.log('Pause: accessibility has its own menu');
  {
    const page = await open({ level: 3, best: 3, wins: 2, tutDone: true });
    await deploy(page);
    await page.evaluate(() => pauseGame());
    check(await page.evaluate(() => !document.querySelector('#pauseTerm [data-acc]') && !document.querySelector('.pz-rec, .pz-sub')), 'the pause screen has no accessibility rows, combat record or mission line');
    const box = await page.evaluate(() => { const r = $('resumeBtn').getBoundingClientRect(); return [r.left + r.width / 2, innerWidth / 2, r.top, innerHeight / 2]; });
    check(Math.abs(box[0] - box[1]) < 4 && box[2] > box[3], 'Resume sits at the bottom centre');
    await page.click('#accessBtn');
    await page.click('#access [data-acc="kick"] [data-v="0"]');
    check(await page.evaluate(() => SAVE.acc.kick === 0 && JSON.parse(localStorage.getItem('hive_drop_v1')).acc.kick === 0), 'the accessibility menu changes and saves a setting');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !$('access'), null, { timeout: 30000 }).catch(() => {}); // the dialog is removed on its close event, a task after the key
    check(await page.evaluate(() => !$('access') && G.state === 'pause'), 'Esc closes the accessibility menu and stays paused');
    await page.close();
  }

  console.log('Settings: accessibility, export, import, reset');
  {
    const page = await open({ level: 3, best: 3, wins: 2, samples: { c: 12, r: 1 }, tutDone: true });
    await page.evaluate(() => setBriefTab('settings'));
    await page.click('[data-acc="shake"] [data-v="0"]');
    await page.click('[data-acc="stop"] [data-v="false"]');
    check(await page.evaluate(() => SAVE.acc.shake === 0 && SAVE.acc.stop === false && JSON.parse(localStorage.getItem('hive_drop_v1')).acc.shake === 0), 'accessibility options change and are saved');
    check(await page.evaluate(() => { G.shake = 20; G.stop = 0.5; return true; }), 'shake and hitstop can be set');
    const exp = await page.evaluate(() => exportSave());
    const imp = await open(null);
    check(await imp.isVisible('#diffPick[open]'), 'a fresh browser asks for the difficulty');
    await imp.keyboard.press('Escape'); // keeps Normal
    check(await imp.waitForFunction(() => !document.getElementById('diffPick') && SAVE.difficulty === 1 && SAVE.diffSet, null, { timeout: 30000 }).then(() => true, () => false), 'Esc on the difficulty question keeps Normal');
    await imp.evaluate(() => setBriefTab('settings'));
    await imp.click('#diffSeg [data-diff="3"]');
    check(await imp.evaluate(() => SAVE.difficulty === 3 && JSON.parse(localStorage.getItem('hive_drop_v1')).difficulty === 3 && TERM.st.id === 'systems'), 'Settings changes and saves the difficulty');
    await imp.evaluate(() => setBriefTab('mission'));
    check(await imp.evaluate(() => document.getElementById('bfDiff').textContent === 'Extreme'), 'MISSION PREP shows the difficulty from Settings');
    await imp.evaluate(() => setBriefTab('settings'));
    await imp.setInputFiles('#svFile', { name: 'save.json', mimeType: 'application/json', buffer: Buffer.from(exp) });
    await imp.waitForFunction(() => SAVE.wins === 2, null, { timeout: 30000 });
    check(await imp.evaluate(() => SAVE.level === 3 && SAVE.samples.c === 12 && SAVE.acc.shake === 0), 'an exported save imports into a fresh browser');
    await imp.setInputFiles('#svFile', { name: 'junk.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
    await imp.waitForFunction(() => /not a Liberty/.test(document.getElementById('svMsg').textContent), null, { timeout: 30000 });
    check(await imp.evaluate(() => SAVE.wins === 2), 'a file that is not a save is refused and changes nothing');
    await imp.click('#svReset'); await imp.click('#svReset');
    await imp.waitForFunction(() => SAVE.wins === 0, null, { timeout: 30000 });
    check(await imp.evaluate(() => SAVE.level === 1 && SAVE.samples.c === 0 && G.state === 'menu'), 'reset progress needs two clicks and wipes the save');
    check(await imp.waitForSelector('#diffPick[open]', { timeout: 30000 }).then(() => true, () => false), 'a reset asks for the difficulty again');
    await imp.close(); await page.close();
  }

  console.log('Modifiers and Daily Op');
  {
    const page = await open({ level: 4, best: 4, difficulty: 1, tutDone: true, mods: ['frenzy', 'glass'] });
    await deploy(page);
    const r = await page.evaluate(() => ({ speed: G.diff.speed, dmg: G.diff.dmg, pay: G.modPay, mods: G.mods.length, base: DIFFS[1].dmg }));
    check(r.speed === 1 && r.dmg === r.base && r.pay === 0 && r.mods === 0, 'modifiers left in an old save no longer apply (' + JSON.stringify(r) + ')');
    await page.close();
  }
  {
    const page = await open({ level: 4, best: 4, tutDone: true, daily: { '2026-01-01': { score: 5, win: true, kills: 1, time: 9 } } });
    const d = await page.evaluate(() => ({ btn: !!document.getElementById('dailyBtn'), daily: G.daily, order: !!document.querySelector('.mo-card') }));
    check(!d.btn && !d.daily && !d.order, 'the Daily Op and Major Orders are gone from the briefing (' + JSON.stringify(d) + ')');
    await page.close();
  }

  // ===== Sector war map (10b-warmap.js) =====
  console.log('Sector war map');
  {
    const page = await open({ level: 3, best: 3, wins: 2, tutDone: true, lib: 0, sector: 1 });
    const r = await page.evaluate(() => {
      setBriefTab('war');
      const cv = document.getElementById('warMap'), o = { tab: !!cv && cv.offsetParent !== null && cv.clientHeight > 100 };
      const P = warPlanets(1), w = warState(), open = P.filter(pl => warStateOf(w, P, pl.i) === 'contested' && pl.level !== SAVE.level)[0];
      o.panel = document.getElementById('shipTerm').offsetHeight;
      setBriefTab('mission'); o.same = document.getElementById('shipTerm').offsetHeight === o.panel;
      o.picked = open ? (warPick(open.level), SAVE.level === open.level) : true;
      return o;
    });
    check(r.tab && r.same, 'the War map tab draws its map and keeps the briefing height');
    check(r.picked, 'picking an open planet sets the mission');
    await deploy(page);
    await page.evaluate(() => { __g.god(); G.result = 'win'; endMission(); });
    const e = await page.evaluate(() => ({ res: !!document.getElementById('warFill'), gain: G.warRes && G.warRes.gain, lib: SAVE.lib }));
    check(e.res && e.gain === 100 && e.lib > 0, 'one win liberates the planet and shows it on the results (' + JSON.stringify(e) + ')');
    await page.close();
  }
  {
    // the last planet of each front is a boss world: killing its colossus is the main objective
    const page = await open({ level: 11, best: 11, wins: 10, tutDone: true, sector: 1, war: { v: 2, s: 1, p: [100, 100, 100, 100, 100, 0, 0, 0, 0, 0, 0, 0], n: 5 } });
    const b = await page.evaluate(() => ({ lvl: SAVE.level, main: G.world.main, colo: G.world.colo && G.world.colo.kind, boss: !!(G.world.colo && G.world.colo.boss), brief: /Final boss/.test(document.getElementById('tBody').innerText + document.getElementById('termLegacy')?.innerText) }));
    check(b.lvl === 11 && b.main === 'boss' && b.colo === 'worm' && b.boss, 'the Swarm front ends on a Diapason boss world (' + JSON.stringify(b) + ')');
    await deploy(page);
    const f = await page.evaluate(() => { const o = { n: G.colossi.length, card: /KILL THE DIAPASON/.test(document.getElementById('objectives').innerText) }; coloDown(G.colossi[0], 1, 0); checkObjectives(); o.done = mainDone() && G.phase === 'exfil'; __g.god(); G.result = 'win'; endMission(); o.path = G.warRes && G.warRes.pathDone; o.next = SAVE.level; return o; });
    check(f.n === 1 && f.card && f.done && f.path && f.next === 2, 'killing the boss finishes the front and sends you to the other one (' + JSON.stringify(f) + ')');
    await page.close();
  }

  // ---- Day/night and weather (08b-daynight) ----
  console.log('Night, weather and the Lantern Flare (high and low graphics)');
  {
    const lvl = await (async () => { const pg = await open({ level: 1, tutDone: true }); const l = await pg.evaluate(() => { for (let l = 2; l < 300; l++) { const e = envFor(l, PALETTES[(l - 1) % PALETTES.length].weather); if (e.tod === 'night' && e.weather === 'blizzard') return l; } return 0; }); await pg.close(); return l; })();
    const page = await open({ level: lvl, best: lvl, sector: Math.floor((lvl - 1) / 12) + 1, tutDone: true, loadout: ['flare', 'strafe', 'sentry', 'mg', 'resupply'] }); // the campaign sector that holds that planet
    await deploy(page);
    const r = await page.evaluate(async () => {
      __g.god(); G.hz = null; const p = G.player, o = {};
      o.card = /NIGHT/.test(document.getElementById('objectives').textContent);
      CM.ready = null; openMenu(); for (const k of CALLIN_BY_ID.flare.code) menuArrow(k); o.ready = CM.ready && CM.ready.id === 'flare'; closeMenu(); CM.ready = null;
      launchFlare(p.x + 100, p.y); await new Promise(res => setTimeout(res, 2500)); o.lit = FLARES.length === 1 && flareLit(p.x + 100, p.y) > 0;
      SAVE.gfx = 'low'; await new Promise(res => setTimeout(res, 800)); SAVE.gfx = 'high';
      return o;
    });
    check(r.card, 'the HUD shows the time-of-day card');
    check(r.ready, 'the Lantern Flare code readies a beacon');
    check(r.lit, 'a flare climbs, pops and lights the ground; low graphics draws without errors');
    await page.close();
  }
  console.log('The Coda (third faction, high and low graphics)');
  {
    const page = await open({ level: 6, best: 6, tutDone: true });
    const b = await page.evaluate(() => { CODA_ON = true; window.__faction = 'coda'; startMission(SAVE.level); showStart(); const t = document.body.textContent; return { chip: /ENEMY: THE CODA/i.test(t), spires: /Spire/.test(t) }; });
    check(b.chip && b.spires, 'the briefing names the Coda and their spires');
    await deploy(page);
    const r = await page.evaluate(async () => {
      __g.god(); G.hz = null; const p = G.player, o = {};
      o.hud = /CODA/.test(document.getElementById('mission').textContent);
      for (let i = 0; i < 10; i++) { const a = spawnAlien(CODA_TYPES[i % 5], p.x + Math.cos(i) * 300, p.y + Math.sin(i) * 300, true, true); if (a) a.emerge = 0; }
      startBreach(p.x + 400, p.y + 100, 10);
      await new Promise(res => setTimeout(res, 2500)); SAVE.gfx = 'low'; await new Promise(res => setTimeout(res, 800)); SAVE.gfx = 'high';
      o.units = G.aliens.some(a => a.d.coda) && G.aliens.every(a => a.d.coda || a.colo); o.spires = G.world.nests.every(n => n.spire);
      return o;
    });
    check(r.hud && r.units && r.spires, 'a Coda firefight with a rift draws without errors on high and low graphics');
    await page.evaluate(() => { window.__faction = null; CODA_ON = false; });
    await page.close();
  }
  console.log('Colossi (high and low graphics)');
  {
    const page = await open({ level: 7, best: 7, tutDone: true });
    await page.evaluate(() => { window.__faction = 'bugs'; window.__colossus = 'off'; });
    await deploy(page);
    const r = await page.evaluate(async () => {
      __g.god(); const p = G.player, o = {};
      const W = __g.spawnColossus('worm', p.x + 300, p.y), F = __g.spawnColossus('foundry', p.x - 350, p.y); F.dropT = 1;
      await new Promise(res => setTimeout(res, 3000)); SAVE.gfx = 'low'; await new Promise(res => setTimeout(res, 1500)); SAVE.gfx = 'high';
      o.awake = W.awake && F.awake && !!coloEngaged(); o.moved = W.state !== 'idle';
      explode(F.x, F.y, 120, 3000); o.hurt = F.hp < F.max;
      window.__colossus = null;
      return o;
    });
    check(r.awake && r.moved && r.hurt, 'a worm and a walking factory fight, take blast damage and draw without errors on high and low graphics');
    await page.close();
  }
  console.log('Phone');
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push('phone page error: ' + e.message));
    await page.goto(URL_GAME); await sleep(800);
    check(await page.evaluate(() => { const o = document.getElementById('pcOnly'); return !!o && getComputedStyle(o).display !== 'none'; }), 'a touch-only device sees the keyboard-and-mouse note');
    await ctx.close();
  }
} catch (e) {
  failures.push('crashed: ' + (e && e.message || e));
  console.log('  FAIL crashed: ' + (e && e.stack || e));
}

await browser.close(); server.close();
for (const e of new Set(errors)) { console.log('  FAIL ' + e); failures.push(e); }
console.log(failures.length ? `\n${failures.length} problem(s).` : '\nAll good.');
process.exit(failures.length ? 1 : 0);
