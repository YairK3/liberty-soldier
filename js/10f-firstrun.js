/* ---------- difficulty: asked once on the first launch, then only in Settings ----------
   SAVE.diffSet says the question was answered (sanitizeSave counts a save from before it as answered). diffFirst(next)
   opens the picker when it hasn't been, else runs next at once; calls while it is open queue their next. One press on a card
   picks it, and on a save nobody has played it drops straight into the training. Esc keeps Normal and shows the ship. */
const diffCur = () => clamp(SAVE.difficulty | 0, 0, DIFFS.length - 1);
function diffSegHtml() {
  return '<span class="seg" id="diffSeg" role="radiogroup" aria-label="Difficulty">' + DIFFS.map((d, i) => '<button data-diff="' + i + '" role="radio" aria-checked="' + (i === diffCur()) + '" class="' + (i === diffCur() ? 'on' : '') + '">' + d.name + '</button>').join('') + '</span>';
}
function diffSet(i) { SAVE.difficulty = clamp(i | 0, 0, DIFFS.length - 1); SAVE.diffSet = true; saveGame(); }
function bindDiffSeg(body) {
  const seg = body.querySelector('#diffSeg'); if (!seg) return;
  seg.onclick = e => {
    const b = e.target.closest('[data-diff]'); if (!b) return;
    diffSet(+b.dataset.diff); AU.init(); AU.play('beep', 3);
    for (const x of seg.children) { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); }
  };
}
const DIFF_Q = [];
function diffFirst(next) {
  if (next) DIFF_Q.push(next);
  if (SAVE.diffSet) diffDone();
  else if (!$('diffPick')?.open) diffOpen();
}
function diffDone() { while (DIFF_Q.length) { const f = DIFF_Q.shift(); try { f(); } catch (e) { console.error(e); } } }
function diffOpen() {
  $('diffPick')?.remove();
  const dialog = document.createElement('dialog');
  dialog.id = 'diffPick'; dialog.className = 't-dlg';
  dialog.setAttribute('aria-label', 'Difficulty');
  dialog.innerHTML = '<h2>DIFFICULTY</h2><div class="dd-grid">' + DIFFS.map((d, i) => '<button class="dd-card" data-dd="' + i + '"><span class="dd-pips">' +
    DIFFS.map((_, j) => '<i' + (j <= i ? ' class="on"' : '') + '></i>').join('') + '</span><b>' + d.name + '</b></button>').join('') + '</div>';
  document.body.appendChild(dialog);
  const cards = [...dialog.querySelectorAll('.dd-card')];
  const done = (i, go) => {
    if (!dialog.open) return;
    const rookie = go && isRookie() && !SAVE.tutDone && G.state === 'menu';
    diffSet(i); dialog.close(); AU.init();
    if (rookie) { DIFF_Q.length = 0; G.wantTut = true; deploy(); }
  };
  dialog.onclick = e => { const c = e.target.closest('.dd-card'); if (c) { done(+c.dataset.dd, true); AU.play('lock'); } };
  dialog.onpointermove = e => { const c = e.target.closest('.dd-card'); if (c && c !== document.activeElement) c.focus(); }; // mouse and keys share one highlight
  dialog.onkeydown = e => {
    const d = /^(ArrowRight|ArrowDown|KeyD|KeyS)$/.test(e.code) ? 1 : /^(ArrowLeft|ArrowUp|KeyA|KeyW)$/.test(e.code) ? -1 : 0; if (!d) return;
    e.preventDefault(); cards[clamp(cards.indexOf(document.activeElement) + d, 0, cards.length - 1)].focus(); AU.init(); AU.play('beep', 0);
  };
  dialog.addEventListener('cancel', e => { e.preventDefault(); done(1); });
  dialog.addEventListener('close', () => { if (!SAVE.diffSet) diffSet(1); dialog.remove(); diffDone(); }); // closed from outside (gamepad B) counts as Esc
  dialog.showModal();
  cards[1].focus();
}
/* after the loading screen: ask if the save has no answer yet */
(() => {
  const ask = () => { if ($('loading') || $('pcOnly')) return false; diffFirst(); return true; };
  if (ask()) return;
  const mo = new MutationObserver(() => { if (ask()) mo.disconnect(); });
  mo.observe(document.body, { childList: true });
})();
