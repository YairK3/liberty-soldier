/* ===================== 2.5D Tithe bases (added 2026-12-26) =====================
   Everything the Tithe build, in the tilted view: the fabricator with its vent hatches and concrete apron, the Redoubt (walls, corner towers,
   gate, yard, supply crate), the Flak Array, the Mortar Pit, the Watch Pylon with its console, and the fuse decks and armour fences of the
   Dead Circuit. Baked by tools/bake/p25/tbase.js (palette shared with the troops: tools/bake/p25/_tithe.js), layouts in p25/tbase.json,
   drawn with the pl25 helpers (07p-player25). Loaded on Tithe missions only, and the decks and fences only where there is a Dead Circuit.
   Off (V25.on false) nothing here loads or draws: every hook returns false and the old art stays.
   Hooks: tb25Fab (drawFab), tb25FabDown, tb25Tick, tb25FabLights in 04f; paintGlowTithe (07g) skips fabricators drawn here; tb25Site
   (drawOutposts), tb25Kill, tb25Fire (outMortar), tb25Pod and tb25Head (drawOutAir), tb25Lights (outLights), tb25Push (fortCollide) in 06e;
   tb25Deck, tb25Gate and tb25Words (drawCircuit) in 12-mission; tb25Ground (site25Ground, 07r): floors and the walls' shadows go into the ground tiles.
   Damage: every building smokes from two thirds of its health, burns from one third, and blows up into its own wreck. A fabricator's health
   is its share of living vents. */
const TB25 = { set: ['tb-fab', 'tb-vent', 'tb-wall', 'tb-tower', 'tb-gate', 'tb-yard', 'tb-base', 'tb-wreck', 'tb-flak', 'tb-tube', 'tb-lamp', 'tb-con', 'tb-pad'], grid: ['tb-deck', 'tb-fence', 'tb-fpost'],
  t: -1, ok: false, miss: null, later: [], toss: [], pt: { x: 0, y: 0 } };
const TB25_K = { 'tb-flak': 'aa', 'tb-tube': 'mortar', 'tb-lamp': 'watch', 'tb-con': 'watch' }; // sheets for one kind of site: loaded where the planet has one
function tb25Set(w) { if (TB25.setW !== w) { TB25.setW = w; TB25.setL = TB25.set.filter(n => !TB25_K[n] || (w.outposts || []).some(q => q.k === TB25_K[n])); } return TB25.setL; }
const tb25World = w => !!(w && w.faction === MACH_ID);
if (PL25.on) { PL25.sets.push('tbase'); // 07p has started its requests already: this one joins them
  PL25.wait = Promise.all([PL25.wait, fetch(PAINT.base + 'p25/tbase.json?v=' + (window.__VER || 1)).then(r => r.ok ? r.json() : null).then(m => { if (m) { pl25Add('tbase', m); for (const n in m) if (PL25.at[n]) PL25.at[n].cut = true; } }).catch(() => {})]); } // cut: not the player side's files
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'tithebases25', files: (b, w) => {
  w = w || G.world; if (!V25.on || !w) return []; const lit = typeof lit25Enabled === 'function' && typeof GLX !== 'undefined' && GLX.on, out = [];
  for (const n of (tb25World(w) ? tb25Set(w) : []).concat(w.sabotage ? TB25.grid : [])) { const A = PL25.at[n]; if (A) for (const l in A.f) if (lit || (l !== 'n' && l !== 'h')) out.push(A.f[l]); } return out; } });
/* is the 2.5D art of this mission's Tithe sites in? asked many times a frame, looked up once */
function tb25On() {
  if (!V25.on || !P25.on || !PL25.ready || !paintOn() || !tb25World(G.world)) return false;
  if (TB25.t !== G.t || !TB25.ok) { TB25.t = G.t; TB25.ok = pl25Ok(...tb25Set(G.world)); }
  return TB25.ok;
}
const tb25GridOn = () => V25.on && P25.on && PL25.ready && paintOn() && !!(G.world && G.world.sabotage) && pl25Ok(...TB25.grid); // a Dead Circuit can be on a Swarm mission too (level 7)
const tb25G = (x, y, z) => y + v25Lift(groundZ(x, y) + (z || 0)); // world y at which a point z above the ground shows

/* ---------- the ground: apron, yard, decks and the forts' wall shadows, in plain ground coordinates ---------- */
function tb25Slab(g, name, i, x, y, k) { const A = PL25.at[name], c = A.cells[i], s = k / A.ppu; g.drawImage(pimg(A.f.c), c[0], c[1], c[2], c[3], x - c[4] * s, y - c[5] * s, c[2] * s, c[3] * s); }
function tb25FortFloor(q, g) { tb25Slab(g, 'tb-pad', 1, q.x, q.y, (q.R * 2 + 24) / 300); const c = tb25Shade(q); if (c) { g.globalAlpha = 0.85; g.drawImage(c, q.x - c.E, q.y - c.E, c.E * 2, c.E * 2); g.globalAlpha = 1; } }
function tb25Ground(w, g, near) { // from the ground tiles
  if (!V25.on || !(tb25World(w) || w.sabotage)) return;
  if (w.sabotage) { if (tb25GridOn()) { for (const o of w.sabotage.nodes) if (near(o.x, o.y, 130)) tb25Slab(g, 'tb-deck', 0, o.x, o.y, 1); } else TB25.miss = w; }
  if (!tb25World(w)) return; if (!tb25On()) { TB25.miss = w; return; }
  for (const n of w.nests) if (n.fab && near(n.x, n.y, 180)) tb25Slab(g, 'tb-pad', 0, n.x, n.y, 1);
  for (const q of w.outposts || []) if (q.k === 'fort' && near(q.x, q.y, q.R * 1.6 + 70)) tb25FortFloor(q, g);
}
function tb25Miss(w) { if (TB25.miss === w) { TB25.miss = null; gtStaleAll(); } } // tiles were baked before the art was in
function tb25Live(fn, x, y, a) { ctx.save(); ctx.translate(0, v25Lift(groundZ(x, y))); fn(a); ctx.restore(); } // on planets without relief tiles

/* ---------- the parts of a Redoubt ---------- */
function tb25Parts(q) {
  if (q.t25) return q.t25; const P = [], R = q.R; let k = Math.round(q.x + q.y);
  const add = (n, i, x, y, r, h, dk) => P.push({ n, i, x, y, r, h, key: dk || 0, q, ph: k++ % 7 });
  for (const s of fortWalls(q)) {
    const L = Math.hypot(s.x1 - s.x0, s.y1 - s.y0), ux = (s.x1 - s.x0) / L, uy = (s.y1 - s.y0) / L, side = Math.abs(ux) > Math.abs(uy) ? (s.y0 > q.y ? 0 : 2) : (s.x0 > q.x ? 3 : 1); // which way is out: S, W, N, E
    const cor = (x, y) => Math.abs(x - q.x) > R - 1 && Math.abs(y - q.y) > R - 1, a = cor(s.x0, s.y0) ? 12 : 4, b = L - (cor(s.x1, s.y1) ? 12 : 4), n = Math.max(1, Math.ceil((b - a) / 50 - 0.05)), st = (b - a) / n;
    for (let j = 0; j < n; j++) { const d = a + st * (j + 0.5); add('tb-wall', (k * 5 % 3 ? 0 : 4) + side, s.x0 + ux * d, s.y0 + uy * d, side & 1 ? 8 : 25, 50); }
    if (!cor(s.x0, s.y0)) add('tb-gate', 0, s.x0, s.y0, 9, 74, 0.5); if (!cor(s.x1, s.y1)) add('tb-gate', 0, s.x1, s.y1, 9, 74, 0.5);
  }
  const o = [2, 3, 0, 1][q.gap], gx = o & 1 ? (o === 3 ? R : -R) : 0, gy = o & 1 ? 0 : (o === 0 ? R : -R); add('tb-gate', 1 + o, q.x + gx, q.y + gy, 40, 78, 1);
  [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].forEach(([x, y, i]) => add('tb-tower', i, q.x + x * R, q.y + y * R, 14, 88, 0.6));
  q.yard25 = []; const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], off = R - 38; // stores in three inner corners, clear of the walls' own shove
  for (let j = 0; j < (q.big ? 3 : 2); j++) { const c = C[(q.gap + 1 + j) % 4]; add('tb-yard', j, q.x + c[0] * off, q.y + c[1] * off, 16, 26); q.yard25.push(P[P.length - 1]); }
  return q.t25 = P;
}
function tb25Shade(q) { // all wall shadows of a fort in one picture, the darkest where they overlap, so the joints don't show (as site25Shade)
  if (q.t25sh) return q.t25sh; const E = q.R + 130, A0 = PL25.at['tb-wall'], u = A0.sppu, N = Math.ceil(E * 2 * u), A = new Uint8ClampedArray(N * N), src = {};
  for (const p of tb25Parts(q)) { const S = PL25.at[p.n], im = pimg(S.f.s); if (!im) return null;
    let d = src[p.n]; if (!d) { const c = document.createElement('canvas'); c.width = im.naturalWidth || im.width; c.height = im.naturalHeight || im.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); d = src[p.n] = { w: c.width, a: g.getImageData(0, 0, c.width, c.height).data }; }
    const [sx, sy, w, h, ox, oy] = S.scells[p.i], x0 = Math.round((p.x - q.x + E) * u - ox), y0 = Math.round((p.y - q.y + E) * u - oy);
    for (let y = 0; y < h; y++) { const Y = y0 + y; if (Y < 0 || Y >= N) continue; for (let x = 0; x < w; x++) { const X = x0 + x; if (X < 0 || X >= N) continue; const v = d.a[((sy + y) * d.w + sx + x) * 4 + 3], i = Y * N + X; if (v > A[i]) A[i] = v; } } }
  const c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'), I = g.createImageData(N, N); for (let i = 0; i < A.length; i++) I.data[i * 4 + 3] = A[i]; g.putImageData(I, 0, 0); c.E = E; return q.t25sh = c;
}
function tb25Push(q, e, r) { // the stores in the yard are solid in this view
  if (!V25.on || !q.yard25) return; for (const p of q.yard25) { const dx = e.x - p.x, dy = e.y - p.y, rr = r + 15, d = Math.hypot(dx, dy) || 1; if (d < rr) { e.x = p.x + dx / d * rr; e.y = p.y + dy / d * rr; } }
}

/* ---------- fabricator ---------- */
function tb25Fab(n) { // drawFab: true = done
  if (!tb25On()) return false; const w = G.world;
  tb25Miss(w);
  if (!t25Ready(w)) { if (!n.pad25) { n.pad25 = true; n.padP = 1; n.creepCv = document.createElement('canvas'); n.creepCv.width = n.creepCv.height = 1; } tb25Live(o => tb25Slab(ctx, 'tb-pad', 0, o.x, o.y, 1), n.x, n.y, n); }
  v25Put(drawFab25, n); const p = G.player, close = d2(p.x, p.y, n.x, n.y) < 460 * 460;
  for (const h of n.holes) {
    v25Put(drawVent25, h); if (h.flash > 0) h.flash -= 1 / 60;
    if (h.hp < h.max && !h.dead) V25Q.add(SI25.top, drawVentBar25, h); else if (close && !h.dead && h.y < n.y - 30) V25Q.add(SI25.top, drawVentMark25, h);
  }
  return true;
}
const tb25FabHp = n => { let k = 0; for (const h of n.holes) if (!h.dead) k++; return k / (n.holes.length || 1); };
function drawFab25(n) {
  const P = PL25, t = G.t, age = n.dead ? (n.down25 == null ? 9 : t - n.down25) : 0;
  pl25Begin(n.x, n.y); pl25Fade(n, n.x, n.y, FAB_R, 96); const al = P.a, pu = 0.6 + 0.4 * Math.sin(n.pulse || 0), hp = tb25FabHp(n);
  if (!n.dead || age < 1) { // going down it shakes, sinks into its own basement and gives way to the wreck
    const f = n.dead ? age : 0, j = f ? Math.sin(t * 70) * 1.6 * (1 - f) : 0; P.a = al * (f > 0.45 ? 1 - (f - 0.45) / 0.55 : 1); P.ga = (0.45 + 0.45 * pu) * (hp < 0.5 && Math.sin(t * 31 + n.x) > 0.7 ? 0.35 : 1); // a hurt one flickers
    pl25Cell('tb-fab', 0, j, 0, -62 * f * f);
    if (!n.dead) pl25Lamp(0, P.meta['tb-fab'].core, '255,110,40', 46, 0.3 * pu);
  }
  if (n.dead) { P.a = al * clamp((age - 0.25) / 0.4, 0, 1); P.ga = 0.5 + 0.25 * Math.sin(t * 3 + n.x); pl25Cell('tb-wreck', 3); }
  pl25End();
}
function drawVent25(h) {
  const P = PL25, op = h.open > 0 ? h.open * 4 : 0, st = h.dead ? 3 : op > 0.75 ? 2 : op > 0.25 ? 1 : 0;
  pl25Begin(h.x, h.y); pl25Fade(h, h.x, h.y, 18, 40); P.fl = h.flash > 0 ? Math.min(0.5, h.flash * 4) : 0; P.ga = h.dead ? 0.35 + 0.2 * Math.sin(G.t * 6 + h.ang) : st ? 1 : 0.55 + 0.2 * Math.sin(G.t * 3 + h.ang);
  pl25Cell('tb-vent', st * 16 + pl25Yaw(h.ang, 16)); if (st === 1 || st === 2) pl25Lamp(h.ang, [10, 0, 18], '255,90,50', 34, 0.4); pl25End();
}
function drawVentBar25(h) { bar(h.x, tb25G(h.x, h.y, 64), 34, h.hp / h.max, '#d59cff'); }
function drawVentMark25(h) { // a living hatch on the far side, hidden by the building
  const y = tb25G(h.x, h.y, 84) + Math.sin(G.t * 4) * 2; ctx.globalAlpha = 0.6; ctx.fillStyle = '#d59cff'; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(h.x - 6, y - 8); ctx.lineTo(h.x + 6, y - 8); ctx.lineTo(h.x, y); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.globalAlpha = 1;
}
function tb25FabDown(n) { // the last vent is sealed: charges walk through the building, then it falls in
  if (!tb25On()) return false; n.down25 = G.t; const at = (t, f) => TB25.later.push({ t, f });
  AU.play('bigboom', 0, n.x, n.y); fx2Kind('c'); tb25Boom(n.x, n.y + 24, 40, 70, 'c');
  at(0.22, () => tb25Boom(n.x - 26, n.y - 14, 70, 46, 'a')); at(0.42, () => { tb25Boom(n.x + 24, n.y - 8, 60, 52, 'a'); AU.play('boom', 0, n.x, n.y); });
  at(0.75, () => { tb25Boom(n.x, n.y, 12, 105, 'b'); AU.play('crash', 0, n.x, n.y); G.shake = Math.max(G.shake, 9); for (let i = 0; i < 14; i++) tb25Chunk(n.x + rand(-34, 34), n.y + rand(-30, 30), rand(20, 70)); });
  at(1.1, () => { for (const [x, y, r] of [[-20, 14, 15], [18, 4, 12], [2, 30, 10]]) tb25Burn(n.x + x, n.y + y, r, 14); });
  tb25Toss('tb-fab', n.x, n.y); return true;
}

/* ---------- effects: on the new effects when they run, else the old particles ---------- */
function tb25Boom(x, y, h, r, look) { if (g25On()) fx25Blast(x, y, h, r, look); else blastFx(x, y + v25Lift(h), r); }
function tb25Burn(x, y, r, life) { if (g25On()) fx25Fire(x, y, r, life); }
function tb25Smoke(x, y, h, s, c, a, up) {
  if (g25On()) { const q = fx25Puff(x, y, h, rand(-5, 5), rand(-5, 5), up || 34, rand(2.2, 3.4), s, s * rand(2.4, 3.2), c, c * 0.97, c * 0.94, a); q.wind = 1; q.drag = 0.35; q.fin = 0.25; q.fout = 0.3; return q; }
  const q = part(x, y + v25Lift(groundZ(x, y) + h), rand(-8, 8), -(up || 34) * 0.7, rand(1.8, 2.8), s, 'rgba(' + (c | 0) + ',' + (c | 0) + ',' + (c | 0) + ',' + a + ')', 0.97, s * 1.4); q.kind = 3; q.ang = Math.random() * TAU; return q;
}
function tb25Chunk(x, y, h) {
  const a = Math.random() * TAU, sp = rand(60, 220);
  if (g25On()) { const q = fx25P(FX25_ROCK, x, y, h, Math.cos(a) * sp, Math.sin(a) * sp, rand(120, 340), rand(1.8, 3), 0, 0); q.s0 = q.s1 = rand(2.4, 6); q.grav = 820; q.spin = rand(-11, 11); q.fout = 0.85; q.r = 74; q.g = 72; q.b = 70; if (Math.random() < 0.4) { q.hot = 1; q.trail = 5; } return; }
  const q = part(x, y + v25Lift(h), Math.cos(a) * sp, Math.sin(a) * sp, rand(1, 1.8), rand(2, 4), '#4a4f55', 0.97); q.kind = 1; q.h = 4; q.vh = rand(200, 400);
}
function tb25Toss(kind, x, y, ang) { // a turret head or a chimney thrown clear
  const a = Math.random() * TAU, sp = rand(40, 90), n = kind === 'tb-fab' ? 2 : 1;
  for (let i = 0; i < n; i++) TB25.toss.push({ kind, x: x + rand(-20, 20) * (n - 1), y, z: 40, vx: Math.cos(a + i * 2.6) * sp * (n > 1 ? 1.7 : 1), vy: Math.sin(a + i * 2.6) * sp * (n > 1 ? 1.7 : 1), vz: rand(230, 300), a: ang || 0, va: rand(5, 9) * (Math.random() < 0.5 ? -1 : 1), t: 0, tt: 0 });
}
/* per frame, from updateMachines */
function tb25Tick(dt) {
  if (!V25.on || !tb25World(G.world)) { TB25.later.length = TB25.toss.length = 0; return; } const w = G.world, cam = G.cam;
  if (TB25.w !== w) { TB25.w = w; TB25.later.length = TB25.toss.length = 0; }
  for (let i = TB25.later.length; i-- > 0;) { const o = TB25.later[i]; if ((o.t -= dt) <= 0) { TB25.later.splice(i, 1); o.f(); } }
  for (let i = TB25.toss.length; i-- > 0;) { const o = TB25.toss[i]; o.t += dt; o.vz -= 620 * dt; o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.a += o.va * dt;
    if ((o.tt -= dt) <= 0) { o.tt = 0.05; const s = tb25Smoke(o.x, o.y, Math.max(2, o.z), 6, 40, 0.55, 12); if (g25On()) { s.heat = 0.9; s.cool = 0.3; } }
    if (o.z <= 0) { TB25.toss.splice(i, 1); for (let k = 0; k < 5; k++) tb25Chunk(o.x, o.y, 4); if (g25On()) fx25Dust(o.x, o.y, 14, 46, 1, 0.5); tb25Burn(o.x, o.y, 9, 6); AU.play('mstep', 1.4, o.x, o.y); } }
  if (!tb25On()) return; const near = o => d2(o.x, o.y, cam.x, cam.y) < 1000 * 1000, st = PL25.meta['tb-fab'].stacks;
  for (const n of w.nests) { if (!n.fab || !near(n)) continue; const hp = tb25FabHp(n);
    if (n.dead) { if (Math.random() < dt * 3.5) tb25Smoke(n.x + rand(-26, 26), n.y + rand(-16, 20), rand(12, 26), rand(9, 14), 38, 0.5, 40); if (Math.random() < dt * 1.5) tb25Ember(n.x, n.y, 18, 30); continue; }
    for (const s of st) if (Math.random() < dt * 3) tb25Smoke(n.x + s[0], n.y + s[1], s[2] + 3, rand(7, 10), hp < 0.5 ? 46 : 84, hp < 0.5 ? 0.6 : 0.42, 42);
    tb25Hurt(n, hp, dt, 34, 58, n.x, n.y); }
  for (const q of w.outposts || []) { if (q.k === 'fort' || !near(q)) continue;
    if (q.dead) { if (Math.random() < dt * 2) tb25Smoke(q.x + rand(-16, 16), q.y + rand(-12, 14), rand(8, 18), rand(6, 10), 40, 0.45, 34); if (Math.random() < dt) tb25Ember(q.x, q.y, 12, 18); }
    else tb25Hurt(q, q.hp / q.max, dt, q.k === 'watch' ? 10 : 18, q.k === 'mortar' ? 26 : 60, q.x, q.y); }
}
function tb25Hurt(o, hp, dt, r, z, x, y) { // smoke from two thirds, fire and sparks from one third
  if (hp > 0.67) return; const bad = hp <= 0.34;
  if (Math.random() < dt * (bad ? 7 : 3)) { const s = tb25Smoke(x + rand(-r, r), y + rand(-r, r) * 0.5, z, rand(6, 10), bad ? 34 : 58, bad ? 0.62 : 0.42, 38); if (bad && g25On()) { s.heat = 0.9; s.cool = rand(0.2, 0.4); } }
  if (bad && Math.random() < dt * 5) tb25Ember(x, y, z, r); if (bad && Math.random() < dt * 0.8) { burst(x + rand(-r, r), tb25G(x, y, z * 0.7), 7, '#ffd890', 130, 0.35, 1.6); AU.play('ping', 0, x, y); }
}
function tb25Ember(x, y, h, r) { if (g25On()) fx25Ember(x, y, h, r, 34, rand(0.8, 1.6)); }
function drawToss25(o) {
  const P = PL25; pl25Begin(o.x, o.y, Math.max(0, o.z)); P.ga = 0;
  if (o.kind === 'tb-tube') pl25Cell('tb-tube', pl25Yaw(o.a, 32), 0, 0, -34); else if (o.kind === 'tb-flak') pl25Cell('tb-flak', pl25Yaw(o.a, 32), 0, 0, -58); else if (o.kind === 'tb-lamp') pl25Cell('tb-lamp', 32 + pl25Yaw(o.a, 16), 0, 0, -104);
  else { if (!P.shade) { ctx.translate(0, -P.z * V25.KZ); ctx.rotate(o.a); const g = ctx.createLinearGradient(0, -6, 0, 6); g.addColorStop(0, '#8a8d90'); g.addColorStop(0.5, '#4c4f53'); g.addColorStop(1, '#1c1d20'); ctx.fillStyle = g; ctx.fillRect(-19, -6, 38, 12); ctx.fillStyle = '#2a2b2e'; ctx.fillRect(-19, -7, 5, 14); ctx.fillRect(9, -7, 5, 14); } } // a length of chimney
  pl25End();
}

/* ---------- enemy sites (drawOutposts): true = this one is done ---------- */
function tb25Site(q, dd, vis) {
  if (q.fac !== 'tithe' || !tb25On()) return false; const w = G.world, fort = q.k === 'fort', rel = t25Ready(w);
  tb25Miss(w);
  if (q === w.outposts[0]) for (const o of TB25.toss) v25Put(drawToss25, o);
  if (q.k === 'aa' && !q.dead && q.found && dd < (AA_R + 500) ** 2) site25Ring(q.x, q.y, AA_R, 'rgba(255,80,60,' + (0.3 + 0.12 * Math.sin(G.t * 2)) + ')', 3);
  if (q.k === 'watch' && !q.dead && !q.off && vis(q.x, q.y, WATCH_R + 20)) { tb25Live(drawWatchCone, q.x, q.y, q); V25Q.add(SI25.top - 1, drawWatchBeam25, q); }
  if (!vis(q.x, q.y, fort ? q.R + 120 : 150)) return true;
  if (fort) {
    if (!rel) tb25Live(o => tb25FortFloor(o, ctx), q.x, q.y, q);
    for (const p of tb25Parts(q)) if (vis(p.x, p.y, 70)) V25Q.add(v25Key(p.y + p.key), drawFortPart25, p);
    v25Put(drawSiteCrate25, q); if (dd < 360 * 360 && !G.termPanel) V25Q.add(SI25.top, drawTitheLabel25, q); return true;
  }
  v25Put(q.k === 'aa' ? drawFlak25 : q.k === 'mortar' ? drawPit25 : drawPylon25, q);
  if (q.k === 'watch') { if (!q.con25) q.con25 = { x: q.con.x, y: q.con.y, q }; v25Put(drawTbConsole25, q.con25); if (!q.dead && !q.off && q.meter > 0.02) V25Q.add(SI25.top, drawWatchMeter25, q); }
  if (!q.dead && dd < 330 * 330 && !G.termPanel && (!q.off || dd < 200 * 200)) V25Q.add(SI25.top, drawTitheLabel25, q);
  return true;
}
function drawFortPart25(p) {
  const P = PL25, t = G.t; pl25Begin(p.x, p.y); pl25Fade(p, p.x, p.y, p.r, p.h); const on = Math.sin(t * 3 + p.ph * 1.9) > -0.6;
  P.ga = p.n === 'tb-tower' || p.n === 'tb-gate' ? (on ? 0.9 : 0.25) : 0.6; pl25Cell(p.n, p.i);
  if (on && p.n === 'tb-tower') { const a = (0.125 + p.i / 4) * TAU, m = P.meta['tb-tower']; pl25Lamp(a, m.lamp, '255,70,50', 15, 0.7); pl25Lamp(a, m.eye, '255,60,40', 12, 0.5); } else if (on && p.n === 'tb-gate' && !p.i) pl25Lamp(0, P.meta['tb-gate'].lamp, '255,190,80', 14, 0.6);
  pl25End();
}
const tb25Flash = q => q.flash > 0 ? Math.min(0.55, q.flash * 4) : 0;
function drawFlak25(q) {
  const P = PL25, t = G.t, fire = !q.dead && q.fireT > 0; if (P.shade) site25Hit(q);
  pl25Begin(q.x, q.y); pl25Fade(q, q.x, q.y, 36, 76); P.fl = tb25Flash(q);
  if (q.dead) { P.ga = 0.4 + 0.2 * Math.sin(t * 3 + q.ph); pl25Cell('tb-wreck', 0); pl25End(); return; }
  P.ga = Math.sin(t * 4 + q.ph) > 0 ? 0.9 : 0.4; pl25Cell('tb-base', 0); const st = Math.floor(t * 9) & 1, a = q.rot; // the pairs kick in turn
  P.ga = 0.8; if (fire) { const k = st ? 1.8 : 0.6; pl25Turn('tb-flak', a, 32, -Math.cos(a) * k, -Math.sin(a) * k, 0); } else pl25Turn('tb-flak', a, 32); P.fl = 0;
  if (fire && !P.shade) P.meta['tb-flak'].muzzle.forEach((m, k) => { if ((k & 1) === st) pl25Lamp(a, m, '255,200,110', 13, 0.6); });
  pl25End();
  if (fire && !P.shade && q.t25st !== st && g25On()) P.meta['tb-flak'].muzzle.forEach((m, k) => { if (k === st * 3) { const c = Math.cos(a), s = Math.sin(a); fx25Muzzle(q.x + m[0] * c - m[1] * s, q.y + m[0] * s + m[1] * c, m[2], a, false, '#ffd890', 'a'); } });
  if (!P.shade) q.t25st = fire ? st : -1;
}
function drawPit25(q) {
  const P = PL25, t = G.t, k = q.kick || 0; if (P.shade) site25Hit(q);
  pl25Begin(q.x, q.y); pl25Fade(q, q.x, q.y, 38, 36); P.fl = tb25Flash(q);
  if (q.dead) { P.ga = 0.4 + 0.2 * Math.sin(t * 3 + q.ph); pl25Cell('tb-wreck', 1); pl25End(); return; }
  P.ga = Math.sin(t * 3 + q.ph) > 0 ? 0.8 : 0.3; pl25Cell('tb-base', 1); const r = k * k * 7, c = Math.cos(q.aim), s = Math.sin(q.aim), d = P.meta['tb-tube'].dir; // recoil runs back down the barrel
  P.ga = 0.6; pl25Turn('tb-tube', q.aim, 32, -c * d[0] * r, -s * d[0] * r, -d[2] * r); P.fl = 0; if (k > 0.5) pl25Lamp(q.aim, P.meta['tb-tube'].muzzle, '255,190,110', 40 * k, k - 0.3); pl25End();
}
function drawPylon25(q) {
  const P = PL25, t = G.t, live = !q.dead && !q.off, L = P.meta['tb-lamp']; if (P.shade) site25Hit(q);
  pl25Begin(q.x, q.y); pl25Fade(q, q.x, q.y, 20, 118); P.fl = tb25Flash(q);
  if (q.dead) { P.ga = 0.4 + 0.2 * Math.sin(t * 3 + q.ph); pl25Cell('tb-wreck', 2); pl25End(); return; }
  P.ga = live ? (Math.sin(t * 6 + q.ph) > 0 ? 0.9 : 0.35) : 0; pl25Cell('tb-base', 2);
  if (!live) pl25Cell('tb-lamp', L.n + pl25Yaw(q.sweep, L.off));
  else { P.ga = 1; pl25Turn('tb-lamp', q.sweep, L.n); P.fl = 0; const face = 0.35 + 0.65 * Math.max(0, Math.sin(q.sweep)); pl25Lamp(q.sweep, L.lamp, q.lock > 0 ? '255,80,60' : '255,232,170', 34, 0.8 * face); }
  P.fl = 0; pl25End();
}
function drawWatchBeam25(q) { // the light itself, from the lamp down to the ground it sweeps
  const m = pl25At(q.sweep, PL25.meta['tb-lamp'].lamp), al = q.lock > 0, X = q.x + m.wx, Y = tb25G(q.x, q.y, 0) + m.wy + v25Lift(126), D = WATCH_R * 0.62, col = al ? '255,80,60' : '255,232,170', gy = tb25G(q.x, q.y, 0);
  const cx = q.x + Math.cos(q.sweep) * D, cy = gy + Math.sin(q.sweep) * D, g = ctx.createRadialGradient(X, Y, 4, X, Y, Math.hypot(cx - X, cy - Y) || 1), go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter';
  const s = (0.35 + 0.65 * DN.dark) * (0.8 + 0.4 * (q.meter || 0)); g.addColorStop(0, 'rgba(' + col + ',' + 0.5 * s + ')'); g.addColorStop(0.35, 'rgba(' + col + ',' + 0.16 * s + ')'); g.addColorStop(1, 'rgba(' + col + ',0)'); ctx.fillStyle = g;
  const e = i => { const a = q.sweep - WATCH_HALF + i / 8 * WATCH_HALF * 2; ctx.lineTo(q.x + Math.cos(a) * D, gy + Math.sin(a) * D); }; ctx.beginPath(); ctx.moveTo(X, Y); for (let i = 0; i <= 8; i++) e(i); ctx.closePath(); ctx.fill(); ctx.globalCompositeOperation = go;
}
function drawTbConsole25(c) {
  const P = PL25, q = c.q, live = !q.dead && !q.off, near = d2(G.player.x, G.player.y, c.x, c.y) < 44 * 44; if (P.shade && live && near) pods25Ring(c.x, c.y, 20, 'rgba(255,240,160,.7)', 2);
  pl25Begin(c.x, c.y); P.ga = near ? 1 : 0.6 + 0.3 * Math.sin(G.t * 5); pl25Cell('tb-con', q.dead ? 2 : q.off ? 1 : 0); pl25End();
}
function drawWatchMeter25(q) { // the spotting meter: an eye that fills
  const f = clamp(q.meter, 0, 1), y = tb25G(q.x, q.y, 192); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.beginPath(); ctx.ellipse(q.x, y, 15, 9, 0, 0, TAU); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.ellipse(q.x, y, 15, 9, 0, 0, TAU); ctx.clip(); ctx.fillStyle = f > 0.7 ? '#ff4a3a' : '#ffd84a'; ctx.fillRect(q.x - 15, y - 9, 30 * f, 18); ctx.restore(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(q.x, y, 15, 9, 0, 0, TAU); ctx.stroke();
}
function drawTitheLabel25(q) {
  const [txt, col] = outText(q, d2(G.player.x, G.player.y, q.x, q.y)), fort = q.k === 'fort', y = tb25G(q.x, q.y, fort ? 48 : q.k === 'aa' ? 112 : q.k === 'mortar' ? 82 : 152);
  ctx.font = '700 12px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(txt, q.x, y); ctx.fillStyle = col; ctx.fillText(txt, q.x, y);
  if (!fort && q.hp < q.max && !q.off) { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(q.x - 24, y + 6, 48, 5); ctx.fillStyle = OUT_DEF[q.k].col; ctx.fillRect(q.x - 24, y + 6, 48 * clamp(q.hp / q.max, 0, 1), 5); }
}
pl25Shadows('drawFab25', 'drawVent25', 'drawFlak25', 'drawPit25', 'drawPylon25', 'drawTbConsole25', 'drawToss25', 'drawFence25', 'drawFencePost25', 'drawSiteCrate25');

/* ---------- shots and destruction ---------- */
function tb25Kill(q) { // outKill, on top of its own blast: the head is thrown off, the magazine cooks off, the wreck burns
  if (q.fac !== 'tithe' || !tb25On()) return; tb25Toss(q.k === 'aa' ? 'tb-flak' : q.k === 'mortar' ? 'tb-tube' : 'tb-lamp', q.x, q.y, q.k === 'aa' ? q.rot : q.k === 'mortar' ? q.aim : q.sweep);
  if (q.k !== 'watch') TB25.later.push({ t: 0.3, f: () => { tb25Boom(q.x + 16, q.y + 8, 14, 44, 'a'); AU.play('boom', 0, q.x, q.y); } }, { t: 0.55, f: () => tb25Boom(q.x - 18, q.y - 4, 14, 36, 'a') });
  TB25.later.push({ t: 0.7, f: () => { tb25Burn(q.x - 10, q.y + 12, 12, 11); tb25Burn(q.x + 14, q.y + 2, 9, 9); } }); for (let i = 0; i < 9; i++) tb25Chunk(q.x, q.y, 30);
}
function tb25Fire(q) { // outMortar: flash and smoke leave the tube, not the ground
  if (q.fac !== 'tithe' || !tb25On()) return false; const m = PL25.meta['tb-tube'].muzzle, c = Math.cos(q.aim), s = Math.sin(q.aim), x = q.x + c * m[0], y = q.y + s * m[0];
  if (g25On()) { fx25Light(x, y, m[2] + 8, 210, 255, 200, 130, 1.4, 0.2); const f = fx25P(FX25_FLASH, x, y, m[2] + 9, 0, 0, 0, 0.09, 20, 30); f.tex = 'dot'; f.g = 214; f.b = 150; f.a = 0.9; f.fout = 0; } else addLight(x, y + v25Lift(m[2]), 200, '255,200,130', 0.2, 1);
  for (let i = 0; i < 7; i++) { const p = tb25Smoke(x, y, m[2] + 4 + i * 3, 5 + i, 150, 0.5, 60 + i * 14); if (g25On()) { p.vx = c * 30; p.vy = s * 30; p.drag = 2; } }
  if (g25On()) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, d = fx25Dust(q.x + Math.cos(a) * 26, q.y + Math.sin(a) * 26, 8, 24, 0.8, 0.35); d.vx = Math.cos(a) * 70; d.vy = Math.sin(a) * 70; }
  return true;
}
function tb25Pod(q, n) { // where flak round n leaves the barrels, as world x, y; null = the old place
  if (q.fac !== 'tithe' || !tb25On()) return null; const M = PL25.meta['tb-flak'].muzzle, m = M[((n % 4) + 4) % 4], c = Math.cos(q.rot), s = Math.sin(q.rot), p = TB25.pt; p.x = q.x + m[0] * c - m[1] * s; p.y = tb25G(q.x, q.y, m[2]) + m[0] * s + m[1] * c; return p;
}
const tb25Head = () => tb25On() ? 62 : 20; // height a mortar shell starts at

/* ---------- light: L = light map, E = glow map (the atlases carry their own glow) ---------- */
function tb25L(L, x, y, z, r, c, a) { L(x, tb25G(x, y, z), r, c, a * (0.2 + 0.8 * DN.dark)); } // weak by day: the light map is near white then
function tb25FabLights(n, L) { // machLights
  if (!tb25On()) return false; const pu = 0.6 + 0.4 * Math.sin(n.pulse || 0);
  if (n.dead) { tb25L(L, n.x, n.y, 14, 130, '255,90,40', 0.35 + 0.1 * Math.sin(G.t * 9)); return true; }
  tb25L(L, n.x, n.y, 60, 190, '255,110,40', 0.55 * pu); for (const h of n.holes) if (!h.dead) tb25L(L, h.x + Math.cos(h.ang) * 18, h.y + Math.sin(h.ang) * 18, 6, 78, '255,80,45', 0.45 + 0.4 * Math.min(1, (h.open || 0) * 4)); return true;
}
function tb25Lights(q, L) { // outLights
  if (q.fac !== 'tithe' || !tb25On()) return false; const t = G.t;
  if (q.k === 'fort') { for (const p of tb25Parts(q)) if (p.n === 'tb-tower') tb25L(L, p.x, p.y, 60, 130, '255,90,60', 0.4); else if (p.n === 'tb-gate') tb25L(L, p.x, p.y, 8, p.i ? 130 : 80, '255,190,110', 0.45); if (!q.open) tb25L(L, q.x, q.y, 10, 90, '255,224,138', 0.3); return true; }
  if (q.dead) { tb25L(L, q.x, q.y, 10, 100, '255,120,60', 0.3 + 0.1 * Math.sin(t * 9 + q.ph)); return true; }
  if (q.k === 'aa') { tb25L(L, q.x, q.y, 20, 150, '255,80,60', 0.4); if (q.fireT > 0) L(q.x, tb25G(q.x, q.y, 80), 210, '255,200,120', 0.18 * Math.abs(Math.sin(t * 25))); }
  else if (q.k === 'mortar') tb25L(L, q.x, q.y, 20, 120, '255,200,130', 0.35 + q.kick * 0.5);
  else { if (!q.off) { const col = q.lock > 0 ? '255,80,60' : '255,236,170'; for (const d of [120, 260, 400]) L(q.x + Math.cos(q.sweep) * d, tb25G(q.x, q.y, 0) + Math.sin(q.sweep) * d, 70 + d * 0.35, col, (0.4 - d / 1600) * (0.35 + 0.65 * DN.dark)); } tb25L(L, q.con.x, q.con.y, 16, 50, q.off ? '90,255,140' : '255,216,90', 0.4); }
  return true;
}

/* ---------- Dead Circuit: decks and armour fences (drawCircuit) ---------- */
function tb25Deck(o) { // on relief ground it is in the tiles
  if (!tb25GridOn()) return false; tb25Miss(G.world); if (!t25Ready(G.world)) tb25Slab(ctx, 'tb-deck', 0, o.x, o.y, 1); return true;
}
function tb25Gate(g) { // true = drawn
  if (!tb25GridOn()) return false; if (g.hp < (g.hp25 == null ? g.max : g.hp25)) g.fl25 = 0.4; g.hp25 = g.hp; g.fl25 = Math.max(0, (g.fl25 || 0) - 0.03);
  if (!g.posts25) g.posts25 = [-1, 1].map(s => ({ x: g.x - s * 84 * g.sa, y: g.y + s * 84 * g.ca, g }));
  for (const b of g.blocks) v25Put(drawFence25, b); for (const p of g.posts25) v25Put(drawFencePost25, p); return true;
}
/* deck and gate words go over everything, or the uplink standing there would hide them */
function tb25Words(o, text, x, y, col, hp) { if (!V25.on) return false; const l = o.lab25 || (o.lab25 = {}); l.text = text; l.x = x; l.y = y; l.col = col; l.hp = hp; V25Q.add(SI25.top, drawWords25, l); return true; }
function drawWords25(l) { deckLabel(l.text, l.x, l.y, l.col); if (l.hp < 1) bar(l.x, l.y + 8, 52, l.hp, '#ffc13b'); }
function drawFence25(b) { const g = b.gate, P = PL25; pl25Begin(b.x, b.y); pl25Fade(b, b.x, b.y, 12, g.broken ? 6 : 44); P.fl = g.fl25 || 0; P.ga = 0.7; pl25Cell('tb-fence', (g.broken ? 2 : g.hp < g.max * 0.5 ? 1 : 0) * 32 + pl25Yaw(g.a, 32)); P.fl = 0; pl25End(); }
function drawFencePost25(p) { const g = p.g, on = !g.broken && Math.sin(G.t * 4 + p.x) > -0.3; pl25Begin(p.x, p.y); pl25Fade(p, p.x, p.y, 8, 56); PL25.ga = on ? 0.9 : 0.2; pl25Cell('tb-fpost', g.broken ? 1 : 0); if (on) pl25Lamp(0, [0, 0, 60], '255,130,60', 13, 0.7); pl25End(); }
