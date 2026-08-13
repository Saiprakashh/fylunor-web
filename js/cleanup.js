/* Fylunor — scanner cleanup.
 *
 * What a phone camera gives you and what a scanner would have given you are
 * different things: the photo is tilted a degree or two, the paper is grey or
 * yellow rather than white, one side is in shadow, and there is a strip of desk
 * around the edge. This straightens, whitens, trims and — where a page has
 * nothing on it — says so.
 *
 * It works on IMAGES, not PDFs, which is why it exists at all: scans keep their
 * page pictures alongside the PDF (see editors/scan.js afterSave), so nothing
 * here needs pdf.js to rasterise anything. Every step is ordinary canvas work.
 *
 * Every measurement is returned alongside the result. A cleanup that silently
 * decides your page was blank, or rotates it three degrees the wrong way, should
 * be arguable with — so the flow shows what was detected before applying it.
 */

const Cleanup = {
  /* Estimating on a full 12-megapixel photo is wasted work; the skew of a page
     is just as visible at 600px across, and the loop runs 40 times. */
  ESTIMATE_WIDTH: 600,
  MAX_SKEW_DEG: 8,
  SKEW_STEP_DEG: 0.4,
  BLANK_INK_FRACTION: 0.004,

  async toCanvas(blob) {
    const bmp = await createImageBitmap(blob);
    const c = document.createElement('canvas');
    c.width = bmp.width; c.height = bmp.height;
    c.getContext('2d').drawImage(bmp, 0, 0);
    bmp.close?.();
    return c;
  },

  /** Luminance only — every measurement below works on one channel. */
  gray(canvas) {
    const { width: w, height: h } = canvas;
    const d = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    const g = new Uint8Array(w * h);
    for (let i = 0, p = 0; i < d.length; i += 4, p++) {
      g[p] = (d[i] * 0.2126 + d[i + 1] * 0.7152 + d[i + 2] * 0.0722) | 0;
    }
    return { g, w, h };
  },

  /** A smaller copy for estimation. Nearest-neighbour is plenty at this size. */
  downscale({ g, w, h }, targetW) {
    if (w <= targetW) return { g, w, h };
    const s = targetW / w;
    const nw = Math.max(1, Math.round(w * s));
    const nh = Math.max(1, Math.round(h * s));
    const out = new Uint8Array(nw * nh);
    for (let y = 0; y < nh; y++) {
      const sy = Math.min(h - 1, (y / s) | 0);
      for (let x = 0; x < nw; x++) {
        out[y * nw + x] = g[sy * w + Math.min(w - 1, (x / s) | 0)];
      }
    }
    return { g: out, w: nw, h: nh };
  },

  /** Percentile of the luminance histogram. Paper is high, ink is low. */
  percentile({ g }, p) {
    const hist = new Uint32Array(256);
    for (let i = 0; i < g.length; i++) hist[g[i]]++;
    const target = g.length * p;
    let seen = 0;
    for (let v = 0; v < 256; v++) {
      seen += hist[v];
      if (seen >= target) return v;
    }
    return 255;
  },

  /**
   * Skew, by projection profile.
   *
   * Text lines stack horizontally, so when the page is straight the count of
   * ink per row is spiky — lots on a line, almost none between. Tilt it and the
   * lines smear across rows and the spikes flatten. So: try each angle, project
   * the ink onto rows, and keep the angle whose profile is most concentrated.
   * Sum of squares measures that concentration.
   *
   * Nothing is rotated to test an angle — the row a pixel lands in is just
   * `y + x·tan(a)`, which is one multiply per ink pixel.
   */
  estimateSkew(small, threshold) {
    const { g, w, h } = small;

    // Collect ink pixel coordinates once, then reuse for every angle.
    const xs = [], ys = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (g[y * w + x] < threshold) { xs.push(x); ys.push(y); }
      }
    }
    if (xs.length < 50) return { degrees: 0, confidence: 0, inkPixels: xs.length };

    let best = 0, bestScore = -1, flatScore = 0;
    for (let deg = -this.MAX_SKEW_DEG; deg <= this.MAX_SKEW_DEG; deg += this.SKEW_STEP_DEG) {
      const t = Math.tan(deg * Math.PI / 180);
      const bins = new Uint32Array(h + Math.ceil(Math.abs(t) * w) + 2);
      const offset = t < 0 ? Math.ceil(-t * w) : 0;
      for (let i = 0; i < xs.length; i++) {
        const row = (ys[i] + t * xs[i] + offset) | 0;
        if (row >= 0 && row < bins.length) bins[row]++;
      }
      let score = 0;
      for (let i = 0; i < bins.length; i++) score += bins[i] * bins[i];
      if (Math.abs(deg) < this.SKEW_STEP_DEG / 2) flatScore = score;
      if (score > bestScore) { bestScore = score; best = deg; }
    }

    /* How much better the winning angle is than leaving it alone. A page of
       photographs has no text lines and every angle scores about the same —
       that reads as low confidence, and the flow does not offer to rotate it. */
    const confidence = flatScore > 0 ? Math.max(0, (bestScore - flatScore) / flatScore) : 0;

    /* The search runs over `y + tan(a)·x`, which is flattest at the NEGATIVE of
       the page's tilt — shearing the opposite way is what undoes it. Negating
       here means this function reports the skew the page actually has, which is
       what a caller (and a reader) expects; rotate() then undoes it. Reported
       the other way round it read plausibly and turned every page the wrong
       way, doubling the tilt instead of removing it. */
    return { degrees: +(-best).toFixed(2), confidence: +confidence.toFixed(4), inkPixels: xs.length };
  },

  /**
   * Where the PAGE is, which is not where the text is.
   *
   * The first version looked for the bounding box of the ink, and that is the
   * wrong question. On a page photographed against a desk it under-trimmed,
   * because the dark desk is ink-dark and counted as content. On a page with no
   * desk at all it over-trimmed catastrophically — it cropped away the margins
   * to hug the text block, turning a page into a column.
   *
   * So this looks for the desk instead: walk in from each edge while the row or
   * column is a dark BAND — mean luminance far below the paper level — and stop
   * the moment it starts looking like paper. Margins are paper, so they survive;
   * a desk is not, so it does not.
   */
  pageBox(small) {
    const { g, w, h } = small;

    const rowMeans = new Float32Array(h), colMeans = new Float32Array(w);
    for (let y = 0; y < h; y++) { let s = 0; for (let x = 0; x < w; x++) s += g[y * w + x]; rowMeans[y] = s / w; }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = 0; y < h; y++) s += g[y * w + x]; colMeans[x] = s / h; }

    /* The threshold is derived from the picture's own range, not from the paper
       level. Deriving it from paper fails exactly when it matters most: on a
       photo where the desk fills three-quarters of the frame, the 90th
       percentile IS desk, the threshold collapses below it, and nothing gets
       trimmed. Halfway between the darkest and lightest band separates the two
       whatever their proportions. */
    const split = arr => {
      let min = Infinity, max = -Infinity;
      for (let i = 0; i < arr.length; i++) { if (arr[i] < min) min = arr[i]; if (arr[i] > max) max = arr[i]; }
      // Too little contrast to call anything a border.
      return (max - min) < 30 ? -1 : (min + max) / 2;
    };
    const rowSplit = split(rowMeans), colSplit = split(colMeans);

    let top = 0, bottom = h - 1, left = 0, right = w - 1;
    // Never eat more than a third from any side: past that it is not a border,
    // and something has been misread.
    const capY = Math.floor(h / 3), capX = Math.floor(w / 3);
    if (rowSplit > 0) {
      while (top < capY && rowMeans[top] < rowSplit) top++;
      while (bottom > h - 1 - capY && rowMeans[bottom] < rowSplit) bottom--;
    }
    if (colSplit > 0) {
      while (left < capX && colMeans[left] < colSplit) left++;
      while (right > w - 1 - capX && colMeans[right] < colSplit) right--;
    }

    return { x: left / w, y: top / h, w: (right - left + 1) / w, h: (bottom - top + 1) / h };
  },

  /** Everything worth knowing before touching a pixel. */
  analyse(canvas) {
    const full = this.gray(canvas);
    const small = this.downscale(full, this.ESTIMATE_WIDTH);

    const paper = this.percentile(small, 0.90);
    const ink = this.percentile(small, 0.05);
    // Midway between paper and ink, but never so high that clean paper counts.
    const threshold = Math.max(24, Math.min(paper - 12, (paper + ink) / 2));

    let inkCount = 0;
    for (let i = 0; i < small.g.length; i++) if (small.g[i] < threshold) inkCount++;
    const inkFraction = inkCount / small.g.length;

    const skew = this.estimateSkew(small, threshold);
    const box = this.pageBox(small);

    return {
      width: canvas.width, height: canvas.height,
      paperLevel: paper, inkLevel: ink, threshold,
      inkFraction: +inkFraction.toFixed(5),
      blank: inkFraction < this.BLANK_INK_FRACTION,
      skew,
      box,
      /* Only worth cropping if there is something to remove. A box that is
         already the whole page is not a crop, it is a copy. */
      croppable: box.w < 0.99 || box.h < 0.99
    };
  },

  /* ---------- the operations ---------- */

  rotate(canvas, degrees) {
    if (!degrees) return canvas;
    const rad = -degrees * Math.PI / 180;      // undo the measured tilt
    const { width: w, height: h } = canvas;
    const cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
    const nw = Math.ceil(w * cos + h * sin);
    const nh = Math.ceil(w * sin + h * cos);

    const out = document.createElement('canvas');
    out.width = nw; out.height = nh;
    const ctx = out.getContext('2d');
    // Fill with paper, not black — the corners exposed by rotating should look
    // like more page, not like a frame.
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, nw, nh);
    ctx.translate(nw / 2, nh / 2);
    ctx.rotate(rad);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(canvas, -w / 2, -h / 2);
    return out;
  },

  crop(canvas, box, padFraction = 0) {
    const pad = Math.round(Math.min(canvas.width, canvas.height) * padFraction);
    const x = Math.max(0, Math.round(box.x * canvas.width) - pad);
    const y = Math.max(0, Math.round(box.y * canvas.height) - pad);
    const w = Math.min(canvas.width - x, Math.round(box.w * canvas.width) + pad * 2);
    const h = Math.min(canvas.height - y, Math.round(box.h * canvas.height) + pad * 2);
    if (w <= 0 || h <= 0) return canvas;

    const out = document.createElement('canvas');
    out.width = w; out.height = h;
    out.getContext('2d').drawImage(canvas, x, y, w, h, 0, 0, w, h);
    return out;
  },

  /**
   * Even out the lighting and make the paper white.
   *
   * A photograph of a page is rarely lit evenly — one edge is in shadow, and a
   * global threshold turns that shadow into a grey wash or eats the text in it.
   * So the paper level is estimated LOCALLY: take the lightest value in each
   * block, smooth those into an illumination map, and divide the image by it.
   * What remains is ink on white regardless of how the light fell.
   */
  whiten(canvas, strength = 1) {
    const { width: w, height: h } = canvas;
    const ctx = canvas.getContext('2d');
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;

    const BLOCK = Math.max(16, Math.round(Math.min(w, h) / 24));
    const bx = Math.ceil(w / BLOCK), by = Math.ceil(h / BLOCK);
    const bg = new Float32Array(bx * by);

    for (let j = 0; j < by; j++) {
      for (let i = 0; i < bx; i++) {
        let max = 0;
        const y1 = Math.min(h, (j + 1) * BLOCK), x1 = Math.min(w, (i + 1) * BLOCK);
        for (let y = j * BLOCK; y < y1; y += 2) {
          for (let x = i * BLOCK; x < x1; x += 2) {
            const p = (y * w + x) * 4;
            const l = d[p] * 0.2126 + d[p + 1] * 0.7152 + d[p + 2] * 0.0722;
            if (l > max) max = l;
          }
        }
        bg[j * bx + i] = Math.max(1, max);
      }
    }

    const sample = (fx, fy) => {
      // Bilinear across the block grid, so the correction has no visible seams.
      const gx = Math.min(bx - 1, Math.max(0, fx / BLOCK - 0.5));
      const gy = Math.min(by - 1, Math.max(0, fy / BLOCK - 0.5));
      const x0 = Math.floor(gx), y0 = Math.floor(gy);
      const x1 = Math.min(bx - 1, x0 + 1), y1 = Math.min(by - 1, y0 + 1);
      const tx = gx - x0, ty = gy - y0;
      const a = bg[y0 * bx + x0], b = bg[y0 * bx + x1];
      const c = bg[y1 * bx + x0], e = bg[y1 * bx + x1];
      return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + e * tx) * ty;
    };

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4;
        const level = sample(x, y);
        for (let k = 0; k < 3; k++) {
          const corrected = Math.min(255, d[p + k] * 255 / level);
          d[p + k] = d[p + k] + (corrected - d[p + k]) * strength;
        }
      }
    }

    const out = document.createElement('canvas');
    out.width = w; out.height = h;
    out.getContext('2d').putImageData(img, 0, 0);
    return out;
  },

  /* ---------- running it ---------- */

  /**
   * Order matters, and not in the way it first appears.
   *
   * Trim BEFORE straightening. The desk around a photographed page is
   * axis-aligned in the original, which is exactly what the row-and-column edge
   * test can see; rotate first and that border becomes a diagonal band that no
   * row is dark enough to trigger on, so the trim silently does nothing. That
   * was the first version, and it grew the image instead of shrinking it.
   *
   * Then straighten — the wedges rotation exposes are filled with paper, so
   * they read as margin rather than as a frame.
   *
   * Whiten last, once the desk is gone: a dark border in the frame drags the
   * local illumination estimate down and the page comes out grey.
   */
  async run(blob, opts = {}) {
    const {
      deskew = true, autoCrop = true, whiten = true,
      grayscale = false, strength = 1, onProgress
    } = opts;

    onProgress?.({ stage: 'Reading the page', progress: 0.1 });
    let canvas = await this.toCanvas(blob);
    const before = this.analyse(canvas);
    const applied = [];

    if (autoCrop && before.croppable) {
      onProgress?.({ stage: 'Trimming the edges', progress: 0.3 });
      canvas = this.crop(canvas, before.box);
      applied.push('trimmed the border');
    }

    if (deskew && Math.abs(before.skew.degrees) >= 0.4 && before.skew.confidence > 0.05) {
      onProgress?.({ stage: 'Straightening', progress: 0.5 });
      // Re-measure on the cropped page: with the desk gone the estimate is
      // cleaner, and cropping cannot have changed the angle.
      const now = this.analyse(canvas).skew;
      const angle = now.confidence > 0.05 ? now.degrees : before.skew.degrees;
      canvas = this.rotate(canvas, angle);
      applied.push(`straightened ${Math.abs(angle).toFixed(1)}°`);
    }

    if (whiten) {
      onProgress?.({ stage: 'Evening out the light', progress: 0.7 });
      canvas = this.whiten(canvas, strength);
      applied.push('whitened the paper');
    }

    if (grayscale) {
      onProgress?.({ stage: 'Removing colour', progress: 0.85 });
      canvas = toGrayCanvas(canvas);
      applied.push('removed colour');
    }

    onProgress?.({ stage: 'Saving', progress: 0.95 });
    const out = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.9));
    const after = this.analyse(canvas);

    return { blob: out, before, after, applied };
  }
};
