/* Fylunor — slides from PowerPoint 97–2003 (.ppt) and from OpenDocument (.odp).
 *
 * Both are read into one plain description of what is on each slide, and
 * SlideBuild makes a real PowerPoint file of it, so everything can be moved,
 * typed in and saved. The file brought in is kept beside it, untouched.
 *
 * The .ppt side follows Microsoft's published [MS-PPT] and [MS-ODRAW].
 */

const SlideBuild = {
  /**
   * m: { w, h, master: {bg, items}, slides: [{ bg, items, notes, hidden, own }] }, sizes in px at 96 to the inch.
   * item: { kind: 'shape'|'line'|'pic', x,y,w,h, rot,fh,fv, prst, path, fill, line:{c,w,dash}, head, tail, blob, title, anchor, inset, wrap, paras }
   * para: { algn, lvl, mar, ind, bu, space, runs: [{ t|br|num, b,i,u,sz,c,font }] }
   */
  async make(m) {
    const p = PptxNew.make('white'), top = 'ppt/slideMasters/slideMaster1.xml';
    p.resizeTo(m.w, m.h);
    if (m.accent) { const t = p.linked(top, 'theme'), c = t && PtDeep(p.xml(t), 'accent1')[0]; if (c) { c.firstElementChild.replaceWith(p.frag(c.ownerDocument, `<a:srgbClr val="${m.accent.slice(1).toUpperCase()}"/>`)); p.keep(t); } }
    if (m.master?.bg) await p.background(top, m.master.bg);
    for (const it of m.master?.items || []) await this.put(p, top, it);
    for (const s of m.slides) {
      const named = s.items.some(i => i.title), part = p.addSlide(PptxNew.layoutFor(p, named ? 'titleOnly' : 'blank'), p.slides.length), tree = Pptx.tree(p.xml(part));
      for (const e of PtKids(tree, 'sp')) e.remove();
      if (s.own) p.xml(part).documentElement.setAttribute('showMasterSp', 0);
      if (s.bg) await p.background(part, s.bg);
      let had = false; p.wait = part;
      try { for (const it of s.items) { await this.put(p, part, had ? { ...it, title: '' } : it); had ||= Boolean(it.title); } } finally { p.wait = ''; }
      p.keep(part);
      if (s.notes?.trim()) p.setNotes(part, s.notes);
      if (s.hidden) p.hide(part, true);
    }
    return p;
  },

  hex(c, op) { return `<a:solidFill><a:srgbClr val="${c.slice(1).toUpperCase()}"${op < 1 ? `><a:alpha val="${Math.round(op * 1e5)}"/></a:srgbClr>` : '/>'}</a:solidFill>`; },
  look(r, tag = 'a:rPr') {
    const e = Office.x;
    return `<${tag} lang="en-IN"${r.sz ? ` sz="${Math.round(r.sz * 100)}"` : ''}${r.b ? ' b="1"' : r.b === false ? ' b="0"' : ''}${r.i ? ' i="1"' : ''}${r.u ? ' u="sng"' : ''}${r.s ? ' strike="sngStrike"' : ''}${r.up ? ` baseline="${r.up * 1000}"` : ''}>${r.c ? this.hex(r.c) : ''}${r.font ? `<a:latin typeface="${e(r.font)}"/><a:cs typeface="${e(r.font)}"/>` : ''}</${tag}>`;
  },
  words(it) {
    const emu = n => Math.round(n * PX), ins = it.inset || [9.6, 4.8, 9.6, 4.8];
    return `<p:txBody><a:bodyPr wrap="${it.wrap === false ? 'none' : 'square'}" lIns="${emu(ins[0])}" tIns="${emu(ins[1])}" rIns="${emu(ins[2])}" bIns="${emu(ins[3])}" anchor="${it.anchor || 't'}"><a:normAutofit/></a:bodyPr><a:lstStyle/>${this.lines(it.paras)}</p:txBody>`;
  },
  lines(paras) {
    const e = Office.x, emu = n => Math.round(n * PX);
    return (paras?.length ? paras : [{ runs: [] }]).map(p => {
      const ink = p.bc ? `<a:buClr><a:srgbClr val="${p.bc.slice(1).toUpperCase()}"/></a:buClr>` : '', bu = p.num ? `${ink}<a:buFont typeface="+mj-lt"/><a:buAutoNum type="${p.num}"${p.from > 1 ? ` startAt="${p.from}"` : ''}/>` : p.bu ? `${ink}<a:buFont typeface="Arial"/><a:buChar char="${e(p.bu)}"/>` : '<a:buNone/>', last = p.runs[p.runs.length - 1] || p.look || {};
      const runs = p.runs.map(r => r.br ? `<a:br>${this.look(r)}</a:br>` : r.num ? `<a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum">${this.look(r)}<a:t>1</a:t></a:fld>` : r.t ? `<a:r>${this.look(r)}<a:t>${e(r.t.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ''))}</a:t></a:r>` : '').join('');
      return `<a:p><a:pPr marL="${emu(p.mar || 0)}" indent="${emu(p.ind || 0)}"${p.lvl ? ` lvl="${Math.min(8, p.lvl)}"` : ''} algn="${p.algn || 'l'}">${p.space ? `<a:lnSpc><a:spcPct val="${Math.round(p.space * 100000)}"/></a:lnSpc>` : ''}<a:spcBef><a:spcPts val="${Math.round((p.before || 0) * 100)}"/></a:spcBef>${bu}</a:pPr>${runs}${this.look(last, 'a:endParaRPr')}</a:p>`;
    }).join('');
  },
  async put(p, part, it) {
    const u = n => Math.round(n * PX), xf = `<a:xfrm${it.rot ? ` rot="${Math.round(((it.rot % 360) + 360) % 360 * 60000)}"` : ''}${it.fh ? ' flipH="1"' : ''}${it.fv ? ' flipV="1"' : ''}><a:off x="${u(it.x)}" y="${u(it.y)}"/><a:ext cx="${u(Math.max(0, it.w))}" cy="${u(Math.max(0, it.h))}"/></a:xfrm>`;
    const ln = it.line ? `<a:ln w="${Math.round((it.line.w || .75) * 12700)}">${this.hex(it.line.c)}${it.line.dash ? `<a:prstDash val="${it.line.dash}"/>` : ''}${it.head ? '<a:headEnd type="triangle"/>' : ''}${it.tail ? '<a:tailEnd type="triangle"/>' : ''}</a:ln>` : '<a:ln><a:noFill/></a:ln>';
    if (it.kind === 'pic') {
      const id = await p.media(part, it.blob), c = it.crop || [0, 0, 0, 0];
      return p.add(part, `<p:pic><p:nvPicPr><p:cNvPr id="2" name="Picture"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${id}"/><a:srcRect${['l', 't', 'r', 'b'].map((k, i) => c[i] ? ` ${k}="${Math.round(c[i] * 1e5)}"` : '').join('')}/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xf}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${it.line ? ln : ''}</p:spPr></p:pic>`);
    }
    if (it.kind === 'table') return p.add(part, this.table(p, it, xf));
    if (it.kind === 'line') return p.add(part, `<p:cxnSp><p:nvCxnSpPr><p:cNvPr id="2" name="Line"/><p:cNvCxnSpPr/><p:nvPr/></p:nvCxnSpPr><p:spPr>${xf}<a:prstGeom prst="${it.prst || 'line'}"><a:avLst/></a:prstGeom>${ln}</p:spPr></p:cxnSp>`);
    const geo = it.path ? `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="0" t="0" r="r" b="b"/><a:pathLst><a:path w="${it.path.w}" h="${it.path.h}">${it.path.d}</a:path></a:pathLst></a:custGeom>` : `<a:prstGeom prst="${it.prst || 'rect'}"><a:avLst/></a:prstGeom>`;
    const fill = it.fill?.to ? `<a:gradFill><a:gsLst><a:gs pos="0"><a:srgbClr val="${it.fill.from.slice(1)}"/></a:gs><a:gs pos="100000"><a:srgbClr val="${it.fill.to.slice(1)}"/></a:gs></a:gsLst><a:lin ang="${Math.round((it.fill.turn || 90) * 60000)}" scaled="0"/></a:gradFill>` : it.fill ? this.hex(it.fill, it.op) : '<a:noFill/>';
    const box = !it.fill && !it.line && it.paras?.length;
    return p.add(part, `<p:sp><p:nvSpPr><p:cNvPr id="2" name="${it.title ? 'Title' : box ? 'Text' : 'Shape'}"/><p:cNvSpPr${box && !it.title ? ' txBox="1"' : ''}/><p:nvPr>${it.title ? '<p:ph type="title"/>' : ''}</p:nvPr></p:nvSpPr><p:spPr>${xf}${geo}${fill}${ln}</p:spPr>${this.words(it)}</p:sp>`);
  },
  /** it: { cols: [px], rows: [px], cells: [{ r, c, rs, cs, fill, paras, anchor, inset, line: {l,t,r,b} }], style: {firstRow,bandRow,…} } */
  table(p, it, xf) {
    const u = n => Math.round(n * PX), at = new Map(); p.tableStyle();
    for (const c of it.cells) for (let y = 0; y < c.rs; y++) for (let x = 0; x < c.cs; x++) at.set(`${c.r + y},${c.c + x}`, [c, y, x]);
    const cell = (r, i) => {
      const [c, y, x] = at.get(`${r},${i}`) || [{ rs: 1, cs: 1, paras: [] }, 0, 0], own = !x && !y, ins = c.inset || [9.6, 4.8, 9.6, 4.8];
      const span = `${own && c.rs > 1 ? ` rowSpan="${c.rs}"` : ''}${own && c.cs > 1 ? ` gridSpan="${c.cs}"` : ''}${x ? ' hMerge="1"' : ''}${y ? ' vMerge="1"' : ''}`;
      const edge = it.style ? '' : ['L', 'R', 'T', 'B'].map(k => { const l = c.line?.[k]; return `<a:ln${k} w="${Math.round((l?.w || 0) * 12700)}">${l ? this.hex(l.c) : '<a:noFill/>'}</a:ln${k}>`; }).join('');
      return `<a:tc${span}><a:txBody><a:bodyPr/><a:lstStyle/>${this.lines(own ? c.paras : [])}</a:txBody><a:tcPr marL="${u(ins[0])}" marR="${u(ins[2])}" marT="${u(ins[1])}" marB="${u(ins[3])}" anchor="${c.anchor || 't'}">${edge}${c.fill && !c.fill.to ? this.hex(c.fill, c.op) : it.style ? '' : '<a:noFill/>'}</a:tcPr></a:tc>`;
    };
    return `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="2" name="Table"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr>${xf.replace('<a:xfrm', '<p:xfrm').replace('</a:xfrm>', '</p:xfrm>')}<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr${it.style ? Object.entries(it.style).filter(e => e[1]).map(e => ` ${e[0]}="1"`).join('') : ''}><a:tableStyleId>${it.style ? Pptx.TABLE : '{2D5ABB26-0587-4C30-8999-92F81FD0307C}'}</a:tableStyleId></a:tblPr><a:tblGrid>${it.cols.map(w => `<a:gridCol w="${u(w)}"/>`).join('')}</a:tblGrid>${it.rows.map((h, r) => `<a:tr h="${u(h)}">${it.cols.map((_, i) => cell(r, i)).join('')}</a:tr>`).join('')}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
  },
  async done(m, note) {
    const p = await this.make(m), n = m.slides.length;
    try { return { kind: 'deck', content: await p.save(), note: `${n} slide${n === 1 ? '' : 's'} opened, with the words, shapes and pictures.${note}` }; } finally { p.close(); }
  }
};

/* =========================================================
   PowerPoint 97–2003
   ========================================================= */
const PptOld = {
  SHAPES: { 1: 'rect', 2: 'roundRect', 3: 'ellipse', 4: 'diamond', 5: 'triangle', 6: 'rtTriangle', 7: 'parallelogram', 8: 'trapezoid', 9: 'hexagon', 10: 'octagon', 11: 'plus', 12: 'star5', 13: 'rightArrow', 15: 'homePlate', 16: 'cube', 19: 'arc', 21: 'plaque', 22: 'can', 23: 'donut', 53: 'ribbon', 54: 'ribbon2', 55: 'chevron', 56: 'pentagon', 57: 'noSmoking', 58: 'star8', 59: 'star16', 60: 'star32', 61: 'wedgeRectCallout', 62: 'wedgeRoundRectCallout', 63: 'wedgeEllipseCallout', 64: 'wave', 65: 'foldedCorner', 66: 'leftArrow', 67: 'downArrow', 68: 'upArrow', 69: 'leftRightArrow', 70: 'upDownArrow', 71: 'irregularSeal1', 72: 'irregularSeal2', 73: 'lightningBolt', 74: 'heart', 75: 'rect', 84: 'bevel', 85: 'leftBracket', 86: 'rightBracket', 87: 'leftBrace', 88: 'rightBrace', 92: 'star24', 95: 'blockArc', 96: 'smileyFace', 97: 'verticalScroll', 98: 'horizontalScroll', 106: 'cloudCallout', 109: 'flowChartProcess', 110: 'flowChartDecision', 111: 'flowChartInputOutput', 112: 'flowChartPredefinedProcess', 113: 'flowChartInternalStorage', 114: 'flowChartDocument', 115: 'flowChartMultidocument', 116: 'flowChartTerminator', 117: 'flowChartPreparation', 118: 'flowChartManualInput', 119: 'flowChartManualOperation', 120: 'flowChartConnector', 183: 'sun', 184: 'moon', 185: 'bracketPair', 186: 'bracePair', 187: 'star4', 188: 'doubleWave', 202: 'rect' },

  async read(file) {
    const b = new Uint8Array(await file.arrayBuffer());
    if (b[0] === 0x50 && b[1] === 0x4B) return { kind: 'deck', content: file, note: 'Opened as the PowerPoint file it really is.' };
    if (!DocOld.is(b)) throw new Error('That is not a PowerPoint file, or it is damaged.');
    let disk; try { disk = DocOld.disk(b); } catch { throw new Error('That PowerPoint file could not be opened. It may be damaged.'); }
    if (disk.has('EncryptedPackage')) throw new Error('This presentation is locked with a password. Take the password off in PowerPoint, then bring it in again.');
    const doc = disk.get('PowerPoint Document'), user = disk.get('Current User');
    if (!doc || !user) throw new Error('That is not a PowerPoint file, or it is from before PowerPoint 97.');
    if (DocOld.view(user).getUint32(12, true) === 0xF3D1C4DF) throw new Error('This presentation is locked with a password. Take the password off in PowerPoint, then bring it in again.');
    this.b = doc; this.v = DocOld.view(doc); this.pics = disk.get('Pictures'); this.lost = 0;
    const m = this.model(DocOld.view(user).getUint32(16, true));
    return SlideBuild.done(m, ` Movement and sounds stay in the original.${this.lost ? ` ${this.lost} picture${this.lost === 1 ? '' : 's'} of an old kind could not be shown.` : ''}`);
  },

  /* ---------- records ---------- */
  rec(o) { const v = this.v, h = v.getUint16(o, true); return { ver: h & 15, inst: h >> 4, type: v.getUint16(o + 2, true), len: v.getUint32(o + 4, true), at: o + 8, o }; },
  kids(r, type) { const out = [], end = Math.min(this.b.length, r.at + r.len); for (let o = r.at; o + 8 <= end;) { const k = this.rec(o); if (type === undefined || k.type === type) out.push(k); o = k.at + k.len; } return out; },
  kid(r, type, inst) { return r && this.kids(r, type).find(k => inst === undefined || k.inst === inst); },
  utf(r) { return new TextDecoder('utf-16le').decode(this.b.slice(r.at, r.at + r.len)); },

  model(edit) {
    const v = this.v, where = new Map(); let docId = 0;
    // Each save adds to the end and says what moved. The newest word wins.
    for (let o = edit, guard = 0; o && guard < 1000; guard++) {
      const r = this.rec(o); if (r.type !== 4085) break; docId ||= v.getUint32(r.at + 16, true);
      const dir = this.rec(v.getUint32(r.at + 12, true));
      for (let q = dir.at; q + 4 <= dir.at + dir.len;) { const x = v.getUint32(q, true), id = x & 0xFFFFF, n = x >>> 20; q += 4; for (let i = 0; i < n; i++, q += 4) if (!where.has(id + i)) where.set(id + i, v.getUint32(q, true)); }
      o = v.getUint32(r.at + 8, true);
    }
    const doc = this.rec(where.get(docId)), atom = this.kid(doc, 1001); if (doc.type !== 1000 || !atom) throw new Error('That PowerPoint file could not be opened. It may be damaged.');
    const w = v.getInt32(atom.at, true) / 6, h = v.getInt32(atom.at + 4, true) / 6, env = this.kid(doc, 1010);
    this.fonts = this.kids(this.kid(env, 2005) || { at: 0, len: 0 }, 4023).map(r => this.utf({ at: r.at, len: 64 }).split('\0')[0]);
    this.other = this.levels(this.kid(env, 4003, 4));
    this.late = this.kids(this.kid(doc, 2000) || { at: 0, len: 0 }, 5000).flatMap(t => this.kids(t, 5002)).flatMap(t => this.kids(t, 5003)).flatMap(t => this.kids(t, 4014));
    const store = this.kid(this.kid(this.kid(doc, 1035), 0xF000), 0xF001); this.blips = store ? this.kids(store) : []; this.shown = new Map();

    const lists = this.kids(doc, 4080), take = inst => { const out = []; for (const r of this.kids(lists.find(l => l.inst === inst) || { at: 0, len: 0 })) { if (r.type === 1011) out.push({ at: where.get(v.getUint32(r.at, true)), id: v.getUint32(r.at + 12, true), on: v.getUint32(r.at + 12, true), texts: [] }); else if (out.length) { const s = out[out.length - 1]; if (r.type === 3999) s.texts.push([r]); else s.texts[s.texts.length - 1]?.push(r); } } return out.filter(s => s.at !== undefined); };
    const masters = new Map(take(1).map(m => [m.id, m])), slides = take(0), notes = new Map();
    for (const n of take(2)) { const c = this.rec(n.at), a = this.kid(c, 1009); if (a) notes.set(v.getUint32(a.at, true), c); }
    const load = m => { if (!m || m.done) return m; m.done = true; const c = this.rec(m.at), a = this.kid(c, 1007); m.c = c; m.up = a ? v.getUint32(a.at + 12, true) : 0; m.flags = a ? v.getUint16(a.at + 20, true) : 0; const top = m.up && m.up !== m.id ? load(masters.get(m.up)) : null; m.top = top; m.scheme = this.scheme(c) || top?.scheme; m.styles = [...(top?.styles || [])]; for (const r of this.kids(c, 4003)) m.styles[r.inst] = this.levels(r); return m; };
    for (const m of masters.values()) load(m);

    const seen = new Map(), out = slides.map(s => {
      const c = this.rec(s.at), a = this.kid(c, 1007), flags = a ? v.getUint16(a.at + 20, true) : 7, up = masters.get(a ? v.getUint32(a.at + 12, true) : 0) || [...masters.values()][0]; load(up);
      const g = { master: up, scheme: (!(flags & 2) && this.scheme(c)) || up?.scheme || this.scheme(c), texts: s.texts, on: s.id }, info = this.kid(c, 1017);
      const n = notes.get(s.id), say = n ? this.shapes(n, { ...g, texts: [] }, true).filter(i => i.of === 2).map(i => i.paras.map(p => p.runs.map(r => r.t || (r.br ? '\n' : '')).join('')).join('\n')).join('\n') : '';
      seen.set(up, (seen.get(up) || 0) + 1);
      return { up, follow: flags & 1, items: this.shapes(c, g), bg: flags & 4 ? null : this.back(c, g), notes: say, hidden: Boolean(info && v.getUint16(info.at + 10, true) & 4) };
    });
    if (!out.length) throw new Error('That presentation has no slides in it.');
    // The look most slides share becomes the file's own; the rest carry theirs.
    const main = [...seen].sort((x, y) => y[1] - x[1])[0][0], dress = m => m ? { bg: this.back(m.c, { scheme: m.scheme, master: m }) || (m.top && this.back(m.top.c, { scheme: m.scheme, master: m.top })), items: [...(m.top && m.flags & 1 ? this.shapes(m.top.c, { scheme: m.scheme, master: m.top, texts: [] }) : []), ...this.shapes(m.c, { scheme: m.scheme, master: m, texts: [] })].filter(i => !i.ph) } : { items: [] }, base = dress(main);
    return { w, h, master: base, slides: out.map(s => { if (s.up === main && s.follow) return s; const d = s.up === main ? base : dress(s.up); return { ...s, own: true, bg: s.bg || (s.up === main ? null : d.bg), items: [...(s.follow ? d.items : []), ...s.items] }; }) };
  },
  scheme(c) { const r = this.kid(c, 2032, 1) || this.kid(c, 2032); return r && Array.from({ length: 8 }, (_, i) => this.rgb(r.at + i * 4)); },
  rgb(o) { return `#${[0, 1, 2].map(i => this.b[o + i].toString(16).padStart(2, '0')).join('')}`; },
  /** A colour in a drawing: its own, or one of the eight of the design. */
  ink(n, g) { const at = n >>> 24; if (at & 8) return g.scheme?.[n & 7] || '#000000'; if (at & 0x10) return null; return `#${[n & 255, n >> 8 & 255, n >> 16 & 255].map(x => x.toString(16).padStart(2, '0')).join('')}`; },

  /* ---------- drawings ---------- */
  props(sp) {
    const p = {}, v = this.v;
    for (const r of this.kids(sp).filter(k => k.type === 0xF00B || k.type === 0xF122)) {
      let more = r.at + r.inst * 6;
      for (let i = 0; i < r.inst; i++) { const id = v.getUint16(r.at + i * 6, true), n = v.getUint32(r.at + i * 6 + 2, true), k = id & 0x3FFF; if (id & 0x8000) { if (!(k in p)) p[k] = { at: more, len: n }; more += n; } else if (!(k in p)) p[k] = n; }
    }
    return p;
  },
  back(c, g) {
    const sp = this.kid(this.kid(this.kid(c, 1036), 0xF002), 0xF004); if (!sp) return null;
    const p = this.props(sp), f = this.fill(p, g); return !f ? null : f.blob ? { blob: f.blob } : f.to ? { from: f.from, to: f.to } : { colour: f };
  },
  fill(p, g, plain = true) {
    const flags = p[0x1BF] || 0, on = flags & 0x100000 ? Boolean(flags & 0x10) : plain; if (!on) return '';
    const a = this.ink(p[0x181] ?? 0x08000004, g) || '#FFFFFF', kind = p[0x180] || 0;
    if (kind === 3 || kind === 2) { const b = this.blip(p[0x186]); if (b) return { blob: b }; }
    if (kind >= 4 && kind <= 8) { const z = this.ink(p[0x183] ?? 0x08000000, g) || '#FFFFFF', turn = 90 - (p[0x18B] ? (p[0x18B] | 0) / 65536 : 0), over = p[0x18C] | 0; return over ? { from: a, to: z, turn } : { from: z, to: a, turn }; }
    return a;
  },
  /** Everything on a slide, groups opened out. */
  shapes(c, g, notes) {
    const dg = this.kid(this.kid(c, 1036), 0xF002), out = [], v = this.v;
    const walk = (group, map) => {
      const list = this.kids(group), head = list[0]?.type === 0xF004 ? list[0] : null, from = out.length; let to = map, turn = null;
      if (head && map) {
        const s = this.kid(head, 0xF009), box = this.box(head, map);
        if (s && box) { const [l, t, r, b] = [0, 4, 8, 12].map(i => v.getInt32(s.at + i, true)); to = { l, t, kx: box.w / ((r - l) || 1), ky: box.h / ((b - t) || 1), x: box.x, y: box.y }; const p = this.props(head), f = v.getUint32(this.kid(head, 0xF00A).at + 4, true); turn = { box, rot: (p[4] | 0) / 65536, fh: f & 0x40, fv: f & 0x80, table: p[0x39F] & 1 }; }
      } else to = { l: 0, t: 0, kx: 1 / 6, ky: 1 / 6, x: 0, y: 0 };
      for (const r of list.slice(head ? 1 : 0)) { if (r.type === 0xF003) walk(r, to); else if (r.type === 0xF004) try { const i = this.shape(r, to, g, notes); if (i) out.push(...i); } catch (err) { console.warn(err); } }
      if (!turn) return;
      const mine = out.slice(from), { box: b, rot } = turn, cx = b.x + b.w / 2, cy = b.y + b.h / 2, a = rot * Math.PI / 180;
      if (turn.table) { const t = this.table(mine, b); if (t) { out.splice(from, mine.length, t); return; } }
      if (rot || turn.fh || turn.fv) for (const i of mine) {
        let x = i.x + i.w / 2 - cx, y = i.y + i.h / 2 - cy; if (turn.fh) { x = -x; i.fh = !i.fh; i.rot = -(i.rot || 0); } if (turn.fv) { y = -y; i.fv = !i.fv; i.rot = -(i.rot || 0); }
        i.x = cx + x * Math.cos(a) - y * Math.sin(a) - i.w / 2; i.y = cy + x * Math.sin(a) + y * Math.cos(a) - i.h / 2; i.rot = (i.rot || 0) + rot;
      }
    };
    for (const r of this.kids(dg || { at: 0, len: 0 }, 0xF003)) walk(r, null);
    return out;
  },
  /** PowerPoint 97 drew a table as boxes and lines. Put back together, it is a table again. */
  table(list, b) {
    const boxes = list.filter(i => i.kind === 'shape'), lines = list.filter(i => i.kind === 'line'), marks = f => { const o = []; for (const n of boxes.flatMap(f).sort((x, y) => x - y)) if (!o.length || n - o[o.length - 1] > 1.5) o.push(n); return o; };
    const xs = marks(i => [i.x, i.x + i.w]), ys = marks(i => [i.y, i.y + i.h]), near = (l, n) => l.findIndex(k => Math.abs(k - n) <= 1.5); if (boxes.length < 2 || xs.length < 2 || ys.length < 2) return null;
    const cells = boxes.map(i => { const c = near(xs, i.x), r = near(ys, i.y), L = {}; for (const [k, up, at, lo, hi] of [['L', 1, i.x, i.y, i.y + i.h], ['R', 1, i.x + i.w, i.y, i.y + i.h], ['T', 0, i.y, i.x, i.x + i.w], ['B', 0, i.y + i.h, i.x, i.x + i.w]]) { const n = lines.find(l => (up ? l.w < 1 && Math.abs(l.x - at) < 1.5 && l.y < hi - 1 && l.y + l.h > lo + 1 : l.h < 1 && Math.abs(l.y - at) < 1.5 && l.x < hi - 1 && l.x + l.w > lo + 1)); if (n) L[k] = n.line; } return { r, c, rs: near(ys, i.y + i.h) - r, cs: near(xs, i.x + i.w) - c, fill: i.fill, op: i.op, paras: i.paras || [], anchor: i.anchor, inset: i.inset, line: L }; });
    const gap = l => l.slice(1).map((n, k) => n - l[k]); return cells.some(c => c.rs < 1 || c.cs < 1) ? null : { kind: 'table', x: b.x, y: b.y, w: b.w, h: b.h, cols: gap(xs), rows: gap(ys), cells };
  },
  box(sp, m) {
    const v = this.v, c = this.kid(sp, 0xF010), k = this.kid(sp, 0xF00F);
    if (k) { const [l, t, r, b] = [0, 4, 8, 12].map(i => v.getInt32(k.at + i, true)); return { x: m.x + (l - m.l) * m.kx, y: m.y + (t - m.t) * m.ky, w: (r - l) * m.kx, h: (b - t) * m.ky }; }
    if (!c) return null;
    const [t, l, r, b] = c.len >= 16 ? [0, 4, 8, 12].map(i => v.getInt32(c.at + i, true)) : [0, 2, 4, 6].map(i => v.getInt16(c.at + i, true));
    return { x: l / 6, y: t / 6, w: (r - l) / 6, h: (b - t) / 6 };
  },
  shape(sp, map, g, notes) {
    const v = this.v, fsp = this.kid(sp, 0xF00A), flags = fsp ? v.getUint32(fsp.at + 4, true) : 0; if (flags & 0x408) return null;         // deleted, or the background
    const b = this.box(sp, map); if (!b) return null;
    const p = this.props(sp), data = this.kid(sp, 0xF011), ph = this.kid(data, 3011), type = fsp.inst, rot = p[4] ? (p[4] | 0) / 65536 : 0, q = ((rot % 180) + 180) % 180, it = { kind: 'shape', ...b, rot, fh: flags & 0x40, fv: flags & 0x80, ph: ph ? this.b[ph.at + 4] || 1 : 0 };
    if (q >= 45 && q < 135) { it.x += (it.w - it.h) / 2; it.y += (it.h - it.w) / 2; [it.w, it.h] = [it.h, it.w]; }                        // the box given is of the turned shape
    const lf = p[0x1FF] || 0, text = this.kid(sp, 0xF00D), box = text && this.text(text, g, this.kids(data || { at: 0, len: 0 }, 5000).flatMap(t => this.kids(t, 5002)).flatMap(t => this.kids(t, 5003)).flatMap(t => this.kids(t, 4012))[0]), wire = type === 20 || (type >= 32 && type <= 40), isText = type === 202 || ph;
    const lined = lf & 0x80000 ? Boolean(lf & 8) : !isText && type !== 75;
    if (lined) it.line = { c: this.ink(p[0x1C0] ?? 0x08000001, g) || '#000000', w: (p[0x1CB] ?? 9525) / 12700, dash: { 1: 'sysDash', 2: 'sysDot', 6: 'dash', 7: 'lgDash', 8: 'dashDot', 9: 'lgDashDot' }[p[0x1CE]] };
    it.head = p[0x1D0]; it.tail = p[0x1D1];
    if (p[0x104] && !wire) {
      const blob = this.blip(p[0x104]), cut = k => (p[k] | 0) / 65536;
      if (blob) return [{ ...it, kind: 'pic', blob, crop: [cut(0x102), cut(0x100), cut(0x103), cut(0x101)].map(x => Math.max(0, x)) }];
      this.lost++; return null;
    }
    if (wire) return [{ ...it, kind: 'line', prst: { 20: 'line', 32: 'straightConnector1', 33: 'bentConnector2', 34: 'bentConnector3', 38: 'curvedConnector3' }[type] || 'line', line: it.line || { c: '#000000', w: .75 } }];
    const f = this.fill(p, g, !isText); it.fill = f?.blob ? '' : f; if (p[0x182] !== undefined) it.op = p[0x182] / 65536;
    it.prst = this.SHAPES[type] || 'rect'; if (p[0x145]?.len) it.path = this.path(p);
    if (box) {
      it.paras = box.paras; it.of = box.type; it.title = !notes && (box.type === 0 || box.type === 6) && ph ? 'title' : '';
      const a = p[0x87] ?? (box.type === 0 ? 1 : 0); it.anchor = ['t', 'ctr', 'b', 't', 'ctr', 'b'][a] || 't'; if (a >= 3 && a <= 5 && box.paras.length) for (const x of it.paras) x.algn = 'ctr';
      it.wrap = p[0x85] !== 2; const e = (k, d) => (p[k] ?? d) / PX; it.inset = [e(0x81, 91440), e(0x82, 45720), e(0x83, 91440), e(0x84, 45720)];
    }
    if (f?.blob) return [{ ...it, kind: 'pic', blob: f.blob, paras: undefined }, ...(it.paras ? [{ ...it, line: null }] : [])];
    const empty = !it.fill && !it.line && !it.paras?.some(x => x.runs.length);
    return empty && !it.ph ? null : empty && !notes ? null : [it];
  },
  /** A hand-drawn outline. */
  path(p) {
    const v = this.v, list = (d, wide) => { const n = v.getUint16(d.at, true), size = v.getUint16(d.at + 4, true), big = size === 8; return Array.from({ length: n }, (_, i) => wide ? (big ? [v.getInt32(d.at + 6 + i * 8, true), v.getInt32(d.at + 10 + i * 8, true)] : [v.getInt16(d.at + 6 + i * 4, true), v.getInt16(d.at + 8 + i * 4, true)]) : v.getUint16(d.at + 6 + i * 2, true)); };
    const pts = list(p[0x145], true), l = p[0x140] | 0, t = p[0x141] | 0, r = p[0x142] ?? 21600, b = p[0x143] ?? 21600, segs = p[0x146]?.len ? list(p[0x146]) : [0x4000, pts.length - 1, 0x8000]; let i = 0, d = '';
    const pt = () => { const q = pts[i++] || pts[pts.length - 1]; return `<a:pt x="${q[0] - l}" y="${q[1] - t}"/>`; };
    for (const s of segs) {
      const kind = s >> 13, n = s & 0x1FFF;
      if (kind === 2) { if (i < pts.length) d += `<a:moveTo>${pt()}</a:moveTo>`; } else if (kind === 0) for (let k = 0; k < (n || 1) && i < pts.length; k++) d += `<a:lnTo>${pt()}</a:lnTo>`;
      else if (kind === 1) for (let k = 0; k < (n || 1) && i + 2 < pts.length; k++) d += `<a:cubicBezTo>${pt()}${pt()}${pt()}</a:cubicBezTo>`; else if (kind === 3) d += '<a:close/>'; else if (kind === 4) break;
    }
    return d.startsWith('<a:moveTo') ? { w: Math.max(1, r - l), h: Math.max(1, b - t), d } : null;
  },
  blip(n) {
    if (!n || typeof n !== 'number' || !this.pics) return null; if (this.shown.has(n)) return this.shown.get(n);
    const e = this.blips[n - 1]; let out = null;
    if (e?.type === 0xF007) {
      const at = this.v.getUint32(e.at + 28, true), pv = DocOld.view(this.pics);
      if (at + 8 <= this.pics.length) {
        const inst = pv.getUint16(at, true) >> 4, type = pv.getUint16(at + 2, true), len = pv.getUint32(at + 4, true), two = inst & 1 ? 16 : 0, from = at + 8 + 17 + two, body = this.pics.slice(from, at + 8 + len);
        if (type === 0xF01D || type === 0xF02A) out = new Blob([body], { type: 'image/jpeg' }); else if (type === 0xF01E) out = new Blob([body], { type: 'image/png' });
        else if (type === 0xF01F && body.length > 40) { const v = DocOld.view(body), bits = v.getUint16(14, true), used = v.getUint32(32, true) || (bits <= 8 ? 1 << bits : 0), h = new DataView(new ArrayBuffer(14)); h.setUint16(0, 0x424D); h.setUint32(2, body.length + 14, true); h.setUint32(10, 14 + v.getUint32(0, true) + used * 4, true); out = new Blob([h.buffer, body], { type: 'image/bmp' }); }
      }
    }
    this.shown.set(n, out); return out;
  },

  /* ---------- words ---------- */
  /** The look of a paragraph: what is said, and how many bytes it took to say. */
  paraLook(o) {
    const v = this.v, s = o, m = v.getUint32(o, true), p = {}; o += 4; const u16 = () => { const n = v.getUint16(o, true); o += 2; return n; };
    if (m & 0xF) { const f = u16(); if (m & 1) p.has = Boolean(f & 1); if (m & 4) p.hue = Boolean(f & 4); }
    if (m & 0x80) p.char = String.fromCharCode(u16()); if (m & 0x10) p.bf = u16(); if (m & 0x40) u16(); if (m & 0x20) { const at = this.b[o + 3]; p.bc = at === 0xFE ? this.rgb(o) : at < 8 ? at : undefined; o += 4; }
    if (m & 0x800) p.algn = ['l', 'ctr', 'r', 'just', 'just'][u16()] || 'l';
    if (m & 0x1000) { const n = v.getInt16(o, true); o += 2; if (n > 0) p.space = n / 100; } if (m & 0x2000) { const n = v.getInt16(o, true); o += 2; p.bef = n; } if (m & 0x4000) o += 2;
    if (m & 0x100) p.mar = u16(); if (m & 0x400) p.ind = u16(); if (m & 0x8000) o += 2;
    if (m & 0x100000) { const n = u16(); o += n * 4; } if (m & 0x10000) o += 2; if (m & 0xE0000) o += 2; if (m & 0x200000) o += 2;
    return [p, o - s];
  },
  charLook(o) {
    const v = this.v, s = o, m = v.getUint32(o, true), c = {}; o += 4;
    if (m & 0xFFFF) { const f = v.getUint16(o, true); o += 2; if (m & 1) c.b = Boolean(f & 1); if (m & 2) c.i = Boolean(f & 2); if (m & 4) c.u = Boolean(f & 4); c.late = f >> 10 & 15; }
    if (m & 0x10000) { c.font = v.getUint16(o, true); o += 2; } for (const k of [0x200000, 0x400000, 0x800000]) if (m & k) o += 2;
    if (m & 0x20000) { c.sz = v.getUint16(o, true); o += 2; } if (m & 0x40000) { const at = this.b[o + 3]; c.c = at === 0xFE ? this.rgb(o) : at < 8 ? at : undefined; o += 4; } if (m & 0x80000) { c.up = v.getInt16(o, true); o += 2; }
    return [c, o - s];
  },
  levels(r) {
    if (!r) return []; let o = r.at; const n = this.v.getUint16(o, true), out = []; o += 2;
    for (let i = 0; i < n && o < r.at + r.len; i++) { if (r.inst >= 5) o += 2; const [p, a] = this.paraLook(o); o += a; const [c, b] = this.charLook(o); o += b; out.push({ p, c }); }
    return out;
  },
  NUMS: ['alphaLcPeriod', 'alphaUcPeriod', 'arabicParenR', 'arabicPeriod', 'romanLcParenBoth', 'romanLcParenR', 'romanLcPeriod', 'romanUcPeriod', 'alphaLcParenBoth', 'alphaLcParenR', 'alphaUcParenBoth', 'alphaUcParenR', 'arabicParenBoth', 'arabicPlain'],
  /** Numbered points came later than the format, so they are told in a note at the side. */
  numbers(r) {
    const v = this.v, out = []; if (!r) return out; let o = r.at; const end = r.at + r.len, u16 = () => { const n = v.getUint16(o, true); o += 2; return n; }, u32 = () => { const n = v.getUint32(o, true); o += 4; return n; };
    while (o + 12 <= end) {
      const e = {}; let m = u32(); if (m & 0x800000) o += 2; if (m & 0x1000000) e.on = u16(); if (m & 0x2000000) { e.type = u16(); e.from = u16(); }
      m = u32(); if (m & 0x100000) o += 4;
      m = u32(); if (m & 1) o += 2; if (m & 2) o += 2; if (m & 4) o += 2; if (m & 0x20) o += 4; if (m & 0x40) o += 2; if (m & 0x200) o += 4 + v.getUint32(o, true) * 4;
      out.push(e);
    }
    return out;
  },
  text(tb, g, late) {
    const v = this.v; let list = this.kids(tb); const ref = list.find(r => r.type === 3998);
    if (ref) list = [...(g.texts[v.getUint32(ref.at, true)] || []), ...list.filter(r => r !== ref)];
    const head = list.find(r => r.type === 3999), type = head ? v.getUint32(head.at, true) : 4, body = list.find(r => r.type === 4000 || r.type === 4008); if (!body) return { type, paras: [] };
    const raw = body.type === 4000 ? this.utf(body) : [...this.b.subarray(body.at, body.at + body.len)].map(c => String.fromCharCode(c)).join(''), looks = list.find(r => r.type === 4001), nums = new Set(list.filter(r => r.type === 4056).map(r => v.getUint32(r.at, true)));
    const pr = [], cr = [], total = raw.length + 1;
    if (looks) {
      let o = looks.at; const end = looks.at + looks.len;
      for (let n = 0; n < total && o + 10 <= end;) { const c = v.getUint32(o, true), lvl = v.getUint16(o + 4, true), [p, a] = this.paraLook(o + 6); o += 6 + a; n += c; pr.push({ to: n, lvl, p }); if (!c) break; }
      for (let n = 0; n < total && o + 8 <= end;) { const c = v.getUint32(o, true), [k, a] = this.charLook(o + 4); o += 4 + a; n += c; cr.push({ to: n, c: k }); if (!c) break; }
    }
    if (ref && !late) for (const c of this.late || []) { const l = this.kids(c), i = l.findIndex(r => r.type === 4015 && v.getUint32(r.at, true) === g.on && v.getUint32(r.at + 4, true) === type); if (i >= 0 && l[i + 1]?.type === 4012) late = l[i + 1]; }
    const nums9 = this.numbers(late), base = { 5: 1, 6: 0, 7: 1, 8: 1 }[type], sty = g.master?.styles || [], at = lvl => { const sets = [this.other, ...(base !== undefined ? [sty[base]] : []), sty[type]].filter(Boolean), p = {}, c = {}; for (const s of sets) for (let i = 0; i <= Math.min(lvl, s.length - 1); i++) { Object.assign(p, s[i].p); Object.assign(c, s[i].c); } return { p, c }; };
    const paras = []; let i = 0;
    for (const line of raw.replace(/\r$/, '').split('\r')) {
      const own = pr.find(r => r.to > i) || { lvl: 0, p: {} }, up = at(own.lvl), p = { ...up.p, ...own.p }, runs = [], num = nums9[(cr.find(r => r.to > i)?.c.late) || 0], look = c => { const k = { ...up.c, ...c }; return { b: k.b, i: k.i, u: k.u, sz: k.sz, c: typeof k.c === 'number' ? g.scheme?.[k.c] : k.c || g.scheme?.[1], font: this.fonts[k.font], up: k.up }; };
      for (let j = i; j < i + line.length;) {
        const run = cr.find(r => r.to > j) || { to: 1e9, c: {} }, to = Math.min(run.to, i + line.length), k = look(run.c); let t = '';
        const push = () => { if (t) runs.push({ t, ...k }); t = ''; };
        for (; j < to; j++) { const ch = raw[j]; if (ch === '\x0B') { push(); runs.push({ br: true, ...k }); } else if (nums.has(j)) { push(); runs.push({ num: true, ...k }); } else t += ch; }
        push();
      }
      const mar = (p.mar || 0) / 6, first = (p.ind || 0) / 6, sz = runs[0]?.sz || up.c.sz || 18, f = this.fonts[p.bf] || '', ch = p.char || '•';
      const n9 = num?.on && runs.length && p.has !== false; paras.push({ num: n9 ? this.NUMS[num.type ?? 3] || 'arabicPeriod' : '', from: num?.from, bc: p.hue ? typeof p.bc === 'number' ? g.scheme?.[p.bc] : p.bc : '', algn: p.algn || (type === 6 ? 'ctr' : 'l'), lvl: own.lvl, mar: p.has || own.lvl ? mar : 0, ind: p.has ? first - mar : 0, bu: p.has && runs.length ? /wingding|symbol|webding|monotype/i.test(f) || ch >= '\uE000' ? Pptx.WING[ch] || '•' : ch : '', space: p.space && Math.abs(p.space - 1) > .01 ? p.space : 0, before: p.bef > 0 ? sz * p.bef / 100 : p.bef ? -p.bef / 8 : 0, look: look({}), runs });
      i += line.length + 1;
    }
    return { type, paras };
  }
};

/* =========================================================
   OpenDocument slides
   ========================================================= */
const OdpRead = {
  async read(file, xml) {
    const all = new Map((await Unzip.read(file)).map(p => [p.name, p.bytes])), dec = new TextDecoder(), parse = t => new DOMParser().parseFromString(t, 'application/xml');
    const content = parse(xml), styles = all.has('styles.xml') ? parse(dec.decode(all.get('styles.xml'))) : null;
    if (content.querySelector('parsererror')) throw new Error('That presentation could not be read. It may be damaged.');
    const deep = (e, n) => e ? [...e.getElementsByTagNameNS('*', n)] : [], at = (e, n) => [...(e?.attributes || [])].find(a => a.localName === n)?.value, kids = (e, ...n) => e ? [...e.children].filter(k => n.includes(k.localName)) : [];
    const len = s => { const m = /^(-?[\d.]+)(cm|mm|in|pt|px)?/.exec(s || ''); return m ? +m[1] * ({ cm: 96 / 2.54, mm: 96 / 25.4, in: 96, pt: 96 / 72 }[m[2]] || 1) : 0; }, col = s => /^#[0-9a-f]{6}$/i.test(s || '') ? s : null;
    /* A style, and those it stands on, as one list of what is said. */
    const book = new Map(), defs = new Map();
    for (const d of [styles, content]) { for (const s of deep(d, 'style')) book.set(`${at(s, 'family')}|${at(s, 'name')}`, s); for (const s of deep(d, 'default-style')) defs.set(at(s, 'family'), s); }
    const grads = new Map(deep(styles, 'gradient').map(g => [at(g, 'name'), g])), images = new Map(deep(styles, 'fill-image').map(g => [at(g, 'name'), at(g, 'href')])), lists = new Map([...deep(styles, 'list-style'), ...deep(content, 'list-style')].map(l => [at(l, 'name'), l])), faces = new Map([...deep(styles, 'font-face'), ...deep(content, 'font-face')].map(f => [at(f, 'name'), (at(f, 'font-family') || '').replace(/['"]/g, '')]));
    const say = (fam, name) => { const o = {}, chain = []; let s = book.get(`${fam}|${name}`); for (let i = 0; s && i < 20; i++) { chain.unshift(s); s = book.get(`${fam}|${at(s, 'parent-style-name')}`); } if (defs.has(fam)) chain.unshift(defs.get(fam)); for (const x of chain) for (const p of x.children) if (/-properties$/.test(p.localName)) for (const a of p.attributes) o[a.localName] = a.value; return o; };
    const pic = href => { const b = all.get((href || '').replace(/^\.\//, '')); if (!b) return null; const type = b[0] === 0x89 ? 'image/png' : b[0] === 0xFF ? 'image/jpeg' : b[0] === 0x47 ? 'image/gif' : b[0] === 0x42 && b[1] === 0x4D ? 'image/bmp' : ''; return type ? new Blob([b], { type }) : null; };
    const fill = o => { if (o.fill === 'solid') return col(o['fill-color']) || ''; if (o.fill === 'gradient') { const g = grads.get(o['fill-gradient-name']); return g ? { from: col(at(g, 'start-color')) || '#FFFFFF', to: col(at(g, 'end-color')) || '#FFFFFF', turn: 90 } : ''; } if (o.fill === 'bitmap') { const b = pic(images.get(o['fill-image-name'])); return b ? { blob: b } : ''; } return ''; };
    const look = o => ({ b: o['font-weight'] ? /bold|[6-9]00/.test(o['font-weight']) : undefined, i: /italic|oblique/.test(o['font-style'] || ''), u: o['text-underline-style'] && o['text-underline-style'] !== 'none', sz: /[a-z]$/.test(o['font-size'] || '') ? Math.round(len(o['font-size']) * 7.5) / 10 : undefined, c: col(o.color), font: faces.get(o['font-name']) || (o['font-family'] || '').replace(/['"]/g, '') || undefined });

    const words = (box, base) => {
      const paras = [];
      const para = (p, lvl, ls) => {
        const ps = { ...base, ...say('paragraph', at(p, 'style-name')) }, runs = [], walk = (n, o) => {
          for (const k of n.childNodes) {
            if (k.nodeType === 3) { const t = k.data.replace(/[\t\n\r ]+/g, ' '); if (t) runs.push({ t, ...look(o) }); } else if (k.nodeType !== 1) continue;
            else if (k.localName === 'span') walk(k, { ...o, ...say('text', at(k, 'style-name')) }); else if (k.localName === 's') runs.push({ t: ' '.repeat(+at(k, 'c') || 1), ...look(o) }); else if (k.localName === 'tab') runs.push({ t: '\t', ...look(o) }); else if (k.localName === 'line-break') runs.push({ br: true, ...look(o) }); else if (k.localName === 'page-number') runs.push({ num: true, ...look(o) }); else walk(k, o);
          }
        };
        walk(p, ps);
        const l = ls && deep(ls, '*').find(x => /^list-level-style-/.test(x.localName) && +at(x, 'level') === lvl), lp = l && deep(l, 'list-level-properties')[0], bu = !l ? '' : l.localName === 'list-level-style-number' ? (at(l, 'num-format') ? 'num' : '') : at(l, 'bullet-char') || '', ch = bu >= '\uE000' ? '•' : bu, gap = len(at(lp, 'min-label-width')) || 24, own = len(at(lp, 'space-before'));
        paras.push({ algn: { center: 'ctr', end: 'r', right: 'r', justify: 'just' }[ps['text-align']] || 'l', lvl: Math.max(0, lvl - 1), mar: ch ? own + gap : len(ps['margin-left']), ind: ch ? -gap : 0, bu: runs.length ? ch : '', num: ch === 'num' && runs.length ? { a: 'alphaLc', A: 'alphaUc', i: 'romanLc', I: 'romanUc' }[at(l, 'num-format')]?.concat(at(l, 'num-suffix') === ')' ? 'ParenR' : 'Period') || (at(l, 'num-suffix') === ')' ? 'arabicParenR' : 'arabicPeriod') : '', from: +at(l, 'start-value') || 1, bc: col(at(deep(l, 'text-properties')[0], 'color')), space: /%$/.test(ps['line-height'] || '') && ps['line-height'] !== '100%' ? parseFloat(ps['line-height']) / 100 : 0, before: len(ps['margin-top']) * .75, look: look(ps), runs });
      };
      const list = (l, lvl, ls) => { ls = lists.get(at(l, 'style-name')) || ls; for (const it of kids(l, 'list-item', 'list-header')) for (const k of it.children) k.localName === 'list' ? list(k, lvl + 1, ls) : /^(p|h)$/.test(k.localName) && para(k, lvl, it.localName === 'list-header' ? null : ls); };
      for (const k of box.children) k.localName === 'list' ? list(k, 1, null) : /^(p|h)$/.test(k.localName) && para(k, 0, null);
      return paras;
    };
    const SHAPES = { rectangle: 'rect', 'round-rectangle': 'roundRect', ellipse: 'ellipse', 'isosceles-triangle': 'triangle', 'right-triangle': 'rtTriangle', diamond: 'diamond', parallelogram: 'parallelogram', trapezoid: 'trapezoid', hexagon: 'hexagon', octagon: 'octagon', cross: 'plus', star5: 'star5', star4: 'star4', star8: 'star8', 'right-arrow': 'rightArrow', 'left-arrow': 'leftArrow', 'up-arrow': 'upArrow', 'down-arrow': 'downArrow', 'left-right-arrow': 'leftRightArrow', 'pentagon-right': 'homePlate', chevron: 'chevron', heart: 'heart', sun: 'sun', moon: 'moon', cloud: 'cloud', lightning: 'lightningBolt', can: 'can', cube: 'cube', smiley: 'smileyFace', ring: 'donut', pentagon: 'pentagon' };
    const things = (host, master) => {
      const out = [];
      const one = e => {
        const n = e.localName; if (n === 'g') { for (const k of e.children) one(k); return; }
        if (!/^(frame|custom-shape|rect|ellipse|circle|line|connector|text-box)$/.test(n)) return;
        const role = at(e, 'class'); if (master && role) return;
        const pres = [...e.attributes].find(a => a.localName === 'style-name' && /presentation/.test(a.namespaceURI))?.value, o = pres ? say('presentation', pres) : say('graphic', at(e, 'style-name'));
        if (/true/.test(at(e, 'placeholder') || '')) return;
        const it = { kind: 'shape', x: len(at(e, 'x')), y: len(at(e, 'y')), w: len(at(e, 'width')), h: len(at(e, 'height')) }, tf = at(e, 'transform') || '';
        if (tf) { let x = it.x + it.w / 2, y = it.y + it.h / 2, a = 0; for (const [, what, how] of tf.matchAll(/(rotate|translate)\s*\(([^)]*)\)/g)) { if (what === 'rotate') { const t = -parseFloat(how), c = Math.cos(t), s = Math.sin(t); [x, y] = [x * c - y * s, x * s + y * c]; a += t; } else { const [dx, dy] = how.trim().split(/[\s,]+/); x += len(dx); y += len(dy); } } it.rot = a * 180 / Math.PI; it.x = x - it.w / 2; it.y = y - it.h / 2; }
        if (o.stroke && o.stroke !== 'none') it.line = { c: col(o['stroke-color']) || '#000000', w: Math.max(.5, len(o['stroke-width']) * .75), dash: o.stroke === 'dash' ? 'dash' : '' };
        it.head = o['marker-start']; it.tail = o['marker-end'];
        if (n === 'line' || n === 'connector') { const [x1, y1, x2, y2] = ['x1', 'y1', 'x2', 'y2'].map(k => len(at(e, k))); return out.push({ ...it, kind: 'line', x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1), fh: x2 < x1, fv: y2 < y1, line: it.line || { c: '#000000', w: 1 } }); }
        if (n === 'frame') {
          const t = kids(e, 'text-box')[0], im = kids(e, 'image').map(i => pic(at(i, 'href'))).find(Boolean), tb = kids(e, 'table')[0];
          if (tb) return out.push(...table(tb, it)); if (im && !t) return out.push({ ...it, kind: 'pic', blob: im }); if (!t) return;
          it.paras = words(t, o); it.title = role === 'title' ? 'title' : '';
        } else { const geo = kids(e, 'enhanced-geometry')[0], known = SHAPES[at(geo, 'type')]; if (geo && !known) try { it.path = OdpShape.path(geo, it.w, it.h); } catch (err) { console.warn(err); } it.fh = at(geo, 'mirror-horizontal') === 'true'; it.fv = at(geo, 'mirror-vertical') === 'true'; it.prst = n === 'custom-shape' ? known || 'rect' : /ellipse|circle/.test(n) ? 'ellipse' : 'rect'; it.paras = words(e, o); }
        const f = fill(o); if (f?.blob) { out.push({ ...it, kind: 'pic', blob: f.blob }); it.line = null; } else it.fill = f; if (/%$/.test(o.opacity || '')) it.op = parseFloat(o.opacity) / 100;
        it.anchor = { middle: 'ctr', bottom: 'b' }[o['textarea-vertical-align']] || 't'; it.inset = ['left', 'top', 'right', 'bottom'].map(k => o[`padding-${k}`] !== undefined ? len(o[`padding-${k}`]) : o.padding !== undefined ? len(o.padding) : k === 'left' || k === 'right' ? 9.6 : 4.8);
        if (!it.paras?.some(p => p.runs.length) && !it.fill && !it.line) return;
        out.push(it);
      };
      const table = (t, box) => {
        const rows = deep(t, 'table-row'), wide = deep(t, 'table-column').flatMap(c => Array(+at(c, 'number-columns-repeated') || 1).fill(len(say('table-column', at(c, 'style-name'))['column-width']))), sum = wide.reduce((a, b) => a + b, 0) || 1, cells = [];
        const cols = wide.map(x => x / sum * box.w), high = rows.map(r => { const o = say('table-row', at(r, 'style-name')); return len(o['row-height'] || o['min-row-height']) || box.h / rows.length; });
        const flag = k => at(t, `use-${k}-styles`) === 'true', style = (at(t, 'template-name') || '').toUpperCase() === Pptx.TABLE.toUpperCase() ? { firstRow: flag('first-row'), lastRow: flag('last-row'), firstCol: flag('first-column'), lastCol: flag('last-column'), bandRow: flag('banding-rows'), bandCol: flag('banding-columns') } : null;
        rows.forEach((r, y) => { let x = 0; for (const c of kids(r, 'table-cell', 'covered-table-cell')) { const o = say('table-cell', at(c, 'style-name')), edge = k => { const m = /([\d.]+\w+)\s+\w+\s+(#[0-9a-f]{6})/i.exec(o[`border-${k}`] || o.border || ''); return m ? { w: Math.max(.5, len(m[1]) * .75), c: m[2] } : null; }, line = { L: edge('left'), R: edge('right'), T: edge('top'), B: edge('bottom') }; if (c.localName === 'table-cell') cells.push({ r: y, c: x, rs: +at(c, 'number-rows-spanned') || 1, cs: +at(c, 'number-columns-spanned') || 1, fill: fill(o) || col(o['background-color']) || '', paras: words(c, o), anchor: { middle: 'ctr', bottom: 'b' }[o['textarea-vertical-align'] || o['vertical-align']] || 't', line: style || Object.values(line).some(Boolean) ? line : { L: { w: .75, c: '#8A9A97' }, R: { w: .75, c: '#8A9A97' }, T: { w: .75, c: '#8A9A97' }, B: { w: .75, c: '#8A9A97' } } }); x += +at(c, 'number-columns-repeated') || 1; } });
        return [{ kind: 'table', x: box.x, y: box.y, w: box.w, h: high.reduce((a, b) => a + b, 0), cols, rows: high, cells, style }];
      };
      for (const e of host.children) one(e);
      return out;
    };
    const backOf = name => { const f = fill(say('drawing-page', name)); return !f ? null : f.blob ? f : f.to ? f : { colour: f }; };
    const pages = deep(content, 'page'); if (!pages.length) throw new Error('That presentation has no slides in it.');
    const masters = new Map(deep(styles, 'master-page').map(m => [at(m, 'name'), m])), count = {}; for (const p of pages) { const n = at(p, 'master-page-name'); count[n] = (count[n] || 0) + 1; }
    const main = Object.entries(count).sort((a, b) => b[1] - a[1])[0][0], dress = n => { const m = masters.get(n); return m ? { bg: backOf(at(m, 'style-name')), items: things(m, true) } : { items: [] }; }, base = dress(main), lay = deep(styles, 'page-layout').find(l => at(l, 'name') === at(masters.get(main), 'page-layout-name')), lp = deep(lay, 'page-layout-properties')[0];
    const row1 = deep(deep(styles, 'table-template').find(t => (at(t, 'name') || '').toUpperCase() === Pptx.TABLE.toUpperCase()), 'first-row')[0], hue = row1 && say('table-cell', at(row1, 'style-name')), accent = hue && (col(hue['fill-color']) || col(hue['background-color']));
    const model = { accent, w: len(at(lp, 'page-width')) || 1058, h: len(at(lp, 'page-height')) || 595, master: base, slides: pages.map(p => {
      const n = at(p, 'master-page-name'), d = n === main ? null : dress(n), note = kids(p, 'notes')[0], items = things(p, false), o = say('drawing-page', at(p, 'style-name'));
      return { bg: backOf(at(p, 'style-name')) || d?.bg, own: Boolean(d), items: d ? [...d.items, ...items] : items, hidden: o.visibility === 'hidden', notes: note ? deep(note, 'text-box').flatMap(b => kids(b, 'p').map(x => x.textContent)).join('\n') : '' };
    }) };
    return SlideBuild.done(model, ' Movement stays in the original.');
  }
};

/** OpenDocument tells a shape as an outline with sums in it. Worked out here into plain lines and curves. */
const OdpShape = {
  FN: { sin: Math.sin, cos: Math.cos, tan: Math.tan, atan: Math.atan, atan2: Math.atan2, sqrt: Math.sqrt, abs: Math.abs, min: Math.min, max: Math.max, if: (a, b, c) => a > 0 ? b : c },
  sum(text, name, mod) {
    const t = text.match(/\?[A-Za-z_]\w*|\$\d+|[\d.]+(?:e[-+]?\d+)?|[-+*/(),]|[A-Za-z]\w*/gi) || []; let i = 0;
    const atom = () => { const k = t[i++]; if (k === '-') return -atom(); if (k === '+') return atom(); if (k === '(') { const n = add(); i++; return n; } if (k?.[0] === '$') return mod[+k.slice(1)] || 0; if (/^[\d.]/.test(k || '')) return parseFloat(k); if (k?.[0] === '?') return name(k.slice(1)); if (this.FN[k] && t[i] === '(') { const a = []; i++; do a.push(add()); while (t[i++] === ','); return this.FN[k](...a); } return name(k || ''); };
    const mul = () => { let n = atom(); while (t[i] === '*' || t[i] === '/') { const d = t[i++] === '/', m = atom(); n = d ? (m ? n / m : 0) : n * m; } return n; }, add = () => { let n = mul(); while (t[i] === '+' || t[i] === '-') n += t[i++] === '-' ? -mul() : mul(); return n; };
    return add();
  },
  path(geo, w, h) {
    const at = n => [...geo.attributes].find(a => a.localName === n)?.value || '', [l, t, W, H] = (at('viewBox') || '0 0 21600 21600').trim().split(/[\s,]+/).map(Number), mod = at('modifiers').trim().split(/[\s,]+/).map(Number), eq = new Map([...geo.children].filter(k => k.localName === 'equation').map(k => [[...k.attributes].find(a => a.localName === 'name')?.value, [...k.attributes].find(a => a.localName === 'formula')?.value || '0'])), kept = new Map();
    const known = { left: l, top: t, right: l + W, bottom: t + H, width: W, height: H, logwidth: w * PX / 360, logheight: h * PX / 360, pi: Math.PI, xstretch: 0, ystretch: 0, hasstroke: 1, hasfill: 1 };
    const name = n => { if (kept.has(n)) return kept.get(n); if (!eq.has(n)) return known[n] || 0; kept.set(n, 0); const v = this.sum(eq.get(n), name, mod); kept.set(n, Number.isFinite(v) ? v : 0); return kept.get(n); };
    const src = at('enhanced-path').match(/[A-Za-z](?![A-Za-z\d])|\?[A-Za-z_]\w*|\$\d+|-?[\d.]+(?:e-?\d+)?/g) || [], out = []; let i = 0, x = 0, y = 0;
    const more = () => i < src.length && !/^[A-Za-z]$/.test(src[i]), n = () => { const k = src[i++]; return k[0] === '?' ? name(k.slice(1)) : k[0] === '$' ? mod[+k.slice(1)] || 0 : +k; }, go = (k, ...p) => { out.push([k, p]); x = p[p.length - 2]; y = p[p.length - 1]; };
    const arc = (cx, cy, rx, ry, a, s) => { const k = Math.max(1, Math.ceil(Math.abs(s) / (Math.PI / 2))), d = s / k, f = 4 / 3 * Math.tan(d / 4); for (let j = 0; j < k; j++, a += d) { const b = a + d, [p, q, r, u] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)]; go('C', cx + rx * (p - f * q), cy + ry * (q + f * p), cx + rx * (r + f * u), cy + ry * (u - f * r), cx + rx * r, cy + ry * u); } };
    while (i < src.length) {
      const c = src[i++]; let first = true, side = c === 'X';
      if (c === 'Z') { out.push(['Z', []]); continue; } if (/[NFS]/.test(c)) continue;
      while (more()) {
        if (c === 'M') { go(first ? 'M' : 'L', n(), n()); } else if (c === 'L') go('L', n(), n()); else if (c === 'C') go('C', n(), n(), n(), n(), n(), n());
        else if (c === 'Q') { const [a, b, d, e] = [n(), n(), n(), n()]; go('C', x + (a - x) * 2 / 3, y + (b - y) * 2 / 3, d + (a - d) * 2 / 3, e + (b - e) * 2 / 3, d, e); }
        else if (c === 'X' || c === 'Y') { const a = n(), b = n(), k = .5523; side ? go('C', x + (a - x) * k, y, a, b - (b - y) * k, a, b) : go('C', x, y + (b - y) * k, a - (a - x) * k, b, a, b); side = !side; }
        else if (c === 'T' || c === 'U') { const [cx, cy, rx, ry, a, b] = [n(), n(), n(), n(), n() * Math.PI / 180, n() * Math.PI / 180]; let s = b - a; if (Math.abs(s) > 2 * Math.PI) s = 2 * Math.PI; if (!s && a !== b) s = 2 * Math.PI; go(c === 'U' || !out.length ? 'M' : 'L', cx + rx * Math.cos(a), cy + ry * Math.sin(a)); arc(cx, cy, rx, ry, a, s); }
        else if (/[ABWV]/.test(c)) {
          const [x1, y1, x2, y2, x3, y3, x4, y4] = [n(), n(), n(), n(), n(), n(), n(), n()], cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, rx = Math.abs(x2 - x1) / 2, ry = Math.abs(y2 - y1) / 2; if (!rx || !ry) continue;
          const a = Math.atan2((y3 - cy) / ry, (x3 - cx) / rx), b = Math.atan2((y4 - cy) / ry, (x4 - cx) / rx), cw = c === 'W' || c === 'V'; let s = b - a; if (cw) while (s <= 1e-6) s += 2 * Math.PI; else while (s >= -1e-6) s -= 2 * Math.PI;
          go(c === 'B' || c === 'V' || !out.length ? 'M' : 'L', cx + rx * Math.cos(a), cy + ry * Math.sin(a)); arc(cx, cy, rx, ry, a, s);
        } else n();
        first = false;
      }
    }
    if (out[0]?.[0] !== 'M' || out.length < 2) return null;
    // Corners stay round when the shape is stretched: what lies past the stretch point moves, and is not pulled.
    const sx = +at('path-stretchpoint-x'), sy = +at('path-stretchpoint-y'), wide = w / W, tall = h / H, k = Math.min(wide, tall), mid = sx > 0 && sx < W && sy > 0 && sy < H, pt = (a, b) => mid ? [(a - l) * k + (a - l > sx ? w - W * k : 0), (b - t) * k + (b - t > sy ? h - H * k : 0)] : [(a - l) * wide, (b - t) * tall];
    const say = p => { let s = ''; for (let j = 0; j < p.length; j += 2) { const [a, b] = pt(p[j], p[j + 1]); s += `<a:pt x="${Math.round(a * 100)}" y="${Math.round(b * 100)}"/>`; } return s; }, tag = { M: 'moveTo', L: 'lnTo', C: 'cubicBezTo' };
    return { w: Math.max(1, Math.round(w * 100)), h: Math.max(1, Math.round(h * 100)), d: out.map(([c, p]) => c === 'Z' ? '<a:close/>' : `<a:${tag[c]}>${say(p)}</a:${tag[c]}>`).join('') };
  }
};
