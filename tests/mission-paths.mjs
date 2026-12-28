// Runs inside the game context. Keep this predicate shared with tests/logic.mjs.
export function missionPaths({ from = 1, to = 40, faction = null } = {}) {
  const prev = window.__faction, bad = [], types = {};
  let checks = 0;
  try {
    if (faction) window.__faction = faction;
    for (let level = from; level <= to; level++) {
      const w = genWorld(level), route = footRoutes(w);
      types[w.main] = (types[w.main] || 0) + 1;
      const reach = (o, name, r = 35) => {
        if (!o) return;
        checks++;
        if (!route(o, r).length) bad.push([level, w.faction, name, o.x, o.y]);
      };
      reach(w.start, 'start');
      reach({x:w.extract.x + 112,y:w.extract.y + 14}, 'terminal', 49);
      reach({x:w.extract.x - 79,y:w.extract.y}, 'ramp', 20);
      for (const t of w.terminals) reach(t, 'uplink ' + t.label);
      reach(w.gen, 'relay');
      for (const c of w.cells || []) reach(c, 'core', 28);
      for (const node of w.sabotage?.nodes || []) reach(node, node.head, 58);
      reach(w.evac?.con, 'console', 46);
      reach(w.evac?.pad, 'evacuation', 58);
      reach(w.heart, 'Sunder', 180);
      reach(w.den, 'alpha');
      reach(w.blackbox, 'black box', 26);
      reach(w.post, 'listening post', 40);
      for (const c of w.samples) reach(c, 'sample', 24);
      for (const q of w.pois) {
        reach(q, q.k, q.k === 'mast' ? 64 : q.k === 'vault' ? 82 : 70);
        for (const o of q.shells || []) reach(o, 'shell', 26);
      }
      for (const s of w.sites || []) { // 06h-sites.js: the site, and what you have to stand next to
        reach(s, s.k, { shrine: 95, armoury: 96, hold: 66, chest: 58, outpost: 52, relay: 52, survivor: 60 }[s.k] || 35);
        for (const o of s.stones || []) reach(o, 'shrine stone', 40);
        for (const o of s.racks || []) reach(o, 'weapon rack', 32);
        if (s.cell) reach(s.cell, 'armoury cell', 28);
        if (s.bay) reach(s.bay, 'clamps', 66);
      }
      for (const n of w.nests) for (const h of n.holes) reach(h, 'vents / holes', 100);
      if (w.evac) {
        const E = w.evac;
        for (let j = 1; j < E.path.length; j++) {
          const a = E.path[j-1], b = E.path[j];
          if (!segClear(w, a.x,a.y,b.x,b.y,12)) bad.push([level, w.faction, 'blocked civilian route']);
        }
      }
    }
  } finally { window.__faction = prev; }
  return { checks, types, bad };
}
