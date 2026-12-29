/* Per-life feedback. G.time advances on simulation steps, including through the
   reinforcement countdown. No event state is advanced by rendering. */
const COMBAT = (() => {
  const own = src => !!src && /^(your |a mine$|a gas explosion$|a (rover|walker|skiff) (crash|blowing up)$|ramming |the Sunder Charge$)/.test(src);
  function damage(p, src, hp, shield = 0) {
    if (!(hp > 0 || shield > 0)) return;
    statHurt(src, hp);
    const list = p.recent || (p.recent = []);
    const t = G.time;
    // Fold consecutive ticks of the same hazard. Keep damage from earlier
    // than the eight second window out, even during a long exposure.
    while (list.length && t - list[0].start > 8) list.shift();
    const last = list[list.length - 1];
    if (last && last.src === src && t - last.t <= .35 && t - last.start < 1) {
      last.hp += hp; last.shield += shield; last.t = t;
    } else {
      list.push({ src, hp, shield, start: t, t, self: own(src) });
      if (list.length > 24) list.shift();
    }
  }

  function died(p) {
    const lost = [], c = carrying();
    if (p.weapons[1]) lost.push(p.weapons[1].def.short);
    if (p.pack) lost.push(p.pack.def.short || p.pack.def.name);
    if (G.carried.c) lost.push(G.carried.c + ' common');
    if (G.carried.r) lost.push(G.carried.r + ' rare');
    if (c) lost.push(c === G.world.blackbox ? 'Black box' : c.mxName ? c.mxName : c.shell ? 'Shell' : 'Power cell');
    const injuries = [];
    if (injured('arm')) injuries.push('Arm injury');
    if (injured('leg')) injuries.push('Leg injury');
    if (p.bleed > 0) injuries.push('Bleeding');
    const events = (p.recent || []).filter(e => G.time - e.start <= 8).slice(-3).reverse();
    p.recap = { time: G.time, src: G.lastHit || 'Unidentified', self: own(G.lastHit), events, lost, injuries };
    p.recent = [];
    p.carrySwap = G.termPanel = null;
    p.sprint = p.sneak = false;
    if (G.shuttle && G.shuttle.state === 'wait') G.shuttle.board = 0;
    clearKeys();
  }

  function resetLife(p) {
    p.recap = null;
    p.recent = [];
    p.hurtT = p.injT = p.fireT = p.swing = p.meleeT = p.heat = p.shieldLostT = 0;
    p.trigLock = false;
    p.landingWarning = '';
    p.magNotice = null;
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
    G.player.magNotice = w;
    G.player.magNoticeT = G.time + 1.1;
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
    event(a, 'broken');
    AU.play('fracture', 0, a.x, a.y);
  }
  const events = {
    bounce: ['DEFLECTED', '#ecf1fa', 3], half: ['½ DAMAGE', '#d8e1ed', 1],
    weak: ['WEAK POINT', '#ffcb58', 3], ambush: ['AMBUSH', '#ffcb58', 2],
    stagger: ['STAGGER', '#fff', 2], broken: ['PLATE BROKEN', '#ffce6c', 5],
    shield: ['SHIELD LOST', '#83dfff', 4], heavy: ['HEAVY', '#ff977c', 1]
  };
  function event(a, kind) {
    if (G.ally && kind !== 'broken') return;
    if (a.cue && a.cueUntil > G.time && events[a.cue][2] > events[kind][2]) return;
    a.cue = kind;
    a.cueUntil = G.time + (kind === 'broken' || kind === 'heavy' || kind === 'shield' ? 1.1 : .58);
  }
  function heavy(a) {
    a.heardHeavy = true;
    event(a, 'heavy');
    AU.play(a.d.mach ? 'heavyservo' : a.d.coda ? 'orbcharge' : 'heavygrowl', 0, a.x, a.y);
  }

  const ink = '#0c121a', paper = '#f1f4f7', amber = '#ffd23c', alert = '#ff8b70', blue = '#8fdcff';
  // Keep lettering legible when adaptive resolution drops below one device pixel per CSS pixel.
  const size = () => Math.min(1.5, Math.max(.9, Math.min(1.36, .67 / DPR), (SAVE.controls?.hud || 100) * .01));
  const font = n => '700 ' + n + 'px "Barlow Condensed", sans-serif';
  function outline(col, width) {
    ctx.strokeStyle = 'rgba(8,12,18,.87)'; ctx.lineWidth = width + 2.5; ctx.stroke();
    ctx.strokeStyle = col; ctx.lineWidth = width; ctx.stroke();
  }
  function tag(text, x, y, color, scale) {
    const h = 19 * scale;
    ctx.font = font(Math.round(13 * scale)); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 14 * scale;
    const l = Math.round(x - w / 2), t = Math.round(y - h / 2);
    ctx.fillStyle = 'rgba(9,14,20,.9)'; ctx.fillRect(l, t, w, h);
    ctx.fillStyle = color; ctx.fillRect(l, t, 2, h); ctx.fillText(text, x + 1, y + 1);
  }

  function recap(p) {
    const r = p.recap;
    if (!r) return;
    const scale = Math.min(size(), (VW - 30) / 412, VH / 470);
    const h = 126 + r.events.length * 19;
    const rem = G.lives ? G.lives + (G.lives === 1 ? ' reserve' : ' reserves') : 'Final life';
    const inbound = !G.result && p.respawnT < 900;
    const status = inbound ? 'Pod in ' + Math.ceil(p.respawnT) + 's   /   ' + (G.departed ? 'Final life' : rem) : G.departed ? 'Destroyer gone' : 'No reserves';
    ctx.save();
    ctx.translate(Math.round(VW / 2 - 206 * scale), Math.round(VH * .54 - h * scale / 2));
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(9,14,21,.96)'; ctx.fillRect(0, 0, 412, h);
    ctx.fillStyle = r.self ? amber : alert; ctx.fillRect(0, 0, 4, h);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = font(14); ctx.fillText(r.self ? 'KIA   /   SELF-DAMAGE' : 'KIA   /   LAST 8 SECONDS', 18, 19);
    ctx.textAlign = 'right'; ctx.fillStyle = blue; ctx.fillText(status, 396, 19, 176);
    ctx.textAlign = 'left'; ctx.font = font(21); ctx.fillStyle = paper;
    ctx.fillText((r.self || !/^(an?|the) /i.test(r.src) ? r.src : 'killed by ' + r.src).toUpperCase(), 18, 44, 376);
    const amount = n => n < .05 ? '<0.1' : String(Math.round(n * 10) / 10);
    let y = 70;
    for (const e of r.events) {
      ctx.font = font(14); ctx.fillStyle = '#aebdca';
      const age = Math.max(0, r.time - e.t);
      ctx.fillText(age < .05 ? 'Impact' : '−' + age.toFixed(1) + 's', 18, y);
      ctx.fillStyle = e.self ? amber : paper;
      ctx.fillText((e.self ? 'Self · ' : '') + e.src, 82, y, 184);
      ctx.textAlign = 'right';
      ctx.fillText((e.shield ? '−' + amount(e.shield) + ' shield  ' : '') + (e.hp ? '−' + amount(e.hp) + ' HP' : ''), 396, y, 124);
      ctx.textAlign = 'left'; y += 19;
    }
    ctx.fillStyle = '#38424f'; ctx.fillRect(18, y - 4, 378, 1);
    ctx.font = font(14); ctx.fillStyle = '#c0cdda'; ctx.fillText(r.injuries.join('  ·  ') || 'No active injuries', 18, y + 12, 376);
    ctx.fillStyle = blue; ctx.fillText((r.lost.length ? 'Dropped   /   ' + r.lost.join('  ·  ') : 'No gear or samples dropped'), 18, y + 34, 376);
    ctx.restore();
  }

  // The parts of q's rim that no other area of the list covers: overlapping patches read as one zone, not as a chain of rings.
  function openArcs(list, q) {
    const cut = [], me = list.indexOf(q);
    for (let i = 0; i < list.length; i++) {
      const o = list[i]; if (i === me || !(o.r > 0)) continue;
      const dx = o.x - q.x, dy = o.y - q.y, d = Math.hypot(dx, dy);
      if (d >= q.r + o.r || d <= q.r - o.r && (d < q.r - o.r || i > me)) continue; // apart, or it lies inside q (of two equal ones the first is drawn)
      if (d <= o.r - q.r) return [];
      const m = Math.atan2(dy, dx), h = Math.acos(clamp((d * d + q.r * q.r - o.r * o.r) / (2 * d * q.r), -1, 1));
      let a = (m - h) % TAU; if (a < 0) a += TAU;
      if (a + 2 * h > TAU) cut.push([a, TAU], [0, a + 2 * h - TAU]); else cut.push([a, a + 2 * h]);
    }
    if (!cut.length) return [[0, TAU]];
    cut.sort((u, v) => u[0] - v[0]);
    const out = []; let at = 0;
    for (const [u, v] of cut) { if (u > at + .01) out.push([at, u]); if (v > at) at = v; }
    if (at < TAU - .01) out.push([at, TAU]);
    return out;
  }

  // Screen-space silhouettes go above every lighting preset, flashes and smoke.
  // Draw a single batched path per warning type, with a dark keyline for snow.
  function overlay(sx, sy) {
    const p = G.player;
    if (p.dead || G.result) return;
    const z = SCALE, ox = VW / 2 + sx - G.cam.x * z;
    const Y = (x, y, h) => w2sy(y, groundZ(x, y) + (h || 0), sy); // screen y of a ground point, h above it
    const px = p.x * z + ox, py = Y(p.x, p.y, p.z), s = size();
    ctx.save(); ctx.lineJoin = 'round';
    let any = false;
    ctx.beginPath();
    for (const b of BULLETS) {
      if (!b.on || b.from !== 1 || !inView(b.x, b.y, 20)) continue;
      const x = b.x * z + ox, y = V25.on ? w2sy(b.y, pl25ShotAbs(b), sy) : Y(b.x, b.y);
      const v = 7 / (Math.hypot(b.vx, b.vy) || 1), dx = b.vx * v, dy = b.vy * v;
      ctx.moveTo(x - dy, y + dx); ctx.lineTo(x + dx, y + dy); ctx.lineTo(x + dy, y - dx);
      any = true;
    }
    if (any) outline('#ffad84', 2);
    ctx.beginPath(); any = false;
    for (const m of G.mines) if (inView(m.x, m.y, 20)) {
      const x = m.x * z + ox, y = Y(m.x, m.y);
      ctx.moveTo(x, y - 8); ctx.lineTo(x + 8, y + 6); ctx.lineTo(x - 8, y + 6); ctx.closePath();
      if (m.arm <= 0) { ctx.moveTo(x, y - 3); ctx.lineTo(x, y + 3); }
      any = true;
    }
    if (any) outline(amber, 1.5);
    function areas(list, name, col, dashed) {
      if (!list.length) return;
      ctx.beginPath();
      let nearest, min = Infinity;
      for (const q of list) {
        if (!(q.r > 0) || q.plain || !inView(q.x, q.y, q.r + 12)) continue;
        const x = q.x * z + ox, y = Y(q.x, q.y), r = q.r * z;
        for (const [a0, a1] of openArcs(list, q)) { const c = Math.cos(a0) * r, n = Math.sin(a0) * r; ctx.moveTo(x + c, y + n * V25.KY); groundArc(ctx, x, y, r, a0, a1); }
        const d = d2(q.x, q.y, p.x, p.y);
        if (d < min) { min = d; nearest = q; }
      }
      if (!nearest) return;
      if (dashed) ctx.setLineDash([6, 6]);
      ctx.globalAlpha = .78; outline(col, 1.4); ctx.globalAlpha = 1;
      if (dashed) ctx.setLineDash([]);
      tag(name, nearest.x * z + ox, Y(nearest.x, nearest.y - nearest.r), col, s);
    }
    areas(G.fires, 'FIRE', '#ffad63', false);
    areas(G.gas, 'GAS', '#bdff78', true);
    areas(G.puddles, 'BILE', '#edff80', true);
    any = false; ctx.beginPath();
    for (const a of G.aliens) {
      if (a.hp <= 0) continue;
      if (a.type === 'levy' && a.state === 1) { ring(a.tx, a.ty, 58); continue; }
      if (a.bite > 0 && !a.stun && inView(a.x, a.y, 60)) ring(a.x, a.y, a.r + 6);
    }
    function ring(x, y, r) {
      const cx = x * z + ox, cy = Y(x, y);
      ctx.moveTo(cx + r * z, cy); groundArc(ctx, cx, cy, r * z, 0, TAU);
      any = true;
    }
    for (const q of G.machRockets) ring(q.tx, q.ty, 58);
    for (const q of G.lobs) ring(q.tx, q.ty, 60);
    for (const q of G.strikes) if (q.warn && q.t < 1.2 && q.r > 0) ring(q.x, q.y, q.r);
    if (any) { ctx.setLineDash([9, 5]); outline('#ff8262', 2); ctx.setLineDash([]); }

    const r = Math.max(19, (p.r + 8) * z);
    const drop = p.reinforce && p.dropT > 0, hot = drop && p.landingWarning;
    if (drop || p.inv > 0 || p.hurtT > 0 || G.booms.length || G.flash > 0 || G.stat.fire > 0 || G.stat.gas > 0) {
      ctx.beginPath();
      for (let k = 0; k < 4; k++) {
        const a = Math.PI / 2 * k + .5;
        ctx.moveTo(px + r * Math.cos(a), py + r * Math.sin(a)); ctx.arc(px, py, r, a, a + .58);
      }
      outline(hot ? alert : p.inv > 0 || drop ? blue : paper, 2.2);
    }
    if (drop) tag(hot ? '!   ' + hot.toUpperCase() + '   /   STEER CLEAR' : 'POD   /   STEER TO LAND', px, py + r + 23, hot ? alert : blue, s);
    else if (p.shieldLostT > G.time) tag('SHIELD DOWN', px, py + r + 18, blue, s);
    else if (p.inv > 0 && G.deaths) tag('PROTECTED   ' + p.inv.toFixed(1) + 's', px, py + r + 18, blue, s);
    else if (!p.mech && !p.car && !p.emp && p.magNoticeT > G.time && p.magNotice === curWeapon() && p.reloadT <= 0)
      tag(p.magNotice.mags || p.magNotice.def.inf ? 'LOW MAG' : 'LAST MAG', px, py + r + 18, amber, s);

    let count = 0;
    for (const a of G.aliens) {
      if (!(a.cueUntil > G.time) || !inView(a.x, a.y, 80)) continue;
      const x = a.x * z + ox, y = V25.on ? Y(a.x, a.y - a.r, (a.z || 0) + a.r + (a.h || 0)) : Y(a.x, a.y - a.r - (a.h || 0));
      const [label, color] = events[a.cue], f = Math.min(1, (a.cueUntil - G.time) * 5);
      ctx.globalAlpha = f;
      tag(label, x, y - (a.calling ? 60 : 25) * s - (1 - f) * 10, color, s);
      ctx.beginPath();
      if (a.cue === 'broken') {
        const w = 6 + 8 * (1 - Math.min(1, a.cueUntil - G.time));
        for (const i of [-1, 1]) { ctx.moveTo(x + i * w, y - 12); ctx.lineTo(x + i * (w + 4), y - 8); ctx.lineTo(x + i * (w + 1), y - 3); }
      } else if (a.cue === 'stagger') {
        for (let k = 0; k < 2; k++) { const h = y - 11 + k * 5; ctx.moveTo(x - 7, h); ctx.lineTo(x + 7, h); }
      } else if (a.cue === 'shield') {
        ctx.moveTo(x - 6, y - 12); ctx.lineTo(x - 4, y - 6); ctx.lineTo(x, y - 3); ctx.lineTo(x + 4, y - 6); ctx.lineTo(x + 6, y - 12);
      }
      if (a.cue === 'broken' || a.cue === 'stagger' || a.cue === 'shield') outline(color, 2);
      if (++count >= 4) break;
    }
    ctx.globalAlpha = 1;
    for (const pod of G.pods) {
      if (!pod.recovery || !inView(pod.x, pod.y, 35)) continue;
      const weapon = pod.kind === 'weapon', w = pod.weap;
      const label = !weapon ? pod.pack.def.name.toUpperCase() :
        w.def.w2 ? w2PodTxt(w, pod) : w.def.short + ' · ' + (w.ammo + w.mags * w.def.mag);
      const equipped = weapon ? p.weapons[1] : p.pack;
      wLabel(label + (pod.near && equipped ? ' ' + usePrompt() + ' SWAP' : ''), pod.x, pod.y + v25Lift(groundZ(pod.x, pod.y) + 40) - (V25.on ? 0 : weapon ? 30 : 42), blue); // 09c-markers
    }
    ctx.restore();
  }

  return { openArcs, damage, died, resetLife, landing, descend, dropGear, checkDrops, lowMag, plate, event, heavy, overlay, recap };
})();
