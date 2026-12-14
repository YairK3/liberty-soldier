/* ===================== limb injuries and bleeding ===================== */
/* Heavy hits can hurt a leg (big melee hits from brutes and chargers, ragdoll landings, blasts at your feet) or an arm
   (heavy hits from the front, bile, blasts). p.inj = { leg, arm } (true/false), p.bleed = seconds of bleeding left.
   Leg: slower, short sprint, short dive. Arm: aim sway, more bloom and spread, slower reload. A stim cures it all;
   reinforcing clears it. Never in the tutorial. */
const INJ = {
  leg: 0.75,       // walk speed with a hurt leg
  legSprint: 1.15, // sprint multiplier with a hurt leg (normally 1.55)
  legDive: 0.7,    // dive speed (so distance) with a hurt leg
  minSlow: 0.45,   // the hurt leg never pushes the total slow below this (no unplayable crawl)
  armReload: 1.35, // reload time with a hurt arm
  armSpread: 1.6,  // shot spread with a hurt arm
  bleedDps: 2.5, bleedT: 6, // light HP drain; never lethal
};
const INJ_DIFF = [0.6, 1, 1.2, 1.45]; // by G.diffIdx (the hit damage already grows with difficulty)
function injScale() { return G.tut || G.result ? 0 : INJ_DIFF[G.diffIdx] != null ? INJ_DIFF[G.diffIdx] : 1; }
function injured(limb) { const p = G.player; return !!(p && p.inj && p.inj[limb]); }
/* chance from the HP a single hit actually took: nothing under ~10, about 1 in 5 for a Normal brute swing, 2 in 5 on Hard */
function injChance(dealt, base) { return clamp((dealt - 10) / 60, 0, 0.45) * (base || 1) * injScale(); }
function injure(limb, chance) {
  const p = G.player;
  if (!p || p.dead || chance <= 0 || injScale() <= 0 || Math.random() >= chance) return false;
  p.inj = p.inj || { leg: false, arm: false };
  if (p.inj[limb]) return false;
  p.inj[limb] = true; p.injT = 0.6; G.injN = (G.injN || 0) + 1;
  AU.play('injury');
  G.barkCD = 0; bark(limb === 'leg' ? 'leg' : 'arm'); // always say it, even right after another bark
  if (!G.injTold) { G.injTold = true; msg((limb === 'leg' ? 'Leg' : 'Arm') + ' injured. A stim fixes it.', '#ff8a6a'); }
  return true;
}
function startBleed(dealt) {
  const p = G.player;
  if (dealt < 28 || Math.random() >= 0.35 * injScale()) return;
  if (!(p.bleed > 0)) msg('Bleeding. Stim it.', '#ff6b5a');
  p.bleed = INJ.bleedT;
}
/* a hit that took `dealt` HP: roll the limbs. kind: 'heavy' (brute/charger/titan melee), 'front', 'blast' (near = at your feet), 'bile' */
function injHit(dealt, kind, near) {
  if (!(dealt > 0) || injScale() <= 0) return;
  if (kind === 'heavy') { if (!injure('leg', injChance(dealt))) injure('arm', injChance(dealt, 0.5)); }
  else if (kind === 'front') injure('arm', injChance(dealt, 0.8));
  else if (kind === 'blast') injure(near ? 'leg' : 'arm', injChance(dealt, 1.1));
  else if (kind === 'bile') injure('arm', injChance(dealt, 1.2));
  startBleed(dealt);
}
function injClear(p) { p.inj = null; p.bleed = 0; p.sway = 0; p.ragLand = 0; }
/* speed factor from a hurt leg, capped so it never stacks with other slows below INJ.minSlow overall. Pulses with the step: a limp. */
function injSpeed(p, others) {
  if (!p.inj || !p.inj.leg) return 1;
  const f = Math.min(1, Math.max(INJ.leg, INJ.minSlow / Math.max(0.01, others)));
  return f * (0.9 + 0.2 * Math.abs(Math.sin(p.walk * 6)));
}
/* per frame from updatePlayer: aim sway from a hurt arm, bleeding, the landing roll after a ragdoll */
function updateInjury(p, dt) {
  p.injT = Math.max(0, (p.injT || 0) - dt);
  if (p.inj && p.inj.arm) {
    const moving = Math.min(1, Math.hypot(p.vx, p.vy) / 165), t = G.t;
    p.sway = (Math.sin(t * 1.9) * 0.05 + Math.sin(t * 3.7 + 1.3) * 0.025 + Math.sin(t * 0.7 + 2) * 0.02) * (1 + moving * 0.6);
  } else p.sway = 0;
  if (p.bleed > 0) {
    p.bleed -= dt;
    if (p.hp > 5) { const lost = Math.min(p.hp - 5, INJ.bleedDps * dt); p.hp -= lost; COMBAT.damage(p, 'Bleeding', lost); p.calmT = 0; }
    if (Math.random() < dt * 5) decal(p.x + rand(-6, 6), p.y + rand(-6, 6), rand(2, 4), 'rgba(140,14,14,.55)', 1);
  }
  if (p.ragLand && p.ragT <= 0) { p.ragLand = 0; injure('leg', 0.3 * injScale()); } // landed hard after being flung
}
/* the stim: cures every injury and stops bleeding */
function injStim(p) { if (p.inj && (p.inj.leg || p.inj.arm)) msg('Patched up.', '#7dff8a'); injClear(p); }
function injNeedsStim(p) { return !!(p.bleed > 0 || (p.inj && (p.inj.leg || p.inj.arm))); }
/* HUD doll classes for #doll */
function injDollCls(p) {
  if (!p || p.dead) return 'doll';
  const i = p.inj || {};
  return 'doll' + (i.leg ? ' leg' : '') + (i.arm ? ' arm' : '') + (p.bleed > 0 ? ' bleed' : '') + (p.injT > 0 ? ' new' : '');
}
