/* Surety: rules and top-down art (registry: 04n-specials.js, docs/enemies.md). Its 2.5D art is in 07t-surety25.js. */
special('surety', { name: 'Surety', r: 18, hp: 300, speed: 58, dmg: 20, atk: 1.6, color: '#7c858e', dark: '#262b31', armor: 1, front: 4, back: 0, mach: 1, hvy: 1 }, {
  fac: 'tithe', ready: false, max: 4, weight: () => 6,
  step(a, dt, p, dx, dy, dist, pAlive) { // placeholder: walks at you and bites
    FLY.x = dx / dist; FLY.y = dy / dist; FLY.s = a.d.speed * G.diff.speed;
    if (pAlive && dist < a.r + p.r + 6 && a.atkT <= 0) { a.atkT = a.d.atk; bugHit(a.d.dmg, a); }
  },
});
