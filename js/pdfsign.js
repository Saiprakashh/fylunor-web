/* Fylunor — Tools → PDF → Sign.
 *
 * Your signature, initials, name, the date, words and ticks, put where they belong
 * on any page and drawn into a new copy. Making a signature is SignFlow (js/sign.js)
 * and keeping it is Signatures (js/signatures.js).
 *
 * It is ink on a page, not a digital certificate, and the screen says so.
 */
ToolKit.add({
  'pdf-sign': {
    title: 'Sign', sub: 'Your signature, name and date, where they belong.', takes: 'pdf', many: true, sample: 0, one: true,
    INKS: [['#0B1430', 'Ink'], ['#1D4ED8', 'Blue'], ['#111111', 'Black'], ['#C62828', 'Red'], ['#0F766E', 'Green']],
    ON: [['', 'This page'], ['all', 'Every page'], ['rest', 'All but the first'], ['last', 'Last page']],
    async prepare(job) {
      if (job.files.length > 1 && !State.can('signatures-pro')) { Sheets.upgrade('signatures-pro'); return false; }
      if (job.items) return true; job.items = []; job.at = 0; job.arts = new Map(); await this.saved(job); return true;
    },
    /** The signatures kept on this device, as pictures ready to place. */
    async saved(job) {
      job.kept = []; for (const r of await Signatures.list()) { if (!job.arts.has(r.id)) { const b = await Signatures.blob(r.id); if (b) job.arts.set(r.id, await this.art(b)); } if (job.arts.has(r.id)) job.kept.push({ id: r.id, name: r.name, first: r.source === 'initials' }); }
    },
    async art(blob) { const p = await ToolKit.png(blob); return { ...p, url: await new Promise(done => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(new Blob([p.bytes], { type: 'image/png' })); }) }; },
    own(job) {
      const many = job.files.length > 1, b = (o, ic, l) => `<button type="button" data-tk="own" data-o="${o}">${icon(ic)}<span>${l}</span></button>`;
      ToolKit.show(`${ToolKit.head(this.title, many ? `${job.files.length} files. Place it on the first, and the others are signed in the same place.` : job.files[0].name)}
        <div class="sg-arts" id="sg-arts">${this.strip(job)}</div>
        ${PdfStage.html()}
        <div id="sg-panel" class="sg-panel">${this.panel(job)}</div>
        <div class="pp-tools pb-tools" role="toolbar" aria-label="Add to the page">${b('name', 'i-people', 'Name')}${b('date', 'i-clock', 'Date')}${b('words', 'i-type', 'Words')}${b('tick', 'i-check', 'Tick')}${b('cross', 'i-close', 'Cross')}</div>
        <p class="tk-hint">This is your signature drawn on the page. It is not a digital certificate, and it does not prove by itself who signed.</p>
        <div class="tk-foot is-held"><button class="btn btn-primary" data-tk="make" id="sg-go" ${job.items.length ? '' : 'disabled'}>${job.items.length ? this.go(job) : 'Put something on the page first'}</button></div>`);
      PdfStage.open({ bytes: job.files[0].bytes, at: job.at, items: job.items, on: job.sel, draw: i => this.draw(job, i), picked: i => { job.sel = i.id; this.show(job); }, sized: (i, el) => { if (i.kind === 'text') { i.size = i.h / 1.25; el.style.setProperty('--fs', i.size); } }, page: i => { job.at = i; }, tap: () => { job.sel = null; PdfStage.pick(null); this.show(job); } }).catch(err => toast(err.message));
    },
    go: job => job.files.length > 1 ? `Sign ${job.files.length} files` : 'Sign it',
    strip: job => `${job.kept.map(k => `<button type="button" class="sg-art" data-tk="own" data-o="art" data-id="${k.id}" aria-label="Put ${esc(k.name)} on the page"><img src="${job.arts.get(k.id).url}" alt=""></button>`).join('')}<button type="button" class="sg-art is-new" data-tk="own" data-o="new">${icon('i-sign')}<span>${job.kept.length ? 'New' : 'Make your signature'}</span></button><button type="button" class="sg-art is-new" data-tk="own" data-o="first">${icon('i-type')}<span>Initials</span></button>`,
    draw(job, i) { return i.kind === 'pic' ? `<img src="${job.arts.get(i.art).url}" alt="">` : i.kind === 'text' ? `<span class="ps-words" style="--fs:${i.size};color:${i.ink}">${esc(i.text) || '&nbsp;'}</span>` : `<svg viewBox="0 0 10 10" style="color:${i.ink}"><path d="${i.kind === 'tick' ? 'M1.2 5.5 4 8.4 9 1.6' : 'M1.6 1.6 8.4 8.4M8.4 1.6 1.6 8.4'}" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`; },
    /** What can be done with the thing that is picked. */
    panel(job) {
      const i = job.items.find(x => x.id === job.sel); if (!i) return `<p class="tk-hint">${job.items.length ? 'Tap something to change it, or drag it to its place.' : 'Tap a signature to put it on the page. Then drag it to its place, and pull the corner to size it.'}</p>`; const pages = job.files[0].pages;
      return `${i.kind === 'text' ? `<input class="tk-text" data-own="text" value="${esc(i.text)}" aria-label="The words" autocomplete="off">` : ''}
        ${i.kind === 'pic' ? '' : `<div class="tk-chips">${this.INKS.map(([c, l]) => `<button type="button" class="tk-ink${i.ink === c ? ' on' : ''}" style="--c:${c}" data-tk="own" data-o="ink" data-v="${c}" aria-label="${l}" aria-pressed="${i.ink === c}"></button>`).join('')}</div>`}
        <div class="tk-chips">${pages > 1 || job.files.length > 1 ? this.ON.map(([v, l]) => `<button type="button" class="chip${(i.where || '') === v ? ' on' : ''}" data-tk="own" data-o="where" data-v="${v}" aria-pressed="${(i.where || '') === v}">${l}</button>`).join('') : ''}<button type="button" class="chip" data-tk="own" data-o="twin">${icon('i-copy')} Copy</button><button type="button" class="chip" data-tk="own" data-o="off">${icon('i-trash')} Remove</button></div>`;
    },
    show(job) { const p = $('#sg-panel'), g = $('#sg-go'); if (p) p.innerHTML = this.panel(job); if (g) { g.disabled = !job.items.length; g.textContent = job.items.length ? this.go(job) : 'Put something on the page first'; } },
    add(job, i, tries = 0) {
      const s = PdfStage.now; if (!s?.canvas) { if (tries < 60 && $('#ps-layer')) setTimeout(() => this.add(job, i, tries + 1), 100); return; } const [cx, cy] = PdfStage.middle(), off = job.items.filter(x => x.page === s.at).length % 5 * 20; i.id = `s${Date.now().toString(36)}${job.items.length}`; i.page = s.at; i.keep = true; i.x = Math.min(s.w - i.w, Math.max(0, i.x ?? cx - i.w / 2)); i.y = Math.min(s.h - i.h, Math.max(0, (i.y ?? cy - i.h / 2) + off));
      job.items.push(i); job.sel = s.on = i.id; PdfStage.paint(); this.show(job);
    },
    text(job, text) { const size = 12, m = PdfMark.measure({ text: text || 'Words', size }); this.add(job, { kind: 'text', text, size, ink: this.INKS[0][0], w: m.w, h: size * 1.25 }); },
    typed(job, el) {
      const i = job.items.find(x => x.id === job.sel); if (!i || el.dataset.own !== 'text') return; i.text = el.value; i.w = Math.min(PdfStage.now.w - i.x, PdfMark.measure({ text: i.text || ' ', size: i.size }).w); PdfStage.paint(); clearTimeout(this.wait);
    },
    async act(job, o, el) {
      const i = job.items.find(x => x.id === job.sel), known = await DocFill.known();
      if (o === 'new' || o === 'first') return this.make(job, o === 'first');
      if (o === 'art') { const a = job.arts.get(el.dataset.id), first = job.kept.find(k => k.id === el.dataset.id)?.first, w = PdfMark.view(job.files[0].doc.getPage(Math.min(job.at, job.files[0].pages - 1))).w * (first ? .1 : .28); return this.add(job, { kind: 'pic', art: el.dataset.id, w, h: w * a.h / a.w }); }
      if (o === 'name') { this.text(job, known('your name') || ''); const b = $('#sg-panel input'); if (b && !b.value) b.focus(); return; }
      if (o === 'date') return this.text(job, PdfDraw.day()); if (o === 'words') { this.text(job, ''); return $('#sg-panel input')?.focus(); }
      if (o === 'tick' || o === 'cross') return this.add(job, { kind: o, ink: this.INKS[0][0], w: 15, h: 15 });
      if (!i) return; if (o === 'ink') i.ink = el.dataset.v;
      if (o === 'where') { i.where = el.dataset.v; i.on = i.where ? (at, n) => this.has(i, at, n) : null; if (i.where === 'last') await PdfStage.go(job.files[0].pages - 1); }
      if (o === 'off') { job.items.splice(job.items.indexOf(i), 1); job.sel = null; }
      if (o === 'twin') { const { id, page, on, where, ...more } = i; return this.add(job, { ...more, x: i.x, y: i.y + i.h + 6 }); }
      PdfStage.now.on = job.sel; PdfStage.paint(); this.show(job);
    },
    has: (i, at, n) => i.where === 'all' ? true : i.where === 'rest' ? at > 0 : i.where === 'last' ? at === n - 1 : at === i.page,
    /** Make one: the drawing sheet opens, and comes back here with it placed. */
    make(job, first) {
      SignFlow.make({ first, after: async (blob, id) => {
        ToolKit.job = job; if (id) await this.saved(job); else { id = `t${Date.now()}`; job.arts.set(id, await this.art(blob)); job.kept.push({ id, name: first ? 'Initials' : 'Signature', first }); }
        this.own(job); const until = Date.now() + 6000, wait = () => { if (PdfStage.now?.canvas && $('#ps-layer')) this.act(job, 'art', { dataset: { id } }); else if (Date.now() < until && $('#ps-layer')) setTimeout(wait, 60); }; PdfStage.now.canvas = null; wait();
      }, back: () => { ToolKit.job = job; this.own(job); } });
    },
    async run(files, v, { say }) {
      const job = ToolKit.job, out = [], L = PdfDraw.L, home = PdfMark.view(files[0].doc.getPage(0)); let n = 0; const items = job.items.filter(i => i.kind !== 'text' || i.text.trim()); if (!items.length) throw new Error('Put your signature on the page first.');
      for (const [k, f] of files.entries()) {
        await say(files.length > 1 ? f.name : 'Signing', k / files.length); const doc = await PdfMark.load(f.bytes), count = doc.getPageCount(), pics = new Map();
        for (const i of items) for (let at = 0; at < count; at++) {
          // In another file the last page stays the last page, however many there are.
          const mine = i.where ? this.has(i, at, count) : at === (k && i.page === files[0].pages - 1 ? count - 1 : Math.min(i.page, count - 1)); if (!mine) continue;
          const page = doc.getPage(at), { w, h } = PdfMark.view(page), was = i.where ? PdfMark.view(files[0].doc.getPage(Math.min(i.page, files[0].pages - 1))) : k ? PdfMark.view(files[0].doc.getPage(i.page)) : { w, h };
          // On a page of another size it keeps its distance from the nearest sides.
          const x = Math.max(0, i.x + i.w / 2 > was.w / 2 ? w - (was.w - i.x) : i.x), y = Math.max(0, i.y + i.h / 2 > was.h / 2 ? h - (was.h - i.y) : i.y); n++;
          if (i.kind === 'pic') { if (!pics.has(i.art)) pics.set(i.art, await doc.embedPng(job.arts.get(i.art).bytes)); PdfDraw.pic(doc, page, pics.get(i.art), { x: x + i.w / 2, y: y + i.h / 2, w: i.w, h: i.h }); }
          else if (i.kind === 'text') await PdfDraw.words(doc, page, i.text.trim(), { x, y: y + i.h / 2, size: i.size, colour: i.ink, align: 0 });
          else { const s = i.w / 10, P = i.kind === 'tick' ? [[1.2, 5.5, 4, 8.4, 9, 1.6]] : [[1.6, 1.6, 8.4, 8.4], [8.4, 1.6, 1.6, 8.4]], rgb = [1, 3, 5].map(c => parseInt(i.ink.slice(c, c + 2), 16) / 255), ops = [L.pushGraphicsState(), L.concatTransformationMatrix(...PdfMark.view(page).m), L.setStrokingRgbColor(...rgb), L.setLineWidth(1.2 * s), L.setLineCap(1), L.setLineJoin(1)]; for (const p of P) { ops.push(L.moveTo(x + p[0] * s, y + p[1] * s)); for (let q = 2; q < p.length; q += 2) ops.push(L.lineTo(x + p[q] * s, y + p[q + 1] * s)); ops.push(L.stroke()); } ops.push(L.popGraphicsState()); page.pushOperators(...ops); }
        }
        out.push(PdfDraw.pdf(await PdfMark.bytes(doc), PdfDraw.name(f, '(signed)')));
      }
      const who = items.find(i => i.kind === 'text' && i.name)?.text; if (who) DocFill.keep([['your name', who]]); return { files: out, note: '' };
    }
  }
});
