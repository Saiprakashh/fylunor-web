/* Fylunor — writing real .docx and .xlsx files.
 *
 * WHY THIS EXISTS. A Fylunor document is HTML and a Fylunor spreadsheet is CSV,
 * and until now those were also what came out of Export: a file called
 * `Invoice.html`. Meanwhile every file card in the app badges a document
 * "DOCX" and a spreadsheet "XLSX". The app was naming two formats it could not
 * write. This writes them.
 *
 * NOT A LIBRARY. These are writers; js/docxread.js reads a Word file into the
 * same document vocabulary. What comes out is a clean, ordinary Office
 * file holding what the editor held: text with its headings, emphasis, lists
 * and tables; cells with their values and, where the function means the same
 * thing in both places, their formulas.
 *
 * HOW THE PACKAGE IS BUILT. Both formats are a zip of XML parts, and Fylunor
 * already has a zip writer. It stores rather than deflates, which OOXML permits
 * and every reader accepts — Word, Excel, LibreOffice and Google's importers
 * all open a stored package. The file is bigger than it would be deflated; it
 * is not in any way less valid, and writing a deflate implementation to save a
 * few kilobytes on a document would be a poor trade.
 *
 * WHAT IS DELIBERATELY LEFT OUT
 *   - Cell formatting. A spreadsheet here has no fonts, colours or number
 *     formats to carry across.
 */

const Office = {

  /* ---------- shared ---------- */

  /** XML text. Ampersand first, or it would re-escape the escapes. */
  x(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;')
      /* XML 1.0 forbids most control characters outright — a stray one makes
         the whole part unparseable, and Word reports it as a corrupt file
         rather than as a bad character. Tab, newline and return are legal. */
      // eslint-disable-next-line no-control-regex
      .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
  },

  DECL: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',

  part(name, xml) {
    return { name, blob: new Blob([this.DECL + xml], { type: 'application/xml' }) };
  },

  RELS_NS: 'http://schemas.openxmlformats.org/package/2006/relationships',
  CT_NS: 'http://schemas.openxmlformats.org/package/2006/content-types',

  /* ====================================================================
     DOCX
     ==================================================================== */

  W_NS: 'http://schemas.openxmlformats.org/wordprocessingml/2006/main',

  /**
   * A Word document from the doc editor's HTML.
   *
   * @param html  the editor's innerHTML
   * @param opts  { title, page, comments, changes } — page is rec.props.page;
   *              comments false leaves the writer's private comments out, and
   *              changes false writes the document with every change accepted
   * @returns Blob
   */
  async docx(html, { title = 'Document', page: spec = null, comments = true, changes = comments } = {}) {
    if (!changes) html = DocTrack.clear(html);
    const page = DocHtml.page(spec), other = DocHtml.turned(spec);
    const ctx = { rels: [], media: [], nums: [], page, other, wide: page.tw, toc: [], notes: [], comments: new Map(), withComments: comments };
    if (/class="toc( figs)?"|data-as="page"/.test(html)) { const at = await DocPdf.places(html, page); ctx.toc = at.heads; ctx.pages = at.ids; ctx.figs = at.figs; }
    if (/class="bx/.test(html)) ctx.boxes = await DocPdf.boxes(html, page);
    const parts = await this._docxBody(html, ctx), charts = ctx.charts || [];
    for (const [i, o] of charts.entries()) {
      const { chart, book } = await DocChart.parts(o, DocHtml.FONTS[page.font].word);
      ctx.media.push(this.part(`word/charts/chart${i + 1}.xml`, chart), { name: `word/embeddings/chart${i + 1}.xlsx`, blob: book },
        this.part(`word/charts/_rels/chart${i + 1}.xml.rels`, `<Relationships xmlns="${this.RELS_NS}"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/package" Target="../embeddings/chart${i + 1}.xlsx"/></Relationships>`));
    }

    const cites = ctx.cites, custom = 'http://schemas.openxmlformats.org/officeDocument/2006/customXml';
    const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
    const rel = (id, type, target, external) =>
      `<Relationship Id="${id}" Type="${R}/${type}" Target="${this.x(target)}"${external ? ' TargetMode="External"' : ''}/>`;
    const ns = `xmlns:w="${this.W_NS}" xmlns:r="${R}"`;
    const tw = pt => Math.round(pt * 20);              // points to twentieths

    const small = '<w:rPr><w:color w:val="5B6B69"/><w:sz w:val="18"/></w:rPr>';
    const field = code => `<w:r>${small}<w:fldChar w:fldCharType="begin"/></w:r><w:r>${small}<w:instrText xml:space="preserve"> ${code} </w:instrText></w:r>` +
      `<w:r>${small}<w:fldChar w:fldCharType="separate"/></w:r><w:r>${small}<w:t>1</w:t></w:r><w:r>${small}<w:fldChar w:fldCharType="end"/></w:r>`;
    const word = t => `<w:r>${small}<w:t xml:space="preserve">${this.x(t)}</w:t></w:r>`;
    /* Pages can say one thing on the first, another on the left-hand ones. Word keeps
       a header and a footer for each, and uses the left ones only when it is told to. */
    const outer = page.numbers && page.numAt === 'outer', lefts = page.evenAs === 'own' || outer;
    const says = type => { const p1 = { ...page, numFrom: 1, firstAs: type === 'first' ? page.firstAs : 'same', evenAs: type === 'even' ? page.evenAs : 'same' }; return DocHtml.edges(p1, type === 'even' ? 1 : 0); };
    const hasFooter = Boolean((page.numbers && page.numAt !== 'top') || ['default', 'first', 'even'].some(t => says(t).footer)), indic = DocHtml.mostlyIndic(html), ends = page.notesAt === 'end' && ctx.notes.length > 0;
    // The page number as Word keeps it, so it goes on counting there.
    // A cover is a page to Word, so the total is one too many: Word can take it off again.
    const cover = DocCover.of(page.cover), bit = (t, code = '') => `<w:r>${small}${code ? `<w:instrText xml:space="preserve">${code}</w:instrText>` : `<w:fldChar w:fldCharType="${t}"/>`}</w:r>`;
    const total = cover ? `${bit('begin')}${bit('', ' = ')}${bit('begin')}${bit('', ' NUMPAGES ')}${bit('separate')}${word('2')}${bit('end')}${bit('', ' - 1 ')}${bit('separate')}${word('1')}${bit('end')}` : field('NUMPAGES');
    const number = () => { const n = field('PAGE'), say = t => word(indic ? '' : t); return { of: `${say('Page ')}${n}${word(indic ? ' / ' : ' of ')}${total}`, page: say('Page ') + n, n, dash: `${word('\u2013 ')}${n}${word(' \u2013')}` }[DocHtml.numbered(page)]; };
    const edgeTab = wide => `<w:pPr><w:tabs><w:tab w:val="right" w:pos="${tw(wide)}"/></w:tabs></w:pPr>`, onTop = page.numbers && page.numAt === 'top';

    /* The watermark lives in the header, behind the text, which is where Word
       keeps its own; that is what repeats it on every page. A letterhead makes
       page one's header different from the rest. */
    const l = page.letterhead, own = Boolean(l?.name || l?.logo), bare = page.numbers && !page.numFirst, first = own || bare || page.firstAs !== 'same';
    const heads = [], frame = page.border && !DocFrame.WORD[page.border.kind];
    const edge = page.border ? DocFrame.inside(page.border) + 6 : 0;
    /* Pages turned sideways have headers and a footer of their own: what is drawn
       there is the size of the page, and the page number stands at its edge. */
    const shape = s => s.turn ? other : page, begins = i => !i || parts[i].turn !== parts[i - 1].turn, kinds = [...new Set(parts.map(s => s.turn))];
    const makeHead = async (type, turn, inner) => {
      const at = turn ? other : page, h = { ...ctx, page: at, wide: at.tw, rels: [], media: ctx.media, pic: 900 + heads.length * 20 };
      const mark = DocHtml.mark(at), art = (frame ? await this._behind(DocFrame.png(at.border, at.w, at.h), h, `Page border: ${page.border.kind} ${page.border.colour}`) : '') +
        (mark ? await this._behind(mark, h, `Watermark: ${page.watermark}`) : '');
      const stamp = art ? `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr>${art}</w:p>` : '';
      heads.push({ type, turn, xml: stamp + await inner(h), rels: h.rels, file: `header${heads.length + 1}.xml` });
    };
    const badge = page.headLogo ? await this._image(page.headLogo) : null, bk = badge ? Math.min(26 / badge.h, 130 / badge.w) : 0;
    const headLine = (type, no) => async h => { const e = says(type), pic = badge && e.logo ? this._drawing(badge, badge.w * bk, badge.h * bk, h, 'Header logo') : '';
      return `<w:p>${no ? edgeTab(h.wide) : ''}${pic}${e.header ? word((pic ? '  ' : '') + e.header) : ''}${no ? `<w:r><w:tab/></w:r>${number()}` : ''}</w:p>`; };
    if (page.header || page.headLogo || page.watermark || frame || onTop || lefts || page.firstAs === 'own') for (const turn of kinds) { await makeHead('default', turn, headLine('default', onTop)); if (lefts) await makeHead('even', turn, headLine('even', onTop)); }
    if (first && (own || heads.length)) await makeHead('first', parts[0].turn, own ? h => this._letterhead(l, h) : headLine('first', onTop && !bare));
    /* The same for the bottom of the page. */
    const feet = [], footLine = (type, turn) => {
      const e = says(type), wide = (turn ? other : page).tw, no = page.numbers && !onTop && !(type === 'first' && bare);
      if (no && page.numAt === 'center') return `<w:p><w:pPr><w:jc w:val="center"/></w:pPr>${e.footer ? word(`${e.footer}  \u00B7  `) : ''}${number()}</w:p>`;
      if (type === 'first' && bare && page.numAt === 'center') return `<w:p><w:pPr><w:jc w:val="center"/></w:pPr>${word(e.footer)}</w:p>`;
      return type === 'even' && outer ? `<w:p>${edgeTab(wide)}${number()}${e.footer ? `<w:r><w:tab/></w:r>${word(e.footer)}` : ''}</w:p>` : `<w:p>${edgeTab(wide)}${word(e.footer)}${no ? `<w:r><w:tab/></w:r>${number()}` : ''}</w:p>`;
    };
    if (hasFooter) for (const turn of kinds) for (const type of ['default', ...(lefts ? ['even'] : []), ...(first && turn === parts[0].turn ? ['first'] : [])]) feet.push({ type, turn, xml: footLine(type, turn), file: `footer${feet.length + 1}.xml` });
    const lines = t => t.split('\n').map((s, i) => `<w:r>${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${this.x(s)}</w:t></w:r>`).join('');
    /* On a page with footnotes Word starts a new page wherever the number of
       columns changes. Its older way of placing footnotes does not. */
    const oldNotes = ctx.notes.length > 0 && !ends && parts.some(s => s.cols > 1), tracks = changes && Boolean(spec?.track), set = oldNotes || tracks || lefts;
    /* Headers are said where they start and the sections after inherit them. Every
       section states its own page size: without one Word supplies US Letter,
       and the page would reflow on the first machine to open it. */
    const sect = (s, i, page = shape(s)) => '<w:sectPr>' + (!begins(i) ? '' :
      heads.map((h, k) => h.turn === s.turn && (h.type !== 'first' || !i) ? `<w:headerReference w:type="${h.type}" r:id="rIdH${k}"/>` : '').join('') +
      feet.map((h, k) => h.turn === s.turn && (h.type !== 'first' || !i) ? `<w:footerReference w:type="${h.type}" r:id="rIdF${k}"/>` : '').join('')) +
      (ends ? '<w:endnotePr><w:numFmt w:val="decimal"/></w:endnotePr>' : '') +
      (begins(i) ? '' : '<w:type w:val="continuous"/>') +
      `<w:pgSz w:w="${tw(page.w)}" w:h="${tw(page.h)}"${page.orient === 'landscape' ? ' w:orient="landscape"' : ''}/>` +
      `<w:pgMar w:top="${tw(page.mt)}" w:right="${tw(page.mr)}" w:bottom="${tw(page.mb)}" w:left="${tw(page.ml)}" w:header="${tw(Math.max(page.mt / 2, edge))}" w:footer="${tw(Math.max(page.mb / 2, edge))}" w:gutter="0"/>` +
      (page.border ? DocFrame.word(page.border) : '') + (page.lines ? `<w:lnNumType w:countBy="${page.lines}" w:restart="newPage"/>` : '') + (!i && (cover || (page.numbers && page.numFrom !== 1)) ? `<w:pgNumType w:start="${page.numFrom}"/>` : '') +
      (s.cols > 1 ? `<w:cols w:num="${s.cols}" w:space="${tw(DocHtml.GUTTER)}"/>` : '') + (first && !i ? '<w:titlePg/>' : '') + '</w:sectPr>';
    const noted = ends ? 'endnote' : 'footnote';
    const drawNs = 'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" ' +
      'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" ' +
      'xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" ' +
      `xmlns:m="${DocMath.NS}"`;

    const coverXml = cover ? await DocCover.word({ ...shape(parts[0]), cover }, ctx) : '';
    return Zip.write([
      this.part('[Content_Types].xml', `<Types xmlns="${this.CT_NS}">` +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>' +
        (charts.length ? '<Default Extension="xlsx" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"/>' : '') +
        charts.map((_, i) => `<Override PartName="/word/charts/chart${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`).join('') +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
        '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>' +
        heads.map(h => `<Override PartName="/word/${h.file}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>`).join('') +
        feet.map(f => `<Override PartName="/word/${f.file}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>`).join('') +
        (ctx.notes.length ? `<Override PartName="/word/${noted}s.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${noted}s+xml"/>` : '') +
        (set ? '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>' : '') +
        (ctx.comments.size ? '<Override PartName="/word/comments.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.comments+xml"/>' : '') +
        (cites ? '<Override PartName="/customXml/itemProps1.xml" ContentType="application/vnd.openxmlformats-officedocument.customXmlProperties+xml"/>' : '') +
        '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' +
        '</Types>'),

      this.part('_rels/.rels', `<Relationships xmlns="${this.RELS_NS}">` +
        rel('rId1', 'officeDocument', 'word/document.xml') +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>' +
        '</Relationships>'),

      this.part('word/_rels/document.xml.rels', `<Relationships xmlns="${this.RELS_NS}">` +
        rel('rId1', 'styles', 'styles.xml') + rel('rId2', 'numbering', 'numbering.xml') +
        heads.map((h, i) => rel(`rIdH${i}`, 'header', h.file)).join('') +
        feet.map((f, i) => rel(`rIdF${i}`, 'footer', f.file)).join('') +
        (ctx.notes.length ? rel('rIdN', `${noted}s`, `${noted}s.xml`) : '') +
        (set ? rel('rIdS', 'settings', 'settings.xml') : '') +
        (ctx.comments.size ? rel('rIdC', 'comments', 'comments.xml') : '') +
        (cites ? rel('rIdX', 'customXml', '../customXml/item1.xml') : '') +
        ctx.rels.map(r => rel(r.id, r.type, r.target, r.external)).join('') +
        '</Relationships>'),

      this.part('docProps/core.xml',
        '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ' +
        'xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" ' +
        'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
        `<dc:title>${this.x(title)}</dc:title>` +
        `<dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created>` +
        '</cp:coreProperties>'),

      this.part('word/styles.xml', this._docxStyles(page)),
      this.part('word/numbering.xml', this._docxNumbering(ctx.nums)),
      ...heads.flatMap(h => [
        this.part(`word/${h.file}`, `<w:hdr ${ns} ${drawNs}>${h.xml}</w:hdr>`),
        ...(h.rels.length ? [this.part(`word/_rels/${h.file}.rels`, `<Relationships xmlns="${this.RELS_NS}">${h.rels.map(r => rel(r.id, r.type, r.target, r.external)).join('')}</Relationships>`)] : [])
      ]),
      ...feet.map(f => this.part(`word/${f.file}`, `<w:ftr ${ns}>${f.xml}</w:ftr>`)),
      ...ctx.media,
      ...(cites ? [this.part('customXml/item1.xml', DocCite.sourcesXml(cites.list, cites.st)),
        this.part('customXml/itemProps1.xml', `<ds:datastoreItem ds:itemID="{5B0C7D3E-2F41-4A6B-9C58-7E1D2A3B4C5D}" xmlns:ds="${custom}"><ds:schemaRefs><ds:schemaRef ds:uri="${DocCite.NS}"/></ds:schemaRefs></ds:datastoreItem>`),
        this.part('customXml/_rels/item1.xml.rels', `<Relationships xmlns="${this.RELS_NS}">${rel('rId1', 'customXmlProps', 'itemProps1.xml')}</Relationships>`)] : []),
      ...(ctx.notes.length ? [this.part(`word/${noted}s.xml`, `<w:${noted}s ${ns}>` +
        [['separator', -1], ['continuationSeparator', 0]].map(([t, id]) => `<w:${noted} w:type="${t}" w:id="${id}"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:${t}/></w:r></w:p></w:${noted}>`).join('') +
        ctx.notes.map((t, i) => `<w:${noted} w:id="${i + 1}"><w:p><w:pPr><w:pStyle w:val="FootnoteText"/></w:pPr><w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:${noted}Ref/></w:r><w:r><w:t xml:space="preserve"> </w:t></w:r>${lines(t)}</w:p></w:${noted}>`).join('') +
        `</w:${noted}s>`)] : []),
      ...(set ? [this.part('word/settings.xml', `<w:settings ${ns}>${tracks ? '<w:trackRevisions/>' : ''}${lefts ? '<w:evenAndOddHeaders/>' : ''}${oldNotes ? '<w:compat><w:footnoteLayoutLikeWW8/></w:compat>' : ''}</w:settings>`)] : []),
      ...(ctx.comments.size ? [this.part('word/comments.xml', `<w:comments ${ns}>` +
        [...ctx.comments.values()].map(c => `<w:comment w:id="${c.id}" w:author="${this.x(c.by || 'Author')}" w:initials="${this.x((c.by || 'Author').split(/\s+/).map(w => w[0]).join('').slice(0, 3).toUpperCase())}"${/^\d{4}-\d\d-\d\dT[\d:]{8}Z?$/.test(c.at) ? ` w:date="${c.at}"` : ''}>` +
          `${c.note.split('\n').map(t => `<w:p><w:r><w:t xml:space="preserve">${this.x(t)}</w:t></w:r></w:p>`).join('')}</w:comment>`).join('') + '</w:comments>')] : []),

      this.part('word/document.xml',
        `<w:document ${ns} ${drawNs}>` +
        `<w:body>${coverXml}${parts.map((s, i) => i === parts.length - 1 ? s.xml + sect(s, i) : this._endSection(s.xml, sect(s, i), begins(i + 1))).join('')}</w:body></w:document>`)
    ]);
  },
  /** Word marks the end of a section on its last paragraph. `thin` keeps one made only for that from running onto a page of its own. */
  _endSection(xml, sect, thin = false) {
    const line = `<w:p><w:pPr>${thin ? '<w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>' : ''}${sect}</w:pPr></w:p>`;
    if (xml.endsWith('<w:p/>')) return xml.slice(0, -6) + line;
    const at = xml.endsWith('</w:p>') ? xml.lastIndexOf('<w:p>') + 5 : -1;
    if (at < 5) return xml + line;
    const tail = xml.slice(at), end = tail.startsWith('<w:pPr>') ? tail.indexOf('</w:pPr>') : -1;
    return xml.slice(0, at) + (end < 0 ? `<w:pPr>${sect}</w:pPr>${tail}` : tail.slice(0, end) + sect + tail.slice(end));
  },

  /* Sizes and spacing come from DOC_TYPE, the table the editor and the PDF
     read, so the same document looks the same in all three. */
  _docxStyles(page) {
    const face = k => { const f = DocHtml.FONTS[k].word; return `<w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:cs="${f}"/>`; };
    const type = DocHtml.type(page);
    const style = (id, name, key, extra = '', level = 0) => {
      const t = type[key];
      return `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/>` +
        `<w:pPr>${level || key === 'title' ? '<w:keepNext/>' : ''}${extra}<w:spacing w:before="${t.before * 20}" w:after="${t.after * 20}" w:line="${Math.round(t.lh * 220)}" w:lineRule="auto"/>` +
        `${key === 'blockquote' ? '<w:ind w:left="280"/>' : ''}${t.align && t.align !== 'left' ? `<w:jc w:val="${t.align === 'justify' ? 'both' : t.align}"/>` : ''}${level ? `<w:outlineLvl w:val="${level - 1}"/>` : ''}</w:pPr>` +
        `<w:rPr>${t.font ? face(t.font) : ''}${t.bold ? '<w:b/><w:bCs/>' : ''}${t.italic ? '<w:i/><w:iCs/>' : ''}${t.color ? `<w:color w:val="${t.color.slice(1)}"/>` : ''}<w:sz w:val="${t.size * 2}"/><w:szCs w:val="${t.size * 2}"/></w:rPr></w:style>`;
    };
    const p = type.p;
    return `<w:styles xmlns:w="${this.W_NS}">` +
      `<w:docDefaults><w:rPrDefault><w:rPr>${face(page.font)}<w:sz w:val="${p.size * 2}"/><w:szCs w:val="${p.size * 2}"/></w:rPr></w:rPrDefault></w:docDefaults>` +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/>' +
      `<w:pPr><w:spacing${p.before ? ` w:before="${p.before * 20}"` : ''} w:after="${p.after * 20}" w:line="${Math.round(p.lh * 220)}" w:lineRule="auto"/></w:pPr>${p.color ? `<w:rPr><w:color w:val="${p.color.slice(1)}"/></w:rPr>` : ''}</w:style>` +
      style('Title', 'Title', 'title') + style('Subtitle', 'Subtitle', 'subtitle') +
      style('Heading1', 'heading 1', 'h1', '', 1) + style('Heading2', 'heading 2', 'h2', '', 2) + style('Heading3', 'heading 3', 'h3', '', 3) +
      style('Quote', 'Quote', 'blockquote', '<w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="0B6157"/></w:pBdr>') +
      style('Code', 'HTML Preformatted', 'pre', '<w:shd w:val="clear" w:color="auto" w:fill="EEF3F2"/>') +
      style('ListItem', 'List Paragraph', 'li') + style('Caption', 'caption', 'caption') +
      style('Bibliography', 'Bibliography', 'li').replace('</w:pPr>', `<w:ind w:left="${DocCite.HANG * 20}" w:hanging="${DocCite.HANG * 20}"/></w:pPr>`) +
      '<w:style w:type="paragraph" w:styleId="FootnoteText"><w:name w:val="footnote text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="0" w:after="20" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="17"/><w:szCs w:val="17"/></w:rPr></w:style>' +
      '<w:style w:type="character" w:styleId="FootnoteReference"><w:name w:val="footnote reference"/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style>' +
      DocCover.wordStyles() + '</w:styles>';
  },

  /* Bullets are shared. Every numbered list gets an instance of its own, told
     to start again: sharing one made the second list carry on from the first. */
  _docxNumbering(nums) {
    const lvl = (i, fmt, text, start = 1) =>
      `<w:lvl w:ilvl="${i}"><w:start w:val="${start}"/><w:numFmt w:val="${fmt}"/>` +
      `<w:lvlText w:val="${text}"/><w:lvlJc w:val="left"/>` +
      `<w:pPr><w:ind w:left="${400 * (i + 1)}" w:hanging="320"/></w:pPr></w:lvl>`;
    const usual = i => ['decimal', 'lowerLetter', 'lowerRoman'][i % 3];
    let bullets = '', numbers = '';
    for (let i = 0; i < 9; i++) {
      bullets += lvl(i, 'bullet', ['•', '○', '▪'][i % 3]);
      numbers += lvl(i, usual(i), `%${i + 1}.`);
    }
    return `<w:numbering xmlns:w="${this.W_NS}">` +
      `<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>${bullets}</w:abstractNum>` +
      `<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>${numbers}</w:abstractNum>` +
      '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>' +
      nums.map(n => `<w:num w:numId="${n.id}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="${n.level}"><w:startOverride w:val="${n.start}"/>${n.as === usual(n.level) ? '' : lvl(n.level, n.as, `%${n.level + 1}.`, n.start)}</w:lvlOverride></w:num>`).join('') +
      '</w:numbering>';
  },

  _run(inner, f) {
    /* The order of these is fixed by the schema, and Word treats a file that
       breaks it as damaged. */
    const face = f.font ? DocHtml.FONTS[f.font].word : '';
    // Arial and Times have no Indian letters, so those get Windows' own font for them.
    const cs = /[\u0900-\u0D7F]/.test(inner) ? 'Nirmala UI' : face;
    const rPr = (cs ? `<w:rFonts${face ? ` w:ascii="${face}" w:hAnsi="${face}"` : ''} w:cs="${cs}"/>` : '') +
      (f.b ? '<w:b/><w:bCs/>' : '') + (f.i ? '<w:i/><w:iCs/>' : '') + (f.s ? '<w:strike/>' : '') +
      (f.color ? `<w:color w:val="${f.color.slice(1).toUpperCase()}"/>` : '') +
      (f.down ? `<w:position w:val="-${f.down}"/>` : '') + (f.size || f.big ? `<w:sz w:val="${Math.round((f.big || f.size) * 2)}"/><w:szCs w:val="${Math.round((f.big || f.size) * 2)}"/>` : '') +
      (f.u ? '<w:u w:val="single"/>' : '') +
      (f.bg ? `<w:shd w:val="clear" w:color="auto" w:fill="${f.bg.slice(1).toUpperCase()}"/>` : '') +
      (f.va ? `<w:vertAlign w:val="${f.va}"/>` : '');
    return `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ''}${inner}</w:r>`;
  },

  /** Inline formatting carried down the tree. Nested lists are written by the caller. */
  _runs(node, ctx, fmt = {}) {
    if (node.nodeType === 3) {
      return node.nodeValue ? this._run(`<w:t xml:space="preserve">${this.x(node.nodeValue)}</w:t>`, fmt) : '';
    }
    if (node.nodeType !== 1) return '';
    const tag = node.tagName.toLowerCase();
    if (tag === 'br') { let n = node; while (n.parentElement?.matches('.ti,.td') && !n.nextSibling) n = n.parentElement; return !n.nextSibling && !fmt.keepBr ? '' : '<w:r><w:br/></w:r>'; }
    if (node.matches('.ti,.td')) return DocTrack.wrapRuns(node, ctx, [...node.childNodes].map(c => this._runs(c, ctx, fmt)).join(''));
    if (node.classList.contains('tb')) return this._run('<w:tab/>', fmt);
    if (node.classList.contains('eq')) return DocMath.word(node.getAttribute('data-m'), fmt);
    if (tag === 'img') return this._picture(node, ctx);
    if (node.classList.contains('shp')) return this._shape(node, ctx);
    if (/^(ul|ol|table)$/.test(tag)) return '';

    if (node.classList.contains('xr')) return this._ref(node, ctx, fmt);
    if (node.classList.contains('fn')) {
      ctx.notes.push(node.getAttribute('data-note') || '');
      return `<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:${ctx.page.notesAt === 'end' ? 'endnote' : 'footnote'}Reference w:id="${ctx.notes.length}"/></w:r>`;
    }

    const f = { ...fmt }, s = node.style || {};
    if (tag === 'b') f.b = true;
    if (tag === 'i') f.i = true;
    if (tag === 'u') f.u = true;
    if (tag === 's') f.s = true;
    if (tag === 'sup') f.va = 'superscript';
    if (tag === 'sub') f.va = 'subscript';
    if (tag === 'span' || tag === 'a') {
      f.color = DocHtml.hex(s.color) || f.color;
      f.bg = DocHtml.hex(s.backgroundColor) || f.bg;
      f.size = DocHtml.pt(s.fontSize) || f.size;
      f.font = DocHtml.fontKey(s.fontFamily) || f.font;
    }
    const cm = node.classList.contains('cm') && ctx.comments.get(node.getAttribute('data-c'));
    const href = tag === 'a' && node.getAttribute('href');
    if (href) { f.u = true; f.color = f.color || '#0b6157'; }

    let out = '';
    for (const child of node.childNodes) out += this._runs(child, ctx, f);
    // One comment can lie over several pieces of text: it opens once and closes once.
    if (cm) return (cm.first === node ? `<w:commentRangeStart w:id="${cm.id}"/>` : '') + out +
      (cm.last === node ? `<w:commentRangeEnd w:id="${cm.id}"/><w:r><w:commentReference w:id="${cm.id}"/></w:r>` : '');
    if (!href || !out) return out;
    let link = ctx.rels.find(r => r.type === 'hyperlink' && r.target === href);
    if (!link) ctx.rels.push(link = { id: `rId${ctx.rels.length + 10}`, type: 'hyperlink', target: href, external: true });
    return `<w:hyperlink r:id="${link.id}">${out}</w:hyperlink>`;
  },

  /** Word's own caption numbers and cross-references, so they go on correcting themselves there. */
  _ref(node, ctx, fmt) {
    const t = s => this._run(`<w:t xml:space="preserve">${this.x(s)}</w:t>`, fmt), g = k => node.getAttribute(`data-${k}`);
    const field = (code, said) => `${this._run('<w:fldChar w:fldCharType="begin"/>', fmt)}${this._run(`<w:instrText xml:space="preserve"> ${this.x(code)} </w:instrText>`, fmt)}` +
      `${this._run('<w:fldChar w:fldCharType="separate"/>', fmt)}${t(said)}${this._run('<w:fldChar w:fldCharType="end"/>', fmt)}`;
    if (g('k') === 'n') return this._mark(g('id'), ctx, t(`${g('l')} `) + field(`SEQ ${g('l').replace(/[^\p{L}\p{M}\p{N}]+/gu, '_')} \\* ARABIC`, node.textContent.slice(g('l').length + 1)));
    if (g('k') === 's') {
      const c = ctx.cites && DocCite.wordField(node, ctx.cites.st); if (!c?.code || !c.said) return t(node.textContent);
      return (c.before ? t(c.before) : '') + `<w:sdt><w:sdtPr><w:id w:val="${7100 + (ctx.said = (ctx.said || 0) + 1)}"/><w:citation/></w:sdtPr><w:sdtContent>${field(c.code, c.said)}</w:sdtContent></w:sdt>`;
    }
    if (node.hasAttribute('data-lost')) return t(node.textContent);
    return g('as') === 'page' ? field(`PAGEREF ${g('to')} \\h`, String(ctx.pages?.get(g('to')) || node.textContent)) : field(`REF ${g('to')} \\h`, node.textContent);
  },
  _mark(id, ctx, xml) {
    if (!id) return xml;
    const n = 1000 + (ctx.marks = (ctx.marks || 0) + 1);
    return `<w:bookmarkStart w:id="${n}" w:name="${this.x(id)}"/>${xml}<w:bookmarkEnd w:id="${n}"/>`;
  },

  /** Nothing is taller than the page it is on. */
  _tall(h, ctx) { return Math.min(1, (ctx.now || ctx.page).th * .92 / h); },

  _picture(node, ctx) {
    const im = ctx.images?.get(node.getAttribute('src'));
    if (!im) return '';
    const wPt = Math.min(im.w * .75, ctx.wide * (parseFloat(node.style.width) || 100) / 100);
    const full = ctx.wide * (parseFloat(node.style.width) || 100) / 100;
    const w = im.w * .75 < full ? full : wPt, h = w * im.h / im.w, k = this._tall(h, ctx);
    return this._drawing(im, w * k, h * k, ctx, node.getAttribute('alt') || '');
  },

  /** A shape, with its words at the size they come out on the page. */
  _shape(node, ctx) {
    const s = DocShape.read(node), fit = this._tall(ctx.wide * s.w * s.h / 1e4, ctx), w = ctx.wide * s.w / 100 * fit, h = w * s.h / 100, k = fit * ctx.wide * (ctx.grow || 1) / DocShape.BASE;
    if (s.k === 'chart') return DocShape.wordChart(s, ctx, w, h);
    if (s.k === 'qr') return DocShape.wordCode(s, ctx, w, h);
    const f = DocShape.fit(s, w, h, k, (t, size) => DocPdf.measureOther({ font: ctx.page.font, size, b: s.b }, t));
    const say = t => '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/></w:pPr>' +
      `${t ? this._run(`<w:t xml:space="preserve">${this.x(t)}</w:t>`, { b: s.b, size: f.size, color: s.ink || DocShape.on(s.fill) }) : ''}</w:p>`;
    return DocShape.word(s, ctx, w, h, f ? s.text.split('\n').map(say).join('') : '');
  },

  /**
   * A text box. One with square corners, standing in the line, goes in as a
   * table of one cell: every program that opens Word files shows that, and it
   * can run over a page. Rounded or loose, it is a text box of Word's own, and
   * those cannot hold footnotes or comments, so they are said in brackets.
   */
  _box(node, ctx) {
    const s = DocShape.read(node), wide = ctx.wide, w = wide * s.w / 100, was = ctx.loose, cell = node.querySelector('td');
    const own = s.free || (s.round && !node.querySelector('.fn,.cm'));
    let td = cell;
    if (s.free && node.querySelector('.fn,.cm')) {
      td = cell.cloneNode(true);
      td.querySelectorAll('.fn').forEach(n => n.replaceWith(` (${n.getAttribute('data-note')})`)); td.querySelectorAll('.cm').forEach(n => n.replaceWith(...n.childNodes));
    }
    ctx.loose = ''; ctx.wide = w - 16;
    const fmt = DocShape.on(s.fill) === '#111111' ? {} : { color: '#ffffff' };
    const inside = ([...td.children].some(k => k.matches('p,h1,h2,h3,ul,ol,blockquote,pre')) ? this._blocks(td, ctx, 0, { align: td.style.textAlign, fmt }) : this._para(td, ctx, { fmt })) || '<w:p/>';
    ctx.loose = was; ctx.wide = wide;
    const jc = s.at === 'left' ? '' : `<w:jc w:val="${s.at}"/>`;
    if (own) {
      const h = ctx.boxes?.get([...node.ownerDocument.querySelectorAll('table.bx')].indexOf(node)) || 60, xml = DocShape.word(s, ctx, w, h, inside);
      if (s.free) { ctx.loose = (ctx.loose || '') + xml; return ''; }
      return `<w:p><w:pPr><w:spacing w:before="80" w:after="240"/>${jc}</w:pPr>${xml}</w:p>`;
    }
    const tw = Math.round(w * 20), edge = n => `<w:${n} ${s.line ? `w:val="${s.dash ? 'dashed' : 'single'}" w:sz="${Math.max(2, Math.round(s.lw * 8))}" w:space="0" w:color="${s.line.slice(1).toUpperCase()}"` : 'w:val="nil"'}/>`;
    return `<w:tbl><w:tblPr><w:tblW w:w="${tw}" w:type="dxa"/>${jc}<w:tblBorders>${['top', 'left', 'bottom', 'right'].map(edge).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/>` +
      '<w:tblCellMar><w:top w:w="140" w:type="dxa"/><w:left w:w="160" w:type="dxa"/><w:bottom w:w="20" w:type="dxa"/><w:right w:w="160" w:type="dxa"/></w:tblCellMar><w:tblCaption w:val="Text box"/></w:tblPr>' +
      `<w:tblGrid><w:gridCol w:w="${tw}"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="${tw}" w:type="dxa"/>${s.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${s.fill.slice(1).toUpperCase()}"/>` : ''}</w:tcPr>${inside}</w:tc></w:tr></w:tbl><w:p/>`;
  },

  /** What was laid loose hangs on the next paragraph. This is one for it, if there is none. */
  _peg(ctx) {
    const xml = ctx.loose;
    ctx.loose = '';
    return xml ? `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr>${xml}</w:p>` : '';
  },

  /** A picture in the line, or, with `behind`, one laid over the page under the text. */
  _drawing(im, w, h, ctx, alt = '', behind = false) {
    let rel = ctx.rels.find(r => r.src === im);
    if (!rel) {
      const id = ctx.media.length + 1;
      ctx.rels.push(rel = { id: `rId${ctx.rels.length + 10}`, type: 'image', target: `media/image${id}.${im.ext}`, src: im });
      ctx.media.push({ name: `word/media/image${id}.${im.ext}`, blob: im.blob });
    }
    const cx = Math.round(w * 12700), cy = Math.round(h * 12700), n = ctx.pic = (ctx.pic || 0) + 1;
    const pos = axis => `<wp:position${axis} relativeFrom="page"><wp:posOffset>0</wp:posOffset></wp:position${axis}>`;
    return (behind
      ? '<w:r><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="1" behindDoc="1" locked="1" layoutInCell="1" allowOverlap="1">' +
        `<wp:simplePos x="0" y="0"/>${pos('H')}${pos('V')}<wp:extent cx="${cx}" cy="${cy}"/><wp:wrapNone/>`
      : `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/>`) +
      `<wp:docPr id="${n}" name="Picture ${n}" descr="${this.x(alt)}"/>` +
      '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic>' +
      `<pic:nvPicPr><pic:cNvPr id="${n}" name="Picture ${n}"/><pic:cNvPicPr/></pic:nvPicPr>` +
      `<pic:blipFill><a:blip r:embed="${rel.id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
      `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>` +
      `</pic:pic></a:graphicData></a:graphic></wp:${behind ? 'anchor' : 'inline'}></w:drawing></w:r>`;
  },

  /** A stored picture, read and measured. Null when it cannot be. */
  async _image(src) {
    const job = { images: new Map() };
    await DocPdf.loadImage(job, src);                    // the same reading, and the same PNG fallback
    const im = job.images.get(src);
    if (!im || im.bad) return null;
    const png = /^data:image\/png/i.test(im.data);
    const bytes = Uint8Array.from(atob(im.data.split(',')[1]), c => c.charCodeAt(0));
    return { w: im.w, h: im.h, ext: png ? 'png' : 'jpeg', blob: new Blob([bytes], { type: png ? 'image/png' : 'image/jpeg' }) };
  },

  async _behind(url, ctx, said) {
    const im = await this._image(url);
    return im ? this._drawing(im, ctx.page.w, ctx.page.h, ctx, said, true) : '';
  },

  async _letterhead(l, ctx) {
    const colour = DocHtml.hex(l.colour) || '#0b6157', mid = l.align === 'center';
    const im = l.logo ? await this._image(l.logo) : null;
    const k = im ? Math.min(130 / im.w, 50 / im.h) : 0;
    const p = inner => `<w:p><w:pPr><w:spacing w:before="0" w:after="20" w:line="252" w:lineRule="auto"/>${mid ? '<w:jc w:val="center"/>' : ''}</w:pPr>${inner}</w:p>`;
    const t = (s, f) => this._run(`<w:t xml:space="preserve">${this.x(s)}</w:t>`, f);
    const logo = im ? this._drawing(im, im.w * k, im.h * k, ctx, l.name || 'Logo') : '';
    const text = (l.name ? p(t(l.name, { b: true, size: 17, color: colour })) : '') +
      DocHtml.headLines(l).map(s => p(t(s, { size: 9, color: '#44524f' }))).join('');
    const rule = `<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="12" w:space="1" w:color="${colour.slice(1).toUpperCase()}"/></w:pBdr><w:spacing w:before="0" w:after="240" w:line="120" w:lineRule="exact"/></w:pPr></w:p>`;
    if (!logo || mid) return (logo ? p(logo) : '') + text + rule;
    const a = Math.round((im.w * k + 14) * 20), b = Math.round(ctx.wide * 20) - a;
    const cell = (w, inner) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>${inner || '<w:p/>'}</w:tc>`;
    return `<w:tbl><w:tblPr><w:tblW w:w="${a + b}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
      `<w:tblGrid><w:gridCol w:w="${a}"/><w:gridCol w:w="${b}"/></w:tblGrid><w:tr>${cell(a, p(logo))}${cell(b, text)}</w:tr></w:tbl>${rule}`;
  },

  _para(node, ctx, { style = '', numId = 0, level = 0, before = '', fmt = {}, align = '' } = {}) {
    const s = node.style || {};
    const lh = parseFloat(s.lineHeight), ind = DocHtml.pt(s.marginLeft);
    const at = s.textAlign || align, mark = DocTrack.wordMark(node, ctx);
    const pPr = (style ? `<w:pStyle w:val="${style}"/>` : '') +
      (node.nextElementSibling?.matches('p.caption') || (style === 'Caption' && node.nextElementSibling?.tagName === 'TABLE') ? '<w:keepNext/>' : '') +
      (numId ? `<w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="${numId}"/></w:numPr>` : '') +
      DocTab.word(node, ind + (numId || before ? 20 * (level + 1) : style === 'Quote' ? 14 : 0), ctx.wide) +
      (lh || s.marginTop || s.marginBottom
        ? `<w:spacing${s.marginTop ? ` w:before="${Math.round(DocHtml.pt(s.marginTop) * 20)}"` : ''}${s.marginBottom ? ` w:after="${Math.round(DocHtml.pt(s.marginBottom) * 20)}"` : ''}` +
          `${lh ? ` w:line="${Math.round(lh * 220)}" w:lineRule="auto"` : ''}/>` : '') +
      (ind || (before && level >= 0) ? `<w:ind w:left="${Math.round(ind * 20) + (before ? 400 * (level + 1) : 0)}"${before ? ' w:hanging="320"' : ''}/>` : '') +
      (at && at !== 'left' ? `<w:jc w:val="${at === 'justify' ? 'both' : at}"/>` : '') + (node.querySelector('.shp') ? '<w:textAlignment w:val="center"/>' : '') +
      (mark || (numId && fmt.color) ? `<w:rPr>${mark}${numId && fmt.color ? `<w:color w:val="${fmt.color.slice(1).toUpperCase()}"/>` : ''}</w:rPr>` : '');      // its number or dot, in the colour of the words
    /* An empty paragraph is still a paragraph: it is the blank line someone
       put there, and dropping it closes up spacing they chose. */
    let runs = ctx.loose || '', letter = '';
    const spot = node.getAttribute?.('data-bk');
    ctx.loose = '';
    const cut = !numId && !ctx.page.lines && node.matches?.('p.drop') && DocHtml.initial(node);      // Word prints line numbers on top of the letter
    let under = 0;
    if (cut) { [letter, under] = this._dropped(node, cut, ctx, fmt, lh); node = cut.rest; }
    for (const c of node.childNodes) runs += this._runs(c, ctx, fmt);
    if (/^H[1-3]$/.test(node.tagName)) runs = this._mark(node.getAttribute('data-id'), ctx, runs);
    if (spot) runs = this._mark(DocSpot.toWord(spot), ctx, runs);
    // By itself on its line, an equation is set the larger way.
    const eq = node.querySelector('.eq');
    if (eq && DocMath.alone(eq)) runs = runs.replace(/<m:oMath>[^]*<\/m:oMath>/, m => `<m:oMathPara><m:oMathParaPr><m:jc m:val="${{ center: 'center', right: 'right' }[at] || 'left'}"/></m:oMathParaPr>${m}</m:oMathPara>`);
    return `${letter}<w:p>${pPr || under ? `<w:pPr>${letter ? this._under(pPr.replace(/ w:before="\d+"/, ''), under) : pPr}</w:pPr>` : ''}${before}${runs}</w:p>`;
  },

  _under(pPr, pt) {
    if (!pt) return pPr;
    const v = `w:after="${Math.round(pt * 20)}"`;
    if (/<w:spacing/.test(pPr)) return / w:after="/.test(pPr) ? pPr.replace(/w:after="\d+"/, v) : pPr.replace('<w:spacing', `<w:spacing ${v}`);
    const at = pPr.search(/<w:(ind|jc|textAlignment|rPr)\b/);
    return at < 0 ? `${pPr}<w:spacing ${v}/>` : `${pPr.slice(0, at)}<w:spacing ${v}/>${pPr.slice(at)}`;
  },

  /** A tall first letter is a small frame of its own in Word, standing on the third line. */
  _dropped(node, cut, ctx, fmt, lh) {
    const t = DocHtml.type(ctx.page).p, size = t.size, h = (lh || t.lh) * 220 / 240 * 1.15 * size, big = (2 * h + size * .72) / cut.cap;
    const only = node.cloneNode(true), w = document.createTreeWalker(only, NodeFilter.SHOW_TEXT), all = [];
    for (let n = w.nextNode(); n; n = w.nextNode()) all.push(n);
    const at = all.findIndex(n => n.data.trim()); all.forEach((n, i) => { n.data = i === at ? cut.text : ''; });
    only.querySelectorAll('br,img,.fn,.xr,.eq,.shp,.tb').forEach(n => n.remove());
    const before = node.style.marginTop ? ` w:before="${Math.round(DocHtml.pt(node.style.marginTop) * 20)}"` : '';
    // One or two lines are not enough to pass the letter, so the next paragraph waits under it.
    const wide = t => DocPdf.measureOther({ font: t.font || ctx.page.font, size: big }, cut.text), run = DocPdf.measureOther({ font: ctx.page.font, size }, cut.rest.textContent), n = Math.ceil(run / Math.max(40, ctx.wide - wide(t)));
    return [`<w:p><w:pPr><w:keepNext/><w:framePr w:dropCap="drop" w:lines="3" w:wrap="around" w:vAnchor="text" w:hAnchor="text"/><w:spacing${before} w:after="0" w:line="${Math.round(h * 58.5)}" w:lineRule="exact"/>` +
      `<w:textAlignment w:val="baseline"/></w:pPr>${[...only.childNodes].map(c => this._runs(c, ctx, { ...fmt, big, down: Math.max(0, Math.round((h * .6 - size * .21) * 2)) })).join('')}</w:p>`, n < 3 && !cut.rest.querySelector('br') ? (3 - Math.max(1, n)) * h + (node.style.marginBottom ? DocHtml.pt(node.style.marginBottom) : t.after) : 0];
  },

  _table(node, ctx) {
    const g = DocHtml.grid(node);
    if (!g.rows) return '';
    const wide = Math.round(ctx.wide * 20), w = DocHtml.widths(node, g.cols).map(x => Math.floor(x * wide)), full = ctx.wide;
    const sc = node.hasAttribute('data-sc') && (node.classList.contains('plain') ? [0, 0] : [30, 60]), line = sc ? '5F6B69' : 'A9B9B6';
    const design = DocDesign.of(node), border = design || node.classList.contains('plain') ? s => `<w:${s} w:val="nil"/>` : s => `<w:${s} w:val="single" w:sz="4" w:space="0" w:color="${line}"/>`;

    let out = `<w:tbl><w:tblPr><w:tblW w:w="${wide}" w:type="dxa"/>` +
      `<w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(border).join('')}</w:tblBorders>` +
      `<w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="${sc ? sc[0] : 70}" w:type="dxa"/><w:left w:w="${sc ? sc[1] : 120}" w:type="dxa"/><w:bottom w:w="${sc ? 0 : 30}" w:type="dxa"/><w:right w:w="${sc ? sc[1] : 120}" w:type="dxa"/></w:tblCellMar>` + (design ? `<w:tblCaption w:val="${DocDesign.said(design)}"/>` : '') + '</w:tblPr>' +
      `<w:tblGrid>${w.map(x => `<w:gridCol w:w="${x}"/>`).join('')}</w:tblGrid>`;

    g.trs.forEach((tr, r) => {
      const head = tr.children.length && [...tr.children].every(c => c.tagName === 'TH');
      const how = (sc && +tr.dataset.h ? `<w:trHeight w:val="${Math.round(tr.dataset.h * 20)}" w:hRule="atLeast"/>` : '') + (head ? '<w:tblHeader/>' : node.classList.contains('plain') ? '<w:cantSplit/>' : '') + DocTrack.wordMark(g.trs[r], ctx);
      out += `<w:tr>${how && `<w:trPr>${how}</w:trPr>`}`;
      for (let c = 0; c < g.cols;) {
        const td = g.at[r][c], at = td && g.pos.get(td), span = at ? at.cs : 1;
        const th = td?.tagName === 'TH', look = td && DocDesign.look(node, g, td), fill = td && (look ? look.fill : DocHtml.hex(td.style.backgroundColor) || (th ? '#e3efec' : ''));
        /* Word writes a cell merged downwards as one cell per row, the later
           ones empty and marked as carrying on. */
        const own = at && at.r === r;
        let inner = '<w:p/>';
        if (own) {
          const hasBlocks = [...td.children].some(k => k.matches('p,h1,h2,h3,ul,ol,blockquote,pre'));
          const fmt = { b: look ? look.bold : th || td.hasAttribute('data-sum'), size: 10, ...(look?.ink ? { color: look.ink } : {}) };
          /* A cell must contain a paragraph. An empty one is the thing Word
             rejects outright rather than tolerating. */
          ctx.wide = Math.max(12, w.slice(c, c + span).reduce((a, b) => a + b, 0) / 20 - 12);      // what is in a cell fits the cell
          inner = (hasBlocks ? this._blocks(td, ctx, 0, { align: td.style.textAlign, fmt })
                             : this._para(td, ctx, { style: 'ListItem', fmt })) || '<w:p/>';
          if (td.hasAttribute('data-sum') && (at.c || !DocSums.of(td))) inner = inner.replace(/(<w:p>(?:<w:pPr>.*?<\/w:pPr>)?)(.*?)(?=<\/w:p>)/s, (m, a, b) => b ? `${a}<w:fldSimple w:instr="${DocSums.toWord(DocSums.of(td))}">${b}</w:fldSimple>` : m);
          ctx.wide = full;
          // Or Word leaves the headings alone at the foot of a page.
          if (head) inner = inner.replace(/<w:pPr>(<w:pStyle[^>]*>)?/g, '$&<w:keepNext/>');
        }
        out += `<w:tc><w:tcPr><w:tcW w:w="${w.slice(c, c + span).reduce((a, b) => a + b, 0)}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}` +
          `${at?.rs > 1 ? (own ? '<w:vMerge w:val="restart"/>' : '<w:vMerge/>') : ''}` +
          (look ? `<w:tcBorders>${[['t', 'top'], ['l', 'left'], ['b', 'bottom'], ['r', 'right']].map(([k, n]) => look.edge[k] ? `<w:${n} w:val="single" w:sz="${Math.round(look.edge[k][0] * 8)}" w:space="0" w:color="${look.edge[k][1].slice(1).toUpperCase()}"/>` : '').join('')}</w:tcBorders>` : '') +
          (!look && td?.hasAttribute('data-nb') ? `<w:tcBorders>${['top', 'left', 'bottom', 'right'].map(n => `<w:${n} w:val="nil"/>`).join('')}</w:tcBorders>` : '') +
          `${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill.slice(1).toUpperCase()}"/>` : ''}</w:tcPr>${inner}</w:tc>`;
        c += span;
      }
      out += '</w:tr>';
    });
    return out + '</w:tbl>';
  },

  /** A real Word contents field, already filled in. Word can refresh it. */
  _toc(node, ctx) {
    const label = node.matches('.figs') && node.getAttribute('data-l'), all = label && DocFigs.all(node.ownerDocument.body), right = Math.round(ctx.wide * 20);
    const heads = DocFigs.rows(node.ownerDocument.body, node).map((h, i) => ({ ...h, page: (label ? ctx.figs?.[all.indexOf(h.el)] : ctx.toc[i]) || 1 }));
    const fld = t => `<w:r><w:fldChar w:fldCharType="${t}"/></w:r>`;
    if (!heads.length) return '';
    return heads.map((h, i) => {
      const lv = h.lv;
      return `<w:p><w:pPr><w:tabs><w:tab w:val="right" w:leader="dot" w:pos="${right}"/></w:tabs><w:spacing w:before="0" w:after="60"/><w:ind w:left="${320 * (lv - 1)}"/></w:pPr>` +
        (i ? '' : `${fld('begin')}<w:r><w:instrText xml:space="preserve"> ${label ? `TOC \\h \\z \\c "${this.x(label.replace(/[^\p{L}\p{M}\p{N}]+/gu, '_'))}"` : 'TOC \\o "1-3" \\h \\z \\u'} </w:instrText></w:r>${fld('separate')}`) +
        this._run(`<w:t xml:space="preserve">${this.x(h.text)}</w:t>`, { b: lv === 1 && !label }) +
        `<w:r><w:tab/></w:r><w:r><w:t>${h.page}</w:t></w:r>${i === heads.length - 1 ? fld('end') : ''}</w:p>`;
    }).join('') + '<w:p/>';
  },

  /** Word's own list of sources, already filled in. Word can refresh it, or change its style. */
  _refs(node, ctx) {
    const all = [...node.querySelectorAll(':scope > li[data-to]')], fld = t => `<w:r><w:fldChar w:fldCharType="${t}"/></w:r>`, h = DocCite.HANG * 20;
    if (!all.length) return '';
    return `<w:sdt><w:sdtPr><w:id w:val="7099"/><w:bibliography/></w:sdtPr><w:sdtContent>${all.map((li, i) => {
      const p = this._para(li, ctx, { style: 'Bibliography' }), at = p.indexOf('</w:pPr>') + 8;
      return p.slice(0, at) + (i ? '' : `${fld('begin')}<w:r><w:instrText xml:space="preserve"> BIBLIOGRAPHY </w:instrText></w:r>${fld('separate')}`) + p.slice(at, -6) + (i === all.length - 1 ? fld('end') : '') + '</w:p>';
    }).join('')}</w:sdtContent></w:sdt><w:p/>`;
  },

  _blocks(parent, ctx, depth = 0, opts = {}) {
    let out = '';
    const list = (node, level) => {
      const todo = node.classList.contains('todo'), ordered = node.tagName === 'OL', lv = Math.min(8, level);
      let numId = 1;
      if (ordered) {
        numId = ctx.nums.length + 2;
        ctx.nums.push({ id: numId, level: lv, start: parseInt(node.getAttribute('start'), 10) || 1, as: DocHtml.NUMBERS[DocHtml.numbers(node)][2] });
      }
      for (const li of node.children) {
        if (li.tagName !== 'LI') { if (/^(UL|OL)$/.test(li.tagName)) list(li, level + 1); continue; }
        const box = li.hasAttribute('data-done') ? '☑' : '☐';
        out += todo
          ? this._para(li, ctx, { ...opts, style: 'ListItem', level: lv,
              before: `<w:r><w:rPr><w:rFonts w:ascii="Segoe UI Symbol" w:hAnsi="Segoe UI Symbol" w:eastAsia="Segoe UI Symbol"/></w:rPr><w:t>${box}</w:t></w:r><w:r><w:tab/></w:r>` })
          : this._para(li, ctx, { ...opts, style: 'ListItem', numId, level: lv });
        for (const sub of li.children) if (/^(UL|OL)$/.test(sub.tagName)) list(sub, level + 1);
      }
    };

    for (const node of opts.kids || parent.children) {
      const tag = node.tagName.toLowerCase();
      if (node.matches('p.free')) { ctx.loose = (ctx.loose || '') + this._shape(node.querySelector('.shp'), ctx); continue; }
      if (node.matches('table.bx')) { if (!node.matches('.free')) out += this._peg(ctx); out += this._box(node, ctx); continue; }
      if (node.matches('.toc,pre,table,hr')) out += this._peg(ctx);
      if (node.classList.contains('refs')) out += this._refs(node, ctx);
      else if (node.classList.contains('toc')) out += this._toc(node, ctx);
      else if (tag === 'ul' || tag === 'ol') list(node, depth);
      else if (/^h[1-3]$/.test(tag)) out += this._para(node, ctx, { ...opts, style: node.classList.contains('title') ? 'Title' : `Heading${tag[1]}` });
      else if (tag === 'p') out += this._para(node, ctx, { ...opts, style: node.classList.contains('subtitle') ? 'Subtitle' : node.classList.contains('caption') ? 'Caption' : '' });
      else if (tag === 'blockquote') out += this._para(node, ctx, { ...opts, style: 'Quote' });
      else if (tag === 'pre') {
        const code = (node.textContent || '').split('\n');
        for (const [i, line] of code.entries()) {
          out += `<w:p><w:pPr><w:pStyle w:val="Code"/><w:spacing w:before="${i ? 0 : 120}" w:after="${i === code.length - 1 ? 200 : 0}"/></w:pPr><w:r><w:t xml:space="preserve">${this.x(line)}</w:t></w:r></w:p>`;
        }
      }
      // Word will not open a file whose body ends on a table, so a paragraph follows one.
      else if (tag === 'table') out += this._table(node, ctx) + '<w:p/>';
      else if (node.matches('hr.cb')) { ctx.loose = '<w:r><w:br w:type="column"/></w:r>'; if (node.nextElementSibling?.matches('ul,ol,p.drop')) out += this._peg(ctx); }
      else if (tag === 'hr') {
        const mark = DocTrack.wordMark(node, ctx), rPr = mark && `<w:rPr>${mark}</w:rPr>`;
        out += node.classList.contains('pb')
          ? `<w:p>${rPr && `<w:pPr>${rPr}</w:pPr>`}<w:r><w:br w:type="page"/></w:r></w:p>`
          : `<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="B9C7C4"/></w:pBdr>${rPr}</w:pPr></w:p>`;
      }
    }
    return out + this._peg(ctx);
  },

  async _docxBody(html, ctx) {
    const doc = document.implementation.createHTMLDocument('');
    doc.body.innerHTML = DocHtml.clean(html);
    ctx.cites = DocCite.forWord(doc.body, ctx.page);

    ctx.images = new Map();
    for (const el of doc.querySelectorAll('img')) {
      const src = el.getAttribute('src');
      if (ctx.images.has(src)) continue;
      const im = await this._image(src);
      if (im) ctx.images.set(src, im);
    }
    if (ctx.withComments) for (const n of doc.querySelectorAll('span.cm')) {
      const key = n.getAttribute('data-c'), have = ctx.comments.get(key);
      if (have) { have.last = n; continue; }
      ctx.comments.set(key, { id: ctx.comments.size, first: n, last: n, note: n.getAttribute('data-note') || '', by: n.getAttribute('data-by') || '', at: n.getAttribute('data-at') || '' });
    }

    const parts = DocHtml.sections(doc.body).map(s => {
      ctx.now = s.turn ? ctx.other : ctx.page;
      const full = ctx.now.tw;
      ctx.wide = DocHtml.colWidth(full, s.cols);     // tables and pictures fit their column
      ctx.grow = ctx.page.tw / ctx.wide;                                     // but the words in shapes stay the size they were
      return { cols: s.cols, turn: s.turn, xml: this._blocks(doc.body, ctx, 0, { kids: s.kids }) || '<w:p/>' };
    });
    ctx.wide = ctx.page.tw; ctx.grow = 1; ctx.now = null;
    // Word levels two columns only when something follows them.
    if (parts[parts.length - 1].cols > 1) parts.push({ cols: 1, turn: parts[parts.length - 1].turn, xml: '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr></w:p>' });
    return parts;
  },

  /* ====================================================================
     XLSX
     ==================================================================== */

  S_NS: 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
  R_NS: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',

  /* Newer Excel functions are stored under a longer name, and without it Excel
     shows #NAME? until the cell is typed again. AVG is this app's own word. */
  _forExcel(formula) {
    return SheetExcel.spell(String(formula)).replace(/"(?:[^"]|"")*"|(?<![\w.])([A-Z][A-Z\d.]*)(?=\s*\()/gi, (all, fn) => {
      if (!fn) return all;
      const f = fn.toUpperCase();
      return f === 'AVG' ? 'AVERAGE' : SheetExcel.WS.has(f) ? '_xlfn._xlws.' + f : SheetExcel.LATER.has(f) ? '_xlfn.' + f : f;
    });
  },

  _colName(i) {
    let s = '';
    for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + (i - 1) % 26) + s;
    return s;
  },

  /**
   * An Excel workbook from a Fylunor one: every tab, with formulas, dates,
   * number formats, colours, widths and frozen rows.
   *
   * @param raw   what is stored for the sheet
   * @param opts  { formulas, sheetName } — `formulas` is rec.props.formulas,
   *              where sheets saved by an earlier version kept them
   */
  async xlsx(raw, { formulas = null, sheetName = '' } = {}) {
    const book = SheetExcel.ready(SheetBook.open(String(raw || ''), formulas));
    const was = SheetCalc.book;
    SheetCalc.use(book);
    try {
      const looks = [''], fonts = ['<font><sz val="11"/><name val="Calibri"/></font>'], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'], codes = [], edges = ['<border/>'], dxfs = [], xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
      const add = (list, v) => { const at = list.indexOf(v); return at < 0 ? list.push(v) - 1 : at; };
      const style = (l, dated) => {
        l = { ...l }; if (dated && !l.nf) l.nf = dated;
        const key = JSON.stringify(l);
        if (key === '{}') return 0;
        let at = looks.indexOf(key);
        if (at > 0) return at;
        const rgb = c => `rgb="FF${c.slice(1).toUpperCase()}"`;
        const font = add(fonts, `<font>${l.b ? '<b/>' : ''}${l.i ? '<i/>' : ''}${l.st ? '<strike/>' : ''}${l.u ? '<u/>' : ''}<sz val="${l.fs || 11}"/>${l.c ? `<color ${rgb(l.c)}/>` : ''}<name val="Calibri"/></font>`);
        const fill = l.bg ? add(fills, `<fill><patternFill patternType="solid"><fgColor ${rgb(l.bg)}/><bgColor indexed="64"/></patternFill></fill>`) : 0;
        const dp = n => n ? '.' + '0'.repeat(n) : '';
        const code = !l.nf ? '' : l.nf in SheetExcel.DAYS ? SheetExcel.DAYS[l.nf] : l.nf === 'text' ? '@' : l.nf === 'pct' ? `0${dp(l.dp ?? 0)}%` : `${l.nf === 'num' ? '' : `"${l.nf}"`}#,##0${dp(l.dp ?? 2)}`;
        const num = code ? 164 + add(codes, code) : 0, al = { c: 'center', r: 'right', l: 'left' }[l.al], va = { t: 'top', b: 'bottom' }[l.va] || 'center', line = l.bd ? add(edges, SheetExcel.border(l.bd)) : 0, lay = `${al ? ` horizontal="${al}"` : ''}${l.w || l.va ? ` vertical="${va}"` : ''}${l.w ? ' wrapText="1"' : ''}`;
        xfs.push(`<xf numFmtId="${num}" fontId="${font}" fillId="${fill}" borderId="${line}" xfId="0"${line ? ' applyBorder="1"' : ''}${num ? ' applyNumberFormat="1"' : ''}${font ? ' applyFont="1"' : ''}${fill ? ' applyFill="1"' : ''}${lay ? ` applyAlignment="1"><alignment${lay}/></xf>` : '/>'}`);
        return looks.push(key) - 1;
      };

      const used = new Set(), names = book.sheets.map((s, i) => {
        /* Excel truncates a sheet name over 31 characters and rejects these
           marks outright; two tabs may not share a name. */
        const base = (book.sheets.length === 1 && sheetName && s.name === 'Sheet 1' ? sheetName : s.name).replace(/[\\/?*\[\]:]/g, ' ').trim().slice(0, 31) || `Sheet ${i + 1}`;
        let n = base;
        for (let k = 2; used.has(n.toLowerCase()); k++) n = `${base.slice(0, 27)} ${k}`;
        used.add(n.toLowerCase());
        return n;
      });
      /* A renamed tab is renamed in the formulas that mention it too. */
      const renamed = f => f.replace(/"(?:[^"]|"")*"|('(?:[^']|'')+'|[A-Za-z_][\w.]*)!/g, (all, n) => {
        if (!n) return all;
        const at = SheetCalc.sheetNo(n.replace(/^'|'$/g, '').replace(/''/g, "'"), 0);
        return at < 0 ? all : `'${names[at].replace(/'/g, "''")}'!`;
      });

      const dxf = r => add(dxfs, `<dxf>${r.b || r.c || r.st ? `<font>${r.b ? '<b/>' : ''}${r.st ? '<strike/>' : ''}${r.c ? `<color rgb="FF${r.c.slice(1).toUpperCase()}"/>` : ''}</font>` : ''}${r.bg ? `<fill><patternFill><bgColor rgb="FF${r.bg.slice(1).toUpperCase()}"/></patternFill></fill>` : ''}</dxf>`);

      let kept = 0, rows = 0;
      const more = { parts: [], types: [], count: 0, vml: false, names, dxf, formula: f => this._forExcel(renamed(f)) };
      const parts = [];
      for (const [si, sheet] of book.sheets.entries()) {
        const [w, h] = SheetCalc.size(sheet);
        rows += h;
        let [lw, lh] = [w, h];
        for (const k in sheet.style) { const [c, r] = refAt(k); lw = Math.max(lw, c + 1); lh = Math.max(lh, r + 1); }
        const poured = SheetCalc.spill.get(si), off = new Set(sheet.hideR || []), ends = new Map(); for (const [k, p] of poured || []) { const [a, b] = refAt(k), e = ends.get(p.from) || refAt(p.from); ends.set(p.from, [Math.max(e[0], a), Math.max(e[1], b)]); }
        lh = Math.max(lh, ...(sheet.hideR || []).map(r => r + 1), ...Object.keys(sheet.height || {}).map(r => +r + 1));
        let data = '';
        for (let r = 0; r < lh; r++) {
          let cells = '';
          for (let c = 0; c < lw; c++) {
            const ref = refOf(c, r), src = sheet.cells[ref] ?? (poured?.has(ref) ? '\u0000' : undefined), look = sheet.style[ref];
            if (src === undefined && !look) continue;
            const v = SheetCalc.value(ref, si), f = src?.[0] === '=' && src.length > 1;
            const day = v instanceof XDate ? v.n : !f && typeof v === 'string' && src[0] !== "'" && look?.nf !== 'text' ? SheetDate.read(v) : null;
            const typed = !f && day === null && typeof v === 'number' && !look?.nf && /%$/.test(src || '');
            const s = typed ? style({ ...look, nf: 'pct', dp: (/\.(\d+)%$/.exec(src)?.[1] || '').length }, null) : style(look, day === null ? null : day >= 0 && day < 1 ? (f || /[ap]\.?m/i.test(src) ? 'time' : 'hours') : Math.abs(day - Math.round(day)) > 1e-6 ? 'when' : 'date'), at = `<c r="${ref}"${s ? ` s="${s}"` : ''}`;
            if (src === undefined || src === '') { cells += at + '/>'; continue; }
            const num = day ?? (typeof v === 'number' ? v : null);
            let own = f && !(v instanceof XErr && /NAME|SPILL|CALC/.test(v.code)) && !SheetExcel.OURS.test(src.replace(/"[^"]*"/g, ''));
            if (own) {
              kept++;
              /* A total that takes in its own cell adds up here, and is a
                 circular reference in Excel: it stops at the row above. */
              const body = this.x(this._forExcel(renamed(SheetParse.mapRefs(src.slice(1), (p, on) => {
                if (on !== null || !p[1] || c < p[0].c || c > p[1].c || r <= p[0].r || r > p[1].r) return p;
                return [p[0], { ...p[1], r: r - 1 }];
              }))));
              /* Formula BEFORE value: the other order reads as a damaged file. */
              const to = ends.get(ref), F = to || SheetExcel.array(SheetParse.tree(src.slice(1))) ? `<f t="array" ref="${ref}${to ? `:${refOf(...to)}` : ''}">${body}</f>` : `<f>${body}</f>`;
              cells += num !== null ? `${at}>${F}<v>${num}</v></c>`
                : typeof v === 'boolean' ? `${at} t="b">${F}<v>${+v}</v></c>`
                : v instanceof XErr ? `${at} t="e">${F}<v>${this.x(v.code)}</v></c>`
                : `${at} t="str">${F}<v>${this.x(v)}</v></c>`;
              continue;
            }
            if (v === null) { cells += at + '/>'; continue; }
            cells += num !== null ? `${at}><v>${num}</v></c>` : typeof v === 'boolean' ? `${at} t="b"><v>${+v}</v></c>` : v instanceof XErr ? `${at} t="e"><v>${this.x(/SPILL|CALC|CYCLE/.test(v.code) ? '#VALUE!' : v.code)}</v></c>` : `${at} t="inlineStr"><is><t xml:space="preserve">${this.x(SheetCalc.text(v))}</t></is></c>`;
          }
          const tall = sheet.height?.[r]; if (cells || off.has(r) || tall) data += `<row r="${r + 1}"${tall ? ` ht="${(tall * .72).toFixed(1)}" customHeight="1"` : ''}${off.has(r) ? ' hidden="1"' : ''}>${cells}</row>`;
        }
        const [fr, fc] = sheet.frozen;
        const view = `<sheetViews><sheetView workbookViewId="0"${si === book.at ? ' tabSelected="1"' : ''}${fr || fc ? `><pane${fc ? ` xSplit="${fc}"` : ''}${fr ? ` ySplit="${fr}"` : ''} topLeftCell="${refOf(fc, fr)}" activePane="${fr && fc ? 'bottomRight' : fr ? 'bottomLeft' : 'topRight'}" state="frozen"/></sheetView>` : '/>'}</sheetViews>`;
        const shut = new Set(sheet.hideC || []), cols = [...new Set([...Object.keys(sheet.width).map(colIndex), ...shut])].sort((a, b) => a - b).map(c => `<col min="${c + 1}" max="${c + 1}" width="${(((sheet.width[colName(c)] || 96) - 12) / 7).toFixed(2)}" customWidth="1"${shut.has(c) ? ' hidden="1"' : ''}/>`).join('');
        const m = await SheetExcel.marks(sheet, Object.assign(more, { si }));
        if (m.rels.length) more.parts.push(this.part(`xl/worksheets/_rels/sheet${si + 1}.xml.rels`, `<Relationships xmlns="${this.RELS_NS}">${m.rels.map(([id, t, to]) => `<Relationship Id="${id}" Type="${this.R_NS}/${t}" Target="${to}"/>`).join('')}</Relationships>`));
        parts.push(this.part(`xl/worksheets/sheet${si + 1}.xml`, `<worksheet xmlns="${this.S_NS}" xmlns:r="${this.R_NS}">${view}<sheetFormatPr defaultColWidth="12" defaultRowHeight="15"/>${cols ? `<cols>${cols}</cols>` : ''}<sheetData>${data}</sheetData>${m.joins}${m.rules}${m.checks}${m.draw}</worksheet>`));
      }
      const named = Object.entries(book.names || {}).map(([k, f]) => `<definedName name="${this.x(k)}">${this.x(more.formula(f))}</definedName>`).join('');

      const each = fn => book.sheets.map((_, i) => fn(i + 1)).join('');
      const blob = await Zip.write([
        this.part('[Content_Types].xml', `<Types xmlns="${this.CT_NS}">` +
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
          '<Default Extension="xml" ContentType="application/xml"/>' + (more.vml ? '<Default Extension="vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/>' : '') +
          '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
          each(i => `<Override PartName="/xl/worksheets/sheet${i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`) +
          '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' + more.types.join('') +
          '</Types>'),
        this.part('_rels/.rels', `<Relationships xmlns="${this.RELS_NS}">` +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
          '</Relationships>'),
        this.part('xl/_rels/workbook.xml.rels', `<Relationships xmlns="${this.RELS_NS}">` +
          each(i => `<Relationship Id="rId${i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i}.xml"/>`) +
          `<Relationship Id="rId${book.sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>` +
          '</Relationships>'),
        this.part('xl/workbook.xml', `<workbook xmlns="${this.S_NS}" xmlns:r="${this.R_NS}">` +
          `<bookViews><workbookView activeTab="${book.at}"/></bookViews>` +
          `<sheets>${names.map((n, i) => `<sheet name="${this.x(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"${book.sheets[i].off && i !== book.at ? ' state="hidden"' : ''}/>`).join('')}</sheets>${named ? `<definedNames>${named}</definedNames>` : ''}</workbook>`),
        this.part('xl/styles.xml', `<styleSheet xmlns="${this.S_NS}">` +
          (codes.length ? `<numFmts count="${codes.length}">${codes.map((c, i) => `<numFmt numFmtId="${164 + i}" formatCode="${this.x(c)}"/>`).join('')}</numFmts>` : '') +
          `<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills>` +
          `<borders count="${edges.length}">${edges.join('')}</borders><cellStyleXfs count="1"><xf/></cellStyleXfs>` +
          `<cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>${dxfs.length ? `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="${dxfs.length}">${dxfs.join('')}</dxfs>` : ''}</styleSheet>`),
        ...parts, ...more.parts
      ]);
      return { blob, rows, sheets: book.sheets.length, formulasKept: kept };
    } finally { if (was) SheetCalc.use(was); }
  }
};
