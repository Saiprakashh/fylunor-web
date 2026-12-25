/* Fylunor — cover pages.
 *
 * page.cover = { kind, title, sub, by, date, logo, colour }
 *
 * A cover is a page of its own in front of the document: it has no header, no
 * page number, and is not counted. What it looks like is worked out once here,
 * in points, and drawn three ways: the preview (svg), the PDF (with the PDF's
 * own words, so they can be searched) and Word (the art behind real words).
 */
const DocCover = {
  KINDS: { side: 'Side band', block: 'Big block', angle: 'Angle', circles: 'Circles', frame: 'Framed', clean: 'Clean', full: 'Full colour', steps: 'Steps' },
  COLOURS: [['#0b6157', 'Teal'], ['#1f3a5f', 'Navy'], ['#1d5fa8', 'Blue'], ['#5b3a9e', 'Purple'], ['#9f2a2a', 'Red'], ['#a85a0a', 'Orange'], ['#14532d', 'Green'], ['#2b2f33', 'Black']],
  FIELDS: ['title', 'sub', 'by', 'date'],

  /** One as it should be, or null when there is nothing to show. */
  of(c) {
    if (!c || typeof c !== 'object') return null;
    const t = (k, n) => String(c[k] || '').replace(/\s+/g, ' ').trim().slice(0, n);
    const out = { kind: Object.hasOwn(this.KINDS, c.kind) ? c.kind : 'side', title: t('title', 160), sub: t('sub', 200), by: t('by', 120), date: t('date', 60), logo: /^data:image\/[\w.+-]+;base64,[A-Za-z0-9+/=]+$/.test(c.logo || '') ? c.logo : null, colour: DocHtml.hex(c.colour) || '#0b6157' };
    return out.title || out.sub || out.by || out.logo ? out : null;
  },
  mix(a, b, k) { const n = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), x = n(a), y = n(b); return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('')}`; },

  /** The art, and where the words go. All in points from the top left. */
  plan(c, W, H) {
    const ink = c.colour, deep = this.mix(ink, '#000000', .28), mid = this.mix(ink, '#ffffff', .45), pale = this.mix(ink, '#ffffff', .84), faint = this.mix(ink, '#ffffff', .92), on = '#ffffff', k = Math.min(W, H) / 595;
    const box = (x, y, w, h, fill) => ({ d: `M${x} ${y}H${x + w}V${y + h}H${x}Z`, fill }), poly = (pts, fill) => ({ d: `M${pts.map(p => p.join(' ')).join('L')}Z`, fill });
    const ring = (x, y, r, fill) => ({ d: `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}Z`, fill });
    const m = 64 * k, dark = '#16211f', soft = '#4a5a57';
    const words = { main: { x: m, y: H * .36, w: W - 2 * m, align: 'left', title: dark, sub: soft }, foot: { x: m, y: H - m, w: W - 2 * m, align: 'left', ink: dark, soft }, logo: { x: m, y: m, align: 'left' }, size: 34 * k, k };
    switch (c.kind) {
      case 'side': return { shapes: [box(0, 0, W * .3, H, ink), box(W * .3, 0, 7 * k, H, mid), box(0, H * .7, W * .3, H * .3, deep), box(W * .38, H * .36 - 22 * k, 54 * k, 5 * k, ink)],
        ...words, main: { ...words.main, x: W * .38, w: W * .62 - m }, foot: { ...words.foot, x: W * .38, w: W * .62 - m }, logo: { ...words.logo, x: W * .38 } };
      case 'block': return { shapes: [box(0, 0, W, H * .56, ink), box(0, H * .56, W, 9 * k, mid), box(W - m - 90 * k, H * .56 + 9 * k, 90 * k, 26 * k, pale)],
        ...words, main: { ...words.main, y: H * .56 - 48 * k, up: true, title: on, sub: this.mix(ink, on, .82) }, logo: { ...words.logo, plate: true } };
      case 'angle': return { shapes: [poly([[0, 0], [W, 0], [W, H * .3], [0, H * .48]], pale), poly([[W * .22, 0], [W, 0], [W, H * .36]], ink), poly([[W * .58, 0], [W, 0], [W, H * .2]], deep), poly([[0, H], [0, H * .94], [W * .4, H]], ink)],
        ...words, main: { ...words.main, y: H * .53 }, foot: { ...words.foot, y: H - m * 1.35 } };
      case 'circles': return { shapes: [ring(W * .92, H * .06, W * .34, pale), ring(W * 1.02, H * .2, W * .2, mid), ring(W * .74, H * .02, W * .13, ink), ring(W * .02, H * 1.0, W * .22, faint), ring(W * .14, H * .97, W * .06, ink)],
        ...words, main: { ...words.main, y: H * .4 }, foot: { ...words.foot, x: W * .34, w: W * .66 - m, align: 'right' } };
      case 'frame': { const a = 30 * k, line = (g, sw) => ({ d: `M${g} ${g}H${W - g}V${H - g}H${g}Z`, stroke: ink, sw }); return { shapes: [line(a, 2.4 * k), line(a + 7 * k, .8 * k), box(W / 2 - 40 * k, H * .6, 80 * k, 2 * k, ink)],
        ...words, main: { ...words.main, x: m * 1.3, w: W - 2.6 * m, y: H * .57, up: true, align: 'center', title: ink }, foot: { ...words.foot, y: H - m * 1.45, align: 'center' }, logo: { ...words.logo, y: m * 1.3, align: 'center' } }; }
      case 'clean': return { shapes: [box(m, H * .36 - 26 * k, 64 * k, 6 * k, ink), box(m, H - m - 62 * k, W - 2 * m, 1 * k, mid)], ...words, main: { ...words.main, title: ink }, size: 40 * k };
      case 'full': return { shapes: [box(0, 0, W, H, ink), poly([[0, H * .72], [W, H * .58], [W, H], [0, H]], deep), box(W / 2 - 34 * k, H * .56, 68 * k, 3 * k, mid)],
        ...words, main: { ...words.main, y: H * .53, up: true, align: 'center', title: on, sub: this.mix(ink, on, .82) }, foot: { ...words.foot, align: 'center', ink: on, soft: this.mix(ink, on, .8) }, logo: { ...words.logo, align: 'center', plate: true }, size: 38 * k };
      default: { const s = W / 7; return { shapes: [[4, 0, pale], [5, 0, mid], [6, 0, ink], [5, 1, pale], [6, 1, mid], [6, 2, pale], [0, 0, faint]].map(([x, y, f]) => box(x * s, y * s, s + .3, s + .3, f)).concat([[0, 1, ink], [1, 1, pale], [0, 2, pale]].map(([x, y, f]) => box(x * s, H - y * s, s + .3, s + .3, f))),
        ...words, main: { ...words.main, y: H * .42 }, foot: { ...words.foot, x: W * .4, w: W * .6 - m, align: 'right' } }; }
    }
  },

  /**
   * The words, broken into lines and put in their places. `cut(text, size, bold, w)`
   * breaks a text the way whoever is drawing does it. [{ k, lines, x, y, w, size, lh, b, align, color }]
   */
  place(c, plan, cut, logo = null) {
    const out = [], item = (k, text, size, b, color, at, lh = 1.22) => text ? { k, lines: cut(text, size, b, at.w), x: at.x, w: at.w, size, lh: size * lh, b, align: at.align, color, gap: 0 } : null;
    const M = plan.main, F = plan.foot; let size = plan.size, title = item('title', c.title, size, true, M.title, M, 1.16);
    while (title && title.lines.length > 4 && size > 18 * plan.k) title = item('title', c.title, size *= .9, true, M.title, M, 1.16);
    const main = [title, item('sub', c.sub, 15 * plan.k, false, M.sub, M, 1.4)].filter(Boolean), foot = [item('by', c.by, 13 * plan.k, true, F.ink, F, 1.35), item('date', c.date, 11.5 * plan.k, false, F.soft, F, 1.35)].filter(Boolean);
    if (main[1]) main[1].gap = 10 * plan.k; if (foot[1]) foot[1].gap = 3 * plan.k;
    const tall = l => l.reduce((t, i) => t + i.gap + i.lines.length * i.lh, 0);
    let y = M.up ? M.y - tall(main) : M.y; for (const i of main) { i.y = y + i.gap; y = i.y + i.lines.length * i.lh; out.push(i); }
    y = F.y - tall(foot); for (const i of foot) { i.y = y + i.gap; y = i.y + i.lines.length * i.lh; out.push(i); }
    if (logo) { const k = Math.min(170 * plan.k / logo.w, 64 * plan.k / logo.h), w = logo.w * k, h = logo.h * k, L = plan.logo, W = 2 * M.x + M.w; out.unshift({ k: 'logo', x: L.align === 'center' ? (W - w) / 2 : L.x, y: L.y, w, h, plate: L.plate }); }
    return out;
  },

  /* ================= on the screen, and as a picture ================= */
  draw: null,
  screenCut(font) {
    const g = (this.draw ||= document.createElement('canvas').getContext('2d'));
    return (text, size, b, w) => {
      g.font = `${b ? 700 : 400} ${size}px ${font}`;
      const lines = []; let line = '';
      for (const word of text.split(' ')) { const t = line ? `${line} ${word}` : word; if (line && g.measureText(t).width > w) { lines.push(line); line = word; } else line = t; }
      return [...lines, line];
    };
  },
  art(plan) { return plan.shapes.map(s => `<path d="${s.d}" ${s.fill ? `fill="${s.fill}"` : `fill="none" stroke="${s.stroke}" stroke-width="${s.sw}"`}/>`).join(''); },
  svg(c, page, { logo = null, words = true } = {}) {
    const { w: W, h: H } = page, plan = this.plan(c, W, H), font = DocHtml.FONTS[page.font].css.replace(/"/g, "'"), all = words ? this.place(c, plan, this.screenCut(DocHtml.FONTS[page.font].css), logo) : [];
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`Cover page: ${c.title}`)}"><path d="M0 0H${W}V${H}H0Z" fill="#fff"/>${this.art(plan)}${all.map(i => i.k === 'logo'
      ? `${i.plate ? `<rect x="${i.x - 8}" y="${i.y - 6}" width="${i.w + 16}" height="${i.h + 12}" rx="5" fill="#fff"/>` : ''}<image href="${c.logo}" x="${i.x}" y="${i.y}" width="${i.w}" height="${i.h}"/>`
      : i.lines.map((t, n) => `<text x="${i.align === 'center' ? i.x + i.w / 2 : i.align === 'right' ? i.x + i.w : i.x}" y="${i.y + n * i.lh + i.lh * .5 + i.size * .34}" font-family="${font}" font-size="${i.size}" font-weight="${i.b ? 700 : 400}" fill="${i.color}" text-anchor="${{ center: 'middle', right: 'end' }[i.align] || 'start'}">${esc(t)}</text>`).join('')).join('')}</svg>`;
  },
  async sizeOf(src) { try { const i = await DocHtml.loaded(src); return { w: i.naturalWidth || 1, h: i.naturalHeight || 1 }; } catch { return null; } },

  /* ================= in the PDF ================= */
  async pdfPlan(job, page) {
    const c = this.of(page.cover); if (!c) return null;
    const { w: W, h: H } = page, plan = this.plan(c, W, H), color = {};
    if (c.logo) await DocPdf.loadImage(job, c.logo);
    const im = c.logo && job.images.get(c.logo), logo = im && !im.bad ? im : null;
    const all = this.place(c, plan, (text, size, b, w) => DocPdf.wrap(job, [{ text, size, b, font: page.font, color: '#111111' }], w, 1), logo);
    // Broken into lines before it was known what colour they are.
    for (const i of all) if (i.lines) i.lines = DocPdf.wrap(job, [{ text: c[i.k], size: i.size, b: i.b, font: page.font, color: i.color }], i.w, 1);
    return { page, c, all, draw: p => {
      for (const s of plan.shapes) p.drawSvgPath(s.d, { x: 0, y: H, ...(s.fill ? { color: DocPdf.colour(s.fill) } : { borderColor: DocPdf.colour(s.stroke), borderWidth: s.sw }) });
      for (const i of all) {
        if (i.k === 'logo') {
          if (i.plate) p.drawRectangle({ x: i.x - 8, y: H - i.y - i.h - 6, width: i.w + 16, height: i.h + 12, color: DocPdf.colour('#ffffff') });
          if (logo.pdf) p.drawImage(logo.pdf, { x: i.x, y: H - i.y - i.h, width: i.w, height: i.h });
        } else i.lines.forEach((l, n) => DocPdf.drawLine(job, p, l, i.x, H - i.y - n * i.lh - (i.lh - l.h) / 2, i.w, i.align));
      }
    } };
  },

  /* ================= in Word ================= */
  async png(c, page) {
    const svg = this.svg(c, page, { words: false }), url = URL.createObjectURL(new Blob([svg.replace('<svg ', `<svg width="${page.w}" height="${page.h}" `)], { type: 'image/svg+xml' }));
    try { const i = await DocHtml.loaded(url), k = document.createElement('canvas'); k.width = Math.round(page.w * 2); k.height = Math.round(page.h * 2); k.getContext('2d').drawImage(i, 0, 0, k.width, k.height); return k.toDataURL('image/png'); } finally { URL.revokeObjectURL(url); }
  },
  STYLES: { title: 'CoverTitle', sub: 'CoverSubtitle', by: 'CoverAuthor', date: 'CoverDate' },
  said(c) { return `Cover page: ${c.kind} ${c.colour}`; },
  heard(t) { const m = /^Cover page: (\w+) (#[0-9a-f]{6})$/i.exec(t || ''); return m && Object.hasOwn(this.KINDS, m[1]) ? { kind: m[1], colour: m[2].toLowerCase() } : null; },
  /** The section in front of all the others. */
  async word(page, ctx) {
    const share = await DocPdf.share(); await DocPdf.wantFonts(share, document.implementation.createHTMLDocument(''), page);
    const got = await this.pdfPlan({ ...share, page, annots: [], where: new Map() }, page); if (!got) return '';
    const { c, all } = got, tw = n => Math.round(n * 20), side = 24, h = { ...ctx, page };
    let out = '', y = side, art = await Office._behind(await this.png(c, page), h, this.said(c));
    const logo = c.logo && await Office._image(c.logo);
    for (const i of all) {
      const tall = i.k === 'logo' ? i.h : i.lines.length * i.lh, before = Math.max(0, i.y - y), jc = i.align && i.align !== 'left' ? `<w:jc w:val="${i.align}"/>` : '';
      const ind = `<w:ind w:left="${tw(i.x - side)}" w:right="${Math.max(0, tw(page.w - side - i.x - i.w) - 40)}"/>`;
      out += i.k === 'logo'
        ? `<w:p><w:pPr><w:spacing w:before="${tw(before)}" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="${tw(i.x - side)}"/></w:pPr>${art}${logo ? Office._drawing(logo, i.w, i.h, h, 'Cover logo') : ''}</w:p>`
        : `<w:p><w:pPr><w:pStyle w:val="${this.STYLES[i.k]}"/><w:spacing w:before="${tw(before)}" w:after="0" w:line="${tw(i.lh)}" w:lineRule="exact"/>${ind}${jc}</w:pPr>${art}${Office._run(`<w:t xml:space="preserve">${Office.x(c[i.k])}</w:t>`, { b: i.b, size: Math.round(i.size * 2) / 2, color: i.color })}</w:p>`;
      art = ''; y = i.y + tall;
    }
    ctx.pic = h.pic;
    const end = `<w:sectPr><w:pgSz w:w="${tw(page.w)}" w:h="${tw(page.h)}"${page.orient === 'landscape' ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${tw(side)}" w:right="${tw(side)}" w:bottom="${tw(10)}" w:left="${tw(side)}" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>`;
    return `${out}<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>${end}</w:pPr></w:p>`;
  },
  wordStyles() { return Object.entries({ title: 'Cover Title', sub: 'Cover Subtitle', by: 'Cover Author', date: 'Cover Date' }).map(([k, n]) => `<w:style w:type="paragraph" w:customStyle="1" w:styleId="${this.STYLES[k]}"><w:name w:val="${n}"/><w:basedOn w:val="Normal"/></w:style>`).join(''); },
  /** Takes a cover of ours out of a Word file, so it does not come in as loose lines. */
  async fromWord(j, body) {
    const D = DocxRead, mine = [], all = [...body.children], deep = (e, n) => [...e.getElementsByTagName('*')].filter(x => x.localName === n);
    for (const p of all.slice(0, 12)) { mine.push(p); if (D.kid(D.kid(p, 'pPr'), 'sectPr')) break; }
    const end = mine[mine.length - 1]; if (!end || !D.kid(D.kid(end, 'pPr'), 'sectPr')) return null;
    const pics = mine.flatMap(p => deep(p, 'docPr').map(d => [D.a(d, 'descr') || '', d])), look = pics.map(([t]) => this.heard(t)).find(Boolean);
    if (!look) return null;
    const c = { ...look, title: '', sub: '', by: '', date: '', logo: null };
    for (const p of mine) for (const k of this.FIELDS) if (D.val(D.kid(p, 'pPr'), 'pStyle') === this.STYLES[k]) c[k] = D.words(p).trim();
    const l = pics.find(([t]) => t === 'Cover logo')?.[1]; if (l) { const blip = deep(l.parentElement, 'blip')[0], id = D.a(blip, 'embed'); await D.loadPictures(j, new Map([[id, j.rel.get(id)]].filter(x => x[1]))); c.logo = j.pics.get(j.rel.get(id)?.path) || null; }
    mine.forEach(p => p.remove());
    return this.of(c);
  },

  /** Files that have no pages: the words of the cover come first, unless the document opens with them. */
  front(d, cover) {
    const c = this.of(cover); if (!c) return; const first = d.querySelector('h1'), same = first && first.textContent.trim() === c.title, out = [];
    const add = (tag, cls, text) => { if (!text) return; const e = d.createElement(tag); if (cls) e.className = cls; e.textContent = text; out.push(e); };
    if (!same) { add('h1', 'title', c.title); add('p', 'subtitle', c.sub); } add('p', '', [c.by, c.date].filter(Boolean).join(', '));
    d.body.prepend(...out);
  },

  /* ================= choosing one ================= */
  async open(ed) {
    ed.closePanel(); const had = this.of(ed.page.cover);
    const head = [...ed.el.querySelectorAll('h1.title,h1')][0], sub = head?.nextElementSibling?.matches('p.subtitle') && head.nextElementSibling;
    const c = { ...{ kind: 'side', title: '', sub: '', by: '', date: '', logo: null, colour: '#0b6157' }, ...(had || {
      title: (head ? DocHtml.headText(head) : '') || $('#editor-title')?.value.replace(/^Untitled.*/, '') || '', sub: sub ? DocHtml.headText(sub) : '',
      by: ed.page.letterhead?.name || '', logo: ed.page.letterhead?.logo || ed.page.headLogo || null, colour: DocHtml.hex(ed.page.letterhead?.colour) || '#0b6157',
      date: new Date().toLocaleDateString(DocFill.localeAt(ed.el), { day: 'numeric', month: 'long', year: 'numeric' }) }) };
    let logo = c.logo && await this.sizeOf(c.logo);
    const f = (k, l, extra) => `<label class="dp-label" for="cv-${k}">${l}</label><input class="ds-input" id="cv-${k}" data-f="${k}" value="${esc(c[k])}" ${extra}>`;
    Sheet.open(`
      <h2 id="sheet-title">Cover page</h2>
      <p class="sheet-sub">A front page before the first. It is not counted in the page numbers.</p>
      <div class="cv-top"><div class="cv-look" id="cv-look"></div><div class="cv-kinds" id="cv-kinds" role="radiogroup" aria-label="Design"></div></div>
      <div class="ds-form">
        <p class="dp-label">Colour</p><div class="dp-row" id="cv-inks"></div>
        ${f('title', 'Title', 'maxlength="160"')}${f('sub', 'Line under it', 'maxlength="200"')}
        <div class="dp-two"><div>${f('by', 'Who it is from', 'maxlength="120"')}</div><div>${f('date', 'Date', 'maxlength="60"')}</div></div>
        <div class="ds-logo" id="cv-logo"></div>
      </div>
      <button type="button" class="btn btn-primary" style="margin-top:var(--s5)" id="cv-ok">${had ? 'Save' : 'Add the cover page'}</button>
      ${had ? '<button type="button" class="btn btn-ghost" style="margin-top:var(--s2)" id="cv-off">Remove cover page</button>' : ''}`);
    const page = DocHtml.page(ed.page), show = all => {
      const now = { ...c, title: c.title || 'Your title' };
      $('#cv-look').innerHTML = this.svg(now, page, { logo });
      if (!all) return;
      $('#cv-kinds').innerHTML = Object.entries(this.KINDS).map(([k, l]) => `<button type="button" role="radio" aria-checked="${c.kind === k}" aria-label="${l}" title="${l}" data-kind="${k}" class="${c.kind === k ? 'on' : ''}">${this.svg({ ...now, kind: k }, page, { logo })}</button>`).join('');
      $('#cv-inks').innerHTML = this.COLOURS.map(([v, l]) => `<button type="button" class="dp-dot${c.colour === v ? ' on' : ''}" style="--c:${v}" data-ink="${v}" aria-label="${l}" aria-pressed="${c.colour === v}"></button>`).join('') + `<label class="dp-dot dp-any${this.COLOURS.some(x => x[0] === c.colour) ? '' : ' on'}" ${this.COLOURS.some(x => x[0] === c.colour) ? '' : `style="--c:${c.colour}"`} aria-label="Any colour"><input type="color" id="cv-any" value="${c.colour}"></label>`;
      $('#cv-logo').innerHTML = `${c.logo ? `<img src="${esc(c.logo)}" alt="Your logo">` : ''}<button type="button" class="dp-chip" data-logo="add">${icon('i-image')}${c.logo ? 'Change logo' : 'Add a logo'}</button>${c.logo ? '<button type="button" class="dp-chip" data-logo="off">Remove logo</button>' : ''}`;
    };
    show(true);
    $('#cv-kinds').addEventListener('click', e => { const b = e.target.closest('[data-kind]'); if (b) { c.kind = b.dataset.kind; show(true); } });
    $('#cv-inks').addEventListener('click', e => { const b = e.target.closest('[data-ink]'); if (b) { c.colour = b.dataset.ink; show(true); } });
    $('#cv-inks').addEventListener('change', e => { if (e.target.id === 'cv-any') { c.colour = e.target.value; show(true); } });
    $('#cv-logo').addEventListener('click', async e => {
      const w = e.target.closest('[data-logo]')?.dataset.logo; if (!w) return;
      if (w === 'off') { c.logo = logo = null; return show(true); }
      const file = await pickFile('image/*'); if (!file) return;
      try { c.logo = await DocHtml.picture(file, 600); logo = await this.sizeOf(c.logo); } catch { return toast('That picture could not be opened'); }
      if ($('#cv-look')) show(true);
    });
    for (const i of $$('.ds-form [data-f]')) i.addEventListener('input', () => { c[i.dataset.f] = i.value; show(false); });
    $('#cv-ok').addEventListener('click', () => { const v = this.of(c); if (!v?.title) return toast('Give it a title first'); ed.setPage({ cover: v }); Editor.queueSave(); Sheet.close(); toast(had ? 'Cover page changed' : 'Cover page added'); });
    $('#cv-off')?.addEventListener('click', () => { ed.setPage({ cover: null }); Editor.queueSave(); Sheet.close(); toast('Cover page removed'); });
  },
  /** The card over the paper that says there is one. */
  async card(ed) {
    const host = $('#doc-cover'), c = this.of(ed.page.cover); if (!host) return;
    host.hidden = !c; if (!c) { host.innerHTML = ''; host.said = ''; return; }
    const page = DocHtml.page(ed.page), said = JSON.stringify([c, page.w, page.h, page.font]); if (host.said === said) return; host.said = said;
    const logo = c.logo && await this.sizeOf(c.logo); if (host.said !== said) return;
    host.innerHTML = `${this.svg(c, page, { logo })}<span><b>Cover page</b><small>Tap to change it</small></span>`;
  }
};
