// The render passes of one frame, seen from the GL calls (tools/shots/capture.mjs passes=1 uses this; same on any machine).
// Per pass: target, size, samples, how it starts (clear, or load = the old contents are read back), what it keeps, draws and
// pixels filled. `traffic` is a model of what a tile-based GPU (every Apple chip) moves for it: loads + stores + resolves,
// uncompressed. Also every render target alive and its memory.
export const passesInit = () => {
  const P = WebGL2RenderingContext.prototype, R = window.__passes = { log: null, tex: new Map(), rb: new Map(), fbo: new Map() };
  let tex = null, rb = null, fb = null, rd = null, dr = null, vb = null, ib = null, unit = 0, scis = false, sbox = null, vp = null; const units = [];
  const BPP = { [P.RGBA8]: 4, [P.DEPTH24_STENCIL8]: 8, [P.STENCIL_INDEX8]: 1 }; // Metal has no packed 24+8 format on Apple chips: 32-bit float depth + stencil, padded
  const w = (k, f) => { const o = P[k]; P[k] = function (...a) { const r = o.apply(this, a); f.call(this, a, r); return r; }; };
  w('activeTexture', a => { unit = a[0]; });
  w('bindTexture', a => { units[unit] = tex = a[1]; });
  w('texStorage2D', a => { if (tex) R.tex.set(tex, { w: a[3], h: a[4], n: 1, bpp: BPP[a[2]] || 4 }); });
  w('deleteTexture', a => R.tex.delete(a[0]));
  w('bindRenderbuffer', a => { rb = a[1]; });
  w('renderbufferStorage', a => R.rb.set(rb, { w: a[2], h: a[3], n: 1, bpp: BPP[a[1]] || 4 }));
  w('renderbufferStorageMultisample', a => R.rb.set(rb, { w: a[3], h: a[4], n: a[1], bpp: BPP[a[2]] || 4 }));
  w('deleteRenderbuffer', a => R.rb.delete(a[0]));
  w('framebufferTexture2D', a => { const f = R.fbo.get(fb) || {}; f.c = a[3]; R.fbo.set(fb, f); });
  w('framebufferRenderbuffer', a => { const f = R.fbo.get(fb) || {}; if (a[1] === P.COLOR_ATTACHMENT0) f.c = a[3]; else f.s = a[3]; R.fbo.set(fb, f); });
  w('bindFramebuffer', a => { if (a[0] === P.READ_FRAMEBUFFER) rd = a[1]; else { if (a[0] === P.FRAMEBUFFER) rd = a[1]; fb = dr = a[1]; } });
  w('enable', a => { if (a[0] === P.SCISSOR_TEST) scis = true; }); w('disable', a => { if (a[0] === P.SCISSOR_TEST) scis = false; });
  w('scissor', a => { sbox = a; }); w('viewport', a => { vp = a; });
  w('bufferData', a => { if (typeof a[1] !== 'object') return; const s = a[1].slice(a[3] || 0, a[4] ? (a[3] || 0) + a[4] : undefined); if (a[0] === P.ARRAY_BUFFER) vb = s; else ib = s; });
  const size = o => o && (R.tex.get(o) || R.rb.get(o));
  const pass = () => { const L = R.log; let q = L[L.length - 1]; if (q && q.f === dr && !q.end) return q; const f = R.fbo.get(dr) || {}, c = size(f.c) || { w: vp[2], h: vp[3], n: 1, bpp: 4 };
    q = { f: dr, w: c.w, h: c.h, n: c.n, s: size(f.s) || null, cl: false, scl: false, inv: 0, draws: 0, px: 0, t: L.t }; L.push(q); return q; };
  w('clear', function (a) { if (!R.log) return; const n = R.log.length, q = pass(), full = !scis || (sbox[0] <= 0 && sbox[1] <= 0 && sbox[2] >= q.w && sbox[3] >= q.h); if (full && !q.draws) { if (a[0] & P.COLOR_BUFFER_BIT) q.cl = true; if (a[0] & P.STENCIL_BUFFER_BIT) q.scl = true; } });
  w('invalidateFramebuffer', a => { if (!R.log) return; const q = R.log[R.log.length - 1]; if (q && q.f === dr && !q.end) for (const x of a[1]) q.inv |= x === P.COLOR_ATTACHMENT0 ? 1 : 2; });
  w('blitFramebuffer', () => { if (!R.log) return; const L = R.log, f = R.fbo.get(rd) || {}, d = R.fbo.get(dr) || {}, c = size(f.c) || { w: 0, h: 0, n: 1, bpp: 4 }; L.push({ blit: true, end: true, f: rd, to: dr, w: c.w, h: c.h, n: c.n, t: L.t }); });
  w('drawElements', function (a) { if (!R.log) return; const q = pass(), W = vp[2], H = vp[3]; q.draws++; let A = 0; // area of every triangle inside the target
    for (let i = 0; i < a[1]; i += 3) { let p = [0, 1, 2].map(k => [vb[ib[i + k] * 8], vb[ib[i + k] * 8 + 1]]);
      for (const [ax, lim, sg] of [[0, 0, 1], [0, W, -1], [1, 0, 1], [1, H, -1]]) { const o = [], d = v => (v[ax] - lim) * sg; for (let k = 0; k < p.length; k++) { const u = p[k], v = p[(k + 1) % p.length], du = d(u), dv = d(v); if (du >= 0) o.push(u); if ((du >= 0) !== (dv >= 0)) { const t = du / (du - dv); o.push([u[0] + (v[0] - u[0]) * t, u[1] + (v[1] - u[1]) * t]); } } p = o; if (!p.length) break; }
      let s = 0; for (let k = 0; k < p.length; k++) { const u = p[k], v = p[(k + 1) % p.length]; s += u[0] * v[1] - v[0] * u[1]; } A += Math.abs(s) / 2; }
    q.px += A; });
};
/* runs in the page: draws one frame and returns the table */
export const passesFrame = () => {
  const R = window.__passes, name = new Map([[null, 'screen']]), tn = new Map();
  const reg = () => { const add = (n, s) => { if (s && s.tex) for (const k of ['fbo', 'ms', 'fbo2']) if (s[k]) { name.set(s[k], n); const f = R.fbo.get(s[k]); if (f) for (const j of ['c', 's']) if (f[j]) tn.set(f[j], n); } };
    add('MAIN', GLX.main); for (const k of ['light', 'glow', 'g2', 'g4', 'g8', 'caR', 'caC']) add(k, FX[k]); for (const k of ['air', 'b4', 'b8', 'b16', 'gfin']) add(k, ATM[k]); for (const k in ATM_C) add('layer ' + k, ATM_C[k].c); add('NH', LIT25.nh); add('shadows', LIT25.sh); add('puffs/2', FX25.half); add('sky/2', SKY25.low); };
  const L = R.log = []; G.t += 1 / 60; updateHUD(1 / 60); draw(1 / 60); R.log = null; reg();
  const mb = v => v / 1048576, out = []; let tot = 0, px = 0, spx = 0, np = 0, nr = 0;
  for (const q of L) { const c = q.w * q.h * q.n * 4, nm = name.get(q.f) || q.w + 'x' + q.h;
    if (q.blit) { const t = c + q.w * q.h * 4; tot += t; nr++; out.push((q.n > 1 ? 'resolve ' : 'copy ') + nm + ' -> ' + (name.get(q.to) || 'copy') + ' ' + q.w + 'x' + q.h + '  traffic ' + mb(t).toFixed(1)); continue; }
    const s = q.s ? q.w * q.h * q.n * q.s.bpp : 0, t = (q.cl ? 0 : c) + (q.inv & 1 ? 0 : c) + (q.scl ? 0 : s) + (q.inv & 2 ? 0 : s);
    tot += t; np++; px += q.px; if (q.n > 1) spx += q.px;
    out.push('pass ' + nm.padEnd(10) + ' ' + q.w + 'x' + q.h + (q.n > 1 ? ' x' + q.n : '') + (q.s ? ' +s' : '') + '  ' + (q.cl ? 'clear' : 'load') + (q.inv & 1 ? ', dropped' : '') + '  draws ' + q.draws + '  fill ' + (q.px / 1e6).toFixed(2) + ' MP  traffic ' + mb(t).toFixed(1)); }
  const mem = {}; let M = 0; for (const m of [R.tex, R.rb]) for (const [o, s] of m) { const n = tn.get(o) || 'other', b = s.w * s.h * s.n * s.bpp; mem[n] = (mem[n] || 0) + b; if (n !== 'other') M += b; }
  return { rows: out, sum: { passes: np, resolvesAndCopies: nr, fillMP: +(px / 1e6).toFixed(1), msaaFillMP: +(spx / 1e6).toFixed(1), trafficMB: +mb(tot).toFixed(0), targetsMB: +mb(M).toFixed(0), lights: LIT25.n }, mem: Object.entries(mem).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + mb(v).toFixed(1)).join(', ') };
};
