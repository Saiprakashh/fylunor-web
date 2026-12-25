/* Fylunor — Tools → PDF marks and safety: black out, hidden things, old headers, highlighting.
 *
 * The taking out itself is in js/pdfcut.js. These are the screens for it.
 */
ToolKit.add({
  'pdf-redact': {
    title: 'Black out words', sub: 'Names, numbers and pictures, gone for good and not just covered.', takes: 'pdf', of: f => f.kind === 'pdf' || f.kind === 'scan', sample: 0, one: true, pro: 'redact', slow: 'Opening the pages',
    INKS: [['#000000', 'Black'], ['#FFFFFF', 'White'], ['#6B7280', 'Grey']],
    prepare(job) { if (job.pages) return; Object.assign(job, { pages: new Map(), taps: new Map(), boxes: [], kinds: new Map(), asked: [], off: new Set(), at: 0, seen: 0, ink: '#000000', label: '', clean: true }); },
    own(job) {
      ToolKit.show(`${ToolKit.head(this.title, job.files[0].name)}
        <form class="ed-find bk-find" id="bk-form"><input class="tk-text" id="bk-q" type="search" placeholder="Words to black out on every page" aria-label="Words to black out on every page" autocomplete="off" enterkeyhint="search"><button type="submit" class="chip">Find</button></form>
        <div id="bk-kinds" class="tk-chips bk-kinds"></div><div id="bk-one" class="sg-panel">${this.panel(job)}</div>${PdfStage.html('tall')}
        <details class="bk-more"${job.wide ? ' open' : ''}><summary>How it should look ${icon('i-chev')}</summary><div id="bk-look">${this.look(job)}</div></details>
        <div class="tk-foot is-held"><button class="btn btn-primary" data-tk="make" id="bk-go" disabled>Nothing marked yet</button></div>`);
      $('#bk-form').onsubmit = e => { e.preventDefault(); this.ask(job, $('#bk-q').value).catch(err => toast(err.message)); }; $('.bk-more').ontoggle = e => { job.wide = e.target.open; };
      this.count(job); this.chips(job);
      PdfStage.open({ bytes: job.files[0].bytes, at: job.at, items: [], draw: i => i.box ? `<i class="bk-ink" style="--c:${job.ink}"></i>` : '', page: i => this.page(job, i), picked: i => this.tapped(job, i), moved: i => { const b = job.boxes.find(b => b.id === i.id); if (b) Object.assign(b, { x: i.x, y: i.y, w: i.w, h: i.h }); }, tap: () => { job.sel = null; PdfStage.pick(null); this.show(job); } }).catch(err => toast(err.message));
      this.search(job);
    },
    async read(job, i) { if (!job.pages.has(i)) { const f = job.files[0]; job.pdf ||= await PdfView.open(f.bytes.slice()); job.book ||= new Map(); const p = await PdfCut.page(f.doc, job.pdf, i, job.book); p.words = p.lines.flatMap((l, a) => [...l.text.matchAll(/\S+/g)].map((m, b) => { const at = l.at.slice(m.index, m.index + m[0].length).filter(Boolean); if (!at.length) return null; const x = Math.min(...at.map(b => b[0])), y = Math.min(...at.map(b => b[1])); return { id: `w${i}:${a}:${b}`, t: m[0], box: [x - .3, y, Math.max(...at.map(b => b[2])) - x + .6, Math.max(...at.map(b => b[3])) - y] }; }).filter(Boolean)); job.pages.set(i, p); } return job.pages.get(i); },
    /** Go through all the pages once, a few at a time, for the things that can be told by their shape. */
    async search(job) {
      if (job.busy || job.seen >= job.files[0].pages) return; job.busy = true; const n = job.files[0].pages;
      while (job.seen < n) { if (job !== ToolKit.job || !$('#bk-kinds')) { job.busy = false; return; } const i = job.seen; let p; try { p = await this.read(job, i); } catch (err) { console.warn(err); } if (p) for (const [k, [, re, ok]] of Object.entries(PdfCut.KINDS)) PdfCut.hits(p, re(), ok).forEach((h, q) => { if (!job.kinds.has(k)) job.kinds.set(k, []); job.kinds.get(k).push({ id: `k${k}:${i}:${q}`, page: i, ...h }); }); job.seen++; if (i % 4 === 3 || job.seen === n) { this.chips(job); await new Promise(r => setTimeout(r)); } }
      job.busy = false; this.chips(job);
    },
    chips(job) {
      const el = $('#bk-kinds'); if (!el) return; const on = job.on ||= new Set(), n = job.files[0].pages, list = Object.entries(PdfCut.KINDS).filter(([k]) => job.kinds.get(k)?.length);
      el.innerHTML = `${list.map(([k, [name]]) => `<button type="button" class="chip${on.has(k) ? ' on' : ''}" data-tk="own" data-o="kind" data-v="${k}" aria-pressed="${on.has(k)}">${name} (${job.kinds.get(k).length})</button>`).join('')}${job.asked.map((a, i) => `<button type="button" class="chip on bk-asked" data-tk="own" data-o="drop" data-v="${i}" aria-label="Take back: ${esc(a.q)}">${esc(a.q.length > 22 ? `${a.q.slice(0, 21)}…` : a.q)} (${a.hits.length}) ${icon('i-close')}</button>`).join('')}${job.seen < n ? `<span class="tk-hint" role="status">Looking for private details, page ${job.seen + 1} of ${n}</span>` : ''}`;
    },
    /** Everything that will go, whichever way it was chosen. */
    all(job) { return [...[...(job.on || [])].flatMap(k => job.kinds.get(k) || []), ...job.asked.flatMap(a => a.hits)].filter(h => !job.off.has(h.id)); },
    marks(job) {
      const out = Array.from({ length: job.files[0].pages }, () => []); for (const h of this.all(job)) out[h.page].push(...h.boxes); for (const w of job.taps.values()) out[w.page].push(w.box); for (const b of job.boxes) out[b.page].push([b.x, b.y, b.w, b.h]);
      return out.map(list => { // Neighbours on a line become one bar.
        const all = list.map(b => [...b]).sort((a, b) => a[1] - b[1] || a[0] - b[0]); for (let i = 0; i < all.length; i++) for (let k = i + 1; k < all.length;) { const a = all[i], b = all[k], same = Math.abs(a[1] - b[1]) < 1.5 && Math.abs(a[3] - b[3]) < 1.5, gap = Math.max(a[0], b[0]) - Math.min(a[0] + a[2], b[0] + b[2]); if (same && gap < a[3] * .45) { const x = Math.min(a[0], b[0]); a[2] = Math.max(a[0] + a[2], b[0] + b[2]) - x; a[0] = x; all.splice(k, 1); k = i + 1; } else k++; } return all; });
    },
    items(job, i) {
      const p = job.pages.get(i), H = this.all(job).filter(h => h.page === i), under = b => H.some(h => h.boxes.some(m => b[0] + b[2] / 2 > m[0] && b[0] + b[2] / 2 < m[0] + m[2] && b[1] + b[3] / 2 > m[1] && b[1] + b[3] / 2 < m[1] + m[3]));
      return [...(p?.words || []).filter(w => !under(w.box)).map(w => ({ id: w.id, page: i, x: w.box[0], y: w.box[1], w: w.box[2], h: w.box[3], still: true, word: w, box: job.taps.has(w.id), say: `${job.taps.has(w.id) ? 'Keep' : 'Black out'}: ${w.t}`, look: `bk-word${job.taps.has(w.id) ? ' is-out' : ''}` })),
        ...H.flatMap(h => h.boxes.map((b, k) => ({ id: `${h.id}/${k}`, page: i, x: b[0], y: b[1], w: b[2], h: b[3], still: true, hit: h, box: true, say: `Keep: ${h.text}`, look: 'bk-word is-out' }))),
        ...job.boxes.filter(b => b.page === i).map(b => ({ ...b, box: true, look: 'bk-box', say: 'A box to black out' }))];
    },
    async page(job, i) { job.at = i; const s = PdfStage.now; try { await this.read(job, i); } catch (err) { console.warn(err); } if (s !== PdfStage.now || s.at !== i) return; this.paint(job); this.show(job); },
    paint(job) { const s = PdfStage.now; if (!s) return; const top = $('#ps-view')?.scrollTop; s.items = this.items(job, s.at); s.on = job.sel || null; PdfStage.paint(); if (top) $('#ps-view').scrollTop = top; this.count(job); },
    tapped(job, i) {
      if (i.word) { if (job.taps.has(i.id)) job.taps.delete(i.id); else job.taps.set(i.id, { page: i.page, box: i.word.box }); job.sel = null; } else if (i.hit) { job.off.add(i.hit.id); job.sel = null; } else job.sel = i.id;
      this.paint(job); this.show(job);
    },
    panel(job) {
      const p = job.pages.get(job.at); if (job.reading) return `<p class="tk-hint" role="status">${esc(job.reading)}</p>`; const box = `<button type="button" class="chip" data-tk="own" data-o="box">${icon('i-plus')} Add a box</button>`;
      if (job.sel) return `<p class="tk-hint">Move the box, or pull its corner.</p><div class="tk-chips"><button type="button" class="chip" data-tk="own" data-o="unbox">${icon('i-trash')} Remove this box</button><button type="button" class="chip" data-tk="own" data-o="every">On every page</button><button type="button" class="chip" data-tk="own" data-o="done">${icon('i-check')} Done</button></div>`;
      return `<p class="tk-hint">${p?.empty ? 'This page is a picture of words. Read them first to tap them, or put a box over what should go.' : 'Tap a word to black it out, and again to keep it. Use a box for a picture or a signature.'}</p><div class="tk-chips">${p?.empty ? `<button type="button" class="chip" data-tk="own" data-o="read">${icon('i-ocr')} Read the words</button>` : ''}${box}${job.taps.size + job.boxes.length + this.all(job).length ? '<button type="button" class="chip" data-tk="own" data-o="none">Clear all</button>' : ''}</div>`;
    },
    look(job) { return `<div class="tk-row"><span class="tk-label">Colour</span><div class="tk-chips">${this.INKS.map(([c, n]) => `<button type="button" class="tk-ink${job.ink === c ? ' on' : ''}" style="--c:${c}" data-tk="own" data-o="ink" data-v="${c}" aria-label="${n}" aria-pressed="${job.ink === c}"></button>`).join('')}</div></div><div class="tk-row"><label class="tk-label" for="bk-label">Words on the bars</label><input class="tk-text" id="bk-label" data-own="label" value="${esc(job.label)}" placeholder="Nothing, or a reason like PRIVATE" maxlength="40" autocomplete="off"></div><div class="opt-row"><div style="flex:1"><div class="t">Take out hidden facts too</div><div class="d">Who made it, notes left by other programs, and files inside</div></div><button type="button" class="switch${job.clean ? ' on' : ''}" role="switch" aria-checked="${job.clean}" aria-label="Take out hidden facts too" data-tk="own" data-o="clean"><i></i></button></div>`; },
    show(job) { const el = $('#bk-one'); if (el) el.innerHTML = this.panel(job); this.count(job); },
    count(job) { const b = $('#bk-go'); if (!b) return; const m = this.marks(job), n = m.reduce((a, l) => a + l.length, 0), p = m.filter(l => l.length).length; b.disabled = !n; b.textContent = n ? `Black out ${PdfJobs.s(n, 'place')}${job.files[0].pages > 1 ? ` on ${PdfJobs.s(p, 'page')}` : ''}` : 'Nothing marked yet'; },
    typed(job, el) { if (el.dataset.own === 'label') job.label = el.value.trim(); },
    async ask(job, q) {
      q = q.trim().replace(/\s+/g, ' '); if (!q) return toast('Type the words to find'); if (job.asked.some(a => a.q.toLowerCase() === q.toLowerCase())) { for (const h of job.asked.find(a => a.q.toLowerCase() === q.toLowerCase()).hits) job.off.delete(h.id); this.paint(job); return this.show(job); }
      const re = PdfCut.words(q), hits = [], b = $('#bk-form button'); b.disabled = true; let shut = 0; try { for (let i = 0; i < job.files[0].pages; i++) { const p = await this.read(job, i); if (job !== ToolKit.job) return; if (p.empty) shut++; PdfCut.hits(p, re).forEach((h, k) => hits.push({ id: `q${job.asked.length}-${Date.now()}:${i}:${k}`, page: i, ...h })); if (i % 5 === 4) await new Promise(r => setTimeout(r)); } } finally { b.disabled = false; }
      if (!hits.length) return toast(`“${q}” was not found${shut ? `. ${PdfJobs.s(shut, 'page')} ${shut === 1 ? 'is a picture' : 'are pictures'}: read the words there first` : ''}`); job.asked.push({ q, hits }); $('#bk-q').value = ''; $('#bk-q').blur(); this.chips(job); const to = hits.some(h => h.page === job.at) ? job.at : hits[0].page; if (to !== job.at) await PdfStage.go(to); else this.paint(job); this.show(job); const h = hits.find(h => h.page === to).boxes[0]; PdfStage.see({ x: h[0], y: h[1] });
    },
    async act(job, o, el) {
      const v = el.dataset.v; if (o === 'ink') { job.ink = v; $('#bk-look').innerHTML = this.look(job); return this.paint(job); } if (o === 'clean') { job.clean = !job.clean; $('#bk-look').innerHTML = this.look(job); return; }
      if (o === 'kind') { if (job.on.has(v)) job.on.delete(v); else { job.on.add(v); for (const h of job.kinds.get(v)) job.off.delete(h.id); const first = job.kinds.get(v)[0].page; if (!job.kinds.get(v).some(h => h.page === job.at)) await PdfStage.go(first); } this.chips(job); this.paint(job); return this.show(job); }
      if (o === 'drop') { job.asked.splice(+v, 1); this.chips(job); this.paint(job); return this.show(job); }
      if (o === 'box') { const s = PdfStage.now, [x, y] = PdfStage.middle(), w = s.w * .3, h = s.h * .05, b = { id: `b${job.nth = (job.nth || 0) + 1}`, page: s.at, x: Math.max(0, x - w / 2), y: Math.max(0, y - h / 2), w, h }; job.boxes.push(b); job.sel = b.id; } if (o === 'unbox') { job.boxes = job.boxes.filter(b => b.id !== job.sel); job.sel = null; } if (o === 'done') job.sel = null;
      if (o === 'every') { const b = job.boxes.find(b => b.id === job.sel); for (let i = 0; i < job.files[0].pages; i++) if (i !== b.page) job.boxes.push({ ...b, id: `b${job.nth = (job.nth || 0) + 1}`, page: i }); job.sel = null; toast(`The box is on all ${job.files[0].pages} pages now`); }
      if (o === 'none') { job.taps.clear(); job.boxes = []; job.asked = []; job.on.clear(); job.off.clear(); job.sel = null; this.chips(job); } if (o === 'read') return this.ocr(job); this.paint(job); this.show(job);
    },
    /** Read the scanned pages, so their words can be tapped and searched. */
    async ocr(job) {
      if (job.reading) return; const f = job.files[0]; job.reading = 'Reading the words. This can take half a minute a page.'; this.show(job); let r; try { r = await PdfJobs.ocr(f, { say: async t => { job.reading = `${t}. This can take a while.`; if (job === ToolKit.job) this.show(job); } }); } catch (err) { console.warn(err); if (job === ToolKit.job) toast(err.message); } job.reading = ''; if (job !== ToolKit.job) return; if (!r?.words) { this.show(job); if (r) toast('No words could be read. Put a box over what should go.'); return; }
      f.bytes = r.bytes; f.doc = await PdfMark.load(f.bytes); if (job.pdf) PdfView.close(job.pdf); job.pdf = null; job.book = null; job.pages.clear(); job.kinds.clear(); job.seen = 0; await PdfStage.swap(f.bytes); this.search(job); toast('Read. Check each page: reading can miss a word or get one wrong.');
    },
    async run([f], v, { say }) {
      const job = ToolKit.job, marks = this.marks(job), n = marks.reduce((a, l) => a + l.length, 0); if (!n) return { files: [], note: 'Nothing was marked.' };
      const words = [...this.all(job).map(h => h.text), ...job.asked.map(a => a.q)], out = await PdfCut.apply(f.bytes, marks, { say, colour: job.ink, label: job.label, clean: job.clean, words }); await say('Looking once more', .95);
      // Said plainly where the same words are still elsewhere: the person may not have meant to leave them.
      const text = (await PdfJobs.words(out.bytes)).map(t => t.replace(/\s+/g, ' ')), left = new Set(); for (const a of job.asked) { const re = PdfCut.words(a.q); text.forEach((t, i) => { re.lastIndex = 0; if (re.test(t)) left.add(i + 1); }); }
      return { files: [PdfDraw.pdf(out.bytes, PdfDraw.name(f, 'blacked out'))], note: `${PdfJobs.s(n, 'place')} blacked out. The file was opened again and nothing can be read under the bars.${out.hidden ? ` The same words were also taken out of ${PdfJobs.s(out.hidden, 'hidden place')}.` : ''}${out.photos.length ? ` Page ${PdfJobs.span(out.photos.map(i => i + 1))} ${out.photos.length === 1 ? 'is a picture now, because that was the only sure way there.' : 'are pictures now, because that was the only sure way there.'}` : ''}${left.size ? ` You kept some of the words you searched for, on page ${PdfJobs.span([...left].sort((a, b) => a - b))}.` : ''} Look through it once before you send it.` };
    }
  },

  'pdf-hidden': {
    title: 'Remove hidden things', sub: 'What a PDF carries that you do not see on its pages.', takes: 'pdf', sample: 0, go: 'Remove what is chosen', slow: 'Looking inside the file', each: true, autoGo: 'Look and remove',
    autoFields: () => Object.entries(PdfHidden.KINDS).map(([k, name]) => ({ id: k, type: 'switch', label: name, hint: k === 'words' ? 'On a scan these are what lets you search it' : '', value: !/^(links|marks|words)$/.test(k) })),
    async auto(f, v, { say }) {
      const got = await PdfHidden.report(f.bytes), on = Object.fromEntries(Object.keys(PdfHidden.KINDS).filter(k => got[k] && v[k]).map(k => [k, true])); if (!Object.keys(on).length) return { files: [], note: 'Nothing hidden was found.' }; const r = await PdfHidden.clean(f.bytes, on, say), after = await PdfHidden.report(r.bytes), left = Object.keys(on).filter(k => after[k]);
      return { files: [PdfDraw.pdf(r.bytes, PdfDraw.name(f, 'clean'))], note: left.length ? `Something is still there: ${PdfJobs.list(left.map(k => PdfHidden.KINDS[k].toLowerCase()))}.` : `Taken out: ${PdfJobs.list(Object.keys(on).map(k => PdfHidden.KINDS[k].toLowerCase()))}.` };
    },
    async prepare(job) { job.got ||= await PdfHidden.report(job.files[0].bytes); },
    fields(job) {
      const list = Object.entries(PdfHidden.KINDS).filter(([k]) => job.got[k]); if (!list.length) return [{ type: 'note', label: 'Nothing hidden was found in this PDF.' }];
      const more = (k, r) => k === 'facts' ? r.say.join(' · ') : k === 'words' ? `“${r.say[0]}”. On a scan these are what lets you search it.` : k === 'links' ? `${PdfJobs.s(r.n, 'link')}${r.say.length ? `: ${r.say.slice(0, 3).join(', ')}` : ' inside the file'}` : k === 'marks' ? PdfJobs.s(r.n, 'bookmark') : k === 'scripts' ? 'They can run when the file is opened.' : k === 'old' ? 'Small pictures and notes for other programs' : `${r.n || r.say.length}${r.say.length ? `: ${r.say.slice(0, 4).join(', ')}` : ''}`;
      return list.map(([k, name]) => ({ id: k, type: 'switch', label: name, hint: more(k, job.got[k]).slice(0, 220), value: !/^(links|marks|words)$/.test(k) }));
    },
    async run([f], v, { say }) {
      const job = ToolKit.job, on = Object.fromEntries(Object.keys(PdfHidden.KINDS).filter(k => job.got[k] && v[k]).map(k => [k, true])), names = Object.keys(on).map(k => PdfHidden.KINDS[k].toLowerCase()); if (!names.length) return { files: [], note: 'Nothing was chosen.' }; const r = await PdfHidden.clean(f.bytes, on, say), after = await PdfHidden.report(r.bytes), left = Object.keys(on).filter(k => after[k]);
      return { files: [PdfDraw.pdf(r.bytes, PdfDraw.name(f, 'clean'))], note: left.length ? `Taken out, but something is still there: ${PdfJobs.list(left.map(k => PdfHidden.KINDS[k].toLowerCase()))}.` : `Taken out: ${PdfJobs.list(names)}. The file was looked through again and none is left.` };
    }
  },

  'pdf-strip': {
    title: 'Remove headers and watermarks', sub: 'Lines, page numbers, watermarks and logos that come back on every page.', takes: 'pdf', sample: 1, go: 'Remove what is chosen', slow: 'Looking for what comes back on every page', each: true, autoGo: 'Look and remove',
    async look(f) { const found = await PdfRepeat.find(f), said = found.some(x => x.id.startsWith('tag:')); for (const x of found) x.sure = !x.table && (said ? x.id.startsWith('tag:') : !x.id.startsWith('pic:') || found.length === 1); return found; },
    async prepare(job) { job.found ||= await this.look(job.files[0]); },
    autoFields: () => [{ id: 'how', type: 'pick', label: 'Take out', options: [['sure', 'Lines, numbers and watermarks'], ['all', 'Logos and pictures too']], hint: 'Only what comes back on page after page is taken out. Look through the result before you use it.' }],
    async auto(f, v, { say }) { const on = (await this.look(f)).filter(x => x.sure || (v.how === 'all' && !x.table)); return on.length ? { files: [PdfDraw.pdf(await PdfRepeat.take(f, on, null, say), PdfDraw.name(f, 'cleared'))], note: `Taken out: ${PdfRepeat.told(on)}.` } : { files: [], note: 'Nothing comes back on its pages.' }; },
    fields: job => job.found.length ? job.found.map((x, i) => ({ id: `r${i}`, type: 'switch', label: x.name, hint: x.say, value: x.sure })) : [{ type: 'note', label: 'Nothing was found that comes back on the pages. If a mark is part of a scanned picture, use “Black out words” with white bars.' }],
    views: job => job.files[0].pages, async show(job) { const f = job.files[0], i = job.at || 0; job.solo ||= new Map(); const out = await PdfRepeat.take(f, job.found.filter((x, k) => job.v[`r${k}`]), [i]), pdf = await PdfView.open(out); try { return (await PdfView.renderPage(pdf, i + 1, { targetWidth: 520 })).canvas; } finally { PdfView.close(pdf); } },
    async run([f], v, { say }) { const job = ToolKit.job, on = job.found.filter((x, k) => v[`r${k}`]); if (!on.length) return { files: [], note: job.found.length ? 'Nothing was chosen.' : 'Nothing was found to remove.' }; return { files: [PdfDraw.pdf(await PdfRepeat.take(f, on, null, say), PdfDraw.name(f, 'cleared'))], note: `Taken out: ${PdfRepeat.told(on)}. Look through the pages before you use it.` }; }
  },

  'pdf-highlight': {
    title: 'Highlight words', sub: 'Every place where a word is found, marked at once.', takes: 'pdf', sample: 1, go: 'Mark them', slow: 'Reading the pages', each: true,
    STYLES: [['highlight', 'Highlight'], ['underline', 'Underline'], ['strike', 'Strike out']], INKS: [['#FFE34D', 'Yellow'], ['#8CF0A6', 'Green'], ['#8FD3FF', 'Blue'], ['#FFB3D1', 'Pink'], ['#FFC27A', 'Orange']],
    async prepare(job) { if (job.pages) return; const f = job.files[0], pdf = await PdfView.open(f.bytes.slice()), book = new Map(); job.pages = []; try { for (let i = 0; i < f.pages; i++) { job.pages.push(await PdfCut.page(f.doc, pdf, i, book)); if (i % 8 === 7) await new Promise(r => setTimeout(r)); } } finally { PdfView.close(pdf); } },
    fields: job => [{ id: 'words', type: 'area', rows: 2, label: 'Words to mark', value: '', placeholder: 'rent, deposit, 30 days', hint: 'Put a comma between them. Each gets its own colour.' }, { id: 'kind', type: 'pick', label: 'Also mark', options: [['', 'Nothing else'], ...Object.entries(PdfCut.KINDS).filter(([, [, re, ok]]) => job.pages.some(p => PdfCut.hits(p, re(), ok).length)).map(([k, [n]]) => [k, n])] }, { id: 'style', type: 'pick', label: 'How', options: [['highlight', 'Highlight'], ['underline', 'Underline'], ['strike', 'Strike out']] }, { id: 'one', type: 'pick', label: 'Colour', options: [['', 'One for each word'], ['#FFE34D', 'All yellow'], ['#8CF0A6', 'All green'], ['#FFB3D1', 'All pink']], when: v => v.style === 'highlight' }, { id: 'whole', type: 'switch', label: 'Whole words only', hint: '“rent” will not mark “parent”', value: true }, { id: 'exact', type: 'switch', label: 'Capitals must match' }, ...(job.pages.every(p => p.empty) ? [{ type: 'note', label: 'This PDF is a picture of words. Use “Make searchable” first.' }] : [])],
    marks(job, v) {
      const list = [...new Set(String(v.words || '').split(/[,\n]/).map(s => s.trim()).filter(Boolean))].map(q => ({ q, re: () => PdfCut.words(q, { whole: v.whole, exact: v.exact }) })), k = v.kind && PdfCut.KINDS[v.kind]; if (k) list.push({ q: k[0], re: k[1], ok: k[2] }); const dark = { highlight: null, underline: '#C62828', strike: '#C62828' }[v.style], count = list.map(() => 0);
      const marks = job.pages.map(p => list.flatMap((x, n) => PdfCut.hits(p, x.re(), x.ok).map(h => { count[n]++; return { t: 'hl', style: v.style, c: dark || v.one || this.INKS[n % this.INKS.length][0], rects: h.boxes }; }))); return { marks, list, count };
    },
    views(job) { const { marks } = this.marks(job, job.v); job.hit = marks.map((m, i) => m.length ? i : -1).filter(i => i >= 0); return Math.max(1, job.hit.length); },
    named: job => job.hit?.length ? `Page ${job.hit[job.at || 0] + 1} (${(job.at || 0) + 1} of ${PdfJobs.s(job.hit.length, 'page')} with marks)` : 'Nothing marked yet',
    async show(job) { const f = job.files[0], i = job.hit?.[job.at || 0] ?? 0, { marks } = this.marks(job, job.v), doc = await PdfMark.load(await PdfMark.pick(f.bytes, [i])); await PdfMark.write(doc, [marks[i]]); const pdf = await PdfView.open(new Uint8Array(await PdfMark.bytes(doc))); try { return (await PdfView.renderPage(pdf, 1, { targetWidth: 520 })).canvas; } finally { PdfView.close(pdf); } },
    async run([f], v) {
      const job = ToolKit.job, { marks, list, count } = this.marks(job, v); if (!list.length) return { files: [], note: 'Type the words to mark first.' }; if (!count.some(Boolean)) return { files: [], note: `${PdfJobs.list(list.map(x => `“${x.q}”`))} ${list.length === 1 ? 'was' : 'were'} not found.` }; const doc = await PdfMark.load(f.bytes); await PdfMark.write(doc, marks);
      return { files: [PdfDraw.pdf(await PdfMark.bytes(doc), PdfDraw.name(f, 'marked'))], note: `${list.map((x, i) => `${x.q}: ${count[i] || 'not found'}`).join('. ')}. The marks can be changed or taken off in “Write on PDF”.` };
    }
  }
});

/** What comes back on page after page: headers, page numbers, watermarks, logos. */
const PdfRepeat = {
  N: s => PdfOps.lib.PDFName.of(s),
  NAMES: { Header: 'Header', Footer: 'Footer', Watermark: 'Watermark', Background: 'Background', BatesN: 'Filing numbers' },
  /** The part of a page put there by a header or watermark tool, which says so in the file. */
  tagged(doc, got) {
    const out = [], dict = a => { if (!a) return {}; const d = a.dict || [], o = {}; for (let i = 0; i + 1 < d.length; i += 2) o[d[i]?.name] = d[i + 1]?.name; return o; };
    for (const own of got.owners.values()) { const by = new Map(got.shows.filter(s => s.owner === own).map(s => [s.a, s])), P = own.res?.lookup?.(this.N('Properties')), stack = []; for (const o of own.orders || []) { if (o.op === 'BDC' || o.op === 'BMC') { let k = null; if (o.op === 'BDC' && o.args[0]?.name === 'Artifact') { const a = o.args[1], d = a?.name ? P?.lookup?.(this.N(a.name)) : null, t = d ? { Type: d.lookup(this.N('Type'))?.asString?.().slice(1), Subtype: d.lookup(this.N('Subtype'))?.asString?.().slice(1) } : dict(a); if (t.Type === 'Pagination' || t.Subtype === 'Watermark' || t.Type === 'Background') k = t.Subtype || (t.Type === 'Background' ? 'Background' : 'Header'); } stack.push(k); } else if (o.op === 'EMC') stack.pop(); else { const k = stack.find(Boolean); if (k && /^(Tj|TJ|'|"|S|s|f|F|f\*|B|B\*|b|b\*|Do|sh|BI)$/.test(o.op)) out.push({ kind: k, owner: own, a: o.a, b: o.b, op: o.op, s: by.get(o.a) }); } } }
    return out;
  },
  key: t => t.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim().toLowerCase(),
  async page(f, i, job) {
    const pdf = job.pdf ||= await PdfView.open(f.bytes.slice()), book = job.book ||= new Map(), got = await PdfInk.read(f.doc, pdf, i, book), { w, h } = PdfMark.view(f.doc.getPage(i)), tags = this.tagged(f.doc, got), mine = new Set(tags.map(t => t.s).filter(Boolean)), out = tags.map(t => ({ id: `tag:${t.kind}`, kind: t.kind, tag: t }));
    for (const l of got.lines) { if (l.ghost || l.bits.every(b => mine.has(b.s))) continue; const top = l.y + l.h / 2 < h * .12, foot = l.y + l.h / 2 > h * .88, lean = Math.abs(l.a) > 8, big = l.size > 34; if (!(top || foot || lean || big)) continue; out.push({ id: `${lean || big && !top && !foot ? 'water' : top ? 'top' : 'foot'}:${this.key(l.text)}:${lean ? '' : Math.round(l.y / 6)}`, near: `${lean || big && !top && !foot ? 'water' : top ? 'top' : 'foot'}:${this.key(l.text)}`, text: l.text.trim(), line: l, row: got.lines.filter(o => !o.ghost && Math.abs(o.y + o.h / 2 - l.y - l.h / 2) < 3).length }); }
    for (const p of got.pics) out.push({ id: `pic:${p.ref || p.key}:${p.box.map(v => Math.round(v / 4)).join(',')}`, near: `pic:${p.ref || p.key}`, pic: p, share: p.box[2] * p.box[3] / (w * h) }); return { got, out };
  },
  async find(f) {
    const job = {}, by = new Map(), n = f.pages, most = Math.min(n, 60); try { for (let i = 0; i < most; i++) { const { out } = await this.page(f, i, job); const done = new Set(); for (const x of out) { const k = x.near || x.id; if (done.has(k)) continue; done.add(k); const e = by.get(k) || { id: k, n: 0, first: x, texts: [] }; e.n++; if (x.text && e.texts.length < 2) e.texts.push(x.text); by.set(k, e); } if (i % 6 === 5) await new Promise(r => setTimeout(r)); } } finally { if (job.pdf) PdfView.close(job.pdf); }
    const often = e => e.id.startsWith('tag:') || (n > 2 ? e.n >= Math.max(2, Math.ceil(most * .34)) : n === 2 ? e.n === 2 : e.id.startsWith('water:'));
    const all = [...by.values()].filter(e => often(e) && !(e.first.pic && (e.n < Math.max(2, most * .6) || e.first.share > .85))).map(e => { const at = `On ${most < n ? `${e.n} of the first ${most}` : e.n} page${most < n || e.n !== 1 ? 's' : ''}`; if (e.first.tag) return { id: e.id, name: this.NAMES[e.first.kind] || 'Header', say: `${at}, put there by a program` }; if (e.first.pic) return { id: e.id, name: 'A picture', say: `${at}, always in the same place` }; const w = e.id.split(':')[0]; return { id: e.id, name: w === 'water' ? 'Watermark' : w === 'top' ? 'Line at the top' : 'Line at the bottom', say: `“${e.texts[0].slice(0, 70)}”. ${at}`, at, text: e.texts[0], where: w, y: e.first.line.y + e.first.line.h / 2, x: e.first.line.x, row: e.first.row }; });
    // Pieces side by side are one line. Four or more are the heading of a table, which belongs to the page.
    const out = []; for (const e of all) { const mate = e.where && e.where !== 'water' && out.find(o => o.where === e.where && o.at === e.at && Math.abs(o.y - e.y) < 3); if (mate) mate.parts.push(e); else out.push({ ...e, parts: [e] }); }
    for (const o of out) if (o.parts.length > 1) { o.parts.sort((a, b) => a.x - b.x); o.ids = o.parts.map(p => p.id); o.say = `“${o.parts.map(p => p.text).join('  ').slice(0, 70)}”. ${o.at}`; }
    for (const o of out) if (o.where && o.where !== 'water' && o.row > 3) { o.table = true; o.name = 'Heading of a table'; o.say += '. Usually best kept'; }
    return out.slice(0, 14);
  },
  /** "2 lines at the top and a watermark" */
  told(on) { const n = new Map(); for (const x of on) { const t = x.name.charAt(0).toLowerCase() + x.name.slice(1); n.set(t, (n.get(t) || 0) + 1); } return PdfJobs.list([...n].map(([t, k]) => k === 1 ? t : /^line /.test(t) ? `${k} ${t.replace('line', 'lines')}` : `${t} (${k})`)); },
  /** @param only  the pages to do, or all */
  async take(f, on, only, say = async () => {}) {
    const doc = await PdfMark.load(f.bytes), job = {}, want = new Set(on.flatMap(x => x.ids || [x.id])), list = only || Array.from({ length: f.pages }, (_, i) => i), g = { ...f, doc }; if (!want.size) return f.bytes.slice(); PdfMark.own(doc);
    try { for (const [k, i] of list.entries()) { await say(`Page ${i + 1}`, k / list.length); PdfCut.alone(doc, doc.getPage(i)); const { got, out } = await this.page(g, i, job); if (!got.sure) continue; const edits = new Map(); for (const x of out) { if (!want.has(x.near || x.id)) continue; if (x.tag) PdfInk.put(edits, x.tag, x.tag.s ? PdfInk.gone(x.tag.s) : /^(Do|sh|BI)$/.test(x.tag.op) ? '' : 'n'); else if (x.line) for (const b of x.line.bits) for (const s of [b.s, ...(b.twins || [])]) PdfInk.put(edits, s, PdfInk.gone(s)); else for (const own of got.owners.values()) if (own.res?.lookup?.(this.N('XObject')) === x.pic.res) for (const o of own.orders || []) if (o.op === 'Do' && o.args[0]?.name === x.pic.key) PdfInk.put(edits, { owner: own, a: o.a, b: o.b }, ''); } for (const [own, e] of edits) PdfInk.rewrite(doc, own, e); } } finally { if (job.pdf) PdfView.close(job.pdf); }
    PdfMark.prune(doc); return new Uint8Array(await PdfMark.bytes(doc));
  }
};
