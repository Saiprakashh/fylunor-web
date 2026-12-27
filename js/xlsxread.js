/* Fylunor — opening an Excel workbook.
 *
 * Every tab comes across with its values, formulas, dates, number formats,
 * bold and colours, column widths and frozen rows. A formula this app has no
 * function for keeps the answer Excel had worked out, and the note says how
 * many. The .xlsx itself is kept beside the copy, untouched.
 */

const XlsxRead = {
  MAX_CELLS: 300000,
  kids: (el, n) => el ? [...el.children].filter(c => c.localName === n) : [],
  kid: (el, n) => el ? [...el.children].find(c => c.localName === n) || null : null,
  all: (el, n) => el ? [...el.getElementsByTagNameNS('*', n)] : [],

  async read(file) {
    const list = await Unzip.read(file), dec = new TextDecoder();
    const files = new Map(list.map(e => [e.name.replace(/^\//, ''), e.bytes])), hindi = OldHindi.fresh(files);
    const xml = path => {
      const b = files.get(path);
      if (!b) return null;
      const d = new DOMParser().parseFromString(dec.decode(b), 'application/xml');
      return d.querySelector('parsererror') ? null : d.documentElement;
    };
    const main = files.has('xl/workbook.xml') ? 'xl/workbook.xml' : [...files.keys()].find(k => /workbook\.xml$/.test(k));
    const wb = main && xml(main);
    if (!wb) throw new Error('That Excel file could not be opened. It may be damaged, or have a password.');
    const dir = main.replace(/[^/]*$/, ''), rels = {};
    for (const r of this.all(xml(`${dir}_rels/${main.slice(dir.length)}.rels`), 'Relationship')) {
      const t = r.getAttribute('Target');
      rels[r.getAttribute('Id')] = t.startsWith('/') ? t.slice(1) : dir + t;
    }
    const part = kind => xml(Object.values(rels).find(p => p.includes(kind)) || '');

    const words = this.kids(part('sharedStrings'), 'si').map(si => this.say(si));
    const looks = this.looks(part('styles'), part('theme'));
    const old = this.kid(wb, 'workbookPr')?.getAttribute('date1904');
    const j = { words, looks, from1904: old === '1' || old === 'true' ? 1462 : 0, cells: 0, lost: 0, cut: 0, rules: 0, charts: 0, pics: 0 };
    const near = (dir, t) => { if (t[0] === '/') return t.slice(1); const p = dir.split('/').filter(Boolean); for (const k of t.split('/')) if (k === '..') p.pop(); else if (k !== '.') p.push(k); return p.join('/'); };
    const dxfs = this.kids(this.kid(part('styles'), 'dxfs'), 'dxf'), colour = this.painter(part('theme'));
    const x = { j, get: xml, colour, dxf: i => i === null ? {} : SheetExcel.dxf(dxfs[+i], colour), rels: path => { const dir = path.replace(/[^/]*$/, ''), out = {}; for (const r of this.all(xml(`${dir}_rels/${path.slice(dir.length)}.rels`), 'Relationship')) if (r.getAttribute('TargetMode') !== 'External') out[r.getAttribute('Id')] = { type: r.getAttribute('Type') || '', path: near(dir, r.getAttribute('Target') || '') }; return out; } };

    const sheets = [];
    let hidden = 0;
    for (const s of this.kids(this.kid(wb, 'sheets'), 'sheet')) {
      const id = [...s.attributes].find(a => a.localName === 'id' && a.namespaceURI)?.value;
      const el = xml(rels[id] || '');
      if (el?.localName !== 'worksheet') continue;                    // a chart on a tab of its own
      const one = await this.sheet(el, s.getAttribute('name') || `Sheet ${sheets.length + 1}`, j);
      if (/idden/.test(s.getAttribute('state') || '')) { hidden++; one.off = 1; }
      SheetExcel.read(one, el, rels[id], x); sheets.push(one);
    }
    if (!sheets.length) throw new Error('That Excel file has no sheets in it.');
    const at = Math.min(sheets.length - 1, Math.max(0, Number(this.all(wb, 'workbookView')[0]?.getAttribute('activeTab')) || 0));
    const names = {}; for (const d of this.kids(this.kid(wb, 'definedNames'), 'definedName')) { const n = d.getAttribute('name') || '', f = d.textContent.trim(); if (/^[A-Za-z_][\w.]*$/.test(n) && !/^_xl/i.test(n) && !d.getAttribute('hidden') && f && !/#REF!/.test(f)) names[n] = f; }
    if (sheets[at].off) sheets[at].off = undefined;
    const book = { sheets, at, ...(Object.keys(names).length && { names }) };

    /* A formula this app cannot work out gives way to the answer Excel saved. */
    SheetCalc.use(book);
    for (const [i, sheet] of sheets.entries()) {
      for (const [ref, was] of Object.entries(sheet.kept)) {
        const f = sheet.cells[ref];
        if (!f || f[0] !== '=') continue;
        const now = SheetCalc.value(ref, i);
        if (now instanceof XErr && !/^#/.test(was)) { sheet.cells[ref] = was; j.lost++; }
        await OpenFile.rest();
      }
      delete sheet.kept;
    }
    SheetCalc.use(book);
    const rows = sheets.map(s => SheetCalc.size(s)[1]).reduce((a, b) => a + b, 0);
    const left = [j.charts && `${j.charts} chart${j.charts === 1 ? '' : 's'}`, j.pics && 'pictures', j.rules && 'some colour rules'].filter(Boolean);
    return {
      kind: 'sheet', content: SheetBook.save(book),
      note: `${sheets.length === 1 ? `${rows} row${rows === 1 ? '' : 's'}` : `${sheets.length} sheets`} opened, with formulas, dates, colours, lists and charts.${hindi ? OldHindi.TOLD : ''}${
        j.lost ? ` ${j.lost} formula${j.lost === 1 ? ' was' : 's were'} kept as the answer Excel had, because Fylunor does not have ${j.lost === 1 ? 'its' : 'their'} function.` : ''}${
        hidden ? ` ${hidden} hidden sheet${hidden === 1 ? '' : 's'} kept hidden. Show ${hidden === 1 ? 'it' : 'them'} from the tab menu.` : ''}${
        left.length ? ` Not brought across: ${left.join(', ')}.` : ''}${
        j.cut ? ` This file is very large: ${j.cut.toLocaleString('en-IN')} cells at the end were left out.` : ''}`
    };
  },

  /** Text that may be split into runs; reading guides over it are not text. */
  say(el) { return this.kids(el, 't').map(t => t.textContent).join('') + this.kids(el, 'r').map(r => this.kid(r, 't')?.textContent || '').join(''); },

  async sheet(el, name, j) {
    const s = { ...SheetBook.blank(name), kept: {} }, shared = {};
    for (const c of this.kids(this.kid(el, 'cols'), 'col')) {
      const w = Number(c.getAttribute('width')), from = +c.getAttribute('min') - 1, to = Math.min(+c.getAttribute('max') - 1, from + 60);
      if (w && c.getAttribute('customWidth') !== '0' && c.getAttribute('hidden') !== '1') for (let i = from; i <= to; i++) s.width[colName(i)] = Math.min(420, Math.max(36, Math.round(w * 7 + 12)));
      if (c.getAttribute('hidden') === '1') for (let i = from; i <= to; i++) (s.hideC ||= []).push(i);
    }
    const pane = this.all(el, 'pane')[0];
    if (/^frozen/.test(pane?.getAttribute('state') || '')) s.frozen = [Math.min(5, +pane.getAttribute('ySplit') || 0), Math.min(2, +pane.getAttribute('xSplit') || 0)];
    const usual = Number(this.kid(el, 'sheetFormatPr')?.getAttribute('defaultRowHeight')) || 15;

    let r = -1;
    for (let row = this.kid(el, 'sheetData')?.firstElementChild; row; row = row.nextElementSibling) {
      if (row.localName !== 'row') continue;
      await OpenFile.rest();
      r = row.getAttribute('r') ? row.getAttribute('r') - 1 : r + 1;
      if (row.getAttribute('hidden') === '1') (s.hideR ||= []).push(r);
      const ht = Number(row.getAttribute('ht')); if (ht > usual * 1.35 && row.getAttribute('customHeight') === '1') (s.height ||= {})[r] = Math.round(Math.min(300, ht / .72));
      let c = -1;
      for (let cell = row.firstElementChild; cell; cell = cell.nextElementSibling) {
        if (cell.localName !== 'c') continue;
        const at = cell.getAttribute('r');
        c = at ? refAt(at)[0] : c + 1;
        const ref = refOf(c, r), look = j.looks[cell.getAttribute('s') || 0], type = cell.getAttribute('t') || 'n';
        if (look && Object.keys(look).length) s.style[ref] = look;
        let v = '', f = null, is = null;                              // straight through: there can be hundreds of thousands of cells
        for (let k = cell.firstElementChild; k; k = k.nextElementSibling) { const n = k.localName; if (n === 'v') v = k.textContent; else if (n === 'f') f = k; else if (n === 'is') is = k; }
        let raw = type === 's' ? j.words[+v] ?? '' : type === 'inlineStr' ? this.say(is) : type === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : v;
        if (type === 'n' && raw !== '') {
          const n = Number(raw);
          // Whole days are dates here. A time of day on its own stays as Excel's fraction.
          if (/^date/.test(look?.nf) && n >= 1) raw = SheetDate.show(n + j.from1904);
          else if (look?.nf === 'when' && n >= 1) raw = `${SheetDate.show(n + j.from1904)} ${SheetDate.dress(n, 'hours').replace(/^\d+/, h => String(h % 24).padStart(2, '0'))}`;
          else if (/^(time|hours)$/.test(look?.nf) && n >= 0 && n < 40 && Math.abs(n * 1440 - Math.round(n * 1440)) < 1e-6) raw = SheetDate.dress(n, 'hours');
          else raw = String(+n.toPrecision(15));
        } else if (/^(s|inlineStr|str)$/.test(type) && raw && !f) {
          raw = raw.replace(/_x000D_|\r/g, '');
          // Words that look like a number or a formula say so.
          if (raw[0] === '=' || raw[0] === "'" || readNumber(raw) !== null || /^(TRUE|FALSE)$/.test(raw)) raw = "'" + raw;
        }
        if (f) {
          let src = f.textContent;
          if (f.getAttribute('t') === 'shared') {
            const si = f.getAttribute('si');
            if (src) shared[si] = { src, c, r };
            else if (shared[si]) src = SheetParse.slide(shared[si].src, c - shared[si].c, r - shared[si].r);
          }
          // One formula that fills a block: the cells it fills are its own, not typed.
          const block = f.getAttribute('t') === 'array' ? f.getAttribute('ref') || '' : ''; if (block.includes(':')) (s.blocks ||= []).push([SheetMarks.box(block), ref]);
          if (src) { s.kept[ref] = raw; raw = '=' + src.replace(/_xlfn\.ANCHORARRAY\(([^()]+)\)/g, '$1#').replace(/_xlfn\.(_xlws\.)?|_xlpm\.|(?<![\w"])@/g, ''); }
        } else if (s.blocks?.some(([b, k]) => k !== ref && SheetMarks.inside(b, c, r))) continue;
        if (raw === '') continue;
        if (++j.cells > this.MAX_CELLS) { j.cut++; continue; }
        s.cells[ref] = raw;
      }
    }
    delete s.blocks; return s;
  },

  painter(theme) {
    const order = ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'];
    const scheme = this.all(theme, 'clrScheme')[0], paint = order.map(k => { const c = this.kid(scheme, k)?.firstElementChild; return c ? c.getAttribute('lastClr') || c.getAttribute('val') : null; });
    return el => {
      if (!el) return null;
      let hex = el.getAttribute('rgb')?.slice(-6) || paint[el.getAttribute('theme') ?? -1];
      if (!/^[0-9a-f]{6}$/i.test(hex || '')) return null;
      const tint = Number(el.getAttribute('tint')) || 0;
      if (tint) hex = [0, 2, 4].map(i => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(tint < 0 ? v * (1 + tint) : v + (255 - v) * tint).toString(16).padStart(2, '0'); }).join('');
      return '#' + hex.toUpperCase();
    };
  },

  /** One plain look for each cell style in the workbook. */
  looks(st, theme) {
    if (!st) return [];
    const colour = this.painter(theme), codes = {}, sizes = this.kids(this.kid(st, 'fonts'), 'font').map(f => Number(this.kid(f, 'sz')?.getAttribute('val')) || 11), usual = sizes[0] || 11;
    for (const n of this.kids(this.kid(st, 'numFmts'), 'numFmt')) codes[n.getAttribute('numFmtId')] = n.getAttribute('formatCode');
    const edges = this.kids(this.kid(st, 'borders'), 'border').map(b => ['top', 'right', 'bottom', 'left'].map(k => { const v = this.kid(b, k)?.getAttribute('style'); return !v || v === 'none' ? '' : /medium|thick|double/i.test(v) ? k[0].toUpperCase() : k[0]; }).join(''));
    const fonts = this.kids(this.kid(st, 'fonts'), 'font').map((f, i) => {
      const on = k => { const e = this.kid(f, k); return e && !/^(0|false|none)$/.test(e.getAttribute('val') || '1'); };
      const c = colour(this.kid(f, 'color'));
      return { ...(on('b') && { b: 1 }), ...(on('i') && { i: 1 }), ...(on('u') && { u: 1 }), ...(on('strike') && { st: 1 }), ...(sizes[i] !== usual && { fs: Math.min(48, Math.max(6, Math.round(sizes[i] * 11 / usual))) }), ...(c && c !== '#000000' && { c }) };
    });
    const fills = this.kids(this.kid(st, 'fills'), 'fill').map(f => { const p = this.kid(f, 'patternFill'); return p?.getAttribute('patternType') === 'solid' ? colour(this.kid(p, 'fgColor')) : null; });
    return this.kids(this.kid(st, 'cellXfs'), 'xf').map(x => {
      const bg = fills[x.getAttribute('fillId')], lay = this.kid(x, 'alignment'), al = { center: 'c', centerContinuous: 'c', right: 'r', left: 'l' }[lay?.getAttribute('horizontal')], va = { top: 't' }[lay?.getAttribute('vertical')], bd = edges[x.getAttribute('borderId')], id = +x.getAttribute('numFmtId');
      return { ...(fonts[x.getAttribute('fontId')] || {}), ...(bg && bg !== '#FFFFFF' && { bg }), ...(al && { al }), ...(va && { va }), ...(/^(1|true)$/.test(lay?.getAttribute('wrapText') || '') && { w: 1 }), ...(bd && { bd }), ...this.number(id, codes[id]) };
    });
  },
  number(id, code) {
    if (code === undefined) {
      if (id === 14 || id === 15) return { nf: id === 14 ? 'date' : 'date2' }; if (id === 16) return { nf: 'date3' }; if (id === 17) return { nf: 'date4' }; if (id === 22) return { nf: 'when' };
      if (id === 46) return { nf: 'hours' }; if (id >= 18 && id <= 21) return { nf: 'time' };
      const known = { 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 37: '#,##0', 38: '#,##0', 39: '#,##0.00', 40: '#,##0.00', 49: '@' };
      code = known[id] || '';
    }
    if (!code || /^general$/i.test(code)) return {};
    if (code === '@') return { nf: 'text' };
    const main = code.split(';').find(p => !/^\[[<>=]/.test(p)) || code.split(';')[0], bare = main.replace(/"[^"]*"|\\.|\[[^\]]*\]|_./g, '');
    if (/\[h+\]/i.test(main)) return { nf: 'hours' };
    if (/[dy]/i.test(bare) || /m{3,}/i.test(bare)) return { nf: /h/i.test(bare) ? 'when' : !/d/i.test(bare) ? 'date4' : /d{3}/i.test(bare) && !/y/i.test(bare) ? 'date3' : /m{3}/i.test(bare) ? 'date2' : 'date' };
    if (/h/i.test(bare)) return { nf: 'time' };
    if (!/[0#]/.test(bare)) return {};
    const dp = (/\.([0#?]+)/.exec(bare)?.[1] || '').length;
    if (bare.includes('%')) return { nf: 'pct', dp };
    const sign = /[₹$€£]/.exec(main.replace(/\[\$([^\]-]*)[^\]]*\]/g, '$1'))?.[0] || (/\bRs\b|INR/i.test(main) ? '₹' : '');
    return sign ? { nf: sign, dp } : bare.includes(',') || dp ? { nf: 'num', dp } : {};
  }
};
