/* Fylunor — a small, real picture of a file: its photo, or the first page of a PDF.
 *
 * Used in the lists where a file is chosen, and kept with a file that a tool has
 * made, so the Files screen shows it as well. In a list it is made only for rows
 * that are in view and one at a time, so a long list still scrolls smoothly.
 */
const Peek = {
  kept: new Map(), line: Promise.resolve(), eye: null, SIDE: 160,

  /** @returns a small data: URL, or '' when there is nothing to show */
  async make(blob, kind, name = '') {
    try {
      let c = null; const W = this.SIDE;
      if (kind === 'image') { const im = await ToolKit.decode(await Pix.usual(blob, name)), k = Math.min(1, W / Math.max(im.width, im.height)); c = Pix.flat(Pix.size(im, im.width * k, im.height * k)); im.close?.(); }
      else if (kind === 'pdf' || kind === 'scan') { const pdf = await PdfView.open(new Uint8Array(await blob.arrayBuffer())); try { c = (await PdfView.renderPage(pdf, 1, { targetWidth: W })).canvas; } finally { PdfView.close(pdf); } }
      if (!c?.width) return '';
      // A page many times longer than it is wide shows its top.
      if (c.height > W * 1.5) { const t = Pic.canvas(c.width, W * 1.5); t.getContext('2d').drawImage(c, 0, 0); c = t; }
      return c.toDataURL('image/jpeg', .62);
    } catch { return ''; }                       // locked, damaged, or of a kind that has no picture
  },
  html: url => `<img src="${url}" alt="" draggable="false">`,
  /** The box for a row. data-face asks for the picture later; one that is there already is shown at once. */
  face(f, ic) { const url = f.thumb || this.kept.get(this.key(f)); return `<span class="glyph${url ? ' is-seen' : ''}"${!url && /^(image|pdf|scan)$/.test(f.kind) ? ` data-face="${f.id}"` : ''}>${url ? this.html(url) : icon(ic)}</span>`; },
  key: f => `${f.id}|${f.updatedAt || ''}|${f.size}`,
  watch(root) {
    this.eye?.disconnect(); const rows = [...root.querySelectorAll('[data-face]')]; if (!rows.length) return;
    const eye = this.eye = new IntersectionObserver(list => { for (const x of list) if (x.isIntersecting) { eye.unobserve(x.target); this.line = this.line.then(() => this.draw(x.target)); } }, { rootMargin: '80px' });
    rows.forEach(r => eye.observe(r));
  },
  async draw(el) {
    const f = el.isConnected && State.files.find(x => x.id === el.dataset.face); if (!f) return; const k = this.key(f); let url = this.kept.get(k);
    if (url === undefined) { const blob = f.size < 9e6 ? await Storage.blob(f.id).catch(() => null) : null; url = blob instanceof Blob ? await this.make(blob, f.kind, f.name) : ''; this.kept.set(k, url); if (this.kept.size > 300) this.kept.delete(this.kept.keys().next().value); await new Promise(r => setTimeout(r, 12)); }
    if (url && el.isConnected) { el.classList.remove('is-file'); el.classList.add('is-seen'); el.innerHTML = this.html(url); }
  }
};
