/* Fylunor — Bulk Document Generation (§45).
 *
 * One letter, one spreadsheet, one document per row.
 *
 * A Layer-B composer: it reads a letter and a list and writes new documents. It
 * never alters either input.
 *
 * THE DATA SOURCE IS A SPREADSHEET ALREADY IN THE APP, and that is the whole
 * ingestion story. A sheet file's stored content IS CSV text, so reading one is
 * `parseCsv` on its bytes — the same parser the spreadsheet editor uses. A
 * second CSV path for "import a .csv here too" would be a second parser to keep
 * in step, and the app already turns a .csv into a sheet in one step
 * (Tools → CSV to spreadsheet).
 *
 * PLACEHOLDERS ARE {{Double Braced}}, deliberately not {single}. The batch
 * renamer already uses {name} and {date} for something else entirely, and one
 * syntax meaning two things in the same app is a support burden forever.
 *
 * VALUES ARE ESCAPED BEFORE THEY GO IN. The letter is HTML. A surname of
 * "O'Brien & Sons <Ltd>" dropped in raw would corrupt every document after it,
 * and a value containing a tag would be a script injection into a file the user
 * then shares. Every substitution is escaped, always, with no opt-out.
 *
 * A MISSING COLUMN STOPS THE RUN. If the letter says {{Amount}} and no column
 * is called Amount, this refuses to generate rather than producing two hundred
 * letters with a hole in them — or, worse, two hundred letters with the literal
 * text "{{Amount}}" where the number should be. Both failures are discovered
 * after sending. The error names the placeholder and what to do about it.
 */

const Merge = {
  /* Anything between double braces. The lazy quantifier stops "{{A}} and {{B}}"
     being read as one enormous field name. */
  FIELD_RE: /\{\{\s*([^{}]+?)\s*\}\}/g,

  /** Every distinct placeholder in the letter, in the order they appear. */
  fields(html) {
    const seen = new Map();
    for (const m of String(html || '').matchAll(this.FIELD_RE)) {
      const name = m[1].trim();
      if (name && !seen.has(name.toLowerCase())) seen.set(name.toLowerCase(), name);
    }
    return [...seen.values()];
  },

  /**
   * Read a spreadsheet file into headers and rows.
   *
   * The first row is the header row. Completely empty rows are dropped — a
   * trailing blank line in a CSV is punctuation, not a person, and generating
   * an empty letter for it is the classic mail-merge embarrassment.
   */
  async data(rec) {
    const blob = await Storage.blob(rec.id);
    if (!blob) throw new Error('That spreadsheet could not be read.');
    const rows = parseCsv(await blob.text());
    if (!rows.length) throw new Error('That spreadsheet is empty.');

    const headers = (rows[0] || []).map(h => String(h ?? '').trim());
    if (!headers.some(Boolean)) throw new Error('The first row has no column names in it.');

    const body = rows.slice(1).filter(r => r.some(c => String(c ?? '').trim() !== ''));
    return { headers, rows: body };
  },

  /**
   * Work out what maps to what, before anything is written.
   *
   * Matching is case-insensitive and ignores surrounding space, because people
   * type {{name}} for a column headed "Name" and being strict about it helps
   * nobody. Two columns that differ ONLY by case are reported as a clash rather
   * than silently resolved — picking one of them would be a coin toss the user
   * never sees.
   */
  plan(html, { headers, rows }) {
    const fields = this.fields(html);

    const byLower = new Map();
    const clashes = [];
    for (const h of headers) {
      if (!h) continue;
      const k = h.toLowerCase();
      if (byLower.has(k)) { if (!clashes.includes(h)) clashes.push(h); }
      else byLower.set(k, headers.indexOf(h));
    }

    const mapping = [];
    const unmatched = [];
    for (const f of fields) {
      const col = byLower.has(f.toLowerCase()) ? byLower.get(f.toLowerCase()) : -1;
      if (col === -1) unmatched.push(f);
      else mapping.push({ field: f, column: headers[col], index: col });
    }

    /* Blank cells are legitimate data, not an error — but a column that is
       empty for half the rows is worth seeing before three hundred documents
       are written, not after. */
    const blanks = mapping.map(m => ({
      field: m.field,
      empty: rows.filter(r => String(r[m.index] ?? '').trim() === '').length
    })).filter(b => b.empty > 0);

    return { fields, mapping, unmatched, clashes, blanks, count: rows.length };
  },

  /** One document's HTML. Values escaped, always. */
  render(html, row, mapping) {
    const byLower = new Map(mapping.map(m => [m.field.toLowerCase(), m.index]));
    return String(html).replace(this.FIELD_RE, (whole, raw) => {
      const i = byLower.get(String(raw).trim().toLowerCase());
      // Only a mapped field is substituted; an unmapped one is left alone so a
      // caller that skipped `plan` cannot silently blank it. run() refuses to
      // start in that state anyway.
      return i === undefined ? whole : esc(String(row[i] ?? '').trim());
    });
  },

  /** The name for one produced document, from the same {{field}} syntax. */
  nameFor(pattern, row, mapping, index) {
    const byLower = new Map(mapping.map(m => [m.field.toLowerCase(), m.index]));
    const text = String(pattern || 'Document').replace(this.FIELD_RE, (whole, raw) => {
      const i = byLower.get(String(raw).trim().toLowerCase());
      return i === undefined ? '' : String(row[i] ?? '').trim();
    });
    // Never an empty or path-bearing filename, however empty the row was.
    const safe = text.replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, ' ').trim();
    return safe || `Document ${index + 1}`;
  },

  /** A folder name no other folder is already using. */
  async folderName(wanted) {
    const taken = new Set((await Storage.listFolders()).map(d => String(d.name).toLowerCase()));
    const base = String(wanted || 'Generated documents').trim() || 'Generated documents';
    if (!taken.has(base.toLowerCase())) return base;
    for (let n = 2; n <= 999; n++) {
      if (!taken.has(`${base} (${n})`.toLowerCase())) return `${base} (${n})`;
    }
    return `${base} (${Date.now()})`;
  },

  /**
   * Generate the documents.
   *
   * @returns { folderId, folderName, made: [{ id, name }] }
   */
  async run({ html, page, data, plan, pattern, folderName }, onProgress) {
    if (plan.unmatched.length) {
      throw new Error(`The letter uses {{${plan.unmatched[0]}}}, and the spreadsheet has no column called that.`);
    }
    if (!plan.count) throw new Error('That spreadsheet has no rows under its headings.');

    /* Everything lands in its own folder. Two hundred letters loose in the file
       list would bury every other document the person owns, and undoing that by
       hand is far more work than the merge saved.

       The name is made distinct first: running the same merge twice otherwise
       leaves two folders with identical names and no way to tell which run is
       which — and the second run is usually the corrected one. */
    const folder = await Storage.saveFolder({ name: await this.folderName(folderName) });

    const made = [];
    for (const [i, row] of data.rows.entries()) {
      onProgress?.({ index: i, total: data.rows.length });
      const body = this.render(html, row, plan.mapping);
      /* No extension. Documents in this app carry none — `fileNameFor` adds the
         right one on the way out, and a doc's stored content is HTML, so
         ".docx" here would be both inconsistent and untrue. */
      const name = await uniqueName(this.nameFor(pattern, row, plan.mapping, i), folder.id);
      const rec = await Storage.save(
        { name, kind: 'doc', bucket: 'recent', folderId: folder.id, props: page ? { page } : {} }, body);
      made.push({ id: rec.id, name: rec.name });
    }

    return { folderId: folder.id, folderName: folder.name, made };
  }
};
