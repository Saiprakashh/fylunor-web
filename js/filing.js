/* Fylunor — rules-based auto filing.
 *
 * "Anything called 'invoice' goes in Accounts and gets tagged." A rule is a set
 * of conditions and a set of actions, applied to files as they arrive.
 *
 * THIS IS THE ONLY FEATURE IN FYLUNOR THAT WRITES WITHOUT BEING ASKED, so it
 * is built round three rules that the engine enforces rather than the UI:
 *
 *   1. A NEW RULE NEVER TOUCHES WHAT IS ALREADY THERE. Enabling asks, in a
 *      separate confirmation that defaults to no, and the preview of exactly
 *      which files would change comes first and cannot be skipped.
 *   2. EVERY ACTION IS UNDOABLE. Which is why the list of actions here is
 *      shorter than the batch runner's: only the metadata changes route
 *      through Storage.patch, so each one lands in Activity with its before
 *      state and a working Undo. Compressing or watermarking unattended would
 *      rewrite a document with no way back through the same door, so those
 *      stay where they are — in Batch and Workflows, which a person starts and
 *      watches.
 *   3. NOTHING IS DELETED, EVER. No rule can trash, erase or overwrite a file.
 *      There is no action here that does, so there is no path by which an
 *      unattended run can lose a document.
 *
 * WHEN RULES RUN
 * On a file arriving — imported, scanned, created, converted — and not on
 * every later save. A rule that re-applied on each save would file a document
 * back the moment a person moved it out by hand, which is an argument the
 * software would always win and always be wrong about.
 *
 * VAULT FILES ARE NEVER MATCHED
 * Reading a sealed file's name to decide where to put it is exactly the
 * inspection the Vault exists to prevent.
 */

/* The naming pattern is offered per rule; {n}-style counters are not, because
   there is no batch position to count within when a file arrives on its own. */
const FILING_ACTIONS = {
  'move': {
    label: 'Move to a folder', icon: 'i-files', needs: 'folder',
    describe: v => `move to ${State.folderById(v)?.name || 'a folder'}`,
    plan(rec, v) {
      if (rec.folderId === v) return null;
      return `move to ${State.folderById(v)?.name || 'a folder'}`;
    },
    apply: (rec, v) => Storage.moveToFolder(rec.id, v)
  },
  'tag': {
    label: 'Add a tag', icon: 'i-tag', needs: 'tag',
    describe: v => `tag “${v}”`,
    plan(rec, v) {
      if ((rec.tags || []).some(t => t.toLowerCase() === String(v).toLowerCase())) return null;
      return `tag “${v}”`;
    },
    apply: (rec, v) => Storage.setTags(rec.id, [...(rec.tags || []), v])
  },
  'favourite': {
    label: 'Mark as favourite', icon: 'i-star', needs: null,
    describe: () => 'mark as favourite',
    plan: rec => rec.favourite ? null : 'mark as favourite',
    apply: rec => Storage.patch(rec.id, { favourite: true, updatedAt: rec.updatedAt })
  },
  'rename': {
    label: 'Rename to a pattern', icon: 'i-write', needs: 'pattern',
    describe: v => `rename to “${v}”`,
    plan(rec, v) {
      const name = Batch.applyPattern(v, rec, 0);
      if (!name || name === rec.name) return null;
      return `rename to “${name}”`;
    },
    async apply(rec, v) {
      const name = Batch.applyPattern(v, rec, 0);
      if (!name || name === rec.name) return null;
      return Storage.patch(rec.id, { name });
    }
  }
};

const FILING_HISTORY_LIMIT = 20;

const Filing = {
  newId: () => 'r_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),

  empty: (name = '') => ({
    id: null, name,
    enabled: false,
    match: 'all',            // all | any
    when: [],                // [{ id, arg }] — WORKFLOW_CONDITIONS
    actions: [],             // [{ id, arg }] — FILING_ACTIONS
    createdAt: null, updatedAt: null,
    lastRunAt: null, runs: 0,
    history: []              // recent runs; Activity is the real record
  }),

  /* ---------- storage ---------- */

  async list() {
    const all = await Storage.tx(['rules'], 'readonly', s => s.getAll());
    return (all || []).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  },

  get(id) { return Storage.tx(['rules'], 'readonly', s => s.get(id)); },

  async save(rule) {
    const now = Date.now();
    const rec = {
      ...rule,
      id: rule.id || this.newId(),
      name: (rule.name || '').trim() || 'Rule',
      createdAt: rule.createdAt || now,
      updatedAt: now
    };
    await Storage.tx(['rules'], 'readwrite', s => s.put(rec));
    return rec;
  },

  remove(id) { return Storage.tx(['rules'], 'readwrite', s => s.delete(id)); },

  /* ---------- describing ---------- */

  describeWhen(rule) {
    if (!rule.when?.length) return 'every file that arrives';
    const parts = rule.when.map(c => WORKFLOW_CONDITIONS[c.id]?.describe(c.arg) || c.id);
    return parts.join(rule.match === 'any' ? ' or ' : ' and ');
  },

  describeActions(rule) {
    if (!rule.actions?.length) return 'nothing yet';
    return rule.actions.map(a => FILING_ACTIONS[a.id]?.describe(a.arg) || a.id).join(', ');
  },

  /** A rule that would do nothing is not enabled; the UI says which half is missing. */
  incomplete(rule) {
    if (!rule.actions?.length) return 'Add at least one action — a rule with none would do nothing.';
    return null;
  },

  /* ---------- matching ---------- */

  /**
   * Does this rule apply to this file?
   *
   * `all` and `any` are evaluated here rather than through Conditions.all so
   * that an unknown condition fails closed in both modes — under `any` a
   * condition that no longer exists must not be the one that lets a file
   * through.
   */
  async matches(rule, rec) {
    if (rec.vault || rec.deletedAt) return false;
    if (!rule.when?.length) return true;
    for (const c of rule.when) {
      const def = WORKFLOW_CONDITIONS[c.id];
      const ok = def ? Boolean(await def.test(rec, c.arg)) : false;
      if (rule.match === 'any' && ok) return true;
      if (rule.match !== 'any' && !ok) return false;
    }
    return rule.match !== 'any';
  },

  /* ---------- the preview ---------- */

  /**
   * What this rule would do to files that already exist. Nothing is written.
   *
   * Actions are planned in sequence against a running copy of the record, so a
   * rename followed by a move reports the name the file would actually end up
   * with rather than the one it has now.
   */
  async preview(rule, files) {
    const rows = [];
    for (const f of files) {
      if (!(await this.matches(rule, f))) continue;
      let sim = { ...f };
      const will = [];
      for (const a of rule.actions || []) {
        const def = FILING_ACTIONS[a.id];
        if (!def) continue;
        const text = def.plan(sim, a.arg);
        if (!text) continue;
        will.push(text);
        if (a.id === 'move') sim.folderId = a.arg;
        if (a.id === 'tag') sim.tags = [...(sim.tags || []), a.arg];
        if (a.id === 'favourite') sim.favourite = true;
        if (a.id === 'rename') sim.name = Batch.applyPattern(a.arg, sim, 0);
      }
      rows.push({ rec: f, will, already: !will.length });
    }
    return {
      rows,
      matched: rows.length,
      changing: rows.filter(r => !r.already).length,
      already: rows.filter(r => r.already).length,
      considered: files.length
    };
  },

  /* ---------- running ---------- */

  /**
   * Apply one rule to one file. Every action goes through Storage.patch, so
   * each lands in Activity with its before state and a working Undo.
   */
  async apply(rule, rec) {
    const done = [];
    for (const a of rule.actions || []) {
      const def = FILING_ACTIONS[a.id];
      if (!def) continue;
      const fresh = await Storage.get(rec.id);
      if (!fresh || fresh.deletedAt) break;
      /* The planned text, not the rule's wording: a rename records the name it
         actually produced rather than the pattern that produced it, which is
         what someone reading the history a week later needs to see. */
      const text = def.plan(fresh, a.arg);
      if (!text) continue;
      try {
        await def.apply(fresh, a.arg);
        done.push(text);
      } catch (err) {
        /* One failing action must not abandon the rest, and must not be
           silent — a rule that half-ran and said nothing is the worst of both. */
        done.push(`could not ${def.describe(a.arg)} — ${err.message || 'it failed'}`);
      }
    }
    return done;
  },

  async note(rule, rec, done) {
    const fresh = await this.get(rule.id);
    if (!fresh) return;
    const history = [{ at: Date.now(), fileId: rec.id, fileName: rec.name, done }, ...(fresh.history || [])]
      .slice(0, FILING_HISTORY_LIMIT);
    await this.save({ ...fresh, history, lastRunAt: Date.now(), runs: (fresh.runs || 0) + 1 });
  },

  /**
   * A file has just arrived. Called from Storage.save for new records only.
   *
   * Returns the record as it stands afterwards, because a rule may have
   * renamed it and the caller is about to hand it to the UI.
   */
  async onNewFile(rec) {
    if (!rec || rec.vault || rec.deletedAt) return rec;
    let rules;
    try { rules = (await this.list()).filter(r => r.enabled && r.actions?.length); }
    catch { return rec; }
    if (!rules.length) return rec;

    for (const rule of rules) {
      const current = await Storage.get(rec.id);
      if (!current) break;
      if (!(await this.matches(rule, current))) continue;
      const done = await this.apply(rule, current);
      if (done.length) await this.note(rule, current, done);
    }
    return (await Storage.get(rec.id)) || rec;
  },

  /**
   * Apply a rule to files that already exist. Only ever reached through an
   * explicit confirmation — nothing calls this on enabling by itself.
   */
  async applyToExisting(rule, files, onProgress) {
    let changed = 0;
    for (const [i, f] of files.entries()) {
      onProgress?.({ index: i, total: files.length, name: f.name });
      const rec = await Storage.get(f.id);
      if (!rec) continue;
      if (!(await this.matches(rule, rec))) continue;
      const done = await this.apply(rule, rec);
      if (done.length) { changed++; await this.note(rule, rec, done); }
    }
    return changed;
  }
};
