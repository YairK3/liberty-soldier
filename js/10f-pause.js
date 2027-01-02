/* ---------- pause: RESUME, SETTINGS, RESTART, ABANDON over the dimmed mission, nothing else (styles in pause.css) ----------
   Esc resumes (11-main), the gamepad goes through menuPad (12-controls), arrows / WASD move, Enter / Space press.
   RESTART and ABANDON need a second press within 3 s. SETTINGS opens the shared dialog (openSettings, 10f-settings).
   In the training range nothing is at stake, so RESET and LEAVE act at once. Quitting changes nothing on the war map. */
function pauseHtml() {
  const row = (id, label) => '<button class="pz-b" id="' + id + '"><b>' + label + '</b></button>';
  return '<div id="pauseTerm" role="dialog" aria-modal="true" aria-label="Paused">' + row('resumeBtn', 'RESUME') + row('setBtn', 'SETTINGS') +
    row('restartMis', G.range ? 'RESET' : 'RESTART') + row('quitBtn', G.range ? 'LEAVE' : 'ABANDON') + '</div>';
}
function pauseGame() {
  if (G.state !== 'play') return;
  if (G.result && !G.tut && !G.range) return endMission(); // a decided result must settle even if focus changes during the outro
  if (G.arcade?.duo) Wing.clearHost();
  G.state = 'pause'; input.active = false; clearKeys(); closeMenu();
  const s = $('screen'); s.className = 'pz-bg'; s.innerHTML = pauseHtml();
  $('resumeBtn').onclick = resumeGame;
  $('setBtn').onclick = () => { AU.init(); AU.play('beep', 2); if (typeof openSettings === 'function') openSettings(); };
  const twice = (id, run) => {
    const b = $(id), lab = b.querySelector('b'), idle = lab.textContent; let t = 0;
    const off = () => { clearTimeout(t); t = 0; lab.textContent = idle; b.classList.remove('armed'); };
    b.onblur = off; // moving on to another entry takes the question back
    b.onclick = () => {
      AU.init();
      if (G.range || t) { clearTimeout(t); return run(); }
      b.focus(); lab.textContent = idle + '?'; b.classList.add('armed'); t = setTimeout(off, 3000); AU.play('err');
    };
  };
  twice('restartMis', () => {
    if (G.range) return startRange(G.range.lane);
    if (G.arcade) return Arcade.restart();
    quitPenalty(); eliteNext = !!G.elite; G.state = 'menu'; deploy(); // same planet, fresh drop, same loadout
  });
  twice('quitBtn', () => {
    if (G.range) return leaveRange();
    if (G.arcade) return Arcade.exit();
    quitPenalty(); G.state = 'menu'; startMission(missionLevel()); G.started = false; $('hud').classList.add('hidden'); showStart();
  });
  $('pauseTerm').onpointermove = e => { const b = e.target.closest('.pz-b'); if (b && b !== document.activeElement) b.focus(); }; // mouse and keys share one highlight
  $('resumeBtn').focus();
}
function resumeGame() { hideScreen(); G.state = 'play'; input.active = true; AU.init(); aqReset(false); }
addEventListener('keydown', e => {
  if (G.state !== 'pause' || !$('pauseTerm') || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
  const press = e.code === 'Enter' || e.code === 'Space', d = /^(ArrowDown|KeyS)$/.test(e.code) ? 1 : /^(ArrowUp|KeyW)$/.test(e.code) ? -1 : 0;
  if (press && e.repeat) { e.preventDefault(); return; } // a key still held from the fight presses nothing
  const all = [...document.querySelectorAll('#pauseTerm .pz-b')], i = all.indexOf(document.activeElement);
  if (press && i < 0) { e.preventDefault(); all[0].focus(); return; }
  if (!d) return;
  e.preventDefault(); all[i < 0 ? 0 : (i + d + all.length) % all.length].focus(); AU.init(); AU.play('beep', 0);
});
