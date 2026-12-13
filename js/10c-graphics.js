/* Shared briefing / pause controls. Resolve settings once per change. */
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
      if (now < due - 0.5) { requestAnimationFrame(nextFrame); return; }
      due = (now - due >= interval ? now : due) + interval;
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
  ['terrain', 'Terrain distance', ['Near', 'Normal', 'Far']]
];

function openGraphics() {
  const old = $('graphics');
  if (old?.open) return;
  old?.remove();
  const dialog = document.createElement('dialog');
  dialog.id = 'graphics';
  dialog.setAttribute('aria-labelledby', 'graphicsTitle');
  dialog.innerHTML = '<h2 id="graphicsTitle">Graphics</h2><div class="gfx-purpose">Adjust detail and frame rate</div>' +
    GRAPHICS_ROWS.map(([key, label, options]) => {
      const control = Array.isArray(options)
        ? '<select>' + options.map(v => '<option' + (v === 'Custom' ? ' disabled' : '') + '>' + v + '</option>').join('') + '</select>'
        : '<input type="range" min="' + options + '" max="100" step="5"><output></output>';
      return '<label><span>' + label + '</span>' + control + '</label>';
    }).join('') +
    '<footer><button class="big alt">Reset graphics</button><button class="big">Back</button></footer>';
  document.body.append(dialog);
  const controls = [...dialog.querySelectorAll('select,input,button')];
  const [reset, back] = controls.slice(-2);
  function refresh() {
    GRAPHICS_ROWS.forEach(([key], i) => {
      const el = controls[i];
      el.id = 'graphics-' + key;
      el.value = key in SAVE.acc ? Math.round(SAVE.acc[key] * 100) : SAVE.graphics[key];
      if (el.type === 'range') el.nextElementSibling.textContent = el.value + '%';
    });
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
      SAVE.graphics.preset = 'Custom';
      if (key in SAVE.acc) SAVE.acc[key] = +el.value / 100;
      else SAVE.graphics[key] = key === 'scale' ? +el.value : el.value;
      commit();
    };
  });
  reset.onclick = () => preset('Auto');
  back.onclick = () => dialog.close();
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
  const list = [...dialog.querySelectorAll('select,input,button')];
  const el = document.activeElement, i = list.indexOf(el);
  const dir = code === 'ArrowUp' || code === 'ArrowLeft' ? -1 : 1;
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
    if (!pad) { clearInterval(controllerPoll); controllerPoll = null; return; }
    const held = n => pad.buttons[n]?.pressed;
    const key = held(9) ? 'Start' : held(1) ? 'Escape' : held(0) ? 'Enter'
      : held(12) || pad.axes[1] < -0.6 ? 'ArrowUp' : held(13) || pad.axes[1] > 0.6 ? 'ArrowDown'
      : held(14) || pad.axes[0] < -0.6 ? 'ArrowLeft' : held(15) || pad.axes[0] > 0.6 ? 'ArrowRight' : '';
    const changed = previous !== key;
    previous = key;
    if (!changed || !key || document.hidden || paintingWorld) return;
    if ($('guide')?.open) {
      // Consume the same button edge once, even when closing over Pause.
      if (key === 'Start') $('guideSkip').click();
      else if (key === 'Escape' || key === 'ArrowLeft') $('guideBack').click();
      else if (key === 'Enter' || key === 'ArrowRight') $('guideNext').click();
    } else if ($('graphics')?.open) {
      if (key === 'Enter') {
        if (document.activeElement.tagName === 'BUTTON') document.activeElement.click();
        else graphicsKey('ArrowRight');
      } else graphicsKey(key === 'Start' ? 'Escape' : key);
    } else if (G.state === 'play' && key === 'Start') pauseGame();
    else if (G.state === 'pause' && (key === 'Escape' || key === 'Start')) resumeGame();
    else if (G.state === 'pause' || (G.state === 'menu' && document.querySelector('.br-tabs'))) {
      if (G.state === 'menu' && G.briefTab !== 'settings') {
        if (key === 'Escape') return;
        setBriefTab('settings');
        $('graphicsBtn').focus();
      } else if (key === 'Enter') $('graphicsBtn').click();
      else if (key === 'Escape') setBriefTab('mission');
      else $('graphicsBtn').focus();
    }
  }, 50);
}
addEventListener('gamepadconnected', watchGraphicsPad);
