/* Fylunor — comparing two different files (§55).
 *
 * §49 compares one file with its own earlier version; this compares two files a
 * person picked. The engine is the same `Diff`, deliberately: one definition of
 * what "changed" means, not two that drift apart.
 *
 * WHAT IS NEW HERE IS PDFs.
 *
 * `Diff` refuses to compare PDF bytes, and it is right to: re-saving an
 * untouched document rewrites thousands of bytes as timestamps and object order
 * move, so a byte comparison reports that everything changed and means nothing.
 * But a PDF with a text layer has something honestly comparable inside it — the
 * text — and comparing that answers the question people actually ask, which is
 * "what does this one say that that one does not".
 *
 * SO THE LIMITS ARE STATED ON THE SCREEN, NOT BURIED HERE:
 *
 *   - Only the text is compared. A moved image, a changed colour, a different
 *     font or a shifted layout are invisible to this and are said to be.
 *   - A scanned PDF has no text layer, so there is nothing to compare until it
 *     has been through Extract. It says that rather than reporting "identical",
 *     which is what comparing two empty strings would otherwise produce — the
 *     most dangerous wrong answer this feature could give.
 *   - Page boundaries come from `PdfView.textPages`, not from splitting the
 *     joined string, because a blank line inside a page is indistinguishable
 *     from the separator between two pages.
 */

const Compare = {
  /** Kinds that can be compared with each other at all. */
  COMPARABLE: ['doc', 'sheet', 'pdf', 'scan'],

  can(rec) { return this.COMPARABLE.includes(rec.kind); },

  /**
   * Compare two records.
   *
   * @returns { mode, identical, ... } — shape varies by mode, and every mode
   *          carries enough to say plainly what was and was not looked at.
   */
  async run(a, b) {
    if (a.kind !== b.kind) {
      /* A PDF against a document is not a comparison anyone can act on: the
         same words laid out by two different programs differ everywhere. */
      return { mode: 'mismatch', kindA: a.kind, kindB: b.kind };
    }

    if (a.kind === 'doc')   return this.docs(a, b);
    if (a.kind === 'sheet') return this.sheets(a, b);
    return this.pdfs(a, b);
  },

  async text(rec) {
    const blob = await Storage.blob(rec.id);
    return blob ? blob.text() : '';
  },

  async docs(a, b) {
    const [ta, tb] = await Promise.all([this.text(a), this.text(b)]);
    const A = Diff.textOf(ta), B = Diff.textOf(tb);
    if (A.join('\n') === B.join('\n')) return { mode: 'text', identical: true };

    const parts = Diff.lines(A, B);
    if (!parts) return { mode: 'large', before: A.length, after: B.length };
    return {
      mode: 'text', identical: false, parts,
      added: parts.filter(p => p.type === 'add').length,
      removed: parts.filter(p => p.type === 'remove').length
    };
  },

  async sheets(a, b) {
    const [ta, tb] = await Promise.all([this.text(a), this.text(b)]);
    /* Diff.cells returns { changes, compared, rowsBefore, rowsAfter } — the
       list is a field on it, not the return value itself. */
    const { changes } = Diff.cells(ta, tb);
    return { mode: 'cells', identical: changes.length === 0, changes };
  },

  /**
   * Two PDFs, by their text layers, page by page.
   *
   * A page that exists in one and not the other is reported as an added or
   * removed page rather than diffed against nothing.
   */
  async pdfs(a, b) {
    const [ba, bb] = await Promise.all([
      Storage.blob(a.id, 'application/pdf'),
      Storage.blob(b.id, 'application/pdf')
    ]);
    if (!ba || !bb) return { mode: 'error', why: 'One of them has no contents stored.' };

    const [ua, ub] = await Promise.all([ba.arrayBuffer(), bb.arrayBuffer()]);
    let pagesA, pagesB;
    try {
      [pagesA, pagesB] = await Promise.all([
        PdfView.textPages(new Uint8Array(ua)),
        PdfView.textPages(new Uint8Array(ub))
      ]);
    } catch (err) {
      /* An encrypted PDF is the common case here, and "it could not be opened"
         is a better answer than a comparison of nothing. */
      return { mode: 'error', why: err?.message || 'One of them could not be opened.' };
    }

    const emptyA = pagesA.every(p => !p.trim());
    const emptyB = pagesB.every(p => !p.trim());
    if (emptyA || emptyB) {
      /* THE IMPORTANT BRANCH. Two scans both extract to nothing, and comparing
         nothing with nothing says "identical" — about two documents that could
         say entirely different things. */
      return {
        mode: 'notext',
        which: emptyA && emptyB ? 'both' : (emptyA ? 'first' : 'second'),
        pagesA: pagesA.length, pagesB: pagesB.length
      };
    }

    const pages = [];
    const n = Math.max(pagesA.length, pagesB.length);
    for (let i = 0; i < n; i++) {
      if (i >= pagesA.length) { pages.push({ page: i + 1, type: 'added' }); continue; }
      if (i >= pagesB.length) { pages.push({ page: i + 1, type: 'removed' }); continue; }

      const A = pagesA[i].split('\n').map(l => l.trim()).filter(Boolean);
      const B = pagesB[i].split('\n').map(l => l.trim()).filter(Boolean);
      if (A.join('\n') === B.join('\n')) { pages.push({ page: i + 1, type: 'same' }); continue; }

      const parts = Diff.lines(A, B);
      pages.push(parts
        ? { page: i + 1, type: 'changed', parts,
            added: parts.filter(p => p.type === 'add').length,
            removed: parts.filter(p => p.type === 'remove').length }
        : { page: i + 1, type: 'large', before: A.length, after: B.length });
    }

    return {
      mode: 'pdf',
      identical: pages.every(p => p.type === 'same'),
      pages, pagesA: pagesA.length, pagesB: pagesB.length
    };
  }
};
