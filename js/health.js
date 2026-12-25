/* Fylunor — Document Health (§36).
 *
 * A Layer-A analyser: it reads a document and reports what it found. It changes
 * nothing. Where a fix exists it names one, and only ever for a problem it
 * actually found — the rule the whole v2 architecture rests on.
 *
 * GOOD or NEEDS ATTENTION. There is no score. A number out of a hundred would
 * be invented: there is no unit in which "password protected" is 12 points
 * worse than "not searchable", and the moment a score exists people optimise
 * the score instead of fixing the document. Two states, and the reasons.
 *
 * IT SAYS WHAT IT CHECKED, NOT ONLY WHAT IT FOUND. A report that lists nothing
 * is not evidence of health unless you know what was looked at, so passing
 * checks are returned alongside failing ones. "GOOD" with nothing behind it is
 * a claim; "GOOD — searchable, one page size, backed up, opens cleanly" is a
 * finding.
 *
 * EVERY THRESHOLD IS A JUDGEMENT, SO EVERY THRESHOLD IS STATED. Each check
 * carries the number it used and why, in the words shown to the person reading
 * it. None of them is a rule of the universe and none is presented as one.
 */

/* Where the numbers come from:
   - 10 MB: the smallest common attachment ceiling. Above it, sending a document
     starts to fail in ways that are not the sender's fault and are not
     explained well by whatever rejected it.
   - 1000 px on the long edge: A4 at 150 dpi is about 1240 x 1754, and 150 dpi
     is the floor at which small print survives being printed again. Below a
     thousand pixels a page of text is being stored at less than that.
   - 20 characters: enough to distinguish a page with a real text layer from one
     carrying a stray artefact, without needing a language model to judge it. */
const HEALTH_LIMITS = {
  largeBytes: 10 * 1024 * 1024,
  lowResEdge: 1000,
  textFloor: 20,
  /* 14 points is a shade under 5mm. Almost no consumer printer can put ink
     closer than that to the paper edge, so text inside it is either clipped or
     forces the whole page to be shrunk to fit. */
  edgePoints: 14,
  /* Ten pages of operator lists is about the most that can be built without the
     check itself becoming the slow thing. Past it the report says how many
     pages it actually read rather than implying it saw them all. */
  deepPages: 10,
  /* Points of slack when matching a page against a paper size. Producers round
     differently — 595 and 595.276 are both A4. */
  paperSlack: 4
};

/* Paper sizes in points, portrait. A page that matches none of these is printed
   scaled, which for a form or a certificate means it no longer measures what it
   is supposed to measure.
 *
 * BUILT FROM `PAPER_SIZES` in printing.js rather than restated, so the four
 * sizes Fylunor can print onto cannot drift from the four it recognises here.
 * The extras are health-only on purpose: that object also renders the buttons
 * on the print sheet, and adding A3, A6 and B5 to it would silently put three
 * new choices in front of everyone. Recognising a size and offering to print
 * onto it are different questions. */
function healthPapers() {
  const shared = typeof PAPER_SIZES !== 'undefined'
    ? Object.values(PAPER_SIZES).map(p => ({ name: p.label, w: p.w, h: p.h }))
    : [];
  return shared.concat([
    { name: 'A3', w: 841.89,  h: 1190.55 },
    { name: 'A6', w: 297.64,  h: 419.53 },
    { name: 'B5', w: 498.90,  h: 708.66 }
  ]);
}

/** Which paper this page is, or null. Either orientation counts as a match. */
function paperFor(width, height) {
  const near = (a, b) => Math.abs(a - b) <= HEALTH_LIMITS.paperSlack;
  for (const p of healthPapers()) {
    if (near(width, p.w) && near(height, p.h)) return p.name;
    if (near(width, p.h) && near(height, p.w)) return `${p.name} landscape`;
  }
  return null;
}

const Health = {
  LIMITS: HEALTH_LIMITS,

  /**
   * Inspect one document.
   *
   * @returns {{ verdict, findings, passed, facts, unchecked }}
   *   verdict   'good' | 'attention'
   *   findings  problems, worst first
   *   passed    checks that were run and came back clean
   *   unchecked checks that could not run, and why — never silently omitted
   */
  async inspect(rec) {
    const findings = [];
    const passed = [];
    const unchecked = [];

    const add = (tone, title, detail, fix = null) =>
      findings.push({ tone, title, detail, fix });
    const ok = (title, detail) => passed.push({ title, detail });

    /* ---------- facts ---------- */
    let facts = null;
    try {
      facts = await Portal.inspect(rec);
    } catch (err) {
      /* A file the analyser cannot read at all is the most serious thing this
         can report, and the one most worth reporting plainly. */
      add('danger', 'Fylunor could not read this file',
        'The document could not be opened for checking. It may be damaged. Your copy has not been changed — try opening it, and if it will not open, restore it from a backup.');
      return { verdict: 'attention', findings, passed, unchecked, facts: null };
    }

    /* ---------- size ---------- */
    if (facts.bytes > HEALTH_LIMITS.largeBytes) {
      add('warn', `Large file — ${humanSize(facts.bytes)}`,
        `Above about ${humanSize(HEALTH_LIMITS.largeBytes)} a document starts being refused by mail servers and upload forms.`,
        ['pdf', 'scan', 'image'].includes(rec.kind)
          ? { label: 'Make it smaller', act: 'recipes' } : null);
    } else {
      ok('A sensible size', `${humanSize(facts.bytes)} — small enough to send and upload.`);
    }

    /* ---------- PDFs and scans ---------- */
    if (['pdf', 'scan'].includes(rec.kind)) {
      if (facts.encrypted) {
        /* Deliberately not offered a fix. Removing the password needs the
           password, and a tool that implied otherwise would be claiming to
           break encryption it cannot break. */
        add('danger', 'Password protected',
          'Every tool here is locked out of it, and so is anyone without the password — including you, if it is ever lost. There is no way to open it without that password, here or anywhere else.');
      } else if (facts.pages === undefined) {
        add('danger', 'The pages could not be read',
          'The file opens but its pages could not be counted, which usually means it is damaged. Your copy has not been changed.');
      } else {
        ok('Opens cleanly', `${facts.pages} page${facts.pages === 1 ? '' : 's'}, not password protected.`);

        if (facts.mixedSizes) {
          add('warn', 'Pages are different sizes',
            'Printing and uploading a document whose pages are not all the same size gives unpredictable results — some pages scaled, some cropped.');
        } else if (facts.pageWidth) {
          ok('One page size throughout', `Every page is ${facts.pageWidth} x ${facts.pageHeight} points.`);
        }

        /* Text layer. Read rather than assumed: a scan and a born-digital PDF
           are indistinguishable from the outside. */
        try {
          const bytes = new Uint8Array(await Storage.bytes(rec.id));
          const text = await PdfView.extractText(bytes);
          if ((text || '').trim().length < HEALTH_LIMITS.textFloor) {
            add('warn', 'Not searchable',
              'The pages are pictures, with no text behind them. You cannot search this document for a word, select anything from it, or copy from it.',
              { label: 'Read the text', act: 'ocr' });
          } else {
            ok('Searchable', 'It has a text layer, so its words can be searched and copied.');
          }
        } catch {
          unchecked.push({ title: 'Searchable text',
            why: 'The text layer could not be read on this device.' });
        }

        /* ---------- will it print as it looks? ---------- */
        if (facts.pageWidth && !facts.mixedSizes) {
          const paper = paperFor(facts.pageWidth, facts.pageHeight);
          if (paper) {
            ok('A standard paper size', `${paper} — it prints at its real size.`);
          } else {
            /* Not a fault, and said so. A page that is not standard paper is
               fine to read and only matters when it is printed, which is
               exactly when nobody notices until it is wrong. */
            add('warn', 'Not a standard paper size',
              `Its pages are ${facts.pageWidth} x ${facts.pageHeight} points, which is not A4, Letter, Legal, A3, A5, A6 or B5. Printing it will scale it to fit whatever paper you use, so anything that has to measure correctly — a form, a certificate, a plan — will come out the wrong size.`);
          }
        }

        /* ---------- fonts, edges, unsupported content ---------- */
        try {
          const bytes = new Uint8Array(await Storage.bytes(rec.id));
          const deep = await PdfView.inspectContent(bytes, { maxPages: HEALTH_LIMITS.deepPages });
          const partly = deep.pagesRead < deep.pages
            ? ` Checked the first ${deep.pagesRead} of ${deep.pages} pages.` : '';

          /* --- missing fonts --- */
          const substituted = deep.fonts.filter(f =>
            !f.embedded && !PDF_STANDARD_FONTS.has(pdfFontBaseName(f.name)));
          if (substituted.length) {
            /* No fix offered: nothing here can supply a font the document does
               not carry, and a button that claimed to would be inventing a
               capability. The repair is to re-export from whatever made it. */
            add('warn', `${substituted.length} font${substituted.length === 1 ? '' : 's'} not included in the file`,
              `${substituted.map(f => pdfFontBaseName(f.name)).slice(0, 4).join(', ')}${
                substituted.length > 4 ? ` and ${substituted.length - 4} more` : ''} ${
                substituted.length === 1 ? 'is' : 'are'} referred to but not stored inside it, so every device substitutes something else and the spacing and line breaks move. It looks right here only if this device happens to have ${substituted.length === 1 ? 'that font' : 'those fonts'}. Whoever made it should export it again with the fonts embedded.${partly}`);
          } else if (deep.fonts.length) {
            ok('Fonts will survive the trip',
              `${deep.fonts.length} font${deep.fonts.length === 1 ? '' : 's'} — either stored inside the file or one of the standard ones every reader has.${partly}`);
          }

          /* --- text in the unprintable margin --- */
          if (deep.nearEdge.length) {
            const first = deep.nearEdge[0];
            add('warn', `Text very close to the edge on ${deep.nearEdge.length} page${deep.nearEdge.length === 1 ? '' : 's'}`,
              `Page ${first.page} has text about ${first.points} point${first.points === 1 ? '' : 's'} from the edge of the paper. Most printers cannot print within about ${HEALTH_LIMITS.edgePoints} points — roughly 5mm — so it will be either cut off or shrunk to fit.${partly}`);
          } else if (deep.measuredText) {
            /* Only claimed when there was text to measure. A page with nothing
               on it would otherwise pass this check by being empty, which is a
               clean result that means nothing. */
            ok('Nothing in the printer margin',
              `No text sits within ${HEALTH_LIMITS.edgePoints} points of the paper edge.${partly}`);
          }

          /* --- content Fylunor does not handle --- */
          const notes = [];

          const marks = Object.entries(deep.annotations)
            .filter(([type]) => type !== 'Widget' && type !== 'Link')
            .reduce((n, [, count]) => n + count, 0);
          if (marks) notes.push(`${marks} comment${marks === 1 ? '' : 's'} or mark-up`);

          const fillable = Object.entries(deep.fields)
            .filter(([type]) => type !== 'Sig')
            .reduce((n, [, count]) => n + count, 0);
          if (fillable) notes.push(`${fillable} fillable form field${fillable === 1 ? '' : 's'}`);
          if (deep.signatureFields) notes.push(`${deep.signatureFields} digital signature field${deep.signatureFields === 1 ? '' : 's'}`);
          if (deep.hasJs) notes.push('code that expects to run when it is opened');

          if (notes.length) {
            /* A warning, not a danger: none of this damages the document. It is
               a warning because the loss happens LATER — at export, print or
               share — and by then the original may be the thing that was
               replaced. */
            add('warn', 'It holds things Fylunor cannot edit',
              `This document contains ${notes.join(', ')}. Fylunor can open, read and store it, but not change ${notes.length === 1 ? 'that' : 'those'} — and anything here that rebuilds the file, such as redacting or compressing it, produces a copy without ${notes.length === 1 ? 'it' : 'them'}. Your original is kept either way.${partly}`);
          } else if (deep.pagesRead) {
            ok('Nothing unsupported inside',
              `No mark-up, form fields, signature fields or embedded code.${partly}`);
          }
        } catch {
          unchecked.push({ title: 'Fonts, margins and embedded content',
            why: 'This document could not be examined that deeply on this device.' });
        }
      }
    }

    /* ---------- images ---------- */
    if (rec.kind === 'image') {
      const edge = Math.max(facts.width || 0, facts.height || 0);
      if (edge && edge < HEALTH_LIMITS.lowResEdge) {
        /* No fix: nothing can add detail that was never captured, and an
           "enhance" button here would be exactly the invented capability this
           app refuses to ship. */
        add('warn', `Low resolution — ${facts.width} x ${facts.height}`,
          `Under about ${HEALTH_LIMITS.lowResEdge} pixels on the long edge, small print stops surviving a reprint. Nothing can add detail that was not captured — if this needs to be readable, photograph or scan it again.`);
      } else if (edge) {
        ok('Enough resolution', `${facts.width} x ${facts.height} pixels.`);
      }

      if (facts.dpi) ok('Density recorded', `${facts.dpi} dpi is written into the file.`);
      else {
        unchecked.push({ title: 'Print size',
          why: 'This file records no density, so its size on paper cannot be worked out from it. That is normal and not a fault.' });
      }

      /* How it prints filling a page, which is what people do with a scan of a
         document. A4 is 8.27 inches across, so the width in pixels divided by
         8.27 is the dpi it would actually be printed at — a different question
         from the raw pixel count above, and the one that decides whether small
         print survives. */
      const across = Math.min(facts.width || 0, facts.height || 0);
      if (across) {
        const pageDpi = Math.round(across / 8.27);
        if (pageDpi < 150) {
          add('warn', `Printed full page it would be about ${pageDpi} dpi`,
            `Filling a sheet of A4, this image has only ${pageDpi} dots per inch to work with. Under about 150 the small print stops being readable on paper. It is fine on screen — this is only about printing it.`);
        } else {
          ok('Prints well at full page', `About ${pageDpi} dpi across a sheet of A4.`);
        }
      }
    }

    /* ---------- documents: content that will not travel ---------- */
    if (rec.kind === 'doc') {
      try {
        const blob = await Storage.blob(rec.id);
        const html = blob ? await blob.text() : '';
        const doc = document.implementation.createHTMLDocument('');
        doc.body.innerHTML = html;

        /* An image pulled from the web renders here only while this device is
           online and that address still answers. In an export, on a printout,
           or on someone else's machine it is a blank space — and it also tells
           whoever hosts it each time the document is opened. */
        const remote = [...doc.querySelectorAll('img[src]')]
          .map(i => i.getAttribute('src'))
          .filter(src => /^https?:/i.test(src));

        if (remote.length) {
          add('warn', `${remote.length} picture${remote.length === 1 ? '' : 's'} loaded from the web`,
            `${remote.length === 1 ? 'A picture in' : 'Pictures in'} this document ${remote.length === 1 ? 'is' : 'are'} not stored in it — ${remote.length === 1 ? 'it is' : 'they are'} fetched from the internet each time it opens. Offline, in an export, or on anyone else's device ${remote.length === 1 ? 'it will be' : 'they will be'} blank. Whoever hosts ${remote.length === 1 ? 'it' : 'them'} is also told every time this document is opened.`);
        } else if (doc.querySelector('img')) {
          ok('Pictures are stored in the document', 'Nothing is fetched from the internet to display it.');
        }
      } catch {
        unchecked.push({ title: 'Pictures fetched from the web',
          why: 'The document could not be read for checking.' });
      }
    }

    /* ---------- the only copy ----------
       Only a finding when backup is switched ON and this document is the one
       being left behind. With backup off, every document in the workspace would
       be flagged, and a report that says NEEDS ATTENTION for everything says
       nothing — people would learn to skip past it, which costs more than the
       warning gains. That state is a workspace setting, it has its own card on
       the home screen, and it is reported here as context instead. */
    const why = typeof Backup !== 'undefined' ? Backup.excluded(rec) : 'backup unavailable';
    const backupOn = State.data.backup && State.data.backup !== 'disabled';

    if (why) {
      unchecked.push({ title: 'Backed up', why: `Not part of backup because it is ${why}.` });
    } else if (!backupOn) {
      unchecked.push({ title: 'Backed up',
        why: 'Drive backup is off for the whole workspace, so this document is the only copy — as is everything else here.' });
    } else if (rec.backup === 'synced') {
      ok('Backed up', 'A second copy is on your Google Drive.');
    } else {
      add('warn', 'This is the only copy',
        'Backup is on, but this document has not reached your Drive yet. It exists on this device and nowhere else.',
        { label: 'Back it up', act: 'backup' });
    }

    return {
      verdict: findings.length ? 'attention' : 'good',
      /* Worst first: a danger buried under two warnings is a danger missed. */
      findings: findings.sort((a, b) => (a.tone === 'danger' ? 0 : 1) - (b.tone === 'danger' ? 0 : 1)),
      passed,
      unchecked,
      facts
    };
  }
};
