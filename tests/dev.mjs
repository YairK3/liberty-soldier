// ?dev unlocks everything on its own copy of the save and never writes the real one. node tests/dev.mjs [shots-dir]
import assert from 'node:assert/strict';
import { game } from './harness.mjs';

const real = JSON.stringify({ level: 2, best: 2, wins: 1, samples: { c: 3, r: 0 }, tutDone: true, difficulty: 1 });
const shots = process.argv[2];
const t = await game({ viewport: { width: 1440, height: 900 }, init: `if (!localStorage.getItem('hive_drop_v1')) localStorage.setItem('hive_drop_v1', '${real}')` });
const shot = async (page, name) => { if (shots) await page.screenshot({ path: `${shots}/${name}.png` }); };
try {
  assert.equal(await t.page.evaluate(() => DEV), false);
  assert.equal(await t.page.evaluate(() => SAVE.best), 2);
  await t.page.close();
  const p = await t.open('?dev');
  const r = await p.evaluate(() => {
    const ok = [5, 11, 12].map(n => warPick(n));
    return { dev: DEV, ok, locked: Object.keys(UNLOCK_COST).filter(id => !isUnlocked(id)), mods: SHIP_MODULES.filter(m => moduleLvl(m.id) < m.tiers.length).length,
      wpn: PRIMARIES.filter(id => wpnLevel(id) < ATT_XP.length), trims: Object.keys(SUIT_TRIMS).filter(k => !trimAllowed(SAVE, k)), best: SAVE.best };
  });
  assert.deepEqual(r, { dev: true, ok: [true, true, true], locked: [], mods: 0, wpn: [], trims: [], best: 12 });
  await p.evaluate(() => { document.getElementById('diffPick')?.remove(); warPick(5); startMission(5); showStart(true); });
  await p.waitForTimeout(1500);
  await shot(p, 'dev-mission5');
  await p.evaluate(() => setBriefTab('war'));
  await p.waitForTimeout(800);
  await shot(p, 'dev-warmap');
  await p.evaluate(() => TERM.go('weaponry'));
  await p.waitForTimeout(1500);
  await shot(p, 'dev-weaponry');
  await p.evaluate(() => saveGame());
  assert.equal(await p.evaluate(() => localStorage.getItem('hive_drop_v1')), real, 'the real save must not change');
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('hive_drop_v1_dev')).level), 5);
  await p.close();
  const d = await t.open('?view=25d&dev');
  assert.equal(await d.evaluate(() => DEV && is25d() && SAVE.level === 5), true);
  await d.evaluate(() => { deploy(); });
  await d.waitForTimeout(9000);
  await shot(d, 'dev-25d-mission5');
  console.log('dev mode ok');
} finally { await t.close(); }
