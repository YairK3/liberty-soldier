// record.mjs scene (pre=tools/sound/moments-log.js): the drop at the start of a mission, the quiet after it, then a death and the reinforcement pod
const R = await momentsLog(), p = G.player; R.wrap('landImpact'); G.intro = { t: 0 }; p.dead = false; p.dropT = 2.4; AU.hook(() => { if (G.intro && (G.intro.t += 1 / 60) > 3.2) G.intro = null; });
R.watch('dropT<.8', () => p.dropT > 0 && p.dropT < .8);
await wait(13000); p.inv = 0; G.lives = 1; window.__noGod = true; G.aliens.length = 0; p.hp = 1; hurtPlayer(500); R.g.push([R.t(), 'died']);
