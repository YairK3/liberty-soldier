/* Relief from the painted cell's luminance and coverage. The atlases already
   face the sun, so the bevel light always comes from their upper left.
   Only process visible cells, with bounded memory and work per frame. */
const reliefCache = new Map();
let reliefPixels = 0, reliefBudget = 0;
function drawRelief(g, material, image, sx, sy, sw, sh, x, y, w, h) {
  let cells = reliefCache.get(image);
  if (!cells) { cells = new Map(); reliefCache.set(image, cells); }
  const key = sy * image.width + sx;
  let tile = cells.get(key);
  if (!tile && reliefBudget > 0 && performance.now() < AQ.deadline) {
    const scale = Math.min(1, 384 / Math.max(sw, sh), Math.max(64, Math.max(w,h) * (AQ.glassOff ? 1.5 : 3)) / Math.max(sw, sh));
    const width = Math.max(1, Math.round(sw * scale)), height = Math.max(1, Math.round(sh * scale));
    reliefBudget -= width * height;
    tile = document.createElement('canvas');
    tile.width = width;
    tile.height = height;
    const painter = tile.getContext('2d', { willReadFrequently: true });
    painter.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);
    shadeRelief(painter, width, height, material, -x / w, -y / h);
    // Retire oldest cells in batches to keep atlas memory bounded.
    if (reliefPixels + width * height > 12 * 1024 * 1024) {
      for (const group of reliefCache.values()) {
        for (const [id, old] of group) {
          group.delete(id);
          reliefPixels -= old.width * old.height;
          old.width = 0;
          if (reliefPixels < 10 * 1024 * 1024) break;
        }
        if (reliefPixels < 10 * 1024 * 1024) break;
      }
    }
    cells.set(key, tile);
    reliefPixels += width * height;
  }
  if (tile) g.drawImage(tile, x, y, w, h);
  else g.drawImage(image, sx, sy, sw, sh, x, y, w, h);
}

function shadeRelief(g, w, h, material, pivotX, pivotY) {
  const frame = g.getImageData(0, 0, w, h), data = frame.data;
  const height = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < height.length; i++, j += 4) {
    height[i] = ((data[j] + data[j+1] * 2 + data[j+2]) / 4 + 38) * data[j+3] / 300;
  }
  const shell = material === 'brood', stone = material === 'stone', cloth = material === 'cape';
  const metal = !stone && !shell && !cloth;
  for (let i = w + 1; i < height.length - w - 1; i++) {
    const j = i * 4;
    if (data[j+3] < 65) continue;
    const r = data[j], green = data[j+1], b = data[j+2];
    // Follow the trailing alpha edge of each bent cape frame. The attachment
    // pivot is outside some cropped cells, so measure in the cell's own axes.
    if (cloth) {
      const x = i % w, y = Math.floor(i / w);
      const dx = x - pivotX * w, dy = y - pivotY * h;
      const radius = Math.hypot(dx,dy);
      const reach = Math.max(2, Math.round(Math.max(w,h) * .035)) / (radius || 1);
      const ex = x + Math.round(dx * reach), ey = y + Math.round(dy * reach);
      if (radius > Math.max(w,h) * .62 && (ex < 0 || ey < 0 || ex >= w || ey >= h || data[4 * (ex + ey * w) + 3] < 100)) {
        data[j] = 230; data[j+1] = 177; data[j+2] = 28;
        continue;
      }
    }
    const luma = (r + green * 2 + b) / 4;
    const slope = height[i+w+1] - height[i-w-1];
    const wear = ((Math.imul(i, 2654435761) >>> 28) - 7) * (metal ? 0.8 : 0.45);
    const shine = Math.max(-28, Math.min(76, slope * (cloth ? 0.14 : 0.63)));
    const v = (luma - 85) * 1.23 + (cloth ? 42 : shell ? 56 : 74) + shine + wear;
    if ((shell && green > r * 1.18 && green > b * 1.3) || (metal && r > 125 && r > green * 1.5 && green < 95)) continue;
    if ((metal || cloth) && r > 105 && green > b * 1.65 && green > r * 0.65) {
      data[j] = r * 1.08; data[j+1] = green * 1.07; data[j+2] = b * 0.65;
    } else if (stone) {
      const d = v - luma + (w > 512 ? shine * .5 + wear * 1.8 : 7 - shine * .35);
      data[j] += d; data[j+1] += d; data[j+2] += d + 4;
    } else if (shell) {
      data[j] = v * 1.09 + (r - luma) * 0.25;
      data[j+1] = v * 0.91;
      data[j+2] = v * 0.73 + 12;
    } else if (b < green * 1.15 || green < r * 1.3) {
      data[j] = v * 0.88; data[j+1] = v * 0.97 + 3; data[j+2] = v + 9;
    }
  }
  g.putImageData(frame, 0, 0);
}

function hazardBand(x, y, width, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(width / 16, width / 16);
  ctx.fillStyle = '#15191c';
  ctx.fillRect(-8, -2, 16, 4);
  ctx.transform(1, 0, -0.6, 1, 0, 0);
  ctx.fillStyle = '#facc15';
  for (let i = -6; i < 7; i += 4) ctx.fillRect(i, -2, 2, 4);
  ctx.restore();
}

function podDoor(x, y, size) {
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(size,size);
  const plate = ctx.createLinearGradient(-12,-14,10,12);
  plate.addColorStop(0, '#b1c0c9');
  plate.addColorStop(0.24, '#56626a');
  plate.addColorStop(0.68, '#2b343e');
  plate.addColorStop(1, '#151d24');
  for (const radius of [16,14,10]) {
    ctx.fillStyle = radius === 14 ? plate : 'rgba(3,5,10,.78)';
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const angle = (i + 0.5) * Math.PI / 4;
      ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    ctx.fill();
  }
  hazardBand(0, -11, 9, 0);
  hazardBand(0, 11, 9, Math.PI);
  ctx.fillStyle = '#38bdf8';
  for (const side of [-1,1]) for (let j = -3; j <= 3; j += 3) ctx.fillRect(side * 7 - 2,j,4,1.5);
  ctx.fillStyle = plate;
  ctx.fillRect(-3,-8,6,16);
  ctx.restore();
}
