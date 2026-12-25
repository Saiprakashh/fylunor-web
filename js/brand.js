/* Fylunor — Brand Kit.
 *
 * The details that go on every invoice, quote and resume: who you are, how to
 * pay you, your logo and your colour. Typed once, kept in one place, stamped
 * onto documents.
 *
 * "Stamped" is the important word. Applying a brand copies its details INTO the
 * document rather than leaving a reference to it. An invoice sent last March
 * must still render exactly as it was sent, even after the address changes or
 * the profile is deleted — a document that silently rewrites its own history
 * when a setting changes is worse than one that repeats itself.
 *
 * The logo lives on the profile as a data URL rather than as its own blob. A
 * loose blob key would be reported as stranded data by the storage cleaner,
 * which walks the blob store looking for keys no file owns — and it would be
 * right to, because nothing in `meta` would own it.
 */

const LOGO_MAX_BYTES = 512 * 1024;

const Brand = {
  newId: () => 'b_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8),

  empty: () => ({
    id: null,
    name: '',
    business: { name: '', email: '', phone: '', address: '', taxId: '', website: '' },
    payment: '',
    footer: '',
    colour: '#6A625A',
    logo: null,
    isDefault: false
  }),

  /* ---------- storage ---------- */

  async list() {
    const all = await Storage.tx(['brands'], 'readonly', s => s.getAll());
    return (all || []).sort((a, b) => (b.isDefault ? 1 : 0) - (a.isDefault ? 1 : 0) || a.name.localeCompare(b.name));
  },

  get(id) { return Storage.tx(['brands'], 'readonly', s => s.get(id)); },

  async save(profile) {
    const rec = {
      ...this.empty(), ...profile,
      id: profile.id || this.newId(),
      business: { ...this.empty().business, ...(profile.business || {}) },
      updatedAt: Date.now()
    };
    if (!rec.name.trim()) rec.name = rec.business.name || 'Brand';
    await Storage.tx(['brands'], 'readwrite', s => s.put(rec));
    if (rec.isDefault) await this.setDefault(rec.id);
    return rec;
  },

  async remove(id) {
    await Storage.tx(['brands'], 'readwrite', s => s.delete(id));
    // If the default went, promote whatever is left so "the default" is never
    // a dangling id.
    const left = await this.list();
    if (left.length && !left.some(b => b.isDefault)) await this.setDefault(left[0].id);
  },

  /** Exactly one profile is the default, enforced on write rather than assumed. */
  async setDefault(id) {
    const all = await this.list();
    await Storage.tx(['brands'], 'readwrite', s => {
      all.forEach(b => s.put({ ...b, isDefault: b.id === id }));
    });
  },

  async defaultProfile() {
    const all = await this.list();
    return all.find(b => b.isDefault) || all[0] || null;
  },

  /* ---------- logos ---------- */

  /**
   * Read a picked image into a data URL.
   *
   * Deliberately no downscaling: that needs a canvas, and a size limit with a
   * clear message is honest where a silent re-encode is not. Half a megabyte is
   * a generous logo.
   */
  readLogo(file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('no file chosen'));
      if (!/^image\//.test(file.type)) return reject(new Error('that is not an image'));
      if (file.size > LOGO_MAX_BYTES) {
        return reject(new Error(`that logo is ${humanSize(file.size)} — keep it under ${humanSize(LOGO_MAX_BYTES)}`));
      }
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result));
      fr.onerror = () => reject(new Error('could not read that image'));
      fr.readAsDataURL(file);
    });
  },

  /* ---------- applying ---------- */

  /** What gets copied into a document. */
  stamp(b) {
    if (!b) return null;
    return {
      colour: b.colour || '#6A625A',
      logo: b.logo || null,
      business: { ...b.business },
      payment: b.payment || '',
      footer: b.footer || ''
    };
  },

  /**
   * Fills the "from" side of an invoice and stamps the look onto it.
   *
   * The brand WINS here, unlike applyToResume below, and the asymmetry is
   * deliberate rather than an oversight. An invoice's "from" block IS your
   * business identity, and someone who taps Apply brand is asking for exactly
   * that — overwriting whatever placeholder was sitting there. `notes` is left
   * alone though, because notes are written for one invoice and the footer is
   * only a starting point.
   */
  applyToInvoice(inv, b) {
    const s = this.stamp(b);
    if (!s) return inv;
    return {
      ...inv,
      from: {
        name: s.business.name || inv.from.name,
        email: s.business.email || inv.from.email,
        phone: s.business.phone || inv.from.phone,
        address: s.business.address || inv.from.address,
        taxId: s.business.taxId || inv.from.taxId,
        web: inv.from.web || ''
      },
      look: { ...inv.look, own: s.colour },
      logo: s.logo || inv.logo,
      payment: s.payment || inv.payment,
      notes: inv.notes || s.footer,
      brand: s
    };
  },

  /**
   * A resume takes the contact details, not the business ones — and here what
   * is already typed WINS. A resume's name belongs to the person, not the
   * business; the brand only fills what is still blank.
   */
  applyToResume(cv, b) {
    const s = this.stamp(b);
    if (!s) return cv;
    return {
      ...cv,
      name: cv.name || s.business.name,
      email: cv.email || s.business.email,
      phone: cv.phone || s.business.phone,
      location: cv.location || (s.business.address || '').split('\n')[0] || '',
      look: { ...cv.look, own: s.colour },
      brand: s
    };
  },

  /** '#RRGGBB' → the 0..1 triple pdf-lib wants. Falls back rather than throwing. */
  rgbOf(hex, fallback = [0.5, 0.37, 0.2]) {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
    if (!m) return fallback;
    const n = parseInt(m[1], 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }
};
