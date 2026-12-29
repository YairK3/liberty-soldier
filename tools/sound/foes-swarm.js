// record.mjs scene: a mixed Swarm fight that builds up, ambience and music off, the rifle in short bursts. level=5. Report: sounds started, by name.
const TY = window.__foeTypes || [[0, 'skitter', 5], [2, 'hunter', 3], [4, 'spitter', 2], [7, 'brute', 1], [10, 'flyer', 2], [12, 'burrower', 1], [14, 'charger', 1], [16, 'spewer', 1], [17, 'skitter', 8], [20, 'hunter', 3], [21, 'titan', 1]];
SAVE.musVol = 0; AU.applyVol(); G.aliens.length = 0; G.patrols = []; const p = G.player, R = window.__report = { n: {}, voices: 0, ms: 0, frames: 0, max: 0, held: null };
const T0 = performance.now(), el = () => (performance.now() - T0) / 1000, up = AU.update; AU.update = (...a) => { const t = performance.now(), r = up(...a), d = performance.now() - t; R.ms += d; R.frames++; R.max = Math.max(R.max, d); return r; };
AU.mix.onStart(o => { R.n[o.name] = (R.n[o.name] || 0) + 1; R.voices = Math.max(R.voices, AU.mix.voices.length); });
let k = 0;
setInterval(() => {
  if (G.state !== 'play') return; const t = el(); p.hp = 1e9; p.dead = false; const w = p.weapons[0]; w.ammo = Math.max(w.ammo, 8); R.held = AU.foes && AU.foes.held;
  while (k < TY.length && t > TY[k][0]) { const [, ty, n] = TY[k++], a = Math.random() * 6.28; for (let i = 0; i < n; i++) { const s = spawnAlien(ty, p.x + Math.cos(a + i * .16) * (330 + i * 14), p.y + Math.sin(a + i * .16) * (250 + i * 14), true, true); if (s && ty === 'burrower') s.stT = 0; } }
  let b = null, bd = 1e9; for (const a of G.aliens) { const d = d2(a.x, a.y, p.x, p.y); if (d < bd && a.hp > 0) { bd = d; b = a; } }
  mouse.down = false; if (b && bd < 300 * 300) { mouse.sx = VW / 2 + (b.x - G.cam.x) * SCALE; mouse.sy = VH / 2 + (b.y - G.cam.y) * SCALE; mouse.down = t % 3 > 1.5; }
}, 50);
