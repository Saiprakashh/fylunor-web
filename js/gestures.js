/* Swipe gestures.
   ------------------------------------------------------------------
   One recogniser for the whole app, rather than a touch handler per
   feature. Everything that swipes — the sheet, a file card, the tab
   strip, the slide stage, the back edge — goes through Gesture.swipe.

   Two things here are not optional, both learned the hard way:

   1. touch-action, and WHERE it may be set. An Android WebView fires
      pointercancel partway through a drag whenever touch-action still
      permits scrolling on the axis being dragged, so the cross axis
      wants pinning (pan-y for a horizontal swipe, pan-x for a vertical
      one). But touch-action is enforced along the whole ancestor chain,
      not inherited and not overridable by a child: pinning it on a
      container silently forbids that axis for everything inside. Setting
      pan-y on <body> for the edge swipe killed horizontal scrolling in
      the recents strip and the filter chips app-wide, and pan-x on the
      sheet stopped the sheet scrolling its own contents.
      So `lock` is opt-in per use, and belongs only on an element that
      has nothing scrollable beneath it on that axis.

   2. Direction lock. The app scrolls vertically everywhere and
      horizontally in the recents strip and the filter chips. A swipe
      must not fire while someone is scrolling, so nothing happens
      until the finger has moved far enough to say which axis it meant,
      and the gesture is abandoned if that axis is the wrong one. */

const Gesture = {
  /* Minimum travel before a direction is decided. Below this a touch is
     still a tap or the very start of a scroll. */
  LOCK: 10,

  /* How far a finger must travel for the swipe to count, and how fast a
     short flick may be instead. A flick that never reaches the distance
     still reads as deliberate when it is quick. */
  DIST: 56,
  FLICK_MS: 300,
  FLICK_DIST: 24,

  reduced() {
    return document.documentElement.dataset.motion === 'reduced'
        || matchMedia('(prefers-reduced-motion: reduce)').matches;
  },

  /* Walk up from the touch and ask whether anything under the finger can
     scroll along this axis in the direction being dragged. If something
     can, it owns the gesture — a swipe that steals the recents strip's
     scroll would make the strip unusable. */
  scrollableUnder(from, stop, axis, delta) {
    for (let el = from; el && el !== stop; el = el.parentElement) {
      if (!(el instanceof Element)) continue;
      const st = getComputedStyle(el);
      if (axis === 'x') {
        const can = /(auto|scroll)/.test(st.overflowX) && el.scrollWidth > el.clientWidth + 1;
        if (can && ((delta < 0 && el.scrollLeft < el.scrollWidth - el.clientWidth - 1) ||
                    (delta > 0 && el.scrollLeft > 1))) return true;
      } else {
        const can = /(auto|scroll)/.test(st.overflowY) && el.scrollHeight > el.clientHeight + 1;
        if (can && ((delta < 0 && el.scrollTop < el.scrollHeight - el.clientHeight - 1) ||
                    (delta > 0 && el.scrollTop > 1))) return true;
      }
    }
    return false;
  },

  /* Text selection, form fields and the signature pad all want the raw
     pointer. A swipe must never be read out of one. */
  inert(target) {
    return !!target.closest?.(
      'input, textarea, select, [contenteditable=""], [contenteditable="true"], canvas, .sign-pad, .no-swipe'
    );
  },

  /**
   * axis      'x' | 'y'
   * edge      optional: only start within this many px of the left edge
   * guard     optional (ev) => boolean — false to refuse the gesture
   * onMove    optional (delta, ev) — follow the finger
   * onEnd     (dir, delta) — dir is -1/1 when it passed, 0 when it did not
   */
  swipe(el, { axis = 'x', edge = 0, guard = null, onMove = null, onEnd, lock = false }) {
    if (!el) return () => {};

    /* See note 1 at the top. Only where the element owns its axis outright;
       on a container this would disable scrolling for its whole subtree. */
    if (lock) el.style.touchAction = axis === 'x' ? 'pan-y' : 'pan-x';

    let id = null, x0 = 0, y0 = 0, t0 = 0, locked = null, active = false, last = 0;

    const down = ev => {
      if (id !== null || !ev.isPrimary) return;
      if (this.inert(ev.target)) return;
      if (edge && ev.clientX > edge) return;
      if (guard && !guard(ev)) return;
      id = ev.pointerId; x0 = ev.clientX; y0 = ev.clientY; t0 = Date.now();
      locked = null; active = false; last = 0;
    };

    const move = ev => {
      if (ev.pointerId !== id) return;
      const dx = ev.clientX - x0, dy = ev.clientY - y0;

      if (!locked) {
        if (Math.hypot(dx, dy) < this.LOCK) return;
        locked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        if (locked !== axis) { id = null; return; }          // a scroll, not a swipe
        const d = axis === 'x' ? dx : dy;
        if (this.scrollableUnder(ev.target, el, axis, d)) { id = null; return; }
        active = true;
        el.setPointerCapture?.(ev.pointerId);
      }
      if (!active) return;
      ev.preventDefault();
      last = axis === 'x' ? dx : dy;
      onMove?.(last, ev);
    };

    /* One rule for both endings. A swipe counts if the finger went far
       enough, or if it went a short way fast — a flick. */
    const decide = d =>
      Math.abs(d) > this.DIST ||
      (Date.now() - t0 < this.FLICK_MS && Math.abs(d) > this.FLICK_DIST);

    const up = ev => {
      if (ev.pointerId !== id) return;
      const d = axis === 'x' ? ev.clientX - x0 : ev.clientY - y0;
      const passed = active && decide(d);
      id = null; locked = null;
      if (active) { active = false; onEnd(passed ? Math.sign(d) : 0, d); }
    };

    /* The WebView cancels a drag partway through whenever it decides the
       touch might scroll — which, on any element we are not allowed to pin
       touch-action on, is most of them. Treating that as "nothing happened"
       made the tab swipe simply not work on the device while passing every
       test in a desktop browser. A cancel that arrives after the finger has
       already travelled far enough — or fast enough — is a completed swipe,
       so it is judged by exactly the same rule as a finger lifted normally.
       🔴 Measured on an S10+: the WebView cancels a tab swipe at about 44px,
       under the 56px distance threshold, so distance alone never fires. The
       flick rule is what actually carries it. */
    const cancel = ev => {
      if (ev.pointerId !== id) return;
      const d = last;
      id = null; locked = null;
      if (!active) return;
      active = false;
      onEnd(decide(d) ? Math.sign(d) : 0, d);
    };

    el.addEventListener('pointerdown', down, { passive: true });
    el.addEventListener('pointermove', move, { passive: false });
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', cancel);

    return () => {
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
      if (lock) el.style.touchAction = '';
    };
  }
};
