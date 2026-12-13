import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ORIGINALS_DIR = path.resolve('artwork/originals/letter-seasons');
const HOME_LAYERS_DIR = path.resolve('public/images/layers/home');
const COMPANION_DIR = path.resolve('public/images/companion');

fs.mkdirSync(HOME_LAYERS_DIR, { recursive: true });
fs.mkdirSync(COMPANION_DIR, { recursive: true });

function resolveSource(stem) {
  for (const ext of ['.png', '.jpg', '.jpeg', '.webp']) {
    const candidate = path.join(ORIGINALS_DIR, `${stem}${ext}`);
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`Missing original master for ${stem} in ${ORIGINALS_DIR}`);
}

/**
 * Extracts a clean transparent RGBA buffer from an isolated white-background (#FFFFFF)
 * anime illustration using:
 * 1) Exterior 4-connected flood-fill from image borders on near-white pixels;
 * 2) Optional interior enclosed white-pocket clearing (for botanical branches without white snow,
 *    or tiny pure-white gaps surrounded by dark outer hair/branch lineart);
 * 3) 2px anti-aliased edge feathering + white-matte color decontamination so zero white halo
 *    appears over dark starry backgrounds (#171D38).
 */
async function extractWhiteMatteCutout(inputFile, options = {}) {
  const {
    clearBotanicalGaps = false,
    clearTinyEnclosedHolesMax = 0,
    refAlphaMask = null,
    trimAndFit = null,
    resizeTo = null,
  } = options;

  const { data, info } = await sharp(inputFile)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const w = info.width;
  const h = info.height;
  const total = w * h;
  const rgba = Buffer.from(data);

  const isBgWhite = (idx, minVal = 242, maxChroma = 14) => {
    const o = idx * 4;
    const r = rgba[o];
    const g = rgba[o + 1];
    const b = rgba[o + 2];
    const mn = Math.min(r, g, b);
    const mx = Math.max(r, g, b);
    return mn >= minVal && mx - mn <= maxChroma;
  };

  // 1. Exterior flood-fill from all 4 image borders
  const bg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const trySeed = (x, y) => {
    const idx = y * w + x;
    if (!bg[idx] && isBgWhite(idx, 240, 15)) {
      bg[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    trySeed(x, 0);
    trySeed(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    trySeed(0, y);
    trySeed(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) trySeed(x - 1, y);
    if (x + 1 < w) trySeed(x + 1, y);
    if (y > 0) trySeed(x, y - 1);
    if (y + 1 < h) trySeed(x, y + 1);
  }

  // 2. Optional enclosed pure-white background gaps (between leaves/petals/twigs or outer hair loops)
  if (clearBotanicalGaps || clearTinyEnclosedHolesMax > 0 || refAlphaMask) {
    const seen = new Uint8Array(total);
    const compBuf = new Int32Array(total);

    for (let start = 0; start < total; start++) {
      if (bg[start] || seen[start] || !isBgWhite(start, 244, 12)) continue;
      let ch = 0;
      let ct = 0;
      let pureCount = 0;
      let refTransparentHits = 0;
      let sx = 0;
      let sy = 0;
      seen[start] = 1;
      compBuf[ct++] = start;

      while (ch < ct) {
        const cur = compBuf[ch++];
        if (isBgWhite(cur, 252, 6)) pureCount++;
        const x = cur % w;
        const y = (cur - x) / w;
        sx += x;
        sy += y;
        if (refAlphaMask) {
          const rx = Math.min(
            refAlphaMask.width - 1,
            Math.floor((x / w) * refAlphaMask.width),
          );
          const ry = Math.min(
            refAlphaMask.height - 1,
            Math.floor((y / h) * refAlphaMask.height),
          );
          if (refAlphaMask.data[(ry * refAlphaMask.width + rx) * 4 + 3] < 40) {
            refTransparentHits++;
          }
        }
        const neighbors = [
          x > 0 ? cur - 1 : -1,
          x + 1 < w ? cur + 1 : -1,
          y > 0 ? cur - w : -1,
          y + 1 < h ? cur + w : -1,
        ];
        for (const nb of neighbors) {
          if (nb >= 0 && !bg[nb] && !seen[nb] && isBgWhite(nb, 244, 12)) {
            seen[nb] = 1;
            compBuf[ct++] = nb;
          }
        }
      }

      const pureRatio = pureCount / ct;
      const cx = sx / ct;
      const cy = sy / ct;
      const isOuterHairLoop =
        Boolean(refAlphaMask) &&
        ct >= 16 &&
        cy < h * 0.68 &&
        (cx < w * 0.24 || cx > w * 0.73 || cy < h * 0.18) &&
        refTransparentHits / ct >= 0.35;

      const shouldClear =
        (clearBotanicalGaps && ct >= 8 && pureRatio >= 0.18) ||
        (clearTinyEnclosedHolesMax > 0 &&
          ct >= 12 &&
          ct <= clearTinyEnclosedHolesMax &&
          pureRatio >= 0.72) ||
        isOuterHairLoop;

      if (shouldClear) {
        for (let k = 0; k < ct; k++) {
          bg[compBuf[k]] = 1;
        }
      }
    }
  }

  // 3. Apply background transparency + 2-ring anti-aliased edge feathering & white decontamination
  const nearBg = new Uint8Array(total);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (bg[idx]) continue;
      let distRing = 0;
      outer: for (let dy = -2; dy <= 2; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -2; dx <= 2; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= w) continue;
          if (bg[ny * w + nx]) {
            const manhattan = Math.abs(dx) + Math.abs(dy);
            distRing = distRing === 0 ? manhattan : Math.min(distRing, manhattan);
            if (distRing === 1) break outer;
          }
        }
      }
      nearBg[idx] = distRing;
    }
  }

  for (let idx = 0; idx < total; idx++) {
    const o = idx * 4;
    if (bg[idx]) {
      rgba[o] = 0;
      rgba[o + 1] = 0;
      rgba[o + 2] = 0;
      rgba[o + 3] = 0;
      continue;
    }

    const ring = nearBg[idx];
    if (ring > 0) {
      const r = rgba[o];
      const g = rgba[o + 1];
      const b = rgba[o + 2];
      const distFromWhite = Math.hypot(255 - r, 255 - g, 255 - b);
      const maxDist = ring === 1 ? 72 : 42;
      if (distFromWhite < maxDist) {
        const norm = Math.max(0, Math.min(1, (distFromWhite - 6) / (maxDist - 6)));
        const alpha = Math.round(norm * 255);
        rgba[o + 3] = alpha;
        if (alpha > 0 && alpha < 255) {
          const a = Math.max(0.18, alpha / 255);
          rgba[o] = Math.max(0, Math.min(255, Math.round((r - (1 - a) * 255) / a)));
          rgba[o + 1] = Math.max(0, Math.min(255, Math.round((g - (1 - a) * 255) / a)));
          rgba[o + 2] = Math.max(0, Math.min(255, Math.round((b - (1 - a) * 255) / a)));
        }
      }
    }
  }

  let pipeline = sharp(rgba, { raw: { width: w, height: h, channels: 4 } });

  if (trimAndFit) {
    // Compute opaque bounding box and fit cleanly with padding
    let minX = w;
    let minY = h;
    let maxX = 0;
    let maxY = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (rgba[(y * w + x) * 4 + 3] > 16) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    const pad = 12;
    const left = Math.max(0, minX - pad);
    const top = Math.max(0, minY - pad);
    const cropW = Math.min(w - left, maxX - minX + 1 + pad * 2);
    const cropH = Math.min(h - top, maxY - minY + 1 + pad * 2);
    pipeline = pipeline.extract({ left, top, width: cropW, height: cropH }).resize({
      width: trimAndFit.width,
      height: trimAndFit.height,
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    });
  } else if (resizeTo) {
    pipeline = pipeline.resize({
      width: resizeTo.width,
      height: resizeTo.height,
      fit: resizeTo.fit || 'fill',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    });
  }

  return pipeline;
}

async function build() {
  const results = [];

  // 1. Clean unobstructed exterior plates (1536x1024 WebP matching hero-day/night)
  for (const stem of ['exterior-day', 'exterior-night']) {
    const src = resolveSource(stem);
    const dest = path.join(HOME_LAYERS_DIR, `${stem}.webp`);
    await sharp(src)
      .resize(1536, 1024, { fit: 'cover' })
      .webp({ quality: 84, effort: 6 })
      .toFile(dest);
    const stat = fs.statSync(dest);
    results.push({ file: path.relative(process.cwd(), dest), kb: (stat.size / 1024).toFixed(1) });
  }

  // 2. Seasonal overhanging branches (960x720 transparent WebP anchored upper-right)
  for (const season of ['spring', 'summer', 'autumn', 'winter']) {
    const stem = `branch-${season}`;
    const src = resolveSource(stem);
    const dest = path.join(HOME_LAYERS_DIR, `${stem}.webp`);
    const cutout = await extractWhiteMatteCutout(src, {
      // Spring/summer/autumn have zero white snow so enclosed background gaps between leaves clear cleanly;
      // winter preserves snow mounds while clearing only tiny pure-white twig gaps.
      clearBotanicalGaps: season !== 'winter',
      clearTinyEnclosedHolesMax: season === 'winter' ? 350 : 0,
      resizeTo: { width: 960, height: 720, fit: 'fill' },
    });
    await cutout.webp({ quality: 85, alphaQuality: 90, effort: 6 }).toFile(dest);
    const stat = fs.statSync(dest);
    results.push({ file: path.relative(process.cwd(), dest), kb: (stat.size / 1024).toFixed(1) });
  }

  // 3. Desk interactive props (window white fox + wax-sealed letters)
  {
    const foxSrc = resolveSource('desk-fox');
    const foxDest = path.join(HOME_LAYERS_DIR, 'desk-fox.webp');
    const foxCutout = await extractWhiteMatteCutout(foxSrc, {
      clearBotanicalGaps: false,
      trimAndFit: { width: 320, height: 320 },
    });
    await foxCutout.webp({ quality: 86, alphaQuality: 92, effort: 6 }).toFile(foxDest);
    results.push({
      file: path.relative(process.cwd(), foxDest),
      kb: (fs.statSync(foxDest).size / 1024).toFixed(1),
    });

    const lettersSrc = resolveSource('desk-letters');
    const lettersDest = path.join(HOME_LAYERS_DIR, 'desk-letters.webp');
    const lettersCutout = await extractWhiteMatteCutout(lettersSrc, {
      clearBotanicalGaps: false,
      trimAndFit: { width: 360, height: 280 },
    });
    await lettersCutout.webp({ quality: 86, alphaQuality: 92, effort: 6 }).toFile(lettersDest);
    results.push({
      file: path.relative(process.cwd(), lettersDest),
      kb: (fs.statSync(lettersDest).size / 1024).toFixed(1),
    });
  }

  // 4. Companion contextual poses (640x640 transparent WebP matching pink-front-pen.webp framing)
  const refCompanionRaw = await sharp(path.join(COMPANION_DIR, 'pink-front-pen.webp'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const refAlphaMask = {
    data: refCompanionRaw.data,
    width: refCompanionRaw.info.width,
    height: refCompanionRaw.info.height,
  };

  for (const pose of ['blink', 'wave', 'sleep', 'read', 'write', 'music']) {
    const src = resolveSource(`companion-${pose}`);
    const dest = path.join(COMPANION_DIR, `pink-${pose}.webp`);
    const cutout = await extractWhiteMatteCutout(src, {
      clearBotanicalGaps: false,
      refAlphaMask,
      resizeTo: { width: 640, height: 640, fit: 'fill' },
    });
    await cutout.webp({ quality: 86, alphaQuality: 92, effort: 6 }).toFile(dest);
    results.push({
      file: path.relative(process.cwd(), dest),
      kb: (fs.statSync(dest).size / 1024).toFixed(1),
    });
  }

  const totalKb = results.reduce((acc, item) => acc + Number(item.kb), 0);
  for (const r of results) {
    console.log(`  ✓ ${r.file.padEnd(44)} ${r.kb.padStart(6)} KB`);
  }
  console.log(`Built ${results.length} layered & companion WebP assets (${(totalKb / 1024).toFixed(2)} MB total).`);
}

await build();
