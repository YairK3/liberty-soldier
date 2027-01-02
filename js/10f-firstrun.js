/* ---------- difficulty: asked once on the first launch, then only here in Settings ----------
   SAVE.diffSet says the question was answered (sanitizeSave counts a save from before it as answered). diffFirst(next)
   opens the picker when it hasn't been, else runs next at once; on a save nobody has played it is the whole first launch
   (Drop in = straight into the training, See the ship first / Esc = MISSION PREP). MISSION PREP calls it after a wiped save. Calls while the picker is open queue their next. */
const DIFF_TAG = ['Learn the ropes', 'The intended fight', 'Big swarms, lean caches', 'For veterans'];
const diffCur = () => clamp(SAVE.difficulty | 0, 0, DIFFS.length - 1);
function diffSegHtml() {
  return '<span class="seg" id="diffSeg" role="radiogroup" aria-label="Difficulty">' + DIFFS.map((d, i) => '<button data-diff="' + i + '" role="radio" aria-checked="' + (i === diffCur()) + '" class="' + (i === diffCur() ? 'on' : '') + '">' + d.name + '</button>').join('') + '</span>';
}
function diffSet(i) { SAVE.difficulty = clamp(i | 0, 0, DIFFS.length - 1); SAVE.diffSet = true; saveGame(); } // the briefing reads SAVE.difficulty when it draws
function bindDiffSeg(body) {
  const seg = body.querySelector('#diffSeg'); if (!seg) return;
  seg.onclick = e => {
    const b = e.target.closest('[data-diff]'); if (!b) return;
    diffSet(+b.dataset.diff); AU.init(); AU.play('beep', 3);
    for (const x of seg.children) { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); }
    const row = seg.closest('.sys-row'), d = row && row.querySelector('.sys-l small'); if (d) d.textContent = DIFFS[diffCur()].desc;
    TERM.toast('Difficulty: ' + DIFFS[diffCur()].name);
  };
}
const DIFF_Q = [];
function diffFirst(next) {
  if (next) DIFF_Q.push(next);
  if (SAVE.diffSet) { diffDone(); return; }
  if ($('diffPick')?.open) return;
  diffOpen();
}
function diffDone() { while (DIFF_Q.length) { const f = DIFF_Q.shift(); try { f(); } catch (e) { console.error(e); } } }
/* one card per difficulty: what it means in numbers we already show elsewhere (enemy damage, reinforcements, pay) */
function diffCardHtml(d, i) {
  const pips = DIFFS.map((_, j) => '<i class="' + (j <= i ? 'on' : '') + '"></i>').join('');
  return '<button class="dd-card' + (i === 1 ? ' rec' : '') + '" data-dd="' + i + '" role="radio" aria-checked="false" style="--dd:' + ['#7ddc8a', '#f5b82e', '#f08a3c', '#ef4f4f'][i] + '">' +
    '<span class="dd-pips">' + pips + '</span>' +
    '<b class="dd-n">' + d.name + '</b><small class="dd-t">' + DIFF_TAG[i] + '</small>' +
    '<span class="dd-kv"><span>Enemy damage</span><b>' + Math.round(d.dmg * 100) + '%</b></span>' +
    '<span class="dd-kv"><span>Reinforcements</span><b>' + d.lives + '</b></span>' +
    '<span class="dd-kv"><span>Sample pay</span><b>×' + (d.pay || 1).toFixed(2).replace(/0$/, '') + '</b></span>' +
    (i === 1 ? '<em class="dd-rec">Recommended</em>' : '') + '</button>';
}
function diffOpen() {
  $('diffPick')?.remove();
  const dialog = document.createElement('dialog');
  const rookie = isRookie() && !SAVE.tutDone && G.state === 'menu'; // nobody has played on this save: one press drops you straight into the training
  dialog.id = 'diffPick'; dialog.className = 't-dlg t-brk dlg-diff';
  dialog.setAttribute('aria-labelledby', 'diffPickTitle');
  dialog.innerHTML = DLG.head({ id: 'diffPickTitle', title: 'Choose your difficulty', sub: 'You can change it any time in Systems · Settings', emblem: true, close: 'Normal', closeAria: 'Keep Normal' }) +
    '<div class="dlg-body"><p class="dd-lead">' + (rookie ? 'Drop onto a hostile planet, do the job, get out alive. How hard should it be?' : 'How hard should the war be? This sets the size of the swarms, how hard they hit and how many reinforcements you get.') + '</p>' +
    '<div class="dd-grid" role="radiogroup" aria-label="Difficulty">' + DIFFS.map(diffCardHtml).join('') + '</div></div>' +
    DLG.foot(DLG.hint(['ArrowLeft', 'ArrowRight'], 'Choose') + DLG.hint('Enter', rookie ? 'Drop in' : 'Confirm', 'Enter'),
      (rookie ? '<button id="diffShip" class="t-btn"><b>See the ship first</b></button>' : '') +
      '<button id="diffGo" class="t-btn amber"><b>' + (rookie ? 'Drop in' : 'Confirm') + '</b>' + DLG.kc('Enter') + '</button>');
  document.body.appendChild(dialog);
  let pick = diffCur();
  const cards = [...dialog.querySelectorAll('.dd-card')];
  const show = i => { pick = i; for (const c of cards) { const on = +c.dataset.dd === i; c.classList.toggle('on', on); c.setAttribute('aria-checked', on); } };
  const done = go => { if (!dialog.open) return; diffSet(pick); dialog.close(); if (go && rookie) { DIFF_Q.length = 0; G.wantTut = true; deploy(); } };
  show(pick);
  DLG.wire(dialog);
  dialog.addEventListener('click', e => {
    const c = e.target.closest('.dd-card'); if (c) { AU.init(); AU.play('beep', 2); show(+c.dataset.dd); if (e.detail > 1) done(true); return; }
    if (e.target.closest('#diffGo')) { AU.init(); AU.play('lock'); done(true); }
    else if (e.target.closest('#diffShip')) { AU.init(); AU.play('beep', 2); done(); }
    else if (e.target.closest('.dlg-x')) { pick = 1; done(); }
  });
  dialog.addEventListener('focusin', e => { const c = e.target.closest && e.target.closest('.dd-card'); if (c) show(+c.dataset.dd); });
  dialog.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); const i = clamp(pick + (e.key === 'ArrowRight' ? 1 : -1), 0, DIFFS.length - 1); show(i); cards[i].focus(); AU.init(); AU.play('beep', 0); }
    else if (e.key === 'Enter' && !e.target.closest('#diffShip, .dlg-x')) { e.preventDefault(); AU.init(); AU.play('lock'); done(true); }
  });
  dialog.addEventListener('cancel', e => { e.preventDefault(); pick = 1; done(); }); // Esc keeps Normal
  dialog.addEventListener('close', () => { dialog.remove(); diffDone(); });
  dialog.showModal();
  cards[pick].focus();
}
/* after the loading screen: ask if the save has no answer yet (the guide's first run also asks, before itself) */
(() => {
  const ask = () => { if ($('loading') || $('pcOnly')) return false; diffFirst(); return true; };
  if (ask()) return;
  const mo = new MutationObserver(() => { if (ask()) mo.disconnect(); });
  mo.observe(document.body, { childList: true });
})();
