/* Fylunor — Tools → PDF marks and safety: what is inside a PDF and around it.
 * Facts, bookmarks, files, signatures, passwords, and putting a broken one right.
 */
const PdfHeads = {
  /**
   * The headings of a PDF, told by how they look: larger or bolder than the body, short, and on a line of their own.
   * @returns [{ t, at, lvl }] with page places from 0
   */
  async find(f, say = async () => {}) {
    const pdf = await PdfView.open(f.bytes.slice()), book = new Map(), all = [], size = new Map(), again = new Map();
    try { for (let i = 0; i < f.pages; i++) { if (i % 5 === 0) await say(`Reading page ${i + 1} of ${f.pages}`, i / f.pages); let got; try { got = await PdfInk.read(f.doc, pdf, i, book); } catch { continue; } const h = PdfMark.view(f.doc.getPage(i)).h; for (const l of got.lines) { if (l.ghost || Math.abs(l.a) > 3 || !/[\p{L}]/u.test(l.text)) continue; const s = Math.round(l.size * 2) / 2, t = l.text.trim().replace(/\s+/g, ' '), bold = l.bits.every(b => PdfInk.font(book, b.s.g.font)?.bold); size.set(s, (size.get(s) || 0) + t.length); all.push({ i, s, t, bold, x: l.x, y: l.y, h: l.h, edge: l.y < h * .07 || l.y > h * .93 }); } } } finally { PdfView.close(pdf); }
    if (!all.length) return []; const body = [...size].sort((a, b) => b[1] - a[1])[0][0]; for (const l of all) { const k = l.t.toLowerCase(); again.set(k, (again.get(k) || new Set()).add(l.i)); }
    const often = l => again.get(l.t.toLowerCase()).size > Math.max(2, f.pages * .4), num = t => /^(?:(?:chapter|part|section|annexure|schedule|appendix|unit|article|clause)\s+[\divxlc]+|\d{1,2}(?:\.\d{1,2}){0,3}[.)]?\s+\p{Lu})/iu.exec(t), out = [];
    for (const l of all) { if (l.edge || often(l) || l.t.length > 110 || /[.,;]$/.test(l.t) && !num(l.t)) continue; const big = l.s >= body * 1.14, strong = l.bold && l.s >= body * .98 && l.t.length < 70; if (!big && !(strong && !/:\s*\S/.test(l.t)) && !(num(l.t) && l.bold)) continue; const last = out[out.length - 1]; if (last && last.i === l.i && last.s === l.s && last.bold === l.bold && l.y - last.y < l.h * 1.5 && l.y - last.y > l.h * .3 && last.t.length + l.t.length < 130 && !num(l.t)) { last.t += ` ${l.t}`; last.y = l.y; } else out.push({ ...l, big }); }
    // The three largest looks are the three levels. Numbers like 2.1 say it better where there are any.
    const looks = [...new Set(out.map(l => `${String(1000 - l.s).padStart(7, '0')}${l.bold ? 0 : 1}`))].sort(); return out.slice(0, 600).map(l => { const n = /^(\d+(?:\.\d+)*)[.)]?\s/.exec(l.t); return { t: l.t, at: l.i, lvl: Math.min(3, n && n[1].includes('.') ? n[1].split('.').length - 1 : looks.indexOf(`${String(1000 - l.s).padStart(7, '0')}${l.bold ? 0 : 1}`)) }; });
  },
  /** A page of contents at the front, each line leading to its page. */
  async contents(doc, list) {
    const L = PdfOps.lib, first = doc.getPage(0), { w, h } = PdfMark.view(first), e = Math.max(36, w * .09), size = Math.max(9, Math.min(12, w / 50)), step = size * 1.9, per = Math.max(5, Math.floor((h - e * 2 - 40) / step)), n = Math.ceil(list.length / per), made = []; for (let i = 0; i < n; i++) made.push(doc.insertPage(i, [w, h]));
    for (const [i, p] of made.entries()) {
      if (!i) await PdfDraw.words(doc, p, 'Contents', { x: e, y: e + 8, size: size * 1.7, colour: '#1F2A2A', align: 0, bold: true });
      for (const [k, b] of list.slice(i * per, (i + 1) * per).entries()) {
        const y = e + 48 + k * step, x = e + b.lvl * size * 1.5, no = String(b.at + 1 + n), nw = await PdfSet.wide(doc, no, size, false); let t = b.t; const room = w - e - nw - 14 - x; while (t.length > 4 && await PdfSet.wide(doc, t, size, !b.lvl) > room) t = `${t.slice(0, -2).trimEnd()}…`; const tw = await PdfSet.wide(doc, t, size, !b.lvl);
        await PdfDraw.words(doc, p, t, { x, y, size, colour: '#1F2A2A', align: 0, bold: !b.lvl }); await PdfDraw.words(doc, p, no, { x: w - e, y, size, colour: '#1F2A2A', align: 1 }); const a = x + tw + 6, z = w - e - nw - 6; if (z > a + 6) p.pushOperators(L.pushGraphicsState(), L.setLineWidth(.6), L.setStrokingRgbColor(.6, .65, .65), L.PDFOperator.of('d', [doc.context.obj([.6, 3]), L.PDFNumber.of(0)]), L.moveTo(a, h - y - size * .3), L.lineTo(z, h - y - size * .3), L.stroke(), L.popGraphicsState());
        p.node.addAnnot(doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: [x, h - y - step / 2, w - e, h - y + step / 2], Border: [0, 0, 0], Dest: [doc.getPage(b.at + n).ref, 'Fit'] })));
      }
    } return n;
  }
};

ToolKit.add({
  'pdf-details': {
    title: 'Details', sub: 'What a PDF says about itself, and how it opens.', takes: 'pdf', many: true, sample: 0, go: 'Save the details',
    prepare(job) {
      const L = PdfDraw.L, N = s => L.PDFName.of(s), f = job.files[0], d = f.doc, fonts = new Set(); if (job.files.length > 1) return; for (const [, o] of d.context.enumerateIndirectObjects()) if (o instanceof L.PDFDict && o.lookup(N('Type')) === N('Font') && !/CIDFont/.test(o.lookup(N('Subtype'))?.asString?.() || '')) fonts.add(String(o.lookup(N('BaseFont'))?.asString?.() || '').replace(/^\/([A-Z]{6}\+)?/, '').replace(/#20/g, ' ').replace(/[-,].*$/, '').replace(/([a-z])([A-Z])/g, '$1 $2')); fonts.delete('');
      const { w, h } = PdfMark.view(d.getPage(0)), mm = n => Math.round(n / 72 * 25.4), name = Object.entries(PdfDraw.PAPER).find(([, [a, b]]) => Math.abs(Math.min(w, h) - a) < 4 && Math.abs(Math.max(w, h) - b) < 4)?.[0], ver = d.catalog.lookup(N('Version'))?.asString?.().slice(1) || (/%PDF-(\d\.\d)/.exec(String.fromCharCode(...f.bytes.subarray(0, 40))) || [])[1];
      job.facts = [`${PdfJobs.s(f.pages, 'page')}, ${mm(w)} × ${mm(h)} mm${name ? ` (${name.length < 3 ? name.toUpperCase() : name.charAt(0).toUpperCase() + name.slice(1)})` : ''}, ${humanSize(f.bytes.length)}${ver ? `, PDF ${ver}` : ''}.`, `Made with ${(d.getCreator() || d.getProducer() || '').replace(/\s*\(?https?:\S+/g, '') || 'a program it does not name'}${d.getCreationDate() ? ` on ${PdfDraw.day(d.getCreationDate())}` : ''}${d.getModificationDate() && +d.getModificationDate() !== +d.getCreationDate() ? `, changed on ${PdfDraw.day(d.getModificationDate())}` : ''}.`, fonts.size ? `Letters: ${PdfJobs.list([...fonts].slice(0, 6))}${fonts.size > 6 ? ` and ${fonts.size - 6} more` : ''}.` : 'It has no letters, only pictures or drawings.', PdfJobs.signed(f.bytes) ? 'It is signed digitally. Saving new details breaks the signature in the copy.' : ''].filter(Boolean);
    },
    fields(job) {
      const doc = job.files[0].doc, N = s => PdfDraw.L.PDFName.of(s), one = job.files.length === 1, mode = doc.catalog.lookup(N('PageMode'))?.asString?.().slice(1) || '';
      return [...(one ? [{ type: 'note', label: job.facts.join(' ') }] : [{ type: 'note', label: 'What you type goes into every file. A box left empty changes nothing.' }]), { id: 'clear', type: 'switch', label: 'Remove all of it', hint: 'Nothing about who made it or with what program' },
        ...[['title', 'Title', doc.getTitle()], ['author', 'Author', doc.getAuthor()], ['subject', 'About', doc.getSubject()], ['keys', 'Search words', doc.getKeywords()]].map(([id, label, value]) => ({ id, type: 'text', label, value: one ? value || '' : '', when: v => !v.clear })),
        { id: 'show', type: 'switch', label: 'Show the title at the top, not the file name', value: Boolean(doc.catalog.lookup(N('ViewerPreferences'))?.lookup?.(N('DisplayDocTitle')) === PdfDraw.L.PDFBool.True), when: v => !v.clear },
        { id: 'open', type: 'pick', label: 'When it is opened, show', options: [['', 'As it is now'], ['UseNone', 'Only the page'], ['UseOutlines', 'Bookmarks beside it'], ['UseThumbs', 'Small pages beside it'], ['FullScreen', 'Full screen']], value: '', hint: mode && mode !== 'UseNone' ? `Now: ${({ UseOutlines: 'bookmarks', UseThumbs: 'small pages', FullScreen: 'full screen', UseAttachments: 'files inside' })[mode] || 'something else'}` : '' }, { id: 'zoom', type: 'pick', label: 'And how large', options: [['', 'As it is now'], ['Fit', 'The whole page'], ['FitH', 'As wide as the window'], ['XYZ', 'Its real size']] },
        { id: 'lang', type: 'pick', label: 'Language, for reading aloud', options: [['', 'As it is now'], ['en-IN', 'English'], ['hi-IN', 'Hindi'], ['te-IN', 'Telugu']] }];
    },
    async run(files, v, { say }) {
      const L = PdfDraw.L, N = s => L.PDFName.of(s), out = [], one = files.length === 1;
      for (const [i, f] of files.entries()) {
        await say(f.name, i / files.length); const doc = await PdfMark.load(f.bytes), cat = doc.catalog; if (v.clear) PdfHidden.take(doc, { facts: true, old: true }); else { cat.delete(N('Metadata')); if (one || v.title) doc.setTitle(v.title); if (one || v.author) doc.setAuthor(v.author); if (one || v.subject) doc.setSubject(v.subject); if (one || v.keys) doc.setKeywords(v.keys ? [v.keys] : []); doc.setModificationDate(new Date()); let p = cat.lookup(N('ViewerPreferences')); if (!(p instanceof L.PDFDict) && v.show) cat.set(N('ViewerPreferences'), p = doc.context.obj({})); if (p instanceof L.PDFDict) { if (v.show) p.set(N('DisplayDocTitle'), L.PDFBool.True); else p.delete(N('DisplayDocTitle')); } }
        if (v.open) cat.set(N('PageMode'), N(v.open)); if (v.zoom) cat.set(N('OpenAction'), doc.context.obj([doc.getPage(0).ref, v.zoom, ...(v.zoom === 'FitH' ? [PdfMark.view(doc.getPage(0)).h] : v.zoom === 'XYZ' ? [0, PdfMark.view(doc.getPage(0)).h, 1] : [])])); if (v.lang) cat.set(N('Lang'), L.PDFString.of(v.lang));
        PdfMark.prune(doc); out.push(PdfDraw.pdf(await PdfMark.bytes(doc), v.clear ? PdfDraw.name(f, 'no details') : f.name));
      } return { files: out, note: v.clear ? 'For everything else a PDF can hide, use “Remove hidden things”.' : '' };
    }
  },

  'pdf-bookmarks': {
    title: 'Bookmarks', sub: 'The list beside a PDF that jumps to its parts.', takes: 'pdf', sample: 1, go: 'Save the bookmarks', each: true, autoGo: 'Make the bookmarks',
    autoFields: () => [{ id: 'keep', type: 'switch', label: 'Leave files that have bookmarks', hint: 'Only those without any are looked through', value: true }, { id: 'front', type: 'switch', label: 'Also make a page of contents at the front', hint: 'With page numbers. A tap on a line goes to its page' }, { type: 'note', label: 'The headings are found by how they look: larger or bolder than the rest, on a line of their own.' }],
    async auto(f, v, ctx) {
      const job = ToolKit.job, had = PdfDraw.outline(f.doc); job.had = had.length; if (had.length && v.keep && !v.front) return { files: [], note: 'It has bookmarks already.' };
      job.list = had.length && v.keep ? had : await PdfHeads.find(f, t => ctx.say(t, .4)); return job.list.length ? this.run([f], v, ctx) : { files: [], note: 'No headings could be told apart from the rest of the words.' };
    },
    prepare(job) { job.list ||= PdfDraw.outline(job.files[0].doc); job.had ??= job.list.length; },
    fields: [{ type: 'html', html: job => ToolKit.T['pdf-bookmarks'].rows(job) }, { id: 'front', type: 'switch', label: 'Also make a page of contents at the front', hint: 'With page numbers. A tap on a line goes to its page' }],
    rows(job) {
      const n = job.files[0].pages, L = job.list; return `<div class="tk-chips bm-top"><button type="button" class="chip" data-tk="own" data-o="find">${icon('i-search')} ${L.length ? 'Find the headings again' : 'Find the headings for me'}</button><button type="button" class="chip" data-tk="own" data-o="add">${icon('i-plus')} Add this page</button>${L.length ? '<button type="button" class="chip" data-tk="own" data-o="none">Remove all</button>' : ''}</div>
        ${job.reading ? `<p class="tk-hint" role="status">${esc(job.reading)}</p>` : L.length ? '' : '<p class="tk-hint">There are no bookmarks yet. Turn to a page above and add it, or let the headings be found.</p>'}
        <div class="bm-list">${L.map((b, i) => `<div class="bm-row${job.pick === i ? ' is-on' : ''}" style="--d:${Math.min(b.lvl, 4)}"><input class="tk-text" data-own="t" data-i="${i}" value="${esc(b.t)}" aria-label="Bookmark ${i + 1}" autocomplete="off"><input class="tk-text bm-no" type="number" inputmode="numeric" min="1" max="${n}" data-own="at" data-i="${i}" value="${b.at + 1}" aria-label="Page of bookmark ${i + 1}"><button type="button" data-tk="own" data-o="pick" data-i="${i}" aria-label="More for: ${esc(b.t)}" aria-expanded="${job.pick === i}">${icon('i-more')}</button>${job.pick === i ? `<div class="tk-chips"><button type="button" class="chip" data-tk="own" data-o="see">Show its page</button><button type="button" class="chip" data-tk="own" data-o="in" ${!i || b.lvl > L[i - 1].lvl ? 'disabled' : ''}>${icon('i-indent')} Under the one above</button><button type="button" class="chip" data-tk="own" data-o="out" ${b.lvl ? '' : 'disabled'}>${icon('i-outdent')} One step out</button><button type="button" class="chip" data-tk="own" data-o="up" ${i ? '' : 'disabled'}>${icon('i-up')} Up</button><button type="button" class="chip" data-tk="own" data-o="down" ${i < L.length - 1 ? '' : 'disabled'}>${icon('i-down')} Down</button><button type="button" class="chip" data-tk="own" data-o="drop">${icon('i-trash')} Remove</button></div>` : ''}</div>`).join('')}</div>`;
    },
    views: job => job.files[0].pages, async show(job) { job.pdf ||= await PdfView.open(job.files[0].bytes.slice()); return (await PdfView.renderPage(job.pdf, (job.at || 0) + 1, { targetWidth: 520 })).canvas; },
    typed(job, el) { const b = job.list[+el.dataset.i]; if (!b) return; if (el.dataset.own === 't') b.t = el.value; else if (el.value) { b.at = Math.min(job.files[0].pages, Math.max(1, Math.round(+el.value))) - 1; job.at = b.at; } },
    /** Depth can only grow by one at a time. */
    level(job) { let was = -1; for (const b of job.list) { b.lvl = Math.max(0, Math.min(b.lvl, was + 1)); was = b.lvl; } },
    async act(job, o, el) {
      const L = job.list, i = job.pick, b = L[i];
      if (o === 'find') { if (job.reading) return; job.reading = 'Reading the pages'; ToolKit.redraw(); let got = []; try { got = await PdfHeads.find(job.files[0], async t => { job.reading = t; const p = $('#tk-fields [role="status"]'); if (p) p.textContent = t; await new Promise(r => setTimeout(r)); }); } finally { job.reading = ''; } if (job !== ToolKit.job) return; if (got.length) { job.list = got; job.pick = null; this.level(job); toast(`Found ${PdfJobs.s(got.length, 'heading')}. Look through them.`); } else toast('No headings could be told apart from the rest of the words'); return ToolKit.redraw(); }
      if (o === 'add') { const at = job.at || 0, k = L.findIndex(b => b.at > at), to = k < 0 ? L.length : k; let t = ''; try { const p = await PdfInk.read(job.files[0].doc, job.pdf ||= await PdfView.open(job.files[0].bytes.slice()), at); t = p.lines.filter(l => l.text.trim() && !l.ghost).sort((a, b) => b.size - a.size || a.y - b.y)[0]?.text.trim().slice(0, 80) || ''; } catch { /* a plain name will do */ } L.splice(to, 0, { t: t || `Page ${at + 1}`, at, lvl: L[to - 1]?.lvl || 0 }); job.pick = to; }
      if (o === 'none') { job.list = []; job.pick = null; } if (o === 'pick') job.pick = i === +el.dataset.i ? null : +el.dataset.i; if (o === 'see') { job.at = b.at; ToolKit.look(0); } if (o === 'in') b.lvl++; if (o === 'out') b.lvl--; if (o === 'drop') { L.splice(i, 1); job.pick = null; } if (o === 'up' || o === 'down') { const k = o === 'up' ? i - 1 : i + 1; [L[i], L[k]] = [L[k], L[i]]; job.pick = k; }
      this.level(job); ToolKit.redraw();
    },
    async run([f], v) {
      const job = ToolKit.job, list = job.list.filter(b => b.t.trim()).map(b => ({ ...b, t: b.t.trim() })); this.level({ list }); if (!list.length && !job.had) return { files: [], note: 'Add a bookmark first.' }; const doc = await PdfMark.load(f.bytes); let n = 0; if (v.front && list.length) { n = await PdfHeads.contents(doc, list); list.forEach(b => { b.at += n; }); list.unshift({ t: 'Contents', at: 0, lvl: 0 }); }
      PdfDraw.setOutline(doc, list); PdfMark.prune(doc); return { files: [PdfDraw.pdf(await PdfMark.bytes(doc), PdfDraw.name(f, 'bookmarked'))], note: list.length ? `${PdfJobs.s(list.length, 'bookmark')}.${n ? ` ${PdfJobs.s(n, 'page')} of contents at the front.` : ''}` : 'All bookmarks were removed.' };
    }
  },

  'pdf-attach': {
    title: 'Files inside a PDF', sub: 'Take out files kept inside a PDF, or put some in.', takes: 'pdf', sample: 0, go: 'Save the PDF',
    prepare(job) { job.in ||= PdfDraw.attached(job.files[0].doc).map(a => { const b = a.bytes(); return { name: a.name, bytes: () => b, size: b.length, ref: a.ref }; }); job.add ||= []; job.off ||= new Set(); },
    fields: [{ type: 'html', html: job => `<div class="tk-row"><span class="tk-label">${job.in.length || job.add.length ? 'Inside this PDF' : 'There are no files inside this PDF'}</span><div class="tk-order">${job.in.map((a, i) => `<div class="tk-item${job.off.has(i) ? ' is-off' : ''}"><span class="tk-name">${esc(a.name)}<small>${humanSize(a.size)}${job.off.has(i) ? ' · will be removed' : ''}</small></span><button type="button" data-tk="own" data-o="get" data-i="${i}" aria-label="Take out ${esc(a.name)}">${icon('i-import')}</button><button type="button" data-tk="own" data-o="off" data-i="${i}" aria-pressed="${job.off.has(i)}" aria-label="${job.off.has(i) ? 'Keep' : 'Remove'} ${esc(a.name)}">${icon(job.off.has(i) ? 'i-undo' : 'i-trash')}</button></div>`).join('')}${job.add.map((a, i) => `<div class="tk-item"><span class="tk-name">${esc(a.name)}<small>${humanSize(a.size)} · new</small></span><button type="button" data-tk="own" data-o="undo" data-i="${i}" aria-label="Leave out ${esc(a.name)}">${icon('i-close')}</button></div>`).join('')}</div><div class="tk-chips" style="margin-top:var(--s3)"><button type="button" class="chip" data-tk="own" data-o="add">${icon('i-plus')} Put files in</button>${job.in.length > 1 ? '<button type="button" class="chip" data-tk="own" data-o="every">Take all of them out</button>' : ''}</div></div>` }],
    async act(job, o, el) {
      const i = +el.dataset.i; if (o === 'add') { const got = await pickFile('*/*', true); job.add.push(...[got].flat().filter(Boolean)); } if (o === 'undo') job.add.splice(i, 1); if (o === 'off') { if (job.off.has(i)) job.off.delete(i); else job.off.add(i); }
      if (o === 'get' || o === 'every') { const make = a => ({ name: a.name, blob: new Blob([a.bytes()], { type: FileTools.mime(a.name) }), kind: null }); job.out = { files: o === 'get' ? [make(job.in[i])] : job.in.map(make), note: 'The PDF still has its own copy.' }; return ToolKit.done(); } ToolKit.redraw();
    },
    async run([f]) {
      const job = ToolKit.job; if (!job.add.length && !job.off.size) return { files: [], note: 'Put a file in, or choose one to remove.' }; const doc = await PdfMark.load(f.bytes), L = PdfDraw.L, N = s => L.PDFName.of(s); if (job.off.size) { const keep = PdfDraw.attached(doc).filter((a, i) => !job.off.has(i)); doc.catalog.delete(N('AF')); const names = doc.catalog.lookup(N('Names')); names.set(N('EmbeddedFiles'), doc.context.obj({ Names: doc.context.obj(keep.flatMap(a => [L.PDFHexString.fromText(a.name), a.ref])) })); if (!keep.length) names.delete(N('EmbeddedFiles')); }
      if (job.add.length) PdfDraw.attach(doc, await Promise.all(job.add.map(async x => ({ name: x.name, type: x.type, bytes: new Uint8Array(await x.arrayBuffer()), at: new Date(x.lastModified) })))); PdfMark.prune(doc);
      return { files: [PdfDraw.pdf(await PdfMark.bytes(doc), PdfDraw.name(f, job.add.length ? 'with files' : 'files removed'))], note: `${job.add.length ? `Put in ${PdfJobs.list(job.add.map(x => x.name))}.` : ''}${job.off.size ? ` Removed ${PdfJobs.list([...job.off].map(i => job.in[i].name))}.` : ''} A phone may not show files inside a PDF. A computer does.`.trim() };
    }
  },

  'pdf-repair': {
    title: 'Repair', sub: 'For a PDF that will not open, or that other programs complain about.', takes: 'pdf', raw: true, many: true, sample: 0,
    /** What can be seen to be wrong, in plain words. */
    wrong(b) { const s = (a, z) => String.fromCharCode(...b.subarray(Math.max(0, a), z)), out = [], head = s(0, 1024).indexOf('%PDF-'), tail = s(b.length - 2048, b.length); if (head > 0) out.push('something was written before its start'); if (!/%%EOF/.test(tail)) out.push('its end is missing, so it was not saved or sent completely'); else { const m = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(tail.trimEnd()); if (!m || !/^\s*(xref|\d+\s+\d+\s+obj)/.test(s(+m[1] + Math.max(0, head), +m[1] + Math.max(0, head) + 40))) out.push('the list of where things are in it is wrong'); } return out; },
    /** A file that was cut off has lost its last lines, which say where to begin. They can be written again from what is left. */
    ending(b) {
      let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); const cut = s.lastIndexOf('endobj'); if (cut < 0) throw new Error('nothing left'); s = s.slice(0, cut + 6); let root = 0, most = 0; const pages = [];
      for (const m of s.matchAll(/(\d+)\s+0\s+obj\b([\s\S]{0,4000}?)(?=endobj|stream\b)/g)) { most = Math.max(most, +m[1]); if (/\/Type\s*\/Catalog\b/.test(m[2])) root = +m[1]; else if (/\/Type\s*\/Page\b(?!s)/.test(m[2])) pages.push(+m[1]); }
      let more = ''; const tree = /\/Pages\s+(\d+)\s+0\s+R/.exec(root ? new RegExp(`(?:^|\\s)${root}\\s+0\\s+obj[\\s\\S]*?endobj`).exec(s)?.[0] || '' : '')?.[1], whole = tree && new RegExp(`(?:^|\\s)${tree}\\s+0\\s+obj`).test(s);
      if (!whole) { if (!pages.length) throw new Error('no pages left'); const p = most + 1; root = most + 2; more = `\n${p} 0 obj\n<</Type/Pages/Kids[${[...new Set(pages)].map(n => `${n} 0 R`).join(' ')}]/Count ${new Set(pages).size}>>\nendobj\n${root} 0 obj\n<</Type/Catalog/Pages ${p} 0 R>>\nendobj`; most += 2; }
      const tail = `${more}\ntrailer\n<</Size ${most + 1}/Root ${root} 0 R>>\nstartxref\n0\n%%EOF\n`, out = new Uint8Array(cut + 6 + tail.length); out.set(b.subarray(0, cut + 6)); for (let i = 0; i < tail.length; i++) out[cut + 6 + i] = tail.charCodeAt(i); return out;
    },
    async try(f, say) {
      const L = PdfOps.lib, good = async b => { const pdf = await PdfView.open(b.slice()); try { return pdf.numPages; } finally { PdfView.close(pdf); } }, tries = [['rebuilt', async () => (await PdfSec.run(['--object-streams=generate', '/in.pdf', '/out.pdf'], { '/in.pdf': f.bytes })).FS.readFile('/out.pdf')], ['rebuilt', async () => { const d = await L.PDFDocument.load(f.bytes, { throwOnInvalidObject: false, updateMetadata: false }); if (!d.getPageCount()) throw new Error('no pages'); return d.save(); }], ['rebuilt', async () => (await L.PDFDocument.load(this.ending(f.bytes), { throwOnInvalidObject: false, updateMetadata: false })).save()], ['photo', async () => { const pdf = await PdfView.open(f.bytes.slice()), out = await L.PDFDocument.create(); try { for (let i = 0; i < pdf.numPages; i++) { await say(`Saving page ${i + 1} as a picture`, .5); try { const p = await pdf.getPage(i + 1), v = p.getViewport({ scale: 1 }); out.addPage([v.width, v.height]); await PdfCut.photo(out, out.getPageCount() - 1, pdf, [], { colour: '#000000', from: i + 1 }); } catch (err) { console.warn(err); } } } finally { PdfView.close(pdf); } if (!out.getPageCount()) throw new Error('no pages'); return out.save(); }]];
      let best = null, most = 0; try { most = await good(f.bytes); } catch { /* it cannot be opened as it is */ }
      for (const [how, go] of tries) { try { const b = await go(), n = await good(b); if (n && (!best || n > best.n)) best = { b, n, how }; if (best && best.n >= most) break; } catch (err) { console.warn('Repair', how, err?.message); } } return best;
    },
    async run(files, v, { say }) {
      const out = [], notes = []; for (const [q, f] of files.entries()) {
        const many = files.length > 1 ? `${f.name}: ` : ''; await say(`Reading ${f.name}`, q / files.length); if (PdfSec.isEncrypted(f.bytes)) { const open = await PdfView.open(f.bytes.slice()).then(p => { PdfView.close(p); return true; }, () => false); if (!open) { notes.push(`${many}it has a password. Remove the password first, then repair it.`); continue; } }
        const bad = this.wrong(f.bytes), r = await this.try(f, say); if (!r) { notes.push(`${many}too much of it is missing to put it right. If it was sent to you, ask for it to be sent again.`); continue; }
        const pdf = await PdfView.open(r.b.slice()), empty = []; try { for (let i = 1; i <= pdf.numPages; i++) { if (i % 5 === 1) await say(`Checking page ${i}`, (q + .5 + i / pdf.numPages / 2) / files.length); const c = (await PdfView.renderPage(pdf, i, { targetWidth: 200, own: true }).catch(() => null))?.canvas; if (!c || PdfDraw.ink(c) < .0004) empty.push(i); } } finally { PdfView.close(pdf); }
        out.push(PdfDraw.pdf(r.b, PdfDraw.name(f, 'repaired'))); notes.push(`${many}${bad.length ? `${bad.length > 1 || bad[0] ? `What was wrong: ${PdfJobs.list(bad)}. ` : ''}` : 'Nothing broken was found, but it was written again from the start. '}${PdfJobs.s(r.n, 'page')} could be read${r.how === 'photo' ? ', and each was saved as a picture' : ''}.${empty.length ? ` Page ${PdfJobs.span(empty)} ${empty.length === 1 ? 'is' : 'are'} empty: ${empty.length === 1 ? 'it' : 'they'} may have been lost.` : ''}`);
      } return { files: out, note: notes.join(' ') };
    }
  },

  'pdf-unlock': {
    title: 'Remove a password', sub: 'For PDFs whose password you know. One password can open them all.', takes: 'pdf', many: true, sample: 0, go: 'Remove the password',
    fields: job => { const L = job.files.filter(f => f.wasLocked), no = job.files.filter(f => !f.wasLocked); return [{ type: 'note', label: L.length ? `${PdfJobs.list(L.map(f => f.name))} ${L.length === 1 ? 'is' : 'are'} open now. The copy will open for anyone, without a password.` : 'There is no password on what you chose.' }, ...(L.length && no.length ? [{ type: 'note', label: `No password on: ${PdfJobs.list(no.map(f => f.name))}.` }] : [])]; },
    async run(files) { const L = files.filter(f => f.wasLocked); return { files: L.map(f => PdfDraw.pdf(f.bytes, PdfDraw.name(f, 'unlocked'))), note: L.length ? 'Keep the first file if you still need one with a password.' : `${files.length === 1 ? 'This PDF has' : 'These PDFs have'} no password.` }; }
  },

  'pdf-signed': {
    title: 'Check signatures', sub: 'Who signed a PDF digitally, and whether it was changed afterwards.', takes: 'pdf', raw: true, sample: 0, one: true, slow: 'Checking the signatures',
    async prepare(job) { job.sigs ||= await PdfSeal.read(job.files[0].bytes); },
    own(job) {
      const S = job.sigs, tone = { ok: 'i-check', more: 'i-warn', bad: 'i-warn', ask: 'i-warn' };
      ToolKit.show(`${ToolKit.head(this.title, job.files[0].name)}${S.length ? S.map(s => `<div class="sl-card is-${s.state}"><span class="sl-mark">${icon(tone[s.state])}</span><div><b>${esc(s.who || 'A signature without a name')}</b><p class="sl-say">${esc(s.say)}</p>${s.rows.map(([k, v]) => `<p class="sl-row"><span>${esc(k)}</span><span>${esc(v)}</span></p>`).join('')}</div></div>`).join('') + '<p class="tk-hint tk-note">This checks that the file is the one that was signed. It does not check with the office that gave out the certificate whether the person is who it says, so for something important, check the name with the sender too.</p>' : '<p class="tk-hint tk-note">This PDF has no digital signature. A signature that is only drawn or a picture of one cannot be checked by anyone.</p>'}<div class="tk-foot"><button class="btn btn-quiet" data-act="close-sheet">Close</button></div>`);
    }
  }
});

/** Digital signatures: a sealed note of what the file was, that only the signer's key could have made. */
const PdfSeal = {
  /** One piece of the sealed note: { tag, a: where its inside starts, b: where it ends, from } */
  piece(u, i) { const tag = u[i]; let n = u[i + 1], a = i + 2; if (n & 128) { let k = n & 127; if (!k || k > 4) throw new Error('This signature is kept in a way that cannot be read here.'); n = 0; while (k--) n = n * 256 + u[a++]; } if (a + n > u.length) throw new Error('The signature is cut off.'); return { tag, from: i, a, b: a + n, u }; },
  kids(p) { const out = []; for (let i = p.a; i < p.b;) { const k = this.piece(p.u, i); out.push(k); i = k.b; } return out; },
  raw: p => p.u.slice(p.a, p.b), whole: p => p.u.slice(p.from, p.b),
  oid(p) { const b = this.raw(p), out = [Math.floor(b[0] / 40), b[0] % 40]; let n = 0; for (const c of b.slice(1)) { n = n * 128 + (c & 127); if (!(c & 128)) { out.push(n); n = 0; } } return out.join('.'); },
  text: p => p.tag === 30 ? new TextDecoder('utf-16be').decode(p.u.subarray(p.a, p.b)) : new TextDecoder().decode(p.u.subarray(p.a, p.b)),
  time(p) { const s = this.text(p), m = (p.tag === 23 ? /^(\d{2})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?/ : /^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)?/).exec(s); if (!m) return null; const y = m[1].length === 2 ? +m[1] + (+m[1] < 50 ? 2000 : 1900) : +m[1]; return new Date(Date.UTC(y, m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0))); },
  name(p) { const o = {}; for (const set of this.kids(p)) for (const one of this.kids(set)) { const [k, v] = this.kids(one); o[this.oid(k)] = this.text(v); } return { cn: o['2.5.4.3'], o: o['2.5.4.10'] }; },
  cert(p) { const [tbs] = this.kids(p), k = this.kids(tbs), i = k[0].tag === 0xA0 ? 1 : 0; const [from, to] = this.kids(k[i + 3]); return { serial: this.raw(k[i]), issuer: this.name(k[i + 2]), by: this.whole(k[i + 2]), from: this.time(from), to: this.time(to), subject: this.name(k[i + 4]), me: this.whole(k[i + 4]), key: k[i + 5] }; },
  HASH: { '1.3.14.3.2.26': 'SHA-1', '2.16.840.1.101.3.4.2.1': 'SHA-256', '2.16.840.1.101.3.4.2.2': 'SHA-384', '2.16.840.1.101.3.4.2.3': 'SHA-512' },
  same: (a, b) => a.length === b.length && a.every((v, i) => v === b[i]),
  async holds(cert, alg, params, hash, sig, data) {
    const spki = this.whole(cert.key), kind = this.oid(this.kids(this.kids(cert.key)[0])[0]);
    if (kind === '1.2.840.113549.1.1.1') { const pss = alg === '1.2.840.113549.1.1.10', key = await crypto.subtle.importKey('spki', spki, { name: pss ? 'RSA-PSS' : 'RSASSA-PKCS1-v1_5', hash }, false, ['verify']); let salt = { 'SHA-1': 20, 'SHA-256': 32, 'SHA-384': 48, 'SHA-512': 64 }[hash]; if (pss && params) for (const p of this.kids(params)) if (p.tag === 0xA2) salt = this.raw(this.kids(p)[0]).reduce((n, v) => n * 256 + v, 0); return crypto.subtle.verify(pss ? { name: 'RSA-PSS', saltLength: salt } : 'RSASSA-PKCS1-v1_5', key, sig, data); }
    if (kind === '1.2.840.10045.2.1') { const [curve, n] = { '1.2.840.10045.3.1.7': ['P-256', 32], '1.3.132.0.34': ['P-384', 48], '1.3.132.0.35': ['P-521', 66] }[this.oid(this.kids(this.kids(cert.key)[0])[1])] || []; if (!curve) throw new Error('kind'); const key = await crypto.subtle.importKey('spki', spki, { name: 'ECDSA', namedCurve: curve }, false, ['verify']), out = new Uint8Array(n * 2); this.kids(this.piece(sig, 0)).forEach((p, i) => { let r = this.raw(p); while (r.length > n) r = r.slice(1); out.set(r, n * (i + 1) - r.length); }); return crypto.subtle.verify({ name: 'ECDSA', hash }, key, out, data); }
    throw new Error('kind');
  },
  async one(bytes, d, N, ctx) {
    const range = d.lookup(N('ByteRange'))?.asArray?.().map(v => ctx.lookup(v).asNumber()), box = d.lookup(N('Contents')), when = d.lookup(N('M')), day = t => t && `${PdfDraw.day(t)}, ${t.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`, rows = [], out = { who: d.lookup(N('Name'))?.decodeText?.(), rows, state: 'ask', say: 'This kind of signature cannot be checked here. Open it in Adobe Reader to check it.', at: range ? range[2] + range[3] : 0 }; let t = null; try { t = when?.decodeDate?.(); } catch { /* it has no date */ } if (t) rows.push(['Signed on', day(t)]);
    for (const [k, l] of [['Reason', 'Why'], ['Location', 'Where']]) { const v = d.lookup(N(k))?.decodeText?.(); if (v) rows.push([l, v]); } if (range?.length !== 4 || !box?.asBytes) return out;
    const sub = d.lookup(N('SubFilter'))?.asString?.() || '', seal = box.asBytes(), data = new Uint8Array(range[1] + range[3]); data.set(bytes.subarray(range[0], range[0] + range[1])); data.set(bytes.subarray(range[2], range[2] + range[3]), range[1]); if (/x509|RFC3161/i.test(sub)) return /RFC3161/i.test(sub) ? { ...out, who: out.who || 'A time stamp', say: 'This is a time stamp, not a person’s signature.' } : out;
    try {
      const [, wrap] = this.kids(this.piece(seal, 0)), sd = this.kids(this.kids(wrap)[0]), certs = sd.find(p => p.tag === 0xA0) ? this.kids(sd.find(p => p.tag === 0xA0)).filter(p => p.tag === 48).map(p => this.cert(p)) : [], signer = this.kids(sd[sd.length - 1])[0], k = this.kids(signer), sid = k[1], hash = this.HASH[this.oid(this.kids(k[2])[0])], attrs = k[3].tag === 0xA0 ? k[3] : null, [alg, params] = this.kids(k[attrs ? 4 : 3]), sig = this.raw(k[attrs ? 5 : 4]); if (!hash) return out;
      const cert = sid.tag === 48 ? (() => { const [by, no] = this.kids(sid), b = this.whole(by), n = this.raw(no); return certs.find(c => this.same(c.by, b) && this.same(c.serial, n)); })() : certs[0]; if (!cert) return { ...out, say: 'The signer’s certificate is not in the file, so it cannot be checked here.' };
      out.who = cert.subject.cn || cert.subject.o || out.who; if (cert.subject.o && cert.subject.o !== out.who) rows.unshift(['For', cert.subject.o]); const self = this.same(cert.by, cert.me); rows.push(['Certificate', self ? 'Made by the signer, so nobody else stands behind the name' : `Given out by ${cert.issuer.cn || cert.issuer.o || 'an office it does not name'}`], ['Good from', `${PdfDraw.day(cert.from)} to ${PdfDraw.day(cert.to)}`]);
      let digest, toCheck = data, H = hash; const inner = /sha1/i.test(sub) ? 'SHA-1' : hash; if (attrs) { let said = null; for (const a of this.kids(attrs)) { const [o, set] = this.kids(a), id = this.oid(o); if (id === '1.2.840.113549.1.9.4') said = this.raw(this.kids(set)[0]); if (id === '1.2.840.113549.1.9.5' && !t) { t = this.time(this.kids(set)[0]); if (t) rows.unshift(['Signed on', day(t)]); } } digest = new Uint8Array(await crypto.subtle.digest(hash, /sha1/i.test(sub) ? new Uint8Array(await crypto.subtle.digest('SHA-1', data)) : data)); toCheck = this.whole(attrs); toCheck[0] = 0x31; if (!said || !this.same(digest, said)) return { ...out, state: 'bad', say: 'The file was changed after it was signed. Do not rely on it.' }; } else if (inner === 'SHA-1' && /sha1/i.test(sub)) toCheck = new Uint8Array(await crypto.subtle.digest('SHA-1', data));
      if (!await this.holds(cert, this.oid(alg), params, H, sig, toCheck)) return { ...out, state: 'bad', say: 'The signature does not fit this file. Do not rely on it.' };
      if (t && (t < cert.from || t > cert.to)) rows.push(['Note', 'The certificate was not good on the day of signing']); const rest = bytes.subarray(out.at), more = rest.some(c => c > 32); return { ...out, state: more ? 'more' : 'ok', say: more ? 'What was signed is unchanged, but something was added to the file afterwards.' : 'The file is just as it was when it was signed.' };
    } catch (err) { console.warn('Signature', err); return out; }
  },
  async read(bytes) {
    const L = PdfOps.lib, N = s => L.PDFName.of(s), doc = await PdfMark.load(bytes), list = []; for (const [, o] of doc.context.enumerateIndirectObjects()) if (o instanceof L.PDFDict && o.has(N('ByteRange')) && o.has(N('Contents'))) list.push(o); const seen = new Set(); for (const [, o] of doc.context.enumerateIndirectObjects()) if (o instanceof L.PDFDict && o.lookup(N('FT')) === N('Sig')) { const v = o.lookup(N('V')); if (v instanceof L.PDFDict && !list.includes(v)) list.push(v); }
    const out = []; for (const d of list) { if (seen.has(d)) continue; seen.add(d); out.push(await this.one(bytes, d, N, doc.context)); } out.sort((a, b) => a.at - b.at); out.forEach((s, i) => { if (s.state === 'more' && i < out.length - 1 && out[out.length - 1].state === 'ok') s.say = 'What was signed is unchanged. Another signature was added after it.'; }); return out;
  }
};
