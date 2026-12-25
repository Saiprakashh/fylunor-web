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
 *   takes: 'pdf'|'image'|'doc'|'sheet'|'any', many, two, min
 *   fields(job)            [{ id, type, label, … , when(v) }], or a list
 *   sample                 how many pages the picture needs; 0 for no picture
 *   views(job), named(job) how many pictures there are to turn through (job.at), and what to call this one
 *   run(files, v, ctx)     files [{ name, bytes, blob }] → [{ name, blob, kind }] or { files, note }
 *   own(job)               a screen of the tool's own, in place of fields and picture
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
  rest() { const j = this.job; PdfStage.close(); if (j?.board) PdfBoard.close(j); if (j?.pdf) { PdfView.close(j.pdf); j.pdf = null; } },
  /** A tool opened from one file. */
  on(id, rec) { return this.start(id, [rec]).catch(err => { console.warn(err); toast(err.message || 'That did not work'); }); },
  /** @param given files already chosen, when a tool is opened from a file */
  async start(id, given = null) {
    const def = this.T[id];
    this.job = { id, def, files: [], v: {}, turn: 0 };
    if (def.pro && !State.can(def.pro)) return Sheets.upgrade(def.pro);
    if (def.open) return def.open(this.job);
    if (def.then && given) return def.then(given[0]);
    if (given) { for (const f of given) await this.take(f); return this.ready() ? this.setUp() : this.choose(); }
    if (def.takes === 'none') return this.setUp();
    return this.choose();
  },
  /** The tools that can work on one file by itself, as they are listed on the Tools screen. */
  forFile(f) { return TOOL_CATEGORIES.flatMap(c => c.tools).filter(t => { const d = this.T[t.id]; return d && !d.open && !d.then && !d.two && (!d.own || d.one) && (d.min || 1) < 2 && d.takes !== 'none' && d.takes !== 'any' && (d.of || this.KIND[d.takes].of)(f); }); },
  offer(rec) {
    this.show(`${this.head('More tools', rec.name)}<div class="create-grid" style="margin-top:var(--s4)">${this.forFile(rec).map(t => `<button class="create-item" data-tk="with" data-k="${t.id}"><span class="glyph">${icon(t.icon)}</span><span>${esc(t.label)}</span></button>`).join('')}</div>`);
    this.job = { files: [], v: {}, def: {}, rec };
  },
  ICON: { pdf: 'i-pdf', scan: 'i-scan', image: 'i-image', sheet: 'i-sheet', deck: 'i-deck', doc: 'i-doc', text: 'i-type', form: 'i-form', invoice: 'i-invoice', resume: 'i-resume' },
  decode: blob => createImageBitmap(blob).catch(() => { throw new Error('That picture could not be opened.'); }),
  ready() { const { def, files } = this.job; return files.length >= (def.min || 1); },

  /* ---------- 1. the files ---------- */
  choose() {
    const { def, files } = this.job, k = this.KIND[def.takes], many = def.many || def.two, list = State.files.filter(f => (def.of ? def.of(f) && !f.kept : k.of(f)) && !f.vault && !f.deletedAt).slice(0, 200), mixed = k === this.KIND.any || k === this.KIND.work;
    this.show(`
      ${this.head(def.title, def.sub)}
      ${def.two ? `<p class="tk-step">${files.length ? esc(def.two[1]) : esc(def.two[0])}</p>` : ''}
      <button class="btn btn-ghost tk-phone" data-tk="phone">${icon('i-plus')} Choose from this phone</button>
      ${def.paste ? `<button class="btn btn-quiet tk-paste" data-tk="paste">${icon('i-write')} ${esc(def.paste)}</button>` : ''}
      ${list.length ? `<p class="tk-or">Or from your files</p>${list.length > 8 ? '<input class="tk-text tk-find" type="search" placeholder="Find a file by name" aria-label="Find a file by name" autocomplete="off">' : ''}<div class="tk-files">${list.map(f => {
        const n = files.findIndex(x => x.id === f.id);
        return `<button class="rec${n >= 0 ? ' on' : ''}" data-tk="file" data-id="${f.id}"${many ? ` aria-pressed="${n >= 0}"` : ''}>
          <span class="glyph">${icon(mixed ? this.ICON[f.kind] || k.icon : k.icon)}</span>
          <span class="rec-body"><span class="t">${esc(f.name)}</span><span class="d">${esc(f.edited)} · ${humanSize(f.size)}</span></span>
          ${many ? `<span class="tk-n">${n >= 0 ? n + 1 : ''}</span>` : `<span class="go">${icon('i-chev')}</span>`}
        </button>`;
      }).join('')}</div>` : ''}
      ${def.many ? `<div class="tk-foot is-held"><button class="btn btn-primary" data-tk="next" ${this.ready() ? '' : 'disabled'}>${this.count()}</button></div>` : ''}`);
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
    if (src instanceof Blob) { blob = src; name = src.name || 'File'; } else { const rec = await Storage.get(src.id || src); blob = await Storage.blob(rec.id); name = rec.name; id = rec.id; kind = rec.kind; if (def.takes === 'any') { const p = await Share.payload(rec); blob = p.blob; name = p.filename; } }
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
    } else if (def.takes === 'image') { f.img = await this.decode(blob); f.w = f.img.width; f.h = f.img.height; }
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
  fields() { const { def } = this.job; return (typeof def.fields === 'function' ? def.fields(this.job) : def.fields || []).filter(f => !f.when || f.when(this.job.v)); },
  async setUp() {
    const { def, v } = this.job;
    const job = this.job;
    if (def.prepare) { if (def.slow) this.wait(def.title, def.slow); if (await def.prepare(job) === false || job !== this.job) return; }
    if (def.own) return def.own(job);
    for (const f of typeof def.fields === 'function' ? def.fields(this.job) : def.fields || []) if (f.id && !(f.id in v)) v[f.id] = f.value ?? (f.type === 'switch' ? false : f.options ? f.options[0][0] : '');
    if (!def.fields && !def.sample) return this.make();
    this.setting = true;
    this.show(`
      ${this.head(def.title, this.about())}
      ${def.sample ? '<div class="tk-view" id="tk-view" aria-live="polite"><div class="tk-wait"></div></div>' : ''}${def.views ? '<div class="ps-bar tk-pager" id="tk-pager" hidden></div>' : ''}
      <div id="tk-fields">${this.form()}</div>
      <div class="tk-foot is-held"><button class="btn btn-primary" data-tk="make">${esc(def.go || 'Make it')}</button></div>`);
    if (def.sample) this.look(0);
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
        case 'colour': return `<div class="tk-row"><span class="tk-label">${esc(f.label)}</span><div class="tk-chips">${f.options.map(([o, say]) => `<button class="tk-ink${o === val ? ' on' : ''}" style="--c:${o}" data-tk="set" data-k="${f.id}" data-v="${o}" aria-label="${esc(say)}" aria-pressed="${o === val}"></button>`).join('')}</div></div>`;
        case 'switch': return `<div class="opt-row"><div style="flex:1"><div class="t">${esc(f.label)}</div>${f.hint ? `<div class="d">${esc(f.hint)}</div>` : ''}</div><button class="switch${val ? ' on' : ''}" role="switch" aria-checked="${Boolean(val)}" aria-label="${esc(f.label)}" data-tk="flip" data-k="${f.id}"><i></i></button></div>`;
        case 'range': return `<div class="tk-row"><div class="tk-line">${lab}<output id="${id}-o">${esc(f.say ? f.say(val) : String(val))}</output></div><input class="range no-swipe" type="range" id="${id}" data-k="${f.id}" min="${f.min}" max="${f.max}" step="${f.step || 1}" value="${val}"></div>`;
        case 'number': return `<div class="opt-row"><div style="flex:1"><label class="t" for="${id}">${esc(f.label)}</label>${f.hint ? `<div class="d">${esc(f.hint)}</div>` : ''}</div><input class="num-input" type="number" inputmode="numeric" id="${id}" data-k="${f.id}" ${f.min !== undefined ? `min="${f.min}"` : ''} ${f.max !== undefined ? `max="${f.max}"` : ''} step="${f.step || 1}" value="${esc(String(val))}"></div>`;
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
    const job = this.job; if (!job?.def.sample) return; clearTimeout(this.timer); const turn = ++job.turn;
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
    const el = $('#tk-pager'); if (!el) return; const n = job.def.views(job), i = job.at = Math.max(0, Math.min(job.at || 0, n - 1)), say = job.def.named?.(job); el.hidden = n < 2 && !say;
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
      const got = await def.run(job.files, job.v, { say, sample: false }); if (job !== this.job || !here()) return;
      job.out = Array.isArray(got) ? { files: got } : got; if (def.takes === 'pdf' && job.out.files?.some(f => f.kind === 'pdf') && job.files.some(f => f.bytes && PdfJobs.signed(f.bytes))) job.out.note = `${job.out.note || ''} The PDF you chose is signed digitally. A changed copy does not carry that signature, so keep the first one too.`.trim(); if (def.finish) return def.finish(job); this.done();
    } catch (err) {
      console.warn(err); if (job !== this.job || !here()) return;
      this.show(`${this.head('That did not work', err.message || 'Something went wrong. Your file has not been changed.')}<div class="tk-foot">${def.fields || def.own ? '<button class="btn btn-ghost" data-tk="back">Change the settings</button>' : ''}<button class="btn btn-quiet" data-act="close-sheet">Close</button></div>`);
    }
  },
  done() {
    const { out, def } = this.job, fs = out.files || [], many = fs.length > 1, total = fs.reduce((n, f) => n + f.blob.size, 0);
    if (!fs.length) return this.show(`${this.head(def.title, out.note || 'There was nothing to do.')}<div class="tk-foot">${def.fields || def.own ? '<button class="btn btn-ghost" data-tk="back">Change the settings</button>' : ''}<button class="btn btn-quiet" data-act="close-sheet">Close</button></div>`);
    this.show(`
      ${this.head('Ready', `${many ? `${fs.length} files · ` : ''}${humanSize(total)}.${this.job.files?.some(f => !f.pasted) ? ' The file you started with is unchanged.' : ''}`)}
      ${out.note ? `<p class="tiny tk-said">${esc(out.note)}</p>` : ''}
      <div class="section" style="margin-top:var(--s4)">
        ${fs.slice(0, 5).map(f => `<div class="rec" style="cursor:default"><span class="glyph">${icon(this.ICON[f.kind] || (/^audio/.test(f.blob.type) ? 'i-play' : 'i-files'))}</span><span class="rec-body"><span class="t">${esc(f.name)}</span><span class="d">${humanSize(f.blob.size)}</span></span></div>`).join('')}
        ${fs.length > 5 ? `<p class="tiny" style="margin-top:var(--s2)">And ${fs.length - 5} more.</p>` : ''}
      </div>
      <div class="tk-foot">
        ${fs.every(f => f.kind) ? `<button class="btn btn-primary" data-tk="keep">Save ${many ? 'all of them' : 'it'} in Fylunor</button>` : ''}
        ${!many && fs[0].kind ? '<button class="btn btn-ghost" data-tk="open">Save and open it</button>' : ''}
        ${many ? '<button class="btn btn-ghost" data-tk="zip">Download as one ZIP file</button>' : `<button class="btn btn-ghost" data-tk="get">Download</button>${Share.supported ? '<button class="btn btn-ghost" data-tk="share">Share</button>' : ''}`}
        ${def.fields || def.own ? `<button class="btn btn-quiet" data-tk="back">${def.own ? 'Go back' : 'Change the settings'}</button>` : ''}
      </div>`);
  },
  async keep(open) {
    const { out, files } = this.job, from = files[0]?.id && State.files.find(f => f.id === files[0].id); let rec;
    for (const f of out.files) if (f.bring) rec = (await bringIn(new File([f.blob], f.name, { type: f.blob.type }))).rec; else rec = await Storage.save({ name: f.name, kind: f.kind, bucket: 'recent', folderId: from?.folderId ?? null, ...(f.props ? { props: f.props } : {}) }, f.content ?? f.blob);
    Sheet.close(); await Workspace.reload(); App.refresh();
    if (open && rec) return Editor.open(rec.kind, rec.id);
    toast(out.files.length === 1 ? `Saved ${out.files[0].name}` : `Saved ${out.files.length} files`);
  },

  /* ---------- the sheet ---------- */
  wait(title, text) { this.show(`${this.head(title, text)}<div class="ocr-bar" style="margin-top:var(--s5)"><i style="width:40%"></i></div>`); },
  head: (title, sub) => `<h2 id="sheet-title">${esc(title)}</h2><p class="sheet-sub">${esc(sub || '')}</p>`,
  show(html) {
    Sheet.open(`<div id="tk">${html}</div>`);
    const el = $('#tk');
    el.addEventListener('click', e => { const b = e.target.closest('[data-tk]'); if (b && !b.disabled) this.act(b.dataset.tk, b).catch(err => { console.warn(err); toast(err.message || 'That did not work'); }); });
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
        const got = await pickFile(def.accept || this.KIND[def.takes].accept, Boolean(def.many)); let bad = '';
        if (def.then) { if (!got) return; const r = await bringIn(got); await Workspace.reload(); App.refresh(); if (!r.rec || !(def.of?.(State.files.find(f => f.id === r.rec.id) || r.rec) ?? true)) return toast(r.note || 'That kind of file cannot be used here'); return def.then(await Storage.get(r.rec.id)); }
        for (const f of [got].flat().filter(Boolean)) try { await this.take(f); } catch (err) { bad = err.message; }
        if (bad) toast(bad); if (!files.length) return $('#tk') ? undefined : this.choose(); return def.two && files.length < 2 ? this.choose() : this.ready() ? this.setUp() : this.choose();
      }
      case 'file': {
        if (def.then) return def.then(await Storage.get(b.dataset.id));
        const at = files.findIndex(f => f.id === b.dataset.id);
        if (def.many && at >= 0) files.splice(at, 1); else { b.classList.add('is-busy'); if (await this.take(b.dataset.id) === false) return this.choose(); }
        if (!def.many && this.ready()) return this.setUp(); if (!def.many) return this.choose();
        if (!$('#tk .tk-files')) return this.choose();       // a password was asked for in between
        for (const r of $$('#tk [data-tk="file"]')) { const n = files.findIndex(f => f.id === r.dataset.id); r.classList.toggle('on', n >= 0); r.classList.remove('is-busy'); r.setAttribute('aria-pressed', n >= 0); r.querySelector('.tk-n').textContent = n >= 0 ? n + 1 : ''; }
        const go = $('#tk [data-tk="next"]'); go.disabled = !this.ready(); go.textContent = this.count(); return;
      }
      case 'next': return this.setUp();
      case 'own': return def.act?.(this.job, b.dataset.o, b);
      case 'more': return this.choose();
      case 'paste': {
        this.show(`${this.head(def.paste, 'They are used only here, and not kept.')}<textarea class="tk-text" id="tk-paste" rows="10" style="margin-top:var(--s4)" aria-label="The words"></textarea><div class="tk-foot"><button class="btn btn-primary" data-tk="pasted">Use these words</button></div>`);
        return void setTimeout(() => $('#tk-paste')?.focus(), 80);
      }
      case 'pasted': { const t = $('#tk-paste').value; if (!t.trim()) return toast('Paste or type some words first'); files.push(Work.typed(t, files.length ? 'Pasted words 2' : 'Pasted words')); return this.ready() ? this.setUp() : this.choose(); }
      case 'sort': if (b.dataset.v === 'turn') files.reverse(); else files.sort((x, y) => x.name.localeCompare(y.name, undefined, { numeric: true })); this.redraw(); return this.look(60);
      case 'drop': files.splice(i, 1); if (!this.ready()) return this.choose(); def.changed?.(this.job, 'files'); this.redraw(); { const s = $('#tk .sheet-sub'); if (s) s.textContent = this.about(); } return this.look(60);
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
