/* Fylunor — a form on paper.
 *
 * The same page three ways: with the answers in it, empty to print and write on,
 * or with boxes that can be typed in on any phone or computer and read back in
 * afterwards (js/formback.js). Words are set by js/docpdf.js, so Hindi, Telugu
 * and the rupee sign come out as they should.
 */
const FormPdf = {
  W: 595, H: 842, M: 46, GAP: 13, INK: '#1c2423', SOFT: '#5b6b69', EDGE: '#c3d0cd', PALE: '#f6f9f8',
  STAR: 'M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.4L12 17.3l-5.8 3.1 1.1-6.4L2.6 9.4l6.5-.9z',

  /** @param sets the answers to print, one after another; none prints it empty. `send` puts boxes in to type in. */
  async make(d, name, { sets = null, send = false } = {}) {
    const job = { ...await DocPdf.share(), page: DocHtml.page(null), annots: [], where: new Map() }, c = Object.create(this);
    Object.assign(c, { job, d, name, send, sheets: [], c: d.look.colour, tint: this.mix(d.look.colour, .9), wide: this.W - 2 * this.M });
    const pics = [d.look.logo, ...(sets || []).flatMap(s => d.fields.filter(f => /^(photo|sign)$/.test(f.type)).flatMap(f => [].concat(s.answers[f.id] || [])))].filter(x => typeof x === 'string' && x);
    for (const p of pics) await DocPdf.loadImage(job, p);
    for (const s of sets || [null]) c.one(s);
    const { doc } = job; doc.setTitle(name); doc.setCreator('Fylunor'); doc.setProducer('Fylunor'); if (send) doc.setSubject(`Fylunor form ${d.id}`);
    for (const g of job.glyphs.values()) { g.mask = DocPdf.shape(doc, g); if (!g.mask) g.png = await doc.embedPng(g.canvas.toDataURL('image/png')); }
    for (const im of job.images.values()) if (!im.bad) im.pdf = /^data:image\/png/i.test(im.data) ? await doc.embedPng(im.data) : await doc.embedJpg(im.data);
    const form = send ? doc.getForm() : null;
    for (const s of c.sheets) { const p = doc.addPage([this.W, this.H]); for (const o of s.ops) o.draw(p, this.H - o.y, form); }
    if (form) form.acroForm.dict.set(PDFLib.PDFName.of('NeedAppearances'), PDFLib.PDFBool.True);       // so the reader draws Hindi and Telugu itself
    return doc.save();
  },

  T(s, more) { return FormKit.tr(this.d, s, more); },
  mix(hex, k) { const n = parseInt(hex.slice(1), 16); return '#' + [16, 8, 0].map(s => Math.round(((n >> s) & 255) * (1 - k) + 255 * k).toString(16).padStart(2, '0')).join(''); },
  text(t, w, size = 10.5, more = {}) { return String(t ?? '').split('\n').flatMap(l => DocPdf.wrap(this.job, [{ text: l || ' ', size, font: 'sans', color: this.INK, ...more }], w, more.lh || 1.34)); },
  tall(lines) { return lines.reduce((a, l) => a + l.h, 0); },
  say(p, lines, x, y, w, align) { for (const l of lines) { DocPdf.drawLine(this.job, p, l, x, y, w, align); y -= l.h; } return y; },
  rect(p, x, y, w, h, { fill = null, line = this.EDGE, lw = .8, r = 4 } = {}) {      // y is the top
    const k = Math.min(r, h / 2, w / 2);
    p.drawSvgPath(`M${k} 0H${w - k}Q${w} 0 ${w} ${k}V${h - k}Q${w} ${h} ${w - k} ${h}H${k}Q0 ${h} 0 ${h - k}V${k}Q0 0 ${k} 0Z`, { x, y, ...(fill ? { color: DocPdf.colour(fill) } : {}), ...(line ? { borderColor: DocPdf.colour(line), borderWidth: lw } : {}) });
  },
  tick(p, x, y, s, on, round) {
    if (round) { p.drawCircle({ x: x + s / 2, y: y - s / 2, size: s / 2, borderColor: DocPdf.colour(on ? this.c : '#8fa19d'), borderWidth: 1, color: DocPdf.colour('#ffffff') }); if (on) p.drawCircle({ x: x + s / 2, y: y - s / 2, size: s * .27, color: DocPdf.colour(this.c) }); return; }
    this.rect(p, x, y, s, s, { fill: on ? this.c : '#ffffff', line: on ? this.c : '#8fa19d', lw: 1, r: 2 });
    if (on) p.drawSvgPath('M2.6 6.2l2.4 2.5 4.6-5.2', { x, y, scale: s / 12, borderColor: DocPdf.colour('#ffffff'), borderWidth: 1.7, borderLineCap: 1 });
  },

  /* ================= one person's form ================= */
  one(set) {
    const { d } = this, a = set?.answers || {}, blank = !set; this.a = a; this.blank = blank; this.fresh(); const first = this.sheets.length;
    this.head(set);
    const parts = blank ? this.all() : FormKit.parts(d, a); let n = 0;
    for (const p of parts) {
      if (p.head) { const l = this.text(p.head.label || this.T('Next part'), this.wide - 20, 12.5, { b: true, color: this.c }), h = p.head.hint ? this.text(p.head.hint, this.wide - 20, 9.5, { color: this.SOFT }) : [], t = this.tall(l) + this.tall(h) + 10; this.put([{ h: t + 8, keep: true, draw: (g, y) => { this.rect(g, this.M, y - 4, this.wide, t, { fill: this.tint, line: null, r: 5 }); this.say(g, h, this.M + 10, this.say(g, l, this.M + 10, y - 9, this.wide - 20), this.wide - 20); } }]); }
      for (let i = 0; i < p.fields.length; i++) {
        const f = p.fields[i], g = p.fields[i + 1], no = q => FormKit.asks(q) && d.look.no !== false ? ++n : 0;
        if (g && this.half(f) && this.half(g)) { const w = (this.wide - 14) / 2, A = this.field(f, no(f), this.M, w), B = this.field(g, no(g), this.M + w + 14, w), top = Math.max(A.top, B.top), h = top + Math.max(A.h - A.top, B.h - B.top); this.put([{ h: h + this.GAP, draw: (q, y, form) => { A.draw(q, y, form, top - A.top); B.draw(q, y, form, top - B.top); } }]); i++; continue; }
        const x = this.field(f, no(f), this.M, this.wide); this.put(x.rows || [{ h: x.h + this.GAP, draw: (q, y, form) => x.draw(q, y, form, 0) }]);
      }
    }
    if (!blank && d.look.score && FormKit.scored(d)) { const s = FormKit.score(d, a), l = this.text(this.T('Marks: {n} out of {m}', { n: s.got, m: s.of }), this.wide, 13, { b: true, color: this.c }); this.put([{ h: 26, draw: (p, y) => this.say(p, l, this.M, y - 4, this.wide) }]); }
    const mine = this.sheets.slice(first - 1);                         // page 1 of 2, for this person alone
    mine.forEach((s, i) => { const l = this.text(this.name, this.wide - 80, 8, { color: this.SOFT }).slice(0, 1), r = this.text(`${i + 1} / ${mine.length}`, 80, 8, { color: this.SOFT }); s.ops.push({ y: this.H - 34, draw: (p, y) => { this.say(p, l, this.M, y, this.wide - 80); this.say(p, r, this.W - this.M - 80, y, 80, 'right'); } }); });
  },
  all() { const out = [{ head: null, fields: [] }]; for (const f of this.d.fields) f.type === 'section' ? out.push({ head: f, fields: [] }) : out[out.length - 1].fields.push(f); return out; },
  fresh() { this.sheets.push({ ops: [{ y: 0, draw: p => p.drawRectangle({ x: 0, y: this.H - 7, width: this.W, height: 7, color: DocPdf.colour(this.c) }) }] }); this.y = 34; },
  head(set) {
    const { look } = this.d, im = look.logo && this.job.images.get(look.logo), k = im && !im.bad ? Math.min(120 / im.w, 52 / im.h) : 0, lw = k ? im.w * k + 14 : 0, w = this.wide - lw;
    const t = this.text(this.name, w, 20, { b: true, lh: 1.2 }), more = [...(look.about ? this.text(look.about, w, 10, { color: this.SOFT }) : []), ...(set?.at ? this.text(this.T('Filled in {t}', { t: FormKit.when(set.at, look.lang) }), w, 9, { color: this.SOFT }) : []), ...(this.send ? this.text(this.T('Type your answers, save the file, and send it back.'), w, 9.5, { b: true, color: this.c }) : [])], h = Math.max(this.tall(t) + this.tall(more) + 3, k ? im.h * k : 0);
    this.put([{ h: h + 20, draw: (p, y) => { if (k) p.drawImage(im.pdf, { x: this.M, y: y - im.h * k, width: im.w * k, height: im.h * k }); this.say(p, more, this.M + lw, this.say(p, t, this.M + lw, y, w) - 3, w); p.drawRectangle({ x: this.M, y: y - h - 9, width: this.wide, height: .8, color: DocPdf.colour(this.EDGE) }); } }]);
  },
  /** Rows onto pages. A question stays in one piece unless it is longer than most of a page. */
  put(rows) {
    const room = () => this.H - 52 - this.y, all = rows.reduce((a, r) => a + r.h, 0);
    if (all > room() && (all < 480 || rows.length === 1)) this.fresh();
    rows.forEach((r, i) => { const need = r.h + (r.keep && rows[i + 1] ? rows[i + 1].h : 0) + (r.keep && !rows[i + 1] ? 60 : 0); if (need > room() && this.y > 40) this.fresh(); this.sheets[this.sheets.length - 1].ops.push({ y: this.y, draw: r.draw }); this.y += r.h; });
  },
  half(f) {
    if (!/^(short|email|phone|number|money|date|time|yesno|drop|total)$/.test(f.type) || f.hint || (f.type === 'drop' && this.blank)) return false;
    return this.text(f.label, (this.wide - 14) / 2 - 20, 10.5, { b: true }).length < 3 && (this.blank || String(this.a[f.id] ?? '').length < 38);
  },

  /** One question: how tall it is, and how to draw it. */
  field(f, n, x, w) {
    if (f.type === 'note') { const l = this.text(f.label, w - 20, 10.5, { color: this.INK, lh: 1.45 }), rows = l.map((q, i) => ({ h: q.h + (i === l.length - 1 ? this.GAP + 4 : 0), draw: (p, y) => { p.drawRectangle({ x, y: y - q.h, width: 2.5, height: q.h, color: DocPdf.colour(this.c) }); this.say(p, [q], x + 12, y, w - 20); } })); return { rows }; }
    const { send, blank } = this, nw = n ? DocPdf.latinWidth(this.job, { size: 10.5, b: true, font: 'sans' }, `${n}. `) : 0;
    const label = this.text((f.label || this.T('Question')) + (f.required && blank ? ' *' : ''), w - nw, 10.5, { b: true }), num = n ? this.text(`${n}.`, 40, 10.5, { b: true, color: this.c }) : [];
    const wait = blank && f.when ? this.d.fields.find(q => q.id === f.when.id) : null, tip = [f.hint, wait ? this.T(`when ${f.when.op}`, { q: wait.label || this.T('the question'), v: /^(yesno|checkbox)$/.test(wait.type) ? this.T(f.when.v) : f.when.v }) : ''].filter(Boolean).join('  ');
    const hint = blank && tip ? this.text(tip, w - nw, 9, { color: this.SOFT }) : [], top = this.tall(label) + this.tall(hint) + 5;
    const box = this.box(f, x, w), head = (p, y) => { this.say(p, num, x, y, 40); this.say(p, hint, x + nw, this.say(p, label, x + nw, y, w - nw), w - nw); };
    if (box.rows) return { rows: [{ h: top, keep: true, draw: head }, ...box.rows, { h: this.GAP, draw() {} }] };
    void send; return { h: top + box.h, top, draw: (p, y, form, down = 0) => { head(p, y - down); box.draw(p, y - down - top, form); } };
  },
  key(f, ...at) { return ['fy_' + f.id, ...at].join('~'); },
  typeIn(form, name, p, x, y, w, h, { many = false, size = 11 } = {}) {
    const t = form.createTextField(name); if (many) t.enableMultiline(); t.addToPage(p, { x: x + 1, y: y - h + 1, width: w - 2, height: h - 2, borderWidth: 0, borderColor: undefined, backgroundColor: PDFLib.rgb(1, 1, 1), textColor: DocPdf.colour(this.INK) }); t.setFontSize(size);
  },
  line(f, x, w, h, many) { return { h, draw: (p, y, form) => { this.rect(p, x, y, w, h, { fill: '#ffffff' }); if (this.send) this.typeIn(form, this.key(f), p, x + 3, y - 1, w - 6, h - 2, { many }); } }; },
  said(t, x, w, more) { const l = this.text(t || this.T('Not answered'), w - 18, 10.5, t ? { ...more } : { color: this.SOFT }), h = Math.max(24, this.tall(l) + 10); return { h, draw: (p, y) => { this.rect(p, x, y, w, h, { fill: this.PALE }); this.say(p, l, x + 9, y - (h - this.tall(l)) / 2, w - 18); } }; },

  box(f, x, w) {
    const v = this.a[f.id], { blank, send } = this, K = FormKit, S = 11;
    if (!blank && !/^(choice|multi|yesno|checkbox|stars|scale|grid|table|photo|sign|total)$/.test(f.type)) {
      const t = K.words(this.d, f, this.a); if (f.type !== 'long' || t.length < 900) return this.said(t, x, w);
      return { rows: this.text(t, w - 14, 10.5, { lh: 1.45 }).map(l => ({ h: l.h, draw: (p, y) => { p.drawRectangle({ x, y: y - l.h, width: 1.4, height: l.h, color: DocPdf.colour(this.EDGE) }); this.say(p, [l], x + 10, y, w - 14); } })) };
    }
    switch (f.type) {
      case 'long': return this.line(f, x, w, 74, true);
      case 'total': { const t = blank ? null : K.total(this.d, f, this.a); return blank ? this.line(f, x, w, 26) : this.said(t === null ? '' : K.money(t, f.unit), x, w, { b: true, color: this.c }); }
      case 'choice': case 'multi': case 'yesno': case 'drop': case 'checkbox': return this.marks(f, x, w, S);
      case 'stars': return { h: send ? 38 : 24, draw: (p, y, form) => { for (let i = 0; i < f.top; i++) p.drawSvgPath(this.STAR, { x: x + i * 26, y, scale: .95, borderColor: DocPdf.colour(i < v ? '#d98e04' : '#8fa19d'), borderWidth: 1, color: DocPdf.colour(i < v ? '#f5b301' : '#ffffff') }); if (send) this.radio(form, f, [], Array.from({ length: f.top }, (_, i) => [p, x + i * 26 + 6.4, y - 26, 10])); } };
      case 'scale': {
        const n = f.max - f.min + 1, bw = Math.min(36, (w - (n - 1) * 5) / n), low = this.text(f.low || '', w / 2, 9, { color: this.SOFT }), high = this.text(f.high || '', w / 2, 9, { color: this.SOFT }), all = n * bw + (n - 1) * 5;
        const no = Array.from({ length: n }, (_, i) => this.text(String(i + f.min), bw, 10.5, { b: true, color: v === i + f.min ? '#ffffff' : this.INK }));
        return { h: 26 + (f.low || f.high ? 15 : 0) + (send ? 14 : 0), draw: (p, y, form) => { no.forEach((l, i) => { const X = x + i * (bw + 5); this.rect(p, X, y, bw, 24, { fill: v === i + f.min ? this.c : '#ffffff', line: v === i + f.min ? this.c : this.EDGE }); this.say(p, l, X, y - 5, bw, 'center'); }); if (send) this.radio(form, f, [], no.map((_, i) => [p, x + i * (bw + 5) + bw / 2 - 5, y - 27, 10])); const Y = y - 28 - (send ? 14 : 0); if (f.low) this.say(p, low, x, Y, all / 2); if (f.high) this.say(p, high, x + all / 2, Y, all / 2, 'right'); } };
      }
      case 'grid': {
        const lw = w * .36, cw = (w - lw) / f.options.length, hd = f.options.map(o => this.text(o, cw - 6, 9, { b: true, color: this.SOFT })), hh = Math.max(...hd.map(l => this.tall(l))) + 8;
        return { rows: [{ h: hh, keep: true, draw: (p, y) => hd.forEach((l, i) => this.say(p, l, x + lw + i * cw + 3, y - 3, cw - 6, 'center')) }, ...f.rows.map((r, i) => { const l = this.text(r, lw - 14, 10.5), h = Math.max(24, this.tall(l) + 9); return { h, draw: (p, y, form) => { if (i % 2 === 0) p.drawRectangle({ x, y: y - h, width: w, height: h, color: DocPdf.colour(this.PALE) }); this.say(p, l, x + 7, y - (h - this.tall(l)) / 2, lw - 14); const at = f.options.map((_, j) => [p, x + lw + j * cw + cw / 2 - S / 2, y - (h - S) / 2, S]); if (send) this.radio(form, f, [i], at); else at.forEach((q, j) => this.tick(p, q[1], q[2], S, v?.[i] === f.options[j], true)); } }; })] };
      }
      case 'table': return { rows: this.table(f, x, w, v) };
      case 'photo': case 'sign': return this.pictures(f, x, w, v);
      default: return this.line(f, x, w, 26);
    }
  },
  /** Choices, as many to a line as fit. */
  marks(f, x, w, S) {
    const v = this.a[f.id], { send, blank } = this, list = f.type === 'yesno' ? ['Yes', 'No'] : f.type === 'checkbox' ? ['Yes'] : f.options, has = f.type === 'checkbox' ? (v === true ? ['Yes'] : []) : Array.isArray(v) ? v : v ? [v] : [], own = has.find(o => !list.includes(o));
    const round = !/^(multi|checkbox)$/.test(f.type), fixed = /^(yesno|checkbox)$/.test(f.type), all = list.map((o, i) => ({ o, i, say: fixed ? this.T(o) : o })); if (f.other) all.push({ o: 'Other', say: own ? `${this.T('Other')}: ${own}` : this.T('Other'), i: 'o', on: own !== undefined, room: blank ? 130 : 0 });
    const items = all.map(q => { const l = this.text(q.say, w - S - 10, 10.5), one = l.length === 1 ? l[0].w : w - S - 10; return { ...q, l, w: S + 7 + one + (q.room || 0) + 20, h: Math.max(20, this.tall(l) + 6) }; });
    const even = Math.max(...items.map(i => i.w)), cols = Math.max(1, Math.min(4, Math.floor((w + 20) / even))), cw = w / cols, rows = [];
    for (let i = 0; i < items.length; i += cols) rows.push(items.slice(i, i + cols));
    const draw = (r, h) => (p, y, form) => r.forEach((q, i) => { const X = x + i * cw, on = q.on ?? has.includes(q.o); if (!send) this.tick(p, X, y - 4, S, on, round); else if (round) (this.held ||= new Map()).set(f.id, [...(this.held.get(f.id) || []), [String(q.i), p, X, y - 4, S]]); else { const b = form.createCheckBox(this.key(f, q.i)); b.addToPage(p, { x: X, y: y - 4 - S, width: S, height: S, borderWidth: 1, borderColor: DocPdf.colour('#8fa19d') }); }
      this.say(p, q.l, X + S + 7, y - 2.5, w); if (q.i === 'o' && blank) { const X2 = X + S + 7 + q.l[0].w + 6; if (send) { this.rect(p, X2, y, 124, 19, { fill: '#ffffff' }); this.typeIn(form, this.key(f, 'say'), p, X2 + 2, y - 1, 120, 17, { size: 10 }); } else p.drawLine({ start: { x: X2, y: y - 15 }, end: { x: X2 + 124, y: y - 15 }, thickness: .7, color: DocPdf.colour('#8fa19d') }); } void h; });
    const out = rows.map(r => { const h = Math.max(...r.map(q => q.h)); return { h, draw: draw(r, h) }; });
    if (send && round) { const end = out[out.length - 1], was = end.draw; end.draw = (p, y, form) => { was(p, y, form); const g = this.group(form, this.key(f)); for (const [val, q, X, Y, s] of this.held.get(f.id)) g.addOptionToPage(val, q, { x: X, y: Y - s, width: s, height: s, borderWidth: 1, borderColor: DocPdf.colour('#8fa19d') }); this.held.delete(f.id); }; }
    if (out.length > 1 || cols === 1) return { rows: out };
    return { h: out[0].h, draw: out[0].draw };
  },
  group(form, name) { const g = form.createRadioGroup(name); g.enableOffToggling?.(); return g; },
  radio(form, f, at, spots) { const g = this.group(form, this.key(f, ...at)); spots.forEach(([p, x, y, s], i) => g.addOptionToPage(String(i), p, { x, y: y - s, width: s, height: s, borderWidth: 1, borderColor: DocPdf.colour('#8fa19d') })); },

  table(f, x, w, v) {
    const K = FormKit, cols = f.cols, wt = cols.map(c => /^(short)$/.test(c.type) ? 1.7 : 1), all = wt.reduce((a, b) => a + b, 0), cw = wt.map(n => w * n / all), at = cw.map((_, i) => x + cw.slice(0, i).reduce((a, b) => a + b, 0)), num = i => /^(number|money|amount)$/.test(cols[i].type);
    const row = (cells, { b = false, fill = null, min = 21, r = -1 } = {}) => { const l = cells.map((t, i) => this.text(t || ' ', cw[i] - 12, 10, { b, color: b && fill ? this.c : this.INK })), h = Math.max(min, ...l.map(q => this.tall(q) + 8)); return { h, keep: b && r < 0, draw: (p, y, form) => { cells.forEach((_, i) => { p.drawRectangle({ x: at[i], y: y - h, width: cw[i], height: h, borderColor: DocPdf.colour(this.EDGE), borderWidth: .7, color: DocPdf.colour(fill || '#ffffff') }); this.say(p, l[i], at[i] + 6, y - (h - this.tall(l[i])) / 2, cw[i] - 12, num(i) ? 'right' : 'left'); if (this.send && r >= 0 && cols[i].type !== 'amount') this.typeIn(form, this.key(f, r, i), p, at[i] + 1, y - 1, cw[i] - 2, h - 2, { size: 10 }); }); } }; };
    const data = this.blank ? Array.from({ length: Math.max(f.start, 4) }, () => cols.map(() => '')) : K.rowsOf(f, v), sum = !this.blank && f.sum ? K.tableSum(f, v) : null, c = K.sumCol(f);
    if (!data.length) data.push(cols.map(() => ''));
    return [row(cols.map(q => q.label || this.T('Column')), { b: true, fill: this.tint }), ...data.map((r, i) => row(r, { r: i, min: this.blank ? 23 : 21 })), ...(sum !== null ? [row(cols.map((q, i) => i === c ? (/^(money|amount)$/.test(q.type) ? K.money(sum, f.unit) : K.money(sum, '')) : i === (c ? 0 : 1) ? this.T('Total') : ''), { b: true, r: 0, fill: this.PALE })] : [])].map((q, i, l) => i === l.length - 1 ? { ...q, keep: false } : q);
  },
  pictures(f, x, w, v) {
    const sign = f.type === 'sign', list = [].concat(v || []).map(s => this.job.images.get(s)).filter(i => i && !i.bad);
    if (!list.length && !this.blank) return this.said('', x, w); if (!sign && this.send) { const t = this.text(this.T('Send the photo along with this file.'), w, 10, { color: this.SOFT }); return { h: 16, draw: (p, y) => this.say(p, t, x, y, w) }; }
    if (!list.length) { const h = sign ? 62 : 104, bw = sign ? Math.min(w, 250) : 92; return { h, draw: (p, y) => { this.rect(p, x, y, bw, h, { fill: '#ffffff' }); } }; }
    const per = sign ? 1 : Math.min(3, list.length), cw = (w - (per - 1) * 10) / per, most = sign ? 58 : per === 1 ? 190 : 150, rows = [];
    for (let i = 0; i < list.length; i += per) { const r = list.slice(i, i + per).map(im => { const k = Math.min((sign ? 230 : per === 1 ? w * .6 : cw) / im.w, most / im.h); return { im, w: im.w * k, h: im.h * k }; }), h = Math.max(...r.map(q => q.h)) + 8; rows.push({ h, draw: (p, y) => r.forEach((q, j) => p.drawImage(q.im.pdf, { x: x + j * (cw + 10), y: y - q.h, width: q.w, height: q.h })) }); }
    return rows.length > 1 ? { rows } : { h: rows[0].h, draw: rows[0].draw };
  }
};

/** The form as a PDF, wherever the app needs one: what has been answered, or an empty one. */
async function formToPdf(name, d) {
  const now = Object.values(d.answers || {}).some(v => v !== '' && v !== null && v !== undefined), sets = [...(now ? [{ answers: d.answers }] : []), ...(d.entries || [])];
  return FormPdf.make(d, name, { sets: sets.length ? sets : null });
}
