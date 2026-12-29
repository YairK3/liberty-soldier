// The same fight on the same spot of the same map, once with its heights and once with them switched off: does the terrain favour the shooters?
// The soldier paces beside a cliff and shoots back at whatever he can see and has on his screen; `--n` units of one type come from all sides and are
// replaced when they die. A tuning aid, not a pass/fail test.
//   node tests/enemies/duel.mjs [--types=spitter,spewer,bailiff,assessor,levy,lien] [--levels=3,5,7] [--spots=8] [--sec=25] [--n=5]
import { game } from '../harness.mjs';
const args = process.argv.slice(2), opt = (k, d) => { const a = args.find(q => q.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const TYPES = opt('types', 'spitter,spewer,bailiff,assessor,levy,lien').split(','), levels = opt('levels', '3,5,7').split(',').map(Number);
const g = await game({ freeze: true }), { page } = g;
const fight = ({ type, level, spots, sec, n }) => {
  const mach = ['bailiff', 'assessor', 'levy', 'lien'].includes(type), dt = 1 / 30;
  window.__25d = true; window.__faction = mach ? 'tithe' : 'bugs'; G.wantTut = false;
  const seed = s => { Math.random = () => { let t = s += 0x6D2B79F5; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const R = { high: [], low: [] }, hurt = window.hurtPlayer, fire = window.fireBullet, lob = window.lobBile, kill = window.damageAlien; let O = null, H = null;
  const at = (x, y) => { const w = G.world, h = w.h25; w.h25 = H; const z = h25At(x, y); w.h25 = h; return z; };
  const off = a => { const p = G.player, dy = a.y - p.y; return Math.abs(a.x - p.x) > 444 || Math.abs(dy) * 0.82 > 250; }; // outside a 16:9 screen of the tilted view
  const sxOf = q => !q[1]; // not the ticks of puddles and fire
  const shot = a => { if (!a) return; const p = G.player; O.shots++; O.dist += Math.hypot(a.x - p.x, a.y - p.y); if (off(a)) O.off++; const c = Math.atan2(a.y - p.y, a.x - p.x); if (G.world.h25) { s25From(p.x, p.y, Math.cos(c), Math.sin(c), true); if (!s25CanHit(p.x, p.y, a)) { const D = Math.hypot(a.x - p.x, a.y - p.y), k = SHOT25; k.foe = true; k.z0 = h25At(a.x, a.y) + (a.d.fly ? a.h || 0 : S25.EYE); k.za = s25PlayerMid(p); k.D = D; if (s25Walk(a.x, a.y, -Math.cos(c), -Math.sin(c), D - p.r) >= D - p.r) O.no++; k.foe = false; } if (a.nav && a.nav.sub === HOLD25) O.held++; } };
  const near = (x, y) => { let b = null, m = 1e9; for (const a of G.aliens) { const d = d2(a.x, a.y, x, y); if (d < m) { m = d; b = a; } } return b; };
  window.hurtPlayer = function () { const p = G.player, h = p.hp; hurt.apply(this, arguments); if (O) { if (h > p.hp) { O.hp += h - p.hp; if (sxOf(arguments)) O.hits++; } } p.dead = false; p.hp = 100; p.bleed = 0; };
  window.killPlayer = () => {};
  window.fireBullet = function (x, y, a, s, d, from) { const b = fire.apply(this, arguments); if (from === 1 && O) shot(near(x, y)); return b; };
  window.lobBile = function (x, y) { lob.apply(this, arguments); if (O) shot(near(x, y)); };
  window.damageAlien = function (a) { const h = a.hp, r = kill.apply(this, arguments); if (O && h > 0 && a.hp <= 0) O.kills++; return r; };
  try {
    deploy(); startMission(level); G.state = 'play'; G.intro = null; G.tut = null;
    const w = G.world, p = G.player; H = w.h25; p.dropT = 0; p.dead = false;
    G.patrols = []; G.hz = null; w.nests.forEach(n => { n.dead = true; }); w.outposts = []; w.weather = null; G.clock = 0;
    const spot = [], rn = s => { const x = Math.sin(s * 127.1 + level * 311.7) * 43758.5453; return x - Math.floor(x); };
    h25FlowPrep();
    for (let i = 0, want = 0; i < 6000 && spot.length < spots * 2; i++) { // half below a cliff, half on top of one
      const x = 300 + rn(i) * (w.W - 600), y = 300 + rn(i + 0.5) * (w.H - 600), c = h25Clr(x, y); if (c < 26 || c > 110 || !freeSpot(x, y, 14) || !h25Home(x, y, 0)) continue;
      let up = 0; for (let k = 0; k < 16; k++) up += clamp(h25At(x + Math.cos(k * 0.393) * 130, y + Math.sin(k * 0.393) * 130) - h25At(x, y), -40, 40);
      const high = up < -120, low = up > 120; if (!(want ? high : low) || spot.some(q => d2(q.x, q.y, x, y) < 400 * 400)) continue;
      spot.push({ x, y, high }); want ^= 1;
    }
    for (const q of spot) {
      const pair = {};
      for (const flat of [true, false]) {
        seed(7 + spot.indexOf(q) * 31); w.h25 = H; G.aliens.length = 0; G.lobs.length = 0; G.puddles.length = 0; G.machRockets.length = 0; for (const b of BULLETS) b.on = false;
        p.x = q.x; p.y = q.y; p.vx = p.vy = 0; p.h25x = null; p.z = 0; p.hp = 100; p.dead = false; p.dropT = 0; const wp = curWeapon(); wp.ammo = wp.def.mag; p.reloadT = 0;
        G.maxAliens = 60; let k = 0; const ring = [];
        for (let i = 0; i < 60; i++) { const a = i * 2.4, r = 520 + (i * 53) % 160, x = q.x + Math.cos(a) * r, y = q.y + Math.sin(a) * r; if (x > 60 && y > 60 && x < w.W - 60 && y < w.H - 60 && h25Clr(x, y) > 24 && freeSpot(x, y, 24) && h25Home(x, y, 1)) ring.push([x, y]); }
        if (ring.length < 8) break;
        if (flat) w.h25 = null;
        O = { t: 0, hp: 0, hits: 0, shots: 0, off: 0, no: 0, held: 0, dist: 0, kills: 0, los: 0, lone: 0, hunt: 0 };
        const N = spitters => { while (G.aliens.length < n) { const s = ring[k++ % ring.length], a = spawnAlien(type, s[0], s[1], true, true); if (!a) return; a.emerge = 0; a.dropIn = false; a.spotted = false; } };
        G.state = 'play';
        for (let i = 0; i < sec * 30; i++) {
          N(); for (const c in keys) keys[c] = false; mouse.down = false; G.clock = 0;
          let foe = null, fd = 1e18; for (const a of G.aliens) { if (a.hp <= 0 || off(a)) continue; const d = d2(a.x, a.y, p.x, p.y); if (d < fd && lineOfSight(p.x, p.y, a.x, a.y)) { fd = d; foe = a; } }
          const wn = curWeapon(); wn.mags = 5; if (wn.ammo <= 0 && p.reloadT <= 0) startReload();
          if (foe) { mouse.sx = w2sx(foe.x + foe.vx * 0.12); mouse.sy = w2sy(foe.y + foe.vy * 0.12, groundZ(foe.x, foe.y) + V25.AIM_Z); mouse.down = i % 8 < 7; }
          const ph = Math.sin(i / 30 * 2.6), a0 = q.x + q.y, gx = q.x + Math.cos(a0) * ph * 90, gy = q.y + Math.sin(a0) * ph * 90; // pacing to and fro
          if (gx > p.x + 8) keys.KeyD = true; if (gx < p.x - 8) keys.KeyA = true; if (gy > p.y + 8) keys.KeyS = true; if (gy < p.y - 8) keys.KeyW = true;
          G.t += dt; G.time += dt; updateZoom(dt); G.state = 'play'; buildAlienGrid(); updatePlayer(dt); updateAliens(dt); buildAlienGrid(); updateBullets(dt); updateEffects(dt); if (mach) updateMachines(dt);
          G.cam.x = p.x; G.cam.y = p.y; G.cam.z = groundZ(p.x, p.y);
          if (type === 'levy') for (const r of G.machRockets) if (!r.bk) { r.bk = 1; shot(near(r.sx, r.sy)); } O.t += dt; for (const a of G.aliens) { O.hunt += dt; if (a.los || a.mlos) { O.los += dt; if (off(a)) O.lone += dt; } }
        }
        pair[flat ? 'flat' : 'hts'] = O; O = null;
      }
      w.h25 = H; if (pair.hts) R[q.high ? 'high' : 'low'].push(pair);
    }
    return R;
  } finally { if (G.world && H) G.world.h25 = H; Object.assign(window, { hurtPlayer: hurt, fireBullet: fire, lobBile: lob, damageAlien: kill }); }
};
try {
  await page.evaluate(() => { GUIDE.end && GUIDE.end(); });
  console.log('per minute, flat -> heights (same spots). off = share of shots from outside the screen, no = shots that reach him from where he can\'t hit back, held = fired standing still across a cliff');
  for (const type of TYPES) {
    const all = { high: [], low: [] };
    for (const level of levels) { const r = await page.evaluate(fight, { type, level, spots: +opt('spots', 8), sec: +opt('sec', 25), n: +opt('n', type === 'assessor' || type === 'spewer' || type === 'levy' ? 3 : 5) }); all.high.push(...r.high); all.low.push(...r.low); }
    for (const where of ['low', 'high']) {
      const L = all[where]; if (!L.length) { console.log(type, where, 'no spots'); continue; }
      const s = (m, k) => L.reduce((a, q) => a + q[m][k], 0), pm = k => ['flat', 'hts'].map(m => (s(m, k) / s(m, 't') * 60).toFixed(0)).join(' -> '), sh = (k, b) => ['flat', 'hts'].map(m => (s(m, k) / Math.max(1e-9, s(m, b)) * 100).toFixed(0) + '%').join(' -> ');
      const df = L.map(q => (q.hts.hp - q.flat.hp) / q.flat.t * 60), mu = df.reduce((a, b) => a + b, 0) / df.length, se = Math.sqrt(df.reduce((a, b) => a + (b - mu) ** 2, 0) / df.length / Math.max(1, df.length - 1));
      console.log(`${type.padEnd(9)} ${where === 'low' ? 'below a cliff' : 'on top       '} n=${L.length}  HP ${pm('hp')} (${mu >= 0 ? '+' : ''}${mu.toFixed(0)} ±${se.toFixed(0)})  shots ${pm('shots')}  hit ${sh('hits', 'shots')}  kills ${pm('kills')}  off ${sh('off', 'shots')}  no ${sh('no', 'shots')}  held ${sh('held', 'shots')}  range ${['flat', 'hts'].map(m => (s(m, 'dist') / s(m, 'shots')).toFixed(0)).join(' -> ')}  sees ${sh('los', 'hunt')}`);
    }
  }
} finally { await g.close(); }
