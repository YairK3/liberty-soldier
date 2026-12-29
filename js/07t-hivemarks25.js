/* Landmarks of the hive planet (2.5D view; levels 1, 4, 7, 10). Placement, fading, shadows and loading are in 07t-marks25.js.
     lantern  the Lantern: a fungus as tall as a ship; its rim and the threads under it glow, and it sheds spores at night
     arch     the Needle's Eye: a window of banded sandstone
     hoodoo   the Stacks: great boulders balanced on worn necks
     skull    the Old One: a horned skull the size of a house
     ribs     the rest of the Old One: seven pairs of ribs and a backbone on open ground; you walk through them (no collision)
     ship     Seedling 07: a colony lander, nose down since before the war, grown over
     spires   the Spires: a clay city with light in its windows
   Looks only: nothing here touches a rule.
   Art: tools/bake/hivemarks25.js -> assets/painted/t25/lm-hv-*, then node tools/bake/t25-table.mjs. */
/* T25S: written by tools/bake/t25-table.mjs */
Object.assign(T25S, {
  'lm-hv-arch': { c: [768,668], cols: 1, u: 2.8, hz: 260, g: 0, s: [480,380, 1, 150, 260], v: [[380, 451, 78, 250, 0]] },
  'lm-hv-hoodoo': { c: [404,672], cols: 1, u: 2.8, hz: 300, g: 0, s: [380,330, 1, 90, 250], v: [[196, 511, 50, 292, 0]] },
  'lm-hv-lantern': { c: [928,1000], cols: 1, u: 2.8, hz: 350, g: 1, s: [560,480, 1, 180, 330], v: [[500.8, 792, 72, 345]] },
  'lm-hv-ribs': { c: [632,320], cols: 1, u: 2.8, hz: 210, g: 0, s: [4,4, 1, 2, 2], v: [[323.2, 291, 34, 205, 0], [323.2, 291, 34, 205, 0], [323.2, 291, 34, 205, 0], [323.2, 291, 34, 205, 0], [323.2, 291, 34, 205, 0], [323.2, 291, 34, 205, 0], [323.2, 291, 34, 205, 0]] },
  'lm-hv-ship': { c: [720,888], cols: 1, u: 2.8, hz: 320, g: 0, s: [540,460, 1, 130, 320], v: [[288, 645, 80, 318, 0]] },
  'lm-hv-skull': { c: [736,1028], cols: 1, u: 2.8, hz: 290, g: 1, s: [560,440, 1, 190, 270], v: [[282, 773, 80, 285]] },
  'lm-hv-spine': { c: [296,1188], cols: 1, u: 2.8, hz: 210, g: 0, s: [520,640, 1, 150, 160], v: [[147.2, 71, 40, 40, 0]] },
  'lm-hv-spires': { c: [596,848], cols: 1, u: 2.8, hz: 375, g: 1, s: [520,480, 1, 130, 350], v: [[302.4, 609, 78, 372]] },
});
/* end T25S */
const hm25Beat = (o, a, b) => a + b * (0.65 * Math.sin(G.t * 0.9 + o.ph) + 0.35 * Math.sin(G.t * 2.1 + o.ph * 3)); // slow breathing
const hm25N = (rate, dt) => { const n = rate * dt * (AQ.level > 0 ? 0.6 : 1); return (n | 0) + (Math.random() < n % 1 ? 1 : 0); }; // puffs per second -> how many this frame
function hm25Spore(x, y, h, life) { const s = rand(1.8, 3.6), q = fx25P(FX25_FLASH, x, y, h, rand(-9, 9), rand(-7, 7), rand(-20, -9), life, s, s * 0.6); q.tex = 'dot'; q.r = 90; q.g = 235; q.b = 205; q.a = 0.85; q.ng = true; q.wind = 1.2; q.drag = 0.2; q.fin = 0.15; q.fout = 0.4; return q; }
marks25Add('hive', { gap: 850, kinds: [
  { id: 'lantern', cls: 'rock', n: 'lm-hv-lantern', size: [52, 88], max: 2, glow: o => hm25Beat(o, 0.08 + 0.26 * DN.dark, 0.05),
    lights: o => [{ x: 0, y: 70, z: 150, r: 330, c: '70,225,205', a: hm25Beat(o, 0.50, 0.08) }, { x: -92, y: 60, z: 110, r: 190, c: '70,225,205', a: 0.30 }],
    live(o, dt) { if (!g25On() || !dt) return; const k = o.k; for (let i = hm25N(1.5 + 11 * DN.dark, dt); i > 0; i--) { const a = Math.random() * TAU, r = rand(90, 145) * k; hm25Spore(o.x + Math.cos(a) * r, o.y + Math.sin(a) * r, rand(130, 235) * k, rand(5, 9)); } } },
  { id: 'arch', cls: 'rock', n: 'lm-hv-arch', size: [58, 112], max: 1 },
  { id: 'skull', cls: 'rock', n: 'lm-hv-skull', size: [56, 105], max: 1, glow: o => hm25Beat(o, 0.35, 0.08), lights: [{ x: 30, y: 70, z: 34, r: 150, c: '70,225,205', a: 0.34 }] },
  { id: 'ribs', cls: 'over', max: 1, flat: 9, k: [0.95, 1.12], foot: [[0, -130, 70], [0, 0, 92], [0, 130, 70]], parts: [{ n: 'lm-hv-spine', i: 0, x: 0, y: -226 }, ...[0, 1, 2, 3, 4, 5, 6].map(i => ({ n: 'lm-hv-ribs', i, x: 0, y: i * 58 - 174 }))] },
  { id: 'ship', cls: 'rock', n: 'lm-hv-ship', size: [54, 105], max: 1, glow: 0.4 },
  { id: 'spires', cls: 'rock', n: 'lm-hv-spires', size: [50, 100], max: 1, glow: o => hm25Beat(o, 0.14 + 0.30 * DN.dark, 0.03),
    lights: o => [{ x: 0, y: 74, z: 90, r: 280, c: '255,164,64', a: hm25Beat(o, 0.52, 0.05) }] },
  { id: 'hoodoo', cls: 'rock', n: 'lm-hv-hoodoo', size: [45, 85], max: 2 },
] });
