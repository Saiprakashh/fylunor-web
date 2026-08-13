/* Fylunor — text destined for a PDF.
 *
 * pdf-lib's standard fonts are WinAnsi-encoded: they THROW on anything outside
 * Latin-1 — the rupee sign, every Indic and CJK script, and so on. That means a
 * single character in a client's name could fail an entire export. Embedding a
 * Unicode font would mean shipping a megabyte of TTF with the app, so instead
 * the common typographic characters are folded to ASCII equivalents and
 * whatever is still unencodable is dropped.
 *
 * Dropping a character is bad; failing the whole export because of one is
 * worse. The count is tracked so the user is told rather than left to discover
 * it in the finished document.
 */

const PdfText = {
  dropped: 0,

  // Curly quotes, dashes, ellipses and bullets have exact ASCII stand-ins.
  FOLD: [
    [/[‘’‚′]/g, "'"],
    [/[“”„″]/g, '"'],
    [/[‐-―]/g, '-'],
    [/…/g, '...'],
    [/ /g, ' '],
    [/•/g, '-']
  ],

  /* Anything NOT in this set is dropped: newline, tab, printable Latin-1, and
     the handful of extras WinAnsi maps into 0x80–0x9F. Built from a string so
     the escapes stay escapes. */
  KEEP: new RegExp(
    '[^\\n\\t\\u0020-\\u00FF' +
    '\\u20AC\\u0192\\u2020\\u2021\\u02C6\\u2030\\u0160\\u2039\\u0152\\u017D' +
    '\\u02DC\\u2122\\u0161\\u203A\\u0153\\u017E\\u0178]', 'g'),

  reset() { this.dropped = 0; return this; },

  safe(text) {
    let s = String(text ?? '');
    for (const [re, to] of this.FOLD) s = s.replace(re, to);
    return s.replace(this.KEEP, () => { this.dropped++; return ''; });
  },

  /** Call after an export; says so once if anything had to be left out. */
  warnIfDropped() {
    if (!this.dropped) return;
    toast(`${this.dropped} character${this.dropped === 1 ? '' : 's'} could not be drawn — the built-in PDF fonts are Latin-only`);
  }
};

/* The same encoding limit rules out most currency symbols, so money in a PDF
   is written with its ISO code. On an invoice that crosses a border this is
   clearer than a symbol anyway — "INR 27,199.00" cannot be misread. */
function moneyPlain(amount, currency) {
  const n = Number(amount) || 0;
  return `${currency} ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
