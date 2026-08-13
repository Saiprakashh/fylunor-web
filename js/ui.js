/* Fylunor — DOM helpers, greeting engine, overlays */

const $  = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const icon = (id, cls = '') => `<svg class="${cls}" aria-hidden="true"><use href="#${id}"/></svg>`;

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
  synced:   { tone: 'ok',     label: 'Backed up' },
  syncing:  { tone: 'info',   label: 'Syncing…', pulse: true },
  waiting:  { tone: 'warn',   label: 'Waiting for Wi-Fi' },
  failed:   { tone: 'danger', label: 'Backup failed' },
  disabled: { tone: '',       label: 'Backup off' }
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
  open(html) {
    $('#sheet-content').innerHTML = html;
    $('#sheet').classList.add('on');
    $('#scrim').classList.add('on');
    document.body.style.overflow = 'hidden';
    // A native banner floats above the page, so it would sit on top of a sheet.
    Ads.sync();
  },
  close() {
    $('#sheet').classList.remove('on');
    $('#scrim').classList.remove('on');
    document.body.style.overflow = '';
    Ads.sync();
    // Drop the content once it's off screen: a closed sheet's markup would
    // otherwise keep live nodes (and their ids) in the document.
    setTimeout(() => {
      if (!this.isOpen) $('#sheet-content').innerHTML = '';
    }, 400);
  },
  get isOpen() { return $('#sheet').classList.contains('on'); }
};

/* Native prompt()/confirm() are unavailable in embedded WebViews and blocked in
   some browser contexts, so Fylunor asks with its own sheet instead. */
const Dialog = {
  ask({ title, message = '', value = '', placeholder = '', ok = 'Save', cancel = 'Cancel', type = 'text' }) {
    return new Promise(resolve => {
      Sheet.open(`
        <h2 id="sheet-title">${esc(title)}</h2>
        ${message ? `<p class="sheet-sub">${esc(message)}</p>` : ''}
        <div class="search" style="margin-top:var(--s5)">
          <input id="dlg-input" type="${type === 'password' ? 'password' : 'text'}"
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
      input.select();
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
              <span class="glyph">${icon(o.icon || glyph)}</span>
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
        </div>`);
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
  toastTimer = setTimeout(() => t.classList.remove('on'), 2400);
}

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
