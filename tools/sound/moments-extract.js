// record.mjs scene (pre=tools/sound/moments-log.js): the last 24 s of the countdown, boarding, take-off, sec=36
const R = await momentsLog(), p = G.player, e = G.world.extract; G.aliens.length = 0; p.x = e.x - 40; p.y = e.y + 70; G.cam.x = p.x; G.cam.y = p.y; __g.win(); await wait(300); startExtraction(); await wait(2500); G.extractT = 24;
R.watch('shuttle', () => G.shuttle && G.shuttle.state); R.watch('ceil', () => Math.ceil(G.extractT)); let on = false;
setInterval(() => { p.hp = 100; p.dead = false; if (G.shuttle && G.shuttle.state === 'wait') { G.shuttle._t = (G.shuttle._t || 0) + .05; if (G.shuttle._t > 2.5 && !on) { on = true; p.x = e.x - 79; p.y = e.y; p.vx = p.vy = 0; } } }, 50);
