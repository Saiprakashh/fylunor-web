/* Fylunor — sharing a file out to another app.
 *
 * One action, not one button per service. `navigator.share` opens the operating
 * system's own share sheet, which already lists WhatsApp, Telegram, Gmail,
 * Drive and everything else installed — and stays correct as those apps come
 * and go.
 *
 * Per-app buttons were considered and rejected. A wa.me or t.me link can only
 * carry TEXT, and Gmail's compose URL cannot attach a local file either, so a
 * "Share to WhatsApp" button would open WhatsApp with a message and no
 * document. That is a fake button wearing a real one's clothes.
 *
 * Nothing here uploads. The file is handed to the OS, which hands it to the app
 * the user picks; Fylunor never sees where it went.
 */

const Share = {
  /* Feature detection has to include the actual file — browsers advertise
     navigator.share while refusing files, and some refuse specific types. */
  canShare(file) {
    return Boolean(navigator.canShare && file && navigator.canShare({ files: [file] }));
  },

  /* Inside the Android app the page itself cannot share, but the app around it can. */
  get supported() { return Boolean(NativeFiles.sheet || (navigator.share && navigator.canShare)); },

  /**
   * What a recipient should actually receive.
   *
   * Forms, invoices and resumes are stored as Fylunor's own JSON, and a document as HTML,
   * neither of which is any use to anyone else — so they are rendered to PDF on the spot.
   * A spreadsheet goes as an Excel file. Everything else shares the bytes it has.
   */
  async payload(rec) {
    const bytes = await this.contentOf(rec);
    if (bytes === null) return null;

    const base = String(rec.name || 'Fylunor').replace(/\.[a-z0-9]+$/i, '');
    const asPdf = out => ({
      blob: new Blob([out], { type: 'application/pdf' }),
      filename: `${base}.pdf`,
      converted: true
    });

    if (!rec.props?.preservedOriginal) try {
      if (rec.kind === 'deck') return asPdf(await PptxOut.toPdf(typeof bytes === 'string' ? bytes : new Blob([bytes])));
      const text = typeof bytes === 'string' ? bytes : await new Blob([bytes]).text();
      if (rec.kind === 'sheet') { const out = await SheetOut.make('xlsx', base, text, rec.props?.formulas); return { blob: out.blob, filename: out.name, converted: true }; }
      if (rec.kind === 'doc') return asPdf(await DocPdf.build(text, rec.props?.page, base));
      if (rec.kind === 'form') {
        const d = parseForm(text);
        return asPdf(await formToPdf(base, d));
      }
      if (rec.kind === 'invoice') return asPdf(await invoiceToPdf(parseInvoice(text)));
      if (rec.kind === 'resume') return asPdf(await resumeToPdf(parseResume(text)));
    } catch (err) {
      console.warn('Could not render to PDF for sharing', err);
      return null;
    }

    const blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type: MIME[rec.kind] || 'application/octet-stream' });
    return { blob, filename: fileNameFor(rec), converted: false };
  },

  /** Vault files are encrypted at rest, so they have to be opened first. */
  async contentOf(rec) {
    if (rec.vault) return Vault.bytesOf(rec.id);
    return Storage.content(rec.id);
  },

  async file(rec) {
    if (!rec) return;

    if (rec.vault) {
      /* Refuse before asking. Prompting "share out of the Vault?" and only then
         admitting it is locked wastes the decision, and the generic
         "Nothing to share" that followed named the wrong reason. */
      if (Vault.isLocked) return toast('Unlock the Vault to share this file');

      /* Sharing a vault file takes it out of the protection it was put in for.
         That deserves a question, not a silent decrypt-and-send. */
      const yes = await Dialog.confirm({
        title: `Share "${rec.name}" out of the Vault?`,
        message: 'It leaves encrypted storage and goes to whichever app you pick, unencrypted. The copy in your Vault stays as it is.',
        ok: 'Share anyway', danger: true
      });
      if (!yes) return;
    }

    const payload = await this.payload(rec);
    if (!payload) return toast('Nothing to share');

    return this.send(payload.blob, payload.filename);
  },

  /** Hand finished bytes to the share sheet, whichever one this device has. */
  async send(blob, filename) {
    if (NativeFiles.sheet) {
      try { return await NativeFiles.share(blob, filename); }
      catch (err) { console.warn('Share failed', err); return downloadBlob(blob, filename); }
    }
    const file = new File([blob], filename, { type: blob.type });

    if (!this.canShare(file)) {
      // No share sheet here — downloading is the honest fallback, and the
      // message says why rather than leaving a button that did nothing.
      downloadBlob(blob, filename);
      return toast('Sharing is not available in this browser — downloaded instead');
    }

    try {
      await navigator.share({ files: [file], title: filename });
      // No success toast: the OS sheet is its own confirmation, and Fylunor
      // cannot tell whether the user actually sent it or backed out.
    } catch (err) {
      // AbortError just means the user closed the sheet. Not a failure.
      if (err?.name === 'AbortError') return;
      console.warn('Share failed', err);
      downloadBlob(blob, filename);
      toast('Could not open the share sheet — downloaded instead');
    }
  }
};
