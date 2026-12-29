// record.mjs scene: walking, sprinting, sneaking, diving, shooting and reloading with the music off. Set weapon by level: sees every surface sound the planet offers.
SAVE.musVol = 0; G.patrols = []; G.aliens.length = 0; const p = G.player, R = window.__report = { biome: G.world.pal.weather, faction: G.faction, n: {}, ground: {}, max: 0, loaded: 0, voices: 0 };
const up = AU.update; AU.update = (...a) => { const t = performance.now(), r = up(...a); R.max = Math.max(R.max, performance.now() - t); return r; };
AU.mix.onStart(o => { R.n[o.name] = (R.n[o.name] || 0) + 1; R.voices = Math.max(R.voices, AU.mix.voices.length); if (o.name === 'step') { const g = AU.player.ground(p.x, p.y); R.ground[g] = (R.ground[g] || 0) + 1; } });
const K = o => { for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'AltLeft']) keys[k] = false; for (const k of o) keys[k] = true; }, foes = G.faction === 'tithe' ? 'bailiff' : 'hunter';
let hunt = false; const iv = setInterval(() => { if (!hunt) return; p.hp = Math.max(p.hp, 55); let b = null, bd = 1e9; for (const a of G.aliens) { const d = d2(a.x, a.y, p.x, p.y); if (d < bd && a.hp > 0) { bd = d; b = a; } }
  const x = b ? b.x : p.x + 200, y = b ? b.y : p.y; mouse.sx = VW / 2 + (x - G.cam.x) * SCALE; mouse.sy = VH / 2 + (y - G.cam.y) * SCALE * (V25.on ? V25.KY : 1); }, 30);
const fire = async ms => { mouse.consumed = false; mouse.down = true; await wait(ms); mouse.down = false; };
hunt = true; K(['KeyD']); await wait(2600); K(['KeyD', 'ShiftLeft']); await wait(2400); K([]); await fire(450); await wait(700); await fire(900); startReload(); await wait(1900);
for (let i = 0; i < 5; i++) spawnAlien(foes, p.x + 300 + i * 25, p.y - 60 + i * 30, true, true); K(['KeyA']); await fire(1300); await wait(300); startDive(); await wait(1000); await fire(700); K(['KeyA', 'KeyW']); await fire(800); await wait(500);
throwGrenade(); await wait(900); K(['KeyS', 'ShiftLeft']); await wait(1500); swapWeapon(2); await wait(350); for (let i = 0; i < 4; i++) { await fire(60); await wait(220); } K(['KeyD', 'AltLeft']); await wait(1600); K([]); mouse.down = false;
