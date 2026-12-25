/* Fylunor — words you can find and copy, behind words that are drawn.
 *
 * The PDF's built-in fonts hold Latin letters only, so Hindi, Telugu and the
 * rupee sign are drawn by the phone and placed as pictures. A picture cannot be
 * searched, copied or read aloud. So the same words are written in the same
 * place in a font whose every letter is blank, in ink that does not print.
 *
 * It is the way a scanned page is made searchable, and every PDF reader knows
 * it. What is seen, and what is printed, does not change at all.
 */
const PdfWords = {
  /* A font of one empty letter. Made for this app, so it is nobody else's. */
  BLANK: 'AAEAAAAKAIAAAwAgT1MvMkVxQ8IAAAEoAAAAYGNtYXAADABGAAABkAAAACxnbHlmAAAAAAAAAcQAAAABaGVhZCQVDOAAAACsAAAANmhoZWEDhgD8AAAA5AAAACRobXR4AfQAAAAAAYgAAAAGbG9jYQAAAAAAAAG8AAAABm1heHAAAwACAAABCAAAACBuYW1lQ42PBQAAAcgAAAB4cG9zdABVAAAAAAJAAAAAJgABAAAAAQAAP7TbRF8PPPUAAwPoAAAAAOJ/ZgAAAAAA4n9mAAAAAAAAAAAAAAAAAwACAAAAAAAAAAEAAAOE/wYAAAH0AAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAEAAAACAAAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAwH0AZAABQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAPz8/PwAAAAAAAAOE/wYAAAOEAPoAAAAAAAAAAAAAAAAAAAAgAAAB9AAAAAAAAAAAAAIAAAADAAAAFAADAAEAAAAUAAQAGAAAAAIAAgAAAAD//wAA//8AAQAAAAAAAAAAAAAAAAAAAAAABgBOAAEAAAAAAAEABwAAAAEAAAAAAAIABwAHAAEAAAAAAAYABwAAAAMAAQQJAAEADgAOAAMAAQQJAAIADgAcAAMAAQQJAAYADgAORnlXb3Jkc1JlZ3VsYXIARgB5AFcAbwByAGQAcwBSAGUAZwB1AGwAYQByAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAFEAAA==',
  made: new WeakMap(),

  font(doc) {
    let ref = this.made.get(doc);
    if (ref) return ref;
    const L = PdfOps.lib, c = doc.context, file = Uint8Array.from(atob(this.BLANK), x => x.charCodeAt(0));
    // Whatever the letter is, the blank is what stands for it.
    const gid = new Uint8Array(131072); for (let i = 1; i < gid.length; i += 2) gid[i] = 1;
    /* Letters go in under their own Unicode numbers, so what they mean is what
       they are. A range may not cross from one row of 256 to the next. Emoji lie
       past the last number there is room for, so they borrow the private rows. */
    const hex = n => n.toString(16).padStart(2, '0').toUpperCase(), rows = [];
    for (let i = 0; i < 256; i++) {
      if (i >= 0xD8 && i < 0xE0) continue;
      const e = i - 0xE0, to = e >= 0 && e < this.EMOJI ? hex(0xD83C + (e >> 2)) + hex(0xDC + (e & 3)) + '00' : `${hex(i)}00`;
      rows.push(`<${hex(i)}00> <${hex(i)}FF> <${to}>`);
    }
    let ranges = ''; for (let i = 0; i < rows.length; i += 62) ranges += `${rows.slice(i, i + 62).length} beginbfrange\n${rows.slice(i, i + 62).join('\n')}\nendbfrange\n`;
    const map = `/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n${ranges}endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`;
    const look = c.register(c.obj({
      Type: 'FontDescriptor', FontName: 'FyWords', Flags: 4, FontBBox: [0, -250, 500, 900], ItalicAngle: 0, Ascent: 900, Descent: -250, CapHeight: 900, StemV: 80,
      FontFile2: c.register(c.flateStream(file, { Length1: file.length }))
    }));
    const inner = c.register(c.obj({
      Type: 'Font', Subtype: 'CIDFontType2', BaseFont: 'FyWords', CIDSystemInfo: { Registry: L.PDFString.of('Adobe'), Ordering: L.PDFString.of('Identity'), Supplement: 0 },
      FontDescriptor: look, DW: 500, W: this.marks(), CIDToGIDMap: c.register(c.flateStream(gid))
    }));
    ref = c.register(c.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: 'FyWords', Encoding: 'Identity-H', DescendantFonts: [inner], ToUnicode: c.register(c.flateStream(map)) }));
    this.made.set(doc, ref);
    return ref;
  },

  EMOJI: 11,                                      // rows of 256, from U+1F000
  /* A vowel sign or a joiner sits on the letter before it and takes no room.
     Readers know that, and put a space where the sums do not agree. */
  MARK: /^[\p{Mn}\p{Me}\p{Cf}]$/u,
  marks() {
    if (!this.zero) {
      const w = []; let from = -1;
      for (let i = 0; i <= 65535; i++) {
        const m = i < 0xD800 && this.MARK.test(String.fromCharCode(i));
        if (m && from < 0) from = i;
        if (!m && from >= 0) { w.push(from, i - 1, 0); from = -1; }
        if (i === 0xD800) i = 0xF8FF;
      }
      this.zero = w;
    }
    return this.zero;
  },

  /** `text` with its baseline at x, y, taking up exactly `width`. */
  put(doc, page, text, x, y, size, width) {
    if (!text || !(width > 0)) return;
    const L = PdfOps.lib;
    let key = this.pages.get(page);
    if (!key) this.pages.set(page, key = page.node.newFontDictionary('Words', this.font(doc)));
    let code = '', wide = 0;
    for (const ch of text) {
      let n = ch.codePointAt(0);
      if (n > 65535) n = n >= 0x1F000 && n < 0x1F000 + this.EMOJI * 256 ? n - 0x1F000 + 0xE000 : 0xFFFD;
      code += n.toString(16).padStart(4, '0');
      if (!this.MARK.test(ch)) wide++;
    }
    page.pushOperators(L.pushGraphicsState(), L.beginText(), L.setTextRenderingMode(L.TextRenderingMode.Invisible), L.setFontAndSize(key, size),
      L.setCharacterSqueeze(wide ? width / (wide * size * .5) * 100 : 100), L.setTextMatrix(1, 0, 0, 1, x, y), L.showText(L.PDFHexString.of(code)), L.endText(), L.popGraphicsState());
  },
  pages: new WeakMap()
};
