/* Fylunor — structure in OCR output (§23).
 *
 * Tesseract returns words with pixel boxes. This turns that back into lines,
 * paragraphs, columns and tables, and then looks for the handful of fields a
 * receipt or invoice usually carries.
 *
 * THE LAYOUT WORK IS GEOMETRY, NOT GUESSWORK. Columns are found by looking for
 * a vertical band that no word crosses; a table by finding several consecutive
 * lines whose words start at the same x positions. Both are measurements of
 * where the ink actually is, and both fail visibly — a page with no such gap
 * simply has no columns detected, rather than being cut in a plausible-looking
 * wrong place.
 *
 * THE FIELD WORK IS PATTERN MATCHING, AND IS LABELLED AS SUCH. "Total" is the
 * LAST line saying total near a number that looks like money, with sub-totals
 * excluded. That is a rule, not comprehension, and its failure is easy to
 * reproduce: a receipt ending "Total savings 50.00" hands back 50, because that
 * line matches the rule and comes last. It also cannot tell a refund from a
 * charge. So every field comes back with the exact line it was read out of and
 * the rule that matched, and the UI asks the person to confirm rather than
 * filling anything in for them. §23 says never claim OCR is completely
 * accurate, and a field extractor presenting a number as fact would be doing
 * exactly that.
 */

const OcrStruct = {
  /* A word's vertical middle, used for deciding what shares a line. */
  _mid(w) { return (w.bbox.y0 + w.bbox.y1) / 2; },
  _height(w) { return Math.max(1, w.bbox.y1 - w.bbox.y0); },

  /**
   * Words → lines, in reading order.
   *
   * Two words share a line when their vertical spans overlap by more than half
   * the smaller one's height. Comparing midpoints alone breaks on a line that
   * mixes large and small type, which every receipt does.
   */
  lines(words) {
    const sorted = [...words].filter(w => w.bbox).sort((a, b) => this._mid(a) - this._mid(b));
    const out = [];

    for (const w of sorted) {
      const line = out[out.length - 1];
      if (line) {
        const overlap = Math.min(line.y1, w.bbox.y1) - Math.max(line.y0, w.bbox.y0);
        if (overlap > Math.min(line.y1 - line.y0, this._height(w)) * 0.5) {
          line.words.push(w);
          line.y0 = Math.min(line.y0, w.bbox.y0);
          line.y1 = Math.max(line.y1, w.bbox.y1);
          continue;
        }
      }
      out.push({ words: [w], y0: w.bbox.y0, y1: w.bbox.y1 });
    }

    for (const l of out) {
      l.words.sort((a, b) => a.bbox.x0 - b.bbox.x0);
      l.text = l.words.map(w => w.text).join(' ');
      l.x0 = Math.min(...l.words.map(w => w.bbox.x0));
      l.x1 = Math.max(...l.words.map(w => w.bbox.x1));
      l.height = l.y1 - l.y0;
    }
    return out;
  },

  /** The words of one line, cut where a wide gap stands between them. */
  apart(words) {
    const l = [...words].sort((a, b) => a.bbox.x0 - b.bbox.x0), out = [[l[0]]]; for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i]; if (b.bbox.x0 - a.bbox.x1 > Math.max(this._height(a), this._height(b)) * 1.25) out.push([b]); else out.at(-1).push(b); } return out;
  },

  /**
   * Vertical bands that no word crosses — the gutters between columns.
   *
   * Only counted when a gap runs the height of the text and is wider than a
   * typical space, because a page of short centred lines produces plenty of
   * accidental whitespace that is not a column boundary.
   */
  columns(words, pageWidth) {
    if (words.length < 30) return [];              // too little to be sure
    const width = pageWidth || Math.max(...words.map(w => w.bbox.x1));
    const step = Math.max(4, Math.round(width / 200));
    const occupied = new Uint8Array(Math.ceil(width / step) + 1);

    for (const w of words) {
      for (let x = Math.floor(w.bbox.x0 / step); x <= Math.ceil(w.bbox.x1 / step); x++) {
        if (x >= 0 && x < occupied.length) occupied[x] = 1;
      }
    }

    /* A gutter has to be wide. Typical word spacing is about a third of the
       line height; anything under twice that is spacing, not a column. */
    const typical = words.reduce((n, w) => n + this._height(w), 0) / words.length;
    const minGap = Math.max(step * 3, typical * 1.2);

    const gaps = [];
    let run = 0;
    for (let i = 0; i < occupied.length; i++) {
      if (!occupied[i]) { run++; continue; }
      if (run * step >= minGap) gaps.push({ from: (i - run) * step, to: i * step });
      run = 0;
    }
    // Whitespace running off the right edge is a margin, not a gutter.
    return gaps.filter(g => g.from > width * 0.08 && g.to < width * 0.92);
  },

  /**
   * Lines → paragraphs, split where the vertical gap grows.
   *
   * The threshold comes from the document's own line spacing rather than a
   * fixed number of pixels, because a scan's pixel scale depends entirely on
   * the resolution it was captured at.
   */
  /** Whether a line was ended on purpose, and the next one is a line of its own. */
  _apart(a, b, right) {
    const first = b.words.reduce((p, w) => (w.bbox.x0 < p.bbox.x0 ? w : p)).bbox;
    if (right - this._ends(a)[1] > (first.x1 - first.x0) + (b.y1 - b.y0)) return true;
    // Letters of another size: a title over the text.
    const tall = l => Math.max(0, ...l.words.filter(w => /[\p{Lu}bdfhklt\d]/u.test(w.text)).map(w => this._height(w))), x = tall(a), y = tall(b);
    if (x && y && Math.max(x, y) > Math.min(x, y) * 1.38) return true;
    // A short heading after a full sentence, and amounts one under another.
    return (b.words.length <= 3 && /[.!?:]$/.test(a.text) && /^\p{Lu}/u.test(b.text)) || (/\d[.,]\d\d$/.test(a.text) && /\d[.,]\d\d$/.test(b.text));
  },

  _ends(l) { return [Math.min(...l.words.map(w => w.bbox.x0)), Math.max(...l.words.map(w => w.bbox.x1))]; },

  paragraphs(lines) {
    if (!lines.length) return [];
    const gaps = [];
    for (let i = 1; i < lines.length; i++) gaps.push(lines[i].y0 - lines[i - 1].y1);
    const median = gaps.length ? [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)] : 0;
    const breakAt = Math.max(median * 1.8, 4);

    const paras = [[lines[0]]];
    for (let i = 1; i < lines.length; i++) {
      const gap = lines[i].y0 - lines[i - 1].y1;
      if (gap > breakAt) paras.push([lines[i]]);
      else paras[paras.length - 1].push(lines[i]);
    }
    /* Lines close together are not always one paragraph: the questions of a form
       and an address stand line by line. When the next word would have fitted on
       a line, the line was ended on purpose. */
    const out = [];
    for (const p of paras) {
      const right = Math.max(...p.map(l => this._ends(l)[1])); let part = [p[0]], near = false;
      for (let i = 1; i < p.length; i++) {
        if (this._apart(p[i - 1], p[i], right)) { out.push({ lines: part, near }); part = [p[i]]; near = true; } else part.push(p[i]);
      }
      out.push({ lines: part, near });
    }
    return out.map(p => ({ ...p, text: p.lines.map(l => l.text).join(' ') }));
  },

  /**
   * A table, if the page has one.
   *
   * Found by looking for runs of consecutive lines whose words begin at the
   * same x positions. Three columns over three rows is the smallest thing worth
   * calling a table; below that, alignment happens by chance.
   */
  /**
   * EVERY table on the page, in reading order.
   *
   * A page commonly carries more than one — a statement with a summary block
   * above the transactions, an invoice with line items above a totals block.
   * Returning only the longest run meant the other one silently became
   * paragraph text, and the loss was invisible: the document looked complete.
   */
  tables(lines, tolerance = 12) {
    const candidates = lines.filter(l => l.words.length >= 2);
    if (candidates.length < 3) return [];

    const starts = l => l.words.map(w => w.bbox.x0);
    const alike = (a, b) => {
      const A = starts(a), B = starts(b);
      if (Math.abs(A.length - B.length) > 1) return false;
      const n = Math.min(A.length, B.length);
      let hits = 0;
      for (let i = 0; i < n; i++) if (Math.abs(A[i] - B[i]) <= tolerance) hits++;
      return hits >= Math.max(2, Math.floor(n * 0.6));
    };

    const runs = [];
    let run = [candidates[0]];
    for (let i = 1; i < candidates.length; i++) {
      if (alike(candidates[i], run[run.length - 1])) run.push(candidates[i]);
      else { runs.push(run); run = [candidates[i]]; }
    }
    runs.push(run);

    return runs
      .filter(r => r.length >= 3 && Math.max(...r.map(l => l.words.length)) >= 2)
      .map(r => this._asTable(r));
  },

  /** The largest table on the page, or null. Kept for callers wanting just one. */
  table(lines, tolerance = 12) {
    const all = this.tables(lines, tolerance);
    if (!all.length) return null;
    return all.reduce((best, t) => (t.rows.length > best.rows.length ? t : best), all[0]);
  },

  _asTable(runLines) {
    const rows = runLines.map(l => {
      /* Words are grouped into cells by the gaps between them: within a cell
         words sit a space apart, between cells they sit much further. */
      const cells = [];
      let cell = [l.words[0]];
      for (let i = 1; i < l.words.length; i++) {
        const gap = l.words[i].bbox.x0 - l.words[i - 1].bbox.x1;
        if (gap > l.height * 1.2) { cells.push(cell); cell = [l.words[i]]; }
        else cell.push(l.words[i]);
      }
      cells.push(cell);
      return cells.map(c => c.map(w => w.text).join(' '));
    });

    return {
      rows,
      columns: Math.max(...runLines.map(l => l.words.length)),
      /* Whether the first row reads like column names: it carries no numbers
         while the rows under it do. Reported, never acted on — a table whose
         first row happens to be text is not thereby a header, and silently
         promoting it would relabel someone's data. */
      headerRow: this._looksLikeHeader(rows),
      top: runLines[0].y0,
      bottom: runLines[runLines.length - 1].y1,
      words: new Set(runLines.flatMap(l => l.words))
    };
  },

  /** A table whose lines were seen on the page: every word goes in the cell it stands in. */
  _asGrid(g, words) {
    const cx = w => (w.bbox.x0 + w.bbox.x1) / 2, cy = w => (w.bbox.y0 + w.bbox.y1) / 2, place = (list, v) => { for (let i = 0; i + 1 < list.length; i++) if (v >= list[i] && v < list[i + 1]) return i; return -1; };
    const cells = g.ys.slice(1).map(() => g.xs.slice(1).map(() => [])); for (const w of words) { const r = place(g.ys, cy(w)), c = place(g.xs, cx(w)); if (r < 0 || c < 0 || /^[|_~—–.,'‘’`-]$/.test(w.text) || !/[\p{L}\p{N}\p{M}₹$€£%✓✔✗*+-]/u.test(w.text)) continue; /* What is left of a printed line reads as a short, unsure mark right beside it. */ const edge = Math.min(Math.abs(w.bbox.x0 - g.xs[c]), Math.abs(w.bbox.x1 - g.xs[c + 1])); if (w.text.length < 3 && w.confidence < 60 && edge < 10) continue; cells[r][c].push(w); }
    let rows = cells.map(r => r.map(c => this.lines(c).map(l => l.text).join(' ').replace(/^[\s:;|=_~.,'‘’`]+(?=[\p{L}\p{N}₹$€£(+-])/u, '').replace(/^((?:[₹$€£]\s*)?\d{1,3}(?:[.,]\d{2,3})*[.,]\d{3})(\.\d{2})$/, (_, a, b) => a.replace(/\./g, ',') + b))); // an amount has one point: the marks before it were commas rows = rows.filter(r => r.some(Boolean)); if (rows.length < 2) return null;
    const keep = g.xs.slice(1).map((_, c) => rows.some(r => r[c])); rows = rows.map(r => r.filter((_, c) => keep[c])); if (rows[0].length < 2) return null;
    return { rows, columns: rows[0].length, headerRow: this._looksLikeHeader(rows), top: g.ys[0], bottom: g.ys[g.ys.length - 1], left: g.xs[0], right: g.xs[g.xs.length - 1] };
  },

  _looksLikeHeader(rows) {
    if (rows.length < 3) return false;
    const numeric = cells => cells.filter(c => /\d/.test(c)).length;
    const first = numeric(rows[0]);
    const rest = rows.slice(1, 6).reduce((n, r) => n + numeric(r), 0) / Math.min(5, rows.length - 1);
    return first === 0 && rest >= 1;
  },

  /* ---------- fields ----------
     Rules, stated as rules. Each match carries the line it came from so the
     person can see what it was read out of and correct it. */

  MONEY: /(?:[₹$€£]\s*)?(?:\d{1,3}(?:, ?\d{2,3})*, ?\d{3}|\d+)(?:\.\d{1,2})?/g,

  /**
   * The amount on a line, or null. An amount is taken whole or not at all: a
   * piece of one that was read badly ("61¢.66", "9l6.66") must never come back
   * as a smaller amount, and "3 450.00" could be two numbers or one.
   */
  _money(text) {
    const s = String(text), whole = [...s.matchAll(this.MONEY)].map(m => ({ m, before: s.slice(0, m.index), after: s.slice(m.index + m[0].length) }))
      .filter(o => (/(?:^|[\s:=(+*|-])$/.test(o.before) || /(?:^|[^\p{L}])(?:rs|inr|re)\.?$/iu.test(o.before)) && /^(?:$|[\s)*|=;:]|\/-|-|[.,](?:\s|$))/.test(o.after));
    const o = whole.find(x => /^[\s)*|=;:.,/-]*$/.test(x.after)) || whole.find(x => /\.\d\d$/.test(x.m[0])) || whole[0];
    if (!o || (/(?:^|\s)\d{1,3} $/.test(o.before) && /^\d{3}(?:\.|$)/.test(o.m[0]))) return null;
    const n = Number(o.m[0].replace(/[^\d.]/g, ''));
    return Number.isFinite(n) ? { raw: o.m[0].trim(), value: n } : null;
  },

  /**
   * Does the paper agree with itself? The sub total and the taxes named on it
   * are added up and held against the total.
   * @returns true when they make the total, false when they do not, null when
   *   the paper does not show enough to tell
   */
  sums(lines, total) {
    const of = re => lines.filter(l => re.test(l.text)).map(l => this._money(l.text)?.value), sub = of(/sub\s*-?\s*total/i).at(-1), tax = of(/\b(cgst|sgst|igst|utgst|cess|vat|service\s*(tax|charge))\b/i);
    if (total === undefined || sub === undefined || tax.some(v => v === undefined)) return null;
    return Math.abs(sub + tax.reduce((a, b) => a + b, 0) - total) <= 1; // shops round to the rupee
  },

  /**
   * Look for the fields a receipt or invoice usually carries.
   *
   * @returns [{ key, label, value, raw, from, why }]
   *   `from` is the line it was read out of, `why` the rule that matched.
   *   Nothing is returned with more confidence than a rule can carry.
   */
  fields(lines) {
    const found = [];
    const text = l => l.text;

    // Total: prefer an explicit "total" line, and the LAST one, since a
    // subtotal usually precedes the total it feeds.
    const totals = lines.filter(l => /\b(grand\s*total|total\s*(amount|due|payable)?|amount\s*(due|payable)|balance\s*due)\b/i.test(text(l)))
                        .filter(l => !/sub\s*-?\s*total/i.test(text(l)));
    for (const l of totals.slice(-1)) {
      const m = this._money(text(l));
      if (m) found.push({ key: 'total', label: 'Total', value: m.value, raw: m.raw,
        from: text(l), why: 'a line saying total, with an amount on it' });
    }

    // Any date, in the orders people actually write them.
    const dateRe = /\b(\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|\d{4}-\d{2}-\d{2}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{2,4})\b/;
    for (const l of lines) {
      const m = text(l).match(dateRe);
      if (m) { found.push({ key: 'date', label: 'Date', value: m[0], raw: m[0],
        from: text(l), why: 'text shaped like a date' }); break; }
    }

    // Invoice or bill number.
    for (const l of lines) {
      const m = text(l).match(/\b(?:invoice|bill|receipt)\s*(?:no\.?|number|#)\s*[:\-]?\s*([A-Za-z0-9\/\-]{2,})/i);
      if (m) { found.push({ key: 'number', label: 'Invoice number', value: m[1], raw: m[0],
        from: text(l), why: 'a line naming an invoice or bill number' }); break; }
    }

    // A GSTIN is a fixed 15-character shape, which makes it one of the few
    // things here that can be matched with real confidence.
    for (const l of lines) {
      const m = text(l).match(/\b\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]\b/);
      if (m) { found.push({ key: 'gstin', label: 'GSTIN', value: m[0], raw: m[0],
        from: text(l), why: 'text matching the 15-character GSTIN format' }); break; }
    }

    // Tax, where it is named.
    for (const l of lines) {
      if (!/\b(gst|vat|tax|cgst|sgst|igst)\b/i.test(text(l))) continue;
      const m = this._money(text(l));
      if (m) { found.push({ key: 'tax', label: 'Tax', value: m.value, raw: m.raw,
        from: text(l), why: 'a line naming a tax, with an amount on it' }); break; }
    }

    // The seller is usually the first substantial line on the page.
    const first = lines.find(l => l.text.trim().length > 3 && !dateRe.test(l.text));
    if (first) found.push({ key: 'from', label: 'From', value: first.text.trim(), raw: first.text.trim(),
      from: first.text, why: 'the first line on the page — often, not always, the seller' });

    return found;
  },

  /**
   * Everything at once, for one page.
   *
   * @param ocr  a result from OCR.recognize
   */
  analyse(ocr) {
    const words = (ocr?.words || []).filter(w => w.bbox);
    if (!words.length) return { lines: [], paragraphs: [], columns: [], tables: [], table: null, fields: [] };

    const lines = this.lines(words);
    const boxed = (ocr.grids || []).map(g => ({ g, t: this._asGrid(g, words) })).filter(x => x.t);
    const inBox = w => boxed.some(({ g }) => { const x = (w.bbox.x0 + w.bbox.x1) / 2, y = (w.bbox.y0 + w.bbox.y1) / 2; return x >= g.xs[0] && x <= g.xs[g.xs.length - 1] && y >= g.ys[0] && y <= g.ys[g.ys.length - 1]; });
    const rest = boxed.length ? this.lines(words.filter(w => !inBox(w))) : lines;
    const tables = [...boxed.map(x => x.t), ...this.tables(rest)].sort((a, b) => a.top - b.top);
    return {
      lines,
      paragraphs: this.paragraphs(rest),
      columns: this.columns(words, ocr.imageWidth),
      tables,
      /* The biggest one, for callers that want a single table. Derived from
         the list rather than measured again, so the two can never disagree. */
      table: tables.length
        ? tables.reduce((best, t) => (t.rows.length > best.rows.length ? t : best), tables[0])
        : null,
      fields: this.fields(lines)
    };
  },

  /**
   * Structured text: paragraphs kept together, every table rendered as one.
   *
   * IN THE ORDER THEY SIT ON THE PAGE. Emitting the tables first and the prose
   * after put an invoice's totals above its own address, and a statement's
   * transactions above the account they belonged to — a document that was
   * complete and still said the wrong thing. Both are placed by the y position
   * they were measured at, so the output reads down the page like the page.
   */
  toHtml(analysis) {
    return this.blocks(analysis).map(b => b.html).join('') || '<p>&nbsp;</p>';
  },

  /** The same, as { at, html, text, near }; near when it is only the next line and not a new paragraph. */
  blocks(analysis) {
    const tables = analysis.tables || (analysis.table ? [analysis.table] : []);
    const blocks = [];

    for (const t of tables) {
      const head = t.headerRow
        ? `<tr>${t.rows[0].map(c => `<th>${esc(c)}</th>`).join('')}</tr>`
        : '';
      const body = t.rows.slice(t.headerRow ? 1 : 0)
        .map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('');
      blocks.push({ at: t.top ?? 0, html: `<table>${head}${body}</table>`, text: t.rows.map(r => r.join('\t')).join('\n') });
    }

    /* A paragraph whose lines were already taken into a table would otherwise
       appear twice — once as rows, once as a run-on sentence underneath. */
    /* What stands beside a table is not in it: the bank details left of the totals. */
    const inTable = (l) => tables.some(t => t.words ? l.words.some(w => t.words.has(w)) : (l.y0 + l.y1) / 2 > (t.top ?? 0) - 1 && (l.y0 + l.y1) / 2 < (t.bottom ?? 0) + 1 && (t.left === undefined || ((l.x0 + l.x1) / 2 > t.left && (l.x0 + l.x1) / 2 < t.right)));

    /* Line by line: a paragraph can begin above a table and run on into it. */
    const loose = analysis.paragraphs.flatMap(p => {
      const parts = []; let open = null;
      for (const l of p.lines) { if (inTable(l)) { open = null; continue; } if (!open) parts.push(open = { lines: [], near: p.near && !parts.length }); open.lines.push(l); }
      return parts.map(x => ({ ...x, text: x.lines.map(l => l.text).join(' ') }));
    });
    for (const p of loose) {
      if (!p.text.trim()) continue;
      blocks.push({ at: p.lines[0].y0, html: `<p>${esc(p.text)}</p>`, text: p.text, near: p.near });
    }

    blocks.sort((a, b) => a.at - b.at);
    return blocks;
  },

  /**
   * One table that runs across several pages, joined back together.
   *
   * A six-page bank statement is one table, not six. Reading only page one
   * meant five pages of transactions became paragraph text; reading each page
   * separately would mean six spreadsheets. Pages are joined when they carry
   * the same number of columns, which is the measurable part of "it is the
   * same table" — and only ever in page order, so nothing is reordered.
   *
   * THE REPEATED HEADER IS DROPPED ONCE PER PAGE, and only when it is the SAME
   * row of text as the first page's. A continuation page that genuinely begins
   * with data keeps it.
   *
   * @param structures per-page results from analyse(), in page order
   * @returns [{ rows, columns, headerRow, pages }]
   */
  stitch(structures) {
    const out = [];
    const same = (a, b) => a.length === b.length &&
      a.every((v, i) => String(v).trim().toLowerCase() === String(b[i]).trim().toLowerCase());

    structures.forEach((s, page) => {
      for (const t of (s?.tables || [])) {
        /* A candidate is any earlier table with the same number of columns
           that was last seen on the PREVIOUS page — searched from the most
           recent backwards, not just the last one found.
           Taking only the last broke on the common shape it was meant to
           handle: a statement whose first page ends with an unrelated summary
           block. The summary became the last entry, matched nothing, and the
           statement's own continuation started a second table — so page one
           sat in one sheet and pages two onward in another.
           A table that ended two or more pages ago is NOT a candidate: it is
           finished, and joining it to a later one would interleave two
           documents. */
        const prev = [...out].reverse().find(p =>
          p.columns === t.columns && p.pages[p.pages.length - 1] === page - 1);

        if (prev) {
          const rows = (prev.headerRow && same(t.rows[0], prev.rows[0]))
            ? t.rows.slice(1)
            : t.rows;
          prev.rows.push(...rows);
          prev.pages.push(page);
        } else {
          out.push({
            rows: [...t.rows], columns: t.columns,
            headerRow: t.headerRow, pages: [page]
          });
        }
      }
    });

    return out;
  },

  /** A table as CSV, for the spreadsheet editor. */
  toCsv(table) {
    if (!table) return '';
    const width = Math.max(...table.rows.map(r => r.length));
    return table.rows.map(r => {
      // Nothing that was read off paper may turn into a formula.
      const cells = [...r, ...Array(width - r.length).fill('')].map(v => String(v ?? '').replace(/^[\s=@]+/, ''));
      return cells.map(v => /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v).join(',');
    }).join('\r\n');
  }
};
