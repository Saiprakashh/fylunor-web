/* Fylunor — screen renderers */

/* =========================================================
   ONBOARDING
   ========================================================= */
const Onboarding = {
  index: 0,

  render() {
    const n = ONBOARDING.length;
    const gold = s => esc(s).replace('{', '<b>').replace('}', '</b>');
    $('#ob-scenes').innerHTML = ONBOARDING.map((s, i) => `
      <div class="ob-scene" style="--i:${i}"><div class="ob-art">
        <img src="assets/intro/${s.art}.webp" alt="" width="880" height="880" draggable="false">
        ${s.tags.map(([ic, words, at]) => `<span class="ob-tag" style="${at}">${icon(ic)}${esc(words)}</span>`).join('')}
      </div></div>`).join('');
    // The full list is there for a screen reader, which cannot see the picture.
    $('#ob-words').innerHTML = ONBOARDING.map((s, i) => `
      <article class="ob-slide" style="--i:${i}">
        <h1>${gold(s.title)}</h1><p>${esc(s.body)}</p>
        <ul class="sr-only">${s.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>
      </article>`).join('');
    $('#ob-stops').innerHTML = ONBOARDING.map((s, i) => `<button type="button" class="ob-stop" style="--n:${i}" data-ob="${i}" aria-label="${i + 1} of ${n}: ${esc(s.title.replace(/[{}]/g, ''))}"></button>`).join('');
    this.go(0);
  },

  go(i) {
    const last = ONBOARDING.length - 1;
    this.index = Math.max(0, Math.min(last, i));
    this.at(this.index);
    // Only the screen in view can be read or reached.
    $$('#ob-words .ob-slide').forEach((s, n) => { s.inert = n !== this.index; });
    $$('#ob-scenes .ob-scene').forEach((s, n) => s.classList.toggle('on', n === this.index));
    $$('#ob-stops button').forEach((d, n) => d.setAttribute('aria-current', n === this.index));
    $('#ob-back').hidden = this.index === 0;
    $('#ob-next').innerHTML = this.index === last ? 'Continue to Fylunor' : `Next ${icon('i-chev')}`;
    $('#ob-skip').style.visibility = this.index === last ? 'hidden' : 'visible';
  },

  at(x) { $('#screen-onboarding').style.setProperty('--at', x); },

  next() {
    if (this.index === ONBOARDING.length - 1) return App.finishOnboarding();
    this.go(this.index + 1);
  },

  back() { this.go(this.index - 1); },

  /* The screen stays under the finger. Letting go past a fifth of the way, or
     with a flick, moves on; anything less goes back to where it was. A swipe
     never leaves the last screen: only the button does that. */
  listen() {
    const track = $('#screen-onboarding'), last = ONBOARDING.length - 1;
    let from = null, held = false;
    track.addEventListener('touchstart', e => { from = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: e.timeStamp } : null; held = false; }, { passive: true });
    track.addEventListener('touchmove', e => {
      if (!from) return;
      const dx = e.touches[0].clientX - from.x, dy = e.touches[0].clientY - from.y;
      if (!held) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
        if (Math.abs(dy) > Math.abs(dx)) { from = null; return; }
        held = true; track.classList.add('is-held');
      }
      let x = this.index - dx / track.clientWidth;
      if (x < 0) x *= .3; else if (x > last) x = last + (x - last) * .3;      // it gives a little, then stops
      this.at(x);
    }, { passive: true });
    const end = e => {
      track.classList.remove('is-held');
      if (!from || !held) { from = null; return; }
      const dx = e.type === 'touchcancel' ? 0 : e.changedTouches[0].clientX - from.x, quick = e.timeStamp - from.t < 260 && Math.abs(dx) > 30;
      from = null; held = false;
      this.go(this.index + (quick || Math.abs(dx) > track.clientWidth / 5 ? -Math.sign(dx) : 0));
    };
    track.addEventListener('touchend', end); track.addEventListener('touchcancel', end);
    $('#ob-stops').addEventListener('click', e => { const b = e.target.closest('[data-ob]'); if (b) this.go(+b.dataset.ob); });
    document.addEventListener('keydown', e => {
      if (App.screen !== 'onboarding' || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === 'ArrowRight' && this.index < last) this.next(); else if (e.key === 'ArrowLeft') this.back();
    });
  }
};

/* =========================================================
   DASHBOARD
   ========================================================= */
const Dashboard = {
  filesFilter: 'all',
  toolCategory: 'documents',

  renderAll() {
    this.renderGreeting();
    this.renderStatus();
    this.renderRecents();
    this.renderPrimaryActions();
    this.renderHomeBody();
    this.renderFilesTab();
    this.renderToolsTab();
    this.renderProfileTab();
    this.renderAvatar();
  },

  /* ---- header ---- */
  renderGreeting() {
    const g = greetingFor(State.firstName);
    $('#greet-line').textContent = g.text;
    $('#greet-date').textContent = formatDate();
    $('#greet-sub').textContent = g.sub;
    document.documentElement.dataset.period = g.period;
  },

  renderAvatar() {
    const initial = (State.firstName || 'G').charAt(0).toUpperCase();
    $('#head-avatar').textContent = initial;
  },

  renderStatus() {
    /* No backup chip: the backup card on this same screen says it in full. */
    const bits = [];
    if (State.isPro) bits.push(`<span class="chip" data-tone="pro">${icon('i-sparkle')} Pro</span>`);
    if (State.isGuest) bits.push(`<span class="chip">Guest mode</span>`);
    if (State.user?.mode === 'demo') bits.push(`<button class="chip" data-tone="warn" data-act="setup-google"><span class="dot"></span>Demo sign-in</button>`);
    $('#status-row').innerHTML = bits.join('');
  },

  renderRecents() {
    const r = State.data.recentSearches;
    $('#recent-searches').innerHTML = r.length
      ? r.map(q => `<button data-act="search" data-q="${esc(q)}">${icon('i-clock')} ${esc(q)}</button>`).join('')
      : '';
  },

  fileMatchNote(f) { return f.where ? `Matched ${/^page /.test(f.where) ? 'on' : 'in'} ${f.where}` : ''; },

  /* §9. Four actions, each a picture with a line of supporting text — a bare
     icon and a one-word label do not tell a new user what "Convert" will do to
     their file. Drawn once: nothing here depends on state, and rebuilding it on
     every refresh replayed the entrance and reloaded the pictures. */
  renderPrimaryActions() {
    const host = $('#primary-actions');
    if (host.childElementCount) return;
    const blurb = {
      create: 'Start a new document',
      scan: 'Paper to PDF',
      import: 'Bring files in',
      convert: 'Change format'
    };
    host.innerHTML = PRIMARY_ACTIONS.map(a => {
      const words = `
          <span class="qa-title">${esc(a.label)}</span>
          <span class="qa-sub">${esc(blurb[a.id] || '')}</span>`;
      return a.id === 'create' ? `
        <button class="qa qa-hero" data-act="primary" data-id="create">
          <span class="qa-words">${words}
            <span class="qa-go">New file ${icon('i-chev')}</span>
          </span>
          ${this.art('create')}
        </button>` : `
        <button class="qa" data-act="primary" data-id="${a.id}">
          ${this.art(a.id)}${words}
        </button>`;
    }).join('');
  },

  /* Decorative: the words beside it always say the same thing. */
  art(name) {
    return `<span class="qa-art"><img src="assets/home/${name}.webp" alt="" width="360" height="360" draggable="false"></span>`;
  },

  renderHomeBody() {
    const host = $('#home-body');
    /* §39. Skeletons shaped like the real cards, not a spinner — and crucially
       NOT the empty state, which would be a false statement about someone's
       files rather than merely an ugly one. */
    if (State.loading) { host.innerHTML = this.skeletonBento(); return; }

    /* Rendered ABOVE the empty-state return, not below it. A sweep that erased
       the last files leaves a workspace with nothing in it, and that is exactly
       the case where someone most needs telling what went — but the empty state
       returns early and would have skipped every section under it. */
    const purged = this.purgedNotice();
    if (!State.files.length) {
      host.innerHTML = `${purged}<div class="bento home-bento">${this.emptyState()}${this.backupCard()}</div>`;
      return;
    }

    /* Recent work first, then anything that needs attention, then the state of
       the workspace. There used to be a "Recent files" card as well, listing the
       same files a second time. */
    host.innerHTML = `
      ${purged}
      ${this.continueShelf()}
      <div class="bento home-bento">
        ${this.expiryCard()}
        ${this.backupCard()}
        ${this.storageCard()}
        ${this.projectCard()}
        ${this.toolsCard()}
      </div>
      ${this.recommendationsSection()}
      ${this.planSection()}`;
  },

  /* Matches the real bento's shapes so nothing jumps when content arrives. */
  skeletonBento() {
    return `
      <div class="skeleton-bento" aria-busy="true" aria-label="Loading your files">
        <div class="skeleton skeleton-card wide"></div>
        <div class="skeleton skeleton-card"></div>
        <div class="skeleton skeleton-card"></div>
        <div class="skeleton skeleton-card wide"></div>
      </div>`;
  },

  emptyState() {
    return `
      <section class="pic-card">
        <div class="pic-words">
          <h2 class="pic-title">No files yet</h2>
          <p class="pic-sub">Whatever you create, scan or import will show up here.</p>
          <button class="btn btn-ghost btn-sm" data-act="tour" style="margin-top:var(--s2)">Take a quick tour</button>
        </div>
        ${this.art('import')}
      </section>`;
  },

  fileCard(f) {
    // While selecting, the whole row toggles instead of opening, and the star
    // steps aside: two different meanings for one tap would be a trap.
    const sel = this.selecting;
    const picked = sel && this.selection.has(f.id);
    const tags = f.tags || [];
    const folder = !this.openFolder && f.folderId ? State.folderById(f.folderId) : null;

    /* Backup is said only when it adds something. With backup switched off every
       single row used to carry "Not backed up"; Home already says so once. */
    const bk = f.backup === 'failed' ? '<span class="bad">Backup failed</span>'
      : f.backup === 'synced' ? `${icon('i-cloud')}<span class="sr-only">Backed up</span>`
      : State.data.backup !== 'disabled' ? '<span>Not backed up</span>' : '';

    const card = `
      <article class="file-card${picked ? ' is-picked' : ''}"
               data-act="${sel ? 'sel-toggle' : 'file'}" data-id="${f.id}"
               ${sel ? `role="checkbox" aria-checked="${picked}"` : 'draggable="true"'}>
        ${fileThumb(f, sel ? `<span class="tick${picked ? ' on' : ''}" aria-hidden="true">${picked ? icon('i-check') : ''}</span>` : '')}
        <div class="file-meta">
          <div class="name">${esc(f.name)}</div>
          <div class="sub"><span>${f.type ? `${esc(f.type)} · ` : ''}<span data-ago="${+f.updatedAt || 0}">${esc(f.edited)}</span>${f.size ? ` · ${humanSize(f.size)}` : ''}</span>${bk}${
            folder ? `<span class="in">${icon('i-files')}${esc(folder.name)}</span>` : ''}</div>
          ${tags.length ? `<div class="card-tags">${tags.map(t => `<span class="tag is-static">${esc(t)}</span>`).join('')}</div>` : ''}
          ${f.where ? `<div class="sub" style="color:var(--accent)">${esc(this.fileMatchNote(f))}</div>` : ''}
        </div>
        ${sel ? '' : `
        <div class="file-end">
          <button class="star${f.favourite ? ' on' : ''}" data-act="favourite" data-id="${f.id}"
              aria-pressed="${f.favourite ? 'true' : 'false'}"
              aria-label="${f.favourite ? 'Remove' : 'Add'} ${esc(f.name)} ${f.favourite ? 'from' : 'to'} favourites">
            ${icon(f.favourite ? 'i-star-on' : 'i-star')}
          </button>
          <button class="icon-btn" data-act="file-menu" data-id="${f.id}" aria-label="Actions for ${esc(f.name)}">${icon('i-more')}</button>
        </div>`}
      </article>`;

    /* In selection mode the whole row is a checkbox, so it does not swipe.
       Two actions, not three: favourite and trash are the two worth a shortcut;
       everything else stays one tap away in the file menu. Both are on the card
       as well, so a screen reader and the Tab key are not sent under it. */
    if (sel) return card;
    return `
      <div class="swipe-row" data-swipe-id="${f.id}">
        <div class="swipe-acts" aria-hidden="true">
          <button class="swipe-act" tabindex="-1" data-act="file-do" data-do="favourite" data-id="${f.id}"
                  aria-label="${f.favourite ? 'Remove' : 'Add'} ${esc(f.name)} ${f.favourite ? 'from' : 'to'} favourites">${icon('i-star')}</button>
          <button class="swipe-act" tabindex="-1" data-act="file-do" data-do="delete" data-id="${f.id}"
                  aria-label="Move ${esc(f.name)} to the trash">${icon('i-erase')}</button>
        </div>
        ${card}
      </div>`;
  },

  /* Nothing puts a project on the home screen except the user making one. An
     empty card inviting people to try a feature is an advertisement, and the
     dashboard is not the place for one. */
  projectsSection() {
    const cards = (State.projectCards || []).slice(0, 3);
    if (!cards.length) return '';
    return `
      <section class="section" style="margin-top:var(--s7)">
        <div class="section-head">
          <h2>Projects</h2>
          <button class="link" data-act="projects">See all</button>
        </div>
        ${cards.map(s => {
          const st = PROJECT_STATUSES[s.status];
          const bits = [`${s.files.length} file${s.files.length === 1 ? '' : 's'}`];
          if (s.percent !== null) bits.push(`${s.percent}% ready`);
          if (s.openTasks.length) bits.push(`${s.openTasks.length} open`);
          if (s.nextDue) bits.push(`due ${new Date(s.nextDue).toLocaleDateString()}`);
          return `
            <button class="rec" data-act="pj-open" data-id="${esc(s.project.id)}">
              <span class="glyph" style="color:${Projects.colour(s.project.colour).hex}">${icon('i-board')}</span>
              <span class="rec-body"><span class="t">${esc(s.project.name)}</span>
                <span class="d">${esc(bits.join(' · '))}</span></span>
              <span class="chip" data-tone="${st.tone}">${st.label}</span>
              <span class="go">${icon('i-chev')}</span>
            </button>`;
        }).join('')}
      </section>`;
  },

  /* §10. The 2×2 hero: what you were last doing, with enough per-file detail to
     decide without opening anything. Per-file controls stay in the file's own
     menu rather than crowding the card. */
  /* The file itself is what people recognise, so the preview is most of the card. */
  continueShelf() {
    const files = State.files.slice(0, 8);
    if (!files.length) return '';
    return `
      <section aria-labelledby="bc-continue">
        <div class="home-head">
          <h2 id="bc-continue">Continue working</h2>
          <button class="link" data-act="tab" data-tab="files">See all</button>
        </div>
        <div class="shelf">
          ${files.map(f => `
            <button class="shelf-card" data-act="file" data-id="${f.id}">
              ${fileThumb(f, f.thumb ? `<span class="type">${esc(f.type)}</span>` : '')}
              <span class="shelf-name">${esc(f.name)}</span>
              <span class="shelf-meta"><span data-ago="${+f.updatedAt || 0}">${esc(f.edited)}</span>${f.backup === 'synced'
                ? `${icon('i-cloud')}<span class="sr-only">Backed up</span>` : ''}</span>
            </button>`).join('')}
        </div>
      </section>`;
  },

  /* §11. The status line is this card's whole job, so it is the first thing
     read and the only thing coloured. */
  /* §47. Present only when there is something to say. A card reading "nothing
     expires soon" every day for a year teaches people to stop reading the card,
     which is the one thing it cannot afford — the day it does matter it needs to
     be the first thing noticed, not familiar furniture. */
  expiryCard() {
    const x = State.expiry;
    if (!x || (!x.expired && !x.soon)) return '';

    const tone = x.expired ? 'danger' : 'warn';
    const label = x.expired
      ? `${x.expired} expired`
      : `${x.soon} expiring`;

    const n = x.next;
    const name = n?.file?.name || (n?.gone ? 'A document that is no longer here' : '');
    const line = n
      ? `${esc(name)} — ${n.state === 'expired' ? 'expired' : 'expires'} ${esc(Expiry.phrase(n.days))}`
      : '';

    return `
      <button class="glass bento-card b-2x1" data-act="expiry-open">
        <span class="bento-head">
          <span class="b-icon">${icon('i-clock')}</span>
          <span class="chip-status" data-state="${tone}"><span class="dot"></span>${label}</span>
        </span>
        <span class="b-title">Expiry dates</span>
        <span class="b-sub">${line}</span>
        <span class="b-foot">${x.expired && x.soon
          ? `${x.soon} more coming up`
          : `${x.total} document${x.total === 1 ? '' : 's'} tracked`}</span>
      </button>`;
  },

  backupCard() {
    const st = State.data.backup || 'disabled';
    const off = st === 'disabled';
    const label = { synced: 'Backed up', syncing: 'Syncing', waiting: 'Waiting for Wi-Fi',
                    failed: 'Backup failed', disabled: 'Backup off' }[st] || 'Backup off';
    const tone = { synced: 'ok', syncing: '', waiting: 'warn', failed: 'danger', disabled: '' }[st] || '';
    const pending = State.files.filter(f => f.backup !== 'synced').length;

    /* The one place Home talks about backup. It used to be said by a chip, a
       storage warning, this card, a suggestion and a nudge at the foot.

       🔴 The storage line must stay on the EMPTY screen too: a workspace the
       device has wiped and a brand-new one look identical, and the person who
       most needs this sentence is the one staring at "No files yet" where their
       documents used to be. No countdown, no scare — the device has made no
       promise, and that is exactly what it says. */
    const sub = off
      ? (State.data.storagePersist === 'refused' && !Keeper.on
        ? 'Your files are only on this device, and it may clear them to free up space.'
        : 'Your files are only on this device.')
      : pending ? `${pending} file${pending === 1 ? '' : 's'} waiting`
        : st === 'synced' ? 'Everything is on Drive' : 'Your files stay on this device';

    return `
      <button class="pic-card" data-act="${off ? 'bk-settings' : 'backup-info'}">
        <span class="pic-words">
          <span class="chip-status" data-state="${tone}"><span class="dot"></span>${label}</span>
          <span class="pic-title">Google Drive backup</span>
          <span class="pic-sub">${sub}</span>
          ${off ? `<span class="pic-go">Turn on backup ${icon('i-chev')}</span>`
            : `<span class="pic-foot">${State.data.lastBackupAt
              ? `Last backup ${esc(relativeTime(State.data.lastBackupAt))}` : 'No backup yet'}</span>`}
        </span>
        ${this.art('backup')}
      </button>`;
  },

  /* §12. Storage from what is actually stored, rather than a device quota the
     app cannot honestly attribute to itself. */
  storageCard() {
    const bytes = State.files.reduce((n, f) => n + (f.size || 0), 0);
    const kinds = {};
    for (const f of State.files) kinds[f.kind] = (kinds[f.kind] || 0) + (f.size || 0);
    const all = Object.entries(kinds).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
    const mix = all.slice(0, 3).map(([k, n]) => [KIND_LABEL[k] || k, n]);
    const rest = all.slice(3).reduce((n, [, b]) => n + b, 0);
    if (rest) mix.push(['Other', rest]);
    return `
      <!-- Opens the same Storage sheet as Profile's Details button rather than
           going straight to the deep clean: the clean is Pro, and a card
           showing a free figure should not answer a tap with a price. The
           sheet is free to read, and offers Deep clean from inside it. -->
      <button class="pic-card" data-act="storage-info">
        <span class="pic-words">
          <span class="pic-title">Storage</span>
          <span class="pic-value">${bytes ? esc(humanSize(bytes)) : '0 B'}
            <small>in ${State.files.length} file${State.files.length === 1 ? '' : 's'}</small></span>
          ${mix.length ? `
          <span class="mix" aria-hidden="true">${mix.map(([, n], i) => `<i class="k${i}" style="flex-grow:${n}"></i>`).join('')}</span>
          <span class="mix-key">${mix.map(([l], i) => `<span class="k${i}">${esc(l)}</span>`).join('')}</span>` : ''}
        </span>
        ${this.art('storage')}
      </button>`;
  },

  /* §14. Present only once a project exists — the dashboard earns its content
     rather than advertising a feature with an empty card. */
  projectCard() {
    const p = (State.projectCards || [])[0];
    if (!p) return '';
    return `
      <button class="glass bento-card b-2x1" data-act="pj-open" data-id="${esc(p.project.id)}">
        <span class="bento-head">
          <span class="b-icon">${icon('i-board')}</span>
          ${p.percent !== null ? `<span class="b-value">${p.percent}%</span>` : ''}
        </span>
        <span class="b-title">${esc(p.project.name)}</span>
        <span class="b-sub">${p.percent !== null
          ? `${p.ready} of ${p.required} documents ready` : `${p.files.length} files`}</span>
        ${p.percent !== null
          ? `<span class="progress-rail"><span style="width:${p.percent}%"></span></span>` : ''}
      </button>`;
  },

  /* §19. Favourites and the popular few — not every tool in the app. */
  toolsCard() {
    const pinned = State.data.pinnedTools.map(id => State.toolById(id)).filter(Boolean).slice(0, 6);
    const list = pinned.length ? pinned
      : POPULAR_TOOL_IDS.map(id => State.toolById(id)).filter(Boolean).slice(0, 6);
    if (!list.length) return '';
    return `
      <section class="glass bento-card b-2x1" aria-labelledby="bc-tools">
        <div class="bento-head">
          <h2 class="b-title" id="bc-tools">Quick tools</h2>
          <button class="link" data-act="tab" data-tab="tools">View all</button>
        </div>
        <div class="tool-mini-grid">
          ${list.map(t => `
            <button class="tool-mini" data-act="tool" data-id="${t.id}">
              <span class="b-icon">${icon(t.icon)}</span>
              <span>${esc(t.label)}</span>
            </button>`).join('')}
        </div>
      </section>`;
  },

  /**
   * What the trash retention sweep erased, if anything, and not yet read.
   *
   * Its own section rather than a suggestion: the rest of that list is things
   * someone might choose to do, and this is a report of something already done
   * to their files without being asked. It stays until they open it and say
   * they have read it.
   */
  purgedNotice() {
    const p = State.data.lastPurge;
    if (!p?.count) return '';
    return `
      <section class="section">
        <button class="rec" data-tone="warn" data-act="purged-open">
          <span class="glyph">${icon('i-erase')}</span>
          <span class="rec-body">
            <span class="t">${p.count} file${p.count === 1 ? '' : 's'} erased from the trash</span>
            <span class="d">Past ${TRASH_DAYS} days in the trash · tap to see which</span>
          </span>
          <span class="go">${icon('i-chev')}</span>
        </button>
      </section>`;
  },

  recommendationsSection() {
    /* The backup card above already says how many files are waiting. */
    const recs = State.recommendations().filter(r => r.id !== 'r-backup');
    if (!recs.length) return '';
    return `
      <section class="section">
        <div class="section-head"><h2>Suggested for you</h2></div>
        ${recs.map(r => `
          <button class="rec" data-tone="${r.tone}" data-act="rec" data-id="${r.id}">
            <span class="glyph">${icon(r.icon)}</span>
            <span class="rec-body"><span class="t">${esc(r.title)}</span><span class="d">${esc(r.detail)}</span></span>
            <span class="go">${icon('i-chev')}</span>
          </button>`).join('')}
      </section>`;
  },

  toolsSection() {
    const cats = TOOL_CATEGORIES.filter(c => !State.data.hiddenCategories.includes(c.id));
    const pinned = State.data.pinnedTools.map(id => State.toolById(id)).filter(Boolean);
    const popular = POPULAR_TOOL_IDS.map(id => State.toolById(id)).filter(Boolean);
    const shown = [...pinned, ...popular.filter(t => !State.data.pinnedTools.includes(t.id))]
      .filter(t => cats.some(c => c.id === t.category))
      .slice(0, 8);

    return `
      <section class="section">
        <div class="section-head">
          <h2>Tools</h2>
          <button class="link" data-act="tab" data-tab="tools">All tools</button>
        </div>
        <div class="cat-tabs">
          ${cats.map(c => `<button data-act="cat-jump" data-id="${c.id}">${icon(c.icon)} ${c.label}</button>`).join('')}
        </div>
        <div class="tool-grid">
          ${shown.map(t => `
            <button class="tool${State.data.pinnedTools.includes(t.id) ? ' is-pinned' : ''}" data-act="tool" data-id="${t.id}">
              <span class="glyph">${icon(t.icon)}</span><span>${esc(t.label)}</span>
            </button>`).join('')}
        </div>
      </section>`;
  },

  /* Pro gets no promo block and no ad — there is nothing left to sell them, and
     a "you already have Pro" card would just be clutter. Version history,
     Vault and workflows are not built, so they are not shown: a tile that only
     raises a toast is a fake button. */
  planSection() {
    if (State.isPro) return '';

    return `
      <section class="section">
        <div class="promo">
          <span class="chip" data-tone="pro" style="justify-self:start">${icon('i-sparkle')} Fylunor Pro</span>
          <h3>Do more at once</h3>
          <p>Lift the limits on bulk actions and text extraction, save your own templates, and drop the banner.</p>
          <button class="btn btn-primary btn-sm" data-act="upgrade">See what's included</button>
        </div>
        ${Ads.slot()}
      </section>`;
  },

  /* ---- files tab ---- */
  searchResults: null,
  openFolder: null,        // folder id, or null for the top level
  tagFilter: null,         // tag name, or null for no tag filter
  selection: null,         // Set of file ids while selecting, else null

  get selecting() { return this.selection !== null; },

  /* The list the selection acts on — always exactly what is on screen, so
     "Select all" can never reach a file the user cannot see. */
  visibleFiles() {
    if (this.searchResults) return this.found();
    if (this.filesFilter === 'trash') return [];
    return State.filesFor(this.filesFilter, this.openFolder, this.tagFilter);
  },

  /** What a search found, as those files are now: one renamed or deleted since is shown so. */
  found() { const by = new Map(State.files.map(f => [f.id, f])); return this.searchResults.hits.filter(h => by.has(h.id)).map(h => ({ ...by.get(h.id), where: h.where })); },

  /* Select and Find duplicates act on files, so they are not filters and do not
     sit in the filter row. Hidden while selecting — the selection bar owns the
     screen then — and while the trash is open, where neither applies. */
  filesActions() {
    if (this.selecting || this.filesFilter === 'trash' || !State.files.length) return '';
    return `
      <button class="btn btn-ghost btn-sm" data-act="sel-start">${icon('i-check')} Select</button>
      <button class="btn btn-ghost btn-sm" data-act="find-dupes">${icon('i-compare')} Duplicates</button>`;
  },

  renderFilesTab() {
    const sr = this.searchResults;
    const all = State.files;
    $('#files-actions').innerHTML = this.filesActions();
    $('#files-total').textContent = all.length
      ? `${all.length} file${all.length === 1 ? '' : 's'} · ${humanSize(all.reduce((n, f) => n + (f.size || 0), 0))}` : '';

    /* Search results and the trash are both whole-workspace views, so neither
       shows the kinds, the folder strip or the filters — they would be lying
       about what is being listed. */
    const wide = sr || this.filesFilter === 'trash';
    $('#files-kinds').innerHTML = wide || !all.length ? '' : this.kindTiles();
    if (sr) return this.renderSearchResults(sr);
    if (wide) return this.renderTrash();

    const folder = this.openFolder ? State.folderById(this.openFolder) : null;
    const now = FILE_FILTERS.find(f => f.id === this.filesFilter) || FILE_FILTERS[0];

    $('#files-filters').hidden = !all.length && !State.trash.length;
    $('#files-filters').innerHTML = FILE_FILTERS.filter(f => !f.kind).map(f => {
      const on = f.id === now.id;
      const count = !f.quiet ? null
        : f.id === 'trash' ? State.trash.length : State.filesFor(f.id).length;
      if (f.quiet && !count && !on) return '';
      if (!on && f.id !== 'trash' && !all.length) return '';
      // With backup off this is simply every file.
      if (!on && f.id === 'pending' && State.data.backup === 'disabled') return '';
      /* aria-pressed as well as the class: the mint fill is the only thing that
         said which filter was on, so a screen reader read identical buttons
         with no way to tell which list you were looking at. */
      return `<button class="${on ? 'on' : ''}" data-act="files-filter" data-id="${f.id}" aria-pressed="${on}">
        ${f.id === 'trash' ? icon('i-erase') : ''}${f.label}${count ? ` (${count})` : ''}</button>`;
    }).join('');

    // Folders and tags are navigation. Changing where you are mid-selection
    // would silently change what the actions apply to, so they step aside.
    $('#files-folders').innerHTML = this.selecting
      ? ''
      : (folder ? this.folderHeader(folder) : all.length || State.folders.length ? this.folderStrip() : '') + this.tagStrip();

    const list = State.filesFor(now.id, this.openFolder, this.tagFilter);
    this.filesTitle(all.length || folder ? (folder && now.id === 'all' ? 'In this folder' : now.label) : '', list.length);
    $('#files-grid').innerHTML = list.length
      ? list.map(f => this.fileCard(f)).join('')
      : this.filesNone(folder, now);

    this.renderSelectionBar();
  },

  filesTitle(text, n) {
    $('#files-title').innerHTML = text ? `${esc(text)}${n ? ` <small>${n}</small>` : ''}` : '';
    $('#files-title').parentElement.hidden = !text;
  },

  /* Tapping the chosen kind again goes back to everything. */
  kindTiles() {
    return FILE_FILTERS.filter(f => f.kind).map(f => {
      const on = f.id === this.filesFilter;
      const n = State.filesFor(f.id, this.openFolder, this.tagFilter).length;
      return `
        <button class="kind${on ? ' on' : ''}" data-act="files-filter" data-id="${on ? 'all' : f.id}" aria-pressed="${on}">
          ${kindArt(f.id)}<b>${f.label}</b><small>${n || 'None'}</small>
        </button>`;
    }).join('');
  },

  filesNone(folder, now) {
    const first = !State.files.length && !folder;
    return `
      <div class="files-none">
        ${now.kind ? kindArt(now.id) : '<span class="k-art"><img src="assets/home/import.webp" alt="" width="360" height="360"></span>'}
        <p>${esc(first ? 'No files yet. Whatever you create, scan or import is kept here.' : this.emptyReason(folder, now))}</p>
        ${first ? `<button class="btn btn-primary btn-sm" data-act="primary" data-id="create">${icon('i-plus')} Create a file</button>` : ''}
      </div>`;
  },

  /* ---- batch selection ---- */

  /** Repaint one card's picked state in place, so toggling never rebuilds the
      grid or discards the element under the user's finger. */
  paintCard(card, picked) {
    card.classList.toggle('is-picked', picked);
    card.setAttribute('aria-checked', String(picked));
    const tick = card.querySelector('.tick');
    if (!tick) return;
    tick.classList.toggle('on', picked);
    tick.innerHTML = picked ? icon('i-check') : '';
  },

  renderSelectionBar() {
    const bar = $('#selbar');
    document.documentElement.classList.toggle('sel-mode', this.selecting);
    Ads.sync();
    if (!this.selecting) { bar.hidden = true; bar.innerHTML = ''; return; }

    const n = this.selection.size;
    const visible = this.visibleFiles();
    const allSelected = visible.length > 0 && visible.every(f => this.selection.has(f.id));
    const chosen = visible.filter(f => this.selection.has(f.id));
    // A mixed selection turns all-on rather than inverting file by file.
    const makeFavourite = !chosen.length || chosen.some(f => !f.favourite);

    /* The limit is shown while selecting, not sprung at the moment of action —
       finding out you have over-selected only after tapping Delete would be a
       nasty way to learn about it. */
    const cap = State.limit('batchFiles');
    const over = n > cap;

    const along = $('.selbar-acts', bar)?.scrollLeft || 0;      // Delete is the last one: the row stays where it was pushed to
    bar.hidden = false;
    bar.innerHTML = `
      <div class="selbar-head">
        <button class="btn btn-quiet btn-sm" data-act="sel-cancel">Cancel</button>
        <span class="selbar-count">${n} selected</span>
        <button class="btn btn-quiet btn-sm" data-act="sel-all">${allSelected ? 'Select none' : 'Select all'}</button>
      </div>
      ${over ? `<button class="selbar-note" data-act="upgrade" data-id="batch">
          ${icon('i-sparkle')} <span>Delete works on all ${n}. The rest do ${cap} at a time without Pro.</span></button>` : ''}
      <div class="selbar-acts">
        ${[
          ['sel-favourite', makeFavourite ? 'i-star-on' : 'i-star', makeFavourite ? 'Favourite' : 'Unfavourite'],
          ['sel-batch', 'i-tools', 'Process'],
          ['sel-bundle', 'i-merge', 'Bundle'],
          ['sel-archive', 'i-files', 'Archive'],
          ['sel-project', 'i-board', 'Project'],
          ['sel-tag', 'i-tag', 'Tag'],
          ['sel-move', 'i-files', 'Move'],
          ['sel-backup', 'i-cloud', 'Back up'],
          ['sel-delete', 'i-erase', 'Delete']
        ].map(([act, ic, label]) => `
          <button class="selact${act === 'sel-delete' ? ' is-danger' : ''}" data-act="${act}" ${n ? '' : 'disabled'}>
            <span class="glyph">${icon(ic)}</span><span>${label}</span>
          </button>`).join('')}
      </div>`;
    if (along) $('.selbar-acts', bar).scrollLeft = along;
  },

  /* Say which of the active constraints emptied the list, rather than one
     "nothing here" for every cause. */
  emptyReason(folder, now) {
    if (this.tagFilter) return `No ${this.filesFilter === 'all' ? '' : 'matching '}files tagged “${this.tagFilter}”${folder ? ' in this folder' : ''}.`;
    if (this.filesFilter === 'favourite') return 'No favourites yet. Tap the star on a file to add one.';
    if (now.kind) return folder ? `${now.none.replace(' yet.', '')} in this folder.` : now.none;
    if (folder && now.id === 'all') return 'This folder is empty. Use a file’s menu to move it here.';
    if (now.id !== 'all') return 'Nothing matches this filter.';
    return 'Nothing here yet.';
  },

  /* Tags come from the files that carry them, so this strip is empty until
     something is actually tagged. */
  tagStrip() {
    const tags = State.tags;
    if (!tags.length) return '';
    return `
      <div class="tag-strip">
        <span class="tag-lead">Tags</span>
        ${tags.map(t => `
          <button class="tag${t.name === this.tagFilter ? ' on' : ''}" data-act="tag-filter" data-id="${esc(t.name)}">
            ${esc(t.name)} <span class="n">${t.count}</span>
          </button>`).join('')}
        ${this.tagFilter ? `
          <button class="tag is-clear" data-act="tag-filter" data-id="">Clear ✕</button>
          <button class="tag is-clear" data-act="tag-manage" data-id="${esc(this.tagFilter)}">Edit tag</button>` : ''}
      </div>`;
  },

  renderSearchResults(sr) {
    $('#files-filters').hidden = true;                    // the box above says what was looked for, and clears it
    $('#files-folders').innerHTML = '';
    const hits = this.found();
    $('#files-grid').innerHTML = hits.length
      ? hits.map(f => this.fileCard(f)).join('')
      : `<div class="files-none"><p>${sr.busy ? 'Looking inside your files…' : 'Nothing matched. Try fewer letters, or another word from the file.'}</p></div>`;
    this.filesTitle(sr.busy && hits.length ? 'Results so far' : 'Search results', hits.length);
    this.renderSelectionBar();
  },

  /* Folders are flat: a file is in one folder or in none. */
  /* With no folders yet this is one line, not a dashed box of its own. */
  folderStrip() {
    const folders = State.folders;
    return `
      <div class="files-head">
        <h2>Folders</h2>
        <button class="btn btn-ghost btn-sm" data-act="folder-new">${icon('i-plus')} New folder</button>
      </div>
      ${folders.length ? `<div class="folder-strip">
        ${folders.map(d => `
          <button class="folder-card" data-act="folder-open" data-id="${d.id}">
            ${kindArt('folder')}
            <span class="folder-body">
              <span class="t">${esc(d.name)}</span>
              <span class="d">${d.count} file${d.count === 1 ? '' : 's'}</span>
            </span>
          </button>`).join('')}
      </div>` : ''}`;
  },

  folderHeader(folder) {
    return `
      <div class="folder-head">
        <button class="icon-btn" data-act="folder-close" aria-label="Back to all files">${icon('i-chev')}</button>
        <div style="flex:1;min-width:0">
          <div class="t">${esc(folder.name)}</div>
          <div class="d">${folder.count} file${folder.count === 1 ? '' : 's'} in this folder</div>
        </div>
        <button class="btn btn-ghost btn-sm" data-act="folder-menu" data-id="${folder.id}">Edit</button>
      </div>`;
  },

  /* ---- trash ---- */
  renderTrash() {
    const list = State.trash;
    $('#files-filters').hidden = false;
    $('#files-filters').innerHTML = `
      <button data-act="files-filter" data-id="all" aria-pressed="false">${icon('i-chev')}Back to files</button>
      <button class="on" data-act="files-filter" data-id="trash" aria-pressed="true">${icon('i-erase')}Trash (${list.length})</button>`;

    $('#files-folders').innerHTML = list.length ? `
      <div class="folder-head">
        <div style="flex:1;min-width:0">
          <div class="t">Trash</div>
          <div class="d">Files are erased ${TRASH_DAYS} days after you delete them.</div>
        </div>
        <button class="btn btn-ghost btn-sm" data-act="trash-empty">Empty</button>
      </div>` : '';

    $('#files-grid').innerHTML = list.length
      ? list.map(f => this.trashCard(f)).join('')
      : `<p class="tiny" style="padding:var(--s6) 0">The trash is empty.</p>`;
    this.filesTitle('', 0);
    this.renderSelectionBar();
  },

  trashCard(f) {
    return `
      <article class="file-card is-trashed">
        ${fileThumb(f)}
        <div class="file-meta">
          <div class="name">${esc(f.name)}</div>
          <div class="sub">${esc(f.type)} · Deleted ${esc(f.deleted)}</div>
        </div>
        <div class="file-foot" style="gap:var(--s2)">
          <button class="btn btn-ghost btn-sm" data-act="trash-restore" data-id="${f.id}">Restore</button>
          <button class="btn btn-quiet btn-sm" data-act="trash-purge" data-id="${f.id}">Delete forever</button>
        </div>
      </article>`;
  },

  /* ---- tools tab ---- */
  /* Ninety tools in one grid of equal squares are all equally hard to find. So each
     group opens with pictures of what people come for, and the smaller jobs are
     rows under them. The strip on top goes straight to a group. */
  renderToolsTab() {
    const cats = TOOL_CATEGORIES.filter(c => !State.data.hiddenCategories.includes(c.id));
    $('#tools-total').textContent = `${cats.reduce((n, c) => n + c.tools.length, 0)} tools. Everything runs on this device.`;
    const attrs = (t, c) => `data-act="tool" data-id="${t.id}" data-find="${esc(` ${t.label} ${c.label} ${t.find || ''}`.toLowerCase())}"`;
    const pin = t => State.data.pinnedTools.includes(t.id) ? ' is-pinned' : '';
    const img = (src, cls = '') => `<img${cls} src="assets/${src}.webp" alt="" width="320" height="320" loading="lazy" decoding="async" draggable="false">`;
    const art = ([a, b]) => b ? img(a, ' class="from"') + img(b, ' class="to"') : img(a);
    const lead = t => ROW_ART[t.id] ? `<span class="tl-art">${img(ROW_ART[t.id])}</span>` : `<span class="b-icon">${icon(t.icon)}</span>`;
    const tile = (t, c, size) => {
      const [, b] = TOOL_ART[t.id], say = size === 'wide' && TOOL_SAY[t.id];
      return `<button class="tl-pic is-${size}${b ? ' is-pair' : ''}${pin(t)}" ${attrs(t, c)}>
        <span class="tl-art${t.id === 'scan-table' ? ' is-long' : ''}">${art(TOOL_ART[t.id])}</span>
        <span class="tl-words"><span class="tl-name">${esc(t.label)}</span>${say ? `<span class="tl-say">${esc(say)}</span>` : ''}</span></button>`;
    };
    const late = (State.data.lateTools || []).map(id => State.toolById(id)).filter(t => t && cats.some(c => c.id === t.category)).slice(0, 6);
    $('#tools-full').innerHTML = `
      ${late.length > 1 ? `<section class="tl-late" aria-labelledby="tl-late-h"><h2 id="tl-late-h">Used lately</h2><div class="tl-late-row no-swipe">${late.map(t => { const is = TOOL_ART[t.id]?.at(-1) || ROW_ART[t.id]; return `<button type="button" class="tl-mini" data-act="tool" data-id="${t.id}">${is ? `<span class="tl-art">${img(is)}</span>` : `<span class="b-icon">${icon(t.icon)}</span>`}<span class="tl-name">${esc(t.label)}</span></button>`; }).join('')}</div></section>` : ''}
      <p class="tools-near" id="tools-near" role="status" hidden></p>
      <i id="tl-top"></i><div class="tl-under"></div>
      <div class="tl-jump no-swipe" id="tl-jump" role="navigation" aria-label="Groups of tools">
        ${cats.map((c, i) => `<button type="button" class="tl-chip${i ? '' : ' on'}" data-act="tools-jump" data-id="${c.id}">${esc(c.short)}</button>`).join('')}
      </div>
      <div class="tl-groups">
        ${cats.map(c => {
          const pics = c.tools.filter(t => TOOL_ART[t.id]), rows = c.tools.filter(t => !TOOL_ART[t.id]);
          // Three to a line. What is left over goes first and is larger, so no line has a hole in it.
          const last = pics.find(t => t.id === 'scan-table'), main = pics.filter(t => t !== last), over = main.length % 3;
          return `
          <section class="tl-group" id="cat-${c.id}" aria-labelledby="cat-h-${c.id}">
            <div class="tl-head"><h2 id="cat-h-${c.id}">${esc(c.label)}</h2><span class="cat-count">${c.tools.length}</span></div>
            <p class="tl-sub">${esc(c.say)}</p>
            ${pics.length ? `<div class="tl-pics">${main.map((t, i) => tile(t, c, i >= over ? 'third' : over === 1 ? 'wide' : 'half')).join('')}${last ? tile(last, c, 'wide') : ''}</div>` : ''}
            ${rows.length ? `<div class="tl-rows">${rows.map(t => `<button class="tl-row${pin(t)}" ${attrs(t, c)}>${lead(t)}<span class="tl-name">${esc(t.label)}</span></button>`).join('')}</div>` : ''}
          </section>`; }).join('')}
      </div>
      <i id="tl-end"></i>
      <p class="tools-none" id="tools-none" hidden>No tool has that name. Try another word, like “join”, “sign” or “Excel”.</p>`;
    this.toolWords = null;
    const find = $('#tools-find'); find.oninput = () => this.findTool(find.value); if (find.value) this.findTool(find.value);
    this.watchTools();
  },
  /** The strip follows the group being read. */
  watchTools() {
    this.toolEye?.disconnect(); this.toolPin = null; const seen = new Set(), box = $('#tools-full'), end = $('#tl-end');
    this.litChip = () => {
      if (!box.offsetParent) return;
      // The one that was tapped stays lit where it came to rest. Moved from there in any way, the page decides again.
      if (this.toolPin && this.pinAt !== null && Math.abs(scrollY - this.pinAt) > 4) this.toolPin = null;
      if (this.toolPin) return;
      const chips = $$('#tl-jump .tl-chip');
      // The last groups are too short to reach the top, so the foot of the page counts as the last one.
      this.lightChip(scrollY > 40 && end.getBoundingClientRect().top < innerHeight ? chips.at(-1) : chips.find(b => seen.has(b.dataset.id)));
    };
    this.toolEye = new IntersectionObserver(list => {
      for (const x of list) seen[x.isIntersecting ? 'add' : 'delete'](x.target.id.slice(4));
      this.litChip();
    }, { rootMargin: '-22% 0px -58% 0px' });
    $$('#tools-full .tl-group').forEach(s => this.toolEye.observe(s));
    this.toolTop?.disconnect();
    this.toolTop = new IntersectionObserver(list => {
      for (const x of list) if (x.target === end) this.litChip(); else box.classList.toggle('is-stuck', !x.isIntersecting && x.boundingClientRect.top < 60);
    });
    this.toolTop.observe($('#tl-top')); this.toolTop.observe(end);
    box.ontouchmove = box.onwheel = e => { if (!e.target.closest('.tl-jump')) this.toolPin = null; };
    /* Turned sideways the page is laid out again and is another length. The tool
       that was at the top is put back there. */
    if (!this.toolRest) {
      let wide = innerWidth, held = false; const mark = () => { if (held || innerWidth !== wide || !$('#tools-full').offsetParent) return; const el = $$('#tools-full .tl-group button').find(b => b.offsetParent && b.getBoundingClientRect().top > 110); this.toolAt = el && scrollY > 40 ? { id: el.dataset.id, cat: el.closest('.tl-group').id, top: el.getBoundingClientRect().top } : null; };
      // Turned there and back again, it is still the same place, until a finger moves it.
      for (const x of ['pointerdown', 'wheel', 'keydown']) addEventListener(x, () => { held = false; }, { passive: true });
      addEventListener('scroll', () => { clearTimeout(this.markWait); this.markWait = setTimeout(mark, 120); }, { passive: true });
      addEventListener('resize', () => { if (innerWidth === wide) return; wide = innerWidth; held = true; clearTimeout(this.markWait); const a = this.toolAt; if (a) requestAnimationFrame(() => requestAnimationFrame(() => { const el = $$(`#${a.cat} [data-id]`).find(b => b.dataset.id === a.id && b.offsetParent); if (!el) return; this.toolPin = null; let n = 4; const put = () => { const by = el.getBoundingClientRect().top - Math.min(a.top, innerHeight * .5); if (Math.abs(by) > 2) scrollBy({ top: by, behavior: 'instant' }); if (--n && innerWidth === wide) requestAnimationFrame(put); }; put(); })); });
    }
    if (!this.toolRest) addEventListener('scroll', this.toolRest = () => {
      const to = this.toolPin && this.pinAt === null && $(`#cat-${this.toolPin}`);
      // A slow phone can pause on the way: only at the group, or at the foot of the page, has a jump ended.
      const there = !to || Math.abs(to.getBoundingClientRect().top - (parseFloat(getComputedStyle(to).scrollMarginTop) || 0)) < 4 || scrollY + innerHeight > document.documentElement.scrollHeight - 4;
      clearTimeout(this.restWait); this.restWait = setTimeout(() => {
        if (!$('#tools-full').offsetParent) { this.toolPin = null; return; }
        if (this.toolPin && this.pinAt === null) this.pinAt = scrollY; else this.litChip();
      }, there ? 200 : 1200);
    }, { passive: true });
  },
  lightChip(on) {
    if (!on || on.classList.contains('on')) return;
    for (const b of $$('#tl-jump .tl-chip')) { b.classList.toggle('on', b === on); if (b === on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }
    // Once the page has come to rest: two smooth scrolls at once, and the strip stops half way.
    clearTimeout(this.chipWait); this.chipWait = setTimeout(() => this.seeChip(), 140);
  },
  seeChip() {
    const bar = $('#tl-jump'), on = $('#tl-jump .on'); if (!on || !bar.clientWidth) return;
    bar.scrollTo({ left: on.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2, behavior: Gesture.reduced() ? 'auto' : 'smooth' });
  },
  jumpTool(id) { this.toolPin = id; this.pinAt = null; this.toolRest(); this.lightChip($(`#tl-jump [data-id="${id}"]`)); $(`#cat-${id}`)?.scrollIntoView({ behavior: Gesture.reduced() ? 'auto' : 'smooth', block: 'start' }); },
  /** Every word typed has to be somewhere in the tool's name, its group or its other names. When nothing has them all, small slips are put right, and then the closest are shown. */
  findTool(q) {
    $('#tools-full').classList.toggle('is-finding', Boolean(q.trim()));
    const typed = q.toLowerCase().replace(/[^\p{L}\p{M}\p{N}.]+/gu, ' ').trim().split(' ').filter(Boolean).map(w => TOOL_WORDS.other[w] || w), near = $('#tools-near'), all = $$('#tools-full .tl-group [data-find]');
    const has = (b, w) => b.dataset.find.includes(` ${w}`), pass = (l, need = l.length) => new Set(all.filter(b => l.filter(w => has(b, w)).length >= need)); let words = typed, on = pass(words), say = '';
    if (!on.size) { const main = typed.filter(w => !TOOL_WORDS.small.has(w)); if (main.length) { words = main; on = pass(words); } }
    if (!on.size) { const put = words.map(w => this.nearWord(w)); if (put.some((w, i) => w !== words[i])) { const got = pass(put); if (got.size) { on = got; say = `Showing tools for “${put.join(' ')}”.`; } words = put; } }
    if (!on.size && words.length > 1) for (let n = words.length - 1; n && !on.size; n--) { on = pass(words, n); if (on.size) say = 'No tool has all of those words. These come closest.'; }
    for (const s of $$('#tools-full .tl-group')) {
      let n = 0;
      for (const box of s.querySelectorAll('.tl-pics, .tl-rows')) { let m = 0; for (const b of box.children) { b.hidden = !on.has(b); m += !b.hidden; } box.hidden = !m; n += m; }
      s.hidden = !n; s.querySelector('.cat-count').textContent = n;
    }
    near.hidden = !say; near.textContent = say; $('#tools-none').hidden = on.size > 0; if (!typed.length) this.seeChip();
  },
  /** A word that was meant, for one with a slip in it. One slip is let go in a short word, two in a long one. */
  nearWord(w) {
    const L = this.toolWords ||= [...new Set($$('#tools-full .tl-group [data-find]').flatMap(b => b.dataset.find.split(/\s+/)))].filter(x => x.length > 2); if (w.length < 3 || L.some(x => x.startsWith(w))) return w;
    const most = w.length < 4 ? 0 : w.length < 7 ? 1 : 2, far = (a, b) => { let p2 = null, p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) { c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); if (p2 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1); } p2 = p; p = c; } return p[b.length]; };
    let best = w, d = most + 1; for (const x of L) { if (Math.abs(x.length - w.length) > most && x.length < w.length) continue; const n = Math.min(far(w, x), x.length > w.length ? far(w, x.slice(0, w.length)) + .4 : 99) + (x[0] === w[0] ? 0 : .5); if (n < d) { d = n; best = x; } } return best;
  },

  /* ---- profile tab ----
     Each part is written only when it has changed, so choosing a theme does not
     reload the pictures, and the button that was tapped keeps the focus. */
  renderProfileTab() {
    const host = $('#profile-body');
    if (!host.firstElementChild) {
      host.innerHTML = '<div class="pf-side"><section id="pf-who"></section><section id="pf-backup"></section><section id="pf-places" class="pf-places"></section></div>' +
        '<div class="pf-side"><section id="pf-look"></section><section id="pf-read"></section><section id="pf-help"></section><section id="pf-plan"></section></div>';
    }
    const put = (id, html) => {
      const el = $(`#pf-${id}`);
      if (el.written === html) return;
      const at = el.contains(document.activeElement) ? document.activeElement.dataset : null;
      el.innerHTML = el.written = html;
      if (at?.act) [...el.querySelectorAll('[data-act]')].find(b => b.dataset.act === at.act && b.dataset.k === at.k && b.dataset.v === at.v)?.focus({ preventScroll: true });
    };
    const art = name => `<span class="tl-art"><img src="assets/${name}.webp" alt="" width="240" height="240" loading="lazy" decoding="async"></span>`;
    const row = (act, lead, t, d, more = '') => `
      <button class="pf-row" data-act="${act}"${more}>
        ${lead.startsWith('i-') ? `<span class="b-icon">${icon(lead)}</span>` : art(lead)}
        <span class="pf-words"><span class="pf-t">${t}</span><span class="pf-d">${d}</span></span>${icon('i-chev')}
      </button>`;
    const flip = (act, lead, t, d, on) => `
      <button class="pf-row" data-act="${act}" role="switch" aria-checked="${on}">
        <span class="b-icon">${icon(lead)}</span>
        <span class="pf-words"><span class="pf-t">${t}</span><span class="pf-d">${d}</span></span>
        <span class="switch${on ? ' on' : ''}"><i></i></span>
      </button>`;
    const pick = (k, v, inner, label) => `
      <button class="${p[k] === v ? 'on' : ''}" data-act="pref" data-k="${k}" data-v="${v}" aria-pressed="${p[k] === v}">
        ${inner}<span>${label}</span><span class="pf-tick">${icon('i-check')}</span></button>`;
    const n = (x, word) => `${x} ${word}${x === 1 ? '' : 's'}`;

    const u = State.user, p = State.data.prefs, guest = State.isGuest || !u;
    const name = State.firstName || 'Guest';
    const held = [...State.files, ...State.trash].reduce((sum, f) => sum + (f.size || 0), 0);
    const size = held ? humanSize(held) : '0 B';

    put('who', `
      <div class="pf-id">
        <div class="pf-who">
          <div class="avatar"><span aria-hidden="true">${esc(name.charAt(0).toUpperCase())}</span>${u?.picture
            ? `<img class="avatar-photo" src="${esc(u.picture)}" alt="" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}</div>
          <div style="flex:1;min-width:0">
            <div class="pf-name">${esc(name)}</div>
            <div class="pf-mail">${guest ? 'Your files are only on this device' : esc(u.email || 'Signed in').replace('@', '<wbr>@')}</div>
          </div>
        </div>
        ${guest ? `<button class="btn btn-google" data-act="google">${$('#btn-google svg').outerHTML} Sign in with Google</button>` : ''}
        <div class="pf-facts">
          <button data-act="tab" data-tab="files"><b>${State.files.length}</b><span>File${State.files.length === 1 ? '' : 's'}</span></button>
          <button data-act="tab" data-tab="files"><b>${State.folders.length}</b><span>Folder${State.folders.length === 1 ? '' : 's'}</span></button>
          <button data-act="storage-info"><b>${size}</b><span>Space used</span></button>
        </div>
      </div>`);

    /* ---- backup ---- */
    const st = BACKUP_STATUS[State.data.backup] || BACKUP_STATUS.disabled;
    const off = st === BACKUP_STATUS.disabled;
    const waiting = State.files.filter(f => f.backup !== 'synced').length;
    const last = State.data.lastBackupAt ? `Last backup ${relativeDay(State.data.lastBackupAt)} at ${formatTime(State.data.lastBackupAt)}` : 'No backup yet';
    put('backup', `
      <h2 class="pf-h">Backup</h2>
      <div class="pf-safe">
        <div class="pf-top">
          <div class="pic-words">
            <span class="chip-status" data-state="${st.tone === 'info' ? '' : st.tone}"><span class="dot"></span>${st.label}</span>
            <span class="pic-title">Google Drive backup</span>
            <span class="pic-sub">${guest ? 'Sign in above, and your files can be kept safe in your own Google Drive.'
              : off ? 'Your files are only on this device.'
                : waiting ? `${n(waiting, 'file')} waiting. ${last}.` : `Everything is on Drive. ${last}.`}</span>
          </div>
          ${art('home/backup')}
        </div>
        ${guest ? '' : `<div class="pf-do">
          <button class="btn btn-primary" data-act="${off ? 'bk-settings' : 'backup-now'}">${icon('i-cloud')} ${off ? 'Turn on backup' : 'Back up now'}</button>
          <button class="btn btn-ghost" data-act="bk-restore">Restore</button>
          <button class="btn btn-ghost" data-act="bk-settings">Settings</button>
        </div>`}
      </div>
      ${Auth.isLive ? '' : `<div class="pf-list" style="margin-top:var(--s3)">${row('setup-google', 'i-warn', 'Google sign-in is not set up', 'Demo mode. It needs an OAuth client ID')}</div>`}`);

    /* ---- places ---- */
    const vault = !Vault.supported ? 'Needs a secure connection (https or localhost)'
      : !Vault.isConfigured ? 'Lock private files with a passphrase'
        : `${n(State.data.vaultCount || 0, 'file')}, ${Vault.isLocked ? 'locked' : 'unlocked'}`;
    const places = [
      ['projects', 'intro/organise', 'Projects', 'Files for one job'],
      ['checklists', 'kinds/form', 'Checklists', 'See what is missing', 'checklists'],
      ['workflows', 'tools/board', 'Workflows', 'Steps saved once'],
      ['brand-list', 'tools/template', 'Brand Kit', 'Your logo and details', 'brand-kit'],
      ['auto-filing', 'home/storage', 'Auto filing', 'New files, sorted'],
      ['activity', 'tools/replace', 'Activity', 'See and undo']
    ];
    put('places', `
      <h2 class="pf-h">Your workspace</h2>
      <div class="tl-pics">
        <button class="tl-pic is-wide" data-act="vault">${art('tools/protect')}
          <span class="tl-words"><span class="tl-name">Vault</span><span class="tl-say">${vault}</span></span></button>
        ${places.map(([act, pic, t, say, pro]) => `
        <button class="tl-pic is-third" data-act="${act}">${art(pic)}
          <span class="tl-words"><span class="tl-name">${t}</span><span class="tl-say" data-count="${act}" data-say="${say}">${say}</span>${
            pro && !State.can(pro) ? '<span class="pf-pro">PRO</span>' : ''}</span></button>`).join('')}
      </div>
      <div class="pf-list">
        ${row('my-details', 'tools/id', 'My details', MyDetails.say())}
        ${typeof Watched !== 'undefined' && Watched.supported ? row('wf-open', 'home/import', 'Watched folders', 'Bring in new files from a folder when you open Fylunor') : ''}
        ${row('customise', 'tools/nup', 'Customise quick access', 'Pin tools, move actions, hide groups')}
      </div>`);
    this.countPlaces();

    /* ---- look, and reading: one is taste, the other is need ---- */
    const mini = light => `<span class="pf-mini${light ? ' is-light' : ''}" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>`;
    put('look', `
      <h2 class="pf-h">Appearance</h2>
      <div class="pf-pick">${pick('theme', 'dark', mini(false), 'Dark')}${pick('theme', 'light', mini(true), 'Light')}</div>
      <div class="pf-list"><div class="pf-row is-wrap">
        <span class="b-icon">${icon('i-rows')}</span>
        <span class="pf-words"><span class="pf-t">Spacing</span><span class="pf-d">Room between things</span></span>
        <div class="seg">${[['comfortable', 'Comfort'], ['compact', 'Compact']].map(([v, l]) =>
          `<button class="${p.density === v ? 'on' : ''}" data-act="pref" data-k="density" data-v="${v}" aria-pressed="${p.density === v}">${l}</button>`).join('')}</div>
      </div></div>`);
    put('read', `
      <h2 class="pf-h">Accessibility</h2>
      <div class="pf-pick" role="group" aria-label="Text size">${[['normal', 15, 'Normal'], ['large', 19, 'Large'], ['larger', 23, 'Largest']].map(([v, px, l]) =>
        pick('textSize', v, `<span class="pf-aa" style="font-size:${px}px" aria-hidden="true">Aa</span>`, l)).join('')}</div>
      <div class="pf-list">
        ${flip('toggle-contrast', 'i-sun', 'High contrast', 'Stronger text and clear borders', p.contrast === 'high')}
        ${flip('toggle-motion', 'i-move', 'Reduced motion', 'Less movement in the app', p.motion === 'reduced')}
      </div>
      <p class="pf-note">Fylunor already follows your device's text size and motion settings. These change this app only.</p>`);

    /* ---- help ---- */
    const done = GUIDE_STEPS.filter(g => Guide.isDone(g)).length;
    put('help', `
      <h2 class="pf-h">Help</h2>
      <div class="pf-list">
        ${row('guide-open', 'i-book', 'Guide and how-to', `${done} of ${GUIDE_STEPS.length} first steps done<span class="pf-bar"><i style="width:${done / GUIDE_STEPS.length * 100}%"></i></span>`)}
        ${row('tour-replay', 'i-select', 'Show me around', 'A short walk through the app')}
        ${row('replay-onboarding', 'i-turn-l', 'Welcome screens', 'See the first screens again')}
      </div>`);

    /* ---- plan and account ---- */
    put('plan', `
      <h2 class="pf-h">Plan and account</h2>
      <button class="pf-plan" data-act="pro-settings">
        <span class="pf-gem">${icon('i-sparkle')}</span>
        <span class="pic-words">
          <span class="pic-title">${State.isPro ? 'Fylunor Pro' : 'You are on the Free plan'}</span>
          <span class="pic-sub">${State.isPro ? 'No ads and no limits' : `One ad banner, and up to ${FREE_LIMITS.batchFiles} files at a time`}</span>
          <span class="pic-go">${State.isPro ? 'Manage' : 'See what Pro adds'} ${icon('i-chev')}</span>
        </span>
      </button>
      <div class="pf-list">
        ${Ads.privacyOptions && !State.isPro ? row('ad-privacy', 'i-settings', 'Ad choices', 'Change what you agreed to for ads') : ''}
        ${row('legal', 'i-shield', 'Privacy Policy', 'What stays on this device, and what does not', ' data-legal="privacy"')}
        ${row('legal', 'i-doc', 'Terms of Service', 'You own everything you make', ' data-legal="terms"')}
        ${row('signout', 'i-user', guest ? 'Leave guest mode' : 'Sign out', 'Your files stay on this device')}
        ${['google', 'email'].includes(u?.mode) ? row('account-delete', 'i-trash', 'Delete account', 'Your files stay on this device') : ''}
      </div>
      <p class="pf-end">Fylunor ${esc(FYLUNOR_CONFIG.version)}</p>`);
  },

  /* What each place really holds. A place with nothing in it says what it is for. */
  async countPlaces() {
    const ask = {
      projects: async () => [(await Projects.list({ includeArchived: false })).length, 'project'],
      checklists: async () => [(await Checklists.list()).length, 'checklist'],
      workflows: async () => [(await Storage.listWorkflows()).length, 'saved', 'saved'],
      'brand-list': async () => [(await Brand.list()).length, 'brand'],
      'auto-filing': async () => [(await Filing.list()).length, 'rule']
    };
    for (const [act, get] of Object.entries(ask)) {
      let say = '';
      try { const [n, one, many] = await get(); if (n) say = `${n} ${n === 1 ? one : many || one + 's'}`; } catch { /* it keeps its own words */ }
      const el = $(`#pf-places [data-count="${act}"]`);
      if (el) el.textContent = say || el.dataset.say;
    }
  }
};

/* =========================================================
   SHEETS
   ========================================================= */
const Sheets = {
  /** Each kind of file, its picture, and how much of the space it takes. */
  kindBars(files) {
    const by = {};
    for (const f of files) { const k = by[f.kind] ||= { n: 0, s: 0 }; k.n++; k.s += f.size || 0; }
    const list = Object.entries(by).sort((a, b) => b[1].s - a[1].s), most = Math.max(1, ...list.map(([, k]) => k.s));
    return `<div class="st-kinds">${list.map(([k, v]) => `
      <div class="st-kind">${kindArt(k)}<div class="st-words"><div class="t">${esc(kindName(k))}<span>${v.s ? humanSize(v.s) : '0 B'}</span></div>
        <div class="st-bar"><i style="width:${Math.max(2, v.s / most * 100).toFixed(1)}%"></i></div><div class="d">${v.n} file${v.n === 1 ? '' : 's'}</div></div></div>`).join('')}</div>`;
  },

  /** A picture tile, the same as on the Tools screen. size: '' | 'half' | 'wide' */
  tile(act, id, label, art, size = '', say = '', i = 0) {
    return `<button class="tl-pic${size ? ` is-${size}` : ''} create-tile" style="animation-delay:${Math.min(i, 9) * 22}ms" data-act="${act}" data-id="${id}">
      <span class="tl-art"><img src="assets/${art}.webp" alt="" draggable="false"></span>
      <span class="tl-words"><span class="tl-name">${esc(label)}</span>${say ? `<span class="tl-say">${esc(say)}</span>` : ''}</span></button>`;
  },

  /* The most used first and largest, then the kinds, then the two that are
     filled in rather than written, then everything ready-made. */
  create() {
    Face.now = null;
    Sheet.open(`
      <h2 id="sheet-title">Create</h2>
      <p class="sheet-sub">What would you like to make?</p>
      <div class="tl-pics create-bento">
        ${CREATE_OPTIONS.map((o, i) => this.tile('create-item', o.id, o.label, o.art, o.size, o.say, i)).join('')}
      </div>`);
  },

  /* Template library. Built-ins come from TEMPLATE_LIBRARY; anything the user
     saved from their own work is listed first, because that is what they are
     most likely to want again. */
  /* ---- vault ---- */
  vault() {
    if (!Vault.supported) {
      return Sheet.open(`
        <h2 id="sheet-title">The Vault is unavailable here</h2>
        <p class="sheet-sub">Encryption needs a secure connection. Open Fylunor over https,
          or on localhost, and the Vault will work. It is switched off rather than
          pretending to protect anything.</p>
        <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Close</button>`);
    }
    if (!Vault.isConfigured) return this.vaultSetup();
    if (Vault.isLocked) return this.vaultUnlock();

    const inVault = State.files.filter(f => f.vault);
    Sheet.open(`
      <h2 id="sheet-title">Vault</h2>
      <p class="sheet-sub">${inVault.length} file${inVault.length === 1 ? '' : 's'}, encrypted on this device.
        Unlocked until you close or leave the app.</p>

      <div class="section" style="margin-top:var(--s4)">
        ${inVault.length ? inVault.map(f => `
          <div class="tpl-row">
            <button class="rec" data-act="file" data-id="${f.id}">
              <span class="glyph">${icon('i-lock')}</span>
              <span class="rec-body"><span class="t">${esc(f.name)}</span>
                <span class="d">${esc(f.type)} · ${humanSize(f.size)}</span></span>
            </button>
            <button class="icon-btn" data-act="vault-remove" data-id="${f.id}"
                    aria-label="Take ${esc(f.name)} out of the Vault">${icon('i-import')}</button>
          </div>`).join('')
        : `<p class="tiny">Nothing in the Vault yet. Use a file's menu and choose “Move to Vault”.</p>`}
      </div>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-quiet" data-act="vault-lock">${icon('i-lock')} Lock the Vault</button>
        <button class="btn btn-quiet" data-act="close-sheet">Done</button>
      </div>
      <p class="tiny" style="margin-top:var(--s4)">Vault files are never backed up to Drive,
        and are left out of search and duplicate scanning while locked.${Vault.canBlockScreenshots
          ? ' While the Vault is open, screenshots and screen recording are blocked, and the app is hidden from the recent-apps switcher.'
          : ''}</p>`);
  },

  vaultSetup() {
    Sheet.open(`
      <h2 id="sheet-title">Set up the Vault</h2>
      <p class="sheet-sub">Files you move into the Vault are encrypted with AES-256 on this
        device. The passphrase is never stored and never leaves it.</p>

      <div class="card" style="padding:var(--s4) var(--s5);margin-top:var(--s4)">
        <p class="tiny"><strong>There is no way to recover a forgotten passphrase.</strong>
          Not by email, not by Fylunor, not by anyone. If you forget it, the files in the
          Vault are gone for good. Write it down somewhere safe before you continue.</p>
      </div>

      <label class="fld" style="margin-top:var(--s4)"><span>Passphrase</span>
        <input id="vault-pass" type="password" autocomplete="new-password" aria-label="Vault passphrase"></label>
      <label class="fld" style="margin-top:var(--s3)"><span>Type it again</span>
        <input id="vault-pass2" type="password" autocomplete="new-password" aria-label="Repeat passphrase"></label>
      <p class="tiny" id="vault-msg" style="margin-top:var(--s3)">Use at least 8 characters. A short phrase you will remember beats a short password you will not.</p>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="vault-create">Create the Vault</button>
        <button class="btn btn-quiet" data-act="close-sheet">Not now</button>
      </div>`);
    setTimeout(() => $('#vault-pass')?.focus(), 60);
  },

  vaultUnlock(error = '') {
    Sheet.open(`
      <h2 id="sheet-title">Unlock the Vault</h2>
      <p class="sheet-sub">${State.data.vaultCount || 0} file${State.data.vaultCount === 1 ? '' : 's'} are sealed.</p>
      <label class="fld" style="margin-top:var(--s4)"><span>Passphrase</span>
        <input id="vault-pass" type="password" autocomplete="current-password" aria-label="Vault passphrase"></label>
      ${error ? `<p class="tiny" style="color:var(--danger);margin-top:var(--s3)">${esc(error)}</p>` : ''}
      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="vault-unlock">Unlock</button>
        <button class="btn btn-quiet" data-act="close-sheet">Cancel</button>
      </div>`);
    const input = $('#vault-pass');
    setTimeout(() => input?.focus(), 60);
    input?.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); ACTIONS['vault-unlock'](); }
    });
  },


  /* Tag editor for one file. Every tag already in use is offered as a toggle,
     so the same label is reused rather than retyped into a near-duplicate. */
  tags(rec) {
    const own = rec.tags || [];
    const all = State.tags.map(t => t.name);
    const others = all.filter(t => !own.includes(t));

    Sheet.open(`
      <h2 id="sheet-title">Tags</h2>
      <p class="sheet-sub">${esc(rec.name)}</p>

      <div class="tag-strip" style="margin-top:var(--s4)">
        ${own.length
          ? own.map(t => `<button class="tag on" data-act="tag-toggle" data-id="${rec.id}" data-tag="${esc(t)}">${esc(t)} ✕</button>`).join('')
          : `<span class="tag-lead">No tags on this file yet</span>`}
      </div>

      <div class="search" style="margin-top:var(--s4)">
        <svg><use href="#i-tag"/></svg>
        <input id="tag-new" type="text" maxlength="${TAG_MAX}" placeholder="Add a tag" aria-label="Add a tag">
        <button class="btn btn-primary btn-sm" data-act="tag-add" data-id="${rec.id}">Add</button>
      </div>

      ${others.length ? `
        <p class="tiny" style="margin-top:var(--s5)">Tags you already use</p>
        <div class="tag-strip" style="margin-top:var(--s2)">
          ${others.map(t => `<button class="tag" data-act="tag-toggle" data-id="${rec.id}" data-tag="${esc(t)}">+ ${esc(t)}</button>`).join('')}
        </div>` : ''}

      <button class="btn btn-quiet" style="margin-top:var(--s5)" data-act="close-sheet">Done</button>`);

    const input = $('#tag-new');
    input?.addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); ACTIONS['tag-add']({ dataset: { id: rec.id } }); }
    });
  },

  permission(key) {
    const p = PERMISSIONS[key];
    if (!p) return;
    Face.now = p.art || p.icon;
    const row = (is, t, d) => `<div class="st-row"><span class="b-icon">${icon(is)}</span><div class="st-words"><div class="t">${t}</div><div class="d">${esc(d)}</div></div></div>`;
    Sheet.open(`
      <h2 id="sheet-title">${esc(p.title)}</h2>
      <p class="sheet-sub">Your phone asks next. You can say no.</p>
      <div class="st-list">
        ${row('i-check', "Why it's needed", p.why)}
        ${row('i-shield', 'What Fylunor accesses', p.access)}
        ${row('i-warn', 'If you decline', p.decline)}
        ${row('i-settings', 'Changing it later', p.later)}
      </div>
      <div class="perm-actions">
        <button class="btn btn-primary" data-act="perm-allow" data-id="${key}">Allow</button>
        <button class="btn btn-quiet" data-act="perm-deny">Not now</button>
      </div>`);
  },

  importFrom() {
    Face.now = null;
    Sheet.open(`
      <h2 id="sheet-title">Import</h2>
      <p class="sheet-sub">Fylunor asks for access only when you pick one.</p>
      <div class="tl-pics">
        ${[['device', 'From this device', 'home/import', 'wide', 'Any document, picture or PDF'],
           ['camera', 'Camera', 'home/scan'], ['drive', 'Google Drive', 'home/backup'], ['clipboard', 'What you copied', 'tools/text']]
          .map(([id, l, a, s, d], i) => this.tile('import-src', id, l, a, s, d, i)).join('')}
      </div>`);
  },

  customise() {
    const cats = TOOL_CATEGORIES;
    Sheet.open(`
      <h2 id="sheet-title">Customise quick access</h2>
      <p class="sheet-sub">Pin the tools you actually use. Hide the categories you don't.</p>

      <div class="section" style="margin-top:var(--s5)">
        <div class="section-head"><h2 style="font-size:var(--fs-h3)">Pinned tools</h2></div>
        <div class="tool-grid">
          ${cats.flatMap(c => c.tools).map(t => `
            <button class="tool${State.data.pinnedTools.includes(t.id) ? ' is-pinned' : ''}" data-act="pin" data-id="${t.id}">
              ${Face.html(Face.ofTool(t.id))}<span>${esc(t.label)}</span>
            </button>`).join('')}
        </div>
      </div>

      <div class="section">
        <div class="section-head"><h2 style="font-size:var(--fs-h3)">Categories</h2></div>
        <div class="card" style="padding:var(--s3) var(--s4)">
          ${cats.map(c => `
            <div class="opt-row">
              <span class="glyph" style="width:32px;height:32px;border-radius:10px">${icon(c.icon)}</span>
              <div class="t">${c.label}</div>
              <button class="switch${State.data.hiddenCategories.includes(c.id) ? '' : ' on'}" data-act="cat-toggle" data-id="${c.id}" aria-label="${c.label}"><i></i></button>
            </div>`).join('')}
        </div>
      </div>

      <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Done</button>`);
  },

  /* Shown after importing a format Fylunor reads but does not edit in place.
     A toast cannot carry "your formatting was not kept", and that is exactly
     the thing someone needs to know before they start editing. */
  imported(converted, total) {
    const one = converted.length === 1 && total <= 2 && converted[0].id;
    Sheet.open(`
      <h2 id="sheet-title">${one ? 'Ready to edit' : `Imported ${total} file${total === 1 ? '' : 's'}`}</h2>
      <p class="sheet-sub">${one ? 'A copy was made that you can change.' : converted.some(c => c.id)
        ? `${converted.length} needed converting to open here.` : 'Kept in your files exactly as it arrived.'}</p>

      <div class="section" style="margin-top:var(--s4)">
        ${converted.map(c => `
          <div class="rec" style="cursor:default;align-items:flex-start">
            <span class="glyph">${icon('i-import')}</span>
            <span class="rec-body">
              <span class="t">${esc(c.name)}</span>
              <span class="d">${esc(c.note)}</span>
            </span>
          </div>`).join('')}
      </div>

      ${converted.some(c => c.id) ? `<p class="tiny" style="margin-top:var(--s4)">Your original file was kept exactly as it
        was, beside the converted copy. Editing the copy never changes it.</p>` : ''}

      ${converted.length === 1 && converted[0].id
        ? `<button class="btn btn-primary" style="margin-top:var(--s5)" data-act="file" data-id="${converted[0].id}">Open it</button>
           <button class="btn btn-ghost" style="margin-top:var(--s2)" data-act="close-sheet">Later</button>`
        : '<button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Done</button>'}`);
  },

  /* §4: an unsupported original is preserved, explained, and offered onward —
     never silently opened into an editor that would show binary as text. */
  async preservedOriginal(rec) {
    const ext = (rec.name.split('.').pop() || '').toUpperCase();
    const copy = rec.props?.convertedTo ? await Storage.get(rec.props.convertedTo) : null, more = !rec.vault && !(copy && rec.props?.locked) && OpenFile.more(rec);

    Sheet.open(`
      <h2 id="sheet-title">${esc(rec.name)}</h2>
      <p class="sheet-sub">Kept exactly as it arrived.</p>

      <p class="tiny" style="margin-top:var(--s4)">${copy
        ? `This is your original ${esc(ext)} file. Fylunor never changes it. The copy made from it is the one to edit.`
        : esc(rec.props?.why || `Fylunor cannot edit this ${ext} file. It is stored untouched, and you can download or share it.`)}</p>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        ${copy ? `<button class="btn btn-primary" data-act="file" data-id="${copy.id}">Open the editable copy</button>`
          : Formats.canRead(rec.name) && !rec.vault && !rec.props?.locked ? `<button class="btn btn-primary" data-act="kept-open" data-id="${rec.id}">Make a copy to edit</button>` : ''}
        ${more ? `<button class="btn ${copy ? 'btn-ghost' : 'btn-primary'}" data-act="kept-more" data-id="${rec.id}">${icon(more[1])}${more[0]}</button>` : ''}
        <button class="btn btn-ghost" data-act="file-do" data-do="download" data-id="${rec.id}">Download the original</button>
        <button class="btn btn-ghost" data-act="file-do" data-do="share" data-id="${rec.id}">Share the original</button>
        <button class="btn btn-quiet" data-act="close-sheet">Close</button>
      </div>`);
  },

  /**
   * What the trash retention sweep erased.
   *
   * Names, not a number. "3 files were erased" tells someone that something
   * happened; it does not tell them whether the one they meant to keep was
   * among them, which is the only question they actually have.
   *
   * It does not offer a fix, because there is not one — the bytes are gone.
   * Saying so plainly is the whole job here.
   */
  purged() {
    const p = State.data.lastPurge;
    if (!p?.count) return;

    const listed = p.files || [];
    const unlisted = p.count - listed.length;

    Sheet.open(`
      <h2 id="sheet-title">${p.count} file${p.count === 1 ? '' : 's'} erased from the trash</h2>
      <p class="sheet-sub">${esc(relativeDay(p.at))} · ${
        p.count === 1 ? 'it had' : 'they had'} been in the trash longer than ${TRASH_DAYS} days.</p>

      <div class="section" style="margin-top:var(--s4);max-height:44vh;overflow:auto">
        ${listed.map(f => `
          <div class="eside-row">
            <span class="k" style="min-width:0">${icon('i-erase')}</span>
            <span class="v">${esc(f.name)}</span>
            <span class="k" style="min-width:0">${esc(KIND_LABEL[f.kind] || f.kind || '')}</span>
          </div>`).join('')}
        ${unlisted > 0 ? `<p class="tiny muted" style="margin-top:var(--s2)">and ${unlisted} more</p>` : ''}
      </div>

      <p class="tiny" style="margin-top:var(--s4)"><b>These cannot be brought back.</b> Deleting a
        file moves it to the trash, and the trash empties itself after ${TRASH_DAYS} days — that is
        what happened here. Nothing you still have has been touched.</p>
      <p class="tiny muted" style="margin-top:var(--s3)">Each one is in Activity as well, so this is
        not the only record of it.</p>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-primary" data-act="purged-ok">I have read this</button>
      </div>`);
  },

  backupInfo() {
    const s = State.data.backup;
    const last = State.data.lastBackupAt
      ? `Last backup ${relativeDay(State.data.lastBackupAt)} at ${formatTime(State.data.lastBackupAt)}.`
      : 'Nothing has been backed up yet.';
    Sheet.open(`
      <h2 id="sheet-title">Backup status</h2>
      <p class="sheet-sub">${esc(last)}</p>
      <!-- 🔴 A legend, NOT a menu. Each row used to carry a "Preview" button
           that wrote the chosen state straight into State — including a faked
           lastBackupAt — so tapping "Backed up" made the app tell you your
           files were safe when nothing had been uploaded, and tapping "Backup
           off" silently switched backup off. A status display must never be
           able to change the status it reports. -->
      <div class="card" style="margin-top:var(--s5);padding:var(--s4) var(--s5)">
        ${Object.entries(BACKUP_STATUS).map(([k, v]) => `
          <div class="opt-row">
            <div style="flex:1;display:grid;gap:4px">
              <span class="chip" data-tone="${v.tone}" style="justify-self:start"><span class="dot"></span>${v.label}</span>
              <span class="d">${esc(v.means)}</span>
            </div>
            ${k === s ? `<span class="tiny" style="color:var(--accent);align-self:start;margin-top:7px">Current</span>` : ''}
          </div>`).join('')}
      </div>
      <p class="tiny" style="margin-top:var(--s4)">Backup writes to a Fylunor folder in your own Google Drive. Sensitive folders can be excluded.</p>
      <div style="display:grid;gap:var(--s2);margin-top:var(--s5)">
        <button class="btn btn-ghost" data-act="vf-open">${icon('i-check')} Check your backup</button>
        <button class="btn btn-ghost" data-act="sync-open">${icon('i-cloud')} Sync across your devices</button>
        <button class="btn btn-primary" data-act="close-sheet">Done</button>
      </div>`);
  },

  /* The words are in js/legal.js. */
  legal(kind) {
    const doc = LEGAL[kind];
    if (!doc) return;
    Sheet.open(`
      <h2 id="sheet-title">${doc.title}</h2>
      <p class="sheet-sub">${esc(doc.lead)}</p>
      ${doc.parts.length ? `<ol class="legal">${doc.parts.map(([t, lines]) => `
        <li><h3>${esc(t)}</h3>${lines.map(l => `<p>${esc(l)}</p>`).join('')}</li>`).join('')}</ol>` : ''}
      <button class="btn btn-primary" style="margin-top:var(--s6)" data-act="close-sheet">Close</button>`);
  },

  setupGoogle() {
    const origin = location.origin;
    Sheet.open(`
      <h2 id="sheet-title">Turn on real Google sign-in</h2>
      <p class="sheet-sub">Five minutes in Google Cloud Console. Fylunor stays fully usable meanwhile.</p>
      <div class="section" style="margin-top:var(--s5)">
        ${[
          ['Create a project', 'console.cloud.google.com → new project, name it Fylunor'],
          ['Enable the Drive API', 'APIs &amp; Services → Library → Google Drive API → Enable'],
          ['Configure the consent screen', 'External, add your own email as a test user'],
          ['Create credentials', 'Credentials → OAuth client ID → <strong>Web application</strong>'],
          ['Add this origin', `Authorised JavaScript origins: <code>${esc(origin)}</code>`],
          ['Paste the client ID', 'Into <code>www/js/config.js</code> → <code>googleClientId</code>']
        ].map(([t, d], i) => `
          <div class="perm-row" style="margin-bottom:var(--s3)">
            <span class="glyph" style="width:30px;height:30px;border-radius:9px">${i + 1}</span>
            <div><div class="t">${t}</div><div class="d">${d}</div></div>
          </div>`).join('')}
      </div>
      <p class="tiny">The client ID is public by design and safe in the bundle. There is no client secret — the browser could not keep one.</p>
      <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Got it</button>`);
  },

  /* `blocked` is the feature id the user just ran into, so the sheet opens by
     answering the question they actually have instead of listing perks at
     someone who was mid-task. */
  upgrade(blocked = null) {
    const hit = PRO_FEATURES[blocked];
    const rows = Object.entries(PRO_FEATURES);

    Sheet.open(`
      <h2 id="sheet-title">${hit ? esc(hit.label) : 'Fylunor Pro'}</h2>
      <p class="sheet-sub">${hit ? esc(hit.detail) : 'Everything in Free, without the limits.'}</p>
      ${State.isPro ? '' : Shop.slot()}

      <div class="section" style="margin-top:var(--s5)">
        <div class="section-head">
          <h2 style="font-size:var(--fs-h3)">Free and Pro, side by side</h2>
        </div>
        <div class="card" style="padding:var(--s3) var(--s4)">
          <div class="opt-row" style="font-size:var(--fs-xs);color:var(--text-2)">
            <div style="flex:1"></div>
            <div style="width:96px;text-align:right;font-weight:640">Free</div>
            <div style="width:110px;text-align:right;font-weight:640">Pro</div>
          </div>
          ${rows.map(([id, f]) => `
            <div class="opt-row"${id === blocked ? ' style="background:var(--accent-soft);border-radius:10px"' : ''}>
              <div style="flex:1"><div class="t">${esc(f.label)}</div></div>
              <div style="width:96px;text-align:right" class="d">${esc(f.free)}</div>
              <div class="d" style="width:110px;text-align:right;color:var(--accent)">${esc(f.pro)}</div>
            </div>`).join('')}
        </div>
      </div>

      <p class="tiny" style="margin-top:var(--s4)">
        Nothing in Free is taken away, and no file is ever locked behind Pro —
        every limit above is about doing more at once, not about access. The
        Vault is free, and so is getting your files out.
      </p>

      <button class="btn btn-ghost" style="margin-top:var(--s4)" data-act="pro-expiry">What happens if Pro ends</button>

      <div style="display:grid;gap:var(--s2);margin-top:var(--s4)">
        <button class="btn btn-quiet" data-act="close-sheet">Not now</button>
      </div>`);
    return Shop.fill();
  }
};
