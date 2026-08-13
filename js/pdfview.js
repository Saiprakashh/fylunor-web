/* Fylunor — PDF rasterising and text extraction, on vendored pdf.js.
 *
 * pdf-lib can rearrange a PDF but cannot draw one; pdf.js renders pages to a
 * canvas. That gives us page previews for signature placement, page images for
 * OCR of imported PDFs, and text extraction from PDFs that have a text layer.
 *
 * ~1.7 MB, loaded on demand and never precached.
 */

const PDFJS_BASE = new URL('vendor/pdfjs', location.href).href.replace(/\/$/, '');

const PdfView = {
  lib: null,
  loading: null,

  load() {
    if (this.lib) return Promise.resolve(this.lib);
    if (this.loading) return this.loading;
    this.loading = import(`${PDFJS_BASE}/pdf.min.mjs`).then(lib => {
      lib.GlobalWorkerOptions.workerSrc = `${PDFJS_BASE}/pdf.worker.min.mjs`;
      this.lib = lib;
      return lib;
    });
    return this.loading;
  },

  /** Open a PDF. Pass `password` for encrypted files. Always destroy() after. */
  async open(bytes, password) {
    const lib = await this.load();
    // pdf.js takes ownership of the buffer, so hand it a copy
    const data = bytes instanceof ArrayBuffer ? bytes.slice(0) : new Uint8Array(bytes).slice().buffer;
    const task = lib.getDocument({ data, password });
    try {
      const pdf = await task.promise;
      // pdf.js 6 dropped PDFDocumentProxy.destroy() — teardown is on the task
      pdf._loadingTask = task;
      return pdf;
    } catch (err) {
      if (err?.name === 'PasswordException') {
        const e = new Error('This PDF is password protected');
        e.needsPassword = true;
        throw e;
      }
      throw err;
    }
  },

  /** Release a document opened with open(). Safe to call more than once. */
  close(pdf) {
    try { (pdf?._loadingTask ?? pdf)?.destroy?.(); } catch { /* already torn down */ }
  },

  /**
   * Render one page to a canvas.
   * @param opts a pixel width (number), or { targetWidth } / { dpi } / { scale }
   */
  async renderPage(pdf, pageNumber, opts = 900) {
    const page = await pdf.getPage(pageNumber);
    const base = page.getViewport({ scale: 1 });

    const o = typeof opts === 'number' ? { targetWidth: opts } : opts;
    // PDF user space is 72 units per inch, so dpi/72 is the scale factor
    const scale = o.scale ?? (o.dpi ? o.dpi / 72 : (o.targetWidth ?? 900) / base.width);
    const viewport = page.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport }).promise;

    return { canvas, scale, width: base.width, height: base.height };
  },

  /** Every page as a JPEG blob — what OCR needs from an imported PDF. */
  async rasterise(bytes, { targetWidth = 1600, onProgress, password } = {}) {
    const pdf = await this.open(bytes, password);
    try {
      const out = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        onProgress?.({ stage: 'Rendering page', page: i, pages: pdf.numPages, progress: i / pdf.numPages });
        const { canvas } = await this.renderPage(pdf, i, targetWidth);
        out.push(await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.9)));
      }
      return out;
    } finally {
      PdfView.close(pdf);
    }
  },

  /** Embedded text, if the PDF has a text layer. Empty for pure scans. */
  async extractText(bytes, password) {
    const pdf = await this.open(bytes, password);
    try {
      const pages = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        // pdf.js emits per-run items; hasEOL marks a line break
        let line = '';
        const lines = [];
        for (const item of content.items) {
          line += item.str;
          if (item.hasEOL) { lines.push(line); line = ''; }
        }
        if (line) lines.push(line);
        pages.push(lines.join('\n').trim());
      }
      return pages.join('\n\n').trim();
    } finally {
      PdfView.close(pdf);
    }
  },

  /**
   * Text with positions, in PDF points with the origin bottom-left.
   * Used to keep a rasterised page searchable by re-drawing this text invisibly.
   */
  async positionedText(bytes, password) {
    const pdf = await this.open(bytes, password);
    try {
      const pages = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const vp = page.getViewport({ scale: 1 });
        const content = await page.getTextContent();
        const items = [];
        for (const it of content.items) {
          const str = it.str;
          if (!str || !str.trim()) continue;
          const [a, b, , d, e, f] = it.transform;
          // Glyph height comes from the vertical scale of the text matrix
          const size = Math.hypot(b, d) || Math.abs(d) || Math.abs(a) || 10;
          items.push({ str, x: e, y: f, width: it.width || 0, size });
        }
        pages.push({ items, width: vp.width, height: vp.height });
      }
      return pages;
    } finally {
      PdfView.close(pdf);
    }
  },

  /** Page sizes in points, without rendering anything. */
  async pageSizes(bytes, password) {
    const pdf = await this.open(bytes, password);
    try {
      const out = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const vp = (await pdf.getPage(i)).getViewport({ scale: 1 });
        out.push({ width: vp.width, height: vp.height });
      }
      return out;
    } finally {
      PdfView.close(pdf);
    }
  },

  async pageCount(bytes, password) {
    const pdf = await this.open(bytes, password);
    try { return pdf.numPages; } finally { PdfView.close(pdf); }
  }
};
