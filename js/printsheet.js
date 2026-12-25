/* Fylunor — printing (Tools → Print, and Print on any file).
 *
 * What a page can and cannot do about printing decides the design. It CAN say
 * what goes on each sheet: that is only a new PDF, laid out here, with every
 * page kept as it is so words stay sharp. It CANNOT drive the printer: copies,
 * colour and tray live in the phone's own print window, and the screen says so.
 *
 * Printing a file as it stands is free, and so is seeing the sheets first. The
 * layout is Pro. "As it is" hands on the very same bytes, not a copy of them.
 */
const PrintSheet = {
  PER: { 1: [1, 1], 2: [2, 1], 4: [2, 2], 6: [3, 2], 9: [3, 3], 16: [4, 4] },          // rows, columns, on an upright sheet
  PLAIN: { per: '1', paper: '', orient: '', margin: '', which: 'all', rule: false, num: false, flip: false, hand: false, down: false, fit: 'fit', side: '' },

  /** Every page of every file, as one PDF. A single file is not touched. */
  async bytes(files) {
    if (files.length === 1) return new Uint8Array(await Work.pdf(files[0])).slice();
    const out = await PdfDraw.L.PDFDocument.create(); for (const f of files) { const src = await PdfDraw.flat({ bytes: new Uint8Array(await Work.pdf(f)).slice() }); for (const p of await out.copyPages(src, src.getPageIndices())) out.addPage(p); }
    return new Uint8Array(await out.save());
  },
  /** Which pages go on which sheet: [[page, …]], a page being null where the paper stays empty. */
  plan(n, v) {
    const list = PdfDraw.which(v, n), out = [];
    if (v.per === 'book') { const m = Math.ceil(list.length / 4) * 4; for (let i = 0; i < m / 2; i++) { const pair = i % 2 ? [i, m - 1 - i] : [m - 1 - i, i]; if (v.side) pair.reverse(); out.push(pair.map(k => list[k] ?? null)); } }
    else for (let i = 0; i < list.length; i += +v.per) out.push(list.slice(i, i + +v.per));
    return v.flip ? out.reverse() : out;
  },
  same: v => v.per === '1' && !v.paper && !v.margin && !v.rule && !v.num && !v.flip,

  /** The sheets of a plan as a PDF. @param from the first of them, for its number */
  async build(bytes, plan, v, { say = async () => {}, total = plan.length, from = 0 } = {}) {
    const f = { bytes }, src = f.src = await PdfDraw.flat(f), L = PdfDraw.L, out = await L.PDFDocument.create(), pages = src.getPages(), book = v.per === 'book', [R, C] = book ? [1, 2] : this.PER[v.per], M = { '': book ? 14 : v.per === '1' && !v.paper ? 0 : 18, none: 0, small: 14, wide: 42 }[v.margin], foot = v.num ? 16 : 0, leaves = new Map();
    for (const [i, set] of plan.entries()) {
      if (i % 5 === 0) await say(`Sheet ${i + 1} of ${plan.length}`, i / plan.length);
      const first = pages[set.find(p => p !== null)], one = first ? PdfMark.view(first) : { w: 595, h: 842 };
      let [W, H] = v.paper || v.per !== '1' ? PdfDraw.PAPER[v.paper || 'a4'] : [one.w, one.h], rows = R, cols = C;
      const wide = one.w > one.h, room = (w, h, r, c) => Math.min((w - 2 * M) / c / one.w, (h - 2 * M - foot) / r / one.h);
      // Turned whichever way the pages come out larger, unless it was said which.
      if (book) { if (H > W) [W, H] = [H, W]; } else if (v.per === '1') { if (v.orient ? (v.orient === 'side') !== (W > H) : v.paper && wide !== W > H) [W, H] = [H, W]; }
      else { let best = null; for (const turn of v.orient ? [v.orient === 'side'] : [false, true]) for (const [r, c] of R === C ? [[R, C]] : [[R, C], [C, R]]) { const w = turn ? H : W, h = turn ? W : H, k = room(w, h, r, c); if (!best || k > best.k + 1e-6) best = { k, w, h, r, c }; } ({ w: W, h: H, r: rows, c: cols } = best); }
      const sheet = out.addPage([W, H]), cw = (W - 2 * M) / cols, ch = (H - 2 * M - foot) / rows, gap = v.per === '1' || book ? 0 : 5;
      for (const [k, p] of set.entries()) {
        if (p === null) continue; const c = v.down ? Math.floor(k / rows) : k % cols, r = v.down ? k % rows : Math.floor(k / cols), box = { x: M + c * cw + gap, y: M + r * ch + gap, w: cw - 2 * gap, h: ch - 2 * gap };
        if (!leaves.has(p)) leaves.set(p, await PdfDraw.leaf(out, pages[p])); const leaf = leaves.get(p);
        if (v.fit === 'actual' && v.per === '1') PdfDraw.lay(sheet, leaf, { x: (W - leaf.w) / 2, y: (H - leaf.h) / 2, w: leaf.w, h: leaf.h }, { clip: false }); else PdfDraw.lay(sheet, leaf, box);
        if (v.rule) { const z = Math.min(box.w / leaf.w, box.h / leaf.h), w = leaf.w * z, h = leaf.h * z; PdfDraw.line(sheet, box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h, .55); }
      }
      if (v.num) await PdfDraw.words(out, sheet, `${from + i + 1} of ${total}`, { x: W / 2, y: H - Math.max(10, M * .6 + 4), size: 9, colour: '#444444', opacity: 1 });
    }
    return new Uint8Array(await out.save());
  },

  async pages(job) {
    const key = job.files.map(f => f.name + f.blob.size).join('|'); if (job.key !== key) { job.bytes = await this.bytes(job.files); job.n = await PdfOps.pageCount(job.bytes.slice()); job.key = key; job.pics = new Map(); } return job.n;
  },
  /** The first sheets, small, in a row. */
  async show(job) {
    const n = await this.pages(job), v = { ...this.PLAIN, ...job.v }, plan = this.plan(n, v), MOST = 12, part = plan.slice(0, MOST), box = document.createElement('div'); box.className = 'tk-free wk-strip no-swipe';
    const same = this.same(v), bytes = same ? job.bytes : await this.build(job.bytes, part, v, { total: plan.length }), pdf = await PdfView.open(bytes.slice());
    try {
      for (const [i, set] of part.entries()) { const fig = document.createElement('figure'), { canvas } = await PdfView.renderPage(pdf, same ? set[0] + 1 : i + 1, { targetWidth: 300, own: true }); if (canvas.width > canvas.height) fig.className = 'is-wide'; canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', `Sheet ${i + 1}`); fig.append(canvas, Object.assign(document.createElement('figcaption'), { textContent: `${i + 1}` })); box.append(fig); }
    } finally { PdfView.close(pdf); }
    if (plan.length > MOST) box.insertAdjacentHTML('beforeend', `<p class="tiny">and ${plan.length - MOST} more</p>`);
    const o = $('#ps-n'); if (o) { const paper = v.per === 'book' || v.hand ? Math.ceil(plan.length / 2) : plan.length; o.textContent = `${Work.many(PdfDraw.which(v, n).length, 'page')} on ${Work.many(paper, 'sheet')} of paper${v.per === 'book' || v.hand ? ', both sides' : ''}`; }
    return box;
  },
  async make(job, say) {
    const n = await this.pages(job), v = { ...this.PLAIN, ...job.v }, plan = this.plan(n, v); if (!plan.length) throw new Error('No pages are chosen.');
    if (this.same(v)) { const list = plan.flat(); if (!v.hand) return [list.length === n ? job.bytes : new Uint8Array(await PdfMark.pick(job.bytes, list))]; }
    if (!v.hand || plan.length < 2) return [await this.build(job.bytes, plan, v, { say })];
    // The backs come out last first, so the pile only has to be turned over. A sheet with no back gets an empty one.
    const front = plan.filter((_, i) => i % 2 === 0), back = plan.filter((_, i) => i % 2); if (back.length < front.length) back.push([null]); back.reverse(); return [await this.build(job.bytes, front, { ...v, num: false }, { say }), await this.build(job.bytes, back, { ...v, num: false }, { say })];
  }
};

ToolKit.add({
  'file-print': {
    title: 'Print', sub: 'Any files. See the sheets first, and choose how the pages go on them.', takes: 'work', many: true, sample: 1, go: 'Print',
    prepare(job) { if (!job.v.per) Object.assign(job.v, PrintSheet.PLAIN, { pages: '1' }); },
    fields: job => {
      const pro = State.can('print-layout'), count = { type: 'html', html: () => '<p class="tk-hint" id="ps-n" role="status" style="text-align:center"></p>' }; if (!pro) return [count, { type: 'html', html: () => `<button class="ps-pro" data-tk="own" data-o="pro"><span class="glyph">${icon('i-board')}</span><span><b>Choose the layout</b><small>Pages, paper, up to 16 on a sheet, booklets and both sides. Part of Pro.</small></span>${icon('i-chev')}</button>` }];
      return [count,
        { id: 'per', type: 'pick', label: 'Pages on each sheet', options: [['1', '1'], ['2', '2'], ['4', '4'], ['6', '6'], ['9', '9'], ['16', '16'], ['book', 'Booklet']], hint: v => v.per === 'book' ? 'Print on both sides, turning on the short edge. Then fold the pile down the middle.' : '' },
        ...PdfDraw.WHICH,
        { id: 'paper', type: 'pick', label: 'Paper', options: [['', job.v.per === '1' ? 'As the file' : 'A4'], ...(job.v.per === '1' ? [['a4', 'A4']] : []), ['a3', 'A3'], ['a5', 'A5'], ['letter', 'Letter'], ['legal', 'Legal']] },
        { id: 'orient', type: 'pick', label: 'Which way', options: [['', 'Best fit'], ['up', 'Upright'], ['side', 'On its side']], when: v => v.per !== 'book' && (v.per !== '1' || v.paper) },
        { id: 'fit', type: 'pick', label: 'Size', options: [['fit', 'Fit the paper'], ['actual', 'Actual size']], when: v => v.per === '1' && v.paper },
        { id: 'margin', type: 'pick', label: 'Edge', options: [['', 'Usual'], ['none', 'None'], ['small', 'Small'], ['wide', 'Wide']] },
        { id: 'side', type: 'pick', label: 'Opens from', options: [['', 'The right, like English'], ['1', 'The left, like Urdu']], when: v => v.per === 'book' },
        { id: 'down', type: 'switch', label: 'Go down first, then across', when: v => /^(4|6|9|16)$/.test(v.per) },
        { id: 'rule', type: 'switch', label: 'A line around each page' },
        { id: 'num', type: 'switch', label: 'Number the sheets', when: v => !v.hand },
        { id: 'flip', type: 'switch', label: 'Last sheet first', hint: 'For printers that stack face up', when: v => !v.hand },
        { id: 'hand', type: 'switch', label: 'Both sides, on a printer that prints one', hint: 'The fronts come first. Then you turn the pile over and print the backs' }
      ];
    },
    changed(job, k) { const { v } = job; if (k === 'per' && v.per !== '1' && v.paper === 'a4') v.paper = ''; if (v.hand) v.flip = v.num = false; },
    show: job => PrintSheet.show(job),
    async act(job, o) {
      if (o === 'pro') return Sheets.upgrade('print-layout');
      const name = `${ToolKit.base(job.files[0].name)}${job.files.length > 1 ? ` and ${job.files.length - 1} more` : ''}`, pdf = b => new Blob([b], { type: 'application/pdf' });
      if (o === 'save') { job.out = { files: job.made.map((b, i) => ({ name: `${name}${job.made.length > 1 ? [' fronts', ' backs'][i] : ' to print'}.pdf`, kind: 'pdf', blob: pdf(b) })) }; return ToolKit.done(); }
      try { await Printing.send(pdf(job.made[o === 'backs' ? 1 : 0]), name); } catch (err) { toast(err.message || 'The print window could not be opened'); }
    },
    async run(files, v, { say }) { const job = ToolKit.job; job.made = await PrintSheet.make(job, say); return { files: [] }; },
    /** Straight to the phone's own print window; what is left on the sheet is for afterwards. */
    async finish(job) {
      const two = job.made.length > 1;
      ToolKit.show(`${ToolKit.head(two ? 'First the fronts' : 'Print window opened', two ? 'When they are printed, put the pile back in the printer turned over, then print the backs.' : 'Copies, colour and which printer are chosen there. Closed it by mistake? Print again.')}
        <div class="tk-foot">${two ? '<button class="btn btn-primary" data-tk="own" data-o="backs">Print the backs</button>' : ''}<button class="btn btn-ghost" data-tk="own" data-o="print">${two ? 'Print the fronts again' : 'Print again'}</button><button class="btn btn-ghost" data-tk="own" data-o="save">Keep the sheets as a PDF</button><button class="btn btn-quiet" data-tk="back">Change the settings</button></div>`);
      return this.act(job, 'print');
    }
  }
});
