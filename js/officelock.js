/* Fylunor — Word, Excel and PowerPoint files: a password put on, taken off, and
 * the things in them that nobody meant to send.
 *
 * Opening a locked file is js/openfile.js (OfficeLock.open). This is the other
 * way round, made the way Office itself makes it since 2010: AES-256, with the
 * password stirred 100,000 times, inside the old "disk in a file" container.
 * Every file locked here is opened again with its password before it is handed
 * over, because a file that nobody can open is worse than none.
 */

/* SHA-512, for stirring a password. The browser's own is fast for one long text
   and slow for a hundred thousand short ones: each call is a trip to another
   thread. This does them where they are. */
const Sha512 = {
  ready() {
    if (this.K) return; const primes = []; for (let n = 2; primes.length < 80; n++) if (primes.every(p => n % p)) primes.push(n);
    const root = (n, k) => { let x = 1n << BigInt(Math.ceil(n.toString(2).length / k) + 1); for (;;) { const y = k === 2 ? (x + n / x) >> 1n : (2n * x + n / (x * x)) / 3n; if (y >= x) return x; x = y; } }, pair = v => { const f = BigInt.asUintN(64, v); return [Number(f >> 32n) | 0, Number(f & 0xFFFFFFFFn) | 0]; };
    this.K = Int32Array.from(primes.flatMap(p => pair(root(BigInt(p) << 192n, 3)))); this.H = Int32Array.from(primes.slice(0, 8).flatMap(p => pair(root(BigInt(p) << 128n, 2)))); this.W = new Int32Array(160);
  },
  /** One block of 128 bytes, already in W, stirred into h. */
  block(h) {
    const { K, W: w } = this;
    for (let i = 32; i < 160; i += 2) {
      const a = w[i - 30], b = w[i - 29], c = w[i - 4], d = w[i - 3];
      const lo = (w[i - 31] >>> 0) + (((b >>> 1 | a << 31) ^ (b >>> 8 | a << 24) ^ (b >>> 7 | a << 25)) >>> 0) + (w[i - 13] >>> 0) + (((d >>> 19 | c << 13) ^ (c >>> 29 | d << 3) ^ (d >>> 6 | c << 26)) >>> 0);
      w[i] = w[i - 32] + ((a >>> 1 | b << 31) ^ (a >>> 8 | b << 24) ^ a >>> 7) + w[i - 14] + ((c >>> 19 | d << 13) ^ (d >>> 29 | c << 3) ^ c >>> 6) + (lo / 4294967296 | 0); w[i + 1] = lo;
    }
    let ah = h[0] | 0, al = h[1] | 0, bh = h[2] | 0, bl = h[3] | 0, ch = h[4] | 0, cl = h[5] | 0, dh = h[6] | 0, dl = h[7] | 0, eh = h[8] | 0, el = h[9] | 0, fh = h[10] | 0, fl = h[11] | 0, gh = h[12] | 0, gl = h[13] | 0, hh = h[14] | 0, hl = h[15] | 0;
    for (let i = 0; i < 160; i += 2) {
      let lo = (hl >>> 0) + (((el >>> 14 | eh << 18) ^ (el >>> 18 | eh << 14) ^ (eh >>> 9 | el << 23)) >>> 0) + ((el & fl ^ ~el & gl) >>> 0) + (K[i + 1] >>> 0) + (w[i + 1] >>> 0);
      const t1h = hh + ((eh >>> 14 | el << 18) ^ (eh >>> 18 | el << 14) ^ (el >>> 9 | eh << 23)) + (eh & fh ^ ~eh & gh) + K[i] + w[i] + (lo / 4294967296 | 0) | 0, t1l = lo | 0;
      lo = (((al >>> 28 | ah << 4) ^ (ah >>> 2 | al << 30) ^ (ah >>> 7 | al << 25)) >>> 0) + ((al & bl ^ al & cl ^ bl & cl) >>> 0);
      const t2h = ((ah >>> 28 | al << 4) ^ (al >>> 2 | ah << 30) ^ (al >>> 7 | ah << 25)) + (ah & bh ^ ah & ch ^ bh & ch) + (lo / 4294967296 | 0) | 0, t2l = lo | 0;
      hh = gh; hl = gl; gh = fh; gl = fl; fh = eh; fl = el; lo = (dl >>> 0) + (t1l >>> 0); eh = dh + t1h + (lo / 4294967296 | 0) | 0; el = lo | 0;
      dh = ch; dl = cl; ch = bh; cl = bl; bh = ah; bl = al; lo = (t1l >>> 0) + (t2l >>> 0); ah = t1h + t2h + (lo / 4294967296 | 0) | 0; al = lo | 0;
    }
    const add = (i, hi, low) => { const lo = (h[i + 1] >>> 0) + (low >>> 0); h[i] = h[i] + hi + (lo / 4294967296 | 0); h[i + 1] = lo; }; add(0, ah, al); add(2, bh, bl); add(4, ch, cl); add(6, dh, dl); add(8, eh, el); add(10, fh, fl); add(12, gh, gl); add(14, hh, hl);
  },
  /** first, then hash(count + what came before) again and again. @param first 64 bytes */
  async spin(first, times) {
    this.ready(); const { W, H } = this, h = new Int32Array(16), v = new DataView(first.buffer, first.byteOffset, 64); for (let i = 0; i < 16; i++) h[i] = v.getInt32(i * 4);
    for (let n = 0; n < times; n++) {
      W[0] = n << 24 | (n & 0xFF00) << 8 | n >>> 8 & 0xFF00 | n >>> 24; for (let i = 0; i < 16; i++) W[i + 1] = h[i]; W[17] = 0x80000000 | 0; for (let i = 18; i < 31; i++) W[i] = 0; W[31] = 68 * 8; h.set(H); this.block(h);
      if (n % 12000 === 11999) await new Promise(r => setTimeout(r));
    }
    const out = new Uint8Array(64), o = new DataView(out.buffer); for (let i = 0; i < 16; i++) o.setInt32(i * 4, h[i]); return out;
  }
};

/* The old "disk in a file" (.doc, .xls, .msg, and everything Office locks). */
const Cfb = {
  /** @param list [[path, bytes]], folders in the path by "/" */
  write(list) {
    const END = 0xFFFFFFFE, NONE = 0xFFFFFFFF, all = [{ name: 'Root Entry', type: 5, kids: [], up: 1 }];
    for (const [path, data] of list) {
      const names = path.split('/'), name = names.pop(); let at = all[0];
      for (const n of names) { let d = at.kids.find(k => k.name === n && k.type === 1); if (!d) { d = { name: n, type: 1, kids: [] }; at.kids.push(d); all.push(d); } at = d; } const f = { name, type: 2, data, kids: [] }; at.kids.push(f); all.push(f);
    }
    all.forEach((e, i) => { e.ix = i; e.left = e.right = e.child = NONE; });
    // In each folder a balanced tree, shorter names first. Those on a last row that is not full are red.
    const tree = (k, full, deep) => { if (!k.length) return NONE; const m = k.length >> 1, e = k[m]; e.up = deep > full ? 0 : 1; e.left = tree(k.slice(0, m), full, deep + 1); e.right = tree(k.slice(m + 1), full, deep + 1); return e.ix; };
    for (const e of all) if (e.kids.length) e.child = tree(e.kids.sort((a, b) => a.name.length - b.name.length || (a.name.toUpperCase() < b.name.toUpperCase() ? -1 : 1)), Math.floor(Math.log2(e.kids.length + 1)), 1);
    // Short ones share small places of 64 bytes, the rest have places of 512.
    const fat = [], runs = [], put = data => { if (!data.length) return END; const from = fat.length, n = Math.ceil(data.length / 512); for (let i = 0; i < n; i++) fat.push(i < n - 1 ? from + i + 1 : END); runs.push([from, data]); return from; }, small = all.filter(e => e.type === 2 && e.data.length < 4096), mini = new Uint8Array(small.reduce((n, e) => n + Math.ceil(e.data.length / 64) * 64, 0)), mf = []; let o = 0;
    for (const e of small) { e.start = e.data.length ? o / 64 : END; mini.set(e.data, o); const n = Math.ceil(e.data.length / 64); for (let i = 0; i < n; i++) mf.push(i < n - 1 ? o / 64 + i + 1 : END); o += n * 64; } while (mf.length % 128) mf.push(NONE);
    for (const e of all) if (e.type === 2 && e.data.length >= 4096) e.start = put(e.data); all[0].start = put(mini); all[0].data = mini; const words = l => { const u = new Uint8Array(l.length * 4), v = new DataView(u.buffer); l.forEach((x, i) => v.setUint32(i * 4, x, true)); return u; }, mfAt = put(words(mf));
    const dir = new Uint8Array(Math.ceil(all.length / 4) * 512), dv = new DataView(dir.buffer);
    for (let i = 0; i < dir.length / 128; i++) { const e = all[i], q = i * 128; if (!e) { for (const k of [68, 72, 76]) dv.setUint32(q + k, NONE, true); continue; } [...e.name].forEach((c, j) => dv.setUint16(q + j * 2, c.charCodeAt(0), true)); dv.setUint16(q + 64, e.name.length * 2 + 2, true); dir[q + 66] = e.type; dir[q + 67] = e.up ?? 1; dv.setUint32(q + 68, e.left, true); dv.setUint32(q + 72, e.right, true); dv.setUint32(q + 76, e.child, true); dv.setUint32(q + 116, e.type === 1 ? 0 : e.start, true); dv.setUint32(q + 120, e.data?.length || 0, true); }
    const dirAt = put(dir), body = fat.length; let nf = 0, nd = 0; for (;;) { const f = Math.ceil((body + nf + nd) / 128), d = f > 109 ? Math.ceil((f - 109) / 127) : 0; if (f === nf && d === nd) break; nf = f; nd = d; }
    for (let i = 0; i < nf; i++) fat.push(0xFFFFFFFD); for (let i = 0; i < nd; i++) fat.push(0xFFFFFFFC); while (fat.length % 128) fat.push(NONE);
    const out = new Uint8Array(512 + (body + nf + nd) * 512), v = new DataView(out.buffer), at = s => 512 + s * 512; out.set([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]); [[24, 0x3E], [26, 3], [28, 0xFFFE], [30, 9], [32, 6]].forEach(([p, n]) => v.setUint16(p, n, true)); [[44, nf], [48, dirAt], [56, 4096], [60, mfAt], [64, mf.length / 128], [68, nd ? body + nf : END], [72, nd]].forEach(([p, n]) => v.setUint32(p, n, true));
    for (let i = 0; i < 109; i++) v.setUint32(76 + i * 4, i < nf ? body + i : NONE, true); for (const [s, d] of runs) out.set(d, at(s)); out.set(words(fat), at(body));
    for (let d = 0; d < nd; d++) { const p = at(body + nf + d); for (let i = 0; i < 127; i++) { const k = 109 + d * 127 + i; v.setUint32(p + i * 4, k < nf ? body + k : NONE, true); } v.setUint32(p + 508, d < nd - 1 ? body + nf + d + 1 : END, true); }
    return out;
  }
};

Object.assign(OfficeLock, {
  NAME: /\.(doc|dot|xls|xlt|xlsb|ppt|pps|pot)[xm]?$/i, NEW: /\.(docx|docm|dotx|dotm|xlsx|xlsm|xltx|xltm|xlsb|pptx|pptm|ppsx|ppsm|potx|potm)$/i, SAY: 'Word, Excel and PowerPoint files',
  slowSpin: OfficeLock.spin,
  async spin(name, salt, pass, times) {
    if (name !== 'SHA-512') return this.slowSpin(name, salt, pass, times);
    const w = new Uint8Array(pass.length * 2), v = new DataView(w.buffer); for (let i = 0; i < pass.length; i++) v.setUint16(i * 2, pass.charCodeAt(i), true); return Sha512.spin(await this.sha(name, salt, w), times);
  },
  /** The same file with a password. @param b the bytes of a .docx, .xlsx or .pptx */
  async close(b, pass) {
    const rnd = n => crypto.getRandomValues(new Uint8Array(n)), sha = (...x) => this.sha('SHA-512', ...x), b64 = u => btoa(String.fromCharCode(...u)), key = u => crypto.subtle.importKey('raw', u, 'AES-CBC', false, ['encrypt']);
    const enc = async (k, iv, d) => { const p = d.length % 16 ? (x => { x.set(d); return x; })(new Uint8Array(Math.ceil(d.length / 16) * 16)) : d; return new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, k, p)).subarray(0, p.length); };       // the last block is only filling
    const salt = rnd(16), base = rnd(16), secret = rnd(32), seed = rnd(16), mac = rnd(64), hash = await this.spin('SHA-512', salt, pass, 100000), part = async (block, d) => enc(await key((await sha(hash, Uint8Array.from(block))).slice(0, 32)), salt, d);
    const k = await key(secret), pack = new Uint8Array(8 + Math.ceil(b.length / 16) * 16); new DataView(pack.buffer).setUint32(0, b.length, true); new DataView(pack.buffer).setUint32(4, Math.floor(b.length / 4294967296), true);
    for (let i = 0; i * 4096 < b.length; i += 64) await Promise.all(Array.from({ length: Math.min(64, Math.ceil(b.length / 4096) - i) }, async (_, j) => { const n = i + j; pack.set(await enc(k, (await sha(base, this.n4(n))).slice(0, 16), b.slice(n * 4096, n * 4096 + 4096)), 8 + n * 4096); }));
    const iv = async block => (await sha(base, Uint8Array.from(block))).slice(0, 16), hm = await crypto.subtle.importKey('raw', mac, { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']), sum = new Uint8Array(await crypto.subtle.sign('HMAC', hm, pack));
    const how = 'saltSize="16" blockSize="16" keyBits="256" hashSize="64" cipherAlgorithm="AES" cipherChaining="ChainingModeCBC" hashAlgorithm="SHA512"', P = 'http://schemas.microsoft.com/office/2006/keyEncryptor/password';
    const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\r\n<encryption xmlns="http://schemas.microsoft.com/office/2006/encryption" xmlns:p="${P}" xmlns:c="http://schemas.microsoft.com/office/2006/keyEncryptor/certificate"><keyData ${how} saltValue="${b64(base)}"/><dataIntegrity encryptedHmacKey="${b64(await enc(k, await iv([0x5f, 0xb2, 0xad, 0x01, 0x0c, 0xb9, 0xe1, 0xf6]), mac))}" encryptedHmacValue="${b64(await enc(k, await iv([0xa0, 0x67, 0x7f, 0x02, 0xb2, 0x2c, 0x84, 0x33]), sum))}"/><keyEncryptors><keyEncryptor uri="${P}"><p:encryptedKey spinCount="100000" ${how} saltValue="${b64(salt)}" encryptedVerifierHashInput="${b64(await part([0xfe, 0xa7, 0xd2, 0x76, 0x3b, 0x4b, 0x9e, 0x79], seed))}" encryptedVerifierHashValue="${b64(await part([0xd7, 0xaa, 0x0f, 0x6d, 0x30, 0x61, 0x34, 0x4e], await sha(seed)))}" encryptedKeyValue="${b64(await part([0x14, 0x6e, 0x0b, 0xe7, 0xab, 0xac, 0xd0, 0xd6], secret))}"/></keyEncryptor></keyEncryptors></encryption>`;
    const info = new Uint8Array([4, 0, 4, 0, 0x40, 0, 0, 0, ...new TextEncoder().encode(xml)]); return Cfb.write([...this.spaces(), ['EncryptionInfo', info], ['EncryptedPackage', pack]]);
  },
  /** The notes Office keeps beside a locked file, saying what kind of lock it is. Always the same. */
  spaces() {
    const n = x => [x & 255, x >>> 8 & 255, x >>> 16 & 255, x >>> 24], s = t => { const o = [...n(t.length * 2)]; for (const c of t) o.push(c.charCodeAt(0), 0); while (o.length % 4) o.push(0); return o; }, one = [1, 0, 0, 0], D = '\u0006DataSpaces/', name = s('StrongEncryptionDataSpace'), id = s('{FF9A3F03-56EF-4613-BDD5-5A41C1D07246}'), entry = [...n(1), ...n(0), ...s('EncryptedPackage'), ...name];
    return [[`${D}Version`, [...s('Microsoft.Container.DataSpaces'), ...one, ...one, ...one]], [`${D}DataSpaceMap`, [...n(8), ...n(1), ...n(entry.length + 4), ...entry]], [`${D}DataSpaceInfo/StrongEncryptionDataSpace`, [...n(8), ...n(1), ...s('StrongEncryptionTransform')]],
      [`${D}TransformInfo/StrongEncryptionTransform/\u0006Primary`, [...n(8 + id.length), ...n(1), ...id, ...s('Microsoft.Container.EncryptionTransform'), ...one, ...one, ...one, ...n(0), ...n(0), ...n(0), ...n(4)]]].map(([p, l]) => [p, Uint8Array.from(l)]);
  },
  /** Locked, and proved: opened again with the same password. */
  async sure(b, pass) {
    const out = await this.close(b, pass), back = await this.open(DocOld.disk(out), pass); if (back.length !== b.length || back.some((x, i) => x !== b[i])) throw new Error('The file could not be locked safely, so nothing was made.'); return out;
  },
  /** A file of the app or of the phone as the Word, Excel or PowerPoint file it is, or becomes. */
  async office(f) {
    if (!f.id) return { name: f.name, blob: f.blob }; const rec = await Storage.get(f.id), base = ToolKit.base(rec.name), got = rec.vault ? await Vault.bytesOf(rec.id) : await Storage.content(rec.id), text = async () => typeof got === 'string' ? got : new Blob([got]).text();
    if (rec.props?.preservedOriginal) return { name: rec.name, blob: got instanceof Blob ? got : new Blob([got]) };
    if (rec.kind === 'doc') return DocOut.file('docx', { name: base, html: DocHtml.clean(await text()), page: rec.props?.page || null });
    if (rec.kind === 'sheet') return SheetOut.make('xlsx', base, await text(), rec.props?.formulas);
    if (rec.kind === 'deck') { const p = await PptxOut.open(got instanceof Blob ? got : new Blob([got])); const blob = await p.save(); p.close(); return { name: `${base}.pptx`, blob }; } throw new Error(`${rec.name} is not a Word, Excel or PowerPoint file.`);
  },
  /** How such a file is kept in the app: exactly as it is. */
  kept(name, b, locked) { const kind = kindFromName(name), blob = new Blob([b], { type: FileTools.mime(name) }); return { name, kind, blob, ...(locked ? { locked: true, props: { preservedOriginal: true, format: Formats.ext(name), why: 'This file has a password. Open it again and type the password to use it.' } } : { bring: true }) }; },
  /** The passwords of files that came locked, asked for one time each. Gives null when nobody knew it. */
  async plain(f) { const x = await this.office(f), file = new File([x.blob], x.name), parts = await this.of(file); if (!parts) return { file, was: false }; const open = await OpenFile.unlock(file, parts); return open && { file: open, was: true }; }
});
