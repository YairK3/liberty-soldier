// node tools/bake/sites25-table.mjs: writes the layouts of assets/painted/site25-*.json into the SITE25 table of js/07r-sites25.js. Run it after a sites25 bake.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('../../assets/painted/', import.meta.url), js = new URL('../../js/07r-sites25.js', import.meta.url);
const rows = readdirSync(dir).filter(f => /^site25-.*\.json$/.test(f)).sort().map(f => `  '${f.slice(0, -5)}': ${JSON.stringify(JSON.parse(readFileSync(new URL(f, dir), 'utf8'))).replace(/"(\w+)":/g, '$1: ')},`);
const t = readFileSync(js, 'utf8'), a = '/* SITE25: written by tools/bake/sites25-table.mjs */', b = '/* end SITE25 */', i = t.indexOf(a), k = t.indexOf(b);
writeFileSync(js, t.slice(0, i + a.length) + '\nconst SITE25 = {\n' + rows.join('\n') + '\n};\n' + t.slice(k)); console.log(rows.length, 'atlases');
