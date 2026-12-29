/* Landmarks of the frost planet (2.5D view; levels 3, 6, 9, 12). Placement, fading, shadows and loading are in 07t-marks25.js.
     blades   the Crown: giant see-through ice blades, lit from inside at the root
     beast    the Sleeper: a six-legged beast frozen in mid-stride inside a block of clear ice, only its tusks in the open
     tower    the Needle: a stone tower cut right through by the wind, under a cap of snow
     arch     the Ice Gate: an arch from one rock to another; you walk under it
     glacier  the Blue Wall: the front of a glacier, just past the north border
     falls    the Still Falls: the same ice with a waterfall that froze as it fell
     ship     the bow of a destroyer driven into the ice outside the map; one lamp on its mast still blinks
   All looks only. The light they give is cold blue and steady: nothing here hurts.
   Art: tools/bake/frostmarks25.js -> assets/painted/t25/lm-fr-*, then node tools/bake/t25-table.mjs. */
/* T25S: written by tools/bake/t25-table.mjs */
Object.assign(T25S, {
  'lm-fr-arch': { c: [1448,824], cols: 1, u: 2.9, hz: 220, g: 1, s: [666,332, 1, 260, 222], v: [[725, 565.5, 36, 191]] },
  'lm-fr-beast': { c: [1152,1128], cols: 1, u: 3.5, hz: 190, g: 1, s: [478,320, 1, 175, 210], v: [[577.5, 717.5, 98, 135]] },
  'lm-fr-blades': { c: [1048,1040], cols: 1, u: 3.5, hz: 260, g: 1, s: [491,349, 1, 160, 239], v: [[525, 763, 76, 241]] },
  'lm-fr-falls': { c: [1816,1008], cols: 1, u: 2.8, hz: 230, g: 1, s: [823,380, 1, 335, 270], v: [[910, 756, 210, 194]] },
  'lm-fr-glacier': { c: [1816,992], cols: 1, u: 2.8, hz: 230, g: 1, s: [823,380, 1, 335, 270], v: [[910, 756, 210, 192]] },
  'lm-fr-ship': { c: [1528,976], cols: 1, u: 2.8, hz: 240, g: 1, s: [724,410, 1, 285, 300], v: [[770, 602, 225, 128]] },
  'lm-fr-tower': { c: [832,1128], cols: 1, u: 3.5, hz: 290, g: 1, s: [447,362, 1, 125, 252], v: [[402.5, 840, 58, 268]] },
});
/* end T25S */
const FM25_ICE = '86,176,255', FM25_LAMP = [93, -42, 129]; // where the ship's lamp hangs (printed by the baker)
const fm25Glow = k => o => k * (0.22 + 0.78 * DN.dark) * (1 + 0.07 * Math.sin(G.t * 0.6 + o.ph)); // hardly there by day, a slow breath at night
/* sun or lamp light caught by a facet: a few points that flash up and die again. P = [x, y, z, ...] at scale 1 */
function fm25Glint(P) {
  return (o, q, z, a) => { if (!g25On()) return; const s = lightSprite('215,238,255'), k = q.k; ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < P.length; i += 3) { const u = (G.t * 0.23 + i * 0.619 + o.ph) % 1; if (u > 0.16) continue; const f = Math.sin(u / 0.16 * Math.PI), w = 1.2 + 0.8 * f, l = (9 + 8 * f) * k; ctx.save(); v25Up(ctx, q.x + P[i] * k, q.y + P[i + 1] * k, z + P[i + 2] * k); ctx.globalAlpha = a * f * (0.85 - 0.35 * DN.dark); ctx.drawImage(s, -l, -w * 1.4, l * 2, w * 2.8); ctx.drawImage(s, -w * 1.4, -l, w * 2.8, l * 2); ctx.restore(); }
    ctx.restore(); };
}
/* loose snow blown off an edge */
function fm25Drift(o, rate, dt, x, y, z, w) { for (let i = am25N(rate, dt); i > 0; i--) { const k = o.k, q = fx25Puff(o.x + (x + rand(-w, w)) * k, o.y + y * k, z * k, rand(4, 16), rand(-3, 5), rand(-9, -2), rand(2, 3.4), rand(5, 9), rand(20, 34), 196, 212, 232, 0.20); q.wind = 1.6; q.drag = 0.1; q.fin = 0.3; q.fout = 0.5; } }
/* the lamp: two short flashes, then dark */
const fm25Blink = o => { const u = (G.t + o.ph) % 2.6; return u < 0.16 ? 1 : u > 0.32 && u < 0.5 ? 0.8 : u < 0.9 ? Math.max(0, 0.8 - (u - 0.5) * 6) * (u > 0.5 ? 1 : 0) : 0; };
function fm25Lamp(o, q, z, a) { const f = fm25Blink(o); if (f <= 0) return; const L = FM25_LAMP, k = q.k; ctx.save(); v25Up(ctx, q.x + L[0] * k, q.y + L[1] * k, z + L[2] * k); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a * f; const r = 26 * k; ctx.drawImage(lightSprite('255,64,36'), -r, -r, r * 2, r * 2); ctx.drawImage(lightSprite('255,214,190'), -r * 0.22, -r * 0.22, r * 0.44, r * 0.44); ctx.restore(); }
const fm25ShipLights = [{ x: FM25_LAMP[0], y: FM25_LAMP[1] + 30, z: FM25_LAMP[2], r: 300, c: '255,70,40', a: 0 }, { x: -30, y: 74, z: 26, r: 220, c: FM25_ICE, a: 0.44 }];
marks25Add('frost', { gap: 850, kinds: [
  { id: 'blades', cls: 'rock', n: 'lm-fr-blades', size: [46, 100], max: 2, glow: fm25Glow(0.30), draw: fm25Glint([-4, -14, 246, 40, -30, 196, -52, -18, 150, 18, 26, 96, 60, 2, 104]),
    lights: [{ x: 0, y: 46, z: 40, r: 290, c: FM25_ICE, a: 0.85 }] },
  { id: 'beast', cls: 'rock', n: 'lm-fr-beast', size: [62, 112], max: 1, glow: fm25Glow(0.26), draw: fm25Glint([-60, 40, 100, 20, 70, 96, 70, 40, 90, -20, -30, 140]),
    lights: [{ x: -10, y: 104, z: 40, r: 300, c: FM25_ICE, a: 0.71 }], live(o, dt) { if (g25On() && dt) fm25Drift(o, 1.2, dt, 10, -20, 134, 50); } },
  { id: 'tower', cls: 'rock', n: 'lm-fr-tower', size: [38, 76], max: 2, live(o, dt) { if (g25On() && dt) fm25Drift(o, 2.4, dt, 22, 0, 252, 20); } },
  { id: 'arch', cls: 'span', n: 'lm-fr-arch', spans: [{ i: 0, dx: 284, dy: 0, foot: 34 }], size: [34, 100], max: 2, flat: 8, glow: fm25Glow(0.26), draw: fm25Glint([-120, 0, 110, 124, 6, 92, 10, 0, 160]),
    lights: [{ x: -130, y: 40, z: 40, r: 230, c: FM25_ICE, a: 0.58 }, { x: 130, y: 40, z: 40, r: 230, c: FM25_ICE, a: 0.58 }] },
  { id: 'falls', cls: 'edge', n: 'lm-fr-falls', sides: 'n', out: [4, 24], deep: 62, k: [1, 1.15], max: 1, flat: 14, glow: fm25Glow(0.26), draw: fm25Glint([14, -20, 130, -20, -10, 70, 50, -10, 96, -150, -30, 90, 170, -20, 80]),
    lights: [{ x: 14, y: 60, z: 60, r: 340, c: FM25_ICE, a: 0.78 }, { x: -170, y: 60, z: 40, r: 260, c: FM25_ICE, a: 0.54 }, { x: 180, y: 60, z: 40, r: 260, c: FM25_ICE, a: 0.54 }], live(o, dt) { if (g25On() && dt) fm25Drift(o, 3, dt, 14, -10, 150, 70); } },
  { id: 'glacier', cls: 'edge', n: 'lm-fr-glacier', sides: 'n', out: [4, 24], deep: 62, k: [1, 1.15], max: 1, flat: 14, glow: fm25Glow(0.26), draw: fm25Glint([-190, -40, 120, -60, -40, 110, 60, -30, 120, 190, -30, 100]),
    lights: [{ x: -150, y: 60, z: 50, r: 310, c: FM25_ICE, a: 0.68 }, { x: 20, y: 60, z: 50, r: 310, c: FM25_ICE, a: 0.68 }, { x: 180, y: 60, z: 50, r: 310, c: FM25_ICE, a: 0.68 }], live(o, dt) { if (g25On() && dt) fm25Drift(o, 3.5, dt, 0, -40, 186, 230); } },
  { id: 'ship', cls: 'edge', n: 'lm-fr-ship', sides: 'new', out: [6, 30], deep: 84, k: [0.95, 1.1], max: 1, flat: 14, glow: fm25Glow(0.26), draw: fm25Lamp,
    lights(o) { fm25ShipLights[0].a = fm25Blink(o) * 0.75; return fm25ShipLights; }, live(o, dt) { if (g25On() && dt) fm25Drift(o, 1.4, dt, 40, -30, 92, 80); } },
] });
