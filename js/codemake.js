/* Fylunor — drawing codes: QR codes with a look of their own, and barcodes.
 *
 * js/docqr.js works out the squares; this says how they are drawn. What is made is
 * a plain list of shapes, words and pictures, so the same drawing becomes a
 * picture, an SVG for a printing press, or part of a PDF, with nothing redrawn.
 *
 * A code with a look can be hard to scan. So every one is read back from the
 * finished picture (js/coderead.js), and a person is told when it cannot be read.
 */
const CodeMake = {
  INKS: [['#000000', 'Black'], ['#0B4F47', 'Dark green'], ['#1E3A8A', 'Dark blue'], ['#7F1D1D', 'Dark red'], ['#4C1D95', 'Purple'], ['#7C2D12', 'Brown']],
  PAPERS: [['#FFFFFF', 'White'], ['#E8F6F2', 'Light green'], ['#EAF1FF', 'Light blue'], ['#FFF6DD', 'Light yellow'], ['#FDECEC', 'Light pink'], ['none', 'See-through']],
  FONT: '"Manrope","Noto Sans Devanagari","Noto Sans Telugu","Nirmala UI",sans-serif',
  f: v => Math.round(v * 100) / 100,

  /* ================= barcodes ================= */
  KINDS: { ean13: 'EAN-13', ean8: 'EAN-8', upca: 'UPC-A', isbn: 'ISBN (books)', c128: 'Code 128', c39: 'Code 39', itf14: 'ITF-14 (cartons)', codabar: 'Codabar' },
  SAY: { ean13: 'The usual one on goods in shops. 12 or 13 digits.', ean8: 'For very small packets. 7 or 8 digits.', upca: 'For goods sold in the USA and Canada. 11 or 12 digits.', isbn: 'For a book. The ISBN printed inside it, 10 or 13 digits.', c128: 'Letters, digits and signs. Best for your own stock numbers, bills and parcels.', c39: 'Capital letters, digits and - . $ / + % only.', itf14: 'For the outer box of goods. 13 or 14 digits.', codabar: 'Used by libraries, blood banks and some couriers. Digits and - $ : / . + only.' },
  /** The bars of one: { bits: '1011…', say: what is printed under it, text }. Throws in plain words. */
  bars(kind, raw) {
    const t = String(raw).trim(), num = t.replace(/[\s-]/g, ''), E = CodeRead.E, run = (w, dark) => { let s = ''; for (const n of w) { s += (dark ? '1' : '0').repeat(n); dark = !dark; } return s; }, need = (a, b, what) => { if (!t) throw new Error(`Type the ${what} first.`); if (!/^\d+$/.test(num)) throw new Error(`${what[0].toUpperCase() + what.slice(1)} has digits only.`); if (num.length !== a && num.length !== b) throw new Error(`It needs ${a} or ${b} digits. This has ${num.length}.`); const s = num.slice(0, a), c = CodeRead.digit(s); if (num.length === b && +num[a] !== c) throw new Error(`The last digit should be ${c}, not ${num[a]}. Check the number.`); return s + c; };
    const shop = (s, left, par) => { const h = left.length; return `101${left.map((d, i) => run(par >> (h - 1 - i) & 1 ? [...E[d]].reverse() : E[d], false)).join('')}01010${s.map(d => run(E[d], true)).join('')}101`; };
    if (kind === 'isbn') {
      if (!num) throw new Error('Type the ISBN first.'); let s = num.toUpperCase(); if (/^\d{9}[\dX]$/.test(s)) { let n = 0; for (let i = 0; i < 9; i++) n += (10 - i) * +s[i]; const c = 'X0123456789'[(11 - n % 11) % 11 === 10 ? 0 : (11 - n % 11) % 11 + 1]; if (c !== s[9]) throw new Error(`The last character should be ${c}. Check the ISBN.`); s = `978${s.slice(0, 9)}`; s += CodeRead.digit(s); }
      if (!/^97[89]\d{10}$/.test(s)) throw new Error('An ISBN has 10 digits, or 13 that start with 978 or 979.'); const got = this.bars('ean13', s); return { ...got, top: `ISBN ${t}` };
    }
    if (kind === 'ean13') { const s = need(12, 13, 'number'), d = [...s].map(Number); return { bits: shop(d.slice(7), d.slice(1, 7), CodeRead.FIRST[d[0]]), say: `${s[0]} ${s.slice(1, 7)} ${s.slice(7)}`, text: s, quiet: 11, name: 'EAN-13' }; }
    if (kind === 'ean8') { const s = need(7, 8, 'number'), d = [...s].map(Number); return { bits: shop(d.slice(4), d.slice(0, 4), 0), say: `${s.slice(0, 4)} ${s.slice(4)}`, text: s, quiet: 8, name: 'EAN-8' }; }
    if (kind === 'upca') { const s = need(11, 12, 'number'), d = [...s].map(Number); return { bits: shop(d.slice(6), d.slice(0, 6), 0), say: `${s[0]} ${s.slice(1, 6)} ${s.slice(6, 11)} ${s[11]}`, text: s, quiet: 10, name: 'UPC-A' }; }
    if (kind === 'itf14') { const s = need(13, 14, 'number'); let b = run([1, 1, 1, 1], true); for (let i = 0; i < 14; i += 2) { const p = CodeRead.ITF[s[i]], q = CodeRead.ITF[s[i + 1]]; for (let k = 0; k < 5; k++) b += '1'.repeat(p[k] === 'w' ? 3 : 1) + '0'.repeat(q[k] === 'w' ? 3 : 1); } return { bits: `${b}111010`.replace(/111010$/, '11101'), say: `${s[0]} ${s.slice(1, 3)} ${s.slice(3, 8)} ${s.slice(8, 13)} ${s[13]}`, text: s, quiet: 10, box: true, name: 'ITF-14' }; }
    if (!t) throw new Error('Type what the barcode should say first.');
    if (kind === 'c39') { const s = t.toUpperCase(), bad = [...s].find(c => !(c in CodeRead.C39) || c === '*'); if (bad) throw new Error(`Code 39 has no “${bad}”. Use Code 128 for that.`); if (s.length > 40) throw new Error('That is too long for one barcode.'); return { bits: [...`*${s}*`].map(c => run([...CodeRead.C39[c]].map(x => x === 'w' ? 3 : 1), true)).join('0'), say: s, text: s, quiet: 10, name: 'Code 39' }; }
    if (kind === 'codabar') { const s = t.toUpperCase(), full = /^[A-D].*[A-D]$/.test(s) && s.length > 2 ? s : `A${s}B`, bad = [...full.slice(1, -1)].find(c => !/[\d\-$:/.+]/.test(c)); if (bad) throw new Error(`Codabar has no “${bad}”. Use Code 128 for that.`); return { bits: [...full].map(c => run([...CodeRead.BAR[c]].map(x => x === 'w' ? 3 : 1), true)).join('0'), say: full.slice(1, -1), text: full.slice(1, -1), quiet: 10, name: 'Codabar' }; }
    const bad = [...t].find(c => c.charCodeAt(0) > 126 || c.charCodeAt(0) < 32); if (bad) throw new Error(`A barcode cannot hold “${bad}”. Use a QR code for that.`); if (t.length > 60) throw new Error('That is too long for one barcode. Use a QR code.');
    const L = []; let set = '', i = 0; while (i < t.length) { const m = /^\d+/.exec(t.slice(i)), n = m ? m[0].length : 0; if (n >= 4 || (n === t.length && n % 2 === 0) || (set === 'C' && n >= 2)) { let k = n - n % 2; if (n % 2 && set !== 'C') { if (!set) { L.push(104); set = 'B'; } else if (set !== 'B') { L.push(100); set = 'B'; } L.push(t.charCodeAt(i++) - 32); } if (set !== 'C') { L.push(set ? 99 : 105); set = 'C'; } for (; k; k -= 2, i += 2) L.push(+t.substr(i, 2)); } else { if (set !== 'B') { L.push(set ? 100 : 104); set = 'B'; } L.push(t.charCodeAt(i++) - 32); } }
    L.push(L.reduce((s, x, k) => s + x * (k || 1), 0) % 103); return { bits: `${L.map(x => run(CodeRead.C128[x], true)).join('')}1100011101011`, say: t, text: t, quiet: 10, name: 'Code 128' };
  },
  /** Which kind a number on a list most likely is. */
  guess(t) { const s = String(t).replace(/[\s-]/g, ''); for (const [n, k] of [[13, 'ean13'], [12, 'upca'], [8, 'ean8']]) if (new RegExp(`^\\d{${n}}$`).test(s) && CodeRead.digit(s.slice(0, -1)) === +s.at(-1)) return k; return 'c128'; },
  barPath(bits, x, y, m, h) { let d = ''; for (const r of bits.matchAll(/1+/g)) { const a = this.f(x + r.index * m), b = this.f(x + (r.index + r[0].length) * m); d += `M${a} ${this.f(y)}H${b}V${this.f(y + h)}H${a}Z`; } return d; },
  /** One barcode as a drawing. */
  barcode(kind, text, { ink = '#000000', paper = '#FFFFFF', tall = 60, words = true, title = '' } = {}) {
    const b = this.bars(kind, text), m = 4, w = (b.bits.length + b.quiet * 2) * m, h = b.bits.length * m * .28 * tall / 60 + 40, size = 34, top = title || b.top ? size * 1.7 : m * 5, x = b.quiet * m, D = { w, h: top + h + (words ? size * 1.65 : m * 5), paper, paths: [], words: [], pics: [] };
    if (title || b.top) D.words.push({ t: title || b.top, x: w / 2, y: top * .5, size, bold: true, ink, most: w * .94 }); D.paths.push({ d: this.barPath(b.bits, x, top, m, h), ink });
    if (b.box) { const e = m * 4; D.paths.push({ d: `M${e} ${top - e}H${w - e}V${top}H${e}ZM${e} ${top + h}H${w - e}V${top + h + e}H${e}ZM${e} ${top - e}H${e * 2}V${top + h + e}H${e}ZM${w - e * 2} ${top - e}H${w - e}V${top + h + e}H${w - e * 2}Z`, ink }); D.h += e; if (!title && !b.top) { D.h += 0; } }
    if (words) D.words.push({ t: b.say, x: w / 2, y: top + h + (b.box ? m * 4 : 0) + size * .85, size, ink, most: w * .94, wide: 2 }); D.reads = b.text; D.kind = b.name; return D;
  },

  /* ================= QR codes ================= */
  SHAPES: [['square', 'Squares'], ['soft', 'Soft'], ['dot', 'Dots'], ['bar', 'Lines']],
  EYES: [['square', 'Square'], ['soft', 'Rounded'], ['ring', 'Round'], ['leaf', 'Leaf']],
  FRAMES: [['', 'None'], ['under', 'Words under it'], ['box', 'In a box'], ['bubble', 'Speech bubble']],
  circle: (x, y, r) => { const f = CodeMake.f; return `M${f(x - r)} ${f(y)}A${f(r)} ${f(r)} 0 1 0 ${f(x + r)} ${f(y)}A${f(r)} ${f(r)} 0 1 0 ${f(x - r)} ${f(y)}Z`; },
  /** A box with each corner round or not. r is [top left, top right, bottom right, bottom left]. */
  round(x, y, w, h, r) { const f = this.f, [a, b, c, d] = Array.isArray(r) ? r : [r, r, r, r]; return `M${f(x + a)} ${f(y)}H${f(x + w - b)}${b ? `A${f(b)} ${f(b)} 0 0 1 ${f(x + w)} ${f(y + b)}` : ''}V${f(y + h - c)}${c ? `A${f(c)} ${f(c)} 0 0 1 ${f(x + w - c)} ${f(y + h)}` : ''}H${f(x + d)}${d ? `A${f(d)} ${f(d)} 0 0 1 ${f(x)} ${f(y + h - d)}` : ''}V${f(y + a)}${a ? `A${f(a)} ${f(a)} 0 0 1 ${f(x + a)} ${f(y)}` : ''}Z`; },
  /** The squares of a code as outlines: { dots, eyes }. The eyes are cut out by the even-odd rule. */
  outlines(code, x0, y0, q, { shape = 'square', eye = 'square', hole = 0 } = {}) {
    const n = code.n, mid = n / 2, inEye = (x, y) => (x < 7 && y < 7) || (x > n - 8 && y < 7) || (x < 7 && y > n - 8), on = (x, y) => x >= 0 && y >= 0 && x < n && y < n && code.at(x, y) && !inEye(x, y) && !(hole && Math.abs(x + .5 - mid) < hole && Math.abs(y + .5 - mid) < hole); let d = '', e = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (!on(x, y)) continue; const X = x0 + x * q, Y = y0 + y * q;
      if (shape === 'dot') d += this.circle(X + q / 2, Y + q / 2, q * .46);
      else if (shape === 'bar') { if (on(x, y - 1)) continue; let k = 1; while (on(x, y + k)) k++; d += this.round(X + q * .09, Y + q * .04, q * .82, q * k - q * .08, q * .41); }
      else if (shape === 'soft') { const u = on(x, y - 1), r = on(x + 1, y), b = on(x, y + 1), l = on(x - 1, y), R = q * .5; d += this.round(X, Y, q, q, [u || l ? 0 : R, u || r ? 0 : R, b || r ? 0 : R, b || l ? 0 : R]); }
      else { const from = x; while (on(x + 1, y)) x++; d += this.round(x0 + from * q, Y, (x + 1 - from) * q, q, 0); }
    }
    for (const [x, y, k] of [[0, 0, 0], [n - 7, 0, 1], [0, n - 7, 3]]) {
      const X = x0 + x * q, Y = y0 + y * q; if (eye === 'ring') { e += this.circle(X + 3.5 * q, Y + 3.5 * q, 3.5 * q) + this.circle(X + 3.5 * q, Y + 3.5 * q, 2.5 * q) + this.circle(X + 3.5 * q, Y + 3.5 * q, 1.55 * q); continue; }
      const c = (a, b2) => eye === 'soft' ? a : eye === 'leaf' ? [0, 1, 2, 3].map(i => i === k || i === (k + 2) % 4 ? a * 1.4 : 0) : 0; e += this.round(X, Y, 7 * q, 7 * q, c(2 * q)) + this.round(X + q, Y + q, 5 * q, 5 * q, c(1.3 * q)) + this.round(X + 2 * q, Y + 2 * q, 3 * q, 3 * q, c(.8 * q));
    }
    return { d, e };
  },
  /** A QR code as a drawing. `pic` is a picture for its middle. Null when there are too many words. */
  qr(text, { shape = 'square', eye = 'square', ink = '#000000', ink2 = '', eyeInk = '', paper = '#FFFFFF', pic = null, frame = '', words = '', max = 30 } = {}) {
    let code = DocQr.make(text, { level: pic ? 'H' : '', max }); if (!code && pic) code = DocQr.make(text, { level: 'Q', max }); if (!code) return null;
    const W = 1000, t = words.trim(), f = t ? frame || 'under' : '', bed = paper === 'none' ? '' : paper, edge = f === 'box' || f === 'bubble' ? 44 : 0, q = (W - edge * 2) / (code.n + 8), at = edge + 4 * q, D = { w: W, h: W, paper: bed, paths: [], words: [], pics: [], reads: text, kind: 'QR' };
    const strip = f ? 150 : 0; D.h = W + strip; if (f === 'box') D.paths.push({ d: this.round(0, 0, W, D.h, 60) + this.round(edge * .62, edge * .62, W - edge * 1.24, W - edge * .9, 34), ink, odd: true });
    if (f === 'bubble') { D.h += 30; D.paper = ''; D.paths.push({ d: this.round(12, 12, W - 24, W - 24, 60), ink: bed || '#FFFFFF' }, { d: this.round(4, 4, W - 8, W - 8, 64) + this.round(20, 20, W - 40, W - 40, 50), ink, odd: true }, { d: this.round(4, W + 34, W - 8, strip - 8, 46) + `M${W / 2 - 46} ${W + 40}L${W / 2} ${W + 2}L${W / 2 + 46} ${W + 40}Z`, ink }); }
    const hole = pic ? Math.max(3, Math.round(code.n * .115)) + .01 : 0, o = this.outlines(code, at, at, q, { shape, eye, hole }); D.paths.push({ d: o.d, ink, ink2 }, { d: o.e, ink: eyeInk || ink, ink2: eyeInk ? '' : ink2, odd: true });
    if (pic) { const r = hole * q - q * .35, k = r * 2 / Math.max(pic.width, pic.height), w = pic.width * k, h = pic.height * k, c = at + code.n * q / 2; D.pics.push({ im: pic, x: c - w / 2, y: c - h / 2, w, h, r: Math.min(w, h) * .14 }); }
    if (f) D.words.push({ t, x: W / 2, y: f === 'under' ? W + 48 : f === 'box' ? W + 62 : W + 34 + (strip - 8) / 2, size: 74, bold: true, ink: f === 'under' ? ink : this.on(ink), most: W * .86 }); D.code = code; return D;
  },
  light(c) { const n = parseInt(c.slice(1), 16), L = [n >> 16, n >> 8 & 255, n & 255].map(v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * L[0] + .7152 * L[1] + .0722 * L[2]; },
  on: c => CodeMake.light(c) > .36 ? '#111111' : '#FFFFFF',

  /* ================= what it comes out as ================= */
  face: (s, bold) => `${bold ? 700 : 500} ${s}px ${CodeMake.FONT}`,
  /** Words made small enough for the room they have. */
  fits(g, w) { let s = w.size; g.font = this.face(s, w.bold); const n = g.measureText(w.t).width; if (w.most && n > w.most) { s *= w.most / n; g.font = this.face(s, w.bold); } return s; },
  paint(D, wide, bed = D.paper) {
    const k = wide / D.w, c = Pic.canvas(D.w * k, D.h * k), g = c.getContext('2d'); if (bed) { g.fillStyle = bed; g.fillRect(0, 0, c.width, c.height); } g.scale(k, k); this.onto(g, D); return c;
  },
  onto(g, D) {
    const fill = p => { if (!p.ink2) return p.ink; const s = g.createLinearGradient(0, 0, D.w, D.w); s.addColorStop(0, p.ink); s.addColorStop(1, p.ink2); return s; }; for (const p of D.paths) { g.fillStyle = fill(p); g.fill(new Path2D(p.d), p.odd ? 'evenodd' : 'nonzero'); }
    for (const p of D.pics) { g.save(); g.beginPath(); g.roundRect(p.x, p.y, p.w, p.h, p.r); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(p.im, p.x, p.y, p.w, p.h); g.restore(); }
    for (const w of D.words) { g.fillStyle = w.ink || '#14201F'; g.textAlign = w.al || 'center'; g.textBaseline = w.base || 'middle'; if ('letterSpacing' in g) g.letterSpacing = `${w.wide || 0}px`; this.fits(g, w); if (w.dots) { g.strokeStyle = '#8A9A97'; g.lineWidth = w.size * .02; g.setLineDash([w.size * .025, w.size * .04]); g.lineCap = 'round'; g.strokeText(w.t, w.x, w.y); g.setLineDash([]); } else g.fillText(w.t, w.x, w.y); } if ('letterSpacing' in g) g.letterSpacing = '0px';
  },
  /** For a printing press: lines, not dots, so it can be made as large as a wall. */
  svg(D) {
    const g = Pic.canvas(1, 1).getContext('2d'), f = this.f, two = D.paths.find(p => p.ink2), pic = p => { const c = Pic.canvas(p.im.width, p.im.height); c.getContext('2d').drawImage(p.im, 0, 0); return c.toDataURL('image/png'); };
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f(D.w)} ${f(D.h)}" width="${f(D.w)}" height="${f(D.h)}">${two ? `<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${f(D.w)}" y2="${f(D.w)}"><stop offset="0" stop-color="${two.ink}"/><stop offset="1" stop-color="${two.ink2}"/></linearGradient></defs>` : ''}${D.paper ? `<rect width="100%" height="100%" fill="${D.paper}"/>` : ''}${D.paths.map(p => `<path fill="${p.ink2 ? 'url(#g)' : p.ink}"${p.odd ? ' fill-rule="evenodd"' : ''} d="${p.d}"/>`).join('')}${D.pics.map(p => `<image x="${f(p.x)}" y="${f(p.y)}" width="${f(p.w)}" height="${f(p.h)}" href="${pic(p)}"/>`).join('')}${D.words.map(w => `<text x="${f(w.x)}" y="${f(w.y)}" font-family="${esc(this.FONT)}" font-size="${f(this.fits(g, w))}" font-weight="${w.bold ? 700 : 500}" fill="${w.ink}" text-anchor="middle" dominant-baseline="central"${w.wide ? ` letter-spacing="${w.wide}"` : ''}>${esc(w.t)}</text>`).join('')}</svg>`;
  },
  /** Read back from the finished picture, as a phone would. */
  async reads(D) { const c = this.paint(D, 620, D.paper || '#FFFFFF'), got = await CodeRead.still(CodeRead.grey(c)); return got.some(r => r.text === D.reads || (r.kind === 'Codabar' && r.text === D.reads)); },
  /** One drawing as a file. */
  async file(D, name, to, wide = 1200) {
    name = String(name).replace(/[\\/:*?"<>|\r\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Code';
    if (to === 'svg') return { name: `${name}.svg`, kind: 'image', blob: new Blob([this.svg(D)], { type: 'image/svg+xml' }) };
    if (to === 'pdf') { const doc = await PDFLib.PDFDocument.create(), W = 283.5, p = doc.addPage([W, W * D.h / D.w]); await this.pdf(doc, p, D, 0, 0, W); doc.setTitle(name); return { name: `${name}.pdf`, kind: 'pdf', blob: new Blob([await doc.save()], { type: 'application/pdf' }) }; }
    return { name: `${name}.png`, kind: 'image', blob: await canvasBlob(this.paint(D, wide), 'image/png') };
  },
  /** Onto a PDF page at x, y from its top left. The code itself stays sharp lines; words go on as a fine picture, so every script is right. */
  async pdf(doc, page, D, x, y, wide, high = page.getHeight()) {
    const L = PDFLib, k = wide / D.w, rgb = c => { const n = parseInt(c.slice(1), 16); return L.rgb((n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255); }, top = high - y;
    if (D.paper && D.paper !== '#FFFFFF') page.drawRectangle({ x, y: top - D.h * k, width: wide, height: D.h * k, color: rgb(D.paper) });
    const flat = D.paths.every(p => !p.ink2); if (flat) for (const p of D.paths) this.fillPath(page, p, x, top, k); const apart = flat && !D.words.some(w => w.dots), rest = flat ? { ...D, paths: [], ...(apart ? { words: [] } : {}) } : D;
    if (rest.words.length || rest.pics.length || !flat) { const px = Math.min(3000, Math.max(300, wide / 72 * 400)), c = this.paint(rest, px, ''), im = await doc.embedPng(await (await canvasBlob(c, 'image/png')).arrayBuffer()); page.drawImage(im, { x, y: top - D.h * k, width: wide, height: D.h * k }); }
    if (apart) for (const w of D.words) if (w.t) this.word(doc, page, w, x, top, k);
  },
  /** One line of words as a small picture of its own. The same words are kept once in the file, however many labels carry them. */
  word(doc, page, w, x, top, k) {
    const had = (this.kept ||= new WeakMap()).get(doc) || this.kept.set(doc, new Map()).get(doc), q = Math.min(4, 400 / 72 * k), key = [w.t, w.size, w.bold ? 1 : 0, w.ink, w.most || 0, w.wide || 0, w.base || '', q.toFixed(3)].join('\u0001'); let e = had.get(key);
    if (!e) {
      const g = (this.rule ||= Pic.canvas(1, 1).getContext('2d')), set = z => { z.textAlign = 'left'; z.textBaseline = w.base || 'middle'; if ('letterSpacing' in z) z.letterSpacing = `${w.wide || 0}px`; this.fits(z, w); }; set(g); const m = g.measureText(w.t), pad = 3, l = m.actualBoundingBoxLeft + pad, u = m.actualBoundingBoxAscent + pad, W = Math.max(1, Math.ceil((l + m.actualBoundingBoxRight + pad) * q)), H = Math.max(1, Math.ceil((u + m.actualBoundingBoxDescent + pad) * q));
      const c = Pic.canvas(W, H), z = c.getContext('2d', { willReadFrequently: true }); z.scale(q, q); set(z); z.fillStyle = '#000000'; z.fillText(w.t, l, u); const d = z.getImageData(0, 0, W, H).data, a = new Uint8Array(W * H); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3]; const n = parseInt((w.ink || '#14201F').slice(1), 16), C = doc.context, pic = { Type: 'XObject', Subtype: 'Image', BitsPerComponent: 8 }, mask = C.register(C.flateStream(a, { ...pic, Width: W, Height: H, ColorSpace: 'DeviceGray' }));
      e = { l, u, w: W / q, h: H / q, across: m.width, ref: C.register(C.stream(new Uint8Array([n >> 16, n >> 8 & 255, n & 255]), { ...pic, Width: 1, Height: 1, ColorSpace: 'DeviceRGB', SMask: mask })) }; had.set(key, e);
    }
    const L = PDFLib, O = L.PDFOperatorNames, f = v => L.PDFNumber.of(Math.round(v * 1000) / 1000), at = w.x - (w.al === 'left' ? 0 : w.al === 'right' ? e.across : e.across / 2) - e.l, name = page.node.newXObject('W', e.ref); page.pushOperators(L.PDFOperator.of(O.PushGraphicsState), L.PDFOperator.of(O.ConcatTransformationMatrix, [f(e.w * k), f(0), f(0), f(e.h * k), f(x + at * k), f(top - (w.y - e.u + e.h) * k)]), L.PDFOperator.of(O.DrawObject, [name]), L.PDFOperator.of(O.PopGraphicsState));
  },
  /** pdf-lib fills by the winding rule only, and rings need the other one. */
  fillPath(page, p, x, top, k) {
    const L = PDFLib, n = parseInt(p.ink.slice(1), 16), f = v => L.PDFNumber.of(Math.round(v * 1000) / 1000), op = (o, ...a) => L.PDFOperator.of(o, a.map(f)), O = L.PDFOperatorNames, out = [op(O.PushGraphicsState), op(O.NonStrokingColorRgb, (n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255), op(O.ConcatTransformationMatrix, k, 0, 0, -k, x, top)]; let X = 0, Y = 0;
    for (const m of p.d.matchAll(/([MLHVAZ])([^MLHVAZ]*)/g)) { const a = (m[2].match(/-?[\d.]+/g) || []).map(Number); switch (m[1]) { case 'M': [X, Y] = a; out.push(op(O.MoveTo, X, Y)); break; case 'L': [X, Y] = a; out.push(op(O.LineTo, X, Y)); break; case 'H': X = a[0]; out.push(op(O.LineTo, X, Y)); break; case 'V': Y = a[0]; out.push(op(O.LineTo, X, Y)); break; case 'Z': out.push(op(O.ClosePath)); break; case 'A': { for (const c of this.arc(X, Y, a[0], a[4], a[5], a[6])) out.push(op(O.AppendBezierCurve, ...c)); X = a[5]; Y = a[6]; } } }
    out.push(op(p.odd ? O.FillEvenOdd : O.FillNonZero), op(O.PopGraphicsState)); page.pushOperators(...out);
  },
  /** Part of a circle as curves. Only quarters and halves are drawn here. */
  arc(x, y, r, sweep, X, Y) {
    const d = Math.hypot(X - x, Y - y) / 2, h = Math.sqrt(Math.max(0, r * r - d * d)), s = sweep ? 1 : -1, mx = (x + X) / 2, my = (y + Y) / 2, cx = mx - s * h * (Y - y) / (2 * d || 1), cy = my + s * h * (X - x) / (2 * d || 1), a = Math.atan2(y - cy, x - cx); let b = Math.atan2(Y - cy, X - cx); if (sweep && b < a) b += Math.PI * 2; if (!sweep && b > a) b -= Math.PI * 2;
    const n = Math.max(1, Math.ceil(Math.abs(b - a) / (Math.PI / 2) - .01)), t = (b - a) / n, z = 4 / 3 * Math.tan(t / 4), out = []; for (let i = 0; i < n; i++) { const p = a + t * i, q = p + t; out.push([cx + r * (Math.cos(p) - z * Math.sin(p)), cy + r * (Math.sin(p) + z * Math.cos(p)), cx + r * (Math.cos(q) + z * Math.sin(q)), cy + r * (Math.sin(q) - z * Math.cos(q)), cx + r * Math.cos(q), cy + r * Math.sin(q)]); } return out;
  }
};
if (typeof module !== 'undefined') module.exports = CodeMake;
