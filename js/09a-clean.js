/* The battlefield is kept clean. What may be drawn over the world during a mission (Yair, 2027-01-02: no rings, no names, no descriptions):

   nothing   no words, names, distances, numbers, health bars, timers, outlines, dashed lines, brackets, arrows or rings on or around the soldier, enemies
             and objects. An object shows its state in its own art and light: a lamp, a screen, a flame, smoke, a moving part.
   the key   wPrompt(x, y, rank) (09c-markers): one bare keycap over the one thing the use key works on now.
   danger    the ground about to be hit: dangerSpot / dangerLane, a soft red glow with no edge line, stronger as the hit comes closer. One per attack.
   a place   a zone you have to stand in, only while it is counting: groundGlow, a faint pool of light.
   aim       where your throw or stratagem will land, only while you aim it: groundGlow or dangerSpot.

   All of them take world units and draw in the frame that is current: pass `scr` = true from a screen-space pass (drawTelegraphs and later), leave it out in
   the world pass. Ground height is added here. tests/clean.mjs fails on any text drawn by the world passes. */
const CLEAN = { spot: new Map(), lane: new Map() };
const DANGER_RGB = '255,58,30';
function cleanSpr(map, rgb, draw) { let c = map.get(rgb); if (c) return c; if (map.size > 24) map.clear(); c = fxCanvas(128, 128); draw(c.getContext('2d')); map.set(rgb, c); return c; }
function cleanSpot(rgb) { // an even disc whose last fifth fades out, so its size can be read without an outline
  return cleanSpr(CLEAN.spot, rgb, g => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(' + rgb + ',.72)'); q.addColorStop(0.72, 'rgba(' + rgb + ',1)'); q.addColorStop(0.88, 'rgba(' + rgb + ',.5)'); q.addColorStop(1, 'rgba(' + rgb + ',0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); });
}
function cleanLane(rgb) { // a strip, soft along both sides and at the far end
  return cleanSpr(CLEAN.lane, rgb, g => {
    const q = g.createLinearGradient(0, 0, 0, 128); for (const [o, a] of [[0, 0], [0.16, 0.7], [0.3, 1], [0.7, 1], [0.84, 0.7], [1, 0]]) q.addColorStop(o, 'rgba(' + rgb + ',' + a + ')'); g.fillStyle = q; g.fillRect(0, 0, 128, 128);
    g.globalCompositeOperation = 'destination-in'; const e = g.createLinearGradient(0, 0, 128, 0); for (const [o, a] of [[0, 0], [0.08, 1], [0.86, 1], [1, 0]]) e.addColorStop(o, 'rgba(0,0,0,' + a + ')'); g.fillStyle = e; g.fillRect(0, 0, 128, 128);
  });
}
/* a soft pool of colour of radius r on the ground at x, y; a = strength 0..1 */
function groundGlow(x, y, r, rgb, a, scr) {
  if (a <= 0.01 || r <= 0) return; const ga = ctx.globalAlpha, op = ctx.globalCompositeOperation; ctx.globalAlpha = ga * Math.min(1, a); ctx.globalCompositeOperation = 'source-over';
  if (scr) { const R = r * SCALE; ctx.drawImage(cleanSpot(rgb), w2sx(x) - R, w2sy(y, groundZ(x, y)) - R * V25.KY, R * 2, R * 2 * V25.KY); } else ctx.drawImage(cleanSpot(rgb), x - r, y + v25Flat(x, y) - r, r * 2, r * 2);
  ctx.globalAlpha = ga; ctx.globalCompositeOperation = op;
}
/* the same as a strip: from x, y along angle ang, len long, half wide to each side */
function groundLane(x, y, ang, len, half, rgb, a, scr) {
  if (a <= 0.01) return; const op = ctx.globalCompositeOperation; ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha *= Math.min(1, a);
  if (scr) { ctx.translate(w2sx(x), w2sy(y, groundZ(x, y))); ctx.scale(SCALE, SCALE * V25.KY); } else ctx.translate(x, y + v25Flat(x, y));
  ctx.rotate(ang); ctx.drawImage(cleanLane(rgb), 0, -half, len, half * 2); ctx.restore(); ctx.globalCompositeOperation = op;
}
/* ground about to be hit: k = 0 (just announced) .. 1 (hits now) */
const dangerK = (k, r) => (0.17 + 0.28 * Math.max(0, Math.min(1, k))) * (r > 130 ? Math.max(0.5, 130 / r) : 1); // a big area is fainter, or it would tint the whole screen
function dangerSpot(x, y, r, k, scr) { groundGlow(x, y, r, DANGER_RGB, dangerK(k, r), scr); }
function dangerLane(x, y, ang, len, half, k, scr) { groundLane(x, y, ang, len, half, DANGER_RGB, dangerK(k), scr); }
