/* 2.5D Swarm (tilted camera). Off unless the 2.5D switch is on; today's game never calls into this file.
   Projection (provisional until docs/25d.md lands on main, which then wins): orthographic camera at a fixed heading, pitched
   P25.pitch above the horizon. A world point (x, y, z) is drawn at (x, y*sin(p) - z*cos(p)) in the world-unit drawing frame.
   Atlases are baked by `node tools/bake/swarm-run.mjs tilt=55` (see docs/aaa/swarm25.md); SWL25 is rewritten by the baker:
   per type r / f (rear, front layers), g (glow, half res), s (ground shadow), d (corpse, 16 yaws); each { c: cell px,
   w: cell span in hitbox radii, ay: the ground point's height in the cell (0 top .. 1 bottom); x is always the cell centre }. */
const P25 = window.P25 || (window.P25 = { on: false, pitch: 55 * Math.PI / 180 });
if (P25.sp == null) { P25.sp = Math.sin(P25.pitch); P25.cp = Math.cos(P25.pitch); }
const p25y = (y, z) => y * P25.sp - (z || 0) * P25.cp; // drawing-frame y of a world point
const SWL25 = /*SWL25<*/{}/*>SWL25*/;
