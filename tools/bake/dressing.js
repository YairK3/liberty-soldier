/* Set-dressing baker (AAA pass). Run: node tools/bake/scenery.mjs dressing [biome=hive|ash|frost|all] [sheet=1] [ss=2]
   Needs the Poly Haven models (node tools/bake/scenery-fetch.mjs). Output: assets/painted/deco-<b>.webp, a 4x4 atlas of 512 px cells.
   Every cell is one low piece of ground clutter with its contact shadow and short cast shadow baked in as black alpha:
     0-2 single dry branches, 3 a branch pile, 4-5 fallen logs with bark, 6-7 bark litter, 8-13 stone scatters, 14-15 stones + wood.
   Biome regrade: hive = sun-bleached wood and sandstone; ash = charred wood, basalt and glassy obsidian; frost = frozen wood and
   granite under snow, and cells 12-13 are ice chunks. dressing.json lists the world size of each cell (mirrored in SCN.deco, 07l).
   Nothing here is tall: the pieces are stamped into the ground tiles, under every unit, and never collide. */
const DR = { cell: 512, cols: 4, n: 16, world: [56, 56, 60, 72, 104, 104, 56, 60, 60, 60, 64, 64, 60, 64, 72, 72] };
const STONES = [['namaqualand_stones_01', 0], ['namaqualand_stones_01', 1], ['namaqualand_stones_01', 2], ['namaqualand_stones_01', 3], ['namaqualand_stones_01', 4],
  ['namaqualand_rocks_01', 0], ['namaqualand_rocks_01', 1], ['namaqualand_rocks_01', 2], ['namaqualand_rocks_01', 3], ['stone_01', 0], ['rock_09', 0], ['moon_rock_03', 0], ['moon_rock_05', 0], ['moon_rock_06', 0]];
const BRANCH = [['dry_branches_medium_01', 0], ['dry_branches_medium_01', 1], ['dry_branches_medium_01', 2]], BARK = [['bark_debris_01', 0], ['bark_debris_01', 1], ['bark_debris_01', 2], ['bark_debris_01', 3]], LOG = [['dead_tree_trunk', 0], ['dead_tree_trunk_02', 0]];
const DLOOK = { hive: { bounce: [0.55, 0.36, 0.26], kb: 0.26 }, ash: { bounce: [0.24, 0.23, 0.25], kb: 0.2 }, frost: { bounce: [0.62, 0.72, 0.92], kb: 0.42 } };
const part = async q => (await loadModel(q[0])).parts[q[1]];
/* ids: 1 wood, 2 stone, 3 ice */
async function buildPiece(k, biome) {
  const r = rng(5000 + k * 53), d = [], W = DR.world[k], u = 2 / W; // u = scene units per world unit (the cell spans -1..1)
  const lay = async (q, id, len, x, z, yaw, lift) => { const p = await part(q), ex = Math.max(p.hi[0] - p.lo[0], p.hi[2] - p.lo[2]), s = len * u / ex;
    d.push({ part: p, id, M: M4.chain(M4.trans(x * u, (lift || 0) * u, z * u), M4.rotY(yaw), M4.scale(s), M4.trans(-p.c[0], -p.lo[1], -p.c[2])) }); };
  const stone = async (x, z, size, id) => { const q = STONES[(r() * STONES.length) | 0], p = await part(q), s = size * u / p.size;
    d.push({ part: p, id: id || 2, M: M4.chain(M4.trans(x * u, size * u * (0.05 + r() * 0.12), z * u), M4.scale(s, s * (id === 3 ? 1.5 : 0.8), s), M4.rotY(r() * TAU), M4.rotX(r() * TAU), M4.rotZ(r() * TAU), M4.trans(-p.c[0], -p.c[1], -p.c[2])) }); };
  const scatter = async (n, R, big, id) => { const cl = [[(r() - 0.5) * R * 0.5, (r() - 0.5) * R * 0.5], [(r() - 0.5) * R, (r() - 0.5) * R]];
    for (let i = 0; i < n; i++) { const c = cl[r() < 0.65 ? 0 : 1], a = r() * TAU, dd = R * 0.7 * r() + (i === 0 ? 0 : big * 0.5), s = i === 0 ? big : big * (0.3 + 0.5 * r()); await stone(c[0] + Math.cos(a) * dd, c[1] + Math.sin(a) * dd, s, id); }
    for (let i = 0; i < n * 3; i++) { const a = r() * TAU, dd = R * (0.15 + 0.75 * r()); await stone(Math.cos(a) * dd * 0.9, Math.sin(a) * dd * 0.9, 1.1 + r() * 2, id === 3 && r() < 0.5 ? 3 : 2); } };
  const ice = biome === 'frost' && (k === 12 || k === 13);
  if (k < 3) await lay(BRANCH[k], 1, 40 + k * 4, 0, 0, r() * TAU);
  else if (k === 3) { for (let i = 0; i < 4; i++) await lay(BRANCH[i % 3], 1, 34 + r() * 16, (r() - 0.5) * 12, (r() - 0.5) * 12, r() * TAU, i * 0.8); for (let i = 0; i < 3; i++) await lay(BARK[(r() * 4) | 0], 1, 7 + r() * 5, (r() - 0.5) * 30, (r() - 0.5) * 30, r() * TAU); }
  else if (k < 6) { const a = r() * TAU; await lay(LOG[k - 4], 1, 78, 0, 0, a); for (let i = 0; i < 5; i++) { const t = (r() - 0.5) * 60, o = (r() < 0.5 ? -1 : 1) * (6 + r() * 9); await lay(BARK[(r() * 4) | 0], 1, 6 + r() * 6, Math.cos(a) * t - Math.sin(a) * o, -Math.sin(a) * t - Math.cos(a) * o, r() * TAU); } await scatter(2, 30, 3.5); }
  else if (k < 8) { for (let i = 0; i < 5 + k - 6; i++) await lay(BARK[i % 4], 1, 9 + r() * 9, (r() - 0.5) * 30, (r() - 0.5) * 30, r() * TAU); if (k === 7) await lay(BRANCH[1], 1, 36, 4, -3, r() * TAU, 0.5); }
  else if (k < 14) await scatter(6 + ((r() * 6) | 0), 20 + (k % 3) * 3, ice ? 13 : 9 + (k % 3) * 1.5, ice ? 3 : 2);
  else { await scatter(5, 24, 7); await lay(BRANCH[k - 14], 1, 44, (r() - 0.5) * 10, (r() - 0.5) * 10, r() * TAU, 1); await lay(BARK[k - 14], 1, 12, 14, 10, r() * TAU); }
  return d;
}
function gradePiece(G, biome, seed) {
  const { w, h, alb, nrm, rgh } = G, n = w * h; if (biome === 'frost') G.sss = new Float32Array(n);
  const s = new Float64Array(4), c = new Float64Array(4); for (let i = 0; i < n; i++) { const id = G.id[i]; if (id) { s[id] += lum(alb, i * 3); c[id]++; } }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, id = G.id[i]; if (!id) continue; const j = i * 3, Y = Math.max(1e-4, lum(alb, j)), dl = clamp(Y / (s[id] / c[id]), 0.3, 2.4), up = nrm[j + 2];
    const u = x / w * 6, v = y / h * 6, n1 = fb2(u + seed, v, 3, seed), n2 = fb2(u * 5, v * 5 + seed, 2, seed + 3); let r = alb[j], g = alb[j + 1], b = alb[j + 2];
    if (id === 1) { // wood
      if (biome === 'hive') { const k = 0.15 * Math.pow(dl, 0.9); r = k * 1.08; g = k * 0.94; b = k * 0.76; }
      else if (biome === 'ash') { const k = 0.028 * Math.pow(dl, 1.3) * (0.7 + n2 * 0.7), ashd = smooth(0.7, 0.95, up) * smooth(0.4, 0.7, n1) * 0.5; r = k * (1 - ashd) + 0.2 * ashd; g = k * (1 - ashd) + 0.195 * ashd; b = k * 1.05 * (1 - ashd) + 0.195 * ashd; rgh[i] = 0.55 + 0.4 * ashd; }
      else { const k = 0.085 * dl; r = k; g = k * 0.98; b = k * 1.02; }
    } else if (id === 2) { const k = Math.pow(dl, 0.9);
      if (biome === 'hive') { const t = smooth(0.35, 0.7, n1); r = (0.44 - 0.1 * t) * k; g = (0.37 - 0.11 * t) * k; b = (0.29 - 0.1 * t) * k; }
      else if (biome === 'ash') { const obs = smooth(0.55, 0.7, n1); const q = 0.07 * Math.pow(dl, 1.3) * (0.8 + n2 * 0.5) * (1 - obs * 0.7); r = q; g = q * 0.97; b = q * 1.08; rgh[i] = clamp(rgh[i] * 0.75 - obs * 0.5, 0.1, 1); }
      else { r = 0.27 * k; g = 0.278 * k; b = 0.3 * k; }
    } else { const k = 0.8 + 0.4 * n2; r = 0.2 * k; g = 0.36 * k; b = 0.5 * k; rgh[i] = 0.1 + 0.2 * n2; G.sss[i] = 0.5; } // ice: glassy blue with a soft terminator
    if (biome === 'frost') { const sn = smooth(0.74, 0.92, up + (n1 - 0.5) * 0.5 + (n2 - 0.5) * 0.14) * (id === 3 ? 0.75 : 1), sv = 0.86 + n2 * 0.2; r = r * (1 - sn) + 0.44 * sv * sn; g = g * (1 - sn) + 0.485 * sv * sn; b = b * (1 - sn) + 0.55 * sv * sn; rgh[i] = rgh[i] * (1 - sn) + 0.62 * sn; G.sss[i] = Math.max(G.sss[i], sn); }
    alb[j] = r; alb[j + 1] = g; alb[j + 2] = b; }
}
window.bake = async (o) => {
  const SS = +(o.ss || 2), biomes = !o.biome || o.biome === 'all' ? ['hive', 'ash', 'frost'] : o.biome.split(','), C = DR.cell, bs = C * SS;
  for (const b of biomes) { const at = canvas(C * DR.cols, C * DR.cols), look = DLOOK[b];
    for (let k = 0; k < DR.n; k++) { const G = gbuffer(bs, { cx: 0, cy: 0, half: 1, zmax: 2 }, await buildPiece(k, b)); gradePiece(G, b, 40 + k);
      lightMaps(G, { groundRise: 0.5, shSoft: 0.2, aoR: [2, 5, 12, 28].map(v => v * bs / 1024) }); lightG(G, { kd: 1.75, ka: 0.42, key: [1, 0.95, 0.86], bounce: look.bounce, kb: look.kb, spec: b === 'ash' ? 2.2 : b === 'frost' ? 1.4 : 0.6 });
      const under = new Float32Array(bs * bs), kS = b === 'frost' ? 0.45 : 0.58;
      for (let y = 0; y < bs; y++) for (let x = 0; x < bs; x++) { const i = y * bs + x; if (G.id[i]) continue; const ed = Math.min(x, y, bs - 1 - x, bs - 1 - y) / (bs * 0.04); under[i] = (1 - (1 - kS * (1 - G.sh[i])) * (1 - 0.7 * Math.pow(1 - G.occ[i], 1.25))) * Math.min(1, ed); }
      putCell(at.getContext('2d'), resolveG(G, SS, { under: boxBlur(under, bs * 0.003, 2) }), (k % DR.cols) * C, ((k / DR.cols) | 0) * C); console.log('deco', b, k); }
    if (o.sheet) { const pv = canvas(at.width / 2, at.height / 2), g = pv.getContext('2d'); g.fillStyle = { hive: '#4a3a30', ash: '#2e2c2e', frost: '#9aa6b4' }[b]; g.fillRect(0, 0, pv.width, pv.height); g.drawImage(at, 0, 0, pv.width, pv.height); await saveCanvas('_deco-' + b + '.png', pv); }
    await saveCanvas('deco-' + b + '.webp', at, 0.88); }
  await saveFile('dressing.json', { cell: DR.cell, cols: DR.cols, n: DR.n, world: DR.world });
};
