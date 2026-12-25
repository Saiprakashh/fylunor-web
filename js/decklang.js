/* Fylunor — the ready-made presentations and slides in Hindi and Telugu.
 *
 * The slides themselves are in pptxnew.js and deckstarts.js, in English. Their
 * words in the other two are in assets/lang/decks.*.txt, a line for each. A word
 * that means something else in one presentation has a line of its own there,
 * "debate:For", with the name of the presentation before it.
 */
const DeckLang = {
  made: new Map(),

  /** Which language is asked for: what somebody types in says more than what they chose before. */
  asked(q = '') { return /[\u0900-\u097F]/.test(q) ? 'hi' : /[\u0C00-\u0C7F]/.test(q) ? 'te' : Library.lang(); },
  /** The same, or English for as long as its words are not here. */
  now(q) { const l = this.asked(q); return Words.has('decks', l) ? l : 'en'; },
  async load(lang) { if (lang === 'en') return true; try { await Words.load('decks', lang); return true; } catch (err) { console.warn(err); toast('That language could not be opened'); return false; } },

  say(lang, id, s) {
    const map = lang === 'en' ? null : Words.has('decks', lang); if (!map || !s) return s;
    return String(s).split('\n').map(l => {
      const deep = /^ */.exec(l)[0], t = l.trim(), one = x => map.get(`${id}:${x}`) ?? Words.say(map, x), at = t.indexOf(': ');
      return deep + (map.has(t) || at < 0 ? one(t) : `${one(t.slice(0, at))}: ${one(t.slice(at + 2))}`);
    }).join('\n');
  },
  slide(lang, id, s) {
    if (lang === 'en') return s; const say = x => this.say(lang, id, x);
    return { ...s, title: say(s.title), body: Array.isArray(s.body) ? s.body.map(say) : say(s.body), ...(s.diagram && { diagram: [s.diagram[0], say(s.diagram[1])] }), ...(s.table && { table: s.table.map(r => r.map(say)) }) };
  },
  keep(key, make) { if (!this.made.has(key)) this.made.set(key, make()); return this.made.get(key); },
  /** A whole presentation: { label, design, slides }. */
  start(k, lang = this.now()) { const s = PptxNew.STARTS[k]; return lang === 'en' ? s : this.keep(`${lang}|${k}`, () => ({ ...s, label: this.say(lang, k, s.label), slides: s.slides.map(x => this.slide(lang, k, x)) })); },
  /** One slide by itself: [name, slide]. */
  one(g, i, lang = this.now()) { const [n, s] = DECK_ONES[g][+i]; return lang === 'en' ? [n, s] : this.keep(`${lang}|${g}|${i}`, () => [this.say(lang, n, n), this.slide(lang, n, s)]); },

  flat: s => Library.words(s).replace(/\u093C/g, ''),
  /** Every word of a presentation, put together once for the search. */
  heard(k, lang) { return this.keep(`find|${lang}|${k}`, () => { const s = this.start(k, lang), all = []; for (const x of s.slides) all.push(x.title, x.body, x.diagram?.[1], x.table); return this.flat(all.flat(3).filter(Boolean).join(' ')); }); },
  /** The presentations that answer to what was typed, the nearest first. */
  find(q) {
    const lang = this.now(q), shelf = k => Object.keys(DECK_GROUPS).find(n => DECK_GROUPS[n].includes(k)) || '', has = (s, w) => ` ${s}`.includes(` ${w}`);
    // In Hindi and Telugu the end of a word changes with its place in the line.
    const want = this.flat(q).split(' ').filter(Boolean).map(w => w.length > 4 ? w.replace(/(?<=[\u0900-\u0C7F])\p{M}+$/u, '') : w); if (!want.length) return [];
    return Object.keys(PptxNew.STARTS).map(k => {
      const name = this.flat(`${PptxNew.STARTS[k].label} ${lang === 'en' ? '' : this.start(k, lang).label}`), also = this.flat(`${DECK_WORDS[k] || ''} ${shelf(k)} ${this.say(lang, '', shelf(k))}`), said = lang === 'en' ? '' : this.heard(k, lang);
      return [k, want.every(w => has(name, w) || has(also, w) || has(said, w)) ? want.reduce((n, w) => n + (has(name, w) ? 3 : has(also, w) ? 2 : 0), 0) : -1];
    }).filter(x => x[1] >= 0).sort((a, b) => b[1] - a[1]).map(x => x[0]);
  },
  row() { const on = Library.lang(); return `<div class="lb-langs sl-langs" role="radiogroup" aria-label="Language of the slides">${Object.entries(DOC_LANGS).map(([k, l]) => `<button type="button" role="radio" data-sl="tongue" data-val="${k}" lang="${k}" aria-checked="${k === on}" class="${k === on ? 'on' : ''}">${l}</button>`).join('')}</div>`; }
};
