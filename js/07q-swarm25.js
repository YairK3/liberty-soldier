/* 2.5D Swarm (tilted camera). Off unless the 2.5D switch is on; today's game never calls into this file.
   Camera, sun and switch come from 01b-view25d.js (docs/25d.md). The functions here draw in an upright world-unit frame where a
   world point (x, y, z) is at (x, y*KY - z*KZ); sw25Hook sets that frame up inside the squashed world transform of draw().
   P25.on = V25.on, but false while a menu or minigame draws top-down bugs.
   Atlases are baked by `node tools/bake/swarm-run.mjs tilt=55` (see docs/aaa/swarm25.md); SWL25 is rewritten by the baker:
   per type r / f (rear, front layers), g (glow, half res), s (ground shadow), d (corpse, 16 yaws); each { c: cell px,
   w: cell span in hitbox radii, ay: the ground point's height in the cell (0 top .. 1 bottom); x is always the cell centre }. */
const P25 = window.P25 = { on: V25.on, sp: Math.sin(V25.PITCH * Math.PI / 180), cp: Math.cos(V25.PITCH * Math.PI / 180) };
const SW25SUN = [-V25.SUN[0] / V25.SUN[2], -V25.SUN[1] / V25.SUN[2]]; // a point z above the ground casts its shadow this far along +x, +y per unit of z
/* run fn(ctx, a, b) in the upright frame, lifted by height z; false = not drawn, the caller falls back to today's art */
function sw25Hook(fn, a, z, b) {
  if (!P25.on) return false; SW25NH.z = z || 0;
  ctx.save(); ctx.scale(1, 1 / V25.KY); if (z) ctx.translate(0, -z * V25.KZ); const r = fn(ctx, a, b); ctx.restore(); return r !== false;
}
const SW25NH = { z: 0, on: false }; // z = height the hook lifted the drawing frame by; on = the bug being drawn also puts its shape into the light pass's buffer
const p25y = (y, z) => y * P25.sp - (z || 0) * P25.cp; // drawing-frame y of a world point
const SWL25 = /*SWL25<*/{"types":{"skitter":{"r":{"c":160,"w":4.0286,"ay":0.5605},"f":{"c":160,"w":4.0286,"ay":0.5605},"g":{"c":80,"w":4.0286,"ay":0.5605},"nh":{"c":80,"w":4.0286,"ay":0.5605},"s":{"c":64,"w":6.4536,"ay":0.5},"d":{"c":136,"w":4.4267,"ay":0.5456},"r0":11,"rig":{"legs":"a","hx":[0.46,0.2,-0.06],"hy":0.2,"fx":[1.1,0.2,-0.8],"fy":[1,1.34,1.06],"l1":0.74,"l2":0.9,"A":0.4,"duty":0.55,"wk":1.5,"piv":0.1,"sway":0.075,"br":0.012,"t25":{"hx":[0.6,0.2,-0.25],"hy":[0.74,0.8,0.5],"hz":[0.4,0.38,0.36],"kz":0.66,"l1":0.62,"l2":1.02,"fx":[1.2,0.2,-0.95],"fy":[1.45,1.75,1.4],"wk":1.3,"lift":0.34}},"zmax":0.85,"t":{"c":136,"w":3.9467,"ay":0.546,"n":12},"dn":{"c":72,"w":4.4267,"ay":0.5456},"tn":{"c":72,"w":3.9467,"ay":0.546,"n":12,"hb":1.9433}},"hunter":{"r":{"c":144,"w":4.3684,"ay":0.5819},"f":{"c":144,"w":4.3684,"ay":0.5819},"g":{"c":72,"w":4.3684,"ay":0.5819},"nh":{"c":72,"w":4.3684,"ay":0.5819},"s":{"c":64,"w":7.7859,"ay":0.5},"d":{"c":120,"w":4.7333,"ay":0.5491},"r0":9,"rig":{"legs":"a","hx":[0.5,0.22,-0.08],"hy":0.13,"fx":[0.95,0.1,-1.3],"fy":[0.95,1.3,1.15],"l1":0.8,"l2":1,"lm":[0.9,1,1.35],"A":0.5,"duty":0.5,"wk":1.35,"piv":0,"sway":0.09,"br":0.012,"wag":0.05,"t25":{"hx":[0.46,0.18,-0.1],"hy":[0.25,0.27,0.28],"hz":[0.62,0.58,0.5],"kz":1.25,"l1":0.95,"l2":1.4,"lm":[0.95,1,1.18],"wk":0.9,"lift":0.4}},"zmax":1.247,"t":{"c":120,"w":4.2533,"ay":0.5492,"n":12},"dn":{"c":64,"w":4.7333,"ay":0.5491},"tn":{"c":64,"w":4.2533,"ay":0.5492,"n":12,"hb":2.0966}},"spitter":{"r":{"c":216,"w":3.9038,"ay":0.61},"f":{"c":216,"w":3.9038,"ay":0.61},"g":{"c":112,"w":3.9038,"ay":0.61},"nh":{"c":112,"w":3.9038,"ay":0.61},"s":{"c":112,"w":7.753,"ay":0.5},"d":{"c":168,"w":4.1368,"ay":0.5528},"r0":15,"rig":{"legs":"a","hx":[0.42,0.14,-0.14],"hy":0.3,"fx":[0.95,0.12,-0.8],"fy":[1.08,1.36,1.12],"l1":0.74,"l2":0.88,"A":0.36,"duty":0.6,"wk":1.9,"piv":-0.05,"sway":0.05,"br":0.03,"brf":2,"t25":{"hx":[0.44,0.12,-0.2],"hy":[0.46,0.52,0.55],"hz":[0.54,0.5,0.44],"kz":1,"l1":0.84,"l2":1.2,"wk":1.35,"lift":0.32}},"zmax":1.498,"t":{"c":168,"w":3.6568,"ay":0.5537,"n":12},"dn":{"c":88,"w":4.1368,"ay":0.5528},"tn":{"c":88,"w":3.6568,"ay":0.5537,"n":12,"hb":1.7984}},"brute":{"r":{"c":384,"w":4.0467,"ay":0.5964},"f":{"c":384,"w":4.0467,"ay":0.5964},"g":{"c":192,"w":4.0467,"ay":0.5964},"nh":{"c":192,"w":4.0467,"ay":0.5964},"s":{"c":184,"w":7.679,"ay":0.5},"d":{"c":320,"w":4.4842,"ay":0.569},"r0":26,"rig":{"legs":"b","hx":[0.6,0.12,-0.36],"hy":0.42,"fx":[1.2,0.12,-1],"fy":[1.3,1.58,1.34],"l1":0.82,"l2":0.98,"A":0.38,"duty":0.65,"wk":1.1,"piv":-0.12,"sway":0.03,"br":0.01,"t25":{"hx":[0.62,0.1,-0.44],"hy":[0.74,0.82,0.74],"hz":0.58,"kz":1.12,"l1":0.86,"l2":1.2,"wk":1.12,"lift":0.3}},"zmax":1.36,"t":{"c":248,"w":4.0042,"ay":0.5696,"n":12},"dn":{"c":160,"w":4.4842,"ay":0.569},"tn":{"c":128,"w":4.0042,"ay":0.5696,"n":12,"hb":1.9721}},"charger":{"r":{"c":432,"w":4.2427,"ay":0.5929},"f":{"c":432,"w":4.2427,"ay":0.5929},"g":{"c":216,"w":4.2427,"ay":0.5929},"nh":{"c":216,"w":4.2427,"ay":0.5929},"s":{"c":208,"w":7.9435,"ay":0.5},"d":{"c":352,"w":4.6465,"ay":0.5554},"r0":28,"rig":{"legs":"b","hx":[0.45,0.02,-0.45],"hy":0.38,"fx":[1.1,0.02,-1.15],"fy":[1.22,1.46,1.22],"l1":0.8,"l2":0.98,"A":0.42,"duty":0.6,"wk":1.05,"piv":-0.2,"sway":0.03,"br":0.01,"t25":{"hx":[0.42,-0.02,-0.48],"hy":[0.6,0.62,0.54],"hz":0.58,"kz":1.12,"l1":0.86,"l2":1.2,"wk":1.08,"lift":0.3}},"zmax":1.374,"t":{"c":280,"w":4.1665,"ay":0.5556,"n":12},"dn":{"c":176,"w":4.6465,"ay":0.5554},"tn":{"c":144,"w":4.1665,"ay":0.5556,"n":12,"hb":2.0533}},"spewer":{"r":{"c":296,"w":4.0546,"ay":0.6234},"f":{"c":296,"w":4.0546,"ay":0.6234},"g":{"c":152,"w":4.0546,"ay":0.6234},"nh":{"c":152,"w":4.0546,"ay":0.6234},"s":{"c":152,"w":8.3816,"ay":0.5},"d":{"c":224,"w":4.0235,"ay":0.5999},"r0":20,"rig":{"legs":"b","hx":[0.6,0.3,0],"hy":0.32,"fx":[1.1,0.3,-0.5],"fy":[1.1,1.5,1.35],"l1":0.78,"l2":0.9,"A":0.3,"duty":0.65,"wk":0.85,"piv":0.1,"sway":0.035,"br":0.035,"brf":1.7,"t25":{"hx":[0.68,0.34,0],"hy":[0.48,0.54,0.56],"hz":0.56,"kz":1.05,"l1":0.86,"l2":1.2,"wk":0.85,"lift":0.3}},"zmax":1.745,"t":{"c":168,"w":3.4411,"ay":0.6052,"n":12},"dn":{"c":112,"w":4.0235,"ay":0.5999},"tn":{"c":88,"w":3.4411,"ay":0.6052,"n":12,"hb":1.6906}},"burrower":{"r":{"c":264,"w":4.1982,"ay":0.5519},"f":{"c":264,"w":4.1982,"ay":0.5519},"g":{"c":136,"w":4.1982,"ay":0.5519},"nh":{"c":136,"w":4.1982,"ay":0.5519},"s":{"c":104,"w":6.3982,"ay":0.5},"d":{"c":208,"w":4.4313,"ay":0.548},"r0":17,"rig":{"legs":"b","hx":[0.2,-0.1,-0.4],"hy":0.36,"fx":[0.45,-0.1,-0.75],"fy":[1,1.12,0.98],"l1":0.5,"l2":0.62,"A":0.28,"duty":0.6,"wk":1,"piv":0.1,"sway":0.06,"br":0.02,"wag":0.05},"zmax":0.76,"t":{"c":208,"w":3.9513,"ay":0.5485,"n":12},"dn":{"c":104,"w":4.4313,"ay":0.548},"tn":{"c":104,"w":3.9513,"ay":0.5485,"n":12,"hb":1.9456}},"titan":{"r":{"c":576,"w":4.36,"ay":0.783},"f":{"c":576,"w":4.36,"ay":0.783},"r0":60,"rig":{"legs":"c","hx":[0.6,0.1,-0.42],"hy":0.42,"fx":[1.65,0.15,-1.6],"fy":[1.7,2.15,1.8],"l1":1.25,"l2":1.6,"A":0.5,"duty":0.7,"wk":1,"piv":-0.05,"sway":0.02,"br":0.012,"mouth":1.42,"t25":{"hx":[0.52,0.06,-0.4],"hy":0.44,"fx":[1.42,0.1,-1.4],"fy":[1.62,2.05,1.7],"hz":1.72,"kz":2.42,"l1":1.08,"l2":2.52,"A":0.5,"mouth":1.45,"mouthZ":2.02}},"zmax":3.582,"g":{"c":288,"w":4.36,"ay":0.783},"nh":{"c":288,"w":4.36,"ay":0.783},"s":{"c":264,"w":7.8,"ay":0.5},"d":{"c":624,"w":6.2497,"ay":0.6073},"o":{"c":576,"w":4.36,"ay":0.783},"dn":{"c":312,"w":6.2497,"ay":0.6073}},"flyer":{"d":{"c":208,"w":5.2,"ay":0.5331},"r0":11,"rig":{"legs":"a","hx":[0.4,0.2,0],"hy":0.16,"fx":[0.8,0.2,-0.5],"fy":[0.8,1,0.85],"l1":0.55,"l2":0.7,"A":0.3,"duty":0.5,"wk":1.2,"piv":0,"sway":0.05,"br":0.015,"wag":0.06},"zmax":0.8,"t":{"c":192,"w":5.6,"ay":0.5307,"n":12},"dn":{"c":104,"w":5.2,"ay":0.5331},"tn":{"c":96,"w":5.6,"ay":0.5307,"n":12,"hb":2.6}}},"tilt":55,"angles":32,"legs":{"np":32,"th":[-82.5,-67.5,-52.5,-37.5,-22.5,-7.5,7.5,22.5,37.5,52.5,67.5,82.5],"a":{"W":2048,"s":[{"d":84,"h":29,"w":[42,64,83,96,104,104,104,104,96,83,64,42],"m":[130023424,4294836224,4294934531,4294950919,4294963231,4294967295,4294967295,4294967295,4294967295,4294967295,4294967295,4294967295]},{"d":84,"h":25,"w":[37,59,78,92,100,102,102,100,92,78,59,37],"m":[4294967295,4294967295,4294967295,4294967295,4294967295,4294967295,4294967295,3759144959,3221749759,131071,32764,0]}],"H":731},"b":{"W":2048,"s":[{"d":110,"h":61,"w":[79,110,134,150,155,151,151,155,150,134,110,79],"m":[130023424,4294836224,4294934531,4294950919,4294963231,4294967295,4294967295,4294967295,4294967295,4294967295,4294967295,4294967295]},{"d":110,"h":54,"w":[71,101,125,141,148,145,145,148,141,125,101,71],"m":[4294967295,4294967295,4294967295,4294967295,4294967295,4294967295,4294967295,3759144959,3221749759,131071,32764,0]}],"H":2361},"c":{"W":4096,"s":[{"d":225,"h":132,"w":[169,234,284,315,325,313,313,325,315,284,234,169],"m":[0,0,58720256,1073217536,4294836224,4294934531,4294963231,4294967295,4294967295,4294967295,4294967295,4294967295]},{"d":430,"h":93,"w":[154,268,363,435,477,487,487,477,435,363,268,154],"m":[4294967295,4294967295,4294967295,3759144959,2147745791,65534,16376,256,0,0,0,0]}],"H":3639}},"bile25":{"nh":2,"p":{"n":4,"c":384,"y":0,"w":2},"s":{"n":8,"c":192,"y":384,"w":2},"g":{"n":8,"c":96,"y":576,"w":2.2}},"shield25":{"nh":140,"n":32,"cols":8,"c":280,"w":4.6,"ay":0.5499,"s":{"c":104,"w":6.4,"ay":0.5}},"flyer25":{"n":24,"cols":24,"flap":6,"c":240,"w":5.4,"ay":0.5,"z0":1.5,"s":{"c":112,"w":7.6,"ay":0.5},"nh":{"c":120,"w":5.4,"ay":0.5}},"burrower25":{"c":{"n":8,"c":48,"w":2.1},"m":{"n":16,"cols":16,"c":280,"w":5.4,"ay":0.5159,"g":96,"move":2,"swell":3,"nh":140},"e":{"n":16,"cols":16,"c":320,"w":4.9,"ay":0.5644,"frames":3,"nh":160}}}/*>SWL25*/;
/* ===================== runtime =====================
   One bug = ground shadow + leg shadows, far legs, rear layer, front layer, near legs. Nothing is ever rotated: a body is the cell of
   the nearest baked yaw, and all life comes from moving the layers in 3D (bob, lunge, rear-back), from the live legs and from a short
   crossfade between neighbouring yaws. Every function takes the context, which must be in the projected drawing frame (world units,
   y already foreshortened), and returns false when P25.on is false or an image is missing. Notes: docs/aaa/swarm25.md, "Runtime". */
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'swarm25', files: (b, w) => P25.on ? sw25Files(b, w) : [] }); // off: nothing is ever requested
for (const t in SWL25.types) for (const l in SWL25.types[t]) if (SWL25.types[t][l].c) SWL25.types[t][l].nm = 'sw25-' + t + '-' + l; // the sheet a layout belongs to, for SW25PK
/* which bugs a mission can show (alienType, breachType and spawnExtractionTitan work with the level): the rest stays out of memory. Anything spawned
   all the same loads on first sight and wears today's art until then. No world: everything. */
function sw25Types(w) {
  if (!w) return Object.keys(SWL25.types); const v = w.level, o = ['skitter', 'hunter', 'spitter', 'brute'];
  if (v >= 2) o.push('charger'); if (v >= 3) o.push('spewer'); if (v >= 3 || w.roost) o.push('flyer'); if (v >= 4) o.push('burrower', 'titan'); o.push(...specialRoster(v, w.faction)); return o.filter(t => SWL25.types[t]);
}
function sw25Files(b, w) {
  if (w && w.faction && w.faction !== 'bugs') return [];
  const f = [], lit = typeof lit25Ctx === 'function', legs = new Set(), T = sw25Types(w);
  for (const t of T) { const L = SWL25.types[t]; for (const l in L) if ((l.length === 1 || ((l === 'nh' || l === 'dn' || l === 'tn') && lit)) && L[l].c) f.push('sw25-' + t + '-' + l); if (L.rig && t !== 'flyer') legs.add(L.rig.legs); }
  for (const k of legs) if (SWL25.legs[k] && SWL25.legs[k].s) { f.push('sw25-legs-' + k); if (lit) f.push('sw25-legs-' + k + '-n'); }
  if (typeof sw25AirFiles === 'function') for (const n of sw25AirFiles(b, T, w)) if (!f.includes(n)) f.push(n);
  return f;
}
/* Cell j of a sheet into the square (x0, y0, S, S). The sheets are packed: SW25PK[name] (07q-swarm25pack.js, tools/swarm25/pack.py) says where the drawn
   part of each cell lies; a sheet that isn't in there is a plain grid of C px cells. cut = the share of the cell's height that is drawn, from the top. */
const SW25R = [0, 0, 0, 0, 0, 0, 0, 0];
function sw25Rect(nm, j, cols, C, x0, y0, S, cut) { // source and target rectangle into SW25R; false = nothing to draw
  const P = nm && SW25PK[nm], R = SW25R; if (!P) { const h = cut == null ? 1 : cut; if (h <= 0) return false; R[0] = (j % cols) * C; R[1] = ((j / cols) | 0) * C; R[2] = C; R[3] = C * h; R[4] = x0; R[5] = y0; R[6] = S; R[7] = S * h; return true; }
  const o = j * 6, r = P.r, k = S / P.c; let h = r[o + 3]; if (cut != null) h = Math.min(h, cut * P.c - r[o + 5]); if (!(r[o + 2] > 0 && h > 0)) return false;
  R[0] = r[o]; R[1] = r[o + 1]; R[2] = r[o + 2]; R[3] = h; R[4] = x0 + r[o + 4] * k; R[5] = y0 + r[o + 5] * k; R[6] = r[o + 2] * k; R[7] = h * k; return true;
}
function sw25Put(g, im, nm, j, cols, C, x0, y0, S, cut) { const R = SW25R; if (sw25Rect(nm, j, cols, C, x0, y0, S, cut)) g.drawImage(im, R[0], R[1], R[2], R[3], R[4], R[5], R[6], R[7]); }
function sw25PutSil(g, key, im, nm, j, cols, C, x0, y0, S) { const R = SW25R; if (sw25Rect(nm, j, cols, C, x0, y0, S)) pSilPut(g, g.gl ? key : key + j, im, R[0], R[1], R[2], R[3], R[4], R[5], R[6], R[7]); } // its white silhouette (hurt flash)
function sw25PutShape(g, nm, j, cols, C, x0, y0, S, h) { const R = SW25R, im = pimg(nm); if (im && sw25Rect(nm, j, cols, C, x0, y0, S)) lit25Shape(g, im, R[0], R[1], R[2], R[3], R[4], R[5], R[6], R[7], h); } // its shape for the light pass, h = height of what the sheet calls 0
const sw25Lit = () => typeof lit25Shape === 'function' && LIT25.on;
const SW25N = {}; // atlas names per type, so nothing is concatenated per bug per frame
function sw25Names(t) { return SW25N[t] || (SW25N[t] = { r: 'sw25-' + t + '-r', f: 'sw25-' + t + '-f', g: 'sw25-' + t + '-g', s: 'sw25-' + t + '-s', d: 'sw25-' + t + '-d', t: 'sw25-' + t + '-t', o: 'sw25-' + t + '-o', nh: 'sw25-' + t + '-nh', dn: 'sw25-' + t + '-dn', tn: 'sw25-' + t + '-tn', kr: '25r' + t, kf: '25f' + t }); }
/* The rig in 3D, made once per type from rig + rig.t25 (all in R): hips (hx, hy, hz), feet at rest (fx, fy), bone lengths per leg and the
   lean of each knee's bend plane. kz = the height the knees arch to while standing: the bones decide how high a knee could go, and the
   bend plane is leaned over (front knees forward, hind knees back) until it is at kz. */
const SW25RIG = {};
function sw25Rig(t) {
  let G = SW25RIG[t]; if (G) return G;
  const L = SWL25.types[t]; if (!L || !L.rig) return null;
  const b = L.rig, q = b.t25 || {}, top = !(q.l1 && q.l2);
  G = SW25RIG[t] = Object.assign({}, b, q); G.hz = q.hz != null ? q.hz : Math.min(0.34, (L.zmax || 0.6) * 0.5);
  const kz = q.kz != null ? q.kz : 0, up = kz || (Array.isArray(G.hz) ? G.hz[0] : G.hz) + 0.45; G.L1 = []; G.L2 = []; G.lean = [];
  if (!Array.isArray(G.hy)) G.hy = [G.hy, G.hy, G.hy]; if (!Array.isArray(G.hz)) G.hz = [G.hz, G.hz, G.hz]; if (!Array.isArray(G.wk)) G.wk = [G.wk || 1, G.wk || 1, G.wk || 1]; // one number, or one per pair of legs
  for (let i = 0; i < 6; i++) { const k = i >> 1, side = i & 1 ? 1 : -1, lm = Array.isArray(q.lm) ? q.lm[k] : top && b.lm ? b.lm[k] : 1;
    const l1 = (top ? Math.hypot(b.l1 * 0.75, up - G.hz[k]) : q.l1) * lm, l2 = (top ? Math.hypot(b.l2 * 0.75, up) : q.l2) * lm; G.L1.push(l1); G.L2.push(l2);
    const D = Math.hypot(G.fx[k] - G.hx[k], G.fy[k] - G.hy[k]), d = Math.min(Math.hypot(D, G.hz[k]), (l1 + l2) * 0.99), al = Math.max(-l1, Math.min(l1, (l1 * l1 + d * d - l2 * l2) / (2 * d))), ac = Math.sqrt(Math.max(0, l1 * l1 - al * al));
    const uz = -G.hz[k] / d, nz = Math.sqrt(1 - uz * uz), th = kz && ac > 1e-3 ? Math.acos(Math.max(0.45, Math.min(1, (kz - G.hz[k] - uz * al) / (nz * ac)))) : 0.35;
    G.lean.push(th * (k === 0 ? side : k === 2 ? -side : 0.25 * side)); }
  return G;
}
/* The pose of six legs into SW25P: hip, knee, foot per leg as world points (x, y, z). Reads and advances the bug's own gait state
   (a.s25, made once per bug). A planted foot is a fixed WORLD point, so it cannot slide however the bug turns, strafes or is shoved;
   it lifts when its share of the walk cycle comes round (swGait: the cycle advances by distance covered), when the bug has stopped and
   stands awkwardly, or when the hip has moved out of its reach, and lands where the hip is going to need it.
   ox, oy, oz = how far the body is moved off its rest position; mode 1 = airborne (a leap: legs trail); s = 0..1 unfolding (emerging). */
const SW25P = new Float32Array(54), SW25O = new Int8Array(6), SW25K = new Float32Array(6), SW25Q = { near: 6 };
function sw25State(a, T, R) {
  let S = a.s25; const now = G.t;
  if (!S) S = a.s25 = { f: new Float32Array(42), t: -1, dt: 0, yaw: a.ang, j: -1, jp: -1, k: 1, hy: a.ang, px: a.x, py: a.y, dx: 0, dy: 0, X: 0, Y: 0, Z: 0, T: null };
  if (S.t === now) return S;
  const dt = now - S.t, mx = a.x - S.px, my = a.y - S.py, m = Math.hypot(mx, my), cut = !(dt < 0.3 && dt > 0) || m > R * 1.5 || S.T !== T;
  S.t = now; S.dt = cut ? 0 : dt; S.px = a.x; S.py = a.y; S.T = T;
  let e = a.ang + hitTurn(a) - S.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); // a shot off-centre twists it (04n-hits)
  if (cut) { S.yaw = a.ang; S.j = -1; S.dx = Math.cos(a.ang); S.dy = Math.sin(a.ang); S.w = 0; }
  else { const y0 = S.yaw; S.yaw += e * (1 - Math.exp(-dt * (R > 24 ? 14 : 22))); S.w = Math.abs(S.yaw - y0) / dt;
    if (m > 0.002 * R) { const q = 1 - Math.exp(-dt * 12); S.dx += (mx / m - S.dx) * q; S.dy += (my / m - S.dy) * q; } }
  S.cut = cut; return S;
}
function sw25Pose(a, T, R, ox, oy, oz, mode, s) {
  const S = sw25State(a, T, R), F = S.f, P = SW25P, dt = S.dt, c0 = a.gc || 0, moving = (a.gm || 0) > 0.25, rest = s > 0 ? 0.55 + 0.45 * s : 1;
  const cy = Math.cos(S.yaw), sy = Math.sin(S.yaw), ch = Math.cos(S.hy), sh = Math.sin(S.hy), A = T.A * R, LZ = (T.lift || 0.3) * R;
  let up = 0; for (let i = 0; i < 6; i++) if (F[i * 7 + 4] >= 0) up++;
  for (let i = 0; i < 6; i++) {
    const k = i >> 1, side = i & 1 ? 1 : -1, o = i * 7, p = i * 9, l1 = T.L1[i] * R, l2 = T.L2[i] * R, dm = (l1 + l2) * 0.992;
    let c = c0 + ((k === 1) === (side > 0) ? 0 : 0.5); c -= Math.floor(c);
    const hx = a.x + ox + (ch * T.hx[k] - sh * side * T.hy[k]) * R, hy = a.y + oy + (sh * T.hx[k] + ch * side * T.hy[k]) * R, hz = T.hz[k] * R + oz;
    const lx = (T.hx[k] + (T.fx[k] - T.hx[k]) * rest) * R, ly = side * (T.hy[k] + (T.fy[k] - T.hy[k]) * rest) * R, rx = a.x + cy * lx - sy * ly, ry = a.y + sy * lx + cy * ly; // the foot's rest spot
    let fx, fy, fz = 0;
    if (mode === 1) { // airborne: hind legs stream back, front legs reach
      const bx = (T.fx[k] - (k === 0 ? 0.15 : 0.75 + k * 0.15)) * R, by = side * T.fy[k] * R * (k === 0 ? 0.75 : 0.6); fx = a.x + ox + cy * bx - sy * by; fy = a.y + oy + sy * bx + cy * by; fz = Math.max(0, oz - (k === 0 ? 0.15 : 0.05) * R); S.cut = true;
    } else {
      const swing = c >= T.duty, tx = rx + S.dx * A * (moving ? 1 : 0), ty = ry + S.dy * A * (moving ? 1 : 0);
      if (S.cut) { const off = moving ? (swing ? -1 : 1 - 2 * c / T.duty) * A : 0; F[o] = rx + S.dx * off; F[o + 1] = ry + S.dy * off; F[o + 4] = -1; F[o + 5] = 0; }
      if (F[o + 4] < 0) { // planted: is it time to lift?
        if (!swing) F[o + 5] = 0;
        const ex = F[o] - rx, ey = F[o + 1] - ry, hd = Math.sqrt((F[o] - hx) * (F[o] - hx) + (F[o + 1] - hy) * (F[o + 1] - hy) + hz * hz), far = hd > dm || hd < Math.abs(l1 - l2) * 1.15; // out of reach, or folded up under the body
        let go = 0; if (moving && swing && !F[o + 5]) go = 1; else if (far && oz < 0.3 * R) go = 2; else if (!moving && up < 2 && ex * ex + ey * ey > 0.05 * R * R) go = 2;
        if (go) { F[o + 2] = F[o]; F[o + 3] = F[o + 1]; F[o + 4] = 0; F[o + 5] = 1; F[o + 6] = go; up++; }
      }
      if (F[o + 4] >= 0) { // in the air
        let v = F[o + 4] + dt * (F[o + 6] === 2 ? 1 : 0.35) * (R > 40 ? 2.4 : 6);
        if (moving && F[o + 6] === 1) v = swing ? Math.max(v, (c - T.duty) / (1 - T.duty)) : 1; else if (F[o + 6] === 1) F[o + 6] = 2;
        if (v >= 1) { // land, never farther out than the leg reaches (it would touch down short and then slide to the spot)
          const ax = tx - hx, ay = ty - hy, w = Math.min(1, Math.sqrt(Math.max(0, dm * dm - hz * hz)) * 0.998 / (Math.sqrt(ax * ax + ay * ay) || 1)); F[o] = hx + ax * w; F[o + 1] = hy + ay * w; F[o + 4] = -1; }
        else { const q = v * v * (3 - 2 * v); F[o] = F[o + 2] + (tx - F[o + 2]) * q; F[o + 1] = F[o + 3] + (ty - F[o + 3]) * q; F[o + 4] = v; fz = Math.sin(Math.pow(v, 0.85) * Math.PI) * LZ; }
      }
      fx = F[o]; fy = F[o + 1];
      if (T.grip && G.world.h25) fz += clamp(h25At(fx, fy) - h25At(a.x, a.y), -1.5 * R, 1.6 * R); // long legs find their own hold on a slope or a ledge
    }
    // two bones: constant lengths, bent in a plane that stands up from the hip-foot line and leans by T.lean
    let dx = fx - hx, dy = fy - hy, dz = fz - hz, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    if (d > dm) { const g = Math.sqrt(dx * dx + dy * dy) || 1, w = Math.sqrt(Math.max(0, dm * dm - dz * dz)) / g; dx *= w; dy *= w; d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; if (d > dm) { dz *= dm / d; d = dm; } } // out of reach: the foot is dragged along the ground
    const mn = Math.abs(l1 - l2) * 1.02 + 1e-4;
    if (d < mn && Math.abs(dz) < mn) { const g = Math.sqrt(dx * dx + dy * dy) || 1, w = Math.sqrt(mn * mn - dz * dz) / g; dx *= w; dy *= w; d = mn; } // too close to fold: a foot in the air swings out round the hip
    const dd = d < mn ? mn : d, ux = dx / d, uy = dy / d, uz = dz / d;
    const al = (l1 * l1 + dd * dd - l2 * l2) / (2 * dd), ac = Math.sqrt(Math.max(0, l1 * l1 - al * al)), nl = Math.sqrt(Math.max(1e-6, 1 - uz * uz)), le = T.lean[i], cl = Math.cos(le) * ac, sl = Math.sin(le) * ac;
    const nx = -uz * ux / nl, ny = -uz * uy / nl; // n = up made perpendicular to the leg; b = u x n is level
    P[p] = hx; P[p + 1] = hy; P[p + 2] = hz;
    P[p + 3] = hx + ux * al + nx * cl + (uy / nl) * sl; P[p + 4] = hy + uy * al + ny * cl - (ux / nl) * sl; P[p + 5] = hz + uz * al + nl * cl;
    P[p + 6] = hx + dx; P[p + 7] = hy + dy; P[p + 8] = hz + dz;
    // depth: how far toward the camera the leg points at rest
    const wx = T.fx[k] - T.hx[k], wy = side * (T.fy[k] - T.hy[k]); SW25K[i] = (sh * wx + ch * wy) / Math.sqrt(wx * wx + wy * wy);
  }
  S.cut = false;
  for (let i = 0; i < 6; i++) { let n = i; while (n > 0 && SW25K[SW25O[n - 1]] > SW25K[i]) { SW25O[n] = SW25O[n - 1]; n--; } SW25O[n] = i; }
  let n = 0; while (n < 6 && SW25K[SW25O[n]] < 0.2) n++; SW25Q.near = n; // legs from here on are drawn over the body
}
function sw25LegOne(g, T, i) {
  const P = SW25P, p = i * 9, th = T.wk[i >> 1], near = SW25K[i] >= 0.2;
  if (near) sw25Leg(g, T.legs, 0, P, p, th);
  sw25Leg(g, T.legs, 1, P, p + 3, th);
  if (!near) sw25Leg(g, T.legs, 0, P, p, th);
}
/* one atlas cell with its ground point at the drawing-frame point (x, y); cut = drawing-frame distance below that point where
   the sprite is cut off (a bug climbing out of the ground), null = whole */
function sw25Cell(g, im, L, j, cols, S, x, y, sil, cut) {
  const C = L.c, x0 = x - S / 2, y0 = y - L.ay * S;
  if (cut != null) { sw25Put(g, im, L.nm, j, cols, C, x0, y0, S, Math.max(0, Math.min(1, L.ay + cut / S))); return; }
  if (sil) sw25PutSil(g, sil, im, L.nm, j, cols, C, x0, y0, S); else sw25Put(g, im, L.nm, j, cols, C, x0, y0, S);
}
const SW25B = { x: 0, y: 0, fx: 0, fy: 0, cut: null, br: 1, fl: 0, add: 0 };
function sw25Body(g, a, L, N, j, R, al, open, main) { // rear then front of one yaw
  if (L.body) return L.body(g, a, L, N, j, R, al, main); // a type with layers of its own (07t)
  const B = SW25B, ga = g.globalAlpha; g.globalAlpha = ga * al;
  for (let l = 0; l < 2; l++) {
    const Y = l ? (open || L.f) : L.r; if (!Y) continue; const im = pimg(l ? (open ? N.o : N.f) : N.r), S = Y.w * R * (l ? 1 : B.br), x = B.x + (l ? B.fx : 0), y = B.y + (l ? B.fy : 0);
    sw25Cell(g, im, Y, j, 8, S, x, y, null, B.cut);
    if (!main || B.cut != null) continue;
    if (B.add > 0) { const go = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter'; g.globalAlpha = ga * al * B.add; sw25Cell(g, im, Y, j, 8, S, x, y, null, null); g.globalCompositeOperation = go; g.globalAlpha = ga * al; }
    if (B.fl > 0) { g.globalAlpha = ga * al * B.fl; sw25Cell(g, im, Y, j, 8, S, x, y, l ? N.kf : N.kr, null); g.globalAlpha = ga * al; }
  }
  g.globalAlpha = ga;
}
const SW25LN = { a: 'sw25-legs-a', b: 'sw25-legs-b', c: 'sw25-legs-c' };
function sw25Legs(L) { return SW25LN[L.rig ? L.rig.legs : 'a']; }
function sw25Ok(t) { const L = SWL25.types[t]; if (!P25.on || !L || !L.f || typeof sw25Leg !== 'function' || !paintOn()) return false; const N = sw25Names(t); return !!(pimg(sw25Legs(L)) && pimg(N.f) && (!L.r || pimg(N.r)) && (!L.s || pimg(N.s))); }
const SW25DIRT = {}, SW25SOIL = { ash: [0, 1, 0.93, 0.84], hive: [4, 1.12, 0.84, 0.62], frost: [74, 0.94, 1, 1.07] }; // [lighter by, r, g, b]
function sw25Dirt() { // a low bank of loose earth (snow on a frost planet), drawn once per planet type
  const b = G.world && G.world.pal && SW25SOIL[G.world.pal.deco] ? G.world.pal.deco : 'ash', S = SW25SOIL[b]; let c = SW25DIRT[b]; if (c) return c; c = SW25DIRT[b] = document.createElement('canvas'); c.width = 256; c.height = 102; const g = c.getContext('2d'); let h = 7; const rn = () => (h = h * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 900; i++) { const u = rn() * 2 - 1, v = i / 900, k = 1 - u * u, x = 128 + u * 116 + (rn() - 0.5) * 14, y = 54 - k * 20 * (0.7 + rn() * 0.5) + v * (8 + k * 38), r = (1.5 + rn() * rn() * 11) * (0.4 + 0.6 * k), l = 66 + S[0] - v * 36 + rn() * 14, a0 = rn() * TAU, n = 5 + (rn() * 3 | 0); // back crest (lit) first, front foot (dark) last; angular clods
    for (let q = 0; q < 2; q++) { const d = q ? r * 0.12 : 0, w = q ? r * 0.72 : r; g.fillStyle = q ? 'rgba(' + ((l + 34) * S[1] | 0) + ',' + ((l + 34) * S[2] | 0) + ',' + ((l + 34) * S[3] | 0) + ',.5)' : 'rgba(' + (l * 0.72 * S[1] | 0) + ',' + (l * 0.72 * S[2] | 0) + ',' + (l * 0.72 * S[3] | 0) + ',' + (0.8 + 0.2 * k) + ')';
      g.beginPath(); for (let m = 0; m < n; m++) { const an = a0 + m / n * TAU, rr = w * (0.75 + 0.25 * Math.sin(m * 5.3 + i)); g.lineTo(x - d * 2 + Math.cos(an) * rr * 1.25, y - d * 2.4 + Math.sin(an) * rr * 0.8); } g.closePath(); g.fill(); } }
  return c;
}
/* the whole bug on the ground. jo = bugJolt(a, R) (07-art). Returns false when its art is not ready. */
function sw25Draw(g, a, jo, shade) { // shade: only the ground shadows (drawn for every bug before the depth-sorted bodies)
  const t = a.boss ? cantorSkin(a) : a.art25 && sw25Ok(a.art25) ? a.art25 : a.type; if (!sw25Ok(t)) return false; // art25: a pose baked as sheets of its own, on the same rig
  const L = SWL25.types[t], N = sw25Names(t), T = sw25Rig(t), R = a.vr || a.r, ga0 = g.globalAlpha, leg = a.leg || 0, now = G.t, st = a.state;
  swGait(a, T, R); const S = sw25State(a, T, R);
  // baked yaw: kept until the heading is well into the next one, then a short crossfade (none while it whips round)
  const NA = SWL25.angles || 32, step = TAU / NA; let e = S.j < 0 ? 9 : S.yaw - S.j * step; e = Math.atan2(Math.sin(e), Math.cos(e));
  const FD = R < 19 ? 0 : 0.05 + Math.min(0.08, R * 0.0013); // small bugs just switch: the step is a few pixels and a ghost shows more than it hides
  if (S.j < 0 || Math.abs(e) > step * 0.62) { let j = Math.round(S.yaw / step) % NA; if (j < 0) j += NA; S.jp = FD && S.j >= 0 && S.w < step / FD * 0.8 ? S.j : -1; S.j = j; S.k = S.jp < 0 ? 1 : 0; }
  else if (S.k < 1) { S.k = Math.min(1, S.k + S.dt / FD); if (S.k >= 1) S.jp = -1; }
  { let y = S.j * step; if (S.jp >= 0) { const d = Math.atan2(Math.sin((S.jp - S.j) * step), Math.cos((S.jp - S.j) * step)); y += d * (1 - S.k); } S.hy = y; } // the hips turn smoothly with the fade
  const ch = Math.cos(S.hy), sh = Math.sin(S.hy), gm = a.gm || 0, tw = TAU * (a.gc || 0), hvy = t === 'brute' || t === 'charger' || t === 'titan' || !!a.boss;
  const wind = (st === 1 && (t === 'brute' || t === 'charger')) || !!(a.boss && a.boss.wind > 0), crouch = t === 'hunter' && st === 1, leap = t === 'hunter' && st === 2, s = a.emerge > 0 ? clamp(1 - a.emerge / 0.5, 0.02, 1) : 1;
  // where the body is: gait bob and sway, breathing, bite, wind-up, leap, hits
  let ox = jo.x, oy = jo.y, oz = (Math.cos(tw * 2) * (hvy ? 0.022 : 0.035) - 0.01) * R * gm + Math.sin(now * (T.brf || 2.3) + leg * 5) * T.br * 0.6 * R * (1 - gm), fwd = 0, fup = 0;
  { const w = Math.sin(tw) * T.sway * 0.5 * R * gm; ox -= sh * w; oy += ch * w; }
  oz += jo.z; fwd += jo.f * 0.3; fup -= jo.f * 0.3; // pressed onto its legs; a shot from ahead throws the head up and back
  if (a.stag > 0) { const w = Math.sin(now * 40) * 0.06 * R; ox -= sh * w; oy += ch * w; oz -= 0.05 * R; }
  if (a.bite > 0) { const q = 1 - a.bite / 0.16; fwd = -0.07 * q; fup = 0.13 * q; oz += 0.04 * R * q; } else if (a.lunge > 0) { const q = a.lunge / 0.12; fwd = 0.16 * q; fup = -0.05 * q; }
  if (wind) { fwd = -0.05; ox -= ch * 0.06 * R; oy -= sh * 0.06 * R; oz -= 0.05 * R; ox += Math.sin(now * 53) * 0.012 * R; }
  if (crouch) { ox -= ch * 0.12 * R; oy -= sh * 0.12 * R; oz -= 0.13 * R; }
  if (leap) oz += Math.sin(clamp(1 - (a.stT || 0) / 0.35, 0, 1) * Math.PI) * 1.5 * R;
  if (a.boss) oz += cantorLift(a) * R; // 04o
  if (a.pose25) { ox += a.pose25.x; oy += a.pose25.y; oz += a.pose25.z; } // a special leans its body over its planted feet
  if (s < 1) oz -= (1 - s) * (T.hz[0] + 0.35) * R;
  if (Math.sin(now * 1.3 + leg * 9) > 0.94) fwd += Math.sin(now * 41) * 0.012;
  if (a.dk) { oz += a.dk.dz * R; fup += a.dk.fu; } // dying: the body sinks between its planted feet (04n-kills)
  const far = AQ.simpleLegs || R * SCALE * DPR < 9;
  sw25Pose(a, T, R, ox, oy, oz, leap || a.air || (a.dk && a.dk.air) ? 1 : 0, s < 1 ? s : 0);
  const B = SW25B, gx = a.x + ox, gy = a.y + oy; B.x = gx; B.y = p25y(gy, oz); S.X = B.x; S.Y = B.y; S.Z = oz;
  // the head may only move apart from the rear when it is on the near side (the front layer is cut away behind the rear)
  const op = clamp(0.35 + sh * 1.2, 0, 1); B.fx = ch * fwd * R * op; B.fy = (sh * fwd * P25.sp - fup * P25.cp) * R * op;
  B.br = 1 + Math.round((0.5 + 0.5 * Math.sin(now * (T.brf || 2.3) + leg * 5)) * 3) / 3 * T.br; if (g.gl) B.br = 1 + (0.5 + 0.5 * Math.sin(now * (T.brf || 2.3) + leg * 5)) * T.br;
  const gc = (0.25 + 0.5 * s) * R; B.cut = s < 1 ? gc - (B.y - p25y(a.y, 0)) : null; /* the cut stays at the ground while the body comes up through it */ B.fl = a.flash > 0 ? Math.min(1, a.flash / 0.06) * 0.85 : 0;
  B.add = wind ? 0.35 + 0.3 * Math.sin(now * 40) : a.burn > 0 ? 0.3 + 0.2 * Math.sin(now * 25 + leg * 7) : 0;
  if (shade) { // shadows: the body's falls further down-sun the higher it is
  const hz = Math.max(0, oz), sx = gx + hz * SW25SUN[0], syy = p25y(gy + hz * SW25SUN[1], 0), sa = (leap ? 0.65 : 1) * s;
  if (L.s) { const im = pimg(N.s), W = L.s.w * R; if (S.jp >= 0) { g.globalAlpha = ga0 * sa * (1 - S.k); sw25Cell(g, im, L.s, S.jp, 8, W, sx, syy, null, null); } g.globalAlpha = ga0 * sa * (S.jp >= 0 ? S.k : 1); sw25Cell(g, im, L.s, S.j, 8, W, sx, syy, null, null); }
  g.globalAlpha = ga0 * (s < 1 ? s : 1); const P = SW25P;
  if (!far && typeof sw25LegShadow === 'function') for (let i = 0; i < 54; i += 9) { const th = T.wk[i / 18 | 0]; sw25LegShadow(g, P, i, th); sw25LegShadow(g, P, i + 3, th); }
  g.globalAlpha = ga0; S.dt = 0; /* the body pass of this frame poses the same legs again without moving on */ return true; }
  const O = SW25O, near = SW25Q.near; g.globalAlpha = ga0 * (s < 1 ? s : 1);
  SW25NH.on = s === 1 && ga0 > 0.4 && typeof lit25Shape === 'function' && LIT25.on; // whole and not cloaked: its shape goes along, in the same order as the colour
  for (let n = 0; n < near; n++) sw25LegOne(g, T, O[n]);
  g.globalAlpha = ga0;
  const open = t === 'titan' && st >= 1 && L.o && pimg(N.o) ? L.o : null, lean = jo.r * 0.45, sq = lean || jo.sx !== jo.sy;
  if (sq) { const k = Math.abs(ch); g.save(); g.translate(B.x, B.y); if (lean) g.rotate(lean); g.scale(jo.sx * k + jo.sy * (1 - k), 1 + Math.min(0, jo.z / R) * 0.25); g.translate(-B.x, -B.y); } // the body rolls and gives, the legs stay
  if (S.jp >= 0) { // crossfade: the new yaw comes up over the old one, then the old one goes from under it, so the bug is never see-through
    if (S.k < 0.5) { sw25Body(g, a, L, N, S.jp, R, 1, open, false); sw25Body(g, a, L, N, S.j, R, S.k * 2, open, true); }
    else { sw25Body(g, a, L, N, S.jp, R, 2 - S.k * 2, open, false); sw25Body(g, a, L, N, S.j, R, 1, open, true); }
  } else sw25Body(g, a, L, N, S.j, R, 1, open, true);
  g.globalAlpha = ga0 * (s < 1 ? s : 1);
  if (L.nh && SW25NH.on) sw25Shape(g, pimg(N.nh), L.nh, S.j, 8, L.nh.w * R, B.x, B.y, SW25NH.z + oz);
  if (sq) g.restore();
  for (let n = near; n < 6; n++) sw25LegOne(g, T, O[n]); SW25NH.on = false;
  g.globalAlpha = ga0;
  if (s < 1) { const w = R * (1.7 + 0.5 * s) * (t === 'titan' ? 1.3 : 1), q = Math.min(1, (1 - s) * 2.5); g.globalAlpha = ga0 * q; g.drawImage(sw25Dirt(), B.x - w, p25y(a.y, 0) + gc - w * 0.38, w * 2, w * 0.8); g.globalAlpha = ga0; } // heaved earth hides where it is cut
  // status
  if (a.burn > 0 || a.slow > 0 || (t === 'titan' && st >= 1)) { const go = g.globalCompositeOperation, cx = B.x, cyy = B.y - (L.zmax || 0.6) * 0.5 * R * P25.cp; g.globalCompositeOperation = 'lighter';
    if (a.burn > 0 || a.slow > 0) { g.globalAlpha = ga0 * (a.burn > 0 ? 0.5 + 0.2 * Math.sin(now * 25 + leg * 7) : 0.3); const w = R * 1.9; g.drawImage(swDisc(a.burn > 0 ? '255,120,30' : '120,220,70'), cx - w, cyy - w * 0.85, w * 2, w * 1.7); }
    if (t === 'titan' && st >= 1 && sh > -0.35) { g.globalAlpha = ga0; const w = R * (st === 1 ? 0.3 + 0.08 * Math.sin(now * 30) : 0.46), m = (T.mouth || 1.1) * R; g.drawImage(swDisc('255,210,110'), cx + ch * m - w, p25y(gy + sh * m, oz + (T.mouthZ != null ? T.mouthZ : 0.42) * R) - w, w * 2, w * 2); }
    g.globalCompositeOperation = go; }
  g.globalAlpha = ga0; S.dt = 0; return true;
}
/* one shape cell for the light pass (08y-lit25), h = height of the cell's ground point */
function sw25Shape(g, im, L, j, cols, S, x, y, h) { if (im) sw25PutShape(g, L.nm || im.__pn, j, cols, L.c, x - S / 2, y - L.ay * S, S, h); }
/* ground shadow of one bug (draw() calls it for all of them before the depth queue, so no shadow lies on a body) */
function sw25Shade(g, a) {
  if (a.colo || a.under || a.type === 'flyer' || (a.d && (a.d.mach || a.d.coda)) || !sw25Ok(a.boss ? cantorSkin(a) : a.type)) return false;
  const ga = g.globalAlpha; if (a.stalk) g.globalAlpha = ga * (a.cl == null ? 1 : a.cl); sw25Draw(g, a, bugJolt(a, a.r), true); g.globalAlpha = ga; return true;
}
/* Everything drawAlien does for a Swarm unit, in the tilted view (hook: first lines of drawAlien, 07-art). Returns false to fall back. */
function sw25Alien(g, a) {
  if (!P25.on || a.colo || (a.d && (a.d.mach || a.d.coda))) return false;
  if (a.type === 'flyer') return typeof sw25Flyer === 'function' && (typeof sw25FlyerShadow !== 'function' || (sw25FlyerShadow(g, a), true)) && sw25Flyer(g, a) !== false;
  if (a.under) return typeof sw25Mound === 'function' && sw25Mound(g, a) !== false;
  if (!sw25Ok(a.boss ? cantorSkin(a) : a.type)) return false;
  const ga0 = g.globalAlpha, sd = a.shield && typeof sw25Shield === 'function';
  if (a.stalk) { const want = stalkerSeen(a) ? 1 : 0.09; a.cl = a.cl == null ? want : a.cl + (want - a.cl) * 0.15; g.globalAlpha = ga0 * a.cl; }
  if (a.type === 'titan') g.globalAlpha = ga0 * v25Fade(a, a.x, a.y, a.r * 1.6, a.r * SWL25.types.titan.zmax); // see-through while the soldier stands behind it
  if (a.type === 'burrower' && typeof sw25Breach === 'function' && sw25Breach(g, a)) { sw25Marks(g, a); return true; } // breaking out of the ground or digging in
  if (sd) sw25Shield(g, a, true);
  if (a.type === 'titan' && a.state === 2 && Math.sin(a.beamA) < -0.3) sw25Beam(g, a);
  sw25Draw(g, a, bugJolt(a, a.r));
  if (sd) sw25Shield(g, a, false);
  sw25Marks(g, a); g.globalAlpha = ga0; return true;
}
function sw25Beam(g, a) { // the bile beam runs from the maw down to the ground (drawn before the body when it points away from the camera)
  const T = sw25Rig(a.type), R = a.r, ca = Math.cos(a.beamA), sa = Math.sin(a.beamA), m = (T.mouth || 1.1) * R, bl = a.r + (a.beamL == null ? 380 : a.beamL), x0 = a.x + ca * m, yy = p25y(a.y + sa * m, (T.mouthZ != null ? T.mouthZ : 0.42) * R), x1 = a.x + ca * bl, y1 = p25y(a.y + sa * bl, 0);
  const go = g.globalCompositeOperation; g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, yy); g.lineTo(x1, y1);
  g.strokeStyle = 'rgba(255,160,30,.3)'; g.lineWidth = 30 + Math.sin(G.t * 40) * 4; g.stroke(); g.strokeStyle = 'rgba(255,210,90,.8)'; g.lineWidth = 11; g.stroke(); g.strokeStyle = 'rgba(255,255,220,.9)'; g.lineWidth = 3; g.stroke(); g.globalCompositeOperation = go;
}
function sw25Marks(g, a) { // the marks of drawAlienMarks (07-art), standing over the projected body
  const R = a.r, t = a.type, L = SWL25.types[a.boss ? cantorSkin(a) : t], y0 = p25y(a.y, 0), top = p25y(a.y, (L.zmax || 0.6) * R) - R * 0.95;
  if (a.calling > 0) { bar(a.x, top - 14, 44, 1 - a.calling / a.callMax, '#ff9a3a'); g.fillStyle = Math.sin(G.t * 16) > 0 ? '#ff9a3a' : '#fff'; g.font = '700 16px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.fillText('!', a.x, top - 18); }
  if (a.stun > 0 && !blaDown(a)) { g.strokeStyle = 'rgba(140,220,255,' + (0.5 + 0.4 * Math.sin(G.t * 12)) + ')'; g.lineWidth = 2; g.beginPath(); g.ellipse(a.x, y0, R + 5, (R + 5) * P25.sp, 0, 0, TAU); g.stroke(); }
  if ((t === 'brute' || t === 'charger' || t === 'spewer') && a.hp < a.max && !a.boss) bar(a.x, top - 6, 44, a.hp / a.max, '#ff6b4a');
  if (t === 'titan') { bar(a.x, top - 14, 140, a.hp / a.max, '#ffb21e'); g.fillStyle = '#ffb21e'; g.font = '700 13px "Barlow Condensed", sans-serif'; g.textAlign = 'center'; g.fillText('BILE TITAN', a.x, top - 20);
    if (a.state === 2 && Math.sin(a.beamA) >= -0.3) sw25Beam(g, a);
  }
}
/* corpse d (decal kind 3; hook: first line of drawCorpse, so the slide of corpseKick is applied here): 16 yaws, its shadow is baked in */
function sw25Corpse(g, d) {
  const L = SWL25.types[d.type]; if (!P25.on || !L || !L.d || !paintOn()) return false; const N = sw25Names(d.type), im = pimg(N.d); if (!im) return false;
  const age = G.t - d.t0; if (age > 20) return false;
  const f = !d.body && (d.vx || d.vy) ? (1 - Math.exp(-9 * Math.min(age, 1))) / 9 : 0, x = d.x + (f && d.vx * f), y = d.y + (f && d.vy * f), rot = d.rot + (f && d.spin * f) + 0.4;
  const ga0 = g.globalAlpha, sink = d.lv ? 0 : Math.min(1, age / 20) * 0.04 * d.r, al = clamp((20 - age) / 3, 0, 1), S = d.r * (1 - Math.min(1, age / 20) * 0.05), lit = al * ga0 > 0.5 && typeof lit25Shape === 'function' && LIT25.on;
  // thrown or leaning in a pile: a step of the flip (layer t, no shadow of its own); lying flat: the corpse with its shadow
  if (L.t && d.body) { const k = sw25Flip(d, L.t.n), T = k || (d.body === 1 && d.z > 1) ? pimg(N.t) : null;
    if (T) { const up = d.body === 1 ? Math.abs(Math.sin(k / L.t.n * TAU)) * 0.45 * d.r : 0.08 * d.r; // the middle rises when it stands on end, so nothing sinks into the ground
      g.globalAlpha = ga0 * al; sw25Cell(g, T, L.t, k * 16 + sw25Yaw16(rot), 16, L.t.w * S, x, p25y(y, up), null, null); g.globalAlpha = ga0;
      if (lit && L.tn) sw25Shape(g, pimg(N.tn), L.tn, k * 16 + sw25Yaw16(rot), 16, L.tn.w * S, x, p25y(y, up), SW25NH.z + up - L.tn.hb * S); return true; } }
  g.globalAlpha = ga0 * al; sw25Cell(g, im, L.d, sw25Yaw16(rot), 4, L.d.w * S, x, p25y(y, -sink), null, null); g.globalAlpha = ga0;
  if (lit && L.dn) sw25Shape(g, pimg(N.dn), L.dn, sw25Yaw16(rot), 4, L.dn.w * S, x, p25y(y, -sink), SW25NH.z); return true;
}
function sw25Yaw16(rot) { const i = Math.round(rot / TAU * 16) % 16; return i < 0 ? i + 16 : i; }
/* which step of the baked flip a body is at. The physics keeps pitch and roll apart, the art has one skew axis: they are added up, roll
   counted in the direction pitch turns, so a body never seems to hang still while both are moving. */
function sw25Flip(d, n) {
  if (d.flS !== d.sid) { d.flS = d.sid; d.flR = 0; } if (!d.flR && d.pitch && d.roll) d.flR = d.pitch * d.roll < 0 ? -1 : 1;
  const k = Math.round((d.pitch + (d.flR || 1) * d.roll) / TAU * n) % n; return k < 0 ? k + n : k;
}
/* The shadow of a body in the air or on top of others, on the ground under it: moves off along the sun and softens with height. Drawn before anything stands up. */
function sw25CorpseShade(g, d) {
  const L = SWL25.types[d.type], z = d.z || 0; if (!L || !L.t || z < 1 || !paintOn()) return false;
  const k = 1 / (1 + z * 0.004), w = d.r * 1.75 * (1 + z * 0.002), h = w * P25.sp, x = d.x + z * SW25SUN[0], y = p25y(d.y + z * SW25SUN[1], 0), ga0 = g.globalAlpha;
  g.globalAlpha = ga0 * 0.95 * k * clamp((20 - (G.t - d.t0)) / 3, 0, 1); g.drawImage(swDisc('0,0,0'), x - w, y - h, w * 2, h * 2); g.globalAlpha = ga0; return true;
}
/* 2.5D: every corpse lies on the blood and scorch marks (drawn before them, those covered a pile). Flat ones in the order they fell;
   bodies in the air or on top of others go through the depth queue with everything that stands. */
function drawCorpses25(vis) {
  killShade25(vis); // shadows of what is still going down (04n-kills)
  for (const d of DECALS) if (d.on && d.kind === 3 && !d.dg && (d.z || 0) > 1 && vis(d.x, d.y, d.r * 3)) sw25Hook(sw25CorpseShade, d, groundZ(d.x, d.y));
  for (const d of DECALS) { if (!d.on || d.kind !== 3 || !vis(d.x, d.y, d.r * 2)) continue;
    if (d.dg) V25Q.add(v25Key(d.y, d.z), drawKill25, d); else if ((d.z || 0) > 1 || d.lv > 0) V25Q.add(v25Key(d.y + (d.lv || 0) * 6, d.z), TI25_U[d.type] ? drawTi25Wreck : drawCorpse, d); else drawCorpse(d); }
}
/* glow mask into the glow map E (projected drawing frame, additive), where sw25Draw last put the body */
function sw25Glow(E, a) {
  const t = a.boss ? cantorSkin(a) : a.art25 && sw25Ok(a.art25) ? a.art25 : a.type, L = SWL25.types[t]; if (!P25.on || !L || !L.g || !a.s25 || a.under || a.emerge > 0.3 || !sw25Ok(t)) return false; const im = pimg(sw25Names(t).g); if (!im) return false;
  const S = a.s25, C = L.g.c, W = L.g.w * (a.vr || a.r), j = S.j < 0 ? 0 : S.j, ga = E.globalAlpha, go = E.globalCompositeOperation, x = S.X, y = S.Y;
  let al = a.stalk && !stalkerSeen(a) ? 0.15 : 0.78 + 0.22 * Math.sin(G.t * 4 + (a.leg || 0)); if (t === 'titan' && a.state >= 1) al = 1; al = Math.min(1, al + hitGlow(a)); if (a.boss) al *= cantorGlow(a);
  E.globalCompositeOperation = 'lighter'; E.globalAlpha = ga * al; sw25Put(E, im, L.g.nm, j, 8, C, x - W / 2, y - L.g.ay * W, W);
  if (a.d && a.d.rear && !a.boss) { E.globalAlpha = ga * (0.5 + 0.5 * Math.sin(G.t * 6 + (a.leg || 0))); sw25Put(E, im, L.g.nm, j, 8, C, x - W / 2, y - L.g.ay * W, W); } // the weak spot throbs
  E.globalAlpha = ga; E.globalCompositeOperation = go; return true;
}
/* the glow map in 2.5D (08-fx renderLighting, instead of paintGlowBugs); E has the squashed world transform */
function sw25GlowAll(E, vis) {
  for (const a of G.aliens) { if (a.dead || a.colo || a.type === 'flyer' || !vis(a.x, a.y, a.r * 4)) continue;
    E.save(); E.scale(1, 1 / V25.KY); E.translate(0, -v25Z(a) * V25.KZ); sw25Glow(E, a); E.restore(); }
  E.save(); E.scale(1, 1 / V25.KY); sw25AirGlow(E, vis); E.restore();
}
