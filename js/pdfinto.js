/* Fylunor — the tools under "PDF into something else": Word, Excel, PowerPoint,
 * pictures, text, an e-book or web page, and lists of the comments and the links.
 *
 * js/pdfread.js reads the pages. What is shown while setting a tool up is made
 * from the page being looked at in the same way as the file will be.
 */

const PdfInto = {
  s: (n, w) => PdfJobs.s(n, w),
  SCANS: { id: 'scans', type: 'switch', label: 'Read the words in scanned pages', hint: 'English letters work best. Check the result.', value: true, when: v => v.hasScan },
  /** Whether there are scans is found out before the questions are asked. */
  async ready(job) { job.v.hasScan = false; for (const f of job.files) if (await PdfLeaves.scanned(f)) job.v.hasScan = true; },
  /** The pages to look through while setting up: of the first file, as they were chosen. */
  pages(job) { try { return PdfDraw.which(job.v, job.files[0].pages); } catch { return []; } },
  views: job => Math.max(1, PdfInto.pages(job).length),
  named(job) { const l = PdfInto.pages(job); return l.length ? `Page ${l[job.at || 0] + 1}${l.length > 1 ? ` · ${(job.at || 0) + 1} of ${l.length}` : ''}` : ''; },
  /** Page numbers typed wrongly say so where the picture would be. */
  at(job) { const l = PdfDraw.which(job.v, job.files[0].pages); return l[Math.min(job.at || 0, l.length - 1)]; },
  /** One page of a PDF, as a picture for the box. */
  async face(bytes, n = 1, wide = 620) { const pdf = await PdfView.open(bytes); try { return (await PdfView.renderPage(pdf, Math.min(n, pdf.numPages), { targetWidth: wide, own: true })).canvas; } finally { PdfView.close(pdf); } },
  /** Does the work for every file, and gathers what there is to say. */
  async each(files, v, say, one) {
    const out = [], notes = new Map(), sum = { read: 0, left: 0 }; let left = State.limit('ocrPages');
    for (const [k, f] of files.entries()) {
      const tell = (t, part = 0) => say(files.length > 1 ? `${f.name}: ${t}` : t, (k + part) / files.length), got = await one(f, PdfDraw.which(v, f.pages), { say: tell, most: left });
      left -= got.sum?.read || 0; sum.read += got.sum?.read || 0; sum.left += got.sum?.left || 0; out.push(...got.files); if (got.note) notes.set(got.note, [...notes.get(got.note) || [], f.name]); f.leaves = null;
    }
    return { files: out, note: [...[...notes].map(([t, of]) => files.length > 1 && of.length < files.length ? `${of.join(', ')}: ${t}` : t), PdfLeaves.said(sum)].filter(Boolean).join(' ') };
  },
  /** A document made of these pages. */
  async doc(f, list, v, { say, most }) {
    const got = await PdfLeaves.read(f, list, { say, scans: v.scans !== false, pics: v.pics !== false, most }), some = got.leaves.filter(p => PdfLeaves.letters(p) || (v.pics !== false && p.pics.length));
    if (!some.length) return { sum: got, none: true };
    return { sum: got, out: DocFromPdf.build(some, { edges: v.edges, pics: v.pics, colours: v.colours, apart: v.apart }) };
  },
  NONE: 'There are no words on these pages.',
  scanned: v => v.scans === false && v.hasScan ? 'These pages are pictures. Turn on “Read the words in scanned pages”.' : PdfInto.NONE
};

/* =========================================================
   A Word file that looks like the page
   ========================================================= */
const PdfSame = {
  E: pt => Math.round(pt * 12700),
  anchor(n, x, y, w, h, inside, back) {
    const E = this.E; return `<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${251650000 + n * 1024}" behindDoc="${back ? 1 : 0}" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>${E(x)}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${E(y)}</wp:posOffset></wp:positionV><wp:extent cx="${E(w)}" cy="${E(h)}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${n}" name="${back ? 'Page' : 'Words'} ${n}"/><wp:cNvGraphicFramePr/>${inside}</wp:anchor>`;
  },
  run(r) {
    const e = Office.x, sz = Math.max(2, Math.round(r.sz * 2)); if (!r.t) return '';
    return `<w:r><w:rPr><w:rFonts w:ascii="${e(r.font)}" w:hAnsi="${e(r.font)}" w:cs="${e(r.font)}"/>${r.b ? '<w:b/><w:bCs/>' : ''}${r.i ? '<w:i/><w:iCs/>' : ''}${r.c && r.c !== '#000000' ? `<w:color w:val="${r.c.slice(1).toUpperCase()}"/>` : ''}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/>${r.up ? '<w:vertAlign w:val="superscript"/>' : ''}</w:rPr><w:t xml:space="preserve">${e(r.t.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ''))}</w:t></w:r>`;
  },
  text(b, n) {
    const wide = b.w + b.slack, x = b.algn === 'r' ? b.x + b.w - wide : b.algn === 'ctr' ? b.x - (wide - b.w) / 2 : b.x, E = this.E, tall = b.h + b.size * .8;
    const inside = b.paras.map(p => `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="${Math.round(240 * b.space)}" w:lineRule="auto"/><w:jc w:val="${{ r: 'right', ctr: 'center' }[b.algn] || 'left'}"/></w:pPr>${p.runs.map(r => this.run(r)).join('')}</w:p>`).join('');
    return `<w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing>${this.anchor(n, x, b.y, wide, tall, `<a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp><wps:cNvSpPr txBox="1"/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${E(wide)}" cy="${E(tall)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></wps:spPr><wps:txbx><w:txbxContent>${inside}</w:txbxContent></wps:txbx><wps:bodyPr rot="0" vert="horz" wrap="square" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t" anchorCtr="0"><a:noAutofit/></wps:bodyPr></wps:wsp></a:graphicData></a:graphic>`)}</w:drawing></mc:Choice><mc:Fallback/></mc:AlternateContent></w:r>`;
  },
  async docx(scenes) {
    const media = [], rels = []; let n = 0;
    const body = scenes.map((s, k) => {
      let x = ''; if (s.picture) { const png = s.picture.type === 'image/png', id = `rId${rels.length + 1}`, file = `image${rels.length + 1}.${png ? 'png' : 'jpeg'}`, E = this.E; rels.push({ id, file }); media.push({ name: `word/media/${file}`, blob: s.picture }); n++; x += `<w:r><w:drawing>${this.anchor(n, 0, 0, s.W, s.H, `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="${file}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${E(s.W)}" cy="${E(s.H)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`, true)}</w:drawing></w:r>`; }
      for (const b of s.items) if (b.kind === 'text') x += this.text(b, ++n);
      const tw = v => Math.round(v * 20), sect = `<w:sectPr>${k ? '<w:type w:val="nextPage"/>' : ''}<w:pgSz w:w="${tw(s.W)}" w:h="${tw(s.H)}"${s.W > s.H ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="360" w:right="360" w:bottom="360" w:left="360" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`;
      return `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>${k < scenes.length - 1 ? sect : ''}</w:pPr>${x}</w:p>${k < scenes.length - 1 ? '' : sect}`;
    }).join(''), O = Office, R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', RT = 'http://schemas.openxmlformats.org/package/2006/relationships';
    return Zip.write([
      O.part('[Content_Types].xml', `<Types xmlns="${O.CT_NS}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`),
      O.part('_rels/.rels', `<Relationships xmlns="${RT}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`),
      O.part('word/_rels/document.xml.rels', `<Relationships xmlns="${RT}">${rels.map(r => `<Relationship Id="${r.id}" Type="${R}/image" Target="media/${r.file}"/>`).join('')}</Relationships>`),
      O.part('word/document.xml', `<w:document xmlns:w="${O.W_NS}" xmlns:r="${R}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><w:body>${body}</w:body></w:document>`),
      ...media
    ]);
  },
  /** Scenes for some pages, one at a time. */
  async scenes(f, list, v, { say, most, dpi = 144, shapes = false }) {
    const got = await PdfLeaves.read(f, list, { say, scans: false, pics: shapes, most }), out = [], pdf = await PdfView.open(f.bytes.slice());
    try { for (const [k, p] of got.leaves.entries()) { await say(`Page ${p.at + 1}`, .4 + k / list.length * .6); out.push({ ...await PdfPlace.scene(pdf, p, { dpi, shapes }), p }); } } finally { PdfView.close(pdf); }
    return out;
  }
};

/* =========================================================
   Pictures inside a PDF
   ========================================================= */
const PdfPics = {
  /** Every picture in the file: { o, w, h, at: [pages], bytes }. The same picture twice is one picture. */
  async list(f, say = async () => {}) {
    const L = PdfDraw.L, N = s => L.PDFName.of(s), ctx = f.doc.context, masks = new Set(), by = new Map(), out = [], num = (d, k) => d.lookup(N(k))?.asNumber?.() || 0, IMG = N('Image'), FORM = N('Form');
    for (const [, o] of ctx.enumerateIndirectObjects()) if (o instanceof L.PDFRawStream && o.dict.lookup(N('Subtype')) === IMG) for (const k of ['SMask', 'Mask']) { const s = o.dict.get(N(k)); if (s instanceof L.PDFRef) masks.add(s.toString()); }
    const pages = f.doc.getPages(), key = o => { const c = o.contents; let h = 5381; const step = Math.max(1, Math.floor(c.length / 4096)); for (let i = 0; i < c.length; i += step) h = (h * 33 ^ c[i]) >>> 0; return `${c.length}.${h}.${num(o.dict, 'Width')}.${o.dict.get(N('SMask')) || ''}`; };
    for (const [i, p] of pages.entries()) {
      if (!(i % 20)) await say(`Page ${i + 1} of ${pages.length}`, i / pages.length); const seen = new Set();
      const go = (res, deep) => { const x = res?.lookup?.(N('XObject')); if (!(x instanceof L.PDFDict) || deep > 6) return; for (const [, r] of x.entries()) { const id = r.toString(); if (seen.has(id)) continue; seen.add(id); const o = ctx.lookup(r); if (!(o instanceof L.PDFRawStream)) continue; const t = o.dict.lookup(N('Subtype')); if (t === FORM) go(o.dict.lookup(N('Resources')), deep + 1); else if (t === IMG && !masks.has(id) && o.dict.lookup(N('ImageMask')) !== L.PDFBool.True) { const k = by.get(id) ?? key(o); by.set(id, k); const had = out.find(q => q.key === k); if (had) { if (had.at[had.at.length - 1] !== i) had.at.push(i); } else out.push({ key: k, o, w: num(o.dict, 'Width'), h: num(o.dict, 'Height'), at: [i] }); } } };
      go(p.node.Resources?.(), 0);
    }
    return out.filter(q => q.w && q.h);
  },
  /** One of them. A JPG that needs no change is taken as it lies. */
  async get(f, q, { small = 0 } = {}) {
    const L = PdfDraw.L, N = s => L.PDFName.of(s), o = q.o, d = o.dict, fl = d.lookup(N('Filter')), only = fl instanceof L.PDFArray ? fl.size() === 1 && fl.lookup(0) : fl, cs = d.lookup(N('ColorSpace')), rgb = cs === N('DeviceRGB') || cs === N('DeviceGray') || (cs instanceof L.PDFArray && ((cs.lookup(0) === N('ICCBased') && [1, 3].includes(cs.lookup(1)?.dict?.lookup(N('N'))?.asNumber?.())) || cs.lookup(0) === N('CalRGB') || cs.lookup(0) === N('CalGray')));
    if (!small && only === N('DCTDecode') && rgb && !d.has(N('SMask')) && !d.has(N('Mask')) && !d.has(N('Decode'))) return { blob: new Blob([o.contents], { type: 'image/jpeg' }), ext: 'jpg' };
    const one = await L.PDFDocument.create(), p = one.addPage([q.w, q.h]), ref = one.context.register(L.PDFObjectCopier.for(f.doc.context, one.context).copy(o)); p.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(q.w, 0, 0, q.h, 0, 0), L.drawObject(p.node.newXObject('P', ref)), L.popGraphicsState());
    const pdf = await PdfView.open(await one.save()), k = Math.min(1, (small || 5000) / Math.max(q.w, q.h)), clear = d.has(N('SMask')) || d.has(N('Mask'));
    try {
      const page = await pdf.getPage(1), vp = page.getViewport({ scale: k }), c = Pic.canvas(vp.width, vp.height); await page.render({ canvasContext: c.getContext('2d'), viewport: vp, background: clear ? 'rgba(0,0,0,0)' : '#fff' }).promise;
      return { canvas: c, blob: small ? null : await canvasBlob(c, 'image/png'), ext: 'png', clear };
    } finally { PdfView.close(pdf); }
  }
};

/* =========================================================
   Comments, and links
   ========================================================= */
const PdfNotes = {
  KIND: { Highlight: 'Highlight', Underline: 'Underlined', Squiggly: 'Underlined', StrikeOut: 'Crossed out', Text: 'Note', FreeText: 'Typed on the page', Caret: 'Words to add', Ink: 'Drawing', Stamp: 'Stamp', Square: 'Box', Circle: 'Circle', Line: 'Line', PolyLine: 'Line', Polygon: 'Shape', FileAttachment: 'File' },
  bare: u => u.replace(/^(mailto:|tel:|https?:\/\/)/i, '').replace(/^www\./i, '').replace(/\/$/, '').toLowerCase(),
  when(s) { const m = /^D:(\d{4})(\d\d)?(\d\d)?(\d\d)?(\d\d)?/.exec(s || ''); return m ? new Date(+m[1], (m[2] || 1) - 1, +(m[3] || 1), +(m[4] || 0), +(m[5] || 0)) : null; },
  async read(f, say = async () => {}) {
    const lib = await PdfView.load(), pdf = await PdfView.open(f.bytes.slice()), notes = [], links = [], said = (items, boxes) => { const got = []; for (const [x0, y0, x1, y1] of boxes) DocFromPdf.mark(items.map(t => ({ ...t })), x0, y0, x1, y1, t => got.push(t)); return got.length ? DocFromPdf.whole(DocFromPdf.lines(got).map(l => DocFromPdf.plain(DocFromPdf.runs(l.items, l))).join(' ').replace(/(\p{Ll})- (?=\p{Ll})/gu, '$1')) : ''; };
    try {
      for (let i = 0; i < pdf.numPages; i++) {
        if (!(i % 5)) await say(`Page ${i + 1} of ${pdf.numPages}`, i / pdf.numPages);
        const page = await pdf.getPage(i + 1), vp = page.getViewport({ scale: 1 }), all = await page.getAnnotations().catch(() => []), got = (await PdfView.wordsOn(page)).items.filter(t => t.str), items = got.map(t => { const m = lib.Util.transform(vp.transform, t.transform); return { str: t.str, x: m[4], y: m[5], w: Math.abs(t.width) || 0, size: Math.abs(m[3]) || t.height || 10 }; });
        const have = new Set();
        for (const a of all) {
          if (a.subtype === 'Link') { const url = a.url || a.unsafeUrl; if (!url) continue; const w = said(items, DocFromPdf.quads({ rect: a.rect }, vp)); if (!links.some(l => l.url === url && l.at === i && l.words === w)) links.push({ at: i, url, words: w, y: vp.convertToViewportPoint(0, a.rect[3])[1] }); have.add(this.bare(url)); continue; }
          const kind = this.KIND[a.subtype]; if (!kind || a.hidden) continue; const marked = /^(Highlight|Underline|Squiggly|StrikeOut)$/.test(a.subtype), text = (a.contentsObj?.str || a.textContent?.join('\n') || a.contents || '').trim(), words = marked ? said(items, DocFromPdf.quads(a, vp)) : ''; if (!text && !words && !/Ink|Stamp|Square|Circle|Line|Poly/.test(a.subtype)) continue;
          notes.push({ at: i, id: a.id, to: a.inReplyTo || '', kind, marked, words, text: text === words ? '' : text, who: (a.titleObj?.str || '').trim(), when: this.when(a.modificationDate || a.creationDate), c: a.color?.length === 3 ? DocFromPdf.hex(...a.color) : '', y: vp.convertToViewportPoint(0, a.rect[3])[1], x: a.rect[0] });
        }
        // Addresses that are written out but cannot be tapped.
        const ls = DocFromPdf.lines(items), put = (url, words, y) => { const k = this.bare(url); if (have.has(k) || [...have].some(h => h.includes(k) || k.includes(h) && h.length > 8)) return; have.add(k); links.push({ at: i, url, words, y, plain: true }); };
        for (const l of ls) { const t = DocFromPdf.plain(DocFromPdf.runs(l.items, l)); for (const m of t.matchAll(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g)) put(`mailto:${m[0]}`, m[0], l.y); for (const m of t.matchAll(/\b(?:https?:\/\/|www\.)[^\s<>"“”]+[^\s<>"“”.,;:!?)\]]/gi)) put(/^http/i.test(m[0]) ? m[0] : `https://${m[0]}`, m[0], l.y); }
        page.cleanup?.();
      }
    } finally { PdfView.close(pdf); }
    const order = (a, b) => a.at - b.at || a.y - b.y || (a.x || 0) - (b.x || 0); notes.sort(order); links.sort(order);
    // An answer to a comment stands under it.
    const flat = [], put = n => { if (flat.includes(n)) return; flat.push(n); for (const r of notes) if (r.to && r.to === n.id) { r.reply = true; put(r); } }; for (const n of notes) if (!n.to || !notes.some(q => q.id === n.to)) put(n); return { notes: flat, links };
  },
  day: d => d ? d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '',
  /** Rows as the kind of file that was asked for. */
  async file(f, more, head, rows, to, html) {
    const name = `${ToolKit.base(f.name)} ${more}`;
    if (to === 'sheet') { const s = PdfCells.sheet(more[0].toUpperCase() + more.slice(1), [head.map(t => ({ t, b: 1 })), ...rows.map(r => r.map(t => ({ t: String(t) })))], { head: 1 }), content = SheetBook.save({ sheets: [s], at: 0 }); return { name, kind: 'sheet', content, blob: new Blob([content], { type: 'text/csv' }) }; }
    if (to === 'text') return { name: `${name}.txt`, kind: 'text', blob: new Blob([DocHtml.text(html).trim()], { type: 'text/plain' }) };
    const content = DocHtml.clean(html); return { name, kind: 'doc', content, blob: new Blob([content], { type: 'text/html' }) };
  }
};

/* =========================================================
   The tools
   ========================================================= */
ToolKit.add({
  'pdf-to-doc': {
    title: 'PDF to Word', sub: 'The words, tables and pictures of a PDF, ready to change.', takes: 'pdf', many: true, sample: 1, go: 'Make the document', slow: 'Looking at the pages',
    prepare: job => PdfInto.ready(job), views: PdfInto.views, named: PdfInto.named,
    fields: [
      { id: 'way', type: 'pick', label: 'What matters most', options: [['flow', 'Easy to change'], ['same', 'Looks the same']], hint: v => v.way === 'same' ? 'Every page keeps its look. The words are in boxes that stay where they were.' : 'The text runs on from page to page, with real headings, lists and tables.' },
      { id: 'to', type: 'pick', label: 'Kind of file', options: [['docx', 'Word'], ['odt', 'OpenDocument'], ['rtf', 'RTF']], when: v => v.way !== 'same' },
      ...PdfDraw.WHICH, PdfInto.SCANS,
      { id: 'pics', type: 'switch', label: 'Keep the pictures', value: true, when: v => v.way !== 'same' },
      { id: 'colours', type: 'switch', label: 'Keep the colours', hint: 'Of words, marked words and table cells', value: true, when: v => v.way !== 'same' },
      { id: 'edges', type: 'switch', label: 'Keep headers and footers', hint: 'They go to the top and bottom of every page', value: true, when: v => v.way !== 'same' },
      { id: 'apart', type: 'switch', label: 'Start every PDF page on a new page', value: false, when: v => v.way !== 'same' }
    ],
    async show(job) {
      const f = job.files[0], v = job.v, i = PdfInto.at(job), n = job.turn;
      if (v.way === 'same') { const pdf = await PdfView.open(f.bytes.slice()); try { return (await PdfView.renderPage(pdf, i + 1, { targetWidth: 620 })).canvas; } finally { PdfView.close(pdf); } }
      const got = await PdfInto.doc(f, [i], { ...v, apart: false }, {}); if (n !== job.turn) return 'One moment'; if (got.none) return PdfInto.scanned(v);
      return PdfInto.face(await ExportCentre.render('doc', got.out.content, { name: 'x', page: { ...got.out.page, numbers: false } }));
    },
    run: (files, v, { say }) => PdfInto.each(files, v, say, async (f, list, o) => {
      const base = ToolKit.base(f.name);
      if (v.way === 'same') {
        const scenes = await PdfSame.scenes(f, list, v, o); if (!scenes.some(s => s.items.length)) return { files: [], note: `${f.name} has no words that can be changed, only pictures of them. Choose “Easy to change”, and its words are read from the picture.` };
        const blob = new Blob([await PdfSame.docx(scenes)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }); return { files: [{ name: `${base}.docx`, blob }], note: 'Open it in Word or another office program. A line can end in a different place when a font is not on your device.' };
      }
      const got = await PdfInto.doc(f, list, v, o); if (got.none) return { files: [], note: PdfInto.scanned(v), sum: got.sum }; const { content, page, note } = got.out;
      if (v.to && v.to !== 'docx') { const d = await DocOut.file(v.to, { name: f.name, html: content, page }); return { files: [{ name: `${base}.${v.to}`, kind: 'doc', bring: true, blob: d.blob }], note, sum: got.sum }; }
      return { files: [{ name: base, kind: 'doc', content, props: { page }, blob: new Blob([content], { type: 'text/html' }) }], note: files.length > 1 ? 'Drawings and exact positions were not kept, so check the documents against the PDFs.' : note, sum: got.sum };
    })
  },

  'pdf-to-sheet': {
    title: 'PDF to Excel', sub: 'The tables in a PDF, as a spreadsheet you can add up.', takes: 'pdf', many: true, sample: 1, go: 'Make the spreadsheet', slow: 'Looking at the pages',
    prepare: job => PdfInto.ready(job),
    views: job => Math.max(1, job.sheets?.length || 1), named: job => { const s = job.sheets?.[job.at || 0]; return s ? `${s.name} · ${PdfInto.s(s.size, 'row')}${job.sheets.length > 1 ? ` · ${(job.at || 0) + 1} of ${job.sheets.length}` : ''}` : ''; },
    fields: [
      { id: 'what', type: 'pick', label: 'What to take', options: [['tables', 'Only the tables'], ['all', 'Everything on the page']] },
      { id: 'tabs', type: 'pick', label: 'Put them', options: [['table', 'Each table on its own sheet'], ['one', 'All on one sheet'], ['page', 'Each page on its own sheet']], when: v => v.what === 'tables' },
      { id: 'tabs2', type: 'pick', label: 'Put them', options: [['one', 'All on one sheet'], ['page', 'Each page on its own sheet']], when: v => v.what === 'all' },
      { id: 'to', type: 'pick', label: 'Kind of file', options: [['xlsx', 'Excel'], ['csv', 'CSV']] },
      ...PdfDraw.WHICH, PdfInto.SCANS,
      { id: 'looks', type: 'switch', label: 'Keep the colours', hint: 'Behind the cells, and of the words', value: true, when: v => v.to !== 'csv' },
      { type: 'note', label: 'A table that goes on over several pages becomes one table. Amounts and dates become real numbers and dates. In a bank statement, the balances are checked.' }
    ],
    make(leaves, v) {
      const book = [], checks = [], tabs = v.what === 'all' ? v.tabs2 || 'one' : v.tabs, names = new Set(), name = want => { const b = want.replace(/[\\/?*[\]:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 28) || 'Sheet'; let n = b, k = 2; while (names.has(n.toLowerCase())) n = `${b.slice(0, 25)} ${k++}`; names.add(n.toLowerCase()); return n; };
      const add = (title, rows, o = {}) => { if (!rows.some(r => r.some(c => c?.t))) return; const s = PdfCells.sheet(name(title), rows, { looks: v.looks !== false, ...o }); s.size = rows.length; const ck = o.head && PdfCells.check(s, rows, o.head); if (ck) checks.push({ ...ck, name: s.name }); s.rows = rows; book.push(s); };
      if (v.what === 'all') { const all = leaves.map(p => PdfTable.everything(p)); if (tabs === 'page') all.forEach((r, k) => add(`Page ${leaves[k].at + 1}`, r)); else add('Sheet 1', all.flatMap((r, k) => k ? [[], ...r] : r)); return { book, checks }; }
      const lists = tabs === 'page' ? leaves.map(p => PdfTable.gather([p])) : [PdfTable.gather(leaves)];
      lists.forEach((tables, k) => {
        if (tabs === 'table' || tables.length === 1) tables.forEach((t, i) => add(tabs === 'page' ? `Page ${leaves[k].at + 1}` : t.name || (tables.length > 1 ? `Table ${i + 1}` : 'Table'), t.rows, { head: t.head }));
        else if (tables.length) { const rows = []; tables.forEach((t, i) => { if (i) rows.push([]); if (t.name) rows.push([{ t: t.name, b: true, free: true }]); t.rows.forEach((r, n) => rows.push(Object.assign([...r], { head: Boolean(t.head && !n) }))); }); add(tabs === 'page' ? `Page ${leaves[k].at + 1}` : 'All tables', rows); }
      });
      return { book, checks };
    },
    said(checks) { return checks.map(c => c.bad.length ? `${c.name}: ${PdfInto.s(c.bad.length, 'balance')} of ${c.n} ${c.bad.length === 1 ? 'does' : 'do'} not add up. Marked in yellow: row ${c.bad.slice(0, 8).map(y => y + 1).join(', ')}${c.bad.length > 8 ? ' and more' : ''}.` : `${c.name}: all ${c.n} balances add up.`).join(' '); },
    async show(job) {
      const f = job.files[0], v = job.v, key = JSON.stringify([v, f.name, f.bytes.length]);
      if (job.key !== key) {
        const list = PdfDraw.which(v, f.pages), few = list.slice(0, v.hasScan && v.scans ? 1 : 10), turn = job.turn, got = await PdfLeaves.read(f, few, { pics: false, scans: v.scans }); if (turn !== job.turn) return 'One moment';
        const { book } = this.make(got.leaves, v); job.sheets = book; job.key = key; job.at = Math.min(job.at || 0, Math.max(0, book.length - 1)); job.few = few.length < list.length ? few.length : 0;
      }
      const s = job.sheets[job.at || 0]; if (!s) return v.what === 'tables' && !(v.hasScan && !v.scans) ? 'No table was found on these pages. Choose “Everything on the page” to take the words as they stand.' : PdfInto.scanned(v);
      return this.table(s, job.few);
    },
    /** A sheet as it will be, the first rows of it. */
    table(s, few) {
      const was = SheetCalc.book, box = document.createElement('div'); box.className = 'tk-free pi-sheet no-swipe'; box.tabIndex = 0;
      SheetCalc.use({ sheets: [s], at: 0 });
      try {
        const [w, h] = SheetCalc.size(s), W = Math.min(w, 26), H = Math.min(h, 60);
        box.innerHTML = `<table><thead><tr><th></th>${Array.from({ length: W }, (_, c) => `<th>${colName(c)}</th>`).join('')}</tr></thead><tbody>${Array.from({ length: H }, (_, r) => `<tr><th>${r + 1}</th>${Array.from({ length: W }, (_, c) => { const ref = refOf(c, r), l = s.style[ref] || {}, t = SheetCalc.show(ref, 0), raw = s.cells[ref], n = raw && raw[0] !== "'" && (l.nf || readNumber(raw) !== null), ink = l.c || (l.bg ? DocFromPdf.light(l.bg) > .4 ? '#1c2423' : '#ffffff' : ''); return `<td style="${l.b ? 'font-weight:700;' : ''}${l.bg ? `background:${l.bg};` : ''}${ink ? `color:${ink};` : ''}${n || l.al === 'r' ? 'text-align:right' : ''}">${esc(t)}</td>`; }).join('')}</tr>`).join('')}</tbody></table>${h > H || few ? `<p class="tiny">${h > H ? `The first ${H} rows.` : ''}${few ? ` From the first ${PdfInto.s(few, 'page')}. All the chosen pages are used.` : ''}</p>` : ''}`;
      } finally { if (was) SheetCalc.use(was); }
      return box;
    },
    run: (files, v, { say }) => PdfInto.each(files, v, say, async (f, list, o) => {
      const me = ToolKit.T['pdf-to-sheet'], got = await PdfLeaves.read(f, list, { ...o, pics: false, scans: v.scans !== false }); let { book, checks } = me.make(got.leaves, { what: 'tables', tabs: 'table', ...v }), note = '';
      if (!book.length && v.what !== 'all') { ({ book } = me.make(got.leaves, { ...v, what: 'all', tabs2: 'page' })); if (book.length) note = `No table was found in ${f.name}, so its words were taken as they stand.`; }
      if (!book.length) return { files: [], note: PdfInto.scanned(v), sum: got }; const base = ToolKit.base(f.name), sheets = book.map(({ name, cells, style, width, frozen }) => ({ name, cells, style, width, frozen }));
      note ||= `${PdfInto.s(book.length, 'sheet')}, ${PdfInto.s(book.reduce((n, s) => n + s.size, 0), 'row')}. ${me.said(checks) || 'Check the figures against the PDF.'}`;
      if (v.to === 'csv') return { files: sheets.map(s => ({ name: `${base}${sheets.length > 1 ? ` ${s.name}` : ''}.csv`, kind: 'sheet', bring: true, blob: new Blob(['\ufeff', SheetBook.csv({ sheets: [s], at: 0 }, 0)], { type: 'text/csv' }) })), note, sum: got };
      const content = SheetBook.save({ sheets, at: 0 }); return { files: [{ name: base, kind: 'sheet', content, blob: new Blob([content], { type: 'text/csv' }) }], note, sum: got };
    })
  },

  'pdf-to-slides': {
    title: 'PDF to PowerPoint', sub: 'Every page becomes a slide you can change.', takes: 'pdf', many: true, sample: 1, go: 'Make the slides',
    views: PdfInto.views, named: PdfInto.named,
    fields: [
      { id: 'way', type: 'pick', label: 'Each page as', options: [['words', 'Words you can change'], ['pic', 'One picture']], hint: v => v.way === 'pic' ? 'It looks exactly the same, but the words cannot be changed.' : 'Words are in text boxes. Boxes, lines and photos can be moved when the page is simple. Other drawings stay as a picture behind the words.' },
      { id: 'size', type: 'pick', label: 'Slide', options: [['page', 'The shape of the page'], ['wide', 'Wide, 16:9'], ['old', 'Square, 4:3']] },
      ...PdfDraw.WHICH,
      { id: 'dpi', type: 'pick', label: 'Pictures', options: [[150, 'Good'], [220, 'Sharper, larger file']] },
      { id: 'notes', type: 'switch', label: 'Put the words in the notes too', hint: 'So they can be searched and copied', value: false }
    ],
    async slides(f, list, v, { say = async () => {} }) {
      const words = v.way === 'words', got = await PdfLeaves.read(f, list, { say, scans: false, pics: words }), pdf = await PdfView.open(f.bytes.slice()), out = [], px = 96 / 72, a = got.leaves[0], W = v.size === 'wide' ? 1280 : v.size === 'old' ? 960 : a.W * px, H = v.size === 'wide' ? 720 : v.size === 'old' ? 720 : a.H * px; let flat = 0;
      try {
        for (const [n, p] of got.leaves.entries()) {
          await say(`Page ${p.at + 1}`, .3 + n / list.length * .6); const k = Math.min(W / p.W, H / p.H), X = (W - p.W * k) / 2, Y = (H - p.H * k) / 2, whole = { x: X, y: Y, w: p.W * k, h: p.H * k }, notes = v.notes || (words && p.scan) ? DocFromPdf.lines(p.items).map(l => DocFromPdf.plain(DocFromPdf.runs(l.items, l))).join('\n') : '';
          if (!words || p.scan) { if (words) flat++; const c = (await PdfView.renderPage(pdf, p.at + 1, { dpi: +v.dpi || 150 })).canvas; out.push({ items: [{ kind: 'pic', ...whole, blob: await canvasBlob(c, 'image/jpeg', .88) }], notes }); continue; }
          const s = await PdfPlace.scene(pdf, p, { dpi: +v.dpi || 150 }), items = s.picture ? [{ kind: 'pic', ...whole, blob: s.picture }] : []; if (!s.items.some(i => i.kind === 'text') && s.picture) flat++;
          for (const i of s.items) {
            const at = { ...i, x: X + i.x * k, y: Y + i.y * k, w: i.w * k, h: i.h * k }; if (i.line) at.line = { ...i.line, w: i.line.w * k / px };
            if (i.kind === 'text') { const more = i.slack * k; at.kind = 'shape'; at.wrap = true; at.inset = [0, 0, 0, 0]; at.w += more; at.h += i.size * .3 * k; if (i.algn === 'r') at.x -= more; if (i.algn === 'ctr') at.x -= more / 2; at.paras = i.paras.map(q => ({ algn: i.algn, space: i.space === 1 ? 0 : i.space, runs: q.runs.map(r => ({ ...r, sz: r.sz * k / px })) })); }
            items.push(at);
          }
          out.push({ items, notes });
        }
      } finally { PdfView.close(pdf); }
      return { m: { w: W, h: H, slides: out }, flat };
    },
    async show(job) {
      const v = job.v, i = PdfInto.at(job), { m } = await this.slides(job.files[0], [i], { ...v, notes: false, dpi: 110 }, {}), p = await SlideBuild.make(m); try { return PdfInto.face(await ExportCentre.render('deck', await p.save()), 1, 640); } finally { p.close(); }
    },
    async run(files, v, { say }) {
      return PdfInto.each(files, v, say, async (f, list, o) => {
        const { m, flat } = await ToolKit.T['pdf-to-slides'].slides(f, list, v, o); await o.say('Putting the slides together', .95);
        const p = await SlideBuild.make(m); try { return { files: [{ name: PdfDraw.name(f, '', 'pptx'), kind: 'deck', blob: await p.save() }], note: v.way === 'words' ? `${flat ? `${PdfInto.s(flat, 'page')} ${flat === 1 ? 'is' : 'are'} one picture, because ${flat === 1 ? 'it has' : 'they have'} no words that can be changed. ` : ''}A line can end in a different place when a font is not on your device.` : '' }; } finally { p.close(); }
      });
    }
  },

  'pdf-to-pics': {
    title: 'PDF to pictures', sub: 'Every page as a picture.', takes: 'pdf', many: true, sample: 1, go: 'Make the pictures',
    views: job => job.v.join === 'each' ? PdfInto.views(job) : 1, named: job => job.v.join === 'each' ? `${PdfInto.named(job)}${job.dots ? ` · ${job.dots}` : ''}` : job.dots || '',
    fields: [
      { id: 'type', type: 'pick', label: 'Kind', options: [['jpeg', 'JPG'], ['png', 'PNG'], ['webp', 'WebP']] },
      { id: 'join', type: 'pick', label: 'Pages', options: [['each', 'One picture each'], ['long', 'One long picture'], ['grid', 'Many on one sheet']] },
      { id: 'cols', type: 'pick', label: 'Pages beside each other', options: [[2, '2'], [3, '3'], [4, '4']], value: 3, when: v => v.join === 'grid' },
      { id: 'dpi', type: 'pick', label: 'Sharpness', options: [[100, 'For a screen'], [200, 'For printing'], [300, 'Very sharp'], ['own', 'My own width']], value: 200, when: v => v.join === 'each' },
      { id: 'wide', type: 'number', label: 'Width in dots', min: 50, max: 5000, value: 1080, when: v => v.join === 'each' && v.dpi === 'own' },
      ...PdfDraw.WHICH,
      { id: 'ink', type: 'pick', label: 'Colour', options: [['', 'As it is'], ['grey', 'Grey'], ['bw', 'Black and white']] },
      { id: 'trim', type: 'switch', label: 'Cut off the white edges' },
      { id: 'clear', type: 'switch', label: 'See-through paper', hint: 'Only the words and drawings, with nothing behind them', when: v => v.type !== 'jpeg' && v.join === 'each' && v.ink !== 'bw' },
      { id: 'max', type: 'pick', label: 'Size of each file', options: [[0, 'Any'], [100, 'Under 100 KB'], [200, 'Under 200 KB'], [500, 'Under 500 KB'], [1000, 'Under 1 MB']], when: v => v.type !== 'png' }
    ],
    /** One page, drawn as it was asked for. */
    async page(pdf, i, v, scale) {
      const page = await pdf.getPage(i + 1), one = page.getViewport({ scale: 1 }); let k = scale || (v.dpi === 'own' ? (+v.wide || 1080) / one.width : (+v.dpi || 200) / 72); k = Math.min(k, 6000 / Math.max(one.width, one.height));
      const go = async k => { const vp = page.getViewport({ scale: k }), c = Pic.canvas(vp.width, vp.height), clear = v.clear && v.type !== 'jpeg' && v.join === 'each' && v.ink !== 'bw'; await page.render({ canvasContext: c.getContext('2d', { willReadFrequently: true }), viewport: vp, background: clear ? 'rgba(0,0,0,0)' : '#fff' }).promise; return v.trim ? this.trim(c) : c; };
      let c = await go(k); if (v.trim && v.dpi === 'own' && v.join === 'each' && c.width < v.wide * .98) c = await go(Math.min(k * v.wide / c.width, 6000 / Math.max(one.width, one.height)));
      if (v.dpi === 'own' && !scale && v.join === 'each' && Math.abs(c.width - v.wide) > 0 && Math.abs(c.width - v.wide) < v.wide * .03) { const n = Pic.canvas(v.wide, c.height * v.wide / c.width), g = n.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, n.width, n.height); c = n; }
      return v.ink ? this.ink(c, v.ink) : c;
    },
    trim(c) {
      const g = c.getContext('2d', { willReadFrequently: true }), { data: d, width: W, height: H } = g.getImageData(0, 0, c.width, c.height); let x0 = W, y0 = H, x1 = -1, y1 = -1;
      for (let y = 0; y < H; y++) for (let x = 0, i = y * W * 4; x < W; x++, i += 4) if (d[i + 3] > 12 && (d[i] < 244 || d[i + 1] < 244 || d[i + 2] < 244)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; y1 = y; }
      if (x1 < 0) return c; const e = Math.round(Math.max(6, W * .012)); x0 = Math.max(0, x0 - e); y0 = Math.max(0, y0 - e); x1 = Math.min(W, x1 + e + 1); y1 = Math.min(H, y1 + e + 1); const n = Pic.canvas(x1 - x0, y1 - y0); n.getContext('2d', { willReadFrequently: true }).drawImage(c, -x0, -y0); return n;
    },
    ink(c, how) {
      const g = c.getContext('2d', { willReadFrequently: true }), im = g.getImageData(0, 0, c.width, c.height), d = im.data; let cut = 150;
      const grey = i => .299 * d[i] + .587 * d[i + 1] + .114 * d[i + 2];
      if (how === 'bw') { const n = new Uint32Array(256); for (let i = 0; i < d.length; i += 4) n[grey(i) | 0]++; let sum = 0, all = 0, wb = 0, sb = 0, top = -1; for (let i = 0; i < 256; i++) { sum += i * n[i]; all += n[i]; } for (let i = 0; i < 256; i++) { wb += n[i]; if (!wb || wb === all) continue; sb += i * n[i]; const a = sb / wb, b = (sum - sb) / (all - wb), v = wb * (all - wb) * (a - b) ** 2; if (v > top) { top = v; cut = i; } } cut = Math.max(90, Math.min(210, cut)); }
      for (let i = 0; i < d.length; i += 4) { const v = how === 'bw' ? grey(i) > cut ? 255 : 0 : grey(i); d[i] = d[i + 1] = d[i + 2] = v; } g.putImageData(im, 0, 0); return c;
    },
    async make(f, list, v, { say = async () => {}, few = 0 }) {
      const pdf = await PdfView.open(f.bytes.slice()), pick = few ? list.slice(0, few) : list;
      try {
        if (v.join === 'each') return [];
        const sizes = []; for (const i of pick) { const vp = (await pdf.getPage(i + 1)).getViewport({ scale: 1 }); sizes.push(vp); }
        if (v.join === 'long') {
          const cs = [], tall = sizes.reduce((n, s) => n + s.height, 0), wide = Math.max(...sizes.map(s => s.width)), k = Math.min((few ? 500 : 1500) / wide, 14000 / tall); for (const [n, i] of pick.entries()) { await say(`Page ${i + 1}`, n / pick.length); cs.push(await this.page(pdf, i, v, k)); }
          const W = Math.max(...cs.map(c => c.width)), c = Pic.canvas(W, cs.reduce((n, x) => n + x.height, 0)), g = c.getContext('2d'); let y = 0; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); for (const x of cs) { g.drawImage(x, (W - x.width) / 2, y); y += x.height; } return [c];
        }
        // Pages in rows, with their numbers under them.
        const cols = Math.min(+v.cols, pick.length), W = few ? 620 : 2000, gap = W * .02, w = (W - gap * (cols + 1)) / cols, h = Math.max(...sizes.map(s => s.height / s.width)) * w, foot = w * .09, per = Math.max(1, Math.floor(6000 / (h + foot + gap))) * cols, out = [];
        for (let a = 0; a < pick.length; a += per) {
          const set = pick.slice(a, a + per), rows = Math.ceil(set.length / cols), c = Pic.canvas(W, gap + rows * (h + foot + gap)), g = c.getContext('2d'); g.fillStyle = '#eef2f1'; g.fillRect(0, 0, c.width, c.height); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${foot * .55}px Manrope, Arial, sans-serif`;
          for (const [n, i] of set.entries()) { await say(`Page ${i + 1}`, (a + n) / pick.length); const x = gap + (n % cols) * (w + gap), y = gap + Math.floor(n / cols) * (h + foot + gap), p = await this.page(pdf, i, v, w / sizes[a + n].width), z = Math.min(w / p.width, h / p.height); g.fillStyle = '#fff'; g.fillRect(x + (w - p.width * z) / 2, y + (h - p.height * z) / 2, p.width * z, p.height * z); g.drawImage(p, x + (w - p.width * z) / 2, y + (h - p.height * z) / 2, p.width * z, p.height * z); g.fillStyle = '#44524f'; g.fillText(String(i + 1), x + w / 2, y + h + foot / 2); }
          out.push(c);
        }
        return out;
      } finally { PdfView.close(pdf); }
    },
    async show(job) {
      const f = job.files[0], v = job.v, list = PdfDraw.which(v, f.pages);
      if (v.join !== 'each') { const cs = await this.make(f, list, v, { few: v.join === 'long' ? 3 : +v.cols * 2 }); job.dots = list.length > (v.join === 'long' ? 3 : +v.cols * 2) ? `The first ${v.join === 'long' ? 3 : +v.cols * 2} of ${list.length} pages` : ''; return cs[0]; }
      const pdf = await PdfView.open(f.bytes.slice()); try { const i = PdfInto.at(job), one = (await pdf.getPage(i + 1)).getViewport({ scale: 1 }), want = v.dpi === 'own' ? (+v.wide || 1080) / one.width : v.dpi / 72, k = Math.min(want, 700 / one.width), c = await this.page(pdf, i, v, k); job.dots = `${Math.round(c.width * want / k)} × ${Math.round(c.height * want / k)}`; job.pale = v.clear; return c; } finally { PdfView.close(pdf); }
    },
    over(job, box, el) { el.classList.toggle('is-clear', Boolean(job.v.clear && job.v.type !== 'jpeg' && job.v.join === 'each' && job.v.ink !== 'bw')); },
    async run(files, v, { say }) {
      const type = `image/${v.type}`, ext = v.type === 'jpeg' ? 'jpg' : v.type, max = v.type === 'png' ? 0 : +v.max || 0; let over = 0;
      const save = async (c, name) => { let blob, ok = true; for (let z = 1; ; z *= .82) { const d = z === 1 ? c : Pic.canvas(c.width * z, c.height * z); if (z < 1) { const g = d.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, d.width, d.height); } if (!max) { blob = await Pic.encode(d, type, .92); break; } ({ blob, ok } = await Pic.fit(d, { max: max * .98, type })); const poor = !ok; if (!poor || z < .2) break; } if (!ok) over++; return { name, kind: 'image', blob }; };
      const got = await PdfInto.each(files, v, say, async (f, list, o) => {
        const me = ToolKit.T['pdf-to-pics'], out = []; if (v.join !== 'each') { const cs = await me.make(f, list, v, o); for (const [i, c] of cs.entries()) out.push(await save(c, PdfDraw.name(f, `${v.join === 'long' ? 'long' : 'pages'}${cs.length > 1 ? ` ${i + 1}` : ''}`, ext))); return { files: out }; }
        const pdf = await PdfView.open(f.bytes.slice()), wide = String(f.pages).length; try { for (const [k, i] of list.entries()) { await o.say(`Page ${i + 1}`, k / list.length); out.push(await save(await me.page(pdf, i, v), PdfDraw.name(f, `page ${String(i + 1).padStart(wide, '0')}`, ext))); } } finally { PdfView.close(pdf); } return { files: out };
      });
      if (over) got.note = `${PdfInto.s(over, 'picture')} could not be made that small.`; return got;
    }
  },

  'pdf-pictures': {
    title: 'Take out pictures', sub: 'The photos and logos in a PDF, each as its own file.', takes: 'pdf', sample: 1, go: 'Take them out', slow: 'Looking for pictures', each: true,
    async prepare(job) { const f = job.files[0]; f.pics = await PdfPics.list(f); job.off = new Set(); if (!job.v.min && !f.pics.some(q => Math.max(q.w, q.h) >= 100)) job.v.min = '0'; },
    fields: job => [
      ...(job.files[0].pics.some(q => Math.max(q.w, q.h) < 100) && job.files[0].pics.some(q => Math.max(q.w, q.h) >= 100) ? [{ id: 'min', type: 'pick', label: 'Small ones', options: [[100, 'Leave out under 100 dots'], [0, 'Show all']] }] : []),
      { id: 'type', type: 'pick', label: 'Save as', options: [['', 'As they are'], ['jpeg', 'JPG'], ['png', 'PNG']], hint: v => v.type === 'jpeg' ? 'See-through parts become white.' : v.type === 'png' ? 'Nothing is lost, but the files are larger.' : 'JPG photos stay exactly as they were put in. Others become PNG.' },
      { type: 'html', html: job => `<div class="tk-chips"><button class="chip" data-tk="own" data-o="all">Choose all</button><button class="chip" data-tk="own" data-o="none">Choose none</button></div>` }
    ],
    big: job => job.files[0].pics.filter(q => Math.max(q.w, q.h) >= +(job.v.min ?? 100)),
    async show(job) {
      const f = job.files[0], list = this.big(job), box = document.createElement('div'), turn = job.turn; if (!list.length) return f.pics.length ? 'Only very small pictures. Choose “Show all” to see them.' : 'There are no pictures in this PDF. To save a drawing or a whole page, use “PDF to pictures”.';
      box.className = 'tk-free wk-list is-pics no-swipe'; const some = list.slice(0, 60);
      for (const q of some) if (!q.face) { try { const { canvas, blob } = await PdfPics.get(f, q, { small: 240 }); q.face = canvas ? canvas.toDataURL('image/png') : URL.createObjectURL(blob); } catch (err) { console.warn(err); q.bad = true; } if (turn !== job.turn || job !== ToolKit.job) return 'One moment'; }
      box.innerHTML = some.map(q => { const n = f.pics.indexOf(q), on = !job.off.has(n) && !q.bad, at = `Page ${q.at.slice(0, 3).map(i => i + 1).join(', ')}${q.at.length > 3 ? '…' : ''}`; return `<button type="button" class="wk-tick${on ? ' on' : ''}" role="checkbox" aria-checked="${on}" aria-label="Picture ${n + 1}, ${at.toLowerCase()}" ${q.bad ? 'disabled' : ''} data-tk="own" data-o="tick" data-key="${n}"><i>${icon('i-check')}</i><span>${q.bad ? 'Cannot be read' : `<img src="${q.face}" alt="">`}<small>${at}<br>${q.w} × ${q.h}</small></span></button>`; }).join('') + (list.length > some.length ? `<p class="tiny">And ${list.length - some.length} more, which are taken out too.</p>` : ''); this.count(job); return box;
    },
    count(job) { const n = this.big(job).filter(q => !job.off.has(job.files[0].pics.indexOf(q)) && !q.bad).length, b = $('#tk [data-tk="make"]'); if (b) { b.disabled = !n; b.textContent = n ? `Take out ${PdfInto.s(n, 'picture')}` : 'Choose a picture'; } },
    act(job, o, b) { if (o === 'tick') { const n = +b.dataset.key, on = job.off.has(n); if (on) job.off.delete(n); else job.off.add(n); b.classList.toggle('on', on); b.setAttribute('aria-checked', on); } else { job.off = new Set(o === 'none' ? job.files[0].pics.keys() : []); for (const t of $$('#tk .wk-tick:not(:disabled)')) { t.classList.toggle('on', o === 'all'); t.setAttribute('aria-checked', o === 'all'); } } this.count(job); },
    shown(job) { this.count(job); },
    async run([f], v, { say }) {
      const off = ToolKit.job?.off || new Set(), all = f.pics || await PdfPics.list(f), list = all.filter((q, i) => !off.has(i) && !q.bad && Math.max(q.w, q.h) >= +(v.min ?? 100)), out = [], many = new Map(); let lost = 0;
      for (const [k, q] of list.entries()) {
        await say(`Picture ${k + 1} of ${list.length}`, k / list.length);
        try {
          let { blob, ext, canvas } = await PdfPics.get(f, q); if (v.type && ext !== (v.type === 'jpeg' ? 'jpg' : 'png')) { const im = canvas || await ToolKit.decode(blob), c = Pic.canvas(im.width, im.height), g = c.getContext('2d'); if (v.type === 'jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(im, 0, 0); im.close?.(); blob = await Pic.encode(c, `image/${v.type}`, .94); ext = v.type === 'jpeg' ? 'jpg' : 'png'; }
          const at = q.at[0] + 1, n = (many.get(at) || 0) + 1; many.set(at, n); out.push({ name: `${ToolKit.base(f.name)} page ${at} picture ${n}.${ext}`, kind: 'image', blob });
        } catch (err) { console.warn(err); lost++; }
      }
      return { files: out, note: out.length ? lost ? `${PdfInto.s(lost, 'picture')} could not be read.` : '' : 'There are no pictures in this PDF. If it is a drawing, use “PDF to pictures”.' };
    }
  },

  'pdf-to-text': {
    title: 'PDF to text', sub: 'Only the words, to copy or keep.', takes: 'pdf', many: true, sample: 1, go: 'Make the text file', slow: 'Looking at the pages',
    prepare: job => PdfInto.ready(job), views: PdfInto.views, named: PdfInto.named,
    fields: job => [
      { type: 'html', html: () => `<div class="tk-chips" style="justify-content:center;margin-top:var(--s3)"><button class="chip" data-tk="own" data-o="copy">${icon('i-copy')} Copy this page</button>${job.files[0].pages > 1 || job.files.length > 1 ? '<button class="chip" data-tk="own" data-o="copyall">Copy all of it</button>' : ''}</div>` },
      { id: 'way', type: 'pick', label: 'Lines', options: [['read', 'Whole paragraphs'], ['lay', 'As they stand on the page'], ['lines', 'Line by line']], hint: v => ({ read: 'Good for reading, and for pasting into a message.', lay: 'Columns stay under each other, with spaces between them.', lines: 'Every line of the PDF is a line.' })[v.way] },
      { id: 'to', type: 'pick', label: 'Kind of file', options: [['txt', 'Plain text'], ['md', 'Markdown']], when: v => v.way === 'read' },
      ...PdfDraw.WHICH, PdfInto.SCANS,
      { id: 'edges', type: 'switch', label: 'Leave out headers and footers', hint: 'And page numbers', value: true, when: v => v.way !== 'lay' },
      { id: 'mark', type: 'switch', label: 'Write where each page starts', value: false },
      ...(job.files.length > 1 ? [{ id: 'one', type: 'switch', label: 'All files in one text file', value: false }] : [])
    ],
    /** A page with its spaces, so that columns stay columns. */
    laid(p) {
      const ls = DocFromPdf.lines(p.items); if (!ls.length) return ''; let n = 0, w = 0; for (const t of p.items) if (t.str.trim().length > 2) { n += [...t.str].length; w += t.w; } const one = Math.max(2.5, w / Math.max(1, n)) * 1.02, x0 = Math.min(...ls.map(l => l.x0)), out = []; let was = null;
      for (const l of ls) { if (was) for (let k = Math.min(3, Math.round((l.y - was.y) / (l.size * 1.45)) - 1); k > 0; k--) out.push(''); let s = ''; for (const g of l.segs) { const at = Math.round((g.x0 - x0) / one), t = DocFromPdf.whole(DocFromPdf.plain(DocFromPdf.runs(g.items, l))); s += ' '.repeat(Math.max(s ? 2 : 0, at - [...s].length)) + t; } out.push(s.trimEnd()); was = l; }
      return out.join('\n');
    },
    words(leaves, v) {
      const mark = p => v.mark ? `--- Page ${p.at + 1} ---` : '';
      if (v.way === 'lay') return leaves.map(p => [mark(p), this.laid(p)].filter(Boolean).join('\n\n')).join(v.mark ? '\n\n' : '\n\n\n');
      if (v.way === 'lines') { const drop = v.edges ? DocFromPdf.edges(leaves).drop : new Set(); return leaves.map(p => [mark(p), DocFromPdf.bands(p, DocFromPdf.lines(p.items.filter(t => !drop.has(t)))).flat().map(l => DocFromPdf.whole(DocFromPdf.plain(DocFromPdf.runs(l.items, l)))).join('\n')].filter(Boolean).join('\n\n')).join('\n\n'); }
      const doc = ps => { const o = DocFromPdf.build(ps, { edges: !v.edges, pics: false, colours: false }), html = o.content; return { html, page: o.page }; }, say = ({ html, page }) => { const t = [...new DOMParser().parseFromString(html, 'text/html').body.children].map(e => DocHtml.text(e.outerHTML).trim()).filter(Boolean).join('\n\n'); return v.edges ? t : [page.header, t, page.footer].filter(Boolean).join('\n\n'); };
      if (!v.mark) return say(doc(leaves)); const drop = v.edges && leaves.length > 1 ? DocFromPdf.edges(leaves).drop : new Set(); return leaves.map(p => `${mark(p)}\n\n${say(doc([{ ...p, items: p.items.filter(t => !drop.has(t)) }]))}`).join('\n\n');
    },
    async text(f, list, v, o = {}) { const got = await PdfLeaves.read(f, list, { ...o, pics: false, scans: v.scans !== false }); return { got, t: got.leaves.some(p => PdfLeaves.letters(p)) ? this.words(got.leaves, { way: 'read', edges: true, ...v }).replace(/\n{4,}/g, '\n\n\n').replace(/^\n+|\s+$/g, '') : '' }; },
    async show(job) {
      const v = job.v, i = PdfInto.at(job), { t } = await this.text(job.files[0], [i], { ...v, mark: false }); job.said = t; if (!t) return PdfInto.scanned(v);
      const box = document.createElement('pre'); box.className = `tk-free wk-pre no-swipe${v.way === 'lay' ? ' pi-laid' : ''}`; box.tabIndex = 0; box.textContent = t; return box;
    },
    async act(job, o) {
      if (o === 'copy') { if (!job.said) return toast('There are no words on this page'); await navigator.clipboard.writeText(job.said); return toast('This page is copied'); }
      if (o === 'copyall') { toast('Reading all the pages'); const all = []; let left = State.limit('ocrPages'), missed = 0; for (const f of job.files) { const { t, got } = await this.text(f, PdfDraw.which(job.v, f.pages), job.v, { most: left }); left -= got.read; missed += got.left; if (t) all.push(t); } if (!all.length) return toast('There are no words to copy'); await navigator.clipboard.writeText(all.join('\n\n')); toast(missed ? `Copied, without ${PdfInto.s(missed, 'scanned page')}` : 'All of it is copied'); }
    },
    async run(files, v, { say }) {
      const md = v.to === 'md' && v.way === 'read', me = ToolKit.T['pdf-to-text'], all = [];
      const got = await PdfInto.each(files, v, say, async (f, list, o) => {
        let t, sum;
        if (md) { const d = await PdfInto.doc(f, list, { ...v, edges: !v.edges, pics: false, colours: false }, o); sum = d.sum; t = d.none ? '' : (await (await DocOut.file('md', { name: f.name, html: d.out.content, page: d.out.page })).blob.text()).trim(); }
        else ({ t, got: sum } = await me.text(f, list, v, o));
        if (!t) return { files: [], note: `${files.length > 1 ? `${f.name}: ` : ''}${PdfInto.scanned(v)}`, sum }; if (v.one && files.length > 1) { all.push(`${ToolKit.base(f.name)}\n\n${t}`); return { files: [], sum }; }
        return { files: [{ name: PdfDraw.name(f, '', md ? 'md' : 'txt'), kind: 'text', blob: new Blob([t], { type: 'text/plain' }) }], sum };
      });
      if (all.length) got.files.push({ name: `${ToolKit.base(files[0].name)} and ${files.length - 1} more.${md ? 'md' : 'txt'}`, kind: 'text', blob: new Blob([all.join('\n\n\n')], { type: 'text/plain' }) }); return got;
    }
  },

  'pdf-to-web': {
    title: 'PDF to e-book or web page', sub: 'The words fit any screen, and can be made larger.', takes: 'pdf', many: true, sample: 1, go: 'Make it', slow: 'Looking at the pages',
    prepare: job => PdfInto.ready(job), views: PdfInto.views, named: PdfInto.named,
    fields: [
      { id: 'to', type: 'pick', label: 'Kind of file', options: [['epub', 'E-book'], ['html', 'Web page']], hint: v => v.to === 'html' ? 'One file that opens in any browser, with its pictures inside.' : 'An EPUB, for reading apps on a phone, a tablet or an e-reader.' },
      ...PdfDraw.WHICH, PdfInto.SCANS,
      { id: 'pics', type: 'switch', label: 'Keep the pictures', value: true }, { id: 'colours', type: 'switch', label: 'Keep the colours', value: true }
    ],
    async show(job) {
      const got = await PdfInto.doc(job.files[0], [PdfInto.at(job)], { ...job.v, edges: false }, {}); if (got.none) return PdfInto.scanned(job.v);
      const box = document.createElement('div'), root = box.attachShadow({ mode: 'open' }); box.className = 'tk-free pi-book no-swipe'; root.innerHTML = `<style>${DocOut.css(got.out.page).replace(/^body\{/, '.b{').replace(/max-width:46em;margin:2\.5em auto;/, 'margin:0;')}.b>:first-child{margin-top:0}.b{font-size:15px;background:#fff;padding:14px 16px}</style><div class="b">${got.out.content}</div>`; return box;
    },
    run: (files, v, { say }) => PdfInto.each(files, v, say, async (f, list, o) => {
      const got = await PdfInto.doc(f, list, { ...v, edges: false }, o); if (got.none) return { files: [], note: PdfInto.scanned(v), sum: got.sum };
      // The bookmarks of the PDF say where its chapters start better than the size of the letters does.
      const d = await DocOut.file(v.to, { name: ToolKit.base(f.name), html: got.out.content, page: got.out.page }); return { files: [{ name: PdfDraw.name(f, '', v.to), kind: 'doc', bring: true, blob: d.blob }], note: 'Drawings were not kept. Look through it once.', sum: got.sum };
    })
  },

  'pdf-notes': {
    title: 'Comments and highlights', sub: 'Everything marked or written on a PDF, as a list.', takes: 'pdf', many: true, sample: 1, go: 'Make the list', slow: 'Reading the comments',
    async prepare(job) { for (const f of job.files) if (!f.notes) f.notes = (await PdfNotes.read(f)).notes; },
    fields: job => {
      const all = job.files.flatMap(f => f.notes || []), who = [...new Set(all.map(n => n.who).filter(Boolean))]; if (!all.length) return [];
      return [...(all.some(n => n.marked) && all.some(n => !n.marked || n.text) ? [{ id: 'what', type: 'pick', label: 'What to list', options: [['', 'Everything'], ['marks', 'Marked words'], ['notes', 'Only with a comment']] }] : []), ...(who.length > 1 ? [{ id: 'who', type: 'pick', label: 'Written by', options: [['', 'Anyone'], ...who.slice(0, 12).map(w => [w, w])] }] : []), { id: 'to', type: 'pick', label: 'Kind of file', options: [['doc', 'Document'], ['sheet', 'Spreadsheet'], ['text', 'Plain text']] }, ...(all.some(n => n.who || n.when) ? [{ id: 'more', type: 'switch', label: 'Who wrote it, and when', value: true }] : [])];
    },
    list: (f, v) => (f.notes || []).filter(n => (!v.what || (v.what === 'marks' ? n.marked : n.text)) && (!v.who || n.who === v.who)),
    show(job) {
      const rows = job.files.flatMap(f => { const l = this.list(f, job.v); return [...(job.files.length > 1 && l.length ? [{ head: f.name }] : []), ...l.map((n, i) => ({ n, page: !i || l[i - 1].at !== n.at }))]; }); if (!rows.length) return job.files.some(f => f.notes.length) ? 'Nothing matches that choice.' : 'There are no comments or highlights in this PDF.';
      const box = Work.plain(rows.slice(0, 200).flatMap(r => r.head !== undefined ? [r] : [...(r.page ? [{ head: `Page ${r.n.at + 1}` }] : []), { html: this.row(r.n, job.v) }])); box.classList.add('pi-notes'); return box;
    },
    row: (n, v) => `<small>${n.c ? `<i style="--c:${n.c}"></i>` : ''}${esc(n.reply ? 'Answer' : n.kind)}${v.more !== false && (n.who || n.when) ? ` · ${esc([n.who, PdfNotes.day(n.when)].filter(Boolean).join(', '))}` : ''}</small>${n.words ? `<br>“${esc(n.words)}”` : ''}${n.text ? `<br><b>${esc(n.text).replace(/\n/g, '<br>')}</b>` : ''}`,
    async run(files, v) {
      const out = []; let n = 0;
      for (const f of files) {
        if (!f.notes) f.notes = (await PdfNotes.read(f)).notes; const list = this.list(f, v); if (!list.length) continue; n += list.length; let at = -1;
        const html = `<h1 class="title">Comments on ${esc(ToolKit.base(f.name))}</h1>${list.map(x => { const top = x.at !== at ? `<h2>Page ${x.at + 1}</h2>` : ''; at = x.at; const by = v.more !== false ? [x.who, PdfNotes.day(x.when)].filter(Boolean).join(', ') : ''; return `${top}<p${x.reply ? ' style="margin-left:18pt"' : ''}><span style="color:#5b6b69;font-size:9pt">${esc(x.reply ? 'Answer' : x.kind)}${by ? ` · ${esc(by)}` : ''}</span>${x.words ? `<br><span${x.c && x.kind === 'Highlight' ? ` style="background-color:${x.c}"` : ''}>“${esc(x.words)}”</span>` : ''}${x.text ? `<br><b>${esc(x.text).replace(/\n/g, '<br>')}</b>` : ''}</p>`; }).join('')}`;
        out.push(await PdfNotes.file(f, 'comments', ['Page', 'Kind', 'Marked words', 'Comment', ...(v.more !== false ? ['Written by', 'Date'] : [])], list.map(x => [x.at + 1, x.reply ? 'Answer' : x.kind, x.words, x.text, ...(v.more !== false ? [x.who, x.when ? SheetDate.show(SheetDate.serial(x.when.getFullYear(), x.when.getMonth() + 1, x.when.getDate())) : ''] : [])]), v.to, html));
      }
      return { files: out, note: n ? `${PdfInto.s(n, 'comment')} and marks listed.`.replace('1 comment and marks', '1 comment') : 'There are no comments or highlights to list.' };
    }
  },

  'pdf-links': {
    title: 'Links in a PDF', sub: 'Every web address, email and phone link, as a list.', takes: 'pdf', many: true, sample: 1, go: 'Make the list', slow: 'Looking for links',
    async prepare(job) { for (const f of job.files) if (!f.links) f.links = (await PdfNotes.read(f)).links; },
    fields: job => job.files.some(f => f.links?.length) ? [{ id: 'once', type: 'switch', label: 'Each address only once', value: true }, ...(job.files.some(f => f.links.some(l => l.plain)) ? [{ id: 'plain', type: 'switch', label: 'Also those that are only written', hint: 'Addresses in the text that cannot be tapped', value: true }] : []), { id: 'to', type: 'pick', label: 'Kind of file', options: [['sheet', 'Spreadsheet'], ['doc', 'Document'], ['text', 'Plain text']] }] : [],
    kind: u => /^mailto:/i.test(u) ? 'Email' : /^tel:/i.test(u) ? 'Phone' : 'Web', say: u => u.replace(/^(mailto|tel):/i, ''),
    list(f, v) { const seen = new Set(); return (f.links || []).filter(l => (v.plain !== false || !l.plain) && (v.once === false || (!seen.has(l.url) && seen.add(l.url)))); },
    show(job) { const rows = job.files.flatMap(f => { const l = this.list(f, job.v); return [...(job.files.length > 1 && l.length ? [{ head: f.name }] : []), ...l.map(x => ({ html: `<small>${this.kind(x.url)} · Page ${x.at + 1}</small><br><b>${esc(this.say(x.url))}</b>${x.words && x.words !== this.say(x.url) ? `<br><small>${esc(x.words)}</small>` : ''}` }))]; }); return rows.length ? Work.plain(rows.slice(0, 300)) : 'There are no links in this PDF.'; },
    async run(files, v) {
      const out = []; let n = 0; for (const f of files) { if (!f.links) f.links = (await PdfNotes.read(f)).links; const list = this.list(f, v); if (!list.length) continue; n += list.length; out.push(await PdfNotes.file(f, 'links', ['Page', 'Kind', 'Address', 'Words'], list.map(x => [x.at + 1, this.kind(x.url), this.say(x.url), x.words]), v.to || 'sheet', `<h1 class="title">Links in ${esc(ToolKit.base(f.name))}</h1>${list.map(x => `<p><a href="${esc(x.url)}">${esc(this.say(x.url))}</a><br><span style="color:#5b6b69;font-size:9pt">Page ${x.at + 1}${x.words && x.words !== this.say(x.url) ? ` · ${esc(x.words)}` : ''}</span></p>`).join('')}`)); }
      return { files: out, note: n ? `${PdfInto.s(n, 'link')} listed. They were not opened.` : 'There are no links to list.' };
    }
  }
});
