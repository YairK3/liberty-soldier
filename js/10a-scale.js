/* ==================================================================================================
   Sizes that follow the window, kept per device (localStorage), not in the save.
   - Menus: uiK() = how much the ship terminal, pause, results and dialogs are enlarged on big windows (1 up to
     1440×900, about 1.17 at 1080p, 1.5 at 1440p). Applied as CSS `zoom: var(--ui-k)`; inside a zoomed element vh and vw
     are zoomed too, so divide them by var(--ui-k). uiLocal / uiVis convert getBoundingClientRect and pointer
     positions between the element's own px and window px.
   - HUD: hudK() = the HUD size (1 = normal), from the HUD size setting: small, normal, large or auto (follows the window
     height). Set as --hud-k on :root and as #hud's --hud-scale, which controls.css turns into --unit for the panels.
     Canvas HUD code multiplies by hudK().
   - Fullscreen switch for Systems · Display.
   ================================================================================================== */
const UI_ZOOM_STD = (() => { // newer browsers report a zoomed element's box in window px, older ones in its own px
  const e = document.createElement('i'); e.style.cssText = 'position:absolute;visibility:hidden;width:10px;height:10px;zoom:2'; document.documentElement.appendChild(e);
  const w = e.getBoundingClientRect().width; e.remove(); return w > 15;
})();
const UI_ZOOM_OK = !!(window.CSS && CSS.supports && CSS.supports('zoom', '1.5'));
function uiFit(w, h) { const b = Math.min(w / 1440, h / 900); return b <= 1 ? 1 : Math.min(2.4, Math.round((1 + (b - 1) * 0.85) * 100) / 100); }
function uiK() { return UI_ZOOM_OK ? uiFit(innerWidth, innerHeight) : 1; }
const uiLocal = (v, pointer) => (UI_ZOOM_STD || pointer ? v / uiK() : v); // box or pointer position → the zoomed element's own px
const uiVis = v => (UI_ZOOM_STD ? v : v * uiK());                           // box → window px

const HUD_SIZES = [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large'], ['auto', 'Auto']];
const HUD_OLD = { 85: 'small', 100: 'auto', 115: 'large', 130: 'large' }; // the older percentage in the save (SAVE.controls.hud), kept in step for code that reads it
let hudPick = null;
function hudSize() {
  if (hudPick) return hudPick;
  let v = null; try { v = localStorage.getItem('liberty.hud'); } catch (e) { /* storage off */ }
  return hudPick = HUD_SIZES.some(s => s[0] === v) ? v : HUD_OLD[SAVE.controls && SAVE.controls.hud] || 'auto';
}
/* the scale of a size in a window: auto grows from 900 px of height; large is always a step above auto; a small window caps it so panels never meet */
function hudFit(size, w, h) {
  const auto = clamp(1 + (h / 900 - 1) * 0.8, 1, 2.2);
  const k = size === 'small' ? 0.85 : size === 'normal' ? 1 : size === 'large' ? Math.max(1.3, auto * 1.15) : auto;
  return Math.round(Math.min(k, Math.max(1, h / 650), Math.max(1, w / 1060)) * 100) / 100;
}
let hudKNow = 1;
function hudK() { return hudKNow; }
function scaleApply() {
  const r = document.documentElement.style, hud = $('hud');
  hudKNow = hudFit(hudSize(), innerWidth, innerHeight);
  r.setProperty('--ui-k', uiK()); r.setProperty('--hud-k', hudKNow);
  if (hud) hud.style.setProperty('--hud-scale', hudKNow);
  hudDpr(); // the compass and minimap keep sharp pixels at their new size
}
function hudSet(size) {
  if (!HUD_SIZES.some(s => s[0] === size)) return;
  hudPick = size; try { localStorage.setItem('liberty.hud', size); } catch (e) { /* kept until the page closes */ }
  if (SAVE.controls) { SAVE.controls.hud = { small: 85, large: 130 }[size] || 100; saveGame(); }
  scaleApply(); hudSync();
}
/* the setting itself: a segmented switch (Systems, the pause screen's Accessibility dialog); clicks are handled here once */
const hudSizeText = () => 'Panels in a mission, now at ' + Math.round(hudK() * 100) + '%';
function hudSegHtml() {
  return '<span class="seg" role="radiogroup" aria-label="HUD size">' + HUD_SIZES.map(([k, n]) => '<button data-hudsize="' + k + '" role="radio" aria-checked="' + (k === hudSize()) + '" class="' + (k === hudSize() ? 'on' : '') + '" data-nav' + (k === 'auto' ? ' data-tip="Follows the height of the window"' : '') + '>' + n + '</button>').join('') + '</span>';
}
const hudOptHtml = () => '<div class="pz-opt"><span>HUD size</span>' + hudSegHtml() + '</div>';
function hudSync() {
  for (const b of document.querySelectorAll('[data-hudsize]')) { const on = b.dataset.hudsize === hudSize(); b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }
  for (const e of document.querySelectorAll('[data-hudtext]')) e.textContent = hudSizeText();
  for (const s of document.querySelectorAll('[data-hudsel]')) s.value = hudSize();
}

/* fullscreen: with the keyboard lock (Chromium) Esc still pauses the game and a held Esc leaves fullscreen */
const fullOn = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
const fullCan = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
async function fullToggle() {
  const d = document.documentElement;
  try {
    if (fullOn()) await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else { await (d.requestFullscreen || d.webkitRequestFullscreen).call(d); await navigator.keyboard?.lock?.(['Escape']); }
  } catch (e) { /* refused by the browser: the switch shows the real state */ }
  fullSync();
}
function fullSegHtml() { const on = fullOn(); return '<span class="seg" role="radiogroup" aria-label="Fullscreen"><button data-full="0" data-nav class="' + (on ? '' : 'on') + '">Off</button><button data-full="1" data-nav class="' + (on ? 'on' : '') + '">On</button></span>'; }
function fullSync() { for (const b of document.querySelectorAll('[data-full]')) b.classList.toggle('on', (b.dataset.full === '1') === fullOn()); }
for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => { if (!fullOn()) navigator.keyboard?.unlock?.(); fullSync(); });

document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-hudsize], [data-full]'); if (!b) return;
  AU.init(); AU.play('beep', 3);
  if (b.dataset.hudsize) hudSet(b.dataset.hudsize); else if ((b.dataset.full === '1') !== fullOn()) fullToggle();
});
addEventListener('resize', () => { scaleApply(); hudSync(); });
scaleApply();
