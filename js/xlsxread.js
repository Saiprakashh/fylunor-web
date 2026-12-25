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
    const files = new Map(list.map(e => [e.name.replace(/^\//, ''), e.bytes]));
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
    const j = { words, looks, from1904: old === '1' || old === 'true' ? 1462 : 0, cells: 0, lost: 0, cut: 0, merged: 0 };

    const sheets = [];
    let hidden = 0;
    for (const s of this.kids(this.kid(wb, 'sheets'), 'sheet')) {
      const id = [...s.attributes].find(a => a.localName === 'id' && a.namespaceURI)?.value;
      const el = xml(rels[id] || '');
      if (el?.localName !== 'worksheet') continue;                    // a chart on a tab of its own
      if (s.getAttribute('state')) hidden++;
      sheets.push(await this.sheet(el, s.getAttribute('name') || `Sheet ${sheets.length + 1}`, j));
    }
    if (!sheets.length) throw new Error('That Excel file has no sheets in it.');
    const at = Math.min(sheets.length - 1, Math.max(0, Number(this.all(wb, 'workbookView')[0]?.getAttribute('activeTab')) || 0));
    const book = { sheets, at };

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
    const rows = sheets.map(s => SheetCalc.size(s)[1]).reduce((a, b) => a + b, 0), charts = [...files.keys()].some(k => /\/charts\/chart/.test(k)), pics = [...files.keys()].some(k => /\/media\//.test(k));
    const left = [charts && 'charts', pics && 'pictures', j.merged && 'joined cells'].filter(Boolean);
    return {
      kind: 'sheet', content: SheetBook.save(book),
      note: `${sheets.length === 1 ? `${rows} row${rows === 1 ? '' : 's'}` : `${sheets.length} sheets`} opened, with formulas, dates and colours.${
        j.lost ? ` ${j.lost} formula${j.lost === 1 ? ' was' : 's were'} kept as the answer Excel had, because Fylunor does not have ${j.lost === 1 ? 'its' : 'their'} function.` : ''}${
        hidden ? ` ${hidden} hidden sheet${hidden === 1 ? ' is' : 's are'} shown here.` : ''}${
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
    }
    const pane = this.all(el, 'pane')[0];
    if (/^frozen/.test(pane?.getAttribute('state') || '')) s.frozen = [Math.min(5, +pane.getAttribute('ySplit') || 0), Math.min(2, +pane.getAttribute('xSplit') || 0)];
    if (this.kid(el, 'mergeCells')) j.merged++;

    let r = -1;
    for (let row = this.kid(el, 'sheetData')?.firstElementChild; row; row = row.nextElementSibling) {
      if (row.localName !== 'row') continue;
      await OpenFile.rest();
      r = row.getAttribute('r') ? row.getAttribute('r') - 1 : r + 1;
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
          if (look?.nf === 'date' && n >= 1) raw = SheetDate.show(n + j.from1904);
          else raw = String(+n.toPrecision(15));
        } else if (/^(s|inlineStr|str)$/.test(type) && raw && !f) {
          raw = raw.replace(/_x000D_|\r/g, '');
          // Words that look like a number or a formula say so.
          if (raw[0] === '=' || raw[0] === "'" || readNumber(raw) !== null) raw = "'" + raw;
        }
        if (f) {
          let src = f.textContent;
          if (f.getAttribute('t') === 'shared') {
            const si = f.getAttribute('si');
            if (src) shared[si] = { src, c, r };
            else if (shared[si]) src = SheetParse.slide(shared[si].src, c - shared[si].c, r - shared[si].r);
          }
          if (src) { s.kept[ref] = raw; raw = '=' + src.replace(/_xlfn\.(_xlws\.)?/g, ''); }
        }
        if (raw === '') continue;
        if (++j.cells > this.MAX_CELLS) { j.cut++; continue; }
        s.cells[ref] = raw;
      }
    }
    return s;
  },

  /** One plain look for each cell style in the workbook. */
  looks(st, theme) {
    if (!st) return [];
    const order = ['lt1', 'dk1', 'lt2', 'dk2', 'accent1', 'accent2', 'accent3', 'accent4', 'accent5', 'accent6'];
    const scheme = this.all(theme, 'clrScheme')[0], paint = order.map(k => { const c = this.kid(scheme, k)?.firstElementChild; return c ? c.getAttribute('lastClr') || c.getAttribute('val') : null; });
    const colour = el => {
      if (!el) return null;
      let hex = el.getAttribute('rgb')?.slice(-6) || paint[el.getAttribute('theme') ?? -1];
      if (!/^[0-9a-f]{6}$/i.test(hex || '')) return null;
      const tint = Number(el.getAttribute('tint')) || 0;
      if (tint) hex = [0, 2, 4].map(i => { const v = parseInt(hex.slice(i, i + 2), 16); return Math.round(tint < 0 ? v * (1 + tint) : v + (255 - v) * tint).toString(16).padStart(2, '0'); }).join('');
      return '#' + hex.toUpperCase();
    };
    const codes = {};
    for (const n of this.kids(this.kid(st, 'numFmts'), 'numFmt')) codes[n.getAttribute('numFmtId')] = n.getAttribute('formatCode');
    const fonts = this.kids(this.kid(st, 'fonts'), 'font').map(f => {
      const on = k => { const e = this.kid(f, k); return e && !/^(0|false|none)$/.test(e.getAttribute('val') || '1'); };
      const c = colour(this.kid(f, 'color'));
      return { ...(on('b') && { b: 1 }), ...(on('i') && { i: 1 }), ...(on('u') && { u: 1 }), ...(c && c !== '#000000' && { c }) };
    });
    const fills = this.kids(this.kid(st, 'fills'), 'fill').map(f => { const p = this.kid(f, 'patternFill'); return p?.getAttribute('patternType') === 'solid' ? colour(this.kid(p, 'fgColor')) : null; });
    return this.kids(this.kid(st, 'cellXfs'), 'xf').map(x => {
      const bg = fills[x.getAttribute('fillId')], al = { center: 'c', right: 'r', left: 'l' }[this.kid(x, 'alignment')?.getAttribute('horizontal')], id = +x.getAttribute('numFmtId');
      return { ...(fonts[x.getAttribute('fontId')] || {}), ...(bg && bg !== '#FFFFFF' && { bg }), ...(al && { al }), ...this.number(id, codes[id]) };
    });
  },
  number(id, code) {
    if (code === undefined) {
      if ((id >= 14 && id <= 17) || id === 22) return { nf: 'date' };
      const known = { 1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 37: '#,##0', 38: '#,##0', 39: '#,##0.00', 40: '#,##0.00', 49: '@' };
      code = known[id] || '';
    }
    if (!code || /^general$/i.test(code)) return {};
    if (code === '@') return { nf: 'text' };
    const main = code.split(';').find(p => !/^\[[<>=]/.test(p)) || code.split(';')[0], bare = main.replace(/"[^"]*"|\\.|\[[^\]]*\]|_./g, '');
    if (/[dy]/i.test(bare) || /m{3,}/i.test(bare)) return { nf: 'date' };
    if (!/[0#]/.test(bare)) return {};
    const dp = (/\.([0#?]+)/.exec(bare)?.[1] || '').length;
    if (bare.includes('%')) return { nf: 'pct', dp };
    const sign = /[₹$€£]/.exec(main.replace(/\[\$([^\]-]*)[^\]]*\]/g, '$1'))?.[0] || (/\bRs\b|INR/i.test(main) ? '₹' : '');
    return sign ? { nf: sign, dp } : bare.includes(',') || dp ? { nf: 'num', dp } : {};
  }
};
