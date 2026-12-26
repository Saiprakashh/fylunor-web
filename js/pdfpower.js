/* Fylunor — Tools → PDF: the everyday jobs.
 *
 * Every one of them is a ToolKit tool (js/toolkit.js): choose the files, set it up
 * while looking at the result, then keep, share or download. Signing is in
 * js/pdfsign.js, forms in js/pdfform.js, and changing words in js/pdfedit.js.
 *
 * Nothing here changes the file it was given.
 */

/* =========================================================
   A smaller PDF whose words stay words
   ========================================================= */
Object.assign(PdfCompress, {
  /**
   * Only the pictures inside are made smaller. The words and lines stay as sharp
   * as they were, which drawing every page again as a photo cannot do.
   */
  async pictures(bytes, { dpi = 150, quality = .72, grey = false, say = async () => {} } = {}) {
    const L = PdfOps.lib, N = s => L.PDFName.of(s), doc = await PdfMark.load(bytes), ctx = doc.context, use = new Map(), pages = doc.getPages(); let done = 0;
    /* How large each picture is on paper decides how many dots are worth keeping. */
    for (const p of pages) for (const x of PdfInk.walk(doc, p).pics) { if (!(x.ref instanceof L.PDFRef)) continue; const u = use.get(x.ref) || { x: x.x, w: 0, h: 0 }; u.w = Math.max(u.w, x.wide); u.h = Math.max(u.h, x.high); use.set(x.ref, u); }
    let k = 0;
    for (const [ref, { x, w, h }] of use) {
      await say(`Picture ${++k} of ${use.size}`, k / use.size * .85); const d = x.dict, W = d.lookup(N('Width'))?.asNumber?.() || 0, H = d.lookup(N('Height'))?.asNumber?.() || 0, bits = d.lookup(N('BitsPerComponent'))?.asNumber?.() || 8, mask = d.lookup(N('Mask')), soft = d.lookup(N('SMask'));
      if (!W || !H || W * H < 4000 || bits === 1 || d.lookup(N('ImageMask')) === L.PDFBool.True || mask instanceof L.PDFArray || soft?.dict?.has(N('Matte')) || !(w > 0 && h > 0)) continue;
      const z = Math.min(1, Math.max(w / 72 * dpi / W, h / 72 * dpi / H)), cw = Math.max(1, Math.round(W * z)), ch = Math.max(1, Math.round(H * z)); let c;
      try { c = await this.bitmap(doc, x, cw, ch); } catch (err) { console.warn('A picture was left as it is', err); continue; }
      if (grey) c = toGrayCanvas(c); const blob = await canvasBlob(c, 'image/jpeg', quality); if (blob.size > x.contents.length * .92) continue;
      const next = ctx.stream(new Uint8Array(await blob.arrayBuffer()), { Type: 'XObject', Subtype: 'Image', Width: cw, Height: ch, ColorSpace: 'DeviceRGB', BitsPerComponent: 8, Filter: 'DCTDecode' }); for (const key of ['SMask', 'Mask', 'Interpolate', 'OC']) { const v = d.get(N(key)); if (v) next.dict.set(N(key), v); }
      ctx.assign(ref, next); done++;
    }
    PdfMark.prune(doc); return { bytes: new Uint8Array(await PdfMark.bytes(doc)), done, all: use.size };
  },
  /** One picture of a PDF on a canvas of the size asked for. */
  async bitmap(doc, x, w, h) {
    const L = PdfOps.lib, N = s => L.PDFName.of(s), d = x.dict, f = d.lookup(N('Filter')), one = f instanceof L.PDFArray ? f.size() === 1 && f.lookup(0) : f, cs = d.lookup(N('ColorSpace')), plain = cs === N('DeviceRGB') || cs === N('DeviceGray') || (cs instanceof L.PDFArray && cs.lookup(0) === N('ICCBased') && [1, 3].includes(cs.lookup(1)?.dict?.lookup(N('N'))?.asNumber?.())), c = Pic.canvas(w, h), g = c.getContext('2d');
    if (one === N('DCTDecode') && plain && !d.has(N('Decode'))) { const im = await createImageBitmap(new Blob([x.contents], { type: 'image/jpeg' }), { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' }); g.drawImage(im, 0, 0); im.close?.(); return c; }
    // Every other way of keeping a picture is left to pdf.js: a page with nothing else on it.
    const W = d.lookup(N('Width')).asNumber(), H = d.lookup(N('Height')).asNumber(), solo = await L.PDFDocument.create(), p = solo.addPage([W, H]), copy = L.PDFObjectCopier.for(doc.context, solo.context).copy(x); for (const k of ['SMask', 'Mask']) copy.dict.delete(N(k));
    p.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(W, 0, 0, H, 0, 0), L.drawObject(p.node.newXObject('P', solo.context.register(copy))), L.popGraphicsState());
    const pdf = await PdfView.open(new Uint8Array(await solo.save())); try { const got = (await PdfView.renderPage(pdf, 1, { targetWidth: Math.max(w, Math.min(W, w * 2)) })).canvas; g.imageSmoothingQuality = 'high'; g.drawImage(got, 0, 0, w, h); return c; } finally { PdfView.close(pdf); }
  },
  LEVELS: { same: null, good: { dpi: 170, quality: .78 }, small: { dpi: 120, quality: .58 }, least: { dpi: 84, quality: .38 } },
  /** @returns { bytes, how } — the smallest honest result for a level. Never larger than what came in. */
  async level(bytes, id, { grey = false, say = async () => {}, quick = false } = {}) {
    let best = bytes, how = ''; const took = (b, h) => { if (b.length < best.length) { best = b; how = h; } };
    const tight = async b => { if (quick) return b; try { return new Uint8Array(await (await this.lossless(b)).arrayBuffer()); } catch { return b; } };
    if (id === 'same') { await say('Packing it tighter', .4); took(await tight(bytes), 'same'); return { bytes: best, how }; }
    const p = await this.pictures(bytes, { ...this.LEVELS[id], grey, say }); if (p.done || grey) took(await tight(p.bytes), 'pictures'); else took(await tight(bytes), 'same');
    if (id === 'least' && !quick) {                  // the last resort: the whole page as one photo
      const r = new Uint8Array(await (await this.rebuild(bytes, { dpi: 92, quality: .4, grayscale: grey, onProgress: x => say(x.page ? `Page ${x.page} of ${x.pages}` : 'Reading the words', .85) })).arrayBuffer()); if (r.length < best.length * .6) took(await tight(r), 'photo');
    }
    return { bytes: best, how };
  },
  /** Under a size, giving up as little as possible: first nothing at all, then the pictures, then the pages. */
  async under(bytes, top, { grey = false, say = async () => {} } = {}) {
    if (bytes.length <= top && !grey) return { bytes, how: '', ok: true }; let r = await this.level(bytes, 'same', { say }); if (r.bytes.length <= top && !grey) return { ...r, ok: true };
    for (const o of [{ dpi: 220, quality: .85 }, { dpi: 170, quality: .75 }, { dpi: 130, quality: .6 }, { dpi: 96, quality: .45 }]) { const p = await this.pictures(bytes, { ...o, grey, say }); if (!p.done) break; const b = new Uint8Array(await (await this.lossless(p.bytes)).arrayBuffer()); if (b.length < r.bytes.length) r = { bytes: b, how: 'pictures' }; if (b.length <= top) return { ...r, ok: true }; }
    const t = await this.toTarget(bytes, top, { grayscale: grey, onProgress: x => say(x.pages ? `${x.stage} ${x.page} of ${x.pages}` : x.stage, x.progress) }), b = t.blob ? new Uint8Array(await t.blob.arrayBuffer()) : bytes;
    return b.length <= top || b.length < r.bytes.length ? { bytes: b, how: 'photo', ok: b.length <= top } : { ...r, ok: false };
  }
});

const PdfJobs = {
  /** Whether a file carries a digital signature. Any change to it breaks one. */
  signed(b) { const w = [...'/ByteRange'].map(c => c.charCodeAt(0)); for (let i = b.indexOf(47); i >= 0; i = b.indexOf(47, i + 1)) if (w.every((c, k) => b[i + k] === c)) return true; return false; },
  mb: n => humanSize(n),
  s: (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`,
  list(a) { return a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`; },
  /** "3, 4, 5, 9" → "3–5, 9" */
  span(list) { const out = []; for (const n of list) { const l = out[out.length - 1]; if (l && n === l[1] + 1) l[1] = n; else out.push([n, n]); } return out.map(([a, b]) => a === b ? a : `${a}–${b}`).join(', '); },
  /** The words of each page, with where they are. */
  async words(bytes) { const pdf = await PdfView.open(bytes.slice()), out = []; try { for (let i = 1; i <= pdf.numPages; i++) out.push((await PdfView.wordsOn(await pdf.getPage(i))).items.map(t => t.str + (t.hasEOL ? '\n' : '')).join('')); } finally { PdfView.close(pdf); } return out; },
  /** Read a scan's words and put them, unseen, over the picture of them. The page looks the same. */
  async ocr(f, { all = false, most = Infinity, say = async () => {} } = {}) {
    const doc = await PdfMark.load(f.bytes), pdf = await PdfView.open(f.bytes.slice()), L = PdfDraw.L, had = await this.words(f.bytes), todo = had.map((t, i) => all || t.trim().length < 12 ? i : -1).filter(i => i >= 0), list = todo.slice(0, most); let words = 0;
    try {
      for (const [k, i] of list.entries()) {
        await say(`Reading page ${i + 1} (${k + 1} of ${list.length})`, (k + .2) / list.length); const page = doc.getPage(i), { w, h, m } = PdfMark.view(page), c = (await PdfView.renderPage(pdf, i + 1, { targetWidth: Math.min(2400, Math.max(1500, w * 2.9)) })).canvas, got = await OCR.recognize(c), z = w / c.width;
        page.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(...PdfInk.mul([1, 0, 0, -1, 0, h], m)));
        for (const x of got.words || []) { const b = x.bbox, H = (b.y1 - b.y0) * z, t = String(x.text || '').trim(); if (!t || x.confidence < 25 || H < 2) continue; 
          // How big the letters are depends on which ones they are: "on" fills less of a line than "Pay".
          const low = /[gjpqyQ,;()[\]{}|@$]/.test(t), high = /[A-Z0-9bdfhijklt()[\]{}|@$%&/?!"']/.test(t), S = H / (high ? low ? .94 : .73 : low ? .74 : .54), down = low ? S * .21 : 0;
          PdfWords.put(doc, page, `${t} `, b.x0 * z, h - b.y1 * z + down, S, (b.x1 - b.x0) * z * (1 + 1 / Math.max(1, t.length))); words++; }
        page.pushOperators(L.popGraphicsState());
      }
    } finally { PdfView.close(pdf); }
    return { bytes: new Uint8Array(await PdfMark.bytes(doc)), read: list.length, left: todo.length - list.length, words, need: todo.length };
  },
  /** A tool that only chooses a file here, and does its work on a screen of its own. */
  via(title, sub, then, more = {}) { return { title, sub, takes: 'pdf', of: f => f.kind === 'pdf' || f.kind === 'scan', then, sample: 0, ...more }; }
};

/* =========================================================
   Put together, take apart, put in order
   ========================================================= */
ToolKit.add({
  'pdf-merge': {
    title: 'Merge', sub: 'PDFs, photos, Word, Excel and slides, as one PDF.', takes: 'work', many: true, min: 2, sample: 1, go: 'Merge them',
    prepare(job) { job.v.name ||= `${ToolKit.base(job.files[0].name)} and ${job.files.length - 1} more`; },
    fields: job => [
      { type: 'order', label: 'Order' },
      ...(job.files.some(f => f.kind === 'pdf' || f.kind === 'scan') ? [{ id: 'part', type: 'switch', label: 'Only some pages of a file' }] : []),
      { type: 'html', when: v => v.part, html: j => `<div class="tk-row pp-parts">${j.files.map((f, i) => f.bytes ? `<label><span>${esc(f.name)}</span><input class="tk-text" data-own="part" data-i="${i}" value="${esc(f.part || '')}" placeholder="All" aria-label="Pages of ${esc(f.name)}" autocomplete="off"></label>` : '').join('')}<p class="tk-hint">Write pages like 1-3, 5. Empty means all of them.</p></div>` },
      { id: 'size', type: 'pick', label: 'Page size', options: [['', 'As each file is'], ['a4', 'All A4'], ['letter', 'All Letter']] },
      { id: 'mark', type: 'switch', label: 'A bookmark for each file', value: true }, { id: 'toc', type: 'switch', label: 'A list of contents first' }, { id: 'num', type: 'switch', label: 'Number the pages' },
      { id: 'odd', type: 'switch', label: 'Start each file on a right-hand page', hint: 'For printing on both sides' }, { id: 'name', type: 'text', label: 'Name' }
    ],
    typed(job, el) { if (el.dataset.own === 'part') job.files[+el.dataset.i].part = el.value; },
    show: job => Work.strip(job.files.map(f => ({ f, name: f.name }))),
    async run(files, v, { say }) {
      const L = PdfDraw.L, out = await L.PDFDocument.create(), at = [], name = Work.safe(v.name) || 'Merged', paper = PdfDraw.PAPER[v.size]; out.setTitle(name);
      for (const [i, f] of files.entries()) {
        await say(f.name, i / files.length * .9); const bytes = new Uint8Array(await Work.pdf(f)).slice(), src = await PdfDraw.flat({ bytes }), n = src.getPageCount(), list = v.part && f.part?.trim() && f.bytes ? PdfDraw.pages(f.part, n) : src.getPageIndices(), start = () => out.getPageCount();
        if (v.odd && start() % 2) { const p = out.getPage(start() - 1); out.addPage([p.getWidth(), p.getHeight()]); }
        const from = start(); at.push({ t: ToolKit.base(f.name), at: from, lvl: 0 }); for (const b of PdfDraw.outline(src)) { const k = list.indexOf(b.at); if (k >= 0) at.push({ t: b.t, at: from + k, lvl: b.lvl + 1 }); }
        if (paper) for (const k of list) { const leaf = await PdfDraw.leaf(out, src.getPage(k)), [W, H] = leaf.w > leaf.h ? [paper[1], paper[0]] : paper; PdfDraw.lay(out.addPage([W, H]), leaf, { x: 0, y: 0, w: W, h: H }); } else for (const p of await out.copyPages(src, list)) out.addPage(p);
      }
      if (v.toc) {
        const tops = at.filter(x => !x.lvl), list = more => `<h1 class="title">Contents</h1><table class="plain"><colgroup><col style="width:86%"><col style="width:14%"></colgroup><tbody>${tops.map(x => `<tr><td>${esc(x.t)}</td><td style="text-align:right">${x.at + 1 + more}</td></tr>`).join('')}</tbody></table>`, spec = { numbers: false }; let n = await DocPdf.count(list(1), spec); if (v.odd && n % 2) n++;
        const front = await L.PDFDocument.load(await DocPdf.build(list(n), spec, name)), pages = await out.copyPages(front, front.getPageIndices()); pages.forEach((p, i) => out.insertPage(i, p)); if (pages.length < n) out.insertPage(pages.length, PdfDraw.A4); for (const x of at) x.at += n;
      }
      if (v.mark) PdfDraw.setOutline(out, at); let bytes = await out.save(); if (v.num) bytes = await PdfMark.number(new Uint8Array(bytes), { look: 'of' });
      return { files: [PdfDraw.pdf(bytes, `${name}.pdf`)], note: `${PdfJobs.s(files.length, 'file')}, ${PdfJobs.s(out.getPageCount(), 'page')}.` };
    }
  },

  'pdf-organise': {
    title: 'Organise', sub: 'Move, turn, copy, add and take out pages.', takes: 'pdf', sample: 0,
    own(job) {
      const b = PdfBoard.start(job); b.chose = b.changed = () => this.bar(job);
      ToolKit.show(`${ToolKit.head(this.title, job.files[0].name)}
        <div class="tk-chips pb-pick">${[['all', 'All'], ['odd', 'Odd'], ['even', 'Even'], ['turned', 'Swap'], ['none', 'None']].map(([o, l]) => `<button class="chip" data-tk="own" data-o="${o}">${l}</button>`).join('')}</div>
        ${PdfBoard.html()}
        <div class="pp-tools pb-tools" role="toolbar" aria-label="Pages">${[['undo', 'i-undo', 'Undo'], ['left', 'i-turn-l', 'Left'], ['right', 'i-turn-r', 'Right'], ['copy', 'i-copy', 'Copy'], ['blank', 'i-blank', 'Blank'], ['add', 'i-plus', 'Add'], ['delete', 'i-trash', 'Delete']].map(([o, ic, l]) => `<button type="button" data-tk="own" data-o="${o}">${icon(ic)}<span>${l}</span></button>`).join('')}</div>
        <div class="tk-foot is-held"><button class="btn btn-primary" data-tk="make">Save the new order</button></div>`);
      PdfBoard.paint(job, { grip: true }); this.bar(job);
    },
    bar(job) {
      const b = job.board, n = b.on.size, say = $('#pb-say'); if (!say) return; say.textContent = n ? `${PdfJobs.s(n, 'page')} chosen of ${b.cards.length}` : `${PdfJobs.s(b.cards.length, 'page')}. Tap to choose, or hold the dots to move.`;
      $$('.pb-tools button').forEach(x => { x.disabled = x.dataset.o === 'undo' ? !b.past.length : ['left', 'right', 'copy', 'delete'].includes(x.dataset.o) && !n; });
    },
    async act(job, o) {
      const b = job.board, c = b.cards, on = b.on, draw = () => { PdfBoard.paint(job, { grip: true }); this.bar(job); };
      const pick = { all: () => true, none: () => false, odd: (_, i) => i % 2 === 0, even: (_, i) => i % 2 === 1, turned: x => !on.has(x) }[o]; if (pick) { b.on = new Set(c.filter(pick)); return draw(); }
      if (o === 'undo') { PdfBoard.undo(job); return draw(); }
      if (o === 'delete' && on.size === c.length) return toast('A PDF needs at least one page');
      let more = null; const last = Math.max(-1, ...c.map((x, i) => on.has(x) ? i : -1)), at = last < 0 ? c.length : last + 1;
      if (o === 'add') {
        const got = await pickFile('.pdf,application/pdf,image/*', true); if (!got?.length || job !== ToolKit.job) return; more = [];
        for (const f of got) { let bytes; if (/^image\//.test(f.type)) { const p = await ToolKit.png(f), d = await PdfDraw.L.PDFDocument.create(), im = await d.embedPng(p.bytes), k = Math.min(595 / p.w, 842 / p.h); d.addPage([p.w * k, p.h * k]).drawImage(im, { x: 0, y: 0, width: p.w * k, height: p.h * k }); bytes = new Uint8Array(await d.save()); } else { bytes = new Uint8Array(await f.arrayBuffer()); if (PdfSec.isEncrypted(bytes)) { toast(`${f.name} has a password. Take it off first, with Remove password.`); continue; } } const n = (await PdfMark.load(bytes)).getPageCount(); b.files.push({ bytes, name: f.name, n }); for (let i = 0; i < n; i++) more.push({ f: b.files.length - 1, from: i, turn: 0 }); }
        if (!more.length) return;
      }
      PdfBoard.keep(job);
      if (o === 'left' || o === 'right') for (const x of on) x.turn = (x.turn + (o === 'left' ? 270 : 90)) % 360;
      if (o === 'copy') b.cards = c.flatMap(x => on.has(x) ? [x, { ...x }] : [x]);
      if (o === 'delete') { b.cards = c.filter(x => !on.has(x)); on.clear(); }
      if (o === 'blank') more = [{ blank: true, like: c[Math.max(0, at - 1)]?.f === 0 ? c[Math.max(0, at - 1)].from : 0, turn: 0 }];
      if (more) { b.cards.splice(at, 0, ...more); b.on = new Set(more); toast(`${PdfJobs.s(more.length, 'page')} added ${last < 0 ? 'at the end' : `after page ${at}`}`); }
      draw();
    },
    async run([f], v, { say }) { const job = ToolKit.job, b = job.board; await say('Putting the pages in order', .4); if (!b.files.some((x, i) => i) && b.cards.length === f.pages && b.cards.every((c, i) => c.from === i && !c.turn && !c.blank)) return { files: [], note: 'The pages are as they were. Move, turn or take out a page first.' }; const bytes = await PdfBoard.build(job); return { files: [PdfDraw.pdf(bytes, PdfDraw.name(f, 'sorted'))], note: `${PdfJobs.s(b.cards.length, 'page')}.` }; }
  },

  'pdf-split': {
    title: 'Split', sub: 'Take pages out, or cut one PDF into many.', takes: 'pdf', sample: 0, each: true, autoGo: 'Split them all',
    autoFields: () => [{ id: 'by', type: 'pick', label: 'How', options: [['n', 'Every few pages'], ['take', 'Take pages out'], ['range', 'My ranges'], ['odd', 'Odd and even'], ['word', 'Where a word is'], ['mark', 'At bookmarks'], ['blank', 'At blank pages'], ['size', 'By size']], hint: v => ({ word: 'A new file starts on every page that has these words.', blank: 'Every blank page ends one file and starts the next.', mark: 'Every main bookmark starts a new file.', range: 'Each part between commas becomes a file.', odd: 'Two files: pages 1, 3, 5 and pages 2, 4, 6.' })[v.by] || '' },
      { id: 'n', type: 'number', label: 'Pages in each file', min: 1, max: 999, value: 1, when: v => v.by === 'n' }, { id: 'pages', type: 'text', label: 'Pages', value: '1', placeholder: '1-3, 5', when: v => v.by === 'take' }, { id: 'range', type: 'text', label: 'Ranges', value: '1-2, 3-', placeholder: '1-3, 4-8, 9-', when: v => v.by === 'range' }, { id: 'word', type: 'text', label: 'Words that start a new file', placeholder: 'Invoice no', when: v => v.by === 'word' }, { id: 'mb', type: 'number', label: 'Largest file, in MB', min: 1, max: 500, value: 5, when: v => v.by === 'size' }],
    async auto(f, v, ctx) {
      const job = ToolKit.job, base = ToolKit.base(f.name); if (v.by === 'take') { const list = PdfDraw.pages(v.pages, f.pages); return [PdfDraw.pdf(await PdfMark.pick(f.bytes, list, f.doc), `${base} page${list.length > 1 ? 's' : ''} ${PdfJobs.span(list.map(i => i + 1)).replace(/–/g, '-').slice(0, 60)}.pdf`)]; }
      job.outline = PdfDraw.outline(f.doc).filter(x => !x.lvl); job.cuts = new Set(); const p = this.parts(job); if (p && p.length < (v.by === 'range' ? 1 : 2)) return { files: [], note: v.by === 'mark' ? 'It has no bookmarks to split at.' : 'It is too short to split like this.' };
      const got = await this.run([f], v, ctx); return Array.isArray(got) ? got.map(x => x.name.startsWith(base) ? x : { ...x, name: `${base} ${x.name}` }) : got;
    },
    WAYS: [['take', 'Take pages out'], ['cut', 'Cut where I tap'], ['n', 'Every few pages'], ['range', 'My ranges'], ['mark', 'At bookmarks'], ['word', 'Where a word is'], ['blank', 'At blank pages'], ['odd', 'Odd and even'], ['size', 'By size']],
    own(job) {
      const b = PdfBoard.start(job), v = job.v; v.by ||= 'take'; v.n ||= 2; v.range ||= '1-2, 3-'; v.mb ||= 5; job.cuts ||= new Set(); job.outline ??= PdfDraw.outline(job.files[0].doc).filter(x => !x.lvl); const [f] = job.files, w = v.by;
      b.tap = w === 'cut' ? (_, i) => { if (i < b.cards.length - 1) job.cuts.has(i) ? job.cuts.delete(i) : job.cuts.add(i); this.paint(job); } : w === 'take' ? null : () => {}; b.chose = () => this.say(job);
      ToolKit.show(`${ToolKit.head(this.title, `${f.name} · ${PdfJobs.s(f.pages, 'page')}`)}
        <div class="tk-chips pb-pick" role="group" aria-label="How to split">${this.WAYS.filter(([k]) => k !== 'mark' || job.outline.length > 1).map(([k, l]) => `<button class="chip${k === w ? ' on' : ''}" data-tk="own" data-o="by" data-v="${k}" aria-pressed="${k === w}">${l}</button>`).join('')}</div>
        <div class="pb-how">${{
          take: `<div class="tk-chips">${[['all', 'All'], ['odd', 'Odd'], ['even', 'Even'], ['turned', 'Swap'], ['none', 'None']].map(([o, l]) => `<button class="chip" data-tk="own" data-o="${o}">${l}</button>`).join('')}</div>`,
          n: `<label class="pb-ask">Pages in each file <input class="num-input" type="number" inputmode="numeric" min="1" max="999" data-own="n" value="${v.n}"></label>`,
          range: `<input class="tk-text" data-own="range" value="${esc(v.range)}" placeholder="1-3, 4-8, 9-" aria-label="Ranges, one file for each"><p class="tk-hint">Each part between commas becomes a file.</p>`,
          size: `<label class="pb-ask">Largest file, in MB <input class="num-input" type="number" inputmode="decimal" min="0.1" step="0.1" data-own="mb" value="${v.mb}"></label>`,
          word: `<input class="tk-text" data-own="word" value="${esc(v.word || '')}" placeholder="Invoice no" aria-label="Word that starts a new file"><p class="tk-hint">A new file starts on every page that has these words, for bills or letters scanned in one go.</p>`,
          odd: '<p class="tk-hint">Two files: pages 1, 3, 5 and pages 2, 4, 6.</p>', blank: '<p class="tk-hint">Every blank page ends one file and starts the next. The blank pages are left out.</p>', cut: '<p class="tk-hint">Tap a page to cut after it. Tap it again to join.</p>', mark: ''
        }[w]}</div>
        ${PdfBoard.html()}
        ${w === 'take' ? `<div class="opt-row"><div style="flex:1"><div class="t">Each page as its own file</div></div><button class="switch${v.each ? ' on' : ''}" role="switch" aria-checked="${Boolean(v.each)}" aria-label="Each page as its own file" data-tk="own" data-o="each"><i></i></button></div><div class="opt-row"><div style="flex:1"><div class="t">Give me the other pages too</div><div class="d">As a second file</div></div><button class="switch${v.rest ? ' on' : ''}" role="switch" aria-checked="${Boolean(v.rest)}" aria-label="Give me the other pages too" data-tk="own" data-o="rest"><i></i></button></div>` : ''}
        <div class="tk-foot is-held"><button class="btn btn-primary" data-tk="make" id="pb-go">Split</button></div>`);
      this.paint(job);
    },
    /** Which file each page will go to, where that is known without reading the pages. */
    parts(job) {
      const { v, files: [f] } = job, n = f.pages, all = Array.from({ length: n }, (_, i) => i), by = v.by; if (by === 'cut') { const out = [[]]; for (const i of all) { out[out.length - 1].push(i); if (job.cuts.has(i) && i < n - 1) out.push([]); } return out; }
      if (by === 'n') { const k = Math.max(1, Math.round(v.n) || 1), out = []; for (let i = 0; i < n; i += k) out.push(all.slice(i, i + k)); return out; }
      if (by === 'range') try { return v.range.split(/[,;]+/).filter(s => s.trim()).map(s => PdfDraw.pages(s.trim(), n)); } catch { return []; }
      if (by === 'odd') return [all.filter(i => i % 2 === 0), all.filter(i => i % 2)].filter(p => p.length);
      if (by === 'mark') { const at = [...new Set([0, ...job.outline.map(b => b.at)])].sort((a, b) => a - b); return at.map((a, i) => all.slice(a, at[i + 1] ?? n)); }
      return null;
    },
    paint(job) {
      const parts = this.parts(job), of = new Map(); parts?.forEach((p, k) => p.forEach(i => { if (!of.has(i)) of.set(i, k); })); const cut = job.v.by === 'cut';
      PdfBoard.paint(job, { mark: parts ? (c, i) => { const k = of.get(i); return { cls: k === undefined ? 'is-out' : `is-part p${k % 6}`, badge: k === undefined ? '' : `File ${k + 1}`, say: k === undefined ? 'left out' : `file ${k + 1}`, after: cut && job.cuts.has(i) ? '<span class="pb-cut" aria-hidden="true"></span>' : '' }; } : null }); this.say(job, parts);
    },
    say(job, parts = this.parts(job)) {
      const n = job.board.on.size, go = $('#pb-go'), take = job.v.by === 'take', el = $('#pb-say'); if (!el) return; el.textContent = take ? n ? `Page${n === 1 ? '' : 's'} ${PdfJobs.span(this.chosen(job))}` : 'Tap the pages you want.' : parts ? `${PdfJobs.s(parts.length, 'file')} will be made.` : '';
      go.disabled = take ? !n : parts ? parts.length < (job.v.by === 'range' ? 1 : 2) : false; go.textContent = take ? n ? `Take out ${PdfJobs.s(n, 'page')}` : 'Choose pages' : parts ? `Make ${PdfJobs.s(parts.length, 'file')}` : 'Split';
    },
    chosen: job => job.board.cards.map((c, i) => job.board.on.has(c) ? i + 1 : 0).filter(Boolean),
    typed(job, el) { const k = el.dataset.own; job.v[k] = el.type === 'number' ? +el.value || 0 : el.value; clearTimeout(this.wait); this.wait = setTimeout(() => job === ToolKit.job && $('#pb-grid') && this.paint(job), 250); },
    act(job, o, el) {
      const b = job.board, pick = { all: () => true, none: () => false, odd: (_, i) => i % 2 === 0, even: (_, i) => i % 2 === 1, turned: x => !b.on.has(x) }[o]; if (pick) { b.on = new Set(b.cards.filter(pick)); return this.paint(job); }
      if (o === 'by') job.v.by = el.dataset.v; else job.v[o] = !job.v[o]; const at = $('#pb-grid').scrollTop; this.own(job); $('#pb-grid').scrollTop = at;
    },
    async run([f], v, { say }) {
      const job = ToolKit.job, base = ToolKit.base(f.name), all = Array.from({ length: f.pages }, (_, i) => i), make = async (list, name) => PdfDraw.pdf(await PdfMark.pick(f.bytes, list, f.doc), `${name}.pdf`);
      if (v.by === 'take') {
        const list = this.chosen(job).map(i => i - 1), out = []; if (v.each) for (const [k, i] of list.entries()) { await say(`Page ${i + 1}`, k / list.length); out.push(await make([i], `${base} page ${i + 1}`)); } else out.push(await make(list, `${base} page${list.length > 1 ? 's' : ''} ${PdfJobs.span(list.map(i => i + 1)).replace(/–/g, '-').slice(0, 60)}`));
        const rest = all.filter(i => !list.includes(i)); if (v.rest && rest.length) out.push(await make(rest, `${base} the rest`)); return out;
      }
      if (v.by === 'size') return PageKit.bySize(f, Math.max(.05, +v.mb || 5), say);
      let parts = this.parts(job), names = null; if (v.by === 'odd') names = ['odd pages', 'even pages'];
      if (v.by === 'mark') { const t = new Map(job.outline.map(b => [b.at, b.t])); names = parts.map(p => t.get(p[0]) || 'Start'); }
      if (v.by === 'word') {
        const q = String(v.word || '').trim().toLowerCase().replace(/\s+/g, ' '); if (!q) throw new Error('Type the words that start a new file.'); await say('Reading the pages', .1); const text = (await PdfJobs.words(f.bytes)).map(t => t.replace(/\s+/g, ' ')), hit = text.map(t => t.toLowerCase().includes(q)); if (!text.some(t => t.trim())) throw new Error('This PDF is made of pictures, so its words cannot be found yet. Use Make searchable first.'); if (!hit.some(Boolean)) return { files: [], note: `“${v.word.trim()}” is not on any page.` };
        parts = []; names = []; all.forEach(i => { if (hit[i] || !parts.length) { parts.push([]); const at = text[i].toLowerCase().indexOf(q), after = hit[i] ? text[i].slice(at, at + q.length + 24).split(/\s/).slice(0, v.word.trim().split(/\s+/).length + 1).join(' ').replace(/[:.,;]+$/, '') : 'Start'; names.push(after); } parts[parts.length - 1].push(i); });
      }
      if (v.by === 'blank') { const pdf = await PdfView.open(f.bytes.slice()); parts = [[]]; try { for (const i of all) { await say(`Looking at page ${i + 1}`, i / f.pages * .7); if (PdfDraw.ink((await PdfView.renderPage(pdf, i + 1, { targetWidth: 240 })).canvas) <= .004) parts.push([]); else parts[parts.length - 1].push(i); } } finally { PdfView.close(pdf); } parts = parts.filter(p => p.length); if (parts.length < 2) return { files: [], note: 'There is no blank page between the pages of this file.' }; }
      if (parts.length > 500) throw new Error('That would make more than 500 files. Choose more pages in each.'); const out = [], wide = String(parts.length).length, clean = s => s.replace(/[\\/:*?"<>|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 70);
      for (const [i, p] of parts.entries()) { await say(`File ${i + 1} of ${parts.length}`, i / parts.length); const a = p[0] + 1, b = p[p.length - 1] + 1; out.push(await make(p, v.by === 'odd' ? `${base} ${names[i]}` : names ? `${String(i + 1).padStart(wide, '0')} ${clean(names[i])}` : `${base} ${a === b ? `page ${a}` : `pages ${a}-${b}`}`)); }
      return out;
    }
  }
});

/* =========================================================
   Smaller, locked, and into something else
   ========================================================= */
ToolKit.add({
  'pdf-compress': {
    title: 'Compress', sub: 'Smaller PDFs whose words stay sharp.', takes: 'pdf', many: true, sample: 1, go: 'Make smaller',
    SIZES: [['0.2', '200 KB'], ['0.5', '500 KB'], ['1', '1 MB'], ['2', '2 MB'], ['5', '5 MB'], ['10', '10 MB'], ['25', '25 MB']],
    fields: job => [
      { id: 'how', type: 'pick', label: 'How small', value: 'good', options: [['same', 'Looks the same'], ['good', 'Good'], ['small', 'Small'], ['least', 'Smallest'], ['fit', State.can('target-size') ? 'Under a size' : 'Under a size · Pro']], hint: v => ({ same: 'Only packed tighter. Nothing you can see changes.', good: 'Photos are made a little lighter. For sending and keeping.', small: 'Photos are softer up close. For email and forms.', least: 'As small as it goes. Photos look rough when you zoom in.', fit: 'The best look that stays under the size you choose.' })[v.how] },
      { id: 'mb', type: 'pick', label: job.files.length > 1 ? 'Each file under' : 'Under', options: job.def.SIZES, value: '1', when: v => v.how === 'fit' }, { id: 'grey', type: 'switch', label: 'Photos without colour', when: v => v.how !== 'same' }
    ],
    changed(job, k) { if (k === 'how' && job.v.how === 'fit' && !State.can('target-size')) { job.v.how = 'good'; Sheets.upgrade('target-size'); } },
    /** The same piece of the first page, before and after, close enough to see the difference. */
    async show(job) {
      const f = job.files[0], v = job.v, box = document.createElement('div'), zoom = async b => { const pdf = await PdfView.open(b.slice()); try { return (await PdfView.renderPage(pdf, 1, { dpi: 130 })).canvas; } finally { PdfView.close(pdf); } }; box.className = 'tk-free cz no-swipe';
      f.one ||= f.pages > 1 ? new Uint8Array(await PdfMark.pick(f.bytes, [0])) : f.bytes; const id = v.how === 'fit' ? 'small' : v.how, key = `${id}${v.grey}`; f.tries ||= {}; const after = f.tries[key] ||= (async () => zoom((await PdfCompress.level(f.one, id, { grey: v.grey && id !== 'same', quick: true })).bytes))();
      f.was ||= await zoom(f.one); const a = f.was, b = await after, at = this.spot(f, a);
      for (const [c, t] of [[a, 'Now'], [b, v.how === 'fit' ? 'About like this' : 'After']]) { const g = Pic.canvas(300, 300), fig = document.createElement('figure'); g.getContext('2d').drawImage(c, at[0] * c.width / a.width, at[1] * c.height / a.height, 300, 300, 0, 0, 300, 300); g.setAttribute('role', 'img'); g.setAttribute('aria-label', `${t}: a piece of page 1`); fig.append(g, Object.assign(document.createElement('figcaption'), { textContent: t })); box.append(fig); }
      return box;
    },
    /** The busiest square of the page: that is where a smaller file shows first. */
    spot(f, c) { if (f.spot) return f.spot; const s = Pic.canvas(c.width / 25, c.height / 25), g = s.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, s.width, s.height); const d = g.getImageData(0, 0, s.width, s.height).data; let best = [0, 0], most = -1; for (let y = 0; y <= Math.max(0, s.height - 12); y += 3) for (let x = 0; x <= Math.max(0, s.width - 12); x += 3) { let n = 0; for (let j = y; j < Math.min(s.height, y + 12); j++) for (let i = x; i < Math.min(s.width, x + 12); i++) { const p = (j * s.width + i) * 4, l = d[p] + d[p + 1] + d[p + 2], r = l - (d[p + 4] + d[p + 5] + d[p + 6] || l); n += (l < 700) + Math.min(1, Math.abs(r) / 60); } if (n > most) { most = n; best = [x * 25, y * 25]; } } return f.spot = [Math.max(0, Math.min(best[0], c.width - 300)), Math.max(0, Math.min(best[1], c.height - 300))]; },
    async run(files, v, { say }) {
      const out = [], notes = []; let was = 0, now = 0, photo = 0; const top = +v.mb * 1048576;
      for (const [i, f] of files.entries()) {
        const tell = (t, p = .5) => say(files.length > 1 ? `${f.name}: ${t}` : t, (i + p) / files.length), r = v.how === 'fit' ? await PdfCompress.under(f.bytes, top, { grey: v.grey, say: tell }) : await PdfCompress.level(f.bytes, v.how, { grey: v.grey && v.how !== 'same', say: tell }); if (r.how === 'photo') photo++;
        if (r.bytes.length >= f.bytes.length * .985) { notes.push(v.how === 'fit' && f.bytes.length <= top ? `${f.name} is already ${humanSize(f.bytes.length)}.` : v.how === 'fit' ? `${f.name} cannot be made smaller than ${humanSize(f.bytes.length)}.` : `${f.name} is already as small as it gets${v.how === 'same' ? ' without changing how it looks. Try Good' : ''}.`); continue; }
        if (v.how === 'fit' && !r.ok) notes.push(`${files.length > 1 ? `${f.name}: ` : ''}${humanSize(r.bytes.length)} is the smallest it goes and can still be read.`); was += f.bytes.length; now += r.bytes.length; out.push(PdfDraw.pdf(r.bytes, PdfDraw.name(f, 'smaller')));
      }
      if (out.length) notes.unshift(`${humanSize(was)} is now ${humanSize(now)}: ${Math.round((1 - now / was) * 100)}% smaller.`); if (photo) notes.push(`To get there, the pages ${files.length > 1 ? `of ${PdfJobs.s(photo, 'file')} ` : ''}became pictures. The words can still be searched.`); return { files: out, note: notes.join(' ') };
    }
  },

  'pdf-protect': {
    title: 'Protect', sub: 'A password to open it, or limits on what others can do.', takes: 'pdf', many: true, sample: 0, go: 'Protect',
    fields: job => [
      { id: 'how', type: 'pick', label: 'What it should do', options: [['open', 'Ask for a password'], ['limit', 'Open for all, but locked']], hint: v => v.how === 'limit' ? 'Anyone can read it. Good PDF apps then refuse to print, copy or change it. A determined person can get around that, so use a password for anything private.' : 'Nobody can open it without the password, not even us. There is no way to get it back, so keep it somewhere safe.' },
      { type: 'html', html: j => { const s = passwordStrength(j.v.pw || ''); return `<div class="tk-row"><label class="tk-label" for="pp-pw">${j.v.how === 'limit' ? 'Password to take the limits off' : 'Password'}</label><div class="pp-pw"><input class="tk-text" id="pp-pw" data-own="pw" type="${j.showing ? 'text' : 'password'}" value="${esc(j.v.pw || '')}" autocomplete="new-password" autocapitalize="off" spellcheck="false"><button type="button" class="chip" data-tk="own" data-o="show" aria-pressed="${Boolean(j.showing)}">${j.showing ? 'Hide' : 'Show'}</button></div><div class="pp-str" id="pp-str" data-n="${j.v.pw ? s.score : 0}"><i></i><i></i><i></i><i></i><span>${j.v.pw ? s.label : ''}</span></div><div class="tk-chips"><button type="button" class="chip" data-tk="own" data-o="strong">${icon('i-lock')} Make a strong one</button>${j.v.pw ? `<button type="button" class="chip" data-tk="own" data-o="copy">${icon('i-copy')} Copy it</button>` : ''}</div></div>`; } },
      { id: 'print', type: 'pick', label: 'Printing', options: [['full', 'Allowed'], ['low', 'Rough copies only'], ['none', 'Not allowed']] }, { id: 'modify', type: 'pick', label: 'Changing', options: [['all', 'Allowed'], ['form', 'Only filling in the form'], ['annotate', 'Only comments and forms'], ['none', 'Not allowed']] }, { id: 'copy', type: 'switch', label: 'Let them copy the words', value: true }
    ],
    changed(job, k) { if (k === 'how' && job.v.how === 'limit' && job.v.print === 'full' && job.v.modify === 'all' && job.v.copy) Object.assign(job.v, { modify: 'none', copy: false }); },
    typed(job, el) { job.v.pw = el.value; const s = passwordStrength(el.value), box = $('#pp-str'); box.dataset.n = el.value ? s.score : 0; $('span', box).textContent = el.value ? s.label : ''; },
    /** Words are easier to read out and type than a jumble, and four of them are strong. */
    strong() { const a = ['amber', 'basket', 'candle', 'desert', 'engine', 'forest', 'garden', 'harbor', 'island', 'jungle', 'kettle', 'lantern', 'mango', 'needle', 'orange', 'pepper', 'quartz', 'river', 'silver', 'temple', 'umbrella', 'velvet', 'window', 'yellow', 'zebra', 'anchor', 'bridge', 'copper', 'dragon', 'eagle', 'falcon', 'granite', 'honey', 'indigo', 'jasmine', 'koala', 'lemon', 'marble', 'nectar', 'ocean', 'pebble', 'quiver', 'rocket', 'saffron', 'thunder', 'urban', 'violet', 'walnut', 'yonder', 'zephyr', 'almond', 'bamboo', 'cotton', 'dolphin', 'ember', 'feather', 'ginger', 'hammer', 'ivory', 'jacket', 'kingdom', 'lotus', 'monsoon', 'nimbus'], r = crypto.getRandomValues(new Uint32Array(5)); return `${[0, 1, 2, 3].map(i => { const w = a[r[i] % a.length]; return w[0].toUpperCase() + w.slice(1); }).join('-')}-${String(r[4] % 900 + 100)}`; },
    async act(job, o) { if (o === 'show') job.showing = !job.showing; if (o === 'strong') { job.v.pw = this.strong(); job.showing = true; } if (o === 'copy') { try { await navigator.clipboard.writeText(job.v.pw); toast('Copied. Paste it somewhere safe.'); } catch { toast('Copying is not allowed here. Tap Show and write it down.'); } return; } ToolKit.redraw(); },
    async run(files, v, { say }) {
      const pw = String(v.pw || ''), limit = v.how === 'limit'; if (!pw) throw new Error(limit ? 'Type the password that takes the limits off.' : 'Type a password first.'); if (pw.length < 4) throw new Error('Use at least 4 letters or numbers. Eight or more is better.'); const out = [];
      for (const [i, f] of files.entries()) {
        await say(files.length > 1 ? f.name : 'Locking it', (i + .4) / files.length); const args = ['--encrypt', limit ? '' : pw, limit ? pw : randomPassword(), '256', `--print=${v.print}`, `--modify=${v.modify}`, ...(v.copy ? [] : ['--extract=n']), '--', '/in.pdf', '/out.pdf'], mod = await PdfSec.run(args, { '/in.pdf': f.bytes }), bytes = mod.FS.readFile('/out.pdf');
        // It is opened again with the password before it is handed over: a file nobody can open is worse than none.
        const back = new Uint8Array(await (await PdfSec.unlock(bytes, pw)).arrayBuffer()); if (await PdfView.pageCount(back) !== f.pages) throw new Error(`${f.name} could not be locked safely, so nothing was made.`); out.push(PdfDraw.pdf(bytes, PdfDraw.name(f, limit ? 'locked' : 'protected'))); if (!limit) out.at(-1).locked = true;
      }
      return { files: out, note: limit ? 'It opens without a password, with your limits on.' : 'Checked: the password opens it. Send the password in a different way from the file.' };
    }
  },

  'pdf-convert': {
    title: 'Convert', sub: 'To PDF, or from PDF. Nothing is uploaded.',
    MENU: [
      ['Make a PDF from', [['img-pdf', 'kinds/image', 'Photos'], ['pdf:doc', 'kinds/doc', 'Word'], ['pdf:sheet', 'kinds/sheet', 'Excel'], ['pdf:deck', 'kinds/deck', 'PowerPoint'], ['pdf:any', 'home/convert', 'Any files']]],
      ['Turn a PDF into', [['pdf-to-doc', 'kinds/doc', 'Word'], ['pdf-to-sheet', 'kinds/sheet', 'Excel'], ['pdf-to-slides', 'kinds/deck', 'PowerPoint'], ['pdf-to-pics', 'kinds/image', 'Photos'], ['pdf-to-text', 'tools/totext', 'Plain text'], ['pdf-ocr', 'tools/ocr', 'Searchable PDF'], ['pdf-colours', 'tools/grey', 'Black and white'], ['file-read', 'tools/read', 'Read aloud']]]
    ],
    open(job) {
      ToolKit.show(`${ToolKit.head(this.title, this.sub)}${this.MENU.map(([t, l]) => `<h3 class="cv-h">${t}</h3><div class="cv-grid">${l.map(([id, art, name]) => `<button class="cv-tile" data-tk="own" data-o="${id}"><img src="assets/${art}.webp" alt="" width="56" height="56"><span>${name}</span></button>`).join('')}</div>`).join('')}`);
    },
    async act(job, o) {
      const [id, kind] = o.split(':'); if (id !== 'pdf') { State.noteToolUsed(id); return ToolKit.start(id); }
      // Changing the kind of a file is a tool of its own. It is opened with PDF already chosen.
      ToolKit.job = { id: 'doc-saveas', def: { ...ToolKit.T['doc-saveas'], title: 'Make a PDF', sub: { doc: 'From Word files and documents. Choose one or many.', sheet: 'From spreadsheets. Choose one or many.', deck: 'From PowerPoint and slides. Choose one or many.', any: 'From files of any kind. Choose one or many.' }[kind], of: { doc: f => f.kind === 'doc' || f.kind === 'text', sheet: f => f.kind === 'sheet', deck: f => f.kind === 'deck', any: f => Work.can(f) && !Work.paged(f) }[kind], wants: 'Choose a different file.' }, files: [], v: { to: 'pdf' }, turn: 0 }; return ToolKit.choose();
    }
  },

  'img-pdf': {
    title: 'Photos to PDF', sub: 'One photo or many, as one PDF.', takes: 'image', many: true, sample: 1, go: 'Make the PDF',
    prepare(job) { job.v.name ||= ToolKit.base(job.files[0].name); },
    fields: job => [...(job.files.length > 1 ? [{ type: 'order', label: 'Order' }] : []), { id: 'paper', type: 'pick', label: 'Page', options: [['a4', 'A4'], ['', 'The size of the photo'], ['letter', 'Letter'], ['legal', 'Legal'], ['a5', 'A5']] }, { id: 'way', type: 'pick', label: 'Which way up', options: [['', 'To suit the photo'], ['p', 'Upright'], ['l', 'Sideways']], when: v => v.paper }, ...(job.files.length > 1 ? [{ id: 'per', type: 'pick', label: 'Photos on a page', options: [[1, '1'], [2, '2'], [4, '4'], [6, '6'], [9, '9']], when: v => v.paper }] : []), { id: 'fit', type: 'pick', label: 'How it fits', options: [['fit', 'Show all of it'], ['fill', 'Fill the page']], when: v => v.paper }, { id: 'edge', type: 'range', label: 'White edge', min: 0, max: 30, value: 8, say: n => n ? `${n} mm` : 'None', when: v => v.paper }, { id: 'look', type: 'pick', label: 'Colour', options: [['', 'As it is'], ['page', 'Clean, like a scan'], ['grey', 'Grey']] }, ...(job.files.length > 1 ? [{ id: 'nums', type: 'switch', label: 'Number the pages', when: v => v.paper }, { id: 'names', type: 'switch', label: 'The name of each photo under it', when: v => v.paper }] : []), { id: 'q', type: 'pick', label: 'Photo quality', options: [['2400', 'Good'], ['5000', 'Best'], ['1400', 'Small file']] }, { id: 'name', type: 'text', label: 'Name' }],
    async run(files, v, { say, sample }) {
      const L = PdfDraw.L, doc = await L.PDFDocument.create(), per = v.paper ? +v.per || 1 : 1, P = PdfDraw.PAPER[v.paper], e = PdfDraw.cm(v.edge / 10), use = sample ? files.slice(0, per) : files, top = sample ? 700 : +v.q, gap = per > 1 ? Math.max(6, e * .6) : 0; doc.setTitle(v.name || '');
      const put = async f => { const z = Math.min(1, top / Math.max(f.w, f.h)); if (z === 1 && !v.look && f.blob.type === 'image/jpeg' && !sample && !(await this.turned(f.blob))) return doc.embedJpg(await f.blob.arrayBuffer()); const c = Pic.canvas(f.w * z, f.h * z), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(await Pix.img(f), 0, 0, c.width, c.height); Pix.free(f, use.length); if (v.look === 'page') Pix.light(c, { look: 'page' }); else if (v.look) Pix.light(c, { look: v.look }); return doc.embedJpg(await (await canvasBlob(c, 'image/jpeg', v.q === '1400' ? .72 : v.q === '5000' ? .94 : .86)).arrayBuffer()); };
      for (let i = 0; i < use.length; i += per) {
        const set = use.slice(i, i + per), a = set[0]; await say(`Photo ${i + 1} of ${use.length}`, i / use.length); if (!P) { const k = Math.min(1, 842 / Math.max(a.w, a.h)), W = a.w * k, H = a.h * k; doc.addPage([W, H]).drawImage(await put(a), { x: 0, y: 0, width: W, height: H }); continue; }
        const cols = { 1: 1, 2: 1, 4: 2, 6: 2, 9: 3 }[per], rows = per / cols, side = v.way ? v.way === 'l' : per === 1 && a.w > a.h, [W, H] = side ? [P[1], P[0]] : P, [C, R] = side ? [rows, cols] : [cols, rows], page = doc.addPage([W, H]), foot = v.nums ? Math.max(0, 26 - e) : 0, cap = v.names ? 15 : 0, w = (W - 2 * e - gap * (C - 1)) / C, h = (H - 2 * e - foot - gap * (R - 1)) / R - cap; if (v.nums) await PdfDraw.words(doc, page, `${doc.getPageCount()}`, { x: W / 2, y: H - 13, size: 10, colour: '#374151' });
        for (const [j, f] of set.entries()) { const im = await put(f), k = Math[v.fit === 'fill' ? 'max' : 'min'](w / im.width, h / im.height), X = e + (j % C) * (w + gap), Y = H - e - h - Math.floor(j / C) * (h + cap + gap), iw = im.width * k, ih = im.height * k; page.pushOperators(L.pushGraphicsState(), L.rectangle(X, Y, w, h), L.clip(), L.endPath()); page.drawImage(im, { x: X + (w - iw) / 2, y: Y + (h - ih) / 2, width: iw, height: ih }); page.pushOperators(L.popGraphicsState()); if (cap) { const t = ToolKit.base(f.name), most = Math.floor(w / 4.6); await PdfDraw.words(doc, page, t.length > most ? `${t.slice(0, most - 1)}…` : t, { x: X + w / 2, y: H - Y + 8, size: 8.5, colour: '#374151' }); } }
      }
      return [PdfDraw.pdf(await doc.save(), `${Work.safe(v.name) || 'Photos'}.pdf`)];
    },
    /** A phone keeps a sideways photo upright with a note in the file, which a PDF does not read. */
    async turned(blob) { const d = new DataView(await blob.slice(0, 131072).arrayBuffer()); let p = 2; while (p + 10 < d.byteLength && d.getUint8(p) === 255) { if (d.getUint8(p + 1) === 0xE1 && d.getUint32(p + 4) === 0x45786966) { const t = p + 10, le = d.getUint16(t) === 0x4949, i = t + d.getUint32(t + 4, le); if (i + 2 > d.byteLength) return true; for (let k = 0, n = d.getUint16(i, le); k < n && i + 14 + k * 12 <= d.byteLength; k++) if (d.getUint16(i + 2 + k * 12, le) === 0x112) return d.getUint16(i + 10 + k * 12, le) > 1; return false; } p += 2 + d.getUint16(p + 2); } return false; }
  },

  'pdf-export': {
    title: 'Export', sub: 'Any files, ready for where they are going.', takes: 'work', many: true, sample: 1, go: 'Export', pro: 'export-centre',
    FOR: [['web', 'Upload form'], ['mail', 'Email'], ['chat', 'WhatsApp'], ['print', 'Print shop'], ['keep', 'Keeping for years'], ['pics', 'Photos of the pages'], ['own', 'My own settings']],
    SAY: { web: 'PDF under 1 MB, with nothing about who made it.', mail: 'PDF under 5 MB, so mail apps accept it.', chat: 'PDF under 2 MB that opens fast on a phone.', print: 'Nothing made smaller, marks and answers fixed in place, all pages one size.', keep: 'Nothing made smaller, marks fixed in place, words searchable, packed tight.', pics: 'A sharp JPG of every page.', own: '' },
    fields: job => [
      { id: 'for', type: 'pick', label: 'What is it for', options: job.def.FOR, hint: v => job.def.SAY[v.for] }, { id: 'as', type: 'pick', label: 'Make', options: [['pdf', 'PDF'], ['jpeg', 'JPG'], ['png', 'PNG'], ['txt', 'Text']], when: v => v.for === 'own' }, { id: 'pages', type: 'text', label: 'Pages', placeholder: 'All, or 1-3, 5', when: v => v.for === 'own' && v.as !== 'txt' },
      { id: 'top', type: 'pick', label: 'Largest size', options: [['', 'Any'], ['0.5', '500 KB'], ['1', '1 MB'], ['2', '2 MB'], ['5', '5 MB'], ['10', '10 MB']], when: v => v.for === 'own' && v.as === 'pdf' }, { id: 'grey', type: 'switch', label: 'Without colour', when: v => v.for === 'own' && v.as !== 'txt' }, { id: 'clear', type: 'switch', label: 'Take out who made it', value: true, when: v => v.for === 'own' && v.as === 'pdf' }, { id: 'flat', type: 'switch', label: 'Fix marks and answers in place', when: v => v.for === 'own' && v.as === 'pdf' }, { id: 'water', type: 'text', label: 'Watermark', placeholder: 'None', when: v => v.for === 'own' && v.as !== 'txt' }
    ],
    show: job => Work.strip(job.files.map(f => ({ f, name: f.name }))),
    async run(files, v, { say }) {
      const own = v.for === 'own', o = { web: { top: 1, clear: true }, mail: { top: 5 }, chat: { top: 2 }, print: { flat: true, paper: true }, keep: { flat: true, words: true, tight: true }, pics: { as: 'jpeg' } }[v.for] || { ...v, top: +v.top || 0 }, out = [], notes = [];
      for (const [i, f] of files.entries()) {
        const at = i / files.length, tell = (t, p = .4) => say(files.length > 1 ? `${f.name}: ${t}` : t, at + p / files.length), base = ToolKit.base(f.name); await tell('Getting the pages', .1); let b = new Uint8Array(await Work.pdf(f)).slice();
        if (o.as === 'txt') { const t = await PdfView.extractText(b.slice()); if (!t.trim()) notes.push(`${f.name} has no words in it, only pictures of them. Use Make searchable first.`); else out.push({ name: `${base}.txt`, kind: 'text', blob: new Blob([t], { type: 'text/plain' }), content: t }); continue; }
        if (own && v.pages?.trim() && !/^all$/i.test(v.pages.trim())) { const n = await PdfView.pageCount(b.slice()); let list; try { list = PdfDraw.pages(v.pages, n); } catch (err) { throw new Error(files.length > 1 ? `${f.name}: ${err.message}` : err.message); } b = new Uint8Array(await PdfMark.pick(b, list)); }
        if (own && v.water?.trim()) b = await ToolKit.T['pdf-water'].one({ name: f.name, bytes: b, pages: await PdfView.pageCount(b.slice()) }, { kind: 'words', text: v.water, two: '', how: 'one', size: 80, op: 14, ink: '#6B7280', which: 'all' });
        if (o.as === 'jpeg' || o.as === 'png') { const pdf = await PdfView.open(b), n = pdf.numPages; try { for (let p = 1; p <= n; p++) { await tell(`Page ${p} of ${n}`, p / n); let c = (await PdfView.renderPage(pdf, p, { dpi: 170 })).canvas; if (v.grey && own) c = toGrayCanvas(c); out.push({ name: `${base}${n > 1 ? ` page ${String(p).padStart(String(n).length, '0')}` : ''}.${o.as === 'png' ? 'png' : 'jpg'}`, kind: 'image', blob: await canvasBlob(c, `image/${o.as}`, .9) }); } } finally { PdfView.close(pdf); } continue; }
        if (o.flat) b = new Uint8Array((await PdfMark.flatten(b)).bytes);
        if (o.words) { const r = await PdfJobs.ocr({ bytes: b }, { most: State.limit('ocrPages'), say: tell }); if (r.read) b = r.bytes; if (r.left) notes.push(`${PdfJobs.s(r.left, 'page')} of ${f.name} not read: the free plan reads ${FREE_LIMITS.ocrPages} at a time.`); }
        if (o.paper) { const d = await PdfMark.load(b), sizes = new Set(d.getPages().map(p => { const { w, h } = PdfMark.view(p); return [w, h].map(Math.round).sort().join(); })); if (sizes.size > 1) { b = new Uint8Array(await (await ToolKit.T['pdf-size'].run([{ name: f.name, bytes: b, pages: d.getPageCount() }], { paper: 'a4', way: '', fit: 'fit', edge: 0, which: 'all', quiet: true }, { say: async () => {} })).files[0].blob.arrayBuffer()); notes.push(`${f.name} had pages of different sizes. They are all A4 now.`); } }
        if (o.clear) b = new Uint8Array((await PdfHidden.clean(b, { facts: true, old: true })).bytes);
        if (o.top) { const r = await PdfCompress.under(b, o.top * 1048576, { grey: own && v.grey, say: tell }); b = r.bytes; if (!r.ok) notes.push(`${f.name} could only be brought down to ${humanSize(b.length)}.`); } else if (own && v.grey) b = (await PdfCompress.level(b, 'good', { grey: true })).bytes; else if (o.tight) b = (await PdfCompress.level(b, 'same')).bytes;
        out.push(PdfDraw.pdf(b, `${base}${{ web: ' for upload', mail: ' for email', chat: ' to send', print: ' for printing', keep: ' to keep' }[v.for] || ' export'}.pdf`));
      }
      return { files: out, note: notes.join(' ') };
    }
  }
});

/* =========================================================
   New: stamp, searchable, clean, find
   ========================================================= */
ToolKit.add({
  'pdf-stamp': {
    title: 'Stamp', sub: 'Paid, Approved, Received, with the date and your name.', takes: 'pdf', many: true, sample: 1, go: 'Stamp it',
    WORDS: ['PAID', 'APPROVED', 'RECEIVED', 'VERIFIED', 'COPY', 'DRAFT', 'URGENT', 'CONFIDENTIAL', 'CANCELLED', 'FINAL', 'ORIGINAL', 'NOT APPROVED'],
    INK: { PAID: '#0F766E', APPROVED: '#0F766E', VERIFIED: '#0F766E', FINAL: '#0F766E', RECEIVED: '#1D4ED8', COPY: '#1D4ED8', ORIGINAL: '#1D4ED8', DRAFT: '#6B7280' },
    fields: job => [
      { id: 'word', type: 'pick', label: 'Stamp', options: [...job.def.WORDS.map(w => [w, w[0] + w.slice(1).toLowerCase()]), ['', 'My own words']], value: 'PAID' }, { id: 'own', type: 'text', label: 'Your words', placeholder: 'Checked by accounts', when: v => !v.word }, { id: 'line', type: 'text', label: 'Second line', value: PdfDraw.day(), placeholder: 'Nothing', hint: 'The date, a name or a number' },
      { id: 'look', type: 'pick', label: 'Shape', options: [['box', 'Box'], ['two', 'Double box'], ['round', 'Round'], ['bar', 'Filled'], ['none', 'Only words']] }, { id: 'ink', type: 'colour', label: 'Colour', options: [['#C62828', 'Red'], ['#0F766E', 'Green'], ['#1D4ED8', 'Blue'], ['#6B21A8', 'Purple'], ['#1F2A2A', 'Black'], ['#6B7280', 'Grey']], value: '#0F766E' }, { id: 'at', type: 'place', label: 'Where', options: [['tl', 'Top left'], ['tc', 'Top middle'], ['tr', 'Top right'], ['ml', 'Middle left'], ['mc', 'Middle'], ['mr', 'Middle right'], ['bl', 'Bottom left'], ['bc', 'Bottom middle'], ['br', 'Bottom right']], value: 'tr' },
      { id: 'size', type: 'range', label: 'Size', min: 12, max: 80, value: 30, say: n => `${n}%` }, { id: 'tilt', type: 'range', label: 'Tilt', min: -45, max: 45, value: -8, say: n => n ? `${Math.abs(n)}° ${n < 0 ? 'left' : 'right'}` : 'Straight' }, { id: 'worn', type: 'switch', label: 'Like a rubber stamp', hint: 'Ink that is a little uneven', value: true }, ...PdfDraw.WHICH.map(f => f.id === 'which' ? { ...f, value: 'first', options: [f.options[1], f.options[0], ['last', 'Last only'], ...f.options.slice(2)] } : f)
    ],
    changed(job, k) { if (k === 'word') job.v.ink = this.INK[job.v.word] || '#C62828'; },
    /** The stamp itself, drawn once and used on every page. */
    async art(v) {
      const text = (v.word || String(v.own || '').trim()).slice(0, 60), more = String(v.line || '').trim().slice(0, 60); if (!text) return null; const F = '"Arial Narrow","Roboto Condensed","Noto Sans Devanagari","Noto Sans Telugu",Arial,sans-serif', S = 120, c0 = Pic.canvas(4, 4), g0 = c0.getContext('2d'), f1 = `800 ${S}px ${F}`, f2 = `600 ${S * .4}px ${F}`, round = v.look === 'round', gapY = more ? S * .16 : 0; g0.font = f1; const w1 = g0.measureText(text).width; g0.font = f2; const w2 = more ? g0.measureText(more).width : 0, w = Math.max(w1, w2), h = S * .95 + (more ? S * .42 + gapY : 0), px = v.look === 'none' ? 8 : S * .42, py = v.look === 'none' ? 8 : S * .3, W = round ? Math.hypot(w, h) + S * .8 : w + px * 2, H = round ? W : h + py * 2, c = Pic.canvas(W, H), g = c.getContext('2d'), bar = v.look === 'bar';
      g.strokeStyle = g.fillStyle = v.ink; g.lineWidth = S * .075; const L = g.lineWidth; const rr = (x, y, a, b, r) => { g.beginPath(); g.roundRect(x, y, a, b, r); };
      if (round) { g.beginPath(); g.arc(W / 2, H / 2, W / 2 - L, 0, 7); g.stroke(); g.lineWidth = L * .4; g.beginPath(); g.arc(W / 2, H / 2, W / 2 - L * 2.6, 0, 7); g.stroke(); } else if (bar) { rr(0, 0, W, H, S * .16); g.fill(); } else if (v.look !== 'none') { rr(L / 2, L / 2, W - L, H - L, S * .16); g.stroke(); if (v.look === 'two') { g.lineWidth = L * .4; rr(L * 1.7, L * 1.7, W - L * 3.4, H - L * 3.4, S * .1); g.stroke(); } }
      if (bar) g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = f1; const top = (H - h) / 2; g.fillText(text, W / 2, top + S * .52); if (more) { g.font = f2; g.fillText(more, W / 2, top + S * .95 + gapY + S * .2); }
      if (v.worn) { let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647; g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < W * H / 260; i++) { g.globalAlpha = .25 + rnd() * .6; g.beginPath(); g.arc(rnd() * W, rnd() * H, .5 + rnd() * rnd() * 4.2, 0, 7); g.fill(); } }
      return { bytes: new Uint8Array(await (await canvasBlob(c, 'image/png')).arrayBuffer()), w: c.width, h: c.height };
    },
    async run(files, v, { say, sample }) {
      const art = await this.art(v); if (!art) { if (sample) return { files: [], note: 'Type the words to see them here.' }; throw new Error('Type the words for the stamp.'); } const out = []; let n = 0;
      for (const f of sample ? files.slice(0, 1) : files) {
        await say(f.name, out.length / files.length); const doc = await PdfMark.load(f.bytes), im = await doc.embedPng(art.bytes), list = sample ? [0] : v.which === 'last' ? [f.pages - 1] : PdfDraw.which(v, f.pages);
        for (const i of list) { const p = doc.getPage(i), { w, h } = PdfMark.view(p), W = Math.min(w * v.size / 100, h * .9 * art.w / art.h), H = W * art.h / art.w, a = Math.abs(v.tilt) * Math.PI / 180, bw = W * Math.cos(a) + H * Math.sin(a), bh = W * Math.sin(a) + H * Math.cos(a), e = Math.max(16, w * .04), x = v.at[1] === 'l' ? e + bw / 2 : v.at[1] === 'r' ? w - e - bw / 2 : w / 2, y = v.at[0] === 't' ? e + bh / 2 : v.at[0] === 'b' ? h - e - bh / 2 : h / 2; PdfDraw.pic(doc, p, im, { x, y, w: W, h: H, angle: +v.tilt }); n++; }
        out.push(PdfDraw.pdf(await PdfMark.bytes(doc), PdfDraw.name(f, `(${(v.word || v.own).trim().toLowerCase().slice(0, 30)})`)));
      }
      return { files: out, note: n ? `${PdfJobs.s(n, 'page')} stamped. A stamp is only ink: it does not prove who put it there.` : 'No page matches that choice.' };
    }
  },

  'pdf-ocr': {
    title: 'Make searchable', sub: 'Reads scans, so you can search and copy the words.', takes: 'pdf', many: true, sample: 0, go: 'Read the pages',
    fields: [{ id: 'all', type: 'pick', label: 'Which pages', options: [['', 'Pages that are only pictures'], ['1', 'Every page again']] }, { type: 'note', label: 'The pages look exactly the same afterwards. It reads English letters best, and it can make mistakes, so check anything important. Nothing leaves this device.' }],
    async run(files, v, { say }) {
      const out = [], cap = State.limit('ocrPages'); let left = cap, read = 0, words = 0, missed = 0, none = 0;
      for (const f of files) { const r = await PdfJobs.ocr(f, { all: v.all, most: left, say: (t, p) => say(files.length > 1 ? `${f.name}: ${t}` : t, p) }); left -= r.read; read += r.read; words += r.words; missed += r.left; if (!r.need) none++; if (r.read) out.push(PdfDraw.pdf(r.bytes, PdfDraw.name(f, 'searchable'))); }
      const notes = []; if (read) notes.push(`${PdfJobs.s(read, 'page')} read, ${PdfJobs.s(words, 'word')} found.`); if (none) notes.push(none === files.length ? 'These words can already be searched, so there was nothing to read.' : `${PdfJobs.s(none, 'file')} could already be searched.`); if (missed) notes.push(`${PdfJobs.s(missed, 'page')} left: the free plan reads ${cap} at a time, and Pro reads all of them.`); return { files: out, note: notes.join(' ') };
    }
  },

  'pdf-clean': {
    title: 'Clean a scan', sub: 'Straight pages, white paper, dark words.', takes: 'pdf', many: true, sample: 1, go: 'Clean it', pro: 'cleanup',
    fields: [{ id: 'light', type: 'pick', label: 'The paper', options: [['1', 'White'], ['1.5', 'Very white'], ['0', 'As it is']] }, { id: 'straight', type: 'switch', label: 'Straighten the pages', value: true }, { id: 'trim', type: 'switch', label: 'Cut off the table or dark edges', value: true }, { id: 'holes', type: 'switch', label: 'Fill punch holes' }, { id: 'grey', type: 'switch', label: 'Without colour' }, { id: 'read', type: 'switch', label: 'Make the words searchable too' }, { type: 'note', label: 'For scans and photos of paper. Pages made on a computer are already clean, and are left alone.' }],
    /** Old paper and warm lamps leave a yellow tint after the light is evened out. The commonest light colour is the paper, and it becomes white. */
    async white(blob) {
      const im = await createImageBitmap(blob), c = Pic.canvas(im.width, im.height), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); const px = g.getImageData(0, 0, c.width, c.height), d = px.data, paper = [0, 1, 2].map(k => { const n = new Uint32Array(256); for (let i = k; i < d.length; i += 64) n[d[i]]++; let best = 255, most = 0; for (let v = 185; v < 256; v++) { const s = n[v] + (n[v - 1] || 0) + (n[v + 1] || 0); if (s > most) { most = s; best = v; } } return Math.max(190, best - 3); });
      if (paper.every(p => p > 250)) return blob; const map = paper.map(p => Uint8ClampedArray.from({ length: 256 }, (_, v) => v * 255 / p)); for (let i = 0; i < d.length; i += 4) { d[i] = map[0][d[i]]; d[i + 1] = map[1][d[i + 1]]; d[i + 2] = map[2][d[i + 2]]; } g.putImageData(px, 0, 0); return canvasBlob(c, 'image/jpeg', .86);
    },
    async run(files, v, { say, sample }) {
      const out = [], did = new Map(); let skipped = 0, pages = 0; const L = PdfDraw.L;
      for (const f of sample ? files.slice(0, 1) : files) {
        const src = await PdfMark.load(f.bytes), doc = await L.PDFDocument.create(), pdf = await PdfView.open(f.bytes.slice()), text = await PdfJobs.words(f.bytes); let changed = 0;
        try {
          for (let i = 0; i < src.getPageCount(); i++) {
            await say(`${files.length > 1 ? `${f.name}: ` : ''}Page ${i + 1} of ${f.pages}`, (out.length + i / f.pages) / files.length); const got = PdfInk.walk(src, src.getPage(i)), { w, h } = PdfMark.view(src.getPage(i)), scan = got.pics.some(p => p.box[2] * p.box[3] > w * h * .4);
            if (!scan && text[i].trim()) { const [p] = await doc.copyPages(src, [i]); doc.addPage(p); skipped++; continue; }
            const c = (await PdfView.renderPage(pdf, i + 1, { dpi: sample ? 90 : 200 })).canvas, r = await Cleanup.run(await canvasBlob(c, 'image/jpeg', .95), { corners: v.trim, deskew: v.straight, autoCrop: v.trim, whiten: v.light !== '0', strength: +v.light || 1, grayscale: v.grey, punchHoles: v.holes }), im = await doc.embedJpg(await (v.light === '0' ? r.blob : await this.white(r.blob)).arrayBuffer()), k = Math.min(w / im.width, h / im.height); doc.addPage([im.width * k, im.height * k]).drawImage(im, { x: 0, y: 0, width: im.width * k, height: im.height * k }); changed++; pages++; for (const a of r.applied) { const t = a.replace(/ [\d.(].*$/, ''); did.set(t, (did.get(t) || 0) + 1); }
          }
        } finally { PdfView.close(pdf); }
        if (!changed && !sample) continue; let bytes = new Uint8Array(await doc.save()); if (v.read && !sample) bytes = (await PdfJobs.ocr({ bytes }, { most: State.limit('ocrPages'), say })).bytes; out.push(PdfDraw.pdf(bytes, PdfDraw.name(f, 'clean')));
      }
      if (!out.length) return { files: [], note: 'These pages were made on a computer, not scanned, so there is nothing to clean.' }; return { files: out, note: `${PdfJobs.s(pages, 'page')} cleaned.${skipped ? ` ${PdfJobs.s(skipped, 'page')} left alone.` : ''}${did.size ? ` What was done: ${PdfJobs.list([...did.keys()])}.` : ''}` };
    }
  },

  'pdf-find': {
    title: 'Find in many PDFs', sub: 'Look through all of them at once, and take those pages out.', takes: 'pdf', many: true, sample: 1, go: 'Take these pages out',
    fields: job => [{ id: 'q', type: 'text', label: 'Words to find', placeholder: 'A name, a number or a word' }, { id: 'any', type: 'pick', label: 'With more than one word', options: [['', 'Exactly as typed'], ['all', 'All of them on the page'], ['any', 'Any of them']], when: v => /\S\s+\S/.test(v.q || '') }, { id: 'ink', type: 'switch', label: 'Mark the words in yellow', value: true }, ...(job.files.length > 1 ? [{ id: 'out', type: 'pick', label: 'Make', options: [['one', 'One PDF'], ['each', 'One for each file']] }] : [])],
    async look(job) { for (const f of job.files) f.text ||= (await PdfJobs.words(f.bytes)).map(t => t.replace(/\s+/g, ' ')); },
    /** Pages that have the words, with a few words around the first place. */
    hits(f, v) { const q = String(v.q || '').trim().toLowerCase().replace(/\s+/g, ' '); if (!q) return []; const words = v.any && / /.test(q) ? q.split(' ') : [q]; return f.text.flatMap((t, i) => { const l = t.toLowerCase(), at = words.map(w => l.indexOf(w)); if (v.any === 'all' ? at.some(a => a < 0) : at.every(a => a < 0)) return []; const k = at.findIndex(a => a >= 0), a = at[k], n = words.reduce((s, w) => s + l.split(w).length - 1, 0); return [{ i, n, before: a > 34 ? `…${t.slice(a - 34, a).replace(/^\S*\s+/, '')}` : t.slice(0, a), hit: t.slice(a, a + words[k].length), after: t.length > a + words[k].length + 46 ? `${t.slice(a + words[k].length, a + words[k].length + 46).replace(/\s+\S*$/, '')}…` : t.slice(a + words[k].length) }]; }); },
    async show(job) {
      await this.look(job); if (!String(job.v.q || '').trim()) return job.files.every(f => !f.text.join('').trim()) ? 'These PDFs are only pictures of words. Use Make searchable first, then look here.' : 'Type something to look for.'; const box = document.createElement('div'); box.className = 'tk-free pf-hits no-swipe'; let n = 0;
      for (const f of job.files) { const h = this.hits(f, job.v); if (!h.length) continue; n += h.length; box.insertAdjacentHTML('beforeend', `<h4>${esc(f.name)}</h4>${h.slice(0, 40).map(x => `<p><b>${x.i + 1}</b><span>${esc(x.before)}<mark>${esc(x.hit)}</mark>${esc(x.after)}</span></p>`).join('')}${h.length > 40 ? `<p class="tiny">and ${h.length - 40} more pages</p>` : ''}`); }
      return n ? box : 'Not found in these files.';
    },
    async run(files, v, { say }) {
      await this.look({ files }); const L = PdfDraw.L, out = [], marks = [], one = v.out !== 'each'; let doc = await L.PDFDocument.create(), total = 0; const q = String(v.q || '').trim(); if (!q) throw new Error('Type the words to find.');
      const words = (v.any && / /.test(q) ? q.split(/\s+/) : [q]).map(w => w.toLowerCase().replace(/\s+/g, ' '));
      for (const f of files) {
        const h = this.hits(f, v); if (!h.length) continue; await say(f.name, .5); let src = await PdfDraw.flat(f); total += h.length;
        if (v.ink) { const pdf = await PdfView.open(f.bytes.slice()); try { for (const x of h) await this.yellow(src, pdf, x.i, words); } finally { PdfView.close(pdf); } }
        if (!one) { doc = await L.PDFDocument.create(); marks.length = 0; } for (const [k, p] of (await doc.copyPages(src, h.map(x => x.i))).entries()) { marks.push({ t: `${ToolKit.base(f.name)}, page ${h[k].i + 1}`, at: doc.getPageCount(), lvl: 0 }); doc.addPage(p); } if (!one) { PdfDraw.setOutline(doc, [...marks]); out.push(PdfDraw.pdf(await doc.save(), PdfDraw.name(f, `with ${q.slice(0, 30)}`))); }
      }
      if (!total) return { files: [], note: 'Those words are not in these files.' }; if (one) { PdfDraw.setOutline(doc, marks); out.push(PdfDraw.pdf(await doc.save(), `Pages with ${Work.safe(q.slice(0, 40)) || 'those words'}.pdf`)); } return { files: out, note: `${PdfJobs.s(total, 'page')} with “${q}”. Each page has a bookmark saying where it came from.` };
    },
    /** Marks the words on a page, under the ink. */
    async yellow(doc, pdf, i, words) {
      const L = PdfDraw.L, page = doc.getPage(i), { m } = PdfMark.view(page), p = await pdf.getPage(i + 1), lib = await PdfView.load(), vp = p.getViewport({ scale: 1 }), { items } = await p.getTextContent(), runs = []; let text = '';
      for (const it of items) { if (it.str) { const t = lib.Util.transform(vp.transform, it.transform), h = Math.hypot(t[2], t[3]); if (Math.abs(t[1]) < Math.abs(t[0]) * .05) runs.push({ from: text.length, str: it.str, x: t[4], y: t[5] - h * .84, w: it.width, h: h * 1.1 }); text += it.str; } if (it.hasEOL) text += ' '; }
      const l = text.toLowerCase(), ops = [L.pushGraphicsState(), L.concatTransformationMatrix(...m), L.setGraphicsState(page.node.newExtGState('FyMul', doc.context.obj({ Type: 'ExtGState', BM: 'Multiply' }))), L.setFillingRgbColor(1, .9, .35)]; const g = PdfMark.pen ||= document.createElement('canvas').getContext('2d');
      for (const w of words) for (let at = l.indexOf(w); at >= 0; at = l.indexOf(w, at + w.length)) for (const r of runs) { const a = Math.max(0, at - r.from), b = Math.min(r.str.length, at + w.length - r.from); if (b <= a) continue; g.font = `20px ${PdfMark.FONT}`; const all = g.measureText(r.str).width || 1, x = g.measureText(r.str.slice(0, a)).width / all * r.w, x2 = g.measureText(r.str.slice(0, b)).width / all * r.w; ops.push(L.rectangle(r.x + x - .5, r.y, x2 - x + 1, r.h), L.fill()); }
      ops.push(L.popGraphicsState()); page.pushOperators(...ops);
    }
  }
});

/* A picture on a page, by its middle, turned if need be. */
Object.assign(PdfDraw, {
  pic(doc, page, im, { x, y, w, h, angle = 0, opacity = 1 }) {
    const L = this.L, { m } = PdfMark.view(page), a = angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), ops = [L.pushGraphicsState(), L.concatTransformationMatrix(...m)]; if (opacity < 1) ops.push(L.setGraphicsState(this.see(doc, page, opacity)));
    ops.push(L.concatTransformationMatrix(c * w, s * w, s * h, -c * h, x - c * w / 2 - s * h / 2, y - s * w / 2 + c * h / 2), L.drawObject(page.node.newXObject('FyIm', im.ref)), L.popGraphicsState()); this.put(doc, page, ops);
  }
});

/* =========================================================
   Jobs with a screen of their own
   ========================================================= */
ToolKit.add({
  'pdf-markup': PdfJobs.via('Write on PDF', 'Type, draw, highlight, add shapes and photos.', async rec => { Sheet.close(); await Editor.open('pdf', rec.id); return Editor.active?.bytes && Editor.active.act('tool', 'mark'); }),
  portal: PdfJobs.via('Portal', 'Check a file against what an upload form asks for, and put it right.', rec => PortalFlow.start(rec), { takes: 'work', of: f => ExportCentre.supports(f.kind), pro: 'portal' }),
  privacy: PdfJobs.via('Privacy Share', 'A copy with private things taken out, marked for one person.', rec => PrivacyFlow.start(rec), { takes: 'work', of: f => ExportCentre.supports(f.kind), pro: 'privacy-share' })
});
