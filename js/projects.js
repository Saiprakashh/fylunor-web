/* Fylunor — project workspaces.
 *
 * "Everything for the visa application, in one place." A project is a grouping
 * — files, checklists, a few tasks, a deadline — laid over a workspace that
 * carries on working exactly as it did.
 *
 * A PROJECT REFERS TO FILES; IT DOES NOT OWN THEM
 * A file keeps its folder, its name and its bytes when it joins a project, and
 * keeps all three when the project is deleted. That is not an implementation
 * detail, it is the safety property: "delete project" is precisely the phrase a
 * person reads as "delete everything in it", so the grouping is the only thing
 * that can go. Membership is a list of ids on the project record, never a field
 * written onto the file, so there is no path by which removing a project can
 * reach a document.
 *
 * EVERY NUMBER IN THE HEADER IS DERIVED
 * File count, progress, open tasks, next deadline, backup state, last activity
 * — all read from the things themselves each time the project is opened, none
 * of them stored. A summary that is typed once and cached is a summary that is
 * wrong by the end of the week, and this is the screen a person checks to
 * decide whether they can submit.
 *
 * The same honesty as checklists applies to membership: a file that has been
 * trashed or erased since it was added is reported as gone rather than counted,
 * with the name it had.
 *
 * VAULT FILES STAY OUT
 * Encrypted files are not offered for adding. A project's whole purpose is bulk
 * handling — bundle it, back it up, export it — and quietly sweeping a Vault
 * document into that would undo the point of putting it there.
 *
 * ON DEADLINES
 * Stored, shown, and marked when overdue. Not notifications: a web app cannot
 * reliably wake itself, and a reminder that may never arrive is worse than a
 * date on a screen.
 */

const PROJECT_COLOURS = [
  { id: 'clay',   label: 'Clay',   hex: '#A8705A' },
  { id: 'moss',   label: 'Moss',   hex: '#6E7A5A' },
  { id: 'slate',  label: 'Slate',  hex: '#5F6B73' },
  { id: 'plum',   label: 'Plum',   hex: '#7A5C6E' },
  { id: 'ochre',  label: 'Ochre',  hex: '#A88A4A' },
  { id: 'stone',  label: 'Stone',  hex: '#6A625A' }
];

const PROJECT_STATUSES = {
  active:   { label: 'In progress', tone: '' },
  complete: { label: 'Complete',    tone: 'ok' },
  overdue:  { label: 'Overdue',     tone: 'danger' },
  archived: { label: 'Archived',    tone: 'warn' }
};

const Projects = {
  newId: () => 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),

  empty: (name = '') => ({
    id: null,
    name,
    colour: 'clay',
    note: '',
    deadline: null,
    pinned: false,
    archivedAt: null,
    fileIds: [],
    checklistIds: [],
    tasks: [],
    createdAt: null,
    updatedAt: null
  }),

  newTask: (label = '') => ({
    id: 't_' + Math.random().toString(36).slice(2, 8),
    label, done: false, due: null
  }),

  colour(id) { return PROJECT_COLOURS.find(c => c.id === id) || PROJECT_COLOURS[0]; },

  /* ---------- storage ---------- */

  async list({ includeArchived = true } = {}) {
    const all = await Storage.tx(['projects'], 'readonly', s => s.getAll());
    return (all || [])
      .filter(p => includeArchived || !p.archivedAt)
      .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updatedAt || 0) - (a.updatedAt || 0));
  },

  get(id) { return Storage.tx(['projects'], 'readonly', s => s.get(id)); },

  async save(project) {
    const now = Date.now();
    const rec = {
      ...project,
      id: project.id || this.newId(),
      name: (project.name || '').trim() || 'Project',
      fileIds: [...new Set(project.fileIds || [])],
      checklistIds: [...new Set(project.checklistIds || [])],
      tasks: project.tasks || [],
      createdAt: project.createdAt || now,
      updatedAt: now
    };
    await Storage.tx(['projects'], 'readwrite', s => s.put(rec));
    return rec;
  },

  /**
   * The grouping goes; nothing else does.
   *
   * Deliberately does not touch `meta`, `blobs` or `checklists` — a project
   * holds ids, so there is nothing here that could delete a document even by
   * mistake. Checklists made inside a project outlive it and simply stop being
   * attached to anything.
   */
  async remove(id) {
    const p = await this.get(id);
    await Storage.tx(['projects'], 'readwrite', s => s.delete(id));
    if (p && typeof Checklists !== 'undefined') {
      for (const cid of p.checklistIds || []) {
        const c = await Checklists.get(cid);
        if (c && c.projectId === id) await Checklists.save({ ...c, projectId: null });
      }
    }
    return true;
  },

  async duplicate(id) {
    const src = await this.get(id);
    if (!src) return null;
    /* The copy takes the files and tasks but not the checklists: a checklist
       belongs to one submission, and two projects sharing one would have each
       ticking the other's boxes. */
    return this.save({
      ...this.empty(`${src.name} copy`),
      colour: src.colour,
      note: src.note,
      deadline: src.deadline,
      fileIds: [...(src.fileIds || [])],
      tasks: (src.tasks || []).map(t => ({ ...t, id: 't_' + Math.random().toString(36).slice(2, 8), done: false }))
    });
  },

  archive(id, yes = true) {
    return this.get(id).then(p => p && this.save({ ...p, archivedAt: yes ? Date.now() : null }));
  },

  /* ---------- membership ---------- */

  /**
   * Add files to a project.
   *
   * Returns what actually happened rather than a bare count, because three
   * different things can stop a file joining and a user who is told "4 of 7
   * added" deserves to know which three and why.
   */
  async addFiles(id, fileIds) {
    const p = await this.get(id);
    if (!p) return null;
    const added = [], already = [], vaulted = [], missing = [];
    /* Held against what this call has queued as well as what is stored, not
       just the stored list: `save` dedupes so the membership stayed right
       either way, but the same id twice in one selection was counted twice and
       reported as two files added when one arrived. */
    const have = new Set(p.fileIds);
    for (const fid of fileIds) {
      const rec = await Storage.get(fid);
      if (!rec || rec.deletedAt) { missing.push(fid); continue; }
      if (rec.vault) { vaulted.push(rec.name); continue; }
      if (have.has(fid)) { already.push(rec.name); continue; }
      have.add(fid);
      added.push(fid);
    }
    if (added.length) await this.save({ ...p, fileIds: [...p.fileIds, ...added] });
    return { added: added.length, already: already.length, vaulted, missing: missing.length };
  },

  /** Remove a file from the grouping. The file itself is not touched. */
  async removeFile(id, fileId) {
    const p = await this.get(id);
    if (!p) return null;
    return this.save({ ...p, fileIds: p.fileIds.filter(f => f !== fileId) });
  },

  /** Which projects a given file belongs to — for the file's own menu. */
  async forFile(fileId) {
    return (await this.list()).filter(p => (p.fileIds || []).includes(fileId));
  },

  /* ---------- the derived summary ---------- */

  /**
   * Everything the header shows, read from the things themselves.
   *
   * Nothing here is stored on the project. A file trashed elsewhere in the app
   * shows up as gone the next time this runs, without the project having been
   * told anything.
   */
  async resolve(project, { activity = true } = {}) {
    const files = [], gone = [];
    for (const fid of project.fileIds || []) {
      const rec = await Storage.get(fid);
      if (rec && !rec.deletedAt) files.push(rec);
      else gone.push(fid);
    }

    const checklists = [];
    if (typeof Checklists !== 'undefined') {
      for (const cid of project.checklistIds || []) {
        const c = await Checklists.get(cid);
        if (!c) continue;
        const resolved = await Checklists.resolve(c);
        checklists.push({ list: c, resolved, progress: Checklists.progress(resolved) });
      }
    }

    const tasks = project.tasks || [];
    const openTasks = tasks.filter(t => !t.done);

    /* Progress is the checklists' — the only thing in a project that knows what
       "done" means. A project with no checklist has no percentage rather than a
       made-up one, because counting files as progress would call a project
       finished the moment anything at all was added to it. */
    const ready = checklists.reduce((n, c) => n + c.progress.ready, 0);
    const required = checklists.reduce((n, c) => n + c.progress.required, 0);
    const percent = required ? Math.round((ready / required) * 100) : null;

    const dues = [
      project.deadline,
      ...openTasks.map(t => t.due),
      ...checklists.flatMap(c => c.resolved.items.filter(i => i.state !== 'ready').map(i => i.due))
    ].filter(d => d && !isNaN(Date.parse(d)));
    const nextDue = dues.sort((a, b) => new Date(a) - new Date(b))[0] || null;
    const overdue = dues.filter(d => new Date(d) < new Date()).length;

    const notBacked = files.filter(f => f.backup !== 'synced').length;
    const failed = files.filter(f => f.backup === 'failed').length;

    /* The activity lookup reads the whole log, so the callers that only need a
       card — the home screen, the project list — skip it rather than paying for
       it once per project on every workspace reload. */
    let lastActivity = null;
    if (activity && typeof Activity !== 'undefined' && files.length) {
      const ids = new Set(files.map(f => f.id));
      const entries = await Activity.list({ limit: 200 });
      lastActivity = entries.find(e => ids.has(e.fileId)) || null;
    }

    const complete = required > 0 && ready === required && !openTasks.length;
    const status = project.archivedAt ? 'archived'
      : complete ? 'complete'
      : overdue ? 'overdue'
      : 'active';

    return {
      project, files, gone, checklists, tasks, openTasks,
      ready, required, percent, nextDue, overdue,
      bytes: files.reduce((n, f) => n + (f.size || 0), 0),
      backup: failed ? 'failed' : notBacked ? 'pending' : files.length ? 'synced' : null,
      notBacked, lastActivity, status
    };
  },

  /** Card-sized summaries for the list and the home screen. */
  async summaries({ includeArchived = true } = {}) {
    const out = [];
    for (const p of await this.list({ includeArchived })) out.push(await this.resolve(p, { activity: false }));
    return out;
  },

  /** The files, in the order they were added — what a bundle would be built from. */
  bundleItems(summary) {
    return summary.files.map(f => ({ type: 'file', id: f.id, name: f.name }));
  }
};
