/* ===================== the classic objectives, second act (06h) =====================
   Extra life for the main objectives that already existed. Their rules stay where they were (uplink: 06-mission, relay and Cantor: 06b,
   evacuation and brood heart: 06c, circuit: 12-mission); the stages, the payoffs and the drawing on top of them are here. */
mxAdd({ id: 'classicEvac', kind: 'core', on: w => !!w.evac, foeBullet: (w, b) => evacRound(b),
  busy: w => { const E = w.evac; return E.open && !E.done && !E.failed && (E.queue > 0 || E.cols.some(c => c.st === 'run')); } });
