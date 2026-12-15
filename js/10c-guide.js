/* The guide is independent of the optional in-mission tutorial and campaign save. */
const GUIDE = (() => {
  const key = 'liberty.guide.seen';
  let firstRun = true, checkedKit = false;
  try { firstRun = !localStorage.getItem(key); } catch { /* storage unavailable */ }

  const cards = [
    ['Mission', 'Complete your objectives, then extract at the landing pad.',
      'M32 4 56 13V30Q56 48 32 60Q8 48 8 30V13Z M20 31 29 40 45 23'],
    ['War map', 'Win missions on a planet to open new routes at 100%.',
      'M17 40 27 21M38 20 48 33M21 48 43 42 M20 47a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M40 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M60 40a8 8 0 1 1-16 0 8 8 0 1 1 16 0'],
    ['Loadout', 'Click a filled slot, then choose a new stratagem.',
      'M6 19H58V53H6Z M22 19V10H42V19M6 32H58M18 28V37M46 28V37'],
    ['Controls', '<kbd>WASD</kbd> Move · Mouse Aim · Click Shoot · <kbd>R</kbd> Reload · <kbd>E</kbd> Enter/exit vehicles',
      'M54 32a22 22 0 1 1-44 0 22 22 0 1 1 44 0M32 3V19M32 45V61M3 32H19M45 32H61M31 32H33'],
    ['Stratagems', () => (SAVE.acc.sticky ? 'Tap' : 'Hold') + ' <kbd>Space</kbd>, enter the arrow code, then click to throw.',
      'M32 58V8M13 27 32 8 51 27M13 43 32 24 51 43'],
    ['Results', 'XP raises your rank and samples unlock gear.',
      'M24 28 12 5H26L35 21M38 5H52L40 28M49 41a17 17 0 1 1-34 0 17 17 0 1 1 34 0M32 34V48M25 41H39']
  ];

  function open() {
    // The previous close event may still be queued after a quick reopen.
    const old = $('guide');
    if (old?.open) return;
    old?.remove();
    const dialog = document.createElement('dialog');
    dialog.id = 'guide';
    dialog.setAttribute('aria-labelledby', 'guideTitle');
    dialog.innerHTML =
      '<header id="guideTitle">How to play <span id="guideCount"></span></header>' +
      '<div aria-live="polite" aria-atomic="true">' +
        '<svg viewBox="0 0 64 64" aria-hidden="true"><path/></svg>' +
        '<h2></h2><p></p>' +
      '</div>' +
      '<footer><button id="guideSkip">Skip</button><button id="guideBack">Back</button>' +
      '<button id="guideNext" autofocus>Next</button></footer>';
    document.body.appendChild(dialog);
    const next = $('guideNext'), back = $('guideBack');
    let index = 0;
    function show(i) {
      if (i === cards.length) return dialog.close();
      index = i;
      const [title, line, icon] = cards[i];
      $('guideCount').textContent = (i + 1) + ' / ' + cards.length;
      dialog.querySelector('path').setAttribute('d', icon);
      dialog.querySelector('h2').textContent = title;
      dialog.querySelector('p').innerHTML = promptText(typeof line === 'function' ? line() : line);
      back.disabled = !i;
      next.textContent = i === cards.length - 1 ? 'Done' : 'Next';
      if (dialog.open) next.focus();
    }
    $('guideSkip').onclick = () => dialog.close();
    back.onclick = () => show(index - 1);
    next.onclick = () => show(index + 1);
    dialog.onkeydown = e => {
      if (!dialog.open) return;
      e.stopPropagation(); // keep briefing shortcuts and pause/resume out of the modal
      if (e.repeat && e.key !== 'Tab') return e.preventDefault();
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        (e.key === 'ArrowLeft' ? back : next).click();
      }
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
    open();
    try { localStorage.setItem(key, '1'); } catch { /* this session only */ }
  }
  function step(id) {
    if (!firstRun) return;
    if (id === 'loadout') checkedKit = true;
    const deploy = $('playBtn');
    let target = document.querySelector('#shipTerm [data-ttab="squad"]') || document.querySelector('#shipTerm [data-term="loadout"]');
    if (checkedKit && deploy && !deploy.disabled) target = deploy;
    else if (id === 'loadout') target = document.querySelector('#loadout .lo-card:not(.locked)') || document.querySelector('#tBody [data-nav]:not(.locked)');
    document.querySelector('.guide-step')?.classList.remove('guide-step');
    target?.classList.add('guide-step');
  }
  return { step, bind() { $('howBtn').onclick = open; }, end() { firstRun = false; $('guide')?.close(); } };
})();
