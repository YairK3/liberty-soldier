// Boots the game in headless Chromium for the boss tools: serves a checkout, opens a page on a boss mission's save and hands the clock over
// (the game's own loop stops once window.__manual is set; simulationStep() then advances 1/60 s). Used by sim.mjs and tests/bosses.mjs.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
export const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = join(HERE, '..', '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ogg': 'audio/ogg', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };

/* what the player brings: starter = a fresh save's kit, late = a well upgraded one */
export const LOADS = {
  starter: { primary: 'rifle', sidearm: 'pistol', loadout: ['strafe', 'precision', 'sentry', 'mg', 'resupply'] },
  rockets: { primary: 'dmr', sidearm: 'revolver', loadout: ['rocket', 'precision', 'rsentry', 'supplypack', 'resupply'] },
  strikes: { primary: 'dmr', sidearm: 'revolver', loadout: ['precision', 'heavy', 'barrage', 'strafe', 'resupply'] },
  mg:      { primary: 'smg', sidearm: 'revolver', loadout: ['mg', 'strafe', 'shieldpack', 'sentry', 'resupply'] },
  late:    { primary: 'dmr', sidearm: 'revolver', armour: 'bulwark', loadout: ['kestrel', 'lance', 'heavy', 'shieldpack', 'resupply'], ship: { cannons: 2, targeting: 2, hangar: 2, armory: 2, engineering: 2, hellpod: 2, medical: 1, logistics: 1 } },
};

export async function boot(root = ROOT) {
  const { chromium } = require('playwright');
  const server = createServer(async (req, res) => {
    let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
    if (p.includes('..')) { res.writeHead(403).end(); return; }
    if (p === '' || p.endsWith('/')) p += 'index.html';
    let body; try { body = await readFile(join(root, p)); } catch { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }).end(body);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}/`, errors = [], browser = await chromium.launch();
  async function open({ view = '2d', save = {}, art = true } = {}) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', e => errors.push(view + ' page error: ' + e.message + ' ' + String(e.stack).split('\n').slice(1, 3).join(' ')));
    page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|fonts\.g/.test(m.text())) errors.push(view + ' console error: ' + m.text()); });
    // art false: no painted sheets (the simulator never draws, and loading them takes most of a minute); 'boss': only those of the bosses and their arenas
    if (art !== true) await page.route(/\.(webp|ogg)$/, r => art === 'boss' && /\/(d25|e25|worm|foundry|cantor|marshal|arena|boss|sw25-cantor|ti-marshal)[^/]*$|\/(boss|arena)\//i.test(r.request().url()) ? r.continue() : r.abort());
    await page.addInitScript(s => {
      localStorage.setItem('liberty.guide.seen', '1'); localStorage.setItem('hive_drop_v1', JSON.stringify(s));
      const raf = window.requestAnimationFrame.bind(window);
      window.requestAnimationFrame = cb => window.__manual && (cb.name === 'nextFrame' || cb.name === 'frame') ? 0 : raf(cb);
    }, Object.assign({ level: 11, best: 12, wins: 10, tutDone: true, diffSet: true, difficulty: 1 }, save));
    await page.goto(base + (view === '25d' ? '?view=25d' : '?view=top'));
    await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 120000 });
    await page.addScriptTag({ path: join(HERE, 'player.js') });
    return page;
  }
  return { open, errors, base, browser, close: async () => { await browser.close(); server.close(); } };
}
