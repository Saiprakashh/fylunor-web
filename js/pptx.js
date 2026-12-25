/* Fylunor — PowerPoint files, opened, drawn, changed and saved.
 *
 * THE FILE IS EDITED, NOT CONVERTED. A .pptx is a zip of XML parts. It is kept
 * whole in memory, and a change rewrites only the part it is in. Whatever is not
 * understood here (animations, videos, comments, a chart's own workbook) is never
 * touched, so it is still there when the file is opened in PowerPoint.
 *
 * What IS worked out here is how a slide looks: colours from the theme, places
 * and letters handed down from the master and the layout, shapes, tables,
 * pictures, simple charts. Drawing is HTML with SVG for the shapes, 96 to the
 * inch, and the caller scales it.
 *
 * js/editors/pptx.js is the editor. js/pptxnew.js makes a file from nothing.
 */

const PX = 9525;                                    // of the file's units, to one pixel
const PtNS = {
  a: 'http://schemas.openxmlformats.org/drawingml/2006/main',
  p: 'http://schemas.openxmlformats.org/presentationml/2006/main',
  r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
};
const PtKid = (el, ...names) => { for (let c = el?.firstElementChild; c; c = c.nextElementSibling) if (names.includes(c.localName)) return c; return null; };
const PtKids = (el, ...names) => { const out = []; for (let c = el?.firstElementChild; c; c = c.nextElementSibling) if (!names.length || names.includes(c.localName)) out.push(c); return out; };
const PtDeep = (el, name) => el ? [...el.getElementsByTagNameNS('*', name)] : [];
const PtPath = (el, ...path) => { for (const n of path) { el = PtKid(el, n); if (!el) return null; } return el; };
const PtNum = (el, name, none = 0) => { const v = el?.getAttribute(name); return v === null || v === undefined || v === '' || isNaN(v) ? none : +v; };
const PtRid = (el, name) => { if (!el) return null; for (const a of el.attributes) if (a.localName === name && a.namespaceURI && /relationships/.test(a.namespaceURI)) return a.value; return null; };

class Pptx {
  /* ================= the file ================= */
  static async open(blob) {
    const parts = await Unzip.read(blob);
    const d = new Pptx();
    for (const p of parts) d.parts.set(p.name, p.bytes);
    if (!d.parts.has('ppt/presentation.xml')) throw new Error('That is not a PowerPoint file, or it is damaged.');
    d.start();
    if (!d.slides.length) throw new Error('That presentation has no slides in it.');
    return d;
  }
  constructor() { this.parts = new Map(); this.docs = new Map(); this.urls = new Map(); this.links = new Map(); }

  start() {
    this.docs.clear(); this.links.clear();
    const pres = this.xml('ppt/presentation.xml'), sz = PtDeep(pres, 'sldSz')[0], rels = this.rels('ppt/presentation.xml');
    this.cx = PtNum(sz, 'cx', 12192000); this.cy = PtNum(sz, 'cy', 6858000);
    this.w = this.cx / PX; this.h = this.cy / PX;
    this.slides = PtDeep(pres, 'sldId').filter(e => e.parentNode.localName === 'sldIdLst').map(e => rels.get(PtRid(e, 'id'))?.target).filter(t => t && this.parts.has(t));
  }

  text(name) { const p = this.parts.get(name); return p === undefined ? null : typeof p === 'string' ? p : new TextDecoder().decode(p); }
  xml(name) {
    if (!this.docs.has(name)) {
      const t = this.text(name);
      if (t === null) return null;
      const d = new DOMParser().parseFromString(t.replace(/^\uFEFF/, ''), 'application/xml');
      if (d.querySelector('parsererror')) throw new Error('Part of that presentation could not be read.');
      this.docs.set(name, d);
    }
    return this.docs.get(name);
  }
  /** What was changed in a part, put back into the file. */
  /** While many things are put on one slide (`wait` is its name), it is written once, at the end. */
  keep(name) {
    if (name === this.wait) return;
    const s = new XMLSerializer().serializeToString(this.docs.get(name));
    this.parts.set(name, s.startsWith('<?xml') ? s : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${s}`);
  }

  static relsOf(name) { const i = name.lastIndexOf('/'); return `${name.slice(0, i + 1)}_rels/${name.slice(i + 1)}.rels`; }
  static join(from, target) {
    if (target.startsWith('/')) return target.slice(1);
    const at = from.split('/').slice(0, -1);
    for (const s of target.split('/')) if (s === '..') at.pop(); else if (s !== '.') at.push(s);
    return at.join('/');
  }
  static away(from, to) {
    const a = from.split('/').slice(0, -1), b = to.split('/');
    while (a.length && a[0] === b[0]) { a.shift(); b.shift(); }
    return '../'.repeat(a.length) + b.join('/');
  }
  rels(name) {
    if (!this.links.has(name)) {
      const m = new Map(), x = this.xml(Pptx.relsOf(name));
      for (const e of PtDeep(x, 'Relationship')) {
        const out = e.getAttribute('TargetMode') === 'External', t = e.getAttribute('Target') || '';
        m.set(e.getAttribute('Id'), { id: e.getAttribute('Id'), type: (e.getAttribute('Type') || '').split('/').pop(), target: out ? t : Pptx.join(name, t), out });
      }
      this.links.set(name, m);
    }
    return this.links.get(name);
  }
  linked(name, type) { for (const r of this.rels(name).values()) if (r.type === type && !r.out) return r.target; return null; }
  link(name, type, target, out = false) {
    const file = Pptx.relsOf(name);
    if (!this.parts.has(file)) this.parts.set(file, '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>');
    for (const r of this.rels(name).values()) if (r.type === type && r.target === target && r.out === out) return r.id;
    const x = this.xml(file), have = this.rels(name);
    let n = 1; while (have.has(`rId${n}`)) n++;
    const e = x.createElementNS(x.documentElement.namespaceURI, 'Relationship');
    e.setAttribute('Id', `rId${n}`); e.setAttribute('Type', `${PtNS.r}/${type}`); e.setAttribute('Target', out ? target : Pptx.away(name, target));
    if (out) e.setAttribute('TargetMode', 'External');
    x.documentElement.append(e); this.keep(file); this.links.delete(name);
    return `rId${n}`;
  }
  unlink(name, id) {
    const file = Pptx.relsOf(name), x = this.xml(file);
    for (const e of PtDeep(x, 'Relationship')) if (e.getAttribute('Id') === id) e.remove();
    this.keep(file); this.links.delete(name);
  }
  static KINDS = {
    slide: 'application/vnd.openxmlformats-officedocument.presentationml.slide+xml',
    notesSlide: 'application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml'
  };
  /** Tell the file what a new part is. */
  typed(name, type) {
    const x = this.xml('[Content_Types].xml'), root = x.documentElement, ext = name.split('.').pop().toLowerCase();
    if (type.startsWith('image/')) {
      if (PtKids(root, 'Default').some(e => e.getAttribute('Extension').toLowerCase() === ext)) return;
      const e = x.createElementNS(root.namespaceURI, 'Default'); e.setAttribute('Extension', ext); e.setAttribute('ContentType', type); root.prepend(e);
    } else {
      const e = x.createElementNS(root.namespaceURI, 'Override'); e.setAttribute('PartName', `/${name}`); e.setAttribute('ContentType', type); root.append(e);
    }
    this.keep('[Content_Types].xml');
  }
  drop(name) {
    this.parts.delete(name); this.docs.delete(name); this.links.delete(name);
    const rels = Pptx.relsOf(name); this.parts.delete(rels); this.docs.delete(rels);
    const x = this.xml('[Content_Types].xml');
    for (const e of PtKids(x.documentElement, 'Override')) if (e.getAttribute('PartName') === `/${name}`) e.remove();
    this.keep('[Content_Types].xml');
  }
  free(stem, ext) { let n = 1; while (this.parts.has(`${stem}${n}.${ext}`)) n++; return `${stem}${n}.${ext}`; }

  /**
   * A show, a template or a file with macros says so inside, and PowerPoint will
   * not open one that is named .pptx. What is saved here is an ordinary
   * presentation. Macros cannot run here and do not go along.
   */
  ordinary() {
    const x = this.xml('[Content_Types].xml'), all = PtKids(x.documentElement, 'Override');
    const main = all.find(e => /(slideshow|template|macroEnabled[^+]*)\.main\+xml$/.test(e.getAttribute('ContentType') || ''));
    if (main) { main.setAttribute('ContentType', 'application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml'); this.keep('[Content_Types].xml'); }
    const host = main?.getAttribute('PartName').slice(1), code = host && this.linked(host, 'vbaProject');
    if (code) { for (const r of [...this.rels(host).values()]) if (r.type === 'vbaProject') this.unlink(host, r.id); this.drop(code); }
    return Boolean(code);
  }
  async save() {
    this.ordinary();
    const list = [...this.parts].map(([name, p]) => ({ name, blob: new Blob([p]) }));
    list.sort((a, b) => (b.name === '[Content_Types].xml') - (a.name === '[Content_Types].xml'));
    const z = await Zip.write(list, { squeeze: /\.(xml|rels|vml|bin|emf|wmf)$/i });
    return new Blob([z], { type: Pptx.MIME });
  }
  static MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

  /* For undo. Parts are never changed in place, so a copy of the list is enough. */
  snap() { return { parts: new Map(this.parts), slides: [...this.slides] }; }
  back(s) { this.parts = new Map(s.parts); this.start(); }
  close() { for (const u of this.urls.values()) URL.revokeObjectURL(u); this.urls.clear(); }

  /* ================= who hands down to whom ================= */
  family(slide) {
    const layout = this.linked(slide, 'slideLayout'), master = layout && this.linked(layout, 'slideMaster'), theme = master && this.linked(master, 'theme');
    const clr = PtDeep(this.xml(master), 'clrMap')[0], map = {};
    for (const a of clr?.attributes || []) map[a.localName] = a.value;
    for (const part of [layout, slide]) {
      const o = PtDeep(this.xml(part), 'overrideClrMapping')[0];
      if (o) for (const a of o.attributes) map[a.localName] = a.value;
    }
    return { slide, layout, master, theme, map, themeXml: this.xml(theme) };
  }

  /* ================= colour ================= */
  static NAMED = { black: '000000', white: 'FFFFFF', red: 'FF0000', green: '008000', blue: '0000FF', yellow: 'FFFF00', gray: '808080', grey: '808080', orange: 'FFA500', purple: '800080', navy: '000080', silver: 'C0C0C0', maroon: '800000', teal: '008080', aqua: '00FFFF', lime: '00FF00', fuchsia: 'FF00FF', olive: '808000' };
  static hsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const x = Math.max(r, g, b), n = Math.min(r, g, b), l = (x + n) / 2, d = x - n;
    if (!d) return [0, 0, l];
    const h = x === r ? (g - b) / d + (g < b ? 6 : 0) : x === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h / 6, l > .5 ? d / (2 - x - n) : d / (x + n), l];
  }
  static rgb(h, s, l) {
    if (!s) return [l, l, l].map(v => v * 255);
    const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    return [f(h + 1 / 3), f(h), f(h - 1 / 3)].map(v => v * 255);
  }
  /** The colour in the element that holds one: { hex, a }, or null. */
  color(box, fam, ph = null) {
    const e = PtKid(box, 'srgbClr', 'schemeClr', 'sysClr', 'prstClr', 'scrgbClr', 'hslClr');
    if (!e) return null;
    let hex, a = 1;
    const v = e.getAttribute('val');
    if (e.localName === 'srgbClr') hex = v;
    else if (e.localName === 'sysClr') hex = e.getAttribute('lastClr') || (v === 'window' ? 'FFFFFF' : '000000');
    else if (e.localName === 'prstClr') hex = Pptx.NAMED[v] || '808080';
    else if (e.localName === 'scrgbClr') hex = ['r', 'g', 'b'].map(k => Math.round(255 * Math.min(1, (parseFloat(e.getAttribute(k)) / 100000)) ** (1 / 2.2)).toString(16).padStart(2, '0')).join('');
    else if (e.localName === 'hslClr') hex = Pptx.rgb(PtNum(e, 'hue') / 21600000, PtNum(e, 'sat') / 1e5, PtNum(e, 'lum') / 1e5).map(n => Math.round(n).toString(16).padStart(2, '0')).join('');
    else if (v === 'phClr') { if (!ph) return null; hex = ph.hex.slice(1); a = ph.a; }
    else {
      const name = fam.map[v] || v, slot = PtKid(PtPath(fam.themeXml?.documentElement, 'themeElements', 'clrScheme'), name);
      const c = slot && this.color(slot, fam);
      if (!c) return null;
      hex = c.hex.slice(1);
    }
    let c = [0, 2, 4].map(i => parseInt(String(hex).slice(i, i + 2), 16) || 0);
    for (const m of PtKids(e)) {
      const k = PtNum(m, 'val') / 100000;
      switch (m.localName) {
        case 'alpha': a = k; break;
        case 'shade': c = c.map(x => 255 * (((x / 255) ** 2.2) * k) ** (1 / 2.2)); break;
        case 'tint': c = c.map(x => 255 * (((x / 255) ** 2.2) * k + 1 - k) ** (1 / 2.2)); break;
        case 'lumMod': case 'lumOff': case 'satMod': case 'satOff': case 'hueOff': case 'hueMod': case 'lum': case 'sat': {
          let [h, s, l] = Pptx.hsl(...c);
          if (m.localName === 'lumMod') l *= k; else if (m.localName === 'lumOff') l += k; else if (m.localName === 'lum') l = k;
          else if (m.localName === 'satMod') s *= k; else if (m.localName === 'satOff') s += k; else if (m.localName === 'sat') s = k;
          else if (m.localName === 'hueOff') h += PtNum(m, 'val') / 21600000; else h *= k;
          c = Pptx.rgb((h + 1) % 1, Math.min(1, Math.max(0, s)), Math.min(1, Math.max(0, l)));
          break;
        }
        case 'inv': c = c.map(x => 255 - x); break;
        case 'gray': { const g = c[0] * .3 + c[1] * .59 + c[2] * .11; c = [g, g, g]; break; }
      }
    }
    return { hex: `#${c.map(x => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, '0')).join('')}`, a };
  }
  static css(c) { return !c ? 'none' : c.a >= 1 ? c.hex : `${c.hex}${Math.round(c.a * 255).toString(16).padStart(2, '0')}`; }

  static FILLS = ['noFill', 'solidFill', 'gradFill', 'blipFill', 'pattFill', 'grpFill'];
  /** A fill element, understood. undefined means nothing was said, so ask the next one up. */
  fill(e, fam, ph, part, group) {
    if (!e) return undefined;
    switch (e.localName) {
      case 'noFill': return null;
      case 'solidFill': { const c = this.color(e, fam, ph); return c ? { c } : undefined; }
      case 'gradFill': {
        const stops = PtKids(PtKid(e, 'gsLst'), 'gs').map(g => ({ at: PtNum(g, 'pos') / 1000, c: this.color(g, fam, ph) })).filter(s => s.c).sort((a, b) => a.at - b.at);
        if (!stops.length) return undefined;
        const lin = PtKid(e, 'lin');
        return { stops, ang: lin ? PtNum(lin, 'ang') / 60000 : 90, round: !lin && Boolean(PtKid(e, 'path')) };
      }
      case 'blipFill': { const url = this.picture(PtRid(PtKid(e, 'blip'), 'embed'), part); return url ? { url, tile: Boolean(PtKid(e, 'tile')) } : undefined; }
      case 'pattFill': { const c = this.color(PtKid(e, 'fgClr'), fam, ph), b = this.color(PtKid(e, 'bgClr'), fam, ph); return c && b ? { c: { hex: `#${[1, 3, 5].map(i => Math.round((parseInt(c.hex.slice(i, i + 2), 16) + 2 * parseInt(b.hex.slice(i, i + 2), 16)) / 3).toString(16).padStart(2, '0')).join('')}`, a: 1 } } : c ? { c } : undefined; }
      case 'grpFill': return group;
    }
    return undefined;
  }
  styled(style, ref, list, fam, part) {
    const r = PtKid(style, ref), i = PtNum(r, 'idx');
    if (!r || !i) return r ? null : undefined;
    const lst = PtPath(fam.themeXml?.documentElement, 'themeElements', 'fmtScheme', i > 1000 ? 'bgFillStyleLst' : list), el = PtKids(lst)[(i > 1000 ? i - 1000 : i) - 1];
    return { el, ph: this.color(r, fam) };
  }

  static IMG = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp' };
  picture(rid, part) {
    const t = rid && this.rels(part).get(rid);
    if (!t || t.out) return null;
    const type = Pptx.IMG[t.target.split('.').pop().toLowerCase()], bytes = this.parts.get(t.target);
    if (!type || !bytes) return null;
    // Known by its bytes: after an undo another picture may have taken the name.
    if (!this.urls.has(bytes)) this.urls.set(bytes, URL.createObjectURL(new Blob([bytes], { type })));
    return this.urls.get(bytes);
  }

  /* ================= shapes ================= */
  /** The outline of a ready-made shape, as SVG. `o` is true for a line, which is never filled. */
  static outline(kind, w, h, adj = {}) {
    const m = Math.min(w, h), g = (n, d) => (adj[n] ?? d) / 100000, poly = (...p) => `M${p.map(([x, y]) => `${x * w} ${y * h}`).join('L')}Z`;
    const star = (n, r) => { let s = ''; for (let i = 0; i < n * 2; i++) { const a = Math.PI * i / n - Math.PI / 2, k = i % 2 ? r : 1; s += `${i ? 'L' : 'M'}${w / 2 + Math.cos(a) * k * w / 2} ${h / 2 + Math.sin(a) * k * h / 2}`; } return `${s}Z`; };
    const ngon = (n, turn = 0) => { let s = ''; for (let i = 0; i < n; i++) { const a = 2 * Math.PI * i / n - Math.PI / 2 + turn; s += `${i ? 'L' : 'M'}${w / 2 + Math.cos(a) * w / 2} ${h / 2 + Math.sin(a) * h / 2}`; } return `${s}Z`; };
    const oval = (x = 0, y = 0, a = w, b = h) => `M${x} ${y + b / 2}A${a / 2} ${b / 2} 0 1 1 ${x + a} ${y + b / 2}A${a / 2} ${b / 2} 0 1 1 ${x} ${y + b / 2}Z`;
    const round = (tl, tr, br, bl) => `M${tl} 0H${w - tr}${tr ? `A${tr} ${tr} 0 0 1 ${w} ${tr}` : ''}V${h - br}${br ? `A${br} ${br} 0 0 1 ${w - br} ${h}` : ''}H${bl}${bl ? `A${bl} ${bl} 0 0 1 0 ${h - bl}` : ''}V${tl}${tl ? `A${tl} ${tl} 0 0 1 ${tl} 0` : ''}Z`;
    const at = (deg, rx = w / 2, ry = h / 2) => { const a = deg * Math.PI / 180; return [w / 2 + Math.cos(a) * rx, h / 2 + Math.sin(a) * ry]; };
    const deg = (n, d) => (adj[n] ?? d) / 60000;
    const arrow = (tw, th) => { const a = Math.min(1, tw), hd = Math.min(w, th * m); return `M0 ${h * (1 - a) / 2}H${w - hd}V0L${w} ${h / 2}L${w - hd} ${h}V${h * (1 + a) / 2}H0Z`; };
    switch (kind) {
      case 'rect': case 'flowChartProcess': case 'actionButtonBlank': return `M0 0H${w}V${h}H0Z`;
      case 'roundRect': case 'flowChartAlternateProcess': { const r = Math.min(.5, g('adj', 16667)) * m; return round(r, r, r, r); }
      case 'round1Rect': return round(0, g('adj', 16667) * m, 0, 0);
      case 'round2SameRect': { const a = g('adj1', 16667) * m, b = g('adj2', 0) * m; return round(a, a, b, b); }
      case 'round2DiagRect': { const a = g('adj1', 16667) * m, b = g('adj2', 0) * m; return round(a, b, a, b); }
      case 'snip1Rect': { const r = g('adj', 16667) * m; return `M0 0H${w - r}L${w} ${r}V${h}H0Z`; }
      case 'snip2SameRect': { const r = g('adj1', 16667) * m; return `M${r} 0H${w - r}L${w} ${r}V${h}H0V${r}Z`; }
      case 'snip2DiagRect': { const r = g('adj2', 16667) * m; return `M0 0H${w - r}L${w} ${r}V${h}H${r}L0 ${h - r}Z`; }
      case 'ellipse': case 'flowChartConnector': return oval();
      case 'triangle': case 'flowChartExtract': return poly([g('adj', 50000), 0], [1, 1], [0, 1]);
      case 'flowChartMerge': return poly([0, 0], [1, 0], [.5, 1]);
      case 'rtTriangle': return poly([0, 0], [1, 1], [0, 1]);
      case 'diamond': case 'flowChartDecision': return poly([.5, 0], [1, .5], [.5, 1], [0, .5]);
      case 'parallelogram': case 'flowChartInputOutput': { const r = kind === 'parallelogram' ? g('adj', 25000) * m / w : .2; return poly([r, 0], [1, 0], [1 - r, 1], [0, 1]); }
      case 'trapezoid': { const r = g('adj', 25000) * m / w; return poly([r, 0], [1 - r, 0], [1, 1], [0, 1]); }
      case 'pentagon': return ngon(5); case 'hexagon': case 'flowChartPreparation': { const r = kind === 'hexagon' ? g('adj', 25000) * m / w : .2; return poly([r, 0], [1 - r, 0], [1, .5], [1 - r, 1], [r, 1], [0, .5]); }
      case 'heptagon': return ngon(7); case 'octagon': { const r = g('adj', 29289) * m, x = r / w, y = r / h; return poly([x, 0], [1 - x, 0], [1, y], [1, 1 - y], [1 - x, 1], [x, 1], [0, 1 - y], [0, y]); }
      case 'decagon': return ngon(10); case 'dodecagon': return ngon(12);
      case 'star4': return star(4, g('adj', 12500) * 2); case 'star5': return star(5, g('adj', 19098) * 2); case 'star6': return star(6, g('adj', 28868) * 2); case 'star8': return star(8, g('adj', 37500) * 2);
      case 'star10': return star(10, .85); case 'star12': return star(12, .75); case 'star16': return star(16, .75); case 'star24': return star(24, .75); case 'star32': return star(32, .75);
      case 'irregularSeal1': return star(12, .62); case 'irregularSeal2': return star(14, .62);
      case 'rightArrow': return arrow(g('adj1', 50000), g('adj2', 50000)); case 'notchedRightArrow': return arrow(g('adj1', 50000), g('adj2', 50000)); case 'stripedRightArrow': return arrow(g('adj1', 50000), g('adj2', 50000));
      case 'leftArrow': { const a = Math.min(1, g('adj1', 50000)), hd = Math.min(w, g('adj2', 50000) * m); return `M${w} ${h * (1 - a) / 2}H${hd}V0L0 ${h / 2}L${hd} ${h}V${h * (1 + a) / 2}H${w}Z`; }
      case 'upArrow': { const a = Math.min(1, g('adj1', 50000)), hd = Math.min(h, g('adj2', 50000) * m); return `M${w * (1 - a) / 2} ${h}V${hd}H0L${w / 2} 0L${w} ${hd}H${w * (1 + a) / 2}V${h}Z`; }
      case 'downArrow': { const a = Math.min(1, g('adj1', 50000)), hd = Math.min(h, g('adj2', 50000) * m); return `M${w * (1 - a) / 2} 0V${h - hd}H0L${w / 2} ${h}L${w} ${h - hd}H${w * (1 + a) / 2}V0Z`; }
      case 'leftRightArrow': { const a = Math.min(1, g('adj1', 50000)), hd = Math.min(w / 2, g('adj2', 50000) * m), t = h * (1 - a) / 2; return `M0 ${h / 2}L${hd} 0V${t}H${w - hd}V0L${w} ${h / 2}L${w - hd} ${h}V${h - t}H${hd}V${h}Z`; }
      case 'upDownArrow': { const a = Math.min(1, g('adj1', 50000)), hd = Math.min(h / 2, g('adj2', 50000) * m), t = w * (1 - a) / 2; return `M${w / 2} 0L${w} ${hd}H${w - t}V${h - hd}H${w}L${w / 2} ${h}L0 ${h - hd}H${t}V${hd}H0Z`; }
      case 'homePlate': { const r = Math.min(w, g('adj', 50000) * m); return `M0 0H${w - r}L${w} ${h / 2}L${w - r} ${h}H0Z`; }
      case 'chevron': { const r = Math.min(w, g('adj', 50000) * m); return `M0 0H${w - r}L${w} ${h / 2}L${w - r} ${h}H0L${r} ${h / 2}Z`; }
      case 'plus': case 'mathPlus': { const r = kind === 'plus' ? g('adj', 25000) * m : m * .38; return `M${r} 0H${w - r}V${r}H${w}V${h - r}H${w - r}V${h}H${r}V${h - r}H0V${r}H${r}Z`; }
      case 'mathMinus': return poly([.13, .38], [.87, .38], [.87, .62], [.13, .62]);
      case 'mathEqual': return poly([.13, .22], [.87, .22], [.87, .44], [.13, .44]) + poly([.13, .56], [.87, .56], [.87, .78], [.13, .78]);
      case 'mathMultiply': return poly([.18, .32], [.32, .18], [.5, .36], [.68, .18], [.82, .32], [.64, .5], [.82, .68], [.68, .82], [.5, .64], [.32, .82], [.18, .68], [.36, .5]);
      case 'heart': return `M${w / 2} ${h}C${-w * .35} ${h * .45} ${w * .15} ${-h * .3} ${w / 2} ${h * .25}C${w * .85} ${-h * .3} ${w * 1.35} ${h * .45} ${w / 2} ${h}Z`;
      case 'lightningBolt': return poly([.39, 0], [.6, .28], [.51, .32], [.77, .56], [.67, .6], [1, 1], [.46, .69], [.56, .63], [.23, .45], [.35, .38], [0, .18]);
      case 'cloud': case 'cloudCallout': return `M${w * .1} ${h * .62}C${-w * .06} ${h * .5} ${w * .02} ${h * .28} ${w * .16} ${h * .32}C${w * .16} ${h * .08} ${w * .4} ${h * .02} ${w * .48} ${h * .14}C${w * .58} ${-h * .02} ${w * .8} ${h * .02} ${w * .84} ${h * .22}C${w * 1.02} ${h * .26} ${w * 1.04} ${h * .52} ${w * .92} ${h * .6}C${w * .96} ${h * .82} ${w * .74} ${h * .92} ${w * .64} ${h * .84}C${w * .54} ${h * 1.04} ${w * .32} ${h} ${w * .28} ${h * .86}C${w * .12} ${h * .92} ${w * .02} ${h * .76} ${w * .1} ${h * .62}Z`;
      case 'moon': return `M${w} 0C${-w * .33} ${h * .1} ${-w * .33} ${h * .9} ${w} ${h}C${w * .35} ${h * .75} ${w * .35} ${h * .25} ${w} 0Z`;
      case 'sun': return star(8, .68); case 'teardrop': return `M${w / 2} 0H${w}V${h / 2}A${w / 2} ${h / 2} 0 1 1 ${w / 2} 0Z`;
      case 'donut': { const r = g('adj', 25000) * m; return oval() + oval(r, r, w - 2 * r, h - 2 * r); }
      case 'noSmoking': { const r = g('adj', 18750) * m; return oval() + oval(r, r, w - 2 * r, h - 2 * r) + `M${w * .2} ${h * .28}L${w * .28} ${h * .2}L${w * .8} ${h * .72}L${w * .72} ${h * .8}Z`; }
      case 'frame': { const r = g('adj1', 12500) * m; return `M0 0H${w}V${h}H0ZM${r} ${r}V${h - r}H${w - r}V${r}Z`; }
      case 'halfFrame': { const a = g('adj1', 33333) * m, b = g('adj2', 33333) * m; return `M0 0H${w}L${w - a * w / h} ${a}H${b}V${h - b * h / w}L0 ${h}Z`; }
      case 'corner': { const a = g('adj1', 50000) * m, b = g('adj2', 50000) * m; return `M0 0H${b}V${h - a}H${w}V${h}H0Z`; }
      case 'diagStripe': return poly([.5, 0], [1, 0], [0, 1], [0, .5]);
      case 'bevel': return `M0 0H${w}V${h}H0Z`; case 'cube': { const r = g('adj', 25000) * m; return `M0 ${r}L${r} 0H${w}V${h - r}L${w - r} ${h}H0ZM0 ${r}H${w - r}V${h}M${w - r} ${r}L${w} 0`; }
      case 'can': case 'flowChartMagneticDisk': { const r = g('adj', 25000) * m / 2; return `M0 ${r}A${w / 2} ${r} 0 0 1 ${w} ${r}V${h - r}A${w / 2} ${r} 0 0 1 0 ${h - r}ZM0 ${r}A${w / 2} ${r} 0 0 0 ${w} ${r}`; }
      case 'foldedCorner': { const r = g('adj', 16667) * m; return `M0 0H${w}V${h - r}L${w - r} ${h}H0ZM${w - r} ${h}V${h - r}H${w}`; }
      case 'plaque': { const r = g('adj', 16667) * m; return `M${r} 0H${w - r}A${r} ${r} 0 0 0 ${w} ${r}V${h - r}A${r} ${r} 0 0 0 ${w - r} ${h}H${r}A${r} ${r} 0 0 0 0 ${h - r}V${r}A${r} ${r} 0 0 0 ${r} 0Z`; }
      case 'pie': case 'chord': case 'arc': case 'blockArc': {
        const [d1, d2] = { pie: [0, 16200000], chord: [2700000, 16200000], arc: [16200000, 0], blockArc: [10800000, 0] }[kind], a = deg('adj1', d1), b = deg('adj2', d2), big = ((b - a + 360) % 360) > 180 ? 1 : 0, p = at(a), q = at(b);
        if (kind === 'blockArc') { const r = g('adj3', 25000) * m, s = at(b, w / 2 - r, h / 2 - r), t = at(a, w / 2 - r, h / 2 - r); return `M${p.join(' ')}A${w / 2} ${h / 2} 0 ${big} 1 ${q.join(' ')}L${s.join(' ')}A${w / 2 - r} ${h / 2 - r} 0 ${big} 0 ${t.join(' ')}Z`; }
        return `M${p.join(' ')}A${w / 2} ${h / 2} 0 ${big} 1 ${q.join(' ')}${kind === 'arc' ? '' : kind === 'pie' ? `L${w / 2} ${h / 2}Z` : 'Z'}`;
      }
      case 'wedgeRectCallout': case 'wedgeRoundRectCallout': case 'wedgeEllipseCallout': {
        const x = w * (.5 + g('adj1', -20833)), y = h * (.5 + g('adj2', 62500)), body = kind === 'wedgeEllipseCallout' ? oval() : kind === 'wedgeRectCallout' ? `M0 0H${w}V${h}H0Z` : Pptx.outline('roundRect', w, h, { adj: 16667 });
        const cx = Math.min(w * .8, Math.max(w * .2, x)), cy = Math.min(h * .8, Math.max(h * .2, y)), side = Math.abs(y - h / 2) / h > Math.abs(x - w / 2) / w;
        return `${body}${side ? `M${cx - w * .09} ${cy}L${x} ${y}L${cx + w * .09} ${cy}Z` : `M${cx} ${cy - h * .13}L${x} ${y}L${cx} ${cy + h * .13}Z`}`;
      }
      case 'flowChartTerminator': { const r = Math.min(w, h) / 2; return round(r, r, r, r); }
      case 'flowChartDocument': case 'wave': return `M0 ${kind === 'wave' ? h * .12 : 0}${kind === 'wave' ? `C${w * .33} ${-h * .12} ${w * .66} ${h * .36} ${w} ${h * .12}` : `H${w}`}V${h * .85}C${w * .6} ${h * .7} ${w * .4} ${h * 1.15} 0 ${h * .9}Z`;
      case 'flowChartPredefinedProcess': return `M0 0H${w}V${h}H0ZM${w / 8} 0V${h}M${w * 7 / 8} 0V${h}`;
      case 'flowChartInternalStorage': return `M0 0H${w}V${h}H0ZM${w / 8} 0V${h}M0 ${h / 8}H${w}`;
      case 'flowChartManualInput': return poly([0, .2], [1, 0], [1, 1], [0, 1]); case 'flowChartManualOperation': return poly([0, 0], [1, 0], [.8, 1], [.2, 1]);
      case 'flowChartOffpageConnector': return poly([0, 0], [1, 0], [1, .8], [.5, 1], [0, .8]); case 'flowChartDelay': return `M0 0H${w / 2}A${w / 2} ${h / 2} 0 0 1 ${w / 2} ${h}H0Z`;
      case 'line': case 'straightConnector1': return `M0 0L${w} ${h}`;
      case 'bentConnector2': return `M0 0H${w}V${h}`; case 'bentConnector3': { const x = w * g('adj1', 50000); return `M0 0H${x}V${h}H${w}`; }
      case 'curvedConnector2': return `M0 0C${w / 2} 0 ${w} ${h / 2} ${w} ${h}`; case 'curvedConnector3': { const x = w * g('adj1', 50000); return `M0 0C${x / 2} 0 ${x} ${h / 4} ${x} ${h / 2}S${(x + w) / 2} ${h} ${w} ${h}`; }
      case 'leftBracket': { const r = g('adj', 8333) * m; return `M${w} 0C0 0 0 0 0 ${r}V${h - r}C0 ${h} 0 ${h} ${w} ${h}`; } case 'rightBracket': { const r = g('adj', 8333) * m; return `M0 0C${w} 0 ${w} 0 ${w} ${r}V${h - r}C${w} ${h} ${w} ${h} 0 ${h}`; }
      case 'leftBrace': return `M${w} 0Q${w / 2} 0 ${w / 2} ${h * .08}V${h * .42}Q${w / 2} ${h / 2} 0 ${h / 2}Q${w / 2} ${h / 2} ${w / 2} ${h * .58}V${h * .92}Q${w / 2} ${h} ${w} ${h}`;
      case 'rightBrace': return `M0 0Q${w / 2} 0 ${w / 2} ${h * .08}V${h * .42}Q${w / 2} ${h / 2} ${w} ${h / 2}Q${w / 2} ${h / 2} ${w / 2} ${h * .58}V${h * .92}Q${w / 2} ${h} 0 ${h}`;
    }
    return `M0 0H${w}V${h}H0Z`;
  }
  static OPEN = /^(line|straightConnector1|(bent|curved)Connector\d|arc|(left|right)(Bracket|Brace))$/;

  /** A shape drawn by hand in the file. */
  static custom(e, w, h) {
    let out = '';
    const val = (v, all) => isNaN(v) ? all[v] ?? 0 : +v;
    const have = { l: 0, t: 0, w, h, r: w, b: h, hc: w / 2, vc: h / 2, wd2: w / 2, hd2: h / 2, ss: Math.min(w, h), ls: Math.max(w, h) };
    for (const g of [...PtKids(PtKid(e, 'avLst'), 'gd'), ...PtKids(PtKid(e, 'gdLst'), 'gd')]) {
      const [op, ...rest] = (g.getAttribute('fmla') || '').split(/\s+/), [x, y, z] = rest.map(v => val(v, have));
      have[g.getAttribute('name')] = { val: x, '*/': x * y / z, '+-': x + y - z, '+/': (x + y) / z, '?:': x > 0 ? y : z, abs: Math.abs(x), min: Math.min(x, y), max: Math.max(x, y), pin: y < x ? x : y > z ? z : y, sqrt: Math.sqrt(x), sin: x * Math.sin(y / 60000 * Math.PI / 180), cos: x * Math.cos(y / 60000 * Math.PI / 180), tan: x * Math.tan(y / 60000 * Math.PI / 180), mod: Math.hypot(x, y, z), at2: Math.atan2(y, x) * 180 / Math.PI * 60000 }[op] ?? 0;
    }
    for (const p of PtKids(PtKid(e, 'pathLst'), 'path')) {
      const sx = w / (PtNum(p, 'w') || w), sy = h / (PtNum(p, 'h') || h);
      let at = [0, 0];
      for (const c of PtKids(p)) {
        const pts = PtKids(c, 'pt').map(q => [val(q.getAttribute('x'), have) * sx, val(q.getAttribute('y'), have) * sy]);
        if (c.localName === 'close') { out += 'Z'; continue; }
        if (c.localName === 'arcTo') {
          const rx = val(c.getAttribute('wR'), have) * sx, ry = val(c.getAttribute('hR'), have) * sy, st = val(c.getAttribute('stAng'), have) / 60000 * Math.PI / 180, sw = val(c.getAttribute('swAng'), have) / 60000 * Math.PI / 180;
          const cx = at[0] - rx * Math.cos(st), cy = at[1] - ry * Math.sin(st), n = Math.abs(sw) > Math.PI * 1.99 ? 2 : 1;
          for (let i = 1; i <= n; i++) { const a = st + sw * i / n; at = [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; out += `A${rx} ${ry} 0 ${Math.abs(sw / n) > Math.PI ? 1 : 0} ${sw > 0 ? 1 : 0} ${at.join(' ')}`; }
          continue;
        }
        if (!pts.length) continue;
        out += { moveTo: 'M', lnTo: 'L', cubicBezTo: 'C', quadBezTo: 'Q' }[c.localName] + pts.map(q => q.join(' ')).join(' ');
        at = pts[pts.length - 1];
      }
    }
    return out;
  }

  /* ================= where things are ================= */
  box(x) {
    if (!x) return null;
    const o = PtKid(x, 'off'), e = PtKid(x, 'ext'), co = PtKid(x, 'chOff'), ce = PtKid(x, 'chExt');
    if (!o || !e) return null;
    return { x: PtNum(o, 'x') / PX, y: PtNum(o, 'y') / PX, w: PtNum(e, 'cx') / PX, h: PtNum(e, 'cy') / PX, rot: PtNum(x, 'rot') / 60000, fh: /^(1|true)$/.test(x.getAttribute('flipH')), fv: /^(1|true)$/.test(x.getAttribute('flipV')),
      cx: PtNum(co, 'x') / PX, cy: PtNum(co, 'y') / PX, cw: PtNum(ce, 'cx') / PX, ch: PtNum(ce, 'cy') / PX };
  }
  static ph(sp) { return PtPath(PtKids(sp).find(e => /^nv/.test(e.localName)), 'nvPr', 'ph'); }
  static tree(doc) { return PtDeep(doc, 'spTree')[0]; }
  /** The same placeholder in the layout, and in the master. */
  above(sp, fam) {
    const ph = Pptx.ph(sp);
    if (!ph) return [];
    const type = ph.getAttribute('type') || 'obj', idx = ph.getAttribute('idx'), out = [];
    const same = { ctrTitle: 'title', subTitle: 'body', obj: 'body', tbl: 'body', chart: 'body', dgm: 'body', media: 'body', clipArt: 'body', pic: 'body' };
    const all = part => part ? PtDeep(Pptx.tree(this.xml(part)), 'ph').map(p => ({ p, sp: p.parentNode.parentNode.parentNode })) : [];
    const inLayout = fam.slide === fam.layout ? [] : all(fam.layout), t = same[type] || type;
    const hit = (idx !== null && inLayout.find(o => o.p.getAttribute('idx') === idx)) || inLayout.find(o => (o.p.getAttribute('type') || 'obj') === type) || inLayout.find(o => { const k = o.p.getAttribute('type') || 'obj'; return (same[k] || k) === t && t !== 'body'; });
    if (hit) out.push(hit.sp);
    const as = hit ? hit.p.getAttribute('type') || 'obj' : type, top = all(fam.master).find(o => (o.p.getAttribute('type') || 'obj') === (same[as] || as)) || all(fam.master).find(o => (o.p.getAttribute('type') || 'obj') === as);
    if (top) out.push(top.sp);
    return out;
  }

  /* ================= drawing a slide ================= */
  static CSS = `.ps{font-style:normal;position:relative;overflow:hidden;background:#fff;color:#000;font-kerning:normal;text-size-adjust:none;-webkit-text-size-adjust:none}
.ps *{box-sizing:border-box;margin:0;padding:0}
.ps-o{position:absolute}.ps-o>svg,.ps>svg{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.ps-t{position:absolute;inset:0;display:flex;flex-direction:column}
.ps-in{outline:none;flex:none;width:100%;white-space:pre-wrap;overflow-wrap:break-word;line-height:1.2}
.ps-p{display:block;min-height:1em}
.ps-p[data-bu]::before{content:attr(data-bu);display:inline-block;text-indent:0;white-space:pre;color:var(--bc);font-family:var(--bf);font-size:var(--bs);width:var(--bw)}
.ps table{border-collapse:collapse;table-layout:fixed;width:100%;height:100%}.ps td{overflow:hidden;position:relative}
.ps-im{position:absolute;overflow:hidden;inset:0}.ps-im img{position:absolute;max-width:none}
.ps-no{position:absolute;inset:0;display:grid;place-items:center;background:#8881;border:1px dashed #8886;color:#777;font:14px sans-serif;text-align:center}`;

  /**
   * One slide, as an element `w` by `h`. `things` lists what is on the slide itself,
   * in the order they are drawn, for the editor to work with.
   * @param words  '' placeholders say what to type, which only the editor wants
   */
  draw(slide, { hints = false } = {}) {
    const fam = this.family(slide), el = document.createElement('div'), xml = this.xml(slide);
    el.className = 'ps'; el.style.cssText = `width:${this.w}px;height:${this.h}px;`;
    this.things = []; this.uid = 0; this.hints = hints; this.gid = `g${Math.random().toString(36).slice(2, 7)}`;
    const bg = [slide, fam.layout, fam.master].map(p => PtDeep(this.xml(p), 'bg')[0] && { p, e: PtDeep(this.xml(p), 'bg')[0] }).find(Boolean);
    if (bg) {
      const pr = PtKid(bg.e, 'bgPr'), ref = PtKid(bg.e, 'bgRef');
      const f = pr ? this.fill(PtKid(pr, ...Pptx.FILLS), fam, null, bg.p) : ref ? (s => s && this.fill(s.el, fam, s.ph, fam.theme) || (s?.ph && { c: s.ph }))(this.styled(bg.e, 'bgRef', 'fillStyleLst', fam)) : null;
      if (f?.url) el.append(Object.assign(document.createElement('div'), { className: 'ps-im', innerHTML: `<img alt="" src="${f.url}" style="width:100%;height:100%;object-fit:cover">` }));
      else if (f) el.append(this.svg(this.w, this.h, `M0 0H${this.w}V${this.h}H0Z`, f, null));
    }
    const hide = p => /^(0|false)$/.test(this.xml(p)?.documentElement.getAttribute('showMasterSp'));
    const flat = { x: 0, y: 0, sx: 1, sy: 1 };
    if (!hide(slide)) {
      if (!hide(fam.layout)) this.level(Pptx.tree(this.xml(fam.master)), fam.master, fam, el, flat, false);
      this.level(Pptx.tree(this.xml(fam.layout)), fam.layout, fam, el, flat, false);
    }
    this.level(Pptx.tree(xml), slide, fam, el, flat, true);
    return el;
  }
  level(tree, part, fam, host, map, mine, group) {
    for (let e of PtKids(tree, 'sp', 'pic', 'graphicFrame', 'grpSp', 'cxnSp', 'AlternateContent')) {
      if (e.localName === 'AlternateContent') {
        const f = PtKid(e, 'Fallback'), c = PtKid(e, 'Choice');
        e = PtKid(f, 'pic', 'sp', 'grpSp', 'graphicFrame') || PtKid(c, 'sp', 'pic', 'graphicFrame', 'grpSp', 'cxnSp');
        if (!e) continue;
      }
      if (!mine && Pptx.ph(e)) continue;
      if (/^(1|true)$/.test(PtPath(PtKids(e).find(k => /^nv/.test(k.localName)), 'cNvPr')?.getAttribute('hidden'))) continue;
      try { this.thing(e, part, fam, host, map, mine, group); } catch (err) { console.warn(err); }
    }
  }
  thing(e, part, fam, host, map, mine, group) {
    const pr = PtKid(e, 'spPr', 'grpSpPr'), up = mine ? this.above(e, fam) : [];
    let b = this.box(e.localName === 'graphicFrame' ? PtKid(e, 'xfrm') : PtKid(pr, 'xfrm'));
    for (const u of up) b ||= this.box(PtPath(u, 'spPr', 'xfrm'));
    if (!b) return;
    const x = (b.x - map.x) * map.sx, y = (b.y - map.y) * map.sy, w = b.w * map.sx, h = b.h * map.sy;
    const el = document.createElement('div');
    el.className = 'ps-o';
    el.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px;${b.rot ? `transform:rotate(${b.rot}deg);` : ''}`;
    host.append(el);
    const kind = e.localName, me = { e, el, part, kind, x: b.x, y: b.y, w: b.w, h: b.h, rot: b.rot, fh: b.fh, fv: b.fv, sx: map.sx, sy: map.sy, up, group };
    if (mine) { me.at = this.things.push(me) - 1; el.dataset.k = me.at; }
    const flip = b.fh || b.fv ? `transform:scale(${b.fh ? -1 : 1},${b.fv ? -1 : 1});` : '';
    if (kind === 'grpSp') {
      const cw = b.cw || b.w, ch = b.ch || b.h, inner = { x: b.cx, y: b.cy, sx: w / (cw || 1), sy: h / (ch || 1) };
      const g = this.fill(PtKid(pr, ...Pptx.FILLS), fam, null, part);
      if (flip) { const f = document.createElement('div'); f.style.cssText = `position:absolute;inset:0;${flip}`; el.append(f); this.level(e, part, fam, f, inner, mine, { me, fill: g }); }
      else this.level(e, part, fam, el, inner, mine, { me, fill: g });
      return;
    }
    if (kind === 'graphicFrame') return this.frame(e, part, fam, el, w, h, me);

    /* ---- what it looks like ---- */
    const chain = [pr, ...up.map(u => PtKid(u, 'spPr'))], style = PtKid(e, 'style');
    const say = (...n) => { for (const c of chain) { const k = PtKid(c, ...n); if (k) return k; } return null; };
    if (kind === 'pic') {
      const bf = PtKid(e, 'blipFill'), url = this.picture(PtRid(PtPath(bf, 'blip'), 'embed'), part), s = PtKid(bf, 'srcRect');
      if (url) {
        const [l, t, r, u] = ['l', 't', 'r', 'b'].map(k => PtNum(s, k) / 1e5), fw = 1 / Math.max(.01, 1 - l - r), fh = 1 / Math.max(.01, 1 - t - u), geo = PtKid(pr, 'prstGeom')?.getAttribute('prst'), alpha = PtDeep(PtPath(bf, 'blip'), 'alphaModFix')[0];
        const cut = geo === 'ellipse' ? 'border-radius:50%;' : /^round/.test(geo || '') ? `border-radius:${Math.min(w, h) * (PtNum(PtDeep(pr, 'gd')[0] && { getAttribute: () => PtDeep(pr, 'gd')[0].getAttribute('fmla').replace('val ', '') }, 'v', 16667) / 1e5)}px;` : geo && geo !== 'rect' ? `clip-path:path("${Pptx.outline(geo, w, h)}");` : '';
        el.insertAdjacentHTML('beforeend', `<div class="ps-im" style="${cut}${flip}${this.pictureCss(PtPath(bf, 'blip'))}${alpha ? `opacity:${PtNum(alpha, 'amt', 1e5) / 1e5};` : ''}"><img alt="" src="${url}" style="width:${fw * 100}%;height:${fh * 100}%;left:${-l * fw * 100}%;top:${-t * fh * 100}%"></div>`);
      } else el.insertAdjacentHTML('beforeend', '<div class="ps-no">Picture</div>');
    }
    const geo = say('prstGeom', 'custGeom'), prst = geo?.localName === 'prstGeom' ? geo.getAttribute('prst') : '', adj = {};
    for (const g of PtKids(PtKid(geo, 'avLst'), 'gd')) adj[g.getAttribute('name')] = +(g.getAttribute('fmla') || '').replace('val ', '');
    const open = Pptx.OPEN.test(prst), d = !geo ? `M0 0H${w}V${h}H0Z` : prst ? Pptx.outline(prst, w, h, adj) : Pptx.custom(geo, w, h) || `M0 0H${w}V${h}H0Z`;
    let fill = kind === 'pic' || open ? null : this.fill(say(...Pptx.FILLS), fam, null, part, group?.fill);
    if (fill === undefined && style) { const s = this.styled(style, 'fillRef', 'fillStyleLst', fam); fill = s && this.fill(s.el, fam, s.ph, part); }
    me.fill = fill;
    const line = this.line(say('ln'), style, fam, part);
    me.line = line;
    if (fill || line) {
      if (fill?.url) { el.insertAdjacentHTML('beforeend', `<div class="ps-im" style="${flip}clip-path:path('${d}')"><img alt="" src="${fill.url}" style="width:100%;height:100%;object-fit:cover"></div>`); }
      const s = this.svg(w, h, d, fill?.url ? null : fill, line, this.shadow(say('effectLst'), fam));
      if (flip) s.style.cssText += flip;
      el.append(s);
    }
    if (kind === 'sp') this.words(e, part, fam, el, w, h, me);
  }
  line(ln, style, fam, part) {
    let el = PtKid(ln, ...Pptx.FILLS), ph = null, w = PtNum(ln, 'w', 0);
    if (!el && style) { const s = this.styled(style, 'lnRef', 'lnStyleLst', fam); if (s) { el = PtKid(s.el, ...Pptx.FILLS); ph = s.ph; w ||= PtNum(s.el, 'w', 9525); } }
    const f = this.fill(el, fam, ph, part);
    if (!f) return null;
    const px = (w || 9525) / PX, dash = PtKid(ln, 'prstDash')?.getAttribute('val'), end = n => { const k = PtKid(ln, n), t = k?.getAttribute('type'); return t && t !== 'none' ? t : ''; };
    return { c: f.c || f.stops?.[0].c, w: px, dash: { dash: [4, 3], sysDash: [3, 1], dot: [1, 3], sysDot: [1, 1], lgDash: [8, 3], dashDot: [4, 3, 1, 3], lgDashDot: [8, 3, 1, 3], sysDashDot: [3, 1, 1, 1], lgDashDotDot: [8, 3, 1, 3, 1, 3], sysDashDotDot: [3, 1, 1, 1, 1, 1] }[dash], dashed: dash, head: end('headEnd'), tail: end('tailEnd') };
  }
  shadow(e, fam) {
    const s = PtKid(e, 'outerShdw'), c = s && this.color(s, fam);
    if (!c) return '';
    const d = PtNum(s, 'dist') / PX, a = PtNum(s, 'dir') / 60000 * Math.PI / 180;
    return `filter:drop-shadow(${(d * Math.cos(a)).toFixed(1)}px ${(d * Math.sin(a)).toFixed(1)}px ${(PtNum(s, 'blurRad') / PX / 2).toFixed(1)}px ${Pptx.css(c)});`;
  }
  svg(w, h, d, fill, line, extra = '') {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), id = `${this.gid}${this.uid++}`;
    let defs = '', paint = fill ? Pptx.css(fill.c) : 'none';
    if (fill?.stops) {
      const st = fill.stops.map(q => `<stop offset="${q.at}%" stop-color="${q.c.hex}" stop-opacity="${q.c.a}"/>`).join(''), a = fill.ang * Math.PI / 180, x = Math.cos(a) / 2, y = Math.sin(a) / 2;
      defs += fill.round ? `<radialGradient id="${id}" r="0.75">${st}</radialGradient>` : `<linearGradient id="${id}" x1="${.5 - x}" y1="${.5 - y}" x2="${.5 + x}" y2="${.5 + y}">${st}</linearGradient>`;
      paint = `url(#${id})`;
    }
    let ends = '';
    if (line) for (const [k, at] of [['head', 'start'], ['tail', 'end']]) if (line[k]) {
      const shape = { oval: '<circle cx="5" cy="5" r="4"/>', diamond: '<path d="M5 0L10 5L5 10L0 5Z"/>', arrow: `<path d="M1 1L9 5L1 9" fill="none" stroke="${line.c.hex}" stroke-width="2"/>`, stealth: '<path d="M0 0L10 5L0 10L3 5Z"/>' }[line[k]] || '<path d="M0 0L10 5L0 10Z"/>';
      defs += `<marker id="${id}${k}" viewBox="0 0 10 10" refX="${/oval|diamond/.test(line[k]) ? 5 : 8}" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse" fill="${line.c.hex}">${shape}</marker>`;
      ends += ` marker-${at}="url(#${id}${k})"`;
    }
    s.setAttribute('viewBox', `0 0 ${Math.max(w, 1)} ${Math.max(h, 1)}`); s.setAttribute('preserveAspectRatio', 'none');
    // A level or upright line has no height or no width, and a picture without either is not drawn at all.
    s.style.cssText = `${w < 1 ? 'min-width:1px;' : ''}${h < 1 ? 'min-height:1px;' : ''}${extra}`;
    s.innerHTML = `${defs ? `<defs>${defs}</defs>` : ''}<path d="${d}" fill="${paint}" fill-rule="evenodd" stroke="${line ? Pptx.css(line.c) : 'none'}"${line ? ` stroke-width="${line.w}"${line.dash ? ` stroke-dasharray="${line.dash.map(n => n * line.w).join(' ')}"` : ''}` : ''}${ends}/>`;
    return s;
  }

  /* ================= letters ================= */
  /** Everything that says how a paragraph at this level looks, the nearest first. */
  says(e, fam, up, lvl, own) {
    const at = lst => PtKid(lst, `lvl${lvl + 1}pPr`), list = [own, at(PtPath(e, 'txBody', 'lstStyle'))];
    for (const u of up) list.push(at(PtPath(u, 'txBody', 'lstStyle')));
    const ph = Pptx.ph(e) || (up[0] && Pptx.ph(up[0])), t = ph?.getAttribute('type') || (ph ? 'obj' : ''), tx = PtDeep(this.xml(fam.master), 'txStyles')[0];
    const kind = /^(title|ctrTitle)$/.test(t) ? 'titleStyle' : t && !/^(dt|ftr|sldNum|hdr)$/.test(t) ? 'bodyStyle' : 'otherStyle';
    if (ph) list.push(at(PtKid(tx, kind)));
    list.push(at(PtDeep(this.xml('ppt/presentation.xml'), 'defaultTextStyle')[0]));
    return list.filter(Boolean);
  }
  static of(list, name) { for (const e of list) { const v = e?.getAttribute(name); if (v !== null && v !== undefined) return v; } return null; }
  static kid(list, ...names) { for (const e of list) { const k = PtKid(e, ...names); if (k) return k; } return null; }

  face(name, fam) {
    if (!name) return '';
    if (/^\+m[jn]-/.test(name)) { const f = PtPath(fam.themeXml?.documentElement, 'themeElements', 'fontScheme', name[2] === 'j' ? 'majorFont' : 'minorFont'); name = PtKid(f, { lt: 'latin', ea: 'ea', cs: 'cs' }[name.slice(4)] || 'latin')?.getAttribute('typeface') || ''; }
    return name;
  }
  static family(name) {
    if (!name) return DocHtml.FONTS.sans.css;
    const k = DocHtml.fontKey(name), light = /light/i.test(name);
    return `${`"${name.replace(/["\\]/g, '')}"`}, ${DocHtml.FONTS[k || (/roman|serif|georgia|book|garamond|minion|palatino/i.test(name) ? 'serif' : /^(aptos|gill|century gothic|segoe|trebuchet|candara|corbel|open|lato|mont|source|noto)/i.test(name) ? 'calibri' : 'sans')].css}`;
  }
  /** Letters: { sz, b, i, u, strike, color, font, up, link }. `rs` is the nearest first. */
  look(rs, fam, base) {
    const o = n => Pptx.of(rs, n), on = v => /^(1|true)$/.test(v || ''), f = Pptx.kid(rs, 'solidFill', 'gradFill', 'noFill'), own = rs.find(r => PtKid(r, 'solidFill', 'gradFill', 'noFill')), link = Pptx.kid(rs.slice(0, 1), 'hlinkClick');
    let c = f && this.fill(f, fam);
    c = c?.c || c?.stops?.[0].c || null;
    if (base && (!own || rs.indexOf(own) >= base.after)) c = base.c || c;
    if (link) { const s = PtKid(PtPath(fam.themeXml?.documentElement, 'themeElements', 'clrScheme'), 'hlink'); c = (s && this.color(s, fam)) || c; }
    const u = o('u'), st = o('strike'), hi = Pptx.kid(rs, 'highlight');
    return { sz: +(o('sz') || 1800) / 100, b: on(o('b')), i: on(o('i')), u: (u && u !== 'none') || Boolean(link), s: Boolean(st && st !== 'noStrike'), c, hi: hi && this.color(hi, fam), font: this.face(Pptx.kid(rs, 'latin')?.getAttribute('typeface'), fam) || this.face('+mn-lt', fam), up: +(o('baseline') || 0) / 1000, caps: o('cap') === 'all', small: o('cap') === 'small', gap: +(o('spc') || 0) / 100, link: Boolean(link), ...this.flair(rs, fam) };
  }
  /** What makes letters stand out: an edge, two colours, a shadow, a glow. */
  flair(rs, fam) {
    const f = Pptx.kid(rs, ...Pptx.FILLS), g = f && /^(gradFill|noFill)$/.test(f.localName) ? this.fill(f, fam) : undefined, out = {}, ln = Pptx.kid(rs, 'ln'), fx = Pptx.kid(rs, 'effectLst');
    if (g === null) out.hollow = true; else if (g?.stops?.length > 1) out.blend = `linear-gradient(${(g.ang + 90) % 360}deg,${g.stops.map(s => `${Pptx.css(s.c)} ${s.at}%`).join(',')})`;
    if (ln) { const l = this.line(ln, null, fam); if (l?.c) out.edge = { w: Math.max(.5, l.w), c: l.c }; }
    if (fx) {
      const s = PtKid(fx, 'outerShdw'), sc = s && this.color(s, fam), w = PtKid(fx, 'glow'), wc = w && this.color(w, fam), px = v => +(v / PX).toFixed(1);
      if (sc) { const a = PtNum(s, 'dir') / 60000 * Math.PI / 180, d = PtNum(s, 'dist'); out.shade = [px(d * Math.cos(a)), px(d * Math.sin(a)), px(PtNum(s, 'blurRad') / 2), Pptx.css(sc)]; }
      if (wc) out.glow = [px(PtNum(w, 'rad')), Pptx.css(wc)];
    }
    return out;
  }
  static flairCss(k) {
    let s = '';
    if (k.edge) s += `-webkit-text-stroke:${k.edge.w.toFixed(2)}px ${Pptx.css(k.edge.c)};paint-order:stroke fill;`;
    if (k.blend) s += `background:${k.blend};-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;`; else if (k.hollow) s += '-webkit-text-fill-color:transparent;';
    // A shadow of clear letters would show through them, so theirs is thrown by the finished picture.
    if (k.blend || k.hollow) { const f = [k.shade && `drop-shadow(${k.shade[0]}px ${k.shade[1]}px ${k.shade[2]}px ${k.shade[3]})`, k.glow && `drop-shadow(0 0 ${(k.glow[0] / 2).toFixed(1)}px ${k.glow[1]})`].filter(Boolean); if (f.length) s += `filter:${f.join(' ')};`; }
    else { const f = [k.shade && `${k.shade[0]}px ${k.shade[1]}px ${k.shade[2]}px ${k.shade[3]}`, ...(k.glow ? [.35, .7, 1].map(n => `0 0 ${(k.glow[0] * n).toFixed(1)}px ${k.glow[1]}`) : [])].filter(Boolean); if (f.length) s += `text-shadow:${f.join(',')};`; }
    return s;
  }
  static lookCss(k, scale = 1) {
    const px = k.sz * 96 / 72 * scale * (k.up ? .66 : 1);
    return `font-size:${+px.toFixed(2)}px;font-family:${Pptx.family(k.font).replace(/"/g, "'")};${k.b ? 'font-weight:700;' : 'font-weight:400;'}${k.i ? 'font-style:italic;' : ''}${k.u || k.s ? `text-decoration:${k.u ? 'underline' : ''}${k.s ? ' line-through' : ''};` : ''}${k.c ? `color:${Pptx.css(k.c)};` : ''}${k.hi ? `background:${Pptx.css(k.hi)};` : ''}${k.up ? `vertical-align:${k.up > 0 ? 'super' : 'sub'};` : ''}${k.caps ? 'text-transform:uppercase;' : k.small ? 'font-variant-caps:small-caps;' : ''}${k.edge || k.blend || k.hollow || k.shade || k.glow ? Pptx.flairCss(k) : ''}${k.gap ? `letter-spacing:${(k.gap * 96 / 72).toFixed(2)}px;` : ''}`;
  }
  static WING = { '§': '▪', 'ü': '✓', 'Ø': '➢', 'v': '❖', 'q': '❑', 'l': '●', 'n': '■', 'u': '◆', 'o': '□', 'à': '→', 'Ÿ': '•', 'w': '⬥', 'F': '☞', 'J': '☺', '\uF0A7': '▪', '\uF0FC': '✓', '\uF0D8': '➢', '\uF0B7': '•', '\uF076': '❖', '\uF071': '❑', '\uF06C': '●', '\uF06E': '■', '\uF075': '◆', '\uF0E0': '→', '·': '•' };
  static count(kind, n) {
    const abc = (n, a) => { let s = ''; while (n > 0) { n--; s = String.fromCharCode(a + n % 26) + s; n = Math.floor(n / 26); } return s; };
    const rom = n => [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']].reduce((s, [v, t]) => { while (n >= v) { s += t; n -= v; } return s; }, '');
    const v = /^alphaLc/.test(kind) ? abc(n, 97) : /^alphaUc/.test(kind) ? abc(n, 65) : /^romanLc/.test(kind) ? rom(n).toLowerCase() : /^romanUc/.test(kind) ? rom(n) : String(n);
    return /ParenBoth$/.test(kind) ? `(${v})` : /ParenR$/.test(kind) ? `${v})` : /Plain$/.test(kind) ? v : `${v}.`;
  }

  /** The words in a shape or a table cell, with the marks the editor needs to put them back. */
  para(body, e, fam, up, base, scale = 1, squeeze = 0) {
    let html = '';
    const nums = {};
    PtKids(body, 'p').forEach((p, i) => {
      const own = PtKid(p, 'pPr'), lvl = PtNum(own, 'lvl'), ps = base?.says ? [own, ...base.says(lvl)].filter(Boolean) : this.says(e, fam, up, lvl, own), defs = ps.map(q => PtKid(q, 'defRPr')).filter(Boolean), px = v => +v / PX;
      const algn = Pptx.of(ps, 'algn') || 'l', mar = px(Pptx.of(ps, 'marL') || 0), ind = px(Pptx.of(ps, 'indent') || 0), rtl = /^(1|true)$/.test(Pptx.of(ps, 'rtl') || '');
      const all = r => [PtKid(r, 'rPr'), ...defs].filter(Boolean), look = r => this.look(all(r), fam, base?.c ? { c: base.c, after: PtKid(r, 'rPr') ? 1 : 0 } : null);
      const runs = PtKids(p, 'r', 'br', 'fld'), endLook = this.look([PtKid(p, 'endParaRPr'), ...defs].filter(Boolean), fam, base?.c ? { c: base.c, after: PtKid(p, 'endParaRPr') ? 1 : 0 } : null), first = runs.find(r => r.localName !== 'br'), lead = first ? look(first) : endLook;
      const gap = (n, sz) => { const s = Pptx.kid(ps, n); return s ? PtKid(s, 'spcPts') ? PtNum(PtKid(s, 'spcPts'), 'val') / 100 * 96 / 72 : PtNum(PtKid(s, 'spcPct'), 'val') / 1e5 * sz * 96 / 72 * 1.2 : 0; };
      const ls = Pptx.kid(ps, 'lnSpc'), lh = !ls ? 1.2 * (1 - squeeze) : PtKid(ls, 'spcPts') ? `${PtNum(PtKid(ls, 'spcPts'), 'val') / 100 * 96 / 72}px` : 1.2 * Math.max(.3, PtNum(PtKid(ls, 'spcPct'), 'val', 1e5) / 1e5 - squeeze);
      /* a bullet, or a number */
      const bu = ps.map(q => PtKid(q, 'buNone', 'buChar', 'buAutoNum', 'buBlip')).find(Boolean), has = runs.some(r => r.localName !== 'br' && PtKid(r, 't')?.textContent);
      let mark = '';
      if (bu && bu.localName !== 'buNone') {
        if (bu.localName === 'buAutoNum') { const k = bu.getAttribute('type') || 'arabicPeriod', key = `${lvl}${k}`; nums[key] = has ? (nums[key] || PtNum(bu, 'startAt', 1) - 1) + 1 : nums[key] || 0; mark = Pptx.count(k, nums[key] || 1); }
        else { const c = bu.getAttribute('char') || '•', f = Pptx.kid(ps, 'buFont')?.getAttribute('typeface') || ''; mark = bu.localName === 'buBlip' ? '•' : /wingding|symbol|webding/i.test(f) || c >= '\uE000' ? Pptx.WING[c] || '•' : c; }
        for (const k in nums) if (parseInt(k) > lvl || (bu.localName !== 'buAutoNum' && parseInt(k) === lvl)) delete nums[k];
      } else if (has) for (const k in nums) if (parseInt(k) >= lvl) delete nums[k];
      const bc = Pptx.kid(ps, 'buClr'), bz = Pptx.kid(ps, 'buSzPct'), hang = ind < 0 ? -ind : lead.sz * 1.4;
      const inner = runs.map((r, j) => {
        if (r.localName === 'br') return `<br data-r="${i}.${j}">`;
        const t = PtKid(r, 't')?.textContent ?? '';
        const k = look(r);
        return `<span data-r="${i}.${j}"${r.localName === 'fld' ? ` contenteditable="false" data-f="${r.getAttribute('type') || ''}"` : ''} style="${Pptx.lookCss(k, scale)}">${esc(r.localName === 'fld' && r.getAttribute('type') === 'slidenum' ? String(this.slides.indexOf(this.now || '') + 1 || t) : t)}</span>`;
      }).join('');
      // The line takes only its height and its face from the first word: anything else would be handed on to every word in it.
      const tall = Pptx.lookCss({ ...lead, edge: null, blend: null, hollow: false, shade: null, glow: null, gap: 0, caps: false, small: false }, scale);
      html += `<div class="ps-p" data-p="${i}" data-l="${lvl}"${mark && (has || this.hints) ? ` data-bu="${esc(mark)}"` : ''} style="${tall}text-align:${{ l: 'left', r: 'right', ctr: 'center', just: 'justify', dist: 'justify' }[algn] || 'left'};line-height:${lh};padding-left:${mar}px;text-indent:${ind}px;margin-top:${i ? (gap('spcBef', lead.sz) * scale).toFixed(1) : 0}px;margin-bottom:${(gap('spcAft', lead.sz) * scale).toFixed(1)}px;${rtl ? 'direction:rtl;' : ''}text-decoration:none;background:none;${mark ? `--bw:${hang}px;--bc:${bc ? Pptx.css(this.color(bc, fam)) : 'inherit'};--bf:${/^[\d(A-Za-z]/.test(mark) ? 'inherit' : 'sans-serif'};--bs:${bz ? PtNum(bz, 'val') / 1e5 : 1}em;` : ''}">${inner || '<br>'}</div>`;
    });
    return html;
  }
  words(e, part, fam, el, w, h, me) {
    const body = PtKid(e, 'txBody');
    const bp = [PtKid(body, 'bodyPr'), ...me.up.map(u => PtPath(u, 'txBody', 'bodyPr'))].filter(Boolean), o = (n, d) => { const v = Pptx.of(bp, n); return v === null ? d : v; };
    const inset = ['tIns', 'rIns', 'bIns', 'lIns'].map((n, i) => +o(n, i % 2 ? 91440 : 45720) / PX), anchor = o('anchor', 't'), fit = Pptx.kid(bp, 'normAutofit', 'spAutoFit', 'noAutofit');
    // An arrow keeps its words off its points.
    const geo = PtPath(e, 'spPr', 'prstGeom'), arrow = /^(chevron|homePlate)$/.exec(geo?.getAttribute('prst') || '')?.[0];
    if (arrow) { const gd = PtDeep(geo, 'gd')[0]?.getAttribute('fmla'), cut = Math.min(w, Math.min(w, h) * (gd ? +gd.replace('val ', '') : 50000) / 1e5); if (arrow === 'homePlate') inset[1] += cut / 2; else if (w > cut * 2) { inset[1] += cut; inset[3] += cut; } }
    const scale = fit?.localName === 'normAutofit' ? PtNum(fit, 'fontScale', 100000) / 1e5 : 1, squeeze = fit?.localName === 'normAutofit' ? PtNum(fit, 'lnSpcReduction') / 1e5 : 0;
    const ref = PtPath(e, 'style', 'fontRef'), c = ref && this.color(ref, fam), ph = Pptx.ph(e), empty = !body || !PtDeep(body, 't').some(t => t.textContent);
    me.fit = fit?.localName || ''; me.scale = scale; me.canType = true; me.empty = empty; me.ph = ph?.getAttribute('type') || (ph ? 'obj' : '');
    if (!body && !this.hints) return;
    const t = document.createElement('div'), vert = o('vert', 'horz'), wrap = o('wrap', 'square') !== 'none';
    t.className = 'ps-t';
    t.style.cssText = `padding:${inset.map(n => `${n.toFixed(1)}px`).join(' ')};justify-content:${{ ctr: 'center', b: 'flex-end' }[anchor] || 'flex-start'};${/^(vert|eaVert)$/.test(vert) ? 'writing-mode:vertical-rl;' : vert === 'vert270' ? 'writing-mode:vertical-rl;rotate:180deg;' : ''}${wrap ? '' : 'align-items:center;'}`;
    const html = body ? this.para(body, e, fam, me.up, c ? { c } : null, scale, squeeze) : '<div class="ps-p" data-p="0"><br></div>';
    const hint = this.hints && empty && ph && !/^(dt|ftr|sldNum)$/.test(me.ph) ? /itle/.test(me.ph) ? me.ph === 'subTitle' ? 'Tap to add a subtitle' : 'Tap to add a title' : me.ph === 'pic' ? 'Tap to add a picture' : 'Tap to add text' : '';
    const cols = Math.min(16, +o('numCol', 1)), many = cols > 1 ? `column-count:${cols};column-gap:${(+o('spcCol', 0) / PX).toFixed(1)}px;${me.fit === 'spAutoFit' ? '' : 'height:100%;column-fill:auto;'}` : ''; me.cols = cols;
    t.innerHTML = `<div class="ps-in"${wrap ? many ? ` style="${many}"` : '' : ' style="width:auto;white-space:pre"'}${hint ? ` data-hint="${hint}"` : ''}>${html}</div>`;
    el.append(t);
    me.in = t.firstElementChild;
  }

  /* ================= tables, charts, drawings ================= */
  frame(e, part, fam, el, w, h, me) {
    const data = PtPath(e, 'graphic', 'graphicData'), tbl = PtKid(data, 'tbl');
    if (tbl) return this.table(tbl, e, part, fam, el, w, h, me);
    const ch = PtDeep(data, 'chart')[0], to = ch && this.rels(part).get(PtRid(ch, 'id'))?.target;
    if (to && this.parts.has(to)) { me.what = 'chart'; el.innerHTML = this.chart(to, fam, w, h) || '<div class="ps-no">Chart</div>'; return; }
    const dg = PtDeep(data, 'relIds')[0];
    if (dg) {
      me.what = 'drawing';
      const dd = this.rels(part).get(PtRid(dg, 'dm'))?.target, id = dd && PtDeep(this.xml(dd), 'dataModelExt')[0]?.getAttribute('relId'), draw = (id && this.rels(part).get(id)?.target) || this.linked(part, 'diagramDrawing');
      if (draw && this.parts.has(draw)) { const keep = this.things; this.level(Pptx.tree(this.xml(draw)), draw, fam, el, { x: 0, y: 0, sx: 1, sy: 1 }, false); this.things = keep; return; }
    }
    const pic = PtDeep(data, 'pic')[0], url = pic && this.picture(PtRid(PtDeep(pic, 'blip')[0], 'embed'), part);
    el.innerHTML = url ? `<div class="ps-im"><img alt="" src="${url}" style="width:100%;height:100%"></div>` : `<div class="ps-no">${dg ? 'Drawing' : 'Object'}</div>`;
  }

  table(tbl, e, part, fam, el, w, h, me) {
    const pr = PtKid(tbl, 'tblPr'), on = n => /^(1|true)$/.test(pr?.getAttribute(n) || ''), id = PtKid(pr, 'tableStyleId')?.textContent.trim();
    const cols = PtKids(PtKid(tbl, 'tblGrid'), 'gridCol').map(c => PtNum(c, 'w')), sum = cols.reduce((a, b) => a + b, 0) || 1, rows = PtKids(tbl, 'tr'), tallest = rows.reduce((a, r) => a + PtNum(r, 'h'), 0) || 1;
    const styles = this.xml('ppt/tableStyles.xml'), st = id && PtDeep(styles, 'tblStyle').find(s => s.getAttribute('styleId') === id);
    const area = (r, c) => { const a = []; if (r === 0 && on('firstRow')) a.push('firstRow'); if (r === rows.length - 1 && on('lastRow')) a.push('lastRow'); if (c === 0 && on('firstCol')) a.push('firstCol'); if (c === cols.length - 1 && on('lastCol')) a.push('lastCol'); const n = r - (on('firstRow') ? 1 : 0); if (on('bandRow') && n >= 0) a.push(n % 2 ? 'band2H' : 'band1H'); a.push('wholeTbl'); return a; };
    let html = `<table><colgroup>${cols.map(c => `<col style="width:${c / sum * 100}%">`).join('')}</colgroup><tbody>`;
    me.kind = 'table'; me.cells = [];
    rows.forEach((tr, r) => {
      html += `<tr style="height:${PtNum(tr, 'h') / tallest * h}px">`;
      let c = 0;
      PtKids(tr, 'tc').forEach((tc, at) => {
        const col = c++;
        if (/^(1|true)$/.test(tc.getAttribute('hMerge') || '') || /^(1|true)$/.test(tc.getAttribute('vMerge') || '')) return;
        const tp = PtKid(tc, 'tcPr'), as = st ? area(r, col).map(n => PtKid(st, n)).filter(Boolean) : [];
        let fill = this.fill(PtKid(tp, ...Pptx.FILLS), fam, null, part);
        if (fill === undefined) for (const s of as) { const f = PtPath(s, 'tcStyle', 'fill'), g = f && this.fill(PtKid(f, ...Pptx.FILLS), fam, null, part), rf = PtPath(s, 'tcStyle', 'fillRef'); if (f || rf) { fill = f ? g : { c: this.color(rf, fam) }; break; } }
        const edge = (n, m, inner) => {
          const own = PtKid(tp, n); if (own && PtKid(own, ...Pptx.FILLS)) { const l = this.line(own, null, fam, part); return l?.c ? `${Math.max(1, l.w)}px solid ${Pptx.css(l.c)}` : 'none'; }
          for (const s of as) { const b = PtPath(s, 'tcStyle', 'tcBdr'), k = PtKid(b, m) || (s.localName === 'wholeTbl' && inner ? PtKid(b, inner) : null), l = k && (PtKid(k, 'ln') ? this.line(PtKid(k, 'ln'), null, fam, part) : (q => q?.ph && { w: 1, c: q.ph })(this.styled(k, 'lnRef', 'lnStyleLst', fam))); if (l?.c) return `${Math.max(1, l.w)}px solid ${Pptx.css(l.c)}`; }
          return 'none';
        };
        const top = edge('lnT', 'top', r && 'insideH'), bot = edge('lnB', 'bottom', r < rows.length - 1 && 'insideH'), lef = edge('lnL', 'left', col && 'insideV'), rig = edge('lnR', 'right', col < cols.length - 1 && 'insideV');
        const tx = as.map(s => PtKid(s, 'tcTxStyle')).filter(Boolean), tc1 = tx.map(t => this.color(t, fam) || this.color(PtKid(t, 'fontRef'), fam)).find(Boolean), bold = tx.map(t => t.getAttribute('b')).find(Boolean) === 'on';
        const defs = lvl => { const d = PtDeep(this.xml('ppt/presentation.xml'), 'defaultTextStyle')[0], l = PtKid(d, `lvl${lvl + 1}pPr`); if (!bold) return [l]; const x = document.implementation.createDocument(PtNS.a, 'a:lvl', null), q = x.createElementNS(PtNS.a, 'a:defRPr'); q.setAttribute('b', '1'); x.documentElement.append(q); return [x.documentElement, l]; };
        const m = (n, d) => (PtNum(tp, n, d) / PX).toFixed(1), body = PtKid(tc, 'txBody');
        const span = PtNum(tc, 'gridSpan', 1), down = PtNum(tc, 'rowSpan', 1), n = me.cells.push({ tc, body, r, c: col }) - 1;
        html += `<td data-cell="${n}"${span > 1 ? ` colspan="${span}"` : ''}${down > 1 ? ` rowspan="${down}"` : ''} style="${fill?.c ? `background:${Pptx.css(fill.c)};` : fill?.stops ? `background:${Pptx.css(fill.stops[0].c)};` : ''}border-top:${top};border-bottom:${bot};border-left:${lef};border-right:${rig};padding:${m('marT', 45720)}px ${m('marR', 91440)}px ${m('marB', 45720)}px ${m('marL', 91440)}px;vertical-align:${{ ctr: 'middle', b: 'bottom' }[tp?.getAttribute('anchor')] || 'top'}"><div class="ps-in">${body ? this.para(body, e, fam, [], { c: tc1, says: defs }) : ''}</div></td>`;
      });
      html += '</tr>';
    });
    el.innerHTML = `${html}</tbody></table>`;
  }

  /** The usual charts, from the numbers the file keeps beside each one. */
  chart(part, fam, w, h) {
    const x = this.xml(part), mine = /fychart\d*\.xml$/.test(part) && DocChart.fromWord(x.documentElement); if (mine && !mine.cut) return DeckArt.svg(this, mine.o, fam, w, h);
    const ink = this.color(this.frag(this.xml('ppt/presentation.xml'), '<a:solidFill><a:schemeClr val="tx1"/></a:solidFill>'), fam)?.hex || '#595959', plot = PtDeep(x, 'plotArea')[0], kind = PtKids(plot).find(e => /Chart$/.test(e.localName));
    if (!kind) return '';
    const all = PtKids(plot).filter(e => /Chart$/.test(e.localName)), type = kind.localName, pie = /pie|doughnut/i.test(type), vals = e => { const out = []; for (const p of PtDeep(e, 'pt')) out[PtNum(p, 'idx')] = PtKid(p, 'v')?.textContent ?? ''; return out; };
    const pal = i => this.color({ firstElementChild: (() => { const d = document.implementation.createDocument(PtNS.a, 'a:x', null), s = d.createElementNS(PtNS.a, 'a:schemeClr'); s.setAttribute('val', `accent${i % 6 + 1}`); d.documentElement.append(s); return d.documentElement.firstElementChild; })() }, fam)?.hex || '#4472c4';
    const paint = (sp, i) => { const f = this.fill(PtKid(sp, ...Pptx.FILLS), fam, null, part), l = PtKid(sp, 'ln'), g = l && this.fill(PtKid(l, ...Pptx.FILLS), fam, null, part); return (f?.c || f?.stops?.[0].c || g?.c)?.hex || pal(i); };
    const sers = all.flatMap(k => PtKids(k, 'ser').map(s => ({ s, k: k.localName })));
    const rows = sers.map(({ s, k }, i) => ({ k, name: vals(PtKid(s, 'tx')).join('') || PtDeep(PtKid(s, 'tx'), 'v')[0]?.textContent || '', c: paint(PtKid(s, 'spPr'), i), v: vals(PtKid(s, 'val', 'yVal')).map(Number), cat: vals(PtKid(s, 'cat', 'xVal')), pts: PtKids(s, 'dPt') }));
    const cats = rows[0]?.cat.length ? rows[0].cat : (rows[0]?.v || []).map((_, i) => String(i + 1)), T = PtDeep(PtKid(PtDeep(x, 'chart')[0], 'title'), 't').map(t => t.textContent).join('') || (rows.length === 1 && PtKid(PtDeep(x, 'chart')[0], 'title') ? rows[0].name : ''), fs = Math.max(9, Math.min(16, h / 22));
    if (!rows.length) return '';
    const e = s => esc(String(s)), text = (x, y, s, a = 'middle', z = fs) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${a}" font-size="${z}" fill="${ink}" fill-opacity=".8">${e(s)}</text>`;
    let g = '', top = T ? fs * 2.4 : fs * .8; const names = pie ? cats : rows.map(r => r.name), leg = PtDeep(x, 'legend')[0] && names.some(Boolean), foot = leg ? fs * 2 : fs * .6;
    if (T) g += text(w / 2, fs * 1.7, T, 'middle', fs * 1.35);
    if (pie) {
      const v = rows[0].v.map(n => Math.max(0, n || 0)), sum = v.reduce((a, b) => a + b, 0) || 1, r = Math.min(w, h - top - foot) / 2 * .92, cx = w / 2, cy = top + (h - top - foot) / 2; let a = -Math.PI / 2;
      v.forEach((n, i) => { const b = a + n / sum * Math.PI * 2, c = rows[0].pts.find(p => PtNum(PtKid(p, 'idx'), 'val') === i), f = c ? paint(PtKid(c, 'spPr'), i) : pal(i); g += n >= sum ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${f}"/>` : `<path d="M${cx} ${cy}L${cx + r * Math.cos(a)} ${cy + r * Math.sin(a)}A${r} ${r} 0 ${b - a > Math.PI ? 1 : 0} 1 ${cx + r * Math.cos(b)} ${cy + r * Math.sin(b)}Z" fill="${f}" stroke="#fff"/>`; a = b; });
      if (/doughnut/i.test(type)) g += `<circle cx="${cx}" cy="${cy}" r="${r * .55}" fill="#fff"/>`;
    } else {
      const stack = /stacked/i.test(PtKid(kind, 'grouping')?.getAttribute('val') || ''), side = PtKid(kind, 'barDir')?.getAttribute('val') === 'bar', n = Math.max(1, cats.length), tot = stack ? cats.map((_, i) => rows.reduce((a, r) => a + (r.v[i] || 0), 0)) : rows.flatMap(r => r.v.filter(z => !isNaN(z)));
      const hi = Math.max(0, ...tot), lo = Math.min(0, ...tot), raw = (hi - lo || 1) / 5, p = 10 ** Math.floor(Math.log10(raw)), step = [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= raw) || raw, mx = Math.ceil(hi / step) * step || step, mn = Math.floor(lo / step) * step;
      const L = side ? Math.min(w * .3, fs * .56 * Math.max(...cats.map(c => String(c).length)) + 14) : fs * .6 * Math.max(String(mx).length, 3) + 10, R = w - fs, B = h - foot - fs * 1.7, W = R - L, H = B - top;
      const at = v => side ? L + (v - mn) / (mx - mn) * W : B - (v - mn) / (mx - mn) * H;
      for (let v = mn; v <= mx + step / 9; v += step) { const q = at(v), s = +v.toFixed(6); g += side ? `<path d="M${q} ${top}V${B}" stroke="${ink}" stroke-opacity=".17"/>${text(q, B + fs * 1.3, s)}` : `<path d="M${L} ${q}H${R}" stroke="${ink}" stroke-opacity=".17"/>${text(L - 5, q + fs * .35, s, 'end')}`; }
      const cell = (side ? H : W) / n, every = Math.ceil(n / Math.max(1, Math.floor(W / (fs * 4))));
      cats.forEach((c, i) => { if (side) g += text(L - 5, top + cell * (n - i - .5) + fs * .35, c, 'end'); else if (i % every === 0) g += text(L + cell * (i + .5), B + fs * 1.3, String(c).slice(0, Math.max(4, Math.floor(cell * every / fs / .5)))); });
      const bars = rows.filter(r => /bar/i.test(r.k)), sum = cats.map(() => 0);
      rows.forEach((r, k) => {
        if (/bar/i.test(r.k)) {
          const bi = bars.indexOf(r), bw = cell * .7 / (stack ? 1 : bars.length);
          r.v.forEach((v, i) => { if (isNaN(v)) return; const from = stack ? sum[i] : 0, a = at(from), b = at(from + v), o = cell * .15 + (stack ? 0 : bi * bw); if (stack) sum[i] += v; g += side ? `<rect x="${Math.min(a, b)}" y="${top + cell * (n - 1 - i) + o}" width="${Math.abs(b - a)}" height="${bw * .94}" fill="${r.c}"/>` : `<rect x="${L + cell * i + o}" y="${Math.min(a, b)}" width="${bw * .94}" height="${Math.abs(b - a)}" fill="${r.c}"/>`; });
        } else {
          const pts = r.v.map((v, i) => isNaN(v) ? null : [L + cell * (i + .5), at(v)]).filter(Boolean);
          if (/area/i.test(r.k) && pts.length) g += `<path d="M${pts[0][0]} ${at(0)}L${pts.map(q => q.join(' ')).join('L')}L${pts[pts.length - 1][0]} ${at(0)}Z" fill="${r.c}" opacity=".75"/>`;
          else if (/scatter|bubble/i.test(r.k)) g += pts.map(q => `<circle cx="${q[0]}" cy="${q[1]}" r="4" fill="${r.c}"/>`).join('');
          else g += `<path d="M${pts.map(q => q.join(' ')).join('L')}" fill="none" stroke="${r.c}" stroke-width="2.5" stroke-linejoin="round"/>`;
        }
      });
    }
    if (leg) { const each = names.map(s => String(s).slice(0, 18)), wide = each.reduce((a, s) => a + s.length * fs * .55 + fs * 2.2, 0); let lx = Math.max(4, (w - wide) / 2); each.forEach((s, i) => { g += `<rect x="${lx}" y="${h - fs * 1.35}" width="${fs * .8}" height="${fs * .8}" fill="${pie ? pal(i) : rows[i].c}"/>${text(lx + fs * 1.1, h - fs * .6, s, 'start')}`; lx += s.length * fs * .55 + fs * 2.2; }); }
    return `<svg viewBox="0 0 ${w} ${h}" style="font-family:sans-serif">${g}</svg>`;
  }
}

/* The look of a slide, told to the page once. */
Pptx.tell = () => { if ($('#pptx-css')) return; const s = document.createElement('style'); s.id = 'pptx-css'; s.textContent = Pptx.CSS; document.head.append(s); };
