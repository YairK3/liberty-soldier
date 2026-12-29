// Shared by the moments-*.js scenes (they start with `const L = await momentsLog();`): writes down which recording started when, next to what the game did.
window.momentsLog = async () => {
  const T0 = performance.now(), t = () => +((performance.now() - T0) / 1000).toFixed(3), R = window.__report = { s: [], g: [], bad: [] };
  const smp = AU.kit.smp; AU.kit.smp = (g, v, r, d, ...a) => { const ok = smp(g, v, r, d, ...a); if (g.startsWith('mo_')) (ok ? R.s : R.bad).push([t(), g.slice(3), +(r || 1).toFixed(2), +(d || 0).toFixed(2)]); return ok; };
  R.wrap = n => { const f = window[n]; window[n] = function (...a) { R.g.push([t(), n]); return f.apply(this, a); }; }; R.t = t; R.loops = {}; const loop = AU.loop;
  AU.loop = (n, v, ...a) => { if (n.startsWith('mo')) { const o = R.loops[n] = R.loops[n] || [t(), 0, 0]; o[1] = t(); o[2] = Math.max(o[2], +v.toFixed(2)); } return loop(n, v, ...a); };
  R.watch = (n, f) => { let was = f(); setInterval(() => { const v = f(); if (v !== was) { R.g.push([t(), n + '=' + v]); was = v; } }, 8); }; return R;
};
