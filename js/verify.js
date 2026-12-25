/* Fylunor — backup verification and selective restore (§53).
 *
 * A backup nobody has ever restored is not yet a backup. Everything here exists
 * to answer one question honestly: *if this device were lost right now, would
 * the Drive copy actually come back?*
 *
 * TWO DEPTHS, BECAUSE ONE OF THEM COSTS REAL MONEY.
 * A quick check compares what Drive already reports — presence, size, date —
 * and downloads nothing. A full check downloads every backed-up file and
 * compares its bytes. The second is the only one that can prove a file is
 * intact, and on a phone on mobile data it is also the one that costs the user,
 * so it is offered as a choice with the cost stated rather than run behind
 * their back.
 *
 * A TEST RESTORE WRITES NOTHING. It downloads a file, checks it arrives whole
 * and readable, and throws the copy away. That is the entire point: proving the
 * backup works must never be able to damage what is on the device. Every other
 * "restore" in this app can overwrite something; this one cannot.
 *
 * SIZE IS NOT PROOF, and the report says so. Two different files of the same
 * length pass a quick check. It is a useful smoke test for "is it there at
 * all", not evidence of integrity — and a verification tool that overstated
 * itself would be worse than none.
 */

const Verify = {
  /* Drive reports sizes as strings, and reports none at all for Google-native
     files. Absent is not zero. */
  _size(entry) {
    const n = Number(entry?.size);
    return Number.isFinite(n) ? n : null;
  },

  async sha256(buf) {
    if (!globalThis.crypto?.subtle?.digest) return null;
    const h = await crypto.subtle.digest('SHA-256', buf);
    return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
  },

  /**
   * Check the backup.
   *
   * @param deep  false → metadata only, nothing downloaded
   *              true  → every file downloaded and compared byte for byte
   */
  async run({ deep = false } = {}, onProgress) {
    if (!State.isSignedIn) throw new Error('Sign in with Google — the backup lives in your own Drive.');

    onProgress?.({ what: 'Asking Drive what it holds' });
    const remote = await Drive.list();
    const byId = new Map(remote.map(r => [r.id, r]));

    const local = (await Storage.list()).filter(f => !Backup.excluded(f));
    const rows = [];

    for (const [i, f] of local.entries()) {
      onProgress?.({ what: `Checking ${f.name}`, index: i, total: local.length });

      if (!f.driveId) {
        rows.push({ id: f.id, name: f.name, state: 'not-backed-up',
          detail: f.backup === 'failed' ? (f.backupError || 'the last backup failed') : 'has never been backed up' });
        continue;
      }
      const entry = byId.get(f.driveId);
      if (!entry) {
        /* The worst finding this can produce: the app believes a file is safe
           and Drive does not have it. Usually the Drive copy was deleted by
           hand. */
        rows.push({ id: f.id, name: f.name, state: 'missing',
          detail: 'this file is marked backed up, but Drive no longer has it' });
        continue;
      }

      const size = this._size(entry);
      if (size !== null && f.size != null && size !== f.size) {
        rows.push({ id: f.id, name: f.name, state: 'differs',
          detail: `Drive has ${humanSize(size)}, this device has ${humanSize(f.size)}` });
        continue;
      }

      if (!deep) {
        rows.push({ id: f.id, name: f.name, state: 'present',
          detail: size === null ? 'present on Drive' : `present, ${humanSize(size)}` });
        continue;
      }

      try {
        const [there, here] = await Promise.all([
          Drive.download(f.driveId).then(b => b.arrayBuffer()),
          Storage.blob(f.id).then(b => b ? b.arrayBuffer() : null)
        ]);
        if (!here) {
          rows.push({ id: f.id, name: f.name, state: 'local-unreadable',
            detail: 'the copy on this device could not be read' });
          continue;
        }
        const [a, b] = await Promise.all([this.sha256(there), this.sha256(here)]);
        if (a && b) {
          rows.push(a === b
            ? { id: f.id, name: f.name, state: 'verified', detail: 'byte for byte identical' }
            : { id: f.id, name: f.name, state: 'differs', detail: 'the two copies are not the same file' });
        } else {
          /* No secure context, so no real hash. Falling back to a length
             comparison is stated as what it is rather than reported as
             "verified". */
          rows.push({ id: f.id, name: f.name,
            state: there.byteLength === here.byteLength ? 'present' : 'differs',
            detail: there.byteLength === here.byteLength
              ? 'same length — this device cannot compute a checksum, so the contents were not compared'
              : 'the two copies are different lengths' });
        }
      } catch (err) {
        rows.push({ id: f.id, name: f.name, state: 'unreachable',
          detail: err.message || 'the Drive copy could not be downloaded' });
      }
    }

    /* Files on Drive that this device knows nothing about. Not a fault — it is
       usually another device's work, and it is exactly what a restore would
       bring back — so it is reported separately from the problems. */
    const known = new Set(local.map(f => f.driveId).filter(Boolean));
    const onlyOnDrive = remote.filter(r => !known.has(r.id) && r.name !== 'fylunor-sync.json');

    const count = s => rows.filter(r => r.state === s).length;
    return {
      deep,
      rows,
      onlyOnDrive: onlyOnDrive.map(r => ({ id: r.id, name: r.name, size: this._size(r) })),
      total: rows.length,
      good: count('verified') + count('present'),
      problems: rows.filter(r => ['missing', 'differs', 'unreachable', 'local-unreadable', 'not-backed-up'].includes(r.state)),
      verified: count('verified')
    };
  },

  /**
   * Prove one file can be restored, without restoring it.
   *
   * Downloads the Drive copy, checks it arrives whole and — where the kind
   * allows — that it parses. Nothing is written: the copy is discarded when
   * this returns, which is what makes it safe to run on anything.
   */
  async testRestore(rec) {
    if (!rec?.driveId) throw new Error('That file has not been backed up yet.');

    const blob = await Drive.download(rec.driveId);
    if (!blob || !blob.size) throw new Error('Drive returned an empty file.');

    const checks = [`Downloaded ${humanSize(blob.size)}`];
    let readable = true;

    try {
      if (['pdf', 'scan'].includes(rec.kind)) {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        if (PdfSec.isEncrypted(bytes)) checks.push('Password protected, so its pages were not counted');
        else checks.push(`Opens as a PDF of ${await PdfView.pageCount(bytes)} page(s)`);
      } else if (rec.kind === 'image') {
        const bmp = await createImageBitmap(blob);
        checks.push(`Decodes as an image, ${bmp.width} x ${bmp.height}`);
        bmp.close?.();
      } else {
        const text = await blob.text();
        checks.push(text.trim() ? `Contains ${text.length} characters` : 'Downloaded, but it is empty');
        if (!text.trim()) readable = false;
      }
    } catch (err) {
      readable = false;
      checks.push(`It downloaded, but could not be read back: ${err.message || 'unknown error'}`);
    }

    /* Compared against the device's copy where there is one, because "it
       downloads" and "it is the same file" are different claims. */
    let matches = null;
    const here = await Storage.blob(rec.id);
    if (here) {
      const [a, b] = await Promise.all([
        this.sha256(await blob.arrayBuffer()), this.sha256(await here.arrayBuffer())
      ]);
      matches = (a && b) ? a === b : null;
      if (matches === true) checks.push('Identical to the copy on this device');
      if (matches === false) checks.push('Different from the copy on this device');
    }

    return { ok: readable, size: blob.size, checks, matches };
  },

  /**
   * Restore only what was chosen.
   *
   * `Backup.restoreNew` brings down everything new; this brings down a chosen
   * subset, which is what someone recovering one folder after a mistake
   * actually wants. It never overwrites: a file already here is skipped and
   * said to be skipped.
   */
  async restoreSelected(entries, onProgress) {
    const done = [], skipped = []; let far = null;
    const known = new Set((await Storage.listAll()).map(f => f.driveId).filter(Boolean));

    for (const [i, e] of entries.entries()) {
      onProgress?.({ what: `Restoring ${e.name}`, index: i, total: entries.length });
      if (known.has(e.id)) { skipped.push(e.name); continue; }
      try {
        const blob = await Drive.download(e.id);
        await Drive.bring(await Drive.look(e.id) || e, blob, (far ||= await Saved.remote()).files);
        done.push(e.name);
      } catch (err) {
        skipped.push(`${e.name} — ${err.message || 'could not be downloaded'}`);
      }
    }
    return { restored: done, skipped };
  }
};
