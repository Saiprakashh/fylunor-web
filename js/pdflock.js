/* Fylunor — the switch that locks a PDF with a password as it is saved.
 *
 * One box, used wherever a document leaves as a PDF. The password is used for
 * the file being made and then forgotten: it is never saved, and never sent.
 */
const PdfLock = {
  /** `cols` are the columns of a list each person's own password can come from. */
  html(note, cols = null) {
    return `
      <div class="ds-lock" id="ds-lock">
        <div class="opt-row"><div style="flex:1"><div class="t" id="ds-lock-t">Lock with a password</div><div class="d">Nobody can open the PDF without it</div></div>
          <button type="button" class="switch" id="ds-lock-on" role="switch" aria-checked="false" aria-labelledby="ds-lock-t"><i></i></button></div>
        <div id="ds-lock-in" hidden>
          ${cols ? `<div id="ds-lock-pick" hidden><label class="dp-label" for="ds-lock-from">Whose password</label>
            <select class="ds-input" id="ds-lock-from"><option value="-1">The same for everyone</option>${cols.map((c, i) => `<option value="${i}">Their own, from the list: ${esc(c)}</option>`).join('')}</select>
            <p class="tiny" id="ds-lock-eg" hidden></p></div>` : ''}
          <div id="ds-lock-typed">
            <label class="form-field"><span>Password</span><input id="ds-pw" type="password" autocomplete="new-password" maxlength="120"></label>
            <div class="pw-meter" id="pw-meter"><i></i><i></i><i></i><i></i></div><div class="tiny" id="pw-label">Enter a password</div>
            <label class="form-field"><span>Type it again</span><input id="ds-pw2" type="password" autocomplete="new-password" maxlength="120"></label>
          </div>
          <p class="tiny">${note}</p>
        </div>
      </div>`;
  },

  /** `eg(column)` says what one person's password would be, as an example. */
  wire(eg = null) {
    let on = false, each = false;
    const from = () => each ? +$('#ds-lock-from').value : -1;
    const draw = () => {
      $('#ds-lock-in').hidden = !on;
      if (!eg) return;
      const c = from(), o = $('#ds-lock-eg');
      $('#ds-lock-pick').hidden = !each; $('#ds-lock-typed').hidden = c >= 0;
      o.hidden = c < 0; o.textContent = c >= 0 ? eg(c) : '';
    };
    $('#ds-lock-on').addEventListener('click', e => {
      on = !on;
      e.currentTarget.classList.toggle('on', on); e.currentTarget.setAttribute('aria-checked', on);
      draw();
      if (on) { if (from() < 0) $('#ds-pw').focus(); $('#ds-lock').scrollIntoView({ block: 'nearest' }); }
    });
    $('#ds-pw').addEventListener('input', e => ProtectFlow.meter(e.target.value));
    $('#ds-lock-from')?.addEventListener('change', draw);
    return {
      on: () => on, from, draw,
      each(v) { each = v; draw(); },
      show(v) { $('#ds-lock').hidden = !v; },
      /** The password typed, '' for none, or null when it is not ready to be used. */
      typed() {
        if (!on) return '';
        const [a, b] = [$('#ds-pw'), $('#ds-pw2')], bad = !a.value ? ['Type a password first', a] : a.value !== b.value ? ['The two passwords are not the same', b] : null;
        if (!bad) return a.value;
        toast(bad[0]); bad[1].focus(); return null;
      }
    };
  }
};
