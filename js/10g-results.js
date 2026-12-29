/* ---------- results: the after-action report as a full-screen ship terminal (styles in result.css) ----------
   The same frame as the pause screen. From the top: an event band when a boss falls or a sector is freed; BEST MOMENTS (resMoments,
   from STATS in 10g-stats, personal bests tagged); the MISSION LEDGER on the left (only rows that happened, counted up in turn, the
   rest folded into one quiet line), then new commendations, the weapon's level and the debrief; the ASSESSMENT on the right: the medal
   and what missed the next tier (or what killed you on a loss), the rank bar with the next perk, the next purchase, liberation. Pinned
   under it: where you go next (or a tip on a loss) over the command buttons.
   Win: Enter goes on to the next planet's briefing (#againBtn). Loss: Enter retries the same mission (#retryBtn), #againBtn goes back to
   the ship. Both work after 0.6 s; Esc or a pad's B finish the count (showResult.skip), and on a loss a second press goes to the ship. */

/* names for the causes of death and the weapons in STATS */
function resSrc(src) {
  const s = String(src || '').replace(/^(an?|the) /i, '').replace(/ strike$/, '').replace(/^your own stratagem$/, 'your own strike');
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function resOwn(src) { return /^your |mine$|gas explosion|Sunder|(rover|walker) (crash|blowing)|^ramming/.test(src || ''); }
function resGunName(id) {
  return { mech: 'Walker', car: 'Rover gun', emp: 'Emplacement', strike: 'Strikes', nade: THROWABLES[nadeId()].name, melee: MELEE[meleeId()].name }[id] || (WEAPONS[id] ? WEAPONS[id].name : id);
}
/* what missed the next medal tier. Pure: { next: 'gold'|'silver'|null, text } */
function resMedalGap(medal, deaths, t, gold, silver) {
  const span = s => { s = Math.max(1, Math.ceil(s)); return s < 60 ? s + ' s' : fmtTime(s); };
  if (medal === 'gold') return { next: null, text: span(gold - t) + ' inside the gold time' };
  const next = medal === 'silver' ? 'gold' : 'silver', maxD = next === 'gold' ? 0 : 2, lim = next === 'gold' ? gold : silver, over = t - lim, d = deaths - maxD, why = [];
  if (d > 0) why.push(d === 1 ? 'one death too many' : d + ' deaths too many');
  if (over >= 0) why.push(span(over + 0.01) + ' too slow');
  const text = why.join(' and ') + ' for ' + next;
  return { next, text: text.charAt(0).toUpperCase() + text.slice(1) };
}
/* one tip for the way it went wrong: first the reason the mission ended, then the thing that killed you most */
const RES_TIPS = [
  [/destroyer|orbit/i, 'Watch the clock under the planet name, and call the Heron with at least five minutes left on it.'],
  [/colonist/i, 'Clear the path before you call a group. Colonists only leave when you stand near the door, so you choose the moment.'],
  [/camp timer/i, 'Drop sentries and mines before the first wave, then fight from inside the camp. Only kills near it count.'],
  [/override/i, 'Clear the area before you start the override, and stay close. Smoke buys time when they push in.'],
  [/sunder/i, 'Once the Sunder Charge is armed you have ten seconds. Drop your aim and sprint clear of the marked circle.'],
  [/^your .*(sentry|rocket sentry|arc|Stormrod)/i, 'Sentries and pylons don’t check for you. Place them ahead, then stay behind their line of fire.'],
  [/^your .*(laser|fire|gas)|gas explosion/i, 'Fire, gas and lasers hurt you as much as them. Throw long, then back away while they burn.'],
  [/^your |mine$|blowing|crash|ramming/i, 'Watch the footprint before you throw: red means you’re inside it. Dive just before a blast to halve the damage.'],
  [/charger/i, 'A Charger can’t turn mid-run. Sidestep, let it crash into a rock, then shoot the glowing spot on its back.'],
  [/brute/i, 'A Brute’s front plate stops rifle rounds. Dodge its charge, get behind it and aim for the glowing back.'],
  [/titan/i, 'Break line of sight when the Titan’s mouth glows. Rockets into that open mouth do full damage.'],
  [/spewer|bile/i, 'Bile lands where the ground is marked. Keep moving, and kill Spewers first with anything that explodes.'],
  [/spitter/i, 'Spitters keep their distance. Put a rock between you, or drop them first before the pack closes in.'],
  [/hunter/i, 'Hunters crouch before they leap. Dive sideways as they jump and they fly straight past.'],
  [/skitter/i, 'Don’t let Skitters surround you. Back up as you fire, and swap to your sidearm instead of reloading.'],
  [/descant/i, 'A growing shadow marks a Descant’s dive. Step off it, then shoot while it climbs away.'],
  [/undertone/i, 'Keep running when the ground swells: an Undertone bursts up where you stood. Then hit it from behind.'],
  [/cantor/i, 'Stay at range from the Cantor and save your heavy weapon for its back after each charge.'],
  [/bailiff/i, 'Bailiffs aim before they fire. Cross the red line, or break it with a rock or smoke.'],
  [/shear/i, 'Shears commit to their lunge. Dive to the side and shoot while they recover.'],
  [/assessor/i, 'An Assessor’s front shrugs off light rounds. Flank it: the core on its back takes every hit.'],
  [/levy|rocket/i, 'Leave the ring on the ground before the rocket lands, then close in: a Levy is weak up close.'],
  [/lien/i, 'Shoot Liens as soon as they hover. One burst drops them.'],
  [/sforzando/i, 'A Sforzando digs in before it bursts. Shoot it far off, or run out of the ring while it swells.'],
  [/refrain/i, 'Kill the Refrain first: its song keeps healing the bugs around it.'],
  [/legato/i, 'Dive to break out of a Legato’s strand, then rush it: it is weak up close.'],
  [/surety/i, 'Go round a Surety or bait its slam. While the shield is down, its back is open.'],
  [/auditor/i, 'An Auditor’s beam locks just before the shot. Dive then, or get a rock in between.'],
  [/notary|writ/i, 'Kill the Notary and the guns it planted shut down with it.'],
  [/diapason/i, 'Get off the marked lane before the Diapason dives, and shoot the head while it rears up.'],
  [/escheat/i, 'Stay clear of the Escheat’s feet. Break the chin gun first, then hit the core on its back.'],
  [/whirl|fire/i, 'Dive or go prone to put out flames. Water and snow douse them at once.'],
  [/acid rain/i, 'When the rain warning sounds, get beside a big rock, into a bunker or under a shield dome.'],
  [/geyser/i, 'Geysers hiss before they burst. Step off the vent when you hear it.'],
  [/fall/i, 'Look for a slope before you step off a cliff. A long drop costs more health than the way round costs time.'],
  [/meteor/i, 'Meteors mark the ground first. Keep an eye on the red circles and keep moving.'],
];
function resTip(why, killer) {
  for (const s of [why, killer]) if (s && s !== 'Out of reinforcements') for (const [re, t] of RES_TIPS) if (re.test(s)) return t;
  if (G.elite) return 'One life here. Finish the side objective early for a reserve pod, and slip away from fights you can avoid.';
  return 'Reinforcements recharge while you stay alive. After a death, break contact and refill before you push again.';
}
/* the mission's best moments, at most n: [{ k, v, sub, pb }]. Records first, then the more telling ones, shown in a fixed order */
function resMoments(n) {
  const s = STATS, b = s.best, all = [], add = (w, k, v, sub, key) => all.push({ w: w + (b[key] ? 100 : 0), o: all.length, k, v, sub, pb: !!b[key] });
  if (s.streak >= 5) add(s.streak * 2, 'Longest streak', '×' + s.streak, 'kills in one run', 'streak');
  if (s.blast >= 3) add(s.blast * 4, 'Biggest blast', s.blast + '<small>kills</small>', s.blastBy ? resSrc(s.blastBy.replace(/^your (own )?/, '')).replace(/^Stratagem$/, 'Orbital or air strike') : 'one explosion', 'blast');
  if (s.clutch <= 30) add(60 - s.clutch, 'Closest call', s.clutch + '<small>HP</small>', 'and you walked away', 'clutch');
  if (s.quiet >= 1) add(8 + s.quiet * 4, 'Silent kills', String(s.quiet), 'they never saw you', 'quiet');
  if (s.quick) add(18, 'Quickest objective', fmtTime(s.quick), s.quickWhat, 'quick');
  const g = statTop(s.guns); if (g && g[1] >= 5) add(24, 'Top weapon', g[1] + '<small>kills</small>', resGunName(g[0]));
  const c = statTop(s.calls); if (c && CALLIN_BY_ID[c[0]]) add(c[1] >= 2 ? 16 : 5, 'Most called', '×' + c[1], CALLIN_BY_ID[c[0]].name);
  return all.sort((x, y) => y.w - x.w).slice(0, n).sort((x, y) => x.o - y.o);
}
/* the next thing worth saving for: the armory's goal (10g-goal), else the locked stratagem or weapon you're closest to */
function resGoal() {
  if (typeof goalGet === 'function') return goalGet();
  const s = SAVE.samples; let best = null;
  for (const id in UNLOCK_COST) {
    const c = UNLOCK_COST[id], it = CALLIN_BY_ID[id] || WEAPONS[id]; if (!it || isUnlocked(id)) continue;
    const need = c.c + c.r * 4, frac = need ? (Math.min(s.c, c.c) + Math.min(s.r, c.r) * 4) / need : 1;
    if (!best || frac > best.frac || frac === best.frac && need > best.need) best = { id, need, frac, name: it.name, cost: c, have: s, ready: s.c >= c.c && s.r >= c.r, kind: CALLIN_BY_ID[id] ? 'stratagem' : 'weapon' };
  }
  if (!best) return null;
  best.icon = best.kind === 'stratagem' ? getStratagemIcon(best.id, { size: 40 }) : getWeaponRender(best.id, { size: 'thumb' });
  best.open = () => { if (best.kind === 'stratagem') { setBriefTab('ship'); TERM.go('ship', 'strats'); } else setBriefTab('weaponry'); };
  return best;
}
/* a small lit planet for the destination card, in the colours of its biome */
function resPlanet(cv, level, pal) {
  const S = cv.width, g = cv.getContext('2d'), r = mulberry32(level * 97 + 3), R = S * 0.43, c = S / 2;
  g.save(); g.beginPath(); g.arc(c, c, R, 0, TAU); g.clip();
  g.fillStyle = 'rgb(' + pal.rockLight.map(v => Math.round(v * 0.62)) + ')'; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 90; i++) { g.globalAlpha = 0.25 + r() * 0.5; g.fillStyle = i % 3 ? pal.speck[(r() * pal.speck.length) | 0] : pal.ground; g.beginPath(); g.ellipse(r() * S, r() * S, 3 + r() * r() * S * 0.2, 2 + r() * S * 0.05, -0.3, 0, TAU); g.fill(); }
  g.globalAlpha = 0.45; g.strokeStyle = 'rgb(' + pal.haze + ')'; g.lineWidth = S * 0.025;
  for (let i = 0; i < 5; i++) { const y = S * (0.2 + r() * 0.6); g.beginPath(); g.ellipse(c, y, R * 1.1, S * 0.05, -0.25, 0, Math.PI); g.stroke(); }
  g.globalAlpha = 1;
  const sh = g.createRadialGradient(S * 0.34, S * 0.3, S * 0.05, S * 0.42, S * 0.4, S * 0.62);
  sh.addColorStop(0, 'rgba(255,255,255,.3)'); sh.addColorStop(0.35, 'rgba(0,0,0,0)'); sh.addColorStop(0.75, 'rgba(2,5,10,.72)'); sh.addColorStop(1, 'rgba(2,5,10,.94)');
  g.fillStyle = sh; g.fillRect(0, 0, S, S); g.restore();
  g.strokeStyle = 'rgba(' + pal.haze + ',.75)'; g.lineWidth = S * 0.02; g.beginPath(); g.arc(c, c, R, 2.6, 5.4); g.stroke();
}
/* where the next drop goes, or null when nothing on the map is left to fight for */
function resNext() {
  const w = warState(), P = warPlanets(w.s), k = warIndexOf(SAVE.level, w.s);
  if (k < 0 || warStateOf(w, P, k) !== 'contested') return null;
  return { level: SAVE.level, info: warInfo(SAVE.level), fac: facInfo(warFaction(SAVE.level)), front: WAR_PATHS[P[k].path].front, k: P[k].k + 1 };
}

/* commendations sit under the ledger; when that column is the longer one and they fit under the assessment (the debrief may trade
   places with them), they go there, so new ones are seen without scrolling and neither column is left half empty */
function resBalance(root) {
  const [L, R] = root.querySelectorAll('.t-scroll'), aw = L && L.querySelector('.rs-awb'), q = R && R.querySelector('.rs-intel'); if (!aw || root.clientWidth <= 900) return;
  const H = c => c.lastElementChild.getBoundingClientRect().bottom - c.firstElementChild.getBoundingClientRect().top + 14, a = aw.offsetHeight + 16, l = H(L), h = H(R), qh = q ? q.offsetHeight + 16 : 0;
  if (l <= L.clientHeight && l - h <= a) return;
  if (h + a <= R.clientHeight) q ? q.before(aw) : R.append(aw);
  else if (q && h - qh + a <= R.clientHeight) { q.before(aw); L.append(q); }
}

function showResult(win) {
  G.state = 'over'; input.active = false; clearKeys();
  if (showResult.stop) showResult.stop();
  const w = G.world, di = G.diffIdx, rec = G.receipt || {}, x = rec.xp || { base: 0, kills: 0, medal: 0, scale: 1 }, esc = TERM.esc, war = G.warRes;
  const acc = G.shots ? Math.min(100, Math.round(G.hits / G.shots * 100)) : 0, medal = G.medal || '', earn = G.earn || { c: 0, r: 0, mult: 1 };
  const XP = n => '+' + Math.round(n) + ' XP', nests = (w.nests || []).length, gold = (8 + nests) * 60, silver = (12 + nests) * 60, clock = G.clock || 0;
  const many = (n, one, more) => n + ' ' + (n === 1 ? one : more || one + 's');
  const pills = (c, r) => '<span class="rs-smp">' + (c || !r ? TERM.glyph('sample-c') + '<span>+' + c + '</span>' : '') + (r ? TERM.glyph('sample-r') + '<span>+' + r + '</span>' : '') + '</span>';
  const opPay = G.opRes && G.opRes.done && G.opRes.pay; // an operation's end bonus is paid after the mission's own sums
  const lostS = (G.samples || 0) - (G.salvage || 0), sec = G.libDone ? (SAVE.sector || 2) - 1 : (SAVE.sector || 1);
  const quiet = (G.quietObjectives || 0) + Number(G.quietOptional || 0), banked = (rec.total || 0) + (opPay ? opPay.c + opPay.r : 0);
  // the ledger: each row counts its value (v) and then its reward (x) up; vt / xh are static text. Only what happened gets a row
  const outs = outRows()[0], pois = poiRows()[0], outN = outs ? outs[1] : 0, poiN = pois ? pois[1] : 0, tagBest = '<em class="rs-pb">Best</em>';
  const stealth = [quiet && many(quiet, 'quiet objective'), G.takedowns && many(G.takedowns, 'silent kill'), G.interruptions && many(G.interruptions, 'call') + ' stopped'].filter(Boolean).join(' · ');
  const back = G.deaths - (G.player.dead ? 1 : 0); // the death that ended it brought nobody back
  const rows = [
    { k: win ? 'Extraction' : 'Deployment', sub: win ? 'Shuttle boarded' : 'Paid win or lose', vt: win ? 'Complete' : 'Failed', vc: win ? 'up' : 'down', x: x.base },
    G.kills ? { k: 'Kills' + (STATS.best.kills ? tagBest : ''), sub: [G.shots && acc + '% accuracy', G.stratUsed && many(G.stratUsed, 'stratagem')].filter(Boolean).join(' · ') || 'Confirmed', v: G.kills, x: x.kills } : null,
    G.deaths ? { k: 'Deaths', sub: G.ffDeaths ? G.ffDeaths + ' by your own fire' : back ? 'Reinforced ' + many(back, 'time') : 'No way back', v: G.deaths, vc: 'down' } : null,
    win ? earn.c + earn.r ? { k: 'Samples extracted', sub: 'Pay ×' + earn.mult, v: earn.c + earn.r, xh: pills(earn.c, earn.r), smp: 1 } : null
      : G.samples ? { k: 'Samples lost', sub: G.salvage ? 'Half the common saved' : 'Nothing salvaged', v: lostS, vc: lostS ? 'down' : '', xh: G.salvage ? pills(G.salvage, 0) : null, smp: 1 } : null,
    outN ? { k: 'Enemy sites cleared', sub: outN + ' of ' + w.outposts.length, v: outN, x: outXp() || null } : null,
    poiN ? { k: 'Points of interest', sub: poiN + ' of ' + (w.pois.length + (w.sites || []).length), v: poiN } : null,
    { k: 'Mission time', sub: win && medal === 'gold' ? 'Gold medal bonus' : 'Of ' + fmtTime(missionLimit()), v: Math.floor(clock), time: 1, x: x.medal || null },
    x.scale !== 1 || (G.mods || []).length ? { k: 'Difficulty', sub: DIFFS[di].name + ((G.mods || []).length ? ' · ' + G.mods.map(id => modById(id) ? modById(id).name : id).join(', ') : ''), xh: '×' + x.scale, cls: 'mult' } : null,
    G.stealthXP ? { k: 'Stealth bonus', sub: stealth || 'Unseen', x: G.stealthXP, cls: 'st', tip: 'Quiet objectives, silent kills and stopped calls. Not scaled by difficulty.' } : null,
    opPay ? { k: 'Operation bonus', sub: 'Grade ' + opPay.grade + ' · +' + opPay.c + ' common, +' + opPay.r + ' rare', x: opPay.xp, cls: 'op' } : null,
    { k: win ? 'Total' : 'You keep', sub: win ? 'Banked' : 'Even on a loss', v: banked || null, pre: TERM.glyph('sample-c'), plus: 1, x: G.xpGain || 0, cls: 'total', vc: 'up' },
  ].filter(Boolean);
  const rowHtml = (r, i) => '<div class="rs-row' + (r.cls ? ' ' + r.cls : '') + (r.v == null && !r.vt ? ' nv' : '') + '" id="rr' + i + '"' + (r.tip ? ' data-tip="' + esc(r.tip) + '"' : '') + '>' +
    '<span class="rs-k">' + r.k + (r.sub ? '<small>' + r.sub + '</small>' : '') + '</span>' +
    '<b class="rs-v' + (r.vc ? ' ' + r.vc : '') + '">' + (r.pre || '') + '<span class="n">' + (r.vt || (r.v == null ? '' : '–')) + '</span></b>' +
    '<em class="rs-x">' + (r.xh != null ? r.xh : r.x != null ? '<span class="n">–</span>' : '') + '</em></div>';
  let n0 = rows.findIndex(r => r.cls); // difficulty, stealth, operation bonus and the total sit under the rule
  // the zeros, in one quiet line
  const left = [outs && !outN && many(w.outposts.length, 'enemy site'), pois && !poiN && many(w.pois.length, 'point') + ' of interest'].filter(Boolean);
  const none = [!G.deaths && win && 'No deaths', !(win ? earn.c + earn.r : G.samples) && 'No samples', left.length && left.join(' and ') + ' left alone'].filter(Boolean);
  const ledger = '<div class="t-panel rs-ledger"><div class="rs-lh"><span>Entry</span><span>Value</span><span>Reward</span></div>' +
    '<div class="rs-rows">' + rows.slice(0, n0).map((r, i) => rowHtml(r, i)).join('') + (none.length ? '<p class="rs-none">' + none.join(' · ') + '</p>' : '') + '</div>' +
    '<div class="rs-sum">' + rows.slice(n0).map((r, i) => rowHtml(r, n0 + i)).join('') + '</div></div>';
  // new commendations (10g-awards), else the closest ones to earn
  const got = G.awards || [], soon = typeof awardsNext === 'function' ? awardsNext(got.length ? 1 : 2) || [] : [], gotPay = got.reduce((n, a) => n + a.pay.c + a.pay.r, 0); // on top of the ledger's total
  const awardRow = (a, isNew) => '<div class="rs-aw' + (isNew ? ' new' : '') + '"><i>' + (/^\s*<svg/.test(a.icon || '') ? a.icon : '<svg viewBox="0 0 48 48">' + (a.icon || '') + '</svg>') + '</i><span><b>' + a.name + '</b><small>' + a.text + '</small></span>' +
    (isNew ? (a.pay ? pills(a.pay.c || 0, a.pay.r || 0) : '') : resTicks(a.at / a.of, a.at / a.of, 10) + '<em>' + a.at + ' / ' + a.of + '</em>') + '</div>';
  const awards = got.length || soon.length ? '<div class="rs-awb' + (got.length ? ' got' : '') + '">' + TERM.div(got.length ? (got.length > 1 ? got.length + ' commendations earned' : 'Commendation earned') : 'Commendations', got.length ? '' : 'Closest') +
    '<div class="rs-aws">' + got.slice(0, 4).map(a => awardRow(a, true)).join('') + (got.length > 4 ? '<p class="rs-none">and ' + (got.length - 4) + ' more</p>' : '') + soon.map(a => awardRow(a)).join('') + '</div></div>' : '';
  // the medal frame: the medal drops in when the count ends; a loss shows what killed you, a Daily Op its score
  const gap = medal ? resMedalGap(medal, G.deaths, clock, gold, silver) : null, tierT = { gold: 'No deaths · under ' + fmtTime(gold), silver: 'Max 2 deaths · under ' + fmtTime(silver), bronze: 'Any extraction' };
  const tiers = '<ul class="rs-tiers">' + ['gold', 'silver', 'bronze'].map(t => '<li class="' + t + '" data-m="' + t + '"><i></i><b>' + t + '</b><span>' + tierT[t] + '</span></li>').join('') + '</ul>';
  const why = (k, v, c) => v ? '<div class="t-kv"><span>' + k + '</span><b' + (c ? ' class="' + c + '"' : '') + '>' + v + '</b></div>' : '';
  const killer = statTop(STATS.killers), hurts = Object.keys(STATS.hurt).map(k => [k, STATS.hurt[k]]).filter(h => h[1] >= 1).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (killer) for (const k in STATS.killers) if (STATS.killers[k] === killer[1] && (STATS.hurt[k] || 0) > (STATS.hurt[killer[0]] || 0)) killer[0] = k; // a tie goes to what hurt more
  const failWhy = G.failWhy || 'Extraction failed';
  const medalBox = !win
    ? '<section class="rs-medal t-brk fail"><div id="medal"><div class="rs-fail"><i>✕</i><span><small>' + (killer ? 'Killed you most' : 'Mission failed') + '</small>' +
        (killer ? resSrc(killer[0]) : failWhy) + '<small>' + (killer ? many(killer[1], 'death') + ' of ' + G.deaths + ' · ' + failWhy : G.lastCause ? 'Last hit: ' + resSrc(G.lastCause) : many(G.deaths, 'death')) + '</small></span></div></div>' +
      (hurts.length ? '<div class="rs-hurt"><small>Damage taken</small>' + hurts.map(h => '<div' + (resOwn(h[0]) ? ' class="own"' : '') + '><span>' + resSrc(h[0]) + '</span><b>' + Math.round(h[1]) + '</b><i><u style="width:' + Math.max(4, Math.round(h[1] / hurts[0][1] * 100)) + '%"></u></i></div>').join('') + '</div>' : '') + '</section>'
    : G.daily ? '<section class="rs-medal t-brk"><div id="medal"><div class="rs-daily"><b>' + (G.dayScore ? G.dayScore.score : 0) + '</b><span>Daily score<small>' + (G.dayScore && G.dayScore.best ? 'Best today' : 'Today’s best stands') + '</small></span></div></div>' +
      '<div class="rs-why">' + why('Pay', '×' + earn.mult) + why('Kills', String(G.kills)) + why('Time', fmtTime(clock)) + '</div></section>'
    : '<section class="rs-medal t-brk" id="rsMedal"><div id="medal"><div class="rs-await"><i></i><span>Assessing<small>Mission rating</small></span></div></div>' + tiers + '</section>';
  // the rank: a bar that fills through each new rank, and the next perk
  const rk = rankOf(SAVE.xp || 0), rk0 = rankOf(Math.max(0, (SAVE.xp || 0) - (G.xpGain || 0)));
  // past the last rank the bar runs to the next service star (10g-awards)
  const xp1 = SAVE.xp || 0, xp0 = Math.max(0, xp1 - (G.xpGain || 0)), star = vetStars(xp1) - vetStars(xp0), stars = (SAVE.aw && SAVE.aw.n.star) || 0, over = r => Math.max(0, (r === rk ? xp1 : xp0) - VET_FULL) % VET_STAR;
  const rkNum = r => r.rank >= VET_MAX ? over(r) + ' / ' + VET_STAR + ' XP to star ' + (r === rk ? stars + 1 : stars - star + 1) : r.into + ' / ' + r.need + ' XP';
  const rkFrac = r => r.rank >= VET_MAX ? over(r) / VET_STAR : r.into / Math.max(1, r.need), rkName = r => (SAVE.prestige ? 'P' + SAVE.prestige + ' · ' : '') + 'Rank ' + r.rank;
  const rkSub = r => r.rank >= VET_MAX ? 'Max rank' : Math.round(rkFrac(r) * 100) + '% to next', perks = VET_PERKS.filter(p => p.r > rk0.rank && p.r <= rk.rank), perkN = VET_PERKS.find(p => p.r > rk.rank);
  const rankBox = '<section class="t-panel rs-xp" id="rsXp"><div class="rs-xp-h">' + rankInsignia(rk0.rank, SAVE.prestige, 32) + '<b id="rsXpR">' + rkName(rk0) + '</b><span id="rsXpN">' + rkNum(rk0) + '</span><em>' + XP(G.xpGain || 0) + '</em></div>' +
    '<div class="rs-xp-b"><b style="width:' + rkFrac(rk0) * 100 + '%"></b><u id="rsXpF" style="width:' + rkFrac(rk0) * 100 + '%"></u></div>' +
    (perks.length ? '<p class="rs-perk" id="rsPerk"><b>New perk</b> ' + perks.map(p => p.text).join(' · ') + '</p>' : '') +
    (star > 0 ? '<p class="rs-perk" id="rsPerk"><b>' + (star > 1 ? star + ' service stars' : 'Service star') + ' earned</b></p>' : '') +
    (perkN ? '<p class="rs-perkn">Next perk at rank ' + perkN.r + ' · <b>' + perkN.text + '</b></p>' : '') + '</section>';
  // the next purchase
  const goal = G.daily ? null : resGoal();
  const gRow = (kind, have, need, add) => { // white: what you had, green: what this mission added
    if (!need) return ''; const to = Math.min(have, need), from = Math.max(0, Math.min(need, have - add));
    return '<span class="rs-gr">' + TERM.glyph('sample-' + kind) + resTicks(from / need, to / need, 10) + '<b' + (have >= need ? ' class="up"' : '') + '>' + to + ' / ' + need + '</b></span>'; };
  const gotC = (win ? earn.c : G.salvage || 0) + got.reduce((n, a) => n + (a.pay && a.pay.c || 0), 0), gotR = (win ? earn.r : 0) + got.reduce((n, a) => n + (a.pay && a.pay.r || 0), 0);
  const goalBox = goal ? '<button class="t-panel rs-goal' + (goal.ready ? ' ready' : '') + '" id="rsGoal" type="button" data-rsnav><i class="rs-gi' + (WEAPONS[goal.id] && !CALLIN_BY_ID[goal.id] ? ' wide' : '') + '">' + (goal.icon || '') + '</i><span class="rs-gn"><small>' + (goal.ready ? 'You can afford it' : goal.pinned ? 'Your goal' : 'Next purchase') + '</small><b>' + goal.name + '</b></span>' +
    '<span class="rs-gb">' + gRow('c', goal.have.c, goal.cost.c, gotC) + gRow('r', goal.have.r, goal.cost.r, gotR) + '</span>' + (goal.ready ? '<em>Unlock</em>' : '') + '</button>' : '';
  // liberation: the planet and the sector side by side
  const libFrom = G.libDone ? clamp(100 - (G.libGain || 0), 0, 100) : clamp((SAVE.lib || 0) - (G.libGain || 0), 0, 100), libTo = G.libDone ? 100 : (SAVE.lib || 0);
  const o = ORDERS_ON ? SAVE.order : null;
  const mo = G.orderDone ? '<div class="t-panel rs-card mo done"><div class="rs-card-h"><span>Major order</span><b class="up">Complete ✔</b></div><p>' + G.orderDone.text + '</p><div class="rs-card-f">' + resTicks(1, 1, 20) + pills(G.orderDone.reward.c, G.orderDone.reward.r) + '</div></div>'
    : o && ORDER_TYPES.some(t => t.k === o.k) ? '<div class="t-panel rs-card mo"><div class="rs-card-h"><span>Major order ' + (o.n || 1) + '</span>' + (G.ord ? '<b class="up">+' + G.ord + '</b>' : '<b class="nil">No progress</b>') + '</div><p>' + orderText(o) + '</p>' +
      '<div class="rs-card-f">' + resTicks((o.prog - (G.ord || 0)) / o.goal, o.prog / o.goal, 20) + '<b>' + o.prog + ' / ' + o.goal + '</b><em>Reward</em>' + pills(o.reward.c, o.reward.r) + '</div></div>' : '';
  const liber = G.daily || !(war && war.gain || G.libGain) ? '' /* a loss or a replay moves nothing */ : '<div class="rs-libs">' + warResHtml() +
      resLibBar({ id: 'libFill', k: 'Sector ' + sec, sub: 'Sector liberation', from: libFrom, to: libTo, gain: G.libGain || 0 }) + '</div>';
  const orders = mo || G.opRes ? TERM.div('Orders') + mo + opResHtml() : ''; // 06e: operation progress or summary
  // a boss down or a sector freed: the headline changes and a band runs across the top
  const boss = win && w.colo && w.colo.boss ? bossName(w) : '', front = war && WAR_PATHS[war.path] ? WAR_PATHS[war.path].front : '';
  const ev = !win || G.daily ? null : war && war.freed ? { cls: 'free', t: 'Sector ' + sec + ' liberated', s: typeof storyEnd === 'function' && storyEnd().end || 'Every planet is free.', x: 'Sector ' + SAVE.sector + ' opens' + (SAVE.sector === 2 ? '<br>Pearl trim unlocked' : '') }
    : boss ? { cls: 'boss', t: boss + ' down', s: war && war.pathDone ? front + ' liberated. ' + (resNext() ? 'One front still stands.' : '') : 'The giant falls again.', x: 'Boss world<br>' + (war && war.pathDone ? CAMP_N + ' / ' + CAMP_N + ' planets' : 'Replayed') } : null;
  const event = ev ? '<section class="rs-event ' + ev.cls + '"><i>' + (ev.cls === 'free' ? '<svg viewBox="0 0 48 48"><path d="M24 4l5.6 13.2 14.3 1.3-10.8 9.4 3.2 14L24 34.4 11.7 41.9l3.2-14L4.1 18.5l14.3-1.3z"/></svg>'
    : '<svg viewBox="0 0 48 48"><path d="M7 5c1 8 5 11 10 11h14c5 0 9-3 10-11 5 9 3 18-3 22l-1 9-6 2v5H17v-5l-6-2-1-9C4 23 2 14 7 5zm9 19 1 7 6-2zm16 0-7 5 6 2zM22 34h4l-2-4z"/></svg>') +
    '</i><span><b>' + ev.t + '</b><small>' + ev.s + '</small></span><em>' + ev.x + '</em></section>' : '';
  const best = G.range ? [] : resMoments(5);
  const strip = best.length > 1 ? '<section class="rs-moments" style="--n:' + best.length + '" aria-label="Best moments">' + best.map((m, i) => '<div class="rs-mo' + (m.pb ? ' pb' : '') + '" style="--i:' + i + '"><small>' + m.k + '</small><b>' + m.v + '</b><span>' + m.sub + '</span>' + (m.pb ? '<em>Personal best</em>' : '') + '</div>').join('') + '</section>' : '';
  const line = typeof storyDebrief === 'function' ? storyDebrief(win) || '' : '', q = /^([^:"]{2,30}):\s*"?([\s\S]*?)"?$/.exec(line);
  const intel = line ? '<figure class="rs-intel"><figcaption>Debrief' + (q ? ' · ' + q[1] : '') + '</figcaption><blockquote>' + (q ? q[2] : line) + '</blockquote></figure>' : '';
  // where Enter goes: the next planet, or straight back in after a loss
  const canRetry = !win && !G.daily && !G.opRes && missionLevel() === G.level, next = win && !G.daily && !opAgainText() ? resNext() : null;
  const pin = next ? '<div class="rs-next" data-tip="' + esc(next.fac.tip) + '"><canvas id="rsPl" width="132" height="132" aria-hidden="true"></canvas><span class="rs-nx-n"><small>' + (war && war.freed ? 'First drop in sector ' + SAVE.sector : 'Next drop') + ' · mission ' + next.level + '</small><b>' + next.info.name + '</b><span>' + next.front + ' · ' + next.k + ' of ' + CAMP_N + '</span></span>' +
      '<ul><li>' + next.info.biome + '</li><li style="--c:' + next.fac.col + '">' + next.fac.name + '</li>' + (next.info.boss ? '<li style="--c:#ff6b5a">Boss · ' + next.info.boss + '</li>' : '') + (next.info.hazard ? '<li style="--c:' + HAZARDS[next.info.hazard].col + '">' + HAZARDS[next.info.hazard].name + '</li>' : '<li>No hazard</li>') + '</ul></div>'
    : !win ? '<div class="rs-tip"><i>!</i><p><b>Next time</b>' + resTip(G.failWhy, killer ? killer[0] : G.lastCause) + '</p></div>' : '';
  const goLabel = G.daily ? 'Daily briefing' : opAgainText() || (next ? 'Next · ' + next.info.name : 'Back to ship');
  const cmd = canRetry ? TERM.btn('Retry ' + w.name, { kind: 'amber rs-go', wide: true, id: 'retryBtn', key: 'Enter', attrs: ' data-rsnav' }) + TERM.btn('Back to ship', { kind: 'slate rs-back', id: 'againBtn', attrs: ' data-rsnav' })
    : TERM.btn(goLabel, { kind: 'amber rs-go', wide: true, id: 'againBtn', key: 'Enter', attrs: ' data-rsnav' });
  // header: the bank after this mission, and the rank as it was before (it moves when the total lands)
  const s = SAVE.samples, fac = typeof facInfo === 'function' ? facInfo(w.faction) : null, mode = G.daily ? 'Daily op · mission ' + G.level : 'Mission ' + G.level;
  const hint = (k, label, attrs, cls) => '<button class="t-hint' + (cls ? ' ' + cls : '') + '" type="button" ' + attrs + '>' + TERM.kc(k) + '<span>' + label + '</span></button>';
  MTIP.hide();
  const screen = $('screen');
  screen.className = 'term-bg rs-bg';
  screen.innerHTML = '<div id="resTerm" class="' + (win ? 'win' : 'lose') + (G.daily ? ' is-daily' : '') + (ev ? ' ev ev-' + ev.cls : '') + '" role="dialog" aria-modal="true" aria-labelledby="rsTitle">' +
    '<main class="t-body rs-body"><div class="t-view">' + event + strip + '<div class="t-cols">' +
      '<section class="t-col rs-left"><h2 class="rs-h2">Mission ledger<em>' + fmtTime(clock) + ' on the ground</em></h2>' +
        '<div class="t-scroll">' + ledger + awards + receiptHtml(win) + (liber ? intel : '') + '</div></section>' +
      '<section class="t-col rs-right"><h2 class="rs-h2">Assessment<em>' + (G.daily ? 'Daily op · no campaign progress' : 'Sector ' + sec + (G.libDone ? ' liberated' : ' · ' + (SAVE.lib || 0) + '% liberated')) + '</em></h2>' +
        '<div class="t-scroll">' + medalBox + rankBox + goalBox + (liber || intel) + orders + '</div>' +
        '<div class="rs-cmd">' + pin + '<div class="rs-btns">' + cmd + '</div></div></section>' +
    '</div></div></main>' +
    '<header class="t-head rs-head"><div class="t-id">' +
      '<div class="t-title"><span class="t-emb">' + TERM.emblem() + '</span><h1 class="rs-h" id="rsTitle">' + (win ? 'Mission complete' : 'Mission failed') + '</h1>' +
        '<span class="rs-chip"><i></i>' + (G.daily ? 'Daily op report' : 'After-action report') + '</span></div>' +
      '<div class="rs-sub"><b>' + w.name + '</b><span>' + mode + '</span><span class="rs-diff" data-d="' + di + '">' + DIFFS[di].name + '</span>' +
        (G.opRes ? '<span class="rs-op">Operation ' + G.opRes.name + '</span>' : '') +
        '<em>' + w.pal.name + (fac ? ' · <i style="color:' + fac.col + '">' + fac.short + '</i>' : '') + '</em></div>' +
    '</div><div class="t-tele rs-tele">' +
      '<div class="rs-tm" id="rsBank" data-tip="Sample bank after this mission"><small>Sample bank' + (banked + gotPay > 0 ? '<em>+' + (banked + gotPay) + '</em>' : '') + '</small><b>' + TERM.glyph('sample-c') + s.c + ' ' + TERM.glyph('sample-r') + s.r + '</b></div>' +
      (G.daily ? '' : '<div class="rs-tm" data-tip="Sector liberation: every planet at 100% frees the sector"><small>Sector ' + (SAVE.sector || 1) + '</small><b>' + (SAVE.lib || 0) + '%</b></div>') +
      '<div class="t-rank rs-rank" id="rsRank" data-tip="' + esc('Veteran rank · ' + (rk.rank >= VET_MAX ? 'max' : rk.into + ' / ' + rk.need + ' XP')) + '">' +
        '<b>' + rkName(rk0) + '</b><small>' + rkSub(rk0) + '</small><i><u style="width:' + Math.round(rkFrac(rk0) * 100) + '%"></u></i></div>' +
    '</div></header>' +
    '<footer class="t-foot rs-foot"><div>' + hint('Enter', canRetry ? 'Retry' : 'Continue', 'data-rk="go"') + hint('Escape', 'Skip report', 'data-rk="skip" id="rsSkip"', 'rs-skip') + '</div>' +
      '<div><span class="rs-saved"><i></i>' + (saveFailed ? 'Not saved · export in Systems' : 'Report filed · progress saved') + '</span></div></footer></div>';
  screen.scrollTop = 0; MTIP.prepare();
  const root = $('resTerm'), button = canRetry ? $('retryBtn') : $('againBtn'), live = () => button.isConnected;
  if (next && $('rsPl')) resPlanet($('rsPl'), next.level, next.info.pal);
  resBalance(root); pauseFade(root); // a column that scrolls fades at its foot (short windows)
  // the count: steps run on timers; skip() runs the rest at once, without the per-row ticks
  const steps = [], timers = [];
  let fast = false, done = false, ready = false, gone = false;
  const at = (t, fn) => steps.push({ t, fn });
  const run = s => { if (s.ran || !live()) return; s.ran = true; s.fn(); };
  const count = (el, to, fmt) => { // eased count-up over 0.4 s
    if (fast || !el) { if (el) el.textContent = fmt(to); return; }
    const t0 = performance.now(), step = now => { const f = Math.min(1, (now - t0) / 400), e = 1 - (1 - f) ** 3; el.textContent = fmt(f < 1 ? Math.round(to * e) : to); if (f < 1 && el.isConnected && !fast) requestAnimationFrame(step); else el.textContent = fmt(to); };
    requestAnimationFrame(step);
  };
  const follow = el => { // keep the row being counted in view when the ledger scrolls (short windows)
    const sc = el.closest('.t-scroll'); if (!sc || sc.scrollHeight <= sc.clientHeight) return;
    const r = el.getBoundingClientRect(), b = sc.getBoundingClientRect();
    if (r.bottom > b.bottom - 4) sc.scrollTo({ top: sc.scrollTop + r.bottom - b.bottom + 12, behavior: fast || TERM.reduced() ? 'auto' : 'smooth' });
  };
  /* the rank bar runs to the end of each rank, flashes the new one, and starts again; more than two ranks at once jump ahead */
  const fillRank = () => {
    const f = $('rsXpF'), name = $('rsXpR'), num = $('rsXpN'), box = $('rsXp'), chip = $('rsRank'); if (!f) return;
    const land = () => {
      f.style.width = rkFrac(rk) * 100 + '%'; name.textContent = rkName(rk); num.textContent = rkNum(rk);
      if (rk.rank !== rk0.rank) box.querySelector('.rk-ins').outerHTML = rankInsignia(rk.rank, SAVE.prestige, 32);
      if (star > 0 && rk0.rank >= VET_MAX) { box.classList.add('up'); box.querySelector('.rs-xp-b b').style.width = '0'; }
      if (rk.rank > rk0.rank) { box.classList.add('up'); box.querySelector('.rs-xp-b b').style.width = '0'; }
      $('rsPerk')?.classList.add('in');
      if (chip) { chip.querySelector('b').textContent = rkName(rk); chip.querySelector('small').innerHTML = (rk.rank > rk0.rank ? '<span class="rs-ru">Rank up</span> · ' : '') + rkSub(rk); chip.querySelector('u').style.width = Math.round(rkFrac(rk) * 100) + '%'; if (rk.rank > rk0.rank) chip.classList.add('pop', 'up'); }
    };
    if (rk.rank === rk0.rank || fast || TERM.reduced()) return land();
    let r = Math.max(rk0.rank, rk.rank - 2);
    const climb = () => {
      if (!live() || gone) return;
      if (fast || r >= rk.rank) return land();
      f.style.width = '100%';
      timers.push(setTimeout(() => {
        if (!live() || gone) return;
        r++; name.textContent = rkName({ rank: r }); box.classList.remove('flash'); void box.offsetWidth; box.classList.add('flash'); if (!fast) AU.play('ready');
        box.querySelector('.rs-xp-b b').style.width = '0'; f.style.transition = 'none'; f.style.width = '0'; void f.offsetWidth; f.style.transition = '';
        climb();
      }, 620));
    };
    climb();
  };
  const STEP = 260, T0 = 300 + (ev ? 500 : 0) + best.length * 60;
  rows.forEach((r, i) => at(T0 + i * STEP, () => { // count each row up in turn
    const el = $('rr' + i); if (!el) return;
    el.classList.add('in'); if (!fast) { AU.play('tick'); follow(el); }
    if (r.smp) $('rsBank')?.classList.add('pop');
    if (r.v != null && !r.vt) count(el.querySelector('.rs-v .n'), r.v, n => r.time ? fmtTime(n) : (r.plus ? '+' : '') + n);
    count(el.querySelector('.rs-x .n'), r.x || 0, XP);
  }));
  const tEnd = T0 + rows.length * STEP;
  if (ev) at(250, () => { if (!fast) AU.play('sting'); });
  if (war) at(T0 + 500, () => warResAnim(0)); // the planet bar slides to its new value, then the sector bar
  at(T0 + 900, () => { const f = $('libFill'); if (f) { f.style.width = libTo + '%'; resLibCount(f); } });
  at(T0 + 1300, () => { for (const t of root.querySelectorAll('.rs-ticks')) t.classList.add('go'); });
  if (medal) at(tEnd + 150, () => {
    const m = $('medal'); if (!m) return;
    const old = SAVE.medals[G.level] || medal;
    m.innerHTML = '<div class="medal ' + medal + '"><i></i><span><em>Mission medal</em>' + medal.toUpperCase() + '<small class="' + (gap.next ? 'miss' : 'up') + '">' + gap.text + '</small>' +
      (G.medalNew ? '<small class="up">New best</small>' : old !== medal ? '<small class="was">Your best here: ' + old + '</small>' : '') + '</span></div>';
    const box = $('rsMedal'); if (box) { box.classList.add('got', medal); box.querySelector('[data-m="' + medal + '"]')?.classList.add('on'); if (gap.next) box.querySelector('[data-m="' + gap.next + '"]')?.classList.add('nxt'); }
    if (!fast) AU.play('done');
  });
  const finish = () => {
    done = true; const k = $('rsSkip');
    if (k) { if (canRetry) k.querySelector('span').textContent = 'Back to ship'; else k.classList.add('done'); }
    for (const a of root.querySelectorAll('.rs-aw.new')) a.classList.add('in');
    root.classList.add('done'); pauseFade(root);
  };
  at(tEnd + 100, fillRank);
  at(tEnd + 260, finish);
  for (const s of steps) timers.push(setTimeout(() => run(s), s.t));
  const skip = () => { // Esc / B: the whole report at once; again on a loss: back to the ship
    if (gone || !live()) return false;
    if (done) { if (canRetry && ready) ship(); return canRetry; }
    fast = true; root.classList.add('fast');
    for (const s of steps.slice().sort((a, b) => a.t - b.t)) run(s);
    const last = $('rr' + (rows.length - 1)); if (last) follow(last);
    AU.play(medal ? 'done' : 'tick');
    return true;
  };
  const ship = after => { if (gone) return; gone = true; stop(); startMission(missionLevel()); G.started = false; $('hud').classList.add('hidden'); showStart(); if (after) after(); };
  const retry = () => { if (gone) return; gone = true; stop(); eliteNext = !!G.elite; G.state = 'menu'; deploy(); }; // same planet, fresh drop, same loadout (as Restart on the pause screen)
  const go = canRetry ? retry : () => ship();
  const onKey = e => {
    if (G.state !== 'over' || !live() || e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    const f = document.activeElement, other = f && f !== button && root.contains(f) && f.matches('[data-rsnav]');
    if (e.code === 'Escape') { e.preventDefault(); skip(); }
    else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') { e.preventDefault(); if (ready) other ? f.click() : go(); }
    else if (/^Arrow/.test(e.code)) { // between the goal and the command buttons
      const L = [...root.querySelectorAll('[data-rsnav]')], i = L.indexOf(f); e.preventDefault();
      const to = L[i < 0 ? L.indexOf(button) : clamp(i + (/Left|Up/.test(e.code) ? -1 : 1), 0, L.length - 1)]; to.focus({ preventScroll: false });
    }
  };
  const stop = () => { for (const t of timers) clearTimeout(t); removeEventListener('keydown', onKey); if (showResult.stop === stop) showResult.stop = showResult.skip = null; };
  showResult.stop = stop; showResult.skip = skip;
  addEventListener('keydown', onKey);
  timers.push(setTimeout(() => { // a held key from the fight doesn't skip the screen; then the button takes focus, so a pad's A presses it (menuPad)
    if (gone || !live()) return;
    ready = true;
    const a = document.activeElement; if (!a || a === document.body || !a.isConnected) button.focus({ preventScroll: true });
  }, 600));
  button.onclick = go;
  if (canRetry) $('againBtn').onclick = () => ship();
  if (goal && $('rsGoal')) $('rsGoal').onclick = () => { AU.init(); ship(() => goal.open && goal.open()); };
  const foot = root.querySelector('.rs-foot');
  foot.onmousedown = e => { if (e.target.closest('.t-hint')) e.preventDefault(); }; // hints never take focus from the button
  foot.onclick = e => { const t = e.target.closest('[data-rk]'); if (!t) return; AU.init(); if (t.dataset.rk === 'go') go(); else skip(); };
}
addEventListener('resize', () => { if (G.state === 'over' && $('resTerm')) pauseFade($('resTerm')); });
/* results: a segmented liberation bar that slides from the old value to the new one (the fill keeps its id: libFill, warFill) */
function resLibBar(o) {
  const d = Math.round(o.to - o.from), k = d > 0 ? 'gain' : d < 0 ? 'loss' : 'same';
  return '<div class="rs-lib ' + k + (o.cls ? ' ' + o.cls : '') + '"><div class="rs-lib-h"><span><small>' + o.sub + '</small>' + o.k + '</span><b class="' + (o.gain > 0 ? 'up' : o.gain < 0 ? 'down' : '') + '">' + (o.gain >= 0 ? '+' : '') + o.gain + '%</b></div>' +
    '<div class="rs-seg"><b style="width:' + o.from + '%"></b><i id="' + o.id + '" style="width:' + o.from + '%" data-from="' + o.from + '" data-to="' + o.to + '"></i></div>' +
    '<div class="rs-lib-f"><span>' + o.from + '% → <b class="rs-pct">' + o.from + '%</b></span>' + (o.ev && o.ev.length ? '<div class="rs-ev">' + o.ev.join('') + '</div>' : '') + '</div></div>';
}
/* counts a bar's percentage readout along with its slide */
function resLibCount(f) {
  const el = f && f.closest('.rs-lib') && f.closest('.rs-lib').querySelector('.rs-pct'); if (!el) return;
  const a = +f.dataset.from || 0, b = +f.dataset.to || 0, t0 = performance.now(), fast = !!f.closest('#resTerm.fast') || TERM.reduced();
  if (fast) { el.textContent = b + '%'; return; }
  const step = now => { const t = Math.min(1, (now - t0) / 1200), e = 1 - (1 - t) ** 3; el.textContent = Math.round(a + (b - a) * e) + '%'; if (t < 1 && el.isConnected) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
/* a tick bar from an old fraction to a new one: kept segments white, gained ones green (they light up in turn once .go is set) */
function resTicks(from, to, n) {
  const a = Math.round(clamp(from, 0, 1) * n), b = Math.round(clamp(to, 0, 1) * n);
  let h = '<span class="t-ticks rs-ticks" aria-hidden="true">';
  for (let i = 0; i < n; i++) h += '<i class="' + (i < Math.min(a, b) ? 'on' : i < b ? 'up' : i < a ? 'down' : '') + '" style="--i:' + Math.max(0, i - Math.min(a, b)) + '"></i>';
  return h + '</span>';
}
