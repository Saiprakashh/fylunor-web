/* Fylunor — a PDF turned back into a document that can be edited.
 *
 * A PDF holds no paragraphs. It says "these letters, here", page by page, and
 * the lines, headings, lists and tables have to be worked out again.
 *
 * TWO WAYS OF KNOWING. A PDF saved by Word, Google Docs and most other office
 * programs carries hidden labels for people who use a screen reader: this is a
 * heading, this is a table row. Where those cover the page they are simply
 * right, so they are used. Where there are none, it is measured: how big the
 * letters are, how far apart the lines stand, what lines up under what.
 *
 * WHAT IS NOT CLAIMED. Colours, drawings and exact positions stay behind, and
 * `note` says so. A page that is only a picture has no letters in it at all:
 * `scanned` is true, and reading it is a job for text recognition.
 *
 * The PDF itself is never changed.
 */
const DocFromPdf = {
  BULLET: /^[\u2022\u25E6\u25AA\u2023\u25CF\u25CB\u25A0\u25A1\u00B7\uF0B7\uF0A7\uF0D8\u2013\u2014*-]$/,
  NUM: /^\(?((?:\d{1,3})|[a-zA-Z]|[ivxIVX]{1,5})[.)]$/,

  async read(bytes, { password, onProgress } = {}) {
    const lib = await PdfView.load(), pdf = await PdfView.open(bytes, password);
    try {
      const pages = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        onProgress?.(i, pdf.numPages);
        const p = await pdf.getPage(i);
        pages.push(await this.page(lib, p));
        p.cleanup?.();
      }
      const letters = pages.reduce((n, p) => n + p.items.reduce((a, x) => a + x.str.trim().length, 0), 0);
      if (letters < 12 * pages.length && pages.some(p => p.covered || p.pics.length)) return { scanned: true, pages: pages.length };
      if (!letters && !pages.some(p => p.pics.length)) return { scanned: true, pages: pages.length };
      return this.build(pages);
    } finally { PdfView.close(pdf); }
  },

  /* ================= what is on one page ================= */
  async page(lib, p) {
    const vp = p.getViewport({ scale: 1 }), H = vp.height, W = vp.width;
    const [ops, content, tree, notes] = await Promise.all([p.getOperatorList(), PdfView.wordsOn(p, { includeMarkedContent: true }), p.getStructTree().catch(() => null), p.getAnnotations().catch(() => [])]);
    const links = notes.filter(a => a.subtype === 'Link' && /^(https?:|mailto:|tel:)/i.test(a.url || a.unsafeUrl || '')).map(a => ({ r: a.rect, url: a.url || a.unsafeUrl }));

    const faces = new Map(), face = name => {
      if (faces.has(name)) return faces.get(name);
      let real = '';
      try { real = p.commonObjs.get(name)?.name || ''; } catch { /* not needed to read the words */ }
      const clean = real.replace(/^[A-Z]{6}\+/, ''), f = { b: /bold|black|heavy|semibold|demi/i.test(clean), i: /italic|oblique/i.test(clean), key: DocHtml.fontKey(clean.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-,]/g, ' ')) };
      faces.set(name, f);
      return f;
    };

    const items = [], stack = [];
    for (const it of content.items) {
      if (it.type) {
        if (it.type === 'endMarkedContent') stack.pop();
        else stack.push({ id: it.id || null, art: it.tag === 'Artifact' });
        continue;
      }
      if (!it.str) { if (it.hasEOL && items.length) items[items.length - 1].eol = true; continue; }
      const [a, b, , d, e, f] = vp.transform ? lib.Util.transform(vp.transform, it.transform) : it.transform;
      // Words written up the side of a page, or a slanted watermark, are not part of the text.
      if (Math.abs(b) > Math.abs(a) * .1) continue;
      const own = face(it.fontName), mc = [...stack].reverse().find(s => s.id);
      const x = { str: it.str, x: e, y: f, w: Math.abs(it.width) || 0, size: Math.round((Math.abs(d) || it.height || 10) * 2) / 2, b: own.b, i: own.i, key: own.key, mc: mc?.id || null, art: stack.some(s => s.art), eol: it.hasEOL };
      const cx = x.x + x.w / 2, cy = H - x.y + x.size * .3, l = links.find(l => cx >= l.r[0] - 1 && cx <= l.r[2] + 1 && cy >= l.r[1] - 2 && cy <= l.r[3] + 2);
      if (l) x.url = l.url;
      items.push(x);
    }
    const { pics, rules, covered } = await this.drawn(lib, p, ops, vp, items);
    return { W, H, items, tree, pics, rules, covered };
  },

  /** The pictures on a page and where they are, and the thin lines that rule a table. */
  async drawn(lib, p, ops, vp, items) {
    const { OPS, Util } = lib, found = [], rules = [], stack = [];
    let m = vp.transform, covered = false;
    const box = (x0, y0, x1, y1) => { const c = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]), xs = c.map(q => q[0]), ys = c.map(q => q[1]); return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; };
    for (let k = 0; k < ops.fnArray.length; k++) {
      const fn = ops.fnArray[k], a = ops.argsArray[k];
      if (fn === OPS.save) stack.push(m);
      else if (fn === OPS.restore) m = stack.pop() || m;
      else if (fn === OPS.transform) m = Util.transform(m, a);
      else if (fn === OPS.paintFormXObjectBegin) { stack.push(m); if (a?.[0]) m = Util.transform(m, a[0]); }
      else if (fn === OPS.paintFormXObjectEnd) m = stack.pop() || m;
      else if (fn === OPS.paintImageXObject) found.push({ id: a[0], ...box(0, 0, 1, 1) });
      else if (fn === OPS.constructPath && a?.[2]) { const q = a[2], r = box(q[0], q[1], q[2], q[3]); if ((r.h < 2 && r.w > 20) || (r.w < 2 && r.h > 6) || (r.w > 20 && r.h > 8 && r.h < 90)) rules.push(r); }
    }
    const pics = [], area = vp.width * vp.height;
    for (const f of found) {
      if (f.w * f.h > area * .8) { covered = true; continue; }      // a scan, or a background
      if (f.w < 18 || f.h < 18) continue;
      // Hindi and Telugu from this app are drawn, with the real words lying behind them.
      if (f.h < 70 && items.some(t => t.str.trim() && t.x + t.w / 2 > f.x && t.x + t.w / 2 < f.x + f.w && t.y > f.y && t.y <= f.y + f.h + 2)) continue;
      const src = pics.length < 60 && await this.picture(p, f.id);
      if (src) pics.push({ ...f, src });
    }
    return { pics, rules, covered };
  },

  async picture(p, id) {
    const store = id.startsWith('g_') ? p.commonObjs : p.objs;
    const o = await Promise.race([new Promise(r => { try { store.get(id, r); } catch { r(null); } }), new Promise(r => setTimeout(r, 6000, null))]);
    if (!o || !(o.width > 8) || !(o.height > 8)) return '';
    const k = Math.min(1, 1600 / Math.max(o.width, o.height)), c = document.createElement('canvas');
    let from = o.bitmap;
    if (!from && o.data) {
      const n = o.width * o.height, d = new Uint8ClampedArray(n * 4), s = o.data;
      if (s.length >= n * 4) d.set(s.subarray(0, n * 4));
      else if (s.length >= n * 3) for (let i = 0, j = 0; i < n; i++) { d[i * 4] = s[j++]; d[i * 4 + 1] = s[j++]; d[i * 4 + 2] = s[j++]; d[i * 4 + 3] = 255; }
      else { const row = (o.width + 7) >> 3; for (let i = 0; i < n; i++) { const v = s[row * Math.floor(i / o.width) + ((i % o.width) >> 3)] >> (7 - (i % o.width) % 8) & 1 ? 255 : 0; d.set([v, v, v, 255], i * 4); } }
      from = document.createElement('canvas'); from.width = o.width; from.height = o.height;
      from.getContext('2d').putImageData(new ImageData(d, o.width, o.height), 0, 0);
    }
    if (!from) return '';
    c.width = Math.max(1, Math.round(o.width * k)); c.height = Math.max(1, Math.round(o.height * k));
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(from, 0, 0, c.width, c.height);
    const px = x.getImageData(0, 0, c.width, c.height).data;
    let clear = false; for (let i = 3; i < px.length && !clear; i += 4 * 7) clear = px[i] < 250;
    return clear || px.length < 200000 ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', .86);
  },

  /* ================= lines ================= */
  /** Items standing on one line, left to right, parted where there is a wide gap. */
  lines(items) {
    const rows = [];
    for (const it of [...items].filter(t => t.str.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) {
      const near = rows.slice(-4).find(r => Math.abs(r.y - it.y) < Math.max(r.size, it.size) * .45 && !(Math.min(r.size, it.size) > 0 && Math.abs(r.y - it.y) > Math.min(r.size, it.size) * .75));
      if (near) { near.items.push(it); if (it.size > near.size) { near.size = it.size; near.y = it.y; } } else rows.push({ y: it.y, size: it.size, items: [it] });
    }
    return rows.sort((a, b) => a.y - b.y).map(r => {
      r.items.sort((a, b) => a.x - b.x);
      const segs = [];
      for (const it of r.items) {
        const s = segs[segs.length - 1];
        if (s && it.x - s.x1 < Math.max(9, r.size * 1.25)) { s.items.push(it); s.x1 = Math.max(s.x1, it.x + it.w); } else segs.push({ x0: it.x, x1: it.x + it.w, items: [it] });
      }
      return { ...r, segs, x0: segs[0].x0, x1: Math.max(...segs.map(s => s.x1)) };
    });
  },

  /** Pieces of text with one look each. */
  runs(items, line = null) {
    const out = [];
    let was = null;
    for (const it of items) {
      let t = it.str.replace(/\s+/g, ' ');
      if (it.note) {
        // Its number is made again by the page, so the one that was printed goes.
        const l = out[out.length - 1]; if (l && it.num && l.t.trimEnd().endsWith(it.num)) { l.t = l.t.trimEnd().slice(0, -it.num.length).trimEnd(); if (!l.t) out.pop(); }
        out.push({ t: '', note: it.note, b: false, i: false, url: '', sup: false }); was = null; continue;
      }
      if (was) {
        const same = Math.abs(was.y - it.y) < Math.max(was.size, it.size) * .45, gap = it.x - (was.x + was.w);
        if ((!same || gap > it.size * .14) && !/\s$/.test(out[out.length - 1]?.t || ' ') && !/^\s/.test(t)) t = ` ${t}`;
      }
      const size = line?.size || Math.max(...items.map(x => x.size)), up = it.size <= size * .75 && was && was.y - it.y > size * .15 && t.trim();
      const last = out[out.length - 1], look = { b: it.b, i: it.i, url: it.url || '', sup: Boolean(up) };
      if (last && !last.note && (['b', 'i', 'url', 'sup'].every(k => last[k] === look[k]) || !t.trim())) last.t += t; else if (t) out.push({ t, ...look });
      was = it;
    }
    return out;
  },

  /** Two stretches of text become one. A word split at the end of a line is made whole. */
  add(to, more) {
    const a = to[to.length - 1], b = more[0];
    if (!a || !b) return to.concat(more);
    const cut = /[\p{Ll}]-$/u.test(a.t) && /^\p{Ll}/u.test(b.t);
    if (cut) a.t = a.t.slice(0, -1); else if (!/\s$/.test(a.t) && !/^\s/.test(b.t)) a.t += ' ';
    for (const r of more) { const l = to[to.length - 1]; if (!l.note && !r.note && ['b', 'i', 'url', 'sup'].every(k => l[k] === r[k])) l.t += r.t; else to.push({ ...r }); }
    return to;
  },
  /** A sign of Hindi or Telugu never stands apart from its letter. */
  whole(s) { return s.replace(/(\p{L}\p{M}*) +(?=\p{M})/gu, '$1'); },
  plain(runs) { return runs.map(r => r.t).join('').replace(/\s+/g, ' ').trim(); },
  html(runs, { bold = false } = {}) {
    const list = runs.map(r => ({ ...r, t: this.whole(r.t.replace(/\s+/g, ' ')) })).filter(r => r.t || r.note);
    if (list.length) { list[0].t = list[0].t.trimStart(); list[list.length - 1].t = list[list.length - 1].t.trimEnd(); }
    return list.map(r => {
      if (r.note) return `<sup class="fn" data-note="${esc(r.note)}">1</sup>`;
      let h = esc(r.t);
      if (!r.t.trim()) return h;
      if (r.sup) h = `<sup>${h}</sup>`;
      if (r.i) h = `<i>${h}</i>`;
      if (r.b && !bold) h = `<b>${h}</b>`;
      return r.url ? `<a href="${esc(r.url)}">${h}</a>` : h;
    }).join('');
  },

  /* ================= the whole document ================= */
  build(pages) {
    const size = this.usual(pages.flatMap(p => p.items.filter(t => !t.art)), t => t.size, t => t.str.trim().length) || 11;
    const key = this.usual(pages.flatMap(p => p.items), t => t.key, t => t.key ? t.str.trim().length : 0) || 'sans';
    const edge = this.edges(pages);
    const doc = { size, key, blocks: [], tagged: 0 };
    pages.forEach((p, n) => {
      const items = p.items.filter(t => !t.art && !edge.drop.has(t));
      let blocks = p.tree && !this.measure && this.tagged(p, items, doc);
      if (blocks) doc.tagged++; else blocks = this.measured(p, items, doc);
      this.place(blocks, p, items);
      if (n && doc.blocks.length) this.carry(doc.blocks, blocks, p); else doc.blocks.push(...blocks);
    });
    this.levels(doc);

    const first = pages[0], land = first.W > first.H, near = (list, d) => list.reduce((a, b) => d(b) < d(a) ? b : a);
    const text = pages.map(p => p.items.filter(t => !t.art && !edge.drop.has(t) && t.str.trim())).filter(l => l.length);
    const left = Math.min(...text.map(l => Math.min(...l.map(t => t.x)))), margin = !Number.isFinite(left) ? 'normal' : left < 50 ? 'narrow' : left > 88 ? 'wide' : 'normal';
    const page = {
      size: near(Object.keys(PAPER_SIZES), k => Math.abs(PAPER_SIZES[k].w - Math.min(first.W, first.H)) + Math.abs(PAPER_SIZES[k].h - Math.max(first.W, first.H))),
      orient: land ? 'landscape' : 'portrait', margin, font: key, header: edge.header, footer: edge.footer, numbers: edge.numbers || pages.length > 1
    };
    const type = DocHtml.typeDiff(doc.type); if (type) page.type = type;
    const pics = doc.blocks.filter(b => b.kind === 'pic').length, tables = doc.blocks.filter(b => b.kind === 'table').length;
    const got = [tables && `${tables} table${tables === 1 ? '' : 's'}`, pics && `${pics} picture${pics === 1 ? '' : 's'}`].filter(Boolean).join(' and ');
    return {
      kind: 'doc', content: DocHtml.clean(this.write(doc.blocks, doc)) || '<p><br></p>', page, pages: pages.length, tagged: doc.tagged === pages.length,
      note: `The words, headings and lists were read from the PDF${got ? `, with ${got}` : ''}. Text colours, drawings and exact positions were not kept, so check it against the original.`
    };
  },

  usual(list, of, weight) { const n = new Map(); for (const x of list) { const k = of(x); if (k) n.set(k, (n.get(k) || 0) + weight(x)); } let best = null, top = 0; for (const [k, v] of n) if (v > top) { best = k; top = v; } return best; },

  /** What is written again on every page belongs to the page setup, not the text. */
  edges(pages) {
    const drop = new Set(), out = { drop, header: '', footer: '', numbers: false }, same = new Map(), said = [];
    const tidy = s => s.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim();
    pages.forEach((p, n) => {
      const labelled = p.tree && p.items.some(t => t.art), all = this.lines(p.items);
      for (const [i, l] of all.entries()) {
        // Standing clear of the text, unless the PDF itself says it is no part of it.
        const clear = (a, b) => !a || !b || b.y - a.y > Math.max(a.size, b.size) * 1.9, art = l.items.every(t => t.art);
        const top = !labelled && l.y < p.H * .1 && clear(l, all[i + 1]), foot = !labelled && l.y > p.H * .9 && clear(all[i - 1], l);
        if (!(top || foot || art)) continue;
        // Labels in a chart are no part of the text either, but no header.
        if (art && l.y > p.H * .13 && l.y < p.H * .87) { for (const t of l.items) drop.add(t); continue; }
        const text = this.plain(this.runs(l.items, l)), k = `${top || (art && l.y < p.H / 2) ? 'T' : 'F'}${tidy(text)}`;
        if (!same.has(k)) same.set(k, []);
        same.get(k).push({ n, l, text, art });
      }
    });
    for (const [k, list] of same) {
      const often = new Set(list.map(x => x.n)).size, art = list.some(x => x.art), body = k.slice(1);
      const page = /^(page )?#( ?(of|\/) ?#)?$|^- ?# ?-$/i.test(body);
      if (!art && !(often > 1 && often >= pages.length * .5) && !(page && k[0] === 'F' && /[a-z/]/i.test(body))) continue;
      for (const x of list) for (const t of x.l.items) drop.add(t);
      if (page) { out.numbers = true; continue; }
      if (!art) for (const x of list) said.push(...x.l.items);
      if (/#/.test(body) && new Set(list.map(x => x.text)).size > 1) out.numbers = true;
      const text = new Set(list.map(x => x.text)).size > 1 ? body.replace(/\s*[|\u2013\u2014-]?\s*(page )?#( ?(of|\/) ?#)?\s*$/i, '').replace(/#/g, '').trim() : list[0].text, side = k[0] === 'T' ? 'header' : 'footer', max = side === 'header' ? 90 : 70;
      if (text && !out[side].includes(text)) out[side] = [out[side], text].filter(Boolean).join(' \u00B7 ').slice(0, max);
    }
    // One line a page and nothing else, like a set of signs: then those lines are the text.
    if (said.length && !pages.some(p => p.items.some(t => !t.art && t.str.trim() && !drop.has(t)))) { for (const t of said) drop.delete(t); out.header = out.footer = ''; }
    return out;
  },

  /* ================= from the hidden labels ================= */
  tagged(p, items, doc) {
    const by = new Map();
    for (const t of items) if (t.mc) { if (!by.has(t.mc)) by.set(t.mc, []); by.get(t.mc).push(t); }
    const used = new Set(), out = [];
    const all = node => { const list = []; const go = n => { if (n.type === 'content') { for (const t of by.get(n.id) || []) { used.add(t); list.push(t); } } else {
      // A footnote is written at the foot of the page and labelled where it belongs.
      const i = list.length;
      for (const c of n.children || []) go(c);
      if (/^(Note|FENote|Footnote|Endnote)$/.test(n.role || '')) { const its = list.splice(i), t = this.plain(this.runs(its)), n = /^(\S{1,3})\s+/.exec(t)?.[1] || ''; if (t && its.length) list.push({ ...its[0], str: '\u200B', note: n ? t.slice(n.length).trim() : t, num: n, w: 0 }); }
    } }; go(node); return list; };
    const ground = this.ground(p, items);
    const text = (items, kind, extra = {}) => {
      if (!items.some(t => t.str.trim())) return null;
      const ls = this.lines(items), runs = this.runs(items);
      return { kind, runs, y: ls[0].y - ls[0].size, size: this.usual(items, t => t.size, t => t.str.trim().length), bold: items.every(t => t.b || !t.str.trim()), italic: items.every(t => t.i || !t.str.trim()), key: this.usual(items, t => t.key, t => t.str.length), ls, align: kind === 'li' ? '' : this.side(ls, ground), ...extra };
    };
    const list = (node, lv) => {
      for (const li of node.children || []) {
        if (li.role === 'L') { list(li, lv + 1); continue; }
        if (li.role !== 'LI') { walk(li); continue; }
        const subs = [], own = [], label = [];
        const go = n => { for (const c of n.children || []) { if (c.role === 'L') subs.push(c); else if (c.role === 'Lbl') label.push(...all(c)); else if (c.type === 'content') own.push(...all(c)); else go(c); } };
        go(li);
        const b = text(own.length ? own : label, 'li');
        if (b) { const m = this.marker(label.map(t => t.str).join('').trim()) || this.lead(b); out.push({ ...b, lv, list: m?.kind || 'ul', n: m?.n, as: m?.as, done: m?.done }); }
        for (const s of subs) list(s, lv + 1);
      }
    };
    const table = node => {
      const rows = [];
      const go = n => {
        for (const c of n.children || []) {
          if (c.role !== 'TR') { go(c); continue; }
          const row = [];
          for (const d of c.children || []) if (/^T[HD]$/.test(d.role)) { const its = all(d), ls = this.lines(its); row.push({ th: d.role === 'TH', runs: this.runs(its), lines: this.paras(ls), y: ls[0]?.y }); }
          if (!row.every(c => c.th)) for (const c of row) c.th = false;
          if (row.some(c => c.runs.length)) rows.push(row);
        }
      };
      go(node);
      const ys = rows.flat().map(c => c.y).filter(Boolean);
      if (rows.length) out.push({ kind: 'table', rows, y: Math.min(...ys) - 12, plain: !this.ruled(p, Math.min(...ys) - 14, Math.max(...ys) + 6) });
    };
    const walk = node => {
      const r = node.role || '';
      if (r === 'L') return list(node, 0);
      if (r === 'Table') return table(node);
      const inner = (node.children || []).some(c => c.role && !/^(Span|Link|Reference|Annot|Em|Strong|Sub|Lbl|Quote|Note|Formula|Ruby|Figure)$/.test(c.role));
      if (/^(Artifact|Figure)$/.test(r) && !inner) { const its = all(node); if (r === 'Figure' && its.length > 3) { const b = text(its, 'p'); if (b) out.push(b); } return; }
      if (inner || /^(Root|Document|Part|Sect|Div|Art|TOC|NonStruct|StructTreeRoot)$/.test(r)) { for (const c of node.children || []) c.type === 'content' ? push(text(all(c), 'p')) : walk(c); return; }
      if (/^(TOCI)$/.test(r)) { all(node); doc.toc = true; if (!out.some(b => b.kind === 'toc')) out.push({ kind: 'toc', y: by.get(node.children?.[0]?.id)?.[0]?.y || 0 }); return; }
      const h = /^H([1-6])$/.exec(r);
      push(text(all(node), h ? 'h' : r === 'Title' ? 'title' : r === 'Caption' ? 'caption' : /^(BlockQuote)$/.test(r) ? 'blockquote' : 'p', h ? { lv: Math.min(3, +h[1]) } : {}));
    };
    const push = b => {
      if (!b) return;
      if (b.kind === 'p') { const m = this.lead(b); if (m) { out.push({ ...b, kind: 'li', list: m.kind, n: m.n, as: m.as, done: m.done, lv: 0, px: b.ls[0].x0, align: '' }); return; } }
      out.push(b);
    };
    walk(p.tree);
    const n = l => l.reduce((a, t) => a + t.str.trim().length, 0), whole = n(items);
    if (whole && n([...used]) < whole * .9) return null;
    return out;
  },

  /* ================= from where things stand ================= */
  /** The left and right edge of the text, and the usual step from line to line. */
  ground(p, items) {
    const ls = this.lines(items);
    if (!ls.length) return { L: 72, R: p.W - 72, step: 0 };
    const L = this.usual(ls, l => Math.round(l.x0), () => 1), xs = ls.map(l => l.x1).sort((a, b) => a - b), R = xs[Math.floor(xs.length * .97)] ?? xs[xs.length - 1];
    const steps = ls.slice(1).map((l, i) => l.y - ls[i].y).filter((d, i) => d > 3 && d < ls[i].size * 2.6);
    return { L: Math.min(L, ...ls.slice(0, 0)), R, step: this.usual(steps, d => Math.round(d * 2) / 2, () => 1) || 0 };
  },
  side(ls, { L, R }) {
    const mid = (L + R) / 2, w = R - L;
    if (w < 60) return '';
    if (ls.every(l => Math.abs((l.x0 + l.x1) / 2 - mid) < 7 && l.x0 > L + 12)) return 'center';
    if (ls.every(l => Math.abs(l.x1 - R) < 6 && l.x0 > L + w * .3)) return 'right';
    if (ls.length > 2 && ls.slice(0, -1).every(l => Math.abs(l.x1 - R) < 2.2)) return 'justify';
    return '';
  },

  marker(s) {
    if (/^[\u2610\u2611\u2612\u2713\u2714]$/.test(s)) return { kind: 'todo', done: s !== '\u2610' };
    if (this.BULLET.test(s) || s === 'o') return { kind: 'ul' };
    const m = this.NUM.exec(s);
    if (!m) return null;
    const v = m[1], roman = /^[ivx]+$/i.test(v) && (v.length > 1 || /^i$/i.test(v)), low = v === v.toLowerCase();
    if (/^\d/.test(v)) return { kind: 'ol', n: +v, as: 'dc' };
    if (roman) return { kind: 'ol', n: [...v.toLowerCase()].reduce((a, c, i, l) => { const d = { i: 1, v: 5, x: 10 }, x = d[c], y = d[l[i + 1]] || 0; return a + (x < y ? -x : x); }, 0), as: low ? 'lr' : 'ur' };
    return { kind: 'ol', n: v.toLowerCase().charCodeAt(0) - 96, as: low ? 'la' : 'ua' };
  },
  /** A bullet or a number at the start of some text, taken off it. */
  lead(b) {
    const s = b.runs.map(r => r.t).join(''), m = /^\s*(\S{1,6})\s+(?=\S)/.exec(s), k = m && this.marker(m[1]);
    if (!k || (m[1] === 'o' && b.ls?.[0]?.segs.length < 2) || (/^[-\u2013\u2014*]$/.test(m[1]) && s.length < 4)) return null;
    let cut = m[0].length;
    while (cut > 0 && b.runs.length) { const r = b.runs[0]; if (r.t.length <= cut) { cut -= r.t.length; b.runs.shift(); } else { b.runs[0] = { ...r, t: r.t.slice(cut) }; cut = 0; } }
    return k;
  },

  ruled(p, top, foot) { return p.rules.filter(r => r.y + r.h > top - 4 && r.y < foot + 10).length > 2; },

  measured(p, items, doc) {
    const out = [];
    for (const band of this.bands(p, this.lines(items))) out.push(...this.flow(p, band, doc));
    return out;
  },

  /** Text in two columns, read down one and then the other. A line across both parts them. */
  bands(p, ls) {
    if (ls.length < 8) return [ls];
    const x0 = Math.min(...ls.map(l => l.x0)), x1 = Math.max(...ls.map(l => l.x1)), w = x1 - x0;
    let best = null;
    for (let x = x0 + w * .35; x <= x0 + w * .65; x += 4) {
      const segs = ls.flatMap(l => l.segs), over = segs.filter(s => s.x0 < x - 2 && s.x1 > x + 2), l = segs.filter(s => s.x1 <= x + 2), r = segs.filter(s => s.x0 >= x - 2);
      const wide = list => list.length > 5 && list.filter(s => s.x1 - s.x0 > w * .3).length > list.length * .55;
      if (over.length > ls.length * .25 || !wide(l) || !wide(r)) continue;
      if (!best || over.length < best.over) best = { x, over: over.length };
    }
    if (!best) return [ls];
    const out = [];
    let left = [], right = [];
    const shut = () => { if (left.length) out.push(left); if (right.length) out.push(right); left = []; right = []; };
    const part = (l, segs) => ({ ...l, segs, items: segs.flatMap(s => s.items), x0: segs[0].x0, x1: segs[segs.length - 1].x1, size: Math.max(...segs.flatMap(s => s.items.map(i => i.size))) });
    for (const l of ls) {
      if (l.segs.some(s => s.x0 < best.x - 2 && s.x1 > best.x + 2)) { shut(); out.push([l]); continue; }
      const a = l.segs.filter(s => s.x1 <= best.x + 2), b = l.segs.filter(s => s.x0 >= best.x - 2);
      if (a.length) left.push(part(l, a)); if (b.length) right.push(part(l, b));
    }
    shut();
    return out.reduce((all, b) => { const last = all[all.length - 1]; if (b.length === 1 && last?.length && last.over) last.push(b[0]); else { if (b.length === 1) b.over = true; all.push(b); } return all; }, []);
  },

  flow(p, ls, doc) {
    const out = [], ground = this.ground(p, ls.flatMap(l => l.items)), { L, R, step } = ground;
    let cur = null;
    const end = () => { if (cur) { cur.align = cur.kind === 'li' ? '' : this.side(cur.ls, ground); out.push(cur); } cur = null; };
    for (let i = 0; i < ls.length; i++) {
      const l = ls[i], t = this.table(p, ls, i);
      if (t) { end(); out.push(t.block); i = t.to; continue; }
      const mark = l.segs.length > 1 && this.marker(this.plain(this.runs(l.segs[0].items))), was = ls[i - 1];
      const bold = l.items.every(x => x.b || !x.str.trim()), italic = l.items.every(x => x.i || !x.str.trim()), size = this.usual(l.items, x => x.size, x => x.str.trim().length) || l.size;
      const runs = this.runs(l.items, l), said = this.plain(runs), first = /^\s*(\S+)\s+\S/.exec(said)?.[1] || '', num = !mark && this.marker(first);
      const lone = num && !(num.as !== 'dc' && num.n > 26) && (num.kind !== 'ol' || /[.)]$/.test(first));
      const near = cur && was && l.y - was.y <= Math.max(step * 1.22, l.size * 1.3) && l.y > was.y;
      const word = (/^\S+/.exec(said)?.[0].length || 1) * size * .5, full = was && R - was.x1 < word + size * .8 + 6;
      const lined = cur && (cur.kind === 'li' ? l.x0 > cur.px + 4 && Math.abs(l.x0 - (cur.tx || l.x0)) < 7 : Math.abs(l.x0 - cur.ls[cur.ls.length - 1].x0) < 4 || (cur.ls.length === 1 && l.x0 < cur.ls[0].x0 && Math.abs(l.x0 - L) < 6) || this.side([...cur.ls, l], ground) === 'center');
      if (near && lined && !mark && !lone && (full || this.side([...cur.ls, l], ground) === 'center') && Math.abs(size - cur.size) < .8 && bold === cur.bold) {
        cur.runs = this.add(cur.runs, runs); cur.ls.push(l); cur.italic &&= italic;
        if (cur.kind === 'li') cur.tx = l.x0;
        continue;
      }
      end();
      const base = { kind: 'p', runs, y: l.y - l.size, size, bold, italic, key: this.usual(l.items, x => x.key, x => x.str.length), ls: [l], after: i + 1 < ls.length ? ls[i + 1].y - l.y : 99, before: was ? l.y - was.y : 99 };
      const head = size > doc.size * 1.12 || (bold && said.length < 90 && !/[.,;:]$/.test(said) && l.x1 < R - 12);
      if (mark || (lone && !head)) {
        const m = this.lead(base) || mark;
        cur = { ...base, kind: 'li', list: m.kind, n: m.n, as: m.as, done: m.done, px: l.x0, tx: mark ? l.segs[1].x0 : 0 };
      } else cur = base;
    }
    end();
    return out;
  },

  /** Lines with gaps that line up, from line `i` on, read as the rows of a table. */
  table(p, ls, i) {
    const cellish = l => l.segs.length > 1 && !this.marker(this.plain(this.runs(l.segs[0].items)));
    if (!cellish(ls[i])) return null;
    let cols = ls[i].segs.map(s => ({ x0: s.x0, x1: s.x1 })), to = i, multi = 1;
    const over = (s, c) => s.x0 < c.x1 + 2 && s.x1 > c.x0 - 2;
    for (let k = i + 1; k < ls.length; k++) {
      const l = ls[k];
      if (l.y - ls[k - 1].y > l.size * 4.2) break;
      const next = cols.map(c => ({ ...c }));
      let ok = true;
      for (const s of l.segs) {
        const hit = next.filter(c => over(s, c));
        if (hit.length > 1) { ok = false; break; }
        if (hit.length) { hit[0].x0 = Math.min(hit[0].x0, s.x0); hit[0].x1 = Math.max(hit[0].x1, s.x1); } else next.push({ x0: s.x0, x1: s.x1 });
      }
      next.sort((a, b) => a.x0 - b.x0);
      if (l.segs.length === 1 && l.size > ls[k - 1].size * 1.1) break;
      if (!ok || next.some((c, n) => n && c.x0 < next[n - 1].x1 + 3)) break;
      if (l.segs.length === 1 && (!cols.some(c => over(l.segs[0], c)) || (over(l.segs[0], cols[0]) && !(ls[k + 1] && cellish(ls[k + 1]) && l.y - ls[k - 1].y < l.size * 2.4)))) break;
      cols = next; to = k; if (l.segs.length > 1) multi++;
    }
    while (to > i && ls[to].segs.length === 1 && over(ls[to].segs[0], cols[0])) { to--; }
    if (multi < 2 || cols.length > 14) return null;
    const used = ls.slice(i, to + 1), rows = [], top = used[0].y - used[0].size, foot = used[used.length - 1].y, plain = !this.ruled(p, top, foot);
    // Lines drawn between the rows say where one ends better than any guess.
    const bars = plain ? [] : p.rules.filter(r => r.h < 2 && r.w > 20 && r.y > top - 6 && r.y < foot + 12).map(r => r.y);
    let was = null;
    for (const l of used) {
      const at = l.segs.map(s => cols.findIndex(c => over(s, c)));
      const parted = was && bars.some(y => y > was.y && y < l.y), many = bars.length > 2;
      const more = was && (many ? !parted : (!at.includes(0) || at.length < cols.length * .5) && l.y - was.y < l.size * 1.7);
      if (!more) rows.push(cols.map(() => ({ runs: [], lines: [], b: true })));
      const row = rows[rows.length - 1];
      l.segs.forEach((s, n) => { const c = row[at[n]], r = this.runs(s.items, l); c.runs = c.runs.length ? this.add(c.runs, r) : r; c.b &&= s.items.every(x => x.b || !x.str.trim()); c.x0 = s.x0; c.x1 = s.x1; });
      was = l;
    }
    // A heading over figures lined up on the right can look like a column of its own.
    for (let k = cols.length - 2; k >= 0; k--) {
      const a = rows.filter(r => r[k].runs.length), b = rows.filter(r => r[k + 1].runs.length);
      if (rows.length < 3 || a.some(r => b.includes(r)) || Math.min(a.length, b.length) > 1) continue;
      for (const r of rows) { if (!r[k].runs.length) r[k] = r[k + 1]; r.splice(k + 1, 1); }
      cols[k] = { x0: cols[k].x0, x1: Math.max(cols[k].x1, cols[k + 1].x1) }; cols.splice(k + 1, 1);
    }
    if (cols.length < 2) return null;
    const head = rows.length > 1 && rows[0].every(c => !c.runs.length || c.b) && !rows[1].every(c => !c.runs.length || c.b);
    rows.forEach((r, n) => r.forEach((c, k) => { c.th = head && !n; const w = cols[k]; if (c.runs.length && !c.th && /^[\p{Sc}\s\d,.()%-]+$/u.test(this.plain(c.runs)) && Math.abs(c.x1 - w.x1) < 2 && c.x0 > w.x0 + 4) c.align = 'right'; }));
    const all = cols[cols.length - 1].x1 - cols[0].x0, wide = cols.map((c, k) => ((k + 1 < cols.length ? cols[k + 1].x0 : c.x1) - c.x0) / all * 100);
    return { to, block: { kind: 'table', rows, y: top, plain, wide } };
  },

  /** The lines of a cell as its paragraphs: parted where a line stops short. */
  paras(ls) {
    if (!ls.length) return [];
    const R = Math.max(...ls.map(l => l.x1)), out = [];
    ls.forEach((l, i) => { const r = this.runs(l.items, l), was = ls[i - 1], next = (/^\S+/.exec(this.plain(r))?.[0].length || 1) * l.size * .5; if (was && R - was.x1 < next + l.size) out[out.length - 1] = this.add(out[out.length - 1], r); else out.push(r); });
    return out;
  },

  /** Pictures go between the words they stood between. */
  place(blocks, p, items) {
    const { L, R } = this.ground(p, items);
    for (const f of p.pics) {
      const w = Math.max(10, Math.min(100, Math.round(f.w / Math.max(80, R - L) * 100))), mid = f.x + f.w / 2, c = (L + R) / 2;
      const b = { kind: 'pic', src: f.src, y: f.y, w, align: w > 92 ? '' : Math.abs(mid - c) < 14 ? 'center' : f.x > c ? 'right' : '' };
      const at = blocks.findIndex(x => (x.y ?? 0) > f.y + f.h * .5);
      if (at < 0) blocks.push(b); else blocks.splice(at, 0, b);
    }
  },

  /** The top of a page goes on from the foot of the one before, when it does. */
  carry(all, more, p) {
    let a = all.length - 1;
    while (a > 0 && all[a].kind === 'pic') a--;
    const last = all[a], next = more[0];
    if (last && next && last.kind === 'table' && next.kind === 'table' && last.rows[0].length === next.rows[0].length) {
      const say = r => r.map(c => this.plain(c.runs)).join('|');
      if (say(next.rows[0]) === say(last.rows[0])) next.rows.shift();
      last.rows.push(...next.rows); more.shift();
    } else if (last && next && last.runs && next.runs && (last.kind === next.kind || (last.kind === 'li' && next.kind === 'p')) && /^(p|li|blockquote)$/.test(last.kind) && !next.list && Math.abs(last.size - next.size) < .8 && last.bold === next.bold
      && !/[.!?:\u0964\u0965"\u201D]\s*$/.test(this.plain(last.runs)) && /^[\p{Ll}\p{Lo},(\d]/u.test(this.plain(next.runs)) && this.plain(last.runs).length > 40) {
      last.runs = this.add(last.runs, next.runs); more.shift();
    }
    all.push(...more);
  },

  /* ================= headings ================= */
  /** Which blocks are headings, how deep, and how each kind looks in this document. */
  levels(doc) {
    // Lines of dots leading to a number are a contents list, which is made again from the headings.
    const dots = b => b.kind === 'p' && /[.\u2026_]{4,}\s*\d+/.test(this.plain(b.runs)), lines = doc.blocks.filter(dots);
    if (lines.length > 1) { const at = doc.blocks.indexOf(lines[0]); doc.blocks = doc.blocks.filter(b => !dots(b)); doc.blocks.splice(at, 0, { kind: 'toc' }); }
    const { blocks, size: body } = doc, type = structuredClone(DOC_TYPE);
    const say = b => this.plain(b.runs), text = blocks.filter(b => b.runs);
    if (!text.some(b => b.kind === 'h')) {
      const head = text.filter(b => b.kind === 'p' && b.ls.length < 4 && say(b).length < 160 && /\p{L}/u.test(say(b)) && (b.size > body * 1.12 || (b.bold && b.size >= body * .95 && say(b).length < 90 && !/[.,;]$/.test(say(b)) && (b.before === undefined || b.before > (b.ls[0].size || body) * 1.35) && b.align !== 'right')));
      // Where everything is bold, bold says nothing.
      const loud = text.filter(b => b.bold && b.size <= body * 1.12).length > text.length * .4;
      const use = head.filter(b => b.size > body * 1.12 || !loud);
      const steps = [...new Set(use.map(b => Math.round(b.size)))].sort((a, b) => b - a), top = use.filter(b => Math.round(b.size) === steps[0]);
      if (steps.length > 1 && top.length === 1 && blocks.indexOf(top[0]) < 4 && top[0].size > body * 1.35) { top[0].kind = 'title'; steps.shift(); }
      for (const b of use) if (b.kind !== 'title') { b.kind = 'h'; b.lv = Math.min(3, steps.indexOf(Math.round(b.size)) + 1); }
    } else if (!text.some(b => b.kind === 'title')) {
      // The biggest line before the first heading is the title, whatever it was labelled.
      const first = text.findIndex(b => b.kind === 'h'), big = text.slice(0, Math.max(1, first)).filter(b => b.kind === 'p' && b.size > body * 1.5 && say(b).length < 160).sort((a, b) => b.size - a.size)[0];
      if (big) big.kind = 'title';
    }
    const ones = text.filter(b => b.kind === 'h' && b.lv === 1);
    if (!text.some(b => b.kind === 'title') && ones.length === 1 && text.indexOf(ones[0]) < 2 && text.some(b => b.kind === 'h' && b.lv > 1) && ones[0].size > body * 1.5) ones[0].kind = 'title';
    const t = text.findIndex(b => b.kind === 'title'), sub = t >= 0 && text[t + 1];
    if (sub && sub.kind === 'p' && !sub.list && say(sub).length < 110 && sub.ls.length < 3 && (sub.size > body * 1.05 || sub.align === 'center') && text[t].align === sub.align) sub.kind = 'subtitle';

    const seen = (kind, list) => {
      if (!list.length) return;
      const o = type[kind];
      o.size = this.usual(list, b => b.size, b => say(b).length) || o.size;
      o.bold = list.filter(b => b.bold).length * 2 > list.length; o.italic = list.filter(b => b.italic).length * 2 > list.length;
      const key = this.usual(list, b => b.key, () => 1); if (key && key !== doc.key) o.font = key;
      if (list.length > 1 || kind === 'title') { const c = list.filter(b => b.align === 'center').length; if (c * 2 > list.length) o.align = 'center'; }
    };
    for (const k of [1, 2, 3]) seen(`h${k}`, blocks.filter(b => b.kind === 'h' && b.lv === k));
    seen('title', blocks.filter(b => b.kind === 'title')); seen('subtitle', blocks.filter(b => b.kind === 'subtitle'));
    type.p.size = type.li.size = body; type.blockquote.size = body;
    doc.type = type;
  },

  /* ================= writing it down ================= */
  write(blocks, doc) {
    const out = [];
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (b.kind === 'li') {
        const run = [];
        while (blocks[i]?.kind === 'li') run.push(blocks[i++]);
        i--;
        out.push(this.lists(run)); continue;
      }
      if (b.kind === 'toc') { out.push('<ol class="toc"><li>\u00A0</li></ol>'); continue; }
      if (b.kind === 'pic') { out.push(`<p${b.align ? ` style="text-align:${b.align}"` : ''}><img src="${b.src}" alt="" style="width:${b.w}%"></p>`); continue; }
      if (b.kind === 'table') { out.push(this.tableHtml(b)); continue; }
      const kind = b.kind === 'h' ? `h${b.lv}` : b.kind, t = doc.type[kind] || doc.type.p, align = (b.align || 'left') !== (t.align || 'left') ? b.align || 'left' : '';
      const [open, shut] = { title: ['h1 class="title"', 'h1'], subtitle: ['p class="subtitle"', 'p'], caption: ['p class="caption"', 'p'] }[kind] || [kind, kind];
      let inner = this.html(b.runs, { bold: t.bold });
      if (kind !== 'p' && t.italic) inner = inner.replace(/<\/?i>/g, '');
      if (!inner) continue;
      if (/^(p|h\d|title|subtitle)$/.test(kind) && b.size && Math.abs(b.size - t.size) >= 1) inner = `<span style="font-size:${b.size}pt">${inner}</span>`;
      out.push(`<${open}${align ? ` style="text-align:${align}"` : ''}>${inner}</${shut}>`);
    }
    return out.join('');
  },

  lists(run) {
    if (run.some(b => b.px !== undefined)) {
      // How deep an item is, from how far in its bullet stands.
      const steps = [...new Set(run.map(b => Math.round((b.px ?? 0) / 6) * 6))].sort((a, b) => a - b).filter((x, i, l) => !i || x - l[i - 1] > 6);
      for (const b of run) if (b.px !== undefined) b.lv = Math.max(0, steps.findLastIndex(x => x <= (b.px ?? 0) + 5));
    }
    const make = (i, lv) => {
      let html = '', open = '';
      const shut = () => `</${open === 'ol' ? 'ol' : 'ul'}>`;
      while (i < run.length && run[i].lv >= lv) {
        const b = run[i];
        if (open !== b.list) { if (open) html += shut(); open = b.list; html += open === 'todo' ? '<ul class="todo">' : open === 'ol' ? `<ol class="${b.as || 'dc'}"${b.n > 1 ? ` start="${b.n}"` : ''}>` : '<ul>'; }
        html += `<li${b.done ? ' data-done' : ''}>${this.html(b.runs) || '<br>'}`; i++;
        if (i < run.length && run[i].lv > lv) { const r = make(i, run[i].lv); html += r.html; i = r.i; }
        html += '</li>';
      }
      return { html: html + (open ? shut() : ''), i };
    };
    let html = '', i = 0;
    while (i < run.length) { const r = make(i, Math.min(...run.slice(i, i + 1).map(b => b.lv))); html += r.html; i = r.i; }
    return html;
  },

  tableHtml(b) {
    const n = Math.max(...b.rows.map(r => r.length)), wide = b.wide?.length === n ? `<colgroup>${b.wide.map(w => `<col style="width:${Math.max(4, Math.round(w * 10) / 10)}%">`).join('')}</colgroup>` : '';
    return `<table${b.plain ? ' class="plain"' : ''}>${wide}<tbody>${b.rows.map(r => `<tr>${Array.from({ length: n }, (_, k) => {
      const c = r[k] || { runs: [] }, tag = c.th ? 'th' : 'td', parts = c.lines?.length > 1 ? c.lines.map(x => this.html(x, { bold: c.th })).filter(Boolean) : null;
      return `<${tag}${c.align ? ` style="text-align:${c.align}"` : ''}>${(parts ? parts.join('<br>') : this.html(c.runs, { bold: c.th })) || '<br>'}</${tag}>`;
    }).join('')}</tr>`).join('')}</tbody></table>`;
  }
};
