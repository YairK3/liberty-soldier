// Contact sheet for the menu art kit (js/10d-menu-art.js): every stratagem icon, module and booster glyph, UI glyph,
// the emblem, every weapon render (card, stage, locked) and a frame of each preview scene, laid out on one page.
//
//   node tools/menu-art/sheet.mjs [out.png] [--part=icons|weapons|previews|all] [--width=1600]
//     previews only: [--only=strafe,module:hangar,weapon:rifle] [--frames=0.2,0.5,0.8] (fractions of each loop; default = the hero frame)
//                    [--pv=316x150] (canvas size in CSS px; the ship screen uses 620x240)
//
// It serves the repository on a free port, loads the game page (painted assets are skipped, they aren't needed here),
// waits for the art kit, builds the sheet over the page and takes a full-page screenshot. Exits 1 on a page error or when
// any id renders empty.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const opt = k => (args.find(a => a.startsWith('--' + k + '=')) || '').split('=')[1];
const OUT = resolve(args.find(a => !a.startsWith('--')) || join(ROOT, 'docs', 'menu-art', 'contact-sheet.png'));
const PART = opt('part') || 'all', WIDTH = +(opt('width') || 1600), SCALE = +(opt('scale') || 1);
const ONLY = (opt('only') || '').split(',').filter(Boolean), FRAMES = (opt('frames') || '').split(',').filter(Boolean).map(Number);
const [PVW, PVH] = (opt('pv') || '316x150').split('x').map(Number);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.jpg': 'image/jpeg' };

const server = createServer(async (req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  if (p.includes('..')) { res.writeHead(403).end(); return; }
  if (p === '' || p.endsWith('/')) p += 'index.html';
  try { const body = await readFile(join(ROOT, p)); res.writeHead(200, { 'content-type': TYPES[extname(p)] || 'application/octet-stream' }).end(body); }
  catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: WIDTH, height: 900 }, deviceScaleFactor: SCALE });
const errors = [];
page.on('pageerror', e => errors.push('page error: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push('console: ' + m.text()); });
await page.route('**/assets/painted/**', r => r.abort());
await page.route('**/sounds/**', r => r.abort());
await page.addInitScript(() => localStorage.setItem('liberty.guide.seen', '1'));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
await page.waitForFunction(() => window.MENU_ART && typeof window.getWeaponRender === 'function' && typeof CALLINS !== 'undefined', null, { timeout: 60000 });
await page.waitForTimeout(300);

const report = await page.evaluate(async ([PART, ONLY, FRAMES, PVW, PVH]) => {
  const A = window.MENU_ART, bad = [];
  const css = `#maSheet{position:fixed;inset:0;z-index:99999;overflow:auto;background:#0a0d11;color:#e8edf3;font:600 13px/1.25 'Barlow Condensed',sans-serif;padding:22px 26px}
    #maSheet h2{font:700 20px 'Barlow Condensed';letter-spacing:.08em;margin:18px 0 10px;color:#f5b82e;border-bottom:1px solid rgba(148,163,184,.18);padding-bottom:6px}
    #maSheet .row{display:flex;flex-wrap:wrap;gap:10px}
    #maSheet .cell{width:132px;background:rgba(24,29,38,.75);border:1px solid rgba(148,163,184,.18);padding:8px 6px;display:flex;flex-direction:column;align-items:center;gap:6px}
    #maSheet .cell .ics{display:flex;align-items:center;gap:8px}
    #maSheet .cell small{font-size:11px;color:#8892b0;text-transform:uppercase;letter-spacing:.06em;text-align:center}
    #maSheet .w{width:236px} #maSheet .w .card{width:220px;height:124px;background:radial-gradient(ellipse at 50% 55%,#2a3340,#10141a 70%);display:flex}
    #maSheet .w .card svg{width:100%;height:100%}
    #maSheet .st{width:476px} #maSheet .st .stage{width:460px;height:230px;background:radial-gradient(ellipse at 50% 40%,#27303c,#0b0e12 72%);display:flex}
    #maSheet .st .stage svg{width:100%;height:100%}
    #maSheet .pv{width:${PVW + 14}px} #maSheet canvas{width:${PVW}px;height:${PVH}px;display:block;background:#000}
    #maSheet .gl{display:flex;gap:14px;align-items:center;font-size:12px;color:#8892b0}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const root = document.createElement('div'); root.id = 'maSheet'; document.body.appendChild(root);
  const sec = (t, html) => { root.insertAdjacentHTML('beforeend', '<h2>' + t + '</h2><div class="row">' + html + '</div>'); };
  const empty = (id, s) => { if (!s || !/<(path|rect|circle|ellipse|polygon|g)\b/.test(s)) bad.push(id); return s; };
  if (PART === 'all' || PART === 'icons') {
    root.insertAdjacentHTML('beforeend', '<div class="gl">' + getEmblem({ size: 56 }) + '<span style="color:#fff">' + getEmblem({ size: 28 }) + '</span> <b style="font-size:26px;color:#fff;letter-spacing:.08em">SHIP MANAGEMENT</b>' +
      A.glyphIds().map(g => '<span style="color:#e2e8f0">' + empty('glyph ' + g, getUiGlyph(g, { size: 22 })) + ' ' + g + '</span>').join('') + '</div>' +
      '<div class="gl" style="margin-top:8px">' + arrowGlyphs('DURRU') + arrowGlyphs('RDLUU', { typed: 2 }) + '</div>');
    sec('STRATAGEMS (' + A.stratagemIds().length + ')', A.stratagemIds().map(id => { const f = stratagemFamily(id);
      return '<div class="cell"><div class="ics">' + empty(id, getStratagemIcon(id, { size: 56 })) + getStratagemIcon(id, { size: 28, tile: true }) + '</div><small>' + (CALLIN_BY_ID[id] ? CALLIN_BY_ID[id].name : id) + '<br>' + f.label + '</small></div>'; }).join(''));
    sec('SHIP MODULES', A.moduleIds().map(id => '<div class="cell"><div class="ics">' + empty(id, getModuleIcon(id, { size: 56 })) + getModuleIcon(id, { size: 28, tile: true }) + '</div><small>' + id + '</small></div>').join(''));
    sec('BOOSTERS', A.boosterIds().map(id => '<div class="cell"><div class="ics">' + empty(id, getBoosterIcon(id, { size: 56 })) + getBoosterIcon(id, { size: 28, tile: true }) + '</div><small>' + id + '</small></div>').join(''));
  }
  if (PART === 'all' || PART === 'weapons') {
    const ids = A.weaponIds();
    sec('WEAPON RENDERS: CARD (' + ids.length + ')', ids.map(id => '<div class="cell w"><div class="card">' + empty(id, getWeaponRender(id, { size: 'card', att: [] })) + '</div><small>' + ((WEAPONS[id] || THROWABLES[id] || MELEE[id] || {}).name || id) + '</small></div>').join(''));
    sec('LOCKED', ids.slice(0, 8).map(id => '<div class="cell w"><div class="card">' + getWeaponRender(id, { size: 'card', locked: true }) + '</div><small>' + id + ' locked</small></div>').join(''));
    sec('STAGE', ids.map(id => '<div class="cell st"><div class="stage">' + getWeaponRender(id, { size: 'stage', att: [] }) + '</div><small>' + id + '</small></div>').join(''));
    const fits = [['rifle', ['scope', 'hush', 'drum', 'grip']], ['rifle', ['reflex', 'brake', 'quick', 'lantern']], ['smg', ['reflex', 'hider', 'drum', 'grip']], ['dmr', ['scope', 'hush', 'quick', 'lantern']], ['shotgun', ['reflex', 'brake', 'drum', 'grip']]];
    sec('ATTACHMENTS', fits.map(([id, a]) => '<div class="cell st"><div class="stage">' + getWeaponRender(id, { size: 'stage', att: a }) + '</div><small>' + id + ': ' + a.join(', ') + '</small></div>').join(''));
  }
  if (PART === 'all' || PART === 'previews') {
    let list = [...A.stratagemIds().map(id => ['stratagem', id]), ...A.moduleIds().map(id => ['module', id]), ...(ONLY.length ? A.weaponIds() : A.weaponIds().slice(0, 6)).map(id => ['weapon', id])];
    if (ONLY.length) list = list.filter(([k, id]) => ONLY.includes(id) && k === 'stratagem' || ONLY.includes(k + ':' + id));
    const fr = FRAMES.length ? FRAMES : [null], cells = [];
    for (const [k, id] of list) for (const f of fr) cells.push([k, id, f]);
    sec('PREVIEW SCENES (' + list.length + (FRAMES.length ? ' × ' + FRAMES.length + ' frames' : '') + ')', cells.map(([k, id, f], i) => '<div class="cell pv"><canvas id="pv' + i + '"></canvas><small>' + k + ': ' + id + (f != null ? ' @ ' + f : '') + '</small></div>').join(''));
    window.__pv = cells.map(([k, id], i) => startPreview(document.getElementById('pv' + i), { kind: k, id }));
    await new Promise(r => setTimeout(r, 2600));
    window.__pv.forEach((h, i) => { const f = cells[i][2]; if (h.freeze) h.freeze(f != null && h.sc ? f * h.sc.P : undefined); });
  }
  await document.fonts.ready;
  root.style.position = 'static'; document.body.style.overflow = 'visible';
  for (const el of [...document.body.children]) if (el !== root && el.tagName !== 'SCRIPT' && el.tagName !== 'STYLE') el.style.display = 'none';
  return { bad, h: root.scrollHeight };
}, [PART, ONLY, FRAMES, PVW, PVH]);
await page.setViewportSize({ width: WIDTH, height: Math.min(16000, report.h + 50) });
await page.waitForTimeout(200);
await mkdir(dirname(OUT), { recursive: true });
await page.screenshot({ path: OUT, fullPage: true });
console.log('wrote', OUT, report.h + 'px tall');
if (report.bad.length) console.log('EMPTY:', report.bad.join(', '));
if (errors.length) console.log(errors.join('\n'));
await browser.close(); server.close();
process.exit(report.bad.length || errors.length ? 1 : 0);
