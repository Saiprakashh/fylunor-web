/* Fylunor — Document Bundle.
 *
 * Several documents assembled into one submission: a visa application, a loan
 * file, a client pack. The point is not merging — merge already exists — it is
 * that the result is navigable by whoever receives it: numbered, sectioned, with
 * a contents page that says which page each document starts on.
 *
 * THE CONTENTS PAGE IS THE AWKWARD PART
 * Page numbers depend on how long the contents page is, and how long it is
 * depends on how many entries it lists. So the length is computed first from the
 * entry count, the numbers are worked out against that, and only then is
 * anything drawn. Getting this wrong produces a contents page that is off by
 * one for every entry, which is worse than having none.
 *
 * NOTHING IS RE-ENCODED
 * Pages are copied between documents as objects. A bundle of scans is the same
 * quality as the scans, and text stays selectable — assembling a submission is
 * not the moment to lose fidelity.
 */

const BUNDLE_TOC_PER_PAGE = 26;

const emptyBundle = () => ({
  title: '',
  description: '',
  items: [],           // { type:'file', id, name } | { type:'section', title }
  cover: true,
  toc: true,
  pageNumbers: true,
  footer: '',
  watermark: '',
  password: '',
  output: 'pdf'        // pdf | zip | files
});

const Bundle = {

  /** Resolve every file to PDF bytes and a page count, once. */
  async resolve(items, onProgress) {
    const out = [];
    for (const [i, item] of items.entries()) {
      if (item.type === 'section') { out.push({ ...item }); continue; }
      onProgress?.({ stage: 'Reading', index: i, total: items.length, name: item.name });
      const rec = await Storage.get(item.id);
      if (!rec) { out.push({ ...item, missing: true, pages: 0 }); continue; }
      const bytes = await ExportCentre.sourcePdf(rec);
      if (!bytes) { out.push({ ...item, unsupported: true, pages: 0 }); continue; }
      let pages = 0;
      try { pages = await PdfOps.pageCount(bytes); } catch { /* damaged */ }
      out.push({ ...item, rec, bytes, pages, name: rec.name });
    }
    return out;
  },

  /**
   * Where everything lands, worked out before a single page is drawn.
   * Returns the front-matter length and each entry's starting page.
   */
  layout(resolved, opts) {
    const entries = resolved.filter(r => r.type === 'section' || r.pages > 0);
    const tocPages = opts.toc && entries.length ? Math.ceil(entries.length / BUNDLE_TOC_PER_PAGE) : 0;
    const front = (opts.cover ? 1 : 0) + tocPages;

    let page = front + 1;
    const placed = [];
    for (const r of resolved) {
      if (r.type === 'section') {
        /* A divider is a printed page. Not counting it here made every entry
           after the first section start one page earlier than the contents page
           claimed — the exact off-by-one this layout pass exists to prevent. */
        placed.push({ ...r, startsOn: page });
        page += 1;
        continue;
      }
      if (!r.pages) { placed.push({ ...r, startsOn: null }); continue; }
      placed.push({ ...r, startsOn: page });
      page += r.pages;
    }
    return { placed, front, tocPages, totalPages: page - 1 - front };
  },

  /** One assembled PDF. */
  async single(resolved, opts, onProgress) {
    const { PDFDocument, StandardFonts, rgb } = PdfOps.lib;
    const out = await PDFDocument.create();
    const bold = await out.embedFont(StandardFonts.HelveticaBold);
    const body = await out.embedFont(StandardFonts.Helvetica);
    const W = 595.28, H = 841.89, M = 56;
    const ink = rgb(0.13, 0.12, 0.11), quiet = rgb(0.42, 0.40, 0.38);

    const plan = this.layout(resolved, opts);
    const listed = plan.placed.filter(r => r.type === 'section' || r.pages > 0);

    PdfText.reset();
    const safe = s => PdfText.safe(String(s ?? ''));

    if (opts.cover) {
      const p = out.addPage([W, H]);
      const title = safe(opts.title || 'Document bundle');
      p.drawText(title, { x: M, y: H - 200, size: 26, font: bold, color: ink });
      if (opts.description) {
        let y = H - 240;
        for (const line of this.wrap(safe(opts.description), body, 12, W - M * 2)) {
          p.drawText(line, { x: M, y, size: 12, font: body, color: quiet });
          y -= 18;
        }
      }
      p.drawText(safe(new Date().toLocaleDateString(undefined, { day: '2-digit', month: 'long', year: 'numeric' })),
                 { x: M, y: 120, size: 10, font: body, color: quiet });
      p.drawText(safe(`${listed.filter(r => r.type !== 'section').length} documents · ${plan.totalPages} pages`),
                 { x: M, y: 100, size: 10, font: body, color: quiet });
    }

    if (plan.tocPages) {
      for (let t = 0; t < plan.tocPages; t++) {
        const p = out.addPage([W, H]);
        if (t === 0) p.drawText('Contents', { x: M, y: H - 90, size: 18, font: bold, color: ink });
        let y = H - (t === 0 ? 130 : 90);
        for (const r of listed.slice(t * BUNDLE_TOC_PER_PAGE, (t + 1) * BUNDLE_TOC_PER_PAGE)) {
          const isSection = r.type === 'section';
          const label = safe(isSection ? String(r.title || 'Section').toUpperCase() : r.name.replace(/\.[^.]+$/, ''));
          p.drawText(label, {
            x: isSection ? M : M + 14, y,
            size: isSection ? 10 : 11,
            font: isSection ? bold : body,
            color: isSection ? quiet : ink
          });
          if (r.startsOn) {
            const num = String(r.startsOn);
            p.drawText(num, { x: W - M - body.widthOfTextAtSize(num, 11), y, size: 11, font: body, color: quiet });
          }
          y -= isSection ? 26 : 20;
        }
      }
    }

    for (const [i, r] of plan.placed.entries()) {
      onProgress?.({ stage: 'Assembling', index: i, total: plan.placed.length, name: r.name || r.title });

      if (r.type === 'section') {
        const p = out.addPage([W, H]);
        p.drawText(safe(String(r.title || 'Section').toUpperCase()),
                   { x: M, y: H / 2, size: 20, font: bold, color: ink });
        p.drawLine({ start: { x: M, y: H / 2 - 16 }, end: { x: W - M, y: H / 2 - 16 }, thickness: 1, color: quiet });
        continue;
      }
      if (!r.pages) continue;

      const src = await PDFDocument.load(r.bytes, { ignoreEncryption: true });
      const copied = await out.copyPages(src, src.getPageIndices());
      copied.forEach(p => out.addPage(p));
    }

    /* Numbers and footer go on afterwards, over the assembled document, so the
       count is the real one rather than an estimate made before copying. */
    if (opts.pageNumbers || opts.footer) {
      const pages = out.getPages();
      for (let i = plan.front; i < pages.length; i++) {
        const p = pages[i];
        const { width } = p.getSize();
        if (opts.pageNumbers) {
          const num = `${i - plan.front + 1} / ${pages.length - plan.front}`;
          p.drawText(num, { x: width - M - body.widthOfTextAtSize(num, 9), y: 28, size: 9, font: body, color: quiet });
        }
        if (opts.footer) {
          p.drawText(safe(opts.footer), { x: M, y: 28, size: 9, font: body, color: quiet });
        }
      }
    }
    PdfText.warnIfDropped();

    let blob = new Blob([await out.save()], { type: 'application/pdf' });

    if (opts.watermark || opts.password) {
      onProgress?.({ stage: 'Finishing' });
      const done = await ExportCentre.build(new Uint8Array(await blob.arrayBuffer()), {
        format: 'pdf', quality: 'max',
        watermark: opts.watermark || '', password: opts.password || '', baseName: 'bundle'
      });
      blob = done.files[0].blob;
    }

    return { blob, pages: plan.totalPages, front: plan.front, plan };
  },

  /** The same running order, as separate numbered files in a zip. */
  async zip(resolved, opts, onProgress) {
    const entries = [];
    let n = 1, section = '';
    for (const r of resolved) {
      if (r.type === 'section') { section = Zip.clean(String(r.title || 'Section')); continue; }
      if (!r.rec) continue;
      let blob = await Storage.blob(r.rec.id);
      if (!blob) continue;
      const num = String(n++).padStart(2, '0');
      let name = `${num} ${r.name}`;
      // Others cannot open a sheet the way it is kept here, so it goes as Excel.
      if (r.rec.kind === 'sheet' && !r.rec.props?.preservedOriginal && !r.rec.kept) ({ blob, name } = await SheetOut.make('xlsx', name, await blob.text(), r.rec.props?.formulas));
      entries.push({ name: section ? `${section}/${name}` : name, blob });
    }
    if (!entries.length) throw new Error('None of those files could be read');
    return { blob: await Zip.write(entries, { onProgress }), count: entries.length };
  },

  wrap(text, font, size, max) {
    const out = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(next, size) > max && line) { out.push(line); line = word; }
        else line = next;
      }
      out.push(line);
    }
    return out;
  }
};
