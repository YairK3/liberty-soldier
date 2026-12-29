/* Landmarks of the ash planet (2.5D view; levels 2, 5, 8, 11). Placement, fading, shadows and loading are in 07t-marks25.js.
     colossus  the Colossus: a giant of basalt columns still half in the ground, one hand raised, its heart hot
     blades    the Shards: black glass thrown up out of a burning crack
     cone      the Chimney: a cinder cone with a lava stream; smokes and spits embers
     hull      HALCYON 31: the stern of a dropship from an earlier war
     fall      the Firefall: lava over a basalt cliff, just past the north border
     arch      the Gate: a basalt arch from one rock to another; you walk under it
   All looks only: the lava here is on rocks nobody can stand on or outside the map, so nothing hot can be touched.
   Art: tools/bake/ashmarks25.js -> assets/painted/t25/lm-as-*, then node tools/bake/t25-table.mjs. */
/* T25S: written by tools/bake/t25-table.mjs */
Object.assign(T25S, {
  'lm-as-arch': { c: [1112,528], cols: 1, u: 2.8, hz: 260, g: 0, s: [580,370, 1, 200, 270], v: [[560.8, 407, 34, 252, 0]] },
  'lm-as-blades': { c: [1052,932], cols: 1, u: 2.8, hz: 340, g: 1, s: [580,500, 1, 190, 350], v: [[540.8, 679, 84, 330]] },
  'lm-as-colossus': { c: [1016,1128], cols: 1, u: 2.8, hz: 330, g: 1, s: [580,480, 1, 230, 350], v: [[574.4, 873, 80, 318]] },
  'lm-as-cone': { c: [700,604], cols: 1, u: 2.8, hz: 150, g: 1, s: [400,350, 1, 150, 210], v: [[364, 309, 92, 146]] },
  'lm-as-fall': { c: [1416,820], cols: 1, u: 2.8, hz: 260, g: 1, s: [760,390, 1, 270, 250], v: [[673.6, 600, 236, 250]] },
  'lm-as-hull': { c: [704,708], cols: 1, u: 2.8, hz: 270, g: 1, s: [560,430, 1, 140, 260], v: [[284, 447, 84, 262]] },
});
/* end T25S */
const ash25Beat = (o, a, b) => a + b * (0.6 * Math.sin(G.t * 1.7 + o.ph) + 0.4 * Math.sin(G.t * 4.3 + o.ph * 3)); // slow breathing of something hot
/* puffs per second -> how many this frame */
const ash25N = (rate, dt) => { const n = rate * dt * (AQ.level > 0 ? 0.6 : 1); return (n | 0) + (Math.random() < n % 1 ? 1 : 0); };
function ash25Smoke(x, y, z, up, s, c, a, life) { const q = fx25Puff(x + rand(-1, 1) * s * 0.5, y + rand(-1, 1) * s * 0.4, z, rand(-4, 4), rand(-3, 3), up * rand(0.8, 1.2), life * rand(0.8, 1.2), s, s * rand(2.6, 3.6), c, c * 0.95, c * 0.92, a); q.wind = 1; q.drag = 0.12; q.fin = 0.25; q.fout = 0.45; return q; }
/* the lava in the Firefall moves: bright and dark clots that slide down the sheet */
function ash25Flow(o, q, z, a) {
  if (!g25On()) return; const k = q.k, bright = lightSprite('255,190,80'), dim = lightSprite('255,90,20'); ctx.save(); v25Up(ctx, q.x, q.y, z); ctx.scale(k, k); ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 14; i++) { const u = (G.t * (0.20 + 0.05 * (i % 3)) + i * 0.377 + o.ph) % 1, e = u * u * 0.6 + u * 0.4, h = 172 - 164 * e, x = 12 + Math.sin(i * 12.9 + o.ph) * (15 + 7 * e), y = 6 + 8 * e, s = 9 + 6 * (i % 3), len = s * (1.6 + 2.2 * u);
    ctx.globalAlpha = a * (i % 2 ? 0.34 : 0.26) * Math.min(1, u * 7, (1 - u) * 8); ctx.drawImage(i % 2 ? bright : dim, x - s, y * V25.KY - h * V25.KZ - len, s * 2, len * 2); }
  ctx.restore();
}
marks25Add('ash', { gap: 850, kinds: [
  { id: 'colossus', cls: 'rock', n: 'lm-as-colossus', size: [60, 112], max: 1, glow: o => ash25Beat(o, 0.62, 0.16),
    lights: o => [{ x: 2, y: 34, z: 112, r: 270, c: '255,112,36', a: ash25Beat(o, 1.0, 0.18) }],
    live(o, dt) { if (!g25On() || !dt) return; for (let i = ash25N(5, dt); i > 0; i--) fx25Ember(o.x + 2 * o.k, o.y + 24 * o.k, 112 * o.k, 12 * o.k, 34, rand(1.6, 3.2)); } },
  { id: 'blades', cls: 'rock', n: 'lm-as-blades', size: [48, 100], max: 2, glow: o => ash25Beat(o, 0.55, 0.1),
    lights: o => [{ x: 0, y: 44, z: 26, r: 190, c: '255,96,30', a: ash25Beat(o, 0.8, 0.1) }] },
  { id: 'cone', cls: 'rock', n: 'lm-as-cone', size: [55, 112], max: 1, by: 1.1, glow: o => ash25Beat(o, 0.6, 0.14),
    lights: o => [{ x: 0, y: 6, z: 150, r: 210, c: '255,120,40', a: ash25Beat(o, 0.9, 0.2) }, { x: -22, y: 72, z: 44, r: 170, c: '255,104,32', a: 0.75 }],
    live(o, dt) { if (!g25On() || !dt) return; const k = o.k;
      for (let i = ash25N(3.2, dt); i > 0; i--) ash25Smoke(o.x, o.y - 4 * k, 118 * k, 46, 15 * k, rand(52, 74), 0.5, 4.2);
      const burst = Math.sin(G.t * 0.9 + o.ph) + Math.sin(G.t * 0.37 + o.ph * 2) > 1.15; // every few seconds it coughs
      for (let i = ash25N(burst ? 46 : 5, dt); i > 0; i--) fx25Ember(o.x, o.y, 116 * k, 12 * k, burst ? 105 : 55, rand(1.4, 2.8)); } },
  { id: 'hull', cls: 'rock', n: 'lm-as-hull', size: [50, 100], max: 1, glow: 0.5,
    live(o, dt) { if (!g25On() || !dt) return; for (let i = ash25N(1.3, dt); i > 0; i--) ash25Smoke(o.x + 26 * o.k, o.y + 24 * o.k, 78 * o.k, 24, 8 * o.k, rand(44, 60), 0.34, 4); } },
  { id: 'fall', cls: 'edge', n: 'lm-as-fall', sides: 'n', out: [4, 26], deep: 86, k: [1, 1.18], max: 2, same: 1300, glow: o => ash25Beat(o, 0.55, 0.08), draw: ash25Flow,
    lights: o => [{ x: 12, y: 60, z: 90, r: 330, c: '255,116,36', a: ash25Beat(o, 1.05, 0.1) }, { x: 12, y: 90, z: 14, r: 230, c: '255,104,30', a: 0.8 }],
    live(o, dt) { if (!g25On() || !dt) return; const k = o.k; for (let i = ash25N(11, dt); i > 0; i--) fx25Ember(o.x + 12 * k, o.y + 34 * k, rand(4, 30) * k, 42 * k, 48, rand(1.4, 2.6));
      for (let i = ash25N(1.5, dt); i > 0; i--) ash25Smoke(o.x + 12 * k, o.y + 26 * k, 14 * k, 40, 16 * k, rand(74, 96), 0.22, 3); } },
  { id: 'arch', cls: 'span', n: 'lm-as-arch', spans: [{ i: 0, dx: 280, dy: 0, foot: 30 }], size: [34, 100], max: 2, flat: 8 },
] });
