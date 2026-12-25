/* Fylunor — shapes and text boxes in a document.
 *
 * A SHAPE is one thing on the page, like a picture, with its settings on it:
 *   span.shp[data-k][data-h]…  inside a paragraph
 * It is drawn from those settings every time, by the outline below, so the
 * screen, the PDF and Word all get the same one. Like a picture it is a share
 * of the column wide, and everything in it grows and shrinks with it: a phone
 * shows the printed shape made smaller, not another one.
 *
 * A TEXT BOX holds real words that are typed in place, and is as tall as they
 * need. It is a table of one cell, because every part of the app already knows
 * how to write in one, cut one over two pages and hand one to Word:
 *   table.bx > tbody > tr > td
 *
 * A CHART and a QR CODE are shapes too, with what they show in data-d: a chart's
 * numbers (js/docchart.js), a code's words (js/docqr.js). So everything that can
 * be done to a shape can be done to them.
 *
 * Either can be FREE: lifted off the line and laid anywhere, over or behind the
 * words. It then belongs to the paragraph after it (p.free holds a shape), and
 * keeps its distance from the top of that paragraph when the text moves.
 */
const DocShape = {
  BASE: 451.28,             // the column of an A4 page, in points: what sizes in a shape are for
  face: 'sans',             // the font of the page being edited

  /* The names Word has for them, so they stay real shapes there. */
  KINDS: {
    rect: ['Rectangle', 'rect'], round: ['Rounded', 'roundRect'], oval: ['Oval', 'ellipse'], tri: ['Triangle', 'triangle'],
    diamond: ['Diamond', 'diamond'], penta: ['Pentagon', 'pentagon'], hexa: ['Hexagon', 'hexagon'], star: ['Star', 'star5'],
    heart: ['Heart', 'heart'], plus: ['Cross', 'plus'], bubble: ['Speech', 'wedgeRoundRectCallout'], chevron: ['Chevron', 'chevron'],
    arrow: ['Arrow', 'rightArrow'], arrow2: ['Two-way', 'leftRightArrow'], line: ['Line', 'line'], pointer: ['Pointer', 'line'],
    chart: ['Chart', null], qr: ['QR code', null]
  },
  DATA: /^(chart|qr)$/,
  ARROWS: ['rightArrow', 'downArrow', 'leftArrow', 'upArrow'],
  /* How wide each starts, and how tall for its width, both in hundredths. */
  START: { rect: [40, 50], round: [40, 50], oval: [40, 60], tri: [30, 87], diamond: [34, 80], penta: [28, 95], hexa: [36, 80], star: [28, 95], heart: [28, 92],
           plus: [24, 100], bubble: [44, 60], chevron: [30, 60], arrow: [34, 50], arrow2: [40, 45], line: [40, 7], pointer: [40, 7], chart: [100, 55], qr: [26, 100] },
  LINES: /^(line|pointer)$/,
  /* How many ways round each can be. A pointer's last four point back. */
  TURNS: { line: 4, pointer: 8, arrow: 4, arrow2: 2, tri: 4, chevron: 4, bubble: 2 },

  LOOKS: [['Soft teal', '#e3efec', '#0b6157'], ['Teal', '#0b6157', ''], ['Outline', '', '#0b6157'], ['Yellow', '#fef3c7', '#b45309'], ['Blue', '#dbeafe', '#1d4ed8'],
          ['Red', '#fee2e2', '#b42318'], ['Grey', '#eceff1', '#5b6b69'], ['Black', '#111111', '']],
  FILLS: [['', 'None'], ['#ffffff', 'White'], ['#e3efec', 'Soft teal'], ['#fef3c7', 'Yellow'], ['#fee2e2', 'Red'], ['#dbeafe', 'Blue'], ['#ede9fe', 'Purple'], ['#eceff1', 'Grey'],
          ['#0b6157', 'Teal'], ['#1d4ed8', 'Deep blue'], ['#b42318', 'Deep red'], ['#111111', 'Black']],
  EDGES: [['', 'None'], ['#111111', 'Black'], ['#5b6b69', 'Grey'], ['#0b6157', 'Teal'], ['#1d4ed8', 'Blue'], ['#6d28d9', 'Purple'], ['#b42318', 'Red'], ['#b45309', 'Orange'], ['#ffffff', 'White']],
  WEIGHTS: [[.75, 'Thin'], [1.5, 'Medium'], [3, 'Thick']],

  /** Words on a dark fill are white. Nobody should have to set that. */
  on(fill) {
    const n = parseInt((DocHtml.hex(fill) || '#ffffff').slice(1), 16);
    return ((n >> 16) * .299 + ((n >> 8) & 255) * .587 + (n & 255) * .114) < 140 ? '#ffffff' : '#111111';
  },

  num(v, lo, hi, or) { const n = parseFloat(v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, Math.round(n * 100) / 100)) : or; },

  /* ================= settings ================= */
  /** What a shape or a text box says of itself, every value made safe. */
  read(el) {
    const d = k => el.getAttribute(`data-${k}`), box = el.tagName === 'TABLE', cell = box && el.querySelector('td,th');
    const k = box ? 'box' : Object.hasOwn(this.KINDS, d('k')) ? d('k') : 'rect', host = box ? el : el.closest('p.free');
    const w = this.num(el.style.width, box ? 12 : 2, 100, box ? 60 : this.START[k][0]);
    const s = {
      k, w, h: box ? 0 : this.num(d('h'), 1, 6000, this.START[k][1]),
      fill: DocHtml.hex(box ? cell?.style.backgroundColor : d('fill')), line: DocHtml.hex(d('line')), lw: this.num(d('lw'), .25, 12, 1.5), dash: d('dash') === '1',
      round: d('r') === '1', turn: this.TURNS[k] ? (this.num(d('turn'), 0, 7, 0) | 0) % this.TURNS[k] : 0,
      text: box || this.LINES.test(k) ? '' : (d('t') || '').replace(/\r/g, '').slice(0, 600), size: this.num(d('s'), 5, 96, 14), b: d('b') === '1', ink: DocHtml.hex(d('ink')),
      at: { c: 'center', r: 'right' }[d('at')] || 'left',
      free: host?.classList.contains('free') || false, x: this.num(host?.getAttribute('data-x'), -20, 118, 0), y: this.num(host?.getAttribute('data-y'), -1500, 1500, 0), back: host?.getAttribute('data-z') === 'back'
    };
    if (this.LINES.test(k)) { s.fill = ''; s.line ||= '#111111'; }
    if (this.DATA.test(k)) {
      Object.assign(s, { data: k === 'chart' ? DocChart.read(d('d')) : (d('d') || '').slice(0, 900), fill: '', line: '', size: 11, b: false, ink: '' });
      if (k === 'chart') s.text = ''; else { s.text = s.text.replace(/\s+/g, ' ').trim(); s.h = s.text ? 113 : 100; }
    }
    // Nothing on the page is taller than the page.
    if (!box) s.h = Math.min(s.h, Math.max(1, Math.round(64000 / (s.w * 4.5128))));
    return s;
  },

  /** Settings back onto the element, and the element drawn from them. */
  set(el, change = {}) {
    const s = { ...this.read(el), ...change }, box = s.k === 'box', put = (n, k, v) => v === '' || v === null || v === false || v === undefined ? n.removeAttribute(`data-${k}`) : n.setAttribute(`data-${k}`, v === true ? 1 : v);
    put(el, 'line', s.line); put(el, 'lw', s.lw); put(el, 'dash', s.dash);
    el.style.width = `${s.w}%`;
    if (box) {
      put(el, 'r', s.round); put(el, 'at', s.at === 'left' ? '' : s.at[0]);
      const cell = el.querySelector('td,th');
      if (cell) cell.style.backgroundColor = s.fill;
    } else {
      put(el, 'k', s.k); put(el, 'h', s.h); put(el, 'fill', s.fill); put(el, 'turn', s.turn || ''); put(el, 't', s.text); put(el, 's', s.text ? s.size : ''); put(el, 'b', s.b); put(el, 'ink', s.ink);
      if (s.k === 'chart') put(el, 'd', DocChart.write(s.data)); if (s.k === 'qr') put(el, 'd', s.data);
    }
    const host = box ? el : el.closest('p.free');
    if (host) for (const [k, v] of [['x', s.free ? s.x : ''], ['y', s.free ? s.y : ''], ['z', s.free && s.back ? 'back' : '']]) put(host, k, v);
    this.draw(el);
    return el;
  },

  /** Only for the screen: worked out again whenever a document is opened. */
  draw(el) {
    const s = this.read(el), box = s.k === 'box', host = box ? el : el.closest('p.free');
    if (box) {
      const v = { '--w': s.w, '--line': s.line || 'transparent', '--lw': `${s.line ? s.lw : 0}pt`, '--ls': s.dash ? 'dashed' : 'solid', '--round': s.round ? '9pt' : '0', '--on': this.on(s.fill) };
      for (const [k, x] of Object.entries(v)) el.style.setProperty(k, x);
    } else el.innerHTML = this.svg(s);
    if (host && s.free) { host.style.setProperty('--x', s.x); host.style.setProperty('--y', `${s.y}pt`); if (!box) host.style.setProperty('--w', s.w); }
  },

  make(kind, doc = document) {
    const el = doc.createElement('span'), [w, h] = this.START[kind];
    el.className = 'shp'; el.setAttribute('data-k', kind); el.style.width = `${w}%`;
    return this.set(el, { h, fill: this.LINES.test(kind) ? '' : '#e3efec', line: this.LINES.test(kind) ? '#111111' : '#0b6157' });
  },

  makeBox(doc = document) {
    const t = doc.createElement('table');
    t.className = 'bx'; t.innerHTML = '<tbody><tr><td><p><br></p></td></tr></tbody>';
    return this.set(t, { w: 60, fill: '#e3efec', line: '#0b6157', lw: .75, round: true });
  },

  /* ---------- on the way into a document (DocHtml.clean) ---------- */
  /** A shape from somebody's HTML, with nothing on it we did not put there. */
  from(n, doc) {
    const el = doc.createElement('span');
    el.className = 'shp';
    el.style.width = n.style.width;
    for (const k of ['k', 'h', 'fill', 'line', 'lw', 'dash', 'turn', 't', 's', 'b', 'ink', 'd']) { const v = n.getAttribute(`data-${k}`); if (v) el.setAttribute(`data-${k}`, v); }
    return this.set(el);
  },
  boxFrom(n, el) {
    el.className = n.classList.contains('free') ? 'bx free' : 'bx';
    el.style.width = n.style.width;
    for (const k of ['line', 'lw', 'dash', 'r', 'at', 'x', 'y', 'z']) { const v = n.getAttribute(`data-${k}`); if (v) el.setAttribute(`data-${k}`, v); }
  },
  holderFrom(n, doc) {
    const p = doc.createElement('p');
    p.className = 'free';
    for (const k of ['x', 'y', 'z']) { const v = n.getAttribute(`data-${k}`); if (v) p.setAttribute(`data-${k}`, v); }
    p.append(this.from(n.querySelector('.shp'), doc));
    this.set(p.firstChild);
    return p;
  },

  /* ================= outlines ================= */
  /**
   * The outline in a box of w by h, as an SVG path, by the same rules Word
   * draws its own by. Lines answer { d, head }, the head being filled.
   */
  outline(k, w, h, turn = 0, lw = 1.5) {
    const f = n => Math.round(n * 100) / 100, P = list => `M${list.map(([x, y]) => `${f(x)} ${f(y)}`).join(' L')} Z`, m = Math.min(w, h), C = .5523;
    const rr = (x, y, a, b, r) => {
      const q = r * (1 - C);
      return `M${f(x + r)} ${f(y)} L${f(x + a - r)} ${f(y)} C${f(x + a - q)} ${f(y)} ${f(x + a)} ${f(y + q)} ${f(x + a)} ${f(y + r)} L${f(x + a)} ${f(y + b - r)} C${f(x + a)} ${f(y + b - q)} ${f(x + a - q)} ${f(y + b)} ${f(x + a - r)} ${f(y + b)}`;
    };
    const rest = (x, y, a, b, r) => { const q = r * (1 - C); return ` L${f(x + r)} ${f(y + b)} C${f(x + q)} ${f(y + b)} ${f(x)} ${f(y + b - q)} ${f(x)} ${f(y + b - r)} L${f(x)} ${f(y + r)} C${f(x)} ${f(y + q)} ${f(x + q)} ${f(y)} ${f(x + r)} ${f(y)} Z`; };
    // Drawn pointing right, then carried round to where it should point.
    const round = list => list.map(([x, y]) => [[x, y], [1 - y, x], [1 - x, 1 - y], [y, 1 - x]][turn]).map(([x, y]) => [x * w, y * h]);
    const along = turn % 2 ? h : w, head = Math.min(.5, m * .5 / along);
    const star = i => { const a = (-90 + i * 36) * Math.PI / 180, r = i % 2 ? .381966 : 1; return [(.5 + Math.cos(a) * r * .525731) * w, (.552786 + Math.sin(a) * r * .552786) * h]; };
    switch (k) {
      case 'round': { const r = m * .16667; return { d: rr(0, 0, w, h, r) + rest(0, 0, w, h, r) }; }
      case 'oval': { const a = w / 2, b = h / 2, c = a * C, e = b * C; return { d: `M0 ${f(b)} C0 ${f(b - e)} ${f(a - c)} 0 ${f(a)} 0 C${f(a + c)} 0 ${f(w)} ${f(b - e)} ${f(w)} ${f(b)} C${f(w)} ${f(b + e)} ${f(a + c)} ${f(h)} ${f(a)} ${f(h)} C${f(a - c)} ${f(h)} 0 ${f(b + e)} 0 ${f(b)} Z` }; }
      case 'tri': return { d: P([[[.5, 0], [1, 1], [0, 1]], [[1, .5], [0, 1], [0, 0]], [[.5, 1], [0, 0], [1, 0]], [[0, .5], [1, 0], [1, 1]]][turn].map(([x, y]) => [x * w, y * h])) };
      case 'diamond': return { d: P([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]]) };
      case 'penta': return { d: P([0, 2, 4, 6, 8].map(star)) };
      case 'star': return { d: P([...Array(10).keys()].map(star)) };
      case 'hexa': { const x = m * .25; return { d: P([[0, h / 2], [x, 0], [w - x, 0], [w, h / 2], [w - x, h], [x, h]]) }; }
      case 'heart': { const c = w / 2, a = w * 49 / 48, b = w * 10 / 48, y = -h / 3, q = h / 4; return { d: `M${f(c)} ${f(q)} C${f(c + b)} ${f(y)} ${f(c + a)} ${f(q)} ${f(c)} ${f(h)} C${f(c - a)} ${f(q)} ${f(c - b)} ${f(y)} ${f(c)} ${f(q)} Z` }; }
      case 'plus': { const a = m * .25; return { d: P([[0, a], [a, a], [a, 0], [w - a, 0], [w - a, a], [w, a], [w, h - a], [w - a, h - a], [w - a, h], [a, h], [a, h - a], [0, h - a]]) }; }
      case 'arrow': return { d: P(round([[0, .25], [1 - head, .25], [1 - head, 0], [1, .5], [1 - head, 1], [1 - head, .75], [0, .75]])) };
      case 'arrow2': return { d: P(round([[0, .5], [head, 0], [head, .25], [1 - head, .25], [1 - head, 0], [1, .5], [1 - head, 1], [1 - head, .75], [head, .75], [head, 1]])) };
      case 'chevron': return { d: P(round([[0, 0], [1 - head, 0], [1, .5], [1 - head, 1], [0, 1], [head, .5]])) };
      case 'bubble': {
        const b = h * .8, r = Math.min(w, b) * .16667, far = turn % 2, [p, q, t] = far ? [10 / 12, 7 / 12, .70833] : [5 / 12, 2 / 12, .29167];
        return { d: `${rr(0, 0, w, b, r)} L${f(w * p)} ${f(b)} L${f(w * t)} ${f(h)} L${f(w * q)} ${f(b)}${rest(0, 0, w, b, r)}` };
      }
      case 'line': case 'pointer': {
        const ends = [[[0, h / 2], [w, h / 2]], [[0, 0], [w, h]], [[w / 2, 0], [w / 2, h]], [[0, h], [w, 0]]][turn % 4], [a, z] = turn > 3 ? ends.reverse() : ends, len = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1, ux = (z[0] - a[0]) / len, uy = (z[1] - a[1]) / len;
        const line = (x, y) => `M${f(a[0])} ${f(a[1])} L${f(x)} ${f(y)}`;
        if (k === 'line') return { d: line(...z), open: true };
        const s = Math.min(len * .6, Math.max(6, lw * 5)), bx = z[0] - ux * s, by = z[1] - uy * s;
        return { d: line(bx + ux, by + uy), open: true, head: P([z, [bx - uy * s / 2, by + ux * s / 2], [bx + uy * s / 2, by - ux * s / 2]]) };
      }
      default: return { d: P([[0, 0], [w, 0], [w, h], [0, h]]) };
    }
  },

  /** Where words may go, in shares of the box: x, y, w, h. */
  room(k, turn = 0, w = 1, h = 1) {
    // Word keeps the words of these two between their notches, which stay as deep whatever the length.
    if (k === 'plus') { const q = Math.min(w, h) * .26; return w >= h ? [.04, q / h, .92, 1 - 2 * q / h] : [q / w, .04, 1 - 2 * q / w, .92]; }
    if (k === 'chevron') { const long = turn % 2 ? h : w, q = Math.min(.35, Math.min(w, h) * .5 / long); return turn % 2 ? [.12, q, .76, 1 - 2 * q] : [q, .12, 1 - 2 * q, .76]; }
    if (/^arrow/.test(k)) { const a = k === 'arrow2' ? [.12, .26, .76, .48] : [.03, .26, .82, .48]; return turn % 2 ? [.27, turn === 1 && k === 'arrow' ? .03 : .15, .46, .82] : turn === 2 && k === 'arrow' ? [.15, a[1], a[2], a[3]] : a; }
    if (k === 'tri') return [[.255, .47, .49, .49], [.04, .255, .49, .49], [.255, .04, .49, .49], [.47, .255, .49, .49]][turn];
    return { round: [.05, .05, .9, .9], oval: [.15, .15, .7, .7], diamond: [.255, .255, .49, .49], penta: [.2, .26, .6, .66], hexa: [.14, .08, .72, .84], star: [.31, .37, .38, .36],
             heart: [.16, .2, .68, .46], bubble: [.05, .04, .9, .72] }[k] || [.04, .05, .92, .9];
  },

  /**
   * The words of a shape, cut into lines that fit it. They start at the size
   * chosen and only get smaller if they must. `wide(text, size)` measures.
   */
  fit(s, w, h, k, wide) {
    const [x, y, a, b] = this.room(s.k, s.turn, w, h), rw = w * a, rh = h * b;
    if (!s.text.trim()) return null;
    const cut = size => {
      const lines = []; let whole = true;
      for (const para of s.text.split('\n')) {
        let line = '';
        for (let word of para.split(/\s+/)) {
          if (line && wide(`${line} ${word}`, size) > rw) { lines.push(line); line = ''; }
          if (!line && wide(word, size) > rw) {
            whole = false;
            for (const ch of [...new Intl.Segmenter().segment(word)].map(z => z.segment)) { if (line && wide(line + ch, size) > rw) { lines.push(line); line = ''; } line += ch; }
          } else line = line ? `${line} ${word}` : word;
        }
        lines.push(line);
      }
      return { lines, whole };
    };
    for (let size = s.size * k; ; size = Math.max(4.5 * k, size - .5 * k)) {
      const { lines, whole } = cut(size), last = size <= 4.5 * k;
      if (last || (whole && lines.length * size * 1.25 <= rh)) return { size, lines, x: w * x, y: h * y + (rh - lines.length * size * 1.25) / 2, w: rw, lh: size * 1.25 };
    }
  },

  /** For the screen, in the points it will print at on an ordinary page. */
  svg(s) {
    const w = s.w * this.BASE / 100, h = w * s.h / 100;
    if (s.k === 'chart') return DocChart.svg(s.data, w, h, this.face);
    if (s.k === 'qr') {
      const c = DocQr.make(s.data), t = this.under(s, w, (t, size) => DocPdf.measureOther({ font: this.face, size }, t));
      return `<svg viewBox="0 0 ${w.toFixed(1)} ${h.toFixed(1)}" role="img" aria-label="${esc(`QR code: ${DocQr.about(s.data)}`)}"><path d="M0 0H${w.toFixed(1)}V${h.toFixed(1)}H0Z" fill="#fff"/>${c ? `<path d="${DocQr.path(c, w)}" fill="#000" shape-rendering="crispEdges"/>` : ''}` +
        `${t ? `<text x="${(w / 2).toFixed(1)}" y="${t.y.toFixed(1)}" text-anchor="middle" font-size="${t.size.toFixed(2)}" fill="#111111">${esc(t.text)}</text>` : ''}</svg>`;
    }
    const o = this.outline(s.k, w, h, s.turn, s.lw), ink = s.ink || this.on(s.fill);
    const said = this.fit(s, w, h, 1, (t, size) => DocPdf.measureOther({ font: this.face, size, b: s.b }, t)), name = this.KINDS[s.k][0];
    return `<svg viewBox="0 0 ${w.toFixed(1)} ${h.toFixed(1)}" role="img" aria-label="${esc(s.text ? `${name}: ${s.text}` : name)}">` +
      `<path d="${o.d}" fill="${o.open ? 'none' : s.fill || 'none'}"${s.line ? ` stroke="${s.line}" stroke-width="${s.lw}"${s.dash ? ` stroke-dasharray="${s.lw * 3} ${s.lw * 2.5}"` : ''}` : ''}/>` +
      (o.head ? `<path d="${o.head}" fill="${s.line}"/>` : '') +
      (said ? said.lines.map((t, i) => `<text x="${(said.x + said.w / 2).toFixed(1)}" y="${(said.y + i * said.lh + said.size * .92).toFixed(1)}" text-anchor="middle" font-size="${said.size}" font-weight="${s.b ? 700 : 400}" fill="${ink}">${esc(t)}</text>`).join('') : '') + '</svg>';
  },

  /** The line under a code: one line, made smaller to fit, then cut. */
  under(s, w, wide) {
    if (!s.text) return null;
    let size = w * .078; const room = w * .94;
    while (size > w * .045 && wide(s.text, size) > room) size -= w * .003;
    return { text: DocChart.lines(s.text, size, room, 1, wide)[0], size, y: w * 1.045 };
  },

  /* ================= the PDF ================= */
  /** Its words as laid-out lines. Asked for before drawing, so letters can be readied. */
  words(job, s, w, h) {
    const k = w / (s.w * this.BASE / 100) * (job.grow || 1), run = (text, size) => ({ text, size, b: s.b, font: job.page.font, color: s.ink || this.on(s.fill) });
    if (s.k === 'chart') return { k, lines: [], chart: DocChart.ready(job, s.data, w, h, k) };
    if (s.k === 'qr') {
      const t = this.under(s, w, (t, size) => { const r = run(t, size); return DocPdf.parts(t, DocPdf.font(job, r)).reduce((a, q) => a + DocPdf.width(job, r, q), 0); });
      return { k, x: 0, y: t ? t.y - t.size * 1.02 : 0, w, lh: 0, lines: t ? [DocPdf.wrap(job, [run(t.text, t.size)], 1e6, 1.25)[0]] : [] };
    }
    const f = this.fit(s, w, h, k, (t, size) => { const r = run(t, size); return DocPdf.parts(t, DocPdf.font(job, r)).reduce((a, q) => a + DocPdf.width(job, r, q), 0); });
    return { ...f, k, lines: !f ? [] : f.lines.map(t => DocPdf.wrap(job, [run(t, f.size)], 1e6, 1.25)[0]) };
  },

  /** `y` is the top edge, in PDF space, where up is bigger. */
  pdf(job, p, s, x, y, w, h, said) {
    if (s.k === 'chart') return DocChart.pdf(job, p, said.chart, x, y, said.k);
    if (s.k === 'qr') {
      const c = DocQr.make(s.data);
      this.ink(p, `M0 0L${w} 0L${w} ${h}L0 ${h}Z`, x, y, '#ffffff', '', 0);
      if (c) this.ink(p, DocQr.path(c, w), x, y, '#000000', '', 0);
      said.lines.forEach(l => DocPdf.drawLine(job, p, l, x, y - said.y, w, 'center'));
      return;
    }
    const lw = s.lw * said.k, o = this.outline(s.k, w, h, s.turn, lw), hue = c => DocPdf.colour(c);
    this.ink(p, o.d, x, y, o.open ? '' : s.fill, s.line, lw, s.dash);
    if (o.head) p.drawSvgPath(o.head, { x, y, color: hue(s.line) });
    said.lines.forEach((l, i) => DocPdf.drawLine(job, p, l, x + said.x, y - said.y - i * said.lh, said.w, 'center'));
  },

  ink(p, d, x, y, fill, line, lw, dash) {
    if (!fill && !line) return;                         // or pdf-lib draws it in black
    p.drawSvgPath(d, { x, y, ...(fill ? { color: DocPdf.colour(fill) } : {}), ...(line ? { borderColor: DocPdf.colour(line), borderWidth: lw, ...(dash ? { borderDashArray: [lw * 3, lw * 2.5] } : {}) } : {}) });
  },

  /** The sheet of a text box, under its words. */
  panel(p, s, x, y, w, h) {
    const r = s.round ? Math.min(9, w / 2, h / 2) : 0, C = .5523, q = r * (1 - C);
    const d = r ? `M${r} 0 L${w - r} 0 C${w - q} 0 ${w} ${q} ${w} ${r} L${w} ${h - r} C${w} ${h - q} ${w - q} ${h} ${w - r} ${h} L${r} ${h} C${q} ${h} 0 ${h - q} 0 ${h - r} L0 ${r} C0 ${q} ${q} 0 ${r} 0 Z` : `M0 0 L${w} 0 L${w} ${h} L0 ${h} Z`;
    this.ink(p, d, x, y, s.fill, s.line, s.lw, s.dash);
  },

  /**
   * Something lifted off the line: a line of no height that stays with the
   * paragraph after it, and draws where it was put. Never off the paper.
   */
  loose(job, s, w, h, width, draw, notes = []) {
    const page = job.now || job.page;                      // a sideways page is wider
    return { h: 0, free: true, keep: true, layer: s.back ? -1 : 1, notes, draw: (p, px, py) => {
      const x = Math.max(4, Math.min(page.w - Math.min(w, page.w) - 4, px + width * s.x / 100));
      draw(p, x, Math.min(page.h - 4, Math.max(Math.min(h + 4, page.h - 4), py - s.y)));
    } };
  },

  /* ================= Word ================= */
  /**
   * A drawing for Word 2010 and later, as a shape of its own: it can be picked,
   * coloured and typed in there. `inside` is Word's own XML for the words.
   */
  word(s, ctx, w, h, inside = '') {
    const E = pt => Math.round(pt * 12700), n = ctx.pic = (ctx.pic || 0) + 1, box = s.k === 'box', k = box ? 1 : ctx.wide * (ctx.grow || 1) / this.BASE, line = this.LINES.test(s.k);
    let prst = box ? (s.round ? 'roundRect' : 'rect') : this.KINDS[s.k][1], flip = '', rot = '', body = h, below = 0, adj = '';
    if (s.k === 'arrow') prst = this.ARROWS[s.turn];
    if (s.k === 'arrow2' && s.turn % 2) prst = 'upDownArrow';
    if (s.k === 'bubble') { body = h * .8; below = h * .2; adj = `<a:gd name="adj1" fmla="val ${s.turn % 2 ? 20833 : -20833}"/><a:gd name="adj2" fmla="val 75000"/><a:gd name="adj3" fmla="val 16667"/>`; }
    if (box && s.round) adj = `<a:gd name="adj" fmla="val ${Math.round(Math.min(.5, 9 / Math.min(w, h)) * 100000)}"/>`;
    let cx = w, cy = body, dx = 0, dy = 0;
    if (s.k === 'plus' && Math.abs(cx - cy) < .1) cx = cy + .1;      // or Word stands its words upright
    if (line) { const t = s.turn % 4; if (t === 0) { cy = 0; dy = h / 2; } if (t === 2) { cx = 0; dx = w / 2; } if (t === 3) flip = ' flipV="1"'; }
    if (/^(tri|chevron)$/.test(s.k) && s.turn) {
      if (s.turn === 2) flip = s.k === 'tri' ? ' flipV="1"' : ' flipH="1"';
      else {                                            // Word turns a shape about its middle, its own sides kept
        rot = ` rot="${s.turn * 5400000}"`; [cx, cy] = [h, w]; dx = (w - h) / 2; dy = (h - w) / 2;
      }
    }
    const hue = c => `<a:solidFill><a:srgbClr val="${c.slice(1).toUpperCase()}"/></a:solidFill>`, lw = s.lw * k, edge = s.line ? lw / 2 : 0;
    const spPr = `<wps:spPr><a:xfrm${rot}${flip}><a:off x="0" y="0"/><a:ext cx="${E(cx)}" cy="${E(cy)}"/></a:xfrm><a:prstGeom prst="${prst}"><a:avLst>${adj}</a:avLst></a:prstGeom>` +
      (line ? '' : s.fill ? hue(s.fill) : '<a:noFill/>') + (s.line ? `<a:ln w="${E(lw)}">${hue(s.line)}${s.dash ? '<a:prstDash val="dash"/>' : ''}${s.k === 'pointer' ? `<a:${s.turn > 3 ? 'head' : 'tail'}End type="triangle" w="lg" len="lg"/>` : ''}</a:ln>` : '<a:ln><a:noFill/></a:ln>') + '</wps:spPr>';
    const inset = s.round ? 2.6 : 0, pad = box ? [E(8 - inset), E(7 - inset), E(s.round ? 0 : 1)] : [0, 0, 0];  // round corners push words in; a last paragraph brings its own space below
    const wsp = `<wps:wsp>${line ? '<wps:cNvCnPr/>' : `<wps:cNvSpPr${box ? ' txBox="1"' : ''}/>`}${spPr}${inside ? `<wps:txbx><w:txbxContent>${inside}</w:txbxContent></wps:txbx>` : ''}` +
      `<wps:bodyPr rot="0" vert="horz" wrap="square" lIns="${pad[0]}" tIns="${pad[1]}" rIns="${pad[0]}" bIns="${pad[2]}" anchor="${box ? 't' : 'ctr'}" anchorCtr="0">${box ? '<a:spAutoFit/>' : '<a:noAutofit/>'}</wps:bodyPr></wps:wsp>`;
    const name = `${box ? 'Text Box' : this.KINDS[s.k][0]} ${n}`;
    const about = `<wp:docPr id="${n}" name="${name}"${s.text ? ` descr="${Office.x(s.text)}"` : ''}/><wp:cNvGraphicFramePr/>` +
      `<a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape">${wsp}</a:graphicData></a:graphic>`;
    const drawing = this.placed(s, ctx, n, cx, cy, about, `<wp:effectExtent l="${E(edge)}" t="${E(edge)}" r="${E(edge)}" b="${E(edge + below)}"/>`, dx, dy);
    return `<w:r><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing>${drawing}</w:drawing></mc:Choice><mc:Fallback/></mc:AlternateContent></w:r>`;
  },

  /** Anything drawn, where Word should put it: in the line, or laid over the page. */
  placed(s, ctx, n, cx, cy, about, room = '', dx = 0, dy = 0) {
    const E = pt => Math.round(pt * 12700), size = `<wp:extent cx="${E(cx)}" cy="${E(cy)}"/>`;
    return s.free
      ? `<wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${251650000 + n * 1024}" behindDoc="${s.back ? 1 : 0}" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/>` +
        `<wp:positionH relativeFrom="column"><wp:posOffset>${E(ctx.wide * s.x / 100 + dx)}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="paragraph"><wp:posOffset>${E(s.y + dy)}</wp:posOffset></wp:positionV>` +
        `${size}${room}<wp:wrapNone/>${about}</wp:anchor>`
      : `<wp:inline distT="0" distB="0" distL="0" distR="0">${size}${room}${about}</wp:inline>`;
  },

  /** A chart: one of Word's own. Its parts are written once the page is. */
  wordChart(s, ctx, w, h) {
    if (DocChart.empty(s.data)) return '';
    const n = ctx.pic = (ctx.pic || 0) + 1, list = ctx.charts ||= [], id = `rIdG${list.length + 1}`, o = s.data;
    list.push(o); ctx.rels.push({ id, type: 'chart', target: `charts/chart${list.length}.xml` });
    const about = `<wp:docPr id="${n}" name="Chart ${n}" descr="${Office.x(DocChart.words(o).slice(0, 900))}"/><wp:cNvGraphicFramePr/>` +
      `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="${id}"/></a:graphicData></a:graphic>`;
    return `<w:r><w:drawing>${this.placed(s, ctx, n, w, h, about)}</w:drawing></w:r>`;
  },

  /** A code: a sharp picture. What it says goes with it, so it can be changed when it comes back. */
  wordCode(s, ctx, w, h) {
    const c = DocQr.make(s.data); if (!c) return '';
    const q = Math.max(4, Math.ceil(900 / (c.n + DocQr.EDGE * 2))), W = q * (c.n + DocQr.EDGE * 2), H = Math.round(W * s.h / 100), v = document.createElement('canvas'), g = v.getContext('2d', { willReadFrequently: true });
    v.width = W; v.height = H; g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.fillStyle = '#000';
    for (let y = 0; y < c.n; y++) for (let x = 0; x < c.n; x++) if (c.at(x, y)) g.fillRect((x + DocQr.EDGE) * q, (y + DocQr.EDGE) * q, q, q);
    const font = size => DocPdf.cssFont({ font: ctx.page.font }, size), t = this.under(s, W, (t, size) => { g.font = font(size); return g.measureText(t).width; });
    if (t) { g.font = font(t.size); g.textAlign = 'center'; g.fillStyle = '#111'; g.fillText(t.text, W / 2, t.y); }
    const blob = new Blob([Uint8Array.from(atob(v.toDataURL('image/png').split(',')[1]), x => x.charCodeAt(0))], { type: 'image/png' });
    const n = ctx.pic = (ctx.pic || 0) + 1, i = ctx.media.length + 1, id = `rId${ctx.rels.length + 10}`;
    ctx.rels.push({ id, type: 'image', target: `media/image${i}.png` }); ctx.media.push({ name: `word/media/image${i}.png`, blob });
    const E = pt => Math.round(pt * 12700), about = `<wp:docPr id="${n}" name="QR code ${n}" descr="${Office.x(`QR code: ${s.data}`).replace(/\n/g, '&#10;')}"${s.text ? ` title="${Office.x(s.text)}"` : ''}/><wp:cNvGraphicFramePr/>` +
      `<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${n}" name="QR code ${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>` +
      `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${E(w)}" cy="${E(h)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>`;
    return `<w:r><w:drawing>${this.placed(s, ctx, n, w, h, about)}</w:drawing></w:r>`;
  },

  /* Shapes Word has that are, near enough, one of ours. */
  NEAR: { flowChartProcess: 'rect', snip1Rect: 'rect', foldedCorner: 'rect', bevel: 'rect', flowChartAlternateProcess: 'round', round1Rect: 'round', round2SameRect: 'round', flowChartTerminator: 'round',
          flowChartConnector: 'oval', flowChartDecision: 'diamond', flowChartPreparation: 'hexa', flowChartExtract: 'tri', mathPlus: 'plus', homePlate: 'arrow', notchedRightArrow: 'arrow', stripedRightArrow: 'arrow',
          straightConnector1: 'line', wedgeRectCallout: 'bubble', wedgeEllipseCallout: 'bubble', octagon: 'hexa' },

  /** Word's shape as one of ours, or null when we have none like it. */
  fromWord(R, j, wsp, room, kk) {
    const sp = R.kid(wsp, 'spPr'), form = R.kid(sp, 'xfrm'), ext = R.kid(form, 'ext'), prst = R.a(R.kid(sp, 'prstGeom'), 'prst') || '', st = R.kid(wsp, 'style');
    let cx = (R.num(R.a(ext, 'cx')) || 0) / 12700, cy = (R.num(R.a(ext, 'cy')) || 0) / 12700, dx = 0, dy = 0, turn = 0;
    const flipV = /^(1|true)$/.test(R.a(form, 'flipV') || ''), flipH = /^(1|true)$/.test(R.a(form, 'flipH') || ''), rot = (R.num(R.a(form, 'rot')) || 0) / 5400000, quarter = Math.round(rot) % 4;
    let k = this.ARROWS.includes(prst) ? 'arrow' : prst === 'upDownArrow' ? 'arrow2' : Object.keys(this.KINDS).find(x => this.KINDS[x][1] === prst) || (Object.hasOwn(this.NEAR, prst) ? this.NEAR[prst] : '');
    if (!k) return null;
    const ln = R.kid(sp, 'ln'), ends = ['headEnd', 'tailEnd'].map(e => { const t = R.a(R.kid(ln, e), 'type'); return Boolean(t && t !== 'none'); });
    if (k === 'line') {
      const thin = 12;
      turn = cy < 2 ? 0 : cx < 2 ? 2 : flipV !== flipH ? 3 : 1;
      if (turn === 0) { dy = -thin / 2; cy = thin; } if (turn === 2) { dx = -thin / 2; cx = thin; }
      if (ends[0] || ends[1]) { k = 'pointer'; if ((turn === 2 ? flipV : flipH) !== (ends[0] && !ends[1])) turn += 4; }
    } else if (k === 'arrow') turn = this.ARROWS.includes(prst) ? this.ARROWS.indexOf(prst) : 0;
    else if (prst === 'upDownArrow') turn = 1;
    else if (k === 'bubble') { const a = [...sp.getElementsByTagName('*')].find(e => R.a(e, 'name') === 'adj1'); turn = +(/-?\d+$/.exec(R.a(a, 'fmla') || '')?.[0] || -1) > 0 ? 1 : 0; cy *= 1.25; }
    if (this.TURNS[k] && !this.LINES.test(k) && k !== 'bubble') {
      if (k === 'tri' ? flipV : flipH && turn % 2 === 0) turn = (turn + 2) % 4;
      if (Math.abs(rot - Math.round(rot)) < .02 && quarter) { if (quarter % 2) { dx = (cx - cy) / 2; dy = (cy - cx) / 2; [cx, cy] = [cy, cx]; } turn = (turn + quarter + 4) % this.TURNS[k]; }
    }
    if (!cx || !cy) return null;
    const hue = (host, ref) => {
      if (R.kid(host, 'noFill')) return '';
      const solid = R.kid(host, 'solidFill') || R.kid(R.kid(R.kid(host, 'gradFill'), 'gsLst'), 'gs');
      if (solid) return R.shade(j, solid.children[0]);
      const by = R.kid(st, ref);
      return by && R.a(by, 'idx') !== '0' ? R.shade(j, by.children[0]) : '';
    };
    const size = w => Math.max(.25, Math.min(12, Math.round(w * 100) / 100));
    return { k, turn, w: Math.max(2, Math.min(100, Math.round(cx / room * 1000) / 10)), h: Math.max(1, Math.round(cy / cx * 100)), fill: hue(sp, 'fillRef'), line: hue(ln, 'lnRef'), lw: size((R.num(R.a(ln, 'w')) || { 2: 12700, 3: 19050 }[R.a(R.kid(st, 'lnRef'), 'idx')] || 9525) / 12700 / kk),
             dash: Boolean(R.kid(ln, 'prstDash')) && R.val(ln, 'prstDash') !== 'solid', dx, dy, kk };
  },

  html(s) {
    const el = document.implementation.createHTMLDocument('').createElement('span');
    el.className = 'shp'; el.setAttribute('data-k', s.k);
    this.set(el, s);
    el.innerHTML = '';                                  // drawn when the document is cleaned
    return el.outerHTML;
  }
};
