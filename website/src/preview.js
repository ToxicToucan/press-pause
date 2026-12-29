// Only in the preview: shows one of the three pages, by the address.
{
  const v = () => {
    let h = location.hash.slice(1);
    if (!['home', 'support', 'privacy'].includes(h)) h = 'home';
    for (const m of document.querySelectorAll('main')) m.hidden = m.id !== h;
    for (const e of document.querySelectorAll('[data-on]')) e.style.display = h === 'home' ? '' : 'none';
    for (const a of document.querySelectorAll('nav a:not(.logo)'))
      if (a.getAttribute('href') === '#' + h) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    scrollTo(0, 0);
  };
  addEventListener('hashchange', v);
  v();
}
