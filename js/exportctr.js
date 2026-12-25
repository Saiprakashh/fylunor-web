/* Fylunor — Export Centre.
 *
 * One place to turn a document into whatever the thing receiving it will
 * accept: a PDF under a portal's size cap, a grayscale scan, page images, plain
 * text. Fylunor could already do most of these individually; what was missing
 * was being able to say "under 2 MB, grayscale, pages 1-3, watermarked" and get
 * that in one pass.
 *
 * Order of operations is deliberate and load-bearing:
 *
 *   pages ▸ metadata ▸ watermark ▸ compress ▸ password
 *
 * The watermark goes on BEFORE compression, not after. Applying it afterwards
 * would add bytes to a file that had just been squeezed to fit a limit, quietly
 * pushing it back over — and when compression rasterises, a watermark applied
 * first becomes part of the image rather than a text object anyone can delete.
 * The password goes on last because an encrypted PDF cannot be edited.
 */

/* Named quality steps, in the same (DPI, JPEG quality) terms the compressor
   uses. "Max" still renders when grayscale is asked for, hence a rung for it. */
const QUALITY_RUNGS = {
  max:      { dpi: 300, quality: 0.92 },
  high:     { dpi: 200, quality: 0.82 },
  balanced: { dpi: 150, quality: 0.70 },
  small:    { dpi: 110, quality: 0.53 }
};

const ExportCentre = {
  /**
   * PDF bytes for any record we know how to render, or null.
   *
   * Decks, forms, invoices and resumes are Fylunor's own JSON — the same
   * exporters sharing uses turn them into something a recipient can open.
   */
  async sourcePdf(rec) {
    if (!rec) return null;
    const raw = rec.vault ? await Vault.bytesOf(rec.id) : await Storage.content(rec.id);
    if (raw === null || raw === undefined) return null;
    return this.render(rec.kind, raw, { name: rec.name, page: rec.props?.page, formulas: rec.props?.formulas });
  },

  /** The pages of a file of any kind, from what is stored in it. */
  async render(kind, raw, { name = 'Document', page = null, formulas = null } = {}) {
    const rec = { kind, name }, asBytes = async v => new Uint8Array(v instanceof Blob ? await v.arrayBuffer() : v);

    if (rec.kind === 'pdf' || rec.kind === 'scan') return asBytes(raw);

    if (rec.kind === 'image') {
      const blob = raw instanceof Blob ? raw : new Blob([raw]);
      return asBytes(await PdfOps.fromImages([blob]));
    }

    if (['deck', 'form', 'invoice', 'resume'].includes(rec.kind)) {
      if (rec.kind === 'deck') return asBytes(await PptxOut.toPdf(typeof raw === 'string' ? raw : new Blob([raw])));
      const text = typeof raw === 'string' ? raw : await new Blob([raw]).text();
      const base = String(rec.name || 'Document').replace(/\.[a-z0-9]+$/i, '');
      if (rec.kind === 'form') { const d = parseForm(text); return asBytes(await formToPdf(base, d)); }
      if (rec.kind === 'invoice') return asBytes(await invoiceToPdf(parseInvoice(text)));
      return asBytes(await resumeToPdf(parseResume(text)));
    }

    if (rec.kind === 'text') return TextFile.pdf(TextFile.read(typeof raw === 'string' ? new TextEncoder().encode(raw) : new Uint8Array(await new Blob([raw]).arrayBuffer())).text, rec.name);
    if (rec.kind === 'doc') return DocPdf.build(raw instanceof Blob ? await raw.text() : raw, page, rec.name);
    if (rec.kind === 'sheet') return asBytes(await SheetOut.pdf(String(name).replace(/\.[a-z0-9]+$/i, ''), raw instanceof Blob ? await raw.text() : raw, formulas));
    return null;
  },

  /** Which kinds the Export Centre can actually act on. */
  supports(kind) { return ['pdf', 'scan', 'image', 'doc', 'sheet', 'deck', 'text', 'form', 'invoice', 'resume'].includes(kind); },

  /**
   * "1-3, 5, 9-" → zero-based page indices, clamped and de-duplicated.
   * Returns null for "everything", so callers can skip the copy entirely.
   */
  parseRange(spec, pageCount) {
    const s = String(spec || '').trim();
    if (!s || /^all$/i.test(s)) return null;

    const out = new Set();
    for (const part of s.split(',')) {
      const bit = part.trim();
      if (!bit) continue;
      const m = bit.match(/^(\d+)?\s*-\s*(\d+)?$/);
      if (m) {
        const a = m[1] ? parseInt(m[1], 10) : 1;
        const b = m[2] ? parseInt(m[2], 10) : pageCount;
        for (let i = Math.min(a, b); i <= Math.max(a, b); i++) {
          if (i >= 1 && i <= pageCount) out.add(i - 1);
        }
      } else if (/^\d+$/.test(bit)) {
        const i = parseInt(bit, 10);
        if (i >= 1 && i <= pageCount) out.add(i - 1);
      } else {
        throw new Error(`"${bit}" is not a page or a range`);
      }
    }
    if (!out.size) throw new Error('That range selects no pages');
    return [...out].sort((a, b) => a - b);
  },

  /** Pages, metadata and watermark — everything doable in one pdf-lib pass. */
  async _prepare(bytes, { pages, stripMetadata, watermark }) {
    const { PDFDocument, StandardFonts, rgb, degrees } = PdfOps.lib;
    const src = await PDFDocument.load(bytes, { ignoreEncryption: true });

    const idx = this.parseRange(pages, src.getPageCount());
    let doc = src;
    if (idx) {
      doc = await PDFDocument.create();
      const copied = await doc.copyPages(src, idx);
      copied.forEach(p => doc.addPage(p));
    }

    if (stripMetadata) {
      // pdf-lib writes a Producer line of its own on save regardless; these are
      // the fields that actually carry identifying information.
      for (const set of ['setTitle', 'setAuthor', 'setSubject', 'setKeywords', 'setProducer', 'setCreator']) {
        try { doc[set](set === 'setKeywords' ? [] : ''); } catch { /* older build without the setter */ }
      }
    }

    const mark = PdfText.reset().safe(String(watermark || '').trim());
    if (mark) {
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      const theta = Math.PI / 6;
      for (const page of doc.getPages()) {
        const { width, height } = page.getSize();
        let size = Math.max(18, Math.min(width, height) / 10);
        // Shrink until the rotated run fits across the diagonal
        while (size > 8 && font.widthOfTextAtSize(mark, size) > Math.hypot(width, height) * 0.82) size -= 2;
        const w = font.widthOfTextAtSize(mark, size);
        page.drawText(mark, {
          x: width / 2 - (w / 2) * Math.cos(theta),
          y: height / 2 - (w / 2) * Math.sin(theta),
          size, font, color: rgb(0, 0, 0), opacity: 0.16, rotate: degrees(30)
        });
      }
      PdfText.warnIfDropped();
    }

    return { bytes: await doc.save(), pages: doc.getPageCount() };
  },

  /**
   * Run an export.
   *
   * Returns { files: [{ blob, filename }], format, pages, note }. Image exports
   * produce one file per page — there is no zip engine here, and inventing a
   * single-file answer that does not exist would be worse than saying so.
   */
  async build(bytes, opts = {}, onProgress) {
    const {
      format = 'pdf', pages = 'all', quality = 'balanced', target = null,
      grayscale = false, watermark = '', password = '', stripMetadata = false,
      dpi = 150, baseName = 'Document'
    } = opts;

    onProgress?.({ stage: 'Preparing', progress: 0.05 });

    if (format === 'txt') {
      const text = await PdfView.extractText(bytes);
      if (!text.trim()) throw new Error('There is no text layer in this document — run Read text on it first');
      return {
        files: [{ blob: new Blob([text], { type: 'text/plain' }), filename: `${baseName}.txt` }],
        format, pages: 0, note: 'Text only — layout, images and formatting are not preserved.'
      };
    }

    const prepared = await this._prepare(bytes, { pages, stripMetadata, watermark });

    if (format === 'jpeg' || format === 'png') {
      const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
      const pdf = await PdfView.open(prepared.bytes);
      try {
        const files = [];
        const pad = String(pdf.numPages).length;
        for (let i = 1; i <= pdf.numPages; i++) {
          onProgress?.({ stage: 'Rendering page', page: i, pages: pdf.numPages, progress: 0.1 + 0.85 * (i / pdf.numPages) });
          let { canvas } = await PdfView.renderPage(pdf, i, { dpi });
          if (grayscale) canvas = this._toGray(canvas);
          const blob = await canvasBlob(canvas, mime, format === 'jpeg' ? 0.88 : undefined);
          files.push({
            blob,
            filename: pdf.numPages === 1 ? `${baseName}.${format === 'jpeg' ? 'jpg' : 'png'}`
                                         : `${baseName} p${String(i).padStart(pad, '0')}.${format === 'jpeg' ? 'jpg' : 'png'}`
          });
        }
        return { files, format, pages: pdf.numPages, note: files.length > 1 ? `${files.length} images, one per page.` : null };
      } finally {
        PdfView.close(pdf);
      }
    }

    /* PDF */
    const rung = QUALITY_RUNGS[quality] || QUALITY_RUNGS.balanced;
    const asPdf = b => new Blob([b], { type: 'application/pdf' });
    const tighten = async b => {
      try { return await PdfCompress.lossless(b); } catch { return asPdf(b); }
    };

    let working = prepared.bytes;
    let blob;
    let note = null;

    /* Grayscale is a transform the user asked for, not an optimisation, so it
       happens up front and unconditionally. Folding it into the compression
       step meant the "never produce something bigger" guard could throw the
       rebuild away and hand back the colour original — which it silently did on
       any small vector PDF, where rasterising legitimately grows the file. */
    if (grayscale) {
      const g = await PdfCompress.rebuild(working, { ...rung, grayscale: true, keepText: true, onProgress });
      working = new Uint8Array(await g.arrayBuffer());
    }

    if (target) {
      const r = await PdfCompress.toTarget(working, target, { grayscale, onProgress });
      blob = r.blob || asPdf(working);
      if (!r.ok) note = `Could not get under ${humanSize(target)} — this is ${humanSize(r.size)}, the smallest it goes.`;
    } else if (quality === 'max' || grayscale) {
      // Already rendered at the requested rung above, or asked to keep
      // everything: either way only a structural pass is left.
      onProgress?.({ stage: 'Restructuring', progress: 0.9 });
      blob = await tighten(working);
      if (blob.size > working.length) blob = asPdf(working);
    } else {
      const r = await PdfCompress.run(working, { mode: 'rebuild', ...rung, keepText: true }, onProgress);
      // Re-encoding a text-only PDF can legitimately make it bigger.
      blob = r.size < working.length ? r.blob : asPdf(working);
    }

    if (password) {
      onProgress?.({ stage: 'Encrypting', progress: 0.97 });
      blob = await PdfSec.protect(new Uint8Array(await blob.arrayBuffer()), password, password);
      if (!(blob instanceof Blob)) blob = new Blob([blob], { type: 'application/pdf' });
    }

    return { files: [{ blob, filename: `${baseName}.pdf` }], format, pages: prepared.pages, note };
  },

  /** Shared with the compression path — one implementation, not two. */
  _toGray(canvas) { return toGrayCanvas(canvas); }
};

/* The exports people actually ask for, named after the situation rather than
   the setting. "Under 2 MB" is what a form tells you; "150 DPI" is not. */
const EXPORT_PRESETS = [
  { id: 'portal',  label: 'Portal upload',    hint: 'PDF under 1 MB',       icon: 'i-compress', format: 'pdf', target: 1024 * 1024 },
  { id: 'gov',     label: 'Government form',  hint: 'PDF under 2 MB',       icon: 'i-compress', format: 'pdf', target: 2 * 1024 * 1024 },
  { id: 'email',   label: 'Email attachment', hint: 'PDF under 5 MB',       icon: 'i-compress', format: 'pdf', target: 5 * 1024 * 1024 },
  { id: 'print',   label: 'Print quality',    hint: 'Nothing downsampled',  icon: 'i-shield',   format: 'pdf', quality: 'max' },
  { id: 'gray',    label: 'Black & white',    hint: 'Grayscale, 150 DPI',   icon: 'i-scan',     format: 'pdf', quality: 'balanced', grayscale: true },
  { id: 'images',  label: 'Page images',      hint: 'One JPEG per page',    icon: 'i-image',    format: 'jpeg', dpi: 150 },
  { id: 'text',    label: 'Plain text',       hint: 'Text only, no layout', icon: 'i-extract',  format: 'txt' }
];
