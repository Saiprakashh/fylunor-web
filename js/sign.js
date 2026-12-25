/* Fylunor — making a signature: drawn, typed, or from a photo.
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
  sigBlob: null,
  sigUrl: null,
  mode: 'draw',
  job: null,           // { first, after(blob, id), back() }: who asked for a signature

  /** Sign a PDF. The placing is a tool of its own (js/pdfsign.js). */
  start(bytes, rec) { return ToolKit.on('pdf-sign', rec?.id ? rec : new File([bytes], rec?.name || 'Document.pdf', { type: 'application/pdf' })); },

  /** Make one, and hand it to whoever asked. */
  make(job) { this.job = job; this.sigBlob = null; this.capture(); },
  back() { const j = this.job; this.job = null; j?.back(); },

  /* ---------- capture ---------- */

  capture() {
    Sheet.open(`
      <h2 id="sheet-title">Your ${this.job?.first ? 'initials' : 'signature'}</h2>
      <p class="sheet-sub">Draw it, type it, or use a photo of it.</p>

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
        <button class="btn btn-primary" data-act="sig-next">Put it on the page</button>
        <button class="btn btn-quiet" data-act="sig-back">Go back</button>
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
        <label class="form-field"><span>Your ${this.job?.first ? 'initials' : 'name'}</span>
          <input id="sig-text" type="text" autocomplete="off">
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

    let drawing = false, last = null, end = null;      // `end` is where the ink has got to
    const pos = e => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    canvas.addEventListener('pointerdown', e => {
      drawing = true; last = end = pos(e); this.padDirty = true;
      capture(canvas, e);
      ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(last.x + .01, last.y); ctx.stroke();
    });
    canvas.addEventListener('pointermove', e => {
      if (!drawing) return;
      // A quick finger gives several places at once. The curve runs from halfway to halfway, each starting where the one before it ended, so the line has no gaps.
      const all = e.getCoalescedEvents?.() || [];
      for (const p of (all.length ? all : [e]).map(pos)) {
        const mid = { x: (last.x + p.x) / 2, y: (last.y + p.y) / 2 };
        ctx.beginPath(); ctx.moveTo(end.x, end.y); ctx.quadraticCurveTo(last.x, last.y, mid.x, mid.y); ctx.stroke();
        last = p; end = mid;
      }
    });
    const stop = () => { if (drawing) { ctx.beginPath(); ctx.moveTo(end.x, end.y); ctx.lineTo(last.x, last.y); ctx.stroke(); } drawing = false; };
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
    const blob = await canvasBlob(canvas, 'image/png');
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
    return canvasBlob(out, 'image/png');
  },

  setSignature(blob) {
    if (this.sigUrl) URL.revokeObjectURL(this.sigUrl);
    this.sigBlob = blob;
    this.sigUrl = URL.createObjectURL(blob);
  },

  async next() {
    try {
      const blob = await this.buildSignature(), j = this.job; let id = null;
      if ($('#sig-remember')?.classList.contains('on')) id = (await Signatures.save(blob, j?.first ? { name: 'Initials', source: 'initials' } : { source: this.mode || 'drawn' })).id;
      this.job = null; await j?.after(blob, id);
    } catch (err) { toast(err.message); }
  }
};

const SIG_FONTS = [
  { stack: "'Segoe Script','Bradley Hand','Snell Roundhand',cursive", sample: 'Signature' },
  { stack: "'Brush Script MT','Segoe Script',cursive", sample: 'Signature' },
  { stack: "Georgia,'Times New Roman',serif", sample: 'Signature' }
];

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
