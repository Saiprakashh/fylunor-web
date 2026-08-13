/* Fylunor — static content: onboarding, tools, sample files, recommendations */

const ONBOARDING = [
  {
    art: 'workspace',
    title: 'Everything in one workspace',
    body: 'Documents, scans, PDFs and images live together — no jumping between five different apps.',
    points: ['Create documents', 'Edit files', 'Scan papers', 'Convert formats', 'Manage PDFs', 'Work with images']
  },
  {
    art: 'pdftools',
    title: 'Scan and convert',
    body: 'Turn paper into clean, searchable files — and move between formats without uploading anything.',
    points: ['Edge detection', 'Perspective correction', 'OCR', 'Searchable PDFs', 'Image conversion', 'File conversion']
  },
  {
    art: 'scan',
    title: 'Organise everything',
    body: 'Folders, tags and one search that looks inside your documents, not just at their names.',
    points: ['Folders', 'Tags', 'Favourites', 'Recent files', 'Universal search', 'Secure storage']
  },
  {
    art: 'drive',
    title: 'Your files, your Drive',
    body: 'Backup goes to your own Google Drive. Your documents are never stored on a Fylunor server.',
    points: ['Save locally', 'Back up to your Drive', 'Restore on a new device', 'Choose synced folders']
  },
  {
    /* "Your documents are never sent to us" rather than "nothing leaves the
       device". That server now exists, so the second would already be false —
       signing in sends a token to it. The first is still exactly true, and
       onboarding is the wrong place for the detail: the full account of what
       the subscription check sends is in the privacy policy (screens.js), which
       is where someone goes when they want it. */
    art: 'privacy',
    title: 'Privacy and control',
    body: 'You own your files. Scanning, OCR and every tool run on your device, and your documents are never sent to us.',
    points: ['You own your files', 'Your documents are never sent to us', 'Exclude sensitive folders', 'Biometric protection']
  }
];

const PRIMARY_ACTIONS = [
  { id: 'create', label: 'Create', icon: 'i-doc',    variant: 'create' },
  { id: 'scan',   label: 'Scan',   icon: 'i-scan',   variant: 'scan'   },
  { id: 'import', label: 'Import', icon: 'i-import', variant: 'import' },
  { id: 'convert', label: 'Convert', icon: 'i-convert', variant: 'convert' }
];

const CREATE_OPTIONS = [
  { id: 'document',     label: 'Document',     icon: 'i-doc' },
  { id: 'spreadsheet',  label: 'Spreadsheet',  icon: 'i-sheet' },
  { id: 'presentation', label: 'Presentation', icon: 'i-deck' },
  { id: 'pdf',          label: 'PDF',          icon: 'i-pdf' },
  { id: 'scan',         label: 'Scan',         icon: 'i-scan' },
  { id: 'image',        label: 'Image',        icon: 'i-image' },
  { id: 'form',         label: 'Form',         icon: 'i-form' },
  { id: 'invoice',      label: 'Invoice',      icon: 'i-invoice' },
  { id: 'resume',       label: 'Resume',       icon: 'i-resume' },
  { id: 'template',     label: 'From template', icon: 'i-template' }
];

const TOOL_CATEGORIES = [
  {
    id: 'documents', label: 'Documents', icon: 'i-doc',
    tools: [
      { id: 'doc-new',   label: 'Create document', icon: 'i-doc' },
      { id: 'doc-edit',  label: 'Edit document',   icon: 'i-write' },
      { id: 'deck-new',    label: 'Presentation',  icon: 'i-deck' },
      { id: 'form-new',    label: 'Form',          icon: 'i-form' },
      { id: 'invoice-new', label: 'Invoice',       icon: 'i-invoice' },
      { id: 'resume',      label: 'Resume',        icon: 'i-resume' },
      { id: 'letter',    label: 'Letter',          icon: 'i-form' },
      { id: 'report',    label: 'Report',          icon: 'i-summarise' },
      { id: 'templates', label: 'Templates',       icon: 'i-template' }
    ]
  },
  {
    id: 'pdf', label: 'PDF', icon: 'i-pdf',
    tools: [
      { id: 'pdf-merge',    label: 'Merge',    icon: 'i-merge' },
      { id: 'pdf-split',    label: 'Split',    icon: 'i-split' },
      { id: 'pdf-compress', label: 'Compress', icon: 'i-compress' },
      { id: 'pdf-convert',  label: 'Convert',  icon: 'i-convert' },
      { id: 'pdf-export',   label: 'Export',   icon: 'i-share' },
      { id: 'portal',       label: 'Portal',   icon: 'i-check' },
      { id: 'privacy',      label: 'Privacy Share', icon: 'i-shield' },
      { id: 'pdf-sign',     label: 'Sign',     icon: 'i-sign' },
      { id: 'pdf-protect',  label: 'Protect',  icon: 'i-lock' },
      { id: 'pdf-organise', label: 'Organise', icon: 'i-organise' }
    ]
  },
  {
    id: 'images', label: 'Images', icon: 'i-image',
    tools: [
      { id: 'img-resize',   label: 'Resize',            icon: 'i-resize' },
      { id: 'img-compress', label: 'Compress',          icon: 'i-compress' },
      { id: 'img-convert',  label: 'Convert',           icon: 'i-convert' },
      { id: 'img-bg',       label: 'Remove background', icon: 'i-erase' },
      { id: 'img-pdf',      label: 'Image to PDF',      icon: 'i-pdf' },
      { id: 'img-passport', label: 'Passport photo',    icon: 'i-id' }
    ]
  },
  {
    id: 'scanner', label: 'Scanner', icon: 'i-scan',
    tools: [
      { id: 'scan-doc',     label: 'Document scan', icon: 'i-scan' },
      { id: 'scan-receipt', label: 'Receipt',       icon: 'i-receipt' },
      { id: 'scan-id',      label: 'ID card',       icon: 'i-id' },
      { id: 'scan-book',    label: 'Book',          icon: 'i-book' },
      { id: 'scan-board',   label: 'Whiteboard',    icon: 'i-board' },
      { id: 'scan-ocr',     label: 'OCR',           icon: 'i-ocr' }
    ]
  },
  {
    id: 'sheets', label: 'Spreadsheets', icon: 'i-sheet',
    tools: [
      { id: 'sheet-new',     label: 'Create sheet',   icon: 'i-sheet' },
      { id: 'sheet-csv',     label: 'Import CSV',     icon: 'i-csv' },
      { id: 'sheet-expense', label: 'Expense tracker', icon: 'i-receipt' },
      { id: 'sheet-budget',  label: 'Budget',         icon: 'i-budget' },
      { id: 'sheet-charts',  label: 'Charts',         icon: 'i-chart' }
    ]
  }
];

/* =========================================================
   Template library
   Every entry opens a real editor with real starting content — there are no
   "coming soon" tiles here. `kind` decides which editor, so a spreadsheet
   template is CSV and a document template is HTML.
   ========================================================= */
const TEMPLATE_LIBRARY = [
  /* ---- documents ---- */
  {
    id: 'resume', kind: 'doc', group: 'Documents', icon: 'i-resume',
    label: 'Resume', detail: 'Experience, education and skills',
    name: 'Resume',
    content: `<h1>Your Name</h1><p>City · email · phone</p><h2>Experience</h2><ul><li>Role — Company (year–year)</li></ul><h2>Education</h2><ul><li>Qualification — Institution</li></ul><h2>Skills</h2><p>Skill, skill, skill</p>`
  },
  {
    id: 'cover-letter', kind: 'doc', group: 'Documents', icon: 'i-write',
    label: 'Cover letter', detail: 'Application letter for a role',
    name: 'Cover letter',
    content: `<p>Your name<br>City · email · phone</p><p>Date</p><p>Hiring manager<br>Company</p><p>Dear …,</p><p>I am writing to apply for the role of … . </p><p>&nbsp;</p><p>Thank you for your time.</p><p>Yours sincerely,<br>Your name</p>`
  },
  {
    id: 'letter', kind: 'doc', group: 'Documents', icon: 'i-form',
    label: 'Letter', detail: 'Formal letter with address block',
    name: 'Letter',
    content: `<p>Date</p><p>Recipient name<br>Address</p><p>Dear …,</p><p>&nbsp;</p><p>Yours sincerely,<br>Your name</p>`
  },
  {
    id: 'report', kind: 'doc', group: 'Documents', icon: 'i-summarise',
    label: 'Report', detail: 'Summary, findings, recommendation',
    name: 'Report',
    content: `<h1>Report title</h1><h2>Summary</h2><p>&nbsp;</p><h2>Findings</h2><p>&nbsp;</p><h2>Recommendation</h2><p>&nbsp;</p>`
  },
  {
    id: 'meeting-notes', kind: 'doc', group: 'Documents', icon: 'i-board',
    label: 'Meeting notes', detail: 'Attendees, decisions, actions',
    name: 'Meeting notes',
    content: `<h1>Meeting notes</h1><p><strong>Date</strong> — · <strong>Present</strong> —</p><h2>Agenda</h2><ul><li>Item</li></ul><h2>Decisions</h2><ul><li>Decision</li></ul><h2>Actions</h2><ul><li>Who — what — by when</li></ul>`
  },
  {
    id: 'project-brief', kind: 'doc', group: 'Documents', icon: 'i-organise',
    label: 'Project brief', detail: 'Goal, scope, milestones, risks',
    name: 'Project brief',
    content: `<h1>Project brief</h1><h2>Goal</h2><p>&nbsp;</p><h2>In scope</h2><ul><li>&nbsp;</li></ul><h2>Out of scope</h2><ul><li>&nbsp;</li></ul><h2>Milestones</h2><ul><li>Date — milestone</li></ul><h2>Risks</h2><ul><li>&nbsp;</li></ul>`
  },
  {
    id: 'invoice', kind: 'doc', group: 'Documents', icon: 'i-invoice',
    label: 'Invoice', detail: 'Bill-to, line items and total',
    name: 'Invoice',
    content: `<h1>Invoice</h1><p><strong>Invoice #</strong> 001 · <strong>Date</strong> —</p><h2>Bill to</h2><p>&nbsp;</p><h2>Items</h2><ul><li>Description — amount</li></ul><h2>Total</h2><p>&nbsp;</p>`
  },
  {
    id: 'checklist', kind: 'doc', group: 'Documents', icon: 'i-check',
    label: 'Checklist', detail: 'Simple list to work through',
    name: 'Checklist',
    content: `<h1>Checklist</h1><ul><li>☐ First item</li><li>☐ Second item</li><li>☐ Third item</li></ul>`
  },
  {
    id: 'form', kind: 'doc', group: 'Documents', icon: 'i-form',
    label: 'Form', detail: 'Printable fields to fill in by hand',
    name: 'Form',
    content: `<h1>Form title</h1><p>Name: ______________________</p><p>Date: ______________________</p><p>Details: ___________________</p>`
  },
  {
    id: 'presentation', kind: 'doc', group: 'Documents', icon: 'i-deck',
    label: 'Presentation outline', detail: 'Slide-by-slide plan as a document',
    name: 'Presentation outline',
    content: `<h1>Title slide</h1><h2>Slide 1</h2><ul><li>Point</li></ul><h2>Slide 2</h2><ul><li>Point</li></ul>`
  },

  /* ---- spreadsheets ---- */
  {
    id: 'expense', kind: 'sheet', group: 'Spreadsheets', icon: 'i-receipt',
    label: 'Expense tracker', detail: 'Dated spending with a running total',
    name: 'Expense tracker',
    content: 'Date,Description,Category,Amount\r\n,,,\r\n,,,\r\n,,,\r\nTotal,,,=SUM(D2:D50)'
  },
  {
    id: 'budget', kind: 'sheet', group: 'Spreadsheets', icon: 'i-budget',
    label: 'Budget', detail: 'Planned against actual, by category',
    name: 'Budget',
    content: 'Category,Planned,Actual,Difference\r\nRent,,,=B2-C2\r\nFood,,,=B3-C3\r\nTransport,,,=B4-C4\r\nTotal,=SUM(B2:B20),=SUM(C2:C20),=B5-C5'
  },
  {
    id: 'invoice-log', kind: 'sheet', group: 'Spreadsheets', icon: 'i-invoice',
    label: 'Invoice log', detail: 'What you billed and what is unpaid',
    name: 'Invoice log',
    content: 'Invoice,Client,Issued,Due,Amount,Paid\r\n001,,,,,\r\n002,,,,,\r\nTotal,,,,=SUM(E2:E50),=SUM(F2:F50)'
  },
  {
    id: 'timesheet', kind: 'sheet', group: 'Spreadsheets', icon: 'i-clock',
    label: 'Timesheet', detail: 'Hours per day with a weekly total',
    name: 'Timesheet',
    content: 'Date,Project,Task,Hours\r\n,,,\r\n,,,\r\n,,,\r\n,,,\r\n,,,\r\nTotal,,,=SUM(D2:D50)'
  },
  {
    id: 'inventory', kind: 'sheet', group: 'Spreadsheets', icon: 'i-organise',
    label: 'Inventory', detail: 'Stock count and value per item',
    name: 'Inventory',
    content: 'Item,Location,Quantity,Unit price,Value\r\n,,,,=C2*D2\r\n,,,,=C3*D3\r\n,,,,=C4*D4\r\nTotal,,=SUM(C2:C50),,=SUM(E2:E50)'
  }
];

/* Flat lookup kept for the create sheet and the tool routes, which address
   templates by id and only need the seed. */
const TEMPLATES = Object.fromEntries(
  TEMPLATE_LIBRARY.map(t => [t.id, { name: t.name, content: t.content }])
);

/* =========================================================
   Free / Pro
   One list, one gate. Every entry is a capability that EXISTS in Free form —
   Pro lifts a limit rather than unlocking a feature that would otherwise be a
   dead button. Anything not built yet is deliberately absent from this list.
   ========================================================= */
const FREE_LIMITS = {
  versions: 3,        // revisions kept per file
  ocrPages: 3,        // pages read per run
  batchFiles: 3,      // files a single bulk action may touch
  workflows: 1,       // saved workflows kept
  projects: 1,        // project workspaces kept
  rules: 1            // auto-filing rules kept
};

/* Every Pro capability, in one place.
 *
 * `free` and `pro` are what each plan actually does — the comparison screen
 * reads them rather than repeating the numbers, so a limit can only be changed
 * in FREE_LIMITS. `where` is how someone finds the thing once they have it,
 * because a feature nobody can locate may as well not be built. */
const PRO_FEATURES = {
  'batch': {
    label: 'Bulk actions on more than ' + FREE_LIMITS.batchFiles + ' files',
    detail: `Free handles up to ${FREE_LIMITS.batchFiles} files at a time. Pro has no limit.`,
    where: 'Files → Select → Process',
    free: `${FREE_LIMITS.batchFiles} files at a time`, pro: 'No limit'
  },
  'ocr-long': {
    label: 'Reading more than ' + FREE_LIMITS.ocrPages + ' pages at once',
    detail: `Free reads the first ${FREE_LIMITS.ocrPages} pages of a document. Pro reads all of them.`,
    where: 'A scan or image → Extract',
    free: `First ${FREE_LIMITS.ocrPages} pages`, pro: 'Every page'
  },
  'templates-own': {
    label: 'Saving your own templates',
    detail: 'The built-in templates are free for everyone. Saving your own is Pro.',
    where: 'A document → Save as template',
    free: 'Built-in templates', pro: 'Save your own too'
  },
  'workflows': {
    label: 'More than ' + FREE_LIMITS.workflows + ' saved workflow',
    detail: `Free keeps ${FREE_LIMITS.workflows}. Pro saves as many as you like — running them is free either way.`,
    where: 'Settings → Workflows',
    free: `${FREE_LIMITS.workflows} saved`, pro: 'As many as you like'
  },
  'export-centre': {
    label: 'The Export Centre',
    detail: 'Presets for upload portals, print, grayscale scans and page images, plus page ranges, watermarks and metadata removal in one pass.',
    where: 'Tools → PDF → Export',
    free: 'Download and share', pro: 'Presets and full settings'
  },
  'signatures-pro': {
    label: 'Several signatures, and signing in bulk',
    detail: 'Free keeps one signature and places it by hand. Pro saves as many as you like under names, remembers where they go, and signs a whole selection at once.'
  },
  'ocr-review': {
    label: 'Reviewing and correcting recognised text',
    detail: 'Shows the page with the words Tesseract was unsure of marked, so they can be read against the original and fixed before the text is trusted.'
  },
  'cleanup': {
    label: 'Scanner cleanup',
    detail: 'Straightens a photographed page, trims the desk around it and evens out the lighting so the paper comes out white.'
  },
  'redact': {
    label: 'Permanent redaction',
    detail: 'Removes words from a PDF outright rather than covering them, and checks the result before handing it back.',
    where: 'A PDF → Redact',
    free: '—', pro: 'Remove and verify'
  },
  'checklists': {
    label: 'Document checklists',
    detail: 'A list of what a submission needs, with each document either attached or still missing — and progress that counts only what is actually required.'
  },
  'projects': {
    label: 'More than ' + FREE_LIMITS.projects + ' project workspace',
    detail: `Free keeps ${FREE_LIMITS.projects}. Pro keeps as many as you like — a project groups files, checklists, tasks and a deadline without moving or changing anything.`,
    where: 'Settings → Projects',
    free: `${FREE_LIMITS.projects} project`, pro: 'As many as you like'
  },
  'auto-filing': {
    label: 'More than ' + FREE_LIMITS.rules + ' filing rule',
    detail: `Free keeps ${FREE_LIMITS.rules}. Pro keeps as many as you like — a rule files documents as they arrive, and every change it makes is undoable from Activity.`,
    where: 'Settings → Auto filing',
    free: `${FREE_LIMITS.rules} rule`, pro: 'As many as you like'
  },
  'bundle': {
    label: 'Document Bundle',
    detail: 'Combine several documents into one submission — cover page, section dividers, a contents page that says which page each document starts on, and page numbers. Or a zip of numbered files.'
  },
  'privacy-share': {
    label: 'Privacy Share',
    detail: 'Prepare a copy that is safe to send to one person — information permanently removed, metadata stripped, watermarked for the recipient, flattened and password protected. The original is never changed.'
  },
  'portal': {
    label: 'Portal Submission',
    detail: 'Check a file against what an upload form requires — size, format, dimensions, pages, password — and fix what can be fixed, then check the result again.'
  },
  'brand-kit': {
    label: 'The Brand Kit',
    detail: 'Your business details, payment terms, logo and colour, saved once and stamped onto invoices and resumes instead of retyped.',
    where: 'Settings → Brand Kit',
    free: 'Type them each time', pro: 'Saved and stamped on'
  },
  'print-layout': {
    label: 'Print layout options',
    detail: 'Printing a file as it stands is free. Pro adds page ranges, several pages per sheet, paper size and orientation.',
    where: 'A file → Print',
    free: 'Print as it is', pro: 'Ranges, N-up, paper'
  },
  'cleaner': {
    label: 'The storage deep clean',
    detail: 'A full accounting of where the space went — trash, version history and data stranded by files that no longer exist — with one-tap reclaim. Finding duplicates is free for everyone.',
    where: 'Settings → Storage → Deep clean',
    free: 'Duplicate scan', pro: 'Full survey and reclaim'
  },
  'versions': {
    label: 'Keeping more than ' + FREE_LIMITS.versions + ' versions of a file',
    detail: `Free keeps the last ${FREE_LIMITS.versions} revisions of every file. Pro keeps up to ${VERSION_CAP_PRO}, and pinned versions are kept regardless on either plan.`,
    where: 'A file → History',
    free: `${FREE_LIMITS.versions} kept`, pro: `${VERSION_CAP_PRO} kept`
  },
  'target-size': {
    label: 'Compressing to fit a size limit',
    detail: 'Free has three quality presets. Pro takes a maximum size — 1 MB, 2 MB, anything — and finds the best quality that fits under it.',
    where: 'A PDF → Compress',
    free: 'Three presets', pro: 'Name a maximum size'
  },
  'no-ads': {
    label: 'No advertisements',
    detail: 'Free shows one banner outside the editors. Pro shows none.',
    where: 'Everywhere',
    free: 'One banner', pro: 'None'
  }
};

/* What an expiring subscription does and does not touch (§12). Kept as data so
   the same list drives the warning shown BEFORE switching and the explanation
   offered afterwards — they cannot drift into disagreeing. */
const PRO_EXPIRY = {
  keeps: [
    'Every file, readable and exportable as always',
    'Vault files — the Vault is free and stays free',
    'Templates, brand profiles and workflows you made, still usable',
    'Pinned versions, however many there are',
    'Manual backup to your Drive'
  ],
  stops: [
    'Automatic backup runs on its own',
    'Keeping more than ' + FREE_LIMITS.versions + ' unpinned versions — older ones drop off as you save',
    'Bulk actions above ' + FREE_LIMITS.batchFiles + ' files at a time',
    'Saving more than ' + FREE_LIMITS.workflows + ' workflow',
    'Ad-free browsing'
  ]
};

/* The Vault is deliberately NOT in this list, and must not be added to it.
   Gating encryption behind payment would leave the people who do not pay with
   their most sensitive documents unprotected — not a trade worth making for a
   subscription. Settled decision, 2026-08-06; see §16 of docs/DESIGN.md. */

/* Tools surfaced on the dashboard by default — the full list lives in the Tools tab */
const POPULAR_TOOL_IDS = ['scan-doc', 'pdf-merge', 'scan-ocr', 'img-pdf', 'pdf-compress', 'pdf-sign', 'pdf-protect', 'sheet-expense'];

/* Filters describe what Fylunor can actually tell you about a file today.
   Workflow states the app does not yet track (pending signature, failed
   conversion) are deliberately absent rather than shown always-empty. */
const FILE_FILTERS = [
  { id: 'all',       label: 'All' },
  { id: 'favourite', label: 'Favourites' },
  { id: 'recent',  label: 'Recently edited' },
  { id: 'doc',     label: 'Documents' },
  { id: 'sheet',   label: 'Sheets' },
  { id: 'pdf',     label: 'PDFs' },
  { id: 'scan',    label: 'Scans' },
  { id: 'image',   label: 'Images' },
  { id: 'deck',    label: 'Presentations' },
  { id: 'form',    label: 'Forms' },
  { id: 'invoice', label: 'Invoices' },
  { id: 'resume',  label: 'Resumes' },
  { id: 'pending', label: 'Not backed up' },
  { id: 'failed',  label: 'Backup failed' },
  // Rendered only when something is actually in it — see Dashboard.renderFilesTab
  { id: 'trash',   label: 'Trash' }
];

/* Suggestions are derived from what is actually in the workspace, never from a
   promotional list — each rule names the real file that triggered it. */
const first = (s, pred) => s.files.find(pred);

const RECOMMENDATION_RULES = [
  {
    id: 'r-resume', icon: 'i-resume', tone: '',
    title: 'Continue where you left off',
    when: s => first(s, f => f.kind === 'doc'),
    detail: s => { const f = first(s, x => x.kind === 'doc'); return `${f.name} · ${f.edited}`; }
  },
  {
    id: 'r-backup', icon: 'i-cloud', tone: 'warn',
    title: 'files are waiting for backup',
    when: s => s.pendingBackup() > 0,
    detail: () => 'Back them up to your own Google Drive'
  },
  {
    id: 'r-failed', icon: 'i-warn', tone: 'danger',
    title: 'A backup failed',
    when: s => first(s, f => f.backup === 'failed'),
    detail: s => `${first(s, f => f.backup === 'failed').name} · tap to retry`
  },
  {
    id: 'r-ocr', icon: 'i-ocr', tone: '',
    title: 'Turn a scan into editable text',
    when: s => first(s, f => f.kind === 'scan'),
    detail: s => `${first(s, f => f.kind === 'scan').name} · OCR ready`
  },
  {
    id: 'r-compress', icon: 'i-compress', tone: '',
    title: 'Compress a large PDF',
    when: s => first(s, f => f.kind === 'pdf' && f.size > 1_000_000),
    detail: s => { const f = first(s, x => x.kind === 'pdf' && x.size > 1_000_000); return `${f.name} is ${humanSize(f.size)}`; }
  },
  {
    id: 'r-expense', icon: 'i-receipt', tone: '',
    title: 'Start an expense sheet',
    when: s => first(s, f => f.kind === 'scan' || f.kind === 'image'),
    detail: () => 'Pull the numbers off your receipts'
  },
  {
    id: 'r-sign', icon: 'i-sign', tone: '',
    title: 'Open a PDF for signing',
    when: s => first(s, f => f.kind === 'pdf'),
    detail: s => first(s, f => f.kind === 'pdf').name
  }
];

const PERMISSIONS = {
  camera: {
    icon: 'i-camera', title: 'Camera access for scanning',
    why: 'Fylunor uses the camera to capture pages, receipts and ID cards.',
    access: 'Only the frames you capture while the scanner is open. Nothing is recorded in the background.',
    decline: 'You can still import photos from your gallery, but live scanning stays off.',
    later: 'Change this any time in Settings → Permissions, or in your system settings.'
  },
  storage: {
    icon: 'i-files', title: 'File access for importing',
    why: 'Fylunor needs to read the files you choose to import and save the ones you create.',
    access: 'Only the files and folders you pick. Fylunor does not scan your whole device.',
    decline: 'Importing and exporting are disabled; you can still create files inside Fylunor.',
    later: 'Change this any time in Settings → Permissions.'
  },
  notifications: {
    icon: 'i-bell', title: 'Notifications for reminders',
    why: 'So Fylunor can tell you when a backup finishes, a conversion completes, or a document expires.',
    access: 'Fylunor sends notifications only for actions you started or reminders you set.',
    decline: 'Everything keeps working — you just check progress inside the app instead.',
    later: 'Change this any time in Settings → Notifications.'
  },
  drive: {
    icon: 'i-drive', title: 'Google Drive backup',
    why: 'Backup and restore write to a Fylunor folder inside your own Google Drive.',
    access: 'Only the Fylunor folder it creates. Your other Drive files stay untouched.',
    decline: 'Your files stay on this device only, and will be lost if the device is.',
    later: 'Disconnect Drive any time in Settings → Backup.'
  },
  microphone: {
    icon: 'i-mic', title: 'Microphone for voice commands',
    why: 'So you can dictate text and search your files by speaking.',
    access: 'Audio only while you hold or tap the mic button. Nothing is captured otherwise.',
    decline: 'Voice search and dictation are hidden; typing works exactly as before.',
    later: 'Change this any time in Settings → Permissions.'
  }
};
