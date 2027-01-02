/* Where to go: one badge on the screen edge, plus the world labels and prompts. Screen space only, nothing here changes play.

   navNext() the one right next step of this moment: { kind, icon, pts: the places that would do }, or null when there is nowhere to go (run from
             an armed charge, guard what you stand at). Mission modules answer for themselves through their next(w, p) hook (06f-plan).
   MRK.prim  the target out of it (navPick: the nearest, and it stays until the step is done or another is clearly nearer). Both maps and the
             tactical map's route show the same one, always in NAV_GO gold.
   MRK.list  the badges: the target, your ping, what you dropped. Nothing else ever gets one.
   edge      a badge sits where the line from the soldier toward its target leaves the free part of the screen; the HUD panels (navRects) are walls.
             Where a cliff or a wall cuts that line, the target's badge points along the way round it (navWay).
   in view   only the target: a small badge over it that fades out as he arrives.
   motion    the drawn point is the exact point plus an offset (t.ox, t.oy) that soaks up every jump and fades out.
   WL        wLabel(text, x, y, colour, fraction): a label or [E] prompt over a thing, called from the world drawing at world-frame coordinates.
             Collected and drawn after the lighting, so night, fog and the ground colour never swallow it. */
const MRK = { list: [], w: null, at: 0, next: 0, prim: null, rects: [], rectAt: 0, boxes: [], nb: 0, boss: false, calm: false, k: 1, top: 12, ph: '' };
const NAV_GO = '#ffd23c', NAV_PING = '#5affd2', NAV_DROP = '#7dff8a', NAV_GEAR = '#8fdcff';
const NAV_H = { uplink: 130, relay: 130, fuse: 130, shelter: 110, heart: 150, nest: 70, camp: 60, colo: 120, core: 40, rig: 150, gun: 90, vault: 70 }; // how tall it stands in 2.5D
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
  if (key === 'gear') return '<path d="M12 12h24v32H12z"/><path d="M18 4h12v8h-4V8h-4v4h-4z"/><path class="h" d="M17 22h14v4H17zM17 31h14v4H17z"/>';
  return OBJ_ICON[key] || (typeof ICON !== 'undefined' && ICON[key]) || OBJ_ICON.order;
}
function navDisc(key, col, r, solid) { // a badge of radius r (CSS px); null while its glyph decodes
  const id = key + col + r + (solid ? 's' : '') + (OBJ_ICON[key] || ICON[key] ? '' : '!'), hit = NAV_ART.get(id); if (hit) return hit.ok ? hit.cv : null;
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

/* ---------- what to do next ---------- */
const navStep = (kind, icon, pts) => pts.length ? { kind, icon, pts } : null;
function navNext() {
  const w = G.world, p = G.player, c = carrying();
  if (G.arcade || G.range || G.result != null) return null;
  if (G.phase !== 'obj') return navExit(w, p);
  if (c) { // he chose to pick it up: where it goes
    if (c === w.blackbox) return navStep('pad', 'extract', [w.extract]);
    if (w.depot && c === w.depot.drum) return navStep('depot', 'side_depot', [w.depot]);
    for (const q of w.pois || []) if (q.shells && q.shells.includes(c)) return navStep('battery', 'poibat', [q]);
    for (const q of w.sites || []) if (q.cell === c) return navStep('site', 'site_' + q.k, [q]);
  }
  return w.main !== 'blitz' && !mainDone() ? navMain(w, p, c) : navStep('nest', isMach() ? 'fab' : isCoda() ? 'spire' : 'nest', nestsToGo() || w.main === 'blitz' ? w.nests.filter(n => !n.dead) : []);
}
function navMain(w, p, c) {
  const M = mxMain(w); if (M) return M.next ? M.next(w, p) : null;
  if (w.sabotage) { const S = w.sabotage; return S.active ? navStep('hub', 'relay', [S.hub]) : navStep('fuse', 'relay', S.nodes.filter(o => !o.hub && !o.done)); }
  if (w.main === 'cells') { // a core first, then the relay
    const left = w.cells.filter(q => !q.delivered); return w.cells.includes(c) || !left.length ? navStep('relay', 'relay', [w.gen]) : navStep('core', 'relay', left);
  }
  if (w.main === 'alpha') return navStep('alpha', 'cantor', G.alpha && G.alphaSeen && !G.alphaLost ? [G.alpha] : G.alphaPing ? [G.alphaPing] : []); // in sight: itself; else where it was last heard
  if (w.main === 'evac') { // the door until a group is out, then along with it to the lifter
    const E = w.evac; if (!E.open) return navStep('shelter', 'evac', [E.con]);
    return E.cols.some(q => q.st === 'run') ? navStep('evacpad', 'evac', [E.pad]) : navStep('shelter', 'evac', [E.path[0]]);
  }
  if (w.main === 'demo') return G.charge ? G.charge.armed ? null : navStep('charge', 'sunder', [G.charge]) : navStep('heart', 'heart', [w.heart]);
  if (w.main === 'erad') return navStep('camp', 'camp', [w.camp]);
  if (w.main === 'boss') {
    const B = (G.colossi || []).find(q => !q.dead); if (!B) return navStep('colo', w.colo.kind, [w.colo]);
    if (!B.awake) return navStep('colo', B.kind, [B.lair || w.colo]);
    if (coloSurfaced(B)) return navStep('colo', B.kind, [B.kind === 'worm' ? { x: B.head.x, y: B.head.gy } : B]);
    const A = w.arena || w.colo; return d2(A.x, A.y, p.x, p.y) > 1100 * 1100 ? navStep('colo', B.kind, [A]) : null; // under the ground: nowhere to go, unless he has left the arena
  }
  const on = w.terminals.find(t => !t.done && t.unlocked); return navStep('uplink', 'uplink', on ? [on] : w.terminals.filter(t => !t.done)); // finish the one under way
}
function navExit(w, p) {
  const X = w.extract, s = G.shuttle, to = (kind, q) => navStep(kind, 'extract', [q]);
  if (s && s.state === 'wait' && !s.shut) return to('board', { x: X.x - 79, y: X.y });
  if (EX.phase === 'fix') return navStep('engine', 'extract', EX.patch.filter(f => f.f < 1));
  if (EX.id === 'flak' && exFlak().length) return navStep('flak', 'oaa', exFlak());
  return G.extractT < 0 && !s && EX.id !== 'burn' ? to('call', X.term) : to('pad', X);
}
/* the nearest of them; the one already shown counts as a bit nearer, so it doesn't flip while you walk between two */
function navPick(q, cur) {
  let best = null, bs = 1e9; const p = G.player; if (!q) return null;
  for (const o of q.pts) { const d = Math.hypot(o.x - p.x, o.y - p.y), same = cur && cur.kind === q.kind && (cur.ref === o || d2(cur.tx, cur.ty, o.x, o.y) < 1600), s = same ? d * 0.8 - 80 : d; if (s < bs) { bs = s; best = o; } }
  return best;
}
function navRefresh(now) {
  const w = G.world, L = MRK.list, p = G.player; MRK.next = now + 100; MRK.ph = G.phase;
  if (MRK.w !== w) { MRK.w = w; L.length = 0; MRK.prim = null; }
  for (const t of L) t.live = false;
  const put = (kind, icon, col, ref) => { // the same thing keeps its badge: same object, or the same step with the target drifting
    let t = L.find(t => !t.live && t.kind === kind && (t.ref === ref || d2(t.tx, t.ty, ref.x, ref.y) < 250 * 250));
    if (!t) L.push(t = { kind, x: ref.x, y: ref.y, a: 0, ox: 0, oy: 0, px: 0, py: 0, mode: 0, ra: NaN });
    t.live = true; t.ref = ref; t.icon = icon; t.col = col; t.tx = ref.x; t.ty = ref.y; t.gz = groundZ(ref.x, ref.y); t.dist = Math.hypot(ref.x - p.x, ref.y - p.y); return t;
  };
  const q = navNext(), o = navPick(q, MRK.prim); MRK.prim = o ? put(q.kind, q.icon, NAV_GO, o) : null;
  if (MRK.prim) MRK.prim.way = navWay(MRK.prim, now);
  if (PING.wp) put('wp', 'wp', NAV_PING, PING.wp);
  for (const s of G.sampleDrops) put('sample', 'samples', NAV_DROP, s);
  for (const pod of G.pods) if (pod.recovery && !pod.used) put('gear', 'gear', NAV_GEAR, pod);
  for (let i = L.length - 1; i >= 0; i--) if (!L[i].live && L[i].a <= 0.02) L.splice(i, 1);
}
/* the way on foot where a cliff, a fence or a fort wall stands between: the corner to walk to first, or null = straight on.
   One field of walking distances out from the target (mapFlow in 09c-maps), built only when the straight line is cut and kept until the target moves. */
const NAVF = { w: null, h: null, key: '', wall: null, at: -1, F: null, t: 0 };
function navWalls(w) {
  let key = 0; for (const g of w.gates || []) key += g.broken ? 1 : 0; for (const q of w.outposts || []) key += q.walls ? 1000 : 0;
  if (NAVF.w === w && NAVF.h === w.h25 && NAVF.key === key) return NAVF.wall;
  const C = 30, n = Math.ceil(w.W / C), B = NAVF.wall = new Uint8Array(n * n).fill(10); Object.assign(NAVF, { w, h: w.h25, key, at: -1, F: null });
  if (w.h25) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (h25Solid((x + 0.5) * C, (y + 0.5) * C, 12)) B[x + y * n] = 0;
  const box = (x0, y0, x1, y1, hit) => { for (let y = Math.max(0, y0 / C | 0); y <= Math.min(n - 1, y1 / C | 0); y++) for (let x = Math.max(0, x0 / C | 0); x <= Math.min(n - 1, x1 / C | 0); x++) if (hit((x + 0.5) * C, (y + 0.5) * C)) B[x + y * n] = 0; };
  for (const g of w.gates || []) if (!g.broken) for (const b of g.blocks) { const r = b.r + 15; box(b.x - r, b.y - r, b.x + r, b.y + r, (x, y) => d2(x, y, b.x, b.y) < r * r); }
  for (const q of w.outposts || []) for (const s of q.walls || []) box(Math.min(s.x0, s.x1) - 24, Math.min(s.y0, s.y1) - 24, Math.max(s.x0, s.x1) + 24, Math.max(s.y0, s.y1) + 24, (x, y) => h25SegDist(x, y, s.x0, s.y0, s.x1, s.y1) < 22);
  return B;
}
function navWay(t, now) {
  const w = G.world, p = G.player, B = navWalls(w), C = 30, n = Math.ceil(w.W / C);
  const cell = (x, y) => clamp(x / C | 0, 0, n - 1) + clamp(y / C | 0, 0, n - 1) * n, near = (x, y) => { // the free cell nearest to a spot
    const c = cell(x, y); if (B[c]) return c; let b = -1, bd = 1e9;
    for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) { const q = cell(x + u * C, y + v * C), d = u * u + v * v; if (B[q] && d < bd) { bd = d; b = q; } } return b;
  };
  const X = i => (i % n + 0.5) * C, Y = i => ((i / n | 0) + 0.5) * C, open = (x, y) => { const d = Math.hypot(x - p.x, y - p.y), m = Math.ceil(d / 15); for (let i = 2; i < m; i++) if (!B[cell(lerp(p.x, x, i / m), lerp(p.y, y, i / m))]) return false; return true; };
  const a = near(p.x, p.y), b = near(t.tx, t.ty); if (a < 0 || b < 0 || open(X(b), Y(b))) return null;
  if (!NAVF.F || NAVF.at !== b && now > NAVF.t) { NAVF.F = mapFlow(B, n, C, b); NAVF.at = b; NAVF.t = now + 1500; }
  const F = NAVF.F; if (F.D[a] === 65535) return null; // no way there on foot yet (a shut gate): straight at it
  let at = null; for (let i = a, k = 0, miss = 0; i !== F.s && k < 130; k++) { i = F.from[i]; if (open(X(i), Y(i))) { at = { x: X(i), y: Y(i) }; miss = 0; } else if (at && ++miss > 8) break; }
  return at && d2(at.x, at.y, p.x, p.y) > 50 * 50 ? at : null;
}

/* ---------- where a badge goes ---------- */
const NAV_PANELS = ['strat', 'wpn', 'mini', 'objectives', 'center', 'msg', 'tut', 'term'];
function navRects(now) { // the HUD panels as walls, read a few times a second
  const R = MRK.rects; if (now < MRK.rectAt) return R; MRK.rectAt = now + 200; R.length = 0; MRK.top = 12;
  for (const id of NAV_PANELS) {
    const el = $(id), r = el && el.getBoundingClientRect(); if (!r || r.width < 4 || r.height < 4 || r.top > VH || r.left > VW) continue;
    if (id === 'msg' || id === 'center') R.push({ left: VW / 2 - Math.min(r.width / 2, 235), right: VW / 2 + Math.min(r.width / 2, 235), top: -50, bottom: r.bottom, mid: 1 });
    else R.push({ left: r.left, right: r.right, top: r.top, bottom: r.bottom });
  }
  if (MRK.boss) R.push({ left: VW / 2 - SHOW.barW / 2, right: VW / 2 + SHOW.barW / 2, top: -50, bottom: SHOW.y0 + 30, mid: 1 }); // the boss bar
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
function navCovered(l, t, r, b) { if (l < 6 || r > VW - 6 || t < 6 || b > VH - 6) return true; for (const q of MRK.rects) if (l < q.right && r > q.left && t < q.bottom && b > q.top) return true; return false; }

/* ---------- drawing the badges ---------- */
const navDist = d => Math.round(d / 10) + ' m';
function navTick(now) { if (now >= MRK.next || MRK.w !== G.world || MRK.ph !== G.phase) navRefresh(now); } // ten times a second, whoever asks first (the minimap while nothing is drawn here)
function drawMarkers() {
  const p = G.player, now = performance.now(), dt = clamp((now - MRK.at) / 1000, 0, 0.1), L = MRK.list, k = MRK.k = navK(); MRK.at = now;
  navTick(now); navRects(now); MRK.nb = 0; MRK.calm = typeof matchMedia === 'function' && MRK.rmq ? MRK.rmq.matches : false;
  ctx.save(); ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
  drawWorldLabels(dt, k);
  const ease = 1 - Math.exp(-dt * 7), soak = Math.exp(-dt * (MRK.calm ? 40 : 9)), ox = clamp(w2sx(p.x), VW * 0.3, VW * 0.7), oy = clamp(w2sy(p.y, v25Z(p)), VH * 0.36, VH * 0.68);
  L.sort((a, b) => (b === MRK.prim) - (a === MRK.prim) || a.dist - b.dist); // the target picks its place first
  for (const t of L) {
    const s = Math.hypot(t.tx - t.x, t.ty - t.y) > 400 ? 1 : 1 - Math.exp(-dt * 12); t.x += (t.tx - t.x) * s; t.y += (t.ty - t.y) * s;
    const prim = t === MRK.prim || t.col === NAV_GO, H = NAV_H[t.kind] || 40, x = w2sx(t.x), y = w2sy(t.y, t.gz + H * 0.45), R = Math.round((prim ? 16 : 10) * k), pad = R + (prim ? 22 : 12) * k;
    let A = navPlace(ox, oy, x, y, t.mode === 2 ? 22 * k : pad), mx, my, want = t.live ? 1 : 0; const mode = A.in ? 2 : 1;
    if (mode === 2) { // over the target, smaller, gone by the time he stands at it
      mx = clamp(x, 24, VW - 24); my = Math.max(MRK.top + 20 * k, V25.on ? w2sy(t.y, t.gz + H) - 20 * k : y - 46 * k);
      want = t.live && prim && t.kind !== 'colo' && t.kind !== 'alpha' ? 0.85 * clamp((t.dist - 150) / 130, 0, 1) : 0; t.aim = Math.PI / 2; t.ra = NaN;
    } else { // on the edge, toward the target or the corner to walk round first
      const q = t.way || t, a = Math.atan2(q.y - p.y, q.x - p.x); t.ra = t.ra === t.ra ? t.ra + wrapAng(a - t.ra) * (1 - Math.exp(-dt * 8)) : a;
      const fx = w2sx(p.x + Math.cos(t.ra) * 2500), fy = w2sy(p.y + Math.sin(t.ra) * 2500, v25Z(p)); A = navPlace(ox, oy, t.way ? fx : x, t.way ? fy : y, pad); mx = A.x; my = A.y; t.aim = t.way ? Math.atan2(fy - oy, fx - ox) : Math.atan2(y - my, x - mx);
      if (t.live) for (let i = 0, st = (A.h ? mx > VW / 2 : my > VH / 2) ? -1 : 1; i < 5 && navHit(mx - R - 6, my - R - 6, mx + R + 6, my + R + 6) >= 0; i++) if (A.h) mx += st * R * 1.6; else my += st * R * 1.6; // make room for the one before
      if (t.live) navBox(mx - R - 6, my - R - 6, mx + R + 6, my + R + (prim ? 20 * k : 6));
    }
    if (t.a > 0.02) { if (t.mode !== mode || Math.hypot(mx - t.px, my - t.py) > 20 * k) { t.ox += t.px - mx; t.oy += t.py - my; } t.ox *= soak; t.oy *= soak; } else t.ox = t.oy = 0; // a jump goes into the offset, so the badge glides
    t.px = mx; t.py = my; t.mode = mode; t.R = mode === 2 ? Math.round(11 * k) : R; t.a += (want - t.a) * ease; if (!want && t.a < 0.02) t.a = 0;
  }
  for (let i = L.length - 1; i >= 0; i--) if (L[i].a > 0.02) navDraw(L[i], k);
  ctx.restore();
}
if (typeof matchMedia === 'function') MRK.rmq = matchMedia('(prefers-reduced-motion: reduce)');
function navPlate(x, y, w, h, col, a) { // the shared chip: obsidian, a hairline, the kind's colour down the left
  ctx.fillStyle = 'rgba(10,14,20,' + (a || 0.84) + ')'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(255,255,255,.13)'; ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1);
  if (col) { ctx.fillStyle = col; ctx.fillRect(x, y, 2, h); }
}
function navDraw(t, k) {
  const R = t.R, x = t.px + t.ox, y = t.py + t.oy, edge = t.mode === 1, big = edge && t.col === NAV_GO; ctx.globalAlpha = t.a;
  navArrow(x, y, t.aim, R, (big ? 10 : 5.5) * k, t.col); navArt(t.icon, t.col, R, big, x, y);
  if (big) { // the distance, on the side away from the edge
    const txt = navDist(t.dist), low = y > VH * 0.8; ctx.font = navFont(700, Math.round(15 * k)); ctx.textAlign = 'center'; ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.fillStyle = '#fff';
    const ty = low ? y - R - 7 * k : y + R + 17 * k; ctx.strokeText(txt, x, ty); ctx.fillText(txt, x, ty);
  }
  ctx.globalAlpha = 1;
}
function navArrow(x, y, a, R, s, col) { // the pointer, riding round the disc toward the target
  const c = Math.cos(a), n = Math.sin(a), b = R + 2, tip = R + 3 + s;
  ctx.beginPath(); ctx.moveTo(x + c * tip, y + n * tip); ctx.lineTo(x + c * b - n * s, y + n * b + c * s); ctx.lineTo(x + c * b + n * s, y + n * b - c * s); ctx.closePath();
  ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 3; ctx.stroke(); ctx.fillStyle = col; ctx.fill();
}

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
    for (const r of MRK.rects) if (r.mid && x - w / 2 < r.right && x + w / 2 > r.left && y - h / 2 < r.bottom) y = r.bottom + h / 2 + 3; // below the messages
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

function bossHud(on) { if (on === MRK.boss) return; MRK.boss = on; MRK.rectAt = 0; $('hud').classList.toggle('boss', on); } // the HUD makes room for the boss bar (09c-boss-show)
