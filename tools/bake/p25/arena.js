/* The boss arenas (06f-arena.js, drawn by 07t-arena-art.js), prefix ar-. Each standing thing is baked twice from one model: `ar-x` with the
   2.5D camera, `ar-x2` from almost straight above (78 degrees, light from the top left) for the top-down view. Fixed things face +y (south).
     node tools/bake/p25-run.mjs arena with=obj,_tithe [only=ar-men,...] [ppu=0.5] [preview=1]
   Diapason: men (Warden tuning stones: 3 standing, 4 fallen by heading), stub (3 broken blocks), thump (idle, 6 of the ram's stroke, burnt
   out), seal (the round floor in the middle), pave (3 slabs x 12 headings), fur (torn furrow, 12 headings).
   Escheat: scrap (3 stacks, 3 collapsed), heap (3 low), tank (full, leaking, burst), plate (the weighbridge), junk (6 pieces x 2). Both: rack. */
'use strict';
(() => {
const D = Math.PI / 180, TAU = Math.PI * 2, f = p25f;
mat25('arSt', { col: '#5c5449', rough: 0.85, metal: 0.05, det: 'concrete', wear: 0.9, grime: 0.9 });
mat25('arStD', { col: '#3c3732', rough: 0.8, metal: 0.05, det: 'concrete', wear: 0.7, grime: 0.9 });
mat25('arGl', { col: '#1c4a55', rough: 0.35, det: 'none', wear: 0, emis: [0.03, 0.17, 0.2] });     // glyphs asleep
mat25('arGlOn', { col: '#2a7f92', rough: 0.3, det: 'none', wear: 0, emis: [0.28, 1.05, 1.25] });   // glyphs lit
mat25('arGlOff', { col: '#1b1d1e', rough: 0.6, det: 'none', wear: 0 });
mat25('arChar', { col: '#2b2825', rough: 0.95, det: 'concrete', wear: 0.5, grime: 0.9 });
mat25('arCharB', { col: '#4a3a26', rough: 0.7, metal: 0.5, det: 'metal', wear: 0.6, grime: 0.9 });
mat25('arEmb', { col: '#2a0e06', rough: 0.9, det: 'none', wear: 0, emis: [0.7, 0.2, 0.05] });
mat25('arAsh', { col: '#3c3733', rough: 0.98, det: 'concrete', wear: 0.1, grime: 0.3 });
mat25('arAshD', { col: '#1f1b19', rough: 0.98, det: 'concrete', wear: 0, grime: 0.3 });
mat25('arSnow', { col: '#8d9ca8', rough: 0.9, det: 'none', wear: 0, grime: 0.2 });
mat25('arIce', { col: '#9fc6da', rough: 0.12, det: 'none', wear: 0, grime: 0.1, emis: [0.05, 0.11, 0.15] });
mat25('arFrost', { col: '#c4dce8', rough: 0.6, det: 'none', wear: 0, grime: 0.2, emis: [0.03, 0.06, 0.08] });
mat25('arTank', { col: '#7f97a4', rough: 0.4, metal: 0.2, det: 'paint', wear: 0.9, grime: 0.6 });
mat25('arGauge', { col: '#2a6a8a', rough: 0.15, det: 'none', wear: 0, emis: [0.3, 0.95, 1.4] });
mat25('arRoof', { col: '#3a412c', rough: 0.7, metal: 0.2, det: 'metal', wear: 0.7, grime: 1 });   // the rack's corrugated roof
mat25('arSign', { col: '#8a867a', rough: 0.7, det: 'paint', wear: 1, grime: 1 });
mat25('arBaleA', { col: '#6e4a33', rough: 0.85, metal: 0.4, det: 'metal', wear: 0.6, grime: 1 });
mat25('arBaleB', { col: '#4f565c', rough: 0.6, metal: 0.6, det: 'metal', wear: 0.8, grime: 1 });
mat25('arBaleC', { col: '#7c6b3a', rough: 0.7, metal: 0.3, det: 'paint', wear: 1, grime: 1 });
const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const worn = (a = 1.3, q = 0.22, s = 0) => `(vnoise(P*${f(q)}+${f(s)})-0.5)*${f(a)}+(vnoise(P*${f(q * 3.4)}+${f(s)})-0.5)*${f(a * 0.35)}`;
const at = (M, pos, rot, fn) => M.frame([0, 0, 0], rot, fn, pos);
function cham(M, c, h, k, o = {}, rd = 0.8) { const q = Math.SQRT1_2, d = (h[0] + h[1] - k) * q; return M.box(c, h, rd, Object.assign({ clip: [[q, q, 0, d], [q, -q, 0, d], [-q, q, 0, d], [-q, -q, 0, d]] }, o)); }
function glyph(M, pos, rot, s, k, g) {
  const G = [[[-1, -1, 0, -1], [0, -1, 0, 0.4], [0, 0.4, 1, 1]], [[-0.8, 1, 0.8, 1], [0.8, 1, 0, 0], [0, 0, 0, -1.2]], [[-0.8, -1, -0.8, 0.6], [-0.8, 0.6, 0.6, 0.6], [0.6, 0.6, 0.6, -0.4]], [[-0.9, 0.2, 0, 1.1], [0, 1.1, 0.9, 0.2], [0, 1.1, 0, -1.1]]][k % 4];
  at(M, pos, rot, () => { for (const [x0, z0, x1, z1] of G) { const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) * s / 2; M.box([(x0 + x1) / 2 * s, 0, (z0 + z1) / 2 * s], [l + 0.6, 0.8, 0.75], 0.15, { m: g, rot: [0, -Math.atan2(dz, dx) / D, 0] }); } }); }
const rubble = (M, r, n, R0, R1, m, S = 1, g = 'rub') => M.group(g, () => { for (let i = 0; i < n; i++) { const a = r() * TAU, d = R0 + r() * (R1 - R0), s = (2 + r() * 4.5) * S; M.box([Math.cos(a) * d, Math.sin(a) * d, s * 0.45], [s, s * (0.6 + r() * 0.4), s * 0.7], s * 0.15, { m: m[i % m.length], rot: [r() * 50 - 25, r() * 50 - 25, r() * 180], tint: 0.85 + r() * 0.3 }); } });

/* ---------- Warden tuning stones ---------- */
function plinth(M) { M.group('pl', () => { cham(M, [0, 0, 3], [31, 30, 4], 17, { m: 'arStD', disp: worn(1.4) }); cham(M, [0, 0, 10], [25, 24, 4], 14, { m: 'arSt', disp: worn(1.2, 0.25, 4) }); for (const s of [-1, 1]) M.box([s * 21, 20.5, 9], [3, 3, 6], 0.8, { m: 'obBronze', rot: [0, 0, s * -45] }); }); }
function men(v) { const M = new P25Model('men' + v), r = rng(11 + v); plinth(M);
  const slab = (x, z0, z1, hx0, hx1, hy, lean, seed, o = {}) => { const n = Math.max(1, Math.round((z1 - z0) / 34)), h = (z1 - z0) / n / 2; at(M, [x, 0, 0], [0, lean, 0], () => { for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, hx = hx0 + (hx1 - hx0) * k, z = z0 + h * (2 * i + 1); M.group('s' + seed + i, () => { cham(M, [0, 0, z], [hx, hy * (1 - 0.18 * k), h - 0.7], 6, { m: i % 2 ? 'arStD' : 'arSt', disp: worn(1.7, 0.17, seed + i * 3), ...o }, 1.4); if (i < n - 1) cham(M, [0, 0, z + h], [hx * 0.93, hy * (1 - 0.18 * k) * 0.93, 1.4], 6, { m: i === 0 ? 'obBronze' : 'arStD' }, 0.3); });
      if (o.gl !== 0) M.group('g' + seed + i, () => glyph(M, [0, hy * (1 - 0.18 * k) + 0.2, z], [0, 0, 0], Math.min(hx * 0.5, 8), i + seed, 'arGl')); } }); };
  if (v === 0) { slab(0, 13, 148, 21, 14, 17, 3, 1); at(M, [0, 0, 0], [0, 3, 0], () => M.group('cap', () => { cham(M, [0, 0, 150], [15.5, 14.5, 3], 6, { m: 'obBronze' }); M.cone([0, 0, 152], [0, 0, 172], 8, 1.4, { m: 'arStD', disp: worn(1.2, 0.3) }); }));
    M.group('bite', () => M.ell([22, 6, 96], [11, 13, 12], { m: 'arStD', sub: 1, disp: worn(4, 0.3) })); }
  if (v === 1) { slab(0, 13, 62, 21, 19, 17, 0, 2); slab(-12.5, 62, 150, 7.4, 5.6, 14, -2.5, 5, { gl: 0 }); slab(12.5, 62, 128, 7.4, 6, 14, 2.5, 8, { gl: 0 }); // the fork
    M.group('fk', () => { cham(M, [0, 0, 64], [21, 18, 3.4], 7, { m: 'obBronze' }); M.box([-7.5, 0, 100], [0.7, 7, 32], 0.2, { m: 'arGl', rot: [0, -2.5, 0] }); M.box([7.8, 0, 94], [0.7, 7, 26], 0.2, { m: 'arGl', rot: [0, 2.5, 0] }); }); }
  if (v === 2) { slab(0, 13, 94, 21, 17, 17, -4, 3); M.group('brk', () => { for (let i = 0; i < 4; i++) M.box([-14 + i * 8 - 6, (i % 2) * 8 - 4, 93 + i * 1.5], [5, 9, 7 + (i * 5) % 7], 1, { m: 'arStD', rot: [i * 14 - 20, 18 - i * 11, i * 30], disp: worn(2, 0.3) }); });
    at(M, [35, 14, 9], [0, 78, 24], () => { M.group('fall', () => { cham(M, [0, 0, 6], [13, 11, 17], 5, { m: 'arSt', disp: worn(1.8, 0.2, 9) }, 1.2); glyph(M, [0, 11.2, 6], [0, 0, 0], 6, 2, 'arGl'); }); }); }
  rubble(M, r, 9, 29, 43, ['arSt', 'arStD']); return M; }
function menDown() { const M = new P25Model('mendown'), r = rng(5); plinth(M); // snapped at the foot, lies along +x in three drums
  M.group('st', () => { cham(M, [0, 0, 20], [19, 16, 9], 6, { m: 'arSt', disp: worn(3, 0.2) }); for (let i = 0; i < 4; i++) M.box([-10 + i * 7, i * 5 - 8, 30], [5, 5, 5], 1, { m: 'arStD', rot: [i * 20 - 30, i * 17 - 20, i * 40], disp: worn(1.6, 0.3) }); });
  [[52, 2, 17, 15, 90, 3], [88, -5, 15, 14, 84, -9], [122, 4, 14, 12, 93, 14]].forEach(([x, y, hz, hx, ry, rz], i) => at(M, [x, y, hx * 0.72], [0, ry, rz], () => M.group('d' + i, () => { cham(M, [0, 0, 0], [hx, hx * 0.95, hz], 5, { m: i % 2 ? 'arStD' : 'arSt', disp: worn(1.9, 0.18, i * 5) }, 1.3); cham(M, [0, 0, -hz - 0.6], [hx * 0.9, hx * 0.86, 1.2], 5, { m: 'obBronze' }, 0.3); at(M, [-hx - 0.2, 0, 0], [0, 0, 90], () => glyph(M, [0, 0, 0], [0, 0, 0], 6, i, 'arGlOff')); })));
  M.group('tip', () => M.cone([140, 6, 7], [156, 9, 4], 7, 1.4, { m: 'arStD', disp: worn(1.2, 0.3) }));
  M.with({ g: 'rb' }, () => { for (let i = 0; i < 16; i++) { const x = 20 + r() * 130, y = (r() - 0.5) * 58, s = 2 + r() * 4; M.box([x, y, s * 0.4], [s, s * 0.8, s * 0.7], s * 0.15, { m: i % 2 ? 'arSt' : 'arStD', rot: [r() * 60, r() * 60, r() * 180] }); } });
  return M; }
function stub(v) { const M = new P25Model('stub' + v), r = rng(31 + v);
  if (v === 0) { cham(M, [0, 0, 11], [22, 17, 13], 7, { m: 'arSt', disp: worn(2, 0.18) }, 1.4); M.ell([14, -6, 26], [12, 14, 9], { m: 'arSt', sub: 1, disp: worn(4, 0.3) }); cham(M, [0, 0, 14], [22.8, 17.8, 1.6], 7, { m: 'obBronze' }); glyph(M, [-6, 17.4, 7], [0, 0, 0], 5, 1, 'arGl'); }
  if (v === 1) { at(M, [-4, 0, 11], [0, 68, 18], () => { cham(M, [0, 0, 0], [13, 12, 24], 5, { m: 'arStD', disp: worn(2, 0.18, 7) }, 1.4); cham(M, [0, 0, 13], [13.6, 12.6, 1.4], 5, { m: 'obBronze' }); glyph(M, [0, 12.3, 0], [0, 0, 0], 6, 3, 'arGl'); }); M.box([13, 13, 5], [9, 6, 6], 1, { m: 'arSt', rot: [10, 14, 30], disp: worn(1.8, 0.2) }); }
  if (v === 2) { for (const [x, y, z, h, rz, m] of [[-9, -5, 9, [12, 10, 10], 12, 'arSt'], [11, 4, 7, [10, 12, 8], -24, 'arStD'], [-3, -3, 24, [10, 9, 6], 40, 'arStD']]) M.box([x, y, z], h, 1.4, { m, rot: [4, -5, rz], disp: worn(2, 0.2, z), g: 'b' + z }); M.tor([4, 14, 8], 9, 1.6, { m: 'obBronze', rot: [72, 0, 12] }); }
  rubble(M, r, 8, 18, 32, ['arSt', 'arStD'], 0.9); return M; }

/* ---------- Warden thumper: a ram of dark stone and bronze under a crown of three pylons ----------
   lift 0..1 = how far up the ram is; st 0 asleep, 1 running, 2 burnt out */
function thump(lift, st) { const M = new P25Model('th' + st + '_' + lift), g = ['arGl', 'arGlOn', 'arGlOff'][st], S = st === 2 ? 'arChar' : 'arSt', SD = st === 2 ? 'arChar' : 'arStD', B = st === 2 ? 'arCharB' : 'obBronze', z = lift * 30;
  M.group('base', () => { cham(M, [0, 0, 3], [29, 28, 4], 16, { m: SD, disp: worn(1, 0.25) }); cham(M, [0, 0, 9], [23, 22, 3], 13, { m: S, disp: worn(0.8, 0.25) }); M.cyl([0, 0, 11], [0, 0, 14.5], 15, 0.8, { m: B }); M.cyl([0, 0, 13], [0, 0, 18], 12, 0, { m: 'obInk', sub: 1 }); M.tor([0, 0, 12.2], 18, 0.9, { m: g }); });
  M.group('bg', () => { for (const x of [-15, 0, 15]) M.box([x, 27.6 - Math.abs(x) * 0.12, 3.4], [4.6, 0.8, 1.1], 0.2, { m: g }); });
  const pyl = (a, k, tilt) => at(M, [0, 0, 0], [0, 0, a], () => at(M, [0, 0, 0], [0, tilt, 0], () => { M.group('p' + a, () => { M.box([22, 0, 27], [5.2, 7, 18], 1.2, { m: S, rot: [0, -5, 0], disp: worn(0.8, 0.3) }); M.box([20.4, 0, 47], [5.6, 7.4, 2], 0.6, { m: B, rot: [0, -5, 0] }); if (k) { M.box([18.6, 0, 66], [4.4, 5.8, 18], 1.1, { m: SD, rot: [0, -7, 0], disp: worn(0.8, 0.3) }); M.box([15.6, 0, 86], [6, 6.4, 3], 0.8, { m: B, rot: [0, -7, 0] }); } });
    M.group('q' + a, () => { M.box([27.4, 0, 27], [0.6, 1.4, 12], 0.2, { m: g, rot: [0, -5, 0] }); if (k) M.box([23, 0, 66], [0.6, 1.2, 11], 0.2, { m: g, rot: [0, -7, 0] }); M.box([26, 0, 11], [6, 9, 4], 1.2, { m: SD }); }); }));
  pyl(30, 1, 0); pyl(150, 1, 0); if (st === 2) pyl(270, 0, 5); else pyl(270, 1, 0);
  if (st < 2) M.group('crown', () => { M.tor([0, 0, 88], 15, 3.4, { m: B }); M.tor([0, 0, 93], 12, 1.6, { m: g }); M.cyl([0, 0, 92], [0, 0, 98], 9, 1, { m: SD }); M.cone([0, 0, 98], [0, 0, 112], 6, 1.2, { m: B }); });
  else M.group('crown', () => { at(M, [4, 8, 84], [16, -13, 0], () => { M.tor([0, 0, 0], 15, 3.4, { m: B }); M.box([6, -14, 0], [8, 7, 6], 1, { m: B, sub: 1 }); }); });
  const ram = () => { M.group('ram', () => { M.cyl([0, 0, 14 + z], [0, 0, 27 + z], 11.4, 1.2, { m: B }); M.cyl([0, 0, 26 + z], [0, 0, 62 + z * 0.75], 7.6, 0.8, { m: 'obInk' }); for (let i = 0; i < 3; i++) M.cyl([0, 0, 32 + z + i * 8], [0, 0, 34.6 + z + i * 8], 8.6, 0.5, { m: g }); M.cyl([0, 0, 56 + z * 0.8], [0, 0, 62 + z * 0.8], 10, 1, { m: B }); }); };
  if (st === 2) at(M, [3, 2, 0], [7, 9, 0], ram); else ram();
  if (st === 2) { M.group('emb', () => { M.ell([2, 4, 13], [9, 8, 2.6], { m: 'arEmb', disp: worn(3, 0.5) }); }); rubble(M, rng(3), 14, 24, 40, ['arChar', 'arCharB'], 0.8); }
  return M; }

/* ---------- flat Warden work: the seal, slabs, a torn furrow ---------- */
function seal() { const M = new P25Model('seal'), r = rng(77); // 3 rings of slabs round a sunken heart where the worm broke through
  const ring = (R0, R1, n, m, z) => { for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 360, R = (R0 + R1) / 2, w = Math.PI * R / n - 0.9, miss = r(); if (R1 > 60 && miss < 0.1) continue; const lift = r() < 0.22 ? r() * 9 - 4 : 0;
      at(M, [0, 0, 0], [0, 0, a], () => M.box([R + (r() - 0.5) * 2, (r() - 0.5) * 1.6, z - 1.6 + (r() - 0.5) * 0.9], [(R1 - R0) / 2 - 0.8, w, 2], 0.6, { m: r() < 0.25 ? 'arStD' : m, tint: 0.72 + r() * 0.3, rot: [lift, -lift * 0.7, 0], disp: worn(0.9, 0.12, i), g: 'r' + R0 + (i >> 2) })); } };
  ring(112, 140, 30, 'arSt', 0.6); ring(80, 110, 22, 'arStD', 0.9); ring(50, 78, 14, 'arSt', 1);
  M.group('ln', () => { M.tor([0, 0, 1.2], 111, 0.9, { m: 'obBronze' }); M.tor([0, 0, 1.4], 79, 0.8, { m: 'arGl' }); });
  for (let i = 0; i < 6; i++) { const a = i * 60 + 12, x = Math.cos(a * D) * 95, y = Math.sin(a * D) * 95; at(M, [x, y, 2.2], [-90, 0, a + 90], () => M.group('gl' + i, () => glyph(M, [0, 0, 0], [0, 0, 0], 8, i, 'arGl'))); }
  M.group('pit', () => { M.cone([0, 0, -8], [0, 0, 0.6], 30, 44, { m: 'arAshD', disp: worn(6, 0.12) }); });
  for (let i = 0; i < 22; i++) { const a = r() * TAU, d = 30 + r() * 24, s = 5 + r() * 7; M.box([Math.cos(a) * d, Math.sin(a) * d, 0.5], [s, s * 0.7, 3], 0.7, { m: i % 3 ? 'arStD' : 'arSt', rot: [r() * 40 - 20, r() * 40 - 20, r() * 180], tint: 0.65 + r() * 0.3, disp: worn(1.5, 0.2, i), g: 'br' + (i >> 3) }); }
  return M; }
function pave(v) { const M = new P25Model('pave' + v), r = rng(41 + v); // a patch of three to five slabs, one row of the ring, long side along y
  for (let i = 0; i < 5; i++) { if (v === 1 && i === 3) continue; if (v === 2 && (i === 0 || i === 2)) continue; const t = v === 2 ? r() * 12 - 6 : r() * 3 - 1.5;
    M.box([(r() - 0.5) * 3, -44 + i * 22, -0.9 + r() * 0.8], [19 - r() * 2, 10, 2], 0.7, { m: r() < 0.35 ? 'arStD' : 'arSt', tint: 0.66 + r() * 0.3, rot: [t, t * 0.6, (r() - 0.5) * (v === 2 ? 16 : 3)], disp: worn(1.2, 0.13, i * 7 + v), g: 's' + (i >> 1) }); }
  M.group('cr', () => { const c = (x0, y0, x1, y1) => M.cap([x0, y0, 1.4], [x1, y1, 1.4], 0.7, { m: 'arAshD', sub: 1 }); }); if (v === 0) { M.group('g', () => at(M, [0, 0, 1.4], [-90, 0, 90], () => glyph(M, [0, 0, 0], [0, 0, 0], 7, 1, 'arGl'))); }
  for (let i = 0; i < 7; i++) { const s = 1.5 + r() * 3; M.box([r() * 44 - 22, r() * 100 - 50, 0.4], [s, s, s * 0.7], 0.3, { m: 'arStD', rot: [r() * 40, r() * 40, r() * 180], g: 'x' }); }
  return M; }
function fur() { const M = new P25Model('fur'), r = rng(9); // the ground thrown up where it passed: two broken ridges and a dark cleft, along x
  M.group('mid', () => M.ell([0, 0, -1.6], [66, 13, 2.6], { m: 'arAshD', disp: worn(3, 0.16) }));
  for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const x = -56 + i * 14 + r() * 6, k = 1 - Math.abs(x) / 90; M.ell([x, s * (16 + r() * 5), -1.5], [12 + r() * 5, 6.5 + r() * 3, (4 + r() * 5) * k + 1.5], { m: r() < 0.6 ? 'arAsh' : 'arAshD', rot: [0, 0, r() * 40 - 20], disp: worn(4.5, 0.2, i * 3 + s), g: 'e' + s + (i >> 2), k: 2 }); }
  for (let i = 0; i < 22; i++) { const s = 1.6 + r() * 4, x = r() * 124 - 62; M.box([x, (r() < 0.5 ? -1 : 1) * (9 + r() * 24), s * 0.3], [s, s * 0.8, s * 0.7], 0.4, { m: i % 2 ? 'arAsh' : 'arAshD', rot: [r() * 60, r() * 60, r() * 180], g: 'c' + (i >> 3) }); }
  return M; }

/* ---------- the Tithe's scrapyard ---------- */
const snow = (M, x, y, z, rx, ry, h = 2.4, s = 0, rz = 0) => M.ell([x, y, z], [rx, ry, h], { m: 'arSnow', rot: [0, 0, rz], disp: `(vnoise(P*0.24+${f(s)})-0.5)*2.4`, g: 'snow' });
function bale(M, c, h, rz, m, s, lean = 0) { const r = rng(s); at(M, c, [lean, lean * 0.6, rz], () => { M.group('bale' + s, () => { M.box([0, 0, 0], h, 1.6, { m, disp: `(vnoise(vec3(P.x*0.2,P.y*0.2,P.z*0.75)+${f(s)})-0.5)*4.2+(vnoise(P*0.5)-0.5)*1.6` }); for (const x of [-0.5, 0.5]) M.box([x * h[0] * 1.1, 0, 0], [1.3, h[1] + 1.2, h[2] + 1.2], 0.3, { m: 'tiSteel' }); });
  M.group('stick' + s, () => { for (let i = 0; i < 7; i++) { const sd = r() < 0.6 ? 1 : -1, z = (r() - 0.5) * h[2] * 1.5, x = (r() - 0.5) * h[0] * 1.7; if (i % 3 === 0) M.cyl([x, sd * (h[1] - 3), z], [x + r() * 6 - 3, sd * (h[1] + 5 + r() * 5), z + r() * 6 - 2], 1.3 + r(), 0.2, { m: ['tiGun', 'tiRust', 'tiBrass'][i % 3] }); else M.box([x, sd * h[1], z], [4 + r() * 5, 1.4, 2 + r() * 3], 0.4, { m: ['tiHull', 'tiRed', 'tiHaz', 'tiHullL', 'tiVerd'][(r() * 5) | 0], rot: [r() * 40 - 20, r() * 60 - 30, r() * 20 - 10] }); } }); }); }
function gear(M, c, rot, R, w, m = 'tiRust', g = 'gear') { at(M, c, rot, () => M.group(g, () => { M.cyl([0, 0, -w], [0, 0, w], R, 0.6, { m }); for (let i = 0; i < 10; i++) { const a = i * 36; M.box([Math.cos(a * D) * (R + 1.6), Math.sin(a * D) * (R + 1.6), 0], [3, 2.4, w * 0.95], 0.4, { m, rot: [0, 0, a] }); } M.cyl([0, 0, -w - 2], [0, 0, w + 2], R * 0.72, 0.4, { m: 'tiInk', sub: 1 }); for (const a of [0, 60, 120]) M.box([0, 0, 0], [R * 0.78, 2.4, w * 0.6], 0.5, { m, rot: [0, 0, a] }); M.cyl([0, 0, -w * 1.2], [0, 0, w * 1.2], R * 0.24, 0.6, { m: 'tiGun' }); })); }
function girder(M, a, b, g = 'gird') { const d = b.map((v, i) => v - a[i]), L = Math.hypot(...d), ry = -Math.asin(d[2] / L) / D, rz = Math.atan2(d[1], d[0]) / D; at(M, a, [0, ry, rz], () => M.group(g, () => { M.box([L / 2, 0, 3.4], [L / 2, 3.2, 0.7], 0.2, { m: 'tiRust' }); M.box([L / 2, 0, -3.4], [L / 2, 3.2, 0.7], 0.2, { m: 'tiRust' }); M.box([L / 2, 0, 0], [L / 2, 0.7, 3], 0.1, { m: 'tiRust' }); })); }
function bits(M, r, n, R0, R1, g = 'bits') { M.group(g, () => { for (let i = 0; i < n; i++) { const a = r() * TAU, d = R0 + r() * (R1 - R0), s = 1.8 + r() * 4, x = Math.cos(a) * d, y = Math.sin(a) * d; if (i % 4 === 3) M.cyl([x, y, 1.4], [x + r() * 12 - 6, y + r() * 12 - 6, 1.4], 1.4, 0.2, { m: 'tiGun' }); else M.box([x, y, s * 0.35], [s, s * 0.7, s * 0.3 + 0.4], 0.3, { m: ['tiRust', 'tiHullD', 'tiBrass', 'tiHull'][i % 4], rot: [r() * 40 - 20, r() * 40 - 20, r() * 180] }); } }); }
function scrap(v) { const M = new P25Model('scrap' + v), r = rng(61 + v);
  if (v === 0) { bale(M, [0, 0, 18], [29, 24, 18], 8, 'arBaleA', 3); bale(M, [2, -2, 52], [25, 22, 16], -14, 'arBaleB', 4, 2); bale(M, [-3, 1, 83], [22, 19, 14.5], 17, 'arBaleC', 5, -3); gear(M, [18, 24, 20], [80, 0, 10], 15, 3); girder(M, [-34, 18, 0], [-13, 4, 98]); snow(M, -3, 0, 98, 19, 15, 3, 1, 17); snow(M, 24, -12, 35, 8, 8, 2, 2); }
  if (v === 1) { bale(M, [-6, -6, 17], [26, 22, 17], -10, 'arBaleB', 8); at(M, [4, 0, 0], [0, 7, 0], () => { M.group('boil', () => { M.cyl([0, 0, 30], [0, 0, 104], 19, 3, { m: 'tiBase', disp: worn(1.6, 0.14) }); for (const z of [38, 62, 86]) M.cyl([0, 0, z], [0, 0, z + 4], 20.4, 0.5, { m: 'tiRust' }); M.ell([-6, 18, 74], [9, 6, 10], { m: 'tiBase', sub: 1, disp: worn(3, 0.4) }); }); M.group('boil2', () => { M.cyl([0, 0, 104], [0, 0, 112], 8, 1, { m: 'tiGun' }); M.box([0, 20, 50], [7, 1.2, 5], 0.3, { m: 'tiBrass' }); M.tor([10, 18, 90], 5, 1.1, { m: 'tiRed', rot: [90, 0, 25] }); }); });
    gear(M, [-26, 20, 14], [72, 0, -24], 13, 2.6, 'tiBrass'); girder(M, [34, 20, 0], [16, 2, 78]); snow(M, 13, -2, 103, 13, 13, 2.6, 3); snow(M, -22, -14, 34, 10, 9, 2, 4); }
  if (v === 2) { const box = (c, h, rz, m, g) => at(M, c, [0, 0, rz], () => { M.group(g, () => { M.box([0, 0, 0], h, 1, { m, disp: `sin(P.x*1.05)*0.5*step(P.z,999.0)+(vnoise(P*0.12)-0.5)*2.2` }); }); M.group(g + 'e', () => { for (const x of [-1, 1]) for (const y of [-1, 1]) M.box([x * h[0], y * h[1], 0], [1.8, 1.8, h[2] + 0.6], 0.4, { m: 'tiGun' }); M.box([0, h[1] + 0.6, 2], [6, 0.8, 5], 0.3, { m: 'tiBrass' }); M.box([-h[0] * 0.55, h[1] + 0.5, -2], [5, 0.7, 3], 0.2, { m: 'tiHaz' }); }); });
    box([0, 0, 21], [30, 22, 20], 4, 'tiRed', 'ca'); box([-3, -2, 62], [27, 20, 19], -12, 'tiBase', 'cb'); bale(M, [6, 0, 92], [17, 15, 10], 25, 'arBaleA', 15, 5); gear(M, [-20, 24, 13], [82, 0, 8], 12, 2.6); girder(M, [30, 24, 2], [36, -6, 80]); snow(M, -14, -4, 82, 13, 13, 2.8, 7); snow(M, 6, 0, 103, 13, 11, 2.4, 8); }
  bits(M, r, 14, 30, 44); return M; }
function scrapDown(v) { const M = new P25Model('scrapd' + v), r = rng(81 + v); // spilled over the ground
  const B = [['arBaleA', 'arBaleB', 'arBaleC'], ['arBaleB', 'arBaleA', 'arBaleB'], ['arBaleC', 'arBaleB', 'arBaleA']][v];
  B.forEach((m, i) => { const a = i * 2.1 + v * 0.8, d = i ? 30 : 8; bale(M, [Math.cos(a) * d, Math.sin(a) * d, 11 + i], [17 - i, 14, 12], r() * 180, m, 20 + v * 3 + i, r() * 26 - 13); });
  gear(M, [-34 + v * 30, 26, 5], [r() * 14, r() * 14, r() * 90], 13, 2.4, v % 2 ? 'tiBrass' : 'tiRust'); girder(M, [-44, -18 + v * 8, 4], [30, -28 + v * 14, 14]); bits(M, r, 24, 14, 60); return M; }
function heap(v) { const M = new P25Model('heap' + v), r = rng(101 + v);
  M.group('hp', () => M.ell([0, 0, -2], [27, 24, 18], { m: 'tiHullD', disp: worn(8, 0.16, v * 9) })); bale(M, [[-8, -4, 12], [7, -6, 10], [0, 4, 11]][v], [13, 11, 10], v * 40, ['arBaleA', 'arBaleC', 'arBaleB'][v], 40 + v, 8);
  gear(M, [[14, 12, 13], [-14, 10, 12], [15, -4, 17]][v], [58, 0, v * 70 - 40], 11, 2.2, v === 1 ? 'tiBrass' : 'tiRust'); girder(M, [-24, 12, 4], [18, -8 + v * 6, 24 + v * 3]);
  M.group('pl', () => { for (let i = 0; i < 8; i++) { const a = r() * TAU, d = 10 + r() * 14; M.box([Math.cos(a) * d, Math.sin(a) * d, 12 - d * 0.3], [7, 5, 0.9], 0.3, { m: ['tiHull', 'tiRed', 'tiBase', 'tiHaz'][i % 4], rot: [r() * 60 - 30, r() * 60 - 30, r() * 180] }); } });
  snow(M, -10, -12, 11, 12, 8, 2.6, v * 5); snow(M, 13, 6, 9, 7, 6, 2, v * 5 + 2); bits(M, r, 12, 24, 36); return M; }

/* ---------- coolant tank: st 0 full, 1 leaking, 2 burst ---------- */
function tank(st) { const M = new P25Model('tank' + st), r = rng(121);
  M.group('skid', () => { cham(M, [0, 0, 3], [25, 24, 3], 9, { m: 'tiBaseD' }); for (const s of [-1, 1]) { M.box([s * 20, 0, 6], [2.4, 25, 2.4], 0.5, { m: 'tiGun' }); M.box([s * 12, 24.4, 3.4], [7, 0.7, 1.8], 0.2, { m: 'tiHaz' }); } });
  if (st < 2) {
    M.group('ves', () => { M.cyl([0, 0, 13], [0, 0, 62], 18.5, 5, { m: 'arTank' }); M.ell([0, 0, 63], [17.6, 17.6, 9], { m: 'arTank' }); M.ell([0, 0, 13], [17.6, 17.6, 7], { m: 'arTank' }); M.cyl([0, 0, 40], [0, 0, 46], 18.9, 0.3, { m: 'tiHaz' }); });
    M.group('fr', () => { M.cyl([0, 0, 8], [0, 0, 26], 18.9, 1, { m: 'arFrost', disp: `max(0.0,(P.z-13.0)*0.13+(vnoise(P*0.28)-0.35)*5.0)` }); M.ell([-3, 3, 71], [12, 11, 2.4], { m: 'arFrost', disp: worn(2.6, 0.3) }); });
    M.group('gz', () => { M.box([0, 17.6, 31], [4.8, 2.6, 13], 0.8, { m: 'tiGun' }); M.box([0, 19.8, 31], [2.6, 1, 10.6], 0.6, { m: 'arGauge' }); for (let i = 0; i < 4; i++) M.box([3.4, 20.3, 24 + i * 5], [1, 0.3, 0.4], 0, { m: 'tiSteel' }); });
    M.group('cage', () => { for (const a of [45, 135, 225, 315]) { const c = Math.cos(a * D) * 21.4, s = Math.sin(a * D) * 21.4; M.cyl([c, s, 5], [c, s, 68], 1.7, 0.3, { m: 'tiGun' }); M.cap([c, s, 67], [c * 0.42, s * 0.42, 76], 1.5, { m: 'tiGun' }); } for (const z of [22, 54]) M.tor([0, 0, z], 21, 1.2, { m: 'tiGun' }); });
    M.group('top', () => { M.cyl([0, 0, 70], [0, 0, 79], 5.4, 0.8, { m: 'tiBrass' }); M.tor([0, 0, 82], 6, 1.1, { m: 'tiRed' }); M.cyl([0, 0, 78], [0, 0, 83], 1.4, 0.2, { m: 'tiSteel' }); M.chain([[5, 0, 75], [16, 2, 76], [23, 6, 64], [24, 8, 30], [22, 12, 8]], [2, 2, 2, 2, 2], { m: 'tiBrass' }); });
    M.group('ic', () => { for (let i = 0; i < 11; i++) { const a = 0.15 + i * 0.27 + r() * 0.1, c = Math.cos(a) * 21, s = Math.sin(a) * 21; M.cone([c, s, 21], [c, s, 21 - 4 - r() * 9], 1.2, 0.15, { m: 'arIce' }); } });
    if (st === 1) { M.group('rip', () => { M.ell([-11, 15, 50], [5, 7, 3.4], { m: 'arGauge', disp: worn(3, 0.5) }); for (let i = 0; i < 6; i++) M.cone([-11 + r() * 8 - 4, 16, 50 + r() * 6 - 3], [-18 + r() * 14, 24 + r() * 3, 52 - r() * 18], 1.8, 0.2, { m: 'arIce' }); M.ell([-13, 30, 0], [18, 14, 2], { m: 'arFrost', disp: worn(2.4, 0.25) }); }); }
  } else {
    M.group('sh', () => { M.cyl([0, 0, 9], [0, 0, 34], 18.5, 2, { m: 'arTank', disp: `max(0.0,(P.z-22.0+7.0*sin(5.0*atan(P.y,P.x))+5.0*vnoise(P*0.3))*0.6)` }); M.cyl([0, 0, 11], [0, 0, 50], 16.6, 1, { m: 'arTank', sub: 1 }); });
    M.group('pet', () => { for (let i = 0; i < 6; i++) { const a = i * 60 + 16; at(M, [0, 0, 0], [0, 0, a], () => M.box([24 + (i % 3) * 4, 0, 15 - (i % 2) * 6], [11, 6.4, 1.1], 0.5, { m: i % 2 ? 'arTank' : 'tiHaz', rot: [r() * 20 - 10, 26 + (i % 3) * 14, 0], disp: worn(1.6, 0.25, i) })); } });
    M.group('cage', () => { for (const [a, x, y, z] of [[45, 30, 26, 22], [135, -34, 20, 12], [225, -19, -17, 52], [315, 26, -28, 30]]) { const c = Math.cos(a * D) * 21.4, s = Math.sin(a * D) * 21.4; M.cap([c, s, 5], [x, y, z], 1.7, { m: 'tiGun' }); } M.tor([-26, 26, 4], 17, 1.2, { m: 'tiGun', rot: [16, 8, 0] }); });
    M.group('ice', () => { for (let i = 0; i < 20; i++) { const a = i / 20 * TAU + r() * 0.3, l = 14 + r() * 20, c = Math.cos(a), s = Math.sin(a), b = 8 + r() * 14; M.cone([c * b, s * b, 2], [c * (b + l), s * (b + l), 8 + r() * 26], 4 + r() * 2.4, 0.3, { m: r() < 0.7 ? 'arIce' : 'arFrost' }); } M.ell([0, 0, 9], [15, 15, 7], { m: 'arFrost', disp: worn(5, 0.2) }); });
    M.group('fl', () => M.ell([0, 0, -0.6], [50, 46, 2.2], { m: 'arFrost', disp: `(vnoise(P*0.1)-0.5)*3.4+(vnoise(P*0.35)-0.5)*1.4` }));
  }
  return M; }

/* ---------- flat Tithe work: the weighbridge and what lies about ---------- */
function plate() { const M = new P25Model('plate'), r = rng(55); // the great scale: a steel disc of bolted segments, ledger marks round the rim
  for (let k = 0; k < 2; k++) { const R0 = [18, 76][k], R1 = [74, 132][k], n = [8, 16][k]; for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 360, R = (R0 + R1) / 2, bent = k && (i === 3 || i === 10); if (k && i === 11) continue;
    at(M, [0, 0, 0], [0, 0, a], () => { const q = Math.PI / n, cy = Math.cos(q), sy = Math.sin(q); M.group('sg' + k + (i >> 1), () => M.box([R, 0, -1 + (bent ? 1.4 : 0)], [(R1 - R0) / 2 - 0.7, R1 * sy, 1.8], 0.4, { m: (i * 7 + k * 3) % 5 === 0 ? 'tiRust' : i % 2 ? 'tiHullD' : 'tiBaseD', tint: 0.8 + r() * 0.35, rot: [bent ? 5 : 0, bent ? -4 : 0, 0], clip: bent ? null : [[-sy, cy, 0, R * sy - 0.6], [-sy, -cy, 0, R * sy - 0.6]], disp: '(vnoise(P*0.08)-0.5)*1.2' })); }); } }
  M.group('rim', () => { M.tor([0, 0, 0.4], 135, 2.2, { m: 'tiGun' }); M.tor([0, 0, 0.9], 75, 1.1, { m: 'tiBrass' }); M.cyl([0, 0, -3], [0, 0, 1.6], 17, 0.8, { m: 'tiBrass' }); M.cyl([0, 0, 1], [0, 0, 3], 9, 0.8, { m: 'tiGun' }); });
  for (let i = 0; i < 48; i++) { const a = i * 7.5, L = i % 6 === 0 ? 9 : 4; if (i > 32 && i < 36) continue; at(M, [0, 0, 0], [0, 0, a], () => M.box([129 - L, 0, 1.1], [L, 0.9, 0.35], 0, { m: i % 6 === 0 ? 'tiHaz' : 'tiBrass', g: 'tk' + (i >> 3) })); }
  M.group('bolts', () => { for (let i = 0; i < 16; i++) { const a = i * 22.5 * D; M.cyl([Math.cos(a) * 66, Math.sin(a) * 66, 0.4], [Math.cos(a) * 66, Math.sin(a) * 66, 1.8], 1.8, 0.4, { m: 'tiSteel' }); } });
  for (let i = 0; i < 9; i++) { const a = r() * TAU, d = 40 + r() * 90; M.ell([Math.cos(a) * d, Math.sin(a) * d, 0.2], [14 + r() * 18, 8 + r() * 10, 1.9], { m: 'arSnow', rot: [0, 0, r() * 180], disp: `(vnoise(P*0.14+${f(i)})-0.5)*4.0`, g: 'sn' + (i >> 2) }); }
  return M; }
function junk(k) { const M = new P25Model('junk' + k), r = rng(141 + k);
  if (k === 0) { gear(M, [0, 0, 3], [4, 5, 10], 21, 3); bits(M, r, 6, 22, 34); }
  if (k === 1) { M.box([0, 0, 1], [26, 16, 1.2], 0.4, { m: 'tiHull', rot: [3, -3, 0], disp: worn(2.4, 0.12) }); M.box([-14, 6, 3], [8, 5, 0.6], 0.2, { m: 'tiHaz', rot: [3, -3, 20] }); M.box([22, -12, 2], [12, 8, 1], 0.3, { m: 'tiRed', rot: [8, 6, 35], disp: worn(2, 0.2) }); bits(M, r, 7, 20, 34); }
  if (k === 2) { girder(M, [-38, -6, 3.6], [36, 8, 3.6]); girder(M, [-8, 26, 3.6], [22, -20, 8], 'g2'); bits(M, r, 6, 12, 30); }
  if (k === 3) { M.group('ch', () => { for (let i = 0; i < 13; i++) { const x = -36 + i * 6, y = Math.sin(i * 0.7) * 12; M.tor([x, y, 1.6], 3.4, 1.1, { m: 'tiGun', rot: [i % 2 ? 70 : 0, 0, Math.cos(i * 0.7) * 48] }); } }); bits(M, r, 5, 10, 30); }
  if (k === 4) { for (const [x, y, a] of [[-14, -6, 20], [12, 8, 75]]) M.frame([0, 0, 0], [0, 0, a], () => M.group('b' + a, () => { M.cyl([-13, 0, 8], [13, 0, 8], 8.6, 1, { m: a > 30 ? 'tiRed' : 'tiBase', disp: worn(1.4, 0.2) }); for (const q of [-6, 6]) M.cyl([q - 0.8, 0, 8], [q + 0.8, 0, 8], 9.3, 0.4, { m: 'tiRust' }); }), [x, y, 0]); bits(M, r, 6, 20, 32); }
  if (k === 5) { M.ell([0, 0, -3], [24, 19, 13], { m: 'tiHullD', disp: worn(8, 0.18), g: 'a' }); M.group('b', () => { M.box([4, 4, 9], [11, 8, 4], 1.5, { m: 'tiHull', rot: [16, -12, 30] }); M.ell([-10, 2, 9], [7, 6, 5], { m: 'tiHullL' }); M.box([-10, 7, 9.4], [3.6, 0.8, 0.9], 0.2, { m: 'tiInk' }); M.cap([12, -8, 4], [30, -16, 2], 2.2, { m: 'tiGun' }); }); bits(M, r, 10, 18, 34); } // a dead Bailiff's shell on the pile
  return M; }

/* ---------- supply rack: ours, dropped at the rim. st 0 stocked, 1 empty ---------- */
function rack(st) { const M = new P25Model('rack' + st);
  M.group('fr', () => { for (const x of [-22, 22]) for (const y of [-11, 11]) M.box([x, y, 25], [1.6, 1.6, 25], 0.4, { m: 'gun' }); for (const z of [5, 24, 43]) { M.box([0, 0, z], [23, 12, 1.1], 0.3, { m: 'oliveD' }); M.box([0, 12.6, z], [23, 0.6, 1.7], 0.2, { m: 'hazard' }); } M.box([0, -11.6, 25], [22, 0.6, 20], 0.2, { m: 'olive' }); });
  M.group('roof', () => { M.box([0, 0, 51], [25, 14, 1.6], 0.6, { m: 'arRoof', rot: [-7, 0, 0] }); for (let i = 0; i < 7; i++) M.box([-21 + i * 7, 0, 52.4], [0.9, 13.4, 0.7], 0.4, { m: 'arRoof', rot: [-7, 0, 0] }); for (const x of [-17.5, 10.5]) M.box([x, 0, 53], [1.3, 14.4, 0.5], 0.2, { m: 'strap', rot: [-7, 0, 0] }); M.box([-3.5, 2, 53.2], [5.4, 3.4, 0.4], 0.2, { m: 'arSign', rot: [-7, 0, 0] }); M.cyl([19, 9, 51], [19, 9, 56], 1.9, 0.5, { m: st ? 'redL' : 'greenL' }); });
  const crate = (x, z, w, h, m) => { M.box([x, 1.5, z + h], [w, 8.6, h], 0.7, { m }); M.box([x, 10.4, z + h], [w * 0.5, 0.5, h * 0.4], 0.2, { m: 'white' }); M.box([x, 10.6, z + h * 1.7], [w * 0.24, 0.6, 0.7], 0.2, { m: 'steel' }); };
  if (!st) { M.group('l0', () => { crate(-12, 6, 8.4, 6.6, 'olive'); crate(8, 6, 11, 7.4, 'oliveD'); }); M.group('l1', () => { crate(-14, 25, 6.6, 5.4, 'hazard'); for (let i = 0; i < 6; i++) M.box([-2.6 + i * 4.2, 5, 29.6], [1.5, 5, 4.6], 0.3, { m: 'poly', rot: [8, 0, 0] }); for (let i = 0; i < 4; i++) M.ell([-15 + i * 5.4, 8, 15.4 + 5.6], [2, 2, 2.4], { m: 'oliveD' }); }); }
  else M.group('l0', () => { crate(9, 6, 9, 5.4, 'oliveD'); M.box([-11, 3, 26.6], [5, 6, 1.2], 0.3, { m: 'poly', rot: [0, 0, 24] }); });
  return M; }

window.P25SETS.arena = async o => {
  const memo = {}, mk = (k, fn) => memo[k] || (memo[k] = fn()), S = (name, n, model, ppu, x = {}) => ({ name, cells: n, model: i => mk(name + (x.key ? x.key(i) : i), () => model(i)), key: x.key || (i => 'k' + i), yaw: x.yaw || (() => 0), ppu, small: 1, vis: ['main'], ...x });
  const SUN2 = (l => { const n = Math.hypot(...l); return l.map(v => v / n); })([-0.6, -0.62, 1.0]), FLAT = { pitch: 90, layers: 'c', small: 1, sun: (l => { const n = Math.hypot(...l); return l.map(v => v / n); })([-0.62, -0.12, 0.72]) };
  const both = (nm, n, m, ppu, x = {}) => [S('ar-' + nm, n, m, ppu, x), Object.assign(S('ar-' + nm + '2', n, m, ppu, x), { pitch: 78, sun: SUN2, layers: 'cs' })];
  const menY = i => i < 3 ? 0 : (i - 3) * Math.PI / 2, tI = i => i === 0 ? thump(0, 0) : i === 7 ? thump(0, 2) : thump([0, 0.12, 0.4, 0.75, 1, 0.6][i - 1], 1);
  const ash = { dust: 0.3, dustC: [0.3, 0.27, 0.25] }, frost = { dust: 0.55, dustC: [0.8, 0.86, 0.9], misc: { rust: 0.75 } };
  const L = [
    ...both('men', 7, i => i < 3 ? men(i) : menDown(), 3.1, { key: i => 'm' + Math.min(i, 3), yaw: menY, ...ash }), ...both('stub', 3, stub, 3.6, ash), ...both('thump', 8, tI, 4, { ...ash, dust: 0.15 }),
    S('ar-seal', 1, seal, 3, { ...FLAT, ...ash }), S('ar-pave', 18, i => pave(i / 6 | 0), 2.3, { ...FLAT, ...ash, key: i => 'p' + (i / 6 | 0), yaw: i => i % 6 / 12 * TAU, maxW: 2048 }), S('ar-fur', 6, fur, 2.3, { ...FLAT, ...ash, dust: 0.1, key: () => 'f', yaw: i => i / 12 * TAU, maxW: 2048 }),
    ...both('scrap', 6, i => i < 3 ? scrap(i) : scrapDown(i - 3), 3.6, frost), ...both('heap', 3, heap, 3.6, frost), ...both('tank', 3, tank, 4, { ...frost, dust: 0.3, misc: { rust: 0.3 } }),
    S('ar-plate', 1, plate, 3, { ...FLAT, ...frost, dust: 0.35 }), S('ar-junk', 12, i => junk(i % 6), 2.8, { ...FLAT, ...frost, key: i => 'j' + (i % 6), yaw: i => (i < 6 ? 0.3 : 2.1) + i, maxW: 2048 }),
    ...both('rack', 2, rack, 4, ash)];
  return p25bakeAll(L.filter(s => !o.view || (o.view === '2') === /2$/.test(s.name)), o); };
})();
