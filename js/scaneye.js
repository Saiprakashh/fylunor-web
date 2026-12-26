/* Fylunor — the eye of the scanner: what the phone itself can do for a sharp page.
 *
 *   hand     the gyroscope and the motion sensor: how much the phone shakes now
 *   zoom     the camera's own zoom, or the middle of its picture where it has none
 *   focus    on the place that is tapped, or on the page when it came out soft
 *   quick    a shorter exposure while the hand is not calm, so that less is smeared
 *   best     several pictures at the calmest moments, and only the sharpest is kept
 *
 * Nothing the sensors say is stored or sent. They are heard only while the camera is on.
 * js/editors/scan.js holds the camera; the dots are judged in js/scanwork.js.
 */
const ScanEye = {
  CALM: 3.2, WILD: 16, // degrees in a second: under the first nothing smears, over the second everything does

  /* ================= the hand ================= */
  hand: { has: false, rate: 0, most: 0, at: 0 },
  feel() {
    this.rest(); const H = this.hand; Object.assign(H, { has: false, rate: 0, most: 0, at: 0 }); let was = null;
    this.ear = e => {
      const r = e.rotationRate, a = e.accelerationIncludingGravity, now = performance.now(); let turn = r && r.alpha !== null ? Math.hypot(r.alpha, r.beta, r.gamma) : NaN;
      // A push sideways smears too. It is told in the same measure, as if the page were an arm's length away. A phone without a gyroscope has only this.
      let push = 0; if (a && a.x !== null) { const g = [a.x, a.y, a.z]; if (was) push = Math.hypot(g[0] - was[0], g[1] - was[1], g[2] - was[2]) * (Number.isNaN(turn) ? 9 : 3); was = g; } if (Number.isNaN(turn)) { if (!was) return; turn = 0; }
      const v = Math.max(turn, push), k = Math.min(1, (now - (H.at || now)) / 90 || .2); H.has = true; H.at = now; H.rate = v > H.rate ? v : H.rate + (v - H.rate) * k; H.most = Math.max(H.most, v);
    };
    const on = () => this.ear && addEventListener('devicemotion', this.ear); if (typeof DeviceMotionEvent === 'undefined') return; on();
  },
  rest() { if (this.ear) removeEventListener('devicemotion', this.ear); this.ear = null; this.hand.has = false; },
  /** Whether the sensors were heard just now. Without them the picture alone must tell. */
  get felt() { return this.hand.has && performance.now() - this.hand.at < 600; },
  get shaking() { return this.felt && this.hand.rate > this.WILD; },
  /** Waits for a calm moment, but not for ever. A hand trembles; between two trembles it is still. */
  async quiet(ms) { const end = performance.now() + ms; while (this.felt && this.hand.rate > this.CALM && performance.now() < end) await new Promise(r => setTimeout(r, 12)); return !this.felt || this.hand.rate <= this.CALM; },

  /* ================= the camera ================= */
  track: null, video: null, can: {}, cut: 1, at: 1, noPhoto: false, farPhoto: false,
  open(track, video) { this.track = track; this.video = video; this.can = track.getCapabilities?.() || {}; this.cut = 1; this.dim = false; this.told = false; this.want = {}; this.set({ focusMode: 'continuous' }, 'focusMode'); this.zoom(this.at, true); this.feel(); },
  close() { this.rest(); clearTimeout(this.back); this.track = null; this.can = {}; },
  /** Android names what the camera can do only once it has been running for a moment. */
  again() { if (!this.track) return; const had = this.can.zoom, now = this.track.getCapabilities?.() || {}; this.can = now; if (!had && now.zoom) this.zoom(this.at, true); if (!this.told) { this.told = true; this.set({ focusMode: 'continuous' }, 'focusMode'); } },
  /** A camera forgets what it is not told again: the light would go out with every step of the zoom. So all that is wanted is sent each time. */
  want: {},
  tell(v, once = {}) { const all = { ...this.want, ...v }; if (!this.track) return Promise.reject(new Error('The camera is off')); return this.track.applyConstraints({ advanced: [{ ...all, ...once }] }).then(() => { this.want = { ...this.want, ...v }; return true; }); },
  set(v, need) { const c = this.can[need]; if (!this.track || !c || (Array.isArray(c) && !c.includes(v[need]))) return Promise.resolve(false); return this.tell(v).catch(() => false); },

  /** From how far to how far. The camera's own zoom where there is one; otherwise up to three times, by using the middle of the picture. */
  get reach() { const z = this.can.zoom; return z && z.max > z.min * 1.2 ? { own: true, min: z.min, max: Math.min(z.max, Math.max(z.min, 1) * 8) } : { own: false, min: 1, max: 3 }; },
  zoom(k, now = false) {
    const { own, min, max } = this.reach; this.at = Math.round(Math.max(min, Math.min(max, k)) * 100) / 100; this.cut = own ? 1 : this.at; if (own) { const go = async () => { if (this.busy) { this.more = true; return; } this.busy = true; do { this.more = false; await this.set({ zoom: this.at }, 'zoom'); } while (this.more); this.busy = false; }; if (this.at !== 1 || !now || min > 1) go(); } return this.at;
  },
  /** @param x,y 0 to 1 in what is seen */
  focus(x, y) {
    const m = this.can.focusMode || [], one = m.includes('single-shot') ? 'single-shot' : ''; if (!this.track || !(this.can.pointsOfInterest || one)) return Promise.resolve(false); const c = this.cut, at = v => Math.max(0, Math.min(1, .5 + (v - .5) / c));
    clearTimeout(this.back); this.back = setTimeout(() => this.set({ focusMode: 'continuous' }, 'focusMode'), 4000); return this.tell({}, { pointsOfInterest: [{ x: at(x), y: at(y) }], ...(one ? { focusMode: one } : {}) }).catch(() => false);
  },
  /** Less light for a shorter time. The page is made bright again afterwards, a smear cannot be mended. */
  quick(on) { const e = this.can.exposureCompensation; if (!e || on === Boolean(this.dim)) return; this.dim = on; this.set({ exposureCompensation: on ? Math.max(e.min, -1) : 0 }, 'exposureCompensation'); },

  /* ================= pictures ================= */
  /** What is seen, into a canvas of any size. */
  size(k = 1) { const v = this.video; return [Math.max(1, Math.round(v.videoWidth / this.cut * k)), Math.max(1, Math.round(v.videoHeight / this.cut * k))]; },
  draw(g, w, h, src = this.video) { const W = src.videoWidth || src.width, H = src.videoHeight || src.height, c = this.cut; g.drawImage(src, W * (1 - 1 / c) / 2, H * (1 - 1 / c) / 2, W / c, H / c, 0, 0, w, h); },
  frame(side = 0) { const [w, h] = this.size(), k = side ? Math.min(1, side / Math.max(w, h)) : 1, c = Pic.canvas(Math.round(w * k), Math.round(h * k)); this.draw(c.getContext('2d', { willReadFrequently: Boolean(side) }), c.width, c.height); return c; },
  /** Very small and without its light, to see whether two pictures show the same thing. */
  tiny(src) { const c = Pic.canvas(24, 24), g = c.getContext('2d', { willReadFrequently: true }), m = Pic.canvas(96, 96), mg = m.getContext('2d'); mg.imageSmoothingQuality = 'high'; src === this.video ? this.draw(mg, 96, 96) : mg.drawImage(src, 0, 0, 96, 96); g.imageSmoothingQuality = 'high'; g.drawImage(m, 0, 0, 24, 24); const d = g.getImageData(0, 0, 24, 24).data, t = Array.from({ length: 576 }, (_, i) => ScanWork.lum(d, i * 4)), mean = t.reduce((a, b) => a + b) / 576, dev = Math.sqrt(t.reduce((a, b) => a + (b - mean) ** 2, 0) / 576) || 1; return t.map(v => (v - mean) / dev); },
  alike(a, b) { return a.reduce((s, v, i) => s + v * b[i], 0) / 576; },
  /** A real photo from the camera, or null when it has none to give or gives another view than the video. */
  async still() {
    const { video: v, track } = this; if (!('ImageCapture' in window) || this.noPhoto || track?.readyState !== 'live' || (this.farPhoto && this.at > 1.02)) return null;
    try {
      const seen = this.tiny(v), b = await Promise.race([new ImageCapture(track).takePhoto(), new Promise((_, no) => setTimeout(() => no(new Error('slow')), 2500))]); if (!(b?.size > 2000)) throw new Error('empty'); let im = await createImageBitmap(b), blob = b;
      if (Math.max(im.width, im.height) < Math.max(v.videoWidth, v.videoHeight) * .9 || (im.width > im.height) !== (v.videoWidth > v.videoHeight)) { im.close(); throw new Error('small'); }
      if (this.cut > 1) { const c = Pic.canvas(im.width / this.cut, im.height / this.cut); this.draw(c.getContext('2d'), c.width, c.height, im); im.close(); im = c; blob = await canvasBlob(c, 'image/jpeg', .94); }
      // Some phones take the photo without the zoom. Then the video is the better picture.
      if (this.reach.own && this.at > 1.02 && this.alike(seen, this.tiny(im)) < .6 && this.alike(this.tiny(v), this.tiny(im)) < .6) { im.close?.(); this.farPhoto = true; return null; }
      return { blob, im, same: Math.abs(Math.log((im.width / im.height) / (v.videoWidth / v.videoHeight))) < .03 };
    } catch { this.noPhoto = true; return null; }
  },
  /** How sharp the page in a picture is, from 0 to about 1. */
  async judge(src, q) { const im = ScanKit.dots(src, 1700); return ScanKit.run('clear', im, q || ScanKit.WHOLE).catch(() => 1); },
  /**
   * The sharpest of a few pictures. The first one that is sharp ends it, so a calm hand waits for nothing.
   * @param q where the page is, as far as is known  @param go false once nobody waits for it any more
   */
  async best(q, { wait = 700, tries = 3, go = () => true, say = () => {} } = {}) {
    let top = null; const end = performance.now() + 5200; const keep = x => { if (!top || x.sharp > top.sharp + .02) { top?.im.close?.(); top = x; } else x.im.close?.(); };
    for (let n = 0; n < tries && go() && (!top || performance.now() < end); n++) {
      const calm = await this.quiet(n ? 900 : wait); this.hand.most = 0; const p = await this.still(); if (!go()) { p?.im.close?.(); break; }
      if (p) { keep({ ...p, sharp: await this.judge(p.im, p.same ? q : null) }); }
      else { // the video gives many pictures for nothing: four of them, each at a calm moment
        for (let k = 0; k < 4 && go(); k++) { if (k) { await new Promise(r => setTimeout(r, 45)); await this.quiet(160); } const c = this.frame(); keep({ blob: null, im: c, same: true, sharp: await this.judge(c, q) }); if (top.sharp >= .9) break; }
      }
      if (!top || top.sharp >= .72) break; if (n === 0) say('Once more, to make it sharp'); if (calm || !this.felt) { const c = q ? [0, 1].map(i => q.reduce((s, v) => s + v[i], 0) / 4) : [.5, .5]; if (await this.focus(...c)) await new Promise(r => setTimeout(r, 450)); } else this.quick(true);
    }
    if (top && !top.blob) top.blob = await canvasBlob(top.im, 'image/jpeg', .94); return top;
  }
};
