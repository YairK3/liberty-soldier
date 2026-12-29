/* 2.5D player side: mission structures, colonists, battle props and points of interest (see 07p-player25.js).
   Every pl25* function here replaces one old draw function through a hook at its top. A platform the soldier can walk on is laid down in
   the shadow pass, before every body; the parts of it that stand up are cut out of the same picture (pl25Cut) and join the depth queue
   as bands, so he passes in front of or behind each of them. Ground rings are drawn in the shadow pass too, so they lie under everything. */
const MIS25 = { cut: {}, meta: (n, k) => { const m = PL25.meta[n]; return m && m[k]; } };

/* ---------- shared helpers ---------- */
/* Bands of an atlas: only the pixels higher than zmin whose ground point lies between B[k][0] and B[k][1] (y from the origin); B[k][2] =
   where the band stands for the depth sort. Built once from the height layer (GPU renderer only; null = none, draw without them). */
function pl25Cut(name, zmin, B) {
  if (MIS25.cut[name] && PAINT.img['p25/' + name + '^0']) return MIS25.cut[name]; const A = PL25.at[name], im = LIT25.on && A && A.f.h && pimg(A.f.c), hi = im && pimg(A.f.h); if (!hi) return null;
  const W = im.naturalWidth, H = im.naturalHeight, px = i => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); if (i) g.drawImage(i, 0, 0, W, H); return [c, g]; };
  const src = px(im)[1].getImageData(0, 0, W, H).data, hd = px(hi)[1].getImageData(0, 0, W, H).data, out = B.map(() => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }), dat = out.map(c => c.getContext('2d').createImageData(W, H));
  for (const c of A.cells) for (let y = 0; y < c[3]; y++) for (let x = 0; x < c[2]; x++) {
    const i = ((c[1] + y) * W + c[0] + x) * 4; if (!src[i + 3]) continue; const z = hd[i] / 255 * A.zmax; if (z < zmin) continue;
    const gy = ((y - c[5]) / A.ppu + z * V25.KZ) / V25.KY; let k = 0; while (k < B.length - 1 && gy >= B[k][1]) k++;
    const d = dat[k].data; d[i] = src[i]; d[i + 1] = src[i + 1]; d[i + 2] = src[i + 2]; d[i + 3] = src[i + 3]; }
  return MIS25.cut[name] = B.map((b, k) => { const n = name + '^' + k, c = out[k]; c.getContext('2d').putImageData(dat[k], 0, 0); c.ok = c.complete = true; c.naturalWidth = W; c.naturalHeight = H; PAINT.img['p25/' + n] = c;
    PL25.at[n] = Object.assign({}, A, { f: { c: 'p25/' + n, n: A.f.n, h: A.f.h }, name: n, sh: false, scells: [], cut: true }); return { n, y: b[2], k }; });
}
function pl25Flat(name, i, ga) { // shadow and body of a thing lying on the ground, now (from the shadow pass or straight from draw)
  const P = PL25, s = P.shade; P.shade = true; pl25Cell(name, i); P.shade = false; P.ga = ga == null ? 0.85 : ga; pl25Cell(name, i); P.ga = 0.85; P.shade = s;
}
/* a slowly turning dish: a short mix from one cell to the next, so it doesn't tick (long mixes show a ghost) */
function pl25Turn(name, ang, n, dx, dy, dz) {
  const P = PL25; if (P.shade) return pl25Cell(name, pl25Yaw(ang, n), dx, dy, dz);
  let f = ang / TAU * n; f -= Math.floor(f / n) * n; const i = Math.floor(f) % n, t = clamp((f - Math.floor(f) - 0.32) / 0.36, 0, 1); pl25Cell(name, t === 1 ? (i + 1) % n : i, dx, dy, dz); if (t === 0 || t === 1) return;
  const a = P.a, g = P.ga, h = P.nh; P.a = a * t; P.ga = 0; P.nh = false; pl25Cell(name, (i + 1) % n, dx, dy, dz); P.a = a; P.ga = g; P.nh = h;
}
function pl25Label(txt, x, y, h, col, f) { pobLabel(txt, x, y + v25Lift(groundZ(x, y) + h), col, f); } // over something h tall, in the world frame
function pl25Prog(x, y, r, f, col, lw) { const gy = y + v25Lift(groundZ(x, y)); ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.lineWidth = lw; ctx.beginPath(); ctx.arc(x, gy, r, 0, TAU); ctx.stroke(); ctx.strokeStyle = col; ctx.beginPath(); ctx.arc(x, gy, r, -Math.PI / 2, -Math.PI / 2 + f * TAU); ctx.stroke(); }
const pl25Near = (o, r) => d2(G.player.x, G.player.y, o.x, o.y) < r * r;

/* ---------- uplink ---------- */
const UP25_B = [[-999, -20, -28], [-20, 5, -8], [5, 999, 16]]; // back lamps and cooler, dish tower, console and generator
function pl25Terminal(t) {
  if (!pl25Ok('obj-uplink', 'obj-dish')) return false;
  const P = PL25, i = t.done ? 2 : t.unlocked ? 1 : 0, at = MIS25.meta('obj-dish', 'at'), ga = i ? 0.8 : Math.sin(G.t * 4) > 0 ? 0.9 : 0.25;
  if (P.shade) {
    pl25Begin(t.x, t.y); pl25Flat('obj-uplink', i, ga); pl25End();
    pl25Begin(t.x + at[0], t.y + at[1]); pl25Cell('obj-dish', pl25Yaw(up25Dish(t), 32)); pl25End();
    const B = pl25Cut('obj-uplink', 11, UP25_B); if (B) for (const b of B) V25Q.add(v25Key(t.y + b.y), pl25UpBand, t, b);
    return true;
  }
  if (!MIS25.cut['obj-uplink']) { up25Mast(t); up25Letter(t); }
  const x = t.x, y = t.y;
  pl25Begin(x, y); const on = t.done || Math.sin(G.t * 5) > 0; if (on) for (const m of MIS25.meta('obj-uplink', 'beacons')) pl25Lamp(0, m, t.done ? '90,255,150' : '255,70,50', 7, 0.9); pl25End();
  if (!t.done && t.inside && !t.unlocked && !G.termPanel) pl25Label(usePrompt() + ' ACTIVATE UPLINK', x, y - 14, 138, '#ffd23c');
}
function up25Dish(t) { return t.done ? 0.6 : t.unlocked ? G.t * 0.8 : 0.2; }
function up25Mast(t) { // the dish on its tower, and the data beam once it is done
  const at = MIS25.meta('obj-dish', 'at'), x = t.x + at[0], y = t.y + at[1]; pl25Begin(x, y); pl25Fade(t, x, y, 18, 96); PL25.ga = t.unlocked || t.done ? 0.85 : 0.3; pl25Turn('obj-dish', up25Dish(t), 32); pl25End();
  if (t.done) drawBeam(x, y + v25Lift(groundZ(x, y) + 88), '120,255,170', 0.35);
}
function up25Letter(t) { const T = V25T.on; V25T.on = false; /* painted on the slab: it stays under whoever stands there */ ctx.font = 'bold 13px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; const y = t.y + 40 + v25Lift(groundZ(t.x, t.y) + 7); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillText(t.label, t.x + 1, y + 1); ctx.fillStyle = '#e8ecf1'; ctx.fillText(t.label, t.x, y); V25T.on = T; }
function pl25UpBand(t, b) {
  pl25Begin(t.x, t.y); if (b.k === 1) pl25Fade(t, t.x + 12, t.y - 11, 18, 96); pl25Cell(b.n, t.done ? 2 : t.unlocked ? 1 : 0); pl25End(); if (b.k === 1) up25Mast(t);
  if (b.k === 2) up25Letter(t);
}

/* ---------- Warden relay and cores ---------- */
function pl25Relay(g) {
  if (!pl25Ok('obj-relay', 'obj-rotor', 'obj-core')) return false;
  const P = PL25, t = G.t, st = g.done ? 2 : g.active ? 1 : 0, col = g.done ? '80,220,140' : '79,195,255', spin = g.done ? t * 6 : g.active ? t * (1 + g.spin * 5) : 0.4;
  pl25Begin(g.x, g.y); pl25Fade(g, g.x, g.y - 6, 40, 60);
  P.ga = st === 1 ? 0.7 + 0.25 * Math.sin(t * 4) : 0.85; pl25Cell('obj-relay', st);
  const f = spin / (TAU / 3); pl25Cell('obj-rotor', st * 10 + Math.floor((f - Math.floor(f)) * 10) % 10, 0, -2, 0);
  const S = MIS25.meta('obj-relay', 'sockets'); for (let k = 0; k < g.cells && k < 3; k++) { P.ga = 0.85; pl25Cell('obj-core', (Math.floor(t * 6) + k * 3) % 8, S[k][0], S[k][1], S[k][2]); }
  if (st) pl25Lamp(0, MIS25.meta('obj-relay', 'heart'), col, 26, 0.35);
  pl25End(); if (P.shade) return;
  if (pl25Near(g, 260)) pl25Label(g.done ? 'WARDEN RELAY ONLINE' : 'WARDEN RELAY ' + g.cells + '/3', g.x, g.y, 138, 'rgb(' + col + ')');
}
function pl25Core(c) {
  if (!pl25Ok('obj-core')) return false; const h = 2 + Math.sin(G.t * 2.4 + c.x) * 1.5; // it hums a little above the dust
  pl25Begin(c.x, c.y, h); pl25Cell('obj-core', Math.floor(G.t * 6) % 8); pl25End();
}
function drawCore25(c) { // queued from drawObjectives (06b)
  if (!pl25Hook(pl25Core, c) && !paintCell(c.x, c.y, 1)) drawCell(c.x, c.y, 1); if (PL25.shade) return;
  pl25Label(c.dropped ? 'RECOVER CORE' : 'WARDEN CORE', c.x, c.y, 40, '#5affc8');
}

/* ---------- listening post ---------- */
function pl25Post(po) {
  if (!pl25Ok('obj-post')) return false;
  pl25Begin(po.x, po.y); pl25Cell('obj-post', po.done ? 2 : po.planting ? 1 : 0);
  if (po.done && Math.sin(G.t * 6) > 0) pl25Lamp(0, MIS25.meta('obj-post', 'lamp'), '160,210,255', 9, 1); pl25End();
}
function drawPost25(po) { // queued from drawObjectives (06b)
  if (!pl25Hook(pl25Post, po)) paintPost(po); if (PL25.shade) { if (po.planting && !po.done) pl25Prog(po.x, po.y, 26, po.prog, '#9fd0ff', 4); return; }
  if (!po.done && pl25Near(po, 120)) pl25Label(po.planting ? 'PLANTING… STAY HIDDEN' : pl25Near(po, 40) ? usePrompt() + ' PLANT LISTENING POST' : 'LISTENING POST', po.x, po.y, po.planting ? 92 : 26, '#9fd0ff');
}

/* ---------- evacuation ---------- */
function pl25Shelter(E) {
  if (!pl25Ok('obj-shelter', 'obj-shdoor')) return false;
  const P = PL25, i = pl25Yaw(E.ang, 16), a = i / 16 * TAU, op = E.doorT || 0, st = op < 0.17 ? 0 : op < 0.5 ? 1 : op < 0.85 ? 2 : 3;
  pl25Begin(E.x, E.y); pl25Fade(E, E.x, E.y, 50, 70); pl25Cell('obj-shelter', i); if (P.shade) { pl25End(); return; }
  if (st < 3) pl25Cell('obj-shdoor', st * 16 + i);
  if (Math.sin(a) > -0.45) pl25Lamp(a, MIS25.meta('obj-shelter', 'lamp'), E.open ? '90,255,138' : '255,90,60', 9, 1);
  if (Math.sin(G.t * 4) > 0) pl25Lamp(a, MIS25.meta('obj-shelter', 'antenna'), '255,90,60', 7, 1); pl25End();
  if (E.open && E.left > 0 && pl25Near(E, 400)) pl25Label(E.left + ' INSIDE', E.x, E.y, 146, '#9ad8ff');
}
function pl25Console(c) {
  const E = G.world.evac; if (!E || !pl25Ok('obj-console')) return false; const P = PL25;
  pl25Begin(c.x, c.y); P.ga = E.open || E.unlocked || Math.sin(G.t * 5) > 0 ? 0.85 : 0.25; pl25Cell('obj-console', E.open ? 2 : E.unlocked ? 1 : 0); pl25End(); if (P.shade) return;
  if (!E.open && !G.termPanel && pl25Near(E, 300)) pl25Label(pl25Near(c, 46) ? usePrompt() + ' OPEN THE SHELTER' : 'SHELTER CONSOLE', c.x, c.y, 58, '#ffd23c');
}
function drawConsole25(c) { pl25Hook(pl25Console, c); }
/* the pad lies on the ground; the lifter and the people waiting on it join the queue */
function pl25LiftPad(E) {
  if (!pl25Ok('obj-liftpad', 'obj-lifter', 'obj-shelter', 'obj-shdoor', 'obj-console', 'obj-colonist')) return false;
  const Q = E.pad; pl25Begin(Q.x, Q.y); pl25Flat('obj-liftpad', 0); pl25Lamp(((G.t * 4 | 0) % 8) / 8 * TAU, [58, 0, 9], '255,240,160', 9, 1); pl25End();
  for (const c of E.cols) if (c.st === 'board') V25Q.add(v25Key(c.by), pl25Boarder, c);
  V25Q.add(v25Key(Q.y + 8 * Math.sin(E.ang) + (pl25LifterUp(E.lift, 1) > 30 ? 160 : 0)), pl25Lifter, E); // in the air it passes over everybody
}
function pl25LifterUp(lf, hgt) { // height (or sideways drift) of the lifter above its pad; -1 = away
  if (lf.st === 'up') return lf.t * lf.t * (hgt ? 105 : 40); if (lf.st === 'back') { const k = Math.max(0, 2.2 - lf.t); return k * k * (hgt ? 105 : -40); } return lf.st === 'away' || lf.st === 'gone' ? -1 : 0;
}
function pl25Lifter(E) {
  const P = PL25, Q = E.pad, lf = E.lift, h = pl25LifterUp(lf, 1), dx = pl25LifterUp(lf, 0), i = pl25Yaw(E.ang, 16), a = i / 16 * TAU, ca = Math.cos(E.ang), sa = Math.sin(E.ang);
  if (h >= 0) { const fly = lf.st !== 'down';
    pl25Begin(Q.x + 8 * ca - dx * sa, Q.y + 8 * sa + dx * ca, 5 + h); if (P.shade) P.a = Math.max(0.25, 1 - h / 500); else if (!fly) pl25Fade(E.lift, Q.x, Q.y, 44, 50);
    pl25Cell('obj-lifter', (fly ? 16 : 0) + i);
    if (fly) for (const m of MIS25.meta('obj-lifter', 'thrusters')) pl25Lamp(a, m, '255,170,80', 15 + Math.random() * 4, 0.85);
    for (const m of MIS25.meta('obj-lifter', 'tail')) pl25Lamp(a, m, Math.sin(G.t * 6) > 0 ? '255,74,58' : '90,255,138', 6, 1); pl25End(); }
  if (!P.shade && E.open && pl25Near(Q, 450)) pl25Label('LIFTER PAD', Q.x, Q.y, h >= 0 && h < 60 ? 134 + h : 60, '#9ad8ff');
}
function pl25Colonist(c) { if (!pl25Ok('obj-colonist')) return false; if (c.st !== 'board') col25(c, c.x, c.y, 0); }
function pl25Boarder(c) { col25(c, c.bx, c.by, 5); }
function col25(c, x, y, z) {
  const P = PL25, board = z > 0; let ang = board ? Math.PI + (G.world.evac ? G.world.evac.ang : 0) : c.ang, pose = 0;
  if (c.st === 'dead') { const f = clamp(1 - (c.deadT - 20) / 10, 0, 1); if (f <= 0) return; pl25Begin(x, y); P.a = f; pl25Cell('obj-colonist', 96 + pl25Yaw(ang + 1.2, 16), 0, 0, 0, c.suit); pl25End(); return; }
  const cower = c.scare > 0 && !board;
  if (cower) { pose = 5; x += Math.sin(G.t * 50) * 0.8; } else if (!board && c.vx * c.vx + c.vy * c.vy > 64) { const f = c.anim / 3.42; pose = 1 + Math.floor((f - Math.floor(f)) * 4) % 4; } // anim grows 0.09 a unit walked, a stride is 38
  pl25Begin(x, y, z); if (c.flash > 0) P.fl = Math.min(1, c.flash * 6); pl25Cell('obj-colonist', pose * 16 + pl25Yaw(ang, 16), 0, 0, 0, c.suit); pl25End();
  if (P.shade || board) return; const top = y + v25Lift(groundZ(x, y) + (cower ? 46 : 60));
  if (c.hp < colMax() * 0.7) { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - 10, top, 20, 4); ctx.fillStyle = c.hp > colMax() * 0.4 ? '#9ad8ff' : '#ff6a4a'; ctx.fillRect(x - 10, top, 20 * clamp(c.hp / colMax(), 0, 1), 4); }
  if (cower) { ctx.fillStyle = '#fff2a0'; ctx.textAlign = 'center'; ctx.font = '800 14px "Barlow Condensed", sans-serif'; ctx.fillText('!', x, top - 3); }
}

/* ---------- Sunder charge ---------- */
function pl25Charge(C) {
  if (!pl25Ok('obj-charge')) return false; const P = PL25, t = G.t, blink = C.armed ? Math.sin(t * (C.t < 3 ? 40 : 16)) > 0 : Math.sin(t * 4) > 0;
  pl25Begin(C.x, C.y); P.ga = C.armed || blink ? 0.85 : 0.35; pl25Cell('obj-charge', C.armed ? (blink ? 1 : 2) : 0); if (P.shade) { pl25End(); return; }
  if (blink) pl25Lamp(0, MIS25.meta('obj-charge', 'lamp'), C.armed ? '255,50,30' : '255,178,30', C.armed ? 22 : 12, C.armed ? 0.9 : 0.5);
  const s = pl25At(0, MIS25.meta('obj-charge', 'screen')); ctx.fillStyle = '#140806'; ctx.fillRect(s.x - 8.5, s.y - 4, 17, 8); // its display
  ctx.fillStyle = C.armed ? '#ff4a2a' : '#ffb21e'; ctx.font = '800 8px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center'; ctx.fillText(C.armed ? '0:' + String(Math.max(0, Math.ceil(C.t))).padStart(2, '0') : 'SAFE', s.x, s.y + 2.9); pl25End();
  if (!C.armed && !G.termPanel && pl25Near(C, 220)) pl25Label(pl25Near(C, 48) ? usePrompt() + ' ARM THE CHARGE' : 'SUNDER CHARGE', C.x, C.y, 66, '#ffb21e');
}

/* ---------- battle props ---------- */
const PROP25 = { wreckpod: ['prop-pod', 16], brokensentry: ['prop-sentry', 16], bunker: ['prop-bunker', 8] };
function pl25Prop(pr) {
  const P = PL25, d = PROP25[pr.kind], n = d ? d[0] : 'prop-fallen'; if (!pl25Ok(n) || (!d && !pl25Ok('prop-flag'))) return false;
  pl25Begin(pr.x, pr.y); if (pr.kind === 'bunker') pl25Fade(pr, pr.x, pr.y, 30, 34); P.ga = 0.5 + 0.25 * Math.sin(G.t * 2.3 + pr.x); // embers breathe
  pl25Cell(n, pl25Yaw(pr.rot, d ? d[1] : 8), 0, 0, 0, d ? null : '#e8b830'); if (!d) pl25Cell('prop-flag', Math.floor((life25On() ? LF25.fp : G.t * 6) + pr.x) & 3); pl25End();
}

/* ---------- points of interest ---------- */
const BAT25_B = [[-999, -25, -48], [-25, 22, -4], [22, 999, 44]]; // sandbags behind, at the sides, racks and bags in front
function pl25Battery(q) {
  if (!pl25Ok('prop-batbase', 'prop-batgun', 'prop-shell')) return false;
  const P = PL25, ca = Math.cos(q.aim), sa = Math.sin(q.aim), kb = q.kick * 10;
  if (P.shade) {
    pl25Begin(q.x, q.y); pl25Flat('prop-batbase', 0); pl25Cell('prop-batgun', pl25Yaw(q.aim, 32), -ca * kb, -sa * kb); pl25End();
    if (q.flash > 0) { ctx.strokeStyle = 'rgba(255,200,120,' + Math.min(1, q.flash * 3) + ')'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(q.x, q.y + v25Lift(groundZ(q.x, q.y) + 9), 34, 0, TAU); ctx.stroke(); }
    const B = pl25Cut('prop-batbase', 12, BAT25_B); if (B) for (const b of B) V25Q.add(v25Key(q.y + b.y), pl25BatBand, q, b); return;
  }
  pl25Begin(q.x, q.y); pl25Fade(q, q.x, q.y, 30, 60); pl25Cell('prop-batgun', pl25Yaw(q.aim, 32), -ca * kb, -sa * kb); if (q.done) pl25Lamp(q.aim, MIS25.meta('prop-batgun', 'lamp'), '255,178,74', 8, 1); pl25End();
  if (!MIS25.cut['prop-batbase']) bat25Shells(q);
  if (pl25Near(q, 340)) pl25Label(q.done ? (G.bonus.salvo > 0 ? 'BATTERY READY · SALVO ' + G.bonus.salvo : 'GUN BATTERY') : 'GUN BATTERY ' + q.loaded + '/' + SHELLS + (poiCarried() ? ' · LOAD IT' : ' · FIND SHELLS'), q.x, q.y, 136, POI_DEF.battery.col);
}
function pl25BatBand(q, b) { pl25Begin(q.x, q.y); pl25Cell(b.n, 0); pl25End(); if (b.k === 2) bat25Shells(q); }
function bat25Shells(q) { // the rack in front: loaded shells, and a blinking frame round each empty slot
  const R = MIS25.meta('prop-batbase', 'rack'); pl25Begin(q.x, q.y);
  for (let k = 0; k < SHELLS && k < R.length; k++) { const r = R[k]; if (k < q.loaded) { pl25Cell('prop-shell', pl25Yaw(MIS25.meta('prop-batbase', 'rackYaw') || 0, 16), r[0], r[1], r[2] - 3.9); continue; }
    const m = pl25At(0, r); ctx.strokeStyle = 'rgba(255,178,74,' + (0.45 + 0.4 * Math.sin(G.t * 4 + k)) + ')'; ctx.lineWidth = 1.2; ctx.strokeRect(m.x - 5, m.y - 9, 10, 18); }
  pl25End();
}
/* a salvo round leaves the raised barrel: flash, smoke and light up at the muzzle (hook in poiBattery, 06d) */
function pl25BatShot(q) {
  if (!V25.on || !PL25.ready || !fx25On()) return false; const m = MIS25.meta('prop-batgun', 'muzzle'); if (!m) return false;
  const x = q.x + Math.cos(q.aim) * m[0], y = q.y + Math.sin(q.aim) * m[0]; fx25Muzzle(x, y, m[2], q.aim, true, null, 'b'); fx25Muzzle(x, y, m[2] + 4, q.aim, true, null, 'a'); return true;
}
function pl25ShellGnd(s) { if (!pl25Ok('prop-shellgnd')) return false; pl25Begin(s.x, s.y); pl25Cell('prop-shellgnd', pl25Yaw(s.rot, 8)); pl25End(); }
function drawShell25(s) { // queued from drawPoi (06d)
  if (PL25.shade) { const pu = 0.5 + 0.5 * Math.sin(G.t * 4 + s.rot); ctx.strokeStyle = 'rgba(255,178,74,' + (0.25 + 0.35 * pu) + ')'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(s.x, s.y + v25Lift(groundZ(s.x, s.y)), 18 + pu * 2, 0, TAU); ctx.stroke(); }
  if (!pl25Hook(pl25ShellGnd, s)) paintShell(s); if (PL25.shade) return;
  if (!carrying() && pl25Near(s, 200)) pl25Label('SHELL', s.x, s.y, 28, '#ffb24a');
}
function pl25Mast(q) {
  if (!pl25Ok('prop-mast', 'prop-dish')) return false; const P = PL25, t = G.t, live = q.on || q.done, spin = (q.done ? t * 1.6 : q.on ? t * (0.5 + q.prog * 3) : 0.6) - Math.PI / 2, y = q.y + v25Lift(groundZ(q.x, q.y));
  if (P.shade) { // the hold zone, its progress and the sweep, on the ground
    if (q.on && !q.done) { ctx.strokeStyle = 'rgba(127,224,255,.3)'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -t * 20; ctx.beginPath(); ctx.arc(q.x, y, MAST_HOLD, 0, TAU); ctx.stroke(); ctx.setLineDash([]); pl25Prog(q.x, q.y, 58, q.prog, '#7fe0ff', 5); }
    if (q.done) { const r = (t * 120) % 420; ctx.strokeStyle = 'rgba(127,224,255,' + 0.6 * (1 - r / 420) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(q.x, y, r, 0, TAU); ctx.stroke(); }
  }
  pl25Begin(q.x, q.y); pl25Fade(q, q.x, q.y, 32, 130); pl25Cell('prop-mast', 0); pl25Turn('prop-dish', spin, 32); if (P.shade) { pl25End(); return; }
  const s = pl25At(0, MIS25.meta('prop-mast', 'screen')), col = q.done ? '90,255,138' : q.on ? '127,224,255' : '255,210,60', on = live || Math.sin(t * 5) > 0;
  ctx.globalAlpha = P.a; ctx.fillStyle = on ? 'rgb(' + col + ')' : '#6a5a1a'; ctx.fillRect(s.x - 4, s.y - 2.5, 8, 5); ctx.globalAlpha = 1; if (on) pl25Lamp(0, MIS25.meta('prop-mast', 'screen'), col, 12, 0.6);
  if (live) pl25Lamp(spin, MIS25.meta('prop-dish', 'feed'), '127,224,255', 13, 1); pl25End();
  if (!live && pl25Near(q, 300)) pl25Label(pl25Near(q, 64) ? usePrompt() + ' POWER THE MAST' : 'SOUNDING MAST', q.x, q.y, 196, POI_DEF.mast.col); else if (q.done && pl25Near(q, 300)) pl25Label('MAST ONLINE', q.x, q.y, 196, POI_DEF.mast.col);
}
function pl25Vault(q) {
  if (!pl25Ok('prop-vault0', 'prop-vault1')) return false; const P = PL25, t = G.t, i = pl25Yaw(q.ang, 8), a = i / 8 * TAU, op = q.open ? q.openT || 0 : 0, face = Math.sin(a) > -0.1;
  pl25Begin(q.x, q.y); pl25Fade(q, q.x, q.y, 48, 70); P.ga = q.open ? 0.9 : 0.5 + 0.2 * Math.sin(t * 2);
  if (op < 1) { P.fl = q.flash > 0 ? Math.min(0.7, q.flash * 3) : 0; pl25Cell('prop-vault0', i); P.fl = 0; } if (op > 0) { const k = P.a; P.a = k * op; pl25Cell('prop-vault1', i); P.a = k; }
  if (P.shade) { pl25End(); return; }
  if (!q.open && face) { const dmg = 1 - clamp(q.hp / VAULT_HP, 0, 1); ctx.strokeStyle = 'rgba(14,10,8,.9)'; ctx.lineWidth = 1.3; // cracks over the door as blasts wear it down
    const o = MIS25.meta('prop-vault0', 'door'), pt = (r, b) => { const m = pl25At(a, [o[0] + 1, Math.cos(b) * r, o[2] + Math.sin(b) * r]); return m; };
    for (let k = 0; k < Math.ceil(dmg * 5); k++) { const b = k * 1.9 + 0.4; ctx.beginPath(); let m = pt(4, b); ctx.moveTo(m.x, m.y); m = pt(11, b + 0.3); ctx.lineTo(m.x, m.y); m = pt(18, b); ctx.lineTo(m.x, m.y); ctx.stroke(); } }
  if (face) pl25Lamp(a, MIS25.meta('prop-vault0', 'lamp'), q.open ? '90,255,138' : G.poiScan ? (Math.sin(t * 5) > 0 ? '224,184,255' : '90,58,106') : '255,74,58', 9, 1); pl25End();
  if (pl25Near(q, 320) && !G.termPanel) pl25Label(q.open ? 'STRONGBOX · OPEN' : pl25Near(q, 82) ? (G.poiScan ? usePrompt() + ' ENTER THE CODE' : 'SEALED · USE EXPLOSIVES') : 'WARDEN STRONGBOX', q.x, q.y, 120, POI_DEF.vault.col);
}
function pl25Wreck(q) {
  if (!pl25Ok('prop-wreck')) return false; const P = PL25, i = pl25Yaw(q.ang, 16), a = i / 16 * TAU;
  if (P.shade && q.on && !q.done) pl25Prog(q.x, q.y, 62, q.prog, '#b8e08a', 4);
  pl25Begin(q.x, q.y); pl25Fade(q, q.x, q.y, 34, 44); pl25Cell('prop-wreck', i); if (!q.done && Math.sin(G.t * 9 + q.ang) > 0.3) pl25Lamp(a, MIS25.meta('prop-wreck', 'spark'), '255,176,74', 8, 1); pl25End(); if (P.shade) return;
  if (pl25Near(q, 300)) pl25Label(q.done ? 'COURIER · EMPTY' : q.on ? 'SEARCHING…' : pl25Near(q, 70) ? usePrompt() + ' SEARCH THE WRECK' : 'DOWNED COURIER', q.x, q.y, 98, POI_DEF.wreck.col);
}
pl25Shadows('drawTerminal', 'drawGenerator', 'drawCore25', 'drawPost25', 'drawShelter', 'drawConsole25', 'pl25Lifter', 'pl25Boarder', 'drawColonist', 'drawCharge', 'drawProp', 'drawBattery', 'drawShell25', 'drawMast', 'drawVault', 'drawWreck');
