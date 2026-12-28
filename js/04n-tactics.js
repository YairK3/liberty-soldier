/* ===================== group tactics, shared by both factions (docs/enemies.md) =====================
   tactSteer runs once per frame for every hunting ground unit that isn't busy, after its own AI chose a direction. Returning true replaces
   the direction with TAC.x, TAC.y (unit vector or 0, 0), the speed with TAC.s and the place it is walking to with TAC.gx, TAC.gy (the
   route finder goes there). */
const TAC = { x: 0, y: 0, s: 0, gx: 0, gy: 0 };
function tactStart() {}
function tactTick(dt) {}
function tactSteer(a, dt, p, dx, dy, dist, wx, wy, spd) { return false; }
