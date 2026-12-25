/* Fylunor — slides out of the app: as pictures, a PDF, or handouts.
 *
 * A slide is drawn by the browser, so what comes out is what was on the screen,
 * in any language. In a PDF the same words lie behind the picture unseen, so it
 * can still be searched, copied and read aloud.
 */

const PptxOut = {
  files: new Map(),
  async asData(url, type) {
    if (!this.files.has(url)) this.files.set(url, (async () => {
      const b = await (await fetch(url)).blob();
      return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(type ? r.result.replace(/^data:[^;]*/, `data:${type}`) : r.result); r.onerror = no; r.readAsDataURL(b); });
    })());
    return this.files.get(url);
  },
  /** The app's own fonts that a drawing uses, written into it. A picture cannot fetch them. */
  async fonts(el) {
    const html = el.innerHTML, text = el.textContent, bold = /font-weight:\s*700/.test(html), lean = /font-style:\s*italic/.test(html);
    let css = '';
    for (const x of DocFonts.each(k => html.includes(`Fy ${k}`))) {
      if ((x.kind === 'hi' && !/[\u0900-\u097F]/.test(text)) || (x.kind === 'te' && !/[\u0C00-\u0C7F]/.test(text)) || (/[bz]/.test(x.f) && !bold) || (/[iz]/.test(x.f) && !lean)) continue;
      css += `@font-face{${x.rule};src:url(${await this.asData(x.url, `font/${x.type}`)})}`;
    }
    return css;
  },
  /** A drawn slide as a canvas, `wide` pixels across. */
  async canvas(el, w, h, wide) {
    const k = wide / w, copy = el.cloneNode(true);
    for (const im of copy.querySelectorAll('img')) im.setAttribute('src', await this.asData(im.getAttribute('src')));
    const css = Pptx.CSS + await this.fonts(copy), H = Math.round(h * k);
    const style = document.createElement('style'); style.textContent = css; copy.prepend(style);
    copy.style.transform = `scale(${k})`; copy.style.transformOrigin = '0 0';
    const html = new XMLSerializer().serializeToString(copy).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${H}"><foreignObject x="0" y="0" width="${wide}" height="${H}">${html}</foreignObject></svg>`;
    const im = new Image(); im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; await im.decode();
    const c = Pic.canvas(wide, H), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, wide, H); g.drawImage(im, 0, 0);
    // Fonts inside a picture can miss the first drawing of it.
    if (css.includes('@font-face')) { await new Promise(r => setTimeout(r, 60)); g.fillRect(0, 0, wide, H); g.drawImage(im, 0, 0); }
    return c;
  },
  async slide(p, part, wide = 1920) { p.now = part; return this.canvas(p.draw(part), p.w, p.h, wide); },

  /** Every line of words in a drawn slide, and where it is. */
  lines(el) {
    const host = document.createElement('div'); host.style.cssText = 'position:fixed;left:-99999px;top:0;visibility:hidden'; host.append(el); document.body.append(host);
    const base = el.getBoundingClientRect(), out = [], r = document.createRange();
    for (const span of el.querySelectorAll('.ps-in span')) for (const n of span.childNodes) {
      if (n.nodeType !== 3 || !n.data.trim()) continue;
      const parts = n.data.match(/\S+\s*|\s+/g); let at = 0, now = null;
      for (const w of parts) {
        r.setStart(n, at); r.setEnd(n, at + w.trimEnd().length || at + 1); at += w.length;
        const b = r.getBoundingClientRect(); if (!b.width) continue;
        if (now && Math.abs(b.top - now.t) < b.height / 2) { now.text += w; now.x2 = b.right; } else { if (now) out.push(now); now = { text: w, x: b.left, x2: b.right, t: b.top, h: b.height }; }
      }
      if (now) out.push(now);
    }
    host.remove();
    return out.map(l => ({ text: l.text.trimEnd(), x: l.x - base.left, y: l.t - base.top, w: l.x2 - l.x, h: l.h }));
  },
  async page(doc, c) {
    const png = await canvasBlob(c, 'image/png'), jpg = png.size > 400000 ? await canvasBlob(c, 'image/jpeg', .92) : null;
    return jpg && jpg.size < png.size ? doc.embedJpg(await jpg.arrayBuffer()) : doc.embedPng(await png.arrayBuffer());
  },
  shown(p) { const s = p.slides.filter(x => !p.hidden(x)); return s.length ? s : p.slides; },

  async pdf(p, { onProgress } = {}) {
    const doc = await PDFLib.PDFDocument.create(), k = .75, list = this.shown(p);
    for (const [i, part] of list.entries()) {
      onProgress?.(i + 1, list.length);
      const im = await this.page(doc, await this.slide(p, part)), page = doc.addPage([p.w * k, p.h * k]);
      page.drawImage(im, { x: 0, y: 0, width: p.w * k, height: p.h * k });
      p.now = part;
      for (const l of this.lines(p.draw(part))) PdfWords.put(doc, page, l.text, l.x * k, (p.h - l.y - l.h * .8) * k, l.h * .8 * k, l.w * k);
    }
    return doc.save();
  },

  /** Several slides on a sheet of A4. At two and three there is room to write beside each. */
  async handout(p, per, { onProgress } = {}) {
    const { PDFDocument, rgb } = PDFLib, doc = await PDFDocument.create(), W = 595, H = 842, M = 36, gap = 16, side = per <= 3, cols = side ? 1 : 2, rows = per / cols, list = this.shown(p);
    const cw = (W - 2 * M - gap * (cols - 1)) / cols, ch = (H - 2 * M - gap * (rows - 1)) / rows, r = p.w / p.h, sw = Math.min(side ? cw * .6 : cw, ch * r), sh = sw / r;
    let page;
    for (const [i, part] of list.entries()) {
      onProgress?.(i + 1, list.length);
      const at = i % per; if (!at) page = doc.addPage([W, H]);
      const x = M + (at % cols) * (cw + gap) + (side ? 0 : (cw - sw) / 2), top = H - M - Math.floor(at / cols) * (ch + gap);
      page.drawImage(await this.page(doc, await this.slide(p, part, 1100)), { x, y: top - sh, width: sw, height: sh });
      page.drawRectangle({ x, y: top - sh, width: sw, height: sh, borderWidth: .7, borderColor: rgb(.75, .78, .78) });
      p.now = part; const z = sw / p.w;
      for (const l of this.lines(p.draw(part))) PdfWords.put(doc, page, l.text, x + l.x * z, top - (l.y + l.h * .8) * z, l.h * .8 * z, l.w * z);
      if (!side) continue;
      const nx = x + sw + 14, nw = W - M - nx; let y = top - 6; const say = p.notes(part).trim(), room = Math.floor(ch / 14) * 14;    // whole lines only
      if (say) {
        // Drawn like a slide is, so notes in any language print.
        const box = document.createElement('div'); box.className = 'ps'; box.style.cssText = `width:${nw * 2}px;height:${room * 2}px;background:#fff;overflow:hidden;font:20px/1.4 ${DocHtml.FONTS.calibri.css.replace(/"/g, "'")};color:#222;white-space:pre-wrap`; 
        const fit = t => { box.innerHTML = `<div class="ps-in"><span>${esc(t)}</span></div>`; return this.lines(box.cloneNode(true)); }, deep = l => Math.max(...l.map(q => q.y + q.h), 0) / 2;
        let lines = fit(say);
        if (deep(lines) > room - 5) {                      // more than the sheet has room for: as many words as fit, and a sign that there are more
          let lo = 0, hi = say.length;
          while (hi - lo > 8) { const mid = lo + hi >> 1; if (deep(fit(`${say.slice(0, mid)} …`)) > room - 5) hi = mid; else lo = mid; }
          lines = fit(`${say.slice(0, lo).replace(/\s+\S*$/, '')} …`);
        }
        const tall = Math.min(room, deep(lines) + 4);
        page.drawImage(await this.page(doc, await this.canvas(box, nw * 2, room * 2, Math.round(nw * 4))), { x: nx, y: top - room, width: nw, height: room });
        for (const l of lines) if (l.y < room * 2) PdfWords.put(doc, page, l.text, nx + l.x / 2, top - (l.y + l.h * .8) / 2, l.h * .4, l.w / 2);
        y -= tall;
      }
      for (y -= 14; y > top - sh; y -= 18) page.drawLine({ start: { x: nx, y }, end: { x: W - M, y }, thickness: .5, color: rgb(.82, .84, .84) });
    }
    return doc.save();
  },

  /* ---------- a saved presentation, for the rest of the app ----------
     Older ones are Fylunor's own list of slides; those from now on are .pptx. */
  async open(blob) {
    if (typeof blob === 'string') return PptxNew.fromDeck(parseDeck(blob));
    const h = new Uint8Array(await blob.slice(0, 2).arrayBuffer());
    return h[0] === 0x50 && h[1] === 0x4B ? Pptx.open(blob) : PptxNew.fromDeck(parseDeck(await blob.text()));
  },
  /** The words of each slide: [{ title, body: [], notes }]. A slide that is only a picture has its words in the notes. */
  async words(blob) { const p = await this.open(blob); try { return p.slides.map(s => ({ ...p.readSlide(s), notes: p.notes(s).trim() })); } finally { p.close(); } },
  async toPdf(blob) { const p = await this.open(blob); try { return await this.pdf(p); } finally { p.close(); } }
};
