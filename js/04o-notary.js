/* Notary: rules and top-down art (registry: 04n-specials.js, docs/enemies.md). Its 2.5D art is in 07t-notary25.js. */
special('notary', { name: 'Notary', r: 14, hp: 150, speed: 84, dmg: 8, atk: 7, color: '#7c858e', dark: '#262b31', keep: 430, armor: 0, mach: 1 }, {
  fac: 'tithe', ready: false, max: 4, weight: () => 6,
  step(a, dt, p, dx, dy, dist, pAlive) { // placeholder: walks at you and bites
    FLY.x = dx / dist; FLY.y = dy / dist; FLY.s = a.d.speed * G.diff.speed;
    if (pAlive && dist < a.r + p.r + 6 && a.atkT <= 0) { a.atkT = a.d.atk; bugHit(a.d.dmg, a); }
  },
});
