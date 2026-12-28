/* Sforzando: art tables and drawing for both views (docs/aaa/enemy-sforza.md). The sheets are baked by swarm-run.mjs from tools/bake/swarm-sforza.js and load
   only on missions whose roster has it (specialOn); the tilted ones only while V25.on. SF_ART is written by tools/swarm25/pack-sforza.py.
   sforza = at rest, sforza1..3 = the same body with the sac filling: extra body sheets, not units. Everything else (planted legs, gait, corpse,
   body in the air, hurt flash) is the Swarm's own drawing code, told for the length of one call that the bug is of that type. */
const SF_ART = /*SF<*/{"t25":{},"pk":{},"t0":{}}/*>SF*/;
const SF_TY = ['sforza', 'sforza1', 'sforza2', 'sforza3'];
{ const A = SF_ART, own = /^sw(25)?-sforza/;
  for (const t in A.t25) { const L = SWL25.types[t] = A.t25[t]; for (const l in L) if (L[l].c) L[l].nm = 'sw25-' + t + '-' + l; if (!L.rig) L.rig = A.t25.sforza.rig; }
  Object.assign(SW25PK, A.pk);
  for (const t in A.t0) { const L = SWL.types[t] = A.t0[t]; if (!L.rig) L.rig = A.t0.sforza.rig; SWT[t] = L.rig; }
  for (let i = 1; i < 4; i++) Object.defineProperty(ALIENS, SF_TY[i], { value: ALIENS.sforza, enumerable: false }); // the drawing code looks sizes up by type
  // the swell sheets go with the unit, and nothing of it loads on other missions
  for (const S of window.PAINT_SETS) if (S.name === 'bugs' || S.name === 'swarm25') { const f0 = S.files; S.files = (b, w) => { const f = f0(b, w).filter(n => !own.test(n)); if (S.name === 'swarm25' ? !P25.on || (w && w.faction && w.faction !== 'bugs') : false) return f; if (w ? (w.faction || 'bugs') === 'bugs' && specialOn(w, 'sforza') : S.name === 'swarm25') f.push(...sfSheets(S.name === 'swarm25')); return f; }; }
}
function sfSheets(tilted) {
  const o = [], A = tilted ? SF_ART.t25 : SF_ART.t0, lit = typeof lit25Ctx === 'function';
  for (const t in A) for (const l in A[t]) if (A[t][l].c && (l.length === 1 || lit)) o.push((tilted ? 'sw25-' : 'sw-') + t + '-' + l);
  return o;
}
function sfFrame(a) { return SF_TY[Math.max(0, Math.min(3, Math.round((a.sw || 0) * 3)))]; }
/* the stance: braced feet stand wider and the body sits lower. The rig is shared by all four sheets, so it is set for each draw */
const SF_REST = { fx: [1.12, 0.12, -1.0], fy: [1.02, 1.4, 1.12] }, SF_DUG = { fx: [1.42, 0.14, -1.34], fy: [1.3, 1.78, 1.42] };
function sfRig(T, a) { const D = a.state === 1 ? SF_DUG : SF_REST; T.fx = D.fx; T.fy = D.fy; T.brf = a.state === 1 || a.doom > 0 ? 34 : 3.4; T.br = 0.03 + 0.04 * (a.sw || 0); }
function sfDraw25(a) {
  const T = sw25Rig('sforza'); if (!T) return drawAlien(a);
  for (let i = 1; i < 4; i++) SW25RIG[SF_TY[i]] = T; sfRig(T, a);
  const t = sfFrame(a); a.type = t !== 'sforza' && sw25Ok(t) ? t : 'sforza';
  drawAlien(a); sw25Hook(sfInner25, a, v25Z(a)); a.type = 'sforza';
}
/* the light inside the sac: the rear sheet once more, added, throbbing with a.sfP */
function sfGlowK(a) { const pu = 0.5 + 0.5 * Math.sin(a.sfP || 0); return Math.min(0.85, 0.06 + (a.sfG || 0) * (0.1 + 0.2 * pu) + (a.sw || 0) * (0.12 + 0.4 * pu)); }
function sfInner25(g, a) {
  const L = SWL25.types[a.type], S = a.s25; if (!S || S.j < 0 || a.emerge > 0 || !sw25Ok(a.type) || !L.r) return false;
  const im = pimg('sw25-' + a.type + '-g'); if (!im) return false; const W = L.g.w * a.r, ga = g.globalAlpha, go = g.globalCompositeOperation;
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = ga * sfGlowK(a); sw25Put(g, im, L.g.nm, S.j, 8, L.g.c, S.X - W / 2, S.Y - L.g.ay * W, W); g.globalAlpha = ga; g.globalCompositeOperation = go; return true;
}
{ const S = SPECIALS.sforza;
  S.pick25 = a => P25.on && sw25Ok('sforza') ? sfDraw25 : null;
  S.corpse = d => paintCorpse(d, G.t - d.t0); // top-down: the empty sac and torn legs
  S.draw = a => { // top-down
    if (V25.on || !swOk('sforza')) return false;
    const T = SWT.sforza, t = sfFrame(a), jo = bugJolt(a, a.r); sfRig(T, a); a.type = t !== 'sforza' && swOk(t) ? t : 'sforza';
    const ok = swarmAlien(a, jo); if (ok) sfInner(a, jo); a.type = 'sforza'; if (ok) drawAlienMarks(a); return ok; };
}
function sfInner(a, jo) {
  if (a.emerge > 0) return; const X = SWL.types[a.type].x, im = pimg('sw-' + a.type + '-x'); if (!im) return;
  const i = pIdx(a.ang), th = i / 32 * TAU, S = X.w * a.r, ga = ctx.globalAlpha, go = ctx.globalCompositeOperation;
  ctx.save(); ctx.translate(a.x + jo.x, a.y + jo.y); ctx.rotate(a.ang - th); ctx.translate(Math.cos(th) * X.x * a.r, Math.sin(th) * X.x * a.r); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = ga * sfGlowK(a);
  ctx.drawImage(im, (i & 7) * X.c, (i >> 3) * X.c, X.c, X.c, -S / 2, -S / 2, S, S); ctx.restore(); ctx.globalAlpha = ga; ctx.globalCompositeOperation = go;
}
