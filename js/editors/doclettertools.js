/* Fylunor — tools for a letter.
 *
 * Part of js/editors/doc.js. A letter here is an ordinary document: nothing is
 * marked as "the address" or "the greeting". `Letter.read` works out which
 * paragraph is which from the order every letter has (sender, date, receiver,
 * subject, greeting, words, goodbye, name), so the tools also work on a letter
 * typed by hand or brought in from Word.
 *
 * Everything offered is a fixed list or a rule. Nothing is written for the
 * person, and nothing leaves the device.
 */
const Letter = {
  HELLO: /^\s*(dear\b|respected\b|sir\b|madam\b|to whom(so)?ever|hi\b|hello\b|महोदय|आदरणीय|प्रिय|मान्यवर|नमस्|जिस किसी|గౌరవ|ప్రియ|అయ్యా|ఆర్యా|నమస్)/i,
  BYE: /^\s*(yours\b|for [^\n]{1,60},$|with (love|best|warm|kind|many|regards|thanks|heartfelt|deep|sympathy)|(best|kind|warm) (regards|wishes)|regards\b|sincerely\b|love,|भवदीय|आपका|आपकी|सादर|धन्यवाद सहित|ఇట్లు|మీ విధేయ|భవదీయ|ధన్యవాదాలతో)/i,
  SUBJECT: /^\s*(subject|sub|re|विषय|విషయం)\s*[:.\-]/i,
  DATE: /^\s*(date\s*[:\-]|\[[^\]]*(date|तारीख|दिनांक|తేదీ)[^\]]*\]$|(\d{1,2}(st|nd|rd|th)?[\s./-]+(\p{L}[\p{L}\p{M}]+|\d{1,2})|\p{L}{3,9} \d{1,2})[,\s./-]+\d{2,4}\s*$)/iu,

  /** Which top-level block is which. Anything not found is null. */
  read(root) {
    const all = [...root.children].filter(n => n.matches('p,h1,h2,h3,table.bx')), said = n => n.textContent.trim(), at = re => all.findIndex(n => re.test(said(n)));
    let hello = at(this.HELLO);
    // A short line with a comma, straight after the subject, greets in any language.
    if (hello < 0) { const i = at(this.SUBJECT) + 1; if (i && all[i] && said(all[i]).length < 60 && /[,،]$/.test(said(all[i]))) hello = i; }
    const out = { hello: all[hello] || null, from: null, date: null, to: null, subject: null, body: [], bye: null, sign: null };
    const top = hello < 0 ? Math.min(all.length, 7) : hello;
    const date = all.slice(0, top).findIndex(n => this.DATE.test(said(n))), sub = at(this.SUBJECT);
    if (date >= 0) out.date = all[date];
    if (sub >= 0) out.subject = all[sub];
    const block = n => n !== out.date && n !== out.subject && said(n) && !/^(ref|reference|by )/i.test(said(n)) && !n.matches('.title,.subtitle');
    const first = date >= 0 ? all.slice(0, date).find(block) : null;
    // In Hindi and Telugu the receiver comes first, and the sender stands only at the end.
    const theirs = first && /^(सेवा में|प्रति|to\b)|గారికి/i.test(said(first));
    out.from = theirs ? null : first || null;
    const next = theirs ? first : all.slice(date + 1, sub >= 0 && sub < top ? sub : top).find(n => n !== first && block(n));
    out.to = hello < 0 && date < 0 ? null : next || null;
    let bye = -1;
    for (let i = all.length - 1; i > Math.max(hello, 0); i--) if (this.BYE.test(said(all[i])) && said(all[i]).length < 60) { bye = i; break; }
    // And a short line, an empty one and a name end it.
    if (bye < 0) for (let i = all.length - 3; i > Math.max(hello, 0); i--) if (/,$/.test(said(all[i])) && said(all[i]).length < 80 && !said(all[i + 1]) && said(all[i + 2])) { bye = i; break; }
    if (bye >= 0) { out.bye = all[bye]; out.sign = all.slice(bye + 1).find(n => said(n)) || null; }
    if (hello >= 0) out.body = [...root.children].filter(n => n.compareDocumentPosition(all[hello]) & 2 && n !== out.subject && (bye < 0 || n.compareDocumentPosition(all[bye]) & 4));
    return out;
  },
  /** Lines of an address or a name, as text. */
  lines(n) { const c = n?.cloneNode(true); c?.querySelectorAll('br').forEach(b => b.replaceWith('\n')); c?.querySelectorAll('p + p').forEach(p => p.prepend('\n')); return (c?.textContent || '').split('\n').map(s => s.trim()).filter(Boolean); },
  plain(n) { return DocHtml.text(n.outerHTML, false).trim(); },

  /** How many pages it is on paper, whatever the size of this screen. */
  pages(html, page) {
    const host = document.createElement('div');
    host.style.cssText = 'position:absolute;left:-9999px;top:0;width:600px;visibility:hidden';
    document.body.append(host);
    try {
      const p = Library.draw(host, { kind: 'doc', content: html, page, own: true }, 600), box = host.firstChild.firstChild, a = box.firstElementChild, z = box.lastElementChild;
      if (!a) return 0;
      const k = host.firstChild.getBoundingClientRect().width / host.firstChild.offsetWidth;
      return (z.getBoundingClientRect().bottom - a.getBoundingClientRect().top) / k * .75 / p.th;
    } finally { host.remove(); }
  },

  /* ---------- ready sentences ---------- */
  SAY: {
    'Opening': ['I am writing about [What it is about].', 'Thank you for your letter of [Their letter date].', 'I am writing to follow up on our talk on [Date we spoke].', 'I would like to ask for [What you need].', 'I am writing to tell you that [What has changed].', 'I hope this letter finds you well.', 'With reference to your letter of [Their letter date], I would like to say the following.'],
    'Asking': ['Please could you [What they should do] by [Reply date]?', 'I would be grateful for a reply by [Reply date].', 'Please tell me which papers are needed.', 'Please let me know whom I should meet, and when.', 'If this is not possible, please tell me why in writing.', 'Could we meet for a few minutes this week?'],
    'Explaining': ['The reason is that [Your reason].', 'This happened on [What happened date] at [Place].', 'I have enclosed copies of the papers that show this.', 'I spoke to [Who you spoke to] about it, but nothing has changed yet.', 'I have done what was asked of me: [What you did].'],
    'Reminding': ['I wrote to you on [First letter date] and have not had a reply yet.', 'This is a reminder that ₹[Amount due] was due on [Due date].', 'If you have already done this, please ignore this letter.', 'I would like to settle this before [Reply date].', 'If I do not hear from you by [Reply date], I will have to take the next step.'],
    'Saying sorry': ['I am sorry for the trouble this has caused you.', 'This was my mistake, and I take responsibility for it.', 'To put it right, I will [What you will do].', 'I have taken care that this does not happen again.', 'I understand that this let you down.'],
    'Thanking': ['Thank you for your help with [What they helped with].', 'I am grateful for the time you gave me.', 'Your support made a real difference to us.', 'Please pass my thanks on to everyone who helped.', 'Thank you for looking into this.'],
    'Saying yes': ['I am pleased to accept.', 'We are happy to agree to what you ask.', 'We confirm the arrangement as set out below.', 'You may go ahead from [Start date].'],
    'Saying no': ['Thank you for asking. I am sorry that I cannot say yes this time.', 'We looked at your request with care, but we are not able to agree to it.', 'The reason is [Your reason].', 'I hope we can work together another time.'],
    'Good or bad news': ['I am very pleased to tell you that [The good news].', 'I am sorry to have to tell you that [The bad news].', 'I know this is not the answer you hoped for.', 'Please call me if you would like to talk about it.'],
    'Closing': ['I look forward to hearing from you.', 'Please call me on [Your phone] if you have any questions.', 'Thank you for your time.', 'I look forward to meeting you.', 'Please write to me at the address above.', 'I would be happy to give any more details you need.']
  },

  /* ---------- stiff or worn-out words, and what to say instead ---------- */
  SWAPS: `kindly do the needful=please do what is needed|do the needful=do what is needed|please find enclosed herewith=I enclose|please find enclosed=I enclose|please find attached herewith=I attach|please find attached=I attach|enclosed herewith=enclosed|attached herewith=attached|enclosed please find=I enclose|attached please find=I attach|revert back to=reply to|kindly revert back=please reply|please revert back=please reply|kindly revert=please reply|please revert=please reply|revert back=reply|at the earliest=as soon as you can|at your earliest convenience=as soon as you can|prepone it=bring it forward|prepone=bring forward|preponed=brought forward|in order to=to|due to the fact that=because|in view of the fact that=because|owing to the fact that=because|in spite of the fact that=although|in the event that=if|in the event of=if there is|at this point of time=now|at this point in time=now|at the present time=now|in the near future=soon|with regard to=about|with regards to=about|in regards to=about|with respect to=about|in connection with=about|pertaining to=about|prior to=before|subsequent to=after|in lieu of=instead of|for the purpose of=for|a large number of=many|on a daily basis=every day|on a monthly basis=every month|on a regular basis=regularly|as per your request=as you asked|as per our discussion=as we discussed|as per=according to|the same is attached=it is attached|discuss about=discuss|please be informed that=|this is to inform you that=|i would like to inform you that=|i am writing this letter to inform you that=|it is requested that you=please|you are requested to=please|you are hereby requested to=please|i humbly request you to=please|kindly acknowledge receipt of the same=please confirm that you have received this|acknowledge receipt of=confirm that you have received|hereinafter=from here on|aforementioned=above|above mentioned=above|abovementioned=above|undersigned=me|utilise=use|utilize=use|commence=start|commenced=started|endeavour to=try to|ascertain=find out|terminate=end|remuneration=pay|facilitate=help with|purchase=buy|inform you regarding=tell you about|cope up with=cope with|return back=return|repeat again=repeat|reply back=reply|kindly=please|thanking you in anticipation=thank you|thanking you=thank you|yours truly=Yours sincerely|yours obediently=Yours faithfully|your's faithfully=Yours faithfully|your's sincerely=Yours sincerely|respected sir/madam=Dear Sir or Madam|respected sir=Dear Sir|respected madam=Dear Madam|dear sir/madam=Dear Sir or Madam|dear sirs=Dear Sir or Madam`.split('|').map(s => s.split('=')),

  /** Every one of them in the document: [{ b, s, e, put, was }]. The longest wins. */
  stiff(ed) {
    const out = [], list = [...this.SWAPS].sort((a, b) => b[0].length - a[0].length);
    for (const x of DocCheck.read(ed.el)) {
      const taken = [];
      for (const [from, to] of list) for (const m of x.text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}’'-])${from.replace(/[/]/g, '\\s*/\\s*').replace(/'/g, "['’]").replace(/ /g, '\\s+')}(?![\\p{L}\\p{N}’'-])`, 'giu'))) {
        let s = m.index, e = s + m[0].length, put = to;
        if (taken.some(([a, b]) => s < b && e > a) || x.gone.some(([a, b]) => s < b && e > a) || x.text.slice(0, s).lastIndexOf('[') > x.text.slice(0, s).lastIndexOf(']')) continue;
        const starts = !x.text.slice(0, s).trim() || /[.!?\n]\s*$/.test(x.text.slice(0, s));
        if (!put) { const n = /^,?\s*(\p{L})/u.exec(x.text.slice(e)); if (!n) continue; e += n[0].length; put = starts ? n[1].toUpperCase() : n[1]; }
        else if (starts) put = put[0].toUpperCase() + put.slice(1);
        taken.push([s, e]); out.push({ b: x.b, s, e, put, was: x.text.slice(s, e), all: x.text });
      }
    }
    return out.sort((a, b) => a.b === b.b ? a.s - b.s : a.b.compareDocumentPosition(b.b) & 4 ? -1 : 1);
  },

  /* ---------- going over it ---------- */
  /** What a careful reader would look for: [{ ok, say, why, fix, go }]. */
  check(ed) {
    const L = this.read(ed.el), out = [], said = n => n ? n.textContent.trim() : '', page = DocHtml.page(ed.page), head = page.header || page.headLogo;
    const add = (ok, good, bad, why = '', fix = '', go = null) => out.push(ok ? { ok, say: good } : { ok, say: bad, why, fix, go });
    add(L.date, 'It has a date', 'There is no date', 'A letter without a date is hard to rely on later.', 'Add the date', () => this.put(ed, 'date'));
    const indic = /[\u0900-\u097F\u0C00-\u0C7F]/.test(said(L.hello));
    add(L.from || head || indic && L.sign, 'It says who is writing', 'Your address is missing at the top', 'The reader needs to know where to reply.', 'Add it', () => this.put(ed, 'from'));
    const friend = /^\s*(hi|hello)\b/i.test(said(L.hello)) || /love/i.test(said(L.bye));
    if (!friend) {
      add(L.to, 'It says who it is for', 'The receiver’s name and address are missing', '', 'Add it', () => this.put(ed, 'to'));
      add(L.subject, 'It has a subject', 'There is no subject line', 'Offices sort letters by it.', 'Add one', () => this.put(ed, 'subject'));
      for (const [n, who] of [[L.from, 'Your address'], [L.to, 'The receiver’s address']]) { const t = said(n); if (n && this.lines(n).length > 2 && !/\[/.test(t) && !/\b\d{3}\s?\d{3}\b/.test(t)) add(false, '', `${who} has no PIN code`, 'The post needs the six numbers.'); }
    }
    add(L.hello, 'It has a greeting', 'There is no greeting', 'Dear Sir or Madam, or Dear and the name.', 'Add one', () => this.put(ed, 'hello'));
    add(L.bye, 'It has a closing', 'There is no closing', 'Yours sincerely or Yours faithfully, with your name under it.', 'Add it', () => this.put(ed, 'bye'));
    const hi = said(L.hello), bye = said(L.bye);
    if (/^dear/i.test(hi) && /^yours (faithfully|sincerely)/i.test(bye)) {
      const nameless = /\b(sir|madam)\b/i.test(hi), right = nameless ? 'faithfully' : 'sincerely', ok = new RegExp(right, 'i').test(bye);
      add(ok, 'The greeting and the closing go together', `Use Yours ${right} here`, nameless ? 'With Sir or Madam, the usual closing is Yours faithfully.' : 'With a name in the greeting, the usual closing is Yours sincerely.', 'Change it', () => { const f = DocTrack.flat(L.bye), m = /(faithfully|sincerely)/i.exec(f.text); DocCheck.fix(ed, [{ b: L.bye, s: m.index, e: m.index + m[0].length, put: right }]); });
    }
    if (/\b(enclos|attach)/i.test(L.body.map(said).join(' '))) add([...ed.el.children].some(n => /^\s*(enclosed|enclosures?|encl)\b/i.test(said(n))), 'What you enclose is listed', 'You enclose something, but there is no list of it', 'A list at the end helps the reader see that nothing is missing.', 'Add the list', () => this.put(ed, 'encl'));
    const n = this.pages(ed.html(), ed.page), asks = DocFill.asks(ed.el).length;
    add(n <= 1.001, 'It fits on one page', `It is ${Math.ceil(n - .001)} pages long`, 'Most letters are read in full only when they fit on one.');
    add(!asks, 'Nothing is left to fill in', `${asks} ${asks === 1 ? 'blank' : 'blanks'} still to fill in`, '', 'Fill in', () => DocFill.ask(ed));
    const stiff = this.stiff(ed).length;
    add(!stiff, 'The words are plain', `${stiff} stiff or old ${stiff === 1 ? 'phrase' : 'phrases'}`, 'There are shorter ways to say them.', 'Show them', () => LetterSheets.words(ed));
    return out;
  },

  /* ---------- putting in a part ---------- */
  PARTS: {
    ref: ['Reference number', 'i-hash'], post: ['Sent by', 'i-share'], attn: ['For the attention of', 'i-user'], yours: ['Their letter', 'i-mention'], place: ['Place', 'i-home'],
    encl: ['Enclosed papers', 'i-link'], copy: ['Copy to', 'i-copy'], ps: ['P.S.', 'i-write'], slip: ['Received slip', 'i-receipt']
  },
  put(ed, part, val = '') {
    const L = this.read(ed.el), p = (html, side = '') => { const n = document.createElement('p'); n.innerHTML = html; if (side) n.style.textAlign = side; return n; }, all = [...ed.el.children];
    const has = re => all.find(n => re.test(n.textContent.trim())), side = n => n?.style?.textAlign || '';
    // Where each goes: [node to stand after, node to stand before]
    const top = [null, all[0]], bottom = [all.findLast(n => n.textContent.trim()) || all.at(-1), null];
    let nodes, at, old = null;
    if (part === 'date') { nodes = [p(new Date().toLocaleDateString(DocFill.localeAt(ed.el) || 'en-IN', { day: 'numeric', month: 'long', year: 'numeric' }))]; at = L.from ? [L.from] : top; }
    if (part === 'from') { nodes = [p('[Your name]<br>[Your address]')]; at = top; }
    if (part === 'to') { nodes = [p('[Their name]<br>[Their address]')]; at = L.date ? [L.date] : L.from ? [L.from] : top; }
    if (part === 'subject') { nodes = [p('<b>Subject: [What it is about]</b>')]; at = L.hello ? [null, L.hello] : [L.to || L.date || L.from]; if (!at[0] && !at[1]) at = top; }
    if (part === 'hello') { nodes = [p('Dear Sir or Madam,')]; at = [L.subject || L.to || L.date || L.from]; if (!at[0]) at = top; }
    if (part === 'bye') { nodes = [p(/\b(sir|madam)\b/i.test(L.hello?.textContent || 'sir') ? 'Yours faithfully,' : 'Yours sincerely,'), p('<br>'), p('[Your name]')]; at = bottom; }
    if (part === 'ref') { old = has(/^ref(erence)?( no| number)?\s*[:.]/i); nodes = [p('Ref: [Reference number]', side(L.date))]; at = L.date ? [null, L.date] : top; }
    if (part === 'post') { const say = `By ${val}`; old = has(/^by (hand|registered post|speed post|email|courier)$/i); if (old) { old.textContent = say; ed.commit(); return ed.closePanel(); } nodes = [p(`<b>${say}</b>`)]; at = L.to ? [null, L.to] : L.date ? [L.date] : top; }
    if (part === 'attn') { old = has(/^(kind )?attention\s*:/i); nodes = [p('<b>Attention: [Name of the person]</b>')]; at = [L.to || L.date || L.from]; if (!at[0]) at = top; }
    if (part === 'yours') { old = has(/^your (letter|reference)/i); nodes = [p('Your letter: [Their reference number], dated [Their letter date]')]; at = L.subject ? [L.subject] : L.hello ? [null, L.hello] : bottom; }
    if (part === 'place') { old = has(/^place\s*:/i); nodes = [p('Place: [Place]')]; at = L.sign ? [L.sign] : bottom; }
    if (part === 'encl') { old = has(/^(enclosed|enclosures?|encl)\b/i); const u = document.createElement('ol'); u.innerHTML = '<li>[Name of the paper]</li><li>[Name of the paper]</li>'; nodes = [p('<b>Enclosed:</b>'), u]; at = bottom; }
    if (part === 'copy') { old = has(/^copy to\s*:/i); nodes = [p('Copy to: [Who gets a copy]')]; at = bottom; }
    if (part === 'ps') { old = has(/^p\.?\s?s\.?\b/i); nodes = [p('P.S. [One more line]')]; at = bottom; }
    if (part === 'slip') { old = has(/^received (this letter|a copy)/i); const h = document.createElement('hr'); nodes = [h, p('Received this letter on [Received date].'), p('Name: [Name of the person]<br>Signature and stamp:')]; at = bottom; }
    ed.closePanel();
    if (old) { ed.caretIn(old, true); old.scrollIntoView({ block: 'center' }); return toast('It is there already'); }
    if (ed.page.track) DocTrack.fresh(nodes);
    if (!all.length) ed.el.append(...nodes); else if (at[0]) at[0].after(...nodes); else at[1].before(...nodes);
    // An empty last line would leave the new part hanging below a gap.
    ed.caretIn(nodes[nodes.length - 1], true); ed.commit(); nodes[0].scrollIntoView({ block: 'center' });
  },

  /** Where the parts stand on the page. */
  layout(ed, how) {
    const L = this.read(ed.el), set = (n, v) => { if (!n || n.matches('table')) return; n.style.textAlign = v; if (!n.getAttribute('style')) n.removeAttribute('style'); };
    if (!L.hello && !L.date) { ed.closePanel(); return toast('This needs a letter with a date and a greeting'); }
    const all = [...ed.el.children], end = L.bye ? all.slice(all.indexOf(L.bye)).filter(n => !/^\s*(enclosed|copy to|p\.?s|received)/i.test(n.textContent) && !n.matches('ol,ul,hr')).slice(0, 3) : [];
    if (how === 'left') for (const n of [L.from, L.date, L.to, L.subject, ...end]) set(n, '');
    if (how === 'date') { for (const n of [L.from, L.to, L.subject, ...end]) set(n, ''); set(L.date, 'right'); }
    if (how === 'old') { set(L.from, 'right'); set(L.date, 'right'); set(L.to, ''); set(L.subject, 'center'); for (const n of end) set(n, 'right'); }
    ed.commit();
  },
  layoutNow(ed) { const L = this.read(ed.el), s = n => n?.style.textAlign || ''; return !L.date ? '' : s(L.date) !== 'right' ? 'left' : s(L.bye) === 'right' ? 'old' : 'date'; },

  /* ---------- a new letter from this one ---------- */
  /** The words of a new letter: [name, html]. */
  next(ed, kind) {
    const L = this.read(ed.el), html = n => n ? n.outerHTML : '', p = t => `<p>${t}</p>`, name = $('#editor-title').value.trim() || 'Letter';
    const about = (L.subject?.textContent || '').replace(this.SUBJECT, '').trim(), topic = esc(about ? `“${about}”` : '[What it was about]'), when = L.date && !/\[/.test(L.date.textContent) ? esc(L.date.textContent.replace(/^date\s*[:\-]\s*/i, '').trim()) : '[First letter date]';
    const date = L.date ? (() => { const d = L.date.cloneNode(false); d.innerHTML = '[Date]'; return d.outerHTML; })() : p('[Date]'), sub = t => `<p><b>Subject: ${t}</b></p>`;
    const hello = html(L.hello) || p('Dear Sir or Madam,'), end = html(L.bye) + (L.bye ? '<p><br></p>' : '') + html(L.sign), top = html(L.from) + date + html(L.to), again = about ? esc(about.replace(/^(first |second |final )?reminder:\s*/i, '')) : '[What it is about]';
    if (kind === 'first') return [`${name}, reminder`, top + sub(`Reminder: ${again}`) + hello + p(`I wrote to you on ${when} about ${topic}. I have not had a reply yet, and my letter may have been missed.`) + p('Please could you reply by [Reply date]? I enclose a copy of my letter to make it easier.') + p('If you have already replied, thank you, and please ignore this one.') + end];
    if (kind === 'second') return [`${name}, second reminder`, top + sub(`Second reminder: ${again}`) + hello + p(`I wrote to you on ${when} about ${topic}, and again on [Reminder date]. I still have no reply.`) + p('Please reply in writing by [Reply date], or tell me who is dealing with this and how to reach them.') + p('I enclose copies of both letters.') + end];
    if (kind === 'final') return [`${name}, final reminder`, top + sub(`Final reminder: ${again}`) + hello + p(`This is my third letter about ${topic}. The first was sent on ${when}.`) + p('Please settle this by [Reply date]. If I do not hear from you by then, I will take it to [Who you will go to next].') + p('I hope that will not be needed.') + end];
    if (kind === 'thanks') return [`${name}, thank you`, top + sub(`Thank you: ${again}`) + hello + p(`Thank you for your help with ${topic}. It has been settled.`) + p('I am grateful for [What they did well].') + end];
    // The other side writes back: sender and receiver change places.
    const swap = n => n && !n.matches('table') ? `<p>${esc(this.lines(n).join('\n')).replace(/\n/g, '<br>')}</p>` : n ? p(this.lines(n).map(esc).join('<br>')) : '';
    const who = this.lines(L.sign)[0] || '[Their name]';
    return [`Reply to ${name}`, (swap(L.to) || p('[Your name]<br>[Your address]')) + p('[Date]') + swap(L.from) + sub(`Your letter about ${again}`) + p(`Dear ${esc(who.replace(/^for /i, ''))},`) + p(`Thank you for your letter of ${when} about ${topic}.`) + p('[Your answer]') + p('Please write to me if you have any questions.') + p('Yours sincerely,') + '<p><br></p>' + p(esc(this.lines(L.to)[0] || '[Your name]'))];
  },

  /** An envelope, or labels to cut out. */
  envelope(ed, kind) {
    const L = this.read(ed.el), br = n => this.lines(n).map(esc).join('<br>'), from = br(L.from) || '[Your name]<br>[Your address]', to = br(L.to) || '[Their name]<br>[Their address]', name = $('#editor-title').value.trim() || 'Letter';
    if (kind === 'labels') {
      const cell = t => `<td><p><b>To</b></p><p><span style="font-size:13pt">${to}</span></p><p><span style="font-size:9pt"><b>From</b> ${t.replace(/<br>/g, ', ')}</span></p></td>`;
      return { name: `${name}, address labels`, page: { numbers: false, margin: 'narrow' }, content: `<table data-ds="frame" data-dc="grey"><tbody>${`<tr>${cell(from).repeat(2)}</tr>`.repeat(4)}</tbody></table>` };
    }
    return { name: `${name}, envelope`, page: { size: 'dl', orient: 'landscape', numbers: false, margin: 'custom', sides: { t: 1.2, r: 1.2, b: 1, l: 1.2 } },
      content: `<p style="line-height:1.2"><span style="font-size:9pt"><b>From</b><br>${from}</span></p><p style="margin-bottom:0pt"><br></p><table class="plain"><colgroup><col style="width:42%"><col style="width:58%"></colgroup><tbody><tr><td><br></td><td><p style="line-height:1.35"><span style="font-size:13pt"><b>To</b><br>${to}</span></p></td></tr></tbody></table>` };
  },

  /** The same letter as a message: no addresses, no closing formula lines wasted. */
  message(ed, kind) {
    const L = this.read(ed.el), b = kind === 'chat' ? '*' : '', about = (L.subject?.textContent || '').replace(this.SUBJECT, '').trim(), body = L.body.map(n => this.plain(n)).filter(Boolean).join('\n\n'), sign = this.lines(L.sign).join('\n');
    if (!L.hello || !body) return { about, text: DocHtml.text(ed.html(), false).trim() };
    const hello = this.plain(L.hello), bye = kind === 'chat' ? 'Thank you,' : this.plain(L.bye || document.createElement('p')) || 'Regards,';
    return { about, text: [kind === 'chat' && about ? `${b}${about}${b}` : '', hello, body, `${/thank/i.test(body.slice(-60)) && kind === 'chat' ? '' : `${bye}\n`}${sign}`].filter(Boolean).join('\n\n') };
  },

  /* ---------- a template from a finished document ---------- */
  /** What is about this one person or day: [{ b, s, e, was, name }]. */
  own(ed) {
    const L = this.read(ed.el), list = DocCheck.read(ed.el), found = [], all = list.map(x => x.text).join('\n');
    const MONTH = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sept?(?:ember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
    const kinds = [
      ['Email', /[\w.+-]+@[\w-]+\.[\w.-]*\w/g], ['GST number', /\b\d{2}[A-Z]{5}\d{4}[A-Z]\d?[A-Z\d]{2}\b/g], ['PAN', /\b[A-Z]{5}\d{4}[A-Z]\b/g], ['IFSC', /\b[A-Z]{4}0[A-Z\d]{6}\b/g],
      ['Date', new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH},?\\s+\\d{4}\\b|\\b${MONTH}\\s+\\d{1,2}(?:st|nd|rd|th)?,?\\s+\\d{4}\\b|\\b\\d{1,2}[./-]\\d{1,2}[./-]\\d{2,4}\\b|\\b\\d{4}-\\d{2}-\\d{2}\\b`, 'gi')],
      ['Amount', /(?<=₹\s?|\bRs\.?\s?|\bINR\s?)\d[\d,]*(?:\.\d{1,2})?/g], ['Phone', /(?<!\d)(?:\+91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5}(?!\d)/g], ['Account number', /(?<!\d)\d{11,18}(?!\d)/g], ['PIN code', /(?<!\d)[1-9]\d{2}\s?\d{3}(?!\d)/g]
    ];
    const name = s => { const w = s.trim().replace(/^(mr|mrs|ms|miss|dr|prof|shri|smt)\.?\s+/i, ''); return /^\p{Lu}[\p{L}\p{M}.'’]*(\s+\p{Lu}[\p{L}\p{M}.'’]*){0,3}$/u.test(w) && !/\b(sir|madam|all|team|parents?|friend|customer|colleagues?|manager|principal|officer|department|office|bank|school)\b/i.test(w) ? w : ''; };
    const who = [[name(this.lines(L.sign)[0] || this.lines(L.from)[0] || ''), 'Your name'], [name((L.hello?.textContent || '').replace(/^\s*dear\s+/i, '').replace(/[,:]\s*$/, '')), 'Their name'], [name(this.lines(L.to)[0] || ''), 'Their name']];
    for (const [w, label] of who) if (w && !kinds.some(k => k[2] === w)) kinds.push([label, new RegExp(`(?<![\\p{L}\\p{M}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{M}])`, 'gu'), w]);
    const seen = new Map(), count = {};
    for (const x of list) {
      const taken = [...x.text.matchAll(DocFill.RE)].map(m => [m.index, m.index + m[0].length]);
      for (const [label, re] of kinds) for (const m of x.text.matchAll(re)) {
        const s = m.index, e = s + m[0].length; if (taken.some(([a, b]) => s < b && e > a) || x.gone.some(([a, b]) => s < b && e > a)) continue;
        taken.push([s, e]);
        found.push({ b: x.b, s, e, was: m[0], label });
      }
    }
    found.sort((a, b) => a.b === b.b ? a.s - b.s : a.b.compareDocumentPosition(b.b) & 4 ? -1 : 1);
    // The same words become the same blank; the second date is a blank of its own.
    for (const f of found) { const k = `${f.label}|${f.was}`; if (!seen.has(k)) { const n = count[f.label] = (count[f.label] || 0) + 1; seen.set(k, n === 1 || /name$/.test(f.label) ? f.label : `${f.label} ${n}`); } f.name = seen.get(k); f.key = k; }
    return found;
  }
};

/* ================= the sheets ================= */
const LetterSheets = {
  /** The place again after a sheet: nothing has the caret then. */
  add(ed, text) { const p = document.createElement('p'); p.textContent = text; ed.putBlocks([p]); ed.commit(); },

  say(ed) {
    ed.closePanel();
    let cat = this.cat && Letter.SAY[this.cat] ? this.cat : Object.keys(Letter.SAY)[0];
    Sheet.open(`<h2 id="sheet-title">Ready sentences</h2><p class="sheet-sub">Tap one. It goes in where you were typing.</p>
      <div class="tp-kinds" id="lt-cats">${Object.keys(Letter.SAY).map(k => `<button type="button" class="dp-chip" data-cat="${k}">${k}</button>`).join('')}</div><div class="lt-said" id="lt-said"></div>`);
    const show = () => { this.cat = cat; for (const b of $$('#lt-cats button')) { b.classList.toggle('on', b.dataset.cat === cat); b.setAttribute('aria-pressed', b.dataset.cat === cat); } $('#lt-said').innerHTML = Letter.SAY[cat].map((s, i) => `<button type="button" data-i="${i}">${esc(s)}</button>`).join(''); };
    show();
    $('#lt-cats').addEventListener('click', e => { const b = e.target.closest('[data-cat]'); if (b) { cat = b.dataset.cat; show(); } });
    $('#lt-said').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) { Sheet.close(); this.add(ed, Letter.SAY[cat][+b.dataset.i]); } });
  },

  /** Ticks, before anything is changed. */
  ticks(ed, { title, sub, none, rows, ok, done }) {
    ed.closePanel();
    if (!rows.length) return toast(none);
    Sheet.open(`<h2 id="sheet-title">${title}</h2><p class="sheet-sub">${sub}</p>
      <div id="lt-rows" style="margin-top:var(--s3)">${rows.map((r, i) => `<label class="lt-row"><input type="checkbox" data-i="${i}"${r.off ? '' : ' checked'}><span>${r.html}</span></label>`).join('')}</div>
      <div class="fl-go"><button type="button" class="btn btn-primary" id="lt-ok">${ok}</button><button type="button" class="btn btn-ghost" data-act="close-sheet">Cancel</button></div>`);
    const on = () => $$('.lt-row input').filter(x => x.checked).map(x => rows[+x.dataset.i]);
    $('#lt-rows').addEventListener('change', () => { const b = $('#lt-ok'); if (b) b.disabled = !on().length; });
    $('#lt-ok').addEventListener('click', () => { const l = on(); Sheet.close(); done(l); });
  },

  words(ed) {
    const cut = h => { const s = Math.max(0, h.s - 22); return `${s ? '…' : ''}${esc(h.all.slice(s, h.s))}<s>${esc(h.was)}</s> <b>${esc(h.put)}</b>${esc(h.all.slice(h.e, h.e + 22))}${h.e + 22 < h.all.length ? '…' : ''}`; };
    this.ticks(ed, { title: 'Plainer words', sub: 'Stiff or old phrases, and a shorter way to say each.', none: 'No stiff phrases found', rows: Letter.stiff(ed).map(h => ({ h, html: cut(h) })), ok: 'Change the ticked ones',
      done: l => { const n = DocCheck.fix(ed, l.map(r => r.h)); ed.commit(); toast(`${n} changed`); } });
  },

  blanks(ed) {
    const all = Letter.own(ed), by = new Map(); for (const f of all) { if (!by.has(f.key)) by.set(f.key, []); by.get(f.key).push(f); }
    this.ticks(ed, { title: 'Turn into a template', sub: 'These belong to one person or one day. Each becomes a blank to fill in next time.', none: 'No names, dates or amounts found', ok: 'Make the blanks',
      rows: [...by.values()].map(l => ({ l, html: `<s>${esc(l[0].was)}</s> <b>[${esc(l[0].name)}]</b>${l.length > 1 ? ` in ${l.length} places` : ''}` })),
      done: l => { const n = DocCheck.fix(ed, l.flatMap(r => r.l).map(f => ({ b: f.b, s: f.s, e: f.e, put: `[${f.name}]` }))); ed.commit(); toast(`${n} ${n === 1 ? 'blank' : 'blanks'} made. Save as template is in the file’s menu`); } });
  },

  /** What was looked at, good and bad, with one tap to put each right. */
  list(ed, title, found) {
    ed.closePanel();
    const bad = found.filter(f => !f.ok);
    Sheet.open(`<h2 id="sheet-title">${title}</h2><p class="sheet-sub">${bad.length ? `${bad.length} ${bad.length === 1 ? 'thing' : 'things'} worth a look.` : 'Everything looked for is there.'}</p>
      <div id="lt-rows" style="margin-top:var(--s3)">${[...bad, ...found.filter(f => f.ok)].map(f => `<div class="lt-row${f.ok ? '' : ' is-bad'}">${icon(f.ok ? 'i-check' : 'i-warn')}<span>${esc(f.say)}${f.why ? `<br><small class="tiny">${esc(f.why)}</small>` : ''}${f.fix ? `<br><button type="button" class="dp-chip on" style="margin-top:8px" data-i="${found.indexOf(f)}">${f.fix}</button>` : ''}</span></div>`).join('')}</div>
      <button type="button" class="btn btn-ghost" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    $('#lt-rows').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (!b) return; Sheet.close(); found[+b.dataset.i].go(); if (!Sheet.isOpen) ed.commit(); });
  },

  message(ed) {
    ed.closePanel();
    let kind = 'email';
    Sheet.open(`<h2 id="sheet-title">Send it as a message</h2><p class="sheet-sub">The same words without the addresses. Change anything you like.</p>
      <div class="dp-seg lb-kinds" id="lt-kind">${[['email', 'Email'], ['chat', 'Chat message']].map(([k, l]) => `<button type="button" data-k="${k}">${l}</button>`).join('')}</div>
      <p class="tiny" id="lt-about" style="margin-top:var(--s3)"></p><textarea class="lt-text" id="lt-text" aria-label="The message"></textarea>
      <div class="fl-go"><button type="button" class="btn btn-primary" id="lt-copy">Copy</button>${navigator.share ? '<button type="button" class="btn btn-ghost" id="lt-share">Share</button>' : ''}</div>`);
    const show = () => { const m = Letter.message(ed, kind); $('#lt-text').value = m.text; $('#lt-about').textContent = kind === 'email' && m.about ? `Subject: ${m.about}` : ''; $('#lt-about').hidden = !$('#lt-about').textContent; for (const b of $$('#lt-kind button')) { b.classList.toggle('on', b.dataset.k === kind); b.setAttribute('aria-pressed', b.dataset.k === kind); } };
    show();
    $('#lt-kind').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { kind = b.dataset.k; show(); } });
    $('#lt-copy').addEventListener('click', () => navigator.clipboard?.writeText($('#lt-text').value).then(() => toast('Copied'), () => toast('Could not copy')));
    $('#lt-share')?.addEventListener('click', () => navigator.share({ text: $('#lt-text').value }).catch(() => {}));
  },

  /** A few choices, each a line to tap. */
  pick(ed, title, sub, rows, done) {
    ed.closePanel();
    Sheet.open(`<h2 id="sheet-title">${title}</h2><p class="sheet-sub">${sub}</p><div class="lt-said" id="lt-pick">${rows.map(([k, l, d]) => `<button type="button" data-k="${k}"><b>${l}</b>${d ? `<br><small class="tiny">${d}</small>` : ''}</button>`).join('')}</div>`);
    $('#lt-pick').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) { Sheet.close(); done(b.dataset.k); } });
  }
};

const DocLetterTools = {
  letterPanel() {
    const it = (act, id, l, val = '') => `<button type="button" class="dp-tile" data-doc="${act}" data-val="${val}">${icon(id)}<span>${l}</span></button>`, now = Letter.layoutNow(this);
    const chip = (act, l, val, on) => `<button type="button" class="dp-chip${on ? ' on' : ''}" data-doc="${act}" data-val="${val}"${on === undefined ? '' : ` aria-pressed="${on}"`}>${l}</button>`;
    return `
      <div class="dp-tiles">
        ${it('lt-say', 'i-quick', 'Ready sentences')}${it('lt-words', 'i-write', 'Plainer words')}${it('lt-check', 'i-check', 'Check the letter')}
        ${it('lt-next', 'i-redo', 'Reminder or reply')}${it('lt-env', 'i-frame', 'Envelope')}${it('lt-msg', 'i-share', 'As a message')}
        ${it('lt-blanks', 'i-blank', 'Turn into a template')}${it('many', 'i-people', 'One for each person')}${it('signature', 'i-sign', 'Signature')}
      </div>
      <p class="dp-label">Your name and address</p><div class="dp-row">${Object.entries(LetterTop.STYLES).map(([k, l]) => chip('lt-top', l, k)).join('')}</div>
      <p class="dp-label">Layout</p><div class="dp-row">${[['left', 'All on the left'], ['date', 'Date on the right'], ['old', 'Indented, the old way']].map(([k, l]) => chip('lt-lay', l, k, k === now)).join('')}</div>
      <p class="dp-label">Add a part</p>
      <div class="dp-tiles">${Object.entries(Letter.PARTS).map(([k, [l, i]]) => it('lt-part', i, l, k)).join('')}</div>`;
  },

  letterAct(what, val) {
    switch (what) {
      case 'library': this.closePanel(); return Library.open();
      case 'open': return this.openPanel('letter');
      case 'say': return LetterSheets.say(this);
      case 'words': return LetterSheets.words(this);
      case 'check': return LetterSheets.list(this, 'Check the letter', Letter.check(this));
      case 'msg': return LetterSheets.message(this);
      case 'blanks': return LetterSheets.blanks(this);
      case 'lay': Letter.layout(this, val); if (this.panel === 'letter') this.openPanel('letter'); return;
      case 'top': {
        const L = Letter.read(this.el), c = DocHtml.type(this.page).h2.color, ink = c && c !== '#111111' ? c : '#0b6157';
        if (!L.from || !LetterTop.wear(this.el, val, ink)) { this.closePanel(); return toast('Put your name and address first, with the date under them'); }
        this.syncShapes?.(); this.commit(); this.el.firstElementChild.scrollIntoView({ block: 'nearest' }); return;
      }
      case 'part': return val === 'post' ? LetterSheets.pick(this, 'Sent by', 'It is written above the receiver’s address.', [['hand', 'By hand'], ['registered post', 'By registered post'], ['speed post', 'By speed post'], ['courier', 'By courier'], ['email', 'By email']], k => Letter.put(this, 'post', k)) : Letter.put(this, val);
      case 'next': return LetterSheets.pick(this, 'A new letter from this one', 'It opens as a new document. This one stays as it is.', [['first', 'Reminder', 'Friendly, in case it was missed'], ['second', 'Second reminder', 'Asks who is dealing with it'], ['final', 'Final reminder', 'Gives a last date'], ['thanks', 'Thank you', 'When it has been settled'], ['reply', 'A reply to it', 'Sender and receiver change places']], async k => { const [name, content] = Letter.next(this, k); await Editor.open('doc', null, { name, content, page: structuredClone(this.page) }); toast('A new letter, saved apart from the first'); });
      case 'env': { const L = Letter.read(this.el); if (!L.to) { this.closePanel(); return toast('This needs a letter with a date and the receiver’s address'); } return LetterSheets.pick(this, 'Envelope', 'The addresses come from this letter.', [['dl', 'Long envelope', '22 × 11 cm, for a page folded in three'], ['labels', 'Address labels', 'Eight on an A4 page, to cut out and stick on']], k => Editor.open('doc', null, Letter.envelope(this, k))); }
    }
  }
};
