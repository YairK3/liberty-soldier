/* ===================== what killed you this mission, and your best kill count =====================
   STATS.killers = { cause: deaths } (statDeath, from killPlayer) names the cause on the results screen (10g-results).
   statBank (endMission) keeps SAVE.pb.kills, the most kills in one mission, which pays samples as a milestone (10g-awards).
   The other SAVE.pb fields are old records nothing reads any more. */
const STATS = { killers: {} };
function statStart() { STATS.killers = {}; }
function statDeath(src) { STATS.killers[src] = (STATS.killers[src] || 0) + 1; }
function statBank() { if (!SAVE.pb) SAVE.pb = {}; SAVE.pb.kills = Math.max(SAVE.pb.kills || 0, G.kills); }
/* hooks of the deleted highlights, still called from play code: fireBullet, damageAlien, explode (04-entities), throwBeacon (05-callins),
   refundPod (12-gear), COMBAT.damage (12-combat), updateMission (06-mission). Delete each with its call, and the STATS.by / STATS.n uses. */
const statGun = () => null, statKill = () => {}, statBlast = statKill, statCall = statKill, statHurt = statKill, statTick = statKill;
