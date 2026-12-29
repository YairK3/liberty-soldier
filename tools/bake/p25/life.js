/* 2.5D set `life` (prefix life-): harmless wildlife for js/07v-life25.js. None of it may look like an enemy: rounder, smaller, paler or blue,
   no glowing sacs, no jaws. +x = forward. Cells = pose * yaws + yaw. Bake: node tools/bake/p25-run.mjs life ss=3 [only=hare] (about 6 minutes for all).
   The soft things (ice jelly, prints, puffs, leaves, the great shadow) come from tools/bake/life25.py. */
'use strict';
(() => {
const m = (n, col, x = {}) => mat25(n, { col, rough: 0.85, det: 'cloth', wear: 0, grime: 0.25, ...x });
m('lfFur', '#dfe3e8'); m('lfFurB', '#4f6a86'); m('lfFurD', '#22304a'); m('lfEye', '#0c0d10', { rough: 0.1, det: 'none' }); m('lfPink', '#b98f96');
m('lfSkin', '#4a6a80', { det: 'leather', rough: 0.55 }); m('lfSkinL', '#d9cfae', { det: 'leather' }); m('lfSkinD', '#33475c', { det: 'leather', rough: 0.5 }); m('lfFrill', '#2a8c9c', { det: 'leather', rough: 0.4 }); m('lfFrillD', '#7a5fc0', { det: 'leather', rough: 0.4 });
m('lfGlass', '#3d7f9e', { det: 'none', rough: 0.05, metal: 0.55 }); m('lfGlassD', '#274a78', { det: 'none', rough: 0.08, metal: 0.5 }); m('lfLeg', '#2a3440', { det: 'none', rough: 0.4 });
m('lfWing', '#efe6cf', { det: 'none' }); m('lfWingD', '#a996c8', { det: 'none' }); m('lfEmber', '#6a5a55', { det: 'none', emis: [0.02, 0.012, 0.008] }); m('lfEmberE', '#ffb27a', { det: 'none', emis: [0.55, 0.24, 0.1] });
m('lfBlue', '#2b7fd4', { det: 'none', rough: 0.15, metal: 0.4 }); m('lfClear', '#cfe6f2', { det: 'none', rough: 0.2 });
m('lfTern', '#f1f3f5'); m('lfTernG', '#9fb0c2'); m('lfTernD', '#2c3644'); m('lfBeak', '#d08a3c', { rough: 0.4, det: 'none' });
m('lfKite', '#8b8a93'); m('lfKiteL', '#d3cdc6'); m('lfKiteD', '#3c3b45'); m('lfGlide', '#3d7f93'); m('lfGlideL', '#e6dcb8'); m('lfGlideD', '#1f3f57');
m('lfWhale', '#7f93a6', { det: 'leather', rough: 0.45 }); m('lfWhaleL', '#c3d0da', { det: 'leather', rough: 0.6 }); m('lfWhaleD', '#42566b', { det: 'leather', rough: 0.4 });
m('lfSpot', '#a9d8ee', { det: 'none', emis: [0.05, 0.20, 0.34] });
const memo = {}, mem = (k, f) => memo[k] || (memo[k] = f());

/* ---------- frost: the snow springer, a white hare with four ears ----------  poses: sit up, graze, gather, leap, land */
function hare(M, p) { M.L('body');
  const P = [ { h: 7, pitch: -38, hx: 5, hz: 15.5, ear: -8, fl: 0, hl: 0 }, { h: 5.4, pitch: 4, hx: 9.4, hz: 5.6, ear: -55, fl: 0, hl: 0 }, { h: 5, pitch: 6, hx: 7.6, hz: 8.6, ear: -60, fl: -2, hl: 3 }, { h: 8.5, pitch: -8, hx: 11, hz: 11.4, ear: -82, fl: 7, hl: -8 }, { h: 6.6, pitch: 16, hx: 10, hz: 6.6, ear: -66, fl: 4, hl: -3 } ][p];
  M.group('b', () => { M.ell([0, 0, P.h], [7.2, 4.2, 4.4], { m: 'lfFur', rot: [0, P.pitch, 0], disp: '0.16*sin(P.x*3.1+P.z*2.0)*sin(P.y*3.7)' }); M.ell([-3.4, 0, P.h - 0.5 + (p === 0 ? -1.8 : 0)], [4.6, 4.7, 4.6], { m: 'lfFur', k: 1.6 });
    M.ell([-0.6, 0, P.h + 2.9], [6.8, 3.7, 2.2], { m: 'lfFurB', k: 0.9, rot: [0, P.pitch, 0] }); M.sph([-8, 0, P.h + (p === 0 ? -3.2 : 0.8)], 2, { m: 'lfFur', k: 0.8 }); });
  M.group('h', () => { M.ell([P.hx, 0, P.hz], [3.5, 2.8, 2.8], { m: 'lfFur' }); M.ell([P.hx + 2.8, 0, P.hz - 0.7], [1.8, 1.7, 1.5], { m: 'lfFur', k: 0.9 }); M.sph([P.hx + 4.5, 0, P.hz - 0.5], 0.55, { m: 'lfPink' }); M.sph([P.hx + 1.7, 2.3, P.hz + 0.6], 0.8, { m: 'lfEye', sym: 1 });
    for (const [y, l, w] of [[1.1, 9.5, 14], [2.1, 7, 40]]) M.frame([P.hx - 0.8, 0, P.hz + 2], [0, P.ear, 0], () => { M.cone([P.hx - 0.8, y, P.hz + 1.6], [P.hx - 0.8, y + Math.tan(w / 57.3) * l * 0.5, P.hz + 1.6 + l], 1.15, 0.85, { m: 'lfFur', sym: 1 }); M.cone([P.hx - 0.8, y + Math.tan(w / 57.3) * l * 0.38, P.hz + 1.6 + l * 0.76], [P.hx - 0.8, y + Math.tan(w / 57.3) * l * 0.5, P.hz + 2 + l], 1.12, 0.8, { m: 'lfFurD', sym: 1 }); }); });
  M.group('l', () => { const air = p === 3 ? 3.5 : 0; M.cone([4, 2, P.h - 2], [5 + P.fl, 2.2, 0.9 + air], 1.5, 0.95, { m: 'lfFur', sym: 1 }); M.cone([-3.4, 3.6, P.h - 1], [-2.4 + P.hl * 0.4, 4.4, 2.6 + air], 2.7, 1.5, { m: 'lfFur', sym: 1 }); M.cone([-2.4 + P.hl * 0.4, 4.4, 1.6 + air], [2.4 + P.hl, 4.4, 0.9 + air * 0.6], 1.3, 0.9, { m: 'lfFurB', sym: 1 }); }); }

/* ---------- hive: the frill hopper, a two-legged lizard with a turquoise fan ----------  poses: stand, peck, gather, leap, land */
function hopper(M, p) { M.L('body');
  const P = [ { h: 9.5, pitch: -14, hx: 9.5, hz: 16.5, frill: 1, k: 0, air: 0, tail: 7 }, { h: 8, pitch: 26, hx: 11.5, hz: 4.6, frill: 0.6, k: 0, air: 0, tail: 13 }, { h: 6, pitch: 2, hx: 9.5, hz: 9.6, frill: 0.5, k: 2, air: 0, tail: 6 }, { h: 11, pitch: -10, hx: 11.6, hz: 15, frill: 0.35, k: -9, air: 4, tail: 9 }, { h: 7, pitch: 14, hx: 10, hz: 8.4, frill: 0.8, k: 4, air: 0, tail: 13 } ][p];
  M.group('b', () => { M.ell([0, 0, P.h], [6.4, 3, 3.2], { m: 'lfSkin', rot: [0, P.pitch, 0], disp: '0.12*sin(P.x*4.0)*sin(P.y*4.0)' }); M.ell([1, 0, P.h - 1.5], [5, 2.4, 2.2], { m: 'lfSkinL', k: 1, rot: [0, P.pitch, 0] }); M.cone([4, 0, P.h + 1], [P.hx - 1, 0, P.hz - 0.8], 2.1, 1.4, { m: 'lfSkin', k: 1.4 });
    M.chain([[-4.5, 0, P.h], [-10, 0, P.tail], [-16, 0.8, P.tail + 0.6], [-21, -0.4, P.tail + 2.4]], [2.3, 1.5, 0.9, 0.5], { m: 'lfSkin', k: 1.2 }); M.ell([-20.5, 0, P.tail + 2.3], [4.2, 3.4, 0.45], { m: 'lfFrill', rot: [0, 18, 0] }); });
  M.group('h', () => { M.ell([P.hx, 0, P.hz], [2.8, 1.9, 1.8], { m: 'lfSkin' }); M.cone([P.hx + 1.5, 0, P.hz - 0.2], [P.hx + 4.8, 0, P.hz - 0.7], 1.3, 0.55, { m: 'lfSkinD', k: 0.6 }); M.sph([P.hx + 0.9, 1.5, P.hz + 0.6], 0.75, { m: 'lfEye', sym: 1 });
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const a = (18 + i * 32) / 57.3 * P.frill, L = 6.4 - i * 0.6; M.cone([P.hx - 1.4, s * 1.2, P.hz + 0.4], [P.hx - 3.4, s * Math.sin(a) * L + s * 0.8, P.hz + Math.cos(a) * L], 0.55, 1.3, { m: i & 1 ? 'lfFrillD' : 'lfFrill', k: 0.7 }); } });
  M.group('l', () => { const f = -1 + P.k * 0.5, z = 0.8 + P.air; M.cone([-1.4, 2.6, P.h - 0.5], [1.8 + P.k * 0.35, 3.8, P.h * 0.55 + P.air * 0.4], 2.1, 1.2, { m: 'lfSkin', sym: 1 }); M.cone([1.8 + P.k * 0.35, 3.8, P.h * 0.55 + P.air * 0.4], [f - 1.5, 3.8, z + 1.6], 1, 0.7, { m: 'lfSkinD', sym: 1 }); M.cone([f - 1.5, 3.8, z + 1.2], [f + 3.6, 4.4, z], 0.75, 0.5, { m: 'lfSkinD', sym: 1 });
    M.cone([4.6, 2, P.h - 0.6], [6.4, 2.8, P.h - 3], 0.7, 0.4, { m: 'lfSkinD', sym: 1 }); }); }

/* ---------- ash: the glass beetle, a rolling dome of blue glass ----------  poses: three steps */
function beetle(M, p) { M.L('body'); const z = 3.2;
  M.group('b', () => { M.ell([-0.6, 0, z], [6, 5, 4], { m: 'lfGlass', clip: [[0, 0, -1, 1]] }); for (const x of [-3.6, -0.4, 2.8]) M.tor([x, 0, z - 0.4], 4.4 - Math.abs(x + 0.6) * 0.42, 0.42, { m: 'lfGlassD', rot: [0, 90, 0] }); M.cap([-6, 0, z + 1], [4.4, 0, z + 2.6], 0.5, { m: 'lfGlassD', k: 0.8 }); });
  M.group('h', () => { M.ell([5.4, 0, z - 0.8], [1.9, 2.3, 1.4], { m: 'lfGlassD' }); M.chain([[6.6, 0.8, z], [8.6, 2, z + 1.6], [10.4, 3.4, z + 1.4]], [0.28, 0.22, 0.4], { m: 'lfLeg', sym: 1 }); });
  M.group('l', () => { [-3.4, 0, 3.2].forEach((x, i) => { for (const s of [-1, 1]) { const sw = Math.sin((p / 3 + (i % 2 ? 0.5 : 0) + (s > 0 ? 0.5 : 0)) * 6.283) * 1.3; M.chain([[x, s * 3, z - 0.8], [x + sw * 0.5, s * 5.6, z - 0.2], [x + sw, s * 6.8, 0.3]], [0.5, 0.42, 0.25], { m: 'lfLeg' }); } }); }); }

/* flat ground is z = 0 and nothing below it is drawn: whatever beats its wings is modelled this much higher (the game takes it off again: LF25 `lift`) */
const lift = (M, d) => { const up = p => [p[0], p[1], p[2] + d]; for (const n of ['ell', 'box', 'frame']) { const f = M[n].bind(M); M[n] = (p, ...a) => f(up(p), ...a); } const c = M.cone.bind(M); M.cone = (p, q, ...a) => c(up(p), up(q), ...a); }; // sph goes through ell, cap and chain through cone
/* ---------- small wings ---------- */
function moth(M, p, w, e) { M.L('body'); lift(M, 6); const a = [62, 18, -28, 14][p]; M.cap([-1.8, 0, 0], [1.8, 0, 0.2], 0.62, { m: 'lfLeg' });
  for (const s of [-1, 1]) M.frame([0, 0, 0], [s * a, 0, 0], () => { M.ell([1.1, s * 3, 0], [2.3, 3, 0.3], { m: w, rot: [0, 0, s * 18] }); M.ell([-1.5, s * 2.3, 0], [1.8, 2.2, 0.28], { m: e, rot: [0, 0, s * -20] }); }); }
function dragon(M, p) { M.L('body'); lift(M, 6); const a = p ? 24 : -12; M.chain([[3, 0, 0], [1, 0, 0.3], [-4, 0, 0.2], [-10, 0, 0.5]], [1.1, 1.2, 0.6, 0.45], { m: 'lfBlue' }); M.sph([3.8, 0.8, 0.3], 0.85, { m: 'lfGlassD', sym: 1 });
  for (const s of [-1, 1]) for (const [x, r, L] of [[1.6, 14, 8.4], [-0.6, -12, 7.6]]) M.frame([x, 0, 0.8], [s * a * (r > 0 ? 1 : -1), 0, s * r], () => M.ell([x, s * L * 0.55, 0.8], [1.15, L * 0.52, 0.22], { m: 'lfClear' })); }

/* ---------- birds: six wing beats, standing, pecking ---------- */
function wings(M, p, o) { const ph = p / 6 * Math.PI * 2, a = Math.sin(ph) * o.amp + o.up, b = Math.sin(ph - 0.9) * o.amp * 0.7 - 5, z = o.z; // an arm, a hand of feathers, three fingers at the tip
  for (const s of [-1, 1]) M.frame([o.x, s * 1.6, z], [s * a, 0, 0], () => { const y1 = 1.6 + o.in, ch = o.ch;
    M.ell([o.x - ch * 0.15, s * (1.2 + o.in * 0.55), z], [ch * 1.05, o.in * 0.78, 0.55], { m: o.a, rot: [0, 0, s * o.sw * 0.6] }); M.ell([o.x - ch * 0.75, s * (1.2 + o.in * 0.5), z - 0.1], [ch * 0.75, o.in * 0.66, 0.4], { m: o.b });
    M.frame([o.x, s * y1, z], [s * b, 0, s * o.sw], () => { M.ell([o.x - ch * 0.05, s * (y1 + o.out * 0.36), z], [ch * 0.72, o.out * 0.52, 0.42], { m: o.a });
      for (const [r, L, dx] of [[4, 1, 0.3], [-9, 0.9, -0.15], [-22, 0.74, -0.5]]) M.frame([o.x, s * (y1 + 1), z], [0, 0, s * -r * -1], () => M.ell([o.x + ch * dx, s * (y1 + o.out * L * 0.6), z - 0.1], [ch * 0.24, o.out * L * 0.46, 0.3], { m: o.c })); }); }); }
function bird(M, p, k) { M.L('body'); const fly = p < 6; if (fly) lift(M, 26); const bob = fly ? -Math.cos(p / 6 * Math.PI * 2) * 0.9 : 0;
  const K = { tern: { body: 'lfTern', top: 'lfTernG', dark: 'lfTernD', neck: 6, len: 8.5, w: { x: 1, in: 9, out: 15, ch: 3.6, sw: 20, amp: 34, up: 8, a: 'lfTernG', b: 'lfTern', c: 'lfTernD' } },
    kite: { body: 'lfKiteL', top: 'lfKite', dark: 'lfKiteD', neck: 2.5, len: 7.5, w: { x: 0.5, in: 9, out: 13, ch: 5, sw: 12, amp: 27, up: 6, a: 'lfKite', b: 'lfKiteL', c: 'lfKiteD' } },
    glide: { body: 'lfGlideL', top: 'lfGlide', dark: 'lfGlideD', neck: 3.5, len: 7, w: { x: 2.4, in: 8, out: 14, ch: 3.4, sw: 8, amp: 32, up: 8, a: 'lfGlide', b: 'lfGlideL', c: 'lfGlideD' } } }[k];
  const z = fly ? bob : 10.5, hx = fly ? K.len + K.neck : p === 6 ? K.len * 0.55 + 1.5 : K.len + 3, hz = fly ? z + 0.6 : p === 6 ? z + 6 + K.neck * 0.8 : 3.4;
  M.group('b', () => { M.ell([0, 0, z], [K.len, 2.7, 2.6], { m: K.body, rot: [0, fly ? 0 : p === 6 ? -16 : 16, 0] }); M.ell([-0.8, 0, z + 0.9], [K.len * 0.9, 2.35, 2], { m: K.top, k: 0.8, rot: [0, fly ? 0 : p === 6 ? -16 : 16, 0] }); M.cone([K.len * 0.6, 0, z + 0.4], [hx - 0.8, 0, hz], 1.7, 1.1, { m: K.body, k: 1 }); M.ell([hx, 0, hz], [1.9, 1.5, 1.5], { m: k === 'tern' ? K.dark : K.top, k: 0.5 }); M.cone([hx + 1.4, 0, hz - 0.1], [hx + 5, 0, hz - 0.8], 0.7, 0.2, { m: 'lfBeak' }); });
  M.group('t', () => { const tx = -K.len, tz = fly ? z + 0.2 : z + (p === 6 ? -2.4 : 2); if (k === 'tern') { for (const s of [-1, 1]) M.cone([tx + 1.5, s * 0.7, tz], [tx - 11, s * 3.2, tz], 0.9, 0.25, { m: 'lfTern' }); } else if (k === 'kite') { M.chain([[tx + 1, 0, tz], [tx - 9, 0, tz + Math.sin(p) * 1.2], [tx - 19, 0, tz - Math.sin(p) * 1.8]], [0.9, 0.45, 0.25], { m: 'lfKiteD' }); M.ell([tx - 19, 0, tz - Math.sin(p) * 1.8], [2.6, 1.8, 0.4], { m: 'lfKite' }); } else M.ell([tx - 3.4, 0, tz], [4.4, 3.4, 0.4], { m: K.dark }); });
  if (fly) { M.group('w', () => wings(M, p, { ...K.w, z: z + 1.2 })); if (k === 'glide') M.group('w2', () => wings(M, (p + 3) % 6, { ...K.w, x: -4.2, in: 5, out: 8.5, ch: 2.5, z: z + 0.8, amp: 26, sw: -6 })); }
  else { M.group('w', () => { M.ell([-2, 2.3, z + 0.9], [K.len * 0.95, 1.1, 2.2], { m: K.top, sym: 1, rot: [0, p === 6 ? -14 : 16, 0] }); M.cone([-6, 2, z + 0.5], [-14, 1.2, z + (p === 6 ? -2.6 : 2.4)], 1.3, 0.35, { m: K.dark, sym: 1 }); }); M.group('l', () => { M.cone([0.4, 1.4, z - 2], [-0.6, 1.6, z * 0.45], 0.6, 0.35, { m: 'lfBeak', sym: 1 }); M.cone([-0.6, 1.6, z * 0.45], [0.4, 1.8, 0.4], 0.35, 0.35, { m: 'lfBeak', sym: 1 }); M.cone([0.2, 1.8, 0.4], [2.6, 2, 0.3], 0.35, 0.25, { m: 'lfBeak', sym: 1 }); }); } }

/* ---------- all planets: the great glider beyond the edge of the map; the same shape as life-shadow ---------- one beat in six poses */
function whale(M, p) { M.L('body'); lift(M, 95); const ph = p / 6 * Math.PI * 2, a = Math.sin(ph) * 17 + 5, b = Math.sin(ph - 1) * 22 - 3, w = i => Math.sin(ph - 1.2 - i * 0.7) * (3 + i * 3.2), skin = '0.5*sin(P.x*0.10+2.0*sin(P.y*0.17))*sin(P.y*0.33)+0.16*sin(P.x*1.3+P.y*0.6)*sin(P.y*1.1-P.x*0.4)';
  M.group('b', () => { M.ell([34, 0, 0], [62, 25, 19], { m: 'lfWhaleD', disp: skin }); M.ell([38, 0, -7], [56, 21, 15], { m: 'lfWhaleL', k: 5 }); M.ell([-24, 0, 1], [46, 14, 12], { m: 'lfWhaleD', k: 12 });
    for (const s of [-1, 1]) { M.ell([92, s * 15, -2], [22, 7, 6], { m: 'lfWhaleD', k: 7, rot: [0, 6, s * -9] }); M.sph([84, s * 22, 1], 1.9, { m: 'lfEye' }); }
    for (let i = 0; i < 9; i++) M.ell([80 - i * 15, 0, 19.5 * Math.sqrt(Math.max(0.12, 1 - ((46 - i * 15) / 66) ** 2)) - (i > 5 ? 3 : 0)], [6, 2.2, 3.6], { m: 'lfWhale', k: 2, rot: [0, -16, 0] });
    M.chain([[-55, 0, 1], [-85, 0, w(0)], [-115, 0, w(1)], [-146, 0, w(2)]], [8.5, 5, 3.4, 2.6], { m: 'lfWhaleD', k: 6 }); });
  M.group('t', () => { for (const s of [-1, 1]) M.ell([-158, s * 15, w(2)], [11, 19, 2], { m: 'lfWhale', k: 3, rot: [0, 0, s * 30] }); });
  M.group('w', () => { for (const s of [-1, 1]) M.frame([24, s * 14, 2], [s * a, 0, 0], () => { M.ell([20, s * 42, 2], [36, 44, 5.5], { m: 'lfWhaleD', k: 9, rot: [0, 0, s * 14], disp: skin }); M.ell([4, s * 44, 0.6], [30, 40, 4], { m: 'lfWhaleL', k: 3, rot: [0, 0, s * 14] });
    for (let i = 0; i < 8; i++) M.ell([34 - i * 5.5 + (i % 3) * 5, s * (26 + i * 7), 7 - i * 0.35], [4.6 - i * 0.25, 3.4, 1], { m: 'lfSpot', k: 0.4 });
    M.frame([16, s * 78, 2], [s * b, 0, 0], () => { M.ell([-3, s * 104, 2], [21, 40, 3.4], { m: 'lfWhaleD', k: 6, rot: [0, 0, s * 34] }); M.ell([-20, s * 132, 2], [9, 22, 2], { m: 'lfWhale', k: 4, rot: [0, 0, s * 46] }); }); }); }); }

const T = 16;
window.P25SETS.life = o => { const S = (name, poses, yaws, f, ppu, x = {}) => ({ name: 'life-' + name, cells: poses * yaws, model: i => { const p = (i / yaws) | 0; return mem(name + p, () => { const M = new P25Model('life' + name + p); f(M, p); return M; }); }, key: i => 'p' + ((i / yaws) | 0), yaw: i => yaw25(yaws)(i % yaws), ppu, vis: ['body'], small: 1, dust: 0.05, misc: {}, meta: { yaws, poses }, ...x });
  return p25bakeAll([
    S('hare', 5, T, hare, 5), S('hopper', 5, T, hopper, 5), S('beetle', 3, T, beetle, 5.5),
    S('moth', 4, 8, (M, p) => moth(M, p, 'lfWing', 'lfWingD'), 5, { layers: 'c' }), S('embermoth', 4, 8, (M, p) => moth(M, p, 'lfEmber', 'lfEmberE'), 5, { layers: 'cg' }), S('dragonfly', 2, T, dragon, 5, { layers: 'c' }),
    S('tern', 8, T, (M, p) => bird(M, p, 'tern'), 3.6), S('kite', 8, T, (M, p) => bird(M, p, 'kite'), 3.6), S('glide', 8, T, (M, p) => bird(M, p, 'glide'), 3.6),
    S('whale', 6, 4, whale, 1.5, { layers: 'cg' }),
  ], o); };
})();
