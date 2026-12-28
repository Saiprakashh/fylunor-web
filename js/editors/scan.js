/* Fylunor — the scanner: a camera that sees the page, and a desk to work on it.
 *
 *   camera   the outline of the paper is found while you point, and the picture
 *            is taken by itself once the phone is still (or with the button)
 *   desk     every page with its corners, look, turning and cleaning, changed at
 *            any time from the photo that was kept (js/scankit.js)
 *
 * What is saved is a PDF. The pages stay beside it as pictures, for reading words.
 */

EDITORS.scan = () => ({
  title: 'Scanner',
  ext: 'pdf',
  mime: 'application/pdf',
  mode: 'doc',
  pages: [],
  faces: new WeakMap(), // what each page taken with the camera looks like, small
  prints: new WeakMap(), // the same of the finished pages
  at: 0,
  view: 'camera',
  size: '',             // '' as each page is, a4, letter
  after: '',            // 'ocr' or 'table' when opened to read a page
  guest: null,          // set when it was opened over a document that wants the pages: { one, only, say, done, ask } (js/scanin.js)
  stream: null,
  turn: 0,              // which watching of the camera is running
  swap: null,           // the page being taken again
  panel: '',
  line: Promise.resolve(),

  /* ================= the screen ================= */
  toolbar() { return ''; },
  /** Only one page is wanted: a photo for a form, a card for a tool. */
  get one() { return Boolean(this.guest?.one); },
  dirt() { if (!this.guest) Editor.markDirty(); },
  endSay() { return this.guest?.say || { ocr: 'Read the words', table: 'Make the spreadsheet' }[this.after] || 'Save'; },
  /** Over a document the question is asked here, since a pop-up below may still be needed. */
  sure(o) { return this.guest ? this.guest.ask(o) : Dialog.confirm(o); },
  async mount(host, rec, content) {
    this.mode = ScanKit.MODES[content?.mode] ? content.mode : 'doc'; this.after = content?.then || ''; this.into = content?.into || null; this.auto = State.data?.prefs?.scanAuto !== 'off';
    const M = ScanKit.MODES, B = (act, ic, say, more = '') => `<button type="button" class="cam-btn" data-cam="${act}" ${more}>${icon(ic)}<span>${say}</span></button>`;
    host.innerHTML = `
      <div class="cam" id="cam" data-view="camera">
        <div class="cam-live">
          <div class="cam-see">
            <video id="cam-video" poster="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" playsinline muted autoplay aria-hidden="true"></video><span class="sr-only" role="img" aria-label="What the camera sees"></span><canvas class="cam-over" aria-hidden="true"></canvas><i class="cam-flash" aria-hidden="true"></i>
            <div class="cam-top">
              <button type="button" class="cam-pill" data-cam="auto" aria-pressed="${this.auto}">${icon('i-autofix')}<span></span></button>
              <button type="button" class="cam-pill" data-cam="torch" aria-pressed="false" hidden>${icon('i-sun')}<span>Light</span></button>
            </div>
            <i class="cam-spot" aria-hidden="true"></i>
            <div class="cam-zoom" role="group" aria-label="Zoom"><button type="button" data-cam="out" aria-label="Zoom out">${icon('i-minus')}</button><button type="button" data-cam="one" aria-label="Zoom 1 time. Tap for the next step.">1×</button><button type="button" data-cam="in" aria-label="Zoom in">${icon('i-plus')}</button></div>
            <p class="cam-say" role="status"></p>
            <div class="cam-none" hidden><span class="glyph">${icon('i-camera')}</span><p></p><button type="button" class="btn btn-primary" data-cam="phone">Take a photo</button><button type="button" class="btn btn-ghost" data-cam="import">Choose from this phone</button><button type="button" class="btn btn-quiet" data-cam="retry">Try the camera again</button></div>
          </div>
          <div class="cam-modes no-swipe" role="radiogroup" aria-label="What you are scanning">${Object.entries(M).filter(([k]) => !this.guest?.only || this.guest.only.includes(k)).map(([k, m]) => `<button type="button" role="radio" data-mode="${k}" aria-checked="${k === this.mode}">${m.label}</button>`).join('')}</div>
          <div class="cam-bar">
            <button type="button" class="cam-side" data-cam="import">${icon('i-image')}<span>Photos</span></button>
            <div class="cam-mid"><button type="button" class="cam-shut" data-cam="shot" aria-label="Take the picture now"><i></i></button><span aria-hidden="true">Take now</span></div>
            <button type="button" class="cam-side cam-last" data-cam="desk" disabled><b></b><span>Pages</span></button>
          </div>
          <div class="cam-got" hidden>
            <p class="cam-got-say" role="status">${icon('i-check')}${icon('i-warn')}<b></b><span></span></p>
            <div class="cam-got-room"><div class="cam-got-page"><canvas></canvas><div class="cam-got-new"></div><i class="cam-got-beam" aria-hidden="true"></i></div></div>
            <div class="cam-got-end">
              <button type="button" class="cam-pill" data-cam="retake">${icon('i-camera')}<span>Take again</span></button><button type="button" class="cam-pill" data-cam="fix-edges">${icon('i-crop')}<span>Corners</span></button><button type="button" class="cam-pill" data-cam="bin">${icon('i-trash')}<span>Remove</span></button>
              <button type="button" class="btn btn-ghost" data-cam="done">Done</button><button type="button" class="btn btn-primary" data-cam="next"><span>Next page</span></button>
            </div>
          </div>
        </div>
        <div class="cam-desk" hidden>
          <div class="cam-page"><img alt=""><canvas hidden></canvas><div class="tk-wait" hidden></div></div>
          <p class="cam-note" role="status"></p>
          <div class="cam-panel" hidden></div>
          <div class="cam-strip no-swipe"></div>
          <div class="cam-tools no-swipe">${B('corners', 'i-crop', 'Corners')}${B('look', 'i-adjust', 'Look')}${B('left', 'i-turn-l', 'Left')}${B('right', 'i-turn-r', 'Right')}${B('fix', 'i-sparkle', 'Tidy')}${B('again', 'i-camera', 'Retake')}${B('sooner', 'i-up', 'Earlier')}${B('later', 'i-down', 'Later')}${B('drop', 'i-trash', 'Delete')}</div>
          <div class="cam-tools cam-edge" hidden>${B('find', 'i-autofix', 'Find the page')}${B('whole', 'i-frame', 'Whole photo')}${B('undo', 'i-close', 'Leave it')}</div>
          <div class="cam-end"><button type="button" class="btn btn-ghost" data-cam="more">${icon('i-plus')} Add pages</button><button type="button" class="btn btn-primary" data-cam="save"></button></div>
        </div>
      </div>`;
    this.el = host.querySelector('#cam'); this.el.classList.toggle('is-one', this.one); requestAnimationFrame(() => this.el && this.seeMode()); const q = s => this.el.querySelector(s);
    this.ui = { video: q('video'), over: q('.cam-over'), see: q('.cam-see'), spot: q('.cam-spot'), zoom: q('[data-cam="one"]'), say: q('.cam-say'), none: q('.cam-none'), live: q('.cam-live'), card: q('.cam-got'), desk: q('.cam-desk'), img: q('.cam-page img'), edge: q('.cam-page canvas'), wait: q('.cam-page .tk-wait'), note: q('.cam-note'), panel: q('.cam-panel'), strip: q('.cam-strip'), last: q('.cam-last'), torch: q('[data-cam="torch"]'), auto: q('[data-cam="auto"]'), save: q('[data-cam="save"]') };
    this.ui.save.textContent = this.endSay();
    this.el.addEventListener('click', e => {
      const m = e.target.closest('[data-mode]'); if (m) return this.setMode(m.dataset.mode);
      const t = e.target.closest('[data-page]'); if (t) { this.at = +t.dataset.page; return this.draw(); }
      const b = e.target.closest('[data-cam]'); if (b && !b.disabled) Promise.resolve(this.act(b.dataset.cam, b)).catch(err => { console.warn(err); toast(err.message || 'That did not work'); });
    });
    this.el.addEventListener('input', e => { if (e.target.dataset.more === undefined) return; const p = this.pages[this.at]; p.more = +e.target.value; clearTimeout(this.slide); this.slide = setTimeout(() => this.redo(p), 220); });
    this.pinch(); this.hold(); this.flick(); this.showAuto(); this.say(ScanKit.MODES[this.mode].say); this.showLast();
    this.seen = () => { if (document.hidden) { if (this.stream) { this.stop(); this.slept = true; } } else if (this.slept) { this.slept = false; if (this.view === 'camera') this.start(); } }; document.addEventListener('visibilitychange', this.seen);
    ScanKit.side(); await this.start();
  },
  /** The back button: out of the corners, then to the camera's pages, then out. */
  back() { if (this.live) { this.shut(); return true; } if (this.panel === 'corners') { this.corners(false); return true; } if (this.view === 'camera' && this.pages.length) { this.show('desk'); return true; } return false; },
  show(view) {
    this.view = view; this.el.dataset.view = view; this.ui.live.hidden = view !== 'camera'; this.ui.desk.hidden = view === 'camera';
    if (view === 'camera') { this.start(); return; } this.stop(); this.swap = null; this.stay = false; this.panel = ''; this.at = Math.max(0, Math.min(this.at, this.pages.length - 1)); this.draw();
  },
  say(t, tone = '') { if (this.ui.say.textContent !== t) this.ui.say.textContent = t; this.ui.say.dataset.tone = tone; },
  showAuto() { const b = this.ui.auto, plain = ScanKit.MODES[this.mode].plain; b.hidden = Boolean(plain); b.setAttribute('aria-pressed', this.auto); b.lastElementChild.textContent = this.auto ? 'Auto is on' : 'Auto is off'; },
  /** The chosen kind stands in the middle of its row, not half off the screen. */
  seeMode() { const b = this.el.querySelector('[data-mode][aria-checked="true"]'), row = b?.parentElement; if (!row?.clientWidth) return; const r = row.getBoundingClientRect(), c = b.getBoundingClientRect(); row.scrollLeft += c.left + c.width / 2 - r.left - r.width / 2; row.scrollTop += c.top + c.height / 2 - r.top - r.height / 2; },
  setMode(k) { this.mode = k; for (const b of this.el.querySelectorAll('[data-mode]')) b.setAttribute('aria-checked', b.dataset.mode === k); this.seeMode(); this.still = null; this.was = null; this.showAuto(); this.say(ScanKit.MODES[k].say); this.name(); },
  /** The file is named after what is scanned, until it has pages or a name of its own. */
  name() { if (this.guest) return; const i = $('#editor-title'); if (!i || this.pages.length) return; const day = new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' }), ours = Object.values(ScanKit.MODES).map(m => `${m.name} — ${day}`); if (ours.includes(i.value) || i.value === defaultName('scan')) i.value = `${ScanKit.MODES[this.mode].name} — ${day}`; },
  showLast() { const n = this.pages.length, b = this.ui.last, p = this.pages[n - 1]; b.disabled = !n; b.firstElementChild.style.backgroundImage = p?.url || p?.tiny ? `url("${p.url || p.tiny}")` : ''; b.firstElementChild.textContent = n || ''; b.lastElementChild.textContent = n === 1 ? '1 page' : n ? `${n} pages` : 'Pages'; },

  /* ================= the camera ================= */
  async start() {
    this.stop(); this.say(ScanKit.MODES[this.mode].say); const { video, none } = this.ui, turn = this.turn, gone = () => !video.isConnected || turn !== this.turn || this.view !== 'camera';
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('none');
      const ask = lens => navigator.mediaDevices.getUserMedia({ audio: false, video: { ...(lens ? { deviceId: { exact: lens } } : { facingMode: { ideal: 'environment' } }), width: { ideal: 2560 }, height: { ideal: 1920 } } });
      let s = await (ScanKit.lens ? ask(ScanKit.lens).catch(() => ask()) : ask()); const main = ScanKit.lens ? null : await ScanKit.mainLens(s);
      if (main && !gone()) { s.getTracks().forEach(t => t.stop()); s = await ask(main).then(x => { ScanKit.lens = main; return x; }, () => ask()); }
      /* The answer can come after the person has left. A camera nobody is looking at must not stay on. */
      if (gone()) return s.getTracks().forEach(t => t.stop());
      this.stream = s; video.srcObject = s; none.hidden = true; video.hidden = false; const track = s.getVideoTracks()[0]; ScanEye.open(track, video); this.lit(track, turn); this.ui.torch.setAttribute('aria-pressed', false); this.el.classList.add('is-on');
      setTimeout(() => { if (turn === this.turn) { ScanEye.again(); this.showZoom(); } }, 700); this.showZoom();
      await video.play?.().catch(() => {}); this.watch();
    } catch (err) {
      if (gone()) return; video.hidden = true; none.hidden = false; this.ui.torch.hidden = true; this.el.classList.remove('is-on'); this.say('');
      none.querySelector('p').textContent = err.name === 'NotAllowedError' ? 'The camera is not allowed for Fylunor. You can allow it in the phone’s settings, or use a photo.' : err.name === 'NotReadableError' ? 'Another app is using the camera. Close it, or use a photo.' : 'No camera was found here. You can use a photo.';
    }
  },
  async lit(track, turn) { const b = this.ui.torch; b.hidden = true; if (await ScanKit.light(track, () => turn === this.turn)) b.hidden = false; },
  stop() { this.turn++; this.shut(); ScanEye.close(); this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; this.quad = null; this.still = null; if (this.ui) { this.ui.video.srcObject = null; const c = this.ui.over; c.getContext('2d').clearRect(0, 0, c.width, c.height); this.el.classList.remove('is-on'); } },
  /** The video small, with how bright it is and a tiny copy to notice a change by. */
  peek() {
    const v = this.ui.video, [VW, VH] = ScanEye.size(), k = 300 / Math.max(VW, VH), a = this.mid ||= Pic.canvas(1, 1), b = this.low ||= Pic.canvas(1, 1), size = (c, w, h) => { w = Math.round(w); h = Math.round(h); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } return c.getContext('2d', { willReadFrequently: c === b }); };
    ScanEye.draw(size(a, VW * k * 2, VH * k * 2), a.width, a.height); const g = size(b, VW * k, VH * k); g.drawImage(a, 0, 0, b.width, b.height); const im = g.getImageData(0, 0, b.width, b.height), tiny = new Float32Array(24 * 24), n = new Uint16Array(576); let sum = 0;
    for (let y = 0, o = 0; y < b.height; y++) { const j = Math.floor(y * 24 / b.height) * 24; for (let x = 0; x < b.width; x++, o += 4) { const c = j + Math.floor(x * 24 / b.width); tiny[c] += ScanWork.lum(im.data, o); n[c]++; } } for (let i = 0; i < 576; i++) { tiny[i] /= n[i] || 1; sum += tiny[i]; } return { im: { d: im.data, w: b.width, h: b.height }, tiny, light: sum / 576 };
  },
  /** How much the place where the page was has changed, whatever the light. A page being turned or a hand over it is enough. */
  changed(tiny) {
    const q = this.wasAt || ScanKit.WHOLE, xs = q.map(c => c[0]), ys = q.map(c => c[1]), a = Math.floor(Math.min(...xs) * 24), b = Math.min(23, Math.floor(Math.max(...xs) * 24)), c = Math.floor(Math.min(...ys) * 24), d = Math.min(23, Math.floor(Math.max(...ys) * 24)), at = []; for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) at.push(j * 24 + i);
    const mean = t => at.reduce((s, i) => s + t[i], 0) / at.length, u = mean(tiny), v = mean(this.was); return at.reduce((s, i) => s + Math.abs((tiny[i] - u) - (this.was[i] - v)), 0) / at.length;
  },
  /** The sheet in view, to know it again later: a phone in a hand moves, and that must not look like a new page. */
  async face(q) {
    const c = ScanEye.frame(1200), g = c.getContext('2d', { willReadFrequently: true });
    return ScanKit.run('face', { d: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }, q).catch(() => null);
  },
  async again(q) {
    if (this.swap !== null) return false; const list = this.pages.slice(this.mode === 'id' ? -1 : -8).filter(p => this.faces.has(p)); if (!list.length) return false;
    const f = await this.face(q), like = []; if (!f) return false; for (const p of list) if (await ScanKit.run('known', f, [this.faces.get(p)]).catch(() => false)) like.push(p); if (!like.length) return false;
    // Two letters or two copies of a form look alike to the camera. Before a page is refused, it is made ready small and compared line by line.
    this.say('Checking that this page is new', 'ok'); const c = ScanEye.frame(1200), g = c.getContext('2d', { willReadFrequently: true }); try { const [o] = await ScanKit.run('page', { d: g.getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }, { q, side: 1100, look: like[0].look, quick: true }), z = await ScanKit.run('face', o.im, ScanKit.WHOLE); for (const p of like) if (this.prints.has(p) && await ScanKit.run('same', z, this.prints.get(p))) return true; } catch (err) { console.warn(err); } return false;
  },
  LONG: 520, // how long a page must be in view, in milliseconds
  async watch() {
    const turn = this.turn, rest = ms => new Promise(r => setTimeout(r, ms)), here = () => turn === this.turn && this.stream; this.paint(turn); let lost = performance.now(), seen = lost, jump = 0; this.still = null;
    while (here()) {
      await rest(this.quad ? 70 : 130); if (!here()) return; const v = this.ui.video, m = ScanKit.MODES[this.mode]; if (this.taking || !v.videoWidth || document.hidden) continue; if (m.plain) { this.quad = null; this.say(m.say); await rest(250); continue; }
      const view = this.zooms, p = this.peek(); let got = null; try { got = await ScanKit.run('find', p.im, [], this.mode === 'id'); } catch { await rest(500); continue; } if (!here() || this.taking || view !== this.zooms) continue; const now = performance.now(), dark = p.light < 42;
      if (this.was && this.changed(p.tiny) > 11) this.was = null;
      ScanEye.quick(!dark && p.light > 85 && ScanEye.felt && ScanEye.hand.rate > 7);
      // One look that finds nothing is a flicker, not a page that went away.
      if (!got && this.quad && now - this.found < 380) continue;
      if (!got) { this.quad = null; this.still = null; this.say(dark ? this.ui.torch.hidden ? 'It is too dark here' : 'It is too dark. Tap Light.' : now - lost > 7000 ? 'The edges are not clear. Press Take now to take it anyway.' : this.was ? this.next : m.say, dark ? 'warn' : ''); continue; }
      const raw = got.q, moved = this.quad ? Math.max(...raw.map((c, i) => Math.hypot(c[0] - this.quad[i][0], c[1] - this.quad[i][1]))) : 1;
      // A single look that says something quite different is a slip. Said twice, it is believed.
      if (this.quad && moved > .16 && !jump) { jump = 1; continue; } jump = 0; const k = moved > .1 ? 1 : moved > .03 ? .7 : .4, q = this.quad ? raw.map((c, i) => [this.quad[i][0] + (c[0] - this.quad[i][0]) * k, this.quad[i][1] + (c[1] - this.quad[i][1]) * k]) : raw, step = Math.min(200, now - seen); seen = lost = now; const area = ScanWork.area(q); this.quad = q; this.found = now;
      if (this.was) { this.still = null; this.say(this.next); continue; } if (dark) { this.still = null; this.say(this.ui.torch.hidden ? 'It is too dark here' : 'It is too dark. Tap Light.', 'warn'); continue; }
      if (area < (this.mode === 'id' ? .1 : .2)) { this.still = null; this.say('Come closer, or zoom in'); continue; } if (got.rims && this.mode !== 'receipt' && this.mode !== 'board') { this.still = null; this.say('Fit all four corners in the picture'); continue; }
      if (!this.auto) { this.say('Page found. Press Take now.', 'ok'); continue; } 
      /* The page may drift in a hand. What counts is how long it is in view without a jolt, so a small tremble only costs a little time. With the sensors on, more drift is allowed: they know when nothing smears. */
      const S = this.still ||= { had: 0, n: 0, from: now }, limit = ScanEye.felt ? .05 : .026; if (ScanEye.shaking || moved > limit) { S.had = Math.max(0, S.had - step * (moved > .1 ? 4 : 1.2)); S.n = 0; this.say(ScanEye.shaking ? 'The phone is shaking. Hold it with both hands.' : 'Hold still'); continue; }
      S.n++; S.had += step; this.say(`${this.mode === 'id' ? 'Card' : 'Page'} found. Hold still`, 'ok'); if (S.had > this.LONG && S.n >= 3) { if (await this.again(q)) { if (!here()) return; this.was = p.tiny; this.wasAt = q; this.still = null; if (this.mode !== 'id') this.next = 'This page is in already. Turn to the next, or press the button.'; this.say(this.next); continue; } if (!here()) return; await this.shot(true); lost = seen = performance.now(); }
    }
  },
  /** The beam and the outline over the video. It glides, since the paper is only looked for a few times a second. */
  paint(turn) {
    const { over, video } = this.ui, shut = this.el.querySelector('.cam-shut');
    ScanBeam.run(over, () => {
      if (turn !== this.turn) return null; const W = over.clientWidth, H = over.clientHeight, ready = Boolean(video.videoWidth), [VW, VH] = ready ? ScanEye.size() : [3, 4], k = Math.min(W / VW, H / VH), w = VW * k, h = VH * k, x = (W - w) / 2, y = (H - h) / 2, m = ScanKit.MODES[this.mode], hold = this.auto && this.still && !this.taking ? Math.min(1, this.still.had / this.LONG) : 0;
      shut.style.setProperty('--p', hold.toFixed(2)); return { box: { x, y, w, h }, q: this.quad && this.quad.map(c => [x + c[0] * w, y + c[1] * h]), hold, off: !ready || this.taking || Boolean(m.plain), r: m.r };
    });
  },
  /** @param self taken by itself, so it may wait for a calmer moment */
  async shot(self = false) {
    if (this.taking) return; if (!this.stream || !this.ui.video.videoWidth) return toast('The camera is not ready yet'); this.taking = true; const turn = this.turn, p = this.peek(), at = this.quad && this.quad.map(c => [...c]), flash = () => { this.el.classList.remove('is-flash'); void this.el.offsetWidth; this.el.classList.add('is-flash'); navigator.vibrate?.(18); }; if (!self) flash(); this.say('Taking the picture', 'ok');
    try {
      const face = at ? await this.face(at) : null, got = await ScanEye.best(at, { wait: self ? 900 : 350, tries: ScanKit.MODES[this.mode].plain ? 1 : 3, go: () => turn === this.turn, say: t => this.say(t) }); if (!got || turn !== this.turn) { got?.im.close?.(); return; } if (self) flash();
      const { blob, im } = got, again = this.swap !== null, back = again && !this.stay, n = again ? this.swap : this.pages.length, card = back ? null : this.card(im, got.same ? at : null, n);
      if (card) await card.made; const list = await (this.adding = this.add(blob, im, this.mode, got.same ? at : null, card && (l => card.quick(l, im)))); if (face && this.pages[n]) this.faces.set(this.pages[n], face); this.was = p.tiny; this.wasAt = at; this.next = got.sharp < .3 ? 'Got it, but it is a little blurred. Press the button to take it again.' : 'Got it. Turn to the next page.'; if (this.mode === 'id') this.next = this.pages.filter(x => x.mode === 'id').length % 2 ? 'Now turn the card over' : 'Both sides are done';
      if (card && list) await card.done(list, im, got.sharp < .3); im.close?.(); if (this.view === 'camera') this.say(this.next, 'ok');
    } catch (err) { this.shut(); throw err; } finally { this.taking = false; this.still = null; ScanEye.quick(false); }
  },

  /* ================= the page just taken ================= */
  /**
   * The picture stands still at once, the beam runs over it while the page is cut and cleaned, and wipes the finished page into view.
   * Then it waits. Nothing more is taken until the user has said yes to this page: one after another, and never by itself.
   */
  card(im, q, n) {
    this.shut(); const c = this.ui.card, at = s => c.querySelector(s), page = at('.cam-got-page'), raw = at('canvas'), out = at('.cam-got-new'), rest = ms => new Promise(r => setTimeout(r, ms)), id = this.mode === 'id' && !this.one, back = id && this.pages.slice(0, n).filter(x => x.mode === 'id').length % 2 === 1; let over = null; const closed = new Promise(r => { over = r; });
    const live = { n, back, close: how => { if (this.live !== live) return; this.live = null; over(how); this.rest(false); if (how === 'fly') { this.fly(page); this.say(id ? 'Now turn the card over' : 'Turn to the next page', 'ok'); } c.hidden = true; c.className = 'cam-got'; out.textContent = ''; raw.width = raw.height = 1; }, fit: () => fit() }; this.live = live;
    let shape = 1; const fit = (r = shape) => { shape = r; const b = at('.cam-got-room'), W = b.clientWidth, H = b.clientHeight, w = Math.min(W, H * r); page.style.width = `${Math.round(w)}px`; page.style.height = `${Math.round(w / r)}px`; };
    /* The photo as it is, only laid straight: what the page is made from. */
    const cut = async (im, q) => {
      if (q) { const wide = await ScanKit.shape(q, im.width, im.height), r = wide || im.width / im.height, W = Math.round(r > 1 ? 900 : 900 * r), H = Math.round(W / r), o = await ScanKit.run('warp', ScanKit.dots(im, 1100), q, W, H); if (this.live !== live) return; raw.width = W; raw.height = H; raw.getContext('2d').drawImage(ScanKit.canvas(o), 0, 0); fit(r); return; }
      const k = Math.min(1, 900 / Math.max(im.width, im.height)); raw.width = Math.round(im.width * k); raw.height = Math.round(im.height * k); raw.getContext('2d').drawImage(im, 0, 0, raw.width, raw.height); fit(im.width / im.height);
    };
    const say = (t, d, tone = '') => { at('.cam-got-say b').textContent = t; at('.cam-got-say span').textContent = d; c.dataset.tone = tone; };
    c.hidden = false; c.className = 'cam-got is-busy'; at('[data-cam="next"]').firstElementChild.textContent = this.one ? 'Use it' : back ? 'Done' : id ? 'Other side' : 'Next page'; at('[data-cam="done"]').hidden = id; at('[data-cam="done"]').textContent = this.one ? 'Adjust' : 'Done'; this.rest(true); say(id ? 'Taken' : `Page ${n + 1} is taken`, 'Finding every edge and cleaning the words'); const made = live.made = cut(im, null).then(() => q && cut(im, q)).catch(() => {});
    live.quick = async (list, im) => { if (this.live === live) { const got = await Promise.all(list.map(p => ScanKit.quick(p, im))); live.soft = got.some(g => g.sharp < .3); live.seen = got.map(g => g.c); live.list = list; await this.twin(live, list); got.forEach(({ c }, i) => { const s = 160 / Math.max(c.width, c.height); list[i].tiny ||= Pix.size(c, c.width * s, c.height * s).toDataURL('image/jpeg', .6); if (!list[i].url) list[i].early = c.toDataURL('image/jpeg', .85); }); if (this.view === 'camera') this.showLast(); else this.draw(); } };
    live.done = async (list, im, soft) => {
      const p = list[0]; await made; if (this.live !== live) return; if (p.q && !(q && p.q.every((v, i) => Math.hypot(v[0] - q[i][0], v[1] - q[i][1]) < .012))) await cut(im, p.q).catch(() => {}); while (this.live === live && !live.seen && list.some(x => !x.out && x.ready !== x.v)) await rest(50); if (this.live !== live) return;
      const kept = live.seen || await Promise.all(list.filter(x => x.blob).map(x => createImageBitmap(x.blob).then(b => { const c = Pic.canvas(b.width, b.height); c.getContext('2d').drawImage(b, 0, 0); b.close(); return c; }))); if (!kept.length) return live.close(); if (this.live !== live) return; fit(kept.reduce((s, x) => s + x.width / x.height, 0));
      out.replaceChildren(...kept.map((x, i) => { x.setAttribute('role', 'img'); x.setAttribute('aria-label', `Page ${this.pages.indexOf(list[i]) + 1}`); x.style.flex = `${Math.round(x.width / x.height * 1000)} 1 0`; return x; }));
      const blur = (soft || live.soft) && !/photo|board/.test(p.mode), plain = ScanKit.MODES[p.mode].plain, no = this.pages.indexOf(p) + 1, name = id ? back ? 'The back is taken' : 'The front is taken' : kept.length > 1 ? `Pages ${no} and ${no + 1} are taken` : `Page ${no} is taken`;
      c.classList.replace('is-busy', 'is-new'); await rest(ScanBeam.calm() ? 60 : 1000); if (this.live !== live) return; c.classList.replace('is-new', 'is-done'); navigator.vibrate?.(12);
      if (blur) return say(name, 'It looks blurred. Take it again, or keep it as it is.', 'warn'), closed; if (live.twin) return say(name, `It looks the same as page ${live.twin}. Remove it, or keep both.`, 'warn'), closed;
      say(name, p.q || plain ? 'Is it good? Nothing more is taken until you choose.' : 'The edges were not clear, so the whole photo is kept. Tap Corners to set them.', 'ok'); return closed;
    }; return live;
  },
  /** Is this page in already? The finished pages are compared, for they lie straight and clean, however the phone was held. */
  async twin(live, list) {
    for (const [i, p] of list.entries()) { const c = live.seen[i], f = await ScanKit.run('face', ScanKit.dots(c), ScanKit.WHOLE).catch(() => null); if (!f) continue; for (const x of this.pages.slice(0, live.n).slice(-20)) if (!live.twin && this.prints.has(x) && !list.includes(x) && await ScanKit.run('same', f, this.prints.get(x)).catch(() => false)) live.twin = this.pages.indexOf(x) + 1; this.prints.set(p, f); }
  },
  /** While a page is shown, what lies under it cannot be reached. */
  rest(on) { for (const s of ['.cam-see', '.cam-modes', '.cam-bar']) this.el.querySelector(s).inert = on; },
  shut(how) { this.live?.close(how); },
  /** The page flies to the pages that are there already. */
  fly(page) {
    if (ScanBeam.calm() || !page.animate) return; const a = page.getBoundingClientRect(), b = this.ui.last.firstElementChild.getBoundingClientRect(), ghost = page.cloneNode(false), inn = document.createElement('div'); if (!a.width || !b.width) return; ghost.className = 'cam-got-page cam-fly'; ghost.setAttribute('aria-hidden', 'true'); inn.className = 'cam-got-new'; ghost.append(inn); // a canvas is not copied with what is on it
    const raw = page.querySelector('canvas'), shown = [...page.querySelector('.cam-got-new').childNodes]; if (shown.length) inn.append(...shown); else { const c = Pic.canvas(raw.width, raw.height); c.getContext('2d').drawImage(raw, 0, 0); c.style.width = '100%'; inn.append(c); }
    const z = this.ui.live.getBoundingClientRect(); Object.assign(ghost.style, { left: `${a.left - z.left}px`, top: `${a.top - z.top}px` }); this.ui.live.append(ghost); const k = b.width / a.width; ghost.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${b.left + b.width / 2 - a.left - a.width / 2}px, ${b.top + b.height / 2 - a.top - a.height / 2}px) scale(${k})`, opacity: .75 }], { duration: 420, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }); setTimeout(() => ghost.remove(), 430);
  },
  /** Nearer or further, with the buttons or with two fingers. */
  zoom(k) { ScanEye.zoom(k); this.zooms = (this.zooms || 0) + 1; this.quad = null; this.still = null; this.showZoom(); },
  showZoom() {
    const { zoom: b, video: v, see } = this.ui, { min, max } = ScanEye.reach, k = ScanEye.at, c = ScanEye.cut, t = `${k >= 10 ? Math.round(k) : +k.toFixed(1)}×`; b.textContent = t; b.setAttribute('aria-label', `Zoom ${t.slice(0, -1)} times. Tap for the next step.`); this.el.querySelector('[data-cam="out"]').disabled = k <= min + .01; this.el.querySelector('[data-cam="in"]').disabled = k >= max - .01;
    // Where the camera has no zoom, its picture is made larger here and cut to the same frame, so that what is seen is what is taken.
    if (c === 1 || !v.videoWidth) { v.style.transform = v.style.clipPath = ''; return; } const W = see.clientWidth, H = see.clientHeight, z = Math.min(W / v.videoWidth, H / v.videoHeight), x = (W - v.videoWidth * z / c) / 2, y = (H - v.videoHeight * z / c) / 2; v.style.transform = `scale(${c})`; v.style.clipPath = `inset(${y}px ${x}px)`;
  },
  /** Two fingers zoom, one tap makes it sharp there. */
  pinch() {
    const see = this.ui.see, on = new Map(); let far = 0, from = 1, two = false, down = null; const gap = () => { const [a, b] = [...on.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    see.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; on.set(e.pointerId, [e.clientX, e.clientY]); if (on.size === 1) { two = false; down = [e.clientX, e.clientY, e.timeStamp]; } if (on.size === 2) { two = true; far = gap(); from = ScanEye.at; } });
    see.addEventListener('pointermove', e => { if (!on.has(e.pointerId)) return; on.set(e.pointerId, [e.clientX, e.clientY]); if (on.size === 2 && far > 10) { const k = from * gap() / far; if (Math.abs(k - ScanEye.at) > .03) this.zoom(k); } });
    const up = e => { if (!on.delete(e.pointerId) || on.size || two || e.type !== 'pointerup' || !this.stream || e.timeStamp - down[2] > 500 || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 12) return; this.touch(e.clientX, e.clientY); }; see.addEventListener('pointerup', up); see.addEventListener('pointercancel', up);
    see.addEventListener('wheel', e => { if (!this.stream) return; e.preventDefault(); this.zoom(ScanEye.at * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); }, { passive: false });
  },
  async touch(cx, cy) {
    const { see, spot } = this.ui, r = see.getBoundingClientRect(), [VW, VH] = ScanEye.size(), z = Math.min(r.width / VW, r.height / VH), x = (cx - r.left - (r.width - VW * z) / 2) / (VW * z), y = (cy - r.top - (r.height - VH * z) / 2) / (VH * z); if (x < 0 || y < 0 || x > 1 || y > 1 || !await ScanEye.focus(x, y)) return;
    spot.style.left = `${cx - r.left}px`; spot.style.top = `${cy - r.top}px`; spot.classList.remove('is-on'); void spot.offsetWidth; spot.classList.add('is-on');
  },

  /* ================= pages ================= */
  async add(blob, src = null, mode = this.mode, hint = null, first = null) {
    const own = src || await ScanKit.open(blob, blob.name), list = await ScanKit.pages(blob, mode, own, hint); if (!src) own.close?.(); if (!this.el.isConnected) return;
    if (this.swap !== null) { const old = this.pages[this.swap]; if (old) { const n = old.half ? this.pages.filter(p => p.raw === old.raw).length : 1, from = this.pages.findIndex(p => p.raw === old.raw && (old.half || p === old)); for (const p of this.pages.splice(from, n, ...list)) this.free(p); this.at = from; this.swap = null; if (!this.stay) this.show('desk'); this.stay = false; for (const x of this.pages) x.kept = false; } } else this.pages.push(...list);
    this.showLast(); if (first) { const l = this.line; this.line = l.then(() => first(list)).catch(err => console.warn(err)); } for (const p of list) this.redo(p); return list;
  },
  free(p) { if (p.url) URL.revokeObjectURL(p.url); p.url = ''; p.out = true; },
  /** Made again, one after another. Only the last thing asked for is kept. */
  redo(p) {
    const v = p.v = (p.v || 0) + 1; if (this.pages[this.at] === p) this.mark();
    return this.line = this.line.then(async () => {
      if (p.out || p.v !== v) return; try { const { canvas: c, note } = await ScanKit.make(p); if (p.out || p.v !== v) return; const blob = await ScanKit.blobOf(c, p.look), s = Math.min(1, 160 / Math.max(c.width, c.height)); if (p.out || p.v !== v) return;
        if (p.url) URL.revokeObjectURL(p.url); Object.assign(p, { blob, url: URL.createObjectURL(blob), cw: c.width, ch: c.height, note, words: null, ready: v, early: '', tiny: Pix.size(c, c.width * s, c.height * s).toDataURL('image/jpeg', .6), kept: false }); this.dirt(); }
      catch (err) { console.warn(err); if (p.out) return; p.ready = v; toast(err.message || 'That page could not be made ready'); if (!p.blob) { p.blob = p.raw; p.url = URL.createObjectURL(p.raw); p.cw = p.w; p.ch = p.h; } }
      if (!this.el?.isConnected) return; if (this.view === 'camera') this.showLast(); else this.draw();
    });
  },
  mark() { const p = this.pages[this.at]; if (p && this.view !== 'camera') this.ui.wait.hidden = this.panel === 'corners' || p.ready === p.v; },
  tell(p) {
    const n = p.note || {}, out = []; if (n.sharp !== undefined && n.sharp < .3 && !/photo|board/.test(p.mode)) return ['This page looks blurred. You can take it again with Retake.', 'warn']; if (n.fingers) out.push('Fingers were taken away.'); if (n.bent) out.push('Curved lines were made straight.'); if (n.faint > .4) out.push('Faint words were made darker.');
    if (Object.values(p.marks).some(Boolean)) out.push(n.gone > .0002 ? 'Marks were taken away. Check that no words went with them.' : 'No such marks were found.'); if (!p.q && !ScanKit.MODES[p.mode].plain && !out.length) out.push('The edges were not clear, so the whole photo is used. Tap Corners to set them.'); return [out.join(' '), ''];
  },
  draw() {
    const { img, edge, note, strip, panel } = this.ui, p = this.pages[this.at], n = this.pages.length; if (!p) return this.show('camera'); const busy = this.panel === 'corners';
    const see = p.url || p.early; img.hidden = busy || !see; edge.hidden = !busy; if (see && img.src !== see) { img.src = see; img.alt = `Page ${this.at + 1} of ${n}`; } this.mark();
    const [t, tone] = busy ? [p.half ? 'Drag the dots to the corners, and the line to the fold.' : 'Drag each dot to a corner of the paper.', ''] : this.tell(p); note.textContent = t; note.dataset.tone = tone;
    strip.hidden = busy; strip.innerHTML = this.pages.map((x, i) => `<button type="button" class="cam-thumb" data-page="${i}" aria-label="Page ${i + 1}" aria-current="${i === this.at}">${x.tiny ? `<img src="${x.tiny}" alt="">` : '<i></i>'}<span>${i + 1}</span></button>`).join(''); strip.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const [tools, bar] = this.el.querySelectorAll('.cam-tools'); tools.hidden = busy; bar.hidden = !busy; for (const b of tools.children) { const a = b.dataset.cam; b.disabled = (a === 'sooner' && !this.at) || (a === 'later' && this.at === n - 1); if (a === 'look' || a === 'fix') b.setAttribute('aria-pressed', this.panel === a); }
    const [more, save] = this.el.querySelector('.cam-end').children; more.hidden = busy || this.one; save.hidden = false; save.dataset.cam = busy ? 'use' : 'save'; save.textContent = busy ? 'Use these corners' : this.endSay(); panel.hidden = !/look|fix/.test(this.panel); if (!panel.hidden && document.activeElement?.dataset?.more === undefined) this.drawPanel(p); else if (panel.hidden) panel.innerHTML = '';
  },
  drawPanel(p) {
    const chip = (act, k, say, on) => `<button type="button" class="chip${on ? ' on' : ''}" data-cam="${act}" data-k="${k}" aria-pressed="${Boolean(on)}">${say}</button>`, all = this.pages.length > 1 ? `<button type="button" class="btn btn-quiet cam-all" data-cam="all">Do the same on every page</button>` : '';
    this.ui.panel.innerHTML = this.panel === 'look'
      ? `<div class="tk-chips">${ScanKit.LOOKS.map(([k, s]) => chip('set-look', k, s, p.look === k)).join('')}</div>${p.look === 'photo' ? '' : `<label class="cam-more"><span>Lighter</span><input class="range no-swipe" type="range" min="-50" max="50" step="5" value="${p.more}" data-more aria-label="How dark the words are"><span>Darker</span></label>`}${all}`
      : `<div class="tk-chips">${chip('flip', 'flat', 'Straighten curved lines', p.flat)}${chip('flip', 'fingers', 'Take away fingers', p.fingers)}</div><p class="cam-sub">Take off the page</p><div class="tk-chips">${ScanKit.PENS.map(([k, s]) => chip('pen', k, s, p.marks[k])).join('')}</div>${all}`;
  },

  /* ================= the buttons ================= */
  async act(a, b) {
    const p = this.pages[this.at], k = b?.dataset.k;
    switch (a) {
      case 'shot': return this.shot();
      case 'auto': this.auto = !this.auto; State.setPref('scanAuto', this.auto ? 'on' : 'off'); this.still = null; return this.showAuto();
      case 'torch': { const on = b.getAttribute('aria-pressed') !== 'true'; try { await ScanEye.tell({ torch: on }); } catch { b.hidden = true; return toast('The light cannot be used here'); } return b.setAttribute('aria-pressed', on); }
      case 'in': case 'out': return this.zoom(ScanEye.at * (a === 'in' ? 1.25 : .8));
      case 'one': { const { max } = ScanEye.reach; return this.zoom([1, 1.5, 2, 3, 5].find(v => v > ScanEye.at + .04 && v <= max + .01) || 1); }
      case 'retry': return this.start();
      case 'import': { const fs = [await pickFile('image/*', !this.one)].flat().filter(Boolean); return this.bring(this.one ? fs.slice(0, 1) : fs); }
      case 'phone': { const f = await ScanKit.own(); return f && this.bring([f]); }
      case 'desk': return this.show('desk');
      case 'next': if (this.one) { await this.adding; if (!this.live) return; this.at = 0; this.shut(); this.show('desk'); return this.guest.done(); } if (!this.live?.back) return this.shut('fly'); // the back of a card is the last one
      case 'done': await this.adding; if (!this.live) return; this.at = Math.max(0, this.live.n - (this.live.back ? 1 : 0)); this.shut(); return this.show('desk');
      case 'bin': {
        await this.adding; const l = this.live, out = l && (l.list || [this.pages[l.n]]).filter(x => this.pages.includes(x)); if (!out?.length) return;
        if (!await this.sure({ title: out.length > 1 ? 'Remove these pages?' : `Remove page ${l.n + 1}?`, message: 'It is taken out of this scan and cannot be brought back.', ok: 'Remove', danger: true }) || this.live !== l) return;
        for (const x of out) { this.free(x); this.pages.splice(this.pages.indexOf(x), 1); } for (const x of this.pages) x.kept = false; this.at = Math.max(0, this.pages.length - 1); this.dirt(); this.shut(); this.showLast(); return this.say(this.next = 'Removed. Turn to the next page.');
      }
      case 'retake': { await this.adding; const n = this.live?.n; this.shut(); if (!this.pages[n]) return; this.swap = n; this.stay = true; this.was = null; return this.say(this.next = 'Take it again. The first one stays until then.'); }
      case 'fix-edges': { await this.adding; const n = this.live?.n; this.shut(); if (!this.pages[n]) return; this.at = n; this.show('desk'); return this.corners(true); }
      case 'more': this.swap = null; return this.show('camera');
      case 'again': this.swap = this.at; this.was = null; if (this.mode !== p.mode) this.setMode(p.mode); return this.show('camera');
      case 'left': case 'right': p.turn = (p.turn + (a === 'left' ? 270 : 90)) % 360; return this.redo(p);
      case 'look': case 'fix': this.panel = this.panel === a ? '' : a; return this.draw();
      case 'set-look': p.look = k; this.drawPanel(p); return this.redo(p);
      case 'flip': p[k] = !p[k]; this.drawPanel(p); return this.redo(p);
      case 'pen': p.marks = { ...p.marks, [k]: !p.marks[k] }; this.drawPanel(p); return this.redo(p);
      case 'all': for (const x of this.pages) if (x !== p) { if (this.panel === 'look') Object.assign(x, { look: p.look, more: p.more }); else Object.assign(x, { flat: p.flat, fingers: p.fingers, marks: { ...p.marks } }); this.redo(x); } return toast('Every page is being changed');
      case 'sooner': case 'later': { const j = this.at + (a === 'later' ? 1 : -1); [this.pages[this.at], this.pages[j]] = [this.pages[j], this.pages[this.at]]; this.at = j; for (const x of this.pages) x.kept = false; this.dirt(); return this.draw(); }
      case 'drop': {
        if (!await this.sure({ title: `Delete page ${this.at + 1}?`, message: 'It is taken out of this scan and cannot be brought back.', ok: 'Delete page', danger: true })) return; this.free(p); this.pages.splice(this.pages.indexOf(p), 1); for (const x of this.pages) x.kept = false; this.at = Math.min(this.at, Math.max(0, this.pages.length - 1)); this.dirt(); this.showLast(); return this.draw();
      }
      case 'corners': return this.corners(true);
      case 'undo': return this.corners(false);
      case 'whole': this.edge.q = ScanKit.WHOLE.map(c => [...c]); return this.edge.draw();
      case 'find': { const q = await ScanKit.paper(this.edge.im, p.mode === 'id'); if (!this.edge) return; if (!q) return toast('The edges are not clear enough. Drag the dots.'); this.edge.q = q; return this.edge.draw(); }
      case 'use': return this.useCorners();
      case 'save': return this.guest ? this.guest.done() : this.finish();
    }
  },
  async bring(files) {
    if (!files.length) return; let bad = 0; if (files.length > 1) toast(`Bringing in ${files.length} pictures`); for (const f of files) try { await this.add(f); } catch (err) { console.warn(err); bad++; } if (bad) toast(bad === 1 ? 'One picture could not be opened' : `${bad} pictures could not be opened`); if (this.pages.length && this.view === 'camera') { this.at = this.pages.length - 1; this.show('desk'); }
  },

  /* ================= the corners ================= */
  async corners(on) {
    const p = this.pages[this.at]; if (!on) { this.edge?.im?.close?.(); this.edge = null; this.panel = ''; return this.draw(); }
    const im = await ScanKit.open(p.raw); this.panel = 'corners'; const e = this.edge = { im, q: (p.q || ScanKit.WHOLE).map(c => [...c]), fold: p.half ? p.fold : null, on: -1, at: null }, c = this.ui.edge; this.draw();
    e.box = () => { const W = c.clientWidth, H = c.clientHeight, pad = 26, k = Math.min((W - pad * 2) / im.width, (H - pad * 2) / im.height), w = im.width * k, h = im.height * k; return { W, H, w, h, x: (W - w) / 2, y: (H - h) / 2, k }; };
    e.draw = () => {
      const z = Math.min(2, devicePixelRatio || 1), b = e.box(), g = c.getContext('2d'); c.width = Math.round(b.W * z); c.height = Math.round(b.H * z); g.setTransform(z, 0, 0, z, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(im, b.x, b.y, b.w, b.h); const P = e.q.map(([x, y]) => [b.x + x * b.w, b.y + y * b.h]), path = () => { g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.closePath(); };
      g.save(); g.beginPath(); g.rect(b.x, b.y, b.w, b.h); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.closePath(); g.fillStyle = 'rgba(2,18,17,.55)'; g.fill('evenodd'); g.restore(); path(); g.lineWidth = 2.5; g.strokeStyle = '#14B892'; g.stroke();
      if (e.fold !== null) { const s = v => { const [x, y] = ScanWork.spot(e.q, e.fold, v); return [b.x + x * b.w, b.y + y * b.h]; }; g.beginPath(); g.moveTo(...s(0)); g.lineTo(...s(1)); g.setLineDash([7, 6]); g.strokeStyle = '#fff'; g.stroke(); g.setLineDash([]); const m = s(.5); g.beginPath(); g.arc(...m, 11, 0, 7); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = '#14B892'; g.stroke(); }
      P.forEach((p, i) => { g.beginPath(); g.arc(...p, i === e.on ? 15 : 12, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#0C9A7A'; g.stroke(); });
      if (e.on >= 0 && e.on < 4) { const R = 52, [px, py] = P[e.on], cx = px < b.W / 2 ? b.W - R - 10 : R + 10, cy = R + 10, near = 2.6; g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip(); g.fillStyle = '#021211'; g.fillRect(cx - R, cy - R, R * 2, R * 2); g.translate(cx, cy); g.scale(near, near); g.translate(-px, -py); g.drawImage(im, b.x, b.y, b.w, b.h); path(); g.lineWidth = 1; g.strokeStyle = '#14B892'; g.stroke(); g.restore(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); g.beginPath(); g.moveTo(cx - 8, cy); g.lineTo(cx + 8, cy); g.moveTo(cx, cy - 8); g.lineTo(cx, cy + 8); g.lineWidth = 1.5; g.stroke(); }
    }; e.draw();
  },
  hold() {
    const c = this.ui.edge, spot = ev => { const r = c.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
    c.addEventListener('pointerdown', ev => { const e = this.edge; if (!e) return; const b = e.box(), [x, y] = spot(ev); let near = 44; e.on = -1; e.q.forEach((p, i) => { const d = Math.hypot(b.x + p[0] * b.w - x, b.y + p[1] * b.h - y); if (d < near) { near = d; e.on = i; e.off = [b.x + p[0] * b.w - x, b.y + p[1] * b.h - y]; } }); if (e.fold !== null) { const m = ScanWork.spot(e.q, e.fold, .5), d = Math.hypot(b.x + m[0] * b.w - x, b.y + m[1] * b.h - y); if (d < near) { e.on = 4; e.off = [0, 0]; } } if (e.on < 0) return; c.setPointerCapture(ev.pointerId); ev.preventDefault(); e.draw(); });
    c.addEventListener('pointermove', ev => { const e = this.edge; if (!e || e.on < 0) return; const b = e.box(), [x, y] = spot(ev), u = Math.max(0, Math.min(1, (x + e.off[0] - b.x) / b.w)), v = Math.max(0, Math.min(1, (y + e.off[1] - b.y) / b.h)); if (e.on < 4) e.q[e.on] = [u, v]; else { let best = 9; for (let f = .1; f <= .9; f += .005) { const d = Math.abs(ScanWork.spot(e.q, f, .5)[0] - u); if (d < best) { best = d; e.fold = f; } } } e.draw(); });
    for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, () => { const e = this.edge; if (e) { e.on = -1; e.draw(); } });
    this.sized = () => { this.edge?.draw(); this.live?.fit(); }; window.addEventListener('resize', this.sized);
  },
  async useCorners() {
    const p = this.pages[this.at], e = this.edge, q = e.q; if (ScanWork.area(q) < .01 || !ScanWork.round(q)) return toast('The dots cross each other. Put one in each corner.'); const whole = q.every((c, i) => Math.hypot(c[0] - ScanKit.WHOLE[i][0], c[1] - ScanKit.WHOLE[i][1]) < .004), r = whole ? null : await ScanKit.shape(q, p.w, p.h);
    for (const x of this.pages.filter(x => x === p || (p.half && x.raw === p.raw))) { const near = x.own ||= x.q || ScanKit.WHOLE; x.q = whole ? null : q.map(c => [...c]); x.hug = q.every((c, i) => Math.hypot(c[0] - near[i][0], c[1] - near[i][1]) < .06) ? 'sides' : false; x.r = r; if (p.half) x.fold = e.fold; this.redo(x); } return this.corners(false);
  },
  /** A sideways stroke on the page goes to the next one. */
  flick() { let x = 0, y = 0; const el = this.ui.img; el.addEventListener('touchstart', e => { [x, y] = [e.touches[0].clientX, e.touches[0].clientY]; }, { passive: true }); el.addEventListener('touchend', e => { const t = e.changedTouches[0], d = t.clientX - x; if (Math.abs(d) < 50 || Math.abs(t.clientY - y) > Math.abs(d) * .7) return; const j = this.at + (d < 0 ? 1 : -1); if (this.pages[j]) { this.at = j; this.draw(); } }, { passive: true }); el.classList.add('no-swipe'); },

  /* ================= saving ================= */
  async idle() { let l; do { l = this.line; await l; } while (l !== this.line); },
  finish() {
    if (this.after) return this.read(); const n = this.pages.length, long = n - State.limit('ocrPages'), row = (k, t, d) => `<div class="opt-row"><div style="flex:1"><div class="t">${t}</div><div class="d">${d}</div></div><button type="button" class="switch" role="switch" aria-checked="false" aria-label="${t}" data-f="${k}"><i></i></button></div>`;
    Sheet.open(`<div id="cam-fin"><h2 id="sheet-title">Save this scan</h2><p class="sheet-sub">${this.into ? `${n} new page${n === 1 ? '' : 's'} for ${esc(this.into.name)}. A new file is made, and the one you chose is left as it is.${this.into.signed ? ' The new file does not carry its digital signature.' : ''}` : `${n} page${n === 1 ? '' : 's'}, as a PDF in your files.`}</p>
      <div class="tk-row"><label class="tk-label" for="cam-name">Name</label><input class="tk-text" id="cam-name" value="${esc($('#editor-title').value)}" autocomplete="off"></div>
      ${this.into ? `<div class="tk-row"><span class="tk-label">Put them</span><div class="tk-chips">${[['end', 'At the end'], ['start', 'At the start'], ...(this.into.pages > 1 ? [['mid', 'After a page']] : [])].map(([k, s]) => `<button type="button" class="chip${k === (this.into.at || 'end') ? ' on' : ''}" data-at="${k}" aria-pressed="${k === (this.into.at || 'end')}">${s}</button>`).join('')}</div><label class="opt-row" id="cam-after" ${this.into.at === 'mid' ? '' : 'hidden'}><span class="t" style="flex:1">After page</span><input class="num-input" type="number" inputmode="numeric" min="1" max="${this.into.pages}" value="${this.into.after || 1}"></label></div>` : ''}
      <div class="tk-row"><span class="tk-label">Page size</span><div class="tk-chips">${[['', 'As each page is'], ['a4', 'A4'], ['letter', 'Letter']].map(([k, s]) => `<button type="button" class="chip${k === this.size ? ' on' : ''}" data-size="${k}" aria-pressed="${k === this.size}">${s}</button>`).join('')}</div></div>
      ${row('words', 'Words you can search and copy', `Reads printed English. Check anything important against the page.${long > 0 ? ` The free plan reads the first ${State.limit('ocrPages')} pages.` : ''}`)}${row('word', 'A Word document too', 'The words of the pages, to change as you like.')}${row('pics', 'Pictures too', n === 1 ? 'The page as a JPG.' : 'Every page as a JPG.')}
      <p class="tiny" id="cam-how" role="status"></p><div class="tk-foot"><button type="button" class="btn btn-primary" data-go>Save</button></div></div>`);
    const el = $('#cam-fin'), v = {}; el.addEventListener('click', e => {
      const s = e.target.closest('[data-size]'), f = e.target.closest('[data-f]'); if (s) { this.size = s.dataset.size; for (const b of el.querySelectorAll('[data-size]')) { b.classList.toggle('on', b === s); b.setAttribute('aria-pressed', b === s); } }
      const w = e.target.closest('[data-at]'); if (w) { this.into.at = w.dataset.at; for (const b of el.querySelectorAll('[data-at]')) { b.classList.toggle('on', b === w); b.setAttribute('aria-pressed', b === w); } $('#cam-after').hidden = this.into.at !== 'mid'; }
      if (f) { v[f.dataset.f] = !v[f.dataset.f]; f.classList.toggle('on', v[f.dataset.f]); f.setAttribute('aria-checked', v[f.dataset.f]); } const go = e.target.closest('[data-go]'); if (go && !go.disabled) { go.disabled = true; this.keep(v).catch(err => { console.warn(err); go.disabled = false; const h = $('#cam-how'); if (h) h.textContent = err.message || 'It could not be saved'; }); }
    });
  },
  async keep(v) {
    if (this.into) this.into.after = Math.max(1, Math.min(this.into.pages, Math.round(+$('#cam-after input').value) || 1));
    const here = Sheet.still(), say = (t, part = 0) => { const h = $('#cam-how'); if (h && here()) h.textContent = part ? `${t} · ${Math.round(part * 100)}%` : t; return new Promise(r => setTimeout(r)); }, name = $('#cam-name').value.trim() || ScanKit.MODES[this.mode].name; $('#editor-title').value = name; await say('Making the pages ready'); await this.idle(); if (!here()) return;
    let left = 0, more = []; if (v.words || v.word) { left = await ScanKit.read(this.pages, say, here); if (!here()) return; } const words = this.pages.filter(p => p.words); this.withWords = Boolean(v.words); await say('Saving');
    if (v.word) { const html = words.map(p => OcrStruct.toHtml(OcrStruct.analyse(p.words))).join('<hr class="pb">'); if (html.replace(/<[^>]*>/g, '').trim()) { await Storage.save({ name: `${name} (words)`, kind: 'doc', bucket: 'recent' }, html); more.push('a Word document'); } }
    if (v.pics) { const n = this.pages.length; for (const [i, p] of this.pages.entries()) await Storage.save({ name: n > 1 ? `${name} ${String(i + 1).padStart(String(n).length, '0')}.jpg` : `${name}.jpg`, kind: 'image', bucket: 'recent' }, p.blob); more.push(n === 1 ? 'a picture' : `${n} pictures`); }
    if (this.into) { this.joined = await this.join(); Editor.rec.kind = 'pdf'; Editor.rec.type = KIND_LABEL.pdf; }
    Editor.rec.bucket = 'recent'; Editor.dirty = true; await Editor.save(); if ($('#editor-state').dataset.tone === 'danger') throw new Error('It could not be saved. The phone may be full.'); if (Editor.rec?.id && words.length && !this.into) await Storage.patch(Editor.rec.id, { props: { ...(Editor.rec.props || {}), ocrText: words.map(p => p.words.text).join('\n\n').trim(), ocrPages: words.map(p => p.words) } }); const none = (v.words || v.word) && !words.some(p => p.words.words?.length); Sheet.close(); await Editor.close(); toast(`Saved${more.length ? `, with ${more.join(' and ')}` : ''}.${none ? ' No words were found on it.' : ScanKit.left(left)}`);
  },
  /** Opened to read a page: saved, and straight on to the reading. */
  async read() { if (!this.pages.length) return toast('Take a picture first'); await this.idle(); Editor.dirty = true; await Editor.save(); OcrFlow.straightTo = this.after === 'table' ? 'table' : null; return OcrFlow.run(this.pages.map(p => p.blob), Editor.rec); },

  /** The PDF that was chosen, with the new pages in it. Its own pages stay exactly as they are. */
  async join() {
    const { PDFDocument } = PdfOps.lib, doc = await PDFDocument.load(this.into.bytes.slice(), { ignoreEncryption: true }), add = await PDFDocument.load(await (await this.sheet()).arrayBuffer()), n = doc.getPageCount(), at = { start: 0, mid: this.into.after }[this.into.at] ?? n, list = await doc.copyPages(add, add.getPageIndices()); list.forEach((p, i) => doc.insertPage(at + i, p)); return new Blob([await doc.save()], { type: 'application/pdf' });
  },
  sheet() { return ScanKit.pdf(this.pages.map(p => this.withWords ? p : { ...p, words: null }), { size: this.size, title: $('#editor-title')?.value.trim() }); },
  async serialize() { await this.idle(); if (this.joined) return this.joined; if (!this.pages.length) return new Blob([], { type: 'application/pdf' }); return this.sheet(); },
  /* The pages stay beside the PDF so their words can be read later. One that was taken out must not stay behind. */
  async afterSave(rec) { if (this.joined) return Storage.trimAux(rec.id, 'page', 0); for (const [i, p] of this.pages.entries()) if (!p.kept) { await Storage.saveAux(rec.id, `page${i}`, p.blob); p.kept = true; } await Storage.trimAux(rec.id, 'page', this.pages.length); },
  thumb() { return this.pages[0]?.tiny || null; },
  props() { return { ...(Editor.rec?.props || {}), pages: this.pages.length, mode: this.mode }; },
  destroy() { this.stop(); this.edge?.im?.close?.(); this.edge = null; this.pages.forEach(p => this.free(p)); this.pages = []; document.removeEventListener('visibilitychange', this.seen); window.removeEventListener('resize', this.sized); clearTimeout(this.slide); }
});
