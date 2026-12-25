/* The shared 2.5D baking camera and sprite format (contract: docs/25d.md). Loaded by run.mjs after lib.js, so every baker has it.
   World axes: x east (screen right), y south (toward the camera), z up. Camera: orthographic, fixed heading (looking north),
   pitched CAM25.PITCH degrees above the horizon. A world point projects to sprite pixels (before the cell's anchor offset) as
       px = x * ppu
       py = (y * KY - z * KZ) * ppu
   and its depth toward the camera is y * KZ + z * KY (bigger = nearer). The runtime (js/01b-view25d.js) uses the same numbers. */
const CAM25 = (() => {
  const PITCH = 55, r = PITCH * Math.PI / 180, KY = Math.sin(r), KZ = Math.cos(r);
  const n = v => { const l = Math.hypot(...v); return v.map(c => c / l); };
  return {
    PITCH, KY, KZ,
    RIGHT: [1, 0, 0],            // screen right, in world space
    UP: [0, -KY, KZ],            // screen up, in world space
    VIEW: [0, KZ, KY],           // toward the camera, in world space (also the specular eye vector)
    SUN: n([-0.5, 0.3, 0.81])   // the 2.5D sun: from the west, high, a little from the camera side (lights the faces we see)
  };
})();
function project25(x, y, z, ppu) { return [x * ppu, (y * CAM25.KY - z * CAM25.KZ) * ppu]; }
function depth25(y, z) { return y * CAM25.KZ + z * CAM25.KY; }
/* world-space normal -> view space (x right, y up the screen, z toward the camera) */
function viewNormal25(nx, ny, nz) { const K = CAM25; return [nx, -ny * K.KY + nz * K.KZ, ny * K.KZ + nz * K.KY]; }
/* Lambert + ambient + a Blinn highlight toward the camera, with the 2.5D sun. n = world normal (unit). Returns [diffuse, spec]. */
function light25(nx, ny, nz, shine = 24) {
  const S = CAM25.SUN, V = CAM25.VIEW, h = [S[0] + V[0], S[1] + V[1], S[2] + V[2]], hl = Math.hypot(...h);
  return [Math.max(0, nx * S[0] + ny * S[1] + nz * S[2]), Math.pow(Math.max(0, (nx * h[0] + ny * h[1] + nz * h[2]) / hl), shine)];
}
/* Encodings for the per-cell layers (all 8-bit RGBA):
   colour  : lit with CAM25.SUN plus AO, straight alpha                   -> <name>.webp
   -n      : WORLD normal (x east, y south, z up), RGB = n * 0.5 + 0.5, A = coverage -> <name>-n.webp
   -h      : height of the pixel above the cell's ground point / hmax, grey, A = coverage -> <name>-h.webp
   -g      : emissive colour on black (premultiplied look), half size allowed (manifest says) -> <name>-g.webp
   -s      : ground shadow in GROUND coordinates (top-down shape, drawn flat inside the world transform), black with alpha -> <name>-s.webp */
function encN(out, i, nx, ny, nz, a) { out[i] = 255 * (nx * 0.5 + 0.5); out[i + 1] = 255 * (ny * 0.5 + 0.5); out[i + 2] = 255 * (nz * 0.5 + 0.5); out[i + 3] = 255 * a; } // out: Uint8ClampedArray
function encH(out, i, h, hmax, a) { out[i] = out[i + 1] = out[i + 2] = 255 * h / hmax; out[i + 3] = 255 * a; }

/* Render a top-down height field from the 2.5D camera (painter's columns, far to near). A quick way to bring the existing
   height-field bakes (rocks, ground props, nests) to the tilted view; the SDF bakers ray-march their own models instead.
   H: Float32Array w*h, height in PIXELS of the input grid (z up); A: Float32Array w*h*3 albedo 0..1; o: { alpha (w*h 0..1), emis
   (w*h*3), ao (w*h 0..1), amb = 0.34, spec = 0.12, shine = 24, strength = 1 (gradient scale) }.
   Returns { color, normal, height, glow, w, h, ax, ay, hmax } with canvases of size w x ceil(h*KY + hmax*KZ) + 2; (ax, ay) = the pixel of the
   grid centre's ground point; hmax in input pixels (divide by the bake's px-per-unit for world units). */
function renderHeight25(H, A, w, h, o = {}) {
  const K = CAM25, amb = o.amb ?? 0.34, spec = o.spec ?? 0.12, shine = o.shine ?? 24, st = o.strength ?? 1;
  let hmax = 1; for (let i = 0; i < w * h; i++) if ((!o.alpha || o.alpha[i] > 0.01) && H[i] > hmax) hmax = H[i];
  const top = Math.ceil(hmax * K.KZ) + 1, OH = Math.ceil(h * K.KY) + top + 1;
  const col = new Uint8ClampedArray(w * OH * 4), nm = new Uint8ClampedArray(w * OH * 4), ht = new Uint8ClampedArray(w * OH * 4), gl = new Uint8ClampedArray(w * OH * 4);
  const g = (x, y) => H[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, a = o.alpha ? o.alpha[i] : 1; if (a <= 0.01) continue;
    const z = H[i], dx = (g(x + 1, y) - g(x - 1, y)) * 0.5 * st, dy = (g(x, y + 1) - g(x, y - 1)) * 0.5 * st, l = Math.hypot(dx, dy, 1);
    const tn = [-dx / l, -dy / l, 1 / l];
    const sTop = Math.round(y * K.KY - z * K.KZ) + top, sBot = Math.round((y + 1) * K.KY) + top; // top face, then the front wall down to the ground
    for (let sy = Math.max(0, sTop); sy < Math.min(OH, Math.max(sBot, sTop + 1)); sy++) {
      const wall = sy > sTop + 1, n = wall ? (() => { const m = Math.hypot(tn[0], 1); return [tn[0] / m * 0.4, 1 / m, 0.25]; })() : tn;
      const nl = Math.hypot(n[0], n[1], n[2]), nx = n[0] / nl, ny = n[1] / nl, nz = n[2] / nl;
      const hz = wall ? Math.max(0, z - (sy - sTop) / K.KZ) : z; // height of this pixel on the wall
      const [d, s] = light25(nx, ny, nz, shine), ao = o.ao ? o.ao[i] : 1, lit = (amb + d * (1 - amb) * 1.15) * ao, j = (sy * w + x) * 4;
      for (let c = 0; c < 3; c++) col[j + c] = 255 * (A[i * 3 + c] * lit + s * spec * ao);
      col[j + 3] = 255 * a;
      encN(nm, j, nx, ny, nz, a); encH(ht, j, hz, hmax, a);
      if (o.emis) { for (let c = 0; c < 3; c++) gl[j + c] = 255 * o.emis[i * 3 + c]; gl[j + 3] = 255 * a; }
    }
  }
  const mk = d => toCanvas(d, w, OH);
  return { color: mk(col), normal: mk(nm), height: mk(ht), glow: o.emis ? mk(gl) : null, w, h: OH, ax: w / 2, ay: Math.round(h / 2 * K.KY) + top, hmax };
}

/* The manifest every 2.5D atlas ships beside its images (<name>.json). Cells are packed by the baker; this just fixes the shape.
   o: { name, ppu (sprite px per world unit), cell: [w, h] or null for packed cells, cols, angles (yaw cells, 1 = fixed),
        frames (animation frames per angle, default 1), cells: [[x, y, w, h, ax, ay], ...] (ax, ay = ground point inside the cell),
        hmax (world units, for the -h layer), r (footprint radius, world units), h (height, world units: drives fading and culling),
        layers: ['color', 'n', 'h', 'g', 's'], gScale (glow image scale vs colour, e.g. 0.5), s: { ppu, ax, ay } for the shadow layer } */
function manifest25(o) {
  return { v: 1, view: '25d', pitch: CAM25.PITCH, sun: CAM25.SUN.map(c => +c.toFixed(4)), name: o.name, ppu: o.ppu, cols: o.cols || 1,
    angles: o.angles || 1, frames: o.frames || 1, cell: o.cell || null, cells: o.cells || [], hmax: o.hmax, r: o.r, h: o.h,
    layers: o.layers || ['color', 'n', 'h'], gScale: o.gScale || 1, s: o.s || null };
}
