'use strict';
/* Gear kit: how a pack of new gear plugs into the game without editing the big files. Read docs/gear-kit.md first.
   A pack is two files: js/05g-<pack>.js (rules and drawing, loaded before 06-mission) and js/13-<pack>.js (menus and icons, loaded after 10f-bridge).
   GEAR hooks are plain function lists; hot paths pay one empty-array check when nothing is registered.
     gearOn(event, fn)              register
     gearRun(event, a, b, c, d)     call all
     gearAny(event, a, b, c, d)     first truthy answer, else false
     gearMul(event, a, b, c, d)     product of all answers (an answer of undefined counts as 1)
     gearSum(event, a, b, c, d)     sum of all answers
     gearVal(event, v, a, b, c, d)  pass a value through every fn(v, a, b, c, d) */
const GEAR = { on: {}, sets: [], sheets: [] };
const GEAR_NONE = [];
function gearOn(ev, fn) { (GEAR.on[ev] || (GEAR.on[ev] = [])).push(fn); }
function gearRun(ev, a, b, c, d) { const L = GEAR.on[ev] || GEAR_NONE; for (let i = 0; i < L.length; i++) L[i](a, b, c, d); }
function gearAny(ev, a, b, c, d) { const L = GEAR.on[ev] || GEAR_NONE; for (let i = 0; i < L.length; i++) { const r = L[i](a, b, c, d); if (r) return r; } return false; }
function gearMul(ev, a, b, c, d) { const L = GEAR.on[ev] || GEAR_NONE; let m = 1; for (let i = 0; i < L.length; i++) { const r = L[i](a, b, c, d); if (r != null) m *= r; } return m; }
function gearSum(ev, a, b, c, d) { const L = GEAR.on[ev] || GEAR_NONE; let m = 0; for (let i = 0; i < L.length; i++) m += L[i](a, b, c, d) || 0; return m; }
function gearVal(ev, v, a, b, c, d) { const L = GEAR.on[ev] || GEAR_NONE; for (let i = 0; i < L.length; i++) v = L[i](v, a, b, c, d); return v; }

/* add stratagems after the last entry of the same category; cost { c, r } makes them locked until bought. */
function gearCallins(list, cost) {
  for (const c of list) {
    const clash = CALLINS.find(o => o.code && (o.code.startsWith(c.code) || c.code.startsWith(o.code)));
    if (clash) console.warn('gear: code of', c.id, 'clashes with', clash.id);
    let at = -1; CALLINS.forEach((o, i) => { if (o.cat === c.cat && !o.bonus) at = i; });
    CALLINS.splice(at < 0 ? CALLINS.length : at + 1, 0, c); CALLIN_BY_ID[c.id] = c;
  }
  Object.assign(UNLOCK_COST, cost || {});
}

/* Lures: anything enemies should walk to and attack instead of the soldier. q = { x, y, r, life, bite(a) }; gearLureArea(q, R, max)
   marks enemies within R (call it every half second or so), updateAliens moves them through gearLure. Bosses and callers ignore lures. */
const GLURE = { x: 0, y: 0, s: 0 };
function gearLureArea(q, R, max) {
  let n = 0;
  queryAliens(q.x, q.y, R);
  for (let i = 0; i < nearN; i++) {
    const a = G.aliens[NEAR[i]];
    if (a.hp <= 0 || a.colo || a.alpha || a.big || a.type === 'titan' || a.calling > 0 || a.under || a.tut || d2(a.x, a.y, q.x, q.y) > R * R) continue;
    if (max && n >= max && a.glure !== q) continue;
    a.glure = q; n++;
  }
  return n;
}
function gearLure(a, dt) {
  const q = a.glure;
  if (!q || q.gone || q.life <= 0) { a.glure = null; return false; }
  const dx = q.x - a.x, dy = q.y - a.y, d = Math.hypot(dx, dy) || 1, reach = a.r + (q.r || 12) + 4;
  a.ang += angDiff(a.ang, Math.atan2(dy, dx)) * Math.min(1, dt * 8);
  GLURE.s = d < reach ? 0 : a.d.speed * G.diff.speed; GLURE.x = dx / d; GLURE.y = dy / d;
  if (d < reach + 6 && a.atkT <= 0) { a.atkT = a.d.atk || 1; if (q.bite) q.bite(a); }
  return true;
}
