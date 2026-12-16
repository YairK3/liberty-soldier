/* exploratory contact sheet of the source models (not part of the bake) */
window.bake = async (o) => {
  const ids = (o.ids || 'boulder_01').split(','), C = +(o.cell || 384), SS = 2;
  const cells = [];
  for (const id of ids) { const m = await loadModel(id); m.parts.forEach((p, k) => cells.push([id, k, p])); }
  const cols = Math.min(8, cells.length), rows = Math.ceil(cells.length / cols), cv = canvas(cols * C, rows * C), g = cv.getContext('2d');
  g.fillStyle = '#6a5a50'; g.fillRect(0, 0, cv.width, cv.height);
  let n = 0;
  for (const [id, k, p] of cells) {
    const ex = Math.max(p.hi[0] - p.lo[0], p.hi[2] - p.lo[2]) / 2, s = 1 / ex;
    const M = M4.chain(M4.scale(s), M4.rotY(+(o.yaw || 0)), M4.trans(-p.c[0], -p.lo[1], -p.c[2]));
    const G = gbuffer(C * SS, { cx: 0, cy: 0, half: 1.5, zmax: 4 }, [{ part: p, M, id: 1 }]);
    lightMaps(G, {}); lightG(G, {});
    const under = new Float32Array(G.w * G.h); for (let i = 0; i < under.length; i++) under[i] = 1 - (0.35 + 0.65 * G.sh[i]) * (0.4 + 0.6 * G.occ[i]);
    const res = resolveG(G, SS, { under });
    const t = canvas(C, C); putCell(t.getContext('2d'), res, 0, 0); g.drawImage(t, (n % cols) * C, ((n / cols) | 0) * C);
    g.fillStyle = '#fff'; g.font = '14px sans-serif'; g.fillText(id + ' #' + k + '  h/w ' + ((p.hi[1] - p.lo[1]) / (2 * ex)).toFixed(2), (n % cols) * C + 6, ((n / cols) | 0) * C + 16);
    console.log(id, k, p.name, 'size', p.size.toFixed(2)); n++;
  }
  await saveCanvas('_sheet-' + (o.tag || 'a') + '.png', cv);
};
