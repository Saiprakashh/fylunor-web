/* Fylunor — image editor: crop, turn, flip, light, background, size, format.
 *
 * What was opened stays as it is in memory; an edit is a short description of
 * what to do to it, and undo is the description before. The screen shows a
 * smaller drawing of the result; saving draws it once more at full size.
 */

EDITORS.image = () => ({
  title: 'Image', ext: 'png', mime: 'image/png',
  source: null, past: [], ahead: [],
  now: { turn: 0, fh: false, fv: false, crop: { x: 0, y: 0, w: 1, h: 1 }, light: 0, punch: 0, grey: false, wide: 0, bg: null, back: '' },
  out: { type: 'image/png', quality: 85, max: 0 },

  toolbar() {
    const b = (act, id, label) => `<button class="etool" type="button" data-img="${act}" title="${label}" aria-label="${label}">${icon(id)}</button>`;
    const p = (name, id, label) => `<button class="etool" type="button" data-img="panel" data-val="${name}" title="${label}" aria-label="${label}" aria-expanded="false">${icon(id)}</button>`;
    return `<div class="doc-panel" id="im-panel" hidden></div>
      <div class="doc-bar" role="toolbar" aria-label="Image tools">
        <span class="doc-history">${b('undo', 'i-undo', 'Undo')}${b('redo', 'i-redo', 'Redo')}<span class="doc-sep"></span></span>
        ${b('crop', 'i-crop', 'Crop')}${b('turn', 'i-turn-r', 'Turn')}${p('light', 'i-sun', 'Light and colour')}${p('back', 'i-erase', 'Background')}${p('size', 'i-resize', 'Size')}${p('save', 'i-compress', 'File type and size')}${p('more', 'i-more', 'More')}
      </div>`;
  },

  async mount(host, rec, content) {
    host.innerHTML = `<div class="im-stage"><canvas id="img-canvas" role="img" aria-label="The picture" hidden></canvas>
        <div class="pdf-empty" id="img-empty"><span class="glyph">${icon('i-image')}</span><p class="tiny">Choose a picture to crop, resize or clean up.</p>
          <button class="btn btn-primary btn-sm" type="button" style="margin-top:var(--s3)" data-img="replace">Choose picture</button><button class="btn btn-ghost btn-sm" type="button" style="margin-top:var(--s2)" data-img="snap">Take or scan one</button></div></div>
      <div class="doc-status im-status" id="im-status" hidden><span class="doc-history"><button type="button" data-img="undo" aria-label="Undo">${icon('i-undo')}</button><button type="button" data-img="redo" aria-label="Redo">${icon('i-redo')}</button></span><span id="img-info"></span></div>`;
    this.canvas = $('#img-canvas', host);
    this.off = [];
    const on = (el, ev, fn) => { el.addEventListener(ev, fn); this.off.push(() => el.removeEventListener(ev, fn)); };
    on($('#screen-editor'), 'click', e => { const t = e.target.closest('[data-img]'); if (t) this.act(t.dataset.img, t.dataset.val); });
    on($('#editor-tools'), 'input', e => this.slide(e.target));
    on($('#editor-tools'), 'change', e => this.typed(e.target));
    on(this.canvas, 'click', e => this.tapped(e));
    on(document, 'keydown', e => {
      if (App.screen !== 'editor' || Sheet.isOpen || e.target.closest?.('input, textarea')) return;
      if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key)) { e.preventDefault(); this.act(e.key.toLowerCase() === 'y' || e.shiftKey ? 'redo' : 'undo'); }
    });
    if (content) await this.load(content instanceof Blob ? content : new Blob([content]));
    this.buttons();
  },
  back() { if (!this.panel) return false; this.closePanel(); return true; },
  start(panel) { if (!this.source) return; this.openPanel(panel); if (panel === 'back' && !this.now.bg) this.act('bg'); },

  async pick(file = null) {
    file ||= await pickFile('image/*');
    if (!file || !await this.load(file)) return;
    if (/^(Image|Untitled)\b/.test($('#editor-title').value)) $('#editor-title').value = file.name.replace(/\.[^.]+$/, '');
    this.past = []; this.ahead = []; this.buttons(); Editor.markDirty();
  },

  async load(blob) {
    let pic;
    try { pic = await createImageBitmap(blob); } catch { if (blob.size) toast('That file could not be read as a picture'); return false; }
    this.source?.close?.(); this.source = pic; this.cutOut = null;
    this.now = { turn: 0, fh: false, fv: false, crop: { x: 0, y: 0, w: 1, h: 1 }, light: 0, punch: 0, grey: false, wide: 0, bg: null, back: '' };
    this.was = JSON.stringify(this.now);
    const head = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
    // A photograph stays a JPEG: as a PNG it would be several times larger.
    this.setType(head[0] === 0xFF ? 'image/jpeg' : head[0] === 0x52 && head[8] === 0x57 ? 'image/webp' : 'image/png');
    $('#img-empty').hidden = true; this.canvas.hidden = false; $('#im-status').hidden = false;
    this.draw();
    return true;
  },
  setType(t) { this.out.type = this.mime = t; this.ext = { 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/png': 'png' }[t]; },

  /* ================= drawing ================= */
  /** The size the result will have, in dots. */
  size(n = this.now) {
    const side = n.turn % 180 !== 0, tw = side ? this.source.height : this.source.width, th = side ? this.source.width : this.source.height;
    const w = Math.max(1, Math.round(tw * n.crop.w)), h = Math.max(1, Math.round(th * n.crop.h));
    return n.wide ? [n.wide, Math.max(1, Math.round(h * n.wide / w))] : [w, h];
  },
  picture() {
    const { bg } = this.now;
    if (!bg) return this.source;
    const key = JSON.stringify(bg);
    if (this.cutOut?.key !== key) { const m = Pic.mask(this.source, bg); this.cutOut = { key, pic: Pic.cut(this.source, m), left: m.left }; }
    return this.cutOut.pic;
  },
  paint(canvas, k = 1, n = this.now) {
    const [W, H] = this.size(n), g = canvas.getContext('2d'), src = this.picture(), side = n.turn % 180 !== 0;
    canvas.width = Math.max(1, Math.round(W * k)); canvas.height = Math.max(1, Math.round(H * k));
    const fill = n.back || (this.out.type === 'image/jpeg' ? '#FFFFFF' : '');
    if (fill) { g.fillStyle = fill; g.fillRect(0, 0, canvas.width, canvas.height); }
    const tw = canvas.width / n.crop.w, th = canvas.height / n.crop.h;
    g.imageSmoothingQuality = 'high';
    g.filter = `brightness(${1 + n.light / 150}) contrast(${1 + n.punch / 120})${n.grey ? ' grayscale(1)' : ''}`;
    g.translate(tw / 2 - n.crop.x * tw, th / 2 - n.crop.y * th); g.rotate(n.turn * Math.PI / 180); g.scale(n.fh ? -1 : 1, n.fv ? -1 : 1);
    const [w, h] = side ? [th, tw] : [tw, th];
    g.drawImage(src, -w / 2, -h / 2, w, h);
    g.setTransform(1, 0, 0, 1, 0, 0); g.filter = 'none';
    return canvas;
  },
  draw() {
    if (!this.source) return;
    const [w, h] = this.size();
    this.paint(this.canvas, Math.min(1, 1300 / Math.max(w, h)));
    this.canvas.classList.toggle('is-see', Boolean(this.now.bg) && !this.now.back && this.out.type !== 'image/jpeg');
    $('#img-info').textContent = `${w} × ${h} · ${this.ext.toUpperCase()}`;
    clearTimeout(this.weigh);
    if (this.panel === 'save') this.weigh = setTimeout(async () => { const f = await this.make(), o = $('#im-kb'); if (o) o.textContent = `${humanSize(f.blob.size)}${f.ok ? '' : ', the smallest it goes at this size'}`; }, 250);
  },
  async make() {
    const c = this.paint(document.createElement('canvas')), { type, quality, max } = this.out;
    return type === 'image/png' ? { blob: await Pic.encode(c, type), ok: true } : Pic.fit(c, { type, quality: quality / 100, max });
  },

  /* ================= changing ================= */
  set(patch, { keep = true } = {}) {
    this.now = { ...this.now, ...patch };
    this.draw();
    if (keep) this.keep();
  },
  /** One step for undo. A slider makes its step when it is let go. */
  keep() {
    const s = JSON.stringify(this.now);
    if (s === this.was) return;
    this.past.push(this.was); this.ahead = []; this.was = s;
    if (this.past.length > 60) this.past.shift();
    this.buttons(); Editor.markDirty();
  },
  step(from, to) { if (!from.length) return; to.push(this.was); this.was = from.pop(); this.now = JSON.parse(this.was); this.draw(); this.buttons(); if (this.panel) this.openPanel(this.panel); Editor.markDirty(); },
  buttons() {
    $$('#screen-editor [data-img="undo"]').forEach(b => { b.disabled = !this.past.length; }); $$('#screen-editor [data-img="redo"]').forEach(b => { b.disabled = !this.ahead.length; });
    $$('#editor-tools .doc-bar > .etool').forEach(b => { b.disabled = !this.source && b.dataset.val !== 'more'; });
  },
  turn(by) { const { x, y, w, h } = this.now.crop; this.set({ turn: (this.now.turn + (by > 0 ? 90 : 270)) % 360, crop: by > 0 ? { x: 1 - y - h, y: x, w: h, h: w } : { x: y, y: 1 - x - w, w: h, h: w }, wide: 0 }); },
  /** Left and right are the screen's, whichever way the picture has been turned. */
  flip(across) {
    const side = this.now.turn % 180 !== 0, c = this.now.crop, k = across !== side ? 'fh' : 'fv';
    this.set({ [k]: !this.now[k], crop: across ? { ...c, x: 1 - c.x - c.w } : { ...c, y: 1 - c.y - c.h } });
  },
  async crop() {
    const [w, h] = this.size({ ...this.now, crop: { x: 0, y: 0, w: 1, h: 1 }, wide: 0 }), all = this.paint(document.createElement('canvas'), Math.min(1, 1300 / Math.max(w, h)), { ...this.now, crop: { x: 0, y: 0, w: 1, h: 1 }, wide: 0 });
    const got = await Cropper.open({ src: all.toDataURL(this.now.bg ? 'image/png' : 'image/jpeg', .9), sel: this.now.crop, turns: false });
    if (got) this.set({ crop: { ...got.sel }, wide: 0 });
  },
  tapped(e) {
    if (this.panel !== 'back' || !this.now.bg) return;
    const r = this.canvas.getBoundingClientRect(), n = this.now;
    let x = n.crop.x + (e.clientX - r.left) / r.width * n.crop.w - .5, y = n.crop.y + (e.clientY - r.top) / r.height * n.crop.h - .5;
    // Back through the turn, then the flips, to a place in the picture itself.
    for (let t = n.turn; t > 0; t -= 90) [x, y] = [y, -x];
    if (n.fh) x = -x; if (n.fv) y = -y;
    this.set({ bg: { ...n.bg, taps: [...n.bg.taps, { x: +(x + .5).toFixed(4), y: +(y + .5).toFixed(4) }] } });
  },
  slide(t) {
    const v = +t.value;
    if (t.id === 'im-light') this.set({ light: v }, { keep: false }); else if (t.id === 'im-punch') this.set({ punch: v }, { keep: false });
    else if (t.id === 'im-q') { this.out.quality = v; this.draw(); }
    const o = t.id && $(`output[for="${t.id}"]`); if (o) o.textContent = v;
  },
  typed(t) {
    if (t.id === 'im-light' || t.id === 'im-punch') return this.keep();
    if (t.id === 'im-power') return this.set({ bg: { ...this.now.bg, power: +t.value } });
    if (t.id === 'im-q') return Editor.markDirty();
    if (t.id === 'im-back') { this.set({ back: t.value.toUpperCase() }); return this.openPanel('back'); }
    if (t.id === 'im-max') { this.out.max = Math.max(0, Math.round(+t.value) || 0); if (this.out.max && this.out.type === 'image/png') { this.setType('image/jpeg'); this.openPanel('save'); } this.draw(); return Editor.markDirty(); }
    if (t.id === 'im-w' || t.id === 'im-h') {
      const [w, h] = this.size({ ...this.now, wide: 0 }), v = Math.min(8000, Math.max(1, Math.round(+t.value) || 0));
      if (+t.value) this.set({ wide: Math.max(1, t.id === 'im-w' ? v : Math.round(v * w / h)) });
      this.openPanel('size');
    }
  },

  panels: {
    light() {
      const s = (id, l, v) => `<label class="im-slide"><span>${l}</span><input type="range" id="${id}" min="-60" max="60" value="${v}"><output for="${id}">${v}</output></label>`;
      return `${s('im-light', 'Brightness', this.now.light)}${s('im-punch', 'Contrast', this.now.punch)}<div class="dp-row"><button type="button" class="dp-chip${this.now.grey ? ' on' : ''}" data-img="grey" aria-pressed="${this.now.grey}">Black and white</button><button type="button" class="dp-chip" data-img="plain">Reset</button></div>`;
    },
    back() {
      const { bg, back } = this.now;
      if (!bg) return `<p class="tiny">Takes away a plain background, such as a wall or a sheet of paper. A busy background will not come out cleanly.</p><button type="button" class="btn btn-primary btn-sm" data-img="bg" style="margin-top:var(--s3)">Remove background</button>`;
      const list = [['', 'Clear'], ['#FFFFFF', 'White'], ['#D6E8FF', 'Light blue'], ['#E9EDEC', 'Grey'], ['#1D4ED8', 'Blue'], ['#C81E1E', 'Red']], own = back && !list.some(l => l[0] === back);
      return `<p class="tiny">Tap any background that is still there. If too much went, make it weaker.</p>
        <label class="im-slide"><span>Strength</span><input type="range" id="im-power" min="5" max="100" value="${bg.power}"><output for="im-power">${bg.power}</output></label>
        <p class="dp-label">Put behind</p><div class="dp-row">${list.map(([v, l]) => `<button type="button" class="dp-dot${v ? '' : ' is-none'}${back === v ? ' on' : ''}" ${v ? `style="--c:${v}"` : ''} data-img="behind" data-val="${v}" aria-label="${l}" aria-pressed="${back === v}"></button>`).join('')}
        <label class="dp-dot im-any${own ? ' on' : ''}" style="--c:${own ? back : 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)'}" aria-label="Any colour"><input type="color" id="im-back" value="${back || '#ffffff'}"></label></div>
        <div class="dp-row"><button type="button" class="dp-chip" data-img="bg-off">Put the background back</button></div>`;
    },
    size() {
      const [w, h] = this.size(), [fw] = this.size({ ...this.now, wide: 0 });
      return `<div class="im-pair"><label>Width<input class="ds-input" id="im-w" type="number" inputmode="numeric" min="1" value="${w}"></label><span>×</span><label>Height<input class="ds-input" id="im-h" type="number" inputmode="numeric" min="1" value="${h}"></label></div>
        <div class="dp-row">${[100, 75, 50, 25].map(p => `<button type="button" class="dp-chip${Math.round(fw * p / 100) === w ? ' on' : ''}" data-img="share" data-val="${p}">${p === 100 ? 'Full size' : p + '%'}</button>`).join('')}</div>
        <p class="tiny">In dots. The shape stays the same. For another shape, crop it first.</p>`;
    },
    save() {
      const o = this.out, chip = (v, l) => `<button type="button" class="dp-chip${o.type === v ? ' on' : ''}" data-img="type" data-val="${v}" aria-pressed="${o.type === v}">${l}</button>`;
      return `<div class="dp-row">${chip('image/jpeg', 'JPG')}${chip('image/png', 'PNG')}${chip('image/webp', 'WebP')}</div>
        ${o.type === 'image/png' ? '<p class="tiny">PNG keeps every dot and see-through areas. Choose JPG for a smaller file.</p>' : `<label class="im-slide"><span>Quality</span><input type="range" id="im-q" min="20" max="100" value="${o.quality}"${o.max ? ' disabled' : ''}><output for="im-q">${o.quality}</output></label>`}
        <div class="im-line"><label for="im-max">No larger than</label><input class="ds-input" id="im-max" type="number" inputmode="numeric" min="0" placeholder="any" value="${o.max || ''}"><span>KB</span></div>
        <p class="tiny">File size now: <b id="im-kb">…</b></p>`;
    },
    more() {
      const t = (act, ic, l, v = '') => `<button type="button" class="dp-tile" data-img="${act}" data-val="${v}">${icon(ic)}${l}</button>`;
      return `<div class="dp-tiles">${this.source ? `${t('turn', 'i-turn-l', 'Turn left', 'left')}${t('flip', 'i-flip', 'Flip across', 'h')}${t('flip', 'i-flip', 'Flip upside', 'v')}${t('maker', 'i-id', 'Photo and signature')}${t('pdf', 'i-pdf', 'Save as PDF')}${t('ocr', 'i-ocr', 'Read the text')}` : ''}${t('replace', 'i-image', 'Another picture')}</div>`;
    }
  },
  openPanel(name) {
    const el = $('#im-panel'); this.panel = name; el.innerHTML = this.panels[name].call(this); el.hidden = false;
    $$('#editor-tools [data-img="panel"]').forEach(b => b.setAttribute('aria-expanded', b.dataset.val === name));
    this.canvas.classList.toggle('is-tap', name === 'back' && Boolean(this.now.bg)); this.draw();
  },
  closePanel() { this.panel = null; const el = $('#im-panel'); el.hidden = true; el.innerHTML = ''; this.canvas.classList.remove('is-tap'); $$('#editor-tools [data-img="panel"]').forEach(b => b.setAttribute('aria-expanded', 'false')); },

  async act(a, val) {
    if (a === 'replace') { this.closePanel(); return this.pick(); }
    if (a === 'snap') { this.closePanel(); const f = await ScanIn.photo({ title: 'Take or scan a picture', place: 'image' }); return f && this.pick(f); }
    if (a === 'panel') return this.panel === val ? this.closePanel() : this.openPanel(val);
    if (!this.source) return;
    switch (a) {
      case 'undo': return this.step(this.past, this.ahead);
      case 'redo': return this.step(this.ahead, this.past);
      case 'crop': this.closePanel(); return this.crop();
      case 'turn': return this.turn(val === 'left' ? -1 : 1);
      case 'flip': return this.flip(val === 'h');
      case 'grey': this.set({ grey: !this.now.grey }); return this.openPanel('light');
      case 'plain': this.set({ grey: false, light: 0, punch: 0 }); return this.openPanel('light');
      case 'share': this.set({ wide: +val === 100 ? 0 : Math.max(1, Math.round(this.size({ ...this.now, wide: 0 })[0] * val / 100)) }); return this.openPanel('size');
      case 'type': this.setType(val); if (val === 'image/png') this.out.max = 0; Editor.markDirty(); return this.openPanel('save');
      case 'bg': {
        if (this.out.type === 'image/jpeg' && !this.now.back) this.setType('image/png');
        this.set({ bg: { taps: [], power: 35 } }); this.openPanel('back');
        const left = this.cutOut?.left ?? 1;
        return left > .97 ? toast('No plain background was found at the edges. Tap it in the picture.') : left < .04 ? toast('Nearly everything went. Make it weaker.') : undefined;
      }
      case 'bg-off': this.set({ bg: null, back: '' }); return this.openPanel('back');
      case 'behind': if (!val && this.out.type === 'image/jpeg') this.setType('image/png'); this.set({ back: val }); return this.openPanel('back');
      case 'maker': this.closePanel(); return PhotoMaker.start({ blob: (await this.make()).blob, name: $('#editor-title').value });
      case 'pdf': { this.closePanel(); await Storage.save({ name: `${$('#editor-title').value.replace(/\.[a-z]{3,4}$/i, '') || 'Image'}.pdf`, kind: 'pdf', bucket: 'recent' }, await PdfOps.fromImages([await this.flat()])); await Workspace.reload(); return toast('Saved as a PDF'); }
      case 'ocr': { this.closePanel(); const blob = await this.flat(); await Editor.save(); return OcrFlow.run([blob], Editor.rec); }
    }
  },
  /** A plain JPEG or PNG, which the PDF maker and the reader both take. */
  async flat() { return this.out.type === 'image/webp' ? Pic.encode(this.paint(document.createElement('canvas')), 'image/png') : (await this.make()).blob; },

  async serialize() { return this.source ? (await this.make()).blob : new Blob([]); },
  thumb() {
    if (!this.source) return null;
    const s = Math.min(1, 160 / Math.max(this.canvas.width, this.canvas.height)), c = Pic.canvas(this.canvas.width * s, this.canvas.height * s), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(this.canvas, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', .6);
  },
  /** The saved picture already has every change in it, so none are kept to repeat. */
  props() { const { ops, ...rest } = Editor.rec?.props || {}; return rest; },
  destroy() { this.off?.forEach(f => f()); clearTimeout(this.weigh); this.source?.close?.(); }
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
