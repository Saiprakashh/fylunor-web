/* Fylunor — Document Expiry Centre (§47).
 *
 * Passports, visas, licences, insurance, warranties. The app already holds the
 * documents; this holds the one fact about them that is not written anywhere
 * inside the file — the date it stops being any use.
 *
 * ON REMINDERS — the same position the checklists took, for the same reason.
 * Dates are stored, shown, and put in front of you on the home screen. They are
 * NOT push notifications. A web app cannot reliably wake itself to send one,
 * and a reminder that may never arrive is worse than a date you can see,
 * because it stops you keeping track yourself. Nothing here claims otherwise.
 *
 * NOTHING IS EVER GUESSED. The status of an entry is arithmetic on two dates
 * and nothing else. The app does not read a passport to find its expiry, does
 * not infer one from a filename, and does not offer a date it is not sure of —
 * a wrong date here is worse than no date, because it would be trusted.
 *
 * NOTHING IS EVER DELETED. Removing an entry removes the reminder, never the
 * document. An expired passport is still the only proof of where you were.
 */

/* Categories exist for one reason: how much warning is useful differs enormously
   by document. Six months is right for a passport — many countries refuse entry
   inside that window — and absurd for a two-week AMC. The lead time is the
   whole point of the category, so each one carries its own. */
const EXPIRY_KINDS = [
  { id: 'passport', label: 'Passport',        lead: 180, icon: 'i-shield' },
  { id: 'visa',     label: 'Visa or permit',  lead: 60,  icon: 'i-shield' },
  { id: 'licence',  label: 'Driving licence', lead: 60,  icon: 'i-user' },
  { id: 'id',       label: 'ID card',         lead: 90,  icon: 'i-user' },
  { id: 'insurance',label: 'Insurance',       lead: 30,  icon: 'i-shield' },
  { id: 'cert',     label: 'Certificate',     lead: 30,  icon: 'i-doc' },
  { id: 'warranty', label: 'Warranty',        lead: 30,  icon: 'i-tools' },
  { id: 'contract', label: 'Contract or lease', lead: 60, icon: 'i-form' },
  { id: 'other',    label: 'Something else',  lead: 30,  icon: 'i-clock' }
];

const Expiry = {
  KINDS: EXPIRY_KINDS,

  kind(id) { return EXPIRY_KINDS.find(k => k.id === id) || EXPIRY_KINDS[EXPIRY_KINDS.length - 1]; },

  newId() { return `x_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`; },

  /* ---------- dates ----------
     Everything is a plain 'YYYY-MM-DD' string. Storing a timestamp instead
     would make "expires on the 1st" land on the 31st for anyone far enough east
     or west, and an expiry that is off by a day is exactly the kind of wrong
     that only shows up at a border. */

  today() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },

  valid(text) { return /^\d{4}-\d{2}-\d{2}$/.test(String(text || '')); },

  /** Whole days from today to `date`; negative once it is past. */
  daysUntil(date, from = this.today()) {
    if (!this.valid(date) || !this.valid(from)) return null;
    const [ay, am, ad] = from.split('-').map(Number);
    const [by, bm, bd] = date.split('-').map(Number);
    // UTC on both sides: the difference is then unaffected by any local
    // daylight-saving jump between the two dates.
    return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86400000);
  },

  /** Arithmetic only — see the note at the top of the file. */
  status(entry, from = this.today()) {
    const days = this.daysUntil(entry.expiresAt, from);
    if (days === null) return { state: 'unknown', days: null };
    if (days < 0) return { state: 'expired', days };
    const lead = Number.isFinite(entry.remindDays) ? entry.remindDays : this.kind(entry.category).lead;
    return { state: days <= lead ? 'soon' : 'ok', days };
  },

  /** "in 12 days" / "today" / "8 days ago" — the phrasing the UI uses throughout. */
  phrase(days) {
    if (days === null) return 'no date';
    if (days === 0) return 'today';
    if (days === 1) return 'tomorrow';
    if (days === -1) return 'yesterday';
    if (days > 0) {
      if (days < 45) return `in ${days} days`;
      const m = Math.round(days / 30.44);
      return m < 24 ? `in ${m} month${m === 1 ? '' : 's'}` : `in ${Math.floor(days / 365)} years`;
    }
    const gone = -days;
    if (gone < 45) return `${gone} days ago`;
    const m = Math.round(gone / 30.44);
    return m < 24 ? `${m} month${m === 1 ? '' : 's'} ago` : `${Math.floor(gone / 365)} years ago`;
  },

  /* ---------- storage ---------- */

  all() { return Storage.tx(['expiry'], 'readonly', s => s.getAll()).then(r => r || []); },

  get(id) { return Storage.tx(['expiry'], 'readonly', s => s.get(id)); },

  /** The entry for a file, or null. One document has one expiry date. */
  async forFile(fileId) {
    return (await this.all()).find(e => e.fileId === fileId) || null;
  },

  /**
   * Create or update the entry for a file.
   *
   * Keyed on the file rather than allowed to accumulate: a document with two
   * expiry dates has no meaning, and the second would quietly hide the first.
   */
  async set(fileId, { expiresAt, category = 'other', note = '', remindDays = null }) {
    if (!this.valid(expiresAt)) throw new Error('That is not a date Fylunor understands.');
    const now = Date.now();
    const existing = await this.forFile(fileId);
    const rec = {
      id: existing?.id || this.newId(),
      fileId,
      expiresAt,
      category,
      note: String(note || '').slice(0, 400),
      remindDays: Number.isFinite(remindDays) ? remindDays : null,
      createdAt: existing?.createdAt || now,
      updatedAt: now
    };
    await Storage.tx(['expiry'], 'readwrite', s => s.put(rec));
    return rec;
  },

  /** Removes the reminder. Never the document — see the note at the top. */
  async remove(id) {
    await Storage.tx(['expiry'], 'readwrite', s => s.delete(id));
  },

  /* ---------- reading ---------- */

  /**
   * Every entry, resolved against the files they point at, soonest first.
   *
   * Three things can happen to the file an entry names, and they are not the
   * same thing:
   *   - it is gone (deleted): the entry is shown, marked, and can be cleared
   *   - it is sealed in a locked Vault: the entry is WITHHELD, because showing
   *     it would put the name of a sealed document on screen — the exact leak
   *     the workspace refuses elsewhere
   *   - it is fine: shown normally
   */
  async list({ from = this.today() } = {}) {
    const entries = await this.all();
    const out = [];
    let sealed = 0;

    for (const e of entries) {
      const rec = await Storage.get(e.fileId);

      if (rec?.vault && typeof Vault !== 'undefined' && Vault.isLocked) { sealed++; continue; }

      out.push({
        entry: e,
        file: rec && !rec.deletedAt ? rec : null,
        gone: !rec || Boolean(rec.deletedAt),
        ...this.status(e, from)
      });
    }

    const rank = { expired: 0, soon: 1, ok: 2, unknown: 3 };
    out.sort((a, b) => (rank[a.state] - rank[b.state]) || ((a.days ?? 1e9) - (b.days ?? 1e9)));
    return { items: out, sealed };
  },

  /** Counts for the home screen. Cheap enough to call on every render. */
  async summary({ from = this.today() } = {}) {
    const { items, sealed } = await this.list({ from });
    const expired = items.filter(i => i.state === 'expired');
    const soon = items.filter(i => i.state === 'soon');
    return {
      total: items.length,
      sealed,
      expired: expired.length,
      soon: soon.length,
      /* The one that matters most: whatever is furthest gone, or failing that
         the next one due. A home-screen card has room for one line. */
      next: expired[0] || soon[0] || items[0] || null
    };
  }
};
