/* Fylunor — a minimal ZIP writer.
 *
 * Written rather than vendored because the requirement is small and the
 * libraries are not: everything here needs to produce one archive of files that
 * are already compressed (PDFs, JPEGs, PNGs), where deflating again buys
 * essentially nothing and costs seconds of main-thread time.
 *
 * So this stores rather than compresses — method 0. A "zip" of stored entries
 * is a completely ordinary zip; every tool opens it, including Windows Explorer
 * and macOS Archive Utility. What it is not is smaller than its contents, and
 * the UI says that rather than implying a saving that will not appear.
 *
 * LIMITS, STATED
 *   - No ZIP64. Archives above 4 GB, or with more than 65,535 entries, are
 *     refused rather than written wrong. Both are far past anything this app
 *     produces, and a truncated archive that looks fine is worse than an error.
 *   - Names are written as UTF-8 with the language-encoding flag set, so
 *     non-ASCII filenames survive.
 *   - An entry may come ready packed from another ZIP file ({ name, raw }), and is
 *     then copied as it is. A `lock` word locks each file with AES-256 (js/unpack.js).
 *   - Stored, unless the caller names files worth squeezing. A PowerPoint file
 *     is mostly XML, and left as it is would come back many times larger than it
 *     went in, so `squeeze` presses those with the browser's own compressor.
 */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}

/** MS-DOS date and time, which is what the format stores. Two-second resolution. */
function dosStamp(date) {
  const d = date || new Date();
  const year = Math.max(1980, d.getFullYear());
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()
  };
}

const Zip = {
  MAX_ENTRIES: 0xFFFF,
  MAX_BYTES: 0xFFFFFFFF,

  /**
   * @param entries [{ name, blob }] — name may contain '/' for folders
   * @returns Blob  a stored (uncompressed) zip
   */
  async write(entries, { onProgress, squeeze, lock = '' } = {}) {
    if (!entries.length) throw new Error('There is nothing to put in the archive');
    if (entries.length > this.MAX_ENTRIES) {
      throw new Error(`An archive here holds at most ${this.MAX_ENTRIES} files`);
    }

    const enc = new TextEncoder();
    const locals = [];      // the file records, in order
    const central = [];     // the directory entries that point at them
    let offset = 0;
    const seen = new Set();

    for (const [i, entry] of entries.entries()) {
      onProgress?.({ stage: 'Packing', index: i, total: entries.length, name: entry.name });

      /* Two files with one name makes an archive that different tools unpack
         differently. Suffix rather than overwrite. */
      let name = this.clean(entry.name) + (entry.dir ? '/' : '');
      if (seen.has(name.toLowerCase())) {
        const dot = name.lastIndexOf('.');
        const base = dot > 0 ? name.slice(0, dot) : name;
        const ext = dot > 0 ? name.slice(dot) : '';
        let n = 2;
        while (seen.has(`${base} (${n})${ext}`.toLowerCase())) n++;
        name = `${base} (${n})${ext}`;
      }
      seen.add(name.toLowerCase());

      const nameBytes = enc.encode(name);
      const from = entry.raw, data = from ? from.body : entry.dir ? new Uint8Array(0) : new Uint8Array(await entry.blob.arrayBuffer());
      let crc = from ? from.crc : crc32(data);
      const { time, date } = dosStamp(entry.date);
      let body = data;
      if (!from && squeeze?.test(name) && data.length > 200 && typeof CompressionStream === 'function') {
        const small = new Uint8Array(await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
        if (small.length < data.length) body = small;
      }
      let method = from ? from.method : body === data ? 0 : 8, flag = 0x0800 | (from ? from.flag & ~0x0808 : 0), extra = from?.extra || new Uint8Array(0);
      const size = from ? from.size : data.length;
      if (lock && !entry.dir && !(flag & 1)) {
        extra = new Uint8Array([1, 0x99, 7, 0, 2, 0, 65, 69, 3, method, method >> 8]);
        body = await ZipLock.on(body, lock); method = 99; flag |= 1; crc = 0;
      }

      const local = new Uint8Array(30 + nameBytes.length + extra.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034B50, true);   // local file header
      lv.setUint16(4, method === 99 ? 51 : 20, true);  // version needed
      lv.setUint16(6, flag, true);       // flag: names are UTF-8
      lv.setUint16(8, method, true);       // 0 stored, 8 deflated
      lv.setUint16(10, time, true);
      lv.setUint16(12, date, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, body.length, true); // compressed size
      lv.setUint32(22, size, true);        // uncompressed size
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, extra.length, true);
      local.set(nameBytes, 30); local.set(extra, 30 + nameBytes.length);

      const dir = new Uint8Array(46 + nameBytes.length + extra.length);
      const dv = new DataView(dir.buffer);
      dv.setUint32(0, 0x02014B50, true);   // central directory header
      dv.setUint16(4, 20, true);           // version made by
      dv.setUint16(6, method === 99 ? 51 : 20, true);  // version needed
      dv.setUint16(8, flag, true);
      dv.setUint16(10, method, true);
      dv.setUint16(12, time, true);
      dv.setUint16(14, date, true);
      dv.setUint32(16, crc, true);
      dv.setUint32(20, body.length, true);
      dv.setUint32(24, size, true);
      dv.setUint16(28, nameBytes.length, true);
      dv.setUint16(30, extra.length, true);
      if (entry.dir) dv.setUint32(38, 16, true);
      dv.setUint32(42, offset, true);      // where the local header sits
      dir.set(nameBytes, 46); dir.set(extra, 46 + nameBytes.length);

      locals.push(local, body);
      central.push(dir);
      offset += local.length + body.length;
      if (offset > this.MAX_BYTES) {
        throw new Error('That archive would be over 4 GB, which this format cannot hold here');
      }
    }

    const centralSize = central.reduce((n, d) => n + d.length, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054B50, true);     // end of central directory
    ev.setUint16(8, entries.length, true); // entries on this disk
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);        // where the directory starts

    onProgress?.({ stage: 'Finishing', index: entries.length, total: entries.length });
    return new Blob([...locals, ...central, end], { type: 'application/zip' });
  },

  /** A name a zip can hold: forward slashes, no drive letters, no climbing out. */
  clean(name) {
    return String(name)
      .replace(/\\/g, '/')
      .replace(/^[a-zA-Z]:/, '')
      .split('/')
      .filter(part => part && part !== '.' && part !== '..')
      .join('/')
      .replace(/[\x00-\x1f]/g, '') || 'file';
  }
};
