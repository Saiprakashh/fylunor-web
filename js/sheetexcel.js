/* Fylunor — the parts of an Excel file beyond cells and formulas.
 *
 * Joined cells, colour rules, lists to choose from, notes, hidden rows and
 * columns, and charts: written so that Excel shows its own version of each,
 * and read back from a file that already has them. js/office.js writes the
 * workbook and js/xlsxread.js opens one; both come here for these.
 */
const SheetExcel = {
  /* ================= formulas ================= */
  LATER: new Set('CONCAT TEXTJOIN IFS SWITCH XLOOKUP XMATCH MAXIFS MINIFS IFNA DAYS SORTBY UNIQUE SEQUENCE RANDARRAY LET TAKE DROP CHOOSECOLS CHOOSEROWS VSTACK HSTACK TOCOL TOROW WRAPROWS WRAPCOLS EXPAND TEXTSPLIT TEXTBEFORE TEXTAFTER ANCHORARRAY XOR ISOWEEKNUM NUMBERVALUE UNICHAR UNICODE RRI PDURATION ARABIC BASE DECIMAL SHEET SHEETS ISFORMULA FORMULATEXT CEILING.MATH FLOOR.MATH FORECAST.LINEAR STDEV.S STDEV.P VAR.S VAR.P MODE.SNGL PERCENTILE.INC PERCENTRANK.INC QUARTILE.INC RANK.EQ RANK.AVG AGGREGATE'.split(' ')),
  WS: new Set(['FILTER', 'SORT']),
  /** Words Excel has never heard of: the answer is written instead of the formula. */
  OURS: /\b(INWORDS|COUNTUNIQUE)\s*\(/i,
  /** Whether Excel must be told to work on many cells at once, or it would take only one of them. */
  array(t) {
    if (!t || typeof t !== 'object') return false;
    switch (t.t) {
      case 'neg': case 'pct': return SheetGrid.wide(t.a) || this.array(t.a);
      case 'bin': return SheetGrid.wide(t.a) || SheetGrid.wide(t.b) || this.array(t.a) || this.array(t.b);
      case 'fn': {
        if (t.n === 'INDEX' || t.n === 'OFFSET' || t.n === 'INDIRECT') return t.args.some(a => this.array(a));
        if (SheetGrid.FILLS.has(t.n)) return true;
        const lift = SHEET_LIFT[t.n];
        if (lift !== undefined && t.args.some((a, i) => (lift === '*' || lift.includes(i)) && SheetGrid.wide(a))) return true;
        if (/^IF/.test(t.n) && !/^IFS?$/.test(t.n) ? SheetGrid.wide(t.args[0]) : t.n === 'IF' && SheetGrid.wide(t.args[0])) return true;
        return t.args.some(a => this.array(a));
      }
    }
    return false;
  },
  /** LET's own names, and H1# for everything a formula filled. */
  spell(f) {
    const names = new Set(); f.replace(/"(?:[^"]|"")*"|\bLET\s*\(/gi, (m, at) => { if (m[0] !== '"') for (const t of this.pairs(f.slice(at + m.length))) names.add(t.toUpperCase()); return m; });
    f = f.replace(/("(?:[^"]|"")*")|((?:'(?:[^']|'')+'|[A-Za-z_][\w.]*)!)?(\$?[A-Z]{1,3}\$?\d+)#/g, (all, q, on = '', ref) => q || `_xlfn.ANCHORARRAY(${on}${ref})`);
    return names.size ? f.replace(/"(?:[^"]|"")*"|(?<![\w.!'$])[A-Za-z_][\w.]*(?![\w.(!])/g, m => names.has(m.toUpperCase()) ? `_xlpm.${m}` : m) : f;
  },
  /** The names inside LET( … ): every other part, but for the last. */
  pairs(s) {
    const parts = ['']; let deep = 0, q = false;
    for (const c of s) { if (c === '"') q = !q; if (!q) { if (c === '(' || c === '{') deep++; else if (c === ')' || c === '}') { if (!deep--) break; } else if (c === ',' && !deep) { parts.push(''); continue; } } parts[parts.length - 1] += c; }
    return parts.slice(0, -1).filter((_, i) => i % 2 === 0).map(t => t.trim()).filter(t => /^[A-Za-z_]\w*$/.test(t));
  },

  /* ================= looks ================= */
  DAYS: { date: 'dd/mm/yyyy', date2: 'd mmm yyyy', date3: 'ddd, d mmm', date4: 'mmmm yyyy', time: 'h:mm AM/PM', when: 'dd/mm/yyyy hh:mm', hours: '[h]:mm' },
  border(bd) {
    if (!bd) return '<border/>';
    const side = (n, k) => { const thick = bd.includes(k.toUpperCase()); return bd.toLowerCase().includes(k) ? `<${n} style="${thick ? 'medium' : 'thin'}"><color rgb="FF${thick ? '14211F' : '5B6B69'}"/></${n}>` : `<${n}/>`; };
    return `<border>${side('left', 'l')}${side('right', 'r')}${side('top', 't')}${side('bottom', 'b')}<diagonal/></border>`;
  },

  /* ================= writing one tab ================= */
  /** Lists too long to be written into the cell's own rule go on a hidden tab. */
  ready(book) {
    const far = []; const sheets = book.sheets.map(s => !s.checks?.some(x => x.k === 'list' && Array.isArray(x.v) && (x.v.join(',').length > 250 || x.v.some(v => /[,"]/.test(v)))) ? s
      : { ...s, checks: s.checks.map(x => { if (x.k !== 'list' || !Array.isArray(x.v) || (x.v.join(',').length <= 250 && !x.v.some(v => /[,"]/.test(v)))) return x; far.push(x.v); const c = colName(far.length - 1); return { ...x, v: `=Lists!$${c}$1:$${c}$${x.v.length}` }; }) });
    if (!far.length) return book;
    const l = { ...SheetBook.blank('Lists'), off: 1 }; far.forEach((v, c) => v.forEach((t, r) => { l.cells[refOf(c, r)] = readNumber(t) !== null || /^[=']/.test(t) ? `'${t}` : t; }));
    return { ...book, sheets: [...sheets, l] };
  },
  /** @param x { dxf(look), formula(f) , names, si, parts, charts } */
  async marks(sheet, x) {
    const E = v => Office.x(v), out = { joins: '', rules: '', checks: '', draw: '', rels: [] };
    if (sheet.joins?.length) out.joins = `<mergeCells count="${sheet.joins.length}">${sheet.joins.map(j => `<mergeCell ref="${j}"/>`).join('')}</mergeCells>`;

    const told = (t, words) => { t = String(t ?? '').trim(); if (t[0] === '=') return E(x.formula(t.slice(1))); const n = readNumber(t) ?? SheetDate.read(t) ?? SheetDate.time(t); return n !== null && !words ? String(n) : `"${E(t.replace(/"/g, '""'))}"`; };
    (sheet.rules || []).forEach((r, i) => {
      const at = r.on.split(':')[0], p = `priority="${i + 1}"`, d = () => `dxfId="${x.dxf(r)}"`, f = t => `<formula>${t}</formula>`, rule = (type, body = '', more = '') => `<cfRule type="${type}" ${d()} ${p}${more}>${body}</cfRule>`, w = told(r.a, true);
      const num = `ISNUMBER(${at})`;
      const made = {
        gt: () => rule('cellIs', f(told(r.a)), ' operator="greaterThan"'), lt: () => rule('expression', f(`AND(${num},${at}&lt;${told(r.a)})`)), between: () => rule('cellIs', f(told(r.a)) + f(told(r.b)), ' operator="between"'), eq: () => rule('cellIs', f(told(r.a)), ' operator="equal"'), not: () => rule('cellIs', f(told(r.a)), ' operator="notEqual"'),
        has: () => rule('containsText', f(`NOT(ISERROR(SEARCH(${w},${at})))`), ` operator="containsText" text="${E(r.a)}"`), hasnt: () => rule('notContainsText', f(`ISERROR(SEARCH(${w},${at}))`), ` operator="notContains" text="${E(r.a)}"`), starts: () => rule('beginsWith', f(`LEFT(${at},LEN(${w}))=${w}`), ` operator="beginsWith" text="${E(r.a)}"`),
        empty: () => rule('containsBlanks', f(`LEN(TRIM(${at}))=0`)), filled: () => rule('notContainsBlanks', f(`LEN(TRIM(${at}))&gt;0`)), dup: () => rule('duplicateValues'), uniq: () => rule('uniqueValues'),
        top: () => rule('top10', '', ` rank="${+r.a || 10}"`), low: () => rule('top10', '', ` bottom="1" rank="${+r.a || 10}"`), above: () => rule('aboveAverage'), below: () => rule('aboveAverage', '', ' aboveAverage="0"'),
        past: () => rule('expression', f(`AND(${num},${at}&gt;366,${at}&lt;TODAY())`)), today: () => rule('expression', f(`AND(${num},INT(${at})=TODAY())`)), soon: () => rule('expression', f(`AND(${num},${at}&gt;=TODAY(),${at}&lt;=TODAY()+${+r.a || 7})`)), f: () => rule('expression', f(E(x.formula(String(r.a).replace(/^=/, ''))))),
        scale: () => { const c = r.p || ['#F9C6C0', '#FFF1B8', '#B5E3D0']; return `<cfRule type="colorScale" ${p}><colorScale><cfvo type="min"/>${c.length > 2 ? '<cfvo type="percentile" val="50"/>' : ''}<cfvo type="max"/>${c.map(h => `<color rgb="FF${h.slice(1).toUpperCase()}"/>`).join('')}</colorScale></cfRule>`; },
        bars: () => `<cfRule type="dataBar" ${p}><dataBar><cfvo type="min"/><cfvo type="max"/><color rgb="FF${(r.bg || '#9ADBC9').slice(1).toUpperCase()}"/></dataBar></cfRule>`
      }[r.k];
      if (made) out.rules += `<conditionalFormatting sqref="${r.on}">${made()}</conditionalFormatting>`;
    });

    if (sheet.checks?.length) out.checks = `<dataValidations count="${sheet.checks.length}">${sheet.checks.map(c => {
      const has = t => t !== undefined && t !== '', op = has(c.a) && has(c.b) ? 'between' : has(c.a) ? 'greaterThanOrEqual' : 'lessThanOrEqual', two = has(c.a) || has(c.b) ? ` operator="${op}"` : '';
      const type = { list: 'list', tick: 'list', num: 'decimal', whole: 'whole', date: 'date', len: 'textLength' }[c.k], any = { num: ['-1E+300', '1E+300'], whole: ['-1E+15', '1E+15'], date: ['1', '2958465'], len: ['0', '32767'] }[c.k];
      const body = c.k === 'list' ? `<formula1>${typeof c.v === 'string' ? E(x.formula(c.v.replace(/^=/, ''))) : `"${E(c.v.join(','))}"`}</formula1>` : c.k === 'tick' ? '<formula1>"TRUE,FALSE"</formula1>' : has(c.a) || has(c.b) ? `<formula1>${told(has(c.a) ? c.a : c.b)}</formula1>${has(c.a) && has(c.b) ? `<formula2>${told(c.b)}</formula2>` : ''}` : `<formula1>${any[0]}</formula1><formula2>${any[1]}</formula2>`;
      return `<dataValidation type="${type}" allowBlank="1" showInputMessage="1" showErrorMessage="1"${c.k === 'list' || c.k === 'tick' ? '' : two} sqref="${c.on}">${body}</dataValidation>`;
    }).join('')}</dataValidations>`;

    /* Notes: the words in one part, and where each little box stands in another. */
    const notes = Object.entries(sheet.notes || {});
    if (notes.length) {
      const n = x.si + 1;
      x.parts.push(Office.part(`xl/comments${n}.xml`, `<comments xmlns="${Office.S_NS}"><authors><author>Note</author></authors><commentList>${notes.map(([k, t]) => `<comment ref="${k}" authorId="0"><text><r><rPr><sz val="10"/><rFont val="Calibri"/></rPr><t xml:space="preserve">${E(t)}</t></r></text></comment>`).join('')}</commentList></comments>`));
      x.parts.push({ name: `xl/drawings/vmlDrawing${n}.vml`, blob: new Blob([`<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><o:shapelayout v:ext="edit"><o:idmap v:ext="edit" data="${n}"/></o:shapelayout><v:shapetype id="_x0000_t202" coordsize="21600,21600" o:spt="202" path="m,l,21600r21600,l21600,xe"><v:stroke joinstyle="miter"/><v:path gradientshapeok="t" o:connecttype="rect"/></v:shapetype>${notes.map(([k], i) => { const [c, r] = refAt(k); return `<v:shape id="_x0000_s${n * 1024 + i + 1}" type="#_x0000_t202" style="position:absolute;margin-left:80pt;margin-top:2pt;width:144pt;height:72pt;z-index:${i + 1};visibility:hidden" fillcolor="#fff8d6" o:insetmode="auto"><v:fill color2="#fff8d6"/><v:shadow on="t" color="black" obscured="t"/><v:path o:connecttype="none"/><v:textbox style="mso-direction-alt:auto"><div style="text-align:left"></div></v:textbox><x:ClientData ObjectType="Note"><x:MoveWithCells/><x:SizeWithCells/><x:Anchor>${c + 1}, 15, ${r}, 2, ${c + 3}, 31, ${r + 4}, 9</x:Anchor><x:AutoFill>False</x:AutoFill><x:Row>${r}</x:Row><x:Column>${c}</x:Column></x:ClientData></v:shape>`; }).join('')}</xml>`]) });
      out.rels.push([`rN${n}`, 'comments', `../comments${n}.xml`], [`rV${n}`, 'vmlDrawing', `../drawings/vmlDrawing${n}.vml`]); x.types.push(`<Override PartName="/xl/comments${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.comments+xml"/>`); x.vml = true;
    }

    /* Charts: Excel's own, looking at the same cells. */
    if (sheet.charts?.length) {
      const n = x.si + 1, box = [], rel = [], A = 'http://schemas.openxmlformats.org/drawingml/2006/main', D = 'http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing';
      for (const [i, ch] of sheet.charts.entries()) {
        const o = SheetMarks.chart(ch, x.si); if (DocChart.empty(o)) continue;
        const id = ++x.count, [c, r] = refAt(ch.at), k = `rId${rel.length + 1}`; let { chart } = await DocChart.parts(o, 'Calibri');
        chart = this.point(chart, ch, x.names[x.si]);
        x.parts.push(Office.part(`xl/charts/chart${id}.xml`, chart)); x.types.push(`<Override PartName="/xl/charts/chart${id}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`);
        rel.push(`<Relationship Id="${k}" Type="${Office.R_NS}/chart" Target="../charts/chart${id}.xml"/>`);
        box.push(`<xdr:oneCellAnchor><xdr:from><xdr:col>${c}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${r}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from><xdr:ext cx="${Math.round((ch.w || 340) * 9525 * 1.15)}" cy="${Math.round((ch.h || 230) * 9525 * 1.15)}"/><xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${i + 2}" name="Chart ${i + 1}" descr="${E(DocChart.words(o).slice(0, 250))}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="${k}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:oneCellAnchor>`);
      }
      if (box.length) {
        x.parts.push(Office.part(`xl/drawings/drawing${n}.xml`, `<xdr:wsDr xmlns:xdr="${D}" xmlns:a="${A}" xmlns:r="${Office.R_NS}">${box.join('')}</xdr:wsDr>`), Office.part(`xl/drawings/_rels/drawing${n}.xml.rels`, `<Relationships xmlns="${Office.RELS_NS}">${rel.join('')}</Relationships>`));
        out.rels.push([`rD${n}`, 'drawing', `../drawings/drawing${n}.xml`]); x.types.push(`<Override PartName="/xl/drawings/drawing${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`);
      }
    }
    const has = k => out.rels.find(r => r[1] === k)?.[0];
    out.draw = (has('drawing') ? `<drawing r:id="${has('drawing')}"/>` : '') + (has('vmlDrawing') ? `<legacyDrawing r:id="${has('vmlDrawing')}"/>` : '');
    return out;
  },
  /** Points a chart at the cells of the sheet instead of a sheet of its own. */
  point(xml, ch, tab) {
    const b = SheetMarks.box(ch.on), T = `'${tab.replace(/'/g, "''")}'!`, head = ch.head !== 0 ? 1 : 0, wide = ch.flip ? b.r1 - b.r0 + 1 : b.c1 - b.c0 + 1, names = ch.names !== 0 && wide > 1 ? 1 : 0, use = SheetMarks.cols;
    const abs = (c, r) => `$${colName(c)}$${r + 1}`, span = (c0, r0, c1, r1) => Office.x(T + abs(c0, r0) + (c0 === c1 && r0 === r1 ? '' : ':' + abs(c1, r1)));
    const line = i => ch.flip ? span(b.c0 + head, b.r0 + i, b.c1, b.r0 + i) : span(b.c0 + i, b.r0 + head, b.c0 + i, b.r1), top = i => ch.flip ? span(b.c0, b.r0 + i, b.c0, b.r0 + i) : span(b.c0 + i, b.r0, b.c0 + i, b.r0);
    let n = 0;
    xml = xml.replace(/<c:externalData[\s\S]*?<\/c:externalData>/, '').replace(/<c:ser>[\s\S]*?<\/c:ser>/g, s => {
      const i = (use[n++] ?? n - 1) + names;
      s = s.replace(/<c:tx>[\s\S]*?<\/c:tx>/, t => head ? t.replace(/<c:f>[^<]*<\/c:f>/, `<c:f>${top(i)}</c:f>`) : '');
      s = s.replace(/<c:cat>[\s\S]*?<\/c:cat>/, t => names ? t.replace(/<c:f>[^<]*<\/c:f>/, `<c:f>${line(0)}</c:f>`) : '');
      return s.replace(/(<c:val><c:numRef><c:f>)[^<]*/, (_, a) => a + line(i));
    });
    return xml;
  },

  /* ================= reading one tab ================= */
  /**
   * @param s     the sheet being filled
   * @param x     { get(path), rels(path), looks: the workbook's rule looks, j }
   */
  read(s, el, path, x) {
    const R = XlsxRead, j = x.j, on = v => v === '1' || v === 'true', list = R.kids(R.kid(el, 'mergeCells'), 'mergeCell').map(m => m.getAttribute('ref')).filter(t => /^[A-Z]+\d+:[A-Z]+\d+$/.test(t || ''));
    if (list.length) s.joins = list.slice(0, 3000);
    const bits = q => (q || '').split(/\s+/).map(t => /^[A-Z]+\d+(:[A-Z]+\d+)?$/.test(t) ? t : (m => m ? `${m[1]}1:${m[2]}5000` : '')(/^([A-Z]+):([A-Z]+)$/.exec(t))).filter(Boolean).slice(0, 60);
    const plain = f => { f = String(f ?? '').trim(); if (/^"(?:[^"]|"")*"$/.test(f)) return f.slice(1, -1).replace(/""/g, '"'); if (readNumber(f) !== null) return f; return f ? '=' + f.replace(/_xlfn\.(_xlws\.)?/g, '') : ''; };

    const rules = [];
    for (const cf of R.kids(el, 'conditionalFormatting')) for (const q of R.kids(cf, 'cfRule')) {
      const a = k => q.getAttribute(k), F = R.kids(q, 'formula').map(f => f.textContent), at = bits(cf.getAttribute('sqref')), type = a('type'), look = x.dxf(a('dxfId')); let r = null;
      if (type === 'cellIs') { const k = { greaterThan: 'gt', lessThan: 'lt', between: 'between', equal: 'eq', notEqual: 'not' }[a('operator')]; if (k) r = { k, a: plain(F[0]), ...(k === 'between' && { b: plain(F[1]) }) }; else if (/OrEqual$/.test(a('operator') || '')) r = { k: 'f', a: `=AND(${at[0]?.split(':')[0]}<>"",${at[0]?.split(':')[0]}${a('operator')[0] === 'g' ? '>=' : '<='}${F[0]})` }; }
      else if (type === 'containsText' || type === 'notContainsText' || type === 'beginsWith') r = { k: { containsText: 'has', notContainsText: 'hasnt', beginsWith: 'starts' }[type], a: a('text') || '' };
      else if (type === 'containsBlanks') r = { k: 'empty' }; else if (type === 'notContainsBlanks') r = { k: 'filled' }; else if (type === 'duplicateValues') r = { k: 'dup' }; else if (type === 'uniqueValues') r = { k: 'uniq' };
      else if (type === 'top10' && !on(a('percent'))) r = { k: on(a('bottom')) ? 'low' : 'top', a: a('rank') || '10' }; else if (type === 'aboveAverage') r = { k: a('aboveAverage') === '0' ? 'below' : 'above' };
      else if (type === 'expression' && F[0]) {
        const f = F[0].replace(/\s/g, ''), m = /^AND\(ISNUMBER\((\w+)\),\1<(.+)\)$/.exec(f), soon = /^AND\(ISNUMBER\((\w+)\),\1>=TODAY\(\),\1<=TODAY\(\)\+(\d+)\)$/.exec(f);
        r = soon ? { k: 'soon', a: soon[2] } : /^AND\(ISNUMBER\((\w+)\),\1>366,\1<TODAY\(\)\)$/.test(f) ? { k: 'past' } : /^AND\(ISNUMBER\((\w+)\),INT\(\1\)=TODAY\(\)\)$/.test(f) ? { k: 'today' } : m && !m[2].includes(',') ? { k: 'lt', a: plain(m[2]) } : { k: 'f', a: plain(F[0].startsWith('"') ? '' : F[0]) || '=FALSE' };
      } else if (type === 'colorScale') { const p = R.all(q, 'color').map(x.colour).filter(Boolean); if (p.length > 1) r = { k: 'scale', p }; }
      else if (type === 'dataBar') { const c = x.colour(R.all(q, 'color')[0]); r = { k: 'bars', bg: !c ? '#9ADBC9' : [1, 3, 5].every(i => parseInt(c.slice(i, i + 2), 16) > 130) ? c : SheetMarks.mix(c, '#FFFFFF', .4) }; }
      if (!r) { j.rules++; continue; }
      if (r.k !== 'scale' && r.k !== 'bars') Object.assign(r, look);
      // A rule by formula is written for its first corner, so a second place needs it moved along.
      const base = at[0] && refAt(at[0].split(':')[0]);
      for (const [i, t] of at.entries()) { const p = refAt(t.split(':')[0]); rules.push([+a('priority') || 0, { ...r, on: t, ...(r.k === 'f' && i && { a: '=' + SheetParse.slide(r.a.slice(1), p[0] - base[0], p[1] - base[1]) }) }]); }
    }
    if (rules.length) s.rules = rules.sort((p, q) => p[0] - q[0]).map(p => p[1]).slice(0, 200);

    const checks = [];
    for (const d of R.kids(R.kid(el, 'dataValidations'), 'dataValidation')) {
      const type = d.getAttribute('type'), f1 = R.kid(d, 'formula1')?.textContent || '', f2 = R.kid(d, 'formula2')?.textContent || '', op = d.getAttribute('operator') || 'between'; let c = null;
      if (type === 'list') { const t = /^"([\s\S]*)"$/.exec(f1.trim()); c = t && /^true,false$/i.test(t[1]) ? { k: 'tick' } : { k: 'list', v: t ? t[1].replace(/""/g, '"').split(',').map(v => v.trim()).filter(Boolean) : '=' + f1.replace(/_xlfn\.(_xlws\.)?/g, '') }; }
      else {
        const k = { decimal: 'num', whole: 'whole', date: 'date', textLength: 'len' }[type]; if (!k) { if (type && type !== 'none') j.rules++; continue; }
        const v = t => { const n = readNumber(t); return n === null ? plain(t) : Math.abs(n) >= 1e15 || (k === 'date' && (n <= 1 || n >= 2958465)) || (k === 'len' && n === 32767) ? '' : k === 'date' ? SheetDate.show(n) : t; };
        if (op === 'between') c = { k, a: v(f1), b: v(f2) }; else if (op === 'greaterThanOrEqual') c = { k, a: v(f1) }; else if (op === 'lessThanOrEqual') c = { k, b: v(f1) }; else if (op === 'equal') c = { k, a: v(f1), b: v(f1) }; else if (k !== 'num' && /^-?\d+$/.test(f1) && op === 'greaterThan') c = { k, a: v(String(+f1 + 1)) }; else if (k !== 'num' && /^-?\d+$/.test(f1) && op === 'lessThan') c = { k, b: v(String(f1 - 1)) }; else { j.rules++; continue; }
        for (const q of ['a', 'b']) if (!c[q] || (k === 'len' && c[q] === '0' && !c.a)) delete c[q];
      }
      for (const t of bits(d.getAttribute('sqref'))) checks.push({ ...c, on: t });
    }
    if (checks.length) s.checks = checks.slice(0, 500);

    const rels = x.rels(path), sort = t => Object.values(rels).find(r => r.type.endsWith('/' + t))?.path, talk = x.get(sort('comments') || '');
    if (talk) for (const c of R.all(talk, 'comment')) { const t = R.say(R.kid(c, 'text')).replace(/\r/g, '').trim(), ref = c.getAttribute('ref'); if (t && ref) (s.notes ||= {})[ref] = t.slice(0, 2000); }
    const draw = sort('drawing'), D = draw && x.get(draw); if (D) this.charts(s, D, x, draw);
  },

  charts(s, D, x, path) {
    const R = XlsxRead, rels = x.rels(path);
    for (const box of [...D.children].filter(e => /Anchor$/.test(e.localName))) {
      const id = [...(R.all(box, 'chart')[0]?.attributes || [])].find(a => a.localName === 'id')?.value; if (!id) { if (R.all(box, 'pic').length) x.j.pics++; continue; }
      const root = x.get(rels[id]?.path || ''), got = root && DocChart.fromWord(root), spec = got && this.where(root, s.name); if (!spec) { x.j.charts++; continue; }
      const n = (e, k) => +(R.kid(e, k)?.textContent || 0), from = R.kid(box, 'from'), to = R.kid(box, 'to'), ext = R.kid(box, 'ext'), c = n(from, 'col'), r = n(from, 'row'); let w = 340, h = 230;
      if (ext) { w = ext.getAttribute('cx') / 9525; h = ext.getAttribute('cy') / 9525; } else if (to) { w = 0; for (let i = c; i < n(to, 'col'); i++) w += s.width[colName(i)] || 76; h = (n(to, 'row') - r) * 20; }
      (s.charts ||= []).push({ ...spec, k: got.o.k, t: got.o.t, u: got.o.u, p: got.o.p, v: got.o.v ? 1 : 0, at: refOf(c, r), w: Math.round(Math.min(760, Math.max(220, w / 1.15))), h: Math.round(Math.min(560, Math.max(160, h / 1.15))) });
    }
  },
  /** The one block of cells a chart looks at, or null when it looks here and there. */
  where(root, tab) {
    const R = XlsxRead, ref = e => { const f = e && R.all(e, 'f')[0]?.textContent || '', m = /^(?:'((?:[^']|'')+)'|([^!']+))!(\$?[A-Z]+\$?\d+(?::\$?[A-Z]+\$?\d+)?)$/.exec(f); if (!m || (m[1] || m[2]).replace(/''/g, "'").toLowerCase() !== tab.toLowerCase()) return null; return SheetMarks.box(m[3].replace(/\$/g, '')); };
    const sers = R.all(root, 'ser').map(e => ({ v: ref(R.kid(e, 'val')), c: ref(R.kid(e, 'cat')), t: ref(R.kid(e, 'tx')) })); if (!sers.length || sers.some(x => !x.v)) return null;
    const v0 = sers[0].v, flip = v0.r0 === v0.r1 && v0.c0 !== v0.c1 ? 1 : 0, [a, z, i] = flip ? ['c0', 'c1', 'r0'] : ['r0', 'r1', 'c0'];
    if (sers.some((x, k) => x.v[a] !== v0[a] || x.v[z] !== v0[z] || x.v[i] !== v0[i] + k)) return null;
    const names = sers[0].c && sers[0].c[i] === v0[i] - 1 && sers[0].c[a] === v0[a] ? 1 : 0, head = sers.every(x => x.t && x.t[a] === v0[a] - 1 && x.t[i] === x.v[i]) ? 1 : 0, last = sers[sers.length - 1].v;
    const box = flip ? { c0: v0.c0 - head, c1: v0.c1, r0: v0.r0 - names, r1: last.r1 } : { r0: v0.r0 - head, r1: v0.r1, c0: v0.c0 - names, c1: last.c1 };
    return { on: SheetMarks.name(box), ...(flip && { flip }), ...(!names && { names: 0 }), ...(!head && { head: 0 }) };
  },
  /** The look of a colour rule in the workbook's style list. */
  dxf(e, colour) {
    if (!e) return {};
    const R = XlsxRead, f = R.kid(e, 'font'), p = R.kid(R.kid(e, 'fill'), 'patternFill'), bg = colour(R.kid(p, 'bgColor')) || colour(R.kid(p, 'fgColor')), c = colour(R.kid(f, 'color')), b = R.kid(f, 'b');
    return { ...(bg && { bg }), ...(c && { c }), ...(b && b.getAttribute('val') !== '0' && { b: 1 }) };
  }
};
