// record.mjs scene: the ship terminals by keyboard, a purchase, the results count, then stratagem codes in the field. Music and ambience off.
SAVE.musVol = 0; const R = window.__report = { n: {}, seq: [] }; AU.mix.onStart(o => { R.n[o.name] = (R.n[o.name] || 0) + 1; });
SAVE.samples = { c: 400, r: 90 }; SAVE.diffSet = true; G.aliens.length = 0; G.patrols = []; const mission = G.world; void mission;
const key = async (code, ms) => { const e = { code, key: code.replace(/^(Key|Digit)/, ''), bubbles: true, cancelable: true }; (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', e)); await wait(30); (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keyup', e)); await wait(ms); };
G.state = 'menu'; G.started = false; $('hud').classList.add('hidden'); showStart(); setBriefTab('loadout'); await wait(500); R.dlg = [...document.querySelectorAll('.t-dlg')].filter(e => e.offsetParent).map(e => e.id);  document.querySelectorAll('.t-dlg').forEach(e => { e.classList.add('hidden'); if (e.close) e.close(); });
for (const k of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowLeft']) await key(k, 160); await key('Enter', 400); await key('KeyC', 300); await key('KeyC', 400);
await key('KeyT', 500); for (const k of ['ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowDown']) await key(k, 130); await key('KeyE', 350); await key('KeyE', 450); await key('Enter', 600);
setBriefTab('ship'); await wait(300); await key('KeyE', 300); await key('KeyE', 400); for (const k of ['ArrowDown', 'ArrowDown']) await key(k, 180); await key('Enter', 700); await key('Enter', 900);
AU.play('err'); await wait(600); for (let i = 0; i < 12; i++) { AU.play('tick'); await wait(75); } AU.play('done'); await wait(900);
startMission(1); hideScreen(); G.state = 'play'; G.intro = null; G.tut = null; const p = G.player; p.dropT = 0; await wait(500);
for (const c of G.active.filter(c => callinReady(c) && c.kind !== 'extract').slice(0, 3)) { openMenu && openMenu(); await wait(150); for (const d of c.code) { menuArrow(d); await wait(115); } await wait(700); CM.ready = null; R.seq.push(c.id); }
openMenu(); for (const d of 'UUUU') { menuArrow(d); await wait(120); } await wait(500);
