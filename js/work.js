/* Fylunor — any file as words, as pages or as a picture of its first page.
 *
 * The tools under "Work on documents" take every kind of file the app knows,
 * and take them the same way: open() reads one, and from then on a tool asks
 * for what it needs and does not have to know what the file was.
 *
 *   Work.html(f)   the file as a document that can be edited
 *   Work.text(f)   only its words
 *   Work.pdf(f)    its pages, exactly as they print
 *   Work.face(f)   a picture of its first page
 *
 * Each is worked out once and kept with the file. The file itself is never changed.
 */
const Work = {
  KINDS: ['doc', 'pdf', 'scan', 'sheet', 'deck', 'text', 'image', 'form', 'invoice', 'resume'],
  can: f => Work.KINDS.includes(f.kind) && !f.props?.preservedOriginal,
  paged: f => f.kind === 'pdf' || f.kind === 'scan',

  /* ================= opening ================= */
  /** @param src a file of the app (or its id), or one from the phone. @returns null when nobody knew its password */
  async open(src) {
    const f = src instanceof Blob ? await this.fromPhone(src) : await this.fromApp(src);
    if (f && this.paged(f)) {
      if (!/%PDF-/.test(String.fromCharCode(...f.bytes.subarray(0, 1024)))) throw new Error(`${f.name} could not be opened. It may be damaged.`);
      if (PdfSec.isEncrypted(f.bytes)) {
        for (let wrong = ''; !f.wasLocked;) {
          const pass = await Dialog.ask({ title: 'This PDF is locked', message: `${wrong}Type the password for ${f.name}. It stays on this device, and what is made here will not have one.`, type: 'password', ok: 'Open it' });
          if (!pass) return null;
          try { f.bytes = new Uint8Array(await (await PdfSec.unlock(f.bytes, pass)).arrayBuffer()); f.wasLocked = true; }
          catch (err) { if (err.message !== 'Wrong password') throw err; wrong = 'That was not the password. '; }
        }
      }
      f.pages = await PdfOps.pageCount(f.bytes).catch(() => 0);
    }
    if (f?.kind === 'sheet') { f.book = SheetBook.open(f.raw, f.formulas); f.raw = SheetBook.save(f.book); }
    return f;
  },
  async fromApp(src) {
    const rec = await Storage.get(src.id || src); if (!rec) throw new Error('That file is no longer here.');
    const got = rec.vault ? await Vault.bytesOf(rec.id) : await Storage.content(rec.id); if (got === null || got === undefined) throw new Error('That file is empty.');
    const blob = got instanceof Blob ? got : new Blob([got]), f = { id: rec.id, name: rec.name, kind: rec.kind, blob, rec, page: rec.props?.page || null, formulas: rec.props?.formulas || null, ocr: rec.props?.ocrPages || null };
    if (!blob.size) throw new Error(`There is nothing in ${rec.name} yet.`);
    if (this.paged(f)) f.bytes = new Uint8Array(await blob.arrayBuffer());
    else if (f.kind === 'text') f.raw = TextFile.read(await blob.arrayBuffer()).text;
    else if (!/^(image|deck)$/.test(f.kind)) f.raw = await blob.text();
    return f;
  },
  async fromPhone(file) {
    let f = await OpenFile.right(file); const lock = /\.(doc|dot|xls|xlt|ppt|pps|pot)[xm]?$/i.test(f.name) && await OfficeLock.of(f);
    if (lock) { f = await OpenFile.unlock(f, lock); if (!f) return null; }
    if (OpenFile.HEIC.test(f.name)) f = await OpenFile.heic(f) || f; else if (OpenFile.TIFF.test(f.name)) f = new File([(await TiffRead.pdf(f)).blob], f.name.replace(/\.tiff?$/i, '.pdf')); else if (/\.svg$/i.test(f.name)) f = await OpenFile.svg(f) || f;
    const name = f.name || 'File', ext = Formats.ext(name), out = { id: null, name, blob: f }; if (!f.size) throw new Error(`${name} is empty.`);
    if (ext === 'pdf') return { ...out, kind: 'pdf', bytes: new Uint8Array(await f.arrayBuffer()) };
    if (/^(png|jpe?g|jfif|webp|gif|bmp|avif|heic|heif)$/.test(ext) || /^image\//.test(f.type)) { await ToolKit.decode(f).then(b => b.close?.()); return { ...out, kind: 'image' }; }
    if (/^(csv|tsv)$/.test(ext)) { let raw = TextFile.read(await f.arrayBuffer()).text; if (ext === 'tsv') raw = raw.split('\n').map(l => l.split('\t').map(c => /[",]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c).join(',')).join('\n'); return { ...out, kind: 'sheet', raw }; }
    if (/^(txt|text)$/.test(ext) || Formats.PLAIN.test(name)) return { ...out, kind: 'text', raw: TextFile.read(await f.arrayBuffer()).text };
    if (Formats.NATIVE.test(name)) return { ...out, kind: 'deck' };
    if (Formats.canRead(name)) {
      const got = await Formats.read(f instanceof File ? f : new File([f], name)); if (!this.KINDS.includes(got.kind)) throw new Error(`${name} cannot be used here.`);
      const body = got.content instanceof Blob ? got.content : new Blob([got.content]); return { ...out, kind: got.kind, blob: body, raw: got.content instanceof Blob ? undefined : got.content, page: got.page || null };
    }
    if (await TextFile.is(f)) return { ...out, kind: 'text', raw: TextFile.read(await f.arrayBuffer()).text };
    throw new Error(`${name} is a kind of file that cannot be used here.`);
  },
  /** Words that were pasted or typed, as if they were a file. */
  typed: (text, name) => ({ id: null, name, kind: 'text', pasted: true, raw: text.replace(/\r\n?/g, '\n'), blob: new Blob([text]) }),

  /* ================= as a document ================= */
  async html(f) { return f._html ??= await this.toHtml(f); },
  lines: text => text.split('\n').map(l => `<p>${esc(l) || '<br>'}</p>`).join(''),
  async toHtml(f) {
    switch (f.kind) {
      case 'doc': return DocHtml.clean(f.raw);
      case 'text': return this.lines(f.raw.replace(/\n+$/, ''));
      case 'sheet': return f.book.sheets.map((s, i) => {
        const rows = FileTools.values(f.book, i); while (rows.length && rows[rows.length - 1].every(x => x === '')) rows.pop(); if (!rows.length) return '';
        return `${f.book.sheets.length > 1 ? `<h2>${esc(s.name)}</h2>` : ''}<table><tbody>${rows.slice(0, 3000).map((r, y) => `<tr>${r.map((t, c) => { const st = s.style[refOf(c, y)] || {}, x = esc(t); return `<td${st.bg ? ` style="background-color:${esc(st.bg)}"` : ''}>${st.b ? `<b>${x}</b>` : x}</td>`; }).join('')}</tr>`).join('')}</tbody></table>`;
      }).join('');
      case 'deck': return (await PptxOut.words(f.blob)).map(s => s.title || s.body.length || !s.notes ? s : { ...s, body: s.notes.split('\n').map(l => l.trim()).filter(Boolean) }).map((s, i) => `<h2>${esc(s.title || `Slide ${i + 1}`)}</h2>${s.body.length ? `<ul>${s.body.map(b => `<li>${esc(b).replace(/\n/g, '<br>')}</li>`).join('')}</ul>` : ''}`).join('');
      case 'image': return f.words !== undefined ? this.lines(f.words) : `<p><img src="${await DocHtml.picture(f.blob)}" alt="${esc(ToolKit.base(f.name))}"></p>`;
      default: {
        const bytes = await this.pdf(f), got = await DocFromPdf.read(bytes.slice());
        if (!got.scanned) { f.page ||= got.page; return DocHtml.clean(got.content); }
        f.scanned = true;
        if (f.words !== undefined || f.ocr?.length) return this.lines(f.words ?? f.ocr.map(p => p.text || '').join('\n'));
        // A scan with its words still unread stays what it is: pictures of pages.
        const out = [], pdf = await PdfView.open(bytes.slice());
        try { for (let i = 1; i <= Math.min(pdf.numPages, 150); i++) out.push(`<p><img src="${(await PdfView.renderPage(pdf, i, { targetWidth: 1240 })).canvas.toDataURL('image/jpeg', .8)}" alt="Page ${i}"></p>`); } finally { PdfView.close(pdf); }
        return out.join('<hr class="pb">');
      }
    }
  },

  /* ================= only the words ================= */
  /** '' when the file is a picture nobody has read yet: see unread(). */
  async text(f) { return f._text ??= await this.toText(f); },
  async toText(f) {
    if (f.words !== undefined) return f.words;
    if (f.kind === 'text') return f.raw;
    if (f.kind === 'form') return this.ofForm(parseForm(f.raw));
    if (f.kind === 'invoice') return this.ofInvoice(parseInvoice(f.raw));
    if (f.kind === 'resume') return Cv.plain(parseResume(f.raw));
    if (f.kind === 'deck') return this.ofDeck(await PptxOut.words(f.blob));
    if (f.kind === 'image') return (f.ocr || []).map(p => p.text || '').join('\n');
    const html = await this.html(f); return f.scanned && !f.ocr?.length ? '' : DocHtml.text(html);
  },
  async unread(f) { return (f.kind === 'image' || this.paged(f)) && !(await this.text(f)).trim(); },
  /** Reads the words in a picture or a scan, on this device. */
  async read(f, say = async () => {}) {
    const pages = [];
    if (f.kind === 'image') pages.push(f.blob);
    else { const pdf = await PdfView.open(f.bytes.slice()); try { for (let i = 1; i <= Math.min(pdf.numPages, 60); i++) pages.push((await PdfView.renderPage(pdf, i, { targetWidth: 1700 })).canvas); } finally { PdfView.close(pdf); } }
    const out = []; for (const [i, p] of pages.entries()) { await say(pages.length > 1 ? `Reading page ${i + 1} of ${pages.length}` : 'Reading the words', (i + .3) / pages.length); out.push((await OCR.recognize(p)).text); }
    f.words = out.join('\n\n'); f._html = f._text = undefined; return f.words.trim();
  },

  ofDeck(slides) {
    // Speaker notes are for the presenter and are left out: read together, the two halves become one muddle.
    // A slide that is only a picture of a page is the exception: its words are nowhere else.
    return slides.map((s, i) => `Slide ${i + 1}. ${[s.title, s.body.map(l => l.trim()).filter(Boolean).join('. ')].filter(Boolean).join('. ') || s.notes || ''}`).join('\n');
  },
  ofForm(d) { return !d.fields.length ? '' : FormKit.live(d, d.answers).map(f => !FormKit.asks(f) ? `${f.label}.` : `${f.label || 'Question'}. ${FormKit.words(d, f, d.answers) || 'not answered'}.`).join('\n'); },
  ofInvoice(inv) {
    const t = invoiceTotals(inv), items = inv.items.filter(i => i.description || Number(i.qty) || Number(i.rate)).map(i => `${i.description || 'Item'}, ${i.qty} at ${i.rate}.`);
    return [`${Bill.title(inv)} ${inv.number}.`, inv.to?.name ? `To ${inv.to.name}.` : '', inv.issued ? `Issued ${inv.issued}.` : '', inv.due ? `Due ${inv.due}.` : '', ...items, `Total ${inv.currency} ${t.total.toFixed(2)}.`, inv.notes || '', inv.payment || ''].filter(Boolean).join('\n');
  },

  /* ================= as pages ================= */
  async pdf(f) {
    if (this.paged(f)) return f.bytes;
    if (f._pdf) return f._pdf;
    let body = f.raw ?? f.blob;
    if (f.kind === 'image' && !/^image\/(png|jpeg)$/.test(f.blob.type)) { const p = await ToolKit.png(f.blob); body = new Blob([p.bytes], { type: 'image/png' }); }
    return f._pdf = await ExportCentre.render(f.kind, body, f);
  },
  /** The first page as a picture. A long document is not laid out to its end for that. */
  async face(f, wide = 260) {
    f._face ||= {}; if (f._face[wide]) return f._face[wide];
    let c;
    if (f.kind === 'image') { const im = await ToolKit.decode(f.blob), k = Math.min(1, wide * 1.4 / Math.max(im.width, im.height)); c = Pic.canvas(im.width * k, im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); im.close?.(); }
    else {
      let bytes = f._pdf || f.bytes;
      if (!bytes && f.kind === 'doc') { const d = FileTools.dom(f.raw); [...d.body.children].slice(60).forEach(n => n.remove()); bytes = await DocPdf.build(d.body.innerHTML, f.page, f.name); }
      else if (!bytes && f.kind === 'text') bytes = await TextFile.pdf(f.raw.split('\n', 90).join('\n'), f.name);
      bytes ||= await this.pdf(f); const pdf = await PdfView.open(new Uint8Array(bytes).slice()); try { c = (await PdfView.renderPage(pdf, 1, { targetWidth: wide })).canvas; } finally { PdfView.close(pdf); }
    }
    return f._face[wide] = c;
  },
  /** A few first pages in a row, with their names. */
  async strip(list) {
    const box = document.createElement('div'); box.className = 'tk-free wk-strip no-swipe';
    for (const [i, x] of list.slice(0, 24).entries()) {
      const fig = document.createElement('figure'); let c;
      try { const from = await this.face(x.f, 200); c = Pic.canvas(from.width, from.height); c.getContext('2d').drawImage(from, 0, 0); } catch (err) { console.warn(err); c = Pic.canvas(150, 200); }
      c.setAttribute('role', 'img'); c.setAttribute('aria-label', `First page of ${x.name}`); const cap = document.createElement('figcaption'); cap.textContent = list.length > 1 ? `${i + 1}. ${x.name}` : x.name; fig.append(c, cap); box.append(fig);
    }
    if (list.length > 24) box.insertAdjacentHTML('beforeend', `<p class="tiny">and ${list.length - 24} more</p>`);
    return box;
  },

  /* ================= looking for things ================= */
  MONTH: '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*',
  /** Things that can be told by their shape. Fresh each time: a pattern that is searched with remembers where it was. */
  shape(k) {
    const m = this.MONTH;
    return {
      phones: () => /(?<![\w.,+-])(?:\+\d{1,3}[ -]?(?:\d[ -]?){6,11}\d|(?:91[ -]?|0)?[6-9]\d{4}[ -]?\d{5}|0\d{2,4}[ -]\d{6,8})(?![\w])/gu,
      emails: () => /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/gu,
      links: () => /(?:https?:\/\/|www\.)[^\s<>"')\]]+[^\s<>"')\].,;:!?]/giu,
      dates: () => new RegExp(`(?<![\\w/.-])(?:\\d{1,2}[/.-]\\d{1,2}[/.-](?:\\d{4}|\\d{2})|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}(?:st|nd|rd|th)?[ -]${m},?[ -]\\d{4}|${m} \\d{1,2}(?:st|nd|rd|th)?,? \\d{4})(?![\\w/])`, 'giu'),
      amounts: () => /(?<![\w.])(?:(?:₹|rs\.?|inr|\$|€|£) ?\d[\d,]*(?:\.\d+)?(?: ?(?:lakhs?|crores?|thousand))?(?:\/-)?|\d[\d,]*(?:\.\d+)? ?(?:rupees|inr|\/-))(?![\p{L}\d])/giu,
      spaces: () => /(?<=\S)[ \u00A0]{2,}(?=\S)/gu
    }[k]();
  },

  /* ================= small things ================= */
  safe: (s, most = 80) => String(s).replace(/[\\/:*?"<>|\n\r\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, most).trim(),
  unique(name, used) { let t = name, n = 2; while (used.has(t.toLowerCase())) t = `${name} (${n++})`; used.add(t.toLowerCase()); return t; },
  words: s => (String(s).match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}\u200C\u200D’'-]*/gu) || []),
  many: (n, one, more = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : more}`,
  /** The contents list filled in, with page numbers, as the editor would do it. */
  async contents(html, page) {
    const d = FileTools.dom(html), lists = [...d.querySelectorAll('ol.toc:not(.refs,.figs)')]; if (!lists.length) return html;
    const heads = DocHtml.heads(d.body), fill = at => { for (const t of lists) t.replaceChildren(...heads.map((h, i) => { const li = d.createElement('li'); li.setAttribute('data-lv', h.tagName[1]); if (at?.[i]) li.setAttribute('data-pg', at[i]); li.textContent = DocHtml.headText(h); return li; })); };
    fill(); const { heads: at } = await DocPdf.places(d.body.innerHTML, page); fill(at); return d.body.innerHTML;
  }
};
