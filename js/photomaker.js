/* Fylunor — a photo, a signature or a thumb mark at the size a form asks for.
 *
 * The size and the KB are the person's to set, from the notice they are filling
 * in. The ones offered are only common sizes: no form or website is named,
 * because nothing here has been checked against one and they change every year.
 */

const PhotoMaker = {
  KINDS: {
    photo: { label: 'Photo', icon: 'i-user', w: 200, h: 230, min: 20, max: 50, sizes: [[200, 230, 'px'], [35, 45, 'mm'], [51, 51, 'mm'], [25, 35, 'mm'], [240, 320, 'px'], [300, 400, 'px'], [600, 600, 'px']] },
    sign: { label: 'Signature', icon: 'i-sign', w: 140, h: 60, min: 10, max: 20, ink: true, sizes: [[140, 60, 'px'], [160, 70, 'px'], [300, 100, 'px'], [350, 150, 'px'], [400, 200, 'px']] },
    thumb: { label: 'Thumb mark', icon: 'i-fingerprint', w: 240, h: 240, min: 20, max: 50, ink: true, sizes: [[240, 240, 'px'], [200, 200, 'px']] },
    note: { label: 'Handwritten note', icon: 'i-write', w: 800, h: 400, min: 50, max: 100, ink: true, sizes: [[800, 400, 'px'], [600, 300, 'px']] },
    both: { label: 'Photo with signature', icon: 'i-id', w: 200, h: 300, min: 20, max: 100, sizes: [[200, 300, 'px'], [300, 450, 'px']] }
  },

  BACKS: [['', 'As it is'], ['#FFFFFF', 'White'], ['#D6E8FF', 'Light blue'], ['#E9EDEC', 'Grey'], ['#C81E1E', 'Red']],
  INKS: [['', 'As it is'], ['#111827', 'Black'], ['#1D3FA8', 'Blue']],
  /** A signature with nothing behind it, to put on a letter. It has to be a PNG. */
  clear() { const j = this.job; return Boolean(j.clear && this.KINDS[j.kind].ink); },
  start(from = null) {
    this.from = from;
    const K = this.KINDS;
    Sheet.open(`<div id="pm-all"><h2 id="sheet-title">Photo and signature</h2><p class="sheet-sub">Made at the exact size and KB your form asks for.</p>
      <div class="dp-tiles pm-kinds">${Object.entries(K).map(([v, k]) => `<button type="button" class="dp-tile" data-pm="${v}">${icon(k.icon)}${k.label}</button>`).join('')}</div></div>`);
    $('#pm-all').onclick = e => { const v = e.target.closest('[data-pm]')?.dataset.pm; if (v) this.begin(v); };
  },
  async begin(kind) {
    const k = this.KINDS[kind], had = State.data.photoMaker?.[kind] || {};
    this.job = { kind, w: k.w, h: k.h, unit: 'px', min: k.min, max: k.max, back: '', light: 0, pen: '', clear: false, power: 35, name: '', date: '', strip: false, ink: Boolean(k.ink), ...had, name: '', date: '', strip: false, parts: [] };
    const first = this.from || await Pic.choose(kind === 'both' ? 'First, the photo' : `Choose the ${k.label.toLowerCase()}`);
    this.from = null;
    if (!first || !await this.add(first, 0)) return;
    if (kind === 'both') { const next = await Pic.choose('Now, the signature'); if (!next || !await this.add(next, 1)) return; }
    this.panel();
  },
  px(v) { return this.job.unit === 'mm' ? Math.round(v / 25.4 * 300) : Math.round(v); },
  /** The shape each picture has to fill, in dots. */
  room(i) { const j = this.job, w = this.px(j.w), h = this.px(j.h); return j.kind !== 'both' ? [w, h] : i ? [w, Math.round(h * .24)] : [w, h - Math.round(h * .24)]; },

  async add(got, i) {
    let pic; try { pic = await createImageBitmap(got.blob); } catch { toast('That file could not be read as a picture'); return false; }
    const k = Math.min(1, 2400 / Math.max(pic.width, pic.height)), c = Pic.canvas(pic.width * k, pic.height * k), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(pic, 0, 0, c.width, c.height); pic.close?.();
    return this.crop(i, { full: c, title: got.name });
  },
  async crop(i, part = this.job.parts[i]) {
    const [w, h] = this.room(i), photo = i === 0 && ['photo', 'both'].includes(this.job.kind);
    const got = await Cropper.open({ src: part.full.toDataURL('image/jpeg', .9), sel: part.sel || null, ratio: w / h, lock: true, face: photo,
      title: photo ? 'Place the face' : 'Choose the part to keep', sub: photo ? 'Drag until the head sits in the oval.' : 'Drag the corners close round it.' });
    if (!got) { if (this.job.parts[i]) this.panel(); return false; }
    let full = part.full;
    if (got.turn) { const c = Pic.canvas(got.turn % 2 ? full.height : full.width, got.turn % 2 ? full.width : full.height), g = c.getContext('2d'); g.translate(c.width / 2, c.height / 2); g.rotate(got.turn * Math.PI / 2); g.drawImage(full, -full.width / 2, -full.height / 2); full = c; }
    this.job.parts[i] = { full, sel: got.sel, title: part.title, shape: w / h };
    return true;
  },

  /** One picture, cut to its place at the final number of dots. */
  part(i) {
    const p = this.job.parts[i], [w, h] = this.room(i), c = Pic.canvas(w, h), g = c.getContext('2d'), photo = i === 0 && ['photo', 'both'].includes(this.job.kind);
    let src = p.full, { x, y, w: sw, h: sh } = p.sel;
    // A new size of another shape keeps the middle of what was chosen.
    const have = sw * src.width / (sh * src.height), want = w / h;
    if (have > want * 1.004) { const n = sw * want / have; x += (sw - n) / 2; sw = n; } else if (have < want / 1.004) { const n = sh * have / want; y += (sh - n) / 2; sh = n; }
    const j = this.job, clear = this.clear(); let lit = '';
    if (photo && j.light) { lit = `${j.light} ${src.width} ${src.height}`; if (p.litkey !== lit) { p.lit = Pix.light(Pix.size(src, src.width, src.height), { bright: j.light, dark: Math.max(0, j.light) }); p.litkey = lit; } src = p.lit; }
    if (photo && j.back) { const key = [j.power, src.width, src.height].join(); if (p.key !== key) { p.mask = Pic.mask(p.full, { power: j.power, side: 1000 }); p.key = key; p.cutkey = ''; } if (p.cutkey !== key + lit) { p.cut = Pic.cut(src, p.mask); p.cutkey = key + lit; } src = p.cut; }
    if (!clear) { g.fillStyle = photo && j.back || '#fff'; g.fillRect(0, 0, w, h); } g.imageSmoothingQuality = 'high';
    if (!photo && (j.ink || j.pen || clear || j.kind === 'both')) {
      // Cleaned at a comfortable size first: at 140 dots wide a pen line is hardly there.
      const k = Math.max(1, Math.min(6, 900 / w)), big = Pic.canvas(w * k, h * k); big.getContext('2d').drawImage(src, x * src.width, y * src.height, sw * src.width, sh * src.height, 0, 0, big.width, big.height); Pic.ink(big); if (j.pen || clear) this.pen(big, j.pen, clear);
      g.drawImage(big, 0, 0, w, h);
    } else g.drawImage(src, x * src.width, y * src.height, sw * src.width, sh * src.height, 0, 0, w, h);
    return c;
  },
  /** The ink in one colour, and the paper gone when it has to be. */
  pen(c, ink, clear) { const g = c.getContext('2d'), im = g.getImageData(0, 0, c.width, c.height), d = im.data, q = ink ? [1, 3, 5].map(i => parseInt(ink.slice(i, i + 2), 16)) : null; for (let i = 0; i < d.length; i += 4) { const t = Math.min(1, (.299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2]) / 250), a = Math.min(1, (1 - t) * 1.35), p = q || [d[i] * .55, d[i + 1] * .55, d[i + 2] * .55]; for (let k = 0; k < 3; k++) d[i + k] = clear ? p[k] : p[k] * a + 255 * (1 - a); if (clear) d[i + 3] = a * 255; } g.putImageData(im, 0, 0); },
  paint() {
    const j = this.job, c = Pic.canvas(this.px(j.w), this.px(j.h)), g = c.getContext('2d'); let y = 0;
    j.parts.forEach((_, i) => { const p = this.part(i); g.drawImage(p, 0, y); y += p.height; });
    const lines = j.strip ? [j.name.trim(), j.date.trim()].filter(Boolean) : [];
    if (lines.length && j.kind === 'photo') {
      const lh = c.height * .085, top = c.height - lh * lines.length - lh * .3;
      g.fillStyle = '#fff'; g.fillRect(0, top, c.width, c.height - top); g.fillStyle = '#000'; g.textAlign = 'center'; g.textBaseline = 'middle';
      lines.forEach((t, i) => { let s = lh * .82; g.font = `600 ${s}px Manrope, "Noto Sans", sans-serif`; s *= Math.min(1, c.width * .94 / g.measureText(t).width); g.font = `600 ${s}px Manrope, "Noto Sans", sans-serif`; g.fillText(t, c.width / 2, top + lh * (i + .62)); });
    }
    return c;
  },
  dpi() { return this.job.unit === 'mm' ? 300 : 200; },
  async make() {
    if (this.clear()) { const c = this.paint(), top = this.job.max * 1000; let blob = await Pix.encode(c, 'png'); if (top && blob.size > top) blob = await Pix.png8(c, 32); blob = await Pix.dpi(blob, this.dpi());
      // Made up to “At least” with a part that programs skip over, as the JPG is.
      const low = this.job.min * 1024, more = low - blob.size - 12; if (more > 0) { const b = new Uint8Array(await blob.arrayBuffer()), end = b.length - 12, note = new Uint8Array(Math.max(more, 8)).fill(32); note.set([67, 111, 109, 109, 101, 110, 116, 0]); blob = new Blob([b.subarray(0, end), Pix.chunk('tEXt', note), b.subarray(end)], { type: 'image/png' }); }
      return { blob, ok: !top || blob.size <= top }; }
    return Pic.fit(this.paint(), { min: this.job.min, max: this.job.max, dpi: this.dpi(), quality: .95 });
  },

  panel() {
    const j = this.job, k = this.KINDS[j.kind], photo = j.kind === 'photo' || j.kind === 'both', chip = (act, on, l, v = '') => `<button type="button" class="dp-chip${on ? ' on' : ''}" data-pm="${act}" data-val="${v}" aria-pressed="${Boolean(on)}">${l}</button>`;
    const num = (id, l, v) => `<label>${l}<input class="ds-input" id="${id}" type="number" inputmode="decimal" min="0" value="${v || ''}"></label>`;
    Sheet.open(`<div id="pm-all"><h2 id="sheet-title">${k.label}</h2>
      <div class="pm-top"><img id="pm-pic" alt="How it will look"${this.seen?.job === j ? ` src="${this.seen.url}"` : ' hidden'}><div><b id="pm-dots"></b><span id="pm-kb" role="status">Working…</span><button type="button" class="dp-chip" data-pm="crop" data-val="0">${icon('i-crop')}${j.kind === 'both' ? 'Photo' : 'Crop'}</button>${j.kind === 'both' ? `<button type="button" class="dp-chip" data-pm="crop" data-val="1">${icon('i-crop')}Signature</button>` : ''}</div></div>
      <p class="dp-label">Size</p><div class="im-pair pm-size">${num('pm-w', 'Width', j.w)}<span>×</span>${num('pm-h', 'Height', j.h)}<div class="dp-seg">${['px', 'mm'].map(u => `<button type="button" class="${j.unit === u ? 'on' : ''}" data-pm="unit" data-val="${u}" aria-pressed="${j.unit === u}">${u}</button>`).join('')}</div></div>
      <div class="dp-row">${k.sizes.map(([w, h, u]) => chip('size', j.w === w && j.h === h && j.unit === u, `${w} × ${h}${u === 'mm' ? ' mm' : ''}`, [w, h, u].join())).join('')}</div>
      <p class="dp-label">File size in KB</p><div class="im-pair">${num('pm-min', 'At least', j.min)}<span>to</span>${num('pm-max', 'At most', j.max)}</div>
      <p class="tiny">These are common sizes, not the rule for any one form. Check the notice for yours and type what it says.</p>
      ${photo ? `<p class="dp-label">Background</p><div class="dp-row">${this.BACKS.map(([c, l]) => chip('back', j.back === c, l, c)).join('')}</div><label class="im-slide"><span>Lighter</span><input type="range" class="no-swipe" id="pm-light" min="-50" max="60" value="${j.light}"><output for="pm-light">${j.light}</output></label>` : `<p class="dp-label">Ink</p><div class="dp-row">${this.INKS.map(([c, l]) => chip('pen', j.pen === c, l, c)).join('')}</div>`}
      <div class="dp-row">${photo ? '' : `${chip('ink', j.ink, 'Clean paper, darker ink')}${chip('clear', j.clear, 'Nothing behind it (PNG)')}`}${j.kind === 'photo' ? chip('strip', j.strip, 'Name and date below') : ''}</div>
      ${photo && j.back ? `<label class="im-slide"><span>Strength</span><input type="range" id="pm-power" min="5" max="100" value="${j.power}"><output for="pm-power">${j.power}</output></label><p class="tiny">Works when the wall behind is one plain colour. Look closely at the hair and shoulders.</p>` : ''}
      ${j.strip ? `<div class="pm-who"><input class="ds-input" id="pm-name" placeholder="Name" aria-label="Name" value="${esc(j.name)}"><input class="ds-input" id="pm-date" placeholder="Date" aria-label="Date" value="${esc(j.date)}"></div>` : ''}
      <button type="button" class="btn btn-primary" data-pm="save" style="width:100%;margin-top:var(--s4)">Save</button>
      <div class="ds-go" style="grid-template-columns:repeat(auto-fit,minmax(0,1fr));margin-top:var(--s2)"><button type="button" class="btn btn-ghost" data-pm="share">${icon('i-share')}Share</button>${j.kind === 'photo' ? `<button type="button" class="btn btn-ghost" data-pm="print">${icon('i-print')}Print copies</button>` : ''}</div></div>`);
    const all = $('#pm-all');
    all.onclick = e => { const t = e.target.closest('[data-pm]'); if (t) this.act(t.dataset.pm, t.dataset.val); };
    all.addEventListener('input', e => { const v = e.target.value; if (e.target.id === 'pm-name') j.name = v; else if (e.target.id === 'pm-date') j.date = v; else if (/^pm-(power|light)$/.test(e.target.id)) { $(`output[for="${e.target.id}"]`).textContent = v; return; } else return; this.soon(); });
    all.addEventListener('change', e => {
      const v = +e.target.value, id = e.target.id;
      if (id === 'pm-power' || id === 'pm-light') j[id.slice(3)] = v;
      else if (id === 'pm-w' || id === 'pm-h') { if (v > 0) j[id.slice(3)] = Math.min(j.unit === 'mm' ? 300 : 4000, v); else e.target.value = j[id.slice(3)]; }
      else if (id === 'pm-min' || id === 'pm-max') j[id.slice(3)] = Math.max(0, v || 0);
      else return;
      if (j.max && j.min > j.max) toast('“At least” is more than “At most”');
      this.soon(0);
    });
    this.soon(0);
  },
  soon(ms = 200) {
    clearTimeout(this.timer);
    this.timer = setTimeout(async () => {
      const at = this.turn = {}, j = this.job; let f;
      if ($('#pm-kb')) $('#pm-kb').textContent = 'Working…';
      // Long enough for that to be seen before the work holds the screen up.
      await new Promise(r => setTimeout(r, 40));
      if (at !== this.turn) return;
      try { f = await this.make(); } catch (err) { console.error(err); return toast('That size could not be made'); }
      if (at !== this.turn || !$('#pm-pic')) return;
      this.done = f; const url = URL.createObjectURL(f.blob), pic = $('#pm-pic');
      // The last one stays up until this one is ready.
      const was = this.seen; this.seen = { job: j, url };
      pic.onload = () => { if (was) URL.revokeObjectURL(was.url); }; pic.src = url; pic.hidden = false;
      const kb = f.blob.size / 1000, small = j.min && f.blob.size < j.min * 1024, ok = f.ok && !small;
      $('#pm-dots').textContent = `${this.px(j.w)} × ${this.px(j.h)} dots`;
      $('#pm-kb').textContent = `${kb.toFixed(1)} KB, ${this.clear() ? 'PNG' : 'JPG'}${ok ? '' : f.ok ? '. Too small for “At least”' : '. Too big: allow more KB or a smaller size'}`;
      $('#pm-kb').classList.toggle('is-bad', !ok);
    }, ms);
  },
  name() { const j = this.job, base = (j.parts[0].title || '').replace(/\.[a-z0-9]{2,5}$/i, ''); return `${base ? `${base} ` : ''}${this.KINDS[j.kind].label.toLowerCase()} ${j.w}x${j.h}${j.unit === 'mm' ? 'mm' : ''}.${this.clear() ? 'png' : 'jpg'}`; },
  remember() { const { kind, w, h, unit, min, max } = this.job; State.set({ photoMaker: { ...(State.data.photoMaker || {}), [kind]: { w, h, unit, min, max } } }); },

  async act(a, v) {
    const j = this.job;
    switch (a) {
      case 'size': { const [w, h, u] = v.split(','); Object.assign(j, { w: +w, h: +h, unit: u }); return this.again(); }
      case 'unit': if (v !== j.unit) { const k = v === 'mm' ? 25.4 / 300 : 300 / 25.4; j.w = Math.round(j.w * k); j.h = Math.round(j.h * k); j.unit = v; } return this.again();
      case 'ink': case 'clear': j[a] = !j[a]; return this.again();
      case 'back': case 'pen': j[a] = v; return this.again();
      case 'strip': j.strip = !j.strip; if (j.strip && !j.date) j.date = SheetDate.show(SheetDate.today()); return this.again();
      case 'crop': if (await this.crop(+v)) this.panel(); return;
      case 'save': {
        if (this.busy) return;
        this.busy = true;
        try {
        const f = await this.make(), name = this.name();
        await Storage.save({ name, kind: 'image', bucket: 'recent', props: {} }, f.blob);
        this.remember(); await Workspace.reload(); App.refresh(); Sheet.close();
        return toast(`Saved to your files: ${name}`);
        } finally { this.busy = false; }
      }
      case 'share': { const f = await this.make(); this.remember(); return Share.send(f.blob, this.name()); }
      case 'print': return this.print();
    }
  },
  again() { const s = $('#sheet'), y = s.scrollTop; this.panel(); s.scrollTop = y; },

  /** Copies at their true size on photo paper or A4, with a faint line to cut on. */
  async print() {
    const j = this.job; let mm = j.unit === 'mm' ? [j.w, j.h] : null;
    // A size in dots says nothing about paper, so its width there is asked for.
    if (!mm) { const w = await Dialog.choose({ title: 'How wide on paper?', options: [25, 35, 51].map(n => ({ value: String(n), label: `${n / 10} cm wide`, detail: `${(n * j.h / j.w / 10).toFixed(1)} cm tall`, icon: 'i-print' })) }); if (!w) return this.panel(); mm = [+w, Math.round(+w * j.h / j.w * 10) / 10]; }
    const paper = await Dialog.choose({ title: 'Print copies on', options: [['4x6', '4 × 6 inch photo paper', 101.6, 152.4], ['a4', 'A4 paper', 210, 297]].map(([value, label, w, h]) => ({ value, label, detail: `${this.lay(w, h, mm).list.length} copies`, icon: 'i-print' })) });
    if (!paper) return this.panel();
    const [pw, ph] = paper === 'a4' ? [210, 297] : [101.6, 152.4], { W, H, list } = this.lay(pw, ph, mm);
    if (!list.length) { toast('One copy does not fit on that paper'); return this.panel(); }
    const L = PdfOps.lib, doc = await L.PDFDocument.create(), k = 72 / 25.4, page = doc.addPage([W * k, H * k]), pic = await doc.embedJpg(await (await Pic.fit(this.paint(), { quality: .97, dpi: 300 })).blob.arrayBuffer());
    for (const [x, y] of list) page.drawImage(pic, { x: x * k, y: (H - y - mm[1]) * k, width: mm[0] * k, height: mm[1] * k }), page.drawRectangle({ x: x * k, y: (H - y - mm[1]) * k, width: mm[0] * k, height: mm[1] * k, borderWidth: .3, borderColor: L.rgb(.72, .72, .72) });
    const name = this.name().replace(/\.jpg$/, ` ${list.length} copies.pdf`);
    const saved = await Storage.save({ name, kind: 'pdf', bucket: 'recent', props: {} }, new Blob([await doc.save()], { type: 'application/pdf' }));
    this.remember(); await Workspace.reload(); App.refresh(); await Editor.open('pdf', saved.id);
    toast('Print it at 100% or “actual size”, or the photos come out smaller');
  },
  /** Where the copies go, whichever way round holds more. */
  lay(pw, ph, [w, h]) {
    const edge = 3, gap = 1.5, one = (W, H) => { const nx = Math.floor((W - 2 * edge + gap) / (w + gap)), ny = Math.floor((H - 2 * edge + gap) / (h + gap)), x0 = (W - nx * w - (nx - 1) * gap) / 2, y0 = (H - ny * h - (ny - 1) * gap) / 2, list = []; for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) list.push([x0 + x * (w + gap), y0 + y * (h + gap)]); return { W, H, list }; };
    const a = one(pw, ph), b = one(ph, pw); return b.list.length > a.list.length ? b : a;
  }
};
