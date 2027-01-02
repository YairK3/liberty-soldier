// First-time guidance, played with real key presses: first launch -> training -> mission 1, menu pointers.
//   node tests/guide.mjs [pictures-dir]
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { game } from './harness.mjs';
const dir = process.argv[2]; if (dir) await mkdir(dir, { recursive: true });
const fx = await game({ freeze: true, seed: 47 });
const shot = async (page, name) => { if (dir) { await page.evaluate(() => { updateHUD(1 / 60); draw(1 / 60); }); await writeFile(dir + '/' + name + '.jpg', await page.screenshot({ type: 'jpeg', quality: 85, timeout: 120000 })); } };
const step = (page, n) => page.evaluate(n => { for (let i = 0; i < n && G.state === 'play'; i++) { simulationStep(); camFollow(1 / 60); } updateHUD(1 / 60); return G.tut ? TUT_STEPS[G.tut.i].id : 'none'; }, n);
const aim = async (page, fn) => { const q = await page.evaluate(f => { const a = (0, eval)('(' + f + ')')(); return a && { x: w2sx(a.x), y: w2sy(a.y, groundZ(a.x, a.y)) }; }, fn.toString()); if (q) await page.mouse.move(q.x, q.y); return q; };
const until = async (page, id, act, max = 40) => { for (let i = 0; i < max; i++) { if (await step(page, 1) !== id) return true; await act(i); } return false; };

async function train(page, view) {
  const k = page.keyboard;
  assert.ok(await page.isVisible('#diffPick'), view + ': a first launch asks one question');
  await k.press('Enter');
  assert.equal(await page.evaluate(() => [G.state, !!G.tut, SAVE.diffSet, !!document.querySelector('dialog[open]')].join()), 'play,true,true,false', view + ': Enter drops you into the training');
  await page.evaluate(async () => { for (let i = 0; i < 400 && typeof dropWaiting === 'function' && dropWaiting(G.world, 0.05); i++) await new Promise(r => setTimeout(r, 50)); });
  for (let i = 0; i < 20 && await page.evaluate(() => G.player.dropT > 0 || !!G.intro); i++) await step(page, 30);
  assert.equal(await step(page, 30), 'move');
  const words = await page.evaluate(() => { // one short line per thing to do: no titles, notes or pages
    const q = G.tut, keep = { i: q.i, got: q.got, crate: q.crate }, out = [], el = document.createElement('div');
    TUT_STEPS.forEach((s, i) => s.parts.forEach((_, j) => { q.i = i; q.got = s.parts.map((_, k) => k < j); el.innerHTML = tutHtml(); const l = el.querySelector('.tut-l'); l.querySelectorAll('kbd, .code').forEach(e => e.remove()); out.push(l.textContent.replace('+', '').trim()); }));
    Object.assign(q, keep); return out;
  });
  assert.ok(words.length >= 12 && words.every(t => t && t.split(/\s+/).length <= 4), view + ': short lines only: ' + words.join(' | '));
  await k.down('d'); await k.down('Shift'); await step(page, 70); await k.up('Shift'); await step(page, 5); await k.press('c'); await k.up('d');
  assert.ok(await until(page, 'move', () => step(page, 15)), view + ': move');
  assert.ok(await until(page, 'shoot', async i => {
    if (await page.evaluate(() => G.tut.got[0])) { if (!(i % 3)) await k.press('r'); await step(page, 30); return; }
    await aim(page, () => G.tut.targets.find(a => a.hp > 0)); await step(page, 6); await page.mouse.down(); await step(page, 40); await page.mouse.up();
  }), view + ': shoot');
  assert.ok(await until(page, 'nade', async () => { await aim(page, () => G.tut.hole); await step(page, 6); await k.press('g'); await step(page, 130); }), view + ': a grenade seals the practice hole');
  await shot(page, view + '-strat');
  assert.ok(await until(page, 'strat', async () => {
    await k.down(' '); await step(page, 3);
    for (const c of await page.evaluate(() => CALLIN_BY_ID.precision.code)) { await k.press({ U: 'ArrowUp', D: 'ArrowDown', L: 'ArrowLeft', R: 'ArrowRight' }[c]); await step(page, 3); }
    await k.up(' '); await aim(page, () => G.tut.mark); await step(page, 6); await page.mouse.down(); await step(page, 3); await page.mouse.up(); await step(page, 200);
  }), view + ': stratagem');
  await k.press('f'); await step(page, 20);
  await shot(page, view + '-marker');
  assert.ok(await until(page, 'patch', async () => { // walk to the crate
    const d = await page.evaluate(() => ({ x: G.tut.crate.x - G.player.x, y: G.tut.crate.y - G.player.y })), hold = [];
    if (Math.abs(d.x) > 14) hold.push(d.x > 0 ? 'd' : 'a'); if (Math.abs(d.y) > 14) hold.push(d.y > 0 ? 's' : 'w');
    for (const q of hold) await k.down(q); await step(page, 12); for (const q of hold) await k.up(q); await k.press('e');
  }, 60), view + ': stim, marker and crate');
  assert.ok(await until(page, 'melee', async () => {
    const d = await page.evaluate(() => { const a = G.tut.targets[0]; return a ? { x: a.x - G.player.x, y: a.y - G.player.y } : { x: 0, y: 0 }; }), hold = [];
    if (Math.abs(d.x) > 10) hold.push(d.x > 0 ? 'd' : 'a'); if (Math.abs(d.y) > 10) hold.push(d.y > 0 ? 's' : 'w');
    await aim(page, () => G.tut.targets[0]); for (const q of hold) await k.down(q); await step(page, 12); for (const q of hold) await k.up(q);
    if (Math.hypot(d.x, d.y) < 46) await k.press('v');
  }, 80), view + ': melee');
  await shot(page, view + '-map');
  await k.down('Tab'); assert.equal(await step(page, 40), 'map', view + ': the map stays up while Tab is held'); await k.up('Tab');
  assert.equal(await step(page, 45), 'none', view + ': the map is the last step, then the mission starts');
  const o = await page.evaluate(() => ({ s: G.state, k: G.kills, c: G.clock < 1, d: SAVE.tutDone, n: !G.world.nests.some(n => n.tut || n.dead) }));
  assert.deepEqual(o, { s: 'play', k: 0, c: true, d: true, n: true }, view + ': a fresh mission, nothing left over from practice');
}

try {
  for (const [view, q] of process.env.ONLY ? [[process.env.ONLY, process.env.ONLY === 'top' ? '?view=top' : '?view=25d&canvas2d']] : [['top', '?view=top'], ['25d', '?view=25d&canvas2d']]) {
    const page = await fx.open(q); await page.evaluate(() => { localStorage.clear(); }); await page.reload();
    await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 90000 });
    await train(page, view); console.log('Training played through, ' + view);
    if (view === 'top') {
      // pointers in the ship's terminals: after the first win, once each, never for a veteran
      const m = await page.evaluate(() => {
        const o = {}; G.state = 'menu'; document.getElementById('hud').classList.add('hidden'); Object.assign(SAVE, { wins: 1, best: 3, level: 3, samples: { c: 9, r: 1 } }); warState().p[0] = 100; startMission(3); G.state = 'menu'; showStart(); setBriefTab('mission');
        const id = () => CO.cur && CO.cur.id, inView = () => { const r = document.getElementById('coach').getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; };
        o.a = id(); o.av = inView(); document.querySelector('#coach [data-cok]').click(); o.b = id(); document.querySelector('#coach [data-cgo]').click(); o.tab = TERM.id; o.c = id(); o.cv = inView();
        for (const t of ['loadout', 'weaponry', 'war']) { document.querySelector('#coach [data-cok]')?.click(); setBriefTab(t); o[t] = id(); o[t + 'v'] = !!CO.cur && inView(); }
        document.querySelector('#coach [data-cok]')?.click(); setBriefTab('mission'); o.none = !CO.cur;
        replaceSave({ level: 6, best: 6, wins: 5, tutDone: true, loadout: DEFAULT_LOADOUT.slice() }); setBriefTab('ship'); setBriefTab('war'); o.vet = !CO.cur && SAVE.hints.vet === 6;
        return o;
      });
      assert.deepEqual([m.a, m.b, m.tab, m.c, m.loadout, m.weaponry, m.war], ['m-won', 'm-bank', 'ship', 'm-ship', 'm-squad', 'm-armory', 'm-war']);
      assert.ok(m.av && m.cv && m.loadoutv && m.weaponryv && m.warv, 'pointers stay on screen ' + JSON.stringify(m)); assert.ok(m.none && m.vet, 'once each, and not for veterans');
      console.log('Menu pointers');
    }
    else { // practice can't kill you, targets come back when you wander off, and a skip starts a clean mission
      const r = await page.evaluate(() => {
        const o = {}, run = n => { for (let i = 0; i < n; i++) simulationStep(); };
        G.state = 'menu'; G.wantTut = true; deploy(); G.intro = null; G.player.dropT = 0; run(60); killPlayer(); o.alive = !G.player.dead && G.clock === 0;
        tutGo(1); run(5); const a = G.tut.targets[0]; a.x += 2000; for (const q of G.tut.targets.slice(1)) q.hp = 0; run(5); o.back = G.tut.targets.length === 3 && G.tut.targets.every(q => q.hp > 0 && Math.hypot(q.x - G.player.x, q.y - G.player.y) < 400);
        G.kills = 6; G.uses.walker = 2; G.cd.sentry = 60; G.strikes.push({ t: 3 });
        o.steps = 0; while (G.tut && o.steps < 20) { o.steps++; input.onDown('Enter', {}); simulationStep(); }
        o.skip = !G.tut && G.kills === 0 && !G.uses.walker && !G.cd.sentry && !G.strikes.length && G.state === 'play' && SAVE.tutDone;
        return o;
      });
      assert.deepEqual(r, { alive: true, back: true, steps: 6, skip: true }); console.log('Practice is safe, targets come back, Enter skips through, and the mission starts clean');
    }
    await page.close();
  }
} catch (e) { console.log(e.stack.slice(0, 1500)); process.exitCode = 1; } finally { await fx.close(); }
if (!process.exitCode) console.log('All good.');
