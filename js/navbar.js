/* The bottom bar's moving parts. Which tab is open is App's business; this only
   shows it. The icons animate from CSS as `.on` lands on them, so everything
   here is about the highlight and the Create button. */
const NavBar = {
  init() {
    this.el = $('#navbar');
    this.pill = this.el.querySelector('.nav-pill');
    this.create = $('#nav-create');
    /* Also covers the bar first appearing, a rotation, the side rail and a new
       text size: all of them change a size, and none of them is a move. */
    const sized = new ResizeObserver(() => this.place(false));
    sized.observe(this.el);
    sized.observe(this.el.querySelector('.nav-item > span:last-child'));
    /* Watches the sheet instead of the button, so the cross also turns back when
       the sheet is dismissed by Back, the scrim or picking something in it. */
    const watch = new MutationObserver(() =>
      this.create.classList.toggle('is-open', Sheet.isOpen && !!$('#sheet-content .create-bento')));
    watch.observe($('#sheet'), { attributes: true, attributeFilter: ['class'] });
    watch.observe($('#sheet-content'), { childList: true });
    this.create.addEventListener('click', () => Sheets.create());

    /* The bar answers the tap at once and the screen follows two frames later.
       Drawing a new screen can hold a phone up for several frames (about 90ms on
       an S10+ for the first one), and done together the highlight waited for
       it. A second tap replaces the first. */
    this.el.addEventListener('click', e => {
      const tab = e.target.closest('.nav-item')?.dataset.tab;
      if (!tab) return;
      this.mark(tab);
      this.next = setTimeout(() => App.showTab(tab), 34);
    });
  },

  mark(tab) {
    clearTimeout(this.next);      // the latest tap, swipe or link has the last word
    this.el.querySelectorAll('.nav-item[data-tab]').forEach(b => {
      const on = b.dataset.tab === tab;
      b.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    this.place(true);
  },

  place(moving) {
    const at = this.el.querySelector('.nav-item.on .ic');
    if (!at || !this.el.offsetWidth) return;
    // offset*, not getBoundingClientRect: the bar may itself be mid-animation.
    let x = at.offsetWidth / 2, y = at.offsetHeight / 2;
    for (let n = at; n && n !== this.el; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
    const to = `translate(${x}px, ${y}px)`;
    if (this.pill.style.transform === to) return;
    this.pill.classList.toggle('is-still', !moving);
    this.pill.style.transform = to;
    if (!moving || Gesture.reduced()) return;
    const tall = this.el.offsetHeight > this.el.offsetWidth;
    this.pill.firstElementChild.animate(
      [{ transform: 'none' }, { transform: tall ? 'scale(.8, 1.4)' : 'scale(1.5, .72)', offset: .35 }, { transform: 'none' }],
      { duration: 440, easing: 'ease-out' });
  }
};
