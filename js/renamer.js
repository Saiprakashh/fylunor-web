/* Fylunor — new names for many files at once.
 *
 * Every name is shown before anything is changed. Files that are in Fylunor get
 * the new name where they are, and each change can be taken back in Activity.
 * Files from the phone or computer are not touched: copies with the new names
 * come out. The ending (.pdf, .jpg) always stays, and two files never end up
 * with the same name.
 */
const Renamer = {
  own: f => { const r = f.id && State.files.find(x => x.id === f.id); return Boolean(r && !r.kept && /^(doc|sheet|invoice|resume|form|text)$/.test(r.kind)); },
  parts(f) { const m = this.own(f) ? null : /^(.+?)(\.[a-z0-9]{1,5})$/i.exec(f.name); return m && !/^\.\d+$/.test(m[2]) ? [m[1], m[2]] : [f.name, '']; },
  when(f) { const t = f.id ? State.files.find(x => x.id === f.id)?.updatedAt : f.blob?.lastModified; const d = new Date(t || Date.now()); return isNaN(d) ? new Date() : d; },
  date(d, how) { const y = d.getFullYear(), m = String(d.getMonth() + 1).padStart(2, '0'), a = String(d.getDate()).padStart(2, '0'); return how === 'dmy' ? `${a}-${m}-${y}` : how === 'say' ? PdfDraw.day(d) : `${y}-${m}-${a}`; },
  title: s => s.toLocaleLowerCase().replace(/(^|[\s([{-])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase()),
  tidy: s => s.replace(/[_]+/g, ' ').replace(/%20/g, ' ').replace(/(?<=\p{L})[.](?=\p{L}{2})/gu, ' ').replace(/^(copy of|copy)\s+/i, '').replace(/(\s*[-–]?\s*copy(\s*\(?\d+\)?)?|\s*\(copy\)|\s*\(\d{1,3}\))+$/i, '').replace(/\s{2,}/g, ' ').trim(),
  /** The first words written in a file, for a name that says what is in it. */
  async words(f) {
    if (f.first !== undefined) return f.first; f.first = '';
    try { const src = f.id ? await Work.fromApp(f) : await Work.fromPhone(f.blob instanceof File ? f.blob : new File([f.blob], f.name)); if (src && Work.can(src) && src.kind !== 'image' && !(Work.paged(src) && PdfSec.isEncrypted(src.bytes))) { const line = (src.kind === 'doc' ? DocHtml.text(await Work.html(src), false) : await Work.text(src)).split('\n').map(l => l.trim()).find(l => /[\p{L}\p{N}]{2}/u.test(l)) || ''; f.first = line.split(/\s+/).slice(0, 7).join(' ').slice(0, 60); } } catch (err) { console.warn(err); }
    return f.first;
  },
  async names(files, v) {
    const lines = v.how === 'list' ? String(v.list || '').split('\n').map(l => l.replace(/^\s*\d+[.)]\s+/, '').trim()) : null, used = new Set(), n0 = Number.isFinite(+v.from) && v.from !== '' ? +v.from : 1, re = v.how === 'find' && v.find ? new RegExp(v.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), v.exact ? 'gu' : 'giu') : null, out = [];
    // Names already in use by files that are not being renamed stay theirs.
    for (const f of State.files) if (!f.deletedAt && !files.some(x => x.id === f.id)) used.add(f.name.toLowerCase());
    for (const [i, f] of files.entries()) {
      const [base, end] = this.parts(f); let s = base;
      if (v.how === 'new') { const w = /\{words\}/i.test(v.pat) ? await this.words(f) || base : ''; const num = n => String(n).padStart(+v.wide || 1, '0'); s = String(v.pat || '').replace(/\{(name|n|date|kind|words)\}/gi, (_, k) => ({ name: base, n: num(n0 + i), date: this.date(this.when(f), v.day), kind: KIND_LABEL[f.kind || kindFromName(f.name)] || end.slice(1).toUpperCase(), words: w })[k.toLowerCase()]); if (!/\{(name|n|words)\}/i.test(v.pat || '') && files.length > 1) s += ` ${num(n0 + i)}`; }
      else if (v.how === 'find' && re) s = s.replace(re, () => v.to || ''); else if (v.how === 'add') s = `${v.before || ''}${s}${v.after || ''}`; else if (v.how === 'tidy') s = this.tidy(s); else if (lines) { s = lines[i] || base; if (end && s.toLowerCase().endsWith(end.toLowerCase())) s = s.slice(0, -end.length); }
      if (v.caps === 'title') s = this.title(s); else if (v.caps === 'low') s = s.toLocaleLowerCase(); else if (v.caps === 'up') s = s.toLocaleUpperCase(); if (v.gap) s = s.trim().replace(/\s+/g, v.gap);
      s = Work.safe(s, 120).replace(/[. ]+$/, '') || base; let name = s + end; for (let n = 2; used.has(name.toLowerCase()); n++) name = `${s} (${n})${end}`; used.add(name.toLowerCase()); out.push(name);
    }
    return out;
  }
};

ToolKit.add({
  'file-rename': {
    title: 'Rename many files', sub: 'New names for many files at once: numbers, dates, words changed, or from a list.', takes: 'any', asis: true, kept: true, many: true, sample: 1, go: 'Rename', slow: 'Renaming…',
    fields: job => [
      ...(job.files.length > 1 ? [{ id: 'order', type: 'order', label: 'Order' }] : []),
      { id: 'how', type: 'pick', label: 'What to do', options: [['new', 'Make new names'], ['find', 'Change words'], ['add', 'Add words'], ['tidy', 'Tidy up'], ['list', 'From a list']], hint: v => ({ tidy: 'Takes out underlines, “copy” and (1), (2) at the end.', list: 'One name on each line, in the order the files stand in.' })[v.how] || '' },
      { id: 'pat', type: 'text', label: 'New name', value: '{name} {n}', when: v => v.how === 'new' },
      { type: 'html', when: v => v.how === 'new', html: () => `<div class="tk-row"><div class="tk-chips">${[['name', 'Old name'], ['n', 'Number'], ['date', 'Date'], ['words', 'First words in it'], ['kind', 'Kind']].map(([k, l]) => `<button type="button" class="chip" data-tk="own" data-o="put" data-k="${k}">${icon('i-plus')} ${l}</button>`).join('')}</div></div>` },
      { id: 'from', type: 'number', label: 'Count from', value: 1, min: 0, when: v => v.how === 'new' && /\{n\}/i.test(v.pat || '') },
      { id: 'wide', type: 'pick', label: 'Numbers look like', options: [['1', '1, 2'], ['2', '01, 02'], ['3', '001, 002']], value: '2', when: v => v.how === 'new' && /\{n\}/i.test(v.pat || '') },
      { id: 'day', type: 'pick', label: 'Dates look like', options: [['ymd', '2026-12-27'], ['dmy', '27-12-2026'], ['say', '27 Dec 2026']], when: v => v.how === 'new' && /\{date\}/i.test(v.pat || '') },
      { id: 'find', type: 'text', label: 'Find', when: v => v.how === 'find' }, { id: 'to', type: 'text', label: 'Change to', placeholder: 'Leave it empty to take it out', when: v => v.how === 'find' }, { id: 'exact', type: 'switch', label: 'Capital letters must match', when: v => v.how === 'find' },
      { id: 'before', type: 'text', label: 'Before the name', when: v => v.how === 'add' }, { id: 'after', type: 'text', label: 'After the name', when: v => v.how === 'add' },
      { id: 'list', type: 'area', label: 'The names', placeholder: 'Asha Rao\nVikram Shah', when: v => v.how === 'list' },
      { id: 'caps', type: 'pick', label: 'Letters', options: [['', 'As they are'], ['title', 'Each Word'], ['low', 'all small'], ['up', 'ALL CAPITALS']] },
      { id: 'gap', type: 'pick', label: 'Between words', options: [['', 'Spaces'], ['-', 'Lines (a-b)'], ['_', 'Underlines (a_b)']] },
      { type: 'note', label: job.files.every(f => f.id) ? 'The files keep their place. Every change can be taken back in Activity.' : job.files.some(f => f.id) ? 'Files in Fylunor get the new name where they are. For the others, copies with the new names are made.' : 'Your files are not changed. Copies with the new names are made.' }
    ],
    act(job, o, b) { if (o !== 'put') return; const el = $('#tk-pat') || $('#tk [data-f="pat"]'), add = `{${b.dataset.k}}`, was = String(job.v.pat || ''), at = el?.selectionStart || was.length, after = was.slice(at); job.v.pat = was.slice(0, at) + (at && !/\s$/.test(was.slice(0, at)) ? ' ' : '') + add + (after && !/^\s/.test(after) ? ' ' : '') + after; ToolKit.redraw(); ToolKit.look(60); },
    async show(job) { const now = await Renamer.names(job.files, job.v), same = now.filter((n, i) => n === job.files[i].name).length; return Work.plain([{ head: same === now.length ? 'Nothing would change yet' : `${Work.many(now.length - same, 'new name')}` }, ...now.slice(0, 200).map((n, i) => ({ html: n === job.files[i].name ? `<span class="rn-old">${esc(n)}</span>` : `<span class="rn-old">${esc(job.files[i].name)}</span><b class="rn-new">${esc(n)}</b>` }))]); },
    async run(files, v, { say }) {
      const now = await Renamer.names(files, v), out = []; let n = 0; if (now.every((x, i) => x === files[i].name)) throw new Error('Nothing would change. Choose what to do with the names first.');
      for (const [i, f] of files.entries()) { await say(now[i], i / files.length); if (f.id) { if (now[i] !== f.name) { await Storage.patch(f.id, { name: now[i], backup: 'pending' }); f.name = now[i]; n++; } } else out.push({ name: now[i], kind: kindFromName(now[i]), blob: f.blob, ...(Formats.canRead(now[i]) ? { bring: true } : {}) }); }
      if (n) { await Workspace.reload(); App.refresh(); } return { files: out, note: [n ? `${Work.many(n, 'file')} in Fylunor renamed. To take it back, open Activity in Profile.` : '', out.length ? `${Work.many(out.length, 'copy', 'copies')} with the new names.` : ''].filter(Boolean).join(' ') };
    }
  }
});
