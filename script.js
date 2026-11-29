/* Navigation enhancement; the page and FAQ remain usable without animation scripts. */
(() => {
  const menu = document.querySelector('.menu');
  const nav = document.querySelector('#navlinks');
  const mobile = window.matchMedia('(max-width: 760px)');

  function setMenu(open) {
    nav.classList.toggle('open', open);
    menu.setAttribute('aria-expanded', String(open));
    menu.innerHTML = open
      ? 'Close <span aria-hidden="true">−</span>'
      : 'Menu <span aria-hidden="true">+</span>';
  }
  if (menu && nav) {
    menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
    nav.addEventListener('click', event => {
      if (event.target.closest('a') && mobile.matches) setMenu(false);
    });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
        setMenu(false);
        menu.focus();
      }
    });
    document.addEventListener('click', event => {
      if (menu.getAttribute('aria-expanded') === 'true' &&
          !nav.contains(event.target) && !menu.contains(event.target)) setMenu(false);
    });
    const onResize = () => { if (!mobile.matches) setMenu(false); };
    if (mobile.addEventListener) mobile.addEventListener('change', onResize);
    else if (mobile.addListener) mobile.addListener(onResize);
  }
  const year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();
})();
