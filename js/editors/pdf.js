/* Fylunor — PDF viewer and tools, on vendored pdf-lib.
 *
 * Viewing uses the browser's own PDF renderer via a blob URL; manipulation
 * (merge, split, rotate, page delete, image→PDF) is real pdf-lib work.
 */

const PdfOps = {
  get lib() {
    if (!window.PDFLib) throw new Error('PDF engine not loaded');
    return window.PDFLib;
  },

  async fromImages(blobs) {
    const { PDFDocument } = this.lib;
    const doc = await PDFDocument.create();
    for (const b of blobs) {
      const bytes = await b.arrayBuffer();
      const isPng = b.type === 'image/png' || new Uint8Array(bytes, 0, 4)[0] === 0x89;
      const img = isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
      // A4 at 72dpi, image fitted inside with a small margin
      const pw = 595.28, ph = 841.89, margin = 24;
      const page = doc.addPage([pw, ph]);
      const s = Math.min((pw - margin * 2) / img.width, (ph - margin * 2) / img.height);
      const w = img.width * s, h = img.height * s;
      page.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h });
    }
    return new Blob([await doc.save()], { type: 'application/pdf' });
  },

  async merge(buffers) {
    const { PDFDocument } = this.lib;
    const out = await PDFDocument.create();
    for (const buf of buffers) {
      const src = await PDFDocument.load(buf, { ignoreEncryption: true });
      const pages = await out.copyPages(src, src.getPageIndices());
      pages.forEach(p => out.addPage(p));
    }
    return new Blob([await out.save()], { type: 'application/pdf' });
  },

  /** ranges: array of [startIndex, endIndex] inclusive, 0-based */
  async split(buffer, ranges) {
    const { PDFDocument } = this.lib;
    const src = await PDFDocument.load(buffer, { ignoreEncryption: true });
    const outs = [];
    for (const [a, b] of ranges) {
      const doc = await PDFDocument.create();
      const idx = [];
      for (let i = a; i <= b && i < src.getPageCount(); i++) idx.push(i);
      const pages = await doc.copyPages(src, idx);
      pages.forEach(p => doc.addPage(p));
      outs.push(new Blob([await doc.save()], { type: 'application/pdf' }));
    }
    return outs;
  },

  async transform(buffer, { rotate = 0, remove = [] } = {}) {
    const { PDFDocument, degrees } = this.lib;
    const doc = await PDFDocument.load(buffer, { ignoreEncryption: true });
    [...remove].sort((a, b) => b - a).forEach(i => { if (i < doc.getPageCount()) doc.removePage(i); });
    if (rotate) doc.getPages().forEach(p => p.setRotation(degrees((p.getRotation().angle + rotate) % 360)));
    return new Blob([await doc.save()], { type: 'application/pdf' });
  },

  async pageCount(buffer) {
    const { PDFDocument } = this.lib;
    return (await PDFDocument.load(buffer, { ignoreEncryption: true })).getPageCount();
  }
};

/* ---------- viewer / editor ---------- */
EDITORS.pdf = () => ({
  title: 'PDF',
  ext: 'pdf',
  mime: 'application/pdf',
  bytes: null,
  url: null,
  removed: new Set(),
  rotate: 0,

  toolbar() {
    return `
      <div class="etool-group">
        <button class="etool" data-pdf="open" title="Open a PDF">${icon('i-import')}</button>
        <button class="etool" data-pdf="merge" title="Merge in another PDF">${icon('i-merge')}</button>
        <button class="etool" data-pdf="split" title="Split pages">${icon('i-split')}</button>
      </div>
      <div class="etool-group">
        <button class="etool" data-pdf="rot" title="Rotate all pages">⟳</button>
        <button class="etool" data-pdf="drop" title="Remove a page">⌫</button>
        <button class="etool" data-pdf="images" title="Build from images">${icon('i-image')}</button>
      </div>
      <div class="etool-group">
        <button class="etool" data-pdf="sign" title="Sign">${icon('i-sign')}</button>
        <button class="etool" data-pdf="protect" title="Password protect">${icon('i-lock')}</button>
        <button class="etool" data-pdf="compress" title="Compress">${icon('i-compress')}</button>
        <button class="etool" data-pdf="ocr" title="Read the text (OCR)">${icon('i-ocr')}</button>
      </div>
      <div class="etool-group"><span class="etool-note" id="pdf-info">No PDF</span></div>`;
  },

  async mount(host, rec, content) {
    host.innerHTML = `
      <div class="pdf-stage">
        <iframe id="pdf-frame" title="PDF preview"></iframe>
        <div class="pdf-empty" id="pdf-empty">
          <span class="glyph">${icon('i-pdf')}</span>
          <p class="tiny">Open a PDF, or build one from images.</p>
          <div style="display:flex;gap:var(--s2);margin-top:var(--s3)">
            <button class="btn btn-ghost btn-sm" data-pdf="open">Open PDF</button>
            <button class="btn btn-ghost btn-sm" data-pdf="images">From images</button>
          </div>
        </div>
      </div>`;

    if (content) await this.load(content instanceof Blob ? content : new Blob([content], { type: 'application/pdf' }));

    this.onTool = async e => {
      const t = e.target.closest('[data-pdf]');
      if (!t) return;
      const a = t.dataset.pdf;
      try {
        if (a === 'open') await this.openFile();
        if (a === 'merge') await this.mergeIn();
        if (a === 'split') await this.splitOut();
        if (a === 'rot') await this.apply({ rotate: 90 });
        if (a === 'drop') await this.dropPage();
        if (a === 'images') await this.fromImages();
        if (a === 'sign') {
          if (!this.bytes) return toast('Open a PDF first');
          await Editor.save();
          return SignFlow.start(this.bytes.slice(0), Editor.rec);
        }
        if (a === 'protect') {
          if (!this.bytes) return toast('Open a PDF first');
          await Editor.save();
          return ProtectFlow.start(this.bytes.slice(0), Editor.rec);
        }
        if (a === 'compress') {
          if (!this.bytes) return toast('Open a PDF first');
          await Editor.save();
          return CompressFlow.start(this.bytes.slice(0), Editor.rec);
        }
        if (a === 'ocr') {
          if (!this.bytes) return toast('Open a PDF first');
          await Editor.save();
          return OcrFlow.runOnFile(Editor.rec.id);
        }
      } catch (err) { toast(err.message); }
    };
    document.addEventListener('click', this.onTool);
  },

  async load(blob) {
    this.bytes = await blob.arrayBuffer();
    await this.preview();
  },

  async preview() {
    if (this.url) URL.revokeObjectURL(this.url);
    const blob = new Blob([this.bytes], { type: 'application/pdf' });
    this.url = URL.createObjectURL(blob);
    $('#pdf-frame').src = this.url;
    $('#pdf-empty').hidden = true;
    const n = await PdfOps.pageCount(this.bytes.slice(0));
    $('#pdf-info').textContent = `${n} page${n === 1 ? '' : 's'} · ${humanSize(blob.size)}`;
  },

  async openFile() {
    const f = await pickFile('application/pdf');
    if (!f) return;
    await this.load(f);
    if (/^PDF — /.test($('#editor-title').value)) $('#editor-title').value = f.name.replace(/\.pdf$/i, '');
    Editor.markDirty();
  },

  async mergeIn() {
    const files = await pickFile('application/pdf', true);
    if (!files?.length) return;
    const bufs = [];
    if (this.bytes) bufs.push(this.bytes.slice(0));
    for (const f of files) bufs.push(await f.arrayBuffer());
    const out = await PdfOps.merge(bufs);
    await this.load(out);
    Editor.markDirty();
    toast(`Merged ${files.length + (bufs.length > files.length ? 1 : 0)} files`);
  },

  async splitOut() {
    if (!this.bytes) return toast('Open a PDF first');
    const total = await PdfOps.pageCount(this.bytes.slice(0));
    const spec = await Dialog.ask({
      title: 'Split pages', message: `This PDF has ${total} page${total === 1 ? '' : 's'}. Enter a range like 1-3, or a single page.`,
      value: `1-${total}`, ok: 'Split'
    });
    if (!spec) return;
    const m = spec.match(/^\s*(\d+)\s*(?:-\s*(\d+))?\s*$/);
    if (!m) return toast('Could not read that range');
    const a = Math.max(1, +m[1]) - 1, b = Math.min(total, +(m[2] || m[1])) - 1;
    const [out] = await PdfOps.split(this.bytes.slice(0), [[a, b]]);
    const name = ($('#editor-title').value || 'PDF') + ` (p${a + 1}-${b + 1}).pdf`;
    await Storage.save({ name, kind: 'pdf', bucket: 'recent' }, out);
    await Workspace.reload();
    toast('Saved as a new file');
  },

  async dropPage() {
    if (!this.bytes) return toast('Open a PDF first');
    const total = await PdfOps.pageCount(this.bytes.slice(0));
    const n = await Dialog.ask({ title: 'Remove a page', message: `1–${total}`, value: '1', ok: 'Remove' });
    if (!n) return;
    await this.apply({ remove: [Math.max(1, Math.min(total, +n)) - 1] });
  },

  async apply(opts) {
    if (!this.bytes) return toast('Open a PDF first');
    const out = await PdfOps.transform(this.bytes.slice(0), opts);
    await this.load(out);
    Editor.markDirty();
  },

  async fromImages() {
    const files = await pickFile('image/*', true);
    if (!files?.length) return;
    const out = await PdfOps.fromImages(files);
    await this.load(out);
    Editor.markDirty();
    toast(`Built a ${files.length}-page PDF`);
  },

  async serialize() {
    return new Blob([this.bytes || new ArrayBuffer(0)], { type: 'application/pdf' });
  },

  props() { return {}; },

  destroy() {
    document.removeEventListener('click', this.onTool);
    if (this.url) URL.revokeObjectURL(this.url);
  }
});
