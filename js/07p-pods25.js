/* ===================== 2.5D player side: drop pods, pickups, beacons, grenades, samples, caches, mines, the Heron, its pad and the jet =====================
   Pattern and helpers: 07p-player25.js. Atlases: sets `ship` and `kit` (tools/bake/p25). Each hook (pl25X) runs where the old drawing ran:
   it draws what lies on the ground (rings) at once and queues the standing part (drawX25), which gets a shadow pass and is depth-sorted. */
const POD25 = { H: 1100, sx: 0.31, sy: 0.05, YEL: 'rgb(255,206,80)', BLU: 'rgb(90,180,255)', GRN: 'rgb(120,255,110)', JET: 170, TOP: 1e6 }; // H, sx, sy = S25K.pod (08g): fall height, lean per unit of height
pl25Shadows('drawPodProp', 'drawPickup25', 'drawBeacon25', 'drawNade25', 'drawSample25', 'drawSampleDrop25', 'drawCache25', 'drawBlackbox25', 'drawMine25', 'drawPadTerm25', 'drawHeron25', 'drawJet25', 'drawFall25');
function pods25Bio() { const d = G.world.pal.deco; return d === 'ash' ? 1 : d === 'frost' ? 2 : 0; }
function pods25Text(s, x, y, z, col) { wLabel(s, x, y + v25Lift(groundZ(x, y) + z), col); }
function pods25Ring(x, y, r, col, w) { ctx.strokeStyle = col; ctx.lineWidth = w; ctx.beginPath(); ctx.arc(x, y + v25Lift(groundZ(x, y)), r, 0, TAU); ctx.stroke(); }

/* ---------- falling pods ----------
   art = cell of ship-podfall (all glowing hot), tint = its trim: the same paint as the pod that then stands there */
function pl25FallCell(q) { return q === G.player ? 1 : q.kind === 'supply' || !(WEAPONS[q.kind] || PACKS[q.kind]) ? 3 : 5; }
function pl25FallTint(q) { return q === G.player ? null : q.kind === 'supply' ? POD25.YEL : WEAPONS[q.kind] || PACKS[q.kind] ? POD25.BLU : POD25.GRN; }
const POD25_T = [{}, {}]; // two tinted textures, reused
function pods25Tint(i, im, r, g, b) { let t = POD25_T[i]; if (t.glSrc !== im) t = POD25_T[i] = GLX.tint(im, 255, 255, 255, 1); const q = t.glTint; q[0] = Math.min(255, r); q[1] = Math.min(255, g); q[2] = Math.min(255, b); return t; }
/* light pass on: called by s25shell (08g) in place of its own pod body. (X, Y) = the nose on screen in world units, h = height left,
   (cx, cy) = fall direction on screen, A = colour of the air's light. The pod leans along its path and straightens as it lands. */
function pl25FallBody(g, m, o, X, Y, h, cx, cy, A) {
  const F = o.q && pl25Ok('ship-podfall') && PL25.at['ship-podfall']; if (!F) return false;
  const c = F.cells[pl25FallCell(o.q)], s = 1 / F.ppu, w = c[2] * s, H = c[3] * s, a = Math.atan2(-cx, cy) * Math.min(1, h / 160), co = Math.cos(a), si = Math.sin(a), k = m.k, col = pl25FallTint(o.q), im = pimg(F.f.c), t = pimg(F.f.t);
  const r = 255 * Math.max(0.5, A[0]), gr = 255 * Math.max(0.5, A[1]), b = 255 * Math.max(0.5, A[2]);
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.setTransform(k * co, k * si, -k * si, k * co, k * X + m.e, k * Y + m.f);
  g.drawImage(pods25Tint(0, im, r, gr, b), c[0], c[1], c[2], c[3], -c[4] * s, -c[5] * s, w, H);
  if (col && t) { const q = GLX.color(col) || [255, 255, 255]; g.drawImage(pods25Tint(1, t, q[0] * r / 230, q[1] * gr / 230, q[2] * b / 230), c[0], c[1], c[2], c[3], -c[4] * s, -c[5] * s, w, H); }
  return true;
}
/* light pass off (Canvas 2D, low graphics): the whole fall, queued on top of everything */
function pl25Fall(q) { if (!pl25Ok('ship-podfall')) return false; V25Q.add(POD25.TOP, drawFall25, q); }
function pl25FallK(q) { return clamp(q === G.player ? q.dropT / 1.1 : q.fall, 0, 1); }
function drawFall25(q) {
  const f = pl25FallK(q), h = f * POD25.H, k = 1 - f;
  if (PL25.shade) { const sw = 14 + k * 24; ctx.globalAlpha = 0.15 + k * 0.45; ctx.drawImage(ART.hazeDark, q.x - sw, q.y + v25Lift(groundZ(q.x, q.y)) - sw, sw * 2, sw * 2); ctx.globalAlpha = 1; return; }
  const vx = POD25.sx, vy = POD25.sy * V25.KY + V25.KZ, l = Math.hypot(vx, vy), a = Math.atan2(-vx, vy), L = 150 + f * 170;
  pods25Ring(q.x, q.y, 24, 'rgba(255,210,80,' + (0.4 + 0.4 * Math.sin(G.t * 20)) + ')', 2);
  pl25Begin(q.x, q.y, 0); PL25.nh = false; PL25.ga = 0; ctx.translate(-vx * h, -vy * h);
  const go = ctx.globalCompositeOperation; ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; const y0 = -10, x1 = -vx / l * L, y1 = y0 - vy / l * L, gr = ctx.createLinearGradient(0, y0, x1, y1);
  gr.addColorStop(0, 'rgba(255,240,200,.9)'); gr.addColorStop(0.3, 'rgba(255,150,50,.55)'); gr.addColorStop(1, 'rgba(255,80,20,0)'); ctx.strokeStyle = gr; for (const w of [34, 12]) { ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
  ctx.drawImage(lightSprite('255,170,80'), -48, -52, 96, 96); ctx.lineCap = 'butt'; ctx.globalCompositeOperation = go;
  ctx.rotate(a * Math.min(1, h / 160)); pl25Cell('ship-podfall', pl25FallCell(q), 0, 0, 0, pl25FallTint(q)); pl25End();
}
/* where a falling pod is, as a flat-drawn point (sparks, lights) */
function pl25FallPt(x, y, f) { const h = f * POD25.H, q = PL25_P; q.x = x - POD25.sx * h; q.y = y - POD25.sy * h + v25Lift(groundZ(x, y) + h + 14); return q; }
function pl25FallSparks(x, y, f) { if (Math.random() > 0.7) return; const q = pl25FallPt(x, y, f); part(q.x, q.y, rand(-60, 60) - 80, rand(-60, 60) - 220, rand(0.2, 0.4), rand(1.5, 3), Math.random() < 0.5 ? '#ffd27a' : '#ff9a3a', 0.9).gy = 0; }

/* ---------- planted pods ----------
   A petal pod remembers the pickup it brought (pr.p25), so it shows the crate, gun or tubes until they are taken. */
function pods25Prop(pod) { // the planted pod a pickup lies in, or null
  if (pod.pr25 === undefined) { pod.pr25 = null; for (const pr of POD_PROPS) if (pr.on && pr.kind === 'petal' && pr.x === pod.x && pr.y === pod.y) { pod.pr25 = pr; pod.rot25 = pr.rot; pr.p25 = pod; pr.r25 = pr.rot; pr.k25 = pod.kind === 'supply' ? 's' : pod.weap && pod.weap.def.w2 === 'tube' ? 'g' : 'w'; } }
  const pr = pod.pr25; return pr && pr.on && pr.rot === pod.rot25 ? pr : null; // the pool may have reused it
}
function pl25PodProp(pr) {
  const b = pods25Bio(), own = pr.r25 === pr.rot, pod = own ? pr.p25 : null, here = pod && !pod.used && G.pods.includes(pod);
  let n = 'ship-podsol', i = b * 2 + (pr.rot > Math.PI ? 1 : 0), col = null;
  if (pr.kind === 'petal') { const k = own ? pr.k25 : 'w';
    if (k === 's') { n = 'ship-podsup'; i = b * 2 + (here ? 0 : 1); col = POD25.YEL; }
    else if (k === 'g') { n = 'ship-podgavel'; i = b * 5 + (here ? Math.min(4, 1 + (pod.stock || 0)) : 0); col = POD25.BLU; }
    else { n = 'ship-podwpn'; i = b * 2 + (here && pod.kind === 'weapon' ? 0 : 1); col = POD25.BLU; } }
  if (!pl25Ok(n)) return false;
  pl25Begin(pr.x, pr.y, 0); pl25Fade(pr, pr.x, pr.y, 18, 62); PL25.ga = here || pr.kind !== 'petal' ? 0.85 : 0.4; pl25Cell(n, i, 0, 0, 0, col); pl25End();
}
/* ---------- landed pickups ---------- */
const POD25_PACKS = ['jump', 'supplypack', 'shieldpack', 'dog', 'pavise'];
function pl25Pickup(pod) {
  const pr = pods25Prop(pod); if (!pl25Ok(pod.kind === 'weapon' ? 'kit-case' : pod.kind === 'pack' ? 'kit-packdrop' : 'kit-resupply')) return false;
  if (pod.kind !== 'supply') pods25Ring(pod.x, pod.y, pr ? 42 : 24, 'rgba(79,195,255,' + (0.5 + 0.4 * Math.sin(G.t * 5)) + ')', 2);
  V25Q.add(v25Key(pod.y, 0), drawPickup25, pod);
}
function drawPickup25(pod) {
  const pr = pods25Prop(pod), p = G.player, sh = PL25.shade; let top = 86;
  if (pod.kind === 'pack') { const D = pod.pack.def.drop25, n = D && pl25Ok(D[0]) ? D[0] : 'kit-packdrop', i = n === 'kit-packdrop' ? Math.max(0, POD25_PACKS.indexOf(pod.pack.id)) : D[1]; // on the pod's shelf, or on the ground
    pl25Begin(pod.x, pod.y, 0); if (pr) { PL25.a = pr.fa === undefined || sh ? 1 : pr.fa; if (!sh) pl25Cell(n, i, 0, 8, 30, POD25.YEL); } else { top = 44; pl25Cell(n, i, 0, 0, 0, POD25.YEL); } pl25End(); }
  else if (!pr) { pl25Begin(pod.x, pod.y, 0);
    if (pod.kind !== 'weapon') pl25Cell('kit-resupply', pod.used ? 1 : 0); else { top = pod.near ? 40 : 30; const id = pod.weap.id; pl25Cell('kit-case', (id === 'rocket' || id === 'tube' ? 2 : 0) + (pod.near ? 1 : 0)); }
    pl25End(); }
  if (sh || pod.recovery || pod.kind !== 'weapon' && pod.kind !== 'pack') return; const d = pod.kind === 'weapon' && pod.weap.def;
  if (d) pods25Text((d.w2 ? w2PodTxt(pod.weap, pod) : d.short + ' ' + (pod.weap.ammo + pod.weap.mags * d.mag)) + (pod.near && p.weapons[1] ? ' ' + usePrompt() + ' SWAP' : ''), pod.x, pod.y, top, '#bfe8ff');
  else pods25Text(pod.pack.def.short + (pod.near && p.pack ? ' ' + usePrompt() + ' SWAP' : ''), pod.x, pod.y, top, '#bfe8ff');
}
/* ---------- stratagem beacons: footprint, ring and light column are drawn by drawBeacon ---------- */
function pl25Beacon(b, hy) { if (!pl25Ok('kit-beacon')) return false; V25Q.add(v25Key(b.y + (b.stick ? b.stick.r + 1 : 0), hy), drawBeacon25, b, hy); }
function drawBeacon25(b, hy) {
  const rgb = catRgb(b.c), on = thrStuck(b), K = on ? 1.9 : 1.25, st = on ? b.stick.r * 1.5 : 0, at = on ? thrStuckAt(b) : b; pl25Begin(at.x, at.y, hy + st);
  if (!PL25.shade) { const Y = -(hy + st + (b.landed ? 0 : 7)) * V25.KZ; ctx.translate(0, Y); ctx.rotate(thrBeaconRot(b)); ctx.translate(0, -Y); } // tumbles, bites, stands askew (04n-throw)
  pl25Cell('kit-beacon', 0, 0, 0, 0, 'rgb(' + rgb + ')', K);
  if (!b.landed || Math.sin(G.t * (b.timer < 1 ? 30 : 12)) > 0) { POD25_L[2] = 16 * K; pl25Lamp(0, POD25_L, rgb, 8, 0.8); pl25Lamp(0, POD25_L, '255,255,255', on ? 5 : 2.5, 0.9); }
  pl25End();
}
const POD25_L = [0, 0, 0];
/* ---------- grenades: tumbling in the air, still once they lie ---------- */
const POD25_NADES = ['frag', 'contact', 'firebrand', 'stunnade', 'smokecan'];
function pl25Nade(n) { if (!pl25Ok('kit-nades')) return false; V25Q.add(v25Key(n.y, n.h || 0), drawNade25, n); }
function drawNade25(n) {
  const x = n.x + (n.dx || 0), y = n.y + (n.dy || 0), h = (n.h || 0) + (n.dz || 0), i = Math.max(0, POD25_NADES.indexOf(n.k || 'frag')) * 8 + pl25Yaw(n.spin || 0, 8), lit = thrLit(n); // 04n-throw
  if (!PL25.shade && n.lx !== undefined) thrTrail(n, n.lx, n.ly + v25Lift(groundZ(n.lx, n.ly) + n.lh + 4), x, y + v25Lift(groundZ(x, y) + h + 4));
  pl25Begin(x, y, h); if (lit) PL25.fl = 0.8; pl25Cell('kit-nades', i, 0, 0, 0, null, 1.3); if (lit) { POD25_L[2] = 5; pl25Lamp(0, POD25_L, '255,255,90', 14, 0.8); } pl25End();
}
/* ---------- samples, dropped samples, supply caches, the black box, mines ---------- */
function pl25Sample(sm) { if (!pl25Ok('kit-samples')) return false; V25Q.add(v25Key(sm.y, 0), drawSample25, sm); }
function drawSample25(sm) { pl25Begin(sm.x, sm.y, 0); PL25.ga = 0.6 + 0.35 * Math.sin(G.t * 4 + sm.x); pl25Cell('kit-samples', sm.rare ? 1 : 0, 0, 0, 0, null, 1.4); pl25End(); }
function pl25SampleDrop(sd) { if (!pl25Ok('kit-samples')) return false; const pu = 0.5 + 0.5 * Math.sin(G.t * 6); pods25Ring(sd.x, sd.y, 20 + pu * 4, 'rgba(125,255,138,' + (0.4 + 0.5 * pu) + ')', 2); V25Q.add(v25Key(sd.y, 0), drawSampleDrop25, sd); }
function drawSampleDrop25(sd) { pl25Begin(sd.x, sd.y, 0); pl25Cell('kit-samples', 2, 0, 0, 0, null, 1.15); pl25End(); if (!PL25.shade) pods25Text('SAMPLES', sd.x, sd.y, 34, '#7dff8a'); }
function pl25Cache(c) { if (!pl25Ok(c.open ? 'kit-crate1' : 'kit-crate0')) return false; V25Q.add(v25Key(c.y, 0), drawCache25, c); }
function drawCache25(c) {
  const n = c.open ? 'kit-crate1' : 'kit-crate0', i = pl25Yaw(c.rot, 16); pl25Begin(c.x, c.y, 0); pl25Cell(n, i);
  if (!c.open && Math.sin(G.t * 4 + c.x) > 0) pl25Lamp(i / 16 * TAU, PL25.meta[n].lamp, '157,255,106', 7, 1); pl25End();
}
function pl25Blackbox(bb) { if (!pl25Ok('kit-blackbox')) return false; V25Q.add(v25Key(bb.y, 0), drawBlackbox25, bb); }
function drawBlackbox25(bb) {
  const on = Math.sin(G.t * 5) > 0; pl25Begin(bb.x, bb.y, 0); PL25.ga = on ? 0.9 : 0.15; pl25Cell('kit-blackbox', 0); if (on) pl25Lamp(0, PL25.meta['kit-blackbox'].lamp, '255,58,42', 8, 0.9); pl25End();
  if (!PL25.shade) pods25Text('BLACK BOX', bb.x, bb.y, 28, '#ffd23c');
}
function pl25Mine(m) { if (!pl25Ok('kit-mine')) return false; V25Q.add(v25Key(m.y, 0), drawMine25, m); }
function drawMine25(m) {
  const arm = m.arm > 0, on = arm ? Math.sin(m.blink * 20) > 0 : Math.sin(m.blink * 4) > 0.3; pl25Begin(m.x, m.y, 0); PL25.ga = on && !arm ? 0.9 : 0.1; pl25Cell('kit-mine', 0);
  if (on) pl25Lamp(0, PL25.meta['kit-mine'].lamp, arm ? '255,210,60' : '255,58,50', 8, 0.9); pl25End();
}
/* ---------- extraction pad: the slab is ground, drawn at once (its floodlight masts with it); the console stands ---------- */
function pl25Pad(e, on) {
  if (!pl25Ok('ship-pad', 'ship-padterm')) return false; const i = on ? 1 : 0;
  pl25Begin(e.x, e.y, 0); const was = PL25.shade; PL25.shade = true; pl25Cell('ship-pad', i); PL25.shade = was; PL25.ga = pods25Down() ? 0.2 : 0.85; pl25Cell('ship-pad', i); pl25End(); pl25PadPosts(e); // glow ignores what stands over it: keep it low under the ship
  V25Q.add(v25Key(e.term.y, 0), drawPadTerm25, e.term, on);
}
function pods25Down() { const s = G.shuttle; return !!s && s.h < 45; }
function drawPadTerm25(tm, on) {
  pl25Begin(tm.x, tm.y, 0); PL25.ga = on ? (Math.sin(G.t * 4) > 0 ? 0.9 : 0.35) : 0.4; pl25Cell('ship-padterm', on ? 1 : 0); pl25End();
  if (!PL25.shade && on && G.extractT < 0 && !G.shuttle && !G.arcade) pods25Text('CALL EXTRACTION HERE', tm.x, tm.y, 50, '#ffd23c');
}
/* ---------- what flies: the Heron and the strike jets, queued before the flush so their shadows lie under every body ---------- */
function pl25Air() {
  const s = G.shuttle;
  if (s && pl25Ok('ship-heron')) fallWashQueue(s); // 09b-falls: the ash its engines blow up
  if (s && pl25Ok('ship-heron')) V25Q.add(s.h > 40 ? POD25.TOP : s.y + 55, drawHeron25, s);
  if (G.jets.length && pl25Ok('ship-jet')) for (const j of G.jets) { const d = jetDist25(j); if (inView(j.x + Math.cos(j.ang) * d, j.y + Math.sin(j.ang) * d, 420)) V25Q.add(POD25.TOP + 1, drawJet25, j, d); }
}
function rampKey25(e) { // whoever stands on the ramp (or runs up to it) is in front of the ship; everything else on the pad stays under its hull
  const s = G.shuttle, k = v25Key(e.y, e.z); return s && s.h <= 40 && e.x < s.x - 58 && e.x > s.x - 150 && Math.abs(e.y - s.y) < 56 ? Math.max(k, s.y + 56) : k;
}
function pl25AirDone(n) { return pl25Ok(n); }
const HER25 = { jet: [[-32, 62, 47], [-32, -62, 47]], red: [-20, -74, 88], grn: [-20, 74, 88], gun: [67, 43, 31] };
function drawHeron25(s) {
  const h = heronAt(s).h, p = G.player, P = PL25, fly = h > 45, t = G.t; pl25Begin(s.x, s.y, h); // heronAt (09b-falls): it brakes into the touchdown
  if (P.shade) { P.a = clamp(1 - h / 900, 0.3, 1); pl25Cell('ship-heron', fly ? 0 : s.ramp > 0.5 ? 2 : 1); pl25End(); return; }
  const under = h < 60 && s.state !== 'leave' && !p.dead && p.x > s.x - 62 && p.x < s.x + 150 && p.y > s.y - 125 && p.y < s.y + 55, o = s.fa === undefined ? 1 : s.fa; // see the soldier under the hull
  P.a = s.fa = o + ((under ? 0.5 : 1) - o) * 0.09; P.ga = 0.9;
  if (fly) pl25Cell('ship-heron', 0); else { const a = P.a; if (s.ramp < 1) pl25Cell('ship-heron', 1); if (s.ramp > 0.02) { P.a = a * Math.min(1, s.ramp); pl25Cell('ship-heron', 2); } P.a = a; }
  const k = P.a * (0.45 + 0.55 * Math.min(1, h / 60)) * (0.92 + 0.08 * Math.sin(t * 50));
  for (const m of HER25.jet) { pl25Lamp(0, m, '255,150,60', 30, 0.8 * k); if (fly) pl25Lamp(0, m, '255,235,190', 13, k); }
  if (Math.sin(t * 6) > 0) { pl25Lamp(0, HER25.red, '255,74,58', 9, 0.9 * P.a); pl25Lamp(0, HER25.grn, '106,255,138', 9, 0.9 * P.a); }
  if (s.gunT > 0.06 && s.shots) pl25Lamp(0, HER25.gun, '255,200,120', 16, 0.9 * P.a);
  pl25End();
}
/* the door gunner's rounds start at his gun and come down to the target (called from updateHeron) */
function pl25HeronShot(b, s, t) { b.hz0 = s.h + HER25.gun[2]; b.hzd = Math.max(40, Math.hypot(t.x - b.x, t.y - b.y)); }
if (PL25.on) { const z = pl25ShotZ; pl25ShotZ = b => b.from === 2 && b.hz0 && b.color === '#ffcf5a' && b.z === undefined ? V25.AIM_Z + (b.hz0 - V25.AIM_Z) * Math.max(0, 1 - Math.hypot(b.vx, b.vy) * (b.max - b.life) / b.hzd) : z(b); }
const JET25 = [[-40, 4.1, 0], [-40, -4.1, 0]];
function drawJet25(j, d) {
  const x = j.x + Math.cos(j.ang) * d, y = j.y + Math.sin(j.ang) * d, i = pl25Yaw(j.ang, 32); pl25Begin(x, y, POD25.JET);
  if (PL25.shade) { PL25.a = 0.6; pl25Cell('ship-jet', i, 0, 0, 0, null, 1.2); pl25End(); return; }
  const go = ctx.globalCompositeOperation, flame = () => { ctx.globalCompositeOperation = 'lighter'; for (const m of JET25) { const q = pl25At(j.ang, m, 1.2), l = 52 + Math.random() * 14, z = POD25.JET, qy = q.wy * V25.KY - z * V25.KZ, ux = -Math.cos(j.ang), uy = -Math.sin(j.ang) * V25.KY, n = Math.hypot(ux, uy), nx = -uy / n * 3.2, ny = ux / n * 3.2, qx = q.x, g = ctx.createLinearGradient(qx, qy, qx + ux * l, qy + uy * l);
    g.addColorStop(0, 'rgba(255,240,200,.95)'); g.addColorStop(0.3, 'rgba(255,150,60,.6)'); g.addColorStop(1, 'rgba(255,80,20,0)'); ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(qx + nx, qy + ny); ctx.lineTo(qx + ux * l, qy + uy * l); ctx.lineTo(qx - nx, qy - ny); ctx.closePath(); ctx.fill(); } ctx.globalCompositeOperation = go; };
  const away = Math.sin(j.ang) > 0; if (away) flame(); pl25Cell('ship-jet', i, 0, 0, 0, null, 1.2); if (!away) flame(); // flying toward the camera, the flames are behind it
  pl25End();
}
/* ---------- lights and glow of all this, from renderLighting (08-fx) in place of the flat ones: lamps sit at their real height ---------- */
function pl25PodLights(L, E, w, vis) {
  const t = G.t, p = G.player, g = g25On(), e = w.extract, ex = G.phase === 'exfil', up = (x, y, z) => y + v25Lift(groundZ(x, y) + z);
  if (!g) { // with the light pass, 08g lights falling pods
    if (p.dropT > 0 && p.dropT < 1.1) pods25FallLight(L, E, p); for (const q of G.pods) if (!q.landed) pods25FallLight(L, E, q); }
  for (const q of G.pods) if (q.landed && (q.kind === 'weapon' || q.kind === 'pack')) L(q.x, q.y, 70, '90,190,255', 0.35);
  if (vis(e.x, e.y, 200)) {
    if (ex) { for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, x = e.x + Math.cos(a) * 92, y = e.y + Math.sin(a) * 92; if (k % 3) L(x, y, 110, '255,240,200', 0.5); if (!pods25Down() || k === 1 || k === 2) E(x, up(x, y, k % 3 ? 22 : 5), 9, '255,250,220', 0.9); } L(e.x, e.y, 260, '255,210,80', 0.45 + 0.1 * Math.sin(t * 3)); }
    if (e.term) E(e.term.x, up(e.term.x, e.term.y, 26), 12, '255,210,80', ex ? 0.7 : 0.1); }
  const s = G.shuttle, hh = s ? heronAt(s).h : 0;
  if (s) { for (const m of HER25.jet) E(s.x + m[0], up(s.x, s.y + m[1], hh + m[2]), 26, '255,170,80', hh > 45 ? 0.9 : 0.4);
    if (s.state !== 'leave') for (let k = 0; k < 2; k++) { const a = t * 1.4 + k * Math.PI; L(e.x + Math.cos(a) * 70, e.y + Math.sin(a) * 50, 120, '220,240,255', 0.7); } }
  for (const m of w.samples) if (!m.taken && vis(m.x, m.y, 20)) E(m.x, up(m.x, m.y, 7), 12, m.rare ? '255,150,50' : '120,255,140', 0.45);
  for (const c of w.caches) if (!c.open && vis(c.x, c.y, 20) && Math.sin(t * 4 + c.x) > 0) E(c.x + 9, up(c.x, c.y + 9, 11), 7, '157,255,106', 0.7);
  for (const m of G.mines) if (m.arm <= 0 && Math.sin(m.blink * 4) > 0.3) E(m.x, up(m.x, m.y, 6), 8, '255,60,40', 0.9);
  for (const n of G.nades) if (thrLit(n)) E(n.x, up(n.x, n.y, (n.h || 0) + 5), 10, '255,255,90', 1);
  for (const j of G.jets) { const d = jetDist25(j), ca = Math.cos(j.ang), sa = Math.sin(j.ang), x = j.x + ca * d, y = j.y + sa * d; E(x - ca * 50, up(x, y - sa * 50, POD25.JET), 30, '255,170,90', 1); L(x, y, 160, '255,200,150', 0.3); }
}
function pods25FallLight(L, E, q) { const f = pl25FallK(q), a = pl25FallPt(q.x, q.y, f), x = a.x, y = a.y; lightDisc(x, y, 90 + (1 - f) * 170, '255,170,80', 0.9); E(x, y, 40, '255,190,110', 0.9); }
