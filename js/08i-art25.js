/* 2.5D: which painted sheets are in memory (docs/25d.md, Memory). Every PAINT_SETS entry with 25 in its name lists what a mission can show,
   files(biome, world). When a mission is picked, sheets no set asks for are let go (image, texture, shape data) and the new ones are
   requested; the drop is held in the dark (frame() in 11-main) until they are in and, on the WebGL renderer, on the graphics card: decoded
   off the main thread, uploaded and let go again, so no sheet is decoded or uploaded for the first time in a fight and none stays
   decoded in main memory. If the card drops one, GLX uploads it again from its image when it is drawn. Does nothing in the top-down view. */
const ART25 = { w: null, names: null, key: '', timer: 0, waitW: null, wait: 0, MAX: 45, q: [], left: 0, all: 0, run: 0, room: 0,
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
  const L = ART25.names = art25List(w); ART25.w = w; for (const n in PAINT.img) if (n.includes('^') && L.has(n.split('^')[0])) L.add(n); // parts cut out of a sheet (pl25Cut) stay with it
  for (const n of Object.keys(PAINT.img)) if (ART25.OWN.test(n) && !L.has(n) && !(/^[de]25-/.test(n) && G.colossi && G.colossi.length)) art25Drop(n);
  PL25.tint.clear(); // tints hold on to their sheet
  for (const n of L) pimg(n);
  art25Warm();
}
/* startMission also runs while you leaf through the missions in the briefing, so the change waits until you stay on one */
function art25Start(w) { if (!V25.on || !w) return; clearTimeout(ART25.timer); ART25.timer = setTimeout(() => { if (G.world === w) art25Use(w); }, 1500); }
function art25Left() { let k = 0; for (const n of ART25.names || []) { const im = PAINT.img[n]; if (im ? !im.ok && !im.bad : true) k++; } return k; }
const art25Loading = w => V25.on && paintOn() && (ART25.w !== w || art25Left() > 0); // the menu draws no backdrop until then: it would load the flat art instead
function art25Waiting(w, dt) { // frame(): true while the drop has to wait
  if (!V25.on || !w || !paintOn()) return false; art25Use(w);
  const g = t25Waiting(w, dt); if (ART25.waitW !== w) { ART25.waitW = w; ART25.wait = 0; }
  if ((ART25.wait += dt) > ART25.MAX * (art25Left() ? 1 : 2)) return false; // a slow line: play with what is there
  if (typeof GLX !== 'undefined' && GLX.packWait && GLX.packWait() > 0) return true; // sheets are being packed: quicker in the dark than in play
  return g || art25Left() > 0 || ART25.left > 0;
}
function art25Done() { const n = ART25.names ? ART25.names.size : 0, a = ART25.all; return n ? (1 - art25Left() / n) * (a ? 0.4 + 0.6 * (1 - ART25.left / a) : 1) : 0; } // share of the art that is in, for the bar of the held drop

/* ---------- onto the card before the drop ---------- */
const ART25_MORE = ['scorch']; // shared with the top-down view and drawn in 2.5D too
function art25Zmax(c) { // height at 255 of a colour sheet's height layer, as its draw function passes it to lit25Atlas; 0: not known here
  if (c.startsWith('t25/')) { const S = T25S[c.slice(4)]; return S ? t25Hmax(c, S) : 0; }
  if (!ART25.z) { ART25.z = new Map(); for (const n in PL25.at) { const A = PL25.at[n]; if (A.f && A.f.n && !n.includes('^')) ART25.z.set(A.f.c, A.zmax); } }
  return ART25.z.get(c) || 0;
}
function art25Warm() { // everything on the list that GLX draws; also after a lost context
  if (typeof GLX === 'undefined' || !GLX.on || !ART25.names) return;
  const L = ART25.names, kit = t25KitOf(ART25.w), ground = new Set(kit ? t25Files(kit, ART25.w) : []), Q = ART25.q = []; ART25.z = null; // the ground's own materials: t25GL
  for (const n of [...L, ...ART25_MORE]) { if (ground.has(n) || n.includes('^')) continue;
    const m = /^(.*)-[nh]$/.exec(n); if (m && L.has(m[1]) && art25Zmax(m[1])) continue; // goes with its colour sheet
    const lit = L.has(n + '-n') && L.has(n + '-h') && art25Zmax(n); Q.push(lit ? [n, n + '-n', n + '-h'] : [n]); }
  ART25.all = ART25.left = Q.length; const run = ++ART25.run; for (let i = 0; i < 3; i++) art25Pump(run);
}
async function art25Pixels(im) { // decoded by a worker thread of the browser; null: GLX decodes the image itself
  try { return await createImageBitmap(await (await fetch(im.src, { cache: 'force-cache' })).blob()); } catch (e) { return null; }
}
async function art25Late(im) { // a sheet that is not on the list (flat art first drawn in play): on the card before anything draws it
  if (GLX.lost) return; const bm = await art25Pixels(im); if (bm) { if (!im.retired) GLX.warm(im, bm); bm.close(); }
}
async function art25Pump(run) {
  const rest = ms => new Promise(r => setTimeout(r, ms)), here = () => ART25.run === run;
  while (here() && ART25.q.length) {
    if (GLX.lost) { await rest(200); continue; }
    if (GLX.packWait() > 200 * 1048576) { await rest(20); continue; } // let the encoder catch up, so loading never holds all sheets unpacked at once
    if (GLX.texBytes - 0.75 * GLX.packWait() > (ART25.room || (GLX.texpack ? 1000 : 700)) * 1048576) { ART25.q.length = ART25.left = 0; return; } // full enough: the rest when it is drawn
    const k = ART25.q.findIndex(j => j.every(n => { pimg(n); const im = PAINT.img[n]; return im.ok || im.bad; })); if (k < 0) { await rest(30); continue; }
    const [J] = ART25.q.splice(k, 1), ims = J.map(n => PAINT.img[n]), ok = ims.every(im => im.ok);
    if (ok && !GLX.has(ims[0])) {
      const bm = await Promise.all(ims.map(art25Pixels));
      if (here() && !ims.some(im => im.retired)) try { art25Up(J, ims, bm); } catch (e) { console.warn('art25', J[0], e); }
      for (const b of bm) if (b) b.close();
    }
    if (!here()) return; ART25.left--; await rest(G.state !== 'play' ? 25 : G.intro && G.intro.t < 0.02 ? 0 : 80); // flat out in the dark; in play (a slow line, a lost context) one now and then
  }
}
function art25Up(J, ims, bm) {
  ims.forEach((im, i) => GLX.warm(im, bm[i]));
  if (J.length < 3) return; const on = LIT25.on; LIT25.on = lit25Enabled(); // outside a frame it may not be set yet
  try { const c = J[0], z = art25Zmax(c), cut = ART25_CUT()[c.slice(4)];
    if (cut) for (const b of pl25Cut(c.slice(4), cut[0], cut[1]) || []) { const A = PL25.at[b.n]; ART25.names.add(A.f.c); lit25Atlas(pimg(A.f.c), ims[1], ims[2], z, true); }
    lit25Atlas(ims[0], ims[1], ims[2], z);
  } finally { LIT25.on = on; }
}
const ART25_CUT = () => ({ 'ship-pad': [9, PAD25_B], 'obj-uplink': [11, UP25_B], 'prop-batbase': [12, BAT25_B] }); // platforms with standing parts (pl25Cut)
if (typeof GLX !== 'undefined') GLX.onRestore(() => { if (V25.on) art25Warm(); });
function art25Mem() { const mb = v => Math.round(v / 1048576); // for tests and the console: textures in use, MB
  let t = 0; if (T25R.gl && T25R.kit) t = (2048 * 2048 * (T25R.pk ? 1 : 4) + 1024 * 1024 * 4) * 1.34 * T25R.kit.mats.length; return { glx: mb(GLX.texBytes || 0), ground: mb(t), total: mb((GLX.texBytes || 0) + t), sheets: ART25.names ? ART25.names.size : 0 }; }
