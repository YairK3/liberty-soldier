/* SETTINGS: every option of the game in one place, four tabs of plain rows (label left, control right).
   The same html and handlers serve the SETTINGS screen of the menu and openSettings([tab]), a full-window dialog for the
   pause screen. In a mission the rows that only make sense on the ship are left out.

   OPTS = the choices: { label, vals, names, get, set, ship: only on the ship, when(): offered at all }. names null = a switch.
   settingsHtml(tab, mission)   settingsBind(root)   settingsKey(code, root) → true when used   settingsSync() after a value
   changed elsewhere (M key, fullscreen, pad plugged in).
   Keys: ↑↓ rows, ←→ change the value (or move to the next control), Enter press. Styles: settings.css.
   Not offered any more, but still read from the save: single graphics details (they follow the quality), HUD parts on or
   off, minimap size and range, number keys for stratagems, pad aim assist, threat captions. */
const SET_TABS = [['game', 'GAME'], ['graphics', 'GRAPHICS'], ['sound', 'SOUND'], ['controls', 'CONTROLS']];
const setMode = (k, get, set) => ({ label: k, vals: [false, true], names: ['Hold', 'Toggle'], get, set });
const ctlMode = (label, k) => setMode(label, () => SAVE.controls[k], v => { SAVE.controls[k] = v; applyControls(); });
/* the view and the renderer are kept per device and need a reload, so they are only offered on the ship */
function setDevice(key, v, ...params) {
  try { localStorage.setItem(key, v); } catch (e) { /* private mode: nothing to keep */ }
  dropParams(...params); saveGame(); location.reload();
}
const OPTS = {
  diff: { label: 'Difficulty', ship: true, vals: DIFFS.map((d, i) => i), names: DIFFS.map(d => d.name), get: () => clamp(SAVE.difficulty | 0, 0, DIFFS.length - 1), set: v => { SAVE.difficulty = v; SAVE.diffSet = true; } },
  tut: { label: 'Tutorial on next drop', ship: true, get: () => G.wantTut == null ? tutDue() : !!G.wantTut, set: v => { G.wantTut = v; } },
  full: { label: 'Fullscreen', when: () => fullCan(), get: () => fullOn(), set: v => { if (v !== fullOn()) fullToggle(); } },
  hud: { label: 'HUD size', vals: HUD_SIZES.map(s => s[0]), names: HUD_SIZES.map(s => s[1]), get: () => hudSize(), set: v => hudSet(v) },
  // shake, camera kick and hitstop are one choice; so are screen flashes and the light of explosions
  shake: { label: 'Screen shake', vals: [0, 0.5, 1], names: ['Off', 'Half', 'Full'], get: () => SAVE.acc.shake, set: v => { SAVE.acc.shake = SAVE.acc.kick = v; SAVE.acc.stop = v > 0; } },
  flash: { label: 'Flashes', vals: [0, 0.5, 1], names: ['Off', 'Half', 'Full'], get: () => SAVE.acc.flash, set: v => { SAVE.acc.flash = v; SAVE.controls.blast = [0.3, 0.6, 1][v * 2]; applyGraphics(); } },
  quality: { label: 'Quality', vals: Object.keys(GRAPHICS_PRESETS), names: Object.keys(GRAPHICS_PRESETS), get: () => SAVE.graphics.preset, set: v => { SAVE.graphics = { ...graphicsPreset(v), fps: SAVE.graphics.fps }; applyGraphics(); } },
  cap: { label: 'Frame rate', vals: ['30', '60', 'Unlimited'], names: ['30', '60', 'Max'], get: () => SAVE.graphics.cap, set: v => { SAVE.graphics.cap = v; applyGraphics(); } },
  view: { label: 'Camera', ship: true, vals: ['25d', 'top'], names: ['Tilted', 'Top-down'], get: () => V25.on ? '25d' : 'top', set: v => setDevice('liberty.camera', v, 'view') },
  renderer: { label: 'Renderer', ship: true, when: () => GPU || RENDERER === 'canvas' || /[?&]canvas2d\b/.test(location.search), vals: ['gpu', 'canvas'], names: ['GPU', 'Compatible'], get: () => GPU ? 'gpu' : 'canvas', set: v => setDevice('liberty.renderer', v, 'canvas2d', 'webgl') },
  fps: { label: 'FPS counter', get: () => SAVE.graphics.fps === 'On', set: v => { SAVE.graphics.fps = v ? 'On' : 'Off'; applyGraphics(); } },
  sprint: ctlMode('Sprint', 'sprint'), sneak: ctlMode('Sneak', 'sneak'), focus: ctlMode('Focus aim', 'focus'),
  sticky: setMode('Stratagems', () => SAVE.acc.sticky, v => { SAVE.acc.sticky = v; }),
};
const SET_ROWS = { game: ['diff', 'tut', 'full', 'hud', 'shake', 'flash'], graphics: ['quality', 'cap', 'view', 'renderer', 'fps'] };
const SET_VOLS = [['vol', 'Volume'], ['sfxVol', 'Effects'], ['musVol', 'Music']];
const setVol = k => Math.round(k === 'vol' && !SAVE.sound ? 0 : SAVE[k] * 100); // muted with M = a volume of 0
/* the bindings in two columns; an action with a hold / toggle choice carries it in its row */
const SET_BINDS = [
  ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'AltLeft', 'KeyC', 'KeyE', 'Space', 'Tab', 'KeyZ', 'KeyM'],
  ['Mouse0', 'Mouse2', 'KeyR', 'KeyV', 'KeyG', 'KeyF', 'KeyX', 'KeyQ', 'Digit1', 'Digit2', 'Digit3'],
];
const SET_MODES = { ShiftLeft: 'sprint', AltLeft: 'sneak', Mouse2: 'focus', Space: 'sticky' };

/* ---------- html ---------- */
const setRow = (label, ctrl, tag) => { const t = tag || 'div'; return '<' + t + ' class="opt-row"><span>' + label + '</span>' + ctrl + '</' + t + '>'; };
function setSeg(id) {
  const o = OPTS[id], at = o.vals.indexOf(o.get());
  return '<div class="opt-seg" data-opt="' + id + '"' + (id === 'diff' ? ' id="diffSeg"' : '') + ' role="radiogroup" aria-label="' + o.label + '" tabindex="0" data-nav data-ring="off">' +
    o.names.map((n, i) => '<button type="button" role="radio" tabindex="-1" data-v="' + i + '" aria-checked="' + (i === at) + '" class="' + (i === at ? 'on' : '') + '">' + n + '</button>').join('') + '</div>';
}
const setSwitch = id => '<input type="checkbox" role="switch" data-opt="' + id + '"' + (id === 'tut' ? ' id="tutChk"' : '') + (OPTS[id].get() ? ' checked' : '') + ' data-nav data-ring="off">';
const setBtn = (id, label) => '<button type="button" class="opt-btn" id="' + id + '" data-nav data-ring="off">' + label + '</button>';
function setBindRow(a) {
  return setRow(CONTROL_NAMES[a], (SET_MODES[a] ? setSeg(SET_MODES[a]) : '') +
    '<button type="button" class="opt-key" data-action="' + a + '" aria-label="' + CONTROL_NAMES[a] + '" data-nav data-ring="off"><kbd data-binding="' + a + '">' + controlLabel(a) + '</kbd></button>');
}
function settingsHtml(tab, mission) {
  let h;
  if (tab === 'controls') {
    h = '<div class="opt-binds">' + SET_BINDS.map((l, i) => '<div>' + l.map(setBindRow).join('') + (i ? setRow('', setBtn('controlReset', 'Reset keys')) : '') + '</div>').join('') + '</div>';
  } else {
    h = tab === 'sound' ? SET_VOLS.map(([k, label]) => setRow(label, '<span class="opt-vol"><input type="range" min="0" max="100" step="5" data-vol="' + k + '" value="' + setVol(k) + '" style="--v:' + setVol(k) + '%" data-nav data-ring="off"><b>' + setVol(k) + '</b></span>', 'label')).join('')
      : SET_ROWS[tab].filter(id => !(mission && OPTS[id].ship) && (!OPTS[id].when || OPTS[id].when())).map(id => OPTS[id].names ? setRow(OPTS[id].label, setSeg(id)) : setRow(OPTS[id].label, setSwitch(id), 'label')).join('');
    if (tab === 'game' && !mission) {
      if (rankOf(SAVE.xp).rank >= VET_MAX) h += setRow('Prestige: back to rank 1, +5% samples', setBtn('vetPrestige', 'Prestige'));
      h += setRow('Save file<em id="svMsg" role="status">' + (saveFailed ? 'Not saving here. Export to keep progress.' : '') + '</em>', setBtn('svExport', 'Export') + setBtn('svImport', 'Import') + '<input type="file" id="svFile" accept=".json,application/json" hidden>') +
        setRow('Reset progress', setBtn('svReset', 'Reset'));
    }
    h = '<div class="opt-list">' + h + '</div>';
  }
  return '<div class="t-view opt-view">' + h + '</div>';
}

/* ---------- values ---------- */
function setPick(el, i) { // el: a segmented choice or a switch
  const o = OPTS[el.dataset.opt];
  o.set(o.names ? o.vals[i] : i); saveGame(); AU.init(); AU.play('beep', 3); settingsSync();
}
function settingsSync() {
  for (const el of document.querySelectorAll('[data-opt]')) {
    const o = OPTS[el.dataset.opt], v = o.get();
    if (!o.names) { el.checked = v; continue; }
    const at = o.vals.indexOf(v); // -1: an older save with its own mix of graphics details
    [...el.children].forEach((b, i) => { b.classList.toggle('on', i === at); b.setAttribute('aria-checked', i === at); });
  }
  for (const el of document.querySelectorAll('.opt-vol input')) { const v = setVol(el.dataset.vol); el.value = v; el.style.setProperty('--v', v + '%'); el.nextElementSibling.textContent = v; }
  refreshControlsHelp();
}
/* a button that needs a second press within 3 s */
function setTwice(b, fn) {
  let t = 0; const idle = b && b.textContent;
  if (b) b.onclick = () => {
    AU.init();
    if (t) { clearTimeout(t); fn(); return; }
    b.textContent = 'Confirm'; b.classList.add('armed'); AU.play('err');
    t = setTimeout(() => { t = 0; b.textContent = idle; b.classList.remove('armed'); }, 3000);
  };
}
function settingsBind(root) {
  const q = s => root.querySelector(s);
  root.onclick = e => {
    const seg = e.target.closest('.opt-seg'), b = e.target.closest('.opt-seg button'), key = e.target.closest('.opt-key');
    if (seg) { // a click on the group itself (Enter, pad A) goes to the next choice
      const n = seg.children.length, at = [...seg.children].findIndex(x => x.classList.contains('on'));
      setPick(seg, b ? +b.dataset.v : (at + 1) % n); seg.focus({ preventScroll: true, focusVisible: !b });
    } else if (key) bindListen(key);
  };
  root.onchange = e => { const t = e.target; if (t.dataset.opt) setPick(t, t.checked); else if (t.dataset.vol) { saveGame(); AU.init(); AU.play(t.dataset.vol === 'musVol' ? 'beep' : 'shot'); } };
  root.oninput = e => {
    const k = e.target.dataset.vol, v = e.target.value / 100; if (!k) return;
    if (k === 'vol') { SAVE.sound = v > 0; if (v > 0) SAVE.vol = v; } else SAVE[k] = v;
    AU.applyVol(); settingsSync();
  };
  root.oncontextmenu = e => e.preventDefault(); // the right button can be bound
  if (q('#controlReset')) q('#controlReset').onclick = () => { bindCancel(); SAVE.controls.bind = readControls().bind; applyControls(); saveGame(); AU.init(); AU.play('beep', 3); settingsSync(); };
  setTwice(q('#vetPrestige'), () => { SAVE.xp = 0; SAVE.prestige = Math.min(99, SAVE.prestige + 1); saveGame(); AU.play('done'); G.briefTab = 'game'; showStart(); });
  setTwice(q('#svReset'), () => { // a new campaign; sound, graphics, controls and comfort settings stay as they are
    const keep = {}; for (const k of ['sound', 'vol', 'sfxVol', 'musVol', 'graphics', 'gfx', 'controls', 'acc']) keep[k] = SAVE[k];
    replaceSave(keep); G.daily = false; G.wantTut = null; G.briefTab = 'mission'; startMission(1); showStart(); diffFirst();
  });
  if (!q('#svFile')) return;
  const bad = t => { q('#svMsg').textContent = t; AU.init(); AU.play('err'); };
  q('#svExport').onclick = () => {
    const url = URL.createObjectURL(new Blob([exportSave()], { type: 'application/json' })), a = document.createElement('a');
    a.href = url; a.download = 'liberty-soldier-save-' + dayKey() + '.json'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  q('#svImport').onclick = () => q('#svFile').click();
  q('#svFile').onchange = e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      let o = null; try { o = JSON.parse(r.result); } catch (x) { /* handled below */ }
      if (!o || typeof o !== 'object' || Array.isArray(o) || !('level' in o || 'samples' in o)) { bad('This is not a Liberty Soldier save'); return; }
      replaceSave(o); G.wantTut = null; G.daily = false; G.briefTab = 'game'; AU.applyVol(); startMission(SAVE.level); showStart(); TERM.toast('Save imported');
    };
    if (f.size > 1e6) bad('This is not a Liberty Soldier save'); else r.readAsText(f);
  };
}

/* ---------- keyboard and pad ---------- */
function settingsKey(code, root) {
  code = { KeyW: 'ArrowUp', KeyA: 'ArrowLeft', KeyS: 'ArrowDown', KeyD: 'ArrowRight' }[code] || code;
  const f = document.activeElement, cur = f && root.contains(f) ? f.closest('[data-nav]') : null, seg = cur && cur.matches('.opt-seg');
  if (code === 'Enter' || code === 'Space') { if (cur && (seg || code === 'Enter' && cur.type === 'checkbox')) { cur.click(); return true; } return false; }
  if (!/^Arrow/.test(code)) return false;
  const dx = code === 'ArrowLeft' ? -1 : code === 'ArrowRight' ? 1 : 0, dy = code === 'ArrowUp' ? -1 : code === 'ArrowDown' ? 1 : 0;
  const ctl = r => [...r.querySelectorAll('[data-nav]')], go = e => { if (!e) return; e.focus({ preventScroll: true, focusVisible: true }); e.scrollIntoView({ block: 'nearest' }); AU.init(); AU.play('beep', 0); };
  const rows = [...root.querySelectorAll('.opt-row')];
  if (!cur) { go(ctl(rows[0])[0]); return true; }
  const row = cur.closest('.opt-row'), l = ctl(row), at = l.indexOf(cur), pick = r => { const c = ctl(r); return at === l.length - 1 ? c[c.length - 1] : c[Math.min(at, c.length - 1)]; };
  if (dy) { const r = rows[rows.indexOf(row) + dy]; if (r) go(pick(r)); return true; }
  if (cur.type === 'range') return false; // the slider steps itself
  if (cur.type === 'checkbox') { if (cur.checked !== dx > 0) setPick(cur, dx > 0); return true; }
  if (seg) { const i = [...cur.children].findIndex(b => b.classList.contains('on')), n = i < 0 ? 0 : i + dx; if (n >= 0 && n < cur.children.length) { setPick(cur, n); return true; } }
  if (l[at + dx]) { go(l[at + dx]); return true; }
  const a = row.getBoundingClientRect(), side = rows.find(r => { const b = r.getBoundingClientRect(); return (b.left - a.left) * dx > 9 && Math.abs(b.top - a.top) < a.height / 2; }); // the other column of bindings
  if (side) { const c = ctl(side); go(dx > 0 ? c[0] : c[c.length - 1]); }
  return true;
}

/* ---------- rebinding: press a row, then the new key or mouse button. A key that is taken swaps places. ---------- */
let bindEat = false; // the click that follows a mouse button caught on pointerdown
const bindRowEl = a => document.querySelector('.opt-key[data-action="' + a + '"]');
function bindCancel() {
  const el = BIND.waiting && bindRowEl(BIND.waiting); BIND.waiting = null;
  if (el) { el.classList.remove('waiting'); el.firstChild.textContent = controlLabel(el.dataset.action); }
}
function bindListen(el) {
  bindCancel(); AU.init();
  if (BIND.pad) { AU.play('err'); return; } // the pad layout is fixed; its rows show the pad's buttons
  BIND.waiting = el.dataset.action; BIND.since = performance.now(); el.classList.add('waiting'); el.firstChild.textContent = 'Press a key'; el.focus({ preventScroll: true }); AU.play('beep', 1);
}
function bindCapture(code) {
  const a = BIND.waiting, bind = SAVE.controls.bind; code = physicalCode(code);
  if (!VALID_BINDING.test(code)) { const el = bindRowEl(a); if (el) TERM.shake(el); AU.play('err'); return; } // arrows, Enter and F keys are reserved
  const other = BIND.physical.get(code); bindCancel();
  if (other && other !== a) bind[other] = bind[a];
  bind[a] = code; applyControls(); saveGame(); settingsSync(); AU.play('beep', 3);
  for (const x of [a, other]) { const el = x && bindRowEl(x); if (el) { el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); } }
}
addEventListener('keydown', e => {
  if (!BIND.waiting) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.code === 'Escape' || !bindRowEl(BIND.waiting)) bindCancel(); else if (!e.repeat) bindCapture(e.code);
}, true);
addEventListener('pointerdown', e => {
  bindEat = false;
  if (!BIND.waiting || e.pointerType !== 'mouse') return;
  const own = e.target.closest?.('.opt-key') === bindRowEl(BIND.waiting);
  if (!e.button && !own) { bindCancel(); return; } // a left click elsewhere gives up; on the row itself it binds the button
  e.preventDefault(); e.stopPropagation(); bindEat = true;
  if (e.button || performance.now() - BIND.since > 400) bindCapture('Mouse' + e.button); // not the second half of a double click
}, true);
for (const k of ['click', 'auxclick']) addEventListener(k, e => { if (bindEat) { bindEat = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);

/* ---------- the menu screen and the dialog ---------- */
TERM.add('settings', {
  title: 'SETTINGS', order: 50, tabs: SET_TABS,
  alias: { settings: 'game', systems: 'game', game: 'game', graphics: 'graphics', sound: 'sound', controls: 'controls' },
  render: tab => settingsHtml(tab, false),
  bind: body => settingsBind(body.firstElementChild),
  leave: bindCancel,
  onKey: e => settingsKey(e.code, $('tBody')),
});
function openSettings(tab) {
  if ($('settings')) return;
  const d = document.createElement('dialog'), mission = G.state !== 'menu';
  d.id = 'settings'; d.className = 't-dlg'; d.tabIndex = -1; d.setAttribute('aria-label', 'Settings');
  d.innerHTML = '<header class="opt-head"><nav class="t-tabs" aria-label="Tabs">' + SET_TABS.map(t => '<button type="button" class="t-tab" data-stab="' + t[0] + '">' + t[1] + '</button>').join('') + '</nav>' + setBtn('setBack', 'Back') + '</header><main></main>';
  document.body.append(d);
  const main = d.querySelector('main');
  const show = (t, quiet) => {
    bindCancel(); tab = t; main.innerHTML = settingsHtml(t, mission); settingsBind(main.firstElementChild);
    for (const b of d.querySelectorAll('[data-stab]')) { b.classList.toggle('on', b.dataset.stab === t); b.setAttribute('aria-current', b.dataset.stab === t ? 'page' : 'false'); }
    if (!quiet) { AU.init(); AU.play('beep', 1); }
  };
  const first = () => main.querySelector('[data-nav]').focus({ preventScroll: true });
  const turn = dir => { const i = SET_TABS.findIndex(t => t[0] === tab); show(SET_TABS[(i + dir + SET_TABS.length) % SET_TABS.length][0]); first(); };
  d.querySelector('header').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'setBack') d.close(); else { show(b.dataset.stab); first(); } };
  d.onkeydown = e => {
    e.stopPropagation();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const dir = { KeyQ: -1, KeyZ: -1, KeyE: 1, KeyC: 1 }[e.code];
    if (dir) { e.preventDefault(); if (!e.repeat) turn(dir); }
    else if (!e.target.closest('header') || /^Arrow/.test(e.code)) { if (settingsKey(e.code, main)) e.preventDefault(); }
  };
  d.onclose = () => { bindCancel(); d.remove(); clearKeys(); };
  show(SET_TABS.some(t => t[0] === tab) ? tab : 'game', true); d.showModal(); first();
}
