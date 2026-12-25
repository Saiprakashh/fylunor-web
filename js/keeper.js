/* Fylunor — the second copy of everything, on a phone.
 *
 * WHY. The app keeps files in IndexedDB, which a WebView calls "best effort": if
 * the phone runs very short of space it may clear all of it at once. A browser
 * can be asked not to (`navigator.storage.persist`); a WebView always says no.
 * The app's own private folder is different. Android never clears that, and it
 * goes only when the app is removed. So each record is written there as well,
 * and if IndexedDB ever turns up empty, it is filled again from the copy.
 *
 * WHERE. `safe/<store>/<key>.json` in the app's private folder. A blob is a
 * `.bin` beside a `.json` that says its type and size. Vault files are copied
 * as they are stored, which is encrypted.
 *
 * HOW. Every write goes through `Storage.tx`, which reports here what it
 * touched. What is still to copy is written down in localStorage before the
 * write is reported as done, so closing the app halfway loses nothing: it
 * carries on at the next start.
 *
 * ERASED MEANS ERASED. A file removed for good is removed from the copy too.
 *
 * Nothing here runs in a browser.
 */
const Keeper = {
  ROOT: 'safe',
  LIST: 'fylunor.keep',             // what is still to be copied
  BUSY: 'fylunor.keep.restoring',   // a restore that has not finished
  /* Blobs first, so a file's record never exists here without its contents.
     Not `watched`: it holds folder handles, which only a computer has. */
  STORES: ['blobs', 'meta', 'folders', 'templates', 'vault', 'versions', 'workflows', 'signatures',
    'activity', 'brands', 'checklists', 'projects', 'rules', 'signings', 'expiry'],

  fresh: false,        // IndexedDB was just made from nothing
  halted: false,       // the copy could not be read, so it must not be written over
  failed: '',          // why the last copy did not work
  quiet: false,        // writing what came from the copy
  todo: new Map(),     // "store|key" → how many times it was touched
  timer: 0, running: null,

  get on() { return Boolean(NativeFiles.fs); },
  get fs() { return NativeFiles.fs; },
  get waiting() { return this.todo.size; },

  /* ---------- hearing about writes ---------- */

  /** A store that notes which keys are changed through it. */
  watch(store, name, touched) {
    if (!this.on || this.quiet || !this.STORES.includes(name)) return store;
    const key = v => v?.[store.keyPath];
    return {
      get: k => store.get(k), getAll: (...a) => store.getAll(...a), getAllKeys: (...a) => store.getAllKeys(...a),
      count: (...a) => store.count(...a), getKey: k => store.getKey(k), openCursor: (...a) => store.openCursor(...a),
      put: (v, k) => { touched.push(`${name}|${k ?? key(v)}`); return k === undefined ? store.put(v) : store.put(v, k); },
      add: (v, k) => { touched.push(`${name}|${k ?? key(v)}`); return k === undefined ? store.add(v) : store.add(v, k); },
      delete: k => { touched.push(`${name}|${k}`); return store.delete(k); },
      clear: () => { touched.push(`${name}|*`); return store.clear(); }
    };
  },

  touch(touched) {
    if (!touched.length) return;
    touched.forEach(t => this.todo.set(t, (this.todo.get(t) || 0) + 1));
    this.write();
    this.soon();
  },

  write() {
    try { localStorage.setItem(this.LIST, JSON.stringify([...this.todo.keys()])); } catch { /* copied again at the next start */ }
  },

  soon(ms = 2500) {
    if (this.halted) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.run(), ms);
  },

  /* ---------- copying ---------- */

  file(name, key) { return `${this.ROOT}/${name}/${String(key).replace(/[^\w-]/g, c => '=' + c.charCodeAt(0).toString(16).padStart(4, '0'))}`; },

  run() {
    if (!this.on || this.halted) return Promise.resolve();
    return this.running ||= this.go().finally(() => { this.running = null; if (this.todo.size && !this.failed) this.soon(); });
  },

  async go() {
    clearTimeout(this.timer);
    for (const [item, count] of [...this.todo]) {
      const cut = item.indexOf('|'), name = item.slice(0, cut), key = item.slice(cut + 1);
      try {
        if (key === '*') await this.whole(name); else await this.one(name, key);
        this.failed = '';
      } catch (err) {
        console.warn('No safe copy yet of', item, err);
        this.failed = err?.message || 'unknown';
        return;                                     // stays on the list, tried again at the next write or start
      }
      if (this.todo.get(item) === count) this.todo.delete(item);   // unless it changed meanwhile
      this.write();
    }
  },

  /** A store from the beginning: empty its folder, then list every key it has. */
  async whole(name) {
    const db = await Storage.open();
    if (!db.objectStoreNames.contains(name)) return;
    await this.fs.rmdir({ path: `${this.ROOT}/${name}`, directory: 'DATA', recursive: true }).catch(() => {});
    for (const k of await Storage.tx([name], 'readonly', s => s.getAllKeys())) if (!this.todo.has(`${name}|${k}`)) this.todo.set(`${name}|${k}`, 1);
  },

  async one(name, key) {
    const path = this.file(name, key), value = await Storage.tx([name], 'readonly', s => s.get(key));
    if (value === undefined) {
      for (const end of ['.json', '.bin']) {
        const there = await this.fs.stat({ path: path + end, directory: 'DATA' }).then(() => true, () => false);
        if (there) await this.fs.deleteFile({ path: path + end, directory: 'DATA' });
      }
      return;
    }
    const big = name === 'blobs' && value instanceof Blob;
    if (big) await NativeFiles.write(value, path + '.bin', 'DATA');
    const data = JSON.stringify(big ? { k: key, bin: value.type || '', size: value.size } : { k: key, v: await this.pack(value) });
    await this.fs.writeFile({ path: path + '.json', data, directory: 'DATA', encoding: 'utf8', recursive: true });
  },

  /* Records hold a few things JSON cannot: a picture, the Vault's salt, a date. */
  async pack(v) {
    if (v instanceof Blob) return { $: 'blob', t: v.type, d: this.b64(new Uint8Array(await v.arrayBuffer())) };
    if (v instanceof ArrayBuffer) return { $: 'buf', d: this.b64(new Uint8Array(v)) };
    if (ArrayBuffer.isView(v)) return { $: 'u8', d: this.b64(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)) };
    if (v instanceof Date) return { $: 'date', d: +v };
    if (Array.isArray(v)) return Promise.all(v.map(x => this.pack(x)));
    if (v && typeof v === 'object') return Object.fromEntries(await Promise.all(Object.entries(v).map(async ([k, x]) => [k, await this.pack(x)])));
    return v;
  },

  unpack(v) {
    if (Array.isArray(v)) return v.map(x => this.unpack(x));
    if (!v || typeof v !== 'object') return v;
    if (v.$ === 'blob') return new Blob([this.bytes(v.d)], { type: v.t });
    if (v.$ === 'buf') return this.bytes(v.d).buffer;
    if (v.$ === 'u8') return this.bytes(v.d);
    if (v.$ === 'date') return new Date(v.d);
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, this.unpack(x)]));
  },

  b64(u) { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); },
  bytes(s) { return Uint8Array.from(atob(s), c => c.charCodeAt(0)); },

  /* ---------- starting, and putting things back ---------- */

  /** Before the workspace is read. Returns how many files were put back. */
  async start() {
    if (!this.on) return 0;
    let back = 0;
    try {
      const list = await this.fs.readdir({ path: this.ROOT, directory: 'DATA' }).then(r => r.files.map(f => f.name ?? f), () => []);
      if (list.length && (this.fresh || localStorage.getItem(this.BUSY))) back = await this.restore(list);
    } catch (err) {
      // Never copy an empty workspace over files that could not be read.
      this.halted = true;
      console.error('The safe copy could not be read', err);
      return 0;
    }
    let was = null;
    try { was = JSON.parse(localStorage.getItem(this.LIST)); } catch { /* start again */ }
    (was || this.STORES.map(s => `${s}|*`)).forEach(t => this.todo.set(t, (this.todo.get(t) || 0) + 1));
    this.write();
    if (this.todo.size) this.soon(6000);
    document.addEventListener('visibilitychange', () => { if (document.hidden && this.todo.size) this.run(); });
    return back;
  },

  async restore(list) {
    const tries = Number(localStorage.getItem(this.BUSY) || 0) + 1;
    localStorage.setItem(this.BUSY, tries);
    let files = 0, bad = 0;
    this.quiet = true;
    try {
      for (const name of this.STORES.filter(s => list.includes(s))) {
        const have = new Set((await Storage.tx([name], 'readonly', s => s.getAllKeys())).map(String));
        const { files: inside } = await this.fs.readdir({ path: `${this.ROOT}/${name}`, directory: 'DATA' });
        for (const f of inside.filter(f => f.name.endsWith('.json'))) {
          const path = `${this.ROOT}/${name}/${f.name}`;
          let rec;
          try { rec = JSON.parse((await this.fs.readFile({ path, directory: 'DATA', encoding: 'utf8' })).data); }
          catch (err) { console.warn('One record in the safe copy cannot be read', path, err); bad++; continue; }
          if (have.has(String(rec.k))) continue;
          const value = 'bin' in rec ? await this.blob(path.replace(/json$/, 'bin'), rec) : this.unpack(rec.v);
          await Storage.tx([name], 'readwrite', s => name === 'blobs' ? s.put(value, rec.k) : s.put(value));
          if (name === 'meta' && !value.deletedAt) files++;
        }
      }
    } finally { this.quiet = false; }
    /* What could not be read may be readable next time, so it is tried again at the
       next three starts, and until then nothing here may be written over. */
    if (bad && tries < 4) this.halted = true;
    else localStorage.removeItem(this.BUSY);
    return files;
  },

  async blob(path, rec) {
    const { uri } = await this.fs.getUri({ path, directory: 'DATA' });
    let b = await fetch(Capacitor.convertFileSrc(uri)).then(r => r.ok ? r.blob() : null).catch(() => null);
    if (b?.size !== rec.size) b = new Blob([this.bytes((await this.fs.readFile({ path, directory: 'DATA' })).data)]);
    if (b.size !== rec.size) console.warn('A file in the safe copy is not whole', path, b.size, rec.size);
    return new Blob([b], { type: rec.bin });
  },

  /** For the Storage screen. */
  async size() {
    let n = 0;
    for (const s of this.STORES) {
      const r = await this.fs.readdir({ path: `${this.ROOT}/${s}`, directory: 'DATA' }).catch(() => null);
      n += (r?.files || []).reduce((a, f) => a + (Number(f.size) || 0), 0);
    }
    return n;
  },

  /** One plain line about where things stand. */
  says() {
    if (this.halted || this.failed) return { ok: false, d: 'The copy could not be made. Free some space on the phone, then open Fylunor again' };
    if (this.waiting) return { ok: false, d: 'Being made now' };
    return { ok: true, d: 'A second copy is kept in the app, in case the phone clears files to free space' };
  }
};
