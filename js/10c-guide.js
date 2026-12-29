/* The guide is independent of the optional in-mission tutorial and campaign save. */
const GUIDE = (() => {
  const key = 'liberty.guide.seen';
  let firstRun = true, checkedKit = false;
  try { firstRun = !localStorage.getItem(key); } catch { /* storage unavailable */ }

  const cards = [
    ['Mission', 'Do the objectives, close every nest, then call the Heron at the landing pad.',
      'M32 4 56 13V30Q56 48 32 60Q8 48 8 30V13Z M20 31 29 40 45 23'],
    ['War map', 'One win frees a planet and opens the next. The last on each front is a boss.',
      'M17 40 27 21M38 20 48 33M21 48 43 42 M20 47a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M40 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M60 40a8 8 0 1 1-16 0 8 8 0 1 1 16 0'],
    ['Loadout', 'Pick a slot, then a stratagem. Samples unlock the ones with a padlock.',
      'M6 19H58V53H6Z M22 19V10H42V19M6 32H58M18 28V37M46 28V37'],
    ['Controls', '<kbd>WASD</kbd> Move · Mouse Aim · Click Shoot · <kbd>R</kbd> Reload · <kbd>E</kbd> Enter/exit vehicles',
      'M54 32a22 22 0 1 1-44 0 22 22 0 1 1 44 0M32 3V19M32 45V61M3 32H19M45 32H61M31 32H33'],
    ['Stratagems', () => (SAVE.acc.sticky ? 'Tap' : 'Hold') + ' <kbd>Space</kbd>, enter the arrow code, then click to throw.',
      'M32 58V8M13 27 32 8 51 27M13 43 32 24 51 43'],
    ['Results', 'Samples buy gear and ship upgrades. XP raises your rank.',
      'M24 28 12 5H26L35 21M38 5H52L40 28M49 41a17 17 0 1 1-34 0 17 17 0 1 1 34 0M32 34V48M25 41H39']
  ];

  function open() {
    // The previous close event may still be queued after a quick reopen.
    const old = $('guide');
    if (old?.open) return;
    old?.remove();
    const dialog = document.createElement('dialog');
    dialog.id = 'guide';
    dialog.className = 't-dlg t-brk dlg-guide';
    dialog.setAttribute('aria-labelledby', 'guideTitle');
    const kc = k => typeof DLG !== 'undefined' ? DLG.kc(k) : '<kbd class="kc">' + k + '</kbd>';
    dialog.innerHTML = DLG.head({ id: 'guideTitle', title: 'How to play', sub: 'Field manual · basic training', emblem: true, close: 'Skip', closeId: 'guideSkip', closeAria: 'Skip the guide' }) +
      '<div class="dlg-body"><ol class="g-steps">' + cards.map((c, i) => '<li data-g="' + i + '"><i>' + String(i + 1).padStart(2, '0') + '</i>' + c[0] + '</li>').join('') + '</ol>' +
      '<div class="g-card" aria-live="polite" aria-atomic="true">' +
        '<span class="g-ico t-brk dim"><svg viewBox="0 0 64 64" aria-hidden="true"><path/></svg></span>' +
        '<div class="g-txt"><small class="g-no">Card <b id="guideCount"></b></small><h3 class="g-title"></h3><p class="g-line"></p></div>' +
      '</div></div>' +
      DLG.foot(DLG.hint(['ArrowLeft', 'ArrowRight'], 'Browse', 'ArrowRight') + DLG.hint('Enter', 'Next', 'Enter'),
        '<button id="guideBack" class="t-btn">' + kc('ArrowLeft') + '<b>Back</b></button>' +
        '<button id="guideNext" class="t-btn amber" autofocus><b>Next</b>' + kc('ArrowRight') + '</button>');
    document.body.appendChild(dialog);
    const next = $('guideNext'), back = $('guideBack'), steps = [...dialog.querySelectorAll('.g-steps li')];
    let index = 0;
    function show(i) {
      if (i === cards.length) return dialog.close();
      index = i;
      const [title, line, icon] = cards[i];
      $('guideCount').textContent = (i + 1) + ' / ' + cards.length;
      dialog.querySelector('.g-ico path').setAttribute('d', icon);
      dialog.querySelector('.g-title').textContent = title;
      dialog.querySelector('.g-line').innerHTML = promptText(typeof line === 'function' ? line() : line);
      steps.forEach((s, j) => { s.className = j < i ? 'seen' : j === i ? 'on' : ''; });
      const card = dialog.querySelector('.g-card');
      card.classList.remove('swap'); void card.offsetWidth; card.classList.add('swap');
      back.disabled = !i;
      next.querySelector('b').textContent = i === cards.length - 1 ? 'Done' : 'Next';
      if (dialog.open) next.focus();
    }
    $('guideSkip').onclick = () => dialog.close();
    back.onclick = () => show(index - 1);
    next.onclick = () => show(index + 1);
    dialog.querySelector('.g-steps').onclick = e => { const s = e.target.closest('[data-g]'); if (s) show(+s.dataset.g); };
    DLG.wire(dialog);
    dialog.onkeydown = e => {
      if (!dialog.open) return;
      e.stopPropagation(); // keep briefing shortcuts and pause/resume out of the modal
      if (e.repeat && e.key !== 'Tab') return e.preventDefault();
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        (e.key === 'ArrowLeft' ? back : next).click();
      } else if (e.key === 'Enter' && e.target === dialog) { e.preventDefault(); next.click(); } // a footer hint click (focused buttons press themselves)
    };
    dialog.onclose = () => dialog.remove();
    show(0);
    dialog.showModal();
    if (navigator.getGamepads) watchGraphicsPad(); // a pad may already be connected
  }

  // Wait for both the loading screen and any touch-only notice to clear.
  if (firstRun) {
    const observer = new MutationObserver(() => {
      if ($('loading') || $('pcOnly')) return;
      observer.disconnect();
      start();
    });
    observer.observe(document.body, { childList: true });
  }
  function start() {
    if (typeof diffFirst === 'function') diffFirst(); // the only question before the first drop; this guide stays on H
    try { localStorage.setItem(key, '1'); } catch { /* this session only */ }
  }
  function step(id) {
    if (typeof coachStep === 'function') coachStep(id); // first-visit pointers (10g-hints)
    if (!firstRun) return;
    // MISSION PREP: CONFIRM MISSION; SQUAD LOADOUT: a stratagem first, then DROP INTO PLANET
    const deploy = $('playBtn');
    let target = deploy || document.querySelector('#shipTerm [data-term="loadout"]');
    if (id === 'loadout' && !checkedKit) target = document.querySelector('#tBody .slo-card:not(.locked)') || target;
    if (id === 'loadout') checkedKit = true;
    document.querySelector('.guide-step')?.classList.remove('guide-step');
    target?.classList.add('guide-step');
  }
  return { step, bind() { $('howBtn').onclick = open; }, end() { firstRun = false; $('guide')?.close(); } };
})();
