/* Fylunor — the fonts a document can be written in, besides the phone's own.
 *
 * Each is a set of three faces that belong together, one for Latin letters, one
 * for Hindi and one for Telugu, under a single name. So one tap changes a page
 * that mixes all three, and nobody has to know which font has which letters.
 *
 * Every phone has different fonts, so these come with the app and the page looks
 * the same on all of them. They are only read when a document uses them.
 *
 * On screen the browser puts the three together. In a PDF the Latin face goes in
 * whole, as real letters; Hindi and Telugu are drawn, as they always were, but
 * now in the face that matches. Made by tool/make-fonts.py.
 */
const DocFonts = {
  AT: 'vendor/fonts/doc/',
  /* The faces there are: r regular, b bold, i italic, z both. `+` is a heavy
     face that is its own bold. What is missing is leaned or thickened. A script
     written as '=name' is the one that belongs to that other style. */
  OWN: {
    calibri:  { la: 'rbiz', hi: 'rb', te: 'rb' },
    cambria:  { la: 'rbiz', hi: 'rb', te: 'r' },
    georgia:  { la: 'rbiz', hi: 'rb', te: 'rb' },
    garamond: { la: 'rbiz', hi: 'r',  te: 'r' },
    poppins:  { la: 'rbiz', hi: 'rb', te: 'rb' },
    comic:    { la: 'rbiz', hi: 'rb', te: 'rb' },
    hand:     { la: 'rb',   hi: 'rb', te: 'r' },
    script:   { la: 'r',    hi: 'rb', te: 'r' },
    playfair: { la: 'rbiz', hi: 'r+', te: 'r+' },
    oswald:   { la: 'rb',   hi: 'rb', te: 'r+' },
    montserrat:   { la: 'rbiz', hi: 'rb', te: 'r' },
    opensans:     { la: 'rbiz', hi: 'rb', te: 'rb' },
    roboto:       { la: 'rbiz', hi: 'rb', te: 'r' },
    lato:         { la: 'rbiz', hi: 'rb', te: 'r' },
    raleway:      { la: 'rbiz', hi: 'rb', te: '=opensans' },
    nunito:       { la: 'rbiz', hi: 'rb', te: '=calibri' },
    quicksand:    { la: 'rb',   hi: 'rb', te: '=poppins' },
    josefin:      { la: 'rbiz', hi: 'rb', te: '=montserrat' },
    lora:         { la: 'rbiz', hi: 'rb', te: 'r' },
    merriweather: { la: 'rbiz', hi: 'rb', te: 'r' },
    baskerville:  { la: 'rbiz', hi: 'rb', te: 'r' },
    crimson:      { la: 'rbiz', hi: 'rb', te: 'r' },
    slab:         { la: 'rbiz', hi: 'rb', te: 'r' },
    cinzel:       { la: 'rb',   hi: 'rb', te: '=playfair' },
    bebas:        { la: 'r+',   hi: 'rb', te: 'r' },
    lobster:      { la: 'r+',   hi: 'r+', te: 'r+' },
    dancing:      { la: 'rb',   hi: 'rb', te: '=script' },
    caveat:       { la: 'rb',   hi: '=hand', te: 'r' },
    typewriter:   { la: 'rbiz', hi: 'rb', te: '=opensans' },
    fredoka:      { la: 'rb',   hi: '=comic', te: '=comic' },
    jetbrains:    { la: 'rb',   hi: '=typewriter', te: '=opensans' },
    firacode:     { la: 'rb',   hi: '=typewriter', te: '=opensans' },
    sourcecode:   { la: 'rb',   hi: '=typewriter', te: '=opensans' },
    robotomono:   { la: 'rb',   hi: '=typewriter', te: '=opensans' },
    plexmono:     { la: 'rb',   hi: '=typewriter', te: '=opensans' },
    inconsolata:  { la: 'rb',   hi: '=typewriter', te: '=opensans' },
    spacemono:    { la: 'rb',   hi: '=typewriter', te: '=opensans' },
    anonymous:    { la: 'rb',   hi: '=typewriter', te: '=opensans' },
    atkinson:     { la: 'rbiz', hi: '=opensans', te: '=opensans' }
  },
  /** Every face: { k, kind, f, url, type, rule } where rule is all of its @font-face but the file. */
  *each(only = null) {
    for (const [k, sets] of Object.entries(this.OWN)) {
      if (only && !only(k)) continue;
      for (const kind of ['la', 'hi', 'te']) {
        const at = sets[kind][0] === '=' ? sets[kind].slice(1) : k, faces = this.OWN[at][kind], type = kind === 'la' ? 'ttf' : 'woff2';
        for (const f of faces.replace('+', '')) yield { k, kind, f, type, url: `${this.AT}${at}-${kind}-${f}.${type}`,
          rule: `font-family:"Fy ${k}${kind === 'la' ? '' : ` ${kind}`}";font-weight:${faces.includes('+') ? '400 700' : /[bz]/.test(f) ? 700 : 400};font-style:${/[iz]/.test(f) ? 'italic' : 'normal'};unicode-range:${this.RANGE[kind]}` };
      }
    }
  },
  RANGE: {
    la: 'U+0020-007E, U+00A0-00FF, U+0152-0153, U+0160-0161, U+0178, U+017D-017E, U+0192, U+02C6, U+02DC, U+2013-2014, U+2018-201A, U+201C-201E, U+2020-2022, U+2026, U+2030, U+2039-203A, U+20AC, U+20B9, U+2122',
    hi: 'U+0900-097F, U+200C-200D, U+25CC, U+A8E0-A8FF, U+20B9',
    te: 'U+0951-0952, U+0964-0965, U+0C00-0C7F, U+200C-200D, U+25CC'
  },
  /** Told to the browser once. It fetches a face when a page first needs it. */
  tell() {
    let css = '';
    for (const x of this.each()) css += `@font-face{${x.rule};src:url("${x.url}");font-display:swap}`;
    const s = document.createElement('style'); s.id = 'doc-fonts'; s.textContent = css; document.head.append(s);
  },

  /** Waits until a style can be drawn, for the letters that are in `text`. */
  async ready(k, text) {
    const want = `a\u20B9${/[\u0900-\u097F]/.test(text) ? '\u0915' : ''}${/[\u0C00-\u0C7F]/.test(text) ? '\u0C15' : ''}`;
    await Promise.all(['400', '700', 'italic 400', 'italic 700'].map(w => document.fonts.load(`${w} 20px ${DocHtml.FONTS[k].css}`, want)));
  },

  /* ---------- into a PDF ----------
     The letters a PDF can name for itself, in the order of their numbers. */
  HIGH: '\u20AC\u0000\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u0000\u017D\u0000\u0000\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u0000\u017E\u0178',
  code(ch) {
    const n = ch.charCodeAt(0);
    return n < 128 || (n > 159 && n < 256) ? n : ch === '\u0000' ? -1 : this.HIGH.indexOf(ch) + (this.HIGH.includes(ch) ? 128 : 0);
  },
  files: new Map(),

  /** One face, read far enough to know how wide each letter is. */
  file(k, f) {
    const key = `${k}-la-${f}`;
    if (!this.files.has(key)) this.files.set(key, (async () => {
      const res = await fetch(`${this.AT}${key}.ttf`);
      if (!res.ok) throw new Error(`No font ${key}`);
      const bytes = new Uint8Array(await res.arrayBuffer()), d = new DataView(bytes.buffer), at = {};
      for (let i = 0; i < d.getUint16(4); i++) { const p = 12 + i * 16; at[String.fromCharCode(...bytes.subarray(p, p + 4))] = d.getUint32(p + 8); }
      const em = d.getUint16(at.head + 18), box = [36, 38, 40, 42].map(o => Math.round(d.getInt16(at.head + o) / em * 1000)), many = d.getUint16(at.hhea + 34);
      let map = 0;
      for (let i = 0; i < d.getUint16(at.cmap + 2); i++) { const o = at.cmap + d.getUint32(at.cmap + 8 + i * 8); if (d.getUint16(o) === 4) map = o; }
      const seg = d.getUint16(map + 6);
      const glyph = c => {
        for (let i = 0; i < seg; i += 2) {
          if (c > d.getUint16(map + 14 + i)) continue;
          const first = d.getUint16(map + 16 + seg + i), by = d.getUint16(map + 16 + seg * 2 + i), o = map + 16 + seg * 3 + i, far = d.getUint16(o);
          if (c < first) return 0;
          const g = far ? d.getUint16(o + far + (c - first) * 2) : c;
          return g && (g + by) & 65535;
        }
        return 0;
      };
      const wide = Array(256).fill(0), has = new Set();
      for (let c = 32; c < 256; c++) {
        const ch = c > 127 && c < 160 ? this.HIGH[c - 128] : String.fromCharCode(c), g = c === 127 || ch === '\u0000' ? 0 : glyph(ch.charCodeAt(0));
        if (g) { has.add(ch); wide[c] = Math.round(d.getUint16(at.hmtx + Math.min(g, many - 1) * 4) / em * 1000); }
      }
      return { key, bytes, wide, has, box, up: Math.round(d.getInt16(at.hhea + 4) / em * 1000), down: Math.round(d.getInt16(at.hhea + 6) / em * 1000) };
    })().catch(err => { this.files.delete(key); throw err; }));
    return this.files.get(key);
  },

  /** The four a style needs: regular, bold, italic and both. */
  async pdf(doc, k) {
    const has = this.OWN[k].la, refs = {};
    return Promise.all(['r', 'b', 'i', 'z'].map(async (f, n) => {
      const use = has.includes(f) ? f : n & 1 && has.includes('b') ? 'b' : 'r', face = await this.file(k, use);
      return {
        own: true, face, thick: Boolean(n & 1) && !/[bz]/.test(use) && !has.includes('+'), lean: n > 1 && !/[iz]/.test(use),
        widthOfTextAtSize: (t, size) => [...t].reduce((w, ch) => w + (face.wide[this.code(ch)] || 0), 0) * size / 1000,
        ref: () => refs[use] ||= this.embed(doc, face)
      };
    }));
  },

  embed(doc, f) {
    const c = doc.context, name = `Fy${f.key.replace(/-la-/, '-')}`;
    return c.register(c.obj({
      Type: 'Font', Subtype: 'TrueType', BaseFont: name, FirstChar: 32, LastChar: 255, Widths: f.wide.slice(32), Encoding: 'WinAnsiEncoding',
      FontDescriptor: c.register(c.obj({
        Type: 'FontDescriptor', FontName: name, Flags: 32, FontBBox: f.box, ItalicAngle: /[iz]$/.test(f.key) ? -12 : 0, Ascent: f.up, Descent: f.down, CapHeight: 700, StemV: 80,
        FontFile2: c.register(c.flateStream(f.bytes, { Length1: f.bytes.length }))
      }))
    }));
  },

  pages: new WeakMap(),
  write(page, font, text, x, y, size, colour) {
    const L = PdfOps.lib, ref = font.ref();
    if (!this.pages.has(page)) this.pages.set(page, new Map());
    const keys = this.pages.get(page);
    if (!keys.has(ref)) keys.set(ref, page.node.newFontDictionary('Own', ref));
    const code = [...text].map(ch => this.code(ch).toString(16).padStart(2, '0')).join(''), { red, green, blue } = colour;
    page.pushOperators(L.pushGraphicsState(), L.beginText(), L.setFillingRgbColor(red, green, blue),
      ...(font.thick ? [L.setStrokingRgbColor(red, green, blue), L.setLineWidth(size * .03), L.setTextRenderingMode(L.TextRenderingMode.FillAndOutline)] : []),
      L.setFontAndSize(keys.get(ref), size), L.setTextMatrix(1, 0, font.lean ? .25 : 0, 1, x, y), L.showText(L.PDFHexString.of(code)), L.endText(), L.popGraphicsState());
  }
};
DocFonts.tell();
