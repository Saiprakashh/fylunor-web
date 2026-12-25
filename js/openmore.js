/* Fylunor — more kinds of file that open.
 *
 * Contacts, calendars, chats, subtitles and data open as a table or a document,
 * whichever is asked for. Kindle books, notebooks, bank files, old databases and
 * Excel's own packed format are read into something that can be edited. Photoshop
 * pictures and camera photos open as a picture. Everything is read on this
 * device, and what came is always kept beside what was made from it.
 */

const OpenMore = {
  /** Words that must stay words in a sheet: a phone number is not a sum. */
  words(t) { t = String(t ?? '').replace(/\r/g, '').trim(); return t && (/^[='+]/.test(t) || readNumber(t) !== null || SheetDate.read(t) !== null) ? `'${t}` : t; },
  day: (y, m, d) => SheetDate.show(SheetDate.serial(+y, +m, +d)),
  /** A sheet from rows. A column with nothing in it is left out. */
  table(name, head, rows, wide = {}) {
    const all = head.length, rowsIn = rows.slice(0, 50000), s = SheetBook.blank(name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Sheet 1'), use = head.map((_, c) => c).filter(c => rowsIn.some(r => r[c] !== '' && r[c] !== undefined && r[c] !== null));
    if (!rowsIn.length || !all) throw new Error('There was nothing in that file to put in a table.');
    use.forEach((c, i) => {
      s.cells[refOf(i, 0)] = head[c]; s.style[refOf(i, 0)] = { b: 1, bg: '#E3F1EE' }; let long = String(head[c]).length;
      rowsIn.forEach((r, y) => { const v = r[c]; if (v === '' || v === undefined || v === null) return; s.cells[refOf(i, y + 1)] = String(v); if (y < 200) long = Math.max(long, Math.min(40, String(v).split('\n')[0].length)); });
      s.width[colName(i)] = wide[c] || Math.min(300, Math.max(70, Math.round(long * 7.4 + 20)));
    });
    s.frozen = [0, 1]; return SheetBook.save({ sheets: [s], at: 0 });
  },
  sheet(name, head, rows, note) { return { kind: 'sheet', content: this.table(name, head, rows), note: note + (rows.length > 50000 ? ' Only the first 50,000 rows are shown.' : '') }; },
  doc(html, note) { return { kind: 'doc', content: DocHtml.clean(html), note }; },
  async text(f) { return TextFile.read(await f.arrayBuffer()).text; },
  many: (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`,

  /* ================= which ways a file can open ================= */

  /** @returns [{ label, detail, icon, read }] when there is more than one way, or nothing */
  async ways(f) {
    const ext = Formats.ext(f.name), W = (label, detail, glyph, read) => ({ label, detail, icon: glyph, read }), plain = W('As plain text', 'Exactly what is in the file', 'i-doc', null);
    if (f.size > 3e7) return null;
    if (ext === 'vcf') return [W('As a table', 'Names, phone numbers, emails', 'i-sheet', x => this.contacts(x)), plain];
    if (ext === 'ics') return [W('As a table', 'What, when and where', 'i-sheet', x => this.calendar(x)), plain];
    if (/^(srt|vtt|sbv)$/.test(ext)) return [W('Only the words', 'A document to read and edit', 'i-doc', x => this.subtitles(x, 'doc')), W('As a table', 'Each line with its time', 'i-sheet', x => this.subtitles(x, 'sheet')), plain];
    if (/^(json|jsonl|geojson)$/.test(ext)) { try { if (this.records(await this.text(f), ext)) return [W('As a table', 'Each entry in its own row', 'i-sheet', x => this.json(x)), plain]; } catch { /* not whole, so only as text */ } return null; }
    if (ext === 'txt' && this.chatLines((await this.text(f.slice(0, 6000))).slice(0, 5000)).length > 1) return [W('As a chat to read and print', 'Day by day, with who said what', 'i-comment', x => this.chat(x, 'doc')), W('As a table', 'Date, time, who and message', 'i-sheet', x => this.chat(x, 'sheet')), plain];
    return null;
  },
  /** @returns undefined to go on as usual, null when nothing was chosen, or how to read it */
  async ask(f) {
    let w; try { w = await this.ways(f); } catch (err) { console.warn(err); } if (!w) return undefined;
    const n = await Dialog.choose({ title: 'How should it open?', message: f.name, options: w.map((x, i) => ({ value: String(i + 1), label: x.label, detail: x.detail, icon: x.icon })) }); return n ? w[n - 1].read || undefined : null;
  },

  /* ================= contacts and calendars ================= */

  /** The lines of a vCard or a calendar, put back together. */
  *lines(t) {
    const raw = t.replace(/\r\n?/g, '\n').split('\n');
    for (let i = 0; i < raw.length; i++) {
      let l = raw[i]; const soft = /;(ENCODING=)?QUOTED-PRINTABLE[;:]/i.test(l);
      if (soft) while (/=$/.test(l) && i + 1 < raw.length) l = l.slice(0, -1) + raw[++i]; while (/^[ \t]/.test(raw[i + 1] || '')) l += raw[++i].slice(1);
      const m = /^(?:[\w-]+\.)?([\w-]+)((?:;(?:"[^"]*"|[^:"])*)?):(.*)$/s.exec(l); if (!m) continue; let v = m[3];
      if (soft) { const set = /CHARSET=([\w-]+)/i.exec(m[2])?.[1] || 'utf-8', b = []; for (let j = 0; j < v.length; j++) { const h = v[j] === '=' && /^[0-9A-F]{2}$/i.test(v.slice(j + 1, j + 3)); if (h) { b.push(parseInt(v.slice(j + 1, j + 3), 16)); j += 2; } else b.push(...new TextEncoder().encode(v[j])); } try { v = new TextDecoder(set).decode(Uint8Array.from(b)); } catch { v = new TextDecoder().decode(Uint8Array.from(b)); } }
      yield { key: m[1].toUpperCase(), how: m[2].toUpperCase(), value: v };
    }
  },
  tidy: v => v.replace(/\\n/gi, '\n').replace(/\\([,;:\\])/g, '$1').trim(),
  split: (v, by = ';') => v.split(by === ';' ? /(?<!\\);/ : /(?<!\\),/).map(x => OpenMore.tidy(x)),
  async contacts(f) {
    const people = []; let p = null;
    for (const { key, how, value } of this.lines(await this.text(f))) {
      if (key === 'BEGIN' && /VCARD/i.test(value)) p = { tel: [], mail: [], name: '', n: '', org: '', job: '', adr: [], born: '', web: '', note: '' };
      else if (!p) continue;
      else if (key === 'END') { p.name ||= p.n || p.org || p.mail[0] || p.tel[0] || ''; if (p.name || p.tel.length || p.mail.length) people.push(p); p = null; }
      else if (key === 'FN') p.name = this.tidy(value);
      else if (key === 'N') { const [last, first, mid, pre, post] = this.split(value); p.n = [pre, first, mid, last, post].filter(Boolean).join(' '); }
      else if (key === 'TEL') { const t = value.replace(/^tel:/i, '').trim(); if (t && !p.tel.includes(t)) p.tel.push(t); }
      else if (key === 'EMAIL') { if (value.trim()) p.mail.push(value.trim()); }
      else if (key === 'ORG') p.org = this.split(value).filter(Boolean).join(', '); else if (key === 'TITLE') p.job = this.tidy(value);
      else if (key === 'ADR') { const a = this.split(value).filter(Boolean).join(', '); if (a) p.adr.push(a); }
      else if (key === 'BDAY') { const m = /^(\d{4})-?(\d\d)-?(\d\d)/.exec(value); p.born = m ? this.day(m[1], m[2], m[3]) : value; }
      else if (key === 'URL') p.web ||= value; else if (key === 'NOTE') p.note = this.tidy(value); void how;
    }
    if (!people.length) throw new Error('There were no contacts in that file.'); people.sort((a, b) => a.name.localeCompare(b.name)); const w = x => this.words(x), most = Math.min(4, Math.max(...people.map(x => x.tel.length)));
    return this.sheet('Contacts', ['Name', ...Array.from({ length: most }, (_, i) => i ? `Phone ${i + 1}` : 'Phone'), 'Email', 'Other email', 'Company', 'Job', 'Address', 'Birthday', 'Website', 'Note'],
      people.map(x => [w(x.name), ...Array.from({ length: most }, (_, i) => w(i === most - 1 ? x.tel.slice(i).join(', ') : x.tel[i])), w(x.mail[0]), w(x.mail.slice(1).join(', ')), w(x.org), w(x.job), w(x.adr.join('\n')), x.born && SheetDate.read(x.born) !== null ? x.born : w(x.born), w(x.web), w(x.note)]), `${this.many(people.length, 'contact')} opened, in order of name.`);
  },
  async calendar(f) {
    const list = []; let e = null, deep = 0;
    const when = (v, how) => { const m = /^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?/.exec(v); if (!m) return null; if (m[7]) { const d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5])); return { on: this.day(d.getFullYear(), d.getMonth() + 1, d.getDate()), at: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`, sort: d.getTime() }; } void how; return { on: this.day(m[1], m[2], m[3]), at: m[4] ? `${m[4]}:${m[5]}` : '', sort: new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)).getTime() }; };
    const EVERY = { DAILY: ['day', 'days'], WEEKLY: ['week', 'weeks'], MONTHLY: ['month', 'months'], YEARLY: ['year', 'years'] };
    for (const { key, how, value } of this.lines(await this.text(f))) {
      if (key === 'BEGIN') { if (/^(VEVENT|VTODO)$/i.test(value)) { e = { kind: value.toUpperCase() }; deep = 0; } else if (e) deep++; continue; }
      if (key === 'END') { if (/^(VEVENT|VTODO)$/i.test(value)) { if (e) list.push(e); e = null; } else if (e) deep--; continue; }
      if (!e || deep) continue;
      if (key === 'SUMMARY') e.what = this.tidy(value); else if (key === 'DTSTART' || (key === 'DUE' && !e.from)) e.from = when(value, how); else if (key === 'DTEND') { e.to = when(value, how); e.whole = /VALUE=DATE(;|$)/.test(how); } else if (key === 'LOCATION') e.place = this.tidy(value); else if (key === 'DESCRIPTION') e.note = this.tidy(value.replace(/<[^>]+>/g, ' '));
      else if (key === 'RRULE') { const by = EVERY[/FREQ=(\w+)/.exec(value)?.[1]], n = +(/INTERVAL=(\d+)/.exec(value)?.[1] || 1); e.again = by ? n > 1 ? `Every ${n} ${by[1]}` : `Every ${by[0]}` : ''; } else if (key === 'ORGANIZER') e.by = /CN="?([^;":]+)/i.exec(how)?.[1]?.toLowerCase().replace(/(^|\s)\S/g, c => c.toUpperCase()) || value.replace(/^mailto:/i, '');
    }
    if (!list.length) throw new Error('There was nothing in that calendar.'); list.sort((a, b) => (a.from?.sort || 0) - (b.from?.sort || 0)); const w = x => this.words(x);
    // A whole-day event ends on the morning after its last day.
    const last = x => { if (!x.to) return ''; if (!x.whole) return x.to.on === x.from?.on ? '' : x.to.on; const d = SheetDate.show(SheetDate.read(x.to.on) - 1); return d === x.from?.on ? '' : d; };
    return this.sheet('Calendar', ['What', 'Date', 'Starts', 'Ends', 'Last day', 'Place', 'Repeats', 'From', 'Notes'], list.map(x => [w(x.what || 'No name'), x.from?.on || '', w(x.from?.at), w(x.to?.at), last(x), w(x.place), w(x.again), w(x.by), w(x.note)]), `${this.many(list.length, 'entry', 'entries')} opened, in order of date.`);
  },

  /* ================= subtitles and chats ================= */

  async subtitles(f, as) {
    const t = await this.text(f), rows = [], T = /^\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})\s*(?:-->|,)\s*((?:\d+:)?\d{1,2}:\d{2}[.,]\d{1,3})/;
    for (const part of t.replace(/\r\n?/g, '\n').split(/\n{2,}/)) { const l = part.split('\n'), at = l.findIndex(x => T.test(x)); if (at < 0) continue; const m = T.exec(l[at]), say = l.slice(at + 1).join('\n').replace(/<[^>]+>|\{\\[^}]*\}/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').trim(); if (say) rows.push([m[1].replace('.', ','), m[2].replace('.', ','), say]); }
    if (!rows.length) throw new Error('There were no subtitles in that file.');
    if (as === 'sheet') return this.sheet('Subtitles', ['From', 'To', 'Words'], rows.map(r => r.map(x => this.words(x))), `${this.many(rows.length, 'line')} opened with ${rows.length === 1 ? 'its time' : 'their times'}.`);
    const out = []; let now = '', prev = ''; for (const [, , s] of rows) { const line = s.replace(/\s*\n\s*/g, ' '); if (line === prev) continue; prev = line; if (/^[-–—]\s/.test(line) && now) { out.push(now); now = ''; } now += (now ? ' ' : '') + line; if (now.length > 260 && /[.!?।…"”]$/.test(line)) { out.push(now); now = ''; } } if (now) out.push(now);
    return this.doc(`<h1 class="title">${esc(f.name.replace(/\.[^.]+$/, ''))}</h1>${out.map(p => `<p>${esc(p)}</p>`).join('')}`, 'The words opened, without their times.');
  },

  CHAT: /^[\u200e\u200f\ufeff]*\[?(\d{1,4}[./-]\d{1,2}[./-]\d{1,4}),?\s+(\d{1,2}[:.]\d{2}(?:[:.]\d{2})?(?:[\s\u202f\u00a0]?[ap]\.?[\s\u00a0]?m\.?)?)\]?(?:\s*[-–]\s|\s+)(.*)$/i,
  chatLines(t) {
    const out = []; for (const l of t.replace(/\r\n?/g, '\n').split('\n')) { const m = this.CHAT.exec(l); if (m) { const s = m[3].replace(/^[\u200e\u200f]+/, ''), who = /^([^:]{1,60}):\s?(.*)$/s.exec(s); out.push({ on: m[1], at: m[2].replace(/[\u202f\u00a0]/g, ' '), who: who ? who[1].replace(/^~\s*/, '').trim() : '', say: (who ? who[2] : s).replace(/[\u200e\u200f]/g, '') }); } else if (out.length) out.at(-1).say += `\n${l}`; else if (l.trim()) return []; } return out;
  },
  async chat(f, as) {
    const list = this.chatLines(await this.text(f)); if (!list.length) throw new Error('That does not look like a saved chat.');
    // Day first, as it is here, unless a number says it cannot be.
    const cut = list.map(x => x.on.split(/[./-]/).map(Number)), yearFirst = cut[0][0] > 31, monthFirst = !yearFirst && cut.some(d => d[1] > 12), date = d => { let [a, b, c] = d; [a, b, c] = yearFirst ? [c, b, a] : monthFirst ? [b, a, c] : [a, b, c]; return SheetDate.serial(c < 100 ? 2000 + c : c, b, a); }, people = [...new Set(list.map(x => x.who).filter(Boolean))];
    list.forEach((x, i) => { x.n = date(cut[i]); x.say = x.say.trim(); x.file = /^<?(media|image|video|audio|sticker|document|GIF|contact card)( message)? omitted>?$/i.test(x.say); if (x.file) x.say = `(${x.say.replace(/[<>]/g, '').replace(/ message| omitted/gi, '').toLowerCase()} not in this file)`; });
    const note = `${this.many(list.length, 'message')} from ${this.many(people.length, 'person', 'people')} opened.`;
    if (as === 'sheet') return this.sheet('Chat', ['Date', 'Time', 'Who', 'Message'], list.map(x => [SheetDate.show(x.n), this.words(x.at), this.words(x.who), this.words(x.say)]), note);
    const M = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], D = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], INK = ['#0F766E', '#B45309', '#1D4ED8', '#9D174D', '#4D7C0F', '#6D28D9', '#0E7490', '#A21C2B'];
    let on = 0, h = `<h1 class="title">${esc(f.name.replace(/\.[^.]+$/, ''))}</h1><p>${esc(people.slice(0, 12).join(', '))}${people.length > 12 ? ` and ${people.length - 12} more` : ''}</p>`;
    for (const x of list) { if (x.n !== on) { on = x.n; const p = SheetDate.parts(on); h += `<h2>${D[p.w]}, ${p.d} ${M[p.m - 1]} ${p.y}</h2>`; } const say = esc(x.say).replace(/\n/g, '<br>'); h += x.who ? `<p><b><span style="color:${INK[people.indexOf(x.who) % INK.length]}">${esc(x.who)}</span></b> <span style="color:#6B7280">${esc(x.at)}</span><br>${say}</p>` : `<p style="text-align:center"><span style="color:#6B7280"><i>${say}</i></span></p>`; }
    return this.doc(h, note);
  },

  /* ================= data ================= */

  /** The biggest list of things in it. */
  records(t, ext) {
    let d; try { d = JSON.parse(t); } catch (err) { const l = t.split('\n').filter(x => x.trim()); if (l.length < 2 || (ext !== 'jsonl' && l[0].trim().at(-1) !== '}')) throw err; d = l.map(x => JSON.parse(x)); }
    if (d?.type === 'FeatureCollection') d = d.features.map(x => ({ ...x.properties, ...(x.geometry?.type === 'Point' && { longitude: x.geometry.coordinates[0], latitude: x.geometry.coordinates[1] }) })); let best = null;
    const look = (x, deep, name) => { if (Array.isArray(x)) { const o = x.filter(y => y && typeof y === 'object' && !Array.isArray(y)); if (o.length && o.length >= x.length / 2 && (!best || o.length > best.list.length)) best = { list: o, name }; } else if (x && typeof x === 'object' && deep < 4) for (const [k, v] of Object.entries(x)) look(v, deep + 1, k); }; look(d, 0, 'Data'); return best;
  },
  async json(f) {
    const got = this.records(await this.text(f), Formats.ext(f.name)), head = [], rows = [];
    const flat = (o, pre, out, deep) => { for (const [k, v] of Object.entries(o)) { const name = pre ? `${pre} ${k}` : k; if (v && typeof v === 'object' && !Array.isArray(v) && deep < 3) flat(v, name, out, deep + 1); else out[name] = Array.isArray(v) ? v.every(x => !x || typeof x !== 'object') ? v.join(', ') : JSON.stringify(v) : v; } return out; };
    const at = new Map(); for (const o of got.list) { const r = []; for (const [k, v] of Object.entries(flat(o, '', {}, 0))) { if (!at.has(k)) { if (at.size >= 200) continue; at.set(k, at.size); head.push(k); } r[at.get(k)] = typeof v === 'number' ? String(v) : typeof v === 'boolean' ? String(v).toUpperCase() : this.words(v === null ? '' : v); } rows.push(r); }
    return this.sheet(got.name, head, rows, `${this.many(rows.length, 'row')} opened.`);
  },
  /** Bank files, as banks and accounts programs save them. */
  async bank(f) {
    const t = await this.text(f), rows = [];
    if (/<STMTTRN>/i.test(t)) for (const b of t.split(/<STMTTRN>/i).slice(1)) { const g = k => (new RegExp(`<${k}>([^<\\r\\n]*)`, 'i').exec(b)?.[1] || '').replace(/&amp;/g, '&').trim(), d = g('DTPOSTED'), n = Number(g('TRNAMT').replace(',', '.')); rows.push([/^\d{8}/.test(d) ? this.day(d.slice(0, 4), d.slice(4, 6), d.slice(6, 8)) : '', this.words(g('NAME') || g('PAYEE')), this.words(g('MEMO')), n < 0 ? String(-n) : '', n > 0 ? String(n) : '', this.words(g('CHECKNUM') || g('REFNUM') || g('FITID'))]); }
    else { let r = {}; for (const l of t.split(/\r?\n/)) { const v = l.slice(1).trim(); if (l[0] === '^') { if (r.t !== undefined) rows.push([r.d || '', this.words(r.p), this.words([r.m, r.l].filter(Boolean).join(' · ')), r.t < 0 ? String(-r.t) : '', r.t > 0 ? String(r.t) : '', this.words(r.n)]); r = {}; } else if (l[0] === 'D') { const [a, b, y] = v.split(/[/'.-]\s*/).map(Number), yy = y < 100 ? 2000 + y : y; r.d = b > 12 ? this.day(yy, a, b) : this.day(yy, b, a); } else if (l[0] === 'T') r.t = Number(v.replace(/,/g, '')); else if (l[0] === 'P') r.p = v; else if (l[0] === 'M') r.m = v; else if (l[0] === 'L') r.l = v; else if (l[0] === 'N') r.n = v; } }
    if (!rows.length) throw new Error('There were no payments in that file.'); return this.sheet('Bank', ['Date', 'Who', 'What for', 'Paid out', 'Paid in', 'Number'], rows, `${this.many(rows.length, 'payment')} opened.`);
  },
  /** dBase, which old accounts and government programs still save. */
  async dbf(f) {
    const b = new Uint8Array(await f.arrayBuffer()), v = new DataView(b.buffer), n = v.getUint32(4, true), from = v.getUint16(8, true), len = v.getUint16(10, true), cols = [], s = (o, k) => { const u = b.subarray(o, o + k); try { return new TextDecoder('utf-8', { fatal: true }).decode(u); } catch { return new TextDecoder('windows-1252').decode(u); } };
    let at = 1; for (let o = 32; o + 32 <= from && b[o] !== 13; o += 32) { cols.push({ name: s(o, 11).replace(/\0.*$/s, ''), type: String.fromCharCode(b[o + 11]), at, len: b[o + 16] }); at += b[o + 16]; } if (!cols.length || !len || from + len > b.length + 1) throw new Error('That database could not be read.'); const rows = [];
    for (let i = 0; i < n && from + (i + 1) * len <= b.length; i++) { const o = from + i * len; if (b[o] === 42) continue; rows.push(cols.map(c => { const t = s(o + c.at, c.len).replace(/\0/g, '').trim(); return c.type === 'D' ? /^\d{8}$/.test(t) ? this.day(t.slice(0, 4), t.slice(4, 6), t.slice(6)) : '' : c.type === 'N' || c.type === 'F' ? /^[-+.\d]+$/.test(t) ? t.replace(/^\+/, '') : '' : c.type === 'L' ? /[TY]/i.test(t) ? 'TRUE' : /[FN]/i.test(t) ? 'FALSE' : '' : c.type === 'M' ? '' : this.words(t); })); }
    return this.sheet(f.name.replace(/\.[^.]+$/, ''), cols.map(c => c.name), rows, `${this.many(rows.length, 'row')} opened.${cols.some(c => c.type === 'M') ? ' Long notes are in another file and are not here.' : ''}`);
  },

  /* ================= notebooks and Kindle books ================= */

  async notebook(f) {
    const n = JSON.parse(await this.text(f)), j = x => Array.isArray(x) ? x.join('') : String(x || ''), cells = n.cells || n.worksheets?.flatMap(w => w.cells) || []; if (!cells.length) throw new Error('That notebook is empty.');
    const pre = t => `<pre>${esc(t.replace(/\x1b\[[\d;]*m/g, '').replace(/\n+$/, ''))}</pre>`;
    const out = cells.map(c => c.cell_type === 'markdown' ? DocText.md(j(c.source)) : c.cell_type === 'heading' ? `<h${Math.min(3, c.level || 1)}>${esc(j(c.source))}</h${Math.min(3, c.level || 1)}>` : (s => (s.trim() ? pre(s) : ''))(j(c.source ?? c.input)) + (c.outputs || []).map(o => { const d = o.data || o, png = d['image/png'] || d.png, jpg = d['image/jpeg'] || d.jpeg; return png || jpg ? `<p><img src="data:image/${png ? 'png' : 'jpeg'};base64,${j(png || jpg).replace(/\s/g, '')}"></p>` : (t => (t.trim() ? pre(t.length > 6000 ? `${t.slice(0, 6000)}…` : t) : ''))(j(o.text || d['text/plain']) || (o.ename ? `${o.ename}: ${o.evalue}` : '')); }).join(''));
    return this.doc(out.join(''), 'The notebook opened, with its code and results.');
  },
  async kindle(f) {
    const b = new Uint8Array(await f.arrayBuffer()), v = new DataView(b.buffer), kind = String.fromCharCode(...b.subarray(60, 68)), no = m => { throw new Error(m); }; if (kind !== 'BOOKMOBI' && kind !== 'TEXtREAd') no(/^.?TPZ/.test(String.fromCharCode(...b.subarray(0, 4))) || String.fromCharCode(...b.subarray(0, 4)) === 'TPZ0' ? 'This kind of Kindle book cannot be opened here.' : 'That book could not be opened. It may be damaged.');
    const count = v.getUint16(76), at = Array.from({ length: count }, (_, i) => v.getUint32(78 + i * 8)), rec = i => b.subarray(at[i], at[i + 1] ?? b.length), h = at[0], how = v.getUint16(h), texts = v.getUint16(h + 8), mobi = kind === 'BOOKMOBI' && String.fromCharCode(...b.subarray(h + 16, h + 20)) === 'MOBI', head = mobi ? v.getUint32(h + 20) : 0;
    if (v.getUint16(h + 12)) no('This book is locked to the account it was bought with, so it opens only in the Kindle app.'); if (how !== 1 && how !== 2) no('This book is packed in a way that cannot be opened here.');
    const set = mobi && v.getUint32(h + 28) === 65001 ? 'utf-8' : 'windows-1252', extra = head >= 228 ? v.getUint16(h + 242) : 0, parts = [];
    for (let i = 1; i <= texts && i < count; i++) {
      let r = rec(i), end = r.length; const back = () => { let n = 0; for (let k = 0; k < 4 && end - 1 - k >= 0; k++) { const c = r[end - 1 - k]; n |= (c & 127) << 7 * k; if (c & 128) break; } return n; };
      for (let x = extra >> 1; x; x >>= 1) if (x & 1) end -= back(); if (extra & 1) end -= (r[end - 1] & 3) + 1; r = r.subarray(0, Math.max(0, end)); parts.push(how === 2 ? this.palm(r) : r);
    }
    const all = new Uint8Array(parts.reduce((a, x) => a + x.length, 0)); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; } const t = new TextDecoder(set).decode(all), name = mobi && v.getUint32(h + 88) ? new TextDecoder(set).decode(b.subarray(h + v.getUint32(h + 84), h + v.getUint32(h + 84) + v.getUint32(h + 88))) : f.name.replace(/\.[^.]+$/, '');
    if (!mobi && !/<\w+[^>]*>/.test(t)) return this.doc(`<h1 class="title">${esc(name)}</h1>${DocText.plain(t)}`, 'The book opened.');
    const first = mobi ? v.getUint32(h + 108) : 0, pics = new Map(), pic = n => { if (!first || !n) return ''; const i = first + n - 1; if (i >= count) return ''; if (!pics.has(i)) { const r = rec(i), type = r[0] === 0xFF && r[1] === 0xD8 ? 'jpeg' : r[0] === 0x89 && r[1] === 0x50 ? 'png' : r[0] === 0x47 && r[1] === 0x49 ? 'gif' : ''; let s = ''; if (type) for (let k = 0; k < r.length; k += 32766) s += btoa(String.fromCharCode(...r.subarray(k, k + 32766))); pics.set(i, type ? `data:image/${type};base64,${s}` : ''); } return pics.get(i); };
    const d = new DOMParser().parseFromString(t.replace(/<\?xml[^>]*\?>|<!DOCTYPE[^>]*>/gi, '').replace(/<mbp:pagebreak\s*\/?>/gi, '<hr>').replace(/<\/?mbp:[^>]*>/gi, ''), 'text/html'); let shown = 0;
    d.querySelectorAll('script,style,guide,title').forEach(x => x.remove()); d.querySelectorAll('img,image').forEach(i => { const n = +i.getAttribute('recindex') || parseInt(/kindle:embed:(\w+)/.exec(i.getAttribute('src') || i.getAttribute('xlink:href') || '')?.[1] || '0', 32), s = pic(n); if (!s) return i.remove(); shown++; const m = document.createElement('img'); m.src = s; i.replaceWith(m); });
    d.querySelectorAll('a').forEach(a => { if (!/^(https?|mailto):/i.test(a.getAttribute('href') || '')) a.replaceWith(...a.childNodes); }); d.querySelectorAll('font[size]').forEach(x => { const p = x.closest('p,div'); if (+x.getAttribute('size') >= 5 && p && p.textContent.trim() === x.textContent.trim() && !p.querySelector('img') && p.textContent.length < 120) { const g = d.createElement('h2'); g.textContent = p.textContent.trim(); p.replaceWith(g); } }); if (!d.body.textContent.trim() && !shown) no('That book could not be opened. It may be damaged.');
    const title = d.body.querySelector('h1') || !name ? '' : `<h1 class="title">${esc(name)}</h1>`; return this.doc(title + d.body.innerHTML, `The book opened${shown ? `, with ${this.many(shown, 'picture')}` : ''}.`);
  },
  /** How Palm and Kindle books are packed. */
  palm(d) {
    let out = new Uint8Array(8192), n = 0; const need = k => { if (n + k > out.length) { const o = new Uint8Array(out.length * 2 + k); o.set(out); out = o; } };
    for (let i = 0; i < d.length;) { const c = d[i++]; need(12); if (c >= 1 && c <= 8) { for (let k = 0; k < c && i < d.length; k++) out[n++] = d[i++]; } else if (c < 128) out[n++] = c; else if (c >= 192) { out[n++] = 32; out[n++] = c ^ 128; } else { const x = c << 8 | d[i++], far = x >> 3 & 0x7FF; for (let k = (x & 7) + 3; k--;) { out[n] = out[n - far]; n++; } } }
    return out.subarray(0, n);
  },

  /* ================= pictures: Photoshop, and cameras ================= */

  async photoshop(f) {
    const b = new Uint8Array(await f.arrayBuffer()), v = new DataView(b.buffer), big = v.getUint16(4) === 2, ch = v.getUint16(12), h = v.getUint32(14), w = v.getUint32(18), deep = v.getUint16(22), mode = v.getUint16(24); if (!w || !h || w * h > 6e7 || big || ![1, 3, 4, 9].includes(mode) || ![8, 16].includes(deep)) throw new Error('That kind of Photoshop file cannot be opened here. In Photoshop, save it as PNG or PDF, and bring that in.');
    let o = 26; for (let i = 0; i < 3; i++) o += 4 + v.getUint32(o); const how = v.getUint16(o); o += 2; const px = deep / 8, n = Math.min(ch, mode === 1 ? 1 : mode === 4 ? 4 : 3), planes = []; if (how > 1 || mode === 9) throw new Error('That kind of Photoshop file cannot be opened here. In Photoshop, save it as PNG or PDF, and bring that in.');
    if (!how) for (let c = 0; c < n; c++) { const p = new Uint8Array(w * h); for (let i = 0; i < p.length; i++) p[i] = b[o + (c * w * h + i) * px]; planes.push(p); }
    else { let at = o + ch * h * 2; for (let c = 0; c < n; c++) { const p = new Uint8Array(w * h); for (let y = 0; y < h; y++) { const end = at + v.getUint16(o + (c * h + y) * 2); let x = 0; const put = q => { if (x % px === 0 && x / px < w) p[y * w + x / px] = q; x++; }; while (at < end) { const k = b[at++]; if (k < 128) for (let i = 0; i <= k; i++) put(b[at++]); else if (k > 128) { const q = b[at++]; for (let i = 0; i < 257 - k; i++) put(q); } } at = end; } planes.push(p); } }
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d'), im = x.createImageData(w, h), d = im.data; for (let i = 0, q = 0; i < w * h; i++, q += 4) { if (mode === 4) { const k = planes[3][i]; d[q] = planes[0][i] * k / 255; d[q + 1] = planes[1][i] * k / 255; d[q + 2] = planes[2][i] * k / 255; } else { d[q] = planes[0][i]; d[q + 1] = (planes[1] || planes[0])[i]; d[q + 2] = (planes[2] || planes[0])[i]; } d[q + 3] = 255; } x.putImageData(im, 0, 0);
    return new File([await canvasBlob(c, 'image/png')], f.name.replace(/\.[^.]+$/, '.png'), { type: 'image/png' });
  },
  RAW: /\.(dng|cr2|nef|nrw|arw|orf|rw2|pef|srw|raf)$/i,
  /** The full picture every camera file carries for its own screen. */
  async camera(f) {
    const b = new Uint8Array(await f.arrayBuffer()), v = new DataView(b.buffer); let best = null;
    for (let i = 0; i + 4 < b.length; i++) {
      if (b[i] !== 0xFF || b[i + 1] !== 0xD8 || b[i + 2] !== 0xFF) continue; let o = i + 2, size = null, ok = false;
      while (o + 4 < b.length && b[o] === 0xFF) { const m = b[o + 1], n = v.getUint16(o + 2); if (m === 0xDA) { ok = Boolean(size); o += 2 + n; break; } if (m >= 0xC0 && m <= 0xC2) size = { h: v.getUint16(o + 5), w: v.getUint16(o + 7) }; else if (m === 0xC3) break; o += 2 + n; }
      if (!ok) continue; while (o + 1 < b.length && !(b[o] === 0xFF && b[o + 1] === 0xD9)) o++; if (!best || size.w * size.h > best.w * best.h) best = { ...size, at: i, end: o + 2 }; i = o;
    }
    if (!best || best.w < 300) throw new Error('There was no picture in that camera file that can be shown here.');
    const jpg = new Blob([b.slice(best.at, best.end)], { type: 'image/jpeg' }), name = f.name.replace(/\.[^.]+$/, '.jpg'), inside = String.fromCharCode(...b.subarray(best.at + 6, best.at + 10)) === 'Exif'; let turn = 1;
    if (!inside && (b[0] === 0x49 || b[0] === 0x4D)) { const le = b[0] === 0x49, at = v.getUint32(4, le); if (at + 2 < b.length) for (let i = 0, n = v.getUint16(at, le); i < n && at + 14 + i * 12 < b.length; i++) if (v.getUint16(at + 2 + i * 12, le) === 274) turn = v.getUint16(at + 10 + i * 12, le); }
    const deg = { 3: 180, 6: 90, 8: 270 }[turn]; if (!deg) return { file: new File([jpg], name, { type: 'image/jpeg' }), w: best.w, h: best.h };
    const im = await createImageBitmap(jpg), flat = deg === 180, c = Object.assign(document.createElement('canvas'), { width: flat ? im.width : im.height, height: flat ? im.height : im.width }), x = c.getContext('2d'); x.translate(c.width / 2, c.height / 2); x.rotate(deg * Math.PI / 180); x.drawImage(im, -im.width / 2, -im.height / 2); return { file: new File([await canvasBlob(c, 'image/jpeg', .93)], name, { type: 'image/jpeg' }), w: c.width, h: c.height };
  },

  /* ================= a font, to look at ================= */

  FONT: /\.(ttf|otf|woff2?)$/i,
  async font(f) {
    const face = new FontFace(`Look${Date.now()}`, await f.arrayBuffer()); try { await face.load(); } catch { throw new Error('That font could not be opened. It may be damaged.'); } document.fonts.add(face);
    const SAY = { English: 'The quick brown fox jumps over the lazy dog', Hindi: 'हर दिन एक नई शुरुआत है', Telugu: 'ప్రతి రోజు ఒక కొత్త ఆరంభం', Numbers: '0123456789 ₹ % & @ ! ?' };
    Sheet.open(`<div id="of-font"><h2 id="sheet-title">${esc(f.name)}</h2><p class="sheet-sub">${humanSize(f.size)}. Type your own words to see them in this font.</p>
      <label class="fq-find" style="margin-top:var(--s4)">${icon('i-type')}<input id="of-say" maxlength="80" aria-label="Your words" placeholder="Your words" autocomplete="off"></label>
      <div class="of-face" style="font-family:'${face.family}',sans-serif"><p class="of-big">${esc(SAY.English)}</p>${[34, 24, 17, 13].map(n => `<p style="font-size:${n / 16}rem">${esc(SAY.English)}</p>`).join('')}<p>ABCDEFGHIJKLMNOPQRSTUVWXYZ<br>abcdefghijklmnopqrstuvwxyz<br>${esc(SAY.Numbers)}</p></div>
      <div class="dp-row is-scroll" style="margin-top:var(--s3)">${Object.keys(SAY).map(k => `<button type="button" class="dp-chip" data-say="${k}">${k}</button>`).join('')}</div>
      <button type="button" class="btn btn-ghost" data-keep style="width:100%;margin-top:var(--s4)">${icon('i-import')}Keep it in Fylunor</button></div>`);
    const el = $('#of-font'), lines = $$('.of-face p', el).slice(0, 5), say = t => lines.forEach(p => { p.textContent = t || SAY.English; }); $('#of-say').oninput = e => say(e.target.value);
    el.onclick = e => { const s = e.target.closest('[data-say]'); if (s) { $('#of-say').value = ''; say(SAY[s.dataset.say]); } if (e.target.closest('[data-keep]')) { Sheet.close(); importFiles([f]); } };
    const t = setInterval(() => { if (el.isConnected && Sheet.isOpen) return; clearInterval(t); document.fonts.delete(face); }, 600);
  },

  /* ================= winmail.dat ================= */

  /** The files Outlook hid inside one that nothing else can open. */
  winmail(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), out = []; let o = 6, now = null; const latin = new TextDecoder('windows-1252');
    while (o + 9 <= b.length) { const id = v.getUint32(o + 1, true), n = v.getUint32(o + 5, true), d = b.subarray(o + 9, o + 9 + n); o += 11 + n; if (id === 0x00069002) out.push(now = { name: '', bytes: null }); else if (!now) continue; else if (id === 0x00018010) now.name ||= latin.decode(d).replace(/\0.*$/s, ''); else if (id === 0x0006800F) now.bytes = d; else if (id === 0x00069005) now.name = this.longName(d) || now.name; }
    return out.filter(x => x.bytes);
  },
  longName(d) { const v = new DataView(d.buffer, d.byteOffset, d.byteLength); for (let i = 0; i + 12 < d.length; i++) if ((d[i] === 0x1F || d[i] === 0x1E) && !d[i + 1] && d[i + 2] === 0x07 && d[i + 3] === 0x37 && v.getUint32(i + 4, true) === 1) { const n = v.getUint32(i + 8, true); if (n > 0 && n < 600 && i + 12 + n <= d.length) return new TextDecoder(d[i] === 0x1F ? 'utf-16le' : 'windows-1252').decode(d.subarray(i + 12, i + 12 + n)).replace(/\0.*$/s, ''); } return ''; },

  /* ================= nothing knows it ================= */

  /** Whatever can be read as words, out of a file nothing here opens. */
  async strings(f) {
    const b = new Uint8Array(await f.slice(0, 3e7).arrayBuffer()), out = [], seen = new Set(), put = s => { s = s.trim(); if (s.length < 5 || seen.has(s) || !/[A-Za-z\u00C0-\u024F\u0900-\u0DFF]{3}/.test(s) || (s.match(/[A-Za-z0-9\s.,'-]|[\u0900-\u0DFF]/g) || []).length < s.length * .8) return; seen.add(s); out.push(s); };
    let s = ''; for (let i = 0; i <= b.length && out.length < 4000; i++) { const c = b[i]; if (c >= 32 && c < 127) s += String.fromCharCode(c); else { put(s); s = ''; } }
    for (const from of [0, 1]) { s = ''; for (let i = from; i + 1 < b.length && out.length < 6000; i += 2) { const c = b[i] | b[i + 1] << 8; if (c >= 32 && c < 0x250 && c !== 127 || c >= 0x900 && c < 0xE00) s += String.fromCharCode(c); else { put(s); s = ''; } } put(s); }
    if (!out.length) throw new Error('There were no words to read in that file.'); return this.doc(`<h1 class="title">${esc(f.name)}</h1>${out.map(x => `<p>${esc(x)}</p>`).join('')}`, `${this.many(out.length, 'piece')} of text found. Some will be the file’s own workings.`);
  }
};

/* =========================================================
   Excel's packed kind, .xlsb. The same book as .xlsx, written as numbers
   and not as words. The answers come across; what works them out does not.
   ========================================================= */
const XlsbRead = {
  *recs(b) { let o = 0; while (o < b.length) { let id = b[o++]; if (id & 128) id = id & 127 | (b[o++] & 127) << 7; let n = 0; for (let k = 0; k < 4; k++) { const c = b[o++]; n |= (c & 127) << 7 * k; if (!(c & 128)) break; } yield { id, at: o, n }; o += n; } },
  str(b, v, o) { const n = v.getUint32(o, true); return n === 0xFFFFFFFF ? ['', o + 4] : [new TextDecoder('utf-16le').decode(b.subarray(o + 4, o + 4 + n * 2)), o + 4 + n * 2]; },
  async read(file) {
    const parts = new Map((await Unzip.read(file)).map(e => [e.name.replace(/^\//, ''), e.bytes.slice()])), view = b => new DataView(b.buffer, b.byteOffset, b.byteLength), wb = parts.get('xl/workbook.bin'); if (!wb) throw new Error('That Excel file could not be opened. It may be damaged.');
    const rel = new Map([...new DOMParser().parseFromString(new TextDecoder().decode(parts.get('xl/_rels/workbook.bin.rels') || new Uint8Array()), 'application/xml').getElementsByTagNameNS('*', 'Relationship')].map(r => [r.getAttribute('Id'), r.getAttribute('Target').replace(/^\/xl\//, '')])), tabs = [], words = [], looks = [], codes = {}, fonts = [], fills = []; let day = 0, inXf = false;
    { const v = view(wb); for (const r of this.recs(wb)) { if (r.id === 156) { const [id, o] = this.str(wb, v, r.at + 8), [name] = this.str(wb, v, o); tabs.push({ name, path: `xl/${rel.get(id)}` }); } else if (r.id === 153) day = v.getUint32(r.at, true) & 1 ? 1462 : 0; } }
    const sst = parts.get('xl/sharedStrings.bin'); if (sst) { const v = view(sst); for (const r of this.recs(sst)) if (r.id === 19) words.push(this.str(sst, v, r.at + 1)[0]); }
    const sty = parts.get('xl/styles.bin'); if (sty) {
      const v = view(sty), ink = o => (sty[o] >> 1) === 2 || (sty[o] & 1 && (sty[o] >> 1) === 1) ? `#${[4, 5, 6].map(k => sty[o + k].toString(16).padStart(2, '0')).join('').toUpperCase()}` : null;
      for (const r of this.recs(sty)) {
        if (r.id === 44) codes[v.getUint16(r.at, true)] = this.str(sty, v, r.at + 2)[0]; else if (r.id === 43) fonts.push({ b: v.getUint16(r.at + 4, true) >= 600, i: sty[r.at + 2] & 2, u: sty[r.at + 8], c: ink(r.at + 12) }); else if (r.id === 45) fills.push(v.getUint32(r.at, true) === 1 ? ink(r.at + 4) : null);
        else if (r.id === 617) inXf = true; else if (r.id === 618) inXf = false;
        else if (r.id === 47 && inXf) { const id = v.getUint16(r.at + 2, true), f = fonts[v.getUint16(r.at + 4, true)] || {}, bg = fills[v.getUint16(r.at + 6, true)], al = { 1: 'l', 2: 'c', 3: 'r' }[sty[r.at + 12] & 7]; looks.push({ ...(f.b && { b: 1 }), ...(f.i && { i: 1 }), ...(f.u && { u: 1 }), ...(f.c && f.c !== '#000000' && { c: f.c }), ...(bg && bg !== '#FFFFFF' && { bg }), ...(al && { al }), ...XlsxRead.number(id, codes[id]) }); }
      }
    }
    let cells = 0, cut = 0, made = 0; const sheets = [], E = { 0: '#NULL!', 7: '#DIV/0!', 15: '#VALUE!', 23: '#REF!', 29: '#NAME?', 36: '#NUM!', 42: '#N/A' };
    for (const t of tabs) {
      const b = parts.get(t.path); if (!b || !/worksheets\//.test(t.path)) continue; const v = view(b), s = SheetBook.blank(t.name); let row = 0;
      const put = (o, x) => { const c = v.getUint32(o, true), look = looks[v.getUint32(o + 4, true) & 0xFFFFFF], ref = refOf(c, row); if (look && Object.keys(look).length) s.style[ref] = look; if (x === '' || x === undefined) return; if (++cells > XlsxRead.MAX_CELLS) { cut++; return; } s.cells[ref] = typeof x === 'number' ? look?.nf === 'date' && x >= 1 ? SheetDate.show(x + day) : String(+x.toPrecision(15)) : x; };
      const w = x => { x = x.replace(/\r/g, ''); return x && (x[0] === '=' || x[0] === "'" || readNumber(x) !== null) ? `'${x}` : x; };
      for (const r of this.recs(b)) {
        const o = r.at, d = o + 8; if (r.id >= 8 && r.id <= 11) made++;
        switch (r.id) {
          case 0: row = v.getUint32(o, true); break; case 1: put(o, ''); break;
          case 2: { const n = v.getInt32(d, true); let x; if (n & 2) x = n >> 2; else { const q = new DataView(new ArrayBuffer(8)); q.setInt32(4, n & ~3, true); x = q.getFloat64(0, true); } put(o, n & 1 ? x / 100 : x); break; }
          case 3: case 11: put(o, E[b[d]] || '#N/A'); break; case 4: case 10: put(o, b[d] ? 'TRUE' : 'FALSE'); break; case 5: case 9: put(o, v.getFloat64(d, true)); break; case 6: case 8: put(o, w(this.str(b, v, d)[0])); break; case 7: put(o, w(words[v.getUint32(d, true)] || '')); break;
          case 60: { const px = v.getUint32(o + 8, true) / 256; if (px) for (let c = v.getUint32(o, true); c <= Math.min(v.getUint32(o + 4, true), v.getUint32(o, true) + 60); c++) s.width[colName(c)] = Math.min(420, Math.max(36, Math.round(px * 7 + 12))); break; }
        }
      }
      sheets.push(s);
    }
    if (!sheets.length) throw new Error('That Excel file has no sheets in it.'); const n = sheets.length;
    return { kind: 'sheet', content: SheetBook.save({ sheets, at: 0 }), note: `${n === 1 ? 'The sheet' : `${n} sheets`} opened, with dates and colours.${made ? ` ${made} worked-out answer${made === 1 ? ' is' : 's are'} kept as plain values.` : ''}${cut ? ` ${cut} cells did not fit.` : ''}` };
  }
};

/* =========================================================
   One file from many: the pictures or the PDFs in a packed file
   ========================================================= */
const PackJoin = {
  PIC: /\.(jpe?g|jfif|png|webp|gif|bmp|avif)$/i,
  sorted: l => [...l].sort((a, b) => `${a.path}/${a.name}`.localeCompare(`${b.path}/${b.name}`, undefined, { numeric: true, sensitivity: 'base' })),
  /** Pictures as the pages of one PDF, in the order of their names. */
  async pictures(files) {
    const pdf = await PDFLib.PDFDocument.create(); let bad = 0;
    for (const f of files) {
      try {
        let b = new Uint8Array(await f.arrayBuffer()), png = b[0] === 0x89 && b[1] === 0x50; if (!png && !(b[0] === 0xFF && b[1] === 0xD8)) { const im = await createImageBitmap(f), c = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height }), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0); im.close(); b = new Uint8Array(await (await canvasBlob(c, 'image/jpeg', .9)).arrayBuffer()); png = false; }
        const im = png ? await pdf.embedPng(b) : await pdf.embedJpg(b), k = 595 / Math.min(im.width, im.height), w = im.width * k, h = im.height * k; pdf.addPage([w, h]).drawImage(im, { x: 0, y: 0, width: w, height: h });
      } catch (err) { console.warn(f.name, err); bad++; }
    }
    if (!pdf.getPageCount()) throw new Error('Those pictures could not be read.'); return { bytes: await pdf.save(), pages: pdf.getPageCount(), bad };
  },
  async pdfs(files) {
    const pdf = await PDFLib.PDFDocument.create(); let bad = 0; for (const f of files) { try { const one = await PDFLib.PDFDocument.load(await f.arrayBuffer()); (await pdf.copyPages(one, one.getPageIndices())).forEach(p => pdf.addPage(p)); } catch (err) { console.warn(f.name, err); bad++; } }
    if (!pdf.getPageCount()) throw new Error('Those PDFs could not be joined.'); return { bytes: await pdf.save(), pages: pdf.getPageCount(), bad };
  }
};
