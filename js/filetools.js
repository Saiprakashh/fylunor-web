/* Fylunor — quick tools for documents, spreadsheets and ZIP files, and the hidden
 * details of a picture (the picture tools are in js/pictools.js).
 * Each is a description and one `run`; the sheet itself is js/toolkit.js.
 */

const FileTools = {
  /** The most dots a picture made here may have: more than this and phones give up. */
  room(w, h) { return Math.min(1, 12000 / Math.max(w, h), Math.sqrt(5e7 / (w * h))); },
  TYPES: [['jpeg', 'JPG'], ['png', 'PNG'], ['webp', 'WebP']],
  BACK: [['#FFFFFF', 'White'], ['#111827', 'Black'], ['#E5E7EB', 'Grey'], ['#DDEBE8', 'Pale green']],
  async picture(c, type, name, q = .9) {
    if (type === 'jpeg') { const d = Pic.canvas(c.width, c.height), g = d.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, d.width, d.height); g.drawImage(c, 0, 0); c = d; }
    return { name: `${name}.${type === 'jpeg' ? 'jpg' : type}`, kind: 'image', blob: await Pic.encode(c, `image/${type}`, q) };
  },
  scale: (f, sample) => sample ? Math.min(1, 700 / Math.max(f.w, f.h)) : 1,

  /* ---------- what a picture says about you ---------- */
  /** @returns { bytes, found: [words] } The picture itself is not touched, so nothing is lost from it. */
  strip(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), found = new Set(), parts = [], tag = (i, n = 4) => String.fromCharCode(...b.subarray(i, i + n));
    if (b[0] === 0xFF && b[1] === 0xD8) {
      let i = 2, turn = 1; parts.push(b.subarray(0, 2)); const at = parts.length;
      while (i + 4 <= b.length && b[i] === 0xFF) {
        const m = b[i + 1]; if (m === 0xD9) break; if (m === 0xFF) { i++; continue; } const n = v.getUint16(i + 2), end = i + 2 + n, name = tag(i + 4, Math.min(12, n));
        if (m === 0xE1) { if (name.startsWith('Exif')) turn = this.exif(b.subarray(i + 10, end), found) || turn; else found.add('editing notes'); }
        else if (m === 0xFE || m === 0xED) found.add('editing notes'); else if (m > 0xE0 && m < 0xF0 && m !== 0xEE && !name.startsWith('ICC_PROFILE')) { /* a maker's own notes */ } else parts.push(b.subarray(i, end));
        i = end; if (m === 0xDA) { const from = i; while (i + 1 < b.length && !(b[i] === 0xFF && b[i + 1] !== 0 && !(b[i + 1] >= 0xD0 && b[i + 1] <= 0xD7) && b[i + 1] !== 0xFF)) i++; parts.push(b.subarray(from, i)); }
      }
      parts.push(new Uint8Array([0xFF, 0xD9]));
      // Which way up it is has to stay, or the picture would come out on its side.
      if (turn > 1) parts.splice(at, 0, new Uint8Array([0xFF, 0xE1, 0, 34, 69, 120, 105, 102, 0, 0, 77, 77, 0, 42, 0, 0, 0, 8, 0, 1, 1, 18, 0, 3, 0, 0, 0, 1, 0, turn, 0, 0, 0, 0, 0, 0]));
    } else if (b[0] === 0x89 && tag(1, 3) === 'PNG') {
      let turn = 0; parts.push(b.subarray(0, 8)); for (let i = 8; i + 12 <= b.length;) { const n = v.getUint32(i), t = tag(i + 4), end = i + 12 + n; if (t === 'eXIf') turn = this.exif(b.subarray(i + 8, i + 8 + n), found); else if (/^([tz]TXt|tEXt|iTXt|tIME)$/.test(t)) found.add('editing notes'); else parts.push(b.subarray(i, end)); i = end; if (t === 'IEND') break; }
      if (turn > 1) { const s = new Uint8Array([0, 0, 0, 26, 101, 88, 73, 102, 77, 77, 0, 42, 0, 0, 0, 8, 0, 1, 1, 18, 0, 3, 0, 0, 0, 1, 0, turn, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]); new DataView(s.buffer).setUint32(34, crc32(s.subarray(4, 34))); parts.splice(2, 0, s); }
    } else if (tag(0) === 'RIFF' && tag(8) === 'WEBP') {
      parts.push(b.slice(0, 12)); for (let i = 12; i + 8 <= b.length;) { const n = v.getUint32(i + 4, true), t = tag(i), end = Math.min(b.length, i + 8 + n + (n & 1)); if (t === 'EXIF') this.exif(b.subarray(i + 8, end), found); else if (t === 'XMP ') found.add('editing notes'); else { const s = b.slice(i, end); if (t === 'VP8X') s[8] &= ~0x0C; parts.push(s); } i = end; }
      new DataView(parts[0].buffer).setUint32(4, parts.reduce((n, p) => n + p.length, 0) - 8, true);
    } else return null;
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return { bytes: out, found: [...found] };
  },
  /** Which way up it is, noting on the way what else is said. */
  exif(b, found) {
    if (b[0] === 0x45 && b[1] === 0x78) b = b.subarray(6);
    try {
      const v = new DataView(b.buffer, b.byteOffset, b.byteLength), le = b[0] === 0x49, u16 = o => v.getUint16(o, le), u32 = o => v.getUint32(o, le), at = u32(4), n = u16(at); let turn = 0;
      for (let i = 0; i < n; i++) { const o = at + 2 + i * 12, t = u16(o); if (t === 0x112) turn = u16(o + 8); if (t === 0x10F || t === 0x110) found.add('the camera or phone'); if (t === 0x132 || t === 0x8769) found.add('the date and time'); if (t === 0x8825) { const g = u32(o + 8), k = u16(g); for (let j = 0; j < k; j++) if (u16(g + 2 + j * 12) === 2) found.add('the place'); } }
      return turn >= 1 && turn <= 8 ? turn : 0;
    } catch { return 0; }
  },
  say(list) { const order = ['the place', 'the date and time', 'the camera or phone', 'editing notes'], l = order.filter(x => list.includes(x)); return l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0] || ''; },

  /* ---------- documents ---------- */
  dom(html) { const d = document.implementation.createHTMLDocument(''); d.body.innerHTML = html; return d; },
  doc(name, content, page) { return { name: ToolKit.base(name), kind: 'doc', content, props: page ? { page } : undefined, blob: new Blob([content], { type: 'text/html' }) }; },
  sheet(name, book) { const content = SheetBook.save(book); return { name: ToolKit.base(name), kind: 'sheet', content, blob: new Blob([content], { type: 'text/csv' }) }; },
  /** Change words wherever they are, even when part of them is bold. Returns how many.
      `to` can be a function of the match: null leaves that one as it is. */
  swap(root, find, to, mark = false) {
    let n = 0;
    for (const b of root.querySelectorAll('h1,h2,h3,p,li,td,th,blockquote,pre')) {
      const w = root.ownerDocument.createTreeWalker(b, NodeFilter.SHOW_TEXT), bits = []; let all = '';
      for (let t = w.nextNode(); t; t = w.nextNode()) if (t.parentElement.closest('h1,h2,h3,p,li,td,th,blockquote,pre') === b && !t.parentElement.closest('.td,.xr,.eq,.shp')) { bits.push([t, all.length]); all += t.data; }
      const hits = [...all.matchAll(find)].filter(m => m[0]).map(m => [m, typeof to === 'function' ? to(m, all) : to]).filter(h => h[1] !== null);
      for (const [m, put] of hits.reverse()) {
        const a = m.index, z = a + m[0].length; n++; let first = true;
        for (const [t, at] of bits) {
          const s = Math.max(a, at), e = Math.min(z, at + t.data.length); if (s >= e) continue; t.data = t.data.slice(0, s - at) + (first ? put : '') + t.data.slice(e - at);
          if (first && mark && put) { const mid = t.splitText(s - at); mid.splitText(put.length); const w = root.ownerDocument.createElement('span'); w.style.backgroundColor = '#fff3a3'; mid.replaceWith(w); w.append(mid); }
          first = false;
        }
      }
      for (const el of b.querySelectorAll('b,i,u,s,a,span:not([class])')) if (!el.textContent && !el.querySelector('img,br')) el.remove();
    }
    return n;
  },
  sheetName(name, used) { let s = ToolKit.base(name).replace(/[[\]:*?/\\']/g, ' ').trim().slice(0, 28) || 'Sheet', n = 2, t = s; while (used.has(t.toLowerCase())) t = `${s.slice(0, 25)} ${n++}`; used.add(t.toLowerCase()); return t; },
  /** Every value on a tab as it is shown, row by row. */
  values(book, i, shown = true) { const was = SheetCalc.book; SheetCalc.use(book); try { const [w, h] = SheetCalc.size(book.sheets[i]); return Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => { const ref = refOf(c, r); if (shown) return String(SheetCalc.show(ref, i)); const v = SheetCalc.value(ref, i); return v ?? ''; })); } finally { if (was) SheetCalc.use(was); } }
};

/* =========================================================
   Pictures
   ========================================================= */
/* =========================================================
   Documents and spreadsheets
   ========================================================= */
ToolKit.add({
  'doc-join': {
    title: 'Join documents', sub: 'Several documents as one, Word files too.', takes: 'doc', many: true, min: 2, sample: 0, go: 'Join them',
    fields: [{ type: 'order', label: 'Order' }, { id: 'gap', type: 'pick', label: 'Between them', options: [['page', 'A new page'], ['line', 'A line'], ['', 'Nothing']] }, { id: 'head', type: 'switch', label: 'Put each file’s name above it' }],
    async run(files, v) {
      let toc = false; const html = files.map((f, i) => { const d = FileTools.dom(f.html); for (const el of d.querySelectorAll('[data-id],[data-to],[data-c]')) for (const k of ['data-id', 'data-to', 'data-c']) if (i && el.getAttribute(k)) el.setAttribute(k, `${el.getAttribute(k)}j${i}`); for (const t of d.querySelectorAll('ol.toc:not(.refs)')) { if (toc) t.remove(); toc = true; } if (v.head) d.body.insertAdjacentHTML('afterbegin', `<h1>${esc(ToolKit.base(f.name))}</h1>`); return d.body.innerHTML; });
      return [FileTools.doc(`${ToolKit.base(files[0].name)} and ${files.length - 1} more`, DocHtml.clean(html.join({ page: '<hr class="pb">', line: '<hr>', '': '' }[v.gap])), files[0].page)];
    }
  },
  'doc-saveas': {
    title: 'Change the kind of file', sub: 'Word, PDF, OpenDocument, e-book and more, many at once.', takes: 'doc', many: true, sample: 0, go: 'Change them',
    fields: [{ id: 'to', type: 'pick', label: 'Make it', options: [['docx', 'Word'], ['pdf', 'PDF'], ...Object.entries(DocOut.TYPES).map(([k, [a]]) => [k, a]), ['txt', 'Plain text']] }, { type: 'note', label: 'Word and PDF keep everything. The others keep the words, headings, lists, tables, links and pictures.' }],
    async run(files, v, { say }) { const out = []; for (const [i, f] of files.entries()) { await say(f.name, i / files.length); out.push(await DocOut.file(v.to, f)); } return out; }
  },
  'doc-replace': {
    title: 'Change words everywhere', sub: 'Find a word and change it in many documents at once.', takes: 'doc', many: true, sample: 0, go: 'Change them',
    fields: [{ id: 'find', type: 'text', label: 'Find', placeholder: 'Old name' }, { id: 'to', type: 'text', label: 'Change it to', placeholder: 'New name' }, { id: 'case', type: 'switch', label: 'Capital letters must match' }, { id: 'whole', type: 'switch', label: 'Whole words only', value: true }],
    async run(files, v) {
      if (!v.find) throw new Error('Type the words to look for first.'); const q = v.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), L = '[\\p{L}\\p{M}\\p{N}_]', find = new RegExp(v.whole ? `(?<!${L})${q}(?!${L})` : q, `gu${v.case ? '' : 'i'}`), out = []; let n = 0;
      for (const f of files) { const d = FileTools.dom(f.html), k = FileTools.swap(d.body, find, v.to); if (k) { n += k; out.push(FileTools.doc(`${ToolKit.base(f.name)} changed`, DocHtml.clean(d.body.innerHTML), f.page)); } }
      return { files: out, note: n ? `Changed ${n} place${n === 1 ? '' : 's'} in ${out.length} of ${files.length} document${files.length === 1 ? '' : 's'}.` : `“${v.find}” is not in ${files.length === 1 ? 'this document' : 'these documents'}.` };
    }
  },
  'sheet-join': {
    title: 'Join spreadsheets', sub: 'Several files as one, Excel files too.', takes: 'sheet', many: true, min: 2, sample: 0, go: 'Join them',
    fields: [{ type: 'order', label: 'Order' }, { id: 'way', type: 'pick', label: 'How', options: [['tabs', 'Each on its own tab'], ['rows', 'All rows in one list']] }, { id: 'from', type: 'switch', label: 'Say which file each row is from', when: v => v.way === 'rows' }],
    async run(files, v) {
      const name = `${ToolKit.base(files[0].name)} and ${files.length - 1} more`;
      if (v.way === 'tabs') { const used = new Set(), sheets = [], all = {}; for (const f of files) { const names = new Map(), called = new Map(); for (const k of Object.keys(f.book.names || {})) { let now = k, n = 1; while (Object.keys(all).some(x => x.toLowerCase() === now.toLowerCase())) now = `${k}_${++n}`; called.set(k.toLowerCase(), now); all[now] = null; } for (const s of f.book.sheets) { const now = FileTools.sheetName(f.book.sheets.length > 1 ? `${s.name}` : f.name, used); names.set(s.name, now); sheets.push({ ...s, name: now, cells: { ...s.cells }, of: names, as: called }); } for (const k in f.book.names || {}) all[called.get(k.toLowerCase())] = FileTools.moved(f.book.names[k], names, called); }
        for (const s of sheets) { const { of, as } = s, move = t => typeof t === 'string' && t[0] === '=' ? FileTools.moved(t, of, as) : t; for (const [k, t] of Object.entries(s.cells)) s.cells[k] = move(t); if (s.rules) s.rules = s.rules.map(r => ({ ...r, ...(r.a !== undefined && { a: move(r.a) }), ...(r.b !== undefined && { b: move(r.b) }) })); if (s.checks) s.checks = s.checks.map(c => ({ ...c, ...(typeof c.v === 'string' && { v: move(c.v) }), ...(c.a !== undefined && { a: move(c.a) }), ...(c.b2 !== undefined && { b2: move(c.b2) }) })); delete s.of; delete s.as; }
        return [FileTools.sheet(name, { sheets, at: 0, ...(Object.keys(all).length && { names: all }) })]; }
      const s = SheetBook.blank('All'), heads = []; let r = 1; const put = (c, y, x) => { if (x !== '' && x !== null && x !== undefined) { const t = x instanceof XDate ? null : String(x); s.cells[refOf(c, y)] = t === null ? '' : /^=/.test(t) ? `'${t}` : t; } };
      for (const f of files) for (let i = 0; i < f.book.sheets.length; i++) { const shown = FileTools.values(f.book, i), real = FileTools.values(f.book, i, false), rows = shown.map((x, y) => x.map((t, c) => typeof real[y][c] === 'number' ? real[y][c] : t)); while (rows.length && rows[0].every(x => x === '')) rows.shift(); if (!rows.length) continue; const at = rows[0].map((h, c) => { const key = String(h).trim() || `Column ${c + 1}`; let k = heads.findIndex(x => x.toLowerCase() === key.toLowerCase()); if (k < 0) k = heads.push(key) - 1; return k; }); for (const row of rows.slice(1)) if (row.some(x => x !== '')) { row.forEach((x, c) => put(at[c] + (v.from ? 1 : 0), r, x)); if (v.from) put(0, r, ToolKit.base(f.name)); r++; } }
      (v.from ? ['File', ...heads] : heads).forEach((h, c) => { put(c, 0, h); s.style[refOf(c, 0)] = { b: 1 }; }); s.frozen = [1, 0]; return { files: [FileTools.sheet(name, { sheets: [s], at: 0 })], note: `${r - 1} rows. Columns with the same heading were put together.` };
    }
  },
  'sheet-saveas': {
    title: 'Change the kind of file', sub: 'Excel, PDF, CSV and more, many at once.', takes: 'sheet', many: true, sample: 0, go: 'Change them',
    fields: [{ id: 'to', type: 'pick', label: 'Make it', options: [['xlsx', 'Excel'], ['pdf', 'PDF'], ['csv', 'CSV'], ['html', 'Web page'], ['json', 'JSON']] }, { type: 'note', label: 'CSV and JSON hold the first tab only when there is one, and one file for each tab when there are more.', when: v => v.to === 'csv' || v.to === 'json' }],
    async run(files, v, { say }) {
      const out = []; for (const [i, f] of files.entries()) {
        await say(f.name, i / files.length); const base = ToolKit.base(f.name), tabs = f.book.sheets;
        if (v.to === 'xlsx' || v.to === 'pdf') { const r = await SheetOut.make(v.to, base, f.raw); out.push({ name: r.name, blob: r.blob, kind: v.to === 'pdf' ? 'pdf' : null }); continue; }
        if (v.to === 'html') { out.push({ name: `${base}.html`, kind: null, blob: new Blob([`<!DOCTYPE html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(base)}</title><style>body{font:15px system-ui,sans-serif;margin:2em}table{border-collapse:collapse;margin:0 0 2em}td{border:1px solid #b9c6c3;padding:.3em .6em}td.n{text-align:right}</style></head><body>${tabs.map((s, k) => `<h2>${esc(s.name)}</h2><table>${FileTools.values(f.book, k).map((r, y) => `<tr>${r.map((t, c) => { const st = s.style[refOf(c, y)] || {}; return `<td${/^-?[₹$€£]?[\d,.]+%?$/.test(t) ? ' class="n"' : ''}${st.bg || st.c ? ` style="${st.bg ? `background:${esc(st.bg)};` : ''}${st.c ? `color:${esc(st.c)}` : ''}"` : ''}>${st.b ? `<b>${esc(t)}</b>` : esc(t)}</td>`; }).join('')}</tr>`).join('')}</table>`).join('')}</body></html>`], { type: 'text/html' }) }); continue; }
        for (let k = 0; k < tabs.length; k++) { const n = tabs.length > 1 ? `${base} ${tabs[k].name}` : base, rows = FileTools.values(f.book, k, false).map((r, y) => r.map((x, c) => x instanceof XDate || typeof x === 'object' ? FileTools.one(f.book, k, c, y) : x)); if (!rows.length) continue; if (v.to === 'csv') out.push({ name: `${n}.csv`, kind: null, blob: new Blob(['\uFEFF', rows.map(r => r.map(x => /[",\r\n]/.test(String(x)) ? `"${String(x).replace(/"/g, '""')}"` : x).join(',')).join('\r\n')], { type: 'text/csv' }) }); else { const heads = rows[0].map((h, c) => String(h) || `Column ${c + 1}`); out.push({ name: `${n}.json`, kind: 'text', blob: new Blob([JSON.stringify(rows.slice(1).map(r => Object.fromEntries(heads.map((h, c) => [h, r[c]]))), null, 2)], { type: 'application/json' }) }); } }
      } return out.length ? out : { files: [], note: 'There is nothing in it yet.' };
    }
  }
});
/** A formula after its tabs, and the names it uses, were called something else. What is between quote marks stays. */
FileTools.moved = (t, tabs, names) => t.split(/("(?:[^"]|"")*")/).map((p, i) => i % 2 ? p : p.replace(/'((?:[^']|'')+)'!|([\p{L}_][\p{L}\p{N}_.]*)(!|(?![\p{L}\p{N}_.(!]))/gu, (m, a, b, e) => { if (a || e === '!') { const to = tabs.get((a || b).replace(/''/g, "'")); return to ? `'${to.replace(/'/g, "''")}'!` : m; } return names.get(b.toLowerCase()) || m; })).join('');
FileTools.one = (book, i, c, y) => { const was = SheetCalc.book; SheetCalc.use(book); try { return String(SheetCalc.show(refOf(c, y), i)); } finally { if (was) SheetCalc.use(was); } };

/* =========================================================
   Files of any kind
   ========================================================= */
ToolKit.add({
  'zip-make': {
    title: 'Make a ZIP file', sub: 'Many files as one, to send or to keep.', takes: 'any', many: true, sample: 0, go: 'Make the ZIP file',
    fields: job => [{ id: 'name', type: 'text', label: 'Name', value: job.files.length === 1 ? ToolKit.base(job.files[0].name) : 'Files' }],
    async run(files, v) { const name = `${v.name.replace(/[\\/:*?"<>|]/g, ' ').replace(/\.zip$/i, '').trim() || 'Files'}.zip`, was = files.reduce((n, f) => n + f.blob.size, 0), blob = await Zip.write(files.map(f => ({ name: f.name, blob: f.blob })), { squeeze: /\.(txt|csv|tsv|html?|md|json|xml|svg|bmp|rtf|doc|xls|ppt|log|css|js|pdf)$/i }); return { files: [{ name, kind: null, blob }], note: `${files.length} file${files.length === 1 ? '' : 's'}, ${humanSize(was)} before.` }; }
  },
  'zip-open': {
    title: 'Open a ZIP file', sub: 'Takes the files out, so they can be opened and edited.', takes: 'zip', sample: 0,
    async run([f]) {
      const all = (await Unzip.read(f.blob)).filter(e => !/\/$|(^|\/)(__MACOSX\/|\.DS_Store|Thumbs\.db)/i.test(e.name)); if (!all.length) return { files: [], note: 'There are no files in this ZIP file.' };
      return { files: all.slice(0, 300).map(e => { const name = e.name.split(/[\\/]/).pop(); return { name, kind: kindFromName(name), bring: true, blob: new Blob([e.bytes], { type: FileTools.mime(name) }) }; }), note: all.length > 300 ? `Only the first 300 of ${all.length} files are shown.` : '' };
    }
  },
  'qr-make': {
    title: 'QR code', sub: 'For a payment, a website, Wi-Fi, a contact or a few words.', takes: 'none', sample: 1, go: 'Make the picture',
    fields: [{ id: 'kind', type: 'pick', label: 'What it opens', options: [...Object.entries(DocQr.KINDS).map(([k, [a]]) => [k, a]), ['card', 'Contact']] }, ...Object.entries(DocQr.KINDS).flatMap(([k, [, list]]) => list.map(([id, label, placeholder]) => ({ id: `${k}_${id}`, type: 'text', label, placeholder, when: v => v.kind === k }))), ...[['n', 'Name', 'Full name'], ['p', 'Phone', '+91 98765 43210'], ['e', 'Email', 'name@example.com'], ['o', 'Company', ''], ['a', 'Address', '']].map(([id, label, placeholder]) => ({ id: `card_${id}`, type: 'text', label, placeholder, when: v => v.kind === 'card' })), { id: 'under', type: 'text', label: 'Words under it', placeholder: 'Scan to pay' }, { id: 'ink', type: 'colour', label: 'Colour', options: [['#000000', 'Black'], ['#0B4F47', 'Dark green'], ['#1E3A8A', 'Dark blue'], ['#7F1D1D', 'Dark red']] }],
    async run(_, v, { sample }) {
      const f = Object.fromEntries(Object.entries(v).filter(([k]) => k.startsWith(`${v.kind}_`)).map(([k, x]) => [k.slice(v.kind.length + 1), x])), s = t => t.trim().replace(/([\\;,])/g, '\\$1');
      const got = v.kind !== 'card' ? DocQr.write(v.kind, f) : f.n.trim() && (f.p.trim() || f.e.trim()) ? { text: ['BEGIN:VCARD', 'VERSION:3.0', `FN:${s(f.n)}`, `N:${s(f.n)};;;;`, f.p.trim() && `TEL;TYPE=CELL:${f.p.replace(/[^\d+]/g, '')}`, f.e.trim() && `EMAIL:${f.e.trim()}`, f.o.trim() && `ORG:${s(f.o)}`, f.a.trim() && `ADR:;;${s(f.a)};;;;`, 'END:VCARD'].filter(Boolean).join('\n') } : { wrong: 'Type a name, and a phone number or an email address' };
      if (got.wrong) { if (sample) return { files: [], note: `${got.wrong}.` }; throw new Error(`${got.wrong}.`); } const code = DocQr.make(got.text); if (!code) throw new Error('That is too much for one code. Make it shorter.');
      const W = sample ? 420 : 1200, t = v.under.trim(), c = Pic.canvas(W, W * (t ? 1.13 : 1)), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = v.ink; g.fill(new Path2D(DocQr.path(code, W))); if (t) { let z = W * .07; const face = z => `700 ${z}px "Manrope","Noto Sans Devanagari","Noto Sans Telugu","Nirmala UI",sans-serif`; g.font = face(z); const w = g.measureText(t).width; if (w > W * .9) g.font = face(z *= W * .9 / w); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, W / 2, W * 1.045); }
      return { files: [{ name: `QR code ${(v.under.trim() || (v.kind === 'card' ? f.n : DocQr.about(got.text))).replace(/[\\/:*?"<>|]/g, ' ').trim().slice(0, 40)}.png`, kind: 'image', blob: await canvasBlob(c, 'image/png') }], note: 'Scan it once with your phone before you print it.' };
    }
  },
  'file-open': { title: 'Open any file', sub: '', open: () => OpenFile.start() },
  'text-new': { title: 'Plain text', sub: '', open: () => Editor.open('text') }
});
FileTools.mime = n => ({ pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', csv: 'text/csv', txt: 'text/plain' }[Formats.ext(n)] || '');
