/* Shared keyboard, pointer and pad actions. Physical inputs are tracked independently
   so releasing one equivalent button never drops a second, still-held input. */
const BIND = { down: new Map(), physical: new Map(), waiting: null, swap: null, pad: false, layout: null };
const PHYSICAL_LABEL = {
  ShiftLeft:'Shift', AltLeft:'Alt', ControlLeft:'Ctrl', Mouse0:'LMB', Mouse1:'MMB', Mouse2:'RMB',
  Mouse3:'M4', Mouse4:'M5', Minus:'−', Equal:'=', Backquote:'`', BracketLeft:'[', BracketRight:']',
  Backslash:'\\', IntlBackslash:'Intl', Semicolon:';', Quote:'’', Comma:',', Period:'.', Slash:'/'
};
const PAD_LABEL = {
  KeyW:'LS ↑', KeyA:'LS ←', KeyS:'LS ↓', KeyD:'LS →', ShiftLeft:'LS', AltLeft:'↓', KeyC:'B', KeyE:'A',
  Mouse0:'RT', Mouse2:'LT', KeyR:'X', KeyQ:'Y', Digit1:'Y', Digit2:'Y', Digit3:'←', KeyV:'RS', KeyG:'RB',
  KeyF:'↑', KeyX:'→', KeyZ:'View + RB', Space:'LB', Tab:'View', Enter:'A', Escape:'Menu'
};
function physicalLabel(code) {
  const letter = BIND.layout?.get(code);
  // Only interpolate plain letter names in markup. Layout names can include punctuation.
  if (/^Key[A-Z]$/.test(code) && letter && /^\p{L}$/u.test(letter)) return letter.toUpperCase();
  return PHYSICAL_LABEL[code] || code.replace(/^(Key|Digit)/,'').replace('Numpad', 'Num ');
}
function controlLabel(action) {
  if (BIND.pad && PAD_LABEL[action]) return PAD_LABEL[action];
  return physicalLabel(SAVE.controls.bind[action] || action);
}
function usePrompt() { return '[' + controlLabel('KeyE') + ']'; }
function promptText(s) {
  if (!s || typeof s !== 'string') return s;
  const action = { Alt:'AltLeft', Shift:'ShiftLeft', Ctrl:'ControlLeft', Tab:'Tab', Space:'Space', Esc:'Escape', Enter:'Enter',
    Click:'Mouse0', click:'Mouse0', LMB:'Mouse0', RMB:'Mouse2', Mouse:'Mouse', MMB:'Mouse1' };
  const label = x => {
    if (x === 'WASD') return BIND.pad ? 'Left stick' : ['KeyW','KeyA','KeyS','KeyD'].map(controlLabel).join(' ');
    if (x === 'Arrows' && BIND.pad) return 'D-pad';
    if (x === 'Mouse') return BIND.pad ? 'Right stick' : x;
    if (x === 'Esc' && !BIND.pad) return x;
    const a = action[x] || (/^[A-Z]$/.test(x) ? 'Key'+x : /^[1-3]$/.test(x) ? 'Digit'+x : null);
    return a ? controlLabel(a) : x;
  };
  if (SAVE.controls.sprint) s = s.replace('hold <kbd>Shift', 'tap <kbd>Shift');
  if (SAVE.controls.sneak) s = s.replace('Hold <b>Alt', 'Tap <b>Alt');
  if (SAVE.acc.sticky) s = s.replace('hold <kbd>Space', 'tap <kbd>Space');
  if (BIND.pad) s = s.replace('the mouse', 'the right stick').replace('Mouse Aim','Right stick Aim').replace('arrow code','D-pad code');
  return s.replace(/<(kbd|b)>([a-zA-Z0-9]+)<\/\1>|\b(WASD|RMB|LMB|Shift|Click(?= to (?:throw|shoot)| Shoot)|click(?= to (?:throw|shoot))|V(?= to melee)|E(?=\b(?: to| at| out|:|,| drops|<|$|\])))(?!\w)/g,
    (m, tag, key, plain) => tag ? '<'+tag+'>'+(tag === 'b' && /^\d+$/.test(key) ? key : label(key))+'</'+tag+'>' : label(plain));
}
function applyControls() {
  clearKeys();
  BIND.physical.clear();
  const c = SAVE.controls;
  for (const a of CONTROL_ACTIONS) BIND.physical.set(c.bind[a], a);
  const el = $('hud');
  el.style.setProperty('--hud-scale', c.hud / 100);
  el.style.setProperty('--mini-scale', c.map / 100);
  for (const k of ['compass','barks','streak','orders','icons']) el.classList.toggle('hide-'+k, !c[k]);
  HUD.invalidate();
}
if (navigator.keyboard?.getLayoutMap) navigator.keyboard.getLayoutMap().then(map => { BIND.layout = map; HUD.invalidate(); }).catch(() => {});
function physicalCode(code) { return code.replace(/^(Shift|Control|Alt)Right$/, '$1Left'); }
function useDevice(pad) {
  if (BIND.pad === pad) return;
  BIND.pad = pad;
  HUD.invalidate();
  refreshControlsHelp();
}
function refreshControlsHelp() {
  for (const ctl of document.querySelectorAll('#screen .ctrls')) ctl.outerHTML = controlsHtml();
  for (const key of document.querySelectorAll('#screen [data-binding]')) key.textContent = controlLabel(key.dataset.binding);
}
function quickCall(slot) {
  if (!SAVE.controls.quick || !CM.open) return false;
  const c = G.active.filter(callinVisible)[slot];
  if (!c) { msg('No stratagem in that slot'); return true; }
  CM.input = '';
  for (const d of c.code) menuArrow(d, 'ArrowUp');
  return true;
}
function pressAction(src, action, ev) {
  if (!action || BIND.down.has(src)) return;
  if (G.state !== 'play') {
    if (action === 'Escape' && G.state === 'pause') input.onDown(action, ev);
    return;
  }
  if (action === 'Mouse1') action = 'KeyV';
  if (action === 'ControlLeft') action = 'KeyC';
  const hold = [...BIND.down.values()].includes(action);
  BIND.down.set(src, action);
  if (hold) return;
  const c = SAVE.controls, p = G.player;
  const toggle = action === 'ShiftLeft' && c.sprint && !p.car || action === 'AltLeft' && c.sneak;
  keys[action] = toggle ? !keys[action] : true;
  if (action === 'ShiftLeft' && c.sneak && keys[action]) keys.AltLeft = false;
  if (action === 'AltLeft' && c.sprint && keys[action]) keys.ShiftLeft = false;
  if (action === 'Mouse0') {
    if (G.termPanel || CM.open) { mouse.consumed = true; return; }
    const ready = !!CM.ready;
    if (ready) throwBeacon();
    mouse.down = true; mouse.consumed = ready; if (!ready) gunPress(); // 04n-gun: remembers a quick click
  } else if (action === 'Mouse2') {
    if (thrCancel()) { /* puts the grenade away (04n-throw) */ }
    else if (CM.ready) cancelReady();
    else if (CM.open) closeMenu();
    else if (p.mech) mouse.rdown = true;
    else if (!p.car && !p.emp && !G.termPanel) mouse.focus = c.focus ? !mouse.focus : true;
  } else input.onDown(action, ev);
}
function releaseAction(src, ev) {
  const action = BIND.down.get(src);
  if (!action) return;
  BIND.down.delete(src);
  if ([...BIND.down.values()].includes(action)) return;
  const c = SAVE.controls;
  if (CM.mute) delete CM.mute[action];
  if (!(action === 'ShiftLeft' && c.sprint && !G.player?.car || action === 'AltLeft' && c.sneak)) keys[action] = false;
  if (action === 'Mouse0') { mouse.down = false; mouse.consumed = false; }
  if (action === 'Mouse2') { mouse.rdown = false; if (!c.focus) mouse.focus = false; }
  if (input.onUp) input.onUp(action, ev);
}
function installControls() {
  applyControls();
  addEventListener('keydown', e => {
    if (e.metaKey || e.altKey && e.code === 'Tab') { clearKeys(); return; } // allow OS switching
    useDevice(false);
    if (G.state !== 'play' && !(G.state === 'pause' && e.code === 'Escape')) return;
    if (e.target?.closest?.('dialog[open]')) return;
    const code = physicalCode(e.code);
    const action = /^(?:Arrow(?:Up|Down|Left|Right)|Enter|Escape)$/.test(code) ? code : BIND.physical.get(code);
    if (action || e.ctrlKey || code === 'Tab' || code === 'Space') e.preventDefault();
    if (e.repeat) return;
    if (/^Digit\d$/.test(code) && quickCall((+code[5] + 9) % 10)) return;
    pressAction(e.code, action, e);
  });
  addEventListener('keyup', e => releaseAction(e.code, e));
  addEventListener('pointerdown', () => useDevice(false), true);
  cv.addEventListener('mousedown', e => {
    if (G.state !== 'play') return;
    e.preventDefault(); useDevice(false);
    mouse.sx = e.clientX; mouse.sy = e.clientY;
    const code = 'Mouse' + e.button;
    pressAction(code, BIND.physical.get(code), e);
  });
  addEventListener('mouseup', e => releaseAction('Mouse'+e.button, e));
  cv.addEventListener('auxclick', e => e.preventDefault());
  addEventListener('pointercancel', clearKeys);
  if (navigator.getGamepads) watchGraphicsPad();
}

/* A native modal keeps the keyboard inside the control editor. Changes save immediately. */
const BIND_GROUPS = [
  ['Movement', ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'AltLeft', 'KeyC', 'ControlLeft']],
  ['Combat', ['Mouse0', 'Mouse2', 'KeyR', 'KeyQ', 'Digit1', 'Digit2', 'Digit3', 'KeyV', 'Mouse1', 'KeyG', 'KeyF']],
  ['Field', ['KeyE', 'KeyX', 'KeyZ', 'Space', 'Tab', 'KeyM']]
];
const CONTROL_PAGES = [['bindings', 'Bindings'], ['assist', 'HUD & input'], ['pad', 'Gamepad']];
function openControls() {
  if ($('controlDesk')?.open) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'controlDesk'; dialog.className = 't-dlg t-brk dlg-ctl'; dialog.setAttribute('aria-labelledby','controlTitle');
  dialog.innerHTML = DLG.head({ id: 'controlTitle', title: 'Controls & HUD', sub: 'Input configuration · saves automatically', glyph: DLG_GLYPH.controls, close: 'Done', closeId: 'controlsClose', closeAria: 'Done' })+
    '<nav class="t-tabs dlg-tabs" aria-label="Pages">'+DLG.kc('Q',' data-dk="KeyQ" title="Previous page"')+CONTROL_PAGES.map(([id,name],i)=>'<button class="t-tab" data-page="'+id+'">'+name+'<i class="t-tabn">'+(i+1)+'</i></button>').join('')+DLG.kc('E',' data-dk="KeyE" title="Next page"')+'</nav>'+
    '<div id="controlPage" class="dlg-body"></div><div class="ctl-status"><span role="status" id="controlNote"></span></div>'+
    DLG.foot('', '<button id="controlSwap" class="t-btn amber" hidden>Swap</button><button id="controlReset" class="t-btn slate">Defaults</button>');
  document.body.appendChild(dialog);
  const pane = $('controlPage'), note = $('controlNote'), swap = $('controlSwap'), keysEl = dialog.querySelector('.dlg-keys');
  let tab = 'bindings';
  function hints() {
    const listen = BIND.waiting || BIND.swap;
    keysEl.innerHTML = listen ? DLG.hint('Escape', 'Cancel', 'Escape') + (BIND.swap ? DLG.hint('Enter', 'Swap', 'Enter') : '') :
      DLG.hint(['Q', 'E'], 'Page', 'KeyE') + (tab === 'bindings' ? DLG.hint(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], 'Move', 'ArrowDown') + DLG.hint('Enter', 'Rebind', 'Enter') :
        tab === 'assist' ? DLG.hint('Tab', 'Next setting') + DLG.hint(['ArrowUp', 'ArrowDown'], 'Change') : '');
    dialog.classList.toggle('listen', !!BIND.waiting);
  }
  function cancel() {
    BIND.waiting = BIND.swap = null; swap.hidden = true;
    pane.querySelector('.waiting')?.classList.remove('waiting');
    note.textContent = tab === 'bindings' ? 'Select a binding, then press a key or mouse button. Esc cancels.' : 'Changes save automatically.';
    hints();
  }
  function row(key, name, opts) {
    const selected = SAVE.controls[key];
    return '<label class="ctl-row"><span>'+name+'</span><select data-pref="'+key+'">'+opts.map(([v,n])=>'<option value="'+v+'"'+(v===selected?' selected':'')+'>'+n+'</option>').join('')+'</select></label>';
  }
  const div = (name, right) => typeof TERM !== 'undefined' ? TERM.div(name, right) : '<h3>'+name+'</h3>';
  const note2 = text => '<p class="ctl-tip">'+text+'</p>';
  function render() {
    cancel();
    for (const button of dialog.querySelectorAll('[data-page]')) { const on = button.dataset.page === tab; button.setAttribute('aria-pressed', on); button.classList.toggle('on', on); }
    $('controlReset').hidden = tab === 'pad';
    const mode = [[false,'Hold'],[true,'Toggle']], yes = [[true,'Show'],[false,'Hide']], size = CONTROL_SCALES.map(v=>[v, v+'%']);
    if (tab === 'bindings') {
      const seen = new Set(BIND_GROUPS.flatMap(g => g[1])), groups = BIND_GROUPS.map(([g, l]) => [g, l.filter(a => CONTROL_ACTIONS.includes(a))]);
      groups[groups.length - 1][1].push(...CONTROL_ACTIONS.filter(a => !seen.has(a)));
      pane.innerHTML = '<div class="bind-grid">'+groups.map(([g, list]) => '<section>'+div(g, String(list.length).padStart(2, '0'))+
        list.map(a=>'<button class="bind-row" data-action="'+a+'"><span>'+CONTROL_NAMES[a]+'</span><em>Press a key</em><kbd class="kc">'+physicalLabel(SAVE.controls.bind[a])+'</kbd></button>').join('')+'</section>').join('')+'</div>'+
        note2('Arrow keys also move and enter codes. Esc cancels or pauses. Enter advances lessons. Shift + Tab opens the map with default bindings. Alt + Tab switches apps.');
    } else if (tab === 'assist') {
      pane.innerHTML = '<div class="bind-grid two"><section>'+div('Input & effects')+row('sprint','Sprint',mode)+row('sneak','Sneak',mode)+row('focus','Focus aim',mode)+row('assist','Gamepad aim assist',[[true,'On'],[false,'Off']])+
        row('quick','Stratagem input',[[false,'Codes'],[true,'Codes + digits']])+row('blast','Explosion light',[[1,'Full'],[0.6,'Reduced'],[0.3,'Low']])+row('alerts','Threat captions',yes)+'</section>'+
        '<section>'+div('HUD elements')+row('hud','HUD size',size)+row('map','Minimap size',size)+row('compass','Compass',yes)+
        row('icons','Idle stratagems',yes)+row('orders','Major order',yes)+row('barks','Dialogue',yes)+row('streak','Kill streak',yes)+'</section></div>'+
        note2('Focus steadies your gun and looks further ahead, but you walk slower. In Codes + digits, open stratagems and press a numbered slot, then aim and throw as usual. Flash and shake settings are also available in Graphics.');
    } else {
      const pad = [
        ['Move / steer','Left stick'],['Aim / throw range','Right stick'],['Interact / continue','A'],['Dive / cancel','B'],['Reload','X'],['Swap','Y'],
        ['Fire / throw','RT'],['Focus / rockets','LT'],['Stratagems','LB + D-pad'],['Grenade','RB'],['Sprint / drift','Press LS'],['Melee','Press RS'],
        ['Stim / sneak','D-pad ↑ / ↓'],['Sidearm / pack','D-pad ← / →'],['Map / ping','View / View + RB'],['Pause / resume','Menu']
      ].map(([name,key])=>'<div class="bind-row ro"><span>'+name+'</span><kbd class="kc">'+key+'</kbd></div>');
      pane.innerHTML = '<div class="bind-grid two pad-help"><section>'+div('Movement & combat')+pad.slice(0, 8).join('')+'</section><section>'+div('Kit & menus')+pad.slice(8).join('')+'</section></div>'+
        note2('Standard gamepad layout. Use the D-pad for terminal codes. In menus, move with the D-pad, adjust with left/right and select with A. Hold A on Deploy. B goes back.');
    }
  }
  function page(dir) {
    const i = CONTROL_PAGES.findIndex(p => p[0] === tab);
    tab = CONTROL_PAGES[(i + dir + CONTROL_PAGES.length) % CONTROL_PAGES.length][0]; render(); pane.scrollTop = 0;
    dialog.querySelector('[data-page="'+tab+'"]').focus();
    AU.init(); AU.play('beep', 1);
  }
  function commit(a, code, other) {
    const bind = SAVE.controls.bind;
    if (other) bind[other] = bind[a];
    bind[a] = code;
    applyControls(); saveGame(); render();
    pane.querySelector('[data-action="'+a+'"]').focus();
    note.textContent = CONTROL_NAMES[a]+' · '+physicalLabel(code)+(other?' · swapped with '+CONTROL_NAMES[other]:'');
  }
  function capture(code) {
    const a = BIND.waiting;
    code = physicalCode(code);
    if (!VALID_BINDING.test(code)) { note.textContent = 'Reserved input. Choose a letter, number, modifier, punctuation or mouse button.'; return; }
    const other = BIND.physical.get(code);
    if (!other || other === a) return commit(a,code);
    cancel(); BIND.swap = { a,code,other }; swap.hidden = false; hints();
    note.textContent = physicalLabel(code)+' already controls '+CONTROL_NAMES[other]+'. Swap with '+CONTROL_NAMES[a]+'?';
    swap.focus();
  }
  dialog.onkeydown = e => {
    e.stopPropagation();
    if (e.code === 'Escape' && (BIND.waiting || BIND.swap)) { e.preventDefault(); cancel(); return; }
    if (BIND.waiting) { e.preventDefault(); if (!e.repeat) capture(e.code); return; }
    if ((e.code === 'KeyQ' || e.code === 'KeyE') && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); if (!e.repeat) page(e.code === 'KeyE' ? 1 : -1); return; }
    if (tab === 'bindings' && !(e.target?.tagName === 'SELECT') && DLG.grid(dialog, [...pane.querySelectorAll('[data-action]')], e)) e.preventDefault();
  };
  dialog.onpointerdown = e => {
    if (BIND.waiting && e.pointerType === 'mouse' && !e.target.closest('[data-dk]')) { e.preventDefault(); e.stopPropagation(); capture('Mouse'+e.button); }
  };
  dialog.oncontextmenu = e => e.preventDefault();
  dialog.onclick = e => {
    const button = e.target.closest('button');
    if (!button) return;
    if (button.dataset.page) { tab = button.dataset.page; render(); pane.scrollTop = 0; }
    if (button.dataset.action) {
      cancel(); BIND.waiting = button.dataset.action; button.classList.add('waiting');
      note.textContent = 'Listening for '+CONTROL_NAMES[BIND.waiting]+' …';
      hints();
    }
  };
  DLG.wire(dialog);
  pane.onchange = e => {
    const key = e.target.dataset.pref;
    if (!key) return;
    SAVE.controls[key] = JSON.parse(e.target.value);
    applyControls(); saveGame();
  };
  swap.onclick = () => { if (BIND.swap) { const {a,code,other} = BIND.swap; commit(a,code,other); } };
  $('controlReset').onclick = () => {
    if (tab === 'bindings') SAVE.controls.bind = readControls().bind;
    else SAVE.controls = { ...readControls(), bind: SAVE.controls.bind };
    applyControls(); saveGame(); render(); note.textContent = 'Defaults restored for this tab.';
  };
  $('controlsClose').onclick = () => dialog.close();
  dialog.onclose = () => {
    cancel(); dialog.remove(); clearKeys();
    refreshControlsHelp();
  };
  render(); dialog.showModal(); $('controlsClose').focus();
}

/* Standard Gamepad API. The existing modal poll is also the sole owner of pad
   edges in play, so pressing B never both closes a dialog and dives. */
const PAD_INPUT = { last: 0, deploy: null };
function padReleased() {
  if (PAD_INPUT.deploy) PAD_INPUT.deploy.dispatchEvent(new Event('pointerup'));
  PAD_INPUT.deploy = null;
  for (const k of BIND.down.keys()) if (k.startsWith('pad')) releaseAction(k);
}
function controlPad(pad, held) {
  let mask = 0;
  for (let i = 0; i < 16; i++) if (held(i)) mask |= 1 << i;
  const x = pad.axes[0] || 0, y = pad.axes[1] || 0;
  if (x < -0.37) mask |= 1 << 16;
  if (x > 0.37) mask |= 1 << 17;
  if (y < -0.37) mask |= 1 << 18;
  if (y > 0.37) mask |= 1 << 19;
  const fresh = mask & ~PAD_INPUT.last;
  PAD_INPUT.last = mask;
  if (document.hidden || !document.hasFocus() || paintingWorld) { padReleased(); return true; }
  if (PAD_INPUT.deploy && !held(0)) padReleased();
  if (fresh) useDevice(true);
  if (G.state !== 'play' || document.querySelector('dialog[open]')) {
    for (const k of BIND.down.keys()) if (k.startsWith('pad')) releaseAction(k);
    return false;
  }
  if (fresh & 512) { pauseGame(); return true; }
  const ax = pad.axes[2] || 0, ay = pad.axes[3] || 0;
  if (aimPad(ax, ay)) { // dead zone, slower across enemies (04n-aim)
    useDevice(true);
    const p = G.player, extent = Math.min(VW, VH) * 0.46;
    mouse.sx = clamp(VW / 2 + (p.x-G.cam.x) * SCALE + AIM_PAD.x * extent, 1, VW-1);
    mouse.sy = clamp(VH / 2 + (w2sy(p.y, v25Z(p) + V25.AIM_Z) - VH / 2) + AIM_PAD.y * extent, 1, VH-1);
    mouse.moved = true;
  }
  for (let i = 0; i < 20; i++) if (!(mask & (1<<i))) releaseAction('pad'+i);
  const panel = G.termPanel || CM.ready || CM.open;
  const layout = [G.tut && TUT_STEPS[G.tut.i]?.info ? 'Enter' : 'KeyE', panel ? 'Escape' : 'KeyC', 'KeyR', 'KeyQ',
    'Space', held(8) ? 'KeyZ' : 'KeyG', 'Mouse2', 'Mouse0', 'Tab', null, 'ShiftLeft', 'KeyV', 'KeyF', 'AltLeft', 'Digit3', 'KeyX',
    'KeyA', 'KeyD', 'KeyW', 'KeyS'];
  for (let i = 0; i < 20; i++) if (fresh & (1<<i)) {
    if (i >= 16 && (G.termPanel || CM.open)) continue; // left stick must never type codes
    const action = i>=12 && i<16 && (CM.open || G.termPanel) ? ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'][i-12] : layout[i];
    pressAction('pad'+i, action);
  }
  return true;
}
function menuPad(key) {
  const modal = document.querySelector('dialog[open]');
  if (!modal && G.state === 'menu' && typeof TERM !== 'undefined' && $('shipTerm') && TERM.pad(key)) return; // tabs, categories, terminals, compare, back, grid moves
  if (key === 'Escape' || key === 'Start') {
    if (modal) { if (modal.id === 'controlDesk' && (BIND.waiting || BIND.swap)) modal.dispatchEvent(new KeyboardEvent('keydown',{code:'Escape'})); else modal.close(); }
    else if (G.state === 'pause') resumeGame();
    else if (G.state === 'menu' && $('shipTerm')) TERM.back();
    else if (G.state === 'over' && showResult.skip) showResult.skip(); // B on the results: finish the count at once
    return;
  }
  if (modal?.classList.contains('t-dlg') && /^(Arrow(Up|Down|Left|Right)|LB|RB)$/.test(key)) { // restyled dialogs: the d-pad moves like their arrow keys, bumpers turn pages
    const code = key === 'LB' ? 'KeyQ' : key === 'RB' ? 'KeyE' : key, f = document.activeElement;
    const e = new KeyboardEvent('keydown', { code, key: code.startsWith('Key') ? code.slice(3).toLowerCase() : code, bubbles: true, cancelable: true });
    (f && f !== modal && modal.contains(f) ? f : modal).dispatchEvent(e);
    if (e.defaultPrevented || key.length === 2) return;
  }
  if (!/^(Arrow(Up|Down|Left|Right)|Enter)$/.test(key)) return; // bumpers, triggers, X and Y only drive the ship terminal
  const scope = modal || $('screen');
  const options = [...scope.querySelectorAll('button,select,summary,input,[tabindex="0"]')].filter(el => el.getClientRects().length && !el.disabled && getComputedStyle(el).visibility !== 'hidden');
  if (!options.length) return;
  const cur = document.activeElement;
  const i = options.indexOf(cur);
  const direction = /Up|Left/.test(key) ? -1 : 1;
  const first = G.state === 'pause' && !modal ? $('graphicsBtn') : !modal && $('playBtn') && !$('playBtn').disabled ? $('playBtn') : options[0];
  if (key === 'Enter') {
    if (i < 0 && !modal && G.state === 'menu' && $('shipTerm')) { // nothing focused in the ship terminal: focus the picked item first; only a focused deploy button deploys
      const items = TERM.navItems(), el = items.find(e => e.classList.contains('on')) || items[0] || options.find(o => o.closest('#tBody')) || first;
      if (items.includes(el)) TERM.focusItem(el); else { el.focus(); el.scrollIntoView({block:'nearest'}); }
      return;
    }
    const el = i < 0 ? first : cur;
    if (el.id === 'playBtn') {
      PAD_INPUT.deploy = el;
      el.dispatchEvent(new Event('pointerdown'));
    } else if (el.tagName !== 'SELECT') el.click();
    return;
  }
  if ((key === 'ArrowLeft' || key === 'ArrowRight') && i >= 0 && (cur.tagName === 'SELECT' || cur.type === 'range')) {
    if (cur.tagName === 'SELECT') cur.selectedIndex = clamp(cur.selectedIndex + direction, 0, cur.options.length-1);
    else direction < 0 ? cur.stepDown() : cur.stepUp();
    cur.dispatchEvent(new Event('input', {bubbles:true})); cur.dispatchEvent(new Event('change', {bubbles:true}));
    return;
  }
  const el = i < 0 ? first : options[(i + direction + options.length) % options.length];
  el.focus(); el.scrollIntoView({block:'nearest'});
}

/* Alerts use the existing HUD value cache. Status labels are evaluated at 10 Hz,
   independently of particle, audio and lighting settings. */
for (const id of ['threatNote', 'conditionNote']) {
  const el = document.createElement('div');
  el.id = id; $('hud').appendChild(el);
}
function statusHud(p, dt) {
  p.noteT = (p.noteT || 0) - dt;
  if (p.noteT > 0 && !p.dead && G.result == null) return;
  p.noteT = 0.1;
  let top = '', state = '';
  if (!p.dead && G.result == null) {
    const threats = [], labels = [];
    if (p.hp < 35) threats.push(p.stims ? 'LOW HP · ' + controlLabel('KeyF') + ' HEAL' : 'LOW HP · NO STIMS');
    if (SAVE.controls.alerts) {
      const a = G.calls?.caller;
      if (a && a.hp > 0 && a.calling > 0) threats.push('CALL ' + a.calling.toFixed(1) + 's');
      if (G.stat.fire > 0 || G.stat.bile > 0 || G.stat.gas > 0) threats.push((G.stat.fire > 0 ? 'FIRE' : G.stat.gas > 0 ? 'GAS' : 'BILE') + ' · MOVE');
      else for (const a of G.aliens) {
        if (a.hp <= 0 || a.stun > 0) continue;
        const dd = d2(a.x,a.y,p.x,p.y);
        if (a.bite > 0 && dd < 70*70) { threats.push('BITE · DODGE'); break; }
        if (a.state === 1 && dd < 450*450 && ['hunter','charger','brute','titan'].includes(a.type)) {
          const h = a.type === 'titan' ? a.beamA : Math.atan2(a.chy || 0, a.chx || 1);
          if (Math.abs(angDiff(h, Math.atan2(p.y-a.y, p.x-a.x))) < 0.42) { threats.push(a.type==='titan'?'BEAM · MOVE':'RUSH · DODGE'); break; }
        }
      }
    }
    if (p.bleed > 0) labels.push('Bleeding ' + Math.ceil(p.bleed) + 's');
    if (p.inj?.arm) labels.push('Arm · aim sway');
    if (p.inj?.leg) labels.push('Leg · slowed');
    if (p.mech) {
      if (p.mech.driveHit) labels.push('Drive damaged');
      if (p.mech.feedHit) labels.push('Feed damaged');
      if (p.mech.hp < p.mech.maxHp * 0.3) threats.unshift('HULL CRITICAL');
    } else if (p.car?.hp < p.car?.maxHp * 0.3) threats.unshift(roverK(p.car).name.toUpperCase() + ' CRITICAL');
    else if (mouse.focus) labels.push('Focus');
    if (p.windDown) labels.push('Recovering stamina');
    top = threats.join('  /  '); state = labels.join('  •  ');
  } else if (G.result === 'lose' && G.failWhy) top = G.failWhy;
  HUD.set('threatNote', 'text', top);
  HUD.set('conditionNote','text',state);
}
function mountedHud(p) {
  const e = p.emp, d = e.d, hp = clamp(e.hp / e.maxHp, 0, 1), cannon = d.kind === 'cannon';
  const ammo = cannon ? e.ammo : Math.round(e.heat * 100);
  const warn = cannon ? e.ammo <= 3 : e.over || e.heat > 0.8;
  HUD.set('slot','text','MOUNT');
  HUD.set('wName','text',d.name.toUpperCase());
  HUD.set('wSil','html','');
  HUD.set('roundTxt','html','<b class="'+(warn ? 'lowa' : '')+'">'+ammo+'</b><small>'+(cannon ? '/'+d.ammo : '% HEAT')+'</small>');
  HUD.set('magPips','html','<span class="rkl">'+(e.over ? 'OVERHEAT' : cannon && e.load > 0 ? 'LOADING' : Math.ceil(e.life)+'s')+'</span>');
  HUD.set('ammoFill','width', (100 * (cannon ? 1-clamp(e.load/d.rate,0,1) : e.heat))+'%');
  HUD.set('ammoBar','cls','w-bar'+(warn?' low':''));
  HUD.set('hpFill','width',(hp*100)+'%'); HUD.set('hpTrail','width','0%'); HUD.set('shFill','width','0%');
  HUD.set('hpNum','text',Math.ceil(e.hp)); HUD.set('wpn','cls','mech'+(hp<0.3?' low':''));
  HUD.set('stFill','width',clamp(p.hp,0,100)+'%');
  HUD.set('nadeTxt','html','<span>GUNNER</span><small>'+Math.ceil(p.hp)+'</small>');
  HUD.set('stimTxt','html','<span>STIM</span><small>'+p.stims+'</small>');
  HUD.set('wAlt','html','<span><kbd>E</kbd>EXIT</span>'); HUD.set('wPack','html','');
}

/* Local clearance. Terrain uses the same contact radii as pushOut. The extra
   passenger checks only run on seat changes, never once per enemy. */
function terrainRoom(x, y, r, except, rover = false) {
  if (G.world.h25 && !G.player.over25 && h25Solid(x, y, r - 1.5)) return false; // 2.5D cliffs, unless he is diving off one (04m)
  for (const b of rocksAt(x,y)) {
    if (rover && !b.gate && !b.dress && b.r <= (rover === true ? 24 : rover)) continue;
    if (d2(x,y,b.x,b.y) < (r + b.r * .95) ** 2) return false;
  }
  for (const e of EMP.list) if (e !== except && e.hp > 0 && empDist2(e,x,y) < (r + (e.d.kind==='wall' ? e.d.th : e.d.r)) ** 2) return false;
  return true;
}
function seatRoom(x,y,from) {
  const w = G.world, r = 12.99;
  if (x < r || y < r || x > w.W-r || y > w.H-r || !terrainRoom(x,y,r,from)) return false;
  for (const q of w.pois || []) if (d2(x,y,q.x,q.y) < (r+POI_DEF[q.k].solid)**2) return false;
  if (w.evac && d2(x,y,w.evac.x,w.evac.y) < (r+46)**2) return false;
  if (w.heart && !w.heart.dead && d2(x,y,w.heart.x,w.heart.y) < (r+w.heart.r)**2) return false;
  for (const c of G.walkers) if (c!==from && c.hp>0 && d2(x,y,c.x,c.y) < (r+WALKER.r)**2) return false;
  for (const c of G.rovers) if (c!==from && !c.dead && d2(x,y,c.x,c.y) < (r+ROVER.r+ROVER.half)**2) return false;
  return true;
}
function reachableSeat(x,y,from) {
  const n = Math.max(1, Math.ceil(Math.hypot(x-from.x,y-from.y)/5));
  for(let i=1; i<=n; i++) if (!seatRoom(lerp(from.x,x,i/n),lerp(from.y,y,i/n),from)) return false;
  return true;
}
function findSeatExit(from, facing, distance, eject) {
  // Search from the preferred door, alternating sides. An emergency pod may
  // vault a barrier. A voluntary exit always needs a continuous path on foot.
  const ranges = !eject ? [distance, distance+7] : from.d ? [distance,distance+7,60,84,112,144,180,240,330] : [112,84,60,42,144,180,240,330];
  for (const r of ranges) {
    for (let i=0; i<24; i++) {
      const a = facing + (i%2 ? 1 : -1) * Math.ceil(i/2) * Math.PI / 12;
      const x = from.x + Math.cos(a)*r, y = from.y + Math.sin(a)*r;
      if (!seatRoom(x,y,from) || !freeSpot(x,y,13) || (!eject && !reachableSeat(x,y,from))) continue;
      const unsafe = f => d2(x,y,f.x,f.y) < (f.r+13)**2;
      if (G.fires.some(unsafe) || G.gas.some(unsafe) || G.puddles.some(unsafe) ||
          G.strikes.some(f => f.t<.75 && unsafe(f)) || G.mines.some(m => d2(x,y,m.x,m.y) < 32**2)) continue;
      return {x,y};
    }
  }
  if (eject) return G.world.start;
  msg('Exit blocked. Make room or clear the hazard.', '#ffb351');
  return null;
}
function seatReset(p) {
  p.sneak = p.sprint = p.windDown = false;
  p.reloadT = p.burstN = 0;
  mouse.focus = false; mouse.rdown = false;
  mouse.consumed = mouse.down;
  if (SAVE.controls.sprint) keys.ShiftLeft = false;
  if (SAVE.controls.sneak) keys.AltLeft = false;
  HUD.dollCls = null;
}
/* A single collision projection can put the player back inside a neighbouring
   rock. Retry tangential positions on contact and keep the better forward path. */
function moveOnFoot(p, dx, dy, steer = true) {
  if (gpkHoverMove(p, dx, dy)) return; // Heron Wing: in the air (05g-packs)
  const dist = Math.hypot(dx,dy);
  const n = Math.max(1, Math.ceil(dist/6));
  dx /= n; dy /= n;
  for (let tick=0; tick<n; tick++) {
    const x = p.x, y = p.y, r = p.r;
    p.x += dx; p.y += dy;
    pushOut(p, r, 380);
    for (const e of EMP.list) if (e.hp > 0) empPushBody(p,e,r);
    const legal = terrainRoom(p.x,p.y,r-.015);
    if (!legal && terrainRoom(x,y,r-.015)) { p.x=x; p.y=y; }
    if (!steer || dist < .01 || d2(x,y,p.x,p.y) > .26 * (dx*dx+dy*dy)) continue;
    const sign = (p.x-x)*dy - (p.y-y)*dx < 0 ? -1 : 1;
    for (const s of [sign, -sign]) {
      const u = x + dy * .62 * s, v = y - dx * .62 * s;
      if (!terrainRoom(u,v,r-.01)) continue;
      // Don't sidestep parallel to a long barrier when there is no way forward.
      if (!terrainRoom(u+dy*s*8+dx*2,v-dx*s*8+dy*2,r-.01)) continue;
      p.x = u; p.y = v;
      break;
    }
  }
}
function closeAim(p, m) {
  const dx = m.x-p.x, dy = m.y-p.y, dist = dx*dx+dy*dy;
  if (dist < 24**2) {
    // When a big body covers the reticle at point-blank range, keep the shot
    // inside that silhouette instead of flipping 180° across the player's feet.
    let nearest = null, best = Infinity;
    queryAliens(p.x,p.y,24+ALIEN_REACH);
    for (let i=0;i<nearN;i++) {
      const a=G.aliens[NEAR[i]];
      if (!a || a.hp<=0 || a.r<19 || a.under || a.emerge>0) continue;
      const score=d2(m.x,m.y,a.x,a.y);
      if (score<a.r*a.r && score<best && lineOfSight(p.x,p.y,a.x,a.y)) { nearest=a; best=score; }
    }
    if (nearest) return Math.atan2(nearest.y-p.y,nearest.x-p.x);
    if (dist<4) return p.ang - (p.sway||0);
  }
  return Math.atan2(dy,dx);
}
