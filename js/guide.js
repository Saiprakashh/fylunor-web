/* Fylunor — the Get started guide.
 *
 * WHAT THIS IS NOT. It is not a second onboarding. Onboarding runs once, before
 * anyone has signed in, and its job is to say what Fylunor is for. By the time
 * someone reaches this screen they have already decided that. This answers the
 * next question, which onboarding never did: now what do I actually do.
 *
 * WHY A SCREEN RATHER THAN A SHEET. A sheet is for one decision and is dismissed
 * by a tap outside it. This is something people come back to, scroll through,
 * and leave halfway down. It also needs the full height: a sheet holding ten
 * topics is a scroll inside a scroll.
 *
 * THE CHECKLIST REPORTS, IT DOES NOT REMEMBER. Every item answers a question
 * about the workspace as it is right now - is there a file, is there a folder,
 * has a tool been run - rather than recording that a button was pressed. So
 * someone who scanned a receipt before ever opening this finds that step already
 * done, which is the truth, and ticking something off by tapping it and coming
 * straight back is impossible.
 */
const Guide = {

  open() {
    this.render();
    App.show('guide');
  },

  close() { App.show('app'); },

  /* A step's `done` reads live state and can reach a module that failed to
     load. One throw must not cost the whole screen — an item that cannot
     answer is simply not done yet. */
  isDone(step) {
    try { return !!step.done(); } catch { return false; }
  },

  render() {
    const states = GUIDE_STEPS.map(s => this.isDone(s));
    const done = states.filter(Boolean).length;
    const total = GUIDE_STEPS.length;

    $('#guide-count').textContent = `${done} of ${total} done`;
    $('#guide-bar').style.width = `${Math.round((done / total) * 100)}%`;
    /* The bar is decoration for people who can see it; this is the same fact
       for people who cannot. */
    $('#guide-bar').parentElement.setAttribute('aria-valuenow', String(done));
    $('#guide-bar').parentElement.setAttribute('aria-valuemax', String(total));

    $('#guide-lede').textContent = done === total
      ? 'That is everything. The how-to below stays here for whenever you need it.'
      : 'Five short things. Each one ticks itself off when it is actually true.';

    $('#guide-steps').innerHTML = GUIDE_STEPS.map((s, i) => `
      <li class="g-step${states[i] ? ' is-done' : ''}">
        <span class="g-art" aria-hidden="true"><img src="assets/${s.art}.webp" alt="" draggable="false"><b class="g-tick">${states[i] ? icon('i-check') : i + 1}</b></span>
        <span class="g-step-text">
          <span class="g-step-title">${esc(s.title)}${states[i] ? '<span class="g-done-tag">done</span>' : ''}</span>
          <span class="g-step-body">${esc(s.body)}</span>
        </span>
        <button class="btn btn-ghost btn-sm g-step-go" data-act="guide-do" data-id="s:${s.id}">${esc(s.cta)}</button>
      </li>`).join('');

    $('#guide-topics').innerHTML = GUIDE_TOPICS.map(t => `
      <details class="g-topic">
        <summary>
          <span class="g-topic-icon" aria-hidden="true">${icon(t.icon)}</span>
          <span class="g-topic-head">
            <span class="g-topic-title">${esc(t.title)}</span>
            <span class="g-topic-lede">${esc(t.lede)}</span>
          </span>
          <svg class="g-chev" aria-hidden="true"><use href="#i-chev"/></svg>
        </summary>
        <div class="g-topic-body">
          <ol class="g-howto">${t.steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
          ${t.act ? `<button class="btn btn-ghost btn-sm" data-act="guide-do" data-id="t:${t.id}">${esc(t.cta)}</button>` : ''}
        </div>
      </details>`).join('');
  },

  /* Leaves the guide BEFORE running the action.
     Every one of these acts on the app screen — a tab, a sheet, a tool — and
     firing one while a full-height screen is still covering the app looks
     exactly like a button that does nothing. */
  run(key) {
    const [kind, id] = String(key).split(':');
    const list = kind === 's' ? GUIDE_STEPS : GUIDE_TOPICS;
    const item = list.find(x => x.id === id);
    if (!item || !item.act) return;

    this.close();
    /* The real dispatcher entries, called with the one field they read. Going
       through ACTIONS rather than reimplementing them is the point: a tool that
       changes how it opens changes here too, and cannot quietly rot. */
    ACTIONS[item.act]?.({ dataset: { id: item.arg } });
  }
};
