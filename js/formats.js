/* Fylunor — reading the formats the app did not previously open (§4).
 *
 * Word (in js/docxread.js, and js/docold.js for .doc), Excel (in js/xlsxread.js), ODT, ODS, ODP and RTF, and text,
 * Markdown and web pages (in js/doctext.js). Each is converted to what Fylunor already edits — a
 * document is HTML, a spreadsheet is CSV, a presentation is slides — so nothing
 * downstream learns a new format, and the existing editors, exporters and
 * search all work on the result without change.
 *
 * WHAT THIS DOES NOT CLAIM. These are readers, not round-trip converters. An
 * ODT opened here keeps its text, headings, lists, tables and basic emphasis;
 * it does not keep the original styling, and saving does not write ODT back.
 * That is said plainly on import rather than discovered later, because a person
 * who thinks they are editing their .odt in place will overwrite the real thing
 * somewhere else.
 *
 * HEIC AND TIFF ARE DELIBERATELY ABSENT. Neither decodes in a browser or an
 * Android WebView without shipping a codec of several hundred kilobytes, and
 * §4's instruction for a format that cannot be opened is to preserve the
 * original, say why, and offer what is possible — which is what happens. A
 * pretend importer that produced a grey rectangle would be worse than an honest
 * refusal.
 */

const ODF_MAIN = 'content.xml';

const Formats = {
  /* Extension → what this app would turn it into. Anything absent is simply not
     one of ours, and is imported and stored untouched. */
  READABLE: {
    docx: 'doc', docm: 'doc', dotx: 'doc', odt: 'doc', xlsx: 'sheet', xlsm: 'sheet', xltx: 'sheet', ods: 'sheet', odp: 'deck', rtf: 'doc', fodt: 'doc',
    ppt: 'deck', pps: 'deck', pot: 'deck', otp: 'deck', xls: 'sheet', xlt: 'sheet', ots: 'sheet', fods: 'sheet', ott: 'doc', epub: 'doc', eml: 'doc', msg: 'doc', fb2: 'doc', mht: 'doc', mhtml: 'doc',
    xlsb: 'sheet', dbf: 'sheet', ofx: 'sheet', qfx: 'sheet', qif: 'sheet', mobi: 'doc', azw: 'doc', azw3: 'doc', prc: 'doc', ipynb: 'doc',
    doc: 'doc', dot: 'doc', txt: 'doc', text: 'doc', md: 'doc', markdown: 'doc', html: 'doc', htm: 'doc'
  },

  /* Files edited as they are, with no copy made. */
  NATIVE: /\.(pptx|pptm|ppsx|potx)$/i,
  /** A PowerPoint file by what is in it, whatever its name: the list at the end of a zip names every part. */
  async isDeck(b) {
    if (!(b instanceof Blob) || b.size < 200) return false; const say = async x => new TextDecoder('latin1').decode(await x.arrayBuffer());
    return (await say(b.slice(0, 2))) === 'PK' && (await say(b.slice(-2e6))).includes('ppt/presentation.xml');
  },
  PLAIN: /\.(json|jsonl|geojson|webmanifest|xml|xsd|xsl|rss|gpx|kml|plist|opml|ya?ml|toml|ini|cfg|conf|env|log|srt|vtt|sbv|lrc|vcf|ics|js|mjs|ts|jsx|tsx|css|scss|less|py|java|kt|c|cc|cpp|h|hpp|cs|php|rb|go|rs|swift|dart|lua|r|sql|sh|bat|cmd|ps1|tex|bib|nfo|asc|diff|patch|properties|gradle|m3u8?|pls|url|reg)$/i,

  /* Files nothing here can read. Kept whole and never opened in an editor,
     which would show the bytes as text and could save over them. */
  KEPT: { pages: 'This is an Apple Pages file. In Pages, export it as Word, and bring that in.', numbers: 'This is an Apple Numbers file. In Numbers, export it as Excel, and bring that in.',
          key: 'This is an Apple Keynote file. In Keynote, export it as PowerPoint, and bring that in.',
          zip: 'This is many files packed into one. Look inside to open them.', rar: 'RAR files cannot be unpacked here. Ask for a ZIP file, or unpack it with another app first.', '7z': 'This is many files packed into one. Look inside to open them.', xz: 'This is a packed file. Look inside to open it.', txz: 'This is many files packed into one. Look inside to open them.', bz2: 'This is a packed file. Look inside to open it.', tbz2: 'This is many files packed into one. Look inside to open them.', tbz: 'This is many files packed into one. Look inside to open them.',
          gz: 'This is a packed file. Look inside to open it.', tgz: 'This is many files packed into one. Look inside to open them.', tar: 'This is many files packed into one. Look inside to open them.', cbz: 'This is a comic: many pictures packed into one. Look inside to open them.', dat: 'Nobody can tell what this kind of file is from its name. Ask whoever sent it for the usual kind, such as PDF or Word.',
          kfx: 'This is a book for the Kindle app only. It opens there.', accdb: 'This is an Access database. In Access, export the table to Excel, and bring that in.', mdb: 'This is an Access database. In Access, export the table to Excel, and bring that in.', dwg: 'This is an AutoCAD drawing. In AutoCAD, export it as PDF, and bring that in.', cdr: 'This is a CorelDRAW file. In CorelDRAW, export it as PDF, and bring that in.', indd: 'This is an InDesign file. In InDesign, export it as PDF, and bring that in.', vsdx: 'This is a Visio drawing. In Visio, save it as PDF, and bring that in.', mpp: 'This is a Microsoft Project file. In Project, save it as PDF or Excel, and bring that in.', djvu: 'This is a DjVu scan. Turn it into PDF first, and bring that in.',
          exe: 'This is a program for Windows. It is kept as it came.', apk: 'This is an Android app. It is kept as it came.', one: 'This is a OneNote file. In OneNote, export it as PDF or Word, and bring that in.', pub: 'This is a Publisher file. In Publisher, save it as PDF, and bring that in.' },
  why(name) { return this.KEPT[this.ext(name)] || (OpenFile.GOOGLE.test(name) ? 'This is only a link to a file in Google Drive. Open it there, download it as Word, Excel or PDF, and bring that in.' : OpenFile.PART.test(name) ? 'This download was never finished. Download it again, then bring it in.' : OpenFile.MEDIA.test(name) ? 'Kept as it came. You can play it here.' : '') || 'This is not a kind of document that can be edited here. It is kept exactly as it came, and you can share it or save it to the phone.'; },

  /**
   * A Word file brought in before Fylunor could read one was filed as a
   * document. Opening it now makes the copy it should have had.
   * @returns true when the file was not one the document editor can show
   */
  async adopt(rec, content) {
    if (!(content instanceof Blob)) return false;
    const h = new Uint8Array(await content.slice(0, 4).arrayBuffer());
    if (!(h[0] === 0x50 && h[1] === 0x4B && h[2] === 3) && !(h[0] === 0xD0 && h[1] === 0xCF)) return false;
    const ext = this.ext(rec.name);
    let copy = null, note = this.why(rec.name);
    if (this.canRead(rec.name) && !rec.vault) {
      try {
        const out = await this.read(new File([content], rec.name));
        note = out.note;
        copy = await Storage.save({ name: rec.name.replace(/\.[^.]+$/, ''), kind: out.kind, bucket: 'recent', folderId: rec.folderId || null, props: out.page ? { page: out.page } : {} }, out.content);
      } catch (err) { note = err.message || note; }
    }
    const kept = await Storage.save({ ...rec, props: { ...(rec.props || {}), preservedOriginal: true, convertedTo: copy?.id, format: ext, why: copy ? '' : note } }, content);
    await Workspace.reload(); App.refresh();
    if (copy) Sheets.imported([{ name: rec.name, note, id: copy.id }], 1); else Sheets.preservedOriginal(kept);
    return true;
  },

  canRead(name) {
    return Boolean(this.READABLE[(String(name).split('.').pop() || '').toLowerCase()]);
  },

  ext(name) { return (String(name).split('.').pop() || '').toLowerCase(); },

  /**
   * Read a file into { kind, content, note }.
   *
   * `note` is the sentence shown to the person afterwards. It always says what
   * was kept and what was not.
   */
  async read(file) {
    Unzip.mended = false; const out = await this._read(file);
    if (Unzip.mended) { Unzip.mended = false; out.note = `This file was damaged, so only what could be saved is here. ${out.note}`; }
    return out;
  },
  async _read(file) {
    let ext = this.ext(file.name);
    if (ext === 'xlsb') return XlsbRead.read(file);
    if (ext === 'dbf') return OpenMore.dbf(file);
    if (/^(ofx|qfx|qif)$/.test(ext)) return OpenMore.bank(file);
    if (ext === 'ipynb') return OpenMore.notebook(file);
    if (/^(mobi|azw3?|prc)$/.test(ext)) return OpenMore.kindle(file);
    if (/^(ppt|pps|pot)$/.test(ext)) return PptOld.read(file);
    if (/^xl[st]$/.test(ext)) return XlsOld.read(file);
    if (ext === 'epub') return EpubRead.read(file);
    if (/^(eml|mht|mhtml)$/.test(ext)) return EmlRead.read(file);
    if (ext === 'msg') return MsgRead.read(file);
    if (ext === 'fb2') return Fb2Read.read(file);
    if (/^dot?c?$/.test(ext)) {
      // The name says old Word. Plenty of programs put something else inside it.
      const h = new Uint8Array(await file.slice(0, 5).arrayBuffer()), s = String.fromCharCode(...h);
      if (DocOld.is(h)) return DocOld.read(file);
      ext = s.startsWith('PK') ? 'docx' : s.startsWith('{\\rtf') ? 'rtf' : 'txt';
      if (ext === 'txt') return DocText.read(new File([file], 'x.txt'));
    }
    if (DocText.EXT.test(ext)) return DocText.read(file);
    if (ext === 'rtf') return RtfRead.read(file);
    if (/^(odt|ott|fodt)$/.test(ext)) return OdtRead.read(file);
    if (/^(ods|ots|fods)$/.test(ext)) return OdsRead.read(file);
    if (/^(docx|docm|dotx)$/.test(ext)) return DocxRead.read(file);
    if (/^xl(sx|sm|tx)$/.test(ext)) return XlsxRead.read(file);

    const xml = await Unzip.text(file, ODF_MAIN);
    if (!xml) {
      throw new Error(Unzip.canInflate
        ? 'That file could not be opened — it may be damaged, or not really an OpenDocument file.'
        : 'This device cannot decompress that file.');
    }
    return OdpRead.read(file, xml);
  },

  /* ---------- OpenDocument ----------
     ODF is XML, so it is parsed as XML. Reaching for regular expressions here
     would break on the first document containing a `<` in its text, and the
     browser already has a correct parser. */

  _doc(xml) {
    const d = new DOMParser().parseFromString(xml, 'application/xml');
    if (d.querySelector('parsererror')) throw new Error('That file’s contents could not be read.');
    return d;
  },

  /* ODF namespaces are declared per file and prefixes are conventional rather
     than guaranteed, so elements are matched on local name. */
  _find(root, local) {
    return [...root.getElementsByTagName('*')].filter(
      el => el.localName === local
    );
  }
};
