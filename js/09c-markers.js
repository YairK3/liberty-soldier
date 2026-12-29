/* Where to go: edge markers, on-screen plates, the compass, world labels and prompts, the boss bar. Screen space only, nothing here changes play.

   MRK     every target as one record that lives as long as the target does (navRefresh, 10 times a second), so markers glide instead of popping.
           tier 3 = in progress, 2 = main objective (and the way out, your ping), 1 = required or yours (nests, beacons, dropped gear), 0 = optional, -1 = compass only.
           MRK.prim = the one place to go now (navPick). It gets the large marker with name and distance; the rest are small discs, merged by kind
           when they crowd ("3 NESTS"). Optional ones stay on the compass until they are near or new.
   place   a marker sits where the line from the soldier to the target's projected point (ground height included) leaves the free part of the screen:
           the HUD panels, compass and messages (navRects) are walls to that line. A target in view gets no edge marker; the primary one gets a plate
           over it, others only when something hides them (navHidden: rocks, cliffs, darkness, fog).
   motion  the drawn point is the exact point plus an offset (t.ox, t.oy) that soaks up every jump and fades out.
   WL      wLabel(text, x, y, colour, fraction): a label or [E] prompt over a thing, called from the world drawing at world-frame coordinates.
           Collected and drawn after the lighting, so night, fog and the ground colour never swallow it.
   bossBar the colossus health bar under the compass (called by coloMarks). */
const MRK = { list: [], src: [], n: 0, w: null, at: 0, next: 0, prim: null, rects: [], rectAt: 0, boxes: [], nb: 0, cmp: [], boss: false, calm: false, k: 1, top: 60, ph: '' };
const NAV_H = { uplink: 130, gen: 130, circuit: 130, shelter: 110, evacpad: 50, heart: 150, tower: 150, roost: 200, nest: 70, camp: 60, radar: 180, colo: 120, cell: 40, extract: 50, term: 50, out: 90 }; // how tall it stands in 2.5D
const NAV_ONE = { nest: 'NEST', fab: 'FAB', uplink: 'UPLINK', cell: 'CORE', circuit: 'FUSE', out: 'SITE', sample: 'SAMPLES', gear: 'GEAR', tag: 'TARGET' };
const navFont = (w, px) => w + ' ' + px + 'px "Barlow Condensed", sans-serif';
const navK = () => (typeof hudK === 'function' ? hudK() || 1 : 1) * (VH < 620 ? 0.88 : 1);
const NAV_W = new Map();
function navWidth(txt, font) { // measured once per text
  const key = font + txt; let w = NAV_W.get(key);
  if (w === undefined) { if (NAV_W.size > 600) NAV_W.clear(); ctx.font = font; w = ctx.measureText(txt).width; NAV_W.set(key, w); }
  return w;
}

/* ---------- glyph discs: the objective icons as small round badges, drawn once each ---------- */
const NAV_ART = new Map();
function navIcon(key) {
  if (key === 'wp') return '<path d="M24 4l16 20-16 20L8 24z"/><path class="h" d="M24 15l7 9-7 9-7-9z"/>';
  if (key === 'tag') return '<path d="M4 4h14v5H9v9H4zM44 4H30v5h9v9h5zM4 44h14v-5H9v-9H4zM44 44H30v-5h9v-9h5z"/><path class="h" d="M24 17a7 7 0 1 1 0 14 7 7 0 0 1 0-14z"/>';
  if (key === 'gear') return '<path d="M12 12h24v32H12z"/><path d="M18 4h12v8h-4V8h-4v4h-4z"/><path class="h" d="M17 22h14v4H17zM17 31h14v4H17z"/>';
  return OBJ_ICON[key] || (typeof ICON !== 'undefined' && ICON[key]) || OBJ_ICON.order;
}
function navDisc(key, col, r, solid) { // a badge of radius r (CSS px); null while its glyph decodes
  const id = key + col + r + (solid ? 's' : ''), hit = NAV_ART.get(id); if (hit) return hit.ok ? hit.cv : null;
  if (NAV_ART.size > 160) NAV_ART.clear();
  const q = { ok: false, cv: null }, im = new Image(), s = Math.min(2, DPR || 1) * 1.5; NAV_ART.set(id, q);
  im.onload = () => {
    const cv = q.cv = document.createElement('canvas'), R = r + 2; cv.width = cv.height = Math.ceil(R * 2 * s);
    const g = cv.getContext('2d'), i = r * 1.24; g.scale(s, s); g.translate(R, R);
    g.fillStyle = 'rgba(10,14,20,.9)'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 3.4; g.beginPath(); g.arc(0, 0, r - 0.6, 0, TAU); g.stroke();
    g.strokeStyle = col; g.lineWidth = solid ? 2.2 : 1.4; g.stroke();
    g.drawImage(im, -i / 2, -i / 2, i, i); q.ok = true;
  };
  im.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 48 48" fill="' + col + '"><style>.h{fill:#f3e6c8}</style>' + navIcon(key) + '</svg>');
  return null;
}
function navArt(key, col, r, solid, x, y) {
  const cv = navDisc(key, col, r, solid);
  if (cv) ctx.drawImage(cv, x - r - 2, y - r - 2, r * 2 + 4, r * 2 + 4);
  else { ctx.fillStyle = 'rgba(10,14,20,.9)'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r * 0.4, 0, TAU); ctx.fill(); }
}

/* ---------- the targets ---------- */
function navAdd(kind, icon, x, y, col, name, tier, prog) {
  const q = MRK.src[MRK.n] || (MRK.src[MRK.n] = {}); MRK.n++;
  q.kind = kind; q.icon = icon; q.x = x; q.y = y; q.col = col; q.name = name; q.tier = tier; q.prog = prog; q.used = false;
}
const NAV_KIND = { gen: 'relay', cell: 'relay', alpha: 'cantor', ping: 'cantor', shelter: 'evac', evacpad: 'evac', heart: 'heart', charge: 'sunder', radar: 'poimast', camp: 'camp', eggs: 'eggs', post: 'post', roost: 'roost', colo: 'colo', circuit: 'relay', wp: 'wp', tag: 'tag' };
const NAV_BUSY = { charge: 1, wp: 1 };
function navGather() {
  const w = G.world, obj = G.phase === 'obj', c = carrying(); MRK.n = 0;
  if (obj) {
    for (const t of w.terminals) if (!t.done) navAdd('uplink', 'uplink', t.x, t.y, '#4fc3ff', 'UPLINK ' + t.label, t.unlocked ? 3 : 2, t.unlocked ? t.progress : -1);
    for (const n of w.nests) if (!n.dead) navAdd('nest', n.fab ? 'fab' : n.spire ? 'spire' : 'nest', n.x, n.y, '#ff9a3a', nestTag(), w.main === 'blitz' ? 2 : nestsToGo() ? 1 : 0, -1);
  }
  const pad = w.extract, box = w.blackbox && w.blackbox.carried, board = G.shuttle && G.shuttle.state === 'wait' && !G.shuttle.shut, call = G.extractT < 0 && !G.shuttle;
  if (obj) navAdd('extract', 'extract', pad.x, pad.y, '#ffd23c', box ? 'DELIVER BLACK BOX' : 'EXTRACTION', box ? 3 : -1, -1);
  else navAdd('extract', 'extract', call ? pad.term.x : board ? pad.x - 79 : pad.x, call ? pad.term.y : pad.y, '#ffd23c', board ? 'BOARD THE HERON' : call ? 'CALL EXTRACTION' : d2(pad.x, pad.y, G.player.x, G.player.y) > 170 * 170 ? 'RETURN TO THE PAD' : 'HOLD THE PAD', 3, -1);
  for (const b of G.beacons) if (b.landed) navAdd('beacon', b.c.icon, b.x, b.y, 'rgb(' + catRgb(b.c) + ')', '', 1, -1);
  if (w.tower && !w.tower.dead) navAdd('tower', 'tower', w.tower.x, w.tower.y, '#ff7a4a', 'SPORE TOWER', 0, -1);
  if (w.blackbox && !w.blackbox.delivered && !w.blackbox.carried) navAdd('box', 'blackbox', w.blackbox.x, w.blackbox.y, '#ffd23c', 'BLACK BOX', w.blackbox.dropped ? 1 : 0, -1);
  for (const q of objPoints()) {
    const k = q[5]; let tier = k === 'wp' ? 2 : k === 'tag' ? 1 : q[4] > 2 || NAV_BUSY[k] ? 3 : q[4] > 1 ? 2 : 0, prog = -1, name = q[3];
    if (k === 'gen') { name += ' ' + w.gen.cells + '/3'; if (c && w.cells.includes(c)) tier = 3; else if (tier < 3 && w.cells.some(q => !q.delivered)) tier = 1; } // no core in hand: a core first
    else if (k === 'cell' && c) tier = 1;
    else if (k === 'camp' && w.camp.st === 'on') { tier = 3; prog = clamp(w.camp.kills / w.camp.need, 0, 1); }
    else if (k === 'circuit' && w.sabotage.active) prog = w.sabotage.hub.progress;
    else if (k === 'shelter' && w.evac.waiting) tier = 3;
    navAdd(k, k === 'colo' ? navColoIcon(name) : NAV_KIND[k] || (k === 'out' && q[6]) || 'order', q[0], q[1], q[2], name, tier, prog);
  }
  for (const q of w.pois || []) if (q.found && !q.done && q.k !== 'mast') { const mine = q.k === 'battery' && c && c.shell; navAdd('poi', 'poi' + (q.k === 'battery' ? 'bat' : q.k), q.x, q.y, POI_DEF[q.k].col, mine ? 'LOAD THE GUN' : POI_DEF[q.k].name.toUpperCase(), mine ? 3 : 0, -1); }
  for (const s of w.sites || []) if (s.found && !s.done) navAdd('poi', 'site_' + s.k, s.x, s.y, SITE_DEF[s.k].col, SITE_DEF[s.k].name.toUpperCase(), 0, -1);
  for (const sd of G.sampleDrops) navAdd('sample', 'samples', sd.x, sd.y, '#7dff8a', 'YOUR SAMPLES', 1, -1);
  for (const pod of G.pods) if (pod.recovery) navAdd('gear', 'gear', pod.x, pod.y, '#8fdcff', 'YOUR GEAR', 1, -1);
}
function navColoIcon(name) { const own = coloIconKey(); for (const B of G.colossi || []) if (B.d.name.toUpperCase() === name) return B.kind; return own; }
function navRefresh(now) {
  const w = G.world, L = MRK.list, p = G.player;
  if (MRK.w !== w) { MRK.w = w; L.length = 0; MRK.prim = null; MRK.t0 = now; MRK.ph = G.phase; }
  navGather();
  for (const t of L) { // the same thing as last time: same kind, nearest
    let best = null, bd = t.kind === 'tag' || t.kind === 'alpha' || t.kind === 'colo' || t.kind === 'extract' ? 1e9 : 300 * 300;
    for (let i = 0; i < MRK.n; i++) { const q = MRK.src[i]; if (q.used || q.kind !== t.kind) continue; const d = d2(q.x, q.y, t.x, t.y); if (d < bd) { bd = d; best = q; } }
    t.live = !!best; if (best) { best.used = true; navTake(t, best); }
  }
  for (let i = 0; i < MRK.n; i++) { const q = MRK.src[i]; if (q.used) continue; const t = { x: q.x, y: q.y, a: 0, ox: 0, oy: 0, px: 0, py: 0, on: false, sx: 0, sy: 0, mode: 0, hid: false, side: 1, la: 0, born: now - MRK.t0 < 1500 ? -1e9 : now, dist: 0, lead: null, count: 1 }; navTake(t, q); t.gz = groundZ(q.x, q.y); t.live = true; L.push(t); }
  for (let i = L.length - 1; i >= 0; i--) if (!L[i].live && L[i].a <= 0.02) L.splice(i, 1);
  for (const t of L) { t.dist = Math.hypot(t.x - p.x, t.y - p.y); t.gz = groundZ(t.tx, t.ty); if (t.mode === 2) t.hid = navHidden(t); }
  MRK.prim = navPick(L, MRK.prim);
}
function navTake(t, q) { t.kind = q.kind; t.icon = q.icon; t.tx = q.x; t.ty = q.y; t.col = q.col; t.name = q.name; t.tier = q.tier; t.prog = q.prog; }
/* the one place to go: your ping, then what is in progress, then the nearest main objective, then the nearest nest. Ties go to the one already shown, so it
   doesn't flip while you walk between two. */
function navPick(L, cur) {
  let best = null, bs = 1e9;
  for (const t of L) {
    if (!t.live || t.tier < 1 || t.kind === 'beacon' || t.kind === 'tag' || t.kind === 'sample' || t.kind === 'gear' || t.kind === 'box') continue;
    const s = (t.kind === 'wp' ? 0 : t.kind === 'charge' ? 0.5 : t.tier > 2 ? 1 : t.tier > 1 ? 2 : 3) * 1e6 + (t === cur ? t.dist * 0.85 - 60 : t.dist);
    if (s < bs) { bs = s; best = t; }
  }
  return best;
}
/* does something stand between the camera and the thing? (2.5D: rocks and rising ground south of it; both views: night and fog) */
function navHidden(t) {
  const w = G.world, H = (NAV_H[t.kind] || 40) * 0.5;
  if (typeof DN !== 'undefined' && DN.dark > 0.55 && t.dist > 260) return true;
  if (w.weather && typeof WEATHER !== 'undefined' && WEATHER[w.weather] && WX.dens > 0.5 && t.dist > (WEATHER[w.weather].clear || 1e9) * 1.25) return true;
  if (!V25.on) return false;
  const zt = groundZ(t.tx, t.ty) + H, up = V25.KY / V25.KZ;
  for (let s = 24; s < 260; s += 24) if (groundZ(t.tx, t.ty + s) > zt + s * up) return true;
  for (const rk of w.rocks) {
    const dy = rk.y - t.ty; if (dy < 10 || dy > 420 || Math.abs(rk.x - t.tx) > rk.r * 0.85) continue;
    if (groundZ(rk.x, rk.y) + navRockH(w, rk) > zt + dy * up) return true;
  }
  return false;
}
function navRockH(w, rk) {
  if (rk.navH !== undefined) return rk.navH;
  if (typeof t25Ready !== 'function' || !t25Ready(w)) return rk.r * 1.4;
  const v = t25Skin(w, rk), c = v && T25S[v.n] && T25S[v.n].v[v.i]; return rk.navH = c ? c[3] * v.k : rk.r * 1.4;
}

/* ---------- where a marker goes ---------- */
const NAV_PANELS = ['strat', 'wpn', 'mini', 'mission', 'objectives', 'compass', 'threatNote', 'center', 'banner', 'msg', 'tut', 'term'];
function navRects(now) { // the HUD panels as walls, read a few times a second
  const R = MRK.rects; if (now < MRK.rectAt) return R; MRK.rectAt = now + 200; R.length = 0; MRK.top = 12;
  R.push({ left: VW / 2 - 97, right: VW / 2 + 97, top: VH - 37, bottom: VH + 50 }); // the stealth meter (04i, canvas)
  for (const id of NAV_PANELS) {
    const el = $(id), r = el && el.getBoundingClientRect(); if (!r || r.width < 4 || r.height < 4 || r.top > VH || r.left > VW) continue;
    if (id === 'compass') { MRK.top = r.bottom; R.push({ left: r.left, right: r.right, top: -50, bottom: r.bottom + (MRK.boss ? 48 : 34), mid: 1 }); } // with room for the alert line or the boss bar
    else if (id === 'msg' || id === 'center' || id === 'banner') R.push({ left: VW / 2 - Math.min(r.width / 2, 235), right: VW / 2 + Math.min(r.width / 2, 235), top: -50, bottom: r.bottom, mid: 1 });
    else R.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
  }
  return R;
}
const NAV_AT = { x: 0, y: 0, in: false, h: false }; // h = it sits on a horizontal edge (slides sideways)
function navPlace(ox, oy, x, y, pad) { // follow the line from (ox, oy) to (x, y) until the frame or a panel stops it
  const A = NAV_AT, dx = x - ox, dy = y - oy; let t = 1; A.h = false;
  const side = (lim, o, d, h) => { if (!d) return; const k = (lim - o) / d; if (k > 0 && k < t) { t = k; A.h = h; } };
  side(dx > 0 ? VW - pad : pad, ox, dx, false); side(dy > 0 ? VH - pad : pad, oy, dy, true);
  for (const r of MRK.rects) { // enters the panel (grown by pad) at k
    const l = r.left - pad, R = r.right + pad, tp = r.top - pad, b = r.bottom + pad; if (ox > l && ox < R && oy > tp && oy < b) continue;
    const kx0 = dx ? ((dx > 0 ? l : R) - ox) / dx : (ox > l && ox < R ? -1e9 : 1e9), kx1 = dx ? ((dx > 0 ? R : l) - ox) / dx : 1e9, ky0 = dy ? ((dy > 0 ? tp : b) - oy) / dy : (oy > tp && oy < b ? -1e9 : 1e9), ky1 = dy ? ((dy > 0 ? b : tp) - oy) / dy : 1e9;
    const k0 = Math.max(kx0, ky0), k1 = Math.min(kx1, ky1); if (k0 <= k1 && k0 >= 0 && k0 < t) { t = k0; A.h = ky0 > kx0; }
  }
  A.in = t >= 1; A.x = ox + dx * t; A.y = oy + dy * t; return A;
}
function navHit(l, t, r, b) { // index of a placed box it touches, -1 if free
  for (let i = 0; i < MRK.nb; i++) { const q = MRK.boxes[i]; if (l < q[2] && r > q[0] && t < q[3] && b > q[1]) return i; }
  return -1;
}
function navBox(l, t, r, b) { const q = MRK.boxes[MRK.nb] || (MRK.boxes[MRK.nb] = [0, 0, 0, 0]); MRK.nb++; q[0] = l; q[1] = t; q[2] = r; q[3] = b; }
function navWalled(l, t, r, b) { if (l < 6 || r > VW - 6 || t < 6 || b > VH - 6) return true; for (const q of MRK.rects) if (l < q.right && r > q.left && t < q.bottom && b > q.top) return true; return false; }

/* ---------- drawing the markers ---------- */
const navDist = d => Math.round(d / 10) + ' m';
const NAV_ORDER = (a, b) => (b === MRK.prim) - (a === MRK.prim) || b.tier - a.tier || a.dist - b.dist;
function drawMarkers() {
  const p = G.player, now = performance.now(), dt = clamp((now - MRK.at) / 1000, 0, 0.1), L = MRK.list, k = MRK.k = navK(); MRK.at = now;
  if (now >= MRK.next || MRK.w !== G.world || MRK.ph !== G.phase) { MRK.next = now + 100; MRK.ph = G.phase; navRefresh(now); }
  navRects(now); MRK.nb = 0; MRK.calm = typeof matchMedia === 'function' && MRK.rmq ? MRK.rmq.matches : false;
  ctx.save(); ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
  drawWorldLabels(dt, k);
  const ease = 1 - Math.exp(-dt * 7), soak = Math.exp(-dt * (MRK.calm ? 40 : 9));
  const ox = clamp(w2sx(p.x), VW * 0.3, VW * 0.7), oy = clamp(w2sy(p.y, v25Z(p)), VH * 0.36, VH * 0.68);
  L.sort(NAV_ORDER);
  let nestDist = false;
  for (const t of L) {
    const jump = Math.abs(t.tx - t.x) + Math.abs(t.ty - t.y) > 400, s = jump ? 1 : 1 - Math.exp(-dt * 12); t.x += (t.tx - t.x) * s; t.y += (t.ty - t.y) * s;
    const prim = t === MRK.prim, R = Math.round((prim ? 17 : t.tier > 0 ? 12 : 10) * k), H = NAV_H[t.kind] || 40, x = w2sx(t.x), y = w2sy(t.y, t.gz + H * 0.45);
    const A = navPlace(ox, oy, x, y, t.mode === 2 ? 26 * k : R + 14 * k); let show = t.live && t.tier >= 0, want = 1, mode = A.in ? 2 : 1, mx = A.x, my = A.y, txt = '', name = '', horiz = A.h;
    t.lead = null; t.cnt0 = t.count; t.count = 1; // cnt0: how many it stood for last frame
    if (mode === 2) {
      if (prim) { // a plate over it, unless its own label or picture already says so
        my = V25.on ? w2sy(t.y, t.gz + H) - 26 * k : y - 52 * k; mx = x;
        show = show && t.kind !== 'wp' && t.kind !== 'colo' && t.kind !== 'alpha' && t.kind !== 'charge' && (t.prog >= 0 || t.dist > (t.kind === 'nest' ? 380 : 170)) && !wlNear(x, y, 130 * k);
        name = t.name; txt = t.prog >= 0 ? Math.floor(t.prog * 100) + '%' : navDist(t.dist);
      } else { show = show && t.hid && t.kind !== 'tag' && t.kind !== 'beacon' && t.dist > 120 && t.dist < 1400 && !wlNear(x, y, 90 * k); my = y; if (t.tier > 0) txt = navDist(t.dist); want = 0.8; }
    } else {
      if (t.tier === 0 && !prim) { const fresh = now - t.born < 5000; show = show && (t.dist < 700 || fresh); want = 0.72; if (fresh) { name = t.name; txt = navDist(t.dist); } }
      else if (prim) { show = show && (t.prog >= 0 || t.dist > 70) && !(x > 0 && x < VW && y > 0 && y < VH && wlNear(x, y, 150 * k)); name = t.name; txt = t.prog >= 0 ? Math.floor(t.prog * 100) + '%' : navDist(t.dist); }
      else { want = 0.92; if (t.kind === 'sample' || t.kind === 'gear') name = t.name; if (t.kind !== 'beacon' && !(t.kind === 'nest' && nestDist)) txt = navDist(t.dist); if (show && t.kind === 'nest') nestDist = true; }
      if (show && !prim) for (const q of L) { if (q === t) break; if (q !== MRK.prim && q.kind === t.kind && q.mode === 1 && q.live && !q.lead && q.want > 0 && t.kind !== 'beacon' && Math.hypot(q.px - mx, q.py - my) < (t.lead0 === q ? 130 : 96) * k) { t.lead = q; break; } }
    }
    t.lead0 = t.lead;
    if (t.lead) { t.lead.count++; mx = t.lead.px; my = t.lead.py; want = 0; }
    else if (show) { // keep clear of what is already placed: slide along the edge it sits on
      const fN = navFont(700, Math.round(15 * k)), tw = prim ? Math.max(navWidth(name, fN), navWidth(txt, fN)) + 16 * k : (name || txt || t.cnt0 > 1) ? navWidth(navText(t, name, txt, t.cnt0), navFont(700, Math.round(13 * k))) + 12 * k : 0;
      if (mode === 2 ? t.side !== 1 : mx > VW / 2 + 40 ? t.side !== -1 : mx < VW / 2 - 40 && t.side !== 1) { t.side = -t.side; t.la = 0; }
      t.tw = tw;
      const mid = mode === 2 && prim, lo = mid ? -(R * 2 + tw) / 2 : t.side > 0 ? -R - 8 * k : -R - tw, hi = mid ? (R * 2 + tw) / 2 : t.side > 0 ? R + tw : R + 8 * k, hh = R + 7 * k;
      if (mid) mx = clamp(mx, 12 - lo, VW - 12 - hi);
      let ok = false, sx = mx, sy = my;
      for (let i = 0; i < 9 && !ok; i++) { // 0, then out both ways in turn, first the way it went last time
        const st = i ? Math.ceil(i / 2) * ((i & 1) === (t.slide === -1 ? 0 : 1) ? 1 : -1) * (horiz ? 40 : 34) * k : 0; sx = mx + (horiz ? st : 0); sy = my + (horiz ? 0 : st);
        ok = navHit(sx + lo, sy - hh, sx + hi, sy + hh) < 0 && (mode === 2 || !navWalled(sx - R - 4, sy - R - 4, sx + R + 4, sy + R + 4)); if (ok && i) t.slide = Math.sign(st);
      }
      if (ok || prim) { if (ok) { mx = sx; my = sy; } navBox(mx + lo, my - hh, mx + hi, my + hh); } else show = false; // no room: the compass still has it
    }
    if (!show && !t.lead) want = 0;
    t.want = want;
    // carry jumps in the offset, so the marker glides
    if (t.a > 0.02) { if (t.mode !== mode || Math.hypot(mx - t.px, my - t.py) > 20 * k) { t.ox += t.px - mx; t.oy += t.py - my; } t.ox *= soak; t.oy *= soak; } else t.ox = t.oy = 0;
    t.px = mx; t.py = my; if (mode === 2 && t.mode !== 2) t.hid = navHidden(t); t.mode = mode; t.a += (want - t.a) * ease; if (want === 0 && t.a < 0.02) t.a = 0; t.la = Math.min(1, t.la + dt * 6);
    t.sx = x; t.sy = y; t.txt = txt; t.lab = name; t.R = R;
  }
  for (let i = L.length - 1; i >= 0; i--) if (L[i].a > 0.02) navDraw(L[i], ox, oy, k, now); // the important ones on top
  ctx.restore();
}
if (typeof matchMedia === 'function') MRK.rmq = matchMedia('(prefers-reduced-motion: reduce)');
function navPlate(x, y, w, h, col, a) { // the shared chip: obsidian, a hairline, the kind's colour down the left
  ctx.fillStyle = 'rgba(10,14,20,' + (a || 0.84) + ')'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,.13)'; ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1);
  if (col) { ctx.fillStyle = col; ctx.fillRect(x, y, 2, h); }
}
function navText(t, name, dist, n) { // '3 NESTS  90 m', 'YOUR GEAR  40 m', '90 m'
  if (n > 1) { const o = t.icon === 'fab' ? 'FAB' : NAV_ONE[t.kind] || 'TARGET'; name = n + ' ' + o + (o === 'SAMPLES' || o === 'GEAR' ? '' : 'S'); }
  return name && dist ? name + '  ' + dist : name || dist;
}
function navDraw(t, ox, oy, k, now) {
  const prim = t === MRK.prim, R = t.R, x = t.px + t.ox, y = t.py + t.oy, edge = t.mode === 1, s = t.side; ctx.globalAlpha = t.a;
  const busy = t.tier > 2 && t.kind !== 'extract';
  if (prim) {
    const f1 = navFont(700, Math.round(15 * k)), f2 = navFont(700, Math.round(14 * k)), tw = Math.max(navWidth(t.lab, f1), navWidth(t.txt, f1)) + 14 * k, h = 36 * k;
    const mid = !edge, x0 = mid ? x - tw / 2 : x, L = mid || s > 0 ? x0 + R * 0.5 : x0 - R * 0.5 - tw - R * 0.5, W = tw + R * 0.5; // the plate starts under the disc
    if (edge) navArrow(x, y, Math.atan2(t.sy - y, t.sx - x), R, 9 * k, t.col); else navTail(x0 + tw / 2, y + h / 2, 6 * k);
    ctx.globalAlpha = t.a * (edge ? t.la : 1); navPlate(L, y - h / 2, W, h, null, 0.86);
    ctx.fillStyle = t.col; ctx.fillRect(L, y + h / 2 - 2, W * (t.prog >= 0 ? t.prog : 1), 2);
    const right = edge && s < 0, tx = right ? x0 - R - 6 * k : x0 + R + 6 * k; ctx.textAlign = right ? 'right' : 'left';
    ctx.font = f1; ctx.fillStyle = '#f4f6f8'; ctx.fillText(t.lab, tx, y - 2 * k); ctx.font = f2; ctx.fillStyle = t.col; ctx.fillText(t.txt, tx, y + 13 * k);
    ctx.globalAlpha = t.a; if (busy && !MRK.calm) { const f = (now % 1400) / 1400; ctx.globalAlpha = t.a * (1 - f) * 0.8; ctx.strokeStyle = t.col; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x0, y, R + f * 12 * k, 0, TAU); ctx.stroke(); ctx.globalAlpha = t.a; }
    navArt(t.icon, t.col, R, true, x0, y);
  } else {
    if (edge) navArrow(x, y, Math.atan2(t.sy - y, t.sx - x), R, 6 * k, t.col);
    const txt = navText(t, t.lab, t.txt, t.count);
    if (txt) {
      const f = navFont(700, Math.round(13 * k)), tw = navWidth(txt, f) + 12 * k, h = 19 * k, L = s > 0 ? x + R * 0.5 : x - R * 0.5 - tw - R * 0.5;
      ctx.globalAlpha = t.a * t.la; navPlate(L, y - h / 2, tw + R * 0.5, h, null, 0.8);
      ctx.font = f; ctx.textAlign = s > 0 ? 'left' : 'right'; ctx.fillStyle = '#e4e9ee'; ctx.fillText(txt, s > 0 ? x + R + 5 * k : x - R - 5 * k, y + 4.6 * k); ctx.globalAlpha = t.a;
    }
    navArt(t.icon, t.col, R, false, x, y);
  }
  ctx.globalAlpha = 1;
}
function navArrow(x, y, a, R, s, col) { // the pointer, riding round the disc toward the target
  const c = Math.cos(a), n = Math.sin(a), b = R + 2, tip = R + 3 + s;
  ctx.beginPath(); ctx.moveTo(x + c * tip, y + n * tip); ctx.lineTo(x + c * b - n * s, y + n * b + c * s); ctx.lineTo(x + c * b + n * s, y + n * b - c * s); ctx.closePath();
  ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = col; ctx.fill();
}
function navTail(x, y, s) { ctx.fillStyle = 'rgba(10,14,20,.86)'; ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x + s, y); ctx.lineTo(x, y + s); ctx.closePath(); ctx.fill(); }

/* ---------- labels and prompts over things ---------- */
const WL = { n: 0, q: [], near: [], nn: 0, parse: new Map() };
function wLabel(txt, x, y, col, f) { // x, y in the world drawing frame (lift already in y); f = 0..1 draws a bar under the text
  if (V25.on && PL25.shade) return;
  for (let i = 0; i < WL.n; i++) if (WL.q[i].txt === txt && Math.abs(WL.q[i].x - x) < 4) return;
  if (WL.n >= 40) return;
  const q = WL.q[WL.n] || (WL.q[WL.n] = {}); WL.n++; q.txt = txt; q.x = x; q.y = y; q.col = col; q.f = f === undefined ? -1 : f;
}
function wlNear(x, y, r) { for (let i = 0; i < WL.nn; i++) { const q = WL.near[i]; if (Math.abs(q.sx - x) < r && Math.abs(q.sy - y) < r) return true; } return false; }
function wlParse(txt) { // 'NAME [E] ACTION' in parts, 'NAME 1/3' with its fraction
  let q = WL.parse.get(txt); if (q) return q; if (WL.parse.size > 300) WL.parse.clear();
  const m = /^(.*?)\s*\[([^\]]+)\]\s*(.*)$/.exec(txt), c = /(\d+)\/(\d+)/.exec(txt);
  q = m ? { pre: m[3] ? m[1] : '', key: m[2] === 'E' ? '' : m[2], act: m[3] || m[1], use: true } : { pre: '', key: '', act: txt, use: false };
  q.f = c && +c[2] > 0 ? +c[1] / +c[2] : -1; const o = WL_USE.indexOf(q.act); q.rank = o < 0 ? 3 : o > 2 ? o + 1 : o; WL.parse.set(txt, q); return q;
}
/* only the thing E would act on now wears the key; everything else in reach is a plain name */
const WL_USE = ['BOARD', 'DRIVE', 'MAN IT', 'OPEN CACHE', 'ACTIVATE UPLINK', 'SWAP']; // the order interact() tries things in; everything else comes after MAN IT
const WL_ORDER = (a, b) => b.pr - a.pr || a.p.rank - b.p.rank || a.d - b.d;
function drawWorldLabels(dt, k) {
  const p = G.player, N = WL.near, busy = !!(p.mech || p.car || p.emp || carrying()); N.length = 0; // [E] means something else then
  for (let i = 0; i < WL.n; i++) { const q = WL.q[i]; q.sx = w2sx(q.x); q.sy = w2sy(q.y, 0); q.p = wlParse(q.txt); q.pr = q.p.use && !busy ? 1 : 0; q.d = Math.hypot(q.x - p.x, q.y - p.y); if (q.sx > -60 && q.sx < VW + 60 && q.sy > -20 && q.sy < VH + 40) N.push(q); }
  WL.n = 0; WL.nn = N.length; if (!N.length) return; N.sort(WL_ORDER);
  for (let i = 0; i < N.length; i++) {
    const q = N[i], P = q.p, use = q.pr > 0 && i === 0, px = Math.round((use ? 16 : 13) * k), f = navFont(700, px), fs = navFont(600, Math.round(13 * k)), key = use ? P.key || controlLabel('KeyE') : '';
    const act = !use && P.pre ? P.pre : P.act, wa = navWidth(act, f), wp = use && P.pre ? navWidth(P.pre, fs) + 9 * k : 0, wk = use ? Math.max(20 * k, navWidth(key, f) + 10 * k) + 7 * k : 0, w = wp + wk + wa + (use ? 16 : 14) * k, h = (use ? 28 : 20) * k, fr = q.f >= 0 ? q.f : P.f;
    let x = q.sx, y = q.sy - h * 0.6; if (use) { x = clamp(x, w / 2 + 10, VW - w / 2 - 10); y = clamp(y, MRK.top + h, VH - 60); }
    for (const r of MRK.rects) if (r.mid && x - w / 2 < r.right && x + w / 2 > r.left && y - h / 2 < r.bottom) y = r.bottom + h / 2 + 3; // below the compass and the messages
      else if (!r.mid && x - w / 2 < r.right && x + w / 2 > r.left && y - h / 2 < r.bottom && y + h / 2 > r.top) x = r.left < VW / 2 ? r.right + w / 2 + 4 : r.left - w / 2 - 4; // beside a side panel, never cut off under it
    if (!use && Math.abs(x - q.sx) > w / 2 + 12) continue; // the thing itself is under the panel
    let ok = false; for (let j = 0; j < 4 && !ok; j++) { ok = navHit(x - w / 2 - 3, y - h / 2 - 2, x + w / 2 + 3, y + h / 2 + 2) < 0; if (!ok) y -= h * 0.75; } if (!ok && !use) continue;
    navBox(x - w / 2 - 3, y - h / 2 - 2, x + w / 2 + 3, y + h / 2 + 2);
    ctx.globalAlpha = use || q.d < 260 ? 1 : 0.86; let L = x - w / 2; navPlate(L, y - h / 2, w, h, use ? '#ffb21e' : q.col, use ? 0.9 : 0.8); L += 8 * k; ctx.textAlign = 'left';
    if (wp) { ctx.font = fs; ctx.fillStyle = '#c3ccd6'; ctx.fillText(P.pre, L, y + 4.6 * k); L += wp; }
    if (use) { const kw = wk - 7 * k, kh = 20 * k; ctx.fillStyle = '#ffb21e'; ctx.fillRect(L, y - kh / 2, kw, kh); ctx.fillStyle = '#a8700a'; ctx.fillRect(L, y + kh / 2 - 2, kw, 2); ctx.font = f; ctx.fillStyle = '#14181e'; ctx.textAlign = 'center'; ctx.fillText(key, L + kw / 2, y + 5.4 * k); ctx.textAlign = 'left'; L += wk; }
    ctx.font = f; ctx.fillStyle = use ? '#fff' : q.col; ctx.fillText(act, L, y + (use ? 5.6 : 4.6) * k);
    if (fr >= 0) { const bw = w - 2; ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fillRect(x - w / 2 + 2, y + h / 2 - 3, bw, 3); ctx.fillStyle = q.col; ctx.fillRect(x - w / 2 + 2, y + h / 2 - 3, bw * clamp(fr, 0, 1), 3); }
    ctx.globalAlpha = 1;
  }
}

/* ---------- compass: the primary target as its badge with the distance, the rest as marks; same kinds side by side share one ---------- */
const CMP_ORDER = (a, b) => (b.t === MRK.prim) - (a.t === MRK.prim) || b.t.tier - a.t.tier || a.t.dist - b.t.dist;
function drawCompass() {
  const W = 420, H = 46, p = G.player, head = p.ang + Math.PI / 2, span = Math.PI / 2, half = W / 2 - 16, c = cctx, now = performance.now();
  if (MRK.w !== G.world || now > MRK.next + 400) { MRK.next = now + 100; navRefresh(now); } // while the markers aren't drawn (dead, map)
  c.setTransform(HUD_DPR, 0, 0, HUD_DPR, 0, 0); c.clearRect(0, 0, W, H); c.textAlign = 'center';
  const M = MRK.cmp, L = MRK.list; let n = 0;
  for (const t of L) if (t.live && t.kind !== 'beacon') {
    const rel = wrapAng(Math.atan2(t.x - p.x, -(t.y - p.y)) - head), off = Math.abs(rel) > span; if (off && t !== MRK.prim) continue;
    const m = M[n] || (M[n] = {}); n++; m.t = t; m.off = off ? Math.sign(rel) : 0; m.x = off ? W / 2 + Math.sign(rel) * (W / 2 - 24) : W / 2 + rel / span * half; m.lbl = ''; m.w = 0; m.n = 1;
  }
  M.length = n; M.sort(CMP_ORDER);
  for (let i = 0; i < n; i++) { // merge the same kind, then hand out distance labels where there is room
    const m = M[i], prim = m.t === MRK.prim; if (!prim) for (let j = 0; j < i; j++) { const q = M[j]; if (q.n && q.t !== MRK.prim && q.t.kind === m.t.kind && Math.abs(q.x - m.x) < 13) { q.n++; m.n = 0; break; } }
    if (!m.n || m.t.tier < 0 && !prim) continue;
    m.lbl = prim ? navDist(m.t.dist) : m.t.tier > 0 ? Math.round(m.t.dist / 10) + '' : ''; if (!m.lbl) continue; m.w = m.lbl.length * (prim ? 3.6 : 3) + 5;
    for (let j = 0; j < i; j++) if (M[j].w && Math.abs(M[j].x - m.x) < M[j].w + m.w) { m.lbl = ''; m.w = 0; break; }
  }
  for (let d = 0; d < 360; d += 5) {
    const rel = wrapAng(d * Math.PI / 180 - head); if (Math.abs(rel) > span) continue;
    const x = W / 2 + rel / span * half, major = d % 45 === 0, mid = d % 15 === 0, fade = 1 - Math.abs(rel) / span * 0.6, h = major ? 8 : mid ? 5 : 3;
    c.fillStyle = 'rgba(232,236,241,' + (major ? 0.9 : mid ? 0.5 : 0.28) * fade + ')'; c.fillRect(x - 0.5, H - h, 1, h);
    if (!major && !(mid && Math.abs(rel) > 0.14)) continue;
    let under = false; for (let i = 0; i < n; i++) if (M[i].w && Math.abs(M[i].x - x) < M[i].w + (major ? 9 : 10)) { under = true; break; }
    if (under) continue;
    c.font = major ? navFont(700, 14) : navFont(600, 11); c.fillStyle = major ? (d === 0 ? 'rgba(255,110,80,' + fade + ')' : 'rgba(244,246,248,' + fade + ')') : 'rgba(205,213,222,' + 0.62 * fade + ')';
    c.fillText(major ? COMPASS_LBL[d / 45] : d, x, H - 11);
  }
  for (let i = n - 1; i >= 0; i--) {
    const m = M[i], t = m.t, prim = t === MRK.prim; if (!m.n) continue;
    if (prim) {
      const cv = navDisc(t.icon, t.col, 10, true), lx = clamp(m.x, 22, W - 22);
      if (m.off) { const s = m.off, ax = W / 2 + s * (W / 2 - 3); c.fillStyle = t.col; c.beginPath(); c.moveTo(ax, 12); c.lineTo(ax - s * 7, 5); c.lineTo(ax - s * 7, 19); c.closePath(); c.fill(); }
      const bx = m.x;
      if (cv) c.drawImage(cv, bx - 12, 0, 24, 24); else { c.fillStyle = t.col; c.beginPath(); c.arc(bx, 12, 6, 0, TAU); c.fill(); }
      c.font = navFont(700, 14); c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.6)'; const tx = m.off ? bx : lx; c.strokeText(m.lbl, tx, 35); c.fillStyle = '#fff'; c.fillText(m.lbl, tx, 35);
    } else {
      const s = t.tier > 0 ? (m.n > 1 ? 5.5 : 4.5) : 3.5; c.globalAlpha = t.tier > 0 ? 1 : 0.6; c.fillStyle = t.col;
      c.beginPath(); c.moveTo(m.x, 12 - s); c.lineTo(m.x + s, 12); c.lineTo(m.x, 12 + s); c.lineTo(m.x - s, 12); c.closePath(); c.strokeStyle = 'rgba(0,0,0,.6)'; c.lineWidth = 2; c.stroke(); c.fill();
      if (m.lbl) { c.font = navFont(600, 12); c.fillStyle = 'rgba(228,233,238,.88)'; c.fillText(m.lbl, m.x, 29); } c.globalAlpha = 1;
    }
  }
  c.fillStyle = '#ffd23c'; c.beginPath(); c.moveTo(W / 2 - 6, H); c.lineTo(W / 2 + 6, H); c.lineTo(W / 2, H - 7); c.closePath(); c.fill(); // where you aim
}

/* ---------- the boss bar ---------- */
function bossHud(on) { if (on === MRK.boss) return; MRK.boss = on; MRK.rectAt = 0; $('hud').classList.toggle('boss', on); }
function bossBar(B) {
  bossHud(!!B); if (!B) return;
  const k = navK(), W = Math.min(460 * k, VW * 0.44), x = Math.round(VW / 2 - W / 2), y = Math.round(MRK.top + 5), h = 42 * k, by = y + 24 * k, bh = 11 * k, f = clamp(B.hp / B.max, 0, 1), g = clamp(B.ghost / B.max, 0, 1);
  ctx.save(); navPlate(x - 10, y, W + 20, h, null, 0.88); ctx.fillStyle = B.d.col; ctx.fillRect(x - 10, y, 3, h); ctx.fillRect(x + W + 7, y, 3, h);
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.font = navFont(700, Math.round(17 * k)); ctx.fillStyle = '#f6f2ec'; const nm = B.d.name.toUpperCase(); ctx.fillText(nm, x, y + 18 * k); const nw = navWidth(nm, ctx.font);
  const open = B.open > 0, gun = B.kind === 'foundry' && !B.gunDead ? Math.ceil(clamp(B.gunHp / (B.d.gunHp * (G.diff ? G.diff.hp : 1)), 0, 1) * 100) : -1;
  ctx.font = navFont(700, Math.round(13 * k));
  if (open) { const s = 'WEAK POINT OPEN', w = navWidth(s, ctx.font) + 12 * k; ctx.fillStyle = '#ffb21e'; ctx.fillRect(x + nw + 10 * k, y + 5 * k, w, 16 * k); ctx.fillStyle = '#14181e'; ctx.fillText(s, x + nw + 16 * k, y + 17.4 * k); }
  else if (gun >= 0) { ctx.fillStyle = '#c3ccd6'; ctx.fillText('CHIN GUN ' + gun + '%', x + nw + 12 * k, y + 17.4 * k); }
  ctx.textAlign = 'right'; ctx.font = navFont(700, Math.round(17 * k)); ctx.fillStyle = f < 0.25 ? '#ff8a6a' : '#f6f2ec'; ctx.fillText(Math.ceil(f * 100) + '%', x + W, y + 18 * k);
  ctx.fillStyle = '#05070a'; ctx.fillRect(x - 1, by - 1, W + 2, bh + 2); ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(x, by, W, bh);
  ctx.fillStyle = '#fff0dc'; ctx.fillRect(x, by, W * g, bh); ctx.fillStyle = B.flash > 0 ? '#fff' : B.d.col; ctx.fillRect(x, by, W * f, bh);
  ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(x, by, W * f, 2);
  ctx.fillStyle = 'rgba(5,7,10,.75)'; for (let i = 1; i < 10; i++) ctx.fillRect(Math.round(x + W * i / 10), by, i === 5 ? 2 : 1, bh);
  ctx.restore();
}
