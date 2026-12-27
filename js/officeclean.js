/* Fylunor — what a Word, Excel or PowerPoint file carries that nobody meant to
 * send, and taking it out: names and dates, comments, the old words behind
 * tracked changes, hidden words, tabs and slides, notes, links to other files,
 * and the place and date inside its photos.
 *
 * The file is edited, not converted (js/pptx.js holds the parts of the ZIP). A
 * part that nothing points to any more is dropped, so what is taken out is gone
 * and not only out of sight. Afterwards the file is looked through again.
 */
const OfficeHidden = {
  KINDS: { who: 'Who made it, when and where', notes: 'Comments', changes: 'Changes still marked, and the words they replaced', words: 'Hidden words', tabs: 'Hidden tabs', rows: 'Hidden rows and columns', slides: 'Hidden slides', speak: 'Speaker notes', off: 'Things that are off the slide or switched off', outside: 'Links to other files', photos: 'Place, date and camera inside its photos', cut: 'Parts that were cut off its pictures', macros: 'Small programs (macros)' },
  /** What the taking out does, where that is not plain. */
  DOES: { changes: 'All of them are accepted, and the old words are removed', tabs: 'Cells that use them keep their numbers', rows: 'They are shown again, so you can see what is in them', outside: 'The numbers stay, the link goes', macros: 'The file becomes an ordinary one' },
  safe: s => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),

  async open(blob) {
    const p = new Pptx(); let list; try { list = await Unzip.read(blob); } catch { list = []; } for (const x of list) p.parts.set(x.name, x.bytes); p.main = [...p.rels('').values()].find(r => r.type === 'officeDocument')?.target;
    if (!p.main || !p.parts.has(p.main)) throw new Error('That file could not be read. Files from before 2007 (.doc, .xls, .ppt) have to be changed with “Change file kind” first.'); if (/\.bin$/.test(p.main)) throw new Error('This is an .xlsb file. Save it as .xlsx in Excel first.');
    p.kind = /^word\//.test(p.main) ? 'doc' : /^ppt\//.test(p.main) ? 'deck' : 'sheet'; if (p.kind === 'deck') p.start(); return p;
  },
  async save(p) { const list = [...p.parts].map(([name, b]) => ({ name, blob: new Blob([b]) })).sort((a, b) => (b.name === '[Content_Types].xml') - (a.name === '[Content_Types].xml')); return new Uint8Array(await (await Zip.write(list, { squeeze: /\.(xml|rels|vml|bin|emf|wmf)$/i })).arrayBuffer()); },
  /** Every part that something still points to stays. The rest goes. */
  sweep(p) {
    const real = new Map([...p.parts.keys()].map(n => [n.toLowerCase(), n])), seen = new Set(), go = n => { for (const r of p.rels(n).values()) { if (r.out) continue; let t = r.target; if (!p.parts.has(t)) { try { t = real.get(decodeURIComponent(t).toLowerCase()); } catch { t = null; } } if (t && !seen.has(t)) { seen.add(t); go(t); } } }; go('');
    for (const n of [...p.parts.keys()]) if (n !== '[Content_Types].xml' && !/(^|\/)_rels\/[^/]*\.rels$/.test(n) && !seen.has(n)) p.drop(n);
  },
  of: (p, name, ...types) => [...p.rels(name).values()].filter(r => types.includes(r.type)),
  /** The parts of a document that hold words, or the tabs of a spreadsheet, or its slides. */
  body(p) {
    if (p.kind === 'doc') return [p.main, ...this.of(p, p.main, 'header', 'footer', 'footnotes', 'endnotes').map(r => r.target)].filter((n, i, l) => p.parts.has(n) && l.indexOf(n) === i); if (p.kind === 'deck') return [...p.slides];
    const rels = p.rels(p.main); return this.tabs(p).map(e => rels.get(PtRid(e, 'id'))?.target).filter(t => t && p.parts.has(t));
  },
  tabs: p => PtDeep(p.xml(p.main), 'sheet').filter(e => e.parentNode.localName === 'sheets'),
  veiled: e => /hidden/i.test(e.getAttribute('state') || ''),
  text: (el, tag = 't') => PtDeep(el, tag).map(t => t.textContent).join(''),
  on: e => e && !/^(0|false|off)$/.test(e.getAttributeNS(e.namespaceURI, 'val') || e.getAttribute('w:val') || ''),

  /* ---------- looking ---------- */
  async report(p) {
    const r = {}, add = (k, say, n = 1) => { const x = r[k] ||= { n: 0, say: [] }; x.n += n; const s = String(say || '').replace(/\s+/g, ' ').trim().slice(0, 90); if (s && !x.say.includes(s) && x.say.length < 12) x.say.push(s); }, one = (x, n) => PtDeep(x, n)[0]?.textContent.trim(), day = t => { const d = new Date(t); return isNaN(d) ? '' : PdfDraw.day(d); };
    for (const f of this.of(p, '', 'core-properties')) { const x = p.xml(f.target); for (const [k, v] of [['By', one(x, 'creator')], ['Last saved by', one(x, 'lastModifiedBy')], ['Titled', one(x, 'title')], ['About', one(x, 'subject')], ['Search words', one(x, 'keywords')], ['Says', one(x, 'description')], ['Made on', day(one(x, 'created'))], ['Changed on', day(one(x, 'modified'))], ['Printed on', day(one(x, 'lastPrinted'))]]) if (v) add('who', `${k} ${v}`); }
    for (const f of this.of(p, '', 'extended-properties')) { const x = p.xml(f.target); for (const [k, v] of [['Company', one(x, 'Company')], ['Manager', one(x, 'Manager')], ['Minutes of work', +one(x, 'TotalTime') ? one(x, 'TotalTime') : '']]) if (v) add('who', `${k} ${v}`); }
    for (const f of this.of(p, '', 'custom-properties')) for (const e of PtDeep(p.xml(f.target), 'property')) add('who', e.getAttribute('name')); if (this.of(p, '', 'thumbnail').length) add('who', 'A small picture of the first page');
    const body = this.body(p); if (p.kind === 'sheet') for (const e of PtDeep(p.xml(p.main), 'absPath')) add('who', `Kept in ${e.getAttribute('url')}`); if (body.some(n => this.of(p, n, 'printerSettings').length)) add('who', 'The name of a printer'); if (p.kind === 'doc') for (const s of this.of(p, p.main, 'settings')) for (const t of this.of(p, s.target, 'attachedTemplate')) add('who', `Template ${decodeURIComponent(t.target).replace(/^file:\/+/, '')}`);
    if (p.kind === 'doc') {
      const sty = this.of(p, p.main, 'styles')[0], veil = this.veil(p, sty); for (const c of this.of(p, p.main, 'comments')) for (const e of PtDeep(p.xml(c.target), 'comment')) add('notes', this.text(e));
      for (const n of body) {
        const x = p.xml(n); for (const e of PtDeep(x, 'del')) { if (/^(rPr|trPr)$/.test(e.parentNode.localName)) { if (e.parentNode.localName === 'trPr') add('changes', 'A row taken out'); continue; } add('changes', this.text(e, 'delText') ? `Taken out: ${this.text(e, 'delText')}` : ''); }
        for (const e of [...PtDeep(x, 'ins'), ...PtDeep(x, 'moveTo')]) if (!/^(rPr|trPr)$/.test(e.parentNode.localName)) add('changes', this.text(e) ? `Added: ${this.text(e)}` : ''); const styled = ['rPrChange', 'pPrChange', 'sectPrChange', 'tblPrChange', 'tcPrChange', 'trPrChange'].reduce((a, k) => a + PtDeep(x, k).length, 0); if (styled) add('changes', 'How it looked before', styled);
        for (const e of this.dark(x, veil)) add('words', this.text(e));
      }
    }
    if (p.kind === 'sheet') {
      const tabs = this.tabs(p), rels = p.rels(p.main); for (const e of tabs) if (this.veiled(e)) add('tabs', e.getAttribute('name')); for (const f of this.of(p, p.main, 'externalLink')) add('outside', decodeURIComponent([...p.rels(f.target).values()].find(l => l.out)?.target || '').split(/[\\/]/).pop());
      for (const e of tabs) { const n = rels.get(PtRid(e, 'id'))?.target; if (!n || !p.parts.has(n) || !/\.xml$/.test(n)) continue; for (const c of [...this.of(p, n, 'comments'), ...this.of(p, n, 'threadedComment')]) if (p.parts.has(c.target)) for (const m of [...PtDeep(p.xml(c.target), 'comment'), ...PtDeep(p.xml(c.target), 'threadedComment')]) if (!/^\[Threaded comment\]/.test(this.text(m))) add('notes', this.text(m) || this.text(m, 'text')); if (this.veiled(e)) continue; const k = this.shut(p.xml(n)); if (k) add('rows', e.getAttribute('name'), k); }
    }
    if (p.kind === 'deck') for (const [i, n] of p.slides.entries()) {
      const x = p.xml(n), t = `Slide ${i + 1}`; if (/^(0|false)$/.test(x.documentElement.getAttribute('show') || '')) add('slides', t); for (const c of this.of(p, n, 'comments')) for (const m of PtDeep(p.xml(c.target), 'cm')) add('notes', this.text(m, 'text') || this.text(m));
      const say = this.said(p, n); if (say) add('speak', `${t}: ${say}`); for (const s of this.unseen(p, n)) add('off', `${t}: ${this.text(s) || PtDeep(s, 'cNvPr')[0]?.getAttribute('name') || 'a shape'}`);
    }
    for (const [n, b] of p.parts) if (/\/media\/[^/]+\.(jpe?g|png|webp)$/i.test(n) && typeof b !== 'string') { const got = FileTools.strip(b); if (got?.found.length) add('photos', FileTools.say(got.found)); }
    const cut = this.cropped(p).length; if (cut) add('cut', '', cut); if ([...p.parts.keys()].some(n => /vbaProject\.bin$/i.test(n))) add('macros', 'They can run when the file is opened'); return r;
  },
  /** Character styles that hide what is written in them. */
  veil(p, sty) { return new Set(sty && p.parts.has(sty.target) ? PtDeep(p.xml(sty.target), 'style').filter(s => s.getAttribute('w:type') === 'character' && this.on(PtKid(PtKid(s, 'rPr'), 'vanish'))).map(s => s.getAttribute('w:styleId')) : []); },
  dark(x, veil) { return PtDeep(x, 'r').filter(e => { const pr = PtKid(e, 'rPr'); if (!pr || !PtKid(e, 't', 'drawing', 'pict', 'object')) return false; const v = PtKid(pr, 'vanish'); return v ? this.on(v) : veil.has(PtKid(pr, 'rStyle')?.getAttribute('w:val')); }); },
  /** How many rows and columns of a tab are not shown. */
  shut(x) { return PtDeep(x, 'row').filter(e => /^(1|true)$/.test(e.getAttribute('hidden') || '') && PtKid(e, 'c')).length + PtDeep(x, 'col').filter(e => /^(1|true)$/.test(e.getAttribute('hidden') || '') && +e.getAttribute('max') < 16384).reduce((n, e) => n + +e.getAttribute('max') - +e.getAttribute('min') + 1, 0); },
  said(p, n) { const t = p.linked(n, 'notesSlide'); if (!t || !p.parts.has(t)) return ''; return PtDeep(p.xml(t), 'sp').filter(s => PtDeep(s, 'ph')[0]?.getAttribute('type') === 'body').map(s => this.text(s)).join(' ').trim(); },
  /** Shapes that are switched off, or lie wholly outside the slide. Those that an animation needs are left. */
  unseen(p, n) {
    const x = p.xml(n), used = new Set(PtDeep(PtDeep(x, 'timing')[0], 'spTgt').map(e => e.getAttribute('spid'))); return PtKids(Pptx.tree(x), 'sp', 'pic', 'grpSp', 'graphicFrame', 'cxnSp').filter(s => { const c = PtDeep(s, 'cNvPr')[0]; if (used.has(c?.getAttribute('id'))) return false; if (/^(1|true)$/.test(c?.getAttribute('hidden') || '')) return true; const f = PtPath(s, 'spPr', 'xfrm') || PtPath(s, 'grpSpPr', 'xfrm') || PtKid(s, 'xfrm'), o = PtKid(f, 'off'), e = PtKid(f, 'ext'); if (!o || !e) return false; const X = PtNum(o, 'x'), Y = PtNum(o, 'y'); return X + PtNum(e, 'cx') <= 0 || Y + PtNum(e, 'cy') <= 0 || X >= p.cx || Y >= p.cy; });
  },
  /** Pictures shown only in part, while the whole of them is still in the file. */
  cropped(p) {
    const out = []; for (const n of p.parts.keys()) if (/^(word|ppt|xl)\/.*\.xml$/.test(n) && /(document|header\d*|footer\d*|slide\d+|drawing\d+)\.xml$/.test(n) && p.parts.has(Pptx.relsOf(n))) for (const s of PtDeep(p.xml(n), 'srcRect')) { const v = ['l', 't', 'r', 'b'].map(k => PtNum(s, k) / 1e5), b = PtKid(s.parentNode, 'blip'), id = b && PtRid(b, 'embed'), part = id && p.rels(n).get(id)?.target; if (v.some(q => q > .002) && v.every(q => q >= 0) && v[0] + v[2] < 1 && v[1] + v[3] < 1 && part && p.parts.has(part) && /\.(jpe?g|png|webp|bmp|gif)$/i.test(part) && !PtDeep(b, 'svgBlip').length) out.push({ n, s, b, id, part, v }); } return out;
  },

  /* ---------- taking out ---------- */
  async take(p, on) {
    const body = this.body(p), done = new Set(), touch = n => done.add(n), gone = (n, id) => p.unlink(n, id);
    if (on.who) {
      for (const f of this.of(p, '', 'core-properties', 'extended-properties', 'custom-properties', 'thumbnail')) gone('', f.id); for (const n of body) for (const f of this.of(p, n, 'printerSettings')) { for (const e of PtDeep(p.xml(n), 'pageSetup')) for (const a of [...e.attributes]) if (a.localName === 'id') e.removeAttributeNode(a); touch(n); gone(n, f.id); }
      if (p.kind === 'doc') for (const n of [...body, ...this.of(p, p.main, 'settings', 'styles', 'numbering', 'comments').map(f => f.target)]) { if (!p.parts.has(n)) continue; const x = p.xml(n); for (const e of x.getElementsByTagName('*')) for (const a of [...e.attributes]) if (/^rsid/i.test(a.localName)) e.removeAttributeNode(a); for (const e of [...PtDeep(x, 'rsids'), ...PtDeep(x, 'attachedTemplate'), ...PtDeep(x, 'rsid')]) e.remove(); for (const f of this.of(p, n, 'attachedTemplate')) gone(n, f.id); touch(n); }
      if (p.kind === 'sheet') { const x = p.xml(p.main); for (const e of PtDeep(x, 'absPath')) { let q = e; while (q.parentNode.localName !== 'workbook' && q.parentNode !== x) q = q.parentNode; q.remove(); } for (const e of PtDeep(x, 'fileSharing')) e.removeAttribute('userName'); touch(p.main); }
    } else if (on.tabs) for (const f of this.of(p, '', 'extended-properties')) { for (const k of ['TitlesOfParts', 'HeadingPairs']) PtDeep(p.xml(f.target), k)[0]?.remove(); touch(f.target); }
    if (p.kind === 'doc') {
      if (on.changes) for (const n of body) { this.accept(p.xml(n)); touch(n); }
      if (on.words) { const veil = this.veil(p, this.of(p, p.main, 'styles')[0]); for (const n of body) { for (const e of this.dark(p.xml(n), veil)) { const q = e.closest?.('p') || e.parentNode; e.remove(); this.bare(q); } touch(n); } }
      if (on.notes) { for (const n of body) { const x = p.xml(n); for (const k of ['commentRangeStart', 'commentRangeEnd']) for (const e of PtDeep(x, k)) e.remove(); for (const e of PtDeep(x, 'commentReference')) { const q = e.parentNode; e.remove(); if (q.localName === 'r' && !PtKids(q).some(k => k.localName !== 'rPr')) q.remove(); } touch(n); } for (const f of this.of(p, p.main, 'comments', 'commentsExtended', 'commentsIds', 'commentsExtensible', 'people')) gone(p.main, f.id); }
    }
    if (p.kind === 'sheet') {
      if (on.notes) { for (const n of body) for (const f of this.of(p, n, 'comments', 'threadedComment', 'vmlDrawing')) { if (f.type === 'vmlDrawing') { const t = p.text(f.target) || '', other = (t.match(/ObjectType="(?!Note")/g) || []).length; if (!this.of(p, n, 'comments').length && !/ObjectType="Note"/.test(t)) continue; if (other) { p.parts.set(f.target, t.replace(/<v:shape\b(?:(?!<\/v:shape>)[\s\S])*?ObjectType="Note"[\s\S]*?<\/v:shape>/g, '')); continue; } const x = p.xml(n), ref = PtDeep(x, 'legacyDrawing').find(e => PtRid(e, 'id') === f.id); if (!ref) continue; ref.remove(); touch(n); } gone(n, f.id); } for (const f of this.of(p, p.main, 'person')) gone(p.main, f.id); }
      if (on.rows) for (const n of body) { const x = p.xml(n); for (const e of [...PtDeep(x, 'row'), ...PtDeep(x, 'col')]) if (e.hasAttribute('hidden')) { e.removeAttribute('hidden'); if (e.localName === 'col' && !PtNum(e, 'width')) { e.setAttribute('width', '10'); e.setAttribute('customWidth', '1'); } } for (const e of PtDeep(x, 'filterColumn')) e.remove(); touch(n); }
      if (on.tabs || on.outside) this.values(p, on, touch);
    }
    if (p.kind === 'deck') {
      if (on.off) for (const n of p.slides) { for (const s of this.unseen(p, n)) s.remove(); touch(n); }
      if (on.speak) for (const n of p.slides) for (const f of this.of(p, n, 'notesSlide')) gone(n, f.id);
      if (on.notes) { for (const n of p.slides) for (const f of this.of(p, n, 'comments')) gone(n, f.id); for (const f of this.of(p, p.main, 'commentAuthors', 'authors')) gone(p.main, f.id); }
      if (on.slides) for (let i = p.slides.length - 1; i >= 0; i--) if (/^(0|false)$/.test(p.xml(p.slides[i]).documentElement.getAttribute('show') || '')) { if (p.slides.length < 2) throw new Error('Every slide is hidden, so taking them out would leave nothing.'); p.dropSlide(i); }
    }
    if (on.cut) for (const c of this.cropped(p)) { const blob = new Blob([p.parts.get(c.part)]), im = await createImageBitmap(blob).catch(() => null); if (!im) continue; const [l, t, r, b] = c.v, w = Math.max(1, Math.round(im.width * (1 - l - r))), h = Math.max(1, Math.round(im.height * (1 - t - b))), k = Pic.canvas(w, h), jpg = /\.jpe?g$/i.test(c.part), ext = jpg ? 'jpg' : 'png'; k.getContext('2d').drawImage(im, Math.round(im.width * l), Math.round(im.height * t), w, h, 0, 0, w, h); im.close(); const to = p.free(c.part.replace(/[^/]*$/, 'cut'), ext); p.parts.set(to, new Uint8Array(await (await Pic.encode(k, jpg ? 'image/jpeg' : 'image/png', .93)).arrayBuffer())); p.typed(to, jpg ? 'image/jpeg' : 'image/png'); const id = p.link(c.n, 'image', to); for (const a of c.b.attributes) if (a.localName === 'embed') a.value = id; c.s.remove(); touch(c.n); if (!new XMLSerializer().serializeToString(p.xml(c.n)).includes(`"${c.id}"`)) gone(c.n, c.id); }
    if (on.photos) for (const [n, b] of [...p.parts]) if (/\/media\/[^/]+\.(jpe?g|png|webp)$/i.test(n) && typeof b !== 'string') { const got = FileTools.strip(b); if (got?.found.length) p.parts.set(n, got.bytes); }
    if (on.macros) this.plain(p); for (const n of done) if (p.parts.has(n)) p.keep(n); this.sweep(p);
  },
  /** A paragraph with nothing left in it goes, unless a cell or the page needs one. */
  bare(q) { while (q && q.localName !== 'p') q = q.parentNode; if (!q || PtKids(q).some(k => k.localName !== 'pPr') || PtDeep(q, 'sectPr').length) return; const up = q.parentNode, near = up && PtKids(up, 'p'); if (near && (near.length > 1 && !(up.localName === 'tc' && up.lastElementChild === q))) q.remove(); },
  /** Every tracked change taken as it is meant. */
  accept(x) {
    for (const k of ['rPrChange', 'pPrChange', 'sectPrChange', 'tblPrChange', 'tcPrChange', 'trPrChange', 'tblGridChange', 'tblPrExChange', 'numberingChange']) for (const e of PtDeep(x, k)) e.remove();
    for (const tr of PtDeep(x, 'tr')) { const pr = PtKid(tr, 'trPr'); if (PtKid(pr, 'del')) tr.remove(); else PtKid(pr, 'ins')?.remove(); } for (const t of PtDeep(x, 'tbl')) if (!PtKid(t, 'tr')) t.remove(); for (const e of PtDeep(x, 'cellDel')) e.parentNode.parentNode.remove(); for (const k of ['cellIns', 'cellMerge']) for (const e of PtDeep(x, k)) e.remove();
    const joins = []; for (const q of PtDeep(x, 'p')) { const pr = PtPath(q, 'pPr', 'rPr'); if (!pr) continue; for (const k of ['ins', 'moveTo']) PtKid(pr, k)?.remove(); const d = PtKid(pr, 'del', 'moveFrom'); if (d) { d.remove(); joins.push(q); } }
    for (const k of ['del', 'moveFrom', 'moveFromRangeStart', 'moveFromRangeEnd', 'moveToRangeStart', 'moveToRangeEnd']) for (const e of PtDeep(x, k)) e.remove(); for (const k of ['ins', 'moveTo']) for (const e of PtDeep(x, k)) e.replaceWith(...e.childNodes);
    for (const q of joins) { let next = q.nextElementSibling; while (next && /^(bookmark(Start|End)|proofErr)$/.test(next.localName)) next = next.nextElementSibling; if (next?.localName !== 'p') { this.bare(q); continue; } const pr = PtKid(next, 'pPr'), all = [...q.childNodes].filter(c => c.localName !== 'pPr'); if (pr) pr.after(...all); else next.prepend(...all); q.remove(); }
  },
  /** Hidden tabs and other files let go: what used them keeps the number it shows. */
  values(p, on, touch) {
    const wb = p.xml(p.main), rels = p.rels(p.main), tabs = this.tabs(p), file = e => rels.get(PtRid(e, 'id'))?.target, caches = this.of(p, p.main, 'pivotCacheDefinition').map(f => PtDeep(p.xml(f.target), 'worksheetSource')[0]?.getAttribute('sheet')?.toLowerCase());
    let hide = on.tabs ? tabs.filter(this.veiled) : []; if (hide.length === tabs.length) throw new Error('Every tab is hidden, so taking them out would leave nothing.'); for (const e of hide.filter(e => caches.includes(e.getAttribute('name').toLowerCase()))) { e.removeAttribute('state'); hide = hide.filter(q => q !== e); }        // a summary table is made from it
    const stay = tabs.filter(e => !hide.includes(e)), names = hide.map(e => this.safe(e.getAttribute('name'))), quoted = hide.map(e => this.safe(e.getAttribute('name').replace(/'/g, "''"))), own = [], tests = [];
    if (hide.length) { tests.push(new RegExp(`(^|[^\\p{L}\\p{N}_.'])(${names.join('|')})!|'(?:[^']*:)?(${quoted.join('|')})(?::[^']*)?'!`, 'iu')); for (const e of hide) for (const t of this.of(p, file(e), 'table')) own.push(PtDeep(p.xml(t.target), 'table')[0]?.getAttribute('displayName')); } if (on.outside) tests.push(/\[\d+\]/); const hits = f => tests.some(t => t.test(f));
    const at = new Map(stay.map((e, i) => [tabs.indexOf(e), i])); for (const d of PtDeep(wb, 'definedName')) { const l = d.getAttribute('localSheetId'); if (hits(d.textContent) || (l !== null && !at.has(+l))) { if (!d.getAttribute('name').startsWith('_xlnm')) own.push(d.getAttribute('name')); d.remove(); } else if (l !== null) d.setAttribute('localSheetId', at.get(+l)); } if (PtDeep(wb, 'definedNames')[0] && !PtDeep(wb, 'definedName').length) PtDeep(wb, 'definedNames')[0].remove();
    if (own.filter(Boolean).length) tests.push(new RegExp(`(^|[^\\p{L}\\p{N}_.])(${own.filter(Boolean).map(this.safe).join('|')})(?![\\p{L}\\p{N}_.(])`, 'iu'));
    for (const v of PtDeep(wb, 'workbookView')) { const a = +(v.getAttribute('activeTab') || 0); v.setAttribute('activeTab', at.get(a) ?? 0); v.removeAttribute('firstSheet'); } const used = new Set();
    for (const e of stay) {
      const n = file(e); if (!n || !p.parts.has(n)) continue; const x = p.xml(n), shared = new Set(); let some = false;
      const sums = PtDeep(x, 'f').filter(f => f.parentNode.localName === 'c'); for (const f of sums) if (hits(f.textContent)) { if (f.getAttribute('t') === 'shared') shared.add(f.getAttribute('si')); else { f.remove(); some = true; } } for (const f of sums) if (f.parentNode && f.getAttribute('t') === 'shared' && shared.has(f.getAttribute('si'))) { f.remove(); some = true; }
      // Drop-down lists, colour rules and tiny charts that look at them go whole, with any box that is left empty.
      for (const k of ['dataValidation', 'cfRule', 'sparkline']) for (const q of PtDeep(x, k)) if ([...PtDeep(q, 'formula1'), ...PtDeep(q, 'formula2'), ...PtDeep(q, 'formula'), ...PtDeep(q, 'f')].some(f => hits(f.textContent))) { let up = q.parentNode; q.remove(); some = true; while (up.localName !== 'worksheet' && !PtKids(up).some(c => !/^(sqref|color\w+)$/.test(c.localName))) { const next = up.parentNode; up.remove(); up = next; } if (up.hasAttribute('count')) up.setAttribute('count', PtKids(up).length); }
      if (at.get(tabs.indexOf(e)) === 0) for (const v of PtDeep(x, 'sheetView')) if (hide.some(h => tabs.indexOf(h) === +(PtDeep(wb, 'workbookView')[0]?.getAttribute('activeTab') || 0))) v.setAttribute('tabSelected', '1'); if (some) touch(n);
      for (const c of PtDeep(x, 'c')) if (c.getAttribute('t') === 's') used.add(+PtKid(c, 'v')?.textContent);
      for (const d of this.of(p, n, 'drawing')) for (const c of this.of(p, d.target, 'chart')) { const y = p.xml(c.target); let hit = false; for (const ref of [...PtDeep(y, 'numRef'), ...PtDeep(y, 'strRef')]) { if (!hits(PtKid(ref, 'f')?.textContent || '')) continue; hit = true; const cache = PtKid(ref, 'numCache', 'strCache'), q = m => y.createElementNS(ref.namespaceURI, `c:${m}`); if (ref.parentNode.localName === 'tx') { const v = q('v'); v.textContent = this.text(cache, 'v'); ref.replaceWith(v); } else { const lit = q(ref.localName === 'numRef' ? 'numLit' : 'strLit'); if (cache) lit.append(...cache.childNodes); ref.replaceWith(lit); } } if (hit) { for (const e of PtDeep(y, 'externalData')) { const id = PtRid(e, 'id'); e.remove(); if (id) p.unlink(c.target, id); } touch(c.target); } }
    }
    if (hide.length) { for (const s of this.of(p, p.main, 'sharedStrings')) { const x = p.xml(s.target); PtKids(x.documentElement, 'si').forEach((q, i) => { if (!used.has(i)) { const t = x.createElementNS(q.namespaceURI, 't'); q.replaceChildren(t); } }); touch(s.target); } for (const e of hide) { const id = PtRid(e, 'id'); e.remove(); p.unlink(p.main, id); } }
    if (on.outside) { PtDeep(wb, 'externalReferences')[0]?.remove(); for (const f of this.of(p, p.main, 'externalLink')) p.unlink(p.main, f.id); } for (const f of this.of(p, p.main, 'calcChain')) p.unlink(p.main, f.id); touch(p.main);
  },
  /** An ordinary file again: the small programs go, and with them the name that says there are some. */
  plain(p) {
    for (const f of this.of(p, p.main, 'vbaProject')) p.unlink(p.main, f.id); const x = p.xml('[Content_Types].xml'), e = PtKids(x.documentElement, 'Override').find(o => o.getAttribute('PartName') === `/${p.main}`), T = 'application/vnd.openxmlformats-officedocument.'; if (!e) return; const was = e.getAttribute('ContentType') || '';
    if (/macroEnabled/i.test(was)) { const tpl = /template/i.test(was), show = /slideshow/i.test(was); e.setAttribute('ContentType', p.kind === 'doc' ? `${T}wordprocessingml.${tpl ? 'template' : 'document'}.main+xml` : p.kind === 'sheet' ? `${T}spreadsheetml.${tpl ? 'template' : 'sheet'}.main+xml` : `${T}presentationml.${show ? 'slideshow' : tpl ? 'template' : 'presentation'}.main+xml`); p.keep('[Content_Types].xml'); }
  },
  start: k => k !== 'macros' && k !== 'rows',
  /** Look, take out, look again. */
  async clean(f, on) {
    const p = await this.open(f.file); await this.take(p, on); const bytes = await this.save(p), again = await this.report(await this.open(new Blob([bytes]))), left = Object.keys(on).filter(k => again[k]); return { bytes, left, name: on.macros ? f.file.name.replace(/\.(do[ct]|xl[st]|pp[st]|pot)m$/i, (_, e) => `.${e}x`) : f.file.name };
  }
};

/* =========================================================
   The tools
   ========================================================= */
{
  const L = OfficeLock, H = OfficeHidden, OFFICE = { takes: 'any', asis: true, kept: true, wants: 'Choose a Word, Excel or PowerPoint file.', accept: '.docx,.docm,.dotx,.dotm,.xlsx,.xlsm,.xltx,.xltm,.xlsb,.pptx,.pptm,.ppsx,.ppsm,.potx,.potm' }, ours = f => /^(doc|sheet|deck)$/.test(f.kind) && !f.kept, theirs = f => f.kept && !f.sealed && L.NEW.test(f.name);
  const word = { type: 'html', html: j => ToolKit.T['pdf-protect'].fields({ files: j.files, v: j.v }).find(f => f.type === 'html').html(j) }, pw = { typed: (j, el) => ToolKit.T['pdf-protect'].typed(j, el), act: (j, o) => ToolKit.T['pdf-protect'].act.call({ strong: ToolKit.T['pdf-protect'].strong }, j, o) };
  /** Every file as a Word, Excel or PowerPoint file, without the password it may have come with. */
  const ready = async (job, old = false) => {
    const keep = []; for (const f of job.files) { if (f.file) { keep.push(f); continue; } const own = f.id && State.files.find(x => x.id === f.id && ours(x)); if (!own && !L.NAME.test(f.name)) { toast(`${f.name} is not a Word, Excel or PowerPoint file`); continue; } if (!own && !L.NEW.test(f.name) && !await L.of(f.blob)) { toast(`${f.name} is from before 2007. Use “Change file kind” first, then lock the new file.`); continue; } const got = await L.plain(f); if (!got) continue; if (old && !got.was) { toast(`${f.name} has no password on it`); continue; } f.file = got.file; f.was = got.was; f.name = got.file.name; keep.push(f); }
    job.files = keep; if (keep.length) return true; await ToolKit.choose(); return false;
  };

  ToolKit.add({
    'doc-lock': {
      title: 'Lock Word and Excel files', sub: 'A password on Word, Excel and PowerPoint files, made the way Office makes it.', ...OFFICE, many: true, go: 'Lock', of: f => ours(f) || theirs(f), ...pw, slow: 'Opening the file',
      prepare: job => ready(job),
      fields: job => [...(job.files.some(f => f.was) ? [{ type: 'note', label: job.files.length > 1 ? 'Some of these had a password. The new one takes its place.' : 'This file had a password. The new one takes its place.' }] : []), word, { type: 'note', label: 'Nobody can open it without the password, not even us. There is no way to get it back, so keep it somewhere safe.' }],
      async run(files, v, { say }) {
        const pass = String(v.pw || ''), out = []; if (!pass) throw new Error('Type a password first.'); if (pass.length < 4) throw new Error('Use at least 4 letters or numbers. Eight or more is better.'); if (pass.length > 255) throw new Error('Office takes at most 255 letters in a password.');
        for (const [i, f] of files.entries()) { await say(files.length > 1 ? f.name : 'Locking it', (i + .3) / files.length); out.push(L.kept(f.name, await L.sure(new Uint8Array(await f.file.arrayBuffer()), pass), true)); }
        return { files: out, note: 'Checked: the password opens it. Word, Excel and PowerPoint ask for it when the file is opened. Send the password in a different way from the file.' };
      }
    },
    'doc-unlock': {
      title: 'Take a password off', sub: 'For Word, Excel and PowerPoint files, when you know the password.', ...OFFICE, accept: `${OFFICE.accept},.doc,.xls,.ppt`, many: true, of: f => Boolean(f.sealed && L.NAME.test(f.name)), slow: 'Opening the file',
      prepare: job => ready(job, true),
      async run(files) { return { files: await Promise.all(files.map(async f => L.kept(f.file.name, await f.file.arrayBuffer(), false))), note: files.length > 1 ? 'They open without a password now.' : 'It opens without a password now.' }; }
    },
    'doc-private': {
      title: 'Remove hidden details', sub: 'Names, comments, old words and hidden tabs in Word, Excel and PowerPoint files.', ...OFFICE, each: true, sample: 0, go: 'Remove what is chosen', autoGo: 'Look and remove', of: f => ours(f) || theirs(f), slow: 'Looking inside the file',
      autoFields: () => Object.entries(H.KINDS).map(([k, label]) => ({ id: k, type: 'switch', label, hint: H.DOES[k] || '', value: H.start(k) })),
      async prepare(job) { if (!await ready(job)) return false; const f = job.files[0]; f.got ||= await H.report(await H.open(f.file)); },
      fields(job) {
        const got = job.files[0].got, list = Object.entries(H.KINDS).filter(([k]) => got[k]); if (!list.length) return [{ type: 'note', label: 'Nothing hidden was found in this file.' }];
        return list.map(([k, label]) => { const r = got[k], say = r.say.slice(0, k === 'who' ? 9 : 4).join(' · '); return { id: k, type: 'switch', label, value: H.start(k), hint: `${/^(who|macros|photos)$/.test(k) ? '' : `${r.n}${say ? ': ' : ''}`}${say}${H.DOES[k] ? `${say || !/^(who|macros)$/.test(k) ? '. ' : ''}${H.DOES[k]}.` : ''}`.slice(0, 260) }; });
      },
      // Nothing to take out: the button offers another file, not work that does nothing.
      stuck: job => !job.inside && job.files.length === 1 && !Object.keys(H.KINDS).some(k => job.files[0].got?.[k]) && 'Choose another file',
      act(job, o) { if (o === 'other') return ToolKit.start('doc-private'); },
      async auto(f, v) { if (!f.file) { const got = await L.plain(f); if (!got) return { files: [], note: 'It is still locked.' }; f.file = got.file; f.name = got.file.name; } f.got = await H.report(await H.open(f.file)); return this.take(f, v); },
      async take(f, v) {
        const on = Object.fromEntries(Object.keys(H.KINDS).filter(k => f.got[k] && v[k]).map(k => [k, true])), names = l => PdfJobs.list(l.map(k => H.KINDS[k].toLowerCase())); if (!Object.keys(on).length) return { files: [], note: Object.keys(f.got).length ? 'Nothing was chosen.' : 'Nothing hidden was found.' };
        const r = await H.clean(f, on), m = /^(.*)(\.\w+)$/.exec(r.name); return { files: [L.kept(`${m[1]} clean${m[2]}`, r.bytes, false)], note: r.left.length ? `Taken out, but something is still there: ${names(r.left)}.` : `Taken out: ${names(Object.keys(on))}. The file was looked through again and none is left.` };
      },
      run([f], v) { return this.take(f, v); }
    }
  });
}
