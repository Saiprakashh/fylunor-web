/* Fylunor — more for the slides editor: several things at once, all the slides
 * together, slides made from words or photos, and a look over the whole thing.
 * It is part of EDITORS.deck (js/editors/deck.js); `this` is that editor. */

const DECK_ICONS = ['i-check', 'i-star-on', 'i-people', 'i-user', 'i-home', 'i-clock', 'i-chart', 'i-budget', 'i-receipt', 'i-lock', 'i-shield', 'i-cloud', 'i-mic', 'i-speaker', 'i-camera', 'i-image', 'i-doc', 'i-book', 'i-board', 'i-files', 'i-tools', 'i-settings', 'i-search', 'i-bell', 'i-comment', 'i-mention', 'i-link', 'i-share', 'i-tag', 'i-bookmark', 'i-sun', 'i-smile', 'i-warn', 'i-pencil', 'i-brush', 'i-write', 'i-translate', 'i-qr', 'i-id', 'i-print', 'i-organise', 'i-compare', 'i-sign', 'i-sparkle'];

const DeckMorePanels = {
  diagrams() { return `<p class="dp-label">Choose a diagram</p><div class="dp-tiles sl-dias">${Object.entries(DeckArt.KINDS).map(([k, [l, d]]) => `<button type="button" class="dp-tile" data-sl="diagram" data-val="${k}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${d}"/></svg>${l}</button>`).join('')}</div>`; },
  icons() { return `<p class="dp-label">Icons, in the colour of the design</p><div class="dp-tiles dp-shapes sl-shapes">${DECK_ICONS.map(i => `<button type="button" class="dp-tile" data-sl="iconpic" data-val="${i}" aria-label="${i.slice(2)}">${icon(i)}</button>`).join('')}</div>`; },
  signs() {
    const names = Object.keys(DOC_SIGNS), on = this.signGroup || names.find(n => /face|emoji|smil/i.test(n)) || names[0];
    return `<div class="dp-row is-scroll dp-kinds">${names.map(k => `<button type="button" class="dp-chip${k === on ? ' on' : ''}" data-sl="signs" data-val="${k}">${k}</button>`).join('')}</div><div class="dp-signs">${DOC_SIGNS[on][1].split(' ').map(s => `<button type="button" data-sl="sign" data-val="${s}" aria-label="${s}">${s}</button>`).join('')}</div>`;
  },
  many() {
    const chip = (act, val, body) => `<button type="button" class="dp-chip" data-sl="${act}" data-val="${val}">${body}</button>`;
    return `<p class="dp-label">Line them up</p><div class="dp-row">${[['l', 'Left'], ['c', 'Centre'], ['r', 'Right'], ['t', 'Top'], ['m', 'Middle'], ['b', 'Bottom']].map(([v, n]) => chip('line-up', v, n)).join('')}</div><p class="dp-label">The same space between</p><div class="dp-row">${chip('line-up', 'h', 'Across')}${chip('line-up', 'v', 'Down')}</div><p class="dp-label">The same size</p><div class="dp-row">${chip('line-up', 'w', 'As wide as the first')}${chip('line-up', 'hh', 'As tall as the first')}</div>`;
  },
  own() {
    return `<div class="dp-tiles">${[['practise', 'i-clock', 'Practise with a clock'], ['alone', 'i-deck', 'Play by itself'], ['stays', 'i-turnpage', 'Seconds on each slide']].map(([a, i, l]) => `<button type="button" class="dp-tile" data-sl="${a}">${icon(i)}${l}</button>`).join('')}</div><p class="tiny" style="margin-top:var(--s3)">Practise once and Fylunor remembers how long you spoke on each slide. PowerPoint uses the same times.</p>`;
  }
};

const DeckMore = {
  many: null,           // the elements picked together, or null

  /* ================= more buttons ================= */
  async moreAct(a, val) {
    const p = this.p, t = this.picked, done = all => { this.changed(all); this.again(); };
    switch (a) {
      case 'chart': { this.closePanel(true); const o = await ChartSheet.open(); if (!o || o.off) return; const w = p.w * (p.w > p.h ? .62 : .86), h = Math.min(p.h * .62, w * .62), free = this.hole(w, h); if (this.lone()) this.clearUnder(); return this.added(await p.addChart(this.slide, o, free)); }
      case 'numbers': {
        const got = p.chartOf(t); if (!got) return toast('That kind of chart can only be changed in PowerPoint');
        if (got.cut && !await Dialog.confirm({ title: 'A very large chart', message: 'Only part of its numbers can be shown here. Changing it would leave the rest out.', ok: 'Go on' })) return;
        const o = await ChartSheet.open(got.o, true); if (!o) return; if (o.off) { this.picked = null; p.remove(t); return this.changed(); } await p.setChart(this.picked || t, o); return this.changed();
      }
      default: return this.writeAct(a, val);
      case 'diagram': return this.askDiagram(val);
      case 'rediagram': { const d = p.diagramOf(t); return d && this.askDiagram(d.kind, d.text, t); }
      case 'iconpic': { const c = Pic.canvas(512, 512), g = c.getContext('2d'), fam = p.family(this.slide), hex = p.color(p.frag(p.xml('ppt/presentation.xml'), '<a:solidFill><a:schemeClr val="accent1"/></a:solidFill>'), fam)?.hex || '#14B892', sym = document.getElementById(val), im = new Image(); im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="${sym.getAttribute('viewBox') || '0 0 24 24'}" color="${hex}" fill="none" stroke="${hex}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${sym.innerHTML}</svg>`)}`; await im.decode(); g.drawImage(im, 0, 0); return this.added(await p.addPicture(this.slide, await canvasBlob(c), this.spare(p.h * .2, p.h * .2), `${val.slice(2)} icon`)); }
      case 'signs': this.signGroup = val; return this.openPanel('signs');
      case 'sign': return this.added(p.addText(this.slide, this.spare(120, 100), { sz: 60, text: val, align: 'ctr' }));

      /* pictures and shapes */
      case 'light': case 'contrast': case 'dim': if (t?.kind !== 'pic') return; this.quiet(`${a}`); p.setPictureLook(t, { [a === 'dim' ? 'see' : a]: +val }); return this.changed();
      case 'grey': p.setPictureLook(t, { grey: !p.pictureLook(t).grey }); return done();
      case 'aspic': p.setPictureLook(t, { light: 0, contrast: 0, see: 0, grey: false }); return done();
      case 'see': if (!p.seeThrough(t, +val)) return toast('Give it a fill first'); return done();
      case 'blend': { const fam = p.family(this.slide), hex = n => p.color(p.frag(p.xml('ppt/presentation.xml'), `<a:solidFill><a:schemeClr val="${n}"/></a:solidFill>`), fam)?.hex, from = t.fill?.c?.hex || t.fill?.stops?.[0]?.c?.hex || hex('accent1'); p.blend(t, from, [hex('accent2'), hex('accent1')].find(c => c && c.toLowerCase() !== from.toLowerCase()) || '#ffffff'); return done(); }
      case 'takelook': this.brush = p.liftLook(t); this.closePanel(); return toast('Look copied. Pick something else, then Look, then Paste the look.');
      case 'givelook': if (this.brush) { p.dropLook(t, this.brush); done(); } return;

      /* coming in */
      case 'how': { const id = p.id(t.e), st = p.steps(this.slide).flat().filter(x => x.spid === id); if (!st.length) return; p.step(this.slide, t, st.some(x => x.from >= 0), val); done(); const x = this.things.find(q => q.e === t.e); return x && SlideShow.come(x.el, val); }
      case 'turn-order': p.stepMove(this.slide, p.id(t.e), +val); return done();

      /* several */
      case 'several': { this.many = new Set(t && !t.group ? [t.e] : []); this.picked = null; this.closePanel(true); this.context(); this.layout(); return toast('Tap each thing you want'); }
      case 'nomore': return this.endMany();
      case 'line-up': return this.lineUp(val);
      case 'group': { const l = this.manyThings(); if (l.length < 2) return toast('Pick at least two things'); const g = p.group(this.slide, l); this.many = null; this.picked = { e: g }; this.closePanel(true); return this.changed(); }
      case 'ungroup': { const l = p.ungroup(t); this.picked = null; this.many = new Set(l); this.closePanel(true); return this.changed(); }
      case 'dropmany': { const l = this.manyThings(); if (!l.length) return; for (const x of l) p.remove(x); this.many = null; this.changed(); return toast(`${l.length} deleted. Undo brings them back.`); }
      case 'twinmany': { const l = this.manyThings(); if (!l.length) return; this.many = new Set(l.map(x => p.drop1(this.slide, p.lift(x)))); return this.changed(); }

      /* the whole file */
      case 'overview': return this.overview();
      case 'logo': return this.askLogo();
      case 'fromwords': return this.fromWords();
      case 'photos': return this.fromPhotos();
      case 'check': return this.check();
      case 'slim': {
        this.busy = true; let n = 0, whole = true; const job = DocEdit.steps(); try { this.stopTyping(); job.show('Making the file smaller', 'Looking at the pictures'); n = await p.slim((i, all) => job.show('Making the file smaller', `Picture ${i} of ${all}`)); } finally { this.busy = false; whole = job.open(); job.end(); } if (!n) return toast(whole ? 'The pictures are already small' : 'Stopped. Nothing was changed'); this.changed(true); return toast(`${humanSize(n)} smaller. It still looks the same on a big screen.`);
      }
      case 'practise': this.stopTyping(); this.closePanel(); return SlideShow.open(p, 0, n => this.go(n), { practise: times => this.keepTimes(times) });
      case 'alone': {
        const has = p.slides.some(s => p.stays(s)), how = await Dialog.choose({ title: 'Play by itself', message: has ? 'Slides with their own time keep it.' : 'How long should each slide stay?', options: [['3', '3 seconds each'], ['5', '5 seconds each'], ['10', '10 seconds each'], ['20', '20 seconds each']].map(([value, label]) => ({ value, label, icon: 'i-clock' })) }); if (!how) return;
        const loop = await Dialog.choose({ title: 'At the end', options: [{ value: 'loop', label: 'Begin again, until you stop it', icon: 'i-turnpage' }, { value: 'stop', label: 'Stop', icon: 'i-square' }] }); if (!loop) return; this.stopTyping(); this.closePanel(); return SlideShow.open(p, 0, n => this.go(n), { auto: +how, loop: loop === 'loop' });
      }
      case 'stays': {
        const now = p.stays(this.slide), n = await Dialog.ask({ title: 'Seconds on each slide', message: 'The next slide then comes by itself, here and in PowerPoint. Type 0 to wait for a tap.', value: String(now || 0), type: 'number', ok: 'Next' }); if (n === null || n === '') return; const sec = Math.max(0, Math.min(3600, +n || 0)), all = p.slides.length > 1 ? await Dialog.choose({ title: 'Which slides?', options: [{ value: 'one', label: 'Only this one', icon: 'i-square' }, { value: 'all', label: 'All of them', icon: 'i-organise' }] }) : 'one'; if (!all) return; for (const s of all === 'all' ? p.slides : [this.slide]) p.setStays(s, sec); this.changed(); return toast(sec ? `${sec} second${sec === 1 ? '' : 's'}` : 'Waits for a tap');
      }
    }
  },
  /** One slider pulled is one thing to undo. */
  quiet(a) { const key = `${a}${this.p.id(this.picked.e)}`, now = Date.now(); if (this.pull?.key === key && now - this.pull.at < 2500 && this.past.length) this.now = this.past.pop(); this.pull = { key, at: now }; },
  /** The emptiest place for something large: below the title, or in the middle. */
  hole(w, h) {
    const p = this.p, title = this.things.find(t => /itle/.test(t.ph || '') && !t.empty), rest = this.things.filter(t => t !== title && !t.empty && !t.group && !/^(dt|ftr|sldNum)$/.test(t.ph || '')), top = title && title.y + title.h < p.h * .5 ? title.y + title.h + 10 : p.h * .08; if (rest.length) return this.spare(w * .8, h * .8);
    const room = p.h * .92 - top, k = Math.min(1, room / h); return { x: (p.w - w * k) / 2, y: top + (room - h * k) / 2, w: w * k, h: h * k };
  },
  /** Nothing but a title, if that. */
  lone() { return !this.things.some(t => !t.empty && !/itle|^(dt|ftr|sldNum)$/.test(t.ph || '')); },
  /** An empty place of the arrangement under something large is in the way. */
  clearUnder() { for (const t of this.things) if (t.empty && t.ph && !/itle|^(dt|ftr|sldNum)$/.test(t.ph)) this.p.remove(t); },

  askDiagram(kind, text = null, old = null) {
    this.closePanel(true); let k = kind; const icons = Object.entries(DeckArt.KINDS);
    Sheet.open(`<div id="dg-all"><h2 id="sheet-title">${old ? 'Change the diagram' : 'Diagram'}</h2><p class="sheet-sub" id="dg-say"></p><div class="sl-see" id="dg-see"></div>
      <div class="dp-row is-scroll" id="dg-kinds">${icons.map(([v, [l]]) => `<button type="button" class="dp-chip" data-v="${v}">${l}</button>`).join('')}</div>
      <textarea id="dg-text" class="sl-notebox" rows="6" aria-label="Words of the diagram">${esc(text ?? '')}</textarea><button type="button" class="btn btn-primary" id="dg-ok" style="width:100%;margin-top:var(--s4)">${old ? 'Save' : 'Add diagram'}</button></div>`);
    const box = $('#dg-text'), see = $('#dg-see'), p = this.p, W = old ? old.w : p.w * .86, H = old ? old.h : p.h * (p.w > p.h ? .6 : .55), fam = p.family(this.slide), hex = n => p.color(p.frag(p.xml('ppt/presentation.xml'), `<a:solidFill><a:schemeClr val="${n}"/></a:solidFill>`), fam)?.hex || '#888888', cols = ['tx1', 1, 2, 3, 4, 5, 6].map(n => hex(n === 'tx1' ? n : `accent${n}`)), inks = [0, 1, 2, 3, 4, 5, 6].map(n => n ? `#${/val="(\w+)"/.exec(p.inkOn(this.slide, n))[1]}` : cols[0]), back = hex('bg1');
    const draw = () => {
      box.placeholder = DeckArt.LIKE[k]; $('#dg-say').textContent = k === 'org' ? 'One name on each line. Two spaces in front put it under the one above.' : 'One on each line. A colon makes a heading: “Plan: what we will do”.'; for (const b of $$('#dg-kinds button')) { b.classList.toggle('on', b.dataset.v === k); b.setAttribute('aria-pressed', b.dataset.v === k); }
      const list = DeckArt.lay(k, box.value.trim() ? box.value : DeckArt.LIKE[k], W, H); see.style.background = back; see.classList.toggle('is-like', !box.value.trim());
      see.innerHTML = `<svg viewBox="${-W * .02} ${-H * .03} ${W * 1.04} ${H * 1.06}" role="img" aria-label="How it will look">${list.map(q => { const words = q.t?.filter(Boolean) || [], px = q.z * 4 / 3, ink = q.g === 'text' || q.dark ? cols[0] : inks[q.c], al = q.al || 'ctr', pad = q.pad ?? 6; return `<g transform="translate(${q.x} ${q.y})${q.rot ? ` rotate(${q.rot} ${q.w / 2} ${q.h / 2})` : ''}">${q.g === 'text' ? '' : `<path d="${Pptx.outline(q.g, q.w, q.h, q.adj === undefined ? {} : { adj: q.adj })}" fill="${cols[q.c]}" fill-opacity="${(q.see || (q.c ? 100 : 35)) / 100}"${q.fv ? ` transform="translate(0 ${q.h}) scale(1 -1)"` : ''}/>`}${words.length ? `<foreignObject width="${q.w}" height="${q.h}"><div xmlns="http://www.w3.org/1999/xhtml" style="box-sizing:border-box;width:100%;height:100%;padding:${q.an === 't' ? 14 : 4}px ${pad}px;display:flex;flex-direction:column;justify-content:${{ t: 'flex-start', b: 'flex-end' }[q.an] || 'center'};text-align:${{ l: 'left', r: 'right', ctr: 'center' }[al]};color:${ink};font-size:${px}px;line-height:1.2;overflow:hidden">${words.map((s, i) => `<div style="${i ? `font-size:${q.k || .86}em` : 'font-weight:700'}">${esc(s)}</div>`).join('')}</div></foreignObject>` : ''}</g>`; }).join('')}</svg>`;
    };
    $('#dg-kinds').onclick = e => { const b = e.target.closest('[data-v]'); if (b) { k = b.dataset.v; draw(); } }; box.oninput = draw; draw(); $(`#dg-kinds [data-v="${k}"]`).scrollIntoView({ inline: 'center', block: 'nearest' });
    box.onkeydown = e => { if (e.key === 'Tab' && k === 'org') { e.preventDefault(); const s = box.value.lastIndexOf('\n', box.selectionStart - 1) + 1; box.setRangeText('  ', s, s, 'end'); draw(); } };
    $('#dg-ok').onclick = () => {
      const words = box.value; if (!words.trim()) { box.focus(); return toast('Type some words first'); } Sheet.close();
      try { const b = old ? { x: old.x, y: old.y, w: old.w, h: old.h } : this.hole(W, H); if (!old && this.lone()) this.clearUnder(); const e = p.addDiagram(this.slide, k, words, b); if (old) { const was = this.things.find(t => t.e === old.e) || old; was.e.after(e); p.remove(was); if (old.rot) p.place({ ...old, e, part: this.slide }, { rot: old.rot }); } this.added(e); } catch (err) { console.error(err); toast(err.message); this.show(); }
    };
  },

  /* ================= several things ================= */
  manyThings() { return this.many ? this.things.filter(t => !t.group && this.many.has(t.e)) : []; },
  endMany() { if (!this.many) return; this.many = null; this.closePanel(true); this.context(); this.layout(); },
  manyContext(el) {
    const n = this.manyThings().length, chip = (act, body, val = '', label = '', off = false) => `<button type="button" class="dp-chip" data-sl="${act}"${val ? ` data-val="${val}"` : ''}${label ? ` aria-label="${label}"` : ''}${off ? ' disabled' : ''}>${body}</button>`;
    el.dataset.was = ''; el.hidden = false; el.innerHTML = `<b class="pe-size sl-count">${n}</b>${chip('panel', 'Line up', 'many', '', n < 2)}${chip('group', 'Group', '', '', n < 2)}${chip('twinmany', icon('i-copy'), '', 'Copy them', !n)}${chip('dropmany', icon('i-trash'), '', 'Delete them', !n)}<button type="button" class="dp-chip pe-done" data-sl="nomore">Done</button>`;
  },
  manyRing() { const k = this.scale; this.over.innerHTML = this.manyThings().map(t => `<div class="sl-ring" style="left:${t.x * k}px;top:${t.y * k}px;width:${t.w * k}px;height:${t.h * k}px;${t.rot ? `transform:rotate(${t.rot}deg)` : ''}"></div>`).join(''); },
  manyMove(g, dx, dy) { const k = this.scale; g.shift = [dx / k, dy / k]; for (const t of this.manyThings()) { t.el.style.left = `${t.x + dx / k}px`; t.el.style.top = `${t.y + dy / k}px`; } this.over.style.translate = `${dx}px ${dy}px`; },
  manyUp(g) {
    this.over.style.translate = ''; if (g.shift) { for (const t of this.manyThings()) this.p.place(t, { x: t.x + g.shift[0], y: t.y + g.shift[1] }); return this.changed(); }
    const hit = g.hit?.group ? g.hit.group.me : g.hit; if (!hit) return; this.many.has(hit.e) ? this.many.delete(hit.e) : this.many.add(hit.e); this.context(); this.ring();
  },
  lineUp(how) {
    const p = this.p, l = this.manyThings(), one = [...this.many][0], first = l.find(t => t.e === one) || l[0]; if (l.length < 2) return; const b = l.map(t => ({ t, ...p.reach(t) })), x1 = Math.min(...b.map(q => q.x)), y1 = Math.min(...b.map(q => q.y)), x2 = Math.max(...b.map(q => q.x + q.w)), y2 = Math.max(...b.map(q => q.y + q.h)), go = (q, x, y) => p.place(q.t, { x: q.t.x + x - q.x, y: q.t.y + y - q.y });
    if (/^[hv]$/.test(how)) { if (l.length < 3) return toast('Pick at least three things'); const [at, size, from, to] = how === 'h' ? ['x', 'w', x1, x2] : ['y', 'h', y1, y2], all = b.sort((a, c) => a[at] + a[size] / 2 - c[at] - c[size] / 2), gap = (to - from - all.reduce((a, q) => a + q[size], 0)) / (all.length - 1); let v = from; for (const q of all) { how === 'h' ? go(q, v, q.y) : go(q, q.x, v); v += q[size] + gap; } }
    else if (how === 'w') for (const q of b) { const k = q.t.kind === 'pic' ? first.w / q.t.w : 0; p.place(q.t, k ? { w: first.w, h: q.t.h * k } : { w: first.w }); } else if (how === 'hh') for (const q of b) { const k = q.t.kind === 'pic' ? first.h / q.t.h : 0; p.place(q.t, k ? { h: first.h, w: q.t.w * k } : { h: first.h }); }
    else for (const q of b) go(q, { l: x1, c: (x1 + x2 - q.w) / 2, r: x2 - q.w }[how] ?? q.x, { t: y1, m: (y1 + y2 - q.h) / 2, b: y2 - q.h }[how] ?? q.y);
    this.changed(); this.again();
  },

  /* ================= all the slides together ================= */
  overview(keep) {
    this.stopTyping(); this.closePanel(true); const p = this.p, on = keep?.size ? keep : new Set([this.slide]); let drag = null;
    Sheet.open(`<div id="sa-all"><h2 id="sheet-title">All slides</h2><p class="sheet-sub" id="sa-say"></p><div class="sl-all" id="sa-grid"></div><div class="sl-allbar">${[['open', 'i-pencil', 'Open'], ['move', 'i-move', 'Move'], ['copy', 'i-copy', 'Copy'], ['hide', 'i-quiet', 'Skip'], ['drop', 'i-trash', 'Delete']].map(([a, i, l]) => `<button type="button" data-a="${a}">${icon(i)}${l}</button>`).join('')}</div></div>`);
    const grid = $('#sa-grid'), eye = new IntersectionObserver(list => { for (const x of list) if (x.isIntersecting) this.thumbOf(x.target); }, { root: null, rootMargin: '300px' });
    const draw = () => { if (!grid.isConnected) return; grid.innerHTML = p.slides.map((s, i) => `<button type="button" class="sl-thumb${on.has(s) ? ' on' : ''}${p.hidden(s) ? ' is-hid' : ''}" data-at="${i}" aria-pressed="${on.has(s)}" aria-label="Slide ${i + 1}"><i style="aspect-ratio:${p.w} / ${p.h}"></i><b>${i + 1}</b>${p.stays(s) ? `<em>${p.stays(s)} s</em>` : ''}</button>`).join(''); eye.disconnect(); for (const b of grid.children) eye.observe(b); say(); };
    const say = () => { const n = on.size; $('#sa-say').textContent = n ? `${n} of ${p.slides.length} picked. Hold one to drag it.` : 'Tap the ones you want. Hold one to drag it.'; $$('#sa-all .sl-allbar button').forEach(b => { b.disabled = !n || (b.dataset.a === 'open' && n > 1); }); }, mine = () => p.slides.filter(s => on.has(s)), kept = () => { const s = mine()[0]; this.at = Math.max(0, p.slides.indexOf(s)); this.picked = null; this.many = null; this.changed(true); draw(); };
    const move = to => { const list = mine(), mark = p.slides.slice(to).find(s => !on.has(s)); for (const s of list) { const from = p.slides.indexOf(s); let dest = mark ? p.slides.indexOf(mark) : p.slides.length; if (from < dest) dest--; if (from !== dest) p.moveSlide(from, dest); } kept(); };
    grid.onclick = e => { const b = e.target.closest('[data-at]'); if (!b || drag?.did) return; const s = p.slides[+b.dataset.at]; on.has(s) ? on.delete(s) : on.add(s); b.classList.toggle('on', on.has(s)); b.setAttribute('aria-pressed', on.has(s)); say(); };
    grid.ondblclick = e => { const b = e.target.closest('[data-at]'); if (b) { Sheet.close(); this.go(+b.dataset.at); } };
    /* Hold, then drag: moving at once is scrolling. */
    grid.onpointerdown = e => { const b = e.target.closest('[data-at]'); if (!b || e.button) return; clearTimeout(drag?.wait); drag = { b, x: e.clientX, y: e.clientY, id: e.pointerId, wait: setTimeout(() => { drag.on = true; const s = p.slides[+b.dataset.at]; if (!on.has(s)) { on.clear(); on.add(s); grid.querySelectorAll('.on').forEach(x => x.classList.remove('on')); b.classList.add('on'); say(); } b.classList.add('is-held'); navigator.vibrate?.(12); try { grid.setPointerCapture(e.pointerId); } catch { /* let go already */ } }, 300) }; };
    grid.onpointermove = e => { if (!drag || drag.id !== e.pointerId) return; if (!drag.on) { if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 9) clearTimeout(drag.wait); return; } drag.did = true; drag.b.style.translate = `${e.clientX - drag.x}px ${e.clientY - drag.y}px`; const over = document.elementsFromPoint(e.clientX, e.clientY).map(x => x.closest?.('[data-at]')).find(x => x && x !== drag.b && grid.contains(x)); grid.querySelectorAll('.is-to,.is-after').forEach(x => x.classList.remove('is-to', 'is-after')); if (over) { const r = over.getBoundingClientRect(), after = e.clientX > r.left + r.width / 2; over.classList.add(after ? 'is-after' : 'is-to'); drag.to = +over.dataset.at + (after ? 1 : 0); } };
    const end = () => { if (!drag) return; clearTimeout(drag.wait); const d = drag; d.b.classList.remove('is-held'); d.b.style.translate = ''; if (d.did && d.to !== undefined) move(d.to); setTimeout(() => { if (drag === d) drag = null; }, 60); }; grid.onpointerup = end; grid.onpointercancel = end; grid.oncontextmenu = e => e.preventDefault(); grid.addEventListener('touchmove', e => { if (drag?.on) e.preventDefault(); }, { passive: false });
    $('#sa-all .sl-allbar').onclick = async e => {
      const a = e.target.closest('[data-a]')?.dataset.a, list = mine(); if (!a || !list.length) return;
      if (a === 'open') { Sheet.close(); return this.go(p.slides.indexOf(list[0])); }
      if (a === 'hide') { const h = !list.every(s => p.hidden(s)); for (const s of list) p.hide(s, h); return kept(); }
      if (a === 'copy') { let at = p.slides.indexOf(list[list.length - 1]); const made = []; for (const s of list) { const from = p.slides.indexOf(s), to = p.copySlide(from); p.moveSlide(from + 1, ++at); made.push(to); } on.clear(); made.forEach(s => on.add(s)); return kept(); }
      if (a === 'drop') { if (list.length === p.slides.length) return toast('A presentation needs one slide'); const at = p.slides.indexOf(list[0]); for (const s of list) p.dropSlide(p.slides.indexOf(s)); on.clear(); on.add(p.slides[Math.min(at, p.slides.length - 1)]); kept(); return toast(`${list.length} deleted. Undo brings ${list.length === 1 ? 'it' : 'them'} back.`); }
      const to = await Dialog.ask({ title: 'Move to', message: `Which number should ${list.length === 1 ? 'it' : 'the first of them'} have? 1 to ${p.slides.length}`, type: 'number', value: String(p.slides.indexOf(list[0]) + 1), ok: 'Move' }); if (to) { const rest = p.slides.filter(s => !on.has(s)), n = Math.max(0, Math.min(rest.length, +to - 1)), mark = rest[n]; move(mark ? p.slides.indexOf(mark) : p.slides.length); } this.overview(on);
    };
    draw(); grid.children[this.at]?.scrollIntoView({ block: 'center' });
  },

  /* ================= the logo ================= */
  askLogo() {
    this.stopTyping(); this.closePanel(true); let at = 'tr', size = .11, got = null; const has = this.p.logo(), seg = (id, list, cur) => `<div class="dp-seg" id="${id}">${list.map(([v, l]) => `<button type="button" data-v="${v}" class="${v === cur ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    Sheet.open(`<div id="lg-all"><h2 id="sheet-title">Logo on every slide</h2><p class="sheet-sub">It sits behind the words, on new slides too.</p><button type="button" class="btn ${has ? 'btn-ghost' : 'btn-primary'}" id="lg-pick" style="width:100%;margin-top:var(--s4)">${icon('i-image')}Choose the picture</button>
      <p class="dp-label">Corner</p>${seg('lg-at', [['tl', 'Top left'], ['tr', 'Top right'], ['bl', 'Bottom left'], ['br', 'Bottom right']], at)}<p class="dp-label">Size</p>${seg('lg-size', [['.07', 'Small'], ['.11', 'Medium'], ['.17', 'Large']], '.11')}${has ? '<button type="button" class="btn btn-ghost" id="lg-off" style="width:100%;margin-top:var(--s4)">Take the logo off</button>' : ''}</div>`);
    for (const id of ['at', 'size']) $(`#lg-${id}`).onclick = e => { const b = e.target.closest('[data-v]'); if (!b) return; $$(`#lg-${id} button`).forEach(x => x.classList.toggle('on', x === b)); if (id === 'at') at = b.dataset.v; else size = +b.dataset.v; };
    if (has) $('#lg-off').onclick = () => { Sheet.close(); this.p.dropLogo(); this.changed(true); };
    $('#lg-pick').onclick = async () => { got = await Pic.choose('Your logo'); if (!got) return; Sheet.close(); const s = await this.ready(got.blob); await this.p.setLogo(s.blob, s, at, size); this.changed(true); toast('It is on every slide now'); };
  },

  /* ================= slides from words, a document, or photos ================= */
  /** @returns [{ layout, title, body, table, pic, notes }] */
  outline(html) {
    const d = new DOMParser().parseFromString(html, 'text/html'), out = []; let now = null; const start = (title, sub) => { now = { layout: 'bullets', title, lines: [], sub }; out.push(now); return now; }, put = s => { s = s.replace(/\s+/g, ' ').trim(); if (s) (now || start('')).lines.push(s); };
    const walk = n => { for (const e of n.children) {
      const tag = e.tagName; if (/^H[1-6]$/.test(tag)) { const t = e.textContent.replace(/\s+/g, ' ').trim(); if (t) start(t, tag !== 'H1' && !e.classList.contains('title')); }
      else if (/^[OU]L$/.test(tag)) { for (const li of e.children) { const c = li.cloneNode(true); c.querySelectorAll('ul,ol').forEach(x => x.remove()); put(c.textContent); walk(Object.assign(document.createElement('div'), { innerHTML: [...li.querySelectorAll(':scope > ul, :scope > ol')].map(x => x.outerHTML).join('') })); } }
      else if (tag === 'TABLE') { const rows = [...e.rows].map(r => [...r.cells].map(c => c.textContent.replace(/\s+/g, ' ').trim())).filter(r => r.some(Boolean)), wide = Math.max(0, ...rows.map(r => r.length)); if (rows.length) { const title = now?.title || ''; for (let i = 1; i === 1 || i < rows.length; i += 9) out.push({ layout: 'bullets', title, table: [rows[0], ...rows.slice(i, i + 9)].map(r => Array.from({ length: Math.min(8, wide) }, (_, k) => r[k] || '')) }); now = title ? { layout: 'bullets', title, lines: [] } : null; if (now) out.push(now); } }
      else if (/^(P|BLOCKQUOTE|PRE|DIV|SECTION|ARTICLE|FIGURE)$/.test(tag)) { const im = [...e.querySelectorAll('img[src^="data:image"]')]; if (tag !== 'P' && [...e.children].some(c => /^(P|H\d|UL|OL|TABLE|DIV)$/.test(c.tagName))) { walk(e); continue; } const s = e.innerText ?? e.textContent; for (const part of s.split('\n')) this.sentences(part).forEach(put); for (const x of im) out.push({ layout: 'pic', title: now?.title || '', pic: x.src }); if (im.length) now = now?.title ? out[out.push({ layout: 'bullets', title: now.title, lines: [] }) - 1] : null; }
    } }; walk(d.body);
    const done = []; for (const s of out) {
      if (!s.lines) { done.push(s); continue; } if (!s.lines.length) { if (s.title && !out.some(x => x !== s && x.title === s.title)) done.push({ layout: done.length ? 'section' : 'title', title: s.title }); continue; }
      let part = [], size = 0, n = 0; const flush = () => { if (part.length) done.push({ layout: 'bullets', title: s.title && n ? `${s.title} (${n + 1})` : s.title, body: part.join('\n') }); part = []; size = 0; n++; }; for (const l of s.lines) { if (part.length && (part.length >= 7 || size + l.length > 420)) flush(); part.push(l); size += l.length; } flush();
    }
    const one = done[0]; if (one?.layout === 'bullets' && one.title && one.body && done.length > 1 && !/\n/.test(one.body) && one.body.length < 90 && !done.slice(1).some(s => s.title.startsWith(one.title))) one.layout = 'title';
    return done;
  },
  /** A long paragraph as its sentences, so that no slide is a wall of words. */
  sentences(s) { s = s.trim(); if (s.length <= 180) return s ? [s] : []; const out = []; for (const x of s.match(/[^.!?।]+[.!?।]*["”’)]*\s*/g) || [s]) { if (out.length && (out[out.length - 1].length < 40 || /\b(Mr|Mrs|Ms|Dr|Rs|No|St|vs|etc|e\.g|i\.e)\.\s*$/.test(out[out.length - 1]))) out[out.length - 1] += x; else out.push(x); } return out.map(x => x.trim()).filter(Boolean); },
  /** Typed words: an empty line begins a slide, and its first line is the title. */
  typed(text) { return text.replace(/\r/g, '').split(/\n\s*\n/).map(b => b.split('\n').map(s => s.trim()).filter(Boolean)).filter(b => b.length).map(([h, ...rest]) => `<h2>${esc(h.replace(/^#+\s*/, ''))}</h2><ul>${rest.map(l => `<li>${esc(l.replace(/^(?:[-•*–]|\d+[.)])\s+/, ''))}</li>`).join('')}</ul>`).join(''); },
  async fromWords(given = '') {
    this.stopTyping(); this.closePanel(true); const docs = State.files.filter(f => /^(doc|text)$/.test(f.kind) && !f.vault && !f.deletedAt && !f.props?.preservedOriginal).slice(0, 30);
    Sheet.open(`<div id="fw-all"><h2 id="sheet-title">Slides from words</h2><p class="sheet-sub">An empty line begins the next slide. The first line is its title.</p><textarea id="fw-text" class="sl-notebox" rows="7" placeholder="Our school&#10;Opened in 1998&#10;600 children&#10;&#10;What we need&#10;Two new rooms">${esc(given)}</textarea><button type="button" class="btn btn-primary" id="fw-ok" style="width:100%;margin-top:var(--s4)">Make the slides</button>
      ${docs.length ? `<p class="dp-label">Or from a document</p><div class="of-list">${docs.map(f => `<button type="button" class="rec" data-id="${f.id}"><span class="glyph">${icon('i-doc')}</span><span class="rec-body"><span class="t">${esc(f.name)}</span></span><span class="go">${icon('i-chev')}</span></button>`).join('')}</div>` : ''}</div>`);
    $('#fw-ok').onclick = () => { const v = $('#fw-text').value; if (!v.trim()) return $('#fw-text').focus(); Sheet.close(); this.lay(this.outline(this.typed(v))); };
    $('#fw-all').addEventListener('click', async e => { const id = e.target.closest('[data-id]')?.dataset.id; if (!id) return; const rec = await Storage.get(id), raw = await Storage.text(id) || ''; Sheet.close(); this.lay(this.outline(rec.kind === 'doc' ? raw : this.typed(raw)), rec.name); });
  },
  /** Put a list of slides in, after this one, or in place of an untouched beginning. */
  async lay(list, name = '') {
    if (!list.length) return toast('There were no words to use'); if (list.length > 200) { list = list.slice(0, 200); toast('Only the first 200 slides were made'); }
    const p = this.p, bare = !this.touched && p.slides.length === 1 && !p.readSlide(p.slides[0]).title; const job = DocEdit.steps(); let made = 0; this.busy = true;
    try {
      job.show('Making the slides', `${list.length} slides`); if (name && !/^h/.test(list[0]?.layout) && bare && list[0].layout !== 'title') list.unshift({ layout: 'title', title: name.replace(/\.[a-z0-9]{1,5}$/i, '') }); let at = this.at;
      for (const s of list) { if (!job.open()) break; made++; if (s.layout !== 'pic') { PptxNew.slide(p, s, ++at); continue; } const blob = await (await fetch(s.pic)).blob(); await this.photo(++at, [{ blob, name: s.title }], Boolean(s.title)); }
      if (made) { if (bare) { p.dropSlide(0); this.at = 0; } else this.at++; } if (made && name && /^Untitled|^$/.test($('#editor-title').value)) $('#editor-title').value = name.replace(/\.[a-z0-9]{1,5}$/i, '');
    } finally { this.busy = false; job.end(); } if (!made) return toast('Stopped. Nothing was changed'); this.picked = null; this.changed(true); toast(made < list.length ? `Stopped after ${made} of ${list.length} slides` : `${made} slide${made === 1 ? '' : 's'} made`);
  },
  async photo(at, set, named) {
    const p = this.p, part = p.addSlide(PptxNew.layoutFor(p, named && set.length === 1 ? 'titleOnly' : 'blank'), at); let top = 0; if (named && set.length === 1) { p.draw(part); const t = p.things.find(x => /itle/.test(x.ph || '')); if (t) { p.setWords(t, set[0].name); top = t.y + t.h + 8; } }
    const n = set.length, cols = n === 1 ? 1 : n === 2 ? (p.w > p.h ? 2 : 1) : 2, rows = Math.ceil(n / cols), m = n === 1 && !named ? 0 : p.w * .03, W = (p.w - m * (cols + 1)) / cols, foot = named && n > 1 ? 34 : 0, H = (p.h - top - m * (rows + 1)) / rows;
    for (const [i, x] of set.entries()) { const s = await this.ready(x.blob), k = Math.min(W / s.w, (H - foot) / s.h), w = s.w * k, h = s.h * k, l = m + i % cols * (W + m), y = top + m + Math.floor(i / cols) * (H + m); await p.addPicture(part, s.blob, { x: l + (W - w) / 2, y: y + (H - foot - h) / 2, w, h }, x.name || 'Picture'); if (foot) p.addText(part, { x: l, y: y + H - foot, w: W, h: foot }, { sz: 14, text: x.name, align: 'ctr' }); } return part;
  },
  async fromPhotos() {
    this.stopTyping(); this.closePanel(true); const files = await pickFile('image/*', true); if (!files.length) return;
    const how = await Dialog.choose({ title: `${files.length} photo${files.length === 1 ? '' : 's'}`, message: 'How many on a slide?', options: [{ value: '1', label: 'One, as large as it goes', icon: 'i-image' }, { value: '1n', label: 'One, with its name above', icon: 'i-caption' }, ...(files.length > 1 ? [{ value: '2', label: 'Two', icon: 'i-columns' }] : []), ...(files.length > 2 ? [{ value: '4', label: 'Four', icon: 'i-organise' }] : [])] }); if (!how) return;
    const p = this.p, per = parseInt(how, 10), bare = !this.touched && p.slides.length === 1 && !p.readSlide(p.slides[0]).title; const job = DocEdit.steps(); let at = this.at, bad = 0, n = 0, cut = false; this.busy = true;
    try { const ok = []; for (const [i, f] of files.entries()) { if (!job.show('Adding the photos', `Looking at ${i + 1} of ${files.length}`)) break; let g = f; if (OpenFile.HEIC.test(f.name)) g = await OpenFile.heic(f); try { if (!g) throw 0; await this.sized(g); ok.push({ blob: g, name: f.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') }); } catch { bad++; } }
      for (let i = 0; i < ok.length; i += per) { if (!job.show('Adding the photos', `${i + 1} of ${ok.length}`)) break; await this.photo(++at, ok.slice(i, i + per), how === '1n'); n++; } if (n) { if (bare) { p.dropSlide(0); this.at = 0; } else this.at++; } } finally { this.busy = false; cut = !job.open(); job.end(); }
    if (n) { this.picked = null; this.changed(true); } toast(cut ? n ? `Stopped. ${n} slide${n === 1 ? '' : 's'} added` : 'Stopped. Nothing was changed' : bad ? `${bad} photo${bad === 1 ? '' : 's'} could not be read` : `${n} slide${n === 1 ? '' : 's'} added`);
  },

  /* ================= looking it over ================= */
  faults() {
    const p = this.p, room = document.createElement('div'), out = [], keep = p.now, say = (i, text, e, fix) => out.push({ i, text, e, fix }); room.style.cssText = 'position:fixed;left:-99999px;top:0;visibility:hidden'; document.body.append(room);
    try { p.slides.forEach((s, i) => {
      p.now = s; const el = p.draw(s); room.replaceChildren(el); const w = p.readSlide(s), words = [w.title, ...w.body].join(' ').split(/\s+/).filter(Boolean).length, all = p.things;
      if (!w.title && all.length) say(i, all.some(t => /itle/.test(t.ph || '')) ? 'The title is empty' : 'There is no title', null); if (words > 75) say(i, `${words} words. Fewer are easier to read from far away`); if (!all.filter(t => !t.empty).length) say(i, 'There is nothing on this slide');
      const bare = all.filter(t => t.empty && t.ph && !/itle/.test(t.ph)); if (bare.length && all.some(t => !t.empty)) say(i, 'A place is still empty. It is not seen in the show', bare[0].e, 'bare');
      for (const t of all) {
        if (t.kind === 'pic' && !p.nv(t.e)?.getAttribute('descr')) say(i, 'A picture has no description for blind people', t.e, 'describe');
        if (!t.group && (t.x + t.w < 4 || t.y + t.h < 4 || t.x > p.w - 4 || t.y > p.h - 4)) say(i, 'Something lies outside the slide', t.e, 'inside');
        if (t.in && !t.empty && t.in.textContent.trim()) { const px = Math.min(...[...t.in.querySelectorAll('.ps-p')].filter(x => x.textContent.trim()).map(x => parseFloat(getComputedStyle(x.querySelector('span') || x).fontSize))), pt = px * .75; if (pt < 11.5 && !/^(dt|ftr|sldNum)$/.test(t.ph || '')) say(i, `Very small letters (${Math.round(pt)})`, t.group ? null : t.e, t.group ? '' : 'bigger'); if (!t.group && t.fit !== 'spAutoFit' && t.in.offsetHeight > t.h + 14) say(i, 'The words do not fit in their box', t.e, 'roomy'); }
      }
    }); } finally { room.remove(); p.now = keep; } return out;
  },
  check() {
    this.stopTyping(); this.closePanel(true); const list = this.faults(), FIX = { bare: 'Remove it', describe: 'Describe', inside: 'Bring it back', bigger: 'Make bigger', roomy: 'Make it fit' };
    Sheet.open(`<div id="sc-all"><h2 id="sheet-title">Check the slides</h2><p class="sheet-sub">${list.length ? `${list.length} thing${list.length === 1 ? '' : 's'} to look at. Tap one to go there.` : 'Nothing to put right.'}</p><div class="of-list" style="margin-top:var(--s4)">${list.slice(0, 80).map((x, n) => `<div class="sl-fault"><button type="button" data-go="${n}"><b>Slide ${x.i + 1}</b>${esc(x.text)}</button>${x.fix ? `<button type="button" class="dp-chip" data-fix="${n}">${FIX[x.fix]}</button>` : ''}</div>`).join('')}</div></div>`);
    $('#sc-all').onclick = async e => {
      const b = e.target.closest('[data-go],[data-fix]'); if (!b) return; const x = list[+(b.dataset.go ?? b.dataset.fix)]; Sheet.close(); this.many = null; if (x.i !== this.at) this.go(x.i); const t = x.e && this.things.find(q => q.e === x.e); if (t) this.pick(t); if (b.dataset.go || !t) return; const p = this.p;
      if (x.fix === 'describe') { await this.act('describe'); return this.check(); } if (x.fix === 'bare') { this.picked = null; p.remove(t); } if (x.fix === 'inside') p.place(t, { x: Math.max(0, Math.min(p.w - t.w, t.x)), y: Math.max(0, Math.min(p.h - t.h, t.y)) }); if (x.fix === 'bigger') for (let k = 0; k < 12 && (this.lookNow().sz || 18) < 12; k++) { p.grow(this.picked, 1, null, null, this.lookNow().sz || 10); this.show(); } if (x.fix === 'roomy') p.bodyPr(t, {}, 'normAutofit'); this.changed(); this.check();
    };
  },
  async keepTimes(times) {
    const all = [...times.values()].reduce((a, b) => a + b, 0), say = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`; if (all < 2) return;
    if (await Dialog.confirm({ title: `You took ${say(all)}`, message: 'Keep the time of each slide? “Play by itself” then follows your pace, here and in PowerPoint.', ok: 'Keep the times', cancel: 'No' })) { for (const [s, sec] of times) if (this.p.slides.includes(s)) this.p.setStays(s, Math.max(1, Math.round(sec))); this.changed(); toast('Times kept'); }
  }
};
