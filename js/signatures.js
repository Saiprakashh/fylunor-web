/* Fylunor — signature profiles, placement presets and bulk signing.
 *
 * Three things Pro adds to signing, none of which need a page rendered on
 * screen: several named signatures instead of an anonymous pile, a saved
 * placement so the same corner and size can be reused without dragging, and
 * applying both to many PDFs at once. Stamping a signature onto a page is
 * pdf-lib work — embed the image, draw it — so bulk signing runs regardless of
 * whether a page can be displayed.
 *
 * It also fixes something that was quietly broken. Signatures were stored as
 * loose blobs under a made-up owner (`__signatures::sig0`), and the storage
 * cleaner walks the blob store looking for keys whose owner is not a real file.
 * It found them, called them stranded, and offered to erase them under a dialog
 * promising this "affects nothing you can see". Signatures now have records of
 * their own, so the cleaner can tell a live one from a dead one — and dead ones
 * are still worth collecting, which it can now do correctly.
 */

const SIG_STORE = '__signatures';

const Signatures = {
  newId: () => 's_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),

  blobKey(id) { return Storage.auxKey(SIG_STORE, id); },

  /* ---------- profiles ---------- */

  async list() {
    const all = await Storage.tx(['signatures'], 'readonly', s => s.getAll());
    return (all || []).sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0) || a.createdAt - b.createdAt);
  },

  get(id) { return Storage.tx(['signatures'], 'readonly', s => s.get(id)); },

  blob(id) { return Storage.tx(['blobs'], 'readonly', b => b.get(this.blobKey(id))); },

  async save(blob, { name = '', source = 'drawn', isDefault = false } = {}) {
    const rec = {
      id: this.newId(),
      name: name.trim() || `Signature ${(await this.list()).length + 1}`,
      source,
      isDefault,
      createdAt: Date.now()
    };
    await Storage.tx(['signatures', 'blobs'], 'readwrite', (s, b) => {
      s.put(rec);
      b.put(blob, this.blobKey(rec.id));
    });
    if (isDefault) await this.setDefault(rec.id);
    return rec;
  },

  async rename(id, name) {
    const rec = await this.get(id);
    if (!rec) return null;
    const next = { ...rec, name: name.trim() || rec.name };
    await Storage.tx(['signatures'], 'readwrite', s => s.put(next));
    return next;
  },

  /** Exactly one default, enforced on write rather than assumed. */
  async setDefault(id) {
    const all = await this.list();
    await Storage.tx(['signatures'], 'readwrite', s => {
      all.forEach(r => s.put({ ...r, isDefault: r.id === id }));
    });
  },

  async defaultProfile() {
    const all = await this.list();
    return all.find(s => s.isDefault) || all[0] || null;
  },

  async remove(id) {
    await Storage.tx(['signatures', 'blobs'], 'readwrite', (s, b) => {
      s.delete(id);
      b.delete(this.blobKey(id));
    });
    const left = await this.list();
    if (left.length && !left.some(s => s.isDefault)) await this.setDefault(left[0].id);
  },

  /**
   * Adopt signatures saved before they had records.
   *
   * The old code wrote `__signatures::sig0`, `sig1` and so on with nothing to
   * describe them. Those blobs are somebody's actual signature; dropping them on
   * upgrade — or leaving them for the storage cleaner to collect — would be
   * throwing away their work. Run once at startup; it is a no-op afterwards.
   */
  async adoptLegacy() {
    const keys = await Storage.listAux(SIG_STORE);
    const legacy = keys.filter(k => /::sig\d+$/.test(k));
    if (!legacy.length) return 0;

    let adopted = 0;
    for (const key of legacy) {
      const blob = await Storage.tx(['blobs'], 'readonly', b => b.get(key));
      if (!blob) continue;
      await this.save(blob, { name: `Signature ${adopted + 1}`, source: 'drawn' });
      await Storage.tx(['blobs'], 'readwrite', b => b.delete(key));
      adopted++;
    }
    if (adopted) {
      const all = await this.list();
      if (!all.some(s => s.isDefault)) await this.setDefault(all[0].id);
    }
    return adopted;
  },

  /* ---------- placement presets ---------- */

  /* Fractions of the page, not points: a preset saved on A4 has to mean the
     same thing on Letter, and "20mm from the right" does not survive that. */
  DEFAULT_PLACEMENT: {
    corner: 'bottom-right',   // bottom-right | bottom-left | top-right | top-left
    widthPct: 0.28,           // of page width
    marginPct: 0.06,          // from each edge
    page: 'last'              // last | first | all
  },

  placements() {
    return State.data.signaturePlacements || [];
  },

  async savePlacement(name, placement) {
    const list = this.placements().filter(p => p.name !== name);
    list.push({ name, ...this.DEFAULT_PLACEMENT, ...placement });
    State.set({ signaturePlacements: list });
    return list;
  },

  removePlacement(name) {
    State.set({ signaturePlacements: this.placements().filter(p => p.name !== name) });
  },

  /** Where the signature actually lands, in PDF points, for one page. */
  rectFor(placement, pageWidth, pageHeight, sigAspect) {
    const p = { ...this.DEFAULT_PLACEMENT, ...placement };
    const w = pageWidth * p.widthPct;
    const h = w / (sigAspect || 3);
    const m = Math.min(pageWidth, pageHeight) * p.marginPct;

    const right = p.corner.endsWith('right');
    const top = p.corner.startsWith('top');
    return {
      x: right ? pageWidth - m - w : m,
      // pdf-lib's origin is bottom-left, so "top" is measured down from height
      y: top ? pageHeight - m - h : m,
      width: w, height: h
    };
  },

  /** Which page indexes a preset targets. */
  pagesFor(placement, pageCount) {
    const p = { ...this.DEFAULT_PLACEMENT, ...placement };
    if (p.page === 'all') return Array.from({ length: pageCount }, (_, i) => i);
    if (p.page === 'first') return [0];
    if (typeof p.page === 'number') return p.page >= 1 && p.page <= pageCount ? [p.page - 1] : [];
    return [pageCount - 1];
  },

  /* ---------- applying ---------- */

  /**
   * Stamp a signature onto a PDF. No rendering involved — the image is embedded
   * and drawn, which is why this works for a batch as well as for one file.
   */
  async apply(pdfBytes, sigBlob, placement) {
    const { PDFDocument } = PdfOps.lib;
    const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
    const bytes = await sigBlob.arrayBuffer();
    const isPng = new Uint8Array(bytes, 0, 4)[0] === 0x89;
    const img = isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    const aspect = img.width / img.height;

    const pages = doc.getPages();
    const targets = this.pagesFor(placement, pages.length);
    if (!targets.length) throw new Error('that placement selects no page');

    for (const i of targets) {
      const page = pages[i];
      const { width, height } = page.getSize();
      page.drawImage(img, this.rectFor(placement, width, height, aspect));
    }

    return { blob: new Blob([await doc.save()], { type: 'application/pdf' }), pages: targets.map(i => i + 1) };
  }
};
