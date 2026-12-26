/* Fylunor — looking inside ZIP, 7z, TAR, GZ, BZ2 and XZ files.
 *
 * js/unzip.js is the quick reader the app uses for its own needs (a Word file is a
 * ZIP). This is the full one, for the tools: it lists before it unpacks, checks
 * every file against the check number kept beside it, opens ZIP files that have a
 * password, and reads the other kinds of packed file people are sent.
 *
 * A list is { kind, files: [{ name, size, packed, date, dir, lock, get() }], locked }.
 * get() gives the bytes, or throws in plain words. Nothing is unpacked until asked.
 *
 * NOT READ, AND SAID SO: RAR; 7z with a password; 7z pressed with PPMd or BCJ2.
 */
const Unpack = {
  /** More than this in one file does not fit in a phone's memory. It also stops a small file made to swell. */
  MOST: 700 * 1048576,
  ASK: 'This file has a password. Type it to go on.',
  WRONG: 'That password does not open it.',
  is(u8) { const m = (s, o = 0) => s.every((b, i) => u8[o + i] === b); return m([0x50, 0x4B, 3, 4]) || m([0x50, 0x4B, 5, 6]) || m([0x50, 0x4B, 7, 8]) ? 'zip' : m([0x37, 0x7A, 0xBC, 0xAF, 0x27, 0x1C]) ? '7z' : m([0x1F, 0x8B, 8]) ? 'gz' : m([0x42, 0x5A, 0x68]) && u8[3] > 0x30 && u8[3] < 0x3A ? 'bz2' : m([0xFD, 0x37, 0x7A, 0x58, 0x5A, 0]) ? 'xz' : m([0x52, 0x61, 0x72, 0x21, 0x1A, 7]) ? 'rar' : m([0x75, 0x73, 0x74, 0x61, 0x72], 257) || this.tarHead(u8, 0) ? 'tar' : ''; },
  LABEL: { zip: 'ZIP', '7z': '7z', gz: 'GZ', bz2: 'BZ2', xz: 'XZ', tar: 'TAR', 'tar.gz': 'TAR.GZ', 'tar.bz2': 'TAR.BZ2', 'tar.xz': 'TAR.XZ' },

  async open(u8, name = 'file') {
    const kind = this.is(u8), plain = n => ({ gz: /\.(gz|gzip)$/i, bz2: /\.(bz2?|bzip2)$/i, xz: /\.xz$/i }[n]);
    if (kind === 'zip') return this.zip(u8); if (kind === '7z') return this.seven(u8); if (kind === 'tar') return { kind, files: this.tar(u8) };
    if (kind === 'rar') throw new Error('RAR files cannot be opened here. Ask for it as a ZIP file, or open it on a computer.');
    if (!kind) throw new Error(this._cut(name) ? 'This is one piece of a file that was cut up. Use “Join the pieces” first.' : 'This is not a ZIP, 7z, TAR, GZ, BZ2 or XZ file, or it is badly damaged.');
    const got = kind === 'gz' ? await this.gz(u8) : kind === 'bz2' ? { bytes: this.bz2(u8) } : { bytes: this.xz(u8) }, b = got.bytes;
    if (this.is(b) === 'tar') { const files = this.tar(b); if (got.bad && files.length) files.at(-1).bad = true; return { kind: `tar.${kind}`, files, bad: got.bad }; }
    const n = got.name || name.replace(plain(kind), '').replace(/\.tgz$/i, '.tar') || 'file'; return { kind, bad: got.bad, files: [{ name: Zip.clean(n), size: b.length, packed: u8.length, date: got.date, bad: got.bad, get: async () => b }] };
  },
  _cut: n => /\.(\d{3}|z\d\d)$/i.test(n),

  /* ================= ZIP ================= */
  CP: 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ',
  words(b, flag) { try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch { return flag & 0x800 ? new TextDecoder().decode(b) : [...b].map(c => c < 128 ? String.fromCharCode(c) : this.CP[c - 128]).join(''); } },
  when(t, d) { return d ? new Date(1980 + (d >> 9), (d >> 5 & 15) - 1, d & 31, t >> 11, t >> 5 & 63, (t & 31) * 2) : null; },
  zip(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), N = u8.length, u16 = o => dv.getUint16(o, true), u32 = o => dv.getUint32(o, true), u64 = o => u32(o) + u32(o + 4) * 4294967296; let end = -1;
    for (let i = N - 22; i >= Math.max(0, N - 65557); i--) if (u32(i) === 0x06054b50) { end = i; break; }
    let list = null, note = ''; const extras = (o, n, e) => { for (const z = o + n; o + 4 <= z; o += 4 + u16(o + 2)) { const id = u16(o), k = o + 4; if (id === 0x9901) e.aes = { v: u16(k), s: dv.getUint8(k + 4), m: u16(k + 5) }; if (id === 1) { let q = k; if (e.size === 0xFFFFFFFF) { e.size = u64(q); q += 8; } if (e.packed === 0xFFFFFFFF) { e.packed = u64(q); q += 8; } if (e.at === 0xFFFFFFFF) e.at = u64(q); } if (id === 0x7075 && n > 9) try { e.name = new TextDecoder('utf-8', { fatal: true }).decode(u8.subarray(k + 5, k + u16(o + 2))); } catch { /* the usual name will do */ } } };
    if (end >= 0) {
      let count = u16(end + 10), at = u32(end + 16), size = u32(end + 12), stop = end; if (end > 20 && u32(end - 20) === 0x07064b50) { let z = u64(end - 12); if (!(z < end) || u32(z) !== 0x06064b50) { for (z = end - 76; z > 0 && u32(z) !== 0x06064b50; z--); } if (z > 0) { count = u64(z + 32); size = u64(z + 40); at = u64(z + 48); stop = z; } }
      // Some files have something else in front, so every place given is that much further on.
      const lead = stop - size - at, shift = at + 4 <= N && u32(at) === 0x02014b50 ? 0 : lead > 0 ? lead : 0; list = []; let p = at + shift;
      for (let i = 0; i < count; i++) { if (p + 46 > N || u32(p) !== 0x02014b50) { list = i ? list : null; note = 'cut'; break; } const n = u16(p + 28), x = u16(p + 30), flag = u16(p + 8), e = { flag, method: u16(p + 10), time: u16(p + 12), day: u16(p + 14), crc: u32(p + 16), packed: u32(p + 20), size: u32(p + 24), at: u32(p + 42), disk: u16(p + 34), name: this.words(u8.subarray(p + 46, p + 46 + n), flag) }; extras(p + 46 + n, x, e); e.at += shift; list.push(e); p += 46 + n + x + u16(p + 32); }
      if (list && !count && u32(0) === 0x04034b50) list = null;
    }
    if (!list || (list.length && list.every(e => e.at + 4 > N || u32(e.at) !== 0x04034b50))) { list = [...this.heads(u8, dv)]; note = 'cut'; if (!list.length) throw new Error('This ZIP file is damaged, and nothing in it could be found.'); }
    const box = { kind: 'zip', cut: note === 'cut', key: '', locked: false };
    box.files = list.map(e => { const dir = /[\\/]$/.test(e.name), f = { name: Zip.clean(e.name) + (dir ? '/' : ''), size: e.size, packed: e.packed, date: this.when(e.time, e.day), dir, lock: Boolean(e.flag & 1), e }; if (f.lock && !dir) box.locked = true; f.raw = () => { if (e.body) return e.body; if (e.at + 30 > N || u32(e.at) !== 0x04034b50) return null; const s = e.at + 30 + u16(e.at + 26) + u16(e.at + 28); return u8.subarray(s, Math.min(N, s + e.packed)); }; f.get = (half = false) => this.one(f, box.key, half); return f; });
    box.unlock = async key => { const f = box.files.filter(f => f.lock && !f.dir).sort((a, b) => a.packed - b.packed)[0]; if (!f) return true; if (!await this.opens(f, key)) return false; box.key = key; return true; }; return box;
  },
  /** With its list gone, each part still says its own name. */
  *heads(u8, dv) {
    const N = u8.length, u16 = o => dv.getUint16(o, true), u32 = o => dv.getUint32(o, true), next = o => { for (let i = o; i + 4 <= N; i++) if (u8[i] === 0x50 && u8[i + 1] === 0x4B && (u8[i + 2] === 3 && u8[i + 3] === 4 || u8[i + 2] === 7 && u8[i + 3] === 8 || u8[i + 2] === 1 && u8[i + 3] === 2 || u8[i + 2] === 5 && u8[i + 3] === 6)) return i; return N; };
    for (let p = u32(0) === 0x04034b50 ? 0 : next(1); p + 30 <= N;) {
      if (u32(p) !== 0x04034b50) { p = next(p + 1); continue; } const flag = u16(p + 6), n = u16(p + 26), x = u16(p + 28), s = p + 30 + n + x, e = { flag, method: u16(p + 8), time: u16(p + 10), day: u16(p + 12), crc: u32(p + 14), packed: u32(p + 18), size: u32(p + 22), at: p, name: this.words(u8.subarray(p + 30, p + 30 + n), flag) }; if (s > N || !n || n > 1000) { p = next(p + 4); continue; }
      for (let o = p + 30 + n; o + 4 <= s; o += 4 + u16(o + 2)) if (u16(o) === 0x9901) e.aes = { v: u16(o + 4), s: u8[o + 8], m: u16(o + 9) };
      let z = s + e.packed; if (flag & 8) { z = next(s); while (z < N && u32(z) === 0x08074b50 && u32(z + 8) !== z - s) z = next(z + 4); if (z < N && u32(z) === 0x08074b50) { e.crc = u32(z + 4); e.size = u32(z + 12); } else e.crc = null; e.packed = z - s; e.body = u8.subarray(s, z); } else if (z > N || (z + 4 <= N && ![0x04034b50, 0x02014b50, 0x08074b50, 0x06054b50, 0x08064b50].includes(u32(z)))) { const q = next(s); if (z > N || q < z) { z = Math.min(q, N); e.body = u8.subarray(s, z); e.short = true; } } yield e; p = Math.max(z, p + 30);
    }
  },
  async one(f, key, half) {
    const { e } = f; let b = f.raw(), m = e.method, sum = e.crc; if (!b) throw new Error(`${this.leaf(f.name)} is damaged.`); if (e.size > this.MOST) throw new Error(`${this.leaf(f.name)} is too large to open on a phone.`);
    if (f.lock) { if (!key) throw new Error(this.ASK); if (m === 99) { b = await ZipLock.off(b, key, e.aes); m = e.aes.m; if (e.aes.v === 2) sum = null; } else { b = ZipLock.old(b, key, e.flag & 8 ? e.time >> 8 : e.crc >>> 24); } if (!b) throw new Error(this.WRONG); }
    let out, bad = Boolean(e.short); try { out = m === 0 ? b.slice() : m === 8 ? await this.inflate(b, 'deflate-raw', half) : m === 12 ? this.bz2(b) : m === 14 ? this.lzmaZip(b, e.size) : m === 95 ? this.xz(b) : null; } catch (err) { if (err.big) throw err; out = null; bad = true; }
    if (out === null && !bad) throw new Error(`${this.leaf(f.name)} is packed in a way that cannot be opened here.`); if (out?.cut) bad = true; if (out && sum !== null && crc32(out) !== sum) bad = true; if (bad && !half) throw new Error(`${this.leaf(f.name)} is damaged.`); f.bad = bad; return out;
  },
  async opens(f, key) { const { e } = f, b = f.raw(); if (!b || !key) return false; if (e.method === 99) return Boolean(await ZipLock.off(b, key, e.aes)); if (!ZipLock.old(b, key, e.flag & 8 ? e.time >> 8 : e.crc >>> 24)) return false; try { await this.one(f, key); return true; } catch { return false; } },
  leaf: n => n.replace(/\/$/, '').split('/').pop(),
  /** The browser's own unpacker. With `half`, what came out before the damage is kept. */
  async inflate(b, how, half) {
    const s = new DecompressionStream(how), w = s.writable.getWriter(); w.write(b).catch(() => {}); w.close().catch(() => {}); const r = s.readable.getReader(), parts = []; let n = 0, cut = false; try { for (;;) { const { done, value } = await r.read(); if (done) break; parts.push(value); if ((n += value.length) > this.MOST) { r.cancel().catch(() => {}); throw Object.assign(new Error('What is inside is too large to open on a phone.'), { big: true }); } } } catch (err) { if (err.big || !half) throw err; cut = true; }
    const out = new Uint8Array(n); let p = 0; for (const x of parts) { out.set(x, p); p += x.length; } if (cut) out.cut = true; return out;
  },

  /* ================= GZ and TAR ================= */
  async gz(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), f = u8[3], t = dv.getUint32(4, true); let p = 10, name = ''; if (f & 4) p += 2 + dv.getUint16(p, true); if (f & 8) { const s = p; while (p < u8.length && u8[p]) p++; name = this.words(u8.subarray(s, p), 0); p++; } if (f & 16) { while (p < u8.length && u8[p]) p++; p++; } if (f & 2) p += 2;
    const b = await this.inflate(u8.subarray(p), 'deflate-raw', true), n = u8.length, ok = n > 8 && dv.getUint32(n - 4, true) === b.length % 4294967296 && dv.getUint32(n - 8, true) === crc32(b);
    if (!ok) { try { const all = await this.inflate(u8, 'gzip', false); if (all.length >= b.length) return { bytes: all, name, date: t ? new Date(t * 1000) : null }; } catch { /* damaged, or several in a row */ } if (!b.length) throw new Error('This file is damaged and could not be opened.'); } delete b.cut; return { bytes: b, name, date: t ? new Date(t * 1000) : null, bad: !ok };
  },
  tarHead(u8, p) { if (p + 512 > u8.length || !u8[p]) return false; let s = 0; for (let i = 0; i < 512; i++) s += i > 147 && i < 156 ? 32 : u8[p + i]; const t = String.fromCharCode(...u8.subarray(p + 148, p + 156)).replace(/[\0 ]+$/, '').trim(); return /^[0-7]+$/.test(t) && parseInt(t, 8) === s; },
  tar(u8) {
    const out = [], str = (o, n) => { let e = o; while (e < o + n && u8[e]) e++; return this.words(u8.subarray(o, e), 0); }, num = (o, n) => { if (u8[o] & 128) { let v = 0; for (let i = 1; i < n; i++) v = v * 256 + u8[o + i]; return v; } return parseInt(str(o, n).trim() || '0', 8) || 0; }; let long = '', pax = {};
    for (let p = 0; p + 512 <= u8.length;) {
      if (!u8[p]) { p += 512; continue; } if (!this.tarHead(u8, p)) { if (out.length) { out.at(-1).bad = true; break; } throw new Error('This TAR file is damaged.'); }
      const type = String.fromCharCode(u8[p + 156] || 48), size = pax.size && !/[xgLK]/.test(type) ? +pax.size : num(p + 124, 12), s = p + 512, z = s + size, front = str(p + 257, 5) === 'ustar' && u8[p + 262] === 0 ? str(p + 345, 155) : ''; p = s + Math.ceil(size / 512) * 512;
      if (type === 'L') { long = this.words(u8.subarray(s, z), 0).replace(/\0+$/, ''); continue; } if (type === 'x') { const t = new TextDecoder().decode(u8.subarray(s, z)); for (const m of t.matchAll(/\d+ ([^=\n]+)=([^\n]*)\n/g)) pax[m[1]] = m[2]; continue; } if (/[gK]/.test(type)) continue;
      const name = pax.path || long || (front ? `${front}/` : '') + str(s - 512, 100), dir = type === '5' || /\/$/.test(name); long = ''; pax = {}; if (!dir && !/[07]/.test(type)) continue; const cut = z > u8.length; out.push({ name: Zip.clean(name) + (dir ? '/' : ''), size, packed: size, date: new Date(num(s - 512 + 136, 12) * 1000), dir, bad: cut, get: async half => { if (cut && !half) throw new Error(`${this.leaf(name)} is damaged.`); return u8.slice(s, z); } });
    }
    return out;
  },
  /** A TAR of its own. */
  tarOf(files) {
    const enc = new TextEncoder(), parts = [], head = (name, size, type, date, pre = '') => { const h = new Uint8Array(512), put = (o, s) => h.set(typeof s === 'string' ? enc.encode(s) : s, o), oct = (n, l) => Math.floor(n).toString(8).padStart(l, '0'); put(0, name.subarray(0, 100)); put(100, type === '5' ? '0000755\0' : '0000644\0'); put(108, '0000000\0'); put(116, '0000000\0'); put(124, `${oct(size, 11)}\0`); put(136, `${oct((date || new Date()).getTime() / 1000, 11)}\0`); put(148, '        '); put(156, type); put(257, 'ustar\x0000'); if (pre) put(345, pre); let s = 0; for (const b of h) s += b; put(148, `${oct(s, 6)}\0 `); return h; }, pad = n => new Uint8Array((512 - n % 512) % 512);
    for (const f of files) { const n = enc.encode(f.name); if (n.length > 100) { const line = ` path=${f.name}\n`, l = enc.encode(line).length; let k = l + String(l).length; if (String(k).length !== String(l).length) k = l + String(k).length; const b = enc.encode(k + line); parts.push(head(enc.encode('PaxHeader'), b.length, 'x', f.date), b, pad(b.length)); } const b = f.bytes || new Uint8Array(0); parts.push(head(n, b.length, f.dir ? '5' : '0', f.date), b, pad(b.length)); } parts.push(new Uint8Array(1024)); return new Blob(parts);
  },

  /* ================= BZ2 ================= */
  bz2(u8) {
    let p = 0, buf = 0, have = 0; const parts = []; let total = 0; const bits = n => { let v = 0; while (n > 0) { if (!have) { if (p >= u8.length) throw new Error('This file is damaged and could not be opened.'); buf = u8[p++]; have = 8; } const k = Math.min(n, have); v = v << k | buf >> (have - k) & (1 << k) - 1; have -= k; n -= k; } return v >>> 0; }, bad = () => { throw new Error('This file is damaged and could not be opened.'); };
    while (p + 4 < u8.length) {
      if (bits(8) !== 0x42 || bits(8) !== 0x5A || bits(8) !== 0x68) { if (parts.length) break; bad(); } const size = (bits(8) - 48) * 100000, tt = new Uint32Array(size);
      for (;;) {
        const a = bits(24), b = bits(24); if (a === 0x177245 && b === 0x385090) { bits(32 - 8); bits(8); have = 0; break; } if (a !== 0x314159 || b !== 0x265359) bad(); bits(24); bits(8); if (bits(1)) bad(); const start = bits(24), used = bits(16), sym = []; for (let i = 0; i < 16; i++) if (used & 0x8000 >> i) { const m = bits(16); for (let j = 0; j < 16; j++) if (m & 0x8000 >> j) sym.push(i * 16 + j); }
        const groups = bits(3), nSel = bits(15); if (groups < 2 || groups > 6 || !nSel) bad(); const order = [0, 1, 2, 3, 4, 5], sel = new Uint8Array(nSel); for (let i = 0; i < nSel; i++) { let j = 0; while (bits(1)) if (++j >= groups) bad(); const v = order.splice(j, 1)[0]; order.unshift(v); sel[i] = v; }
        const n = sym.length + 2, T = []; for (let g = 0; g < groups; g++) { const len = new Uint8Array(n); let l = bits(5); for (let i = 0; i < n; i++) { for (;;) { if (l < 1 || l > 20) bad(); if (!bits(1)) break; l += bits(1) ? -1 : 1; } len[i] = l; } const lim = new Int32Array(22), base = new Int32Array(22), perm = [], cnt = new Int32Array(22); for (let k = 1; k <= 20; k++) for (let i = 0; i < n; i++) if (len[i] === k) { perm.push(i); cnt[k]++; } let code = 0, at = 0; for (let k = 1; k <= 20; k++) { base[k] = at - code; code += cnt[k]; at += cnt[k]; lim[k] = code - 1; code <<= 1; } T.push({ lim, base, perm, cnt }); }
        const count = new Uint32Array(256), mtf = sym.slice(); let len = 0, run = 0, step = 0, gi = -1, left = 0, t = null; const endSym = n - 1; for (;;) { if (!left) { if (++gi >= nSel) bad(); t = T[sel[gi]]; left = 50; } left--; let k = 1, c = bits(1); while (k <= 20 && (!t.cnt[k] || c > t.lim[k])) { k++; c = c << 1 | bits(1); } if (k > 20) bad(); const s = t.perm[t.base[k] + c]; if (s < 2) { if (!run) step = 1; run += step << s; step <<= 1; continue; } if (run) { const v = mtf[0]; if (len + run > size) bad(); count[v] += run; tt.fill(v, len, len + run); len += run; run = 0; } if (s === endSym) break; const v = mtf.splice(s - 1, 1)[0]; mtf.unshift(v); if (len >= size) bad(); count[v]++; tt[len++] = v; }
        if (start >= len) bad(); let s = 0; const at = new Uint32Array(256); for (let i = 0; i < 256; i++) { at[i] = s; s += count[i]; } for (let i = 0; i < len; i++) tt[at[tt[i] & 255]++] |= i << 8;
        let out = new Uint8Array(Math.max(1024, len * 1.3 | 0)), o = 0, q = tt[start] >>> 8, last = -1, same = 0; const room = k => { if (o + k > out.length) { const x = new Uint8Array(Math.max(out.length * 2, o + k)); x.set(out); out = x; } }; for (let i = 0; i < len; i++) { const e = tt[q], c = e & 255; q = e >>> 8; if (same === 4) { room(c); out.fill(last, o, o + c); o += c; same = 0; last = -1; continue; } if (c === last) same++; else { last = c; same = 1; } room(1); out[o++] = c; } total += o; if (total > this.MOST) throw Object.assign(new Error('What is inside is too large to open on a phone.'), { big: true }); parts.push(out.subarray(0, o));
      }
    }
    return this.glue(parts, total);
  },
  glue(parts, n) { if (parts.length === 1) return parts[0]; const out = new Uint8Array(n); let p = 0; for (const x of parts) { out.set(x, p); p += x.length; } return out; },

  /* ================= LZMA, as 7z and XZ use it ================= */
  LZMA: class {
    constructor(size) { this.out = new Uint8Array(Math.max(1, size)); this.o = 0; this.from = 0; this.state = 0; this.rep = [0, 0, 0, 0]; }
    props(b) { this.lc = b % 9; b = b / 9 | 0; this.lp = b % 5; this.pb = b / 5 | 0; this.lit = new Uint16Array(0x300 << this.lc + this.lp); }
    reset() { this.state = 0; this.rep = [0, 0, 0, 0]; const P = n => new Uint16Array(n).fill(1024); this.lit.fill(1024); this.m = P(192); this.r = P(12); this.r0 = P(12); this.r1 = P(12); this.r2 = P(12); this.r0l = P(192); this.slot = [P(64), P(64), P(64), P(64)]; this.spec = P(128); this.align = P(16); this.len = this.lens(P); this.rlen = this.lens(P); }
    lens(P) { return { c: P(2), low: P(128), mid: P(128), high: P(256) }; }
    room(n) { if (n <= this.out.length) return; if (n > Unpack.MOST) throw Object.assign(new Error('What is inside is too large to open on a phone.'), { big: true }); const x = new Uint8Array(Math.min(Unpack.MOST, Math.max(n, this.out.length * 2))); x.set(this.out); this.out = x; }
    /** Unpacks until the output is `end` long, or a mark says stop. Returns where the input was left. */
    run(d, p, end, last = d.length) {
      if (d[p]) throw new Error('This file is damaged and could not be opened.'); let range = 0xFFFFFFFF, code = (d[p + 1] << 24 | d[p + 2] << 16 | d[p + 3] << 8 | d[p + 4]) >>> 0; p += 5; const O = this.out, { lc, lit, m, r, r0, r1, r2, r0l, slot, spec, align } = this, lpM = (1 << this.lp) - 1, pbM = (1 << this.pb) - 1; let o = this.o, st = this.state, [a, b, c, e] = this.rep;
      const bit = (t, i) => { const v = t[i], k = (range >>> 11) * v; if (code < k) { range = k; t[i] = v + (2048 - v >> 5); if (range < 0x1000000) { range = range * 256 >>> 0; code = (code << 8 | d[p++]) >>> 0; } return 0; } range -= k; code -= k; t[i] = v - (v >> 5); if (range < 0x1000000) { range = range * 256 >>> 0; code = (code << 8 | d[p++]) >>> 0; } return 1; };
      const tree = (t, off, n) => { let x = 1; for (let i = 0; i < n; i++) x = x << 1 | bit(t, off + x); return x - (1 << n); }, back = (t, off, n) => { let x = 1, s = 0; for (let i = 0; i < n; i++) { const q = bit(t, off + x); x = x << 1 | q; s |= q << i; } return s; }, length = (L, ps) => bit(L.c, 0) ? bit(L.c, 1) ? 16 + tree(L.high, 0, 8) : 8 + tree(L.mid, ps << 3, 3) : tree(L.low, ps << 3, 3), oops = () => { throw new Error('This file is damaged and could not be opened.'); };
      while (o < end) {
        if (p > last + 8) oops(); const ps = o - this.from & pbM;
        if (!bit(m, (st << 4) + ps)) { const prev = o ? O[o - 1] : 0, off = 0x300 * (((o - this.from & lpM) << lc) + (prev >> 8 - lc)); let x = 1; if (st > 6) { let mb = O[o - a - 1]; do { const h = mb >> 7 & 1; mb <<= 1; const q = bit(lit, off + (1 + h << 8) + x); x = x << 1 | q; if (h !== q) break; } while (x < 256); } while (x < 256) x = x << 1 | bit(lit, off + x); O[o++] = x; st = st < 4 ? 0 : st < 10 ? st - 3 : st - 6; continue; }
        let n; if (bit(r, st)) { if (!bit(r0, st)) { if (!bit(r0l, (st << 4) + ps)) { st = st < 7 ? 9 : 11; if (a >= o) oops(); O[o] = O[o - a - 1]; o++; continue; } } else { let t; if (!bit(r1, st)) t = b; else { if (!bit(r2, st)) t = c; else { t = e; e = c; } c = b; } b = a; a = t; } n = length(this.rlen, ps); st = st < 7 ? 8 : 11; }
        else { e = c; c = b; b = a; n = length(this.len, ps); st = st < 7 ? 7 : 10; const s = tree(slot[Math.min(n, 3)], 0, 6); if (s < 4) a = s; else { const k = (s >> 1) - 1; a = (2 | s & 1) << k >>> 0; if (s < 14) a += back(spec, a - s, k); else { let x = 0; for (let i = 0; i < k - 4; i++) { range >>>= 1; const q = code >= range ? 1 : 0; if (q) code -= range; x = x * 2 + q; if (range < 0x1000000) { range = range * 256 >>> 0; code = (code << 8 | d[p++]) >>> 0; } } a = a + x * 16 + back(align, 0, 4); if (a === 0xFFFFFFFF) { this.done = true; break; } } } }
        n += 2; if (a >= o) oops(); if (o + n > end) { if (this.open) { this.o = o; } n = end - o; } for (let q = o - a - 1, z = o + n; o < z;) O[o++] = O[q++];
      }
      this.o = o; this.state = st; this.rep = [a, b, c, e]; return p;
    }
    /** LZMA2: the same, cut into lengths that each say what they need. */
    two(d, p = 0) {
      for (;;) {
        if (p >= d.length) throw new Error('This file is damaged and could not be opened.'); const c = d[p++]; if (!c) return p; if (c === 1) this.from = this.o; if (c < 3) { const n = (d[p] << 8 | d[p + 1]) + 1; p += 2; this.room(this.o + n); this.out.set(d.subarray(p, p + n), this.o); this.o += n; p += n; continue; } if (c < 128) throw new Error('This file is damaged and could not be opened.');
        const n = ((c & 31) << 16 | d[p] << 8 | d[p + 1]) + 1, z = (d[p + 2] << 8 | d[p + 3]) + 1, how = c >> 5 & 3; p += 4; if (how === 3) this.from = this.o; if (how > 1) this.props(d[p++]); if (how) this.reset(); this.room(this.o + n); this.run(d, p, this.o + n, p + z); p += z;
      }
    }
  },
  lzma(d, prop, size) { const z = new this.LZMA(size); if (size > this.MOST) throw Object.assign(new Error('What is inside is too large to open on a phone.'), { big: true }); z.props(prop[0]); z.reset(); z.run(d, 0, size); return z.out; },
  lzma2(d, size) { const z = new this.LZMA(size || d.length * 4); z.two(d); return z.out.subarray(0, z.o); },
  lzmaZip(d, size) { const n = d[2] | d[3] << 8; return this.lzma(d.subarray(4 + n), d.subarray(4, 4 + n), size); },
  delta(b, n) { for (let i = n; i < b.length; i++) b[i] = b[i] + b[i - n] & 255; return b; },
  /** Programs for a PC are packed with their jumps turned into fixed places. This turns them back. */
  x86(b) {
    const ok = [1, 1, 1, 0, 1, 0, 0, 0], num = [0, 1, 2, 2, 3, 3, 3, 3], test = v => v === 0 || v === 255; let mask = 0, prev = -1, i = 0; const n = b.length - 4;
    for (; i < n; i++) { if ((b[i] & 0xFE) !== 0xE8) continue; const gap = i - prev; prev = i; if (gap > 3) mask = 0; else { mask = mask << gap - 1 & 7; if (mask) { const t = b[i + 4 - num[mask]]; if (!ok[mask] || test(t)) { mask = mask << 1 | 1; continue; } } } if (!test(b[i + 4])) { mask = mask << 1 | 1; continue; }
      let s = (b[i + 4] << 24 | b[i + 3] << 16 | b[i + 2] << 8 | b[i + 1]) >>> 0, v; for (;;) { v = s - (i + 5) >>> 0; if (!mask) break; const k = num[mask] * 8; if (!test(v >>> 24 - k & 255)) break; s = (v ^ (1 << 32 - k) - 1) >>> 0; } b[i + 1] = v; b[i + 2] = v >>> 8; b[i + 3] = v >>> 16; b[i + 4] = v >>> 24 & 1 ? 255 : 0; i += 4; prev = i; mask = 0; prev = i; }
    return b;
  },
  xz(u8) {
    const parts = []; let total = 0, p = 0; const num = () => { let v = 0, k = 1; for (;;) { const b = u8[p++]; v += (b & 127) * k; if (!(b & 128)) return v; k *= 128; } };
    while (p + 12 < u8.length) {
      if (u8[p] !== 0xFD || u8[p + 1] !== 0x37) { if (!u8[p]) { p++; continue; } break; } const check = [0, 4, 4, 4, 8, 8, 8, 16, 16, 16, 32, 32, 32, 64, 64, 64][u8[p + 7] & 15]; p += 12;
      while (u8[p]) { const h = p, z = (u8[p++] + 1) * 4, f = u8[p++]; if (f & 64) num(); const size = f & 128 ? num() : 0, F = []; for (let i = 0; i <= (f & 3); i++) { const id = num(), n = num(); F.push([id, u8.subarray(p, p + n)]); p += n; } if (F.at(-1)?.[0] !== 0x21) throw new Error('This XZ file is packed in a way that cannot be opened here.'); p = h + z; const s = p, L = new this.LZMA(size || Math.min(this.MOST, (u8.length - p) * 4)); p = L.two(u8, p); let b = L.out.subarray(0, L.o); while ((p - s) % 4) p++; for (const [id, a] of F.slice(0, -1).reverse()) { if (id === 3) b = this.delta(b, a[0] + 1); else if (id === 4) b = this.x86(b); else throw new Error('This XZ file is packed in a way that cannot be opened here.'); } if (check === 4 && crc32(b) !== new DataView(u8.buffer, u8.byteOffset + p, 4).getUint32(0, true)) throw new Error('This file is damaged and could not be opened.'); p += check; parts.push(b); total += b.length; if (total > this.MOST) throw Object.assign(new Error('What is inside is too large to open on a phone.'), { big: true }); }
      const s = p; p++; const n = num(); for (let i = 0; i < n; i++) { num(); num(); } while ((p - s) % 4) p++; p += 4 + 12;
    }
    if (!parts.length) return new Uint8Array(0); return this.glue(parts, total);
  },

  /* ================= 7z ================= */
  async seven(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), big = o => dv.getUint32(o, true) + dv.getUint32(o + 4, true) * 4294967296, broken = () => new Error('This 7z file is damaged, or a part of it is missing.'), at = 32 + big(12), size = big(20); if (!size) return { kind: '7z', files: [] }; if (at + size > u8.length) throw broken(); let H = u8.subarray(at, at + size); if (crc32(H) !== dv.getUint32(28, true)) throw broken();
    let p = 0; const byte = () => H[p++], num = () => { const f = byte(); let m = 128, v = 0; for (let i = 0; i < 8; i++) { if (!(f & m)) return v + (f & m - 1) * 2 ** (8 * i); v += byte() * 2 ** (8 * i); m >>= 1; } return v; }, u4 = () => { const v = H[p] + H[p + 1] * 256 + H[p + 2] * 65536 + H[p + 3] * 16777216; p += 4; return v; }, flags = n => { const o = []; let b = 0; for (let i = 0; i < n; i++) { if (!(i & 7)) b = byte(); o.push(Boolean(b & 128 >> (i & 7))); } return o; }, all = n => byte() ? Array(n).fill(true) : flags(n), sums = n => all(n).map(x => x ? u4() : null);
    const streams = () => {
      let pos = 0, packs = [], folders = []; for (;;) {
        const id = byte(); if (!id) break;
        if (id === 6) { pos = num(); const n = num(); for (let t; (t = byte());) { if (t === 9) packs = Array.from({ length: n }, num); else if (t === 10) sums(n); else throw broken(); } }
        else if (id === 7) { if (byte() !== 11) throw broken(); const n = num(); if (byte()) throw broken(); for (let i = 0; i < n; i++) { const C = []; let ins = 0, outs = 0; const k = num(); if (k > 8) throw broken(); for (let j = 0; j < k; j++) { const f = byte(), id = [...H.subarray(p, p + (f & 15))].map(b => b.toString(16).padStart(2, '0')).join(''); p += f & 15; const a = f & 16 ? num() : 1, b = f & 16 ? num() : 1; let prop = null; if (f & 32) { const n = num(); prop = H.slice(p, p + n); p += n; } C.push({ id, a, b, prop }); ins += a; outs += b; } const pairs = Array.from({ length: outs - 1 }, () => [num(), num()]), free = ins - pairs.length, pack = []; if (free === 1) { for (let j = 0; j < ins; j++) if (!pairs.some(q => q[0] === j)) pack.push(j); } else for (let j = 0; j < free; j++) pack.push(num()); folders.push({ C, pairs, pack, outs }); } if (byte() !== 12) throw broken(); for (const f of folders) f.sizes = Array.from({ length: f.outs }, num); for (let t; (t = byte());) { if (t === 10) sums(n).forEach((c, i) => { folders[i].crc = c; }); else throw broken(); } }
        else if (id === 8) { let t = byte(); for (const f of folders) f.n = 1; if (t === 13) { for (const f of folders) f.n = num(); t = byte(); } for (const f of folders) { f.subs = []; if (!f.n) continue; const whole = f.sizes[this._end(f)]; let s = 0; if (t === 9) for (let i = 1; i < f.n; i++) { const z = num(); f.subs.push({ size: z }); s += z; } f.subs.push({ size: whole - s }); } if (t === 9) t = byte(); if (t === 10) { const need = folders.flatMap(f => f.n === 1 && f.crc !== undefined && f.crc !== null ? [] : f.subs), c = sums(need.length); need.forEach((s, i) => { s.crc = c[i]; }); t = byte(); } while (t) { p += num(); t = byte(); } for (const f of folders) if (f.n === 1 && f.crc != null) f.subs[0].crc = f.crc; }
        else throw broken();
      }
      let q = 32 + pos, i = 0; for (const f of folders) { f.at = f.pack.map(() => { const s = q; q += packs[i]; return [s, packs[i++]]; }); f.subs ||= [{ size: f.sizes[this._end(f)], crc: f.crc }]; } return folders;
    };
    let id = byte(); for (let k = 0; id === 0x17 && k < 4; k++) { const [f] = streams(); H = await this.folder(u8, f); p = 0; id = byte(); } if (id !== 1) throw broken(); let folders = [], files = [];
    for (let t; (t = byte());) {
      if (t === 2) { while (byte()) { const n = num(); p += n; } } else if (t === 4) folders = streams();
      else if (t === 5) { const n = num(); if (n > 200000) throw broken(); files = Array.from({ length: n }, () => ({})); let empty = [], plain = []; for (let k; (k = byte());) { const z = num(), end = p + z; if (k === 14) empty = flags(n); else if (k === 15) plain = flags(empty.filter(Boolean).length); else if (k === 17) { if (byte()) throw broken(); for (const f of files) { let s = ''; for (;;) { const c = H[p] | H[p + 1] << 8; p += 2; if (!c || p > end) break; s += String.fromCharCode(c); } f.name = s; } } else if (k === 20) { const has = all(n); byte(); files.forEach((f, i) => { if (has[i]) { const lo = u4(), hi = u4(); f.date = new Date((hi * 4294967296 + lo) / 10000 - 11644473600000); } }); } p = end; } let e = 0; files.forEach((f, i) => { if (empty[i]) { f.empty = true; f.dir = !plain[e++]; } }); }
      else throw broken();
    }
    const subs = folders.flatMap(f => { let o = 0; return f.subs.map(s => { const x = { ...s, f, o }; o += s.size; return x; }); }); let i = 0; const locked = folders.some(f => f.C.some(c => c.id === '06f10701')); if (locked) throw new Error('This 7z file has a password. 7z files with a password cannot be opened here. Ask for a ZIP file with a password, which can.');
    return { kind: '7z', files: files.map(f => { const name = Zip.clean(f.name || 'file') + (f.dir ? '/' : ''); if (f.empty) return { name, size: 0, packed: 0, date: f.date, dir: f.dir, get: async () => new Uint8Array(0) }; const s = subs[i++]; if (!s) throw broken(); return { name, size: s.size, packed: null, date: f.date, dir: false, get: async () => { if (this.warm?.f !== s.f) { this.warm = null; this.warm = { f: s.f, b: await this.folder(u8, s.f) }; } const b = this.warm.b.slice(s.o, s.o + s.size); if (b.length !== s.size || (s.crc != null && crc32(b) !== s.crc)) throw new Error(`${this.leaf(name)} is damaged.`); return b; } }; }) };
  },
  _end(f) { for (let i = 0; i < f.outs; i++) if (!f.pairs.some(q => q[1] === i)) return i; return 0; },
  /** One packed run of a 7z file, through each of its steps. */
  async folder(u8, f) {
    if (f.C.some(c => c.a !== 1 || c.b !== 1)) throw new Error('This 7z file is packed in a way that cannot be opened here.'); let i = f.pack[0], b = u8.subarray(f.at[0][0], f.at[0][0] + f.at[0][1]);
    for (;;) { const c = f.C[i], n = f.sizes[i]; if (n > this.MOST) throw Object.assign(new Error('What is inside is too large to open on a phone.'), { big: true }); if (c.id === '030101') b = this.lzma(b, c.prop, n); else if (c.id === '21') b = this.lzma2(b, n); else if (c.id === '00') b = b.slice(0, n); else if (c.id === '040108') b = await this.inflate(b, 'deflate-raw', false); else if (c.id === '040202') b = this.bz2(b); else if (c.id === '03') b = this.delta(b, c.prop[0] + 1); else if (c.id === '03030103' || c.id === '04') b = this.x86(b); else throw new Error(c.id === '06f10701' ? 'This 7z file has a password. 7z files with a password cannot be opened here. Ask for a ZIP file with a password, which can.' : 'This 7z file is packed in a way that cannot be opened here.'); const next = f.pairs.find(q => q[1] === i); if (!next) return b; i = next[0]; }
  }
};

/* ---------- the password on a ZIP file ---------- */
/* New ones are locked with AES-256, the way 7-Zip and WinZip do it. The old kind,
   which many programs still make, is only read: it can be broken in minutes. */
const ZipLock = {
  T: (() => { const S = new Uint8Array(256), T = [0, 1, 2, 3].map(() => new Uint32Array(256)); let p = 1, q = 1; do { p ^= p << 1 ^ (p & 128 ? 0x11B : 0); p &= 255; q ^= q << 1; q ^= q << 2; q ^= q << 4; q &= 255; if (q & 128) q ^= 9; S[p] = q ^ (q << 1 | q >> 7) ^ (q << 2 | q >> 6) ^ (q << 3 | q >> 5) ^ (q << 4 | q >> 4) ^ 99; } while (p !== 1); S[0] = 99; for (let i = 0; i < 256; i++) { const s = S[i], d = s << 1 ^ (s & 128 ? 0x11B : 0), t = (d << 24 | s << 16 | s << 8 | s ^ d) >>> 0; for (let k = 0; k < 4; k++) T[k][i] = (t >>> 8 * k | t << 32 - 8 * k) >>> 0; if (true) T[0][i] = t; } return { S, T }; })(),
  spread(key) { const { S } = this.T, n = key.length / 4, R = n + 6, W = new Uint32Array(4 * (R + 1)), dv = new DataView(key.buffer, key.byteOffset), sub = t => (S[t >>> 24] << 24 | S[t >>> 16 & 255] << 16 | S[t >>> 8 & 255] << 8 | S[t & 255]) >>> 0; for (let i = 0; i < n; i++) W[i] = dv.getUint32(i * 4); let c = 1; for (let i = n; i < W.length; i++) { let t = W[i - 1]; if (i % n === 0) { t = (sub((t << 8 | t >>> 24) >>> 0) ^ c << 24) >>> 0; c = c << 1 ^ (c & 128 ? 0x11B : 0); } else if (n > 6 && i % n === 4) t = sub(t); W[i] = (W[i - n] ^ t) >>> 0; } return { W, R }; },
  /** The stream of a counter that goes up from its first byte, which the browser's own does not do. */
  stream(d, key) {
    const { W, R } = this.spread(key), { S, T: [A, B, C, D] } = this.T, out = new Uint8Array(d.length); let n = 1;
    for (let p = 0; p < d.length; p += 16, n++) { const c = n >>> 0, hi = Math.floor(n / 4294967296); let a = (((c & 255) << 24 | (c >>> 8 & 255) << 16 | (c >>> 16 & 255) << 8 | c >>> 24) ^ W[0]) >>> 0, b = (((hi & 255) << 24) ^ W[1]) >>> 0, e = W[2], f = W[3], k = 4; for (let r = 1; r < R; r++, k += 4) { const w = A[a >>> 24] ^ B[b >>> 16 & 255] ^ C[e >>> 8 & 255] ^ D[f & 255] ^ W[k], x = A[b >>> 24] ^ B[e >>> 16 & 255] ^ C[f >>> 8 & 255] ^ D[a & 255] ^ W[k + 1], y = A[e >>> 24] ^ B[f >>> 16 & 255] ^ C[a >>> 8 & 255] ^ D[b & 255] ^ W[k + 2], z = A[f >>> 24] ^ B[a >>> 16 & 255] ^ C[b >>> 8 & 255] ^ D[e & 255] ^ W[k + 3]; a = w; b = x; e = y; f = z; }
      const L = (w, x, y, z, i) => (S[w >>> 24] << 24 | S[x >>> 16 & 255] << 16 | S[y >>> 8 & 255] << 8 | S[z & 255]) ^ W[k + i], K = [L(a, b, e, f, 0), L(b, e, f, a, 1), L(e, f, a, b, 2), L(f, a, b, e, 3)]; for (let i = 0, m = Math.min(16, d.length - p); i < m; i++) out[p + i] = d[p + i] ^ K[i >> 2] >>> 24 - (i & 3) * 8; }
    return out;
  },
  async keys(word, salt, n) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(word), 'PBKDF2', false, ['deriveBits']), b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-1', salt, iterations: 1000 }, k, (n * 2 + 2) * 8)); return { key: b.slice(0, n), mac: b.slice(n, n * 2), seen: b.slice(n * 2) }; },
  async seal(d, mac) { const k = await crypto.subtle.importKey('raw', mac, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']); return new Uint8Array(await crypto.subtle.sign('HMAC', k, d)).subarray(0, 10); },
  async on(d, word) { const salt = crypto.getRandomValues(new Uint8Array(16)), k = await this.keys(word, salt, 32), body = this.stream(d, k.key), out = new Uint8Array(28 + body.length); out.set(salt); out.set(k.seen, 16); out.set(body, 18); out.set(await this.seal(body, k.mac), 18 + body.length); return out; },
  /** @returns the bytes, or null when the password is wrong. Throws when it is right but the file is damaged. */
  async off(b, word, { s }) { const n = [0, 16, 24, 32][s], z = n / 2; if (!n || b.length < z + 12) return null; const k = await this.keys(word, b.slice(0, z), n); if (b[z] !== k.seen[0] || b[z + 1] !== k.seen[1]) return null; const body = b.subarray(z + 2, b.length - 10), mark = await this.seal(body, k.mac); if (mark.some((x, i) => x !== b[b.length - 10 + i])) return null; return this.stream(body, k.key); },
  old(b, word, check) {
    let x = 0x12345678, y = 0x23456789, z = 0x34567890; const T = CRC_TABLE, turn = c => { x = (T[(x ^ c) & 255] ^ x >>> 8) >>> 0; y = (Math.imul(y + (x & 255) >>> 0, 134775813) + 1) >>> 0; z = (T[(z ^ y >>> 24) & 255] ^ z >>> 8) >>> 0; }; for (const c of new TextEncoder().encode(word)) turn(c); const out = new Uint8Array(Math.max(0, b.length - 12)); let last = 0;
    for (let i = 0; i < b.length; i++) { const t = (z | 2) & 0xFFFF, c = b[i] ^ (Math.imul(t, t ^ 1) >>> 8 & 255); turn(c); if (i < 12) last = c; else out[i - 12] = c; if (i === 11 && last !== (check & 255)) return null; } return out;
  }
};
