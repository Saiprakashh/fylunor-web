/* Fylunor — workflows.
 *
 * A workflow is a saved, ordered list of steps run over one file. Every step is
 * an operation the app already performs on its own; nothing here is a new
 * capability wearing a different hat, and nothing is offered that cannot
 * actually run.
 *
 * Two rules keep it honest:
 *   - Each step declares the kinds it accepts and the kind it produces, so the
 *     builder only ever offers a step that fits what the previous one leaves
 *     behind. A workflow that cannot run cannot be built.
 *   - Nothing here asks for a secret. Password-protecting a PDF is deliberately
 *     absent: storing the password with the workflow would undo the protection,
 *     and prompting mid-run would make an unattended sequence not unattended.
 */

/* Name for a file a step just produced.
 *
 * `extra` is a suffix, and some steps carry the extension inside it (to-pdf
 * passes '.pdf') while others pass nothing at all. Appending an extension
 * unconditionally gave "Scan.pdf.pdf"; appending none left the compressor's
 * output with no extension whatsoever. So: strip the old extension, apply the
 * suffix, and add the kind's extension only if the result still lacks one. */
const KIND_EXT = { pdf: '.pdf', scan: '.pdf', image: '.png' };

function splitName(name) {
  const dot = String(name).lastIndexOf('.');
  const looksLikeExt = dot > 0 && /^\.[a-z0-9]{1,5}$/i.test(String(name).slice(dot));
  return looksLikeExt
    ? { stem: String(name).slice(0, dot), ext: String(name).slice(dot) }
    : { stem: String(name), ext: '' };
}

/* `ext` overrides the extension the kind would imply. Needed where a kind does
   not settle the format on its own: an image step that re-encodes as JPEG has
   kind 'image', but KIND_EXT says .png, and a JPEG named .png is rejected by
   the stricter upload portals this app exists to satisfy. */
function producedName(current, kind, extra, ext) {
  let { stem } = splitName(current);
  const suffix = extra || '';

  /* Re-running the same action should not stack "(smaller) (smaller)". A step
     that already left its mark leaves it once. */
  if (suffix && !suffix.startsWith('.') && !stem.endsWith(suffix)) stem += suffix;
  else if (suffix.startsWith('.')) stem += suffix;

  const want = ext || KIND_EXT[kind];
  return !want || /\.[a-z0-9]{1,5}$/i.test(stem) ? stem : stem + want;
}

/**
 * A name nothing else in the same folder is using.
 *
 * Without this a batch that keeps originals produced pairs of files with
 * identical names — a signed copy sitting beside its source, both called
 * "Contract.pdf", with no way to tell which was which. The action suffixes make
 * that rare; this makes it impossible, including when the same action runs
 * twice or a file of that name already existed.
 */
async function uniqueName(name, folderId = null) {
  const taken = new Set(
    (await Storage.list())
      .filter(f => (f.folderId ?? null) === (folderId ?? null))
      .map(f => String(f.name).toLowerCase())
  );
  if (!taken.has(String(name).toLowerCase())) return name;

  const { stem, ext } = splitName(name);
  for (let n = 2; n <= 999; n++) {
    const candidate = `${stem} (${n})${ext}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  // A thousand of the same name is not a naming problem any more.
  return `${stem} (${Date.now()})${ext}`;
}

const WORKFLOW_STEPS = {
  'to-pdf': {
    label: 'Convert images to PDF',
    detail: 'Turns an image into a one-page PDF',
    accepts: ['image'], produces: 'pdf',
    async run(ctx) {
      const blob = await Storage.blob(ctx.id, 'image/png');
      const bytes = await ConvertOps.imagesToPdfBytes([blob]);
      return ctx.replace(new Blob([bytes], { type: 'application/pdf' }), 'pdf', '.pdf');
    }
  },

  'extract-text': {
    label: 'Extract text',
    detail: 'Reads the page with OCR and saves the text as a document',
    accepts: ['image', 'scan', 'pdf'], produces: 'doc',
    async run(ctx) {
      const pages = await OcrFlow.pagesFor(await Storage.get(ctx.id));
      if (!pages.length) throw new Error('nothing readable in that file');
      const cap = State.limit('ocrPages');
      const used = pages.slice(0, cap === Infinity ? pages.length : cap);
      const out = [];
      for (const p of used) out.push((await OCR.recognize(p)).text);
      const text = out.join('\n\n').trim();
      if (!text) throw new Error('no text found');
      const html = text.split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
      return ctx.branch(html, 'doc', ' — text');
    }
  },

  'compress': {
    label: 'Compress the PDF',
    detail: 'Makes the file smaller, keeping the text searchable',
    accepts: ['pdf', 'scan'], produces: 'pdf',
    async run(ctx) {
      const bytes = await Storage.bytes(ctx.id);
      if (PdfSec.isEncrypted(new Uint8Array(bytes))) throw new Error('the PDF is password protected');
      const info = await PdfCompress.analyse(new Uint8Array(bytes));
      // run() takes the preset object, not its id. Photo-heavy files gain
      // nothing from a lossless pass; text files gain a lot.
      const wanted = info.photographic || info.images ? 'balanced' : 'lossless';
      const preset = COMPRESS_PRESETS.find(p => p.id === wanted);
      const result = await PdfCompress.run(new Uint8Array(bytes), preset);
      // Never save a result that came out bigger — the same rule the standalone
      // compressor follows.
      if (!result?.blob || result.blob.size >= bytes.byteLength) {
        return { note: 'already as small as it gets' };
      }
      return ctx.replace(result.blob, ctx.kind, ' (smaller)');
    }
  },

  rename: {
    label: 'Rename',
    detail: 'Apply a naming pattern',
    accepts: '*', produces: null, needs: 'pattern',
    async run(ctx, pattern) {
      const rec = await Storage.get(ctx.id);
      const name = Batch.applyPattern(pattern, rec, ctx.index);
      if (!name) throw new Error('that pattern produced an empty name');
      await Storage.patch(ctx.id, { name });
      ctx.rename(name);
      return { note: `renamed to "${name}"` };
    }
  },

  'compress-to': {
    label: 'Compress to a size limit',
    detail: 'Best quality that stays under the limit',
    accepts: ['pdf', 'scan'], produces: 'pdf', needs: 'size',
    async run(ctx, target) {
      const bytes = new Uint8Array(await Storage.bytes(ctx.id));
      if (PdfSec.isEncrypted(bytes)) throw new Error('the PDF is password protected');
      const r = await PdfCompress.toTarget(bytes, target);
      if (!r.blob) return { note: `already under ${humanSize(target)}` };
      const out = await ctx.replace(r.blob, ctx.kind, ' (smaller)');
      // A miss is reported, not hidden behind a green tick.
      return r.ok ? out : { ...out, note: `could not reach ${humanSize(target)} — ${humanSize(r.size)} is the smallest it goes` };
    }
  },

  /* The image counterpart to 'compress-to'. Everything else here that shrinks a
     file only accepts PDFs, which left the batch workspace and the workflow
     builder with no way to make a photo smaller at all. */
  'shrink-image': {
    label: 'Shrink to a size limit',
    detail: 'Scales down and re-encodes until it fits',
    accepts: ['image'], produces: 'image', needs: 'size',
    async run(ctx, target) {
      const blob = await Storage.blob(ctx.id, 'image/png');
      if (!blob) throw new Error('that image could not be read');
      if (blob.size <= target) return { note: `already under ${humanSize(target)}` };

      const bmp = await createImageBitmap(blob);
      /* Scale first, then quality. Dropping resolution costs less visible
         detail than pushing JPEG quality into the artefact range, so the
         widest rung that fits wins rather than the first one that does. */
      let best = null;
      for (const edge of [2048, 1600, 1280, 1024, 800]) {
        const scale = Math.min(1, edge / Math.max(bmp.width, bmp.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(bmp.width * scale));
        c.height = Math.max(1, Math.round(bmp.height * scale));
        const g = c.getContext('2d');
        g.imageSmoothingEnabled = true;
        g.imageSmoothingQuality = 'high';
        g.drawImage(bmp, 0, 0, c.width, c.height);

        for (const q of [0.85, 0.7, 0.55]) {
          const out = await canvasBlob(c, 'image/jpeg', q);
          if (out && (!best || out.size < best.size)) best = out;
          if (out && out.size <= target) {
            c.width = c.height = 0;
            bmp.close?.();
            return ctx.replace(out, 'image', ' (small)', '.jpg');
          }
        }
        c.width = c.height = 0;
      }
      bmp.close?.();

      if (!best) throw new Error('that image could not be re-encoded');
      // Reported, not hidden behind a tick — same rule as 'compress-to'.
      const out = await ctx.replace(best, 'image', ' (small)', '.jpg');
      return { ...out, note: `could not reach ${humanSize(target)} — ${humanSize(best.size)} is the smallest it goes` };
    }
  },

  grayscale: {
    label: 'Convert to grayscale',
    detail: 'Removes colour — what most scan uploads want',
    accepts: ['pdf', 'scan'], produces: 'pdf',
    async run(ctx) {
      const bytes = new Uint8Array(await Storage.bytes(ctx.id));
      if (PdfSec.isEncrypted(bytes)) throw new Error('the PDF is password protected');
      const out = await ExportCentre.build(bytes, { format: 'pdf', quality: 'balanced', grayscale: true });
      return ctx.replace(out.files[0].blob, ctx.kind, ' (grey)');
    }
  },

  watermark: {
    label: 'Add a watermark',
    detail: 'Diagonal text across every page',
    accepts: ['pdf', 'scan'], produces: 'pdf', needs: 'text',
    async run(ctx, text) {
      const bytes = new Uint8Array(await Storage.bytes(ctx.id));
      if (PdfSec.isEncrypted(bytes)) throw new Error('the PDF is password protected');
      const out = await ExportCentre.build(bytes, { format: 'pdf', quality: 'max', watermark: text });
      return ctx.replace(out.files[0].blob, ctx.kind, ' (watermarked)');
    }
  },

  'tag': {
    label: 'Add a tag',
    detail: 'Labels the file so it can be found later',
    accepts: '*', produces: null, needs: 'tag',
    async run(ctx, arg) {
      const rec = await Storage.get(ctx.id);
      await Storage.setTags(ctx.id, [...(rec.tags || []), arg]);
      return { note: `tagged "${arg}"` };
    }
  },

  'move': {
    label: 'Move to a folder',
    detail: 'Files it away as the last step',
    accepts: '*', produces: null, needs: 'folder',
    async run(ctx, arg) {
      await Storage.moveToFolder(ctx.id, arg);
      return { note: `moved to ${State.folderById(arg)?.name || 'the folder'}` };
    }
  },

  'favourite': {
    label: 'Mark as favourite',
    detail: 'Stars the file',
    accepts: '*', produces: null,
    async run(ctx) {
      await Storage.setFavouriteMany([ctx.id], true);
      return { note: 'starred' };
    }
  }
};

/* =========================================================
   Conditions
   A step may carry a list of these. All of them must hold for that step to run
   on a given file; a step whose conditions fail is SKIPPED, not failed — the
   rest of the chain carries on. That distinction is the whole point: "compress
   it only if it is over 5 MB" should leave small files alone, not report an
   error for each one.
   ========================================================= */
const WORKFLOW_CONDITIONS = {
  'kind': {
    label: 'File type is', needs: 'kind',
    describe: v => `type is ${KIND_LABEL[v] || v}`,
    test: (rec, v) => rec.kind === v
  },
  'size-over': {
    label: 'Larger than', needs: 'size',
    describe: v => `larger than ${humanSize(v)}`,
    test: (rec, v) => (rec.size || 0) > v
  },
  'size-under': {
    label: 'Smaller than', needs: 'size',
    describe: v => `smaller than ${humanSize(v)}`,
    test: (rec, v) => (rec.size || 0) < v
  },
  'pages-over': {
    label: 'More pages than', needs: 'number',
    describe: v => `more than ${v} page${v === 1 ? '' : 's'}`,
    // Reads the file. pdf-lib counts pages without rendering anything.
    test: async (rec, v) => {
      if (!['pdf', 'scan'].includes(rec.kind)) return false;
      try { return (await PdfOps.pageCount(await Storage.bytes(rec.id))) > Number(v); }
      catch { return false; }
    }
  },
  'name-has': {
    label: 'Name contains', needs: 'text',
    describe: v => `name contains "${v}"`,
    test: (rec, v) => String(rec.name || '').toLowerCase().includes(String(v).toLowerCase())
  },
  'in-folder': {
    label: 'In folder', needs: 'folder',
    describe: v => `in ${State.folderById(v)?.name || 'that folder'}`,
    test: (rec, v) => rec.folderId === v
  },
  'tagged': {
    label: 'Has tag', needs: 'text',
    describe: v => `tagged "${v}"`,
    test: (rec, v) => (rec.tags || []).some(t => t.toLowerCase() === String(v).toLowerCase())
  },
  'favourite': {
    label: 'Is a favourite', needs: null,
    describe: () => 'is a favourite',
    test: rec => rec.favourite === true
  },
  'has-text': {
    label: 'Has extracted text', needs: null,
    describe: () => 'has text extracted',
    test: rec => Boolean(rec.props?.ocrText?.trim())
  },
  'not-backed-up': {
    label: 'Not backed up yet', needs: null,
    describe: () => 'is not backed up',
    test: rec => rec.backup !== 'synced'
  },
  'older-than': {
    label: 'Older than (days)', needs: 'number',
    describe: v => `older than ${v} day${Number(v) === 1 ? '' : 's'}`,
    test: (rec, v) => (Date.now() - (rec.createdAt || 0)) > Number(v) * 86400000
  }
};

const Conditions = {
  describe(list) {
    return (list || [])
      .map(c => WORKFLOW_CONDITIONS[c.id]?.describe(c.arg) || c.id)
      .join(' and ');
  },

  /** Every condition must hold. An unknown condition fails closed. */
  async all(list, rec) {
    for (const c of (list || [])) {
      const def = WORKFLOW_CONDITIONS[c.id];
      if (!def) return false;
      if (!(await def.test(rec, c.arg))) return false;
    }
    return true;
  }
};

/* Starting points that use only steps which exist and chains that validate —
   checked by a test, so a template can never ship broken. */
const WORKFLOW_TEMPLATES = [
  {
    id: 'images-to-pdf', name: 'Images to PDF, filed', startKind: 'image',
    detail: 'Convert each image to a PDF and tag it',
    steps: [{ id: 'to-pdf' }, { id: 'tag', arg: 'converted', argLabel: 'tag "converted"' }]
  },
  {
    id: 'shrink-big', name: 'Shrink the big ones', startKind: 'pdf',
    detail: 'Only touches PDFs over 5 MB, and gets them under 2 MB',
    steps: [{
      id: 'compress-to', arg: 2 * 1024 * 1024, argLabel: 'under 2 MB',
      when: [{ id: 'size-over', arg: 5 * 1024 * 1024 }]
    }]
  },
  {
    id: 'scan-to-text', name: 'Scan to searchable text', startKind: 'scan',
    detail: 'Read the page with OCR and keep the text as a document',
    steps: [{ id: 'extract-text' }, { id: 'tag', arg: 'text', argLabel: 'tag "text"' }]
  },
  {
    id: 'grey-and-shrink', name: 'Upload-ready scan', startKind: 'scan',
    detail: 'Grayscale, then under 1 MB — what most upload forms want',
    steps: [
      { id: 'grayscale' },
      { id: 'compress-to', arg: 1024 * 1024, argLabel: 'under 1 MB' }
    ]
  },
  {
    id: 'tidy-names', name: 'Number them in order', startKind: 'pdf',
    detail: 'Rename to a numbered pattern',
    steps: [{ id: 'rename', arg: '{name} {nn}', argLabel: '{name} {nn}' }]
  }
];

const Workflows = {
  /** Steps that can legally follow a file of this kind. */
  availableFor(kind) {
    return Object.entries(WORKFLOW_STEPS)
      .filter(([, s]) => s.accepts === '*' || s.accepts.includes(kind))
      .map(([id, s]) => ({ id, ...s }));
  },

  /** Walk a saved workflow to see what kind it ends on — and whether it runs. */
  validate(steps, startKind) {
    let kind = startKind;
    for (const [i, step] of steps.entries()) {
      const def = WORKFLOW_STEPS[step.id];
      if (!def) return { ok: false, at: i, reason: 'that step no longer exists' };
      if (def.accepts !== '*' && !def.accepts.includes(kind)) {
        return { ok: false, at: i, reason: `${def.label} cannot follow a ${KIND_LABEL[kind] || kind} file` };
      }
      if (def.produces) kind = def.produces;
    }
    return { ok: true, endsAs: kind };
  }

  /* There is deliberately no `run` here.
   *
   * One existed and nothing called it: `Batch.run` executes workflows, so that
   * pause, cancel, retry and progress behave for a saved workflow exactly as
   * they do for an ad-hoc batch. Two executors for one set of steps is one too
   * many, and the unused one was the worse of the pair — its context dropped
   * the file's folder and tags, which Batch's preserves.
   *
   * The steps themselves are very much alive: `BATCH_ACTIONS` spreads
   * WORKFLOW_STEPS, so every `run(ctx, arg)` below is reached through there. */
};

/* The convert flow builds its PDF inline; workflows need the bytes on their
   own, so the shared piece lives here. */
const ConvertOps = {
  async imagesToPdfBytes(blobs) {
    const { PDFDocument } = PDFLib;
    const pdf = await PDFDocument.create();
    for (const blob of blobs) {
      const buf = await blob.arrayBuffer();
      const bytes = new Uint8Array(buf);
      const isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
      const img = isPng ? await pdf.embedPng(buf) : await pdf.embedJpg(buf);
      const page = pdf.addPage([img.width, img.height]);
      page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
    }
    return pdf.save();
  }
};
