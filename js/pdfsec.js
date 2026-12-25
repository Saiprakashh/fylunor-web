/* Fylunor — PDF password protection, on vendored qpdf compiled to WebAssembly.
 *
 * pdf-lib cannot write encrypted PDFs at all, and hand-rolling the PDF standard
 * security handler is exactly the kind of crypto you should not write yourself.
 * qpdf does it properly: AES-256 (/V 5 /R 6).
 *
 * Everything runs in the browser — the document is never uploaded to protect it.
 * ~1.3 MB, loaded on demand and never precached.
 */

const QPDF_BASE = new URL('vendor/qpdf', location.href).href.replace(/\/$/, '');

const PdfSec = {
  factory: null,
  loading: null,

  loadFactory() {
    if (this.factory) return Promise.resolve(this.factory);
    if (this.loading) return this.loading;
    this.loading = new Promise((resolve, reject) => {
      // qpdf.js is a bare emscripten CJS build: it assigns the factory onto
      // `exports`, so give it one before the script runs.
      if (!globalThis.exports) globalThis.exports = {};
      const s = document.createElement('script');
      s.src = `${QPDF_BASE}/qpdf.js`;
      s.onload = () => {
        const f = globalThis.exports?.Module;
        if (typeof f !== 'function') return reject(new Error('qpdf did not expose a module factory'));
        // Taken away again: another library that finds it would hide itself in there.
        delete globalThis.exports;
        this.factory = f;
        resolve(f);
      };
      s.onerror = () => reject(new Error('Could not load the PDF protection engine'));
      document.head.appendChild(s);
    });
    return this.loading;
  },

  /** A fresh module per run: qpdf's CLI main() is not safely re-entrant. */
  async instance() {
    const factory = await this.loadFactory();
    this.stderr = [];
    return factory({
      noInitialRun: true,
      locateFile: f => `${QPDF_BASE}/${f}`,
      print: t => this.stderr.push(t),
      printErr: t => this.stderr.push(t)
    });
  },

  async run(args, files) {
    const mod = await this.instance();
    for (const [name, bytes] of Object.entries(files)) {
      mod.FS.writeFile(name, bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes));
    }
    let code;
    try { code = mod.callMain(args); }
    catch (err) { throw new Error(this.explain(this.stderr, args, String(err))); }
    // qpdf exits 3 on warnings but still writes valid output
    if (code !== 0 && code !== 3) throw new Error(this.explain(this.stderr, args, `qpdf exited ${code}`));
    return mod;
  },

  explain(stderr, args, fallback) {
    const text = (stderr || []).join(' ');
    if (/invalid password/i.test(text)) return 'Wrong password';
    if (/not a (valid )?pdf|damaged/i.test(text)) return 'That file is not a readable PDF';
    // qpdf's stderr does not always survive the wasm boundary, so fall back to
    // what the command was doing: a failed --password run means a bad password.
    if (args.some(a => String(a).startsWith('--password='))) return 'Wrong password';
    return text.trim() || fallback;
  },

  /**
   * Password-protect a PDF with AES-256.
   * @param userPassword   needed to open the document
   * @param ownerPassword  needed to change permissions (defaults to a random one)
   * @param perms { print: 'full'|'low'|'none', modify: 'all'|'annotate'|'form'|'assembly'|'none',
   *                extract: boolean }
   */
  async protect(bytes, userPassword, ownerPassword, perms = {}) {
    if (!userPassword) throw new Error('Choose a password first');
    const owner = ownerPassword || randomPassword();
    const args = ['--encrypt', userPassword, owner, '256'];
    if (perms.print) args.push(`--print=${perms.print}`);
    if (perms.modify) args.push(`--modify=${perms.modify}`);
    if (perms.extract === false) args.push('--extract=n');
    args.push('--', '/in.pdf', '/out.pdf');

    const mod = await this.run(args, { '/in.pdf': bytes });
    return new Blob([mod.FS.readFile('/out.pdf')], { type: 'application/pdf' });
  },

  /** Remove protection. Needs the user or owner password. */
  async unlock(bytes, password) {
    if (!password) throw new Error('Enter the password');
    const mod = await this.run(
      [`--password=${password}`, '--decrypt', '--', '/in.pdf', '/out.pdf'],
      { '/in.pdf': bytes }
    );
    return new Blob([mod.FS.readFile('/out.pdf')], { type: 'application/pdf' });
  },

  /** Cheap check without loading a whole engine: look for an /Encrypt entry. */
  isEncrypted(bytes) {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    // /Encrypt lives in the trailer, so search the tail first, then the head
    const tail = new TextDecoder('latin1').decode(u8.slice(-4096));
    if (tail.includes('/Encrypt')) return true;
    return new TextDecoder('latin1').decode(u8.slice(0, 4096)).includes('/Encrypt');
  }
};

function randomPassword(len = 24) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return [...bytes].map(b => 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'[b % 56]).join('');
}

/** How strong is this password? Returns { score 0-4, label, tone }. */
function passwordStrength(pw) {
  if (!pw) return { score: 0, label: 'Enter a password', tone: '' };
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^\w\s]/.test(pw)) score++;
  score = Math.min(4, score);
  const labels = ['Very weak', 'Weak', 'Fair', 'Good', 'Strong'];
  const tones = ['danger', 'danger', 'warn', 'ok', 'ok'];
  return { score, label: labels[score], tone: tones[score] };
}
