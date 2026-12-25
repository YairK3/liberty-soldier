// node tools/bake/t25-table.mjs: writes the layouts of assets/painted/t25/*.json into the T25S table of js/07o-scenery25.js. Run it after a bake.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('../../assets/painted/t25/', import.meta.url), js = new URL('../../js/07o-scenery25.js', import.meta.url), rows = [];
const files = readdirSync(dir), n = v => +(+v).toFixed(1);
for (const f of files.filter(f => f.endsWith('.json')).sort()) {
  const j = JSON.parse(readFileSync(new URL(f, dir), 'utf8')); if (!j.cells || !j.shadow) continue; const name = f.slice(0, -5), s = j.shadow;
  rows.push(`  '${name}': { c: [${j.cell}], cols: ${j.cols}, u: ${j.unit}, hz: ${j.zScale}, g: ${files.includes(name + '-g.webp') ? 1 : 0}, s: [${s.cell}, ${s.unit}, ${s.ox}, ${s.oy}], v: [${j.cells.map(c => `[${n(c.ax)}, ${n(c.ay)}, ${n(c.r)}, ${n(c.top)}${c.glow === false ? ', 0' : ''}]`).join(', ')}] },`);
}
const t = readFileSync(js, 'utf8'), a = '/* T25S: written by tools/bake/t25-table.mjs */', b = '/* end T25S */', i = t.indexOf(a), k = t.indexOf(b);
writeFileSync(js, t.slice(0, i + a.length) + '\nconst T25S = {\n' + rows.join('\n') + '\n};\n' + t.slice(k)); console.log(rows.length, 'sheets');
