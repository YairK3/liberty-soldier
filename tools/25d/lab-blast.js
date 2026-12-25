/* blast lab: scenes for js/08f-fx25.js. Day and night of each look, muzzle flashes, blood, fire, impacts.
   node tools/25d/shot.mjs /tmp/lab25 blastA@0.05,blastAn@0.4 */
{
  const step = dt => fx25Update(dt), under = () => { FX25.amb = LAB.night ? [0.2, 0.235, 0.36] : [1, 1, 1]; fx25Lights(); fx25DrawGround(); };
  // the game blooms through its glow map; here a small one is added over the picture so the fire is judged as it will look
  const over = g => { fx25Draw(); const W = LAB.W / 4, H = LAB.H / 4, s = LAB.glow || (LAB.glow = GLX.surface(W, H)), c = s.getContext('2d'), k = LAB.k / 4, m = g.getTransform(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.clearRect(0, 0, W, H); c.globalCompositeOperation = 'lighter';
    const dot = FX25.A.dot; fx25Glow((x, y, r, col, a) => { const p = col.split(','); dot.glTint[0] = +p[0]; dot.glTint[1] = +p[1]; dot.glTint[2] = +p[2]; c.setTransform(k, 0, 0, k, W / 2, H / 2); c.globalAlpha = Math.min(1, a); c.drawImage(dot, x - r, y - r, r * 2, r * 2); });
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.8; g.drawImage(s, 0, 0, LAB.W, LAB.H); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.setTransform(m); LAB.count = { particles: FX25.live, quads: FX25.quads }; };
  const add = (name, start, o) => { for (const n of [0, 1]) LAB_SCENES[name + (n ? 'n' : '')] = { time: 0.4, night: !!n, step, over, under(g) { LAB.night = !!n; under(g); }, start() { fx25Clear(); LAB.fired = 0; start(); }, ...o }; };
  for (const v of ['a', 'b', 'c']) add('blast' + v.toUpperCase(), () => fx25Blast(-60, 10, 0, v === 'b' ? 110 : 95, v));
  add('small', () => { fx25Blast(-250, -90, 0, 60, 'a'); fx25Blast(20, 90, 0, 60, 'b'); fx25Blast(300, 70, 0, 60, 'c'); });
  add('barrage', () => {}, { step(dt) { const n = LAB.fired; if (G.t > n * 0.16 && n < 8) { LAB.fired++; fx25Blast(-330 + n * 85, (n * 137) % 260 - 120, 0, 90, 'b'); } fx25Update(dt); } });
  add('muzzle', () => { let i = 0; for (const k of ['a', 'b', 'c']) { for (let j = 0; j < 6; j++) fx25Muzzle(-330 + i * 300, -40, 22, j * Math.PI / 3 + 0.2, k === 'b', null, k); i++; } }, { time: 0.017 });
  add('muzzle1', () => fx25Muzzle(-32, 159, 21, 0.18, false, null, 'a'), { time: 0.017 });
  add('blood', () => { fx25Blood(-150, -60, 12, 1, 0.3, 3, '#e09a24'); fx25Blood(60, 60, 12, 1, -0.4, 16, '#e09a24', 260); fx25Blood(-250, 60, 12, -1, 0.5, 9, '#d8901e', 200); });
  add('fire', () => { fx25Fire(-60, 30, 34, 9); fx25Fire(-150, 70, 14, 9); fx25Fire(60, 90, 20, 9); fx25Fire(10, -70, 11, 9); }, { time: 1.2 });
  add('impact', () => { fx25Impact(-280, 0, 14, 1, 0.2, 4, 'a'); fx25Impact(-40, 0, 14, 1, 0.2, 4, 'b'); fx25Impact(200, 60, 24, 1, 0.2, 4, 'c'); }, { time: 0.06 });
}

/* things standing in front of effects: a blast behind the titan, a laser and a signal column behind it, one of each in front */
LAB_SCENES.behind = { time: 0.35, step: dt => fx25Update(dt), start() { fx25Clear(); fx25Blast(215, -215, 0, 105, 'a'); fx25Blast(-330, 330, 0, 70, 'a'); },
  under(g) { sky25Column(-215, 160, '90,200,255', 1); sky25Column(-150, 265, '255,200,80', 1); sky25Laser(60, -190, 1.3, 14); sky25Lights(); fx25Lights(); sky25DrawGround(); fx25DrawGround(); }, over(g) { fx25Draw(); sky25Draw(); } };
