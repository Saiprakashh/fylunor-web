/* Fylunor — Word files from before 2007 (.doc).
 *
 * The old format is a small disk in a file, with the letters in one place and
 * notes about them in another. This reads the letters, the paragraphs, which
 * of them are headings, what is bold or slanted, and tables.
 *
 * Pictures, fonts and page layout stay behind, and the note says so. The file
 * is only ever read: the original is kept as it came.
 */
const DocOld = {
  is(b) { return b[0] === 0xD0 && b[1] === 0xCF && b[2] === 0x11 && b[3] === 0xE0; },

  async read(file) {
    const b = new Uint8Array(await file.arrayBuffer());
    if (!this.is(b)) throw new Error('That does not look like a Word file.');
    const bad = () => new Error('That old Word file could not be read. Open it in Word, save it as .docx, and bring that in.');
    let disk;
    try { disk = this.disk(b); } catch { throw bad(); }
    const main = disk.get('WordDocument');
    if (!main) throw bad();
    const v = this.view(main);
    if (v.getUint16(0, true) !== 0xA5EC) throw bad();
    const flags = v.getUint16(10, true);
    if (flags & 0x100) throw new Error('That Word file is locked with a password. Remove the password in Word first, then bring it in again.');
    if (v.getUint16(2, true) < 0xC1) throw new Error('That file is from a very old Word, before 1997. Open it in Word, save it as .docx, and bring that in.');
    const table = disk.get(flags & 0x200 ? '1Table' : '0Table');
    if (!table) throw bad();
    try { return this.build(main, v, table); } catch (err) { console.warn(err); throw bad(); }
  },
  view(u) { return new DataView(u.buffer, u.byteOffset, u.byteLength); },

  /* ---------- the disk in the file ---------- */
  /** Every stream by its name; with `paths`, by the folders it is in too (an email's attachments all use the same names). */
  disk(b, paths = false) {
    const v = this.view(b), big = 1 << v.getUint16(30, true), small = 1 << v.getUint16(32, true), END = 0xFFFFFFFA, at = s => (s + 1) * big;
    const fatAt = [];
    for (let i = 0; i < 109; i++) { const s = v.getUint32(76 + i * 4, true); if (s < END) fatAt.push(s); }
    let d = v.getUint32(68, true);
    for (let guard = 0; d < END && guard < 5000; guard++) { for (let i = 0; i < big / 4 - 1; i++) { const s = v.getUint32(at(d) + i * 4, true); if (s < END) fatAt.push(s); } d = v.getUint32(at(d) + big - 4, true); }
    const next = s => { const f = fatAt[Math.floor(s / (big / 4))]; return f === undefined ? 0xFFFFFFFE : v.getUint32(at(f) + (s % (big / 4)) * 4, true); };
    const chain = (s, step) => { const out = [], seen = new Set(); while (s < END && !seen.has(s)) { seen.add(s); out.push(s); s = step(s); } return out; };
    const read = s => { const list = chain(s, next), o = new Uint8Array(list.length * big); list.forEach((x, i) => o.set(b.subarray(at(x), at(x) + big), i * big)); return o; };
    const dir = read(v.getUint32(48, true)), dv = this.view(dir), files = [];
    for (let o = 0; o + 128 <= dir.length; o += 128) {
      const n = dv.getUint16(o + 64, true), type = dir[o + 66];
      if (!n || !type) continue;
      let name = ''; for (let i = 0; i < n / 2 - 1; i++) name += String.fromCharCode(dv.getUint16(o + i * 2, true));
      files.push({ name, type, ix: o / 128, left: dv.getUint32(o + 68, true), right: dv.getUint32(o + 72, true), child: dv.getUint32(o + 76, true), start: dv.getUint32(o + 116, true), size: dv.getUint32(o + 120, true) });
    }
    if (paths) {
      const by = new Map(files.map(f => [f.ix, f])), todo = [[files.find(f => f.type === 5)?.child, '']], done = new Set();
      while (todo.length) { const [i, dir] = todo.pop(), f = by.get(i); if (!f || done.has(i)) continue; done.add(i); todo.push([f.left, dir], [f.right, dir]); if (f.type === 1) todo.push([f.child, `${dir}${f.name}/`]); f.name = dir + f.name; }
    }
    const root = files.find(f => f.type === 5), mini = root && root.start < END ? read(root.start) : new Uint8Array(), mfAt = v.getUint32(60, true), mf = mfAt < END ? read(mfAt) : new Uint8Array(4), mv = this.view(mf), out = new Map();
    for (const f of files) if (f.type === 2) {
      let o;
      if (f.size < v.getUint32(56, true)) { const list = chain(f.start, s => s * 4 + 4 <= mf.length ? mv.getUint32(s * 4, true) : 0xFFFFFFFE); o = new Uint8Array(list.length * small); list.forEach((x, i) => o.set(mini.subarray(x * small, x * small + small), i * small)); }
      else o = read(f.start);
      if (!out.has(f.name)) out.set(f.name, o.slice(0, f.size));
    }
    return out;
  },

  /* ---------- the words and what is said about them ---------- */
  build(main, v, table) {
    const tv = this.view(table), fc = i => [v.getUint32(154 + i * 8, true), v.getUint32(158 + i * 8, true)], length = v.getUint32(76, true);
    // The text is in pieces, in the order they were typed rather than read.
    const [clx, clxLen] = fc(33), pieces = [];
    let o = clx;
    while (o < clx + clxLen && table[o] === 1) o += 3 + tv.getUint16(o + 1, true);
    if (table[o] !== 2) throw new Error('no pieces');
    const len = tv.getUint32(o + 1, true), n = (len - 4) / 12, base = o + 5;
    for (let i = 0; i < n; i++) {
      const from = tv.getUint32(base + i * 4, true), to = tv.getUint32(base + i * 4 + 4, true), raw = tv.getUint32(base + (n + 1) * 4 + i * 8 + 2, true), thin = Boolean(raw & 0x40000000);
      pieces.push({ from, to, thin, at: thin ? (raw & 0x3FFFFFFF) / 2 : raw });
    }
    const one = new TextDecoder('windows-1252');
    let text = ''; const where = [];                       // where[i]: how far into the file letter i is
    for (const p of pieces) {
      const size = p.to - p.from;
      text += p.thin ? one.decode(main.subarray(p.at, p.at + size)) : new TextDecoder('utf-16le').decode(main.slice(p.at, p.at + size * 2));
      for (let i = 0; i < size; i++) where.push(p.at + i * (p.thin ? 1 : 2));
      if (text.length !== where.length) throw new Error('lost count');
    }
    text = text.slice(0, length);
    const marks = this.pages(main, v, tv, ...fc(13), false), looks = this.pages(main, v, tv, ...fc(12), true), counted = this.lists(tv, table, fc(73), fc(74));
    const find = (list, at) => { let a = 0, b = list.length - 1; while (a <= b) { const m = (a + b) >> 1; if (at < list[m].from) b = m - 1; else if (at >= list[m].to) a = m + 1; else return list[m]; } return null; };

    const out = [];
    let run = [], quiet = 0, table2 = null, row = [], cell = [], lists = [];
    // Items one after another, each with how deep it is, into lists inside lists.
    const nest = (l, deep) => {
      let h = '', tag = '';
      for (let i = 0; i < l.length;) {
        let k = i + 1; while (k < l.length && l[k].lv > deep) k++;
        const t = l[i].num ? 'ol' : 'ul'; if (t !== tag) { h += `${tag ? `</${tag}>` : ''}<${t}>`; tag = t; }
        h += `<li>${l[i].html}${k > i + 1 ? nest(l.slice(i + 1, k), Math.min(...l.slice(i + 1, k).map(x => x.lv))) : ''}</li>`; i = k;
      }
      return h + (tag ? `</${tag}>` : '');
    };
    const flush = () => { if (lists.length) { out.push(nest(lists, Math.min(...lists.map(x => x.lv)))); lists = []; } };
    const words = () => { const h = run.map(r => { let t = esc(r.t).replace(/\n/g, '<br>'); if (!r.t.trim()) return t; if (r.i) t = `<i>${t}</i>`; if (r.b) t = `<b>${t}</b>`; return t; }).join(''); run = []; return h; };
    const shut = () => { if (table2?.length) out.push(`<table><tbody>${table2.map(r => `<tr>${r.map(c => `<td>${c || '<br>'}</td>`).join('')}</tr>`).join('')}</tbody></table>`); table2 = null; row = []; cell = []; };
    let pics = 0;
    for (let i = 0; i < text.length; i++) {
      const c = text[i], code = c.charCodeAt(0);
      // Between 19 and 20 is an instruction to Word. Between 20 and 21 is what it shows.
      if (code === 19) { quiet++; continue; }
      if (code === 20) { if (quiet) quiet--; continue; }
      if (code === 21) continue;
      if (quiet) continue;
      if (code === 1 || code === 8) { pics++; continue; }
      if (code === 13 || code === 7 || code === 12) {
        const p = find(marks, where[i]), said = p?.say || {}, html = words();
        if (said.table || code === 7) {
          flush(); table2 ||= [];
          if (code === 7) { if (said.end) { if (row.length) table2.push(row); row = []; cell = []; } else { cell.push(html); row.push(cell.filter(Boolean).join('<br>')); cell = []; } } else cell.push(html);
          continue;
        }
        shut();
        const st = p?.style || 0;
        if (st >= 1 && st <= 9 && html) { flush(); out.push(`<h${Math.min(3, st)}>${html.replace(/<\/?b>/g, '')}</h${Math.min(3, st)}>`); }
        else if (said.list && html) lists.push({ html, lv: said.lv || 0, num: counted(said.list, said.lv || 0) });
        else { flush(); out.push(html ? `<p${said.side ? ` style="text-align:${said.side}"` : ''}>${html}</p>` : '<p><br></p>'); }
        if (code === 12 && i < text.length - 1) out.push('<hr class="pb">');
        continue;
      }
      const t = code === 11 ? '\n' : code === 30 ? '\u2011' : code === 31 ? '' : code === 9 ? '\u2003' : code < 32 ? '' : c;
      if (!t) continue;
      const l = find(looks, where[i])?.say || {}, last = run[run.length - 1];
      if (l.hide) continue;
      if (last && last.b === Boolean(l.b) && last.i === Boolean(l.i)) last.t += t; else run.push({ t, b: Boolean(l.b), i: Boolean(l.i) });
    }
    const rest = words(); if (rest) out.push(`<p>${rest}</p>`);
    shut(); flush();
    return { kind: 'doc', content: DocHtml.clean(out.join('')) || '<p><br></p>', note: `This is an old kind of Word file. Its words, headings, lists and tables came across.${pics ? ` ${pics} picture${pics === 1 ? '' : 's'} did not.` : ''} Fonts and page layout were not kept.` };
  },

  /** Tells whether a list, at one of its levels, is numbered rather than bulleted. */
  lists(tv, table, [lst, lstLen], [lfo, lfoLen]) {
    const kinds = new Map(), ids = [];
    try {
      if (lstLen) {
        const n = tv.getUint16(lst, true), each = [];
        for (let i = 0; i < n; i++) each.push([tv.getInt32(lst + 2 + i * 28, true), table[lst + 2 + i * 28 + 26] & 1 ? 1 : 9]);
        let p = lst + 2 + n * 28;
        for (const [id, levels] of each) {
          const l = [];
          for (let k = 0; k < levels; k++) { l.push(table[p + 4]); const more = table[p + 24] + table[p + 25]; p += 28 + more; p += 2 + tv.getUint16(p, true) * 2; }
          kinds.set(id, l);
        }
      }
      if (lfoLen) for (let i = 0, n = tv.getUint32(lfo, true); i < n; i++) ids.push(tv.getInt32(lfo + 4 + i * 16, true));
    } catch { /* then every list is a bulleted one */ }
    return (at, lv) => { const l = kinds.get(ids[at - 1]), k = l?.[Math.min(lv, l.length - 1)]; return k !== undefined && k !== 23 && k !== 255; };
  },

  /** What is said about each stretch, from the pages of notes the file keeps. */
  pages(main, v, tv, at, len, chars) {
    const n = (len - 4) / 8, out = [];
    for (let i = 0; i < n; i++) {
      const page = (tv.getUint32(at + (n + 1) * 4 + i * 4, true) & 0x3FFFFF) * 512, runs = main[page + 511];
      for (let k = 0; k < runs; k++) {
        const from = v.getUint32(page + k * 4, true), to = v.getUint32(page + k * 4 + 4, true), b = main[page + (runs + 1) * 4 + k * (chars ? 1 : 13)] * 2;
        if (!b) { out.push({ from, to, style: 0, say: {} }); continue; }
        let p = page + b, size = main[p++];
        if (chars) { out.push({ from, to, say: this.say(main, v, p, p + size) }); continue; }
        size = size ? size * 2 - 1 : main[p++] * 2;
        out.push({ from, to, style: v.getUint16(p, true), say: this.say(main, v, p + 2, p + size) });
      }
    }
    return out.sort((a, b) => a.from - b.from);
  },

  say(main, v, p, end) {
    const out = {};
    while (p + 2 < end) {
      const op = v.getUint16(p, true), kind = op >> 13; p += 2;
      let size = [1, 1, 2, 4, 2, 2, 0, 3][kind];
      if (kind === 6) size = op === 0xD608 ? v.getUint16(p, true) + 1 : main[p] + 1;
      const x = main[p];
      if (op === 0x0835) out.b = x === 1 || x === 0x81; else if (op === 0x0836) out.i = x === 1 || x === 0x81; else if (op === 0x083C) out.hide = x === 1;
      else if (op === 0x2416) out.table = Boolean(x); else if (op === 0x2417) out.end = Boolean(x);
      else if (op === 0x2403 || op === 0x2461) out.side = { 1: 'center', 2: 'right', 3: 'justify' }[x] || '';
      else if (op === 0x460B) { const n = v.getUint16(p, true); out.list = n < 2047 ? n : 0; } else if (op === 0x260A) out.lv = x;
      p += size;
    }
    return out;
  }
};
