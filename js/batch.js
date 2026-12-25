/* Fylunor — batch workspace.
 *
 * Run a chain of actions over many files at once. The step contract is the one
 * workflows already use — each action declares the kinds it accepts and the kind
 * it leaves behind — so a batch is a workflow run over a selection, and the two
 * share their whole vocabulary rather than drifting apart.
 *
 * Batch adds a few actions of its own on top. `protect` is the interesting one:
 * workflows deliberately exclude it, because storing a password alongside a
 * saved workflow would undo the protection and prompting mid-run would make an
 * unattended sequence not unattended. Neither applies here — a batch is one
 * attended run, and the password lives in a local variable for its duration.
 * That is why the extra actions live in this registry and are not pushed back
 * into WORKFLOW_STEPS.
 *
 * Two rules the runner enforces rather than the UI:
 *   - Originals are never replaced by default.
 *   - "Replace originals" does not overwrite bytes. It creates the new file and
 *     moves the original to the trash, where it can be restored. Destroying the
 *     only copy of someone's document to save a line of code is not a trade
 *     worth making.
 */

/* Everything a workflow can do, plus the one thing it deliberately cannot.
   `protect` asks for a secret: storing a password beside a SAVED workflow would
   undo the protection, and prompting mid-run would make an unattended sequence
   not unattended. A batch is one attended run, so it is safe here and only
   here. Every other action lives in WORKFLOW_STEPS, shared by both. */
const BATCH_ACTIONS = {
  ...WORKFLOW_STEPS,

  sign: {
    label: 'Sign',
    detail: 'Stamp a saved signature in the same place on every file',
    accepts: ['pdf', 'scan'], produces: 'pdf', needs: 'signature',
    async run(ctx, arg) {
      const bytes = new Uint8Array(await Storage.bytes(ctx.id));
      if (PdfSec.isEncrypted(bytes)) throw new Error('the PDF is password protected');
      const blob = await Signatures.blob(arg.signatureId);
      if (!blob) throw new Error('that signature is no longer saved');
      const out = await Signatures.apply(bytes, blob, arg.placement);
      const res = await ctx.replace(out.blob, ctx.kind, ' (signed)');
      return { ...res, note: `signed page ${out.pages.join(', ')}` };
    }
  },

  protect: {
    label: 'Protect with a password',
    detail: 'One password for every file in this batch',
    accepts: ['pdf', 'scan'], produces: 'pdf', needs: 'password',
    async run(ctx, password) {
      const bytes = new Uint8Array(await Storage.bytes(ctx.id));
      if (PdfSec.isEncrypted(bytes)) return { note: 'already protected' };
      const blob = await PdfSec.protect(bytes, password, password);
      return ctx.replace(blob instanceof Blob ? blob : new Blob([blob], { type: 'application/pdf' }), ctx.kind, ' (protected)');
    }
  }
};

const Batch = {
  cancelled: false,
  paused: false,
  _waiters: [],

  /* ---------- naming ---------- */

  /**
   * {name} original name without extension · {n} position, from 1
   * {nn}/{nnn} zero-padded · {date} today, ISO · {kind} the file's type
   */
  applyPattern(pattern, rec, index) {
    const base = String(rec.name || '').replace(/\.[^.]+$/, '');
    const ext = (String(rec.name || '').match(/\.[^.]+$/) || [''])[0];
    const n = index + 1;
    const d = new Date(rec.updatedAt || Date.now());
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    const out = String(pattern || '')
      .replace(/\{name\}/gi, base)
      .replace(/\{nnn\}/gi, String(n).padStart(3, '0'))
      .replace(/\{nn\}/gi, String(n).padStart(2, '0'))
      .replace(/\{n\}/gi, String(n))
      .replace(/\{date\}/gi, iso)
      .replace(/\{kind\}/gi, KIND_LABEL[rec.kind] || rec.kind || '')
      // A pattern is a filename, not a path — a slash would silently nest.
      .replace(/[\\/:*?"<>|]/g, '-')
      .trim();

    if (!out) return '';
    return /\.[^.]+$/.test(out) ? out : out + ext;
  },

  /* ---------- planning ---------- */

  /** Actions that can legally start from every one of these kinds. */
  availableFor(kinds) {
    const set = [...new Set(kinds)];
    return Object.entries(BATCH_ACTIONS)
      .filter(([, a]) => a.accepts === '*' || set.every(k => a.accepts.includes(k)))
      .map(([id, a]) => ({ id, ...a }));
  },

  /**
   * What would happen, without doing any of it.
   *
   * Every file is walked through the chain on paper. Files the chain cannot
   * legally process are reported as skipped with the reason, rather than being
   * quietly dropped or blowing up halfway through the run.
   */
  plan(files, actions, { output = 'new' } = {}) {
    const rows = files.map((rec, index) => {
      let kind = rec.kind;
      let name = rec.name;
      let creates = false;

      for (const step of actions) {
        const def = BATCH_ACTIONS[step.id];
        if (!def) return { rec, ok: false, reason: 'that action no longer exists' };
        if (def.accepts !== '*' && !def.accepts.includes(kind)) {
          const label = KIND_LABEL[kind] || kind;
          const article = /^[AEIOU]/i.test(label) ? 'an' : 'a';
          return { rec, ok: false, reason: `${def.label} cannot run on ${article} ${label} file` };
        }
        if (step.id === 'rename') name = this.applyPattern(step.arg, { ...rec, name }, index);
        if (def.produces) { kind = def.produces; creates = true; }
      }
      return { rec, ok: true, endsAs: kind, newName: name, creates };
    });

    const runnable = rows.filter(r => r.ok);
    return {
      rows,
      runnable: runnable.length,
      skipped: rows.length - runnable.length,
      creates: runnable.filter(r => r.creates).length,
      output,
      // Roughly a second per rendering step per file — enough to warn before a
      // long run, never presented as more precise than it is.
      seconds: runnable.length * actions.filter(a => BATCH_ACTIONS[a.id]?.produces).length * 2
    };
  },

  /* ---------- running ---------- */

  reset() { this.cancelled = false; this.paused = false; this._waiters.splice(0).forEach(r => r()); },
  cancel() { this.cancelled = true; this.resume(); },
  pause() { this.paused = true; },
  resume() { this.paused = false; this._waiters.splice(0).forEach(r => r()); },
  _gate() { return this.paused ? new Promise(r => this._waiters.push(r)) : Promise.resolve(); },

  /**
   * Run the chain over every file.
   *
   * Cancelling stops before the next FILE rather than tearing out of the one in
   * flight — a half-processed document is worse than one more finished document.
   * Whatever already succeeded is kept and reported.
   */
  async run(files, actions, { output = 'new', folderId = null } = {}, hooks = {}) {
    this.reset();
    const results = [];

    for (const [index, rec] of files.entries()) {
      if (this.cancelled) break;
      await this._gate();
      if (this.cancelled) break;

      hooks.onFile?.({ index, total: files.length, name: rec.name });

      try {
        const r = await this._runOne(rec, actions, index, { output, folderId }, hooks);
        results.push({ id: rec.id, name: rec.name, ok: true, ...r });
      } catch (err) {
        results.push({ id: rec.id, name: rec.name, ok: false, error: err.message || 'failed' });
      }
      hooks.onDone?.(results[results.length - 1], index, files.length);
    }

    return {
      results,
      cancelled: this.cancelled,
      succeeded: results.filter(r => r.ok).length,
      failed: results.filter(r => !r.ok).length,
      remaining: files.length - results.length
    };
  },

  async _runOne(rec, actions, index, { output, folderId }, hooks) {
    let current = { id: rec.id, kind: rec.kind, name: rec.name };
    let derived = false;                 // did any step create a new record?
    const notes = [];

    const ctx = {
      index,
      get id() { return current.id; },
      get kind() { return current.kind; },
      rename(name) { current.name = name; },

      async replace(blob, kind, extra, ext) {
        const name = await uniqueName(producedName(current.name, kind, extra, ext), folderId ?? rec.folderId ?? null);
        const saved = await Storage.save(
          { name, kind, bucket: 'recent', folderId: folderId ?? rec.folderId ?? null, tags: rec.tags },
          blob
        );
        current = { id: saved.id, kind, name: saved.name };
        derived = true;
        return { created: saved.name };
      },

      async branch(content, kind, suffix) {
        const name = await uniqueName(producedName(current.name, kind, suffix), folderId ?? rec.folderId ?? null);
        const saved = await Storage.save(
          { name, kind, bucket: 'recent', folderId: folderId ?? rec.folderId ?? null },
          content
        );
        current = { id: saved.id, kind, name: saved.name };
        derived = true;
        return { created: saved.name };
      }
    };

    for (const [i, step] of actions.entries()) {
      if (this.cancelled) break;
      await this._gate();
      const def = BATCH_ACTIONS[step.id];
      if (!def) throw new Error('that action no longer exists');
      hooks.onStep?.({ index, step: i, total: actions.length, label: def.label });

      /* A step whose conditions do not hold is SKIPPED, not failed. "Compress
         it only if it is over 5 MB" must leave small files alone quietly, not
         report an error for every one of them. */
      if (step.when?.length) {
        const rec = await Storage.get(ctx.id);
        if (!rec || !(await Conditions.all(step.when, rec))) {
          notes.push(`skipped ${def.label} — ${Conditions.describe(step.when)} did not hold`);
          continue;
        }
      }

      const out = await def.run(ctx, step.arg);
      if (out?.note) notes.push(out.note);
      if (out?.created) notes.push(`created ${out.created}`);
    }

    /* Only now, and only if a new file actually exists to stand in its place.
       Trashing the original when every step merely tagged or moved it would
       delete the file the user was organising. */
    if (output === 'replace' && derived && current.id !== rec.id) {
      await Storage.trash(rec.id);
      notes.push('original moved to the trash');
    }

    return { endedOn: current, notes };
  }
};
