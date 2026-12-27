/* Fylunor — changing a PowerPoint file.
 *
 * Every change here is made to the file's own XML, in the part it belongs to,
 * and nothing else in the file is rewritten. PowerPoint is strict about the
 * order things come in, so `put` places each piece where the format says.
 */

const PtOrder = {
  rPr: ['ln', 'noFill', 'solidFill', 'gradFill', 'blipFill', 'pattFill', 'grpFill', 'effectLst', 'effectDag', 'highlight', 'uLnTx', 'uLn', 'uFillTx', 'uFill', 'latin', 'ea', 'cs', 'sym', 'hlinkClick', 'hlinkMouseOver', 'rtl', 'extLst'],
  pPr: ['lnSpc', 'spcBef', 'spcAft', 'buClrTx', 'buClr', 'buSzTx', 'buSzPct', 'buSzPts', 'buFontTx', 'buFont', 'buNone', 'buAutoNum', 'buChar', 'buBlip', 'tabLst', 'defRPr', 'extLst'],
  spPr: ['xfrm', 'custGeom', 'prstGeom', 'noFill', 'solidFill', 'gradFill', 'blipFill', 'pattFill', 'grpFill', 'ln', 'effectLst', 'effectDag', 'scene3d', 'sp3d', 'extLst'],
  ln: ['noFill', 'solidFill', 'gradFill', 'pattFill', 'prstDash', 'custDash', 'round', 'bevel', 'miter', 'headEnd', 'tailEnd', 'extLst'],
  tcPr: ['lnL', 'lnR', 'lnT', 'lnB', 'lnTlToBr', 'lnBlToTr', 'cell3D', 'noFill', 'solidFill', 'gradFill', 'blipFill', 'pattFill', 'grpFill', 'headers', 'extLst'],
  bodyPr: ['prstTxWarp', 'noAutofit', 'normAutofit', 'spAutoFit', 'scene3d', 'sp3d', 'flatTx', 'extLst'],
  sld: ['cSld', 'clrMapOvr', 'AlternateContent', 'transition', 'timing', 'extLst']
};
const PtFills = ['noFill', 'solidFill', 'gradFill', 'blipFill', 'pattFill', 'grpFill'];

Object.assign(Pptx.prototype, {
  /* ================= small helpers ================= */
  /** An element from `a:name`, with its attributes and what is inside. */
  el(doc, name, attrs = {}, ...inside) {
    const [p, n] = name.includes(':') ? name.split(':') : ['a', name], e = doc.createElementNS(PtNS[p], `${p}:${n}`);
    for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined) k.startsWith('r:') ? e.setAttributeNS(PtNS.r, k, v) : e.setAttribute(k, v);
    e.append(...inside.filter(Boolean));
    return e;
  },
  /** Put `kid` into `box` where the order says it goes, in place of `out`. */
  put(box, kid, order, out = [kid?.localName]) {
    for (const k of PtKids(box)) if (out.includes(k.localName)) k.remove();
    if (!kid) return null;
    const at = order.indexOf(kid.localName), next = PtKids(box).find(k => order.indexOf(k.localName) > at);
    box.insertBefore(kid, next || null);
    return kid;
  },
  frag(doc, xml) {
    const d = new DOMParser().parseFromString(`<x xmlns:a="${PtNS.a}" xmlns:p="${PtNS.p}" xmlns:r="${PtNS.r}">${xml}</x>`, 'application/xml');
    if (d.querySelector('parsererror')) throw new Error('That could not be added.');
    return doc.importNode(d.documentElement.firstElementChild, true);
  },
  solid(doc, hex) { return hex ? this.el(doc, 'solidFill', {}, this.el(doc, 'srgbClr', { val: hex.replace('#', '').toUpperCase() })) : this.el(doc, 'noFill'); },
  nv(e) { return PtKid(PtKids(e).find(k => /^nv/.test(k.localName)), 'cNvPr'); },
  id(e) { return this.nv(e)?.getAttribute('id'); },
  freeId(slide) { return Math.max(1, ...PtDeep(this.xml(slide), 'cNvPr').map(e => PtNum(e, 'id'))) + 1; },
  spPr(e) {
    let p = PtKid(e, 'spPr', 'grpSpPr');
    if (!p) { p = this.el(e.ownerDocument, 'p:spPr'); PtKids(e)[0].after(p); }
    return p;
  },

  /* ================= place and size ================= */
  /** `b` is { x, y, w, h, rot } in the units the thing is measured in. */
  place(t, b) {
    const e = t.e, doc = e.ownerDocument, u = n => Math.round(n * PX), frame = e.localName === 'graphicFrame';
    const host = frame ? e : this.spPr(e);
    let x = PtKid(host, 'xfrm'); const was = 'w' in b || 'h' in b ? this.drawnAt(e) : 0;
    if (!x) { x = this.el(doc, 'a:xfrm', {}, this.el(doc, 'off', { x: u(t.x), y: u(t.y) }), this.el(doc, 'ext', { cx: u(t.w), cy: u(t.h) })); this.put(host, x, PtOrder.spPr); if (t.rot) x.setAttribute('rot', Math.round(t.rot * 60000)); }
    const off = PtKid(x, 'off'), ext = PtKid(x, 'ext');
    if ('x' in b) off.setAttribute('x', u(b.x)); if ('y' in b) off.setAttribute('y', u(b.y));
    if (frame && e.getElementsByTagNameNS('*', 'tbl')[0] && ('w' in b || 'h' in b)) this.scaleTable(e, 'w' in b ? b.w / t.w : 1, 'h' in b ? b.h / t.h : 1);
    if ('w' in b) ext.setAttribute('cx', Math.max(0, u(b.w))); if ('h' in b) ext.setAttribute('cy', Math.max(0, u(b.h)));
    if ('rot' in b) { const r = ((b.rot % 360) + 360) % 360; r ? x.setAttribute('rot', Math.round(r * 60000)) : x.removeAttribute('rot'); }
    if ('fh' in b) b.fh ? x.setAttribute('flipH', 1) : x.removeAttribute('flipH');
    if ('fv' in b) b.fv ? x.setAttribute('flipV', 1) : x.removeAttribute('flipV');
    if (was) { const k = this.drawnAt(e) / was; if (k > 0 && Math.abs(k - 1) > .001) for (const r of [...PtDeep(e, 'rPr'), ...PtDeep(e, 'endParaRPr')]) if (r.hasAttribute('sz')) r.setAttribute('sz', Math.max(400, Math.round(PtNum(r, 'sz') * k))); }
    Object.assign(t, b);
    this.keep(t.part);
  },
  scaleTable(e, kx, ky) {
    for (const c of PtDeep(e, 'gridCol')) c.setAttribute('w', Math.round(PtNum(c, 'w') * kx));
    for (const r of PtDeep(e, 'tr')) r.setAttribute('h', Math.round(PtNum(r, 'h') * ky));
  },
  /** Take things off the slide, and any animation that was waiting for them. */
  remove(t) {
    const id = this.id(t.e);
    let top = t.e; while (/^(Choice|Fallback|AlternateContent)$/.test(top.parentNode.localName)) top = top.parentNode;
    top.remove();
    this.unstep(t.part, id);
    this.keep(t.part);
  },
  order(t, how) {
    let top = t.e; while (/^(Choice|Fallback|AlternateContent)$/.test(top.parentNode.localName)) top = top.parentNode;
    const is = n => n && /^(sp|pic|graphicFrame|grpSp|cxnSp|AlternateContent)$/.test(n.localName), box = top.parentNode, all = PtKids(box).filter(is), at = all.indexOf(top);
    if (how === 'front') { const last = all[all.length - 1]; if (last !== top) last.after(top); }
    else if (how === 'back') { if (at) all[0].before(top); }
    else if (how === 'up') all[at + 1]?.after(top);
    else if (at) all[at - 1].before(top);
    this.keep(t.part);
  },

  /* ================= adding ================= */
  add(slide, xml) {
    const doc = this.xml(slide), e = this.frag(doc, xml), tree = Pptx.tree(doc), ext = PtKid(tree, 'extLst');
    tree.insertBefore(e, ext);
    let id = this.freeId(slide);
    for (const n of PtDeep(e, 'cNvPr').concat(e.localName === 'cNvPr' ? [e] : [])) n.setAttribute('id', id++);
    this.keep(slide);
    return e;
  },
  xf(b, tag = 'a:xfrm') { const u = n => Math.round(n * PX); return `<${tag}${b.rot ? ` rot="${Math.round(b.rot * 60000)}"` : ''}><a:off x="${u(b.x)}" y="${u(b.y)}"/><a:ext cx="${u(b.w)}" cy="${u(b.h)}"/></${tag}>`; },
  addText(slide, b, { sz = 24, text = '', bold = false, align = 'l' } = {}) {
    return this.add(slide, `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Text box"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${this.xf(b)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" rtlCol="0"><a:spAutoFit/></a:bodyPr><a:lstStyle/><a:p><a:pPr algn="${align}"/>${text ? `<a:r><a:rPr lang="en-IN" sz="${sz * 100}"${bold ? ' b="1"' : ''}/><a:t>${esc(text)}</a:t></a:r>` : ''}<a:endParaRPr lang="en-IN" sz="${sz * 100}"${bold ? ' b="1"' : ''}/></a:p></p:txBody></p:sp>`);
  },
  addShape(slide, kind, b) {
    if (/^(line|arrow|both)$/.test(kind)) return this.add(slide, `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="2" name="Line"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr>${this.xf(b)}<a:prstGeom prst="line"><a:avLst/></a:prstGeom><a:ln w="38100"><a:solidFill><a:schemeClr val="accent1"/></a:solidFill>${kind === 'both' ? '<a:headEnd type="triangle"/>' : ''}${kind !== 'line' ? '<a:tailEnd type="triangle"/>' : ''}</a:ln></p:spPr></p:cxnSp>`);
    return this.add(slide, `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Shape"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${this.xf(b)}<a:prstGeom prst="${kind}"><a:avLst/></a:prstGeom><a:solidFill><a:schemeClr val="accent1"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr><p:txBody><a:bodyPr rtlCol="0" anchor="ctr"/><a:lstStyle/><a:p><a:pPr algn="ctr"/><a:endParaRPr lang="en-IN" sz="1800"><a:solidFill><a:schemeClr val="bg1"/></a:solidFill></a:endParaRPr></a:p></p:txBody></p:sp>`);
  },
  /** Bytes of a picture into the file. @returns the id this slide knows it by */
  async media(part, blob) {
    const type = blob.type || 'image/png', ext = Object.keys(Pptx.IMG).find(k => Pptx.IMG[k] === type) || 'png', bytes = new Uint8Array(await blob.arrayBuffer());
    let name = [...this.parts].find(([k, v]) => k.startsWith('ppt/media/') && v instanceof Uint8Array && v.length === bytes.length && v.every((x, i) => x === bytes[i]))?.[0];
    if (!name) { name = this.free('ppt/media/image', ext); this.parts.set(name, bytes); this.typed(name, type); }
    return this.link(part, 'image', name);
  },
  async addPicture(slide, blob, b, name = 'Picture') {
    const id = await this.media(slide, blob);
    return this.add(slide, `<p:pic><p:nvPicPr><p:cNvPr id="2" name="${esc(name)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${this.xf(b)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`);
  },
  async swapPicture(t, blob) {
    const id = await this.media(t.part, blob), bf = PtKid(t.e, 'blipFill');
    PtKid(bf, 'blip').setAttributeNS(PtNS.r, 'r:embed', id);
    for (const k of PtKids(PtKid(bf, 'blip'), 'extLst')) k.remove();
    PtKid(bf, 'srcRect')?.remove();
    this.keep(t.part);
  },
  /** Show the middle of a picture, cut to `ratio` (wide over tall), or 0 for all of it. */
  cropPicture(t, ratio, real) {
    const bf = PtKid(t.e, 'blipFill'), doc = t.e.ownerDocument;
    PtKid(bf, 'srcRect')?.remove();
    const was = real.w / real.h, r = ratio || was;
    if (ratio) {
      const cut = r < was ? { l: (1 - r / was) / 2, t: 0 } : { l: 0, t: (1 - was / r) / 2 }, n = v => Math.round(v * 1e5) || null;
      PtKid(bf, 'blip').after(this.el(doc, 'srcRect', { l: n(cut.l), r: n(cut.l), t: n(cut.t), b: n(cut.t) }));
    }
    const h = t.w / r; this.place(t, { y: t.y + (t.h - h) / 2, h });
  },
  addTable(slide, rows, cols, b, values = []) {
    const w = Math.round(b.w * PX / cols), h = Math.round(b.h * PX / rows), cell = (r, c) => { const v = values[r]?.[c] ?? ''; return `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/><a:p>${v !== '' ? `<a:r><a:rPr lang="en-IN" sz="1600"/><a:t>${esc(v)}</a:t></a:r>` : ''}<a:endParaRPr lang="en-IN" sz="1600"/></a:p></a:txBody><a:tcPr anchor="ctr"/></a:tc>`; };
    this.tableStyle();
    return this.add(slide, `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="2" name="Table"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>${this.xf(b, 'p:xfrm')}<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"><a:tableStyleId>${Pptx.TABLE}</a:tableStyleId></a:tblPr><a:tblGrid>${`<a:gridCol w="${w}"/>`.repeat(cols)}</a:tblGrid>${Array.from({ length: rows }, (_, r) => `<a:tr h="${h}">${Array.from({ length: cols }, (_, c) => cell(r, c)).join('')}</a:tr>`).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`);
  },
  /** PowerPoint's own first table style, told to a file that does not have it. */
  tableStyle() {
    const file = 'ppt/tableStyles.xml';
    if (!this.parts.has(file)) { this.parts.set(file, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<a:tblStyleLst xmlns:a="${PtNS.a}" def="${Pptx.TABLE}"/>`); this.typed(file, 'application/vnd.openxmlformats-officedocument.presentationml.tableStyles+xml'); this.link('ppt/presentation.xml', 'tableStyles', file); }
    const x = this.xml(file);
    if (PtDeep(x, 'tblStyle').some(s => s.getAttribute('styleId') === Pptx.TABLE)) return;
    const ln = n => `<a:${n}><a:ln w="12700" cmpd="sng"><a:solidFill><a:schemeClr val="lt1"/></a:solidFill></a:ln></a:${n}>`, fill = (c, t) => `<a:fill><a:solidFill><a:schemeClr val="${c}">${t ? `<a:tint val="${t}"/>` : ''}</a:schemeClr></a:solidFill></a:fill>`;
    const strong = (n, edge) => `<a:${n}><a:tcTxStyle b="on"><a:fontRef idx="minor"><a:prstClr val="black"/></a:fontRef><a:schemeClr val="lt1"/></a:tcTxStyle><a:tcStyle><a:tcBdr>${edge}</a:tcBdr>${fill('accent1')}</a:tcStyle></a:${n}>`;
    x.documentElement.append(this.frag(x, `<a:tblStyle styleId="${Pptx.TABLE}" styleName="Medium Style 2 - Accent 1"><a:wholeTbl><a:tcTxStyle><a:fontRef idx="minor"><a:prstClr val="black"/></a:fontRef><a:schemeClr val="dk1"/></a:tcTxStyle><a:tcStyle><a:tcBdr>${['left', 'right', 'top', 'bottom', 'insideH', 'insideV'].map(ln).join('')}</a:tcBdr>${fill('accent1', 20000)}</a:tcStyle></a:wholeTbl><a:band1H><a:tcStyle><a:tcBdr/>${fill('accent1', 40000)}</a:tcStyle></a:band1H><a:band2H><a:tcStyle><a:tcBdr/></a:tcStyle></a:band2H><a:band1V><a:tcStyle><a:tcBdr/>${fill('accent1', 40000)}</a:tcStyle></a:band1V><a:band2V><a:tcStyle><a:tcBdr/></a:tcStyle></a:band2V>${strong('lastCol', '')}${strong('firstCol', '')}${strong('lastRow', '<a:top><a:ln w="38100" cmpd="sng"><a:solidFill><a:schemeClr val="lt1"/></a:solidFill></a:ln></a:top>')}${strong('firstRow', '<a:bottom><a:ln w="38100" cmpd="sng"><a:solidFill><a:schemeClr val="lt1"/></a:solidFill></a:ln></a:bottom>')}</a:tblStyle>`));
    this.keep(file);
  },
  /** Add or take away a row or a column, next to the cell at r, c. */
  tableDo(t, what, r = 0, c = 0) {
    const tbl = PtDeep(t.e, 'tbl')[0], rows = PtKids(tbl, 'tr'), grid = PtKid(tbl, 'tblGrid'), cols = PtKids(grid, 'gridCol'), blank = tc => { for (const n of ['gridSpan', 'rowSpan', 'hMerge', 'vMerge']) tc.removeAttribute(n); const ps = PtDeep(tc, 'p'); ps.slice(1).forEach(p => p.remove()); for (const k of PtKids(ps[0], 'r', 'br', 'fld')) k.remove(); return tc; };
    const merged = PtDeep(tbl, 'tc').some(tc => ['gridSpan', 'rowSpan'].some(n => PtNum(tc, n, 1) > 1));
    let size = {};
    if (what === 'row' || what === 'rowup') { const n = rows[r].cloneNode(true); PtKids(n, 'tc').forEach(blank); what === 'row' ? rows[r].after(n) : rows[r].before(n); size = { h: t.h + PtNum(n, 'h') / PX }; }
    else if (what === 'norow') { if (rows.length === 1) return false; size = { h: t.h - PtNum(rows[r], 'h') / PX }; rows[r].remove(); }
    else {
      if (merged) throw new Error('This table has joined cells, so its columns cannot be changed here.');
      if (what === 'col') { const g = cols[c].cloneNode(true); for (const k of PtKids(g)) k.remove(); cols[c].after(g); for (const tr of rows) { const tc = PtKids(tr, 'tc')[c]; tc.after(blank(tc.cloneNode(true))); } }
      else { if (cols.length === 1) return false; cols[c].remove(); for (const tr of rows) PtKids(tr, 'tc')[c].remove(); }
      const all = PtKids(grid, 'gridCol'), sum = all.reduce((a, g) => a + PtNum(g, 'w'), 0); for (const g of all) g.setAttribute('w', Math.round(PtNum(g, 'w') / sum * t.w * PX));
    }
    const ext = PtPath(t.e, 'xfrm', 'ext'); if (size.h) ext.setAttribute('cy', Math.round(size.h * PX));
    this.keep(t.part);
    return true;
  },
  tableFlag(t, name) { const p = PtDeep(t.e, 'tblPr')[0], on = /^(1|true)$/.test(p.getAttribute(name) || ''); on ? p.removeAttribute(name) : p.setAttribute(name, 1); this.keep(t.part); return !on; },
  cellFill(t, tc, hex) { let p = PtKid(tc, 'tcPr'); if (!p) { p = this.el(tc.ownerDocument, 'tcPr'); tc.append(p); } this.put(p, this.solid(tc.ownerDocument, hex), PtOrder.tcPr, PtFills); this.keep(t.part); },

  /* ================= looks of a shape ================= */
  paint(t, hex) { const p = this.spPr(t.e), g = PtKid(p, 'custGeom', 'prstGeom'); if (!g && t.e.localName === 'sp') this.put(p, this.frag(p.ownerDocument, '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>'), PtOrder.spPr); this.put(p, this.solid(p.ownerDocument, hex), PtOrder.spPr, PtFills); this.keep(t.part); },
  /** `o` holds any of colour, w (points), dash, head, tail. A colour of '' is no line. */
  stroke(t, o) {
    const p = this.spPr(t.e), doc = p.ownerDocument;
    let ln = PtKid(p, 'ln');
    if (!ln) { ln = this.el(doc, 'ln'); this.put(p, ln, PtOrder.spPr); }
    if (!PtKid(ln, ...PtFills) && !('colour' in o)) this.put(ln, t.line ? this.solid(doc, t.line.c.hex) : this.solid(doc, '#333333'), PtOrder.ln, PtFills);
    if ('colour' in o) this.put(ln, this.solid(doc, o.colour), PtOrder.ln, PtFills);
    if (o.w) ln.setAttribute('w', Math.round(o.w * 12700));
    if ('dash' in o) this.put(ln, o.dash === 'solid' ? null : this.el(doc, 'prstDash', { val: o.dash }), PtOrder.ln, ['prstDash', 'custDash']);
    if ('head' in o) this.put(ln, o.head ? this.el(doc, 'headEnd', { type: o.head }) : null, PtOrder.ln, ['headEnd']);
    if ('tail' in o) this.put(ln, o.tail ? this.el(doc, 'tailEnd', { type: o.tail }) : null, PtOrder.ln, ['tailEnd']);
    this.keep(t.part);
  },
  shade(t) {
    const p = this.spPr(t.e), has = PtDeep(PtKid(p, 'effectLst'), 'outerShdw')[0];
    this.put(p, has ? this.el(p.ownerDocument, 'effectLst') : this.frag(p.ownerDocument, '<a:effectLst><a:outerShdw blurRad="76200" dist="38100" dir="5400000" algn="t" rotWithShape="0"><a:prstClr val="black"><a:alpha val="40000"/></a:prstClr></a:outerShdw></a:effectLst>'), PtOrder.spPr);
    this.keep(t.part);
    return !has;
  },
  become(t, kind) { const p = this.spPr(t.e); this.put(p, this.frag(p.ownerDocument, `<a:prstGeom prst="${kind}"><a:avLst/></a:prstGeom>`), PtOrder.spPr, ['prstGeom', 'custGeom']); this.keep(t.part); },
  bodyPr(t, attrs, fit) {
    const b = this.body(t), p = PtKid(b, 'bodyPr');
    for (const [k, v] of Object.entries(attrs)) p.setAttribute(k, v);
    if (fit) this.put(p, this.el(p.ownerDocument, fit), PtOrder.bodyPr, ['noAutofit', 'normAutofit', 'spAutoFit']);
    this.keep(t.part);
  },
  describe(t, text) { const n = this.nv(t.e); text ? n.setAttribute('descr', text) : n.removeAttribute('descr'); this.keep(t.part); },

  /* ================= words ================= */
  /** The text body of a shape or a cell, made if there is none. */
  body(t, cell) {
    if (cell) return cell.body || (cell.body = cell.tc.insertBefore(this.frag(cell.tc.ownerDocument, '<a:txBody><a:bodyPr/><a:lstStyle/><a:p/></a:txBody>'), cell.tc.firstChild));
    let b = PtKid(t.e, 'txBody');
    if (!b) {
      b = this.frag(t.e.ownerDocument, '<p:txBody><a:bodyPr/><a:lstStyle/><a:p/></p:txBody>');
      const after = PtKid(t.e, 'style') || PtKid(t.e, 'spPr'); after ? after.after(b) : t.e.append(b);
    }
    return b;
  },
  /** The words as they stand: one string a paragraph, \n for a break in the line. */
  lines(body) { return PtKids(body, 'p').map(p => PtKids(p, 'r', 'br', 'fld').map(r => r.localName === 'br' ? '\n' : PtKid(r, 't')?.textContent ?? '').join('')); },

  /** What was typed on the page, back into the file. Each letter keeps the look it had. */
  write(t, box, cell) {
    const body = this.body(t, cell), doc = body.ownerDocument, was = PtKids(body, 'p'), runsOf = was.map(p => PtKids(p, 'r', 'br', 'fld')), out = [];
    const blocks = []; let loose = null;
    for (const n of box.childNodes) {
      if (n.nodeType === 1 && (n.classList.contains('ps-p') || /^(DIV|P)$/.test(n.tagName))) { blocks.push(n); loose = null; }
      else if (n.nodeType === 3 || n.nodeType === 1) { if (!loose) blocks.push(loose = { childNodes: [], dataset: {}, loose: true }); loose.childNodes.push(n); }
    }
    let last = null;
    for (const b of blocks) {
      const i = Math.min(+(b.dataset.p ?? out.length) || 0, Math.max(0, was.length - 1)), from = was[i], p = this.el(doc, 'p'), pp = PtKid(from, 'pPr'), runs = [];
      if (pp) p.append(pp.cloneNode(true));
      let look = null;
      const say = (text, r) => { if (!text) return; const lastRun = runs[runs.length - 1]; if (lastRun && lastRun.r === r && lastRun.text !== undefined) lastRun.text += text; else runs.push({ text, r }); };
      const walk = n => {
        if (n.nodeType === 3) { n.data.replace(/[\u200B\uFEFF]/g, '').split('\n').forEach((s, k) => { if (k) runs.push({ br: true, r: look }); say(s, look); }); return; }
        if (n.nodeType !== 1) return;
        const old = look, key = n.dataset?.r, src = key === undefined ? null : key.includes('.') ? runsOf[+key.split('.')[0]]?.[+key.split('.')[1]] : runsOf[i]?.[+key];
        if (n.tagName === 'BR') { runs.push({ br: true, r: src || look, real: key !== undefined }); return; }
        if (src) look = src;
        if (src?.localName === 'fld') { runs.push({ fld: src }); look = old; return; }
        for (const k of n.childNodes) walk(k);
        look = old;
      };
      for (const n of b.childNodes) walk(n);
      // The browser leaves one empty break at the end of a line so it can be seen.
      const tail = runs[runs.length - 1]; if (tail?.br && !tail.real) runs.pop();
      const first = runsOf[i]?.find(r => r.localName !== 'br'), endPr = PtKid(from, 'endParaRPr');
      for (const r of runs) {
        const src = r.r || last || first, rp = src && PtKid(src, 'rPr');
        if (r.fld) { p.append(r.fld.cloneNode(true)); continue; }
        const e = this.el(doc, r.br ? 'br' : 'r');
        if (rp) e.append(rp.cloneNode(true)); else if (endPr) { const c = this.el(doc, 'rPr'); for (const a of endPr.attributes) c.setAttribute(a.name, a.value); for (const k of PtKids(endPr)) c.append(k.cloneNode(true)); e.append(c); }
        if (!r.br) { const x = this.el(doc, 't'); x.textContent = r.text.replace(/\u00A0/g, ' ').replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ''); e.append(x); }
        p.append(e); if (r.r) last = r.r;
      }
      if (endPr) p.append(endPr.cloneNode(true));
      else if (!runs.length && first && PtKid(first, 'rPr')) { const c = this.el(doc, 'endParaRPr'); const rp = PtKid(first, 'rPr'); for (const a of rp.attributes) c.setAttribute(a.name, a.value); for (const k of PtKids(rp)) if (k.localName !== 'hlinkClick') c.append(k.cloneNode(true)); p.append(c); }
      out.push(p);
    }
    if (!out.length) out.push(this.el(doc, 'p'));
    was.forEach(p => p.remove());
    body.append(...out);
    this.keep(t.part);
  },
  /** Plain words in, one paragraph a line. The look of what was there stays. */
  setWords(t, text, cell) {
    const body = this.body(t, cell), doc = body.ownerDocument, ps = PtKids(body, 'p'), was = ps[0], pp = PtKid(was, 'pPr'), rp = PtDeep(was, 'rPr')[0], end = PtKid(was, 'endParaRPr');
    const make = line => { const p = this.el(doc, 'p'); if (pp) p.append(pp.cloneNode(true)); if (line) { const r = this.el(doc, 'r'); r.append(rp ? rp.cloneNode(true) : this.frag(doc, '<a:rPr lang="en-IN"/>')); const x = this.el(doc, 't'); x.textContent = line; r.append(x); p.append(r); } if (end) p.append(end.cloneNode(true)); return p; };
    const out = String(text).split('\n').map(make);
    ps.forEach(p => p.remove()); body.append(...out);
    this.keep(t.part);
  },

  /** Cut runs so that a range begins and ends between them. @returns the runs inside it */
  slice(p, a, b) {
    let at = 0; const inside = [];
    for (const r of PtKids(p, 'r', 'br', 'fld')) {
      const x = PtKid(r, 't'), n = r.localName === 'br' ? 1 : x?.textContent.length || 0, s = at, e = at + n; at = e;
      if (e <= a || s >= b) continue;
      if (r.localName !== 'r') { inside.push(r); continue; }
      let mid = r;
      if (a > s) { const left = r.cloneNode(true); PtKid(left, 't').textContent = x.textContent.slice(0, a - s); r.before(left); x.textContent = x.textContent.slice(a - s); }
      const len = Math.min(b, e) - Math.max(a, s);
      if (x.textContent.length > len) { const right = r.cloneNode(true); PtKid(right, 't').textContent = x.textContent.slice(len); r.after(right); x.textContent = x.textContent.slice(0, len); }
      inside.push(mid);
    }
    return inside;
  },
  /** Which paragraphs a range covers: [{ p, a, b, whole }]. No range is all of it. */
  covers(body, g) {
    const ps = PtKids(body, 'p'), len = this.lines(body).map(s => s.length);
    if (!g) return ps.map((p, i) => ({ p, a: 0, b: len[i], whole: true }));
    return ps.slice(g.p1, g.p2 + 1).map((p, k) => { const i = g.p1 + k, a = i === g.p1 ? g.o1 : 0, b = i === g.p2 ? g.o2 : len[i]; return { p, a, b, whole: a === 0 && b === len[i] }; });
  },
  runPr(r) { let e = PtKid(r, 'rPr'); if (!e) { e = this.el(r.ownerDocument, 'rPr'); r.prepend(e); } return e; },
  letters(e, o, part) {
    const doc = e.ownerDocument, at = (n, v) => v === null ? e.removeAttribute(n) : e.setAttribute(n, v);
    if ('b' in o) at('b', o.b ? 1 : 0); if ('i' in o) at('i', o.i ? 1 : 0);
    if ('u' in o) at('u', o.u ? 'sng' : 'none'); if ('s' in o) at('strike', o.s ? 'sngStrike' : 'noStrike');
    if ('sz' in o) at('sz', Math.round(o.sz * 100)); if ('up' in o) at('baseline', o.up ? o.up > 0 ? 30000 : -25000 : 0);
    if ('c' in o) this.put(e, this.solid(doc, o.c), PtOrder.rPr, PtFills);
    if ('hi' in o) this.put(e, o.hi ? this.el(doc, 'highlight', {}, this.el(doc, 'srgbClr', { val: o.hi.replace('#', '') })) : null, PtOrder.rPr, ['highlight']);
    if ('sp' in o) at('spc', o.sp ? Math.round(o.sp * 100) : null); if ('cap' in o) at('cap', o.cap || 'none');
    if (o.art) { for (const k of PtKids(e, ...PtFills, 'ln', 'effectLst', 'effectDag')) k.remove(); for (const xml of o.art) { const k = this.frag(doc, xml); this.put(e, k, PtOrder.rPr, PtFills.includes(k.localName) ? PtFills : [k.localName]); } }
    if (o.plain) { for (const a of [...e.attributes]) if (!/^(lang|altLang)$/.test(a.name)) e.removeAttribute(a.name); for (const k of PtKids(e)) if (k.localName !== 'hlinkClick') k.remove(); }
    if ('font' in o) for (const n of ['latin', 'ea', 'cs']) this.put(e, o.font ? this.el(doc, n, { typeface: o.font }) : null, PtOrder.rPr, [n]);
    if ('link' in o) this.put(e, o.link ? this.el(doc, 'hlinkClick', { 'r:id': this.link(part, 'hyperlink', o.link, true) }) : null, PtOrder.rPr, ['hlinkClick']);
  },
  /** Change letters. With no range, and in an empty box, what is typed next has the look too. */
  style(t, o, g, cell) {
    const body = this.body(t, cell);
    for (const c of this.covers(body, g)) {
      for (const r of this.slice(c.p, c.a, c.b)) this.letters(this.runPr(r), o, t.part);
      if (c.whole && !('link' in o)) { let e = PtKid(c.p, 'endParaRPr'); if (!e) { e = this.el(c.p.ownerDocument, 'endParaRPr'); c.p.append(e); } this.letters(e, o, t.part); }
    }
    this.keep(t.part);
  },
  /** Small letters and capitals: 'up', 'low', 'title' (Each Word) or 'say' (Like a sentence). */
  recase(t, how, g, cell) {
    const body = this.body(t, cell), low = s => s.toLocaleLowerCase('en'), up = s => s.toLocaleUpperCase('en');
    for (const c of this.covers(body, g)) {
      let open = c.a === 0, word = false;
      if (!open) { const before = this.lines(body)[PtKids(body, 'p').indexOf(c.p)].slice(0, c.a); open = /[.!?।]\s*$/.test(before); word = /[\p{L}\p{M}\p{N}'’]$/u.test(before); }
      for (const r of this.slice(c.p, c.a, c.b)) {
        const x = r.localName === 'r' && PtKid(r, 't'); if (!x) continue;
        x.textContent = how === 'up' ? up(x.textContent) : how === 'low' ? low(x.textContent) : [...x.textContent].map(ch => {
          const letter = /[\p{L}\p{M}\p{N}]/u.test(ch), out = !letter ? ch : (how === 'title' ? !word : open) ? up(ch) : low(ch);
          if (letter) { open = false; word = true; } else { if (!/['’]/.test(ch)) word = false; if (/[.!?।]/.test(ch)) open = true; } return out;
        }).join('');
      }
    }
    this.keep(t.part);
  },
  /** New words line by line. A line that is the same keeps every look inside it. */
  reword(t, text, cell) {
    const body = this.body(t, cell), doc = body.ownerDocument, was = PtKids(body, 'p'), old = this.lines(body), free = new Set(was.map((_, i) => i)), out = [];
    const now = String(text).replace(/\r/g, '').split('\n');
    now.forEach((line, i) => {
      const same = [i, ...free].find(k => free.has(k) && old[k].replace(/\n/g, ' ') === line);
      if (same !== undefined) { free.delete(same); out.push(was[same]); return; }
      const from = was[Math.min(i, was.length - 1)], p = this.el(doc, 'p'), pp = PtKid(from, 'pPr'), end = PtKid(from, 'endParaRPr'), rp = PtKid(PtKids(from, 'r')[0], 'rPr') || end;
      if (pp) p.append(pp.cloneNode(true));
      if (line) { const r = this.el(doc, 'r'), k = this.el(doc, 'rPr'), x = this.el(doc, 't'); if (rp) { for (const a of rp.attributes) k.setAttribute(a.name, a.value); for (const q of PtKids(rp)) if (q.localName !== 'hlinkClick') k.append(q.cloneNode(true)); } else k.setAttribute('lang', 'en-IN'); x.textContent = line; r.append(k, x); p.append(r); }
      if (end) p.append(end.cloneNode(true)); out.push(p);
    });
    was.forEach(p => p.remove()); body.append(...out); this.keep(t.part);
  },
  /** Change every size by the same amount, so big words stay bigger than small ones. */
  grow(t, by, g, cell, now) {
    const body = this.body(t, cell);
    for (const c of this.covers(body, g)) {
      const all = this.slice(c.p, c.a, c.b).map(r => this.runPr(r));
      if (c.whole) { let e = PtKid(c.p, 'endParaRPr'); if (!e) { e = this.el(c.p.ownerDocument, 'endParaRPr'); c.p.append(e); } all.push(e); }
      for (const e of all) { const sz = +(e.getAttribute('sz') || now * 100) / 100, step = Math.abs(by) * (sz >= 40 ? 4 : sz >= 20 ? 2 : 1); e.setAttribute('sz', Math.round(Math.min(400, Math.max(4, sz + Math.sign(by) * step)) * 100)); }
    }
    this.keep(t.part);
  },
  /** Change paragraphs: algn, lvl (by), bullet ('none' | a sign | a number kind), space (1.5 lines). */
  paras(t, o, g, cell) {
    const body = this.body(t, cell);
    for (const { p } of this.covers(body, g)) {
      const doc = p.ownerDocument; let e = PtKid(p, 'pPr'); if (!e) { e = this.el(doc, 'pPr'); p.prepend(e); }
      if (o.algn) e.setAttribute('algn', o.algn);
      // A title has one level only: a deeper one has no size of its own, so its words would shrink. It moves right instead.
      const title = !cell && /^(title|ctrTitle)$/.test(Pptx.ph(body.parentNode)?.getAttribute('type') || '');
      if (o.lvl && title && (o.lvl > 0 || !PtNum(e, 'lvl'))) { const m = Math.max(0, PtNum(e, 'marL') + o.lvl * 342900); m ? e.setAttribute('marL', m) : e.removeAttribute('marL'); }
      else if (o.lvl) { const l = Math.min(8, Math.max(0, PtNum(e, 'lvl') + o.lvl)); l ? e.setAttribute('lvl', l) : e.removeAttribute('lvl'); if (e.hasAttribute('marL')) e.setAttribute('marL', Math.max(0, PtNum(e, 'marL') + o.lvl * 342900)); }
      for (const [k, n] of [['before', 'spcBef'], ['after', 'spcAft']]) if (k in o) this.put(e, this.el(doc, n, {}, this.el(doc, 'spcPts', { val: Math.round(o[k] * 100) })), PtOrder.pPr);
      if (o.plain) { for (const a of ['algn', 'rtl']) e.removeAttribute(a); for (const k of PtKids(e, 'lnSpc', 'spcBef', 'spcAft')) k.remove(); }
      if (o.space) this.put(e, this.el(doc, 'lnSpc', {}, this.el(doc, 'spcPct', { val: Math.round(o.space * 100000) })), PtOrder.pPr);
      if (o.bullet) {
        const all = ['buNone', 'buAutoNum', 'buChar', 'buBlip'];
        if (o.bullet === 'none') { this.put(e, this.el(doc, 'buNone'), PtOrder.pPr, [...all, 'buFont']); e.setAttribute('marL', 0); e.setAttribute('indent', 0); }
        else {
          const num = /^(arabic|alpha|roman)/.test(o.bullet);
          this.put(e, num ? this.el(doc, 'buFont', { typeface: '+mj-lt' }) : this.el(doc, 'buFont', { typeface: 'Arial' }), PtOrder.pPr, ['buFont', 'buFontTx']);
          this.put(e, num ? this.el(doc, 'buAutoNum', { type: o.bullet }) : this.el(doc, 'buChar', { char: o.bullet }), PtOrder.pPr, all);
          const pad = num ? 457200 : 342900; e.setAttribute('marL', pad + PtNum(e, 'lvl') * 457200); e.setAttribute('indent', -pad);
        }
      }
    }
    this.keep(t.part);
  },

  /* ================= slides ================= */
  layouts() {
    const out = [];
    for (const m of PtDeep(this.xml('ppt/presentation.xml'), 'sldMasterId')) {
      const master = this.rels('ppt/presentation.xml').get(PtRid(m, 'id'))?.target;
      if (master) for (const l of PtDeep(this.xml(master), 'sldLayoutId')) { const part = this.rels(master).get(PtRid(l, 'id'))?.target; if (part && this.parts.has(part)) out.push({ part, name: PtDeep(this.xml(part), 'cSld')[0]?.getAttribute('name') || 'Layout', type: this.xml(part).documentElement.getAttribute('type') || '' }); }
    }
    return out;
  },
  sldId(slide) { const r = [...this.rels('ppt/presentation.xml').values()].find(q => q.target === slide); return PtDeep(this.xml('ppt/presentation.xml'), 'sldId').find(e => e.parentNode.localName === 'sldIdLst' && PtRid(e, 'id') === r?.id); },
  /** Files can hold named sections, each listing its slides. Keep those lists true. */
  sections(id, before) {
    const x = this.xml('ppt/presentation.xml'), all = PtDeep(x, 'sectionLst')[0];
    if (!all) return;
    const items = PtDeep(all, 'sldId'), mine = items.find(e => e.getAttribute('id') === id); mine?.remove();
    if (before === undefined) return;
    const near = items.find(e => e.getAttribute('id') === before), e = mine || Object.assign(x.createElementNS(all.namespaceURI, `${all.prefix ? `${all.prefix}:` : ''}sldId`)); e.setAttribute('id', id);
    if (near) return near.after(e);
    let list = PtDeep(all, 'sldIdLst')[0]; if (list) list.prepend(e);
  },
  enter(part, at) {
    const file = 'ppt/presentation.xml', x = this.xml(file), rid = this.link(file, 'slide', part);
    let list = PtDeep(x, 'sldIdLst').find(e => e.parentNode === x.documentElement);
    if (!list) { list = this.el(x, 'p:sldIdLst'); (PtKid(x.documentElement, 'handoutMasterIdLst', 'notesMasterIdLst') || PtKid(x.documentElement, 'sldMasterIdLst')).after(list); }
    const ids = PtKids(list, 'sldId'), id = Math.max(255, ...ids.map(e => PtNum(e, 'id'))) + 1, e = this.el(x, 'p:sldId', { id, 'r:id': rid });
    list.insertBefore(e, ids[at] || PtKid(list, 'extLst'));
    this.sections(String(id), at ? ids[at - 1]?.getAttribute('id') : null);
    this.keep(file); this.slides.splice(at, 0, part);
  },
  addSlide(layout, at = this.slides.length) {
    const part = this.free('ppt/slides/slide', 'xml'), lx = this.xml(layout), sps = PtKids(Pptx.tree(lx), 'sp', 'pic').filter(s => { const p = Pptx.ph(s); return p && !/^(dt|ftr|sldNum|hdr)$/.test(p.getAttribute('type') || ''); });
    let n = 2;
    const body = sps.map(s => { const p = Pptx.ph(s), type = p.getAttribute('type'), a = ['type', 'orient', 'sz', 'idx'].filter(k => p.hasAttribute(k)).map(k => ` ${k}="${p.getAttribute(k)}"`).join(''); return `<p:sp><p:nvSpPr><p:cNvPr id="${n++}" name="${esc(this.nv(s)?.getAttribute('name') || type || 'Content')}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph${a}/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-IN"/></a:p></p:txBody></p:sp>`; }).join('');
    this.parts.set(part, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:sld xmlns:a="${PtNS.a}" xmlns:r="${PtNS.r}" xmlns:p="${PtNS.p}"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${body}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`);
    this.typed(part, Pptx.KINDS.slide); this.link(part, 'slideLayout', layout); this.enter(part, at);
    return part;
  },
  /** A copy of a part and of what belongs only to it: its chart, its notes. */
  twin(part) {
    const made = new Map(), own = /^(notesSlide|chart|chartEx|chartUserShapes|package|chartStyle|chartColorStyle|diagram\w+|oleObject|control|comments|tags|vmlDrawing)$/;
    const copy = from => {
      if (made.has(from)) return made.get(from);
      const m = from.match(/^(.*?)(\d*)\.([^.]+)$/), to = this.free(m[1], m[3]); made.set(from, to);
      this.parts.set(to, this.parts.get(from));
      const t = PtKids(this.xml('[Content_Types].xml').documentElement, 'Override').find(e => e.getAttribute('PartName') === `/${from}`)?.getAttribute('ContentType'); if (t) this.typed(to, t);
      const rels = Pptx.relsOf(from);
      if (this.parts.has(rels)) {
        const x = new DOMParser().parseFromString(this.text(rels), 'application/xml');
        for (const e of PtDeep(x, 'Relationship')) {
          if (e.getAttribute('TargetMode') === 'External') continue;
          const target = Pptx.join(from, e.getAttribute('Target')), kind = e.getAttribute('Type').split('/').pop();
          if (kind === 'comments') { e.remove(); continue; }
          const now = made.has(target) ? made.get(target) : own.test(kind) && this.parts.has(target) ? copy(target) : target;
          e.setAttribute('Target', Pptx.away(to, now));
        }
        this.parts.set(Pptx.relsOf(to), new XMLSerializer().serializeToString(x));
      }
      return to;
    };
    return copy(part);
  },
  copySlide(at) { const to = this.twin(this.slides[at]); this.enter(to, at + 1); return to; },
  dropSlide(at) {
    const part = this.slides[at], file = 'ppt/presentation.xml', e = this.sldId(part), rid = PtRid(e, 'id'), notes = this.linked(part, 'notesSlide');
    this.sections(e.getAttribute('id')); e.remove();
    // Links to it on other slides lead nowhere now, and PowerPoint would call the file damaged.
    for (const s of this.slides) if (s !== part) for (const r of [...this.rels(s).values()]) if (r.type === 'slide' && r.target === part) { for (const h of [...PtDeep(this.xml(s), 'hlinkClick'), ...PtDeep(this.xml(s), 'hlinkHover'), ...PtDeep(this.xml(s), 'hlinkMouseOver')]) if (PtRid(h, 'id') === r.id) h.remove(); this.keep(s); this.unlink(s, r.id); }
    for (const s of PtDeep(this.xml(file), 'custShowLst').flatMap(c => PtDeep(c, 'sld'))) if (PtRid(s, 'id') === rid) s.remove();
    this.unlink(file, rid); this.keep(file); this.drop(part); if (notes) this.drop(notes);
    this.slides.splice(at, 1);
  },
  moveSlide(from, to) {
    const e = this.sldId(this.slides[from]), list = e.parentNode;
    e.remove(); const rest = PtKids(list, 'sldId'); list.insertBefore(e, rest[to] || PtKid(list, 'extLst'));
    this.sections(e.getAttribute('id'), to ? rest[to - 1].getAttribute('id') : null);
    this.keep('ppt/presentation.xml'); this.slides.splice(to, 0, ...this.slides.splice(from, 1));
  },
  hidden(slide) { return /^(0|false)$/.test(this.xml(slide).documentElement.getAttribute('show') || ''); },
  hide(slide, on) { const r = this.xml(slide).documentElement; on ? r.setAttribute('show', 0) : r.removeAttribute('show'); this.keep(slide); },
  /** Another arrangement for the same words. Empty places are left behind. */
  relayout(slide, layout) {
    const rel = [...this.rels(slide).values()].find(r => r.type === 'slideLayout'), tree = Pptx.tree(this.xml(slide)), same = t => ({ ctrTitle: 'title', subTitle: 'body', obj: 'body', '': 'body' })[t || ''] || t;
    const want = PtKids(Pptx.tree(this.xml(layout)), 'sp', 'pic').map(s => Pptx.ph(s)).filter(p => p && !/^(dt|ftr|sldNum|hdr)$/.test(p.getAttribute('type') || '')), used = new Set();
    for (const s of PtKids(tree, 'sp', 'pic', 'graphicFrame')) {
      const p = Pptx.ph(s); if (!p || /^(dt|ftr|sldNum|hdr)$/.test(p.getAttribute('type') || '')) continue;
      const full = s.localName !== 'sp' || PtDeep(s, 't').some(x => x.textContent), q = want.find(w => !used.has(w) && same(w.getAttribute('type')) === same(p.getAttribute('type')));
      if (!q) { if (!full) s.remove(); else if (!PtKid(PtKid(s, 'spPr'), 'xfrm')) { const b = this.things?.find(t => t.e === s); if (b) this.place(b, {}); } continue; }
      used.add(q);
      for (const k of ['type', 'idx', 'sz', 'orient']) q.hasAttribute(k) ? p.setAttribute(k, q.getAttribute(k)) : p.removeAttribute(k);
      const sp = PtKid(s, 'spPr'); if (s.localName === 'sp') PtKid(sp, 'xfrm')?.remove();
    }
    const x = this.xml(Pptx.relsOf(slide)); for (const e of PtDeep(x, 'Relationship')) if (e.getAttribute('Id') === rel.id) e.setAttribute('Target', Pptx.away(slide, layout));
    this.keep(Pptx.relsOf(slide)); this.links.delete(slide);
    for (const w of want) if (!used.has(w)) {
      const a = ['type', 'orient', 'sz', 'idx'].filter(k => w.hasAttribute(k)).map(k => ` ${k}="${w.getAttribute(k)}"`).join('');
      this.add(slide, `<p:sp><p:nvSpPr><p:cNvPr id="2" name="${w.getAttribute('type') || 'Content'}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph${a}/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-IN"/></a:p></p:txBody></p:sp>`);
    }
    this.keep(slide);
  },
  /** `f` is { colour }, { from, to }, { blob } or null for the design's own. */
  async background(slide, f) {
    const c = PtDeep(this.xml(slide), 'cSld')[0], doc = c.ownerDocument;
    PtKid(c, 'bg')?.remove();
    if (f) {
      const fill = f.blob ? `<a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="${await this.media(slide, f.blob)}"/><a:srcRect/><a:stretch><a:fillRect/></a:stretch></a:blipFill>` : f.to ? `<a:gradFill rotWithShape="1"><a:gsLst><a:gs pos="0"><a:srgbClr val="${f.from.slice(1)}"/></a:gs><a:gs pos="100000"><a:srgbClr val="${f.to.slice(1)}"/></a:gs></a:gsLst><a:lin ang="2700000" scaled="0"/></a:gradFill>` : `<a:solidFill><a:srgbClr val="${f.colour.slice(1)}"/></a:solidFill>`;
      c.prepend(this.frag(doc, `<p:bg><p:bgPr>${fill}<a:effectLst/></p:bgPr></p:bg>`));
    }
    this.keep(slide);
  },
  footerOf(slide) { const out = {}; for (const s of PtKids(Pptx.tree(this.xml(slide)), 'sp')) { const t = Pptx.ph(s)?.getAttribute('type'); if (/^(dt|ftr|sldNum)$/.test(t || '')) out[t] = s; } return out; },
  /** Slide number, date and a line of words at the foot. `o` is { num, date, text }. */
  footers(o) {
    for (const slide of this.slides) {
      const fam = this.family(slide), have = this.footerOf(slide), title = /^title$/.test(this.xml(fam.layout).documentElement.getAttribute('type') || '');
      for (const [type, on, body] of [['dt', o.date, o.date], ['ftr', o.text, o.text], ['sldNum', o.num, '']]) {
        have[type]?.remove();
        const src = [fam.layout, fam.master].map(p => PtKids(Pptx.tree(this.xml(p)), 'sp').find(s => Pptx.ph(s)?.getAttribute('type') === type)).find(Boolean);
        if (!on || !src || (title && !o.first)) continue;
        const ph = Pptx.ph(src), idx = ph.getAttribute('idx');
        this.add(slide, `<p:sp><p:nvSpPr><p:cNvPr id="2" name="${type === 'dt' ? 'Date' : type === 'ftr' ? 'Footer' : 'Slide number'}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="${type}" sz="quarter"${idx ? ` idx="${idx}"` : ''}/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p>${type === 'sldNum' ? '<a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum"><a:rPr lang="en-IN"/><a:t>‹#›</a:t></a:fld>' : `<a:r><a:rPr lang="en-IN"/><a:t>${esc(body)}</a:t></a:r>`}<a:endParaRPr lang="en-IN"/></a:p></p:txBody></p:sp>`);
      }
      this.keep(slide);
    }
  },
  /** A different shape of slide. What is on it is made to fit, not stretched. */
  resizeTo(w, h) {
    const cx = Math.round(w * PX), cy = Math.round(h * PX), kx = cx / this.cx, ky = cy / this.cy, k = Math.min(kx, ky), dx = (cx - this.cx * k) / 2, dy = (cy - this.cy * k) / 2, x = this.xml('ppt/presentation.xml'), sz = PtDeep(x, 'sldSz')[0];
    const fix = (part, whole) => {
      if (!this.parts.has(part)) return;
      for (const e of PtKids(Pptx.tree(this.xml(part)), 'sp', 'pic', 'cxnSp', 'grpSp', 'graphicFrame')) {
        const m = e.localName === 'graphicFrame' ? PtKid(e, 'xfrm') : PtKid(PtKid(e, 'spPr', 'grpSpPr'), 'xfrm'), o = PtKid(m, 'off'), s = PtKid(m, 'ext'); if (!o) continue;
        const [a, b, c, d] = whole ? [kx, ky, 0, 0] : [k, k, dx, dy];
        o.setAttribute('x', Math.round(PtNum(o, 'x') * a + c)); o.setAttribute('y', Math.round(PtNum(o, 'y') * b + d)); s.setAttribute('cx', Math.round(PtNum(s, 'cx') * a)); s.setAttribute('cy', Math.round(PtNum(s, 'cy') * b));
        if (e.localName === 'graphicFrame') this.scaleTable(e, a, b);
      }
      this.keep(part);
    };
    const lays = this.layouts().map(l => l.part), masters = new Set(lays.map(l => this.linked(l, 'slideMaster')));
    for (const p of [...masters, ...lays]) fix(p, true); for (const s of this.slides) fix(s, false);
    sz.setAttribute('cx', cx); sz.setAttribute('cy', cy); sz.removeAttribute('type'); this.keep('ppt/presentation.xml');
    this.cx = cx; this.cy = cy; this.w = cx / PX; this.h = cy / PX;
  },

  /* ================= what is said, not shown ================= */
  notesBody(slide) { const n = this.linked(slide, 'notesSlide'), tree = n && Pptx.tree(this.xml(n)); return tree && PtKids(tree, 'sp').find(s => Pptx.ph(s)?.getAttribute('type') === 'body'); },
  notes(slide) { const b = this.notesBody(slide); return b ? this.lines(PtKid(b, 'txBody')).join('\n') : ''; },
  setNotes(slide, text) {
    let n = this.linked(slide, 'notesSlide');
    if (!n) {
      if (!text.trim()) return;
      const master = PptxNew.notesMaster(this);
      n = this.free('ppt/notesSlides/notesSlide', 'xml');
      this.parts.set(n, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:notes xmlns:a="${PtNS.a}" xmlns:r="${PtNS.r}" xmlns:p="${PtNS.p}"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p/></p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`);
      this.typed(n, Pptx.KINDS.notesSlide); this.link(n, 'notesMaster', master); this.link(n, 'slide', slide); this.link(slide, 'notesSlide', n);
    }
    const b = this.notesBody(slide); if (b) this.setWords({ e: b, part: n }, text);
  },
  /** The words on a slide, the title first. */
  readSlide(slide) {
    const all = [], title = PtKids(Pptx.tree(this.xml(slide)), 'sp').find(s => /^(title|ctrTitle)$/.test(Pptx.ph(s)?.getAttribute('type') || ''));
    const name = title ? this.lines(PtKid(title, 'txBody')).join(' ').replace(/\s+/g, ' ').trim() : '';
    for (const p of PtDeep(Pptx.tree(this.xml(slide)), 'p')) { if (p.namespaceURI !== PtNS.a) continue; let up = p.parentNode; while (up && up !== title && up.localName !== 'spTree') up = up.parentNode; if (up === title && title) continue; let s = p.parentNode.parentNode; if (/^(dt|ftr|sldNum)$/.test((s?.localName === 'sp' && Pptx.ph(s)?.getAttribute('type')) || '')) continue; const t = PtDeep(p, 't').map(x => x.textContent).join('').trim(); if (t) all.push(t); }
    return { title: name, body: all };
  },
  /** Every place a word is. @returns [{ slide, p, at, n }] */
  find(q, exact) {
    const out = []; if (!q) return out; const low = s => exact ? s : s.toLowerCase(), w = low(q);
    for (const slide of this.slides) for (const p of PtDeep(this.xml(slide), 'p')) { if (p.namespaceURI !== PtNS.a) continue; const s = low(PtKids(p, 'r', 'br', 'fld').map(r => r.localName === 'br' ? '\n' : PtKid(r, 't')?.textContent ?? '').join('')); for (let i = s.indexOf(w); i >= 0; i = s.indexOf(w, i + w.length)) out.push({ slide, p, at: i, n: q.length }); }
    return out;
  },
  replace(hits, text) {
    for (const h of [...hits].reverse()) { const rs = this.slice(h.p, h.at, h.at + h.n).filter(r => r.localName === 'r'); rs.forEach((r, i) => { if (i) r.remove(); else if (text) PtKid(r, 't').textContent = text; else r.remove(); }); }
    for (const s of new Set(hits.map(h => h.slide))) this.keep(s);
  },

  /* ================= moving ================= */
  transition(slide) { const t = PtDeep(this.xml(slide), 'transition').pop(), k = t && PtKids(t).find(e => !/^(sndAc|extLst)$/.test(e.localName)); return { kind: k?.localName || 'none', dir: k?.getAttribute('dir') || 'l' }; },
  setTransition(slide, kind) {
    const x = this.xml(slide), r = x.documentElement, stay = this.stays(slide);
    for (const k of PtKids(r, 'transition', 'AlternateContent')) if (k.localName === 'transition' || PtDeep(k, 'transition')[0]) k.remove();
    if (kind !== 'none') this.put(r, this.frag(x, `<p:transition spd="med"><p:${kind}${/^(push|wipe|cover)$/.test(kind) ? ` dir="${kind === 'push' ? 'l' : 'l'}"` : kind === 'split' ? ' orient="vert" dir="out"' : kind === 'zoom' ? ' dir="out"' : ''}/></p:transition>`), PtOrder.sld);
    if (stay) this.setStays(slide, stay);
    this.keep(slide);
  },
  /* How a thing comes in: PowerPoint's number for it, and the side it comes from. */
  WAYS: { fade: ['Fade', 10, 0], appear: ['At once', 1, 0], flyb: ['From below', 2, 4], flyl: ['From the left', 2, 8], wipe: ['Uncover', 22, 8], zoom: ['Grow', 23, 16] },
  way(c) { const id = +c.getAttribute('presetID'), sub = c.getAttribute('presetSubtype'); return id === 1 ? 'appear' : id === 2 ? (sub === '8' ? 'flyl' : 'flyb') : { 22: 'wipe', 23: 'zoom', 53: 'zoom', 42: 'flyb' }[id] || 'fade'; },
  mainSeq(slide) { return PtDeep(this.xml(slide), 'cTn').find(c => c.getAttribute('nodeType') === 'mainSeq'); },
  /** What each tap brings in: [[{ spid, from, to }]]. */
  steps(slide) {
    const out = [];
    for (const par of PtKids(PtKid(this.mainSeq(slide), 'childTnLst'), 'par')) {
      const now = [];
      for (const c of PtDeep(par, 'cTn')) if (c.getAttribute('presetClass') === 'entr') { const t = PtDeep(c, 'spTgt')[0], rg = PtDeep(t, 'pRg')[0]; if (t) now.push({ spid: t.getAttribute('spid'), from: rg ? PtNum(rg, 'st') : -1, to: rg ? PtNum(rg, 'end') : -1, how: this.way(c) }); }
      if (now.length) out.push(now);
    }
    return out;
  },
  /** Bring something in on a tap: all of it, or one line at a time. */
  step(slide, t, lines, how = 'fade') {
    const x = this.xml(slide), id = this.id(t.e); this.unstep(slide, id, true);
    let seq = this.mainSeq(slide);
    if (!seq) {
      PtKid(x.documentElement, 'timing')?.remove();
      this.put(x.documentElement, this.frag(x, '<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst/></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>'), PtOrder.sld);
      seq = this.mainSeq(slide);
    }
    let n = Math.max(...PtDeep(x, 'cTn').map(c => PtNum(c, 'id'))) + 1;
    const box = PtKid(seq, 'childTnLst'), parts = lines ? this.lines(PtKid(t.e, 'txBody')).map((s, i) => s.trim() ? i : -1).filter(i => i >= 0) : [-1];
    const W = this.WAYS[how] || this.WAYS.fade, run = (at, from, to, who, more = '') => `<p:anim calcmode="lin" valueType="num"><p:cBhvr${more}><p:cTn id="${n++}" dur="500" fill="hold"/>${who}<p:attrNameLst><p:attrName>${at}</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst><p:tav tm="0"><p:val>${from}</p:val></p:tav><p:tav tm="100000"><p:val>${to}</p:val></p:tav></p:tavLst></p:anim>`, str = v => `<p:strVal val="${v}"/>`, nil = '<p:fltVal val="0"/>';
    const anim = who => W[1] === 1 ? '' : W[1] === 2 ? run('ppt_x', str(W[2] === 8 ? '0-#ppt_w/2' : '#ppt_x'), str('#ppt_x'), who, ' additive="base"') + run('ppt_y', str(W[2] === 8 ? '#ppt_y' : '1+#ppt_h/2'), str('#ppt_y'), who, ' additive="base"') : W[1] === 23 ? run('ppt_w', nil, str('#ppt_w'), who) + run('ppt_h', nil, str('#ppt_h'), who) : `<p:animEffect transition="in" filter="${W[1] === 22 ? 'wipe(left)' : 'fade'}"><p:cBhvr><p:cTn id="${n++}" dur="500"/>${who}</p:cBhvr></p:animEffect>`;
    for (const i of parts) {
      const who = `<p:tgtEl><p:spTgt spid="${id}">${i < 0 ? '' : `<p:txEl><p:pRg st="${i}" end="${i}"/></p:txEl>`}</p:spTgt></p:tgtEl>`;
      box.append(this.frag(x, `<p:par><p:cTn id="${n++}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="${n++}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="${n++}" presetID="${W[1]}" presetClass="entr" presetSubtype="${W[2]}" fill="hold"${i < 0 ? '' : ' grpId="0"'} nodeType="clickEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:set><p:cBhvr><p:cTn id="${n++}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>${who}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>${anim(who)}</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>`));
    }
    if (lines) { const tm = PtKid(x.documentElement, 'timing'); let bl = PtKid(tm, 'bldLst'); if (!bl) { bl = this.el(x, 'p:bldLst'); PtKid(tm, 'tnLst').after(bl); } bl.append(this.el(x, 'p:bldP', { spid: id, grpId: 0, build: 'p' })); }
    this.keep(slide);
  },
  /** Come in sooner (-1) or later (1) than the next thing that does. */
  stepMove(slide, id, by) {
    const box = PtKid(this.mainSeq(slide), 'childTnLst'), all = PtKids(box, 'par'), who = p => PtDeep(p, 'spTgt')[0]?.getAttribute('spid'), mine = all.filter(p => who(p) === id), next = mine.length && (by < 0 ? all[all.indexOf(mine[0]) - 1] : all[all.indexOf(mine[mine.length - 1]) + 1]); if (!next) return false;
    const run = [next]; for (let i = all.indexOf(next) + by; all[i] && who(all[i]) === who(next); i += by) run.push(all[i]);
    by < 0 ? run[run.length - 1].before(...mine) : run[run.length - 1].after(...mine); this.keep(slide); return true;
  },
  unstep(slide, id, quiet) {
    const x = this.xml(slide), tm = PtKid(x.documentElement, 'timing'); if (!tm) return;
    for (const par of PtKids(PtKid(this.mainSeq(slide), 'childTnLst'), 'par')) {
      const who = PtDeep(par, 'spTgt'); if (!who.some(t => t.getAttribute('spid') === id)) continue;
      if (who.every(t => t.getAttribute('spid') === id)) par.remove();
      else for (const p of PtDeep(par, 'par')) { const w = PtDeep(p, 'spTgt'); if (p.parentNode && w.length && w.every(t => t.getAttribute('spid') === id)) p.remove(); }
    }
    for (const b of PtKids(PtKid(tm, 'bldLst'))) if (b.getAttribute('spid') === id) b.remove();
    if (PtKid(tm, 'bldLst') && !PtKids(PtKid(tm, 'bldLst')).length) PtKid(tm, 'bldLst').remove();
    if (!PtKids(PtKid(this.mainSeq(slide), 'childTnLst')).length && !PtDeep(tm, 'spTgt').length) tm.remove();
    if (!quiet) this.keep(slide);
  },

  /* ================= copying ================= */
  /** A thing, and whatever it points at, ready to be put on any slide of this file. */
  lift(t) {
    const xml = new XMLSerializer().serializeToString(t.e), rels = [], at = this.rels(t.part);
    for (const id of new Set([...xml.matchAll(/\sr:(?:embed|link|id|pict|dm|lo|qs|cs)="([^"]+)"/g)].map(m => m[1]))) if (at.has(id)) rels.push(at.get(id));
    return { xml, rels, x: t.x, y: t.y, w: t.w, h: t.h, from: t.part };
  },
  drop1(slide, c, shift = 20) {
    let xml = c.xml;
    c.rels.forEach((r, i) => { xml = xml.replaceAll(`="${r.id}"`, `="fy-${i}"`); });
    c.rels.forEach((r, i) => { const to = r.type === 'chart' && this.parts.has(r.target) ? this.twin(r.target) : r.target; if (r.out || this.parts.has(to)) xml = xml.replaceAll(`="fy-${i}"`, `="${this.link(slide, r.type, to, r.out)}"`); });
    const e = this.add(slide, xml), me = { e, part: slide, x: c.x, y: c.y, w: c.w, h: c.h, rot: 0 };
    if (e.localName !== 'grpSp' || PtKid(PtKid(e, 'grpSpPr'), 'xfrm')) this.place(me, { x: c.x + shift, y: c.y + shift });
    return e;
  }
});
Pptx.TABLE = '{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}';
