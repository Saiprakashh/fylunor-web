/* Fylunor — everybody's answers: counted, listed, and read back from PDFs.
 *
 * A PDF made with "PDF to send" has a box for every answer, named after its
 * question. Whoever gets it fills it in with any PDF app and sends it back, and
 * the boxes are read here. Nothing goes through a server.
 */
const FormBack = {
  /** The answers in a PDF that was made from this form, or why there are none. */
  async read(d, file) {
    const L = PDFLib, buf = new Uint8Array(await file.arrayBuffer());
    if (PdfSec.isEncrypted(buf)) return { why: 'It is locked with a password' };
    let form; try { form = (await L.PDFDocument.load(buf, { updateMetadata: false })).getForm(); } catch { return { why: 'It could not be read' }; }
    const got = new Map(); for (const q of form.getFields()) got.set(q.getName(), q);
    const mine = d.fields.filter(f => FormKit.asks(f)), key = (f, ...at) => ['fy_' + f.id, ...at].join('~');
    if (![...got.keys()].some(k => mine.some(f => k === key(f) || k.startsWith(key(f) + '~')))) return { why: got.size ? 'It is not from this form' : 'It has no boxes. It may have been printed or scanned' };
    const text = k => { const q = got.get(k); try { if (q instanceof L.PDFTextField) return (q.getText() || '').trim(); if (q instanceof L.PDFDropdown) return q.getSelected()[0] || ''; } catch { try { return q.acroField.getValue()?.decodeText?.().trim() || ''; } catch { /* unreadable */ } } return ''; };
    const on = k => { const q = got.get(k); try { return q instanceof L.PDFCheckBox && q.isChecked(); } catch { return false; } };
    const pick = k => { const q = got.get(k); try { return q instanceof L.PDFRadioGroup ? q.getSelected() : undefined; } catch { return undefined; } };
    const out = {};
    for (const f of mine) {
      let v;
      switch (f.type) {
        case 'choice': case 'drop': { const i = pick(key(f)), own = text(key(f, 'say')); v = i === 'o' ? own || 'Other' : i !== undefined ? f.options[+i] : own; break; }
        case 'yesno': { const i = pick(key(f)); v = i === '0' ? 'Yes' : i === '1' ? 'No' : ''; break; }
        case 'multi': { const own = text(key(f, 'say')); v = f.options.filter((_, i) => on(key(f, i))); if (own || on(key(f, 'o'))) v.push(own || 'Other'); break; }
        case 'checkbox': v = on(key(f, 0)) || ''; break;
        case 'stars': { const i = pick(key(f)); v = i === undefined ? '' : +i + 1; break; }
        case 'scale': { const i = pick(key(f)); v = i === undefined ? '' : +i + f.min; break; }
        case 'grid': { v = {}; f.rows.forEach((_, r) => { const i = pick(key(f, r)); if (i !== undefined && f.options[+i]) v[r] = f.options[+i]; }); if (!Object.keys(v).length) v = ''; break; }
        case 'table': { v = Array.from({ length: Math.max(f.start, 4) }, (_, r) => f.cols.map((c, i) => c.type === 'amount' ? '' : c.type === 'date' ? this.day(text(key(f, r, i))) : text(key(f, r, i)))); while (v.length && !v[v.length - 1].some(Boolean)) v.pop(); break; }
        case 'date': v = this.day(text(key(f))); break;
        case 'time': v = this.clock(text(key(f))); break;
        case 'total': case 'photo': case 'sign': break;
        default: v = text(key(f));
      }
      if (v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)) out[f.id] = v;
    }
    return Object.keys(out).length ? { answers: out } : { why: 'Nothing was filled in' };
  },
  /** "24/12/2026" or "24 Dec 2026", kept as it was typed when it cannot be read. */
  day(t) {
    const p = n => String(n).padStart(2, '0'), ok = (y, m, d) => { const x = new Date(y, m - 1, d); return x.getMonth() === m - 1 && x.getDate() === d ? `${y}-${p(m)}-${p(d)}` : t; };
    let m = /^(\d{1,2})[\/.\-\s](\d{1,2})[\/.\-\s](\d{4})$/.exec(t); if (m) return ok(+m[3], +m[2], +m[1]);
    m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t); if (m) return ok(+m[1], +m[2], +m[3]);
    m = /^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]{3})[a-z]*,?\s+(\d{4})$/i.exec(t); if (m) { const k = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[2].toLowerCase()); if (k >= 0 && k % 3 === 0) return ok(+m[3], k / 3 + 1, +m[1]); }
    return t;
  },
  clock(t) { const m = /^(\d{1,2})(?:[:.](\d\d))?\s*(am|pm)?$/i.exec(t); if (!m || +m[1] > 23 || (!m[2] && !m[3])) return t; let h = +m[1]; if (/pm/i.test(m[3] || '') && h < 12) h += 12; if (/am/i.test(m[3] || '') && h === 12) h = 0; return `${String(h).padStart(2, '0')}:${m[2] || '00'}`; },

  /* ================= counted ================= */
  /** What everyone said to one question. */
  count(d, f, list) {
    const K = FormKit, T = s => K.tr(d, s), sets = list.filter(e => K.shown(d, f, e.answers)), v = sets.map(e => e.answers[f.id]), has = v.filter(x => f.type === 'total' || K.given(f, x)), out = { n: f.type === 'total' ? sets.filter(e => K.total(d, f, e.answers) !== null).length : has.length, of: sets.length };
    const tally = (names, all) => names.map(o => ({ label: o, n: all.filter(x => x === o).length }));
    if (/^(choice|drop|multi|yesno|checkbox)$/.test(f.type)) { const all = f.type === 'checkbox' ? v.map(x => x === true ? 'Ticked' : 'Not ticked') : has.flat(), names = f.type === 'yesno' ? ['Yes', 'No'] : f.type === 'checkbox' ? ['Ticked', 'Not ticked'] : f.options, more = all.filter(x => !names.includes(x)); out.bars = tally(names, all); if (/^(yesno|checkbox)$/.test(f.type)) for (const b of out.bars) b.label = T(b.label); if (more.length) out.bars.push({ label: T('Other'), n: more.length }); if (f.type === 'checkbox') out.n = sets.length; }
    if (/^(stars|scale)$/.test(f.type)) { const lo = f.type === 'stars' ? 1 : f.min, hi = f.type === 'stars' ? f.top : f.max; out.bars = Array.from({ length: hi - lo + 1 }, (_, i) => ({ label: String(i + lo), n: has.filter(x => x === i + lo).length })); out.mean = has.length ? K.round(has.reduce((a, b) => a + b, 0) / has.length) : null; out.top = hi; }
    if (/^(number|money|total|table)$/.test(f.type)) { const n = sets.map(e => f.type === 'total' ? K.total(d, f, e.answers) : K.value(d, f, e.answers)).filter(x => x !== null); if (n.length) { const say = x => /^(money|total)$/.test(f.type) || (f.type === 'table' && /^(money|amount)$/.test(f.cols[K.sumCol(f)]?.type)) ? K.money(x, f.unit) : K.money(x, ''), sum = n.reduce((a, b) => a + b, 0); out.facts = [[T('Together'), say(sum)], [T('Average'), say(sum / n.length)], [T('Lowest'), say(Math.min(...n))], [T('Highest'), say(Math.max(...n))]]; } }
    if (f.type === 'grid') out.grid = f.rows.map((r, i) => ({ label: r, bars: tally(f.options, has.map(x => x[i])) }));
    if (/^(short|long|email|phone|date|time)$/.test(f.type)) out.said = sets.filter(e => K.given(f, e.answers[f.id])).map(e => K.words(d, f, e.answers));
    return out;
  },

  /* ================= other files ================= */
  /** One row for each person. A table inside the form gets a sheet of rows of its own when there is only that way to read it. */
  csv(d, list) {
    const K = FormKit, ask = d.fields.filter(K.asks, K), multi = ask.flatMap(f => f.type === 'grid' ? f.rows.map((r, i) => ({ f, i, t: `${f.label || K.tr(d, 'Question')}: ${r}` })) : [{ f, t: f.label || K.tr(d, 'Question') }]);
    // A leading = would be worked out as a sum by a spreadsheet, and these words are other people's.
    const cell = v => { let s = String(v ?? '').replace(/\r?\n/g, ' '); if (/^[=@\t]/.test(s) || /^[+-](?![\d\s().,-]*$)/.test(s)) s = `'${s}`; return /[",]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const one = (q, e) => { const { f } = q; if (!K.shown(d, f, e.answers)) return ''; if (q.i !== undefined) return e.answers[f.id]?.[q.i] || ''; if (/^(number|money|stars|scale)$/.test(f.type)) { const n = K.amount(e.answers[f.id]); return n ?? K.words(d, f, e.answers); } if (f.type === 'total') return K.total(d, f, e.answers) ?? ''; return K.words(d, f, e.answers); };
    const mark = d.look.score && K.scored(d), stamp = at => { const t = new Date(at), p = n => String(n).padStart(2, '0'); return at ? `${p(t.getDate())}/${p(t.getMonth() + 1)}/${t.getFullYear()} ${p(t.getHours())}:${p(t.getMinutes())}` : ''; };
    return [[K.tr(d, 'When'), ...multi.map(q => q.t), ...(mark ? [K.tr(d, 'Marks'), K.tr(d, 'Out of')] : [])], ...list.map(e => { const s = mark && K.score(d, e.answers); return [stamp(e.at), ...multi.map(q => one(q, e)), ...(mark ? [s.got, s.of] : [])]; })].map(r => r.map(cell).join(',')).join('\r\n');
  },

  /** The form as a document that can go on being written: empty, or one person's answers. */
  doc(d, name, answers = null) {
    const K = FormKit, S = esc, T = (s, more) => S(K.tr(d, s, more)), blank = !answers, a = answers || {}, box = on => on ? '☑' : '☐'; let n = 0;
    const cells = (rows, head) => `<table>${head ? `<tr>${head.map(h => `<th>${S(h)}</th>`).join('')}</tr>` : ''}${rows.map(r => `<tr>${r.map(c => `<td>${S(c) || '<br>'}</td>`).join('')}</tr>`).join('')}</table>`;
    const one = f => {
      const v = a[f.id]; if (f.type === 'note') return S(f.label).split(/\n+/).map(l => `<p>${l}</p>`).join('');
      const no = K.asks(f) && d.look.no !== false ? `${++n}. ` : '', q = `<p><b>${no}${S(f.label) || T('Question')}${f.required && blank ? ' *' : ''}</b>${f.hint && blank ? `<br><i>${S(f.hint)}</i>` : ''}</p>`;
      if (/^(choice|multi|drop|yesno|checkbox)$/.test(f.type)) { const list = f.type === 'yesno' ? ['Yes', 'No'] : f.type === 'checkbox' ? ['Yes'] : f.options, has = v === true ? ['Yes'] : [].concat(v ?? []), own = has.filter(x => !list.includes(x)); return q + `<p>${[...list.map(o => `${box(has.includes(o))} ${/^(yesno|checkbox)$/.test(f.type) ? T(o) : S(o)}`), ...(f.other || own.length ? [`${box(own.length)} ${T('Other')}${own.length ? `: ${S(own.join(', '))}` : ' ____________________'}`] : [])].join('<br>')}</p>`; }
      if (f.type === 'grid') return q + cells(f.rows.map((r, i) => [r, ...f.options.map(o => box(v?.[i] === o))]), ['', ...f.options]);
      if (f.type === 'table') { const rows = blank ? Array.from({ length: Math.max(3, f.start) }, () => f.cols.map(() => '')) : K.rowsOf(f, v), t = !blank && f.sum ? K.tableSum(f, v) : null, c = K.sumCol(f); return q + cells([...rows, ...(t !== null ? [f.cols.map((x, i) => i === c ? K.money(t, /^(money|amount)$/.test(x.type) ? f.unit : '') : i === (c ? 0 : 1) ? K.tr(d, 'Total') : '')] : [])], f.cols.map(x => x.label)); }
      if (/^(photo|sign)$/.test(f.type)) { const p = [].concat(v || []).filter(Boolean); return q + (p.length ? p.map(s => `<p><img src="${s}" style="width:${f.type === 'sign' ? 30 : 55}%"></p>`).join('') : '<p>______________________________</p>'); }
      if (blank && /^(stars|scale)$/.test(f.type)) { const lo = f.type === 'stars' ? 1 : f.min, hi = f.type === 'stars' ? f.top : f.max; return q + `<p>${Array.from({ length: hi - lo + 1 }, (_, i) => `☐ ${i + lo}`).join('   ')}</p>`; }
      const t = K.words(d, f, a); return q + (blank ? '<p>______________________________________________</p>'.repeat(f.type === 'long' ? 3 : 1) : `<p>${S(t || K.tr(d, 'Not answered')).replace(/\n/g, '<br>')}</p>`);
    };
    const parts = blank ? FormPdf.all.call({ d }) : K.parts(d, a);
    return `<h1 class="title">${S(name)}</h1>${d.look.about ? `<p>${S(d.look.about).replace(/\n/g, '<br>')}</p>` : ''}${parts.map(p => `${p.head ? `<h2>${S(p.head.label)}</h2>${p.head.hint ? `<p>${S(p.head.hint)}</p>` : ''}` : ''}${p.fields.map(one).join('')}`).join('')}`;
  },

  /** What everybody said, as a report with charts. */
  report(d, name, list) {
    const S = esc, K = FormKit, T = (s, more) => S(K.tr(d, s, more)); let n = 0;
    const shares = (bars, all) => { return `<table><tr><th>${T('Answer')}</th><th>${T('People')}</th><th>${T('Share')}</th></tr>${bars.map(b => `<tr><td>${S(b.label)}</td><td>${b.n}</td><td>${Math.round(b.n / all * 100)}%</td></tr>`).join('')}</table>`; };
    const one = f => {
      const c = this.count(d, f, list), h = `<h2>${++n}. ${S(f.label) || T('Question')} ${T('({n} answered)', { n: c.n })}</h2>`;
      if (/^(photo|sign)$/.test(f.type)) return h;
      if (c.bars) return h + (c.mean !== undefined && c.mean !== null ? `<p>${T('Average {n} out of {m}', { m: c.top }).replace('{n}', `<b>${c.mean}</b>`)}</p>` : '') + this.chart(c.bars, f, K.tr(d, 'People')) + shares(c.bars, Math.max(1, c.n));
      if (c.grid) return h + `<table><tr><th></th>${f.options.map(o => `<th>${S(o)}</th>`).join('')}</tr>${c.grid.map(r => `<tr><td>${S(r.label)}</td>${r.bars.map(b => `<td>${b.n}</td>`).join('')}</tr>`).join('')}</table>`;
      if (c.facts) return h + `<table>${c.facts.map(([k, v]) => `<tr><td>${k}</td><td>${S(v)}</td></tr>`).join('')}</table>`;
      return h + (c.said?.length ? `<ul>${c.said.slice(0, 200).map(t => `<li>${S(t).replace(/\n/g, '<br>')}</li>`).join('')}</ul>` : '');
    };
    return `<h1 class="title">${S(name)}</h1><p>${T(list.length === 1 ? '1 person has answered.' : '{n} people have answered.', { n: list.length })}</p>${d.look.score && K.scored(d) ? (() => { const s = list.map(e => K.score(d, e.answers)); return `<p>${T('Average marks: {n} out of {m}', { m: s[0]?.of ?? 0 }).replace('{n}', `<b>${K.round(s.reduce((a, b) => a + b.got, 0) / Math.max(1, s.length))}</b>`)}</p>`; })() : ''}${d.fields.filter(f => K.asks(f)).map(one).join('')}`;
  },
  chart(bars, f, who = 'People') {
    const o = { k: bars.length <= 5 && bars.filter(b => b.n).length > 1 && !/^(stars|scale|multi)$/.test(f.type) ? 'ring' : 'bar', t: '', l: bars.map(b => b.label), s: [{ n: who, v: bars.map(b => b.n) }] };
    return bars.some(b => b.n) ? `<p style="text-align:center"><span class="shp" data-k="chart" data-h="${o.k === 'ring' ? 58 : 46}" data-d="${esc(DocChart.write(o))}" style="width:82%"></span></p>` : '';
  }
};
