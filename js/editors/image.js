/* Fylunor — image editor: rotate, flip, crop, resize, compress, convert.
 * All real canvas work; the original bitmap is kept so every edit re-renders
 * from source rather than compounding quality loss.
 */

EDITORS.image = () => ({
  title: 'Image',
  ext: 'png',
  mime: 'image/png',
  source: null,          // ImageBitmap of the original
  ops: { rotate: 0, flipH: false, flipV: false, scale: 1, quality: .82, format: 'image/png', crop: null },
  canvas: null,

  toolbar() {
    return `
      <div class="etool-group">
        <button class="etool" data-img="rot-l" title="Rotate left">⟲</button>
        <button class="etool" data-img="rot-r" title="Rotate right">⟳</button>
        <button class="etool" data-img="flip-h" title="Flip horizontal">⇄</button>
        <button class="etool" data-img="flip-v" title="Flip vertical">⇅</button>
      </div>
      <div class="etool-group">
        <label class="etool-field">Size
          <input type="range" id="img-scale" min="10" max="100" value="100" aria-label="Scale">
          <output id="img-scale-out">100%</output>
        </label>
      </div>
      <div class="etool-group">
        <label class="etool-field">Quality
          <input type="range" id="img-quality" min="30" max="100" value="82" aria-label="Quality">
          <output id="img-quality-out">82%</output>
        </label>
      </div>
      <div class="etool-group">
        <select class="etool-select" id="img-format" aria-label="Format">
          <option value="image/png">PNG</option>
          <option value="image/jpeg">JPEG</option>
          <option value="image/webp">WebP</option>
        </select>
        <button class="etool" data-img="replace" title="Choose another image">${icon('i-image')}</button>
        <button class="etool" data-img="pdf" title="Save as PDF">${icon('i-pdf')}</button>
        <button class="etool" data-img="ocr" title="Read the text (OCR)">${icon('i-ocr')}</button>
      </div>`;
  },

  async mount(host, rec, content) {
    host.innerHTML = `
      <div class="img-stage">
        <canvas id="img-canvas" aria-label="Image preview"></canvas>
        <div class="pdf-empty" id="img-empty">
          <span class="glyph">${icon('i-image')}</span>
          <p class="tiny">Choose an image to resize, compress, rotate or convert.</p>
          <button class="btn btn-ghost btn-sm" style="margin-top:var(--s3)" data-img="replace">Choose image</button>
        </div>
      </div>
      <div class="img-meta"><span id="img-info">No image yet</span></div>`;

    this.canvas = $('#img-canvas', host);
    this.ops = { ...this.ops, ...(rec.props?.ops || {}) };
    $('#img-format').value = this.ops.format;
    $('#img-quality').value = Math.round(this.ops.quality * 100);
    $('#img-scale').value = Math.round(this.ops.scale * 100);

    // Never await the picker here: mount must finish so the screen can paint.
    if (content) await this.load(content instanceof Blob ? content : new Blob([content]));

    this.onTool = async e => {
      const t = e.target.closest('[data-img]');
      if (t && $('#editor-tools').contains(t)) {
        const a = t.dataset.img;
        if (a === 'rot-l') this.ops.rotate = (this.ops.rotate + 270) % 360;
        if (a === 'rot-r') this.ops.rotate = (this.ops.rotate + 90) % 360;
        if (a === 'flip-h') this.ops.flipH = !this.ops.flipH;
        if (a === 'flip-v') this.ops.flipV = !this.ops.flipV;
        if (a === 'replace') return this.pick();
        if (a === 'pdf') return this.toPdf();
        if (a === 'ocr') {
          if (!this.source) return toast('Choose an image first');
          const blob = await this.blobOut();
          await Editor.save();
          return OcrFlow.run([blob], Editor.rec);
        }
        this.draw(); Editor.markDirty();
      }
    };
    this.onRange = e => {
      if (e.target.id === 'img-scale') { this.ops.scale = e.target.value / 100; $('#img-scale-out').value = e.target.value + '%'; }
      else if (e.target.id === 'img-quality') { this.ops.quality = e.target.value / 100; $('#img-quality-out').value = e.target.value + '%'; }
      else if (e.target.id === 'img-format') { this.ops.format = e.target.value; this.ext = e.target.value.split('/')[1].replace('jpeg', 'jpg'); this.mime = e.target.value; }
      else return;
      this.draw(); Editor.markDirty();
    };
    $('#editor-tools').addEventListener('click', this.onTool);
    $('#editor-tools').addEventListener('input', this.onRange);
    $('#editor-tools').addEventListener('change', this.onRange);
  },

  async pick() {
    const file = await pickFile('image/*');
    if (!file) return;
    await this.load(file);
    if (Editor.rec && /^Image — /.test($('#editor-title').value)) $('#editor-title').value = file.name.replace(/\.[^.]+$/, '');
    Editor.markDirty();
  },

  async load(blob) {
    try {
      this.source = await createImageBitmap(blob);
      const empty = $('#img-empty');
      if (empty) empty.hidden = true;
      this.draw();
    } catch {
      toast('That file could not be read as an image');
    }
  },

  draw() {
    if (!this.source) return;
    const { rotate, flipH, flipV, scale } = this.ops;
    const swap = rotate % 180 !== 0;
    const sw = this.source.width, sh = this.source.height;
    const w = Math.max(1, Math.round((swap ? sh : sw) * scale));
    const h = Math.max(1, Math.round((swap ? sw : sh) * scale));

    this.canvas.width = w; this.canvas.height = h;
    const ctx = this.canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(rotate * Math.PI / 180);
    ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
    ctx.drawImage(this.source, -sw * scale / 2, -sh * scale / 2, sw * scale, sh * scale);
    ctx.restore();

    $('#img-info').textContent = `${w} × ${h} px · source ${sw} × ${sh}`;
  },

  blobOut() {
    return new Promise(res => this.canvas.toBlob(b => res(b), this.ops.format, this.ops.quality));
  },

  async toPdf() {
    if (!this.source) return;
    const blob = await this.blobOut();
    const pdf = await PdfOps.fromImages([blob]);
    const name = ($('#editor-title').value || 'image') + '.pdf';
    await Storage.save({ name, kind: 'pdf', bucket: 'recent' }, pdf);
    await Workspace.reload();
    toast('Saved as PDF');
  },

  async serialize() {
    if (!this.source) return new Blob([]);
    return this.blobOut();
  },

  thumb() {
    if (!this.source) return null;
    const c = document.createElement('canvas');
    const s = 160 / Math.max(this.canvas.width, this.canvas.height);
    c.width = Math.max(1, this.canvas.width * s); c.height = Math.max(1, this.canvas.height * s);
    c.getContext('2d').drawImage(this.canvas, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', .6);
  },

  props() { return { ops: this.ops }; },

  destroy() {
    $('#editor-tools')?.removeEventListener('click', this.onTool);
    $('#editor-tools')?.removeEventListener('input', this.onRange);
    $('#editor-tools')?.removeEventListener('change', this.onRange);
    this.source?.close?.();
  }
});

/** Open the system file picker and resolve with the chosen File (or null). */
function pickFile(accept, multiple = false) {
  return new Promise(resolve => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.multiple = multiple;
    input.onchange = () => resolve(multiple ? [...input.files] : (input.files?.[0] || null));
    input.oncancel = () => resolve(multiple ? [] : null);
    input.click();
  });
}
