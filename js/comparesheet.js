/* Fylunor — two files side by side: what changed from one to the other.
 *
 * Any two kinds can be compared by their words, word by word (js/doccompare.js
 * does that part, and its answer is a document with tracked changes). Two
 * spreadsheets are compared cell by cell, whole rows being matched first, so a
 * row put in the middle does not make everything under it look changed. Two
 * PDFs, scans or pictures can also be compared by how their pages look.
 *
 * TWO SCANS WITH NO WORDS IN THEM ARE NEVER CALLED THE SAME. Nothing compared
 * with nothing is equal, and that would be the most dangerous answer here; they
 * are read first, or compared as pictures.
 */
const CompareSheet = {
  /** Nothing said between two marks, even when each is in a bold of its own. */
  beside(a, b) { const r = a.ownerDocument.createRange(); r.setStartAfter(a); r.setEndBefore(b); return !r.collapsed ? !r.toString() && a.closest('p,h1,h2,h3,li,td,th,blockquote') === b.closest('p,h1,h2,h3,li,td,th,blockquote') : a.compareDocumentPosition(b) === 4; },

  /* ================= words ================= */
  /** A document with the changes marked, those that do not count already settled. */
  async words(job) {
    const [a, b] = job.files, { caps, marks } = job.opt, d = FileTools.dom(DocCompare.merge(await Work.html(a), await Work.html(b)));
    if (caps || marks) {
      const plain = s => { let t = s; if (caps) t = t.toLowerCase(); if (marks) t = t.replace(/[^\p{L}\p{M}\p{N}\s]+/gu, ''); return t.replace(/\s+/g, ' ').trim(); }, inline = g => g.els.every(e => e.k === 'ti' || e.k === 'td');
      for (let guard = 0; guard < 50; guard++) {
        const list = DocTrack.groups(d.body), out = []; for (let i = 0; i < list.length; i++) { const g = list[i], n = list[i + 1]; if (!inline(g)) continue; if (n && inline(n) && n.kind !== g.kind && this.beside(g.els.at(-1).el, n.els[0].el) && plain(g.text) === plain(n.text)) { out.push(...g.els, ...n.els); i++; } else if (marks && !plain(g.text) && g.text.trim()) out.push(...g.els); }
        if (!out.length) break; DocTrack.settle(out, true, d.body);
      }
    }
    return d;
  },

  /* ================= spreadsheets ================= */
  /** The rows of two tables matched up: [[i or -1, j or -1]] */
  rows(A, B, key) {
    if (key >= 0) { const id = r => String(r[key] ?? '').trim().toLowerCase(), at = new Map(); B.forEach((r, j) => { const k = id(r); if (k && !at.has(k)) at.set(k, j); }); const used = new Set(), to = A.map(r => { const j = at.get(id(r)); if (j === undefined || used.has(j)) return -1; used.add(j); return j; }), out = []; let i = 0; const gone = () => { while (i < A.length && to[i] < 0) out.push([i++, -1]); }, back = new Map(to.map((j, i) => [j, i])); gone(); for (let j = 0; j < B.length; j++) { const p = used.has(j) ? back.get(j) : -1; out.push([p, j]); if (p >= i) { i = p + 1; gone(); } } return out; }
    const say = r => r.join('\u0001').replace(/\u0001+$/, ''), meet = DocCompare.same(A.map(say), B.map(say)), out = [], like = (x, y) => { let n = 0, m = 0; for (let c = 0; c < Math.max(x.length, y.length); c++) { const p = x[c] ?? '', q = y[c] ?? ''; if (p === '' && q === '') continue; m++; if (p === q) n++; } return m ? n / m : 0; }; let i = 0, j = 0;
    for (const [x, y] of [...meet, [A.length, B.length]]) {
      while (i < x || j < y) {
        if (i >= x) out.push([-1, j++]); else if (j >= y) out.push([i++, -1]);
        else { // The nearest row that is mostly the same; failing that, the row opposite.
          let far = 0, near = false; for (let k = 0; k < 12; k++) { if (j + k < y && like(A[i], B[j + k]) >= .5) { far = k; near = true; break; } else if (i + k < x && like(A[i + k], B[j]) >= .5) { far = -k; near = true; break; } }
          while (far > 0) { out.push([-1, j++]); far--; } while (far < 0) { out.push([i++, -1]); far++; }
          if (!near && x - i !== y - j) { if (x - i > y - j) out.push([i++, -1]); else out.push([-1, j++]); } else out.push([i++, j++]);
        }
      }
      if (x < A.length && y < B.length) out.push([x, y]); i = x + 1; j = y + 1;
    }
    return out;
  },
  sheets(job) {
    const [a, b] = job.files, S = [a, b].map(f => f.book.sheets), one = S[0].length === 1 && S[1].length === 1, used = new Set(), out = [];
    const low = s => job.opt.caps ? s.toLowerCase() : s, vals = (f, i) => FileTools.values(f.book, i).map(r => r.map(x => low(String(x ?? '').trim())));
    for (const [j, s] of S[1].entries()) {
      const i = one ? 0 : S[0].findIndex(x => x.name.toLowerCase() === s.name.toLowerCase()); if (i < 0) { out.push({ name: s.name, only: 'new', j }); continue; } used.add(i);
      const A = vals(a, i), B = vals(b, j), topA = A[0] || [], topB = B[0] || [], named = topB.filter(Boolean).length > 1 && new Set(topB.filter(Boolean)).size === topB.filter(Boolean).length && topB.filter(h => h && topA.includes(h)).length >= topB.filter(Boolean).length / 2;
      // Columns are matched by their headings when they have any, so one that moved is not a change.
      const cols = named ? [...topB.map((h, c) => [h ? topA.indexOf(h) : topA[c] ? -1 : c, c]), ...topA.map((h, c) => [c, -1]).filter(([c]) => topA[c] && !topB.includes(topA[c]))] : Array.from({ length: Math.max(0, ...A.map(r => r.length), ...B.map(r => r.length)) }, (_, c) => [c, c]);
      const key = job.opt.key === '' ? -1 : cols.findIndex(([, c]) => c === +job.opt.key), row = (r, k) => cols.map(c => c[k] < 0 ? '' : r[c[k]] ?? ''), P = A.map(r => row(r, 0)), Q = B.map(r => row(r, 1)), heads = named ? cols.map(([x, y]) => String(FileTools.one(y >= 0 ? b.book : a.book, y >= 0 ? j : i, y >= 0 ? y : x, 0))) : cols.map((_, c) => `Column ${colName(c)}`);
      const list = this.rows(P, Q, key).map(([x, y]) => { if (x < 0) return Q[y].some(Boolean) ? { kind: 'add', y } : null; if (y < 0) return P[x].some(Boolean) ? { kind: 'del', x } : null; const at = cols.map((_, c) => c).filter(c => P[x][c] !== Q[y][c]); return at.length ? { kind: 'cell', x, y, at } : { kind: 'same', x, y }; }).filter(Boolean);
      out.push({ name: s.name, i, j, cols, heads, named, rows: list });
    }
    S[0].forEach((s, i) => { if (!used.has(i)) out.push({ name: s.name, only: 'old', i }); });
    return out;
  },
  cell(f, i, c, r) { return c < 0 || r === undefined ? '' : String(FileTools.one(f.book, i, c, r) ?? ''); },
  /** The newer spreadsheet with its changes coloured, and what was there before beside them. */
  coloured(job) {
    const [a, b] = job.files, used = new Set();
    return { at: 0, sheets: job.tabs.map(t => {
      const s = SheetBook.blank(FileTools.sheetName(t.name, used)), put = (c, r, v, bg) => { const k = refOf(c, r); if (v !== '') s.cells[k] = /^[=+]/.test(v) ? `'${v}` : v; if (bg) s.style[k] = { bg }; };
      if (t.only) { const f = t.only === 'new' ? b : a, i = t.only === 'new' ? t.j : t.i; FileTools.values(f.book, i).forEach((r, y) => r.forEach((x, c) => put(c, y, String(x ?? ''), t.only === 'new' ? '#D6F2E3' : '#FADADA'))); return s; }
      const wide = t.cols.length; t.rows.forEach((r, y) => { t.cols.forEach(([x, c], k) => { if (r.kind === 'del') put(k, y, this.cell(a, t.i, x, r.x), '#FADADA'); else put(k, y, this.cell(b, t.j, c, r.y), r.kind === 'add' ? '#D6F2E3' : r.at?.includes(k) ? '#FFF1B8' : ''); });
        const note = r.kind === 'add' ? 'New row' : r.kind === 'del' ? 'Taken out' : r.kind === 'cell' ? r.at.map(k => `${t.heads[k]} was ${this.cell(a, t.i, t.cols[k][0], r.x) || 'empty'}`).join('; ') : ''; if (note) put(wide, y, note); });
      s.width = { ...(b.book.sheets[t.j].width || {}), [colName(wide)]: 260 }; return s;
    }) };
  },

  /* ================= how the pages look ================= */
  /** Where two pictures of a page differ: boxes in parts of the page, from the top left. */
  spots(A, B) {
    const W = 300, H = Math.round(W * Math.max(A.height / A.width, B.height / B.width)), get = c => { const k = Pic.canvas(W, H), g = k.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.drawImage(c, 0, 0, W, c.height * W / c.width); return g.getImageData(0, 0, W, H).data; }, p = get(A), q = get(B), Z = 6, X = Math.ceil(W / Z), Y = Math.ceil(H / Z), on = new Uint8Array(X * Y), box = [];
    for (let y = 0; y < Y; y++) for (let x = 0; x < X; x++) { let n = 0; for (let j = y * Z; j < Math.min(H, y * Z + Z); j++) for (let i = x * Z; i < Math.min(W, x * Z + Z); i++) { const k = (j * W + i) * 4; if (Math.abs(p[k] - q[k]) + Math.abs(p[k + 1] - q[k + 1]) + Math.abs(p[k + 2] - q[k + 2]) > 110) n++; } if (n > 2) on[y * X + x] = 1; }
    for (let s = 0; s < on.length; s++) if (on[s] === 1) { const b = [X, Y, 0, 0], go = [s]; on[s] = 2; while (go.length) { const k = go.pop(), x = k % X, y = (k / X) | 0; b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x + 1); b[3] = Math.max(b[3], y + 1); for (let dy = -2; dy <= 2; dy++) for (let dx = -3; dx <= 3; dx++) { const i = x + dx, j = y + dy; if (i >= 0 && j >= 0 && i < X && j < Y && on[j * X + i] === 1) { on[j * X + i] = 2; go.push(j * X + i); } } } box.push([b[0] * Z / W, b[1] * Z / W, (b[2] - b[0]) * Z / W, (b[3] - b[1]) * Z / W]); }
    return box;
  },
  async look(job, say) {
    const open = await Promise.all(job.files.map(async f => PdfView.open(new Uint8Array(await Work.pdf(f)).slice()))), n = Math.max(...open.map(p => p.numPages)), out = []; job.close?.(); job.close = () => { open.forEach(p => PdfView.close(p)); job.close = null; };
    job.page = async (which, i, wide) => i < open[which].numPages ? (await PdfView.renderPage(open[which], i + 1, { targetWidth: wide, own: true })).canvas : null;
    for (let i = 0; i < Math.min(n, 300); i++) { await say(`Page ${i + 1} of ${n}`, i / n); const [a, b] = [await job.page(0, i, 420), await job.page(1, i, 420)]; out.push(!a ? 'new' : !b ? 'old' : this.spots(a, b)); }
    return out;
  },

  /* ================= the screen ================= */
  looks: job => job.files.every(f => Work.paged(f) || f.kind === 'image'),
  async open(job) {
    const T = ToolKit.T['file-compare'], [a, b] = job.files; job.opt ||= { caps: false, marks: false, key: '' }; job.way ||= a.kind === 'sheet' && b.kind === 'sheet' ? 'cells' : 'words'; job.see ||= 'both';
    if (job.way === 'words') {
      const todo = []; for (const f of job.files) if (await Work.unread(f)) todo.push(f);
      if (todo.length) {
        const pick = await Dialog.choose({ title: 'There are no words to compare yet', message: `${todo.map(f => f.name).join(' and ')} ${todo.length > 1 ? 'are pictures' : 'is a picture'} of words. The words can be read first, on this device. Letters can be read wrong, so look at the changes it finds.`, options: [{ value: 'read', label: 'Read the words, then compare', detail: 'Takes a few seconds for each page', icon: 'i-ocr' }, ...(this.looks(job) ? [{ value: 'look', label: 'Compare how the pages look', detail: 'Shows every place that is different', icon: 'i-image' }] : [])] }); if (!pick) return;
        if (pick === 'look') job.way = 'pages'; else for (const f of todo) { this.busy(T, `Reading ${f.name}`); const here = Sheet.still(); if (!await Work.read(f, this.say)) { if (here()) ToolKit.show(`${ToolKit.head('No words were found', f.name)}<p class="tiny" style="margin-top:var(--s4)">So the two were not compared, and they were not found to be the same.</p><div class="tk-foot"><button class="btn btn-quiet" data-act="close-sheet">Close</button></div>`); return; } if (!here()) return; }
      }
    }
    this.busy(T, `${a.name} and ${b.name}`); const here = Sheet.still(); await new Promise(r => setTimeout(r, 30));
    if (job.way === 'cells') job.tabs = this.sheets(job); else if (job.way === 'pages') job.diff ||= await this.look(job, this.say); else job.dom = await this.words(job);
    if (here()) this.draw(job); else job.close?.();
  },
  busy(T, text) { ToolKit.show(`${ToolKit.head(T.title, text)}<p class="tiny" id="tk-say" style="margin-top:var(--s5)" role="status">Comparing</p><div class="ocr-bar" style="margin-top:var(--s2)"><i id="tk-bar" style="width:20%"></i></div>`); },
  say: async (t, p) => { const s = $('#tk-say'), b = $('#tk-bar'); if (s) s.textContent = t; if (b) b.style.width = `${Math.round(6 + p * 94)}%`; await new Promise(r => setTimeout(r)); },

  draw(job) {
    const [a, b] = job.files, w = job.way, chip = (o, v, l, on) => `<button class="chip${on ? ' on' : ''}" aria-pressed="${on}" data-tk="own" data-o="${o}" data-v="${v}">${l}</button>`, ways = [...(a.kind === 'sheet' && b.kind === 'sheet' ? [['cells', 'Cells']] : []), ['words', 'Words'], ...(this.looks(job) ? [['pages', 'How it looks']] : [])], flip = (k, l) => chip('opt', k, l, job.opt[k]);
    const list = w === 'cells' ? this.cells(job) : null, cols = w === 'cells' && job.tabs.find(t => t.named);
    ToolKit.show(`<div class="cs">${ToolKit.head('What changed', '')}
      <div class="cs-two"><span><small>Older</small>${esc(a.name)}</span><button data-tk="own" data-o="swap" aria-label="Turn the two around">${icon('i-compare')}</button><span><small>Newer</small>${esc(b.name)}</span></div>
      ${ways.length > 1 ? `<div class="tk-chips cs-bar">${ways.map(([v, l]) => chip('way', v, l, v === w)).join('')}</div>` : ''}
      <p class="cs-sum" id="cs-sum" role="status"></p>
      ${w === 'words' ? `<div class="tk-chips cs-bar">${[['both', 'Both'], ['old', 'Older'], ['new', 'Newer'], ['only', 'Only changes']].map(([v, l]) => chip('see', v, l, v === job.see)).join('')}</div><div class="cs-page doc-surface no-swipe" id="cs-page"></div>` : w === 'pages' ? `<div class="tk-chips cs-bar">${[['new', 'Newer'], ['old', 'Older']].map(([v, l]) => chip('face', v, l, v === (job.face ||= 'new'))).join('')}</div><div class="cs-look no-swipe" id="cs-look"></div>` : `<div class="wk-list cs-list no-swipe" id="cs-list">${list}</div>`}
      ${w === 'cells' ? '' : `<div class="fm-turn"><button type="button" class="etool" data-tk="own" data-o="prev" aria-label="Change before">${icon('i-chev')}</button><output id="cs-at" aria-live="polite"></output><button type="button" class="etool" id="cs-next" data-tk="own" data-o="next" aria-label="Next change">${icon('i-chev')}</button></div>`}
      ${w === 'pages' ? '' : `<div class="tk-row"><span class="tk-label">Do not count</span><div class="tk-chips">${flip('caps', 'Capital letters')}${w === 'words' ? flip('marks', 'Commas and full stops') : ''}</div></div>`}
      ${cols ? `<div class="tk-row"><label class="tk-label" for="cs-key">Rows belong together when this is the same</label><select class="ds-input" id="cs-key" data-own="key"><option value="">Whatever fits best</option>${cols.cols.map(([, c], k) => c >= 0 ? `<option value="${c}"${String(c) === job.opt.key ? ' selected' : ''}>${esc(cols.heads[k])}</option>` : '').join('')}</select></div>` : ''}
      <div class="tk-foot">${w === 'words' ? '<button class="btn btn-ghost" data-tk="own" data-o="doc">Save as a document, changes marked</button><button class="btn btn-ghost" data-tk="own" data-o="pdf">Save as a PDF report</button>' : w === 'cells' ? '<button class="btn btn-ghost" data-tk="own" data-o="sheet">Save a coloured spreadsheet</button>' : '<button class="btn btn-ghost" data-tk="own" data-o="marks">Save the marked pages as a PDF</button>'}<button class="btn btn-quiet" data-act="close-sheet">Close</button></div></div>`);
    if (w === 'words') this.paint(job); else if (w === 'pages') this.turn(job, job.diff.findIndex(d => d.length)); else this.sum(job);
  },
  sum(job, more = '') {
    const o = $('#cs-sum'); if (!o) return; let t, same = false;
    if (job.way === 'words') { const w = k => job.groups.filter(g => g.kind === k).reduce((n, g) => n + Work.words(g.text).length, 0), [x, y] = [w('add'), w('del')]; same = !job.groups.length; t = same ? 'Every word is the same.' : `${Work.many(job.places.length, 'place')} changed: ${Work.many(x, 'word')} added, ${y.toLocaleString('en-IN')} taken out.`; }
    else if (job.way === 'pages') { const n = job.diff.filter(d => d.length).length; same = !n; t = same ? 'Every page looks the same.' : `${n} of ${Work.many(job.diff.length, 'page')} ${n === 1 ? 'looks' : 'look'} different.`; }
    else { const c = { cell: 0, add: 0, del: 0 }; for (const r of job.tabs.flatMap(t => t.rows || [])) if (r.kind === 'cell') c.cell += r.at.length; else if (r.kind in c) c[r.kind]++; const only = job.tabs.filter(t => t.only).length; same = !c.cell && !c.add && !c.del && !only; t = same ? 'Every cell is the same.' : [c.cell && `${Work.many(c.cell, 'cell')} changed`, c.add && `${Work.many(c.add, 'row')} added`, c.del && `${Work.many(c.del, 'row')} taken out`, only && `${Work.many(only, 'tab')} in only one of them`].filter(Boolean).join(', ') + '.'; }
    o.textContent = `${t}${more}`; o.classList.toggle('is-same', same);
  },

  paint(job) {
    const box = $('#cs-page'); box.className = `cs-page doc-surface no-swipe is-${job.see}`; box.innerHTML = DocHtml.clean(job.dom.body.innerHTML); job.groups = DocTrack.groups(box); job.at = -1;
    // Words taken out and the ones put in their place are one change to look at, not two.
    job.places = []; for (const g of job.groups) { const last = job.places.at(-1); if (last && last.kind !== g.kind && !last.two && /^t/.test(last.els.at(-1).k + g.els[0].k) && this.beside(last.els.at(-1).el, g.els[0].el)) { last.els = [...last.els, ...g.els]; last.two = true; } else job.places.push({ kind: g.kind, els: g.els }); }
    for (const n of box.children) if (!n.matches('.ti,.td,[data-pi],[data-pd]') && !n.querySelector('.ti,.td,[data-pi],[data-pd]')) n.classList.add('is-same');
    this.sum(job, job.see === 'only' && !job.groups.length ? '' : ' Colours, sizes and pictures that moved are not looked at.'); this.count(job);
  },
  count(job) { const o = $('#cs-at'), n = job.way === 'words' ? job.places.length : job.diff.length; if (o) o.textContent = job.way === 'words' ? n ? job.at < 0 ? Work.many(n, 'change') : `${job.at + 1} of ${n}` : 'No changes' : `Page ${job.pg + 1} of ${n}`; },
  step(job, by) {
    if (job.way === 'pages') { const n = job.diff.length, has = job.diff.some(d => d.length); let i = job.pg; do i = (i + by + n) % n; while (has && !job.diff[i].length && i !== job.pg); return this.turn(job, i); }
    const n = job.places.length, box = $('#cs-page'); if (!n) return; if (/^(old|new)$/.test(job.see)) { job.see = 'both'; const at = job.at; this.draw(job); job.at = at; return this.step(job, by); }
    job.at = job.at < 0 ? by > 0 ? 0 : n - 1 : (job.at + by + n) % n; box.querySelectorAll('.is-now').forEach(x => x.classList.remove('is-now')); const g = job.places[job.at]; for (const { el } of g.els) el.classList.add('is-now');
    const el = g.els[0].el, r = el.getBoundingClientRect(), b = box.getBoundingClientRect(); box.scrollBy({ top: r.top - b.top - box.clientHeight * .35, behavior: 'smooth' }); this.count(job);
  },
  async turn(job, i) {
    job.pg = Math.max(0, i); this.sum(job); this.count(job); const box = $('#cs-look'), d = job.diff[job.pg], turn = job.turning = (job.turning || 0) + 1; let which = job.face === 'old' ? 0 : 1, c = await job.page(which, job.pg, 720).catch(() => null); if (turn !== job.turning || !box.isConnected) return;
    if (!c) { box.innerHTML = `<p class="tk-none">This page is only in the ${which ? 'older' : 'newer'} file.</p>`; return; }
    c.setAttribute('role', 'img'); c.setAttribute('aria-label', `Page ${job.pg + 1}`); const p = document.createElement('div'); p.className = 'cs-sheet'; p.append(c); if (Array.isArray(d)) for (const [x, y, w, h] of d) { const m = document.createElement('i'); m.style.cssText = `left:${x * 100}%;top:${y * c.width / c.height * 100}%;width:${w * 100}%;height:${h * c.width / c.height * 100}%`; p.append(m); } box.replaceChildren(p);
    if (typeof d === 'string') box.insertAdjacentHTML('beforeend', `<p class="tk-none">This page is only in the ${d === 'new' ? 'newer' : 'older'} file.</p>`);
  },
  cells(job) {
    const [a, b] = job.files, many = job.tabs.length > 1, out = []; let n = 0; const MOST = 400;
    for (const t of job.tabs) {
      if (t.only) { out.push(`<p class="wk-head">${esc(t.name)}</p><p class="wk-row">This tab is only in the ${t.only === 'new' ? 'newer' : 'older'} file.</p>`); continue; }
      const rows = t.rows.filter(r => r.kind !== 'same'); if (many) out.push(`<p class="wk-head">${esc(t.name)}</p>${rows.length ? '' : '<p class="wk-row">Nothing changed.</p>'}`);
      for (const r of rows) {
        if (++n > MOST) continue; const who = this.cell(r.kind === 'del' ? a : b, r.kind === 'del' ? t.i : t.j, t.cols.find(c => c[r.kind === 'del' ? 0 : 1] >= 0)?.[r.kind === 'del' ? 0 : 1] ?? 0, r.kind === 'del' ? r.x : r.y), full = (f, i, k, y) => t.cols.map(c => this.cell(f, i, c[k], y)).filter(Boolean).slice(0, 6).join(', ');
        out.push(r.kind === 'cell' ? `<div class="wk-row"><small>Row ${r.y + 1}${who ? ` · ${esc(who.slice(0, 40))}` : ''}</small>${r.at.map(k => `<p><b>${esc(t.heads[k])}</b> <del>${esc(this.cell(a, t.i, t.cols[k][0], r.x) || 'empty')}</del> <ins>${esc(this.cell(b, t.j, t.cols[k][1], r.y) || 'empty')}</ins></p>`).join('')}</div>` : r.kind === 'add' ? `<div class="wk-row"><small>Row ${r.y + 1}, new</small><p><ins>${esc(full(b, t.j, 1, r.y))}</ins></p></div>` : `<div class="wk-row"><small>Row ${r.x + 1} of the older one, taken out</small><p><del>${esc(full(a, t.i, 0, r.x))}</del></p></div>`);
      }
    }
    if (n > MOST) out.push(`<p class="tiny">and ${n - MOST} more rows. The coloured spreadsheet has them all.</p>`); return out.join('') || '<p class="tk-none" style="margin:auto">There is nothing to show.</p>';
  },

  /* ================= keeping it ================= */
  /** The marks as ordinary colours, for a file nobody will accept or reject changes in. */
  baked(d) {
    const b = FileTools.dom(DocHtml.clean(d.body.innerHTML)); for (const n of b.querySelectorAll('.ti,.td')) { const s = b.createElement('span'), add = n.matches('.ti'); s.style.color = add ? '#0B6B4F' : '#B42318'; s.style.backgroundColor = add ? '#DDF5EA' : '#FBE3E1'; const w = b.createElement(add ? 'u' : 's'); w.append(...n.childNodes); s.append(w); n.replaceWith(s); }
    for (const k of ['data-pi', 'data-pd']) for (const n of b.querySelectorAll(`[${k}]`)) n.removeAttribute(k); return b.body.innerHTML;
  },
  async keep(job, o) {
    const [a, b] = job.files, name = Work.safe(`${ToolKit.base(b.name)} compared`), sum = $('#cs-sum')?.textContent || '', page = b.page || a.page || null; let files;
    if (o === 'doc') files = [FileTools.doc(name, DocHtml.clean(job.dom.body.innerHTML), page)];
    else if (o === 'sheet') files = [FileTools.sheet(name, this.coloured(job))];
    else if (o === 'pdf') files = [PdfDraw.pdf(await DocPdf.build(DocHtml.clean(`<h1>What changed</h1><p><b>Older:</b> ${esc(a.name)}<br><b>Newer:</b> ${esc(b.name)}<br><b>Compared:</b> ${esc(PdfDraw.day())}</p><p>${esc(sum)}</p><p><span style="color:#0B6B4F;background-color:#DDF5EA"><u>Added words</u></span> &nbsp; <span style="color:#B42318;background-color:#FBE3E1"><s>Words taken out</s></span></p><hr>`) + this.baked(job.dom), page, name), `${name}.pdf`)];
    else {
      const f = job.files[1], out = await PdfDraw.flat({ bytes: new Uint8Array(await Work.pdf(f)).slice() }), L = PdfDraw.L, keep = []; out.getPages().forEach((p, i) => { const d = job.diff[i]; if (!d?.length) return; keep.push(i); const { m, w, h } = PdfMark.view(p), all = Array.isArray(d) ? d.map(q => [q[0] * w, q[1] * w, q[2] * w, q[3] * w]) : [[4, 4, w - 8, h - 8]]; p.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(...m), L.setLineWidth(1.4), L.setStrokingRgbColor(.78, .16, .16), ...all.map(q => L.rectangle(...q)), L.stroke(), L.popGraphicsState()); });
      if (!keep.length) return toast('No page of the newer file is different'); files = [PdfDraw.pdf(await PdfMark.pick(new Uint8Array(await out.save()), keep), `${name}.pdf`)];
    }
    job.out = { files, note: o === 'doc' ? 'Open it to accept or reject each change.' : '' }; ToolKit.done();
  }
};

ToolKit.add({
  'file-compare': {
    title: 'Compare two files', sub: 'See every word, cell or page that changed.', takes: 'work', two: ['First, the older file', 'Now the newer file'], min: 2, paste: 'Paste words instead',
    own: job => CompareSheet.open(job),
    typed(job, el) { job.opt.key = el.value; CompareSheet.open(job).catch(err => toast(err.message)); },
    async act(job, o, b) {
      const v = b.dataset.v, C = CompareSheet;
      switch (o) {
        case 'swap': job.files.reverse(); job.close?.(); job.diff = null; job.opt.key = ''; return C.open(job);
        case 'way': job.way = v; return C.open(job);
        case 'opt': job.opt[v] = !job.opt[v]; return C.open(job);
        case 'see': case 'face': job[o] = v; for (const x of $$(`.cs [data-o="${o}"]`)) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); } return o === 'see' ? C.paint(job) : C.turn(job, job.pg);
        case 'prev': return C.step(job, -1); case 'next': return C.step(job, 1);
        default: return C.keep(job, o);
      }
    }
  }
});
