/* Fylunor — the slides editor.
 *
 * It works on a PowerPoint file (js/pptx.js), one brought in or one made here,
 * and saves the same file back. The slide on the screen is the real slide: tap
 * something to pick it, tap again to type in it, drag it, pull its corners.
 *
 * Presentations made before v106 were a plain list of slides. They are read with
 * parseDeck below and become a real file the first time they are opened.
 */

const DECK_LAYOUTS = { title: 1, bullets: 1, section: 1, quote: 1, blank: 1 };
const DECK_TRANSITIONS = { none: 'None', fade: 'Fade', push: 'Push', wipe: 'Wipe', cover: 'Cover', dissolve: 'Dissolve', split: 'Doors', circle: 'Circle', diamond: 'Diamond', zoom: 'Box' };
const DECK_SHAPES = ['rect', 'roundRect', 'ellipse', 'triangle', 'rtTriangle', 'diamond', 'pentagon', 'hexagon', 'octagon', 'parallelogram', 'trapezoid', 'plus', 'star4', 'star5', 'star8', 'heart', 'cloud', 'sun', 'moon', 'lightningBolt', 'rightArrow', 'leftArrow', 'upArrow', 'downArrow', 'leftRightArrow', 'chevron', 'homePlate', 'wedgeRoundRectCallout', 'wedgeEllipseCallout', 'can', 'cube', 'donut', 'frame', 'foldedCorner', 'flowChartDocument', 'blockArc'];
const DECK_SIZES = { wide: ['Wide', 1280, 720], old: ['Square-ish', 960, 720], tall: ['Phone', 720, 1280], a4: ['A4', 1123, 794], a4up: ['A4 upright', 794, 1123], square: ['Square', 1080, 1080] };

/** A presentation from before v106. One that cannot be read keeps its words. */
function parseDeck(raw) {
  const empty = { layout: 'title', title: '', body: '', notes: '', transition: 'none' };
  if (!raw) return [empty];
  try {
    const data = JSON.parse(raw), slides = Array.isArray(data) ? data : data.slides;
    if (!Array.isArray(slides) || !slides.length) return [empty];
    return slides.map(s => ({
      layout: DECK_LAYOUTS[s?.layout] ? s.layout : 'bullets',
      title: String(s?.title ?? ''), body: Array.isArray(s?.body) ? s.body.join('\n') : String(s?.body ?? ''), notes: String(s?.notes ?? ''),
      transition: ['fade', 'slide'].includes(s?.transition) ? s.transition : 'none'
    }));
  } catch { return [{ ...empty, layout: 'blank', body: String(raw).slice(0, 4000) }]; }
}

EDITORS.deck = () => ({
  ...DeckMore,
  ...DeckWrite,
  title: 'Slides', ext: 'pptx', mime: Pptx.MIME,
  p: null, at: 0, things: [], picked: null, typing: null, zoom: 1, past: [], ahead: [], look: {},

  toolbar() {
    const t = (act, ic, label, val = '') => `<button class="etool pe-tool" type="button" data-sl="${act}"${val ? ` data-val="${val}" aria-expanded="false"` : ''}>${icon(ic)}<span>${label}</span></button>`, b = (act, id, label) => `<button class="etool" type="button" data-sl="${act}" title="${label}" aria-label="${label}">${icon(id)}</button>`;
    return `
      <div class="doc-panel" id="sl-panel" hidden></div>
      <div class="doc-ctx" id="sl-ctx" hidden></div>
      <div class="doc-bar pe-bar" role="toolbar" aria-label="Slide tools">
        <span class="doc-history">${b('undo', 'i-undo', 'Undo')}${b('redo', 'i-redo', 'Redo')}<span class="doc-sep"></span></span>
        ${t('panel', 'i-plus', 'Slide', 'new')}${t('panel', 'i-shapes', 'Insert', 'insert')}${t('panel', 'i-sparkle', 'Design', 'design')}${t('panel', 'i-organise', 'Arrange', 'slide')}
        <span class="doc-sep"></span>
        ${t('play', 'i-deck', 'Show')}${t('panel', 'i-more', 'More', 'more')}
      </div>`;
  },

  async mount(host, rec, content) {
    Pptx.tell(); this.host = host;
    try { this.p = content ? await PptxOut.open(content) : null; }
    catch (err) {
      console.error(err); this.broken = content;
      host.innerHTML = `<div class="pdf-empty"><span class="glyph">${icon('i-deck')}</span><p class="t">This presentation could not be opened</p><p class="tiny">It may be damaged, or locked with a password. The file itself has not been changed.</p></div>`;
      $('#editor-tools').innerHTML = '';
      return;
    }
    this.fresh = !content;
    if (!this.p) { this.p = PptxNew.make('teal'); PptxNew.slide(this.p, { layout: 'title' }); }
    host.innerHTML = `
      <div class="sl-stage no-swipe" id="sl-stage"><div class="sl-room" id="sl-room"><div class="sl-paper" id="sl-paper"></div><div class="sl-over" id="sl-over"></div></div></div>
      <button type="button" class="sl-notes" id="sl-notes" data-sl="notes"></button>
      <div class="sl-rail no-swipe" id="sl-rail" role="listbox" aria-label="Slides"></div>
      <div class="doc-status pe-status" id="sl-status">
        <span class="doc-history"><button type="button" data-sl="undo" aria-label="Undo">${icon('i-undo')}</button><button type="button" data-sl="redo" aria-label="Redo">${icon('i-redo')}</button></span>
        <button type="button" data-sl="zoom" id="sl-zoom" aria-label="Back to the whole slide" hidden>1×</button>
        <button type="button" data-sl="count" id="sl-count" aria-label="Go to a slide"></button>
      </div>`;
    this.stage = $('#sl-stage', host); this.room = $('#sl-room', host); this.paper = $('#sl-paper', host); this.over = $('#sl-over', host); this.rail = $('#sl-rail', host);
    this.off = [];
    const on = (el, ev, fn, opt) => { el.addEventListener(ev, fn, opt); this.off.push(() => el.removeEventListener(ev, fn, opt)); };
    on($('#screen-editor'), 'click', e => { const t = e.target.closest('[data-sl]'); if (t && !t.matches('input')) this.act(t.dataset.sl, t.dataset.val, t); });
    on($('#editor-tools'), 'input', e => { const t = e.target.closest('input[data-sl]'); if (t) { clearTimeout(this.wait); this.wait = setTimeout(() => this.act(t.dataset.sl, t.value, t), 120); } });
    // The keyboard stays up while a colour or a size is chosen for what is being typed.
    for (const ev of ['pointerdown', 'mousedown']) on($('#editor-tools'), ev, e => { if (!e.target.closest('input, textarea')) e.preventDefault(); });
    on(this.stage, 'pointerdown', e => this.down(e)); on(this.stage, 'pointermove', e => this.move(e)); on(this.stage, 'pointerup', e => this.up(e)); on(this.stage, 'pointercancel', () => this.drop());
    // Typing begins with the finished tap. Begun any sooner, the press a phone sends after a touch takes the cursor away again and no keyboard comes.
    on(this.stage, 'click', () => { const n = this.next; this.next = null; if (n && Date.now() - n.when < 700 && this.picked?.e === n.e) this.type(this.picked, n.at); });
    for (const ev of ['touchstart', 'touchmove']) on(this.stage, ev, e => this.pinch(e), { passive: false }); on(this.stage, 'touchend', e => this.pinch(e));
    on(this.stage, 'wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); this.zoomTo(this.zoom * Math.exp(-e.deltaY / 300)); }, { passive: false });
    on(this.stage, 'input', () => { if (this.typing) { this.typing.box.toggleAttribute('data-full', Boolean(this.typing.box.textContent)); Editor.markDirty(); } });
    on(this.stage, 'paste', e => { if (!this.typing) return; e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData.getData('text/plain') || '').replace(/\r/g, '')); });
    on(this.stage, 'dragstart', e => e.preventDefault());
    on(this.rail, 'click', e => { const b = e.target.closest('[data-at]'); if (b) this.go(+b.dataset.at); });
    on(document, 'keydown', e => this.key(e)); on(document, 'selectionchange', () => { if (this.typing) { clearTimeout(this.selWait); this.selWait = setTimeout(() => this.typing && this.context(), 120); } });
    const ro = new ResizeObserver(() => this.layout()); ro.observe(this.stage); this.off.push(() => ro.disconnect());
    this.eye = new IntersectionObserver(list => { for (const x of list) if (x.isIntersecting) this.thumbOf(x.target); }, { root: this.rail, rootMargin: '200px' }); this.off.push(() => this.eye.disconnect());
    this.now = this.p.snap();
    this.railAll(); this.show(); this.buttons();
    if (this.fresh) this.openPanel('start');
  },

  /* ================= the slide on the screen ================= */
  get slide() { return this.p.slides[this.at]; },
  show() {
    const p = this.p, keep = this.picked?.e; p.now = this.slide;
    const el = p.draw(this.slide, { hints: true }); this.things = p.things;
    for (const t of this.things) if (t.in?.dataset.hint) { const f = t.in.querySelector('.ps-p'); if (f) f.dataset.say = t.in.dataset.hint; t.el.classList.add('is-bare'); }
    this.paper.replaceChildren(el);
    this.picked = keep ? this.things.find(t => t.e === keep) || null : null;
    this.layout();
    const say = p.notes(this.slide).trim(), n = $('#sl-notes');
    n.textContent = say ? say.split('\n')[0] : 'Add notes for yourself'; n.classList.toggle('has', Boolean(say));
    $('#sl-count').textContent = `${this.at + 1} / ${p.slides.length}`;
    $$('[data-at]', this.rail).forEach((b, i) => { b.classList.toggle('on', i === this.at); b.setAttribute('aria-selected', i === this.at); });
    this.context();
  },
  layout() {
    if (!this.p || !this.stage.clientWidth) return;
    $('#screen-editor').classList.toggle('sl-typing', Boolean(this.typing));     // on a phone the keyboard needs the room
    const p = this.p, W = this.stage.clientWidth - 20, H = this.stage.clientHeight - 20;
    // While typing the slide keeps its width: the keyboard takes the height, not the size of the words.
    this.fit = this.typing ? Math.max(Math.min(W / p.w, H / p.h), Math.min(W / p.w, this.fit || 1)) : Math.min(W / p.w, H / p.h);
    this.scale = this.fit * this.zoom;
    this.room.style.width = `${p.w * this.scale}px`; this.room.style.height = `${p.h * this.scale}px`;
    this.paper.style.transform = `scale(${this.scale})`;
    // The row of tools under the slide takes height from it. Without this the slide moves up as it is touched, and a second tap lands on something else.
    const row = $('#sl-ctx'), spare = Math.max(0, (this.stage.clientHeight - p.h * this.scale) / 2 - 8);
    this.room.style.translate = row && !row.hidden && this.zoom <= 1.01 ? `0 ${Math.min(row.offsetHeight / 2, spare) * (row.getBoundingClientRect().top < this.stage.getBoundingClientRect().top ? -1 : 1)}px` : '';
    this.stage.classList.toggle('is-big', this.zoom > 1.01); this.stage.classList.toggle('is-held', Boolean(this.many || (this.picked && !this.typing)));
    $('#sl-zoom').hidden = this.zoom <= 1.01; $('#sl-zoom').textContent = `${Math.round(this.zoom * 100)}%`;
    this.ring();
  },
  zoomTo(z) {
    const s = this.stage, was = this.scale, fx = (s.scrollLeft + s.clientWidth / 2) / was, fy = (s.scrollTop + s.clientHeight / 2) / was;
    this.zoom = Math.min(5, Math.max(1, z)); if (this.zoom < 1.04) this.zoom = 1;
    this.layout(); s.scrollLeft = fx * this.scale - s.clientWidth / 2; s.scrollTop = fy * this.scale - s.clientHeight / 2;
  },
  pinch(e) {
    if (e.touches.length !== 2) { this.pin = null; return; }
    e.preventDefault(); const [a, b] = e.touches, d = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (!this.pin) { this.pin = { d, z: this.zoom }; this.drop(); this.show1(); } else this.zoomTo(this.pin.z * d / this.pin.d);
  },
  show1() { if (this.picked) { const t = this.picked; Object.assign(t.el.style, { left: `${t.x}px`, top: `${t.y}px`, width: `${t.w}px`, height: `${t.h}px`, transform: t.rot ? `rotate(${t.rot}deg)` : '' }); this.ring(); } },
  go(n) {
    n = Math.min(this.p.slides.length - 1, Math.max(0, n)); this.stopTyping();
    if (n === this.at) return; this.at = n; this.picked = null; this.many = null; this.zoom = 1;
    if (this.panel && !/^(slide|design)$/.test(this.panel)) this.closePanel();
    this.show(); if (this.panel) this.openPanel(this.panel);
    this.rail.children[n]?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: Gesture.reduced() ? 'auto' : 'smooth' });
  },

  railAll() {
    const p = this.p;
    this.rail.innerHTML = p.slides.map((s, i) => `<button type="button" role="option" class="sl-thumb${i === this.at ? ' on' : ''}${p.hidden(s) ? ' is-hid' : ''}" data-at="${i}" aria-label="Slide ${i + 1}"><i style="aspect-ratio:${p.w} / ${p.h}"></i><b>${i + 1}</b></button>`).join('');
    this.eye.disconnect(); for (const b of this.rail.children) this.eye.observe(b);
  },
  thumbOf(b, again) {
    const i = b.querySelector('i'); if (i.firstChild && !again) return;
    const p = this.p, s = p.slides[+b.dataset.at]; if (!s) return;
    p.now = s; const el = p.draw(s); el.style.transform = `scale(${i.clientWidth / p.w})`; el.style.transformOrigin = '0 0'; i.replaceChildren(el);
  },

  /* ================= changing ================= */
  /** Something was changed. `all` when the slides themselves moved, or all of them look different. */
  changed(all) {
    this.fresh = false; this.touched = true; if (this.picked?.in) this.settle();
    this.past.push(this.now); if (this.past.length > 60) this.past.shift();
    this.ahead = []; this.now = this.p.snap();
    if (all) this.railAll(); else { const b = this.rail.children[this.at]; if (b) this.thumbOf(b, true); }
    this.show(); this.buttons(); Editor.markDirty();
  },
  /** Words and their box agree: a text box grows with its words, a fixed place makes them smaller. */
  settle() {
    const e = this.picked.e; let t = this.picked;
    const look = () => { this.show(); t = this.picked; const pad = t?.in && getComputedStyle(t.in.parentElement); return t?.in ? t.cols > 1 && t.in.scrollWidth > t.in.clientWidth + 2 ? t.h + 9 : t.in.offsetHeight + parseFloat(pad.paddingTop) + parseFloat(pad.paddingBottom) : 0; };
    let need = look(); if (!need || t.e !== e || t.group) return;
    if (t.fit === 'spAutoFit') { if (Math.abs(need - t.h) > 1.5) this.p.place(t, { h: need }); return; }
    const b = PtKid(this.p.body(t), 'bodyPr'), fit = PtKid(b, 'normAutofit');
    if (t.fit !== 'normAutofit' || (need <= t.h + 1 && t.scale === 1)) return;
    const n = fit || this.p.put(b, this.p.el(b.ownerDocument, 'normAutofit'), PtOrder.bodyPr, ['noAutofit', 'normAutofit', 'spAutoFit']) || PtKid(b, 'normAutofit');
    for (let s = 100; s >= 25; s -= 7.5) {
      s < 100 ? n.setAttribute('fontScale', s * 1000) : n.removeAttribute('fontScale'); s < 92 ? n.setAttribute('lnSpcReduction', s < 80 ? 20000 : 10000) : n.removeAttribute('lnSpcReduction');
      this.p.keep(t.part); need = look(); if (need <= t.h + 1) return;
    }
  },
  step(from, to) {
    this.stopTyping(); if (!from.length) return;
    to.push(this.now); this.now = from.pop(); this.p.back(this.now); this.at = Math.min(this.at, this.p.slides.length - 1); this.picked = null; this.many = null;
    this.railAll(); this.show(); this.buttons(); Editor.markDirty();
  },
  buttons() { for (const [a, l] of [['undo', this.past], ['redo', this.ahead]]) $$(`[data-sl="${a}"]`).forEach(b => { b.disabled = !l.length; }); },

  /* ================= fingers ================= */
  /** Where on the slide a point on the screen is. */
  spot(e) { const r = this.room.getBoundingClientRect(); return { x: (e.clientX - r.left) / this.scale, y: (e.clientY - r.top) / this.scale }; },
  under(pt) {
    const pad = 9 / this.scale, inside = t => { const cx = t.x + t.w / 2, cy = t.y + t.h / 2, a = -t.rot * Math.PI / 180, dx = pt.x - cx, dy = pt.y - cy, x = dx * Math.cos(a) - dy * Math.sin(a), y = dx * Math.sin(a) + dy * Math.cos(a); return Math.abs(x) <= t.w / 2 + pad && Math.abs(y) <= t.h / 2 + pad; };
    const top = this.things.filter(t => !t.group).reverse(), hit = top.filter(inside);
    // A thin line lies anywhere in its box, so ask for the line itself.
    const near = t => { if (t.kind !== 'cxnSp') return true; const l = t.el.querySelector('path'); if (!l) return true; const r = t.el.getBoundingClientRect(), s = this.room.getBoundingClientRect(), x = pt.x * this.scale + s.left, y = pt.y * this.scale + s.top; void r; const m = l.getScreenCTM(), n = l.getTotalLength(); for (let i = 0; i <= 24; i++) { const q = l.getPointAtLength(n * i / 24).matrixTransform(m); if (Math.hypot(q.x - x, q.y - y) < Math.max(18, n * this.scale / 40)) return true; } return false; };
    const best = hit.find(near) || null;
    if (best?.kind === 'grpSp' && this.picked && (this.picked === best || this.picked.group?.me === best)) {
      const r = this.room.getBoundingClientRect(), el = document.elementsFromPoint(r.left + pt.x * this.scale, r.top + pt.y * this.scale).map(x => x.closest('.ps-o[data-k]')).find(x => x && best.el.contains(x) && x !== best.el);
      return el ? this.things[+el.dataset.k] : best;
    }
    return best;
  },
  down(e) {
    this.next = null; if (e.button || this.pin) return;
    if (this.typing) { if (this.typing.box.contains(e.target)) return; this.stopTyping(); this.g = null; return; }
    if (this.panel && this.panel !== 'start') this.closePanel();
    const h = e.target.closest('.sl-h'), pt = this.spot(e);
    this.g = { id: e.pointerId, x: e.clientX, y: e.clientY, pt, handle: h?.dataset.h, hit: h ? this.picked : this.under(pt) };
    if (h || (this.many ? this.many.has(this.g.hit?.e) : this.picked && this.g.hit === this.picked && !this.picked.group)) this.stage.setPointerCapture(e.pointerId);
  },
  move(e) {
    const g = this.g; if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y, t = this.picked;
    if (!g.on) {
      if (Math.hypot(dx, dy) < 7) return;
      g.on = this.many ? (this.many.has(g.hit?.e) ? 'many' : 'swipe') : g.handle ? 'pull' : t && g.hit === t && !t.group ? 'move' : 'swipe';
      if (t && !this.many && g.on !== 'swipe') g.b = { x: t.x, y: t.y, w: t.w, h: t.h, rot: t.rot };
    }
    if (g.on === 'swipe') { if (this.zoom === 1) g.dx = dx; return; }
    if (g.on === 'many') return this.manyMove(g, dx, dy);
    const b = g.b, k = this.scale, n = { ...b };
    if (g.on === 'move') { n.x = b.x + dx / k; n.y = b.y + dy / k; this.snap(n, t); }
    else if (g.handle === 'turn') {
      const r = this.room.getBoundingClientRect(), a = Math.atan2((e.clientY - r.top) / k - b.y - b.h / 2, (e.clientX - r.left) / k - b.x - b.w / 2) * 180 / Math.PI + 90;
      n.rot = Math.round(a); const near = Math.round(a / 45) * 45; if (Math.abs(a - near) < 5) n.rot = near; n.rot = (n.rot + 360) % 360;
    } else {
      const a = b.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), lx = (dx * c + dy * s) / k, ly = (-dx * s + dy * c) / k, [hx, hy] = g.handle.split(',').map(Number);
      n.w = Math.max(t.kind === 'cxnSp' ? 0 : 8, b.w + hx * lx); n.h = Math.max(t.kind === 'cxnSp' ? 0 : 8, b.h + hy * ly);
      if (hx && hy && (t.kind === 'pic' || e.shiftKey)) { const z = Math.max(n.w / b.w, n.h / b.h); n.w = b.w * z; n.h = b.h * z; }
      const mx = hx * (n.w - b.w) / 2, my = hy * (n.h - b.h) / 2, cx = b.x + b.w / 2 + mx * c - my * s, cy = b.y + b.h / 2 + mx * s + my * c;
      n.x = cx - n.w / 2; n.y = cy - n.h / 2;
    }
    g.n = n;
    Object.assign(t.el.style, { left: `${n.x}px`, top: `${n.y}px`, width: `${n.w}px`, height: `${n.h}px`, transform: n.rot ? `rotate(${n.rot}deg)` : '' });
    this.ring(n);
  },
  /** Fall into line with the slide and with what else is on it. */
  snap(n, t) {
    const near = 7 / this.scale, xs = [0, this.p.w / 2, this.p.w], ys = [0, this.p.h / 2, this.p.h]; this.guides = [];
    if (!t.rot) for (const o of this.things) if (o !== t && !o.group && !o.rot) { xs.push(o.x, o.x + o.w / 2, o.x + o.w); ys.push(o.y, o.y + o.h / 2, o.y + o.h); }
    for (const [at, size, list, side] of [['x', 'w', xs, 'v'], ['y', 'h', ys, 'h']]) {
      let best = null;
      for (const f of t.rot ? [.5] : [0, .5, 1]) for (const v of list) { const d = v - (n[at] + n[size] * f); if (Math.abs(d) < near && (!best || Math.abs(d) < Math.abs(best.d))) best = { d, v }; }
      if (best) { n[at] += best.d; this.guides.push([side, best.v]); }
    }
  },
  up(e) {
    const g = this.g; if (!g || g.id !== e.pointerId) return; this.g = null; this.guides = null;
    const t = this.picked;
    if (this.many && g.on !== 'swipe') return this.manyUp(g);
    if (g.on === 'swipe') { if (Math.abs(g.dx || 0) > 45) this.go(this.at + (g.dx < 0 ? 1 : -1)); return; }
    if (g.on) {
      if (!g.n) return; const b = g.b, n = g.n, o = {};
      for (const k of ['x', 'y', 'w', 'h', 'rot']) if (Math.abs(n[k] - b[k]) > .01) o[k] = n[k];
      if (Object.keys(o).length) { this.p.place(t, o); this.changed(); } else this.ring();
      return;
    }
    if (g.handle === 'turn') return;                     // a tap on any other handle is a tap on the thing itself
    const hit = g.hit; if (!hit) return this.unpick();
    if ((e.shiftKey || e.ctrlKey || e.metaKey) && t && !t.group && hit !== t && !hit.group) { this.many = new Set([t.e, hit.e]); this.picked = null; this.closePanel(true); this.context(); return this.layout(); }
    if (hit.ph === 'pic' && hit.empty) { this.pick(hit); return this.act('picture'); }
    if ((hit === t || (hit.empty && hit.ph)) && (hit.canType || hit.kind === 'table')) { this.pick(hit); this.next = { e: hit.e, at: e, when: Date.now() }; return; }
    this.pick(hit);
  },
  drop() { const m = this.g?.shift; this.g = null; this.guides = null; if (m) { this.over.style.translate = ''; this.show(); } this.show1(); },

  pick(t) { this.picked = t; this.closePanel(true); this.context(); this.layout(); },
  unpick() { if (!this.picked) return; this.picked = null; this.closePanel(true); this.context(); this.layout(); },
  /** The box round what is picked, and its handles. */
  ring(b) {
    const t = this.picked, k = this.scale; if (this.many) return this.manyRing();
    if (!t) { this.over.innerHTML = ''; return; }
    if (t.group) { const r = t.el.getBoundingClientRect(), s = this.room.getBoundingClientRect(); this.over.innerHTML = `<div class="sl-ring is-in" style="left:${r.left - s.left}px;top:${r.top - s.top}px;width:${r.width}px;height:${r.height}px"></div>`; return; }
    b ||= { x: t.x, y: t.y, w: t.w, h: t.h, rot: t.rot };
    const w = b.w * k, h = b.h * k, line = t.kind === 'cxnSp', all = line ? [[-1, -1], [1, 1]] : [[-1, -1], [1, -1], [-1, 1], [1, 1], ...(w > 90 ? [[0, -1], [0, 1]] : []), ...(h > 70 ? [[-1, 0], [1, 0]] : [])];
    this.over.innerHTML = `<div class="sl-ring" style="left:${b.x * k}px;top:${b.y * k}px;width:${w}px;height:${h}px;${b.rot ? `transform:rotate(${b.rot}deg)` : ''}">${this.typing ? '' : `${all.map(([x, y]) => `<span class="sl-h no-swipe" data-h="${x},${y}" style="left:${(x + 1) * 50}%;top:${(y + 1) * 50}%"></span>`).join('')}${line ? '' : `<span class="sl-h is-turn no-swipe" data-h="turn">${icon('i-turn-r')}</span>`}`}</div>${(this.guides || []).map(([s, v]) => `<i class="sl-guide is-${s}" style="${s === 'v' ? 'left' : 'top'}:${v * k}px"></i>`).join('')}`;
  },

  /* ================= typing ================= */
  type(t, e, at) {
    if (this.typing) this.stopTyping();
    if (!(t = this.things.find(x => x === t || x.e === t.e))) return;
    let cell = null, box = t.in;
    if (t.kind === 'table') { const td = at?.cell !== undefined ? t.el.querySelector(`[data-cell="${at.cell}"]`) : (e && document.elementsFromPoint(e.clientX, e.clientY).map(x => x.closest('td')).find(x => x && t.el.contains(x))) || t.el.querySelector('td'); if (!td) return; cell = t.cells[+td.dataset.cell]; cell.n = +td.dataset.cell; box = td.querySelector('.ps-in'); }
    if (!box) return;
    if (!box.firstChild) box.innerHTML = '<div class="ps-p" data-p="0"><br></div>';
    const body = this.p.body(t, cell);
    this.typing = { t, cell, box, body, src: body.cloneNode(true), was: this.p.lines(body).join('\n') };
    this.picked = t;
    box.contentEditable = 'true'; box.spellcheck = false; box.classList.add('is-typing');
    this.layout(); box.focus({ preventScroll: true });
    const sel = getSelection();
    if (at?.p1 !== undefined) this.seat(box, at);
    else { const r = e && document.caretRangeFromPoint?.(e.clientX, e.clientY); if (r && box.contains(r.startContainer) && box.textContent) { sel.removeAllRanges(); sel.addRange(r); } else { sel.selectAllChildren(box); sel.collapseToEnd(); } }
    this.context();
    const r = box.getBoundingClientRect(), s = this.stage.getBoundingClientRect(); if (r.bottom > s.bottom || r.top < s.top) this.stage.scrollTop += r.top - s.top - 40;
  },
  /** What has been typed so far, into the file. */
  flush() {
    const y = this.typing; if (!y) return;
    // Start again from how the words were, so each letter still finds its own look.
    y.body.replaceChildren(...[...y.src.childNodes].map(n => n.cloneNode(true)));
    this.p.write(y.t, y.box, y.cell);
  },
  stopTyping() {
    const y = this.typing; if (!y) return;
    this.flush(); this.typing = null; y.box.contentEditable = 'false'; y.box.blur(); getSelection().removeAllRanges();
    if (this.p.lines(y.body).join('\n') !== y.was || y.dirty) this.changed();
    else { y.body.replaceChildren(...[...y.src.childNodes]); this.p.keep(y.t.part); this.show(); }
  },
  /** The selection, as paragraphs and letters. */
  marked() {
    const y = this.typing, s = getSelection(); if (!y || !s.rangeCount || !y.box.contains(s.anchorNode)) return null;
    const r = s.getRangeAt(0), blocks = [...y.box.children], at = (node, off) => {
      let i = blocks.findIndex(b => b.contains(node)); if (i < 0) { i = Math.min(blocks.length - 1, off); return { p: Math.max(0, i), o: 0 }; }
      const q = document.createRange(); q.setStart(blocks[i], 0); q.setEnd(node, off); const f = q.cloneContents();
      return { p: i, o: f.textContent.length + f.querySelectorAll('br[data-r]').length };
    };
    const a = at(r.startContainer, r.startOffset), b = at(r.endContainer, r.endOffset);
    return { p1: a.p, o1: a.o, p2: b.p, o2: b.o, none: a.p === b.p && a.o === b.o };
  },
  seat(box, g) {
    const find = (p, o) => { const b = box.children[Math.min(p, box.children.length - 1)], w = document.createTreeWalker(b, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); let n; while ((n = w.nextNode())) { if (n.nodeType === 3) { if (o <= n.data.length) return [n, o]; o -= n.data.length; } else if (n.tagName === 'BR' && n.dataset.r) { if (!o) return [n.parentNode, [...n.parentNode.childNodes].indexOf(n)]; o--; } } return [b, b.childNodes.length]; };
    const r = document.createRange(); r.setStart(...find(g.p1, g.o1)); r.setEnd(...find(g.p2, g.o2)); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  },
  /** Change the look of the marked words, or of the whole thing when none are being typed. */
  words(fn) {
    const y = this.typing, t = this.picked; if (!t) return toast('Tap some words first');
    if (y) {
      const g = this.marked() || { p1: 0, o1: 0, p2: 0, o2: 0, none: true }, cell = y.cell, len = () => this.p.lines(y.body);
      this.flush();
      const n = len(), use = g.none ? { p1: g.p1, o1: 0, p2: g.p1, o2: n[g.p1]?.length || 0 } : g;
      fn(t, use, cell); this.typing = null; this.changed();
      return this.type(this.picked, null, { ...g, cell: cell?.n });
    }
    if (t.kind === 'table') { for (const c of t.cells) fn(t, null, c); return this.changed(); }
    if (!t.canType) return toast('There are no words in this');
    fn(t, null, null); this.changed();
  },
  /** How the words picked look now. */
  lookNow() {
    const t = this.picked; if (!t) return {};
    let el = this.typing ? getSelection().anchorNode : null; el = el?.nodeType === 3 ? el.parentElement : el;
    const box = this.typing?.box || t.in || t.el.querySelector('.ps-in'); if (!box) return {};
    if (!el || !box.contains(el) || el === box) el = box.querySelector('span') || box.querySelector('.ps-p') || box;
    const s = getComputedStyle(el), p = el.closest('.ps-p') || el, ps = getComputedStyle(p), hex = c => { const m = c.match(/[\d.]+/g); return m ? `#${m.slice(0, 3).map(x => Math.round(+x).toString(16).padStart(2, '0')).join('')}` : ''; };
    return { b: +s.fontWeight >= 600, i: s.fontStyle === 'italic', u: /underline/.test(s.textDecorationLine), s: /line-through/.test(s.textDecorationLine), sz: Math.round(parseFloat(s.fontSize) * .75 / (t.scale || 1) * 10) / 10, c: hex(s.color), align: ps.textAlign, bullet: p.dataset.bu || '', font: DocHtml.fontKey(s.fontFamily) };
  },

  /* ================= bars and panels ================= */
  dots(act, now, none) {
    const fam = this.p.family(this.slide), scheme = PtPath(fam.themeXml?.documentElement, 'themeElements', 'clrScheme'), own = PtKids(scheme).slice(0, 10).map(e => this.p.color(e, fam)?.hex).filter(Boolean), more = ['#000000', '#FFFFFF', '#7F7F7F', '#C81E1E', '#E8590C', '#F2B705', '#2B8A3E', '#1864AB', '#5F3DC4', '#A61E4D'];
    const list = [...new Set([...own, ...more].map(x => x.toUpperCase()))].slice(0, 18);
    return `<div class="dp-row">${none ? `<button type="button" class="dp-dot is-none${now === '' ? ' on' : ''}" data-sl="${act}" data-val="none" aria-label="None"></button>` : ''}${list.map(v => `<button type="button" class="dp-dot${now?.toUpperCase() === v ? ' on' : ''}" style="--c:${v}" data-sl="${act}" data-val="${v}" aria-label="Colour ${v}"></button>`).join('')}<label class="dp-dot dp-any" aria-label="Any colour"><input type="color" data-sl="${act}" value="${/^#[0-9a-f]{6}$/i.test(now || '') ? now : '#14b892'}"></label></div>`;
  },
  context() {
    const el = $('#sl-ctx'), t = this.picked; if (!el) return;
    if (this.many && !this.panel) return this.manyContext(el);
    if (!t || this.panel) { el.hidden = true; return; }
    const chip = (act, body, on, val = '', label = '') => `<button type="button" class="dp-chip${on ? ' on' : ''}" data-sl="${act}"${val ? ` data-val="${val}"` : ''}${label ? ` aria-label="${label}"` : ''}>${body}</button>`, l = this.lookNow();
    if (this.typing) {
      const html = `${chip('b', '<b>B</b>', l.b, '', 'Bold')}${chip('i', '<i>I</i>', l.i, '', 'Italic')}${chip('u', '<u>U</u>', l.u, '', 'Underline')}${chip('grow', icon('i-minus'), 0, '-1', 'Smaller')}<b class="pe-size">${l.sz || ''}</b>${chip('grow', icon('i-plus'), 0, '1', 'Bigger')}${chip('panel', `<i class="sl-ink" style="background:${l.c}"></i>`, 0, 'text', 'Colour and fonts')}${chip('list', icon('i-list'), l.bullet, '', 'Points')}${chip('align', icon({ center: 'i-align-c', right: 'i-align-r' }[l.align] || 'i-align-l'), 0, '', 'Line up')}${this.typing.cell ? chip('cellnext', icon('i-chev'), 0, '', 'Next cell') : ''}<button type="button" class="dp-chip pe-done" data-sl="done">Done</button>`;
      if (el.dataset.was !== html || el.hidden) { el.innerHTML = html; el.dataset.was = html; } el.hidden = false; return;
    }
    const can = t.canType || t.kind === 'table';
    el.dataset.was = '';
    el.innerHTML = `${can ? chip('type', `${icon('i-type')}Type`) + chip('panel', 'Words', 0, 'text') : ''}${t.kind === 'pic' ? chip('panel', 'Picture', 0, 'pic') : ''}${t.kind === 'table' ? chip('panel', 'Table', 0, 'table') : ''}${/^(sp|cxnSp|pic)$/.test(t.kind) ? chip('panel', 'Look', 0, 'shape') : ''}${t.what === 'chart' ? chip('numbers', `${icon('i-chart')}Numbers`) : ''}${this.p.diagramOf(t) ? chip('rediagram', `${icon('i-pencil')}Change`) : ''}${t.kind === 'grpSp' && !t.group ? chip('ungroup', 'Take apart') : ''}${chip('panel', 'Place', 0, 'place')}${t.group ? '' : chip('twin', icon('i-copy'), 0, '', 'Copy it')}${chip('delete', icon('i-trash'), 0, '', 'Delete')}${t.group || this.things.filter(x => !x.group && !x.empty).length < 2 ? '' : chip('several', 'Pick more')}`;
    el.hidden = false;
  },

  panels: {
    ...DeckMorePanels,
    ...DeckWritePanels,
    start() {
      return `<p class="dp-label">Make it from</p><div class="dp-row"><button type="button" class="dp-chip" data-sl="start" data-val="">${icon('i-blank')}Empty</button><button type="button" class="dp-chip" data-sl="openfile">${icon('i-import')}A PowerPoint file</button><button type="button" class="dp-chip" data-sl="fromwords">${icon('i-doc')}Words or a document</button><button type="button" class="dp-chip" data-sl="photos">${icon('i-image')}Photos</button></div>
        <p class="dp-label">Ready-made · ${Object.keys(PptxNew.STARTS).length}</p><label class="fq-find">${icon('i-search')}<input id="ds-find" type="search" placeholder="Pitch, seminar, wedding…" aria-label="Find a ready-made presentation" autocomplete="off"></label>${DeckLang.row()}
        <div class="dp-row is-scroll fq-shelves" id="ds-shelves">${Object.keys(DECK_GROUPS).map((g, i) => `<button type="button" class="dp-chip${i === (this.shelf || 0) ? ' on' : ''}" data-sl="shelf" data-val="${i}" lang="${DeckLang.now()}">${DeckLang.say(DeckLang.now(), '', g)}</button>`).join('')}</div>
        <div class="sl-picks is-wide" id="ds-list">${this.startTiles()}</div>`;
    },
    new() {
      const use = this.p.layouts();
      return `<button type="button" class="sl-wide" data-sl="panel" data-val="ready">${icon('i-star-on')}<span><b>Ready-made slides</b>Agenda, team, prices, big numbers, thank you…</span>${icon('i-chev')}</button><p class="dp-label">Or an empty one</p><div class="sl-picks">${use.map((l, i) => `<button type="button" data-sl="add" data-val="${i}"><i data-lay="${i}" style="aspect-ratio:${this.p.w} / ${this.p.h}"></i><span>${esc(l.name)}</span></button>`).join('')}</div>
        <p class="dp-label">Or make them from</p><div class="dp-row"><button type="button" class="dp-chip" data-sl="fromwords">${icon('i-doc')}Words or a document</button><button type="button" class="dp-chip" data-sl="photos">${icon('i-image')}Photos</button><button type="button" class="dp-chip" data-sl="scan">${icon('i-scan')}Paper, with the camera</button><button type="button" class="dp-chip" data-sl="addfile">${icon('i-merge')}Another presentation</button></div>`;
    },
    insert() {
      const t = (act, ic, label, val = '') => `<button type="button" class="dp-tile" data-sl="${act}"${val ? ` data-val="${val}"` : ''}>${icon(ic)}${label}</button>`;
      return `<div class="dp-tiles">${t('text', 'i-textbox', 'Text')}${t('picture', 'i-image', 'Picture')}${t('scan', 'i-scan', 'Scan')}${t('panel', 'i-deck', 'Ready-made slide', 'ready')}${t('panel', 'i-shapes', 'Shape', 'shapes')}${t('panel', 'i-track', 'Line', 'lines')}${t('panel', 'i-rows', 'Table', 'newtable')}${t('chart', 'i-chart', 'Chart')}${t('panel', 'i-organise', 'Diagram', 'diagrams')}${t('panel', 'i-star-on', 'Icon', 'icons')}${t('panel', 'i-smile', 'Emoji and signs', 'signs')}${t('qr', 'i-qr', 'QR code')}${t('logo', 'i-tag', 'Logo on all')}${this.clip ? t('paste', 'i-copy', 'Paste') : ''}${t('footers', 'i-hash', 'Numbers and footer')}</div>`;
    },
    shapes() { return `<p class="dp-label">Choose a shape</p><div class="dp-tiles dp-shapes sl-shapes">${DECK_SHAPES.map(k => `<button type="button" class="dp-tile" data-sl="shape" data-val="${k}" aria-label="${k}"><svg viewBox="-1 -1 38 30"><path fill-rule="evenodd" d="${Pptx.outline(k, 36, 28)}"/></svg></button>`).join('')}</div>`; },
    lines() { return `<div class="dp-tiles"><button type="button" class="dp-tile" data-sl="line" data-val="line">${icon('i-minus')}Line</button><button type="button" class="dp-tile" data-sl="line" data-val="arrow">${icon('i-chev')}Arrow</button><button type="button" class="dp-tile" data-sl="line" data-val="both">${icon('i-move')}Both ends</button></div>`; },
    newtable() { return `<p class="dp-label" id="sl-grid-say">How big?</p><div class="dp-grid">${Array.from({ length: 48 }, (_, i) => `<button type="button" data-sl="table" data-val="${Math.floor(i / 6) + 1},${i % 6 + 1}" aria-label="${Math.floor(i / 6) + 1} rows, ${i % 6 + 1} columns"></button>`).join('')}</div>`; },
    design() {
      const seg = (act, list, cur) => `<div class="dp-row">${list.map(([v, l]) => `<button type="button" class="dp-chip${v === cur ? ' on' : ''}" data-sl="${act}" data-val="${v}">${l}</button>`).join('')}</div>`, size = Object.entries(DECK_SIZES).find(([, s]) => Math.abs(s[1] / s[2] - this.p.w / this.p.h) < .01)?.[0];
      return `<p class="dp-label">Design</p><div class="sl-picks">${Object.entries(PptxNew.DESIGNS).map(([k, d]) => `<button type="button" data-sl="design" data-val="${k}"><i class="sl-look" style="background:#${d.c[d.dark ? 0 : 1]};color:#${d.c[d.dark ? 1 : 0]};font-family:${Pptx.family(d.f[0]).replace(/"/g, "'")}">Aa<s style="background:#${d.c[4]}"></s><s style="background:#${d.c[5]}"></s><s style="background:#${d.c[6]}"></s></i><span>${d.label}</span></button>`).join('')}</div>
        <div class="dp-row" style="margin-top:var(--s3)"><button type="button" class="dp-chip" data-sl="panel" data-val="pairs">${icon('i-type')}Fonts of all slides</button><button type="button" class="dp-chip" data-sl="fromPic">${icon('i-image')}Colours from a picture or logo</button></div>
        <p class="dp-label">Behind this slide</p>${this.dots('back', undefined, true)}
        <div class="dp-row" style="margin-top:var(--s3)"><button type="button" class="dp-chip" data-sl="backpic">${icon('i-image')}A picture</button><button type="button" class="dp-chip" data-sl="backblend">Two colours</button><button type="button" class="dp-chip" data-sl="backall">Use on all slides</button></div>
        <p class="dp-label">Shape of the slides</p>${seg('size', Object.entries(DECK_SIZES).map(([k, s]) => [k, s[0]]), size)}`;
    },
    slide() {
      const p = this.p, t = (act, ic, label, val = '', off = false) => `<button type="button" class="dp-tile" data-sl="${act}"${val ? ` data-val="${val}"` : ''}${off ? ' disabled' : ''}>${icon(ic)}${label}</button>`, tr = p.transition(this.slide).kind, lay = p.linked(this.slide, 'slideLayout');
      return `<div class="dp-tiles">${t('overview', 'i-organise', 'All slides')}${t('shift', 'i-up', 'Earlier', '-1', !this.at)}${t('shift', 'i-down', 'Later', '1', this.at === p.slides.length - 1)}${t('copyslide', 'i-copy', 'Copy slide')}${t('dropslide', 'i-trash', 'Delete slide')}${t('hide', 'i-quiet', p.hidden(this.slide) ? 'Show it again' : 'Skip in the show')}</div>
        <p class="dp-label">Arrangement</p><div class="sl-picks">${p.layouts().map((l, i) => `<button type="button" class="${l.part === lay ? 'on' : ''}" data-sl="relay" data-val="${i}"><i data-lay="${i}" style="aspect-ratio:${p.w} / ${p.h}"></i><span>${esc(l.name)}</span></button>`).join('')}</div>
        <p class="dp-label">How this slide comes in</p><div class="dp-row">${Object.entries(DECK_TRANSITIONS).map(([k, l]) => `<button type="button" class="dp-chip${tr === k ? ' on' : ''}" data-sl="trans" data-val="${k}">${l}</button>`).join('')}<button type="button" class="dp-chip" data-sl="transall">Use on all slides</button></div>`;
    },
    text() {
      const l = this.lookNow(), chip = (act, val, body, on) => `<button type="button" class="dp-chip${on ? ' on' : ''}" data-sl="${act}" data-val="${val}">${body}</button>`, seg = (act, list, cur) => `<div class="dp-seg">${list.map(([v, b, n]) => `<button type="button" class="${v === cur ? 'on' : ''}" data-sl="${act}" data-val="${v}" aria-label="${n || b}">${b}</button>`).join('')}</div>`, t = this.picked, bp = PtKid(PtKid(t?.e, 'txBody'), 'bodyPr');
      return `${FontPick.row(l.font, 'data-sl="font" data-val', FontPick.taste(t?.el?.textContent || ''), 'data-sl="panel" data-val="fonts"')}
        <div class="sl-more2"><button type="button" class="dp-chip" data-sl="panel" data-val="styles">${icon('i-star-on')}Ready-made looks</button><button type="button" class="dp-chip" data-sl="panel" data-val="spacing">${icon('i-type')}Capitals and spacing</button></div>
        <div class="dp-two"><div><p class="dp-label">Size</p><div class="dp-step"><button type="button" class="etool" data-sl="grow" data-val="-1" aria-label="Smaller">${icon('i-minus')}</button><input type="number" inputmode="decimal" min="4" max="400" id="sl-size" value="${l.sz || ''}" aria-label="Size"><button type="button" class="etool" data-sl="grow" data-val="1" aria-label="Bigger">${icon('i-plus')}</button></div></div>
        <div><p class="dp-label">Style</p><div class="dp-row">${chip('b', '', '<b>B</b>', l.b)}${chip('i', '', '<i>I</i>', l.i)}${chip('u', '', '<u>U</u>', l.u)}${chip('s', '', '<s>S</s>', l.s)}</div></div></div>
        <p class="dp-label">Colour</p>${this.dots('ink', l.c)}
        <p class="dp-label">Marker</p><div class="dp-row"><button type="button" class="dp-dot is-none" data-sl="hi" data-val="none" aria-label="None"></button>${['#FFF176', '#B9F6CA', '#B3E5FC', '#F8BBD0', '#FFCC80'].map(c => `<button type="button" class="dp-dot" style="--c:${c}" data-sl="hi" data-val="${c}" aria-label="Marker"></button>`).join('')}</div>
        <div class="dp-two"><div><p class="dp-label">Line up</p>${seg('align', [['l', icon('i-align-l'), 'Left'], ['ctr', icon('i-align-c'), 'Centre'], ['r', icon('i-align-r'), 'Right'], ['just', icon('i-align-j'), 'Both sides']], { left: 'l', center: 'ctr', right: 'r', justify: 'just' }[l.align])}</div>
        ${t?.kind === 'table' ? '' : `<div><p class="dp-label">Up and down</p>${seg('anchor', [['t', 'Top'], ['ctr', 'Middle'], ['b', 'Bottom']], bp?.getAttribute('anchor') || '')}</div>`}</div>
        <p class="dp-label">Points</p><div class="dp-row">${chip('bullet', 'none', 'None', !l.bullet)}${['•', '–', '✓', '➢', '■', '★'].map(c => chip('bullet', c, c, l.bullet === c)).join('')}${chip('bullet', 'arabicPeriod', '1.')}${chip('bullet', 'alphaLcParenR', 'a)')}${chip('bullet', 'romanUcPeriod', 'I.')}${chip('level', '-1', icon('i-outdent'))}${chip('level', '1', icon('i-indent'))}</div>
        <p class="dp-label">Space between lines</p><div class="dp-row">${[['0.9', 'Tight'], ['1', '1'], ['1.2', '1.2'], ['1.5', '1.5'], ['2', '2']].map(([v, n]) => chip('space', v, n)).join('')}${chip('up', '1', 'x²')}${chip('up', '-1', 'x₂')}${chip('up', '0', 'x')}${chip('link', '', `${icon('i-link')}Link`)}</div>`;
    },
    fonts() { return `<div class="dp-back"><button type="button" class="dp-chip" data-sl="panel" data-val="text">${icon('i-chev')}Words</button><b>Fonts</b></div>${FontPick.all(this.lookNow().font, 'data-sl="font" data-val', FontPick.taste(this.picked?.el?.textContent || ''))}`; },
    shape() {
      const t = this.picked, line = t.kind === 'cxnSp', w = t.line ? Math.round(t.line.w * .75 * 100) / 100 : 0, chip = (act, val, body, on) => `<button type="button" class="dp-chip${on ? ' on' : ''}" data-sl="${act}" data-val="${val}">${body}</button>`;
      return `${line || t.kind === 'pic' ? '' : `<p class="dp-label">Fill</p>${this.dots('fill', t.fill?.c?.hex || '', true)}${t.fill ? `<div class="dp-row" style="margin-top:var(--s3)">${[[0, 'Solid'], [25, '25%'], [50, '50%'], [75, '75%']].map(([v, n]) => chip('see', v, v ? `${n} see-through` : n, !t.fill.stops && this.p.seen(t) === v)).join('')}${chip('blend', '', 'Two colours', t.fill.stops)}</div>` : ''}`}
        <p class="dp-label">${line ? 'Colour' : 'Edge'}</p>${this.dots('stroke', t.line?.c?.hex || '', !line)}
        <p class="dp-label">Thickness</p><div class="dp-row">${[.75, 1.5, 3, 4.5, 6, 10].map(v => chip('thick', v, v, Math.abs(w - v) < .2)).join('')}</div>
        <p class="dp-label">Kind of line</p><div class="dp-row">${[['solid', 'Plain'], ['dash', 'Dashes'], ['sysDot', 'Dots'], ['dashDot', 'Dash and dot']].map(([v, n]) => chip('dash', v, n, (t.line?.dashed || 'solid') === v)).join('')}</div>
        ${line ? `<p class="dp-label">Ends</p><div class="dp-row">${chip('ends', 'none', 'No arrows', !t.line?.head && !t.line?.tail)}${chip('ends', 'tail', 'Arrow', !t.line?.head && t.line?.tail)}${chip('ends', 'both', 'Both ends', t.line?.head && t.line?.tail)}</div>` : ''}
        <div class="dp-row" style="margin-top:var(--s4)">${chip('shadow', '', 'Shadow')}${chip('takelook', '', 'Copy the look')}${this.brush ? chip('givelook', '', 'Paste the look') : ''}${t.kind === 'sp' ? chip('panel', 'become', 'Change the shape') : ''}</div>`;
    },
    become() { return EDITORS_DECK_SHAPES('become'); },
    place() {
      const t = this.picked, chip = (act, val, body, on) => `<button type="button" class="dp-chip${on ? ' on' : ''}" data-sl="${act}" data-val="${val}">${body}</button>`, id = this.p.id(t.e), st = this.p.steps(this.slide).filter(s => s.some(x => x.spid === id)), lines = st.some(s => s.some(x => x.spid === id && x.from >= 0));
      return `${t.group ? '' : `<p class="dp-label">Move to</p><div class="dp-row">${[['l', 'Left'], ['c', 'Centre'], ['r', 'Right'], ['t', 'Top'], ['m', 'Middle'], ['b', 'Bottom'], ['full', 'Fill the slide']].map(([v, n]) => chip('to', v, n)).join('')}</div>
        <p class="dp-label">Turn</p><div class="dp-row">${chip('turn', '-90', `${icon('i-turn-l')}Left`)}${chip('turn', '90', `${icon('i-turn-r')}Right`)}${t.kind === 'table' ? '' : chip('flip', 'fh', `${icon('i-flip')}Mirror`) + chip('flip', 'fv', 'Upside down')}</div>`}
${t.group ? '' : `<p class="dp-label">Exact place and size, in cm</p><div class="sl-exact">${[['x', 'From left'], ['y', 'From top'], ['w', 'Width'], ['h', 'Height']].map(([k, n]) => `<label><span>${n}</span><input type="number" inputmode="decimal" step="0.1" data-exact="${k}" value="${+(t[k] / 96 * 2.54).toFixed(2)}"></label>`).join('')}</div>`}
        <p class="dp-label">Which is on top</p><div class="dp-row">${chip('order', 'front', 'To the front')}${chip('order', 'up', 'One up')}${chip('order', 'down', 'One down')}${chip('order', 'back', 'To the back')}</div>
        ${t.group ? '' : `<p class="dp-label">In the show</p><div class="dp-row">${chip('come', 'none', 'Always there', !st.length)}${chip('come', 'all', 'Comes in on a tap', st.length && !lines)}${t.canType && t.kind === 'sp' ? chip('come', 'lines', 'One line at a time', lines) : ''}</div>${st.length ? `<p class="dp-label">How it comes</p><div class="dp-row">${Object.entries(this.p.WAYS).map(([k, w]) => chip('how', k, w[0], st[0].find(x => x.spid === id).how === k)).join('')}</div>${this.p.steps(this.slide).some(s => s.some(x => x.spid !== id)) ? `<div class="dp-row" style="margin-top:var(--s3)">${chip('turn-order', '-1', 'Come sooner')}${chip('turn-order', '1', 'Come later')}</div>` : ''}` : ''}`}
        <div class="dp-row" style="margin-top:var(--s4)">${chip('describe', '', 'Describe it for blind readers')}</div>`;
    },
    pic() { const l = this.p.pictureLook(this.picked), pull = (k, n, v, lo) => `<label class="sl-pull"><span>${n}</span><input class="range no-swipe" type="range" data-sl="${k}" min="${lo}" max="${lo ? 80 : 90}" step="5" value="${v}"></label>`; return `<div class="dp-row"><button type="button" class="dp-chip" data-sl="swap">${icon('i-image')}Change picture</button><button type="button" class="dp-chip${l.grey ? ' on' : ''}" data-sl="grey">Black and white</button><button type="button" class="dp-chip" data-sl="aspic">As it was</button></div>${pull('light', 'Light', l.light, -80)}${pull('contrast', 'Contrast', l.contrast, -80)}${pull('dim', 'See-through', l.see, 0)}<p class="dp-label">Cut to</p><div class="dp-row">${[['0', 'Whole picture'], ['1', 'Square'], [4 / 3, '4 : 3'], [16 / 9, '16 : 9'], [3 / 4, '3 : 4']].map(([v, n]) => `<button type="button" class="dp-chip" data-sl="crop" data-val="${v}">${n}</button>`).join('')}</div><p class="dp-label">Shape</p><div class="dp-tiles dp-shapes sl-shapes">${['rect', 'roundRect', 'ellipse', 'hexagon', 'diamond', 'star5', 'heart', 'cloud'].map(k => `<button type="button" class="dp-tile" data-sl="become" data-val="${k}" aria-label="${k}"><svg viewBox="-1 -1 38 30"><path d="${Pptx.outline(k, 36, 28)}"/></svg></button>`).join('')}</div>`; },
    table() {
      const t = this.picked, pr = PtDeep(t.e, 'tblPr')[0], on = n => /^(1|true)$/.test(pr?.getAttribute(n) || ''), chip = (act, val, body, x) => `<button type="button" class="dp-chip${x ? ' on' : ''}" data-sl="${act}" data-val="${val}">${body}</button>`, c = this.cellAt();
      return `<p class="dp-label">Next to row ${c.r + 1}, column ${c.c + 1}</p><div class="dp-row">${chip('tab', 'row', 'Add a row')}${chip('tab', 'col', 'Add a column')}${chip('tab', 'norow', 'Delete the row')}${chip('tab', 'nocol', 'Delete the column')}</div>
        <p class="dp-label">This cell</p>${this.dots('cell', undefined, true)}
        <p class="dp-label">Look</p><div class="dp-row">${chip('flag', 'firstRow', 'Heading row', on('firstRow'))}${chip('flag', 'firstCol', 'First column', on('firstCol'))}${chip('flag', 'lastRow', 'Total row', on('lastRow'))}${chip('flag', 'bandRow', 'Stripes', on('bandRow'))}</div>`;
    },
    find() { return `<div class="dp-find"><input id="sl-find" type="search" placeholder="Find" aria-label="Find" autocomplete="off"><output id="sl-hits"></output><button type="button" class="etool" data-sl="hit" data-val="-1" aria-label="Previous">${icon('i-up')}</button><button type="button" class="etool" data-sl="hit" data-val="1" aria-label="Next">${icon('i-down')}</button><input id="sl-with" type="text" placeholder="Change to" aria-label="Change to" autocomplete="off"><span></span><button type="button" class="dp-chip" data-sl="swapall" style="grid-column:span 2">Change all</button></div>`; },
    more() {
      const t = (act, ic, label, val = '') => `<button type="button" class="dp-tile" data-sl="${act}"${val ? ` data-val="${val}"` : ''}>${icon(ic)}${label}</button>`;
      return `<div class="dp-tiles">${t('script', 'i-write', 'Words of every slide')}${t('notes', 'i-comment', 'Notes')}${t('panel', 'i-search', 'Find and change', 'find')}${t('pdf', 'i-pdf', 'Save as PDF')}${t('handout', 'i-print', 'Handouts')}${t('pictures', 'i-image', 'As pictures')}${t('words', 'i-doc', 'Words as a document')}${t('read', 'i-speaker', 'Read aloud')}${t('footers', 'i-hash', 'Numbers and footer')}${t('addfile', 'i-merge', 'Add slides from a file')}${t('overview', 'i-organise', 'All slides')}${t('panel', 'i-clock', 'Practise and auto-play', 'own')}${t('check', 'i-check', 'Check the slides')}${t('logo', 'i-tag', 'Logo on all')}${t('slim', 'i-minus', 'Make the file smaller')}</div>`;
    }
  },
  cellAt() { const c = this.lastCell && this.picked?.cells?.[this.lastCell]; return c || this.picked.cells[0]; },
  openPanel(name) {
    if (this.typing && !/^(text|fonts|styles|spacing)$/.test(name)) { if (this.typing.cell) this.lastCell = this.typing.cell.n; this.stopTyping(); }
    if (/^(text|fonts|styles|spacing|shape|become|place|pic|table)$/.test(name) && !this.picked) return this.closePanel(); if (name === 'many' && !this.many) return this.closePanel();
    this.panel = name; this.host.classList.add('is-panel'); const el = $('#sl-panel');
    el.innerHTML = this.panels[name].call(this); el.hidden = false; el.scrollTop = 0; $('#sl-ctx').hidden = true;
    $$('#editor-tools [aria-expanded]').forEach(b => b.setAttribute('aria-expanded', b.dataset.val === name));
    const lays = this.p.layouts();
    $$('[data-lay]', el).forEach(i => { const e = this.p.draw(lays[+i.dataset.lay].part); this.sketch(e, lays[+i.dataset.lay].part); e.style.transform = `scale(${i.clientWidth / this.p.w})`; e.style.transformOrigin = '0 0'; i.replaceChildren(e); });
    this.wired(el);
    const f = $('#sl-find'); if (f) { f.focus(); f.oninput = () => this.look4(f.value); f.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); this.act('hit', 1); } }; }
    const z = $('#sl-size'); if (z) z.onchange = () => { const v = +z.value; if (v >= 4 && v <= 400) this.words((t, g, c) => this.p.style(t, { sz: v }, g, c)); };
  },
  /** A layout has nothing on it to draw, so its places are shown as grey blocks. */
  sketch(el, part) {
    for (const t of el.querySelectorAll('.ps-t')) t.remove();
    for (const s of PtKids(Pptx.tree(this.p.xml(part)), 'sp')) {
      const ph = Pptx.ph(s), type = ph?.getAttribute('type') || ''; if (!ph || /^(dt|ftr|sldNum)$/.test(type)) continue;
      let b = this.p.box(PtPath(s, 'spPr', 'xfrm')); if (!b) for (const u of this.p.above(s, { ...this.p.family(this.slide), layout: null, slide: part, master: this.p.linked(part, 'slideMaster') })) b ||= this.p.box(PtPath(u, 'spPr', 'xfrm')); if (!b) continue;
      const d = document.createElement('div'); d.className = `sl-bone${/itle/.test(type) ? ' is-title' : type === 'pic' ? ' is-pic' : ''}`; d.style.cssText = `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px`; el.append(d);
    }
  },
  closePanel(quiet) {
    if (!this.panel) return; this.panel = null; this.host.classList.remove('is-panel');
    const el = $('#sl-panel'); el.hidden = true; el.innerHTML = '';
    $$('#editor-tools [aria-expanded]').forEach(b => b.setAttribute('aria-expanded', 'false'));
    if (!quiet) this.context();
  },
  again() { if (this.panel) { const y = $('#sl-panel').scrollTop, x = $('.is-scroll', $('#sl-panel'))?.scrollLeft; this.openPanel(this.panel); $('#sl-panel').scrollTop = y; if (x) $('.is-scroll', $('#sl-panel')).scrollLeft = x; } },

  look4(q) { this.hits = this.p.find(q); this.hitAt = -1; $('#sl-hits').textContent = q ? `${this.hits.length}` : ''; if (this.hits.length) this.toHit(1); },
  toHit(by) { if (!this.hits?.length) return; this.hitAt = (this.hitAt + by + this.hits.length) % this.hits.length; const h = this.hits[this.hitAt], n = this.p.slides.indexOf(h.slide), keep = this.panel; $('#sl-hits').textContent = `${this.hitAt + 1}/${this.hits.length}`; if (n !== this.at) { this.panel = null; this.at = n; this.picked = null; this.show(); this.panel = keep; } this.picked = this.things.find(t => t.e.contains(h.p)) || null; this.layout(); },

  /* ================= what the buttons do ================= */
  /** A place near the middle for something new. */
  spare(w, h) { const n = this.things.length % 5 * 14, k = Math.min(1, this.p.w * .8 / w, this.p.h * .8 / h); w *= k; h *= k; return { x: (this.p.w - w) / 2 + n, y: (this.p.h - h) / 2 + n, w, h }; },
  added(e, type) { this.closePanel(true); this.picked = { e }; this.changed(); if (this.picked && type) this.type(this.picked); },
  async sized(blob) { const u = URL.createObjectURL(blob); try { const im = new Image(); im.src = u; await im.decode(); return { w: im.naturalWidth, h: im.naturalHeight, im }; } finally { setTimeout(() => URL.revokeObjectURL(u), 1000); } },
  /** A picture as a slide can hold it: of a kind PowerPoint knows, and not needlessly large. */
  async ready(blob) {
    const s = await this.sized(blob), big = Math.max(s.w, s.h);
    if (/^image\/(png|jpeg|gif)$/.test(blob.type) && big <= 3000 && blob.size < 6e6) return { blob, ...s };
    const k = Math.min(1, 2400 / big), c = Pic.canvas(s.w * k, s.h * k); c.getContext('2d').drawImage(s.im, 0, 0, c.width, c.height);
    return { blob: await canvasBlob(c, blob.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', .9), w: c.width, h: c.height };
  },
  async act(a, val, el) {
    if (this.busy || !this.p) return;
    const p = this.p, t = this.picked, done = all => { this.changed(all); this.again(); };
    try {
      switch (a) {
        case 'undo': return this.step(this.past, this.ahead);
        case 'redo': return this.step(this.ahead, this.past);
        case 'zoom': this.zoom = 1; return this.layout();
        case 'done': if (this.typing?.cell) this.lastCell = this.typing.cell.n; return this.stopTyping();
        case 'panel': return this.panel === val ? this.closePanel() : this.openPanel(val);
        case 'count': { const n = await Dialog.ask({ title: 'Go to slide', message: `1 to ${p.slides.length}`, value: String(this.at + 1), type: 'number', ok: 'Go' }); return n && this.go(+n - 1); }
        case 'play': this.stopTyping(); this.closePanel(); return SlideShow.open(p, this.at, n => this.go(n));
        case 'openfile': return openAny('.pptx,.ppt,.odp,.pptm,.ppsx,.potx,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.ms-powerpoint,application/vnd.oasis.opendocument.presentation');

        /* slides */
        case 'start': {
          if (val) { const s = DeckLang.start(val, DeckLang.now($('#ds-find')?.value)); this.p.close(); this.p = PptxNew.fromDeck(s.slides, s.design); this.at = 0; this.changed(true); if (!$('#editor-title').value || /^Untitled/.test($('#editor-title').value)) $('#editor-title').value = s.label; }
          return this.openPanel('design');
        }
        case 'add': this.stopTyping(); this.picked = null; p.addSlide(p.layouts()[+val].part, this.at + 1); this.at++; this.closePanel(true); this.changed(true); return this.rail.children[this.at]?.scrollIntoView({ inline: 'center', block: 'nearest' });
        case 'copyslide': p.copySlide(this.at); this.at++; this.picked = null; return done(true);
        case 'dropslide': {
          if (p.slides.length === 1) return toast('A presentation needs one slide');
          p.dropSlide(this.at); this.at = Math.min(this.at, p.slides.length - 1); this.picked = null; done(true); return toast('Slide deleted. Undo brings it back.');
        }
        case 'shift': { const to = this.at + +val; if (to < 0 || to >= p.slides.length) return; p.moveSlide(this.at, to); this.at = to; return done(true); }
        case 'hide': p.hide(this.slide, !p.hidden(this.slide)); return done(true);
        case 'relay': this.picked = null; p.now = this.slide; p.draw(this.slide); p.relayout(this.slide, p.layouts()[+val].part); return done();
        case 'trans': p.setTransition(this.slide, val); done(); return SlideShow.taste(this.paper.firstChild, val);
        case 'transall': { const k = p.transition(this.slide).kind; for (const s of p.slides) p.setTransition(s, DECK_TRANSITIONS[k] ? k : 'none'); done(); return toast('Every slide now comes in this way'); }
        case 'design': PptxNew.dress(p, val); return done(true);
        case 'size': { const s = DECK_SIZES[val]; if (Math.abs(s[1] / s[2] - p.w / p.h) < .01) return; p.resizeTo(s[1], s[2]); return done(true); }
        case 'back': await p.background(this.slide, val === 'none' ? null : { colour: val }); return done();
        case 'backblend': { const fam = p.family(this.slide), sch = PtPath(fam.themeXml.documentElement, 'themeElements', 'clrScheme'), c = n => p.color(PtKid(sch, n), fam).hex; await p.background(this.slide, { from: c('lt2'), to: c('accent2') }); return done(); }
        case 'backpic': { const got = await Pic.choose('Picture behind the slide'); if (!got) return; await p.background(this.slide, { blob: (await this.ready(got.blob)).blob }); return done(); }
        case 'backall': {
          const bg = PtDeep(p.xml(this.slide), 'bg')[0], rid = PtRid(PtDeep(bg, 'blip')[0], 'embed'), pic = rid && p.rels(this.slide).get(rid)?.target;
          for (const s of p.slides) { if (s === this.slide) continue; const c = PtDeep(p.xml(s), 'cSld')[0]; PtKid(c, 'bg')?.remove(); if (bg) { const n = c.ownerDocument.importNode(bg, true); c.prepend(n); if (pic) PtDeep(n, 'blip')[0].setAttributeNS(PtNS.r, 'r:embed', p.link(s, 'image', pic)); } p.keep(s); }
          return done(true);
        }

        /* adding */
        case 'text': return this.added(p.addText(this.slide, this.spare(p.w * .4, 48), { sz: 24 }), true);
        case 'shape': return this.added(p.addShape(this.slide, val, this.spare(p.h * .3, /^(ellipse|star|heart|sun|donut|pentagon|octagon|hexagon)/.test(val) ? p.h * .3 : p.h * .22)));
        case 'line': return this.added(p.addShape(this.slide, val, { ...this.spare(p.w * .3, 0) }));
        case 'table': { const [r, c] = val.split(',').map(Number); return this.added(p.addTable(this.slide, r, c, this.spare(p.w * .8, r * 42))); }
        case 'picture': {
          const got = await Pic.choose(); if (!got) return; const s = await this.ready(got.blob);
          if (t?.ph === 'pic' && t.empty) { const k = Math.min(t.w / s.w, t.h / s.h), w = s.w * k, h = s.h * k; const e = await p.addPicture(this.slide, s.blob, { x: t.x + (t.w - w) / 2, y: t.y + (t.h - h) / 2, w, h }, got.name); p.remove(t); return this.added(e); }
          return this.added(await p.addPicture(this.slide, s.blob, this.spare(...((k => [s.w * k, s.h * k])(Math.min(1, p.w * .5 / s.w, p.h * .6 / s.h)))), got.name));
        }
        case 'scan': return await ScanIn.into.deck(this);
        case 'qr': {
          const text = await Dialog.ask({ title: 'QR code', message: 'A link, a phone number, or any words', placeholder: 'https://', ok: 'Add' }); if (!text) return;
          return this.added(await p.addPicture(this.slide, await this.qr(text), this.spare(p.h * .3, p.h * .3), 'QR code'));
        }
        case 'paste': return this.clip && this.added(p.drop1(this.slide, this.clip, this.clip.from === this.slide ? 20 : 0));
        case 'footers': return this.askFooters();
        case 'addfile': return this.addFile();

        /* what is picked */
        case 'type': return this.type(t, null, t.kind === 'table' ? { cell: this.lastCell || 0 } : undefined);
        case 'cellnext': { const n = this.typing.cell.n + 1, k = this.typing.t; this.stopTyping(); this.lastCell = n % k.cells.length; return this.type(this.picked, null, { cell: this.lastCell }); }
        case 'twin': this.clip = p.lift(t); return this.added(p.drop1(this.slide, this.clip));
        case 'delete': if (!t) return; this.picked = null; p.remove(t); this.closePanel(true); return this.changed();
        case 'order': p.order(t, val); return done();
        case 'to': { const b = t, W = p.w, H = p.h, o = { l: { x: W * .05 }, c: { x: (W - b.w) / 2 }, r: { x: W * .95 - b.w }, t: { y: H * .05 }, m: { y: (H - b.h) / 2 }, b: { y: H * .95 - b.h } }[val] || (k => ({ w: b.w * k, h: b.h * k, x: (W - b.w * k) / 2, y: (H - b.h * k) / 2 }))(t.kind === 'pic' ? Math.min(W / b.w, H / b.h) : 1); if (val === 'full' && t.kind !== 'pic') Object.assign(o, { x: 0, y: 0, w: W, h: H }); p.place(t, o); return done(); }
        case 'turn': p.place(t, { rot: (t.rot || 0) + +val }); return done();
        case 'flip': p.place(t, { [val]: !t[val] }); return done();
        case 'come': { const how = p.steps(this.slide).flat().find(x => x.spid === p.id(t.e))?.how; val === 'none' ? p.unstep(this.slide, p.id(t.e)) : p.step(this.slide, t, val === 'lines', how); return done(); }
        case 'describe': { const n = p.nv(t.e), s = await Dialog.ask({ title: 'Describe it', message: 'Read out to people who cannot see the slide.', value: n.getAttribute('descr') || '', ok: 'Save' }); if (s === null) return; p.describe(t, s); return this.changed(); }
        case 'fill': p.paint(t, val === 'none' ? '' : val); return done();
        case 'stroke': p.stroke(t, { colour: val === 'none' ? '' : val, ...(t.line ? {} : { w: 2.25 }) }); return done();
        case 'thick': p.stroke(t, { w: +val }); return done();
        case 'dash': p.stroke(t, { dash: val }); return done();
        case 'ends': p.stroke(t, { head: val === 'both' ? 'triangle' : '', tail: val === 'none' ? '' : 'triangle' }); return done();
        case 'shadow': p.shade(t); return done();
        case 'become': p.become(t, val); return done();
        case 'swap': { const got = await Pic.choose(); if (!got) return; const s = await this.ready(got.blob); await p.swapPicture(t, s.blob); p.place(t, { h: t.w * s.h / s.w }); return done(); }
        case 'crop': { const im = $('img', t.el); if (!im) return; await im.decode(); p.cropPicture(t, +val, { w: im.naturalWidth, h: im.naturalHeight }); return done(); }
        case 'tab': { const c = this.cellAt(); if (p.tableDo(t, val, c.r, c.c) === false) return toast('A table needs at least one'); this.lastCell = 0; return done(); }
        case 'flag': p.tableFlag(t, val); return done();
        case 'cell': p.cellFill(t, this.cellAt().tc, val === 'none' ? '' : val); return done();

        /* words */
        case 'b': case 'i': case 'u': case 's': { const now = this.lookNow()[a]; this.words((x, g, c) => p.style(x, { [a]: !now }, g, c)); return this.again(); }
        case 'grow': { const now = this.lookNow().sz || 18; this.words((x, g, c) => p.grow(x, +val, g, c, now)); return this.again(); }
        case 'ink': this.words((x, g, c) => p.style(x, { c: val }, g, c)); return this.again();
        case 'hi': this.words((x, g, c) => p.style(x, { hi: val === 'none' ? '' : val }, g, c)); return this.again();
        case 'font': FontPick.used(val); this.words((x, g, c) => p.style(x, { font: DocHtml.FONTS[val].word }, g, c)); return this.again();
        case 'up': this.words((x, g, c) => p.style(x, { up: +val }, g, c)); return this.again();
        case 'align': { const now = this.lookNow().align, to = val || ({ left: 'ctr', start: 'ctr', center: 'r', right: 'l' }[now] || 'l'); this.words((x, g, c) => p.paras(x, { algn: to }, g, c)); return this.again(); }
        case 'anchor': if (t?.canType) { this.stopTyping(); p.bodyPr(this.picked, { anchor: val }); return done(); } return;
        case 'list': { const has = this.lookNow().bullet; return this.words((x, g, c) => p.paras(x, { bullet: has ? 'none' : '•' }, g, c)); }
        case 'bullet': this.words((x, g, c) => p.paras(x, { bullet: val }, g, c)); return this.again();
        case 'level': this.words((x, g, c) => p.paras(x, { lvl: +val }, g, c)); return this.again();
        case 'space': this.words((x, g, c) => p.paras(x, { space: +val }, g, c)); return this.again();
        case 'link': {
          const g = this.typing && this.marked(), y = this.typing, cell = y?.cell?.n; this.stopTyping();
          const to = await Dialog.ask({ title: 'Link', message: 'Leave it empty to take a link away.', placeholder: 'https://', ok: 'Save' }); if (to === null || !this.picked) return;
          const url = to.trim() && (/^[a-z][a-z0-9+.-]*:/i.test(to.trim()) ? to.trim() : /@/.test(to) ? `mailto:${to.trim()}` : `https://${to.trim()}`);
          if (url && !/^(https?|mailto|tel):/i.test(url)) return toast('That is not a link that can be used');
          p.style(this.picked, { link: url }, g && !g.none ? g : null, cell !== undefined ? this.picked.cells[cell] : null); return done();
        }

        /* the whole file */
        case 'notes': return this.editNotes();
        case 'hit': return this.toHit(+val);
        case 'swapall': {
          const q = $('#sl-find').value; if (!q) return; const hits = p.find(q), keep = $('#sl-with').value; if (!hits.length) return toast('Not found');
          p.replace(hits, keep); this.changed(true); this.look4(q); return toast(`Changed ${hits.length}`);
        }
        case 'pdf': case 'handout': case 'pictures': case 'words': return await this.out(a);
        case 'read': this.stopTyping(); this.closePanel(); await Editor.save(); return Editor.rec?.id && ToolKit.on('file-read', Editor.rec);
        default: return await this.moreAct(a, val);
      }
    } catch (err) { console.error(err); toast(err.message || 'That did not work'); this.show(); }
    void el;
  },

  async qr(text) {
    const c = DocQr.make(text.trim()); if (!c) throw new Error('That is too long for a QR code');
    const n = c.n + DocQr.EDGE * 2, q = Math.ceil(900 / n), v = Pic.canvas(n * q, n * q), g = v.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, n * q, n * q); g.fillStyle = '#000';
    for (let y = 0; y < c.n; y++) for (let x = 0; x < c.n; x++) if (c.at(x, y)) g.fillRect((x + DocQr.EDGE) * q, (y + DocQr.EDGE) * q, q, q);
    return canvasBlob(v);
  },
  async editNotes() {
    this.stopTyping(); const s = this.slide, was = this.p.notes(s);
    Sheet.open(`<div id="sn-all"><h2 id="sheet-title">Notes for slide ${this.at + 1}</h2><p class="sheet-sub">Only you see these: while showing the slides, and on handouts.</p>
      <textarea id="sn-text" class="sl-notebox" rows="7" placeholder="What to say on this slide">${esc(was)}</textarea><button type="button" class="btn btn-primary" id="sn-ok" style="width:100%;margin-top:var(--s4)">Save</button></div>`);
    $('#sn-ok').onclick = () => { const v = $('#sn-text').value; Sheet.close(); if (v === was) return; this.p.setNotes(s, v); this.changed(); };
  },
  askFooters() {
    this.stopTyping(); const all = this.p.slides.map(s => this.p.footerOf(s)), has = k => all.some(f => f[k]), ftr = all.find(f => f.ftr)?.ftr, words = ftr ? this.p.lines(PtKid(ftr, 'txBody')).join(' ') : '';
    Sheet.open(`<div id="sf-all"><h2 id="sheet-title">Numbers and footer</h2><p class="sheet-sub">At the foot of every slide but the opening one.</p>
      <label class="sl-tick"><input type="checkbox" id="sf-num"${has('sldNum') || !all.some(f => Object.keys(f).length) ? ' checked' : ''}><span>Slide number</span></label><label class="sl-tick"><input type="checkbox" id="sf-date"${has('dt') ? ' checked' : ''}><span>Today's date</span></label>
      <div class="search" style="margin-top:var(--s4)"><input id="sf-text" type="text" placeholder="Words, such as your company" value="${esc(words)}" aria-label="Footer words"></div>
      <button type="button" class="btn btn-primary" id="sf-ok" style="width:100%;margin-top:var(--s5)">Put them on</button></div>`);
    $('#sf-ok').onclick = () => { const o = { num: $('#sf-num').checked, date: $('#sf-date').checked ? new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '', text: $('#sf-text').value.trim() }; Sheet.close(); this.p.footers(o); this.changed(true); };
  },
  /** The slides of another file, after this one, as pictures of themselves or, from ours, as real slides. */
  async addFile() {
    this.stopTyping(); const f = await pickFile('.pptx,.pptm,.ppsx,.potx,application/vnd.openxmlformats-officedocument.presentationml.presentation'); if (!f) return;
    DocEdit.busy('Bringing in the slides', f.name);
    let other;
    try {
      other = await Pptx.open(f); let at = this.at;
      for (const s of other.slides) {
        // The words and pictures come over; the look becomes this file's own.
        const type = other.xml(other.linked(s, 'slideLayout')).documentElement.getAttribute('type') || 'obj', to = this.p.addSlide(PptxNew.layoutFor(this.p, type), ++at), k = Math.min(this.p.w / other.w, this.p.h / other.h), dx = (this.p.w - other.w * k) / 2, dy = (this.p.h - other.h * k) / 2;
        for (const e of PtKids(Pptx.tree(this.p.xml(to)), 'sp')) e.remove();
        other.now = s; other.draw(s);
        for (const t of other.things.filter(x => !x.group)) {
          const c = other.lift(t), ph = Pptx.ph(t.e); let xml = c.xml, ok = true;
          for (const [i, r] of c.rels.entries()) {
            if (r.out) xml = xml.replaceAll(`="${r.id}"`, `="fy-${i}"`).replaceAll(`="fy-${i}"`, `="${this.p.link(to, r.type, r.target, true)}"`);
            else if (r.type === 'image' && other.parts.has(r.target) && Pptx.IMG[r.target.split('.').pop().toLowerCase()]) xml = xml.replaceAll(`="${r.id}"`, `="${await this.p.media(to, new Blob([other.parts.get(r.target)], { type: Pptx.IMG[r.target.split('.').pop().toLowerCase()] }))}"`);
            else ok = false;
          }
          if (!ok) { const c2 = await PptxOut.canvas(this.alone(other, t), t.w, t.h, Math.round(t.w * 2)); await this.p.addPicture(to, await canvasBlob(c2), { x: dx + t.x * k, y: dy + t.y * k, w: t.w * k, h: t.h * k }); continue; }
          const e = this.p.add(to, xml), full = ph && !t.empty; if (ph && !full) { e.remove(); this.p.keep(to); continue; }
          this.p.place({ ...t, e, part: to }, { x: dx + t.x * k, y: dy + t.y * k, w: t.w * k, h: t.h * k });
        }
        const say = other.notes(s); if (say.trim()) this.p.setNotes(to, say);
      }
      const n = other.slides.length; this.at++; this.changed(true); toast(`Added ${n} slide${n === 1 ? '' : 's'}`);
    } finally { Sheet.close(); other?.close(); }
  },
  alone(p, t) { const d = document.createElement('div'); d.className = 'ps'; d.style.cssText = `width:${t.w}px;height:${t.h}px;background:transparent`; const e = t.el.cloneNode(true); e.style.left = e.style.top = '0'; e.style.transform = ''; d.append(e); return d; },

  async out(what) {
    this.stopTyping(); this.closePanel();
    const p = this.p, name = ($('#editor-title').value || 'Presentation').replace(/\.(pptx?|pdf)$/i, ''); let per = 0;
    if (what === 'handout') { per = +(await Dialog.choose({ title: 'Handouts', message: 'Several slides on a sheet, to give to people.', options: [{ value: '2', label: '2 to a page, with your notes', icon: 'i-doc' }, { value: '3', label: '3 to a page, with lines to write on', icon: 'i-doc' }, { value: '4', label: '4 to a page', icon: 'i-organise' }, { value: '6', label: '6 to a page', icon: 'i-organise' }] })); if (!per) return; }
    this.busy = true;
    try {
      if (what === 'words') {
        const html = p.slides.map((s, i) => { const w = p.readSlide(s), n = p.notes(s).trim(); return `<h2>${esc(w.title || `Slide ${i + 1}`)}</h2>${w.body.length ? `<ul>${w.body.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}${n ? `<blockquote>${esc(n).replace(/\n/g, '<br>')}</blockquote>` : ''}`; }).join('');
        await Storage.save({ name: `${name} — words`, kind: 'doc', bucket: 'recent' }, html);
      } else if (what === 'pictures') {
        const list = PptxOut.shown(p), files = [];
        for (const [i, s] of list.entries()) { DocEdit.busy('Making the pictures', `${i + 1} of ${list.length}`); const c = await PptxOut.slide(p, s); files.push({ name: `${name} ${String(i + 1).padStart(2, '0')}.png`, blob: await canvasBlob(c) }); }
        Sheet.close();
        if (files.length === 1) await Storage.save({ name: files[0].name, kind: 'image', bucket: 'recent' }, files[0].blob);
        else { downloadBlob(await Zip.write(files), `${name} pictures.zip`); toast(`${files.length} pictures, in one zip file`); return; }
      } else {
        const say = (i, n) => DocEdit.busy(what === 'pdf' ? 'Making the PDF' : 'Making the handouts', `${i} of ${n}`), bytes = what === 'pdf' ? await PptxOut.pdf(p, { onProgress: say }) : await PptxOut.handout(p, per, { onProgress: say });
        await Storage.save({ name: `${name}${what === 'pdf' ? '' : ' — handout'}.pdf`, kind: 'pdf', bucket: 'recent' }, new Blob([bytes], { type: 'application/pdf' }));
        Sheet.close();
      }
      await Workspace.reload(); App.refresh(); toast('Saved in Files');
    } finally { this.busy = false; if (Sheet.isOpen) Sheet.close(); this.show(); }
  },

  /* ================= keys ================= */
  key(e) {
    if (App.screen !== 'editor' || Sheet.isOpen || $('#present')) return;
    const ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), field = e.target.closest?.('input, textarea, select'), stop = fn => { e.preventDefault(); fn(); };
    if (ctrl && k === 's') return stop(() => { this.stopTyping(); Editor.save({ quiet: false }); });
    if (ctrl && k === 'f') return stop(() => this.openPanel('find'));
    if (field) return;
    if (this.many) { const by = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k]; if (k === 'escape') return stop(() => this.endMany()); if (/^(delete|backspace)$/.test(k)) return stop(() => this.act('dropmany')); if (ctrl && k === 'g') return stop(() => this.act('group')); if (ctrl && k === 'd') return stop(() => this.act('twinmany')); if (by) return stop(() => { const n = e.shiftKey ? 10 : 2; for (const t of this.manyThings()) this.p.place(t, { x: t.x + by[0] * n, y: t.y + by[1] * n }); this.changed(); }); }
    if (ctrl && k === 'a' && !this.typing) return stop(() => { this.many = new Set(this.things.filter(t => !t.group && !t.empty).map(t => t.e)); this.picked = null; this.closePanel(true); this.context(); this.layout(); });
    if (ctrl && /^[biu]$/.test(k) && this.picked) return stop(() => this.act(k));
    if (this.typing) { if (k === 'escape') return stop(() => this.act('done')); if (k === 'tab') return stop(() => this.typing.cell ? this.act('cellnext') : this.act('level', e.shiftKey ? -1 : 1)); return; }
    if (ctrl && k === 'z') return stop(() => this.act(e.shiftKey ? 'redo' : 'undo')); if (ctrl && k === 'y') return stop(() => this.act('redo'));
    if (ctrl && k === 'c' && this.picked && !this.picked.group) return stop(() => { this.clip = this.p.lift(this.picked); toast('Copied'); });
    if (ctrl && k === 'v' && this.clip) return stop(() => this.act('paste')); if (ctrl && k === 'd' && this.picked) return stop(() => this.act('twin'));
    if (k === 'f5') return stop(() => this.act('play'));
    if (k === 'escape') return stop(() => this.back());
    const t = this.picked, by = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[k];
    if (t && !t.group) {
      if (k === 'delete' || k === 'backspace') return stop(() => this.act('delete')); if (k === 'enter' && (t.canType || t.kind === 'table')) return stop(() => this.act('type'));
      if (by) return stop(() => { const n = e.shiftKey ? 10 : 2; this.p.place(t, { x: t.x + by[0] * n, y: t.y + by[1] * n }); this.changed(); });
    }
    if (by || /^page(up|down)$/.test(k)) stop(() => this.go(this.at + (/left|up/.test(k) ? -1 : 1)));
  },
  back() {
    if (SlideShow.el) { SlideShow.close(); return true; }
    if (this.typing) { this.act('done'); return true; }
    if (this.panel) { this.closePanel(); return true; }
    if (this.many) { this.endMany(); return true; }
    if (this.picked) { this.unpick(); return true; }
    return false;
  },

  /* ================= saving ================= */
  async serialize() {
    if (this.broken) return this.broken;
    if (!Editor.rec?.id && !this.touched && !this.typing) return '';        // nothing done yet
    if (this.typing) this.flush();
    const first = this.p.slides[0], key = this.p.text(first) + this.p.text(this.p.family(first).theme);
    if (key !== this.picKey) try { const now = this.p.now; this.pic = (await PptxOut.slide(this.p, first, 360)).toDataURL('image/jpeg', .82); this.p.now = now; this.picKey = key; } catch (err) { console.warn(err); }
    return this.p.save();
  },
  thumb() { return this.pic || null; },
  props() { const { preservedOriginal, format, why, ...own } = Editor.rec?.props || {}; void preservedOriginal; void format; void why; return { ...own, slides: this.p?.slides.length || 0 }; },
  async download() {
    const how = await Dialog.choose({ title: 'Download', options: [{ value: 'pptx', label: 'PowerPoint file (.pptx)', icon: 'i-deck' }, { value: 'pdf', label: 'PDF', icon: 'i-pdf' }] }); if (!how) return;
    this.stopTyping(); const name = ($('#editor-title').value.trim() || 'Presentation').replace(/\.(pptx?|pdf)$/i, '');
    try { downloadBlob(how === 'pptx' ? await this.p.save() : new Blob([await PptxOut.pdf(this.p)], { type: 'application/pdf' }), `${name}.${how}`); toast('Downloaded'); } catch (err) { console.error(err); toast('That did not work'); }
  },
  sidePanel() {
    if (!this.p) return ''; const p = this.p, row = (k, v) => `<div class="eside-row"><span class="k">${esc(k)}</span><span class="v">${esc(String(v))}</span></div>`, n = p.slides.filter(s => p.notes(s).trim()).length, h = p.slides.filter(s => p.hidden(s)).length;
    return `<h3>Presentation</h3>${row('Slides', p.slides.length)}${row('With notes', n || 'none')}${h ? row('Skipped in the show', h) : ''}`;
  },
  destroy() { this.noMoulds(); this.host?.classList.remove('is-panel'); $('#screen-editor').classList.remove('sl-typing'); if (this.typing) this.typing = null; this.off?.forEach(f => f()); SlideShow.close(); this.p?.close(); clearTimeout(this.wait); clearTimeout(this.selWait); }
});

const EDITORS_DECK_SHAPES = act => `<p class="dp-label">Choose a shape</p><div class="dp-tiles dp-shapes sl-shapes">${DECK_SHAPES.map(k => `<button type="button" class="dp-tile" data-sl="${act}" data-val="${k}" aria-label="${k}"><svg viewBox="-1 -1 38 30"><path fill-rule="evenodd" d="${Pptx.outline(k, 36, 28)}"/></svg></button>`).join('')}</div>`;

/* =========================================================
   Showing the slides, full screen
   ========================================================= */
const SlideShow = {
  get phone() { return (globalThis.Capacitor?.isNativePlatform?.() && Capacitor.isPluginAvailable?.('FullScreen') && Capacitor.Plugins?.FullScreen) || null; },
  /** @param how { auto: seconds a slide stays, loop, practise: told the seconds each one took } */
  open(p, from, leave, how = {}) {
    this.close(); this.p = p; this.leave = leave; this.how = how; this.took = new Map(); this.since = Date.now(); this.still = false; this.digits = '';
    this.list = p.slides.map((s, i) => i).filter(i => !p.hidden(p.slides[i]) || i === from); this.i = Math.max(0, this.list.indexOf(from)); this.t0 = Date.now();
    const b = (a, ic, label) => `<button type="button" data-show="${a}" aria-label="${label}" title="${label}">${icon(ic)}</button>`, el = document.createElement('div');
    el.className = 'present'; el.id = 'present'; el.tabIndex = -1;
    el.innerHTML = `<div class="ss-stage" id="ss-stage"></div><canvas class="ss-ink" id="ss-ink"></canvas><i class="ss-dot" id="ss-dot" hidden></i><div class="ss-notes" id="ss-notes" hidden></div>
      <div class="ss-bar" id="ss-bar">${b('prev', 'i-chev', 'Back')}<button type="button" class="ss-count" data-show="list" id="ss-count" aria-label="Go to a slide"></button>${b('next', 'i-chev', 'Next')}<i></i>${how.auto ? '<button type="button" data-show="wait" aria-label="Wait"><b class="ss-pause"></b></button>' : ''}${b('pen', 'i-pencil', 'Draw on the slide')}${b('dark', 'i-square', 'Black screen')}${b('notes', 'i-comment', 'Notes and clock')}${b('exit', 'i-close', 'Stop')}</div>
      <div class="ss-pens" id="ss-pens" hidden>${b('laser', 'i-dot', 'Pointer')}${['#E5484D', '#FFD60A', '#14B892', '#FFFFFF', '#111111'].map((c, i) => `<button type="button" class="${i ? '' : 'on'}" data-show="ink" data-c="${c}" aria-label="${['Red', 'Yellow', 'Green', 'White', 'Black'][i]} pen"><b style="--c:${c}"></b></button>`).join('')}${b('rub', 'i-trash', 'Clear the drawing')}</div><div class="ss-grid no-swipe" id="ss-grid" hidden></div>`; this.ink = '#E5484D'; this.laser = false;
    document.body.append(el); el.focus(); this.el = el; this.steps = null; this.step = 0;
    el.addEventListener('click', e => { if (e.target.closest('#ss-grid')) { const b = e.target.closest('[data-at]'); this.act('list'); return b && this.jump(+b.dataset.at); } const q = e.target.closest('[data-show]'), a = q?.dataset.show; if (a) return this.act(a, q); if (this.pen || this.swiped) { this.swiped = false; return; } this.wake(); this.go(e.clientX < innerWidth * .25 ? -1 : 1); });
    Gesture.swipe(el, { axis: 'x', lock: true, guard: () => !this.pen && $('#ss-grid').hidden, onEnd: d => { if (d) { this.swiped = true; setTimeout(() => { this.swiped = false; }, 80); this.go(-d); } } });
    const ink = $('#ss-ink'); ink.onpointerdown = e => { if (!this.pen) return; ink.setPointerCapture(e.pointerId); this.dot = [e.clientX, e.clientY]; };
    ink.onpointermove = e => { if (this.pen && this.laser) { const d = $('#ss-dot'); d.hidden = false; d.style.translate = `${e.clientX}px ${e.clientY}px`; return; } if (!this.pen || !this.dot || !e.buttons) return; const g = ink.getContext('2d'), k = devicePixelRatio || 1; g.strokeStyle = this.ink; g.lineWidth = 4 * k; g.lineCap = 'round'; g.beginPath(); g.moveTo(this.dot[0] * k, this.dot[1] * k); g.lineTo(e.clientX * k, e.clientY * k); g.stroke(); this.dot = [e.clientX, e.clientY]; }; ink.onpointerup = e => { this.dot = null; if (e.pointerType === 'touch') $('#ss-dot').hidden = true; };
    this.onKey = e => { const k = e.key; if (/^\d$/.test(k)) { this.digits += k; clearTimeout(this.forget); this.forget = setTimeout(() => { this.digits = ''; }, 2000); return; } if (k === 'Enter' && this.digits) { const n = this.list.indexOf(+this.digits - 1); this.digits = ''; e.preventDefault(); e.stopPropagation(); return n >= 0 && this.jump(n); } if (/^l$/i.test(k)) { if (!this.pen) this.act('pen'); return this.act('laser', $('[data-show="laser"]', el)); } const does = ['ArrowRight', 'ArrowDown', 'PageDown', ' ', 'Enter'].includes(k) ? () => this.go(1) : ['ArrowLeft', 'ArrowUp', 'PageUp', 'Backspace'].includes(k) ? () => this.go(-1) : k === 'Escape' ? () => this.act($('#ss-grid').hidden ? 'exit' : 'list') : k === 'Home' ? () => this.jump(0) : k === 'End' ? () => this.jump(this.list.length - 1) : /^[b.]$/i.test(k) ? () => this.act('dark') : null; if (does) { e.preventDefault(); e.stopPropagation(); does(); } };
    document.addEventListener('keydown', this.onKey, true);
    this.onSize = () => this.fit(); addEventListener('resize', this.onSize);
    /* The Android app has no full screen or wake lock for a page, so its own part does it (FullScreenPlugin). */
    if (this.phone) this.phone.enter({ wide: p.w > p.h }).catch(() => {});
    else document.documentElement.requestFullscreen?.().then(() => p.w > p.h && screen.orientation?.lock?.('landscape')).catch(() => {});
    try { navigator.wakeLock?.request('screen').then(l => { this.lock = l; if (!this.el) l.release(); }).catch(() => {}); } catch { /* the screen may sleep */ }
    this.tick = setInterval(() => this.clock(), 1000);
    this.draw(1); this.wake(); if (how.practise) this.act('notes');
  },
  wake() { const b = $('#ss-bar'); if (!b) return; b.classList.remove('is-away'); clearTimeout(this.nap); this.nap = setTimeout(() => { if (!this.pen && $('#ss-notes')?.hidden) b.classList.add('is-away'); }, 3500); },
  act(a, q) {
    this.wake();
    if (a === 'list') return this.sorter();
    if (a === 'wait') { this.still = !this.still; q.classList.toggle('on', this.still); q.setAttribute('aria-label', this.still ? 'Go on' : 'Wait'); return this.ahead(); }
    if (a === 'rub') return this.wipe();
    if (a === 'ink' || a === 'laser') { this.laser = a === 'laser'; if (!this.laser) this.ink = q.dataset.c; $('#ss-dot').hidden = true; for (const b of $$('#ss-pens button')) b.classList.toggle('on', b === q); return; }
    if (a === 'exit') return this.close(); if (a === 'next') return this.go(1); if (a === 'prev') return this.go(-1);
    const b = $(`[data-show="${a}"]`, this.el), on = b.classList.toggle('on');
    if (a === 'pen') { this.pen = on; $('#ss-pens').hidden = !on; $('#ss-dot').hidden = true; this.el.classList.toggle('is-pen', on); this.ahead(); if (!on) this.wipe(); }
    if (a === 'dark') this.el.classList.toggle('is-dark', on);
    if (a === 'notes') { $('#ss-notes').hidden = !on; this.el.classList.toggle('has-notes', on); this.clock(); this.fit(); }
  },
  jump(i) { this.count(); this.i = i; this.step = 0; this.over = false; this.draw(1); },
  /** How long this slide was up, for practising. */
  count() { const s = this.p.slides[this.list[this.i]], now = Date.now(); this.took.set(s, (this.took.get(s) || 0) + (now - this.since) / 1000); this.since = now; },
  /** The next one by itself: its time is shared by what comes in on it. */
  ahead() { clearTimeout(this.due); const a = this.how?.auto; if (!a || !this.el || this.still || this.pen || !$('#ss-grid').hidden) return; this.due = setTimeout(() => { if (this.step >= this.steps.length && this.i === this.list.length - 1) { if (!this.how.loop) return this.close(); return this.jump(0); } this.go(1); }, (this.p.stays(this.p.slides[this.list[this.i]]) || a) * 1000 / (this.steps.length + 1)); },
  sorter() {
    const g = $('#ss-grid'), p = this.p; g.hidden = !g.hidden; this.seen?.disconnect(); this.ahead(); if (g.hidden) { g.innerHTML = ''; return; }
    g.innerHTML = this.list.map((n, i) => `<button type="button" class="sl-thumb${i === this.i ? ' on' : ''}" data-at="${i}" aria-label="Slide ${n + 1}"><i style="aspect-ratio:${p.w} / ${p.h}"></i><b>${n + 1}</b></button>`).join('');
    this.seen = new IntersectionObserver(l => { for (const x of l) { const b = x.target.firstElementChild; if (!x.isIntersecting || b.firstChild) continue; const s = p.slides[this.list[+x.target.dataset.at]], now = p.now; p.now = s; const e = p.draw(s); p.now = now; e.style.transform = `scale(${b.clientWidth / p.w})`; e.style.transformOrigin = '0 0'; b.replaceChildren(e); } }, { rootMargin: '200px' }); for (const b of g.children) this.seen.observe(b); g.children[this.i]?.scrollIntoView({ block: 'center' });
  },
  go(by) {
    const n = this.steps?.length || 0;
    if (by > 0 && this.step < n) { this.step++; this.reveal(true); return this.ahead(); }
    if (by < 0 && this.step > 0) { this.step--; this.reveal(); return this.ahead(); }
    const to = this.i + by;
    if (to < 0) return; if (to >= this.list.length) { if (this.over) return this.close(); this.over = true; toast('That was the last slide. Once more to stop.'); return; }
    this.count(); this.over = false; this.i = to; this.step = 0; this.draw(by);
  },
  draw(by) {
    const p = this.p, s = p.slides[this.list[this.i]], host = $('#ss-stage'), was = host.lastElementChild; p.now = s;
    const el = p.draw(s), box = document.createElement('div'); box.className = 'ss-slide'; box.append(el);
    this.things = p.things; this.steps = p.steps(s).filter(st => st.some(x => this.things.some(t => p.id(t.e) === x.spid))); if (by < 0) this.step = this.steps.length;
    host.append(box); this.fit(); this.reveal(); this.wipe();
    const kind = Gesture.reduced() ? 'none' : p.transition(s).kind;
    if (was) { const gone = () => was.remove(); if (kind !== 'none' && by > 0) { this.taste(box, kind); setTimeout(gone, 420); } else gone(); }
    $('#ss-count').textContent = `${this.i + 1} / ${this.list.length}`; this.clock(); this.ahead();
  },
  /** Come in the way the file says. */
  taste(el, kind) {
    if (!el || Gesture.reduced()) return;
    const f = { fade: [{ opacity: 0 }, { opacity: 1 }], dissolve: [{ opacity: 0, filter: 'blur(6px)' }, { opacity: 1, filter: 'none' }], push: [{ translate: '100% 0' }, { translate: '0 0' }], cover: [{ translate: '100% 0' }, { translate: '0 0' }], wipe: [{ clipPath: 'inset(0 0 0 100%)' }, { clipPath: 'inset(0 0 0 0)' }], split: [{ clipPath: 'inset(0 50% 0 50%)' }, { clipPath: 'inset(0 0 0 0)' }], zoom: [{ clipPath: 'inset(50% 50% 50% 50%)' }, { clipPath: 'inset(0 0 0 0)' }], circle: [{ clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(75% at 50% 50%)' }], diamond: [{ clipPath: 'polygon(50% 50%, 50% 50%, 50% 50%, 50% 50%)' }, { clipPath: 'polygon(50% -50%, 150% 50%, 50% 150%, -50% 50%)' }] }[kind] || (kind === 'none' || kind === 'cut' ? null : [{ opacity: 0 }, { opacity: 1 }]);
    if (f) el.animate(f, { duration: 400, easing: 'ease-out' });
  },
  reveal(now) {
    this.steps.forEach((st, i) => { for (const x of st) { const t = this.things.find(q => this.p.id(q.e) === x.spid); if (!t) continue; const els = x.from < 0 ? [t.el] : [...t.el.querySelectorAll('.ps-p')].filter(q => +q.dataset.p >= x.from && +q.dataset.p <= x.to), on = i < this.step; for (const e of els) { e.style.visibility = on ? '' : 'hidden'; if (on && now && i === this.step - 1) this.come(e, x.how); } } });
  },
  come(el, how) {
    if (!el || Gesture.reduced()) return; const f = { appear: null, flyb: [{ translate: `0 ${Math.max(this.p?.h || 720, 300)}px` }, { translate: '0 0' }], flyl: [{ translate: `-${Math.max(this.p?.w || 1280, 300)}px 0` }, { translate: '0 0' }], wipe: [{ clipPath: 'inset(-5% 105% -5% -5%)' }, { clipPath: 'inset(-5% -5% -5% -5%)' }], zoom: [{ scale: 0 }, { scale: 1 }] }[how]; if (f !== null) el.animate(f || [{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease-out' });
  },
  fit() {
    if (!this.el) return; const host = $('#ss-stage'), p = this.p, k = Math.min(host.clientWidth / p.w, host.clientHeight / p.h);
    for (const b of host.children) { b.style.width = `${p.w * k}px`; b.style.height = `${p.h * k}px`; b.firstElementChild.style.transform = `scale(${k})`; b.firstElementChild.style.transformOrigin = '0 0'; }
    const c = $('#ss-ink'), d = devicePixelRatio || 1; if (c.width !== Math.round(innerWidth * d) || c.height !== Math.round(innerHeight * d)) { c.width = innerWidth * d; c.height = innerHeight * d; }
  },
  wipe() { const c = $('#ss-ink'); c?.getContext('2d').clearRect(0, 0, c.width, c.height); },
  clock() {
    const n = $('#ss-notes'); if (!n || n.hidden) return; const s = Math.floor((Date.now() - this.t0) / 1000), say = this.p.notes(this.p.slides[this.list[this.i]]).trim(), next = this.list[this.i + 1], html = `<b>${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}</b><p>${esc(say || 'No notes for this slide').replace(/\n/g, '<br>')}</p>${next === undefined ? '' : `<small>Next: ${esc(this.p.readSlide(this.p.slides[next]).title || `slide ${this.i + 2}`)}</small>`}`;
    if (n.innerHTML !== html) n.innerHTML = html;
  },
  close() {
    if (!this.el) return; this.count(); const at = this.list[this.i], leave = this.leave, tell = this.how.practise; clearTimeout(this.due); clearTimeout(this.forget); this.seen?.disconnect();
    clearInterval(this.tick); clearTimeout(this.nap); document.removeEventListener('keydown', this.onKey, true); removeEventListener('resize', this.onSize);
    this.el.remove(); this.el = null; this.pen = false; this.over = false; this.lock?.release?.().catch(() => {}); this.lock = null;
    this.phone?.leave().catch(() => {}); if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    leave?.(at); tell?.(this.took);
  }
};
