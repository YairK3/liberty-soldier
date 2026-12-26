/* Copies the layouts of the frost sheets (assets/painted/t25/fr-*.json) into the FR25S block of js/07o-frost25.js. Run after any frost bake. */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
const root = new URL('../..', import.meta.url).pathname, dir = root + '/assets/painted/t25/', js = root + '/js/07o-frost25.js', n = v => +(+v).toFixed(1), files = readdirSync(dir), rows = [];
for (const f of files.filter(f => /^fr-.*\.json$/.test(f)).sort()) { const j = JSON.parse(readFileSync(dir + f, 'utf8')); if (!j.cells || !j.shadow) continue; const name = f.slice(0, -5), s = j.shadow;
  rows.push(`  '${name}': { c: [${j.cell}], cols: ${j.cols}, u: ${j.unit}, hz: ${j.zScale}, g: ${files.includes(name + '-g.webp') ? 1 : 0}, s: [${s.cell}, ${s.unit}, ${s.ox}, ${s.oy}], v: [${j.cells.map(c => `[${n(c.ax)}, ${n(c.ay)}, ${n(c.r)}, ${n(c.top)}${c.glow === false ? ', 0' : ''}]`).join(', ')}] },`); }
const t = readFileSync(js, 'utf8'), a = '/* FR25S: written by tools/bake/frost25_table.mjs */', b = '/* end FR25S */', i = t.indexOf(a), k = t.indexOf(b);
writeFileSync(js, t.slice(0, i + a.length) + '\nconst FR25S = {\n' + rows.join('\n') + '\n};\n' + t.slice(k)); console.log(rows.length, 'sheets');
