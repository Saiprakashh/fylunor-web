/* Fylunor — two things the PDF tools share, both used inside a tool's sheet.
 *
 *   PdfStage   one page at a time, with things on it that can be tapped, dragged
 *              and made larger: a signature, a box to fill in, a line of words
 *   PdfBoard   every page as a small picture, to choose, move, turn and take out
 *
 * Places are kept in points from the top left of the page as it is seen, which is
 * how the writing side (js/pdfmark.js) wants them.
 */

const PdfStage = {
  now: null,
  html: (tall = '') => `<div class="pstage${tall ? ` is-${tall}` : ''}"><div class="ps-view no-swipe" id="ps-view" tabindex="-1"><div class="ps-page" id="ps-page"><div id="ps-paper"></div><div id="ps-layer"></div></div></div>
    <div class="ps-bar"><button type="button" data-ps="-1" aria-label="Page before">${icon('i-chev')}</button><label class="ps-go">Page <input id="ps-no" type="number" inputmode="numeric" min="1" aria-label="Page"> of <span id="ps-all"></span></label><button type="button" data-ps="1" aria-label="Next page">${icon('i-chev')}</button><button type="button" data-ps="zoom" id="ps-zoom" aria-label="Larger" aria-pressed="false">${icon('i-search')}</button></div></div>`,

  /**
   * @param o { bytes, at, items, draw(item), picked(item), moved(item), tap(x, y, page), page(i) }
   *   items  [{ id, page, x, y, w, h, keep: hold the shape, still: cannot be moved }]
   */
  async open(o) {
    const last = this.now; this.now = { at: 0, zoom: 1, items: [], ...o }; if (last?.pdf && last.pdf !== o.pdf) PdfView.close(last.pdf);
    const s = this.now, box = $('#ps-page'); s.pdf ||= await PdfView.open(o.bytes.slice()); if (s !== this.now || !box?.isConnected) return; s.n = s.pdf.numPages;
    box.closest('.pstage').onclick = e => { const b = e.target.closest('[data-ps]'); if (b) this.act(b.dataset.ps); };
    $('#ps-no').onchange = e => this.go(Math.min(s.n, Math.max(1, Math.round(+e.target.value) || 1)) - 1);
    box.onpointerdown = e => this.down(e); box.onclick = e => this.tapped(e); await this.go(Math.min(s.at, s.n - 1));
  },
  async act(a) {
    const s = this.now;
    if (a === 'zoom') { s.zoom = s.zoom > 1 ? 1 : 2; const b = $('#ps-zoom'); b.setAttribute('aria-pressed', s.zoom > 1); b.setAttribute('aria-label', s.zoom > 1 ? 'Smaller' : 'Larger'); $('#ps-page').style.width = `${s.zoom * 100}%`; await this.go(s.at); return this.see(s.items.find(i => i.id === s.on)); }
    return this.go(s.at + +a);
  },
  async go(i) {
    const s = this.now; if (!s?.pdf || i < 0 || i >= s.n) return; s.at = i; const turn = s.turn = (s.turn || 0) + 1;
    $('#ps-no').value = i + 1; $('#ps-all').textContent = s.n; const [a, b] = $$('.ps-bar button'); a.disabled = !i; b.disabled = i >= s.n - 1;
    const view = $('#ps-view'), wide = Math.min(2400, Math.round(view.clientWidth * s.zoom * Math.min(3, Math.max(1.5, devicePixelRatio || 1)))), got = await PdfView.renderPage(s.pdf, i + 1, { targetWidth: wide }); if (turn !== s.turn || s !== this.now || !$('#ps-page')) return;
    s.w = got.width; s.h = got.height; s.canvas = got.canvas; const p = $('#ps-page'); p.style.aspectRatio = `${got.width} / ${got.height}`; p.style.setProperty('--pw', got.width); $('#ps-paper').replaceChildren(got.canvas); this.paint(); await s.page?.(i);
  },
  /** The same page again from a file that has changed. */
  async swap(bytes) { const s = this.now, pdf = await PdfView.open(bytes.slice()); if (s !== this.now) return PdfView.close(pdf); PdfView.close(s.pdf); s.pdf = pdf; s.n = pdf.numPages; await this.go(Math.min(s.at, s.n - 1)); },
  place(el, i) { const s = this.now; Object.assign(el.style, { left: `${i.x / s.w * 100}%`, top: `${i.y / s.h * 100}%`, width: `${i.w / s.w * 100}%`, height: `${i.h / s.h * 100}%` }); },
  paint() {
    const s = this.now, layer = $('#ps-layer'); if (!layer || !s) return; layer.innerHTML = '';
    for (const i of s.items) if (i.page === s.at || i.on?.(s.at, s.n)) {
      const el = document.createElement(i.still ? 'button' : 'div'); el.className = `ps-item${i.id === s.on ? ' is-on' : ''}${i.still ? ' is-still' : ''}${i.look ? ` ${i.look}` : ''}`; el.dataset.id = i.id; if (i.still) el.type = 'button'; if (i.say) el.setAttribute('aria-label', i.say);
      el.innerHTML = `${s.draw?.(i) ?? ''}${i.still ? '' : '<b class="ps-grip" aria-hidden="true"></b>'}`; this.place(el, i); layer.append(el);
    }
  },
  pick(id) { const s = this.now; s.on = id; $$('#ps-layer .ps-item').forEach(el => el.classList.toggle('is-on', el.dataset.id === String(id))); },
  /** Bring something into sight inside the page box. */
  see(i) { const s = this.now, v = $('#ps-view'); if (!i || !v || !s.h) return; const k = $('#ps-page').offsetWidth / s.w; v.scrollTo({ top: Math.max(0, i.y * k - v.clientHeight * .4), left: Math.max(0, i.x * k - 24), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); },
  /** The middle of what can be seen of the page, for something new. */
  middle() { const s = this.now, v = $('#ps-view'), k = $('#ps-page').offsetWidth / s.w; return [(v.scrollLeft + v.clientWidth / 2) / k, Math.min(s.h - 20, (v.scrollTop + v.clientHeight / 2) / k)]; },

  /** A tap is acted on at the click, the last thing a finger sends. Any sooner, and what the tap opens could move something else under the finger, which would then be pressed too. */
  tapped(e) {
    const s = this.now, h = s?.hit; if (!s) return; s.hit = null;
    if (h) return h.item ? s.picked?.(h.item) : s.tap?.(h.x, h.y, h.at);
    const el = !e.detail && e.target.closest('.ps-item'), item = el && s.items.find(i => String(i.id) === el.dataset.id); if (item) s.picked?.(item);     // Enter on a keyboard
  },
  down(e) {
    const s = this.now, el = e.target.closest('.ps-item'), box = $('#ps-page').getBoundingClientRect(), k = s.w / box.width, sx = e.clientX, sy = e.clientY, item = el && s.items.find(i => String(i.id) === el.dataset.id), hold = (v, a, b) => Math.min(Math.max(a, b), Math.max(a, v)), fresh = Boolean(item) && s.on !== item.id; let far = false; s.hit = null;
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', stop); removeEventListener('pointercancel', cancel); };
    const cancel = () => { up(); if (item && far) s.moved?.(item); if (fresh && !item.still) s.picked?.(item); };
    const stop = ev => { up(); if (far) { s.moved?.(item); if (fresh) s.picked?.(item); return; } if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 9) s.hit = { item, x: (sx - box.left) * k, y: (sy - box.top) * k, at: s.at }; };
    const grip = e.target.closest('.ps-grip'), was = item && { ...item };
    const move = ev => {
      const dx = (ev.clientX - sx) * k, dy = (ev.clientY - sy) * k; if (!far && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return; if (!item || item.still) return; far = true; ev.preventDefault();
      if (!grip) { item.x = hold(was.x + dx, 0, s.w - item.w); item.y = hold(was.y + dy, 0, s.h - item.h); }
      else if (item.keep) { const w = hold(Math.max(was.w + dx, (was.h + dy) * was.w / was.h), 12, Math.min(s.w - was.x, (s.h - was.y) * was.w / was.h)); item.w = w; item.h = w * was.h / was.w; }
      else { item.w = hold(was.w + dx, 8, s.w - was.x); item.h = hold(was.h + dy, 8, s.h - was.y); }
      const now = $(`#ps-layer [data-id="${CSS.escape(String(item.id))}"]`); if (now) { this.place(now, item); s.sized?.(item, now); }
    };
    if (item && !item.still) { e.preventDefault(); if (fresh) this.pick(item.id); }
    addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', stop); addEventListener('pointercancel', cancel);
  },
  close() { if (this.now?.pdf) PdfView.close(this.now.pdf); this.now = null; }
};

const PdfBoard = {
  /** Small pictures of the pages, drawn as they come into sight and kept while the tool is open. */
  start(job, { files = job.files, tap = null, many = true } = {}) {
    const b = job.board ||= { cards: [], on: new Set(), past: [], pics: new Map(), files: [] }; b.many = many; b.tap = tap;
    if (!b.files.length) { b.files = files.slice(0, 1).map(f => ({ bytes: f.bytes, name: f.name, n: f.pages })); b.cards = Array.from({ length: files[0].pages }, (_, i) => ({ f: 0, from: i, turn: 0 })); }
    return b;
  },
  html: (say = '') => `<p class="pb-say" id="pb-say" role="status">${esc(say)}</p><div class="pb-grid no-swipe" id="pb-grid"></div>`,
  same: (a, b) => a.f === b.f && a.from === b.from,
  paint(job, { mark = null, grip = false } = {}) {
    const b = job.board, grid = $('#pb-grid'); if (!grid) return; const top = grid.scrollTop; b.mark = mark; b.grip = grip;
    grid.innerHTML = b.cards.map((c, i) => { const k = c.blank ? '' : `${c.f}:${c.from}`, on = b.on.has(c), m = mark?.(c, i) || {}; return `<div class="pb-card${on ? ' is-on' : ''}${m.cls ? ` ${m.cls}` : ''}" data-i="${i}" ${m.style ? `style="${m.style}"` : ''}><button type="button" class="pb-pic" data-pb="${i}" aria-pressed="${on}" aria-label="Page ${i + 1}${m.say ? `, ${esc(m.say)}` : ''}">${c.blank ? '<i class="pb-blank"></i>' : `<img alt="" data-k="${k}" style="transform:rotate(${c.turn}deg)" ${b.pics.get(k) ? `src="${b.pics.get(k)}"` : ''}>`}${on ? `<span class="pb-tick">${icon('i-check')}</span>` : ''}</button><span class="pb-no">${m.badge ? `<em>${esc(m.badge)}</em>` : ''}${i + 1}</span>${grip ? `<span class="pb-grip" data-grip="${i}" aria-hidden="true">${icon('i-grip')}</span>` : ''}${m.after || ''}</div>`; }).join('');
    grid.scrollTop = top; this.watch(job);
    grid.onclick = e => { const p = e.target.closest('[data-pb]'); if (!p) return; const c = b.cards[+p.dataset.pb]; if (b.tap) return b.tap(c, +p.dataset.pb); b.on.has(c) ? b.on.delete(c) : b.on.add(c); this.paint(job, { mark, grip }); b.chose?.(); };
    grid.onpointerdown = e => { const g = e.target.closest('[data-grip]'); if (g) this.drag(job, e, +g.dataset.grip); };
  },
  watch(job) {
    const b = job.board; b.eyes?.disconnect(); b.want ||= new Set(); const grid = $('#pb-grid');
    b.eyes = new IntersectionObserver(l => { for (const x of l) { const k = x.target.dataset.k; if (x.isIntersecting && !b.pics.get(k)) b.want.add(k); else b.want.delete(k); } this.draw(job); }, { root: grid, rootMargin: '60% 0px' });
    $$('img[data-k]', grid).forEach(im => { if (!im.getAttribute('src')) b.eyes.observe(im); });
  },
  async draw(job) {
    const b = job.board; if (b.busy) return; b.busy = true;
    try {
      while (b.want.size && job === ToolKit.job && $('#pb-grid')) {
        const k = [...b.want][0]; b.want.delete(k); if (b.pics.get(k)) continue; const [f, i] = k.split(':').map(Number), src = b.files[f]; src.pdf ||= await PdfView.open(src.bytes.slice());
        try { const c = (await PdfView.renderPage(src.pdf, i + 1, { targetWidth: 200 })).canvas; b.pics.set(k, c.toDataURL('image/jpeg', .74)); src.ink ||= []; src.ink[i] = PdfDraw.ink(c); } catch (err) { console.warn(err); b.pics.set(k, 'data:image/gif;base64,R0lGODlhAQABAAAAACw='); }
        $$(`#pb-grid img[data-k="${k}"]`).forEach(im => { im.src = b.pics.get(k); }); await new Promise(r => setTimeout(r));
      }
    } finally { b.busy = false; if (job !== ToolKit.job) this.close(job); }
  },
  close(job) { for (const f of job.board?.files || []) { if (f.pdf) PdfView.close(f.pdf); f.pdf = null; } },
  keep(job) { const b = job.board; b.past.push({ cards: b.cards.map(c => ({ c, copy: { ...c } })), on: new Set(b.on) }); if (b.past.length > 40) b.past.shift(); },
  undo(job) { const b = job.board, p = b.past.pop(); if (!p) return false; b.cards = p.cards.map(({ c, copy }) => Object.assign(c, copy)); b.on = p.on; return true; },

  /** Hold the handle and take the page where it should be. Chosen pages go together. */
  drag(job, e, at) {
    e.preventDefault(); const b = job.board, grid = $('#pb-grid'), card = b.cards[at], set = b.on.has(card) ? b.cards.filter(c => b.on.has(c)) : [card], els = $$('.pb-card', grid), line = document.createElement('i'), ghost = els[at].cloneNode(true), r0 = els[at].getBoundingClientRect(); let to = at, y = e.clientY, x = e.clientX, going = true;
    ghost.className = 'pb-card pb-ghost'; if (set.length > 1) ghost.insertAdjacentHTML('beforeend', `<span class="pb-many">${set.length}</span>`); Object.assign(ghost.style, { width: `${r0.width}px`, left: 0, top: 0 }); document.body.append(ghost); line.className = 'pb-line'; grid.append(line); for (const c of set) els[b.cards.indexOf(c)].classList.add('is-away');
    const show = () => {
      ghost.style.transform = `translate(${x - r0.width / 2}px, ${y - r0.height * .6}px) scale(.9)`; let best = null;
      els.forEach((el, i) => { const r = el.getBoundingClientRect(), d = Math.abs(y - (r.top + r.height / 2)) * 3 + Math.abs(x - (r.left + r.width / 2)); if (!best || d < best.d) best = { d, i, r, el }; });
      to = x > best.r.left + best.r.width / 2 ? best.i + 1 : best.i; const side = to > best.i ? best.el.offsetLeft + best.el.offsetWidth + 3 : best.el.offsetLeft - 7; Object.assign(line.style, { left: `${side}px`, top: `${best.el.offsetTop}px`, height: `${best.el.offsetHeight}px` });
    };
    const roll = () => { if (!going) return; const r = grid.getBoundingClientRect(), d = y < r.top + 50 ? -8 : y > r.bottom - 50 ? 8 : 0; if (d) { grid.scrollTop += d; show(); } requestAnimationFrame(roll); };
    const move = ev => { ev.preventDefault(); x = ev.clientX; y = ev.clientY; show(); };
    const stop = () => {
      going = false; removeEventListener('pointermove', move); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop); ghost.remove(); line.remove(); const before = b.cards.slice(0, to).filter(c => !set.includes(c)), next = [...before, ...set, ...b.cards.slice(to).filter(c => !set.includes(c))];
      if (next.some((c, i) => c !== b.cards[i])) { this.keep(job); b.cards = next; b.changed?.(); } this.paint(job, b);
    };
    addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', stop); addEventListener('pointercancel', stop); show(); roll();
  },

  /** The file the board describes: its pages, in the order shown. */
  async build(job, cards = job.board.cards) {
    const b = job.board; let bytes = b.files[0].bytes; const start = [0]; let n = b.files[0].n;
    if (b.files.length > 1 && cards.some(c => c.f)) { const doc = await PdfMark.load(bytes); for (let i = 1; i < b.files.length; i++) { start[i] = n; if (!cards.some(c => c.f === i)) continue; const src = await PdfDraw.flat({ bytes: b.files[i].bytes.slice() }); for (const p of await doc.copyPages(src, src.getPageIndices())) doc.addPage(p); n += b.files[i].n; } bytes = new Uint8Array(await PdfMark.bytes(doc)); }
    return new Uint8Array(await PdfMark.arrange(bytes, cards.map(c => c.blank ? { blank: true, like: c.like ?? 0, turn: c.turn } : { from: start[c.f] + c.from, turn: c.turn })));
  }
};
