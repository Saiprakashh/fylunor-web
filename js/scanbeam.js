/* Fylunor — what scanning looks like: the beam of light that runs over the paper.
 *
 *   looking   a frame of the paper's shape with the beam gliding in it, slowly
 *   found     the frame jumps to the paper, everything round it grows dark
 *   held      the beam runs faster and a white line goes round the paper; when
 *             it is closed, the picture is taken
 *
 * Used wherever the camera looks for paper: the scanner (js/editors/scan.js)
 * and the tools that read a sheet or a code (js/codetools.js). Only drawing is
 * done here. Where the paper is, js/scanwork.js finds out.
 */
const ScanBeam = {
  LIGHT: '85,226,193',
  calm: () => matchMedia('(prefers-reduced-motion: reduce)').matches,
  /** The shape shown while nothing is found yet, in the middle of the picture. @param r width for height */
  guide({ x, y, w, h }, r = .72) { const k = Math.min(w * .82 / r, h * .8), a = k * r / 2, b = k / 2, cx = x + w / 2, cy = y + h * .49; return [[cx - a, cy - b], [cx + a, cy - b], [cx + a, cy + b], [cx - a, cy + b]]; },
  /**
   * Draws until `look` gives null.
   * @param look () => { box: where the picture lies, q: corners in dots or null, hold: 0 to 1, off: true to draw nothing, r: shape of the frame }
   */
  run(canvas, look) {
    const g = canvas.getContext('2d'), calm = this.calm(); let cur = null, was = 0, s = 0, sure = 0, on = 0, hold = 0;
    const step = now => {
      const v = look(); if (!v) return; requestAnimationFrame(step); const W = canvas.clientWidth, H = canvas.clientHeight, z = Math.min(2, devicePixelRatio || 1), dt = Math.min(60, now - (was || now)); was = now; if (!W || !H) return;
      if (canvas.width !== Math.round(W * z) || canvas.height !== Math.round(H * z)) { canvas.width = Math.round(W * z); canvas.height = Math.round(H * z); } g.setTransform(z, 0, 0, z, 0, 0); g.clearRect(0, 0, W, H);
      const ease = (a, b, ms) => calm ? b : a + (b - a) * (1 - Math.exp(-dt / ms)); on = ease(on, v.off ? 0 : 1, 90); if (on < .02 || !v.box.w) { cur = null; return; }
      const to = v.q || this.guide(v.box, v.r); cur = cur ? cur.map((c, i) => [ease(c[0], to[i][0], 75), ease(c[1], to[i][1], 75)]) : to.map(c => [...c]); sure = ease(sure, v.q ? 1 : 0, 130); hold = v.hold > hold ? ease(hold, v.hold, 60) : v.hold || 0; s = (s + dt / (v.hold ? 1250 : v.q ? 1900 : 2900)) % 2;
      g.globalAlpha = on; this.paper(g, cur, v.box, { sure, hold, at: calm ? null : s });  g.globalAlpha = 1;
    }; requestAnimationFrame(step);
  },
  /** One picture of it. @param at where the beam is: 0 to 1 on the way down, 1 to 2 on the way up, null for none */
  paper(g, P, box, { sure = 1, hold = 0, at = null }) {
    const C = this.LIGHT, a0 = g.globalAlpha, path = () => { g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.closePath(); }, mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; g.lineJoin = g.lineCap = 'round';
    if (sure > .02) { g.beginPath(); g.rect(box.x, box.y, box.w, box.h); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...p)); g.closePath(); g.fillStyle = `rgba(2,18,17,${(.46 * sure).toFixed(3)})`; g.fill('evenodd'); path(); g.lineWidth = 2; g.strokeStyle = `rgba(${C},${(.85 * sure).toFixed(3)})`; g.stroke(); }
    if (at !== null) {
      const down = at < 1, t = .5 - .5 * Math.cos(Math.PI * (down ? at : 2 - at)), tail = Math.max(0, Math.min(1, t + (down ? -.2 : .2))), L = mix(P[0], P[3], t), R = mix(P[1], P[2], t), l = mix(P[0], P[3], tail), r = mix(P[1], P[2], tail), m = mix(L, R, .5), n = mix(l, r, .5), glow = .5 + .5 * sure;
      if (Math.hypot(m[0] - n[0], m[1] - n[1]) > 1) { const f = g.createLinearGradient(...m, ...n); f.addColorStop(0, `rgba(${C},${.42 * glow})`); f.addColorStop(1, `rgba(${C},0)`); g.beginPath(); g.moveTo(...L); g.lineTo(...R); g.lineTo(...r); g.lineTo(...l); g.closePath(); g.fillStyle = f; g.fill(); }
      for (const [w, c] of [[13, `rgba(${C},${.2 * glow})`], [6, `rgba(${C},${.55 * glow})`], [2, `rgba(235,255,249,${.95 * glow})`]]) { g.beginPath(); g.moveTo(...L); g.lineTo(...R); g.lineWidth = w; g.strokeStyle = c; g.stroke(); }
    }
    P.forEach((p, i) => { const far = j => { const q = P[j], d = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return mix(p, q, Math.min(.3, 30 / d)); }; g.beginPath(); g.moveTo(...far((i + 3) % 4)); g.lineTo(...p); g.lineTo(...far((i + 1) % 4)); g.lineWidth = 5; g.strokeStyle = sure > .5 ? '#55E2C1' : 'rgba(247,255,252,.9)'; g.stroke(); });
    if (hold > .01) { const len = P.map((p, i) => Math.hypot(P[(i + 1) % 4][0] - p[0], P[(i + 1) % 4][1] - p[1])), all = len.reduce((a, b) => a + b, 0); path(); g.setLineDash([all * Math.min(1, hold), all]); g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke(); g.setLineDash([]); } g.globalAlpha = a0;
  }
};
