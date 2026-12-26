/* Fylunor — several PDF jobs in one go: straighten, then number the pages, then
 * make it smaller. A list of jobs is made once, can be kept under a name, and is
 * done to one PDF or to many.
 *
 * Every job on the list is a tool of its own (js/toolkit.js), with the same choices
 * and the same picture, so nothing is written twice here. What one job makes is
 * handed to the next. A job that finds nothing to do hands on what it was given.
 */
const PdfSteps = {
  /** Tools that take a PDF and give one PDF back, in the order people usually need them. */
  CAN: ['pdf-turn', 'pdf-straight', 'pdf-clean', 'pdf-halve', 'pdf-crop', 'pdf-blank-off', 'pdf-same', 'pdf-ocr', 'pdf-hidden', 'pdf-strip', 'pdf-highlight', 'pdf-size', 'pdf-margin', 'pdf-order', 'pdf-blank-add', 'pdf-bookmarks', 'pdf-header', 'pdf-bates', 'pdf-water', 'pdf-stamp', 'pdf-colours', 'pdf-flat', 'pdf-nup', 'pdf-booklet', 'pdf-long', 'pdf-compress', 'pdf-protect'],
  READY: [
    { name: 'Tidy a scan', steps: [{ id: 'pdf-turn', v: { how: 'find' } }, { id: 'pdf-straight', v: { how: 'auto', which: 'all' } }, { id: 'pdf-blank-off', v: { how: 'speck' } }, { id: 'pdf-compress', v: { how: 'good' } }] },
    { name: 'Ready to send', steps: [{ id: 'pdf-hidden', v: { facts: true, notes: true, files: true, layers: true, scripts: true, old: true } }, { id: 'pdf-flat', v: {} }, { id: 'pdf-compress', v: { how: 'good' } }] },
    { name: 'Ready to print', steps: [{ id: 'pdf-size', v: { paper: 'a4' } }, { id: 'pdf-colours', v: {} }, { id: 'pdf-header', v: {} }] }
  ],
  MOST: 12,
  /* What is different for pictures is here, so js/pictools.js can have a list of its own. */
  KEY: 'pdfSteps', LOCK: 'pdf-protect', END: /^pdf-(compress|protect)$/, NUMS: 'pdf-bates', ICON: 'i-pdf',
  /** Slow, or of no use to the picture of a later job. */
  SKIP: /^pdf-(ocr|clean|compress|protect|turn)$/,

  label: id => TOOL_CATEGORIES.flatMap(c => c.tools).find(t => t.id === id)?.label || ToolKit.T[id].title,
  icon: id => TOOL_CATEGORIES.flatMap(c => c.tools).find(t => t.id === id)?.icon || 'i-files',
  open: id => ToolKit.T[id] && (!ToolKit.T[id].pro || State.can(ToolKit.T[id].pro)),
  kept() { return State.data[this.KEY] || []; },
  /** Everything a job needs that was not chosen, as its own sheet would start. */
  filled(job, s) {
    const one = { id: s.id, def: ToolKit.T[s.id], files: [job.files[0]], v: { ...s.v }, inside: job }; let list = [];
    try { list = ToolKit.every(one); for (const f of list) if (f.id && !(f.id in one.v)) one.v[f.id] = f.value ?? (f.type === 'switch' ? false : f.options ? f.options[0][0] : ''); list = ToolKit.every(one); } catch { /* it needs to look into the file first: its own sheet does that */ }
    return { v: one.v, list };
  },
  /** What was chosen, in a few words. */
  say(job, s) {
    if (this.wants(s)) return s.id === 'pdf-protect' ? 'Tap to type the password' : 'Tap to choose the picture again';
    const { v, list } = this.filled(job, s), out = [];
    for (const f of list) { if (!f.id || !f.label || (f.when && !f.when(v)) || out.length > 2) continue; const x = v[f.id]; if (f.type === 'pick') { const o = f.options.find(o => String(o[0]) === String(x)); if (o && x !== '' && (f.id !== 'which' || x !== 'all')) out.push(f.id === 'which' ? `pages: ${o[1].toLowerCase()}` : o[1]); } else if (f.type === 'number' && f.when && x) out.push(String(x)); else if (/^(text|area)$/.test(f.type) && x && !/pw|pass/.test(f.id)) out.push(`“${String(x).slice(0, 24)}”`); }
    return out.join(' · ') || 'As it is set';
  },
  /** A password or a picture is never kept with a list, so it has to be given again. */
  wants: s => (s.id === 'pdf-protect' && !s.v.pw) || Boolean(s.lost),
  /** A lock is the last thing done, or the jobs after it could not open the file. */
  /** Making it smaller and locking it come at the end, so a new job goes in before them. */
  place(list, id) { let n = list.length; if (!this.END.test(id)) while (n && this.END.test(list[n - 1].id)) n--; return n; },
  sort(list) { list.sort((a, b) => (a.id === 'pdf-protect') - (b.id === 'pdf-protect')); return list; },

  /* ---------- the list ---------- */
  draw(job) {
    const n = job.files.length, st = job.steps ||= [], mine = this.kept(), stop = st.some(s => this.wants(s));
    ToolKit.show(`${ToolKit.head('Several jobs at once', n === 1 ? ToolKit.about() : `${ToolKit.about()}. Every job is done to all of them.`)}
      ${!st.length ? `<p class="tk-or">Start with a ready list</p><div class="tk-chips">${this.READY.map((r, i) => `<button class="chip" data-tk="own" data-o="ready" data-i="${i}">${esc(r.name)}</button>`).join('')}</div>${mine.length ? `<p class="tk-or">Your lists</p><div class="tk-order">${mine.map((r, i) => `<div class="tk-item st-mine"><button class="st-open" data-tk="own" data-o="mine" data-i="${i}"><span class="tk-name">${esc(r.name)}</span><small>${PdfJobs.s(r.steps.length, 'job')}</small></button><button data-tk="own" data-o="forget" data-i="${i}" aria-label="Delete the list ${esc(r.name)}">${icon('i-trash')}</button></div>`).join('')}</div>` : ''}<p class="tk-or">Or build your own</p>`
        : `<p class="tk-or">Done in this order</p><div class="tk-order">${st.map((s, i) => `<div class="tk-item st-row${this.wants(s) ? ' is-short' : ''}"><span class="tk-n">${i + 1}</span><button class="st-open" data-tk="own" data-o="edit" data-i="${i}" aria-label="Change ${esc(this.label(s.id))}"><span class="tk-name">${esc(this.label(s.id))}</span><small>${esc(this.say(job, s))}</small></button>
          <button data-tk="own" data-o="up" data-i="${i}" ${i && s.id !== 'pdf-protect' ? '' : 'disabled'} aria-label="Do it earlier">${icon('i-up')}</button><button data-tk="own" data-o="down" data-i="${i}" ${i < st.length - 1 && st[i + 1].id !== 'pdf-protect' ? '' : 'disabled'} aria-label="Do it later">${icon('i-down')}</button><button data-tk="own" data-o="off" data-i="${i}" aria-label="Take ${esc(this.label(s.id))} off the list">${icon('i-close')}</button></div>`).join('')}</div>`}
      <button class="btn btn-ghost tk-phone" data-tk="own" data-o="add" ${st.length >= this.MOST ? 'disabled' : ''}>${icon('i-plus')} Add a job</button>
      ${st.length > 1 ? `<button class="btn btn-quiet tk-paste" data-tk="own" data-o="keep">${icon('i-star')} Keep this list</button>` : ''}
      <div class="tk-foot is-held"><button class="btn btn-primary" data-tk="make" ${st.length && !stop ? '' : 'disabled'}>${!st.length ? 'Add a job first' : stop ? 'One job is not ready' : `Do ${PdfJobs.s(st.length, 'job')}${n > 1 ? ` to ${n} files` : ''}`}</button></div>`);
  },
  pick(job) {
    const have = new Set(this.CAN);
    ToolKit.show(`${ToolKit.head('Add a job', 'Each one is done to what the job before it made.')}<button class="tk-up" data-tk="own" data-o="list">${icon('i-chev')}<span>Back to the list of jobs</span></button>${TOOL_CATEGORIES.map(c => { const on = c.tools.filter(t => have.has(t.id)); return on.length ? `<p class="tk-or">${esc(c.label)}</p><div class="create-grid">${on.map(t => `<button class="create-item" data-tk="own" data-o="new" data-k="${t.id}"><span class="glyph">${icon(t.icon)}</span><span>${esc(t.label)}${this.open(t.id) ? '' : ' · Pro'}</span></button>`).join('')}</div>` : ''; }).join('')}`);
  },
  async act(job, o, b) {
    const i = +b.dataset.i, st = job.steps;
    switch (o) {
      case 'list': return this.draw(job);
      case 'add': return this.pick(job);
      case 'new': { const id = b.dataset.k; if (!this.open(id)) return Sheets.upgrade(ToolKit.T[id].pro); b.classList.add('is-busy'); return this.set(job, id, -1); }
      case 'edit': return this.set(job, st[i].id, i);
      case 'up': case 'down': { const j = o === 'up' ? i - 1 : i + 1; [st[i], st[j]] = [st[j], st[i]]; return this.draw(job); }
      case 'off': st.splice(i, 1); return this.draw(job);
      case 'ready': case 'mine': {
        const all = structuredClone((o === 'ready' ? this.READY : this.kept())[i].steps), list = all.filter(s => this.open(s.id)); job.steps = this.sort(list); for (const s of list) s.v = this.filled(job, s).v; this.draw(job);
        if (list.length < all.length) toast(`${PdfJobs.s(all.length - list.length, 'job')} left out: part of Pro`); return;
      }
      case 'keep': {
        const name = await Dialog.ask({ title: 'Name this list', message: 'The jobs and their settings are kept. Passwords and pictures are not.', placeholder: 'Monthly report', ok: 'Keep it' }); ToolKit.job = job; if (name?.trim()) { this.save(name.trim().slice(0, 60), st); toast('Kept. It is here the next time you open this tool.'); } return this.draw(job);
      }
      case 'forget': {
        const r = this.kept()[i], yes = await Dialog.confirm({ title: `Delete “${r.name}”?`, message: 'Only this list of jobs goes. Your files are not touched.', ok: 'Delete the list', danger: true }); ToolKit.job = job; if (yes) State.set({ [this.KEY]: this.kept().filter(x => x !== r) }); return this.draw(job);
      }
    }
  },
  save(name, st) {
    const steps = st.map(s => { const v = {}; let lost = false; for (const [k, x] of Object.entries(s.v)) if (/^(pw|pass)/.test(k)) continue; else if (x && typeof x === 'object') lost = true; else if (x !== undefined) v[k] = x; return { id: s.id, v, ...(lost ? { lost } : {}) }; });
    State.set({ [this.KEY]: [{ name, steps }, ...this.kept().filter(r => r.name !== name)].slice(0, 20) });
  },

  /* ---------- one job's own choices ---------- */
  /** Opens the tool itself, looking at the first file as the jobs before it leave it. */
  async set(job, id, at) {
    const def = ToolKit.T[id], n = at < 0 ? this.place(job.steps, id) : at, s = job.steps[at]; let f = job.files[0];
    if (job.steps.slice(0, n).some(x => !this.SKIP.test(x.id) && !this.wants(x))) {
      ToolKit.wait(this.label(id), 'Getting the first file ready'); const here = Sheet.still();
      f = await this.upTo(job, n).catch(err => { console.warn(err); return job.files[0]; }); if (!here() || ToolKit.job !== job) return;
    }
    ToolKit.job = { id, def, files: [{ ...f, laid: undefined, cut: undefined, tiny: undefined }], v: s ? { ...s.v } : {}, turn: 0, inside: job, step: s || null, lasted: Boolean(s) };
    try { await ToolKit.setUp(); } catch (err) { ToolKit.shut(ToolKit.job); ToolKit.job = job; this.draw(job); throw err; }
  },
  async upTo(job, n) { let f = job.files[0]; for (const s of job.steps.slice(0, n)) if (!this.SKIP.test(s.id) && !this.wants(s)) { const got = await ToolKit.alone(job, s.id, f, s.v, { sample: false, say() {} }); if (got?.files?.[0]) f = await this.next(got.files[0], job.files[0]); } return f; },
  put(one) {
    const job = one.inside, s = { id: one.id, v: { ...one.v } }; if (one.id === 'pdf-protect' && String(s.v.pw || '').length < 4) return toast('Type a password of at least 4 letters or numbers');
    ToolKit.shut(one); if (one.step) job.steps[job.steps.indexOf(one.step)] = s; else job.steps.splice(this.place(job.steps, s.id), 0, s); this.sort(job.steps); ToolKit.job = job; this.draw(job);
  },
  last: (x, locked) => ({ ...PdfDraw.pdf(x.made.blob, `${ToolKit.base(x.was.name)} done.pdf`), blob: x.made.blob, locked }),
  /** What a job made, as the next one wants it. */
  async next(made) { const bytes = new Uint8Array(await made.blob.arrayBuffer()), doc = await PdfMark.load(bytes); return { name: made.name, blob: made.blob, bytes, doc, pages: doc.getPageCount(), kind: 'pdf', id: null }; },

  /* ---------- doing them ---------- */
  async run(files, { say }) {
    const job = ToolKit.job, st = job.steps, here = Sheet.still(), all = files.map((f, i) => ({ f: Object.assign(f, { nth: i }), was: f, made: null, did: 0, bad: '' })), empty = new Map(), gone = () => ({ files: [] }); let left = 0;
    for (const [i, s] of st.entries()) {
      const name = this.label(s.id), live = all.filter(x => !x.bad), at = (k, p = 0) => (i + (k + Math.min(1, p)) / Math.max(1, live.length)) / st.length, tell = (x, t) => `Job ${i + 1} of ${st.length}, ${name}${files.length > 1 ? `: ${x.was.name}` : t ? `: ${t}` : ''}`;
      // These numbers run on from file to file, so all the files go through together.
      if (s.id === this.NUMS && live.length > 1) {
        const one = { id: s.id, def: ToolKit.T[s.id], files: live.map(x => x.f), v: { ...s.v, names: false }, turn: 0 }; ToolKit.job = one;
        try { const got = await one.def.run(one.files, one.v, { sample: false, say: async t => { await say(tell(live[0], t), at(0)); } }); if (ToolKit.job !== one || !here()) return gone(); for (const [k, x] of live.entries()) { x.made = got.files[k]; x.f = await this.next(x.made); x.did++; } } finally { if (ToolKit.job === one) ToolKit.job = job; } continue;
      }
      this.fine?.(i < st.length - 1); for (const [k, x] of live.entries()) {
        await say(tell(x), at(k));
        try {
          const got = await ToolKit.alone(job, s.id, x.f, s.v, { sample: false, say: (t, p) => say(tell(x, t), at(k, p)) }, here); if (!got) return gone(); const made = got.files?.[0];
          if (/free plan/.test(got.note || '')) left++; if (!made) { empty.set(name, [...(empty.get(name) || []), x.was.name]); continue; }
          x.made = made; x.did++; if (s.id !== this.LOCK && i < st.length - 1) x.f = { ...await this.next(made, x.was), nth: x.f.nth };
        } catch (err) { console.warn(err); x.bad = `${x.was.name} stopped at job ${i + 1}, ${name}: ${err.message}`; }
      }
    }
    const good = all.filter(x => !x.bad && x.did), locked = st.at(-1)?.id === 'pdf-protect', note = [`${PdfJobs.s(st.length, 'job')} done to ${good.length === files.length ? PdfJobs.s(files.length, 'file') : `${good.length} of ${files.length} files`}.`];
    for (const [name, who] of empty) note.push(files.length > 1 && who.length < files.length ? `${name}: nothing to do in ${PdfJobs.s(who.length, 'file')}.` : `${name}: there was nothing to do.`);
    note.push(...all.filter(x => x.bad).map(x => x.bad)); if (left) note.push(`Some scanned pages were not read: the free plan reads ${State.limit('ocrPages')} at a time.`); if (locked && good.length) note.push('The password opens each file. Send it in a different way from the file.');
    return { files: good.map(x => this.last(x, locked)), note: note.join(' ') };
  }
};

ToolKit.add({
  'pdf-steps': {
    title: 'Several jobs at once', sub: 'Make a list of jobs, and do them all to one PDF or to many.', takes: 'pdf', many: true, sample: 0, one: true, steps: PdfSteps,
    own: job => PdfSteps.draw(job), act: (job, o, b) => PdfSteps.act(job, o, b), run: (files, v, ctx) => PdfSteps.run(files, ctx)
  }
});
