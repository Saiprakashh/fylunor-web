/* Fylunor — putting shapes and text boxes on the page, and changing them.
 *
 * Part of the document editor (js/editors/doc.js), which takes these in as its
 * own. What they are, and how they are drawn, is js/docshape.js.
 *
 * A shape is picked like a picture and has handles round it. A text box is
 * picked by writing in it. Dragging either one lifts it off the line, because
 * that is what a drag asks for; Place puts it back.
 */
const DocShapeTools = {
  shp: null,

  /** What the Style and Place panels are about. */
  obj() {
    if (this.shp && !this.el.contains(this.shp)) this.shp = null;
    return this.shp || this.here('table.bx');
  },
  holder(o) { return o.tagName === 'TABLE' ? o : o.closest('p.free'); },
  /** The side it leans on while it stands in the line. */
  leans(o, s = DocShape.read(o)) {
    if (s.free) return 'left';
    if (s.k === 'box') return s.at;
    const at = getComputedStyle(this.up(o, this.LEAF) || this.el).textAlign;
    return { center: 'center', right: 'right', end: 'right' }[at] || 'left';
  },

  /** Where the text column is on the screen, and how big a point is there. */
  colBox() {
    const r = this.el.getBoundingClientRect(), cs = getComputedStyle(this.el), k = r.width / this.el.offsetWidth || 1, l = parseFloat(cs.paddingLeft) * k, e = parseFloat(cs.paddingRight) * k;
    return { left: r.left + l, width: r.width - l - e, pt: k * 4 / 3 };
  },

  syncShapes(all = false) {
    const face = DocHtml.page(this.page).font, cs = getComputedStyle(this.el);
    this.el.style.setProperty('--side', `${(parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0)}px`);
    all ||= face !== this.shapeFace; this.shapeFace = DocShape.face = face;
    for (const n of this.el.querySelectorAll('.shp')) {
      const p = n.closest('p.free');
      if (p) { if (p.contentEditable !== 'false') p.contentEditable = 'false'; } else if (n.contentEditable !== 'false') n.contentEditable = 'false';
      if (all) DocShape.draw(n);
    }
    if (this.el.lastElementChild?.matches('.free')) { const p = document.createElement('p'); p.innerHTML = '<br>'; this.el.append(p); }
  },

  pick(o) {
    this.pic = this.toc = this.mark = null; this.shp = o;
    this.el.inputMode = 'none';                         // nothing to type yet, so no keyboard
    const r = document.createRange(), host = o.closest('p.free');
    let next = host?.nextElementSibling;
    while (next?.matches('.free')) next = next.nextElementSibling;
    if (host && next) r.selectNodeContents(next); else r.setStartAfter(o);
    r.collapse(true);
    const s = getSelection(); s.removeAllRanges(); s.addRange(r); this.keep();
    this.refresh();
  },

  /** A shape behind the words is under them, so a tap beside the words finds it. */
  under(e) {
    const back = document.elementsFromPoint(e.clientX, e.clientY).find(n => n.closest?.('.free[data-z="back"] .shp'))?.closest('.shp');
    if (!back) return null;
    const box = e.target.closest(this.LEAF), r = document.createRange();
    if (box && box !== this.el) {
      r.selectNodeContents(box);
      for (const q of r.getClientRects()) if (q.width > 1 && e.clientX >= q.left && e.clientX <= q.right && e.clientY >= q.top && e.clientY <= q.bottom) return null;
    }
    return back;
  },

  /* ================= panels ================= */
  /** Small ones of every shape, drawn by the same outlines. */
  shapeTiles() {
    const small = k => {
      const [w0, h0] = DocShape.START[k], w = DocShape.LINES.test(k) ? 30 : h0 > 100 ? 26 : Math.min(32, 2600 / h0), h = DocShape.LINES.test(k) ? 14 : w * h0 / 100, o = DocShape.outline(k, w, h, DocShape.LINES.test(k) ? 3 : 0, 1.4);
      return `<svg viewBox="-1.5 -1.5 ${(w + 3).toFixed(1)} ${(h + 3).toFixed(1)}" style="width:${w + 3}px;height:${h + 3}px;margin-block:${((31 - h) / 2).toFixed(1)}px" aria-hidden="true"><path d="${o.d}" class="${o.open ? 'is-open' : ''}"/>${o.head ? `<path d="${o.head}" class="is-head"/>` : ''}</svg>`;
    };
    return `<p class="dp-label">Shapes</p><div class="dp-tiles dp-shapes">${Object.entries(DocShape.KINDS).filter(([k]) => !DocShape.DATA.test(k)).map(([k, [l]]) =>
      `<button type="button" class="dp-tile" data-doc="shp-add" data-val="${k}">${small(k)}<span>${l}</span></button>`).join('')}</div>`;
  },

  seg(act, list, cur) {
    return `<div class="dp-seg">${list.map(([v, body, l]) => `<button type="button" class="${String(cur) === String(v) ? 'on' : ''}" data-doc="${act}" data-val="${v}" aria-label="${l || body}" aria-pressed="${String(cur) === String(v)}">${body}</button>`).join('')}</div>`;
  },

  shapeLook() {
    const o = this.obj();
    if (!o) return '';
    const s = DocShape.read(o), line = DocShape.LINES.test(s.k), box = s.k === 'box';
    const dots = (act, list, cur) => `<div class="dp-row">${list.map(([v, l]) => `<button type="button" class="dp-dot${v ? '' : ' is-none'}${cur === v ? ' on' : ''}" ${v ? `style="--c:${v}"` : ''} data-doc="${act}" data-val="${v}" aria-label="${l}" aria-pressed="${cur === v}"></button>`).join('')}${this.anyColour(act, list, cur)}</div>`;
    const step = (act, id, v, l) => `<div class="dp-step"><button type="button" class="etool" data-doc="${act}" data-val="-1" aria-label="${l}, less">${icon('i-minus')}</button><output id="${id}">${v}</output><button type="button" class="etool" data-doc="${act}" data-val="1" aria-label="${l}, more">${icon('i-plus')}</button></div>`;
    return `
      ${line ? '' : `<p class="dp-label">Ready-made</p><div class="dp-row is-scroll dp-looks">${DocShape.LOOKS.map(([l, f, e], i) =>
        `<button type="button" data-doc="shp-look" data-val="${i}" aria-label="${l}" style="background:${f || '#fff'};border-color:${e || f};color:${DocShape.on(f)}">Aa</button>`).join('')}</div>
      <p class="dp-label">Fill</p>${dots('shp-fill', DocShape.FILLS, s.fill)}`}
      <p class="dp-label">${line ? 'Colour' : 'Outline'}</p>${dots('shp-line', line ? DocShape.EDGES.slice(1) : DocShape.EDGES, s.line)}
      <div class="dp-two">
        <div><p class="dp-label">Thickness</p>${this.seg('shp-lw', DocShape.WEIGHTS, s.lw)}</div>
        <div><p class="dp-label">Line</p>${this.seg('shp-dash', [[0, 'Solid'], [1, 'Dashed']], s.dash ? 1 : 0)}</div>
        ${box ? `<div><p class="dp-label">Corners</p>${this.seg('shp-round', [[0, 'Square'], [1, 'Rounded']], s.round ? 1 : 0)}</div>` : ''}
        ${line || box ? '' : `<div><p class="dp-label">Size of the words</p>${step('shp-size', 'dp-shp-size', s.size, 'Words')}</div>
        <div><p class="dp-label">Weight of the words</p>${this.seg('shp-bold', [[0, 'Normal'], [1, 'Bold']], s.b ? 1 : 0)}</div>`}
      </div>
      ${line || box ? '' : `<p class="dp-label">Colour of the words</p>${dots('shp-ink', [['', 'To suit the fill'], ['#ffffff', 'White'], ...DOC_COLOURS], s.ink)}`}`;
  },

  shapePlace() {
    const o = this.obj();
    if (!o) return '';
    const s = DocShape.read(o);
    return `
      <div class="dp-two">
        <div><p class="dp-label">Where it stands</p>${this.seg('shp-at', [['line', 'In line'], ['free', 'Anywhere']], s.free ? 'free' : 'line')}</div>
        <div><p class="dp-label">Side</p>${this.seg('shp-side', [['left', icon('i-align-l'), 'Left'], ['center', icon('i-align-c'), 'Centre'], ['right', icon('i-align-r'), 'Right']], s.free ? '' : this.leans(o, s))}</div>
        ${s.free ? `<div><p class="dp-label">Layer</p>${this.seg('shp-layer', [['front', 'Over the words'], ['back', 'Behind']], s.back ? 'back' : 'front')}</div>` : ''}
        <div><p class="dp-label">Width</p><div class="dp-step"><button type="button" class="etool" data-doc="shp-wide" data-val="-1" aria-label="Narrower">${icon('i-minus')}</button><output id="dp-shp-w">${Math.round(s.w)}%</output><button type="button" class="etool" data-doc="shp-wide" data-val="1" aria-label="Wider">${icon('i-plus')}</button></div></div>
      </div>
      <p class="tiny dp-note">${s.free ? 'Drag it where you want it. It moves with the paragraph it sits on. A phone page is narrower than paper, so check the place in Preview.' : 'The words go above and below it. Drag it, or choose Anywhere, to lay it over the page.'}</p>`;
  },

  /** For the toolbar: which of the choices above is in use. */
  shapeNow() {
    const o = this.obj();
    if (!o) return {};
    const s = DocShape.read(o);
    return { 'shp-fill': s.fill, 'shp-line': s.line, 'shp-lw': s.lw, 'shp-dash': s.dash ? 1 : 0, 'shp-round': s.round ? 1 : 0, 'shp-bold': s.b ? 1 : 0, 'shp-ink': s.ink, 'shp-at': s.free ? 'free' : 'line',
             'shp-side': s.free ? '' : this.leans(o, s), 'shp-layer': s.back ? 'back' : 'front', size: s.size, w: s.w };
  },

  /* ================= doing things ================= */
  shapeAct(what, val) {
    if (what === 'shp-add') return this.addShape(val);
    if (what === 'shp-box') return this.addBox();
    if (!this.shp) this.focus();
    const o = this.obj();
    if (!o) return;
    const s = DocShape.read(o), box = s.k === 'box', line = DocShape.LINES.test(s.k), set = c => DocShape.set(o, c);
    // Something with no fill, no outline and no words cannot be seen or found again.
    const seen = c => { const n = { ...s, ...c }; if (!box && !n.text && !n.fill && !n.line) c[what === 'shp-fill' ? 'line' : 'fill'] = what === 'shp-fill' ? '#5b6b69' : '#e3efec'; set(c); };
    switch (what) {
      case 'shp-look': { const [, fill, edge] = DocShape.LOOKS[val]; set({ fill, line: edge, ink: '' }); break; }
      case 'shp-fill': seen({ fill: DocHtml.hex(val) }); break;
      case 'shp-line': seen({ line: DocHtml.hex(val) }); break;
      case 'shp-ink': set({ ink: DocHtml.hex(val) }); break;
      case 'shp-lw': set({ lw: +val, ...(s.line ? {} : { line: '#0b6157' }) }); break;
      case 'shp-dash': set({ dash: val === '1', ...(s.line ? {} : { line: '#0b6157' }) }); break;
      case 'shp-round': set({ round: val === '1' }); break;
      case 'shp-bold': set({ b: val === '1' }); break;
      case 'shp-size': {
        const steps = [6, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 60, 72, 96], to = +val > 0 ? steps.find(x => x > s.size) || 96 : [...steps].reverse().find(x => x < s.size) || 6;
        set({ size: to });
        if (!s.text) toast('Tap Words to put some in first');
        else if (+val > 0 && +o.querySelector('text')?.getAttribute('font-size') < to) toast('That is as big as fits. Make the shape bigger for larger words');
        break;
      }
      case 'shp-wide': { const w = Math.max(box ? 12 : 4, Math.min(100, (Math.round(s.w / 5) + +val) * 5)); set({ w, ...(line && !box ? { h: s.w * s.h / w } : {}) }); this.within(o); this.codeFine(o); break; }
      case 'shp-turn': set({ turn: (s.turn + 1) % DocShape.TURNS[s.k], ...this.turned(s) }); this.within(o); break;
      case 'shp-text': case 'shp-data': return this.shapeWords(o, s);
      case 'shp-at': if ((val === 'free') === s.free) return; if (s.free) this.settle(o); else this.lift(o); this.commit(); return this.openPanel('place');
      case 'shp-side': {
        if (s.free) { set({ x: { left: 0, center: (100 - s.w) / 2, right: 100 - s.w }[val] }); break; }
        if (box) set({ at: val }); else { const p = this.up(o, this.LEAF); if (p) p.style.textAlign = val === 'left' ? '' : val; }
        break;
      }
      case 'shp-layer': set({ back: val === 'back' }); break;
      case 'shp-copy': this.copyShape(o, s); break;
      case 'shp-del': this.dropShape(o); break;
    }
    this.commit();
  },

  /** The box a shape needs once it is turned: its sides change places. */
  turned(s) {
    if (s.k === 'bubble') return {};
    if (!DocShape.LINES.test(s.k)) return { w: Math.max(4, Math.min(100, s.w * s.h / 100)), h: 10000 / s.h };
    const THIN = 2.8, now = s.turn % 4, long = now === 0 ? s.w : now === 2 ? s.w * s.h / 100 : s.w / .7, to = (s.turn + 1) % 4;
    return to === 0 ? { w: Math.min(100, long), h: THIN / Math.min(100, long) * 100 } : to === 2 ? { w: THIN, h: long / THIN * 100 } : { w: long * .7, h: now % 2 ? s.h : 100 };
  },

  addShape(kind) {
    this.closePanel();
    const el = DocShape.make(kind), by = this.shp && !this.shp.closest('.free') && this.shp;
    if (by) by.after(el);                               // beside the one just put in, as in a flow chart
    else { const p = document.createElement('p'); p.append(el); this.putBlocks([p]); }
    this.syncShapes(); this.pick(el); this.commit();
    el.scrollIntoView({ block: 'nearest' });
  },

  addBox() {
    this.closePanel(); this.shp = null;
    const t = DocShape.makeBox();
    this.putBlocks([t]);
    this.caretIn(t.querySelector('p')); this.commit(); this.write();
    t.scrollIntoView({ block: 'nearest' });
  },

  shapeWords(o, s = DocShape.read(o)) {
    if (DocShape.LINES.test(s.k)) return;
    if (DocShape.DATA.test(s.k)) return this.editData(o);
    DocSheets.words({ title: 'Words in the shape', sub: 'They are centred, and made smaller if they need to be to fit.', label: 'Words', value: s.text, ok: 'Done', remove: s.text ? 'Take the words out' : '', empty: 'Type some words first' })
      .then(v => { if (!this.el?.contains(o)) return; DocShape.set(o, { text: v === false ? '' : v.slice(0, 600), ...(v === false && !s.fill && !s.line ? { line: '#5b6b69' } : {}) }); this.pick(o); this.commit(); });
  },

  copyShape(o, s) {
    const host = this.holder(o), n = (host || o).cloneNode(true);
    (host || o).after(n);
    const el = n.matches('.shp,table') ? n : n.querySelector('.shp');
    el.classList.remove('is-picked');
    if (s.free) { DocShape.set(el, { x: s.x + 4 + s.w > 100 ? s.x - 4 : s.x + 4, y: s.y + 14 }); }
    if (s.k !== 'box') return this.pick(el);
    if (!s.free) { const p = document.createElement('p'); p.innerHTML = '<br>'; n.before(p); }
    this.caretIn(n.querySelector('p,td'));
  },

  dropShape(o) {
    const host = this.holder(o), p = this.up(o, 'p'), out = host || o;
    let next = out.nextElementSibling || out.previousElementSibling;
    this.shp = null; out.remove();
    if (!host) { if (p && !p.textContent.trim() && !p.querySelector('img,.shp,br')) p.innerHTML = '<br>'; next = p; }
    while (next?.matches?.('.free')) next = next.nextElementSibling;
    if (!this.el.querySelector(':scope > :not(.free)')) { next = document.createElement('p'); next.innerHTML = '<br>'; this.el.append(next); }
    if (next && this.el.contains(next)) this.caretIn(next);
  },

  /* ================= off the line, and back ================= */
  lift(o) {
    const r = o.getBoundingClientRect(), col = this.colBox();
    if (o.tagName === 'TABLE') o.classList.add('free');
    else {
      const p = this.up(o, this.LEAF), top = [...this.el.children].find(c => c.contains(o)), host = document.createElement('p'), s = DocShape.read(o);
      host.className = 'free'; host.contentEditable = 'false'; o.removeAttribute('contenteditable');
      top.before(host); host.append(o);
      // Its line stays, empty, so the words below do not slide up under it.
      if (p && !p.textContent.trim() && !p.querySelector('img,.shp')) p.innerHTML = '<br>';
      if (s.w && top !== p) DocShape.set(o, { w: Math.max(2, Math.min(100, r.width / col.width * 100)) });
    }
    this.lay(o, r.left, r.top);
    if (!this.lifted) { this.lifted = true; toast('It can go anywhere now. Preview shows where it prints'); }
  },

  settle(o) {
    const s = DocShape.read(o), mid = s.x + s.w / 2, side = s.w > 90 || mid < 34 ? 'left' : mid > 66 ? 'right' : 'center', host = this.holder(o);
    host.classList.remove('free');
    for (const k of ['x', 'y', 'z']) host.removeAttribute(`data-${k}`);
    for (const k of ['--x', '--y', '--w']) host.style.removeProperty(k);
    if (host === o) return void DocShape.set(o, { at: side, free: false });
    host.removeAttribute('contenteditable'); host.style.textAlign = side === 'left' ? '' : side;
    this.syncShapes(); this.pick(o);
  },

  /** Laid with its corner at a place on the screen, on the paragraph it is over. */
  lay(o, left, top) {
    const host = this.holder(o), col = this.colBox(), list = [...this.el.children].filter(c => c !== host && !c.matches('.free,hr'));
    let on = list[0];
    for (const b of list) if (b.getBoundingClientRect().top <= top + 1) on = b;
    if (!on) { on = document.createElement('p'); on.innerHTML = '<br>'; this.el.append(on); }
    // Moving a box in the page drops the caret that is in it, and with it which box is meant.
    const sel = getSelection(), at = sel.rangeCount && host.contains(sel.anchorNode) ? [sel.anchorNode, sel.anchorOffset] : null;
    if (host.nextElementSibling !== on) on.before(host);
    if (at) { sel.collapse(...at); this.keep(); } else if (o.tagName === 'TABLE') this.caretIn(o.querySelector('p,td'));
    DocShape.set(o, { free: true, x: 0, y: 0 });
    const zero = host.getBoundingClientRect(), s = DocShape.read(o);
    DocShape.set(o, { x: Math.max(0, Math.min(100 - s.w, (left - col.left) / col.width * 100)), y: Math.round((top - zero.top) / col.pt * 10) / 10 });
  },
  within(o) { const s = DocShape.read(o); if (s.free && s.x + s.w > 100) DocShape.set(o, { x: 100 - s.w }); },

  nudge(key) {
    const o = this.shp, s = o && DocShape.read(o), d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -3], ArrowDown: [0, 3] }[key];
    if (!d || !s.free) return false;
    DocShape.set(o, { x: Math.max(0, Math.min(100 - s.w, s.x + d[0])), y: s.y + d[1] });
    this.commit();
    return true;
  },

  /* ================= handles =================
     Outside the page's text, like those of a table's columns, so they are
     never saved, copied or exported. */
  hold() {
    const h = $('#doc-hold');
    if (!h || this.dragging) return;
    const o = this.obj();
    if (!o) { h.hidden = true; return; }
    if (!h.firstChild) h.innerHTML = `<b data-g="move">${icon('i-move')}</b><i data-g="e"></i><i data-g="s"></i><i data-g="se"></i>`;
    const r = o.getBoundingClientRect(), p = $('#doc-paper').getBoundingClientRect(), s = DocShape.read(o);
    if (!r.width || !p.width) { h.hidden = true; return; }
    h.hidden = false; h.dataset.of = s.k === 'box' ? 'box' : s.k === 'qr' ? 'qr' : DocShape.LINES.test(s.k) ? 'line' : 'shape'; h.dataset.side = this.leans(o, s);
    Object.assign(h.style, { left: `${(r.left - p.left) / p.width * 100}%`, top: `${(r.top - p.top) / p.height * 100}%`, width: `${r.width / p.width * 100}%`, height: `${r.height / p.height * 100}%` });
  },

  dragShape(e) {
    const o = this.obj(), grip = e.target.closest('[data-g]')?.dataset.g;
    if (!o || this.dragging) return;
    e.preventDefault(); e.stopPropagation();
    const h = $('#doc-hold'), g = grip || 'move', col = this.colBox(), page = this.el.closest('.ebody') || document.scrollingElement;
    let s = DocShape.read(o), x0 = e.clientX, y0 = e.clientY, moved = false;
    const side = this.leans(o, s), f = { left: 1, center: 2, right: -1 }[side], tall = s.w * s.h / 100, line = DocShape.LINES.test(s.k);
    try { h.setPointerCapture(e.pointerId); } catch { /* moves still arrive while over it */ }
    const draw = () => { this.dragging = false; this.hold(); this.dragging = true; };
    const move = m => {
      const dx = m.clientX - x0, dy = m.clientY - y0, sx = dx / col.width * 100, sy = dy / col.width * 100;
      if (!moved && Math.hypot(dx, dy) < 6) return;
      if (!moved) { moved = true; h.classList.add('on'); if (g === 'move' && !s.free) { this.lift(o); s = DocShape.read(o); } }
      if (g === 'move') {
        DocShape.set(o, { x: Math.max(0, Math.min(100 - s.w, s.x + sx)), y: Math.max(-1500, Math.min(1500, s.y + dy / col.pt)) });
        // Held near the top or the foot of the screen, the page comes along.
        const v = page.getBoundingClientRect(), by = m.clientY < v.top + 56 ? -10 : m.clientY > Math.min(v.bottom, innerHeight) - 56 ? 10 : 0, was = page.scrollTop;
        if (by) { page.scrollTop += by; y0 -= page.scrollTop - was; }
      } else {
        const most = s.free ? 100 - s.x : 100, w = v => Math.max(s.k === 'box' ? 12 : 3, Math.min(most, v));
        if (g === 'e') { const n = w(s.w + sx * f); DocShape.set(o, { w: n, ...(s.k === 'box' ? {} : { h: tall / n * 100 }) }); }
        else if (g === 's') DocShape.set(o, { h: Math.max(line ? 2 : 3, tall + sy) / s.w * 100 });
        else { const k = 1 + (sx * f * s.w + sy * tall) / (s.w * s.w + tall * tall); DocShape.set(o, { w: w(s.w * k) }); }
      }
      draw();
    };
    const end = () => {
      h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', end); h.removeEventListener('pointercancel', end);
      this.dragging = false; h.classList.remove('on');
      if (moved) { if (g === 'move') { const r = o.getBoundingClientRect(); this.lay(o, r.left, r.top); } else this.codeFine(o); this.commit(); if (this.panel === 'place') this.openPanel('place'); }
      else if (!grip && this.shp) this.shapeWords(o);   // tapped again: its words
    };
    h.addEventListener('pointermove', move); h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
  }
};
