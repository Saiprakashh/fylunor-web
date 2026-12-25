/* Fylunor — print centre.
 *
 * What a web app can and cannot do about printing, stated plainly because the
 * difference decides the whole design:
 *
 *   CAN — decide what goes on each sheet. Page ranges, several pages per sheet,
 *         paper size, orientation and margins are all just a new PDF laid out
 *         differently, built here with pdf-lib. Nothing is rasterised: pages are
 *         embedded as objects, so text stays text and vectors stay sharp.
 *   CANNOT — drive the printer. Copies, duplex, tray, colour mode and which
 *         device to use live in the operating system's print dialog, and no
 *         page can set them. Paper size and orientation are a HINT the dialog
 *         may override.
 *
 * So this builds the document and hands it to the print dialog. It does not
 * pretend to own settings it cannot reach, and the screen says which are the
 * dialog's job.
 */

/* Points, at 72 per inch — the unit PDF pages are measured in. */
const PAPER_SIZES = {
  a4:     { label: 'A4',     w: 595.28, h: 841.89 },
  letter: { label: 'Letter', w: 612,    h: 792    },
  legal:  { label: 'Legal',  w: 612,    h: 1008   },
  a5:     { label: 'A5',     w: 419.53, h: 595.28 },
  dl:     { label: 'Envelope', w: 311.81, h: 623.62, own: true }      // 11 x 22 cm; for a document of its own, not to print others onto
};

const PER_SHEET = [
  { value: 1, label: '1', detail: 'One page per sheet' },
  { value: 2, label: '2', detail: 'Two per sheet' },
  { value: 4, label: '4', detail: 'Four per sheet' },
  { value: 6, label: '6', detail: 'Six per sheet' }
];

const Printing = {
  /** Rows and columns for N pages on a sheet, given its shape. */
  grid(perSheet, landscape) {
    const shapes = {
      1: [1, 1],
      2: landscape ? [1, 2] : [2, 1],   // [rows, cols]
      4: [2, 2],
      6: landscape ? [2, 3] : [3, 2]
    };
    return shapes[perSheet] || [1, 1];
  },

  /**
   * Lay a PDF out for printing and return the new document.
   *
   * `pages` is the same range syntax the Export Centre uses. Everything here is
   * pdf-lib: source pages are embedded, not re-rendered, so nothing loses
   * quality and no canvas is involved.
   */
  async layout(bytes, {
    pages = 'all', perSheet = 1, paper = 'a4', orientation = 'portrait', margin = 18
  } = {}) {
    const { PDFDocument } = PdfOps.lib;
    /* Embedding a page leaves its annotations behind, which is where marks and
       form answers are kept: they are drawn into the page first. */
    const src = await PDFDocument.load((await PdfMark.flatten(bytes)).bytes);

    const idx = ExportCentre.parseRange(pages, src.getPageCount());
    const wanted = idx || src.getPageIndices();
    if (!wanted.length) throw new Error('That range selects no pages');

    const size = PAPER_SIZES[paper] || PAPER_SIZES.a4;
    const landscape = orientation === 'landscape';
    const sheetW = landscape ? size.h : size.w;
    const sheetH = landscape ? size.w : size.h;

    const out = await PDFDocument.create();
    /* Embedding ignores a page's own turn, so a page scanned sideways came out
       sideways: each is stood up the way it is seen. */
    const from = wanted.map(i => src.getPage(i));
    const seen = from.map(p => {
      const { x, y, width: w, height: h } = p.getCropBox(), { turn, w: vw, h: vh } = PdfMark.view(p);
      const m = turn === 90 ? [0, -1, 1, 0, -y, x + w] : turn === 180 ? [-1, 0, 0, -1, x + w, y + h] : turn === 270 ? [0, 1, -1, 0, y + h, -x] : [1, 0, 0, 1, -x, -y];
      return { width: vw, height: vh, m, box: { left: x, bottom: y, right: x + w, top: y + h } };
    });
    const embedded = await out.embedPages(from, seen.map(s => s.box), seen.map(s => s.m));

    const [rows, cols] = this.grid(Number(perSheet) || 1, landscape);
    const perPage = rows * cols;
    const cellW = (sheetW - margin * 2) / cols;
    const cellH = (sheetH - margin * 2) / rows;

    for (let i = 0; i < embedded.length; i += perPage) {
      const sheet = out.addPage([sheetW, sheetH]);
      for (let j = 0; j < perPage && i + j < embedded.length; j++) {
        const page = seen[i + j];
        const r = Math.floor(j / cols);
        const c = j % cols;

        // Fit inside the cell without distorting, then centre what is left over.
        const scale = Math.min(cellW / page.width, cellH / page.height);
        const w = page.width * scale;
        const h = page.height * scale;
        const x = margin + c * cellW + (cellW - w) / 2;
        // PDF's origin is bottom-left, so the first row is the TOP row.
        const y = sheetH - margin - (r + 1) * cellH + (cellH - h) / 2;

        sheet.drawPage(embedded[i + j], { x, y, xScale: scale, yScale: scale });
      }
    }

    return {
      blob: new Blob([await out.save()], { type: 'application/pdf' }),
      sheets: out.getPageCount(),
      sourcePages: wanted.length,
      paper: size.label,
      orientation
    };
  },

  /**
   * Hand a PDF to the print dialog.
   *
   * A hidden iframe is tried first because it keeps the user in the app. Not
   * every browser will print a PDF that way — some refuse to load a PDF in an
   * iframe at all — so a failure opens the file in a tab instead, which always
   * works and lets them press print there. Either way the OS dialog is what
   * actually prints; nothing here can bypass or preset it.
   */
  async send(blob, name = 'Fylunor') {
    if (await printNative(blob, name)) return { method: 'phone' };
    const url = URL.createObjectURL(blob);

    const cleanup = frame => {
      setTimeout(() => {
        try { frame?.remove(); } catch { /* already gone */ }
        URL.revokeObjectURL(url);
      }, 60000);       // the dialog is modal; revoking early kills the job
    };

    try {
      const frame = document.createElement('iframe');
      frame.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;opacity:0;border:0';
      frame.src = url;
      document.body.appendChild(frame);

      await new Promise((resolve, reject) => {
        frame.addEventListener('load', resolve, { once: true });
        frame.addEventListener('error', reject, { once: true });
        setTimeout(() => reject(new Error('the preview did not load')), 6000);
      });

      // Throws in browsers that will not give script access to a PDF frame.
      frame.contentWindow.focus();
      frame.contentWindow.print();
      cleanup(frame);
      return { method: 'iframe' };
    } catch {
      const win = window.open(url, '_blank');
      if (!win) {
        URL.revokeObjectURL(url);
        throw new Error('the browser blocked the print window — allow pop-ups, or download it and print from there');
      }
      cleanup(null);
      return { method: 'tab' };
    }
  }
};
