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

  async req(url, opts = {}) {
    const token = await Auth.accessToken();
    if (!token) throw new Error('Not signed in to Google');
    const r = await fetch(url, {
      ...opts,
      headers: { Authorization: `Bearer ${token}`, ...(opts.headers || {}) }
    });
    if (!r.ok) {
      const body = await r.text().catch(() => '');
      throw new Error(`Drive ${r.status}: ${body.slice(0, 200)}`);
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

  /** Upload or update one file. Returns the Drive file id. */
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
      ? `${DRIVE_UPLOAD}/${rec.driveId}?uploadType=multipart&fields=id`
      : `${DRIVE_UPLOAD}?uploadType=multipart&fields=id`;

    const res = await (await this.req(url, { method: rec.driveId ? 'PATCH' : 'POST', body: form })).json();
    return res.id;
  },

  async list() {
    const parent = await this.ensureFolder();
    const q = encodeURIComponent(`'${parent}' in parents and trashed=false`);
    const r = await (await this.req(`${DRIVE_API}/files?q=${q}&fields=files(id,name,size,modifiedTime,mimeType)&orderBy=modifiedTime desc`)).json();
    return r.files || [];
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
  async backupAll(onProgress, ids = null) {
    const scope = ids ? new Set(ids) : null;
    // Vault files never leave the device. Their bytes are encrypted and would
    // be safe to upload, but choosing to put someone's sealed documents in the
    // cloud is not a default to make on their behalf.
    const pending = (await Storage.list())
      .filter(f => !f.vault && f.backup !== 'synced' && (!scope || scope.has(f.id)))
      // Excluded folders are excluded however the backup was started — a manual
      // "Back up now" must not quietly upload what the settings said to keep off.
      .filter(f => typeof Backup === 'undefined' || !Backup.excluded(f));
    if (!pending.length) return { uploaded: 0, failed: 0 };

    State.set({ backup: 'syncing' });
    onProgress?.(0, pending.length);

    let uploaded = 0, failed = 0;
    for (const [i, rec] of pending.entries()) {
      try {
        const blob = await Storage.blob(rec.id, MIME[rec.kind]);
        if (!blob) {
          await Storage.patch(rec.id, { backup: 'failed', backupError: 'the file has no contents' });
          failed++; continue;
        }
        const driveId = await this.upload(rec, blob);
        await Storage.patch(rec.id, { driveId, backup: 'synced', backupError: null });
        uploaded++;
      } catch (err) {
        console.warn('Backup failed for', rec.name, err);
        // Keep the reason. "3 failed" with no explanation is not a report.
        await Storage.patch(rec.id, { backup: 'failed', backupError: err.message || 'upload failed' });
        failed++;
      }
      onProgress?.(i + 1, pending.length);
    }

    State.set({ backup: failed ? 'failed' : 'synced', lastBackupAt: Date.now() });
    return { uploaded, failed };
  },

  /** Pull anything in the Drive folder that isn't here yet. */
  async restore() {
    const remote = await this.list();
    // listAll, not list: a file sitting in the trash is still on the device, and
    // restoring must not bring back a second copy of it.
    const localIds = new Set((await Storage.listAll()).map(f => f.driveId).filter(Boolean));
    let restored = 0;

    for (const f of remote) {
      if (localIds.has(f.id)) continue;
      const blob = await this.download(f.id);
      const rec = await Storage.save({
        name: f.name,
        kind: kindFromName(f.name),
        driveId: f.id,
        createdAt: new Date(f.modifiedTime).getTime()
      }, blob);
      // save() turns 'synced' into 'pending' because new content usually means
      // Drive is stale. Restored bytes came from Drive, so say so directly.
      await Storage.patch(rec.id, { backup: 'synced', backupError: null });
      restored++;
    }
    return restored;
  }
};

const MIME = {
  doc: 'text/html',
  sheet: 'text/csv',
  pdf: 'application/pdf',
  image: 'image/png',
  scan: 'application/pdf',
  // Decks and forms are Fylunor's own JSON. They export to PDF for sharing;
  // the JSON is what keeps them editable.
  deck: 'application/json',
  form: 'application/json',
  invoice: 'application/json',
  resume: 'application/json'
};

function kindFromName(name) {
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (['html', 'htm', 'txt', 'doc', 'docx'].includes(ext)) return 'doc';
  if (['csv', 'xls', 'xlsx'].includes(ext)) return 'sheet';
  if (ext === 'pdf') return 'pdf';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) return 'image';
  return 'doc';
}
