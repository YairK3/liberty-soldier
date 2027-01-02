/* Combat cues, reinforcement landings and what a death leaves behind. G.time advances on simulation steps, including through the
   reinforcement countdown. No event state is advanced by rendering. */
const COMBAT = (() => {
  const own = src => !!src && /^(your |a mine$|a gas explosion$|a (rover|walker|skiff) (crash|blowing up)$|ramming |the Sunder Charge$)/.test(src);
  function damage(p, src, hp, shield = 0) {
    if (hp > 0 || shield > 0) statHurt(src, hp);
  }

  function died(p) {
    p.recap = { src: G.lastHit || 'Unidentified', self: own(G.lastHit) };
    p.carrySwap = G.termPanel = null;
    p.sprint = p.sneak = false;
    if (G.shuttle && G.shuttle.state === 'wait') G.shuttle.board = 0;
    clearKeys();
  }

  function resetLife(p) {
    p.recap = null;
    p.hurtT = p.injT = p.fireT = p.swing = p.meleeT = p.heat = 0;
    p.trigLock = false;
    p.landingWarning = '';
    G.lastHit = null;
    G.hitMark.t = 0;
    for (const h of HITDIR) h.t = 0;
    for (const k in G.stat) G.stat[k] = 0;
  }

  // Rank a bounded set of reachable reinforcement sites once per death.
  // The player can still choose to steer directly onto an enemy.
  function danger(x, y) {
    if (G.charge?.armed && d2(x, y, G.charge.x, G.charge.y) < (SUNDER_R + 40) ** 2) return 'Sunder';
    for (const b of G.zones) if (b.c && b.c.kind !== 'stun' && inShape(strikeShape(b.c), b.x, b.y, b.ang, x, y, 24)) return 'Strike';
    for (const f of G.fires) if (d2(x, y, f.x, f.y) < (f.r + 24) ** 2) return 'Fire';
    for (const g of G.gas) if (d2(x, y, g.x, g.y) < (g.r + 24) ** 2) return 'Gas';
    for (const b of G.puddles) if (d2(x, y, b.x, b.y) < (b.r + 24) ** 2) return 'Bile';
    for (const m of G.mines) if (d2(x, y, m.x, m.y) < 100 ** 2) return 'Minefield';
    for (const s of G.strikes) if (d2(x, y, s.x, s.y) < (s.r + 28) ** 2) return 'Strike';
    for (const r of G.machRockets) if (d2(x, y, r.tx, r.ty) < 90 ** 2) return 'Rocket';
    for (const l of G.lasers) if (d2(x, y, l.x, l.y) < 70 ** 2) return 'Laser';
    for (const n of G.nades) if (n.k !== 'smokecan' && n.k !== 'stunnade' && d2(x, y, n.tx, n.ty) < 166 ** 2) return 'Grenade';
    for (const a of G.aliens) if (a.hp > 0 && d2(x, y, a.x, a.y) < (140 + a.r) ** 2) return 'Hostiles';
    return '';
  }
  function occupied(x, y) {
    for (const v of G.walkers) if (v.hp > 0 && d2(x, y, v.x, v.y) < (WALKER.r + 22) ** 2) return true;
    for (const v of G.rovers) if (!v.dead && d2(x, y, v.x, v.y) < (ROVER.half + ROVER.r + 22) ** 2) return true;
    for (const e of EMP.list) if (e.hp > 0 && empDist2(e, x, y) < (22 + (e.d.kind === 'wall' ? e.d.th : e.d.r)) ** 2) return true;
    return false;
  }
  function landing(p) {
    const w = G.world, at = exSafe(p.x, p.y) || p, x = clamp(at.x, 40, w.W - 40), y = clamp(at.y, 40, w.H - 40); // 06g-exits: never behind the fire line
    let best, min = Infinity;
    const turn = G.deaths * 2.4;
    for (let i = 0; i < 64; i++) {
      const a = i * 2.4 + turn, radius = 112 + 94 * (i >> 4);
      const q = missionSpot(w, x + radius * Math.cos(a), y + radius * Math.sin(a), 21);
      if (occupied(q.x, q.y) || exSafe(q.x, q.y)) continue;
      const risk = danger(q.x, q.y);
      let cost = (risk === 'Hostiles' ? 4000 : risk ? 16000 : 0) + Math.hypot(q.x - x, q.y - y);
      for (const b of G.aliens) if (b.hp > 0 && d2(q.x, q.y, b.x, b.y) < 300 ** 2) {
        cost += Math.max(0, 300 - Math.hypot(q.x - b.x, q.y - b.y)) * (b.r >= 20 ? 2 : 1);
      }
      if (cost < min) { min = cost; best = q; }
      if (!risk && cost < 145) break;
    }
    return best || missionSpot(w, w.start.x, w.start.y, 21);
  }

  function descend(p) {
    // A wall may deploy under the pod during descent. Correct illegal sites
    // only. Deliberately steering onto a target remains possible.
    if (p.dropT <= 0) {
      let q = missionSpot(G.world, p.x, p.y, 17);
      if (occupied(q.x, q.y) || exSafe(q.x, q.y)) q = landing(p);
      p.x = q.x; p.y = q.y;
      p.landingWarning = '';
      return;
    }
    const risk = occupied(p.x, p.y) || !missionClear(G.world, p.x, p.y, 17) ? 'Blocked' : danger(p.x, p.y);
    if (risk && !p.landingWarning) AU.play('landwarn');
    p.landingWarning = risk;
  }

  function dropGear(p) {
    const q = missionSpot(G.world, p.x, p.y, 17);
    const base = { x: q.x, y: q.y, fall: 0, landed: true, used: false, life: 0, recovery: G.deaths };
    const offset = dx => missionClear(G.world, q.x + dx, q.y, 17) ? q.x + dx : q.x;
    if (p.pack) {
      p.pack.target = null;
      G.pods.push({ ...base, x: offset(16), kind: 'pack', pack: p.pack });
      p.pack = null;
    }
    if (p.weapons[1]) {
      G.pods.push({ ...base, x: offset(-16), kind: 'weapon', weap: p.weapons[1] });
      p.weapons[1] = null;
      p.cur = 0;
    }
    if (G.carried.c + G.carried.r) {
      G.sampleDrops.push({ x: q.x, y: q.y, ...G.carried });
      G.carried.c = G.carried.r = 0;
    }
    dropCarried(p);
  }

  function checkDrops() {
    // A subsequent emplacement can cover a previously legal recovery point.
    const w = G.world;
    if ((!G.sampleDrops.length && !G.pods.length) || w.checkGear > G.time) return;
    w.checkGear = G.time + 1;
    const repair = q => {
      if (!missionClear(w, q.x, q.y, 15)) Object.assign(q, missionSpot(w, q.x, q.y, 17));
    };
    for (const d of G.sampleDrops) repair(d);
    for (const d of G.pods) if (d.recovery) repair(d);
  }

  function lowMag(w) {
    if (w.def.mag < 4 || w.ammo !== Math.floor(w.def.mag * .25)) return;
    AU.play('lowmag');
  }

  // A penetrated front plate fractures after sustained damage. Only change
  // this individual enemy's front rating. Ricochets never wear it down.
  function plate(a, amount) {
    a.plateDamage = (a.plateDamage || 0) + amount;
    if (a.plateDamage < .45 * a.max) return;
    a.front = a.d.armor || 0;
    a.shield = false;
    a.broken = true;
    AU.play('fracture', 0, a.x, a.y);
  }
  function heavy(a) {
    a.heardHeavy = true;
    AU.play(a.d.mach ? 'heavyservo' : a.d.coda ? 'orbcharge' : 'heavygrowl', 0, a.x, a.y);
  }

  return { damage, died, resetLife, landing, descend, dropGear, checkDrops, lowMag, plate, heavy };
})();
