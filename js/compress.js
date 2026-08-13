/* Fylunor — PDF compression.
 *
 * Two genuinely different operations, because "compress a PDF" means different
 * things depending on what is actually taking up the space:
 *
 *   Lossless  — qpdf restructures the file (object streams, re-deflate). Nothing
 *               is altered visually; typically 10–50% on unoptimised files and
 *               close to nothing on files that are already tight.
 *   Rebuild   — pages are re-rendered at a chosen DPI and stored as JPEG. This
 *               is where the big wins are on scans and photo-heavy PDFs, at the
 *               cost of resolution. Vector art and live text become pixels, so
 *               any text layer is re-drawn invisibly on top to keep the file
 *               searchable and selectable.
 *
 * Nothing is ever saved that came out larger than it went in.
 */

/* Grayscale by redrawing through a canvas filter. Per-pixel maths would be the
   obvious way and is both slower and worse — the filter uses the same
   luminance weighting the browser uses everywhere else. */
function toGrayCanvas(canvas) {
  const c = document.createElement('canvas');
  c.width = canvas.width; c.height = canvas.height;
  const ctx = c.getContext('2d');
  ctx.filter = 'grayscale(1)';
  ctx.drawImage(canvas, 0, 0);
  return c;
}

const PdfCompress = {
  /** What are we dealing with? Drives which presets make sense. */
  async analyse(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const raw = new TextDecoder('latin1').decode(u8);

    const images = (raw.match(/\/Subtype\s*\/Image/g) || []).length;
    const dct = (raw.match(/\/DCTDecode/g) || []).length;
    const alreadyObjStm = /\/Type\s*\/ObjStm/.test(raw);

    let pages = 0, text = '';
    try {
      pages = await PdfView.pageCount(u8);
      text = await PdfView.extractText(u8);
    } catch { /* damaged or protected — the caller reports it */ }

    return {
      size: u8.length,
      pages,
      images,
      photographic: dct > 0,
      hasTextLayer: text.trim().length > 20,
      alreadyObjStm,
      bytesPerPage: pages ? Math.round(u8.length / pages) : u8.length
    };
  },

  /** Structural recompression. Byte-for-byte identical rendering. */
  async lossless(bytes) {
    const mod = await PdfSec.run(
      ['--object-streams=generate', '--compress-streams=y', '--recompress-flate',
       '--compression-level=9', '--', '/in.pdf', '/out.pdf'],
      { '/in.pdf': bytes }
    );
    return new Blob([mod.FS.readFile('/out.pdf')], { type: 'application/pdf' });
  },

  /**
   * Re-render every page as a JPEG at `dpi`, then rebuild the PDF.
   * @param keepText re-draw the original text layer invisibly (searchable)
   */
  async rebuild(bytes, { dpi = 150, quality = 0.7, keepText = true, grayscale = false, onProgress } = {}) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const { PDFDocument, StandardFonts, rgb } = PdfOps.lib;

    let textPages = null;
    if (keepText) {
      onProgress?.({ stage: 'Reading the text layer', progress: 0 });
      try { textPages = await PdfView.positionedText(u8); } catch { textPages = null; }
    }

    const pdf = await PdfView.open(u8);
    try {
      const out = await PDFDocument.create();
      const font = keepText ? await out.embedFont(StandardFonts.Helvetica) : null;

      for (let i = 1; i <= pdf.numPages; i++) {
        onProgress?.({ stage: 'Re-encoding page', page: i, pages: pdf.numPages, progress: i / pdf.numPages });
        const { canvas, width, height } = await PdfView.renderPage(pdf, i, { dpi });
        const surface = grayscale ? toGrayCanvas(canvas) : canvas;
        const jpeg = await new Promise(r => surface.toBlob(r, 'image/jpeg', quality));
        const img = await out.embedJpg(await jpeg.arrayBuffer());

        const page = out.addPage([width, height]);
        page.drawImage(img, { x: 0, y: 0, width, height });

        const src = textPages?.[i - 1];
        if (src && font) {
          for (const item of src.items) {
            try {
              // Squeeze each run into the width pdf.js measured for it
              let size = item.size;
              const natural = font.widthOfTextAtSize(item.str, size) || 1;
              if (item.width > 0 && natural > item.width) size *= item.width / natural;
              page.drawText(item.str, { x: item.x, y: item.y, size, font, color: rgb(0, 0, 0), opacity: 0 });
            } catch { /* glyph outside the standard font — skip that run */ }
          }
        }
        // Let the UI paint between pages on long documents
        await new Promise(r => setTimeout(r, 0));
      }

      return new Blob([await out.save()], { type: 'application/pdf' });
    } finally {
      PdfView.close(pdf);
    }
  },

  /**
   * Run a preset and return the best result that is actually smaller.
   * Always follows a rebuild with the lossless pass — the rebuilt file still
   * benefits from object streams.
   */
  async run(bytes, preset, onProgress) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const original = u8.length;

    let blob;
    if (preset.mode === 'lossless') {
      onProgress?.({ stage: 'Restructuring', progress: 0.4 });
      blob = await this.lossless(u8);
    } else {
      blob = await this.rebuild(u8, { ...preset, onProgress });
      onProgress?.({ stage: 'Restructuring', progress: 0.95 });
      try {
        const tighter = await this.lossless(new Uint8Array(await blob.arrayBuffer()));
        if (tighter.size < blob.size) blob = tighter;
      } catch { /* keep the rebuilt version */ }
    }

    return { blob, original, size: blob.size, saved: original - blob.size, ratio: blob.size / original };
  }
};

/* Rungs for the target-size search, finest first. Each is a (DPI, JPEG quality)
   pair; the ladder is monotonic, so a coarser rung always produces a smaller
   file than a finer one and the search below relies on that.

   Closely spaced on purpose. The search can only land as near the budget as the
   gap between two rungs allows, and a coarser ladder left a third of the budget
   unused — a needlessly soft file. Extra rungs cost one canvas encode each
   during the probe and nothing afterwards, since full runs are capped
   separately. */
const SIZE_LADDER = [
  { dpi: 220, quality: 0.92 }, { dpi: 205, quality: 0.88 }, { dpi: 190, quality: 0.83 },
  { dpi: 175, quality: 0.78 }, { dpi: 160, quality: 0.74 }, { dpi: 150, quality: 0.70 },
  { dpi: 140, quality: 0.66 }, { dpi: 130, quality: 0.62 }, { dpi: 120, quality: 0.58 },
  { dpi: 110, quality: 0.53 }, { dpi: 100, quality: 0.48 }, { dpi: 90,  quality: 0.44 },
  { dpi: 82,  quality: 0.40 }, { dpi: 74,  quality: 0.36 }, { dpi: 66,  quality: 0.32 },
  { dpi: 58,  quality: 0.28 }, { dpi: 50,  quality: 0.24 }
];

const PROBE_DPI = 220;      // the finest rung; every sample renders once, here
const PROBE_PAGES = 3;      // spread through the document, not the first three
const MAX_FULL_RUNS = 3;    // a full run re-renders every page — budget them
const HEADROOM = 0.85;      // stop climbing once a result uses this much of the budget

Object.assign(PdfCompress, {
  /**
   * Estimate the JPEG cost of one page at every rung, from a single render.
   *
   * Re-rendering the page at each DPI would be the obvious way and it is far
   * too slow — every rung times every sample page. Rendering once at the
   * finest DPI and downscaling on a canvas approximates a lower-DPI render
   * closely enough to rank the rungs, which is all the search needs; the real
   * size is measured for real on the full run that follows.
   */
  async _probePage(pdf, pageNo, grayscale) {
    const rendered = await PdfView.renderPage(pdf, pageNo, { dpi: PROBE_DPI });
    // Grayscale here too, or every estimate is high — gray JPEGs are markedly
    // smaller and the search would settle on a coarser rung than it needs.
    const canvas = grayscale ? toGrayCanvas(rendered.canvas) : rendered.canvas;
    const sizes = [];
    for (const rung of SIZE_LADDER) {
      const scale = Math.min(1, rung.dpi / PROBE_DPI);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(canvas.width * scale));
      c.height = Math.max(1, Math.round(canvas.height * scale));
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(canvas, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', rung.quality));
      sizes.push(blob ? blob.size : 0);
      // Free the backing store rather than waiting for GC — these are large.
      c.width = c.height = 0;
    }
    return sizes;
  },

  /** Mean bytes-per-page at each rung, sampled across the document. */
  async _probe(u8, onProgress, grayscale) {
    const pdf = await PdfView.open(u8);
    try {
      const n = pdf.numPages;
      const picks = [];
      const count = Math.min(PROBE_PAGES, n);
      // Evenly spread, so a document that opens with a title page is not
      // judged entirely on the emptiest page in it.
      for (let i = 0; i < count; i++) picks.push(Math.max(1, Math.round((i + 0.5) * n / count)));

      const totals = new Array(SIZE_LADDER.length).fill(0);
      for (let i = 0; i < picks.length; i++) {
        onProgress?.({ stage: 'Measuring', page: i + 1, pages: picks.length, progress: 0.05 + 0.15 * (i / picks.length) });
        const sizes = await this._probePage(pdf, picks[i], grayscale);
        sizes.forEach((s, r) => { totals[r] += s; });
        await new Promise(r => setTimeout(r, 0));
      }
      return { pages: n, perPage: totals.map(t => t / picks.length) };
    } finally {
      PdfView.close(pdf);
    }
  },

  /**
   * Compress to fit within `target` bytes, at the best quality that still fits.
   *
   * Probe to rank the rungs, run the finest rung predicted to fit, then use
   * what that run actually produced to correct the prediction and try again.
   * Two or three full runs land on the right setting where a blind binary
   * search would need five or six.
   *
   * Returns { ok, blob, size, original, rung, dpi, runs, mode }. `ok` false
   * means the target could not be reached — `blob` is then the smallest result
   * achieved, and the caller must say so rather than presenting it as a hit.
   */
  async toTarget(bytes, target, { keepText = true, grayscale = false, onProgress } = {}) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const original = u8.length;

    if (original <= target) {
      return { ok: true, blob: null, size: original, original, runs: 0, mode: 'none' };
    }

    // Lossless first. If restructuring alone gets under the target there is no
    // reason to touch a single pixel.
    onProgress?.({ stage: 'Restructuring', progress: 0.03 });
    let lossless = null;
    try {
      lossless = await this.lossless(u8);
      if (lossless.size <= target) {
        return { ok: true, blob: lossless, size: lossless.size, original, runs: 0, mode: 'lossless' };
      }
    } catch { /* qpdf could not read it; the rebuild path may still work */ }

    const { pages, perPage } = await this._probe(u8, onProgress, grayscale);

    /* Correction factor between the probe's per-page estimate and what a real
       run produces — structure, fonts and the invisible text layer all sit
       outside the sampled JPEGs. Starts optimistic and is measured after the
       first run. */
    let k = 1.15;
    const estimate = r => perPage[r] * pages * k;
    // The finest rung predicted to fit, or the coarsest if none does.
    const pick = () => {
      for (let r = 0; r < SIZE_LADDER.length; r++) if (estimate(r) <= target) return r;
      return SIZE_LADDER.length - 1;
    };

    let best = null;      // largest result that fits — what we want
    let smallest = null;  // fallback when nothing fits
    const tried = new Set();
    let r = pick();

    for (let run = 0; run < MAX_FULL_RUNS; run++) {
      if (tried.has(r)) break;
      tried.add(r);

      const base = 0.2 + run * 0.25;
      const out = await this.run(u8, { mode: 'rebuild', ...SIZE_LADDER[r], keepText, grayscale }, p => {
        onProgress?.({ ...p, progress: base + 0.25 * (p.progress || 0) });
      });

      const cand = { ...out, rung: r, dpi: SIZE_LADDER[r].dpi };
      if (!smallest || out.size < smallest.size) smallest = cand;
      if (out.size <= target && (!best || out.size > best.size)) best = cand;

      // Correct the model with what actually happened.
      const predicted = perPage[r] * pages;
      if (predicted > 0) k = out.size / predicted;

      let next;
      if (out.size <= target) {
        /* It fits — but "fits" is not the goal, "best quality that fits" is.
           Landing at two-thirds of the budget means handing back a softer file
           than the limit actually required, so climb a rung and measure for
           real. The model is only reliable enough to pick a starting point;
           its curve across rungs is an approximation and undershoots badly. */
        if (r === 0 || out.size > target * HEADROOM) break;
        next = r - 1;
      } else {
        // Too big. Trust the corrected model, but always move at least one rung
        // coarser so a stubborn estimate cannot stall the search.
        next = Math.max(pick(), r + 1);
        if (next >= SIZE_LADDER.length) break;
      }
      if (tried.has(next)) break;
      r = next;
    }

    const winner = best || smallest;
    if (!winner) throw new Error('Could not re-encode this PDF');

    // A lossless pass that beat every rebuild is still the better answer.
    if (lossless && lossless.size < winner.size && lossless.size <= target) {
      return { ok: true, blob: lossless, size: lossless.size, original, runs: tried.size, mode: 'lossless' };
    }

    return {
      ok: Boolean(best), blob: winner.blob, size: winner.size, original,
      rung: winner.rung, dpi: winner.dpi, runs: tried.size, mode: 'rebuild'
    };
  }
});

/* Sizes people are actually asked for: upload portals, email attachment caps
   and government forms. Custom covers the rest. */
const SIZE_TARGETS = [
  { id: 'p500k', bytes: 500 * 1024,       label: '500 KB', hint: 'Most government upload forms' },
  { id: 'p1m',   bytes: 1024 * 1024,      label: '1 MB',   hint: 'Common portal limit' },
  { id: 'p2m',   bytes: 2 * 1024 * 1024,  label: '2 MB',   hint: 'Exam and application forms' },
  { id: 'p5m',   bytes: 5 * 1024 * 1024,  label: '5 MB',   hint: 'Email attachments' },
  { id: 'p10m',  bytes: 10 * 1024 * 1024, label: '10 MB',  hint: 'Most mail providers' }
];

const COMPRESS_PRESETS = [
  {
    id: 'lossless', mode: 'lossless',
    label: 'Lossless',
    hint: 'Restructures the file. Nothing changes visually.'
  },
  {
    id: 'balanced', mode: 'rebuild', dpi: 150, quality: 0.72, keepText: true,
    label: 'Balanced',
    hint: '150 DPI. Good for scans; stays readable and searchable.'
  },
  {
    id: 'strong', mode: 'rebuild', dpi: 110, quality: 0.55, keepText: true,
    label: 'Strong',
    hint: '110 DPI. Smallest, visibly softer. For sharing, not archiving.'
  }
];
