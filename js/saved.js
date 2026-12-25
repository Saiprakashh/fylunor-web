/* Fylunor — templates, quick text and file settings in the backup.
 *
 * A backup used to be the files' bytes and nothing else. Two things were lost
 * with a phone: what people save to use again (their own templates, quick text
 * and photo requirements), and what a file keeps beside its words (paper,
 * header, letterhead, a sheet's formulas, even which kind of file it is).
 * Both now go into one small file beside the backup, in the person's own Drive.
 *
 * Rules, in the order they matter:
 *   - Nothing here is ever erased because another device erased it. What this
 *     device deletes is taken out of the backup once, and that is all.
 *   - The newest version wins. If both sides changed, this device's is kept as
 *     a copy with a name that says so.
 *   - A file the settings keep off Drive has nothing written about it here.
 */
const Saved = {
  FILE: 'fylunor-saved.json',
  V: 1,
  KINDS: { doc: 'template', sheet: 'template', words: 'quick text', source: 'source', portal: 'photo requirement' },
  /* Words read out of a file by OCR are its contents, not its settings. */
  OMIT: ['ocrText', 'ocrPages', 'ocrConfidence', 'ocrLang'],

  get on() { return Backup.prefs.saved !== false; },

  /* ---------- the store ---------- */
  async all() { return ((await Storage.tx(['templates'], 'readonly', t => t.getAll())) || []).filter(t => this.KINDS[t.kind]); },
  put(rec) { return Storage.tx(['templates'], 'readwrite', t => t.put(rec)); },
  /** Said by Storage whenever one is deleted here, so that the backup lets go of it too. */
  forgot(id) { const gone = { ...(State.data.savedGone || {}), [id]: Date.now() }; for (const k of Object.keys(gone).slice(0, -300)) delete gone[k]; State.set({ savedGone: gone }); },

  /** One read from a file, or null when it is not one. */
  read(x) {
    if (!x || typeof x !== 'object' || !this.KINDS[x.kind] || typeof x.content !== 'string' || !(x.kind === 'source' ? DocCite.ID : /^[\w-]{1,80}$/).test(x.id || '')) return null;
    const at = v => Number.isFinite(v) && v > 0 ? Math.min(v, Date.now()) : Date.now(), text = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
    if (x.kind === 'portal') try { const o = JSON.parse(x.content); if (!o || typeof o !== 'object') return null; } catch { return null; }
    if (x.kind === 'source') { const s = DocCite.tidy(x.content); if (!s) return null; x = { ...x, content: JSON.stringify(s) }; }
    const rec = { id: x.id, name: text(x.name, 200) || 'Untitled', kind: x.kind, content: /^(doc|words)$/.test(x.kind) ? DocHtml.clean(x.content) : x.content, createdAt: at(x.createdAt), updatedAt: at(x.updatedAt) };
    if (!/^(words|source)$/.test(x.kind)) { rec.detail = text(x.detail, 400); rec.page = x.kind === 'doc' && x.page && typeof x.page === 'object' && !Array.isArray(x.page) ? x.page : null; }
    return rec;
  },
  same(a, b) { const k = x => JSON.stringify([x.kind, x.name, x.detail || '', x.content, x.page || null]); return k(a) === k(b); },
  /** "3 templates and 2 quick texts" */
  says(list) {
    const n = {}; for (const t of list) { const k = this.KINDS[t.kind]; n[k] = (n[k] || 0) + 1; }
    const p = Object.entries(n).map(([k, c]) => `${c} ${k}${c === 1 ? '' : 's'}`);
    return p.length > 1 ? `${p.slice(0, -1).join(', ')} and ${p[p.length - 1]}` : p[0] || '';
  },

  /** The settings of a file as one short word, to see whether they changed. */
  key(props) { let h = 5381; const p = { ...(props || {}) }; for (const k of this.OMIT) delete p[k]; for (const c of JSON.stringify(Object.entries(JSON.parse(JSON.stringify(p))).sort(([a], [b]) => a < b ? -1 : 1))) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(36); },

  /* ---------- what goes up ---------- */
  /** What each backed-up file keeps beside its contents, by its Drive id. */
  async fileNotes(all = false) {
    const out = {};
    for (const f of await Storage.list()) {
      if (!f.driveId || f.backup !== 'synced' || Backup.excluded(f)) continue;
      const props = { ...(f.props || {}) }; for (const k of this.OMIT) delete props[k];
      const note = { kind: f.kind, props, at: f.updatedAt || 0 };
      if (all) out[f.driveId] = { note, id: f.id, key: this.key(props), base: f.base?.note, bare: f.kind === kindFromName(f.name) && !Object.keys(props).length };
      else if (f.kind !== kindFromName(f.name) || Object.keys(props).length) out[f.driveId] = note;
    }
    return out;
  },
  /** Changes when there is something new to send. */
  async mark() {
    const items = this.on ? (await this.all()).map(t => `${t.id}:${t.updatedAt}`).sort() : ['off'], files = Object.entries(await this.fileNotes()).map(([k, v]) => k + JSON.stringify([v.kind, v.props])).sort();
    let h = 5381; for (const c of JSON.stringify([State.data.session?.email || '', items, Object.keys(State.data.savedGone || {}).sort(), files])) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
    return h.toString(36);
  },
  async waiting() { return await this.mark() !== State.data.savedMark && Boolean((await this.all()).length || Object.keys(await this.fileNotes()).length || Object.keys(State.data.savedGone || {}).length); },

  /* A letterhead's picture is on every file that has one. It is written once. */
  pack(o) { const pics = [], at = new Map(); const body = JSON.parse(JSON.stringify(o, (k, v) => { if (typeof v !== 'string' || v.length < 200 || !v.startsWith('data:')) return v; if (!at.has(v)) at.set(v, pics.push(v) - 1); return { $pic: at.get(v) }; })); return { ...body, pics }; },
  unpack(o) { const pics = Array.isArray(o.pics) ? o.pics : [], go = v => !v || typeof v !== 'object' ? v : Number.isInteger(v.$pic) ? String(pics[v.$pic] ?? '') : Array.isArray(v) ? v.map(go) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, go(x)])); const { pics: _, ...rest } = o; return go(rest); },

  /** What Drive holds now. Two devices can each have made the file, so all of them are read. */
  async remote() {
    const ids = await Drive.named(this.FILE), out = { ids, items: {}, files: {} };
    for (const id of ids) {
      let d; const text = await (await Drive.download(id)).text();
      try { d = this.unpack(JSON.parse(text)); } catch { continue; }                // damaged: nothing in it can be used
      if (d.v > this.V) throw new Error('This backup was made by a newer Fylunor. Update the app first, so nothing in it is lost.');
      for (const x of Object.values(d.items || {})) { const r = this.read(x); if (r && !(out.items[r.id]?.updatedAt >= r.updatedAt)) out.items[r.id] = r; }
      for (const [k, x] of Object.entries(d.files || {})) if (x && typeof x === 'object' && !(out.files[k]?.at >= x.at)) out.files[k] = x;
    }
    return out;
  },

  /** Sends what is new. Returns how many saved things are in the backup, or null when there was nothing to send. */
  async push() {
    if (!await this.waiting()) return null;
    const mark = await this.mark(), far = await this.remote(), mine = this.on ? await this.all() : [], gone = State.data.savedGone || {}, notes = await this.fileNotes(true);
    for (const [id, at] of Object.entries(gone)) if (at > (State.data.savedAt || 0) && far.items[id] && far.items[id].updatedAt <= at) delete far.items[id];
    // With the switch off, what is in the backup stays there; nothing new is added.
    for (const t of mine) if (!(far.items[t.id]?.updatedAt > t.updatedAt)) far.items[t.id] = t;
    /* A phone that has not seen the newest settings yet must not write its old
       ones over them: only what was changed here goes up. */
    const told = [];
    for (const [k, n] of Object.entries(notes)) {
      const f = far.files[k];
      if (!f && n.bare) continue;
      if (f && this.key(f.props) !== n.key && (n.base === n.key || f.at > n.note.at)) continue;
      if (!f || this.key(f.props) !== n.key || f.kind !== n.note.kind) far.files[k] = n.note;
      if (n.base !== n.key) told.push(n);
    }
    if (Object.keys(far.files).some(k => !notes[k])) { const there = new Set((await Drive.list()).map(f => f.id)); for (const k of Object.keys(far.files)) if (!there.has(k)) delete far.files[k]; }
    await Drive.putJson(this.FILE, this.pack({ v: this.V, at: Date.now(), items: far.items, files: far.files }), far.ids[0]);
    for (const n of told) { const r = await Storage.get(n.id); if (r?.base) await Storage.patch(n.id, { base: { ...r.base, note: n.key }, updatedAt: r.updatedAt }, { silent: true }); }
    State.set({ savedMark: mark, savedAt: Date.now() });
    return mine.length;
  },

  /* ---------- what comes back ---------- */
  /** What Drive has that this device does not, without changing anything. */
  async plan(far = null) {
    far ||= await this.remote();
    const here = await this.all(), by = new Map(here.map(t => [t.id, t])), gone = State.data.savedGone || {}, fresh = [], newer = [];
    for (const r of Object.values(far.items)) {
      const l = by.get(r.id);
      if (l) { if (r.updatedAt > l.updatedAt && !this.same(r, l)) newer.push({ far: r, here: l, both: l.updatedAt > (State.data.savedAt || 0) }); }
      else if (!(gone[r.id] >= r.updatedAt) && !here.some(t => this.same(t, r)) && !fresh.some(t => this.same(t, r))) fresh.push(r);
    }
    return { fresh, newer, files: far.files };
  },
  async apply({ fresh, newer }) {
    for (const r of fresh) await this.put(r);
    for (const { far, here, both } of newer) {
      if (both && here.kind !== 'source') await this.put({ ...here, id: `${here.kind === 'words' ? 'q' : 't'}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`, name: `${here.name} (this device)` });
      await this.put(far);
    }
    return fresh.length + newer.length;
  },

  /** What to save for a file coming down from Drive. Backups made before this file existed are recognised by what is in them. */
  async record(f, blob, files = {}) {
    const n = files[f.id], base = { name: f.name, driveId: f.id };
    if (n && KIND_LABEL[n.kind]) return { ...base, kind: n.kind, props: n.props && typeof n.props === 'object' && !Array.isArray(n.props) ? n.props : {} };
    const head = new Uint8Array(await blob.slice(0, 8).arrayBuffer()), is = (...b) => b.every((x, i) => head[i] === x), type = f.mimeType || blob.type || '', named = kindFromName(f.name);
    if (is(0x25, 0x50, 0x44, 0x46)) return { ...base, kind: 'pdf' };
    // An Office file kept as it came: editable only by opening it as a copy.
    if (is(0x50, 0x4B, 3, 4) && (type === MIME.deck || Formats.NATIVE.test(f.name))) return { ...base, kind: 'deck' };
    if (is(0x50, 0x4B, 3, 4) || is(0xD0, 0xCF, 0x11, 0xE0)) return { ...base, kind: named, props: { preservedOriginal: true, format: Formats.ext(f.name) } };
    if (type.startsWith('image/')) return { ...base, kind: 'image' };
    if (type === 'text/csv') return { ...base, kind: 'sheet' };
    if (named !== 'text' && (type === 'application/json' || head[0] === 0x7B)) try {
      const d = JSON.parse(await blob.text()), kind = Array.isArray(d.slides) ? 'deck' : Array.isArray(d.fields) ? 'form' : Array.isArray(d.items) ? 'invoice' : 'resume';
      return { ...base, kind };
    } catch { /* not one of ours */ }
    return { ...base, kind: named };
  },

  /* ---------- a file of one's own ----------
     For anyone without a Google account, and for moving things by hand. */
  async toFile() {
    const list = await this.all();
    if (!list.length) return toast('Nothing saved yet');
    downloadBlob(new Blob([JSON.stringify({ fylunorSaved: 1, ...this.pack({ v: this.V, items: Object.fromEntries(list.map(t => [t.id, t])) }) })], { type: 'application/json' }), `Fylunor templates and quick text ${new Date().toISOString().slice(0, 10)}.json`);
    toast(`${this.says(list)} saved to a file`);
  },
  /** Adds what is in such a file. Nothing already here is replaced by something older. */
  async fromFile(d) {
    d = this.unpack(d);
    if (d.v > this.V) throw new Error('it was made by a newer Fylunor');
    const items = {}; for (const x of Object.values(d.items || {})) { const r = this.read(x); if (r) items[r.id] = r; }
    if (!Object.keys(items).length) throw new Error('there is nothing saved in it');
    // Deleted here before, and asked for again now: it comes back.
    const back = { ...(State.data.savedGone || {}) }; for (const k of Object.keys(items)) delete back[k]; State.set({ savedGone: back });
    const plan = await this.plan({ items, files: {} }); for (const n of plan.newer) n.both = true;
    await this.apply(plan);
    return [...plan.fresh, ...plan.newer.map(n => n.far)];
  }
};
