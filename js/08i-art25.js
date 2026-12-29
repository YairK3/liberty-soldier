/* 2.5D: which painted sheets are in memory (docs/25d.md, Memory). Every PAINT_SETS entry with 25 in its name lists what a mission can show,
   files(biome, world). When a mission is picked, sheets no set asks for are let go (image, texture, shape data) and the new ones are
   requested; the drop is held in the dark (frame() in 11-main) until they are in. Does nothing in the top-down view. */
const ART25 = { w: null, names: null, key: '', timer: 0, waitW: null, wait: 0, MAX: 45,
  OWN: /^(t25[a-z]*\/|p25\/|[a-z]+25-)/ }; // sheets only the 2.5D view uses
function art25List(w) {
  const b = paintBiomeOf(w), out = new Set();
  for (const s of window.PAINT_SETS || []) if (/25/.test(s.name)) for (const n of s.files(b, w)) out.add(n);
  return out;
}
function art25Drop(name) {
  const im = PAINT.img[name]; if (!im) return;
  im.retired = true; delete PAINT.img[name];
  if (typeof LIT25_AT !== 'undefined') { const s = LIT25_AT.get(im); if (s) { s.destroy(); LIT25_AT.delete(im); } }
  if (typeof GLX !== 'undefined' && GLX.free) { GLX.free(im); if (im.bm) GLX.free(im.bm); if (im.mip) GLX.free(im.mip); }
  if (im.mip) { paintMips.pixels -= im.mip.width * im.mip.height; if (im.mip.close) im.mip.close(); im.mip = null; }
  if (im.bm) { im.bm.close(); im.bm = null; }
}
function art25Use(w) { // the sheets of this mission, and only those
  if (!V25.on || !paintOn() || ART25.w === w) return; clearTimeout(ART25.timer);
  const L = ART25.names = art25List(w); ART25.w = w;
  for (const n of Object.keys(PAINT.img)) if (ART25.OWN.test(n) && !L.has(n) && !(/^[de]25-/.test(n) && G.colossi && G.colossi.length)) art25Drop(n);
  PL25.tint.clear(); // tints hold on to their sheet
  for (const n of L) pimg(n);
}
/* startMission also runs while you leaf through the missions in the briefing, so the change waits until you stay on one */
function art25Start(w) { if (!V25.on || !w) return; clearTimeout(ART25.timer); ART25.timer = setTimeout(() => { if (G.world === w) art25Use(w); }, 1500); }
function art25Left() { let k = 0; for (const n of ART25.names || []) { const im = PAINT.img[n]; if (im ? !im.ok && !im.bad : true) k++; } return k; }
const art25Loading = w => V25.on && paintOn() && (ART25.w !== w || art25Left() > 0); // the menu draws no backdrop until then: it would load the flat art instead
function art25Waiting(w, dt) { // frame(): true while the drop has to wait
  if (!V25.on || !w || !paintOn()) return false; art25Use(w);
  const g = t25Waiting(w, dt); if (ART25.waitW !== w) { ART25.waitW = w; ART25.wait = 0; }
  if ((ART25.wait += dt) > ART25.MAX) return false; // a slow line: play with what is there
  if (typeof GLX !== 'undefined' && GLX.packWait && GLX.packWait() > 0) return true; // sheets are being packed: quicker in the dark than in play
  return g || art25Left() > 0;
}
function art25Mem() { const mb = v => Math.round(v / 1048576); // for tests and the console: textures in use, MB
  let t = 0; if (T25R.gl && T25R.kit) t = (2048 * 2048 * (T25R.pk ? 1 : 4) + 1024 * 1024 * 4) * 1.34 * T25R.kit.mats.length; return { glx: mb(GLX.texBytes || 0), ground: mb(t), total: mb((GLX.texBytes || 0) + t), sheets: ART25.names ? ART25.names.size : 0 }; }
