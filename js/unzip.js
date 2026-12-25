/* Fylunor — reading zip archives.
 *
 * `zip.js` writes them; this reads them. Both are small and deliberate rather
 * than a library, because the only archives Fylunor opens are ones it can
 * describe: ODF documents, which are a zip with an XML file inside.
 *
 * Inflation uses the browser's own DecompressionStream('deflate-raw'). No
 * vendored codec, nothing to keep patched, and it is present everywhere this
 * app runs — Android WebView included. Where it is missing, a stored (method 0)
 * entry still reads, which covers the mimetype file every ODF archive begins
 * with, so the format can still be identified and reported honestly.
 *
 * THE CENTRAL DIRECTORY IS THE TRUTH, not the local headers. A local header may
 * carry zeroes for the sizes with the real values in a trailing data descriptor
 * — common in archives written by streaming writers, which is most of them.
 * Walking local headers works until it silently does not; the directory at the
 * end always knows.
 */

const Unzip = {
  /** Can this device inflate? Stored entries read either way. */
  get canInflate() { return typeof DecompressionStream === 'function'; },

  /**
   * Every entry, as { name, bytes }.
   *
   * @param source Blob or ArrayBuffer
   * @param only   optional list of names to extract — everything else is
   *               skipped without being decompressed, which matters because an
   *               ODF file may carry megabytes of images this app never reads.
   */
  async read(source, only = null) {
    const buf = source instanceof Blob ? await source.arrayBuffer() : source;
    const u8 = new Uint8Array(buf);
    const dv = new DataView(buf);

    const eocd = this._findEocd(u8, dv);
    if (!eocd) return this._mend(u8, dv, only);

    const wanted = only ? new Set(only) : null;
    const dec = new TextDecoder();
    const out = [];
    let p = eocd.cdOffset;

    for (let i = 0; i < eocd.count; i++) {
      if (p + 46 > u8.length || dv.getUint32(p, true) !== 0x02014b50) break;
      if (dv.getUint16(p + 8, true) & 1) throw new Error('This ZIP file has a password. Open it on a computer first, then bring in what is inside.');
      const method = dv.getUint16(p + 10, true);
      const csize  = dv.getUint32(p + 20, true);
      const nlen   = dv.getUint16(p + 28, true);
      const elen   = dv.getUint16(p + 30, true);
      const clen   = dv.getUint16(p + 32, true);
      const local  = dv.getUint32(p + 42, true);
      const name   = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
      p += 46 + nlen + elen + clen;

      if (wanted && !wanted.has(name)) continue;
      if (name.endsWith('/')) continue;                 // a directory entry

      // The local header's own name/extra lengths say where the data starts;
      // they are allowed to differ from the directory's.
      if (local + 30 > u8.length || dv.getUint32(local, true) !== 0x04034b50) continue;
      const lnlen = dv.getUint16(local + 26, true);
      const lelen = dv.getUint16(local + 28, true);
      const start = local + 30 + lnlen + lelen;
      const raw = u8.subarray(start, start + csize);

      if (method === 0) { out.push({ name, bytes: raw }); continue; }
      if (method !== 8) continue;                        // only stored + deflate
      if (!this.canInflate) continue;
      try { out.push({ name, bytes: await this._inflate(raw) }); }
      catch { /* one damaged entry must not lose the rest */ }
    }
    return out;
  },

  /** One entry's text, or null. */
  async text(source, name) {
    const [entry] = await this.read(source, [name]);
    return entry ? new TextDecoder().decode(entry.bytes) : null;
  },

  /* A file cut short on its way has lost the list at its end. Each part still
     says its own name, so whatever came whole is read from the front. */
  mended: false,
  *_heads(u8, dv) {
    const dec = new TextDecoder(), next = o => { for (let i = o; i + 4 <= u8.length; i++) if (u8[i] === 0x50 && u8[i + 1] === 0x4B && (u8[i + 2] === 3 && u8[i + 3] === 4 || u8[i + 2] === 7 && u8[i + 3] === 8 || u8[i + 2] === 1 && u8[i + 3] === 2)) return i; return -1; };
    for (let p = 0; p + 30 <= u8.length && dv.getUint32(p, true) === 0x04034b50;) {
      const flag = dv.getUint16(p + 6, true), method = dv.getUint16(p + 8, true), n = dv.getUint16(p + 26, true), start = p + 30 + n + dv.getUint16(p + 28, true); let end = start + dv.getUint32(p + 18, true);
      if (flag & 8) { end = next(start); if (end < 0) return; }
      if (end > u8.length) return;
      yield { name: dec.decode(u8.subarray(p + 30, p + 30 + n)), method, flag, raw: u8.subarray(start, end), size: dv.getUint32(p + 22, true) };
      p = end; if (flag & 8 && dv.getUint32(p, true) === 0x08074b50) p = next(p + 4); if (p < 0) return;
    }
  },
  async _mend(u8, dv, only) {
    const out = [], want = only ? new Set(only) : null;
    for (const h of this._heads(u8, dv)) { if (h.name.endsWith('/') || h.flag & 1 || (want && !want.has(h.name))) continue; if (h.method === 0) out.push({ name: h.name, bytes: h.raw }); else if (h.method === 8 && this.canInflate) try { out.push({ name: h.name, bytes: await this._inflate(h.raw) }); } catch { /* cut in the middle */ } }
    if (!out.length) throw new Error('That file is not a readable archive.'); this.mended = true; return out;
  },

  async _inflate(bytes) {
    const stream = new Blob([bytes]).stream()
      .pipeThrough(new DecompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  },

  /* The end-of-central-directory record, searched backwards. It is 22 bytes
     unless a comment follows, and a comment can be 64 KB, so that is how far
     back it is worth looking. */
  _findEocd(u8, dv) {
    const min = Math.max(0, u8.length - 22 - 0xFFFF);
    for (let i = u8.length - 22; i >= min; i--) {
      if (dv.getUint32(i, true) !== 0x06054b50) continue;
      return { count: dv.getUint16(i + 10, true), cdOffset: dv.getUint32(i + 16, true) };
    }
    return null;
  }
};
