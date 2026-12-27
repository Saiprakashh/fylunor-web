/* Fylunor — DOM helpers, greeting engine, overlays */

const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const icon = (id, cls = '') => `<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;

/**
 * A picture file from a canvas. Use this, never canvas.toBlob or convertToBlob:
 * Android's WebView leaves those until the page is idle, and with anything
 * moving on screen it never is, so each call sits for four seconds first.
 * @returns a Blob, or null when the canvas is too large for this device
 */
async function canvasBlob(canvas, type = 'image/png', quality) {
  const url = canvas.toDataURL(type, quality), at = url.indexOf(',') + 1;
  if (url.length <= at) return new Promise(done => canvas.toBlob(done, type, quality));
  const text = atob(url.slice(at)), bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i);
  return new Blob([bytes], { type: url.slice(5, url.indexOf(';')) });
}

const esc = s => String(s).replace(/[&<>"']/g, c => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

/* =========================================================
   Greeting engine — period is derived from local device time
   ========================================================= */
const GREETING_PERIODS = [
  { id: 'morning',   from: 5,  to: 12, label: 'Good morning',   sub: 'What would you like to create today?' },
  { id: 'afternoon', from: 12, to: 17, label: 'Good afternoon', sub: 'Ready to continue your work?' },
  { id: 'evening',   from: 17, to: 21, label: 'Good evening',   sub: "Let's finish something important." },
  { id: 'night',     from: 21, to: 29, label: 'Good night',     sub: 'Need one quick action before you finish?' }
];

function periodAt(date = new Date()) {
  const h = date.getHours();
  const hh = h < 5 ? h + 24 : h;                       // 00:00–04:59 belongs to the night block
  return GREETING_PERIODS.find(p => hh >= p.from && hh < p.to) || GREETING_PERIODS[3];
}

function greetingFor(name, date = new Date()) {
  const p = periodAt(date);
  return { period: p.id, text: name ? `${p.label}, ${name}` : `${p.label} 👋`, sub: p.sub };
}

function msUntilNextPeriod(date = new Date()) {
  const p = periodAt(date);
  const boundary = new Date(date);
  boundary.setMinutes(0, 0, 0);
  // The night block wraps midnight, so it always ends at the next 05:00.
  boundary.setHours(p.id === 'night' ? 5 : p.to);
  if (boundary <= date) boundary.setDate(boundary.getDate() + 1);
  return boundary - date;
}

const formatDate = (d = new Date()) =>
  d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

const formatTime = ts =>
  new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

function relativeDay(ts) {
  const d = new Date(ts), now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return 'today';
  const y = new Date(now); y.setDate(y.getDate() - 1);
  return d.toDateString() === y.toDateString() ? 'yesterday' : `on ${d.toLocaleDateString()}`;
}

/* =========================================================
   Backup status — understandable without opening Settings
   ========================================================= */
const BACKUP_STATUS = {
  synced:   { tone: 'ok',     label: 'Backed up',
              means: 'Every file has reached your Drive.' },
  syncing:  { tone: 'info',   label: 'Syncing…', pulse: true,
              means: 'Files are going up now.' },
  waiting:  { tone: 'warn',   label: 'Waiting for Wi-Fi',
              means: 'Backup is on and will run on the next Wi-Fi connection.' },
  failed:   { tone: 'danger', label: 'Backup failed',
              means: 'The last attempt did not finish. Back up now to try again.' },
  disabled: { tone: '',       label: 'Backup off',
              means: 'Nothing is copied off this device. Sign in with Google to turn it on.' }
};

function backupChip(status) {
  const s = BACKUP_STATUS[status] || BACKUP_STATUS.disabled;
  return `<button class="chip" data-tone="${s.tone}" data-act="backup-info">
    <span class="dot${s.pulse ? ' pulse' : ''}"></span>${s.label}
  </button>`;
}

/* =========================================================
   Overlays: bottom sheet + toast
   ========================================================= */
const Sheet = {
  turn: 0,          // changes whenever a pop-up opens or closes
  under: null,      // what this one was opened over, and closing it goes back to
  /** For work that is waited for. Take it right after the waiting pop-up opens; it says
      false once that pop-up was closed or something else opened, and then the result
      must not appear, nor be kept where the next file's would be. */
  still() {
    const turn = this.turn, from = performance.now(), here = () => this.turn === turn;
    /** The same, asked right before something is saved. After long work a tap may still be waiting to be heard. */
    here.settled = async () => { if (performance.now() - from > 250) await new Promise(done => setTimeout(done, 80)); return here(); };
    return here;
  },
  /** @param wear what this one pop-up wears, when that is not what was tapped: { is, tone } */
  open(html, wear = null) {
    Face.once = wear; this.turn++; this.under = null;
    // Opened while someone is writing, the keyboard would cover its buttons.
    if (document.activeElement?.isContentEditable) document.activeElement.blur();
    if (!this.isOpen) this.from = document.activeElement?.closest?.('button, a, [role="button"], [role="tab"]') || null;
    $('#sheet-content').innerHTML = html;
    this.modal(true);
    $('#sheet').classList.add('on');
    $('#scrim').classList.add('on');
    document.body.style.overflow = 'hidden';
    // A native banner floats above the page, so it would sit on top of a sheet.
    Ads.sync();
  },
  close() {
    if (this.under) { const up = this.under; this.under = null; return up(); }
    this.turn++;
    if ($('#sp-now')) Speech.stop();         // however it was closed, the voice goes with it
    $('#sheet').classList.remove('on');
    $('#scrim').classList.remove('on');
    this.modal(false);
    document.body.style.overflow = '';
    Ads.sync();
    // Drop the content once it's off screen: a closed sheet's markup would
    // otherwise keep live nodes (and their ids) in the document.
    setTimeout(() => {
      if (!this.isOpen) { $('#sheet-content').innerHTML = ''; ToolKit.rest(); }
    }, 400);
  },
  /** A screen reader on a phone reads nothing but the pop-up that says it is modal, and it goes on
      doing so after the pop-up has slid away. So a closed one must not say it, and must not keep the
      focus: that goes back to the button it was opened with, unless something else has taken it. */
  modal(on) {
    const el = $('#sheet'); el.inert = !on;
    if (on) return el.setAttribute('aria-modal', 'true');
    el.removeAttribute('aria-modal'); if (el.contains(document.activeElement)) document.activeElement.blur(); const from = this.from; this.from = null;
    setTimeout(() => { const now = document.activeElement; if (!this.isOpen && from?.isConnected && from.offsetParent && (!now || now === document.body)) from.focus({ preventScroll: true }); }, 0);
  },
  from: null,
  get isOpen() { return $('#sheet').classList.contains('on'); }
};

/* Native prompt()/confirm() are unavailable in embedded WebViews and blocked in
   some browser contexts, so Fylunor asks with its own sheet instead. */
/* Input types this dialog will pass through to the element. Anything else falls
   back to text. `date` earns its place because the alternative is asking people
   to type "2026-12-29" by hand, and a mistyped expiry date is worse than no
   date at all — it would be trusted. */
const DIALOG_INPUT_TYPES = ['text', 'password', 'date', 'number', 'email', 'tel'];

const Dialog = {
  ask({ title, message = '', value = '', placeholder = '', ok = 'Save', cancel = 'Cancel', type = 'text' }) {
    return new Promise(resolve => {
      Sheet.open(`
        <h2 id="sheet-title">${esc(title)}</h2>
        ${message ? `<p class="sheet-sub">${esc(message)}</p>` : ''}
        <div class="search" style="margin-top:var(--s5)">
          <input id="dlg-input" type="${DIALOG_INPUT_TYPES.includes(type) ? type : 'text'}"
                 ${type === 'password' ? 'autocomplete="new-password"' : ''}
                 value="${esc(value)}" placeholder="${esc(placeholder)}" aria-label="${esc(title)}">
        </div>
        <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
          <button class="btn btn-primary" id="dlg-ok">${esc(ok)}</button>
          <button class="btn btn-quiet" id="dlg-cancel">${esc(cancel)}</button>
        </div>`);

      const input = $('#dlg-input');
      const done = v => { Sheet.close(); resolve(v); };
      input.focus();
      /* select() is only defined for text-like inputs and throws an
         InvalidStateError on date and number — which would take the whole
         dialog down before its buttons were wired. */
      try { input.select(); } catch { /* nothing to select on this type */ }
      input.addEventListener('keydown', e => {
        if (e.key === 'Enter') done(input.value.trim() || null);
        if (e.key === 'Escape') done(null);
      });
      $('#dlg-ok').addEventListener('click', () => done(input.value.trim() || null));
      $('#dlg-cancel').addEventListener('click', () => done(null));
    });
  },

  /**
   * Pick one of a list. Resolves with the option's `value`, or null if cancelled.
   * Options: [{ value, label, detail }]. Listeners are attached directly rather
   * than routed through data-act, so the caller gets an answer back instead of
   * having to park state somewhere and pick it up in another handler.
   */
  choose({ title, message = '', options, cancel = 'Cancel', icon: glyph = 'i-chev' }) {
    return new Promise(resolve => {
      Sheet.open(`
        <h2 id="sheet-title">${esc(title)}</h2>
        ${message ? `<p class="sheet-sub">${esc(message)}</p>` : ''}
        <div class="section" style="margin-top:var(--s4)">
          ${options.map((o, i) => `
            <button class="rec" data-choice="${i}">
              <span class="glyph${o.kind ? ' is-file' : ''}">${o.kind ? kindArt(o.kind) : icon(o.icon || glyph)}</span>
              <span class="rec-body"><span class="t">${esc(o.label)}</span>
                ${o.detail ? `<span class="d">${esc(o.detail)}</span>` : ''}</span>
              <span class="go">${icon('i-chev')}</span>
            </button>`).join('')}
        </div>
        <button class="btn btn-quiet" style="margin-top:var(--s4)" id="dlg-cancel">${esc(cancel)}</button>`);

      const done = v => { Sheet.close(); resolve(v); };
      $$('[data-choice]').forEach(b =>
        b.addEventListener('click', () => done(options[Number(b.dataset.choice)].value)));
      $('#dlg-cancel').addEventListener('click', () => done(null));
    });
  },

  confirm({ title, message = '', ok = 'Confirm', cancel = 'Cancel', danger = false }) {
    return new Promise(resolve => {
      Sheet.open(`
        <h2 id="sheet-title">${esc(title)}</h2>
        ${message ? `<p class="sheet-sub">${esc(message)}</p>` : ''}
        <div style="display:grid;gap:var(--s2);margin-top:var(--s6)">
          <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="dlg-ok">${esc(ok)}</button>
          <button class="btn btn-quiet" id="dlg-cancel">${esc(cancel)}</button>
        </div>`, danger ? { is: /delete|erase|remove|empty/i.test(ok + title) ? 'i-trash' : 'i-warn', tone: 'danger' } : null);
      const done = v => { Sheet.close(); resolve(v); };
      $('#dlg-ok').addEventListener('click', () => done(true));
      $('#dlg-cancel').addEventListener('click', () => done(false));
    });
  }
};

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  // Emptied once it has faded, so that a screen reader does not come upon old news.
  toastTimer = setTimeout(() => { t.classList.remove('on'); toastTimer = setTimeout(() => { t.textContent = ''; }, 600); }, 2400);
}

/* =========================================================
   When something fails, say so

   An `await` that rejects inside a click handler skips every line after it.
   The toast that would have said "Saved" never runs, nothing on screen moves,
   and the person is left tapping a button that appears to do nothing. That is
   the worst way for software to fail, because it is indistinguishable from the
   button being broken and there is nothing to report or act on.

   THIS SPEAKS ONCE, FROM ONE PLACE. Two rules keep it that way:

     1. A handler that already caught its own error has told the person in its
        own words — this must not speak over it. It never sees those, because a
        caught rejection is never delivered here.
     2. Anything that reports and then re-throws marks the error with `__told`,
        and both routes below skip it. Nothing in the app does that yet; the
        flag exists so the first thing that does cannot cause a double toast.

   `AbortError` is not a failure. It is what the share sheet and the folder
   picker throw when the person closes them, and saying "that did not finish"
   about a deliberate cancellation would be noise.
   ========================================================= */
const Failures = {
  quiet(err) {
    return err?.name === 'AbortError' || err?.__told === true;
  },

  /**
   * What to say. Specific where the cause is knowable and has a remedy;
   * vague — deliberately — where it is not.
   */
  wordFor(err) {
    const name = err?.name || '';
    const msg = String(err?.message || '');

    /* The realistic one for a document app holding PDFs and scans: the browser
       has run out of room. It has a real remedy, so it gets its own words. */
    if (name === 'QuotaExceededError' || /quota|storage full|no space/i.test(msg)) {
      return 'There is no room left on this device, so that could not be saved. Free some space and try again.';
    }
    if (name === 'NotAllowedError') return 'That needs a permission this device has not given.';
    if (name === 'SecurityError') return 'The browser blocked that.';
    if (name === 'NotFoundError') return 'What that needed could not be found.';
    if (/network|failed to fetch/i.test(msg)) return 'That needed the network and could not reach it.';

    /* Note what this does NOT say. It does not claim nothing was changed: a
       handler can fail half way through, and promising otherwise would be a
       comfortable lie of exactly the kind this app avoids elsewhere. */
    return 'That did not finish. Nothing else has been touched.';
  },

  say(err, where) {
    if (this.quiet(err)) return;
    if (err && typeof err === 'object') err.__told = true;
    // The person gets plain words; the console keeps the real error for anyone
    // who comes looking, so this never swallows what a developer needs.
    console.error(`[fylunor] ${where || 'action'} failed`, err);
    toast(this.wordFor(err));
  }
};

/* =========================================================
   Ambient background — faint document shapes
   ========================================================= */
function seedAmbient() {
  const host = $('#ambient');
  const spec = [
    { w: 120, h: 158, top: '12%', left: '8%',  rot: -14 },
    { w: 92,  h: 120, top: '62%', left: '76%', rot: 11 },
    { w: 150, h: 196, top: '74%', left: '10%', rot: 8 },
    { w: 78,  h: 102, top: '24%', left: '82%', rot: -8 }
  ];
  host.innerHTML = spec.map(s =>
    `<div class="sheet-ghost" style="width:${s.w}px;height:${s.h}px;top:${s.top};left:${s.left};transform:rotate(${s.rot}deg)"></div>`
  ).join('');
}
