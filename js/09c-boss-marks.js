/* ===================== how a boss's danger zones look (04i-bosskit BOSS_Z), in both views =====================
   drawBossZones() runs in screen space after the lighting (from coloMarks). Anything on the ground goes through w2sx/w2sy and is
   squashed by V25.KY, so the same code serves the top-down and the tilted view. */
function drawBossZones() {
  const S = SCALE, KY = V25.on ? V25.KY : 1;
  for (const z of BOSS_Z) {
    const x = w2sx(z.x), y = w2sy(z.y, groundZ(z.x, z.y)), f = clamp(z.t / z.tell, 0, 1), live = z.t >= z.tell, c = z.col;
    ctx.save(); ctx.translate(x, y); ctx.scale(1, KY);
    ctx.strokeStyle = 'rgba(' + c + ',' + (live ? 0.95 : 0.75) + ')'; ctx.fillStyle = 'rgba(' + c + ',' + (0.1 + 0.2 * f) + ')'; ctx.lineWidth = 3;
    if (z.k === 'wave') { ctx.beginPath(); ctx.arc(0, 0, (live ? z.R : z.r0) * S, 0, TAU); if (live) ctx.lineWidth = Math.max(3, z.band * S * 0.5); ctx.stroke(); }
    else if (z.k === 'disc') { ctx.beginPath(); ctx.arc(0, 0, z.r * S, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, z.r * S * f, 0, TAU); ctx.fill(); }
    else if (z.k === 'lane') { ctx.rotate(z.ang); ctx.strokeRect(0, -z.w / 2 * S, z.len * S, z.w * S); ctx.fillRect(0, -z.w / 2 * S, z.len * S * f, z.w * S); }
    else { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, z.r * S, z.ang - z.half, z.ang + z.half); ctx.closePath(); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, z.r * S * f, z.ang - z.half, z.ang + z.half); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
}
