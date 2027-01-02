/* ---------- SHIP: the upgrades of the destroyer ----------
   One page: the ship across the whole screen with the picked module's part lit, what its next tier gives, UPGRADE, and
   the 11 modules in a row (stern to bow, as they sit in the hull). Rules and prices: SHIP_MODULES and SHIP_TIER_COST
   (02-data), moduleLvl (04-entities), SAVE.ship. A click on a part of the ship picks its module too. Styles: ship.css.
   Keys (the frame's onKey): left / right pick, up / down move between the row and UPGRADE, Enter buys. */
/* module: [short name, what tier 1, 2 and 3 each add to what you have]. Short lines, number first; they mirror the
   hooks in 04-entities, 05-callins, 06-mission and 12-gear (grep moduleLvl / hasModule) */
const SM_MODS = {
  logistics: ['Logistics', '−25% resupply cooldown', 'Resupply heals you to full', '×2 supply cache loot'],
  medical: ['Medical', 'Stims refill stamina', '+2 HP/s, up to 50 HP', '+2 stims'],
  armory: ['Armory', '+1 grenade, +1 stim', '+1 grenade, +1 stim', '+30% grenade blast'],
  robotics: ['Robotics', '+50% sentry and shield time', '+20% sentry ammo, +25% mine blast', '+30% sentry fire rate'],
  engineering: ['Engineering', '+1 support weapon magazine', '+25% backpack capacity', '−25% support weapon reload'],
  hangar: ['Hangar', '+1 use per jet strike', '+1 use per jet strike', '−30% jet rearm time'],
  hellpod: ['Hellpods', '−40% pod countdown', 'Pods stun and crush wider', '−2 s respawn'],
  bridge: ['Bridge', ...[30, 30, 30].map(s => () => '−' + Math.round(s * smRecover()) + ' s reinforcement timer')],
  scramblers: ['Scramblers', '+25% time to be spotted', '−15% enemy sight', '−30% gunshot noise'],
  cannons: ['Cannons', '−10% stratagem cooldown', '−9% stratagem cooldown', '−9% stratagem cooldown'],
  targeting: ['Targeting', '+10% strike area', '+10% strike area', '+25% strike damage'],
};
const SM_IDS = Object.keys(SM_MODS).filter(id => SHIP_MODULES.some(m => m.id === id)).concat(SHIP_MODULES.map(m => m.id).filter(id => !SM_MODS[id]));
/* the reinforce timer multiplier (reinforceTime in 06-mission) at the chosen difficulty, with the veteran perk */
const smRecover = () => (DIFFS[SAVE.difficulty] || {}).recover * (hasPerk('reinf') ? 0.8 : 1) || 1;
const smName = id => (SM_MODS[id] || [SHIP_MODULES.find(m => m.id === id).name])[0];
const smNext = id => { const L = moduleLvl(id); if (L >= 3) return ''; const v = SM_MODS[id] ? SM_MODS[id][L + 1] : SHIP_MODULES.find(m => m.id === id).tiers[L]; return typeof v === 'function' ? v() : v; };
const smCost = id => SHIP_TIER_COST[moduleLvl(id)] || null;
let smPick = 'engineering';

const smPips = L => [1, 2, 3].map(t => '<i' + (t <= L ? ' class="on"' : '') + '></i>').join('');
function smHtml() {
  return '<div class="t-view sm"><canvas id="smCv" aria-hidden="true"></canvas><div class="sm-ui">' +
    '<div class="sm-pick"><h2></h2><p></p><button id="smBuy" class="sm-up" data-nav><b>UPGRADE</b><span></span></button><div class="sm-max">' + TERM.CHECK + 'MAX</div></div>' +
    '<div class="sm-row" role="listbox" aria-label="Ship modules">' + SM_IDS.map(id => '<button class="sm-mod" data-id="' + id + '" data-nav role="option">' + getModuleIcon(id) + '<b>' + smName(id) + '</b><span class="sm-pips"></span></button>').join('') + '</div></div></div>';
}
/* fill in the picked module, its price and every pip; nothing is rebuilt, so focus stays where it is */
function smPaint() {
  const v = document.querySelector('#tBody .sm'); if (!v) return;
  const cost = smCost(smPick), box = v.querySelector('.sm-pick'), up = box.querySelector('.sm-up');
  for (const b of v.querySelectorAll('.sm-mod')) {
    const id = b.dataset.id, L = moduleLvl(id), on = id === smPick, pips = b.querySelector('.sm-pips');
    b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.setAttribute('aria-label', smName(id) + ', ' + L + ' of 3');
    if (pips.dataset.n !== String(L)) { pips.dataset.n = L; pips.innerHTML = smPips(L); }
  }
  box.querySelector('h2').textContent = smName(smPick); box.querySelector('p').textContent = smNext(smPick);
  if (!cost && document.activeElement === up) smFocus();
  box.classList.toggle('max', !cost); up.classList.toggle('short', !!cost && !TERM.afford(cost));
  up.querySelector('span').innerHTML = cost ? TERM.cost(cost) : '';
}
const smFocus = () => { const b = document.querySelector('#tBody .sm-mod.on'); if (b) TERM.focusItem(b); };
function smSelect(id) { if (!id || id === smPick) return; smPick = id; AU.init(); AU.play('beep', 0); smPaint(); }
function smBuy() {
  const cost = smCost(smPick); if (!cost) return;
  if (!TERM.spend(cost, $('smBuy'))) return; // refused: sound and shake come from the frame
  SAVE.ship = SAVE.ship || {}; SAVE.ship[smPick] = moduleLvl(smPick) + 1; AU.play('done');
  saveGame(); TERM.chrome(true); smPaint();
  SMV.hit = 1; SMV.hitId = smPick; // the new lamp lights on the hull (smShipScene)
  const p = document.querySelectorAll('#tBody .sm-mod.on .sm-pips i')[moduleLvl(smPick) - 1]; if (p) p.classList.add('new');
}

TERM.add('ship', {
  title: 'SHIP', order: 40,
  render: smHtml,
  bind(body) {
    const v = body.querySelector('.sm'), cv = $('smCv');
    v.addEventListener('click', e => {
      const b = e.target.closest('.sm-mod');
      if (b) smSelect(b.dataset.id); else if (e.target.closest('#smBuy')) smBuy(); else if (e.target === cv) smSelect(smAt(e));
    });
    cv.addEventListener('pointermove', e => { SMV.over = smAt(e); cv.style.cursor = SMV.over ? 'pointer' : ''; });
    cv.addEventListener('pointerleave', () => { SMV.over = ''; });
    smPaint(); smShipScene(cv);
    const f = document.activeElement; if (!f || f === document.body) smFocus();
  },
  leave() { SMV.run++; SMV.over = ''; SMV.hit = 0; },
  onKey(e) {
    const k = e.code, a = document.activeElement, up = $('smBuy'), dx = k === 'ArrowRight' || k === 'KeyD' ? 1 : k === 'ArrowLeft' || k === 'KeyA' ? -1 : 0;
    if (dx) { const on = a !== up; smSelect(SM_IDS[clamp(SM_IDS.indexOf(smPick) + dx, 0, SM_IDS.length - 1)]); if (on || !smCost(smPick)) smFocus(); return true; }
    if (k === 'ArrowUp' || k === 'KeyW') { if (a === up || !smCost(smPick)) return false; TERM.focusItem(up); return true; }
    if (k === 'ArrowDown' || k === 'KeyS') { smFocus(); return true; }
    if (k === 'Enter' || k === 'NumpadEnter' || k === 'Space') {
      const b = a && a.closest && a.closest('.sm-mod');
      if (a && a.tagName === 'BUTTON' && !b && a !== up) return false; // a button of the bar: the browser presses it
      if (!e.repeat) { if (b && b.dataset.id !== smPick) smSelect(b.dataset.id); else smBuy(); }
      return true;
    }
    return false;
  },
});

/* ---------- the ship ---------- */
const SMV = { run: 0, hit: 0, hitId: '', over: '', L: null };
/* the destroyer, side on, bow to the right, in a 1000 × 300 box. Each module is a slice of the hull; the bridge is the
   tower and the scramblers are the cap with the masts on top of it */
const SM_SHIP = {
  hull: [[40, 128], [150, 112], [420, 104], [585, 100], [720, 100], [860, 116], [975, 148], [880, 176], [720, 192], [520, 200], [300, 198], [150, 186], [40, 172]],
  tower: [[588, 100], [606, 66], [676, 60], [708, 98]],
  top: [[620, 66], [628, 50], [662, 48], [668, 64]],
  zone: { logistics: [40, 130], medical: [130, 205], armory: [205, 280], robotics: [280, 362], engineering: [362, 444], hangar: [444, 556], hellpod: [556, 704], bridge: [588, 708], scramblers: [620, 668], cannons: [704, 862], targeting: [862, 980] },
};
/* the module under the mouse */
function smAt(e) {
  const n = SMV.L, r = e.target.getBoundingClientRect(); if (!n || !r.width) return '';
  const x = ((e.clientX - r.left) / r.width * n.W - n.ox) / n.s, y = ((e.clientY - r.top) / r.height * n.H - n.oy) / n.s;
  if (y < 100) return y > 12 && y < 62 && x > 615 && x < 675 ? 'scramblers' : y >= 62 && x > 590 && x < 706 ? 'bridge' : '';
  if (y > 212) return '';
  return Object.keys(SM_SHIP.zone).find(id => id !== 'bridge' && id !== 'scramblers' && x >= SM_SHIP.zone[id][0] && x < SM_SHIP.zone[id][1]) || '';
}
/* keeps a canvas at its laid-out size × device pixels; returns false once it has left the page */
function smFit(cv) {
  if (!cv.isConnected) return false;
  const dpr = Math.min(2, (devicePixelRatio || 1) * uiK()), w = Math.max(1, Math.round(cv.clientWidth * dpr)), h = Math.max(1, Math.round(cv.clientHeight * dpr));
  if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
  return true;
}
const smLayer = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

function smShipScene(cv) {
  const run = ++SMV.run, g = cv.getContext('2d'), calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const R = mulberry32(911), stars = Array.from({ length: 220 }, () => [R(), R(), R(), R() * TAU]);
  const Pth = pts => { const p = new Path2D(); pts.forEach(([x, y], i) => i ? p.lineTo(x, y) : p.moveTo(x, y)); p.closePath(); return p; };
  const hullP = Pth(SM_SHIP.hull), towP = Pth(SM_SHIP.tower), topP = Pth(SM_SHIP.top);
  const TOPE = SM_SHIP.hull.slice(0, 7), BOTE = SM_SHIP.hull.slice(6).reverse();
  const edge = (pts, x) => { for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; if (x <= x1) return y0 + (y1 - y0) * clamp((x - x0) / (x1 - x0), 0, 1); } return pts[pts.length - 1][1]; };
  const planetCol = (G.world && G.world.pal && G.world.pal.ground) || '#342e2b';
  const AMB = '245,184,46', CY = '140,210,255';
  let L = null, last = 0, t = 0;
  const glow = {}, PART = id => id === 'bridge' ? towP : id === 'scramblers' ? topP : hullP;
  const pods = [], jets = [], shells = [], sparks = []; let podT = 0, jetT = 0, shotT = 0.3, shot1 = 0, gunK = [0, 0], flash = [0, 0], sparkT = 0;

  /* ---- layout and the baked layers (rebuilt when the canvas size changes) ---- */
  function layout(W, H) {
    const k = W / Math.max(1, cv.clientWidth || W), free = H - cv.parentNode.querySelector('.sm-ui').offsetHeight * k; // the ship has the room above the picked module
    const s = Math.max(0.05, Math.min((W - 72 * k) / 1080, (free - 40 * k) / 200));
    const ox = (W - 1080 * s) / 2 + 80 * s, oy = Math.max(20 * k, (free - 200 * s) * 0.55) - 20 * s;
    const n = { W, H, k, s, ox, oy, X: x => ox + x * s, Y: y => oy + y * s };
    n.pTop = Math.max(n.Y(206) + 26 * k, free * 0.86); n.pR = Math.max(W * 1.35, H * 2); n.pX = W * 0.56;
    n.bg = smLayer(W, H); n.hull = smLayer(W, H);
    bakeBg(n); bakeHull(n);
    return n;
  }
  function bakeBg(n) {
    const c = n.bg.getContext('2d'), { W, H, k } = n;
    let gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#02050a'); gr.addColorStop(0.55, '#06101b'); gr.addColorStop(1, '#0b1826');
    c.fillStyle = gr; c.fillRect(0, 0, W, H);
    for (const [x, y, r, a] of [[0.18, 0.3, 0.55, 0.16], [0.62, 0.12, 0.4, 0.07]]) { // nebula haze
      gr = c.createRadialGradient(W * x, H * y, 0, W * x, H * y, W * r); gr.addColorStop(0, 'rgba(40,110,160,' + a + ')'); gr.addColorStop(1, 'rgba(40,110,160,0)'); c.fillStyle = gr; c.fillRect(0, 0, W, H);
    }
    gr = c.createRadialGradient(W * 0.93, 0, 0, W * 0.93, 0, W * 0.38); for (const [q, a] of [[0, 0.34], [0.05, 0.22], [0.13, 0.12], [0.3, 0.05], [0.6, 0.015], [1, 0]]) gr.addColorStop(q, 'rgba(255,216,165,' + a + ')');
    c.fillStyle = gr; c.fillRect(0, 0, W, H); // far sun, top right
    for (const [x, y, b] of stars) if (b < 0.8) { c.fillStyle = 'rgba(200,220,255,' + (0.12 + b * 0.4) + ')'; const r = (0.6 + b) * k; c.fillRect(x * W, y * H, r, r); }
    // the planet below: the biome colour, lit from the sun side, with a layered atmosphere rim
    const px = n.pX, py = n.pTop + n.pR, pr = n.pR;
    c.save(); c.beginPath(); c.arc(px, py, pr, 0, TAU); c.clip();
    c.fillStyle = planetCol; c.globalAlpha = 0.5; c.fillRect(0, 0, W, H); c.globalAlpha = 1;
    gr = c.createRadialGradient(W * 0.9, n.pTop - H * 0.2, 0, W * 0.9, n.pTop - H * 0.2, W * 0.9); gr.addColorStop(0, 'rgba(255,220,180,.18)'); gr.addColorStop(0.5, 'rgba(0,0,0,.25)'); gr.addColorStop(1, 'rgba(0,0,0,.75)');
    c.fillStyle = gr; c.fillRect(0, 0, W, H);
    const rp = mulberry32(5), depth = Math.max(1, H - n.pTop); // cloud decks and dark land, flatter toward the limb
    for (let i = 0; i < 46; i++) { const f = Math.pow(rp(), 1.4), y = n.pTop + f * depth * 1.1, rx = (40 + rp() * 150) * k * (0.5 + f), ry = rx * (0.05 + 0.14 * f);
      c.fillStyle = i % 3 ? 'rgba(225,235,245,' + (0.03 + rp() * 0.05) + ')' : 'rgba(0,0,0,' + (0.1 + rp() * 0.12) + ')'; c.beginPath(); c.ellipse(rp() * W, y, rx, ry, (rp() - 0.5) * 0.08, 0, TAU); c.fill(); }
    gr = c.createLinearGradient(0, n.pTop, 0, H); gr.addColorStop(0, 'rgba(6,9,14,.1)'); gr.addColorStop(0.45, 'rgba(6,9,14,.72)'); gr.addColorStop(1, 'rgba(6,9,14,.92)'); c.fillStyle = gr; c.fillRect(0, 0, W, H); // darker toward the modules
    c.restore();
    const rim = c.createLinearGradient(0, 0, W, 0); rim.addColorStop(0, 'rgba(90,170,255,.25)'); rim.addColorStop(0.7, 'rgba(120,200,255,.85)'); rim.addColorStop(1, 'rgba(170,225,255,1)');
    for (const [w, a] of [[22, 0.05], [10, 0.1], [4, 0.28], [1.4, 0.9]]) { c.globalAlpha = a; c.strokeStyle = rim; c.lineWidth = w * k; c.beginPath(); c.arc(px, py, pr - w * k * 0.3, Math.PI * 1.02, Math.PI * 1.98); c.stroke(); }
    c.globalAlpha = 1;
    n.tw = stars.filter(([x, y, b]) => b >= 0.8 && Math.hypot(x * W - px, y * H - py) > pr + 6 * k); // live twinklers, only in open space
  }
  function bakeHull(n) {
    const c = n.hull.getContext('2d'), px = v => v * n.k / n.s;
    c.clearRect(0, 0, n.W, n.H); c.setTransform(n.s, 0, 0, n.s, n.ox, n.oy); c.lineJoin = 'round'; c.lineCap = 'round';
    let gr = c.createLinearGradient(0, 96, 0, 204); gr.addColorStop(0, '#2c4a66'); gr.addColorStop(0.2, '#1a2f45'); gr.addColorStop(0.62, '#101d2c'); gr.addColorStop(1, '#09111b');
    c.fillStyle = gr; c.fill(hullP);
    gr = c.createLinearGradient(0, 44, 0, 100); gr.addColorStop(0, '#34567a'); gr.addColorStop(1, '#162a3e'); c.fillStyle = gr; c.fill(towP); c.fill(topP);
    c.save(); c.clip(hullP);
    c.fillStyle = 'rgba(0,0,0,.24)'; c.fillRect(0, 168, 1000, 40); // lower armour belt
    c.fillStyle = 'rgba(120,190,240,.05)'; c.fillRect(0, 128, 1000, 6);
    const rim = c.createLinearGradient(0, 98, 0, 124); rim.addColorStop(0, 'rgba(180,230,255,.5)'); rim.addColorStop(1, 'rgba(180,230,255,0)');
    c.strokeStyle = rim; c.lineWidth = 16; c.stroke(hullP); // sun-side rim light along the top
    c.lineWidth = px(1); c.strokeStyle = 'rgba(' + CY + ',.07)'; c.beginPath(); for (let x = 60; x < 980; x += 35) { c.moveTo(x, 96); c.lineTo(x, 206); } c.stroke();
    c.strokeStyle = 'rgba(' + CY + ',.22)'; c.beginPath(); for (const x of [130, 205, 280, 362, 444, 556, 704, 862]) { c.moveTo(x, 96); c.lineTo(x, 206); } c.moveTo(40, 150); c.lineTo(940, 150); c.moveTo(40, 168); c.lineTo(900, 168); c.stroke();
    const r2 = mulberry32(77); c.strokeStyle = 'rgba(' + CY + ',.12)'; c.beginPath(); // plate seams
    for (let i = 0; i < 46; i++) { const x = 70 + r2() * 860, y = edge(TOPE, x) + 8 + r2() * (edge(BOTE, x) - edge(TOPE, x) - 16); c.moveTo(x, y); c.lineTo(x + 14 + r2() * 30, y); } c.stroke();
    c.fillStyle = 'rgba(190,230,255,.5)'; for (let x = 200; x < 556; x += 13) if ((x / 13 | 0) % 5) c.fillRect(x, edge(TOPE, x) + 12, 4, 2.2);
    c.restore();
    c.save(); c.clip(towP); c.fillStyle = 'rgba(190,230,255,.6)'; for (let x = 612; x < 690; x += 8) c.fillRect(x, 72, 4, 2.2); c.restore();
    // dorsal greebles (vents, masts) and the belly: hangar door frame, pod tubes
    const r3 = mulberry32(31); c.fillStyle = '#18293b'; c.strokeStyle = 'rgba(' + CY + ',.55)'; c.lineWidth = px(1);
    for (let x = 175; x < 570; x += 22 + r3() * 26) { const w = 8 + r3() * 16, h = 3 + r3() * 6, y = edge(TOPE, x + w / 2); c.fillRect(x, y - h, w, h + 1); c.strokeRect(x, y - h, w, h + 1); }
    for (const x of [300, 470]) { const y = edge(TOPE, x); c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 18); c.moveTo(x - 4, y - 12); c.lineTo(x + 4, y - 12); c.stroke(); }
    c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(452, 197, 86, 6); c.strokeRect(452, 197, 86, 6);
    c.beginPath(); c.moveTo(452, 200); c.lineTo(440, 218); c.moveTo(538, 199); c.lineTo(550, 217); c.stroke();
    for (let q = 0; q < 4; q++) { c.fillStyle = '#122233'; c.fillRect(598 + q * 22, 190, 12, 10); c.strokeRect(598 + q * 22, 190, 12, 10); }
    c.beginPath(); c.moveTo(645, 48); c.lineTo(645, 22); c.moveTo(656, 48); c.lineTo(663, 30); c.moveTo(638, 34); c.lineTo(652, 34); c.stroke();
    for (const y of [136, 152, 168]) { c.fillStyle = '#0f1c2a'; c.beginPath(); c.moveTo(40, y - 6); c.lineTo(20, y - 9); c.lineTo(20, y + 9); c.lineTo(40, y + 6); c.closePath(); c.fill(); c.stroke(); }
    c.fillStyle = 'rgba(' + AMB + ',.55)'; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(905 + i * 9, 132); c.lineTo(911 + i * 9, 132); c.lineTo(917 + i * 9, 140); c.lineTo(911 + i * 9, 140); c.closePath(); c.fill(); } // bow chevrons
    // outline: a soft glow pass, then the crisp line
    c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(70,160,255,.18)'; c.lineWidth = px(6);
    for (const p of [hullP, towP, topP]) c.stroke(p);
    c.globalCompositeOperation = 'source-over'; c.strokeStyle = 'rgba(150,215,255,.92)'; c.lineWidth = px(1.3);
    for (const p of [hullP, towP, topP]) c.stroke(p);
    c.setTransform(1, 0, 0, 1, 0, 0);
  }

  /* ---- live parts ---- */
  const gun = (i, x, y, a, len, n) => { // turret with recoil
    const px = v => v * n.k / n.s, kick = gunK[i] * 7;
    g.save(); g.translate(x, y); g.rotate(a); g.lineWidth = px(1.1); g.strokeStyle = 'rgba(' + CY + ',.8)'; g.fillStyle = '#132436';
    g.fillRect(4 - kick, -5, len, 3); g.strokeRect(4 - kick, -5, len, 3); g.fillRect(4 - kick, 2, len, 3); g.strokeRect(4 - kick, 2, len, 3);
    g.beginPath(); g.arc(0, 0, 11, 0, TAU); g.fill(); g.stroke(); g.beginPath(); g.arc(0, 0, 4, 0, TAU); g.stroke(); g.restore();
  };
  function zoneGlow(n, id, a) { // a part of the ship in amber light, clipped to its slice of the hull (or the tower, or the cap)
    if (a < 0.01) return;
    const [x0, x1] = SM_SHIP.zone[id], P = PART(id), y0 = P === hullP ? 96 : P === towP ? 58 : 46, y1 = P === hullP ? 206 : P === towP ? 102 : 68;
    g.save(); g.beginPath(); g.rect(x0, 0, x1 - x0, 300); g.clip(); g.clip(P);
    g.fillStyle = 'rgba(14,9,2,' + 0.6 * a + ')'; g.fillRect(x0, 0, x1 - x0, 300); // take the blue out first, so the amber reads amber (not olive)
    g.globalCompositeOperation = 'lighter';
    const gr = g.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, 'rgba(' + AMB + ',' + 0.62 * a + ')'); gr.addColorStop(0.5, 'rgba(' + AMB + ',' + 0.28 * a + ')'); gr.addColorStop(1, 'rgba(' + AMB + ',' + 0.16 * a + ')');
    g.fillStyle = gr; g.fillRect(x0, 0, x1 - x0, 300);
    g.strokeStyle = 'rgba(255,214,120,' + 0.95 * a + ')'; g.lineWidth = 4 * n.k / n.s; g.stroke(P);
    if (P === hullP) { g.lineWidth = 2 * n.k / n.s; g.beginPath(); g.moveTo(x0, 0); g.lineTo(x0, 300); g.moveTo(x1, 0); g.lineTo(x1, 300); g.stroke(); }
    g.restore();
  }
  /* three lamps per part: the tiers it has. They stay lit, so the ship fills with light as it is upgraded */
  const LAMP = id => { const [x0, x1] = SM_SHIP.zone[id], P = PART(id), w = P === topP ? 7 : P === towP ? 14 : 15, gap = P === topP ? 4 : 6, h = P === topP ? 3.5 : 5; return { x: (x0 + Math.min(x1, 940)) / 2 - (w * 3 + gap * 2) / 2, y: P === hullP ? 148 : P === towP ? 84 : 56, w, h, step: w + gap }; };
  function lamps() {
    for (const id of SM_IDS) {
      if (!SM_SHIP.zone[id]) continue;
      const q = LAMP(id), lv = moduleLvl(id), on = glow[id] || 0, fresh = SMV.hit > 0 && SMV.hitId === id ? lv - 1 : -1;
      for (let i = 0; i < 3; i++) {
        const x = q.x + i * q.step;
        g.fillStyle = 'rgba(4,8,13,.8)'; g.fillRect(x - 1, q.y - 1, q.w + 2, q.h + 2);
        if (i >= lv) { g.fillStyle = 'rgba(' + (on > 0.3 ? '255,222,150' : CY) + ',.28)'; g.fillRect(x, q.y, q.w, q.h); continue; }
        const f = i === fresh ? 1 - SMV.hit : 1, fill = clamp(f * 4, 0, 1); // the new one fills from the left, then flares
        g.globalCompositeOperation = 'lighter';
        const r = q.w * (1.1 + (i === fresh ? 3 * SMV.hit * fill : 0)), cx = x + q.w / 2, cy = q.y + q.h / 2, gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
        gr.addColorStop(0, 'rgba(255,208,87,' + 0.55 * fill + ')'); gr.addColorStop(1, 'rgba(255,180,60,0)'); g.fillStyle = gr; g.fillRect(cx - r, cy - r, r * 2, r * 2);
        g.globalCompositeOperation = 'source-over'; g.fillStyle = f < 1 ? '#fff1c4' : '#ffcf5a'; g.fillRect(x, q.y, q.w * fill, q.h);
      }
    }
  }
  function installed(id, h) { // a tier was just fitted: the part flares and light runs out along the hull from it
    const [x0, x1] = SM_SHIP.zone[id], cx = (x0 + x1) / 2, r = (1 - h) * 900;
    g.save(); g.beginPath(); g.rect(x0, 0, x1 - x0, 300); g.clip(); g.clip(PART(id)); g.globalCompositeOperation = 'lighter';
    g.fillStyle = 'rgba(255,150,50,' + 0.5 * h * h + ')'; g.fillRect(x0, 0, x1 - x0, 300); g.restore();
    if (calm) return;
    g.save(); g.clip(hullP); g.globalCompositeOperation = 'lighter';
    for (const s of [-1, 1]) { const x = cx + s * r, gr = g.createLinearGradient(x - s * 120, 0, x, 0); gr.addColorStop(0, 'rgba(' + AMB + ',0)'); gr.addColorStop(1, 'rgba(255,226,160,' + 0.75 * h + ')'); g.fillStyle = gr; g.fillRect(Math.min(x, x - s * 120), 90, 120, 120); }
    g.restore();
  }
  function action(n, dt) { // the picked part at work: guns fire, jets launch, pods drop, the masts transmit
    const k = n.k / n.s, A = glow;
    g.globalCompositeOperation = 'lighter';
    // orbital cannons: alternate guns, barrel recoil, muzzle flash, shells streaking down toward the planet
    const fire = i => { gunK[i] = 1; flash[i] = 1; const [x, y, a] = i ? [920, 193, 0.1] : [868, 100, -0.06]; shells.push({ x, y, vx: Math.cos(a + 0.55) * 760, vy: Math.sin(a + 0.55) * 760, t: 0 }); };
    if (A.cannons > 0.6) { shotT -= dt; if (shotT <= 0) { shotT = 1.2; shot1 = 0.19; fire(0); } }
    if (shot1 > 0 && (shot1 -= dt) <= 0) fire(1);
    for (const i of [0, 1]) { gunK[i] = Math.max(0, gunK[i] - dt * 4); flash[i] = Math.max(0, flash[i] - dt * 6); }
    for (const [i, x, y] of [[0, 870, 100], [1, 922, 193]]) if (flash[i] > 0) { const f = flash[i], m = g.createRadialGradient(x, y, 0, x, y, 34); m.addColorStop(0, 'rgba(255,244,214,' + f + ')'); m.addColorStop(0.3, 'rgba(255,170,80,' + 0.6 * f + ')'); m.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = m; g.fillRect(x - 34, y - 34, 68, 68); }
    for (let i = shells.length - 1; i >= 0; i--) { const q = shells[i]; q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.t > 0.7) { shells.splice(i, 1); continue; }
      const a = 1 - q.t / 0.7, l = 0.05, tr = g.createLinearGradient(q.x - q.vx * l, q.y - q.vy * l, q.x, q.y); tr.addColorStop(0, 'rgba(255,160,70,0)'); tr.addColorStop(1, 'rgba(255,236,190,' + a + ')');
      g.strokeStyle = tr; g.lineWidth = 2.2 * k; g.beginPath(); g.moveTo(q.x - q.vx * l, q.y - q.vy * l); g.lineTo(q.x, q.y); g.stroke(); }
    // hangar: the door glows, jets drop out and peel away astern
    if (A.hangar > 0.6) { jetT -= dt; if (jetT <= 0) { jetT = 1.5; jets.push({ x: 496, y: 204, vx: -30, vy: 34, t: 0 }); } }
    if (A.hangar > 0.05) { g.fillStyle = 'rgba(' + AMB + ',' + 0.5 * A.hangar * (0.75 + 0.25 * Math.sin(t * 5)) + ')'; g.fillRect(454, 199, 82, 3); }
    for (let i = jets.length - 1; i >= 0; i--) { const j = jets[i]; j.t += dt; j.vx -= dt * 300; j.vy += dt * 26; j.x += j.vx * dt; j.y += j.vy * dt; if (j.t > 1.6) { jets.splice(i, 1); continue; }
      const a = Math.min(1, (1.6 - j.t) * 2); g.save(); g.translate(j.x, j.y); g.rotate(Math.atan2(j.vy, j.vx));
      const tr = g.createLinearGradient(-6, 0, -46, 0); tr.addColorStop(0, 'rgba(255,200,130,' + 0.9 * a + ')'); tr.addColorStop(1, 'rgba(255,140,60,0)'); g.fillStyle = tr; g.fillRect(-46, -1.6, 40, 3.2);
      g.fillStyle = 'rgba(190,230,255,' + a + ')'; g.beginPath(); g.moveTo(11, 0); g.lineTo(-7, -7); g.lineTo(-3, 0); g.lineTo(-7, 7); g.closePath(); g.fill(); g.restore(); }
    // hellpod bay: tubes flash, pods fall with a growing re-entry flame
    if (A.hellpod > 0.6) { podT -= dt; if (podT <= 0) { podT = 0.6; pods.push({ x: 604 + ((Math.random() * 4) | 0) * 22, y: 200, v: 50, t: 0 }); } }
    for (let i = pods.length - 1; i >= 0; i--) { const q = pods[i]; q.t += dt; q.v += dt * 260; q.y += q.v * dt; const lim = (n.pTop - n.oy) / n.s + 10; if (q.y > lim + 30) { pods.splice(i, 1); continue; }
      const a = clamp((lim + 30 - q.y) / 40, 0, 1), fl = 18 + q.v * 0.12; if (q.t < 0.12) { g.fillStyle = 'rgba(255,220,160,' + (1 - q.t / 0.12) + ')'; g.fillRect(q.x - 2, 192, 16, 10); }
      const tr = g.createLinearGradient(0, q.y - fl, 0, q.y); tr.addColorStop(0, 'rgba(255,110,40,0)'); tr.addColorStop(1, 'rgba(255,210,140,' + 0.9 * a + ')'); g.fillStyle = tr; g.fillRect(q.x + 2, q.y - fl, 8, fl);
      g.fillStyle = 'rgba(255,240,210,' + a + ')'; g.fillRect(q.x + 3, q.y, 6, 9); }
    // scramblers: rings off the masts; bridge: an uplink beam from the tower
    if (A.scramblers > 0.05) for (let i = 0; i < 3; i++) { const p = (t * 0.55 + i / 3) % 1; g.strokeStyle = 'rgba(' + AMB + ',' + (1 - p) * 0.75 * A.scramblers + ')'; g.lineWidth = 1.6 * k; g.beginPath(); g.arc(645, 22, 6 + p * 48, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); }
    if (A.bridge > 0.05) { const top = -n.oy / n.s, a = A.bridge, gr = g.createLinearGradient(0, 22, 0, top); gr.addColorStop(0, 'rgba(' + AMB + ',' + 0.35 * a + ')'); gr.addColorStop(1, 'rgba(' + AMB + ',0)'); g.fillStyle = gr; g.fillRect(644, top, 2 * k, 22 - top);
      for (let i = 0; i < 3; i++) { const q = ((t * 120 + i * 40) % 120) / 120; g.fillStyle = 'rgba(255,230,170,' + 0.9 * a * (1 - q) + ')'; g.fillRect(643, 22 - q * (22 - top), 4 * k, 6 * k); } }
    // targeting: a search beam from the bow sweeps over the planet
    if (A.targeting > 0.05) { const a = 0.95 + (calm ? 0 : Math.sin(t * 0.9) * 0.4), l = 260; g.save(); g.translate(940, 166); g.rotate(a); const gr = g.createLinearGradient(0, 0, l, 0); gr.addColorStop(0, 'rgba(255,220,140,' + 0.55 * A.targeting + ')'); gr.addColorStop(1, 'rgba(' + AMB + ',0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, -1.5); g.lineTo(l, -26); g.lineTo(l, 26); g.lineTo(0, 1.5); g.closePath(); g.fill(); g.restore(); }
    // medical: a pulse runs through the bay
    if (A.medical > 0.05) { const [x0, x1] = SM_SHIP.zone.medical, w = x1 - x0, hd = calm ? 1 : (t * 0.6) % 1.25; g.lineWidth = 1.8 * k;
      const yy = u => 170 - 13 * Math.exp(-(((u - 0.45) / 0.03) ** 2)) + 7 * Math.exp(-(((u - 0.54) / 0.03) ** 2)) - 3 * Math.exp(-(((u - 0.72) / 0.05) ** 2));
      for (let u = 0.08; u < 0.92; u += 0.02) { const d = hd - u; if (d < 0) break; g.strokeStyle = 'rgba(255,232,180,' + A.medical * (calm ? 0.8 : Math.max(0, 1 - d * 1.3)) + ')'; g.beginPath(); g.moveTo(x0 + u * w, yy(u)); g.lineTo(x0 + (u + 0.021) * w, yy(u + 0.021)); g.stroke(); } }
    // logistics, armory, robotics, engineering: loads run along the deck; engineering welds, robotics flies a drone
    for (const id of ['logistics', 'armory', 'robotics', 'engineering']) { const a = A[id] || 0; if (a < 0.05) continue; const [x0, x1] = SM_SHIP.zone[id];
      for (let i = 0; i < 4; i++) { const p = (t * 0.35 + i / 4) % 1; g.fillStyle = 'rgba(255,210,120,' + 0.7 * a * Math.sin(p * Math.PI) + ')'; g.fillRect(x0 + 6 + p * (x1 - x0 - 16), 175, 7, 3); } }
    if (A.engineering > 0.6) { sparkT -= dt; if (sparkT <= 0) { sparkT = 0.08 + Math.random() * 0.3; const x = 374 + Math.random() * 58, y = 126 + Math.random() * 14; for (let i = 0; i < 4; i++) sparks.push({ x, y, vx: (Math.random() - 0.5) * 90, vy: -Math.random() * 60, t: 0 }); } }
    for (let i = sparks.length - 1; i >= 0; i--) { const q = sparks[i]; q.t += dt; q.vy += dt * 260; q.x += q.vx * dt; q.y += q.vy * dt; if (q.t > 0.45) { sparks.splice(i, 1); continue; } g.fillStyle = 'rgba(255,230,170,' + (1 - q.t / 0.45) + ')'; g.fillRect(q.x, q.y, 2 * k, 2 * k); }
    if (A.robotics > 0.05) { const a = t * 1.3, x = 321 + Math.cos(a) * 30, y = 178 + Math.sin(a) * 8, m = g.createRadialGradient(x, y, 0, x, y, 12); m.addColorStop(0, 'rgba(140,230,255,' + A.robotics + ')'); m.addColorStop(1, 'rgba(140,230,255,0)'); g.fillStyle = m; g.fillRect(x - 12, y - 12, 24, 24); }
    g.globalCompositeOperation = 'source-over';
  }
  function plumes(n) { // engine exhaust, always on
    const fl = calm ? 0.9 : 0.82 + 0.18 * Math.sin(t * 31) * Math.sin(t * 17);
    g.globalCompositeOperation = 'lighter';
    for (const y of [136, 152, 168]) {
      const len = 78 * fl, gr = g.createLinearGradient(20, 0, 20 - len, 0); gr.addColorStop(0, 'rgba(255,246,220,.95)'); gr.addColorStop(0.2, 'rgba(255,176,90,.6)'); gr.addColorStop(1, 'rgba(255,110,40,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(20, y - 7); g.quadraticCurveTo(20 - len * 0.4, y - 8, 20 - len, y); g.quadraticCurveTo(20 - len * 0.4, y + 8, 20, y + 7); g.closePath(); g.fill();
    }
    const h = g.createRadialGradient(22, 152, 0, 22, 152, 60); h.addColorStop(0, 'rgba(255,170,90,.35)'); h.addColorStop(1, 'rgba(255,120,50,0)'); g.fillStyle = h; g.fillRect(-40, 92, 120, 120);
    g.globalCompositeOperation = 'source-over';
  }
  const loop = now => {
    if (run !== SMV.run || !smFit(cv)) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0); last = now; t += dt;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    const W = cv.width, H = cv.height;
    if (!L || L.W !== W || L.H !== H || L.cw !== cv.clientWidth) { L = SMV.L = layout(W, H); L.cw = cv.clientWidth; }
    const n = L;
    for (const id in SM_SHIP.zone) glow[id] = (glow[id] || 0) + ((id === smPick ? 1 : id === SMV.over ? 0.45 : 0) - (glow[id] || 0)) * Math.min(1, dt * 7);
    g.drawImage(n.bg, 0, 0);
    if (!calm) for (const [x, y, b, ph] of n.tw) { const a = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * (1.2 + b * 2) + ph)), r = (1 + b) * n.k; g.fillStyle = 'rgba(220,235,255,' + a + ')'; g.fillRect(x * W, y * H, r, r); }
    g.setTransform(n.s, 0, 0, n.s, n.ox, n.oy);
    plumes(n);
    if (SMV.hit > 0) { SMV.hit = Math.max(0, SMV.hit - dt / 1.1); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(n.hull, 0, 0); g.setTransform(n.s, 0, 0, n.s, n.ox, n.oy);
    for (const id in SM_SHIP.zone) zoneGlow(n, id, glow[id]);
    if (SMV.hit > 0) installed(SMV.hitId, SMV.hit);
    lamps();
    gun(0, 770, 106, -0.06, 96, n); gun(1, 818, 182, 0.1, 102, n);
    if (Math.sin(t * 3) > 0.6) { g.fillStyle = '#ff4a32'; g.beginPath(); g.arc(972, 148, 3, 0, TAU); g.fill(); }
    if (Math.sin(t * 3 + 2) > 0.6) { g.fillStyle = '#4ade80'; g.beginPath(); g.arc(44, 126, 3, 0, TAU); g.fill(); g.beginPath(); g.arc(645, 22, 2.5, 0, TAU); g.fill(); }
    action(n, calm ? dt * 0.5 : dt);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
