/* Fylunor — OCR on vendored Tesseract.js.
 *
 * ~6 MB of engine and language data, so nothing here is loaded until the user
 * actually runs OCR. It is deliberately excluded from the service worker's
 * precache and cached on first use instead.
 *
 * The worker is created once and reused: spinning one up costs a few seconds,
 * and a multi-page scan would otherwise pay that per page.
 */

/* Absolute URLs, not relative ones: the Tesseract worker runs from a blob URL,
   and the emscripten glue resolves its .wasm sibling against the *worker's*
   base — a relative path there fails to parse. */
const OCR_BASE = new URL('vendor/tesseract', location.href).href.replace(/\/$/, '');

const OCR = {
  worker: null,
  loading: null,
  idleTimer: null,

  get available() { return true; },

  /** Load tesseract.min.js on demand. */
  loadScript() {
    if (window.Tesseract) return Promise.resolve();
    if (this.loading) return this.loading;
    this.loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = `${OCR_BASE}/tesseract.min.js`;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Could not load the OCR engine'));
      document.head.appendChild(s);
    });
    return this.loading;
  },

  async getWorker(onProgress) {
    await this.loadScript();
    clearTimeout(this.idleTimer);
    if (this.worker) return this.worker;

    onProgress?.({ stage: 'Starting the OCR engine', progress: 0 });

    // oem 1 = LSTM only, matching the lstm-only core we vendor.
    // Left alone, the engine never answers when one of its files cannot be had. Asked this way it says so.
    this.worker = await new Promise((ok, no) => Tesseract.createWorker('eng', 1, {
      errorHandler: e => { console.warn('The reading engine stopped', e); no(new Error('The words could not be read. Please try again.')); },
      // The file is packed, but its name does not say so: Android's build unpacks and renames every .gz, and then it is not found.
      gzip: false,
      workerPath: `${OCR_BASE}/worker.min.js`,
      // The single-file build with the wasm embedded. The split .js + .wasm
      // pair cannot resolve its own sibling from inside the blob-URL worker.
      corePath: `${OCR_BASE}/core/tesseract-core-simd-lstm.wasm.js`,
      langPath: `${OCR_BASE}/lang`,
      logger: m => {
        if (!onProgress) return;
        const stage = { loading_tesseract_core: 'Loading engine', initializing_tesseract: 'Starting engine',
                        loading_language_traineddata: 'Loading language', initializing_api: 'Preparing',
                        recognizing_text: 'Reading text' }[m.status] || m.status;
        onProgress({ stage, progress: m.progress ?? 0 });
      }
    }).then(ok, no));
    return this.worker;
  },

  /** Free the worker after a quiet period — it holds a lot of memory. */
  scheduleIdleRelease(ms = 60_000) {
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => this.terminate(), ms);
  },

  async terminate() {
    clearTimeout(this.idleTimer);
    const w = this.worker;
    this.worker = null;
    try { await w?.terminate(); } catch { /* already gone */ }
  },

  /**
   * Recognise one image.
   * @param source Blob, canvas, ImageBitmap or data URL
   * @returns { text, confidence, words: [{text, bbox, confidence}], lines }
   */
  async recognize(source, onProgress) {
    const worker = await this.getWorker(onProgress);
    const { data } = await worker.recognize(source, {}, { blocks: true });
    this.scheduleIdleRelease();

    const words = [];
    for (const block of data.blocks || []) {
      for (const para of block.paragraphs || []) {
        for (const line of para.lines || []) {
          for (const w of line.words || []) {
            if (w.text?.trim()) words.push({ text: w.text, bbox: w.bbox, confidence: w.confidence });
          }
        }
      }
    }

    /* Word boxes are in the source image's own pixels. Without its size they
       cannot be placed on a displayed copy at any other scale, so it is
       recorded here rather than re-measured by every caller that needs it. */
    let imageWidth = 0, imageHeight = 0;
    try {
      const bmp = await createImageBitmap(source);
      imageWidth = bmp.width; imageHeight = bmp.height;
      bmp.close?.();
    } catch { /* not something we can measure; the review falls back */ }

    return {
      text: (data.text || '').trim(),
      confidence: Math.round(data.confidence || 0),
      words,
      imageWidth,
      imageHeight,
      lines: (data.text || '').split('\n').filter(l => l.trim())
    };
  },

  /** Recognise several images, reporting page-level progress. */
  async recognizeAll(sources, onProgress) {
    const out = [];
    for (const [i, src] of sources.entries()) {
      const page = await this.recognize(src, p =>
        onProgress?.({ ...p, page: i + 1, pages: sources.length }));
      out.push(page);
    }
    return out;
  },

  /**
   * Build a searchable PDF: the original image on each page, with the
   * recognised words drawn invisibly on top so text selection and search work.
   */
  async searchablePdf(pages) {
    const { PDFDocument, StandardFonts, rgb } = PdfOps.lib;
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);

    for (const { blob, ocr } of pages) {
      const bytes = await blob.arrayBuffer();
      const isPng = blob.type === 'image/png' || new Uint8Array(bytes, 0, 4)[0] === 0x89;
      const img = isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);

      const page = doc.addPage([img.width, img.height]);
      page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });

      for (const w of ocr.words || []) {
        const b = w.bbox;
        if (!b) continue;
        const h = Math.max(1, b.y1 - b.y0);
        const boxWidth = Math.max(1, b.x1 - b.x0);
        // Scale the glyphs so the invisible text lines up with the pixels
        let size = h * 0.82;
        const natural = font.widthOfTextAtSize(w.text, size) || 1;
        if (natural > boxWidth) size *= boxWidth / natural;
        try {
          page.drawText(w.text, {
            x: b.x0,
            y: img.height - b.y1 + h * 0.16,
            size,
            font,
            color: rgb(0, 0, 0),
            opacity: 0                       // invisible, but selectable and searchable
          });
        } catch { /* glyph not in the standard font — skip that word */ }
      }
    }
    return new Blob([await doc.save()], { type: 'application/pdf' });
  }
};
