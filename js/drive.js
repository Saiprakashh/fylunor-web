/* Fylunor — Google Drive backup.
 *
 * Everything lands in a single "Fylunor" folder inside the user's own Drive.
 * The `drive.file` scope means this app can only ever see files it created —
 * the rest of the user's Drive is invisible to it, by design.
 */

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

const Drive = {
  folderId: null,
  ABOUT: 'id,name,size,modifiedTime,mimeType,trashed,sha256Checksum',

  /* One at a time. An automatic backup and a sync running together would each
     send the same new file. */
  _line: Promise.resolve(),
  turn(fn) { const run = this._line.then(() => fn()); this._line = run.catch(() => {}); return run; },

  async req(url, opts = {}) {
    const token = await Auth.accessToken();
    if (!token) throw new Error('Not signed in to Google');
    const r = await fetch(url, {
      ...opts,
      headers: { Authorization: `Bearer ${token}`, ...(opts.headers || {}) }
    });
    if (!r.ok) {
      const body = await r.text().catch(() => '');
      throw Object.assign(new Error(`Drive ${r.status}: ${body.slice(0, 200)}`), { status: r.status });
    }
    return r;
  },

  /** Find (or create once) the Fylunor folder. */
  async ensureFolder() {
    if (this.folderId) return this.folderId;
    const q = encodeURIComponent(
      `name='${FYLUNOR_CONFIG.driveFolderName}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
    );
    const found = await (await this.req(`${DRIVE_API}/files?q=${q}&fields=files(id,name)`)).json();
    if (found.files?.length) { this.folderId = found.files[0].id; return this.folderId; }

    const made = await (await this.req(`${DRIVE_API}/files?fields=id`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: FYLUNOR_CONFIG.driveFolderName, mimeType: 'application/vnd.google-apps.folder' })
    })).json();
    this.folderId = made.id;
    return this.folderId;
  },

  /** Upload or update one file. Returns what Drive says about it: its id, and the checksum it now has. */
  async upload(rec, blob) {
    const parent = await this.ensureFolder();
    const metadata = {
      name: rec.name,
      mimeType: blob.type || 'application/octet-stream',
      ...(rec.driveId ? {} : { parents: [parent] })
    };

    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
    form.append('file', blob);

    const url = rec.driveId
      ? `${DRIVE_UPLOAD}/${rec.driveId}?uploadType=multipart&fields=${this.ABOUT}`
      : `${DRIVE_UPLOAD}?uploadType=multipart&fields=${this.ABOUT}`;

    return (await this.req(url, { method: rec.driveId ? 'PATCH' : 'POST', body: form })).json();
  },

  /* ---------- one file, two copies ----------
     Every backed-up record remembers `base`: the contents this device and Drive
     last agreed on. If Drive no longer has that, another device wrote there.
     Contents are compared, never clocks: two phones' clocks are not one clock. */

  /** The Drive copy as it is this moment, or null when it is not there (or is in Drive's own trash). */
  async look(driveId) {
    try { const f = await (await this.req(`${DRIVE_API}/files/${driveId}?fields=${this.ABOUT}`)).json(); return f.trashed ? null : f; }
    catch (err) { if (err.status === 404) return null; throw err; }
  },
  /** Has Drive's copy moved on since? null when this device never wrote down what they agreed on. */
  moved(f, base) { return !base ? null : f.sha256Checksum && base.sha ? f.sha256Checksum !== base.sha : f.modifiedTime !== base.at; },
  /** Are these the same bytes? */
  async same(f, blob) {
    if (f.size !== undefined && Number(f.size) !== blob.size) return false;
    if (f.sha256Checksum && globalThis.crypto?.subtle) return await digestHex(await blob.arrayBuffer()) === f.sha256Checksum;
    return sameBytes(new Uint8Array(await blob.arrayBuffer()), new Uint8Array(await (await this.download(f.id)).arrayBuffer()));
  },
  /** Writes down that both sides now have the same. Never a change to the file, so its date stays. */
  async agree(id, f, { was = null, note, updatedAt, ...more } = {}) {
    const rec = await Storage.get(id); if (!rec) return null;
    const still = was === null || rec.updatedAt === was;         // typed in while it was going up: that part still has to go
    return Storage.patch(id, { driveId: f.id, base: { sha: f.sha256Checksum || null, at: f.modifiedTime || null, note: note !== undefined ? note : rec.base?.note }, backupError: null, ...(still ? { backup: 'synced' } : {}), updatedAt: updatedAt ?? rec.updatedAt, metaAt: rec.metaAt || rec.updatedAt, ...more }, { silent: true });
  },
  isOpen(id) { return Boolean(Editor.active && Editor.rec?.id === id); },
  second(name) {
    const [, stem, ext = ''] = name.match(/^(.*?)(\.(?:pdf|docx?|odt|rtf|txt|html?|xlsx?|ods|csv|tsv|p[pot][ts][xm]?|odp|png|jpe?g|webp|gif|json))?$/i) || [null, name];
    return `${stem} (second copy, ${new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'short' })})${ext}`;
  },
  /** Drive's copy takes this file's place here. What it replaces goes into the file's history. */
  async take(rec, f, blob, notes = {}, updatedAt = null) {
    const n = notes[f.id]?.props, own = n && typeof n === 'object' && !Array.isArray(n), props = { ...(own ? n : rec.props) };
    if (!own) for (const k of Saved.OMIT) delete props[k];       // words read by OCR belong to the old contents
    await Storage.save({ ...rec, props, thumb: null }, blob);
    return this.agree(rec.id, f, { note: own ? Saved.key(n) : undefined, updatedAt: updatedAt || new Date(f.modifiedTime).getTime() || undefined });
  },
  /** One changed file. 'sent', 'both' (another device changed it too, and both are kept) or 'busy' (open right now). */
  async put(rec, blob, notes) {
    const f = rec.driveId ? await this.look(rec.driveId) : null;
    if (f) {
      if (await this.same(f, blob)) {
        if (f.name !== rec.name) await this.req(`${DRIVE_API}/files/${f.id}?fields=id`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: rec.name }) });
        await this.agree(rec.id, f, { was: rec.updatedAt }); return { how: 'sent' };
      }
      // Backed up by an older Fylunor, which wrote nothing down: if this file's own history has it, it is ours. Otherwise dates are all there is.
      if (this.moved(f, rec.base) ?? (!(await Versions.list(rec.id)).some(v => v.hash === f.sha256Checksum) && new Date(f.modifiedTime).getTime() > (rec.updatedAt || 0) + 1000)) {
        if (this.isOpen(rec.id)) return { how: 'busy' };
        const theirs = await this.download(f.id), all = await notes(), now = await Storage.get(rec.id);
        if (!now || now.updatedAt !== rec.updatedAt || this.isOpen(rec.id)) return { how: 'busy' };
        // The copy first: until it is safe, nothing is replaced.
        const copy = await Storage.save({ ...rec, id: Storage.newId(), driveId: null, base: null, metaAt: null, name: this.second(rec.name), backup: 'pending' }, blob);
        await Storage.patch(copy.id, { updatedAt: rec.updatedAt }, { silent: true });
        await this.take(rec, f, theirs, all);
        return { how: 'both', copy: await Storage.get(copy.id) };
      }
    }
    await this.agree(rec.id, await this.upload({ ...rec, driveId: f?.id || null }, blob), { was: rec.updatedAt });
    return { how: 'sent' };
  },

  async list() {
    const parent = await this.ensureFolder();
    const q = encodeURIComponent(`'${parent}' in parents and trashed=false`), all = [];
    // Drive gives a hundred at a time unless asked, and never says it left any out.
    for (let page = ''; ;) {
      const r = await (await this.req(`${DRIVE_API}/files?q=${q}&fields=nextPageToken,files(${this.ABOUT})&orderBy=modifiedTime desc&pageSize=1000${page && `&pageToken=${encodeURIComponent(page)}`}`)).json();
      all.push(...(r.files || []));
      if (!(page = r.nextPageToken || '')) break;
    }
    // The app's own two notes are not somebody's files.
    return all.filter(f => ![SYNC_MANIFEST, Saved.FILE].includes(f.name));
  },

  /** The ids of the app's own notes of this name, oldest first. */
  async named(name) {
    const q = encodeURIComponent(`name='${name}' and '${await this.ensureFolder()}' in parents and trashed=false`);
    return ((await (await this.req(`${DRIVE_API}/files?q=${q}&fields=files(id)&orderBy=createdTime`)).json()).files || []).map(f => f.id);
  },
  async putJson(name, data, id = null) {
    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(id ? {} : { name, mimeType: 'application/json', parents: [await this.ensureFolder()] })], { type: 'application/json' }));
    form.append('file', new Blob([JSON.stringify(data)], { type: 'application/json' }));
    return (await (await this.req(`${DRIVE_UPLOAD}${id ? `/${id}` : ''}?uploadType=multipart&fields=id`, { method: id ? 'PATCH' : 'POST', body: form })).json()).id;
  },

  async download(driveId) {
    const r = await this.req(`${DRIVE_API}/files/${driveId}?alt=media`);
    return r.blob();
  },

  /* ---------- orchestration ---------- */

  /**
   * Back up every local file that isn't synced yet.
   * `ids` narrows it to a chosen set — a batch action must upload what was
   * selected and nothing else, or the count reported back would be a fiction.
   */
  backupAll(onProgress, ids = null) { return this.turn(() => this.backupNow(onProgress, ids)); },
  async backupNow(onProgress, ids = null) {
    const scope = ids ? new Set(ids) : null;
    // Vault files never leave the device. Their bytes are encrypted and would
    // be safe to upload, but choosing to put someone's sealed documents in the
    // cloud is not a default to make on their behalf.
    const pending = (await Storage.list())
      .filter(f => !f.vault && f.backup !== 'synced' && (!scope || scope.has(f.id)))
      // Excluded folders are excluded however the backup was started — a manual
      // "Back up now" must not quietly upload what the settings said to keep off.
      .filter(f => typeof Backup === 'undefined' || !Backup.excluded(f));
    if (!pending.length) return { uploaded: 0, failed: 0, both: 0, busy: 0, ...await this.saved() };

    State.set({ backup: 'syncing' });
    onProgress?.(0, pending.length);

    let uploaded = 0, failed = 0, both = 0, busy = 0, far = null;
    const notes = async () => (far ||= await Saved.remote()).files;
    // An array walked by index: a file kept twice adds its copy to the end.
    for (let i = 0; i < pending.length; i++) {
      const rec = pending[i];
      try {
        const blob = await Storage.blob(rec.id, MIME[rec.kind]);
        if (!blob) {
          await Storage.patch(rec.id, { backup: 'failed', backupError: 'the file has no contents', updatedAt: rec.updatedAt });
          failed++; continue;
        }
        const r = await this.put(rec, blob, notes);
        if (r.how === 'busy') busy++;
        else if (r.how === 'both') { both++; pending.push(r.copy); }
        else uploaded++;
      } catch (err) {
        console.warn('Backup failed for', rec.name, err);
        // Keep the reason. "3 failed" with no explanation is not a report.
        await Storage.patch(rec.id, { backup: 'failed', backupError: err.message || 'upload failed', updatedAt: rec.updatedAt });
        failed++;
      }
      onProgress?.(i + 1, pending.length);
    }

    const more = await this.saved();
    State.set({ backup: failed ? 'failed' : 'synced', lastBackupAt: Date.now() });
    return { uploaded, failed, both, busy, ...more };
  },
  /** Templates, quick text and what files keep beside their contents. Trouble here never makes the files look unsaved. */
  async saved() {
    try { return { saved: await Saved.push(), savedError: null }; }
    catch (err) { console.warn('Could not back up templates and quick text', err); return { saved: null, savedError: err.message || 'upload failed' }; }
  },

  /** A file from Drive that is not here yet. */
  async bring(f, blob, notes, how = {}) {
    const meta = await Saved.record(f, blob, notes), at = new Date(f.modifiedTime).getTime() || Date.now();
    const rec = await Storage.save({ createdAt: at, bucket: 'recent', ...meta, ...how }, blob);
    /* Not a change to Drive: save() alone would queue it to go straight back up.
       And it knows nothing about its tags or folder yet, so whatever another
       device says about those is newer (metaAt 1). */
    return this.agree(rec.id, f, { note: notes[f.id] ? Saved.key(notes[f.id].props) : undefined, updatedAt: how.updatedAt, metaAt: how.metaAt || 1 });
  },

  /** Pull anything in the Drive folder that isn't here yet. */
  restore() { return this.turn(() => this.restoreNow()); },
  async restoreNow() {
    const remote = await this.list();
    // listAll, not list: a file sitting in the trash is still on the device, and
    // restoring must not bring back a second copy of it.
    const localIds = new Set((await Storage.listAll()).map(f => f.driveId).filter(Boolean));
    let restored = 0;
    const far = await Saved.remote();

    for (const f of remote) {
      if (localIds.has(f.id)) continue;
      await this.bring(f, await this.download(f.id), far.files);
      restored++;
    }
    const plan = await Saved.plan(far);
    await Saved.apply(plan);
    return { files: restored, saved: [...plan.fresh, ...plan.newer.map(n => n.far)] };
  }
};

const MIME = {
  doc: 'text/html',
  sheet: 'text/csv',
  pdf: 'application/pdf',
  image: 'image/png',
  scan: 'application/pdf',
  deck: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  text: 'text/plain',
  // Forms and the rest are Fylunor's own JSON. They export to PDF for sharing;
  // the JSON is what keeps them editable.
  form: 'application/json',
  invoice: 'application/json',
  resume: 'application/json'
};

function kindFromName(name) {
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (['html', 'htm', 'txt', 'doc', 'docx', 'docm', 'dotx', 'dot', 'odt', 'ott', 'fodt', 'rtf', 'md', 'markdown', 'epub', 'eml', 'msg', 'fb2', 'mht', 'mhtml', 'mobi', 'azw', 'azw3', 'prc', 'ipynb'].includes(ext)) return 'doc';
  if (['csv', 'tsv', 'xls', 'xlsx', 'xlsm', 'xltx', 'xlt', 'ods', 'ots', 'fods', 'xlsb', 'dbf', 'ofx', 'qfx', 'qif'].includes(ext)) return 'sheet';
  if (['ppt', 'pptx', 'pptm', 'pps', 'ppsx', 'pot', 'potx', 'odp', 'otp'].includes(ext)) return 'deck';
  if (ext === 'pdf') return 'pdf';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'svg', 'ico', 'jfif', 'tif', 'tiff', 'heic', 'heif', 'psd', 'dng', 'cr2', 'nef', 'nrw', 'arw', 'orf', 'rw2', 'pef', 'srw', 'raf'].includes(ext)) return 'image';
  return Formats.PLAIN.test(name) ? 'text' : 'doc';
}
