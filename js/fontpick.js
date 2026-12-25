/* Fylunor — choosing a font, the same way in a document and on a slide.
 *
 * A short row holds the one in use, the ones used lately and the everyday ones.
 * Behind "All fonts" every one is written in itself, in groups.
 */
const FontPick = {
  GROUPS: [
    ['Plain', ['sans', 'calibri', 'roboto', 'opensans', 'lato', 'montserrat', 'poppins', 'raleway', 'nunito', 'quicksand', 'josefin', 'atkinson']],
    ['With feet, for reading', ['serif', 'cambria', 'georgia', 'garamond', 'lora', 'merriweather', 'baskerville', 'crimson', 'slab']],
    ['For headings', ['playfair', 'cinzel', 'oswald', 'bebas', 'lobster', 'fredoka']],
    ['Written by hand', ['hand', 'comic', 'caveat', 'dancing', 'script']],
    ['Typewriter and code', ['mono', 'typewriter', 'jetbrains', 'firacode', 'sourcecode', 'robotomono', 'plexmono', 'inconsolata', 'spacemono', 'anonymous']]
  ],
  EVERYDAY: ['sans', 'calibri', 'serif', 'georgia', 'poppins', 'montserrat', 'playfair', 'hand'],

  get lately() { return (State.data.prefs.fonts || []).filter(k => DocHtml.FONTS[k]); },
  used(k) { State.data.prefs.fonts = [k, ...this.lately.filter(x => x !== k)].slice(0, 5); State.save(); },

  /** A taste of the language in use, after the name. */
  taste(text) { return /[\u0C00-\u0C7F]/.test(text) ? '\u0C05\u0C06' : /[\u0900-\u097F]/.test(text) ? '\u0905\u0906' : ''; },
  chip(k, cur, attr, taste) {
    const f = DocHtml.FONTS[k];
    return `<button type="button" class="dp-chip${cur === k ? ' on' : ''}" style="font-family:${f.css.replace(/"/g, "'")}" ${attr}="${k}" aria-pressed="${cur === k}">${f.label}${taste ? `<span aria-hidden="true">${taste}</span>` : ''}</button>`;
  },
  /** @param all what the button that opens the whole list carries */
  row(cur, attr, taste, all) {
    const show = [...new Set([cur, ...this.lately, ...this.EVERYDAY])].filter(k => DocHtml.FONTS[k]).slice(0, 10);
    return `<div class="dp-head"><p class="dp-label">Font</p><button type="button" class="dp-allfonts" ${all}>All ${this.count()} fonts${icon('i-chev')}</button></div><div class="dp-row is-scroll dp-fonts">${show.map(k => this.chip(k, cur, attr, taste)).join('')}</div>`;
  },
  count() { return Object.keys(DocHtml.FONTS).length; },
  all(cur, attr, taste) { return this.GROUPS.map(([l, ks]) => `<p class="dp-label">${l}</p><div class="dp-row dp-fonts">${ks.map(k => this.chip(k, cur, attr, taste)).join('')}</div>`).join(''); }
};
