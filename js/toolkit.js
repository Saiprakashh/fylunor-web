/* Fylunor — one sheet for every quick tool: choose the files, set it up while
 * looking at the result, then keep, share or download what was made.
 *
 * A tool is a few lines of description and one `run`. The picture shown while
 * setting it up comes from that same `run`, given only the first pages, so what
 * is shown is what will be made and not a drawing of it.
 *
 * Nothing here ever changes the file it was given. Every result is a new file.
 *
 * T[id] = {
 *   title, sub, go         words on the sheet
 *   live(job)              what it comes to, as HTML under the fields, asked again after every change
 *   takes: 'pdf'|'image'|'doc'|'sheet'|'any', many, two, min
 *   fields(job)            [{ id, type, label, … , when(v) }], or a list
 *   sample                 how many pages the picture needs; 0 for no picture
 *   views(job), named(job) how many pictures there are to turn through (job.at), and what to call this one
 *   run(files, v, ctx)     files [{ name, bytes, blob }] → [{ name, blob, kind }] or { files, note }
 *   own(job)               a screen of the tool's own, in place of fields and picture
 *   each                   made for one file, and can be done to many: every file gets a job of its own
 *   auto(f, v, ctx), autoFields   how an own() screen works by itself, for many files or inside js/pdfsteps.js
 *   pro                    a part of Pro that has to be on; one: an own() screen that works on a single file
 *   act(job, what, button), typed(job, input)   its own buttons (data-tk="own") and boxes (data-own)
 * }
 * takes: 'work' is any kind of file, read by js/work.js.
 */

const ToolKit = {
  T: {},
  job: null,
  add(more) { Object.assign(this.T, more); },
  has(id) { return id in this.T; },

  KIND: {
    pdf: { of: f => f.kind === 'pdf' || f.kind === 'scan', accept: '.pdf,application/pdf', icon: 'i-pdf', one: 'PDF', many: 'PDFs' },
    image: { of: f => f.kind === 'image', accept: 'image/*', icon: 'i-image', one: 'picture', many: 'pictures' },
    doc: { of: f => f.kind === 'doc', accept: '.docx,.doc,.odt,.rtf,.txt,.md,.html,.epub', icon: 'i-doc', one: 'document', many: 'documents' },
    sheet: { of: f => f.kind === 'sheet', accept: '.xlsx,.xls,.ods,.csv,.tsv', icon: 'i-sheet', one: 'spreadsheet', many: 'spreadsheets' },
    zip: { of: () => false, accept: '.zip,application/zip', icon: 'i-files', one: 'ZIP file', many: 'ZIP files' },
    work: { of: f => Work.can(f), accept: '*/*', icon: 'i-files', one: 'file', many: 'files' },
    any: { of: f => !f.props?.preservedOriginal, accept: '*/*', icon: 'i-files', one: 'file', many: 'files' }
  },

  /** The sheet has gone: open pages take a lot of memory, so they are let go. */
  rest() { PdfStage.close(); for (let j = this.job; j; j = j.prev || j.inside) { j.def.rest?.(j); if (j.board) PdfBoard.close(j); this.shut(j); } },
  shut(j) { if (j.pdf) { PdfView.close(j.pdf); j.pdf = null; j.opening = null; } if (j.made?.pdf) { PdfView.close(j.made.pdf); j.made.pdf = null; j.made.of = -1; } },
  /** A tool opened from one file. */
  on(id, rec) { return this.start(id, [rec]).catch(err => { console.warn(err); toast(err.message || 'That did not work'); }); },
  /** @param given files already chosen, when a tool is opened from a file
   *  @param prev the job whose result is being used, so it can be gone back to */
  async start(id, given = null, prev = null) {
    const def = this.T[id];
    this.job = { id, def, files: [], v: {}, turn: 0, prev, home: prev?.home ?? null };
    if (def.pro && !State.can(def.pro)) return Sheets.upgrade(def.pro);
    if (def.open) return def.open(this.job);
    if (def.then && given) return def.then(given[0]);
    if (given) { for (const f of given) await this.take(f); return this.ready() ? this.setUp() : this.choose(); }
    if (def.takes === 'none') return this.setUp();
    return this.choose();
  },
  /** The tools that can work on one file by itself, as they are listed on the Tools screen. */
  forFile(f) { return TOOL_CATEGORIES.flatMap(c => c.tools).filter(t => { const d = this.T[t.id]; return d && !d.open && !d.then && !d.two && (!d.own || d.one) && (d.min || 1) < 2 && d.takes !== 'none' && (d.takes !== 'any' || d.kept) && (d.of || this.KIND[d.takes].of)(f) && this.usable(d, f); }); },
  offer(rec) {
    this.show(`${this.head('More tools', rec.name)}<div class="create-grid" style="margin-top:var(--s4)">${this.forFile(rec).map(t => `<button class="create-item" data-tk="with" data-k="${t.id}"><span class="glyph">${icon(t.icon)}</span><span>${esc(t.label)}</span></button>`).join('')}</div>`);
    this.job = { files: [], v: {}, def: {}, rec };
  },
  ICON: { pdf: 'i-pdf', scan: 'i-scan', image: 'i-image', sheet: 'i-sheet', deck: 'i-deck', doc: 'i-doc', text: 'i-type', form: 'i-form', invoice: 'i-invoice', resume: 'i-resume' },
  decode: blob => createImageBitmap(blob).catch(() => { throw new Error('That picture could not be opened.'); }),
  /** Whether more than one file can be chosen now. */
  many() { const { def, batch } = this.job; return Boolean(def.many || (def.each && batch)); },
  /** Whether an own() or prepared tool works by itself here, with nobody looking at the pages. */
  bySelf: job => Boolean(job.def.auto && (job.inside || job.files.length > 1)),
  /** A file kept as it came (a .docx, say) is not text or cells to work on. The copy made from it is. */
  usable: (def, f) => !f.kept || def.kept || !def.of && !/^(doc|sheet|work)$/.test(def.takes),
  ready() { const { def, files } = this.job; return files.length >= (def.min || 1); },

  /** What the camera looks for first, for the tools that work on paper. The others take a plain photo. */
  PAPER: { 'scan-fix': 'doc', 'scan-flat': 'doc', 'scan-pen': 'doc', 'scan-card': 'id', 'scan-pass': 'doc', 'scan-bills': 'receipt', 'img-pdf': 'doc', 'pic-id': 'id' },

  /* ---------- 1. the files ---------- */
  /** Held in a hand: there is a camera to take a photo with, and it is a phone that files are on. */
  held: () => matchMedia('(pointer: coarse)').matches || Boolean(window.Capacitor?.isNativePlatform?.()),
  /** Whether a tool is waiting for files, so that some dropped or pasted now are meant for it. */
  waiting() { return Boolean(Sheet.isOpen && this.job && $('#tk [data-tk="phone"], #tk [data-tk="more"]')); },
  /** Photos and files chosen just now, which are not in the list of the files kept here. */
  got() {
    const { files } = this.job, fresh = files.filter(f => !f.id && !f.pasted); if (!fresh.length) return ''; for (const f of fresh) if (f.look === undefined) f.look = /^image\//.test((f.seen || f.blob)?.type || '') ? URL.createObjectURL(f.seen || f.blob) : '';
    return `<div class="tk-got" role="group" aria-label="Chosen just now">${files.map((f, i) => fresh.includes(f) ? `<button type="button" data-tk="drop" data-i="${i}" aria-label="Take ${esc(f.name)} out">${f.look ? `<img src="${f.look}" alt="">` : `<span class="glyph">${icon(this.KIND[this.job.def.takes].icon)}</span>`}<span>${esc(f.name)}</span><i>${icon('i-close')}</i></button>` : '').join('')}</div>`;
  },
  choose() {
    const { def, files } = this.job, k = this.KIND[def.takes], several = this.many(), many = several || def.two, held = this.held(), snap = held && def.takes === 'image', where = held ? 'this phone' : 'this computer', list = State.files.filter(f => (def.of || k.of)(f) && this.usable(def, f) && !f.vault && !f.deletedAt).slice(0, 200), mixed = k === this.KIND.any || k === this.KIND.work;
    this.show(`
      ${this.head(def.title, def.sub)}
      ${def.two ? `<p class="tk-step">${files.length ? esc(def.two[1]) : esc(def.two[0])}</p>` : ''}
      ${snap ? `<div class="tk-ways"><button class="btn btn-ghost" data-tk="snap">${icon('i-camera')} ${several && files.some(f => f.snap) ? 'Take another' : 'Take a photo'}</button><button class="btn btn-ghost" data-tk="phone">${icon('i-plus')} From this phone</button></div>` : `<button class="btn btn-ghost tk-phone" data-tk="phone">${icon('i-plus')} Choose from ${where}</button>`}
      ${held ? '' : `<p class="tk-hint tk-drop">Or drop ${several ? k.many : `a ${k.one}`} here.</p>`}
      ${several ? this.got() : ''}
      ${def.paste ? `<button class="btn btn-quiet tk-paste" data-tk="paste">${icon('i-write')} ${esc(def.paste)}</button>` : ''}
      ${def.each && !several ? `<button class="btn btn-quiet tk-paste" data-tk="batch">${icon('i-files')} Do many files at once</button>` : ''}
      ${list.length ? `<p class="tk-or">${several && def.each ? 'Or tap the ones to do' : 'Or from your files'}</p>${list.length > 8 ? '<input class="tk-text tk-find" type="search" placeholder="Find a file by name" aria-label="Find a file by name" autocomplete="off">' : ''}<div class="tk-files">${list.map(f => {
        const n = files.findIndex(x => x.id === f.id);
        return `<button class="rec${n >= 0 ? ' on' : ''}" data-tk="file" data-id="${f.id}"${many ? ` aria-pressed="${n >= 0}"` : ''}>
          ${Peek.face(f, mixed ? this.ICON[f.kind] || k.icon : k.icon)}
          <span class="rec-body"><span class="t">${esc(f.name)}</span><span class="d">${esc(f.edited)} · ${humanSize(f.size)}</span></span>
          ${many ? `<span class="tk-n">${n >= 0 ? n + 1 : ''}</span>` : `<span class="go">${icon('i-chev')}</span>`}
        </button>`;
      }).join('')}</div>` : ''}
      ${several ? `<div class="tk-foot is-held"><button class="btn btn-primary" data-tk="next" ${this.ready() ? '' : 'disabled'}>${this.count()}</button></div>` : ''}`);
    Peek.watch($('#tk'));
  },
  /** Files from the phone, the camera, the clipboard, or dropped on the window. */
  async bring(list) {
    const { def, files } = this.job, had = files.length; let bad = ''; list = list.filter(Boolean); if (!list.length) return; if (!def.many && !def.each && !def.two) list = list.slice(0, 1);
    if (def.then) { const r = await bringIn(list[0]); await Workspace.reload(); App.refresh(); if (!r.rec || !(def.of?.(State.files.find(f => f.id === r.rec.id) || r.rec) ?? true)) return toast(r.note || 'That kind of file cannot be used here'); return def.then(await Storage.get(r.rec.id)); }
    for (const f of list) try { await this.take(f); } catch (err) { bad = err.message; }
    if (def.each && files.length > 1) this.job.batch = true; if (bad) toast(bad); if (!files.length) return $('#tk') ? undefined : this.choose(); if (files.length === had) return;
    return def.two && files.length < 2 ? this.choose() : this.ready() ? this.setUp() : this.choose();
  },
  count() { const { def, files } = this.job, k = this.KIND[def.takes], n = files.length, min = def.min || 1; return n < min ? `Choose ${min === 1 ? `a ${k.one}` : `${min} or more ${k.many}`}` : `Continue with ${n} ${n === 1 ? k.one : k.many}`; },

  /** Read a file into the job, asking for its password when it has one. */
  async take(src) {
    const { def } = this.job;
    if (def.takes === 'work') {
      const f = await Work.open(src); if (!f) return false;
      if (def.of && !f.id && !def.of(f)) throw new Error(`${f.name} cannot be used here. ${def.wants || ''}`.trim());
      this.job.files.push(f); return true;
    }
    let name, blob, id = null, kind = null;
    if (src instanceof Blob) { blob = src; name = src.name || 'File'; } else { const rec = await Storage.get(src.id || src); blob = await Storage.blob(rec.id); name = rec.name; id = rec.id; kind = rec.kind; if (def.takes === 'any' && !def.asis) { const p = await Share.payload(rec); blob = p.blob; name = p.filename; } }
    if (!blob?.size) throw new Error('That file is empty.');
    const f = { id, name, kind, blob };
    if (def.takes === 'pdf') {
      if (def.pics && this.job.files.length && /^image\//.test(blob.type || FileTools.mime(name))) blob = new Blob([await PdfSet.sheet(blob)], { type: 'application/pdf' });
      f.bytes = new Uint8Array(await blob.arrayBuffer());
      if (!/%PDF-/.test(String.fromCharCode(...f.bytes.subarray(0, 1024)))) throw new Error(`${name} is not a PDF.`);
      if (PdfSec.isEncrypted(f.bytes) && !def.raw) {
        // One password often opens the whole set, so the last one that worked is tried first.
        const open = async p => new Uint8Array(await (await PdfSec.unlock(f.bytes, p)).arrayBuffer()); let got = this.job.pass ? await open(this.job.pass).catch(() => null) : null;
        if (!got) { const free = await PdfView.open(f.bytes.slice()).then(p => { PdfView.close(p); return true; }, () => false), pass = await Dialog.ask({ title: free ? 'This PDF has limits set by its maker' : 'This PDF is locked', message: free ? `Anyone can open ${name}, but its maker does not allow changes without their password. Type the maker’s password, or ask them for a copy without limits.` : `Type the password for ${name}. The password stays on this device, and what is made here will not have one.`, type: 'password', ok: 'Open it' }); if (!pass) return false; got = await open(pass); this.job.pass = pass; }
        f.bytes = got; f.wasLocked = true;
      }
      if (!def.raw) { f.doc = await PdfMark.load(f.bytes); f.pages = f.doc.getPageCount(); }
    } else if (def.takes === 'image') { f.seen = await Pix.usual(blob, name); f.img = await this.decode(f.seen); f.w = f.img.width; f.h = f.img.height; Pix.free(f, this.job.files.length + 1); }
    else if (def.takes === 'doc' || def.takes === 'sheet') {
      const text = id && kind === def.takes, rec = text && await Storage.get(id); let raw;
      if (text) { raw = await blob.text(); f.page = rec.props?.page || null; }
      else if (/^(csv|tsv)$/.test(Formats.ext(name))) { raw = TextFile.read(await blob.arrayBuffer()).text; if (/tsv$/i.test(name)) raw = raw.split('\n').map(l => l.split('\t').map(c => /[",]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c).join(',')).join('\n'); }
      else { if (!Formats.canRead(name)) throw new Error(`${name} is not a ${this.KIND[def.takes].one}.`); const got = await Formats.read(blob instanceof File ? blob : new File([blob], name)); if (got.kind !== def.takes) throw new Error(`${name} is not a ${this.KIND[def.takes].one}.`); raw = got.content; f.page = got.page || null; }
      if (def.takes === 'doc') f.html = raw; else { f.book = SheetBook.open(raw, text ? rec.props?.formulas : null); f.raw = SheetBook.save(f.book); }
    }
    this.job.files.push(f);
    return true;
  },

  /* ---------- 2. how it should be ---------- */
  every(job = this.job) { const { def } = job, from = this.bySelf(job) ? def.autoFields : def.fields; return typeof from === 'function' ? from.call(def, job) : from || []; },
  fields() { return this.every().filter(f => !f.when || f.when(this.job.v)); },
  async setUp() {
    const { def, v } = this.job;
    const job = this.job;
    if (def.prepare && !this.bySelf(job)) { if (def.slow) this.wait(def.title, def.slow); if (await def.prepare(job) === false || job !== this.job) return; }
    const self = this.bySelf(job); if (def.own && !self) return def.own(job);
    if (job.files.length > 1 && def.each) job.batch = true;
    for (const f of this.every()) if (f.id && !(f.id in v)) v[f.id] = f.value ?? (f.type === 'switch' ? false : f.options ? f.options[0][0] : '');
    if (!def.fields && !self && !def.sample) return this.make();
    this.setting = true; const last = this.last(), sample = def.sample && !self, no = def.stuck?.(job), act = no ? ['own', no === true ? 'Choose another photo' : no, 'other'] : job.inside ? ['step', job.step ? 'Keep the changes' : 'Add this job'] : ['make', (self && def.autoGo) || def.go || 'Make it'];
    this.show(`
      ${this.head(def.title, this.about())}
      ${job.batch && job.files.length > 1 ? `<p class="tk-hint tk-note">${sample && !def.views ? `The picture shows ${esc(job.files[0].name)}. ` : ''}The same is done to ${job.files.length === 2 ? 'both files' : `all ${job.files.length} files`}.</p>` : ''}
      ${sample ? '<div class="tk-view" id="tk-view" aria-live="polite"><div class="tk-wait"></div></div>' : ''}${sample && def.views ? '<div class="ps-bar tk-pager" id="tk-pager" hidden></div>' : ''}
      ${last ? `<button class="chip tk-last" data-tk="last">${icon('i-clock')} Same settings as last time</button>` : ''}
      <div id="tk-fields">${this.form()}</div>${def.live ? '<div class="tk-live" id="tk-live" aria-live="polite"></div>' : ''}
      <div class="tk-foot is-held"><button class="btn btn-primary" data-tk="${act[0]}"${act[2] ? ` data-o="${act[2]}"` : ''}>${esc(act[1])}</button></div>`);
    if (sample || def.live) this.look(0);
    def.shown?.(this.job);
  },
  about() { const { files, def } = this.job; if (!files.length) return def.sub; const p = files.reduce((n, f) => n + (f.pages || 0), 0); return files.length === 1 ? `${files[0].name}${p ? ` · ${p} page${p === 1 ? '' : 's'}` : ''}` : `${files.length} files${p && files.every(f => f.pages) ? ` · ${p} pages` : ''}`; },
  form() {
    const { v } = this.job;
    return this.fields().map(f => {
      const val = v[f.id], id = `tk-${f.id}`, lab = f.label ? `<label class="tk-label" for="${id}">${esc(f.label)}</label>` : '', hint = f.hint ? `<p class="tk-hint">${esc(typeof f.hint === 'function' ? f.hint(v) : f.hint)}</p>` : '';
      switch (f.type) {
        case 'pick': return `<div class="tk-row">${f.label ? `<span class="tk-label" id="${id}">${esc(f.label)}</span>` : ''}<div class="tk-chips" role="group" ${f.label ? `aria-labelledby="${id}"` : ''}>${f.options.map(([o, say]) => `<button class="chip${String(o) === String(val) ? ' on' : ''}" data-tk="set" data-k="${f.id}" data-v="${esc(String(o))}" aria-pressed="${String(o) === String(val)}">${esc(say)}</button>`).join('')}</div>${hint}</div>`;
        case 'place': return `<div class="tk-row"><span class="tk-label">${esc(f.label)}</span><div class="tk-place">${f.options.map(([o, say]) => `<button class="${o === val ? 'on' : ''}" data-tk="set" data-k="${f.id}" data-v="${o}" aria-label="${esc(say)}" aria-pressed="${o === val}"><i></i></button>`).join('')}</div></div>`;
        case 'colour': return `<div class="tk-row"><span class="tk-label">${esc(f.label)}</span><div class="tk-chips">${f.options.map(([o, say]) => `<button class="tk-ink${o === val ? ' on' : ''}" style="--c:${o}" data-tk="set" data-k="${f.id}" data-v="${o}" aria-label="${esc(say)}" aria-pressed="${o === val}"></button>`).join('')}${f.any ? `<label class="tk-ink tk-any${val && f.options.every(([o]) => o !== val) ? ' on' : ''}"${val ? ` style="--c:${esc(val)}"` : ''}><input type="color" data-k="${f.id}" value="${/^#[0-9a-f]{6}$/i.test(val) ? val : '#14B892'}" aria-label="Another colour"></label>` : ''}</div></div>`;
        case 'switch': return `<div class="opt-row"><div style="flex:1"><div class="t">${esc(f.label)}</div>${f.hint ? `<div class="d">${esc(f.hint)}</div>` : ''}</div><button class="switch${val ? ' on' : ''}" role="switch" aria-checked="${Boolean(val)}" aria-label="${esc(f.label)}" data-tk="flip" data-k="${f.id}"><i></i></button></div>`;
        case 'range': return `<div class="tk-row"><div class="tk-line">${lab}<output id="${id}-o">${esc(f.say ? f.say(val) : String(val))}</output></div><input class="range no-swipe" type="range" id="${id}" data-k="${f.id}" min="${f.min}" max="${f.max}" step="${f.step || 1}" value="${val}"></div>`;
        case 'number': return `<div class="opt-row"><div style="flex:1"><label class="t" for="${id}">${esc(f.label)}</label>${f.hint ? `<div class="d">${esc(f.hint)}</div>` : ''}</div><input class="num-input" type="number" inputmode="numeric" id="${id}" data-k="${f.id}" ${f.min !== undefined ? `min="${f.min}"` : ''} ${f.max !== undefined ? `max="${f.max}"` : ''} step="${f.step || 1}" value="${esc(String(val))}"></div>`;
        case 'choose': return `<div class="tk-row">${lab}<select class="tk-text" id="${id}" data-k="${f.id}">${f.options.map(([o, say]) => `<option value="${esc(String(o))}"${String(o) === String(val) ? ' selected' : ''}>${esc(say)}</option>`).join('')}</select>${hint}</div>`;
        case 'area': return `<div class="tk-row">${lab}<textarea class="tk-text" id="${id}" data-k="${f.id}" rows="${f.rows || 5}" spellcheck="false" placeholder="${esc(f.placeholder || '')}">${esc(val)}</textarea>${hint}</div>`;
        case 'file': return `<div class="tk-row"><span class="tk-label">${esc(f.label)}</span><button class="btn btn-ghost" data-tk="pic" data-k="${f.id}">${icon('i-image')} ${val ? 'Change the picture' : 'Choose a picture'}</button>${hint}</div>`;
        case 'note': return `<p class="tk-hint tk-note">${esc(f.label)}</p>`;
        case 'html': return f.html(this.job);
        case 'order': return `<div class="tk-row"><span class="tk-label">${esc(f.label)}</span><div class="tk-chips tk-sort"><button class="chip" data-tk="sort" data-v="name">Sort by name</button>${this.job.files.length > 2 ? '<button class="chip" data-tk="sort" data-v="turn">Turn around</button>' : ''}<button class="chip" data-tk="more">${icon('i-plus')} Add more</button></div><div class="tk-order">${this.job.files.map((x, i) => `<div class="tk-item"><span class="tk-n">${i + 1}</span><span class="tk-name">${esc(x.name)}</span><button data-tk="up" data-i="${i}" aria-label="Move up" ${i ? '' : 'disabled'}>${icon('i-up')}</button><button data-tk="down" data-i="${i}" aria-label="Move down" ${i < this.job.files.length - 1 ? '' : 'disabled'}>${icon('i-down')}</button><button data-tk="drop" data-i="${i}" aria-label="Take ${esc(x.name)} out">${icon('i-close')}</button></div>`).join('')}</div></div>`;
        default: return `<div class="tk-row">${lab}<input class="tk-text" type="text" id="${id}" data-k="${f.id}" value="${esc(String(val))}" placeholder="${esc(f.placeholder || '')}" autocomplete="off">${hint}</div>`;
      }
    }).join('');
  },
  redraw() { const el = $('#tk-fields'); if (el) el.innerHTML = this.form(); },

  /** The picture of what will be made. Only the last one asked for is shown. */
  look(wait = 260) {
    const job = this.job;
    if (job?.def.live && $('#tk-live')) { clearTimeout(this.timer); this.timer = setTimeout(() => { const el = $('#tk-live'); if (!el || job !== this.job) return; try { el.innerHTML = job.def.live(job); } catch (err) { el.innerHTML = `<p class="tk-hint">${esc(err.message || 'This cannot be shown.')}</p>`; } }, wait); return; }
    if (!job?.def.sample) { if (job?.def.redo && job.s && $('#tk-fields')) job.def.redo(job); return; } clearTimeout(this.timer); const turn = ++job.turn;
    this.timer = setTimeout(async () => {
      const box = $('#tk-view'); if (!box || job !== this.job) return; box.classList.add('is-busy');
      try {
        this.pager(job); const out = await job.def.show?.(job) || await this.sample(job); if (turn !== job.turn || job !== this.job || !$('#tk-view')) return;
        box.classList.toggle('is-free', Boolean(out.classList?.contains('tk-free')));
        if (out.classList?.contains('tk-free')) { const at = box.firstElementChild?.scrollTop || 0; box.replaceChildren(out); out.scrollTop = at; } else if (typeof out === 'string') { box.innerHTML = `<p class="tk-none">${esc(out)}</p>`; } else { out.className = 'tk-page'; box.replaceChildren(out); job.def.over?.(job, box, out); }
      } catch (err) { if (turn === job.turn && $('#tk-view')) box.innerHTML = `<p class="tk-none">${esc(err.message || 'This cannot be shown.')}</p>`; } finally { if (turn === job.turn) { box.classList.remove('is-busy'); this.pager(job); } }
    }, wait);
  },
  pager(job) {
    const el = $('#tk-pager'); if (!el || job !== this.job || !job.def.views) return; const n = job.def.views(job), i = job.at = Math.max(0, Math.min(job.at || 0, n - 1)), say = job.def.named?.(job); el.hidden = n < 2 && !say;
    if (!el.firstChild) el.innerHTML = `<button type="button" data-tk="turn" data-v="-1" aria-label="The one before">${icon('i-chev')}</button><span role="status"></span><button type="button" data-tk="turn" data-v="1" aria-label="The next one">${icon('i-chev')}</button>`;
    const [a, t, b] = el.children; a.disabled = !i; b.disabled = i >= n - 1; a.hidden = b.hidden = n < 2; t.textContent = say || `Page ${i + 1} of ${n}`;
  },
  async sample(job) {
    const { def } = job, pages = typeof def.sample === 'function' ? def.sample(job.v) : def.sample;
    const files = def.takes === 'pdf' ? await Promise.all(job.files.map(async f => ({ ...f, bytes: f.pages > pages ? f.cut?.n === pages ? f.cut.bytes : (f.cut = { n: pages, bytes: new Uint8Array(await PdfMark.pick(f.bytes, Array.from({ length: pages }, (_, i) => i))) }).bytes : f.bytes, pages: Math.min(pages, f.pages), whole: f.pages }))) : job.files;
    const got = await def.run(files, job.v, { say() {}, sample: true }), one = (Array.isArray(got) ? got : got.files)[0];
    return one ? this.picture(one.blob) : (got.note || 'Nothing to show.');
  },
  async picture(blob, wide = 520) {
    if (/^image\//.test(blob.type)) { const im = new Image(); im.src = URL.createObjectURL(blob); await im.decode(); URL.revokeObjectURL(im.src); return im; }
    const pdf = await PdfView.open(new Uint8Array(await blob.arrayBuffer())); try { return (await PdfView.renderPage(pdf, 1, { targetWidth: wide })).canvas; } finally { PdfView.close(pdf); }
  },

  /* ---------- 3. making it ---------- */
  async make() {
    const job = this.job, { def } = job; this.setting = false; clearTimeout(this.timer); job.turn++;
    this.show(`${this.head(def.title, 'Working…')}<p class="tiny" id="tk-say" style="margin-top:var(--s5)" role="status">Starting</p><div class="ocr-bar" style="margin-top:var(--s2)"><i id="tk-bar" style="width:6%"></i></div>`);
    const here = Sheet.still(), say = async (text, part) => { const s = $('#tk-say'), b = $('#tk-bar'); if (s) s.textContent = text; if (b && part) b.style.width = `${Math.round(6 + part * 94)}%`; await new Promise(r => setTimeout(r)); };
    try {
      await say('Starting', .02);
      const got = def.each && job.files.length > 1 ? await this.each(job, say, here) : await def.run(job.files, job.v, { say, sample: false }); if (job !== this.job || !here()) return;
      job.out = Array.isArray(got) ? { files: got } : got; if (def.takes === 'pdf' && job.out.files?.some(f => f.kind === 'pdf') && job.files.some(f => f.bytes && PdfJobs.signed(f.bytes))) job.out.note = `${job.out.note || ''} The PDF you chose is signed digitally. A changed copy does not carry that signature, so keep the first one too.`.trim(); if (def.finish) return def.finish(job); if (job.out.files?.length) this.recall(job); this.done();
    } catch (err) {
      console.warn(err); if (job !== this.job || !here()) return;
      this.show(`${this.head('That did not work', err.message || 'Something went wrong. Your file has not been changed.')}<div class="tk-foot">${def.fields || def.own ? '<button class="btn btn-ghost" data-tk="back">Change the settings</button>' : ''}<button class="btn btn-quiet" data-act="close-sheet">Close</button></div>`);
    }
  },
  /** One file done by a job of its own, so what a tool found out about one file is never used for another.
   *  Gives null when the person has gone elsewhere in the meantime. */
  async alone(job, id, f, v, ctx, here = () => true) {
    const def = this.T[id], one = { id, def, files: [f], v: { ...v }, turn: 0, at: 0 }, mine = () => this.job === one && here(); this.job = one;
    try {
      if (def.auto) { const got = await def.auto(f, one.v, ctx); return mine() ? (Array.isArray(got) ? { files: got } : got) : null; }
      if (def.prepare && await def.prepare(one) === false) throw new Error('This file cannot be done here.');
      if (!mine()) return null; const got = await def.run([f], one.v, ctx); return mine() ? (Array.isArray(got) ? { files: got } : got) : null;
    } finally { this.shut(one); if (f.img) Pix.free(f, job.files.length); if (this.job === one) this.job = job; }
  },
  /** A tool made for one file, done to many. One that fails does not stop the others. */
  async each(job, say, here) {
    const out = [], notes = [], n = job.files.length;
    for (const [i, f] of job.files.entries()) {
      f.nth = i; await say(f.name, i / n);
      try { const got = await this.alone(job, job.id, f, job.v, { sample: false, say: (t, p = 0) => say(`${f.name}: ${t}`, (i + Math.min(1, p)) / n) }, here); if (!got) return { files: [] }; out.push(...(got.files || [])); notes.push([f.name, got.note || '', Boolean(got.files?.length)]); }
      catch (err) { console.warn(err); notes.push([f.name, `not done. ${err.message}`, false]); }
    }
    const did = notes.filter(x => x[2]).length, left = notes.filter(x => !x[2]), sum = did ? job.def.total?.(job, out) : '';
    return { files: out, note: [`${did} of ${n} files done.`, sum, ...left.slice(0, 4).map(([name, t]) => `${name}: ${t}`), left.length > 4 ? `And ${left.length - 4} more.` : '', !sum && !left.length && new Set(notes.map(x => x[1])).size === 1 ? notes[0][1] : ''].filter(Boolean).join(' ') };
  },

  /* ---------- the settings used last time ---------- */
  PLAIN: { pick: 1, switch: 1, range: 1, number: 1, place: 1, colour: 1 },   // never what was typed: that can be a name or a password
  recall(job) { if (!job.def.takes || job.inside) return; const keep = {}; for (const f of this.every(job)) if (f.id && this.PLAIN[f.type] && !/^(from|which)$/.test(f.id) && job.v[f.id] !== undefined && typeof job.v[f.id] !== 'object') keep[f.id] = job.v[f.id]; if (Object.keys(keep).length) { State.data.toolLast = { ...State.data.toolLast, [job.id]: keep }; State.save(); } },
  /** What to change to have last time's settings again, or null when they are the same. */
  last(job = this.job) {
    const had = State.data.toolLast?.[job.id]; if (!had || job.lasted) return null; const now = {}, try_ = { ...job, v: { ...job.v, ...had } };
    for (const f of this.every(try_)) { if (!(f.id in had) || !this.PLAIN[f.type] || (f.when && !f.when(try_.v))) continue; const x = had[f.id]; if (f.options) { const o = f.options.find(o => String(o[0]) === String(x)); if (!o || / · Pro$/.test(o[1])) continue; } if (String(job.v[f.id] ?? '') !== String(x)) now[f.id] = x; }
    return Object.keys(now).length ? now : null;
  },

  /* ---------- 4. what was made ---------- */
  /** Files that can be looked at here: PDFs and pictures. */
  seen: f => f.blob && f.blob.size < 9e7 && !f.locked && (f.kind === 'pdf' ? 'pdf' : /^image\/(png|jpe?g|webp|gif|svg)/.test(f.blob.type) ? 'image' : null),
  /** Turn through the result before it is kept. */
  async glance(job, by = 0) {
    const box = $('#tk-made'); if (!box) return; const g = job.made ||= { f: 0, p: 0, of: -1, pdf: null, turn: 0 }, list = job.out.files.filter(this.seen), turn = ++g.turn, here = () => turn === g.turn && job === this.job && box.isConnected; box.classList.add('is-busy');
    const open = async i => { if (g.of === i) return; if (g.pdf) PdfView.close(g.pdf); g.pdf = null; g.of = i; g.n = 1; if (this.seen(list[i]) === 'pdf') { const pdf = await PdfView.open(new Uint8Array(await list[i].blob.arrayBuffer())); if (g.of !== i || job !== this.job) { PdfView.close(pdf); return; } g.pdf = pdf; g.n = pdf.numPages; } };
    try {
      await open(g.f); if (!here()) return;
      if (by > 0) { if (g.p < g.n - 1) g.p++; else if (g.f < list.length - 1) { g.f++; g.p = 0; await open(g.f); } } else if (by < 0) { if (g.p) g.p--; else if (g.f) { g.f--; await open(g.f); g.p = g.n - 1; } }
      if (!here()) return; const wide = box.classList.contains('is-big') ? 1100 : 520, pic = g.pdf ? (await PdfView.renderPage(g.pdf, g.p + 1, { targetWidth: wide, own: true })).canvas : await this.picture(list[g.f].blob); if (!here()) return;
      pic.classList.add('tk-page'); pic.setAttribute('role', 'img'); pic.setAttribute('aria-label', `${list[g.f].name}, page ${g.p + 1}`); box.replaceChildren(pic);
      const bar = $('#tk-turn'), first = !g.p && !g.f, end = g.p >= g.n - 1 && g.f >= list.length - 1; bar.hidden = first && end; bar.children[0].disabled = first; bar.children[2].disabled = end;
      bar.children[1].textContent = `${list.length > 1 ? `File ${g.f + 1} of ${list.length}` : ''}${list.length > 1 && g.n > 1 ? ', ' : ''}${g.n > 1 ? `${list.length > 1 ? 'page' : 'Page'} ${g.p + 1} of ${g.n}` : ''}`;
    } catch (err) { console.warn(err); if (here()) { box.hidden = true; $('#tk-turn').hidden = true; } } finally { if (here()) box.classList.remove('is-busy'); }
  },
  /** The tools that can go on with what was just made. */
  onward(job) {
    const fs = job.out?.files || [], kind = fs[0]?.kind; if (!['pdf', 'image', 'doc', 'sheet'].includes(kind) || fs.some(f => f.kind !== kind || f.locked)) return [];
    return this.forFile({ kind, name: fs[0].name }).filter(t => { const d = this.T[t.id]; return t.id !== job.id && !d.steps && (!d.pro || State.can(d.pro)) && (fs.length === 1 || d.many || d.each); });
  },
  async goOn(id) {
    const from = this.job, fs = []; try { for (const f of from.out.files) { const x = await this.leave(f); fs.push(new File([x.blob], x.name, { type: x.blob.type })); } this.shut(from); await this.start(id, fs, from); State.noteToolUsed(id); }
    catch (err) { this.shut(this.job); this.job = from; this.done(); throw err; }
  },

  done() {
    const { out, def } = this.job, fs = out.files || [], many = fs.length > 1, total = fs.reduce((n, f) => n + f.blob.size, 0);
    if (!fs.length) return this.show(`${this.head(def.title, out.note || 'There was nothing to do.')}<div class="tk-foot">${def.fields || def.own ? '<button class="btn btn-ghost" data-tk="back">Change the settings</button>' : ''}<button class="btn btn-quiet" data-act="close-sheet">Close</button></div>`);
    this.show(`
      ${this.head('Ready', `${many ? `${fs.length} files · ` : ''}${humanSize(total)}.${(n => n > 1 ? ' The files you started with are unchanged.' : n ? ' The file you started with is unchanged.' : '')((this.job.files || []).filter(f => !f.pasted).length)}`)}
      ${out.note ? `<p class="tiny tk-said">${esc(out.note)}</p>` : ''}
      ${fs.some(this.seen) ? `<div class="tk-view tk-made" id="tk-made" data-tk="big" role="button" tabindex="0" aria-label="Make it larger"><div class="tk-wait"></div></div><div class="ps-bar tk-pager" id="tk-turn" hidden><button type="button" data-tk="leaf" data-v="-1" aria-label="The one before">${icon('i-chev')}</button><span role="status"></span><button type="button" data-tk="leaf" data-v="1" aria-label="The next one">${icon('i-chev')}</button></div>` : ''}
      <div class="section" style="margin-top:var(--s4)">
        ${fs.slice(0, 5).map((f, i) => `<div class="rec" style="cursor:default"><span class="glyph">${icon(this.ICON[f.kind] || (/^audio/.test(f.blob.type) ? 'i-play' : 'i-files'))}</span><span class="rec-body"><span class="t">${esc(f.name)}</span><span class="d">${humanSize(f.blob.size)}</span></span><button type="button" class="tk-pen" data-tk="name" data-i="${i}" aria-label="Change the name of ${esc(f.name)}">${icon('i-pencil')}</button></div>`).join('')}
        ${fs.length > 5 ? `<p class="tiny" style="margin-top:var(--s2)">And ${fs.length - 5} more.</p>` : ''}
      </div>
      <div class="tk-foot">
        ${fs.every(f => f.kind) ? `<button class="btn btn-primary" data-tk="keep">Save ${many ? 'all of them' : 'it'} in Fylunor</button>` : ''}
        ${(l => `<div class="tk-acts">${l.map(([o, ic, say], i) => `<button type="button" class="tk-act" style="--n:${l.length % 3 === 0 || (l.length === 5 && i > 1) ? 2 : l.length === 1 ? 6 : 3}" data-tk="${o}">${icon(ic)}<span>${say}</span></button>`).join('')}</div>`)([
          !many && fs[0].kind && ['open', 'i-write', 'Save and open'], many ? ['zip', 'i-organise', 'As one ZIP'] : ['get', 'i-import', 'Download'], !many && Share.supported && ['share', 'i-share', 'Share'],
          this.job.id !== 'file-print' && this.prints(fs) && ['print', 'i-print', 'Print'], this.onward(this.job).length && ['onward', 'i-tools', 'Another tool'], this.repeats() && ['again', 'i-plus', 'Do another']].filter(Boolean))}
        ${def.fields || def.own ? `<button class="btn btn-quiet" data-tk="back">${def.own ? 'Go back' : 'Change the settings'}</button>` : ''}
      </div>`);
    if ($('#tk-made')) this.glance(this.job);
  },
  prints: fs => fs.length <= 30 && fs.every(f => !f.locked && (/^(pdf|image|doc|sheet)$/.test(f.kind) || /^image\/(png|jpe?g|webp)/.test(f.blob.type))),
  /** Whether the same can be done to another file, set up as it was. */
  repeats() { const { def, prev } = this.job; return Boolean(!prev && def.fields && !def.own && !def.finish && def.takes !== 'none' && !def.two); },
  /** A new name for one of the files made. Its ending stays, since that says what kind of file it is. */
  rename(i, b) {
    const f = this.job.out.files[i], t = b.closest('.rec').querySelector('.t'), end = /\.[a-z0-9]{1,5}$/i.exec(f.name)?.[0] || '', box = Object.assign(document.createElement('input'), { type: 'text', className: 'tk-text tk-rename', value: f.name.slice(0, f.name.length - end.length), maxLength: 120, autocomplete: 'off' }); box.setAttribute('aria-label', 'Name of the file'); box.setAttribute('enterkeyhint', 'done');
    box.onblur = () => { const n = box.value.replace(/[\\/:*?"<>|\n\r]/g, ' ').replace(/\s+/g, ' ').trim(); if (n) f.name = n + end; t.textContent = f.name; b.setAttribute('aria-label', `Change the name of ${f.name}`); box.replaceWith(t); b.hidden = false; };
    box.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); box.blur(); } }; b.hidden = true; t.replaceWith(box); box.focus(); box.select();
  },
  async keep(open) {
    const { out, files, home } = this.job, from = files[0]?.id && State.files.find(f => f.id === files[0].id); let rec, dir = null;
    if (out.folder) { const taken = new Set((await Storage.listFolders()).map(d => String(d.name).toLowerCase())); dir = (await Storage.saveFolder({ name: Work.unique(out.folder, taken) })).id; }
    for (const f of out.files) if (f.bring) { const got = await bringIn(new File([f.blob], f.name, { type: f.blob.type })); rec = got.rec || got.kept || rec; if (dir) for (const r of [got.rec, got.kept]) if (r?.id) await Storage.moveToFolder(r.id, dir); } else rec = await Storage.save({ name: f.name, kind: f.kind, bucket: 'recent', folderId: from?.folderId ?? home, ...(out.files.length < 25 && f.blob?.size < 3e7 && !f.locked ? { thumb: await Peek.make(f.blob, f.kind, f.name) || null } : {}), ...(f.props ? { props: f.props } : {}) }, f.content ?? f.blob);
    Sheet.close(); await Workspace.reload(); App.refresh();
    if (open && rec) return Editor.open(rec.kind, rec.id);
    toast(`${out.files.length === 1 ? `Saved ${out.files[0].name}` : `Saved ${out.files.length} files`}${out.folder ? ` in the folder ${out.folder}` : ''}`);
  },

  /* ---------- the sheet ---------- */
  wait(title, text) { this.show(`${this.head(title, text)}<div class="ocr-bar" style="margin-top:var(--s5)"><i style="width:40%"></i></div>`); },
  head: (title, sub) => `<h2 id="sheet-title">${esc(title)}</h2><p class="sheet-sub">${esc(sub || '')}</p>`,
  show(html) {
    Sheet.open(`<div id="tk">${html}</div>`);
    const el = $('#tk'), up = this.job?.prev || this.job?.inside;
    if (up && !/id="tk-bar"/.test(html)) { const b = document.createElement('button'); b.className = 'tk-up'; b.dataset.tk = 'up-one'; b.innerHTML = `${icon('i-chev')}<span>${this.job.inside ? 'Back to the list of jobs' : 'Back to what was made before'}</span>`; (el.querySelector('.sheet-sub') || el.querySelector('#sheet-title'))?.after(b); }
    el.addEventListener('click', e => { const b = e.target.closest('[data-tk]'); if (b && !b.disabled) this.act(b.dataset.tk, b).catch(err => { console.warn(err); toast(err.message || 'That did not work'); }); });
    el.addEventListener('keydown', e => { if (e.target.id === 'tk-made' && /^(Enter| )$/.test(e.key)) { e.preventDefault(); e.target.click(); } });
    el.addEventListener('change', e => { const k = e.target.type === 'color' && e.target.dataset.k; if (!k) return; this.job.def.changed?.(this.job, k); this.redraw(); this.look(60); });
    el.addEventListener('input', e => {
      if (e.target.matches('.tk-find')) { const q = e.target.value.trim().toLowerCase(); for (const r of $$('#tk .tk-files .rec')) r.hidden = Boolean(q) && !r.querySelector('.t').textContent.toLowerCase().includes(q); return; }
      if (e.target.dataset?.own !== undefined) { this.job.def.typed?.(this.job, e.target); return this.look(); }
      const k = e.target.dataset?.k; if (!k) return; const n = e.target.type === 'range' || e.target.type === 'number';
      if (n && e.target.value === '') return; this.job.v[k] = n ? +e.target.value : e.target.value;
      const o = $(`#tk-${k}-o`), f = o && this.fields().find(f => f.id === k); if (o) o.textContent = f.say ? f.say(+e.target.value) : e.target.value;
      this.look();
    });
  },
  async act(a, b) {
    const { files, v, def } = this.job, k = b.dataset.k, i = +b.dataset.i;
    switch (a) {
      case 'with': return this.start(k, [this.job.rec]);
      case 'phone': {
        const got = await pickFile(def.accept || this.KIND[def.takes].accept, Boolean(def.many || def.each)); return this.bring([got].flat());
      }
      case 'snap': {
        const f = await ScanIn.photo({ title: def.two ? def.two[files.length] || def.title : def.title, mode: this.PAPER[this.job.id] || 'photo', place: `tool-${this.job.id}` }); if (!f) return;
        await this.take(f); files.at(-1).snap = true; if (f.cut) files.at(-1).quad = files.at(-1).side = ScanKit.WHOLE;       // one that takes many may want the next one, so it waits here
        return this.many() ? this.choose() : def.two && files.length < 2 ? this.choose() : this.ready() ? this.setUp() : this.choose();
      }
      case 'file': {
        if (def.then) return def.then(await Storage.get(b.dataset.id));
        const at = files.findIndex(f => f.id === b.dataset.id);
        if (this.many() && at >= 0) files.splice(at, 1); else { b.classList.add('is-busy'); if (await this.take(b.dataset.id) === false) return this.choose(); }
        if (!this.many()) return this.ready() ? this.setUp() : this.choose();
        if (!$('#tk .tk-files')) return this.choose();       // a password was asked for in between
        for (const r of $$('#tk [data-tk="file"]')) { const n = files.findIndex(f => f.id === r.dataset.id); r.classList.toggle('on', n >= 0); r.classList.remove('is-busy'); r.setAttribute('aria-pressed', n >= 0); r.querySelector('.tk-n').textContent = n >= 0 ? n + 1 : ''; }
        const go = $('#tk [data-tk="next"]'); go.disabled = !this.ready(); go.textContent = this.count(); return;
      }
      case 'next': return this.setUp();
      case 'batch': this.job.batch = true; return this.choose();
      case 'last': Object.assign(v, this.last()); this.job.lasted = true; b.remove(); this.redraw(); return this.look(60);
      case 'leaf': return this.glance(this.job, +b.dataset.v);
      case 'big': b.classList.toggle('is-big'); return this.glance(this.job);
      case 'onward': {
        const list = new Set(this.onward(this.job).map(t => t.id)), fs = this.job.out.files;
        this.show(`${this.head('Use another tool on it', fs.length > 1 ? `${fs.length} files` : fs[0].name)}<button class="tk-up" data-tk="made">${icon('i-chev')}<span>Back to what was made</span></button>${TOOL_CATEGORIES.map(c => { const on = c.tools.filter(t => list.has(t.id)); return on.length ? `<p class="tk-or">${esc(c.label)}</p><div class="create-grid">${on.map(t => `<button class="create-item" data-tk="on-with" data-k="${t.id}"><span class="glyph">${icon(t.icon)}</span><span>${esc(t.label)}</span></button>`).join('')}</div>` : ''; }).join('')}`); return;
      }
      case 'made': return this.done();
      case 'on-with': b.classList.add('is-busy'); return this.goOn(k);
      case 'up-one': { const j = this.job, back = j.prev; this.shut(j); if (back) { this.job = back; return this.done(); } this.job = j.inside; return this.job.def.own(this.job); }
      case 'step': return this.job.inside.def.steps.put(this.job);
      case 'own': return def.act?.(this.job, b.dataset.o, b);
      case 'more': return this.choose();
      case 'paste': {
        this.show(`${this.head(def.paste, 'They are used only here, and not kept.')}<textarea class="tk-text" id="tk-paste" rows="10" style="margin-top:var(--s4)" aria-label="The words"></textarea><div class="tk-foot"><button class="btn btn-primary" data-tk="pasted">Use these words</button></div>`);
        return void setTimeout(() => $('#tk-paste')?.focus(), 80);
      }
      case 'pasted': { const t = $('#tk-paste').value; if (!t.trim()) return toast('Paste or type some words first'); files.push(Work.typed(t, files.length ? 'Pasted words 2' : 'Pasted words')); return this.ready() ? this.setUp() : this.choose(); }
      case 'sort': if (b.dataset.v === 'turn') files.reverse(); else files.sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true })); this.redraw(); return this.look(60);
      case 'drop': files.splice(i, 1); if (!this.ready() || !$('#tk-fields')) return this.choose(); def.changed?.(this.job, 'files'); this.redraw(); { const s = $('#tk .sheet-sub'); if (s) s.textContent = this.about(); } return this.look(60);
      case 'set': v[k] = b.dataset.v; def.changed?.(this.job, k); this.redraw(); return this.look(60);
      case 'flip': v[k] = !v[k]; def.changed?.(this.job, k); this.redraw(); return this.look(60);
      case 'up': case 'down': { const j = a === 'up' ? i - 1 : i + 1; [files[i], files[j]] = [files[j], files[i]]; this.redraw(); return this.look(60); }
      case 'pic': { const f = await pickFile('image/*'); if (!f) return; v[k] = await this.png(f); this.redraw(); return this.look(0); }
      case 'turn': this.job.at = (this.job.at || 0) + +b.dataset.v; this.pager(this.job); return this.look(0);
      case 'make': return this.make();
      case 'back': return this.setUp();
      case 'keep': return this.keep();
      case 'open': return this.keep(true);
      case 'get': { const f = await this.leave(this.job.out.files[0]); return downloadBlob(f.blob, f.name); }
      case 'share': { const f = await this.leave(this.job.out.files[0]); return Share.send(f.blob, f.name); }
      case 'name': return this.rename(i, b);
      case 'print': return this.goOn('file-print');
      case 'again': { const { id, v: was } = this.job, keep = {}; for (const f of this.every()) if (f.id && !/^(file|order)$/.test(f.type)) keep[f.id] = was[f.id]; this.shut(this.job); await this.start(id); Object.assign(this.job.v, keep); this.job.lasted = true; return; }
      case 'zip': { const all = []; for (const f of this.job.out.files) all.push(await this.leave(f)); return downloadBlob(await Zip.write(all), `${this.base(files[0]?.name || def.title)}.zip`); }
    }
  },
  /** Any picture as a PNG a PDF can hold. */
  async png(blob) { const im = await this.decode(blob), z = Math.min(1, 1600 / Math.max(im.width, im.height)), c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(im.width * z)), height: Math.max(1, Math.round(im.height * z)) }); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return { bytes: new Uint8Array(await (await canvasBlob(c, 'image/png')).arrayBuffer()), w: c.width, h: c.height }; },
  base: n => String(n).replace(/\.[a-z0-9]{1,5}$/i, ''),
  /** What a file is when it leaves the app: Word for a document, Excel for a spreadsheet. */
  async leave(f) {
    if (f.kind === 'doc' && f.content) { const d = await DocOut.file('docx', { name: f.name, html: f.content, page: f.props?.page }); return { name: d.name, blob: d.blob }; }
    if (f.kind === 'sheet' && f.content) { const d = await SheetOut.make('xlsx', f.name, f.content); return { name: d.name, blob: d.blob }; }
    return { name: f.name, blob: f.blob };
  }
};
