/* Fylunor — choosing the part of a picture to keep.
 *
 * Used by the document editor, the image editor and the photo maker. It only
 * says which part was chosen; whoever asked does the cutting.
 */

const Cropper = {
  /**
   * @param src    a picture's address
   * @param sel    the part already chosen, in shares of the turned picture
   * @param ratio  the shape to start with, 0 for any
   * @param lock   true when that shape is the only one allowed
   * @param face   draw a guide for a face
   * @returns { sel, turn, size } or null when cancelled
   */
  open({ src: orig, sel: from = null, ratio = 0, lock = false, face = false, turns = true, title = 'Crop picture', sub = 'Drag the corners to keep the part you want.' }) {
   return new Promise(async done => {
    const sel = { x: 0, y: 0, w: 1, h: 1, ...from };
    let turn = 0, url = orig, busy = false;
    const size = await new Promise(r => { const i = new Image(); i.onload = () => r([i.naturalWidth || 1, i.naturalHeight || 1]); i.onerror = () => r([1, 1]); i.src = orig; });
    const shape = () => turn % 2 ? size[1] / size[0] : size[0] / size[1];
    Sheet.open(`
      <h2 id="sheet-title">${esc(title)}</h2>
      <p class="sheet-sub">${esc(sub)}</p>
      <div class="cr-room no-swipe"><div class="cr-stage" id="cr-stage"><img id="cr-img" src="${orig}" alt="" draggable="false">
        <div class="cr-box${face ? ' is-face' : ''}" id="cr-box" tabindex="0" role="group" aria-label="The part to keep. Arrow keys move it, Shift and arrow keys change its size">
          ${['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se'].map(k => `<i data-h="${k}"></i>`).join('')}</div></div></div>
      ${!turns ? '' : `<div class="dp-row cr-row">
        <button type="button" class="dp-chip" data-turn="-1">${icon('i-turn-l')}Turn left</button>
        <button type="button" class="dp-chip" data-turn="1">${icon('i-turn-r')}Turn right</button>
      </div>`}
      ${lock ? '' : `<div class="dp-row cr-row">${[[0, 'Free'], [1, 'Square'], [4 / 3, '4:3'], [3 / 4, '3:4'], [16 / 9, '16:9']].map(([v, l]) => `<button type="button" class="dp-chip" data-ratio="${v}">${l}</button>`).join('')}</div>`}
      <button type="button" class="btn btn-primary" style="margin-top:var(--s4)" id="cr-ok">Done</button>
      <button type="button" class="btn btn-ghost" style="margin-top:var(--s2)" id="cr-no">Cancel</button>`);
    const stage = $('#cr-stage'), box = $('#cr-box');
    const draw = () => {
      stage.style.setProperty('--shape', shape());
      Object.assign(box.style, { left: `${sel.x * 100}%`, top: `${sel.y * 100}%`, width: `${sel.w * 100}%`, height: `${sel.h * 100}%` });
      box.classList.toggle('is-fixed', Boolean(ratio));
      for (const b of $$('[data-ratio]')) { const on = +b.dataset.ratio === ratio; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
    };
    /* `k` is the shape asked for, seen in shares of this picture. */
    const fit = () => {
      if (!ratio) return;
      const k = ratio / shape(), cx = sel.x + sel.w / 2, cy = sel.y + sel.h / 2;
      let w = Math.max(sel.w, sel.h * k), h = w / k;
      const s = Math.min(1, 1 / w, 1 / h); w *= s; h *= s;
      Object.assign(sel, { w, h, x: Math.max(0, Math.min(1 - w, cx - w / 2)), y: Math.max(0, Math.min(1 - h, cy - h / 2)) });
    };
    const pull = (was, h, dx, dy) => {
      const lo = .06, lim = (v, a, b) => Math.max(a, Math.min(b, v));
      if (h === 'move') return Object.assign(sel, { ...was, x: lim(was.x + dx, 0, 1 - was.w), y: lim(was.y + dy, 0, 1 - was.h) });
      let l = was.x, t = was.y, r = was.x + was.w, b = was.y + was.h;
      if (h.includes('w')) l = lim(l + dx, 0, r - lo); if (h.includes('e')) r = lim(r + dx, l + lo, 1);
      if (h.includes('n')) t = lim(t + dy, 0, b - lo); if (h.includes('s')) b = lim(b + dy, t + lo, 1);
      if (ratio) {                                        // the far corner stays where it is
        const k = ratio / shape(), roomW = h.includes('w') ? r : 1 - l, roomH = h.includes('n') ? b : 1 - t;
        let w = Math.max(r - l, (b - t) * k); w = Math.min(w, roomW, roomH * k);
        if (h.includes('w')) l = r - w; else r = l + w;
        if (h.includes('n')) t = b - w / k; else b = t + w / k;
      }
      Object.assign(sel, { x: l, y: t, w: r - l, h: b - t });
    };
    stage.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });
    stage.addEventListener('pointerdown', e => {
      const h = e.target.dataset.h || (e.target === box ? 'move' : '');
      if (!h || !e.isPrimary) return;
      e.preventDefault(); e.stopPropagation();
      const was = { ...sel }, R = stage.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
      try { stage.setPointerCapture(e.pointerId); } catch { /* moves still arrive over the picture */ }
      const move = m => { if (m.pointerId !== e.pointerId) return; pull(was, h, (m.clientX - x0) / R.width, (m.clientY - y0) / R.height); draw(); };
      const end = m => { if (m.pointerId !== e.pointerId) return; for (const [t, f] of [['pointermove', move], ['pointerup', end], ['pointercancel', end]]) stage.removeEventListener(t, f); };
      stage.addEventListener('pointermove', move); stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
    });
    box.addEventListener('keydown', e => {
      const d = { ArrowLeft: [-.02, 0], ArrowRight: [.02, 0], ArrowUp: [0, -.02], ArrowDown: [0, .02] }[e.key];
      if (d) { e.preventDefault(); pull({ ...sel }, e.shiftKey ? 'se' : 'move', ...d); draw(); }
    });
    for (const b of $$('[data-ratio]')) b.addEventListener('click', () => { ratio = +b.dataset.ratio; fit(); draw(); });
    for (const b of $$('[data-turn]')) b.addEventListener('click', async () => {
      if (busy) return;
      busy = true;
      try {
        const by = +b.dataset.turn, { x, y, w, h } = sel;
        turn = (turn + by + 4) % 4;
        url = turn ? await DocHtml.cut(orig, { turn }) : orig;
        // The part chosen turns with the picture.
        Object.assign(sel, by > 0 ? { x: 1 - y - h, y: x, w: h, h: w } : { x: y, y: 1 - x - w, w: h, h: w });
        $('#cr-img').src = url; fit(); draw();
      } finally { busy = false; }
    });
    $('#cr-ok').addEventListener('click', () => { if (busy) return; Sheet.close(); done({ sel, turn, size }); });
    $('#cr-no').addEventListener('click', () => { Sheet.close(); done(null); });
    if (ratio && !from) fit();
    draw();
   });
  }
};
