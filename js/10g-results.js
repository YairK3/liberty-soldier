/* ---------- results: one centred column (styles in result.css) ----------
   The title, the medal (a win) or the cause (a loss), a row of big numbers, the veteran rank bar, and where to go: NEXT after a win;
   RETRY or SHIP after a loss. Nothing else: the war map shows the liberation when you get back to it.
   resScreen(o) draws it for any mode; showResult(win) fills it for a mission, Arcade.finish (12-operations) for a defense run.
   The reveal takes under 2 s; any key or click finishes it at once (showResult.skip, also a pad's B), after that Esc / B goes to the
   ship and Enter presses the amber button. showResult.stop() ends the screen's timers and keys. */

/* why a mission was lost, in up to four words. Pure */
const RES_WHY = [[/orbit|timer|departed/i, 'Out of time'], [/override/i, 'Override timed out'], [/colonist/i, 'Too many colonists lost'], [/drill/i, 'Drill destroyed'], [/hauler/i, 'Hauler lost']];
function resCause(why, killer) {
  for (const [re, t] of RES_WHY) if (re.test(why || '')) return t;
  if (!killer) return why && why.split(' ').length < 5 ? why : '';
  if (/^leaving /.test(killer)) return 'Left the mission area';
  if (killer === 'a long fall') return 'A long fall';
  const own = /^your (?:own )?(.+)/.exec(killer), two = s => s.split(' ').slice(0, 2).join(' ');
  if (own) return 'Your own ' + two(own[1]);
  const s = killer.replace(/^(an?|the) /i, '').replace(/['’]s .*/, '').replace(/^(\w+) blowing up$/, 'exploding $1').replace(/^ramming an? /, 'ramming ');
  const foe = Object.values(ALIENS).map(d => d.name).concat('Cantor', 'Diapason', 'Escheat', 'Distrainer').filter(n => n && s.startsWith(n)).sort((a, b) => b.length - a.length)[0];
  const name = two(foe || s), art = name.includes(' ') ? '' : /^the /.test(killer) || /^(Cantor|Diapason|Escheat|Distrainer)$/.test(name) ? 'the ' : /^[AEIOU]/i.test(name) ? 'an ' : 'a ';
  return 'Killed by ' + art + name;
}
function resKiller() { let b = null; const K = STATS.killers; for (const k in K) if (!b || K[k] > K[b]) b = k; return b || G.lastCause; }

const RES_COIN = { gold: ['#fff3c4', '#f2c230', '#a8740c', '#5b3c04'], silver: ['#ffffff', '#c3ccd8', '#76839a', '#333d4d'], bronze: ['#ffdcbc', '#cf8648', '#874c20', '#41200a'] };
function resMedal(tier) {
  const c = RES_COIN[tier]; if (!c) return '';
  const pt = (r, a) => (100 + Math.cos(a) * r).toFixed(1) + ' ' + (100 + Math.sin(a) * r).toFixed(1);
  let edge = '', star = '', ticks = '';
  for (let i = 0; i < 48; i++) { const a = Math.PI * i / 24; edge += (i ? 'L' : 'M') + pt(97, a - 0.035) + 'L' + pt(97, a + 0.035) + 'L' + pt(93, a + 0.065); ticks += 'M' + pt(72, a) + 'L' + pt(78, a); }
  for (let i = 0; i < 10; i++) { // ten facets, lit from the top left
    const a = Math.PI * i / 5 - Math.PI / 2, b = a + Math.PI / 5, r = k => k % 2 ? 23 : 56;
    star += '<path d="M100 100L' + pt(r(i), a) + 'L' + pt(r(i + 1), b) + 'Z" fill="' + c[i % 2 ? 0 : 2] + '"/>';
  }
  return '<svg viewBox="0 0 200 200" aria-hidden="true"><defs><linearGradient id="rsG1" x1=".15" y1="0" x2=".85" y2="1"><stop offset="0" stop-color="' + c[0] + '"/><stop offset=".4" stop-color="' + c[1] + '"/><stop offset="1" stop-color="' + c[2] + '"/></linearGradient>' +
    '<linearGradient id="rsG2" x1=".85" y1="1" x2=".15" y2="0"><stop offset="0" stop-color="' + c[1] + '"/><stop offset="1" stop-color="' + c[3] + '"/></linearGradient></defs>' +
    '<path d="' + edge + 'Z" fill="url(#rsG1)"/><circle cx="100" cy="100" r="85" fill="url(#rsG2)"/><circle cx="100" cy="100" r="66" fill="' + c[3] + '" opacity=".55"/><path d="' + ticks + '" stroke="' + c[0] + '" stroke-opacity=".45" stroke-width="2.5"/>' +
    '<circle cx="100" cy="100" r="66" fill="none" stroke="url(#rsG1)" stroke-width="3"/>' + star + '</svg>';
}

/* o = { win, title, medal, cause, nums: [{ k: 'TIME', v, fmt, best, parts: [[sample glyph, n]] }], xp: [before, after] | null,
     btns: [{ id, label, go }] (the first is the amber one), esc: fn for Esc once everything is shown } */
function resScreen(o) {
  if (showResult.stop) showResult.stop();
  G.state = 'over'; input.active = false; clearKeys();
  const r1 = o.xp && rankOf(o.xp[1]), r0 = o.xp && rankOf(o.xp[0]), fr = r => r.rank >= VET_MAX ? 1 : r.into / r.need;
  const climb = r1 && !(r0.rank >= VET_MAX) ? r1.rank - r0.rank : 0, perks = climb ? VET_PERKS.filter(p => p.r > r0.rank && p.r <= r1.rank) : [];
  const perkText = { cd: 'Cooldowns −10%', reinf: 'Reinforcements 20% faster' };
  const screen = $('screen');
  screen.className = 'term-bg rs-bg';
  screen.innerHTML = '<div id="resTerm" class="' + (o.win ? 'win' : 'lose') + (o.medal ? ' ' + o.medal : '') + '" role="dialog" aria-modal="true" aria-labelledby="rsTitle">' +
    '<h1 id="rsTitle">' + o.title + '</h1>' +
    (o.medal ? '<div id="medal"><div class="medal ' + o.medal + '" role="img" aria-label="' + o.medal + ' medal">' + resMedal(o.medal) + '</div></div>' : o.cause ? '<div id="medal"><p>' + TERM.esc(o.cause) + '</p></div>' : '') +
    '<dl class="rs-nums">' + o.nums.map(n => '<div' + (n.best ? ' class="best"' : '') + '><dt>' + n.k + '</dt><dd>' + (n.parts ? n.parts.map(p => TERM.glyph(p[0]) + '<b></b>').join('') : '<b></b>') + '</dd>' + (n.best ? '<em>NEW BEST</em>' : '') + '</div>').join('') + '</dl>' +
    (r1 && r0.rank < VET_MAX ? '<div class="rs-rank" id="rsXp"><i class="rs-ins">' + rankInsignia(r0.rank, SAVE.prestige, 64) + '</i><b>RANK <span id="rsXpR">' + r0.rank + '</span></b><div class="rs-bar"><u id="rsXpF" style="width:' + fr(r0) * 100 + '%"></u></div>' +
      (perks.length ? '<p id="rsPerk">' + perks.map(p => perkText[p.id] || p.text).join(' · ') + '</p>' : '') + '</div>' : '') +
    '<div class="rs-btns">' + o.btns.map((b, i) => '<button type="button" id="' + b.id + '"' + (i ? '' : ' class="rs-go"') + '>' + b.label + '</button>').join('') + '</div>' +
    (saveFailed ? '<p class="rs-err" role="alert">PROGRESS NOT SAVED</p>' : '') + '</div>';
  screen.classList.remove('hidden');
  const root = $('resTerm'), live = () => root.isConnected, main = $(o.btns[0].id), timers = [], steps = [];
  let fast = TERM.reduced(), done = false, ready = false, gone = false;
  const at = (t, fn) => steps.push({ t, fn }), later = (fn, ms) => timers.push(setTimeout(() => { if (live() && !gone) fn(); }, ms));
  const run = s => { if (!s.ran && live() && !gone) { s.ran = true; s.fn(); } };
  const count = (el, to, fmt = String) => { // eased, 0.4 s
    const t0 = performance.now();
    const step = now => { const f = fast ? 1 : clamp((now - t0) / 400, 0, 1); el.textContent = fmt(Math.round(to * (1 - (1 - f) ** 3))); if (f < 1 && el.isConnected) requestAnimationFrame(step); };
    step(t0);
  };
  const cells = [...root.querySelectorAll('.rs-nums > div')];
  cells.forEach((el, i) => { for (const b of el.querySelectorAll('b')) b.textContent = o.nums[i].fmt && !o.nums[i].parts ? o.nums[i].fmt(0) : '0'; });
  if (o.medal) at(260, () => { $('medal').classList.add('in'); if (!fast) AU.play('done'); });
  cells.forEach((el, i) => at(620 + i * 130, () => {
    const n = o.nums[i]; el.classList.add('in'); if (!fast) AU.play('tick');
    el.querySelectorAll('b').forEach((b, k) => n.parts ? count(b, n.parts[k][1]) : count(b, n.v, n.fmt));
  }));
  /* the bar fills to its end, the new rank lands on it, and it starts again; several ranks at once show only the last one */
  const fill = $('rsXpF'), land = () => {
    $('rsXpR').textContent = r1.rank; root.querySelector('.rs-ins').innerHTML = rankInsignia(r1.rank, SAVE.prestige, 64);
    fill.style.transition = 'none'; fill.style.width = '0'; void fill.offsetWidth; fill.style.transition = ''; fill.style.width = fr(r1) * 100 + '%';
    $('rsXp').classList.add('up'); AU.play('ready');
  };
  if (fill) { if (climb > 0) { at(1050, () => { fill.style.width = '100%'; }); at(1450, land); } else at(1050, () => { fill.style.width = fr(r1) * 100 + '%'; }); }
  at(1850, () => { done = true; root.classList.add('done'); });
  const stop = () => { gone = true; timers.forEach(clearTimeout); removeEventListener('keydown', onKey); if (showResult.stop === stop) showResult.stop = showResult.skip = null; };
  const go = fn => { if (gone) return; stop(); AU.init(); fn(); };
  const skip = () => { // everything at once; once it is all there, Esc / B leaves
    if (gone || !live()) return false;
    if (done) { if (ready && o.esc) go(o.esc); return true; }
    fast = true; root.classList.add('fast'); AU.play(o.medal ? 'done' : 'tick');
    steps.forEach(run);
    return true;
  };
  const onKey = e => {
    if (G.state !== 'over' || !live() || e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
    const B = o.btns.map(b => $(b.id)), i = B.indexOf(document.activeElement);
    if (e.code === 'Tab') return;
    e.preventDefault();
    if (!ready) return; // a key still going from the fight
    if (!done || e.code === 'Escape') skip();
    else if (/^(Enter|NumpadEnter|Space)$/.test(e.code)) (B[i] || main).click();
    else if (/^(Arrow(Left|Up)|Key[AW])$/.test(e.code)) B[Math.max(0, i - 1)].focus();
    else if (/^(Arrow(Right|Down)|Key[DS])$/.test(e.code)) B[Math.min(B.length - 1, i + 1)].focus();
  };
  showResult.stop = stop; showResult.skip = skip;
  addEventListener('keydown', onKey);
  root.onpointerdown = e => { if (ready && !done && !e.target.closest('button')) skip(); };
  for (const b of o.btns) $(b.id).onclick = () => go(b.go);
  if (fast) steps.forEach(run); else for (const s of steps) later(() => run(s), s.t);
  later(() => { ready = true; root.classList.add('ready'); main.focus({ preventScroll: true, focusVisible: false }); }, 500); // a pad's A presses it (menuPad); the ring waits for an arrow key
}

function showResult(win) {
  const rec = G.receipt || {}, earn = G.earn || { c: 0, r: 0 }, op = G.opRes && G.opRes.done && G.opRes.pay || { c: 0, r: 0 };
  const got = (G.awards || []).reduce((s, a) => ({ c: s.c + a.pay.c, r: s.r + a.pay.r }), { c: 0, r: 0 }), c0 = win ? earn.c : G.salvage || 0;
  const c = c0 + got.c + op.c, r = Math.max(0, (rec.total || 0) - c0) + got.r + op.r; // rec.total = what the mission banked, before milestones and operations
  const ship = () => { startMission(missionLevel()); G.started = false; $('hud').classList.add('hidden'); G.briefTab = 'mission'; showStart(); };
  const retry = () => { eliteNext = !!G.elite; G.state = 'menu'; deploy(); }; // same planet, fresh drop, same loadout (as Restart on the pause screen)
  const back = { id: 'againBtn', label: win && missionLevel() !== G.level ? 'NEXT' : 'SHIP', go: ship };
  resScreen({
    win, title: win ? 'MISSION COMPLETE' : 'MISSION FAILED', medal: win && G.medal, cause: win ? '' : resCause(G.failWhy, resKiller()),
    nums: [{ k: 'TIME', v: Math.floor(G.clock || 0), fmt: fmtTime, best: win && G.newBest }, { k: 'KILLS', v: G.kills }, { k: 'DEATHS', v: G.deaths },
      { k: 'SAMPLES', parts: [['sample-c', c]].concat(r ? [['sample-r', r]] : []) }],
    xp: [Math.max(0, (SAVE.xp || 0) - (G.xpGain || 0)), SAVE.xp || 0], esc: ship,
    btns: !win && !G.daily && !G.opRes && missionLevel() === G.level ? [{ id: 'retryBtn', label: 'RETRY', go: retry }, back] : [back],
  });
}
