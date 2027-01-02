// Stills of the menus and the in-mission HUD: node tools/shots/ui.mjs <out-dir> [scene,...] [w=1440] [h=900] [view=25d|top] [new=1] [level=n] [file=scenes.js]
// Menu scenes: mission, loadout, armory, ship, settings, each also as <screen>.<tab> (armory.melee); pause, win, loss. Mission scenes: hud, fight, strat, extract. Left out = all of them, every tab too.
// Old names still work: prep and war = mission, squad = loadout, weaponry = armory, controls = settings.controls.
// new=1 starts from an empty save (first launch). Scenes run in one page, in order. file= adds scenes: module.exports-style object { name: async page => {} } as default export.
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { game } from '../../tests/harness.mjs';
const args = process.argv.slice(2), opt = (k, d) => { const a = args.find(s => s.startsWith(k + '=')); return a ? a.slice(k.length + 1) : d; }, plain = args.filter(a => !a.includes('='));
const out = plain[0] || '/tmp/ui', fresh = +opt('new', 0), level = +opt('level', 5);
const save = { level, best: level, wins: 9, kills: 2400, deaths: 14, diffSet: true, tutDone: true, difficulty: 1, samples: { c: 38, r: 9 }, xp: 5200, unlocked: ['gas', 'arc'], medals: { 1: 3, 2: 2, 3: 1 } };
const MENUS = ['mission', 'loadout', 'armory', 'ship', 'settings'], ALIAS = { prep: 'mission', war: 'mission', squad: 'loadout', weaponry: 'armory', controls: 'settings.controls' };
const menu = (t, tab) => page => page.evaluate(([t, tab]) => {
  if (G.state !== 'menu') { document.querySelectorAll('dialog').forEach(d => d.close()); G.state = 'menu'; $('hud').classList.add('hidden'); startMission(SAVE.level); }
  G.briefTab = t; showStart(); setBriefTab(t); if (tab) TERM.go(TERM.id, tab, true); if (tab && TERM.tabId !== tab) throw Error(t + ' has no tab ' + tab);
}, [t, tab]);
const sceneOf = name => { if (SCENES[name]) return SCENES[name]; const [t, tab] = (ALIAS[name] || name).split('.'); if (!MENUS.includes(t)) throw Error('no such scene'); return menu(t, tab); };
// step the simulation; the drop's art must be in first
const mission = (page, n, steps = 200, fn = '') => page.evaluate(async ({ n, steps, fn }) => {
  document.querySelectorAll('dialog').forEach(d => d.close()); SAVE.level = n; startMission(n); G.wantTut = false; deploy(); document.querySelectorAll('#diffPick').forEach(e => e.remove());
  for (let i = 0; i < 300 && typeof dropWaiting === 'function' && dropWaiting(G.world, 0.05); i++) await new Promise(r => setTimeout(r, 50));
  for (let i = 0; i < steps; i++) simulationStep();
  G.intro = null; G.player.dropT = 0; for (let i = 0; i < 30; i++) { simulationStep(); camFollow(1 / 60); }
  if (fn) (0, eval)('(' + fn + ')')();
  mouse.sx = VW * 0.6; mouse.sy = VH * 0.42;
  for (let i = 0; i < 20 && G.state === 'play'; i++) { simulationStep(); camFollow(1 / 60); G.player.dead || (G.player.hp = Math.max(G.player.hp, 1)); }
  for (let i = 0; i < 6; i++) { updateHUD(1 / 60); draw(1 / 60); await new Promise(r => setTimeout(r, 60)); }
}, { n, steps, fn: fn && fn.toString() });
const SCENES = {
  hud: page => mission(page, level),
  fight: page => mission(page, level, 200, () => { const p = G.player; p.hp = 30; for (let i = 0; i < 9; i++) spawnAlien(['skitter', 'hunter', 'spitter', 'brute'][i % 4], p.x + 240 * Math.cos(i * 0.7), p.y + 200 * Math.sin(i * 0.7), true); p.hp = 30; }),
  strat: page => mission(page, level, 200, () => { openMenu(); menuArrow(G.active[0].code[0]); }),
  extract: page => mission(page, level, 200, () => { __g.win(); const e = G.world.extract; __g.tp(e.x + 60, e.y + 120); startExtraction(); }),
  pause: async page => { await mission(page, level); await page.evaluate(() => pauseGame()); },
  win: async page => { await mission(page, level, 200, () => { G.kills = 143; G.shots = 900; G.hits = 610; G.carried = { c: 14, r: 2 }; G.clock = 640; __g.win(); G.result = 'win'; endMission(); }); await page.waitForTimeout(6000); await page.evaluate(() => showResult.skip && !document.querySelector('#resTerm.done') && showResult.skip()); },
  loss: async page => { await mission(page, level, 200, () => { G.kills = 61; G.shots = 500; G.hits = 200; G.carried = { c: 9, r: 0 }; G.clock = 480; G.deaths = 6; G.result = 'lose'; endMission(); }); await page.waitForTimeout(6000); await page.evaluate(() => showResult.skip && !document.querySelector('#resTerm.done') && showResult.skip()); },
};
if (opt('file')) Object.assign(SCENES, (await import(pathToFileURL(resolve(opt('file'))).href)).default(mission, menu));
await mkdir(out, { recursive: true });
const fx = await game({ freeze: true, seed: 47, viewport: { width: +opt('w', 1440), height: +opt('h', 900) },
  init: fresh ? undefined : `if (!localStorage.getItem('hive_drop_v1')) { localStorage.setItem('hive_drop_v1', ${JSON.stringify(JSON.stringify(save))}); localStorage.setItem('liberty.guide.seen', '1'); }` });
let page = fx.page;
if (opt('view', '25d') === '25d') { await page.close(); page = await fx.open('?view=25d&' + (+opt('gl', 0) ? 'webgl' : 'canvas2d')); }
if (fresh) { await page.waitForTimeout(800); await writeFile(join(out, 'first.jpg'), await page.screenshot({ type: 'jpeg', quality: 88 })); }
const tabs = await page.evaluate(ids => ids.flatMap(t => { const k = TERM.ALIAS[t], d = TERM.defs[k ? k[0] : t], l = d && (typeof d.tabs === 'function' ? d.tabs() : d.tabs) || []; return l.length > 1 ? l.map(x => t + '.' + x[0]) : [t]; }), MENUS);
for (const name of (plain[1] || (fresh ? '' : [...tabs, ...Object.keys(SCENES)].join(','))).split(',').filter(Boolean)) {
  try { await sceneOf(name)(page); await page.waitForTimeout(900); await writeFile(join(out, name + '.jpg'), await page.screenshot({ type: 'jpeg', quality: 88, timeout: 180000 })); console.log(name); }
  catch (e) { console.log(name, 'FAILED', e.message.slice(0, 400)); }
}
await fx.close();
