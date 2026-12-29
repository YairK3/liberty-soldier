/* ===================== painted art: mission structures, objective objects and points of interest =====================
   Baked offline by tools/bake/objectives.js into assets/painted/obj/ (manifest obj/objectives.json). Every hook returns false while
   an image is loading (or failed, or painted art is off), and the procedural drawing in 07-art / 06b / 06c / 06d runs instead.
   Rotating things (dish, battery gun, shells, shelter, lifter, mast dish, vault, wreck, colonists) use 32-angle (colonists 16) atlases
   lit from the top-left in screen space: the nearest cell is picked and only the remainder of the turn is applied. Live parts
   (screens, blinking lamps, turbine, doors, labels, progress rings) are still drawn on top by code. */
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'objectives', files: () => POBJ.files.map(n => 'obj/' + n) });
const POBJ = {
  files: ['uplink', 'dish', 'pad', 'padglow', 'padterm', 'heron', 'heronglow', 'heronsh', 'heronramp', 'relay', 'relayglow', 'turbine', 'core', 'coreglow',
    'roost', 'roostdead', 'roostglow', 'tower', 'towerdead', 'towerglow', 'heart', 'heartbase', 'heartdead', 'heartglow', 'egg2', 'egg2glow', 'eggdead', 'baitcrate',
    'postcase', 'postplanted', 'blackbox', 'charge', 'shell', 'shelter', 'door', 'liftpad', 'lifter', 'liftersh', 'lifterramp',
    'colonist0', 'colonist1', 'colonist2', 'colonist3', 'colonist4', 'colonist5',
    'batbase', 'batgun', 'sandbag', 'rackslot', 'mastbase', 'mastdish', 'mastdishglow', 'vault', 'vaultdoor', 'vaultglow', 'wreck'],
  // [cell px, columns, world units across a cell, angles]
  dish: [412, 8, 412 / 9, 32], shell: [210, 8, 30, 32], shelter: [750, 4, 150, 16], lifter: [600, 4, 100, 16], liftersh: [150, 4, 100, 16], batgun: [616, 8, 616 / 4.4, 32],
  mastdish: [320, 8, 64, 32], vault: [800, 4, 160, 16], wreck: [660, 4, 120, 16], col: [80, 16, 20, 16],
  sil: {},
};
function pob(n) { return paintOn() ? pimg('obj/' + n) : null; }
function pobImg(g, im, x, y, w, h) { g.drawImage(im, x - w / 2, y - h / 2, w, h); }
/* one cell of an n-angle atlas at world angle ang, centred on (x, y), S world units wide */
function pobAng(g, im, L, ang, x, y, S) {
  const cols = L[1], cell = im.scenery ? im.scenery.width / cols : L[0], n = L[3]; let i = Math.round(ang / TAU * n) % n; if (i < 0) i += n;
  g.save(); g.translate(x, y); g.rotate(ang - i / n * TAU);
  g.drawImage(im.scenery || im, (i % cols) * cell, ((i / cols) | 0) * cell, cell, cell, -S / 2, -S / 2, S, S); g.restore();
}
function pobSil(n) { // white silhouette of a whole image, for hit flashes
  let c = POBJ.sil[n]; if (c) return c; const im = pob(n); if (!im) return null;
  c = document.createElement('canvas'); c.width = im.naturalWidth >> 1; c.height = im.naturalHeight >> 1; const g = c.getContext('2d');
  g.drawImage(im, 0, 0, c.width, c.height); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  return POBJ.sil[n] = c;
}
function pobFlash(n, x, y, w, h, a) { if (a <= 0) return; const s = pobSil(n); if (!s) return; const ga = ctx.globalAlpha; ctx.globalAlpha = ga * Math.min(1, a); pobImg(ctx, s, x, y, w, h); ctx.globalAlpha = ga; }
function paintObj(n, x, y, w, h) { const im = pob(n); if (!im) return false; pobImg(ctx, im, x, y, w, h); return true; }
function pobLabel(txt, x, y, col, px = 12) {
  const active = txt.startsWith(usePrompt()) || txt.startsWith('CALL ');
  ctx.save();
  ctx.globalAlpha *= active ? 1 : 0.72;
  ctx.textAlign = 'center';
  ctx.font = '700 ' + (active ? px : px * 0.82) + 'px "Barlow Condensed", sans-serif';
  if (V25.on) { ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(0,0,0,.75)'; ctx.strokeText(txt, x, y); } // yellow on sunlit sand can't be read without an edge
  ctx.fillStyle = col;
  ctx.fillText(txt, x, y);
  ctx.restore();
}

/* ---------- uplink terminal ---------- */
function paintTerminal(t) {
  const pad = pob('uplink'), dish = pob('dish'); if (!pad || !dish) return false;
  const x = t.x, y = t.y, P = 38;
  pobImg(ctx, pad, x, y, 112, 112);
  const scr = t.done ? '#50dc8c' : t.unlocked ? '#4fc3ff' : (Math.sin(G.t * 4) > 0 ? '#ffd23c' : '#7a6a20');
  ctx.globalAlpha = 0.9; ctx.fillStyle = scr; ctx.fillRect(x - 19, y + 11, 16, 8); ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(0,0,0,.35)'; for (let k = 0; k < 4; k++) ctx.fillRect(x - 19, y + 11.5 + k * 2, 16, 0.6);
  ctx.fillStyle = 'rgba(255,255,255,.22)'; ctx.fillRect(x - 19, y + 11, 16, 1);
  const da = t.done ? 0.6 : t.unlocked ? G.t * 0.8 : 0.2;
  pobAng(ctx, dish, POBJ.dish, da, x + 12, y - 10, POBJ.dish[2]);
  const on = t.done || Math.sin(G.t * 5) > 0;
  ctx.fillStyle = t.done ? '#5aff9a' : on ? '#ff3a2a' : '#5a1410';
  ctx.beginPath(); ctx.arc(x + P - 5, y - P + 10, 1.9, 0, TAU); ctx.arc(x - P + 10, y + P - 5, 1.9, 0, TAU); ctx.fill();
  if (on) { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(x + P - 5.5, y - P + 9.5, 0.6, 0, TAU); ctx.arc(x - P + 9.5, y + P - 5.5, 0.6, 0, TAU); ctx.fill(); }
  ctx.font = 'bold 13px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillText(t.label, x - 10, y + 37); ctx.fillStyle = '#e8ecf1'; ctx.fillText(t.label, x - 11, y + 36);
  if (t.done) drawBeam(x + 12, y - 10, '120,255,170', 0.35);
  else if (t.inside && !t.unlocked && !G.termPanel) pobLabel(usePrompt() + ' ACTIVATE UPLINK', x, y - P - 12, '#ffd23c', 14);
  return true;
}
/* ---------- extraction pad ---------- */
function paintExtractPad(e, on) {
  const pad = pob('pad'), tmi = pob('padterm'); if (!pad || !tmi) return false;
  const R = 96; pobImg(ctx, pad, e.x, e.y, 232, 232);
  if (!on) { ctx.fillStyle = 'rgba(20,20,18,.55)'; for (const k of [0, 1, 3, 4]) { const a = k / 6 * TAU; ctx.beginPath(); ctx.arc(e.x + Math.cos(a) * (R - 8), e.y + Math.sin(a) * (R - 8), 2.8, 0, TAU); ctx.fill(); } }
  else { ctx.fillStyle = '#fff6d0'; for (const k of [0, 1, 3, 4]) { const a = k / 6 * TAU; ctx.beginPath(); ctx.arc(e.x + Math.cos(a) * (R - 8), e.y + Math.sin(a) * (R - 8), 2.2, 0, TAU); ctx.fill(); } }
  const tm = e.term; pobImg(ctx, tmi, tm.x, tm.y, 34, 30);
  ctx.fillStyle = on ? (Math.sin(G.t * 4) > 0 ? '#ffd23c' : '#9a7a20') : '#2a2a24'; ctx.fillRect(tm.x - 8, tm.y - 6, 16, 8);
  ctx.fillStyle = 'rgba(0,0,0,.3)'; for (let k = 0; k < 3; k++) ctx.fillRect(tm.x - 8, tm.y - 5 + k * 2.5, 16, 0.5);
  if (on && G.extractT < 0 && !G.shuttle) pobLabel('CALL EXTRACTION HERE', tm.x, tm.y - 16, '#ffd23c', 13);
  return true;
}
/* ---------- the Heron dropship (nose +x) ---------- */
function paintHeron(s) {
  const im = pob('heron'), sh = pob('heronsh'), rp = pob('heronramp'); if (!im || !sh || !rp) return false;
  const x = s.x, y = s.y, h = s.h, lift = h * 0.35, sc = 1 + h / 1500;
  ctx.globalAlpha = clamp(0.62 - h / 1400, 0.14, 0.62); ctx.drawImage(sh, x + h * 0.3 - 88 * sc, y + h * 0.4 + 6 - 70 * sc, 176 * sc, 140 * sc); ctx.globalAlpha = 1;
  ctx.save(); ctx.translate(x, y - lift); ctx.scale(sc, sc);
  if (s.ramp > 0.01) ctx.drawImage(rp, -62 - 34 * s.ramp - 1, -14, 36 * s.ramp, 28);
  ctx.drawImage(im, -88, -70, 176, 140);
  const blink = Math.sin(G.t * 6) > 0; if (blink) { ctx.fillStyle = '#ff4a3a'; ctx.beginPath(); ctx.arc(-66, -15, 0.9, 0, TAU); ctx.arc(26, -59, 0.9, 0, TAU); ctx.fill(); ctx.fillStyle = '#6aff8a'; ctx.beginPath(); ctx.arc(-66, 15, 0.9, 0, TAU); ctx.arc(26, 59, 0.9, 0, TAU); ctx.fill(); }
  ctx.globalCompositeOperation = 'lighter'; const k = 0.6 + 0.4 * Math.min(1, h / 120);
  ctx.globalAlpha = k; for (let sd = -1; sd <= 1; sd += 2) ctx.drawImage(lightSprite('255,160,70'), -6, sd * 48 - 16, 32, 32);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.restore(); return true;
}
/* ---------- Warden relay and cores ---------- */
function paintGenerator(g) {
  const im = pob('relay'), tb = pob('turbine'); if (!im || !tb) return false;
  const t = G.t, col = g.done ? '80,220,140' : '79,195,255';
  pobImg(ctx, im, g.x, g.y, 104, 96);
  const spin = g.done ? t * 6 : g.active ? t * (1 + g.spin * 5) : 0.4;
  ctx.save(); ctx.translate(g.x, g.y - 4); ctx.rotate(spin); ctx.drawImage(tb, -16, -16, 32, 32); ctx.restore();
  if (g.done || g.active) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.35; ctx.drawImage(lightSprite(col), g.x - 14, g.y - 18, 28, 28); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  const core = pob('core');
  for (let k = 0; k < 3; k++) { const sx = g.x - 20 + k * 20, sy = g.y + 18;
    if (k < g.cells) { if (core) ctx.drawImage(core, sx - 5, sy - 6.5, 10, 13); else { ctx.fillStyle = '#5affc8'; ctx.fillRect(sx - 3, sy - 2, 6, 4); } } }
  if (d2(G.player.x, G.player.y, g.x, g.y) < 260 * 260) pobLabel(g.done ? 'WARDEN RELAY ONLINE' : 'WARDEN RELAY ' + g.cells + '/3', g.x, g.y - 40, 'rgb(' + col + ')', 11);
  return true;
}
function paintCell(x, y, s) { const im = pob('core'); if (!im) return false; ctx.drawImage(im, x - 10 * s, y - 13 * s, 20 * s, 26 * s); return true; }
/* ---------- brood farm eggs, listening post, black box ---------- */
function paintEgg(e, t, cl) {
  const im = pob(e.dead ? 'eggdead' : 'egg2'); if (!im) return false;
  const s = e.dead ? 1 : 1 + 0.06 * Math.sin(t * 3 + e.ph) * (cl.warned ? 2.5 : 1), k = e.r / 12 * s;
  pobImg(ctx, im, e.x, e.y, 34 * k, 38 * k);
  if (!e.dead && e.flash > 0) pobFlash(e.dead ? 'eggdead' : 'egg2', e.x, e.y, 34 * k, 38 * k, e.flash * 8);
  return true;
}
function paintPost(po) { return po.done ? paintObj('postplanted', po.x, po.y - 9, 34, 46) : paintObj('postcase', po.x, po.y, 30, 20); }
/* ---------- Belfry spire and spore tower (drawn rising up the screen) ---------- */
function paintRoost(ro) {
  const im = pob(ro.dead ? 'roostdead' : 'roost'); if (!im) return false;
  ctx.drawImage(im, ro.x - 90, ro.y - 150, 180, 240); if (ro.dead) return true;
  const t = G.t, H = 95, pu = 0.6 + 0.4 * Math.sin(t * 2.6 + ro.ph);
  if (ro.flash > 0) { const s = pobSil('roost'); if (s) { ctx.globalAlpha = Math.min(1, ro.flash * 6) * 0.8; ctx.drawImage(s, ro.x - 90, ro.y - 150, 180, 240); ctx.globalAlpha = 1; } }
  const cx = ro.x + H * 0.06 + 4, cy = ro.y - H;
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.5 * pu; ctx.drawImage(lightSprite('255,150,90'), cx - 14, cy - 12, 28, 24); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(40,20,10,.75)';
  for (let k = 0; k < 6; k++) { const a = t * (0.8 + k * 0.07) + k * 1.05 + ro.ph, rr = 70 + (k % 3) * 22, x = cx + Math.cos(a) * rr, y = cy - 30 + Math.sin(a) * rr * 0.45, w = 5 + Math.abs(Math.sin(t * 14 + k)) * 3;
    ctx.beginPath(); ctx.moveTo(x - w, y - 2); ctx.quadraticCurveTo(x - w * 0.4, y - 3, x, y + 1); ctx.quadraticCurveTo(x + w * 0.4, y - 3, x + w, y - 2); ctx.quadraticCurveTo(x, y + 0.5, x - w, y - 2); ctx.fill(); }
  if (ro.hp < ro.max) bar(ro.x, ro.y - H - 30, 70, ro.hp / ro.max, '#ff8a5a');
  if (d2(G.player.x, G.player.y, ro.x, ro.y) < 700 * 700) pobLabel('BELFRY', ro.x, ro.y - H - 38, '#ff8a5a');
  return true;
}
function paintTower(t) {
  const im = pob(t.dead ? 'towerdead' : 'tower'); if (!im) return false;
  ctx.drawImage(im, t.x - 65, t.y - 90, 130, 150); if (t.dead) return true;
  const pu = 0.6 + 0.4 * Math.sin(G.t * 3 + t.ph);
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.45 + 0.35 * pu; ctx.drawImage(lightSprite('255,140,40'), t.x + 12 - 13, t.y - 44 - 13, 26, 26); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  if (t.flash > 0) { pobFlash('tower', t.x, t.y - 15, 130, 150, t.flash * 6); t.flash -= 1 / 60; }
  if (t.hp < t.max) bar(t.x, t.y - 66, 70, t.hp / t.max, '#ff9a3a');
  pobLabel('SPORE TOWER', t.x, t.y - 74, '#ff9a3a');
  return true;
}
/* ---------- evacuation: shelter, lift pad and lifter, colonists ---------- */
function paintShelter(E) {
  const im = pob('shelter'), dr = pob('door'), con = pob('padterm'); if (!im || !dr || !con) return false;
  const t = G.t, p = G.player, op = E.doorT || 0;
  pobAng(ctx, im, POBJ.shelter, E.ang, E.x, E.y, POBJ.shelter[2]);
  ctx.save(); ctx.translate(E.x, E.y); ctx.rotate(E.ang);
  const lh = 20 - op * 18; if (lh > 0.3) { ctx.drawImage(dr, 36.5, -21, 12, lh + 2); ctx.save(); ctx.scale(1, -1); ctx.drawImage(dr, 36.5, -21, 12, lh + 2); ctx.restore(); }
  ctx.fillStyle = E.open ? '#5aff8a' : '#ff5a3c'; ctx.beginPath(); ctx.arc(44, -25, 2.4, 0, TAU); ctx.fill();
  ctx.fillStyle = Math.sin(t * 4) > 0 ? '#ff5a3c' : '#5a2a1e'; ctx.beginPath(); ctx.arc(-38, 30, 1.8, 0, TAU); ctx.fill();
  ctx.restore();
  const c = E.con, near = d2(p.x, p.y, c.x, c.y) < 46 * 46;
  ctx.drawImage(con, c.x - 14, c.y - 12.5, 28, 25);
  ctx.fillStyle = E.open ? '#5aff8a' : E.unlocked ? '#9ad8ff' : (Math.sin(t * 5) > 0 ? '#ffd23c' : '#8a6a1a'); ctx.fillRect(c.x - 6.5, c.y - 5, 13, 6.5);
  ctx.fillStyle = 'rgba(0,0,0,.3)'; for (let k = 0; k < 3; k++) ctx.fillRect(c.x - 6.5, c.y - 4.2 + k * 2.2, 13, 0.45);
  if (!E.open && !G.termPanel && d2(p.x, p.y, E.x, E.y) < 300 * 300) pobLabel(near ? usePrompt() + ' OPEN THE SHELTER' : 'SHELTER CONSOLE', c.x, c.y - 16, '#ffd23c');
  if (E.open && E.left > 0 && d2(p.x, p.y, E.x, E.y) < 400 * 400) pobLabel(E.left + ' INSIDE', E.x, E.y - 52, '#9ad8ff');
  return true;
}
function paintLiftPad(E) {
  const pad = pob('liftpad'), lfi = pob('lifter'), lsh = pob('liftersh'), rp = pob('lifterramp'); if (!pad || !lfi || !lsh || !rp) return false;
  const t = G.t, P = E.pad, lf = E.lift;
  pobImg(ctx, pad, P.x, P.y, 134, 134);
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; if (((t * 4) | 0) % 8 !== k) continue; ctx.fillStyle = '#fff2a0'; ctx.beginPath(); ctx.arc(P.x + Math.cos(a) * 57, P.y + Math.sin(a) * 57, 2.2, 0, TAU); ctx.fill(); }
  for (const c of E.cols) if (c.st === 'board') drawColonist(c);
  const label = () => { if (d2(G.player.x, G.player.y, P.x, P.y) < 450 * 450 && E.open) pobLabel('LIFTER PAD', P.x, P.y - 70, '#9ad8ff'); };
  let h = 0, dx = 0;
  if (lf.st === 'up') { h = lf.t * lf.t * 60; dx = lf.t * lf.t * 40; }
  else if (lf.st === 'away' || lf.st === 'gone') { label(); return true; }
  else if (lf.st === 'back') { const k = Math.max(0, 2.2 - lf.t); h = k * k * 60; dx = -k * k * 40; }
  const ca = Math.cos(E.ang), sa = Math.sin(E.ang), x = P.x + 8 * ca + dx * -sa, y = P.y + 8 * sa + dx * ca, s = 1 + h / 400;
  ctx.globalAlpha = Math.max(0.2, 0.6 - h / 400); pobAng(ctx, lsh, POBJ.liftersh, E.ang, x + 6 + h * 0.3, y + 8 + h * 0.2, 100); ctx.globalAlpha = 1;
  if (lf.st === 'down') { ctx.save(); ctx.translate(x, y); ctx.rotate(E.ang); ctx.drawImage(rp, -50, -8, 16, 16); ctx.restore(); }
  pobAng(ctx, lfi, POBJ.lifter, E.ang, x, y - h, 100 * s);
  ctx.save(); ctx.translate(x, y - h); ctx.rotate(E.ang); ctx.scale(s, s);
  if (h > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.8; for (const ey of [-17, 17]) ctx.drawImage(lightSprite('255,170,80'), 6, ey - 12, 24, 24); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  ctx.fillStyle = Math.sin(t * 6) > 0 ? '#ff4a3a' : '#5aff8a'; ctx.beginPath(); ctx.arc(-34, -10, 1.2, 0, TAU); ctx.arc(-34, 10, 1.2, 0, TAU); ctx.fill();
  ctx.restore(); label(); return true;
}
function paintColonist(c) {
  const si = Math.max(0, COL_SUIT.indexOf(c.suit)), im = pob('colonist' + si); if (!im) return false;
  const L = POBJ.col, t = G.t;
  let x, y, ang, fr;
  if (c.st === 'dead') { const f = clamp(1 - (c.deadT - 20) / 10, 0, 1); if (f <= 0) return true; ctx.globalAlpha = f; x = c.x; y = c.y; ang = c.ang + 1.2; fr = 4; }
  else { const board = c.st === 'board', cower = c.scare > 0 && !board; x = board ? c.bx : c.x; y = board ? c.by : c.y;
    const sp = board ? 0 : Math.hypot(c.vx, c.vy), sw = Math.sin(c.anim * 3) * Math.min(1, sp / 60);
    if (cower) x += Math.sin(t * 50) * 0.8; ang = board ? Math.PI + (G.world.evac ? G.world.evac.ang : 0) : c.ang; fr = cower ? 3 : sw < -0.33 ? 0 : sw > 0.33 ? 2 : 1; }
  const n = 16; let i = Math.round(ang / TAU * n) % n; if (i < 0) i += n; const row = fr * 2 + (c.hood ? 1 : 0), S = L[2];
  ctx.save(); ctx.translate(x, y); ctx.rotate(ang - i / n * TAU); ctx.drawImage(im, i * L[0], row * L[0], L[0], L[0], -S / 2, -S / 2, S, S);
  if (c.flash > 0 && c.st !== 'dead') { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, c.flash * 6); ctx.drawImage(im, i * L[0], row * L[0], L[0], L[0], -S / 2, -S / 2, S, S); ctx.globalCompositeOperation = 'source-over'; }
  ctx.restore(); ctx.globalAlpha = 1;
  if (c.st === 'dead') return true;
  const board = c.st === 'board';
  if (!board && c.hp < 50) { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x - 8, y - 15, 16, 3); ctx.fillStyle = c.hp > 20 ? '#9ad8ff' : '#ff6a4a'; ctx.fillRect(x - 8, y - 15, 16 * clamp(c.hp / 50, 0, 1), 3); }
  if (c.scare > 0 && !board) { ctx.fillStyle = '#fff2a0'; ctx.textAlign = 'center'; ctx.font = '800 12px "Barlow Condensed", sans-serif'; ctx.fillText('!', x, y - 17); }
  return true;
}
/* ---------- brood heart and the Sunder charge ---------- */
function paintHeart(H) {
  const base = pob('heartbase'), body = pob('heart'), dead = pob('heartdead'); if (!base || !body || !dead) return false;
  const t = G.t, beat = Math.pow(Math.max(0, Math.sin(t * 3.2 + H.ph)), 6), s = 1 + beat * 0.07;
  pobImg(ctx, base, H.x, H.y, 220, 210);
  if (H.dead) { pobImg(ctx, dead, H.x, H.y, 110, 100); return true; }
  pobImg(ctx, body, H.x, H.y, 120 * s, 110 * s);
  if (H.flash > 0) pobFlash('heart', H.x, H.y, 120 * s, 110 * s, H.flash * 6);
  ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.25 + beat * 0.6; ctx.drawImage(lightSprite('255,170,120'), H.x - 3 - 16, H.y - 4 - 16, 32, 32); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  if (d2(G.player.x, G.player.y, H.x, H.y) < 600 * 600) pobLabel('BROOD HEART', H.x, H.y - H.r - 26, '#ff9a6a', 13);
  return true;
}
/* ---------- points of interest ---------- */
function paintShell(s) { const im = pob('shell'); if (!im) return false; pobAng(ctx, im, POBJ.shell, s.rot, s.x, s.y, 30); return true; }
function paintShellHeld() { const im = pob('shell'); if (!im) return false; ctx.save(); ctx.translate(-13, 0); ctx.rotate(Math.PI / 2); ctx.drawImage(im, 0, 0, 210, 210, -12.3, -12.3, 24.5, 24.5); ctx.restore(); return true; }
function paintBattery(q) {
  const base = pob('batbase'), gun = pob('batgun'), sb = pob('sandbag'), rk = pob('rackslot'), sh = pob('shell'); if (!base || !gun || !sb || !rk || !sh) return false;
  const t = G.t, p = G.player;
  pobImg(ctx, base, q.x, q.y, 130, 130);
  for (let k = 0; k < 11; k++) { const a = q.ang + Math.PI * 0.55 + k / 10 * Math.PI * 0.9, sx = q.x + Math.cos(a) * 58, sy = q.y + Math.sin(a) * 58;
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(a + Math.PI / 2); ctx.drawImage(sb, -8.5, -6, 17, 12.75); ctx.restore(); }
  const ra = q.ang + Math.PI;
  for (let k = 0; k < SHELLS; k++) { const o = (k - 1) * 13, rx = q.x + Math.cos(ra) * 34 - Math.sin(ra) * o, ry = q.y + Math.sin(ra) * 34 + Math.cos(ra) * o;
    ctx.save(); ctx.translate(rx, ry); ctx.rotate(ra + Math.PI / 2); ctx.drawImage(rk, -6, -11, 12, 22); ctx.restore();
    if (k < q.loaded) pobAng(ctx, sh, POBJ.shell, ra, rx, ry, 30 * 16 / 22);
    else { ctx.save(); ctx.translate(rx, ry); ctx.rotate(ra + Math.PI / 2); ctx.strokeStyle = 'rgba(255,178,74,' + (0.3 + 0.3 * Math.sin(t * 4 + k)) + ')'; ctx.lineWidth = 1; ctx.strokeRect(-3.5, -8, 7, 16); ctx.restore(); } }
  const kb = q.kick * 10, ca = Math.cos(q.aim), sa = Math.sin(q.aim);
  pobAng(ctx, gun, POBJ.batgun, q.aim, q.x - ca * kb, q.y - sa * kb, POBJ.batgun[2]);
  ctx.fillStyle = q.done ? '#ffb24a' : '#4a2a1a'; ctx.beginPath(); ctx.arc(q.x - ca * (10 + kb), q.y - sa * (10 + kb), 2.6, 0, TAU); ctx.fill();
  if (q.flash > 0) { ctx.strokeStyle = 'rgba(255,200,120,' + q.flash * 3 + ')'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(q.x, q.y, 30, 0, TAU); ctx.stroke(); }
  if (d2(p.x, p.y, q.x, q.y) < 340 * 340) poiLabel(q, q.done ? (G.bonus.salvo > 0 ? 'BATTERY READY · SALVO ' + G.bonus.salvo : 'GUN BATTERY') : 'GUN BATTERY ' + q.loaded + '/' + SHELLS + (poiCarried() ? ' · LOAD IT' : ' · FIND SHELLS'), -66);
  return true;
}
function paintMast(q) {
  const base = pob('mastbase'), dish = pob('mastdish'); if (!base || !dish) return false;
  const t = G.t, p = G.player, live = q.on || q.done, spin = q.done ? t * 1.6 : q.on ? t * (0.5 + q.prog * 3) : 0.6;
  if (q.on && !q.done) {
    ctx.strokeStyle = 'rgba(127,224,255,.3)'; ctx.lineWidth = 2; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -t * 20; ctx.beginPath(); ctx.arc(q.x, q.y, MAST_HOLD, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  }
  pobImg(ctx, base, q.x, q.y, 116, 104);
  ctx.fillStyle = q.done ? '#5aff8a' : q.on ? '#7fe0ff' : (Math.sin(t * 5) > 0 ? '#ffd23c' : '#6a5a1a'); ctx.fillRect(q.x + 35, q.y - 1, 8, 5);
  pobAng(ctx, dish, POBJ.mastdish, spin, q.x, q.y - 6, 64);
  const lx = q.x + Math.sin(spin) * 18, ly = q.y - 6 - Math.cos(spin) * 18;
  ctx.fillStyle = live ? '#7fe0ff' : '#33454e'; ctx.beginPath(); ctx.arc(lx, ly, 2.2, 0, TAU); ctx.fill();
  if (q.on && !q.done) { ctx.strokeStyle = '#7fe0ff'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(q.x, q.y, 44, -Math.PI / 2, -Math.PI / 2 + q.prog * TAU); ctx.stroke(); }
  if (q.done && live) { const r = ((t * 120) % 420); ctx.strokeStyle = 'rgba(127,224,255,' + (0.6 * (1 - r / 420)) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, TAU); ctx.stroke(); }
  const dd = d2(p.x, p.y, q.x, q.y);
  if (!q.on && !q.done && dd < 300 * 300) poiLabel(q, dd < 64 * 64 ? usePrompt() + ' POWER THE MAST' : 'SOUNDING MAST', -44);
  else if (q.done && dd < 300 * 300) poiLabel(q, 'MAST ONLINE', -44);
  return true;
}
function paintVault(q) {
  const im = pob('vault'), dr = pob('vaultdoor'); if (!im || !dr) return false;
  const t = G.t, p = G.player, op = q.openT || 0;
  pobAng(ctx, im, POBJ.vault, q.ang, q.x, q.y, 160);
  ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.ang);
  if (q.open) { const gl = ctx.createRadialGradient(44, 0, 2, 44, 0, 18); gl.addColorStop(0, 'rgba(224,184,255,.8)'); gl.addColorStop(1, 'rgba(60,30,80,0)'); ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(44, 0, 18, 0, TAU); ctx.fill(); }
  ctx.save(); ctx.translate(44 + op * 10, op * 30); ctx.rotate(op * 1.4); ctx.rotate(-q.ang - op * 1.4); // the door keeps the screen-space light
  ctx.drawImage(dr, -20, -20, 40, 40);
  if (q.flash > 0) { ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = Math.min(1, q.flash * 5); ctx.drawImage(dr, -20, -20, 40, 40); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; }
  ctx.rotate(q.ang + op * 1.4);
  if (!q.open) { const dmg = 1 - clamp(q.hp / VAULT_HP, 0, 1); ctx.strokeStyle = 'rgba(20,16,12,.85)'; ctx.lineWidth = 1.2;
    for (let k = 0; k < Math.ceil(dmg * 5); k++) { const a = k * 1.9 + 0.4; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4); ctx.lineTo(Math.cos(a + 0.3) * 10, Math.sin(a + 0.3) * 10); ctx.lineTo(Math.cos(a) * 16, Math.sin(a) * 16); ctx.stroke(); } }
  ctx.restore();
  ctx.fillStyle = q.open ? '#5aff8a' : G.poiScan ? (Math.sin(t * 5) > 0 ? '#e0b8ff' : '#5a3a6a') : '#ff4a3a'; ctx.beginPath(); ctx.arc(36, -24, 2, 0, TAU); ctx.fill();
  ctx.restore();
  const dd = d2(p.x, p.y, q.x, q.y);
  if (dd < 320 * 320 && !G.termPanel) { if (q.open) poiLabel(q, 'STRONGBOX · OPEN', -56); else poiLabel(q, dd < 82 * 82 ? (G.poiScan ? usePrompt() + ' ENTER THE CODE' : 'SEALED · USE EXPLOSIVES') : 'WARDEN STRONGBOX', -56); }
  return true;
}
function paintWreck(q) {
  const im = pob('wreck'); if (!im) return false;
  const t = G.t, p = G.player;
  ctx.fillStyle = 'rgba(20,16,12,.4)'; ctx.beginPath(); ctx.ellipse(q.x - Math.cos(q.ang) * 50, q.y - Math.sin(q.ang) * 50, 70, 30, q.ang, 0, TAU); ctx.fill();
  pobAng(ctx, im, POBJ.wreck, q.ang, q.x, q.y, 120);
  if (!q.done && Math.sin(t * 9 + q.ang) > 0.3) { ctx.fillStyle = '#ffb04a'; ctx.beginPath(); ctx.arc(q.x - Math.cos(q.ang) * 28, q.y - Math.sin(q.ang) * 28, 1.6, 0, TAU); ctx.fill(); }
  if (q.on && !q.done) { ctx.strokeStyle = '#b8e08a'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(q.x, q.y, 48, -Math.PI / 2, -Math.PI / 2 + q.prog * TAU); ctx.stroke(); }
  const dd = d2(p.x, p.y, q.x, q.y);
  if (dd < 300 * 300) poiLabel(q, q.done ? 'COURIER · EMPTY' : q.on ? 'SEARCHING…' : dd < 70 * 70 ? usePrompt() + ' SEARCH THE WRECK' : 'DOWNED COURIER', -48);
  return true;
}
/* ---------- glow-map contributions (from renderLighting; gg is in world units, additive) ---------- */
function pobGlow(gg, n, rgb, a, x, y, w, h) { if (a <= 0.01 || !pob(n)) return; const c = pTint('obj/' + n, rgb); if (!c) return; gg.globalAlpha = Math.min(1, a); gg.drawImage(c, x - w / 2, y - h / 2, w, h); }
function paintGlowObjectives(gg, w, vis) {
  if (!paintOn()) return;
  const t = G.t, go = gg.globalCompositeOperation; gg.globalCompositeOperation = 'lighter';
  const e = w.extract; if (!V25.on && e && G.phase === 'exfil' && vis(e.x, e.y, 120) && pob('pad')) pobGlow(gg, 'padglow', '255,235,180', 0.8, e.x, e.y, 232, 232);
  const own = V25.on && PL25.ready; // 07p-mission25 brings the glow of the relay, cores, mast and vault
  const g = w.gen; if (!own && g && vis(g.x, g.y, 60) && pob('relay')) pobGlow(gg, 'relayglow', g.done ? '80,230,150' : '80,190,255', g.done ? 0.9 : g.active ? 0.6 + 0.3 * Math.sin(t * 4) : 0.25, g.x, g.y, 104, 96);
  if (!own && w.cells && pob('core')) for (const c of w.cells) if (!c.carried && !c.delivered && vis(c.x, c.y, 20)) pobGlow(gg, 'coreglow', '90,255,200', 0.6 + 0.3 * Math.sin(t * 5), c.x, c.y, 20, 26);
  const s = G.shuttle; if (!V25.on && s && pob('heron')) { const sc = 1 + s.h / 1500; gg.save(); gg.translate(s.x, s.y - s.h * 0.35); gg.scale(sc, sc); pobGlow(gg, 'heronglow', '255,150,70', 0.9, 0, 0, 176, 140); gg.restore(); }
  const b25 = V25.on && brood25On(); // 07r-brood25 brings the glow of these four
  const ro = w.roost; if (!b25 && ro && !ro.dead && vis(ro.x, ro.y - 60, 140) && pob('roost')) pobGlow(gg, 'roostglow', '255,140,80', 0.6 + 0.3 * Math.sin(t * 2.6 + ro.ph), ro.x, ro.y - 30, 180, 240);
  const tw = w.tower; if (!b25 && tw && !tw.dead && vis(tw.x, tw.y, 90) && pob('tower')) pobGlow(gg, 'towerglow', '255,140,40', 0.6 + 0.3 * Math.sin(t * 3 + tw.ph), tw.x, tw.y - 15, 130, 150);
  const H = w.heart; if (!b25 && H && !H.dead && vis(H.x, H.y, 80) && pob('heart')) { const beat = Math.pow(Math.max(0, Math.sin(t * 3.2 + H.ph)), 6), k = 1 + beat * 0.07; pobGlow(gg, 'heartglow', '255,120,90', 0.4 + beat * 0.6, H.x, H.y, 120 * k, 110 * k); }
  const cl = w.clutch; if (!b25 && cl && vis(cl.x, cl.y, 90) && pob('egg2')) for (const eg of cl.eggs) if (!eg.dead) { const k = eg.r / 12; pobGlow(gg, 'egg2glow', '170,230,80', 0.45 + 0.25 * Math.sin(t * 4 + eg.ph), eg.x, eg.y, 34 * k, 38 * k); }
  if (!own && w.pois) for (const q of w.pois) {
    if (q.k === 'mast' && vis(q.x, q.y, 70) && pob('mastdish')) { const c = pTint('obj/mastdishglow', '127,224,255'); if (c) { const spin = q.done ? t * 1.6 : q.on ? t * (0.5 + q.prog * 3) : 0.6; gg.globalAlpha = q.on || q.done ? 1 : 0.25; pobAng(gg, c, POBJ.mastdish, spin, q.x, q.y - 6, 64); } }
    else if (q.k === 'vault' && vis(q.x, q.y, 90) && pob('vault')) { const c = pTint('obj/vaultglow', '224,184,255'); if (c) { gg.globalAlpha = q.open ? 0.9 : 0.35 + 0.15 * Math.sin(t * 2); pobAng(gg, c, POBJ.vault, q.ang, q.x, q.y, 160); } }
  }
  gg.globalAlpha = 1; gg.globalCompositeOperation = go;
}
