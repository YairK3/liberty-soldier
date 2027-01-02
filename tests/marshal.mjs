// The Distrainer (js/04o-marshal.js), the Tithe mini-boss of mission 8, in both views, stepped straight through the real game.
//   node tests/marshal.mjs [2d|25d]
// Checks: he is only on mission 8 and moves nothing else on the map, his place and his box can be reached; the shield, the core, both phases,
// every attack (starts, ends, leaves a way out), the harpoon (hit, dive, cover), staggers, the toss, leaving him alone, death, loot, art.
import { boot } from '../tools/boss/boot.mjs';
const only = process.argv[2], failures = [], check = (ok, what) => { if (!ok) failures.push(what); console.log((ok ? '  ok   ' : '  FAIL ') + what); };
const game = await boot();
function inPage() {
  const R = [], ok = (c, m) => R.push([!!c, m]), p0 = () => G.player; window.__manual = true; for (const k of ['play', 'loop', 'tune', 'update', 'muffle']) if (AU[k]) AU[k] = () => {};
  Math.random = mulberry32(4242); SAVE.difficulty = 1; G.wantTut = false;
  // ---- the map
  const seen = []; for (let l = 1; l <= 24; l++) if (genWorld(l).marshal) seen.push(l); ok(seen.join() === '8', 'only on mission 8 (' + seen.join() + ')');
  const strip = w => JSON.stringify([w.main, w.start, w.extract, w.rocks.map(r => [r.x, r.y, r.r]), w.nests.map(n => [n.x, n.y, n.holes.length]), w.caches, w.pois, w.outposts, w.cells, w.props, w.faction, w.hazard]);
  const w1 = genWorld(8), w3 = genWorld(8); window.__marshal = 'off'; const w2 = genWorld(8); window.__marshal = null; ok(strip(w1) === strip(w2) && !w2.marshal, 'the rest of mission 8 is the same with and without him'); ok(JSON.stringify(w1.marshal) === JSON.stringify(w3.marshal), 'always in the same place');
  const m = w1.marshal, D = q => Math.round(Math.hypot(q.x - m.x, q.y - m.y)), keep = Math.min(...[...w1.nests, ...w1.outposts, ...w1.cells, w1.gen].map(D)); ok(D(w1.start) > 700 && D(w1.extract) > 580 && keep > 300, `out of the way: ${D(w1.start)} from the drop, ${D(w1.extract)} from the pad, ${keep} from the next objective`);
  // ---- helpers
  const go = () => { startMission(8); G.state = 'play'; G.intro = null; document.querySelectorAll('#screen').forEach(e => e.classList.add('hidden')); const w = G.world, p = p0(); for (const n of w.nests) { n.dead = true; for (const h of n.holes) h.dead = true; } w.outposts = []; G.patrols.length = 0; G.hz = { k: 'heat', t: 99 }; G.aliens = G.aliens.filter(a => a.colo); p.dropT = 0; G.clock = 0; return G.miniBoss; };
  const step = (n, fn) => { const p = p0(); for (let i = 0; i < n; i++) { simulationStep(); if (V25.on) camFollow(STEP); for (const a of G.aliens) if (!a.colo) a.hp = 0; G.stop = 0; G.clock = 0; G.msgs.length = Math.min(G.msgs.length, 9); if (fn && fn(i)) return true; p.hp = 100; p.dead = false; p.bleed = 0; if (p.inj) p.inj.leg = p.inj.arm = false; } return false; };
  const zoneNo = B => BOSS_Z.filter(z => z.own === B).length;
  const stand = (B, d, off = 0) => { for (let i = 0; i < 40; i++) { const a = B.ang + off + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.16, x = B.x + Math.cos(a) * d, y = B.y + Math.sin(a) * d; let room = true; for (let q = 40; q <= d; q += 10) if (!terrainRoom(B.x + Math.cos(a) * q, B.y + Math.sin(a) * q, 13)) room = false; if (room && lineOfSight(x, y, B.x, B.y)) { const p = p0(); p.x = x; p.y = y; p.vx = p.vy = p.ragT = p.diveT = 0; B.ang = a; return true; } } return false; };
  const home = B => { B.x = B.home.x; B.y = B.home.y; bossStop(B); BOSS_Z.length = 0; B.atk = null; B.stag = B.phaseT = 0; B.stagCd = 0; B.wait = 9; marshalRest(B); marshalSync(B); };
  const front = (B, d, pen) => coloHit(B.a, d, -Math.cos(B.ang), -Math.sin(B.ang), false, pen), back = (B, d, pen) => coloHit(B.a, d, Math.cos(B.ang), Math.sin(B.ang), false, pen);
  let B = go(), p = p0();
  ok(B && B.kind === 'marshal' && B.name === 'The Distrainer' && B.phases[0] === 0.5 && B.hp === B.max && B.ghost === B.max && !B.dead && B.col, 'G.miniBoss follows the contract');
  ok(h25Free(), 'you can walk up to him and to his box'); function h25Free() { const q = G.world.marshal; return terrainRoom(B.x, B.y, B.r) && terrainRoom(q.box.x, q.box.y, 14) && (!G.world.h25 || h25Home(q.x, q.y, 1)); }
  const brief = marshalBrief((c, i, t) => t); ok(brief === 'The Distrainer', 'a row in the briefing'); const pts = () => { const o = []; marshalPoints(o); return o.length; }; ok(pts() === 0, 'not on the map until found');
  // ---- he notices you
  step(60 * 3); ok(!B.awake, 'he stays on guard while you are far away'); const w = G.world; stand(B, 380); step(20); ok(B.awake && w.marshal.found && pts() === 1, 'he wakes when you come close, and goes on the map'); ok(/GET BEHIND HIM/.test(marshalCard((c, t, n, s) => t + s)), 'a card while he fights');
  // ---- shield and core
  home(B); let h = B.hp, s = B.shield; front(B, 100, 2); ok(B.hp === h && B.shield < s, 'shots from the front hit the shield'); s = B.shield; back(B, 100, 1); ok(Math.abs(h - B.hp - 180) < 1 && B.shield === s, `a rifle in the back does ${(h - B.hp).toFixed(0)} of 100`);
  h = B.hp; coloHit(B.a, 100, -Math.cos(B.ang + 1.57), -Math.sin(B.ang + 1.57), false, 1); ok(h - B.hp > 30 && h - B.hp < 40, 'and little from the side');
  B.shield = 10; front(B, 100, 3); ok(B.shield === 0 && B.stag > 4 && B.lie, 'a broken shield brings him down for a while'); h = B.hp; front(B, 100, 2); ok(h - B.hp >= 149, 'and then everything hurts him');
  // ---- every attack
  const end = (B, id, ph, d) => { home(B); B.phase = ph; B.shield = ph === 1 ? B.shMax : 0; B.mustToss = id === 'toss'; if (id === 'toss') B.shield = 500; stand(B, d); const a = BOSS_ATK.marshal.find(q => q.id === id); if (!a.can(B, p, d)) return 'can() says no at ' + d; const px = p.x, py = p.y, before = BOSS_Z.length; bossStart(B, a, p, d); let tell = 9, t = 0, bad = ''; void before;
    // ground a walking soldier can reach before each zone goes off
    const cells = []; for (let i = 0; i < 24; i++) for (const r of [60, 110, 165, 230, 290]) cells.push([px + Math.cos(i * TAU / 24) * r, py + Math.sin(i * TAU / 24) * r, r / 165 + 0.35]); let safe = 1e9;
    const over = step(60 * 14, () => { t += STEP; p.x = px; p.y = py; p.ragT = 0; p.vx = p.vy = 0; B.pull = null; for (const z of BOSS_Z) if (z.own === B && !z.__s) { z.__s = 1; tell = Math.min(tell, z.tell); } for (const z of BOSS_Z) if (z.own === B && z.k !== 'wave' && z.done && !z.__c) { z.__c = 1; safe = Math.min(safe, cells.filter(c => c[2] < z.tell && terrainRoom(c[0], c[1], 9) && !bossZoneIn(z, c[0], c[1], 8)).length); } if (!Number.isFinite(B.x + B.y + B.ang + B.hp)) bad = 'not a number'; if (t > 0.3 && Math.round(t * 60) % 30 === 0) draw(1 / 60); return !B.atk; });
    if (bad) return bad; if (!over) return 'never ends'; if (tell < 0.7) return 'warns only ' + tell.toFixed(2) + ' s ahead'; if (safe < 3) return 'nowhere to walk to'; return ''; };
  for (const [id, ph, d] of [['harpoon', 1, 320], ['harpoon', 2, 400], ['slam', 1, 90], ['slam', 2, 110], ['bash', 1, 240], ['whirl', 2, 120], ['toss', 2, 300]]) { const e = end(B, id, ph, d); ok(!e, `${id} (phase ${ph}) is marked, can be walked out of and ends` + (e ? ': ' + e : '')); }
  // ---- the harpoon: hit, dive, cover
  const fire = fn => { home(B); B.phase = 1; B.shield = B.shMax; stand(B, 300); G.fires.length = 0; bossStart(B, BOSS_ATK.marshal[0], p, 300); const z = B.shot.z; let hp = 100, r = {}; step(400, () => { if (fn) fn(z, r); if (B.pull) r.pull = true; r.min = Math.min(r.min || 999, Math.hypot(p.x - B.x, p.y - B.y)); if (B.shot && B.shot.st === 'slam') r.slam = true; if (B.stag > 0) r.stag = B.stagWhy; hp = Math.min(hp, p.hp); return !B.atk || r.slam; }); r.hp = hp; return r; };
  let r = fire(); ok(r.pull && r.slam && r.min < 95, `the harpoon drags you in (to ${r.min | 0}) and a slam follows`);
  if (r.slam) { let hit = false; const S = BOSS_Z.find(z => z.k === 'disc'); let ran = false; step(120, () => { const a = Math.atan2(p.y - S.y, p.x - S.x); if (S.t > 0.36 && !ran) { ran = true; p.diveT = 0.45; p.dvx = Math.cos(a) * 264; p.dvy = Math.sin(a) * 264; p.diveA = a; } if (S.got) hit = true; return S.done; }); ok(!hit, 'a dive after the drag gets out of the slam'); }
  r = fire(z => { if (z.t > z.tell - 0.12 && !z.done) p.diveT = 0.3; }); ok(!r.pull && r.hp === 100, 'a dive as it fires goes under the cable');
  { home(B); stand(B, 260); const c = Math.cos(B.ang), n = Math.sin(B.ang), rk = { x: B.x + c * 200, y: B.y + n * 200, r: 30 }; G.world.props.push({ x: rk.x, y: rk.y, kind: 'bunker', ang: 0 }); p.x = B.x + c * 330; p.y = B.y + n * 330; const L = marshalRay(B.x, B.y, B.ang, 620, MRAY); ok(L < 200 && !lineOfSight(B.x, B.y, p.x, p.y), 'cover stops the lane (' + (L | 0) + ')'); G.world.props.pop(); }
  { home(B); B.stagCd = 0; const rk = G.world.rocks.filter(q => q.r > 22).map(q => { for (let i = 0; i < 16; i++) { const a = i * TAU / 16, x = q.x + Math.cos(a) * (q.r + 150), y = q.y + Math.sin(a) * (q.r + 150), x2 = q.x - Math.cos(a) * (q.r + 34), y2 = q.y - Math.sin(a) * (q.r + 34); if (terrainRoom(x, y, 26) && terrainRoom(x2, y2, 12) && marshalRay(x, y, a + Math.PI, 620, MRAY) > 100 && MRAY.rock) return { x, y, a, x2, y2 }; } return null; }).find(Boolean);
    if (!rk) ok(false, 'no rock to test cover with'); else { B.x = rk.x; B.y = rk.y; B.ang = rk.a + Math.PI; B.shield = B.shMax; B.phase = 1; p.x = rk.x2; p.y = rk.y2; bossStart(B, BOSS_ATK.marshal[0], p, 300); step(200, () => { p.x = rk.x2; p.y = rk.y2; p.vx = p.vy = 0; return B.stag > 0 || !B.atk; }); ok(B.stag > 0 && !B.pull, 'behind a rock his claw gets caught and he goes down (' + B.stagWhy + ')'); } }
  // ---- phase 2
  home(B); B.phase = 1; B.shield = 900; B.hp = B.max * 0.5 + 5; stand(B, 300); back(B, 1e6, 5); ok(B.phase === 2 && Math.abs(B.hp - B.max / 2) < 1 && B.phaseT > 0, 'half health starts phase 2, and one hit cannot skip it'); { let tossed = false; step(60 * 9, () => { if (B.toss) tossed = true; return tossed && B.lie && !B.toss && !B.atk; }); ok(tossed && B.shield === 0, 'he throws his shield away'); } h = B.hp; B.stag = 0; front(B, 100, 2); ok(B.hp < h, 'after that the front can be hurt'); ok(MARSHAL.speed[1] > MARSHAL.speed[0] * 1.3, 'and he walks faster');
  // ---- left alone he keeps fighting; far away he goes home
  { const did = {}; let gap = 0, worst = 0; home(B); B.wait = 0; step(60 * 40, i => { if (i % 150 === 0) { const a = Math.random() * TAU, d = [130, 260, 380][i / 150 % 3]; for (let k = 0; k < 12; k++) { const x = B.x + Math.cos(a + k) * d, y = B.y + Math.sin(a + k) * d; if (terrainRoom(x, y, 14)) { p.x = x; p.y = y; break; } } } if (B.atk) { did[B.atk.id] = 1; gap = 0; } else if (!(B.stag > 0)) worst = Math.max(worst, gap += STEP); }); ok(Object.keys(did).length >= 2 && worst < 9, `he keeps fighting (${Object.keys(did).join(', ')}; quiet for at most ${worst.toFixed(1)} s)`); }
  p.x = B.home.x > 1800 ? 300 : 3300; p.y = B.home.y > 1800 ? 300 : 3300; const quiet = () => { for (const b of BULLETS) b.on = false; }; step(60 * 9, quiet); /* a stray shot of someone else's would wake him again */ ok(!B.awake && !zoneNo(B), 'he gives up when you leave'); step(60 * 25, quiet); ok(Math.hypot(B.x - B.home.x, B.y - B.home.y) < 60, 'and walks back to his box');
  // ---- death and loot
  stand(B, 200); step(30); h = G.kills; B.phase = 2; B.hp = 5; B.phaseT = 0; bossStart(B, BOSS_ATK.marshal[1], p, 100); step(20); back(B, 500, 3); ok(B.dead && G.world.marshal.dead && G.kills === h + 1, 'he can be killed'); step(3); ok(!zoneNo(B) && !G.aliens.includes(B.a) && G.miniBoss === B && B.dead, 'nothing of him is left to shoot or to hit you');
  for (let i = 0; i < 14; i++) { step(14); draw(1 / 60); } ok(B.fell, 'he falls'); const q = G.world.marshal, n0 = G.world.samples.length; p.x = q.box.x + 50; p.y = q.box.y; step(10); ok(q.box.open && G.world.samples.length === n0 + 7 && G.bonus.nuke > 0 && !pts(), 'his box opens: 7 samples and a Tactical Nuke'); ok(marshalCard((c, t) => t) === '', 'and the card goes');
  // ---- the mission doesn't need him
  B = go(); ok(!/marshal/i.test(mainDone.toString()) && B && !B.dead, 'optional'); startMission(2); ok(!G.miniBoss, 'gone on the next mission');
  return R;
}
async function art(view, page) { // every state draws from the sheets
  return page.evaluate(async v => {
    const R = []; window.__manual = true; SAVE.gfx = 'high'; startMission(8); G.state = 'play'; G.intro = null; const w = G.world, B = G.miniBoss, p = G.player, pre = v === '25d' ? 'md-' : 'mdt-'; p.dropT = 0; p.x = B.x - 120; p.y = B.y + 60; G.cam.x = B.x; G.cam.y = B.y; if (V25.on) G.cam.z = groundZ(B.x, B.y);
    if (V25.on) { await PL25.wait; for (const n in PL25.at) if (n.startsWith('md-')) pimg(PL25.at[n].f.c), PL25.at[n].f.s && pimg(PL25.at[n].f.s); } for (let i = 0; i < 300 && !mdReady(); i++) await new Promise(r => setTimeout(r, 100)); R.push([mdReady(), 'the sheets load']); if (!mdReady()) return R;
    for (let i = 0; i < 300 && !(V25.on ? pl25Ok('md-box', 'md-lie', 'md-claw', 'md-dead') : ['box', 'lie', 'claw', 'dead'].every(n => pimg('p25/mdt-' + n))); i++) await new Promise(r => setTimeout(r, 100));
    const files = [...PAINT_SETS].flatMap(s => s.files ? s.files(paintBiomeOf(w), w) : []).filter(n => /^p25\/mdt?-/.test(n)); let mb = 0; for (const n of new Set(files)) { let im = pimg(n); for (let i = 0; i < 200 && !im; i++) { await new Promise(r => setTimeout(r, 50)); im = pimg(n); } if (!im) R.push([false, n + ' does not load']); else mb += im.naturalWidth * im.naturalHeight * 4 / 1048576; } R.push([mb > 1 && mb < 60, `${files.length} sheets, ${mb.toFixed(0)} MB`]); R.push([files.every(n => n.startsWith('p25/' + pre)), 'only the sheets of this view']);
    const o = genWorld(4); R.push([![...PAINT_SETS].some(s => s.files && s.files(paintBiomeOf(o), o).some(n => /^p25\/mdt?-/.test(n))), 'not loaded on other missions']);
    let used = null; const c0 = mdCell; mdCell = function (n, i) { if (used) { used.add(n); const A = V25.on ? PL25.at['md-' + n] : MD.at['mdt-' + n]; if (!A || !A.cells[i]) R.push([false, 'no cell ' + i + ' in ' + n]); } return c0.apply(this, arguments); };
    const shot = (o2, want) => { marshalRest(B); Object.assign(B, { shield: 0, toss: null, lie: null, stag: 0, dead: false, fell: false }, o2); used = new Set(); for (let i = 0; i < 16; i++) { B.ang = B.legA = i / 16 * TAU; draw(1 / 60); } for (const n of want) R.push([used.has(n), JSON.stringify(Object.keys(o2)) + ' draws ' + n]); used = null; };
    shot({ shield: 500 }, ['legs', 'body', 'armr', 'shield', 'box']); shot({ pose: 'raise', poseL: 'thrust' }, ['armr', 'arml']); shot({ claws: [{ a: 1, d: 200, to: 300 }, { a: 3, d: 100, to: 100 }] }, ['claw']); shot({ toss: { x: B.x, y: B.y, a: 1, d: 50, len: 400, t: 0.1 } }, ['lie']); shot({ dead: true, fell: true, deadT: 3 }, ['dead']);
    return R;
  }, view);
}
try { for (const view of ['2d', '25d']) if (!only || only === view) {
  const page = await game.open({ view, art: false, save: { level: 8 } }); for (const [ok, m] of await page.evaluate(inPage)) check(ok, view + ': ' + m); await page.close();
  if (process.env.NOART) continue; const pg = await game.open({ view, art: true, save: { level: 8 } }); for (const [ok, m] of await art(view, pg)) check(ok, view + ' art: ' + m); await pg.close();
} } catch (e) { check(false, 'the test ran to its end: ' + e.message.slice(0, 700)); }
check(!game.errors.length, 'no page errors' + (game.errors.length ? ': ' + [...new Set(game.errors)].slice(0, 5).join(' | ') : ''));
await game.close(); console.log(failures.length ? `\n${failures.length} FAILED` : '\nAll Distrainer checks passed'); process.exit(failures.length ? 1 : 0);
