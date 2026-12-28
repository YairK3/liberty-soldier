/* ===================== the show round a boss fight: entrance, phase changes, staggers, death, the health bar =====================
   Called by 04i-colossi and 04i-bosskit; mini-bosses (04o-*) call the same functions with their own state object, which needs
   name, col, hp, max, ghost, phase, kind. */
function bossShowWake(B) { void B; } // it notices the soldier
function bossShowPhase(B, n) { msg(B.d.name + (n === 2 ? ' is enraged!' : ' is desperate!'), B.d.col); G.shake = Math.max(G.shake, 14); AU.play('roar', 0, B.x, B.y); }
function bossShowStagger(B, sec, why) { void sec; msg((why ? why + ' · ' : '') + B.d.name + ' is down. Hit it!', '#7dff8a'); }
function bossShowDown(B) { void B; } // it dies
function updateBossShow(dt) { void dt; }
function bossBar() { // the health bar under the compass
  const B = coloEngaged(); if (!B) return;
  const W = Math.min(440, VW * 0.42), x0 = Math.round(VW / 2 - W / 2), y0 = VH < 560 ? 66 : 92, f = clamp(B.hp / B.max, 0, 1), gf = clamp(B.ghost / B.max, 0, 1);
  ctx.fillStyle = 'rgba(10,12,16,.62)'; ctx.fillRect(x0 - 8, y0 - 17, W + 16, 33);
  ctx.textAlign = 'center'; ctx.font = '700 13px "Barlow Condensed", sans-serif'; ctx.fillStyle = B.d.col; ctx.fillText(B.d.name.toUpperCase() + (B.kind === 'foundry' && !B.gunDead ? '  ·  CHIN GUN ' + Math.ceil(clamp(B.gunHp / (B.d.gunHp * (G.diff ? G.diff.hp : 1)), 0, 1) * 100) + '%' : ''), VW / 2, y0 - 4);
  ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(x0 - 1, y0 + 1, W + 2, 10);
  ctx.fillStyle = 'rgba(255,240,220,.75)'; ctx.fillRect(x0, y0 + 2, W * gf, 8); // the chunk just lost
  ctx.fillStyle = B.flash > 0 ? '#fff' : B.d.col; ctx.fillRect(x0, y0 + 2, W * f, 8);
  ctx.fillStyle = 'rgba(0,0,0,.45)'; for (let k = 1; k < 10; k++) ctx.fillRect(x0 + W * k / 10, y0 + 2, 1, 8);
  ctx.textAlign = 'left';
}
