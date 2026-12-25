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

  /* ---------- the page's four corners ----------
   *
   * `pageBox` above finds an axis-aligned rectangle, which is the right answer
   * for a page photographed square-on and the wrong one for a page photographed
   * from an angle: that page is a trapezoid, and the tightest rectangle around
   * a trapezoid still contains the desk in two of its corners. Straightening
   * cannot help either — rotation moves a tilted rectangle, it does not square
   * up a shape whose opposite sides are different lengths.
   *
   * So the four corners are found as corners, and the page is mapped back onto
   * a rectangle through the projective transform that connects them.
   *
   * THIS IS MEASUREMENT, AND IT REFUSES RATHER THAN GUESSES. The page is the
   * largest connected bright region; its corners are the extremes of x+y and
   * x−y across that region, which are the true corners of any convex quad. When
   * there is too little contrast to separate paper from surround, when the
   * region found is too small to be a page, or when the quad is too close to a
   * rectangle to be worth warping, this returns null and nothing is applied. A
   * wrong warp is far worse than no warp — it bends text that was straight.
   */

  /* A page must fill at least this much of the frame. Below it, the bright
     region found is a highlight or a reflection, not the document. */
  PAGE_MIN_AREA: 0.18,
  /* Four corners within this many degrees of square is already a rectangle;
     warping it would be arithmetic noise applied to a good page. */
  SQUARE_ENOUGH_DEG: 2.5,

  /**
   * The largest 4-connected run of set pixels.
   *
   * Iterative rather than recursive: a page fills hundreds of thousands of
   * pixels, and the recursive form overflows the stack on the first photo that
   * is mostly paper.
   */
  _largestBlob(mask, w, h) {
    const label = new Int32Array(mask.length).fill(-1);
    const stack = new Int32Array(mask.length);
    let bestId = -1, bestSize = 0, id = 0;

    for (let start = 0; start < mask.length; start++) {
      if (!mask[start] || label[start] !== -1) continue;
      let top = 0, size = 0;
      label[start] = id;
      stack[top++] = start;
      while (top) {
        const p = stack[--top];
        size++;
        const x = p % w, y = (p / w) | 0;
        if (x > 0     && mask[p - 1] && label[p - 1] === -1) { label[p - 1] = id; stack[top++] = p - 1; }
        if (x < w - 1 && mask[p + 1] && label[p + 1] === -1) { label[p + 1] = id; stack[top++] = p + 1; }
        if (y > 0     && mask[p - w] && label[p - w] === -1) { label[p - w] = id; stack[top++] = p - w; }
        if (y < h - 1 && mask[p + w] && label[p + w] === -1) { label[p + w] = id; stack[top++] = p + w; }
      }
      if (size > bestSize) { bestSize = size; bestId = id; }
      id++;
    }
    return bestId === -1 ? null : { label, id: bestId, size: bestSize };
  },

  /** Interior angle at b, in degrees. */
  _angleAt(a, b, c) {
    const v1x = a[0] - b[0], v1y = a[1] - b[1];
    const v2x = c[0] - b[0], v2y = c[1] - b[1];
    const m = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
    if (!m) return 90;
    return Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / m))) * 180 / Math.PI;
  },

  /**
   * The page's four corners, as fractions of the frame.
   *
   * @returns { tl, tr, br, bl, offSquare } with each corner [x, y] in 0..1, and
   *          `offSquare` the largest deviation from a right angle in degrees —
   *          or null when no page could be measured.
   */
  corners(small) {
    const { g, w, h } = small;

    /* The threshold comes from the picture's own range, for the same reason it
       does in pageBox: on a photo where the desk fills most of the frame, any
       threshold derived from the paper level sits above the desk and finds
       nothing. Halfway between darkest and lightest separates the two whatever
       their proportions. */
    let min = 255, max = 0;
    for (let i = 0; i < g.length; i++) { if (g[i] < min) min = g[i]; if (g[i] > max) max = g[i]; }
    if (max - min < 40) return null;                 // nothing to separate
    const t = (min + max) / 2;

    const mask = new Uint8Array(g.length);
    for (let i = 0; i < g.length; i++) mask[i] = g[i] >= t ? 1 : 0;

    const blob = this._largestBlob(mask, w, h);
    if (!blob || blob.size < g.length * this.PAGE_MIN_AREA) return null;

    /* For a convex shape, the extremes of x+y and x−y ARE its corners: x+y is
       smallest at the top-left and largest at the bottom-right, x−y largest at
       the top-right and smallest at the bottom-left. No edge fitting needed. */
    let tl = null, tr = null, br = null, bl = null;
    let tlV = Infinity, brV = -Infinity, trV = -Infinity, blV = Infinity;
    for (let p = 0; p < blob.label.length; p++) {
      if (blob.label[p] !== blob.id) continue;
      const x = p % w, y = (p / w) | 0;
      const s = x + y, d = x - y;
      if (s < tlV) { tlV = s; tl = [x, y]; }
      if (s > brV) { brV = s; br = [x, y]; }
      if (d > trV) { trV = d; tr = [x, y]; }
      if (d < blV) { blV = d; bl = [x, y]; }
    }
    if (!tl || !tr || !br || !bl) return null;

    /* Degenerate quads: a near-straight edge, or two corners landing on the
       same pixel, both produce a transform that collapses the page. */
    const side = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const shortest = Math.min(side(tl, tr), side(tr, br), side(br, bl), side(bl, tl));
    if (shortest < Math.min(w, h) * 0.15) return null;

    const offSquare = Math.max(
      Math.abs(this._angleAt(bl, tl, tr) - 90),
      Math.abs(this._angleAt(tl, tr, br) - 90),
      Math.abs(this._angleAt(tr, br, bl) - 90),
      Math.abs(this._angleAt(br, bl, tl) - 90)
    );

    const f = pt => [pt[0] / w, pt[1] / h];
    return { tl: f(tl), tr: f(tr), br: f(br), bl: f(bl), offSquare: +offSquare.toFixed(2) };
  },

  /**
   * Solve an n×n system by Gaussian elimination with partial pivoting.
   *
   * Pivoting is not optional here: a page photographed square-on produces a
   * matrix with zeros on the diagonal, which is exactly the case that divides
   * by zero without it — and the square-on page is the common one.
   */
  _solve(A, b) {
    const n = b.length;
    for (let i = 0; i < n; i++) {
      let pivot = i;
      for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[pivot][i])) pivot = r;
      if (Math.abs(A[pivot][i]) < 1e-10) return null;          // singular
      if (pivot !== i) { [A[i], A[pivot]] = [A[pivot], A[i]]; [b[i], b[pivot]] = [b[pivot], b[i]]; }
      for (let r = i + 1; r < n; r++) {
        const factor = A[r][i] / A[i][i];
        if (!factor) continue;
        for (let c = i; c < n; c++) A[r][c] -= factor * A[i][c];
        b[r] -= factor * b[i];
      }
    }
    const x = new Float64Array(n);
    for (let i = n - 1; i >= 0; i--) {
      let s = b[i];
      for (let c = i + 1; c < n; c++) s -= A[i][c] * x[c];
      x[i] = s / A[i][i];
    }
    return x;
  },

  /**
   * Flatten the page: map the quad back onto a rectangle.
   *
   * The transform is solved in the direction DESTINATION → SOURCE, so that
   * every output pixel is filled by reading the input rather than written by
   * scattering it. Scattering leaves holes wherever the output stretches; this
   * cannot, because each output pixel is visited exactly once.
   */
  flatten(canvas, quad) {
    const W = canvas.width, H = canvas.height;
    const px = pt => [pt[0] * W, pt[1] * H];
    const [tl, tr, br, bl] = [px(quad.tl), px(quad.tr), px(quad.br), px(quad.bl)];

    const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    /* The page's real proportions are unknowable from one photo, so take the
       average of each pair of opposite edges — the honest middle between the
       near edge, which the lens enlarged, and the far one, which it shrank. */
    const outW = Math.max(16, Math.round((len(tl, tr) + len(bl, br)) / 2));
    const outH = Math.max(16, Math.round((len(tl, bl) + len(tr, br)) / 2));

    // Rectangle corner -> page corner, in the same order.
    const pairs = [
      [[0, 0], tl], [[outW, 0], tr], [[outW, outH], br], [[0, outH], bl]
    ];
    const A = [], b = [];
    for (const [[u, v], [x, y]] of pairs) {
      A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]); b.push(x);
      A.push([0, 0, 0, u, v, 1, -u * y, -v * y]); b.push(y);
    }
    const hh = this._solve(A, b);
    if (!hh) return null;
    const [a0, a1, a2, a3, a4, a5, a6, a7] = hh;

    const src = canvas.getContext('2d').getImageData(0, 0, W, H).data;
    const out = document.createElement('canvas');
    out.width = outW; out.height = outH;
    const ctx = out.getContext('2d');
    const dst = ctx.createImageData(outW, outH);
    const d = dst.data;

    for (let v = 0; v < outH; v++) {
      for (let u = 0; u < outW; u++) {
        const denom = a6 * u + a7 * v + 1;
        const sx = (a0 * u + a1 * v + a2) / denom;
        const sy = (a3 * u + a4 * v + a5) / denom;
        const o = (v * outW + u) * 4;

        // Outside the photo: paper, so an imperfect corner reads as more page.
        if (sx < 0 || sy < 0 || sx > W - 1 || sy > H - 1) {
          d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = 255;
          continue;
        }

        // Bilinear: nearest-neighbour makes a stair-step of every line of text.
        const x0 = sx | 0, y0 = sy | 0;
        const x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1);
        const fx = sx - x0, fy = sy - y0;
        const i00 = (y0 * W + x0) * 4, i10 = (y0 * W + x1) * 4;
        const i01 = (y1 * W + x0) * 4, i11 = (y1 * W + x1) * 4;
        const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy);
        const w01 = (1 - fx) * fy,       w11 = fx * fy;
        for (let ch = 0; ch < 3; ch++) {
          d[o + ch] = src[i00 + ch] * w00 + src[i10 + ch] * w10
                    + src[i01 + ch] * w01 + src[i11 + ch] * w11;
        }
        d[o + 3] = 255;
      }
    }

    ctx.putImageData(dst, 0, 0);
    return out;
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
    const quad = this.corners(small);

    return {
      width: canvas.width, height: canvas.height,
      paperLevel: paper, inkLevel: ink, threshold,
      inkFraction: +inkFraction.toFixed(5),
      blank: inkFraction < this.BLANK_INK_FRACTION,
      skew,
      box,
      /* Only worth cropping if there is something to remove. A box that is
         already the whole page is not a crop, it is a copy. */
      croppable: box.w < 0.99 || box.h < 0.99,
      quad,
      /* A page shot square-on measures a degree or two off square from pixel
         noise alone. Warping that is work done to achieve nothing, with
         resampling blur as the only visible result. */
      skewedCorners: Boolean(quad) && quad.offSquare >= this.SQUARE_ENOUGH_DEG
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
  /* ---------- punch holes (§22) ----------
     Filed pages carry two or three round holes down one margin. They survive
     every other cleanup step as solid black discs, and on a black-and-white
     scan they are the darkest thing on the page.

     THE RULE THAT KEEPS THIS SAFE: only holes found in a LINE OF AT LEAST TWO,
     of similar size, in a margin, are filled. A single dark blob is far more
     likely to be a full stop, a logo or a staple than a punch hole, and filling
     content with white is the one failure here nobody could undo. */

  PUNCH_MARGIN: 0.12,        // how far in from an edge to look
  PUNCH_MIN_FRAC: 0.008,     // smallest hole, as a fraction of the short edge
  PUNCH_MAX_FRAC: 0.06,      // largest

  /**
   * Round dark blobs sitting in a margin, in small-image coordinates.
   * Returns [] unless at least two line up, which is what makes it a punch.
   */
  findPunchHoles(small) {
    const { g, w, h } = small;
    const short = Math.min(w, h);
    const minR = Math.max(2, short * this.PUNCH_MIN_FRAC / 2);
    const maxR = Math.max(minR + 1, short * this.PUNCH_MAX_FRAC / 2);
    const dark = this.percentile(small, 0.02) + 18;

    const seen = new Uint8Array(g.length);
    const blobs = [];

    const inMargin = (x, y) =>
      x < w * this.PUNCH_MARGIN || x > w * (1 - this.PUNCH_MARGIN) ||
      y < h * this.PUNCH_MARGIN || y > h * (1 - this.PUNCH_MARGIN);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        if (seen[i] || g[i] > dark || !inMargin(x, y)) continue;

        // Flood fill this dark region, bounded so one long dark edge cannot
        // swallow the whole image.
        let x0 = x, x1 = x, y0 = y, y1 = y, n = 0;
        const stack = [i];
        seen[i] = 1;
        while (stack.length && n < 20000) {
          const j = stack.pop(); n++;
          const jx = j % w, jy = (j / w) | 0;
          if (jx < x0) x0 = jx; if (jx > x1) x1 = jx;
          if (jy < y0) y0 = jy; if (jy > y1) y1 = jy;
          for (const k of [j - 1, j + 1, j - w, j + w]) {
            if (k < 0 || k >= g.length || seen[k] || g[k] > dark) continue;
            // Do not wrap around the row edges.
            if ((k === j - 1 && jx === 0) || (k === j + 1 && jx === w - 1)) continue;
            seen[k] = 1; stack.push(k);
          }
        }

        const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
        const r = (bw + bh) / 4;
        if (r < minR || r > maxR) continue;
        // Round: width and height within a quarter of each other, and the blob
        // actually fills its box the way a disc does.
        if (Math.abs(bw - bh) > Math.max(bw, bh) * 0.35) continue;
        if (n < bw * bh * 0.55) continue;
        blobs.push({ cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, r, w: bw, h: bh });
      }
    }

    /* Two or more, roughly the same size, roughly in a line. Holes down the
       left margin share an x; along the top they share a y. */
    const alike = (a, b) => Math.abs(a.r - b.r) < Math.max(a.r, b.r) * 0.4;
    for (const axis of ['cx', 'cy']) {
      const other = axis === 'cx' ? 'cy' : 'cx';
      const groups = [];
      for (const b of blobs) {
        const g2 = groups.find(gr => Math.abs(gr[0][axis] - b[axis]) < Math.max(4, b.r * 2) && alike(gr[0], b));
        if (g2) g2.push(b); else groups.push([b]);
      }
      const line = groups.filter(gr => gr.length >= 2)
                         .sort((a, b) => b.length - a.length)[0];
      if (line) return line.sort((a, b) => a[other] - b[other]);
    }
    return [];
  },

  /**
   * Paint the holes out with the paper around them.
   *
   * The fill colour is sampled from a ring just outside each hole rather than
   * assumed to be white, so a cream or greying page does not gain three bright
   * white discs where the holes were.
   */
  fillPunchHoles(canvas, holes, scale) {
    if (!holes.length) return canvas;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    for (const hole of holes) {
      const cx = hole.cx * scale, cy = hole.cy * scale;
      const r = hole.r * scale * 1.25;              // a little wider than the hole
      const ring = Math.max(2, Math.round(r * 0.4));

      // Sample the paper in a box around the hole, ignoring the hole itself.
      const bx = Math.max(0, Math.round(cx - r - ring));
      const by = Math.max(0, Math.round(cy - r - ring));
      const bw = Math.min(canvas.width - bx, Math.round((r + ring) * 2));
      const bh = Math.min(canvas.height - by, Math.round((r + ring) * 2));
      if (bw <= 0 || bh <= 0) continue;

      const data = ctx.getImageData(bx, by, bw, bh).data;
      let rs = 0, gs = 0, bs = 0, n = 0;
      for (let y = 0; y < bh; y++) {
        for (let x = 0; x < bw; x++) {
          const dx = bx + x - cx, dy = by + y - cy;
          if (Math.hypot(dx, dy) < r) continue;     // inside the hole
          const i = (y * bw + x) * 4;
          rs += data[i]; gs += data[i + 1]; bs += data[i + 2]; n++;
        }
      }
      if (!n) continue;

      ctx.fillStyle = `rgb(${Math.round(rs / n)},${Math.round(gs / n)},${Math.round(bs / n)})`;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    return canvas;
  },

  /* ---------- two-page book split (§22) ----------
     A photographed book is one image holding two pages with a shadowed gutter
     down the middle. Splitting it is only attempted on a clearly landscape
     image with a genuine dark band near the centre — a portrait page has no
     gutter, and cutting one in half would destroy it. */

  /**
   * Where to cut a spread, or null.
   * @returns { x, confidence } in small-image coordinates
   */
  findGutter(small) {
    const { g, w, h } = small;
    if (w < h * 1.15) return null;               // not a spread

    // Mean darkness of each column, over the middle band of the page so the
    // top and bottom edges do not dominate.
    const y0 = Math.round(h * 0.15), y1 = Math.round(h * 0.85);
    const col = new Float32Array(w);
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let y = y0; y < y1; y++) sum += g[y * w + x];
      col[x] = sum / (y1 - y0);
    }

    const from = Math.round(w * 0.35), to = Math.round(w * 0.65);
    let darkest = from, min = Infinity;
    for (let x = from; x <= to; x++) if (col[x] < min) { min = col[x]; darkest = x; }

    // How much darker than the page either side of it?
    let around = 0, n = 0;
    for (let x = Math.round(w * 0.1); x < Math.round(w * 0.9); x++) {
      if (Math.abs(x - darkest) < w * 0.06) continue;
      around += col[x]; n++;
    }
    const contrast = n ? (around / n - min) / 255 : 0;

    /* A real gutter is markedly darker than the paper around it. Below this
       the "darkest column" is just noise, and splitting there would cut a
       single wide page in half. */
    return contrast > 0.12 ? { x: darkest, confidence: +contrast.toFixed(3) } : null;
  },

  /** Cut a spread into two page canvases, left first. */
  splitAt(canvas, xFraction) {
    const cut = Math.round(canvas.width * xFraction);
    const make = (sx, sw) => {
      const c = document.createElement('canvas');
      c.width = sw; c.height = canvas.height;
      c.getContext('2d').drawImage(canvas, sx, 0, sw, canvas.height, 0, 0, sw, canvas.height);
      return c;
    };
    return [make(0, cut), make(cut, canvas.width - cut)];
  },

  async run(blob, opts = {}) {
    const {
      corners = true, deskew = true, autoCrop = true, whiten = true,
      grayscale = false, punchHoles = true, strength = 1, onProgress
    } = opts;

    onProgress?.({ stage: 'Reading the page', progress: 0.1 });
    let canvas = await this.toCanvas(blob);
    const before = this.analyse(canvas);
    const applied = [];

    /* Corners first, and when it runs it does the cropping too — the warp
       maps the page's own outline onto the output, so there is no border left
       to trim. Cropping first would be worse than redundant: it would cut the
       page's corners off before they could be measured. */
    let flattened = false;
    if (corners && before.skewedCorners) {
      onProgress?.({ stage: 'Squaring the corners', progress: 0.25 });
      const out = this.flatten(canvas, before.quad);
      if (out) {
        canvas = out;
        flattened = true;
        applied.push(`squared the corners (${before.quad.offSquare.toFixed(1)}° out)`);
      }
    }

    if (autoCrop && !flattened && before.croppable) {
      onProgress?.({ stage: 'Trimming the edges', progress: 0.3 });
      canvas = this.crop(canvas, before.box);
      applied.push('trimmed the border');
    }

    /* Re-measured after a warp rather than reused, because squaring the page
       changes its tilt — the original reading would rotate a page that is now
       straight. `before` itself is left alone: it is what gets reported, and a
       "before" that quietly became an "after" would make the flow describe a
       photo nobody took. */
    const tilt = flattened ? this.analyse(canvas).skew : before.skew;

    if (deskew && Math.abs(tilt.degrees) >= 0.4 && tilt.confidence > 0.05) {
      onProgress?.({ stage: 'Straightening', progress: 0.5 });
      // Re-measure on the cropped page: with the desk gone the estimate is
      // cleaner, and cropping cannot have changed the angle.
      const now = this.analyse(canvas).skew;
      const angle = now.confidence > 0.05 ? now.degrees : tilt.degrees;
      canvas = this.rotate(canvas, angle);
      applied.push(`straightened ${Math.abs(angle).toFixed(1)}°`);
    }

    /* Before whitening, because whitening lifts the paper and would leave the
       holes as the only dark thing left — and after cropping, so the margin
       being searched is the page's margin rather than the desk's. */
    if (punchHoles) {
      const small = this.downscale(this.gray(canvas), this.ESTIMATE_WIDTH);
      const holes = this.findPunchHoles(small);
      if (holes.length) {
        onProgress?.({ stage: 'Filling the punch holes', progress: 0.6 });
        canvas = this.fillPunchHoles(canvas, holes, canvas.width / small.w);
        applied.push(`filled ${holes.length} punch hole${holes.length === 1 ? '' : 's'}`);
      }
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
    const out = await canvasBlob(canvas, 'image/jpeg', 0.9);
    const after = this.analyse(canvas);

    return { blob: out, before, after, applied };
  }
};
