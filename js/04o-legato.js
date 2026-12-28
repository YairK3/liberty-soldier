/* Legato: rules and top-down art (registry: 04n-specials.js, docs/enemies.md). Its 2.5D art is in 07t-legato25.js. */
special('legato', { name: 'Legato', r: 16, hp: 130, speed: 105, dmg: 14, atk: 3.2, color: '#a8885a', dark: '#40301c', keep: 260, armor: 0 }, {
  fac: 'bugs', ready: false, max: 4, weight: () => 6,
  step(a, dt, p, dx, dy, dist, pAlive) { // placeholder: walks at you and bites
    FLY.x = dx / dist; FLY.y = dy / dist; FLY.s = a.d.speed * G.diff.speed;
    if (pAlive && dist < a.r + p.r + 6 && a.atkT <= 0) { a.atkT = a.d.atk; bugHit(a.d.dmg, a); }
  },
});
