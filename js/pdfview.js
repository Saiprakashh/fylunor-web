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

  /**
   * Whether a PDF is made of many small pictures, as every page of Hindi or
   * Telugu from this app is: a word that the PDF's own fonts cannot write goes
   * in as a picture of itself. A picture always says its size in plain sight,
   * so this reads the file as it lies and opens nothing.
   */
  wordy(bytes) {
    const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), SUB = [83, 117, 98, 116, 121, 112, 101];   // Subtype
    const text = (from, to) => String.fromCharCode(...b.subarray(Math.max(0, from), to));
    let small = 0, big = 0;
    for (let i = b.indexOf(47); i >= 0; i = b.indexOf(47, i + 1)) {
      if (!SUB.every((c, k) => b[i + 1 + k] === c) || !/^\s*\/Image\b/.test(text(i + 8, i + 20))) continue;
      const before = text(i - 300, i), after = text(i, i + 300), own = before.slice(before.lastIndexOf(' obj') + 1) + after.split('stream')[0];
      const w = +/\/Width\s+(\d+)/.exec(own)?.[1], h = +/\/Height\s+(\d+)/.exec(own)?.[1];
      if (w * h > 60000) big++; else if (w * h > 1) small++;
    }
    return small >= 12 && small > big * 6;
  },

  /** Open a PDF. Pass `password` for encrypted files. Always destroy() after. */
  async open(bytes, password) {
    const lib = await this.load();
    // pdf.js takes ownership of the buffer, so hand it a copy
    const data = bytes instanceof ArrayBuffer ? bytes.slice(0) : new Uint8Array(bytes).slice().buffer;
    /* pdf.js readies each picture on the graphics chip. For a page of Hindi that
       is a hundred trips, and in the Android app they took four seconds, against
       half a second in plain memory. Big pictures, such as scans, stay there. */
    /* Scanners save pages as fax, JBIG2 or JPEG 2000 pictures. Their readers are in wasm/, and fetched only
       when a PDF has such a picture. Without them the page opened blank. */
    const task = lib.getDocument({ data, password, wasmUrl: `${PDFJS_BASE}/wasm/`, ...(this.wordy(bytes) ? { isOffscreenCanvasSupported: false } : {}) });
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
    /* Drawing for the screen, pdf.js stops for a screen refresh each time it has
       waited for a picture. A page of Hindi is a hundred small pictures, and
       behind an open sheet a phone refreshes slowly: that was seconds. Drawing as
       for a printer never stops. Only for a PDF the app has just made, because a
       printer leaves out some notes and buttons other PDFs can have. */
    await page.render({ canvasContext: ctx, viewport, ...(o.own ? { intent: 'print' } : {}) }).promise;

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
        out.push(await canvasBlob(canvas, 'image/jpeg', 0.9));
      }
      return out;
    } finally {
      PdfView.close(pdf);
    }
  },

  /** The words that can be seen. A page cut by its crop box still holds the rest. */
  async wordsOn(page, o) {
    const got = await page.getTextContent(o), [a, b, c, d] = page.view, whole = i => { if (!i.transform) return true; const [p, q, , , x, y] = i.transform, l = Math.hypot(p, q) || 1, mx = x + (i.width || 0) / 2 * p / l, my = y + (i.width || 0) / 2 * q / l; return mx > a - 2 && mx < c + 2 && my > b - 2 && my < d + 2; };
    if (got.items.every(whole)) return got; let last = null; const items = [];
    for (const i of got.items) { if (whole(i)) items.push(last = i.type ? i : { ...i }); else if (i.hasEOL && last && !last.type) last.hasEOL = true; }
    return { ...got, items };
  },

  /**
   * Embedded text page by page, if the PDF has a text layer. Empty for scans.
   *
   * Kept separate from `extractText` because a page boundary cannot be
   * recovered from the joined string afterwards: a blank line inside a page
   * produces the same double newline as the separator between two pages, so
   * anything comparing pages has to be given them, not handed a string to
   * split. §55's PDF comparison is the caller that needs this.
   */
  async textPages(bytes, password, most = Infinity) {
    const pdf = await this.open(bytes, password);
    try {
      const pages = [];
      for (let i = 1; i <= Math.min(pdf.numPages, most); i++) {
        const page = await pdf.getPage(i);
        const content = await this.wordsOn(page);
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
      return pages;
    } finally {
      PdfView.close(pdf);
    }
  },

  /** The whole text layer as one string. Unchanged for every existing caller. */
  async extractText(bytes, password) {
    return (await this.textPages(bytes, password)).join('\n\n').trim();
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
        const content = await this.wordsOn(page);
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
  },

  /**
   * What a PDF contains beyond its words — for Document Health (§36).
   *
   * Fonts, annotations, form fields, document JavaScript, and how close the
   * text sits to the paper edge. Each answers a question a person actually has
   * about a document they are about to print, send or fill in.
   *
   * ONLY THE FIRST `maxPages` PAGES ARE READ. Building the operator list is the
   * expensive part of pdf.js, and doing it for a 300-page document would freeze
   * the tab for the length of a check nobody asked to wait for. The number of
   * pages actually examined is returned so the caller can say so rather than
   * implying the whole document was seen.
   *
   * @returns {{ fonts, annotations, fields, hasJs, signatureFields, nearEdge,
   *             pagesRead, pages }}
   */
  async inspectContent(bytes, { password, maxPages = 10, edgePoints = 14 } = {}) {
    const lib = await this.load();
    const pdf = await this.open(bytes, password);
    try {
      const fonts = new Map();          // PDF font name -> { name, embedded, fallback }
      const annotations = new Map();    // subtype -> count
      const fields = new Map();         // field type -> count
      let signatureFields = 0;
      const nearEdge = [];              // pages with text inside the unprintable margin
      /* Whether there was any text to measure at all. Without this the margin
         check passes on a page with nothing on it, which is a clean result
         earned by having nothing to look at rather than by being clean. */
      let measuredText = false;

      const pagesRead = Math.min(pdf.numPages, maxPages);

      for (let i = 1; i <= pagesRead; i++) {
        const page = await pdf.getPage(i);

        /* ---- fonts ---- */
        const ops = await page.getOperatorList();
        for (let k = 0; k < ops.fnArray.length; k++) {
          if (ops.fnArray[k] !== lib.OPS.setFont) continue;
          const loaded = ops.argsArray[k][0];
          if (!loaded || fonts.has(loaded)) continue;
          let f = null;
          try { f = page.commonObjs.get(loaded); } catch { /* not resolved */ }
          if (!f) continue;
          fonts.set(loaded, {
            name: f.name || loaded,
            /* pdf.js sets missingFile when the PDF carries no font program and
               it had to substitute one of its own. */
            embedded: f.missingFile !== true,
            fallback: f.fallbackName || null
          });
        }

        /* ---- annotations and form fields ---- */
        for (const a of await page.getAnnotations()) {
          annotations.set(a.subtype, (annotations.get(a.subtype) || 0) + 1);
          if (a.subtype === 'Widget') {
            const t = a.fieldType || 'unknown';
            fields.set(t, (fields.get(t) || 0) + 1);
            if (t === 'Sig') signatureFields++;
          }
        }

        /* ---- text in the unprintable margin ----
           Almost no printer can put ink within about 5mm of the paper edge, so
           text that close is clipped or forces the whole page to be scaled
           down. 14 points is a shade under 5mm. */
        const vp = page.getViewport({ scale: 1 });
        const content = await this.wordsOn(page);
        let closest = Infinity;
        for (const it of content.items) {
          if (!it.str?.trim()) continue;
          measuredText = true;
          const [, , , , x, y] = it.transform;
          const right = vp.width - (x + (it.width || 0));
          const top = vp.height - y;
          closest = Math.min(closest, x, y, right, top);
        }
        if (closest < edgePoints) nearEdge.push({ page: i, points: Math.max(0, Math.round(closest)) });
      }

      /* Document-level JavaScript. Not run anywhere in Fylunor; reported
         because a PDF that expects to run code will not behave as its author
         intended here, and because it is worth knowing it is in there. */
      let hasJs = false;
      try { hasJs = Boolean(await pdf.getJSActions()); } catch { /* not readable */ }

      return {
        fonts: [...fonts.values()],
        annotations: Object.fromEntries(annotations),
        fields: Object.fromEntries(fields),
        signatureFields, hasJs, nearEdge, measuredText,
        pagesRead, pages: pdf.numPages
      };
    } finally {
      PdfView.close(pdf);
    }
  }
};

/* The PDF base-14. Every viewer has these, so a document that does not embed
   one of them still looks as its author intended — which is why they must not
   be reported as missing. Anything else that is not embedded IS substituted,
   and the document changes shape on someone else's screen. */
const PDF_STANDARD_FONTS = new Set([
  'Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique',
  'Times-Roman', 'Times-Bold', 'Times-Italic', 'Times-BoldItalic',
  'Courier', 'Courier-Bold', 'Courier-Oblique', 'Courier-BoldOblique',
  'Symbol', 'ZapfDingbats',
  /* The names Windows-produced PDFs use for the same faces. */
  'Arial', 'Arial-Bold', 'Arial-Italic', 'Arial-BoldItalic', 'ArialMT', 'Arial-BoldMT'
]);

/** A subset prefix looks like `ABCDEF+FontName`; the tag is not part of the name. */
function pdfFontBaseName(name) {
  return String(name || '').replace(/^[A-Z]{6}\+/, '');
}
