/* ===================== day/night cycle, visibility weather, illumination flare ===================== */
/*
  genEnv(w, level) (called at the end of genWorld, own RNG) gives each planet a start time (w.tod, w.hour), maybe a visibility
  weather (w.weather: fog, blizzard, ashstorm, duststorm) and a wind direction (w.windA). Mission 1 is always day without weather.
  The hour moves on with G.clock: TOD_SPAN game hours pass over MISSION_LIMIT. dnLevel(h) turns an hour into a light level that
  ambientNow (08-fx) uses to tint the light map; dnLights() adds the night extras to renderLighting (longer flashlight throw,
  glowing eyes, flares and their shadows); drawEnvOverlay() draws the weather veils, driving snow/grit and the low-graphics night
  fallback in screen space. envSight() scales how far bugs see you (updateAliens), envStam() the stamina regen.
*/
const TOD = {
  dawn: { name: 'Dawn', icon: '◐', desc: 'First light. It gets brighter as you fight.' },
  day: { name: 'Day', icon: '☀', desc: 'Full daylight. Bugs spot you a little further away.' },
  dusk: { name: 'Dusk', icon: '◑', desc: 'The light is going. Night falls during the mission.' },
  night: { name: 'Night', icon: '☾', desc: 'Dark. Your flashlight and flares light the way. Bugs see less, so sneaking is easier.' },
};
const TOD_KEYS = ['dawn', 'day', 'dusk', 'night'];
const TOD_START = { dawn: 5.2, day: 9.5, dusk: 17.2, night: 21.5 }; // first hour of each start (plus up to 1.4 h)
const TOD_SPAN = 8; // game hours that pass over the 25-minute mission clock
const WEATHER = { // sight: bug sight multiplier at full density; clear: radius (units) you can see well; veil: fog alpha past it
  fog: { name: 'Fog Banks', icon: '≋', desc: 'Thick rolling fog. You see little past a short range, and so do the bugs.', col: '#b8c6cc', rgb: [44, 50, 56], sight: 0.6, clear: 170, veil: 0.8 },
  blizzard: { name: 'Blizzard', icon: '❄', desc: 'Driving snow. Short sight both ways, the wind pushes you and stamina recovers slower.', col: '#cfe6ff', rgb: [100, 114, 132], sight: 0.65, clear: 235, veil: 0.8 },
  ashstorm: { name: 'Ash Storms', icon: '≋', desc: 'Ash gusts come and go, with a warning. In a gust you and the bugs are half blind.', col: '#e0915a', rgb: [56, 42, 36], sight: 0.5, clear: 190, veil: 0.82 },
  duststorm: { name: 'Dust Storms', icon: '≋', desc: 'Dust gusts come and go, with a warning. In a gust you and the bugs are half blind.', col: '#e0b46e', rgb: [74, 58, 44], sight: 0.5, clear: 190, veil: 0.82 },
};
const WEATHER_BY_BIOME = { spores: ['fog', 'duststorm'], ash: ['fog', 'ashstorm'], snow: ['fog', 'blizzard'] };
function isStorm(k) { return k === 'ashstorm' || k === 'duststorm'; }

/* the planet's start time and weather: pure, seeded by the level only (mission N is always the same) */
function envFor(level, biome) {
  if (level <= 1) return { tod: 'day', hour: 10, weather: null, windA: 0.5 }; // mission 1 and the tutorial stay readable
  const r = mulberry32((level * 7919 + 4243) >>> 0);
  const tod = TOD_KEYS[(r() * 4) | 0], hour = TOD_START[tod] + r() * 1.4;
  const opts = WEATHER_BY_BIOME[biome] || WEATHER_BY_BIOME.ash, wr = r(), pick = r();
  return { tod, hour, weather: wr < 0.5 ? opts[pick < 0.5 ? 0 : 1] : null, windA: r() * TAU };
}
function genEnv(w, level) { const e = envFor(level, w.pal.weather); w.tod = e.tod; w.hour = e.hour; w.weather = e.weather; w.windA = e.windA; envIcons(); }
function envHour() { const w = G.world; if (!w || w.hour == null) return 12; return G.tut ? w.hour : (w.hour + (G.clock || 0) / MISSION_LIMIT * TOD_SPAN) % 24; }
function todAt(h) { return h >= 20.5 || h < 5 ? 'night' : h < 7.5 ? 'dawn' : h < 17 ? 'day' : 'dusk'; }
function fmtHour(h) { const m = Math.floor(((h % 24) * 60) / 5) * 5; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); }

/* light over the day: hour, brightness (× the biome ambient), tint rgb, tint share */
const DN_NIGHT = [0.12, 38, 52, 104, 0.24];
const DN_KEYS = [[0, DN_NIGHT], [4.7, DN_NIGHT], [6.3, [0.9, 255, 165, 140, 0.28]], [8.2, [1.32, 255, 248, 235, 0.18]], [16.3, [1.32, 255, 248, 235, 0.18]], [18.7, [0.95, 255, 130, 80, 0.16]], [20.6, DN_NIGHT], [24, DN_NIGHT]];
const DN = { h: 12, k: 1, r: 0, g: 0, b: 0, m: 0, dark: 0, day: 0 };
function dnLevel(h, out) {
  out = out || {}; h = ((h % 24) + 24) % 24;
  let i = 0; while (i < DN_KEYS.length - 2 && DN_KEYS[i + 1][0] <= h) i++;
  const [h0, a] = DN_KEYS[i], [h1, b] = DN_KEYS[i + 1], f = h1 > h0 ? clamp((h - h0) / (h1 - h0), 0, 1) : 0;
  out.h = h; out.k = lerp(a[0], b[0], f); out.r = lerp(a[1], b[1], f); out.g = lerp(a[2], b[2], f); out.b = lerp(a[3], b[3], f); out.m = lerp(a[4], b[4], f);
  out.dark = clamp((1 - out.k) / 0.88, 0, 1); // 1 at night, ~0.1 at dawn and dusk, 0 by day
  out.day = clamp((out.k - 1) / 0.32, 0, 1);
  return out;
}
function dnState() { return dnLevel(envHour(), DN); }

/* weather state (screen and wind) and flares */
const WX = { t: 0, dens: 0, gust: 0, on: 0, next: 45, warned: false, ang: 0, px: 0, py: 0, sndT: 0 };
const FLARES = []; // { x, y, t, life, h }
const FLARE_R = 540, FLARE_LIFE = 25, FLARE_UP = 0.9; // light radius, seconds lit, seconds climbing before it pops
function envStart() {
  const w = G.world;
  WX.layer = null; WX.reuse = false;
  WX.t = 0; WX.on = 0; WX.gust = 0; WX.warned = false; WX.next = rand(35, 55); WX.sndT = 2; WX.ang = w.windA || 0; WX.px = WX.py = 0;
  WX.dens = w.weather === 'fog' ? 0.9 : w.weather === 'blizzard' ? 0.8 : w.weather ? 0.15 : 0;
  FLARES.length = 0;
}
function updateEnv(dt) {
  const w = G.world, k = G.tut ? null : w.weather, live = !G.tut && !G.intro && G.result == null && G.state === 'play';
  WX.t += dt;
  if (!k) { WX.dens = 0; WX.gust = 0; }
  else if (k === 'fog') WX.dens = 0.86 + 0.14 * Math.sin(WX.t * 0.21); // the banks roll in and thin out a little
  else if (k === 'blizzard') WX.dens = clamp(0.74 + 0.16 * Math.sin(WX.t * 0.13) + 0.1 * Math.sin(WX.t * 0.37 + 1), 0.45, 1);
  else { // ash / dust storm: gusts that come and go, with a warning
    const W = WEATHER[k];
    if (live) {
      if (WX.on > 0) { WX.on -= dt; if (WX.on <= 0) { WX.next = rand(55, 85); msg('The ' + (k === 'ashstorm' ? 'ash' : 'dust') + ' storm is passing.', W.col); } }
      else {
        WX.next -= dt;
        if (WX.next <= 6 && !WX.warned) { WX.warned = true; msg((k === 'ashstorm' ? 'Ash' : 'Dust') + ' storm in 5 s! Sight will drop.', W.col); AU.play('gust', 0.9); }
        if (WX.next <= 0) { WX.on = rand(18, 26); WX.warned = false; msg((k === 'ashstorm' ? 'Ash' : 'Dust') + ' storm! You and the bugs can barely see.', W.col); }
      }
    }
    const want = WX.on > 0 ? Math.min(1, WX.on / 3) : 0;
    WX.gust += clamp(want - WX.gust, -dt / 2.5, dt / 2.5); // rolls in and out over ~3 s
    WX.dens = 0.12 + 0.88 * WX.gust;
  }
  // wind: blizzards and storm gusts push the soldier and the smoke
  WX.ang = (w.windA || 0) + Math.sin(WX.t * 0.05) * 0.5;
  const push = k === 'blizzard' ? 34 * WX.dens : isStorm(k) ? 46 * WX.gust : 0;
  WX.px = Math.cos(WX.ang) * push; WX.py = Math.sin(WX.ang) * push;
  if (push > 1) { G.wind.x += WX.px * 1.6; G.wind.y += WX.py * 1.6; WX.sndT -= dt; if (WX.sndT <= 0) { WX.sndT = rand(3, 5); AU.play('gust', 0.25 + 0.4 * WX.dens); } }
  // flares: climb, pop, sink slowly on the wind, drip sparks
  for (let i = FLARES.length - 1; i >= 0; i--) {
    const f = FLARES[i]; f.t += dt;
    if (f.t >= f.life) { FLARES.splice(i, 1); continue; }
    f.h = f.t < FLARE_UP ? 130 * f.t / FLARE_UP : 130 - 100 * (f.t - FLARE_UP) / (f.life - FLARE_UP);
    if (f.t >= FLARE_UP) { f.x += G.wind.x * 0.35 * dt; f.y += G.wind.y * 0.35 * dt;
      if (f.t - dt < FLARE_UP) AU.play('flare', 1, f.x, f.y);
      if (Math.random() < dt * (fxOn() ? 9 : 4)) { const q = part(f.x + rand(-4, 4), f.y - f.h, rand(-25, 25), rand(60, 130), rand(0.4, 0.8), rand(1.2, 2), '#fff2c8', 0.97); q.kind = 5; } }
  }
}
function envStam() { return !G.tut && G.world && G.world.weather === 'blizzard' ? 0.7 : 1; }
function launchFlare(x, y) {
  if (FLARES.length >= 4) FLARES.shift();
  FLARES.push({ x, y, t: 0, life: FLARE_UP + FLARE_LIFE, h: 0 });
  AU.play('flare', 0, x, y);
}
function flareI(f) { // 0..1 brightness of a flare (no flicker; drawing adds it)
  if (f.t < FLARE_UP) return 0;
  return Math.min(1, (f.t - FLARE_UP) / 0.35) * Math.min(1, (f.life - f.t) / 4);
}
function flareLit(x, y) { // how strongly flares light a point, 0..1
  let best = 0;
  for (const f of FLARES) { const I = flareI(f); if (I <= 0) continue; const d = Math.hypot(x - f.x, y - f.y); if (d < FLARE_R) best = Math.max(best, I * Math.min(1, (1 - d / FLARE_R) * 2.5)); }
  return best;
}
/* bug sight multiplier where the soldier stands: night hides you (not inside a flare's light), weather blinds both sides */
const DN_S = {};
function envSight(px, py) {
  if (G.tut || !G.world || G.world.hour == null) return 1;
  const d = dnLevel(envHour(), DN_S);
  let dark = d.dark;
  if (dark > 0 && px != null) dark *= 1 - flareLit(px, py);
  let m = (1 + 0.1 * d.day) * (1 - 0.4 * dark);
  const W = WEATHER[G.world.weather]; if (W) m *= lerp(1, W.sight, clamp(WX.dens, 0, 1));
  return Math.max(0.3, m);
}

/* ambient light for ambientNow (08-fx): the day/night tint, then weather */
function envAmbKey() { dnState(); return (Math.round(DN.h * 10)) + (G.world && G.world.weather && !G.tut ? G.world.weather + Math.round(WX.dens * 10) : ''); }
function envAmbient(base) {
  const d = DN, out = [0, 0, 0];
  out[0] = base[0] * d.k * (1 - d.m) + d.r * d.m; out[1] = base[1] * d.k * (1 - d.m) + d.g * d.m; out[2] = base[2] * d.k * (1 - d.m) + d.b * d.m;
  const k = G.tut ? null : G.world && G.world.weather, dens = WX.dens;
  if (k === 'fog') { const gy = (out[0] + out[1] + out[2]) / 3; for (let i = 0; i < 3; i++) out[i] = lerp(out[i], gy * 0.8, 0.3 * dens); } // flat, dim grey light
  else if (k === 'blizzard') { const c = [190, 204, 228], l = d.k / 1.32; for (let i = 0; i < 3; i++) out[i] = lerp(out[i], c[i] * l, 0.18 * dens); }
  else if (isStorm(k)) { const c = WEATHER[k].rgb; for (let i = 0; i < 3; i++) out[i] = lerp(out[i], c[i] * (0.4 + 0.6 * d.k / 1.32), 0.45 * dens) * (1 - 0.15 * dens); } // brownout
  for (let i = 0; i < 3; i++) out[i] = clamp(out[i], 0, 255);
  return out;
}
function envGradeK() { const d = DN; return 1 + 0.3 * d.dark - 0.2 * d.day; } // the colour grade is stronger at night, lighter by day

/* extra lights on the light map (called from renderLighting) */
function dnLights(L, E, lg, gg, amb, w, vis) {
  const d = DN, p = G.player, t = G.t;
  if (d.dark > 0.05 && !p.dead && p.dropT <= 0 && !p.mech && !(G.shuttle && G.shuttle.state === 'leave')) { // at night the flashlight throws further
    lg.save(); lg.translate(p.x, p.y); lg.rotate(p.ang); lg.globalAlpha = 0.6 * d.dark; lg.drawImage(FX.cone, 0, -150, 780 * attLight(), 300); lg.restore();
  }
  if (d.dark > 0.05) for (const a of G.aliens) { // bug eyes glow in the dark
    if (a.emerge > 0 || a.under || a.colo || !vis(a.x, a.y, 40) || (a.stalk && !stalkerSeen(a))) continue;
    const hx = a.x + Math.cos(a.ang) * a.r * 1.1, hy = a.y + Math.sin(a.ang) * a.r * 1.1;
    E(hx, hy, 7 + a.r * 0.6, '255,96,40', 0.6 * d.dark); L(hx, hy, 30 + a.r * 1.2, '255,120,60', 0.22 * d.dark);
  }
  let best = null, bi = 0;
  for (const f of FLARES) {
    const I = flareI(f), hx = f.x, hy = f.y - f.h;
    if (I <= 0) { E(hx, hy, 12, '255,220,160', 1); continue; }
    const fl = I * (0.9 + 0.06 * Math.sin(t * 23 + f.x) + 0.04 * Math.sin(t * 57));
    L(f.x, f.y, FLARE_R, '255,236,212', 0.9 * fl); L(f.x, f.y, FLARE_R * 0.5, '255,246,232', 0.75 * fl);
    E(hx, hy, 48, '255,236,200', fl); E(hx, hy, 14, '255,255,250', 1);
    if (I > bi) { bi = I; best = f; }
  }
  if (best) castShadows(lg, w, best.x, best.y, FLARE_R * 0.8, 0.3 * bi, amb, vis, true); // rocks and big bugs throw long shadows
}

/* screen space, after the veil and the grade: hunting enemies hidden by fog, storms or the dark show a pair of glinting eyes,
   so a threat is never invisible. Only aggro units between the clear radius and 640 units; nothing in the tutorial. */
function drawThreatGlints() {
  const w = G.world, p = G.player; if (!w || w.hour == null || G.tut || p.dead || p.dropT > 0) return;
  const k = w.weather, W = k ? WEATHER[k] : null, veil = W ? W.veil * WX.dens : 0, dark = DN.dark || 0;
  const hide = Math.max(veil, dark * 0.6); if (hide < 0.2) return;
  const near = Math.max(W && veil >= dark * 0.6 ? W.clear * (1.25 - 0.25 * WX.dens) * 0.85 : 0, dark > 0.2 ? 240 : 0), FAR = 640;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.globalCompositeOperation = 'lighter';
  for (const a of G.aliens) {
    if (!a.aggro || a.hp <= 0 || a.tut || a.under || a.emerge > 0 || (a.stalk && !stalkerSeen(a))) continue;
    const dd = Math.hypot(a.x - p.x, a.y - p.y); if (dd < near || dd > FAR) continue;
    const ca = Math.cos(a.ang), sa = Math.sin(a.ang), hx = a.x + ca * a.r * 0.9, hy = a.y + sa * a.r * 0.9 - (a.h || 0);
    const sx = VW / 2 + (hx - G.cam.x) * SCALE, sy = VH / 2 + (hy - G.cam.y) * SCALE;
    if (sx < -20 || sy < -20 || sx > VW + 20 || sy > VH + 20) continue;
    const f = hide * clamp((dd - near) / 90, 0, 1) * clamp((FAR - dd) / 140, 0, 1) * (0.8 + 0.2 * Math.sin(G.t * 9 + a.x * 0.1));
    if (f < 0.03) continue;
    const col = a.d && a.d.mach ? '255,64,52' : a.d && a.d.coda ? '120,220,255' : '255,120,40';
    const e = a.r * 0.3 * SCALE, ex = -sa * e, ey = ca * e, R = (5 + a.r * 0.22) * SCALE, r = R * 0.35;
    ctx.globalAlpha = f * 0.9; const halo = lightSprite(col);
    ctx.drawImage(halo, sx + ex - R, sy + ey - R, R * 2, R * 2); ctx.drawImage(halo, sx - ex - R, sy - ey - R, R * 2, R * 2);
    ctx.globalAlpha = f; const core = lightSprite('255,236,210');
    ctx.drawImage(core, sx + ex - r, sy + ey - r, r * 2, r * 2); ctx.drawImage(core, sx - ex - r, sy - ey - r, r * 2, r * 2);
  }
  ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
}

/* screen space: low-graphics night, weather veil, fog banks, driving snow/grit, flare heads. Called after the light map. */
const ENV_P = [];
{ const r = mulberry32(911); for (let i = 0; i < 260; i++) ENV_P.push({ x: r(), y: r(), d: 0.5 + r() * 1.1, s: 0.6 + r() * 1.2, ph: r() * TAU }); }
const FOG_BANKS = [];
{ const r = mulberry32(313); for (let i = 0; i < 9; i++) FOG_BANKS.push({ x: r(), y: r(), s: 0.45 + r() * 0.5, v: 8 + r() * 14, a: 0.6 + r() * 0.4 }); }
const FOG_SPR = {};
function fogSprite(r, g, b) { // FX.cloud tinted (quantised colour so the cache stays small)
  r = (r >> 4) << 4; g = (g >> 4) << 4; b = (b >> 4) << 4;
  const key = r + ',' + g + ',' + b; let s = FOG_SPR[key]; if (s) return s;
  s = fxCanvas(256, 256); const c = s.getContext('2d'); c.drawImage(FX.cloud, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = 'rgb(' + key + ')'; c.fillRect(0, 0, 256, 256);
  return (FOG_SPR[key] = s);
}
function drawEnvOverlay(dt, hi) {
  const w = G.world, p = G.player; if (!w || w.hour == null) return;
  const d = dnState(), k = G.tut ? null : w.weather, dens = WX.dens;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const psx = VW / 2 + (p.x - G.cam.x) * SCALE, psy = VH / 2 + (p.y - G.cam.y) * SCALE, ca = Math.cos(p.ang), sa = Math.sin(p.ang);
  const fl = flareLit(G.cam.x, G.cam.y), air = Math.max(clamp(0.18 + 0.82 * (d.k - 0.12) / 1.2, 0.18, 1), fl * 0.75); // how lit the air is
  if (!hi && d.dark > 0.02) { // low graphics: no light map, so one gradient darkens the night and leaves a pool pushed along the aim
    const a = 0.8 * d.dark * (1 - 0.7 * fl), cx = psx + ca * 110 * SCALE, cy = psy + sa * 110 * SCALE;
    const g = ctx.createRadialGradient(cx, cy, 80 * SCALE, cx, cy, 430 * SCALE);
    g.addColorStop(0, 'rgba(6,10,24,0)'); g.addColorStop(1, 'rgba(6,10,24,' + a.toFixed(3) + ')');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  }
  if (FX.weather && k && dens > 0.03) {
    const W = WEATHER[k], c = W.rgb, cr = (c[0] * air) | 0, cg = (c[1] * air) | 0, cb = (c[2] * air) | 0;
    const A = 0.53 * W.veil * dens, R0 = W.clear * (1.25 - 0.25 * dens) * SCALE, R1 = R0 + (k === 'fog' ? 95 : 130) * SCALE, cx = psx + ca * 50 * SCALE, cy = psy + sa * 50 * SCALE;
    // Cache only the soft veil and banks. Snow streaks and flare heads stay live.
    const scale = FX.lk;
    const width = Math.ceil(VW * scale), height = Math.ceil(VH * scale);
    if (!WX.layer || WX.layer.width !== width || WX.layer.height !== height) {
      WX.layer = fxCanvas(width, height);
      WX.reuse = false;
    }
    if (!WX.reuse || WX.kind !== k || Math.abs(cx - WX.x) + Math.abs(cy - WX.y) > 6) {
      WX.x = cx; WX.y = cy; WX.kind = k; WX.reuse = true;
      const fog = WX.layer.getContext('2d');
      fog.setTransform(scale, 0, 0, scale, 0, 0);
      fog.clearRect(0, 0, VW, VH);
      const g = fog.createRadialGradient(cx, cy, R0 * 0.5, cx, cy, R1), col = 'rgba(' + cr + ',' + cg + ',' + cb + ',';
      g.addColorStop(0, col + (A * 0.06).toFixed(3) + ')'); g.addColorStop(0.55, col + (A * 0.62).toFixed(3) + ')'); g.addColorStop(1, col + A.toFixed(3) + ')');
      fog.fillStyle = g; fog.fillRect(0, 0, VW, VH);
      if (!FX.reducedWeather && FX.cloud && k !== 'blizzard') { // rolling banks drift through, anchored to the ground
        const spr = fogSprite(cr, cg, cb), span = VW * 1.8;
        for (const b of FOG_BANKS) {
          const s = b.s * Math.max(VW, VH), x = ((b.x * span - G.cam.x * SCALE + WX.t * b.v * SCALE * (isStorm(k) ? 6 : 1)) % span + span) % span - s * 0.6, y = ((b.y * VH * 1.6 - G.cam.y * SCALE) % (VH * 1.6) + VH * 1.6) % (VH * 1.6) - s * 0.4;
          fog.globalAlpha = 0.12 * dens * b.a * clamp(Math.hypot(x - psx, y - psy) / (s * 0.55), 0.2, 1); fog.drawImage(spr, x - s * 0.5, y - s * 0.35, s, s * 0.7);
        }
        fog.globalAlpha = 1;
      }
    } else WX.reuse = false;
    ctx.drawImage(WX.layer, 0, 0, VW, VH);
    if (k !== 'fog') { // driving snow or grit along the wind, two depth layers, one stroke each
      const n = Math.round((FX.reducedWeather ? 90 : 260) * dens), wx = Math.cos(WX.ang), wy = Math.sin(WX.ang), spd = k === 'blizzard' ? 520 : 760;
      ctx.lineCap = 'round';
      for (let layer = 0; layer < 2; layer++) {
        ctx.beginPath();
        for (let i = layer; i < n; i += 2) {
          const m = ENV_P[i], dd = m.d * (layer ? 1.6 : 1), L = (k === 'blizzard' ? 9 : 14) * dd * m.s;
          const x = ((m.x * VW + WX.t * wx * spd * dd + Math.sin(WX.t * 2 + m.ph) * 10 - G.cam.x * SCALE * dd) % VW + VW) % VW;
          const y = ((m.y * VH + WX.t * (wy * spd + (k === 'blizzard' ? 120 : 0)) * dd - G.cam.y * SCALE * dd) % VH + VH) % VH;
          ctx.moveTo(x, y); ctx.lineTo(x - wx * L, y - wy * L);
        }
        const pc = k === 'blizzard' ? [240, 246, 255] : [Math.min(255, c[0] + 50), Math.min(255, c[1] + 40), Math.min(255, c[2] + 30)], la = Math.max(air, 0.35);
        ctx.strokeStyle = 'rgb(' + ((pc[0] * la) | 0) + ',' + ((pc[1] * la) | 0) + ',' + ((pc[2] * la) | 0) + ')';
        ctx.lineWidth = (k === 'blizzard' ? 2.2 : 1.3) * (layer ? 1.8 : 1); ctx.globalAlpha = (layer ? 0.5 : 0.75) * Math.min(1, dens * 1.3);
        ctx.stroke();
      }
      ctx.globalAlpha = 1; ctx.lineCap = 'butt';
    }
    if (isStorm(k) && WX.gust > 0.02) { ctx.fillStyle = 'rgba(' + c[0] + ',' + ((c[1] * 0.8) | 0) + ',' + ((c[2] * 0.6) | 0) + ',' + (0.2 * WX.gust * air).toFixed(3) + ')'; ctx.fillRect(0, 0, VW, VH); } // brownout
  }
  if (FLARES.length) { // flare heads shine through fog and darkness; on low the lit pool is a cheap additive disc
    ctx.globalCompositeOperation = 'lighter';
    for (const f of FLARES) {
      const I = flareI(f), x = VW / 2 + (f.x - G.cam.x) * SCALE, y = VH / 2 + (f.y - f.h - G.cam.y) * SCALE;
      if (!hi && I > 0) { const gx = VW / 2 + (f.x - G.cam.x) * SCALE, gy = VH / 2 + (f.y - G.cam.y) * SCALE, R = FLARE_R * SCALE; ctx.globalAlpha = 0.16 * I; ctx.drawImage(lightSprite('255,236,210'), gx - R, gy - R, R * 2, R * 2); }
      if (x < -80 || y < -80 || x > VW + 80 || y > VH + 80) continue;
      if (I <= 0) { ctx.globalAlpha = 0.9; ctx.drawImage(lightSprite('255,210,150'), x - 10, y - 10, 20, 20); continue; }
      const gl = I * (0.85 + 0.15 * Math.sin(G.t * 31 + f.x));
      ctx.globalAlpha = 0.5 * gl * (0.5 + 0.5 * dens + 0.4 * d.dark); const R = 70 * SCALE; ctx.drawImage(lightSprite('255,230,190'), x - R, y - R, R * 2, R * 2);
      ctx.globalAlpha = gl; const r = 9 * SCALE; ctx.drawImage(lightSprite('255,255,245'), x - r, y - r, r * 2, r * 2);
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    for (const f of FLARES) { // the canister and its smoke trail
      const x = VW / 2 + (f.x - G.cam.x) * SCALE, y = VH / 2 + (f.y - f.h - G.cam.y) * SCALE;
      if (x < -80 || y < -200 || x > VW + 80 || y > VH + 80) continue;
      const gr = ctx.createLinearGradient(x, y, x - G.wind.x * 3 * SCALE, y - 130 * SCALE);
      gr.addColorStop(0, 'rgba(200,196,190,.35)'); gr.addColorStop(1, 'rgba(200,196,190,0)');
      ctx.strokeStyle = gr; ctx.lineWidth = 5 * SCALE; ctx.beginPath(); ctx.moveTo(x, y - 4 * SCALE); ctx.lineTo(x - G.wind.x * 3 * SCALE, y - 130 * SCALE); ctx.stroke();
      if (f.t >= FLARE_UP) { ctx.fillStyle = 'rgba(30,32,36,.85)'; ctx.beginPath(); ctx.arc(x, y - 16 * SCALE, 9 * SCALE, Math.PI, 0); ctx.fill(); } // the little parachute
    }
  }
}

/* text for the briefing, intro and HUD */
function envChips(w) {
  if (!w || w.hour == null) return '';
  const T = TOD[w.tod], W = WEATHER[w.weather];
  return '<span class="chip env" data-tip="' + T.desc + '">' + T.icon + ' ' + T.name.toUpperCase() + ' ' + fmtHour(w.hour) + '</span>' +
    (W ? '<span class="chip hz" style="--hz:' + W.col + '" data-tip="' + W.desc + '">' + W.icon + ' ' + W.name.toUpperCase() + '</span>' : '');
}
function envTag(w) { if (!w || w.hour == null) return ''; const W = WEATHER[w.weather]; return ' · ' + TOD[w.tod].icon + ' ' + TOD[w.tod].name + (W ? ' · <b style="color:' + W.col + '">' + W.icon + ' ' + W.name + '</b>' : ''); }
function envIntro() { const w = G.world; if (!w || w.hour == null) return ''; return ' · ' + TOD[w.tod].name.toUpperCase() + (w.weather ? ' · ' + WEATHER[w.weather].name.toUpperCase() : ''); }
function envIconKey() { const t = todAt(envHour()); return t === 'night' ? 'moon' : t === 'day' ? 'sun' : 'dusk'; }
function envCard(card) { // the time-of-day card under the objectives: phase, clock, weather state
  const w = G.world; if (!w || w.hour == null || G.tut) return '';
  const h = envHour(), T = TOD[todAt(h)], k = w.weather, W = WEATHER[k];
  let sub = W ? W.name : '', act = false;
  if (isStorm(k)) { if (WX.on > 0) { sub = W.name + ': ' + Math.ceil(WX.on) + ' s'; act = true; } else if (WX.warned) { sub = 'Storm incoming!'; act = true; } else sub = W.name + ' · calm'; }
  return card('env' + (act ? ' act' : ''), T.name.toUpperCase(), fmtHour(h), sub);
}
/* icons (installed once, after 10-hud has defined ICON / OBJ_ICON) */
function envIcons() {
  if (typeof ICON === 'undefined' || ICON.flare) return;
  ICON.flare = '<path class="h" d="M8 20a16 13 0 0 1 32 0z"/><path d="M9 20h3l11 12h-2zM39 20h-3L25 32h2z"/><path d="M19 30h10v9H19z"/><path class="h" d="M24 40l4 4-4 4-4-4z"/><path d="M5 34l6-2 1 2-6 2zM43 34l-6-2-1 2 6 2z"/>';
  OBJ_ICON.sun = '<path d="M24 13a11 11 0 1 1 0 22 11 11 0 0 1 0-22z"/><path class="h" d="M22 2h4v8h-4zM22 38h4v8h-4zM2 22h8v4H2zM38 22h8v4h-8zM8 11l3-3 6 6-3 3zM34 37l3-3 6 6-3 3zM8 37l6-6 3 3-6 6zM34 11l6-6 3 3-6 6z"/>';
  OBJ_ICON.moon = '<path d="M28 4a20 20 0 1 0 16 30A17 17 0 0 1 28 4z"/><path class="h" d="M38 8l1.5 4 4 1.5-4 1.5-1.5 4-1.5-4-4-1.5 4-1.5z"/>';
  OBJ_ICON.dusk = '<path d="M10 32a14 14 0 0 1 28 0z"/><path d="M2 34h44v4H2z"/><path class="h" d="M22 8h4v8h-4zM6 18l3-3 6 6-3 3zM36 21l6-6 3 3-6 6zM8 42h32v3H8z"/>';
}

/* the illumination flare stratagem: original name and code (no code may be a prefix of another; checked here and in the logic test) */
{
  const FLARE_CALLIN = { id: 'flare', name: 'Lantern Flare', code: 'LUURD', cd: 50, delay: 0.6, kind: 'flare', icon: 'flare', cat: 'supply', tint: '#e0c84a', desc: 'A flare on a parachute lights a wide area for 25 s. Best at night and in fog.' };
  const at = CALLINS.findIndex(c => c.id === 'resupply');
  CALLINS.splice(at < 0 ? CALLINS.length : at + 1, 0, FLARE_CALLIN);
  if (typeof CALLIN_BY_ID !== 'undefined') CALLIN_BY_ID.flare = FLARE_CALLIN;
  for (const c of CALLINS) if (c !== FLARE_CALLIN && (c.code.startsWith(FLARE_CALLIN.code) || FLARE_CALLIN.code.startsWith(c.code))) console.warn('Stratagem code clash:', c.id, 'flare');
}
