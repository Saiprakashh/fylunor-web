/* Fylunor — older and rarer files: Excel 97–2003 (.xls), e-books (.epub) and
 * saved emails (.eml). Each is read here, on the phone, into something that can
 * be edited; the file brought in is kept beside it, untouched.
 *
 * The .xls side follows Microsoft's published [MS-XLS].
 */

const XlsOld = {
  /* Functions by the number Excel gives them. `:n` is how many answers it takes,
     where the file does not say. */
  FN: Object.fromEntries(`0 COUNT|1 IF|2 ISNA:1|3 ISERROR:1|4 SUM|5 AVERAGE|6 MIN|7 MAX|8 ROW|9 COLUMN|10 NA:0|11 NPV|12 STDEV|13 DOLLAR|14 FIXED|15 SIN:1|16 COS:1|17 TAN:1|18 ATAN:1|19 PI:0|20 SQRT:1|21 EXP:1|22 LN:1|23 LOG10:1|24 ABS:1|25 INT:1|26 SIGN:1|27 ROUND:2|28 LOOKUP|29 INDEX|30 REPT:2|31 MID:3|32 LEN:1|33 VALUE:1|34 TRUE:0|35 FALSE:0|36 AND|37 OR|38 NOT:1|39 MOD:2|40 DCOUNT:3|41 DSUM:3|42 DAVERAGE:3|43 DMIN:3|44 DMAX:3|45 DSTDEV:3|46 VAR|48 TEXT:2|49 LINEST|50 TREND|52 GROWTH|56 PV|57 FV|58 NPER|59 PMT|60 RATE|61 MIRR:3|62 IRR|63 RAND:0|64 MATCH|65 DATE:3|66 TIME:3|67 DAY:1|68 MONTH:1|69 YEAR:1|70 WEEKDAY|71 HOUR:1|72 MINUTE:1|73 SECOND:1|74 NOW:0|76 ROWS:1|77 COLUMNS:1|78 OFFSET|82 SEARCH|83 TRANSPOSE:1|86 TYPE:1|97 ATAN2:2|98 ASIN:1|99 ACOS:1|100 CHOOSE|101 HLOOKUP|102 VLOOKUP|105 ISREF:1|109 LOG|111 CHAR:1|112 LOWER:1|113 UPPER:1|114 PROPER:1|115 LEFT|116 RIGHT|117 EXACT:2|118 TRIM:1|119 REPLACE:4|120 SUBSTITUTE|121 CODE:1|124 FIND|126 ISERR:1|127 ISTEXT:1|128 ISNUMBER:1|129 ISBLANK:1|130 T:1|131 N:1|140 DATEVALUE:1|141 TIMEVALUE:1|142 SLN:3|143 SYD:4|144 DDB|148 INDIRECT|162 CLEAN:1|163 MDETERM:1|164 MINVERSE:1|165 MMULT:2|167 IPMT|168 PPMT|169 COUNTA|183 PRODUCT|184 FACT:1|190 ISNONTEXT:1|193 STDEVP|194 VARP|197 TRUNC|198 ISLOGICAL:1|199 DCOUNTA:3|212 ROUNDUP:2|213 ROUNDDOWN:2|216 RANK|219 ADDRESS|220 DAYS360|221 TODAY:0|227 MEDIAN|228 SUMPRODUCT|229 SINH:1|230 COSH:1|231 TANH:1|235 DGET:3|247 DB|252 FREQUENCY:2|261 ERROR.TYPE:1|269 AVEDEV|276 COMBIN:2|279 EVEN:1|285 FLOOR:2|288 CEILING:2|298 ODD:1|299 PERMUT:2|307 CORREL:2|308 COVAR:2|309 FORECAST:3|311 INTERCEPT:2|312 PEARSON:2|313 RSQ:2|314 STEYX:2|315 SLOPE:2|318 DEVSQ|319 GEOMEAN|320 HARMEAN|321 SUMSQ|322 KURT|323 SKEW|325 LARGE:2|326 SMALL:2|327 QUARTILE:2|328 PERCENTILE:2|329 PERCENTRANK|330 MODE|336 CONCATENATE|337 POWER:2|342 RADIANS:1|343 DEGREES:1|344 SUBTOTAL|345 SUMIF|346 COUNTIF:2|347 COUNTBLANK:1|354 ROMAN|359 HYPERLINK`.split('|').map(x => { const [, n, name, a] = /^(\d+) ([A-Z0-9.]+)(?::(\d))?$/.exec(x); return [n, { name, a: a === undefined ? -1 : +a }]; })),
  /* The fifty-six colours a workbook has until it says otherwise. */
  INKS: '000000FFFFFFFF000000FF000000FFFFFF00FF00FF00FFFF800000008000000080808000800080008080C0C0C08080809999FF993366FFFFCCCCFFFF660066FF80800066CCCCCCFF000080FF00FFFFFF0000FFFF80008080000000808000 00FF00CCFFCCFFFFCCFFCCFFFF9999CCFFFF99CCCC99FFFFCC993366FF33CCCC99CC00FFCC00FF9900FF660066669996969600336633996600330033330099330099336633339933 3333'.replace(/ /g, '').match(/.{6}/g),

  async read(file) {
    const raw = new Uint8Array(await file.arrayBuffer()), bad = () => new Error('That Excel file could not be opened. It may be damaged.');
    if (raw[0] === 0x50 && raw[1] === 0x4B) return XlsxRead.read(file);
    if (!DocOld.is(raw)) {
      // Many programs give the name .xls to a web page or to plain columns.
      const t = await DocText.letters(file);
      if (/<table[\s>]/i.test(t)) return this.page(t);
      if (await TextFile.is(file)) return { kind: 'sheet', content: SheetBook.save({ at: 0, sheets: [this.columns(t)] }), note: 'Opened as columns, which is what this file really holds.' };
      throw bad();
    }
    let disk; try { disk = DocOld.disk(raw); } catch { throw bad(); }
    if (disk.has('EncryptedPackage')) throw new Error('This Excel file is locked with a password. Take the password off in Excel, then bring it in again.');
    const b = disk.get('Workbook') || disk.get('Book'); if (!b) throw bad();
    const v = DocOld.view(b); if (v.getUint16(4, true) < 0x600) throw new Error('This is from Excel 95 or before. Open it in Excel, save it as .xlsx, and bring that in.');
    this.b = b; this.v = v;
    return this.book();
  },

  /** Records one after another; a long one goes on in pieces, which are kept apart because words may be cut between them. */
  *recs(o) {
    const v = this.v, end = this.b.length;
    while (o + 4 <= end) {
      const type = v.getUint16(o, true), len = v.getUint16(o + 2, true), parts = [[o + 4, Math.min(end, o + 4 + len)]]; o += 4 + len;
      while (o + 4 <= end && v.getUint16(o, true) === 0x3C) { const n = v.getUint16(o + 2, true); parts.push([o + 4, o + 4 + n]); o += 4 + n; }
      yield { type, at: parts[0][0], len, parts };
    }
  },
  /** Words at `at`, on through the pieces. */
  reader(parts) {
    const v = this.v; let i = 0, o = parts[0][0];
    const fix = () => { while (i < parts.length - 1 && o >= parts[i][1]) { o = parts[i + 1][0] + (o - parts[i][1]); i++; } };
    const me = {
      done: () => i >= parts.length - 1 && o >= parts[i][1], u8: () => { fix(); return v.getUint8(o++); }, u16: () => { fix(); const n = v.getUint16(o, true); o += 2; return n; }, u32: () => { fix(); const n = v.getUint32(o, true); o += 4; return n; },
      skip: n => { o += n; fix(); },
      str: (n = me.u16()) => {
        let f = me.u8(); const rich = f & 8 ? me.u16() : 0, ext = f & 4 ? me.u32() : 0, out = [];
        while (n > 0) {
          if (o >= parts[i][1]) { if (i >= parts.length - 1) break; i++; o = parts[i][0]; f = v.getUint8(o++); }      // each piece says again how wide its letters are
          const w = f & 1 ? 2 : 1, k = Math.min(n, Math.floor((parts[i][1] - o) / w)); if (k <= 0) { o = parts[i][1]; continue; }
          for (let j = 0; j < k; j++) out.push(String.fromCharCode(w === 2 ? v.getUint16(o + j * 2, true) : v.getUint8(o + j))); o += k * w; n -= k;
        }
        me.skip(rich * 4 + ext); return out.join('');
      }
    };
    return me;
  },

  book() {
    const v = this.v, tabs = [], fonts = [], codes = {}, xfs = [], inks = [...this.INKS], g = this.g = { tabs, refs: [], subs: [], names: [], words: [], day: 0 };
    let depth = 0;
    for (const r of this.recs(0)) {
      const a = r.at;
      if (r.type === 0x809) depth++; else if (r.type === 0x0A) { if (!--depth) break; }
      else if (r.type === 0x2F) throw new Error('This Excel file is locked with a password. Take the password off in Excel, then bring it in again.');
      else if (r.type === 0x85) { const t = this.reader(r.parts); const at = t.u32(), hid = t.u8() & 3, kind = t.u8(); tabs.push({ at, hid, kind, name: t.str(t.u8()) }); }
      else if (r.type === 0x22) g.day = v.getUint16(a, true) ? 1462 : 0;
      else if (r.type === 0x31) { const f = v.getUint16(a + 2, true); fonts.push({ b: v.getUint16(a + 6, true) >= 600, i: f & 2, u: v.getUint8(a + 10), c: v.getUint16(a + 4, true) }); }
      else if (r.type === 0x41E) { const t = this.reader(r.parts), id = t.u16(); codes[id] = t.str(); }
      else if (r.type === 0xE0) xfs.push({ font: v.getUint16(a, true), fmt: v.getUint16(a + 2, true), al: v.getUint8(a + 6) & 7, pat: v.getUint32(a + 14, true) >>> 26, bg: v.getUint16(a + 18, true) & 0x7F });
      else if (r.type === 0x92) { const n = v.getUint16(a, true); for (let i = 0; i < n; i++) inks[i] = [0, 1, 2].map(k => v.getUint8(a + 2 + i * 4 + k).toString(16).padStart(2, '0')).join('').toUpperCase(); }
      else if (r.type === 0xFC) { const t = this.reader(r.parts); t.u32(); const n = t.u32(); for (let i = 0; i < n && !t.done(); i++) g.words.push(t.str()); }
      else if (r.type === 0x1AE) g.subs.push(r.len === 4 && v.getUint16(a + 2, true) === 0x401);
      else if (r.type === 0x17) { const n = v.getUint16(a, true); for (let i = 0; i < n; i++) g.refs.push([0, 2, 4].map(k => v.getUint16(a + 2 + i * 6 + k, true))); }
      else if (r.type === 0x18) { const n = v.getUint8(a + 3), t = this.reader([[a + 14, a + r.len]]), at = v.getUint16(a, true) & 0x20; g.names.push({ name: at ? '' : t.str(n), len: v.getUint16(a + 4, true), end: a + r.len }); }
    }
    const paint = n => n >= 8 && n < 64 ? `#${inks[n - 8]}` : null, looks = xfs.map(x => {
      const f = fonts[x.font > 4 ? x.font - 1 : x.font] || {}, c = paint(f.c), bg = x.pat === 1 ? paint(x.bg) : null, al = { 1: 'l', 2: 'c', 3: 'r' }[x.al];
      return { ...(f.b && { b: 1 }), ...(f.i && { i: 1 }), ...(f.u && { u: 1 }), ...(c && c !== '#000000' && { c }), ...(bg && bg !== '#FFFFFF' && { bg }), ...(al && { al }), ...XlsxRead.number(x.fmt, codes[x.fmt]) };
    });
    const j = { looks, cells: 0, cut: 0, lost: 0, merged: 0, more: 0 }, sheets = tabs.filter(t => t.kind === 0).map(t => this.sheet(t, j)); if (!sheets.length) throw new Error('That Excel file has no sheets in it.');
    const book = { sheets, at: 0 }; SheetCalc.use(book);
    sheets.forEach((s, i) => {
      for (const [ref, was] of Object.entries(s.kept)) { const now = SheetCalc.value(ref, i); if (now instanceof XErr && !/^#/.test(was)) { if (was === '') delete s.cells[ref]; else s.cells[ref] = was; j.lost++; } }
      delete s.kept;
    });
    SheetCalc.use(book);
    const hid = tabs.filter(t => t.kind === 0 && t.hid).length, n = sheets.length, rows = sheets.map(s => SheetCalc.size(s)[1]).reduce((a, b) => a + b, 0);
    return { kind: 'sheet', content: SheetBook.save(book), note: `${n === 1 ? `${rows} row${rows === 1 ? '' : 's'}` : `${n} sheets`} opened, with formulas, dates and colours.${j.lost ? ` ${j.lost} formula${j.lost === 1 ? ' was' : 's were'} kept as the answer Excel had.` : ''}${hid ? ` ${hid} hidden sheet${hid === 1 ? ' is' : 's are'} shown here.` : ''}${j.merged || j.more ? ` Not brought across: ${[j.more && 'charts and pictures', j.merged && 'joined cells'].filter(Boolean).join(', ')}.` : ''}${j.cut ? ` This file is very large: ${j.cut.toLocaleString('en-IN')} cells at the end were left out.` : ''}` };
  },

  sheet(tab, j) {
    const v = this.v, g = this.g, s = { ...SheetBook.blank(tab.name), kept: {} }, shared = []; let depth = 0, last = null, frozen = false;
    const rk = n => { const x = n & 2 ? n >> 2 : (() => { const d = new DataView(new ArrayBuffer(8)); d.setUint32(4, n & 0xFFFFFFFC, true); return d.getFloat64(0, true); })(); return n & 1 ? x / 100 : x; };
    const number = (n, look) => look?.nf === 'date' && n >= 1 ? SheetDate.show(n + g.day) : String(+n.toPrecision(15)), words = t => { t = t.replace(/\r/g, ''); return t && (t[0] === '=' || t[0] === "'" || readNumber(t) !== null) ? `'${t}` : t; };
    const put = (r, c, x, raw) => { const ref = refOf(c, r), look = j.looks[x]; if (look && Object.keys(look).length) s.style[ref] = look; if (raw === '' || raw === undefined) return ref; if (++j.cells > XlsxRead.MAX_CELLS) { j.cut++; return ref; } s.cells[ref] = raw; return ref; };
    const todo = [];
    for (const r of this.recs(tab.at)) {
      const a = r.at, u = o => v.getUint16(a + o, true);
      if (r.type === 0x809) { if (++depth > 1) j.more++; continue; }
      if (r.type === 0x0A) { if (!--depth) break; continue; }
      if (depth > 1) continue;                                   // a chart lying on the sheet
      switch (r.type) {
        case 0x7D: { const w = u(4) / 256; if (w && !(u(8) & 1)) for (let c = u(0); c <= Math.min(u(2), u(0) + 60, 255); c++) s.width[colName(c)] = Math.min(420, Math.max(36, Math.round(w * 7 + 12))); break; }
        case 0x203: put(u(0), u(2), u(4), number(v.getFloat64(a + 6, true), j.looks[u(4)])); break;
        case 0x27E: put(u(0), u(2), u(4), number(rk(v.getInt32(a + 6, true)), j.looks[u(4)])); break;
        case 0xBD: for (let i = 0, n = (r.len - 6) / 6; i < n; i++) put(u(0), u(2) + i, u(4 + i * 6), number(rk(v.getInt32(a + 6 + i * 6, true)), j.looks[u(4 + i * 6)])); break;
        case 0xFD: put(u(0), u(2), u(4), words(g.words[v.getUint32(a + 6, true)] || '')); break;
        case 0x204: { const t = this.reader([[a + 6, a + r.len]]); put(u(0), u(2), u(4), words(t.str())); break; }
        case 0x201: put(u(0), u(2), u(4), ''); break;
        case 0xBE: for (let i = 0, n = (r.len - 6) / 2; i < n; i++) put(u(0), u(2) + i, u(4 + i * 2), ''); break;
        case 0x205: if (!v.getUint8(a + 7)) put(u(0), u(2), u(4), v.getUint8(a + 6) ? 'TRUE' : 'FALSE'); break;
        case 0x06: {
          const look = j.looks[u(4)], odd = u(12) === 0xFFFF, kind = v.getUint8(a + 6); let was = !odd ? number(v.getFloat64(a + 6, true), look) : kind === 1 ? (v.getUint8(a + 8) ? 'TRUE' : 'FALSE') : kind === 2 ? '#ERR' : '';
          last = { r: u(0), c: u(2), x: u(4), was, at: a + 22, len: u(20) }; todo.push(last); break;
        }
        case 0x207: if (last) last.was = words(this.reader(r.parts).str()); break;
        case 0x4BC: shared.push({ r1: u(0), r2: u(2), c1: v.getUint8(a + 4), c2: v.getUint8(a + 5), at: a + 10, len: u(8) }); break;
        case 0x23E: frozen = Boolean(u(0) & 8); break;
        case 0x41: if (frozen) s.frozen = [Math.min(5, u(2)), Math.min(2, u(0))]; break;
        case 0xE5: j.merged += u(0); break;
        case 0x5D: j.more++; break;
      }
    }
    for (const f of todo) {
      let src = null;
      if (f.len === 5 && v.getUint8(f.at) === 1) { const h = shared.find(h => f.r >= h.r1 && f.r <= h.r2 && f.c >= h.c1 && f.c <= h.c2); if (h) src = this.say(h.at, h.len, f.r, f.c); } else src = this.say(f.at, f.len, f.r, f.c);
      if (src === null) { put(f.r, f.c, f.x, f.was); if (f.was !== '') j.lost++; } else s.kept[put(f.r, f.c, f.x, `=${src}`)] = f.was;
    }
    return s;
  },

  /** A formula, from the way Excel stores it back to the way it is typed. null when some part is not known here. */
  say(o, len, row, col) {
    const v = this.v, end = o + len, st = [], g = this.g, ops = { 3: '+', 4: '-', 5: '*', 6: '/', 7: '^', 8: '&', 9: '<', 10: '<=', 11: '=', 12: '>=', 13: '>', 14: '<>', 17: ':' }, ERR = { 0: '#NULL!', 7: '#DIV/0!', 15: '#VALUE!', 23: '#REF!', 29: '#NAME?', 36: '#NUM!', 42: '#N/A' };
    const cell = (r, c, near) => { let x = c & 0xFF; if (near) { if (c & 0x8000) r = (row + (r << 16 >> 16)) & 0xFFFF; if (c & 0x4000) x = (col + (c << 24 >> 24)) & 0xFF; } return `${c & 0x4000 ? '' : '$'}${colName(x)}${c & 0x8000 ? '' : '$'}${r + 1}`; };
    const area = (a, near) => { const r1 = v.getUint16(a, true), r2 = v.getUint16(a + 2, true), c1 = v.getUint16(a + 4, true), c2 = v.getUint16(a + 6, true); if (!near && r1 === 0 && r2 === 0xFFFF) return `${colName(c1 & 255)}:${colName(c2 & 255)}`; return `${cell(r1, c1, near)}:${cell(r2, c2, near)}`; };
    const tab = i => { const x = g.refs[i]; if (!x || !g.subs[x[0]] || x[1] !== x[2] || !g.tabs[x[1]]) return null; const n = g.tabs[x[1]].name; return `${/^[A-Za-z_][\w.]*$/.test(n) ? n : `'${n.replace(/'/g, "''")}'`}!`; };
    const call = (id, n) => { const f = this.FN[id]; if (!f || st.length < n) return false; st.push(`${f.name}(${st.splice(st.length - n, n).join(',')})`); return true; };
    while (o < end) {
      const t = v.getUint8(o++), k = t >= 0x60 ? t - 0x40 : t >= 0x40 ? t - 0x20 : t;
      if (ops[k]) { const b = st.pop(), a = st.pop(); if (a === undefined) return null; st.push(`${a}${ops[k]}${b}`); }
      else if (k === 0x12) st.push(`+${st.pop()}`); else if (k === 0x13) st.push(`-${st.pop()}`); else if (k === 0x14) st.push(`${st.pop()}%`); else if (k === 0x15) st.push(`(${st.pop()})`); else if (k === 0x16) st.push('');
      else if (k === 0x17) { const n = v.getUint8(o), w = v.getUint8(o + 1) & 1 ? 2 : 1; let x = ''; for (let i = 0; i < n; i++) x += String.fromCharCode(w === 2 ? v.getUint16(o + 2 + i * 2, true) : v.getUint8(o + 2 + i)); o += 2 + n * w; st.push(`"${x.replace(/"/g, '""')}"`); }
      else if (k === 0x19) { const f = v.getUint8(o), n = v.getUint16(o + 1, true); o += 3; if (f & 4) o += (n + 1) * 2; if (f & 0x10) st.push(`SUM(${st.pop()})`); }
      else if (k === 0x1C) st.push(ERR[v.getUint8(o++)] || '#N/A'); else if (k === 0x1D) st.push(v.getUint8(o++) ? 'TRUE' : 'FALSE'); else if (k === 0x1E) { st.push(String(v.getUint16(o, true))); o += 2; } else if (k === 0x1F) { st.push(String(v.getFloat64(o, true))); o += 8; }
      else if (k === 0x21) { const id = v.getUint16(o, true), n = this.FN[id]?.a; o += 2; if (n === undefined || n < 0 || !call(id, n)) return null; }
      else if (k === 0x22) { const n = v.getUint8(o) & 0x7F, id = v.getUint16(o + 1, true) & 0x7FFF; o += 3; if (id === 255) { const a = st.splice(st.length - n, n); if (!/^[A-Z][A-Z0-9.]*$/.test(a[0] || '')) return null; st.push(`${a[0]}(${a.slice(1).join(',')})`); } else if (!call(id, n)) return null; }
      else if (k === 0x23) { const n = g.names[v.getUint32(o, true) - 1]; o += 4; if (!n) return null; st.push(n.name.replace(/^_xlfn\./, '')); }
      else if (k === 0x24 || k === 0x2C) { st.push(cell(v.getUint16(o, true), v.getUint16(o + 2, true), k === 0x2C)); o += 4; } else if (k === 0x25 || k === 0x2D) { st.push(area(o, k === 0x2D)); o += 8; }
      else if (k === 0x26 || k === 0x27 || k === 0x28) o += 6; else if (k === 0x29) o += 2; else if (k === 0x2A) { st.push('#REF!'); o += 4; } else if (k === 0x2B) { st.push('#REF!'); o += 8; }
      else if (k === 0x3A) { const s = tab(v.getUint16(o, true)); if (!s) return null; st.push(s + cell(v.getUint16(o + 2, true), v.getUint16(o + 4, true))); o += 6; } else if (k === 0x3B) { const s = tab(v.getUint16(o, true)); if (!s) return null; st.push(s + area(o + 2)); o += 10; }
      else return null;
    }
    return st.length === 1 ? st[0] : null;
  },

  /** A web page that calls itself a workbook. */
  page(t) {
    const d = new DOMParser().parseFromString(t, 'text/html'), sheets = [...d.querySelectorAll('table')].filter(x => !x.querySelector('table')).map((tb, i) => {
      const s = SheetBook.blank(`Sheet ${i + 1}`), held = {};
      [...tb.rows].forEach((tr, r) => { let c = 0; for (const td of tr.cells) { while (held[`${r},${c}`]) c++; const v = td.textContent.replace(/\s+/g, ' ').trim(); if (v) s.cells[refOf(c, r)] = v[0] === '=' ? `'${v}` : v; if (td.tagName === 'TH' && v) s.style[refOf(c, r)] = { b: 1 }; for (let y = 0; y < td.rowSpan; y++) for (let x = 0; x < td.colSpan; x++) held[`${r + y},${c + x}`] = 1; c += td.colSpan; } });
      return s;
    }).filter(s => Object.keys(s.cells).length);
    if (!sheets.length) throw new Error('There is nothing in that file.');
    return { kind: 'sheet', content: SheetBook.save({ sheets, at: 0 }), note: 'Opened the tables in it. This file is a web page with the name of an Excel file.' };
  },
  columns(t) {
    const s = SheetBook.blank('Sheet 1'), first = t.split(/\r?\n/, 1)[0], tab = (first.match(/\t/g) || []).length;
    (tab ? t.replace(/\r\n?/g, '\n').split('\n').map(l => l.split('\t').map(x => x.replace(/^"(.*)"$/, '$1').replace(/""/g, '"'))) : parseCsv(t)).forEach((row, r) => row.forEach((v, c) => { if (v !== '') s.cells[refOf(c, r)] = v[0] === '=' ? `'${v}` : v; }));
    return s;
  }
};

/* =========================================================
   E-books
   ========================================================= */
const EpubRead = {
  async read(file) {
    const all = new Map((await Unzip.read(file)).map(p => [p.name, p.bytes])), dec = new TextDecoder(), xml = n => all.has(n) ? new DOMParser().parseFromString(dec.decode(all.get(n)).replace(/^\uFEFF/, ''), 'application/xml') : null, deep = (e, n) => e ? [...e.getElementsByTagNameNS('*', n)] : [];
    if (all.has('META-INF/encryption.xml') && /EncryptedData/.test(dec.decode(all.get('META-INF/encryption.xml'))) && !/font/i.test(dec.decode(all.get('META-INF/encryption.xml')))) throw new Error('This book is locked by the shop it came from, so it can only be read in their app.');
    const root = deep(xml('META-INF/container.xml'), 'rootfile')[0]?.getAttribute('full-path') || [...all.keys()].find(k => /\.opf$/i.test(k)), opf = root && xml(root); if (!opf) throw new Error('That book could not be opened. It may be damaged.');
    const path = (from, to) => { const out = from.split('/').slice(0, -1); for (const s of decodeURIComponent(to.split('#')[0]).split('/')) s === '..' ? out.pop() : s !== '.' && s && out.push(s); return out.join('/'); };
    const items = new Map(deep(opf, 'item').map(i => [i.getAttribute('id'), i])), order = deep(opf, 'itemref').map(r => items.get(r.getAttribute('idref'))).filter(i => i && /html/.test(i.getAttribute('media-type') || ''));
    let html = '', pics = 0, left = 0, parts = 0;
    for (const it of order) {
      const name = path(root, it.getAttribute('href')), body = all.get(name); if (!body || /\bnav\b/.test(it.getAttribute('properties') || '')) continue;
      const d = new DOMParser().parseFromString(dec.decode(body).replace(/<\?xml[^>]*\?>/, '').replace(/<(title|script|style|a|p|div|span|i|b|td)\b([^>]*)\/>/gi, '<$1$2></$1>'), 'text/html');
      for (const n of d.querySelectorAll('script,style,nav,[hidden]')) n.remove();
      for (const n of d.querySelectorAll('a')) if (!n.textContent.trim() && !n.querySelector('img,svg')) n.remove();
      for (const im of d.querySelectorAll('img,image')) {
        const src = im.getAttribute('src') || im.getAttribute('xlink:href') || im.getAttribute('href') || '', b = !/^(https?|data):/.test(src) && all.get(path(name, src)), type = b && (b[0] === 0x89 ? 'png' : b[0] === 0xFF ? 'jpeg' : b[0] === 0x47 ? 'gif' : b[0] === 0x52 ? 'webp' : '');
        if (!type || pics > 400) { left++; im.remove(); continue; }
        const url = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(new Blob([b], { type: `image/${type}` })); }), n = d.createElement('img'); n.src = url; n.alt = im.getAttribute('alt') || ''; (im.closest('svg') || im).replaceWith(n); pics++;
      }
      const c = DocHtml.clean(d.body.innerHTML); if (c.replace(/<(?!img)[^>]*>|\s|&nbsp;/g, '')) { html += c; parts++; }
    }
    if (!html) throw new Error('There were no words in that book.');
    return { kind: 'doc', content: html, note: `${parts} part${parts === 1 ? '' : 's'} opened, with headings${pics ? ', and pictures' : ''}.${left ? ` ${left} picture${left === 1 ? '' : 's'} could not be shown.` : ''}` };
  }
};

/* =========================================================
   Emails saved as a file
   ========================================================= */
const EmlRead = {
  async read(file) {
    const raw = new Uint8Array(await file.arrayBuffer()), bin = Array.from({ length: Math.ceil(raw.length / 32768) }, (_, i) => String.fromCharCode(...raw.subarray(i * 32768, (i + 1) * 32768))).join('');
    const top = this.part(bin), h = k => this.head(top.h[k] || ''); if (!top.h.from && !top.h.subject && !top.h.date) throw new Error('That does not look like a saved email.');
    const parts = this.flat(top), html = parts.find(p => p.type === 'text/html' && !p.file), text = parts.find(p => p.type === 'text/plain' && !p.file), kept = parts.filter(p => p.file);
    let body = '';
    if (html) {
      const d = new DOMParser().parseFromString(this.words(html), 'text/html');
      for (const im of d.querySelectorAll('img')) { const id = /^cid:(.+)/i.exec(im.getAttribute('src') || '')?.[1], p = id && parts.find(x => (x.h['content-id'] || '').includes(id)); p && /^image\/(png|jpe?g|gif|webp)$/.test(p.type) ? im.src = `data:${p.type};base64,${btoa(this.bytes(p))}` : im.remove(); }
      body = DocHtml.clean(d.body.innerHTML);
    } else body = DocText.plain(text ? this.words(text) : '');
    const row = (k, x) => x ? `<tr><td><b>${k}</b></td><td>${esc(x)}</td></tr>` : '';
    return { kind: 'doc', content: DocHtml.clean(`<h1>${esc(h('subject') || 'Email')}</h1><table>${row('From', h('from'))}${row('To', h('to'))}${row('Copy', h('cc'))}${row('Date', h('date'))}${row('Attached', kept.map(p => p.file).join(', '))}</table>`) + body, note: `The email opened as a document.${kept.length ? ` ${kept.length} attached file${kept.length === 1 ? ' is' : 's are'} still inside the original.` : ''}` };
  },
  part(s) {
    const cut = /\r?\n\r?\n/.exec(s), at = cut ? cut.index : s.length, h = {};
    for (const l of s.slice(0, at).replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) { const m = /^([\w-]+):\s*(.*)$/.exec(l); if (m) h[m[1].toLowerCase()] ??= m[2]; }
    const ct = h['content-type'] || 'text/plain', arg = (x, n) => new RegExp(`${n}\\*?=(?:"([^"]*)"|([^;\\s]+))`, 'i').exec(x || ''), get = (x, n) => { const m = arg(x, n); return m ? m[1] ?? m[2] : ''; };
    const p = { h, type: ct.split(';')[0].trim().toLowerCase(), set: get(ct, 'charset') || 'utf-8', body: cut ? s.slice(at + cut[0].length) : '', kids: [] }, name = this.head(get(h['content-disposition'], 'filename') || get(ct, 'name'));
    if (name || /^attachment/i.test(h['content-disposition'] || '')) p.file = name.replace(/^[\w-]*''/, '') || 'file';
    const edge = get(ct, 'boundary');
    if (/^multipart\//.test(p.type) && edge) for (const x of p.body.split(`--${edge}`).slice(1)) { if (x.startsWith('--')) break; p.kids.push(this.part(x.replace(/^\r?\n/, ''))); }
    return p;
  },
  flat(p) { return p.kids.length ? p.kids.flatMap(k => this.flat(k)) : [p]; },
  /** What a part holds, one letter a byte. */
  bytes(p) {
    const how = (p.h['content-transfer-encoding'] || '').toLowerCase().trim();
    if (how === 'base64') try { return atob(p.body.replace(/[^A-Za-z0-9+/=]/g, '')); } catch { return ''; }
    return how === 'quoted-printable' ? this.qp(p.body) : p.body;
  },
  qp(s) { return s.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, x) => String.fromCharCode(parseInt(x, 16))); },
  say(bin, set) { const b = Uint8Array.from(bin, c => c.charCodeAt(0) & 255); try { return new TextDecoder(set).decode(b); } catch { return new TextDecoder().decode(b); } },
  words(p) { return this.say(this.bytes(p), p.set); },
  /** =?utf-8?B?…?= and its kind. */
  head(s) { return this.say(s, 'utf-8').replace(/\?=\s+=\?/g, '?==?').replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi, (_, set, how, t) => { try { return this.say(/b/i.test(how) ? atob(t) : this.qp(t.replace(/_/g, ' ')), set); } catch { return t; } }); }
};
