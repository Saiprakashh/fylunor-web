/* The studio signature's mark, seated against the text it sits beside.
   ------------------------------------------------------------------
   Three things here are measured rather than declared, because each one was
   got wrong by declaring it and only showed up on a handset:

   1. An Android WebView applies the system font scale to TEXT ONLY. A size
      declared 12.5px can render at 10px or 15px, while `em` and `rem` on a
      neighbouring box resolve against the DECLARED size and do not move at
      all. So a mark sized in px or em beside scaled text gives a ratio that
      changes per handset. The rendered size has to be read back with
      getComputedStyle, which is the one number that reflects the zoom.

   2. Centring the mark's box against the text's box seats it too low, because
      "lyvorianstudio" has a descender and the box includes it. The mark should
      sit on the body of the word — ascender to baseline — so it is seated from
      the real ascent, which only TextMetrics knows.

   3. The gap is a ratio of the text size, not a constant, or it grows and
      shrinks out of proportion with the zoom.

   The CSS carries sane pre-script values, so the lockup is never visibly wrong
   on the first frame; this only sharpens it. */
const StudioCredit = {
  MARK_TO_ASCENT: 1.5,   // the mark overhangs ascender and baseline equally
  GAP_TO_FONT: 0.45,

  /* One canvas, reused: measuring is cheap, creating canvases is not. */
  _ctx: null,
  ctx() {
    if (!this._ctx) this._ctx = document.createElement('canvas').getContext('2d');
    return this._ctx;
  },

  /* The ascent of the actual rendered word, in the actual rendered font. */
  ascentOf(el, size) {
    const cs = getComputedStyle(el);
    const ctx = this.ctx();
    ctx.font = `${cs.fontWeight} ${size}px ${cs.fontFamily}`;
    const m = ctx.measureText(el.textContent || 'lyvorianstudio.co.in');
    /* actualBoundingBoxAscent is the ink above the baseline. Where a WebView
       does not supply it, 0.72 of the size is the fallback — close enough that
       nobody would see the difference, and far better than the full box. */
    const a = m.actualBoundingBoxAscent;
    return (typeof a === 'number' && a > 0) ? a : size * 0.72;
  },

  size() {
    document.querySelectorAll('.studio-credit-lockup').forEach(lockup => {
      const name = lockup.querySelector('.studio-credit-name');
      const mark = lockup.querySelector('.studio-credit-mark');
      if (!name || !mark) return;

      /* The rendered size, not the declared one — see note 1. */
      const size = parseFloat(getComputedStyle(name).fontSize);
      if (!size) return;

      const ascent = this.ascentOf(name, size);
      const height = ascent * this.MARK_TO_ASCENT;

      lockup.style.setProperty('--mark-h', `${height.toFixed(2)}px`);
      lockup.style.setProperty('--mark-gap', `${(size * this.GAP_TO_FONT).toFixed(2)}px`);
      /* Baseline-aligned, then pushed down by half the overhang, which centres
         the mark on the body of the word — see note 2. */
      lockup.style.setProperty('--mark-seat', `${((height - ascent) / 2).toFixed(2)}px`);
    });
  },

  init() {
    this.size();
    /* The web font lands after first paint and changes the ascent, and the
       user can change the text size while the app is open. */
    document.fonts?.ready.then(() => this.size());
    window.addEventListener('resize', () => this.size());
  }
};

document.addEventListener('DOMContentLoaded', () => StudioCredit.init());
