(()=>{const menu=document.querySelector('.menu'),nav=document.querySelector('#navlinks');function closeMenu(){nav.classList.remove('open');menu.setAttribute('aria-expanded','false');menu.textContent='Menu'}menu.addEventListener('click',()=>{const open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',String(open));menu.textContent=open?'Close':'Menu'});nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',closeMenu));document.addEventListener('keydown',e=>{if(e.key==='Escape'&&nav.classList.contains('open')){closeMenu();menu.focus()}});window.addEventListener('resize',()=>{if(innerWidth>700)closeMenu()});document.querySelector('#year').textContent=new Date().getFullYear();if('IntersectionObserver'in window&&!matchMedia('(prefers-reduced-motion: reduce)').matches){const observer=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('in');observer.unobserve(e.target)}}),{threshold:.08});document.querySelectorAll('.reveal').forEach(el=>observer.observe(el));document.documentElement.classList.add('enhanced')}})();

/* Ambient background lifecycle: avoid running decorative animations offscreen. */
(() => {
  const root = document.documentElement;
  const sections = document.querySelectorAll('.hero, #benefits, #features, #pricing, .closing');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let observer = null;

  const syncVisibility = () => {
    root.classList.toggle('ambient-paused', document.hidden || reducedMotion.matches);
  };

  const configure = () => {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    root.classList.remove('ambient-managed');
    sections.forEach(section => section.classList.remove('ambient-visible'));
    syncVisibility();
    if (reducedMotion.matches || !('IntersectionObserver' in window)) return;

    observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        entry.target.classList.toggle('ambient-visible', entry.isIntersecting);
      });
    }, { rootMargin: '80px 0px', threshold: 0 });
    sections.forEach(section => observer.observe(section));
    root.classList.add('ambient-managed');
  };

  document.addEventListener('visibilitychange', syncVisibility);
  if (typeof reducedMotion.addEventListener === 'function') {
    reducedMotion.addEventListener('change', configure);
  } else if (typeof reducedMotion.addListener === 'function') {
    reducedMotion.addListener(configure);
  }
  configure();
})();

/* Close the navigation dropdown after selection, outside clicks or Escape. */
(()=>{const menu=document.querySelector('.clover-mega');if(!menu)return;const summary=menu.querySelector('summary');menu.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{menu.open=false;}));document.addEventListener('click',e=>{if(menu.open&&!menu.contains(e.target))menu.open=false;});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&menu.open){menu.open=false;if(!document.querySelector('.navlinks').classList.contains('open')&&innerWidth<=700)return;summary.focus();}});})();
