/* 2.5D light lab: a small ash-planet scene for js/08y-lit25.js, without the game. The sprites are stand-ins, raycast here from
   simple solid shapes with the tilted camera into a colour canvas and an NH canvas (see 08y for the encoding).
   LAB.scene(name, o) draws one still; tools/25d/shot.mjs takes the pictures. */
LIT25.sunBaked = false; // the stand-in sprites have no baked sun: shade them live
const LAB = { k: 1.25, spr: {}, img: {}, W: 1280, H: 800 };
const labRng = s => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/* solids: { e: [x,y,z, rx,ry,rz, turn], c: [r,g,b] } an ellipsoid, { s: [x0,y0,z0, x1,y1,z1, r0,r1], c } a tapered capsule; world units, z up, y toward the camera */
function labDist(q, x, y, z) {
  if (q.e) { const e = q.e; let dx = x - e[0], dy = y - e[1], dz = z - e[2]; if (e[6]) { const c = Math.cos(e[6]), s = Math.sin(e[6]), a = dx * c + dy * s; dy = dy * c - dx * s; dx = a; }
    const a = dx / e[3], b = dy / e[4], c = dz / e[5], k0 = Math.sqrt(a * a + b * b + c * c), a2 = a / e[3], b2 = b / e[4], c2 = c / e[5], k1 = Math.sqrt(a2 * a2 + b2 * b2 + c2 * c2) || 1e-6; return k0 * (k0 - 1) / k1; }
  const s = q.s, ax = s[3] - s[0], ay = s[4] - s[1], az = s[5] - s[2], px = x - s[0], py = y - s[1], pz = z - s[2], t = Math.max(0, Math.min(1, (px * ax + py * ay + pz * az) / (ax * ax + ay * ay + az * az || 1)));
  return Math.hypot(px - ax * t, py - ay * t, pz - az * t) - (s[6] + (s[7] - s[6]) * t);
}
/* o: { r: half width, top: height, res: px per unit, rough: bump size, f: bump frequency } */
function labSprite(solids, o) {
  const { KY: sy, KZ: hz } = V25, res = o.res || 2, r = o.r, top = o.top, w = Math.ceil(r * 2 * res), up = r * sy + top * hz, h = Math.ceil((up + r * sy) * res);
  const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, col = mk(), nh = mk(), gc = col.getContext('2d'), gn = nh.getContext('2d'), A = gc.createImageData(w, h), B = gn.createImageData(w, h);
  const bump = o.rough || 0, f = o.f || 0.2; let hit = null;
  const D = (x, y, z) => { let d = 1e9; for (const q of solids) { const v = labDist(q, x, y, z); if (v < d) { d = v; hit = q; } } if (bump && d < bump * 4) d += bump * (Math.sin(x * f + 1.3) * Math.sin(y * f * 1.1) * Math.sin(z * f * 0.9 + 0.5) + 0.45 * Math.sin(x * f * 2.7) * Math.sin(y * f * 2.3 + 2) * Math.sin(z * f * 2.9)); return Math.max(d, -z); };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const X = (i + 0.5) / res - r, Y0 = ((j + 0.5) / res - up) / sy; let T = (top + 4) / sy, ok = false, x = X, y = 0, z = 0;
    for (let n = 0; n < 90 && T > -1; n++) { y = Y0 + hz * T; z = sy * T; const d = D(x, y, z); if (d < 0.12) { ok = z > 0.05; break; } T -= d * 0.8; }
    if (!ok) continue;
    D(x, y, z); const c = hit.c, e = 0.35, nx0 = D(x + e, y, z) - D(x - e, y, z), ny0 = D(x, y + e, z) - D(x, y - e, z), nz0 = D(x, y, z + e) - D(x, y, z - e), l = Math.hypot(nx0, ny0, nz0) || 1, nx = nx0 / l, ny = ny0 / l, nz = nz0 / l;
    let ao = 1; for (const a of [3, 8, 18]) ao -= Math.max(0, a - D(x + nx * a, y + ny * a, z + nz * a)) / a * 0.2; ao = Math.max(0.35, ao) * (0.7 + 0.3 * Math.min(1, z / 14));
    const p = (j * w + i) * 4; for (let q = 0; q < 3; q++) A.data[p + q] = c[q] * ao; A.data[p + 3] = 255;
    B.data[p] = 127.5 + 127.5 * nx; B.data[p + 1] = 127.5 + 127.5 * (-ny * sy + nz * hz); B.data[p + 2] = Math.min(255, z / LIT25.HMAX * 255); B.data[p + 3] = 255;
  }
  gc.putImageData(A, 0, 0); gn.putImageData(B, 0, 0);
  return { col, nh, w: w / res, h: h / res, ax: r, ay: up };
}
function labBug(s, c, d, legs, turn) { // s: size; the body points along turn
  const ct = Math.cos(turn), st = Math.sin(turn), P = (x, y) => [x * ct - y * st, x * st + y * ct], q = [];
  const el = (x, y, z, a, b, e, col) => { const p = P(x, y); q.push({ e: [p[0] * s, p[1] * s, z * s, a * s, b * s, e * s, turn], c: col }); };
  el(-1.1, 0, 1.15, 1.25, 0.95, 0.8, c); el(-0.5, 0, 1.45, 0.7, 0.75, 0.55, d); el(0.25, 0, 1.1, 0.75, 0.65, 0.6, c); el(1.1, 0, 1, 0.55, 0.5, 0.42, d);
  for (const v of [-1, 1]) { for (let i = 0; i < legs; i++) { const x = 0.7 - i * 0.7, a = P(x, v * 0.5), k = P(x * 1.5, v * 1.7), f = P(x * 1.9, v * 2.5);
      q.push({ s: [a[0] * s, a[1] * s, s, k[0] * s, k[1] * s, 2 * s, 0.2 * s, 0.15 * s], c: d }, { s: [k[0] * s, k[1] * s, 2 * s, f[0] * s, f[1] * s, 0, 0.15 * s, 0.05 * s], c }); }
    const a = P(1.4, v * 0.3), b = P(2.1, v * 0.18); q.push({ s: [a[0] * s, a[1] * s, 0.9 * s, b[0] * s, b[1] * s, 0.7 * s, 0.14 * s, 0.03 * s], c: [190, 160, 120] }); }
  return q;
}
async function labInit() {
  const cv = document.getElementById('c'); cv.width = LAB.W; cv.height = LAB.H;
  LAB.g = GLX.init(cv, { software: true }); if (!LAB.g) throw new Error('no WebGL2: ' + GLX.why); ctx = LAB.g;
  const im = new Image(); im.src = '/assets/painted/gm-ash-0.webp'; await im.decode(); LAB.img.ground = im;
  const S = LAB.spr, dk = [92, 62, 48], br = [128, 78, 50], rk = [104, 98, 98];
  S.skitA = labSprite(labBug(9, br, dk, 3, 0.5), { r: 32, top: 26, res: 3 });
  S.skitB = labSprite(labBug(9, br, dk, 3, 2.6), { r: 32, top: 26, res: 3 });
  S.titan = labSprite(labBug(46, [112, 74, 58], [78, 56, 52], 3, 1.1), { r: 150, top: 130, res: 1.6, rough: 1.2, f: 0.16 });
  S.man = labSprite([{ s: [-4, 0, 0, -3, 0, 14, 3, 3.4], c: [60, 62, 68] }, { s: [4, 0, 0, 3, 0, 14, 3, 3.4], c: [60, 62, 68] }, { e: [0, 0, 21, 8, 5.5, 9, 0], c: [92, 94, 100] }, { e: [-8, 0, 26, 3.6, 3.6, 3.6, 0], c: [214, 170, 40] }, { e: [8, 0, 26, 3.6, 3.6, 3.6, 0], c: [214, 170, 40] }, { e: [0, 0.5, 34, 4.6, 4.8, 5, 0], c: [96, 98, 106] }, { s: [5, 4, 21, 26, 9, 21, 1.5, 1.1], c: [44, 44, 48] }], { r: 30, top: 42, res: 3 });
  const R = labRng(7); for (let i = 0; i < 4; i++) { const a = 26 + R() * 22, t = 40 + R() * 50, q = []; for (let j = 0; j < 4; j++) q.push({ e: [(R() - 0.5) * a, (R() - 0.5) * a * 0.7, t * 0.2, a * (0.5 + R() * 0.4), a * (0.45 + R() * 0.3), t * (0.5 + R() * 0.4), R() * 3], c: rk }); S['rock' + i] = labSprite(q, { r: 80, top: 110, res: 2, rough: 3, f: 0.11 }); }
  while (FX2.loaded < FX2_TEX.length) await new Promise(r => setTimeout(r, 20));
  LAB.ready = true;
}
const LAB_THINGS = [['rock0', -390, -190], ['rock1', 330, 250], ['rock2', -190, 215], ['rock3', 455, -80], ['rock1', -480, 160], ['titan', 175, -130], ['skitA', -150, -60], ['skitB', 60, 60], ['skitA', -250, 60], ['skitB', 120, 205], ['skitA', -20, -215], ['man', -60, 150]];
/* o: { lit: false = colour only, night, dbg, lights: [[x,y,h,r,col,a,sh]], under(g), over(g) }. under: marks on the ground, before the light pass; over: after it. Both get g in
   screen-world coordinates (draw a world point at x, d25Y(y, h)). o.step(dt), o.time: run the clock from 0 to time in 1/60 s steps first */
function labScene(o) {
  o = o || {}; if (o.step) { labSeed = o.seed || 1; G.t = 0; for (const l of LIGHTS) l.life = 0; if (o.start) o.start(); for (let i = Math.round((o.time || 0) * 60); i > 0; i--) { G.t += 1 / 60; for (const l of LIGHTS) if (l.life > 0) l.life -= 1 / 60; o.step(1 / 60); } }
  const g = LAB.g, k = LAB.k, W = LAB.W, H = LAB.H, ox = -W / 2 / k, oy = -H / 2 / k;
  GLX.begin(); lit25Begin(W, H, { k, ox, oy });
  g.setTransform(k, 0, 0, k * V25.KY, -ox * k, -oy * k); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  for (let y = -2; y < 2; y++) for (let x = -2; x < 2; x++) g.drawImage(LAB.img.ground, x * 512, y * 512, 512.5, 512.5);
  g.setTransform(k, 0, 0, k, -ox * k, -oy * k); if (o.under) o.under(g);
  const T = LAB_THINGS.concat(o.things || []).sort((a, b) => a[2] - b[2]), n = lit25Ctx(g);
  for (const [id, x, y] of T) { const s = LAB.spr[id], px = x - s.ax, py = d25Y(y, 0) - s.ay; g.drawImage(s.col, px, py, s.w, s.h); if (n) n.drawImage(s.nh, px, py, s.w, s.h); }
  for (const l of o.lights || []) lit25Light(...l);
  lit25FromEvents();
  LIT25.debug = o.dbg || 0; LIT25.sunK = o.night ? 0 : 1;
  if (o.lit !== false) {
    let lm = null; if (o.night) { lm = LAB.lm || (LAB.lm = GLX.surface(64, 64)); const c = lm.getContext(); c.fillStyle = 'rgb(52,60,92)'; c.fillRect(0, 0, 64, 64); }
    lit25Pass(lm);
  }
  g.setTransform(k, 0, 0, k, -ox * k, -oy * k); if (o.over) o.over(g);
  g.setTransform(1, 0, 0, 1, 0, 0); GLX.present();
}
const LAB_SCENES = {
  flat: { lit: false }, day: {}, night: { night: true, lights: [[-30, 156, 24, 260, '255,200,120', 1.3, true]] },
  blast: { night: true, lights: [[-60, 10, 46, 520, '255,150,60', 2.6, true], [-30, 156, 24, 200, '255,210,140', 0.9, true]] },
  dayblast: { lights: [[-60, 10, 46, 460, '255,150,60', 1.9, true]] }, normals: { dbg: 1 }, shadows: { dbg: 2 },
};
labInit().catch(e => { LAB.err = String(e && e.stack || e); console.error(e); });
