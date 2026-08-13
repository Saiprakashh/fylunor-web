/* Fylunor — document checklists.
 *
 * "What do I still need for the visa application?" — a list of the documents a
 * submission requires, each either attached or not.
 *
 * STATUS IS DERIVED WHERE IT CAN BE KNOWN
 * An item with a file attached is ready; one without is missing. Neither is
 * something the user should have to keep up to date by hand, because a
 * checklist that has to be maintained separately from reality is a checklist
 * that lies within a week.
 *
 * The case that makes this worth doing properly: a file that was attached and
 * has since been deleted or trashed. A list that still shows a tick for a
 * document that no longer exists is worse than no list at all — that is the one
 * a person relies on the morning of a deadline. So attachments are resolved
 * against storage every time the list is read, and a vanished file reads as
 * MISSING AGAIN with the name it used to have.
 *
 * The remaining statuses — expired, needs signature, needs a better scan — are
 * things only the person can know, so those are set by hand and never guessed.
 *
 * ON REMINDERS
 * Deadlines are stored and shown, and overdue items are marked. They are NOT
 * push notifications: a web app cannot reliably wake itself to send one, and
 * promising a reminder that may never arrive is worse than showing a date.
 */

const CHECKLIST_STATUSES = {
  ready:       { label: 'Ready',            tone: 'ok',     derived: true },
  missing:     { label: 'Missing',          tone: 'danger', derived: true },
  gone:        { label: 'File is gone',     tone: 'danger', derived: true },
  optional:    { label: 'Optional',         tone: 'warn',   derived: false },
  expired:     { label: 'Expired',          tone: 'danger', derived: false },
  convert:     { label: 'Needs converting', tone: 'warn',   derived: false },
  toolarge:    { label: 'Too large',        tone: 'warn',   derived: false },
  sign:        { label: 'Needs signature',  tone: 'warn',   derived: false },
  rescan:      { label: 'Needs a better scan', tone: 'warn', derived: false },
  replace:     { label: 'Needs replacing',  tone: 'warn',   derived: false }
};

/* Starting points. Deliberately generic: these are the documents such an
   application usually wants, not a claim about any particular authority's
   current requirements. */
const CHECKLIST_TEMPLATES = [
  { name: 'Visa application', items: ['Passport', 'Photograph', 'Bank statement',
      'Employment letter', 'Travel insurance', 'Application form'] },
  { name: 'Loan application', items: ['Identity proof', 'Address proof', 'Income proof',
      'Bank statements', 'Employment letter', 'Application form'] },
  { name: 'College admission', items: ['Marks memo', 'Transfer certificate', 'Identity proof',
      'Photograph', 'Category certificate', 'Application form'] },
  { name: 'Rental agreement', items: ['Identity proof', 'Address proof', 'Income proof',
      'Photograph', 'Reference letter'] }
];

const Checklists = {
  newId: () => 'k_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),

  /* projectId is a back-reference for the project screen to read. A checklist
     with one still works entirely on its own, and outlives the project. */
  empty: (name = '') => ({ id: null, name, projectId: null, items: [], createdAt: null, updatedAt: null }),
  newItem: (label = '') => ({
    id: 'i_' + Math.random().toString(36).slice(2, 8),
    label, fileId: null, fileName: null,
    status: null,          // null = derive it; a value = the user said so
    optional: false, note: '', due: null
  }),

  /* ---------- storage ---------- */

  async list() {
    const all = await Storage.tx(['checklists'], 'readonly', s => s.getAll());
    return (all || []).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  },

  get(id) { return Storage.tx(['checklists'], 'readonly', s => s.get(id)); },

  async save(list) {
    const now = Date.now();
    const rec = {
      ...list,
      id: list.id || this.newId(),
      name: (list.name || '').trim() || 'Checklist',
      createdAt: list.createdAt || now,
      updatedAt: now
    };
    await Storage.tx(['checklists'], 'readwrite', s => s.put(rec));
    return rec;
  },

  remove(id) { return Storage.tx(['checklists'], 'readwrite', s => s.delete(id)); },

  async fromTemplate(name, projectId = null) {
    const t = CHECKLIST_TEMPLATES.find(x => x.name === name);
    if (!t) return null;
    return this.save({ ...this.empty(t.name), projectId, items: t.items.map(label => this.newItem(label)) });
  },

  async duplicate(id) {
    const src = await this.get(id);
    if (!src) return null;
    return this.save({
      ...this.empty(`${src.name} copy`),
      items: src.items.map(i => ({ ...i, id: 'i_' + Math.random().toString(36).slice(2, 8) }))
    });
  },

  /* ---------- what state each item is really in ---------- */

  /**
   * Resolve every attachment against storage.
   *
   * This is the whole reason the list stays honest: an item pointing at a file
   * that has been deleted or trashed comes back as missing, not ready.
   */
  async resolve(list) {
    const items = [];
    for (const item of list.items) {
      const out = { ...item };
      if (item.fileId) {
        const rec = await Storage.get(item.fileId);
        out.file = rec && !rec.deletedAt ? rec : null;
        out.wasDeleted = Boolean(item.fileId && !out.file);
        if (out.file) out.fileName = out.file.name;
      }
      out.state = this.stateOf(out);
      items.push(out);
    }
    return { ...list, items };
  },

  /** Derived first, user override second — but never over a vanished file. */
  stateOf(item) {
    if (item.wasDeleted) return 'gone';
    if (item.status && CHECKLIST_STATUSES[item.status] && !CHECKLIST_STATUSES[item.status].derived) {
      return item.status;
    }
    if (item.optional && !item.file) return 'optional';
    return item.file ? 'ready' : 'missing';
  },

  /**
   * How far along, counting only what is actually required.
   *
   * Optional items are excluded from the denominator rather than counted as
   * done — inflating the percentage with things nobody has to provide would
   * make the number useless for deciding whether you can submit.
   */
  progress(resolved) {
    const required = resolved.items.filter(i => !i.optional || i.file);
    const ready = required.filter(i => i.state === 'ready');
    const overdue = resolved.items.filter(i => i.due && i.state !== 'ready' && new Date(i.due) < new Date());
    return {
      ready: ready.length,
      required: required.length,
      percent: required.length ? Math.round((ready.length / required.length) * 100) : 0,
      complete: required.length > 0 && ready.length === required.length,
      missing: resolved.items.filter(i => i.state === 'missing').length,
      gone: resolved.items.filter(i => i.state === 'gone').length,
      overdue: overdue.length,
      nextDue: resolved.items
        .filter(i => i.due && i.state !== 'ready')
        .sort((a, b) => new Date(a.due) - new Date(b.due))[0]?.due || null
    };
  },

  /** The attached files, in list order — what a bundle would be built from. */
  attachments(resolved) {
    return resolved.items.filter(i => i.file).map(i => ({ type: 'file', id: i.file.id, name: i.file.name }));
  }
};
