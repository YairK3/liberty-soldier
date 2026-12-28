/* Auditor: rules and top-down art (registry: 04n-specials.js, docs/enemies.md). Its 2.5D art is in 07t-auditor25.js. */
special('auditor', { name: 'Auditor', r: 12, hp: 95, speed: 88, dmg: 42, atk: 5, color: '#8a949e', dark: '#262b31', keep: 620, armor: 0, mach: 1 }, {
  fac: 'tithe', ready: false, max: 4, weight: () => 6,
  step(a, dt, p, dx, dy, dist, pAlive) { // placeholder: walks at you and bites
    FLY.x = dx / dist; FLY.y = dy / dist; FLY.s = a.d.speed * G.diff.speed;
    if (pAlive && dist < a.r + p.r + 6 && a.atkT <= 0) { a.atkT = a.d.atk; bugHit(a.d.dmg, a); }
  },
});
