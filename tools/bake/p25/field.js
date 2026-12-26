/* 2.5D set `field` (prefix fld-): small things left on the ground or in the air: spent Gavel tube, dropped magazine, rocket and shell in
   flight, Lantern Flare under its parachute, the bait crate of the brood farm. +x = forward; things in flight are modelled around z 0. */
'use strict';
(() => {
mat25('fdTan', { col: '#8f8157', rough: 0.6, det: 'paint', wear: 0.6 });
mat25('fdWood', { col: '#6b5336', rough: 0.92, det: 'cloth', wear: 0.3, grime: 0.95 });
mat25('fdWoodD', { col: '#4a3823', rough: 0.92, det: 'cloth', wear: 0.3, grime: 0.95 });
mat25('fdMeat', { col: '#7e2f28', rough: 0.35, det: 'leather', wear: 0, grime: 0.8 });
mat25('fdFat', { col: '#c79a7c', rough: 0.4, det: 'leather', wear: 0, grime: 0.6 });
mat25('fdChute', { col: '#c8c2b2', rough: 0.9, det: 'cloth', wear: 0 });
mat25('fdHot', { col: '#fff2d8', rough: 0.4, det: 'none', wear: 0, emis: [2.2, 1.9, 1.4] });
mat25('fdBurn', { col: '#4a2a10', rough: 0.4, det: 'none', wear: 0, emis: [1.8, 0.9, 0.3] });

function tube(M) { M.frame([0, 0, 0], [0, 2.5, 0], () => { const z = 4.6;
  M.group('t', () => { M.cyl([-15.6, 0, z], [20, 0, z], 3.5, 0.2, { m: 'fdTan' }); for (const x of [-9, 1.8, 9.2]) M.cyl([x - 0.4, 0, z], [x + 0.4, 0, z], 3.75, 0.1, { m: 'oliveD' }); M.cyl([12, 0, z], [14.6, 0, z], 3.62, 0.1, { m: 'hazard' }); M.cyl([-12.6, 0, z], [-11.2, 0, z], 3.62, 0.1, { m: 'hazard' }); });
  M.group('c', () => { M.cyl([18.6, 0, z], [22.4, 0, z], 4.2, 0.6, { m: 'black', disp: '0.25*sin(8.0*atan(P.z-4.6,P.y))' }); M.cyl([-18.4, 0, z], [-15, 0, z], 4.2, 0.6, { m: 'black', disp: '0.25*sin(8.0*atan(P.z-4.6,P.y))' });
    M.cyl([17, 0, z], [24, 0, z], 2.9, 0, { m: 'black', sub: 1 }); M.cyl([-20, 0, z], [-13, 0, z], 2.9, 0, { m: 'black', sub: 1 }); }); // both ends blown open
  M.group('f', () => { M.box([1.8, -3.6, z + 1.5], [3.4, 0.9, 0.9], 0.3, { m: 'poly', rot: [25, 0, 0] }); M.box([-1, 3.9, z - 0.6], [1.2, 1.9, 1.1], 0.4, { m: 'poly' }); M.box([8, -2.6, z + 3.4], [0.4, 1.6, 1.8], 0.15, { m: 'gun', rot: [35, 0, 0] }); M.box([-4, 0.4, z + 3.5], [2.6, 1.4, 0.2], 0.08, { m: 'white' });
    M.chain([[-13, 3, z], [-9, 7, 1], [0, 8.6, 0.6], [8, 7.4, 0.6], [16, 3.2, z - 1]], [0.5, 0.6, 0.6, 0.6, 0.5], { m: 'strap' }); }); }); }
function mag(M) { M.group('m', () => { M.box([0, 0, 1], [3.6, 1.7, 0.95], 0.25, { m: 'poly', disp: '0.12*sin(P.x*4.0)' }); M.box([3.2, 0.5, 1], [1.2, 1.8, 1], 0.25, { m: 'poly', rot: [0, 0, 18] }); M.box([-3.7, 0, 1], [0.35, 1.9, 1.1], 0.15, { m: 'gun' }); M.cap([4.2, 0, 1.1], [4.6, 1.4, 1.1], 0.45, { m: 'brass' }); }); }
function rocket(M) { M.group('b', () => { M.cyl([-9, 0, 0], [5, 0, 0], 1.75, 0.2, { m: 'olive' }); M.cone([5, 0, 0], [10, 0, 0], 2.1, 0.7, { m: 'oliveD' }); M.cyl([3.4, 0, 0], [4.6, 0, 0], 2.05, 0.2, { m: 'hazard' }); M.sph([10.4, 0, 0], 0.7, { m: 'orange' }); M.cyl([-10.6, 0, 0], [-8.8, 0, 0], 1.45, 0.2, { m: 'gun' }); M.cyl([-11.2, 0, 0], [-10.4, 0, 0], 1.1, 0.1, { m: 'fdBurn' }); });
  M.group('f', () => { for (const r of [45, 135, 225, 315]) M.frame([0, 0, 0], [r, 0, 0], () => M.box([-7.6, 0, 2.9], [1.8, 0.18, 1.7], 0.08, { m: 'gun', rot: [0, -18, 0] })); }); }
function shell(M) { M.cyl([-2.6, 0, 0], [1, 0, 0], 1.7, 0.2, { m: 'olive' }); M.cone([1, 0, 0], [2.4, 0, 0], 1.7, 1.2, { m: 'brass' }); M.cyl([-1.8, 0, 0], [-1.2, 0, 0], 1.85, 0.1, { m: 'hazard' }); M.cyl([-3.2, 0, 0], [-2.5, 0, 0], 1, 0.1, { m: 'fdBurn' }); }
function flare(M, k) { const sw = Math.sin(k / 4 * Math.PI * 2) * 7; M.frame([0, 0, 0], [0, sw, 0], () => {
  M.group('can', () => { M.cyl([0, 0, 0], [0, 0, 7], 1.6, 0.3, { m: 'olive' }); M.cyl([0, 0, 5.4], [0, 0, 6.2], 1.75, 0.1, { m: 'hazard' }); M.ell([0, 0, -1.2], [1.9, 1.9, 2.4], { m: 'fdHot' }); });
  M.group('ch', () => { M.ell([0, 0, 24], [13, 13, 8.5], { m: 'fdChute', disp: '0.7*abs(sin(5.0*atan(P.y,P.x)))*smoothstep(3.0,12.0,length(P.xy))' }); M.ell([0, 0, 22.4], [12.4, 12.4, 8.6], { m: 'fdChute', sub: 1 }); M.box([0, 0, 16], [16, 16, 7], 0, { m: 'fdChute', sub: 1 }); M.cyl([0, 0, 28], [0, 0, 36], 1.8, 0, { m: 'fdChute', sub: 1 }); });
  M.group('l', () => { for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + 0.3; M.cap([0, 0, 7], [Math.cos(a) * 12, Math.sin(a) * 12, 23.4], 0.16, { m: 'white' }); } }); }); }
function bait(M) { const X = 15, Y = 10.5, H = 11, R = (i, s) => ((i * 7919 + s * 104729) % 97) / 97;
  M.group('floor', () => M.box([0, 0, 1], [X, Y, 1], 0.2, { m: 'fdWoodD' }));
  M.group('sides', () => { for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const z = 2.6 + i * 3.4; M.box([0, s * Y, z], [X, 0.8, 1.5], 0.25, { m: i & 1 ? 'fdWood' : 'fdWoodD', rot: [0, R(i, 3 + s) * 2 - 1, 0] }); M.box([s * X, 0, z], [0.8, Y, 1.5], 0.25, { m: i & 1 ? 'fdWoodD' : 'fdWood' }); } });
  M.group('posts', () => { for (const x of [-1, 1]) for (const y of [-1, 1]) { M.box([x * X, y * Y, H / 2], [1.4, 1.4, H / 2 + 0.6], 0.3, { m: 'gun' }); } M.box([0, Y + 0.95, 6], [1, 0.4, 5], 0.2, { m: 'gun' }); M.box([-7.4, Y + 1, 6.3], [4, 0.2, 2.6], 0.2, { m: 'hazard' }); M.cyl([-7.4, Y + 1, 6.3], [-7.4, Y + 1.5, 6.3], 1.6, 0.1, { m: 'black' }); });
  M.group('meat', () => { for (let i = 0; i < 9; i++) { const x = -10.5 + (i % 5) * 5.2 + R(i, 1) * 2, y = (i < 5 ? -4.4 : 3.6) + R(i, 2) * 2, z = 6.4 + R(i, 5) * 2.6; M.ell([x, y, z], [4 + R(i, 3), 3.1, 2.7], { m: 'fdMeat', k: 0.8, rot: [0, R(i, 4) * 40 - 20, R(i, 6) * 160], disp: '0.35*sin(P.x*1.7+P.y*1.3)*sin(P.z*1.9)' }); if (i % 2) M.ell([x + 1, y + 1, z + 1.9], [2.2, 1, 0.8], { m: 'fdFat', rot: [0, 0, R(i, 7) * 180] }); }
    for (const [x, y, r] of [[-5, -2, 20], [6, 2, -35]]) M.frame([x, y, 9.5], [0, -24, r], () => { M.cap([x - 4, y, 9.5], [x + 5, y, 9.5], 0.8, { m: 'fdFat' }); M.sph([x + 5.2, y + 0.8, 9.6], 1.2, { m: 'fdFat' }); M.sph([x + 5.2, y - 0.8, 9.6], 1.2, { m: 'fdFat' }); }); });
  M.group('lid', () => M.frame([-X - 4, 2, 0], [0, -62, 8], () => { for (let i = -2; i <= 2; i++) M.box([-X - 4, 2 + i * 4, 9], [0.7, 1.8, 10], 0.2, { m: i & 1 ? 'fdWood' : 'fdWoodD' }); for (const z of [3, 15]) M.box([-X - 5, 2, z], [0.6, 9.8, 1.1], 0.2, { m: 'fdWoodD' }); })); // the lid leans on its side
  M.group('spill', () => { M.ell([19, 8, 0.8], [4, 2.6, 1.7], { m: 'fdMeat', rot: [0, 0, 30], disp: '0.35*sin(P.x*1.7+P.y*1.3)' }); M.ell([12, 16, 0.6], [2.6, 1.8, 1.3], { m: 'fdMeat' }); }); }
window.P25SETS.field = o => { const S = (name, cells, f, ppu, x = {}) => ({ name: 'fld-' + name, cells, model: (() => { const c = {}; return i => { const k = x.per ? i : 0; if (!c[k]) { c[k] = new P25Model(name + k); f(c[k], k); } return c[k]; }; })(), key: i => 'k' + (x.per ? i : 0), yaw: x.per || cells === 1 ? () => 0 : yaw25(cells), ppu, ...x });
  return p25bakeAll([S('tube', 32, tube, 4.5), S('mag', 16, mag, 6), S('rocket', 32, rocket, 5), S('shell', 16, shell, 5), S('flare', 4, flare, 4.5, { per: 1 }), S('bait', 1, bait, 5)].map(s => (s.vis = ['main'], s)), o); };
})();
