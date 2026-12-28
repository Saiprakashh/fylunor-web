/* Fylunor — the scanner's tools for photos that are already taken.
 *
 *   scan-fix    photos of paper made into clean pages     scan-flat   curved pages made flat
 *   scan-pen    pen, pencil and ruled lines taken off     scan-long   a long paper from several photos
 *   scan-more   pages added to a PDF with the camera      scan-old    old prints cut apart and freshened
 *   scan-card   a business card as a contact              scan-bills  receipts as rows of a spreadsheet
 *   scan-pass   the details in the lines at the foot of a passport
 *
 * The work on the dots is js/scanwork.js; a page is made by js/scankit.js.
 */

/* ================= what they share ================= */
const ScanTool = {
  LOOK: { id: 'look', type: 'pick', label: 'Look', options: ScanKit.LOOKS },
  OUT: { id: 'out', type: 'pick', label: 'Save as', options: [['pdf', 'One PDF'], ['pics', 'Pictures']] },
  mode: 'doc',
  /** One photo as a page, at the settings chosen. Small and quick while it is only being looked at. */
  async page(f, v, more = {}, sample = false) {
    const src = await Pix.img(f); if (f.quad === undefined) f.quad = await ScanKit.paper(src); const q = v.find === false ? null : f.quad, im = ScanKit.dots(src, sample ? 1300 : 3000);
    const [o] = await ScanKit.run('page', im, { q, r: await ScanKit.shape(q, f.w, f.h), side: sample ? 1150 : 2600, turn: 0, look: v.look || 'clean', more: +v.more || 0, only: 0, ...more }); return { c: ScanKit.canvas(o.im), note: o.note, found: Boolean(q) };
  },
  base: f => ToolKit.base(f.name),
  /** Many photos in, one PDF or many pictures out. */
  many: d => ({
    takes: 'image', many: true, sample: 1, views: job => job.files.length, named: job => job.files.length > 1 ? `${(job.at || 0) + 1} of ${job.files.length}${job.info ? ` · ${job.info}` : ''}` : job.info || '',
    async show(job) { const no = this.none?.(job.v); if (no) return no; const f = job.files[job.at || 0], p = await ScanTool.page(f, job.v, this.how(job.v), true); job.info = this.info?.(p, job.v) || ''; return p.c; },
    async run(files, v, { say }) {
      const no = this.none?.(v); if (no) throw new Error(no); const pages = []; let lost = 0; const say2 = this.sum ? [] : null;
      for (const [i, f] of files.entries()) { await say(files.length > 1 ? `Page ${i + 1} of ${files.length}` : 'Working on the page', i / files.length); const p = await ScanTool.page(f, v, this.how(v)); Pix.free(f, files.length); if (v.find && !p.found) lost++; say2?.push(p); pages.push({ blob: await ScanKit.blobOf(p.c, v.look, .9), mode: 'doc', w: p.c.width, h: p.c.height, name: f.name }); }
      const note = [this.sum?.(say2, v), lost ? `${lost === files.length ? 'The edges of the paper were not clear' : `On ${Pix.s(lost, 'photo')} the edges were not clear`}, so the whole photo was used.` : ''].filter(Boolean).join(' '), tail = this.tail;
      if (v.out === 'pics') return { files: pages.map(p => ({ name: `${ToolKit.base(p.name)} ${tail}.jpg`, kind: 'image', blob: p.blob })), note };
      await say('Making the PDF', .96); return { files: [{ name: `${ToolKit.base(files[0].name)} ${tail}.pdf`, kind: 'pdf', blob: await ScanKit.pdf(pages, { size: v.size || '', title: ToolKit.base(files[0].name) }) }], note };
    }, ...d
  }),
  SIZE: { id: 'size', type: 'pick', label: 'Page size', options: [['', 'As each page is'], ['a4', 'A4'], ['letter', 'Letter']], when: v => v.out === 'pdf' },
  ORDER: { id: 'order', type: 'order', label: 'Order of the pages' },
  FIND: { id: 'find', type: 'switch', label: 'Find the paper', hint: 'Cuts away the table round it and makes it straight', value: true },
  /** Words of one picture, read for a tool. English print only. */
  async words(blob, say) { return OCR.recognize(blob, p => say?.(p.stage || 'Reading', p.progress)); }
};

ToolKit.add({
  'scan-fix': ScanTool.many({
    title: 'Clean up photos', sub: 'Photos of paper become clean, straight pages.', go: 'Make the pages', tail: 'scan',
    fields: job => [ScanTool.LOOK, { id: 'more', type: 'range', label: 'How dark the words are', min: -50, max: 50, step: 5, value: 0, say: n => n > 0 ? `+${n}` : String(n), when: v => v.look !== 'photo' }, ScanTool.FIND, { id: 'flat', type: 'switch', label: 'Straighten curved lines' }, { id: 'fingers', type: 'switch', label: 'Take away fingers at the edge' }, ...(job.files.length > 1 ? [ScanTool.ORDER] : []), ScanTool.OUT, ScanTool.SIZE],
    how: v => ({ flat: v.flat, fingers: v.fingers }), info: (p, v) => v.find && !p.found ? 'The edges are not clear' : ''
  }),
  'scan-flat': ScanTool.many({
    title: 'Flatten curved pages', sub: 'Pages of a book or a folded letter, with their lines made straight.', go: 'Flatten them', tail: 'flat',
    fields: job => [ScanTool.LOOK, { id: 'fingers', type: 'switch', label: 'Take away fingers at the edge', value: true }, ScanTool.FIND, ...(job.files.length > 1 ? [ScanTool.ORDER] : []), ScanTool.OUT, ScanTool.SIZE, { type: 'note', label: 'It follows the lines of writing, so it needs a page with some lines on it. Photograph one page at a time, from above.' }],
    how: v => ({ flat: true, fingers: v.fingers }), info: p => p.note.bent ? 'Made straight' : 'The lines are straight already', sum(all) { const n = all.filter(p => p.note.bent).length; return n === all.length ? '' : n ? `${n} of ${Pix.s(all.length, 'page')} had curved lines.` : 'The lines were straight already, or there were too few of them to follow.'; }
  }),
  'scan-pen': ScanTool.many({
    title: 'Remove pen marks', sub: 'Takes handwriting, pencil or ruled lines off a printed page.', go: 'Take them off', tail: 'without marks',
    fields: job => [...ScanKit.PENS.map(([k, s], i) => ({ id: k, type: 'switch', label: s, value: i < 2 })), { ...ScanTool.LOOK, options: ScanKit.LOOKS.filter(([k]) => /clean|grey|bw/.test(k)) }, ScanTool.FIND, ...(job.files.length > 1 ? [ScanTool.ORDER] : []), ScanTool.OUT, ScanTool.SIZE, { type: 'note', label: 'Black pen looks the same as black print, so it stays. Coloured print can go with the pen of that colour. Keep the first photo as proof of what was written.' }],
    none: v => ScanKit.PENS.some(([k]) => v[k]) ? '' : 'Choose what to take off.', how: v => ({ marks: Object.fromEntries(ScanKit.PENS.map(([k]) => [k, Boolean(v[k])])) }), info: p => p.note.gone > .0002 ? '' : 'No such marks were found', sum: all => all.every(p => !(p.note.gone > .0002)) ? 'No such marks were found.' : 'Read the page once, to be sure no words went with the marks.'
  }),

  /* ================= one long paper ================= */
  'scan-long': {
    title: 'Long paper in parts', sub: 'A long bill or statement, from several photos of it.', takes: 'image', many: true, min: 2, sample: 1, go: 'Join them', autoGo: '',
    fields: [{ id: 'order', type: 'order', label: 'From the top down' }, { ...ScanTool.LOOK, value: 'grey' }, { ...ScanTool.FIND, hint: 'Cuts away the table at the sides' }, { id: 'out', type: 'pick', label: 'Save as', options: [['pdf', 'One long page'], ['a4', 'A4 pages'], ['pics', 'One picture']] }, { type: 'note', label: 'Each photo should show a little of the one before, so the place where they meet can be found.' }],
    async parts(files, v, say, sample) {
      const W = sample ? 520 : 1400, out = []; for (const [i, f] of files.entries()) { await say(`Photo ${i + 1} of ${files.length}`, i / files.length * .7); const src = await Pix.img(f); if (f.side === undefined) { const q = await ScanKit.paper(src); f.side = q || null; } let q = v.find === false ? null : f.side; if (q && ScanWork.area(q) < .25) q = null; const big = ScanKit.dots(src, sample ? 1300 : 3000), len = (a, b) => Math.hypot((a[0] - b[0]) * big.w, (a[1] - b[1]) * big.h), H = q ? Math.round(W * (len(q[0], q[3]) + len(q[1], q[2])) / (len(q[0], q[1]) + len(q[3], q[2]))) : Math.round(W * big.h / big.w); Pix.free(f, files.length); const im = q ? await ScanKit.run('warp', big, q, W, H) : (c => ({ d: c.getContext('2d').getImageData(0, 0, W, H).data, w: W, h: H }))(Pix.size(ScanKit.canvas(big), W, H)); out.push(im); } return out;
    },
    async whole(files, v, say, sample) {
      const parts = await this.parts(files, v, say, sample), at = [{ x: 0, y: 0, z: 1 }]; let miss = 0; for (let i = 1; i < parts.length; i++) { await say('Finding where they meet', .7 + i / parts.length * .15); const a = parts[i - 1], b = parts[i], o = at[i - 1], m = await ScanKit.run('runOn', { ...a, d: a.d.slice() }, { ...b, d: b.d.slice() }); if (m) { const z = o.z / m.z, W = a.w; at.push({ x: o.x + (W / 2) * o.z + 0 - (W / 2 + m.x * W) * z, y: o.y + m.y * a.h * o.z, z, on: true }); } else { miss++; at.push({ x: 0, y: o.y + a.h * o.z, z: 1 }); } }
      const W = parts[0].w, H = Math.max(...parts.map((p, i) => at[i].y + p.h * at[i].z)), k = Math.min(1, 16000 / H, Math.sqrt(4e7 / (W * H))), c = Pic.canvas(W * k, H * k), g = Pix.ctx(c); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.scale(k, k);
      for (const [i, p] of parts.entries()) { const o = at[i]; await say('Joining', .86 + i / parts.length * .1); const [lit] = await ScanKit.run('page', p, { look: v.look || 'grey', side: 99999 }); g.save(); if (i && o.on) { const a = at[i - 1], end = a.y + parts[i - 1].h * a.z, cut = o.y + (end - o.y) / 2; g.beginPath(); g.rect(0, cut, W, H - cut); g.clip(); } g.drawImage(ScanKit.canvas(lit.im), o.x, o.y, p.w * o.z, p.h * o.z); g.restore(); } return { c, miss };
    },
    async run(files, v, { say, sample }) {
      const { c, miss } = await this.whole(files, v, say, sample), name = ToolKit.base(files[0].name), note = miss ? `${miss === 1 ? 'At one place' : `At ${miss} places`} the photos do not show the same lines, so they were put one under another. Take them again with more overlap if something is missing.` : 'The photos were joined where their lines meet. Check those places once.', blob = await ScanKit.blobOf(c, v.look, .88); if (sample || v.out === 'pics') return { files: [{ name: `${name} joined.jpg`, kind: 'image', blob }], note };
      if (v.out !== 'a4') return { files: [{ name: `${name} joined.pdf`, kind: 'pdf', blob: await ScanKit.pdf([{ blob, mode: 'receipt' }], { title: name }) }], note };
      // Cut where there is no writing, so no line is split over two pages.
      const tall = Math.round(c.width * 287 / 200), g = c.getContext('2d', { willReadFrequently: true }), pages = []; for (let y = 0; y < c.height - 8;) { let h = Math.min(tall, c.height - y); if (y + h < c.height) { const back = Math.round(tall * .12), d = g.getImageData(0, y + h - back, c.width, back).data; let best = 1e12, cut = 0; for (let r = back - 1; r >= 0; r--) { let ink = 0; for (let x = 0; x < c.width; x += 3) ink += 255 - d[(r * c.width + x) * 4 + 1]; if (ink < best * .7) { best = ink; cut = r; } } h = h - back + cut + 1; } const p = Pic.canvas(c.width * 1.05, tall * 1.035), k = Pix.ctx(p); k.fillStyle = '#fff'; k.fillRect(0, 0, p.width, p.height); k.drawImage(c, 0, y, c.width, h, c.width * .025, tall * .0175, c.width, h); pages.push({ blob: await ScanKit.blobOf(p, v.look, .88), mode: 'doc' }); y += h; }
      return { files: [{ name: `${name} joined.pdf`, kind: 'pdf', blob: await ScanKit.pdf(pages, { size: 'a4', title: name }) }], note };
    }
  },

  /* ================= more pages for a PDF ================= */
  'scan-more': {
    title: 'Add pages to a PDF', sub: 'Scan more pages and put them into a PDF you have.', takes: 'pdf', one: true, sample: 0,
    own(job) { const f = job.files[0]; Sheet.close(); return Editor.open('scan', null, { name: `${ToolKit.base(f.name)} with new pages`, content: { mode: 'doc', into: { name: f.name, bytes: f.bytes, pages: f.pages, signed: PdfJobs.signed(f.bytes) } } }); }
  },

  /* ================= old prints ================= */
  'scan-old': {
    title: 'Old photos', sub: 'One photo of several prints, cut apart, made straight and freshened.', takes: 'image', each: true, sample: 1, go: 'Save the photos',
    views: job => job.files[0]?.cuts?.length || 1, named: job => { const n = job.files[0]?.cuts?.length; return n ? `Photo ${Math.min(job.at || 0, n - 1) + 1} of ${n}` : ''; },
    fields: [{ id: 'fresh', type: 'pick', label: 'Colours', options: [['auto', 'Freshen faded colours'], ['', 'As they are'], ['grey', 'Black and white']] }, { id: 'crisp', type: 'range', label: 'Crisper', min: 0, max: 60, step: 5, value: 15, say: n => n ? `${n}` : 'Off' }, { id: 'trim', type: 'range', label: 'Cut off the edge', min: 0, max: 8, step: .5, value: .5, say: n => n ? `${n}%` : 'Nothing' }, { type: 'note', label: 'Lay the prints on a plain sheet that is lighter or darker than they are, a little apart from each other.' }],
    async cuts(f) { if (f.cuts) return f.cuts; const got = await ScanKit.run('prints', ScanKit.dots(await Pix.img(f), 700)); return f.cuts = got.length ? got : [ScanKit.WHOLE]; },
    async one(f, q, v, side) {
      const src = await Pix.img(f), t = (+v.trim || 0) / 100, Q = [[t, t], [1 - t, t], [1 - t, 1 - t], [t, 1 - t]].map(([a, b]) => ScanWork.spot(q, a, b)), im = ScanKit.dots(src, side), len = (a, b) => Math.hypot((a[0] - b[0]) * im.w, (a[1] - b[1]) * im.h), W = Math.max(20, Math.round((len(Q[0], Q[1]) + len(Q[3], Q[2])) / 2)), H = Math.max(20, Math.round((len(Q[0], Q[3]) + len(Q[1], Q[2])) / 2));
      const c = ScanKit.canvas(await ScanKit.run('warp', im, Q, W, H)); if (v.fresh || +v.crisp) Pix.light(c, { ...(v.fresh === 'auto' ? { auto: true } : v.fresh ? { look: 'grey' } : {}), crisp: +v.crisp || 0 }); return c;
    },
    async show(job) { const f = job.files[0], all = await this.cuts(f); return this.one(f, all[Math.min(job.at || 0, all.length - 1)], job.v, 1400); },
    async run([f], v, { say }) { const all = await this.cuts(f), out = []; for (const [i, q] of all.entries()) { await say(`Photo ${i + 1} of ${all.length}`, i / all.length); const c = await this.one(f, q, v, 4600); out.push({ name: `${ToolKit.base(f.name)} ${all.length > 1 ? i + 1 : 'photo'}.jpg`, kind: 'image', blob: await canvasBlob(c, 'image/jpeg', .93) }); } Pix.free(f); return { files: out, note: all[0] === ScanKit.WHOLE ? 'No separate prints were found, so the whole picture was kept.' : `${Pix.s(all.length, 'print')} found.` }; }
  }
});

/* ================= a business card ================= */
const ScanCard = {
  /** Who is on the card, from its words. A guess to be looked over, never a fact. */
  read(o) {
    const L = OcrStruct.analyse(o).lines.map(l => ({ t: (l.text ?? l.words.map(w => w.text).join(' ')).replace(/\s+/g, ' ').trim(), h: l.height || 0 })).filter(l => l.t.length > 1), all = L.map(l => l.t).join('\n'), used = new Set(), use = re => { const i = L.findIndex((l, k) => !used.has(k) && re.test(l.t)); if (i < 0) return ''; used.add(i); return L[i].t; };
    const email = (/[\w.+-]+\s?@\s?[\w-]+(?:\.[\w-]+)+/.exec(all) || [''])[0].replace(/\s/g, '').toLowerCase(), web = (/\b(?:https?:\/\/|www\.)[^\s,;]+/i.exec(all) || all.split(/\s+/).map(w => /^(?!.*@)[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|in|org|net|co|io|biz|info|edu|gov)(\/\S*)?$/i.exec(w)).find(Boolean) || [''])[0].replace(/[.,]$/, '');
    const phones = [...all.matchAll(/(?:\+?\d[\d\s().-]{7,}\d)/g)].map(m => m[0].trim()).filter(p => { const n = p.replace(/\D/g, '').length; return n >= 8 && n <= 14; }).slice(0, 2); L.forEach((l, i) => { if (/@|www\.|https?:/i.test(l.t) || phones.some(p => l.t.includes(p)) || (web && l.t.includes(web))) used.add(i); });
    const role = use(/\b(manager|director|engineer|founder|owner|partner|officer|executive|consultant|designer|developer|doctor|advocate|lawyer|accountant|agent|sales|marketing|head|chief|president|proprietor|professor|teacher|architect|assistant|analyst|secretary|ceo|cto|cfo|coo|md|hr)\b/i), org = use(/\b(pvt|private|ltd|limited|llp|inc|corp|company|co\.|enterprises|industries|solutions|services|technologies|traders|associates|group|studio|hospital|clinic|school|college|bank|stores?|agency|consultancy|systems|labs|foundation)\b/i);
    const where = L.map((l, i) => [l.t, i]).filter(([t, i]) => !used.has(i) && (/\b\d{3}\s?\d{3}\b|\b(road|rd|street|st|nagar|colony|floor|plot|flat|building|bldg|lane|cross|main|sector|block|near|opp|dist|state|india)\b/i.test(t) || (/\d/.test(t) && /,/.test(t)))); where.forEach(([, i]) => used.add(i)); const names = L.map((l, i) => ({ ...l, i })).filter(l => !used.has(l.i) && !/\d/.test(l.t) && /^[A-Za-z.' ]{3,40}$/.test(l.t) && l.t.trim().split(' ').length <= 5).sort((a, b) => b.h - a.h), name = names[0]?.t || ''; if (names[0]) used.add(names[0].i);
    return { name, role, org: org || names[1]?.t || '', phone: phones[0] || '', phone2: phones[1] || '', email, web, address: where.map(([t]) => t).join(', ') };
  },
  FIELDS: [['name', 'Name'], ['role', 'Job'], ['org', 'Company'], ['phone', 'Phone'], ['phone2', 'Second phone'], ['email', 'Email'], ['web', 'Website'], ['address', 'Address']],
  vcf(v) { const s = t => String(t || '').trim().replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([;,])/g, '\\$1'), tel = t => t.replace(/[^\d+]/g, ''), n = v.name.trim(), i = n.lastIndexOf(' '), org = v.org?.trim(); return ['BEGIN:VCARD', 'VERSION:3.0', `FN:${s(n || org)}`, `N:${i > 0 ? `${s(n.slice(i + 1))};${s(n.slice(0, i))}` : `;${s(n)}`};;;`, org && `ORG:${s(org)}`, v.role?.trim() && `TITLE:${s(v.role)}`, v.phone?.trim() && `TEL;TYPE=CELL:${tel(v.phone)}`, v.phone2?.trim() && `TEL;TYPE=WORK:${tel(v.phone2)}`, v.email?.trim() && `EMAIL:${v.email.trim()}`, v.web?.trim() && `URL:${s(v.web)}`, v.address?.trim() && `ADR:;;${s(v.address)};;;;`, 'END:VCARD'].filter(Boolean).join('\r\n') + '\r\n'; }
};

/* ================= a passport's two lines ================= */
const ScanPass = {
  /** The check number of the standard for travel papers: weights 7, 3, 1. */
  sum: s => [...s].reduce((n, c, i) => n + (c === '<' ? 0 : /\d/.test(c) ? +c : c.charCodeAt(0) - 55) * [7, 3, 1][i % 3], 0) % 10,
  LET: { 0: 'O', 1: 'I', 2: 'Z', 5: 'S', 6: 'G', 8: 'B' }, NUM: { O: '0', Q: '0', D: '0', I: '1', L: '1', Z: '2', S: '5', G: '6', B: '8', T: '7' },
  num(s) { return s.replace(/[OQDILZSGBT]/g, c => this.NUM[c]); }, let(s) { return s.replace(/[012568]/g, c => this.LET[c]); },
  lines(text) { return String(text).toUpperCase().split(/\n/).map(l => l.replace(/[«‹]/g, '<').replace(/[^A-Z0-9<]/g, '')).filter(l => l.length >= 26 && (l.match(/</g) || []).length >= 2); },
  day(s, born) { const y = +s.slice(0, 2), now = new Date().getFullYear() % 100, c = born ? (y > now ? 1900 : 2000) : (y > now + 50 ? 1900 : 2000), m = +s.slice(2, 4), d = +s.slice(4, 6); return /^\d{6}$/.test(s) && m > 0 && m < 13 && d > 0 && d < 32 ? new Date(Date.UTC(c + y, m - 1, d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : ''; },
  names(s) { const [a = '', b = ''] = s.replace(/<+$/, '').split(/<<+/), n = t => this.let(t).replace(/<+/g, ' ').trim(); return { last: n(a), first: n(b) }; },
  /** A field with its check number; a letter read for a number is tried the other way round. */
  held(s, c) { c = this.num(c); for (const t of [s, this.num(s), ...[...s].map((x, i) => this.NUM[x] ? s.slice(0, i) + this.NUM[x] + s.slice(i + 1) : this.LET[x] ? s.slice(0, i) + this.LET[x] + s.slice(i + 1) : s)]) if (String(this.sum(t)) === c) return { t, ok: true, guess: t !== s }; return { t: s, ok: false }; },
  parse(text) {
    const L = this.lines(text), pad = (l, n) => l.slice(0, n).padEnd(n, '<');
    for (let i = L.length - 1; i > 0; i--) {
      const n = L[i].length > 40 || L[i - 1].length > 40 ? 44 : 36, a = pad(L[i - 1], n); if (!/^[PVIAC]/.test(a) || L[i].length < 32) continue;
      /* One mark too many, or one missed, moves every place after it. So the line is also tried with each sign left out and with one put in, and the check numbers say which is right. */
      const ways = [L[i], ...[...L[i].slice(0, 28)].map((_, k) => L[i].slice(0, k) + L[i].slice(k + 1)), ...[...L[i].slice(0, 28)].map((_, k) => `${L[i].slice(0, k)}<${L[i].slice(k)}`)]; let top = null;
      for (const [k, way] of ways.entries()) { const b = pad(way, n); if (!/\d/.test(b.slice(13, 20))) continue; const no = this.held(b.slice(0, 9), b[9]), born = this.held(this.num(b.slice(13, 19)), b[19]), till = this.held(this.num(b.slice(21, 27)), b[27]); born.ok &&= Boolean(this.day(born.t, true)); till.ok &&= Boolean(this.day(till.t)); if (k && (no.guess || (k > 28 && k < 38))) no.ok = false; /* a sign that is missing in the number itself cannot be made up */ const good = no.ok + born.ok + till.ok, sex = /[MFX<]/.test(b[20]); if (good < (k > 28 && k < 38 ? 2 : k ? 3 : 1) || (k && !sex)) continue; if (!top || good > top.good) top = { good, b, no, born, till }; if (good === 3) break; }
      if (!top) continue; const { b, no, born, till } = top; return this.made({ kind: a[0] === 'P' ? 'Passport' : a[0] === 'V' ? 'Visa' : 'Travel card', from: this.let(a.slice(2, 5)), ...this.names(a.slice(5)), no, nation: this.let(b.slice(10, 13)), born, sex: b[20], till, more: n === 44 ? this.held(b.slice(28, 42), b[42]) : null, line: L[i - 1], line2: L[i] }); }
    for (let i = 0; i + 2 < L.length; i++) { const [a, b, c] = [0, 1, 2].map(k => pad(L[i + k], 30)); if (!/^[IAC]/.test(a)) continue; const no = this.held(a.slice(5, 14), a[14]), born = this.held(this.num(b.slice(0, 6)), b[6]), till = this.held(this.num(b.slice(8, 14)), b[14]); if (!no.ok && !born.ok) continue; return this.made({ kind: 'Travel card', from: this.let(a.slice(2, 5)), ...this.names(c), no, nation: this.let(b.slice(15, 18)), born, sex: b[7], till, more: null }); }
    return null;
  },
  /** The signs on one line, cut apart where there is no ink. fill: it is the sign < and not a letter. */
  signs(c, b) {
    const x0 = Math.max(0, Math.round(b.x0) - 3), y0 = Math.max(0, Math.round(b.y0) - 3), w = Math.min(c.width, Math.round(b.x1) + 4) - x0, h = Math.min(c.height, Math.round(b.y1) + 4) - y0, d = c.getContext('2d').getImageData(x0, y0, w, h).data, ink = (x, y) => d[(y * w + x) * 4 + 1] < 128, out = []; let from = -1;
    for (let x = 0; x <= w; x++) { let n = 0; if (x < w) for (let y = 0; y < h; y++) if (ink(x, y)) n++; if (n && from < 0) from = x; else if (!n && from >= 0) { if (x - from > 1) out.push({ a: from, b: x }); from = -1; } }
    for (const g of out) { let t = h, e = 0; for (let y = 0; y < h; y++) for (let x = g.a; x < g.b; x++) if (ink(x, y)) { t = Math.min(t, y); e = Math.max(e, y); } const H = e - t + 1, mean = (p, q) => { let s = 0, n = 0; for (let y = Math.round(t + H * p); y < t + H * q; y++) for (let x = g.a; x < g.b; x++) if (ink(x, y)) { s += (x + .5 - g.a) / (g.b - g.a); n++; } return n ? s / n : .5; }; g.fill = g.b - g.a > 3 && H > 5 && mean(0, .18) > .6 && mean(.82, 1) > .6 && mean(.4, .6) < .42; const span = (p, q) => { let l = 1e9, r = -1; for (let y = Math.round(t + H * p); y < t + H * q; y++) for (let x = g.a; x < g.b; x++) if (ink(x, y)) { l = Math.min(l, x); r = Math.max(r, x); } return r - l + 1; }; g.foot = span(.86, 1) / Math.max(1, span(0, .14)); /* how wide the foot is beside the top */ g.x0 = x0 + g.a; g.x1 = x0 + g.b; }
    /* The signs stand at even steps. A speck or the edge of the page before the first or after the last does not. */
    const mid = i => (out[i].a + out[i].b) / 2, step = out.slice(1).map((_, i) => mid(i + 1) - mid(i)).sort((a, b) => a - b)[(out.length - 1) >> 1] || 0, off = (i, j) => { const d = Math.abs(mid(i) - mid(j)); return d < step * .72 || d > step * 1.5; }; while (out.length > 30 && off(0, 1)) out.shift(); while (out.length > 30 && off(out.length - 1, out.length - 2)) out.pop();
    return { list: out, y0, h };
  },
  /** One stretch of a line, read with only the letters it can have. */
  async bit(w, c, a, b, y0, h, allow, one = false, k = 1) { const pad = Math.round(h * .5 * k), W = b - a, t = Pic.canvas(Math.round(W * k) + pad * 2, Math.round(h * k) + pad), g = t.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, t.width, t.height); g.imageSmoothingQuality = 'high'; g.drawImage(c, a - 1, y0, W + 2, h, pad - 1, pad / 2, (W + 2) * k, h * k); await w.setParameters({ tessedit_char_whitelist: allow, tessedit_pageseg_mode: one ? '10' : '7' }); return (await w.recognize(t)).data.text.toUpperCase().replace(/[^A-Z0-9]/g, ''); },
  lineAt(data, line, k = 1) { const b = (data.blocks || []).flatMap(b => b.paragraphs || []).flatMap(p => p.lines || []).find(l => this.lines(l.text)[0] === line)?.bbox; return b && { x0: b.x0 / k, y0: b.y0 / k, x1: b.x1 / k, y1: b.y1 / k }; },
  /** The second line of a passport, field by field: every sign has its own place among the 44. */
  async numbers(c, data, line, w, k = 1) {
    const at = this.lineAt(data, line, k); if (!at) return null; const { list, y0, h } = this.signs(c, at); if (list.length !== 44) return null; const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', D = '0123456789', out = [];
    for (const [i, j, allow] of [[0, 9, A + D], [9, 10, D], [10, 13, A], [13, 20, D], [20, 21, 'MFX'], [21, 28, D], [28, 42, A + D], [42, 44, D]]) { let part = ''; for (let k = i; k < j;) { if (list[k].fill) { part += '<'; k++; continue; } let e = k; while (e < j && !list[e].fill) e++; const s = await this.bit(w, c, list[k].x0, list[e - 1].x1, y0, h, allow, e - k === 1) || (e - k === 1 && line.length === 44 && allow.includes(line[k]) ? line[k] : ''); if (s.length !== e - k) return null; part += s; k = e; } out.push(part); } return out.join('');
  },
  /** The names, read one at a time between the filling signs. Null when the line cannot be cut apart cleanly. */
  async cleanNames(c, data, line, w, by = 1) {
    const at = this.lineAt(data, line, by); if (!at) return null; const { list, y0, h } = this.signs(c, at), fills = list.filter(g => g.fill).length; if (list.length < 30 || list.length > 46 || fills < 2) return null;
    const words = []; let gap = 9; for (const g of list) { if (g.fill) { gap++; continue; } if (gap) words.push({ x0: g.x0, x1: g.x1, n: 1, gap, all: [g] }); else { const p = words[words.length - 1]; p.x1 = g.x1; p.n++; p.all.push(g); } gap = 0; } if (words[0]?.n === 1) words.shift(); if (!words.length || words.length > 9 || words[0].n < 4) return null;
    const read = async p => { const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', two = [await this.bit(w, c, p.x0, p.x1, y0, h, A, p.n === 1), await this.bit(w, c, p.x0, p.x1, y0, h, A, p.n === 1, Math.min(1.6, 34 / h))].filter(s => s.length === p.n).map(s => [...s].map((x, i) => (x === 'T' && p.all[i].foot > .84 ? 'I' : x === 'I' && p.all[i].foot < .6 ? 'T' : x)).join('')); /* I has a bar at its foot as wide as the one at its top, and T has not */ if (two[0] !== two[1]) unsure.push(words.indexOf(p)); return two[0] || null; }, unsure = [], got = []; for (const p of words) { const s = await read(p); if (!s) return null; got.push({ s, gap: p.gap }); } let k = got.findIndex((x, i) => i && x.gap > 1); if (k < 0) k = got.length; const last = got.slice(0, k).map(x => x.s), first = got.slice(k).map(x => x.s); last[0] = last[0].slice(3); return first.length ? { last: last.join(' ').trim(), first: first.join(' '), odd: { last: unsure.some(i => i < k), first: unsure.some(i => i >= k) } } : null;
  },
  made(r) { const land = c => { const k = c.replace(/</g, ''); return { IND: 'India', USA: 'United States', GBR: 'United Kingdom', CAN: 'Canada', AUS: 'Australia', NPL: 'Nepal', LKA: 'Sri Lanka', BGD: 'Bangladesh', PAK: 'Pakistan', ARE: 'United Arab Emirates', SGP: 'Singapore', D: 'Germany', FRA: 'France', JPN: 'Japan', CHN: 'China', ZAF: 'South Africa' }[k] || k; }; const own = (r.more?.t || '').replace(/<.*$/, ''); const bd = this.day(r.born.t, true), vd = this.day(r.till.t); r.born.ok &&= Boolean(bd); r.till.ok &&= Boolean(vd); return { line: r.line, line2: r.line2, rows: [['Kind', r.kind, true], ['First names', r.first, null], ['Last name', r.last, null], ['Number', r.no.t.replace(/</g, ''), r.no.guess && r.no.ok ? 'guess' : r.no.ok], ['Country it is from', land(r.from), null], ['Nationality', land(r.nation), null], ['Date of birth', this.day(r.born.t, true) || r.born.t, r.born.ok], ['Sex', { M: 'Male', F: 'Female' }[r.sex] || 'Not stated', null], ['Valid until', this.day(r.till.t) || r.till.t, r.till.ok], ['Personal number', own, r.more?.ok ? (r.more.guess ? 'guess' : true) : false]].filter(x => x[1] || /name/.test(x[0])), ok: r.no.ok && !r.no.guess && r.born.ok && r.till.ok }; },
  /** The lines are read by themselves, large, and with only the letters they can have. */
  async read(f, say) {
    const src = await Pix.img(f), q = f.quad ?? await ScanKit.paper(src), im = ScanKit.dots(src, 3000), [o] = await ScanKit.run('page', im, { q, r: await ScanKit.shape(q, f.w, f.h), side: 2200, look: 'grey', plain: true, only: 0 }), c = ScanKit.canvas(o.im), w = await OCR.getWorker(); let top = null;
    const own = r => r.rows.find(x => x[0] === 'Personal number'), worth = r => r.ok * 4 + Boolean(r.sure) * 2 + (!own(r) || own(r)[2] === true);
    try { /* The foot of the page is where the lines are, so it is read first whichever way up the photo is. The whole of it is read once at the end. */ const tries = [[0, .65], [180, .65], [90, .65], [270, .65], [0, 1], [0, .75, true]]; while (tries.length) { const [turn, size, whole] = tries.shift(); let got = null; await say?.('Reading the lines'); await w.setParameters({ tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<', tessedit_pageseg_mode: '3' }); const t = turn ? ScanKit.canvas(ScanWork.turn({ d: c.getContext('2d').getImageData(0, 0, c.width, c.height).data, w: c.width, h: c.height }, turn)) : c, H = Math.round(t.height * (whole ? 1 : .42)), x = Pic.canvas(Math.round(t.width * size), Math.round(H * size)), g = x.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(t, 0, t.height - H, t.width, H, 0, 0, x.width, x.height); const { data } = await w.recognize(x, {}, { text: true, blocks: true }); got = this.parse(data.text); if (!got) continue; const full = Pic.canvas(t.width, H); full.getContext('2d').drawImage(t, 0, t.height - H, t.width, H, 0, 0, t.width, H); if (got.line) { const no = r => r?.rows.find(x => x[0] === 'Number'), first = no(got)?.[1]; const second = await this.numbers(full, data, got.line2, w, size).catch(() => null), better = second && this.parse(`${got.line}\n${second}`), twice = no(better)?.[1] === first; if (better && (better.ok || !got.ok)) { const was = own(got), now = own(better); if (was?.[2] === true && now && now[2] !== true) { now[1] = was[1]; now[2] = true; } got = better; } /* 1 and L add the same to the check number, so it cannot tell them apart. A number with one of them has to be read the same way twice. */ if (!twice && no(got)?.[2] === true && /[1L]/.test(no(got)[1])) { no(got)[2] = 'guess'; got.ok = false; } const n = await this.cleanNames(full, data, got.line, w, size).catch(() => null); got.sure = Boolean(n); if (n) for (const row of got.rows) { const key = { 'First names': 'first', 'Last name': 'last' }[row[0]]; if (key) { row[1] = n[key]; if (n.odd[key]) row[2] = 'guess'; } } got.rows = got.rows.filter(r => r[1]); }
      /* Read well, it is done. If a check number does not agree, the same lines are read at other sizes and the best reading is kept. */
      if (!top) tries.splice(0, tries.length, ...[1, .8, .55].filter(k => k !== size).map(k => [turn, k, whole])); if (!top || worth(got) > worth(top)) top = got; if (worth(top) === 7) break; } return top; } finally { await OCR.terminate(); /* its settings were changed: the next reading starts afresh */ } return null;
  }
};

ToolKit.add({
  'scan-card': {
    title: 'Business card', sub: 'A photo of a card becomes a contact for your phone.', takes: 'image', one: true, sample: 0, go: 'Make the contact', slow: 'Reading the card. The first time takes longer.',
    async prepare(job) { if (job.card) return; job.files[0].quad ??= await ScanKit.paper(await Pix.img(job.files[0]), true); const p = await ScanTool.page(job.files[0], { look: 'even' }, { side: 1700 }), blob = await ScanKit.blobOf(p.c, '', .92), o = await ScanTool.words(blob); if (job !== ToolKit.job) return false; job.card = true; job.got = ScanCard.read(o); job.pic = p.c; Object.assign(job.v, job.got); job.few = !o.words.length; },
    fields: job => [{ type: 'note', label: job.few ? 'No words could be read on it. Type them here, or take a sharper photo.' : 'Look these over against the card before you save them. It reads printed English.' }, ...ScanCard.FIELDS.map(([id, label]) => ({ id, type: 'text', label }))],
    shown(job) { if (!job.pic || $('#tk .cam-seen')) return; const c = Pix.size(job.pic, 640, 640 * job.pic.height / job.pic.width); c.className = 'cam-seen'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'The card'); $('#tk-fields').before(c); },
    async run([f], v) { if (!v.name.trim() && !v.org.trim()) throw new Error('Type a name or a company first.'); void f; const n = (v.name.trim() || v.org.trim()).replace(/[\\/:*?"<>|]/g, ' '); return { files: [{ name: `${n}.vcf`, kind: null, blob: new Blob([ScanCard.vcf(v)], { type: 'text/vcard' }) }], note: 'Open the file on your phone and choose Contacts to add it.' }; }
  },
  'scan-pass': {
    title: 'Passport details', sub: 'Reads the lines at the foot of a passport, so nothing has to be typed.', takes: 'image', one: true, sample: 0, go: 'Save as a document', slow: 'Reading the lines. The first time takes longer.',
    async prepare(job) { if (job.pass) return; job.pass = await ScanPass.read(job.files[0]) || 'none'; return job === ToolKit.job; },
    fields: job => job.pass === 'none' ? [{ type: 'note', label: 'The lines at the foot of the page could not be read. Photograph the whole page from above, sharp and without glare on the last two lines.' }] : [{ type: 'html', html: () => `<div class="cam-facts">${job.pass.rows.map(([k, t, ok], i) => `<div class="rec"><span class="rec-body"><span class="d">${esc(k)}</span><span class="t">${esc(t)}</span>${ok === false ? '<span class="d cam-odd">The check number does not agree. Look at the page.</span>' : ok === 'guess' ? '<span class="d cam-odd">One sign was hard to read. Compare it with the page.</span>' : ''}</span><button type="button" class="icon-btn" data-tk="own" data-o="copy" data-i="${i}" aria-label="Copy: ${esc(k)}">${icon('i-copy')}</button></div>`).join('')}</div>` }, { type: 'note', label: `${job.pass.ok ? 'The check numbers agree for the number and the dates. Names have no check number, so compare them letter by letter.' : 'Something was not read cleanly. Compare every line with the page.'} This only copies what is printed. It does not say whether a passport is genuine. Nothing leaves this device.` }],
    stuck: job => job.pass === 'none',
    async act(job, o, b) { if (o === 'other') return ToolKit.start('scan-pass'); if (o === 'copy') { await navigator.clipboard.writeText(job.pass.rows[+b.dataset.i][1]); toast('Copied'); } },
    async run([f], v, ctx) { void f; void v; void ctx; const p = ToolKit.job.pass; if (p === 'none') throw new Error('There is nothing to save, since the lines could not be read.'); const html = `<h1>${esc(p.rows[0][1])} details</h1><table><tbody>${p.rows.slice(1).map(([k, t, ok]) => `<tr><td><strong>${esc(k)}</strong></td><td>${esc(t)}${ok === false || ok === 'guess' ? ' (check this)' : ''}</td></tr>`).join('')}</tbody></table><p>Copied from the lines at the foot of the page. Check it against the original.</p>`; return { files: [{ name: `${p.rows[0][1]} details`, kind: 'doc', content: html, blob: new Blob([html], { type: 'text/html' }) }] }; }
  },
  'scan-bills': {
    title: 'Receipts to a spreadsheet', sub: 'Every receipt becomes a row: date, shop, number, tax and total.', takes: 'image', many: true, sample: 0, go: 'Make the spreadsheet',
    fields: job => [ScanTool.FIND, { id: 'sum', type: 'switch', label: 'Add the total at the end', value: true }, ...(job.files.length > State.limit('ocrPages') ? [{ type: 'note', label: `The free plan reads ${State.limit('ocrPages')} receipts at a time. Pro reads them all.` }] : []), { type: 'note', label: 'It reads printed English. What it could not find is left empty for you to fill in.' }],
    async run(files, v, { say }) {
      const cap = State.limit('ocrPages'), use = files.slice(0, cap), rows = [['Date', 'Shop', 'Bill number', 'GSTIN', 'Tax', 'Total', 'Check', 'Photo']]; let odd = 0;
      for (const [i, f] of use.entries()) { const at = use.length > 1 ? `Receipt ${i + 1} of ${use.length}` : 'Reading the receipt'; await say(at, i / use.length); const read = async (look, from) => { const p = await ScanTool.page(f, { ...v, look }, { side: 2200 }), o = await ScanTool.words(await ScanKit.blobOf(p.c, '', .92), (t, n) => say(at, (i + from + (n || 0) / 2) / use.length)), a = OcrStruct.analyse(o), got = Object.fromEntries(a.fields.map(x => [x.key, x.value])); return { o, got, fits: OcrStruct.sums(a.lines, got.total) }; };
        // An amount is only taken as read when the paper adds up to it, or when a second look at the photo gives the same.
        let one = await read('grey', 0), sure = one.fits === true; if (!sure) { const two = await read('photo', .5); if (two.fits === true || (one.got.total === undefined && two.got.total !== undefined)) { sure = two.fits === true; one = { ...two, got: { ...one.got, ...two.got } }; } else { sure = one.fits !== false && one.got.total !== undefined && one.got.total === two.got.total; one.got = { ...two.got, ...one.got }; } }
        Pix.free(f, files.length); const { got, o } = one, miss = [!got.date && 'date', !sure && 'total', o.confidence < 65 && 'hard to read'].filter(Boolean); if (miss.length) odd++; rows.push([got.date || '', got.from || '', got.number || '', got.gstin || '', got.tax ?? '', got.total ?? '', miss.length ? `Look: ${miss.join(', ')}` : '', f.name]); }
      if (v.sum) rows.push(['Total', '', '', '', `=SUM(E2:E${rows.length})`, `=SUM(F2:F${rows.length})`, '', '']); const content = rows.map(r => r.map(c => { let t = String(c); if (/^[=+\-@]/.test(t) && !/^=SUM\([EF]2:[EF]\d+\)$/.test(t)) t = `'${t}`; return /[",\r\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join(',')).join('\r\n');
      return { files: [{ name: use.length > 1 ? 'Receipts' : `${ToolKit.base(use[0].name)} receipt`, kind: 'sheet', content, blob: new Blob([content], { type: 'text/csv' }) }], note: `${Pix.s(use.length, 'receipt')} read.${odd ? ` ${odd === 1 ? 'One needs' : `${odd} need`} a look: see the Check column.` : ''} Compare the amounts with the paper before you use them.${files.length > cap ? ` ${files.length - cap} were not read. The free plan reads ${cap} at a time.` : ''}` };
    }
  }
});
