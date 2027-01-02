/* ===================== day/night cycle, visibility weather, illumination flare ===================== */
/*
  genEnv(w, level) (called at the end of genWorld, own RNG) gives each planet a start time (w.tod, w.hour), maybe a visibility
  weather (w.weather: fog, blizzard, ashstorm, duststorm) and a wind direction (w.windA). Mission 1 is always day without weather.
  The hour moves on with G.clock: TOD_SPAN game hours pass over MISSION_LIMIT. dnLevel(h) turns an hour into a light level that
  ambientNow (08-fx) uses to tint the light map; dnLights() adds the night extras to renderLighting (longer flashlight throw,
  glowing eyes, flares and their shadows); drawEnvOverlay() draws the weather veils, driving snow/grit and the low-graphics night
  fallback in screen space. envSight() scales how far bugs see you (updateAliens), envStam() the stamina regen.
*/
const TOD = {
  dawn: { name: 'Dawn', icon: '◐', desc: 'First light. It gets brighter as you fight.' },
  day: { name: 'Day', icon: '☀', desc: 'Full daylight. Bugs spot you a little further away.' },
  dusk: { name: 'Dusk', icon: '◑', desc: 'The light is going. Night falls during the mission.' },
  night: { name: 'Night', icon: '☾', desc: 'Dark. Your flashlight and flares light the way. Bugs see less, so sneaking is easier.' },
};
const TOD_KEYS = ['dawn', 'day', 'dusk', 'night'];
const TOD_START = { dawn: 5.2, day: 9.5, dusk: 17.2, night: 21.5 }; // first hour of each start (plus up to 1.4 h)
const TOD_SPAN = 8; // game hours that pass over the 25-minute mission clock
const WEATHER = { // sight: bug sight multiplier at full density; clear: radius (units) you can see well; veil: fog alpha past it
  fog: { name: 'Fog Banks', icon: '≋', desc: 'Thick rolling fog. You see little past a short range, and so do the bugs.', col: '#b8c6cc', rgb: [128, 138, 146], sight: 0.6, clear: 170, veil: 0.8 },
  blizzard: { name: 'Blizzard', icon: '❄', desc: 'Driving snow. Short sight both ways, the wind pushes you and stamina recovers slower.', col: '#cfe6ff', rgb: [172, 186, 204], sight: 0.65, clear: 235, veil: 0.8 },
  ashstorm: { name: 'Ash Storms', icon: '≋', desc: 'Ash gusts come and go, with a warning. In a gust you and the bugs are half blind.', col: '#e0915a', rgb: [88, 72, 64], sight: 0.5, clear: 190, veil: 0.82 },
  duststorm: { name: 'Dust Storms', icon: '≋', desc: 'Dust gusts come and go, with a warning. In a gust you and the bugs are half blind.', col: '#e0b46e', rgb: [140, 106, 74], sight: 0.5, clear: 190, veil: 0.82 },
};
const WEATHER_BY_BIOME = { spores: ['fog', 'duststorm'], ash: ['fog', 'ashstorm'], snow: ['fog', 'blizzard'] };
function isStorm(k) { return k === 'ashstorm' || k === 'duststorm'; }

/* the planet's start time and weather: pure, seeded by the level only (mission N is always the same) */
function envFor(level, biome) {
  if (level <= 1) return { tod: 'day', hour: 10, weather: null, windA: 0.5 }; // mission 1 and the tutorial stay readable
  const r = mulberry32((level * 7919 + 4243) >>> 0);
  const tod = TOD_KEYS[(r() * 4) | 0], hour = TOD_START[tod] + r() * 1.4;
  const opts = WEATHER_BY_BIOME[biome] || WEATHER_BY_BIOME.ash, wr = r(), pick = r();
  return { tod, hour, weather: wr < 0.5 ? opts[pick < 0.5 ? 0 : 1] : null, windA: r() * TAU };
}
function genEnv(w, level) { const e = envFor(level, w.pal.weather); w.tod = e.tod; w.hour = e.hour; w.weather = e.weather; w.windA = e.windA; envIcons(); }
function envHour() { const w = G.world; if (!w || w.hour == null) return 12; return G.tut ? w.hour : (w.hour + (G.clock || 0) / MISSION_LIMIT * TOD_SPAN) % 24; }
function todAt(h) { return h >= 20.5 || h < 5 ? 'night' : h < 7.5 ? 'dawn' : h < 17 ? 'day' : 'dusk'; }
