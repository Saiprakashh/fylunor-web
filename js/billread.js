/* Fylunor — a bill on paper, read into the invoice that is open.
 *
 * The words come from the scanner, with their places. Here they become a date, a
 * number, the seller, the tax and the items. Nothing is filled in by itself:
 * the user sees each thing that was found and takes it or leaves it, and the
 * total of the new bill is held against the total on the paper.
 */

const BillRead = {
  NOT: /\b(sub\s*-?\s*total|total|gst|cgst|sgst|igst|vat|tax|cess|round(?:ed|ing)?|discount|cash|change|paid|balance|due|date|invoice\s*no|bill\s*no|phone|mobile|tel|gstin|amount\s+in\s+words|thank)\b/i,
  num(s) { const t = String(s ?? '').replace(/(?:₹|rs\.?|inr)\s*/gi, '').replace(/\/-$/, '').replace(/[,\s]/g, ''); return /^\d+(?:\.\d+)?$/.test(t) ? +t : null; },
  /** 24/12/2026 and 24 Dec 2026: the day first, as it is written here. */
  day(s) {
    const y = v => +v < 100 ? 2000 + +v : +v, ok = (d, m, a) => { const t = new Date(Date.UTC(a, m - 1, d)); return t.getUTCDate() === d && t.getUTCMonth() === m - 1 ? t.toISOString().slice(0, 10) : ''; }; let m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s); if (m) return ok(+m[3], +m[2], +m[1]);
    m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(s); if (m) return ok(+m[1], +m[2], y(m[3])); m = /^(\d{1,2})\s+([a-z]{3})[a-z]*\s+(\d{2,4})$/i.exec(s); return m ? ok(+m[1], 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[2].toLowerCase()) / 3 + 1, y(m[3])) : '';
  },
  /** The items of a table, by what its headings say, or by what stands in its columns. */
  fromTable(t) {
    const rows = t.rows.map(r => r.map(c => String(c ?? '').trim())), W = Math.max(...rows.map(r => r.length)), HEAD = { description: /descr|particular|item|product|goods|service|name/i, hsn: /hsn|sac/i, qty: /qty|quantity|nos|pcs|units?\b/i, rate: /rate|price|mrp|each/i, amount: /amount|total|value|amt/i }, at = {};
    let top = rows.findIndex(r => r.filter(c => Object.values(HEAD).some(h => h.test(c)) && this.num(c) === null).length >= 2); if (top >= 0) rows[top].forEach((c, i) => { const k = Object.keys(HEAD).find(k => at[k] === undefined && HEAD[k].test(c)); if (k) at[k] = i; }); const body = rows.slice(top + 1);
    if (at.description === undefined) { let best = 0; for (let c = 0; c < W; c++) { if (Object.values(at).includes(c)) continue; const n = body.reduce((s, r) => s + (r[c]?.match(/\p{L}/gu)?.length || 0), 0); if (n > best) { best = n; at.description = c; } } }
    if (top < 0) { const nums = []; for (let c = 0; c < W; c++) if (c !== at.description && c > (at.description ?? -1) && body.filter(r => this.num(r[c]) !== null).length >= Math.ceil(body.length * .5)) nums.push(c); if (nums.length) at.amount = nums.pop(); if (nums.length > 1) [at.qty, at.rate] = nums.slice(-2); else if (nums.length) at.qty = nums[0]; }
    return body.map(r => ({ description: r[at.description] || '', hsn: at.hsn === undefined ? '' : (r[at.hsn] || '').replace(/\D/g, ''), q: this.num(r[at.qty]), r: this.num(r[at.rate]), a: this.num(r[at.amount]) }));
  },
  /** "Rice 5kg   410.00" or "Soap  3  40.00  120.00". */
  fromLine(s) {
    const m = /^(.*?\p{L}.*?)((?:\s+(?:₹|rs\.?)?\s*\d[\d,]*(?:\.\d+)?){1,3})$/iu.exec(s.trim()); if (!m) return null; const n = m[2].trim().split(/\s+/).map(x => this.num(x)).filter(x => x !== null); if (!n.length || (n.length === 1 && !/\.\d\d$/.test(m[2].trim()))) return null;
    const x = /\s*[x×*]\s*(\d{1,4})$/i.exec(m[1]); return { description: x ? m[1].slice(0, x.index) : m[1], hsn: '', q: n.length === 3 ? n[0] : n.length === 2 ? n[0] : x ? +x[1] : null, r: n.length === 3 ? n[1] : null, a: n[n.length - 1] };
  },
  item(x) {
    const description = x.description.replace(/^\s*\d{1,3}\s*[.)]\s*/, '').replace(/[\s:.\-–]+$/, '').trim(); if ((description.match(/\p{L}/gu) || []).length < 2 || this.NOT.test(description)) return null; let { q, r, a } = x; if (r === null && a === null) return null;
    // Two of the three give the third. When all three are there they must fit, or the line is marked.
    if (r === null) { q ||= 1; r = Math.round(a / q * 100) / 100; } else if (!q) q = a && r ? Math.round(a / r * 1000) / 1000 : 1; return { ...Bill.line(), description, hsn: x.hsn, qty: q, rate: r, off: a !== null && Math.abs(q * r - a) > Math.max(.05 * q, .011) ? a : null };
  },
  read(pages) {
    const seen = pages.filter(p => p.words).map(p => ScanIn.seen(p)), lines = seen.flatMap(s => s.lines), got = Object.fromEntries(OcrStruct.fields(lines).map(f => [f.key, f.value])), tables = OcrStruct.stitch(seen); let items = []; for (const t of tables) { const l = this.fromTable(t).map(x => this.item(x)).filter(Boolean); if (l.length > items.length) items = l; }
    const loose = lines.map(l => l.text.trim()).filter(t => !this.NOT.test(t)).map(t => this.fromLine(t)).filter(Boolean).map(x => this.item(x)).filter(Boolean); if (loose.length > items.length) items = loose;
    const rate = re => { for (const l of lines) { const m = re.test(l.text) && /(\d{1,2}(?:\.\d{1,2})?)\s*%/.exec(l.text); if (m) return +m[1]; } return 0; }, c = rate(/\bcgst\b/i), s = rate(/\bsgst\b/i), i = rate(/\bigst\b/i), one = rate(/\b(gst|vat|tax)\b/i), tax = c && s ? { mode: 'split', rate: c + s, say: `CGST and SGST, ${c + s}% together` } : i ? { mode: 'igst', rate: i, say: `IGST ${i}%` } : one ? { mode: 'one', rate: one, say: `Tax ${one}%` } : null;
    return { items, date: got.date ? this.day(got.date.trim()) : '', number: got.number || '', from: got.from || '', gstin: got.gstin || '', total: got.total === undefined ? null : +got.total, tax };
  },
  /** What was found, each with a tick. */
  show(ed, r) {
    const got = this.read(r.pages), d = ed.data, blank = s => !String(s || '').trim() || /\[/.test(s), cur = v => money(v, d.currency), row = (k, t, s, on = true, warn = '') => `<label class="sd-tick br-row"><input type="checkbox" data-br="${k}"${on ? ' checked' : ''}><span><b>${esc(t)}</b><small>${esc(s)}</small>${warn ? `<small class="br-warn">${esc(warn)}</small>` : ''}</span></label>`;
    const top = [got.from && row('from', got.from, 'Your name or business', blank(d.from.name)), got.gstin && row('gstin', got.gstin, 'Your GSTIN', blank(d.from.taxId)), got.number && row('number', got.number, 'Number'), got.date && row('date', Bill.date(got.date, 'en'), 'Date'), got.tax && row('tax', got.tax.say, 'Tax')].filter(Boolean).join('');
    if (!top && !got.items.length) return Sheet.open(`<h2 id="sheet-title">Nothing was found to fill in</h2><p class="sheet-sub">The words on the paper did not look like a bill. Scan it closer and flat, or type it in.${ScanKit.left(r.left)}</p><button type="button" class="btn btn-primary" data-act="close-sheet">OK</button>`);
    Sheet.open(`<div id="br"><h2 id="sheet-title">Found on the paper</h2><p class="sheet-sub">Untick what is wrong. You can change everything after.${ScanKit.left(r.left)}</p>${top ? `<div class="br-list">${top}</div>` : ''}
      ${got.items.length ? `<p class="dp-label">Items</p><div class="br-list">${got.items.map((x, i) => row(i, x.description, `${x.qty} × ${cur(x.rate)} = ${cur(x.qty * x.rate)}`, true, x.off === null ? '' : `The paper says ${cur(x.off)}. Look at this one.`)).join('')}</div>` : '<p class="tiny">No items were found. Type them in after.</p>'}
      <p class="br-sum" role="status"></p><button type="button" class="btn btn-primary" data-go style="width:100%;margin-top:var(--s4)">Put it in</button><button type="button" class="btn btn-quiet" data-act="close-sheet">Cancel</button></div>`);
    const box = $('#br'), make = () => {
      const on = k => Boolean($(`[data-br="${k}"]`, box)?.checked), n = structuredClone(ed.data), list = got.items.filter((_, i) => on(i)).map(({ off, ...x }) => { void off; return x; }); if (on('from')) n.from.name = got.from; if (on('gstin')) n.from.taxId = got.gstin; if (on('number')) n.number = got.number; if (on('date')) n.issued = got.date; if (on('tax')) { n.taxMode = got.tax.mode; n.taxRate = got.tax.rate; }
      if (list.length) { const had = n.items.filter(x => !blank(x.description) || Number(x.rate)); n.items = [...had.filter(x => !blank(x.description)), ...list]; } return n;
    }, sum = () => { const t = Bill.sums(make()).total, el = $('.br-sum', box), fits = got.total !== null && Math.abs(t - got.total) <= 1; el.textContent = got.total === null ? `This bill then comes to ${cur(t)}. No total was found on the paper.` : fits ? `It comes to ${cur(t)}, the same as on the paper.` : `The paper says ${cur(got.total)}, and this comes to ${cur(t)}. Look for what is missing or read wrong.`; el.dataset.tone = got.total === null ? '' : fits ? 'ok' : 'warn'; };
    sum(); box.addEventListener('change', sum); $('[data-go]', box).addEventListener('click', () => { const n = make(); Sheet.close(); ed.change(() => { Object.assign(ed.data, n); }); toast('It is in. Compare it with the paper; Undo takes it out again.'); });
  }
};
