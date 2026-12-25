/* Fylunor — one document for many people, from a list with a row to a person.
 *
 * Used by the document editor ("One for each person") and by Tools → Letters
 * from a list. The blanks themselves are js/docfill.js; this file is about the
 * people: who is included, what each one's document says, and how they come out.
 *
 *   [Full name]                       is filled from the list
 *   [if City is Delhi] … [else] … [end if]    is there only for some of them
 *
 * {{Name}}, the way other programs write a blank, means the same as [Name].
 * Labels and envelopes at the foot of this file use the same lists.
 */
Object.assign(DocFill, {
  /* ================= parts that only some people get ================= */
  /** Is it so? @param op one of the ways below, in the words a person writes */
  holds(value, op, want = '') {
    const v = String(value ?? '').trim(), low = v.toLowerCase(), list = String(want).split(/\s+or\s+|\s*,\s*(?!\d{2,3}\b)/i).map(s => s.trim().toLowerCase()), n = s => parseFloat(String(s).replace(/[^\d.-]/g, ''));
    switch (op.toLowerCase()) {
      case 'is empty': return !v;
      case 'is not empty': return Boolean(v);
      case 'is': return list.includes(low);
      case 'is not': return !list.includes(low);
      case 'contains': case 'has': return list.some(x => x && low.includes(x));
      case 'is more than': case 'more than': return n(v) > n(want);
      case 'is less than': case 'less than': return n(v) < n(want);
    }
    return false;
  },
  OPS: [['is', 'is'], ['is not', 'is not'], ['contains', 'contains'], ['is more than', 'is more than'], ['is less than', 'is less than'], ['is empty', 'is empty'], ['is not empty', 'is not empty']],
  /** "if City is Delhi" → [City, is, Delhi] */
  rule(label) { const m = /^if (.+?) (is not empty|is empty|is not|is more than|is less than|more than|less than|is|has|contains)(?: (.+))?$/iu.exec(label.trim()); return m && [m[1].trim(), m[2], (m[3] || '').trim()]; },

  /** Keeps the parts that are for this person, and takes the others away with their marks. */
  rules(root, get) {
    const strip = r => {
      const at = n => (n.nodeType === 1 ? n : n.parentElement)?.closest(this.LEAF), a = at(r.startContainer), b = at(r.endContainer); r.deleteContents();
      for (const n of new Set([a, b])) if (n && root.contains(n) && DocTrack.bare(n) && !/^T[DH]$/.test(n.tagName) && !n.closest('td,th')) { const up = n.parentElement; n.remove(); if (/^(UL|OL)$/.test(up?.tagName) && !up.children.length) up.remove(); }
    };
    const span = (a, b) => { const r = root.ownerDocument.createRange(); r.setStart(a.startContainer, a.startOffset); r.setEnd(b.endContainer, b.endOffset); return r; };
    for (let guard = 0; guard < 400; guard++) {
      const l = this.spots(root, this.RULES), e = l.findIndex(s => /^end/i.test(s.label)); if (e < 0) break;
      let b = e - 1; while (b >= 0 && !/^if /i.test(l[b].label)) b--;
      if (b < 0) { strip(l[e].range); continue; }
      const mid = l.slice(b + 1, e).find(s => /^(else|otherwise)$/i.test(s.label)), r = this.rule(l[b].label), yes = Boolean(r) && this.holds(get(r[0]), r[1], r[2]);
      if (yes) { strip(mid ? span(mid.range, l[e].range) : l[e].range); strip(l[b].range); }
      else { if (mid) { strip(l[e].range); strip(span(l[b].range, mid.range)); } else strip(span(l[b].range, l[e].range)); }
    }
  },
  /** {{Name}} becomes [Name]. */
  braces(root) { return FileTools.swap(root, /\{\{\s*(\p{L}[^{}\n]{0,57}?)\s*\}\}/gu, m => `[${m[1]}]`); },
  /** CERT-009 → CERT-010, as many times as asked. */
  counted(from, i) { const s = String(from || '1'), m = /^(.*?)(\d+)(\D*)$/.exec(s); return m ? m[1] + String(Number(m[2]) + i).padStart(m[2].length, '0') + m[3] : `${s} ${i + 1}`; },

  /* ================= one for each person ================= */
  /** @param cap how many are made at once without Pro; the rest are said to be left */
  async match(ed, list, { title = $('#editor-title')?.value.trim().replace(/\.(pdf|docx)$/i, '') || 'Document', cap = Infinity, alive = () => true } = {}) {
    const asks = this.asks(ed.el), html = DocTrack.clear(ed.serialize()), page = { ...ed.page }, known = await this.known(); if (!alive()) return;
    const N = list.rows.length, plan = new Map(asks.map(a => [a.key, { col: this.column(a.key, list.cols), none: '', from: '001', same: a.kind === 'date' ? (this.en(a.key) === 'date' ? this.today() : '') : known(a.key) }]));
    for (const a of asks) { const p = plan.get(a.key); if (p.col < 0 && /^(number|no|serial number|serial no|s no|sr no|certificate (number|no)|ref(erence)? (number|no))$/.test(this.en(a.key)) && !p.same) p.col = -2; }
    // A list with one column fills the one blank it can only be for.
    if (list.cols.length === 1 && ![...plan.values()].some(p => p.col >= 0)) (plan.get(asks.find(a => (e => /name/.test(e) && !/^(your|company|school|father|mother|bank|name of)/.test(e))(this.en(a.key)))?.key) || {}).col = 0;
    const off = new Set(), sift = { col: -1, op: 'is', want: '' }, gaps = c => c >= 0 && list.rows.some(r => !r[c]); let who = [], at = 0, as = 'one', busy = false, turn = 0;

    Sheet.open(`<div id="lt-all">
      <h2 id="sheet-title">One for each person</h2>
      <p class="sheet-sub">${esc(title)}, from ${esc(list.name)}. Say where each blank comes from.</p>
      <div class="ds-form" id="fm-form">${asks.map((a, i) => {
        const p = plan.get(a.key);
        return `<div class="fm-row"><label class="dp-label" for="fm-${i}">${esc(a.label)}${a.rule ? ' <small>(decides what is shown)</small>' : ''}</label>
          <select class="ds-input" id="fm-${i}" data-from="${esc(a.key)}"><option value="-1">The same for everyone</option>${a.rule ? '' : `<option value="-2"${p.col === -2 ? ' selected' : ''}>A number that counts up</option>`}${list.cols.map((c, k) => `<option value="${k}"${p.col === k ? ' selected' : ''}>From the list: ${esc(c)}</option>`).join('')}</select>
          <div class="fm-same" data-is="same">${this.input(a, `fs-${i}`, p.same)}</div>
          <div class="fm-same" data-is="count"><input class="ds-input" data-count="${esc(a.key)}" value="${p.from}" aria-label="The first number for ${esc(a.label)}" placeholder="CERT-001" autocomplete="off"></div>
          <div class="fm-same" data-is="none"><input class="ds-input" data-none="${esc(a.key)}" aria-label="When ${esc(a.label)} is empty, write" placeholder="When it is empty, write…" autocomplete="off"></div></div>`;
      }).join('')}</div>
      <details class="lt-who" id="lt-who"><summary><span id="lt-n"></span>${icon('i-chev')}</summary>
        <div class="lt-sift"><select class="ds-input" id="lt-col" aria-label="Which column"><option value="-1">Everyone</option>${list.cols.map((c, i) => `<option value="${i}">Only when ${esc(c)}</option>`).join('')}</select>
          <span id="lt-more" hidden><select class="ds-input" id="lt-op" aria-label="How">${this.OPS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select><input class="ds-input" id="lt-want" list="lt-seen" placeholder="Delhi" aria-label="What" autocomplete="off"><datalist id="lt-seen"></datalist></span></div>
        <div class="wk-list" id="lt-list"></div></details>
      <div class="ds-pages fm-see" id="fm-see" aria-label="Preview"></div>
      <div class="fm-turn"><button type="button" class="etool" id="fm-back" aria-label="Previous person">${icon('i-chev')}</button>
        <output id="fm-who" aria-live="polite"></output>
        <button type="button" class="etool" id="fm-on" aria-label="Next person">${icon('i-chev')}</button></div>
      <p class="tiny" id="fm-warn" role="status"></p>
      <span class="dp-label" id="lt-as">Make</span>
      <div class="tk-chips" id="fm-how" role="group" aria-labelledby="lt-as">${[['one', 'One PDF to print'], ['pdf', 'A PDF for each'], ['docx', 'Word for each'], ['docs', 'Documents in a folder']].map(([v, l], i) => `<button type="button" class="chip${i ? '' : ' on'}" aria-pressed="${!i}" data-as="${v}">${l}</button>`).join('')}</div>
      <div id="lt-name" hidden><label class="dp-label" for="lt-nm">Name of each file</label><input class="ds-input" id="lt-nm" autocomplete="off"><p class="tiny" id="lt-eg"></p></div>
      ${PdfLock.html('If a password is forgotten, that PDF cannot be opened by anyone, not even Fylunor.', list.cols)}
      <p class="tiny lt-cap" id="lt-cap" hidden></p>
      <div class="ds-go">
        <button type="button" class="btn btn-primary" id="fm-save">${icon('i-import')}<span></span></button>
        <button type="button" class="btn btn-ghost" id="fm-share">${icon('i-share')}Share</button>
      </div>
      <button type="button" class="btn btn-quiet" id="lt-this" style="width:100%"></button></div>`);
    const form = $('#fm-form'), here = () => form.isConnected && Sheet.isOpen, still = $('#lt-all');
    const values = i => new Map(asks.map(a => { const p = plan.get(a.key); return [a.key, p.col === -2 ? this.counted(p.from, who.indexOf(i)) : p.col >= 0 ? list.rows[i][p.col] || p.none : this.dress(a.kind, p.same, a.key)]; }));
    const nameAsk = asks.find(a => plan.get(a.key).col >= 0 && /name/.test(this.en(a.key))), nameCol = nameAsk ? -1 : list.cols.findIndex(c => /name/.test(this.en(this.key(c))));
    const says = i => (nameAsk && values(i).get(nameAsk.key)) || (nameCol >= 0 && list.rows[i][nameCol]) || list.rows[i].find(Boolean) || `Person ${i + 1}`;
    const any = (i, label) => { const k = this.key(label), v = values(i).get(k); if (v) return v; const c = this.column(k, list.cols); return c >= 0 ? list.rows[i][c] : ''; };
    const nm = $('#lt-nm'); nm.value = `${title} - [${nameAsk?.label || list.cols[Math.max(0, nameCol)]}]`;
    const called = i => Work.safe(nm.value.replace(this.RE, (_, l) => any(i, l))) || Work.safe(`${title} - ${says(i)}`);
    const lock = PdfLock.wire(c => { const v = list.rows[who[at]]?.[c]; return v ? `For ${says(who[at])} it will be: ${v}` : `${who.length ? says(who[at]) : 'Nobody'} has nothing under ${list.cols[c]}.`; });
    const make = i => {
      const d = document.implementation.createHTMLDocument(''); d.body.innerHTML = html; const all = values(i);
      this.rules(d.body, s => any(i, s)); this.fill(d.body, all);
      const ghost = Object.create(ed, { el: { value: d.body }, inside: { value: () => false } }); ghost.syncTotals(); return d.body.innerHTML;
    };
    const some = () => Math.min(who.length, cap);

    const people = () => {
      const fit = list.rows.map((_, i) => i).filter(i => sift.col < 0 || (!sift.want.trim() && !/empty/.test(sift.op)) || this.holds(list.rows[i][sift.col], sift.op, sift.want)); who = fit.filter(i => !off.has(i)); at = Math.max(0, Math.min(at, who.length - 1));
      $('#lt-n').textContent = who.length === N ? `Everyone: ${N} ${N === 1 ? 'person' : 'people'}` : `${who.length} of ${N} people`;
      $('#lt-list').innerHTML = fit.map(i => `<button type="button" class="wk-tick${off.has(i) ? '' : ' on'}" role="checkbox" aria-checked="${!off.has(i)}" data-who="${i}"><i>${icon('i-check')}</i><span>${esc(says(i))} <small>${esc(list.rows[i].filter(x => x && x !== says(i)).slice(0, 2).join(', '))}</small></span></button>`).join('') || '<p class="tiny">Nobody in the list fits that.</p>';
      show();
    };
    const boxes = () => { for (const r of form.children) { const p = plan.get(r.querySelector('select').dataset.from); r.querySelector('[data-is="same"]').hidden = p.col !== -1; r.querySelector('[data-is="count"]').hidden = p.col !== -2; r.querySelector('[data-is="none"]').hidden = !gaps(p.col); } };
    const count = () => {
      const n = some(); $('#fm-save span').textContent = as === 'docs' ? `Make ${n} documents` : `Save ${n}`; $('#fm-share').hidden = as === 'docs'; for (const b of [$('#fm-save'), $('#fm-share'), $('#lt-this')]) b.disabled = !n;
      $('#lt-this').hidden = as === 'docs' || !n; $('#lt-this').textContent = n ? `Share only the one for ${says(who[at])}` : ''; $('#lt-name').hidden = as === 'one'; $('#lt-eg').textContent = n ? `${called(who[at])}${{ pdf: '.pdf', docx: '.docx' }[as] || ''}` : '';
      const c = $('#lt-cap'); c.hidden = who.length <= cap; if (!c.hidden) c.innerHTML = `Without Pro, ${cap} are made at a time. <button type="button" class="fl-link" id="lt-pro">Make all ${who.length} with Pro</button>`;
      $('#lt-pro')?.addEventListener('click', () => Sheets.upgrade('merge'));
    };
    const show = async () => {
      const mine = ++turn; count(); if (!who.length) { $('#fm-see').replaceChildren(); $('#fm-who').textContent = 'Nobody is chosen'; $('#fm-warn').textContent = ''; return; }
      const i = who[at]; $('#fm-who').textContent = `${at + 1} of ${who.length}: ${says(i)}`; lock.draw();
      const empty = asks.filter(a => { const p = plan.get(a.key); return p.col === -1 && !p.same.trim() && !a.rule; }).map(a => a.label), miss = asks.map(a => [a.label, plan.get(a.key)]).filter(([, p]) => p.col >= 0 && !p.none.trim()).map(([l, p]) => [l, who.filter(k => !list.rows[k][p.col]).length]).filter(x => x[1]);
      $('#fm-warn').textContent = [empty.length ? `Still empty for everyone: ${empty.join(', ')}.` : '', ...miss.map(([l, k]) => `${l} is missing for ${k} ${k === 1 ? 'person' : 'people'}.`)].filter(Boolean).join(' ');
      try {
        const view = await PdfView.open(await DocPdf.build(make(i), page, title));
        try { const { canvas } = await PdfView.renderPage(view, 1, { targetWidth: 620, own: true }); canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', `Page 1 for ${says(i)}`); if (mine === turn && here()) $('#fm-see').replaceChildren(canvas); } finally { PdfView.close(view); }
      } catch (err) { console.error('Preview failed', err); }
    };
    let wait; const soon = f => { clearTimeout(wait); wait = setTimeout(() => here() && f(), 350); };
    form.addEventListener('change', e => { const k = e.target.dataset.from; if (!k) return; plan.get(k).col = +e.target.value; boxes(); soon(show); });
    form.addEventListener('input', e => { const d = e.target.dataset; if (d.k) plan.get(d.k).same = e.target.value; else if (d.count) plan.get(d.count).from = e.target.value; else if (d.none) plan.get(d.none).none = e.target.value; else return; soon(show); });
    $('#lt-col').addEventListener('change', e => { sift.col = +e.target.value; $('#lt-more').hidden = sift.col < 0; if (sift.col >= 0) $('#lt-seen').innerHTML = [...new Set(list.rows.map(r => r[sift.col]).filter(Boolean))].slice(0, 60).map(x => `<option value="${esc(x)}">`).join(''); at = 0; people(); });
    $('#lt-op').addEventListener('change', e => { sift.op = e.target.value; $('#lt-want').hidden = /empty/.test(sift.op); at = 0; people(); });
    $('#lt-want').addEventListener('input', e => { sift.want = e.target.value; at = 0; soon(people); });
    $('#lt-list').addEventListener('click', e => { const b = e.target.closest('[data-who]'); if (!b || busy) return; const i = +b.dataset.who, on = off.has(i); if (on) off.delete(i); else off.add(i); b.classList.toggle('on', on); b.setAttribute('aria-checked', on); who = on ? [...who, i].sort((x, y) => x - y) : who.filter(x => x !== i); at = Math.min(at, Math.max(0, who.length - 1)); $('#lt-n').textContent = who.length === N ? `Everyone: ${N} people` : `${who.length} of ${N} people`; soon(show); });
    nm.addEventListener('input', () => count());
    const go = by => { if (!busy && who.length) { at = (at + by + who.length) % who.length; show(); } };
    $('#fm-back').addEventListener('click', () => go(-1)); $('#fm-on').addEventListener('click', () => go(1));
    $('#fm-how').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || busy) return; as = b.dataset.as; lock.show(/^(one|pdf)$/.test(as)); lock.each(as === 'pdf'); for (const x of $$('#fm-how button')) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); } count(); });

    const run = async (send, only = null) => {
      if (busy) return; const todo = only !== null ? [only] : who.slice(0, some()), n = todo.length, how = only !== null && as === 'one' ? 'pdf' : as; if (!n) return;
      // Everyone is checked before the first one is made, so none goes out open.
      let pass = null;
      if (lock.on() && /^(one|pdf)$/.test(how)) {
        const c = how === 'pdf' ? lock.from() : -1;
        if (c >= 0) { const none = todo.filter(i => !list.rows[i][c]).length; if (none) return toast(`${none} ${none === 1 ? 'person has' : 'people have'} nothing under ${list.cols[c]}, so ${none === 1 ? 'theirs' : 'those'} could not be locked`); pass = i => list.rows[i][c]; }
        else { const same = lock.typed(); if (same === null) return; pass = () => same; }
      }
      const seal = async (bytes, i) => pass ? PdfSec.protect(bytes, pass(i)) : new Blob([bytes], { type: 'application/pdf' }), used = new Set(), people = `${n} ${n === 1 ? 'person' : 'people'}`;
      busy = true; for (const b of still.querySelectorAll('.btn')) b.disabled = true; const say = $('#fm-save span'), step = async k => { if (!here()) return false; say.textContent = `${k} of ${n}`; await new Promise(r => setTimeout(r)); return true; };
      try {
        this.keep(new Map(asks.filter(a => plan.get(a.key).col === -1).map(a => [a.key, plan.get(a.key).same]))); let out = null;
        if (how === 'one') { const bytes = await DocPdf.buildMany(todo.map(make), page, title, step); if (bytes) out = [await seal(bytes, 0), `${title} for ${people}.pdf`]; }
        else if (how === 'docs') {
          // A folder of their own: two hundred letters loose among the files would bury everything else.
          const taken = new Set((await Storage.listFolders()).map(d => String(d.name).toLowerCase())), folder = await Storage.saveFolder({ name: Work.unique(`${title} for ${people}`, taken) }); let k = 0;
          for (const i of todo) { if (await step(++k) === false) break; await Storage.save({ name: Work.unique(called(i), used), kind: 'doc', bucket: 'recent', folderId: folder.id, props: { page } }, make(i)); }
          await Workspace.reload(); App.refresh(); if (here()) { Sheet.close(); toast(`${k} documents are in the folder “${folder.name}”`); } return;
        } else {
          const files = []; for (const i of todo) {
            if (await step(files.length + 1) === false) break; const name = Work.unique(called(i), used), one = make(i);
            files.push(how === 'docx' ? { name: `${name}.docx`, blob: (await DocOut.file('docx', { name, html: one, page })).blob } : { name: `${name}.pdf`, blob: await seal(await DocPdf.build(one, page, name), i) });
          }
          if (files.length === n) out = n === 1 ? [files[0].blob, files[0].name] : [await Zip.write(files), `${title} for ${people}.zip`];
        }
        if (out && here()) await send(...out);
      } catch (err) { console.error(err); toast('Those could not be made'); }
      finally { busy = false; if (here()) { for (const b of still.querySelectorAll('.btn')) b.disabled = false; count(); } }
    };
    const share = (b, f) => Share.send(b, f); $('#fm-save').addEventListener('click', () => run(downloadBlob)); $('#fm-share').addEventListener('click', () => run(share)); $('#lt-this').addEventListener('click', () => run(share, who[at]));
    boxes(); people();
  }
});

/* =========================================================
   Tools → Letters from a list
   ========================================================= */
ToolKit.add({
  'doc-letters': {
    title: 'Letters from a list', sub: 'One letter, certificate or notice, made for every person in a list.', takes: 'work', sample: 0,
    of: f => f.kind === 'doc' && Work.can(f), wants: 'Choose a Word file or a document.',
    async own(job) {
      const [f] = job.files;
      if (!job.ed) { const d = FileTools.dom(await Work.html(f)); DocFill.braces(d.body); job.ed = Object.assign(EDITORS.doc(), { el: d.body, page: { ...(f.page || {}) }, serialize: () => d.body.innerHTML }); await DocFill.learn(DocFill.asks(d.body)); if (job !== ToolKit.job) return; }
      const asks = DocFill.asks(job.ed.el), text = job.ed.el.textContent.replace(/\s+/g, ' ').trim();
      ToolKit.show(`${ToolKit.head(this.title, f.name)}
        ${asks.length ? `<p class="tk-label" style="margin-top:var(--s4)">${Work.many(asks.length, 'blank')} to fill for each person</p><div class="lt-blanks">${asks.map(a => `<span>${esc(a.label)}</span>`).join('')}</div>` : `<p class="tk-hint tk-note">There are no blanks in it yet. A blank is where each person’s own words go. Turn some words into a blank here: ${text ? `it begins “${esc(text.slice(0, 90))}…”` : ''}</p>`}
        <details class="lt-who"${asks.length ? '' : ' open'}><summary>Turn words into a blank${icon('i-chev')}</summary>
          <div class="wk-pair"><input class="tk-text" id="lt-was" placeholder="Ravi Kumar" aria-label="Words in it now" autocomplete="off"><span aria-hidden="true">${icon('i-chev')}</span><input class="tk-text" id="lt-is" placeholder="Name" aria-label="Name of the blank" autocomplete="off"></div>
          <button class="btn btn-ghost" data-tk="own" data-o="blank" style="width:100%">Make it a blank</button></details>
        <details class="lt-who"><summary>Words only some people get${icon('i-chev')}</summary><p class="tiny">Write these marks in the document, with a column of your list:</p><p class="lt-eg">[if City is Delhi] Come to the Delhi office. [else] We will call you. [end if]</p><p class="tiny">You can also write: is not, contains, is more than, is less than, is empty.</p></details>
        <div class="tk-foot">${asks.length ? '<button class="btn btn-primary" data-tk="own" data-o="list">Choose the list of people</button><button class="btn btn-ghost" data-tk="own" data-o="empty">Make an empty list to fill in</button>' : ''}<button class="btn btn-quiet" data-act="close-sheet">Close</button></div>`);
    },
    async act(job, o) {
      if (o === 'blank') {
        const was = $('#lt-was').value.trim(), to = $('#lt-is').value.replace(/[\[\]\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 58); if (!was) return toast('Type the words that are in it now'); if (!/^\p{L}./u.test(to)) return toast('Give the blank a name, such as Name or City');
        const n = FileTools.swap(job.ed.el, new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${was.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{M}\\p{N}])`, 'gu'), `[${to}]`); if (!n) return toast('Those words are not in it. Type them exactly as they are written'); toast(`${Work.many(n, 'place')} changed to [${to}]`); return this.own(job);
      }
      if (o === 'empty') {
        const asks = DocFill.asks(job.ed.el), name = `People for ${ToolKit.base(job.files[0].name)}`, s = FileTools.sheet(name, Work.grid([asks.map(a => a.label)])); Sheet.close();
        const rec = await Storage.save({ name, kind: 'sheet', bucket: 'recent' }, s.content); await Workspace.reload(); App.refresh(); await Editor.open('sheet', rec.id); return toast('Fill in a row for each person, then come back to this tool');
      }
      const list = await DocFill.list(); if (!list || job !== ToolKit.job) return list === null && job === ToolKit.job && !Sheet.isOpen ? this.own(job) : undefined;
      return DocFill.match(job.ed, list, { title: ToolKit.base(job.files[0].name), cap: State.limit('mergeRows'), alive: () => job === ToolKit.job });
    }
  },

  /* =========================================================
     Labels and envelopes
     ========================================================= */
  'doc-labels': {
    title: 'Labels and envelopes', sub: 'Address labels, envelopes and name badges from a list.', takes: 'none', sample: 1, go: 'Make the pages',
    /* mm: paper, across, down, one label, first one from the left and top, gaps between */
    SIZES: {
      a24: ['24 on A4', 210, 297, 3, 8, 70, 37, 0, .5, 0, 0], a21: ['21 on A4', 210, 297, 3, 7, 63.5, 38.1, 7.2, 15.1, 2.5, 0], a14: ['14 on A4', 210, 297, 2, 7, 99.1, 38.1, 4.7, 15.1, 2.5, 0], a8: ['8 on A4', 210, 297, 2, 4, 99.1, 67.7, 4.7, 12.9, 2.5, 0], a65: ['65 on A4', 210, 297, 5, 13, 38.1, 21.2, 4.7, 10.7, 2.5, 0], l30: ['30 on Letter', 215.9, 279.4, 3, 10, 66.7, 25.4, 4.8, 12.7, 3.2, 0],
      dl: ['Long envelope', 220, 110, 1, 1, 220, 110, 0, 0, 0, 0], c6: ['Small envelope', 162, 114, 1, 1, 162, 114, 0, 0, 0, 0], c5: ['Half-page envelope', 229, 162, 1, 1, 229, 162, 0, 0, 0, 0], badge: ['Name badges', 210, 297, 2, 5, 90, 54, 13, 11, 4, 1]
    },
    prepare(job) { job.v.text ??= '[Name]\n[Address]\n[City] [PIN code]'; },
    fields: job => [
      { type: 'html', html: () => `<div class="tk-row"><span class="tk-label">The list</span><button class="btn btn-ghost" data-tk="own" data-o="list" style="width:100%">${icon('i-sheet')} ${job.list ? `${esc(job.list.name)}: ${job.list.rows.length} rows` : 'Choose the list'}</button></div>` },
      { id: 'size', type: 'pick', label: 'What they go on', options: Object.entries(ToolKit.T['doc-labels'].SIZES).map(([k, s]) => [k, s[0]]) },
      { id: 'text', type: 'area', rows: 4, label: 'What each one says', hint: 'Put the names of the columns in square brackets.' },
      ...(job.list ? [{ type: 'html', html: () => `<div class="tk-chips lt-cols">${job.list.cols.slice(0, 30).map((c, i) => `<button class="chip" data-tk="own" data-o="col" data-i="${i}">${icon('i-plus')} ${esc(c)}</button>`).join('')}</div>` }] : []),
      { id: 'from', type: 'area', rows: 3, label: 'Sender, small in the corner', placeholder: 'Your name\nYour address', when: v => /^(dl|c6|c5)$/.test(v.size) },
      { id: 'big', type: 'pick', label: 'Letters', options: [['', 'Fit the space'], [8, 'Small'], [11, 'Medium'], [14, 'Large'], [20, 'Extra large']] },
      { id: 'side', type: 'pick', label: 'Line up', options: [['', 'Best for this'], ['l', 'Left'], ['c', 'Middle']] },
      { id: 'bold', type: 'switch', label: 'First line in bold', value: true },
      { id: 'line', type: 'switch', label: 'Lines to cut along', when: v => !/^(dl|c6|c5)$/.test(v.size) },
      { id: 'skip', type: 'number', label: 'Labels already used on the first sheet', min: 0, max: 64, value: 0, when: v => !/^(dl|c6|c5)$/.test(v.size) },
      { id: 'each', type: 'number', label: 'How many of each', min: 1, max: 100, value: 1 }
    ],
    async act(job, o, b) {
      if (o === 'col') { const t = $('#tk-text'), c = `[${job.list.cols[+b.dataset.i]}]`, at = document.activeElement === t ? t.selectionStart : t.value.length; t.setRangeText(at && !/[\s\n]$/.test(t.value.slice(0, at)) ? `\n${c}` : c, at, at, 'end'); job.v.text = t.value; return ToolKit.look(60); }
      const list = await DocFill.list(); if (list && job === ToolKit.job) {
        job.list = list; const col = re => list.cols.find(c => re.test(DocFill.en(DocFill.key(c)))), n = col(/name/), lines = [n, col(/address|street/), [col(/city|town|district/), col(/pin|zip|post/)].filter(Boolean)].flat().filter(Boolean);
        if (list.cols.length === 1) job.v.text = `[${list.cols[0]}]`; else if (lines.length) { const [a, z] = [col(/city|town|district/), col(/pin|zip|post/)]; job.v.text = [n && `[${n}]`, col(/address|street/) && `[${col(/address|street/)}]`, [a, z].filter(Boolean).map(c => `[${c}]`).join(' ')].filter(Boolean).join('\n'); }
      }
      if (job === ToolKit.job) return ToolKit.setUp();
    },
    /** The lines of one label for one row; a line with nothing in it is left out. */
    lines(text, list, r) { return text.split('\n').map(l => l.replace(DocFill.RE, (all, k) => { const c = list ? DocFill.column(DocFill.key(k), list.cols) : -1; return list ? (c >= 0 ? r[c] || '' : '') : all; }).replace(/\s+/g, ' ').replace(/^[\s,]+|[\s,]+$/g, '')).filter(Boolean); },
    async run(_, v, { sample, say }) {
      const { list } = ToolKit.job; if (!list && !sample) throw new Error('Choose the list first.'); if (!v.text.trim()) throw new Error('Say what each one says.');
      const [, W, H, cols, rows, w, h, x0, y0, gx, gy] = this.SIZES[v.size], mm = 72 / 25.4, env = cols * rows === 1, badge = v.size === 'badge', L = PdfDraw.L, doc = await L.PDFDocument.create(), per = cols * rows, left = env ? 0 : Math.min(per - 1, Math.max(0, Math.round(v.skip) || 0));
      const people = (list ? list.rows : Array(per).fill([])).flatMap(r => Array(Math.max(1, Math.min(100, Math.round(v.each) || 1))).fill(r)), all = sample ? people.slice(0, per - left) : people, g = Pic.canvas(4, 4).getContext('2d'), wide = (t, z, b) => { g.font = `${b ? 700 : 400} ${z}px Helvetica, Arial, "Noto Sans Devanagari", "Noto Sans Telugu", sans-serif`; return g.measureText(t).width; };
      const wrap = (t, z, b, room) => { const out = ['']; for (const x of t.split(' ')) { const i = out.length - 1, y = out[i] ? `${out[i]} ${x}` : x; if (out[i] && wide(y, z, b) > room) out.push(x); else out[i] = y; } return out; };
      let page = null, none = 0;
      for (const [i, r] of all.entries()) {
        const k = (i + left) % per; if (!page || !k) { page = doc.addPage([W * mm, H * mm]); if (!sample && !(i % 60)) await say(`${i + 1} of ${all.length}`, i / all.length); }
        const X = (x0 + (k % cols) * (w + gx)) * mm, Y = (y0 + Math.floor(k / cols) * (h + gy)) * mm, bw = w * mm, bh = h * mm; if (v.line && !env) PdfDraw.line(page, X, Y, bw, bh);
        const said = this.lines(v.text, list, r); if (!said.length) { none++; continue; }
        const pad = env ? 0 : Math.min(10, bw * .06), mid = v.side ? v.side === 'c' : badge, bx = env ? X + bw * .42 : X + pad, by = env ? Y + bh * .42 : Y + pad * .7, room = env ? bw * .52 : bw - 2 * pad, tall = env ? bh * .5 : bh - pad * 1.4;
        // The largest size at which every line fits.
        let z = +v.big || (badge ? 24 : env ? 15 : 14), set; for (; z > 4; z -= .5) { set = said.flatMap((t, n) => wrap(t, z, v.bold && !n, room).map(s => [s, v.bold && !n])); if (set.length * z * 1.28 <= tall && set.every(([s, b]) => wide(s, z, b) <= room + 1)) break; }
        let y = by + (env ? 0 : (tall - set.length * z * 1.28) / 2) + z * .64; for (const [s, b] of set) { await PdfDraw.words(doc, page, s, { x: mid ? bx + room / 2 : bx, y, size: z, colour: '#111111', opacity: 1, bold: b, align: mid ? .5 : 0 }); y += z * 1.28; }
        if (env && v.from?.trim()) for (const [n, s] of v.from.trim().split('\n').slice(0, 6).entries()) await PdfDraw.words(doc, page, s.trim(), { x: X + 22, y: Y + 26 + n * 12, size: 9, colour: '#333333', opacity: 1, align: 0 });
      }
      const n = doc.getPageCount(); return { files: [PdfDraw.pdf(await doc.save(), `${env ? 'Envelopes' : badge ? 'Name badges' : 'Labels'}${list ? ` for ${Work.safe(list.name, 40)}` : ''}.pdf`)], note: `${Work.many(all.length - none, env ? 'envelope' : badge ? 'badge' : 'label')} on ${Work.many(n, env ? 'page' : 'sheet')}.${none ? ` ${none} had nothing in them.` : ''} Print at actual size, or 100%, so they land in the right place.` };
    }
  }
});
