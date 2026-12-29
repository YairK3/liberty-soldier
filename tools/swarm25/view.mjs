/* Viewer for the 2.5D Swarm (js/07q-swarm25.js, the legs and air files beside it): draws live bugs on dark ash ground from a stepped clock, headless.
   node tools/swarm25/view.mjs [key=value ...]      (cloud: NODE_PATH=/opt/node-tools/node_modules)
     types=skitter,brute | all   act=walk|turn|spin|strafe|stop|idle|bite|charge|leap|emerge|burn|hit|dead|beam   (one row per type and act)
     headings=8 (or a list in degrees: 0,45,90; 0 = right, 90 = toward the camera)   zoom=4 (px per world unit)
     frames=1 step=0.05 (seconds between stills; with frames > 1 every still is a column of the sheet, or its own file with split=1)
     speed=<units/s, default the type's own>   warm=1.3 (seconds simulated before the first still)   seed=1
     assets=dir1,dir2 (searched before assets/painted; each may hold a swarm25.json)   out=dir   name=view
     figure=1 (a soldier-sized capsule: r 11, 30 tall)   trail=1 (a dot on every foothold)   scene=1 (all bugs of `types` together, sorted by depth)
     legs=0 (old top-down leg sheet stretched along each segment, )   rig='{"skitter":{"hz":0.4}}' (rig.t25 overrides)
     glow=1 (add the glow mask on top)   gl=1 (draw with GLX instead of Canvas 2D)   check=1 (measure foot slip and bone lengths while walking, turning and strafing; no picture) */
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const o = Object.assign({ types: 'skitter', act: 'walk', headings: '8', zoom: 4, frames: 1, step: 0.05, warm: 1.3, seed: 1, out: '/tmp/swarm25-view', name: 'view' },
  Object.fromEntries(process.argv.slice(2).map(a => { const i = a.indexOf('='); return i < 0 ? [a, '1'] : [a.slice(0, i), a.slice(i + 1)]; })));
const DIRS = (o.assets ? o.assets.split(',') : []).map(d => resolve(d)), OUT = resolve(o.out);
await mkdir(OUT, { recursive: true });
const layouts = []; for (const d of DIRS) if (existsSync(join(d, 'swarm25.json'))) layouts.push(JSON.parse(await readFile(join(d, 'swarm25.json'), 'utf8')));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('console', m => { if (!/GPU stall|GL Driver|Failed to load resource/.test(m.text())) console.log('[page]', m.text()); });
page.on('pageerror', e => { console.error('[pageerror]', e.message, e.stack); process.exitCode = 1; });
await page.route('**/*', async r => {
  const p = decodeURIComponent(new URL(r.request().url()).pathname);
  if (p === '/') return r.fulfill({ contentType: 'text/html', body: '<!doctype html><body style="margin:0;background:#000"></body>' });
  const f = p.split('/').pop();
  for (const q of [...DIRS.map(d => join(d, f)), join(ROOT, p.slice(1))]) if (existsSync(q)) return r.fulfill({ body: await readFile(q), contentType: /webp$/.test(q) ? 'image/webp' : 'image/png' });
  return r.fulfill({ status: 404, body: '' });
});
await page.goto('http://swarm25.local/?view=25d');
const js = f => readFile([...DIRS.map(d => join(d, f)), join(ROOT, 'js', f)].find(existsSync) || f, 'utf8'); // a js file lying in an assets dir replaces the game's
for (const f of ['01-core.js', '02-data.js']) await page.addScriptTag({ content: await js(f) });
// what the bug code reads from the rest of the game
await page.addScriptTag({ content: `
  var ctx = null, SCALE = 1, BASE_SCALE = 1, DPR = 1, VIEW_ZOOM = 1.2, AQ = { simpleLegs: false, crowd: false }, SOL2 = { k: 1.25, files: () => [] };
  var G = { t: 0, time: 0, aliens: [], player: { x: 0, y: 0, r: 11 }, world: { palName: 'Ash world', pal: { deco: 'ash' } }, puddles: [], lobs: [] };
  var stalkerSeen = () => true, fxOn = () => true, MACH_ID = 'tithe', SPECIALS = {}, hitPose = () => {}, blaJolt = () => {}, blaDown = () => 0, drawKill25 = () => false, hitGlow = () => 0, hitTurn = () => 0, killDraw = () => false, killPose = () => {}, killShade25 = () => false, killSlide = () => 0, specialRoster = () => [], /* 04n-*: the game's hit and death feel */ isMach = () => false, isCoda = () => false;
  function bar(x, y, w, f, col) { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 6); ctx.fillStyle = col; ctx.fillRect(x - w / 2, y, w * clamp(f, 0, 1), 4); }` });
for (const f of ['07-art.js', '07c-painted.js', '07m-swarm.js', '07e-paint-bugs.js', '07n-units.js', '01b-view25d.js', '07q-swarm25pack.js', '07q-swarm25.js', '07q-swarm25legs.js', '07q-swarm25air.js', ...(o.gl ? ['08z-gl.js'] : [])]) {
  let s; try { s = await js(f); } catch { console.log('not there yet:', f); continue; } if (f === '07q-swarm25legs.js' && o.legs === '0') continue; await page.addScriptTag({ content: s }); }
const loose = []; for (const d of DIRS) for (const f of await readdir(d)) if (/^sw25-.*\.webp$/.test(f)) loose.push(f.slice(0, -5)); // fresh bakes are not packed yet
const res = await page.evaluate(async ({ o, layouts, loose }) => {
  for (const n of loose) delete SW25PK[n];
  for (const L of layouts) { if (L.legs) SWL25.legs = L.legs; SWL25.angles = L.angles || 32; SWL25.types = SWL25.types || {}; for (const k in L) if (!['types', 'legs', 'angles'].includes(k)) SWL25[k] = L[k]; for (const t in L.types) SWL25.types[t] = L.types[t]; }
  for (const t in SWL25.types) if (!ALIENS[t]) ALIENS[t] = { name: t, r: +o.r || 16, hp: 100, speed: 105, dmg: 5, atk: 1, color: '#888', dark: '#333', armor: 0 }; // special types (js/04o-*): r= sets the size
  if (o.rig) { const q = JSON.parse(o.rig); for (const t in q) SWL25.types[t].rig = Object.assign({}, SWL25.types[t].rig, { t25: Object.assign({}, SWL25.types[t].rig.t25, q[t]) }); }
  if (typeof sw25Leg !== 'function') { // stand-in until 07p exists: the top-down leg sheet stretched along the projected segment
    for (const k in SW25LN) SW25LN[k] = 'sw-legs-' + k;
    window.sw25Leg = (g, set, seg, x0, y0, z0, x1, y1, z1, th) => { const im = pimg('sw-legs-' + set); if (!im) return false; const C = SWL.legs[set].c, a0 = p25y(y0, z0), a1 = p25y(y1, z1), d = Math.hypot(x1 - x0, a1 - a0), L3 = Math.hypot(x1 - x0, y1 - y0, z1 - z0), an = Math.atan2(a1 - a0, x1 - x0), ci = pIdx(an), n = seg * 32 + ci;
      g.save(); g.translate((x0 + x1) / 2, (a0 + a1) / 2); g.rotate(an); g.scale(d / L3 || 0.01, (th || 1) * 0.8); g.rotate(-ci / 32 * TAU); g.drawImage(im, (n & 7) * C, (n >> 3) * C, C, C, -L3 * 0.65, -L3 * 0.65, L3 * 1.3, L3 * 1.3); g.restore(); return true; };
    window.sw25LegShadow = (g, x0, y0, z0, x1, y1, z1, th) => { g.strokeStyle = 'rgba(5,4,8,.3)'; g.lineCap = 'round'; g.lineWidth = Math.hypot(x1 - x0, y1 - y0, z1 - z0) * 0.13 * th; g.beginPath(); g.moveTo(x0 + z0 * 0.59, p25y(y0 + z0 * 0.74, 0)); g.lineTo(x1 + z1 * 0.59, p25y(y1 + z1 * 0.74, 0)); g.stroke(); };
  }
  const bug25 = (g, a) => { sw25Shade(g, a); return sw25Alien(g, a); };
  let seed = +o.seed; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647; Math.random = rnd;
  const types = (o.types === 'all' ? Object.keys(SWL25.types) : o.types.split(',')).filter(t => SWL25.types[t] || (console.log('no layout for', t), false)), acts = o.act.split(','), zoom = +o.zoom;
  const names = typeof sw25Files === 'function' ? sw25Files('ash') : []; for (const k of ['a', 'b', 'c']) names.push('sw-legs-' + k); names.forEach(pimg);
  for (let i = 0; i < 400 && names.some(n => { const im = PAINT.img[n]; return !(im.ok || im.bad); }); i++) await new Promise(r => setTimeout(r, 50));
  const bad = names.filter(n => PAINT.img[n].bad); if (bad.length) console.log('missing images:', bad.join(' '));
  const hd = /,/.test(o.headings) || +o.headings > 36 ? o.headings.split(',').filter(v => v !== '').map(v => +v / 360 * TAU) : Array.from({ length: +o.headings }, (_, i) => i / +o.headings * TAU);
  const mk = (t, act, h, n) => ({ type: t, act, h, x: 0, y: 0, r: ALIENS[t].r, ang: h, leg: (n * 2.39) % 10, d: ALIENS[t], hp: 60, max: 100, state: 0, stT: 0, flash: 0, emerge: 0, dead: false, trail: [], t0: 0 });
  const spd = a => o.speed ? +o.speed : (ALIENS[a.type].spd || ALIENS[a.type].speed || 60);
  function step(a, dt) { // what the game's AI would do to a bug, by act
    const t = (a.t0 += dt), v = spd(a); let mv = 0, dir = a.ang; a.flash = Math.max(0, a.flash - dt); a.stT -= dt;
    switch (a.act) {
      case 'walk': case 'burn': mv = v; if (a.act === 'burn') a.burn = 1; break;
      case 'turn': a.ang = a.h + (t - +o.warm) * 1.1; mv = v; dir = a.ang; break;
      case 'spin': a.ang = a.h + t * 0.9; break;
      case 'strafe': mv = v * 0.6; dir = a.ang + 1.3; break;
      case 'stop': mv = t < +o.warm ? v : 0; break;
      case 'bite': { const q = t % 0.6; a.bite = q < 0.16 ? 0.16 - q : 0; a.lunge = q >= 0.16 && q < 0.28 ? 0.28 - q : 0; break; }
      case 'charge': { const q = t % 2.2; if (q < 0.7) a.state = 1; else { a.state = 2; mv = 330; } break; }
      case 'leap': { const q = t % 1.6; if (q < 0.5) { a.state = 0; mv = v; } else if (q < 0.9) a.state = 1; else if (q < 1.25) { a.state = 2; a.stT = 1.25 - q; mv = 540; } else a.state = 0; break; }
      case 'emerge': a.emerge = Math.max(0, 0.5 - (t - +o.warm)); break;
      case 'hit': if (t % 0.25 < dt) { a.flash = 0.06; a.jolt = 0.09; a.jx = -Math.cos(a.ang); a.jy = -Math.sin(a.ang); a.stag = 0.2; } a.jolt = Math.max(0, (a.jolt || 0) - dt); a.stag = Math.max(0, (a.stag || 0) - dt); mv = v * 0.3; break;
      case 'beam': a.state = 2; a.beamA = a.ang; a.beamL = 240; break;
    }
    a.x += Math.cos(dir) * mv * dt; a.y += Math.sin(dir) * mv * dt;
  }
  if (o.check) { // planted feet must not move, bones must not stretch
    const g = new OffscreenCanvas(64, 64).getContext('2d'), out = {}; ctx = g;
    for (const t of types) if (t !== 'flyer') for (const act of ['walk', 'turn', 'strafe', 'spin', 'stop']) { let slip = 0, bone = 0, n = 0, drag = 0, minUp = 9; G.t = 1; const a = mk(t, act, 0.7, 1), old = new Float32Array(18), pl = new Uint8Array(6), T = sw25Rig(t);
      for (let i = 0; i < 360; i++) { G.t += 1 / 60; step(a, 1 / 60); sw25Draw(g, a, bugJolt(a, a.r)); let up = 0; const P = SW25P;
        for (let l = 0; l < 6; l++) { const p = l * 9, down = a.s25.f[l * 7 + 4] < 0; if (!down) up++;
          if (i > 5 && down && pl[l]) { const m = Math.hypot(P[p + 6] - old[l * 3], P[p + 7] - old[l * 3 + 1]); slip = Math.max(slip, m); if (m > 0.02 * a.r) drag++; n++; }
          if (o.check === '2' && i > 200 && i < 216) (out.rows = out.rows || []).push([act, i, l, (a.gc + ((l >> 1 === 1) === (l & 1) ? 0 : 0.5)) % 1, a.s25.f[l * 7 + 4], a.s25.f[l * 7 + 6], ((P[p + 6] - a.x) * Math.cos(a.ang) + (P[p + 7] - a.y) * Math.sin(a.ang)) / a.r - T.fx[l >> 1]].map(v => typeof v === 'number' ? +v.toFixed(2) : v).join(' ')); pl[l] = down; old[l * 3] = P[p + 6]; old[l * 3 + 1] = P[p + 7];
          const b1 = Math.hypot(P[p + 3] - P[p], P[p + 4] - P[p + 1], P[p + 5] - P[p + 2]) / a.r - T.L1[l], b2 = Math.hypot(P[p + 6] - P[p + 3], P[p + 7] - P[p + 4], P[p + 8] - P[p + 5]) / a.r - T.L2[l]; bone = Math.max(bone, Math.abs(b1), Math.abs(b2)); }
        if (i > 5) minUp = Math.min(minUp, 6 - up); }
      out[t + ' ' + act] = 'max slip ' + slip.toFixed(3) + ' u, frames with a dragged foot ' + (100 * drag / (n || 1)).toFixed(1) + '%, bone error ' + bone.toFixed(4) + ' R, fewest feet down ' + minUp; }
    return { check: out };
  }
  // ground: speckled ash, fixed to the world so planted feet can be judged against it
  const tile = document.createElement('canvas'); tile.width = tile.height = 512; { const q = tile.getContext('2d'); q.fillStyle = '#3b3937'; q.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5200; i++) { const r = 0.6 + rnd() * rnd() * 6, c = 26 + rnd() * 54 | 0; q.fillStyle = `rgba(${c + 4},${c + 1},${c},${0.12 + rnd() * 0.3})`; q.beginPath(); q.ellipse(rnd() * 512, rnd() * 512, r * 1.3, r, rnd() * 3, 0, TAU); q.fill(); } }
  const ground = (g, k, cx, cy, W, H) => { const s = 0.25; g.save(); const P = g.createPattern(tile, 'repeat'); g.scale(k * s, k * s * P25.sp); g.fillStyle = P; const ox = cx / s, oy = cy / s; g.translate(-ox, -oy); g.fillRect(ox - W / k / s, oy - H / k / s / P25.sp, 2 * W / k / s, 2 * H / k / s / P25.sp); g.restore(); };
  const figure = (g, x, y) => { const y0 = p25y(y, 0), top = p25y(y, 24); g.fillStyle = 'rgba(5,4,8,.45)'; g.beginPath(); g.ellipse(x + 9, y0 + 8, 15, 8, 0.7, 0, TAU); g.fill(); const q = g.createLinearGradient(x - 9, 0, x + 9, 0); q.addColorStop(0, '#9aa4ae'); q.addColorStop(1, '#3a424a'); g.fillStyle = q; g.beginPath(); g.arc(x, top, 7, Math.PI, 0); g.lineTo(x + 8, y0); g.arc(x, y0, 8, 0, Math.PI); g.closePath(); g.fill(); g.fillStyle = '#ffd23c'; g.fillRect(x - 5, top - 1, 10, 3); };
  const surf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  let gl = null; const begin = (w, h) => { const c = surf(w, h); if (!o.gl) { const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; return { c, g, end() {} }; } if (!GLX.on) { gl = surf(w, h); gl.g = GLX.init(gl, { software: true }); if (!gl.g) throw new Error('GLX: ' + GLX.why); } gl.width = w; gl.height = h; GLX.begin(); return { c, g: gl.g, end() { GLX.present(); c.getContext('2d').drawImage(gl, 0, 0); } }; };
  const drawBug = (g, a) => { ctx = g; if (a.act === 'dead') { const d = { type: a.type, x: a.x, y: a.y, r: a.r, rot: a.ang - 0.4, t0: G.t - a.t0, vx: 0, vy: 0, spin: 0 }; if (!sw25Corpse(g, d)) console.log('no corpse for', a.type); } else if (!bug25(g, a)) console.log('not drawn:', a.type, a.act); else if (o.glow) sw25Glow(g, a); };
  const F = +o.frames, step1 = 1 / 60, files = [];
  const label = (g, s, x, y) => { g.font = '12px sans-serif'; g.fillStyle = '#e8e2d8'; g.textAlign = 'left'; g.fillText(s, x, y); };
  if (o.scene) { // everything together
    const W = +(o.w || 1280), H = +(o.h || 720), k = zoom, bugs = []; let n = 0; const per = +(o.count || 1);
    for (const t of types) for (let i = 0; i < per; i++) { const a = mk(t, acts[n % acts.length], hd[n % hd.length], n); const rx = (rnd() - 0.5) * W / k * 0.85, ry = (rnd() - 0.4) * H / k * 0.8 / P25.sp; a.px0 = rx; a.py0 = ry; bugs.push(a); n++; }
    for (let it = 0; it < 60; it++) for (const a of bugs) for (const b of bugs) if (a !== b) { const dx = b.px0 - a.px0, dy = b.py0 - a.py0, d = Math.hypot(dx, dy) || 1, m = (a.r + b.r) * 1.5 - d; if (m > 0) { a.px0 -= dx / d * m / 2; b.px0 += dx / d * m / 2; a.py0 -= dy / d * m / 2; b.py0 += dy / d * m / 2; } }
    for (const a of bugs) { const v = a.act === 'idle' || a.act === 'dead' ? 0 : spd(a) * +o.warm; a.x = a.px0 - Math.cos(a.h) * v; a.y = a.py0 - Math.sin(a.h) * v; }
    G.t = 5; const N = Math.round(+o.warm / step1), M = Math.round(+o.step / step1), scratch = surf(8, 8).getContext('2d');
    for (let f = 0; f < F; f++) { for (let i = 0; i < (f ? M : N); i++) { G.t += step1; for (const a of bugs) { step(a, step1); if (a.act !== 'dead') { ctx = scratch; bug25(scratch, a); } } }
      const { c, g, end } = begin(W, H); SCALE = k; g.save(); g.translate(W / 2, H / 2); ground(g, k, 0, 0, W, H); g.scale(k, k); const list = bugs.slice(); if (o.figure) list.push({ fig: 1, x: 0, y: 0 }); list.sort((p, q) => p.y - q.y); for (const a of list) if (a.fig) figure(g, a.x, a.y); else drawBug(g, a); g.restore(); end();
      files.push([o.name + (F > 1 ? '-' + String(f).padStart(3, '0') : '') + '.png', c.toDataURL('image/png')]); }
    return { files };
  }
  const rows = []; for (const t of types) for (const act of acts) rows.push({ t, act, bugs: hd.map((h, i) => mk(t, act, h, i)) });
  const size = t => { const L = SWL25.types[t], T = L.rig ? sw25Rig(t) : null, e = Math.max(L.f ? L.f.w * 0.42 : 2, T ? T.fy[1] + 0.35 : 1.5, T ? T.fx[0] + T.A + 0.2 : 1.5); return { w: Math.ceil(2 * e * ALIENS[t].r * zoom), h: Math.ceil((e * 2 * P25.sp + (L.zmax || 0.6) * 0.7) * ALIENS[t].r * zoom), e, up: (e * P25.sp + (L.zmax || 0.6) * 0.6) * ALIENS[t].r * zoom }; };
  G.t = 5; const shots = [], N = Math.round(+o.warm / step1), M = Math.max(1, Math.round(+o.step / step1)), scratch = surf(8, 8).getContext('2d'); SCALE = zoom;
  for (let f = 0; f < F; f++) {
    for (let i = 0; i < (f ? M : N); i++) { G.t += step1; for (const r of rows) for (const a of r.bugs) { step(a, step1); if (a.act === 'dead') continue; ctx = scratch; bug25(scratch, a); if (o.trail && a.s25 && !a.under) for (let l = 0; l < 6; l++) { const S = a.s25.f; if (S[l * 7 + 4] < 0) { const q = a.trail[a.trail.length - 1 - l] || 0; if (!a.trail.some(q => Math.hypot(q[0] - S[l * 7], q[1] - S[l * 7 + 1]) < 0.01)) a.trail.push([S[l * 7], S[l * 7 + 1]]); } } } }
    const line = []; for (const r of rows) { const z = size(r.t); for (const a of r.bugs) { const { c, g, end } = begin(z.w, z.h); g.save(); g.translate(z.w / 2, z.up); ground(g, zoom, a.x, a.y, z.w, z.h); g.scale(zoom, zoom); g.translate(-a.x, -p25y(a.y, 0));
      if (o.trail) { g.fillStyle = '#5ad0ff'; for (const q of a.trail) { g.beginPath(); g.ellipse(q[0], p25y(q[1], 0), 1.2 * a.r / 11, a.r / 11, 0, 0, TAU); g.fill(); } }
      if (o.figure) figure(g, a.x + a.r * 1.2 + 12, a.y - 10); drawBug(g, a); g.restore(); end(); line.push({ c, r, a }); } }
    shots.push(line); }
  if (o.split) shots.forEach((line, f) => files.push(sheet(line.length ? [line] : [], o.name + '-' + String(f).padStart(3, '0') + '.png', false))); else files.push(sheet(F > 1 && hd.length * rows.length === 1 ? [shots.map(l => l[0])] : shots, o.name + '.png', true));
  function sheet(lines, name) { // one row per type and act (and per still)
    const R2 = []; for (const line of lines) { if (F > 1 && hd.length * rows.length === 1) { for (let i = 0; i < line.length; i += 8) R2.push(line.slice(i, i + 8)); continue; } for (const r of rows) { const q = line.filter(s => s.r === r); for (let i = 0; i < q.length; i += 8) R2.push(q.slice(i, i + 8)); } }
    const W = Math.max(...R2.map(q => q.reduce((s, e) => s + e.c.width, 0))), H = R2.reduce((s, q) => s + q[0].c.height, 0), c = surf(W, H), g = c.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, W, H); let y = 0;
    for (const q of R2) { let x = 0; for (const e of q) { g.drawImage(e.c, x, y); x += e.c.width; } label(g, q[0].r.t + ' ' + q[0].r.act, 6, y + 16); y += q[0].c.height; } return [name, c.toDataURL('image/png')]; }
  return { files };
}, { o, layouts, loose });
if (res.check) for (const k in res.check) console.log(k.padEnd(18), res.check[k]);
for (const [n, d] of res.files || []) { await writeFile(join(OUT, n), Buffer.from(d.split(',')[1], 'base64')); console.log(join(OUT, n)); }
await browser.close();
