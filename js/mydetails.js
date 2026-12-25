/* Fylunor — My details: what forms and documents remember about a person.
 *
 * "Fill a form", "Fill in the blanks" and "Sign" remember a name, an address, a
 * phone number and an email, so they are typed once. This is where all of it can
 * be seen, changed and taken away, one at a time.
 *
 * It is kept by DocFill (js/docfill.js) on this device only: it is not in the
 * backup, and no ID, card or account number is ever remembered.
 */
const MyDetails = {
  GROUPS: [
    ['You', [
      ['your name', 'Name', 'name', 'text', 'words'], ['your address', 'Address', 'street-address', 'long', 'sentences'],
      ['your phone', 'Phone', 'tel', 'tel', 'off'], ['your email', 'Email', 'email', 'email', 'off']]],
    ['Your work', [
      ['company name', 'Company name', 'organization', 'text', 'words'], ['company address', 'Company address', 'off', 'long', 'sentences'],
      ['company phone', 'Company phone', 'off', 'tel', 'off'], ['company email', 'Company email', 'off', 'email', 'off'],
      ['company gstin', 'GST number', 'off', 'text', 'characters']]]
  ],
  was: {},          // what there was when the screen opened, for putting one back

  /** For the row in Profile. */
  say() {
    const n = Object.keys(DocFill.kept()).length;
    return n ? `${n} saved, for filling in forms` : 'Your name and address, for filling in forms';
  },

  /** @param back what this was opened over. Closing goes back to it, not to the page. */
  open(back = null) {
    const all = DocFill.kept(), known = new Set(this.GROUPS.flatMap(([, f]) => f.map(x => x[0])));
    const more = Object.keys(all).filter(k => !known.has(k)); this.was = { ...all };
    let i = 0;
    const field = ([k, label, auto, type, cap]) => {
      const v = all[k] || '', id = `md-${i++}`, at = `class="tk-text" id="${id}" data-k="${esc(k)}" autocomplete="${auto}" autocapitalize="${cap}" maxlength="${type === 'long' ? 400 : 200}"`;
      return `<div class="md-row"><label class="tk-label" for="${id}">${esc(label)}</label><div class="md-in">${type === 'long'
        ? `<textarea ${at} rows="2">${esc(v)}</textarea>` : `<input ${at} type="${type}" value="${esc(v)}">`}<button type="button" class="md-x" data-label="${esc(label)}"></button></div></div>`;
    };
    Sheet.open(`
      <h2 id="sheet-title">My details</h2>
      <p class="sheet-sub">Typed once, and filled in for you in forms and documents.</p>
      <div id="md">
        ${this.GROUPS.map(([t, f]) => `<h3 class="cv-h">${t}</h3>${f.map(field).join('')}`).join('')}
        ${more.length ? `<h3 class="cv-h">Also saved</h3><p class="tk-hint">Other answers you typed before.</p>${more.map(k => field([k, k[0].toUpperCase() + k.slice(1), 'off', all[k].length > 60 ? 'long' : 'text', 'sentences'])).join('')}` : ''}
        <div class="opt-row md-keep"><div style="flex:1"><div class="t">Remember what I type in forms</div><div class="d">It fills the boxes that are empty here. What you already have is never replaced.</div></div>
          <button type="button" class="switch${State.data.prefs.keepDetails ? ' on' : ''}" id="md-keep" role="switch" aria-checked="${Boolean(State.data.prefs.keepDetails)}" aria-label="Remember what I type in forms"><i></i></button></div>
        <p class="tk-hint">On this device only, and not in your backup. ID, card and account numbers are never remembered.</p>
        <div class="md-all" id="md-all"></div>
        <div class="tk-foot is-held"><button type="button" class="btn btn-primary" id="md-ok">${back ? 'Go back' : 'Done'}</button></div>
      </div>`, { is: 'tools/id' });
    Sheet.under = back;
    $('#sheet').scrollTop = 0;

    const box = $('#md');
    box.addEventListener('input', e => { if (e.target.dataset.k) { this.put(e.target.dataset.k, e.target.value); this.mark(e.target); } });
    box.addEventListener('keydown', e => {
      if (e.key !== 'Enter' || e.target.tagName !== 'INPUT') return;
      e.preventDefault(); const f = $$('[data-k]', box), next = f[f.indexOf(e.target) + 1]; if (next) next.focus(); else e.target.blur();
    });
    box.addEventListener('click', e => {
      const x = e.target.closest('.md-x');
      if (x) { const el = $('[data-k]', x.parentNode); el.value = el.value ? '' : this.was[el.dataset.k] || ''; this.put(el.dataset.k, el.value); return this.mark(el); }
      if (e.target.closest('#md-keep')) { const on = !State.data.prefs.keepDetails; State.setPref('keepDetails', on); const s = $('#md-keep'); s.classList.toggle('on', on); return s.setAttribute('aria-checked', on); }
      if (e.target.closest('#md-ok')) return Sheet.close();
      const act = e.target.closest('[data-md]')?.dataset.md;
      if (act === 'ask') return this.foot(true);
      if (act === 'no') return this.foot();
      if (act === 'yes') { DocFill.forget(); for (const el of $$('[data-k]', box)) { el.value = ''; this.mark(el); } this.foot(); toast('All removed'); this.tell(); }
    });
    for (const el of $$('[data-k]', box)) this.mark(el);
  },

  put(k, v) { DocFill.set(k, v); this.tell(); },
  tell() { const el = $('#pf-places [data-act="my-details"] .pf-d'); if (el) el.textContent = this.say(); },

  /** The button beside a box: takes the answer away, and then puts it back. */
  mark(el) {
    const b = $('.md-x', el.parentNode), has = Boolean(el.value), old = this.was[el.dataset.k], name = b.dataset.label.toLowerCase();
    b.hidden = !has && !old;
    b.innerHTML = icon(has ? 'i-close' : 'i-undo'); b.setAttribute('aria-label', has ? `Remove ${name}` : `Put ${name} back`);
    if (!$('#md-all [data-md="yes"]')) this.foot();
  },

  foot(sure = false) {
    const n = Object.keys(DocFill.kept()).length;
    $('#md-all').innerHTML = !n ? '' : sure
      ? `<p class="t">Remove ${n === 1 ? 'the one saved here' : `all ${n}`}?</p><div class="md-two"><button type="button" class="btn btn-danger" data-md="yes">Remove</button><button type="button" class="btn btn-quiet" data-md="no">Keep</button></div>`
      : n > 1 ? `<button type="button" class="btn btn-quiet" data-md="ask">${icon('i-trash')} Remove all of them</button>` : '';
  }
};
