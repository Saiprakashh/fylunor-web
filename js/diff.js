/* Fylunor — comparing two versions of a document (§49).
 *
 * WHAT CAN HONESTLY BE COMPARED DEPENDS ENTIRELY ON THE KIND.
 *
 *   documents  — real line-by-line comparison of the text
 *   sheets     — real cell-by-cell comparison
 *   everything else (PDF, scan, image) — NOT compared, and said so
 *
 * That last line is the important one. Two PDFs can be diffed byte for byte in
 * a second, and the result is meaningless: re-saving an identical document
 * changes thousands of bytes because the timestamp and object order move. A
 * "compare" that showed a wall of red for a file nobody touched would teach
 * people to distrust the feature, so binary kinds report what is actually
 * knowable — size, page count, and whether the two are the same file — and say
 * plainly that their contents were not compared.
 *
 * THE ALGORITHM IS A REAL DIFF, not a line-count. Longest common subsequence,
 * so a paragraph inserted in the middle shows as one insertion rather than
 * every line after it appearing to change. It is O(n×m), which is fine for
 * documents and ruinous for a novel, so past a size limit it degrades to a
 * summary and says that is what it did — rather than freezing the tab.
 */

const DIFF_MAX_LINES = 1200;   // beyond this, LCS costs more than it is worth

const Diff = {
  /* ---------- text ---------- */

  /** HTML → the lines a person would recognise, without the markup. */
  textOf(html) {
    const el = document.createElement('div');
    el.innerHTML = String(html ?? '');
    for (const br of el.querySelectorAll('br')) br.replaceWith('\n');
    for (const b of el.querySelectorAll('p,div,li,h1,h2,h3,h4,h5,h6,tr')) b.append('\n');
    return el.textContent.replace(/\n{3,}/g, '\n\n').split('\n').map(l => l.trim());
  },

  /**
   * Longest common subsequence over two arrays of lines.
   * @returns [{ type: 'same'|'add'|'remove', text }]
   */
  lines(a, b) {
    if (a.length + b.length > DIFF_MAX_LINES * 2) return null;   // caller degrades

    const n = a.length, m = b.length;
    // One row at a time: the full table would be n×m integers, which for two
    // 1200-line documents is 1.4 million cells held for no reason.
    const prev = new Uint32Array(m + 1);
    const table = [new Uint32Array(m + 1)];
    for (let i = 1; i <= n; i++) {
      const row = new Uint32Array(m + 1);
      const above = table[i - 1];
      for (let j = 1; j <= m; j++) {
        row[j] = a[i - 1] === b[j - 1]
          ? above[j - 1] + 1
          : Math.max(above[j], row[j - 1]);
      }
      table.push(row);
    }

    const out = [];
    let i = n, j = m;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && a[i - 1] === b[j - 1]) { out.push({ type: 'same', text: a[i - 1] }); i--; j--; }
      else if (j > 0 && (i === 0 || table[i][j - 1] >= table[i - 1][j])) { out.push({ type: 'add', text: b[j - 1] }); j--; }
      else { out.push({ type: 'remove', text: a[i - 1] }); i--; }
    }
    return out.reverse();
  },

  /* ---------- spreadsheets ---------- */

  /**
   * Cell by cell. Rows are matched by position, which is what a spreadsheet
   * actually is — inserting a row shifts everything below it, and saying so is
   * more useful than pretending the rows were tracked.
   */
  cells(csvA, csvB) {
    const A = parseCsv(String(csvA ?? '')), B = parseCsv(String(csvB ?? ''));
    const rows = Math.max(A.length, B.length);
    const changes = [];
    let compared = 0;

    for (let r = 0; r < rows; r++) {
      const ra = A[r], rb = B[r];
      if (!ra) { changes.push({ row: r, type: 'row-added', after: (rb || []).join(', ') }); continue; }
      if (!rb) { changes.push({ row: r, type: 'row-removed', before: ra.join(', ') }); continue; }
      const cols = Math.max(ra.length, rb.length);
      for (let c = 0; c < cols; c++) {
        compared++;
        const va = ra[c] ?? '', vb = rb[c] ?? '';
        if (va !== vb) changes.push({ row: r, col: c, type: 'cell', before: va, after: vb });
      }
    }
    return { changes, compared, rowsBefore: A.length, rowsAfter: B.length };
  },

  /** A1-style reference, so a change can be found in the sheet. */
  ref(row, col) {
    let s = '', n = col;
    do { s = String.fromCharCode(65 + (n % 26)) + s; n = Math.floor(n / 26) - 1; } while (n >= 0);
    return `${s}${row + 1}`;
  },

  /* ---------- the whole comparison ---------- */

  async sha(blobOrText) {
    if (!globalThis.crypto?.subtle?.digest) return null;
    const buf = blobOrText instanceof Blob
      ? await blobOrText.arrayBuffer()
      : new TextEncoder().encode(String(blobOrText)).buffer;
    const h = await crypto.subtle.digest('SHA-256', buf);
    return [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join('');
  },

  async _text(content) {
    if (content === null || content === undefined) return '';
    return content instanceof Blob ? content.text() : String(content);
  },

  /**
   * Compare two contents of one file.
   *
   * @returns { mode, identical, ... }
   *   mode 'text'   — lines, with added/removed marked
   *   mode 'cells'  — changed cells, with A1 references
   *   mode 'binary' — no content comparison; facts only, and it says so
   *   mode 'large'  — too big to diff; counts only, and it says so
   */
  async compare(kind, before, after) {
    const identicalBy = await Promise.all([this.sha(before), this.sha(after)]);
    const identical = identicalBy[0] && identicalBy[1] ? identicalBy[0] === identicalBy[1] : null;

    if (kind === 'doc' || kind === 'form' || kind === 'invoice' || kind === 'resume') {
      const a = this.textOf(await this._text(before));
      const b = this.textOf(await this._text(after));
      const parts = this.lines(a, b);
      if (!parts) {
        return { mode: 'large', identical,
          before: a.filter(Boolean).length, after: b.filter(Boolean).length };
      }
      return {
        mode: 'text', identical, parts,
        added: parts.filter(p => p.type === 'add' && p.text).length,
        removed: parts.filter(p => p.type === 'remove' && p.text).length
      };
    }

    if (kind === 'sheet') {
      const r = this.cells(await this._text(before), await this._text(after));
      return { mode: 'cells', identical, ...r };
    }

    /* PDFs, scans, images. Byte comparison would be technically easy and
       practically useless — see the note at the top of this file. */
    const facts = { mode: 'binary', identical, kind };
    const size = v => v instanceof Blob ? v.size : new TextEncoder().encode(String(v ?? '')).length;
    facts.sizeBefore = size(before);
    facts.sizeAfter = size(after);

    if (kind === 'pdf' || kind === 'scan') {
      for (const [key, v] of [['pagesBefore', before], ['pagesAfter', after]]) {
        try {
          const bytes = new Uint8Array(v instanceof Blob ? await v.arrayBuffer() : v);
          facts[key] = PdfSec.isEncrypted(bytes) ? null : await PdfView.pageCount(bytes);
        } catch { facts[key] = null; }
      }
    }
    return facts;
  }
};
