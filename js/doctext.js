/* Fylunor — plain text, Markdown and web pages as documents.
 *
 * Each becomes the vocabulary in js/dochtml.js, so what comes out can be
 * edited, printed and saved like anything written here. The file itself is
 * kept beside the copy, as with every other format.
 */
const DocText = {
  EXT: /^(txt|text|md|markdown|html?|xhtml)$/,

  async read(file) {
    const ext = Formats.ext(file.name), text = await this.letters(file);
    if (/^(x?html?)$/.test(ext) || (/^txt$/.test(ext) && /^\s*<(!doctype html|html)[\s>]/i.test(text))) return this.html(text);
    if (/^(md|markdown)$/.test(ext)) return { kind: 'doc', content: DocHtml.clean(this.md(text)) || '<p><br></p>', note: 'Headings, lists, tables and links came across from the Markdown.' };
    return { kind: 'doc', content: this.plain(text), note: 'The words and paragraphs came across. Plain text has no styles of its own.' };
  },

  /** The letters in a file. Notepad has written three different kinds over the years. */
  async letters(file) {
    const b = new Uint8Array(await file.arrayBuffer());
    if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(b);
    if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder('utf-16be').decode(b);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(b).replace(/^\uFEFF/, ''); }
    catch { return new TextDecoder('windows-1252').decode(b); }
  },

  plain(text) {
    const lines = text.replace(/\r\n?/g, '\n').replace(/\f/g, '\n').replace(/\n+$/, '').split('\n');
    // Lines all cut at much the same length were wrapped by a program, not by the writer.
    const in2 = lines.filter((l, i) => l.trim() && lines[i + 1]?.trim()), cut = in2.filter(l => l.trimEnd().length >= 55 && l.length <= 100).length;
    const wrapped = in2.length > 3 && cut > in2.length * .7, out = [];
    let cur = '';
    const end = () => { if (cur) out.push(cur); cur = ''; };
    for (const l of lines) {
      if (!l.trim()) { end(); continue; }
      const item = /^\s*([-*\u2022]|\d{1,3}[.)])\s+/.test(l);
      if (!wrapped || item) { end(); cur = l.trimEnd(); if (!wrapped) end(); } else cur = cur ? `${cur} ${l.trim()}` : l.trimEnd();
    }
    end();
    return this.items(out.map(l => l.replace(/\t/g, '\u2003'))) || '<p><br></p>';
  },

  /** Lines that begin with a dash or a number, three or more together, are a list. */
  items(lines) {
    let html = '';
    for (let i = 0; i < lines.length; i++) {
      const kind = l => /^\s*[-*\u2022]\s+\S/.test(l || '') ? 'ul' : /^\s*\d{1,3}[.)]\s+\S/.test(l || '') ? 'ol' : '';
      const k = kind(lines[i]);
      let n = i; while (k && kind(lines[n]) === k) n++;
      if (k && n - i > 1 && (k === 'ul' || +/\d+/.exec(lines[i])[0] <= 1)) { html += `<${k}>${lines.slice(i, n).map(l => `<li>${esc(l.replace(/^\s*([-*\u2022]|\d{1,3}[.)])\s+/, ''))}</li>`).join('')}</${k}>`; i = n - 1; } else html += `<p>${esc(lines[i])}</p>`;
    }
    return html;
  },

  html(text) {
    const d = new DOMParser().parseFromString(text, 'text/html');
    // The menus and footers of a saved web page are not the article.
    for (const n of d.querySelectorAll('nav,aside,footer,script,style,noscript,form,button,[hidden],[aria-hidden="true"]')) n.remove();
    const main = d.querySelector('main,article,[role="main"]'), from = main && main.textContent.trim().length > 200 ? main : d.body;
    const pics = from.querySelectorAll('img:not([src^="data:"])').length;
    return { kind: 'doc', content: DocHtml.clean(from.innerHTML) || '<p><br></p>', note: `The words, headings, lists and tables came across.${pics ? ' Pictures kept on the internet were left out.' : ''}` };
  },

  /* ---------- Markdown ---------- */
  md(text) {
    const lines = text.replace(/\r\n?/g, '\n').replace(/^---\n[^]*?\n---\n/, '').split('\n');
    return this.blocks(lines);
  },

  blocks(lines) {
    let html = '', i = 0;
    const bar = l => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l || '') && /\|/.test(l), mark = /^(\s*)([-*+]|\d{1,9}[.)])\s+/;
    while (i < lines.length) {
      const l = lines[i];
      if (!l.trim()) { i++; continue; }
      const fence = /^\s*(```+|~~~+)/.exec(l);
      if (fence) { const body = []; i++; while (i < lines.length && !lines[i].trim().startsWith(fence[1])) body.push(lines[i++]); i++; html += `<pre>${esc(body.join('\n'))}</pre>`; continue; }
      const h = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(l);
      if (h) { html += `<h${Math.min(3, h[1].length)}>${this.line(h[2])}</h${Math.min(3, h[1].length)}>`; i++; continue; }
      if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(l)) { html += '<hr>'; i++; continue; }
      if (/^\s{0,3}>/.test(l)) { const q = []; while (i < lines.length && lines[i].trim() && (/^\s{0,3}>/.test(lines[i]) || q.length)) q.push(lines[i++].replace(/^\s{0,3}>\s?/, '')); html += q.join('\n').split(/\n\s*\n/).map(p => `<blockquote>${this.para(p.split('\n'))}</blockquote>`).join(''); continue; }
      if (l.includes('|') && bar(lines[i + 1])) {
        const cells = r => r.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|')), head = cells(l), side = cells(lines[i + 1]).map(c => /^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : '');
        const row = (r, t) => `<tr>${head.map((_, n) => `<${t}${side[n] ? ` style="text-align:${side[n]}"` : ''}>${this.line(r[n] || '') || '<br>'}</${t}>`).join('')}</tr>`;
        html += `<table><tbody>${row(head, 'th')}`; i += 2;
        while (i < lines.length && lines[i].includes('|') && lines[i].trim()) html += row(cells(lines[i++]), 'td');
        html += '</tbody></table>'; continue;
      }
      if (mark.test(l)) { const [out, n] = this.list(lines, i); html += out; i = n; continue; }
      if (lines[i + 1] && /^\s{0,3}(=+|-{2,})\s*$/.test(lines[i + 1])) { html += `<h${lines[i + 1].includes('=') ? 1 : 2}>${this.line(l.trim())}</h${lines[i + 1].includes('=') ? 1 : 2}>`; i += 2; continue; }
      const p = [];
      while (i < lines.length && lines[i].trim() && !/^\s{0,3}(#{1,6}\s|>|```|~~~)/.test(lines[i]) && !(p.length && mark.test(lines[i]))) p.push(lines[i++]);
      html += `<p>${this.para(p)}</p>`;
    }
    return html;
  },

  /** One list, with the lists inside it, from line `i` on. */
  list(lines, i) {
    const M = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/, wide = s => s.replace(/\t/g, '    ').length, first = M.exec(lines[i]), at = wide(first[1]), ol = /\d/.test(first[2]);
    const tag = ol ? 'ol' : 'ul', todo = /^\[[ xX]\]\s/.test(first[3]), from = ol ? parseInt(first[2], 10) : 1;
    let html = `<${tag}${todo ? ' class="todo"' : ''}${from > 1 ? ` start="${from}"` : ''}>`;
    while (i < lines.length) {
      const m = M.exec(lines[i]);
      if (!m || wide(m[1]) < at || (wide(m[1]) < at + 2 && /\d/.test(m[2]) !== ol)) break;
      const done = /^\[([ xX])\]\s+/.exec(m[3]), text = [done ? m[3].slice(done[0].length) : m[3]];
      let sub = ''; i++;
      while (i < lines.length) {
        const n = M.exec(lines[i]);
        if (n && wide(n[1]) >= at + 2) { const [h, to] = this.list(lines, i); sub += h; i = to; continue; }
        if (n || !lines[i].trim() || !/^\s/.test(lines[i])) break;
        text.push(lines[i++].trim());
      }
      html += `<li${done && done[1] !== ' ' ? ' data-done' : ''}>${this.para(text)}${sub}</li>`;
      let gap = i; while (gap < lines.length && !lines[gap].trim()) gap++;
      if (gap > i && M.test(lines[gap] || '') && wide(M.exec(lines[gap])[1]) >= at) i = gap;
    }
    return [`${html}</${tag}>`, i];
  },

  /** Two spaces at the end of a line keep the break. Any other is only wrapping. */
  para(lines) { return this.line(lines.map((l, n) => n === lines.length - 1 ? l.trim() : / {2,}$|\\$/.test(l) ? `${l.trim().replace(/\\$/, '')}\u0001` : `${l.trim()} `).join('')).replace(/\u0001/g, '<br>'); },

  line(s) {
    const keep = [], hold = h => { keep.push(h); return `\u0002${keep.length - 1}\u0003`; };
    s = s.replace(/\\([\\`*_{}[\]()#+\-.!|~>])/g, (m, c) => hold(esc(c)));
    s = s.replace(/(`+)(.+?)\1/g, (m, t, c) => hold(`<span style="font-family:'Courier New'">${esc(c.trim())}</span>`));
    s = s.replace(/!\[([^\]]*)\]\([^)]*\)/g, (m, a) => a);
    s = s.replace(/\[([^\]]+)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g, (m, t, u) => /^(https?:|mailto:|tel:)/i.test(u) ? `${hold(`<a href="${esc(u)}">`)}${t}${hold('</a>')}` : t);
    s = s.replace(/<((?:https?:|mailto:)[^>\s]+)>/g, (m, u) => hold(`<a href="${esc(u)}">${esc(u.replace(/^mailto:/, ''))}</a>`));
    s = esc(s.replace(/<\/?(?:br|p|div|span|b|i|sub|sup)\b[^>]*>/gi, t => /^<br/i.test(t) ? '\u0001' : ''));
    s = s.replace(/(\*\*|__)(?=\S)(.+?)(?<=\S)\1/g, '<b>$2</b>').replace(/(?<![\p{L}\p{N}*])\*(?=\S)(.+?)(?<=\S)\*(?!\*)/gu, '<i>$1</i>').replace(/(?<![\p{L}\p{N}_])_(?=\S)(.+?)(?<=\S)_(?![\p{L}\p{N}_])/gu, '<i>$1</i>').replace(/~~(?=\S)(.+?)(?<=\S)~~/g, '<s>$1</s>');
    for (let n = 0; n < 3; n++) s = s.replace(/\u0002(\d+)\u0003/g, (m, k) => keep[k]);
    return s;
  }
};
