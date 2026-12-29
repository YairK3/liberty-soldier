/* 2.5D Swarm: everything that flies, burrows or splashes (the walking bodies are in 07q-swarm25.js). Off unless P25.on.
   Contexts are in the projected drawing frame: world units, a world point (x, y, z) is at (x, p25y(y, z)). Every function returns
   false when 2.5D is off or its art isn't there. Atlases and layout: tools/bake/swarm25-extras.js -> SWL25.flyer25, .burrower25,
   .bile25, .shield25; notes: docs/aaa/swarm25.md, "Air, ground and bile".
   sw25Flyer(g, a), sw25FlyerShadow(g, a)       the Descant (shadow in the ground pass, body after everything on the ground)
   sw25Mound(g, a), sw25Breach(g, a)            the Undertone under the crust; breaking out and digging in (true while it draws those)
   sw25Puddle(g, pu), sw25Splat(g, x, y, r, seed, alpha), sw25Glob(g, l), sw25GlobShadow(g, l)
   sw25Shield(g, a, before)                     the shield skitter's plate: call before and after the body
   sw25AirGlow(E, vis)                          glow map: flyer eyes, the swelling mound, globs */
function sw25AirFiles(b, T, w) { const L = SWL25, f = [], lit = typeof lit25Ctx === 'function', has = t => T.includes(t), q = (n, on) => { f.push(n); if (on && lit) f.push(n + '-nh'); };
  if (L.flyer25 && has('flyer')) { q('sw25-flyer25', L.flyer25.nh); f.push('sw25-flyer25-s'); }
  if (L.burrower25 && has('burrower')) { f.push('sw25-mound-' + b, 'sw25-mound-g', 'sw25-breach-' + b, 'sw25-clods-' + b); if (lit && L.burrower25.m.nh) f.push('sw25-mound-nh', 'sw25-breach-nh'); }
  if (L.bile25) q('sw25-bile', L.bile25.nh); if (L.shield25 && (!w || w.level >= 4)) { q('sw25-shield', L.shield25.nh); f.push('sw25-shield-s'); } return f; }
const SW25CR = { w: null, m: '', e: '', c: '' }; // the crust sheets of this planet
function sw25Crust() { const w = G.world, o = SW25CR; if (o.w !== w) { const b = paintBiomeOf(w); o.w = w; o.m = 'sw25-mound-' + b; o.e = 'sw25-breach-' + b; o.c = 'sw25-clods-' + b; } return o; }
const SW25A = { sx: SW25SUN[0], sy: SW25SUN[1], soft: null }; // the sun: a shadow falls this far per unit of height
function sw25AirIm(key, name) { return P25.on && SWL25[key] && paintOn() ? pimg(name) : null; }
const sw25Hash = n => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
const sw25Idx = (ang, n) => { const i = Math.round(ang / TAU * n) % n; return i < 0 ? i + n : i; };
function sw25Soft() { let c = SW25A.soft; if (c) return c; c = SW25A.soft = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  q.addColorStop(0, 'rgba(0,0,0,.8)'); q.addColorStop(0.45, 'rgba(0,0,0,.5)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); return c; }

/* ---------- Descant ---------- */
/* a.fw = wing phase, a.fy = drawn yaw, a.fr = atlas row; advanced once a frame however often it is drawn */
function sw25FlyStep(a, F) {
  const t = G.t; if (a.ft === t) return; const dt = t - a.ft, st = a.state; a.ft = t;
  if (!(dt > 0 && dt < 0.3)) { a.fy = a.ang; if (a.fw == null) a.fw = sw25Hash(a.leg || 0); }
  else { let e = a.ang - a.fy; e = Math.atan2(Math.sin(e), Math.cos(e)); a.fy += e * (1 - Math.exp(-dt * 16)); a.fw += dt * (st === 3 ? 10.5 : st === 1 ? 12 : 7.5); a.fw -= Math.floor(a.fw); }
  const k = Math.min(2 * F - 1, (a.fw * 2 * F) | 0); a.fr = st === 2 ? F : st === 1 && a.stT < 0.45 ? F + 1 : k < F ? k : 2 * F - 1 - k; // wings up .. down .. up; folded in a dive; flared in the screech
}
/* body centre above the ground: 0.42 R standing height + a.h, bobbing against the wing stroke */
function sw25FlyZ(a) { return (a.h || 0) + a.r * (0.42 + (a.state === 2 ? 0 : a.state === 1 ? 0.03 * Math.sin(G.t * 70) : -0.11 * Math.cos(a.fw * TAU))); }
function sw25FlyScale(a) { return a.emerge > 0 ? clamp(1 - a.emerge / 0.5, 0.05, 1) : 1; }
function sw25FlyerShadow(g, a) {
  const im = sw25AirIm('flyer25', 'sw25-flyer25-s'); if (!im) return false; const L = SWL25.flyer25, C = L.s.c; sw25FlyStep(a, L.flap);
  const z = sw25FlyZ(a), k = clamp((z - 8) / 62, 0, 1), i = sw25Idx(a.fy, L.n), S = L.s.w * a.r * sw25FlyScale(a) * (1 + 0.22 * k), ga = g.globalAlpha;
  const x = a.x + z * SW25A.sx - S / 2, y = p25y(a.y + z * SW25A.sy, 0) - S / 2, al = ga * (1 - 0.3 * k); // higher: further down-sun, wider, softer, fainter
  if (k < 0.98) { g.globalAlpha = al * (1 - k); sw25Put(g, im, 'sw25-flyer25-s', a.fr * L.n + i, L.n, C, x, y, S); }
  if (k > 0.02) { g.globalAlpha = al * k; sw25Put(g, im, 'sw25-flyer25-s', (a.fr + L.s.soft) * L.n + i, L.n, C, x, y, S); }
  g.globalAlpha = ga; return true;
}
function sw25Flyer(g, a) {
  const im = sw25AirIm('flyer25', 'sw25-flyer25'); if (!im) return false; const L = SWL25.flyer25, C = L.c; sw25FlyStep(a, L.flap);
  const n = L.n, i = sw25Idx(a.fy, n), S = L.w * a.r * sw25FlyScale(a), jo = bugJolt(a, a.r), x = a.x + jo.x, y = p25y(a.y + jo.y, sw25FlyZ(a) + jo.z), jr = jo.r, ga = g.globalAlpha, j = a.fr * n + i, nm = 'sw25-flyer25', th = i / n * TAU;
  // between two baked yaws the sprite leans the rest of the way (at most 7 degrees): reads as banking, and hides the steps
  let r = Math.atan2(Math.sin(a.fy) * P25.sp, Math.cos(a.fy)) - Math.atan2(Math.sin(th) * P25.sp, Math.cos(th)); r = Math.atan2(Math.sin(r), Math.cos(r));
  g.save(); g.translate(x, y); g.rotate(r + jr * 0.9);
  if (a.state === 2) for (let k = 2; k > 0; k--) { const d = k * a.r * 1.1; g.globalAlpha = ga * (0.34 - k * 0.11); sw25Put(g, im, nm, j, n, C, -a.chx * d - S / 2, -a.chy * d * P25.sp - d * 0.2 - S / 2, S); } // the stoop smears
  g.globalAlpha = ga; sw25Put(g, im, nm, j, n, C, -S / 2, -S / 2, S);
  if (L.nh && sw25Lit()) sw25PutShape(g, 'sw25-flyer25-nh', j, n, L.nh.c, -S / 2, -S / 2, S, SW25NH.z + sw25FlyZ(a) - L.z0 * S / L.w); // its shape for the light pass; the cell's centre is z0 radii up
  if (a.flash > 0) { g.globalAlpha = ga * Math.min(1, a.flash / 0.06) * 0.8; sw25PutSil(g, '25fl', im, nm, j, n, C, -S / 2, -S / 2, S); }
  if (a.burn > 0 || a.slow > 0 || a.state === 1) { const go = g.globalCompositeOperation, w = a.r * 1.6; g.globalCompositeOperation = 'lighter'; g.globalAlpha = ga * (a.state === 1 ? 0.16 + 0.12 * Math.sin(G.t * 40) : 0.45 + 0.2 * Math.sin(G.t * 25 + (a.leg || 0) * 7));
    g.drawImage(swDisc(a.slow > 0 && !(a.burn > 0) ? '120,220,70' : '255,120,30'), -w, -w, w * 2, w * 2); g.globalCompositeOperation = go; }
  g.restore(); g.globalAlpha = ga;
  if (a.stun > 0) { g.strokeStyle = 'rgba(140,220,255,' + (0.5 + 0.4 * Math.sin(G.t * 12)) + ')'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, a.r + 5, (a.r + 5) * P25.sp, 0, 0, TAU); g.stroke(); }
  return true;
}

/* ---------- Undertone ---------- */
function sw25MoundYaw(a, n) { // keeps its cell until it has clearly turned, so the crust doesn't flicker between two yaws
  const st = TAU / n; let e = a.mj == null ? 9 : a.ang - a.mj * st; e = Math.atan2(Math.sin(e), Math.cos(e)); if (a.mj == null || Math.abs(e) > st * 0.62) a.mj = sw25Idx(a.ang, n); return a.mj; }
function sw25MoundRow(a, m, sw) { return a.state === 1 ? m.move + Math.min(m.swell - 1, (sw * m.swell) | 0) : a.aggro ? ((G.t * 9 + (a.leg || 0) * 3) | 0) % m.move : 0; }
function sw25Mound(g, a) {
  const nm = sw25Crust().m, im = sw25AirIm('burrower25', nm); if (!im || !SWL25.burrower25.m) return false; const m = SWL25.burrower25.m, C = m.c, R = a.r, still = !a.aggro, t = G.t, leg = a.leg || 0;
  const sw = a.state === 1 ? 1 - clamp(a.stT / 0.7, 0, 1) : 0, i = sw25MoundYaw(a, m.n), row = sw25MoundRow(a, m, sw), S = m.w * R * (1 + 0.1 * sw), ga = g.globalAlpha;
  const jx = still ? 0 : Math.sin(t * 47 + leg) * (0.25 + sw * 1.2), jy = still ? 0 : Math.sin(t * 39 + leg * 2) * (0.2 + sw * 0.7), x = a.x + jx, y = p25y(a.y, 0) + jy;
  g.globalAlpha = ga * (still ? 0.75 : 1); sw25Put(g, im, nm, row * m.n + i, m.n, C, x - S / 2, y - m.ay * S, S);
  if (m.nh && sw25Lit() && !(a.emerge > 0)) sw25PutShape(g, 'sw25-mound-nh', row * m.n + i, m.n, m.nh, x - S / 2, y - m.ay * S, S, SW25NH.z);
  if (sw > 0) { const gl = pimg('sw25-mound-g'); if (gl) { const go = g.globalCompositeOperation, M = m.g; g.globalCompositeOperation = 'lighter'; g.globalAlpha = ga * sw * (0.35 + 0.25 * Math.sin(t * 34)); sw25Put(g, gl, 'sw25-mound-g', (row - m.move) * m.n + i, m.n, M, x - S / 2, y - m.ay * S, S); g.globalCompositeOperation = go; } }
  g.globalAlpha = ga; if (!still) sw25Clods(g, a, a.state === 1 ? 10 : 6, a.state === 1 ? 1.4 + sw : 1);
  return true;
}
/* clods thrown off the crust: each a little ballistic arc worked out from the clock alone */
function sw25Clods(g, a, n, pow) {
  const c = SWL25.burrower25.c, im = c && pimg(sw25Crust().c); if (!im) return; const R = a.r, ga = g.globalAlpha, sh = sw25Soft();
  for (let k = 0; k < n; k++) { const q = G.t * (1.5 + 0.5 * sw25Hash(k)) + k * 0.381 + (a.leg || 0), id = Math.floor(q), f = q - id, s = id * 7.3 + k * 1.9, an = sw25Hash(s) * TAU, d0 = R * (0.35 + 0.5 * sw25Hash(s + 1)), d = d0 + f * R * (0.6 + 0.9 * sw25Hash(s + 2)) * pow;
    const x = a.x + Math.cos(an) * d, y = a.y + Math.sin(an) * d, z = R * 0.3 * (1 - f) + 4 * f * (1 - f) * R * (0.5 + 0.9 * sw25Hash(s + 3)) * pow, w = c.w * R * (0.07 + 0.09 * sw25Hash(s + 4)), C = c.c;
    g.globalAlpha = ga * 0.5 * Math.min(1, (1 - f) * 5); g.drawImage(sh, x + z * SW25A.sx - w * 0.5, p25y(y + z * SW25A.sy, 0) - w * 0.3, w, w * 0.6);
    g.globalAlpha = ga * Math.min(1, (1 - f) * 5); g.drawImage(im, (((s * 3) | 0) % c.n) * C, 0, C, C, x - w / 2, p25y(y, z) - w / 2, w, w); }
  g.globalAlpha = ga;
}
const SW25BR = { out: 0.4, life: 3.5, dig: 0.6 }; // stT of the surfaced and digging states (updateBurrower)
function sw25Breach(g, a) { // bursting out (first moments of state 2) and digging back in (state 3)
  if (a.under || (a.state !== 2 && a.state !== 3)) return false; const u = a.state === 2 ? (SW25BR.life - a.stT) / SW25BR.out : clamp(a.stT / SW25BR.dig, 0, 0.999); if (u >= 1 || u < 0) return false;
  const nm = sw25Crust().e, im = sw25AirIm('burrower25', nm); if (!im || !SWL25.burrower25.e) return false; const e = SWL25.burrower25.e, C = e.c, f = Math.min(e.frames - 1, (u * e.frames) | 0), i = sw25Idx(a.ang, e.n), S = e.w * a.r; // no hurt flash: the cell holds its shadow and the crater too
  const x = a.x + (a.state === 3 ? Math.sin(G.t * 60) * 0.6 : 0), y = p25y(a.y, 0) - e.ay * S; sw25Put(g, im, nm, f * e.n + i, e.n, C, x - S / 2, y, S); if (e.nh && sw25Lit()) sw25PutShape(g, 'sw25-breach-nh', f * e.n + i, e.n, e.nh, x - S / 2, y, S, SW25NH.z);
  sw25Clods(g, a, 10, 1.7); return true;
}

/* ---------- bile ---------- */
function sw25BileCell(g, im, L, v, x, y, S, h) { g.drawImage(im, v * L.c, L.y, L.c, L.c, x - S / 2, y - S / 2, S, S);
  if (h != null && SWL25.bile25.nh && sw25Lit()) lit25Shape(g, pimg('sw25-bile-nh'), v * L.c / 2, L.y / 2, L.c / 2, L.c / 2, x - S / 2, y - S / 2, S, S, h); } // the cells are already foreshortened
function sw25Splat(g, x, y, r, seed, alpha) { const im = sw25AirIm('bile25', 'sw25-bile'); if (!im) return false; const L = SWL25.bile25.s, ga = g.globalAlpha; g.globalAlpha = ga * alpha; sw25BileCell(g, im, L, (sw25Hash(seed) * L.n) | 0, x, p25y(y, 0), r * L.w); g.globalAlpha = ga; return true; }
function sw25Puddle(g, pu) {
  const im = sw25AirIm('bile25', 'sw25-bile'); if (!im) return false; const L = SWL25.bile25.p, sd = (pu.x * 7 + pu.y * 3) % 6.28, age = (pu.max || 4) - pu.life, f = Math.min(1, pu.life), ga = g.globalAlpha, y0 = p25y(pu.y, 0);
  if (age < 0.5) sw25Splat(g, pu.x, pu.y, pu.r * 1.75 * (1 - 0.7 * Math.exp(-age * 22)), sd, Math.min(1, (0.5 - age) * 4)); // it hits as a splash, then runs together
  const v = (((pu.x * 13 + pu.y * 7) | 0) % L.n + L.n) % L.n; g.globalAlpha = ga * f * Math.min(1, 0.35 + age * 6); sw25BileCell(g, im, L, v, pu.x, y0, pu.r * L.w * 1.24 * (1 - 0.5 * Math.exp(-age * 9)), f > 0.6 && age > 0.1 ? SW25NH.z : null);
  g.lineWidth = 1; for (let k = 0; k < 3; k++) { const q = G.t * (0.9 + 0.2 * k) + sd + k * 0.37, id = Math.floor(q), t = q - id, an = sw25Hash(id + k * 9 + sd) * TAU, d = pu.r * 0.55 * sw25Hash(id * 3 + k), w = 0.8 + t * 3.2; // bubbles swell and pop
    g.globalAlpha = ga * f * 0.55 * (1 - t); g.strokeStyle = 'rgb(255,214,120)'; g.beginPath(); g.ellipse(pu.x + Math.cos(an) * d, y0 + Math.sin(an) * d * P25.sp - w * 0.3, w, w * 0.9, 0, 0, TAU); g.stroke(); }
  g.globalAlpha = ga; return true;
}
const SW25G = { top: 140, up: 14 }; // the arc of a lobbed glob: as high as today's, leaving from the mortar's mouth
const sw25GlobZ = f => Math.sin(f * Math.PI) * SW25G.top + SW25G.up * (1 - f);
function sw25GlobShadow(g, l) { if (!P25.on) return false; const f = l.t / l.flight, z = sw25GlobZ(f), w = 11 + z * 0.09, ga = g.globalAlpha; // runs ahead on the ground and closes in as the glob comes down
  g.globalAlpha = ga * (0.95 - 0.5 * z / 150); g.drawImage(sw25Soft(), lerp(l.sx, l.tx, f) + z * SW25A.sx - w, p25y(lerp(l.sy, l.ty, f) + z * SW25A.sy, 0) - w * P25.sp, w * 2, w * 2 * P25.sp); g.globalAlpha = ga; return true; }
function sw25Glob(g, l, noShadow) {
  const im = sw25AirIm('bile25', 'sw25-bile'); if (!im) return false; const L = SWL25.bile25.g, f = l.t / l.flight, ga = g.globalAlpha, sd = Math.abs(l.sx * 0.37 + l.sy) % 8; if (!noShadow) sw25GlobShadow(g, l);
  for (let k = 5; k >= 0; k--) { const q = f - k * 0.02; if (q < 0) continue; const z = sw25GlobZ(q), S = (k ? 15 - k * 2.1 : 25), v = ((G.t * 14 + sd + k * 3) | 0) % L.n; // drops torn off behind it
    g.globalAlpha = ga * (k ? 0.75 - k * 0.11 : 1); sw25BileCell(g, im, L, v, lerp(l.sx, l.tx, q), p25y(lerp(l.sy, l.ty, q), z) + k * k * 0.22, S, k ? null : SW25NH.z + z - S / L.w); }
  g.globalAlpha = ga; return true;
}

/* ---------- shield skitter ---------- */
/* Its shadow always goes under the body. Facing away from the camera the plate stands behind the body (drawn first); otherwise it is
   drawn last, with the parts the body hides already cut out of the cell. */
function sw25Shield(g, a, before) {
  const im = sw25AirIm('shield25', 'sw25-shield'); if (!im) return false; const L = SWL25.shield25, R = a.r, B = a.s25, yaw = B && B.t >= 0 ? B.yaw : a.ang, i = B && !before && B.j >= 0 && SWL25.angles === L.n ? B.j : sw25Idx(yaw, L.n), s = a.emerge > 0 ? clamp(1 - a.emerge / 0.5, 0.05, 1) : 1;
  const away = Math.sin(i / L.n * TAU) < -0.2, x = B && B.X ? B.X : a.x, y = B && B.Y ? B.Y : p25y(a.y, 0);
  if (before) { const sh = pimg('sw25-shield-s'), q = L.s, S = q.w * R * s; if (sh) sw25Put(g, sh, 'sw25-shield-s', i, L.cols, q.c, a.x - S / 2, p25y(a.y, 0) - q.ay * S, S); }
  if (away !== before) return true;
  const C = L.c, S = L.w * R * s, ga = g.globalAlpha; sw25Put(g, im, 'sw25-shield', i, L.cols, C, x - S / 2, y - L.ay * S, S);
  if (L.nh && s === 1 && sw25Lit()) sw25PutShape(g, 'sw25-shield-nh', i, L.cols, L.nh, x - S / 2, y - L.ay * S, S, SW25NH.z);
  if (a.flash > 0) { g.globalAlpha = ga * Math.min(1, a.flash / 0.06) * 0.7; sw25PutSil(g, '25sh', im, 'sw25-shield', i, L.cols, C, x - S / 2, y - L.ay * S, S); g.globalAlpha = ga; }
  return true;
}

/* ---------- glow map (E: projected drawing frame) ---------- */
function sw25AirGlow(E, vis) {
  if (!P25.on || !paintOn()) return false; const ga = E.globalAlpha, go = E.globalCompositeOperation; E.globalCompositeOperation = 'lighter';
  const m = SWL25.burrower25 && SWL25.burrower25.m, eye = swDisc('255,150,50');
  for (const a of G.aliens) { if (a.dead || a.hp <= 0 || (a.type !== 'flyer' && !(a.under && a.state === 1)) || !vis(a.x, a.y, a.r * 5)) continue;
    if (a.under) { const gl = m && pimg('sw25-mound-g'); if (!gl) continue; const sw = 1 - clamp(a.stT / 0.7, 0, 1), S = m.w * a.r * (1 + 0.1 * sw), M = m.g; E.globalAlpha = ga * sw; sw25Put(E, gl, 'sw25-mound-g', (sw25MoundRow(a, m, sw) - m.move) * m.n + sw25MoundYaw(a, m.n), m.n, M, a.x - S / 2, p25y(a.y, 0) - m.ay * S, S); continue; }
    if (!SWL25.flyer25 || a.emerge > 0.3 || a.fy == null) continue; const c = Math.cos(a.fy), s = Math.sin(a.fy), z = sw25FlyZ(a) + (a.state === 2 ? -0.35 : a.state === 1 ? 0.55 : 0.18) * a.r, w = a.r * (a.state === 1 ? 0.6 : 0.36); if (s < -0.5) continue; // eyes, unless it flies away from us
    E.globalAlpha = ga * clamp((s + 0.5) * 2, 0, 1) * 0.9; for (let k = -1; k < 2; k += 2) E.drawImage(eye, a.x + (c * 0.88 - s * 0.3 * k) * a.r - w, p25y(a.y + (s * 0.88 + c * 0.3 * k) * a.r, z) - w, w * 2, w * 2); }
  E.globalAlpha = ga * 0.8; for (const l of G.lobs) { const f = l.t / l.flight, x = lerp(l.sx, l.tx, f), y = lerp(l.sy, l.ty, f); if (vis(x, y, 180)) E.drawImage(eye, x - 15, p25y(y, sw25GlobZ(f)) - 15, 30, 30); }
  E.globalAlpha = ga; E.globalCompositeOperation = go; return true;
}
