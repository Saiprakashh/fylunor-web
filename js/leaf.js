/* Fylunor — designed pages: resumes and bills.
 *
 * A page here is real HTML, laid out by the browser on a sheet of the true
 * size, and shown smaller by scaling it. The PDF is written by walking over that
 * same page and putting every word, line, box and picture where the browser put
 * it. So what is seen is what is saved, in any design, and the words stay words:
 * they can be searched, copied, and read by the programs companies use.
 *
 * Sizes in the styles are written `12u` for twelve points of paper and `10t`
 * for ten points of type. The two differ when the phone is set to large text:
 * Android then enlarges type and nothing else, and a page must not change.
 */
const Leaf = {
  U: 2,                                     // screen pixels to one point, so small type is not rounded up
  PAPERS: { a4: ['A4', 595, 842], letter: ['US Letter', 612, 792], a5: ['A5', 420, 595] },
  FONTS_USED: ['calibri', 'opensans', 'roboto', 'lato', 'montserrat', 'poppins', 'raleway', 'nunito', 'quicksand', 'josefin', 'cambria', 'georgia', 'garamond', 'lora', 'merriweather', 'baskerville', 'crimson', 'slab', 'playfair', 'oswald', 'cinzel', 'bebas', 'fredoka', 'typewriter', 'caveat', 'dancing'],

  /* [name, dark ink, soft tint]. White on any of the inks reads well. */
  COLOURS: {
    teal: ['Teal', '#0b6157', '#e2f1ee'], forest: ['Forest', '#24552f', '#e6f0e7'], olive: ['Olive', '#565a1c', '#f0f0dd'],
    navy: ['Navy', '#1f3864', '#e6ebf4'], blue: ['Blue', '#1d5fa8', '#e4eefa'], steel: ['Steel', '#3e5566', '#e8eef2'],
    purple: ['Purple', '#5b3a8c', '#eee8f6'], plum: ['Plum', '#7a2a5b', '#f7e7f0'], rose: ['Rose', '#a8324f', '#fbe8ec'],
    red: ['Red', '#9c2424', '#fae6e6'], rust: ['Rust', '#9a4312', '#fbeade'], gold: ['Gold', '#7d5a0c', '#f8f0da'],
    brown: ['Brown', '#5a4030', '#f2ebe5'], black: ['Black', '#23282b', '#edeff0']
  },

  /** `12u` and `10t` into real lengths. */
  css(s) { return s.replace(/(-?\d*\.?\d+)([ut])(?![\w%])/g, 'calc($1*var(--$2))'); },
  add(s) { const e = document.createElement('style'); e.textContent = this.css(s); document.head.append(e); },

  /** How much the phone enlarges type by itself: 1 when it does not. Asked again only now and then: finding out
   *  makes the whole app be laid out afresh, ten times the work of drawing one page. */
  zoom() {
    const now = performance.now(); if (this.zoomed && now - this.zoomed[0] < 5000) return this.zoomed[1];
    const s = document.createElement('span'); s.textContent = 'mmmmmmmmmm';
    s.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font:400 100px Arial,sans-serif;letter-spacing:0';
    document.body.append(s);
    const c = this.ctx ||= document.createElement('canvas').getContext('2d'); c.font = '400 100px Arial,sans-serif';
    const f = s.getBoundingClientRect().width / c.measureText(s.textContent).width; s.remove();
    this.zoomed = [now, f > .5 && f < 4 && Math.abs(f - 1) > .01 ? f : 1]; return this.zoomed[1];
  },

  ICONS: {
    mail: 'M3 5.5h18v13H3zM3.5 6.5 12 13l8.5-6.5', phone: 'M6 3.5h3.5l1.5 4.5-2.2 1.6a12 12 0 0 0 5.6 5.6L16 13l4.5 1.5V18a2.5 2.5 0 0 1-2.7 2.5A15.500 15.500 0 0 1 3.500 6.200 2.500 2.500 0 0 1 6 3.500z',
    pin: 'M12 21s-7-6.200-7-11.500a7 7 0 0 1 14 0C19 14.800 12 21 12 21zM12 7.200a2.500 2.500 0 1 0 .01 0z', link: 'M10 14a4 4 0 0 0 5.700 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 0 0 11 18.700l1-1',
    user: 'M12 4a4 4 0 1 0 .01 0zM4.500 20.500a7.500 7.500 0 0 1 15 0', work: 'M3.500 8h17v11.500h-17zM9 8V5h6v3M3.500 13h17', book: 'M4 5h6.500A1.500 1.500 0 0 1 12 6.500V20a2 2 0 0 0-2-1.500H4zM20 5h-6.500A1.500 1.500 0 0 0 12 6.500V20a2 2 0 0 1 2-1.500h6z',
    star: 'M12 3.500l2.600 5.400 5.900.800-4.300 4.100 1.100 5.900L12 16.800l-5.300 2.900 1.100-5.900L3.500 9.700l5.900-.800z', tick: 'M4.500 12.500 9.500 17.500 19.500 6.500', flag: 'M6 21V4h12l-2.500 4.500L18 13H6', globe: 'M12 3.500a8.500 8.500 0 1 0 .01 0zM3.500 12h17M12 3.500c3 2.500 3.500 5.500 3.500 8.500s-.5 6-3.500 8.500c-3-2.500-3.500-5.500-3.500-8.500s.5-6 3.500-8.500z', pen: 'M4 20l1-4.500L16 4.500 19.500 8 8.500 19z', dot: 'M12 8a4 4 0 1 0 .01 0z'
  },
  icon(n, cls = 'ic') { return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.800"><path d="${this.ICONS[n] || this.ICONS.dot}"/></svg>`; },

  /**
   * One sheet, or as many as it takes.
   * spec: { cls, vars: {css variables}, paper, first (html on page one), main: [html], side: [html] or null,
   *         over (what is behind everything, on every page), foot: (n, total) => html, mb, mt2, one (page one only, for a small picture) }
   * A block marked data-k stays with the one after it.
   */
  build(host, spec) {
    const [, W, H] = this.PAPERS[spec.paper] || this.PAPERS.a4, u = this.U, f = spec.zoom || this.zoom();
    const vars = Object.entries({ '--u': `${u}px`, '--t': `${u / f}px`, ...spec.vars }).map(([k, v]) => `${k}:${v}`).join(';');
    let vars2 = vars; const sheet = first => {
      const p = document.createElement('div'); p.className = `lf ${spec.cls || ''}${first ? ' is-first' : ' is-next'}`; p.style.cssText = `${vars2};width:${W * u}px;height:${H * u}px`;
      p.innerHTML = `${spec.over ? `<div class="lf-over">${spec.over(first)}</div>` : ''}${first ? `<header class="lf-top">${spec.first || ''}</header>` : ''}<div class="lf-cols"><main class="lf-main"></main>${spec.side ? '<aside class="lf-side"></aside>' : ''}</div>`;
      return p;
    };
    const one = sheet(true); host.replaceChildren(one);
    one.querySelector('.lf-main').innerHTML = spec.main.join('');
    if (spec.side) one.querySelector('.lf-side').innerHTML = spec.side.join('');
    if (spec.grow) this.grow(one, spec, H);
    if (spec.one) { this.sink(one, spec, H); return [one]; }

    // Everything is measured once, on page one, then dealt out.
    const k = one.getBoundingClientRect().width / (W * u) || 1, top0 = one.getBoundingClientRect().top, end = (H - (spec.mb ?? 40)) * u;
    const deal = col => {
      if (!col) return [[]];
      const kids = [...col.children], tops = kids.map(e => (e.getBoundingClientRect().top - top0) / k), last = kids.at(-1), bottom = last ? (last.getBoundingClientRect().bottom - top0) / k : 0;
      const out = [[]]; let from = null, room = end, i = 0;
      while (i < kids.length) {
        let j = i; while (j < kids.length - 1 && 'k' in kids[j].dataset) j++;      // a heading and what it is for
        if (from === null) from = out.length === 1 ? 0 : tops[i];
        const low = (j + 1 < kids.length ? tops[j + 1] - (parseFloat(getComputedStyle(kids[j + 1]).marginTop) || 0) : bottom) - from;
        if (low > room + 1 && out.at(-1).length) { out.push([]); from = null; room = end - (spec.mt2 ?? 40) * u;
          // A table that goes on has its headings again.
          const h = kids[i].matches('.tr:not(.th)') && kids.slice(0, i).findLast(e => e.matches('.th')); if (h) { out.at(-1).again = h.cloneNode(true); room -= h.getBoundingClientRect().height / k; }
          continue; }
        for (; i <= j; i++) out.at(-1).push(kids[i]);
      }
      return out;
    };
    const main = deal(one.querySelector('.lf-main')), side = spec.side ? deal(one.querySelector('.lf-side')) : [[]], n = Math.max(main.length, side.length), pages = [one];
    for (let i = 1; i < n; i++) {
      const p = sheet(false); host.append(p); pages.push(p);
      p.querySelector('.lf-main').append(...(main[i]?.again ? [main[i].again] : []), ...(main[i] || [])); if (spec.side) p.querySelector('.lf-side').append(...(side[i] || []));
    }
    this.sink(pages.at(-1), spec, H);
    if (spec.foot) pages.forEach((p, i) => { const h = spec.foot(i + 1, n); if (h) { const e = document.createElement('footer'); e.className = 'lf-foot'; e.innerHTML = h; p.append(e); } });
    return pages;
  },

  /** What belongs at the foot of the last page goes down to it. */
  sink(p, spec, H) {
    const m = p.querySelector('.lf-main'), e = m?.querySelector(':scope > [data-low]'), last = m?.lastElementChild; if (!e) return;
    const box = p.getBoundingClientRect(), k = box.width / p.offsetWidth || 1, free = (H - (spec.mb ?? 40)) * this.U - (last.getBoundingClientRect().bottom - box.top) / k; if (free > 1) e.style.marginTop = `${Math.floor(free)}px`;
  },

  grown: new Map(),
  /** A short page is given more air and slightly larger type, so that it fills its sheet. */
  grow(one, spec, H) {
    const [zMax, gMax] = spec.grow, z0 = +spec.vars['--z'] || 1, g0 = +spec.vars['--g'] || 1, box = one.getBoundingClientRect(), k = box.height / one.offsetHeight || 1, end = (H - (spec.mb ?? 40)) * this.U;
    const low = () => Math.max(...[...one.querySelectorAll('.lf-main, .lf-side')].map(c => c.lastElementChild ? (c.lastElementChild.getBoundingClientRect().bottom - box.top) / k : 0)) / end;
    const put = (a, b) => { one.style.setProperty('--z', a); one.style.setProperty('--g', b); }, key = spec.one && `${spec.cls}|${spec.paper}|${spec.vars['--f']}|${spec.vars['--ft'] || ''}|${spec.first}|${spec.main.join('')}`, had = key && this.grown.get(key); if (had) return put(...had);
    let z = z0, g = g0, at = low();
    for (let i = 0; i < 6 && at < .92 && at > .05; i++) {
      const f = Math.min(1.6, .95 / at), z2 = Math.min(z0 * zMax, z * (1 + (f - 1) * .3)), g2 = Math.min(g0 * gMax, g * (1 + (f - 1) * 1.3)); if (z2 === z && g2 === g) break;
      put(z2, g2);
      const now = low(); if (now > .995) { put(z, g); break; } z = z2; g = g2; at = now;
    }
    if (key) this.grown.set(key, [z, g]);
  },

  /** Shown in a box `wide` pixels across. */
  show(host, spec, wide) {
    const [, W, H] = this.PAPERS[spec.paper] || this.PAPERS.a4, k = wide / (W * this.U), pages = this.build(host, spec);
    for (const p of pages) { const w = document.createElement('div'); w.className = 'lf-seen'; w.style.cssText = `width:${wide}px;height:${H * this.U * k}px`; p.replaceWith(w); w.append(p); p.style.transform = `scale(${k})`; }
    return pages;
  },

  async ready(spec) {
    const keys = [...new Set(spec.fonts || [])].filter(f => DocFonts.OWN[f]), text = [spec.first, ...spec.main, ...(spec.side || [])].join('');
    await Promise.all(keys.map(f => DocFonts.ready(f, text).catch(() => {})));
  },

  /* ================= into a PDF ================= */
  async pdf(specs, { title = 'Document', author = '', pages: only = null } = {}) {
    const list = [].concat(specs), host = document.createElement('div'); host.className = 'lf-hidden'; host.setAttribute('aria-hidden', 'true'); document.body.append(host);
    try {
      const L = PdfOps.lib, share = await DocPdf.share(), { doc } = share, ink = this.inkRatio(host);
      const jobs = []; let words = '';
      for (const spec of list) {
        await this.ready(spec);
        const at = document.createElement('div'); host.append(at);
        for (const [i, p] of this.build(at, spec).entries()) { if (only && !only.includes(i)) continue; jobs.push([spec, p]); words += p.textContent; }
      }
      await Promise.all([...host.querySelectorAll('img')].map(i => i.decode?.().catch(() => {})));
      const fonts = new Set(list.flatMap(s => s.fonts || []));
      await Promise.all([...fonts].filter(k => DocFonts.OWN[k]).map(async k => { try { share.fonts[k] = await DocFonts.pdf(doc, k); } catch { share.fonts[k] = share.fonts[/serif$/.test(DocHtml.FONTS[k].css) && !/sans-serif$/.test(DocHtml.FONTS[k].css) ? 'serif' : 'sans']; } }));
      // What to draw is found first, so that every word that must be a picture is known before any is stored.
      const drawn = [];
      for (const [spec, p] of jobs) drawn.push([spec, await this.walk(share, p, ink)]);
      for (const g of share.glyphs.values()) { g.mask = DocPdf.shape(doc, g); if (!g.mask) g.png = await doc.embedPng(g.canvas.toDataURL('image/png')); }
      for (const [spec, ops] of drawn) {
        const [, W, H] = this.PAPERS[spec.paper] || this.PAPERS.a4, page = doc.addPage([W, H]), links = [];
        for (const op of ops) op(page, H, links);
        if (links.length) page.node.set(L.PDFName.of('Annots'), doc.context.obj(links.map(a => doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Link', Rect: a.rect, Border: [0, 0, 0], A: { Type: 'Action', S: 'URI', URI: L.PDFString.of(a.url) } })))));
      }
      doc.setTitle(title); if (author) doc.setAuthor(author); doc.setCreator('Fylunor'); doc.setProducer('Fylunor');
      const te = (words.match(/[\u0C00-\u0C7F]/g) || []).length, hi = (words.match(/[\u0900-\u097F]/g) || []).length;
      if (Math.max(te, hi) > 20) doc.setLanguage(te > hi ? 'te-IN' : 'hi-IN');
      return await doc.save();
    } finally { host.remove(); }
  },

  /** What a computed size must be multiplied by to give what is really drawn. */
  inkRatio(host) {
    const s = document.createElement('span'); s.textContent = 'mmmmmmmmmm'; s.style.cssText = 'position:absolute;white-space:pre;font:400 100px Arial,sans-serif;letter-spacing:0'; host.append(s);
    const px = parseFloat(getComputedStyle(s).fontSize), c = this.ctx ||= document.createElement('canvas').getContext('2d'); c.font = `400 ${px}px Arial,sans-serif`;
    const r = s.getBoundingClientRect().width / c.measureText(s.textContent).width; s.remove(); return Math.abs(r - 1) < .01 ? 1 : r;
  },

  rgba(s) { const m = /rgba?\(([^)]+)\)/.exec(s || ''); if (!m) return null; const [r, g, b, a = 1] = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return a ? { r: r / 255, g: g / 255, b: b / 255, a } : null; },
  round(x, y, w, h, [a, b, c, d]) {
    const q = .5523, n = v => Math.round(v * 1000) / 1000, P = (...v) => v.map(n).join(' ');
    return `M${P(x + a, y)}L${P(x + w - b, y)}C${P(x + w - b + b * q, y, x + w, y + b - b * q, x + w, y + b)}L${P(x + w, y + h - c)}C${P(x + w, y + h - c + c * q, x + w - c + c * q, y + h, x + w - c, y + h)}L${P(x + d, y + h)}C${P(x + d - d * q, y + h, x, y + h - d + d * q, x, y + h - d)}L${P(x, y + a)}C${P(x, y + a - a * q, x + a - a * q, y, x + a, y)}Z`;
  },

  /** Every mark on one page, as things to do to a PDF page. Points from its top left. */
  async walk(share, root, ink) {
    const L = PdfOps.lib, zero = root.getBoundingClientRect(), S = 1 / this.U * (root.offsetWidth / zero.width), ops = [];
    const at = r => ({ x: (r.left - zero.left) * S, y: (r.top - zero.top) * S, w: r.width * S, h: r.height * S }), col = c => L.rgb(c.r, c.g, c.b);
    const shape = (d, o) => ops.push((p, H) => p.drawSvgPath(d, { x: 0, y: H, ...o }));
    const box = (el, cs) => {
      const r = at(el.getBoundingClientRect()); if (!r.w || !r.h) return;
      const px = v => (parseFloat(v) || 0) / this.U, max = Math.min(r.w, r.h) / 2, bg = this.rgba(cs.backgroundColor);
      const rad = ['borderTopLeftRadius', 'borderTopRightRadius', 'borderBottomRightRadius', 'borderBottomLeftRadius'].map(k => Math.min(max, /%/.test(cs[k]) ? parseFloat(cs[k]) / 100 * Math.min(r.w, r.h) : px(cs[k]))), soft = rad.some(v => v > .2);
      if (bg) { if (soft) shape(this.round(r.x, r.y, r.w, r.h, rad), { color: col(bg), opacity: bg.a }); else ops.push((p, H) => p.drawRectangle({ x: r.x, y: H - r.y - r.h, width: r.w, height: r.h, color: col(bg), opacity: bg.a })); }
      const sides = ['Top', 'Right', 'Bottom', 'Left'].map(s => ({ w: cs[`border${s}Style`] === 'none' ? 0 : px(cs[`border${s}Width`]), c: this.rgba(cs[`border${s}Color`]), st: cs[`border${s}Style`] }));
      if (!sides.some(s => s.w && s.c)) return;
      const same = sides.every(s => s.w && s.c && s.w === sides[0].w && cs.borderTopColor === cs.borderLeftColor && cs.borderTopColor === cs.borderBottomColor), dash = s => s.st === 'dashed' ? [s.w * 3, s.w * 2.500] : s.st === 'dotted' ? [s.w, s.w * 1.800] : undefined;
      if (same) { const w = sides[0].w, i = w / 2; return shape(this.round(r.x + i, r.y + i, r.w - w, r.h - w, rad.map(v => Math.max(0, v - i))), { borderColor: col(sides[0].c), borderWidth: w, borderDashArray: dash(sides[0]) }); }
      const line = (x1, y1, x2, y2, s) => { if (s.w && s.c) ops.push((p, H) => p.drawLine({ start: { x: x1, y: H - y1 }, end: { x: x2, y: H - y2 }, thickness: s.w, color: col(s.c), dashArray: dash(s) })); }, [t, rt, b, l] = sides;
      const yT = r.y + t.w / 2, yB = r.y + r.h - b.w / 2, xL = r.x + l.w / 2, xR = r.x + r.w - rt.w / 2;
      line(r.x, yT, r.x + r.w, yT, t); line(xR, r.y, xR, r.y + r.h, rt); line(r.x, yB, r.x + r.w, yB, b); line(xL, r.y, xL, r.y + r.h, l);
      if (t.st === 'double' && t.w) { /* drawn as one line */ }
    };
    const picture = async (el, cs) => {
      const r = at(el.getBoundingClientRect()); if (!el.naturalWidth || !r.w || !r.h) return;
      const k = Math.min(4, Math.max(1, el.naturalWidth / r.w)), c = document.createElement('canvas'); c.width = Math.round(r.w * k); c.height = Math.round(r.h * k);
      const x = c.getContext('2d'), rad = Math.min(c.width, c.height) * (/%/.test(cs.borderTopLeftRadius) ? Math.min(.5, parseFloat(cs.borderTopLeftRadius) / 100) : Math.min(.5, parseFloat(cs.borderTopLeftRadius) / this.U / Math.min(r.w, r.h) || 0));
      if (rad > .5) { x.beginPath(); x.roundRect(0, 0, c.width, c.height, rad); x.clip(); }
      const fit = cs.objectFit, a = c.width / el.naturalWidth, b = c.height / el.naturalHeight, s = fit === 'cover' ? Math.max(a, b) : fit === 'contain' ? Math.min(a, b) : 0, w = s ? el.naturalWidth * s : c.width, h = s ? el.naturalHeight * s : c.height;
      const px = parseFloat((cs.objectPosition || '50% 50%').split(' ')[0]) / 100, py = parseFloat((cs.objectPosition || '50% 50%').split(' ')[1]) / 100;
      x.drawImage(el, (c.width - w) * (Number.isFinite(px) ? px : .5), (c.height - h) * (Number.isFinite(py) ? py : .5), w, h);
      const solid = rad <= .5 && fit === 'cover', im = solid ? await share.doc.embedJpg(c.toDataURL('image/jpeg', .9)) : await share.doc.embedPng(c.toDataURL('image/png'));
      ops.push((p, H) => p.drawImage(im, { x: r.x, y: H - r.y - r.h, width: r.w, height: r.h }));
    };
    const drawing = el => {
      const r = at(el.getBoundingClientRect()), v = el.viewBox.baseVal; if (!r.w || !v?.width) return;
      let sx = r.w / v.width, sy = r.h / v.height, ox = r.x, oy = r.y;
      if (el.getAttribute('preserveAspectRatio') !== 'none') { const s = Math.min(sx, sy); ox += (r.w - v.width * s) / 2; oy += (r.h - v.height * s) / 2; sx = sy = s; }
      for (const c of el.querySelectorAll('path')) {
        const cs = getComputedStyle(c), fill = this.rgba(cs.fill), line = this.rgba(cs.stroke), o = { x: 0, y: 0 }; if (!fill && !line) continue;
        if (fill) { o.color = col(fill); o.opacity = fill.a * (parseFloat(cs.fillOpacity) || 1); } if (line) { o.borderColor = col(line); o.borderWidth = parseFloat(cs.strokeWidth) || 1; }
        ops.push((p, H) => { p.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(sx, 0, 0, sy, ox - v.x * sx, H - oy + v.y * sy)); p.drawSvgPath(c.getAttribute('d'), o); p.pushOperators(L.popGraphicsState()); });
      }
    };
    const range = document.createRange(), ctx = this.ctx ||= document.createElement('canvas').getContext('2d');
    const says = (node, cs) => {
      const raw = node.data; if (!raw.trim()) return;
      const c = this.rgba(cs.color); if (!c || cs.visibility === 'collapse') return;
      const up = cs.textTransform === 'uppercase', low = cs.textTransform === 'capitalize', gap = (parseFloat(cs.letterSpacing) || 0) / this.U, size = parseFloat(cs.fontSize) * ink / this.U;
      const r = { font: DocHtml.fontKey(cs.fontFamily) || 'sans', b: +cs.fontWeight >= 600, i: cs.fontStyle === 'italic', size: Math.round(size * 1000) / 1000, color: `#${[c.r, c.g, c.b].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}` };
      if (!share.fonts[r.font]) r.font = 'sans';
      const link = node.parentElement.closest('a[href]')?.href, font = DocPdf.font(share, r);
      ctx.font = DocPdf.cssFont(r, 100); const m = ctx.measureText('x'), rise = m.fontBoundingBoxAscent / (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent);
      const put = (a, b) => {                                     // letters a to b stand on one line
        while (a < b && /\s/.test(raw[a])) a++; while (b > a && /\s/.test(raw[b - 1])) b--; if (a >= b) return;
        range.setStart(node, a); range.setEnd(node, b);
        const whole = at(range.getBoundingClientRect()); let text = raw.slice(a, b).replace(/\s/g, ' '); if (up) text = text.toUpperCase(); else if (low) text = text.replace(/(^|\s)\S/g, x => x.toUpperCase());
        const base = whole.y + whole.h * rise, same = text.length === b - a, parts = DocPdf.parts(text, font); let i = a;
        for (const part of parts) {
          let x = whole.x; if (i > a && same) { range.setStart(node, i); range.setEnd(node, i + part.t.length); x = at(range.getBoundingClientRect()).x; } else if (i > a) x = whole.x + parts.slice(0, parts.indexOf(part)).reduce((s, q) => s + DocPdf.width(share, r, q) + gap * q.t.length, 0);
          i += part.t.length;
          if (part.latin) ops.push((p, H) => { if (gap) p.pushOperators(L.pushGraphicsState(), L.setCharacterSpacing(gap)); DocPdf.say(share, p, r, part.t, x, H - base); if (gap) p.pushOperators(L.popGraphicsState()); });
          else { const w = DocPdf.measureOther(r, part.t); DocPdf.glyph(share, r, part.t); ops.push((p, H) => DocPdf.stamp(share, p, r, part.t, x, H - base, w)); }
        }
        if (/underline|line-through/.test(cs.textDecorationLine)) { const y = base + (/underline/.test(cs.textDecorationLine) ? size * .13 : -size * .27); ops.push((p, H) => p.drawLine({ start: { x: whole.x, y: H - y }, end: { x: whole.x + whole.w, y: H - y }, thickness: Math.max(.4, size * .05), color: col(c) })); }
        if (link) ops.push((p, H, links) => links.push({ url: link, rect: [whole.x, H - whole.y - whole.h, whole.x + whole.w, H - whole.y] }));
      };
      range.selectNodeContents(node); const rects = [...range.getClientRects()].filter(q => q.width > 0); if (!rects.length) return;
      if (rects.every(q => Math.abs(q.top - rects[0].top) < q.height / 2)) return put(0, raw.length);
      // Several lines: word by word, and by letters where a long word was cut.
      let from = 0, top = null; const re = /\S+/g; let w;
      while ((w = re.exec(raw))) {
        range.setStart(node, w.index); range.setEnd(node, w.index + w[0].length); const q = [...range.getClientRects()].filter(z => z.width > 0); if (!q.length) continue;
        if (top !== null && Math.abs(q[0].top - top) > q[0].height / 2) { put(from, w.index); from = w.index; }
        top = q[0].top;
        if (q.at(-1).top - q[0].top > q[0].height / 2) for (let i = w.index + 1; i < w.index + w[0].length; i++) { range.setStart(node, i); range.setEnd(node, i + 1); const z = range.getBoundingClientRect(); if (z.width && Math.abs(z.top - top) > z.height / 2) { put(from, i); from = i; top = z.top; } }
      }
      put(from, raw.length);
    };
    const go = async el => {
      const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return;
      if (el.tagName === 'IMG') { box(el, cs); return picture(el, cs); }
      if (el.tagName.toLowerCase() === 'svg') return drawing(el);
      box(el, cs);
      // A name that stands in the side column is still the first thing a program should read.
      const kids = el.className === 'lf-cols' && root.matches('.t-side') ? [...el.childNodes].reverse() : el.childNodes;
      for (const n of kids) if (n.nodeType === 3) says(n, cs); else if (n.nodeType === 1) await go(n);
    };
    await go(root);
    return ops;
  },

  /** The pages as pictures, for a chat. */
  async pictures(bytes, wide = 1240) {
    const pdf = await PdfView.open(bytes.slice()), out = [];
    try { for (let i = 1; i <= pdf.numPages; i++) out.push((await PdfView.renderPage(pdf, i, { targetWidth: wide, own: true })).canvas); } finally { PdfView.close(pdf); }
    return out;
  }
};

Leaf.add(`
.lf-hidden { position: fixed; left: -99999px; top: 0; z-index: -1; pointer-events: none; }
.lf-seen { position: relative; overflow: hidden; background: #fff; }
.lf { position: relative; overflow: hidden; box-sizing: border-box; background: #fff; color: var(--ink); transform-origin: 0 0; text-align: left; font: 400 10t/1.4 sans-serif; font-family: var(--f); font-size: calc(var(--z, 1) * 10t); letter-spacing: 0; font-kerning: none; font-variant-ligatures: none; text-rendering: geometricPrecision; -webkit-text-size-adjust: none; overflow-wrap: break-word; }
.lf * { box-sizing: border-box; margin: 0; padding: 0; }
.lf :is(p, h1, h2, h3, div, span, b, i, a, small) { font-family: inherit; line-height: inherit; letter-spacing: inherit; }
.lf a { color: inherit; text-decoration: none; }
.lf svg { display: block; overflow: visible; }
.lf-over { position: absolute; inset: 0; }
.lf-top, .lf-cols { position: relative; }
.lf-foot { position: absolute; left: var(--mx, 48u); right: var(--mx, 48u); bottom: 18u; display: flex; justify-content: space-between; font-size: 7.5t; color: var(--q); }
.lf [data-blank] { background: rgba(255, 214, 102, .45); }
`);
