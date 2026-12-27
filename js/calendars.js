/* Fylunor — calendars to print: a year on one page, or a page for each month,
 * with the person's own photos and own dates, in English, Hindi or Telugu.
 *
 * Only days that never move are filled in (15 August, 2 October). Festivals that
 * follow the moon change every year and from place to place, so they are not
 * guessed: the person types the ones they want.
 *
 * Drawn on the same page as the code posters (CodeKit.page): 10 to a millimetre.
 */
const Calendar = {
  FIXED: [[1, 1, 'New Year', 'नया साल', 'నూతన సంవత్సరం'], [26, 1, 'Republic Day', 'गणतंत्र दिवस', 'గణతంత్ర దినోత్సవం'], [8, 3, 'Women’s Day', 'महिला दिवस', 'మహిళా దినోత్సవం'], [1, 5, 'Labour Day', 'मज़दूर दिवस', 'కార్మిక దినోత్సవం'], [15, 8, 'Independence Day', 'स्वतंत्रता दिवस', 'స్వాతంత్ర్య దినోత్సవం'], [5, 9, 'Teachers’ Day', 'शिक्षक दिवस', 'ఉపాధ్యాయ దినోత్సవం'], [2, 10, 'Gandhi Jayanti', 'गांधी जयंती', 'గాంధీ జయంతి'], [14, 11, 'Children’s Day', 'बाल दिवस', 'బాలల దినోత్సవం'], [25, 12, 'Christmas', 'क्रिसमस', 'క్రిస్మస్']],
  month: (m, y, lang) => new Intl.DateTimeFormat(`${lang}-IN`, { month: 'long' }).format(new Date(y, m, 1)),
  days: (lang, first, how) => Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(`${lang}-IN`, { weekday: how }).format(new Date(2023, 0, 1 + first + i))),
  /** "15/8 Annual day", "3 Mar - 5 Mar School trip". @returns { list: [{ d, m, y, to, say }], bad } */
  dates(text) {
    const M = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' '), list = [], bad = [], one = /^(\d{1,2})(?:st|nd|rd|th)?\s*(?:[/.-]\s*(\d{1,2})(?:\s*[/.-]\s*(\d{4}|\d{2}))?|\s+([a-z]{3,9})\.?(?:,?\s+(\d{4}))?)/i;
    for (const raw of String(text || '').split('\n')) {
      let s = raw.trim(); if (!s) continue; const read = () => { const m = one.exec(s); if (!m) return null; const mo = m[2] ? +m[2] : M.indexOf(m[4].slice(0, 3).toLowerCase()) + 1; if (mo < 1 || mo > 12 || +m[1] < 1 || +m[1] > 31) return null; s = s.slice(m[0].length).trim(); const y = m[3] || m[5]; return { d: +m[1], m: mo, y: y ? +y + (y.length === 2 ? 2000 : 0) : null }; };
      const a = read(); if (!a) { bad.push(raw.trim()); continue; } let to = null; const gap = /^(?:to|[-–])\s*(?=\d)/i.exec(s); if (gap) { const was = s; s = s.slice(gap[0].length); to = read(); if (!to) s = was; } s = s.replace(/^[-–:=,\s]+/, ''); if (!s) { bad.push(raw.trim()); continue; } list.push({ ...a, to, say: s });
    }
    return { list, bad };
  },
  /** What stands on every day: a map "y-m-d" → [{ say, own }]. */
  marks(v) {
    const at = new Map(), put = (y, m, d, say, own) => { const k = `${y}-${m}-${d}`, l = at.get(k) || []; if (!l.some(x => x.say === say)) l.push({ say, own }); at.set(k, l); }, li = { en: 2, hi: 3, te: 4 }[v.lang], years = [+v.year, +v.year + 1];
    for (const y of years) { if (v.fixed) for (const f of this.FIXED) put(y, f[1], f[0], f[li], false); for (const e of this.dates(v.mine).list) { if (e.y && e.y !== y) continue; const end = e.to ? new Date(e.to.y || (e.to.m < e.m ? y + 1 : y), e.to.m - 1, e.to.d) : null; const t = new Date(y, e.m - 1, e.d); if (t.getMonth() !== e.m - 1) continue; for (let n = 0; n < 62; n++) { put(t.getFullYear(), t.getMonth() + 1, t.getDate(), e.say, true); t.setDate(t.getDate() + 1); if (!end || t > end) break; } } }
    return at;
  },
  soft: (ink, k = .12) => { const n = parseInt(ink.slice(1), 16), f = s => Math.round(255 + ((n >> s & 255) - 255) * k).toString(16).padStart(2, '0'); return `#${f(16)}${f(8)}${f(0)}`; },
  /** A picture filling a box, cut where it does not fit. */
  fill(D, im, x, y, w, h, r = 0) { const k = Math.max(w / im.width, h / im.height), c = Pic.canvas(Math.min(2400, w), Math.min(2400, w) * h / w), g = c.getContext('2d'), z = c.width / w; g.imageSmoothingQuality = 'high'; g.drawImage(im, (w - im.width * k) / 2 * z, (h - im.height * k) / 2 * z, im.width * k * z, im.height * k * z); D.pics.push({ im: c, x, y, w, h, r }); },
  /** One month in a box. `big` has room for words under each day. */
  grid(D, v, y, m, at, X, Y, W, H, big) {
    const first = +v.first, lead = (new Date(y, m, 1).getDay() - first + 7) % 7, last = new Date(y, m + 1, 0).getDate(), rows = big ? Math.ceil((lead + last) / 7) : 6, cw = W / 7, hd = big ? 90 : H * .13, ch = (H - hd) / rows, dark = '#1B2A28', red = '#C22B2B', say = (t, x, yy, size, ink, bold, most, al) => D.words.push({ t: String(t), x, y: yy, size, ink, bold, most, al });
    this.days(v.lang, first, big ? 'short' : 'narrow').forEach((d, i) => say(d, X + cw * (i + .5), Y + hd / 2, big ? 46 : Math.min(cw * .42, 30), (first + i) % 7 === 0 ? red : v.ink, true, cw * .94));
    const line = (x, yy, w, h) => D.paths.push({ d: CodeMake.round(x, yy, w, h, 0), ink: this.soft(v.ink, .4) }); if (big) { for (let r = 0; r <= rows; r++) line(X, Y + hd + r * ch - 1, W, 2); for (let c = 0; c <= 7; c++) line(X + c * cw - 1, Y + hd, 2, ch * rows); }
    for (let d = 1; d <= last; d++) {
      const i = lead + d - 1, c = i % 7, r = i / 7 | 0, x = X + c * cw, yy = Y + hd + r * ch, sun = (first + c) % 7 === 0, notes = at.get(`${y}-${m + 1}-${d}`) || [];
      if (big) { if (notes.length) D.paths.unshift({ d: CodeMake.round(x, yy, cw, ch, 0), ink: this.soft(v.ink) }); say(d, x + 24, yy + 50, 66, sun || notes.some(n => !n.own) ? red : dark, true, 0, 'left'); notes.slice(0, 3).forEach((n, k) => { for (const [j, t] of this.lines(n.say, cw - 34, 34, notes.length > 1 ? 1 : 3).entries()) { const at = yy + 112 + k * 44 + j * 40; if (at < yy + ch - 10) say(t, x + 18, at, 34, n.own ? v.ink : red, false, cw - 28, 'left'); } }); }
      else { const s = Math.min(cw * .5, ch * .62); if (notes.length) D.paths.push({ d: CodeMake.circle(x + cw / 2, yy + ch / 2, Math.min(cw, ch) * .46), ink: v.ink }); say(d, x + cw / 2, yy + ch / 2 + s * .04, s, notes.length ? CodeMake.on(v.ink) : sun ? red : dark, notes.length > 0 || sun); }
    }
  },
  lines(t, w, size, most) { const g = (this.pen ||= Pic.canvas(2, 2).getContext('2d')); g.font = CodeMake.face(size); const out = []; let l = ''; for (const x of String(t).split(/\s+/)) { if (l && g.measureText(`${l} ${x}`).width > w) { out.push(l); l = x; } else l = l ? `${l} ${x}` : x; } if (l) out.push(l); if (out.length > most) { out.length = most; out[most - 1] = `${out[most - 1]}…`; } return out; },
  year(v, at, pics) {
    const side = v.turn === 'side', W = side ? 2970 : 2100, H = side ? 2100 : 2970, D = CodeKit.page(W, H), m0 = +v.start, y = +v.year, im = pics[0], cols = side ? 4 : 3, rows = 12 / cols, title = m0 ? `${y}–${String((y + 1) % 100).padStart(2, '0')}` : String(y); let top = 110;
    if (im) { const h = side ? 420 : 760; this.fill(D, im, 0, 0, W, h); top = h + 50; }
    D.words.push({ t: title, x: 110, y: top + 70, size: 150, ink: v.ink, bold: true, al: 'left' }); if (v.name.trim()) D.words.push({ t: v.name.trim(), x: W - 110, y: top + 76, size: 70, ink: '#1B2A28', bold: true, most: W - 850, al: 'right' }); top += 190;
    const list = [...at].filter(([k]) => { const [a, b] = k.split('-').map(Number), i = (a - y) * 12 + b - 1 - m0; return i >= 0 && i < 12; }).flatMap(([k, l]) => l.map(n => ({ k: k.split('-').map(Number), ...n }))).sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1] || a.k[2] - b.k[2]), short = [], had = new Map(); for (const n of list) { const w = had.get(n.say); if (w && new Date(n.k[0], n.k[1] - 1, n.k[2]) - new Date(w.z[0], w.z[1] - 1, w.z[2]) < 1.5 * 864e5) w.z = n.k; else { const e = { a: n.k, z: n.k, say: n.say }; short.push(e); had.set(n.say, e); } }
    const wide = side ? 4 : 3, show = short.slice(0, wide * (side ? 4 : 6)), foot = show.length ? Math.ceil(show.length / wide) * 46 + 50 : 0, gx = 80, gy = 50, w = (W - 220 - gx * (cols - 1)) / cols, h = (H - top - 90 - foot - gy * (rows - 1)) / rows;
    for (let i = 0; i < 12; i++) { const a = new Date(y, m0 + i, 1), X = 110 + (i % cols) * (w + gx), Y = top + (i / cols | 0) * (h + gy); D.words.push({ t: this.month(a.getMonth(), a.getFullYear(), v.lang) + (m0 && (!i || !a.getMonth()) ? ` ${a.getFullYear()}` : ''), x: X + 8, y: Y + 26, size: 50, ink: v.ink, bold: true, al: 'left', most: w }); D.paths.push({ d: CodeMake.round(X, Y + 60, w, 5, 2), ink: v.ink }); this.grid(D, v, a.getFullYear(), a.getMonth(), at, X, Y + 74, w, h - 74, false); }
    const sm = n => new Intl.DateTimeFormat(`${v.lang}-IN-u-nu-latn`, { day: 'numeric', month: 'short' }).format(new Date(n[0], n[1] - 1, n[2])); show.forEach((n, i) => { const cw = (W - 220) / wide; D.words.push({ t: `${sm(n.a)}${String(n.z) !== String(n.a) ? ` – ${sm(n.z)}` : ''}  ${n.say}`, x: 110 + (i % wide) * cw, y: H - 70 - foot + 40 + (i / wide | 0) * 46, size: 32, ink: '#1B2A28', most: cw - 30, al: 'left' }); }); return D;
  },
  page(v, i, at, pics) {
    const side = v.turn === 'side', W = side ? 2970 : 2100, H = side ? 2100 : 2970, D = CodeKit.page(W, H), a = new Date(+v.year, +v.start + i, 1), y = a.getFullYear(), m = a.getMonth(), im = pics.length ? pics[i % pics.length] : null, name = this.month(m, y, v.lang), P = 110; let X = P, Y = P, w = W - 2 * P, h = H - 2 * P;
    if (im && side) { this.fill(D, im, 0, 0, 1130, H); X = 1130 + 90; w = W - X - P; } else if (im) { this.fill(D, im, 0, 0, W, 1330); Y = 1330 + 60; h = H - Y - P; }
    D.words.push({ t: name, x: X, y: Y + 70, size: 150, ink: v.ink, bold: true, al: 'left', most: w - 340 }, { t: String(y), x: X + w, y: Y + 80, size: 90, ink: '#5B6B69', al: 'right' }); if (v.name.trim()) D.words.push({ t: v.name.trim(), x: X + w, y: H - 62, size: 44, ink: '#5B6B69', al: 'right', most: w });
    const wd = im ? 0 : side ? 0 : 420; this.grid(D, v, y, m, at, X, Y + 180, w, h - 180 - (v.name.trim() ? 20 : 0) - wd, true); if (wd) { const ly = H - P - wd + 90; D.words.push({ t: { en: 'Notes', hi: 'नोट', te: 'గమనికలు' }[v.lang], x: X, y: ly, size: 54, ink: v.ink, bold: true, al: 'left' }); for (let k = 1; k < 4; k++) D.paths.push({ d: CodeMake.round(X, ly + k * 90, w, 3, 0), ink: this.soft(v.ink, .4) }); } return D;
  }
};

ToolKit.add({
  'doc-calendar': {
    title: 'Calendar', sub: 'A year on a page or a page for each month, with your photos and your dates.', takes: 'none', sample: 1, go: 'Make the calendar',
    prepare(job) { job.pics ||= []; },
    fields: job => [
      { id: 'make', type: 'pick', label: 'Make', options: [['year', 'A year on one page'], ['months', 'A page for each month'], ['one', 'One month']] },
      { id: 'year', type: 'number', label: 'Year', min: 1900, max: 2100, value: new Date().getMonth() > 8 ? new Date().getFullYear() + 1 : new Date().getFullYear() },
      { id: 'start', type: 'choose', label: job.v.make === 'one' ? 'Month' : 'First month', options: Array.from({ length: 12 }, (_, i) => [String(i), Calendar.month(i, 2024, 'en')]), value: '0' },
      { id: 'lang', type: 'pick', label: 'Words in', options: [['en', 'English'], ['hi', 'हिन्दी'], ['te', 'తెలుగు']] },
      { id: 'first', type: 'pick', label: 'Week starts on', options: [['0', 'Sunday'], ['1', 'Monday']] },
      { type: 'html', html: j => `<div class="tk-row"><span class="tk-label">Photos</span><div class="tk-chips"><button type="button" class="chip" data-tk="own" data-o="pics">${icon('i-image')} ${j.pics?.length ? `${Work.many(j.pics.length, 'photo')}, change` : 'Choose photos'}</button>${j.pics?.length ? `<button type="button" class="chip" data-tk="own" data-o="nopics">${icon('i-close')} No photos</button>` : ''}</div><p class="tk-hint">${j.v.make === 'months' ? 'One for each month, in the order you choose them.' : 'One photo goes at the top.'}</p></div>` },
      { id: 'mine', type: 'area', label: 'Your own dates', placeholder: '15/3 Annual day\n10 Apr - 25 May Summer holidays\n4 Nov Diwali', hint: v => { const { bad } = Calendar.dates(v.mine); return bad.length ? `This line has no date the calendar understands: ${bad[0].slice(0, 40)}` : 'One on each line: birthdays, exams, festivals. Festivals that move each year are not filled in for you.'; } },
      { id: 'fixed', type: 'switch', label: 'Days that never change', hint: '26 January, 15 August, 2 October and others', value: true },
      { id: 'name', type: 'text', label: 'Your shop, school or family name', placeholder: 'Leave it empty for none' },
      { id: 'ink', type: 'colour', label: 'Colour', options: [['#0B6157', 'Green'], ['#1E3A8A', 'Blue'], ['#7F1D1D', 'Red'], ['#4C1D95', 'Purple'], ['#9A3412', 'Orange'], ['#1F2937', 'Dark grey']], any: true },
      { id: 'turn', type: 'pick', label: 'Page', options: [['up', 'Upright'], ['side', 'Sideways']] }, { id: 'size', type: 'pick', label: 'Paper', options: [['a4', 'A4'], ['a3', 'A3'], ['a5', 'A5']] }, { id: 'to', type: 'pick', label: 'Save as', options: [['pdf', 'PDF'], ['png', 'Picture']], when: v => v.make !== 'months' }
    ],
    act(job, o) { if (o === 'nopics') { job.pics = []; ToolKit.redraw(); return ToolKit.look(0); } if (o !== 'pics') return; const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', multiple: true }); i.onchange = async () => { const got = []; for (const f of [...i.files].slice(0, 12)) try { const im = await ToolKit.decode(f), k = Math.min(1, 2400 / Math.max(im.width, im.height)), c = Pic.canvas(im.width * k, im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); im.close?.(); got.push(c); } catch { toast(`${f.name} could not be opened`); } if (ToolKit.job !== job || !got.length) return; job.pics = got; ToolKit.redraw(); ToolKit.look(0); }; i.click(); },
    views: job => job.v.make === 'months' ? 12 : 1,
    sheet(job, i) { const { v } = job, y = +v.year; if (!(y >= 1900 && y <= 2100)) throw new Error('Type a year between 1900 and 2100.'); const at = Calendar.marks(v), pics = job.pics || []; return v.make === 'year' ? Calendar.year(v, at, pics) : Calendar.page(v, i, at, pics); },
    async show(job) { return CodeMake.paint(this.sheet(job, job.at || 0), job.v.turn === 'side' ? 760 : 560); },
    async run(_, v, { say }) {
      const job = ToolKit.job, n = this.views(job), name = v.make === 'one' ? `Calendar ${Calendar.month(+v.start, +v.year, 'en')} ${v.year}` : `Calendar ${v.year}`, size = PdfDraw.PAPER[v.size], pages = []; for (let i = 0; i < n; i++) { await say(n > 1 ? `Month ${i + 1} of ${n}` : 'Drawing', i / n); pages.push(this.sheet(job, i)); }
      if (v.to === 'png' && n === 1) return [{ name: `${name}.png`, kind: 'image', blob: await canvasBlob(CodeMake.paint(pages[0], v.turn === 'side' ? 3508 : 2480), 'image/png') }];
      const f = await CodeKit.pdf(pages, name, v.turn === 'side' ? [size[1], size[0]] : size); return { files: [f], note: v.make === 'months' && v.turn === 'side' ? 'Punch the top or the side to hang it.' : '' };
    }
  }
});
