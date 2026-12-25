/* Fylunor — signing sequences (§27).
 *
 * Several people signing one document, in an order, with a record of what
 * happened.
 *
 * EVERYONE SIGNS ON THIS DEVICE. Nothing is emailed, nothing is uploaded, no
 * link is sent, and no signer is notified — this app has no way to reach them
 * and pretending otherwise would be the worst kind of lie in a signing feature.
 * What it does is hold the sequence: who still has to sign, whose turn it is,
 * and what each of them agreed to. You hand over the phone, or open it again
 * when the next person is in front of you.
 *
 * §27 SAYS DO NOT EXAGGERATE LEGAL VALIDITY, and this does not. There is no
 * identity verification here: the app records that someone signing as "Priya
 * Sharma" applied a signature at a time, not that they were Priya Sharma. The
 * completion certificate says exactly that, in those words, so a document
 * carrying it cannot be waved around as something it is not.
 *
 * WHAT IS TAMPER-EVIDENT, AND WHAT THAT MEANS. The SHA-256 of the finished
 * bytes is recorded in the audit and printed on the certificate. Anyone can
 * recompute it and see whether the document they are holding is the one that
 * was signed. That detects a later change; it does not prevent one, and it is
 * not a cryptographic signature binding a person to the document. The
 * difference is stated wherever the hash is shown.
 */

const SIGNING_FIELDS = {
  signature: { label: 'Signature', required: true },
  initials:  { label: 'Initials' },
  date:      { label: 'Date signed' },
  name:      { label: 'Printed name' }
};

const Signing = {
  FIELDS: SIGNING_FIELDS,

  newId(p = 'sg') { return `${p}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`; },

  /* ---------- storage ---------- */

  all() { return Storage.tx(['signings'], 'readonly', s => s.getAll()).then(r => r || []); },
  get(id) { return Storage.tx(['signings'], 'readonly', s => s.get(id)); },

  async forFile(fileId) {
    return (await this.all()).find(s => s.fileId === fileId && !s.abandonedAt) || null;
  },

  async put(rec) {
    rec.updatedAt = Date.now();
    await Storage.tx(['signings'], 'readwrite', s => s.put(rec));
    return rec;
  },

  /* ---------- creating ---------- */

  /**
   * Start a sequence over a document.
   *
   * @param signers [{ name, role, fields:[], placement }]
   * @param order   'sequence' — each waits for the one before
   *                'any'      — anyone may sign at any time
   */
  async start(rec, { title, signers, order = 'sequence', expiresAt = null }) {
    if (!signers?.length) throw new Error('A signing needs at least one signer.');
    if (await this.forFile(rec.id)) {
      throw new Error('This document already has a signing in progress.');
    }

    const now = Date.now();
    const sequence = {
      id: this.newId(),
      fileId: rec.id,
      fileName: rec.name,
      title: title || rec.name,
      order,
      expiresAt,
      createdAt: now,
      updatedAt: now,
      completedAt: null,
      abandonedAt: null,
      signers: signers.map((s, i) => ({
        id: this.newId('sgr'),
        position: i,
        name: String(s.name || '').trim() || `Signer ${i + 1}`,
        role: String(s.role || '').trim(),
        /* `signature` is always required — a signer who signs nothing is not a
           signer. The rest are the document's own requirements. */
        fields: [...new Set(['signature', ...(s.fields || [])])],
        placement: s.placement || null,
        signedAt: null,
        signatureId: null,
        note: ''
      })),
      audit: [{ at: now, event: 'created', detail: `${signers.length} signer(s), ${order === 'sequence' ? 'in order' : 'any order'}` }]
    };
    return this.put(sequence);
  },

  /* ---------- state ---------- */

  expired(seq, now = Date.now()) {
    return Boolean(seq.expiresAt && !seq.completedAt && now > new Date(seq.expiresAt).getTime());
  },

  /** Whose turn it is, or null when nobody can sign right now. */
  next(seq) {
    if (seq.completedAt || seq.abandonedAt || this.expired(seq)) return null;
    const unsigned = seq.signers.filter(s => !s.signedAt);
    if (!unsigned.length) return null;
    return seq.order === 'sequence'
      ? unsigned.sort((a, b) => a.position - b.position)[0]
      : unsigned[0];
  },

  /** Can this particular signer sign now? */
  canSign(seq, signerId) {
    if (seq.completedAt || seq.abandonedAt || this.expired(seq)) return false;
    const signer = seq.signers.find(s => s.id === signerId);
    if (!signer || signer.signedAt) return false;
    if (seq.order !== 'sequence') return true;
    // In order: everyone before this one must have signed.
    return seq.signers.filter(s => s.position < signer.position).every(s => s.signedAt);
  },

  progress(seq) {
    const done = seq.signers.filter(s => s.signedAt).length;
    return {
      done, total: seq.signers.length,
      percent: Math.round((done / seq.signers.length) * 100),
      complete: Boolean(seq.completedAt),
      expired: this.expired(seq),
      waitingOn: this.next(seq)
    };
  },

  /* ---------- signing ---------- */

  /**
   * Apply one signer's signature to the document.
   *
   * The file is REPLACED in place, because a signing sequence over a moving
   * target is meaningless — the second signer must be signing what the first
   * one signed. Storage.save snapshots the outgoing bytes into version
   * history, so every intermediate state is still recoverable.
   */
  async sign(seqId, signerId, { signatureId, note = '' } = {}) {
    const seq = await this.get(seqId);
    if (!seq) throw new Error('That signing no longer exists.');
    if (this.expired(seq)) throw new Error('That signing passed its date and can no longer be signed.');
    if (!this.canSign(seq, signerId)) {
      const waiting = this.next(seq);
      throw new Error(waiting
        ? `It is ${waiting.name}'s turn to sign first.`
        : 'That signer cannot sign right now.');
    }

    const signer = seq.signers.find(s => s.id === signerId);
    const rec = await Storage.get(seq.fileId);
    if (!rec) throw new Error('The document is no longer here.');

    const sigBlob = await Signatures.blob(signatureId);
    if (!sigBlob) throw new Error('That signature is no longer saved.');

    const bytes = new Uint8Array(await Storage.bytes(rec.id));
    if (PdfSec.isEncrypted(bytes)) throw new Error('The document is password protected.');

    const out = await Signatures.apply(bytes, sigBlob,
      signer.placement || Signatures.placements()[0] || { page: 'last', corner: 'bottom-right' });

    await Storage.save({ ...rec, id: rec.id }, out.blob);

    signer.signedAt = Date.now();
    signer.signatureId = signatureId;
    signer.note = String(note || '').slice(0, 300);
    seq.audit.push({
      at: signer.signedAt, event: 'signed', who: signer.name,
      detail: `signed on page ${out.pages.join(', ')}${signer.role ? ` as ${signer.role}` : ''}`
    });

    if (seq.signers.every(s => s.signedAt)) {
      seq.completedAt = Date.now();
      const finalBytes = new Uint8Array(await Storage.bytes(rec.id));
      seq.hash = await this._hash(finalBytes);
      seq.audit.push({ at: seq.completedAt, event: 'completed',
        detail: seq.hash ? `document checksum ${seq.hash.slice(0, 16)}…` : 'completed' });
    }

    await this.put(seq);
    return { sequence: seq, pages: out.pages, complete: Boolean(seq.completedAt) };
  },

  async _hash(bytes) {
    if (!globalThis.crypto?.subtle?.digest) return null;
    const h = await crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
  },

  /** Stop a sequence without deleting anything. The document keeps its signatures. */
  async abandon(seqId, why = '') {
    const seq = await this.get(seqId);
    if (!seq) return null;
    seq.abandonedAt = Date.now();
    seq.audit.push({ at: seq.abandonedAt, event: 'stopped', detail: why || 'stopped by the user' });
    return this.put(seq);
  },

  /* ---------- the completion certificate ---------- */

  /**
   * A page appended to the finished document listing who signed and when.
   *
   * Everything on it is something this device actually observed. It carries no
   * claim about identity, because none was verified, and it says so — a
   * certificate that implied otherwise would be the most misleading thing this
   * app could produce.
   */
  async certificate(seq) {
    const { PDFDocument, StandardFonts, rgb } = PdfOps.lib;
    const rec = await Storage.get(seq.fileId);
    if (!rec) throw new Error('The document is no longer here.');

    const bytes = new Uint8Array(await Storage.bytes(rec.id));
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);

    const page = doc.addPage([595, 842]);
    const ink = rgb(0.04, 0.18, 0.18);
    const grey = rgb(0.42, 0.45, 0.45);
    let y = 780;
    const line = (text, { size = 10, f = font, colour = ink, gap = 16 } = {}) => {
      page.drawText(PdfText.safe(text), { x: 56, y, size, font: f, color: colour });
      y -= gap;
    };

    line('Signing record', { size: 18, f: bold, gap: 30 });
    line(seq.title, { size: 12, f: bold, gap: 24 });
    line(`Started ${new Date(seq.createdAt).toLocaleString()}`, { colour: grey });
    line(`Completed ${new Date(seq.completedAt || Date.now()).toLocaleString()}`, { colour: grey, gap: 28 });

    line('Signers', { size: 12, f: bold, gap: 20 });
    for (const s of seq.signers) {
      line(`${s.name}${s.role ? ` — ${s.role}` : ''}`, { size: 11, f: bold });
      line(s.signedAt ? `Signed ${new Date(s.signedAt).toLocaleString()}` : 'Did not sign', { colour: grey });
      if (s.note) line(`Note: ${s.note}`, { colour: grey });
      y -= 8;
    }

    y -= 8;
    line('Checksum of this document at completion', { size: 12, f: bold, gap: 18 });
    if (seq.hash) {
      line(seq.hash.slice(0, 32), { size: 8, colour: grey, gap: 12 });
      line(seq.hash.slice(32), { size: 8, colour: grey, gap: 22 });
    } else {
      line('Not recorded — this device could not compute one.', { colour: grey, gap: 22 });
    }

    /* The part that keeps this honest. Deliberately not smaller than the rest. */
    line('What this record does and does not say', { size: 12, f: bold, gap: 18 });
    for (const t of [
      'Every signer signed on one device, in person. Nothing was sent to anyone,',
      'and no signer was contacted by this app.',
      'Fylunor did not verify anyone’s identity. This records that a signature was',
      'applied under each name at the time shown — not who applied it.',
      'The checksum lets anyone check whether this document has changed since it was',
      'completed. It does not prevent a change, and it is not a cryptographic',
      'signature binding a person to the document.'
    ]) line(t, { size: 9, colour: grey, gap: 13 });

    const outBytes = await doc.save();
    return new Blob([outBytes], { type: 'application/pdf' });
  }
};
