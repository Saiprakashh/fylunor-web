/* Fylunor — a spreadsheet as a file: Excel, PDF or CSV.
 *
 * The PDF is drawn from the same sheet the screen shows: colours, lines, joined
 * cells, folded words, colour rules, ticks and charts. What is hidden stays out.
 */
const SheetOut = {
  base: name => name.replace(/\.(csv|xlsx?|ods)$/i, ''),
  ask(name, raw, formulas) {
    Sheet.open(`<div id="so-all"><h2 id="sheet-title">Save a copy</h2><p class="sheet-sub">${esc(this.base(name))}</p>
      <div class="ds-formats">${[['xlsx', 'Excel', 'Everything'], ['pdf', 'PDF', 'To print or send'], ['csv', 'CSV', 'Values only']].map(([v, a, b]) => `<button type="button" data-so="${v}"><b>${a}</b><span>${b}</span></button>`).join('')}</div></div>`);
    $('#so-all').onclick = async e => {
      const v = e.target.closest('[data-so]')?.dataset.so; if (!v) return;
      if (v === 'pdf') return this.askPdf(name, raw, formulas);
      Sheet.close(); this.give(v, name, raw, formulas);
    };
  },
  async give(kind, name, raw, formulas, opt) { try { const f = await this.make(kind, name, raw, formulas, opt); downloadBlob(f.blob, f.name); } catch (err) { console.error(err); toast('That could not be saved: ' + err.message); } },
  askPdf(name, raw, formulas) {
    const o = { side: '', lines: true, fit: true, count: true };
    Sheet.open(`<div id="so-pdf" class="sh-pop"><h2 id="sheet-title">Save as PDF</h2><p class="sheet-sub">${esc(this.base(name))}</p>
      <p class="dp-label">Paper</p><div class="dp-seg" id="so-side">${[['', 'What fits'], ['up', 'Upright'], ['wide', 'Sideways']].map(([v, l]) => `<button type="button" data-v="${v}">${l}</button>`).join('')}</div>
      ${[['fit', 'All columns on one page'], ['lines', 'Lines between the cells'], ['count', 'Page numbers']].map(([k, l]) => `<label class="sh-switch"><input type="checkbox" data-o="${k}" checked><span>${l}</span></label>`).join('')}
      <div class="ds-go"><button type="button" class="btn btn-primary" data-go>Save PDF</button><button type="button" class="btn btn-ghost" data-act="close-sheet">Cancel</button></div></div>`);
    const tune = () => $$('#so-side button').forEach(b => { const on = b.dataset.v === o.side; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); tune();
    $('#so-pdf').onchange = e => { if (e.target.dataset.o) o[e.target.dataset.o] = e.target.checked; };
    $('#so-pdf').onclick = e => { const b = e.target.closest('#so-side button'); if (b) { o.side = b.dataset.v; return tune(); } if (e.target.closest('[data-go]')) { Sheet.close(); this.give('pdf', name, raw, formulas, o); } };
  },
  async make(kind, name, raw, formulas, opt) {
    const base = this.base(name);
    if (kind === 'xlsx') return { blob: (await Office.xlsx(raw, { formulas, sheetName: base })).blob, name: `${base}.xlsx` };
    if (kind === 'csv') return { blob: new Blob(['\uFEFF' + SheetBook.plain(raw)], { type: 'text/csv' }), name: `${base}.csv` };
    return { blob: await this.pdf(base, raw, formulas, opt), name: `${base}.pdf` };
  },

  /** @param opt { side: '' | 'up' | 'wide', fit: every column on one page, lines, count: page numbers } */
  async pdf(title, raw, formulas, opt = {}) {
    const { side = '', fit = false, lines = true, count = false } = opt, L = PdfOps.lib, doc = await L.PDFDocument.create(), book = SheetBook.open(raw, formulas), was = SheetCalc.book; doc.setTitle(title);
    const font = await doc.embedFont(L.StandardFonts.Helvetica), bold = await doc.embedFont(L.StandardFonts.HelveticaBold), pics = new Map(), known = new Map(), m = 32;
    const rgb = h => L.rgb(...[1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)), plain = t => { let ok = known.get(t); if (ok === undefined) { try { font.encodeText(t); ok = true; } catch { ok = false; } known.set(t, ok); } return ok; };
    const span = (t, size, b) => plain(t) ? (b ? bold : font).widthOfTextAtSize(t, size) : PdfMark.measure({ text: t, size }).w;
    const cut = (t, size, b, room) => { if (span(t, size, b) <= room) return t; const c = [...new Intl.Segmenter().segment(t)].map(x => x.segment); while (c.length > 1 && span(c.join('') + '…', size, b) > room) c.pop(); return c.join('').trimEnd() + '…'; };
    const fold = (t, size, b, room) => { const out = []; for (const p of t.split('\n')) { let line = ''; for (const word of p.split(/(?<=[\s-])/)) { if (!line || span((line + word).trimEnd(), size, b) <= room) line += word; else { out.push(line.trimEnd()); line = word; } while (span(line.trimEnd(), size, b) > room && line.length > 1) { let n = line.length - 1; while (n > 1 && span(line.slice(0, n), size, b) > room) n--; out.push(line.slice(0, n)); line = line.slice(n); } } out.push(line.trimEnd()); } return out; };
    const write = async (page, t, x, y, size, b, ink) => {
      if (plain(t)) return page.drawText(t, { x, y, size, font: b ? bold : font, color: rgb(ink) });
      const key = [t, size, ink].join('|'); let p = pics.get(key); if (!p) pics.set(key, p = await PdfMark.picture(doc, [t], size, ink));
      page.drawImage(p.image, { x, y: y - p.h + size * .95, width: p.w, height: p.h }); PdfWords.put(doc, page, t, x, y, size, p.w - 1);
    };
    SheetCalc.use(book);
    try {
      for (let s = 0; s < book.sheets.length; s++) {
        const sheet = book.sheets[s], [w, h] = SheetCalc.size(sheet), offR = new Set(sheet.hideR || []), offC = new Set(sheet.hideC || []), J = SheetMarks.joined(sheet), shown = book.sheets.filter(x => !x.off).length;
        if (sheet.off || (!w && !sheet.charts?.length)) continue;
        const cols = Array.from({ length: w }, (_, c) => c).filter(c => !offC.has(c)), wide = Array.from({ length: w }, (_, c) => offC.has(c) ? 0 : (sheet.width[colName(c)] || 96) * .75), all = wide.reduce((a, b) => a + b, 0);
        const on = side ? side === 'wide' : all > 530, W = on ? 841.9 : 595.3, HH = on ? 595.3 : 841.9, foot = m + (count ? 10 : 0), k = Math.max(fit ? .3 : .5, Math.min(1, (W - 2 * m) / (all || 1)));
        const text = (ref, c, r) => { const v = SheetCalc.value(ref, s); return typeof v === 'boolean' && SheetMarks.check(sheet, c, r)?.k === 'tick' ? '' : String(SheetCalc.show(ref, s)); };
        /* How tall each row is: as set, or as the words folded in it need. */
        const tall = new Map(), high = r => { let v = tall.get(r); if (v !== undefined) return v; if (offR.has(r)) v = 0; else if (sheet.height?.[r]) v = sheet.height[r] * .75 * k; else { v = 18 * k; for (const c of cols) { const ref = refOf(c, r), st = sheet.style[ref]; if (!st || (!st.w && !(st.fs > 12)) || J?.over.has(ref)) continue; const t = text(ref, c, r); if (!t) continue; const b = J?.box.get(ref); if (b && b.r1 > b.r0) continue; const size = 9 * k * (st.fs || 11) / 11, room = (b ? wide.slice(b.c0, b.c1 + 1).reduce((x, y) => x + y, 0) : wide[c]) * k - 6; v = Math.max(v, (st.w ? fold(t, size, st.b, room).length : 1) * size * 1.27 + 8 * k); } } v = Math.min(v, HH - 2 * m - 80); tall.set(r, v); return v; };
        // Too wide even when made smaller: the rest of the columns go on more pages.
        const groups = []; let g = [], x = 0;
        for (const c of cols) { if (g.length && x + wide[c] * k > W - 2 * m + .5) { groups.push(g); g = []; x = 0; } g.push(c); x += wide[c] * k; } if (g.length) groups.push(g);
        let page, y, rims = [];
        const seal = () => { for (const [a, b, t] of rims) page.drawLine({ start: a, end: b, thickness: t ? 1.4 : .7, color: t ? L.rgb(.08, .13, .12) : L.rgb(.3, .37, .36) }); rims = []; };
        const leaf = async first => { if (page) seal(); page = doc.addPage([W, HH]); y = HH - m; if (first) { await write(page, cut(shown > 1 ? sheet.name : title, 13, true, W - 2 * m), m, y - 10, 13, true, '#111111'); y -= 26; } };
        for (const cs of groups) {
          const head = Math.max(sheet.frozen[0], !sheet.frozen[0] && sheet.style.A1?.b ? 1 : 0), repeat = head <= 3 ? [...Array(head).keys()] : [head - 1];
          const draw = async r => {
            const rh = high(r); if (!rh) return; let at = m, done = -1;
            for (const [i, c] of cs.entries()) {
              const own = wide[c] * k, ref = refOf(c, r), x0 = at; at += own; if (i <= done) continue;
              const over = J?.over.get(ref), box = J?.box.get(over || ref); if (over && !(box.r0 === r && cs[0] === c && box.c0 < c) ) continue;
              let cw = own, ch = rh; if (box) { cw = cs.filter(q => q >= c && q <= box.c1).reduce((a, q) => a + wide[q] * k, 0); ch = 0; for (let q = r; q <= box.r1; q++) ch += high(q); ch = Math.min(ch, y - foot + 4); }
              const st = sheet.style[ref] || {}, rule = SheetMarks.look(sheet, ref, c, r, s), said = over ? '' : text(ref, c, r), v = SheetCalc.value(ref, s), size = 9 * k * (st.fs || 11) / 11, b = st.b || rule?.b, ink = rule?.c || st.c || '#142121', bg = rule?.bg || st.bg;
              /* Words too long for their cell run on over the empty ones beside it, as on the screen. */
              if (said && !box && !st.w && typeof v === 'string' && (!st.al || st.al === 'l')) { const need = span(said.replace(/\s*\n\s*/g, ' '), size, b); for (done = i; need > cw - 6 && done + 1 < cs.length; done++) { const next = refOf(cs[done + 1], r); if (text(next, cs[done + 1], r) || sheet.style[next]?.bg || J?.over.has(next) || J?.box.has(next)) break; cw += wide[cs[done + 1]] * k; } }
              if (bg) page.drawRectangle({ x: x0, y: y - ch, width: box ? cw : own, height: ch, color: rgb(bg) });
              if (rule?.bar) page.drawRectangle({ x: x0 + 1, y: y - ch + 1.5, width: Math.max(0, (own - 2) * rule.bar[0] / 100), height: ch - 3, color: rgb(rule.bar[1]) });
              if (lines) page.drawRectangle({ x: x0, y: y - ch, width: cw, height: ch, borderWidth: .4, borderColor: L.rgb(.78, .84, .83) });
              if (st.bd) { const T = q => st.bd.includes(q.toUpperCase()), has = q => st.bd.toLowerCase().includes(q), p = (a, z) => ({ x: a, y: z }), x1 = x0 + (box ? cw : own), y1 = y - ch; if (has('t')) rims.push([p(x0, y), p(x1, y), T('t')]); if (has('b')) rims.push([p(x0, y1), p(x1, y1), T('b')]); if (has('l')) rims.push([p(x0, y), p(x0, y1), T('l')]); if (has('r')) rims.push([p(x1, y), p(x1, y1), T('r')]); }
              if (typeof v === 'boolean' && !said && !over) { const z = 9 * k, a = x0 + (cw - z) / 2, q = y - ch / 2 - z / 2; page.drawRectangle({ x: a, y: q, width: z, height: z, borderWidth: .8, borderColor: rgb('#0B6157'), ...(v && { color: rgb('#0B7A6B') }) }); if (v) for (const [p1, p2] of [[[.2, .5], [.42, .25]], [[.42, .25], [.82, .75]]]) page.drawLine({ start: { x: a + z * p1[0], y: q + z * p1[1] }, end: { x: a + z * p2[0], y: q + z * p2[1] }, thickness: 1.1 * k, color: rgb('#FFFFFF') }); }
              if (!said) continue;
              const list = st.w ? fold(said, size, b, cw - 6) : [cut(said.replace(/\s*\n\s*/g, ' '), size, b, cw - 6)], lh = size * 1.27, room = Math.max(1, Math.floor((ch - 2) / lh)), use = list.slice(0, room), al = st.al || (typeof v === 'number' || v instanceof XDate || (st.nf in SheetDate.LOOKS && v !== null) ? 'r' : typeof v === 'boolean' ? 'c' : 'l'), top = st.va === 't' ? y - 4 * k : st.va === 'b' ? y - ch + use.length * lh + 4 * k : y - (ch - use.length * lh) / 2;
              for (const [n, t] of use.entries()) { if (!t) continue; const tw = span(t, size, b), tx = al === 'r' ? x0 + cw - 3 - tw : al === 'c' ? x0 + (cw - tw) / 2 : x0 + 3, ty = top - n * lh - size * .98; await write(page, t, tx, ty, size, b, ink); for (const [z, go] of [[-.12, st.u], [.28, st.st || rule?.st]]) if (go) page.drawLine({ start: { x: tx, y: ty + size * z }, end: { x: tx + tw, y: ty + size * z }, thickness: size * .06, color: rgb(ink) }); }
            }
            y -= rh;
          };
          await leaf(true);
          for (let r = 0; r < h; r++) {
            const rh = high(r); if (!rh) continue; let need = rh; if (J) for (const c of cs) { const b = J.box.get(refOf(c, r)); if (b?.r1 > r) { let t = 0; for (let q = r; q <= b.r1; q++) t += high(q); if (t < HH - 2 * m - 60) need = Math.max(need, t); } }
            if (y - need < foot) { await leaf(false); if (r >= head) for (const q of repeat) await draw(q); } await draw(r);
          }
        }
        /* Charts come after the table, side by side when they fit. */
        let cx = m, line = 0; if (sheet.charts?.length && !page) await leaf(true); if (page) y -= 14;
        for (const c of sheet.charts || []) { const o = SheetMarks.chart(c); if (DocChart.empty(o)) continue; const z = Math.min(1, (W - 2 * m) / (c.w * .82)), a = c.w * .82 * z, b = c.h * .82 * z; if (cx > m && cx + a > W - m) { cx = m; y -= line + 12; line = 0; } if (y - b < foot) { await leaf(false); cx = m; line = 0; } page.drawImage(await doc.embedPng(await (await this.picture(o, a, b, 3)).arrayBuffer()), { x: cx, y: y - b, width: a, height: b }); page.drawRectangle({ x: cx, y: y - b, width: a, height: b, borderWidth: .5, borderColor: L.rgb(.78, .84, .83) }); cx += a + 12; line = Math.max(line, b); }
        if (page) seal();
      }
      const n = doc.getPageCount(); if (!n) throw new Error('the sheet is empty');
      if (count && n > 1) doc.getPages().forEach((p, i) => { const t = `${i + 1} of ${n}`; p.drawText(t, { x: (p.getWidth() - font.widthOfTextAtSize(t, 8)) / 2, y: 20, size: 8, font, color: L.rgb(.35, .42, .41) }); });
      return new Blob([await doc.save()], { type: 'application/pdf' });
    } finally { if (was) SheetCalc.use(was); }
  },

  /** A chart as a picture, on white. @returns a PNG */
  async picture(o, w, h, k) {
    const svg = DocChart.svg(o, w, h, 'sans').replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" width="${w * k}" height="${h * k}" font-family="Manrope, 'Noto Sans', 'Nirmala UI', sans-serif" `), c = document.createElement('canvas'), g = c.getContext('2d'), pic = new Image();
    c.width = Math.round(w * k); c.height = Math.round(h * k); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    pic.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; await pic.decode(); g.drawImage(pic, 0, 0, c.width, c.height); return canvasBlob(c, 'image/png');
  }
};
