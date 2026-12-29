/* 2.5D view: the switch, the camera projection and the shared helpers. Contract: docs/25d.md (read it before changing this file).

   The simulation stays flat: x, y are ground coordinates in world units (y grows "south", toward the bottom of the screen), and
   anything with height adds e.z = height above the local ground. Ground height comes from hAt(x, y) (js/04j-height.js, owned by the
   height thread) when that exists, else 0. The camera is orthographic with a fixed heading, pitched V25.PITCH degrees above the
   horizon, so on screen:
       screen x = VW/2 + shakeX + (x - cam.x) * SCALE
       screen y = VH/2 + shakeY + ((y - cam.y) * KY - (Z - cam.z) * KZ) * SCALE
   where Z = v25Z(e) = hAt(e.x, e.y) + e.z, cam.z = G.cam.z (the camera follows the ground under the soldier, 0 on flat maps), KY = sin(pitch), KZ = cos(pitch)
   With the switch off KY = 1 and KZ = 0, which is exactly the old top-down camera, so every helper here can be called
   unconditionally: off, it reduces to the old maths.

   Switch: 2.5D is the game's normal view. Graphics -> View -> Top-down turns it off (kept per device in localStorage['liberty.camera'], applied on
   reload); ?view=top or ?view=25d in the address wins over that. The preview's old key, 'liberty.view', is ignored: a 'top' in it only meant leaving
   the unfinished preview, so everyone starts in 2.5D once. Read it through V25.on or is25d(); never cache KY/KZ before boot finishes (they are fixed after load). */
const V25 = (() => {
  const want = (() => {
    try {
      const q = new URLSearchParams(location.search).get('view');
      if (q === '25d' || q === 'top') return q;
      return localStorage.getItem('liberty.camera') === 'top' ? 'top' : '25d';
    } catch (e) { return '25d'; }
  })();
  const on = want === '25d', PITCH = 55, r = PITCH * Math.PI / 180;
  return {
    on, want, PITCH,
    KY: on ? Math.sin(r) : 1,     // ground y is foreshortened by this
    KZ: on ? Math.cos(r) : 0,     // one unit of height moves a point this far up the screen (in world units before SCALE)
    AIM_Z: 12,                    // height the mouse picks at: about the middle of a bug's body and the soldier's gun (see screenToWorld)
    SUN: (() => { const v = [-0.5, 0.3, 0.81], l = Math.hypot(...v); return v.map(c => c / l); })(), // the 2.5D sun (x east, y south, z up): same as CAM25.SUN in tools/bake/lib25d.js
    TALL: 220,                    // the tallest thing (in world units of height) any draw may reach; culling keeps this much room below the view
    // fading tall objects the player stands behind (V25.fade)
    FADE_A: 0.35, FADE_IN: 0.18
  };
})();
function is25d() { return V25.on; }

/* ground height under a point: the height thread's heightfield when it is loaded, else flat */
function groundZ(x, y) { return V25.on && typeof hAt === 'function' ? hAt(x, y) : 0; }
/* What the planet's ground looks like when it is thrown about in 2.5D (blasts, landings, engine wash, the Diapason): colours from the biome palette.
   null on ash (and with the switch off): there every effect keeps the colours it was tuned with. Frost: wind-blown snow; hive: damp earth.
   dust = what hangs in the air, clod = lumps, lift = how much paler thrown dirt is than on ash, steam = how much of it mixes into the smoke of a blast, glare = flashes and blast light (snow throws back far more
   of it), heat = glow left in torn or scorched ground, hot = loose dirt may glow */
const EARTH25 = { pal: null, dust: [0, 0, 0], clod: [0, 0, 0], clodS: '', lift: 1, steam: 0, glare: 1, heat: 1 };
function earth25() {
  const pal = V25.on && typeof G !== 'undefined' && G.world && G.world.pal, E = EARTH25; if (!pal || !pal.rim || pal.deco === 'ash') return null;
  if (E.pal !== pal) { E.pal = pal; const frost = pal.deco === 'frost', q = parseInt(pal.rim.slice(1), 16), d = parseInt((frost ? pal.rockTop : pal.dirt).slice(1), 16);
    for (let i = 0; i < 3; i++) { const s = 16 - i * 8, r = q >> s & 255, c = d >> s & 255; E.dust[i] = Math.round(frost ? r + 52 : r * 0.8 + 38); E.clod[i] = Math.round(frost ? c + 14 : c * 1.15 + 6); }
    E.clodS = 'rgb(' + E.clod + ')'; E.lift = frost ? 1.9 : 0.8; E.steam = frost ? 0.42 : 0.1; E.glare = frost ? 0.22 : 0.7; E.heat = frost ? 0.25 : 0.6; }
  return E;
}
function v25Z(e) { return groundZ(e.x, e.y) + (e.z || 0); } // absolute height of a thing: what v25Up, v25Lift, w2sy and v25Sprite take
function camZ() { return G.cam.z || 0; }
function camPY() { return G.cam.y * V25.KY - camZ() * V25.KZ; } // the camera's own projected y: how far the ground has scrolled on screen (cloud shadows, motes)

/* world -> screen (CSS pixels, before the DPR transform). z = absolute height (groundZ + e.z). sx/sy = this frame's shake offset;
   leave them out for a steady point (HUD markers do). */
function w2sx(x, sx) { return VW / 2 + (sx || 0) + (x - G.cam.x) * SCALE; }
function w2sy(y, z, sy) { return VH / 2 + (sy || 0) + ((y - G.cam.y) * V25.KY - ((z || 0) - camZ()) * V25.KZ) * SCALE; }

/* screen -> ground point at height z (default 0). Returns a shared object: copy x, y out before the next call. */
const V25_PT = { x: 0, y: 0 };
function s2wAt(sx, sy, z) {
  V25_PT.x = (sx - VW / 2) / SCALE + G.cam.x;
  V25_PT.y = ((sy - VH / 2) / SCALE + ((z || 0) - camZ()) * V25.KZ) / V25.KY + G.cam.y;
  return V25_PT;
}
/* screen -> the point on the terrain under the cursor (walks the view ray down onto groundZ; a few fixed-point steps are plenty on
   gentle slopes, cliffs settle on the near face). Adds lift (height above that ground, e.g. V25.AIM_Z) before solving. */
function s2wGround(sx, sy, lift) {
  lift = lift || 0;
  let z = lift + groundZ(G.cam.x, G.cam.y); s2wAt(sx, sy, z); // not camZ(): the director lifts the camera off the ground
  if (!V25.on || typeof hAt !== 'function') return V25_PT;
  for (let i = 0; i < 5; i++) { const nz = hAt(V25_PT.x, V25_PT.y) + lift; if (Math.abs(nz - z) < 0.25) break; z = nz; s2wAt(sx, sy, z); }
  return V25_PT;
}

/* The world transform on any 2D (or GLX) context: what draw() uses for the main canvas, and the light and glow maps use at their
   own resolution k (buffer pixels per CSS pixel). ox, oy = shake offset in CSS pixels. After this, drawing at (x, y) lands on the
   ground point (x, y, z = 0); use V25.up for anything with height. */
function worldXf(g, k, ox, oy) {
  const S = SCALE * k, KY = V25.KY;
  g.setTransform(S, 0, 0, S * KY, (VW / 2 + (ox || 0) - G.cam.x * SCALE) * k, (VH / 2 + (oy || 0) + (camZ() * V25.KZ - G.cam.y * KY) * SCALE) * k);
}
/* Same, applied on top of the context's current transform (draw() works inside ctx.save() with DPR already set). */
function worldMul(g, ox, oy) {
  g.translate(VW / 2 + (ox || 0), VH / 2 + (oy || 0) + camZ() * V25.KZ * SCALE); g.scale(SCALE, SCALE * V25.KY); g.translate(-G.cam.x, -G.cam.y);
}

/* Inside the world transform: move to ground point (x, y) at height z and undo the ground foreshortening, so a sprite drawn next is
   upright (a billboard facing the camera) at world-unit size, with local +y pointing down the screen. Wrap in save()/restore().
   Off: just a translate, so the old top-down drawing is untouched. */
function v25Up(g, x, y, z) {
  if (!V25.on) { g.translate(x, y); return; }
  g.translate(x, y - (z || 0) * V25.KZ / V25.KY); g.scale(1, 1 / V25.KY);
}
/* World-y offset that lifts a point drawn inside the world transform by height z (for lines, rings and particles drawn flat). */
function v25Lift(z) { return V25.on ? -z * V25.KZ / V25.KY : 0; }
/* The same for something lying on the ground at (x, y): rings, danger circles and light pools drawn flat on a plateau or in a trench. */
function v25Flat(x, y) { return V25.on ? v25Lift(groundZ(x, y)) : 0; }

/* Depth sort key for upright things: nearer the camera = larger y = drawn later. Height only breaks ties (a flyer over a bug at the
   same ground y draws on top). Flat ground things (decals, scorch, puddles) are not sorted: they draw before every upright thing. */
function v25Key(y, z) { return y + (z || 0) * 0.001; }

/* Fade for a tall object (rock, wreck, structure, titan) that hides the player: returns the alpha to draw it at (1 = solid).
   x, y = its foot (ground point), r = its footprint radius, h = its height. The player is "behind" it when he is farther from the camera
   (smaller y) and his screen position falls inside the object's screen box. Keeps a per-object eased value in o.fa (any object). */
function v25Fade(o, x, y, r, h, dt) {
  let want = 1;
  if (V25.on && G.player && !G.player.dead) {
    const p = G.player, dy = y - p.y;
    if (dy > 0 && dy < r + h * V25.KZ / V25.KY + 24 && Math.abs(p.x - x) < r + 10) want = V25.FADE_A;
  }
  const a = o.fa === undefined ? 1 : o.fa, k = Math.min(1, (dt || 0.016) / V25.FADE_IN);
  return (o.fa = a + (want - a) * k);
}

/* Culling margins: a visible rectangle in ground coordinates, padded below by the tallest thing so tall objects whose feet are just
   off the bottom still draw. draw() uses this for viewTop/viewBottom. */
function v25ViewY(hh) { return hh / V25.KY; }

/* Depth-sorted draw queue for upright things (units, rocks, structures, vehicles). Only used while V25.on: top-down keeps the old
   fixed layer order. add(key, fn, a, b) calls fn(a, b) at flush time in key order (v25Key: ground y, then height); fn draws inside
   the world transform, so it calls v25Up itself. No allocation per frame: fixed parallel arrays that grow once. draw() (09-render)
   flushes it after the soldier, before flyers and air effects, which always draw on top. */
const V25Q = { n: 0, key: [], fn: [], a: [], b: [], idx: [],
  add(key, fn, a, b) { const i = this.n++; this.key[i] = key; this.fn[i] = fn; this.a[i] = a; this.b[i] = b; this.idx[i] = i; },
  // fn must not add() while flushing.
  flush() {
    const n = this.n; if (!n) return;
    const K = this.key, I = this.idx; I.length = n;
    I.sort((p, q) => K[p] - K[q] || p - q); // stable: equal keys keep submit order
    for (let j = 0; j < n; j++) { const i = I[j]; ctx.textAlign = 'center'; ctx.font = '700 11px "Barlow Condensed", sans-serif'; this.fn[i](this.a[i], this.b[i]); this.a[i] = this.b[i] = null; }
    this.n = 0;
  }
};
function v25Flush() { V25Q.flush(); }
/* fn(e, b) for an upright thing e standing at e.x, e.y: now when top-down, through the depth queue in 2.5D */
function v25Put(fn, e, b) { if (V25.on) V25Q.add(v25Key(e.y, e.z), fn, e, b); else fn(e, b); }

/* Draw one cell of a 2.5D atlas (docs/25d.md "Sprites") upright at ground point (x, y), height z, inside the world transform.
   cell = [cx, cy, cw, ch, ax, ay] in image pixels (ax, ay = the ground point inside the cell), ppu = sprite px per world unit,
   k = extra scale (1 = baked size). Works top-down too (drawn unsquashed at the point), so a 2.5D atlas never needs a second path. */
function v25Sprite(g, im, cell, ppu, x, y, z, k) {
  const s = (k || 1) / ppu;
  g.save(); v25Up(g, x, y, z);
  g.drawImage(im, cell[0], cell[1], cell[2], cell[3], -cell[4] * s, -cell[5] * s, cell[2] * s, cell[3] * s);
  g.restore();
}

/* A circle on the ground in screen space (markers drawn after the lighting): an ellipse in 2.5D. Same arguments as ctx.arc. */
function groundArc(g, x, y, r, a0, a1, ccw) { if (V25.on) g.ellipse(x, y, r, r * V25.KY, 0, a0, a1, !!ccw); else g.arc(x, y, r, a0, a1, !!ccw); }
/* world y of the top edge of the view (for beams that reach the sky), with room to spare */
function viewTopY(pad) { return G.cam.y - VH / 2 / SCALE / V25.KY - (V25.on ? camZ() * V25.KZ / V25.KY : 0) - pad; }
/* how high a shot flies: its own absolute height b.az when the map has heights (04l-shots25), else gun height coming down from the muzzle (07p-soldier25). Returns the world-y offset to draw it with. */
function v25Shot(b) { return V25.on ? v25Lift(pl25ShotAbs(b)) : 0; }
/* Text drawn in the squashed world frame would come out flattened: stand it up. Installed on the game's context in 2.5D only.
   While draw() paints the world (V25T.on) labels wait in V25T.q and v25TextFlush() writes them after the light map: at night
   the light map would darken a prompt until nobody can read it. */
const V25T = { on: false, n: 0, q: [] };
function v25TextFlush() {
  const T = V25T; T.on = false; if (!T.n) return;
  ctx.save();
  for (let i = 0; i < T.n; i++) { const o = T.q[i];
    ctx.setTransform(o.a, 0, 0, o.a, o.e, o.f); ctx.globalAlpha = o.al; ctx.font = o.font; ctx.textAlign = o.ta; ctx.textBaseline = o.tb;
    if (o.st) { ctx.strokeStyle = o.col; ctx.lineWidth = o.lw; ctx.lineJoin = 'round'; ctx.strokeText(o.s, 0, 0); } else {
      if (!i || !T.q[i - 1].st || T.q[i - 1].s !== o.s) { ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.strokeText(o.s, 0, 0); } // yellow on sunlit sand needs an edge
      ctx.fillStyle = o.col; ctx.fillText(o.s, 0, 0); } }
  ctx.restore(); T.n = 0;
}
function v25Text(g) {
  if (!V25.on) return;
  for (const m of ['fillText', 'strokeText']) {
    const raw = g[m];
    g[m] = function (s, x, y, w) {
      const t = this.getTransform();
      if (Math.abs(t.b) > 1e-6 || Math.abs(t.c) > 1e-6 || Math.abs(t.d / t.a - V25.KY) > 1e-3) return w === undefined ? raw.call(this, s, x, y) : raw.call(this, s, x, y, w);
      if (V25T.on && w === undefined) { const T = V25T, o = T.q[T.n] || (T.q[T.n] = {}), st = m === 'strokeText'; T.n++;
        o.s = s; o.a = t.a; o.e = t.a * x + t.e; o.f = t.d * y + t.f; o.al = this.globalAlpha; o.font = this.font; o.ta = this.textAlign; o.tb = this.textBaseline; o.st = st; o.col = st ? this.strokeStyle : this.fillStyle; o.lw = this.lineWidth; return; }
      this.save(); this.translate(x, y); this.scale(1, 1 / V25.KY);
      if (w === undefined) raw.call(this, s, 0, 0); else raw.call(this, s, 0, 0, w);
      this.restore();
    };
  }
}
