/* Fylunor — automatic backup to the user's own Google Drive.
 *
 * `drive.js` already knew how to upload; what was missing was deciding WHEN,
 * reporting honestly on what happened, and handling the case where the copy in
 * Drive and the copy on the device have both moved on.
 *
 * Three things this deliberately does not pretend to do:
 *
 *   - It does not run while Fylunor is closed. A web app has no background
 *     process; Periodic Background Sync exists but only for an installed app
 *     with permission granted, and is absent on most browsers. So "automatic"
 *     here means "while Fylunor is open, without being asked" — and the
 *     settings screen says exactly that rather than implying a nightly job.
 *   - It only offers a Wi-Fi-only condition where the browser can actually
 *     report the connection medium. `navigator.connection.type` exists on very
 *     few builds; `effectiveType` describes speed, not medium, and using it
 *     would mean silently uploading over cellular for someone who asked us not
 *     to. Where we cannot tell, the toggle is absent, not broken.
 *   - Likewise charging-only, which needs the Battery Status API.
 *
 * Vault files are never uploaded — that rule lives in Drive.backupAll and is
 * repeated here so an exclusion list cannot accidentally widen it.
 */

const BACKUP_DEFAULTS = {
  auto: false,
  wifiOnly: false,
  chargingOnly: false,
  everyMinutes: 60,
  excludeFolders: []          // folder ids whose files never leave the device
};

const Backup = {
  _timer: null,
  _running: false,

  get prefs() {
    return Object.assign(structuredClone(BACKUP_DEFAULTS), State.data.backupPrefs || {});
  },

  setPrefs(patch) {
    State.set({ backupPrefs: Object.assign(this.prefs, patch) });
    this.schedule();
    return this.prefs;
  },

  /* ---------- what this browser can actually tell us ---------- */

  caps() {
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    return {
      // Only a handful of builds expose the medium. effectiveType is a speed
      // class ('4g'), not an answer to "am I on Wi-Fi".
      network: Boolean(c && typeof c.type === 'string'),
      battery: typeof navigator.getBattery === 'function',
      online: 'onLine' in navigator
    };
  },

  /** Why a run would not start right now. Empty means go. */
  async conditions() {
    const blocked = [];
    const caps = this.caps();

    if (!navigator.onLine) blocked.push('no connection');
    if (!State.data.session || State.data.session.mode !== 'google') blocked.push('not signed in to Google');

    if (this.prefs.wifiOnly && caps.network) {
      const c = navigator.connection;
      if (!['wifi', 'ethernet', 'unknown'].includes(c.type)) blocked.push('not on Wi-Fi');
    }

    if (this.prefs.chargingOnly && caps.battery) {
      try {
        const b = await navigator.getBattery();
        if (!b.charging) blocked.push('not charging');
      } catch { /* the API exists but refused — treat as no constraint */ }
    }

    return { ok: blocked.length === 0, blocked };
  },

  /* ---------- what is waiting ---------- */

  excluded(rec) {
    if (rec.vault) return 'in the Vault';
    if (rec.deletedAt) return 'in the trash';
    if (rec.folderId && this.prefs.excludeFolders.includes(rec.folderId)) {
      return `in ${State.folderById(rec.folderId)?.name || 'an excluded folder'}`;
    }
    return null;
  },

  async pending() {
    return (await Storage.list()).filter(f => f.backup !== 'synced' && !this.excluded(f));
  },

  /** Everything the backup screen needs to tell the truth about state. */
  async health() {
    const all = await Storage.list();
    const eligible = all.filter(f => !this.excluded(f));
    const failed = eligible.filter(f => f.backup === 'failed');
    return {
      total: all.length,
      eligible: eligible.length,
      excluded: all.length - eligible.length,
      synced: eligible.filter(f => f.backup === 'synced').length,
      waiting: eligible.filter(f => f.backup !== 'synced' && f.backup !== 'failed').length,
      failed: failed.length,
      failures: failed.map(f => ({ id: f.id, name: f.name, reason: f.backupError || 'unknown reason' })),
      lastAt: State.data.lastBackupAt || null
    };
  },

  /* ---------- when ---------- */

  dueAt() {
    const last = State.data.lastBackupAt;
    if (!last) return 0;                       // never run — due immediately
    return last + this.prefs.everyMinutes * 60000;
  },

  isDue() { return Date.now() >= this.dueAt(); },

  /**
   * The automatic path. Safe to call often — it decides for itself whether to
   * do anything, and never reports having run when it did not.
   */
  async maybeRun(trigger = 'timer') {
    if (!this.prefs.auto || this._running) return { ran: false, reason: 'off' };
    if (!this.isDue()) return { ran: false, reason: 'not due' };

    const cond = await this.conditions();
    if (!cond.ok) return { ran: false, reason: cond.blocked.join(', ') };

    const waiting = await this.pending();
    if (!waiting.length) {
      // Nothing to send, but the interval should still restart — otherwise a
      // quiet workspace re-checks on every single tick.
      State.set({ lastBackupAt: Date.now() });
      return { ran: false, reason: 'nothing waiting' };
    }

    this._running = true;
    try {
      const r = await Drive.backupAll(null, waiting.map(f => f.id));
      return { ran: true, trigger, ...r };
    } finally {
      this._running = false;
    }
  },

  /** Restart the interval to match the current preferences. */
  schedule() {
    clearInterval(this._timer);
    this._timer = null;
    if (!this.prefs.auto) return;

    // Check often, act rarely: the tick is cheap and maybeRun is the thing that
    // decides. A tick equal to the interval would drift by up to a full period.
    this._timer = setInterval(() => {
      this.maybeRun('timer').then(r => {
        if (r.ran) { Workspace.reload().then(() => App.refresh()); }
      }).catch(err => console.warn('Automatic backup failed', err));
    }, 60000);
  },

  /** Called once at startup. */
  start() {
    this.schedule();
    if (this.prefs.auto) {
      // A moment after launch, so it never competes with first paint.
      setTimeout(() => this.maybeRun('startup').catch(() => {}), 8000);
    }
  },

  /* ---------- restore, with conflicts surfaced ---------- */

  /**
   * Compare the Drive folder with what is on the device.
   *
   * The old restore only asked "is this already here?" and skipped if so, which
   * silently ignored a Drive copy that had moved on since. Three outcomes now:
   * `new` (only in Drive), `conflict` (both, and the Drive copy is newer), and
   * `same`. Nothing is written until the user picks.
   */
  async restorePlan() {
    const remote = await Drive.list();
    const local = await Storage.listAll();
    const byDriveId = new Map(local.filter(f => f.driveId).map(f => [f.driveId, f]));

    const fresh = [], conflicts = [], unchanged = [];
    for (const r of remote) {
      const mtime = new Date(r.modifiedTime).getTime();
      const l = byDriveId.get(r.id);
      if (!l) { fresh.push({ remote: r, mtime }); continue; }
      // A second of slack: Drive's timestamp is set when the upload lands, which
      // is always a little after the local save it came from.
      if (mtime > (l.updatedAt || 0) + 1000) conflicts.push({ remote: r, local: l, mtime });
      else unchanged.push({ remote: r, local: l, mtime });
    }
    return { fresh, conflicts, unchanged, remoteCount: remote.length };
  },

  /** Pull down everything that only exists in Drive. */
  async restoreNew(plan, onProgress) {
    let restored = 0;
    for (const [i, item] of plan.fresh.entries()) {
      onProgress?.(i, plan.fresh.length, item.remote.name);
      const blob = await Drive.download(item.remote.id);
      const rec = await Storage.save({
        name: item.remote.name,
        kind: kindFromName(item.remote.name),
        driveId: item.remote.id,
        createdAt: item.mtime
      }, blob);
      /* save() downgrades 'synced' to 'pending' on purpose — new content
         normally means the Drive copy is now stale. A restore is the one case
         where that is backwards: these bytes came FROM Drive, so marking them
         pending would queue an immediate re-upload of what we just downloaded. */
      await Storage.patch(rec.id, { backup: 'synced', backupError: null });
      restored++;
    }
    return restored;
  },

  /**
   * Take the Drive copy of a file that exists in both places.
   *
   * Storage.save() snapshots the outgoing bytes on the way past, so the local
   * copy this replaces lands in that file's version history and the choice is
   * reversible.
   */
  async takeRemote(conflict) {
    const blob = await Drive.download(conflict.remote.id);
    await Storage.save({ ...conflict.local, id: conflict.local.id }, blob);
    // Same reason as restoreNew: these bytes are the Drive copy, not a change to it.
    await Storage.patch(conflict.local.id, { backup: 'synced', backupError: null });
    return true;
  },

  /** Keep what is on the device and push it over the Drive copy. */
  async keepLocal(conflict) {
    const blob = await Storage.blob(conflict.local.id, MIME[conflict.local.kind]);
    if (!blob) throw new Error('the local file has no contents');
    const driveId = await Drive.upload(conflict.local, blob);
    await Storage.patch(conflict.local.id, { driveId, backup: 'synced', backupError: null });
    return true;
  }
};
