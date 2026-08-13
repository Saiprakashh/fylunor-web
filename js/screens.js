/* Fylunor — screen renderers */

/* =========================================================
   Onboarding illustrations (same geometry language as the mark)
   ========================================================= */
const OB_ART = {
  workspace: `<svg viewBox="0 0 260 200" fill="none">
    <rect x="18" y="34" width="94" height="122" rx="12" fill="var(--surface-2)" stroke="var(--line)"/>
    <path d="M34 58h58M34 74h58M34 90h40" stroke="var(--line-strong)" stroke-width="5" stroke-linecap="round"/>
    <rect x="124" y="20" width="118" height="72" rx="12" fill="url(#fy-grad-back)" opacity=".22" stroke="var(--line)"/>
    <path d="M138 40h44M138 56h60M138 70h32" stroke="url(#fy-line)" stroke-width="5" stroke-linecap="round"/>
    <rect x="124" y="104" width="55" height="52" rx="12" fill="var(--surface-2)" stroke="var(--line)"/>
    <path d="M136 138l10-12 9 10 7-7 10 9" stroke="url(#fy-line)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    <rect x="188" y="104" width="54" height="52" rx="12" fill="url(#fy-grad-front)" opacity=".28" stroke="var(--line)"/>
    <path d="M200 120h30M200 132h30M200 144h18" stroke="var(--line-strong)" stroke-width="4" stroke-linecap="round"/>
    <rect x="18" y="168" width="224" height="8" rx="4" fill="url(#fy-line)" opacity=".5"/>
  </svg>`,

  pdftools: `<svg viewBox="0 0 260 200" fill="none">
    <rect x="30" y="24" width="120" height="152" rx="14" fill="var(--surface-2)" stroke="var(--line)"/>
    <path d="M48 54h84M48 72h84M48 90h60M48 108h72M48 126h48" stroke="var(--line-strong)" stroke-width="5" stroke-linecap="round"/>
    <rect x="140" y="66" width="98" height="76" rx="16" fill="var(--bg-3)" stroke="url(#fy-line)" stroke-width="1.5"/>
    <path d="M158 92h58M158 108h40" stroke="url(#fy-line)" stroke-width="5" stroke-linecap="round"/>
    <path d="M189 22l5.4 14.6L209 42l-14.6 5.4L189 62l-5.4-14.6L169 42l14.6-5.4z" fill="url(#fy-grad-back)"/>
    <path d="M224 138l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="url(#fy-grad-front)"/>
  </svg>`,

  scan: `<svg viewBox="0 0 260 200" fill="none">
    <rect x="70" y="18" width="120" height="164" rx="14" fill="var(--surface-2)" stroke="var(--line)"/>
    <path d="M90 46h80M90 64h80M90 82h52" stroke="var(--line-strong)" stroke-width="5" stroke-linecap="round"/>
    <path d="M90 116h80M90 134h60" stroke="var(--line-strong)" stroke-width="5" stroke-linecap="round"/>
    <rect x="52" y="90" width="156" height="20" rx="10" fill="url(#fy-line)" opacity=".85"/>
    <path d="M40 46V32a12 12 0 0 1 12-12h16M192 20h16a12 12 0 0 1 12 12v14M220 154v14a12 12 0 0 1-12 12h-16M68 180H52a12 12 0 0 1-12-12v-14"
          stroke="url(#fy-line)" stroke-width="5" stroke-linecap="round"/>
  </svg>`,

  drive: `<svg viewBox="0 0 260 200" fill="none">
    <rect x="26" y="96" width="86" height="82" rx="14" fill="var(--surface-2)" stroke="var(--line)"/>
    <path d="M44 122h50M44 140h50M44 158h30" stroke="var(--line-strong)" stroke-width="5" stroke-linecap="round"/>
    <path d="M170 66l-24 42 12 21 24-42zM170 66h26l24 42h-26zM158 129h50l-12 21h-50z" fill="url(#fy-grad-back)" opacity=".85"/>
    <path d="M118 78c22-30 60-32 74-6" stroke="url(#fy-line)" stroke-width="5" stroke-linecap="round" stroke-dasharray="3 12"/>
    <path d="M186 66l8 8-11 3z" fill="url(#fy-line)"/>
    <path d="M96 40h44a10 10 0 0 1 10 10v6" stroke="var(--line-strong)" stroke-width="4" stroke-linecap="round" stroke-dasharray="2 10"/>
    <circle cx="69" cy="60" r="26" fill="var(--bg-3)" stroke="url(#fy-line)" stroke-width="1.5"/>
    <path d="M58 61l8 8 15-16" stroke="url(#fy-line)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`,

  privacy: `<svg viewBox="0 0 260 200" fill="none">
    <path d="M130 18l58 22v50c0 36-24 62-58 74-34-12-58-38-58-74V40z" fill="url(#fy-grad-back)" opacity=".18" stroke="url(#fy-line)" stroke-width="1.6"/>
    <rect x="104" y="86" width="52" height="42" rx="10" fill="var(--surface-solid)" stroke="var(--line-strong)"/>
    <path d="M116 86V74a14 14 0 0 1 28 0v12" stroke="url(#fy-line)" stroke-width="5" stroke-linecap="round"/>
    <circle cx="130" cy="106" r="5" fill="url(#fy-line)"/>
    <path d="M28 150h44M188 150h44" stroke="var(--line)" stroke-width="4" stroke-linecap="round"/>
    <path d="M40 172h32M196 172h24" stroke="var(--line)" stroke-width="4" stroke-linecap="round"/>
  </svg>`,

  empty: `<svg viewBox="0 0 200 150" fill="none">
    <rect x="24" y="34" width="70" height="92" rx="10" fill="var(--surface-2)" stroke="var(--line)"/>
    <path d="M38 56h42M38 72h42M38 88h26" stroke="var(--line-strong)" stroke-width="4.5" stroke-linecap="round"/>
    <rect x="106" y="20" width="70" height="92" rx="10" fill="url(#fy-grad-back)" opacity=".2" stroke="var(--line)"/>
    <path d="M141 50v32M125 66h32" stroke="url(#fy-line)" stroke-width="6" stroke-linecap="round"/>
  </svg>`
};

/* =========================================================
   ONBOARDING
   ========================================================= */
const Onboarding = {
  index: 0,

  render() {
    $('#ob-rail').innerHTML = ONBOARDING.map(s => `
      <article class="ob-slide page">
        <div class="ob-art">${OB_ART[s.art]}</div>
        <div>
          <h1>${esc(s.title)}</h1>
          <p>${esc(s.body)}</p>
          <ul class="ob-list">${s.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>
        </div>
      </article>`).join('');

    $('#ob-dots').innerHTML = ONBOARDING.map((_, i) => `<i class="${i === 0 ? 'on' : ''}"></i>`).join('');
    this.go(0);
  },

  go(i) {
    this.index = Math.max(0, Math.min(ONBOARDING.length - 1, i));
    $('#ob-rail').style.transform = `translateX(-${this.index * 100}%)`;
    $$('#ob-dots i').forEach((d, n) => d.classList.toggle('on', n === this.index));
    $('#ob-back').style.visibility = this.index === 0 ? 'hidden' : 'visible';
    $('#ob-next').textContent = this.index === ONBOARDING.length - 1 ? 'Continue to Fylunor' : 'Next';
    $('#ob-skip').style.visibility = this.index === ONBOARDING.length - 1 ? 'hidden' : 'visible';
  },

  next() {
    if (this.index === ONBOARDING.length - 1) return App.finishOnboarding();
    this.go(this.index + 1);
  },

  back() { this.go(this.index - 1); }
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
    const bits = [backupChip(State.data.backup)];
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

  fileMatchNote(f) { return f.where ? `Matched in ${f.where}` : ''; },

  renderPrimaryActions() {
    $('#primary-actions').innerHTML = PRIMARY_ACTIONS.map(a => `
      <button class="pa" data-variant="${a.variant}" data-act="primary" data-id="${a.id}">
        <span class="pa-ico">${icon(a.icon)}</span><span>${a.label}</span>
      </button>`).join('');
  },

  /* ---- home body ---- */
  renderHomeBody() {
    const host = $('#home-body');
    if (!State.files.length) { host.innerHTML = this.emptyState(); return; }

    host.innerHTML = `
      <div class="dash-columns">
        <div>
          ${this.projectsSection()}
          ${this.continueSection()}
          ${this.toolsSection()}
        </div>
        <div>
          ${this.recommendationsSection()}
          ${this.planSection()}
        </div>
      </div>`;
  },

  emptyState() {
    const g = greetingFor(State.firstName);
    return `
      <div class="empty">
        <div class="art">${OB_ART.empty}</div>
        <div>
          <h2>${esc(g.text)}</h2>
          <p style="margin-top:6px">Let's create your first file.</p>
        </div>
        <div class="empty-actions">
          <button class="empty-act" data-act="primary" data-id="scan">
            <span class="glyph">${icon('i-scan')}</span>
            <span><span class="t">Scan a document</span><br><span class="d">Camera to searchable PDF</span></span>
          </button>
          <button class="empty-act" data-act="primary" data-id="create">
            <span class="glyph">${icon('i-doc')}</span>
            <span><span class="t">Create a document</span><br><span class="d">Start blank or from a template</span></span>
          </button>
          <button class="empty-act" data-act="primary" data-id="import">
            <span class="glyph">${icon('i-import')}</span>
            <span><span class="t">Import an existing file</span><br><span class="d">Device, Drive or share menu</span></span>
          </button>
        </div>
        <button class="btn btn-quiet btn-sm" data-act="tour">Take a quick tour of the dashboard</button>
      </div>`;
  },

  fileCard(f, selectable = false) {
    const bk = { synced: ['ok', 'Backed up'], pending: ['warn', 'Not backed up'], failed: ['danger', 'Failed'] }[f.backup] || ['', ''];
    const preview = f.thumb
      ? `<img src="${f.thumb}" alt="" class="thumb-img">`
      : `<div class="lines"><i></i><i></i><i></i><i></i></div>`;
    const tags = f.tags || [];
    // Selection belongs to the Files tab. The dashboard renders the same card
    // and must never pick up selection behaviour, so callers opt in.
    const sel = selectable && this.selecting;
    const picked = sel && this.selection.has(f.id);

    /* While selecting, the whole card toggles instead of opening, and the star
       steps aside — two different meanings for one tap would be a trap. */
    return `
      <article class="card file-card${picked ? ' is-picked' : ''}"
               data-act="${sel ? 'sel-toggle' : 'file'}" data-id="${f.id}"
               ${sel ? `role="checkbox" aria-checked="${picked}"` : ''}>
        <div class="file-thumb">
          ${preview}
          <span class="type" data-t="${f.type}">${f.type}</span>
          ${sel
            ? `<span class="tick${picked ? ' on' : ''}" aria-hidden="true">${picked ? icon('i-check') : ''}</span>`
            : `<button class="star${f.favourite ? ' on' : ''}" data-act="favourite" data-id="${f.id}"
                  aria-pressed="${f.favourite ? 'true' : 'false'}"
                  aria-label="${f.favourite ? 'Remove' : 'Add'} ${esc(f.name)} ${f.favourite ? 'from' : 'to'} favourites">
                ${icon(f.favourite ? 'i-star-on' : 'i-star')}
              </button>`}
        </div>
        <div class="file-meta">
          <div class="name">${esc(f.name)}</div>
          <div class="sub">${icon('i-clock')} ${esc(f.edited)}${f.size ? ` · ${humanSize(f.size)}` : ''}</div>
          ${tags.length ? `<div class="card-tags">${tags.map(t => `<span class="tag is-static">${esc(t)}</span>`).join('')}</div>` : ''}
          ${f.where ? `<div class="sub" style="color:var(--accent)">Matched in ${esc(f.where)}</div>` : ''}
        </div>
        <div class="file-foot">
          <span class="chip" data-tone="${bk[0]}"><span class="dot"></span>${bk[1]}</span>
          <button class="icon-btn" style="width:30px;height:30px" data-act="file-menu" data-id="${f.id}" aria-label="File actions">
            ${icon('i-chev')}
          </button>
        </div>
      </article>`;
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

  continueSection() {
    const list = State.files.slice(0, 5);
    return `
      <section class="section" style="margin-top:var(--s7)">
        <div class="section-head">
          <h2>Continue working</h2>
          <button class="link" data-act="tab" data-tab="files">See all</button>
        </div>
        <div class="hscroll continue-grid">${list.map(f => this.fileCard(f)).join('')}</div>
      </section>`;
  },

  recommendationsSection() {
    const recs = State.recommendations();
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
    const backupNudge = State.data.backup === 'disabled' ? `
      <button class="rec" data-tone="warn" data-act="perm" data-id="drive" style="margin-top:var(--s3)">
        <span class="glyph">${icon('i-cloud')}</span>
        <span class="rec-body"><span class="t">Turn on Drive backup</span><span class="d">Your files exist only on this device</span></span>
        <span class="go">${icon('i-chev')}</span>
      </button>` : '';

    if (State.isPro) {
      return backupNudge ? `<section class="section">${backupNudge}</section>` : '';
    }

    return `
      <section class="section">
        <div class="promo">
          <span class="chip" data-tone="pro" style="justify-self:start">${icon('i-sparkle')} Fylunor Pro</span>
          <h3>Do more at once</h3>
          <p>Lift the limits on bulk actions and text extraction, save your own templates, and drop the banner.</p>
          <button class="btn btn-primary btn-sm" data-act="upgrade">See what's included</button>
        </div>
        ${backupNudge}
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
    if (this.searchResults) return this.searchResults.hits;
    if (this.filesFilter === 'trash') return [];
    return State.filesFor(this.filesFilter, this.openFolder, this.tagFilter);
  },

  /* Select and Find duplicates act on files, so they are not filters and do not
     sit in the filter row. Hidden while selecting — the selection bar owns the
     screen then — and while the trash is open, where neither applies. */
  filesActions() {
    if (this.selecting || this.filesFilter === 'trash' || !State.files.length) return '';
    return `
      <button class="btn btn-ghost btn-sm" data-act="sel-start">${icon('i-check')} Select</button>
      <button class="btn btn-ghost btn-sm" data-act="find-dupes">${icon('i-compare')} Find duplicates</button>`;
  },

  renderFilesTab() {
    const sr = this.searchResults;
    $('#files-actions').innerHTML = this.filesActions();

    /* Search results and the trash are both whole-workspace views, so neither
       shows the folder strip or the type filters — they would be lying about
       what is being listed. */
    if (sr) return this.renderSearchResults(sr);
    if (this.filesFilter === 'trash') return this.renderTrash();

    const folder = this.openFolder ? State.folderById(this.openFolder) : null;

    $('#files-filters').innerHTML = FILE_FILTERS.map(f => {
      const count = f.id === 'trash' ? State.trash.length : null;
      if (f.id === 'trash' && !count) return '';          // no empty trash tab
      return `<button class="${f.id === this.filesFilter ? 'on' : ''}" data-act="files-filter" data-id="${f.id}">
        ${f.id === 'trash' ? icon('i-erase') : ''}${f.label}${count ? ` (${count})` : ''}</button>`;
    }).join('');

    // Folders and tags are navigation. Changing where you are mid-selection
    // would silently change what the actions apply to, so they step aside.
    $('#files-folders').innerHTML = this.selecting
      ? ''
      : (folder ? this.folderHeader(folder) : this.folderStrip()) + this.tagStrip();

    const list = State.filesFor(this.filesFilter, this.openFolder, this.tagFilter);
    $('#files-grid').innerHTML = list.length
      ? list.map(f => this.fileCard(f, true)).join('')
      : `<p class="tiny" style="padding:var(--s6) 0">${esc(this.emptyReason(folder))}</p>`;

    this.renderSelectionBar();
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

    bar.hidden = false;
    bar.innerHTML = `
      <div class="selbar-head">
        <button class="btn btn-quiet btn-sm" data-act="sel-cancel">Cancel</button>
        <span class="selbar-count">${n} selected${over ? ` · Free does ${cap} at a time` : ''}</span>
        <button class="btn btn-quiet btn-sm" data-act="sel-all">${allSelected ? 'Select none' : 'Select all'}</button>
      </div>
      ${over ? `<button class="selbar-note" data-act="upgrade" data-id="batch">
          ${icon('i-sparkle')} Act on all ${n} with Pro</button>` : ''}
      <div class="selbar-acts">
        ${[
          ['sel-favourite', makeFavourite ? 'i-star-on' : 'i-star', makeFavourite ? 'Favourite' : 'Unfavourite'],
          ['sel-batch', 'i-tools', 'Process'],
          ['sel-bundle', 'i-merge', 'Bundle'],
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
  },

  /* Say which of the active constraints emptied the list, rather than one
     "nothing here" for every cause. */
  emptyReason(folder) {
    if (this.tagFilter) return `No ${this.filesFilter === 'all' ? '' : 'matching '}files tagged “${this.tagFilter}”${folder ? ' in this folder' : ''}.`;
    if (this.filesFilter === 'favourite') return 'No favourites yet. Tap the star on a file to add one.';
    if (folder) return 'This folder is empty. Use a file’s menu to move it here.';
    if (this.filesFilter !== 'all') return 'Nothing matches this filter.';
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
    $('#files-filters').innerHTML =
      `<button class="on" data-act="clear-search">Results for “${esc(sr.query)}” ✕</button>`;
    $('#files-folders').innerHTML = '';
    $('#files-grid').innerHTML = sr.hits.length
      ? sr.hits.map(f => this.fileCard(f, true)).join('')
      : `<p class="tiny" style="padding:var(--s6) 0">Nothing matched that search.</p>`;
    this.renderSelectionBar();
  },

  /* Folders are flat: a file is in one folder or in none. */
  folderStrip() {
    const folders = State.folders;
    const loose = State.filesIn(null).length;
    return `
      <div class="folder-strip">
        ${folders.map(d => `
          <button class="folder-card" data-act="folder-open" data-id="${d.id}">
            <span class="folder-glyph">${icon('i-files')}</span>
            <span class="folder-body">
              <span class="t">${esc(d.name)}</span>
              <span class="d">${d.count} file${d.count === 1 ? '' : 's'}</span>
            </span>
          </button>`).join('')}
        <button class="folder-card is-new" data-act="folder-new">
          <span class="folder-glyph">${icon('i-plus')}</span>
          <span class="folder-body"><span class="t">New folder</span></span>
        </button>
      </div>
      ${folders.length ? `<p class="tiny" style="margin:var(--s3) 0 0">Showing all ${State.files.length} files${loose < State.files.length ? `, including those inside folders` : ''}.</p>` : ''}`;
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
    $('#files-filters').innerHTML = `
      <button data-act="files-filter" data-id="all">${icon('i-chev')}Back to files</button>
      <button class="on" data-act="files-filter" data-id="trash">${icon('i-erase')}Trash (${list.length})</button>`;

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
    this.renderSelectionBar();
  },

  trashCard(f) {
    return `
      <article class="card file-card is-trashed">
        <div class="file-thumb">
          ${f.thumb ? `<img src="${f.thumb}" alt="" class="thumb-img">` : `<div class="lines"><i></i><i></i><i></i><i></i></div>`}
          <span class="type" data-t="${f.type}">${f.type}</span>
        </div>
        <div class="file-meta">
          <div class="name">${esc(f.name)}</div>
          <div class="sub">${icon('i-erase')} Deleted ${esc(f.deleted)}</div>
        </div>
        <div class="file-foot" style="gap:var(--s2)">
          <button class="btn btn-ghost btn-sm" data-act="trash-restore" data-id="${f.id}">Restore</button>
          <button class="btn btn-quiet btn-sm" data-act="trash-purge" data-id="${f.id}">Delete forever</button>
        </div>
      </article>`;
  },

  /* ---- tools tab ---- */
  renderToolsTab() {
    const cats = TOOL_CATEGORIES.filter(c => !State.data.hiddenCategories.includes(c.id));
    $('#tools-full').innerHTML = cats.map(c => `
      <section class="section" id="cat-${c.id}" style="margin-top:0;margin-bottom:var(--s7)">
        <div class="section-head"><h2>${c.label}</h2></div>
        <div class="tool-grid">
          ${c.tools.map(t => `
            <button class="tool${State.data.pinnedTools.includes(t.id) ? ' is-pinned' : ''}" data-act="tool" data-id="${t.id}">
              <span class="glyph">${icon(t.icon)}</span><span>${esc(t.label)}</span>
            </button>`).join('')}
        </div>
      </section>`).join('');
  },

  /* ---- profile tab ---- */
  renderProfileTab() {
    const u = State.user;
    const p = State.data.prefs;
    const name = State.firstName || 'Guest';
    const last = State.data.lastBackupAt
      ? `Last backup ${relativeDay(State.data.lastBackupAt)} at ${formatTime(State.data.lastBackupAt)}.`
      : 'No backup yet.';

    $('#profile-body').innerHTML = `
      <div class="card" style="padding:var(--s5);display:flex;gap:var(--s4);align-items:center">
        <div class="avatar" style="width:56px;height:56px;font-size:21px">${esc(name.charAt(0).toUpperCase())}</div>
        <div style="flex:1;min-width:0">
          <div style="font-weight:650">${esc(name)}</div>
          <div class="tiny">${u?.email ? esc(u.email) : 'Signed in as guest — files stay on this device'}</div>
        </div>
        ${State.isPro ? `<span class="chip" data-tone="pro">${icon('i-sparkle')} Pro</span>` : ''}
      </div>

      <section class="section">
        <div class="section-head"><h2>Backup</h2></div>
        <div class="card" style="padding:var(--s4) var(--s5)">
          <div class="opt-row">
            <div style="flex:1"><div class="t">Google Drive backup</div><div class="d">${esc(last)}</div></div>
            ${backupChip(State.data.backup)}
          </div>
          <div class="opt-row">
            <div style="flex:1"><div class="t">Back up now</div><div class="d">${State.pendingBackup()} file${State.pendingBackup() === 1 ? '' : 's'} waiting</div></div>
            <button class="btn btn-ghost btn-sm" data-act="backup-now">Run</button>
          </div>
          <div class="opt-row">
            <div style="flex:1"><div class="t">Restore from Drive</div><div class="d">Compares both copies first — nothing is overwritten silently</div></div>
            <button class="btn btn-ghost btn-sm" data-act="bk-restore">Check</button>
          </div>
          <div class="opt-row">
            <div style="flex:1"><div class="t">Backup settings</div><div class="d">Automatic backup, conditions and excluded folders</div></div>
            <button class="btn btn-ghost btn-sm" data-act="bk-settings">Open</button>
          </div>
          ${Auth.isLive ? '' : `
          <div class="opt-row">
            <div style="flex:1"><div class="t">Google sign-in not configured</div><div class="d">Running in demo mode — add an OAuth client ID</div></div>
            <button class="btn btn-ghost btn-sm" data-act="setup-google">How</button>
          </div>`}
        </div>
      </section>

      <section class="section">
        <div class="section-head"><h2>Appearance</h2></div>
        <div class="card" style="padding:var(--s4) var(--s5)">
          <div class="opt-row">
            <div style="flex:1"><div class="t">Theme</div><div class="d">Light or dark</div></div>
            <div class="seg">
              <button class="${p.theme === 'dark' ? 'on' : ''}" data-act="pref" data-k="theme" data-v="dark"
                      aria-pressed="${p.theme === 'dark'}">Dark</button>
              <button class="${p.theme === 'light' ? 'on' : ''}" data-act="pref" data-k="theme" data-v="light"
                      aria-pressed="${p.theme === 'light'}">Light</button>
            </div>
          </div>
          <div class="opt-row">
            <div style="flex:1"><div class="t">Spacing</div><div class="d">How much room between things</div></div>
            <div class="seg">
              <button class="${p.density === 'comfortable' ? 'on' : ''}" data-act="pref" data-k="density" data-v="comfortable"
                      aria-pressed="${p.density === 'comfortable'}">Comfort</button>
              <button class="${p.density === 'compact' ? 'on' : ''}" data-act="pref" data-k="density" data-v="compact"
                      aria-pressed="${p.density === 'compact'}">Compact</button>
            </div>
          </div>
        </div>
      </section>

      <section class="section">
        <div class="section-head"><h2>Accessibility</h2></div>
        <div class="card" style="padding:var(--s4) var(--s5)">
          <div class="opt-row">
            <div style="flex:1">
              <div class="t">Text size</div>
              <div class="d">Scales the whole app, on top of your device setting</div>
            </div>
            <div class="seg">
              ${[['normal', 'A'], ['large', 'A+'], ['larger', 'A++']].map(([v, label]) => `
                <button class="${p.textSize === v ? 'on' : ''}" data-act="pref" data-k="textSize" data-v="${v}"
                        aria-pressed="${p.textSize === v}" aria-label="Text size ${v}">${label}</button>`).join('')}
            </div>
          </div>
          <div class="opt-row">
            <div style="flex:1">
              <div class="t">High contrast</div>
              <div class="d">Full-strength text and visible borders everywhere</div>
            </div>
            <button class="switch${p.contrast === 'high' ? ' on' : ''}" data-act="toggle-contrast"
                    role="switch" aria-checked="${p.contrast === 'high'}" aria-label="High contrast"><i></i></button>
          </div>
          <div class="opt-row">
            <div style="flex:1">
              <div class="t">Reduced motion</div>
              <div class="d">Minimise animation throughout the app</div>
            </div>
            <button class="switch${p.motion === 'reduced' ? ' on' : ''}" data-act="toggle-motion"
                    role="switch" aria-checked="${p.motion === 'reduced'}" aria-label="Reduced motion"><i></i></button>
          </div>
          <p class="tiny" style="padding-top:var(--s3)">
            Fylunor follows your device's font size and reduce-motion settings on its own.
            These override them for this app only.
          </p>
        </div>
      </section>

      <section class="section">
        <div class="section-head"><h2>App</h2></div>
        <div class="card" style="padding:var(--s4) var(--s5)">
          <div class="opt-row">
            <div style="flex:1"><div class="t">Storage used</div><div class="d" id="storage-line">Measuring…</div></div>
            <button class="btn btn-ghost btn-sm" data-act="storage-info">Details</button>
          </div>
          <div class="opt-row">
            <div style="flex:1">
              <div class="t">Vault</div>
              <div class="d">${!Vault.supported
                ? 'Needs a secure connection (https or localhost)'
                : !Vault.isConfigured
                  ? 'Encrypt sensitive files with a passphrase'
                  : `${State.data.vaultCount || 0} file${State.data.vaultCount === 1 ? '' : 's'} · ${Vault.isLocked ? 'locked' : 'unlocked'}`}</div>
            </div>
            <button class="btn btn-ghost btn-sm" data-act="vault">${icon('i-lock')} Open</button>
          </div>
          <div class="opt-row">
            <div style="flex:1"><div class="t">Workflows</div><div class="d">Save a sequence of steps and run it over a file</div></div>
            <button class="btn btn-ghost btn-sm" data-act="workflows">Open</button>
          </div>
          <div class="opt-row">
            <div style="flex:1"><div class="t">Brand Kit</div><div class="d">Business details, logo and colour for invoices and resumes</div></div>
            <button class="btn btn-ghost btn-sm" data-act="brand-list">Open</button>
          </div>
          <div class="opt-row">
            <div style="flex:1"><div class="t">Activity & Undo</div><div class="d">What has happened to your files, and a way back</div></div>
            <button class="btn btn-ghost btn-sm" data-act="activity">Open</button>
          </div>
          <div class="opt-row">
            <div style="flex:1"><div class="t">Checklists</div><div class="d">What a submission needs, and what is still missing</div></div>
            <button class="btn btn-ghost btn-sm" data-act="checklists">Open</button>
          </div>
          <div class="opt-row">
            <div style="flex:1"><div class="t">Projects</div><div class="d">Group the files, checklists and deadlines for one submission</div></div>
            <button class="btn btn-ghost btn-sm" data-act="projects">Open</button>
          </div>
          <div class="opt-row">
            <div style="flex:1"><div class="t">Auto filing</div><div class="d">File documents as they arrive — move, rename, tag or star</div></div>
            <button class="btn btn-ghost btn-sm" data-act="auto-filing">Open</button>
          </div>
          <div class="opt-row">
            <div style="flex:1"><div class="t">Customise quick access</div><div class="d">Pin tools, reorder actions, hide categories</div></div>
            <button class="btn btn-ghost btn-sm" data-act="customise">Open</button>
          </div>
          <div class="opt-row">
            <div style="flex:1"><div class="t">Show onboarding again</div><div class="d">Replay the five intro screens</div></div>
            <button class="btn btn-ghost btn-sm" data-act="replay-onboarding">Replay</button>
          </div>
        </div>
      </section>

      <section class="section">
        <div class="section-head"><h2>Account</h2></div>
        <div class="card" style="padding:var(--s4) var(--s5)">
          <div class="opt-row">
            <div style="flex:1">
              <div class="t">Plan</div>
              <div class="d">${State.isPro
                ? 'Fylunor Pro — no ads, no limits'
                : `Free — one banner outside the editors, up to ${FREE_LIMITS.batchFiles} files per bulk action`}</div>
            </div>
            <button class="btn btn-ghost btn-sm" data-act="pro-settings">${State.isPro ? 'Manage' : 'Compare'}</button>
          </div>
          <div class="opt-row">
            <div style="flex:1"><div class="t">Sign out</div><div class="d">Local files stay on this device</div></div>
            <button class="btn btn-ghost btn-sm" data-act="signout">Sign out</button>
          </div>
        </div>
        <p class="tiny" style="margin-top:var(--s4);text-align:center">Fylunor ${esc(FYLUNOR_CONFIG.version)}</p>
      </section>`;

    this.renderStorageLine();
  },

  /* Real numbers from the browser, not an estimate we invented. The quota is
     the browser's, so it is reported as "of about X" rather than as a promise. */
  async renderStorageLine() {
    const line = $('#storage-line');
    if (!line) return;
    const files = State.files.length + State.trash.length;
    const own = [...State.files, ...State.trash].reduce((n, f) => n + (f.size || 0), 0);
    let quota = '';
    try {
      const est = await navigator.storage?.estimate?.();
      if (est?.quota) quota = ` of about ${humanSize(est.quota)} available`;
    } catch { /* not supported — the file total still stands */ }
    if (!$('#storage-line')) return;                    // tab re-rendered meanwhile
    $('#storage-line').textContent =
      `${humanSize(own) === '—' ? '0 B' : humanSize(own)} across ${files} file${files === 1 ? '' : 's'}${quota}`;
  }
};

/* =========================================================
   SHEETS
   ========================================================= */
const Sheets = {
  create() {
    Sheet.open(`
      <h2 id="sheet-title">Create</h2>
      <p class="sheet-sub">Start something new, or pick up a template.</p>
      <div class="create-grid">
        ${CREATE_OPTIONS.map((o, i) => `
          <button class="create-item" style="animation-delay:${i * 22}ms" data-act="create-item" data-id="${o.id}">
            <span class="glyph">${icon(o.icon)}</span><span>${esc(o.label)}</span>
          </button>`).join('')}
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


  async templates() {
    let mine = [];
    try { mine = await Storage.listTemplates(); } catch { /* storage unavailable */ }

    const groups = [...new Set(TEMPLATE_LIBRARY.map(t => t.group))];
    const row = (act, id, ic, label, detail, extra = '') => `
      <button class="rec" data-act="${act}" data-id="${esc(id)}">
        <span class="glyph">${icon(ic)}</span>
        <span class="rec-body"><span class="t">${esc(label)}</span><span class="d">${esc(detail)}</span></span>
        ${extra || `<span class="go">${icon('i-chev')}</span>`}
      </button>`;

    Sheet.open(`
      <h2 id="sheet-title">Templates</h2>
      <p class="sheet-sub">Each one opens straight into the editor with real starting content.</p>

      ${mine.length ? `
        <div class="section" style="margin-top:var(--s5)">
          <div class="section-head"><h2 style="font-size:var(--fs-h3)">Your templates</h2></div>
          ${mine.map(t => `
            <div class="tpl-row">
              ${row('template-use', 'own:' + t.id, t.kind === 'sheet' ? 'i-sheet' : 'i-doc', t.name,
                    t.detail || `Saved ${relativeTime(t.updatedAt || t.createdAt)}`, '<span></span>')}
              <button class="icon-btn" data-act="tpl-menu" data-id="${esc(t.id)}"
                      aria-label="Options for template ${esc(t.name)}">${icon('i-settings')}</button>
            </div>`).join('')}
          <button class="btn btn-ghost btn-sm" style="margin-top:var(--s3)" data-act="tpl-list">Manage your templates</button>
        </div>` : ''}

      ${groups.map(g => `
        <div class="section" style="margin-top:var(--s5)">
          <div class="section-head"><h2 style="font-size:var(--fs-h3)">${esc(g)}</h2></div>
          ${TEMPLATE_LIBRARY.filter(t => t.group === g)
            .map(t => row('template-use', t.id, t.icon, t.label, t.detail)).join('')}
        </div>`).join('')}

      <p class="tiny" style="margin-top:var(--s5)">
        To add your own, open a document or spreadsheet's menu and choose Save as template${mine.length ? '' : ', or import one'}.</p>
      ${mine.length ? '' : '<button class="btn btn-ghost" style="margin-top:var(--s3)" data-act="tpl-import">Import a template file</button>'}`);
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
    Sheet.open(`
      <div class="perm">
        <div class="perm-top">
          <span class="glyph">${icon(p.icon)}</span>
          <h2 id="sheet-title">${esc(p.title)}</h2>
        </div>
        <div class="perm-rows">
          <div class="perm-row"><span class="glyph">${icon('i-check')}</span><div><div class="t">Why it's needed</div><div class="d">${esc(p.why)}</div></div></div>
          <div class="perm-row"><span class="glyph">${icon('i-shield')}</span><div><div class="t">What Fylunor accesses</div><div class="d">${esc(p.access)}</div></div></div>
          <div class="perm-row"><span class="glyph">${icon('i-warn')}</span><div><div class="t">If you decline</div><div class="d">${esc(p.decline)}</div></div></div>
          <div class="perm-row"><span class="glyph">${icon('i-settings')}</span><div><div class="t">Changing it later</div><div class="d">${esc(p.later)}</div></div></div>
        </div>
        <div class="perm-actions">
          <button class="btn btn-primary" data-act="perm-allow" data-id="${key}">Allow</button>
          <button class="btn btn-quiet" data-act="perm-deny">Not now</button>
        </div>
      </div>`);
  },

  importFrom() {
    const sources = [
      { id: 'device', label: 'This device', icon: 'i-files' },
      { id: 'camera', label: 'Camera', icon: 'i-camera' },
      { id: 'downloads', label: 'Downloads', icon: 'i-import' },
      { id: 'drive', label: 'Google Drive', icon: 'i-drive' },
      { id: 'share', label: 'Share menu', icon: 'i-convert' },
      { id: 'clipboard', label: 'Clipboard', icon: 'i-organise' }
    ];
    Sheet.open(`
      <h2 id="sheet-title">Import from</h2>
      <p class="sheet-sub">Fylunor asks for access only when you pick a source.</p>
      <div class="create-grid">
        ${sources.map(s => `
          <button class="create-item" data-act="import-src" data-id="${s.id}">
            <span class="glyph">${icon(s.icon)}</span><span>${esc(s.label)}</span>
          </button>`).join('')}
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
              <span class="glyph">${icon(t.icon)}</span><span>${esc(t.label)}</span>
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

  backupInfo() {
    const s = State.data.backup;
    const last = State.data.lastBackupAt
      ? `Last backup ${relativeDay(State.data.lastBackupAt)} at ${formatTime(State.data.lastBackupAt)}.`
      : 'Nothing has been backed up yet.';
    Sheet.open(`
      <h2 id="sheet-title">Backup status</h2>
      <p class="sheet-sub">${esc(last)}</p>
      <div class="card" style="margin-top:var(--s5);padding:var(--s4) var(--s5)">
        ${Object.entries(BACKUP_STATUS).map(([k, v]) => `
          <div class="opt-row">
            <span class="chip" data-tone="${v.tone}"><span class="dot"></span>${v.label}</span>
            <div style="flex:1"></div>
            ${k === s ? `<span class="tiny" style="color:var(--accent)">Current</span>` : `<button class="btn btn-quiet btn-sm" data-act="set-backup" data-id="${k}">Preview</button>`}
          </div>`).join('')}
      </div>
      <p class="tiny" style="margin-top:var(--s4)">Backup writes to a Fylunor folder in your own Google Drive. Sensitive folders can be excluded.</p>
      <button class="btn btn-primary" style="margin-top:var(--s5)" data-act="close-sheet">Done</button>`);
  },

  legal(kind) {
    const copy = {
      terms:   ['Terms of Service', 'The full terms will ship with the first release. In short: you keep ownership of everything you create in Fylunor.'],
      /* Two claims, kept apart on purpose.
         Documents: never sent to us, full stop.
         Everything else: named exactly, because it is no longer nothing. The
         entitlement server is live, so signing in with Google sends a token off
         the device — that happens today, before anyone has subscribed, and a
         policy that omitted it would be true only in the narrow sense.
         What it does NOT say is that anything is stored on sign-in, because
         nothing is: a read writes no row. Storage begins at purchase.
         See docs/BILLING.md. */
      privacy: ['Privacy Policy',
        'Your documents stay on your device unless you turn on backup, and backup writes only to ' +
        'your own Google Drive — never to a Fylunor server. Scanning, OCR and every PDF tool run ' +
        'on your device, so Fylunor holds no copy of your files.\n\n' +
        'One thing does leave the device. When you sign in with Google, Fylunor asks its ' +
        'subscription server whether you have Pro. That check sends your Google sign-in token, and ' +
        'the server uses it only to ask Google which account it belongs to. Nothing about you is ' +
        'recorded unless you subscribe. If you do, it keeps three things: your Google account ' +
        'identifier, your email address, and your subscription status. It has nowhere to put a ' +
        'document even by accident.'],
      backup:  ['Backup and privacy', 'Fylunor never stores your documents on a Fylunor server. Choose exactly which folders sync, and exclude anything sensitive.']
    }[kind];
    if (!copy) return;
    Sheet.open(`
      <h2 id="sheet-title">${copy[0]}</h2>
      <p class="sheet-sub" style="line-height:1.6;margin-top:var(--s3);white-space:pre-line">${copy[1]}</p><!-- pre-line, not normal: the privacy text is two paragraphs and the break
           between them collapsed to a space, running it into one block. pre-line
           honours the newlines while still collapsing ordinary wrapping space. -->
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
        <button class="btn btn-primary" data-act="toggle-plan">Turn Pro on</button>
        <button class="btn btn-quiet" data-act="close-sheet">Not now</button>
      </div>
      <p class="tiny" style="margin-top:var(--s4);text-align:center">
        There is nothing to buy yet — payment is not built. This switch is local
        to this device and costs nothing.
      </p>`);
  }
};
