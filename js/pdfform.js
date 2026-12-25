/* Fylunor — PDF forms: fill one in, fill one for many people, and make one.
 *
 * Two kinds of form come in. Some have real boxes in the file. Most in daily life
 * do not: they are a page with lines, empty cells and little squares meant for a
 * pen. PdfForm finds both, and gives every place a name read from the words next
 * to it, so both kinds can be answered as a plain list.
 */
const PdfForm = {
  norm: s => String(s).replace(/[\s:.…_\-–—*]+$/g, '').replace(/^[\s:.…_\-–—*•]+/, '').replace(/\s+/g, ' ').trim(),
  /** What a box is called when nothing on the page says: "applicant_FullName1" → "Applicant full name" */
  plain(n) { const s = String(n).split('.').pop().replace(/\[\d+\]/g, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-]+/g, ' ').replace(/\s+/g, ' ').trim(); return /^(text|check ?box|radio|field|dropdown|combo|list|group|untitled|undefined|topmostsubform|form|page)? ?(box|field|button)? ?\d*$/i.test(s) || !s ? '' : s[0].toUpperCase() + s.slice(1).toLowerCase(); },

  /**
   * Every place to write.
   * @returns [{ id, page, x, y, w, h, kind: text|long|tick|choose|one|comb, label, name?, value, options?, cells?, most? }]
   */
  async places(f, { say = async () => {}, drawn = true } = {}) {
    const doc = f.doc || await PdfMark.load(f.bytes), pdf = await PdfView.open(f.bytes.slice()), n = doc.getPageCount(), reads = new Map(), out = [], book = new Map();
    const read = async i => { if (!reads.has(i)) { let r; try { r = await PdfInk.read(doc, pdf, i, book); } catch (err) { console.warn('A page could not be read', err); r = { lines: [], rules: [], boxes: [], posts: [], pics: [], view: PdfMark.view(doc.getPage(i)) }; } reads.set(i, r); } return reads.get(i); };
    try {
      const real = this.boxes(doc); for (const b of real) { const r = await read(b.page); b.label = b.said || this.beside(r, b, b.kind === 'tick' || b.kind === 'one') || this.plain(b.name) || `Box ${out.length + 1}`; out.push(b); }
      if (!real.length && drawn) for (let i = 0; i < Math.min(n, 40); i++) { await say(`Looking at page ${i + 1} of ${n}`, i / n); const r = await read(i); for (const b of this.blanks(r)) out.push({ ...b, page: i, id: `b${i}-${out.length}`, value: b.kind === 'tick' ? false : '' }); }
    } finally { PdfView.close(pdf); }
    // Two places with one name are told apart by number.
    const count = new Map(); for (const b of out) { if (b.kind === 'one') continue; const k = `${b.label}|${b.name || ''}`; const c = (count.get(b.label) || 0) + 1; count.set(b.label, c); if (c > 1 && k) b.label = `${b.label} (${c})`; } return out;
  },

  /** The boxes that are really in the file. */
  boxes(doc) {
    const L = PdfDraw.L, N = s => L.PDFName.of(s), out = []; if (!doc.catalog.lookup(N('AcroForm'))) return out; let fields; try { fields = doc.getForm().getFields(); } catch (err) { console.warn(err); return out; }
    const pages = doc.getPages(), on = new Map(); pages.forEach((p, i) => { const a = p.node.Annots?.(); if (a) for (let k = 0; k < a.size(); k++) on.set(doc.context.lookup(a.get(k)), i); });
    for (const f of fields) {
      if (f instanceof L.PDFButton || f instanceof L.PDFSignature || f.isReadOnly?.()) continue; const name = f.getName(), said = this.norm(f.acroField.dict.lookup(N('TU'))?.decodeText?.() || ''), ws = f.acroField.getWidgets(), one = f instanceof L.PDFRadioGroup; let first = true, options = null, value = '', kind = 'text';
      try { if (f instanceof L.PDFCheckBox) { kind = 'tick'; value = f.isChecked(); } else if (one) { kind = 'one'; options = f.getOptions(); value = f.getSelected() || ''; } else if (f instanceof L.PDFDropdown || f instanceof L.PDFOptionList) { kind = 'choose'; options = f.getOptions(); value = f.getSelected()[0] || ''; } else { if (f.isMultiline()) kind = 'long'; value = f.getText() || ''; } } catch { /* an answer that cannot be read is left empty */ }
      ws.forEach((w, k) => {
        const page = on.get(w.dict); if (page === undefined || (w.dict.lookup(N('F'))?.asNumber?.() || 0) & 2) return; const m = PdfInk.inv(PdfMark.view(pages[page]).m), r = w.getRectangle(), a = PdfMark.at(m, r.x, r.y), b = PdfMark.at(m, r.x + r.width, r.y + r.height), it = { id: `f${out.length}`, page, x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]), kind, name, said, value, options, most: f.getMaxLength?.() || 0 };
        if (one) { it.pick = options[k] ?? w.getOnValue?.()?.decodeText?.(); it.said = ''; it.group = said || this.plain(name); if (it.pick === undefined) return; } else if (!first) it.again = true; first = false; out.push(it);
      });
    }
    return out.filter(b => !b.again);
  },

  /** The words that say what a place is for: to its left, then above it. For a tick, to its right first. */
  beside(r, b, tick = false) {
    const mid = b.y + b.h / 2, clean = l => this.norm(l.cut ?? l.text), lines = r.lines.filter(l => Math.abs(l.a) < 3 && clean(l)), row = lines.filter(l => Math.min(l.y + l.h, b.y + b.h) - Math.max(l.y, b.y) > Math.min(l.h, b.h) * .35);
    const left = row.filter(l => l.x + l.w <= b.x + 4).sort((p, q) => q.x + q.w - p.x - p.w)[0], right = row.filter(l => l.x >= b.x + b.w - 4).sort((p, q) => p.x - q.x)[0], above = lines.filter(l => l.y + l.h <= mid && b.y - l.y - l.h < 16 && l.x < b.x + b.w && l.x + l.w > b.x).sort((p, q) => q.y - p.y)[0];
    const near = (l, d) => l && d < 1 ? l : null, L = near(left, left ? (b.x - left.x - left.w) / 130 : 9), R = near(right, right ? (right.x - b.x - b.w) / 26 : 9), pick = tick ? R || L : L || above || null; return pick ? clean(pick).slice(0, 90) : '';
  },

  /** Where along a line its letter number k starts. */
  along(l, k) {
    for (const [i, p] of l.parts.entries()) { const end = l.parts[i + 1]?.from ?? l.full.length; if (k > end) continue; const s = p.b.s; let w = 0, at = p.from; for (const c of s.gl || []) { if (typeof c === 'number') { w -= c / 1000 * s.g.size; if (-c > 180 && at > p.from) at++; continue; } if (at >= k) break; w += c.width / 1000 * s.g.size + s.g.Tc + (c.isSpace && c.originalCharCode === 32 ? s.g.Tw : 0); at += c.unicode.length; } return p.b.x + w * s.g.Tz * Math.hypot(p.b.m[0], p.b.m[1]); }
    return l.x + l.w;
  },

  /** Places meant for a pen: dotted or ruled lines, empty cells, squares to tick, one square for each letter. */
  blanks(r) {
    const out = [], { w: W, h: H } = r.view, lines = r.lines.filter(l => Math.abs(l.a) < 3), over = (a, b) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 1 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 1, texts = [];
    const add = b => { if (b.x < 0 || b.y < 0 || b.x + b.w > W + 1 || b.y + b.h > H + 1 || out.some(o => over(o, { x: b.x + 1, y: b.y + 1, w: b.w - 2, h: b.h - 2 }))) return; out.push(b); };
    /* "Name: ________ Age: ____": each run of dots or underscores, called by the words before it. */
    for (const l of lines) {
      const runs = [...l.full.matchAll(/(?:[_…]|\.(?=[.\s]*\.)|(?<=\.\s?)\.){4,}/g)].filter(m => m[0].replace(/\s/g, '').length >= 4); let from = 0; if (!runs.length) { if (/[^\s_.…]/.test(l.text)) texts.push(l); continue; }
      for (const m of runs) { const x = this.along(l, m.index), x2 = this.along(l, m.index + m[0].length), t = l.full.slice(from, m.index); if (/[^\s_.…]/.test(t)) texts.push({ ...l, x: this.along(l, from), w: x - this.along(l, from), text: t, cut: t }); const h = Math.max(14, l.size * 1.4); if (x2 - x > 14) add({ kind: 'text', x: x + 1, y: l.base - h + l.size * .2, w: x2 - x - 2, h, dots: true, size: l.size }); from = m.index + m[0].length; }
      const t = l.full.slice(from); if (/[^\s_.…]/.test(t)) texts.push({ ...l, x: this.along(l, from), w: l.x + l.w - this.along(l, from), text: t, cut: t });
    }
    const empty = b => !texts.some(l => over({ x: b.x + 1, y: b.y + 1, w: b.w - 2, h: b.h - 2 }, { x: l.x, y: l.y + l.h * .2, w: l.w, h: l.h * .6 })), pics = r.pics.map(p => ({ x: p.box[0], y: p.box[1], w: p.box[2], h: p.box[3] })).filter(p => p.w < W * .7), free = b => empty(b) && !pics.some(p => over(b, p)), cells = [];
    /* Lines that cross make cells. Boxes drawn whole are cells already. */
    const rules = r.rules.map(([x, y, w]) => ({ x, y, w })), posts = (r.posts || []).map(([x, y, h]) => ({ x, y, h })); for (const [x, y, w, h, fill] of r.boxes) if (w < W * .97 || h < H * .9) { if (!fill) cells.push({ x, y, w, h }); if (fill && w < 3 && h > 6) posts.push({ x, y, h }); }
    if (posts.length && posts.length < 900) for (const a of posts) for (const y of [...new Set(rules.filter(u => u.y > a.y - 2.5 && u.y < a.y + a.h - 5 && u.x < a.x + 2.5 && u.x + u.w > a.x + 5).map(u => Math.round(u.y * 2) / 2))]) {
      const next = posts.filter(p => p.x > a.x + 5 && p.y < y + 3 && p.y + p.h > y + 5).sort((p, q) => p.x - q.x)[0]; if (!next) continue; const under = rules.filter(u => u.y > y + 5 && u.x < a.x + 3 && u.x + u.w > a.x + Math.min(6, next.x - a.x - 1)).sort((p, q) => p.y - q.y)[0]; if (!under || a.y + a.h < under.y - 3 || next.y + next.h < under.y - 3) continue; const c = { x: a.x, y, w: next.x - a.x, h: under.y - y }; if (!cells.some(o => Math.abs(o.x - c.x) < 2 && Math.abs(o.y - c.y) < 2 && Math.abs(o.w - c.w) < 3 && Math.abs(o.h - c.h) < 3)) cells.push(c);
    }
    cells.sort((p, q) => Math.abs(p.y - q.y) < 3 ? p.x - q.x : p.y - q.y); const small = cells.filter(c => c.w > 5 && c.w < 30 && c.h > 5 && c.h < 34 && c.w / c.h > .5 && c.w / c.h < 1.7 && free(c)), used = new Set();
    for (const c of small) { if (used.has(c)) continue; const set = [c]; for (let d; (d = small.find(o => !used.has(o) && !set.includes(o) && Math.abs(o.y - c.y) < 2 && Math.abs(o.h - c.h) < 2 && Math.abs(o.x - set[set.length - 1].x - set[set.length - 1].w) < 3.5));) set.push(d); if (set.length >= 4) { set.forEach(o => used.add(o)); const e = set[set.length - 1]; add({ kind: 'comb', x: c.x, y: c.y, w: e.x + e.w - c.x, h: c.h, cells: set.length, most: set.length }); } }
    for (const c of small) if (!used.has(c) && c.w < 20 && c.h < 20 && c.w / c.h > .75 && c.w / c.h < 1.35) { used.add(c); add({ kind: 'tick', ...c }); }
    const big = cells.filter(c => !used.has(c) && c.w > 26 && c.h > 10 && c.h < 240 && c.w * c.h < W * H * .25);
    for (const c of big) if (!cells.some(o => o !== c && o.w * o.h < c.w * c.h * .95 && o.x > c.x - 2 && o.y > c.y - 2 && o.x + o.w < c.x + c.w + 2 && o.y + o.h < c.y + c.h + 2)) {
      if (free(c)) { add({ kind: c.h > 44 ? 'long' : 'text', x: c.x + 2, y: c.y + 1.5, w: c.w - 4, h: c.h - 3, cell: true }); continue; }
      // "Name:" at the start of a wide box, with the rest of it empty.
      const inside = texts.filter(l => over(c, l)).sort((p, q) => q.x + q.w - p.x - p.w)[0]; if (!inside || !/[:?]\s*$/.test(inside.text)) continue; const tall = c.h > 42, right = { x: inside.x + inside.w + 5, y: c.y + 1.5, w: c.x + c.w - inside.x - inside.w - 8, h: Math.min(c.h - 3, 30) }; if (!tall && right.w > 60 && free(right)) add({ kind: 'text', ...right }); else { const below = { x: c.x + 3, y: inside.y + inside.h + 1, w: c.w - 6, h: c.y + c.h - inside.y - inside.h - 3 }; if (below.h > 13 && free(below)) add({ kind: below.h > 40 ? 'long' : 'text', ...below }); }
    }
    /* A line to write on, with nothing written on it. One under a heading runs right across, and is left alone. */
    for (const u of rules) { if (u.w < 28 || u.w > W * .86) continue; const cross = posts.some(p => p.x > u.x - 3 && p.x < u.x + u.w + 3 && p.y < u.y + 2 && p.y + p.h > u.y - 2); if (cross) continue; if (u.w > W * .55 && texts.some(l => l.y < u.y && l.y + l.h > u.y - 9 && over({ ...l, h: 40 }, { x: u.x, y: u.y - 2, w: u.w, h: 6 }))) continue; const b = { x: u.x + 1, y: u.y - 15, w: u.w - 2, h: 15 }; if (free({ ...b, y: b.y + 4, h: 10 }) && !cells.some(c => Math.abs(c.x - u.x) < 3 && Math.abs(c.w - u.w) < 3 && (Math.abs(c.y - u.y) < 2 || Math.abs(c.y + c.h - u.y) < 2))) add({ kind: 'text', ...b }); }
    out.sort((p, q) => Math.abs(p.y + p.h - q.y - q.h) < 6 ? p.x - q.x : p.y + p.h - q.y - q.h); const with_ = { lines: texts };
    for (const b of out) b.label = (b.cell && this.table(texts, b, cells)) || this.beside(with_, b, b.kind === 'tick') || 'Blank'; return out.slice(0, 400);
  },
  /** A cell in a table is called by its row and the heading over it. */
  table(texts, b, cells) { const inside = (l, c) => l.x > c.x - 2 && l.x < c.x + c.w && l.y + l.h * .5 > c.y && l.y + l.h * .5 < c.y + c.h, col = cells.filter(c => c.y < b.y - 3 && Math.abs(c.x + 2 - b.x) < 4 && Math.abs(c.w - 4 - b.w) < 6).sort((p, q) => q.y - p.y), top = col.map(c => texts.find(l => inside(l, c))).find(Boolean), row = texts.filter(l => l.y < b.y + b.h && l.y + l.h > b.y && l.x + l.w <= b.x + 4).sort((p, q) => p.x - q.x)[0]; if (!top) return ''; return [row, top].filter(Boolean).map(l => this.norm(l.cut ?? l.text)).join(', ').slice(0, 90); },

  /* ---------- what is known about the person ---------- */
  ASK: [
    [/^(full |your |applicants? |candidates? |customers? |employees? |students? |account holders? )?(full )?name( of (the )?(applicant|candidate|customer|employee|student|account holder))?( (in|as per) .*)?$/, 'your name'],
    [/^(your |current |present |residential |postal |home |permanent |full |communication |correspondence )*address( for (communication|correspondence))?( (line )?1)?( with pin ?code)?$/, 'your address'],
    [/^(your |contact |primary |personal )*(mobile|phone|telephone|contact|cell|whatsapp)( ?(no|number|phone))*$/, 'your phone'], [/^(your |personal |contact )*e ?mail( ?(id|address))*$/, 'your email'],
    [/^(name of (the )?)?(company|firm|organi[sz]ation|business|employer)( name)?$/, 'company name'], [/^(company|office|business) address$/, 'company address'], [/^(company |our )?gst ?(in|no|number)?$/, 'company gstin']
  ],
  key(label) { const s = String(label).replace(/\(\d+\)$/, '').toLowerCase().replace(/['’]s\b/g, 's').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); if (/^(date|dated|todays date)$/.test(s)) return 'date'; return this.ASK.find(([re]) => re.test(s))?.[1] || ''; },

  /* ---------- the answers, into the file ---------- */
  /** @param v answers by place id */
  async write(bytes, places, v, { lock = false, ink = '#0B1430' } = {}) {
    const doc = await PdfMark.load(bytes), L = PdfDraw.L, real = {}; let done = 0;
    for (const b of places) {
      const a = v[b.id]; if (a === undefined || a === b.value) continue; if (b.name) { if (b.kind === 'one') { if (a) real[b.name] = b.pick; } else real[b.name] = a; done++; continue; } if (a === '' || a === false) continue; done++;
      const page = doc.getPage(b.page);
      if (b.kind === 'tick') { const s = Math.min(b.w, b.h), x = b.x + (b.w - s) / 2, y = b.y + (b.h - s) / 2; page.pushOperators(L.pushGraphicsState(), L.concatTransformationMatrix(...PdfMark.view(page).m), L.setStrokingRgbColor(...[1, 3, 5].map(c => parseInt(ink.slice(c, c + 2), 16) / 255)), L.setLineWidth(Math.max(1, s * .13)), L.setLineCap(1), L.setLineJoin(1), L.moveTo(x + s * .18, y + s * .54), L.lineTo(x + s * .42, y + s * .8), L.lineTo(x + s * .86, y + s * .2), L.stroke(), L.popGraphicsState()); continue; }
      if (b.kind === 'comb') { const w = b.w / b.cells; for (const [i, c] of [...String(a)].slice(0, b.cells).entries()) if (c !== ' ') await PdfDraw.words(doc, page, c, { x: b.x + w * (i + .5), y: b.y + b.h / 2, size: Math.min(b.h * .66, w * .9, 13), colour: ink }); continue; }
      const many = b.kind === 'long', size = PdfMark.fits(String(a), b.w, b.h, many, b.dots ? Math.min(12, Math.max(9, b.size || 10.5)) : 11), lines = many ? PdfMark.wrap(String(a), size, b.w - 6) : [String(a)];
      for (const [i, t] of lines.entries()) if (t.trim()) await PdfDraw.words(doc, page, t, { x: b.x + 3, y: many ? b.y + 3 + size * (.6 + i * PdfMark.LINE) : b.kind === 'text' && !b.cell ? b.y + b.h - size * .56 - (b.dots ? 1.6 : 0) : b.y + b.h / 2, size, colour: ink, align: 0 });
    }
    const missed = await PdfMark.answer(doc, real); let out = new Uint8Array(await PdfMark.bytes(doc)); if (lock) out = new Uint8Array((await PdfMark.flatten(out)).bytes); return { bytes: out, done, missed };
  },
  input(b, v, i) {
    const at = `data-own="a" data-id="${b.id}" id="pq-${i}"`; if (b.kind === 'choose') return `<select class="tk-text" ${at}><option value=""></option>${b.options.map(o => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`; if (b.kind === 'long') return `<textarea class="tk-text pq-long" rows="3" ${at}>${esc(v || '')}</textarea>`;
    const k = this.key(b.label); return `<input class="tk-text" type="text" ${at} value="${esc(v || '')}" autocomplete="off" ${b.most ? `maxlength="${b.most}"` : ''} ${k === 'your phone' ? 'inputmode="tel"' : k === 'your email' ? 'inputmode="email"' : ''}>`;
  }
};

ToolKit.add({
  'pdf-fill': {
    title: 'Fill a form', sub: 'Answer it as a list, or on the page.', takes: 'pdf', sample: 0, slow: 'Finding the places to fill in', one: true,
    async prepare(job) { const f = job.files[0]; if (!job.places) { job.places = await PdfForm.places(f); job.real = job.places.some(b => b.name); job.a = Object.fromEntries(job.places.map(b => [b.id, b.kind === 'one' ? b.value === b.pick : b.value])); job.extra = 0; job.see = job.places.length ? 'list' : 'page'; job.known = await DocFill.known(); job.v.lock = false; job.v.keep = State.data.prefs.keepDetails; } },
    own(job) {
      const n = job.places.length, list = job.see === 'list';
      ToolKit.show(`${ToolKit.head(this.title, job.files[0].name)}
        ${n ? `<div class="pq-top"><div class="tk-chips" role="group" aria-label="How to fill it">${[['list', 'As a list'], ['page', 'On the page']].map(([k, l]) => `<button type="button" class="chip${job.see === k ? ' on' : ''}" data-tk="own" data-o="see" data-v="${k}" aria-pressed="${job.see === k}">${l}</button>`).join('')}<button type="button" class="chip" data-tk="own" data-o="mine">${icon('i-user')} My details</button></div><p class="tk-hint" id="pq-say" role="status"></p></div>` : '<p class="tk-hint">No boxes were found here. Tap the page where you want to write.</p>'}
        ${list ? `<div class="pq-list">${this.list(job)}</div>` : `<div id="pq-one" class="sg-panel">${this.one(job)}</div>${PdfStage.html()}`}
        <div class="opt-row"><div style="flex:1"><div class="t">Fix the answers in place</div><div class="d">So nobody can change them afterwards</div></div><button class="switch${job.v.lock ? ' on' : ''}" role="switch" aria-checked="${job.v.lock}" aria-label="Fix the answers in place" data-tk="own" data-o="lock"><i></i></button></div>
        <div class="opt-row"><div style="flex:1"><div class="t">Remember my name, address, phone and email</div><div class="d">On this device only. Never ID, card or account numbers. <button type="button" class="fl-link" data-tk="own" data-o="details">See or change them</button></div></div><button class="switch${job.v.keep ? ' on' : ''}" role="switch" aria-checked="${job.v.keep}" aria-label="Remember my name, address, phone and email" data-tk="own" data-o="keep"><i></i></button></div>
        <div class="tk-foot is-held"><button class="btn btn-primary" data-tk="make" id="pq-go">Make the filled form</button></div>`);
      this.count(job); if (!list) this.stage(job);
    },
    filled: job => job.places.filter(b => { const a = job.a[b.id]; return a !== '' && a !== false && a !== undefined; }).length,
    count(job) { const el = $('#pq-say'), all = job.places.filter(b => b.kind !== 'one').length + new Set(job.places.filter(b => b.kind === 'one').map(b => b.name)).size; if (el) el.textContent = `${this.filled(job)} of ${all} filled${job.real ? '' : '. These places were found by looking at the page, so check them.'}`; },
    list(job) {
      let page = -1, group = null; return job.places.map((b, i) => {
        const head = b.page !== page && job.files[0].pages > 1 ? `<h3 class="cv-h">Page ${b.page + 1}</h3>` : ''; page = b.page; const v = job.a[b.id];
        if (b.kind === 'one') { const top = b.name !== group ? `<span class="tk-label">${esc(b.group || 'Choose one')}</span>` : ''; group = b.name; return `${head}<div class="pq-row is-tick">${top}<button type="button" class="pq-tick is-round${v ? ' on' : ''}" role="radio" aria-checked="${Boolean(v)}" data-tk="own" data-o="tick" data-id="${b.id}"><i>${icon('i-check')}</i><span>${esc(b.label)}</span></button></div>`; } group = null;
        if (b.kind === 'tick') return `${head}<div class="pq-row is-tick"><button type="button" class="pq-tick${v ? ' on' : ''}" role="checkbox" aria-checked="${Boolean(v)}" data-tk="own" data-o="tick" data-id="${b.id}"><i>${icon('i-check')}</i><span>${esc(b.label)}</span></button></div>`;
        return `${head}<div class="pq-row"><label class="tk-label" for="pq-${i}">${esc(b.label)}${b.most ? ` <small>up to ${b.most}</small>` : ''}</label>${PdfForm.input(b, v, i)}</div>`;
      }).join('');
    },
    stage(job) {
      const me = this; PdfStage.open({ bytes: job.files[0].bytes, at: job.at || 0, items: this.items(job), on: job.sel, draw: i => me.draw(job, i), page: i => { job.at = i; }, moved: i => { const b = job.places.find(b => b.id === i.id); Object.assign(b, { x: i.x, y: i.y, w: i.w, h: i.h }); }, sized: i => { Object.assign(job.places.find(b => b.id === i.id), { x: i.x, y: i.y, w: i.w, h: i.h }); },
        picked: i => { const b = job.places.find(b => b.id === i.id); job.sel = b.id; if (b.kind === 'tick' || b.kind === 'one') return me.tick(job, b); PdfStage.pick(b.id); me.show(job); $('#pq-one [data-own]')?.focus({ preventScroll: true }); },
        tap: (x, y, page) => { const b = { id: `x${++job.extra}`, page, kind: 'text', label: 'Your words', x: Math.max(0, x - 4), y: Math.max(0, y - 10), w: Math.min(190, PdfStage.now.w - x - 4), h: 18, value: '', mine: true, cell: true }; if (b.w < 30) return; job.places.push(b); job.a[b.id] = ''; job.sel = b.id; me.again(job); $('#pq-one [data-own]')?.focus({ preventScroll: true }); } }).catch(err => toast(err.message));
    },
    items: job => job.places.map(b => ({ id: b.id, page: b.page, x: b.x, y: b.y, w: b.w, h: b.h, still: !b.mine, say: b.label, look: `pq-box${b.kind === 'tick' || b.kind === 'one' ? ' is-tick' : ''}` })),
    draw(job, i) { const b = job.places.find(b => b.id === i.id), v = job.a[b.id]; if (b.kind === 'tick' || b.kind === 'one') return v ? icon('i-check') : ''; if (!v) return ''; if (b.kind === 'comb') return `<span class="pq-comb" style="--fs:${Math.min(b.h * .66, 13)}">${[...String(v)].slice(0, b.cells).map(c => `<i style="width:${100 / b.cells}%">${esc(c)}</i>`).join('')}</span>`; return `<span class="ps-words is-in${b.kind === 'long' ? ' is-long' : ''}" style="--fs:${PdfMark.fits(String(v), b.w, b.h, b.kind === 'long', 11)}">${esc(v)}</span>`; },
    one(job) { const i = job.places.findIndex(b => b.id === job.sel), b = job.places[i]; if (!b) return `<p class="tk-hint">${job.places.length ? 'Tap a green box to answer it, or tap anywhere else to write there.' : 'Tap the page to write on it.'}</p>`; if (b.kind === 'tick' || b.kind === 'one') return `<p class="tk-hint">${esc(b.label)}</p>`; const k = job.places.indexOf(b); return `<label class="tk-label" for="pq-${i}">${esc(b.label)}</label>${PdfForm.input(b, job.a[b.id], i)}<div class="tk-chips"><button type="button" class="chip" data-tk="own" data-o="step" data-v="-1" ${k ? '' : 'disabled'}>Back</button><button type="button" class="chip" data-tk="own" data-o="step" data-v="1" ${k < job.places.length - 1 ? '' : 'disabled'}>Next</button><button type="button" class="chip" data-tk="own" data-o="today">Date</button>${b.mine ? `<button type="button" class="chip" data-tk="own" data-o="off">${icon('i-trash')} Remove</button>` : ''}</div>`; },
    show(job) { const el = $('#pq-one'); if (el) el.innerHTML = this.one(job); this.count(job); },
    again(job) { const s = PdfStage.now; if (s && $('#ps-layer')) { s.items = this.items(job); s.on = job.sel; PdfStage.paint(); } this.show(job); },
    tick(job, b) { if (b.kind === 'one') for (const o of job.places) if (o.name === b.name) job.a[o.id] = o === b; if (b.kind === 'tick') job.a[b.id] = !job.a[b.id]; this.again(job); if (job.see === 'list') for (const el of $$('.pq-tick')) { const on = Boolean(job.a[el.dataset.id]); el.classList.toggle('on', on); el.setAttribute('aria-checked', on); } },
    typed(job, el) { job.a[el.dataset.id] = el.value; if (job.see === 'page') PdfStage.paint(); this.count(job); },
    async act(job, o, el) {
      if (o === 'see') { job.see = el.dataset.v; return this.own(job); } if (o === 'lock' || o === 'keep') { job.v[o] = !job.v[o]; el.classList.toggle('on', job.v[o]); return el.setAttribute('aria-checked', job.v[o]); }
      if (o === 'tick') return this.tick(job, job.places.find(b => b.id === el.dataset.id));
      if (o === 'details') { const at = $('#sheet').scrollTop; PdfStage.close(); return MyDetails.open(async () => { job.known = await DocFill.known(); this.own(job); $('#sheet').scrollTop = at; }); }
      if (o === 'mine') { let n = 0; for (const b of job.places) { if (job.a[b.id] || /tick|one/.test(b.kind)) continue; const k = PdfForm.key(b.label), v = k === 'date' ? PdfDraw.day() : k && job.known(k); if (v && !(b.most && String(v).length > b.most)) { job.a[b.id] = v; n++; } } const at = $('#sheet')?.scrollTop; this.own(job); if (at) $('#sheet').scrollTop = at; return toast(n ? `${PdfJobs.s(n, 'answer')} filled in. Check them.` : 'Nothing to fill in. Your saved details are under See or change them, below.'); }
      const b = job.places.find(b => b.id === job.sel); if (o === 'step') { const n = job.places[job.places.indexOf(b) + +el.dataset.v]; if (!n) return; job.sel = n.id; if (n.page !== PdfStage.now.at) await PdfStage.go(n.page); PdfStage.pick(n.id); PdfStage.see(n); this.show(job); return $('#pq-one [data-own]')?.focus({ preventScroll: true }); }
      if (o === 'today' && b) { job.a[b.id] = PdfDraw.day(); return this.again(job); } if (o === 'off' && b) { job.places.splice(job.places.indexOf(b), 1); delete job.a[b.id]; job.sel = null; return this.again(job); }
    },
    async run([f], v, { say }) {
      const job = ToolKit.job; await say('Writing the answers', .5); const { bytes, done, missed } = await PdfForm.write(f.bytes, job.places, job.a, { lock: v.lock }); if (!done && !v.lock) return { files: [], note: 'Nothing was filled in yet.' };
      const other = v.keep && DocFill.keep(job.places.map(b => [PdfForm.key(b.label), job.a[b.id]]).filter(([k, a]) => k && k !== 'date' && typeof a === 'string' && a.trim()), true); return { files: [PdfDraw.pdf(bytes, PdfDraw.name(f, '(filled)'))], note: other && !missed.length ? 'Your saved details were not changed. To change them, open My details in Profile.' : missed.length ? `${PdfJobs.s(missed.length, 'answer')} could not be written: ${missed.slice(0, 5).join(', ')}. Use On the page to write there instead.` : '' };
    }
  },

  'pdf-many': {
    title: 'Fill for many', sub: 'One form and a list: a filled copy for every person.', takes: 'pdf', sample: 0, slow: 'Finding the places to fill in', go: 'Fill them all',
    async prepare(job) {
      if (!job.places) { job.places = (await PdfForm.places(job.files[0])).filter(b => b.kind !== 'one'); if (!job.places.length) { ToolKit.show(`${ToolKit.head('No places to fill in', 'This PDF has no boxes, lines or empty cells that can be found. Use Make a form first to put boxes on it.')}<div class="tk-foot"><button class="btn btn-quiet" data-act="close-sheet">Close</button></div>`); return false; } }
      if (job.list) return; const list = await DocFill.list(); if (!list) return false; job.list = list; ToolKit.job = job; job.map = {}; for (const b of job.places) { const key = DocFill.key(b.label.replace(/ \(\d+\)$/, '')); let c = DocFill.column(key, list.cols); if (c < 0) { const k = PdfForm.key(b.label); if (k) c = list.cols.findIndex(x => PdfForm.key(x) === k); } if (c < 0 && b.name) c = list.cols.findIndex(x => PdfForm.plain(b.name).toLowerCase() === x.trim().toLowerCase()); job.map[b.id] = c; }
      const by = list.cols.findIndex(c => PdfForm.key(c) === 'your name' || /name/i.test(c)); job.v.by = String(Math.max(0, by));
    },
    fields: job => [
      { type: 'html', html: j => `<p class="tk-hint">${PdfJobs.s(j.list.rows.length, 'person', 'people')} in ${esc(j.list.name)}. Choose which column goes in each place.</p><div class="pq-map">${j.places.map(b => `<label><span>${esc(b.label)}</span><select class="tk-text" data-own="map" data-id="${b.id}"><option value="-1">Leave empty</option>${j.list.cols.map((c, i) => `<option value="${i}" ${j.map[b.id] === i ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>`).join('')}</div>` },
      { id: 'out', type: 'pick', label: 'Make', options: [['each', 'A PDF for each'], ['one', 'One PDF with all']] }, { id: 'by', type: 'pick', label: 'Name the files by', options: job.list.cols.slice(0, 8).map((c, i) => [String(i), c]), when: v => v.out !== 'one' }, { id: 'lock', type: 'switch', label: 'Fix the answers in place', hint: 'So nobody can change them', value: true }
    ],
    typed(job, el) { if (el.dataset.own === 'map') job.map[el.dataset.id] = +el.value; },
    async run([f], v, { say }) {
      const job = ToolKit.job, rows = job.list.rows, cap = State.limit('mergeRows'), use = rows.slice(0, cap), out = [], names = new Map(); if (!Object.values(job.map).some(c => c >= 0)) throw new Error('Choose a column for at least one place.');
      for (const [i, r] of use.entries()) {
        await say(`${i + 1} of ${use.length}`, i / use.length); const a = {}; for (const b of job.places) { const c = job.map[b.id]; if (c < 0) continue; const t = r[c] ?? ''; a[b.id] = b.kind === 'tick' ? /^(1|y|yes|true|x|✓|✔|हाँ|हां|అవును)$/i.test(t.trim()) : t; }
        const { bytes } = await PdfForm.write(f.bytes, job.places, a, { lock: v.lock || v.out === 'one' }), who = Work.safe(r[+v.by] || '') || String(i + 1), n = (names.get(who) || 0) + 1; names.set(who, n); out.push(PdfDraw.pdf(bytes, PdfDraw.name(f, `${who}${n > 1 ? ` ${n}` : ''}`)));
      }
      const note = `${PdfJobs.s(use.length, 'copy', 'copies')} made.${rows.length > use.length ? ` ${rows.length - use.length} more in the list: the free plan makes ${cap} at a time, and Pro makes all of them.` : ''}`; if (v.out !== 'one') return { files: out, note };
      const L = PdfDraw.L, all = await L.PDFDocument.create(), marks = []; for (const [i, x] of out.entries()) { const src = await PdfMark.load(new Uint8Array(await x.blob.arrayBuffer())); marks.push({ t: use[i][+v.by] || `${i + 1}`, at: all.getPageCount(), lvl: 0 }); for (const p of await all.copyPages(src, src.getPageIndices())) all.addPage(p); } PdfDraw.setOutline(all, marks); return { files: [PdfDraw.pdf(await all.save(), PdfDraw.name(f, 'for all'))], note };
    }
  },

  'pdf-form': {
    title: 'Make a form', sub: 'Put boxes on a PDF, so others can fill it in on any phone.', takes: 'pdf', sample: 0, slow: 'Finding the places to fill in',
    KINDS: [['text', 'i-type', 'Text'], ['long', 'i-doc', 'Long text'], ['tick', 'i-check', 'Tick'], ['choose', 'i-down', 'List'], ['date', 'i-clock', 'Date']],
    async prepare(job) {
      if (job.items) return; const had = PdfForm.boxes(job.files[0].doc); job.had = had.map(b => b.name); job.items = []; const found = had.length ? [] : await PdfForm.places(job.files[0]); job.found = found.length;
      job.items = found.map(b => ({ id: b.id, page: b.page, x: b.x, y: b.y, w: b.w, h: Math.max(b.kind === 'tick' ? 6 : 12, b.h), kind: b.kind === 'comb' ? 'text' : b.kind, cells: b.cells, label: b.label === 'Blank' ? '' : b.label })); job.n = 0;
    },
    own(job) {
      ToolKit.show(`${ToolKit.head(this.title, job.files[0].name)}<p class="tk-hint">${job.had.length ? `This PDF has ${PdfJobs.s(job.had.length, 'box', 'boxes')} already. New ones are added to them.` : job.found ? `${PdfJobs.s(job.found, 'place')} found and given a box. Move them, take some out, or add more.` : 'Add a box, then drag it to its place.'}</p>
        <div id="fm-one" class="sg-panel">${this.one(job)}</div>${PdfStage.html()}
        <div class="pp-tools pb-tools" role="toolbar" aria-label="Add a box">${this.KINDS.map(([k, ic, l]) => `<button type="button" data-tk="own" data-o="add" data-v="${k}">${icon(ic)}<span>${l}</span></button>`).join('')}</div>
        <div class="tk-foot is-held"><button class="btn btn-primary" data-tk="make">Make the form</button></div>`);
      PdfStage.open({ bytes: job.files[0].bytes, at: job.at || 0, items: job.items, on: job.sel, draw: i => `<em>${icon({ long: 'i-doc', tick: 'i-check', choose: 'i-down', date: 'i-clock' }[i.kind] || 'i-type')}${i.w > 60 ? esc(i.label || '') : ''}</em>`, page: i => { job.at = i; }, picked: i => { job.sel = i.id; this.show(job); }, tap: () => { job.sel = null; PdfStage.pick(null); this.show(job); } }).catch(err => toast(err.message));
    },
    one(job) { const i = job.items.find(x => x.id === job.sel); return !i ? `<p class="tk-hint">Tap a box to name it. Drag to move it, and pull the corner to size it.</p>` : `<label class="tk-label" for="fm-l">What goes here</label><input class="tk-text" id="fm-l" data-own="label" value="${esc(i.label || '')}" placeholder="Full name" autocomplete="off">${i.kind === 'choose' ? `<label class="tk-label" for="fm-o" style="margin-top:var(--s3)">Choices, one on each line</label><textarea class="tk-text pq-long" id="fm-o" data-own="options" rows="4">${esc(i.options || '')}</textarea>` : ''}<div class="tk-chips"><button type="button" class="chip${i.must ? ' on' : ''}" data-tk="own" data-o="must" aria-pressed="${Boolean(i.must)}">Must be answered</button><button type="button" class="chip" data-tk="own" data-o="twin">${icon('i-copy')} Copy</button><button type="button" class="chip" data-tk="own" data-o="off">${icon('i-trash')} Remove</button></div>`; },
    show(job) { const el = $('#fm-one'); if (el) el.innerHTML = this.one(job); },
    typed(job, el) { const i = job.items.find(x => x.id === job.sel); if (i) { i[el.dataset.own] = el.value; if (el.dataset.own === 'label') PdfStage.paint(); } },
    act(job, o, el) {
      const s = PdfStage.now, i = job.items.find(x => x.id === job.sel), put = x => { x.id = `n${++job.n}`; x.page = s.at; x.x = Math.max(0, Math.min(s.w - x.w, x.x)); x.y = Math.max(0, Math.min(s.h - x.h, x.y)); job.items.push(x); job.sel = s.on = x.id; };
      if (o === 'add') { if (!s?.h) return; const k = el.dataset.v, [cx, cy] = PdfStage.middle(), w = k === 'tick' ? 14 : k === 'date' ? 100 : 190, h = k === 'tick' ? 14 : k === 'long' ? 60 : 20; put({ kind: k, w, h, x: cx - w / 2, y: cy - h / 2, label: k === 'date' ? 'Date' : '', options: k === 'choose' ? 'Yes\nNo' : '' }); }
      else if (!i) return; else if (o === 'must') i.must = !i.must; else if (o === 'off') { job.items.splice(job.items.indexOf(i), 1); job.sel = null; } else if (o === 'twin') { const { id, ...more } = i; put({ ...more, y: i.y + i.h + 8 }); } PdfStage.paint(); this.show(job);
    },
    async run([f], v, { say }) {
      const job = ToolKit.job, L = PdfDraw.L; if (!job.items.length) throw new Error('Add at least one box first.'); await say('Putting the boxes in', .4); const doc = await PdfMark.load(f.bytes), form = doc.getForm(), used = new Set(job.had), clean = s => String(s || '').replace(/[.\s]+/g, ' ').trim(), sorted = [...job.items].sort((a, b) => a.page - b.page || (Math.abs(a.y - b.y) < 6 ? a.x - b.x : a.y - b.y));
      const label = s => { let n = clean(s) || 'Box', k = 1, t = n; while (used.has(t)) t = `${n} ${++k}`; used.add(t); return t; }, font = await doc.embedFont(L.StandardFonts.Helvetica);
      for (const i of sorted) {
        const page = doc.getPage(i.page), { m, turn } = PdfMark.view(page), [x0, y0, x1, y1] = PdfMark.rect(m, [i.x, i.y, i.w, i.h]), at = { x: x0, y: y0, width: x1 - x0, height: y1 - y0, borderWidth: 0, rotate: L.degrees(turn), textColor: L.rgb(.04, .08, .19), ...(i.cells ? {} : { backgroundColor: L.rgb(.92, .97, .96) }) }; if (turn % 180) Object.assign(at, { width: y1 - y0, height: x1 - x0 }); if (turn === 90) at.x = x1; if (turn === 180) { at.x = x1; at.y = y1; } if (turn === 270) at.y = y1; const name = label(i.label); let g;
        if (i.kind === 'tick') { g = form.createCheckBox(name); g.addToPage(page, { ...at, borderWidth: .8, borderColor: L.rgb(.3, .4, .4) }); }
        else if (i.kind === 'choose') { g = form.createDropdown(name); g.addOptions([...new Set(String(i.options).split('\n').map(s => s.trim()).filter(s => s && PdfDraw.fits(s)))]); g.addToPage(page, { ...at, font }); }
        else { g = form.createTextField(name); if (i.kind === 'long') g.enableMultiline(); if (i.cells) { g.setMaxLength(i.cells); g.enableCombing(); } g.addToPage(page, { ...at, font }); if (i.kind !== 'long') g.setFontSize(Math.min(12, Math.max(6, i.h * .62))); if (i.kind === 'long') g.setFontSize(11); }
        if (i.must) g.enableRequired(); g.acroField.dict.set(L.PDFName.of('TU'), L.PDFHexString.fromText(clean(i.label) || name));
      }
      form.updateFieldAppearances(font); return { files: [PdfDraw.pdf(await PdfMark.bytes(doc), PdfDraw.name(f, 'form'))], note: `${PdfJobs.s(sorted.length, 'box', 'boxes')} added. It can be filled in here, or in any PDF app.` };
    }
  }
});
