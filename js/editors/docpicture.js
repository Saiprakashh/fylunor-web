/* Fylunor — a picture's light, colour, corners, border and size.
 *
 * What is chosen is worked into the picture itself, so the PDF, Word and every
 * other app show the same thing. The picture as it was is remembered while the
 * document is open, so nothing is lost by trying, and changing it twice does
 * not wear it out.
 */
const DocPicture = {
  LOOKS: { '': ['Original', {}], bw: ['Black and white', { colour: -100, contrast: 8 }], warm: ['Warm', { warm: 45, colour: 8 }], cool: ['Cool', { warm: -45 }], strong: ['Strong', { contrast: 28, colour: 30 }], faded: ['Faded', { contrast: -26, light: 12, colour: -22 }], doc: ['Clear paper', { contrast: 55, light: 18, colour: -100 }] },
  NONE: { look: '', light: 0, contrast: 0, colour: 0, warm: 0, round: 0, line: 0, ink: '#111111' },
  kept: new Map(),

  /** The picture with everything done to it. `max` makes a small one for the preview. */
  async bake(src, v, { max = 0, clear = false } = {}) {
    const img = await DocHtml.loaded(src), iw = img.naturalWidth || 300, ih = img.naturalHeight || 150, k = max ? Math.min(1, max / Math.max(iw, ih)) : 1;
    const c = document.createElement('canvas'), w = c.width = Math.max(1, Math.round(iw * k)), h = c.height = Math.max(1, Math.round(ih * k)), g = c.getContext('2d', { willReadFrequently: true });
    const line = Math.round(v.line / 100 * Math.min(w, h)), r = v.round / 100 * Math.min(w, h), box = (d, q) => { g.beginPath(); g.roundRect(d, d, w - 2 * d, h - 2 * d, Math.max(0, q)); };
    g.drawImage(img, 0, 0, w, h);
    if (v.light || v.contrast || v.colour || v.warm) {
      const d = g.getImageData(0, 0, w, h), p = d.data, con = v.contrast >= 0 ? 1 + v.contrast / 60 : 1 + v.contrast / 130, sat = 1 + v.colour / 100, add = v.light * 1.1, heat = v.warm * .45;
      const curve = new Uint8ClampedArray(256); for (let i = 0; i < 256; i++) curve[i] = (i - 128) * con + 128 + add;
      for (let i = 0; i < p.length; i += 4) {
        let R = curve[p[i]] + heat, G = curve[p[i + 1]] + heat * .15, B = curve[p[i + 2]] - heat;
        const grey = .3 * R + .59 * G + .11 * B;
        p[i] = grey + (R - grey) * sat; p[i + 1] = grey + (G - grey) * sat; p[i + 2] = grey + (B - grey) * sat;
      }
      g.putImageData(d, 0, 0);
    }
    if (line) { g.save(); box(0, r); g.clip(); g.lineWidth = line; g.strokeStyle = v.ink; box(line / 2, r - line / 2); g.stroke(); if (r) { g.lineWidth = line * 2; box(0, r); g.stroke(); } g.restore(); }
    if (r) {
      // The page is white, and a white corner keeps a photograph small. Over a colour it has to be see-through.
      if (clear) { g.globalCompositeOperation = 'destination-in'; box(0, r); g.fill(); }
      else { g.beginPath(); g.rect(0, 0, w, h); g.roundRect(0, 0, w, h, r); g.fillStyle = '#fff'; g.fill('evenodd'); }
      g.globalCompositeOperation = 'source-over';
    }
    return max ? c : DocHtml.encode(c, .88);
  },

  /** How wide the space a picture stands in is, in points. */
  room(ed, im) {
    const box = im.closest('td,th') || im.closest('p,li,h1,h2,h3,blockquote,td,th') || ed.el, cs = getComputedStyle(box), all = getComputedStyle(ed.el), px = v => parseFloat(v) || 0;
    const wide = box.clientWidth - px(cs.paddingLeft) - px(cs.paddingRight), full = ed.el.clientWidth - px(all.paddingLeft) - px(all.paddingRight), page = DocHtml.page(ed.inTurn?.() ? DocHtml.turned(ed.page) : ed.page);
    return Math.min(1, wide / full) * (im.closest('td,th') ? page.tw : DocHtml.colWidth(page.tw, ed.colsHere?.() || 1));
  },

  open(ed, im) {
    if (!im) return;
    ed.closePanel();
    const was = this.kept.get(im.src), src = was?.src || im.src, v = { ...this.NONE, ...(was?.v || {}) }, room = this.room(ed, im), ratio = (im.naturalHeight || 1) / (im.naturalWidth || 1), clear = Boolean(im.closest('.bx,td[style*="background"],table[data-ds]'));
    let wide = parseFloat(im.style.width) || Math.min(100, im.getBoundingClientRect().width / ed.el.getBoundingClientRect().width * 100);
    const cm = () => (wide / 100 * room / DocHtml.CM), show = n => String(Math.round(n * 10) / 10);
    const slide = (k, l) => `<label class="pt-slide"><span>${l}</span><input type="range" min="-60" max="60" step="2" data-k="${k}" value="${Math.max(-60, Math.min(60, v[k]))}" aria-label="${l}"><output>${v[k] > 0 ? '+' : ''}${v[k]}</output></label>`;
    Sheet.open(`
      <h2 id="sheet-title">Picture</h2>
      <div class="pt-look"><canvas id="pt-look" aria-label="How it will look"></canvas></div>
      <div class="dp-row is-scroll" id="pt-looks">${Object.entries(this.LOOKS).map(([k, [l]]) => `<button type="button" class="dp-chip${v.look === k ? ' on' : ''}" data-look="${k}" aria-pressed="${v.look === k}">${l}</button>`).join('')}</div>
      <div class="pt-slides">${slide('light', 'Light')}${slide('contrast', 'Contrast')}${slide('colour', 'Colour')}${slide('warm', 'Warmth')}</div>
      <p class="dp-label">Corners</p><div class="dp-seg" id="pt-round">${[[0, 'Square'], [4, 'Soft'], [12, 'Round'], [50, 'Pill']].map(([n, l]) => `<button type="button" class="${v.round === n ? 'on' : ''}" data-round="${n}" aria-pressed="${v.round === n}">${l}</button>`).join('')}</div>
      <p class="dp-label">Border</p><div class="dp-seg" id="pt-line">${[[0, 'None'], [.8, 'Thin'], [2, 'Medium'], [4.5, 'Thick']].map(([n, l]) => `<button type="button" class="${v.line === n ? 'on' : ''}" data-line="${n}" aria-pressed="${v.line === n}">${l}</button>`).join('')}</div>
      <div class="dp-row" id="pt-inks" style="margin-top:var(--s2)"${v.line ? '' : ' hidden'}>${[...DOC_COLOURS.slice(0, 9), ['#ffffff', 'White']].map(([c, l]) => `<button type="button" class="dp-dot${v.ink === c ? ' on' : ''}" style="--c:${c}" data-ink="${c}" aria-label="${l}" aria-pressed="${v.ink === c}"></button>`).join('')}</div>
      <div class="dp-two" style="margin-top:var(--s3)"><div><label class="dp-label" for="pt-w">Width, cm</label><input class="ds-input" id="pt-w" inputmode="decimal" maxlength="5" autocomplete="off" value="${show(cm())}"></div><div><label class="dp-label" for="pt-h">Height, cm</label><input class="ds-input" id="pt-h" inputmode="decimal" maxlength="5" autocomplete="off" value="${show(cm() * ratio)}"></div></div>
      <p class="tiny" id="pt-room">This space is ${show(room / DocHtml.CM)} cm wide.</p>
      <button type="button" class="btn btn-primary" style="margin-top:var(--s4)" id="pt-ok">Done</button>
      <button type="button" class="btn btn-ghost" style="margin-top:var(--s2)" id="pt-back">Back to how it was</button>`);
    let going = false, again = false;
    const draw = async () => {
      if (going) { again = true; return; } going = true;
      try { const c = await this.bake(src, v, { max: 520, clear }), o = $('#pt-look'); if (o) { o.width = c.width; o.height = c.height; o.getContext('2d').drawImage(c, 0, 0); } } catch (err) { console.warn(err); }
      going = false; if (again) { again = false; draw(); }
    };
    const slides = () => { for (const i of $$('.pt-slides input')) { i.value = Math.max(-60, Math.min(60, v[i.dataset.k])); i.nextElementSibling.textContent = `${v[i.dataset.k] > 0 ? '+' : ''}${v[i.dataset.k]}`; } };
    const mark = (host, k, val) => { for (const b of $$(`${host} [data-${k}]`)) { const on = b.dataset[k] === String(val); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); } };
    draw();
    $('#pt-looks').addEventListener('click', e => { const b = e.target.closest('[data-look]'); if (!b) return; Object.assign(v, { light: 0, contrast: 0, colour: 0, warm: 0 }, this.LOOKS[b.dataset.look][1], { look: b.dataset.look }); mark('#pt-looks', 'look', v.look); slides(); draw(); });
    $('.pt-slides').addEventListener('input', e => { v[e.target.dataset.k] = +e.target.value; v.look = '-'; mark('#pt-looks', 'look', '-'); slides(); draw(); });
    $('#pt-round').addEventListener('click', e => { const b = e.target.closest('[data-round]'); if (b) { v.round = +b.dataset.round; mark('#pt-round', 'round', b.dataset.round); draw(); } });
    $('#pt-line').addEventListener('click', e => { const b = e.target.closest('[data-line]'); if (b) { v.line = +b.dataset.line; mark('#pt-line', 'line', b.dataset.line); $('#pt-inks').hidden = !v.line; draw(); } });
    $('#pt-inks').addEventListener('click', e => { const b = e.target.closest('[data-ink]'); if (b) { v.ink = b.dataset.ink; mark('#pt-inks', 'ink', v.ink); draw(); } });
    const size = (from, to, by) => $(from).addEventListener('input', () => { const n = parseFloat($(from).value.replace(',', '.')); if (!(n > 0)) return; const w = from === '#pt-w' ? n : n / ratio; wide = Math.max(3, Math.min(100, w * DocHtml.CM / room * 100)); $(to).value = show(n * by); $('#pt-room').textContent = w * DocHtml.CM > room + 1 ? `The space is only ${show(room / DocHtml.CM)} cm wide, so it stops there.` : `This space is ${show(room / DocHtml.CM)} cm wide.`; });
    size('#pt-w', '#pt-h', ratio); size('#pt-h', '#pt-w', 1 / ratio);
    $('#pt-back').addEventListener('click', () => { Object.assign(v, this.NONE); mark('#pt-looks', 'look', ''); mark('#pt-round', 'round', '0'); mark('#pt-line', 'line', '0'); $('#pt-inks').hidden = true; slides(); draw(); });
    $('#pt-ok').addEventListener('click', async () => {
      $('#pt-ok').disabled = true;
      try {
        const plain = !v.light && !v.contrast && !v.colour && !v.warm && !v.round && !v.line, to = plain ? src : await this.bake(src, v, { clear });
        if (!ed.el?.contains(im)) return;
        if (!plain) this.kept.set(to, { src, v: { ...v } });
        im.src = to; im.style.width = `${Math.round(wide * 10) / 10}%`;
        await im.decode?.().catch(() => {});
        Sheet.close(); ed.pic = im; ed.commit();
      } catch (err) { console.error(err); toast('That picture could not be changed'); $('#pt-ok')?.removeAttribute('disabled'); }
    });
  }
};
