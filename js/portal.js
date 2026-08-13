/* Fylunor — Portal Submission.
 *
 * Upload forms reject files for reasons they state badly: "file too large",
 * "invalid dimensions", "format not supported". This turns a portal's rules
 * into a list of checks, says which ones a file fails, and fixes the ones that
 * can be fixed — then checks the result again.
 *
 * THAT LAST STEP IS THE POINT. Fixing one requirement routinely breaks another:
 * compressing to 2 MB drops resolution below a minimum, converting to JPEG
 * loses the page count, resizing changes the aspect ratio. A tool that
 * optimised and declared success without re-reading its own output would be
 * lying about the thing the user came for. Every fix is followed by a fresh
 * analysis of the file that came out.
 *
 * WHAT IS MEASURED RATHER THAN ASSUMED
 * Dimensions come from decoding the image, colour mode from sampling its
 * pixels, page count and encryption from the PDF itself. DPI is the exception
 * and is treated honestly: it is only meaningful alongside a physical size, so
 * it is read from the file's own density tag (PNG pHYs, JPEG JFIF) when one
 * exists, and reported as "not recorded" when it does not — rather than
 * inventing 96 and calling it a fact.
 *
 * PRESETS ARE THE USER'S, NOT OURS
 * A saved requirement is a note about what some portal asked for. Fylunor does
 * not claim compatibility with any government or institutional portal, and the
 * examples that ship are named for what they contain — "Government upload, 2 MB
 * PDF" — never for a portal whose rules we have not verified and cannot keep up
 * to date.
 */

const PORTAL_ORIENTATIONS = ['portrait', 'landscape', 'square'];

const emptyRequirement = () => ({
  id: null,
  name: '',
  format: null,          // 'pdf' | 'jpg' | 'png' | null = any
  maxBytes: null,
  minBytes: null,
  width: null,           // exact pixel width, images only
  height: null,
  minWidth: null,
  minHeight: null,
  aspect: null,          // '1:1', '3:4' …
  minDpi: null,
  maxPages: null,
  minPages: null,
  orientation: null,     // portrait | landscape | square
  colour: null,          // 'colour' | 'grayscale'
  passwordAllowed: false,
  maxNameLength: null,
  notes: '',
  favourite: false
});

/* Shipped starting points. Named for what they require, never for a portal. */
const PORTAL_EXAMPLES = [
  { name: 'Government upload — 2 MB PDF', format: 'pdf', maxBytes: 2 * 1024 * 1024,
    maxPages: 10, passwordAllowed: false, notes: 'A common shape for Indian portal uploads.' },
  { name: 'Portal upload — 1 MB PDF', format: 'pdf', maxBytes: 1024 * 1024, passwordAllowed: false },
  { name: 'Passport-style photo', format: 'jpg', maxBytes: 200 * 1024,
    width: 600, height: 600, aspect: '1:1', notes: 'Square photograph, 600 x 600.' },
  { name: 'Signature image', format: 'jpg', maxBytes: 50 * 1024, minWidth: 300, minHeight: 80 },
  { name: 'Scanned document — grayscale', format: 'pdf', maxBytes: 5 * 1024 * 1024, colour: 'grayscale' }
];

const Portal = {

  /* ---------- reading the file ---------- */

  /** The file's own density tag, if it carries one. Null means "not recorded". */
  dpiOf(bytes) {
    const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);

    // PNG pHYs: pixels per metre, after the 8-byte signature.
    if (u[0] === 0x89 && u[1] === 0x50) {
      for (let i = 8; i < u.length - 12 && i < 4096;) {
        const len = (u[i] << 24) | (u[i + 1] << 16) | (u[i + 2] << 8) | u[i + 3];
        const tag = String.fromCharCode(u[i + 4], u[i + 5], u[i + 6], u[i + 7]);
        if (tag === 'pHYs') {
          const ppmX = (u[i + 8] << 24) | (u[i + 9] << 16) | (u[i + 10] << 8) | u[i + 11];
          const unit = u[i + 16];
          return unit === 1 && ppmX ? Math.round(ppmX * 0.0254) : null;
        }
        if (tag === 'IDAT') break;
        i += 12 + len;
      }
      return null;
    }

    // JPEG JFIF APP0: units 1 = dots per inch, 2 = per cm.
    if (u[0] === 0xFF && u[1] === 0xD8) {
      for (let i = 2; i < u.length - 4 && i < 4096;) {
        if (u[i] !== 0xFF) break;
        const marker = u[i + 1];
        const len = (u[i + 2] << 8) | u[i + 3];
        if (marker === 0xE0) {
          const unit = u[i + 11];
          const x = (u[i + 12] << 8) | u[i + 13];
          if (!x) return null;
          return unit === 1 ? x : unit === 2 ? Math.round(x * 2.54) : null;
        }
        if (marker === 0xDA) break;
        i += 2 + len;
      }
    }
    return null;
  },

  /** Is this image effectively grey? Sampled, not guessed from the format. */
  async isGrayscale(blob) {
    const bmp = await createImageBitmap(blob);
    try {
      const w = Math.min(bmp.width, 160), h = Math.min(bmp.height, 160);
      const oc = new OffscreenCanvas(w, h);
      const ctx = oc.getContext('2d');
      ctx.drawImage(bmp, 0, 0, w, h);
      const d = ctx.getImageData(0, 0, w, h).data;
      for (let i = 0; i < d.length; i += 4 * 7) {
        if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) > 12) return false;
      }
      return true;
    } finally { bmp.close?.(); }
  },

  /** Everything a check might need, read once. */
  async inspect(rec) {
    const facts = { kind: rec.kind, name: rec.name, bytes: rec.size || 0, ext: (rec.name.match(/\.([a-z0-9]+)$/i) || [,''])[1].toLowerCase() };

    if (rec.kind === 'image') {
      const blob = await Storage.blob(rec.id);
      const bmp = await createImageBitmap(blob);
      facts.width = bmp.width; facts.height = bmp.height;
      bmp.close?.();
      facts.orientation = facts.width === facts.height ? 'square'
        : facts.width > facts.height ? 'landscape' : 'portrait';
      facts.dpi = this.dpiOf(new Uint8Array(await blob.arrayBuffer()));
      facts.grayscale = await this.isGrayscale(blob);
      facts.format = facts.ext === 'png' ? 'png' : 'jpg';
      return facts;
    }

    if (['pdf', 'scan'].includes(rec.kind)) {
      const bytes = new Uint8Array(await Storage.bytes(rec.id));
      facts.format = 'pdf';
      facts.encrypted = PdfSec.isEncrypted(bytes);
      if (!facts.encrypted) {
        try {
          facts.pages = await PdfOps.pageCount(bytes);
          const sizes = await PdfView.pageSizes(bytes).catch(() => null);
          const first = sizes?.[0];
          if (first) {
            facts.pageWidth = Math.round(first.width);
            facts.pageHeight = Math.round(first.height);
            facts.orientation = first.width === first.height ? 'square'
              : first.width > first.height ? 'landscape' : 'portrait';
            facts.mixedSizes = sizes.some(p => Math.round(p.width) !== facts.pageWidth
                                            || Math.round(p.height) !== facts.pageHeight);
          }
        } catch { /* damaged; the checks report what they can */ }
      }
      return facts;
    }

    facts.format = null;
    return facts;
  },

  /* ---------- the checks ---------- */

  /**
   * Every requirement that was set, as a pass/fail with the numbers that
   * decided it. `fix` names a repair only where one genuinely exists — a check
   * with no fix says why rather than offering a button that cannot work.
   */
  checks(facts, req) {
    const out = [];
    const add = (id, label, ok, actual, required, fix = null, note = null) =>
      out.push({ id, label, ok, actual, required, fix, note });

    if (req.format) {
      const ok = facts.format === req.format;
      add('format', 'Format', ok, (facts.format || facts.ext || 'unknown').toUpperCase(),
          req.format.toUpperCase(), ok ? null : 'convert');
    }
    if (req.maxBytes) {
      const ok = facts.bytes <= req.maxBytes;
      add('maxSize', 'File size', ok, humanSize(facts.bytes), `at most ${humanSize(req.maxBytes)}`,
          ok ? null : 'shrink');
    }
    if (req.minBytes) {
      const ok = facts.bytes >= req.minBytes;
      add('minSize', 'File size', ok, humanSize(facts.bytes), `at least ${humanSize(req.minBytes)}`,
          null, ok ? null : 'A file cannot be padded to make it larger.');
    }
    if (req.width && req.height) {
      const ok = facts.width === req.width && facts.height === req.height;
      add('size', 'Dimensions', ok, facts.width ? `${facts.width} x ${facts.height} px` : 'not an image',
          `${req.width} x ${req.height} px`, ok || !facts.width ? null : 'resize');
    }
    if (req.minWidth || req.minHeight) {
      const ok = (facts.width || 0) >= (req.minWidth || 0) && (facts.height || 0) >= (req.minHeight || 0);
      add('minSize2', 'Minimum size', ok, facts.width ? `${facts.width} x ${facts.height} px` : 'not an image',
          `at least ${req.minWidth || 0} x ${req.minHeight || 0} px`, null,
          ok ? null : 'Enlarging an image does not add detail, so this is not fixed automatically.');
    }
    if (req.aspect && facts.width) {
      const [aw, ah] = req.aspect.split(':').map(Number);
      const want = aw / ah, got = facts.width / facts.height;
      const ok = Math.abs(want - got) < 0.02;
      add('aspect', 'Shape', ok, `${(got).toFixed(2)}:1`, `${req.aspect}`, ok ? null : 'crop');
    }
    if (req.minDpi) {
      if (facts.dpi == null) {
        add('dpi', 'Resolution', true, 'not recorded in the file', `${req.minDpi} DPI`, null,
            'DPI only means something next to a print size, and this file does not carry one. The pixel dimensions above are what a portal actually measures.');
      } else {
        const ok = facts.dpi >= req.minDpi;
        add('dpi', 'Resolution', ok, `${facts.dpi} DPI`, `at least ${req.minDpi} DPI`, null,
            ok ? null : 'Resolution is set when the file is made; it cannot be raised afterwards.');
      }
    }
    if (req.maxPages) {
      const ok = (facts.pages ?? 0) <= req.maxPages;
      add('maxPages', 'Pages', ok, facts.pages != null ? String(facts.pages) : 'unknown',
          `at most ${req.maxPages}`, null,
          ok ? null : 'Which pages to drop is your decision — use Export with a page range.');
    }
    if (req.minPages) {
      const ok = (facts.pages ?? 0) >= req.minPages;
      add('minPages', 'Pages', ok, facts.pages != null ? String(facts.pages) : 'unknown', `at least ${req.minPages}`);
    }
    if (req.orientation) {
      const ok = facts.orientation === req.orientation;
      add('orientation', 'Orientation', ok, facts.orientation || 'unknown', req.orientation,
          ok || facts.kind !== 'image' ? null : 'rotate');
    }
    if (req.colour) {
      const isGrey = facts.grayscale === true;
      const ok = req.colour === 'grayscale' ? isGrey : true;
      add('colour', 'Colour', ok, isGrey ? 'grayscale' : 'colour', req.colour,
          ok ? null : 'grayscale');
    }
    if (!req.passwordAllowed) {
      const ok = !facts.encrypted;
      add('password', 'Password', ok, facts.encrypted ? 'protected' : 'none', 'no password', null,
          ok ? null : 'Unlock it first — the password is yours, not ours to remove.');
    }
    if (req.maxNameLength) {
      const ok = facts.name.length <= req.maxNameLength;
      add('nameLength', 'File name', ok, `${facts.name.length} characters`,
          `at most ${req.maxNameLength}`, ok ? null : 'rename');
    }
    return out;
  },

  ready(checks) { return checks.every(c => c.ok); },
  fixable(checks) { return checks.filter(c => !c.ok && c.fix); },
  unfixable(checks) { return checks.filter(c => !c.ok && !c.fix); },

  /* ---------- fixing ---------- */

  /**
   * Apply every fix that can be applied, in an order that does not undo itself:
   * shape and size of the picture first, then colour, then format, and the byte
   * budget last — because compressing to a limit is the step everything else
   * would push back over.
   */
  async repair(rec, req, checks, onProgress) {
    const wanted = new Set(this.fixable(checks).map(c => c.fix));
    let blob = await Storage.blob(rec.id);
    let name = rec.name;
    let kind = rec.kind;

    if (rec.kind === 'image' && (wanted.has('resize') || wanted.has('crop') || wanted.has('rotate') || wanted.has('grayscale'))) {
      onProgress?.('Adjusting the picture');
      blob = await this.reshapeImage(blob, req, wanted);
    }

    if (wanted.has('convert') || (req.format === 'pdf' && kind === 'image')) {
      onProgress?.('Converting');
      if (req.format === 'pdf') {
        blob = await PdfOps.fromImages([blob]);
        kind = 'pdf';
      } else if (kind === 'image') {
        blob = await this.encodeImage(blob, req.format, 0.92);
      }
    }

    if (req.maxBytes && blob.size > req.maxBytes) {
      onProgress?.('Getting under the size limit');
      blob = await this.shrink(blob, kind, req, onProgress);
    }

    const ext = req.format === 'pdf' ? '.pdf' : req.format === 'png' ? '.png' : req.format === 'jpg' ? '.jpg' : (name.match(/\.[^.]+$/) || [''])[0];
    /* A distinct name, because this is a COPY and the original stays. Two files
       called the same thing in one folder is how the wrong one gets uploaded.
       The suffix is dropped rather than the name truncated when a length limit
       leaves no room for it — the portal's rule wins over our label. */
    let base = name.replace(/\.[^.]+$/, '');
    const suffix = ' (upload ready)';
    if (req.maxNameLength) {
      const room = Math.max(1, req.maxNameLength - ext.length);
      base = (base + suffix).length <= room ? base + suffix : base.slice(0, room);
    } else {
      base += suffix;
    }
    return { blob, name: base + ext, kind };
  },

  async reshapeImage(blob, req, wanted) {
    const bmp = await createImageBitmap(blob);
    try {
      let sw = bmp.width, sh = bmp.height, sx = 0, sy = 0;

      if (wanted.has('crop') && req.aspect) {
        const [aw, ah] = req.aspect.split(':').map(Number);
        const want = aw / ah;
        if (sw / sh > want) { const nw = Math.round(sh * want); sx = Math.round((sw - nw) / 2); sw = nw; }
        else { const nh = Math.round(sw / want); sy = Math.round((sh - nh) / 2); sh = nh; }
      }

      let dw = req.width || sw, dh = req.height || sh;
      if (!req.width && wanted.has('rotate')) { /* rotation handled by swapping below */ }

      const rotate = wanted.has('rotate');
      const oc = new OffscreenCanvas(rotate ? dh : dw, rotate ? dw : dh);
      const ctx = oc.getContext('2d');
      if (rotate) { ctx.translate(oc.width / 2, oc.height / 2); ctx.rotate(Math.PI / 2); ctx.translate(-dw / 2, -dh / 2); }
      ctx.drawImage(bmp, sx, sy, sw, sh, 0, 0, dw, dh);

      if (wanted.has('grayscale')) {
        const d = ctx.getImageData(0, 0, oc.width, oc.height);
        const px = d.data;
        for (let i = 0; i < px.length; i += 4) {
          const y = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2];
          px[i] = px[i + 1] = px[i + 2] = y;
        }
        ctx.putImageData(d, 0, 0);
      }
      return oc.convertToBlob({ type: req.format === 'png' ? 'image/png' : 'image/jpeg', quality: 0.92 });
    } finally { bmp.close?.(); }
  },

  async encodeImage(blob, format, quality) {
    const bmp = await createImageBitmap(blob);
    try {
      const oc = new OffscreenCanvas(bmp.width, bmp.height);
      oc.getContext('2d').drawImage(bmp, 0, 0);
      return oc.convertToBlob({ type: format === 'png' ? 'image/png' : 'image/jpeg', quality });
    } finally { bmp.close?.(); }
  },

  /** Down to the byte budget: PDFs through the existing search, images by quality. */
  async shrink(blob, kind, req, onProgress) {
    if (kind === 'pdf' || kind === 'scan') {
      const r = await PdfCompress.toTarget(new Uint8Array(await blob.arrayBuffer()), req.maxBytes,
        { onProgress: p => onProgress?.(p.stage) });
      return r.blob || blob;
    }
    // Images: step quality down, then dimensions, stopping as soon as it fits.
    const bmp = await createImageBitmap(blob);
    try {
      for (const scale of [1, 0.85, 0.7, 0.55, 0.4]) {
        for (const q of [0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3]) {
          const oc = new OffscreenCanvas(Math.round(bmp.width * scale), Math.round(bmp.height * scale));
          oc.getContext('2d').drawImage(bmp, 0, 0, oc.width, oc.height);
          const out = await oc.convertToBlob({ type: 'image/jpeg', quality: q });
          if (out.size <= req.maxBytes) return out;
        }
        // Fixed dimensions are a requirement in their own right; never trade
        // them away to win on size.
        if (req.width && req.height) break;
      }
      return blob;
    } finally { bmp.close?.(); }
  },

  /* ---------- presets ---------- */

  async listPresets() {
    const all = await Storage.tx(['templates'], 'readonly', t => t.getAll());
    return (all || []).filter(t => t.kind === 'portal')
      .map(t => ({ ...emptyRequirement(), ...JSON.parse(t.content || '{}'), id: t.id, name: t.name }))
      .sort((a, b) => (b.favourite ? 1 : 0) - (a.favourite ? 1 : 0) || a.name.localeCompare(b.name));
  },

  async savePreset(req) {
    const { id, name, ...rest } = req;
    const rec = await Storage.saveTemplate({
      id: id || undefined, name: name || 'Requirement', kind: 'portal',
      content: JSON.stringify(rest)
    });
    return { ...req, id: rec.id };
  },

  removePreset(id) { return Storage.removeTemplate(id); },

  /** The shipped examples, materialised once so they can be edited like any other. */
  async seedExamples() {
    if ((await this.listPresets()).length) return 0;
    for (const e of PORTAL_EXAMPLES) await this.savePreset({ ...emptyRequirement(), ...e });
    return PORTAL_EXAMPLES.length;
  }
};
