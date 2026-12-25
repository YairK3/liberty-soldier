/* the few game globals the effects files read, for the light lab */
const TAU = Math.PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
let labSeed = 1; const rand = (a, b) => a + (b - a) * Math.random();
Math.random = () => { labSeed = (labSeed + 0x6D2B79F5) | 0; let t = Math.imul(labSeed ^ (labSeed >>> 15), 1 | labSeed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; // same picture every run
const SAVE = { gfx: 'high', controls: { blast: 1, muzzle: 1 }, acc: {} }, AQ = { level: 0 };
const G = { t: 0, wind: { x: 14, y: -4 }, booms: [], world: { pal: { ground: '#4a4442', pebble: '#6a625e' } }, cam: { x: 0, y: 0 }, player: { x: -60, y: 150 } };
const fxOn = () => true, hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(',');
const LIGHTS = []; for (let i = 0; i < 64; i++) LIGHTS.push({ life: 0 }); let labLi = 0;
function addLight(x, y, r, col, life, a, sh, gk) { const L = LIGHTS[labLi]; labLi = (labLi + 1) % 64; Object.assign(L, { x, y, r, col, life, max: life, a: a == null ? 1 : a, sh: !!sh, gk: gk == null ? 1 : gk, h25: null }); return L; }
var ctx = null; // the lab sets it to the GLX context
