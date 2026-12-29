/* ===================== 2.5D mission structures of the Swarm (added 2026-12-26) =====================
   The Belfry (w.roost), the spore tower (w.tower), the brood heart (w.heart) and the brood farm's eggs (w.clutch) in the tilted view.
   Baked by tools/bake/brood25.js with the hives' renderer; drawn with the pl25 helpers (07p-player25), like the installations in
   07r-sites25. Off (V25.on false) nothing here loads or draws.
   Hooks: brood25Hook at the top of drawRoost (06b), drawHeart (06c) and drawTower (07-art); brood25Nest and brood25Egg in drawObjectives
   (06b); brood25Light in objLights, m2Lights and renderLighting; brood25On in paintGlowObjectives (07h); brood25Y for the smoke and bursts
   (06, 06b); brood25Ground in t25Decals (07o-terrain25). The two queued draw functions run a shadow pass first (PL25.shade). */
/* BROOD25: written by tools/bake/brood25-table.mjs */
const BROOD25 = {
  'brood25-belfry': {ppu: 5,sppu: 2,zmax: 210,w: 1644,h: 1744,meta: [{throat: [-3.1,-2.3,156],vents: [[14.7,34.3,27.3],[-17.2,19.8,46.3],[22,21.9,63.5],[-1,22.3,82.4],[15.5,15.9,101.1]]},{throat: [3.1,-2.9,156],vents: [[-13.9,35.9,27.4],[11.7,24.7,46.1],[-23.7,19.2,63.6],[-6.3,21,82.4],[-10.7,15.2,100.9]]},{throat: [-3.1,-0.8,156],vents: [[16.8,33.5,27.5],[-11.3,22.2,46.1],[24.9,14.9,63.5],[5.1,17.8,82.2],[13.2,12.8,101]]},{throat: [3.1,2,156],vents: [[-22.7,27.8,27.5],[11.9,19.3,46.1],[-26.7,10.8,63.4],[-0.1,17.5,82.4],[-13.9,14.1,101.1]]},{}],cells: [[0,0,544,884,280,640],[546,0,554,864,292,644],[1102,0,540,856,272,636],[0,886,516,856,264,632],[518,886,714,492,320,254]],scells: [[0,0,552,448,152,280],[552,0,552,448,152,280],[1104,0,552,448,152,280],[1656,0,552,448,152,280],[0,448,552,448,152,280]],r: [56,58,54,50,71],top: [194,193,194,195,75]},
  'brood25-eggs': {ppu: 6,sppu: 3,zmax: 60,w: 1416,h: 296,meta: [{top: [2.1,2,38.5]},{top: [-3,2,39.8]},{top: [1,2,36.8]},{top: [-1.4,2,38.4]},{top: [1.6,2,37.5]},{top: [-2.4,2,36.8]}],cells: [[0,0,232,260,124,158],[234,0,216,248,96,162],[452,0,242,250,114,146],[696,0,228,248,124,156],[926,0,266,294,116,194],[1194,0,220,248,108,154]],scells: [[0,0,252,198,84,108],[252,0,252,198,84,108],[504,0,252,198,84,108],[756,0,252,198,84,108],[0,198,252,198,84,108],[252,198,252,198,84,108]],r: [21,20,21,20,19,19],top: [46,47,44,46,27,23]},
  'brood25-heart': {ppu: 5,sppu: 2,zmax: 110,w: 1620,h: 2092,meta: [{c: [0,2,43],vessels: [[0,0,88]]},{c: [0,2,43],vessels: [[0,0,88]]},{c: [0,2,43],vessels: [[0,0,88]]},{c: [0,2,43],vessels: [[0,0,88]]},{}],cells: [[0,0,808,694,404,430],[810,0,808,694,404,430],[0,696,808,694,404,430],[810,696,808,694,404,430],[0,1392,746,698,344,424]],scells: [[0,0,504,416,192,224],[504,0,504,416,192,224],[1008,0,504,416,192,224],[1512,0,504,416,192,224],[0,416,504,416,192,224]],r: [81,81,81,81,80],top: [97,97,97,97,97]},
  'brood25-tower': {ppu: 5,sppu: 2,zmax: 130,w: 1604,h: 950,meta: [{head: [7,3,87],spouts: [[11.5,3,123.2],[19.4,18.6,109.2],[-5.7,20.5,109.2],[-12.1,-8.9,110.7],[17,-15.9,110.7]],r: 18.5},{head: [-8,2,92],spouts: [[-6,5.9,127.2],[-16,19.5,113.4],[-28.7,-1.3,113.5],[-6.1,-19.7,115],[12.7,2.3,115]],r: 17.5},{head: [3,5,84],spouts: [[0.3,8.8,121.2],[-17.6,5.9,106.9],[-3.9,-16.3,106.9],[24.5,-3.7,108.4],[12.7,24.8,108.5]],r: 19.5},{},{}],cells: [[0,0,392,560,192,390],[394,0,366,568,180,414],[762,0,378,530,188,378],[1142,0,460,376,206,194],[0,570,474,378,254,188]],scells: [[0,0,408,320,120,192],[408,0,408,320,120,192],[816,0,408,320,120,192],[1224,0,408,320,120,192],[0,320,408,320,120,192]],r: [40,37,38,42,46],top: [124,128,122,48,44]},
};
/* end BROOD25 */
const BR25 = { ok: false, miss: null, top: 1e6 - 1, fly: [] };
if (V25.on) for (const n in BROOD25) { const A = PL25.at[n] = BROOD25[n]; A.name = n; A.set = 'brood'; A.cut = true; A.sh = false; A.f = { c: n, n: n + '-n', h: n + '-h', g: n + '-g', s: n + '-s' }; PL25.meta[n] = A.meta; } // cut: not in the player side's file list; the shadows are ours
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'brood25', files: (b, w) => { // the nest floor under them comes with sites25
  if (!V25.on || (w && w.faction && w.faction !== 'bugs')) return []; const lit = typeof lit25Enabled === 'function' && typeof GLX !== 'undefined' && GLX.on, out = [];
  for (const n in BROOD25) if (brood25Has(w, n)) for (const l in BROOD25[n].f) if (lit || (l !== 'n' && l !== 'h')) out.push(BROOD25[n].f[l]); return out; } });
const BR25_K = { 'brood25-belfry': 'roost', 'brood25-tower': 'tower', 'brood25-heart': 'heart', 'brood25-eggs': 'clutch' }; // sheet -> the world's structure
function brood25Has(w, n) { return !w || !!w[BR25_K[n]]; } // only what this planet has is loaded
function brood25Ready() { const w = G.world; if (BR25.ok === w) return true; let ok = true; for (const n in BROOD25) if (brood25Has(w, n) && (!pimg(n) || !pimg(n + '-s'))) ok = false; if (ok) BR25.ok = w; return ok; }
function brood25On() { return V25.on && P25.on && PL25.ready && paintOn() && brood25Ready(); }
function brood25Hook(fn, o) { return brood25On() ? pl25Hook(fn, o) : PL25.shade; } // true = drawn, or nothing to do in the shadow pass
const brood25Pick = (o, n) => Math.floor(t25Hash(Math.round(o.x), Math.round(o.y)) * n); // which variant stands here: by its place, so a planet always looks the same

/* ---------- the ground under them: a torn piece of the nest floor ---------- */
const BR25_S = { roost: 215, tower: 165, heart: 270, clutch: 235 };
function brood25Floor(o, k, g) { const im = site25Patch(), S = BR25_S[k]; if (!im) return; const ga = g.globalAlpha; g.globalAlpha = ga * 0.95; g.drawImage(im, o.x - S / 2, o.y - S / 2, S, S); g.globalAlpha = ga; }
function brood25Ground(w, g, near) { // t25Decals: into the terrain tiles
  for (const k in BR25_S) { const o = w[k]; if (o && near(o.x, o.y, BR25_S[k] * 0.55)) { if (brood25Ready()) brood25Floor(o, k, g); else BR25.miss = w; } }
}
function brood25Under(o, k) { // shadow pass: the floor on a planet without terrain tiles
  if (BR25.miss === G.world) { BR25.miss = null; gtStaleAll(); } // tiles baked before the art was in
  if (!t25Ready(G.world)) { ctx.save(); ctx.translate(0, v25Lift(groundZ(o.x, o.y))); brood25Floor(o, k, ctx); ctx.restore(); }
}
function brood25Cast(n, i, x, y, a, k) { // a cell's own shadow, on the ground
  const S = BROOD25[n], im = pimg(n + '-s'), c = S.scells[i], u = (k || 1) / S.sppu, ga = ctx.globalAlpha; ctx.globalAlpha = ga * 0.85 * a; ctx.drawImage(im, c[0], c[1], c[2], c[3], x - c[4] * u, y - c[5] * u + v25Lift(groundZ(x, y)), c[2] * u, c[3] * u); ctx.globalAlpha = ga;
}
/* seconds since a structure we have seen standing came down (1e9 = it was dead already) */
function brood25Fall(o) { if (!o.dead) { o.b25up = true; o.b25t = null; return -1; } if (o.b25t == null) o.b25t = o.b25up ? G.t : -1e9; return G.t - o.b25t; }
/* the standing cell topples over the wreck and is gone: leans round its foot, sinks and fades */
function brood25Topple(n, i, f, side) {
  const P = PL25, a = P.a, k = f * f; ctx.save(); ctx.translate(0, 16 * k); ctx.rotate(side * 0.95 * k); ctx.scale(1, 1 - 0.25 * k); P.a = a * clamp((1 - f) * 2.6, 0, 1); P.ga = 0.5 * (1 - f); P.nh = false; pl25Cell(n, i); P.a = a; P.nh = true; ctx.restore();
}
function brood25Gore(o, hs, col) { // it comes apart along its height
  if (o.b25g) return; o.b25g = true; if (!fx25On()) return;
  for (const h of hs) { const a = h * 1.7; fx25Blood(o.x, o.y, h, Math.cos(a), Math.sin(a), 13, col, 130); fx25Dust(o.x + Math.cos(a) * 18, o.y + Math.sin(a) * 18, 30, 92, 1.7, 0.5); }
  fx25Light(o.x, o.y, hs[hs.length >> 1], 300, 255, 150, 70, 1.6, 0.4);
}
function brood25Lamp(m, rgb, r, al) { pl25Lamp(0, m, rgb, r, al * PL25.a); }
function brood25Smoke(o, f) { return o.hp < o.max * 0.5 && !(Math.sin(G.t * 23 + o.ph) + Math.sin(G.t * 37) > 0.9 * (o.hp / o.max) * 2) ? f * 0.45 : f; } // badly hurt: its light stutters

/* ---------- labels and bars, over everything ---------- */
const BR25_L = { // height above the ground, label, colour, reach, size
  roost: [240, 'BELFRY', '#ff8a5a', 700, 12], tower: [158, 'SPORE TOWER', '#ff9a3a', 1e4, 12], heart: [158, 'BROOD HEART', '#ff9a6a', 600, 13], clutch: [108, 'TOLLMEN BROOD FARM', '#c8ff6a', 300, 11] };
function drawBrood25Label(o, k) {
  const L = BR25_L[k], y = o.y + v25Lift(groundZ(o.x, o.y) + L[0]); const f = o.max && o.hp < o.max ? o.hp / o.max : undefined; if (f !== undefined || pl25Near(o, L[3])) pobLabel(L[1], o.x, y, L[2], f);
}

/* ---------- Belfry ---------- */
function brood25Roost(ro) {
  const P = PL25, t = G.t, n = 'brood25-belfry', v = brood25Pick(ro, 4), d = brood25Fall(ro), f = d < 0 ? 0 : clamp(d / 0.85, 0, 1), side = v % 2 ? -1 : 1;
  if (P.shade) { brood25Under(ro, 'roost'); if (f > 0) brood25Cast(n, 4, ro.x, ro.y, f); if (f < 1) brood25Cast(n, v, ro.x, ro.y, 1 - f); if (!ro.dead) { brood25Flock(ro, true); V25Q.add(BR25.top, drawBrood25Label, ro, 'roost'); } return; }
  if (!ro.dead) brood25Flock(ro, false, -1);
  pl25Begin(ro.x, ro.y); pl25Fade(ro, ro.x, ro.y, 34, ro.dead ? 60 : 190);
  if (ro.dead) { brood25Gore(ro, [20, 60, 100, 145], '#96562a'); P.ga = 0; pl25Cell(n, 4); if (f < 1) brood25Topple(n, v, f, side); pl25End(); return; }
  const pu = 0.5 + 0.5 * Math.sin(t * 2.6 + ro.ph), M = BROOD25[n].meta[v]; P.fl = Math.min(0.55, (ro.flash || 0) * 6); P.ga = brood25Smoke(ro, 0.5 + 0.4 * pu); pl25Cell(n, v); P.fl = 0;
  brood25Lamp(M.throat, '255,150,80', 24 + 6 * pu, 0.22 + 0.2 * pu); M.vents.forEach((m, k) => brood25Lamp(m, '255,140,60', 9, 0.14 + 0.16 * Math.max(0, Math.sin(t * 2.6 + ro.ph - 1.1 - k * 0.5)))); // the pulse climbs down from the throat
  pl25End(); brood25Flock(ro, false, 1);
}
/* the Descants that never come down: real 2.5D flyers wheeling round the crown. Behind the spire first, then the near half */
function brood25Flock(ro, shade, half) {
  const F = BR25.fly, t = G.t, gz = groundZ(ro.x, ro.y);
  for (let k = 0; k < 6; k++) {
    const a = F[k] || (F[k] = { type: 'flyer', r: 10, state: 0, emerge: 0, leg: k * 3.1, chx: 0, chy: 0, flash: 0, burn: 0, slow: 0, stun: 0, ang: 0 }), w = 0.8 + k * 0.07, q = t * w + k * 1.05 + ro.ph, R = 52 + (k % 3) * 19, s = Math.sin(q);
    if (half && (s < 0 ? -1 : 1) !== half) continue;
    a.x = ro.x + Math.cos(q) * R; a.y = ro.y + s * R; a.h = 176 + (k * 37 % 5) * 9 + 5 * Math.sin(t * 1.3 + k * 2); a.ang = q + Math.PI / 2;
    if (shade) sw25Hook(sw25FlyerShadow, a, groundZ(a.x, a.y)); else sw25Hook(sw25Flyer, a, gz);
  }
}

/* ---------- spore tower ---------- */
function brood25Tower(o) {
  const P = PL25, t = G.t, n = 'brood25-tower', v = brood25Pick(o, 3), dv = 3 + (v & 1), d = brood25Fall(o), f = d < 0 ? 0 : clamp(d / 0.7, 0, 1);
  if (P.shade) {
    brood25Under(o, 'tower'); if (!o.dead && pl25Near(o, 800)) site25Ring(o.x, o.y, 500, 'rgba(255,90,40,.32)', 2.5); // jamming range, laid over the ground
    if (f > 0) brood25Cast(n, dv, o.x, o.y, f); if (f < 1) brood25Cast(n, v, o.x, o.y, 1 - f); if (!o.dead) V25Q.add(BR25.top, drawBrood25Label, o, 'tower'); return; }
  pl25Begin(o.x, o.y); pl25Fade(o, o.x, o.y, 28, o.dead ? 40 : 118);
  if (o.dead) { brood25Gore(o, [30, 88], '#96602a'); P.ga = 0; pl25Cell(n, dv); if (f < 1) brood25Topple(n, v, f, dv === 3 ? 1 : -1); pl25End(); return; }
  const br = Math.sin(t * 3 + o.ph), pu = 0.5 + 0.5 * br, M = BROOD25[n].meta[v]; P.fl = Math.min(0.55, Math.max(0, o.flash || 0) * 6); if (o.flash > 0) o.flash -= 1 / 60;
  P.ga = brood25Smoke(o, 0.45 + 0.4 * pu); ctx.scale(1 - 0.008 * br, 1 + 0.014 * br); pl25Cell(n, v); P.fl = 0; // it breathes in, and puffs out through the spouts
  M.spouts.forEach((m, k) => brood25Lamp(m, '255,160,60', 10, 0.12 + 0.3 * Math.max(0, Math.sin(t * 3 + o.ph + k * 1.3)))); pl25End();
}

/* ---------- brood heart ---------- */
const brood25Beat = H => Math.pow(Math.max(0, Math.sin(G.t * 3.2 + H.ph)), 6);
function brood25Heart(H) {
  const P = PL25, n = 'brood25-heart', b = brood25Beat(H) * 3, i = Math.min(2, b | 0), u = b - i;
  if (P.shade) { brood25Under(H, 'heart'); brood25Cast(n, H.dead ? 4 : 0, H.x, H.y, 1); if (!H.dead) V25Q.add(BR25.top, drawBrood25Label, H, 'heart'); return; }
  pl25Begin(H.x, H.y); pl25Fade(H, H.x, H.y, 58, H.dead ? 60 : 92);
  if (H.dead) { P.ga = 0; pl25Cell(n, 4); pl25End(); return; }
  P.fl = Math.min(0.5, (H.flash || 0) * 6); P.ga = 0.3 + 0.22 * b; pl25Cell(n, i); // the cage and the roots are the same in all four frames, so mixing two of them moves only the organ
  if (u > 0.04 && P.a > 0.02) { const a = P.a, g = P.ga; P.a = a * u; P.ga = 0; P.nh = false; pl25Cell(n, i + 1); P.a = a; P.ga = g; P.nh = true; } P.fl = 0;
  brood25Lamp([4, 26, 44], '255,80,60', 40, 0.07 + 0.1 * b); pl25End();
}

/* ---------- brood farm ---------- */
function brood25Nest(cl) { // drawObjectives, before the eggs: true = the ground and the label are ours
  if (!brood25On()) return false; brood25Under(cl, 'clutch'); if (!cl.done && !cl.hatched) V25Q.add(BR25.top, drawBrood25Label, cl, 'clutch'); return true;
}
function brood25Egg(e, cl) { if (!brood25On()) return false; V25Q.add(v25Key(e.y), drawEgg25, e, cl); return true; }
function drawEgg25(e, cl) {
  const P = PL25, t = G.t, n = 'brood25-eggs', q = Math.floor(e.ph * 7), k = e.r / 12, i = e.dead ? 4 + (q & 1) : q & 3;
  if (P.shade) { brood25Cast(n, i, e.x, e.y, 1, k); return; }
  // close to hatching they jerk, each at its own moment; in the last half minute without a pause
  const st = e.dead || cl.hatched ? 0 : cl.warned | 0, on = st > 1 ? 0.55 + 0.45 * Math.sin(t * 5 + e.ph * 3) : st ? clamp(Math.sin(t * 1.7 + e.ph * 5) * 5 - 3.9, 0, 1) : 0;
  pl25Begin(e.x + Math.sin(t * 47 + e.ph) * 0.9 * on, e.y); P.fl = Math.min(0.6, Math.max(0, e.flash || 0) * 8); if (e.flash > 0) e.flash -= 1 / 60;
  const br = e.dead ? 0 : Math.sin(t * 3 + e.ph) * (st ? 2 : 1); ctx.rotate(Math.sin(t * 41 + e.ph) * 0.045 * on); ctx.scale(1 + 0.012 * br, 1 + 0.02 * br);
  P.ga = e.dead ? 0.1 : 0.8 + 0.35 * Math.sin(t * 4 + e.ph) + 0.25 * st + 0.4 * on; pl25Cell(n, i, 0, 0, 0, null, k); P.fl = 0;
  if (!e.dead) pl25Lamp(0, [0, 4, 16 * k], '255,170,60', 19 * k, 0.17 + 0.1 * Math.sin(t * 4 + e.ph) + 0.08 * st + 0.2 * on); pl25End();
}
pl25Shadows('drawRoost', 'drawTower', 'drawHeart', 'drawEgg25');

/* ---------- light, smoke ---------- */
function brood25Light(k, o, L) { // true = done; the glow itself comes from the atlases' glow layer
  if (!brood25On()) return false; const nk = 0.25 + 0.75 * DN.dark, t = G.t, at = (z, r, c, a, dy) => lightDisc(o.x, o.y + (dy || 0) + v25Lift(groundZ(o.x, o.y) + z), r, c, a * nk); // weak by day: the light map is near white then
  if (k === 'roost') { const pu = 0.75 + 0.25 * Math.sin(t * 2.6 + o.ph); at(158, 170, '255,140,70', 0.55 * pu); at(40, 170, '255,130,60', 0.45 * pu, 14); at(0, 130, '255,120,60', 0.35 * pu, 30); }
  else if (k === 'tower') { const pu = 0.7 + 0.3 * Math.sin(t * 3 + o.ph); at(92, 150, '255,150,60', 0.55 * pu); at(4, 130, '255,140,60', 0.4 * pu, 16); }
  else if (k === 'heart') { const b = brood25Beat(o); at(40, 170, '255,80,70', 0.3 + 0.45 * b); at(0, 210, '255,80,70', 0.25 + 0.4 * b, 26); }
  else if (k === 'eggs') at(8, 150, '255,170,70', 0.4 + 0.1 * Math.sin(t * 3));
  return true;
}
/* world-y offset for smoke and bursts from the top of a thing: old = the top-down one */
function brood25Y(o, z, old) { return V25.on && brood25On() ? v25Lift(groundZ(o.x, o.y) + z) : old; }
