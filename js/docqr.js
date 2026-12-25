/* Fylunor — QR codes, worked out on the phone.
 *
 * Nothing is asked of a website, so a code works offline, never runs out and
 * nobody counts who scans it. A code IS the words in it: a payment code is an
 * ordinary UPI link, the same one every payment app reads.
 *
 * The making of one follows ISO/IEC 18004: the words become bytes, the bytes
 * get repair bytes, and both are laid in a square under the mask that leaves
 * the plainest pattern. Always black on white with its empty edge kept, because
 * that is what every scanner can read.
 */
const DocQr = {
  MAX: 480,                 // letters, as bytes. More makes squares too fine to scan from paper
  EDGE: 4,                  // empty squares kept all round
  /* Repair bytes in each block, and how many blocks, for sizes 1 to 20. */
  EC: { M: [[10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26], [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16]],
        Q: [[13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30], [1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20]] },

  bytes(t) { return new TextEncoder().encode(t); },
  room(v) { let r = (16 * v + 128) * v + 64; if (v > 1) { const n = (v / 7 | 0) + 2; r -= (25 * n - 10) * n - 55; if (v > 6) r -= 36; } return r >> 3; },
  holds(v, level) { const [e, b] = this.EC[level]; return this.room(v) - e[v - 1] * b[v - 1]; },

  /** The squares: { n, at(x, y) }. The same words always give the same ones. */
  make(text, { mask = -1, level = '' } = {}) {
    const key = `${text}|${mask}|${level}`, kept = (this.seen ||= new Map()).get(key);
    if (kept) return kept;
    const data = this.bytes(text), need = v => 4 + (v < 10 ? 8 : 16) + data.length * 8;
    let v = 1, lv = level || 'M';
    while (v < 20 && need(v) > this.holds(v, lv) * 8) v++;
    if (need(v) > this.holds(v, lv) * 8) return null;
    if (!level && need(v) <= this.holds(v, 'Q') * 8) lv = 'Q';     // no bigger, and it survives more damage

    const bits = [], push = (n, len) => { for (let i = len - 1; i >= 0; i--) bits.push(n >> i & 1); };
    push(4, 4); push(data.length, v < 10 ? 8 : 16); for (const b of data) push(b, 8);
    const cap = this.holds(v, lv) * 8;
    push(0, Math.min(4, cap - bits.length)); push(0, -bits.length & 7);
    for (let p = 0xEC; bits.length < cap; p ^= 0xEC ^ 0x11) push(p, 8);
    const words = []; for (let i = 0; i < bits.length; i += 8) words.push(parseInt(bits.slice(i, i + 8).join(''), 2));

    const all = this.repaired(words, v, lv), n = v * 4 + 17, on = Array.from({ length: n }, () => new Uint8Array(n)), own = Array.from({ length: n }, () => new Uint8Array(n));
    const set = (x, y, b) => { if (x >= 0 && y >= 0 && x < n && y < n) { on[y][x] = b ? 1 : 0; own[y][x] = 1; } };
    // The marks a scanner finds it by.
    for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); set(cx + x, cy + y, d !== 2 && d !== 4); }
    const spots = this.spots(v);
    for (const [i, a] of spots.entries()) for (const [j, b] of spots.entries()) {
      if ((!i && !j) || (!i && j === spots.length - 1) || (i === spots.length - 1 && !j)) continue;
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(a + x, b + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
    }
    const form = m => {
      const d = (lv === 'M' ? 0 : 3) << 3 | m; let r = d;
      for (let i = 0; i < 10; i++) r = r << 1 ^ (r >> 9) * 0x537;
      const f = (d << 10 | r) ^ 0x5412, b = i => f >> i & 1;
      for (let i = 0; i <= 5; i++) set(8, i, b(i));
      set(8, 7, b(6)); set(8, 8, b(7)); set(7, 8, b(8));
      for (let i = 9; i < 15; i++) set(14 - i, 8, b(i));
      for (let i = 0; i < 8; i++) set(n - 1 - i, 8, b(i));
      for (let i = 8; i < 15; i++) set(8, n - 15 + i, b(i));
      set(8, n - 8, 1);
    };
    form(0);
    if (v > 6) {
      let r = v; for (let i = 0; i < 12; i++) r = r << 1 ^ (r >> 11) * 0x1F25;
      const f = v << 12 | r;
      for (let i = 0; i < 18; i++) { const a = n - 11 + i % 3, b = i / 3 | 0; set(a, b, f >> i & 1); set(b, a, f >> i & 1); }
    }
    let i = 0;
    for (let right = n - 1; right > 0; right -= 2) {
      if (right === 6) right = 5;
      for (let k = 0; k < n; k++) for (let j = 0; j < 2; j++) {
        const x = right - j, y = (right + 1 & 2) === 0 ? n - 1 - k : k;
        if (!own[y][x] && i < all.length * 8) { on[y][x] = all[i >> 3] >> (7 - (i & 7)) & 1; i++; }
      }
    }
    const M = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => ((x / 3 | 0) + (y / 2 | 0)) % 2, (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
    const flip = m => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!own[y][x] && !M[m](x, y)) on[y][x] ^= 1; };
    if (mask < 0) {
      let best = Infinity;
      for (let m = 0; m < 8; m++) { flip(m); form(m); const p = this.busy(on, n); if (p < best) { best = p; mask = m; } flip(m); }
    }
    flip(mask); form(mask);
    const code = { n, v, level: lv, mask, at: (x, y) => on[y][x] === 1 };
    if (this.seen.size > 40) this.seen.clear();
    this.seen.set(key, code);
    return code;
  },

  spots(v) {
    if (v < 2) return [];
    const n = (v / 7 | 0) + 2, step = Math.ceil((v * 4 + 4) / (n * 2 - 2)) * 2, out = [6];
    for (let p = v * 4 + 10; out.length < n; p -= step) out.splice(1, 0, p);
    return out;
  },

  /** The bytes with their repair bytes, shuffled together so a stain hurts all a little. */
  repaired(words, v, level) {
    const [ecs, counts] = this.EC[level], ec = ecs[v - 1], count = counts[v - 1], raw = this.room(v), short = count - raw % count, len = raw / count | 0;
    const mul = (a, b) => { let z = 0; for (let i = 7; i >= 0; i--) { z = z << 1 ^ (z >> 7) * 0x11D; z ^= (b >> i & 1) * a; } return z; };
    const div = new Uint8Array(ec); div[ec - 1] = 1;
    for (let i = 0, root = 1; i < ec; i++, root = mul(root, 2)) for (let j = 0; j < ec; j++) { div[j] = mul(div[j], root); if (j + 1 < ec) div[j] ^= div[j + 1]; }
    const blocks = [];
    for (let i = 0, k = 0; i < count; i++) {
      const d = words.slice(k, k += len - ec + (i < short ? 0 : 1)), r = new Uint8Array(ec);
      for (const b of d) { const f = b ^ r[0]; r.copyWithin(0, 1); r[ec - 1] = 0; for (let j = 0; j < ec; j++) r[j] ^= mul(div[j], f); }
      if (i < short) d.push(-1);
      blocks.push([...d, ...r]);
    }
    const out = [];
    for (let i = 0; i < blocks[0].length; i++) for (const b of blocks) if (b[i] >= 0) out.push(b[i]);
    return out;
  },

  /** How confusing a pattern is to a scanner, by the standard's own four rules. */
  busy(on, n) {
    let p = 0, dark = 0;
    for (const at of [(a, b) => on[a][b], (a, b) => on[b][a]]) for (let a = 0; a < n; a++) {
      let run = 0, last = -1, line = '';
      for (let b = 0; b < n; b++) { const c = at(a, b); line += c; if (c === last) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else { last = c; run = 1; } }
      for (const odd of ['10111010000', '00001011101']) for (let i = line.indexOf(odd); i >= 0; i = line.indexOf(odd, i + 1)) p += 40;
    }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { dark += on[y][x]; if (x && y && on[y][x] === on[y - 1][x] && on[y][x] === on[y][x - 1] && on[y][x] === on[y - 1][x - 1]) p += 3; }
    return p + (Math.ceil(Math.abs(dark * 20 - n * n * 10) / (n * n)) - 1) * 10;
  },

  /** The dark squares as one outline, in a square of `size`, its empty edge inside. */
  path(code, size) {
    const q = size / (code.n + this.EDGE * 2), f = v => Math.round(v * 1000) / 1000;
    let d = '';
    for (let y = 0; y < code.n; y++) for (let x = 0; x < code.n; x++) {
      if (!code.at(x, y)) continue;
      const from = x; while (x + 1 < code.n && code.at(x + 1, y)) x++;
      const a = f((from + this.EDGE) * q), b = f((x + 1 + this.EDGE) * q), t = f((y + this.EDGE) * q), z = f((y + 1 + this.EDGE) * q);
      d += `M${a} ${t}L${b} ${t}L${b} ${z}L${a} ${z}Z`;
    }
    return d;
  },

  /* ================= what goes in one ================= */
  UPI: /^[a-z0-9][a-z0-9.\-_]{1,255}@[a-z][a-z0-9.\-]{1,63}$/i,
  KINDS: {
    pay: ['UPI payment', [['pa', 'UPI ID', 'name@bank'], ['pn', 'Name to show', 'Your name or shop'], ['am', 'Amount in ₹', 'Leave empty to let them type it'], ['tn', 'What it is for', 'Invoice 104']]],
    web: ['Website', [['url', 'Address', 'www.example.com']]],
    chat: ['WhatsApp', [['to', 'Number with country code', '+91 98765 43210'], ['say', 'First message', 'Hello, I saw your notice']]],
    call: ['Phone', [['to', 'Number', '+91 98765 43210']]],
    mail: ['Email', [['to', 'Email address', 'name@example.com'], ['about', 'Subject', '']]],
    wifi: ['Wi-Fi', [['ssid', 'Name of the network', ''], ['pass', 'Its password', 'Leave empty if it has none']]],
    words: ['Words', [['text', 'Words', 'Anything up to about 400 letters']]]
  },

  /** What was typed, as the line a scanner reads. { text } or { wrong, at }. */
  write(kind, f) {
    const g = k => (f[k] || '').trim(), E = encodeURIComponent, dial = t => (t.trim().startsWith('+') ? '+' : '') + t.replace(/\D/g, '');
    const no = (wrong, at) => ({ wrong, at });
    if (kind === 'pay') {
      if (!this.UPI.test(g('pa'))) return no(g('pa') ? 'A UPI ID looks like name@bank, with no spaces' : 'Type the UPI ID first', 'pa');
      if (!g('pn')) return no('Type the name people should see', 'pn');
      const am = g('am').replace(/[₹,\s]/g, '');
      if (am && !(/^\d+(\.\d{1,2})?$/.test(am) && +am > 0)) return no('The amount should be a number, like 500 or 499.50', 'am');
      return { text: `upi://pay?pa=${g('pa')}&pn=${E(g('pn'))}${am ? `&am=${(+am).toFixed(2)}` : ''}&cu=INR${g('tn') ? `&tn=${E(g('tn'))}` : ''}` };
    }
    if (kind === 'web') {
      const u = g('url'); if (!u) return no('Type the address first', 'url');
      const full = /^[a-z][a-z0-9+.\-]*:/i.test(u) && !/^[^/]+:\d/.test(u) ? u : `https://${u}`;
      if (/\s/.test(u) || !/^https?:\/\/[^\s/]+\.[^\s/]{2,}/i.test(full)) return no('That does not look like a web address', 'url');
      return { text: full };
    }
    if (kind === 'chat') { const n = dial(g('to')).replace('+', ''); return n.length < 10 || n.length > 15 || n[0] === '0' ? no('Type the number with its country code, like +91', 'to') : { text: `https://wa.me/${n.length === 10 ? '91' : ''}${n}${g('say') ? `?text=${E(g('say'))}` : ''}` }; }
    if (kind === 'call') { const n = dial(g('to')); return n.replace('+', '').length < 3 ? no('Type the number first', 'to') : { text: `tel:${n}` }; }
    if (kind === 'mail') return !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g('to')) ? no('That does not look like an email address', 'to') : { text: `mailto:${g('to')}${g('about') ? `?subject=${E(g('about'))}` : ''}` };
    if (kind === 'wifi') {
      const s = t => t.replace(/([\\;,:"])/g, '\\$1');
      if (!g('ssid')) return no('Type the name of the network', 'ssid');
      if (f.pass && f.pass.length < 8) return no('A Wi-Fi password has at least 8 letters', 'pass');
      return { text: `WIFI:T:${f.pass ? 'WPA' : 'nopass'};S:${s(g('ssid'))};${f.pass ? `P:${s(f.pass)};` : ''};` };
    }
    return g('text') ? { text: g('text') } : no('Type some words first', 'text');
  },

  /** The other way: { kind, f }, so a code can be changed later. */
  read(t) {
    const D = s => { try { return decodeURIComponent((s || '').replace(/\+/g, ' ')); } catch { return s || ''; } }, q = s => Object.fromEntries((s || '').split('&').filter(Boolean).map(x => { const i = x.indexOf('='); return [x.slice(0, i), D(x.slice(i + 1))]; }));
    let m;
    if ((m = /^upi:\/\/pay\?(.*)$/i.exec(t))) { const f = q(m[1]); return { kind: 'pay', f: { pa: f.pa, pn: f.pn, am: (f.am || '').replace(/\.00$/, ''), tn: f.tn } }; }
    if ((m = /^https:\/\/wa\.me\/(\d+)(?:\?(.*))?$/.exec(t))) return { kind: 'chat', f: { to: `+${m[1]}`, say: q(m[2]).text } };
    if (/^https?:\/\/\S+$/i.test(t)) return { kind: 'web', f: { url: t } };
    if ((m = /^tel:(.+)$/i.exec(t))) return { kind: 'call', f: { to: m[1] } };
    if ((m = /^mailto:([^?]+)(?:\?(.*))?$/i.exec(t))) return { kind: 'mail', f: { to: m[1], about: q(m[2]).subject } };
    if ((m = /^WIFI:/.exec(t))) { const f = {}; for (const x of t.slice(5).matchAll(/([TSP]):((?:\\.|[^;\\])*);/g)) f[x[1]] = x[2].replace(/\\(.)/g, '$1'); return { kind: 'wifi', f: { ssid: f.S, pass: f.P } }; }
    return { kind: 'words', f: { text: t } };
  },

  /** In a few words, for screen readers, search and the bar under the page. */
  about(t) {
    const { kind, f } = this.read(t);
    return { pay: () => `UPI ${f.pa}${f.am ? `, ₹${f.am}` : ''}`, web: () => f.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''), chat: () => `WhatsApp ${f.to}`, call: () => f.to, mail: () => f.to, wifi: () => `Wi-Fi ${f.ssid}`, words: () => f.text }[kind]();
  }
};
