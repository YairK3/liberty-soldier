/* ===================== MISSION, the home screen: the sector war map and the picked planet =====================
   Picking a planet is picking the mission; DEPLOY (F, Enter, a double click) drops there. The picture is 10b-warscene, the
   rules 10b-warmap. Only worlds you can reach can be picked, so the panel always shows where DEPLOY goes; a locked one shows
   its name under the pointer. */
const MS = { raf: 0, world: 0, pick: null };
const msIcon = (k, cls) => '<i class="ms-i ' + (cls || '') + '">' + objIcon(k) + '</i>';
const MS_FOE = { bugs: '<svg viewBox="0 0 48 48"><path class="ln" d="M19 44C2 34 5 16 19 5M29 44c17-10 14-28 0-39M9 23l9 3M39 23l-9 3"/></svg>', // the map's faction signs (warFactionIcon)
  tithe: '<svg viewBox="0 0 48 48"><path fill-rule="evenodd" d="M46.0 24.0 L38.6 30.1 L39.6 39.6 L30.1 38.6 L24.0 46.0 L17.9 38.6 L8.4 39.6 L9.4 30.1 L2.0 24.0 L9.4 17.9 L8.4 8.4 L17.9 9.4 L24.0 2.0 L30.1 9.4 L39.6 8.4 L38.6 17.9ZM24 17a7 7 0 1 0 0 14 7 7 0 0 0 0-14z"/></svg>',
  coda: '<svg viewBox="0 0 48 48"><path d="M24 2l12 22-12 22-12-22z"/></svg>' };
/* objective icons are added when a mission first needs them (each installer runs once) */
const msIcons = () => { for (const fn of [m2Icons, coloIcons, qmIcons, cvIcons, dkIcons, hsIcons, sgIcons]) fn(); };
function msPanelHtml(pl) {
  const inf = warInfo(pl.level), f = warFaction(pl.level), hz = inf.hazard && HAZARDS[inf.hazard];
  const row = (icon, name, col) => '<li' + (col ? ' style="--c:' + col + '"' : '') + '>' + icon + name + '</li>';
  return '<h1>' + TERM.esc(inf.name) + '</h1><ul>' + row('<i class="ms-i">' + (MS_FOE[f] || MS_FOE.bugs) + '</i>', (WAR_PATHS.find(q => q.f === f) || { name: 'Coda' }).name, facInfo(f).col) +
    inf.goals.map(q => row(msIcon(q[0]), q[1])).join('') + (hz ? row(msIcon('hazard'), hz.name, hz.col) : '') + '</ul>';
}
function missionHtml() {
  const { w, freed } = warShown();
  return '<div class="t-view ms-view' + (freed ? ' freed' : '') + '"><canvas id="warMap" tabindex="0" data-nav role="application"></canvas>' +
    (freed ? '<div class="ms-freed" role="status"><h1>Sector ' + w.s + ' is free</h1>' + TERM.btn('Next sector', { kind: 'amber', big: true, id: 'msNext' }) + '</div>'
      : '<aside class="ms-panel"><canvas id="msGlobe" aria-hidden="true"></canvas><div id="msInfo" aria-live="polite"></div></aside>') + '</div>';
}
/* the picked mission's world is built once the browsing stops (deploy() builds it again anyway) */
function msWorld(now) { clearTimeout(MS.world); MS.world = 0; if (G.state !== 'menu' || G.level === SAVE.level) return; if (now) startMission(SAVE.level); else MS.world = setTimeout(() => msWorld(true), 350); }
function bindMission() {
  msIcons(); msWorld(true);
  const cv = $('warMap'), { w, P, freed } = warShown(), seen = warSceneView(w, P), nx = $('msNext'), panel = document.querySelector('.ms-panel'), globe = $('msGlobe');
  let hov = -1, sel = freed ? -1 : warIndexOf(SAVE.level), last = 0, still = '';
  const show = () => { if (sel < 0) { cv.setAttribute('aria-label', 'War map'); return; } $('msInfo').innerHTML = msPanelHtml(P[sel]); cv.setAttribute('aria-label', 'War map, ' + warInfo(P[sel].level).name + ' picked'); };
  show();
  const pick = MS.pick = i => {
    if (freed || i === sel) return;
    AU.init(); if (!warPick(P[i].level)) { AU.play('err'); return; }
    sel = i; AU.play('beep', 1); show(); msWorld();
  };
  MS.step = code => { const i = warNav(w, P, sel, code); if (i == null) return false; pick(i); return true; };
  if (nx) nx.onclick = () => { WARFX.run = WARFX.pending = null; AU.init(); AU.play('lock'); TERM.render(); }; // the freed sector makes way for the next one
  const view = () => warView(cv.clientWidth || 600, cv.clientHeight || 300, panel ? panel.offsetWidth : 0);
  // the pointer: the menu may be zoomed on big screens (uiK), the canvas works in its own px
  const at = e => {
    const r = cv.getBoundingClientRect(), mx = uiLocal(e.clientX, true) - uiLocal(r.left), my = uiLocal(e.clientY, true) - uiLocal(r.top), v = view();
    let best = -1, bd = 1e9; for (const pl of P) { const d = Math.hypot(v.x(pl) - mx, v.y(pl) - my) - v.r(pl); if (d < bd) { bd = d; best = pl.i; } }
    return bd < 16 ? best : -1;
  };
  cv.onmousemove = e => { hov = at(e); cv.style.cursor = !freed && hov >= 0 && warStateOf(w, P, hov) !== 'locked' ? 'pointer' : ''; };
  cv.onmouseleave = () => { hov = -1; };
  cv.onclick = e => { const i = at(e); if (i >= 0) pick(i); };
  cv.ondblclick = e => { if (sel >= 0 && at(e) === sel) TERM.drop(); };
  const loop = now => {
    if (!cv.isConnected) return;
    MS.raf = requestAnimationFrame(loop);
    const calm = TERM.reduced(), low = document.body.classList.contains('fx-low');
    if (now - last < (calm ? 120 : low ? 62 : 30)) return; // ~30 pictures a second are plenty for a map (15 on low graphics)
    const q = Math.min(2.5, (window.devicePixelRatio || 1) * uiK()), W = Math.round(cv.clientWidth * q), H = Math.round(cv.clientHeight * q); if (!W || !H) return;
    const focus = document.activeElement === cv && cv.matches(':focus-visible'), key = [W, H, hov, focus, sel, w.p.join(), document.fonts && document.fonts.status].join('|');
    if (calm && key === still) return; // reduced motion: a still map, redrawn only when something changed
    last = now; still = key;
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    drawWarScene(cv.getContext('2d'), q, view(), seen, w, P, now / 1000, hov, sel, focus, calm);
    if (globe && sel >= 0) warCardGlobe(globe, P[sel], w.p[sel] >= 100, now / 1000, calm);
  };
  cancelAnimationFrame(MS.raf); MS.raf = requestAnimationFrame(loop);
  const a = document.activeElement; // the map takes focus when nothing else holds it
  if (!a || a === document.body || !a.isConnected) (nx || cv).focus({ preventScroll: true });
}
TERM.add('mission', {
  title: 'MISSION', order: 10,
  alias: { mission: null, war: null, prep: null },
  render: missionHtml, bind: bindMission,
  leave() { cancelAnimationFrame(MS.raf); if (MS.world) msWorld(true); }, // only a pick still waiting: another mission may have been started behind the menu
  onKey(e) { // arrows and WASD go from world to world, Enter drops
    const a = document.activeElement; if ($('msNext') || a && a.closest('.t-head')) return false;
    const k = { KeyW: 'ArrowUp', KeyA: 'ArrowLeft', KeyS: 'ArrowDown', KeyD: 'ArrowRight' }[e.code] || e.code;
    if (/^Arrow/.test(k)) { $('warMap').focus({ preventScroll: true }); return MS.step(k); }
    if (/^(Enter|NumpadEnter|Space)$/.test(k)) { if (k !== 'Space' && !e.repeat) TERM.drop(); return true; }
    return false;
  },
});
