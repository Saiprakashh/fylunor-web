/* Fylunor — the quick tools under "Work on documents": join, change the kind,
 * find and change, split, tidy, take things out, one look for many, count.
 *
 * Any kind of file goes in (js/work.js reads it). The sheet itself is
 * js/toolkit.js. Letters, reading aloud, printing and comparing have screens of
 * their own: js/letters.js, js/listen.js, js/printsheet.js, js/comparesheet.js.
 */

Object.assign(Work, {
  /* ================= lists with ticks ================= */
  /** Rows to look through and tick off. Each: { key, html } or { head }. `off` holds the ones left out. */
  ticks(rows, off, more = '') {
    const box = document.createElement('div'); box.className = 'tk-free wk-list';
    box.innerHTML = rows.map(r => r.head !== undefined ? `<p class="wk-head">${esc(r.head)}</p>` : `<button type="button" class="wk-tick${off?.has(r.key) ? '' : ' on'}" role="checkbox" aria-checked="${!off?.has(r.key)}" data-tk="own" data-o="tick" data-key="${esc(r.key)}"><i>${icon('i-check')}</i><span>${r.html}</span></button>`).join('') + (more ? `<p class="tiny">${esc(more)}</p>` : '');
    return box;
  },
  /** A tick is changed where it stands: making the whole list again would lose the place in it. */
  tick(job, b) { const off = job.off ||= new Set(), k = b.dataset.key, on = off.has(k); if (on) off.delete(k); else off.add(k); b.classList.toggle('on', on); b.setAttribute('aria-checked', on); },
  plain(rows) { const box = document.createElement('div'); box.className = 'tk-free wk-list'; box.innerHTML = rows.map(r => r.head !== undefined ? `<p class="wk-head">${esc(r.head)}</p>` : `<p class="wk-row">${r.html}</p>`).join(''); return box; },
  pre(text) { const box = document.createElement('pre'); box.className = 'tk-free wk-pre'; box.textContent = text.slice(0, 1600) + (text.length > 1600 ? '…' : ''); return box; },

  /** Scans and photos among the files have their words read first, if the person wants that. */
  async readable(job, title) {
    const todo = []; for (const f of job.files) if (await this.unread(f)) todo.push(f); if (!todo.length) return true;
    const pick = await Dialog.choose({
      title: todo.length === 1 ? 'This is a picture of words' : `${todo.length} files are pictures of words`,
      message: `${todo.length === 1 ? todo[0].name : todo.slice(0, 3).map(f => f.name).join(', ')}${todo.length > 3 ? ' and more' : ''}. The words can be read out of the picture first. It happens on this device. Letters can be read wrong, so check what matters.`,
      options: [{ value: 'read', label: 'Read the words first', detail: 'Takes a few seconds for each page', icon: 'i-ocr' }, ...(todo.length < job.files.length ? [{ value: 'skip', label: 'Leave them out', detail: 'Go on with the others', icon: 'i-down' }] : [])]
    });
    if (!pick) return false;
    if (pick === 'skip') { job.files = job.files.filter(f => !todo.includes(f)); return true; }
    for (const f of todo) {
      ToolKit.show(`${ToolKit.head(title, f.name)}<p class="tiny" id="tk-say" style="margin-top:var(--s5)" role="status">Getting ready</p><div class="ocr-bar" style="margin-top:var(--s2)"><i id="tk-bar" style="width:6%"></i></div>`); const here = Sheet.still();
      const got = await this.read(f, async (t, p) => { const s = $('#tk-say'), b = $('#tk-bar'); if (s) s.textContent = t; if (b) b.style.width = `${Math.round(6 + p * 94)}%`; await new Promise(r => setTimeout(r)); }); if (!here()) return false;
      if (!got) toast(`No words were found in ${f.name}`);
    }
    return true;
  },

  /** What was changed goes back into the file itself, or comes out as a copy. The version before is kept in its history. */
  WHERE: { id: 'where', type: 'pick', label: 'Save as', options: [['copy', 'New copies'], ['same', 'The files themselves']], hint: v => v.where === 'same' ? 'The version before is kept in each file’s History. Files from this phone come out as copies.' : '' },
  async back(f, out, v) {
    if (v.where !== 'same' || !f.id) return out;
    const { formulas, ...props } = f.rec.props || {}; await Storage.save({ ...f.rec, name: out.rename || f.rec.name, props: { ...props, ...(out.props || {}) } }, out.content ?? out.blob); return null;
  },
  async backed(out, n, note) {
    const made = out.filter(Boolean); if (made.length < n) { await Workspace.reload(); App.refresh(); }
    return { files: made, note };
  }
});

ToolKit.add({
  /* =========================================================
     Join
     ========================================================= */
  'doc-join': {
    title: 'Join documents', sub: 'Any files as one: Word, PDF, spreadsheets, slides, scans and photos.', takes: 'work', many: true, min: 2, sample: 1, go: 'Join them',
    prepare(job) { job.v.name ??= `${ToolKit.base(job.files[0].name)} and ${job.files.length - 1} more`; },
    fields: [
      { id: 'as', type: 'pick', label: 'Make', options: [['doc', 'A document to edit'], ['docx', 'Word'], ['pdf', 'PDF']], hint: v => v.as === 'pdf' ? 'Every file keeps its pages exactly as they are.' : 'The words, tables and pictures of every file become one document. To keep pages exactly as they look, choose PDF.' },
      { type: 'order', label: 'Order' },
      { id: 'gap', type: 'pick', label: 'Between them', options: [['page', 'A new page'], ['line', 'A line'], ['', 'Nothing']], when: v => v.as !== 'pdf' },
      { id: 'head', type: 'switch', label: 'Put each file’s name above it', when: v => v.as !== 'pdf' },
      { id: 'look', type: 'switch', label: 'One look for all', hint: 'Sizes, fonts and colours set by hand are taken off', when: v => v.as !== 'pdf' },
      { id: 'toc', type: 'switch', label: 'A list of contents first' },
      { id: 'num', type: 'switch', label: 'Number the pages', when: v => v.as === 'pdf' },
      { id: 'odd', type: 'switch', label: 'Start each file on a right-hand page', hint: 'For printing on both sides', when: v => v.as === 'pdf' },
      { id: 'name', type: 'text', label: 'Name' }
    ],
    show: job => Work.strip(job.files.map(f => ({ f, name: f.name }))),
    async run(files, v, { say }) {
      const name = Work.safe(v.name) || 'Joined'; if (v.as === 'pdf') return this.pages(files, v, name, say);
      const html = [], base = files[0].page || null; let toc = false; const side = p => p?.orient === 'landscape';
      for (const [i, f] of files.entries()) {
        await say(f.name, i / files.length); const d = FileTools.dom(await Work.html(f));
        for (const el of d.querySelectorAll('[data-id],[data-to],[data-c]')) for (const k of ['data-id', 'data-to', 'data-c']) if (i && el.getAttribute(k)) el.setAttribute(k, `${el.getAttribute(k)}j${i}`);
        for (const t of d.querySelectorAll('ol.toc:not(.refs,.figs)')) { if (toc || v.toc) t.remove(); toc = true; }
        if (v.look) DocWorkTools.plainly([...d.querySelectorAll('h1,h2,h3,p,li,blockquote')]);
        if (v.head) d.body.insertAdjacentHTML('afterbegin', `<h1>${esc(ToolKit.base(f.name))}</h1>`);
        // A file on its side keeps its side, on pages of its own.
        html.push(v.gap === 'page' && side(f.page) !== side(base) ? { turn: true, h: d.body.innerHTML } : { h: d.body.innerHTML });
      }
      const gap = { page: '<hr class="pb">', line: '<hr>', '': '' }[v.gap]; let all = v.toc ? `<h1 class="title">Contents</h1><ol class="toc"></ol><hr class="pb">` : '';
      html.forEach((x, i) => { const was = html[i - 1]; if (i && !x.turn && !was.turn) all += gap; all += x.turn ? `<hr class="turn">${x.h}<hr class="back">` : x.h; });
      all = DocHtml.clean(all); if (v.toc) { await say('Making the contents', .95); const d = FileTools.dom(all); if (!DocHtml.heads(d.body).some(h => !h.matches('.title'))) throw new Error('There are no headings to list. Switch on “Put each file’s name above it”.'); all = await Work.contents(all, base); }
      const out = FileTools.doc(name, all, base); return [v.as === 'docx' ? await DocOut.file('docx', { name, html: all, page: base }) : out];
    },
    /** Pages are copied as they are, whatever they were made with. */
    async pages(files, v, name, say) {
      const L = PdfDraw.L, out = await L.PDFDocument.create(), at = []; out.setTitle(name);
      for (const [i, f] of files.entries()) {
        await say(f.name, i / files.length * .9); const src = await PdfDraw.flat({ bytes: new Uint8Array(await Work.pdf(f)).slice() });
        if (v.odd && out.getPageCount() % 2) { const p = out.getPage(out.getPageCount() - 1); out.addPage([p.getWidth(), p.getHeight()]); }
        at.push({ t: ToolKit.base(f.name), at: out.getPageCount(), lvl: 0 }); for (const p of await out.copyPages(src, src.getPageIndices())) out.addPage(p);
      }
      if (v.toc) {
        const list = more => `<h1 class="title">Contents</h1><table class="plain"><colgroup><col style="width:86%"><col style="width:14%"></colgroup><tbody>${at.map(x => `<tr><td>${esc(x.t)}</td><td style="text-align:right">${x.at + 1 + more}</td></tr>`).join('')}</tbody></table>`, spec = { numbers: false };
        let n = await DocPdf.count(list(1), spec); if (v.odd && n % 2) n++;
        const front = await L.PDFDocument.load(await DocPdf.build(list(n), spec, name)), pages = await out.copyPages(front, front.getPageIndices()); pages.forEach((p, i) => out.insertPage(i, p)); if (pages.length < n) out.insertPage(pages.length, PdfDraw.A4); for (const x of at) x.at += n;
      }
      PdfDraw.setOutline(out, at); let bytes = await out.save(); if (v.num) bytes = await PdfMark.number(new Uint8Array(bytes), { look: 'of' });
      return { files: [PdfDraw.pdf(bytes, `${name}.pdf`)], note: `${Work.many(out.getPageCount(), 'page')}. Each file has a bookmark.` };
    }
  },

  /* =========================================================
     Change the kind
     ========================================================= */
  'doc-saveas': {
    title: 'Change file kind', sub: 'Any file as Word, PDF, Excel, pictures, an e-book and more. Many at once.', takes: 'work', many: true, sample: 1, go: 'Change them',
    TO: [['docx', 'Word'], ['pdf', 'PDF'], ['xlsx', 'Excel'], ['pptx', 'PowerPoint'], ['jpg', 'JPG'], ['png', 'PNG'], ['txt', 'Plain text'], ['odt', 'ODT'], ['rtf', 'Rich Text'], ['epub', 'E-book'], ['html', 'Web page'], ['md', 'Markdown'], ['csv', 'CSV'], ['json', 'JSON']],
    /** What every one of the chosen files can become, and none already is. */
    can(files) {
      const all = files.map(f => new Set(f.kind === 'sheet' ? ['docx', 'pdf', 'xlsx', 'jpg', 'png', 'txt', 'odt', 'rtf', 'html', 'md', 'csv', 'json'] : ['docx', 'pdf', 'pptx', 'jpg', 'png', 'txt', 'odt', 'rtf', 'epub', 'html', 'md', ...(/^(image|text)$/.test(f.kind) ? [] : ['xlsx', 'csv'])]));
      return this.TO.filter(([k]) => all.every(s => s.has(k)) && !(k === 'pdf' && files.every(Work.paged)) && !(k === 'txt' && files.every(f => f.kind === 'text')));
    },
    fields: job => [
      { id: 'to', type: 'pick', label: 'Make it', options: job.def.can(job.files), hint: v => ({ docx: 'Keeps everything a document has. Pages of a PDF come in as words, tables and pictures you can edit.', pdf: 'Looks the same on every phone and computer.', xlsx: 'The tables in the file, each on its own tab.', csv: 'The tables in the file. Values only.', pptx: v.slides === 'words' ? 'Each heading begins a slide, with what is under it as points you can edit.' : 'Every page becomes a slide, as a picture. Its words go into the notes.', epub: 'For reading apps. Each main heading is a chapter.', json: 'The first row gives the names. One file for each tab.', txt: 'Only the words.' }[v.to] || '') },
      { id: 'slides', type: 'pick', label: 'Slides', value: 'pages', options: [['pages', 'As the pages look'], ['words', 'Points to edit']], when: v => v.to === 'pptx' && job.files.some(f => /^(doc|text)$/.test(f.kind)) },
      { id: 'dpi', type: 'pick', label: 'Sharpness', value: 150, options: [[100, 'Small file'], [150, 'Good'], [220, 'Sharp'], [300, 'For printing']], when: v => /^(jpg|png)$/.test(v.to) },
      { id: 'long', type: 'switch', label: 'All pages in one long picture', when: v => /^(jpg|png)$/.test(v.to) },
      ...PdfDraw.WHICH.map(f => ({ ...f, when: v => /^(jpg|png|pdf)$/.test(v.to) && (!f.when || f.when(v)) })),
      { id: 'lock', type: 'text', label: 'Password', placeholder: 'None', hint: 'Nobody can open the PDF without it. If it is forgotten, not even Fylunor can open it.', when: v => v.to === 'pdf' }
    ],
    changed(job) { const list = this.can(job.files); if (!list.some(([k]) => k === job.v.to)) job.v.to = list[0][0]; },
    async show(job) {
      const { v, files } = job, f = files[0];
      if (v.to === 'pptx' && v.slides === 'words' && /^(doc|text)$/.test(f.kind)) { const g = await this.one(f, { ...v, few: 8 }, async () => {}); return Work.strip([{ f: await Work.open(new File([g.blob], g.name)), name: f.name }]); }
      if (!/^(txt|md|csv|json)$/.test(v.to)) return Work.strip(files.map(f => ({ f, name: f.name })));
      const [one] = [await this.one(f, v, async () => {})].flat(); return one ? Work.pre((await one.blob.text()).replace(/^\uFEFF/, '')) : 'There is nothing in it.';
    },
    async run(files, v, { say }) {
      const out = [], used = new Set(), left = [];
      for (const [i, f] of files.entries()) { await say(f.name, i / files.length); const got = [await this.one(f, v, say)].flat().filter(Boolean); if (!got.length) left.push(f.name); for (const x of got) { const m = /^(.*?)(\.\w+)?$/.exec(x.name); x.name = `${Work.unique(m[1], used)}${m[2] || ''}`; out.push(x); } }
      return { files: out, note: left.length ? `Nothing to take from ${left.slice(0, 3).join(', ')}${left.length > 3 ? ` and ${left.length - 3} more` : ''}: ${/^(xlsx|csv)$/.test(v.to) ? 'there are no tables in it' : 'it is empty'}.` : files.length === 1 && out.length === 1 ? `${humanSize(files[0].blob.size)} before.` : '' };
    },
    async one(f, v, say) {
      const { to } = v, base = ToolKit.base(f.name), sheet = f.kind === 'sheet';
      if (sheet && /^(xlsx|csv|json|html)$/.test(to)) return ToolKit.T['sheet-saveas'].run([f], { to }, { say }).then(r => Array.isArray(r) ? r : r.files);
      if (/^(xlsx|csv)$/.test(to)) {
        const book = Work.tables(await Work.html(f)); if (!book) return [];
        const raw = SheetBook.save(book); return ToolKit.T['sheet-saveas'].run([{ name: f.name, raw, book: SheetBook.open(raw) }], { to }, { say }).then(r => Array.isArray(r) ? r : r.files);
      }
      if (to === 'txt') { const t = sheet ? DocHtml.text(await Work.html(f)) : await Work.text(f); return t.trim() ? { name: `${base}.txt`, kind: 'text', blob: new Blob([t], { type: 'text/plain' }) } : []; }
      if (to === 'pdf') {
        let bytes = new Uint8Array(await Work.pdf(f)).slice(); const n = await PdfOps.pageCount(bytes), list = PdfDraw.which(v, n);
        if (!list.length) return []; if (list.length < n || v.which === 'some') bytes = new Uint8Array(await PdfMark.pick(bytes, list));
        return { name: `${base}.pdf`, kind: 'pdf', blob: v.lock ? await PdfSec.protect(bytes, v.lock) : new Blob([bytes], { type: 'application/pdf' }) };
      }
      if (to === 'jpg' || to === 'png') {
        const type = to === 'jpg' ? 'jpeg' : 'png';
        if (f.kind === 'image') { const im = await ToolKit.decode(f.blob), k = FileTools.room(im.width, im.height), c = Pic.canvas(im.width * k, im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); im.close?.(); return FileTools.picture(c, type, base); }
        const pdf = await PdfView.open(new Uint8Array(await Work.pdf(f)).slice()), out = [], pics = [];
        try {
          const list = PdfDraw.which(v, pdf.numPages);
          for (const [i, p] of list.entries()) { await say(`${f.name}, page ${p + 1}`, i / list.length); const { canvas } = await PdfView.renderPage(pdf, p + 1, { dpi: +v.dpi }); if (v.long && list.length > 1) pics.push(canvas); else out.push(await FileTools.picture(canvas, type, list.length > 1 ? `${base} ${String(p + 1).padStart(String(pdf.numPages).length, '0')}` : base)); }
        } finally { PdfView.close(pdf); }
        if (pics.length) { const w = Math.max(...pics.map(c => c.width)), h = pics.reduce((n, c) => n + c.height, 0), k = FileTools.room(w, h), c = Pic.canvas(w * k, h * k), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); let y = 0; for (const p of pics) { g.drawImage(p, (w - p.width) / 2 * k, y, p.width * k, p.height * k); y += p.height * k; } out.push(await FileTools.picture(c, type, base)); }
        return out;
      }
      if (to === 'pptx') {
        if (f.kind === 'deck') { const p = await PptxOut.open(f.blob); try { return { name: `${base}.pptx`, kind: 'deck', blob: await p.save() }; } finally { p.close(); } }
        if (v.slides === 'words' && /^(doc|text)$/.test(f.kind)) {
          const p = PptxNew.make(), list = DeckMore.outline(await Work.html(f)).slice(0, v.few || 200), kit = Object.assign(EDITORS.deck(), DeckMore, { p }); if (!list.length) throw new Error(`There are no words in ${f.name}.`);
          try {
            if (!/title|section/.test(list[0].layout)) list.unshift({ layout: 'title', title: base });
            for (const [i, s] of list.entries()) { if (!(i % 10)) await say(`Slide ${i + 1} of ${list.length}`, i / list.length); if (s.layout !== 'pic') PptxNew.slide(p, s); else await kit.photo(p.slides.length, [{ blob: await (await fetch(s.pic)).blob(), name: s.title }], Boolean(s.title)); }
            return { name: `${base}.pptx`, kind: 'deck', blob: await p.save() };
          } finally { p.close(); }
        }
        const bytes = new Uint8Array(await Work.pdf(f)).slice(); return ToolKit.T['pdf-to-slides'].run([{ name: f.name, bytes, pages: await PdfOps.pageCount(bytes) }], { way: 'pic', notes: true, dpi: 150 }, { say });
      }
      const html = await Work.html(f), wide = sheet && f.book.sheets.some(s => SheetCalc.size(s)[0] > 7); return DocOut.file(to, { name: f.name, html, page: f.page || (wide ? { orient: 'landscape', margin: 'narrow' } : null) });
    }
  },

  /* =========================================================
     Find and change
     ========================================================= */
  'doc-replace': {
    title: 'Find and change', sub: 'Change words in many documents, spreadsheets, slides and text files at once.', takes: 'work', many: true, sample: 1, go: 'Change them',
    of: f => /^(doc|sheet|deck|text)$/.test(f.kind) && Work.can(f), wants: 'For a PDF, use “PDF to Word” first.',
    prepare(job) { job.pairs ||= [{ find: '', to: '' }]; job.off ||= new Set(); },
    fields: job => [
      { id: 'what', type: 'pick', label: 'Look for', options: [['words', 'Words'], ['phones', 'Phone numbers'], ['emails', 'Email addresses'], ['dates', 'Dates'], ['amounts', 'Amounts of money'], ['links', 'Web links'], ['spaces', 'Double spaces']] },
      { type: 'html', when: v => v.what === 'words', html: job => `<div class="tk-row">${job.pairs.map((p, i) => `<div class="wk-pair"><input class="tk-text" data-own="find" data-i="${i}" value="${esc(p.find)}" placeholder="Find" aria-label="Find" autocomplete="off"><span aria-hidden="true">${icon('i-chev')}</span><input class="tk-text" data-own="to" data-i="${i}" value="${esc(p.to)}" placeholder="Change to" aria-label="Change to" autocomplete="off">${job.pairs.length > 1 ? `<button data-tk="own" data-o="less" data-i="${i}" aria-label="Take this line out">${icon('i-close')}</button>` : ''}</div>`).join('')}<div class="tk-chips"><button class="chip" data-tk="own" data-o="add">${icon('i-plus')} One more</button><button class="chip" data-tk="own" data-o="list">${icon('i-sheet')} From a list</button></div></div>` },
      { id: 'put', type: 'text', label: 'Change them to', placeholder: 'Leave it empty to take them out', when: v => !/^(words|spaces)$/.test(v.what) },
      { id: 'whole', type: 'switch', label: 'Whole words only', value: true, when: v => v.what === 'words' },
      { id: 'case', type: 'switch', label: 'Capital letters must match', when: v => v.what === 'words' },
      { id: 'caps', type: 'switch', label: 'Keep capitals as they were', hint: 'OLD becomes NEW, Old becomes New', value: true, when: v => v.what === 'words' && !v.case },
      { id: 'wild', type: 'switch', label: '* stands for any letters', hint: 'invoice* finds invoice, invoices and invoiced', when: v => v.what === 'words' },
      { id: 'mark', type: 'switch', label: 'Highlight what was changed', when: () => job.files.some(f => f.kind === 'doc') },
      { id: 'names', type: 'switch', label: 'Change it in the file names too', when: v => v.what === 'words' },
      ...(job.files.some(f => f.id) ? [Work.WHERE] : [])
    ],
    changed(job) { job.off.clear(); },
    typed(job, el) { job.pairs[+el.dataset.i][el.dataset.own] = el.value; job.off.clear(); },
    async act(job, o, b) {
      if (o === 'tick') return Work.tick(job, b);
      if (o === 'add') { job.pairs.push({ find: '', to: '' }); ToolKit.redraw(); return $$('#tk [data-own="find"]').at(-1)?.focus(); }
      if (o === 'less') { job.pairs.splice(+b.dataset.i, 1); job.off.clear(); ToolKit.redraw(); return ToolKit.look(60); }
      if (o === 'every') { job.off.clear(); return ToolKit.look(0); }
      const list = await DocFill.list(); if (list && ToolKit.job === job) { if (list.cols.length < 2) toast('The list needs two columns: what to find, and what to change it to'); else { const got = [list.cols, ...list.rows].filter((r, i) => r[0] && (i || !/^(find|old|from|search|column a)/i.test(r[0]))).slice(0, 200).map(r => ({ find: r[0], to: r[1] || '' })); job.pairs = [...job.pairs.filter(p => p.find), ...got]; job.off.clear(); } }
      if (ToolKit.job === job) return ToolKit.setUp();
    },
    /** One search for all the lines together, so a word just put in is not changed again by the next line. */
    pattern(v, pairs) {
      if (v.what !== 'words') { const put = v.what === 'spaces' ? ' ' : v.put || ''; return { re: Work.shape(v.what), put: () => put }; }
      const list = pairs.filter(p => p.find.trim()).sort((a, b) => b.find.length - a.find.length); if (!list.length) return null;
      const L = '[\\p{L}\\p{M}\\p{N}_]', one = s => { const q = s.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'); return v.wild ? q.replace(/\\\*/g, `${L}*`) : q; };
      const caps = (was, to) => { if (v.case || !v.caps || !to) return to; const w = was.replace(/[^\p{L}]/gu, ''); return w.length > 1 && w === w.toUpperCase() && w !== w.toLowerCase() ? to.toUpperCase() : /^\p{Lu}/u.test(was) && /^\p{Ll}/u.test(to) ? to[0].toUpperCase() + to.slice(1) : to; };
      const body = list.map(p => `(${one(p.find)})`).join('|'); return { re: new RegExp(v.whole ? `(?<!${L})(?:${body})(?!${L})` : body, `gu${v.case ? '' : 'i'}`), put: m => caps(m[0], list[m.slice(1).findIndex(x => x !== undefined)].to) };
    },
    /** Goes through one file. `put(match, words around it)` gives the new words, or null to leave that one. */
    async walk(f, re, put, mark) {
      const text = s => { let n = 0; const out = s.replace(re, (...a) => { const at = a.findIndex((x, i) => i && typeof x === 'number'), m = a.slice(0, at); m.index = a[at]; const p = put(m, s); if (p === null) return a[0]; n++; return p; }); return [out, n]; };
      if (f.kind === 'text') { const [t, n] = text(f.raw); return { n, make: async name => ({ name, kind: 'text', blob: new Blob([TextFile.write(t, f.id ? TextFile.read(await f.blob.arrayBuffer()) : {})], { type: 'text/plain' }) }) }; }
      if (f.kind === 'sheet') {
        let n = 0; const sheets = f.book.sheets.map(s => { const cells = { ...s.cells }; for (const [k, c] of Object.entries(cells)) if (c && c[0] !== '=') { const [t, i] = text(String(c)); if (i) { cells[k] = t; n += i; } } return { ...s, cells }; });
        return { n, make: async name => FileTools.sheet(name, { ...f.book, sheets }) };
      }
      if (f.kind === 'deck') {
        const p = await PptxOut.open(f.blob); let n = 0;
        for (const slide of p.slides) {
          const hits = []; for (const q of PtDeep(p.xml(slide), 'p')) { if (q.namespaceURI !== PtNS.a) continue; const s = PtKids(q, 'r', 'br', 'fld').map(r => r.localName === 'br' ? '\n' : PtKid(r, 't')?.textContent ?? '').join(''); for (const m of s.matchAll(re)) { if (!m[0]) continue; const to = put(m, s); if (to !== null) hits.push([{ slide, p: q, at: m.index, n: m[0].length }, to]); } }
          for (const [h, to] of hits.reverse()) p.replace([h], to); n += hits.length;
        }
        return { n, make: async name => { try { return { name: `${name}.pptx`, kind: 'deck', blob: await p.save() }; } finally { p.close(); } }, drop: () => p.close() };
      }
      const d = FileTools.dom(f._html ||= DocHtml.clean(f.raw)); let n = FileTools.swap(d.body, re, put, mark), page = f.page;
      // The words at the top and foot of every page, on the letterhead and across the page belong to the document too.
      const deep = o => { let on = false; const c = Array.isArray(o) ? [...o] : { ...o }; for (const [k, x] of Object.entries(c)) { if (/logo|colou?r|look|align|font|size|orient|kind|margin|^num/i.test(k)) continue; if (typeof x === 'string' && x && !x.startsWith('data:')) { const [t, i] = text(x); if (i) { c[k] = t; n += i; on = true; } } else if (x && typeof x === 'object') { const y = deep(x); if (y !== x) { c[k] = y; on = true; } } } return on ? c : o; };
      if (page) page = deep(page); return { n, make: async name => FileTools.doc(name, DocHtml.clean(d.body.innerHTML), page) };
    },
    async show(job) {
      const p = this.pattern(job.v, job.pairs); if (!p) return 'Type what to find, and every place it is found is listed here.';
      const rows = []; let all = 0, files = 0; const MOST = 150, cut = (s, end) => end ? s.slice(0, 34).replace(/\s+/g, ' ') : s.slice(-26).replace(/\s+/g, ' ');
      for (const [i, f] of job.files.entries()) {
        let n = 0; const got = await this.walk(f, p.re, (m, s) => { const key = `${i}:${n++}`, to = p.put(m); if (rows.length < MOST) { if (n === 1) rows.push({ head: f.name }); rows.push({ key, html: `${m.index > 26 ? '…' : ''}${esc(cut(s.slice(0, m.index)))}<del>${esc(m[0])}</del>${to ? `<ins>${esc(to)}</ins>` : ''}${esc(cut(s.slice(m.index + m[0].length), true))}` }); } return null; });
        got.drop?.(); all += n; if (n) files++;
      }
      if (!all) return `Not found in ${job.files.length === 1 ? 'this file' : 'these files'}.`;
      return Work.ticks([{ head: `${Work.many(all, 'place')} in ${files} of ${Work.many(job.files.length, 'file')}` }, ...rows], job.off, all > MOST ? `The first ${MOST} are listed. The rest are changed too.` : '');
    },
    async run(files, v, { say }) {
      const job = ToolKit.job, p = this.pattern(v, job.pairs); if (!p) throw new Error('Type the words to look for first.'); const out = []; let n = 0, touched = 0;
      for (const [i, f] of files.entries()) {
        await say(f.name, i / files.length); let k = 0; const got = await this.walk(f, p.re, m => job.off.has(`${i}:${k++}`) ? null : p.put(m), v.mark), base = ToolKit.base(f.name), named = v.names && v.what === 'words' ? Work.safe(base.replace(p.re, (...a) => { const at = a.findIndex((x, i) => i && typeof x === 'number'); return p.put(a.slice(0, at)); })) || base : base;
        if (!got.n && named === base) { got.drop?.(); continue; } n += got.n; touched++;
        const x = await got.make(named !== base || v.where === 'same' ? named : `${base} changed`); if (f.kind === 'text') x.name = `${x.name}.${/\.(\w+)$/.exec(f.name)?.[1] || 'txt'}`; if (named !== base) x.rename = f.name.replace(base, () => named); out.push(await Work.back(f, x, v));
      }
      return Work.backed(out, touched, touched ? `Changed ${Work.many(n, 'place')} in ${touched} of ${Work.many(files.length, 'file')}.${v.where === 'same' ? ' The versions before are in History.' : ''}` : 'Nothing was found to change.');
    }
  },

  /* =========================================================
     Split
     ========================================================= */
  'doc-split': {
    title: 'Split a document', sub: 'One long document or spreadsheet as several files.', takes: 'work', sample: 1, go: 'Split it',
    of: f => /^(doc|text|sheet)$/.test(f.kind) && Work.can(f), wants: 'For a PDF, use “Split”.',
    async prepare(job) {
      const [f] = job.files; job.off ||= new Set(); job.by = [];
      if (f.kind === 'sheet') { if (f.book.sheets.length > 1) job.by.push(['tab', 'Each tab']); job.rows = FileTools.values(f.book, f.book.at || 0); job.cols = (job.rows.find(r => r.some(x => x !== '')) || []).map((h, i) => [i, String(h).trim() || `Column ${colName(i)}`]).slice(0, 40); job.by.push(['col', 'Each different value'], ['rows', 'Every so many rows']); return; }
      const d = FileTools.dom(await Work.html(f)); for (const [k, l] of [['h1:not(.title)', 'Main headings'], ['h2', 'Smaller headings'], ['h3', 'Smallest headings'], ['hr.pb', 'Page breaks']]) if (d.querySelector(`body > ${k}`)) job.by.push([k, l]); job.by.push(['words', 'Every so many words'], ['line', 'Lines that begin with']);
    },
    fields: job => [
      { id: 'by', type: 'pick', label: 'Start a new file at', options: job.by },
      ...(job.cols ? [{ id: 'col', type: 'pick', label: 'Column', options: job.cols, when: v => v.by === 'col' }, { id: 'n', type: 'number', label: 'Rows in each', min: 1, max: 100000, value: 100, when: v => v.by === 'rows' }] : [{ id: 'n', type: 'number', label: 'Words in each', hint: 'Always cut between paragraphs', min: 20, max: 200000, value: 1000, when: v => v.by === 'words' }, { id: 'say', type: 'text', label: 'Lines that begin with', placeholder: 'Chapter', when: v => v.by === 'line' }]),
      { id: 'no', type: 'switch', label: 'Number the names', hint: '01 Introduction, 02 Prices', value: true },
      { id: 'to', type: 'pick', label: 'Save as', options: job.cols ? [['sheet', 'Spreadsheets'], ['xlsx', 'Excel'], ['csv', 'CSV'], ['pdf', 'PDF']] : [['doc', 'Documents'], ['docx', 'Word'], ['pdf', 'PDF'], ['txt', 'Plain text']] }
    ],
    changed(job, k) { if (k !== 'to' && k !== 'no') job.off.clear(); },
    async parts(f, v, job) {
      if (f.kind === 'sheet') return this.tabs(f, v, job);
      const d = FileTools.dom(await Work.html(f)), out = [], words = n => Work.words(n.textContent).length; let cur = null; const start = name => out.push(cur = { name: Work.safe(name, 60), els: [], n: 0 });
      for (const t of d.querySelectorAll('ol.toc')) t.remove(); const say = String(v.say || '').trim().toLowerCase(); if (v.by === 'line' && !say) return [];
      for (const n of [...d.body.children]) {
        const cut = v.by === 'words' ? !cur || (cur.n >= v.n && !/^H[1-3]$/.test(cur.els.at(-1)?.tagName || '')) : v.by === 'line' ? /^(P|H[1-3])$/.test(n.tagName) && n.textContent.trim().toLowerCase().startsWith(say) : n.matches(v.by);
        if (cut || !cur) { start(cut && v.by !== 'words' && v.by !== 'hr.pb' ? n.textContent.trim() || 'Part' : ''); if (cut && n.matches('hr.pb')) continue; }
        cur.els.push(n); cur.n += words(n);
      }
      const seem = p => { while (p.els[0]?.matches('hr.pb')) p.els.shift(); while (p.els.at(-1)?.matches('hr.pb') || (p.els.length && DocTrack.bare(p.els.at(-1)))) p.els.pop(); return p.els.length; };
      return out.filter(seem).map((p, i) => ({ name: p.name || Work.safe((p.els.find(n => n.tagName !== 'TABLE' && n.textContent.trim()) || p.els.find(n => n.textContent.trim()))?.textContent.trim().split(/\s+/).slice(0, 7).join(' ') || '', 60) || `Part ${i + 1}`, say: Work.many(p.n, 'word'), html: p.els.map(n => n.outerHTML).join('') }));
    },
    tabs(f, v, job) {
      const { sheets } = f.book; if (v.by === 'tab') return sheets.filter(s => Object.keys(s.cells).length).map(s => ({ name: Work.safe(s.name), say: Work.many(SheetCalc.size(s)[1], 'row'), book: { sheets: [Object.fromEntries(Object.entries(s).filter(([k]) => k !== 'cells').concat([['cells', this.still(f, sheets.indexOf(s))]]))], at: 0 } }));
      const at = f.book.at || 0, s = sheets[at], top = job.rows.findIndex(r => r.some(x => x !== '')); if (top < 0) return []; const body = job.rows.map((r, y) => [r, y]).slice(top + 1).filter(([r]) => r.some(x => x !== '')), by = new Map(), still = this.still(f, at);
      body.forEach(([r, y], i) => { const k = v.by === 'col' ? String(r[+v.col] ?? '').trim() || 'Empty' : `Rows ${Math.floor(i / v.n) * v.n + 1} to ${Math.min(body.length, (Math.floor(i / v.n) + 1) * v.n)}`; if (!by.has(k)) by.set(k, []); by.get(k).push(y); });
      const w = SheetCalc.size(s)[0]; return [...by].map(([name, rows]) => { const n = SheetBook.blank(FileTools.sheetName(name, new Set())); n.width = { ...s.width }; n.frozen = [1, 0]; [top, ...rows].forEach((y, r) => { for (let c = 0; c < w; c++) { const a = refOf(c, y), z = refOf(c, r); if (still[a] !== undefined) n.cells[z] = still[a]; if (s.style[a]) n.style[z] = s.style[a]; } }); return { name: Work.safe(name, 60), say: Work.many(rows.length, 'row'), book: { sheets: [n], at: 0 } }; });
    },
    /** A tab with what its sums came to, because the cells they add up may go to another file. */
    still(f, i) { const s = f.book.sheets[i], out = { ...s.cells }; for (const [k, c] of Object.entries(out)) if (c?.[0] === '=') { const [, L, N] = /^([A-Z]+)(\d+)$/.exec(k), was = SheetCalc.book; SheetCalc.use(f.book); try { const x = SheetCalc.value(k, i); out[k] = typeof x === 'number' ? String(x) : String(SheetCalc.show(`${L}${N}`, i)); } finally { if (was) SheetCalc.use(was); } } return out; },
    async show(job) {
      const parts = await this.parts(job.files[0], job.v, job); if (!parts.length) return job.v.by === 'line' ? 'Type how those lines begin.' : 'There is nothing to split here.';
      return Work.ticks([{ head: Work.many(parts.length, 'file') }, ...parts.slice(0, 300).map((p, i) => ({ key: String(i), html: `${esc(p.name)} <small>${esc(p.say)}</small>` }))], job.off);
    },
    async run([f], v, { say }) {
      const job = ToolKit.job, parts = (await this.parts(f, v, job)).map((p, i) => ({ ...p, i })), list = parts.filter(p => !job.off.has(String(p.i))), out = [], used = new Set(); if (parts.length > 500) throw new Error(`That would make ${parts.length} files. 500 is the most.`); if (!list.length) throw new Error(parts.length ? 'Every part is ticked off.' : 'There is nothing to split here.');
      for (const [k, p] of list.entries()) {
        await say(p.name, k / list.length); const name = Work.unique(`${v.no ? `${String(p.i + 1).padStart(Math.max(2, String(parts.length).length), '0')} ` : ''}${p.name}`, used);
        if (p.book) { if (v.to === 'sheet') out.push(FileTools.sheet(name, p.book)); else { const r = await SheetOut.make(v.to, name, SheetBook.save(p.book)); out.push({ name: r.name, blob: r.blob, kind: v.to === 'pdf' ? 'pdf' : null }); } }
        else { const html = DocHtml.clean(p.html); out.push(v.to === 'doc' ? FileTools.doc(name, html, f.page) : await DocOut.file(v.to, { name, html, page: f.page })); }
      }
      return out;
    }
  },

  /* =========================================================
     Tidy up
     ========================================================= */
  'doc-tidy': {
    title: 'Tidy up documents', sub: 'Extra spaces, empty lines, broken lines and odd fonts, cleaned in many documents at once.', takes: 'work', many: true, sample: 0, go: 'Tidy them up', slow: 'Looking through them…',
    of: f => f.kind === 'doc' && Work.can(f), wants: 'Choose a Word file or a document.',
    ed(f) { const d = FileTools.dom(f._html); return { el: d.body, page: {}, away: l => l.forEach(n => n.remove()), plainly: DocWorkTools.plainly }; },
    async prepare(job) { job.n = {}; for (const f of job.files) { await Work.html(f); const ed = this.ed(f); for (const [id] of DocCheck.CHORES) job.n[id] = (job.n[id] || 0) + DocCheck.chore(ed, id, false); } },
    fields: job => [
      ...DocCheck.CHORES.filter(([id]) => job.n[id]).map(([id, label, hint, on]) => ({ id, type: 'switch', label, hint: `${hint ? `${hint}. ` : ''}${Work.many(job.n[id], 'place')}`, value: on })),
      ...(Object.values(job.n).some(Boolean) ? (job.files.some(f => f.id) ? [Work.WHERE] : []) : [{ type: 'note', label: 'There is nothing to tidy up. They are clean already.' }])
    ],
    async run(files, v, { say }) {
      const out = []; let n = 0, touched = 0;
      for (const [i, f] of files.entries()) { await say(f.name, i / files.length); const ed = this.ed(f); let k = 0; for (const [id] of DocCheck.CHORES) if (v[id]) k += DocCheck.chore(ed, id, true) || 0; if (!k) continue; n += k; touched++; out.push(await Work.back(f, FileTools.doc(v.where === 'same' && f.id ? f.name : `${ToolKit.base(f.name)} tidy`, DocHtml.clean(ed.el.innerHTML) || '<p><br></p>', f.page), v)); }
      return Work.backed(out, touched, touched ? `Tidied ${Work.many(n, 'place')} in ${Work.many(touched, 'document')}.` : 'There was nothing to tidy up.');
    }
  },

  /* =========================================================
     Take things out
     ========================================================= */
  'doc-take': {
    title: 'Take things out', sub: 'The pictures, tables, links, phone numbers or dates in your files, on their own.', takes: 'work', many: true, sample: 1, go: 'Take them out', slow: 'Looking through them…',
    KINDS: [['pics', 'Pictures'], ['tables', 'Tables'], ['heads', 'Headings'], ['links', 'Web links'], ['people', 'Phones and emails'], ['dates', 'Dates'], ['amounts', 'Amounts'], ['marked', 'Highlighted words'], ['notes', 'Notes and comments']],
    async prepare(job) {
      if (job.got && job.got.of === job.files.length) return true; if (await Work.readable(job, 'Take things out') === false) return false; ToolKit.wait(this.title, this.slow); job.off ||= new Set();
      const got = Object.fromEntries(this.KINDS.map(([k]) => [k, []])); got.of = job.files.length;
      for (const f of job.files) {
        const from = ToolKit.base(f.name); let html = await Work.html(f); if (f.kind === 'deck') html = (await DocFromPdf.read(new Uint8Array(await Work.pdf(f)).slice())).content || html;
        const d = FileTools.dom(html), text = f.kind === 'deck' ? DocHtml.text(html) : await Work.text(f) || DocHtml.text(html), add = (k, list) => { const seen = new Set(); for (const x of list) { const s = String(x.t).replace(/\s+/g, ' ').trim(); if (s && !seen.has(s)) { seen.add(s); got[k].push({ from, ...x, t: s }); } } }, find = k => [...text.matchAll(Work.shape(k))].map(m => ({ t: m[0] }));
        let n = 0; for (const im of d.querySelectorAll('img[src^="data:"]')) { const p = DocOut.picture(im.getAttribute('src')); if (p && p.blob.size > 300) got.pics.push({ from, t: `${from} picture ${++n}.${p.ext}`, blob: p.blob }); }
        d.querySelectorAll('table:not(.bx,.free)').forEach((t, i) => { if (t.rows.length > 1 && t.textContent.trim()) got.tables.push({ from, t: `${from}, table ${i + 1}`, say: `${t.rows.length} rows`, el: t }); });
        add('heads', DocHtml.heads(d.body).map(h => ({ t: DocHtml.headText(h), lv: +h.tagName[1] }))); add('links', [...[...d.querySelectorAll('a[href]')].map(a => ({ t: a.getAttribute('href'), say: a.textContent.trim() })).filter(x => /^https?:/i.test(x.t)), ...find('links')]);
        add('people', [...find('phones').map(x => ({ ...x, say: 'Phone' })), ...find('emails').map(x => ({ ...x, say: 'Email' }))]); add('dates', find('dates')); add('amounts', find('amounts'));
        add('marked', [...d.querySelectorAll('span')].filter(s => s.style.backgroundColor && !s.closest('table')).map(s => ({ t: s.textContent }))); add('notes', [...d.querySelectorAll('.cm[data-note],.fn[data-note]')].map(s => ({ t: s.getAttribute('data-note'), say: s.matches('.cm') ? s.textContent.trim() : 'Footnote' })));
      }
      job.got = got; return true;
    },
    fields(job) { const have = this.KINDS.filter(([k]) => job.got[k].length); return have.length ? [{ id: 'what', type: 'pick', label: 'Take out', options: have.map(([k, l]) => [k, `${l} (${job.got[k].length})`]) }, { id: 'as', type: 'pick', label: 'Save as', options: [['sheet', 'A spreadsheet'], ['doc', 'A document'], ['txt', 'Plain text']], when: v => v.what !== 'pics' }] : [{ type: 'note', label: 'There are no pictures, tables, links, phone numbers, dates or amounts in these.' }]; },
    changed(job, k) { if (k === 'what') job.off.clear(); },
    show(job) {
      const list = job.got[job.v.what]; if (!list?.length) return 'Nothing was found.';
      if (job.v.what !== 'pics') return Work.ticks(list.slice(0, 400).map((x, i) => ({ key: String(i), html: `${x.lv > 1 ? '&emsp;'.repeat(x.lv - 1) : ''}${esc(x.t)}${x.say ? ` <small>${esc(x.say)}</small>` : ''}` })), job.off, list.length > 400 ? `and ${list.length - 400} more` : '');
      const box = Work.ticks(list.slice(0, 60).map((x, i) => ({ key: String(i), html: `<img alt="${esc(x.t)}">` })), job.off); box.classList.add('is-pics'); box.querySelectorAll('img').forEach((im, i) => { im.src = URL.createObjectURL(list[i].blob); im.onload = () => URL.revokeObjectURL(im.src); }); return box;
    },
    async run(files, v) {
      const job = ToolKit.job, list = (job.got[v.what] || []).filter((_, i) => !job.off.has(String(i))); if (!list.length) return { files: [], note: 'Nothing was found to take out.' };
      const what = this.KINDS.find(k => k[0] === v.what)[1], name = `${what} from ${files.length === 1 ? ToolKit.base(files[0].name) : `${files.length} files`}`;
      if (v.what === 'pics') return list.map(x => ({ name: x.t, kind: 'image', blob: x.blob }));
      if (v.what === 'tables') { const html = list.map(x => `<p>${esc(x.t)}</p>${x.el.outerHTML}`).join(''); if (v.as === 'sheet') return [FileTools.sheet(name, Work.tables(list.map(x => x.el.outerHTML).join('')))]; if (v.as === 'doc') return [FileTools.doc(name, DocHtml.clean(html))]; return [await DocOut.file('txt', { name, html })]; }
      const more = files.length > 1, said = list.some(x => x.say), head = [what, ...(said ? [v.what === 'links' ? 'Words on it' : v.what === 'notes' ? 'About' : 'Kind'] : []), ...(more ? ['File'] : [])], rows = list.map(x => [x.t, ...(said ? [x.say || ''] : []), ...(more ? [x.from] : [])]);
      if (v.as === 'sheet') return [FileTools.sheet(name, Work.grid([head, ...rows]))];
      if (v.as === 'doc') return [FileTools.doc(name, DocHtml.clean(head.length > 1 ? `<h1>${esc(what)}</h1><table><tbody>${[head, ...rows].map((r, i) => `<tr>${r.map(c => i ? `<td>${esc(c)}</td>` : `<th>${esc(c)}</th>`).join('')}</tr>`).join('')}</tbody></table>` : `<h1>${esc(what)}</h1><ul>${rows.map(r => `<li>${esc(r[0])}</li>`).join('')}</ul>`))];
      return [{ name: `${name}.txt`, kind: 'text', blob: new Blob([rows.map(r => r.join('\t')).join('\n')], { type: 'text/plain' }) }];
    }
  },

  /* =========================================================
     One look for many
     ========================================================= */
  'doc-dress': {
    title: 'One look for many', sub: 'The same paper, margins, font, header, footer and watermark on every document.', takes: 'work', many: true, sample: 1, go: 'Give them this look',
    of: f => f.kind === 'doc' && Work.can(f), wants: 'Choose a Word file or a document.',
    async prepare(job) { const b = await Brand.defaultProfile().catch(() => null), z = b?.business; job.head = z?.name ? { name: z.name, lines: [z.address, [z.phone, z.email].filter(Boolean).join('   ')].filter(Boolean).join('\n'), logo: b.logo || '', align: 'center' } : null; },
    fields: job => [
      ...(job.files.length > 1 ? [{ id: 'like', type: 'pick', label: 'Copy the look of', options: [['', 'None of them'], ...job.files.slice(0, 12).map((f, i) => [i, ToolKit.base(f.name)])], hint: v => v.like !== '' ? 'Its paper, margins, fonts, header, footer and letterhead go on all of them. What you choose below goes on top.' : '' }] : []),
      { id: 'size', type: 'pick', label: 'Paper', options: [['', 'As it is'], ...Object.entries(PAPER_SIZES).filter(([, p]) => !p.own).map(([k, p]) => [k, p.label])] },
      { id: 'orient', type: 'pick', label: 'Which way', options: [['', 'As it is'], ['portrait', 'Upright'], ['landscape', 'On its side']] },
      { id: 'margin', type: 'pick', label: 'Margins', options: [['', 'As they are'], ['narrow', 'Narrow'], ['normal', 'Normal'], ['wide', 'Wide']] },
      { id: 'font', type: 'pick', label: 'Font', options: [['', 'As it is'], ...['sans', 'calibri', 'serif', 'cambria', 'georgia', 'garamond', 'opensans', 'roboto', 'lato', 'poppins', 'mono'].map(k => [k, DocHtml.FONTS[k].label])] },
      { id: 'plain', type: 'switch', label: 'Take off sizes, fonts and colours set by hand', hint: 'Bold and italic stay' },
      { id: 'header', type: 'text', label: 'At the top of every page', placeholder: 'As it is' }, { id: 'footer', type: 'text', label: 'At the foot of every page', placeholder: 'As it is' },
      { id: 'numbers', type: 'pick', label: 'Page numbers', options: [['', 'As they are'], ['yes', 'On'], ['no', 'Off']] },
      { id: 'watermark', type: 'text', label: 'Words across the page', placeholder: 'As it is' },
      ...(job.head ? [{ id: 'letter', type: 'switch', label: 'Put my letterhead on them', hint: job.head.name }] : []),
      ...(job.files.some(f => f.id) ? [Work.WHERE] : [])
    ],
    dress(f, v, job) {
      const like = v.like !== '' && v.like !== undefined ? job.files[+v.like]?.page || {} : null, page = { ...(f.page || {}), ...(like ? { ...like, cover: f.page?.cover || null } : {}) };
      for (const k of ['size', 'orient', 'margin', 'font']) if (v[k]) page[k] = v[k]; for (const k of ['header', 'footer', 'watermark']) if (v[k]?.trim()) page[k] = v[k].trim(); if (v.numbers) page.numbers = v.numbers === 'yes'; if (v.letter) page.letterhead = job.head;
      let html = DocHtml.clean(f.raw); if (v.plain) { const d = FileTools.dom(html); DocWorkTools.plainly([...d.querySelectorAll('h1,h2,h3,p,li,blockquote')]); html = d.body.innerHTML; } return { html, page };
    },
    async show(job) { const f = job.files[0], { html, page } = this.dress(f, job.v, job), d = FileTools.dom(html); [...d.body.children].slice(60).forEach(n => n.remove()); return ToolKit.picture(new Blob([await DocPdf.build(d.body.innerHTML, page, f.name)], { type: 'application/pdf' })); },
    async run(files, v, { say }) {
      const job = ToolKit.job, out = []; for (const [i, f] of files.entries()) { await say(f.name, i / files.length); const { html, page } = this.dress(f, v, job); out.push(await Work.back(f, FileTools.doc(v.where === 'same' && f.id ? f.name : `${ToolKit.base(f.name)} new look`, html, page), v)); }
      return Work.backed(out, files.length, `${Work.many(files.length, 'document')} now ${files.length === 1 ? 'has' : 'have'} this look.`);
    }
  },

  /* =========================================================
     Count
     ========================================================= */
  'doc-count': {
    title: 'Count words', sub: 'Words, letters, pages and reading time, for one file or many.', takes: 'work', many: true, slow: 'Counting…',
    async prepare(job) {
      if (job.rows?.length === job.files.length) return true; if (await Work.readable(job, 'Count words') === false) return false; ToolKit.wait(this.title, this.slow); job.rows = [];
      for (const f of job.files) {
        const text = f.kind === 'sheet' ? DocHtml.text(await Work.html(f)) : f.kind === 'doc' ? DocHtml.text(await Work.html(f), false) : await Work.text(f), w = Work.words(text), n = w.length, tops = new Map();
        for (const x of w) { const k = x.toLowerCase(); if ([...k].length > 3 && !/^\d/.test(k) && !this.SMALL.test(k)) tops.set(k, (tops.get(k) || 0) + 1); }
        const lines = Speech.sentences(Work.lines(text)), long = lines.filter(s => Work.words(s).length > 30).length;
        job.rows.push({ name: f.name, n, chars: [...text.replace(/\n/g, '')].length, solid: [...text.replace(/\s/g, '')].length, paras: text.split(/\n+/).filter(l => l.trim()).length, lines: lines.length, long, pages: await Work.pdf(f).then(b => PdfOps.pageCount(new Uint8Array(b).slice())).catch(() => 0), top: [...tops].sort((a, b) => b[1] - a[1]).slice(0, 8).filter(x => x[1] > 1) });
      }
      return true;
    },
    SMALL: /^(this|that|with|from|have|will|your|they|them|then|than|been|were|what|when|which|there|their|would|could|should|shall|into|also|only|such|some|more|other|about|after|before|being|these|those|each|very|just|over|under|does|here|because|between|through|during|while|where)$/,
    time: (n, rate) => { const m = n / rate; return m < 1 ? `${Math.max(1, Math.round(m * 60 / 5) * 5)} sec` : m < 60 ? `${Math.round(m)} min` : `${Math.floor(m / 60)} h ${Math.round(m % 60)} min`; },
    own(job) {
      const sum = job.rows.reduce((n, r) => n + r.n, 0), many = job.rows.length > 1;
      ToolKit.show(`${ToolKit.head(this.title, many ? `${Work.many(job.rows.length, 'file')} · ${Work.many(sum, 'word')} together` : job.rows[0].name)}
        <div class="tk-row"><label class="tk-label" for="wk-most">Must be no more than (words)</label><input class="tk-text" id="wk-most" type="number" inputmode="numeric" min="1" data-own="most" value="${job.most || ''}" placeholder="No limit"></div>
        ${job.rows.map((r, i) => `<section class="wk-count">${many ? `<h3>${esc(r.name)}</h3>` : ''}<p class="wk-big"><b>${r.n.toLocaleString('en-IN')}</b> ${r.n === 1 ? 'word' : 'words'}</p><p class="wk-limit" data-i="${i}" role="status"></p>
          <dl>${[['Pages', r.pages || '-'], ['Letters and spaces', r.chars], ['Letters only', r.solid], ['Paragraphs', r.paras], ['Sentences', r.lines], ['Over 30 words long', r.long], ['To read', this.time(r.n, 200)], ['To say aloud', this.time(r.n, 130)]].map(([a, b]) => `<div><dt>${a}</dt><dd>${typeof b === 'number' ? b.toLocaleString('en-IN') : b}</dd></div>`).join('')}</dl>
          ${r.top.length ? `<p class="tiny">Used most: ${r.top.map(([w, n]) => `${esc(w)} (${n})`).join(', ')}</p>` : ''}</section>`).join('')}
        <div class="tk-foot"><button class="btn btn-primary" data-tk="make">Save as a spreadsheet</button><button class="btn btn-quiet" data-act="close-sheet">Close</button></div>`); this.limit(job);
    },
    typed(job, el) { job.most = +el.value || 0; this.limit(job); },
    limit(job) { for (const p of $$('#tk .wk-limit')) { const { n } = job.rows[+p.dataset.i], left = job.most - n; p.textContent = job.most ? left >= 0 ? `${Work.many(left, 'word')} left` : `${Work.many(-left, 'word')} too many` : ''; p.classList.toggle('is-over', Boolean(job.most) && left < 0); } },
    async run(files) { const { rows } = ToolKit.job; return [FileTools.sheet(files.length === 1 ? `Words in ${ToolKit.base(files[0].name)}` : 'Word count', Work.grid([['File', 'Words', 'Pages', 'Letters and spaces', 'Letters only', 'Paragraphs', 'Sentences'], ...rows.map(r => [r.name, r.n, r.pages, r.chars, r.solid, r.paras, r.lines])]))]; }
  }
});

Object.assign(Work, {
  /** Rows as a spreadsheet, the first one in bold. */
  grid(rows, name = 'Sheet 1') {
    const s = SheetBook.blank(name); rows.forEach((r, y) => r.forEach((x, c) => { const t = String(x ?? ''); if (t !== '') { s.cells[refOf(c, y)] = /^[=+]/.test(t) ? `'${t}` : t; if (!y) s.style[refOf(c, y)] = { b: 1 }; } }));
    rows[0].forEach((_, c) => { s.width[colName(c)] = Math.min(340, Math.max(80, 24 + 7 * Math.max(...rows.slice(0, 200).map(r => String(r[c] ?? '').length)))); }); s.frozen = [1, 0]; return { sheets: [s], at: 0 };
  },
  /** Every table of a document on a tab of its own, or null when there is none. */
  tables(html) {
    const used = new Set(), sheets = [];
    for (const t of FileTools.dom(html).querySelectorAll('table:not(.bx,.free)')) {
      if (!t.textContent.trim()) continue; const g = DocHtml.grid(t), rows = []; for (const [cell, p] of g.pos) (rows[p.r] ||= [])[p.c] = cell.textContent.replace(/\u00A0/g, ' ').replace(/[ \t]*\n[ \t\n]*/g, '\n').trim();
      let head = t; do head = head.previousElementSibling; while (head && !head.textContent.trim()); const name = head && /^(H[1-3]|P)$/.test(head.tagName) && head.textContent.trim().length < 40 ? head.textContent.trim() : `Table ${sheets.length + 1}`, wide = Math.max(1, ...rows.map(r => r?.length || 0));
      const s = this.grid(Array.from(rows, r => Array.from({ length: wide }, (_, c) => { const x = r?.[c] ?? ''; return /^[₹$€£]? ?-?\d{1,3}(,\d{2,3})+(\.\d+)?$/.test(x) ? x.replace(/[₹$€£, ]/g, '') : x; }))).sheets[0]; s.name = FileTools.sheetName(name, used); sheets.push(s);
    }
    return sheets.length ? { sheets, at: 0 } : null;
  }
});
