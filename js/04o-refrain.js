/* Refrain: rules and top-down art (registry: 04n-specials.js, docs/enemies.md). Its 2.5D art is in 07t-refrain25.js. */
special('refrain', { name: 'Refrain', r: 18, hp: 190, speed: 74, dmg: 12, atk: 2, color: '#b0843a', dark: '#4a3012', keep: 420, armor: 0 }, {
  fac: 'bugs', ready: false, max: 4, weight: () => 6,
  step(a, dt, p, dx, dy, dist, pAlive) { // placeholder: walks at you and bites
    FLY.x = dx / dist; FLY.y = dy / dist; FLY.s = a.d.speed * G.diff.speed;
    if (pAlive && dist < a.r + p.r + 6 && a.atkT <= 0) { a.atkT = a.d.atk; bugHit(a.d.dmg, a); }
  },
});
