/* Fylunor — PDF signing: capture a signature, place it on a page, flatten it in.
 *
 * This is a visible signature (an image drawn onto the page), not a
 * cryptographic digital signature. The UI says so — the two are easy to
 * confuse and only one of them proves anything about who signed.
 */

/* SIG_STORE now lives in signatures.js, which owns the store it names.
   Declaring it here as well is a duplicate top-level const and stops the
   whole app loading. */

/* Pointer capture keeps events coming while the finger leaves the element — a
 * convenience, not a requirement. It throws NotFoundError when the pointer is
 * already gone by the time the handler runs, and an uncaught throw here would
 * abandon the rest of pointerdown (the stroke start, the preventDefault). */
function capture(el, e) {
  try { el.setPointerCapture(e.pointerId); } catch { /* pointer already released */ }
}

const SignFlow = {
  pdfBytes: null,
  rec: null,
  sigBlob: null,
  sigUrl: null,
  pdf: null,
  pageNumber: 1,
  pageCount: 1,
  placement: null,     // { left, top, width, height } in canvas CSS pixels
  mode: 'draw',

  /* ---------- entry ---------- */

  async start(bytes, rec) {
    this.pdfBytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    this.rec = rec;
    if (PdfSec.isEncrypted(this.pdfBytes)) {
      return toast('Unlock this PDF before signing it');
    }
    const saved = await this.savedSignatures();
    if (saved.length) this.chooseExisting(saved);
    else this.capture();
  },

  /* Records now, not loose blobs — see signatures.js for why. */
  async savedSignatures() {
    try {
      const list = await Signatures.list();
      const out = [];
      for (const rec of list) {
        const blob = await Signatures.blob(rec.id);
        if (blob) out.push({ ...rec, blob });
      }
      return out;
    } catch { return []; }
  },

  async chooseExisting(saved) {
    this.saved = saved;
    const urls = saved.map(s => URL.createObjectURL(s.blob));
    this.savedUrls = urls;
    Sheet.open(`
      <h2 id="sheet-title">Choose a signature</h2>
      <p class="sheet-sub">Saved on this device only.</p>
      <div class="sig-saved">
        ${urls.map((u, i) => `
          <button class="sig-card" data-act="sig-use" data-i="${i}" title="${esc(saved[i].name)}">
            <img src="${u}" alt="${esc(saved[i].name)}">
          </button>`).join('')}
      </div>
      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-ghost" data-act="sig-new">Draw a new one</button>
        <button class="btn btn-quiet" data-act="sig-forget">Forget saved signatures</button>
      </div>`);
  },

  async useSaved(i) {
    const saved = this.saved || await this.savedSignatures();
    if (!saved[i]) return;
    this.setSignature(saved[i].blob);
    this.place();
  },

  async forgetSaved() {
    for (const rec of await Signatures.list()) await Signatures.remove(rec.id);
    toast('Saved signatures removed');
    this.capture();
  },

  /* ---------- capture ---------- */

  capture() {
    Sheet.open(`
      <h2 id="sheet-title">Your signature</h2>
      <p class="sheet-sub">A visible signature image — not a cryptographic one.</p>

      <div class="cat-tabs" style="margin-top:var(--s4)">
        ${[['draw', 'Draw'], ['type', 'Type'], ['image', 'Image']].map(([id, label]) =>
          `<button class="${id === this.mode ? 'on' : ''}" data-act="sig-mode" data-id="${id}">${label}</button>`).join('')}
      </div>

      <div id="sig-body" style="margin-top:var(--s4)"></div>

      <label class="opt-row" style="margin-top:var(--s4);border:0">
        <span class="t">Remember this signature on this device</span>
        <button class="switch on" id="sig-remember" data-act="sig-toggle-remember"><i></i></button>
      </label>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s4)">
        <button class="btn btn-primary" data-act="sig-next">Place on the page</button>
        <button class="btn btn-quiet" data-act="close-sheet">Cancel</button>
      </div>`);
    this.renderMode();
  },

  renderMode() {
    const host = $('#sig-body');
    if (!host) return;

    if (this.mode === 'draw') {
      host.innerHTML = `
        <div class="sig-pad-wrap">
          <canvas id="sig-pad" class="sig-pad"></canvas>
          <span class="sig-baseline"></span>
        </div>
        <button class="btn btn-quiet btn-sm" style="margin-top:var(--s2)" data-act="sig-clear">Clear</button>`;
      this.initPad();
    } else if (this.mode === 'type') {
      host.innerHTML = `
        <label class="form-field"><span>Your name</span>
          <input id="sig-text" type="text" placeholder="Nani" autocomplete="off">
        </label>
        <div class="sig-fonts" id="sig-fonts">
          ${SIG_FONTS.map((f, i) => `<button class="${i === 0 ? 'on' : ''}" data-act="sig-font" data-i="${i}" style="font-family:${f.stack}">${f.sample}</button>`).join('')}
        </div>
        <div class="sig-preview" id="sig-type-preview"></div>`;
      this.fontIndex = 0;
      $('#sig-text')?.addEventListener('input', () => this.renderTyped());
      this.renderTyped();
    } else {
      host.innerHTML = `
        <button class="empty-act" data-act="sig-pick" style="width:100%">
          <span class="glyph">${icon('i-image')}</span>
          <span><span class="t">Choose an image</span><br><span class="d">A photo of a signature on white paper works</span></span>
        </button>
        <div class="sig-preview" id="sig-img-preview"></div>`;
    }
  },

  /* ---------- draw pad ---------- */

  initPad() {
    const canvas = $('#sig-pad');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0B1430';
    this.padCtx = ctx;
    this.padDirty = false;

    let drawing = false, last = null;
    const pos = e => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    canvas.addEventListener('pointerdown', e => {
      drawing = true; last = pos(e); this.padDirty = true;
      capture(canvas, e);
      ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(last.x + .01, last.y); ctx.stroke();
    });
    canvas.addEventListener('pointermove', e => {
      if (!drawing) return;
      const p = pos(e);
      // Quadratic smoothing through the midpoint keeps strokes from looking jagged
      const mid = { x: (last.x + p.x) / 2, y: (last.y + p.y) / 2 };
      ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.quadraticCurveTo(last.x, last.y, mid.x, mid.y); ctx.stroke();
      last = p;
    });
    const stop = () => { drawing = false; };
    canvas.addEventListener('pointerup', stop);
    canvas.addEventListener('pointercancel', stop);
    canvas.addEventListener('pointerleave', stop);
  },

  clearPad() {
    const canvas = $('#sig-pad');
    if (!canvas) return;
    this.padCtx.clearRect(0, 0, canvas.width, canvas.height);
    this.padDirty = false;
  },

  /* ---------- typed ---------- */

  setFont(i) {
    this.fontIndex = i;
    $$('#sig-fonts button').forEach((b, n) => b.classList.toggle('on', n === i));
    this.renderTyped();
  },

  renderTyped() {
    const text = $('#sig-text')?.value.trim();
    const host = $('#sig-type-preview');
    if (!host) return;
    const font = SIG_FONTS[this.fontIndex || 0];
    host.innerHTML = text
      ? `<span style="font-family:${font.stack};font-size:44px;line-height:1.3">${esc(text)}</span>`
      : `<span class="tiny">Type your name to preview it</span>`;
  },

  async pickImage() {
    const file = await pickFile('image/*');
    if (!file) return;
    const bmp = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = bmp.width; canvas.height = bmp.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bmp, 0, 0);
    bmp.close?.();
    this.dropWhite(canvas);
    const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
    this.setSignature(blob);
    const host = $('#sig-img-preview');
    if (host) host.innerHTML = `<img src="${this.sigUrl}" alt="Signature preview">`;
  },

  /** Knock the paper out of a photographed signature so it sits on the page. */
  dropWhite(canvas) {
    const ctx = canvas.getContext('2d');
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114;
      if (lum > 190) d[i + 3] = 0;                       // paper → transparent
      else if (lum > 120) d[i + 3] = Math.round((190 - lum) / 70 * 255);  // soften the edge
      else { d[i] = d[i + 1] = d[i + 2] = 20; }          // ink → near-black
    }
    ctx.putImageData(img, 0, 0);
  },

  /* ---------- turning the current mode into an image ---------- */

  async buildSignature() {
    if (this.mode === 'draw') {
      if (!this.padDirty) throw new Error('Draw your signature first');
      const src = $('#sig-pad');
      return this.trim(src);
    }
    if (this.mode === 'type') {
      const text = $('#sig-text')?.value.trim();
      if (!text) throw new Error('Type your name first');
      const font = SIG_FONTS[this.fontIndex || 0];
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      const size = 120;
      ctx.font = `${size}px ${font.stack}`;
      const w = Math.ceil(ctx.measureText(text).width) + 40;
      canvas.width = w; canvas.height = Math.round(size * 1.7);
      const c2 = canvas.getContext('2d');
      c2.font = `${size}px ${font.stack}`;
      c2.fillStyle = '#0B1430';
      c2.textBaseline = 'middle';
      c2.fillText(text, 20, canvas.height / 2);
      return this.trim(canvas);
    }
    if (!this.sigBlob) throw new Error('Choose an image first');
    return this.sigBlob;
  },

  /** Crop transparent margins so placement matches what the user drew. */
  async trim(source) {
    const ctx = source.getContext('2d');
    const { width, height } = source;
    const d = ctx.getImageData(0, 0, width, height).data;
    let minX = width, minY = height, maxX = -1, maxY = -1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (d[(y * width + x) * 4 + 3] > 8) {
          if (x < minX) minX = x; if (x > maxX) maxX = x;
          if (y < minY) minY = y; if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) throw new Error('Draw your signature first');
    const pad = 6;
    minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
    maxX = Math.min(width - 1, maxX + pad); maxY = Math.min(height - 1, maxY + pad);

    const out = document.createElement('canvas');
    out.width = maxX - minX + 1;
    out.height = maxY - minY + 1;
    out.getContext('2d').drawImage(source, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
    return new Promise(r => out.toBlob(r, 'image/png'));
  },

  setSignature(blob) {
    if (this.sigUrl) URL.revokeObjectURL(this.sigUrl);
    this.sigBlob = blob;
    this.sigUrl = URL.createObjectURL(blob);
  },

  async next() {
    try {
      const blob = await this.buildSignature();
      this.setSignature(blob);
      if ($('#sig-remember')?.classList.contains('on')) {
        await Signatures.save(blob, { source: this.mode || 'drawn' });
      }
      this.place();
    } catch (err) { toast(err.message); }
  },

  /* ---------- placement ---------- */

  async place() {
    this.pageNumber = 1;
    Sheet.close();
    App.show('sign');
    $('#sign-sig').src = this.sigUrl;
    try {
      this.pdf = await PdfView.open(this.pdfBytes);
      this.pageCount = this.pdf.numPages;
      await this.renderPage();
    } catch (err) {
      toast(err.message || 'Could not open that PDF');
      this.exit();
    }
  },

  async renderPage() {
    const host = $('#sign-canvas-host');
    host.innerHTML = '<p class="tiny" style="padding:var(--s6)">Rendering…</p>';
    const { canvas, width, height } = await PdfView.renderPage(this.pdf, this.pageNumber, 1000);
    this.pagePoints = { width, height };
    canvas.id = 'sign-canvas';
    canvas.className = 'sign-canvas';
    host.innerHTML = '';
    host.appendChild(canvas);

    $('#sign-pageno').textContent = `Page ${this.pageNumber} of ${this.pageCount}`;
    $('#sign-prev').disabled = this.pageNumber <= 1;
    $('#sign-next').disabled = this.pageNumber >= this.pageCount;

    // Default: bottom-right, a sensible signature width
    const rect = canvas.getBoundingClientRect();
    const w = rect.width * 0.28;
    const img = new Image();
    img.onload = () => {
      const h = w * (img.naturalHeight / img.naturalWidth);
      this.placement = { left: rect.width - w - rect.width * 0.08, top: rect.height - h - rect.height * 0.08, width: w, height: h };
      this.paint();
      $('#sign-box')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    img.src = this.sigUrl;
  },

  paint() {
    const box = $('#sign-box');
    const canvas = $('#sign-canvas');
    if (!box || !canvas || !this.placement) return;
    const host = $('#sign-canvas-host').getBoundingClientRect();
    const c = canvas.getBoundingClientRect();
    const offX = c.left - host.left, offY = c.top - host.top;
    box.hidden = false;
    box.style.left = `${offX + this.placement.left}px`;
    box.style.top = `${offY + this.placement.top}px`;
    box.style.width = `${this.placement.width}px`;
    box.style.height = `${this.placement.height}px`;
  },

  initDrag() {
    const box = $('#sign-box');
    if (!box || box.dataset.wired) return;
    box.dataset.wired = '1';

    let mode = null, start = null, base = null;
    const onDown = e => {
      const canvas = $('#sign-canvas');
      if (!canvas) return;
      mode = e.target.closest('.sign-handle') ? 'resize' : 'move';
      start = { x: e.clientX, y: e.clientY };
      base = { ...this.placement };
      capture(box, e);
      e.preventDefault();
    };
    const onMove = e => {
      if (!mode) return;
      const canvas = $('#sign-canvas');
      const rect = canvas.getBoundingClientRect();
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (mode === 'move') {
        this.placement.left = clamp(base.left + dx, 0, rect.width - this.placement.width);
        this.placement.top = clamp(base.top + dy, 0, rect.height - this.placement.height);
      } else {
        const ratio = base.height / base.width;
        const w = clamp(base.width + dx, rect.width * 0.06, rect.width - base.left);
        this.placement.width = w;
        this.placement.height = w * ratio;
        this.placement.top = Math.min(base.top, rect.height - this.placement.height);
      }
      this.paint();
    };
    const stop = () => { mode = null; };
    box.addEventListener('pointerdown', onDown);
    box.addEventListener('pointermove', onMove);
    box.addEventListener('pointerup', stop);
    box.addEventListener('pointercancel', stop);
  },

  async gotoPage(delta) {
    const next = this.pageNumber + delta;
    if (next < 1 || next > this.pageCount) return;
    this.pageNumber = next;
    await this.renderPage();
  },

  /* ---------- apply ---------- */

  async apply() {
    if (!this.placement) return;
    const canvas = $('#sign-canvas');
    const rect = canvas.getBoundingClientRect();
    const { width: pw, height: ph } = this.pagePoints;

    // CSS pixels within the rendered page → PDF points, origin bottom-left
    const sx = pw / rect.width, sy = ph / rect.height;
    const x = this.placement.left * sx;
    const w = this.placement.width * sx;
    const h = this.placement.height * sy;
    const y = ph - (this.placement.top * sy) - h;

    try {
      const { PDFDocument } = PdfOps.lib;
      const doc = await PDFDocument.load(this.pdfBytes.slice(0));
      const png = await doc.embedPng(await this.sigBlob.arrayBuffer());
      const page = doc.getPages()[this.pageNumber - 1];
      page.drawImage(png, { x, y, width: w, height: h });
      const out = new Blob([await doc.save()], { type: 'application/pdf' });

      const name = (this.rec?.name || 'Document').replace(/\.pdf$/i, '') + ' (signed).pdf';
      await Storage.save({ name, kind: 'pdf', bucket: 'recent' }, out);
      await Workspace.reload();
      this.exit();
      App.refresh();
      toast('Signed and saved as a new file');
    } catch (err) {
      toast('Could not sign: ' + (err.message || err));
    }
  },

  exit() {
    if (this.pdf) PdfView.close(this.pdf);
    this.pdf = null;
    this.savedUrls?.forEach(u => URL.revokeObjectURL(u));
    this.savedUrls = null;
    App.show('app');
  }
};

const SIG_FONTS = [
  { stack: "'Segoe Script','Bradley Hand','Snell Roundhand',cursive", sample: 'Nani' },
  { stack: "'Brush Script MT','Segoe Script',cursive", sample: 'Nani' },
  { stack: "Georgia,'Times New Roman',serif", sample: 'Nani' }
];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
