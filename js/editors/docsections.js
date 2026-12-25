/* Fylunor — the sections of a document: jump, reorder, and work on one whole.
 *
 * A heading and everything under it, down to the next heading of its size, is
 * one section. Moving a heading here moves all of it. Dragging needs a finger
 * and a steady hand, so every move is also a button.
 */
const DocSections = {
  open(ed, keep = null) {
    ed.closePanel();
    const heads = [...ed.el.children].filter(h => /^H[1-3]$/.test(h.tagName) && DocHtml.headText(h)), lv = h => h.classList.contains('title') ? 0 : +h.tagName[1];
    const words = h => { const n = ed.partOf(h).reduce((s, x) => { const c = x.cloneNode(true); c.querySelectorAll('.td').forEach(y => y.remove()); return s + ((c.innerText ?? c.textContent).match(/[\p{L}\p{N}][^\s]*/gu) || []).length; }, 0); return `${n.toLocaleString()} ${n === 1 ? 'word' : 'words'}`; };
    const locked = Boolean(ed.page.final), here = ed.range && ed.sectionAt(ed.range.startContainer)?.[0];
    Sheet.open(`
      <h2 id="sheet-title">Sections</h2>
      <p class="sheet-sub">${heads.length ? (locked ? 'Tap a heading to go to it.' : 'Tap a heading to go to it. Hold the dots and drag to move a whole section.') : 'Give your parts headings (Text style, Heading 1) and they are listed here, to jump to and to move about whole.'}</p>
      <div class="sx-list" id="sx-list">${heads.map((h, i) => `
        <div class="sx" data-i="${i}" data-lv="${lv(h)}"${h === here ? ' data-here' : ''}>
          ${locked || !lv(h) ? '<span class="sx-grip is-off"></span>' : `<span class="sx-grip no-swipe" data-grip aria-hidden="true">${icon('i-grip')}</span>`}
          <button type="button" class="sx-go" data-go><b>${esc(DocHtml.headText(h))}</b><small>${lv(h) ? words(h) : 'Title'}</small></button>
          ${locked || !lv(h) ? '' : `<button type="button" class="icon-btn sx-more" data-more aria-expanded="false" aria-label="More for ${esc(DocHtml.headText(h))}">${icon('i-more')}</button>`}
          <div class="sx-acts" hidden></div>
        </div>`).join('')}<i class="sx-line" id="sx-line" hidden></i></div>
      <button type="button" class="btn btn-ghost" style="margin-top:var(--s4)" data-act="close-sheet">Close</button>`);
    const list = $('#sx-list'), row = i => list.querySelector(`[data-i="${i}"]`);
    const acts = i => {
      const h = heads[i], l = lv(h), c = (a, t, id, off) => `<button type="button" class="dp-chip" data-do="${a}"${off ? ' disabled' : ''}>${icon(id)}${t}</button>`;
      return `${c('up', 'Up', 'i-up', !this.beside(heads, lv, i, -1))}${c('down', 'Down', 'i-down', !this.beside(heads, lv, i, 1))}${c('out', 'Bigger heading', 'i-outdent', l <= 1)}${c('in', 'Smaller heading', 'i-indent', l >= 3)}${c('select', 'Select', 'i-select')}${c('twice', 'Duplicate', 'i-copy')}${c('own', 'Save as a new document', 'i-doc')}${c('del', 'Delete', 'i-trash')}`;
    };
    const unfold = i => { for (const r of list.querySelectorAll('.sx')) { const on = +r.dataset.i === i && r.querySelector('.sx-acts').hidden, a = r.querySelector('.sx-acts'); a.hidden = !on; a.innerHTML = on ? acts(i) : ''; r.querySelector('[data-more]')?.setAttribute('aria-expanded', on); } };
    if (keep) { const i = heads.indexOf(keep); if (i >= 0) { unfold(i); row(i).scrollIntoView({ block: 'nearest' }); } }

    list.addEventListener('click', async e => {
      const r = e.target.closest('.sx'); if (!r) return;
      const i = +r.dataset.i, h = heads[i];
      if (e.target.closest('[data-go]')) { Sheet.close(); if (!locked) { ed.el.inputMode = 'none'; ed.caretIn(h, true); } h.scrollIntoView({ block: 'start' }); return ed.refresh(); }
      if (e.target.closest('[data-more]')) return unfold(i);
      const what = e.target.closest('[data-do]')?.dataset.do;
      if (what) this.act(ed, heads, lv, i, what);
    });
    if (!locked) list.addEventListener('pointerdown', e => this.drag(ed, heads, lv, list, e));
  },

  /** The section of the same size before or after this one, under the same heading. */
  beside(heads, lv, i, by) {
    for (let k = i + by; k >= 0 && k < heads.length; k += by) { const l = lv(heads[k]); if (l < lv(heads[i])) return null; if (l === lv(heads[i])) return heads[k]; }
    return null;
  },

  /** Moves a section to stand before `at`, or at the end, and shows the list again. */
  put(ed, h, at) {
    const all = ed.partOf(h), text = DocHtml.headText(h);
    if (at === h || all.includes(at)) return;
    const near = at ? at.previousElementSibling : ed.el.lastElementChild;
    if (near === all[all.length - 1]) return;
    ed.relocate(all, at, ed.el); ed.commit();
    const now = ed.page.track ? [...ed.el.children].find(x => /^H/.test(x.tagName) && x.hasAttribute('data-pi') && DocHtml.headText(x) === text) : h;
    return now || true;
  },

  async act(ed, heads, lv, i, what) {
    const h = heads[i], all = ed.partOf(h), name = DocHtml.headText(h);
    if (what === 'up' || what === 'down') {
      const o = this.beside(heads, lv, i, what === 'up' ? -1 : 1); if (!o) return;
      const now = this.put(ed, h, what === 'up' ? o : ed.partOf(o).at(-1).nextElementSibling);
      return this.open(ed, now === true ? null : now);
    }
    if (what === 'in' || what === 'out') {
      const by = what === 'in' ? 1 : -1; let first = h;
      for (const n of all) if (/^H[1-3]$/.test(n.tagName)) { const x = ed.become(n, `h${Math.max(1, Math.min(3, +n.tagName[1] + by))}`); if (n === h) first = x; }
      ed.commit(); return this.open(ed, first);
    }
    if (what === 'select') { Sheet.close(); const r = document.createRange(); r.setStartBefore(all[0]); r.setEndAfter(all.at(-1)); ed.el.inputMode = 'none'; ed.focus(r); h.scrollIntoView({ block: 'start' }); return ed.refresh(); }
    if (what === 'twice') { const c = ed.copyOf(all); if (ed.page.track) DocTrack.fresh(c); all.at(-1).after(...c); ed.commit(); return this.open(ed, c[0]); }
    if (what === 'own') {
      const d = document.createElement('div'); d.append(...ed.copyOf(all));
      const page = { ...ed.page, final: undefined, track: false };
      await Storage.save({ name, kind: 'doc', bucket: 'recent', props: { page } }, DocHtml.clean(d.innerHTML));
      await Workspace.reload(); App.refresh();
      return toast(`Saved "${name}" as its own document. This one is unchanged`);
    }
    if (what === 'del') {
      const inner = all.filter(n => /^H[1-3]$/.test(n.tagName)).length - 1;
      if (!await Dialog.confirm({ title: `Delete "${name}"?`, message: `The heading and everything under it${inner ? `, with ${inner} smaller ${inner === 1 ? 'section' : 'sections'},` : ''} will go. Undo brings it back.`, ok: 'Delete section', danger: true })) return this.open(ed, h);
      ed.away(all); ed.range = null; ed.commit(); return this.open(ed);
    }
  },

  drag(ed, heads, lv, list, e) {
    const grip = e.target.closest('[data-grip]'); if (!grip) return;
    e.preventDefault();
    const r = grip.closest('.sx'), i = +r.dataset.i, inside = new Set(ed.partOf(heads[i])), rows = [...list.querySelectorAll('.sx')], line = $('#sx-line'), scroller = list.closest('.sheet') || $('#sheet');
    for (const x of rows) { x.querySelector('.sx-acts').hidden = true; if (inside.has(heads[+x.dataset.i])) x.classList.add('is-moving'); }
    grip.setPointerCapture(e.pointerId);
    let to = null, y = e.clientY, timer = 0;
    const place = () => {
      let k = rows.findIndex(x => { const b = x.getBoundingClientRect(); return y < b.top + b.height / 2; }); if (k < 0) k = rows.length;
      if (k === 0 && !lv(heads[0])) k = 1;                    // nothing goes above the title
      to = k; const box = list.getBoundingClientRect(), at = k < rows.length ? rows[k].getBoundingClientRect().top : rows.at(-1).getBoundingClientRect().bottom;
      line.hidden = false; line.style.top = `${at - box.top}px`;
    };
    const creep = () => { const b = scroller.getBoundingClientRect(), by = y < b.top + 70 ? -7 : y > b.bottom - 50 ? 7 : 0; if (by) { scroller.scrollTop += by; place(); } timer = requestAnimationFrame(creep); };
    const move = x => { y = x.clientY; place(); };
    const end = x => {
      cancelAnimationFrame(timer); grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', end); grip.removeEventListener('pointercancel', end);
      line.hidden = true; for (const n of rows) n.classList.remove('is-moving');
      if (x.type === 'pointercancel' || to === null) return;
      const at = heads[to] || null, now = at && inside.has(at) ? null : this.put(ed, heads[i], at);
      if (now) this.open(ed, now === true ? null : now);
    };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
    timer = requestAnimationFrame(creep);
  }
};
