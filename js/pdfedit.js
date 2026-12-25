/* Fylunor — Tools → PDF → Change words.
 *
 * Tap a line in a PDF and word it differently. The reading and writing are done by
 * js/pdfink.js: the old letters leave the file, and the new ones go where they
 * were, in the same font when it has every letter needed.
 */
ToolKit.add({
  'pdf-edit': {
    title: 'Change words', sub: 'Tap a line in the PDF and type it again.', takes: 'pdf', sample: 0, one: true, slow: 'Opening the pages',
    INKS: [['', 'Same'], ['#111111', 'Black'], ['#1D4ED8', 'Blue'], ['#C62828', 'Red'], ['#0F766E', 'Green'], ['#6B7280', 'Grey']],
    async prepare(job) { if (job.edits) return; job.signed = PdfJobs.signed(job.files[0].bytes); job.edits = new Map(); job.lines = new Map(); job.at = 0; job.live = new Map(); await PdfInk.ready(); },
    own(job) {
      ToolKit.show(`${ToolKit.head(this.title, job.files[0].name)}
        <div class="ed-find"${job.sel ? ' hidden' : ''}><input class="tk-text" id="ed-q" type="search" placeholder="Find in every page" aria-label="Find in every page" value="${esc(job.q || '')}" autocomplete="off"><input class="tk-text" id="ed-r" placeholder="Change it to" aria-label="Change it to" value="${esc(job.r || '')}" autocomplete="off"><button type="button" class="chip" data-tk="own" data-o="all">Change all</button></div>
        <div id="ed-one" class="sg-panel">${this.one(job)}</div>${PdfStage.html('tall')}
        <div class="tk-foot is-held"><button class="btn btn-primary" data-tk="make" id="ed-go" disabled>Nothing changed yet</button></div>`);
      this.count(job); PdfStage.open({ bytes: job.files[0].bytes, at: job.at, items: [], on: job.sel, draw: () => '', page: i => this.page(job, i), picked: i => { job.sel = i.id; PdfStage.pick(i.id); this.show(job); $('#ed-t')?.focus({ preventScroll: true }); }, tap: () => { job.sel = null; PdfStage.pick(null); this.show(job); } }).catch(err => toast(err.message));
    },
    key: (i, n) => `${i}:${n}`,
    async read(job, i) {
      if (!job.lines.has(i)) { const f = job.files[0]; job.pdf ||= await PdfView.open(f.bytes.slice()); job.book ||= new Map(); const got = await PdfInk.read(f.doc, job.pdf, i, job.book); job.lines.set(i, { lines: got.lines.filter(l => l.text.trim()), all: got.lines, sure: got.sure, scan: got.pics.some(p => p.box[2] * p.box[3] > got.view.w * got.view.h * .4), locked: !got.sure }); } return job.lines.get(i);
    },
    /** A page came into view: its lines can be tapped, and changes made so far are shown on it. */
    async page(job, i) {
      job.at = i; const s = PdfStage.now; let r; try { r = await this.read(job, i); } catch (err) { console.warn(err); r = { lines: [], all: [] }; } if (s !== PdfStage.now || s.at !== i) return;
      job.paper ||= new Map(); if (!job.paper.has(i)) job.paper.set(i, s.canvas); s.items = r.lines.map(l => ({ id: this.key(i, l.n), page: i, x: l.x - 2, y: l.y - 1, w: l.w + 4, h: l.h + 2, still: true, say: `Change: ${l.text}`, look: `ed-line${job.edits.has(this.key(i, l.n)) ? ' is-changed' : ''}` })); PdfStage.paint(); this.show(job); await this.live(job, i);
    },
    one(job) {
      const r = job.lines.get(job.at), l = this.line(job), e = l && job.edits.get(job.sel);
      if (job.reading) return `<p class="tk-hint" id="ed-say" role="status">${esc(job.reading)}</p>`;
      if (!l) { if (r && !r.lines.length) return r.locked ? '<p class="tk-hint">The words on this page are kept in a way that cannot be changed safely. Use Write on PDF to cover them and write over the top.</p>' : `<p class="tk-hint">This page is a picture of words. They can be read first, and then changed.</p><button type="button" class="btn btn-ghost" data-tk="own" data-o="read" style="margin-top:var(--s3)">${icon('i-ocr')} Read the words on this page</button>`; return `<p class="tk-hint">Tap the line you want to change.${job.edits.size ? ' Changed lines are underlined.' : ''}</p>`; }
      const size = e?.size || 1, ink = e?.colour || ''; return `<label class="tk-label" for="ed-t">This line</label><textarea class="tk-text pq-long" id="ed-t" data-own="text" rows="2">${esc(e ? e.text : l.text)}</textarea>
        <div class="tk-chips"><button type="button" class="chip" data-tk="own" data-o="size" data-v="-1" aria-label="Smaller letters">A−</button><output class="ed-size">${Math.round(size * 100)}%</output><button type="button" class="chip" data-tk="own" data-o="size" data-v="1" aria-label="Larger letters">A+</button>${this.INKS.map(([c, n]) => c ? `<button type="button" class="tk-ink${ink === c ? ' on' : ''}" style="--c:${c}" data-tk="own" data-o="ink" data-v="${c}" aria-label="${n}" aria-pressed="${ink === c}"></button>` : `<button type="button" class="chip${ink ? '' : ' on'}" data-tk="own" data-o="ink" data-v="" aria-pressed="${!ink}">Same colour</button>`).join('')}</div>
        <div class="tk-chips"><button type="button" class="chip" data-tk="own" data-o="done">${icon('i-check')} Done</button><button type="button" class="chip" data-tk="own" data-o="out">${icon('i-trash')} Take it out</button>${e ? `<button type="button" class="chip" data-tk="own" data-o="back">${icon('i-undo')} Put it back</button>` : ''}</div>`;
    },
    line(job) { if (!job.sel) return null; const [i, n] = job.sel.split(':').map(Number); return job.lines.get(i)?.lines.find(l => l.n === n) || null; },
    show(job) { const el = $('#ed-one'), f = $('.ed-find'); if (el) el.innerHTML = this.one(job); if (f) f.hidden = Boolean(this.line(job)); this.count(job); },
    count(job) { const b = $('#ed-go'), n = job.edits.size; if (b) { b.disabled = !n; b.textContent = n ? `Save with ${PdfJobs.s(n, 'line')} changed` : 'Nothing changed yet'; } },
    /** Keep a change, or drop it when it is what was there. */
    set(job, more) {
      const l = this.line(job); if (!l) return; const e = { text: l.text, size: 1, colour: '', ...(job.edits.get(job.sel) || {}), ...more, page: job.at, n: l.n }; if (e.text === l.text && e.size === 1 && !e.colour) job.edits.delete(job.sel); else { if (l.ghost) e.paper = this.paper(job, l); job.edits.set(job.sel, e); }
      this.mark(job); this.count(job); this.soon(job);
    },
    mark(job) { for (const x of PdfStage.now.items) x.look = `ed-line${job.edits.has(x.id) ? ' is-changed' : ''}`; $$('#ps-layer .ed-line').forEach(el => el.classList.toggle('is-changed', job.edits.has(el.dataset.id))); },
    soon(job, wait = 450) { clearTimeout(this.wait); const i = job.at; this.wait = setTimeout(() => this.live(job, i), wait); },
    /** The page as it will be, made by the same work that makes the file. */
    async live(job, i) {
      const jobs = [...job.edits.values()].filter(e => e.page === i), s = PdfStage.now, was = job.paper?.get(i), turn = job.turn2 = (job.turn2 || 0) + 1; if (!s || s.at !== i || !was) return; const put = c => { if (turn === job.turn2 && s === PdfStage.now && s.at === i && $('#ps-paper')) $('#ps-paper').replaceChildren(c); }; if (!jobs.length) return put(was); const f = job.files[0], big = f.pages > 30;
      if (big) f.solo = f.solo?.i === i ? f.solo : { i, bytes: new Uint8Array(await PdfMark.pick(f.bytes, [i])) }; let pdf; try { const { bytes } = await PdfInk.change(big ? f.solo.bytes : f.bytes, big ? jobs.map(e => ({ ...e, page: 0 })) : jobs); if (turn !== job.turn2) return; pdf = await PdfView.open(bytes); put((await PdfView.renderPage(pdf, big ? 1 : i + 1, { targetWidth: was.width })).canvas); } catch (err) { console.warn('The change could not be shown', err); } finally { if (pdf) PdfView.close(pdf); }
    },
    /** The colour of the paper around a line of a scan. */
    paper(job, l) { const c = job.paper.get(job.at), k = c.width / PdfStage.now.w, x = Math.max(0, Math.round((l.x - 3) * k)), y = Math.max(0, Math.round((l.y - 2) * k)), w = Math.min(c.width - x, Math.round((l.w + 6) * k)), h = Math.min(c.height - y, Math.round((l.h + 4) * k)), d = c.getContext('2d').getImageData(x, y, Math.max(1, w), Math.max(1, h)).data, px = []; for (let i = 0; i < d.length; i += 4 * Math.max(1, Math.round(d.length / 16000))) px.push([d[i], d[i + 1], d[i + 2]]); px.sort((a, b) => b[0] + b[1] + b[2] - a[0] - a[1] - a[2]); return `#${px[Math.floor(px.length * .3)].map(n => n.toString(16).padStart(2, '0')).join('')}`; },
    typed(job, el) { if (el.dataset.own === 'text') this.set(job, { text: el.value.replace(/\n/g, ' ') }); },
    async act(job, o, el) {
      if (o === 'all') return this.every(job); if (o === 'read') return this.ocr(job); if (o === 'done') { job.sel = null; PdfStage.pick(null); return this.show(job); } const e = job.edits.get(job.sel);
      if (o === 'size') this.set(job, { size: Math.min(3, Math.max(.4, +((e?.size || 1) + el.dataset.v * .1).toFixed(2))) }); if (o === 'ink') this.set(job, { colour: el.dataset.v }); if (o === 'out') this.set(job, { text: '' }); if (o === 'back') { job.edits.delete(job.sel); this.mark(job); this.soon(job, 0); } this.show(job);
    },
    /** The same words changed on every page. */
    async every(job) {
      const q = job.q = $('#ed-q').value.trim(), r = job.r = $('#ed-r').value; if (!q) return toast('Type the words to find'); const f = job.files[0], re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), 'gi'); let n = 0, lines = 0, first = null; const b = $('[data-o="all"]'); b.disabled = true; b.textContent = 'Looking…';
      for (let i = 0; i < f.pages; i++) { const got = await this.read(job, i).catch(() => ({ lines: [] })); if (job !== ToolKit.job) return; for (const l of got.lines) { const k = this.key(i, l.n), e = job.edits.get(k), t = e ? e.text : l.text, m = t.match(re); if (!m) continue; n += m.length; lines++; first ??= i; job.edits.set(k, { size: 1, colour: '', ...(e || {}), text: t.replace(re, () => r), page: i, n: l.n, ...(l.ghost ? { paper: '#FFFFFF' } : {}) }); } }
      job.sel = null; this.own(job); if (first !== null && first !== job.at) job.at = first; toast(n ? `${PdfJobs.s(n, 'place')} changed on ${PdfJobs.s(lines, 'line')}. Look before you save.` : `“${q}” was not found`);
    },
    /** Read a scanned page, so its words can be taken hold of. */
    async ocr(job) {
      if (job.reading) return; const f = job.files[0], i = job.at; job.reading = 'Reading the words. This can take half a minute.'; this.show(job); let r; try { r = await PdfJobs.ocr({ bytes: new Uint8Array(await PdfMark.pick(f.bytes, [i])) }, { all: true }); } catch (err) { console.warn(err); if (job === ToolKit.job) toast(err.message); } job.reading = ''; if (job !== ToolKit.job) return; if (!r?.words) { this.show(job); if (r) toast('No words could be read on this page.'); return; }
      // The page goes back in its place, now with its words.
      const doc = await PdfMark.load(f.bytes), src = await PdfMark.load(r.bytes), [p] = await doc.copyPages(src, [0]); doc.removePage(i); doc.insertPage(i, p); PdfMark.prune(doc); f.bytes = new Uint8Array(await PdfMark.bytes(doc)); f.doc = await PdfMark.load(f.bytes); if (job.pdf) PdfView.close(job.pdf); job.pdf = null; job.book = null; job.lines.clear(); f.solo = null; await PdfStage.swap(f.bytes); toast('Read. Tap a line to change it, and check it: reading can make mistakes.');
    },
    async run([f], v, { say }) {
      const job = ToolKit.job, jobs = [...job.edits.values()], flat = s => s.normalize('NFKC').replace(/[\s\u200b-\u200d]+/g, ''); if (!jobs.length) return { files: [], note: 'Nothing was changed.' };
      let { bytes, missed } = await PdfInk.change(f.bytes, jobs, { say }); await say('Checking the words', .9);
      /* Read it back. Where the PDF's own font did not give the right letters, that line is done again in a plain one. */
      const check = async b => { const t = (await PdfJobs.words(b)).map(flat); return jobs.filter(e => e.text.trim() && !t[e.page].includes(flat(e.text))); }; let bad = await check(bytes); if (bad.length) { const set = new Set(bad); bytes = (await PdfInk.change(f.bytes, jobs.map(e => set.has(e) ? { ...e, plain: true } : e))).bytes; bad = await check(bytes); }
      return { files: [PdfDraw.pdf(bytes, PdfDraw.name(f, 'changed'))], note: `${PdfJobs.s(jobs.length, 'line')} changed.${missed || bad.length ? ` Look at ${PdfJobs.s(missed + bad.length, 'line')} again: the letters may not copy or search correctly.` : ''}${job.signed ? ' It carried a digital signature, which is no longer valid in this copy.' : ''}` };
    }
  }
});
