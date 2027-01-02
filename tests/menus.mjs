// The menus: one top bar, five screens, DEPLOY from everywhere, and a word budget so the clutter can't creep back.
// Real keys and real clicks, top-down view, under a minute.   node tests/menus.mjs [pictures-dir]
// VERBOSE=1 prints the words of every screen that is over its budget.
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { game } from './harness.mjs';

/* Visible words allowed on a screen at 1440x900, the top bar included (a word = anything with a letter or a digit).
   Over the budget? Delete words first; raise a number only when the player can't choose or act without the new ones. */
const WORDS = { mission: 35, loadout: 95, armory: 50, 'armory / armour': 60, ship: 35, settings: 85, pause: 6, win: 20, loss: 20, loading: 6, first: 10 }; // armour: twelve names and their prices
const MIN_PX = 14; // the smallest type
const SIZES = [[1280, 720], [1440, 900], [1920, 1080], [1000, 600]];
const SCREENS = ['mission', 'loadout', 'armory', 'ship', 'settings']; // the bar, left to right = keys 1-5
const PAUSE_ENTRIES = 4; // Resume, Restart, Settings, Leave

const SAVE0 = { level: 3, best: 5, wins: 4, kills: 900, deaths: 6, difficulty: 1, diffSet: true, tutDone: true, sound: false, samples: { c: 14, r: 2 }, xp: 2400, unlocked: ['gas', 'arc', 'smg'],
  loadout: ['strafe', 'precision', 'sentry', 'mg', 'resupply'], wpn: { rifle: { k: 300, a: { optic: 'reflex' } } }, war: { v: 2, s: 1, p: [100, 0, 0, 0, 0, 0, 100, 0, 0, 0, 0, 0], n: 2 } };
const dir = process.argv[2]; if (dir) await mkdir(dir, { recursive: true });
const failures = [], counts = [], t0 = Date.now();
const check = (ok, what) => { console.log((ok ? '  ok   ' : '  FAIL ') + what); if (!ok) failures.push(what); return ok; };

/* ---------- what the player can see, measured in the page ---------- */
const lens = () => {
  const SCROLL = /auto|scroll/, CLIP = /hidden|clip/;
  const q = window.__ui = {};
  q.root = () => document.querySelector('dialog[open]') || document.getElementById('loading') || document.getElementById('screen');
  const shown = el => { let o = 1; for (let p = el; p && p.nodeType === 1; p = p.parentElement) { const s = getComputedStyle(p); if (s.display === 'none' || (p === el && s.visibility !== 'visible')) return false; o *= +s.opacity; } return o > 0.05; };
  const name = el => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  /* every piece of text: its words, whether it is in view, whether something cuts it off */
  q.texts = (root = q.root()) => {
    const out = [], walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const text = n.nodeValue.replace(/\s+/g, ' ').trim(), el = n.parentElement;
      if (!text || !/[\p{L}\p{N}]/u.test(text) || el.closest('script, style, option, noscript, svg') || !shown(el)) continue; // svg: the markings engraved on the weapon art
      range.selectNodeContents(n); const rs = [...range.getClientRects()].filter(r => r.width > 0.5 && r.height > 0.5); if (!rs.length) continue;
      const b = { l: Math.min(...rs.map(r => r.left)), r: Math.max(...rs.map(r => r.right)), t: Math.min(...rs.map(r => r.top)), b: Math.max(...rs.map(r => r.bottom)) };
      const v = { ...b }, slack = rs[0].height * 0.3; let cut = '', x = true, y = true, tiny = false; // x, y: still unscrolled in that direction
      for (let p = el; p && p !== document.body; p = p.parentElement) {
        const s = getComputedStyle(p); if (s.display === 'inline' || s.display === 'contents') continue;
        const c = p.getBoundingClientRect(); if (c.width <= 2 || c.height <= 2) { if (CLIP.test(s.overflowX + s.overflowY)) { tiny = true; break; } continue; } // a label for screen readers only
        const ox = s.overflowX, oy = s.overflowY;
        if (x && CLIP.test(ox) && (b.l < c.left - 2 || b.r > c.right + 2)) cut = cut || 'cut off sideways by ' + name(p);
        if (y && CLIP.test(oy) && (b.t < c.top - slack || b.b > c.bottom + slack)) cut = cut || 'cut off by ' + name(p);
        if (CLIP.test(ox) || SCROLL.test(ox)) { v.l = Math.max(v.l, c.left); v.r = Math.min(v.r, c.right); }
        if (CLIP.test(oy) || SCROLL.test(oy)) { v.t = Math.max(v.t, c.top); v.b = Math.min(v.b, c.bottom); }
        if (SCROLL.test(ox)) x = false; if (SCROLL.test(oy)) y = false;
        if (s.position === 'fixed') break;
      }
      if (tiny) continue;
      if (x && (b.l < -2 || b.r > innerWidth + 2) || y && (b.t < -slack || b.b > innerHeight + slack)) cut = cut || 'outside the window';
      v.l = Math.max(v.l, 0); v.t = Math.max(v.t, 0); v.r = Math.min(v.r, innerWidth); v.b = Math.min(v.b, innerHeight);
      const seen = v.r - v.l > 2 && v.b - v.t > (b.b - b.t) * 0.4;
      out.push({ text, el: name(el), seen, cut, px: parseFloat(getComputedStyle(el).fontSize) * (el.currentCSSZoom || 1), words: text.split(' ').filter(w => /[\p{L}\p{N}]/u.test(w)).length });
    }
    return out;
  };
  q.words = root => { const t = q.texts(root); return { n: t.reduce((n, x) => n + (x.seen ? x.words : 0), 0), all: t.reduce((n, x) => n + x.words, 0), text: t.filter(x => x.seen).map(x => x.text).join(' | ') }; };
  /* what is wrong with the layout of the open screen */
  q.faults = min => {
    const root = q.root(), t = q.texts(root), bad = [], say = (k, l) => { if (l.length) bad.push(k + ': ' + [...new Set(l)].slice(0, 5).join(', ') + (l.length > 5 ? ' and ' + (l.length - 5) + ' more' : '')); };
    const d = document.documentElement; if (d.scrollWidth > innerWidth + 1 || d.scrollHeight > innerHeight + 1) bad.push('the page scrolls (' + d.scrollWidth + 'x' + d.scrollHeight + ')');
    say('text cut off', t.filter(x => x.cut).map(x => '"' + x.text.slice(0, 30) + '" ' + x.cut));
    say('type under ' + min + 'px', t.filter(x => x.px < min - 0.01).map(x => x.el + ' ' + x.px.toFixed(1) + 'px "' + x.text.slice(0, 20) + '"'));
    const els = [root, ...root.querySelectorAll('*')].filter(e => e.getClientRects().length);
    say('scrolls sideways', els.filter(e => e.scrollWidth > e.clientWidth + 2 && SCROLL.test(getComputedStyle(e).overflowX) && e.clientWidth > 2).map(name));
    say('outside the window', els.filter(e => e.matches('button, input, select, canvas') && shown(e)).filter(e => { const r = e.getBoundingClientRect(); return r.width > 2 && (r.left < -2 || r.right > innerWidth + 2); }).map(name));
    return bad;
  };
  q.extras = () => { // tooltips and key caps
    const root = q.root(), c = TERM.id === 'settings' && TERM.tabId === 'controls' && G.state === 'menu', vis = l => [...l].filter(e => e.getClientRects().length && shown(e));
    return { tips: [...document.querySelectorAll('#screen [data-tip], #screen [title], dialog [data-tip]')].map(name), keys: c ? [] : vis(root.querySelectorAll('.kc, kbd')).map(e => name(e) + ' ' + e.textContent) }; // the controls tab lists the real bindings
  };
  q.nameless = () => [...q.root().querySelectorAll('button, [role=button]')].filter(e => e.getClientRects().length && shown(e) && !e.textContent.trim() && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby')).map(name);
  q.open = () => TERM.id === 'weaponry' ? 'armory' : TERM.id === 'systems' ? 'settings' : TERM.id; // the armory's file still registers under its old id
  q.back = () => { document.querySelectorAll('dialog').forEach(d => d.close()); G.state = 'menu'; document.getElementById('hud').classList.add('hidden'); showStart(); };
};

const fx = await game({ freeze: true, seed: 47, viewport: { width: 1440, height: 900 }, init: `(${lens})(); { const t = setInterval(() => { const l = document.getElementById('loading'); if (l) window.__ld = { ...__ui.words(l), small: __ui.texts(l).filter(x => x.px < ${MIN_PX}).map(x => x.text) }; else if (window.__ld) clearInterval(t); }, 60); }` });
let page = fx.page;
const shot = async name => { if (dir) { await page.waitForTimeout(350); await page.screenshot({ path: join(dir, name + '.jpg'), type: 'jpeg', quality: 86 }); } };
const settle = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const open = async id => { await page.click(`#tTabs [data-term]:nth-child(${SCREENS.indexOf(id) + 1})`, { timeout: 3000 }); await settle(); };
const now = () => page.evaluate(() => ({ id: __ui.open(), tab: TERM.tabId, state: G.state, body: document.activeElement === document.body || !document.activeElement }));
const waitState = (s, ms = 15000) => page.waitForFunction(s => G.state === s, s, { timeout: ms }).then(() => true, () => false);
/* a part of the test that breaks says so and the rest still runs */
const part = async (title, fn) => { console.log(title); try { await fn(); } catch (e) { check(false, title + ' stopped: ' + String(e && e.message || e).split('\n').slice(0, 2).join(' ')); await page.evaluate(() => { document.querySelectorAll('dialog').forEach(d => d.close()); }).catch(() => {}); } };
async function budget(key, what, pageKey = key) {
  const max = WORDS[what] || WORDS[key], w = await page.evaluate(() => __ui.words()); counts.push([what, w.n, max, w.all]);
  if (!check(w.n <= max, what + ': ' + w.n + ' words in view, at most ' + max) && process.env.VERBOSE) console.log('         ' + w.text);
  await shot(pageKey);
}
async function tidy(what) {
  const f = await page.evaluate(min => [...__ui.faults(min), ...(x => [x.tips.length && 'tooltips: ' + x.tips.slice(0, 4).join(', ') + ' (' + x.tips.length + ')', x.keys.length && 'key caps: ' + x.keys.slice(0, 4).join(', ') + ' (' + x.keys.length + ')'])(__ui.extras()), __ui.nameless().length && 'icon buttons without an aria-label: ' + __ui.nameless().slice(0, 4).join(', ')].filter(Boolean), MIN_PX);
  check(!f.length, what + ' is tidy' + (f.length ? '\n         - ' + f.join('\n         - ') : ''));
}

try {
  await part('First launch', async () => {
    const ld = await page.evaluate(() => window.__ld);
    if (ld) { counts.push(['loading', ld.n, WORDS.loading, ld.all]); check(ld.n <= WORDS.loading && !ld.small.length, 'the loader says ' + ld.n + ' words, at most ' + WORDS.loading + ' (' + ld.text + ')'); }
    check(await page.isVisible('#diffPick[open]') && await page.evaluate(() => document.querySelectorAll('dialog[open]').length === 1), 'an empty save asks for the difficulty and nothing else');
    await budget('first', 'difficulty question', 'first'); await tidy('the difficulty question');
    await page.click('#diffPick [data-dd="1"]', { timeout: 3000 });
    check(await waitState('play', 4000) && await page.evaluate(() => !!G.tut && SAVE.diffSet && SAVE.difficulty === 1 && !document.querySelector('dialog[open]')), 'one click on a difficulty leads straight into play (the training)');
  });

  await page.evaluate(s => { G.state = 'menu'; localStorage.clear(); localStorage.setItem('hive_drop_v1', s); }, JSON.stringify(SAVE0));
  await page.close(); page = await fx.open(); await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.evaluate(() => { window.__deploys = 0; window.__deploy = deploy; });

  await part('Getting around', async () => {
    let s = await now(); check(s.id === 'mission' && s.state === 'menu', 'the game opens on MISSION');
    const bar = await page.evaluate(() => [...document.querySelectorAll('#tTabs [data-term]')].map(b => b.textContent.trim().toLowerCase()).join());
    check(bar === SCREENS.join(), 'the bar holds ' + SCREENS.join(', ') + ' (' + bar + ')');
    const seen = []; for (let i = 1; i <= 5; i++) { await page.keyboard.press('Digit' + i); seen.push((await now()).id); }
    check(seen.join() === SCREENS.join(), '1-5 open the five screens (' + seen.join(' ') + ')');
    const e = []; for (let i = 0; i < 5; i++) { await page.keyboard.press('e'); e.push((await now()).id); }
    check(e.join() === SCREENS.join(), 'E steps through them and wraps (' + e.join(' ') + ')');
    const q = []; for (let i = 0; i < 5; i++) { await page.keyboard.press('q'); q.push((await now()).id); }
    check(q.join() === ['ship', 'armory', 'loadout', 'mission', 'settings'].join(), 'Q steps back (' + q.join(' ') + ')');
    const c = []; for (const id of SCREENS) { await open(id); c.push((await now()).id); }
    check(c.join() === SCREENS.join(), 'a click on the bar opens each screen (' + c.join(' ') + ')');
    const g = []; for (let i = 0; i < 5; i++) { await page.evaluate(() => menuPad('RB')); g.push((await now()).id); }
    const gb = await page.evaluate(() => { menuPad('LB'); return __ui.open(); });
    check(g.join() === SCREENS.join() && gb === 'ship', 'the gamepad bumpers step through them (' + g.join(' ') + ', back to ' + gb + ')');
    const esc = []; for (const id of SCREENS) { await open(id); await page.keyboard.press('Escape'); if ((await now()).id !== 'mission') await page.keyboard.press('Escape'); const n = await now(); esc.push(n.id + (n.state === 'menu' ? '' : '!')); } // twice at most: once to close something inside the screen
    check(esc.every(x => x === 'mission'), 'Esc from every screen ends on MISSION (' + esc.join(' ') + ')');
    const b = await page.evaluate(() => { TERM.go('ship'); menuPad('Escape'); return __ui.open(); }); check(b === 'mission', 'and so does B on the gamepad');
  });

  await part('Focus', async () => {
    for (const id of SCREENS) {
      await open(id); const lost = [], at = new Set();
      for (const k of ['ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'd', 's', 'a', 'w']) {
        await page.keyboard.press(k);
        const f = await page.evaluate(() => { const a = document.activeElement; window.__fn = window.__fn || new WeakMap(); window.__fi = window.__fi || 0; if (a && !__fn.has(a)) __fn.set(a, ++__fi); return !a || a === document.body || !a.closest('#shipTerm') ? 0 : __fn.get(a); });
        if (f) at.add(f); else lost.push(k);
      }
      check(!lost.length && (id === 'mission' || at.size > 1), id + ': the arrows always leave focus on an item (' + at.size + ' items' + (lost.length ? ', lost after ' + lost.join(' ') : '') + ')');
    }
    for (const id of SCREENS) { const tabs = await page.evaluate(i => { TERM.go(TERM.defs[i] ? i : 'weaponry'); return [...document.querySelectorAll('#tSubs [data-ttab]')].map(b => b.dataset.ttab); }, id);
      if (tabs.length < 2) continue;
      const got = []; for (let i = 0; i < tabs.length; i++) { await page.keyboard.press('c'); const n = await now(); got.push(n.body ? 'focus lost' : n.tab); }
      check([...got].sort().join() === [...tabs].sort().join(), id + ': C goes through its tabs (' + got.join(' ') + ')');
    }
  });

  await part('Picking a mission', async () => {
    await open('mission');
    const o = await page.evaluate(() => { const w = warState(), P = warPlanets(w.s), st = pl => warStateOf(w, P, pl.i); return { lvl: SAVE.level, open: P.filter(pl => st(pl) === 'contested' && pl.level !== SAVE.level).map(pl => pl.level), locked: P.filter(pl => st(pl) === 'locked').map(pl => pl.level) }; });
    const at = l => page.evaluate(l => { const cv = document.getElementById('warMap'), r = cv.getBoundingClientRect(), v = warView(cv.clientWidth, cv.clientHeight, document.querySelector('.ms-panel')?.offsetWidth || 0), pl = warPlanets(warState().s).find(p => p.level === l); return { x: r.left + v.x(pl) * r.width / cv.clientWidth, y: r.top + v.y(pl) * r.height / cv.clientHeight }; }, l);
    const state = () => page.evaluate(() => ({ s: SAVE.level, g: G.level, t: __ui.open() }));
    let p = await at(o.locked[0]); await page.mouse.click(p.x, p.y); let s = await state();
    check(s.s === o.lvl && s.g === o.lvl, 'a locked planet can\'t be picked');
    p = await at(o.open[0]); await page.mouse.click(p.x, p.y); await page.waitForFunction(l => G.level === l, o.open[0], { timeout: 3000 }).catch(() => {}); s = await state(); // the world is built once the browsing stops
    check(s.s === o.open[0] && s.g === o.open[0] && s.t === 'mission', 'one click on an open planet picks its mission (' + o.lvl + ' -> ' + JSON.stringify(s) + ')');
    await page.focus('#warMap'); let keys = 0; // and by keyboard: any arrow, then Enter
    for (const k of ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight']) { await page.keyboard.press(k); await page.keyboard.press('Enter'); keys = (await state()).s; if (keys !== o.open[0]) break; await page.focus('#warMap'); }
    check(keys !== o.open[0], 'arrows and Enter on the map pick another planet (mission ' + keys + ')');
    await page.mouse.move(700, 5);
  });

  await part('DEPLOY', async () => {
    await page.evaluate(() => { deploy = () => { __deploys++; G.state = 'play'; }; }); // the real drop is played below; here only that one press reaches it
    const press = async (how, id) => { await page.evaluate(() => { __deploys = 0; G.state = 'menu'; document.getElementById('shipTerm').classList.remove('launch'); }); await open(id); await how(); await page.waitForFunction(() => __deploys > 0, null, { timeout: 2500 }).catch(() => {}); return page.evaluate(() => __deploys); };
    for (const [name, how] of [['a click on DEPLOY', () => page.click('#playBtn', { timeout: 2000 })], ['F', () => page.keyboard.press('f')], ['X on the gamepad', () => page.evaluate(() => menuPad('X'))]]) {
      await page.evaluate(() => __ui.back()); await page.waitForTimeout(700); // right after a mission the keys don't drop yet
      const n = []; for (const id of SCREENS) n.push(await press(how, id));
      check(n.every(x => x === 1), name + ' deploys from every screen in one press (' + SCREENS.map((id, i) => id + ' ' + n[i]).join(', ') + ')');
    }
    await page.evaluate(() => { __ui.back(); __deploys = 0; window.__lo = SAVE.loadout.slice(); SAVE.loadout = []; }); await open('ship'); await page.click('#playBtn'); await page.waitForTimeout(450);
    const e = await page.evaluate(() => ({ n: __deploys, id: __ui.open(), s: G.state })); check(e.n === 0 && e.id === 'loadout' && e.s === 'menu', 'an empty loadout refuses to drop and lands on LOADOUT (' + JSON.stringify(e) + ')');
    await page.evaluate(() => { SAVE.loadout = __lo; deploy = __deploy; if (typeof LO !== 'undefined') LO.slots = null; G.wantTut = false; __ui.back(); });
  });

  await part('Size, type and words', async () => {
    const views = []; for (const id of SCREENS) { const tabs = await page.evaluate(i => { TERM.go(TERM.defs[i] ? i : 'weaponry'); return [...document.querySelectorAll('#tSubs [data-ttab]')].map(b => b.dataset.ttab); }, id); views.push(...(tabs.length ? tabs : [null]).map(t => [id, t])); }
    const told = new Set(); // a fault of the bar shows on every screen: say it once
    for (const [id, tab] of views) {
      const name = id + (tab ? ' / ' + tab : ''), bad = new Map();
      for (const [w, h] of SIZES) {
        await page.setViewportSize({ width: w, height: h });
        await page.evaluate(([i, t]) => TERM.go(TERM.defs[i] ? i : 'weaponry', t, true), [id, tab]); await settle(); await page.waitForTimeout(120);
        for (const f of await page.evaluate(min => __ui.faults(min), MIN_PX)) { const k = f.split(':')[0], same = f.replaceAll('.t-tab.on', '.t-tab'); if (!bad.has(k) && told.has(same)) continue; told.add(same); if (!bad.has(k)) bad.set(k, [f, []]); bad.get(k)[1].push(w + 'x' + h); }
      }
      check(!bad.size, name + ' fits every window' + [...bad.values()].map(([f, at]) => '\n         - ' + f + ' (' + (at.length === SIZES.length ? 'every size' : at.join(', ')) + ')').join(''));
      await page.setViewportSize({ width: 1440, height: 900 }); await settle(); await budget(id, name, (id + '-' + (tab || '')).replace(/-$/, ''));
      const x = await page.evaluate(() => ({ ...__ui.extras(), nameless: __ui.nameless() }));
      check(!x.tips.length, name + ' has no tooltips' + (x.tips.length ? ' (' + x.tips.length + ': ' + x.tips.slice(0, 3).join(', ') + ')' : ''));
      check(!x.keys.length, name + ' has no key caps' + (x.keys.length ? ' (' + x.keys.slice(0, 5).join(', ') + ')' : ''));
      if (x.nameless.length) check(false, name + ': icon buttons without an aria-label: ' + x.nameless.slice(0, 4).join(', '));
    }
  });

  await part('The drop and the pause screen', async () => {
    await page.evaluate(() => __ui.back()); await open('armory'); await page.click('#playBtn');
    check(await waitState('play') && await page.evaluate(() => !G.tut && !document.querySelector('#shipTerm') || getComputedStyle(document.getElementById('screen')).display === 'none'), 'DEPLOY starts the mission');
    await page.evaluate(() => { G.intro = null; G.player.dropT = 0; simulationStep(); }); await page.keyboard.press('Escape');
    check(await waitState('pause', 3000), 'Esc pauses');
    await settle();
    const ids = () => page.evaluate(() => [...document.querySelectorAll('#screen button, #screen a[href], #screen input, #screen select, #screen summary, #screen [role=button]')].filter(e => e.getClientRects().length && getComputedStyle(e).visibility === 'visible').map(e => (e.id || e.className) + ' "' + e.textContent.trim() + '"'));
    const L = await ids(); check(L.length === PAUSE_ENTRIES, 'the pause screen has exactly ' + PAUSE_ENTRIES + ' entries (' + L.length + ': ' + L.slice(0, 8).join(', ') + ')');
    check(['resumeBtn', 'restartMis', 'quitBtn'].every(id => L.some(x => x.startsWith(id + ' '))), 'among them Resume, Restart and Leave');
    await budget('pause', 'pause', 'pause'); await tidy('the pause screen');
    const other = await page.evaluate(() => { const b = [...document.querySelectorAll('#screen button')].find(b => b.getClientRects().length && /settings/i.test(b.textContent)); if (b) b.click(); return !!b; }); await settle();
    check(other && await page.evaluate(() => G.state === 'pause' && !!document.querySelector('dialog[open] [data-opt]')), 'Settings opens from the pause screen');
    if (other) { await page.keyboard.press('Escape'); await settle(); check(await page.evaluate(() => G.state === 'pause' && !document.querySelector('dialog[open]') && !!document.getElementById('resumeBtn')?.getClientRects().length), 'and Esc comes back to it'); }
    await page.click('#resumeBtn', { timeout: 3000 }); check(await waitState('play', 3000), 'Resume resumes');
  });

  await part('Results', async () => {
    const end = async win => {
      await page.evaluate(win => { document.querySelectorAll('dialog').forEach(d => d.close()); SAVE.level = 3; startMission(3); G.started = true; G.state = 'play'; G.kills = 64; G.shots = 500; G.hits = 310; G.clock = 640; G.carried = { c: 9, r: 1 }; if (!win) G.deaths = 5; G.result = win ? 'win' : 'lose'; endMission(); }, win);
      await page.waitForSelector('#resTerm.done.ready', { timeout: 4000 }); await settle();
    };
    await end(true);
    check(await page.evaluate(() => G.state === 'over' && !!document.getElementById('againBtn')), 'a win shows its result');
    await budget('win', 'win', 'win'); await tidy('the win screen');
    await page.setViewportSize({ width: 1000, height: 600 }); await settle(); await tidy('the win screen at 1000x600'); await page.setViewportSize({ width: 1440, height: 900 });
    await page.keyboard.press('Enter'); await waitState('menu', 3000); let s = await now();
    check(s.state === 'menu' && s.id === 'mission', 'Enter goes to MISSION (' + s.state + ' ' + s.id + ')');
    await end(false);
    await budget('loss', 'loss', 'loss'); await tidy('the loss screen');
    await page.click('#againBtn', { timeout: 3000 }); await waitState('menu', 3000); s = await now();
    check(s.state === 'menu' && s.id === 'mission', 'the way back from a loss leads to MISSION (' + s.state + ' ' + s.id + ')');
    await end(false); await page.click('#retryBtn', { timeout: 3000 });
    check(await waitState('play', 8000) && await page.evaluate(() => G.level === 3 && G.kills === 0), 'and Retry drops on the same planet');
  });
  check(!fx.errors.length, 'no page errors' + (fx.errors.length ? ': ' + [...new Set(fx.errors)].slice(0, 4).join(' | ') : ''));
} finally { await fx.browser.close(); fx.errors.length = 0; await fx.close().catch(() => {}); }
console.log('\nWords in view (limit, whole screen): ' + counts.map(([n, w, max, all]) => (w > max ? '!' : '') + n + ' ' + w + ' (' + max + ', ' + all + ')').join(' · '));
console.log(failures.length ? '\n' + failures.length + ' problem(s):\n' + failures.map(f => ' - ' + f.split('\n')[0]).join('\n') : '\nAll good.');
console.log(Math.round((Date.now() - t0) / 1000) + ' s');
process.exit(failures.length ? 1 : 0);
