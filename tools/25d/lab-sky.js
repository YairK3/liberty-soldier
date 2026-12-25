/* 2.5D light lab scenes for js/08g-sky25.js: tracers, the orbital laser, columns, ordnance, the lance, weather */
{
  let glow = 0; const rnd = (i, s) => s25r(i, s + 200);
  const view = () => ({ x0: -LAB.W / 2 / LAB.k, y0: -LAB.H / 2 / LAB.k, x1: LAB.W / 2 / LAB.k, y1: LAB.H / 2 / LAB.k });
  const sc = (time, put, o) => ({ time, start() { sky25Clear(); }, step(dt) { sky25Update(dt); }, under() { SKY25.eye = o && o.eye ? { x: -60, y: 150, r: 170, k: 0.35 } : null; put(SKY25.t); sky25Lights(); sky25DrawGround(); },
    over() { sky25Draw(); glow = 0; sky25Glow(() => glow++); if (o && o.after) o.after(); GLX.flush(); LAB.sky = { draws: GLX.stats.draws, verts: GLX.stats.verts, stencil: GLX.stats.stencil, lights: LIT25.n, glow }; }, ...o });
  const W = (...k) => { const v = view(); for (const q of k) typeof q === 'string' ? sky25Weather(q, 1, v) : sky25Weather(q[0], q[1], v); };
  // bursts from the soldier at three bugs, and a sentry firing back across
  const fire = t => { const T = [[-150, -60], [60, 60], [175, -130], [120, 205]]; for (let i = 0; i < 16; i++) { const p = (t * 2.1 + i / 16) % 1, q = T[i & 3], a = Math.atan2(q[1] - 150, q[0] + 60) + (rnd(i, 1) - 0.5) * 0.09, d = 30 + p * 430, l = Math.min(d - 24, 62), c = Math.cos(a), s = Math.sin(a); sky25Tracer(-60 + c * (d - l), 150 + s * (d - l), 21, -60 + c * d, 150 + s * d, 21, i & 1 ? '255,196,90' : '255,170,70', 2); }
    for (let i = 0; i < 6; i++) { const p = (t * 1.6 + i / 6) % 1, x = 420 - p * 800, y = -40 + i * 7; sky25Tracer(x + 70, y - 6, 26, x, y, 26, '110,220,255', 2.4); } };
  const bug = t => sky25Laser(40, 20, t, 16), cols = () => { sky25Column(-260, 40, '255,90,60', 1); sky25Column(20, -60, '90,200,255', 1); sky25Column(300, 180, '255,205,70', 1); };
  const shells = () => { sky25Shell(-330, 40, 0.8, 'shell'); sky25Shell(-215, 120, 0.9, 'shell'); sky25Shell(-90, -60, 0.72, 'bomb'); sky25Shell(-20, 30, 0.86, 'bomb'); sky25Shell(140, 90, 0.75, 'meteor'); sky25Shell(400, 170, 0.8, 'pod'); };
  const man = [[-30, 156, 24, 260, '255,200,120', 1.1, true]];
  Object.assign(LAB_SCENES, {
    tracers: sc(1, fire), tracersnight: sc(1.3, fire, { night: true, lights: man }), laser: sc(1.7, bug), lasernight: sc(1.7, bug, { night: true }), column: sc(1.2, cols), columnnight: sc(1.2, cols, { night: true }),
    shells: sc(1, shells), shellsnight: sc(1, shells, { night: true }), strikea: sc(1, () => sky25Strike(-20, 40, 0.24)), strikeb: sc(1.2, () => sky25Strike(-20, 40, 0.5)), striken: sc(1, () => sky25Strike(-20, 40, 0.3), { night: true }),
    ash: sc(6, () => W('ash')), ashnight: sc(6, () => W('ash'), { night: true, lights: man }), ashstorm: sc(9, () => W('ashstorm'), { eye: 1 }), stormfight: sc(12, t => { W('ashstorm'); fire(t); sky25Column(300, 180, '255,205,70', 1); }, { eye: 1, night: true, lights: man }), fog: sc(8, () => W('fog')), fognight: sc(8, t => { W('fog'); fire(t); }, { night: true, lights: man }),
    acid: sc(4, () => W('acidrain'), { night: true, lights: man }), acidflash: sc(2.9, () => W('acidrain', 'lightning'), { night: true, lights: man }), acidday: sc(4, () => W('acidrain')),
  });
}
