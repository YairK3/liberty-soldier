/* Applies the graphics settings (applyGraphics; the rows are in 10f-settings.js), the shared dialog frame DLG and the
   gamepad poll. */
const particlePool = PARTS.slice(), decalPool = DECALS.slice();
function resizePool(active, pool, count, field) {
  while (active.length > count) active.pop()[field] = 0;
  while (active.length < count) active.push(pool[active.length]);
}

let nextFrame, fpsTimer, activeCap, countingFPS;
function configureFrames(cap, showFPS) {
  if (cap === activeCap && showFPS === countingFPS) return;
  activeCap = cap;
  countingFPS = showFPS;
  clearInterval(fpsTimer);
  let counter = $('fpsCounter');
  if (counter) counter.remove();
  let frames = 0, start = performance.now();
  nextFrame = frame;
  if (showFPS) {
    counter = document.createElement('output');
    counter.id = 'fpsCounter';
    document.body.append(counter);
    fpsTimer = setInterval(() => {
      const now = performance.now();
      counter.textContent = Math.round(frames * 1000 / (now - start)) + ' FPS';
      frames = 0; start = now;
    }, 500);
    nextFrame = now => { frames++; frame(now); };
  }
  if (cap !== 'Unlimited') {
    const render = nextFrame, interval = 1000 / Number(cap);
    let due = 0;
    nextFrame = function capped(now) {
      // A display that runs a hair faster than the cap (60.1 Hz) is on time: without this it would drop a frame every few seconds.
      if (now < due - 1) { requestAnimationFrame(nextFrame); return; }
      due = (now < due || now - due >= interval ? now : due) + interval;
      render(now);
    };
  }
}

function applyGraphics() {
  const g = SAVE.graphics;
  AQ.auto = g.preset === 'Auto';
  AQ.level = 0;
  AQ.simpleLegs = g.particles === 'Low';
  aqReset(false);
  const lightChanged = fxOn() !== (g.lighting !== 'Off');
  SAVE.gfx = g.lighting === 'Off' ? 'low' : 'high';
  FX.shadows = g.shadows === 'On';
  FX.glowStrength = FX.shadows ? 0.9 * SAVE.acc.flash : 0;
  FX.weather = g.weather !== 'Off';
  FX.reducedWeather = g.weather === 'Reduced';
  FX.thinParticles = g.particles === 'Low';
  const fraction = { Low: 0.25, Medium: 0.6, High: 1 }[g.particles];
  resizePool(PARTS, particlePool, particlePool.length * fraction, 'life');
  resizePool(DECALS, decalPool, decalPool.length * fraction, 'on');
  partIdx %= PARTS.length;
  decalIdx %= DECALS.length;
  GT.margin = { Near: 1, Normal: 100, Far: 320 }[g.terrain];
  WX.reuse = false;
  const scale = g.scale / 100;
  if (!vignette || QUALITY !== scale) {
    QUALITY = scale;
    resize();
  } else if (lightChanged || FX.halfRate !== (g.lighting === 'Low')) fxResize();
  FX.reuse = false;
  syncGlass();
  configureFrames(g.cap, g.fps === 'On');
}

/* Dialog chrome shared by Operations and the first difficulty question (dialogs.css):
     DLG.head({ id, title, sub, glyph | emblem, right, close, closeId, closeCls, closeAria })   header strip with an [Esc] close button
     DLG.hint(keys, label, code)   footer key hint; with a code a click presses that key in the dialog (spans: pads and Tab skip them)
     DLG.foot(hints, actions)      footer strip: hints left, action buttons right
     DLG.press(dialog, code)       as if the key went to the focused item: Enter/Space press it, Esc closes, unless a handler took the key
     DLG.wire(dialog)              hint and keycap clicks ([data-dk]); they never take focus from the item they act on
     DLG.grid(dialog, items, e)    arrow keys move focus to the nearest item in that direction (false at an edge) */
const DLG = {
  kc: (k, attrs) => typeof TERM !== 'undefined' ? TERM.kc(k, attrs) : '<kbd class="kc"' + (attrs || '') + '>' + k + '</kbd>',
  head(o) {
    const mark = o.emblem ? '<span class="dlg-emb">' + (typeof TERM !== 'undefined' ? TERM.emblem() : '<img src="logo.svg" alt="">') + '</span>'
      : '<span class="dlg-glyph" aria-hidden="true"><svg viewBox="0 0 24 24">' + (o.glyph || '') + '</svg></span>';
    return '<header class="dlg-head">' + mark + '<div class="dlg-tt"><h2 id="' + o.id + '">' + o.title + '</h2>' + (o.sub ? '<small>' + o.sub + '</small>' : '') + '</div>' +
      (o.right || '') + '<button type="button" class="dlg-x' + (o.closeCls ? ' ' + o.closeCls : '') + '"' + (o.closeId ? ' id="' + o.closeId + '"' : '') +
      ' aria-label="' + (o.closeAria || 'Close') + '">' + DLG.kc('Escape') + '<span>' + (o.close || 'Close') + '</span></button></header>';
  },
  hint(keys, label, code) {
    return '<span class="t-hint' + (code ? '' : ' ro') + '"' + (code ? ' role="button" data-dk="' + code + '"' : '') + '>' + [].concat(keys).map(k => DLG.kc(k)).join('') + '<span>' + label + '</span></span>';
  },
  foot: (hints, actions) => '<footer class="dlg-foot"><div class="dlg-keys">' + hints + '</div>' + (actions ? '<div class="dlg-acts">' + actions + '</div>' : '') + '</footer>',
  press(dialog, code) {
    const key = { Escape: 'Escape', Enter: 'Enter', Space: ' ' }[code] || (/^Arrow/.test(code) ? code : code.replace(/^(Key|Digit)/, '').toLowerCase());
    const f = document.activeElement, t = f && f !== dialog && dialog.contains(f) ? f : dialog;
    const e = new KeyboardEvent('keydown', { code, key, bubbles: true, cancelable: true });
    t.dispatchEvent(e);
    if (e.defaultPrevented || !dialog.open) return;
    if (code === 'Escape') dialog.close();
    else if ((code === 'Enter' || code === 'Space') && t !== dialog && t.matches('button:enabled')) t.click(); // a synthetic key presses nothing by itself
  },
  wire(dialog) {
    dialog.addEventListener('mousedown', e => { if (e.target.closest('[data-dk]')) e.preventDefault(); });
    dialog.addEventListener('click', e => { const h = e.target.closest('[data-dk]'); if (h && dialog.contains(h)) { AU.init(); DLG.press(dialog, h.dataset.dk); } });
  },
  grid(dialog, items, e) {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d || !items.length) return false;
    const cur = document.activeElement;
    if (!items.includes(cur)) { items[0].focus(); items[0].scrollIntoView({ block: 'nearest' }); return true; }
    const a = cur.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2;
    let best = null, bs = Infinity;
    for (const el of items) {
      if (el === cur) continue;
      const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const along = d[0] ? (x - ax) * d[0] : (y - ay) * d[1], across = d[0] ? Math.abs(y - ay) : Math.abs(x - ax);
      if (along <= 2) continue;
      const s = along + across * 2.5;
      if (s < bs) { bs = s; best = el; }
    }
    if (!best) return false; // an edge: the pad moves on to the dialog's other buttons (menuPad)
    best.focus(); best.scrollIntoView({ block: 'nearest' });
    return true;
  }
};
const DLG_GLYPH = {
  ops: '<path d="M12 2l3 3h-2v4.1A5 5 0 0 1 16.9 13H21v-2l3 3-3 3v-2h-4.1A5 5 0 0 1 13 18.9V21h2l-3 3-3-3h2v-2.1A5 5 0 0 1 7.1 15H3v2l-3-3 3-3v2h4.1A5 5 0 0 1 11 9.1V5H9zm0 9a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/>'
};
/* a ?view= / ?canvas2d / ?webgl in the address beats the stored setting: once the player picks one in Settings, it goes */
function dropParams(...names) {
  const u = new URL(location.href), had = names.filter(n => u.searchParams.has(n));
  if (!had.length) return false;
  for (const n of had) u.searchParams.delete(n);
  try { history.replaceState(null, '', u); } catch (e) { return false; }
  return true;
}
/* One poll drives the pad in menus and in play, only while a controller is connected. */
let controllerPoll;
function watchGraphicsPad() {
  if (controllerPoll) return;
  let previous = '';
  controllerPoll = setInterval(() => {
    let pad;
    try { pad = Array.from(navigator.getGamepads()).find(Boolean); }
    catch { /* gamepad access blocked in an embedded page */ }
    if (!pad) { padReleased(); PAD_INPUT.last = 0; useDevice(false); clearInterval(controllerPoll); controllerPoll = null; return; }
    const held = n => pad.buttons[n]?.pressed;
    const key = held(9) ? 'Start' : held(1) ? 'Escape' : held(0) ? 'Enter'
      : held(12) || pad.axes[1] < -0.6 ? 'ArrowUp' : held(13) || pad.axes[1] > 0.6 ? 'ArrowDown'
      : held(14) || pad.axes[0] < -0.6 ? 'ArrowLeft' : held(15) || pad.axes[0] > 0.6 ? 'ArrowRight'
      : held(4) ? 'LB' : held(5) ? 'RB' : held(6) ? 'LT' : held(7) ? 'RT' : held(3) ? 'Y' : held(2) ? 'X' : ''; // bumpers, triggers, Y and X drive the ship terminal (TERM.pad)
    const changed = previous !== key;
    previous = key;
    if (controlPad(pad, held)) return;
    if (!changed || !key) return;
    menuPad(key);
  }, 16);
}
addEventListener('gamepadconnected', watchGraphicsPad);
