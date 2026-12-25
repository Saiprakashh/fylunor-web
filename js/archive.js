/* Fylunor — Archive Builder (§51).
 *
 * A Layer-B composer: takes files and settings, produces one new file, never
 * writes over an input.
 *
 * NOT THE SAME THING AS THE BUNDLE BUILDER. A bundle is for sending — ordered,
 * with a cover page and page numbers, aimed at whoever receives it. An archive
 * is for KEEPING: the documents exactly as they are, plus enough written down
 * beside them that someone opening the zip in five years — or a different
 * person entirely — can tell what it holds and prove nothing has rotted.
 *
 * What goes in the zip:
 *
 *   README.txt        what this is, when it was made, how to check it
 *   MANIFEST.csv      one row per document: name, size, type, dates, tags, hash
 *   CHECKSUMS.txt     sha256sum format, so the standard tool verifies it
 *   files/…           the documents, in their folders, byte for byte
 *
 * THE CHECKSUM FILE IS NEVER A GUESS. `crypto.subtle` only exists in a secure
 * context, and Storage's shared `digestHex` quietly falls back to a much weaker
 * non-SHA hash when it is missing. That fallback is fine for its own job —
 * bucketing duplicate candidates that get byte-compared afterwards — but
 * writing it into a file called CHECKSUMS.txt under a "SHA-256" heading would
 * be a plain lie, and `sha256sum -c` would reject every line without saying
 * why. So this computes SHA-256 itself and, where it cannot, writes no checksum
 * file at all and says so in the README and on screen.
 */

const Archive = {
  /** Real SHA-256, or null. Never a substitute wearing its name. */
  async sha256(buf) {
    if (!globalThis.crypto?.subtle?.digest) return null;
    const h = await crypto.subtle.digest('SHA-256', buf);
    return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
  },

  available() { return Boolean(globalThis.crypto?.subtle?.digest); },

  /* One field of a CSV row. Quotes doubled, and anything with a comma, a quote
     or a newline is wrapped — a document called `Invoice, final.pdf` would
     otherwise split into two columns and shift every later field. */
  csv(value) {
    const s = value === null || value === undefined ? '' : String(value);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  },

  date(ms) {
    if (!ms) return '';
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? '' : d.toISOString();
  },

  /**
   * Which files an archive would actually contain, and what it must leave out.
   *
   * Returned rather than silently applied: an archive that quietly dropped
   * files would be worse than one that refused, because the gap only shows up
   * when the archive is the last copy left.
   */
  plan(files) {
    const live = files.filter(f => !f.deletedAt);
    return {
      included: live.filter(f => !f.vault),
      /* Vault files hold ciphertext with a per-file key. Packing them would put
         bytes in the zip that nothing in or out of this app can read, under
         names that suggest otherwise — and the point of the Vault is that its
         contents do not leave without being asked for. */
      vaultSkipped: live.filter(f => f.vault).length,
      trashedSkipped: files.length - live.length
    };
  },

  /**
   * Paths inside the archive, resolved to their final form up front.
   *
   * `Zip.write` de-duplicates colliding names itself, which would leave the
   * manifest naming a path the archive does not contain. Resolving collisions
   * here instead means the manifest, the checksums and the zip all agree,
   * because by the time Zip sees them there is nothing left to resolve.
   */
  paths(files, folderName) {
    const seen = new Set();
    return files.map(f => {
      const folder = f.folderId ? folderName(f.folderId) : '';
      // Sheets go in as Excel files, which keep the formulas and open anywhere.
      const name = f.kind === 'sheet' && !f.kept && !f.props?.preservedOriginal ? `${SheetOut.base(f.name)}.xlsx` : f.name;
      const base = Zip.clean(`files/${folder ? `${folder}/` : ''}${name}`);
      let path = base;
      if (seen.has(path.toLowerCase())) {
        const dot = base.lastIndexOf('.');
        const stem = dot > 0 ? base.slice(0, dot) : base;
        const ext = dot > 0 ? base.slice(dot) : '';
        let n = 2;
        while (seen.has(`${stem} (${n})${ext}`.toLowerCase())) n++;
        path = `${stem} (${n})${ext}`;
      }
      seen.add(path.toLowerCase());
      return { file: f, path };
    });
  },

  /**
   * Build the archive.
   *
   * @param files  file records to archive
   * @param opts   { title, note, folderName }
   * @returns { blob, name, count, hashed, vaultSkipped, unreadable }
   */
  async build(files, { title = 'Archive', note = '', folderName = null } = {}, onProgress) {
    const { included, vaultSkipped, trashedSkipped } = this.plan(files);
    if (!included.length) throw new Error('There are no files to archive.');

    /* Resolve folder names here rather than defaulting to "no folder". An
       earlier default of `() => ''` flattened the whole structure whenever a
       caller forgot to pass one, and then quietly renamed the resulting
       collisions — two documents that only differed by folder came out as
       "Degree.pdf" and "Degree (2).pdf" with nothing to say which was which.
       Looking the names up makes the correct behaviour the automatic one. */
    let naming = folderName;
    if (!naming) {
      const folders = new Map((await Storage.listFolders()).map(d => [d.id, d.name]));
      naming = id => folders.get(id) || '';
    }

    const rows = this.paths(included, naming);
    const entries = [];
    const manifest = [];
    const sums = [];
    const unreadable = [];
    let hashed = 0;

    for (const [i, { file, path }] of rows.entries()) {
      onProgress?.({ stage: 'Reading', index: i, total: rows.length, name: file.name });

      let blob = await Storage.blob(file.id);
      /* A file whose bytes cannot be read is named in the report rather than
         dropped in silence — see the note on plan(). */
      if (!blob) { unreadable.push(file.name); continue; }

      /* The stored record, not the caller's. `State.files` is a projection
         that leaves out `createdAt`, so a manifest built from it would have
         printed an empty Created column for every row. Reading the record here
         also means this works the same whether it is handed view objects or
         real records. */
      const full = (await Storage.get(file.id)) || file;

      if (full.kind === 'sheet' && !full.props?.preservedOriginal) blob = (await SheetOut.make('xlsx', full.name, await blob.text(), full.props?.formulas)).blob;

      const hash = await this.sha256(await blob.arrayBuffer());
      if (hash) { hashed++; sums.push(`${hash}  ${path}`); }

      entries.push({ name: path, blob });
      manifest.push([
        path, full.name, KIND_LABEL[full.kind] || full.kind, blob.size,
        this.date(full.createdAt), this.date(full.updatedAt),
        (full.tags || []).join(' '), full.favourite ? 'yes' : '',
        hash || ''
      ].map(v => this.csv(v)).join(','));
    }

    if (!entries.length) throw new Error('None of those files could be read.');

    const stamp = new Date();
    const complete = hashed === entries.length;

    entries.unshift({
      name: 'MANIFEST.csv',
      blob: new Blob([[
        'path,name,type,bytes,created,modified,tags,favourite,sha256',
        ...manifest
      ].join('\r\n')], { type: 'text/csv' })
    });

    /* Written only when every entry has a real SHA-256. A partial checksum file
       is the worst of both: `sha256sum -c` reports OK while saying nothing at
       all about the files it has no line for. */
    if (complete) {
      entries.unshift({
        name: 'CHECKSUMS.txt',
        // LF, and two spaces before the path — what sha256sum reads.
        blob: new Blob([`${sums.join('\n')}\n`], { type: 'text/plain' })
      });
    }

    entries.unshift({
      name: 'README.txt',
      blob: new Blob([this.readme({
        title, note, stamp, files: manifest.length,
        complete, vaultSkipped, trashedSkipped, unreadable
      })], { type: 'text/plain' })
    });

    const blob = await Zip.write(entries, {
      onProgress: p => onProgress?.({ ...p, stage: 'Packing' })
    });

    const name = `${Zip.clean(title) || 'Archive'} ${stamp.getFullYear()}-${
      String(stamp.getMonth() + 1).padStart(2, '0')}-${
      String(stamp.getDate()).padStart(2, '0')}.zip`;

    return { blob, name, count: manifest.length, hashed, complete, vaultSkipped, trashedSkipped, unreadable };
  },

  /* Plain text, addressed to whoever opens this without the app — which is the
     whole reason an archive is different from a backup. */
  readme({ title, note, stamp, files, complete, vaultSkipped, trashedSkipped, unreadable }) {
    const lines = [
      title,
      '='.repeat(title.length),
      '',
      `Created  ${stamp.toISOString()}`,
      `Contains ${files} document${files === 1 ? '' : 's'}`,
      ''
    ];

    if (note.trim()) lines.push(note.trim(), '');

    lines.push(
      'WHAT IS IN HERE',
      '',
      '  files/         the documents, exactly as they were, in their folders',
      '  MANIFEST.csv   one row per document, with its size, dates and tags',
      complete ? '  CHECKSUMS.txt  a SHA-256 for every document' : null,
      '',
      'These are ordinary files. You do not need Fylunor, or any other',
      'particular program, to open them.',
      ''
    );

    if (complete) {
      lines.push(
        'CHECKING NOTHING HAS CHANGED',
        '',
        'Unpack the archive, then from the folder this file is in run:',
        '',
        '    sha256sum -c CHECKSUMS.txt',
        '',
        'On macOS use `shasum -a 256 -c CHECKSUMS.txt`. Every line should say OK.',
        'A line that says FAILED means that document is not the one archived here.',
        ''
      );
    } else {
      lines.push(
        'NO CHECKSUMS',
        '',
        'This archive has no CHECKSUMS.txt. Checksums need a secure context',
        '(https, or localhost) and this device did not provide one, so rather',
        'than write hashes that look like SHA-256 without being it, none were',
        'written. The documents themselves are complete and unchanged.',
        ''
      );
    }

    if (vaultSkipped) {
      lines.push(
        `NOT INCLUDED: ${vaultSkipped} Vault file${vaultSkipped === 1 ? '' : 's'}`,
        '',
        'Files in the Vault are stored encrypted and were deliberately left out.',
        'Export them from the Vault yourself if you want them archived.',
        ''
      );
    }

    if (trashedSkipped) {
      lines.push(`NOT INCLUDED: ${trashedSkipped} file${trashedSkipped === 1 ? '' : 's'} in the trash.`, '');
    }

    if (unreadable.length) {
      lines.push(
        `COULD NOT BE READ: ${unreadable.length}`,
        '',
        ...unreadable.map(n => `  ${n}`),
        '',
        'These are named here rather than left out quietly. They are missing',
        'from files/ and from the manifest.',
        ''
      );
    }

    lines.push('Made with Fylunor · lyvorianstudio.co.in', '');
    /* Only the conditional entries are dropped — every '' in the list above is
       a blank line that is meant to be there. */
    return lines.filter(l => l !== null).join('\r\n');
  }
};
