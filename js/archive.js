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
 *   files/…           the documents, in their folders, as files any program opens
 *   fylunor/…         only when needed: what Fylunor wants to have them back as
 *                     they were, and the list of names, folders, tags and settings
 *
 * A document made in Fylunor is web text, a form or an invoice is JSON. Until v146
 * those went in as they were, without a file ending: no program knew them, this app
 * included. Now a document goes in as Word, a sheet as Excel, a form, invoice or
 * resume as PDF, and beside each lies the original it was made from. ArchiveBack
 * (below) brings a whole archive back, the older ones too.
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
  paths(files, folderName, names = null) {
    const seen = new Set();
    return files.map((f, i) => {
      const folder = f.folderId ? folderName(f.folderId) : '';
      const base = Zip.clean(`files/${folder ? `${folder}/` : ''}${names?.[i] || f.name}`);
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

  /** Made in Fylunor, and kept in a form only Fylunor reads. */
  OWN: { doc: 'html', sheet: 'csv', form: 'json', invoice: 'json', resume: 'json' },

  /** The ending a file should have, from its first bytes. */
  async ending(blob, kind) {
    const b = new Uint8Array(await blob.slice(0, 12).arrayBuffer()), s = String.fromCharCode(...b);
    if (s.startsWith('%PDF')) return 'pdf'; if (s.startsWith('\x89PNG')) return 'png'; if (s.startsWith('\xFF\xD8')) return 'jpg'; if (s.startsWith('GIF8')) return 'gif'; if (s.startsWith('RIFF') && s.slice(8, 12) === 'WEBP') return 'webp';
    if (s.startsWith('PK')) return { deck: 'pptx', doc: 'docx', sheet: 'xlsx' }[kind] || 'zip'; return kind === 'text' ? 'txt' : '';
  },

  /** One file as it leaves: { name, blob, own } where `own` says the original has to go beside it. */
  async leave(rec, blob) {
    if (!this.OWN[rec.kind] || rec.props?.preservedOriginal) {
      const end = /\.[a-z0-9]{1,8}$/i.test(rec.name) ? '' : await this.ending(blob, rec.kind);
      return { name: end ? `${rec.name}.${end}` : rec.name, blob, own: false };
    }
    const base = rec.kind === 'sheet' ? SheetOut.base(rec.name) : rec.name.replace(/\.(docx?|html?|json|pdf)$/i, ''), text = await blob.text(), pdf = b => ({ name: `${base}.pdf`, blob: new Blob([b], { type: 'application/pdf' }), own: true });
    try {
      if (rec.kind === 'sheet') return { name: `${base}.xlsx`, blob: (await SheetOut.make('xlsx', rec.name, text, rec.props?.formulas)).blob, own: true };
      if (rec.kind === 'doc') return { name: `${base}.docx`, blob: new Blob([await Office.docx(text, { title: base, page: rec.props?.page })], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), own: true };
      if (rec.kind === 'form') return pdf(await formToPdf(base, parseForm(text)));
      if (rec.kind === 'invoice') return pdf(await invoiceToPdf(parseInvoice(text)));
      return pdf(await resumeToPdf(parseResume(text)));
    } catch (err) {
      // It still goes in, as a page any browser shows or as plain text.
      console.warn('Kept in the archive as it is stored', rec.name, err);
      return rec.kind === 'doc' ? { name: `${base}.html`, blob: new Blob([`<!doctype html><meta charset="utf-8"><title>${esc(base)}</title>\n${text}`], { type: 'text/html' }), own: true } : { name: `${base}.${rec.kind === 'sheet' ? 'csv' : 'txt'}`, blob: new Blob([text], { type: 'text/plain' }), own: true };
    }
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

    const rows = [], back = [];
    const entries = [];
    const manifest = [];
    const sums = [];
    const unreadable = [];
    let hashed = 0;

    for (const [i, file] of included.entries()) {
      onProgress?.({ stage: 'Reading', index: i, total: included.length, name: file.name });

      const blob = await Storage.blob(file.id);
      /* A file whose bytes cannot be read is named in the report rather than
         dropped in silence — see the note on plan(). */
      if (!blob) { unreadable.push(file.name); continue; }

      /* The stored record, not the caller's. `State.files` is a projection
         that leaves out `createdAt`, so a manifest built from it would have
         printed an empty Created column for every row. Reading the record here
         also means this works the same whether it is handed view objects or
         real records. */
      const full = (await Storage.get(file.id)) || file;
      rows.push({ full, raw: blob, ...await this.leave(full, blob) });
    }

    /* Names are settled only now, because a name can change on the way out:
       "Letter" and "Letter.docx" both leave as Letter.docx. */
    const settled = this.paths(rows.map(r => r.full), naming, rows.map(r => r.name));
    for (const [i, { full, raw, blob, own }] of rows.entries()) {
      onProgress?.({ stage: 'Checking', index: i, total: rows.length, name: full.name });
      const { path } = settled[i];
      const at = own ? `fylunor/${String(i + 1).padStart(4, '0')}.${this.OWN[full.kind]}` : path;
      back.push({ id: full.id, name: full.name, kind: full.kind, at, folder: full.folderId ? naming(full.folderId) : '', tags: full.tags || [], favourite: full.favourite === true, created: full.createdAt || 0, updated: full.updatedAt || 0, props: full.props || {}, ...(full.thumb ? { thumb: full.thumb } : {}) });
      if (own) { const h = await this.sha256(await raw.arrayBuffer()); if (h) sums.push(`${h}  ${at}`); entries.push({ name: at, blob: raw }); }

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
    const complete = hashed === rows.length;
    const list = new Blob([JSON.stringify({ app: 'Fylunor', v: 1, made: stamp.toISOString(), files: back })], { type: 'application/json' });
    if (complete) sums.push(`${await this.sha256(await list.arrayBuffer())}  ${ArchiveBack.LIST}`);
    entries.push({ name: ArchiveBack.LIST, blob: list });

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
      '  files/         the documents, in their folders',
      '  MANIFEST.csv   one row per document, with its size, dates and tags',
      complete ? '  CHECKSUMS.txt  a SHA-256 for every file in here' : null,
      '  fylunor/       what Fylunor needs to bring everything back as it was',
      '',
      'What is in files/ are ordinary files, and you do not need Fylunor to',
      'open them. Documents made in Fylunor are saved as Word, spreadsheets as',
      'Excel, and forms, invoices and resumes as PDF. Everything else is byte',
      'for byte as it was.',
      '',
      'BRINGING IT BACK INTO FYLUNOR',
      '',
      'Choose Import in Fylunor, pick this ZIP file as it is, and tap',
      '"Bring everything back". Names, folders, tags and page settings come too.',
      'Templates, quick text and the Vault are not part of an archive.',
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

/* =========================================================
   Bringing an archive back

   An archive can come from anywhere, so nothing in it is believed: documents
   are cleaned as anything pasted is, the kind must be one this app has, and what
   is already here is never written over.
   ========================================================= */
const ArchiveBack = {
  LIST: 'fylunor/restore.json',
  HEAD: 'path,name,type,bytes,created,modified,tags,favourite,sha256',

  /** @param items from Packs.list. @returns { root, item, old } or null */
  find(items) {
    const full = x => (x.path ? `${x.path}/` : '') + x.name, by = (end, x) => full(x) === end || full(x).endsWith(`/${end}`);
    const now = items.find(x => by(this.LIST, x)); if (now) return { item: now, old: false, root: full(now).slice(0, -this.LIST.length) };
    const was = items.find(x => by('MANIFEST.csv', x)); if (!was) return null; const root = full(was).slice(0, -12);
    return items.some(x => full(x).startsWith(`${root}files/`)) ? { item: was, old: true, root } : null;
  },
  /** Is this ZIP one of ours? */
  async is(file) { try { return Boolean(await this.read(await Packs.list(file, 0xFFFF))); } catch { return false; } },

  /** What it holds: { root, old, files: [{ name, kind, item, … }] } or null. */
  async read(items) {
    const at = this.find(items); if (!at || at.item.locked) return null; const text = new TextDecoder().decode(await at.item.get()).replace(/^\uFEFF/, ''), map = new Map(items.map(x => [(x.path ? `${x.path}/` : '') + x.name, x]));
    const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', when = v => { const t = typeof v === 'number' ? v : Date.parse(v); return Number.isFinite(t) && t > 0 ? Math.min(t, Date.now()) : Date.now(); };
    let rows;
    if (at.old) {
      if (!text.startsWith(this.HEAD)) return null; const kind = Object.fromEntries(Object.entries(KIND_LABEL).map(([k, v]) => [v, k]));
      rows = parseCsv(text).slice(1).filter(r => r.length >= 8).map(([path, name, type, , created, updated, tags, fav]) => ({ at: path, name, kind: kind[type], created, updated, tags: tags ? tags.split(' ') : [], favourite: fav === 'yes', folder: path.split('/').slice(1, -1).join('/'), props: {} }));
    } else {
      let j; try { j = JSON.parse(text); } catch { return null; } if (j?.app !== 'Fylunor' || !Array.isArray(j.files)) return null; if (j.v > 1) throw new Error('This archive was made by a newer Fylunor. Update the app first.'); rows = j.files;
    }
    const files = rows.filter(r => r && typeof r === 'object' && Object.hasOwn(KIND_LABEL, r.kind)).map(r => ({ id: str(r.id, 80), name: str(r.name, 200) || 'Untitled', kind: r.kind, item: map.get(at.root + r.at), folder: str(r.folder, 120), tags: Array.isArray(r.tags) ? r.tags.filter(t => typeof t === 'string').slice(0, 50) : [], favourite: r.favourite === true, created: when(r.created), updated: when(r.updated), props: r.props && typeof r.props === 'object' && !Array.isArray(r.props) ? r.props : {}, thumb: /^data:image\/(png|jpeg|webp);base64,[\w+/=]+$/.test(r.thumb || '') && r.thumb.length < 4e5 ? r.thumb : null }));
    return files.length ? { root: at.root, old: at.old, files } : null;
  },

  /** What the app stores for one of them: { content, props }. */
  async made(f, old) {
    const bytes = await f.item.get(), blob = new Blob([bytes], { type: MIME[f.kind] || '' }), text = () => new TextDecoder().decode(bytes), props = { ...f.props };
    if (props.preservedOriginal) return { content: blob, props };
    if (old && (f.kind === 'doc' || f.kind === 'sheet' || f.kind === 'image')) {
      // An older archive does not say which files were kept as they came. Their names do.
      const known = /\.[a-z0-9]{1,8}$/i.test(f.name) && (Formats.canRead(f.name) || Formats.KEPT[Formats.ext(f.name)] || OpenFile.MEDIA.test(f.name) || OpenMore.RAW.test(f.name) || OpenFile.HEIC.test(f.name) || Packs.is(f.name));
      if (known && !(f.kind === 'sheet' && /\.csv$/i.test(f.name))) return { content: blob, props: { preservedOriginal: true, format: Formats.ext(f.name) } };
      if (f.kind === 'sheet') { const got = await Formats.read(new File([bytes], 'sheet.xlsx')); if (got.kind !== 'sheet') throw new Error('Not a spreadsheet'); return { content: got.content, props: got.page ? { page: got.page } : {} }; }
    }
    if (f.kind === 'doc') return { content: DocHtml.clean(text()), props, also: bytes };
    if (f.kind === 'form' || f.kind === 'invoice' || f.kind === 'resume') { const t = text(), j = JSON.parse(t); if (!j || typeof j !== 'object' || Array.isArray(j)) throw new Error('Not readable'); return { content: t, props }; }
    return { content: f.kind === 'sheet' || f.kind === 'text' ? text() : blob, props };
  },

  /**
   * Everything back into the workspace. Never replaces anything: what is here
   * already, with the same name and the same contents, is left alone.
   * @returns { back, here, missing: [names] }
   */
  async all(plan, onProgress, still = () => true) {
    const live = (await Storage.list()).filter(f => !f.vault), folders = new Map((await Storage.listFolders()).map(d => [d.name, d.id])), ids = new Map(), links = [], out = { back: 0, here: 0, missing: [] };
    const same = async (id, b) => { const a = new Uint8Array(await (await Storage.blob(id)).arrayBuffer()); return a.length === b.length && a.every((x, i) => x === b[i]); };
    for (const [i, f] of plan.files.entries()) {
      if (!still()) break; onProgress?.(i, plan.files.length, f.name);
      try {
        if (!f.item) throw new Error('Not in the archive'); const { content, props, also } = await this.made(f, plan.old), b = new Uint8Array(await new Blob([content]).arrayBuffer());
        let twin = null; for (const x of live) if (x.kind === f.kind && x.name === f.name && ((x.size === b.length && await same(x.id, b)) || (also && x.size === also.length && await same(x.id, also)))) { twin = x; break; }
        if (twin) { out.here++; ids.set(f.id, twin.id); continue; }
        let folderId = null; if (f.folder) { folderId = folders.get(f.folder); if (!folderId) { folderId = (await Storage.saveFolder({ name: f.folder })).id; folders.set(f.folder, folderId); } }
        // With an id of its own, so that Auto filing does not sort it again.
        const rec = await Storage.save({ id: Storage.newId(), name: f.name, kind: f.kind, bucket: 'recent', folderId, tags: f.tags, favourite: f.favourite, createdAt: f.created, thumb: f.thumb, props }, content);
        await Storage.patch(rec.id, { updatedAt: f.updated }, { silent: true }); ids.set(f.id, rec.id); if (props.convertedTo) links.push([rec.id, props]); out.back++;
      } catch (err) { console.warn('Could not bring back', f.name, err); if (err?.name === 'QuotaExceededError') throw new Error('There is no room left on this device.'); out.missing.push(f.name); }
    }
    // An original points at the copy made from it, which has a new id now.
    for (const [id, props] of links) { const { convertedTo, ...rest } = props, to = ids.get(convertedTo); const rec = await Storage.get(id); await Storage.patch(id, { props: to ? { ...rest, convertedTo: to } : rest, updatedAt: rec.updatedAt }, { silent: true }); }
    return out;
  },

  /** The same with a progress line, and what came of it. */
  async run(plan) {
    Sheet.open('<h2 id="sheet-title">Bringing everything back</h2><p class="sheet-sub" id="ab-say">Starting…</p><div class="ocr-bar" style="margin-top:var(--s5)"><i id="ab-bar" style="width:4%"></i></div><p class="tiny" style="margin-top:var(--s4)">Closing this stops it. What has come back so far stays.</p>');
    const here = Sheet.still(); let r;
    try { r = await this.all(plan, (i, n, name) => { const b = $('#ab-bar'), s = $('#ab-say'); if (b) b.style.width = `${Math.max(4, Math.round(i / n * 100))}%`; if (s) s.textContent = `${i + 1} of ${n}: ${name}`; }, here); }
    catch (err) { await Workspace.reload(); App.refresh(); if (here()) Sheet.close(); return toast(err.message); }
    await Workspace.reload(); App.refresh(); const s = (n, a) => `${n} file${n === 1 ? '' : 's'} ${n === 1 ? a[0] : a[1]}`;
    if (!here()) return toast(`Stopped. ${s(r.back, ['came back', 'came back'])}`);
    Sheet.open(`<h2 id="sheet-title">${r.back ? s(r.back, ['is back', 'are back']) : 'Nothing new to bring back'}</h2>
      <p class="sheet-sub">${r.here ? `${s(r.here, ['was', 'were'])} here already and stayed as ${r.here === 1 ? 'it is' : 'they are'}.` : 'They are in Files, with their names, folders and tags.'}</p>
      ${r.missing.length ? `<p class="dp-label">Could not be brought back</p><p class="tiny">${esc(r.missing.slice(0, 40).join(', '))}${r.missing.length > 40 ? ` and ${r.missing.length - 40} more` : ''}. They are still in the ZIP file.</p>` : ''}
      ${plan.old && r.back ? '<p class="tiny" style="margin-top:var(--s3)">This archive is from before version 147, which did not keep page settings such as paper, header and footer.</p>' : ''}
      <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Done</button>`);
  }
};
