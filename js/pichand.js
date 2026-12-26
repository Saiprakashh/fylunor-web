/* Fylunor — the picture tools that are worked with a finger: crop, hide a part,
 * draw on it, take the background away, pick a colour.
 *
 * PicStage shows one picture, large or small, and hands every touch on in the
 * picture's own dots. One finger works; two fingers move and enlarge. What is seen
 * is drawn by the same code that makes the file, so the two cannot differ.
 */
const PicStage = {
  now: null,
  html: (say = 'The picture') => `<div class="px"><div class="px-view no-swipe" id="px-view"><canvas id="px-c" role="img" aria-label="${esc(say)}"></canvas></div>
    <div class="px-bar"><button type="button" data-px="undo" aria-label="Undo">${icon('i-undo')}</button><button type="button" data-px="redo" aria-label="Redo">${icon('i-redo')}</button><span id="px-say" role="status"></span><button type="button" data-px="out" aria-label="Smaller">${icon('i-minus')}</button><button type="button" data-px="in" aria-label="Larger">${icon('i-plus')}</button></div></div>`,
  /** @param o { size() → [w, h], paint(g, k), down(p), move(p), up(p), tap(p), undo(), redo(), can() → [undo, redo], see: may be looked through } */
  open(o) {
    const c = $('#px-c'), view = $('#px-view'); if (!c) return; const s = this.now = { ...o, c, view, z: 1, x: 0, y: 0, on: new Map() };
    this.shape(); s.eye = new ResizeObserver(() => { if (this.now === s && c.isConnected) this.shape(); else s.eye.disconnect(); }); s.eye.observe(view.parentElement);
    c.closest('.px').onclick = e => { const b = e.target.closest('[data-px]')?.dataset.px; if (b === 'undo' || b === 'redo') { o[b]?.(); this.buttons(); this.draw(); } else if (b) this.zoom(b === 'in' ? 1.6 : 1 / 1.6); };
    view.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    view.addEventListener('wheel', e => { e.preventDefault(); this.zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.offsetX, e.offsetY); }, { passive: false });
    view.onpointerdown = e => this.down(e); view.onpointermove = e => this.move(e); view.onpointerup = view.onpointercancel = e => this.up(e); this.buttons();
  },
  shape() { const s = this.now, [w, h] = s.size(), W = s.view.clientWidth || 320, most = Math.min(innerHeight * .44, 460), p = o => (s.pad || 0) * o, H = Math.max(150, Math.min(most, (W - p(2)) * h / w + p(2))); s.view.style.height = `${Math.round(H)}px`; s.W = W; s.H = Math.round(H); const r = Math.min(3, devicePixelRatio || 1); s.r = r; s.c.width = Math.round(W * r); s.c.height = Math.round(s.H * r); s.fit = Math.min((W - p(2)) / w, (s.H - p(2)) / h); this.hold(); this.draw(); },
  hold() { const s = this.now, [w, h] = s.size(), k = s.fit * s.z, pw = w * k, ph = h * k, lim = (v, room, len) => len <= room ? (room - len) / 2 : Math.max(room - len - (s.pad || 0), Math.min(s.pad || 0, v)); s.x = lim(s.x, s.W, pw); s.y = lim(s.y, s.H, ph); },
  zoom(by, cx = this.now.W / 2, cy = this.now.H / 2) { const s = this.now, z = Math.max(1, Math.min(12, s.z * by)), f = z / s.z; s.x = cx - (cx - s.x) * f; s.y = cy - (cy - s.y) * f; s.z = z; this.hold(); this.draw(); },
  at(e) { const s = this.now, r = s.c.getBoundingClientRect(), k = s.fit * s.z; return { x: (e.clientX - r.left - s.x) / k, y: (e.clientY - r.top - s.y) / k, near: 24 / k, k }; },
  draw() {
    const s = this.now; if (!s || s.due) return; s.due = true;
    requestAnimationFrame(() => { s.due = false; if (s !== this.now || !s.c.isConnected) return; const g = s.c.getContext('2d'), k = s.fit * s.z * s.r; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, s.c.width, s.c.height); g.imageSmoothingQuality = 'high'; g.setTransform(k, 0, 0, k, s.x * s.r, s.y * s.r); if (s.see) this.squares(g, k, s); s.paint(g, k, s.r / k); });
  },
  /** Squares behind what can be seen through, only where the picture is. */
  squares(g, k, s) { const p = Pic.canvas(18, 18), q = p.getContext('2d'); q.fillStyle = '#F4F7F6'; q.fillRect(0, 0, 18, 18); q.fillStyle = '#C9D3D1'; q.fillRect(0, 0, 9, 9); q.fillRect(9, 9, 9, 9); const [w, h] = s.size(), m = g.createPattern(p, 'repeat'); m.setTransform(new DOMMatrix([s.r / k, 0, 0, s.r / k, 0, 0])); g.fillStyle = m; g.fillRect(0, 0, w, h); },
  buttons() { const s = this.now, [u, r] = s.can?.() || [false, false], U = $('#tk [data-px="undo"]'), R = $('#tk [data-px="redo"]'); if (U) { U.disabled = !u; R.disabled = !r; U.hidden = R.hidden = !s.can; } },
  say(t) { const e = $('#px-say'); if (e) e.textContent = t; },
  down(e) {
    const s = this.now; if (e.button > 0) return; e.preventDefault(); try { s.view.setPointerCapture(e.pointerId); } catch { /* it still arrives while over the picture */ } s.on.set(e.pointerId, e);
    if (s.on.size === 2) { if (s.busy) s.stop?.(); s.busy = false; const [a, b] = [...s.on.values()]; s.pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; return; }
    if (s.on.size > 2) return; s.first = e; s.far = false; s.busy = s.down?.(this.at(e)) !== false; s.pan = !s.busy ? { x: e.clientX - s.x, y: e.clientY - s.y } : null;
  },
  move(e) {
    const s = this.now; if (!s.on.has(e.pointerId)) return; s.on.set(e.pointerId, e);
    if (s.pinch) { if (s.on.size < 2) return; const [a, b] = [...s.on.values()], d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x = (a.clientX + b.clientX) / 2, y = (a.clientY + b.clientY) / 2, r = s.c.getBoundingClientRect(); s.x += x - s.pinch.x; s.y += y - s.pinch.y; this.zoom(d / (s.pinch.d || 1), x - r.left, y - r.top); s.pinch = { d, x, y }; return; }
    if (Math.hypot(e.clientX - s.first.clientX, e.clientY - s.first.clientY) > 6) s.far = true;
    if (s.busy) { for (const m of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) s.move?.(this.at(m), s.far); this.draw(); } else if (s.pan) { s.x = e.clientX - s.pan.x; s.y = e.clientY - s.pan.y; this.hold(); this.draw(); }
  },
  up(e) { const s = this.now; if (!s.on.delete(e.pointerId)) return; if (s.pinch) { if (!s.on.size) s.pinch = null; return; } if (s.busy) s.up?.(this.at(e), s.far); if (!s.far && e.type === 'pointerup') s.tap?.(this.at(e)); s.busy = false; s.pan = null; this.buttons(); this.draw(); }
};

/** What the hand tools share: a screen, undo, and a copy of the picture small enough to draw quickly. */
const PicHand = {
  async open(job, { say, stage, foot, note = '' }) {
    const f = job.files[0], def = job.def; await Pix.img(f); job.small ||= Pix.size(f.img, f.w * Math.min(1, 1500 / Math.max(f.w, f.h)), f.h * Math.min(1, 1500 / Math.max(f.w, f.h)));
    for (const x of ToolKit.every(job)) if (x.id && !(x.id in job.v)) job.v[x.id] = x.value ?? (x.type === 'switch' ? false : x.options ? x.options[0][0] : '');
    job.past ||= []; job.ahead ||= []; const step = job.inside ? ['step', job.step ? 'Keep the changes' : 'Add this job'] : ['make', foot || def.go];
    ToolKit.show(`${ToolKit.head(def.title, note || ToolKit.about())}${PicStage.html(say)}<div id="tk-fields">${ToolKit.form()}</div><div class="tk-foot is-held"><button class="btn btn-primary" data-tk="${step[0]}">${esc(step[1])}</button></div>`);
    PicStage.open({ size: () => [f.w, f.h], can: () => [job.past.length, job.ahead.length], undo: () => this.step(job, job.past, job.ahead), redo: () => this.step(job, job.ahead, job.past), ...stage });
  },
  /** Undo keeps `job.s`, which is everything done by hand. */
  keep(job, before) { job.past.push(before ?? JSON.stringify(job.s)); if (job.past.length > 80) job.past.shift(); job.ahead = []; },
  step(job, from, to) { if (!from.length) return; to.push(JSON.stringify(job.s)); job.s = JSON.parse(from.pop()); job.def.back?.(job); ToolKit.redraw(); },
  btn: (o, ic, label, on = false, off = false) => `<button type="button" class="chip px-chip${on ? ' on' : ''}" data-tk="own" data-o="${o}"${on ? ' aria-pressed="true"' : ''}${off ? ' disabled' : ''}>${ic ? icon(ic) : ''}${esc(label)}</button>`,
  row: (label, inner) => `<div class="tk-row">${label ? `<span class="tk-label">${esc(label)}</span>` : ''}<div class="tk-chips">${inner}</div></div>`,
  handle(g, x, y, u, r = 8) { g.beginPath(); g.arc(x, y, r * u, 0, 7); g.fillStyle = '#fff'; g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 4; g.fill(); g.shadowBlur = 0; g.lineWidth = 2.6 * u; g.strokeStyle = '#0C9A7A'; g.stroke(); },
  INKS: [['#DC2626', 'Red'], ['#FACC15', 'Yellow'], ['#14B892', 'Green'], ['#2457C5', 'Blue'], ['#FFFFFF', 'White'], ['#111827', 'Black']]
};

/* =========================================================
   Crop, straighten, square up
   ========================================================= */
const PicCrop = {
  SHAPES: [['', 'Free'], ['same', 'As it is'], ['1:1', 'Square'], ['4:5', '4 : 5'], ['3:4', '3 : 4'], ['4:3', '4 : 3'], ['2:3', '2 : 3'], ['3:2', '3 : 2'], ['9:16', '9 : 16'], ['16:9', '16 : 9'], ['210:297', 'A4'], ['35:45', 'Passport'], ['own', 'My own']],
  ratio(v, w, h) { if (v.ratio === 'same') return w / h; if (v.ratio === 'own') return v.w > 0 && v.h > 0 ? v.w / v.h : 0; const [a, b] = String(v.ratio).split(':').map(Number); return a && b ? a / b : 0; },
  /** The picture turned, flipped and tilted, on a canvas of its own size times k. Tilting enlarges it a little, so no corner is empty. */
  base(f, s) { const side = s.turn % 180 !== 0; return side ? [f.h, f.w] : [f.w, f.h]; },
  put(g, src, f, s) { const [W, H] = this.base(f, s), side = s.turn % 180 !== 0, a = s.tilt * Math.PI / 180, k = a ? Math.abs(Math.cos(a)) + Math.abs(Math.sin(a)) * Math.max(W / H, H / W) : 1; g.save(); g.translate(W / 2, H / 2); g.rotate(a); g.scale(k, k); g.scale(s.fh ? -1 : 1, s.fv ? -1 : 1); g.rotate(s.turn * Math.PI / 180); const [w, h] = side ? [H, W] : [W, H]; g.drawImage(src, -w / 2, -h / 2, w, h); g.restore(); },
  fit(s, r, W, H) { if (!r) return; const k = r * H / W, b = s.sel, cx = b.x + b.w / 2, cy = b.y + b.h / 2; let w = Math.max(b.w, b.h * k), h = w / k; const z = Math.min(1, 1 / w, 1 / h); w *= z; h *= z; s.sel = { w, h, x: Math.max(0, Math.min(1 - w, cx - w / 2)), y: Math.max(0, Math.min(1 - h, cy - h / 2)) }; },
  /** Cut to its shape: round corners, or a circle. */
  mask(c, shape) { if (!shape) return c; const d = Pic.canvas(c.width, c.height), g = Pix.ctx(d); if (shape === 'circle') { g.beginPath(); g.ellipse(c.width / 2, c.height / 2, c.width / 2, c.height / 2, 0, 0, 7); } else Pix.round(g, 0, 0, c.width, c.height, Math.min(c.width, c.height) * .1); g.clip(); g.drawImage(c, 0, 0); return d; },
  cut(im, f, s) { const [W, H] = this.base(f, s), b = s.sel, w = Math.max(1, Math.round(b.w * W)), h = Math.max(1, Math.round(b.h * H)), k = Pix.room(w, h), c = Pic.canvas(w * k, h * k), g = Pix.ctx(c); g.scale(k, k); g.translate(-b.x * W, -b.y * H); this.put(g, im, f, s); return c; },
  OUT: [{ id: 'shape', type: 'pick', label: 'Corners', options: [['', 'Square'], ['round', 'Round'], ['circle', 'A circle']] }, { id: 'type', type: 'pick', label: 'Save as', options: Pix.TYPES }],
  own: [{ id: 'w', type: 'number', label: 'Width, in dots', min: 1, max: 12000, value: 600, when: v => v.ratio === 'own' }, { id: 'h', type: 'number', label: 'Height, in dots', min: 1, max: 12000, value: 800, when: v => v.ratio === 'own' }],
  async end(c, f, v) { if (v.ratio === 'own' && v.w > 0 && v.h > 0) c = Pix.size(c, v.w, v.h, true); return Pix.save(this.mask(c, v.shape), f, v.type, 'cropped'); }
};

ToolKit.add({
  'pic-crop': {
    title: 'Crop and straighten', sub: 'Keep the part you want, level it, or square up a photo of paper.', takes: 'image', one: true, each: true, sample: 0, go: 'Crop it', autoGo: 'Crop them',
    fields: job => {
      const s = job.s || {}, B = PicHand.btn; return [
        { id: 'way', type: 'pick', label: 'How', options: [['box', 'Drag a box'], ['page', 'Four corners']], hint: v => v.way === 'page' ? 'Drag each dot to a corner of the paper, card or sign. It comes out straight.' : '' },
        { id: 'ratio', type: 'pick', label: 'Shape', options: PicCrop.SHAPES, when: v => v.way !== 'page' }, ...PicCrop.own.map(f => ({ ...f, when: v => v.way !== 'page' && v.ratio === 'own' })),
        { type: 'html', when: v => v.way !== 'page', html: () => PicHand.row('', `${B('left', 'i-turn-l', 'Left')}${B('right', 'i-turn-r', 'Right')}${B('fh', 'i-flip', 'Flip', s.fh)}${B('level', 'i-autofix', 'Level it')}${B('trim', 'i-crop', 'Trim plain edges')}`) },
        { id: 'tilt', type: 'range', label: 'Tilt', min: -30, max: 30, step: .5, value: 0, say: n => `${n > 0 ? '+' : ''}${(+n).toFixed(1).replace('.0', '')}°`, when: v => v.way !== 'page' },
        { type: 'html', when: v => v.way === 'page', html: () => PicHand.row('', B('find', 'i-autofix', 'Find the corners')) }, ...PicCrop.OUT];
    },
    async own(job) {
      const f = job.files[0]; job.s ||= { turn: 0, tilt: 0, fh: false, fv: false, sel: { x: 0, y: 0, w: 1, h: 1 }, q: null };
      const box = () => { const [W, H] = PicCrop.base(f, job.s), b = job.s.sel; return [b.x * W, b.y * H, b.w * W, b.h * H, W, H]; }; let hold = null, was = '';
      await PicHand.open(job, { say: 'The picture. Drag the corners of the box to choose what stays', stage: { pad: 16,
        size: () => job.v.way === 'page' ? [f.w, f.h] : PicCrop.base(f, job.s),
        paint: (g, k, u) => {
          const src = k * f.w > job.small.width * 1.4 ? f.img : job.small;
          if (job.v.way === 'page') { const q = job.s.q.map(([x, y]) => [x * f.w, y * f.h]); g.drawImage(src, 0, 0, f.w, f.h); g.beginPath(); g.rect(-1e5, -1e5, 2e5, 2e5); q.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.closePath(); g.fillStyle = 'rgba(2,18,17,.55)'; g.fill('evenodd'); g.beginPath(); q.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.closePath(); g.lineWidth = 2 * u; g.strokeStyle = '#14B892'; g.stroke(); q.forEach(p => PicHand.handle(g, ...p, u, 10)); return; }
          const [x, y, w, h, W, H] = box(); g.save(); g.beginPath(); g.rect(0, 0, W, H); g.clip(); PicCrop.put(g, src, f, job.s); g.restore(); g.beginPath(); g.rect(0, 0, W, H); if (job.v.shape === 'circle') g.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 7); else g.rect(x, y, w, h); g.fillStyle = 'rgba(2,18,17,.58)'; g.fill('evenodd');
          g.lineWidth = u; g.strokeStyle = 'rgba(255,255,255,.42)'; g.beginPath(); for (let i = 1; i < 3; i++) { g.moveTo(x + w * i / 3, y); g.lineTo(x + w * i / 3, y + h); g.moveTo(x, y + h * i / 3); g.lineTo(x + w, y + h * i / 3); } g.stroke(); g.lineWidth = 2 * u; g.strokeStyle = '#14B892'; g.strokeRect(x, y, w, h); for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) PicHand.handle(g, x + a * w, y + b * h, u); PicStage.say(job.v.ratio === 'own' && job.v.w > 0 && job.v.h > 0 ? `${job.v.w} × ${job.v.h}` : `${Math.round(w)} × ${Math.round(h)}`);
        },
        down: p => {
          was = JSON.stringify(job.s); if (job.v.way === 'page') { let d = p.near * 1.6, i = -1; job.s.q.forEach(([x, y], j) => { const e = Math.hypot(x * f.w - p.x, y * f.h - p.y); if (e < d) { d = e; i = j; } }); hold = i < 0 ? null : { q: i }; return Boolean(hold); }
          const [x, y, w, h] = box(), n = p.near, on = (v, t) => Math.abs(v - t) < n, L = on(p.x, x), R = on(p.x, x + w), T = on(p.y, y), B = on(p.y, y + h), inX = p.x > x - n && p.x < x + w + n, inY = p.y > y - n && p.y < y + h + n; if (!inX || !inY) { hold = null; return false; }
          hold = { p, b: { ...job.s.sel }, l: L && !(R && p.x > x + w / 2), r: R, t: T && !(B && p.y > y + h / 2), bt: B }; if (hold.l) hold.r = false; if (hold.t) hold.bt = false; hold.all = !(hold.l || hold.r || hold.t || hold.bt); return true;
        },
        move: p => {
          if (!hold) return; if (hold.q !== undefined) { job.s.q[hold.q] = [Math.max(0, Math.min(1, p.x / f.w)), Math.max(0, Math.min(1, p.y / f.h))]; return; }
          const [, , , , W, H] = box(), dx = (p.x - hold.p.x) / W, dy = (p.y - hold.p.y) / H, b = hold.b, lim = (v, a, z) => Math.max(a, Math.min(z, v)), lo = .03; if (hold.all) { job.s.sel = { ...b, x: lim(b.x + dx, 0, 1 - b.w), y: lim(b.y + dy, 0, 1 - b.h) }; return; }
          let l = b.x, t = b.y, r = b.x + b.w, d = b.y + b.h; if (hold.l) l = lim(l + dx, 0, r - lo); if (hold.r) r = lim(r + dx, l + lo, 1); if (hold.t) t = lim(t + dy, 0, d - lo); if (hold.bt) d = lim(d + dy, t + lo, 1); const ra = PicCrop.ratio(job.v, f.w, f.h);
          if (ra) { const k = ra * H / W, rw = hold.l ? r : 1 - l, rh = hold.t ? d : 1 - t; let w = hold.l || hold.r ? (hold.t || hold.bt ? Math.max(r - l, (d - t) * k) : r - l) : (d - t) * k; w = Math.min(w, rw, rh * k); if (hold.l) l = r - w; else r = l + w; if (hold.t) t = d - w / k; else d = t + w / k; } job.s.sel = { x: l, y: t, w: r - l, h: d - t };
        },
        up: () => { if (hold && JSON.stringify(job.s) !== was) PicHand.keep(job, was); hold = null; }
      } });
      if (job.v.way === 'page') this.changed(job, 'way');
    },
    changed(job, k) {
      if (!job.s) return;
      const f = job.files[0]; if (k === 'way' && job.v.way === 'page' && !job.s.q) { job.s.q = Pix.paper(job.small); if (!job.s.q) { job.s.q = [[.1, .1], [.9, .1], [.9, .9], [.1, .9]]; toast('Drag the four dots to the corners'); } }
      if (k === 'ratio' && job.v.way !== 'page') { PicHand.keep(job); PicCrop.fit(job.s, PicCrop.ratio(job.v, f.w, f.h), ...PicCrop.base(f, job.s)); } if (k === 'way') PicStage.shape(); PicStage.buttons(); PicStage.draw();
    },
    back(job) { job.v.tilt = job.s.tilt; PicStage.shape(); },
    redo(job) { const f = job.files[0]; job.s.tilt = +job.v.tilt || 0; if (job.v.ratio === 'own') PicCrop.fit(job.s, PicCrop.ratio(job.v, f.w, f.h), ...PicCrop.base(f, job.s)); PicStage.draw(); },
    async act(job, o) {
      const s = job.s, f = job.files[0]; PicHand.keep(job);
      if (o === 'left' || o === 'right') { const b = s.sel; s.turn = (s.turn + (o === 'left' ? 270 : 90)) % 360; s.sel = o === 'right' ? { x: 1 - b.y - b.h, y: b.x, w: b.h, h: b.w } : { x: b.y, y: 1 - b.x - b.w, w: b.h, h: b.w }; if (s.fh) s.fh = false, s.fv = !s.fv; else if (s.fv) s.fv = false, s.fh = true; PicCrop.fit(s, job.v.ratio && PicCrop.ratio(job.v, f.w, f.h), ...PicCrop.base(f, s)); PicStage.shape(); }
      else if (o === 'fh') { s.fh = !s.fh; s.tilt = job.v.tilt = -s.tilt || 0; s.sel.x = 1 - s.sel.x - s.sel.w; }
      else if (o === 'level') { const t = PicLevel(PicCrop.cut(job.small, { w: job.small.width, h: job.small.height }, { ...s, tilt: 0, sel: { x: 0, y: 0, w: 1, h: 1 } })); if (t === null) { job.past.pop(); toast('No clear level line was found. Use Tilt.'); } else { s.tilt = job.v.tilt = Math.round(-t * 2) / 2; if (!s.tilt) toast('It is level already'); } }
      else if (o === 'trim') { const flat = PicCrop.cut(job.small, { w: job.small.width, h: job.small.height }, { ...s, sel: { x: 0, y: 0, w: 1, h: 1 } }), t = Pix.trim(flat); if (t) { s.sel = t; job.v.ratio = ''; } else { job.past.pop(); toast('There is no plain edge to trim'); } }
      else if (o === 'find') { const q = Pix.paper(job.small); if (q) s.q = q; else { job.past.pop(); toast('The corners are not clear enough. Drag the dots.'); } }
      ToolKit.redraw(); PicStage.buttons(); PicStage.draw();
    },
    autoFields: [{ id: 'how', type: 'pick', label: 'What to do', options: [['mid', 'Cut to a shape'], ['trim', 'Trim plain edges'], ['page', 'Find the paper'], ['level', 'Level it']], hint: v => ({ page: 'For photos of paper or cards. One where the corners are not clear is left out.', level: 'For pages and signs with lines of words.' })[v.how] || '' }, { id: 'ratio', type: 'pick', label: 'Shape', options: PicCrop.SHAPES.slice(2), when: v => v.how === 'mid' }, ...PicCrop.own.map(f => ({ ...f, when: v => v.how === 'mid' && v.ratio === 'own' })), { id: 'keep', type: 'pick', label: 'Keep', options: [['mid', 'The middle'], ['start', 'Top or left'], ['end', 'Bottom or right']], when: v => v.how === 'mid' }, ...PicCrop.OUT],
    async auto(f, v) {
      const im = await Pix.img(f), s = { turn: 0, tilt: 0, sel: { x: 0, y: 0, w: 1, h: 1 } }; if ('way' in v) { if (v.way === 'page') v = { ...v, how: 'page' }; else v = { how: 'mid', keep: 'mid', ...v }; }
      if (v.how === 'page') { const q = Pix.paper(im); if (!q) return { files: [], note: 'The corners of the paper were not clear.' }; return [await Pix.save(PicCrop.mask(Pix.warp(im, q), v.shape), f, v.type, 'cropped')]; }
      if (v.how === 'trim') { const t = Pix.trim(im); if (!t) return { files: [], note: 'There is no plain edge to trim.' }; s.sel = t; } else if (v.how === 'level') { const t = PicLevel(im); if (!t || Math.abs(t) < .4) return { files: [], note: 'It is level already, or has no clear line.' }; s.tilt = -t; } else { const r = PicCrop.ratio(v, f.w, f.h); PicCrop.fit(s, r, f.w, f.h); if (v.keep === 'start') s.sel.x = s.sel.y = 0; else if (v.keep === 'end') { s.sel.x = 1 - s.sel.w; s.sel.y = 1 - s.sel.h; } }
      return [await PicCrop.end(PicCrop.cut(im, f, s), f, { ...v, ratio: v.how === 'mid' ? v.ratio : '' })];
    },
    async run([f], v) { const job = ToolKit.job, im = await Pix.img(f); return [v.way === 'page' ? await Pix.save(PicCrop.mask(Pix.warp(im, job.s.q), v.shape), f, v.type, 'cropped') : await PicCrop.end(PicCrop.cut(im, f, job.s), f, v)]; }
  }
});
/** How far the lines of a picture lean, or null when there are none to go by. */
function PicLevel(src) { const k = Math.min(1, 1100 / Math.max(src.width, src.height)), c = Pic.canvas(src.width * k, src.height * k); Pix.ctx(c).drawImage(src, 0, 0, c.width, c.height); const t = Cleanup.analyse(c).skew; return t && t.confidence > .05 ? t.degrees : null; }

/* =========================================================
   Hide a part: black, blurred or in squares
   ========================================================= */
const PicHide = {
  LOOK: [['black', 'Black'], ['white', 'White'], ['squares', 'Squares'], ['blur', 'Blurred']],
  /** The dots under a mark are thrown away, not covered: what is left of them is far too coarse to bring back. */
  paint(g, src, m, style, W, H) {
    const x = Math.max(0, m.x), y = Math.max(0, m.y), w = Math.min(W, m.x + m.w) - x, h = Math.min(H, m.y + m.h) - y; if (w < 1 || h < 1) return; g.save(); g.beginPath(); if (m.round) g.ellipse(m.x + m.w / 2, m.y + m.h / 2, m.w / 2, m.h / 2, 0, 0, 7); else g.rect(x, y, w, h); g.clip();
    if (style === 'black' || style === 'white') { g.fillStyle = style === 'black' ? '#000' : '#fff'; g.fillRect(x, y, w, h); }
    else { const step = Math.max(Math.min(w, h) / 3.2, Math.max(W, H) / 90), nw = Math.max(2, Math.round(w / step)), nh = Math.max(2, Math.round(h / step)), kx = src.width / W, ky = src.height / H, part = Pic.canvas(Math.max(1, w * kx), Math.max(1, h * ky)); part.getContext('2d').drawImage(src, x * kx, y * ky, w * kx, h * ky, 0, 0, part.width, part.height); const c = Pix.size(part, nw, nh); g.imageSmoothingEnabled = style === 'blur'; if (style === 'blur') { const q = Pix.size(c, nw * 4, nh * 4); g.drawImage(q, x, y, w, h); } else g.drawImage(c, x, y, w, h); }
    g.restore();
  },
  /** The words of a picture, read once, as lines whose letters know where they are. */
  async read(f, tell) {
    if (f.lines) return f.lines; await tell?.('Reading the words. This can take half a minute.'); const im = await Pix.img(f), k = Math.min(3, Math.max(1, 1500 / Math.max(f.w, f.h)), 1) * Math.min(1, 2600 / Math.max(f.w, f.h)), z = Math.max(f.w, f.h) < 1500 ? Math.min(2.5, 1800 / Math.max(f.w, f.h)) : k, c = Pix.flat(Pix.size(im, f.w * z, f.h * z)), got = await OCR.recognize(c), rows = [];
    for (const w of got.words) { if (w.confidence < 15) continue; const b = w.bbox, y = (b.y0 + b.y1) / 2, h = b.y1 - b.y0, last = rows.at(-1), t = w.text; let r = last && Math.abs(last.y - y) < Math.max(h, last.h) * .5 && b.x0 > last.x1 - h ? last : null; if (!r) rows.push(r = { y, h, x1: 0, text: '', at: [] }); if (r.text) { r.text += ' '; r.at.push([r.x1 / z, b.y0 / z, b.x0 / z, b.y1 / z]); } for (let i = 0; i < t.length; i++) r.at.push([(b.x0 + (b.x1 - b.x0) * i / t.length) / z, b.y0 / z, (b.x0 + (b.x1 - b.x0) * (i + 1) / t.length) / z, b.y1 / z]); r.text += t; r.x1 = b.x1; r.h = Math.max(r.h, h); }
    return f.lines = rows;
  },
  /** Where private things are written. With `last`, an ID number keeps its last four digits. */
  places(lines, kinds, last, word = '') {
    const page = { lines }, out = []; for (const k of kinds) { const [, re, ok] = PdfCut.KINDS[k]; for (const h of PdfCut.hits(page, re(), ok)) out.push({ ...h, k }); } if (word.trim()) for (const w of word.split(',').map(t => t.trim()).filter(Boolean)) for (const h of PdfCut.hits(page, PdfCut.words(w))) out.push({ ...h, k: 'word' });
    return out.flatMap(h => h.boxes.map(([x, y, w, hh]) => { if (last && h.k === 'ids' && /^\d{4}[ -]?\d{4}[ -]?\d{4}$/.test(h.text)) w *= .655; const p = hh * .16; return { x: x - p, y: y - p, w: w + 2 * p, h: hh + 2 * p, k: h.k }; }));
  },
  kinds: v => Object.keys(PdfCut.KINDS).filter(k => v[`k_${k}`]),
  FIND: value => [...Object.entries(PdfCut.KINDS).map(([k, [name]]) => ({ id: `k_${k}`, type: 'switch', label: name, value: value && /ids|phones|money|emails/.test(k) })), { id: 'last', type: 'switch', label: 'Leave the last 4 digits of an Aadhaar number', value: true, when: v => v.k_ids }, { id: 'word', type: 'text', label: 'Words to hide', placeholder: 'A name, an address', hint: 'Put a comma between them.' }]
};
ToolKit.add({
  'pic-hide': {
    title: 'Hide a part', sub: 'Black out or blur a number, a face or a name, for good.', takes: 'image', one: true, each: true, sample: 0, go: 'Hide them', autoGo: 'Find and hide',
    fields: job => {
      const s = job.s || { list: [] }, on = s.list?.[job.on], B = PicHand.btn; return [
        { type: 'html', html: () => PicHand.row('', `${on ? B('del', 'i-trash', 'Remove this one') : ''}${s.list.length && !on ? B('none', 'i-trash', 'Remove all') : ''}`).replace(/<div class="tk-row"><div class="tk-chips"><\/div><\/div>/, '<p class="tk-hint tk-note">Drag over what should be hidden. Two fingers move and enlarge the picture.</p>') },
        { id: 'style', type: 'pick', label: 'Hide it with', options: PicHide.LOOK, hint: v => /blur|squares/.test(v.style) ? 'For numbers and names, black is the safest.' : '' }, { id: 'round', type: 'switch', label: 'Round, for a face' },
        { type: 'html', html: j => `<div class="tk-row"><span class="tk-label">Find private things</span>${j.reading ? `<p class="tk-hint" role="status">${esc(j.reading)}</p>` : `<div class="tk-chips">${Object.entries(PdfCut.KINDS).map(([k, [name]]) => PicHand.btn(`k_${k}`, '', name, s.found?.includes(k))).join('')}</div><p class="tk-hint">It reads English letters and numbers, and can miss some. Look before you send it.</p>`}</div>` },
        { id: 'last', type: 'switch', label: 'Leave the last 4 digits of an Aadhaar number', value: true, when: () => s.found?.includes('ids') }, { id: 'type', type: 'pick', label: 'Save as', options: Pix.TYPES }];
    },
    async own(job) {
      const f = job.files[0]; job.s ||= { list: [], found: [] }; job.on = -1; let hold = null, was = '';
      await PicHand.open(job, { say: 'The picture. Drag over what should be hidden', stage: { pad: 12,
        paint: (g, k, u) => { g.drawImage(k * f.w > job.small.width * 1.4 ? f.img : job.small, 0, 0, f.w, f.h); job.s.list.forEach((m, i) => { PicHide.paint(g, job.small, m, m.style, f.w, f.h); if (i === job.on) { g.lineWidth = 2.2 * u; g.strokeStyle = '#14B892'; g.strokeRect(m.x, m.y, m.w, m.h); PicHand.handle(g, m.x + m.w, m.y + m.h, u); } }); PicStage.say(job.s.list.length ? Pix.s(job.s.list.length, 'place') : 'Nothing hidden yet'); },
        down: p => { was = JSON.stringify(job.s); const m = job.s.list[job.on]; if (m && Math.hypot(p.x - m.x - m.w, p.y - m.y - m.h) < p.near * 1.2) { hold = { size: m, p }; return true; } let i = job.s.list.findLastIndex(m => p.x > m.x - p.near / 4 && p.x < m.x + m.w + p.near / 4 && p.y > m.y - p.near / 4 && p.y < m.y + m.h + p.near / 4); if (i >= 0) { const b = job.s.list[i]; hold = { m: b, i, dx: p.x - b.x, dy: p.y - b.y }; } else hold = { p }; return true; },
        move: (p, far) => { if (!far || !hold) return; if (hold.size) { hold.size.w = Math.max(p.near / 3, p.x - hold.size.x); hold.size.h = Math.max(p.near / 3, p.y - hold.size.y); } else if (hold.m) { hold.m.x = p.x - hold.dx; hold.m.y = p.y - hold.dy; job.on = hold.i; } else { if (!hold.fresh) { hold.fresh = { style: job.v.style, round: job.v.round }; job.s.list.push(hold.fresh); job.on = -1; } Object.assign(hold.fresh, { x: Math.min(p.x, hold.p.x), y: Math.min(p.y, hold.p.y), w: Math.abs(p.x - hold.p.x), h: Math.abs(p.y - hold.p.y) }); } },
        up: (p, far) => { if (hold?.fresh && (hold.fresh.w < p.near / 4 || hold.fresh.h < p.near / 4)) { job.s.list.pop(); hold = null; return; } if (far && JSON.stringify(job.s) !== was) PicHand.keep(job, was); if (hold?.fresh) job.on = job.s.list.length - 1; else if (!far) job.on = hold?.m ? hold.i : -1; hold = null; const m = job.s.list[job.on]; if (m) { job.v.style = m.style; job.v.round = Boolean(m.round); } ToolKit.redraw(); },
        stop: () => { if (hold?.fresh) job.s.list.pop(); hold = null; }
      } });
    },
    back(job) { job.on = -1; }, redo() { PicStage.draw(); },
    changed(job, k) { if (!job.s) return; const m = job.s.list[job.on]; if (k === 'style' || k === 'round') { PicHand.keep(job); if (m) { m.style = job.v.style; m.round = job.v.round; } else for (const x of job.s.list) if (k === 'style') x.style = job.v.style; } if (k === 'last') this.find(job); PicStage.buttons(); PicStage.draw(); },
    find(job) { const f = job.files[0]; job.s.list = job.s.list.filter(m => !m.k); job.on = -1; for (const m of PicHide.places(f.lines || [], job.s.found, job.v.last)) job.s.list.push({ ...m, style: job.v.style }); },
    async act(job, o) {
      if (o === 'del') { PicHand.keep(job); job.s.list.splice(job.on, 1); job.on = -1; } else if (o === 'none') { PicHand.keep(job); job.s.list = []; job.s.found = []; job.on = -1; }
      else if (o.startsWith('k_')) {
        const k = o.slice(2), f = job.files[0]; if (!f.lines) { job.reading = 'Reading the words. This can take half a minute.'; ToolKit.redraw(); try { await PicHide.read(f); } catch (err) { console.warn(err); toast('The words could not be read. Please try again.'); } job.reading = ''; if (ToolKit.job !== job || !$('#px-c')) return; if (!f.lines) return ToolKit.redraw(); if (!f.lines.length) toast('No words could be read. Drag over what should go.'); }
        PicHand.keep(job); const had = job.s.found.includes(k); job.s.found = had ? job.s.found.filter(x => x !== k) : [...job.s.found, k]; const n = job.s.list.length; this.find(job); if (!had && f.lines.length && job.s.list.length === n) toast(`No ${PdfCut.KINDS[k][0].toLowerCase()} found. Look yourself too.`);
      }
      ToolKit.redraw(); PicStage.buttons(); PicStage.draw();
    },
    autoFields: () => [...PicHide.FIND(true), { id: 'style', type: 'pick', label: 'Hide it with', options: PicHide.LOOK }, { type: 'note', label: 'Each picture is read on this phone, which takes a while. It reads English letters and numbers and can miss some, so look through the result.' }, { id: 'type', type: 'pick', label: 'Save as', options: Pix.TYPES }],
    async auto(f, v, { say }) { const im = await Pix.img(f), at = PicHide.places(await PicHide.read(f, say), PicHide.kinds(v), v.last, v.word || ''); if (!at.length) return { files: [], note: 'Nothing to hide was found.' }; return { files: [await this.out(im, f, at.map(m => ({ ...m, style: v.style })), v.type)], note: `${Pix.s(at.length, 'place')} hidden.` }; },
    async out(im, f, list, type) { const k = Pix.room(f.w, f.h), c = Pic.canvas(f.w * k, f.h * k), g = Pix.ctx(c); g.scale(k, k); g.drawImage(im, 0, 0, f.w, f.h); for (const m of list) PicHide.paint(g, im, m, m.style, f.w, f.h); return Pix.save(c, f, type, 'hidden'); },
    async run([f], v) { const list = ToolKit.job.s.list; if (!list.length) return { files: [], note: 'Nothing was marked. Drag over what should be hidden.' }; return { files: [await this.out(await Pix.img(f), f, list, v.type)], note: `${Pix.s(list.length, 'place')} hidden for good. Where and when the photo was taken is not in this copy either.` }; }
  }
});

/* =========================================================
   Draw and write on a picture
   ========================================================= */
const PicMark = {
  TOOLS: [['pen', 'i-pencil', 'Pen'], ['mark', 'i-ink', 'Marker'], ['arrow', 'i-up', 'Arrow'], ['line', 'i-minus', 'Line'], ['box', 'i-square', 'Box'], ['oval', 'i-dot', 'Circle'], ['text', 'i-type', 'Words'], ['num', 'i-numbers', 'Numbers'], ['tick', 'i-check', 'Tick'], ['cross', 'i-close', 'Cross'], ['hand', 'i-grip', 'Move']],
  FACE: '"Manrope","Noto Sans Devanagari","Noto Sans Telugu","Nirmala UI",sans-serif',
  font(m) { return `700 ${m.s}px ${m.f && DocHtml.FONTS[m.f] ? DocHtml.FONTS[m.f].css : this.FACE}`; },
  dark: ink => parseInt(ink.slice(1, 3), 16) * .3 + parseInt(ink.slice(3, 5), 16) * .59 + parseInt(ink.slice(5), 16) * .11 < 140,
  one(g, m) {
    g.save(); g.strokeStyle = g.fillStyle = m.ink; g.lineWidth = m.s; g.lineCap = g.lineJoin = 'round';
    if (m.t === 'pen' || m.t === 'mark') { const p = m.p; if (m.t === 'mark') { g.globalAlpha = .42; g.globalCompositeOperation = 'multiply'; g.lineWidth = m.s * 4; g.lineCap = 'butt'; } g.beginPath(); g.moveTo(p[0], p[1]); if (p.length < 4) g.lineTo(p[0] + .1, p[1]); for (let i = 2; i + 3 < p.length; i += 2) g.quadraticCurveTo(p[i], p[i + 1], (p[i] + p[i + 2]) / 2, (p[i + 1] + p[i + 3]) / 2); if (p.length >= 4) g.lineTo(p.at(-2), p.at(-1)); g.stroke(); }
    else if (m.t === 'line' || m.t === 'arrow') { const [x, y, a, b] = m.p, d = Math.atan2(b - y, a - x), L = Math.min(m.s * 5, Math.hypot(a - x, b - y) * .6); g.beginPath(); g.moveTo(x, y); if (m.t === 'line') g.lineTo(a, b); else g.lineTo(a - Math.cos(d) * L * .7, b - Math.sin(d) * L * .7); g.stroke(); if (m.t === 'arrow') { g.lineWidth = m.s * .4; g.beginPath(); g.moveTo(a, b); for (const s of [1, -1]) g.lineTo(a - Math.cos(d + s * .46) * L, b - Math.sin(d + s * .46) * L); g.closePath(); g.fill(); g.stroke(); } }
    else if (m.t === 'box' || m.t === 'oval') { const [x, y, a, b] = m.p, X = Math.min(x, a), Y = Math.min(y, b), w = Math.abs(a - x), h = Math.abs(b - y); g.beginPath(); if (m.t === 'box') Pix.round(g, X, Y, w, h, m.s); else g.ellipse(X + w / 2, Y + h / 2, w / 2, h / 2, 0, 0, 7); g.stroke(); }
    else if (m.t === 'text') { g.font = this.font(m); g.textBaseline = 'middle'; const L = m.w.split('\n'), H = m.s * 1.28, W = Math.max(...L.map(t => g.measureText(t).width)); if (m.b) { g.fillStyle = m.ink; Pix.round(g, m.p[0] - m.s * .4, m.p[1] - m.s * .22, W + m.s * .8, H * L.length + m.s * .44, m.s * .3); g.fill(); g.fillStyle = this.dark(m.ink) ? '#fff' : '#111827'; } else { g.strokeStyle = this.dark(m.ink) ? '#fff' : 'rgba(0,0,0,.75)'; g.lineWidth = m.s * .16; } L.forEach((t, i) => { const y = m.p[1] + H * (i + .5); if (!m.b) g.strokeText(t, m.p[0], y); g.fillText(t, m.p[0], y); }); }
    else { const [x, y] = m.p, R = m.s; if (m.t === 'num') { g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.lineWidth = R * .14; g.strokeStyle = this.dark(m.ink) ? '#fff' : '#111827'; g.stroke(); g.fillStyle = g.strokeStyle; g.font = `700 ${R * (m.n > 9 ? .95 : 1.2)}px ${this.FACE}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(m.n, x, y + R * .06); } else { g.lineWidth = R * .34; g.beginPath(); if (m.t === 'tick') { g.moveTo(x - R * .75, y + R * .05); g.lineTo(x - R * .2, y + R * .6); g.lineTo(x + R * .85, y - R * .65); } else { g.moveTo(x - R * .6, y - R * .6); g.lineTo(x + R * .6, y + R * .6); g.moveTo(x + R * .6, y - R * .6); g.lineTo(x - R * .6, y + R * .6); } g.stroke(); } }
    g.restore();
  },
  box(g, m) { if (m.t === 'text') { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.font = this.font(m); const L = m.w.split('\n'), w = Math.max(...L.map(t => g.measureText(t).width)); g.restore(); return [m.p[0] - m.s * .4, m.p[1] - m.s * .2, w + m.s * .8, m.s * 1.28 * L.length + m.s * .4]; } if (m.p.length === 2) return [m.p[0] - m.s, m.p[1] - m.s, m.s * 2, m.s * 2]; const X = m.p.filter((_, i) => !(i % 2)), Y = m.p.filter((_, i) => i % 2), a = Math.min(...X), b = Math.min(...Y); return [a - m.s, b - m.s, Math.max(...X) - a + 2 * m.s, Math.max(...Y) - b + 2 * m.s]; },
  hit(g, list, p) { return list.findLastIndex(m => { const [x, y, w, h] = this.box(g, m), n = p.near / 2; if (!(p.x > x - n && p.x < x + w + n && p.y > y - n && p.y < y + h + n)) return false; if (m.p.length < 4 || m.t === 'text') return true; if (m.t === 'box' || m.t === 'oval') { const i = Math.max(n, m.s * 2); return p.x < x + i || p.x > x + w - i || p.y < y + i || p.y > y + h - i || Math.min(w, h) < i * 4; } for (let i = 0; i + 3 < m.p.length; i += 2) { const [a, b, c, d] = m.p.slice(i, i + 4), l = (c - a) ** 2 + (d - b) ** 2 || 1, t = Math.max(0, Math.min(1, ((p.x - a) * (c - a) + (p.y - b) * (d - b)) / l)); if (Math.hypot(p.x - a - t * (c - a), p.y - b - t * (d - b)) < Math.max(n, m.s * 2)) return true; } return false; }); }
};
ToolKit.add({
  'pic-mark': {
    title: 'Draw and write on it', sub: 'Arrows, circles, numbers and words, to point something out.', takes: 'image', one: true, sample: 0, go: 'Keep the drawing',
    fields: job => {
      const s = job.s, on = s?.list[job.on], B = PicHand.btn; return [
        { type: 'html', html: () => `<div class="tk-row"><div class="px-tools" role="group" aria-label="What to draw">${PicMark.TOOLS.map(([k, ic, l]) => `<button type="button" class="${job.v.tool === k ? 'on' : ''}" data-tk="own" data-o="t_${k}" aria-pressed="${job.v.tool === k}">${icon(ic)}<span>${l}</span></button>`).join('')}</div></div>` },
        ...(on ? [{ type: 'html', html: () => PicHand.row('', `${on.t === 'text' ? B('words', 'i-type', 'Change the words') : ''}${B('front', 'i-up', 'To the front')}${B('del', 'i-trash', 'Remove')}`) }] : []),
        { id: 'ink', type: 'colour', label: 'Colour', any: true, options: PicHand.INKS }, { id: 'thick', type: 'range', label: 'Size', min: 1, max: 20, value: 6, say: n => String(n) }, { id: 'back', type: 'switch', label: 'Words on a coloured strip', when: v => v.tool === 'text' || on?.t === 'text' }, { id: 'type', type: 'pick', label: 'Save as', options: Pix.TYPES }];
    },
    thick(job, t) { const f = job.files[0], u = Math.max(f.w, f.h) / 1000 * job.v.thick; return t === 'text' ? u * 6 : /num|tick|cross/.test(t) ? u * 4 : u; },
    async own(job) {
      const f = job.files[0]; job.s ||= { list: [] }; job.on = -1; job.v.tool ||= 'arrow'; let hold = null, was = '';
      await PicHand.open(job, { say: 'The picture. Drag to draw on it', stage: { pad: 12,
        paint: (g, k, u) => { job.g = g; g.drawImage(k * f.w > job.small.width * 1.4 ? f.img : job.small, 0, 0, f.w, f.h); for (const m of job.s.list) PicMark.one(g, m); const m = job.s.list[job.on]; if (m) { const [x, y, w, h] = PicMark.box(g, m); g.lineWidth = 2 * u; g.setLineDash([6 * u, 5 * u]); g.strokeStyle = '#14B892'; g.strokeRect(x, y, w, h); g.setLineDash([]); PicHand.handle(g, x + w, y + h, u); } },
        down: p => {
          was = JSON.stringify(job.s); const L = job.s.list, m = L[job.on]; if (m) { const [x, y, w, h] = PicMark.box(job.g, m); if (Math.hypot(p.x - x - w, p.y - y - h) < p.near * 1.2) { hold = { grow: m, w, h, x, y, o: [...m.p], s: m.s }; return true; } }
          const i = PicMark.hit(job.g, L, p); if (job.v.tool === 'hand' || (job.on >= 0 && i === job.on)) { if (i < 0) { job.on = -1; ToolKit.redraw(); return false; } job.on = i; hold = { m: L[i], p, o: [...L[i].p] }; return true; } job.on = -1;
          const t = job.v.tool; if (/text|num|tick|cross/.test(t)) { hold = { put: t }; return true; } hold = { m: { t, ink: job.v.ink, s: this.thick(job, t), p: t === 'pen' || t === 'mark' ? [p.x, p.y] : [p.x, p.y, p.x, p.y] }, fresh: true }; return true;
        },
        move: (p, far) => {
          if (!hold || !far) return; if (hold.grow) { const m = hold.grow, k = Math.max(.1, Math.max((p.x - hold.x) / hold.w, (p.y - hold.y) / hold.h)); if (m.t === 'text' || m.p.length === 2) { m.s = hold.s * k; if (m.p.length === 2 && m.t !== 'text') m.p = [hold.x + m.s, hold.y + m.s]; } else m.p = hold.o.map((v, i) => i % 2 ? hold.y + (v - hold.y) * (p.y - hold.y) / hold.h : hold.x + (v - hold.x) * (p.x - hold.x) / hold.w); return; }
          if (hold.fresh) { if (!hold.in) { hold.in = true; job.s.list.push(hold.m); } if (hold.m.t === 'pen' || hold.m.t === 'mark') { if (Math.hypot(p.x - hold.m.p.at(-2), p.y - hold.m.p.at(-1)) > p.near / 14) hold.m.p.push(+p.x.toFixed(1), +p.y.toFixed(1)); } else { hold.m.p[2] = p.x; hold.m.p[3] = p.y; } } else if (hold.m) hold.m.p = hold.o.map((v, i) => v + (i % 2 ? p.y - hold.p.y : p.x - hold.p.x));
        },
        up: (p, far) => { const h = hold; hold = null; if (h?.put && !far) return void this.put(job, h.put, p); if (far && JSON.stringify(job.s) !== was) { PicHand.keep(job, was); if (h?.fresh && !/pen|mark/.test(h.m.t)) job.on = job.s.list.length - 1; } if (h?.m && !h.fresh) { job.v.ink = h.m.ink; } ToolKit.redraw(); },
        stop: () => { if (hold?.in) job.s.list.pop(); hold = null; }
      } });
    },
    async put(job, t, p, at = -1) {
      const m = { t, ink: job.v.ink, s: this.thick(job, t), p: [p.x, p.y] }; if (t === 'text') { const w = await this.ask(''); if (!w) return this.again(job); m.w = w; m.b = Boolean(job.v.back); m.p[1] -= m.s * .6; } if (t === 'num') m.n = Math.max(0, ...job.s.list.map(x => x.n || 0)) + 1; PicHand.keep(job); job.s.list.push(m); job.on = t === 'text' ? job.s.list.length - 1 : -1; return this.again(job, t === 'text');
    },
    ask: w => Dialog.ask({ title: 'The words', value: w, placeholder: 'Type here', ok: 'Put them on' }).then(t => t?.trim() || ''),
    /** A question closes the sheet, so it is built again as it was. */
    async again(job) { ToolKit.job = job; if (!$('#px-c')) { const on = job.on; await this.own(job); job.on = on; } ToolKit.redraw(); PicStage.buttons(); PicStage.draw(); },
    back(job) { job.on = -1; }, redo(job) { const m = job.s.list[job.on]; if (m) { m.s = this.thick(job, m.t); m.ink = job.v.ink; } PicStage.draw(); },
    changed(job, k) { if (!job.s) return; const m = job.s.list[job.on]; if (m) { PicHand.keep(job); if (k === 'ink') m.ink = job.v.ink; if (k === 'back') m.b = job.v.back; } PicStage.buttons(); PicStage.draw(); },
    async act(job, o) {
      const L = job.s.list, m = L[job.on]; if (o.startsWith('t_')) { job.v.tool = o.slice(2); if (job.v.tool !== 'hand') job.on = -1; } else if (o === 'del') { PicHand.keep(job); L.splice(job.on, 1); job.on = -1; } else if (o === 'front') { PicHand.keep(job); L.push(...L.splice(job.on, 1)); job.on = L.length - 1; } else if (o === 'words') { const w = await this.ask(m.w); if (w) { PicHand.keep(job); m.w = w; } return this.again(job); }
      ToolKit.redraw(); PicStage.buttons(); PicStage.draw();
    },
    async run([f], v) { const L = ToolKit.job.s.list; if (!L.length) return { files: [], note: 'Nothing was drawn yet.' }; const im = await Pix.img(f), k = Pix.room(f.w, f.h), c = Pic.canvas(f.w * k, f.h * k), g = Pix.ctx(c); g.scale(k, k); g.drawImage(im, 0, 0, f.w, f.h); for (const m of L) PicMark.one(g, m); return [await Pix.save(c, f, v.type, 'marked')]; }
  }
});

/* =========================================================
   Take the background away
   ========================================================= */
const PicCut = {
  BACK: [['', 'Nothing, see-through'], ['ink', 'A colour'], ['blur', 'The same, blurred'], ['pic', 'Another picture']],
  FIELDS: [{ id: 'back', type: 'pick', label: 'Put behind', options: [['', 'Nothing'], ['ink', 'A colour'], ['blur', 'The same, blurred'], ['pic', 'Another picture']] }, { id: 'ink', type: 'colour', label: 'Colour', any: true, options: [['#FFFFFF', 'White'], ['#D6E8FF', 'Light blue'], ['#E9EDEC', 'Grey'], ['#1D4ED8', 'Blue'], ['#C81E1E', 'Red'], ['#111827', 'Black']], when: v => v.back === 'ink' }, { id: 'scene', type: 'file', label: 'The picture behind', when: v => v.back === 'pic' }, { id: 'soft', type: 'range', label: 'Soften the edge', min: 0, max: 10, value: 1, say: n => n ? String(n) : 'No' }, { id: 'shade', type: 'switch', label: 'A soft shadow under it' }, { id: 'close', type: 'switch', label: 'Cut away the empty space round it' }],
  /** The mask with what was rubbed by hand on it. Strokes are in shares of the picture. */
  rub(mask, list) { const c = Pic.canvas(mask.width, mask.height), g = c.getContext('2d'); g.drawImage(mask, 0, 0); for (const s of list) { g.globalCompositeOperation = s.add ? 'source-over' : 'destination-out'; g.lineCap = g.lineJoin = 'round'; g.lineWidth = s.r * 2 * c.width; g.strokeStyle = '#000'; g.beginPath(); for (let i = 0; i < s.p.length; i += 2) g[i ? 'lineTo' : 'moveTo'](s.p[i] * c.width, s.p[i + 1] * c.height); if (s.p.length === 2) g.lineTo(s.p[0] * c.width + .1, s.p[1] * c.height); g.stroke(); } return c; },
  async done(im, mask, v) {
    const W = im.width, H = im.height, k = Pix.room(W, H), m = v.soft > 1 ? Pix.soften(mask, v.soft * Math.max(mask.width, mask.height) / 700) : mask, src = k < 1 ? Pix.size(im, W * k, H * k) : im, cut = Pic.cut(src, m); let x = 0, y = 0, w = cut.width, h = cut.height, c = cut;
    if (v.close) { const s = Pix.size(cut, Math.min(500, w), Math.min(500, w) * h / w), d = s.getContext('2d').getImageData(0, 0, s.width, s.height).data; let a = s.width, b = s.height, e = -1, f = -1; for (let j = 0; j < s.height; j++) for (let i = 0; i < s.width; i++) if (d[(j * s.width + i) * 4 + 3] > 40) { a = Math.min(a, i); e = Math.max(e, i); b = Math.min(b, j); f = Math.max(f, j); } if (e >= 0) { const z = w / s.width, p = Math.max(w, h) * .02; x = Math.max(0, a * z - p); y = Math.max(0, b * z - p); w = Math.min(cut.width, (e + 1) * z + p) - x; h = Math.min(cut.height, (f + 1) * z + p) - y; } }
    if (!v.back && !v.shade && !v.close) return c; c = Pic.canvas(w, h); const g = Pix.ctx(c);
    if (v.back === 'ink') { g.fillStyle = v.ink; g.fillRect(0, 0, w, h); } else if (v.back === 'blur') g.drawImage(Pix.soften(src, Math.max(W, H) * k / 45), -x, -y); else if (v.back === 'pic' && v.scene?.bytes) { const b = await createImageBitmap(new Blob([v.scene.bytes])), z = Math.max(w / b.width, h / b.height); g.drawImage(b, (w - b.width * z) / 2, (h - b.height * z) / 2, b.width * z, b.height * z); }
    if (v.shade) { g.shadowColor = 'rgba(0,0,0,.42)'; g.shadowBlur = Math.max(w, h) * .03; g.shadowOffsetY = Math.max(w, h) * .014; } g.drawImage(cut, -x, -y); return c;
  }
};
ToolKit.add({
  'img-bg': {
    title: 'Remove background', sub: 'Takes away a plain wall, a table or paper. Rub away or bring back the rest by hand.', takes: 'image', one: true, each: true, sample: 0, go: 'Make the picture', autoGo: 'Remove them',
    fields: job => [{ id: 'tool', type: 'pick', label: 'Your finger', options: [['tap', 'Takes away what you tap'], ['off', 'Rubs away'], ['add', 'Brings back']] }, { id: 'brush', type: 'range', label: 'Brush', min: 1, max: 30, value: 8, say: n => String(n), when: v => v.tool !== 'tap' }, { id: 'power', type: 'range', label: 'How much goes', min: 5, max: 100, value: 35, say: n => String(n), when: v => v.tool === 'tap' }, { type: 'html', html: () => PicHand.row('', `${PicHand.btn('peek', 'i-image', 'See what went', job.peek)}${PicHand.btn('whole', 'i-undo', 'Start again')}`) }, ...PicCut.FIELDS],
    async mask(job) { const key = JSON.stringify([job.s.taps, job.s.power]); if (job.key !== key) { job.key = key; job.flat = Pic.mask(job.small, { taps: job.s.taps, power: job.s.power }); } job.live = PicCut.rub(job.flat, job.s.rub); job.look = Pic.cut(job.small, job.live); },
    async own(job) {
      const f = job.files[0]; job.s ||= { taps: [], power: 35, rub: [] }; let hold = null, was = ''; const box = () => [f.w, f.h];
      await PicHand.open(job, { say: 'The picture. Tap a background that is still there', stage: {
        see: true, size: box, paint: (g, k, u) => { if (job.peek) { g.globalAlpha = .32; g.drawImage(job.small, 0, 0, f.w, f.h); g.globalAlpha = 1; } else if (job.v.back === 'ink') { g.fillStyle = job.v.ink; g.fillRect(0, 0, f.w, f.h); } if (job.look) g.drawImage(job.look, 0, 0, f.w, f.h); if (hold?.at) { g.beginPath(); g.arc(hold.at.x, hold.at.y, hold.s.r * f.w, 0, 7); g.lineWidth = 2 * u; g.strokeStyle = job.v.tool === 'add' ? '#14B892' : '#DC2626'; g.stroke(); } },
        down: p => { was = JSON.stringify(job.s); if (job.v.tool === 'tap') { hold = {}; return !(PicStage.now.z > 1); } hold = { at: p, s: { add: job.v.tool === 'add', r: job.v.brush / 200 / Math.sqrt(PicStage.now.z), p: [p.x / f.w, p.y / f.h] } }; job.s.rub.push(hold.s); this.touch(job, hold.s); return true; },
        move: p => { if (!hold?.s) return; hold.at = p; const a = hold.s.p; if (Math.hypot(p.x / f.w - a.at(-2), p.y / f.h - a.at(-1)) < hold.s.r / 6) return; a.push(+(p.x / f.w).toFixed(4), +(p.y / f.h).toFixed(4)); this.touch(job, hold.s); },
        up: () => { if (hold?.s) PicHand.keep(job, was); hold = null; }, stop: () => { if (hold?.s) { job.s.rub.pop(); this.mask(job); } hold = null; },
        tap: async p => { if (job.v.tool !== 'tap' || p.x < 0 || p.y < 0 || p.x > f.w || p.y > f.h) return; PicHand.keep(job); job.s.taps.push({ x: +(p.x / f.w).toFixed(4), y: +(p.y / f.h).toFixed(4) }); await this.mask(job); PicStage.buttons(); PicStage.draw(); }
      } });
      await new Promise(r => setTimeout(r, 30)); await this.mask(job); PicStage.draw(); const left = job.flat.left; if (!job.told) { job.told = true; if (left > .97) toast('No plain background was found at the edges. Tap it in the picture.'); else if (left < .002 || (left < .04 && job.flat.odd > .06)) toast('Nearly everything went. Lower “How much goes”.'); }
    },
    /** Only the last bit of a stroke is drawn, so it keeps up with the finger. */
    touch(job, s) { const m = PicCut.rub(job.live, [{ ...s, p: s.p.slice(-4) }]); job.live = m; job.look = Pic.cut(job.small, m); },
    back(job) { job.v.power = job.s.power; this.mask(job); },
    redo(job) { if (job.s.power !== job.v.power) { clearTimeout(job.wait); job.wait = setTimeout(async () => { PicHand.keep(job); job.s.power = job.v.power; await this.mask(job); PicStage.buttons(); PicStage.draw(); }, 140); } PicStage.draw(); },
    changed() { PicStage.draw(); },
    async act(job, o) { if (o === 'peek') job.peek = !job.peek; if (o === 'whole') { PicHand.keep(job); job.s = { taps: [], power: job.v.power = 35, rub: [] }; await this.mask(job); } ToolKit.redraw(); PicStage.buttons(); PicStage.draw(); },
    autoFields: [{ id: 'power', type: 'range', label: 'How much goes', min: 5, max: 100, value: 35, say: n => String(n) }, ...PicCut.FIELDS, { type: 'note', label: 'Works when what is behind is one plain colour, such as a wall or paper.' }],
    async auto(f, v) { const im = await Pix.img(f), m = Pic.mask(im, { power: v.power }); if (m.left > .985) return { files: [], note: 'No plain background was found.' }; if (m.left < .01) return { files: [], note: 'Everything would have gone, so it was left alone.' }; return [await Pix.save(await PicCut.done(im, m, v), f, v.back ? '' : 'png', 'cut out')]; },
    async run([f], v) { const job = ToolKit.job; if (!job.live) await this.mask(job); return [await Pix.save(await PicCut.done(await Pix.img(f), job.live, v), f, v.back ? '' : 'png', 'cut out')]; }
  }
});

/* =========================================================
   The colours of a picture
   ========================================================= */
ToolKit.add({
  'pic-colours': {
    title: 'Colours of a picture', sub: 'Tap a place to get its colour, or see the main ones.', takes: 'image', one: true, sample: 0, go: 'Save them as a picture',
    fields: job => [{ type: 'html', html: () => { const s = job.s, row = (l, i, mine) => { const [r, g, b] = l; const h = Pix.hex(l); return `<button type="button" class="px-colour" data-tk="own" data-o="copy" data-h="${h}"><i style="background:${h}"></i><span><b>${h}</b><small>${r}, ${g}, ${b}</small></span>${icon('i-copy')}</button>`; }; return s ? `${s.mine.length ? `<p class="tk-or">Picked by you</p><div class="px-colours">${s.mine.map(row).join('')}</div>` : ''}<p class="tk-or">The main colours</p><div class="px-colours">${s.main.map(row).join('')}</div><p class="tk-hint">Tap a colour to copy its code.</p>` : ''; } }, { id: 'n', type: 'range', label: 'How many main colours', min: 3, max: 16, value: 6, say: n => String(n) }],
    main(job) {
      const s = Pix.size(job.small, Math.min(300, job.small.width), Math.max(1, Math.min(300, job.small.width) * job.small.height / job.small.width)), d = s.getContext('2d').getImageData(0, 0, s.width, s.height).data, all = Pix.palette([d], Math.max(24, job.v.n * 3)), out = [];
      // Close shades of one colour count as one, so a small bright thing is not left out.
      for (const c of all.map(c => { const hi = Math.max(c[0], c[1], c[2]), lo = Math.min(c[0], c[1], c[2]); return [...c.slice(0, 3), c[4] * (1 + (hi - lo) / 90)]; }).sort((a, b) => b[3] - a[3])) if (out.every(o => Math.hypot(o[0] - c[0], o[1] - c[1], o[2] - c[2]) > 46)) out.push(c.slice(0, 3)); for (const c of all) { if (out.length >= job.v.n) break; if (out.every(o => Math.hypot(o[0] - c[0], o[1] - c[1], o[2] - c[2]) > 14)) out.push(c.slice(0, 3)); } job.s.main = out.slice(0, job.v.n);
    },
    async own(job) {
      const f = job.files[0]; job.s ||= { mine: [], main: [] }; let at = null; const read = p => { const x = Math.max(0, Math.min(f.w - 1, p.x)), y = Math.max(0, Math.min(f.h - 1, p.y)), c = Pic.canvas(3, 3), g = c.getContext('2d'); g.drawImage(f.img, Math.max(0, Math.min(f.w - 3, x - 1)), Math.max(0, Math.min(f.h - 3, y - 1)), 3, 3, 0, 0, 3, 3); const d = g.getImageData(0, 0, 3, 3).data, s = [0, 0, 0]; for (let i = 0; i < 36; i += 4) for (let k = 0; k < 3; k++) s[k] += d[i + k]; return s.map(v => Math.round(v / 9)); };
      await PicHand.open(job, { say: 'The picture. Tap a place to get its colour', stage: { paint: (g, k, u) => { g.imageSmoothingEnabled = k < 3; g.drawImage(k * f.w > job.small.width * 1.4 ? f.img : job.small, 0, 0, f.w, f.h); if (at) { g.beginPath(); g.arc(at.x, at.y - 46 * u, 26 * u, 0, 7); g.fillStyle = Pix.hex(at.c); g.fill(); g.lineWidth = 4 * u; g.strokeStyle = '#fff'; g.stroke(); g.lineWidth = u; g.strokeStyle = '#111827'; g.beginPath(); g.arc(at.x, at.y, 6 * u, 0, 7); g.stroke(); PicStage.say(Pix.hex(at.c)); } }, down: p => { at = { x: p.x, y: p.y, c: read(p) }; PicStage.draw(); return true; }, move: p => { at = { x: p.x, y: p.y, c: read(p) }; }, up: () => { PicHand.keep(job); job.s.mine = [at.c, ...job.s.mine.filter(c => Pix.hex(c) !== Pix.hex(at.c))].slice(0, 12); ToolKit.redraw(); }, stop: () => { at = null; } } });
      if (!job.s.main.length) { this.main(job); ToolKit.redraw(); }
    },
    redo(job) { this.main(job); const box = $('#tk .px-colours'); if (box) ToolKit.redraw(); PicStage.draw(); },
    async act(job, o, b) { await navigator.clipboard.writeText(b.dataset.h); toast(`${b.dataset.h} copied`); },
    async run([f]) { const s = ToolKit.job.s, all = [...s.mine, ...s.main], W = 1200, ph = Math.round(Math.min(900, W * f.h / f.w)), cols = Math.min(4, all.length), cw = W / cols, ch = 210, c = Pic.canvas(W, ph + Math.ceil(all.length / cols) * ch), g = Pix.ctx(c), im = await Pix.img(f), z = Math.max(W / f.w, ph / f.h); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.save(); g.beginPath(); g.rect(0, 0, W, ph); g.clip(); g.drawImage(im, (W - f.w * z) / 2, (ph - f.h * z) / 2, f.w * z, f.h * z); g.restore(); all.forEach((l, i) => { const x = i % cols * cw, y = ph + Math.floor(i / cols) * ch; g.fillStyle = Pix.hex(l); g.fillRect(x, y, cw, ch - 62); g.fillStyle = '#111827'; g.font = '700 30px "Manrope",sans-serif'; g.fillText(Pix.hex(l), x + 18, y + ch - 22); }); return [{ name: `${ToolKit.base(f.name)} colours.png`, kind: 'image', blob: await Pix.encode(c, 'png') }]; }
  }
});
