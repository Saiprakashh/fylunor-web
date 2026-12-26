/* Fylunor — opening any file.
 *
 * What a file is, is read from its first bytes and not only from its name:
 * chat apps rename things, and mail loses endings. Packed files (ZIP, TAR, GZ)
 * are looked into and not unpacked wholesale. Word, Excel and PowerPoint files
 * with a password are opened on this device, and the password is never kept.
 */

/* AES on whole blocks, for the two things the browser's own cannot do: no
   padding, and the backwards counter WinZip chose. */
const Aes = {
  ready() {
    if (this.S) return; const S = this.S = new Uint8Array(256), I = this.I = new Uint8Array(256), x2 = n => ((n << 1) ^ (n & 128 ? 0x11b : 0)) & 255; let p = 1, q = 1;
    do { p ^= x2(p); q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255; if (q & 128) q ^= 9; const s = q ^ (q << 1 | q >> 7) ^ (q << 2 | q >> 6) ^ (q << 3 | q >> 5) ^ (q << 4 | q >> 4); S[p] = (s ^ 0x63) & 255; I[S[p]] = p; } while (p !== 1);
    S[0] = 0x63; I[0x63] = 0; const mul = (a, b) => { let r = 0; for (; b; b >>= 1, a = x2(a)) if (b & 1) r ^= a; return r; };
    this.E = new Uint32Array(256); this.D = new Uint32Array(256); this.K = new Uint32Array(256);
    for (let i = 0; i < 256; i++) { const s = S[i], t = I[i]; this.E[i] = (mul(s, 2) << 24 | s << 16 | s << 8 | mul(s, 3)) >>> 0; this.D[i] = (mul(t, 14) << 24 | mul(t, 9) << 16 | mul(t, 13) << 8 | mul(t, 11)) >>> 0; this.K[i] = (mul(i, 14) << 24 | mul(i, 9) << 16 | mul(i, 13) << 8 | mul(i, 11)) >>> 0; }
  },
  key(k, back) {
    this.ready(); const { S, K } = this, n = k.length / 4, r = n + 6, w = new Uint32Array(4 * (r + 1)), v = new DataView(k.buffer, k.byteOffset), sub = x => (S[x >>> 24] << 24 | S[x >>> 16 & 255] << 16 | S[x >>> 8 & 255] << 8 | S[x & 255]) >>> 0, rot = (x, b) => (x >>> b | x << 32 - b) >>> 0; let c = 1;
    for (let i = 0; i < w.length; i++) { if (i < n) { w[i] = v.getUint32(i * 4); continue; } let t = w[i - 1]; if (i % n === 0) { t = sub(rot(t, 24)) ^ c << 24; c = c << 1 ^ (c & 128 ? 0x11b : 0); } else if (n > 6 && i % n === 4) t = sub(t); w[i] = w[i - n] ^ t; }
    if (!back) return { w, r }; const o = new Uint32Array(w.length); for (let i = 0; i <= r; i++) for (let j = 0; j < 4; j++) { const x = w[4 * (r - i) + j]; o[4 * i + j] = i && i < r ? K[x >>> 24] ^ rot(K[x >>> 16 & 255], 8) ^ rot(K[x >>> 8 & 255], 16) ^ rot(K[x & 255], 24) : x; } return { w: o, r };
  },
  /** One block of four words, there or back, in place. */
  block({ w, r }, b, back) {
    const T = back ? this.D : this.E, S = back ? this.I : this.S, d = back ? 3 : 1, e = back ? 1 : 3; let a = [b[0] ^ w[0], b[1] ^ w[1], b[2] ^ w[2], b[3] ^ w[3]];
    for (let i = 1; i < r; i++) { const o = [0, 0, 0, 0]; for (let j = 0; j < 4; j++) { const y = T[a[j + d & 3] >>> 16 & 255], z = T[a[j + 2 & 3] >>> 8 & 255], q = T[a[j + e & 3] & 255]; o[j] = T[a[j] >>> 24] ^ (y >>> 8 | y << 24) ^ (z >>> 16 | z << 16) ^ (q >>> 24 | q << 8) ^ w[4 * i + j]; } a = o; }
    for (let j = 0; j < 4; j++) b[j] = (S[a[j] >>> 24] << 24 | S[a[j + d & 3] >>> 16 & 255] << 16 | S[a[j + 2 & 3] >>> 8 & 255] << 8 | S[a[j + e & 3] & 255]) ^ w[4 * r + j];
  },
  /** CBC when there is a start, one block at a time when there is not. No padding taken off. */
  open(key, data, iv = null) {
    const k = this.key(key, true), n = data.length >> 4 << 4, out = new Uint8Array(n), v = new DataView(data.buffer, data.byteOffset, n), o = new DataView(out.buffer), b = new Uint32Array(4); let p = [0, 0, 0, 0];
    if (iv) { const q = new DataView(iv.buffer, iv.byteOffset); p = [0, 4, 8, 12].map(i => q.getUint32(i)); }
    for (let i = 0; i < n; i += 16) { const c = [v.getUint32(i), v.getUint32(i + 4), v.getUint32(i + 8), v.getUint32(i + 12)]; b.set(c); this.block(k, b, true); for (let j = 0; j < 4; j++) o.setUint32(i + j * 4, b[j] ^ p[j]); if (iv) p = c; }
    return out;
  },
  /** Counting up from one, lowest byte first. */
  count(key, data) {
    const k = this.key(key, false), out = new Uint8Array(data.length), b = new Uint32Array(4), s = new DataView(new ArrayBuffer(16));
    for (let i = 0, n = 1; i < data.length; i += 16, n++) { s.setUint32(0, n, true); b[0] = s.getUint32(0); b[1] = b[2] = b[3] = 0; this.block(k, b, false); for (let j = 0; j < 4; j++) s.setUint32(j * 4, b[j]); for (let j = 0; j < 16 && i + j < data.length; j++) out[i + j] = data[i + j] ^ s.getUint8(j); }
    return out;
  }
};

/* =========================================================
   Many files in one: ZIP, TAR, GZ
   ========================================================= */
const Packs = {
  NAME: /\.(zip|cbz|tar|tgz|gz|jar|7z|xz|txz|bz2|tbz2?)$|^winmail\.dat$/i, MOST: 2000,
  is(name) { return this.NAME.test(name); },
  /** @returns [{ name, path, size, locked, get(password) }] */
  async list(file, most = this.MOST) {
    const h = new Uint8Array(await file.slice(0, 4).arrayBuffer());
    if (h[0] === 0x1F && h[1] === 0x8B) {
      if (!Unzip.canInflate) throw new Error('This device cannot unpack that file.');
      const b = new Uint8Array(await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer().catch(() => { throw new Error('That file is damaged and could not be unpacked.'); }));
      const inner = file.name.replace(/\.tgz$/i, '.tar').replace(/\.gz$/i, ''); return this.tarred(b) ? this.tar(b) : [{ name: inner.split('/').pop() || 'File', path: '', size: b.length, get: async () => b }];
    }
    if (h[0] === 0x78 && h[1] === 0x9F && h[2] === 0x3E) return OpenMore.winmail(new Uint8Array(await file.arrayBuffer())).map(x => this.item(x.name || 'File', x.bytes.length, async () => x.bytes)).filter(Boolean);
    if (['7z', 'xz', 'bz2'].includes(Unpack.is(new Uint8Array(await file.slice(0, 600).arrayBuffer())))) return (await Unpack.open(new Uint8Array(await file.arrayBuffer()), file.name)).files.filter(x => !x.dir).slice(0, most).map(x => this.item(x.name, x.size, () => x.get())).filter(Boolean);
    if (h[0] === 0x50 && h[1] === 0x4B) return this.zip(new Uint8Array(await file.arrayBuffer()), most);
    const b = new Uint8Array(await file.arrayBuffer()); if (this.tarred(b)) return this.tar(b); throw new Error('That file is not a readable archive.');
  },
  tarred(b) { return b.length > 512 && String.fromCharCode(...b.subarray(257, 262)) === 'ustar'; },
  tar(b) {
    const out = [], dec = new TextDecoder(), s = (o, n) => dec.decode(b.subarray(o, o + n)).replace(/\0.*$/s, ''); let long = '';
    for (let o = 0; o + 512 <= b.length && b[o] && out.length < this.MOST;) {
      const size = parseInt(s(o + 124, 12), 8) || 0, kind = String.fromCharCode(b[o + 156] || 48), full = long || [s(o + 345, 155), s(o, 100)].filter(Boolean).join('/'), at = o + 512; long = '';
      if (kind === 'L') long = s(at, size); else if (kind === 'x') long = /\d+ path=([^\n]+)\n/.exec(s(at, size))?.[1] || ''; else if (kind === '0' || kind === '7') out.push(this.item(full, size, async () => b.slice(at, at + size)));
      o = at + Math.ceil(size / 512) * 512;
    }
    return out.filter(Boolean);
  },
  item(full, size, get, locked = false) { const p = full.replace(/\\/g, '/').split('/').filter(x => x && x !== '..' && x !== '.'), name = p.pop(); return !name || p[0] === '__MACOSX' || /^(\.DS_Store|Thumbs\.db|\._.*)$/i.test(name) ? null : { name, path: p.join('/'), size, locked, get }; },
  zip(b, most = this.MOST) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), end = Unzip._findEocd(b, v); if (!end) return this.saved(b, v);
    const out = []; let p = end.cdOffset;
    for (let i = 0; i < end.count && out.length < most && p + 46 <= b.length && v.getUint32(p, true) === 0x02014b50; i++) {
      const flag = v.getUint16(p + 8, true), how = v.getUint16(p + 10, true), stamp = v.getUint16(p + 12, true), crc = v.getUint32(p + 16, true), cs = v.getUint32(p + 20, true), size = v.getUint32(p + 24, true), n = v.getUint16(p + 28, true), e = v.getUint16(p + 30, true), c = v.getUint16(p + 32, true), at = v.getUint32(p + 42, true), raw = b.subarray(p + 46, p + 46 + n), extra = b.subarray(p + 46 + n, p + 46 + n + e); p += 46 + n + e + c;
      let name; try { name = new TextDecoder('utf-8', { fatal: true }).decode(raw); } catch { name = new TextDecoder('windows-1252').decode(raw); } if (/[\\/]$/.test(name)) continue;
      const it = this.item(name, size, async pass => this.unpack(b, v, { flag, how, stamp, crc, cs, size, at, extra }, pass), Boolean(flag & 1)); if (it) out.push(it);
    }
    return out;
  },
  /** What came whole in a ZIP file that was cut short. */
  saved(b, v) {
    const out = []; for (const h of Unzip._heads(b, v)) { if (/[\\/]$/.test(h.name) || h.flag & 1 || ![0, 8].includes(h.method)) continue; const it = this.item(h.name, h.size || h.raw.length, async () => { try { return h.method ? await Unzip._inflate(h.raw) : h.raw.slice(); } catch { throw new Error('That file inside the ZIP is damaged.'); } }); if (it) out.push(it); }
    if (!out.length) throw new Error('That ZIP file is not complete. Get it again and try once more.'); out.short = true; return out;
  },
  WRONG: 'That is not the password',
  async unpack(b, v, z, pass) {
    if (z.at + 30 > b.length || v.getUint32(z.at, true) !== 0x04034b50) throw new Error('That file inside the ZIP is damaged.');
    const from = z.at + 30 + v.getUint16(z.at + 26, true) + v.getUint16(z.at + 28, true); let d = b.subarray(from, from + z.cs), how = z.how, sure = !(z.flag & 1);
    if (z.flag & 1) { if (!pass) throw new Error(this.WRONG); if (how === 99) [d, how] = await this.strong(d, z.extra, pass); else d = this.plain(d, pass, z.flag & 8 ? z.stamp >>> 8 : z.crc >>> 24); }
    if (how !== 0 && how !== 8) throw new Error('That file was packed in a way that cannot be opened here.');
    let out; try { out = how ? await Unzip._inflate(d) : d.slice(); } catch { throw new Error(sure ? 'That file inside the ZIP is damaged.' : this.WRONG); }
    if (!sure && out.length !== z.size) throw new Error(this.WRONG); return out;
  },
  /* The old ZIP lock. Weak, and still what most programs write. */
  plain(d, pass, check) {
    const T = this.T ||= Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n; }), k = [0x12345678, 0x23456789, 0x34567890], step = c => { k[0] = T[(k[0] ^ c) & 255] ^ k[0] >>> 8; k[1] = Math.imul(k[1] + (k[0] & 255) | 0, 134775813) + 1 | 0; k[2] = T[(k[2] ^ k[1] >>> 24) & 255] ^ k[2] >>> 8; };
    for (const c of new TextEncoder().encode(pass)) step(c); const out = new Uint8Array(d.length); for (let i = 0; i < d.length; i++) { const t = (k[2] | 2) & 0xFFFF, c = d[i] ^ (Math.imul(t, t ^ 1) >>> 8 & 255); step(c); out[i] = c; }
    if (out[11] !== check) throw new Error(this.WRONG); return out.subarray(12);
  },
  async strong(d, extra, pass) {
    let o = 0; while (o + 4 <= extra.length && (extra[o] | extra[o + 1] << 8) !== 0x9901) o += 4 + (extra[o + 2] | extra[o + 3] << 8); const kind = extra[o + 8], how = extra[o + 9] | extra[o + 10] << 8, n = [16, 24, 32][kind - 1]; if (!n) throw new Error('That kind of lock cannot be opened here.');
    const salt = d.slice(0, n / 2), k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']), bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-1', salt, iterations: 1000 }, k, (2 * n + 2) * 8));
    if (bits[2 * n] !== d[n / 2] || bits[2 * n + 1] !== d[n / 2 + 1]) throw new Error(this.WRONG); return [Aes.count(bits.slice(0, n), d.subarray(n / 2 + 2, d.length - 10)), how];
  }
};

/* =========================================================
   Word, Excel and PowerPoint files with a password
   ========================================================= */
const OfficeLock = {
  /** @returns the parts that say how it is locked, or nothing when it is not. */
  async of(file) {
    const h = new Uint8Array(await file.slice(0, 4).arrayBuffer()); if (!DocOld.is(h)) return null;
    let parts; try { parts = DocOld.disk(new Uint8Array(await file.arrayBuffer())); } catch { return null; } return parts.has('EncryptedPackage') && parts.has('EncryptionInfo') ? parts : null;
  },
  async sha(name, ...bits) { const n = bits.reduce((a, b) => a + b.length, 0), u = new Uint8Array(n); let o = 0; for (const b of bits) { u.set(b, o); o += b.length; } return new Uint8Array(await crypto.subtle.digest(name, u)); },
  n4: n => Uint8Array.of(n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24),
  async spin(name, salt, pass, times) {
    const w = new Uint8Array(pass.length * 2), v = new DataView(w.buffer); for (let i = 0; i < pass.length; i++) v.setUint16(i * 2, pass.charCodeAt(i), true);
    const first = await this.sha(name, salt, w), u = new Uint8Array(4 + first.length), q = new DataView(u.buffer); u.set(first, 4); for (let i = 0; i < times; i++) { q.setUint32(0, i, true); u.set(new Uint8Array(await crypto.subtle.digest(name, u)), 4); } return u.slice(4);
  },
  /** The file inside, or an error that says the password was wrong. */
  async open(parts, pass) {
    const info = parts.get('EncryptionInfo'), pack = parts.get('EncryptedPackage'), v = new DataView(info.buffer, info.byteOffset, info.byteLength), size = new DataView(pack.buffer, pack.byteOffset).getUint32(0, true), body = pack.subarray(8), no = () => { throw new Error(Packs.WRONG); };
    if (v.getUint16(0, true) === 4 && v.getUint16(2, true) === 4) {
      const xml = new DOMParser().parseFromString(new TextDecoder().decode(info.subarray(8)), 'application/xml'), one = n => xml.getElementsByTagNameNS('*', n)[0], data = one('keyData'), k = one('encryptedKey'), b = (e, a) => Uint8Array.from(atob(e.getAttribute(a) || ''), c => c.charCodeAt(0)), alg = e => String(e.getAttribute('hashAlgorithm')).replace(/^SHA-?/i, 'SHA-'), fit = (u, n) => { const o = new Uint8Array(n).fill(0x36); o.set(u.subarray(0, n)); return o; };
      if (!k || !/AES/i.test(data.getAttribute('cipherAlgorithm')) || !/CBC/i.test(data.getAttribute('cipherChaining'))) throw new Error('That kind of lock cannot be opened here. Take the password off in the program that made it.');
      const salt = b(k, 'saltValue'), bits = +k.getAttribute('keyBits') / 8, hash = await this.spin(alg(k), salt, pass, Math.min(1e7, +k.getAttribute('spinCount'))), part = async (block, what) => Aes.open(fit(await this.sha(alg(k), hash, Uint8Array.from(block)), bits), b(k, what), fit(salt, 16));
      const seed = (await part([0xfe, 0xa7, 0xd2, 0x76, 0x3b, 0x4b, 0x9e, 0x79], 'encryptedVerifierHashInput')).subarray(0, salt.length), want = await part([0xd7, 0xaa, 0x0f, 0x6d, 0x30, 0x61, 0x34, 0x4e], 'encryptedVerifierHashValue'), got = await this.sha(alg(k), seed); if (got.some((x, i) => x !== want[i])) no();
      const key = (await part([0x14, 0x6e, 0x0b, 0xe7, 0xab, 0xac, 0xd0, 0xd6], 'encryptedKeyValue')).slice(0, bits), base = b(data, 'saltValue'), out = new Uint8Array(body.length + 16);
      for (let i = 0, o = 0; o < body.length; i++, o += 4096) out.set(Aes.open(key, body.slice(o, o + 4096), fit(await this.sha(alg(data), base, this.n4(i)), 16)), o); return out.slice(0, size);
    }
    if (v.getUint16(2, true) === 2 && v.getUint32(4, true) & 0x20) {
      const hs = v.getUint32(8, true), bits = v.getUint32(12 + 16, true) / 8, o = 12 + hs, salt = info.slice(o + 4, o + 20), check = info.slice(o + 20, o + 36), sum = info.slice(o + 40, o + 72), h = await this.sha('SHA-1', await this.spin('SHA-1', salt, pass, 50000), this.n4(0)), x = async p => { const u = new Uint8Array(64).fill(p); h.forEach((c, i) => { u[i] ^= c; }); return this.sha('SHA-1', u); };
      const a = await x(0x36), z = await x(0x5C), long = new Uint8Array(40); long.set(a); long.set(z, 20); const key = long.slice(0, bits || 16), got = await this.sha('SHA-1', Aes.open(key, check)), want = Aes.open(key, sum); if (got.some((c, i) => c !== want[i])) no(); return Aes.open(key, body).slice(0, size);
    }
    throw new Error('That kind of lock cannot be opened here. Take the password off in the program that made it.');
  }
};

/* =========================================================
   TIFF: scans and faxes, often many pages. A PDF holds the same picture data in
   the same packing, so the pages go across as they are and nothing is lost.
   ========================================================= */
const TiffRead = {
  async pdf(file) {
    const b = new Uint8Array(await file.arrayBuffer()), le = b[0] === 0x49, v = new DataView(b.buffer), L = PDFLib, u2 = o => v.getUint16(o, le), u4 = o => v.getUint32(o, le), doc = await L.PDFDocument.create(); let at = u4(4), n = 0; const seen = new Set();
    while (at && at + 2 < b.length && !seen.has(at) && n < 500) {
      seen.add(at); const t = new Map(), count = u2(at); for (let i = 0; i < count; i++) { const o = at + 2 + i * 12, tag = u2(o), type = u2(o + 2), c = u4(o + 4), w = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1 }[type]; if (!w || c > 5e6) continue; const p = w * c > 4 ? u4(o + 8) : o + 8; if (p + w * c > b.length) continue; t.set(tag, type === 7 || type === 2 ? b.slice(p, p + c) : Array.from({ length: c }, (_, j) => w === 1 ? b[p + j] : w === 2 ? u2(p + j * 2) : w === 4 ? u4(p + j * 4) : u4(p + j * 8) / (u4(p + j * 8 + 4) || 1))); }
      const next = u4(at + 2 + count * 12); if (!((t.get(254)?.[0] || 0) & 1)) { await this.page(doc, b, t); n++; } at = next;
    }
    if (!n) throw new Error('There was no picture in that file.'); doc.setProducer('Fylunor'); doc.setCreator('Fylunor'); return { blob: new Blob([await doc.save()], { type: 'application/pdf' }), pages: n };
  },
  async page(doc, b, t) {
    const g = (k, d) => t.get(k)?.[0] ?? d, W = g(256), H = g(257), how = g(259, 1), look = g(262, 1), bits = g(258, 1), per = g(277, 1), tw = g(322, 0), th = g(323, 0), cw = tw || W, ch = tw ? th : Math.min(H, g(278, H)), offs = t.get(tw ? 324 : 273), lens = t.get(tw ? 325 : 279), ctx = doc.context, N = PDFLib.PDFName;
    if (!W || !H || W * H > 4e8) throw new Error('That picture could not be read.'); if (g(284, 1) === 2 && per > 1) throw new Error('That kind of TIFF cannot be opened here.');
    const unit = g(296, 2) === 3 ? 28.35 : 72, dx = g(282, 0), dy = g(283, dx), ok = dx > 20 && dy > 20, k = ok ? 1 : 595 / W, pw = ok ? W / dx * unit : 595, ph = ok ? H / dy * unit : H * k, page = doc.addPage([pw, ph]), sx = pw / W, sy = ph / H, ops = [], turn = { 3: 180, 6: 90, 8: 270 }[g(274, 1)]; if (turn) page.setRotation(PDFLib.degrees(turn));
    const place = (ref, i, w, h) => { const name = N.of(`T${i}`), X = tw ? i % Math.ceil(W / tw) * tw : 0, Y = tw ? Math.floor(i / Math.ceil(W / tw)) * th : i * ch; page.node.setXObject(name, ref); ops.push(`q ${(w * sx).toFixed(4)} 0 0 ${(h * sy).toFixed(4)} ${(X * sx).toFixed(4)} ${(ph - (Y + h) * sy).toFixed(4)} cm ${name} Do Q`); };
    if (how === 6 && g(513)) { const o = g(513), im = b.slice(o, o + (g(514) || b.length)); place(ctx.register(ctx.stream(im, { Type: 'XObject', Subtype: 'Image', Width: W, Height: H, ColorSpace: per === 1 ? 'DeviceGray' : 'DeviceRGB', BitsPerComponent: 8, Filter: 'DCTDecode' })), 0, W, H); }
    else {
      const rows = []; let high = 0;
      if (!offs || !lens || how === 6) throw new Error('That kind of TIFF cannot be opened here.');
      for (let i = 0; i < offs.length; i++) {
        let d = b.slice(offs[i], offs[i] + lens[i]); const h = tw ? th : Math.min(ch, H - i * ch); if (h <= 0) break; const dict = { Type: 'XObject', Subtype: 'Image', Width: cw, Height: h };
        if (how >= 2 && how <= 4 && bits === 1 && per === 1) {
          if (g(266, 1) === 2) d = d.map(x => { x = (x & 0xF0) >> 4 | (x & 15) << 4; x = (x & 0xCC) >> 2 | (x & 0x33) << 2; return (x & 0xAA) >> 1 | (x & 0x55) << 1; });
          d = this.fax(d, cw, h, how === 4 ? 2 : how === 3 && g(292, 0) & 1 ? 1 : 0, how === 2);
        }
        if (how === 7) { const tab = t.get(347); if (tab?.length > 4) { const o = new Uint8Array(tab.length - 2 + d.length - 2); o.set(tab.subarray(0, tab.length - 2)); o.set(d.subarray(2), tab.length - 2); d = o; } Object.assign(dict, { ColorSpace: per === 1 ? 'DeviceGray' : per === 4 ? 'DeviceCMYK' : 'DeviceRGB', BitsPerComponent: 8, Filter: 'DCTDecode', ...(per === 3 ? { DecodeParms: { ColorTransform: look === 6 ? 1 : 0 } } : {}) }); place(ctx.register(ctx.stream(d, dict)), i, cw, h); continue; }
        if (how === 5) d = this.lzw(d); else if (how >= 2 && how <= 4 && bits === 1 && per === 1) { /* a fax, opened above */ } else if (how === 8 || how === 32946) d = new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()); else if (how === 32773) d = this.runs(d); else if (how !== 1) throw new Error('That kind of TIFF cannot be opened here.');
        const keep = look === 2 ? 3 : look === 5 ? 4 : 1, row = Math.ceil(cw * per * bits / 8); let depth = bits;
        if (![1, 2, 4, 8, 16].includes(bits) || look > 5 || look === 4) throw new Error('That kind of TIFF cannot be opened here.');
        if (bits === 16) { const o = new Uint8Array(d.length >> 1), hi = b[0] === 0x49 ? 1 : 0; if (g(317, 1) === 2) { const q = new DataView(d.buffer, d.byteOffset, d.length), little = b[0] === 0x49; for (let y = 0; y < h; y++) for (let x = per; x < cw * per; x++) { const p = y * row + x * 2; if (p + 2 <= d.length) q.setUint16(p, q.getUint16(p, little) + q.getUint16(p - per * 2, little), little); } } for (let x = 0; x < o.length; x++) o[x] = d[x * 2 + hi]; d = o; depth = 8; }
        else if (g(317, 1) === 2 && bits === 8) for (let y = 0; y < h; y++) for (let x = per; x < cw * per; x++) d[y * row + x] += d[y * row + x - per];
        if (per > keep && depth === 8) { const o = new Uint8Array(cw * h * keep); for (let x = 0; x < cw * h; x++) for (let j = 0; j < keep; j++) o[x * keep + j] = d[x * per + j]; d = o; }
        rows.push(d); high += h; if (!tw && i < offs.length - 1 && H - (i + 1) * ch > 0) continue;      // strips are joined, or a hairline shows between them
        if (!tw) { d = new Uint8Array(rows.reduce((a, x) => a + x.length, 0)); let o = 0; for (const x of rows) { d.set(x, o); o += x.length; } }
        let space = ['DeviceGray', '', '', 'DeviceRGB', 'DeviceCMYK'][keep]; if (look === 3) { const m = t.get(320), c = m.length / 3, o = new Uint8Array(c * 3); for (let x = 0; x < c; x++) for (let j = 0; j < 3; j++) o[x * 3 + j] = m[j * c + x] >> 8; space = ['Indexed', 'DeviceRGB', c - 1, PDFLib.PDFHexString.of([...o].map(x => x.toString(16).padStart(2, '0')).join(''))]; }
        place(ctx.register(ctx.flateStream(d, { ...dict, Height: tw ? h : high, ColorSpace: space, BitsPerComponent: depth, ...(look === 0 ? { Decode: [1, 0] } : {}) })), tw ? i : 0, cw, tw ? h : high);
      }
    }
    page.node.addContentStream(ctx.register(ctx.flateStream(ops.join('\n'))));
  },
  /* ---------- faxes (T.4 and T.6). Nothing is black, and the lines tell only where the colour changes. ---------- */
  CODES: ['835 67 47 48 4b 4c 4e 4f 513 514 57 58 68 63 634 635 62a 62b 727 7c 78 717 73 74 728 72b 713 724 718 82 83 81a 81b 812 813 814 815 816 817 828 829 82a 82b 82c 82d 84 85 8a 8b 852 853 854 855 824 825 858 859 85a 85b 84a 84b 832 833 834 51b 512 617 737 836 837 864 865 868 867 9cc 9cd 9d2 9d3 9d4 9d5 9d6 9d7 9d8 9d9 9da 9db 998 999 99a 618 99b',
    'a37 32 23 22 33 43 42 53 65 64 74 75 77 84 87 918 a17 a18 a8 b67 b68 b6c b37 b28 b17 b18 cca ccb ccc ccd c68 c69 c6a c6b cd2 cd3 cd4 cd5 cd6 cd7 c6c c6d cda cdb c54 c55 c56 c57 c64 c65 c52 c53 c24 c37 c38 c27 c28 c58 c59 c2b c2c c5a c66 c67 af cc8 cc9 c5b c33 c34 c35 d6c d6d d4a d4b d4c d4d d72 d73 d74 d75 d76 d77 d52 d53 d54 d55 d5a d5b d64 d65'],
  BOTH: 'b8 bc bd c12 c13 c14 c15 c16 c17 c1c c1d c1e c1f',
  /** @param kind 0 each line by itself, 1 some from the line above, 2 every line from the one above */
  fax(d, w, h, kind, tidy) {
    const T = this.tables ||= this.CODES.map(l => { const m = new Map(), put = (c, n) => m.set(parseInt(c[0], 16) * 8192 + parseInt(c.slice(1), 16), n); l.split(' ').forEach((c, i) => put(c, i < 64 ? i : (i - 63) * 64)); this.BOTH.split(' ').forEach((c, i) => put(c, 1792 + i * 64)); return m; });
    const row = w + 7 >> 3, out = new Uint8Array(row * h), end = d.length * 8; let p = 0; const bit = () => p < end ? d[p >> 3] >> 7 - (p++ & 7) & 1 : (p++, 0), look = n => { let c = 0; for (let i = 0; i < n; i++) { const q = p + i; c = c << 1 | (q < end ? d[q >> 3] >> 7 - (q & 7) & 1 : 0); } return c; };
    const run = black => { let all = 0; for (;;) { let c = 0, n = 0, got; while (n < 13 && got === undefined) { c = c << 1 | bit(); got = T[black].get(++n * 8192 + c); } if (got === undefined) return -1; all += got; if (got < 64) return all; } };
    let above = [w, w];
    for (let y = 0; y < h && p < end; y++) {
      if (tidy) p = p + 7 & ~7; let flat = kind === 0;
      if (kind < 2) { let z = 0; while (p + z < end && z < 40 && !look(1 + z)) z++; if (z >= 11) { p += z + 1; if (kind === 1) flat = bit() === 1; } else if (kind === 1) flat = bit() === 1; }
      const line = []; let a = 0, black = 0, first = true, bad = false;
      if (flat) while (a < w) { const r = run(black); if (r < 0) { bad = true; break; } a = Math.min(w, a + r); line.push(a); black ^= 1; }
      else while (a < w) {
        let i = 0; while (above[i] < w && (above[i] <= a && !(first && above[i] === 0 && a === 0) || (i & 1) !== black)) i++; const b1 = above[i] ?? w, b2 = above[i + 1] ?? w; let v = null;
        if (bit()) v = 0; else if (bit()) v = bit() ? 1 : -1; else if (bit()) { const r = run(black), s = run(black ^ 1); if (r < 0 || s < 0) { bad = true; break; } a = Math.min(w, a + r); line.push(a); a = Math.min(w, a + s); line.push(a); first = false; continue; }
        else if (bit()) { a = b2; first = false; continue; } else if (bit()) v = bit() ? 2 : -2; else if (bit()) v = bit() ? 3 : -3; else { bad = true; break; }
        a = Math.max(0, Math.min(w, b1 + v)); line.push(a); black ^= 1; first = false;
      }
      if (bad && !line.length) break;
      for (let i = 0; i < line.length; i += 2) for (let x = line[i], z = Math.min(w, line[i + 1] ?? w); x < z;) { if (!(x & 7) && z - x >= 8) { out[y * row + (x >> 3)] = 255; x += 8; } else { out[y * row + (x >> 3)] |= 128 >> (x & 7); x++; } }
      above = line; above.push(w, w);
    }
    return out;
  },
  runs(d) { const o = []; for (let i = 0; i < d.length;) { const n = d[i++]; if (n < 128) { for (let j = 0; j <= n && i < d.length; j++) o.push(d[i++]); } else if (n > 128) { for (let j = 0; j < 257 - n; j++) o.push(d[i]); i++; } } return Uint8Array.from(o); },
  lzw(d) {
    let out = new Uint8Array(d.length * 4 + 1024), len = 0, bit = 0, w = 9, prev = -1, next = 258; const at = new Uint32Array(4097), size = new Uint16Array(4097), put = n => { if (len + n > out.length) { const o = new Uint8Array(out.length * 2 + n); o.set(out.subarray(0, len)); out = o; } };
    while (bit + w <= d.length * 8) {
      let c = 0; for (let i = 0; i < w; i++, bit++) c = c << 1 | d[bit >> 3] >> 7 - (bit & 7) & 1; if (c === 257) break; if (c === 256) { w = 9; next = 258; prev = -1; continue; }
      const from = len; if (c < 256) { put(1); out[len++] = c; } else { if (c > next || (c === next && prev < 0)) break; const s = c < next ? at[c] : prev, n = c < next ? size[c] : from - prev + 1; put(n); for (let i = 0; i < n; i++) out[len++] = c < next || i < n - 1 ? out[s + i] : out[prev]; }
      if (prev >= 0 && next < 4096) { at[next] = prev; size[next] = from - prev + 1; next++; } prev = from; if (next + 1 >= 1 << w && w < 12) w++;
    }
    return out.subarray(0, len);
  }
};

/* =========================================================
   Emails saved by Outlook, and FictionBook
   ========================================================= */
const MsgRead = {
  open(b) {
    const all = DocOld.disk(b, true), dec = n => new TextDecoder(n), text = (dir, id) => { const u = all.get(`${dir}__substg1.0_${id}001F`), a = all.get(`${dir}__substg1.0_${id}001E`); return (u ? dec('utf-16le').decode(u) : a ? dec('windows-1252').decode(a) : '').replace(/\0+$/, ''); }, kids = [...new Set([...all.keys()].map(k => /^(__attach_version1\.0_#[^/]+\/)/.exec(k)?.[1]).filter(Boolean))];
    const files = kids.map(d => ({ name: text(d, '3707') || text(d, '3704') || 'File', id: text(d, '3712'), type: text(d, '370E'), hidden: false, bytes: all.get(`${d}__substg1.0_37010102`) })).filter(f => f.bytes); let when = ''; const p = all.get('__properties_version1.0');
    if (p) { const v = new DataView(p.buffer, p.byteOffset, p.length); for (let o = 32; o + 16 <= p.length; o += 16) if (v.getUint16(o, true) === 0x40 && /^(57|3590)$/.test(String(v.getUint16(o + 2, true)))) when = new Date((v.getUint32(o + 12, true) * 4294967296 + v.getUint32(o + 8, true)) / 1e4 - 11644473600000).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
    const h = all.get('__substg1.0_10130102'), set = h && /charset=["']?([\w-]+)/i.exec(dec('latin1').decode(h.subarray(0, 3000)))?.[1]; let html = text('', '1013'); if (!html && h) try { html = dec(set || 'utf-8').decode(h); } catch { html = dec('utf-8').decode(h); }
    return { subject: text('', '0037'), from: [text('', '0C1A'), text('', '5D01') || text('', '0C1F')].filter((x, i, l) => x && !/^\/O=/i.test(x) && l.indexOf(x) === i).join(' · '), to: text('', '0E04'), cc: text('', '0E03'), when, html, text: text('', '1000'), files };
  },
  async read(file) {
    const m = this.open(new Uint8Array(await file.arrayBuffer())); if (!m.subject && !m.html && !m.text) throw new Error('That does not look like a saved email.'); let body, used = 0;
    if (m.html) { const d = new DOMParser().parseFromString(m.html, 'text/html'); for (const im of d.querySelectorAll('img')) { const id = /^cid:(.+)/i.exec(im.getAttribute('src') || '')?.[1], f = id && m.files.find(x => x.id === id), t = f && /\.(png|jpe?g|gif|webp)$/i.exec(f.name)?.[1].toLowerCase().replace('jpg', 'jpeg'); if (!t) { im.remove(); continue; } let s = ''; for (let i = 0; i < f.bytes.length; i += 30000) s += String.fromCharCode(...f.bytes.subarray(i, i + 30000)); im.src = `data:image/${t};base64,${btoa(s)}`; f.hidden = true; used++; } body = DocHtml.clean(d.body.innerHTML); } else body = DocText.plain(m.text);
    const kept = m.files.filter(f => !f.hidden), row = (k, x) => x ? `<tr><td><b>${k}</b></td><td>${esc(x)}</td></tr>` : ''; void used;
    return { kind: 'doc', content: DocHtml.clean(`<h1>${esc(m.subject || 'Email')}</h1><table>${row('From', m.from)}${row('To', m.to)}${row('Copy', m.cc)}${row('Date', m.when)}${row('Attached', kept.map(f => f.name).join(', '))}</table>`) + body, note: `The email opened as a document.${kept.length ? ` ${kept.length} attached file${kept.length === 1 ? ' is' : 's are'} still inside the original.` : ''}` };
  }
};
const Fb2Read = {
  async read(file) {
    const raw = new Uint8Array(await file.arrayBuffer()), set = /encoding=["']([\w-]+)/i.exec(new TextDecoder('latin1').decode(raw.subarray(0, 200)))?.[1] || 'utf-8', x = new DOMParser().parseFromString(new TextDecoder(set).decode(raw), 'application/xml'), body = x.getElementsByTagNameNS('*', 'body'); if (!body.length) throw new Error('That book could not be opened. It may be damaged.');
    const pics = new Map([...x.getElementsByTagNameNS('*', 'binary')].map(b => [b.id || b.getAttribute('id'), `data:${b.getAttribute('content-type') || 'image/jpeg'};base64,${b.textContent.replace(/\s/g, '')}`])), W = { p: 'p', emphasis: 'i', strong: 'b', strikethrough: 's', sub: 'sub', sup: 'sup', subtitle: 'h3', 'text-author': 'p', v: 'p', code: 'code', table: 'table', tr: 'tr', td: 'td', th: 'th' };
    const go = (n, deep) => n.nodeType === 3 ? esc(n.nodeValue) : n.nodeType !== 1 ? '' : n.localName === 'image' ? (s => s ? `<img src="${s}">` : '')(pics.get(([...n.attributes].find(a => a.localName === 'href')?.value || '').slice(1))) : n.localName === 'title' ? `<h${Math.min(3, deep)}>${[...n.children].map(c => esc(c.textContent.trim())).filter(Boolean).join(' · ')}</h${Math.min(3, deep)}>` : n.localName === 'empty-line' ? '<p><br></p>' : (k => { const inside = [...n.childNodes].map(c => go(c, n.localName === 'section' ? deep + 1 : deep)).join(''); return k ? `<${k}>${inside}</${k}>` : inside; })(W[n.localName]);
    const t = x.getElementsByTagNameNS('*', 'book-title')[0]?.textContent, content = DocHtml.clean((t ? `<h1 class="title">${esc(t)}</h1>` : '') + [...body].map(b => go(b, 1)).join('')); return { kind: 'doc', content, note: `The book opened, with its headings${pics.size ? ' and pictures' : ''}.` };
  }
};

/* =========================================================
   Any file at all
   ========================================================= */
const OpenFile = {
  MEDIA: /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|amr|mp4|m4v|webm|mov|3gp|mkv)$/i,
  HEIC: /\.(heic|heif)$/i, TIFF: /\.tiff?$/i, APPLE: /\.(pages|numbers|key)$/i,
  GOOGLE: /\.(gdoc|gsheet|gslides|gform)$/i, PART: /\.(crdownload|part|partial|download|opdownload)$/i,
  /* What opens, in the words people use. */
  OPENS: [['i-doc', 'Documents', 'Word (new and old), Pages, OpenDocument, RTF, text, Markdown, web pages'], ['i-pdf', 'PDF', 'With or without a password'], ['i-sheet', 'Spreadsheets', 'Excel (.xlsx, .xls, .xlsb), OpenDocument, CSV'], ['i-deck', 'Presentations', 'PowerPoint (new and old), OpenDocument'],
    ['i-image', 'Pictures', 'JPG, PNG, WebP, GIF, SVG, TIFF scans, iPhone (HEIC), Photoshop, camera RAW'], ['i-book', 'Books', 'EPUB, Kindle (MOBI, AZW3) without a lock, FB2, comics (CBZ)'], ['i-mention', 'Emails', 'Gmail, Outlook and others, with their attachments, and winmail.dat'], ['i-people', 'Contacts and calendars', 'VCF and ICS, as a table'],
    ['i-comment', 'Chats and subtitles', 'A saved WhatsApp chat, SRT and VTT'], ['i-chart', 'Data', 'JSON, bank files (OFX, QIF), DBF, notebooks'], ['i-organise', 'Packed files', 'ZIP (with a password too), 7z, TAR, GZ, BZ2, XZ'], ['i-speaker', 'Sound, video and fonts', 'To play, or to look at']],

  /** The file under the name it should have had. */
  async right(f) {
    const b = new Uint8Array(await f.slice(0, 4200).arrayBuffer()), s = String.fromCharCode(...b.subarray(0, 64)), ext = Formats.ext(f.name), dot = /\.[a-z0-9]{1,12}$/i.test(f.name), is = (...x) => x.includes(dot ? ext : ''), as = e => new File([f], `${dot && !/\s/.test(ext) && this.known(ext) ? f.name.replace(/\.[^.]+$/, '') : f.name}.${e}`, { type: f.type, lastModified: f.lastModified });
    const at = (o, t) => String.fromCharCode(...b.subarray(o, o + t.length)) === t, pick = (e, ...same) => is(e, ...same) ? f : as(e);
    // A PDF may have a little before it. A packed file with a PDF near its beginning is still a packed file.
    if (/%PDF-/.test(String.fromCharCode(...b.subarray(0, 1024))) && !at(0, 'PK') && !at(257, 'ustar') && !at(0, 'Rar!') && b[0] !== 0xD0 && b[0] !== 0x1F) return pick('pdf'); if (at(0, '\x89PNG')) return pick('png'); if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return pick('jpg', 'jpeg', 'jfif', 'jpe'); if (at(0, 'GIF8')) return pick('gif'); if (at(0, 'RIFF') && at(8, 'WEBP')) return pick('webp');
    if (at(4, 'ftyp')) { if (/^(heic|heix|hevc|heim|heis|mif1|msf1)$/.test(s.slice(8, 12))) return pick('heic', 'heif'); if (/^avi[fs]$/.test(s.slice(8, 12))) return pick('avif'); return dot ? f : as('mp4'); }
    if ((at(0, 'II*\0') || at(0, 'MM\0*')) && !OpenMore.RAW.test(f.name)) return pick('tiff', 'tif'); if (at(0, '8BPS')) return pick('psd', 'psb'); if (at(0, '\x78\x9F\x3E\x22')) return new File([f], 'winmail.dat'); if (at(60, 'BOOKMOBI')) return pick('mobi', 'azw', 'azw3', 'prc'); if (at(0, '{\\rtf')) return pick('rtf', 'doc', 'dot'); if (b[0] === 0x1F && b[1] === 0x8B) return pick('gz', 'tgz', 'svgz'); if (at(0, '7z\xBC\xAF\x27\x1C')) return pick('7z'); if (at(0, '\xFD7zXZ\0')) return pick('xz', 'txz');
    if (at(0, 'PK\x03\x04') && (!this.known(ext) || !dot || ext === 'zip')) {
      let names = []; try { names = Packs.zip(new Uint8Array(await f.arrayBuffer())).map(x => `${x.path}/${x.name}`); } catch { return f; } const has = re => names.some(n => re.test(n));
      const e = has(/^word\/document/) ? 'docx' : has(/^xl\/workbook\.xml/) ? 'xlsx' : has(/^xl\/workbook\.bin/) ? 'xlsb' : has(/^ppt\/presentation/) ? 'pptx' : has(/^META-INF\/container\.xml/) ? 'epub' : ''; if (e) return is(e) ? f : as(e);
      if (has(/^\/content\.xml/) && has(/^\/mimetype/)) { const m = await Unzip.text(f, 'mimetype').catch(() => ''); const o = /spreadsheet/.test(m) ? 'ods' : /presentation/.test(m) ? 'odp' : /text/.test(m) ? 'odt' : ''; if (o) return is(o) ? f : as(o); } return dot && ext !== 'zip' ? f : pick('zip');
    }
    if (DocOld.is(b) && (!this.known(ext) || !dot)) { try { const p = DocOld.disk(new Uint8Array(await f.arrayBuffer())), e = p.has('WordDocument') ? 'doc' : p.has('Workbook') || p.has('Book') ? 'xls' : p.has('PowerPoint Document') ? 'ppt' : [...p.keys()].some(k => k.startsWith('__substg1.0_')) ? 'msg' : ''; if (e) return as(e); } catch { /* not one of these */ } }
    if (!dot || ext === 'txt') { if (/^\ufeff?(\xEF\xBB\xBF)?BEGIN:VCARD/i.test(s)) return as('vcf'); if (/^(\xEF\xBB\xBF)?BEGIN:VCALENDAR/i.test(s)) return as('ics'); }
    if (!dot && (at(0, 'OTTO') || at(0, 'wOFF') || at(0, 'wOF2') || at(0, '\0\x01\0\0\0'))) return as(at(0, 'OTTO') ? 'otf' : s[0] === 'w' ? 'woff' : 'ttf');
    if (!dot && /^\s*(<!doctype html|<html)/i.test(s)) return as('html'); return f;
  },
  known(ext) { return Boolean(Formats.READABLE[ext] || Formats.KEPT[ext] || Formats.NATIVE.test(`.${ext}`) || Formats.PLAIN.test(`.${ext}`) || OpenMore.RAW.test(`.${ext}`) || OpenMore.FONT.test(`.${ext}`) || /^(psd|psb|pdf|png|jpe?g|webp|gif|bmp|avif|svg|ico|jfif|tiff?|csv|tsv|zip|gz|tgz|tar|cbz|7z|xz|txz|bz2|tbz2?|heic|heif)$/.test(ext)); },

  /** Pictures the browser cannot show, as ones it can. @returns null when the phone cannot either */
  async heic(f) {
    const eye = globalThis.Capacitor?.isNativePlatform?.() && Capacitor.Plugins?.OpenWith;
    if (eye) { const data = await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = no; r.readAsDataURL(f); }); try { const r = await eye.picture({ data }); return new File([Uint8Array.from(atob(r.data), c => c.charCodeAt(0))], f.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' }); } catch (err) { console.warn(err); } }
    try { const im = await createImageBitmap(f), c = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }); c.getContext('2d').drawImage(im, 0, 0); return new File([await canvasBlob(c, 'image/jpeg', .92)], f.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' }); } catch { return null; }
  },
  async svg(f) {
    const d = new DOMParser().parseFromString(await f.text(), 'image/svg+xml'), r = d.documentElement; if (r.localName !== 'svg') return null; const box = (r.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number), w = parseFloat(r.getAttribute('width')) || box[2] || 512, h = parseFloat(r.getAttribute('height')) || box[3] || w, k = Math.min(4, 1600 / Math.max(w, h)); r.setAttribute('width', w * k); r.setAttribute('height', h * k); if (box.length < 4) r.setAttribute('viewBox', `0 0 ${w} ${h}`);
    const im = new Image(); im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(d))}`; await im.decode(); const c = Object.assign(document.createElement('canvas'), { width: Math.round(w * k), height: Math.round(h * k) }); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return new File([await canvasBlob(c, 'image/png')], f.name.replace(/\.[^.]+$/, '.png'), { type: 'image/png' });
  },
  /** The page a Pages, Numbers or Keynote file carries to show what it looks like. */
  async apple(f) {
    const p = Packs.zip(new Uint8Array(await f.arrayBuffer())), pdf = p.find(x => /^preview\.pdf$/i.test(x.name)), pic = p.find(x => /^preview\.jpg$/i.test(x.name)) || p.find(x => /^thumbnail\.jpg$/i.test(x.name)), got = pdf || pic; if (!got) return null;
    return { file: new File([await got.get()], f.name.replace(/\.[^.]+$/, pdf ? '.pdf' : '.jpg')), note: `${pdf ? 'Opened as pages to read' : 'Only a picture of the first page is inside the file'}. To change the words, ${Formats.KEPT[Formats.ext(f.name)].replace(/^This is an Apple \w+ file\. /, '').replace(/^In/, 'in')}` };
  },
  /** Thrown when somebody closes the pop-up of a file that is still being opened. */
  STOP: new Error('Stopped. The file was not opened'),
  alive: null, rested: 0,
  /** Called often inside a long reading: lets the screen answer, and ends the reading once its pop-up was closed. */
  async rest() {
    if (performance.now() - this.rested < 40) return;
    await new Promise(done => setTimeout(done)); this.rested = performance.now();
    if (this.alive && !this.alive()) throw this.STOP;
  },
  async password(name, open) {
    for (let again = false; ; again = true) {
      const pass = await Dialog.ask({ title: again ? 'That is not the password' : 'This file has a password', message: `Type the password for ${name}. It is used on this device and never kept.`, type: 'password', placeholder: 'Password', ok: 'Open it' }); if (!pass) return null;
      DocEdit.busy('Opening', name); const here = Sheet.still(); let r; try { r = await open(pass); } catch (err) { if (!here()) throw this.STOP; Sheet.close(); if (err.message !== Packs.WRONG) throw err; continue; } if (!here()) throw this.STOP; Sheet.close(); return r;
    }
  },
  /** A locked Word, Excel or PowerPoint file without its lock. @returns null when nobody knew the password */
  async unlock(f, parts) { const b = await this.password(f.name, p => OfficeLock.open(parts, p)); return b && new File([b], f.name.replace(/\.(\w+)$/, (_, e) => `.${{ doc: 'docx', xls: 'xlsx', ppt: 'pptx' }[e.toLowerCase()] || e}`)); },

  /* ================= the sheet ================= */
  start() {
    const last = State.files.filter(f => !f.vault && !f.deletedAt).slice(0, 4), glyph = { doc: 'i-doc', sheet: 'i-sheet', pdf: 'i-pdf', scan: 'i-pdf', image: 'i-image', deck: 'i-deck', form: 'i-form', invoice: 'i-invoice', resume: 'i-resume' };
    Sheet.open(`<div id="of"><h2 id="sheet-title">Open any file</h2><p class="sheet-sub">From this phone, WhatsApp, Gmail, Drive or a memory card.</p>
      <button type="button" class="btn btn-primary" data-of="pick" style="width:100%;margin-top:var(--s4)">${icon('i-files')}Choose a file</button>
      <div class="of-ways">${[['many', 'i-copy', 'Several'], ['photos', 'i-image', 'Photos'], ['paste', 'i-doc', 'Copied text']].map(([k, i, t]) => `<button type="button" data-of="${k}">${icon(i)}<span>${t}</span></button>`).join('')}</div>
      ${last.length ? `<p class="dp-label">Lately</p><div class="of-list">${last.map(f => `<button type="button" class="rec" data-act="file" data-id="${f.id}"><span class="glyph">${icon(glyph[f.kind] || 'i-doc')}</span><span class="rec-body"><span class="t">${esc(f.name)}</span></span><span class="go">${icon('i-chev')}</span></button>`).join('')}</div>` : ''}
      <p class="dp-label">What opens</p><div class="of-kinds">${this.OPENS.map(([i, t, d]) => `<div>${icon(i)}<span><b>${t}</b>${d}</span></div>`).join('')}</div>
      ${globalThis.Capacitor?.isNativePlatform?.() ? '<p class="tiny" style="margin-top:var(--s4)">In another app, choose “Open with” or “Share” and pick Fylunor, and the file comes here.</p>' : ''}</div>`);
    $('#of').onclick = async e => {
      const w = e.target.closest('[data-of]')?.dataset.of; if (!w) return; Sheet.close();
      if (w === 'pick') return openAny(); if (w === 'many') return importFiles(); if (w === 'paste') return importClipboard(); const got = await pickFile('image/*', true); if (got?.length) importFiles(got);
    };
  },

  /** What is inside a packed file. Anything in it can be opened by itself. */
  async inside(f, items = null, title = '') {
    let ours = null;
    if (!items) { DocEdit.busy('Looking inside', f.name); const here = Sheet.still(); try { items = await Packs.list(f, 0xFFFF); ours = await ArchiveBack.read(items); if (ours) { const from = `${ours.root}fylunor`; items = items.filter(x => x.path !== from); } if (items.length > Packs.MOST) items = items.slice(0, Packs.MOST); } catch (err) { if (!here()) return; Sheet.close(); return toast(err.message); } if (!here()) return; }
    if (!items.length) { if (Sheet.isOpen) Sheet.close(); return toast('There is nothing inside'); }
    const short = items.short; items = PackJoin.sorted(items);
    let pass = this.pass?.of === f ? this.pass.word : null; const locked = items.some(i => i.locked), pics = items.filter(x => PackJoin.PIC.test(x.name)), pdfs = items.filter(x => /\.pdf$/i.test(x.name)), picked = new Set(), urls = []; let find = '', choose = false;
    Sheet.open(`<div id="of-in"><h2 id="sheet-title">${esc(title || f.name)}</h2><p class="sheet-sub">${items.length} file${items.length === 1 ? '' : 's'} inside${locked ? ', with a password' : ''}. ${short ? 'The file was cut short, so only what came whole is here.' : 'Tap one to open it.'}</p>
      ${ours ? `<div class="of-ours"><p><b>An archive made by Fylunor</b>${ours.files.length === 1 ? 'One file' : `${ours.files.length} files`}, with ${ours.old ? 'names, folders, tags and dates' : 'names, folders, tags and page settings'}. Nothing you have now is replaced.</p><button type="button" class="btn btn-primary" data-back>${icon('i-import')} Bring everything back</button></div>` : ''}
      ${items.length > 8 ? `<label class="fq-find" style="margin-top:var(--s4)">${icon('i-search')}<input id="of-find" type="search" placeholder="Find a file" aria-label="Find a file" autocomplete="off"></label>` : ''}
      ${items.length > 1 ? `<div class="dp-row is-scroll of-do"><button type="button" class="dp-chip" data-choose aria-pressed="false">Choose some</button>${pics.length > 1 ? `<button type="button" class="dp-chip" data-join="pictures">Pictures as one PDF</button>` : ''}${pdfs.length > 1 ? '<button type="button" class="dp-chip" data-join="pdfs">Join the PDFs</button>' : ''}</div>` : ''}
      <div class="of-list" id="of-rows"></div><p class="tiny" id="of-more"></p>
      <button type="button" class="btn btn-ghost" data-all style="width:100%;margin-top:var(--s4)">${icon('i-import')}<span></span></button></div>`);
    const el = $('#of-in'), sharp = [...items.keys()].filter(i => PackJoin.PIC.test(items[i].name) && !items[i].locked && items[i].size < 12e6);
    // A small picture of each picture, made only when it comes into sight.
    const eye = new IntersectionObserver(l => l.forEach(async x => { if (!x.isIntersecting) return; eye.unobserve(x.target); const it = items[+x.target.dataset.i]; try { it.url ||= await (async () => { const im = await createImageBitmap(new Blob([await it.get()]), { resizeWidth: 96, resizeQuality: 'medium' }), c = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }); c.getContext('2d').drawImage(im, 0, 0); im.close(); const u = URL.createObjectURL(await canvasBlob(c, 'image/jpeg', .8)); urls.push(u); return u; })(); const g = x.target.querySelector('.glyph'); if (g && el.isConnected) g.innerHTML = `<img alt="" src="${it.url}">`; } catch { /* its icon stays */ } }));
    const draw = () => {
      const l = items.map((x, i) => [x, i]).filter(([x]) => !find || `${x.path}/${x.name}`.toLowerCase().includes(find)), n = picked.size;
      $('#of-rows').innerHTML = l.slice(0, 300).map(([x, i]) => `<button type="button" class="rec${picked.has(i) ? ' is-picked' : ''}" data-i="${i}"${choose ? ` aria-pressed="${picked.has(i)}"` : ''}><span class="glyph">${x.url ? `<img alt="" src="${x.url}">` : icon(this.icon(x.name))}</span><span class="rec-body"><span class="t">${esc(x.name)}</span><span class="d">${humanSize(x.size)}${x.path ? ` · ${esc(x.path)}` : ''}</span></span><span class="go">${choose ? `<i class="of-tick">${picked.has(i) ? icon('i-check') : ''}</i>` : icon('i-chev')}</span></button>`).join('') || '<p class="tiny">Nothing has that name.</p>';
      $('#of-more').textContent = l.length > 300 ? `And ${l.length - 300} more. Type a name to find one.` : ''; $('[data-all] span', el).textContent = choose ? n ? `Bring ${n} into Fylunor` : 'Tap the ones you want' : `Bring ${items.length === 1 ? 'it' : `all ${Math.min(items.length, 200)}`} into Fylunor`; $('[data-all]', el).disabled = choose && !n;
      $$('.dp-chip', el).forEach(b => { if (b.dataset.join) b.textContent = b.dataset.join === 'pdfs' ? n > 1 ? 'Join the chosen PDFs' : 'Join the PDFs' : n > 1 ? 'Chosen pictures as one PDF' : 'Pictures as one PDF'; else { b.setAttribute('aria-pressed', choose); b.classList.toggle('on', choose); } });
      $$('[data-i]', el).forEach(b => { if (sharp.includes(+b.dataset.i) && !items[+b.dataset.i].url) eye.observe(b); });
    };
    draw(); const gone = setInterval(() => { if (el.isConnected && Sheet.isOpen) return; clearInterval(gone); eye.disconnect(); urls.forEach(u => URL.revokeObjectURL(u)); items.forEach(x => { x.url = null; }); }, 800);
    const get = async list => {
      if (list.some(x => x.locked) && !pass) { const first = list.find(x => x.locked); pass = await this.password(f.name, async p => { await first.get(p); return p; }); if (!pass) return null; this.pass = { of: f, word: pass }; }
      const here = Sheet.still(), out = []; for (const x of list) { try { out.push(new File([await x.get(pass)], x.name, { type: FileTools.mime(x.name) })); } catch (err) { if (list.length === 1) throw err; console.warn(x.name, err); } if (!here()) throw this.STOP; } return out;
    };
    const find1 = $('#of-find'); if (find1) find1.oninput = () => { find = find1.value.trim().toLowerCase(); draw(); };
    el.onclick = async e => {
      const one = e.target.closest('[data-i]'), all = e.target.closest('[data-all]'), join = e.target.closest('[data-join]')?.dataset.join;
      if (ours && e.target.closest('[data-back]')) return ArchiveBack.run(ours);
      if (e.target.closest('[data-choose]')) { choose = !choose; picked.clear(); return draw(); }
      if (one && choose) { const i = +one.dataset.i; picked.has(i) ? picked.delete(i) : picked.add(i); const y = one.closest('.sheet-body, .sheet')?.scrollTop; draw(); void y; return; }
      if (!one && !all && !join) return; const some = [...picked].map(i => items[i]);
      try {
        if (join) {
          const from = join === 'pdfs' ? pdfs : pics, list = some.length > 1 ? from.filter(x => some.includes(x)) : from; if (list.length < 2) return toast(`Choose two or more ${join === 'pdfs' ? 'PDFs' : 'pictures'}`); const got = await get(list); if (!got) return;
          DocEdit.busy('Making one PDF', `${got.length} ${join === 'pdfs' ? 'PDFs' : 'pictures'}`); const here = Sheet.still(), r = await PackJoin[join](got); if (!await here.settled()) return toast('Stopped. Nothing was made'); const rec = await Storage.save({ name: `${(title || f.name).replace(/\.[^.]+$/, '')}.pdf`, kind: 'pdf', bucket: 'recent' }, new Blob([r.bytes], { type: 'application/pdf' })); if (Sheet.isOpen) Sheet.close(); await Workspace.reload(); App.refresh(); await Editor.open('pdf', rec.id); return toast(r.bad ? `${r.bad} could not be read and ${r.bad === 1 ? 'was' : 'were'} left out` : `One PDF with ${r.pages} page${r.pages === 1 ? '' : 's'}`);
        }
        const got = await get(one ? [items[+one.dataset.i]] : choose ? some : items.slice(0, 200)); if (!got) return; if (Sheet.isOpen) Sheet.close(); if (!one) return importFiles(got); await openAny('', got[0]);
      } catch (err) { if (err !== this.STOP) { console.warn(err); if (join && Sheet.isOpen) Sheet.close(); } toast(err.message || 'That could not be opened'); }
    };
  },
  icon(n) { const k = this.MEDIA.test(n) ? 'media' : Packs.is(n) ? 'pack' : /\.[a-z0-9]+$/i.test(n) ? kindFromName(n) : ''; return { sheet: 'i-sheet', pdf: 'i-pdf', image: 'i-image', deck: 'i-deck', media: 'i-speaker', pack: 'i-organise' }[k] || 'i-doc'; },
  /** The files that came with an email. */
  async attached(f) {
    const b = new Uint8Array(await f.arrayBuffer()); if (DocOld.is(b)) return MsgRead.open(b).files.map(x => ({ name: x.name, path: '', size: x.bytes.length, get: async () => x.bytes }));
    const bin = Array.from({ length: Math.ceil(b.length / 32768) }, (_, i) => String.fromCharCode(...b.subarray(i * 32768, (i + 1) * 32768))).join(''); return EmlRead.flat(EmlRead.part(bin)).filter(p => p.file).map(p => { const s = EmlRead.bytes(p), u = Uint8Array.from(s, c => c.charCodeAt(0) & 255); return { name: p.file, path: '', size: u.length, get: async () => u }; });
  },
  /** What more can be done with a file that is kept as it came. */
  more(rec) { const n = rec.name; return Packs.is(n) ? ['Look inside', 'i-organise'] : /\.(eml|msg)$/i.test(n) ? ['Attached files', 'i-link'] : this.MEDIA.test(n) ? ['Play', 'i-speaker'] : OpenMore.FONT.test(n) ? ['Look at it', 'i-type'] : rec.props?.locked ? ['Type the password', 'i-lock'] : !rec.props?.convertedTo && !Formats.canRead(n) && !this.GOOGLE.test(n) && !/\.(exe|apk|msi|dll|iso|dmg)$/i.test(n) ? ['Look for words inside', 'i-search'] : null; },
  async again(rec) {
    const f = new File([await Storage.blob(rec.id)], rec.name); if (Packs.is(rec.name)) return this.inside(f); if (this.MEDIA.test(rec.name)) return this.play(f); if (OpenMore.FONT.test(rec.name)) return OpenMore.font(f);
    if (/\.(eml|msg)$/i.test(rec.name)) { const l = await this.attached(f); return l.length ? this.inside(f, l, 'Attached files') : toast('Nothing is attached to it'); } if (rec.props?.locked) return openAny('', f, rec);
    DocEdit.busy('Looking for words', rec.name); const here = Sheet.still(); let r; try { r = await OpenMore.strings(f); } catch (err) { if (!here()) return; Sheet.close(); throw err; } if (!here()) return; Sheet.close(); const copy = await Storage.save({ name: rec.name.replace(/\.[^.]+$/, ''), kind: 'doc', bucket: 'recent', folderId: rec.folderId || null }, r.content); await Workspace.reload(); App.refresh(); await Editor.open('doc', copy.id); toast(r.note.split('. ')[0]);
  },
  play(f, fresh = false) {
    const film = /\.(mp4|m4v|webm|mov|3gp|mkv)$/i.test(f.name), type = { mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', wav: 'audio/wav', opus: 'audio/ogg', ogg: 'audio/ogg', oga: 'audio/ogg', flac: 'audio/flac', amr: 'audio/amr', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/mp4', webm: 'video/webm', '3gp': 'video/3gpp', mkv: 'video/x-matroska' }[Formats.ext(f.name)], url = URL.createObjectURL(new Blob([f], { type }));
    Sheet.open(`<div id="of-play"><h2 id="sheet-title">${esc(f.name)}</h2><p class="sheet-sub">${humanSize(f.size)}</p><${film ? 'video playsinline' : 'audio'} controls autoplay src="${url}"></${film ? 'video' : 'audio'}><p class="tiny" hidden>This phone cannot play that kind of ${film ? 'video' : 'sound'}. The file is kept, and you can share it.</p>
      <div class="of-play"><button type="button" data-by="-10">${icon('i-undo')}<span>10 seconds back</span></button><button type="button" data-by="10">${icon('i-redo')}<span>10 seconds on</span></button></div>
      <p class="dp-label">Speed</p><div class="dp-row">${[.75, 1, 1.25, 1.5, 2].map(n => `<button type="button" class="dp-chip${n === 1 ? ' on' : ''}" data-rate="${n}" aria-pressed="${n === 1}">${n}×</button>`).join('')}</div>
      ${fresh ? `<button type="button" class="btn btn-ghost" data-keep style="width:100%;margin-top:var(--s4)">${icon('i-import')}Keep it in Fylunor</button>` : ''}</div>`);
    $('#of-play').onclick = async e => {
      const by = e.target.closest('[data-by]'), r = e.target.closest('[data-rate]'), m = $('#of-play > :is(audio,video)');
      if (by) m.currentTime = Math.max(0, Math.min(m.duration || 1e9, m.currentTime + +by.dataset.by)); if (r) { m.playbackRate = +r.dataset.rate; $$('#of-play [data-rate]').forEach(b => { b.classList.toggle('on', b === r); b.setAttribute('aria-pressed', b === r); }); }
      if (e.target.closest('[data-keep]')) { const got = await bringIn(f); await Workspace.reload(); App.refresh(); e.target.closest('[data-keep]')?.remove(); toast(got.n ? 'Kept in your files' : 'It could not be kept'); }
    };
    const m = $('#of-play > :is(audio,video)'); m.onerror = () => { m.hidden = true; $('#of-play .tiny').hidden = false; }; const t = setInterval(() => { if (m.isConnected && Sheet.isOpen) return; clearInterval(t); m.pause(); m.removeAttribute('src'); m.load(); URL.revokeObjectURL(url); }, 400);
  },

  /* ================= from another app: "Open with", and Share ================= */
  get phone() { return (globalThis.Capacitor?.isNativePlatform?.() && Capacitor.Plugins?.OpenWith) || null; },
  listen() { this.phone?.addListener?.('came', () => this.came()); },
  /** Waits until somebody is in the app, and never over what they are doing. */
  async came() {
    if (!this.phone || !['app', 'editor'].includes(App.screen) || !State.data.tourSeen) return; if (this.busy) { this.late = true; return; } this.busy = true;
    try {
      const { files = [], text = '', title = '', missed = 0 } = await this.phone.take(); if (!files.length && !text) { if (missed) toast('That file could not be read'); return; }
      if (App.screen === 'editor') await Editor.close(); if (FormHand.el) return; const got = [];
      for (const f of files) { try { const b = await fetch(Capacitor.convertFileSrc(f.path)).then(r => r.blob()); if (b.size) got.push(new File([b], f.name, { type: f.type || b.type })); } catch (err) { console.warn(err); } } await this.phone.done({ paths: files.map(f => f.path) });
      if (got.length > 1) return await importFiles(got); if (got.length) return await openAny('', got[0]); if (text) return await Editor.open('doc', null, { name: (title || text.split('\n')[0]).slice(0, 60) || 'Shared note', content: `<p>${esc(text).replace(/\n/g, '</p><p>')}</p>` }); toast('That file could not be read');
    } catch (err) { console.warn(err); } finally { this.busy = false; if (this.late) { this.late = false; this.came(); } }
  }
};
