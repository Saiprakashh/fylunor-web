/* Fylunor — Privacy Share.
 *
 * Making a copy of a document that is safe to hand to someone specific, without
 * touching the one you keep.
 *
 * THE ORIGINAL IS NEVER THE THING BEING EDITED
 * Every other tool here says that too, but it matters more in this one: the
 * whole point is a version with less in it, and a user who mistakes the copy
 * for the original has lost data permanently — redaction is irreversible by
 * design. So the two are named as separate things from the first screen, not
 * after the fact.
 *
 * THE ORDER IS FIXED, AND NOT ARBITRARY
 *
 *   redact ─→ metadata ─→ watermark ─→ flatten ─→ password
 *
 * Redaction goes first because it must act on the real content: rasterising or
 * re-encoding beforehand would leave it removing text from a picture of text.
 * The rest is one pass through the Export Centre, which already applies
 * metadata, watermark, flattening and password in an order that does not undo
 * itself — a watermark added after a size fix pushes the file back over it.
 *
 * WHAT IT INHERITS
 * `Redact.run` verifies its own output and throws rather than returning a file
 * where the text survived. Composing it means Privacy Share cannot quietly
 * produce a document that still says what it was asked to hide.
 */

const Privacy = {

  /**
   * One line, composed from whichever fields were filled.
   *
   * Deliberately one line: the Export Centre draws a single diagonal run, and
   * inventing a multi-line watermark here would mean a second implementation
   * of the same thing that could drift from it.
   */
  watermarkText({ recipient = '', purpose = '', includeDate = false, custom = '' } = {}) {
    if (custom.trim()) return custom.trim();
    const bits = [];
    if (recipient.trim()) bits.push(`FOR ${recipient.trim().toUpperCase()} ONLY`);
    if (purpose.trim()) bits.push(purpose.trim());
    if (includeDate) {
      bits.push(new Date().toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' }));
    }
    return bits.join(' · ');
  },

  /** What the copy will have done to it, in the words the result screen uses. */
  plan(opts) {
    const steps = [];
    if (opts.phrases?.length) steps.push(`Remove ${opts.phrases.length} piece${opts.phrases.length === 1 ? '' : 's'} of information`);
    if (opts.stripMetadata) steps.push('Strip metadata');
    const mark = this.watermarkText(opts.watermark);
    if (mark) steps.push(`Watermark “${mark}”`);
    if (opts.flatten) steps.push('Flatten so text cannot be selected or edited');
    if (opts.password) steps.push('Protect with a password');
    return steps;
  },

  /**
   * Build the sharing copy. Throws rather than returning something unsafe.
   */
  async build(rec, opts, onProgress) {
    let bytes = await ExportCentre.sourcePdf(rec);
    if (!bytes) throw new Error('That kind of file cannot be prepared for sharing yet.');

    const done = [];
    let redaction = null;

    if (opts.phrases?.length) {
      onProgress?.('Removing information');
      redaction = await Redact.run(bytes, opts.phrases, {
        mode: opts.redactMode || 'auto',
        onProgress: p => onProgress?.(p.stage)
      });
      if (!redaction.found) {
        throw new Error('None of that text appears in this document, so nothing was removed. Check the spelling, or remove it from the list.');
      }
      bytes = new Uint8Array(await redaction.blob.arrayBuffer());
      done.push(`removed ${redaction.found} occurrence${redaction.found === 1 ? '' : 's'} on page${redaction.pages.length === 1 ? '' : 's'} ${redaction.pages.join(', ')}`);
    }

    const mark = this.watermarkText(opts.watermark);
    const needsExport = opts.stripMetadata || mark || opts.password || opts.flatten;

    let blob = redaction?.blob || new Blob([bytes], { type: 'application/pdf' });

    if (needsExport) {
      onProgress?.('Preparing the copy');
      // 'max' leaves the page objects alone.
      const pass = async (b, o) => (await ExportCentre.build(b, { format: 'pdf', stripMetadata: opts.stripMetadata, quality: 'max', baseName: 'copy', ...o }, p => onProgress?.(p.stage))).files[0].blob;
      blob = opts.flatten && !mark ? blob : await pass(bytes, { watermark: mark, password: opts.flatten ? '' : opts.password || '' });
      /* Flat means that no word can be selected, so the pages become pictures with
         nothing behind them. The watermark goes on first, to be part of the picture,
         and the password last. */
      if (opts.flatten) {
        const flat = await PdfCut.photos(new Uint8Array(await blob.arrayBuffer()), { mute: true, say: async t => onProgress?.(t) });
        blob = await pass(new Uint8Array(flat.bytes), { password: opts.password || '' });
      }
      if (opts.stripMetadata) done.push('metadata stripped');
      if (mark) done.push(`watermarked “${mark}”`);
      if (opts.flatten) done.push('flattened');
      if (opts.password) done.push('password protected');
    }

    const base = String(rec.name || 'Document').replace(/\.[a-z0-9]+$/i, '');
    const label = opts.watermark?.recipient?.trim()
      ? ` (for ${opts.watermark.recipient.trim()})`
      : ' (sharing copy)';

    return { blob, name: `${base}${label}.pdf`, done, redaction };
  }
};
