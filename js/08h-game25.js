/* ===================== game25: the 2.5D light and effects (08y, 08f, 08g) connected to the game =====================
   The rest of the game only calls these; every one is inert while the 2.5D switch is off:
     g25Blast / g25Muzzle / g25Ichor / g25Spark   from blastFx, muzzleFx, ichor, sparkHit (08-fx); true = handled here
     g25Update(dt)                                from updateEffects (04-entities)
     g25Clear()                                   from startMission
     g25Begin(cam), g25Ground(), g25Light(lm), g25Over()   the frame, in this order (09-render):
        g25Begin at the start of draw -> marks and shadows on the ground -> [sprites, also into lit25Ctx(ctx)] -> the light pass in place of
        the light-map multiply -> smoke, fire, beams, tracers and weather on top. g25Glow(gg) feeds the bloom map. */
const G25 = { fires: new WeakMap(), lasers: new WeakMap(), GUN: V25.AIM_Z, cam: null, flame: 0 };
function g25On() { return LIT25.on && fx25On(); }
/* height above the local ground of something in the game: its own z when it has one */
function g25Z(o, def) { return o && o.z != null ? Math.max(o.z, def * 0.3) : def; }

/* ---------- events ---------- */
function g25Blast(x, y, r, look) { if (!fx25On()) return false; fx25Blast(x, y, 0, r, look); return true; }
function g25Muzzle(x, y, ang, big, col, kind) { if (!fx25On()) return false; const mm = pl25MachMuzzle(x, y); if (mm) { fx25Muzzle(mm.x, mm.y, mm.z, ang, big, col, kind); return true; } const p = G.player, own = p && Math.hypot(p.x - x, p.y - y) < 40; if (own && !p.mech && !p.car && !p.emp && !p.dead && Math.abs(sol2AngD(ang, p.ang)) < 0.6) { const m = pl25Muzzle(p); fx25Muzzle(m.x, m.y, m.z, ang, big, col, kind); return true; } fx25Muzzle(x, y, own && p.mech ? 46 : own ? G25.GUN + (p.z || 0) : 18, ang, big, col, kind); return true; }
function g25Ichor(x, y, dx, dy, n, col, sp) { if (!fx25On()) return false; fx25Blood(x, y, 12, dx, dy, n, col, sp); return true; }
function g25Spark(x, y, vx, vy, n, kind) { if (!fx25On()) return false; fx25Impact(x, y, 14, vx, vy, n, kind); return true; }
function g25Stain(x, y, r, col) { // blood, oil and bile puddles left on the ground: col = 'rgba(r,g,b,a)'
  const m = /^rgba\((\d+),(\d+),(\d+),([\d.]+)\)$/.exec(col); if (!m || !g25On()) return false; const s = fx25Splat(x, y, r * 1.5, +m[1], +m[2], +m[3], 20); s.a = Math.min(0.9, m[4] * 1.7); s.fout = 0.85; return true;
}
function g25Clear() { if (typeof FX25 === 'undefined') return; if (lit25Enabled() && FX2.loaded === FX2_TEX.length) fx25Ready(); fx25Clear(); sky25Clear(); wx25Clear(); air25Clear(); G25.fires = new WeakMap(); G25.lasers = new WeakMap(); }

function g25Update(dt) {
  if (!fx25On()) return; haz25Update(dt); air25Update(dt); fx25Update(dt); sky25Update(dt); wx25Update(dt);
  for (const f of G.fires) { // burning ground: a handful of separate fires inside the patch, once, for as long as it burns
    if (G25.fires.has(f)) continue; G25.fires.set(f, 1);
    const n = Math.max(1, Math.min(6, Math.round(f.r / 16))), s = clamp(f.r * 0.3, 10, 24);
    for (let i = 0; i < n; i++) { const a = i * 2.4 + rand(-0.4, 0.4), d = i ? Math.sqrt(i / n) * f.r * 0.8 : 0; fx25Fire(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d, s * rand(0.75, 1.15), f.life * rand(0.85, 1)); }
  }
}

/* ---------- the frame ---------- */
/* the camera of this frame from 01b-view25d (sx, sy = shake), as { k, ox, oy }: device px per world unit, and the projected world position of the buffer's top-left pixel */
const G25_CAM = { k: 1, ox: 0, oy: 0 };
function g25Begin(sx, sy) { if (!lit25Enabled()) { LIT25.on = false; return false; } const c = GLX.main, cam = G25_CAM; cam.k = SCALE * DPR; cam.ox = G.cam.x - (VW / 2 + sx) / SCALE; cam.oy = G.cam.y * V25.KY - camZ() * V25.KZ - (VH / 2 + sy) / SCALE; if (!lit25Begin(c ? c.width : 1, c ? c.height : 1, cam)) return false; G25.cam = cam; g25Queue(); return true; }
function g25Frame(fn) { const m = ctx.getTransform(), c = G25.cam; ctx.setTransform(c.k, 0, 0, c.k, -c.ox * c.k, -c.oy * c.k); fn(); ctx.setTransform(m); }

/* what is in the air this frame, read from the game's own state */
function g25Queue() {
  if (fx25On()) air25Queue(); // 07p-air25
  if (fx25On()) wx25Queue(); // 08l-air25: mist, shafts, aurora, fronts, lightning, meteor showers
  const gun = G25.GUN, C = LIT25.cam, W = LIT25.nh.width / C.k, H = LIT25.nh.height / C.k, near = (x, y, m) => x > C.ox - m && x < C.ox + W + m && y * V25.KY > C.oy - m && y * V25.KY < C.oy + H + m * 2;
  for (const b of BULLETS) { if (!b.on || !g25Tracer(b) || !near(b.x, b.y, 60)) continue;
    const fl = Math.min(1, (b.max - b.life) * 40), k = b.pierce ? 0.03 : 0.026 * fl, h = pl25ShotAbs(b); sky25Tracer(b.x - b.vx * k, b.y - b.vy * k, h, b.x, b.y, h, b.pierce ? '120,220,255' : g25Col(b.color), b.pierce ? 3.4 : 2); }
  for (const L of G.lasers) sky25Laser(L.x, L.y, 8 - L.life, 16);
  for (const L of ARS.lances) sky25Strike(L.x, L.y, clamp(0.12 + L.t / 0.6 * 0.88, 0, 1));
  for (const b of G.beams) sky25Column(b.x, b.y, '200,240,255', 1 - b.t / b.max);
  for (const b of G.beacons) if (b.landed) sky25Column(b.x, b.y, catRgb(b.c), 1, 0, 20);
  const p = G.player; if (p.dropT > 0 && p.reinforce) sky25Column(p.x, p.y, '90,170,255', 1);
  if (p.dropT > 0 && p.dropT < 1.1) sky25Shell(p.x, p.y, 1 - p.dropT / 1.1, 'pod', p);
  for (const q of G.pods) if (!q.landed) sky25Shell(q.x, q.y, 1 - q.fall, 'pod', q);
  for (const s of G.strikes) { const T = s.meteor ? 0.9 : s.r >= 140 ? 0.5 : 0.32; if (s.t > 0 && s.t < T && !fallOwns(s)) sky25Shell(s.x, s.y, 1 - s.t / T, s.meteor ? 'meteor' : s.r >= 140 ? 'bomb' : 'shell'); }
  // the air
  const w = G.world, V = G25.view || (G25.view = {}); V.x0 = C.ox; V.y0 = C.oy; V.x1 = C.ox + W; V.y1 = C.oy + H;
  if (FX.weather && !G.tut) {
    if (w.pal.deco === 'ash') sky25Weather('ash', 0.55, V); else if (w.pal.weather === 'snow') sky25Weather('snow', w.weather === 'fog' ? 0.35 : 0.5, V);
    const k = w.weather; if ((k === 'fog' || k === 'blizzard' || k === 'ashstorm' || k === 'duststorm') && WX.dens > 0.02) sky25Weather(k, WX.dens, V);
    if (TERR.rainK > 0.02) sky25Weather('acidrain', TERR.rainK, V);
    SKY25.eye = SKY25.eye || {}; SKY25.eye.x = p.x; SKY25.eye.y = p.y; const bz = k === 'blizzard'; // a blizzard never lets up, so it stays thin over the whole fight round the soldier
    SKY25.eye.r = WEATHER[k] ? WEATHER[k].clear * (bz ? 1.8 : 1) : 230; SKY25.eye.k = bz || isStorm(k) ? 0.08 : 0.35; // the soldier himself never drowns in dust
  }
}
/* the parts of the moving air drawn above; 08-fx, 08b and 08c skip theirs */
function g25Air(k) { return g25On() && (k === 'ash' || k === 'snow' || k === 'fog' || k === 'blizzard' || k === 'ashstorm' || k === 'duststorm' || k === 'acidrain'); }
/* bullets drawn here as tracers (the rest, bolts, orbs, acid, rockets and flames, keep their own drawing) */
function g25Tracer(b) { return !(b.g && b.g.dark) && b.from !== 1 && !b.blast && !b.flame; }
const G25C = new Map();
function g25Col(c) { let r = G25C.get(c); if (r === undefined) { const m = /^#([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(c || ''); if (m) { const h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1]; r = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)).join(','); } else r = '255,190,90'; G25C.set(c, r); } return r; }

/* the soldier's lamp in 2.5D: one smooth cone (the flat one is clipped by its texture's edge, which the tilted view shows), dimmer over snow,
   which throws nearly all of it back and turned plain white */
const G25T = { cone: null, air: null };
const g25Snow = () => G.world.pal.deco === 'frost' ? 0.36 : 1;
function g25TorchBake(wide, edge, near, far) { // light from (0, H/2) to the right; wide = half angle where it is gone, edge = share of it that is soft
  const W = 512, H = 640, c = fxCanvas(W, H), g = c.getContext('2d'), I = g.createImageData(W, H), D = I.data;
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
    const dy = y + 0.5 - H / 2, r = Math.hypot(x + 0.5, dy) / W, a = Math.atan2(Math.abs(dy), x + 0.5) / wide; if (r >= 1 || a >= 1) continue;
    const q = clamp((1 - a) / edge, 0, 1), s = q * q * (3 - 2 * q), f = 1 - r, hot = Math.exp(-a * a * 14) * 0.25;
    D[i] = 255; D[i + 1] = 255; D[i + 2] = 255; D[i + 3] = 255 * Math.min(1, s * (far + (near - far) * f * f) * Math.min(1, f * 2.2) * (1 + hot)); }
  g.putImageData(I, 0, 0); return c;
}
function g25Torch(lg, p, a, len, al, narrow = 1) {
  if (l25Torch(lg, p, a, len, al, narrow)) return; // 08k
  const T = G25T.cone || (G25T.cone = g25TorchBake(0.54, 0.62, 0.95, 0.5)), h = len * 1.25 * narrow;
  lg.save(); lg.translate(p.x, p.y); lg.rotate(p.ang); lg.globalAlpha = Math.min(1, a * g25Snow() * (al > 1 ? 1.2 : 1)); lg.drawImage(T, 0, -h / 2, len, h); lg.restore();
}
function g25TorchAir(gg, p, a, len) { // dust in the beam, for the glow map
  if (l25TorchAir(gg, p, a, len)) return; // 08k
  const T = G25T.air || (G25T.air = g25TorchBake(0.5, 0.9, 0.8, 0.12)), h = len * 1.25;
  gg.save(); gg.translate(p.x, p.y); gg.rotate(p.ang); gg.globalAlpha = Math.min(1, a * g25Snow()); gg.drawImage(T, 4, -h / 2, len, h); gg.restore();
}

function g25Ground() { if (g25On()) g25Frame(() => { fx25DrawGround(); sky25DrawGround(); }); }
/* the lights of the frame, then the relit scene. lm = the game's light map (FX.light). False = not handled, multiply as before */
function g25Light(lm) {
  if (!LIT25.on) return false; SKY25.lm = lm;
  lit25FromEvents(); marks25Lit(); if (fx25On()) { fx25Lights(); haz25Lights(); sky25Lights(); }
  const p = G.player, t = ATM.torch; // the soldier's lamp gives shape to what stands around him; its cone is in the light map
  if (!p.dead && p.dropT <= 0 && t > 0.05) lit25Light(p.x + Math.cos(p.ang) * 14, p.y + Math.sin(p.ang) * 14, d25G(p.x, p.y) + (p.z || 0) + 30, 260, '255,214,164', 0.4 * t * g25Snow(), true);
  l25Scene(); // lava, plants and nests light what stands beside them (08k)
  LIT25.sunK = clamp(1 - DN.dark * 1.05, 0, 1);
  const ok = lit25Pass(lm); if (ok && fx25On()) sky25March(); return ok;
}
function g25Over() { if (g25On()) g25Frame(() => { air25Back(); fx25Draw(); sky25Draw(); wx25Draw(); air25Over(); }); }
/* gg = the glow map's context, in the world transform: these effects give screen-world coordinates, so the ground squash comes off meanwhile */
function g25Glow(gg) { if (!g25On()) return; const C = LIT25.cam, W = LIT25.nh.width / C.k, H = LIT25.nh.height / C.k;
  const E = (x, y, r, rgb, a) => { if (x + r < C.ox || y + r < C.oy || x - r > C.ox + W || y - r > C.oy + H) return; gg.globalAlpha = Math.min(1, a); gg.drawImage(lightSprite(rgb), x - r, y - r, r * 2, r * 2); };
  const m = gg.getTransform(); gg.setTransform(m.a, 0, 0, m.a, m.e, m.f); fx25Glow(E); sky25Glow(E); wx25Glow(E); air25Glow(E); gg.setTransform(m); }
