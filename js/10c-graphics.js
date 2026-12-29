/* Shared briefing / pause controls. Resolve settings once per change. */
const particlePool = PARTS.slice(), decalPool = DECALS.slice();
function resizePool(active, pool, count, field) {
  while (active.length > count) active.pop()[field] = 0;
  while (active.length < count) active.push(pool[active.length]);
}

let nextFrame, fpsTimer, activeCap, countingFPS, rendererWant = RENDERER, viewWant = V25.on ? '25d' : 'top';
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

const GRAPHICS_ROWS = [
  ['preset', 'Quality preset', [...Object.keys(GRAPHICS_PRESETS), 'Custom']],
  ['lighting', 'Lighting', ['Off', 'Low', 'High']],
  ['shadows', 'Shadows & glow', ['Off', 'On']],
  ['particles', 'Particles & decals', ['Low', 'Medium', 'High']],
  ['weather', 'Weather', ['Off', 'Reduced', 'Full']],
  ['scale', 'Render scale', 50],
  ['cap', 'Frame rate', ['30', '60', 'Unlimited']],
  ['fps', 'Show FPS', ['Off', 'On']],
  ['shake', 'Screen shake', 0],
  ['flash', 'Bloom & flash', 0],
  ['terrain', 'Terrain distance', ['Near', 'Normal', 'Far']],
  ['view', 'View', ['2.5D', 'Top-down']], // kept per device (localStorage['liberty.camera']), applied on reload: see V25 in 01b-view25d.js
  ['renderer', 'Renderer', ['GPU', 'Compatibility']] // kept per device (localStorage), not in the save: see RENDERER in 09-render.js
];

/* Dialog chrome shared by How to play, Operations, Graphics and Controls (dialogs.css):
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
  access: '<path d="M12 5c5 0 9 4 10.5 7-1.5 3-5.5 7-10.5 7S3 15 1.5 12C3 9 7 5 12 5zm0 2.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zm0 2.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/>',
  graphics: '<path d="M2 4h20v13H2zm2 2v9h16V6zM9 19h6v2H9z"/><path d="M6 13l3.5-4 2.5 3 2-2 4 3z"/>',
  controls: '<path d="M2 7h20v11H2zm2 2v7h16V9zm1 1h2v2H5zm3 0h2v2H8zm3 0h2v2h-2zm3 0h2v2h-2zm3 0h2v2h-2zM6 13h12v2H6z"/>',
  ops: '<path d="M12 2l3 3h-2v4.1A5 5 0 0 1 16.9 13H21v-2l3 3-3 3v-2h-4.1A5 5 0 0 1 13 18.9V21h2l-3 3-3-3h2v-2.1A5 5 0 0 1 7.1 15H3v2l-3-3 3-3v2h4.1A5 5 0 0 1 11 9.1V5H9zm0 9a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"/>'
};
const GFX_GROUPS = [['Image', 0, 6], ['Performance & comfort', 6, 13]];

/* a ?view= / ?canvas2d / ?webgl in the address beats the stored setting: once the player picks one here, it goes */
function dropParams(...names) {
  const u = new URL(location.href), had = names.filter(n => u.searchParams.has(n));
  if (!had.length) return false;
  for (const n of had) u.searchParams.delete(n);
  try { history.replaceState(null, '', u); } catch (e) { return false; }
  return true;
}
function openGraphics() {
  const old = $('graphics');
  if (old?.open) return;
  old?.remove();
  const dialog = document.createElement('dialog');
  dialog.id = 'graphics';
  dialog.className = 't-dlg t-brk dlg-gfx';
  dialog.setAttribute('aria-labelledby', 'graphicsTitle');
  const row = ([key, label, options], i) => {
    const control = Array.isArray(options)
      ? '<select>' + options.map(v => '<option' + (v === 'Custom' ? ' disabled' : '') + '>' + v + '</option>').join('') + '</select>'
      : '<span class="gfx-rng"><input type="range" min="' + options + '" max="100" step="5"><output></output></span>';
    return '<label class="gfx-row" data-gfx="' + key + '"><i class="gfx-n">' + String(i + 1).padStart(2, '0') + '</i><span class="gfx-k">' + label + '</span>' + control + '</label>';
  };
  dialog.innerHTML = DLG.head({ id: 'graphicsTitle', title: 'Graphics', sub: 'Display · detail and frame rate', glyph: DLG_GLYPH.graphics, close: 'Back', closeAria: 'Back' }) +
    '<div class="dlg-body"><div class="gfx-cols">' + GFX_GROUPS.map(([name, a, b]) =>
      '<section>' + (typeof TERM !== 'undefined' ? TERM.div(name, String(a + 1).padStart(2, '0') + '–' + String(b).padStart(2, '0')) : '<h3>' + name + '</h3>') +
      GRAPHICS_ROWS.slice(a, b).map((r, j) => row(r, a + j)).join('') + '</section>').join('') + '</div></div>' +
    DLG.foot(DLG.hint(['ArrowUp', 'ArrowDown'], 'Select', 'ArrowDown') + DLG.hint(['ArrowLeft', 'ArrowRight'], 'Adjust', 'ArrowRight'),
      '<button class="t-btn slate">Reset graphics</button><button class="t-btn amber">Done</button>');
  document.body.append(dialog);
  const controls = [...dialog.querySelectorAll('.gfx-row select, .gfx-row input')];
  const [reset, back] = dialog.querySelectorAll('.dlg-acts button');
  function refresh() {
    GRAPHICS_ROWS.forEach(([key], i) => {
      const el = controls[i];
      el.id = 'graphics-' + key;
      if (key === 'view') { // 2.5D camera (01b-view25d.js, docs/25d.md); a change needs a reload
        el.value = viewWant === '25d' ? '2.5D' : 'Top-down';
        el.closest('.gfx-row').querySelector('.gfx-k').textContent = viewWant !== (V25.on ? '25d' : 'top') ? 'View · after restart' : 'View';
        el.closest('.gfx-row').title = '2.5D looks at the ground from an angle. Top-down is the classic camera, straight from above, and is lighter on slow computers.';
        return;
      }
      if (key === 'renderer') { // GPU = WebGL (08z-gl.js); Compatibility = the browser's 2D canvas. A change needs a reload.
        el.value = rendererWant === 'canvas' || (!GPU && rendererWant === RENDERER) ? 'Compatibility' : 'GPU';
        const row = el.closest('.gfx-row'), none = !GPU && RENDERER !== 'canvas' && !/[?&]canvas2d\b/.test(location.search);
        row.querySelector('.gfx-k').textContent = rendererWant !== RENDERER ? 'Renderer · after restart' : 'Renderer';
        el.disabled = none; row.title = none ? 'This browser has no hardware WebGL2, so the game uses the Compatibility renderer.' : 'GPU draws the game with WebGL. Compatibility uses the browser\'s 2D canvas: slower, for graphics drivers that misbehave.';
        return;
      }
      el.value = key in SAVE.acc ? Math.round(SAVE.acc[key] * 100) : SAVE.graphics[key];
      if (el.type === 'range') {
        el.nextElementSibling.textContent = String(el.value).padStart(3, ' ') + '%';
        el.style.setProperty('--v', (el.value - el.min) / (el.max - el.min) * 100 + '%');
      }
    });
    dialog.querySelector('[data-gfx="preset"]').classList.toggle('custom', SAVE.graphics.preset === 'Custom');
    for (const b of document.querySelectorAll('[data-acc="shake"] button,[data-acc="flash"] button'))
      b.classList.toggle('on', SAVE.acc[b.parentNode.dataset.acc] === +b.dataset.v);
  }
  function commit() { applyGraphics(); saveGame(); refresh(); }
  function preset(name) {
    SAVE.graphics = graphicsPreset(name);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    SAVE.acc.shake = SAVE.acc.flash = reduced || name === 'Low' ? 0.5 : 1;
    commit();
  }
  GRAPHICS_ROWS.forEach(([key], i) => {
    const el = controls[i];
    el.oninput = () => {
      if (key === 'preset') return preset(el.value);
      if (key === 'view') { // like the renderer: reload at once from the ship, at the next launch from a mission
        viewWant = el.value === 'Top-down' ? 'top' : '25d';
        try { localStorage.setItem('liberty.camera', viewWant); } catch (e) { /* private mode */ }
        dropParams('view');
        const mid = G.world && (G.state === 'play' || G.state === 'pause');
        if (viewWant !== (V25.on ? '25d' : 'top') && !mid) { saveGame(); location.reload(); return; }
        return refresh();
      }
      if (key === 'renderer') { // takes effect on a reload: at once from the ship, at the next launch from a mission
        rendererWant = el.value === 'GPU' ? 'gpu' : 'canvas';
        try { localStorage.setItem('liberty.renderer', rendererWant); } catch (e) { /* private mode: nothing to keep */ }
        const forced = dropParams('canvas2d', 'webgl'), mid = G.world && (G.state === 'play' || G.state === 'pause');
        if ((forced || rendererWant !== RENDERER) && !mid) { saveGame(); location.reload(); return; }
        return refresh();
      }
      SAVE.graphics.preset = 'Custom';
      if (key in SAVE.acc) SAVE.acc[key] = +el.value / 100;
      else SAVE.graphics[key] = key === 'scale' ? +el.value : el.value;
      commit();
    };
  });
  reset.onclick = () => preset('Auto');
  back.onclick = () => dialog.close();
  dialog.querySelector('.dlg-x').onclick = () => dialog.close();
  DLG.wire(dialog);
  dialog.onclose = () => dialog.remove();
  refresh();
  dialog.showModal();
  controls[0].focus();
}

/* A native modal keeps focus inside Graphics. D-pad and arrows share one path.
   Poll only while a controller is connected, independently of the draw loop. */
function graphicsKey(code) {
  const dialog = $('graphics');
  if (!dialog?.open) return false;
  if (code === 'Escape') { dialog.close(); return true; }
  const list = [...dialog.querySelectorAll('.gfx-row select, .gfx-row input, .dlg-acts button')];
  const el = document.activeElement, i = list.indexOf(el);
  const dir = code === 'ArrowUp' || code === 'ArrowLeft' ? -1 : 1;
  if (i < 0 && (code === 'ArrowLeft' || code === 'ArrowRight') && el?.tagName !== 'BUTTON') { list[0].focus(); return true; } // focus on the dialog itself
  if (code === 'ArrowUp' || code === 'ArrowDown') {
    list[(i + dir + list.length) % list.length].focus();
  } else if (code === 'ArrowLeft' || code === 'ArrowRight') {
    if (el.tagName === 'BUTTON') list.at(i === list.length - 1 ? -2 : -1).focus();
    else {
      if (el.tagName === 'SELECT') {
        const count = el.options.length - Number(el.lastElementChild.disabled);
        el.selectedIndex = (el.selectedIndex === count && dir > 0) ? 0 : (el.selectedIndex + dir + count) % count;
      } else if (dir > 0) el.stepUp();
      else el.stepDown();
      el.dispatchEvent(new Event('input'));
    }
  } else return false;
  return true;
}
addEventListener('keydown', e => {
  if (!$('graphics')?.open) return;
  e.stopImmediatePropagation();
  if (graphicsKey(e.code) || /^Digit/.test(e.code)) e.preventDefault();
}, true);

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
    if ($('guide')?.open) {
      // Consume the same button edge once, even when closing over Pause.
      if (key === 'Start') { $('guideSkip').click(); if (G.state === 'pause') $('graphicsBtn')?.focus(); }
      else if (key === 'Escape' || key === 'ArrowLeft') $('guideBack').click();
      else if (key === 'Enter' || key === 'ArrowRight') $('guideNext').click();
    } else if ($('graphics')?.open) {
      if (key === 'Enter') {
        if (document.activeElement.tagName === 'BUTTON') document.activeElement.click();
        else graphicsKey('ArrowRight');
      } else graphicsKey(key === 'Start' ? 'Escape' : key);
    } else menuPad(key);
  }, 16);

}
addEventListener('gamepadconnected', watchGraphicsPad);
