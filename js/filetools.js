/* Fylunor — quick tools for pictures, documents, spreadsheets and ZIP files.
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
  /** Change words wherever they are, even when part of them is bold. Returns how many. */
  swap(root, find, to) {
    let n = 0;
    for (const b of root.querySelectorAll('h1,h2,h3,p,li,td,th,blockquote,pre')) {
      const w = root.ownerDocument.createTreeWalker(b, NodeFilter.SHOW_TEXT), bits = []; let all = '';
      for (let t = w.nextNode(); t; t = w.nextNode()) if (t.parentElement.closest('h1,h2,h3,p,li,td,th,blockquote,pre') === b && !t.parentElement.closest('.td,.xr,.eq,.shp')) { bits.push([t, all.length]); all += t.data; }
      for (const m of [...all.matchAll(find)].reverse()) {
        if (!m[0]) continue; const a = m.index, z = a + m[0].length; n++; let first = true;
        for (const [t, at] of bits) { const s = Math.max(a, at), e = Math.min(z, at + t.data.length); if (s >= e) continue; t.data = t.data.slice(0, s - at) + (first ? to : '') + t.data.slice(e - at); first = false; }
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
ToolKit.add({
  'pic-join': {
    title: 'Join pictures', sub: 'Side by side, one under another, or in a grid.', takes: 'image', many: true, min: 2, sample: 1, go: 'Join them',
    fields: [{ id: 'way', type: 'pick', label: 'Arrange', options: [['col', 'One under another'], ['row', 'Side by side'], ['grid', 'Grid']] }, { id: 'per', type: 'pick', label: 'In each row', options: [[2, '2'], [3, '3'], [4, '4']], when: v => v.way === 'grid' }, { id: 'crop', type: 'switch', label: 'Fill every square', hint: 'Cuts a little from the edges', when: v => v.way === 'grid' }, { id: 'gap', type: 'range', label: 'Space between', min: 0, max: 100, value: 0, say: n => n ? String(n) : 'None' }, { id: 'edge', type: 'switch', label: 'The same space around the outside' }, { id: 'back', type: 'colour', label: 'Behind them', options: FileTools.BACK }, { type: 'order', label: 'Order' }, { id: 'type', type: 'pick', label: 'Save as', options: FileTools.TYPES }],
    async run(files, v, { sample }) {
      const ims = files.map(f => f.img), n = ims.length, per = v.way === 'row' ? n : v.way === 'col' ? 1 : +v.per, box = []; let W, H; const top = f => [...f].sort((a, b) => a - b)[f.length >> 1];
      if (v.way === 'grid') { const w = top(ims.map(i => i.width)), h = Math.round(w * top(ims.map(i => i.height / i.width))), g = v.gap * w / 1000 * 2, e = v.edge ? g : 0; ims.forEach((_, i) => box.push([e + (i % per) * (w + g), e + Math.floor(i / per) * (h + g), w, h])); W = per * w + (per - 1) * g + 2 * e; H = Math.ceil(n / per) * h + (Math.ceil(n / per) - 1) * g + 2 * e; }
      else { const row = v.way === 'row', side = top(ims.map(i => row ? i.height : i.width)), g = v.gap * side / 1000 * 2, e = v.edge ? g : 0; let at = e; for (const i of ims) { const long = side * (row ? i.width / i.height : i.height / i.width); box.push(row ? [at, e, long, side] : [e, at, side, long]); at += long + g; } W = row ? at - g + e : side + 2 * e; H = row ? side + 2 * e : at - g + e; }
      const k = sample ? Math.min(1, 900 / Math.max(W, H)) : FileTools.room(W, H), c = Pic.canvas(W * k, H * k), g = c.getContext('2d'); g.fillStyle = v.back; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high';
      box.forEach(([x, y, w, h], i) => { const im = ims[i], z = Math[v.crop ? 'max' : 'min'](w / im.width, h / im.height); g.save(); g.beginPath(); g.rect(x * k, y * k, Math.ceil(w * k), Math.ceil(h * k)); g.clip(); g.drawImage(im, (x + (w - im.width * z) / 2) * k, (y + (h - im.height * z) / 2) * k, im.width * z * k, im.height * z * k); g.restore(); });
      return { files: [await FileTools.picture(c, v.type, `${ToolKit.base(files[0].name)} joined`)], note: k < 1 && !sample ? 'Made a little smaller, because a picture that large would not open on most phones.' : '' };
    }
  },
  'pic-id': {
    title: 'ID card on one page', sub: 'Both sides at their real size, ready to print.', takes: 'image', two: ['First, the front of the card.', 'Now the back of it.'], min: 2, sample: 1, go: 'Make the page',
    fields: [{ id: 'size', type: 'pick', label: 'Size', options: [['card', 'Card, 8.6 × 5.4 cm'], ['pass', 'Passport page, 12.5 × 8.8 cm'], ['wide', 'Large']] }, { id: 'way', type: 'pick', label: 'Arrange', options: [['', 'One under another'], ['1', 'Side by side']], when: v => v.size === 'card' }, { id: 'line', type: 'switch', label: 'A thin line around each', value: true }, { id: 'grey', type: 'switch', label: 'Grey, like a photocopy' }, { id: 'say', type: 'text', label: 'Write across it', placeholder: 'Given to ABC Bank for KYC only', hint: 'So this copy cannot easily be used for something else.' }],
    async run(files, v) {
      const doc = await PdfOps.lib.PDFDocument.create(), p = doc.addPage(PdfDraw.A4), [W, H] = PdfDraw.A4, cm = PdfDraw.cm, [w, h] = { card: [cm(8.56), cm(5.398)], pass: [cm(12.5), cm(8.8)], wide: [cm(16), cm(10.1)] }[v.size], side = v.size === 'card' && v.way, gap = cm(1);
      for (const [i, f] of files.slice(0, 2).entries()) {
        const turn = f.h > f.w * 1.1, iw = turn ? f.h : f.w, ih = turn ? f.w : f.h, z = Math.min(1, 2000 / iw), c = Pic.canvas(iw * z, ih * z), g = c.getContext('2d'); if (v.grey) g.filter = 'grayscale(1)'; if (turn) { g.translate(0, c.height); g.rotate(-Math.PI / 2); } g.drawImage(f.img, 0, 0, f.w * z, f.h * z);
        const im = await doc.embedJpg(await (await canvasBlob(c, 'image/jpeg', .92)).arrayBuffer()), k = Math.min(w / iw, h / ih), x = side ? W / 2 + (i ? gap / 2 : -gap / 2 - w) : (W - w) / 2, y = cm(2.5) + (side ? 0 : i * (h + gap)), bw = iw * k, bh = ih * k, X = x + (w - bw) / 2, Y = y + (h - bh) / 2;
        p.drawImage(im, { x: X, y: H - Y - bh, width: bw, height: bh }); if (v.line) PdfDraw.line(p, X, Y, bw, bh, .55);
        if (v.say.trim()) { const t = v.say.trim(), a = Math.atan2(h, w) * .75, size = Math.min(16, w * .92 / Math.max(6, t.length * .52)); await PdfDraw.words(doc, p, t, { x: x + w / 2, y: y + h / 2, size, colour: '#1D4ED8', opacity: .62, angle: -a * 180 / Math.PI, bold: true }); }
      }
      return [PdfDraw.pdf(await doc.save(), `${ToolKit.base(files[0].name)} both sides.pdf`)];
    }
  },
  'pic-tiles': {
    title: 'Cut into pieces', sub: 'One picture as several, for a wall or a long post.', takes: 'image', sample: 1, go: 'Cut it',
    fields: [{ id: 'c', type: 'range', label: 'Across', min: 1, max: 8, value: 3, say: n => String(n) }, { id: 'r', type: 'range', label: 'Down', min: 1, max: 8, value: 1, say: n => String(n) }, { id: 'sq', type: 'switch', label: 'Make every piece square', hint: 'Cuts a little from the edges first' }, { id: 'type', type: 'pick', label: 'Save as', options: FileTools.TYPES }],
    part(f, v) { const C = +v.c, R = +v.r; if (!v.sq) return [0, 0, f.w / C, f.h / R]; const s = Math.min(f.w / C, f.h / R); return [(f.w - s * C) / 2, (f.h - s * R) / 2, s, s]; },
    async show({ files: [f], v }) { const k = FileTools.scale(f, true), c = Pic.canvas(f.w * k, f.h * k), g = c.getContext('2d'), [x, y, w, h] = this.part(f, v).map(n => n * k); g.globalAlpha = .3; g.drawImage(f.img, 0, 0, c.width, c.height); g.globalAlpha = 1; g.save(); g.beginPath(); g.rect(x, y, w * v.c, h * v.r); g.clip(); g.drawImage(f.img, 0, 0, c.width, c.height); g.restore(); g.fillStyle = '#fff'; for (let i = 1; i < v.c; i++) g.fillRect(x + i * w - 1.5, y, 3, h * v.r); for (let i = 1; i < v.r; i++) g.fillRect(x, y + i * h - 1.5, w * v.c, 3); return c; },
    async run([f], v, { say }) { const [x, y, w, h] = this.part(f, v), out = [], all = v.c * v.r; if (all < 2) return { files: [], note: 'One piece is the whole picture. Choose more across or down.' }; for (let r = 0; r < v.r; r++) for (let i = 0; i < v.c; i++) { await say(`Piece ${out.length + 1} of ${all}`, out.length / all); const c = Pic.canvas(w, h); c.getContext('2d').drawImage(f.img, x + i * w, y + r * h, w, h, 0, 0, c.width, c.height); out.push(await FileTools.picture(c, v.type, `${ToolKit.base(f.name)} ${String(out.length + 1).padStart(2, '0')}`, .94)); } return { files: out, note: 'Numbered from the top left, row by row.' }; }
  },
  'pic-words': {
    title: 'Words on pictures', sub: 'Your name, a date or a note, on many pictures at once.', takes: 'image', many: true, sample: 1, go: 'Write it on them',
    fields: [{ id: 'text', type: 'text', label: 'Words', value: '', placeholder: '© Your name', hint: '{date} is today and {n} counts the pictures.' }, { id: 'at', type: 'place', label: 'Where', options: [['tl', 'Top left'], ['tc', 'Top middle'], ['tr', 'Top right'], ['ml', 'Middle left'], ['mc', 'Middle'], ['mr', 'Middle right'], ['bl', 'Bottom left'], ['bc', 'Bottom middle'], ['br', 'Bottom right']], value: 'br' }, { id: 'all', type: 'switch', label: 'All over the picture', hint: 'Hard to cut off or paint out' }, { id: 'size', type: 'range', label: 'Size', min: 2, max: 20, value: 5, say: n => `${n}%` }, { id: 'op', type: 'range', label: 'How strong', min: 10, max: 100, value: 85, say: n => `${n}%` }, { id: 'ink', type: 'colour', label: 'Colour', options: [['#FFFFFF', 'White'], ['#111827', 'Black'], ['#FACC15', 'Yellow'], ['#DC2626', 'Red'], ['#14B892', 'Green']] }, { id: 'band', type: 'switch', label: 'A dark strip behind the words', when: v => !v.all }],
    async run(files, v, { say, sample }) {
      if (!v.text.trim()) { if (sample) return { files: [], note: 'Type the words to see them here.' }; throw new Error('Type the words first.'); } const out = [];
      for (const [n, f] of (sample ? files.slice(0, 1) : files).entries()) {
        await say(f.name, n / files.length); const k = sample ? FileTools.scale(f, true) : FileTools.room(f.w, f.h), c = Pic.canvas(f.w * k, f.h * k), g = c.getContext('2d'), W = c.width, H = c.height, t = v.text.trim().replace(/\{date\}/gi, PdfDraw.day()).replace(/\{n\}/gi, n + 1); g.drawImage(f.img, 0, 0, W, H);
        let s = Math.min(W, H) * v.size / 100 * 1.4; const face = z => `700 ${z}px "Manrope","Noto Sans Devanagari","Noto Sans Telugu","Nirmala UI",sans-serif`; g.font = face(s); let w = g.measureText(t).width; if (!v.all && w > W * .94) { s *= W * .94 / w; g.font = face(s); w = g.measureText(t).width; } g.textBaseline = 'middle'; g.fillStyle = v.ink; g.globalAlpha = v.op / 100;
        const dark = parseInt(v.ink.slice(1, 3), 16) + parseInt(v.ink.slice(3, 5), 16) + parseInt(v.ink.slice(5), 16) < 300; g.shadowColor = dark ? 'rgba(255,255,255,.55)' : 'rgba(0,0,0,.55)'; g.shadowBlur = s * .14;
        if (v.all) { g.translate(W / 2, H / 2); g.rotate(-Math.PI / 6); const far = Math.hypot(W, H) / 2; for (let y = -far, r = 0; y < far; y += s * 3.2, r++) for (let x = -far - (r % 2 ? w * .6 : 0); x < far; x += w + s * 2.4) g.fillText(t, x, y); }
        else { const e = Math.min(W, H) * .035, x = v.at[1] === 'l' ? e : v.at[1] === 'c' ? (W - w) / 2 : W - e - w, y = v.at[0] === 't' ? e + s * .6 : v.at[0] === 'm' ? H / 2 : H - e - s * .6; if (v.band) { g.save(); g.shadowBlur = 0; g.globalAlpha = .55; g.fillStyle = dark ? '#fff' : '#000'; g.fillRect(0, y - s * .95, W, s * 1.9); g.restore(); g.shadowBlur = 0; } g.fillText(t, x, y); }
        const png = /png$/.test(f.blob.type); out.push(await FileTools.picture(c, png ? 'png' : 'jpeg', `${ToolKit.base(f.name)} marked`, .92));
      } return out;
    }
  },
  'pic-many': {
    title: 'Change many pictures', sub: 'Size, kind, weight and colour, all at once.', takes: 'image', many: true, sample: 1, go: 'Change them',
    fields: [{ id: 'by', type: 'pick', label: 'Size', options: [['', 'As it is'], ['side', 'Longest side'], ['pc', 'Per cent']] }, { id: 'side', type: 'number', label: 'Longest side, in dots', min: 16, max: 12000, value: 1600, when: v => v.by === 'side' }, { id: 'pc', type: 'range', label: 'Of the size it is now', min: 5, max: 200, value: 50, say: n => `${n}%`, when: v => v.by === 'pc' }, { id: 'type', type: 'pick', label: 'Kind', options: FileTools.TYPES }, { id: 'kb', type: 'number', label: 'Largest file, in KB', hint: 'Leave at 0 for no limit', min: 0, max: 50000, value: 0, when: v => v.type !== 'png' }, { id: 'turn', type: 'pick', label: 'Turn', options: [[0, 'No'], [90, 'Right'], [270, 'Left'], [180, 'Upside down']] }, { id: 'ink', type: 'pick', label: 'Colour', options: [['', 'As it is'], ['grey', 'Grey'], ['warm', 'Warm'], ['strong', 'Stronger']] }],
    async run(files, v, { say, sample }) {
      const out = []; let was = 0, big = 0; const type = `image/${v.type}`;
      for (const [n, f] of (sample ? files.slice(0, 1) : files).entries()) {
        await say(f.name, n / files.length); let k = v.by === 'side' ? Math.max(16, v.side) / Math.max(f.w, f.h) : v.by === 'pc' ? v.pc / 100 : 1; if (sample) k = Math.min(k, FileTools.scale(f, true)); k *= FileTools.room(f.w * k, f.h * k);
        const w = Math.max(1, Math.round(f.w * k)), h = Math.max(1, Math.round(f.h * k)), side = v.turn % 180, c = Pic.canvas(side ? h : w, side ? w : h), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; if (v.type === 'jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.filter = { grey: 'grayscale(1)', warm: 'sepia(.35) saturate(1.1)', strong: 'contrast(1.18) saturate(1.15)' }[v.ink] || 'none'; g.translate(c.width / 2, c.height / 2); g.rotate(v.turn * Math.PI / 180); g.drawImage(f.img, -w / 2, -h / 2, w, h);
        let blob = null, d = c; if (v.kb > 0 && v.type !== 'png' && !sample) for (let i = 0; i < 6; i++) { const r = await Pic.fit(d, { max: +v.kb, type }); blob = r.blob; if (r.ok) break; const s = Pic.canvas(d.width * .75, d.height * .75), q = s.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(d, 0, 0, s.width, s.height); d = s; if (i === 5) big++; }
        blob ||= await Pic.encode(c, type, .9); was += f.blob.size; out.push({ name: `${ToolKit.base(f.name)}.${v.type === 'jpeg' ? 'jpg' : v.type}`, kind: 'image', blob });
      }
      const now = out.reduce((n, f) => n + f.blob.size, 0); return { files: out, note: big ? `${big} could not be made that small.` : `They were ${humanSize(was)} together and are ${humanSize(now)} now.` };
    }
  },
  'pic-pad': {
    title: 'Fit to a shape', sub: 'Square, tall or wide, with nothing cut off.', takes: 'image', many: true, sample: 1, go: 'Fit them',
    fields: [{ id: 'shape', type: 'pick', label: 'Shape', options: [['1:1', 'Square'], ['4:5', '4 by 5'], ['9:16', 'Phone screen'], ['16:9', 'Wide'], ['210:297', 'A4 page'], ['3:2', '3 by 2']] }, { id: 'fill', type: 'pick', label: 'Around it', options: [['blur', 'The picture, blurred'], ['ink', 'A colour']] }, { id: 'ink', type: 'colour', label: 'Colour', options: FileTools.BACK, when: v => v.fill === 'ink' }, { id: 'edge', type: 'range', label: 'Edge around the picture', min: 0, max: 20, value: 0, say: n => n ? `${n}%` : 'None' }],
    async run(files, v, { say, sample }) {
      const out = [], [a, b] = v.shape.split(':').map(Number);
      for (const [n, f] of (sample ? files.slice(0, 1) : files).entries()) { await say(f.name, n / files.length); let W = Math.max(f.w, f.h * a / b), H = W * b / a; const k = sample ? Math.min(1, 700 / Math.max(W, H)) : FileTools.room(W, H); W *= k; H *= k; const c = Pic.canvas(W, H), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; if (v.fill === 'ink') { g.fillStyle = v.ink; g.fillRect(0, 0, W, H); } else { const z = Math.max(W / f.w, H / f.h) * 1.15; g.filter = `blur(${Math.max(W, H) / 40}px) brightness(.85)`; g.drawImage(f.img, (W - f.w * z) / 2, (H - f.h * z) / 2, f.w * z, f.h * z); g.filter = 'none'; } const z = Math.min(W / f.w, H / f.h) * (1 - v.edge / 100); g.drawImage(f.img, (W - f.w * z) / 2, (H - f.h * z) / 2, f.w * z, f.h * z); out.push(await FileTools.picture(c, 'jpeg', `${ToolKit.base(f.name)} fitted`, .92)); }
      return out;
    }
  },
  'pic-private': {
    title: 'Remove hidden details', sub: 'A photo can say where and when it was taken. This takes that out.', takes: 'image', many: true, sample: 0, go: 'Remove them',
    async prepare(job) { job.said = []; for (const f of job.files) { f.clean = FileTools.strip(new Uint8Array(await f.blob.arrayBuffer())); job.said.push(...f.clean?.found || []); } },
    fields: job => [{ type: 'note', label: job.said.length ? `Found in ${job.files.length === 1 ? 'this picture' : 'these pictures'}: ${FileTools.say(job.said)}.` : `Nothing about the place, the time or the phone was found in ${job.files.length === 1 ? 'this picture' : 'these pictures'}.` }, { type: 'note', label: 'The picture itself stays exactly the same.' }],
    async run(files) { const out = []; let n = 0; for (const f of files) { if (f.clean) { if (!f.clean.found.length) continue; n++; out.push({ name: f.name.replace(/(\.[a-z0-9]+)?$/i, ' clean$1'), kind: 'image', blob: new Blob([f.clean.bytes], { type: f.blob.type }) }); } else { const c = Pic.canvas(f.w, f.h); c.getContext('2d').drawImage(f.img, 0, 0); n++; out.push(await FileTools.picture(c, 'jpeg', `${ToolKit.base(f.name)} clean`, .95)); } } return { files: out, note: n ? `${n} picture${n === 1 ? '' : 's'} cleaned.${n < files.length ? ` ${files.length - n} had nothing to remove.` : ''}` : 'There was nothing to remove.' }; }
  }
});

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
      if (v.way === 'tabs') { const used = new Set(), sheets = []; for (const f of files) { const names = new Map(); for (const s of f.book.sheets) { const now = FileTools.sheetName(f.book.sheets.length > 1 ? `${s.name}` : f.name, used); names.set(s.name, now); sheets.push({ ...s, name: now, cells: { ...s.cells }, of: names }); } } for (const s of sheets) { for (const [k, t] of Object.entries(s.cells)) if (t[0] === '=' && t.includes('!')) s.cells[k] = t.replace(/'((?:[^']|'')+)'!|([\p{L}_][\p{L}\p{N}_.]*)!/gu, (m, a, b) => { const to = s.of.get((a || b).replace(/''/g, "'")); return to ? `'${to}'!` : m; }); delete s.of; } return [FileTools.sheet(name, { sheets, at: 0 })]; }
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

/* =========================================================
   Doors to tools that already have a screen of their own
   ========================================================= */
ToolKit.add(Object.fromEntries([
  ['file-compare', 'Compare two files', 'See what changed between two documents, spreadsheets or PDFs.', f => Compare.can(f), rec => CompareFlow.start(rec)],
  ['pdf-redact', 'Black out words', 'Cover names, numbers and pictures so they are gone for good.', f => /^(pdf|scan)$/.test(f.kind), rec => RedactFlow.start(rec), '.pdf,application/pdf'],
  ['file-read', 'Read aloud', 'Listen to a document, a PDF or slides.', f => f.kind !== 'sheet', rec => SpeechFlow.readAloud(rec)],
  ['file-print', 'Print', 'Choose the pages, the paper and how many on a sheet.', f => ExportCentre.supports(f.kind), rec => PrintFlow.start(rec)],
  ['doc-letters', 'Letters from a list', 'One document, filled in for each row of a spreadsheet.', f => f.kind === 'doc', rec => MergeFlow.start(rec), ToolKit.KIND.doc.accept],
  ['pdf-to-doc', 'PDF to Word', 'The words, headings and tables of a PDF, to edit as a document.', f => /^(pdf|scan)$/.test(f.kind), rec => DocEdit.fromStored(rec.id), '.pdf,application/pdf']
].map(([id, title, sub, of, then, accept]) => [id, { title, sub, of, then, accept, takes: 'any' }])));
