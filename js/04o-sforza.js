/* Sforzando: rules and top-down art (registry: 04n-specials.js, docs/enemies.md). Its 2.5D art is in 07t-sforza25.js. */
special('sforza', { name: 'Sforzando', r: 13, hp: 60, speed: 165, dmg: 40, atk: 1, color: '#d8742a', dark: '#5a2410', armor: 0 }, {
  fac: 'bugs', ready: false, max: 4, weight: () => 6,
  step(a, dt, p, dx, dy, dist, pAlive) { // placeholder: walks at you and bites
    FLY.x = dx / dist; FLY.y = dy / dist; FLY.s = a.d.speed * G.diff.speed;
    if (pAlive && dist < a.r + p.r + 6 && a.atkT <= 0) { a.atkT = a.d.atk; bugHit(a.d.dmg, a); }
  },
});
