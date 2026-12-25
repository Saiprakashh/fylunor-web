/* Fylunor — fix as you type, reading view, symbols, and a goal in words.
 *
 * Fixing waits for the end of a word, never touches one still being written by
 * the keyboard, and is a step of its own, so Undo gives back what was typed.
 * A word put back that way is left alone from then on.
 */
const DocAuto = {
  WAYS: { caps: ['Capital letters', 'Starts each sentence with one, and turns “i” into “I”.'], typos: ['Common mistakes', '“teh” becomes “the”, “dont” becomes “don’t”.'], quotes: ['Curly quotes', '"Like this" becomes “like this”.'], signs: ['Signs', '(c) becomes ©, -> becomes →, 1/2 becomes ½.'] },
  SIGNS: { '--': '–', '->': '→', '<-': '←', '<->': '↔', '=>': '⇒', '(c)': '©', '(r)': '®', '(tm)': '™', '1/2': '½', '1/4': '¼', '3/4': '¾', '...': '…', '!=': '≠', '<=': '≤', '>=': '≥', '+-': '±' },
  ABBR: /(?:^|\s)(?:[a-z]|mr|mrs|ms|dr|st|no|nos|vs|etc|eg|ie|approx|dept|govt|inc|ltd|pvt|co|prof|sr|jr|rs|fig|vol|pp?|ph|tel|ext|e\.g|i\.e|a\.m|p\.m)\.$/i,
  leave: new Set(),
  TYPOS: Object.fromEntries((`teh the;hte the;adn and;nad and;taht that;thta that;waht what;wich which;whcih which;wiht with;wtih with;recieve receive;recieved received;reciept receipt;reciepts receipts;beleive believe;belive believe;acheive achieve;freind friend;freinds friends;thier their;seperate separate;seperately separately;definately definitely;definitly definitely;occured occurred;occurence occurrence;untill until;tommorow tomorrow;tommorrow tomorrow;tomorow tomorrow;becuase because;becasue because;beacuse because;buisness business;bussiness business;busines business;adress address;adresses addresses;accomodate accommodate;accomodation accommodation;agian again;alot a lot;alwasy always;amoung among;arguement argument;begining beginning;calender calendar;cheif chief;collegue colleague;collegues colleagues;comittee committee;commitee committee;completly completely;concious conscious;definate definite;develope develop;diffrent different;dissapoint disappoint;embarass embarrass;enviroment environment;equiptment equipment;existance existence;experiance experience;familar familiar;finaly finally;foriegn foreign;fourty forty;foward forward;goverment government;gaurd guard;garantee guarantee;gratefull grateful;happend happened;harrass harass;immediatly immediately;immediatley immediately;imediately immediately;independant independent;intrest interest;knowlege knowledge;lenght length;liason liaison;libary library;lisence licence;maintainance maintenance;managment management;neccessary necessary;necessery necessary;necesary necessary;noticable noticeable;ocasion occasion;occassion occasion;oppurtunity opportunity;oportunity opportunity;paralel parallel;payed paid;peice piece;persue pursue;posession possession;possable possible;prefered preferred;presense presence;privelege privilege;probaly probably;proffesional professional;profesional professional;pronounciation pronunciation;quantaty quantity;realy really;recomend recommend;reccomend recommend;recommed recommend;refered referred;referance reference;relevent relevant;religous religious;remeber remember;responsability responsibility;responsable responsible;resturant restaurant;scedule schedule;shedule schedule;sence sense;similiar similar;sincerly sincerely;succesful successful;successfull successful;sucessful successful;suprise surprise;teh the;truely truly;tution tuition;unfortunatly unfortunately;usualy usually;vehical vehicle;wendesday Wednesday;wensday Wednesday;wierd weird;writting writing;yuo you;yoru your;ot to;fo of;`
    + `dont don't;doesnt doesn't;didnt didn't;isnt isn't;arent aren't;wasnt wasn't;werent weren't;hasnt hasn't;havent haven't;hadnt hadn't;wouldnt wouldn't;couldnt couldn't;shouldnt shouldn't;cant can't;wont won't;im I'm;ive I've;youre you're;theyre they're;thats that's;whats what's;theres there's;monday Monday;tuesday Tuesday;wednesday Wednesday;thursday Thursday;friday Friday;saturday Saturday;sunday Sunday;january January;february February;april April;july July;september September;october October;november November;december December;india India;english English;hindi Hindi;telugu Telugu`).split(';').map(p => { const i = p.indexOf(' '); return [p.slice(0, i), p.slice(i + 1)]; })),

  get prefs() { const p = State.data.prefs.fix || {}; return { caps: p.caps !== false, typos: p.typos !== false, quotes: p.quotes !== false, signs: p.signs !== false, own: Array.isArray(p.own) ? p.own : [] }; },
  set(change) { State.data.prefs.fix = { ...this.prefs, ...change }; State.save(); },

  /** Straight quotes in `word`, with `before` in front of it. After a number they are inches and feet. */
  curl(word, before) {
    let out = '';
    for (const ch of word) {
      const was = (before + out).slice(-1);
      if (ch !== '"' && ch !== "'") { out += ch; continue; }
      const open = !was || /[\s([{<\u2013\u2014\u201C\u2018/-]/.test(was), all = before + out;
      if (/\d/.test(was) && (ch === "'" || (all.match(/\u201C/g) || []).length <= (all.match(/\u201D/g) || []).length)) out += ch;
      else out += ch === '"' ? (open ? '\u201C' : '\u201D') : open ? '\u2018' : '\u2019';
    }
    return out;
  },

  /** What a finished word should be. `end` is what finished it. */
  word(raw, before, end, caps = true) {
    const p = this.prefs, low = raw.toLowerCase();
    if (this.leave.has(raw)) return raw;
    const own = p.own.find(([a]) => a.toLowerCase() === low); if (own) return own[1];
    if (p.signs && Object.hasOwn(this.SIGNS, low) && !(/^\d/.test(low) && /[\d/]$/.test(before))) return this.SIGNS[low];
    const [, lead, core, tail] = /^(["'\u201C\u2018([{]*)(.*?)([.,!?;:"'\u201D\u2019)\]}]*)$/s.exec(raw); let w = core;
    const mine = core && p.own.find(([a]) => a.toLowerCase() === core.toLowerCase());
    if (mine) return this.wrapUp(lead, mine[1], tail, before, p);
    if (/^[A-Za-z]+(?:['\u2019][A-Za-z]+)?$/.test(core) && !this.leave.has(core)) {
      const k = core.toLowerCase(), plain = core === k || core === k[0].toUpperCase() + k.slice(1);
      if (p.typos && plain && Object.hasOwn(this.TYPOS, k)) { const t = this.TYPOS[k]; w = core[0] !== k[0] ? t[0].toUpperCase() + t.slice(1) : t; }
      else if (p.typos && /^[A-Z]{2}[a-z]{2,}$/.test(core)) w = core[0] + k.slice(1);
      if (p.caps) {
        if (/^i(['\u2019](m|ve|ll|d))?$/.test(w)) w = `I${w.slice(1)}`;
        const last = before.replace(/["'\u201C\u2018([]+$/, '').replace(/[\s\u00A0]+$/, ''), sure = !last || (/[.!?\u0964]["'\u201D\u2019)]*$/.test(last) && /[\s\u00A0]["'\u201C\u2018([]*$/.test(before) && !this.ABBR.test(last) && !/\.\.$|\u2026$/.test(last));
        if (caps && sure && w === w.toLowerCase()) w = w[0].toUpperCase() + w.slice(1);
      }
    } else if (p.signs && /^[A-Za-z]+--[A-Za-z]+$/.test(core)) w = core.replace('--', '\u2014');
    else if (p.signs && /[^.]\.\.\.$/.test(raw) && tail === '...') return this.wrapUp(lead, w, '\u2026', before, p);
    return this.wrapUp(lead, w, p.signs && tail === '...' ? '\u2026' : tail, before, p);
  },
  wrapUp(lead, w, tail, before, p) { const all = lead + w + tail; return p.quotes && /["']/.test(all) ? this.curl(all, before) : all; },

  /* ================= settings ================= */
  open() {
    const p = this.prefs;
    Sheet.open(`
      <h2 id="sheet-title">Fix as you type</h2>
      <p class="sheet-sub">Undo gives back what you typed, and that word is then left alone.</p>
      <div class="fx-rows">${Object.entries(this.WAYS).map(([k, [t, m]]) => `<button type="button" class="rec" role="switch" aria-checked="${p[k]}" data-way="${k}"><span class="rec-body"><span class="t">${t}</span><span class="m">${esc(m)}</span></span><span class="switch${p[k] ? ' on' : ''}"><i></i></span></button>`).join('')}</div>
      <p class="dp-label">Your own shortcuts</p>
      <div class="dp-two fx-add"><input class="ds-input" id="fx-a" maxlength="30" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="When I type" aria-label="When I type"><input class="ds-input" id="fx-b" maxlength="300" autocomplete="off" placeholder="Write this" aria-label="Write this"></div>
      <button type="button" class="btn btn-ghost" id="fx-ok" style="margin-top:var(--s2)">Add shortcut</button>
      <div class="fx-own">${p.own.map(([a, b], i) => `<div><b>${esc(a)}</b><span>${esc(b)}</span><button type="button" data-off="${i}" aria-label="Remove ${esc(a)}">${icon('i-close')}</button></div>`).join('')}</div>
      <button type="button" class="btn btn-primary" style="margin-top:var(--s4)" data-act="close-sheet">Done</button>`);
    $('.fx-rows').addEventListener('click', e => { const b = e.target.closest('[data-way]'); if (!b) return; const on = !this.prefs[b.dataset.way]; this.set({ [b.dataset.way]: on }); b.setAttribute('aria-checked', on); b.querySelector('.switch').classList.toggle('on', on); });
    $('#fx-ok').addEventListener('click', () => {
      const a = $('#fx-a').value.trim(), b = $('#fx-b').value.trim();
      if (!a || /\s/.test(a)) { $('#fx-a').focus(); return toast(a ? 'Use one word, with no spaces' : 'Type the shortcut first'); }
      if (!b) { $('#fx-b').focus(); return toast('Type what it should write'); }
      this.set({ own: [...this.prefs.own.filter(([x]) => x.toLowerCase() !== a.toLowerCase()), [a, b]].slice(-200) }); this.leave.delete(a); this.open();
    });
    $('.fx-own').addEventListener('click', async e => {
      const b = e.target.closest('[data-off]'); if (!b) return; const [a] = this.prefs.own[b.dataset.off];
      if (await Dialog.confirm({ title: `Remove “${a}”?`, message: 'What you have already written stays as it is.', ok: 'Remove', danger: true })) this.set({ own: this.prefs.own.filter(x => x[0] !== a) });
      this.open();
    });
  }
};

const DOC_SIGNS = {
  'Common': ['i-omega', '₹ € £ $ ¥ ¢ % ‰ © ® ™ § ¶ † ‡ • · … – — “ ” ‘ ’ « » ¿ ¡ ° № ℃ ℉ ª º'],
  'Arrows': ['i-share', '← → ↑ ↓ ↔ ↕ ↖ ↗ ↘ ↙ ⇐ ⇒ ⇑ ⇓ ⇔ ➔ ➜ ➤ ▶ ◀ ▲ ▼ ► ◄ ↩ ↪ ↻ ↺'],
  'Maths': ['i-sum', '± × ÷ = ≠ ≈ ≡ < > ≤ ≥ ∞ √ ∛ ∑ ∏ ∫ ∂ ∆ π µ ∠ ⊥ ∥ ∴ ∵ ∈ ∉ ⊂ ⊆ ∪ ∩ ∅ ∀ ∃ ¬ ∧ ∨ ½ ⅓ ¼ ¾ ⅔ ⅛ ¹ ² ³ ⁴ ⁿ ₁ ₂ ₃'],
  'Ticks and shapes': ['i-check', '✓ ✔ ✗ ✘ ☐ ☑ ☒ ★ ☆ ✦ ✱ ● ○ ◉ ■ □ ▪ ▫ ◆ ◇ ♦ ♥ ♣ ♠ ☎ ✉ ✂ ✎ ☞ ☀ ☂ ♪ ♫ ♀ ♂ ⚠ ⚖ ♻'],
  'Numbers': ['i-hash', '① ② ③ ④ ⑤ ⑥ ⑦ ⑧ ⑨ ⑩ ❶ ❷ ❸ ❹ ❺ ❻ ❼ ❽ ❾ ❿ Ⅰ Ⅱ Ⅲ Ⅳ Ⅴ Ⅵ Ⅶ Ⅷ Ⅸ Ⅹ १ २ ३ ४ ५ ६ ७ ८ ९ ० ౧ ౨ ౩ ౪ ౫ ౬ ౭ ౮ ౯ ౦'],
  'Letters': ['i-type', 'á à â ä ã å æ ç é è ê ë í ì î ï ñ ó ò ô ö õ ø œ ß ú ù û ü ý ÿ Á À Ä Å Æ Ç É È Ñ Ö Ø Ü α β γ δ ε θ λ μ π ρ σ τ φ ω Γ Δ Θ Λ Σ Φ Ψ Ω ॐ'],
  'Faces': ['i-smile', '😀 😃 😄 😁 😅 😂 🙂 😉 😊 😇 😍 🤩 😘 😋 😜 🤔 🤗 🤫 😐 🙄 😏 😌 😴 🤒 😎 🤓 😕 😟 😢 😭 😱 😤 😡 🥳 🤯 🥺'],
  'People': ['i-people', '👍 👎 👌 ✌ 🤞 👋 🙏 👏 🙌 💪 🤝 ☝ 👉 👈 👇 ✍ 👀 👶 👦 👧 👨 👩 👴 👵 👮 👷 👩‍🏫 👨‍⚕️ 👩‍🌾 👪 ❤ 🧡 💛 💚 💙 💜 💔 💯'],
  'Nature and food': ['i-sun', '🌞 🌙 ⭐ 🌧 ⛈ ❄ 🌈 🔥 💧 🌍 🌳 🌴 🌱 🌾 🌹 🌻 🌺 🐶 🐱 🐄 🐘 🐅 🦚 🐦 🐟 🦋 🍎 🥭 🍌 🍇 🍅 🥕 🌽 🍚 🍛 🫓 🍲 🍰 ☕ 🥛'],
  'Things': ['i-star', '📌 📍 📎 📝 📄 📁 📅 📊 📈 📉 🔍 🔒 🔑 💡 🔔 📢 📞 📱 💻 🖨 📷 🎥 🎁 🎉 🎂 🏆 🥇 ⚽ 🏏 🎵 🏠 🏫 🏥 🏦 🏭 🛒 🚗 🚌 🚆 ✈ 🚜 ⏰ 💰 💳 🧾 📦 🔧 🪔 ✅ ❌ ❗ ❓']
};

/* ================= in the editor ================= */
const DocAutoTools = {
  /** The word that has just been finished: { node, from, to, raw, now }. */
  finished(end) {
    const s = getSelection(); if (!s.isCollapsed || !this.inside()) return null;
    let n = s.focusNode, o = s.focusOffset;
    if (end === '\n') {                                   // it is at the end of the line above
      const up = this.here(this.LEAF)?.previousElementSibling; if (!up?.matches(this.LEAF)) return null;
      const w = document.createTreeWalker(up, NodeFilter.SHOW_TEXT); let t = null; while (w.nextNode()) if (!w.currentNode.parentElement.closest('del')) t = w.currentNode;
      if (!t) return null; n = t; o = t.length;
    } else { if (n.nodeType !== 3 || !o) return null; o--; if (!/[\s\u00A0,!?;)]/.test(n.nodeValue[o])) return null; }
    if (n.parentElement.closest('a,pre,code,del,.fn,.eq,.shp,.toc,.tb,.xr,.fig,[data-f]')) return null;
    const raw = /[^\s\u00A0]*$/.exec(n.nodeValue.slice(0, o))[0]; if (!raw || raw.length > 60) return null;
    const block = this.up(n, this.LEAF); if (!block) return null;
    // The word may have begun in other formatting: half a word is not one to fix.
    const r = document.createRange(); r.selectNodeContents(block); r.setEnd(n, o - raw.length);
    const d = r.cloneContents(); d.querySelectorAll('del').forEach(x => x.remove()); d.querySelectorAll('br').forEach(x => x.replaceWith('\n'));
    if (d.querySelector?.('ul,ol,table')) return null;
    const before = d.textContent; if (raw.length === o && before && !/[\s\u00A0]$/.test(before)) return null;
    const now = DocAuto.word(raw, before, end, !block.matches('td,th,pre') && !/\n\s*$/.test(before));
    return now === raw ? null : { n, from: o - raw.length, to: o, raw, now };
  },

  /** Called for every letter. True when it put something right. */
  autoFix(e) {
    if (this.composing || e?.isComposing || !/^insert(Text|Paragraph|CompositionText)?$/.test(e?.inputType || '')) return false;
    const said = e.inputType === 'insertParagraph' ? '\n' : (e.data || '').slice(-1); if (!said) return false;
    if ((said === '"' || said === "'") && DocAuto.prefs.quotes) return this.curlHere(said);
    if (!/[\s\u00A0,!?;)]/.test(said) || !this.finished(said)) return false;
    this.commit();
    const f = this.finished(said); if (!f) return false;
    this.note(f.n);
    const s = getSelection(), same = s.focusNode === f.n, at = s.focusOffset;
    f.n.replaceData(f.from, f.to - f.from, f.now);
    if (same) s.collapse(f.n, Math.min(f.n.length, at + f.now.length - f.raw.length));
    this.keep(); this.reckon(); this.commit(); this.fixes = { at: this.at, raw: f.raw };
    return true;
  },
  curlHere(q) {
    const s = getSelection(), n = s.focusNode, o = s.focusOffset;
    if (n?.nodeType !== 3 || n.nodeValue[o - 1] !== q || n.parentElement.closest('pre,code,a')) return false;
    const block = this.up(n, this.LEAF); if (!block) return false;
    const r = document.createRange(); r.selectNodeContents(block); r.setEnd(n, o - 1);
    const now = DocAuto.curl(q, r.toString()); if (now === q) return false;
    n.replaceData(o - 1, 1, now); s.collapse(n, o); this.keep(); return true;
  },
  /** Undone: that word stays as it was typed. */
  autoUndone(from) { const f = this.fixes; if (f && f.at === from) { DocAuto.leave.add(f.raw); DocAuto.leave.add(f.raw.replace(/^\W+|\W+$/g, '')); this.fixes = null; } },

  /* ---------- symbols and emoji ---------- */
  signsPanel() {
    const mine = State.data.prefs.signs || [], names = Object.keys(DOC_SIGNS), on = this.signGroup || (mine.length ? 'Recent' : names[0]), all = on === 'Recent' ? mine : DOC_SIGNS[on][1].split(' ');
    return `<div class="dp-row is-scroll dp-kinds">${(mine.length ? ['Recent', ...names] : names).map(k => `<button type="button" class="dp-chip${k === on ? ' on' : ''}" aria-pressed="${k === on}" data-doc="x-signs" data-val="${k}">${k}</button>`).join('')}</div>
      <div class="dp-signs">${all.map(s => `<button type="button" data-doc="symbol" data-val="${s}" aria-label="${s}">${s}</button>`).join('')}</div>`;
  },
  signUsed(s) { State.data.prefs.signs = [s, ...(State.data.prefs.signs || []).filter(x => x !== s)].slice(0, 28); State.save(); },

  /* ---------- a goal in words ---------- */
  goalRow(words) {
    const g = +this.page.goal || 0;
    return `<div class="ds-goal"><label class="dp-label" for="ds-goal">Goal, in words</label><div class="dp-two"><input class="ds-input" id="ds-goal" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="None" value="${g || ''}"><p id="ds-left">${this.goalSays(words, g)}</p></div><i class="ds-bar"><b id="ds-bar" style="width:${g ? Math.min(100, words / g * 100) : 0}%"></b></i></div>`;
  },
  goalSays(n, g) { return !g ? 'Set one to see how far you are.' : n >= g ? 'You have reached it.' : `${(g - n).toLocaleString()} to go (${Math.floor(n / g * 100)}%)`; },
  wireGoal(words) {
    $('#ds-goal')?.addEventListener('input', e => {
      const g = Math.min(500000, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0);
      this.page = { ...this.page, goal: g }; Editor.markDirty(); this.count();
      $('#ds-left').textContent = this.goalSays(words, g); $('#ds-bar').style.width = `${g ? Math.min(100, words / g * 100) : 0}%`;
    });
  },
  showCount(o, n) {
    const g = +this.page.goal || 0, done = g && n >= g;
    o.textContent = g ? `${n.toLocaleString()} of ${g.toLocaleString()}` : `${n.toLocaleString()} ${n === 1 ? 'word' : 'words'}`;
    o.classList.toggle('has-goal', Boolean(g)); o.classList.toggle('is-done', Boolean(done)); o.style.setProperty('--done', `${g ? Math.min(100, n / g * 100) : 0}%`);
    if (g) o.setAttribute('aria-label', `${n} of ${g} words`); else o.removeAttribute('aria-label');
    if (done && this.goalWas === false) toast(`You have reached ${g.toLocaleString()} words`);
    this.goalWas = g ? Boolean(done) : null;
  },

  /* ---------- reading view ----------
     A copy to read, so nothing in the document can be changed by accident. */
  LOOKS_READ: { light: 'Light', cream: 'Cream', dark: 'Dark' },
  reading() {
    if (this.isBlank()) return toast('Write something first');
    this.closePanel(); this.commit(); getSelection().removeAllRanges(); this.el.blur();
    const kept = { size: 1.2, look: 'cream', ...(State.data.prefs.reading || {}) }, top = $('#editor-body').getBoundingClientRect().top + 60;
    const from = Math.max(0, [...this.el.children].findIndex(b => b.getBoundingClientRect().bottom > top)), copy = this.el.cloneNode(true);
    for (const a of ['id', 'contenteditable', 'role', 'aria-multiline', 'aria-label', 'data-hint', 'spellcheck', 'tabindex']) copy.removeAttribute(a);
    copy.className = 'doc-surface rd-page';
    copy.querySelectorAll('.is-picked,.on').forEach(n => n.classList.remove('is-picked', 'on'));
    copy.querySelectorAll('del,[data-pd]').forEach(n => n.remove()); copy.querySelectorAll('ins').forEach(n => n.replaceWith(...n.childNodes));
    copy.querySelectorAll('hr.pb,hr.two,hr.three,hr.one,hr.cb,hr.turn,hr.back').forEach(n => { if (n.matches('.pb')) n.className = 'rd-gap'; else n.classList.add('rd-off'); });
    [...copy.children].forEach((n, i) => { n.dataset.i = i; });
    for (const t of copy.querySelectorAll('table')) if (!t.parentElement.closest('table')) { const w = document.createElement('div'); w.className = 'rd-wide'; if (t.dataset.i) w.dataset.i = t.dataset.i; t.replaceWith(w); w.append(t); }
    const host = document.createElement('div'); host.className = 'doc-read'; host.id = 'doc-read'; host.setAttribute('role', 'dialog'); host.setAttribute('aria-label', 'Reading view');
    host.innerHTML = `<div class="rd-top"><button type="button" data-rd="off" aria-label="Close reading view">${icon('i-close')}</button><b></b><output id="rd-far"></output></div>
      <div class="rd-body" tabindex="0"></div>
      <div class="rd-bar"><button type="button" data-rd="heads" aria-label="Headings">${icon('i-list')}</button><button type="button" data-rd="less" aria-label="Smaller text"><small>A</small></button><button type="button" data-rd="more" aria-label="Bigger text"><big>A</big></button>${Object.entries(this.LOOKS_READ).map(([k, l]) => `<button type="button" class="rd-look" data-rd="look" data-v="${k}" aria-label="${l}"><i></i></button>`).join('')}</div>`;
    const body = host.querySelector('.rd-body'), far = host.querySelector('#rd-far'), words = this.words(), heads = [...copy.querySelectorAll('h1,h2,h3')].filter(h => h.textContent.trim());
    host.querySelector('.rd-top b').textContent = $('#editor-title')?.value || 'Document';
    copy.style.cssText += `;${$('#doc-paper').getAttribute('style') || ''}`; copy.style.removeProperty('background'); copy.style.removeProperty('background-image'); copy.style.removeProperty('zoom');
    body.append(copy);
    const notes = $('#doc-notes'); if (notes && !notes.hidden) { const d = notes.cloneNode(true); d.removeAttribute('id'); d.className = 'rd-notes'; d.querySelectorAll('button').forEach(b => { const p = document.createElement('p'); p.append(...b.childNodes); b.replaceWith(p); }); copy.append(d); }
    if (!heads.length) host.querySelector('[data-rd=heads]').hidden = true;
    const dress = () => {
      statusIcons(kept.look !== 'dark'); host.dataset.look = kept.look; host.style.setProperty('--rd', kept.size);
      for (const b of host.querySelectorAll('.rd-look')) b.setAttribute('aria-pressed', b.dataset.v === kept.look);
      host.querySelector('[data-rd=less]').disabled = kept.size <= .85; host.querySelector('[data-rd=more]').disabled = kept.size >= 2.4;
      State.data.prefs.reading = { ...kept }; State.save();
    };
    const where = () => { const y = body.getBoundingClientRect().top + 8; return [...copy.children].findIndex(n => n.getBoundingClientRect().bottom > y); };
    const go = i => { const n = copy.children[i]; if (n) body.scrollTop += n.getBoundingClientRect().top - body.getBoundingClientRect().top - 8; };
    const say = () => { const max = body.scrollHeight - body.clientHeight, k = max > 4 ? Math.min(1, body.scrollTop / max) : 1, left = Math.ceil(words * (1 - k) / 200); far.textContent = k > .98 ? 'End' : `${left} min left`; };
    host.addEventListener('click', async e => {
      const b = e.target.closest('[data-rd]'), a = e.target.closest('a[href]');
      if (a) { e.preventDefault(); if (/^https?:/i.test(a.href) && await Dialog.confirm({ title: 'Open this link?', message: a.href, ok: 'Open' })) window.open(a.href, '_blank', 'noopener'); return; }
      if (!b) return; const w = b.dataset.rd;
      if (w === 'off') return this.readingOff();
      if (w === 'heads') {
        const least = Math.min(...heads.map(h => +h.tagName[1]));
        Sheet.open(`<h2 id="sheet-title">Headings</h2><div class="rd-heads">${heads.map((h, i) => `<button type="button" data-h="${i}" style="--d:${+h.tagName[1] - least}">${esc(DocHtml.headText ? DocHtml.headText(h) : h.textContent)}</button>`).join('')}</div>`);
        return $('.rd-heads').addEventListener('click', x => { const i = x.target.closest('[data-h]')?.dataset.h; if (i !== undefined) { Sheet.close(); body.scrollTop += heads[i].getBoundingClientRect().top - body.getBoundingClientRect().top - 12; } });
      }
      const i = where(); if (w === 'look') kept.look = b.dataset.v; else kept.size = Math.round((kept.size + (w === 'more' ? .15 : -.15)) * 100) / 100;
      dress(); go(i); say();
    });
    body.addEventListener('scroll', say, { passive: true });
    this.readAt = () => +(copy.children[where()]?.dataset.i || 0);
    $('#screen-editor').append(host); $('#screen-editor').classList.add('is-reading'); dress(); go(from); say(); body.focus({ preventScroll: true });
  },
  readingOff() {
    const host = $('#doc-read'); if (!host) return false;
    const i = this.readAt?.() || 0; host.remove(); $('#screen-editor').classList.remove('is-reading'); statusIcons(State.data.prefs.theme === 'light');
    this.el.children[i]?.scrollIntoView({ block: 'start' }); this.refresh(); return true;
  }
};
