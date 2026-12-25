/* Fylunor — document scanner.
 *
 * Real getUserMedia capture, per-page enhancement (grayscale + contrast curve,
 * or a hard threshold for pure text), multi-page, exported as a PDF.
 */

EDITORS.scan = () => ({
  title: 'Scanner',
  ext: 'pdf',
  mime: 'application/pdf',
  stream: null,
  pages: [],            // [{ blob, url }]
  mode: 'colour',       // colour | grey | bw

  toolbar() {
    return `
      <div class="etool-group seg-tools" role="radiogroup" aria-label="Scan mode">
        <button class="etool on" data-scan-mode="colour">Colour</button>
        <button class="etool" data-scan-mode="grey">Grey</button>
        <button class="etool" data-scan-mode="bw">B&amp;W</button>
      </div>
      <div class="etool-group">
        <button class="etool" data-scan="import" title="Use a photo instead">${icon('i-image')}</button>
        <button class="etool" data-scan="retry" title="Restart camera">${icon('i-camera')}</button>
        <button class="etool" data-scan="ocr" title="Read the text (OCR)">${icon('i-ocr')}</button>
      </div>`;
  },

  async mount(host, rec, content) {
    host.innerHTML = `
      <div class="scan-stage">
        <video id="scan-video" playsinline muted autoplay aria-label="Camera preview"></video>
        <div class="scan-guide" aria-hidden="true"></div>
        <div class="scan-fallback" id="scan-fallback" hidden>
          <span class="glyph">${icon('i-camera')}</span>
          <p class="tiny" id="scan-msg">Camera unavailable</p>
          <button class="btn btn-ghost btn-sm" data-scan="import">Use a photo instead</button>
        </div>
      </div>
      <div class="scan-bar">
        <div class="scan-pages" id="scan-pages"></div>
        <button class="scan-shutter" id="scan-shutter" aria-label="Capture page"></button>
        <div class="scan-count"><span id="scan-count">0 pages</span></div>
      </div>`;

    this.onTool = e => {
      const m = e.target.closest('[data-scan-mode]');
      if (m) {
        this.mode = m.dataset.scanMode;
        $$('[data-scan-mode]').forEach(b => b.classList.toggle('on', b === m));
        return;
      }
      const t = e.target.closest('[data-scan]');
      if (!t) return;
      if (t.dataset.scan === 'import') this.importPhotos();
      if (t.dataset.scan === 'retry') this.startCamera();
      if (t.dataset.scan === 'ocr') {
        if (!this.pages.length) return toast('Capture a page first');
        Editor.save().then(() => OcrFlow.run(this.pages.map(p => p.blob), Editor.rec));
      }
    };
    document.addEventListener('click', this.onTool);

    this.onShutter = () => this.capture();
    $('#scan-shutter').addEventListener('click', this.onShutter);

    this.onThumb = e => {
      const b = e.target.closest('[data-page]');
      if (b) this.removePage(+b.dataset.page);
    };
    $('#scan-pages').addEventListener('click', this.onThumb);

    await this.startCamera();
  },

  async startCamera() {
    this.stopCamera();
    const fb = $('#scan-fallback'), video = $('#scan-video');
    /* The answer can come after the person has left. Then there is no screen to
       show it on, and a camera nobody asked for must not stay on. */
    const gone = () => !video.isConnected;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false
      });
      if (gone()) return stream.getTracks().forEach(t => t.stop());
      this.stopCamera();
      this.stream = stream;
      video.srcObject = stream;
      fb.hidden = true;
      video.hidden = false;
    } catch (err) {
      if (gone()) return;
      video.hidden = true;
      fb.hidden = false;
      $('#scan-msg').textContent = err.name === 'NotAllowedError'
        ? 'Camera permission was declined. You can still import a photo.'
        : 'No camera found on this device. You can still import a photo.';
    }
  },

  stopCamera() {
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = null;
  },

  async capture() {
    const video = $('#scan-video');
    if (!this.stream || !video.videoWidth) return toast('No camera frame to capture');
    const c = document.createElement('canvas');
    c.width = video.videoWidth; c.height = video.videoHeight;
    c.getContext('2d').drawImage(video, 0, 0);
    await this.addPage(c);
  },

  async importPhotos() {
    const files = await pickFile('image/*', true);
    if (!files?.length) return;
    for (const f of files) {
      const bmp = await createImageBitmap(f);
      const c = document.createElement('canvas');
      c.width = bmp.width; c.height = bmp.height;
      c.getContext('2d').drawImage(bmp, 0, 0);
      bmp.close?.();
      await this.addPage(c);
    }
  },

  async addPage(canvas) {
    this.enhance(canvas);
    const blob = await canvasBlob(canvas, 'image/jpeg', .88);
    this.pages.push({ blob, url: URL.createObjectURL(blob) });
    this.renderPages();
    Editor.markDirty();
    toast(`Page ${this.pages.length} captured`);
  },

  /** Grey/threshold pass — what makes a phone photo read as a scan. */
  enhance(canvas) {
    if (this.mode === 'colour') return;
    const ctx = canvas.getContext('2d');
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const g = d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114;
      let v;
      if (this.mode === 'bw') v = g > 145 ? 255 : 0;
      else v = Math.max(0, Math.min(255, (g - 128) * 1.35 + 138));   // lift contrast, keep paper white
      d[i] = d[i + 1] = d[i + 2] = v;
    }
    ctx.putImageData(img, 0, 0);
  },

  removePage(i) {
    URL.revokeObjectURL(this.pages[i].url);
    this.pages.splice(i, 1);
    this.renderPages();
    Editor.markDirty();
  },

  renderPages() {
    $('#scan-pages').innerHTML = this.pages.map((p, i) =>
      `<button class="scan-thumb" data-page="${i}" title="Remove page ${i + 1}">
         <img src="${p.url}" alt="Page ${i + 1}"><span>${i + 1}</span>
       </button>`).join('');
    $('#scan-count').textContent = `${this.pages.length} page${this.pages.length === 1 ? '' : 's'}`;
  },

  async serialize() {
    if (!this.pages.length) return new Blob([], { type: 'application/pdf' });
    return PdfOps.fromImages(this.pages.map(p => p.blob));
  },

  /* Keep the page images alongside the PDF so OCR can re-read them later
     without having to rasterise the PDF back into pictures. */
  async afterSave(rec) {
    for (const [i, p] of this.pages.entries()) await Storage.saveAux(rec.id, `page${i}`, p.blob);
  },

  thumb() { return this.pages[0] ? null : null; },
  props() { return { pages: this.pages.length, mode: this.mode }; },

  destroy() {
    this.stopCamera();
    this.pages.forEach(p => URL.revokeObjectURL(p.url));
    this.pages = [];
    document.removeEventListener('click', this.onTool);
    $('#scan-shutter')?.removeEventListener('click', this.onShutter);
  }
});
