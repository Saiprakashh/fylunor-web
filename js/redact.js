/* Fylunor — redaction.
 *
 * Redaction means the words are GONE, not covered. A black rectangle drawn over
 * text is not redaction: the text object is still in the file, still selectable,
 * still found by search, still there for anyone who opens the file in an editor.
 * Documents have been leaked exactly that way. So nothing in this module draws a
 * box and calls it done.
 *
 * Two ways to actually remove it, and the right one depends on the page:
 *
 *   REBUILD — the page is rewritten from its text, keeping every run except the
 *     ones being removed. The redacted words are never written to the output at
 *     all. Exact, needs no rasterising, and keeps the rest of the text real text.
 *     It cannot carry images or vector artwork across, so it is only offered for
 *     pages that have none.
 *
 *   RASTER — the page is rendered to pixels, the areas are painted over, and the
 *     image becomes the page. Nothing survives underneath because there is no
 *     underneath. This is what pages with pictures need, and it costs the text
 *     layer of the whole page.
 *
 * Whichever runs, the result is CHECKED before it is handed back: the output's
 * text is extracted and searched for the phrases that were supposed to go. If
 * one survives, the operation fails rather than returning a file the user would
 * reasonably believe was safe. That check is the point of this module.
 *
 * What the check proves, precisely: that the phrase is no longer extractable or
 * searchable. For REBUILD that is the whole story, because the words are simply
 * absent. For RASTER it does not prove the black rectangle landed in the right
 * place — pixels are not searchable either way — which is why raster mode
 * removes the entire text run containing a match rather than trying to box a
 * substring.
 */

const Redact = {
  /** Does this document contain anything a rebuild would lose? */
  analyse(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const raw = new TextDecoder('latin1').decode(u8);
    return {
      images: (raw.match(/\/Subtype\s*\/Image/g) || []).length,
      // `re` and `f`/`S` painting operators — vector artwork a rebuild cannot carry
      vectors: (raw.match(/\bre\s+[fFsSbB]\b/g) || []).length
    };
  },

  /**
   * Every text run containing one of `phrases`.
   *
   * Whole runs, not substrings. Boxing part of a run would mean guessing where a
   * word sits inside it from proportional widths, and being slightly wrong there
   * means a visible account number under a misplaced rectangle. Removing the
   * whole run over-removes, which is the safe direction to be wrong in.
   */
  async find(bytes, phrases, { caseSensitive = false } = {}) {
    const wanted = phrases.map(p => String(p).trim()).filter(Boolean);
    if (!wanted.length) return [];

    const pages = await PdfView.positionedText(bytes);
    const hits = [];
    for (const [pageIndex, page] of pages.entries()) {
      for (const [itemIndex, item] of page.items.entries()) {
        const hay = caseSensitive ? item.str : item.str.toLowerCase();
        const matched = wanted.filter(p => hay.includes(caseSensitive ? p : p.toLowerCase()));
        if (matched.length) hits.push({ page: pageIndex, item: itemIndex, str: item.str, matched });
      }
    }
    return hits;
  },

  /**
   * Rewrite the document without the marked runs.
   *
   * The redacted text is never drawn, so it cannot be recovered from the output.
   * Everything else is re-drawn at the position and size pdf.js reported.
   *
   * Fidelity is honestly reduced: text comes back in a standard font, squeezed
   * to the width the original occupied, and colour is not recoverable from the
   * text layer so it comes back black. A redaction that produces a plain,
   * certainly-clean document is the right trade; one that preserves the styling
   * by keeping the original page is not a redaction at all.
   */
  async rebuild(bytes, hits, onProgress) {
    const { PDFDocument, StandardFonts, rgb } = PdfOps.lib;
    const pages = await PdfView.positionedText(bytes);
    const sizes = await PdfView.pageSizes(bytes);

    const dropped = new Map();            // page index -> Set of item indexes
    for (const h of hits) {
      if (!dropped.has(h.page)) dropped.set(h.page, new Set());
      dropped.get(h.page).add(h.item);
    }

    const out = await PDFDocument.create();
    const font = await out.embedFont(StandardFonts.Helvetica);

    for (const [i, page] of pages.entries()) {
      onProgress?.({ stage: 'Rewriting page', page: i + 1, pages: pages.length, progress: (i + 1) / pages.length });
      const size = sizes[i] || { width: 595, height: 842 };
      const sheet = out.addPage([size.width, size.height]);
      const skip = dropped.get(i) || new Set();

      for (const [j, item] of page.items.entries()) {
        if (skip.has(j)) continue;                     // never written — that is the removal
        const safe = PdfText.safe(item.str);
        if (!safe.trim()) continue;
        try {
          let s = item.size;
          const natural = font.widthOfTextAtSize(safe, s) || 1;
          if (item.width > 0 && natural > item.width) s *= item.width / natural;
          sheet.drawText(safe, { x: item.x, y: item.y, size: s, font, color: rgb(0, 0, 0) });
        } catch { /* a run the standard font cannot express — dropping it is safe */ }
      }
    }

    return new Blob([await out.save()], { type: 'application/pdf' });
  },

  /**
   * Render each page, paint over the marked runs, and make the image the page.
   * Needed wherever a page carries pictures a rebuild would lose.
   */
  async raster(bytes, hits, { dpi = 200, onProgress } = {}) {
    const { PDFDocument } = PdfOps.lib;
    const positioned = await PdfView.positionedText(bytes);
    const byPage = new Map();
    for (const h of hits) {
      if (!byPage.has(h.page)) byPage.set(h.page, []);
      byPage.get(h.page).push(positioned[h.page].items[h.item]);
    }

    const pdf = await PdfView.open(bytes);
    try {
      const out = await PDFDocument.create();
      for (let i = 1; i <= pdf.numPages; i++) {
        onProgress?.({ stage: 'Redacting page', page: i, pages: pdf.numPages, progress: i / pdf.numPages });
        const { canvas, width, height } = await PdfView.renderPage(pdf, i, { dpi });
        const ctx = canvas.getContext('2d');
        const scale = canvas.width / width;

        for (const item of (byPage.get(i - 1) || [])) {
          // Generous padding: ascenders and descenders sit outside the reported
          // box, and a sliver of a digit left showing defeats the whole exercise.
          const pad = item.size * 0.35;
          const x = (item.x - pad) * scale;
          const w = (item.width + pad * 2) * scale;
          const h = (item.size + pad * 2) * scale;
          const y = (height - item.y - item.size - pad) * scale;
          ctx.fillStyle = '#000';
          ctx.fillRect(x, y, w, h);
        }

        const jpeg = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.85));
        const img = await out.embedJpg(await jpeg.arrayBuffer());
        out.addPage([width, height]).drawImage(img, { x: 0, y: 0, width, height });
        await new Promise(r => setTimeout(r, 0));
      }
      return new Blob([await out.save()], { type: 'application/pdf' });
    } finally {
      PdfView.close(pdf);
    }
  },

  /**
   * Prove it. Extract the output's text and look for what was supposed to go.
   * Returns the phrases that survived — empty means clean.
   */
  async survivors(outBytes, phrases, { caseSensitive = false } = {}) {
    let text = '';
    try { text = await PdfView.extractText(outBytes); }
    catch { return ['(the result could not be read back to check it)']; }
    const hay = caseSensitive ? text : text.toLowerCase();
    return phrases
      .map(p => String(p).trim()).filter(Boolean)
      .filter(p => hay.includes(caseSensitive ? p : p.toLowerCase()));
  },

  /**
   * The safe entry point: find, remove, then check — and refuse to hand back
   * anything that did not come out clean.
   */
  async run(bytes, phrases, { mode = 'auto', dpi = 200, caseSensitive = false, onProgress } = {}) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const hits = await this.find(u8, phrases, { caseSensitive });
    if (!hits.length) return { found: 0, blob: null, hits: [] };

    const art = this.analyse(u8);
    const chosen = mode === 'auto' ? (art.images ? 'raster' : 'rebuild') : mode;

    onProgress?.({ stage: chosen === 'raster' ? 'Rendering pages' : 'Rewriting text', progress: 0.1 });
    const blob = chosen === 'raster'
      ? await this.raster(u8, hits, { dpi, onProgress })
      : await this.rebuild(u8, hits, onProgress);

    onProgress?.({ stage: 'Checking the result', progress: 0.95 });
    const outBytes = new Uint8Array(await blob.arrayBuffer());
    const survived = await this.survivors(outBytes, phrases, { caseSensitive });

    if (survived.length) {
      throw new Error(`redaction failed its own check — ${survived.length === 1 ? 'this is' : 'these are'} still readable in the result: ${survived.join(', ')}. Nothing has been saved.`);
    }

    return {
      found: hits.length,
      pages: [...new Set(hits.map(h => h.page + 1))],
      mode: chosen,
      lostImages: chosen === 'rebuild' ? art.images : 0,
      blob,
      hits
    };
  }
};
