/* Fylunor — print centre.
 *
 * The paper sizes, and handing a PDF to the print window. What goes on each
 * sheet is js/printsheet.js.
 */

/* Points, at 72 per inch — the unit PDF pages are measured in. */
const PAPER_SIZES = {
  a4:     { label: 'A4',     w: 595.28, h: 841.89 },
  letter: { label: 'Letter', w: 612,    h: 792    },
  legal:  { label: 'Legal',  w: 612,    h: 1008   },
  a5:     { label: 'A5',     w: 419.53, h: 595.28 },
  dl:     { label: 'Envelope', w: 311.81, h: 623.62, own: true }      // 11 x 22 cm; for a document of its own, not to print others onto
};

const Printing = {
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
