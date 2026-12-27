/* Fylunor — tickets with codes, and the check at the door.
 *
 * Every ticket has a code of its own made by chance, so nobody can work out
 * another one. The list made with them is what the door check reads: a code is
 * let in the first time and refused the second. Who came in is kept on this
 * phone under the codes alone, without names, so a call or a flat battery in
 * the middle loses nothing.
 */
const Tickets = {
  INKS: [['#0B6157', 'Green'], ['#1E3A8A', 'Blue'], ['#9F1239', 'Red'], ['#1F2937', 'Black'], ['#6D28D9', 'Purple']], ABC: 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', PER: { 4: 4, 5: 5, 8: 4 },
  /** Eight letters and numbers, none of which look alike. */
  chance(used) { for (;;) { const b = crypto.getRandomValues(new Uint8Array(24)), s = [...b].filter(x => x < 248).slice(0, 8).map(x => this.ABC[x % 31]).join(''); if (s.length === 8 && !used.has(s)) { used.add(s); return s; } } },
  names: v => String(v.names || '').split('\n').map(s => s.trim()).filter(Boolean),
  many(v) { return Math.max(1, Math.min(2000, v.who === 'names' ? this.names(v).length || 1 : Math.round(+v.n) || 1)); },
  list(v, n = this.many(v)) { const names = v.who === 'names' ? this.names(v) : [], used = new Set(), first = Math.max(0, Math.round(+v.from) || 0), wide = Math.max(3, String(first + this.many(v) - 1).length); return Array.from({ length: n }, (_, i) => ({ no: `${(v.pre || '').trim()}${String(first + i).padStart(wide, '0')}`, code: this.chance(used), name: names[i] || '' })); },
  box: (x, y, w, h) => `M${x} ${y}H${x + w}V${y + h}H${x}Z`,
  put(D, x, y, w, h, t, v) {
    const s = h / 540, small = w < 1200, stub = v.stub && !small ? 300 * s : 0, q = h - 150 * s, body = w - stub, pad = 50 * s, room = body - q - pad * 3, say = (t, y1, size, o = {}) => t && D.words.push({ t, x: x + pad, y: y + y1 * s, size: size * s, al: 'left', most: room, ...o }), ink = v.ink;
    D.paths.push({ d: Tickets.box(x, y, w, h) + Tickets.box(x + 3, y + 3, w - 6, h - 6), ink: '#B8C4C1', odd: true }, { d: Tickets.box(x, y, 20 * s, h), ink }); say(v.title?.trim() || 'Your event', 100, 74, { bold: true, ink }); let at = 205; for (const line of [v.when, v.where].map(s => s?.trim()).filter(Boolean)) { say(line, at, 42); at += 66; } if (t.name) { say(t.name, Math.max(at + 14, 345), 48, { bold: true }); } say([v.kind, v.price].map(s => s?.trim()).filter(Boolean).join(' · '), 425, 38, { ink: '#46544F' }); say(`No. ${t.no}`, 490, 36, { ink: '#46544F' });
    CodeKit.into(D, 'qr', t.code, x + body - q - pad, y + 40 * s, q, q); D.words.push({ t: `${t.code.slice(0, 4)} ${t.code.slice(4)}`, x: x + body - q / 2 - pad, y: y + h - 62 * s, size: 34 * s, al: 'center', most: q });
    if (stub) { const X = x + body; let d = ''; for (let Y = y + 10; Y < y + h - 10; Y += 26) d += Tickets.box(X, Y, 4, 13); D.paths.push({ d, ink: '#8A9A96' }); const c = X + stub / 2; for (const [t1, y1, size, bold] of [[v.title?.trim() || 'Your event', 110, 34, true], [t.no, 270, 62, true], [t.name, 370, 32, false], [t.code, 470, 30, false]]) if (t1) D.words.push({ t: t1, x: c, y: y + y1 * s, size: size * s, bold, al: 'center', most: stub - 40 * s }); }
  },
  pages(list, v, only = 0) { const per = +v.per, two = per === 8 ? 2 : 1, down = this.PER[per], m = 90, gap = 30, w = (2100 - 2 * m - (two - 1) * gap) / two, h = Math.min((2970 - 2 * m - (down - 1) * gap) / down, w * .56), out = []; for (let i = 0; i < list.length; i += per) { const D = CodeKit.page(); list.slice(i, i + per).forEach((t, k) => this.put(D, m + k % two * (w + gap), m + Math.floor(k / two) * (h + gap), w, h, t, v)); out.push(D); if (only && out.length >= only) break; } return out; }
};

const Gate = {
  KEY: 'fylunor.gate', tidy: s => String(s).normalize('NFKC').toUpperCase().replace(/[\s'-]/g, ''),
  open(job) {
    const f = job.files[0], t = SheetList.need(f), rows = SheetList.rows(f.book, t), c = SheetList.col(t, /^code$|code|ticket|pass|barcode|qr/i), col = c >= 0 ? c : +CodeKit.codes(job), nm = SheetList.col(t, /name|guest|member|student/i), no = SheetList.col(t, /number|^no\.?$|seat|roll/i), kind = SheetList.col(t, /kind|type|class|table/i), inn = SheetList.col(t, /came in|used|entry|checked/i), all = new Map();
    for (const r of rows) { const code = CodeKit.plain(r, col).trim(), k = this.tidy(code); if (k && !all.has(k)) all.set(k, { code, k, name: nm >= 0 && nm !== col ? r.show[nm] : '', no: no >= 0 && no !== col ? r.show[no] : '', kind: kind >= 0 && kind !== col ? r.show[kind] : '', was: inn >= 0 && inn !== col ? r.show[inn] : '', row: r }); } if (!all.size) throw new Error('There are no codes in this list.');
    let h = 5381; for (const k of all.keys()) for (let i = 0; i < k.length; i++) h = (h * 33 ^ k.charCodeAt(i)) >>> 0; job.gate = { t, all, id: `${h.toString(36)}-${all.size}`, used: new Map(), last: [], from: t.names[col] }; for (const x of all.values()) if (x.was) job.gate.used.set(x.k, x.was); const old = this.kept()[job.gate.id]; if (old) { for (const [k, at] of Object.entries(old.used)) if (all.has(k)) { job.gate.used.set(k, at); job.gate.last.unshift(k); } job.gate.back = Object.keys(old.used).length; }
  },
  kept() { try { return JSON.parse(localStorage.getItem(this.KEY)) || {}; } catch { return {}; } },
  /** The last five lists only. */
  keep(g) { const all = this.kept(); all[g.id] = { at: Date.now(), used: Object.fromEntries([...g.used].filter(([, v]) => typeof v === 'number')) }; const few = Object.fromEntries(Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, 5)); try { localStorage.setItem(this.KEY, JSON.stringify(few)); return true; } catch { return false; } },
  time: at => typeof at === 'number' ? new Date(at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : String(at),
  ago(at) { if (typeof at !== 'number') return `Came in: ${at}`; const s = Math.round((Date.now() - at) / 1000); return s < 60 ? `Came in ${PdfJobs.s(Math.max(1, s), 'second')} ago` : s < 3600 ? `Came in ${PdfJobs.s(Math.round(s / 60), 'minute')} ago, at ${this.time(at)}` : `Came in at ${this.time(at)}, ${new Date(at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`; },
  /** @returns { tone, head, more } and lets the ticket in when it may */
  see(g, text) { const k = this.tidy(text), x = g.all.get(k), who = x ? [x.name, x.kind, x.no && `No. ${x.no}`].filter(Boolean).join(' · ') || x.code : ''; if (!x) return { tone: 'no', head: 'Not on the list', more: String(text).slice(0, 80) }; const at = g.used.get(k); if (at !== undefined) return { tone: 'twice', head: 'Already used', more: `${who}. ${this.ago(at)}` }; g.used.set(k, Date.now()); g.last.unshift(k); return { tone: 'ok', head: 'Come in', more: who, kept: this.keep(g) }; }
};

ToolKit.add({
  'code-tickets': {
    title: 'Tickets with codes', sub: 'Numbered tickets, each with a code that lets one person in once.', takes: 'none', sample: 1, go: 'Make the tickets',
    fields: () => [{ id: 'title', type: 'text', label: 'Event', placeholder: 'Annual day' }, { id: 'when', type: 'text', label: 'Day and time', placeholder: 'Saturday 16 January, 6 pm' }, { id: 'where', type: 'text', label: 'Place', placeholder: 'Town hall, Guntur' }, { id: 'who', type: 'pick', label: 'Tickets', options: [['n', 'So many'], ['names', 'One for each name']] }, { id: 'n', type: 'number', label: 'How many', min: 1, max: 2000, value: 50, when: v => v.who === 'n' }, { id: 'names', type: 'area', label: 'Names, one on each line', rows: 5, when: v => v.who === 'names' }, { id: 'kind', type: 'text', label: 'Kind', placeholder: 'General' }, { id: 'price', type: 'text', label: 'Price', placeholder: '₹200' }, { id: 'pre', type: 'text', label: 'Before the number', placeholder: 'A-' }, { id: 'from', type: 'number', label: 'First number', min: 0, max: 999999, value: 1 }, { id: 'ink', type: 'colour', label: 'Colour', options: Tickets.INKS }, { id: 'per', type: 'pick', label: 'On each page', options: [['5', '5'], ['4', '4'], ['8', '8']] }, { id: 'stub', type: 'switch', label: 'A part to tear off', value: true, when: v => v.per !== '8' }, { type: 'note', label: 'You also get a list of the codes. “Check tickets” uses it at the door, so keep that file and do not share it.' }],
    async show(job) { return CodeMake.paint(Tickets.pages(Tickets.list(job.v, Math.min(8, Tickets.many(job.v))), job.v, 1)[0], 760); },
    async run(_, v, { say }) { if (!v.title?.trim()) throw new Error('Type the name of the event.'); if (v.who === 'names' && !Tickets.names(v).length) throw new Error('Type at least one name.'); const list = Tickets.list(v), pages = Tickets.pages(list, v), name = v.title.trim().replace(/[\\/:*?"<>|]/g, ' ').slice(0, 60); await say(`Drawing ${PdfJobs.s(pages.length, 'page')}`, .4); const pdf = await CodeKit.pdf(pages, `${name}, tickets`), rows = [['Number', 'Code', 'Name', 'Kind', 'Came in'], ...list.map(t => [`'${t.no}`, t.code, t.name && `'${t.name}`, (v.kind || '').trim(), ''])]; return { files: [pdf, FileTools.sheet(`${name}, ticket list`, Work.grid(rows, 'Tickets'))], folder: `${name}, tickets`, note: `${PdfJobs.s(list.length, 'ticket')} on ${PdfJobs.s(pages.length, 'page')}, and the list for the door. Making them again gives new codes, so print and check from the same go.` }; }
  },

  'code-gate': {
    title: 'Check tickets', sub: 'At the door: the first time a code is let in, the second time it is refused.', takes: 'sheet', one: true, rest: () => CodeCam.stop(),
    async own(job) {
      if (!job.gate) { Gate.open(job); if (job.gate.back) toast(`Going on from before: ${job.gate.back} already came in`); }
      ToolKit.show(`${ToolKit.head(this.title, `${job.gate.all.size} codes, from the column “${job.gate.from}”`)}${CodeCam.html('Point the camera at a ticket')}<div class="cg-now" id="cg-now" role="status" aria-live="assertive"></div><p class="cq-sum" id="cg-sum"></p><div class="cq-pair"><button type="button" class="btn btn-ghost" data-tk="own" data-o="type">${icon('i-write')} Type a code</button><button type="button" class="btn btn-ghost" data-tk="own" data-o="find">${icon('i-search')} Find a name</button></div><div id="cq-list"></div><p class="tk-hint">It works without internet. Use one phone for one list: two phones do not know what the other let in.</p>`);
      this.list(job); this.card(job); await CodeCam.start(async (c, fresh) => { if (fresh) this.seen(job, c.text); });
    },
    card(job) { const el = $('#cg-now'), r = job.now; if (!el) return; el.hidden = !r; if (r) { el.dataset.tone = r.tone; el.innerHTML = `${icon(r.tone === 'ok' ? 'i-check' : r.tone === 'twice' ? 'i-warn' : 'i-close')}<div><b>${esc(r.head)}</b><span>${esc(r.more)}</span></div>`; } },
    seen(job, text) { const g = job.gate, k = Gate.tidy(text); if (job.held === k && Date.now() - job.heldAt < 5000) { job.heldAt = Date.now(); return; } job.held = k; job.heldAt = Date.now(); job.now = Gate.see(g, text); CodeCam.beep(job.now.tone === 'ok'); CodeCam.say(job.now.head, job.now.tone === 'ok' ? 'ok' : 'warn'); if (job.now.kept === false && !job.told) { job.told = true; toast('This phone is full. Save the list before you close this.'); } this.card(job); this.list(job); },
    list(job) { const g = job.gate, el = $('#cq-list'); if (!el) return; $('#cg-sum').innerHTML = `<b>${g.used.size}</b> came in, <b>${g.all.size - g.used.size}</b> still to come`; el.innerHTML = `${g.last.slice(0, 30).map(k => { const x = g.all.get(k); return `<div class="cq-item"><span class="cq-name"><b>${esc(x.name || x.no || x.code)}</b><span>${esc([x.name && x.no, x.kind, Gate.time(g.used.get(k))].filter(Boolean).join(' · '))}</span></span><span class="cq-nums"><button type="button" data-tk="own" data-o="out" data-k="${esc(k)}" aria-label="Take back: ${esc(x.name || x.no || x.code)}">${icon('i-undo')}</button></span></div>`; }).join('')}<div class="tk-foot"><button type="button" class="btn btn-primary btn-block" data-tk="own" data-o="sheet">Save the list</button></div>`; },
    async act(job, o, b) {
      if (CodeCam.press(o, b)) return; const g = job.gate;
      if (o === 'type') { const t = await Dialog.ask({ title: 'Type the code', message: 'It is printed under the picture of the code.', ok: 'Check it' }); await this.own(job); if (t?.trim()) { job.held = ''; this.seen(job, t.trim()); } return; }
      if (o === 'find') { const t = await Dialog.ask({ title: 'Find a name', message: 'A name, or the number on the ticket.', ok: 'Find' }); if (!t?.trim()) return this.own(job); const q = SheetList.key(t), L = [...g.all.values()].filter(x => SheetList.key(`${x.name} ${x.no}`).includes(q)).slice(0, 12); if (!L.length) { toast('Nobody like that is on the list'); return this.own(job); } const k = await Dialog.choose({ title: 'Who is it?', options: L.map(x => ({ value: x.k, label: x.name || x.no || x.code, icon: g.used.has(x.k) ? 'i-warn' : 'i-people', detail: g.used.has(x.k) ? Gate.ago(g.used.get(x.k)) : [x.name && x.no && `No. ${x.no}`, x.kind].filter(Boolean).join(' · ') })) }); await this.own(job); if (k) { job.held = ''; this.seen(job, g.all.get(k).code); } return; }
      if (o === 'out') { const x = g.all.get(b.dataset.k); if (await Dialog.confirm({ title: 'Take this one back?', message: `${x.name || x.no || x.code} can then come in again.`, ok: 'Take it back' })) { g.used.delete(x.k); g.last = g.last.filter(k => k !== x.k); Gate.keep(g); job.now = null; job.held = ''; } return this.own(job); }
      if (o === 'sheet') {
        CodeCam.stop(); const f = job.files[0], { t } = g, book = { ...f.book, sheets: f.book.sheets.map(s => ({ ...s, cells: { ...s.cells }, style: { ...s.style }, width: { ...s.width } })) }, s = book.sheets[t.i]; let c = t.names.findIndex(n => /came in/i.test(n)); if (c < 0) { c = t.c1 + 1 - t.c0; if (t.head) { s.cells[refOf(t.c0 + c, t.r0)] = 'Came in'; s.style[refOf(t.c0 + c, t.r0)] = { ...(s.style[refOf(t.c0, t.r0)] || {}) }; } } s.width[colName(t.c0 + c)] = 170;
        for (const x of g.all.values()) { const at = g.used.get(x.k), k = refOf(t.c0 + c, x.row.r); if (at === undefined) delete s.cells[k]; else if (typeof at === 'number') { const d = new Date(at); s.cells[k] = `'${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}, ${Gate.time(at)}`; } }
        job.out = { files: [FileTools.sheet(`${ToolKit.base(f.name)}, who came in`, book)], note: `${g.used.size} of ${g.all.size} came in.` }; return ToolKit.done();
      }
    }
  }
});
