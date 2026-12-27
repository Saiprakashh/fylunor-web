/* Fylunor — opening a Word file.
 *
 * Reads .docx into the vocabulary of js/dochtml.js, the one the editor, the PDF
 * writer and the Word writer share. What that vocabulary cannot hold is left
 * out and NAMED in the note shown afterwards: a person who is not told will
 * send the copy believing it is whole.
 *
 * The rules that matter:
 *   - words are never lost quietly. Endnotes become footnotes, text boxes
 *     become paragraphs, and a clause numbered 2.3 keeps "2.3" as text, because
 *     another clause may refer to it.
 *   - tracked changes come in as changes, still to be accepted or rejected.
 *     Everything that is not the editor reads them as accepted (DocTrack.final).
 *   - the original file is kept by the importer; this only makes a copy.
 */
const DocxRead = {
  HL: { yellow: '#fff3a3', green: '#c9f7e6', cyan: '#cfe6ff', magenta: '#ffd9e6', red: '#ffb3ab', blue: '#b9ccff',
        lightGray: '#e6e9e8', darkGray: '#b9c0be', darkYellow: '#ffe0bd', darkGreen: '#b5dcc3', darkCyan: '#b7dcdc' },
  SYMBOLS: { F0B7: '\u2022', F0A7: '\u25AA', F0FC: '\u2713', F0FB: '\u2717', F0FE: '\u2611', F0A8: '\u2610', F06F: '\u2610', F0E0: '\u2192', F0E8: '\u2192', F04A: '\u263A' },

  /* Prefixes are a convention, not a promise, so names are matched without them. */
  kids(el, name) { return el ? [...el.children].filter(c => c.localName === name) : []; },
  kid(el, name) { return el ? [...el.children].find(c => c.localName === name) || null : null; },
  a(el, name) {
    if (!el) return null;
    for (const at of el.attributes) if (at.localName === name) return at.value;
    return null;
  },
  val(el, name) { return this.a(this.kid(el, name), 'val'); },
  /** <w:b/> means on; <w:b w:val="0"/> means off; absent means not said. */
  flag(el, name) { const k = this.kid(el, name); return k ? !/^(0|false|off)$/.test(this.a(k, 'val') ?? '1') : undefined; },
  num(v) { const n = parseFloat(v); return Number.isFinite(n) ? n : null; },
  hex(v) { return /^[0-9a-f]{6}$/i.test(v || '') ? `#${v.toLowerCase()}` : ''; },

  async read(file) {
    const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    if (head[0] === 0xD0 && head[1] === 0xCF) throw new Error('That Word file is locked with a password. Use “Take a password off” in Tools first.');
    let entries;
    try { entries = await Unzip.read(file); } catch { throw new Error('That file could not be opened. It may be damaged, or not really a Word file.'); }
    const j = {
      parts: new Map(entries.map(e => [e.name.replace(/^\//, ''), e.bytes])), xml: new Map(),
      lost: new Set(), fields: [], styles: new Map(), nums: new Map(), abs: new Map(), count: new Map(), notes: 0, ends: false, open: new Set(), seen: new Set(), cm: new Map(), cuts: new Map(), sect: new Map(), pics: new Map(), changed: false, toc: false, bk: new Map()
    };
    j.old = OldHindi.fresh(j.parts);
    const top = this.rels(j, '_rels/.rels').find(r => /\/officeDocument$/.test(r.type));
    j.main = top?.path || 'word/document.xml';
    const doc = this.part(j, j.main), body = doc && this.kid(doc.documentElement, 'body');
    if (!body) throw new Error('That file could not be opened. It may be damaged, or not really a Word file.');

    j.rel = new Map(this.rels(j, this.relsOf(j.main)).map(r => [r.id, r]));
    const by = type => [...j.rel.values()].find(r => new RegExp(`/${type}$`).test(r.type))?.path;
    this.readTheme(j, by('theme')); this.readStyles(j, by('styles')); this.readNumbering(j, by('numbering'));
    j.foot = this.part(j, by('footnotes')); j.end = this.part(j, by('endnotes'));
    this.readComments(j, by('comments'), by('commentsExtended'));

    for (const r of j.rel.values()) if (/\/customXml$/.test(r.type) && !j.src) j.src = DocCite.fromWord(this.part(j, r.path)?.documentElement);
    const cover = await DocCover.fromWord(j, body).catch(() => null);
    j.sects = this.sections(j, body); j.wanted = this.pointed(body);
    const page = await this.readPage(j, body); if (cover) page.cover = cover;
    await this.loadPictures(j, j.rel);
    await this.cutPictures(j, body);
    const { two, turn } = this.readSections(j, body);
    const base = this.style(j, j.defaultStyle).r;
    page.font = DocHtml.fontKey(base.font) || 'sans';
    if (this.flag(this.part(j, by('settings'))?.documentElement, 'trackRevisions')) page.track = true;
    j.font = page.font;
    j.type = this.types(j, page.font);
    const type = DocHtml.typeDiff(j.type); if (type) page.type = type;

    const blocks = [...(turn ? [{ html: '<hr class="turn">' }] : []), ...(two ? [{ html: `<hr class="${DocHtml.COLS[two]}">` }] : []), ...this.blocks(j, body, { wide: j.wide })];
    if (j.ends && !j.feet) { page.notesAt = 'end'; j.ends = false; }
    // The empty line Word needs after two columns, to level them.
    if (blocks.length > 2 && blocks[blocks.length - 1].inner === '<br>' && blocks[blocks.length - 2].html === '<hr class="one">') blocks.splice(-2);
    let html = this.settle(this.html(blocks));
    if (j.src && /data-k="s"|class="toc refs"/.test(html)) { html = DocCite.arrive(html, j.src); page.cite = j.src.st; }
    return { kind: 'doc', content: DocHtml.clean(html) || '<p><br></p>', page, note: this.note(j) };
  },

  note(j) {
    const lost = [...j.lost];
    const list = lost.length > 1 ? `${lost.slice(0, -1).join(', ')} and ${lost[lost.length - 1]}` : lost[0];
    return 'Opened as a copy you can edit.' +
      (lost.length ? ` Not brought across: ${list}.` : '') +
      (j.old ? OldHindi.TOLD : '') +
      (j.ends ? ' Endnotes became footnotes.' : '') +
      (j.changed ? ' Its tracked changes came too: accept or reject them under More, Track changes.' : '') +
      ' A complicated layout can look a little different from Word.';
  },

  /* ================= the package ================= */
  part(j, path) {
    if (!path || !j.parts.has(path)) return null;
    if (!j.xml.has(path)) {
      const d = new DOMParser().parseFromString(new TextDecoder().decode(j.parts.get(path)), 'application/xml');
      j.xml.set(path, d.getElementsByTagName('parsererror').length ? null : d);
    }
    return j.xml.get(path);
  },
  relsOf(path) { return path.replace(/([^/]+)$/, '_rels/$1.rels'); },
  rels(j, path) {
    const d = this.part(j, path);
    if (!d) return [];
    const dir = path.replace(/_rels\/[^/]+$/, '');
    return [...d.documentElement.children].map(r => {
      const target = r.getAttribute('Target') || '', out = r.getAttribute('TargetMode') === 'External';
      const bits = [];
      if (!out) for (const b of (target[0] === '/' ? target.slice(1) : dir + target).split('/')) { if (b === '..') bits.pop(); else if (b && b !== '.') bits.push(b); }
      return { id: r.getAttribute('Id'), type: r.getAttribute('Type') || '', url: out ? target : '', path: bits.join('/') };
    });
  },

  async loadPictures(j, rels) {
    for (const r of rels.values()) {
      if (!/\/image$/.test(r.type) || !j.parts.has(r.path) || j.pics.has(r.path)) continue;
      const ext = r.path.split('.').pop().toLowerCase();
      const type = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', svg: 'image/svg+xml' }[ext];
      let url = '';
      if (type) try { url = await DocHtml.picture(new Blob([j.parts.get(r.path)], { type })); } catch { /* named as lost where it is used */ }
      j.pics.set(r.path, url);
    }
  },

  /** Pictures Word shows cut or turned are stored whole, so that is done here. */
  async cutPictures(j, body) {
    for (const blip of [...body.getElementsByTagName('*')].filter(e => e.localName === 'blip')) {
      const url = j.pics.get(j.rel.get(this.a(blip, 'embed'))?.path);
      const pic = blip.parentElement?.parentElement, r = this.kid(blip.parentElement, 'srcRect');
      const side = k => Math.max(0, Math.min(.95, (this.num(this.a(r, k)) || 0) / 100000));
      const l = side('l'), t = side('t'), w = 1 - l - side('r'), h = 1 - t - side('b');
      const deg = (this.num(this.a(this.kid(this.kid(pic, 'spPr'), 'xfrm'), 'rot')) || 0) / 60000, turn = Math.round(deg / 90);
      const turned = turn % 4 !== 0 && Math.abs(deg - turn * 90) < 1, trimmed = w > .02 && h > .02 && (w < .995 || h < .995);
      if (!url || !(turned || trimmed)) continue;
      try {
        let out = url;
        if (trimmed) out = await DocHtml.cut(out, { x: l, y: t, w, h });
        if (turned) out = await DocHtml.cut(out, { turn });
        j.cuts.set(blip, { url: out, side: turned && turn % 2 !== 0 });
      } catch { /* shown whole */ }
    }
  },

  /* A section's own settings sit at its end, and how it begins is said by the
     section itself, so what goes between two is read from the second one. */
  sections(j, body) { return [...body.getElementsByTagName('*')].filter(e => e.localName === 'sectPr' && (e.parentElement === body || e.parentElement.localName === 'pPr')); },
  lies(s) { const z = this.kid(s, 'pgSz'); return (this.num(this.a(z, 'w')) || 11906) > (this.num(this.a(z, 'h')) || 16838); },
  /** The section most of the document is in, which says what its page is. Later ones win a tie of the same kind, for their header. */
  mainSection(j, body) {
    const much = new Map(j.sects.map(s => [s, 0])); let i = 0;
    for (const el of body.children) { const s = j.sects[i]; if (s) much.set(s, much.get(s) + 1); if (s && el.contains(s)) i++; }
    const sum = side => j.sects.filter(s => this.lies(s) === side).reduce((a, s) => a + much.get(s), 0), first = this.lies(j.sects[0]);
    return j.sects.filter(s => this.lies(s) === (sum(!first) > sum(first) ? !first : first)).pop();
  },
  readSections(j, body) {
    const list = j.sects, own = s => +(this.a(this.kid(s, 'cols'), 'num') || 1), cols = s => Math.max(1, Math.min(3, own(s)));
    if (list.some(s => own(s) > 3)) j.lost.add('a fourth column');
    list.forEach((s, i) => {
      const next = list[i + 1], out = [];
      if (!next) return;
      const turn = this.lies(next) !== j.land;
      if (this.lies(next) !== this.lies(s)) out.push({ html: `<hr class="${turn ? 'turn' : 'back'}">` });
      else if (this.val(next, 'type') !== 'continuous') out.push({ html: '<hr class="pb">' });
      if (cols(next) !== cols(s)) out.push({ html: `<hr class="${DocHtml.COLS[cols(next)]}">` });
      j.sect.set(s, { out, two: cols(next) > 1 && cols(next), turn });
    });
    j.two = list.length > 0 && cols(list[0]) > 1 && cols(list[0]); j.turn = list.length > 0 && this.lies(list[0]) !== j.land;
    return j;
  },
  /** How wide the text is here, in points. */
  room(j, ctx) { return ctx.cell || !(j.two || j.turn) ? ctx.wide : j.two ? DocHtml.colWidth(j.turn ? j.across : j.wide, j.two) : j.across; },

  /** Every bookmark some field points at. */
  pointed(body) {
    const all = [...body.getElementsByTagName('*')], codes = all.filter(e => e.localName === 'instrText').map(e => e.textContent).join('') + all.filter(e => e.localName === 'fldSimple').map(e => ` ${this.a(e, 'instr')} `).join('');
    return new Set([...codes.matchAll(/\b(?:PAGE)?REF\s+(\w+)/g)].map(m => m[1]));
  },
  /** Mentions that point at nothing we could bring, or that said something else, stay as plain words. */
  settle(html) {
    if (!/class="xr"|data-id=/.test(html)) return html;
    const d = document.implementation.createHTMLDocument(''); d.body.innerHTML = html;
    const same = t => t.replace(/[\s\u00A0]+/g, ' ').trim(), at = new Map(), used = new Set();
    for (const n of d.body.querySelectorAll('[data-alias]')) { for (const k of n.getAttribute('data-alias').split(' ')) at.set(k, n); n.removeAttribute('data-alias'); }
    for (const n of d.body.querySelectorAll('.xr[data-k="r"]')) {
      const t = at.get(n.getAttribute('data-to')), l = t?.getAttribute('data-l');
      const ok = t && (n.getAttribute('data-as') === 'page' ? /^\d+$/.test(same(n.textContent)) : l ? same(n.textContent).replace(/\s*\d+$/, '') === l && /\d$/.test(same(n.textContent)) : same(n.textContent) === same(DocHtml.headText(t)));
      if (!ok) { n.replaceWith(...n.childNodes); continue; }
      n.setAttribute('data-to', t.getAttribute('data-id')); used.add(t);
    }
    for (const n of d.body.querySelectorAll('[data-id]')) if (!used.has(n)) n.removeAttribute('data-id');
    return d.body.innerHTML;
  },

  readComments(j, path, more) {
    const d = this.part(j, path)?.documentElement;
    if (!d) return;
    const parent = new Map(this.kids(this.part(j, more)?.documentElement, 'commentEx').map(e => [this.a(e, 'paraId'), this.a(e, 'paraIdParent')]));
    const byPara = new Map();
    for (const c of this.kids(d, 'comment')) {
      const ps = [...c.getElementsByTagName('*')].filter(e => e.localName === 'p');
      const note = ps.map(p => this.words(p)).join('\n').trim(), by = this.a(c, 'author') || '';
      const last = this.a(ps[ps.length - 1], 'paraId'), over = byPara.get(parent.get(last));
      if (over) { over.note += `\n${by || 'Reply'}: ${note}`; byPara.set(last, over); continue; }      // a reply
      const rec = { note: note || '\u2026', by: by === 'Author' ? '' : by, at: (this.a(c, 'date') || '').slice(0, 20) };
      j.cm.set(this.a(c, 'id'), rec);
      if (last) byPara.set(last, rec);
    }
  },

  /** The words of a paragraph, nothing else. */
  words(p) {
    return [...p.getElementsByTagName('*')].map(e => e.localName === 't' ? e.textContent : e.localName === 'tab' && e.parentElement.localName === 'r' ? ' ' : e.localName === 'br' ? '\n' : '').join('').trim();
  },

  readTheme(j, path) {
    const d = this.part(j, path);
    j.theme = {};
    if (!d) return;
    const all = this.kid(this.kid(d.documentElement, 'themeElements'), 'clrScheme');
    j.theme.colours = Object.fromEntries([...(all?.children || [])].map(c => [c.localName, this.hex(this.a(c.children[0], 'lastClr') || this.a(c.children[0], 'val'))]));
    for (const k of ['minorFont', 'majorFont']) {
      const f = [...d.getElementsByTagName('*')].find(e => e.localName === k);
      j.theme[k.slice(0, 5)] = this.a(this.kid(f, 'latin'), 'typeface') || '';
    }
  },

  /** A colour in a drawing: its own, or one of the theme's made lighter or darker. */
  shade(j, el) {
    if (!el) return '';
    const as = { tx1: 'dk1', bg1: 'lt1', tx2: 'dk2', bg2: 'lt2' }, v = this.a(el, 'val') || '';
    const NAMED = { black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00', gray: '#808080', grey: '#808080', orange: '#ffa500', purple: '#800080' };
    const hex = el.localName === 'schemeClr' ? j.theme?.colours?.[as[v] || v] || '' : el.localName === 'prstClr' ? NAMED[v] || '#808080' : this.hex(this.a(el, 'lastClr') || v);
    if (!hex) return '';
    let rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
    const by = n => { const x = this.num(this.val(el, n)); return x === null ? null : x / 100000; }, mod = by('lumMod'), off = by('lumOff'), dark = by('shade'), light = by('tint');
    if (mod !== null) rgb = rgb.map(c => c * mod);
    if (off !== null) rgb = rgb.map(c => c + 255 * off);
    if (dark !== null) rgb = rgb.map(c => c * dark);
    if (light !== null) rgb = rgb.map(c => c * light + 255 * (1 - light));
    return `#${rgb.map(c => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('')}`;
  },

  /* ================= styles ================= */
  readStyles(j, path) {
    const d = this.part(j, path)?.documentElement;
    const def = this.kid(d, 'docDefaults');
    j.def = { r: this.rpr(j, this.kid(this.kid(def, 'rPrDefault'), 'rPr')), p: this.ppr(this.kid(this.kid(def, 'pPrDefault'), 'pPr')) };
    for (const s of this.kids(d, 'style')) {
      const id = this.a(s, 'styleId');
      const rec = { id, type: this.a(s, 'type'), name: (this.val(s, 'name') || '').toLowerCase(), based: this.val(s, 'basedOn'),
        r: this.rpr(j, this.kid(s, 'rPr')), p: this.ppr(this.kid(s, 'pPr')), cond: {} };
      for (const c of this.kids(s, 'tblStylePr')) {
        rec.cond[this.a(c, 'type')] = { r: this.rpr(j, this.kid(c, 'rPr')), fill: this.hex(this.a(this.kid(this.kid(c, 'tcPr'), 'shd'), 'fill')) };
      }
      j.styles.set(id, rec);
      if (rec.type === 'paragraph' && /^(1|true|on)$/.test(this.a(s, 'default') || '')) j.defaultStyle = id;
    }
  },

  /** A style with everything it inherits, plus the names on the way up. */
  style(j, id) {
    const chain = [];
    for (let s = j.styles.get(id); s && chain.length < 12 && !chain.includes(s); s = j.styles.get(s.based)) chain.unshift(s);
    const out = { r: { ...j.def.r }, p: { ...j.def.p }, own: {}, names: chain.map(s => s.name).reverse(), cond: {} };
    for (const s of chain) { Object.assign(out.r, s.r); Object.assign(out.own, s.r); Object.assign(out.p, s.p); Object.assign(out.cond, s.cond); }
    return out;
  },

  rpr(j, el) {
    const o = {};
    if (!el) return o;
    for (const [k, n] of [['b', 'b'], ['i', 'i'], ['s', 'strike'], ['s', 'dstrike'], ['caps', 'caps'], ['hide', 'vanish']]) { const v = this.flag(el, n); if (v !== undefined) o[k] = v; }
    const u = this.kid(el, 'u'); if (u) o.u = !/^(none|0)$/.test(this.a(u, 'val') || 'single');
    const c = this.val(el, 'color'); if (c) o.color = this.hex(c);
    const z = this.num(this.val(el, 'sz')); if (z) o.size = z / 2;
    const h = this.val(el, 'highlight'), sh = this.kid(el, 'shd');
    if (h) o.mark = this.HL[h] || ''; else if (sh) o.mark = this.hex(this.a(sh, 'fill'));
    const v = this.val(el, 'vertAlign'); if (v) o.va = v;
    const f = this.kid(el, 'rFonts');
    if (f) {
      const t = this.a(f, 'asciiTheme') || this.a(f, 'hAnsiTheme');
      const name = t ? j.theme[t.slice(0, 5)] : this.a(f, 'ascii') || this.a(f, 'hAnsi');
      if (name) o.font = name;
    }
    return o;
  },

  ppr(el) {
    const o = {};
    if (!el) return o;
    const jc = this.val(el, 'jc'); if (jc) o.align = { both: 'justify', distribute: 'justify', center: 'center', right: 'right', end: 'right' }[jc] || 'left';
    const s = this.kid(el, 'spacing');
    if (s) {
      const b = this.num(this.a(s, 'before')), a = this.num(this.a(s, 'after')), l = this.num(this.a(s, 'line')), rule = this.a(s, 'lineRule');
      if (b !== null) o.before = b / 20; if (a !== null) o.after = a / 20;
      if (l !== null && (!rule || rule === 'auto')) o.line = l / 220;
      if (/^(1|true|on)$/.test(this.a(s, 'beforeAutospacing') || '')) o.before = 14;
      if (/^(1|true|on)$/.test(this.a(s, 'afterAutospacing') || '')) o.after = 14;
    }
    const tb = this.kid(el, 'tabs'); if (tb) o.tabs = this.kids(tb, 'tab').map(t => ({ pos: (this.num(this.a(t, 'pos')) || 0) / 20, val: this.a(t, 'val') || 'left', leader: this.a(t, 'leader') || '' })).filter(t => !/^(clear|bar|num)$/.test(t.val)).sort((a, b) => a.pos - b.pos);
    const ind = this.kid(el, 'ind'), left = this.num(this.a(ind, 'left') ?? this.a(ind, 'start')); if (left !== null) o.left = left / 20;
    const n = this.kid(el, 'numPr'); if (n) { const id = this.val(n, 'numId'), lv = this.val(n, 'ilvl'); if (id !== null) o.numId = id; if (lv !== null) o.lvl = +lv; }
    const ol = this.val(el, 'outlineLvl'); if (ol !== null) o.outline = +ol;
    const cs = this.flag(el, 'contextualSpacing'); if (cs !== undefined) o.tight = cs;
    const pb = this.flag(el, 'pageBreakBefore'); if (pb !== undefined) o.newPage = pb;
    return o;
  },

  /* ================= numbering ================= */
  readNumbering(j, path) {
    const d = this.part(j, path)?.documentElement;
    if (!d) return;
    const level = l => ({ fmt: this.val(l, 'numFmt') || 'decimal', text: this.val(l, 'lvlText') ?? '', start: +(this.val(l, 'start') ?? 1), left: this.ppr(this.kid(l, 'pPr')).left });
    for (const x of this.kids(d, 'abstractNum')) j.abs.set(this.a(x, 'abstractNumId'), new Map(this.kids(x, 'lvl').map(l => [+this.a(l, 'ilvl'), level(l)])));
    for (const n of this.kids(d, 'num')) {
      const abs = this.val(n, 'abstractNumId'), lv = new Map(j.abs.get(abs) || []);
      let own = false;
      for (const o of this.kids(n, 'lvlOverride')) {
        const i = +this.a(o, 'ilvl'), l = this.kid(o, 'lvl'), st = this.val(o, 'startOverride');
        if (l) lv.set(i, level(l));
        if (st !== null) { lv.set(i, { ...(lv.get(i) || { fmt: 'decimal', text: `%${i + 1}.` }), start: +st }); own = true; }
      }
      j.nums.set(this.a(n, 'numId'), { lv, key: own ? `n${this.a(n, 'numId')}` : `a${abs}` });
    }
  },

  /** The next number in a list, and what Word would print for it. */
  next(j, numId, lvl) {
    const n = j.nums.get(numId), l = n?.lv.get(lvl);
    if (!l) return null;
    const c = j.count.get(n.key) || j.count.set(n.key, []).get(n.key);
    for (let i = 0; i < lvl; i++) c[i] ??= n.lv.get(i)?.start ?? 1;
    c[lvl] = c[lvl] === undefined ? l.start : c[lvl] + 1; c.length = lvl + 1;
    const bullet = l.fmt === 'bullet' || l.fmt === 'none';
    const label = l.text.replace(/%(\d)/g, (m, k) => this.count(c[k - 1] ?? 1, n.lv.get(k - 1)?.fmt));
    /* The five we can number ourselves. Anything else is kept as words. */
    const as = Object.keys(DocHtml.NUMBERS).find(k => DocHtml.NUMBERS[k][2] === l.fmt);
    const plain = new RegExp(`^%${lvl + 1}[.)]?$`).test(l.text) && Boolean(as);
    return { bullet, left: l.left, label: l.fmt === 'none' ? '' : label, plain, as, n: c[lvl], key: n.key };
  },

  count(n, fmt) {
    const letters = v => { let s = ''; for (; v > 0; v = Math.floor((v - 1) / 26)) s = String.fromCharCode(97 + (v - 1) % 26) + s; return s; };
    const roman = v => [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']]
      .reduce((s, [k, r]) => { while (v >= k) { s += r; v -= k; } return s; }, '');
    switch (fmt) {
      case 'lowerLetter': return letters(n); case 'upperLetter': return letters(n).toUpperCase();
      case 'lowerRoman': return roman(n); case 'upperRoman': return roman(n).toUpperCase();
      case 'decimalZero': return String(n).padStart(2, '0'); default: return String(n);
    }
  },

  /* ================= the page ================= */
  async readPage(j, body) {
    const s = this.mainSection(j, body); j.land = Boolean(s) && this.lies(s);
    const sz = this.kid(s, 'pgSz'), mar = this.kid(s, 'pgMar');
    const w = (this.num(this.a(sz, 'w')) || 11906) / 20, h = (this.num(this.a(sz, 'h')) || 16838) / 20;
    const l = this.num(this.a(mar, 'left')) ?? 1440, r = this.num(this.a(mar, 'right')) ?? 1440;
    const near = (list, d) => list.reduce((a, b) => d(b) < d(a) ? b : a);
    const all4 = ['top', 'right', 'bottom', 'left'].map(k => (this.num(this.a(mar, k)) ?? 1440) / 20);
    const same = Object.keys(DocHtml.MARGINS).find(k => all4.every(v => Math.abs(Math.abs(v) - DocHtml.MARGINS[k]) < 3));
    const page = {
      size: near(Object.keys(PAPER_SIZES), k => Math.abs(PAPER_SIZES[k].w - Math.min(w, h)) + Math.abs(PAPER_SIZES[k].h - Math.max(w, h))),
      orient: w > h ? 'landscape' : 'portrait',
      margin: same || 'custom',
      sides: same ? null : Object.fromEntries(['t', 'r', 'b', 'l'].map((k, i) => [k, Math.round(Math.abs(all4[i]) / DocHtml.CM * 10) / 10])),
      border: this.pageBorder(s),
      header: '', footer: '', numbers: false, watermark: '', letterhead: null
    };
    const every = this.num(this.a(this.kid(s, 'lnNumType'), 'countBy')), from = this.num(this.a(this.kid(j.sects[0], 'pgNumType'), 'start'));
    if (every) page.lines = every >= 3 ? 5 : 1;
    if (Number.isFinite(from) && from !== null && from >= 0) page.numFrom = from;
    j.wide = Math.max(100, w - (l + r) / 20);
    const other = j.sects.find(x => this.lies(x) !== j.land), m2 = this.kid(other, 'pgMar'), side = k => (this.num(this.a(m2, k)) ?? 1440) / 20;
    j.across = other ? Math.max(100, (this.num(this.a(this.kid(other, 'pgSz'), 'w')) || 11906) / 20 - side('left') - side('right')) : j.wide;

    /* A section that names no header uses the one before it. The first page of
       all is the only "first page" there is here. */
    const sets = [...j.rel.values()].find(r => /\/settings$/.test(r.type))?.path, lefts = this.flag(this.part(j, sets)?.documentElement, 'evenAndOddHeaders'), edge = { default: { header: '', footer: '' }, first: { header: '', footer: '' }, even: { header: '', footer: '' } };
    const refs = new Map(), of = x => [...x.children].filter(c => /^(header|footer)Reference$/.test(c.localName)), top = j.sects[0];
    for (const x of j.sects.slice(0, j.sects.indexOf(s) + 1)) for (const r of of(x)) { const t = this.a(r, 'type') || 'default'; if (t === 'default' || (t === 'even' && lefts)) refs.set(r.localName + t, r); }
    const title = top && this.flag(top, 'titlePg'), isNo = e => (e.localName === 'instrText' && /^\s*PAGE\b/.test(e.textContent)) || (e.localName === 'fldSimple' && /^\s*PAGE\b/.test(this.a(e, 'instr') || ''));
    let said = false, onFirst = false, ownHead = false;
    for (const ref of [...refs.values(), ...(title ? of(top).filter(r => this.a(r, 'type') === 'first') : [])]) {
      const type = this.a(ref, 'type') || 'default', isHead = ref.localName[0] === 'h';
      const path = j.rel.get(this.a(ref, 'id'))?.path, d = this.part(j, path);
      if (!d) continue;
      const all = [...d.documentElement.getElementsByTagName('*')];
      const no = all.find(isNo);
      if (no) {
        page.numbers = true;
        if (type === 'first') onFirst = true; else if (type === 'even') {
          let q = no; while (q && q.localName !== 'p') q = q.parentElement;
          const run = [...q.getElementsByTagName('*')], tab = run.findIndex(e => e.localName === 'tab' && e.parentElement.localName === 'r');
          if (!isHead && page.numAt === 'right' && ((tab > run.indexOf(no)) || (tab < 0 && !/<w:jc [^>]*"(right|end|center)"/.test(q.innerHTML)))) page.numAt = 'outer';
        } else {
          let q = no; while (q && q.localName !== 'p') q = q.parentElement;
          const words = this.words(q), inside = q.innerHTML;
          said = true; page.numAt = isHead ? 'top' : /<w:jc [^>]*"center"/.test(inside) ? 'center' : 'right';
          page.numAs = /(NUM|SECTION)PAGES/.test(inside) ? 'of' : /page|\bpg\b/i.test(words) ? 'page' : /[-\u2013\u2014]\s*\d*\s*[-\u2013\u2014]/.test(words) ? 'dash' : 'n';
        }
      }
      const art = all.find(e => e.localName === 'textpath');
      const drawn = all.map(e => e.localName === 'docPr' && /^Page border: (\w+) (#[0-9a-f]{6})$/i.exec(this.a(e, 'descr') || '')).find(Boolean);
      if (drawn) page.border = DocFrame.of({ kind: drawn[1], colour: drawn[2] });
      const mine = all.map(e => e.localName === 'docPr' && /^Watermark: (.+)/.exec(this.a(e, 'descr') || '')?.[1]).find(Boolean);
      if (isHead && (art || mine)) page.watermark ||= (mine || this.a(art, 'string') || '').trim().slice(0, 40);

      const lines = all.filter(e => e.localName === 'p').map(p => this.plain(p)).filter(Boolean);
      const rels = new Map(this.rels(j, this.relsOf(path)).map(x => [x.id, x]));
      const blip = isHead && all.find(e => e.localName === 'blip' && !/^(Watermark|Page border):|^Header logo$/.test(this.descr(e))), badge = isHead && all.find(e => e.localName === 'blip' && (this.descr(e) === 'Header logo' || (type === 'default' && lines.length < 2 && e === blip)));
      if (badge && !page.headLogo) { await this.loadPictures(j, rels); const src = j.pics.get(rels.get(this.a(badge, 'embed'))?.path); if (src) page.headLogo = await DocHtml.picture(src, 420).catch(() => ''); }
      if (isHead && type !== 'even' && (type === 'first' || blip) && ((blip && blip !== badge) || lines.length > 1)) {
        if (type === 'first') ownHead = true;
        await this.loadPictures(j, rels);
        page.letterhead = {
          name: (lines[0] || '').slice(0, 90), address: lines.slice(1, 5).join('\n').slice(0, 300), phone: '', email: '', website: '', taxId: '',
          logo: blip ? j.pics.get(rels.get(this.a(blip, 'embed'))?.path) || null : null, colour: '#0b6157',
          align: all.some(e => e.localName === 'jc' && this.a(e, 'val') === 'center') ? 'center' : 'left'
        };
        if (page.letterhead.logo) page.letterhead.logo = await DocHtml.picture(page.letterhead.logo, 420);
      } else if (lines.length) edge[type][isHead ? 'header' : 'footer'] = lines.join('  \u00B7  ').slice(0, isHead ? 90 : 70);
      if (badge) edge[type].logo = true;
    }
    page.header = edge.default.header; page.footer = edge.default.footer;
    const alike = (a, b) => (ownHead || a.header === b.header) && a.footer === b.footer, F = edge.first;
    if (title && !alike(F, edge.default)) { if (F.header || F.footer || F.logo || ownHead) { page.firstAs = 'own'; page.first = { header: F.header, footer: F.footer }; } else page.firstAs = 'none'; }
    if (lefts && (edge.even.header !== page.header || edge.even.footer !== page.footer)) { page.evenAs = 'own'; page.even = { header: edge.even.header, footer: edge.even.footer }; }
    if (title && said && !onFirst && page.firstAs !== 'none') page.numFirst = false;
    return page;
  },

  /** Word's own border round the page, as the nearest of ours. */
  pageBorder(s) {
    const t = this.kid(this.kid(s, 'pgBorders'), 'top'), v = this.a(t, 'val');
    if (!v || /^(nil|none)$/.test(v)) return null;
    const kind = /double/i.test(v) ? 'double' : /thick/i.test(v) || this.num(this.a(t, 'sz')) >= 18 ? 'bold' : 'line';
    return DocFrame.of({ kind, colour: this.hex(this.a(t, 'color')) || '#222222' });
  },

  descr(blip) { let e = blip; while (e && !/^(inline|anchor)$/.test(e.localName)) e = e.parentElement; return this.a(this.kid(e, 'docPr'), 'descr') || ''; },

  /** A header line without its page number, or the "Page of" around it. */
  plain(p) {
    let out = '', depth = 0, field = false;
    for (const e of p.getElementsByTagName('*')) {
      if (e.localName === 'fldChar') { const t = this.a(e, 'fldCharType'); if (t === 'begin') { depth++; field = true; } else if (t === 'end') depth--; }
      else if (!depth && e.localName === 't' && e.parentElement.parentElement.localName !== 'fldSimple') out += e.textContent;
      else if (!depth && (e.localName === 'tab' && e.parentElement.localName === 'r')) out += '  ';
    }
    out = out.replace(/\s{3,}/g, '  ').trim();
    // On a left-hand page the number comes first: "Page 2 of 5   Our name".
    if (field) out = out.replace(/^[\s\u2013-]*(?:(?:page|pg\.?)\s+of|page|pg\.?|\/|of)?[\u2013-]*\s{2,}(?=\S)/i, '');
    if (field) out = out.replace(/\s*(\b(page|pg\.?)\b\s*(of|\/)?|\s\/)\s*$/i, '').replace(/(\s*[\u00B7|\u2013\u2014-])+\s*$/, '');
    return /^(page|of|\/|\||-|\u2013|\s)*$/i.test(out) ? '' : out;
  },

  /* ================= blocks ================= */
  blocks(j, host, ctx) {
    const out = [];
    for (const el of host.children) {
      switch (el.localName) {
        case 'p': out.push(...this.para(j, el, ctx)); break;
        case 'tbl': out.push(this.table(j, el, ctx)); break;
        case 'sdt': {
          const gallery = [...el.getElementsByTagName('*')].find(e => e.localName === 'docPartGallery');
          if (/table of contents/i.test(this.a(gallery, 'val') || '')) {
            // Its own title, "Contents", is text and is kept.
            const c = this.kid(el, 'sdtContent'), first = this.kid(c, 'p'), name = this.style(j, this.val(this.kid(first, 'pPr'), 'pStyle')).names[0] || '';
            if (/^toc heading$/.test(name)) out.push(...this.para(j, first, ctx));
            this.contents(j, out);
          } else { const c = this.kid(el, 'sdtContent'); if (c) out.push(...this.blocks(j, c, ctx)); }
          break;
        }
        case 'ins': case 'moveTo': case 'del': case 'moveFrom': this.tracked(j, el, () => out.push(...this.blocks(j, el, ctx))); break;
        case 'smartTag': case 'customXml': out.push(...this.blocks(j, el, ctx)); break;
        case 'altChunk': j.lost.add('an embedded file'); break;
        case 'commentRangeStart': case 'commentRangeEnd': this.range(j, el); break;
        case 'bookmarkStart': { const n = this.a(el, 'name'); if (!j.wanted.has(n)) j.nextBk ||= DocSpot.fromWord(n); break; }
      }
    }
    return out;
  },

  /** What is inside a tracked change, remembering whose it was. */
  tracked(j, el, go) {
    j.changed = true;
    const k = /^(del|moveFrom)$/.test(el.localName) ? 'td' : 'ti', was = j.tc;
    j.tc = [...(was || []).filter(x => x.k !== k), { k, ...this.whose(el) }];
    try { go(); } finally { j.tc = was; }
  },
  whose(el) { return { by: (this.a(el, 'author') || 'Someone').slice(0, 80), at: (this.a(el, 'date') || '').slice(0, 20) }; },
  /** The end of a paragraph, or a whole row, as added or deleted. */
  endMark(j, pr) {
    const out = {};
    for (const [n, k] of [['ins', 'data-pi'], ['moveTo', 'data-pi'], ['del', 'data-pd'], ['moveFrom', 'data-pd']]) { const e = this.kid(pr, n); if (e) { const { by, at } = this.whose(e); out[k] = `${at}|${by}`; j.changed = true; } }
    return out;
  },

  /** Where a comment begins and ends. */
  range(j, el) {
    const id = this.a(el, 'id');
    if (!j.cm.has(id)) return;
    if (el.localName === 'commentRangeEnd') { j.open.delete(id); return; }
    j.open.add(id); j.seen.add(id);
  },

  contents(j, out, what = 'toc') {
    if (what.startsWith('figs:')) { const l = what.slice(5).replace(/_/g, ' ').trim(); if (DocRefs.LABEL.test(l)) out.push({ html: `<ol class="toc figs" data-l="${esc(l)}"><li>\u00A0</li></ol>` }); return; }
    if (what === 'refs') { if (!j.listed) { j.listed = true; out.push({ html: '<ol class="toc refs"></ol>' }); } return; }
    if (!j.toc) { j.toc = true; out.push({ html: '<ol class="toc"><li>\u00A0</li></ol>' }); }
  },
  /** A field whose lines we make again ourselves: the contents, or a list of sources we know. */
  made(j, code) { const c = /^\s*TOC\b.*\\c\s+"?([^"\\]+)"?/.exec(code); return c ? `figs:${c[1].trim()}` : /^\s*TOC\b/.test(code) ? 'toc' : j.src && /^\s*BIBLIOGRAPHY\b/i.test(code) ? 'refs' : ''; },

  para(j, el, ctx) {
    const pr = this.kid(el, 'pPr'), sid = this.val(pr, 'pStyle') || j.defaultStyle, st = this.style(j, sid);
    const own = this.ppr(pr), p = { ...st.p, ...own }, name = st.names[0] || '';
    // A tall first letter is a paragraph of its own in Word. It goes back to the words it starts.
    if (/^(drop|margin)$/.test(this.a(this.kid(pr, 'framePr'), 'dropCap') || '')) {
      const t = this.words(el).trim();
      if (t && [...t].length <= 5) { j.drop = { t: (j.drop?.t || '') + t, before: own.before, ink: j.drop?.ink || this.hex(this.val(this.kid(this.kid(el, 'r'), 'rPr'), 'color')) }; return []; }
    }
    const heading = st.names.map(n => /^heading ([1-9])$/.exec(n)?.[1]).find(Boolean) || (p.outline >= 0 && p.outline < 9 ? p.outline + 1 : 0);
    const kind = name === 'toc heading' ? 'p'
      : st.names.includes('title') ? 'title' : st.names.includes('subtitle') ? 'subtitle' : st.names.includes('caption') ? 'caption'
        : heading ? `h${Math.min(3, heading)}`
          : st.names.some(n => /^(intense )?quote$/.test(n)) ? 'blockquote'
            : st.names.some(n => /^(html preformatted|source code|code|macro text)$/.test(n)) ? 'pre' : 'p';

    const was = j.fields.some(f => f.toc);
    const got = { segs: [[]], before: [], after: [], toc: false, names: [], tabs: (p.tabs || []).length && !/^toc|^table of figures/.test(name) ? p.tabs : null, tabAt: 0, left: p.left || 0, room: this.room(j, ctx), bk: j.nextBk || '' }; j.nextBk = '';
    const r = { ...st.r, ...(ctx.r || {}), ...(ctx.r ? st.own : {}) };
    this.runs(j, el, r, got, ctx, '');
    const out = [];
    if (p.newPage) out.push({ html: '<hr class="pb">' });
    if (got.toc) this.contents(j, out, got.toc);
    out.push(...got.before);

    // Contents entries are made again from the headings, so Word's are not read.
    const skip = (was || got.toc || /^toc \d$/.test(name)) && !got.segs.some(s => s.length);
    if (/^toc \d$/.test(name) && !skip) { this.contents(j, out); return out; }

    let num = null;
    if (p.numId && p.numId !== '0' && !skip && got.segs.some(s => s.length)) {
      const direct = own.numId !== undefined, lv = Math.min(8, own.lvl ?? st.p.lvl ?? 0);
      num = this.next(j, p.numId, lv);
      if (num) {
        num.lv = lv;
        // Bullets are often pushed in by hand instead of given a level.
        if (num.bullet && own.left !== undefined && num.left !== undefined) num.lv = Math.max(0, Math.min(8, lv + Math.round((own.left - num.left) / 18)));
      } else if (direct) num = null;
    }
    const base = this.base(j, kind, ctx), ends = this.endMark(j, this.kid(pr, 'rPr'));
    got.segs.forEach((seg, i) => {
      if (i) out.push({ html: `<hr class="${seg.col ? 'cb' : 'pb'}">` });
      const lead = num && i === 0 && num.label && (kind !== 'p' || !(num.bullet || num.plain));
      if (lead) seg = [{ text: `${num.label}\u2003`, f: { ...(seg.find(x => x.text?.trim())?.f || r), u: false } }, ...seg];
      let inner = this.inline(j, seg, base);
      const bare = !inner.replace(/<br>|\s/g, '');
      if (bare && (skip || i || got.segs.length > 1 || got.after.length)) return;
      if (bare && this.kid(pr, 'pBdr') && (this.kid(this.kid(pr, 'pBdr'), 'bottom') || this.kid(this.kid(pr, 'pBdr'), 'top'))) { out.push({ html: '<hr>' }); return; }

      const b = { kind, css: {}, inner: inner || '<br>', id: (heading && !i && /^h\d$/.test(kind) ? this.named(got.names) : '') + (got.bk && !i ? ` data-bk="${esc(got.bk)}"` : ''), style: sid, tight: p.tight, mark: i === got.segs.length - 1 ? ends : {} };
      if (j.drop) {
        const ink = DocHtml.hex(j.drop.ink || '');
        b.inner = (ink && ink !== '#111111' && ink !== '#000000' ? `<span style="color:${ink}">${esc(j.drop.t)}</span>` : esc(j.drop.t)) + inner; b.drop = kind === 'p' && !num;
        if (j.drop.before) p.before = j.drop.before;
        j.drop = null;
      }
      const t = j.type[kind];
      const side = got.jc || p.align || 'left';
      if (side !== (t.align || 'left')) b.css['text-align'] = side;
      const lh = Math.round((p.line || 240 / 220) * 100) / 100;
      if (Math.abs(lh - t.lh) > .06) b.css['line-height'] = Math.max(.8, Math.min(4, lh));

      const text = seg.map(x => x.text || '').join('');
      const box = i === 0 && /^\s*([\u2610\u2611\u2612])[\s\u2003]*/.exec(text);
      if (box && kind === 'p') {
        let cut = box[0].length;
        const rest = seg.map(x => { if (!x.text || !cut) return x; const n = Math.min(cut, x.text.length); cut -= n; return { ...x, text: x.text.slice(n) }; });
        b.inner = this.inline(j, rest, base) || '<br>';
        b.list = { lv: Math.max(0, Math.min(8, Math.round((p.left || 0) / 20) - 1)), kind: 'todo', key: 'todo', done: box[1] !== '\u2610' };
      } else if (num && i === 0) {
        if (kind !== 'p' || !(num.bullet || num.plain)) {
          if (kind === 'p' && num.lv) b.css['margin-left'] = `${num.lv * 20}pt`;
        } else b.list = { lv: num.lv, kind: num.bullet ? 'ul' : 'ol', key: num.bullet ? 'ul' : num.key, n: num.n, as: num.as };
      } else if (p.left > 0 && kind !== 'blockquote') b.css['margin-left'] = `${Math.min(216, p.left)}pt`;

      if (!b.list && (!ctx.cell || ctx.cell === 'bx')) {
        const top = i ? 0 : p.before || 0, foot = p.after || 0;
        if (Math.abs(top - t.before) >= 1) b.css['margin-top'] = `${top}pt`;
        if (Math.abs(foot - t.after) >= 1) b.css['margin-bottom'] = `${foot}pt`;
      }
      out.push(b);
    });
    out.push(...got.after.map(x => x.box ? { html: x.box(p.align) } : x));

    const sect = this.kid(pr, 'sectPr');
    if (sect && j.sect.has(sect)) { const s = j.sect.get(sect); out.push(...s.out); j.two = s.two; j.turn = s.turn; }
    return out;
  },

  /**
   * The file's own Title, Heading 1 and body text become this document's, so a
   * heading added later looks like the ones already there, and changing the
   * look changes them all.
   */
  types(j, font) {
    const out = structuredClone(DOC_TYPE), used = new Map();
    for (const [id, s] of j.styles) {
      if (s.type !== 'paragraph') continue;
      const n = s.name, h = /^heading ([1-3])$/.exec(n);
      const kind = h ? `h${h[1]}` : { title: 'title', subtitle: 'subtitle', caption: 'caption', quote: 'blockquote' }[n];
      if (kind) used.set(kind, id);
    }
    if (j.defaultStyle) used.set('p', j.defaultStyle);
    const near = (a, b) => Math.abs(a - b) < 1 ? b : Math.round(a);
    for (const [kind, id] of used) {
      const { r, p } = this.style(j, id), t = out[kind], black = !r.color || /^#(000000|111111)$/.test(r.color), lh = Math.round((p.line || 240 / 220) * 100) / 100;
      if (r.size) t.size = r.size;
      t.color = black ? '' : r.color;
      if (Math.abs(lh - t.lh) > .015) t.lh = lh;
      t.before = near(p.before || 0, t.before); t.after = near(p.after || 0, t.after);
      if (kind === 'p') { t.bold = Boolean(r.b); t.italic = Boolean(r.i); continue; }
      t.bold = Boolean(r.b); t.italic = Boolean(r.i);
      const f = DocHtml.fontKey(r.font); if (f && f !== font) t.font = f;
      if (p.align && p.align !== 'left') t.align = p.align;
    }
    // An item in a list is body text with its own spacing.
    if (used.has('p')) for (const k of ['size', 'color', 'bold', 'italic']) out.li[k] = out.p[k];
    if (used.has('p') && out.p.lh !== DOC_TYPE.p.lh) out.li.lh = out.p.lh;
    // Word's own list style leans on settings we do not have. Ours says what it means.
    if (j.styles.has('ListItem')) { const { p } = this.style(j, 'ListItem'); out.li.after = near(p.after || 0, out.li.after); }
    return out;
  },

  /** What the page would look like with no formatting said, for this kind of block. */
  base(j, kind, ctx) {
    const t = j.type[kind];
    return { kind, size: ctx.cell === true && kind === 'p' ? 10 : t.size, ink: ctx.ink || t.color || '', dyed: !ctx.ink && Boolean(t.color), b: Boolean(t.bold || ctx.th), i: Boolean(t.italic), font: t.font || j.font };
  },

  /* ================= words ================= */
  runs(j, host, r, got, ctx, href) {
    const add = piece => { const top = j.fields[j.fields.length - 1]; if (top?.take && top.shown && !j.fields.some(f => f.toc)) { if (piece.text) { top.text += piece.text; top.f ||= piece.f; } return; } if (!j.fields.some(f => f.toc || !f.shown)) got.segs[got.segs.length - 1].push(j.open.size || j.tc?.length ? { ...piece, ...(j.open.size ? { cm: [...j.open].join(' ') } : {}), ...(j.tc?.length ? { tc: j.tc } : {}) } : piece); };
    for (const el of host.children) {
      switch (el.localName) {
        case 'r': {
          const pr = this.kid(el, 'rPr'), cs = this.val(pr, 'rStyle'), f = { ...r, ...(cs ? this.style(j, cs).own : {}), ...this.rpr(j, pr) };
          if (f.hide) break;
          const link = href || [...j.fields].reverse().find(x => x.href)?.href || '';
          for (const c of el.children) this.piece(j, c, f, link, add, got, ctx);
          break;
        }
        case 'hyperlink': {
          const rel = j.rel.get(this.a(el, 'id'));
          this.runs(j, el, r, got, ctx, rel?.url || ''); break;
        }
        case 'commentRangeStart': case 'commentRangeEnd': this.range(j, el); break;
        case 'ins': case 'moveTo': case 'del': case 'moveFrom': this.tracked(j, el, () => this.runs(j, el, r, got, ctx, href)); break;
        case 'fldSimple': {
          const code = this.a(el, 'instr') || '', take = this.takes(code, j), made = this.made(j, code);
          if (made) { got.toc = made; break; }
          if (take) j.fields.push({ code, shown: true, take, text: '', href: '' });
          this.runs(j, el, r, got, ctx, href);
          if (take) this.took(j, j.fields.pop(), r, add, got);
          break;
        }
        case 'bookmarkStart': { const n = this.a(el, 'name'); if (j.wanted.has(n)) { j.bk.set(this.a(el, 'id'), n); got.names.push(n); } else got.bk ||= DocSpot.fromWord(n); break; }
        case 'bookmarkEnd': j.bk.delete(this.a(el, 'id')); break;
        case 'smartTag': case 'customXml': case 'dir': case 'bdo': this.runs(j, el, r, got, ctx, href); break;
        case 'sdt': { const c = this.kid(el, 'sdtContent'); if (c) this.runs(j, c, r, got, ctx, href); break; }
        case 'oMath': {
          const eq = DocMath.fromWord(this, el), ch = DocMath.changedInWord(el), put = () => { if (eq) add({ eq, f: this.mathRun(j, el, r) }); };
          if (ch) this.tracked(j, ch, put); else put();
          break;
        }
        case 'oMathPara': got.jc = { left: 'left', right: 'right' }[this.val(this.kid(el, 'oMathParaPr'), 'jc')] || 'center'; this.runs(j, el, r, got, ctx, href); break;
      }
    }
  },

  /** A caption's number or a cross-reference, which go on working here. Anything fancier stays as the words it shows. */
  /** The first field in something, as Word wrote it. */
  code(el) { const all = [...el.getElementsByTagName('*')], s = all.find(x => x.localName === 'fldSimple'); return s ? this.a(s, 'instr') || '' : all.filter(x => x.localName === 'instrText').map(x => x.textContent).join(''); },
  takes(code, j) {
    const cite = DocCite.readCode(code, j.src); if (cite) return cite;
    const sum = DocSums.fromWord(code); if (sum !== null) return { sum };
    if (/^\s*SEQ\s+\S+\s*(\\\*\s*(arabic|mergeformat)\s*)*$/i.test(code)) return { seq: true };
    const m = /^\s*(PAGE)?REF\s+(\w+)\s*(\\h\s*|\\\*\s*mergeformat\s*)*$/i.exec(code);
    return m ? { to: m[2], as: m[1] ? 'page' : 'name' } : null;
  },
  took(j, cur, r, add, got) {
    const f = cur.f || r, text = cur.text;
    if (!text) return;
    if (cur.take.sum !== undefined) { j.sum = cur.take.sum; return add({ text, f }); }
    if (cur.take.cites) return cur.take.cites.forEach((c, i) => { if (i) add({ text: ' ', f }); add({ xr: { cite: c, s: j.src.by.get(c.id), text }, f }); });
    if (cur.take.to) return add({ xr: { to: cur.take.to, as: cur.take.as, text }, f });
    // "Figure " stands before the number as ordinary words: the two become one.
    const seg = got.segs[got.segs.length - 1];
    let said = '', from = seg.length;
    while (from > 0 && seg[from - 1].text && said.length < 40) said = seg[--from].text + said;
    const m = /(?:^|[\s(\u2003])([\p{L}\p{M}][\p{L}\p{M}.\u200C\u200D]{1,29})[ \u00A0]+$/u.exec(said);
    if (!m || !/^\d+$/.test(text)) return add({ text, f });
    let cut = said.length - said.lastIndexOf(m[1]);
    while (cut > 0) { const last = seg[seg.length - 1], n = Math.min(cut, last.text.length); cut -= n; if (n === last.text.length) seg.pop(); else seg[seg.length - 1] = { ...last, text: last.text.slice(0, -n) }; }
    const names = [...j.bk.values()]; got.names = got.names.filter(n => !names.includes(n));
    add({ xr: { l: m[1], text: `${m[1]} ${text}`, names }, f });
  },
  /** What says that something is pointed at, and by which names. */
  named(names) { return names.length ? ` data-id="${esc(DocRefs.ID.test(names[0]) ? names[0] : DocRefs.newId())}" data-alias="${esc(names.join(' '))}"` : ''; },

  /** The size and colour an equation was given. */
  mathRun(j, el, r) {
    const run = [...el.getElementsByTagName('*')].find(e => e.localName === 'rPr' && this.kid(e, 'sz'));
    const f = { ...r, ...(run ? this.rpr(j, run) : {}) };
    return { size: f.size, color: f.color, mark: f.mark };
  },

  piece(j, c, f, href, add, got, ctx) {
    switch (c.localName) {
      case 't': case 'delText': add({ text: f.caps ? c.textContent.toUpperCase() : c.textContent, f, href }); break;
      case 'tab': case 'ptab': {
        // Only a stop somebody set: the ones every page has are a gap, as they always were.
        const t = got.tabs?.[got.tabAt++];
        add(t && t.pos > got.left + 4 && c.localName === 'tab' ? { tab: DocTab.heard(t, got.left, got.room), f } : { text: '\u2003', f, href }); break;
      }
      case 'noBreakHyphen': add({ text: '\u2011', f, href }); break;
      case 'cr': add({ br: true }); break;
      case 'br': if (this.a(c, 'type') === 'page') got.segs.push([]); else if (this.a(c, 'type') !== 'column') add({ br: true }); else if (j.two) got.segs.push(Object.assign([], { col: true })); break;
      case 'sym': add({ text: this.SYMBOLS[(this.a(c, 'char') || '').toUpperCase()] || '\u2022', f, href }); break;
      case 'fldChar': {
        const t = this.a(c, 'fldCharType');
        if (t === 'begin') j.fields.push({ code: '', shown: false, toc: false, href: '' });
        const cur = j.fields[j.fields.length - 1];
        if (!cur) break;
        if (t === 'separate') {
          cur.shown = true;
          const made = this.made(j, cur.code); if (made) { cur.toc = true; got.toc = made; }
          cur.take = cur.toc ? null : this.takes(cur.code, j); cur.text = '';
          const m = /^\s*HYPERLINK\s+"([^"]+)"/.exec(cur.code); if (m) cur.href = m[1];
        } else if (t === 'end') { j.fields.pop(); if (cur.take && cur.shown) this.took(j, cur, f, add, got); }
        break;
      }
      case 'instrText': { const cur = j.fields[j.fields.length - 1]; if (cur && !cur.shown) cur.code += c.textContent; break; }
      case 'footnoteReference': case 'endnoteReference': {
        const src = c.localName[0] === 'f' ? j.foot : j.end, id = this.a(c, 'id');
        const n = src && [...src.documentElement.children].find(x => this.a(x, 'id') === id);
        const text = n && [...n.getElementsByTagName('*')].filter(e => e.localName === 'p').map(p => this.words(p)).join('\n').trim();
        if (text) { j.notes++; if (src === j.end) j.ends = true; else j.feet = true; add({ fn: text }); }
        break;
      }
      case 'commentReference': {                        // a comment on a place, not on words
        const id = this.a(c, 'id'), seg = got.segs[got.segs.length - 1], on = [...seg].reverse().find(x => x.text?.trim());
        if (on && j.cm.has(id) && !j.seen.has(id)) { j.seen.add(id); on.cm = [on.cm, id].filter(Boolean).join(' '); }
        break;
      }
      case 'AlternateContent': { const pick = this.kid(c, 'Choice') || this.kid(c, 'Fallback'); for (const k of pick?.children || []) this.piece(j, k, f, href, add, got, ctx); break; }
      case 'drawing': case 'pict': case 'object': this.drawing(j, c, add, got, ctx); break;
    }
  },

  drawing(j, el, add, got, ctx) {
    const all = [...el.getElementsByTagName('*')], find = n => all.filter(e => e.localName === n);
    const box = find('txbxContent')[0], one = find('wsp');
    if (one.length === 1 && !find('wgp').length && !find('wpc').length && !find('blip').length && this.shape(j, el, one[0], box, add, got, ctx)) return;
    if (box) { got.after.push(...this.blocks(j, box, ctx)); return; }
    if (this.dataShape(j, el, all, add, got, ctx)) return;
    const blip = find('blip')[0] || find('imagedata')[0], path = j.rel.get(this.a(blip, 'embed') || this.a(blip, 'id'))?.path;
    const cut = j.cuts.get(blip), url = cut?.url || j.pics.get(path);
    if (url) {
      const cx = this.num(this.a(find('extent')[0], cut?.side ? 'cy' : 'cx')), css = /width:\s*([\d.]+)pt/.exec(this.a(find('shape')[0], 'style') || '');
      const room = this.room(j, ctx), w = cx ? cx / 12700 : css ? +css[1] : room;
      add({ pic: url, w: Math.max(3, Math.min(100, Math.round(w / room * 1000) / 10)), alt: this.a(find('docPr')[0], 'descr') || '' });
      return;
    }
    const uri = this.a(find('graphicData')[0], 'uri') || '';
    if (/chart/.test(uri)) j.lost.add('a kind of chart this app does not draw'); else if (/diagram/.test(uri)) j.lost.add('diagrams');
    else if (blip) j.lost.add('a picture in a format phones cannot show');
    else if (el.localName === 'object') j.lost.add('an embedded file');
    else if (find('wsp').length || find('shape').length) j.lost.add('drawn shapes');
  },

  /** A chart, or a QR code that this app made. */
  dataShape(j, el, all, add, got, ctx) {
    const pr = all.find(e => e.localName === 'docPr'), said = this.a(pr, 'descr') || '', ref = all.find(e => e.localName === 'chart');
    let s = null;
    if (/^QR code: ./.test(said) && all.some(e => e.localName === 'blip') && DocQr.make(said.slice(9))) s = { k: 'qr', data: said.slice(9), text: this.a(pr, 'title') || '' };
    else if (ref) {
      const d = this.part(j, j.rel.get(this.a(ref, 'id'))?.path), got = d && DocChart.fromWord(d.documentElement);
      if (got) { s = { k: 'chart', data: got.o }; if (got.cut) j.lost.add('part of a very large chart'); }
    }
    if (!s) return false;
    const at = this.kid(el, 'anchor') || this.kid(el, 'inline'), ext = this.kid(at, 'extent'), room = this.room(j, ctx), cx = (this.num(this.a(ext, 'cx')) || 0) / 12700 || room, cy = (this.num(this.a(ext, 'cy')) || 0) / 12700 || cx * .55;
    s.w = Math.max(2, Math.min(100, Math.round(cx / room * 1000) / 10)); s.h = Math.round(cy / cx * 1000) / 10;
    const V = this.kid(at, 'positionV'), over = this.kid(at, 'wrapNone') && !ctx.cell && /^(paragraph|line)$/.test(this.a(V, 'relativeFrom') || ''), far = p => (this.num(this.kid(p, 'posOffset')?.textContent) || 0) / 12700;
    if (!over) { add({ shp: DocShape.html(s) }); return true; }
    const H = this.kid(at, 'positionH'), side = this.kid(H, 'align')?.textContent.trim(), x = Math.round((side ? { center: .5, right: 1 }[side] * (100 - s.w) || 0 : far(H) / room * 100) * 10) / 10;
    got.before.push({ html: `<p class="free" data-x="${x}" data-y="${Math.round(far(V) * 10) / 10}"${/^(1|true)$/.test(this.a(at, 'behindDoc') || '') ? ' data-z="back"' : ''}>${DocShape.html(s)}</p>` });
    return true;
  },

  /** A shape or a text box of Word's, as one of ours. False when it is best read the old way. */
  shape(j, el, wsp, box, add, got, ctx) {
    const at = this.kid(el, 'anchor') || this.kid(el, 'inline'), room = this.room(j, ctx), s = at && DocShape.fromWord(this, j, wsp, room, (j.two || j.turn ? j.wide * (ctx.cell ? room / ctx.wide : 1) : room) / DocShape.BASE);
    if (!s) return false;
    const H = this.kid(at, 'positionH'), V = this.kid(at, 'positionV'), over = this.kid(at, 'wrapNone'), far = (p, d) => (this.num(this.kid(p, 'posOffset')?.textContent) || 0) / 12700 + d;
    // Laid over the page by its edges: we know places only by their paragraph.
    if (over && (ctx.cell || !/^(paragraph|line)$/.test(this.a(V, 'relativeFrom') || ''))) return false;
    if (over) {
      const side = this.kid(H, 'align')?.textContent.trim();
      Object.assign(s, { free: true, x: side ? { center: .5, right: 1 }[side] * (100 - s.w) || 0 : far(H, s.dx) / room * 100, y: Math.round(far(V, s.dy) * 10) / 10, back: /^(1|true)$/.test(this.a(at, 'behindDoc') || '') });
      s.x = Math.round(s.x * 10) / 10;
    }
    const paras = box ? [...box.getElementsByTagName('*')].filter(e => e.localName === 'p') : [], text = paras.map(p => this.words(p)).join('\n').trim();
    const typed = this.a(this.kid(wsp, 'cNvSpPr'), 'txBox') === '1', flat = /^(rect|round)$/.test(s.k), long = text.length > 300 || (box && this.kids(box, 'tbl').length);
    if (box && (typed || (flat && long))) {
      if (!s.fill && !s.line && !over) return false;      // only words, with nothing round them
      const inner = this.html(this.blocks(j, box, { ...ctx, r: null, cell: 'bx', ink: DocShape.on(s.fill), wide: Math.max(40, room * s.w / 100 - 16) })) || '<p><br></p>';
      const html = side => this.boxHtml({ ...s, round: s.k !== 'rect', lw: Math.round(s.lw * s.kk * 100) / 100 }, inner, side);
      if (over) got.before.push({ html: html() }); else got.after.push({ box: html });
      return true;
    }
    if (long || (!s.fill && !s.line && !text)) return false;
    if (text) {
      const run = [...box.getElementsByTagName('*')].find(e => e.localName === 'r' && this.words(e).trim()), f = { ...this.style(j, j.defaultStyle).r, ...this.rpr(j, this.kid(run, 'rPr')) };
      Object.assign(s, { text, size: Math.round((f.size || 11) / s.kk * 2) / 2, b: Boolean(f.b), ink: f.color && f.color !== DocShape.on(s.fill) ? f.color : '' });
    }
    if (over) got.before.push({ html: `<p class="free" data-x="${s.x}" data-y="${s.y}"${s.back ? ' data-z="back"' : ''}>${DocShape.html(s)}</p>` });
    else add({ shp: DocShape.html(s) });
    return true;
  },

  boxHtml(s, inner, side = '') {
    const put = (k, v) => v ? ` data-${k}="${v}"` : '';
    return `<table class="bx${s.free ? ' free' : ''}" style="width:${s.w}%"${put('line', s.line)}${put('lw', s.lw)}${put('dash', s.dash ? 1 : '')}${put('r', s.round ? 1 : '')}${put('at', { center: 'c', right: 'r' }[side])}` +
      `${s.free ? ` data-x="${s.x}" data-y="${s.y}"${s.back ? ' data-z="back"' : ''}` : ''}><tbody><tr><td${s.fill ? ` style="background-color:${s.fill}"` : ''}>${inner}</td></tr></tbody></table>`;
  },

  /** Runs to HTML, saying only what differs from the block they are in. */
  inline(j, seg, base) {
    const parts = [];
    for (const x of seg) {
      const set = html => parts.push({ html: this.redlined(html, x.tc) });
      if (x.br) { set('<br>'); continue; }
      if (x.pic) { set(`<img src="${x.pic}" alt="${esc(x.alt)}" style="width:${x.w}%">`); continue; }
      if (x.shp) { set(x.shp); continue; }
      if (x.tab) { set(DocTab.make(x.tab).outerHTML); continue; }
      if (x.eq) {
        const css = [x.f.color && !/^#(000000|111111)$/.test(x.f.color) ? `color:${x.f.color}` : '', x.f.size && Math.abs(x.f.size - base.size) >= .5 ? `font-size:${x.f.size}pt` : ''].filter(Boolean).join(';');
        const eq = `<span class="eq" data-m="${esc(x.eq)}"></span>`; set(css ? `<span style="${css}">${eq}</span>` : eq); continue;
      }
      if (x.fn) { set(`<sup class="fn" data-note="${esc(x.fn)}">1</sup>`); continue; }
      if (!x.text && !x.xr) continue;
      const f = x.f, css = [], tags = [];
      const colour = f.color && !/^#(000000|111111)$/.test(f.color) ? f.color : '';
      if (colour && colour !== base.ink) css.push(`color:${colour}`); else if (!colour && base.dyed && !x.href) css.push('color:#111111');
      if (f.mark && f.mark !== '#ffffff') css.push(`background-color:${f.mark}`);
      if (f.size && Math.abs(f.size - base.size) >= .5) css.push(`font-size:${f.size}pt`);
      const font = DocHtml.fontKey(f.font);
      if (font && font !== base.font) css.push(`font-family:${DocHtml.FONTS[font].css.replace(/"/g, "'")}`);
      if (f.b && !base.b) tags.push('b'); if (f.i && !base.i) tags.push('i');
      if (f.u && !x.href) tags.push('u'); if (f.s) tags.push('s');
      if (f.va === 'superscript') tags.push('sup'); if (f.va === 'subscript') tags.push('sub');
      const url = /^(https?:|mailto:|tel:)/i.test(x.href || '') ? x.href : '';
      parts.push({ text: x.xr ? x.xr.text : x.text, xr: x.xr, css: (url ? css.filter(c => !/^color:/.test(c)) : css).join(';'), tags: tags.join(), url, cm: x.cm || '', tc: x.tc?.map(t => `${t.k}|${t.at}|${t.by}`).join('\n') || '', who: x.tc });
    }
    let out = '';
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (p.html) { out += p.html; continue; }
      let text = p.text;                              // Word splits one word over many runs
      while (!p.xr && parts[i + 1] && !parts[i + 1].html && !parts[i + 1].xr && ['css', 'tags', 'url', 'cm', 'tc'].every(k => parts[i + 1][k] === p[k])) text += parts[++i].text;
      // HTML would close up a run of spaces that Word keeps.
      let h = esc(text).replace(/ {2,}/g, m => '\u00A0'.repeat(m.length - 1) + ' ');
      if (p.xr?.cite) h = `<span class="xr" data-k="s" data-to="${esc(p.xr.cite.id)}" data-s="${esc(JSON.stringify(p.xr.s))}" data-p="${esc(p.xr.cite.p)}" data-w="${p.xr.cite.w}">${h}</span>`;
      else if (p.xr) h = p.xr.to ? `<span class="xr" data-k="r" data-to="${esc(p.xr.to)}" data-as="${p.xr.as}">${h}</span>` : `<span class="xr" data-k="n" data-l="${esc(p.xr.l)}"${this.named(p.xr.names)}>${h}</span>`;
      if (p.tags) for (const t of p.tags.split(',').reverse()) h = `<${t}>${h}</${t}>`;
      if (p.css) h = `<span style="${p.css}">${h}</span>`;
      h = this.redlined(h, p.who);
      if (p.url) h = `<a href="${esc(p.url)}">${h}</a>`;
      for (const id of p.cm ? p.cm.split(' ') : []) {
        const c = j.cm.get(id);
        h = `<span class="cm" data-c="w${esc(id)}" data-note="${esc(c.note)}" data-by="${esc(c.by)}" data-at="${esc(c.at)}">${h}</span>`;
      }
      out += h;
    }
    return out;
  },

  /** Added or deleted words, with who and when. Deleted sits inside added when both are true. */
  redlined(h, tc) {
    for (const t of [...(tc || [])].sort((a, b) => (a.k > b.k) - (a.k < b.k))) h = `<span class="${t.k}" data-by="${esc(t.by)}" data-at="${esc(t.at)}">${h}</span>`;
    return h;
  },

  /* ================= tables ================= */
  table(j, el, ctx) {
    const said = this.kid(el, 'tblPr');
    if (this.val(said, 'tblCaption') === 'Text box' && !ctx.cell) {
      const tc = this.kid(this.kid(el, 'tr'), 'tc'), edge = this.kid(this.kid(said, 'tblBorders'), 'top'), kind = this.a(edge, 'val') || 'nil', drawn = !/^(nil|none)$/.test(kind);
      const fill = this.hex(this.a(this.kid(this.kid(tc, 'tcPr'), 'shd'), 'fill')), w = (this.num(this.a(this.kid(said, 'tblW'), 'w')) || 0) / 20 / ctx.wide * 100 || 100;
      const inner = this.html(this.blocks(j, tc, { ...ctx, cell: 'bx', ink: DocShape.on(fill), wide: Math.max(40, ctx.wide * w / 100 - 16) })) || '<p><br></p>';
      return { html: this.boxHtml({ w: Math.min(100, Math.round(w * 10) / 10), fill, line: drawn ? this.hex(this.a(edge, 'color')) || '#111111' : '', lw: (this.num(this.a(edge, 'sz')) || 4) / 8, dash: /dash/i.test(kind) }, inner, this.val(said, 'jc')) };
    }
    const dress = DocDesign.heard(this.val(said, 'tblCaption')), d = dress && { kind: dress[0], ...Object.fromEntries(['ink', 'tint', 'line'].map((k, i) => [k, DocDesign.COLOURS[dress[1]][i + 1]])) };
    const pr = this.kid(el, 'tblPr'), st = this.style(j, this.val(pr, 'tblStyle')), look = this.kid(pr, 'tblLook');
    const mask = parseInt(this.a(look, 'val') || '0', 16);
    const on = (name, bit) => { const v = this.a(look, name); return v !== null ? /^(1|true|on)$/.test(v) : Boolean(mask & bit); };
    const top = on('firstRow', 0x20) && st.cond.firstRow, bands = !on('noHBand', 0x200) && st.cond.band1Horz, side = on('firstColumn', 0x80) && st.cond.firstCol, foot = on('lastRow', 0x40) && st.cond.lastRow;
    const grid = this.kids(this.kid(el, 'tblGrid'), 'gridCol').map(g => this.num(this.a(g, 'w')) || 0);
    const sum = grid.reduce((a, b) => a + b, 0), wide = Math.min(ctx.wide, sum / 20 || ctx.wide);

    const open = [], rows = [];
    const trs = [...el.children].flatMap(c => c.localName === 'tr' ? [c] : c.localName === 'sdt' ? this.kids(this.kid(c, 'sdtContent'), 'tr') : []);
    trs.forEach((tr, r) => {
      const trPr = this.kid(tr, 'trPr');
      const head = this.flag(trPr, 'tblHeader') === true || (r === 0 && Boolean(top && (top.fill || top.r.b)));
      const row = []; row.mark = this.endMark(j, trPr);
      let c = +(this.val(trPr, 'gridBefore') || 0);
      if (c) row.push({ span: c, rs: 1, html: '<br>', tag: 'td' });
      const tcs = [...tr.children].flatMap(x => x.localName === 'tc' ? [x] : x.localName === 'sdt' ? this.kids(this.kid(x, 'sdtContent'), 'tc') : []);
      for (const tc of tcs) {
        const p = this.kid(tc, 'tcPr'), span = Math.max(1, +(this.val(p, 'gridSpan') || 1)), m = this.kid(p, 'vMerge');
        const goes = m && this.a(m, 'val') !== 'restart';
        if (goes && open[c]) { open[c].rs++; c += span; continue; }
        const cond = r === 0 && top ? top : r === trs.length - 1 && foot ? foot : bands && (r - (top ? 1 : 0)) % 2 === 0 ? st.cond.band1Horz : null;
        const w = grid.length && sum ? grid.slice(c, c + span).reduce((a, b) => a + b, 0) / sum * wide - 12 : wide / 3;
        j.sum = null; const added = [...tr.getElementsByTagName('*')].some(x => x.localName === 'tc' && DocSums.fromWord(this.code(x)) !== null);
        const worn = d && DocDesign.cell(d, { r, c, rs: 1, cs: span, cols: grid.length }, trs.length, { head });
        const blocks = this.blocks(j, tc, { ...ctx, ...(worn?.ink ? { ink: worn.ink } : {}), cell: true, th: head || Boolean(worn?.bold || (added && (d || DocSums.fromWord(this.code(tc)) !== null))), wide: Math.max(20, w), r: { ...st.own, ...(cond?.r || {}), ...(c === 0 && side && cond !== top ? side.r : {}) } });
        const cell = { span, rs: 1, tag: head ? 'th' : 'td', fill: this.hex(this.a(this.kid(p, 'shd'), 'fill')) || cond?.fill || '' };
        if (worn && cell.fill === worn.fill) cell.fill = '';
        if (j.sum !== null && !head) cell.sum = j.sum;
        j.sum = null;
        while (blocks.length > 1 && blocks[blocks.length - 1].inner === '<br>') blocks.pop();
        const one = blocks.length === 1 && blocks[0].kind === 'p' && !blocks[0].list ? blocks[0] : null;
        cell.align = one?.css['text-align'] || '';
        cell.html = one ? one.inner : this.html(blocks) || '<br>';
        row.push(cell);
        open[c] = m ? cell : null; c += span;
      }
      rows.push(row);
    });

    const cell = x => `<${x.tag}${x.sum === undefined ? '' : ` data-sum="${x.sum}"`}${x.span > 1 ? ` colspan="${x.span}"` : ''}${x.rs > 1 ? ` rowspan="${x.rs}"` : ''} style="${x.align ? `text-align:${x.align};` : ''}${x.fill && x.fill !== '#ffffff' ? `background-color:${x.fill}` : ''}">${x.html}</${x.tag}>`;
    const edges = this.kid(pr, 'tblBorders'), bare = edges && edges.children.length && [...edges.children].every(b => /^(nil|none)$/.test(this.a(b, 'val') || ''))
      && ![...el.getElementsByTagName('*')].some(b => b.localName === 'tcBorders' && [...b.children].some(e => !/^(nil|none)$/.test(this.a(e, 'val') || '')));
    return { html: `<table${dress ? ` data-ds="${dress[0]}" data-dc="${dress[1]}"` : bare ? ' class="plain"' : ''}>${sum ? `<colgroup>${grid.map(g => `<col style="width:${(g / sum * 100).toFixed(1)}%">`).join('')}</colgroup>` : ''}` +
      `<tbody>${rows.map(r => `<tr${this.said(r.mark)}>${r.map(cell).join('')}</tr>`).join('')}</tbody></table>` };
  },

  said(mark) { return Object.entries(mark || {}).map(([k, v]) => ` ${k}="${esc(v)}"`).join(''); },

  /* ================= out ================= */
  html(blocks) {
    // Word closes the gap between two paragraphs of one style when told to.
    blocks.forEach((b, i) => {
      const n = blocks[i + 1];
      if (n && b.kind && n.kind && b.style === n.style && !b.list && !n.list) { if (b.tight) b.css['margin-bottom'] = '0pt'; if (n.tight) n.css['margin-top'] = '0pt'; }
    });
    const css = b => { const s = Object.entries(b.css).map(([k, v]) => `${k}:${v}`).join(';'); return (s ? ` style="${s}"` : '') + (b.id || '') + this.said(b.mark); };
    /* Word needs a paragraph after a table, and an empty one there is only a
       gap. A table on our page already keeps its own. */
    blocks = blocks.filter((b, i) => !(b.kind === 'p' && b.inner === '<br>' && !b.list && /^<(table[ >]|ol class="toc)/.test(blocks[i - 1]?.html || '') && blocks[i + 1]));
    let out = '', i = 0;
    const list = (deep = 0) => {
      const f = blocks[i].list, items = [], usual = ['dc', 'la', 'lr'][deep % 3];
      while (i < blocks.length && blocks[i].list && blocks[i].list.lv >= f.lv) {
        const l = blocks[i].list;
        if (l.lv > f.lv) { items[items.length - 1].sub += list(deep + (f.kind === 'ol')); continue; }
        if (l.key !== f.key) break;
        items.push({ html: `<li${css(blocks[i])}${l.done ? ' data-done=""' : ''}>${blocks[i].inner}`, sub: '' }); i++;
      }
      const tag = f.kind === 'ol' ? 'ol' : 'ul';
      return `<${tag}${f.kind === 'todo' ? ' class="todo"' : f.kind === 'ol' && f.as !== usual ? ` class="${f.as}"` : ''}${f.kind === 'ol' && f.n > 1 ? ` start="${f.n}"` : ''}>${items.map(x => `${x.html}${x.sub}</li>`).join('')}</${tag}>`;
    };
    while (i < blocks.length) {
      const b = blocks[i];
      if (b.html !== undefined && !b.kind) { out += b.html; i++; continue; }
      if (b.list) { out += list(); continue; }
      const tag = b.kind === 'title' ? 'h1' : /^(subtitle|caption)$/.test(b.kind) ? 'p' : b.kind;
      out += `<${tag}${b.kind !== tag ? ` class="${b.kind}"` : b.drop ? ' class="drop"' : ''}${css(b)}>${b.inner}</${tag}>`; i++;
    }
    return out;
  }
};
