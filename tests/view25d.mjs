// The 2.5D view (docs/25d.md): projection, aiming, depth sorting and the baking camera, plus a short fight drawn in both views.
//   node tests/view25d.mjs
import { readFile } from 'node:fs/promises';
import { game } from './harness.mjs';

const failures = [];
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) failures.push(what); };

async function view(query, on) {
  console.log(query);
  const fx = await game({ freeze: true, seed: 47, viewport: { width: 1000, height: 620 }, init: () => localStorage.setItem('liberty.guide.seen', '1') });
  const page = fx.page;
  await page.goto(fx.url + query);
  await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 120000 });
  const r = await page.evaluate(async () => {
    const out = { on: V25.on, ky: V25.KY, kz: V25.KZ };
    SAVE.difficulty = 1; SAVE.diffSet = true; G.wantTut = false; SAVE.tutDone = true; window.__faction = 'bugs';
    document.getElementById('diffPick')?.remove(); GUIDE.end(); hideScreen(); HUD.reset();
    startMission(5); await paintLoadAll(paintBiomeOf(G.world), null, 60000); G.started = true; buildActive(); G.state = 'play'; G.intro = null; G.tut = null; input.active = true;
    const p = G.player; p.dropT = p.climbT = p.reinforce = 0; p.hp = 1e9;
    G.zoom = 1.2; SCALE = BASE_SCALE * G.zoom; G.cam.x = p.x + 30; G.cam.y = p.y - 20;
    const near = (a, b) => Math.abs(a - b) < 1e-3;
    out.round = [0, 40].every(cz => { G.cam.z = cz; return [[0, 0, 0], [120, -80, 0], [-60, 90, 35]].every(([x, y, z]) => { x += p.x; y += p.y; const q = s2wAt(w2sx(x), w2sy(y, z), z); return near(q.x, x) && near(q.y, y); }); });
    // the canvas transforms put a point exactly where w2sx / w2sy say
    const g = document.createElement('canvas').getContext('2d'), at = z => { const m = g.getTransform(), y = p.y + 50 + v25Lift(z); return [m.a * (p.x + 70) + m.e, m.d * y + m.f]; };
    out.xf = [0, 25].every(cz => { G.cam.z = cz; return [0, 30].every(z => { worldXf(g, 1, 3, -4); const a = at(z); g.resetTransform(); worldMul(g, 3, -4); const b = at(z); const zz = V25.on ? z : 0;
      return near(a[0], b[0]) && near(a[1], b[1]) && near(a[0], w2sx(p.x + 70, 3)) && near(a[1], w2sy(p.y + 50, zz, -4)); }); });
    G.cam.z = 0;
    const m = screenToWorld(w2sx(p.x + 200), w2sy(p.y - 90, V25.AIM_Z)); // the cursor on the middle of a bug's body
    out.aim = near(m.x, p.x + 200) && near(m.y, p.y - 90);
    const seq = []; for (const y of [30, 10, 20, 10]) V25Q.add(v25Key(y, 0), (a, b) => seq.push(a + b), y, seq.length + V25Q.n * 0.01);
    v25Flush(); out.seq = seq.map(Math.floor).join(); out.empty = V25Q.n === 0;
    const o = {}; let f = 1; for (let i = 0; i < 90; i++) f = v25Fade(o, p.x, p.y + 30, 40, 80, 1 / 60);
    out.behind = f; for (let i = 0; i < 90; i++) f = v25Fade(o, p.x, p.y - 30, 40, 80, 1 / 60); out.front = f;
    for (let i = 0; i < 8; i++) spawnAlien(['skitter', 'hunter', 'brute', 'spitter'][i % 4], p.x + 150 + i * 20, p.y - 80 + i * 20, true, true);
    buildAlienGrid();
    for (let i = 0; i < 150; i++) { mouse.sx = 700; mouse.sy = 250; mouse.down = i % 40 < 20; p.hp = 1e9; simulationStep(); if (i % 15 === 0) { updateHUD(1 / 60); draw(1 / 60); } }
    out.play = G.state; out.left = V25Q.n;
    if (V25.on && GLX.on) { // light and effects with height (08y, 08f, 08g through 08h)
      const lum = (x, y, z) => { const px = GLX.pixels(Math.round(w2sx(x) * DPR) - 8, Math.round(w2sy(y, z) * DPR) - 8, 16, 16); let s = 0; for (let i = 0; i < px.length; i += 4) s += px[i] + px[i + 1] + px[i + 2]; return s / px.length * 4 / 3; };
      G.shake = 0; G.kick.x = G.kick.y = 0; mouse.down = false; draw(1 / 60); const X = p.x + 60, Y = p.y + 90, b0 = [lum(X, Y, 0), lum(X, Y, 90)];
      explode(X, Y, 95, 1, true); for (let i = 0; i < 5; i++) simulationStep(); G.shake = 0; G.kick.x = G.kick.y = 0; G.flash = 0; draw(1 / 60);
      out.fx = { on: g25On(), n: FX25.n, lights: LIT25.n, up: lum(X, Y, 90) - b0[1], foot: lum(X, Y, 0) - b0[0] };
      G.lasers.push({ x: X, y: Y, life: 8 }); draw(1 / 60); out.beam = SKY25.n.la; G.lasers.length = 0;
    } else out.idle = !LIT25.on && !g25On();
    if (V25.on) { // the ash terrain and scenery (07o)
      const w = G.world, T = [...GT.map.values()], rk = w.rocks.map(r => ({ x: r.x, y: r.y, r: r.r })); let bad = 0; for (const r of w.rocks) { const v = t25Skin(w, r), c = T25S[v.n].v[v.i], f = c[2] * v.k / (r.r || 1); if (f < 0.98 || f > 1.1) bad++; }
      const z0 = t25At(w, p.x, p.y), hf = w.h25 || (w.h25 = { cliffs: [], ramps: [], trenches: [], craters: [] }); hf.craters.push({ x: p.x, y: p.y, r: 60, d: 24 }); for (const t of T) t.stale = false; h25Changed(p.x, p.y, 78); t25Tick(w);
      out.terr = { ready: t25Ready(w), tiles: T.length, relief: T.filter(t => t.x25).length, bad, moved: rk.some((r, i) => r.x !== w.rocks[i].x || r.r !== w.rocks[i].r), dug: z0 - t25At(w, p.x, p.y), stale: T.filter(t => t.stale).length, files: t25Files(T25_KITS.ash).concat(t25SceneFiles(T25_KITS.ash)).filter(n => !pimg(n)) };
      { // digging is spread out: never more than one tile step (three where a tile is missing in view) and one stamped tile a frame, and marks left while a tile is being baked still land on it
        const step = t25TileStep, scar = t25Scar; let steps = 0, tiles = new Set(), most = 0, stamps = 0, n = 0; window.t25TileStep = J => { if (!J.vis) steps++; return step(J); }; window.t25Scar = (w, g, s) => { if (g.canvas !== T25R.scr[0] && g.canvas !== T25R.scr[1]) { tiles.add(g.canvas); stamps++; } return scar(w, g, s); };
        const busy = () => (GT.job && !GT.job.vis) || [...GT.map.values()].some(t => t.used === GT.frame && (t.stale || t.pend)); let late = false, marks = 0;
        for (; n < 80 && (n < 4 || busy()); n++) { AQ.deadline = 1e12; const J = GT.job; if (J && !late) { late = true; stamps = 0; addScar({ x: (J.tx + 0.5) * GT.S, y: (J.ty + 0.5) * GT.S + t25At(w, (J.tx + 0.5) * GT.S, (J.ty + 0.5) * GT.S) * T25R.K, r: 4, k: 2, rot: 0, c: '#000' }); marks = J.pend ? J.pend.length : 0; } steps = 0; tiles.clear(); draw(1 / 60); most = Math.max(most, steps, tiles.size); }
        window.t25TileStep = step; window.t25Scar = scar; out.terr.spread = { n, most, late, marks, stamps, left: busy() }; }
    } else out.terr = { ready: t25Ready(G.world), relief: [...GT.map.values()].filter(t => t.x25).length, asked: Object.keys(PAINT.img).filter(n => n.startsWith('t25/')).length };
    return out;
  });
  check(r.on === on && (on ? Math.abs(r.ky - 0.81915) < 1e-4 : r.ky === 1 && r.kz === 0), 'the switch is ' + (on ? 'on' : 'off'));
  check(r.round, 'screen -> world -> screen round trips, with the camera on low and high ground');
  check(r.xf, 'the canvas transforms agree with w2sx / w2sy');
  check(r.aim, "the cursor on a bug's body aims at the bug");
  check(r.seq === '10,10,20,30' && r.empty, 'the depth queue draws far to near and empties');
  check(on ? r.behind < 0.4 && r.front > 0.98 : r.behind === 1 && r.front === 1, on ? 'a tall thing fades while the soldier is behind it and comes back' : 'nothing fades top-down');
  check(r.play === 'play' && r.left === 0, 'a short fight on level 5 plays and draws');
  if (r.fx) check(r.fx.on && r.fx.n > 50 && r.fx.lights > 0 && r.fx.up > 25 && r.fx.foot > 25 && r.beam === 1, 'an explosion lights the ground and stands up from it, and the orbital laser is drawn as a beam ' + JSON.stringify(r.fx));
  else check(r.idle, 'the 2.5D light and effects stay off here');
  const t = r.terr;
  if (t.spread) check(t.spread.most === 1 && t.spread.late && t.spread.marks === 1 && t.spread.stamps >= 1 && !t.spread.left, 'a crater redraws the ground one small step a frame: ' + JSON.stringify(t.spread));
  if (on) check(t.ready && t.relief > 0 && t.relief === t.tiles && !t.bad && !t.moved && t.dug > 15 && t.stale > 0 && t.stale < t.tiles && !t.files.length, 'the ash ground is drawn with relief, rock art fits its collision circle, and a dug crater re-bakes only the tiles around it ' + JSON.stringify(t));
  else check(!t.ready && !t.relief && !t.asked, 'top-down loads and draws none of the 2.5D terrain');
  // the Swarm (07q-swarm25*): its own art in 2.5D, not a byte of it top-down
  const sw = await page.evaluate(async () => {
    const got = () => Object.keys(PAINT.img).filter(n => n.startsWith('sw25-')).length, o = { asked: got() };
    if (!V25.on) return o;
    const names = sw25Files(paintBiomeOf(G.world), G.world); o.n = names.length; names.forEach(pimg);
    for (let i = 0; i < 600 && names.some(n => !PAINT.img[n].ok && !PAINT.img[n].bad); i++) await new Promise(r => setTimeout(r, 50));
    o.bad = names.filter(n => !PAINT.img[n].ok);
    const p = G.player, T = ['skitter', 'hunter', 'spitter', 'spewer', 'brute', 'charger', 'titan', 'burrower', 'flyer'];
    G.aliens.length = 0; T.forEach((t, i) => spawnAlien(t, p.x + Math.cos(i * 0.7) * 260, p.y + Math.sin(i * 0.7) * 220, true, true));
    for (const a of G.aliens) { a.emerge = 0; a.under = 0; }
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); worldMul(ctx, 0, 0);
    o.miss = G.aliens.filter(a => a.type !== 'flyer' && !(sw25Hook(sw25Shade, a, 0) && sw25Hook(sw25Alien, a, 0))).map(a => a.type);
    o.fly = G.aliens.filter(a => a.type === 'flyer').every(a => sw25Hook(sw25FlyerShadow, a, 0) && sw25Hook(sw25Flyer, a, 0));
    o.dead = T.filter(t => !sw25Hook(sw25Corpse, { type: t, x: p.x, y: p.y, r: ALIENS[t].r, rot: 0, t0: G.t, vx: 0, vy: 0, spin: 0 }, 0));
    // thrown bodies: a step of the flip per 30 degrees, roll adds to pitch, flat again after a full turn; the ones in the air or in a pile wait for the depth queue
    { const L = SWL25.types, b = { type: 'skitter', x: p.x, y: p.y, r: 11, rot: 0, t0: G.t, sid: 1, body: 1, z: 40, lv: 0, pitch: 0, roll: 0 }, seen = new Set();
      for (let i = 0; i < 24; i++) { b.pitch = -i * TAU / 48; b.roll = i * TAU / 48; seen.add(sw25Flip(b, 12)); } o.flip = [seen.size, sw25Flip(b, 12), (b.pitch = -TAU, b.roll = 0, sw25Flip(b, 12))];
      o.air = T.filter(t => t !== 'titan' && (!L[t].t || !sw25Hook(sw25Corpse, Object.assign({}, b, { type: t, r: ALIENS[t].r, pitch: 2 }), 40)));
      for (const d of DECALS) d.on = false; const q0 = V25Q.n, at = (x, z, lv) => { decal(p.x + x, p.y, 11, '#000', 3); const d = DECALS.find(d => d.on && d.kind === 3 && d.x === p.x + x); Object.assign(d, { type: 'skitter', t0: G.t, z, lv, pitch: 0, roll: 0, sid: 9, body: 2, vx: 0, vy: 0 }); };
      at(0, 0, 0); at(5, 9, 1); at(60, 50, 0); drawCorpses25(() => true); o.queued = V25Q.n - q0; V25Q.n = q0; for (const d of DECALS) d.on = false; }
    ctx.restore();
    // the shape of legs, flyers and bodies: every sheet has the cells of its colour sheet
    o.shape = [...T.filter(t => !L25(t, 'dn') || (t !== 'titan' && !L25(t, 'tn'))), ...Object.keys(SWL25.legs).filter(k => SWL25.legs[k].s && Math.abs((pimg('sw25-legs-' + k + '-n') || {}).naturalWidth * 2 - (pimg('sw25-legs-' + k) || {}).naturalWidth) > 1), ...(SWL25.flyer25.nh ? [] : ['flyer25'])];
    function L25(t, l) { const q = SWL25.types[t], n = 'sw25-' + t + '-', P = SW25PK[n + l], C = SW25PK[n + l[0]]; return q[l] && pimg(n + l) && P && C && P.r.length === C.r.length && Math.abs(q[l].w - q[l[0]].w) < 1e-6; }
    // packed sheets: every cell the table names lies inside its picture; the crust, bile and shields have their shapes; one planet loads one crust and one faction's art
    for (const n of names) { const k = SW25PK[n], im = pimg(n); if (!k || !im) continue; for (let i = 0; i < k.r.length; i += 6) if (k.r[i] + k.r[i + 2] > im.naturalWidth || k.r[i + 1] + k.r[i + 3] > im.naturalHeight || im.naturalWidth > 4096 || im.naturalHeight > 4096) { o.shape.push(n); break; } }
    for (const [k, b] of [['burrower25', 'm'], ['burrower25', 'e'], ['bile25'], ['shield25']]) if (!(b ? SWL25[k][b] : SWL25[k]).nh) o.shape.push(k);
    o.sets = ['ash', 'hive', 'frost'].map(b => sw25Files(b, { faction: 'bugs', level: 9 }).filter(n => /mound-(?!nh|g$)/.test(n)).join()).join(' ') + ' ' + sw25Files('ash', { faction: 'tithe', level: 9 }).length + ' ' + window.PAINT_SETS.find(s => s.name === 'brood25').files('ash', { faction: 'bugs', heart: {} }).filter(n => !/heart/.test(n)).length;
    // planted feet stay where they are while the bug walks and turns; bones keep their length
    const a = G.aliens.find(q => q.type === 'skitter'), R = a.r, rig = sw25Rig('skitter'), F = []; o.slip = 0; o.bone = 0;
    for (let i = 0; i < 180; i++) { G.t += 1 / 60; a.ang += 0.01; a.x += Math.cos(a.ang) * 1.2; a.y += Math.sin(a.ang) * 1.2; swGait(a, rig, R); sw25Pose(a, rig, R, 0, 0, 0, 0, 0);
      for (let l = 0; l < 6; l++) { const q = SW25P.slice(l * 9, l * 9 + 9), z = q[8]; if (F[l] && F[l][8] < 1e-6 && z < 1e-6 && a.s25.f[l * 7 + 4] < 0 && F[l].down) { const m = Math.hypot(q[6] - F[l][6], q[7] - F[l][7]); if (i > 5) o.slip = Math.max(o.slip, m); } // the first frames settle the stance from wherever the fight left it
        o.bone = Math.max(o.bone, Math.abs(Math.hypot(q[3] - q[0], q[4] - q[1], q[5] - q[2]) / R - rig.L1[l]), Math.abs(Math.hypot(q[6] - q[3], q[7] - q[4], q[8] - q[5]) / R - rig.L2[l])); F[l] = q; F[l].down = a.s25.f[l * 7 + 4] < 0; } }
    return o;
  });
  // the player's side (07p-*): soldier, guns, machines, pods, structures
  const pl = await page.evaluate(async () => {
    const got = () => Object.keys(PAINT.img).filter(n => n.startsWith('p25/')).length, o = { asked: got() };
    o.dressed = !!G.world.dress25; if (!V25.on) return o;
    const lo = SAVE.loadout; SAVE.loadout = DEFAULT_LOADOUT; const w1 = genWorld(1), w2 = Object.assign({}, w1, { main: 'evac', evac: {} }), mine = pl25Files('hive', w1), evac = pl25Files('ash', w2), any = (L, q) => L.some(n => n.includes(q)); // a mission only asks for what it can show
    o.pick = any(mine, 'obj-uplink') && !any(mine, 'obj-shdoor') && any(evac, 'obj-shdoor') && !any(evac, 'obj-uplink') && !any(mine, 'mech-') && any(mine, 'sol-pistol-') && !any(mine, 'sol-shoulder-') || [mine.length, w1.main, w2.main, SAVE.primary].join(); SAVE.loadout = lo;
    o.dress = [1, 2, 3, 4, 5, 6].map(L => { const w = genWorld(L), D = w.dress25; return D.length > 8 && D.every(d => !w.rocks.some(r => d2(r.x, r.y, d.x, d.y) < (r.r + 20) ** 2)) && JSON.stringify(D) === JSON.stringify(genWorld(L).dress25); });
    clearTimeout(ART25.timer); ART25.w = G.world; // keep everything while it is all tried out
    const wt = PL25_WT[armour().wt], names = []; for (const n in PL25.at) if (!PL25.at[n].cut && (PL25.at[n].set !== 'soldier' || n.endsWith('-' + wt))) for (const l in PL25.at[n].f) if (GLX.on || (l !== 'n' && l !== 'h')) names.push(PL25.at[n].f[l]);
    o.n = names.length; names.forEach(pimg);
    for (let i = 0; i < 900 && names.some(n => !PAINT.img[n].ok && !PAINT.img[n].bad); i++) await new Promise(r => setTimeout(r, 50));
    o.bad = names.filter(n => !PAINT.img[n].ok); o.miss = [];
    const p = G.player, w = G.world, w0 = p.weapons[1], draws = (what, fn, e, b) => { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); worldMul(ctx, 0, 0); if (!pl25Hook(fn, e, b)) o.miss.push(what); v25Flush(); ctx.restore(); };
    Object.assign(p, { mech: null, car: null, emp: null, dead: false, ragT: 0, diveT: 0, proneT: 0 });
    for (const id in WEAPONS) { if (!PL25.at['gun-' + id]) { if (id !== 'fists') o.miss.push('no atlas for ' + id); continue; } p.weapons[1] = makeWeapon(id); p.cur = 1; draws('soldier with ' + id, pl25Soldier, p); }
    p.weapons[1] = w0; p.cur = 0;
    for (const id in PACKS) { p.pack = makePack(id); draws('pack ' + id, pl25Soldier, p); } p.pack = null;
    p.proneT = 0.2; p.diveA = 1; draws('prone', pl25Soldier, p); p.proneT = 0; p.deadX = p.x; p.deadY = p.y; p.deadAng = 1; p.deadT = G.t; draws('dead', pl25Dead, p);
    for (const type of ['sentry', 'mortar', 'rsentry']) draws(type, pl25Turret, { type, x: p.x + 60, y: p.y, ang: 1, ammo: 50, maxAmmo: 100, life: 50, maxLife: 99, fireT: 0 });
    spawnWalker(p.x - 90, p.y); draws('walker', pl25Walker, G.walkers.at(-1)); spawnRover(p.x + 120, p.y); draws('rover', pl25Rover, G.rovers.at(-1));
    for (const k of ['hmgnest', 'atnest']) { spawnEmplace(k, p.x, p.y + 90); draws(k, pl25Nest, EMP.list.at(-1)); }
    for (const pr of w.props) draws('prop ' + pr.kind, pl25Prop, pr);
    for (const q of w.pois) draws('poi ' + q.k, { battery: pl25Battery, mast: pl25Mast, vault: pl25Vault, wreck: pl25Wreck }[q.k], q);
    draws('bait crate', pl25Bait, { x: p.x, y: p.y }); W2.tubes.push({ x: p.x, y: p.y, h: 9, rot: 1, life: 9 }); draws('spent tube', pl25Tubes); W2.tubes.length = 0; draws('magazine', pl25Mag, { x: p.x, y: p.y, rot: 2 });
    for (const [r, impact] of [[85, 700], [34, 0]]) draws('round ' + r, pl25Round, { x: p.x, y: p.y, vx: 300, vy: 90, from: 0, life: 1, max: 1, blast: { r }, impact }); draws('flare', pl25Flare, { x: p.x, y: p.y, h: 60, t: 5, life: 25 });
    G.walkers.length = 0; G.rovers.length = 0; EMP.list.length = 0; draw(1 / 60); o.left = V25Q.n; o.shade = PL25.shade;
    const m = pl25Muzzle(p); o.muz = [Math.hypot(m.x - p.x, m.y - p.y), m.z]; // tracers leave the drawn gun and come down to the aiming height
    const b = { x: 0, y: 0, vx: 900, vy: 0, from: 0, max: 1, life: 1 }, z0 = pl25ShotZ(b); b.life = 0.7; o.shot = [z0, pl25ShotZ(b)];
    return o;
  });
  if (!on) check(!pl.dressed && pl.asked === 0, "top-down asks for none of the player's 2.5D art");
  else {
    check(pl.pick === true, 'a mission asks only for the player art it can show ' + (pl.pick === true ? '' : pl.pick)); check(pl.dress.every(Boolean), 'debris stands clear of the rocks, in the same places every time');
    check(pl.n > 200 && !pl.bad.length, 'all ' + pl.n + " sheets of the player's 2.5D side load" + (pl.bad.length ? ': ' + pl.bad.join(' ') : ''));
    check(!pl.miss.length && pl.left === 0 && !pl.shade, 'the soldier with every gun and pack, the machines, props and sites draw their 2.5D art' + (pl.miss.length ? ': ' + pl.miss.join(', ') : ''));
    check(pl.muz[0] > 25 && pl.muz[1] > 25 && pl.shot[0] > 25 && Math.abs(pl.shot[1] - 12) < 0.01, 'shots leave the drawn muzzle and come down to the aiming height ' + JSON.stringify([pl.muz, pl.shot]));
  }
  // the Swarm's mission structures (07r-brood25)
  const bs = await page.evaluate(async () => {
    const o = { asked: Object.keys(PAINT.img).filter(n => n.startsWith('brood25-')).length }; if (!V25.on) return o;
    const names = window.PAINT_SETS.find(s => s.name === 'brood25').files(); o.n = names.length; names.forEach(pimg);
    for (let i = 0; i < 600 && names.some(n => !PAINT.img[n].ok && !PAINT.img[n].bad); i++) await new Promise(r => setTimeout(r, 50));
    o.bad = names.filter(n => !PAINT.img[n].ok); o.miss = []; const T = { x: G.player.x + 90, y: G.player.y, ph: 1, hp: 5, max: 10, flash: 0.05 };
    ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); worldMul(ctx, 0, 0);
    for (const [k, fn] of [['belfry', brood25Roost], ['tower', brood25Tower], ['heart', brood25Heart]]) { const q = { ...T };
      for (const st of ['alive', 'falling', 'dead']) { q.dead = st !== 'alive'; if (st === 'dead') q.b25t = -1e9; for (const sh of [true, false]) { PL25.shade = sh; const g = PL25.gn; if (!brood25Hook(fn, q)) o.miss.push(k + ' ' + st); if (!sh && st === 'alive' && PL25.gn === g) o.miss.push(k + ' has no glow'); } PL25.shade = false; } }
    const cl = { x: T.x, y: T.y, warned: 2, eggs: [0, 1, 2, 3, 4, 5].map(k => ({ x: T.x + k * 9, y: T.y, r: 12, ph: k, dead: k > 3, flash: 0 })) }; if (!brood25Nest(cl)) o.miss.push('farm'); for (const e of cl.eggs) if (!brood25Egg(e, cl)) o.miss.push('egg'); v25Flush(); ctx.restore(); return o;
  });
  if (!on) check(bs.asked === 0, "top-down asks for none of the mission structures' 2.5D art");
  else check(bs.n >= 12 && !bs.bad.length && !bs.miss.length, 'Belfry, spore tower, brood heart and eggs draw their 2.5D art, alive and dead ' + [...bs.bad, ...bs.miss].join(' '));
  // the Swarm's installations (07r-sites25)
  const st = await page.evaluate(async () => {
    const got = () => Object.keys(PAINT.img).filter(n => n.startsWith('site25-')).length, o = { asked: got() };
    if (!V25.on) return o;
    const names = window.PAINT_SETS.find(s => s.name === 'sites25').files(paintBiomeOf(G.world)); o.n = names.length; names.forEach(pimg);
    for (let i = 0; i < 600 && names.some(n => !PAINT.img[n].ok && !PAINT.img[n].bad); i++) await new Promise(r => setTimeout(r, 50));
    o.bad = names.filter(n => !PAINT.img[n].ok); o.miss = [];
    const S = G.world.outposts.filter(q => q.fac === 'bugs'); o.kinds = [...new Set(S.map(q => q.k))].sort().join();
    for (const q of S) for (const state of ['alive', 'dead']) { const was = q.dead; if (q.k !== 'fort') q.dead = state === 'dead';
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); worldMul(ctx, 0, 0); if (!site25Draw(q, 1e4, () => true)) o.miss.push(q.k + ' ' + state); v25Flush(); ctx.restore(); q.dead = was; }
    // every wall segment of a fort has standing parts along its whole length, and none in the gate gap
    o.off = 0; for (const q of S) if (q.k === 'fort') { const P = site25Parts(q), dist = (s, x, y) => { const f = clamp(((x - s.x0) * (s.x1 - s.x0) + (y - s.y0) * (s.y1 - s.y0)) / ((s.x1 - s.x0) ** 2 + (s.y1 - s.y0) ** 2), 0, 1); return Math.hypot(x - lerp(s.x0, s.x1, f), y - lerp(s.y0, s.y1, f)); };
      for (const p of P) o.off = Math.max(o.off, Math.min(...q.walls.map(s => dist(s, p.x, p.y))));
      for (const s of q.walls) for (let f = 0; f <= 1; f += 0.1) o.hole = Math.max(o.hole || 0, Math.min(...P.map(p => Math.hypot(p.x - lerp(s.x0, s.x1, f), p.y - lerp(s.y0, s.y1, f))))); }
    return o;
  });
  if (!on) check(st.asked === 0, "top-down asks for none of the Swarm installations' 2.5D art");
  else {
    check(st.n >= 18 && !st.bad.length && st.kinds.includes('fort') && !st.miss.length, "the Swarm's warren, pod bed and bile mound draw their 2.5D art, alive and dead (" + st.kinds + ')' + [...st.bad, ...st.miss].join(' '));
    check(st.off < 12 && st.hole < 40, 'the drawn walls follow the wall segments ' + JSON.stringify([st.off, st.hole]));
  }
  const gnd = await page.evaluate(() => { const z = G.zoom, S = SCALE; SCALE = BASE_SCALE * 1.25; G.shake = 0; G.kick.x = G.kick.y = 0; draw(0); const Z = camZ(), o = [w2sy(gndTop, Z), w2sy(gndBottom, Z), VH]; G.zoom = z; SCALE = S; return o; });
  check(Math.abs(gnd[0]) < 1 && Math.abs(gnd[1] - gnd[2]) < 1, 'the ground is drawn from the top edge of the screen to the bottom one (' + gnd.map(v => v.toFixed(1)).join(', ') + ')');
  if (!on) check(sw.asked === 0, 'top-down asks for none of the 2.5D Swarm art');
  else {
    check(sw.n > 50 && !sw.bad.length, 'all ' + sw.n + ' sheets of the 2.5D Swarm load' + (sw.bad.length ? ': ' + sw.bad.join(' ') : ''));
    check(!sw.miss.length && sw.fly && !sw.dead.length, 'every Swarm unit and corpse draws its 2.5D art' + ([...sw.miss, ...sw.dead].length ? ': ' + [...sw.miss, ...sw.dead].join(' ') : ''));
    check(sw.flip[0] === 12 && sw.flip[2] === 0 && !sw.air.length, 'thrown bodies tumble through 12 steps of a flip, every type' + (sw.air.length ? ': ' + sw.air.join(' ') : ''), sw.flip);
    check(sw.queued === 2, 'bodies in the air and on a pile are drawn above the blood, sorted by depth (' + sw.queued + ')');
    check(sw.sets === 'sw25-mound-ash sw25-mound-hive sw25-mound-frost 0 0', 'a planet loads its own crust, its own structures and nothing of the other faction (' + sw.sets + ')');
    check(!sw.shape.length, 'legs, flyers and bodies have a shape for the light' + (sw.shape.length ? ': ' + sw.shape.join(' ') : ''));
    check(sw.slip < 0.01 && sw.bone < 0.01, 'planted feet do not slide and bones keep their length (' + sw.slip.toFixed(3) + ', ' + sw.bone.toFixed(3) + ')');
  }
  if (on) {
    for (const f of ['lib.js', 'lib25d.js']) await page.evaluate(src => { (window.__src ||= []).push(src); }, await readFile(new URL('../tools/bake/' + f, import.meta.url), 'utf8'));
    const b = await page.evaluate(() => new Function(window.__src.join('\n') + `
      const n = 64, H = new Float32Array(n * n), A = new Float32Array(n * n * 3).fill(0.6), al = new Float32Array(n * n);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = 24 * 24 - (x - 32) ** 2 - (y - 32) ** 2; if (q > 0) { H[y * n + x] = Math.sqrt(q); al[y * n + x] = 1; } }
      const s = renderHeight25(H, A, n, n, { alpha: al }), px = (c, x, y) => [...c.getContext('2d').getImageData(Math.round(x), Math.round(y), 1, 1).data];
      const apex = project25(0, 0, 24, 1), tt = px(s.normal, s.ax, s.ay + apex[1] + 1);
      return { cam: [CAM25.KY, CAM25.KZ, CAM25.SUN], top: tt, hi: px(s.height, s.ax, s.ay + apex[1] + 1), front: px(s.color, s.ax, s.ay + 12), back: px(s.color, s.ax, s.ay - 30), size: [s.w, s.h] };`)());
    const rt = await page.evaluate(() => [V25.KY, V25.KZ, V25.SUN]);
    check(JSON.stringify(rt) === JSON.stringify(b.cam), 'the game and the bakers use the same camera and sun');
    check(Math.abs(b.top[0] - 128) < 8 && Math.abs(b.top[1] - 128) < 14 && b.top[2] > 240 && b.hi[0] > 235 && b.front[3] === 255 && b.back[3] === 0, 'a baked dome has its apex, normals and height where the camera puts them');
  }
  { // dust, stains and rings follow the ground: a plateau lifts them up the tilted screen, the top-down view never moves them
    const r = await page.evaluate(() => {
      const w = G.world, had = w.h25, c = had && had.cliffs[0]; if (!had) w.h25 = genWorld(2).h25;
      const c2 = c || (w.h25 && w.h25.cliffs[0]), at = c2 || w.start, z = groundZ(at.x, at.y);
      const out = { z, flat: v25Flat(at.x, at.y), lift: v25Lift(z), gy: part(at.x, at.y, 0, 0, 0.01, 1, '#fff').gy };
      w.h25 = had; return out;
    });
    check(on ? r.z > 10 && r.lift < -5 && Math.abs(r.flat - r.lift) < 1e-6 && Math.abs(r.gy - r.lift) < 1e-6 : r.flat === 0 && r.gy === 0, 'effects on the ground sit at its height (' + (on ? 'plateau ' + r.z.toFixed(0) + ', lift ' + r.lift.toFixed(1) : 'top-down: not moved') + ')');
  }
  check(!fx.errors.length, 'no page errors' + (fx.errors.length ? ': ' + fx.errors.join(' | ') : ''));
  await fx.browser.close(); fx.server?.close?.();
}
await Promise.all([view('?canvas2d&view=top', false), view('?canvas2d&view=25d', true)]);
await view('?webgl&view=25d', true);
{ // which view a player gets: 2.5D, unless they picked top-down in Graphics (the preview's old key doesn't count)
  const fx = await game({ viewport: { width: 1000, height: 620 }, init: () => localStorage.setItem('liberty.guide.seen', '1') }), page = fx.page, load = async (keys, q = '') => {
    await page.evaluate(k => { for (const n of ['liberty.view', 'liberty.camera']) k[n] ? localStorage.setItem(n, k[n]) : localStorage.removeItem(n); }, keys);
    await page.goto(fx.url + q); await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 120000 }); return page.evaluate(() => is25d()); };
  check(await load({}), 'a new player starts in 2.5D');
  check(await load({ 'liberty.view': 'top' }), 'so does one who had switched the old preview off');
  check(!await load({ 'liberty.camera': 'top' }), 'top-down picked in Graphics stays');
  check(await load({ 'liberty.camera': 'top' }, '?view=25d'), 'the address wins over the setting');
  await load({}); await page.evaluate(() => { document.getElementById('diffPick')?.remove(); setBriefTab('graphics'); });
  await Promise.all([page.waitForNavigation(), page.click('[data-opt="view"] [data-v="1"]')]); await page.waitForFunction(() => !document.getElementById('loading'), null, { timeout: 120000 });
  check(await page.evaluate(() => !is25d() && localStorage.getItem('liberty.camera') === 'top'), 'Settings, Graphics, Camera, Top-down reloads the ship in the flat view');
  await fx.close();
}
console.log(failures.length ? `\n${failures.length} problem(s).` : '\nAll good.');
process.exit(failures.length ? 1 : 0);
