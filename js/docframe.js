/* Fylunor — the border round a page.
 *
 * Each design is a handful of shapes worked out for the size of the page, so
 * the screen, the PDF and Word all draw the same lines, sharp at any size, and
 * no picture has to be shipped. Corners are drawn once and turned for the
 * other three.
 */
const DocFrame = {
  /* `inside` is how far in from the edge the design reaches, in points. The
     page keeps its words clear of it. */
  KINDS: {
    line:   { label: 'Thin line', inside: 26 },
    double: { label: 'Double line', inside: 30 },
    bold:   { label: 'Thick and thin', inside: 32 },
    band:   { label: 'Certificate', inside: 38 },
    notch:  { label: 'Elegant', inside: 36 },
    leaf:   { label: 'Leaves', inside: 42 },
    ribbon: { label: 'Modern', inside: 50 }
  },
  COLOURS: [['#0b6157', 'Teal'], ['#1f3a6e', 'Navy'], ['#7a1f2b', 'Maroon'], ['#9a7420', 'Gold'], ['#14532d', 'Green'], ['#222222', 'Black']],
  GOLD: '#c29a3b',

  /** What was stored, or null when it is not one of these. */
  of(b) { return b && Object.hasOwn(this.KINDS, b.kind) ? { kind: b.kind, colour: DocHtml.hex(b.colour) || '#0b6157' } : null; },
  inside(b) { return this.KINDS[b.kind].inside; },

  /** [{ d, fill }] or [{ d, stroke, width }], with y going down the page. */
  paths(b, w, h) {
    const c = b.colour, gold = c === '#9a7420' ? '#5c4310' : this.GOLD, out = [];
    const n = v => +v.toFixed(2);
    const line = (d, width, stroke = c) => out.push({ d, stroke, width });
    const fill = (d, colour = c) => out.push({ d, fill: colour });
    const box = i => `M${n(i)} ${n(i)}L${n(w - i)} ${n(i)}L${n(w - i)} ${n(h - i)}L${n(i)} ${n(h - i)}Z`;
    /* One path, given for the top left, set down in the corners asked for. */
    const turn = (cmds, put, at = [[0, 0], [1, 0], [0, 1], [1, 1]]) => {
      for (const [fx, fy] of at) put(cmds.map(([op, ...p]) => op + p.map((v, i) => n(i % 2 ? (fy ? h - v : v) : (fx ? w - v : v))).join(' ')).join(''));
    };

    if (b.kind === 'line') line(box(22), 1.1);
    if (b.kind === 'double') { line(box(20), 2); line(box(26), .7); }
    if (b.kind === 'bold') { line(box(20), 5); line(box(28), .9); }

    if (b.kind === 'band') {
      line(box(20), 11); line(box(30), 1.6, gold); line(box(34), .6);
      turn([['M', 30, 21], ['L', 39, 30], ['L', 30, 39], ['L', 21, 30], ['Z']], d => fill(d, gold));
    }

    if (b.kind === 'notch') {
      const k = .5523, scoop = (i, r) => `M${n(i + r)} ${i}L${n(w - i - r)} ${i}` +
        `C${n(w - i - r)} ${n(i + k * r)} ${n(w - i - k * r)} ${n(i + r)} ${n(w - i)} ${n(i + r)}L${n(w - i)} ${n(h - i - r)}` +
        `C${n(w - i - k * r)} ${n(h - i - r)} ${n(w - i - r)} ${n(h - i - k * r)} ${n(w - i - r)} ${n(h - i)}L${n(i + r)} ${n(h - i)}` +
        `C${n(i + r)} ${n(h - i - k * r)} ${n(i + k * r)} ${n(h - i - r)} ${i} ${n(h - i - r)}L${i} ${n(i + r)}` +
        `C${n(i + k * r)} ${n(i + r)} ${n(i + r)} ${n(i + k * r)} ${n(i + r)} ${i}Z`;
      line(scoop(20, 26), 1.8); line(scoop(26, 26), .7, gold);
      turn([['M', 29, 21], ['L', 37, 29], ['L', 29, 37], ['L', 21, 29], ['Z']], d => fill(d));
      turn([['M', 29, 25.5], ['L', 32.5, 29], ['L', 29, 32.5], ['L', 25.5, 29], ['Z']], d => fill(d, '#ffffff'));
    }

    if (b.kind === 'leaf') {
      const leaf = (x, y, deg, len, fat) => {
        const a = deg * Math.PI / 180, tx = x + len * Math.cos(a), ty = y + len * Math.sin(a);
        const mx = (x + tx) / 2, my = (y + ty) / 2, ox = -Math.sin(a) * fat, oy = Math.cos(a) * fat;
        return [['M', x, y], ['Q', mx + ox, my + oy, tx, ty], ['Q', mx - ox, my - oy, x, y], ['Z']];
      };
      const flip = cmds => cmds.map(([op, ...p]) => [op, ...p.map((_, i) => p[i ^ 1])]);
      const both = (cmds, put) => { turn(cmds, put); turn(flip(cmds), put); };
      const i = 24, stop = 132;
      line(`M${stop} ${i}L${n(w - stop)} ${i}M${stop} ${n(h - i)}L${n(w - stop)} ${n(h - i)}M${i} ${stop}L${i} ${n(h - stop)}M${n(w - i)} ${stop}L${n(w - i)} ${n(h - stop)}`, 1);
      both([['M', 34, 32], ['C', 62, 17, 88, 33, 132, 24]], d => line(d, 1));
      for (const [x, y, up, down, len] of [[52, 26, -34, 38, 16], [72, 24.5, -30, 40, 15], [92, 26, -34, 34, 13], [110, 26.5, -36, 28, 10]]) {
        both(leaf(x, y, up, len, 4.2), d => fill(d)); both(leaf(x, y, down, len, 4.2), d => fill(d));
      }
      for (let p = 0; p < 6; p++) turn(leaf(32, 32, p * 60 + 15, 13, 6), d => fill(d));
      turn([['M', 32, 28.4], ['Q', 35.6, 28.4, 35.6, 32], ['Q', 35.6, 35.6, 32, 35.6], ['Q', 28.4, 35.6, 28.4, 32], ['Q', 28.4, 28.4, 32, 28.4], ['Z']], d => fill(d, gold));
    }

    if (b.kind === 'ribbon') {
      const on = [[0, 0], [1, 1]];
      line(box(20), .9);
      turn([['M', 0, 0], ['L', 124, 0], ['L', 0, 124], ['Z']], d => fill(d, '#ffffff'), on);
      turn([['M', 0, 0], ['L', 96, 0], ['L', 0, 96], ['Z']], d => fill(d), on);
      turn([['M', 104, 0], ['L', 116, 0], ['L', 0, 116], ['L', 0, 104], ['Z']], d => fill(d, gold), on);
    }
    return out;
  },

  svg(b, w, h) {
    return `<svg viewBox="0 0 ${w.toFixed(1)} ${h.toFixed(1)}" width="100%" height="100%" preserveAspectRatio="none" aria-hidden="true">${this.paths(b, w, h).map(p =>
      `<path d="${p.d}" fill="${p.fill || 'none'}"${p.stroke ? ` stroke="${p.stroke}" stroke-width="${p.width}"` : ''}/>`).join('')}</svg>`;
  },

  pdf(p, b, w, h) {
    for (const s of this.paths(b, w, h)) {
      p.drawSvgPath(s.d, { x: 0, y: h, ...(s.fill ? { color: DocPdf.colour(s.fill) } : { borderColor: DocPdf.colour(s.stroke), borderWidth: s.width }) });
    }
  },

  /** For Word, which has no way to be given these shapes as shapes. */
  png(b, w, h) {
    const c = document.createElement('canvas'), k = 2.5;
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    const x = c.getContext('2d'); x.scale(k, k);
    for (const s of this.paths(b, w, h)) {
      const path = new Path2D(s.d);
      if (s.fill) { x.fillStyle = s.fill; x.fill(path); } else { x.strokeStyle = s.stroke; x.lineWidth = s.width; x.stroke(path); }
    }
    return c.toDataURL('image/png');
  },

  /* Word draws the plain ones itself, so they stay changeable there. */
  WORD: { line: ['single', 8, 22], double: ['double', 6, 22], bold: ['thickThinSmallGap', 24, 20] },
  word(b) {
    const w = this.WORD[b.kind];
    return w ? `<w:pgBorders w:offsetFrom="page">${['top', 'left', 'bottom', 'right'].map(s => `<w:${s} w:val="${w[0]}" w:sz="${w[1]}" w:space="${w[2]}" w:color="${b.colour.slice(1).toUpperCase()}"/>`).join('')}</w:pgBorders>` : '';
  }
};
