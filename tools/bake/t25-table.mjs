// node tools/bake/t25-table.mjs: writes the layouts of assets/painted/t25/*.json into the scripts that draw them. Run it after a bake.
// Landmarks mk-ash-*, mk-fr-*, mk-hv-* go into js/07t-ashmarks25.js, 07t-frostmarks25.js, 07t-hivemarks25.js.
// Sheets named hv-* go into js/07o-hive25.js, fr-* into js/07o-frost25.js (between the same two marks), all others into js/07o-scenery25.js.
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
const dir = new URL('../../assets/painted/t25/', import.meta.url), files = readdirSync(dir), n = v => +(+v).toFixed(1), rows = {};
const home = name => name.startsWith('mk-') ? { ash: '07t-ashmarks25', fr: '07t-frostmarks25', hv: '07t-hivemarks25' }[name.split('-')[1]] : name.startsWith('hv-') ? 'hive25' : name.startsWith('fr-') ? 'frost25' : 'scenery25';
for (const f of files.filter(f => f.endsWith('.json')).sort()) {
  const j = JSON.parse(readFileSync(new URL(f, dir), 'utf8')); if (!j.cells || !j.shadow) continue; const name = f.slice(0, -5), s = j.shadow;
  (rows[home(name)] ||= []).push(`  '${name}': { c: [${j.cell}], cols: ${j.cols}, u: ${j.unit}, hz: ${j.zScale}, g: ${files.includes(name + '-g.webp') ? 1 : 0}, s: [${s.cell}, ${s.unit}, ${s.ox}, ${s.oy}], v: [${j.cells.map(c => `[${n(c.ax)}, ${n(c.ay)}, ${n(c.r)}, ${n(c.top)}${c.glow === false ? ', 0' : ''}]`).join(', ')}] },`);
}
for (const [k, r] of Object.entries(rows)) {
  const js = new URL('../../js/' + (k.startsWith('07') ? '' : '07o-') + k + '.js', import.meta.url); if (!existsSync(js)) { console.log('no', k); continue; }
  const t = readFileSync(js, 'utf8'), a = '/* T25S: written by tools/bake/t25-table.mjs */', b = '/* end T25S */', i = t.indexOf(a), e = t.indexOf(b); if (i < 0 || e < 0) { console.log('no marks in', k); continue; }
  const open = k === 'scenery25' ? 'const T25S = {' : 'Object.assign(T25S, {', close = k === 'scenery25' ? '};' : '});';
  writeFileSync(js, t.slice(0, i + a.length) + '\n' + open + '\n' + r.join('\n') + '\n' + close + '\n' + t.slice(e)); console.log(k, r.length, 'sheets');
}
