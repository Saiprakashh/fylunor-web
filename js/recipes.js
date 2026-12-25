/* Fylunor — File Recipes (§41).
 *
 * A recipe is a named, one-tap workflow for something people actually ask for:
 * "make this small enough for the college portal", "give the client a
 * watermarked copy", "get this ready for WhatsApp".
 *
 * IT IS NOT A SECOND ENGINE. A recipe's steps are the same step objects the
 * workflow builder produces, and they run through `Batch.run` — the same
 * runner the builder and the batch workspace both use, which is why a recipe
 * inherits folder placement, tag carry-over, condition skipping and the
 * never-overwrite rule without restating any of them.
 *
 * (A `Workflows.run` used to exist and looked like the natural choice, but
 * nothing called it — the builder hands its steps to Batch. It has since been
 * removed rather than left as a second executor for recipes to be the only
 * caller of.)
 *
 * WHY IT EARNS ITS PLACE ANYWAY
 * The Workflow Builder is powerful and nobody opens it. It asks a person to
 * know that a college upload wants A4, under 2 MB, with metadata stripped —
 * which is the knowledge they came here missing. A recipe is that knowledge,
 * written down once.
 *
 * THE ORIGINAL IS NEVER TOUCHED. Inherited from the runner rather than
 * reimplemented: every transforming step writes a new file and carries on from
 * it, so a recipe that produces something wrong costs nothing but the result.
 */

/* Shipped recipes. Each is deliberately a short chain — a recipe long enough to
   need explaining is a workflow, and the builder already exists for those.

   `needs` gates the recipe to the kinds it can actually run on, so a person is
   never offered "Archive scan" for a spreadsheet and then told no. */
const FILE_RECIPES = [
  {
    id: 'portal-pdf',
    label: 'Portal-ready PDF',
    /* Says only what it does. An earlier draft advertised "A4" — nothing here
       sets a page size, and a portal that rejects the upload for that reason
       would be the worst possible place to discover the copy was wrong. */
    detail: 'Under 2 MB, metadata stripped',
    why: 'What most college and government uploads ask for.',
    icon: 'i-shield',
    needs: ['pdf', 'scan'],
    suffix: ' (portal)',
    steps: [
      { id: 'compress-to', arg: 2 * 1024 * 1024, argLabel: 'under 2 MB' }
    ],
    strip: true
  },
  {
    id: 'client-copy',
    label: 'Confidential copy',
    detail: 'Watermarked, flattened, dated',
    why: 'A copy that cannot be quietly edited and carries the date it was issued.',
    icon: 'i-share',
    needs: ['pdf', 'scan'],
    suffix: ' (confidential)',
    steps: [],
    /* A fixed mark, deliberately: a recipe that stops to ask who it is for is
       not one tap. Privacy Share already does the named-recipient version with
       full control, and duplicating it here would give two answers to the same
       question. */
    privacy: { watermark: { custom: '', purpose: 'CONFIDENTIAL', includeDate: true }, flatten: true, stripMetadata: true }
  },
  {
    id: 'whatsapp-image',
    label: 'Share-ready image',
    detail: 'Resized and compressed for messaging',
    why: 'Messaging apps re-compress anyway; doing it here keeps the quality choice yours.',
    icon: 'i-image',
    needs: ['image'],
    steps: [
      { id: 'shrink-image', arg: 300 * 1024, argLabel: 'under 300 KB' }
    ]
  },
  {
    id: 'archive-scan',
    label: 'Archive scan',
    detail: 'Tagged and read, so you can search its words',
    why: 'Paper you want to find again by what it says, not what it is called.',
    icon: 'i-scan',
    needs: ['scan', 'image'],
    /* Tag BEFORE extracting. `extract-text` branches to the text document it
       produces, and every later step then applies to that document — so tagging
       second would put "archive" on the extracted text and leave the scan
       itself untagged, which is the opposite of what this recipe is for. */
    steps: [
      { id: 'tag', arg: 'archive', argLabel: 'tag “archive”' },
      { id: 'extract-text' }
    ]
  },
  {
    id: 'email-pdf',
    label: 'Email-friendly PDF',
    detail: 'Under 5 MB, quality kept',
    why: 'Most mail servers reject attachments above about 10 MB.',
    icon: 'i-pdf',
    needs: ['pdf', 'scan'],
    steps: [
      { id: 'compress-to', arg: 5 * 1024 * 1024, argLabel: 'under 5 MB' }
    ]
  }
];

const Recipes = {
  ALL: FILE_RECIPES,

  byId(id) { return FILE_RECIPES.find(r => r.id === id) || null; },

  /**
   * The recipes that can actually run on this file.
   *
   * `needs` is the gate, but it is hand-written and the steps are not, so it
   * can drift out of step with what those steps accept. Where a recipe has no
   * privacy stage the engine's own validator is asked as well — it is the
   * authority on whether a chain can start from this kind, and it catches a
   * recipe wired to a step that would refuse the file before the person taps
   * it rather than after.
   */
  for(rec) {
    if (!rec) return [];
    return FILE_RECIPES.filter(r => {
      if (!r.needs.includes(rec.kind)) return false;
      // The privacy stage rewrites the file to a PDF first, so the original
      // kind is not what the steps will see; `needs` stands alone there.
      if (r.privacy || r.strip) return true;
      return !r.steps?.length || Workflows.validate(r.steps, rec.kind).ok;
    });
  },

  /**
   * What a recipe will do, in words, before it does it.
   *
   * Built from the recipe's own definition rather than written out a second
   * time in prose — a description that is maintained separately from the steps
   * is a description that eventually lies about them.
   */
  describe(recipe) {
    const out = [];
    if (recipe.privacy?.watermark) out.push('Add a watermark');
    if (recipe.privacy?.flatten) out.push('Flatten so it cannot be edited');
    if (recipe.strip || recipe.privacy?.stripMetadata) out.push('Strip metadata');
    for (const s of recipe.steps || []) {
      const def = BATCH_ACTIONS[s.id];
      out.push(def ? `${def.label}${s.argLabel ? ` — ${s.argLabel}` : ''}` : s.id);
    }
    return out;
  },

  /**
   * Run one recipe over one file.
   *
   * Two stages, because two engines already know these jobs well: watermarks,
   * flattening and metadata go through Privacy Share, which gets its own
   * internal order right (redact before raster, watermark before export);
   * everything else goes through Batch, the shared step runner.
   *
   * PRIVACY FIRST, STEPS LAST — always, and it matters. Watermarking or
   * flattening re-renders the document and changes its size, so a size target
   * met before that stage no longer holds afterwards. Anything targeting a size
   * has to be the last thing that touches the file.
   *
   * `onStep({ label, i, total })` reports progress; the file is never
   * overwritten, so a result that is not wanted can simply be deleted.
   */
  async run(recipeId, fileId, onStep) {
    const recipe = this.byId(recipeId);
    if (!recipe) throw new Error('That recipe no longer exists');

    let rec = await Storage.get(fileId);
    if (!rec) throw new Error('File not found');
    if (!recipe.needs.includes(rec.kind)) {
      throw new Error(`“${recipe.label}” does not run on this kind of file.`);
    }

    const stages = this.describe(recipe);
    const total = stages.length;
    let i = 0;
    const notes = [];

    if (recipe.privacy || recipe.strip) {
      onStep?.({ label: 'Preparing the copy', i, total });
      const out = await Privacy.build(rec, {
        stripMetadata: true,
        flatten: Boolean(recipe.privacy?.flatten),
        watermark: recipe.privacy?.watermark || {},
        phrases: []
      });
      /* Named after the recipe rather than taking Privacy Share's generic
         "(sharing copy)" — someone who ran "Portal-ready PDF" should be able to
         find the file by that name later. Kept beside the original, same folder
         and tags, so it does not land somewhere they then have to hunt for. */
      const stem = String(rec.name).replace(/\.[^.]+$/, '');
      const name = await uniqueName(
        stem.endsWith(recipe.suffix) ? `${stem}.pdf` : `${stem}${recipe.suffix}.pdf`,
        rec.folderId ?? null);
      const saved = await Storage.save({
        name, kind: 'pdf', bucket: 'recent',
        folderId: rec.folderId ?? null, tags: rec.tags
      }, out.blob);
      rec = await Storage.get(saved.id);
      notes.push(...out.done);
      i += out.done.length || 1;
    }

    if (recipe.steps?.length) {
      const r = await Batch.run([rec], structuredClone(recipe.steps), { output: 'new' }, {
        onStep: ({ step, label }) => onStep?.({ label, i: i + step, total })
      });
      const one = r.results[0];
      if (!one?.ok) throw new Error(one?.error || 'That did not finish');
      notes.push(...(one.notes || []));
      rec = await Storage.get(one.endedOn.id) || rec;
    }

    /* Recorded as irreversible not because anything was destroyed — nothing
       was — but because there is no meaningful "undo a recipe": the result is
       a new file, and not wanting it means deleting it. */
    await Activity.recordIrreversible('recipe', rec, `“${recipe.label}” · from ${(await Storage.get(fileId))?.name || 'a file'}`);
    return { file: rec, notes, recipe: recipe.label };
  }
};
