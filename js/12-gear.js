/* Field kit and practice. Classic script, loaded after the roster and before boot. */

/* G11. Only commit to a throw once its real footprint is legal. Offensive
   beacons can still attach to a moving creature on impact; pods stay put. */
function podObstruction(c, x, y, ang) {
  const wall = c.pod === 'barrier', mount = EMP_DEF[c.pod], vehicle = c.pod === 'walker' || c.pod === 'rover' || c.pod === 'skiff' || c.pod === 'bulwarkmech';
  const r = wall ? mount.th + 2 : mount ? mount.seat + 18 : vehicle ? 36 : 18;
  const solid = wall || mount || vehicle || TURRET_DEF[c.pod];
  const w = G.world;
  const steps = wall ? Math.ceil(mount.len / 10) : 0;
  for (let j = 0; j <= steps; j++) {
    const t = steps ? mount.len * (j / steps - 0.5) : 0;
    const px = x - Math.sin(ang) * t, py = y + Math.cos(ang) * t;
    if (!freeSpot(px, py, r) || !missionClear(w, px, py, r)) return wall ? 'Wall needs open ground' : 'Terrain blocked';
    if (!solid) continue;
    if ([w.extract.term, w.heart, w.gen, w.evac?.con, w.evac?.pad, G.charge, ...w.terminals, ...(w.sabotage?.nodes || [])].some(e => e && d2(e.x, e.y, px, py) < (r + 22) ** 2) ||
        d2(w.extract.x - 79, w.extract.y, px, py) < (r + 30) ** 2 || mxKeep(w).some(q => d2(q[0], q[1], px, py) < (r + Math.min(q[2], 60)) ** 2)) return 'Keep access clear';
    if (EMP.list.some(e => e.hp > 0 && empDist2(e, px, py) < (r + (e.d.th || e.d.r)) ** 2) ||
        G.turrets.some(a => d2(a.x, a.y, px, py) < (r + 19) ** 2) ||
        G.rovers.some(a => !a.dead && d2(a.x, a.y, px, py) < (r + 32) ** 2) ||
        G.walkers.some(a => !a.spent && d2(a.x, a.y, px, py) < (r + 24) ** 2) || gearAny('blocked', px, py, r)) return 'Equipment in the way'; // gear packs (02c)
  }
  return '';
}
function beaconTarget(c) {
  const p = G.player, raw = aimPoint(throwRange(c));
  let { x, y } = c.id === 'sunder' && typeof sunderTarget === 'function' ? sunderTarget(raw.x, raw.y) : raw;
  const ang = Math.atan2(y - p.y, x - p.x);
  if (G.world.h25) ({ x, y } = h25Pod(x, y, c)); // 2.5D: slides off a cliff edge (04m)
  if (c.kind !== 'pod') {
    for (let k = 0; k < 30 && !freeSpot(x, y, 18); k++) { x += (p.x - x) * 0.15; y += (p.y - y) * 0.15; }
  }
  const reason = !callinReady(c) ? notReadyReason(c)
    : c.kind === 'pod' ? podObstruction(c, x, y, ang) : freeSpot(x, y, 18) ? '' : 'Terrain blocked';
  const flight = 0.2 + Math.hypot(x - p.x, y - p.y) / 1400;
  const delay = c.delay * (c.kind === 'pod' && hasModule('hellpod') ? 0.6 : 1);
  const wait = firstImpact(c, x, y);
  return { x, y, ang, flight, delay, reason, eta: flight + delay + wait, moved: d2(raw.x, raw.y, x, y) > 1 };
}
// Earliest impact offset from launch. Cluster and barrage timings include
// random scatter, so the preview gives the lower bound for those strikes.
function firstImpact(c, x, y) {
  if (c.first != null) return typeof c.first === 'function' ? c.first(x, y) : c.first; // gear packs (02c)
  switch (c.kind) {
    case 'pod': return 1;
    case 'precision': return 0.05;
    case 'heavy': return jetT(0) + 0.06;
    case 'barrage': return 0.35;
    case 'strafe': return jetT(-220);
    case 'cluster': return jetT(-150);
    case 'napalm': return jetT(-160);
    case 'napalm2': return jetT(-85);
    case 'battery': {
      const battery = G.world.pois.find(q => q.k === 'battery' && q.done);
      return 1.8 + (battery ? Math.hypot(x - battery.x, y - battery.y) : 3000) / 3200;
    }
    default: return 0;
  }
}
function refundPod(c, reason) {
  if (G.range?.trial === c.id) G.range.deployed = false;
  G.cd[c.id] = 0;
  if (c.uses) G.uses[c.id] = Math.max(0, (G.uses[c.id] || 0) - 1);
  if (c.bonus) { G.bonus[c.id] = (G.bonus[c.id] || 0) + 1; buildActive(); }
  G.stratUsed = Math.max(0, G.stratUsed - 1); statCall(c, -1);
  msg(reason + ' · ' + c.name + ' refunded', '#ffd23c');
  AU.play('err');
}
// This ring is separate from a shield dome's protective footprint. Both
// supply and support capsules inflict landing damage at the same radius.
function podDanger(x, y, alpha) {
  const close = !G.player.dead && d2(G.player.x, G.player.y, x, y) < POD_DANGER ** 2;
  ctx.save(); ctx.globalAlpha *= alpha; y += v25Flat(x, y);
  ctx.beginPath(); ctx.arc(x, y, POD_DANGER, 0, TAU);
  ctx.fillStyle = close ? '#ff562942' : '#ff562913'; ctx.fill();
  ctx.lineWidth = (close ? 2.5 : 1.5) / SCALE;
  ctx.strokeStyle = close ? '#ff7952' : '#ff9961a8'; ctx.stroke();
  ctx.restore();
  return close;
}
function drawPlacement(c, t) {
  const invalid = !!t.reason, col = invalid ? '#ff916a' : '#ffffff';
  const text = invalid ? '× ' + t.reason : (t.moved ? 'Adjusted · ' : '') + '≈ ' + t.eta.toFixed(1) + ' s' +
    (c.kind === 'laser' ? ' · Tracks' : c.kind !== 'pod' && !['nuke', 'barrage'].includes(c.kind) ? ' · Sticky' : '');
  ctx.save(); ctx.translate(t.x, t.y + v25Flat(t.x, t.y));
  if (c.pod === 'barrier') {
    ctx.save(); ctx.rotate(t.ang + Math.PI / 2);
    ctx.fillStyle = invalid ? '#ff684788' : '#b3ffa966';
    const d = EMP_DEF.barrier;
    ctx.fillRect(-d.len / 2, -d.th, d.len, 2 * d.th);
    ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.strokeRect(-d.len / 2, -d.th, d.len, 2 * d.th); ctx.restore();
  }
  const px = clamp(13 / SCALE, 12, 24), h = Math.max(28, px * 1.7);
  ctx.font = 'bold ' + px + 'px "Barlow Condensed", sans-serif'; ctx.textAlign = 'center';
  const width = ctx.measureText(text).width + px;
  ctx.fillStyle = '#111a24e8'; ctx.fillRect(-width / 2, h - px, width, px * 1.4);
  ctx.fillStyle = col; ctx.fillText(text, 0, h);
  ctx.restore();
}
// Recheck before firing. A chosen target can move behind cover, turn armour
// toward a gun or enter the player's safety radius between target scans.
function safeSentryShot(t) {
  const a = t.target, p = G.player, mortar = t.type === 'mortar', rocket = t.type === 'rsentry';
  if (!a || a.hp <= 0 || a.under || a.emerge > 0) return false;
  if (!mortar && !lineOfSight(t.x, t.y, a.x, a.y)) return false;
  if (mortar && a.d.fly) return false;
  if (!rocket && !mortar && armorFrom(a, t.x, t.y) > TURRET_DEF[t.type].pen) return false;
  if (!p.dead && p.dropT <= 0) {
    if (mortar && d2(a.x + (a.vx || 0) * 0.7, a.y + (a.vy || 0) * 0.7, p.x, p.y) < 130 ** 2) return false;
    if (rocket && d2(a.x, a.y, p.x, p.y) < 120 ** 2) return false;
  }
  return true;
}

/* G10. Timing uses the exact cooldown subtraction in updatePlayer. The
   comparison measures direct hits on aware, stationary targets, so fire,
   chain damage, misses, aim and bullet travel belong in the live range. */
function shotTicks(sec) {
  let n = 0;
  while (sec > 0) { n++; sec -= 1 / 60; }
  return n;
}
function shotRate(d) {
  const ticks = shotTicks(d.rate);
  // Single-round launchers use the auto-reload path after every shot.
  return Math.round(3600 / (d.serial ? ticks + 1 + shotTicks(kitReload('boltgun', d)) : d.mag === 1 && d.reload ? Math.max(ticks, shotTicks(kitReload('', d)) + 1) : ticks));
}
function kitReload(id, d) {
  const support = !PRIMARIES.includes(id) && !d.side;
  return d.reload * (support && hasModule('engineering', 3) ? 0.75 : 1) * (armourHas('hands') ? 0.75 : 1);
}
function kitTime(id, d, type, rear) {
  const a = ALIENS[type];
  const armour = rear && a.rear ? 0 : (a.front ?? a.armor ?? 0);
  if (d.pen < armour) return 'Block';
  const hit = d.dmg * (d.pellets || 1) * (d.pen === armour ? 0.5 : 1) * (rear && a.rear ? 1.5 : 1);
  let hits = Math.ceil(a.hp * DIFFS[1].hp / hit), ticks = 0;
  if (d.boom) { // darts that go off together (05g Tally): every boom[0]th hit adds boom[1] at penetration 3
    const blast = d.boom[1] * (3 < armour ? 0 : 3 === armour ? 0.5 : 1) * (rear && a.rear ? 1.5 : 1);
    for (let i = 1, hp = a.hp * DIFFS[1].hp; i <= hits; i++) if ((hp -= hit + (i % d.boom[0] ? 0 : blast)) <= 0) hits = i;
  }
  if (!Number.isFinite(hits) || hits < 1 || hits > 500) return '—';
  for (let i = 1; i < hits; i++) {
    const delay = d.burst && i % d.burst === 0 ? d.gap : d.rate;
    ticks += d.serial ? shotTicks(delay) + 1 + shotTicks(kitReload(id, d)) : Math.max(shotTicks(delay), i % d.mag === 0 ? 1 + shotTicks(kitReload(id, d)) : 0); // serial: the reload waits for the shot to finish (Quietus)
  }
  return hits === 1 ? '1 hit' : (ticks / 60).toFixed(2) + ' s';
}
const KIT_ROLE = {
  rifle: 'Flexible at medium range. Pick the marksman for light armour.',
  smg: 'Mobile while carrying cargo. The rifle reaches farther.',
  shotgun: 'Incendiary spread in a crowd. Close the gap or use a rifle.',
  dmr: 'Precise first hit. The SMG has more rounds between reloads.',
  mg: 'A sustained stream against groups. Heavy to carry and slow to reload.',
  pistol: 'Quiet fallback. The Magistrate hits harder through armour.',
  revolver: 'Hard hits and reach. The Steward reloads faster.',
  mpistol: 'Fast bursts at short range. Choose the Steward for quiet shots.',
};
function kitDialog(title, body) {
  const d = document.createElement('dialog');
  d.className = 'kit-dialog'; d.setAttribute('aria-labelledby', 'kitHeading');
  d.innerHTML = '<header><h2 id="kitHeading">' + title + '</h2><form method="dialog"><button>Close</button></form></header>' + body;
  d.addEventListener('close', () => { d.remove(); clearKeys(); }, { once: true });
  d.addEventListener('keydown', e => e.stopPropagation());
  document.body.appendChild(d); d.showModal();
  return d;
}
function compareGear() {
  const rows = [...PRIMARIES, 'mg', ...SIDEARMS].map(id => {
    const d = attDef(id);
    const selected = [primaryId(), sidearmId(), ...SAVE.loadout].includes(id);
    const name = d.short + (!isUnlocked(id) ? ' · locked' : selected ? ' ✓' : '') +
      (d.att ? '<small>' + d.att.map(x => ATTACH[x].short).join(' · ') + '</small>' : '');
    const nums = [d.pellets ? d.pellets + '×' + d.dmg : d.dmg, d.pen, (d.spread * 180 / Math.PI).toFixed(2) + '°',
      d.recoil.toFixed(2), d.mag, kitReload(id, d).toFixed(2) + ' s', Math.round(d.range / 10) + ' m',
      kitTime(id, d, 'spitter'), kitTime(id, d, 'spewer'), kitTime(id, d, 'brute', true)];
    return '<tr' + (selected ? ' class="picked"' : '') + '><th scope="row">' + name + '</th><td>' + nums.join('</td><td>') + '</td></tr>';
  }).join('');
  const special = {
    rocket: 'Splash can hit you. Carry more shots than the Gavel.',
    flame: 'Burn through armour at close range. Short reach leaves you exposed.',
    rail: 'Pierces a line. Budget a reload between shots.',
    gl: 'Clear grouped threats at midrange. Keep away from the blast.',
    arc: 'Chain through a group. Isolated distant enemies are out of reach.',
    ccannon: 'No ammo cost. Wait for the charge, then for cooldown.',
    tube: 'Heavy impact. Each tube is single-use and splash can hit you.',
    acannon: 'Reload early to avoid the empty-gun delay. Flak can hit you.',
    beam: 'Sustained hits ramp up damage. Cool off before spending a sink.'
  };
  const details = Object.entries(special).map(([id, role]) => {
    const d = WEAPONS[id], s = weaponStats(d);
    return '<tr><th scope="row">' + d.short + (!isUnlocked(id) ? ' · locked' : '') + '</th><td>' + s[0][1] +
      '</td><td>' + s[4][1] + '</td><td>' + s[3][1] + '</td><td>' + s[2][1] + '</td><td>' + role + '</td></tr>';
  }).join('');
  kitDialog('Compare equipment', '<p>Fitted stats · Healthy soldier · Normal, mission 1</p>' +
    '<div class="kit-scroll"><table><thead><tr><th>Weapon</th><th>Hit</th><th>Pen.</th><th>Spread</th><th>Kick</th><th>Mag</th><th>Reload</th><th>Range</th><th>Spitter</th><th>Spewer<br>front</th><th>Brute<br>rear</th></tr></thead><tbody>' +
    rows + '</tbody></table></div><p>Last three columns show time from first to last hit. Assumes every pellet lands, immediate follow-up bursts and no burn or ambush bonus. Equal penetration deals half damage. Lower penetration bounces.</p>' +
    '<div class="kit-roles">' + Object.entries(KIT_ROLE).map(([id, role]) => '<div><b>' + WEAPONS[id].short + '</b> ' + role + '</div>').join('') +
    '</div><details><summary>Specialist weapons · heat, blast and supply</summary><p>Base values before upgrades. Combined blast numbers assume a direct hit. Try these in the range for area and burn effects.</p>' +
    '<div class="kit-scroll"><table><thead><tr><th>Weapon</th><th>Hit</th><th>Penetration</th><th>Range</th><th>Reserve</th><th>Role</th></tr></thead><tbody>' +
    details + '</tbody></table></div></details>');
}

/* Six named presets, applied as a transaction. An imported preset with a
   missing item never changes the active kit or buys replacement equipment. */
function currentKit(name) {
  return { name, loadout: SAVE.loadout.slice(), primary: primaryId(), sidearm: sidearmId(),
    nade: nadeId(), armour: armourId(), melee: meleeId(), booster: SAVE.booster, att: attEquipped(primaryId()) };
}
function kitProblem(k) {
  if (!k || !k.name || !Array.isArray(k.loadout) || !k.loadout.length) return 'Choose at least one stratagem';
  if (cleanLoadout(k.loadout).length !== k.loadout.length ||
      !PRIMARIES.includes(k.primary) || !SIDEARMS.includes(k.sidearm) ||
      !Object.hasOwn(THROWABLES, k.nade) || !Object.hasOwn(ARMOUR_BY_ID, k.armour) ||
      !Object.hasOwn(MELEE, k.melee) || !Object.hasOwn(BOOSTERS, k.booster)) return 'Unavailable equipment';
  if ([...k.loadout, k.primary, k.sidearm, k.nade, k.armour, k.melee].some(id => !isUnlocked(id))) return 'Locked equipment';
  if (!Array.isArray(k.att) || k.att.some(a => !Object.hasOwn(ATTACH, a) || !attUnlocked(k.primary, a)) ||
      new Set(k.att.map(a => ATTACH[a].slot)).size !== k.att.length) return 'Unavailable attachment';
  return '';
}
function applyKit(k) {
  if (kitProblem(k)) return false;
  for (const field of ['primary', 'sidearm', 'nade', 'armour', 'melee', 'booster']) SAVE[field] = k[field];
  SAVE.loadout = k.loadout.slice();
  wpnRec(k.primary).a = Object.fromEntries(k.att.map(a => [ATTACH[a].slot, a]));
  ATT_CACHE.clear(); buildActive(); saveGame(); return true;
}
function presetMenu() {
  const dlg = kitDialog('Loadout presets', '<p>Save the entire kit, including attachments and stratagems. Use the same name to update a preset.</p>' +
    '<form id="kitStore"><input maxlength="24" id="kitName" required placeholder="Preset name" aria-label="Preset name"><button>Save current</button></form>' +
    '<div id="kitNote" role="status"></div><div id="kitList"></div>');
  const draw = () => {
    const list = $('kitList'); list.replaceChildren();
    for (const [i, k] of SAVE.kits.entries()) {
      const row = document.createElement('div'), reason = kitProblem(k);
      row.innerHTML = '<button class="kit-use"><b></b><small></small></button><button>Delete</button>';
      row.querySelector('b').textContent = k.name;
      row.querySelector('small').textContent = reason || WEAPONS[k.primary].short + ' · ' + k.loadout.map(id => CALLIN_BY_ID[id].name).join(' / ');
      row.firstChild.disabled = !!reason;
      row.firstChild.onclick = () => {
        if (!applyKit(k)) return;
        dlg.close(); AU.play('equip'); showStart();
      };
      row.lastChild.onclick = () => { SAVE.kits.splice(i, 1); saveGame(); $('kitNote').textContent = 'Preset removed'; draw(); };
      list.appendChild(row);
    }
  };
  $('kitStore').onsubmit = e => {
    e.preventDefault();
    const name = $('kitName').value.trim(), k = currentKit(name);
    const idx = SAVE.kits.findIndex(v => v.name.toLowerCase() === name.toLowerCase());
    const error = !name ? 'Enter a name' : kitProblem(k) || (idx < 0 && SAVE.kits.length >= 6 ? 'Six presets saved. Delete one first.' : '');
    if (error) { $('kitNote').textContent = error; return; }
    SAVE.kits[idx < 0 ? SAVE.kits.length : idx] = k;
    saveGame(); $('kitNote').textContent = saveFailed ? 'Session only · storage unavailable' : 'Saved ' + name;
    $('kitName').value = ''; draw();
  };
  draw(); $('kitName').focus();
}

/* G16 / G27. These lanes borrow the combat simulation, without a campaign
   tick. A new world on each reset also discards spent pods and sticky effects. */
const RANGE_LESSONS = [
  'Target range', 'Slip past a patrol', 'Silent takedown', 'Stop the call', 'Break contact',
  'Find the weak point', 'Seal a nest', 'Use a cache', 'Recover samples', 'Terminal code', 'Board the Heron', 'Live group'
];
function rangeHint(r) {
  const key = controlLabel;
  if (r.trial) {
    const c = CALLIN_BY_ID[r.trial];
    if (CM.ready === c) return 'Aim with the reticle, press ' + key('Mouse0') + ' to deploy or cancel with ' + key('Escape') + '.';
    if (r.deployed && c.kind === 'pod' && (G.beacons.some(b => b.c === c) || G.pods.some(p => p.source === c && !p.landed)))
      return 'Pod inbound. Stay outside the orange landing ring.';
    if (r.deployed && (c.uses || EMP_DEF[c.pod]?.seat)) return 'Move next to the deployed unit and use ' + key('KeyE') + ' to board or exit. Reset to repeat.';
    if (r.deployed) return 'Reset to restore practice charges or try another code.';
    return c.name + ' · ' + (SAVE.acc.sticky ? 'Tap ' : 'Hold ') + key('Space') + ' and enter ' + c.code.split('').map(d => ARW[d]).join(' ');
  }
  switch (r.lane) {
    case 0: return 'Compare hits and armour. Choose a weapon or rehearse a stratagem code.';
    case 1: return 'Sneak with ' + key('AltLeft') + '. Move right to the circle, above their cones. Stay quiet.';
    case 2: return 'Approach from behind using ' + key('AltLeft') + '. Face the guard, then press ' + key('KeyV') + ' before it spots you.';
    case 3: return r.alerted ? 'Shoot the orange caller before the signal finishes.' : 'Watch the guard. It will start calling in a moment.';
    case 4: return 'Throw a loaned smoke at your feet with ' + key('KeyG') + '. Move left and stay unseen for six seconds.';
    case 5: return 'The Brute faces you. Circle to its glowing back and land a direct hit there.';
    case 6: return 'Aim at the open hole and press ' + key('KeyG') + ' to throw a frag. Keep clear of the blast.';
    case 7: return 'Stand by the crate and press ' + key('KeyE') + ' for a refill.';
    case 8: return 'Walk over the marked sample case. Recovered samples travel with you until extraction.';
    case 9: return 'Stand in the blue ring and press ' + key('KeyE') + '. Match the arrows, then stay inside to upload.';
    case 10: return G.shuttle ? 'Stand on the ramp left of the shuttle for one second.' :
      'At the pad console, ' + (SAVE.acc.sticky ? 'tap ' : 'hold ') + key('Space') + ' and enter ↑ ← ↓ → ↑. A mission takes 60 s. Here the shuttle is ready.';
    case 11: return 'Use your equipped stratagems with ' + key('Space') + '. Reset for another group, full ammo and fresh charges.';
  }
}
function rangeGive(r) {
  const p = G.player, id = r.weapon;
  if (r.lane !== 0 && r.lane !== 11) return;
  const slot = PRIMARIES.includes(id) ? 0 : SIDEARMS.includes(id) ? 2 : 1;
  const w = makeWeapon(id);
  if (!r.fitted && !slot) { w.def = WEAPONS[id]; w.ammo = w.def.mag; w.mags = w.def.mags; }
  p.weapons[slot] = w;
  p.cur = slot; p.lastMain = slot === 2 ? 0 : slot; p.fireT = p.reloadT = p.burstN = 0;
}
function rangeBox(r) {
  const panel = $('rangeBox') || document.createElement('div');
  panel.id = 'rangeBox';
  const select = (id, label, rows, value) => '<select id="' + id + '" aria-label="' + label + '">' +
    rows.map(([k, name]) => '<option value="' + k + '"' + (k === value ? ' selected' : '') + '>' + name + '</option>').join('') + '</select>';
  const kit = r.lane === 0 || r.lane === 11;
  const trials = CALLINS.filter(c => !c.bonus && c.kind !== 'extract' && isUnlocked(c.id)).map(c => [c.id, c.name]);
  const guns = Object.keys(WEAPONS).filter(id => isUnlocked(id)).map(id => [id, WEAPONS[id].short]);
  panel.innerHTML = '<div class="range-label">TRAINING &nbsp; / &nbsp; No campaign rewards</div><div class="range-options">' +
    select('rangeLane', 'Drill', RANGE_LESSONS.map((v, i) => [i, i && i <= 10 ? i + ' · ' + v : v]), r.lane) +
    (kit ? select('rangeGun', 'Practice weapon', guns, r.weapon) +
      select('rangeCode', 'Practice stratagem', [['','Try a code'], ...trials], r.trial) +
      (PRIMARIES.includes(r.weapon) && attEquipped(r.weapon).length ? '<button id="rangeFit" title="Compare against the unmodified primary">' + (r.fitted ? 'Fitted ✓' : 'Stock') + '</button>' : '') :
      '<button id="rangeNext">' + (r.lane === 10 ? 'Finish' : 'Skip') + '</button>') +
    '<button id="rangeReset">Reset</button><button id="rangeExit">Briefing</button></div>' +
    '<div id="rangeHint" role="status"></div>';
  if (!panel.isConnected) $('hud').appendChild(panel);
  $('rangeLane').onchange = e => startRange(+e.target.value);
  if (kit) {
    $('rangeGun').onchange = e => { r.weapon = e.target.value; r.trial = ''; startRange(r.lane); };
    $('rangeCode').onchange = e => { r.trial = e.target.value; startRange(r.lane); };
    if ($('rangeFit')) $('rangeFit').onclick = () => { r.fitted = !r.fitted; startRange(r.lane); };
  } else $('rangeNext').onclick = () => r.lane === 10 ? leaveRange() : startRange(r.lane + 1);
  $('rangeReset').onclick = () => startRange(r.lane);
  $('rangeExit').onclick = leaveRange;
  panel.onkeydown = e => { if (e.code !== 'Escape' && !e.code.startsWith('Key')) e.stopPropagation(); };
  rangeStatus();
}
function rangeStatus() {
  const r = G.range;
  if (!r || !$('rangeHint')) return;
  const s = r.ended ? (r.win ? '✓ ' : 'Retry · ') + r.ended : rangeHint(r);
  if (r.lastText === s) return;
  r.lastText = s;
  $('rangeHint').textContent = s;
  $('rangeBox').dataset.status = r.win ? 'pass' : r.ended ? 'retry' : '';
  if ($('rangeNext') && r.win) $('rangeNext').textContent = r.lane === 10 ? 'Finish' : 'Next drill';
}
function rangeEnd(pass, reason) {
  const r = G.range; if (!r || r.ended) return;
  r.ended = reason; r.win = pass;
  for (const a of G.aliens) { a.rangeDummy = true; a.calling = 0; }
  G.calls.caller = null;
  AU.play(pass ? 'done' : 'err');
}
function startRange(lane) {
  if (!RANGE_LESSONS[lane] || !G.range && G.state !== 'menu') return;
  const prev = G.range;
  const r = G.range = { lane, campaign: prev?.campaign || JSON.parse(JSON.stringify(SAVE)), daily: prev ? prev.daily : G.daily, weapon: prev?.weapon || primaryId(),
    fitted: prev?.fitted ?? true, trial: prev?.lane === lane ? prev.trial : '', targets: [], nade: lane === 4 ? 'smokecan' : lane === 6 ? 'frag' : null };
  G.daily = false;
  GUIDE.end(); AU.init(); hideScreen(); clearKeys(); HUD.reset();
  const faction = window.__faction;
  try { window.__faction = 'bugs'; startMission(1); } finally { window.__faction = faction; }
  const w = G.world, p = G.player, x = 1800, y = 1800, nest = w.nests[0];
  G.diff = { speed: 1, ...DIFFS[1] }; G.diffIdx = 1; G.mods = [];
  G.intro = null; G.started = true; G.state = 'play'; input.active = true;
  G.aliens.length = G.patrols.length = 0;
  Object.assign(w, { name: 'Proving ground', hour: 12, weather: null, blackbox: null, tower: null,
    optional: null, props: [], rocks: [], pools: [], maws: [], pois: [], caches: [], samples: [], terminals: [], nests: [] });
  for (const cell of w.grid) cell.length = 0;
  envStart(); G.hz = null; G.zoom = 1; SCALE = BASE_SCALE;
  Object.assign(p, { x, y, dropT: 0, ang: 0 });
  G.cam.x = x; G.cam.y = y; G.stat = { fire: 0, gas: 0, bile: 0, stim: 0 };
  $('hud').classList.remove('hidden','noMap');
  $('hud').classList.add('in-range');
  const target = (type, dx, dy, ang, label) => {
    const a = spawnAlien(type, x + dx, y + dy, !!label);
    Object.assign(a, { ang, emerge: 0, rangeDummy: !!label, rangeName: label,
      wanderT: 1e5, lookT: 1e5, homeX: a.x, homeY: a.y });
    r.targets.push(a); return a;
  };
  const mark = (dx, dy, label) => { r.mark = { x: x + dx, y: y + dy, label }; };
  rangeGive(r);
  if (r.trial) {
    const demo = CALLIN_BY_ID[r.trial];
    G.active = [demo, ...G.active.filter(c => c !== demo && c.kind !== 'extract')].slice(0, MAX_LOADOUT);
  }
  switch (lane) {
    case 0:
      target('spitter', 185, -115, Math.PI, 'Unarmoured');
      target('brute', 225, 0, Math.PI, 'Front');
      target('brute', 185, 128, 0, 'Rear');
      break;
    case 1: {
      const patrol = { wx: x - 85, wy: y + 225, members: [target('skitter', 185, 225, Math.PI), target('skitter', 233, 225, Math.PI)] };
      G.patrols.push(patrol);
      patrol.members.forEach((a, i) => Object.assign(a, { patrol, offX: 48 * i, offY: 0 }));
      mark(300, 0, 'Bypass'); break;
    }
    case 2: target('skitter', 132, 0, 0); break;
    case 3: {
      const a = target('skitter', 182, 0, 0);
      a.rangeDummy = true; a.guard = { x: a.x, y: a.y, dead: false }; break;
    }
    case 4: {
      const a = target('spitter', 235, 0, Math.PI); a.atkT = 12; spotted(a); break;
    }
    case 5:
      p.weapons[0] = makeWeapon('rifle');
      target('brute', 132, 0, Math.PI, 'Flank me'); break;
    case 6:
      nest.holes = [nest.holes[0]]; nest.stalks = [];
      for (const pt of [nest, nest.holes[0]]) { pt.x = x + 190; pt.y = y; }
      w.nests.push(nest); mark(190, 0, 'Open hole'); break;
    case 7:
      w.caches.push({ x: x + 150, y, open: false, rot: 0 });
      p.stims = 0; p.weapons[0].mags = 0; mark(150, 0, 'Cache'); break;
    case 8:
      G.sampleDrops.push({ x: x + 175, y, c: 2, r: 1 }); mark(175, 0, 'Samples'); break;
    case 9:
      w.terminals.push({ x: x + 182, y, r: 85, progress: 0, active: false, done: false, label: 'A', code: 'URLD', unlocked: false });
      break;
    case 10:
      G.phase = 'exfil'; Object.assign(w.extract, { x: x + 45, y, term: { x: x + 157, y: y + 14 } });
      mark(157, 14, 'Pad terminal'); break;
    case 11:
      for (let i = 0; i < 6; i++) {
        const a = target(i === 5 ? 'brute' : 'skitter', 285 + i * 42, (i % 3 - 1) * 70, Math.PI);
        a.aggro = true; a.lastX = x; a.lastY = y;
      }
  }
  buildAlienGrid(); buildMinimapBase(); rangeBox(r);
}
function rangeBoarding() {
  if (G.range.lane !== 10) return;
  const e = G.world.extract;
  G.shuttle = { x: e.x, y: e.y, t: 0, h: 0, ramp: 0, state: 'wait', board: 0 };
  G.range.mark = { x: e.x - 79, y: e.y, label: 'Ramp' };
}
function rangeTick(dt) {
  const r = G.range, w = G.world, p = G.player, a = r.targets[0];
  G.time += dt; updateEnv(dt); expireMessages(dt);
  if (Math.hypot(p.x - 1800, p.y - 1800) > 720 && !p.car && !p.mech && !p.emp) {
    p.x = p.y = 1800; p.vx = p.vy = 0; msg('Back on the range');
  }
  if (r.ended) return;
  switch (r.lane) {
    case 1:
      // Keep the patrol in view while a new player reads the hint.
      if (a.x < 1730) a.patrol.wx = 1985;
      if (a.x > 1970) a.patrol.wx = 1715;
      if (G.detected || G.kills || G.shots) rangeEnd(false, 'The patrol noticed you. Stay above its route and avoid firing.');
      else if (d2(p.x, p.y, r.mark.x, r.mark.y) < 30 ** 2 && p.x > r.targets[1].x)
        rangeEnd(true, 'Patrol bypassed. Their cones are shorter behind them.');
      break;
    case 2:
      if (G.takedowns > 0) rangeEnd(true, 'Clean takedown. Nearby witnesses can still investigate.');
      else if (G.detected || a.hp <= 0) rangeEnd(false, 'Keep behind the guard. Use melee before it detects you.');
      break;
    case 3:
      if (!r.alerted && G.time >= 1.8 && a.hp > 0) { r.alerted = true; a.rangeDummy = false; spotted(a); }
      if (G.interruptions) rangeEnd(true, 'Call stopped. No reinforcements arrived.');
      else if (G.calls.used) rangeEnd(false, 'The signal went out. Fire as soon as the warning appears.');
      else if (a.hp <= 0 && !G.calls.caller) rangeEnd(false, 'Wait for the orange warning before firing.');
      break;
    case 4:
      if (a.hp <= 0) rangeEnd(false, 'Leave the pursuer alive this time.');
      else if (!a.aggro) rangeEnd(true, 'Contact broken. A patrol will return to its route.'); break;
    case 5:
      if (r.weak) rangeEnd(true, 'A rear hit bypassed the plate and dealt bonus damage.');
      else if (a.hp <= 0) rangeEnd(false, 'Try a direct shot from the glowing side.'); break;
    case 6:
      if (w.nests[0].dead) rangeEnd(true, 'Nest sealed. Close every hole on a real drop.');
      else if (!p.nades && !G.nades.length) rangeEnd(false, 'Aim directly at the orange opening.'); break;
    case 7:
      if (w.caches[0].open) rangeEnd(true, 'Cache opened. Supply drops also refill missing items.'); break;
    case 8:
      recoverSampleDrops(p);
      if (!G.sampleDrops.length) rangeEnd(true, 'Recovered. In a campaign, board to bank the full amount.'); break;
    case 9: {
      const t = w.terminals[0]; t.inside = d2(p.x, p.y, t.x, t.y) < t.r ** 2;
      if (!t.inside) G.termPanel = null;
      if (t.unlocked && t.inside) { t.active = true; t.progress = Math.min(1, t.progress + dt / 3); }
      if (t.progress === 1) { t.done = true; rangeEnd(true, 'Upload complete. Real uplinks take longer and draw nearby guards.'); }
      break;
    }
    case 10:
      if (G.shuttle) {
        updateHeron(dt);
        if (G.result === 'win') { G.result = null; G.overT = -1; rangeEnd(true, 'Boarded. You are ready for deployment.'); }
      }
      break;
    case 11:
      if (r.targets.every(t => t.hp <= 0)) rangeEnd(true, 'Group cleared. Reset to try another loadout.');
  }
}
function leaveRange() {
  if (!G.range) return;
  const daily = G.range.daily;
  G.range = null; G.daily = daily; G.state = 'menu'; G.started = false; input.active = false; clearKeys();
  $('rangeBox')?.remove(); $('hud').classList.remove('in-range'); $('hud').classList.add('hidden');
  startMission(missionLevel()); showStart();
}
function drawRange(r) {
  ctx.save(); ctx.textAlign = 'center'; ctx.font = 'bold ' + clamp(14 / SCALE, 12, 20) + 'px "Barlow Condensed",sans-serif';
  const label = (x, y, text, color) => {
    const width = ctx.measureText(text).width + 16;
    ctx.fillStyle = '#101722df'; ctx.fillRect(x - width / 2, y - 16, width, 23);
    ctx.fillStyle = color; ctx.fillText(text, x, y);
  };
  if (r.mark && !r.ended) {
    const { x, y, label: name } = r.mark;
    ctx.lineWidth = 2; ctx.strokeStyle = '#ffdf69'; ctx.setLineDash([8, 5]);
    ctx.beginPath(); ctx.arc(x, y, 30, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    label(x, y - 45, name, '#ffdf69');
  }
  for (const a of r.targets) if (a.rangeName) {
    const hp = Math.ceil(Math.max(0, a.hp));
    const armour = armorFrom(a, G.player.x, G.player.y);
    const hit = a.type !== 'brute' ? a.rangeName : (armour === 3 ? 'Front' : armour === 0 ? 'Rear' : 'Flank') + ' · ' + armour;
    label(a.x, a.y - a.r - 21, hit + ' · ' + hp + ' HP', hp ? '#ffffff' : '#92e6ae');
    const damage = Math.round(a.max - Math.max(0, a.hp));
    if (damage) label(a.x, a.y + a.r + 20, '−' + damage + ' HP', '#ffd23c');
  }
  ctx.restore();
}
OPS_ACTIONS.push(
  { id: 'range', title: 'Training range', caption: () => 'Try unlocked equipment on targets or a live group.', icon: 'range', run: () => startRange(0) },
  { id: 'lessons', title: 'Field drills', caption: () => 'Ten short drills from stealth to boarding. Skip or retry any step.', icon: 'lessons', run: () => startRange(1) }
);

function tutorialObjectives(w) {
  const tasks = {
    cells: ['POWER THE RELAY', 'Walk over a core and carry it to the relay. Repeat three times, then defend it.'],
    alpha: ['TRACK THE CANTOR', 'Follow the signal rings. Circle behind the Cantor to reach its weak point.'],
    demo: ['BREAK THE HEART', 'Throw the Sunder pod near the heart. Arm it with the code, then run clear.'],
    evac: ['ESCORT CIVILIANS', 'Open the shelter and lead the groups to the pad. Watch the survivor count.'],
    sabotage: ['SABOTAGE', 'Use both fuse boxes unseen, or start the override and defend the hub.'],
    uplink: ['UPLOAD DATA', 'At all three uplinks press <kbd>E</kbd>, enter the code, then stay in the circle.']
  };
  const [title, hint] = tasks[w.main] || tasks.uplink;
  const nests = w.faction === MACH_ID ? 'Hit the factory vents with explosives.' :
    w.faction === CODA_ID ? 'Destroy all the glowing spire vents with explosives.' : 'Seal every open hole with explosives. A frag drops straight in.';
  return '<div class="o b"><i>1</i><b>' + title + '</b><span>' + hint + '</span></div>' +
    '<div class="o p"><i>2</i><b>DESTROY ' + nestWord(w, 2).toUpperCase() + '</b><span>' +
    nests + '</span></div>';
}
