/* ===================== special enemies: shared registry (docs/enemies.md) =====================
   Every newer enemy type lives in its own files: js/04o-<id>.js (rules, sounds, top-down art) and js/07t-<id>25.js (2.5D art tables and
   drawing). special(id, stats, S) puts the unit into ALIENS with d.sp = S, and the shared code calls the hooks S has:
     fac            'bugs' | 'tithe'
     ready          false = never picked for a mission (work in progress; window.__specials still forces it)
     weight(L)      odds in the unit mix next to alienType / machType (skitters are 30-60, a spitter about 20)
     max            most of them alive at once
     tex            name patterns of sheets the mission has to load (used by the art files through specialOn)
     init(a)        a new unit
     step(a, dt, p, dx, dy, dist, pAlive, searching)   its AI while aggressive; writes FLY { x, y, s } like updateFlyer. a.state != 0 = busy
     face(a, dt, dx, dy)      its own facing; without it the faction's usual one
     hurt(a, dmg, kx, ky, quiet, pen)   before armour: returns the new damage, or 'bounce' to stop the hit
     die(a, kx, ky)           extra effects of its death (the normal ones still run)
     start(), tick(dt)        its own things in the world: reset with the mission, updated every frame
     draw(a)                  top-down body, true = drawn; corpse(d) the same for the dead body
     pick25(a)                2.5D: the function the depth queue calls for it, or null
     ground(vis), air(vis)    its things on the ground / over everything (world space, both views)
     marked(a)                true = it shows its own warning now, so the stealth SPOTTER plate stays off
     lights(L, E, vis), marks()   light and glow maps; screen-space warnings
   A mission shows at most two special types (specialRoster), so its art stays inside the memory plan (docs/25d.md). */
const SPECIALS = {};
function special(id, stats, S) { ALIENS[id] = Object.assign(stats, { sp: S }); S.id = id; S.n = 0; SPECIALS[id] = S; return S; }
/* which special types a level shows: a fixed table for the first campaign, repeating after it. window.__specials = 'a,b' (tests) wins. */
const SPECIAL_PLAN = { 3: ['sforza'], 4: ['surety'], 5: ['sforza', 'refrain'], 6: ['surety', 'auditor'], 7: ['legato', 'sforza'], 8: ['auditor', 'notary'], 9: ['refrain', 'legato'], 10: ['surety', 'notary'], 11: ['sforza', 'legato'], 12: ['surety', 'auditor'] };
const SPECIAL_NONE = [], SPECIAL_MEMO = {};
function specialRoster(level, fac) {
  const force = typeof window !== 'undefined' && window.__specials, key = level + fac + (force || '');
  if (SPECIAL_MEMO[key]) return SPECIAL_MEMO[key];
  let L = force ? force.split(',') : SPECIAL_PLAN[level > 12 ? 5 + (level - 5) % 8 : level] || SPECIAL_NONE;
  L = L.filter(id => SPECIALS[id] && SPECIALS[id].fac === (fac || 'bugs') && (force || SPECIALS[id].ready !== false));
  return SPECIAL_MEMO[key] = L;
}
function specialOn(w, id) { return !w || specialRoster(w.level, w.faction).includes(id); } // no world: everything
/* adds the special types to a weighted unit mix [[type, weight], ...] */
function specialMix(mix) {
  if (G.tut || !G.world) return;
  for (const id of specialRoster(G.level, G.faction)) { const S = SPECIALS[id]; if (S.n < (S.max || 99)) mix.push([id, S.weight ? S.weight(lvlScale(G.level)) : 6]); }
}
/* themed breaches and drops mix in a special now and then (null = the theme picks) */
function specialPick(k) {
  if (G.tut || !G.world) return null;
  const R = specialRoster(G.level, G.faction); if (!R.length || Math.random() >= k) return null;
  const id = R[(Math.random() * R.length) | 0]; return SPECIALS[id].n < (SPECIALS[id].max || 99) ? id : null;
}
function specialsStart() { for (const id in SPECIALS) { const S = SPECIALS[id]; S.n = 0; if (S.start) S.start(); } }
function specialsTick(dt) {
  for (const id in SPECIALS) SPECIALS[id].n = 0;
  for (const a of G.aliens) if (a.d.sp && a.hp > 0) a.d.sp.n++;
  for (const id in SPECIALS) if (SPECIALS[id].tick) SPECIALS[id].tick(dt);
}
function specialsDraw(hook, a, b, c) { for (const id in SPECIALS) if (SPECIALS[id][hook]) SPECIALS[id][hook](a, b, c); }
