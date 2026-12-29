{
  const $ = (id) => document.getElementById(id),
    root = document.documentElement;
  const keep = {
    get(k) {
      try {
        return localStorage.getItem(k);
      } catch {
        return null;
      }
    },
    set(k, v) {
      try {
        if (v === null) localStorage.removeItem(k);
        else localStorage.setItem(k, v);
      } catch {}
    },
  };

  // The page wears the app's themes, pictures included.
  const dark = matchMedia('(prefers-color-scheme: dark)');
  const usual = () =>
    (root.dataset.theme || (dark.matches ? 'dark' : 'light')) === 'dark' ? 'midnight' : 'beige';
  const picked = () => {
    const v = keep.get('look');
    return looks.includes(v) ? v : null;
  };
  function wear() {
    const look = picked() || usual();
    root.dataset.look = look;
    for (const img of document.querySelectorAll('img[data-n]')) {
      const file = `img/${look}-${img.dataset.n}.webp`;
      const src = window.pics?.[file] ?? file; // the preview has its pictures inside
      if (img.getAttribute('src') !== src) img.src = src;
    }
    for (const b of document.querySelectorAll('.looks button'))
      b.setAttribute('aria-pressed', String(b.value === look));
  }
  const looks = [...document.querySelectorAll('#looks-list button')].map((b) => b.value);
  if (!looks.length) looks.push(...(root.dataset.all || '').split(' '));
  for (const b of document.querySelectorAll('.looks button'))
    b.addEventListener('click', () => {
      keep.set('look', b.value);
      wear();
    });
  dark.addEventListener('change', wear);
  const watcher = new MutationObserver(wear);
  watcher.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  wear();

  // A session, as in the app.
  if ($('go')) {
    let state = 'idle',
      from = 0,
      before = 0,
      tick;
    const show = (id, on) => {
      $(id).hidden = !on;
    };
    const time = (ms) => {
      const s = Math.floor(ms / 1000);
      return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    };
    const spent = () => before + (state === 'on' ? Date.now() - from : 0);
    const ago = (t) => {
      const days = Math.floor(
        (new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5 + 0.5,
      );
      return days < 1
        ? 'You stopped today'
        : days < 2
          ? 'You stopped yesterday'
          : `You stopped ${days} days ago`;
    };
    const read = () => {
      try {
        return JSON.parse(keep.get('stop'));
      } catch {
        return null;
      }
    };
    function draw() {
      const last = read();
      clearInterval(tick);
      show('recap', state !== 'notes');
      show('notes', state === 'notes');
      show('done', state === 'on' || state === 'paused');
      show('forget', !!last && state === 'idle');
      $('go-word').textContent = { idle: 'Start session', on: 'Press Pause', paused: 'Unpause' }[state] || '';
      $('go-icon').setAttribute(
        'd',
        state === 'on' ? 'M4 2h3v12H4zM9 2h3v12H9z' : 'M4 2h2v1h2v2h2v2h2v2h-2v2H8v2H6v1H4z',
      );
      show('go', state !== 'notes');
      $('go').classList.toggle('go', state !== 'paused');
      $('try-title').textContent =
        state === 'notes' ? 'Session notes' : last ? ago(last.at) : 'You stopped 47 days ago';
      $('did').textContent = last
        ? last.did || 'No notes'
        : 'Got into the castle. The door behind the waterfall is still locked.';
      $('next').textContent = last
        ? last.next || 'Where to next?'
        : 'Ask the ferryman about the moon symbol.';
      $('clock').textContent = state === 'idle' ? '' : time(spent());
      if (state === 'on')
        tick = setInterval(() => {
          $('clock').textContent = time(spent());
        }, 1000);
    }
    $('go').onclick = () => {
      if (state === 'on') {
        before = spent();
        state = 'paused';
      } else {
        if (state === 'idle') before = 0;
        from = Date.now();
        state = 'on';
      }
      draw();
    };
    $('done').onclick = () => {
      before = spent();
      state = 'notes';
      draw();
      $('what').focus();
    };
    $('save').onclick = () => {
      keep.set(
        'stop',
        JSON.stringify({ at: Date.now(), did: $('what').value.trim(), next: $('where').value.trim() }),
      );
      $('what').value = $('where').value = '';
      state = 'idle';
      draw();
      $('go').focus();
    };
    $('forget').onclick = () => {
      keep.set('stop', null);
      draw();
      $('go').focus();
    };
    draw();
  }
}
