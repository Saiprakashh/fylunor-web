/* Fylunor — charts from the cells.
 *
 * A chart stays on its sheet and changes with the cells it looks at. What it
 * is lives on the sheet as { on, k, t, at, w, h, u, p, v, head, names, flip };
 * js/sheetmore.js reads its numbers, js/docchart.js draws it, and a file for
 * Excel gets a chart of Excel's own.
 */
const SheetChart = {
  /** @param i the chart being changed, or null for a new one */
  open(ed, i = null) {
    const now = i !== null ? ed.sheet.charts[i] : null, start = now ? { ...now } : this.guess(ed);
    if (!start) return toast('Choose cells with numbers in them first');
    const o = { v: 1, p: 'teal', ...start }; let title = o.t || '';
    Sheet.open(`<div id="sc-all" class="sh-pop"><h2 id="sheet-title">${now ? 'Change the chart' : 'Chart'}</h2>
      <div class="ch-see" id="sc-see"></div>
      <div class="dp-row is-scroll ch-kinds">${Object.entries(DocChart.KINDS).map(([k, l]) => `<button type="button" class="dp-chip" data-kind="${k}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ChartSheet.ICONS[k]}"/></svg>${l}</button>`).join('')}</div>
      <input class="ds-input" id="sc-name" maxlength="140" aria-label="Chart title" placeholder="Title" value="${esc(title)}" autocomplete="off">
      <label class="sh-field"><span>From these cells</span><input class="ds-input" id="sc-on" value="${o.on}" autocapitalize="characters" autocomplete="off"></label><p class="tiny" id="sc-note" aria-live="polite"></p>
      <label class="sh-switch"><input type="checkbox" data-o="head" ${o.head !== 0 ? 'checked' : ''}><span>The first row has headings</span></label><label class="sh-switch"><input type="checkbox" data-o="names" ${o.names !== 0 ? 'checked' : ''}><span>The first column has names</span></label><label class="sh-switch"><input type="checkbox" data-o="flip" ${o.flip ? 'checked' : ''}><span>Turn rows into columns</span></label>
      <div class="dp-two"><div><p class="dp-label">Numbers are in</p><div class="dp-seg" id="sc-u">${Object.entries(DocChart.UNITS).map(([k, l]) => `<button type="button" data-v="${k}">${l}</button>`).join('')}</div></div><div><p class="dp-label">Numbers on the chart</p><div class="dp-seg" id="sc-v"><button type="button" data-v="1">Show</button><button type="button" data-v="">Hide</button></div></div></div>
      <p class="dp-label">Colours</p><div class="dp-seg ch-pals" id="sc-p">${Object.entries(DocChart.PALS).map(([k, [l, c]]) => `<button type="button" data-v="${k}"><i>${c.slice(0, 4).map(x => `<b style="background:${x}"></b>`).join('')}</i>${l}</button>`).join('')}</div>
      <div class="ds-go"><button type="button" class="btn btn-primary" data-sc="put">${now ? 'Save' : 'Put it in the sheet'}</button><button type="button" class="btn btn-ghost" data-sc="pic">Save as a picture</button></div></div>`);
    const el = $('#sc-all');
    const place = () => { const at = $('#sc-on').value.trim().toUpperCase().replace(/\$/g, '').replace(/\s+TO\s+/, ':'); return /^[A-Z]{1,3}\d{1,6}(:[A-Z]{1,3}\d{1,6})?$/.test(at) ? SheetMarks.name(SheetMarks.box(at)) : null; };
    const paint = () => {
      o.t = $('#sc-name').value.trim(); const at = place(); if (at) { const b = SheetMarks.box(at); o.on = SheetMarks.name({ ...b, r1: Math.min(b.r1, b.r0 + 2000), c1: Math.min(b.c1, b.c0 + 60) }); }
      const c = SheetMarks.chart(o), b = SheetMarks.box(o.on), none = DocChart.empty(c), many = (o.flip ? b.c1 - b.c0 : b.r1 - b.r0) + 1 - (o.head !== 0 ? 1 : 0), sets = SheetMarks.cols.length;
      $('#sc-see').innerHTML = DocChart.svg(c, 451, 270, DocShape.face); this.now = c;
      for (const x of $$('#sc-all [data-kind]')) { const on = x.dataset.kind === o.k; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }
      for (const [id, v] of [['u', o.u || ''], ['v', o.v === 0 ? '' : '1'], ['p', o.p]]) for (const x of $$(`#sc-${id} button`)) { const on = x.dataset.v === v; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }
      $('#sc-note').textContent = !at ? 'Write the cells like A1:C9.' : none ? 'There are no numbers in these cells.' : [many > DocChart.ROWS && `Only the first ${DocChart.ROWS} rows are shown.`, sets > DocChart.SETS && `Only the first ${DocChart.SETS} columns are shown.`, DocChart.round(o.k) && sets > 1 && 'A pie shows the first column of numbers only.'].filter(Boolean).join(' ');
      for (const x of $$('#sc-all [data-sc]')) x.disabled = !at || none;
    };
    el.addEventListener('input', paint);
    el.onchange = e => { const k = e.target.dataset.o; if (!k) return; if (k === 'flip') { if (e.target.checked) o.flip = 1; else delete o.flip; } else if (e.target.checked) delete o[k]; else o[k] = 0; paint(); };
    el.onclick = e => {
      const k = e.target.closest('[data-kind]')?.dataset.kind, s = e.target.closest('.dp-seg button'), b = e.target.closest('[data-sc]')?.dataset.sc;
      if (k) { o.k = k; return paint(); } if (s) { const id = s.parentElement.id.slice(3); if (id === 'v') o.v = s.dataset.v ? 1 : 0; else o[id] = s.dataset.v; return paint(); }
      if (b === 'pic') return this.save(this.now, ed);
      if (b === 'put') { Sheet.close(); const l = [...(ed.sheet.charts || [])], c = { ...o }; if (now) l[i] = c; else l.push(c); ed.put(ed.swap({ ...ed.sheet, charts: l })); ed.pickChart(now ? i : l.length - 1); ed.bring(l[now ? i : l.length - 1]); }
    };
    paint();
  },

  /** The chosen cells, or the table round the one that is chosen, without its total. */
  guess(ed) {
    const t = ed.block(), S = ed.sheet, last = t.r1 - t.total, at = ed.book.at; let nums = 0, words = 0, unit = '', name = '', days = 0;
    for (let c = t.c0; c <= t.c1; c++) { let n = 0, all = 0; for (let r = t.r0 + (t.head ? 1 : 0); r <= last; r++) { const v = SheetCalc.value(refOf(c, r)); if (v === null || v === '') continue; all++; if (typeof v === 'number') n++; const nf = S.style[refOf(c, r)]?.nf; if (nf === '₹' || nf === '$') unit = nf; } if (all && n === all) { nums++; if (nums === 1) name = t.head ? String(SheetCalc.show(refOf(c, t.r0))) : ''; } else if (all && c === t.c0) words++; }
    if (!nums) return null;
    // The first column with numbers begins the chart, and the words just before it name the rows.
    let from = t.c0; const isNum = c => { for (let r = t.r0 + (t.head ? 1 : 0); r <= last; r++) { const v = SheetCalc.value(refOf(c, r)); if (v !== null && v !== '') return typeof v === 'number'; } return false; };
    let c1 = t.c0; while (c1 < t.c1 && !isNum(c1)) c1++; if (c1 > t.c0) from = c1 - 1; let end = c1; while (end < t.c1 && isNum(end + 1)) end++;
    const bare = c1 === t.c0, rows = last - t.r0 - (t.head ? 1 : 0) + 1;
    return { on: SheetMarks.name({ c0: from, c1: end, r0: t.r0, r1: last }), k: rows > 14 ? 'line' : 'col', t: end === c1 && name ? name : '', u: unit, at: refOf(Math.min(end + 2, 200), t.r0), w: 340, h: 240, ...(!t.head && { head: 0 }), ...(bare && { names: 0 }) };
  },

  /** Drawn as a picture and kept with the other files. */
  async save(o, ed) {
    const name = `${o.t || $('#editor-title')?.value.trim() || 'Sheet'} (chart)`.replace(/[\\/:*?"<>|]/g, ' ');
    await Storage.save({ name, kind: 'image', bucket: 'recent', props: {} }, await SheetOut.picture(o, 480, 300, 10 / 3)); await Workspace.reload(); Sheet.close(); toast(`Saved to your files as “${name}”`);
  }
};
