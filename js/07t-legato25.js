/* Legato: art tables for both views (docs/aaa/enemy-legato.md). Three poses, each with sheets of its own on one rig: legato (tail behind),
   legatom (tail half up), legatoa (tail curled over the head). LEGART is written by tools/bake/legato-pack.py. The types are added to the
   shared tables as hidden entries, so the loaders that walk SWL and SWL25 don't fetch them on missions without a Legato. */
const LEGART = /*LEGART<*/{"t25":{},"pk":{},"top":{}}/*>LEGART*/;
(() => {
  const hide = (o, k, v) => Object.defineProperty(o, k, { value: v, enumerable: false, configurable: true, writable: true });
  for (const t in LEGART.t25) { const L = LEGART.t25[t]; for (const l in L) if (L[l].c) L[l].nm = 'sw25-' + t + '-' + l; if (!L.rig) L.rig = LEGART.t25.legato.rig; hide(SWL25.types, t, L); }
  Object.assign(SW25PK, LEGART.pk);
  for (const t in LEGART.top) { const L = LEGART.top[t]; if (!L.rig) L.rig = LEGART.top.legato.rig; hide(SWL.types, t, L); hide(SWT, t, L.rig); }
  if (LEGART.t25.legato) for (const t of ['legatom', 'legatoa']) SW25RIG[t] = sw25Rig('legato'); // the same object: a change of pose must not reset the feet
})();
(window.PAINT_SETS = window.PAINT_SETS || []).push({ name: 'legato25', files: (b, w) => {
  if (!P25.on || (w && w.faction && w.faction !== 'bugs') || !specialOn(w, 'legato')) return [];
  const f = [], lit = typeof lit25Ctx === 'function'; for (const t in LEGART.t25) { const L = LEGART.t25[t]; for (const l in L) if (L[l].c && (l.length === 1 || lit)) f.push(L[l].nm); } return f;
} });
function legLoad() { if (V25.on || !G.world || (G.world.faction || 'bugs') !== 'bugs' || !specialOn(G.world, 'legato')) return; legSprites(); pimg('sw-legs-a'); for (const t in LEGART.top) for (const l in LEGART.top[t]) if (LEGART.top[t][l].c) pimg('sw-' + t + '-' + l); } // top-down: asked for as the mission starts
