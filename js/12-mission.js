/* Mission support. Static collision belongs to the seeded map, pickups can move and
   powered gates can be breached. Neither of those states lives in terrain tiles. */
function missionClear(w, x, y, r) {
  if (x < r + 2 || y < r + 2 || x > w.W - r - 2 || y > w.H - r - 2) return false;
  if (w.h25 && w === G.world && (h25Solid(x, y, r) || !h25Home(x, y, 0))) return false; // 2.5D cliffs (04m)
  const hits = (o, rad) => o && !o.dead && d2(x, y, o.x, o.y) < (rad + r) ** 2;
  const i = Math.floor(x / ROCK_CELL) + w.gw * Math.floor(y / ROCK_CELL);
  for (const o of r <= ROCK_PAD ? w.grid[i] : w.rocks) if (hits(o, o.r)) return false;
  if (r > ROCK_PAD && w.gates) for (const g of w.gates) if (!g.broken && g.blocks.some(b => hits(b, b.r))) return false;
  // The shelter's "dead" field counts casualties. Its walls stay solid.
  if ((w.evac && d2(x,y,w.evac.x,w.evac.y) < (46 + r) ** 2) ||
      hits(w.heart, 46) || hits(w.roost, 30) || hits(w.tower, 26)) return false;
  for (const o of w.pois || []) if (hits(o, POI_DEF[o.k].solid)) return false;
  for (const n of w.nests) if ((n.fab || n.spire) && d2(x, y, n.x, n.y) < (n.r + r) ** 2) return false;
  for (const o of w.pools) if (hits(o, o.r + 4)) return false;
  if (w === G.world) for (const o of w.outposts || []) { // enemy sites and fort walls (06e)
    if (o.k !== 'fort') { if (hits(o, OUT_DEF[o.k].solid)) return false; continue; }
    for (const s of o.walls || []) if (h25SegDist(x, y, s.x0, s.y0, s.x1, s.y1) < r + 7) return false;
  }
  if (w === G.world) for (const e of EMP.list) if (e.hp > 0 && empDist2(e, x, y) < (r + (e.d.kind === 'wall' ? e.d.th : e.d.r)) ** 2) return false;
  return true;
}

/* Buildings (sites, shelter, brood heart, Belfry, fabricators, fort walls) around a circle: pushes it out and leaves the
   result in STRUCT (x, y and the last wall's normal nx, ny); false = nothing touched. The soldier on foot and the enemies are kept out by
   solidRing, fortCollide and updateMachines; a walker or rover has its own position, so those never moved it. */
const STRUCT = { x: 0, y: 0, nx: 0, ny: 0 };
function structPush(x, y, r) {
  const w = G.world, S = STRUCT; let hit = false;
  S.x = x; S.y = y; S.nx = S.ny = 0;
  const out = (ox, oy, rad) => {
    const dx = S.x - ox, dy = S.y - oy, rr = rad + r - .005, dd = dx * dx + dy * dy;
    if (dd >= rr * rr) return;
    const d = Math.sqrt(dd); S.nx = d ? dx / d : 1; S.ny = d ? dy / d : 0;
    S.x = ox + S.nx * (rad + r); S.y = oy + S.ny * (rad + r); hit = true;
  };
  for (const q of w.pois || []) out(q.x, q.y, POI_DEF[q.k].solid);
  for (const n of w.nests) if (n.fab || n.spire) out(n.x, n.y, n.r);
  if (w.evac) out(w.evac.x, w.evac.y, 46);
  if (w.heart && !w.heart.dead) out(w.heart.x, w.heart.y, w.heart.r);
  if (w.roost && !w.roost.dead) out(w.roost.x, w.roost.y, w.roost.r);
  if (V25.on && w.gen) out(w.gen.x, w.gen.y, 34);
  for (const q of w.outposts || []) {
    if (q.k !== 'fort') { if (!q.dead) out(q.x, q.y, OUT_DEF[q.k].solid); continue; }
    if (d2(S.x, S.y, q.x, q.y) > (q.R * 1.5 + r + 20) ** 2) continue;
    for (const s of q.walls || []) {
      const vx = s.x1 - s.x0, vy = s.y1 - s.y0, t = clamp(((S.x - s.x0) * vx + (S.y - s.y0) * vy) / (vx * vx + vy * vy), 0, 1);
      out(s.x0 + vx * t, s.y0 + vy * t, 7);
    }
    if (V25.on) for (const o of q.yard25 || []) out(o.x, o.y, 15);
  }
  return hit;
}

// The reserved corridors between boulders are 70 units wide. Search inward from
// out-of-bounds drops too. Fall back to the clear landing zone for damaged saves.
function missionSpot(w, x, y, r = 20) {
  x = clamp(x, r + 4, w.W - r - 4); y = clamp(y, r + 4, w.H - r - 4);
  if (missionClear(w, x, y, r)) return { x, y };
  for (let d = 16; d <= 320; d += 16) for (let i = 0; i < 24; i++) {
    const a = i * TAU / 24, tx = x + Math.cos(a) * d, ty = y + Math.sin(a) * d;
    if (missionClear(w, tx, ty, r)) return { x: tx, y: ty };
  }
  return { x: w.start.x, y: w.start.y };
}
function securePickups(w) {
  const correct = o => Object.assign(o, missionSpot(w, o.x, o.y, 20));
  for (const o of w.samples) correct(o);
  for (const o of w.caches || []) correct(o); // level 20 had one standing in an acid pool
  for (const q of w.pois) if (q.shells) for (const o of q.shells) correct(o);
  for (const o of w.cells || []) correct(o);
  if (w.blackbox) correct(w.blackbox);
  if (w.post) correct(w.post);
}
function checkCoreDrops(w, dt) {
  if (!w.cells) return;
  w.coreCheck = (w.coreCheck || 0) - dt;
  if (w.coreCheck > 0) return;
  w.coreCheck = 1;
  for (const c of w.cells) {
    if (c.carried || c.delivered || missionClear(w, c.x, c.y, 16)) continue;
    Object.assign(c, missionSpot(w, c.x, c.y), { dropped: true });
    msg('Blocked core relocated · follow the recovery marker', '#5affc8');
  }
}

/* Dead Circuit. Each sabotage site sits on a noisy metal deck. Unseen code
   entries at the two blue fuses bypass the alarm. The amber control hub is
   faster to reach, but its code commits the squad to a timed defense. */
const CIRCUIT_HOLD = 24, CIRCUIT_LIMIT = 90, DECK_RADIUS = 116;
function genSabotage(w, slots, level) {
  const rnd = mulberry32(level * 6173 ^ 0x309fd);
  slots.sort((a, b) => d2(a.x, a.y, 1800, 1800) - d2(b.x, b.y, 1800, 1800));
  const nodes = slots.map(({x, y}, i) => ({
    x, y, hub: !i, label: ['H', 'A', 'B'][i], head: ['OVERRIDE · 90 s LIMIT', 'FUSE A', 'FUSE B'][i],
    code: Array.from({length: 5}, () => 'UDLR'[Math.floor(rnd() * 4)]).join(''),
    unlocked: false, done: false, inside: false, progress: 0
  }));
  w.sabotage = { nodes, hub: nodes[0], count: 0, active: false, done: false, left: CIRCUIT_LIMIT, noiseT: 0 };
  w.terminals = [];
}
function sabotageExposed(p) {
  return G.aliens.some(a => a.hp > 0 && !a.under && a.aggro && d2(a.x, a.y, p.x, p.y) < 460 ** 2 && lineOfSight(a.x, a.y, p.x, p.y));
}
function circuitInteract(p) {
  const s = G.world.sabotage;
  if (!s || s.done || s.active || G.tut || G.result != null) return false;
  const node = s.nodes.find(o => !o.done && d2(p.x, p.y, o.x, o.y) < 58 ** 2);
  if (!node) return false;
  if (!node.hub && sabotageExposed(p)) msg('Fuse locked · break contact or use the override hub', '#ff975a');
  else { G.termPanel = { t: node, input: '', err: 0 }; AU.play('beep', 0); }
  return true;
}
function updateCircuit(w, dt, alive) {
  const s = w.sabotage, p = G.player;
  if (!s || G.tut || G.result != null) return;
  s.noiseT -= dt;
  for (const o of s.nodes) {
    const dd = d2(p.x, p.y, o.x, o.y);
    if (alive && dd < DECK_RADIUS ** 2 && p.sprint && s.noiseT <= 0) {
      recordNoise(420, p); s.noiseT = .5;
      if (!s.warned) { s.warned = true; msg('Metal deck echoes · walk or sneak', '#ffd23c'); }
    }
    if (s.done || s.active || o.done) continue;
    const coding = G.termPanel && G.termPanel.t === o;
    if (!coding && !o.unlocked) continue;
    if (!alive || dd > 64 ** 2 || (!o.hub && sabotageExposed(p))) {
      if (coding) G.termPanel = null;
      o.unlocked = false;
      if (alive) msg('Link interrupted · return unseen or override at the hub', '#ff975a');
      continue;
    }
    if (!o.unlocked) continue;
    if (o.hub) {
      s.active = true;
      AU.play('alarm'); msg('Override committed · hold the hub for 24 s', '#ff975a');
      spawnGroup(o.x, o.y, (6 + lvlScale(G.level)) * hiveFactor(), 13);
    } else {
      o.done = true; s.count++;
      AU.play('done');
      if (s.count === 1) msg('Fuse ' + o.label + ' offline · cut the other link', '#5affc8');
    }
  }
  if (s.done) return;
  if (s.active) {
    s.left -= dt;
    const h = s.hub;
    h.inside = alive && d2(h.x, h.y, p.x, p.y) < DECK_RADIUS ** 2;
    const before = h.progress;
    if (h.inside) h.progress = Math.min(1, h.progress + dt / CIRCUIT_HOLD);
    if (before < .45 && h.progress >= .45) spawnGroup(h.x, h.y, (4 + lvlScale(G.level)) * hiveFactor(), 12);
    if (s.left <= 0 && h.progress < 1) {
      G.result = 'lose'; G.failWhy = 'Override timed out'; G.overT = 3;
      msg('Override failed · security restored', '#ff6b5a'); AU.play('alarm');
      return;
    }
  }
  if (s.count === 2 || s.hub.progress >= 1) {
    s.done = true;
    for (const o of s.nodes) o.done = true;
    if (s.active) G.carried.c += 2; else G.carried.r++;
    msg(s.active ? 'Hub overloaded · +2 samples' : 'Grid disabled · +1 rare sample', '#7dff8a');
    AU.play('done'); grantBonus('nuke', 1); checkObjectives();
  }
}
function circuitCards(s, card) {
  if (s.done) return card('g ok', 'GRID OFFLINE', '✔');
  if (!s.active) return card('b', 'CUT BOTH FUSES', s.count + '/2', 'Enter codes unseen · E') +
    card('y sub', 'OR OVERRIDE HUB', '', 'Hold 24 s within 90 s');
  return card('o act', s.hub.inside ? 'DEFEND HUB' : 'RETURN TO HUB', Math.ceil(s.left) + ' s',
    (s.hub.inside ? 'Linked' : 'Paused') + ' · ' + Math.floor(s.hub.progress * CIRCUIT_HOLD) + ' / 24 s', s.hub.progress);
}
function circuitPoints(s, out) {
  if (s.done) return;
  for (const o of s.nodes) if (!o.done && (o.hub || !s.active))
    out.push([o.x, o.y, o.hub ? '#ffb21e' : '#5affc8', o.hub ? 'OVERRIDE HUB' : o.head, s.active ? 3 : 2, 'circuit']);
}

/* Armour fences face the landing corner. A string of collision discs uses
   the same spatial index as rocks. No static terrain cache holds a gate. */
function genDeckGates(w) {
  if (!w.sabotage) return;
  w.gates = [];
  for (const o of w.sabotage.nodes) {
    const a = Math.atan2(w.start.y - o.y, w.start.x - o.x), ca = Math.cos(a), sa = Math.sin(a);
    const g = { x: o.x + ca * 98, y: o.y + sa * 98, ca, sa, a, blocks: [], hp: 105, max: 105, broken: false };
    for (let i = -4; i <= 4; i++) {
      const b = { x: g.x - i * 18 * sa, y: g.y + i * 18 * ca, r: 16, gate: g };
      g.blocks.push(b);
      indexRock(w, b);
    }
    w.gates.push(g);
  }
}
function fenceOccludes(a, b, x, y) {
  const dx = x - a, dy = y - b, d = dx * dx + dy * dy || 1;
  for (const g of G.world.gates) {
    if (g.broken) continue;
    const t = clamp(((g.x - a) * dx + (g.y - b) * dy) / d, 0, 1);
    if (d2(a + t * dx, b + t * dy, g.x, g.y) > 90 ** 2) continue;
    for (const q of g.blocks) {
      const f = clamp(((q.x - a) * dx + (q.y - b) * dy) / d, 0, 1);
      if (d2(a + f * dx, b + f * dy, q.x, q.y) < (q.r * .9) ** 2) return true;
    }
  }
  return false;
}
function damageGate(g, dmg) {
  if (g.broken || !(dmg > 0)) return;
  g.hp = Math.max(0, g.hp - dmg);
  if (g.hp) return;
  g.broken = true;
  for (const cell of G.world.grid) for (let i = cell.length - 1; i >= 0; i--)
    if (cell[i].gate === g) cell.splice(i, 1);
  for (const a of G.aliens) if (d2(a.x, a.y, g.x, g.y) < 520 ** 2) { a.losT = a.mlosT = 0; a.nav = null; }
  recordNoise(560, g);
  burst(g.x, g.y, 16, '#ffc347', 110, .55, 3); AU.play('boom', 0, g.x, g.y);
  msg('Gate down · direct route open', '#ffd23c');
}
function bulletGate(b) {
  for (const q of rocksAt(b.x, b.y)) if (q.gate && d2(q.x, q.y, b.x, b.y) < (q.r * .9) ** 2) {
    if (!b.blast) damageGate(q.gate, b.dmg);
    return true;
  }
  return false;
}
function blastGates(x, y, radius, dmg) {
  for (const g of G.world.gates) if (!g.broken && g.blocks.some(q => d2(x, y, q.x, q.y) < (radius + q.r) ** 2)) damageGate(g, dmg);
}

/* The slab is shared across the three stations. Live power, alarm and damage
   are drawn separately after the streamed terrain. */
let deckArt;
function makeDeck() {
  const art = makeCanvas(512, 512), c = art.getContext('2d'), rnd = mulberry32(0x8080);
  c.translate(256, 256); c.scale(2, 2);
  c.beginPath();
  for (let i = 0; i < 12; i++) { const a = (i + .5) * TAU / 12; c.lineTo(120 * Math.cos(a), 120 * Math.sin(a)); }
  c.closePath(); c.lineWidth = 6; c.strokeStyle = '#1a2126'; c.stroke();
  const steel = c.createLinearGradient(-112, -112, 74, 100);
  steel.addColorStop(0, '#777b79'); steel.addColorStop(.55, '#495255'); steel.addColorStop(1, '#252d32');
  c.fillStyle = steel; c.fill(); c.clip();
  for (let y = -120; y < 120; y += 30) for (let x = -120; x < 120; x += 40) {
    c.fillStyle = 'rgba(12,20,28,' + rnd() * .18 + ')'; c.fillRect(x, y, 40, 30);
    c.strokeStyle = '#24292a'; c.lineWidth = 1.5; c.strokeRect(x, y, 40, 30);
    c.fillStyle = '#999980'; c.fillRect(x + 3, y + 3, 2, 2); c.fillRect(x + 35, y + 25, 2, 2);
    c.fillStyle = '#131f26';
    for (let j = 0; j < 7; j++) c.fillRect(x + 6 + j * 4.4, y + 9, 2, 12);
  }
  for (let j = 0; j < 12; j++) {
    c.rotate(TAU / 12);
    c.fillStyle = '#111b20'; c.fillRect(-32, -117, 64, 11);
    c.save(); c.transform(1, 0, -.37, 1, -41, 0); c.fillStyle = '#e4a935';
    for (let x = -29; x < 29; x += 14) c.fillRect(x, -115, 7, 7);
    c.restore();
    c.fillStyle = '#919391'; c.fillRect(-29, -107, 58, 1);
  }
  return art;
}
function deckLabel(text, x, y, col) {
  ctx.save(); ctx.fillStyle = '#10191eeb'; ctx.font = '700 11px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center'; const w = ctx.measureText(text).width;
  ctx.fillRect(x - w / 2 - 6, y - 12, w + 12, 17); ctx.fillStyle = col; ctx.fillText(text, x, y);
  ctx.restore();
}
function drawCircuit(s, vis) {
  ctx.save();
  for (const o of s.nodes) {
    if (!vis(o.x, o.y, 160)) continue;
    const col = o.done ? '#97a1a4' : o.hub ? '#ffb21e' : '#5affc8';
    ctx.save(); ctx.translate(0, v25Lift(groundZ(o.x, o.y)));
    if (!tb25Deck(o)) ctx.drawImage(deckArt || (deckArt = makeDeck()), o.x - 128, o.y - 128, 256, 256); // 2.5D: 07s-tithe-bases25
    ctx.strokeStyle = col; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(o.x, o.y, o.hub && s.active ? DECK_RADIUS : 58, 0, TAU); ctx.stroke();
    if (o.hub && s.active && !o.done) {
      ctx.strokeStyle = '#f3f6ff'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(o.x, o.y, 51, -Math.PI / 2, -Math.PI / 2 + TAU * o.progress); ctx.stroke();
    }
    ctx.restore();
    v25Put(drawTerminal, {x:o.x, y:o.y, label:o.label, unlocked:o.unlocked, done:false});
    const near = d2(o.x, o.y, G.player.x, G.player.y) < 58 ** 2 && !G.termPanel;
    const title = o.done ? 'OFFLINE' : s.active ? (o.hub ? 'HOLD THE DECK' : 'BYPASSED') :
      (near ? '[' + controlLabel('KeyE') + '] ' : '') + (o.hub ? 'OVERRIDE · 90 s LIMIT' : o.head + ' · UNSEEN');
    if (!tb25Words(o, title, o.x, o.y + v25Lift(groundZ(o.x, o.y) + 150), col)) deckLabel(title, o.x, o.y - 62, col);
  }
  for (const g of G.world.gates) {
    if (!vis(g.x, g.y, 130)) continue;
    const up = tb25Gate(g);
    ctx.save(); ctx.translate(g.x, g.y); ctx.rotate(g.a);
    if (up) { /* drawn upright by 07s-tithe-bases25 */ } else if (g.broken) {
      for (let i = 0; i < 10; i++) {
        ctx.fillStyle = i % 2 ? '#3b3732' : '#65533b';
        ctx.fillRect(Math.sin(i * 5) * 14, i * 15 - 73, 7, 8);
      }
    } else {
      ctx.fillStyle = '#10171d'; ctx.fillRect(-15, -87, 30, 174);
      for (let i = -4; i <= 4; i++) {
        const y = i * 18;
        ctx.fillStyle = '#667584'; ctx.fillRect(-13, y - 8, 26, 16);
        ctx.fillStyle = '#263642'; ctx.fillRect(-11, y - 7, 22, 12);
        ctx.strokeStyle = g.hp < g.max * .4 ? '#ff725a' : '#ffc13b'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(6, y - 6); ctx.lineTo(-5, y); ctx.lineTo(6, y + 6); ctx.stroke();
      }
      ctx.fillStyle = '#ff7641'; ctx.fillRect(-7, -85, 14, 3); ctx.fillRect(-7, 82, 14, 3);
    }
    ctx.restore();
    if (!g.broken && d2(g.x, g.y, G.player.x, G.player.y) < 320 ** 2) {
      const labelY = g.y + (up ? v25Lift(groundZ(g.x, g.y) + 74) : g.sa < -.55 ? -26 : 31);
      if (tb25Words(g, 'BREAK GATE  /  FLANK', g.x, labelY, '#ffd23c', g.hp / g.max)) continue;
      deckLabel('BREAK GATE  /  FLANK', g.x, labelY, '#ffd23c');
      if (g.hp < g.max) bar(g.x, labelY + 8, 52, g.hp / g.max, '#ffc13b');
    }
  }
  ctx.restore();
}

/* A single flood for the tactical route layer and seeded map checks. Stamp
   only the bounds of each solid. The extra 4 units over the player's radius
   keep the 20-unit segments clear at the midpoint between two open cells. */
function footRoutes(w) {
  const step = 20, width = Math.floor(w.W / step), height = Math.floor(w.H / step);
  const back = new Int32Array(width * height).fill(-1), queue = new Int32Array(back.length);
  const pos = i => ({ x: i % width * step + step / 2, y: Math.floor(i / width) * step + step / 2 });
  const add = (o, size) => {
    const r = size + 17;
    for (let y = Math.max(0, Math.floor((o.y - r) / step)); y < height && y * step <= o.y + r; y++)
      for (let x = Math.max(0, Math.floor((o.x - r) / step)); x < width && x * step <= o.x + r; x++)
        if (d2(x * step + step / 2, y * step + step / 2, o.x, o.y) <= r * r) back[y * width + x] = -2;
  };
  for (const q of w.rocks) add(q, q.r);
  for (const g of w.gates || []) if (!g.broken) for (const q of g.blocks) add(q, q.r);
  for (const q of w.pools) add(q, q.r);
  for (const q of w.pois) add(q, POI_DEF[q.k].solid);
  for (const n of w.nests) if (n.fab || n.spire) add(n, n.r);
  if (w.heart && !w.heart.dead) add(w.heart, w.heart.r);
  if (w.evac) add(w.evac, 46);
  if (w.roost && !w.roost.dead) add(w.roost, 30);
  if (w.tower && !w.tower.dead) add(w.tower, 26);
  const start = Math.floor(w.start.x / step) + Math.floor(w.start.y / step) * width;
  let count = 0;
  if (back[start] === -1) queue[count++] = back[start] = start;
  const next = [-1, 1, -width, width];
  for (let h = 0; h < count; h++) {
    const i = queue[h];
    for (const off of next) {
      const j = i + off;
      if (j < width || j >= back.length - width || j % width === 0 || j % width === width - 1 || back[j] !== -1) continue;
      queue[count++] = j; back[j] = i;
    }
  }
  return (target, reach = 40) => {
    let best = -1, dist = reach ** 2;
    for (let y = Math.max(0, Math.floor((target.y - reach) / step)); y < height && y * step <= target.y + reach; y++)
      for (let x = Math.max(0, Math.floor((target.x - reach) / step)); x < width && x * step <= target.x + reach; x++) {
        const i = y * width + x;
        if (back[i] < 0) continue;
        const q = pos(i), d = d2(q.x, q.y, target.x, target.y);
        if (d < dist) { best = i; dist = d; }
      }
    const steps = [];
    for (let i = best; i >= 0 && i !== start; i = back[i]) steps.push(pos(i));
    if (best >= 0) steps.push(pos(start));
    return steps;
  };
}
function planRecon(w) {
  const routes = footRoutes(w);
  const targets = w.sabotage ? w.sabotage.nodes.slice(1) : w.evac ? [w.evac.con] : w.heart ? [w.heart] :
    w.cells || (w.den ? [w.den] : w.terminals);
  const near = targets.slice().sort((a,b) => d2(w.start.x, w.start.y, a.x,a.y) - d2(w.start.x, w.start.y, b.x,b.y))[0];
  const radar = w.pois.find(q => q.k === 'mast');
  return [radar ? routes(radar, 64) : [], near && !w.den ? routes(near, w.heart ? 105 : 48) : []];
}
function drawRecon(c, ox, oy, k, label) {
  const w = G.world;
  if (G.phase !== 'obj' || G.arcade || G.tut) return;
  c.save();
  if (w.routes && G.clock < 180) {
    for (let i = 0; i < w.routes.length; i++) {
      c.strokeStyle = i ? '#ffd777a0' : '#6cdaffa0'; c.lineWidth = 1.7;
      c.beginPath(); c.setLineDash([5,4]);
      for (const p of w.routes[i]) c.lineTo(ox + p.x * k, oy + p.y * k);
      c.stroke();
    }
    c.setLineDash([]);
  }
  for (const g of w.gates || []) if (!g.broken) {
    c.strokeStyle = '#ffbb40'; c.lineWidth = 3; c.beginPath();
    for (const q of g.blocks) c.lineTo(ox + q.x * k, oy + q.y * k);
    c.stroke();
  }
  const x = ox + w.start.x * k, y = oy + w.start.y * k;
  c.strokeStyle = '#aaffe4'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, 250 * k, 0, TAU); c.stroke();
  label('LZ · REGROUP', x, y - 250 * k - 3, '#aaffe4');
  c.restore();
}
// Post-lighting indicators must remain legible on dark maps and low settings.
function missionMarks() {
  const p = G.player, w = G.world, z = SCALE;
  if (G.tut || G.range || G.arcade?.prep > 0 || G.result != null) return;
  const sx = x => w2sx(x), sy = (x, y) => w2sy(y, groundZ(x, y));
  if (G.phase === 'obj') {
    for (const n of w.nests) {
      if (n.dead || d2(p.x, p.y, n.x, n.y) > 365 ** 2) continue;
      ctx.save();
      const col = n.fab ? '#ffb16d' : '#ffce7a';
      for (const h of n.holes) if (!h.dead) {
        const x = sx(h.x), y = sy(h.x, h.y), r = (h.r + 3) * z;
        ctx.beginPath();
        for (let k = 0; k < 4; k++) {
          const a = (k + .5) * TAU / 4;
          ctx.moveTo(x + r * Math.cos(a - .28), y + r * V25.KY * Math.sin(a - .28));
          groundArc(ctx, x, y, r, a - .28, a + .28);
        }
        ctx.strokeStyle = '#181013'; ctx.lineWidth = 4; ctx.stroke();
        ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.stroke();
      }
      deckLabel(n.fab ? 'BLAST VENTS' : n.spire ? 'SHATTER PRONGS' : 'SEAL HOLES', sx(n.x), sy(n.x, n.y - 132), col);
      ctx.restore();
    }
    return;
  }
  const pad = w.extract;
  if (!inView(pad.x, pad.y, 180)) return;
  ctx.save();
  const boarding = G.shuttle?.state === 'wait', waiting = G.extractT < 0 && !G.shuttle;
  const x = sx(waiting ? pad.term.x : boarding ? pad.x - 79 : pad.x), y = waiting ? sy(pad.term.x, pad.term.y) : sy(pad.x, pad.y);
  ctx.beginPath();
  if (boarding) ctx.rect(x - 24 * z, y - 20 * z, 48 * z, 40 * z);
  else groundArc(ctx, x, y, (waiting ? 50 : 111) * z, 0, TAU);
  ctx.strokeStyle = '#141414a8'; ctx.lineWidth = 5; ctx.stroke();
  ctx.strokeStyle = boarding ? '#83ffb6' : '#ffd23c'; ctx.lineWidth = 2; ctx.stroke();
  if (boarding) {
    deckLabel('BOARD · 1 s', x, y - 26 * z - 4, '#83ffb6');
    bar(x, y + 26 * z + 4, 60, G.shuttle.board, '#83ffb6');
  } else if (waiting && inExtractZone()) deckLabel(controlLabel('Space') + '  ' + codeStr(CALLIN_BY_ID.extract.code), x, y + 40 * z, '#ffd23c');
  ctx.restore();
}
