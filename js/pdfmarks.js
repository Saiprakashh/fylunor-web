/* Fylunor — Tools → PDF marks and safety: lines, numbers, watermarks and letterheads,
 * and what a PDF says about itself.
 *
 * What is put on the pages here says so in the file (it is marked as a header or a
 * watermark, the way the PDF standard has it), so “Remove headers and watermarks”
 * can find it again and a screen reader does not read it out on every page.
 */
const PdfSet = {
  PLACES: [['tl', 'Top left'], ['tc', 'Top middle'], ['tr', 'Top right'], ['ml', 'Middle left'], ['mc', 'Middle'], ['mr', 'Middle right'], ['bl', 'Bottom left'], ['bc', 'Bottom middle'], ['br', 'Bottom right']],
  EDGE: { id: 'edge', type: 'range', label: 'Distance from the edge', min: 4, max: 40, value: 10, say: n => `${n} mm` },
  STYLE: { id: 'num', type: 'pick', label: 'Numbers', options: [['1', '1, 2, 3'], ['i', 'i, ii, iii'], ['I', 'I, II, III'], ['a', 'a, b, c'], ['A', 'A, B, C']] },
  mm: 72 / 25.4,
  number(n, how) {
    if (how === '1' || !how || n < 1) return String(n); if (/a/i.test(how)) { let s = ''; for (let v = n; v > 0; v = Math.floor((v - 1) / 26)) s = String.fromCharCode(97 + (v - 1) % 26) + s; return how === 'A' ? s.toUpperCase() : s; }
    let s = '', v = Math.min(n, 3999); for (const [k, r] of [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]) while (v >= k) { s += r; v -= k; } return how === 'I' ? s.toUpperCase() : s;
  },
  /** The words with {page}, {date} and the rest filled in. */
  fill(t, x) { const d = new Date(); return String(t || '').replace(/\{(\w+)\}/g, (all, k) => ({ page: x.page, pages: x.pages, total: x.total ?? x.pages, date: PdfDraw.day(d), time: d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }), file: x.file, title: x.title || x.file, day: d.toLocaleDateString('en-IN', { weekday: 'long' }), year: d.getFullYear() }[k.toLowerCase()] ?? all)).trim(); },
  /** Mark what is drawn as not being part of the writing. */
  as(doc, page, kind, under, ops) { const L = PdfOps.lib, N = k => L.PDFName.of(k); PdfDraw.put(doc, page, [L.PDFOperator.of('BDC', [N('Artifact'), doc.context.obj(kind === 'Background' ? { Type: 'Background' } : { Type: 'Pagination', Subtype: kind })]), ...ops, L.PDFOperator.of('EMC')], under); },
  /** Words drawn as `kind`. The words tool of PdfDraw does the drawing; here its orders are caught and marked. */
  async words(doc, page, text, at, kind) { let got = null; await PdfDraw.words.call({ ...PdfDraw, put: (d, p, ops) => { got = ops; } }, doc, page, text, at); if (got) this.as(doc, page, kind, at.under, got); },
  rgb: c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255),
  rect(doc, page, m, [x, y, w, h], colour, kind, under = false) { const L = PdfOps.lib; this.as(doc, page, kind, under, [L.pushGraphicsState(), L.concatTransformationMatrix(...m), L.setFillingRgbColor(...this.rgb(colour)), L.rectangle(x, y, w, h), L.fill(), L.popGraphicsState()]); },
  /** How wide a line will come out. */
  async wide(doc, t, size, bold) { const L = PdfOps.lib, share = doc.fy ||= { f: {}, i: {} }, key = bold ? 'HelveticaBold' : 'Helvetica'; if (PdfDraw.fits(t)) return (share.f[key] ||= await doc.embedFont(L.StandardFonts[key])).widthOfTextAtSize(t, size); const g = Pic.canvas(2, 2).getContext('2d'); g.font = `${bold ? 700 : 400} ${size}px "Noto Sans Devanagari","Noto Sans Telugu","Nirmala UI",sans-serif`; return g.measureText(t).width; },
  /** Remembered between uses, on this phone only. */
  kept: (k, v) => { const all = State.data.prefs.marks ||= {}; if (v !== undefined) { all[k] = v; State.save(); } return all[k]; },
  /** A pictured page in a PDF of its own, for a letterhead that is a photo. */
  async sheet(blob) { const L = PdfOps.lib, p = await ToolKit.png(blob), d = await L.PDFDocument.create(), im = await d.embedPng(p.bytes), tall = p.h > p.w, [w, h] = tall ? PdfDraw.A4 : [PdfDraw.A4[1], PdfDraw.A4[0]], like = Math.abs(p.w / p.h - w / h) < .06, k = like ? Math.max(w / p.w, h / p.h) : w / p.w, page = d.addPage(tall || like ? [w, h] : PdfDraw.A4), W = page.getWidth(), z = tall || like ? k : W / p.w; page.drawImage(im, { x: (W - p.w * z) / 2, y: page.getHeight() - p.h * z, width: p.w * z, height: p.h * z }); return new Uint8Array(await d.save()); }
};

/* =========================================================
   On the page
   ========================================================= */
ToolKit.add({
  'pdf-header': {
    title: 'Header and footer', sub: 'Page numbers, a name or a date at the top or bottom of the pages.', takes: 'pdf', many: true, sample: 1, go: 'Add to the pages',
    READY: { nums: { bc: '{page}' }, of: { br: 'Page {page} of {pages}' }, name: { tl: '{title}', br: 'Page {page} of {pages}' }, date: { tl: '{file}', tr: '{date}', bc: '{page}' } },
    fields: job => [
      ...(job.files.length > 1 ? [{ type: 'order', label: 'Order of the files' }, { id: 'on', type: 'switch', label: 'Go on counting from one file to the next', value: false }] : []),
      { id: 'set', type: 'pick', label: 'What to put', options: [['nums', 'Page numbers'], ['of', 'Page 1 of 9'], ['name', 'Name and page'], ['date', 'Name, date and page'], ['own', 'My own words']], value: 'of' },
      ...[['tl', 'Top left'], ['tc', 'Top middle'], ['tr', 'Top right'], ['bl', 'Bottom left'], ['bc', 'Bottom middle'], ['br', 'Bottom right']].map(([id, label]) => ({ id, type: 'text', label, placeholder: 'Nothing', value: { tl: '{title}', tr: '{date}', br: 'Page {page} of {pages}' }[id] || '', when: v => v.set === 'own', ...(id === 'br' ? { hint: 'Filled in for you: {page}, {pages}, {date}, {time}, {day}, {year}, {file}, {title}.' } : {}) })),
      { id: 'where', type: 'place', label: 'Where the number goes', options: PdfSet.PLACES.filter(([k]) => k[0] !== 'm'), value: 'br', when: v => v.set === 'nums' || v.set === 'of' },
      PdfSet.STYLE, { id: 'from', type: 'number', label: 'First page number', min: 0, max: 99999, value: 1 },
      { id: 'size', type: 'range', label: 'Size of the words', min: 6, max: 24, value: 9, say: n => `${n} pt` }, { id: 'ink', type: 'colour', label: 'Colour', options: PdfDraw.INKS }, { id: 'bold', type: 'switch', label: 'Bold' }, PdfSet.EDGE,
      { id: 'room', type: 'pick', label: 'If the page is full', options: [['', 'Leave the page as it is'], ['strip', 'White strip behind'], ['make', 'Make the page a little smaller']] }, { id: 'line', type: 'switch', label: 'A thin line beside it' }, { id: 'swap', type: 'switch', label: 'Swap sides on even pages', hint: 'For pages printed on both sides, like a book' }, ...PdfDraw.WHICH],
    texts(v) { return v.set === 'own' ? v : v.set === 'nums' || v.set === 'of' ? { [v.where]: v.set === 'of' ? 'Page {page} of {pages}' : '{page}' } : this.READY[v.set]; },
    views: job => job.files[0].pages,
    show(job) { const f = job.files[0], v = job.v, i = job.at || 0; return this.one(f, v, [i], { first: +v.from, last: null }).then(async b => { const pdf = await PdfView.open(b); try { return (await PdfView.renderPage(pdf, i + 1, { targetWidth: 520 })).canvas; } finally { PdfView.close(pdf); } }); },
    async one(f, v, only, { first, last, say = async () => {} }) {
      const doc = await PdfMark.load(f.bytes), list = PdfDraw.which(v, f.pages), pages = PdfMark.own(doc), T = this.texts(v), end = last ?? first + list.length - 1, x = { file: ToolKit.base(f.name), title: doc.getTitle(), total: PdfSet.number(end, v.num), pages: PdfSet.number(end, v.num) }, size = +v.size, edge = v.edge * PdfSet.mm, to = new Map();
      for (const [k, i] of list.entries()) {
        if (only && !only.includes(i)) continue; if (k % 10 === 0) await say(`Page ${i + 1}`, k / list.length); const p = pages[i], flip = v.swap && (first + k) % 2 === 0, side = c => flip ? { l: 'r', r: 'l', c: 'c' }[c] : c; let { w, h, m } = PdfMark.view(p); const has = r => ['l', 'c', 'r'].some(c => T[r + c]?.trim()), deep = edge + size * 1.7;
        if (v.room === 'make') { const t = has('t') ? deep : 0, b = has('b') ? deep : 0, z = (h - t - b) / h, M = PdfMove.apply(doc, p, { W: w, H: h, k: z, x: (w - w * z) / 2, y: t }); to.set(p.ref, () => ({ ref: p.ref, M })); ({ w, h, m } = PdfMark.view(p)); }
        for (const r of ['t', 'b']) {
          if (!has(r)) continue; const kind = r === 't' ? 'Header' : 'Footer', y = r === 't' ? edge + size / 2 : h - edge - size / 2, L = PdfOps.lib; if (v.room === 'strip') PdfSet.rect(doc, p, m, [0, r === 't' ? 0 : h - deep, w, deep], '#FFFFFF', kind); if (v.line) { const Y = r === 't' ? edge + size * 1.45 : h - edge - size * 1.45, e = Math.max(edge, 18); PdfSet.as(doc, p, kind, false, [L.pushGraphicsState(), L.concatTransformationMatrix(...m), L.setLineWidth(.6), L.setStrokingRgbColor(...PdfSet.rgb(v.ink)), L.moveTo(e, Y), L.lineTo(w - e, Y), L.stroke(), L.popGraphicsState()]); }
          for (const c of ['l', 'c', 'r']) { const t = PdfSet.fill(T[r + c], { ...x, page: PdfSet.number(first + k, v.num) }); if (!t) continue; const s = side(c), e = Math.max(edge, 18), room = (w - 2 * e) * (['l', 'c', 'r'].filter(o => T[r + o]?.trim()).length > 1 ? .48 : 1), wide = await PdfSet.wide(doc, t, size, v.bold); await PdfSet.words(doc, p, t, { x: s === 'l' ? e : s === 'c' ? w / 2 : w - e, y, size: size * Math.min(1, room / wide), colour: v.ink, bold: v.bold, align: { l: 0, c: .5, r: 1 }[s] }, kind); }
        }
      }
      PdfMove.dests(doc, to); return new Uint8Array(await PdfMark.bytes(doc));
    },
    async run(files, v, { say }) {
      if (!Object.keys(this.texts(v)).some(k => /^[tb][lcr]$/.test(k) && this.texts(v)[k]?.trim())) return { files: [], note: 'Type the words first.' }; const out = [], skip = []; let first = +v.from; const each = files.map(f => PdfDraw.which(v, f.pages).length), sum = first + each.reduce((a, b) => a + b, 0) - 1;
      for (const [i, f] of files.entries()) { if (!each[i]) { skip.push(f.name); continue; } await say(f.name, i / files.length); out.push(PdfDraw.pdf(await this.one(f, v, null, { first, last: v.on ? sum : null, say: (t, p) => say(t, (i + p) / files.length) }), PdfDraw.name(f, 'with header'))); if (v.on) first += each[i]; }
      return { files: out, note: skip.length ? `No page of ${PdfJobs.list(skip)} matches that choice.` : 'To take these off again, use “Remove headers and watermarks”.' };
    }
  },

  'pdf-bates': {
    title: 'Filing numbers', sub: 'A running number on every page, across many files. Courts and offices call these Bates numbers.', takes: 'pdf', many: true, sample: 1, go: 'Number the pages',
    fields: job => [...(job.files.length > 1 ? [{ type: 'order', label: 'Order of the files' }] : []), { id: 'pre', type: 'text', label: 'Before the number', value: PdfSet.kept('batesPre') ?? 'DOC-', placeholder: 'Nothing' }, { id: 'from', type: 'number', label: 'Start at', min: 0, value: PdfSet.kept('bates')?.[PdfSet.kept('batesPre') ?? 'DOC-'] || 1, hint: PdfSet.kept('bates')?.[PdfSet.kept('batesPre') ?? 'DOC-'] ? 'Goes on from the last time' : '' }, { id: 'wide', type: 'pick', label: 'Digits', options: [[3, '001'], [4, '0001'], [6, '000001'], [8, '00000001']], value: 6 }, { id: 'post', type: 'text', label: 'After the number', placeholder: 'Nothing' }, { id: 'two', type: 'text', label: 'A second line under it', placeholder: 'Like: Annexure A, or {file}' },
      { id: 'at', type: 'place', label: 'Where on the page', options: PdfSet.PLACES.filter(([k]) => k[0] !== 'm'), value: 'br' }, { id: 'size', type: 'range', label: 'Size', min: 6, max: 24, value: 10, say: n => `${n} pt` }, { id: 'ink', type: 'colour', label: 'Colour', options: PdfDraw.INKS }, { id: 'bold', type: 'switch', label: 'Bold', value: true }, { id: 'box', type: 'switch', label: 'White box behind', hint: 'So it can be read on a photo or a full page', value: true }, PdfSet.EDGE,
      ...(job.files.length > 1 ? [{ id: 'again', type: 'switch', label: 'Start again in each file' }] : []), { id: 'names', type: 'switch', label: 'Name the files by their numbers' }],
    changed(job, k) { if (k === 'pre') job.v.from = PdfSet.kept('bates')?.[job.v.pre] || 1; },
    async run(files, v, { say, sample }) {
      const job = ToolKit.job; if (job.pre !== undefined && job.pre !== v.pre && sample) { const next = PdfSet.kept('bates')?.[v.pre]; if (next && +v.from === 1) v.from = next; } job.pre = v.pre;
      let n = Math.round(+v.from); const out = [], start = n, label = k => `${v.pre}${String(k).padStart(+v.wide, '0')}${v.post || ''}`; let top = n;
      for (const [q, f] of (sample ? files.slice(0, 1) : files).entries()) {
        if (v.again) n = start; const a = n, doc = await PdfMark.load(f.bytes); await say(f.name, q / files.length);
        for (const p of PdfMark.own(doc)) { const { w, h, m } = PdfMark.view(p), e = v.edge * PdfSet.mm, s = +v.size, t = label(n++), two = PdfSet.fill(v.two, { page: n - a, pages: f.pages, file: ToolKit.base(f.name), title: doc.getTitle() }), wide = Math.max(await PdfSet.wide(doc, t, s, v.bold), two ? await PdfSet.wide(doc, two, s * .8, false) : 0), tall = s * 1.3 + (two ? s * 1.1 : 0), c = v.at[1], x = c === 'l' ? e : c === 'c' ? w / 2 : w - e, y = v.at[0] === 't' ? e : h - e - tall, al = { l: 0, c: .5, r: 1 }[c]; if (v.box) PdfSet.rect(doc, p, m, [x - wide * al - 3, y - 2, wide + 6, tall + 4], '#FFFFFF', 'BatesN'); await PdfSet.words(doc, p, t, { x, y: y + s * .65, size: s, colour: v.ink, bold: v.bold, align: al }, 'BatesN'); if (two) await PdfSet.words(doc, p, two, { x, y: y + s * 1.8, size: s * .8, colour: v.ink, align: al }, 'BatesN'); }
        top = Math.max(top, n); out.push(PdfDraw.pdf(await PdfMark.bytes(doc), v.names ? `${label(a)} to ${label(n - 1)}.pdf`.replace(/[\\/:*?"<>|]+/g, '-') : PdfDraw.name(f, 'numbered')));
      }
      if (!sample) { PdfSet.kept('bates', { ...(PdfSet.kept('bates') || {}), [v.pre]: top }); PdfSet.kept('batesPre', v.pre); }
      return { files: out, note: v.again ? `Each file starts at ${label(start)}.` : `Numbered from ${label(start)} to ${label(n - 1)}. Next time it goes on at ${n}.` };
    }
  },

  'pdf-water': {
    title: 'Watermark', sub: 'Words or a picture across the pages.', takes: 'pdf', many: true, sample: 1, go: 'Add the watermark',
    WORDS: ['DRAFT', 'CONFIDENTIAL', 'COPY', 'SAMPLE', 'ORIGINAL', 'PAID', 'CANCELLED', 'DO NOT COPY'],
    fields: () => [
      { id: 'kind', type: 'pick', label: 'Use', options: [['words', 'Words'], ['pic', 'A picture']] },
      { type: 'html', when: v => v.kind === 'words', html: job => `<div class="tk-row"><span class="tk-label">Ready words</span><div class="tk-chips">${ToolKit.T['pdf-water'].WORDS.map(w => `<button type="button" class="chip${job.v.text === w ? ' on' : ''}" data-tk="set" data-k="text" data-v="${w}" aria-pressed="${job.v.text === w}">${w.charAt(0) + w.slice(1).toLowerCase()}</button>`).join('')}</div></div>` },
      { id: 'text', type: 'text', label: 'Words', value: 'DRAFT', when: v => v.kind === 'words' }, { id: 'two', type: 'text', label: 'A smaller line under them', placeholder: 'Like: For Asha Rao only, {date}', hint: 'Filled in for you: {date}, {time}, {file}, {page}, {pages}.', when: v => v.kind === 'words' },
      { id: 'pic', type: 'file', label: 'Picture', when: v => v.kind === 'pic' },
      { id: 'how', type: 'pick', label: 'Place', options: [['one', 'Across the page'], ['flat', 'Straight'], ['all', 'All over the page'], ['spot', 'In one spot']] }, { id: 'at', type: 'place', label: 'Which spot', options: PdfSet.PLACES, value: 'br', when: v => v.how === 'spot' }, { id: 'turn', type: 'range', label: 'Lean', min: -90, max: 90, step: 5, value: -30, say: n => `${n}°`, when: v => v.how === 'all' || v.how === 'spot' },
      { id: 'size', type: 'range', label: 'Size', min: 10, max: 100, value: 60, say: n => `${n}%` }, { id: 'op', type: 'range', label: 'How strong', min: 5, max: 100, value: 18, say: n => `${n}%` }, { id: 'ink', type: 'colour', label: 'Colour', options: PdfDraw.INKS, value: '#C62828', when: v => v.kind === 'words' },
      { id: 'under', type: 'switch', label: 'Behind the words of the page', hint: 'A scanned page covers what is behind it', when: v => !v.hard }, { id: 'hard', type: 'switch', label: 'Hard to take off', hint: 'Each page becomes one picture, watermark and all. The file is larger, and its words can still be searched' }, ...PdfDraw.WHICH],
    changed(job, k) { if (k === 'how') { if (job.v.how === 'spot') Object.assign(job.v, { turn: 0, size: Math.min(job.v.size, 30) }); else if (job.v.how === 'all') job.v.turn = -30; } },
    views: job => job.files[0].pages, async show(job) { const v = job.v, i = job.at || 0; const need = this.need(v); if (need) return need; const pdf = await PdfView.open(await this.one(job.files[0], v, [i])); try { return (await PdfView.renderPage(pdf, i + 1, { targetWidth: 520 })).canvas; } finally { PdfView.close(pdf); } },
    need: v => v.kind === 'pic' ? v.pic ? '' : 'Choose a picture to see it here.' : v.text.trim() ? '' : 'Type the words to see them here.',
    async one(f, v, only, say = async () => {}) {
      const L = PdfDraw.L, doc = await PdfMark.load(f.bytes), pages = PdfMark.own(doc), pic = v.kind === 'pic' ? await doc.embedPng(v.pic.bytes) : null, list = PdfDraw.which(v, f.pages), K = 'Watermark';
      for (const [q, i] of list.entries()) {
        if (only && !only.includes(i)) continue; if (q % 10 === 0) await say(`Page ${i + 1}`, q / list.length); const p = pages[i], { w, h, m } = PdfMark.view(p), tile = v.how === 'all', spot = v.how === 'spot', angle = v.how === 'one' ? -Math.atan2(h, w) * 180 / Math.PI : v.how === 'flat' ? 0 : +v.turn, x = { page: i + 1, pages: f.pages, file: ToolKit.base(f.name), title: doc.getTitle() }, t = pic ? '' : PdfSet.fill(v.text, x), t2 = pic ? '' : PdfSet.fill(v.two, x), room = (v.how === 'one' ? Math.hypot(w, h) * .86 : w * .96) * v.size / 100 * (tile ? .45 : 1);
        const size = pic ? 0 : Math.min(room / Math.max(await PdfSet.wide(doc, t, 1, true), t2 ? await PdfSet.wide(doc, t2, .4, false) : 0), h * .5), tall = pic ? room * v.pic.h / v.pic.w : size * (t2 ? 1.75 : 1.2), rad = angle * Math.PI / 180, bw = Math.abs(room * Math.cos(rad)) + Math.abs(tall * Math.sin(rad)), bh = Math.abs(room * Math.sin(rad)) + Math.abs(tall * Math.cos(rad)), e = 20, spots = tile ? [] : spot ? [[v.at[1] === 'l' ? e + bw / 2 : v.at[1] === 'r' ? w - e - bw / 2 : w / 2, v.at[0] === 't' ? e + bh / 2 : v.at[0] === 'b' ? h - e - bh / 2 : h / 2]] : [[w / 2, h / 2]];
        if (tile) for (let r = 0, y = tall; y < h + tall; y += Math.max(tall * 2.2, Math.abs(room * Math.sin(rad)) + tall * 1.4), r++) for (let x0 = r % 2 ? 0 : room * .6; x0 < w + room; x0 += Math.max(room * 1.3, bw + 20)) spots.push([x0, y]);
        const under = v.under && !v.hard, c = Math.cos(rad), s = Math.sin(rad);
        for (const [X, Y] of spots) if (pic) PdfSet.as(doc, p, K, under, [L.pushGraphicsState(), L.concatTransformationMatrix(...m), L.setGraphicsState(PdfDraw.see(doc, p, v.op / 100)), L.concatTransformationMatrix(c * room, s * room, s * tall, -c * tall, X - room / 2 * c - tall / 2 * s, Y - room / 2 * s + tall / 2 * c), L.drawObject(p.node.newXObject('FyW', pic.ref)), L.popGraphicsState()]); else { const o = { size, colour: v.ink, opacity: v.op / 100, angle, bold: true, under }, up = t2 ? size * .28 : 0; await PdfSet.words(doc, p, t, { ...o, x: X + s * up, y: Y - c * up }, K); if (t2) await PdfSet.words(doc, p, t2, { ...o, bold: false, size: size * .4, x: X - s * size * .5, y: Y + c * size * .5 }, K); }
      }
      let out = new Uint8Array(await PdfMark.bytes(doc)); if (v.hard && !only) { const d = await PdfMark.load(out), pdf = await PdfView.open(out.slice()), plain = await PdfView.open(f.bytes.slice()); try { PdfMark.own(d); for (const [q, i] of list.entries()) { await say(`Page ${i + 1} as a picture`, q / list.length); await PdfCut.photo(d, i, pdf, [], { colour: '#000000', dpi: 170, text: plain }); } } finally { PdfView.close(pdf); PdfView.close(plain); } PdfMark.prune(d); out = new Uint8Array(await PdfMark.bytes(d)); } return out;
    },
    async run(files, v, { say }) { const need = this.need(v); if (need) throw new Error(v.kind === 'pic' ? 'Choose the picture first.' : 'Type the words first.'); const out = []; for (const [i, f] of files.entries()) out.push(PdfDraw.pdf(await this.one(f, v, null, (t, p) => say(t, (i + p) / files.length)), PdfDraw.name(f, 'watermarked'))); return { files: out, note: v.hard ? 'Nothing can be made impossible to take off, but this has to be painted over by hand.' : 'To take it off again, use “Remove headers and watermarks”. So can anyone else: turn on “Hard to take off” if that matters.' }; }
  },

  'pdf-letterhead': {
    title: 'Put on a letterhead', sub: 'Your letterhead or background, laid under the writing.', takes: 'pdf', pics: true, accept: '.pdf,application/pdf,image/*', two: ['First, the pages with the writing.', 'Now the letterhead: a PDF, or a picture of one.'], min: 2, sample: 1, go: 'Put them together',
    fields: [{ id: 'over', type: 'pick', label: 'The letterhead goes', options: [['', 'Behind the writing'], ['mult', 'Blended in, for scans'], ['1', 'Over the writing']], hint: v => v.over === 'mult' ? 'Both can be seen, as if printed on the same paper.' : '' }, { id: 'rep', type: 'pick', label: 'Which of its pages', options: [['last', 'In turn, then the last again'], ['first', 'Its first page on all'], ['once', 'In turn, then none']], hint: v => v.rep === 'last' ? 'With a letterhead of two pages, the second one goes on every page after the first.' : '' }, { id: 'op', type: 'range', label: 'How strong', min: 10, max: 100, value: 100, step: 5, say: n => `${n}%` }, { id: 'make', type: 'range', label: 'Make room at the top', min: 0, max: 80, value: 0, say: n => n ? `${n} mm` : 'None' }, ...PdfDraw.WHICH.map(f => f.id === 'which' ? { ...f, label: 'On which pages' } : f)],
    views: job => job.files[0].pages, async show(job) { const i = job.at || 0, pdf = await PdfView.open(await this.one(job.files, job.v, [i])); try { return (await PdfView.renderPage(pdf, i + 1, { targetWidth: 520 })).canvas; } finally { PdfView.close(pdf); } },
    async one([a, b], v, only) {
      const L = PdfDraw.L, doc = await PdfMark.load(a.bytes), back = await PdfDraw.flat(b), bp = back.getPages(), leaves = [], pages = PdfMark.own(doc), to = new Map();
      for (const [k, i] of PdfDraw.which(v, a.pages).entries()) {
        if (only && !only.includes(i)) continue; const n = v.rep === 'first' ? 0 : v.rep === 'once' ? k : Math.min(k, bp.length - 1); if (!bp[n]) break; const leaf = leaves[n] ||= await PdfDraw.leaf(doc, bp[n]), p = pages[i]; if (+v.make && k === 0) { const { w, h } = PdfMark.view(p), t = v.make * PdfSet.mm, z = (h - t) / h, M = PdfMove.apply(doc, p, { W: w, H: h, k: z, x: (w - w * z) / 2, y: t }); to.set(p.ref, () => ({ ref: p.ref, M })); } if (!leaf.ref) continue; const { w, h, m } = PdfMark.view(p), same = Math.abs(w / h / (leaf.w / leaf.h) - 1) < .04, z = Math.min(w / leaf.w, h / leaf.h), sx = same ? w / leaf.w : z, sy = same ? h / leaf.h : z;
        const look = +v.op < 100 || v.over === 'mult' ? [L.setGraphicsState(p.node.newExtGState('FyGs', doc.context.obj({ Type: 'ExtGState', ca: v.op / 100, CA: v.op / 100, ...(v.over === 'mult' ? { BM: 'Multiply' } : {}) })))] : []; if (look.length) { const st = doc.context.lookup(leaf.ref); if (!st.dict.has(L.PDFName.of('Group'))) st.dict.set(L.PDFName.of('Group'), doc.context.obj({ S: 'Transparency', Type: 'Group' })); }
        PdfSet.as(doc, p, 'Background', !v.over, [L.pushGraphicsState(), L.concatTransformationMatrix(...m), ...look, L.concatTransformationMatrix(sx, 0, 0, -sy, (w - leaf.w * sx) / 2, h - (h - leaf.h * sy) / 2), L.drawObject(p.node.newXObject('FyB', leaf.ref)), L.popGraphicsState()]);
      }
      PdfMove.dests(doc, to); return new Uint8Array(await PdfMark.bytes(doc));
    },
    async run(files, v) { return [PdfDraw.pdf(await this.one(files, v, null), PdfDraw.name(files[0], 'on letterhead'))]; }
  },

  'pdf-flat': {
    title: 'Flatten', sub: 'Answers, comments and marks become part of the page, so nobody can change them.', takes: 'pdf', many: true, sample: 0, go: 'Flatten',
    fields: [{ id: 'what', type: 'pick', label: 'Make part of the page', options: [['all', 'Everything'], ['form', 'Only the form answers'], ['notes', 'Only comments and marks'], ['pic', 'The whole page, as a picture']], hint: v => ({ all: 'Links keep working.', form: 'Comments can still be opened and answered.', notes: 'The form can still be filled in.', pic: 'Nothing on the page can be picked up or changed. The file is larger, and its words can still be searched.' }[v.what]) }],
    async run(files, v, { say }) {
      const out = []; let n = 0; const none = [];
      for (const [q, f] of files.entries()) {
        await say(f.name, q / files.length); if (v.what === 'pic') { const p = await PdfCut.photos(f.bytes, { say: (t, x) => say(t, (q + x) / files.length) }); n += p.n; out.push(PdfDraw.pdf(p.bytes, PdfDraw.name(f, 'flat'))); continue; }
        const r = await PdfMark.flatten(f.bytes, v.what); n += r.done; if (r.done) out.push(PdfDraw.pdf(r.bytes, PdfDraw.name(f, 'flat'))); else none.push(f.name);
      }
      return { files: out, note: `${v.what === 'pic' ? `${PdfJobs.s(n, 'page')} ${n === 1 ? 'is a picture' : 'are pictures'} now.` : n ? `${PdfJobs.s(n, 'item')} ${n === 1 ? 'was' : 'were'} drawn into the pages.` : `There ${v.what === 'form' ? 'are no form answers' : v.what === 'notes' ? 'are no comments or marks' : 'are no answers, comments or marks'} to flatten.`}${n && none.length ? ` Nothing to do in ${PdfJobs.list(none)}.` : ''}` };
    }
  }
});

/* =========================================================
   Colours
   ========================================================= */
/** Changes the colours in the orders themselves, so words stay words and lines stay sharp. */
const PdfHue = {
  N: s => PdfOps.lib.PDFName.of(s),
  luma: (r, g, b) => r * .299 + g * .587 + b * .114,
  /** How a colour comes out. r, g, b from 0 to 1. */
  map(r, g, b, v) {
    const n = this.luma(r, g, b); if (v.to === 'grey') return [n]; if (v.to === 'bw') return [n * 255 > v.at ? 1 : 0];
    // For the dark: light and dark change places, and the colour keeps its name.
    const hi = Math.max(r, g, b), lo = Math.min(r, g, b), l = (hi + lo) / 2, d = hi - lo, s = d ? d / (1 - Math.abs(2 * l - 1) || 1) : 0, L2 = Math.max(d > .3 && l < .6 ? .64 : 0, .09 + (1 - l) * .82), h = !d ? 0 : hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4, c = (1 - Math.abs(2 * L2 - 1)) * Math.min(1, s) * .85, x = c * (1 - Math.abs(h % 2 - 1)), m = L2 - c / 2; return [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h) % 6].map(q => q + m);
  },
  say(c, big) { return `${c.map(PdfInk.num).join(' ')} ${c.length === 1 ? big ? 'G' : 'g' : big ? 'RG' : 'rg'}`; },
  /** A kind of colour as a way to turn its numbers into red, green and blue. null when it is a pattern. */
  space(doc, res, name) {
    const L = PdfOps.lib, N = this.N, one = cs => {
      if (cs instanceof L.PDFName) { const k = cs.asString().slice(1); if (/^(DeviceRGB|RGB|CalRGB)$/.test(k)) return a => a; if (/^(DeviceGray|G|CalGray)$/.test(k)) return ([g]) => [g, g, g]; if (/^(DeviceCMYK|CMYK)$/.test(k)) return ([c, m, y, q]) => [(1 - c) * (1 - q), (1 - m) * (1 - q), (1 - y) * (1 - q)]; if (k === 'Pattern') return null; const own = res?.lookup?.(N('ColorSpace'))?.lookup?.(cs); return own ? one(own) : undefined; }
      if (!(cs instanceof L.PDFArray)) return undefined; const k = cs.lookup(0)?.asString?.().slice(1); if (k === 'ICCBased') return one(N({ 1: 'DeviceGray', 3: 'DeviceRGB', 4: 'DeviceCMYK' }[cs.lookup(1)?.dict?.lookup(N('N'))?.asNumber?.()] || 'DeviceRGB')); if (/^Cal/.test(k)) return one(N(k === 'CalGray' ? 'DeviceGray' : 'DeviceRGB')); if (k === 'Lab') return ([l]) => [l / 100, l / 100, l / 100]; if (k === 'Pattern') return null;
      if (k === 'Separation' || k === 'DeviceN') { const base = one(cs.lookup(2)), f = cs.lookup(3), d = f?.dict || f, nums = q => d?.lookup?.(N(q))?.asArray?.().map(v => doc.context.lookup(v).asNumber()), a = nums('C0') || [0], b = nums('C1'); if (base && b && d.lookup(N('FunctionType'))?.asNumber?.() === 2) { const e = d.lookup(N('N'))?.asNumber?.() || 1; return ([t]) => base(b.map((v, i) => (a[i] || 0) + t ** e * (v - (a[i] || 0)))); } return t => { const q = 1 - Math.min(1, t.reduce((x, y) => x + y, 0)) * .85; return [q, q, q]; }; }
      if (k === 'Indexed') { const base = one(cs.lookup(1)), look = cs.lookup(3), b = look instanceof L.PDFRawStream ? L.decodePDFRawStream(look).decode() : look?.asBytes?.(), inner = cs.lookup(1), n = base && (inner instanceof L.PDFName ? /CMYK/.test(inner.asString()) ? 4 : /Gray/.test(inner.asString()) ? 1 : 3 : inner.lookup?.(1)?.dict?.lookup(N('N'))?.asNumber?.() || 3); return base && b ? ([i]) => base(Array.from(b.subarray(i * n, i * n + n), v => v / 255)) : undefined; }
      return undefined;
    }; return one(name);
  },
  orders(doc, bytes, res, v, page) {
    const L = PdfOps.lib, bits = [], list = PdfInk.orders(bytes), T = s => Uint8Array.from(` ${s} `, c => c.charCodeAt(0)); let at = 0, f = null, S = null; const past = [], out = (o, s) => { bits.push(bytes.subarray(at, o.a), T(s)); at = o.b; }; if (page) bits.push(T(`${this.say(this.map(0, 0, 0, v))} ${this.say(this.map(0, 0, 0, v), true)}`));
    const fix = (o, rgb, big) => out(o, this.say(this.map(...rgb.map(x => Math.min(1, Math.max(0, x || 0))), v), big));
    for (const o of list) {
      const a = o.args.filter(x => typeof x === 'number');
      switch (o.op) {
        case 'q': past.push([f, S]); break; case 'Q': if (past.length) [f, S] = past.pop(); break;
        case 'g': case 'G': fix(o, [a[0], a[0], a[0]], o.op === 'G'); break; case 'rg': case 'RG': fix(o, a, o.op === 'RG'); break; case 'k': case 'K': fix(o, [(1 - a[0]) * (1 - a[3]), (1 - a[1]) * (1 - a[3]), (1 - a[2]) * (1 - a[3])], o.op === 'K'); break;
        case 'cs': case 'CS': { const big = o.op === 'CS', s = this.space(doc, res, this.N(o.args[0]?.name || '')); if (big) S = s; else f = s; if (s) fix(o, [0, 0, 0], big); break; }
        case 'sc': case 'scn': case 'SC': case 'SCN': { const big = /S/.test(o.op), s = big ? S : f; if (s) fix(o, s(a), big); break; }
      }
    }
    bits.push(bytes.subarray(at)); const all = new Uint8Array(bits.reduce((n, b) => n + b.length, 0)); let p = 0; for (const b of bits) { all.set(b, p); p += b.length; } return all;
  },
  /** A picture inside the file, in the new colours. */
  async picture(doc, ref, x, v, big) {
    const L = PdfOps.lib, N = this.N, d = x.dict, num = k => d.lookup(N(k))?.asNumber?.() || 0, W = num('Width'), H = num('Height'); if (!W || !H || d.lookup(N('ImageMask')) === L.PDFBool.True) return; const soft = d.lookup(N('SMask')); if (v.to === 'dark' && !big && !(soft instanceof L.PDFRawStream)) return;
    const z = Math.min(1, Math.sqrt((v.to === 'bw' ? 2e7 : 9e6) / (W * H))), w = Math.max(1, Math.round(W * z)), h = Math.max(1, Math.round(H * z)), c = await PdfCompress.bitmap(doc, x, w, h), g = c.getContext('2d'), im = g.getImageData(0, 0, w, h), a = im.data; let next;
    // Ink on nothing, like a signature or words drawn by a phone, has to turn light. A cut-out photo stays.
    if (v.to === 'dark' && !big) { const m = (await PdfCompress.bitmap(doc, soft, w, h)).getContext('2d').getImageData(0, 0, w, h).data; let n = 0, ink = 0; for (let i = 0; i < a.length; i += 4) if (m[i] > 100) { n++; if (this.luma(a[i], a[i + 1], a[i + 2]) < 110) ink++; } if (!n || ink < n * .8) return; }
    if (v.to === 'bw') { const row = Math.ceil(w / 8), bits = new Uint8Array(row * h); for (let y = 0; y < h; y++) for (let q = 0; q < w; q++) { const i = (y * w + q) * 4; if (this.luma(a[i], a[i + 1], a[i + 2]) > v.at) bits[y * row + (q >> 3)] |= 128 >> (q & 7); } next = doc.context.flateStream(bits, { Type: 'XObject', Subtype: 'Image', Width: w, Height: h, ColorSpace: 'DeviceGray', BitsPerComponent: 1 }); }
    else { for (let i = 0; i < a.length; i += 4) { const n = this.luma(a[i], a[i + 1], a[i + 2]); a[i] = a[i + 1] = a[i + 2] = v.to === 'dark' ? 23 + (255 - n) * .82 : n; } g.putImageData(im, 0, 0); next = doc.context.stream(new Uint8Array(await (await canvasBlob(c, 'image/jpeg', .85)).arrayBuffer()), { Type: 'XObject', Subtype: 'Image', Width: w, Height: h, ColorSpace: 'DeviceRGB', BitsPerComponent: 8, Filter: 'DCTDecode' }); }
    for (const k of ['SMask', 'Mask', 'OC']) { const m = d.get(N(k)); if (m && !(k === 'Mask' && doc.context.lookup(m) instanceof L.PDFArray)) next.dict.set(N(k), m); } doc.context.assign(ref, next);
  },
  async file(bytes, v, say = async () => {}) {
    const L = PdfOps.lib, N = this.N, doc = await PdfMark.load(bytes), pages = PdfMark.own(doc), photos = [];
    if (v.to === 'cream') { for (const p of pages) { const { w, h, m } = PdfMark.view(p); PdfDraw.put(doc, p, [L.pushGraphicsState(), L.concatTransformationMatrix(...m), L.setGraphicsState(p.node.newExtGState('FyGs', doc.context.obj({ Type: 'ExtGState', BM: 'Multiply' }))), L.setFillingRgbColor(1, .955, .85), L.rectangle(0, 0, w, h), L.fill(), L.popGraphicsState()]); } return { bytes: new Uint8Array(await PdfMark.bytes(doc)), photos }; }
    // A picture that fills the page is a scan, and a scan is paper too.
    const big = new Set(); for (const p of pages) { const { w, h } = PdfMark.view(p); let got; try { got = PdfInk.walk(doc, p); } catch { continue; } for (const q of got.pics) if (q.box[2] * q.box[3] > w * h * .5) big.add(q.ref); }
    const all = [...doc.context.enumerateIndirectObjects()], masks = new Set(); for (const [, o] of all) if (o instanceof L.PDFRawStream) { const s = o.dict.get(N('SMask')); if (s) masks.add(s); const q = o.dict.get(N('Mask')); if (q instanceof L.PDFRef) masks.add(q); }
    for (const [i, p] of pages.entries()) { await say(`Page ${i + 1}`, i / pages.length * .5); const b = PdfInk.pageBytes(doc, p); p.node.set(N('Contents'), doc.context.register(doc.context.flateStream(this.orders(doc, b, p.node.Resources(), v, true)))); if (v.to === 'dark') { const q = p.getCropBox(); PdfDraw.put(doc, p, [L.pushGraphicsState(), L.setFillingRgbColor(.09, .09, .09), L.rectangle(q.x, q.y, q.width, q.height), L.fill(), L.popGraphicsState()], true); } }
    let k = 0; for (const [ref, o] of all) {
      if (!(o instanceof L.PDFRawStream)) continue; const sub = o.dict.lookup(N('Subtype'));
      if (sub === N('Form') || o.dict.lookup(N('PatternType'))?.asNumber?.() === 1) { try { const next = this.orders(doc, L.decodePDFRawStream(o).decode(), o.dict.lookup(N('Resources')), v, false), keep = {}; for (const [q, x] of o.dict.entries()) if (!/^\/(Length|Filter|DecodeParms)$/.test(q.asString())) keep[q.asString().slice(1)] = x; doc.context.assign(ref, doc.context.flateStream(next, keep)); } catch (err) { console.warn(err); } }
      else if (sub === N('Image') && !masks.has(ref)) { await say(`Picture ${++k}`, .55); try { await this.picture(doc, ref, o, v, big.has(ref)); } catch (err) { console.warn('A picture was left', err); } }
    }
    PdfMark.prune(doc); let out = new Uint8Array(await PdfMark.bytes(doc));
    // Look at each page: one that still has colour, or did not turn dark, is done as a picture.
    const pdf = await PdfView.open(out.slice()), src = await PdfView.open(bytes.slice()); try {
      const bad = []; for (let i = 0; i < pages.length; i++) { if (i % 5 === 0) await say(`Checking page ${i + 1}`, .7 + i / pages.length * .25); const c = (await PdfView.renderPage(pdf, i + 1, { targetWidth: 160, own: true })).canvas, a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let hue = 0, light = 0; for (let j = 0; j < a.length; j += 4) { if (Math.max(a[j], a[j + 1], a[j + 2]) - Math.min(a[j], a[j + 1], a[j + 2]) > 24) hue++; if (a[j] > 235) light++; } const n = a.length / 4; if (v.to === 'dark' ? light > n * .5 : hue > n * .002) bad.push(i); }
      if (bad.length) { const d = await PdfMark.load(out); PdfMark.own(d); for (const i of bad) { await this.photo(d, i, src, v); photos.push(i + 1); } PdfMark.prune(d); out = new Uint8Array(await PdfMark.bytes(d)); }
    } finally { PdfView.close(pdf); PdfView.close(src); } return { bytes: out, photos };
  },
  async photo(doc, i, src, v) { await PdfCut.photo(doc, i, src, [], { colour: '#000000', dpi: 180, change: (g, w, h) => { const im = g.getImageData(0, 0, w, h), a = im.data; for (let j = 0; j < a.length; j += 4) { const n = this.luma(a[j], a[j + 1], a[j + 2]); a[j] = a[j + 1] = a[j + 2] = v.to === 'bw' ? n > v.at ? 255 : 0 : v.to === 'dark' ? 23 + (255 - n) * .82 : n; } g.putImageData(im, 0, 0); } }); }
};

ToolKit.add({
  'pdf-colours': {
    title: 'Black and white', sub: 'Saves coloured ink, or makes a copy that is easier on the eyes.', takes: 'pdf', many: true, sample: 1,
    fields: [{ id: 'to', type: 'pick', label: 'Make it', options: [['grey', 'Grey'], ['bw', 'Only black and white'], ['dark', 'Light words on dark'], ['cream', 'Cream paper']], hint: v => ({ grey: 'For a printer without colour.', bw: 'The smallest file for a scan, and the sharpest for a fax or an office form.', dark: 'For reading at night. Photos stay as they are.', cream: 'Softer than white, for long reading.' }[v.to]) }, { id: 'at', type: 'range', label: 'Darker or lighter', min: 60, max: 230, value: 150, say: n => n < 120 ? 'Lighter' : n > 180 ? 'Darker' : 'Usual', when: v => v.to === 'bw' }],
    async run(files, v, { say, sample }) { const out = [], pics = []; for (const [i, f] of (sample ? files.slice(0, 1) : files).entries()) { const r = await PdfHue.file(f.bytes, v, (t, p) => say(t, (i + p) / files.length)); if (r.photos.length) pics.push(`page ${PdfJobs.span(r.photos)}${files.length > 1 ? ` of ${f.name}` : ''}`); out.push(PdfDraw.pdf(r.bytes, PdfDraw.name(f, { grey: 'grey', bw: 'black and white', dark: 'dark', cream: 'cream' }[v.to]))); } return { files: out, note: pics.length ? `Done as pictures, because their colours could not be changed one by one: ${pics.join(', ')}.` : 'The words are still words: they can be searched, copied and changed.' }; }
  }
});
