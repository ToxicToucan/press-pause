/**
 * What the app runs inside the website of a guide when the player asks to save it or to make notes of it.
 * Like site-script.ts it is plain JavaScript in a string. First it goes down the page, because many sites
 * load the rest only then. For notes it then sends the headings, lists and paragraphs to the app.
 */

/** How long it goes down a page that has no end. */
export const loadForMs = 12_000;

const onPage = String.raw`(wants, most) => {
  const tell = (what) => window.ReactNativeWebView?.postMessage(JSON.stringify(what));
  const whole = document.scrollingElement ?? document.documentElement;
  const canScroll = (one) => one.scrollHeight > one.clientHeight + 40;
  /** Some sites scroll a part of the page and not the page. */
  const scroller = canScroll(whole)
    ? whole
    : (Array.from(document.querySelectorAll('main,section,article,div'))
        .filter((one) => canScroll(one) && /auto|scroll/.test(getComputedStyle(one).overflowY))
        .sort((a, b) => b.scrollHeight - a.scrollHeight)[0] ?? whole);
  const never = 'script,style,noscript,template,nav,header,footer,aside,button,select,textarea,input,svg,video,audio,iframe,[role=navigation],[role=banner],[role=contentinfo],[role=dialog],[aria-hidden=true]';
  const blocks = 'h1,h2,h3,h4,h5,h6,p,li,pre,tr,dt,dd,blockquote,div,section,article,table,ul,ol,dl';
  const tidy = (text) => (text ?? '').replace(/[ \t\u00a0]+/g, ' ').trim();
  const isShown = (one) => {
    const { display, visibility } = getComputedStyle(one);
    return display !== 'none' && visibility !== 'hidden';
  };
  const read = () => {
    const lines = [];
    let room = 400000;
    const add = (as, text) => {
      if (!text.trim() || room <= 0 || lines.length >= 4000) return;
      const kept = text.slice(0, Math.min(as === 'plain' ? room : 4000, room));
      room -= kept.length;
      lines.push({ as, text: kept });
    };
    /** A list of what is on the page says nothing by itself. */
    const isContents = (one) => {
      const links = Array.from(one.querySelectorAll('a[href^="#"]'));
      const words = tidy(one.textContent).length;
      return words > 0 && links.reduce((sum, link) => sum + tidy(link.textContent).length, 0) > words * 0.7;
    };
    const visit = (one) => {
      if (one.matches(never) || !isShown(one)) return;
      const name = one.tagName;
      if (/^H[1-6]$/.test(name)) return add('head', tidy(one.innerText));
      if (name === 'PRE') return add('plain', one.innerText);
      if (name === 'TR') {
        const cells = Array.from(one.children).map((cell) => tidy(cell.innerText).replace(/\s+/g, ' '));
        if (one.querySelector('td')) add('step', cells.filter(Boolean).join(' · '));
        return;
      }
      if (/^(UL|OL)$/.test(name) && isContents(one)) return;
      if (name === 'LI') {
        // Its own words first, and then the lists in it.
        const inner = Array.from(one.querySelectorAll('ul,ol')).filter(
          (list) => list.parentElement.closest('li') === one,
        );
        let words = one.innerText;
        for (const list of inner) words = words.replace(list.innerText, ' ');
        add('step', tidy(words).replace(/\s+/g, ' '));
        return inner.forEach(visit);
      }
      if (!one.querySelector(blocks)) {
        return one.innerText.split(/\n+/).forEach((line) => add('words', tidy(line)));
      }
      let loose = '';
      const flush = () => {
        loose.split(/\n+/).forEach((line) => add('words', tidy(line)));
        loose = '';
      };
      // Words can stand between the blocks without one of their own.
      for (const part of one.childNodes) {
        if (part.nodeType === 3) loose += part.textContent.replace(/\s+/g, ' ');
        else if (part.nodeType === 1 && !part.matches(blocks) && !part.querySelector(blocks)) {
          if (part.tagName === 'BR') loose += '\n';
          else if (!part.matches(never) && isShown(part)) loose += part.innerText;
        } else if (part.nodeType === 1) {
          flush();
          visit(part);
        }
      }
      flush();
    };
    const size = (one) => (one.textContent ?? '').length;
    const body = document.body;
    const main = Array.from(document.querySelectorAll('article,main,[role=main],#mw-content-text')).sort(
      (a, b) => size(b) - size(a),
    )[0];
    visit(main && size(main) > 400 && size(main) > size(body) * 0.2 ? main : body);
    return lines;
  };
  const start = scroller.scrollTop;
  for (const picture of document.querySelectorAll('img[loading=lazy]')) picture.loading = 'eager';
  const began = Date.now();
  let atEnd = 0;
  const down = () => {
    const before = scroller.scrollHeight;
    scroller.scrollTop += Math.max(300, scroller.clientHeight * 2);
    const isDown = scroller.scrollTop + scroller.clientHeight >= before - 4;
    atEnd = isDown ? atEnd + 1 : 0;
    // The end has to stay the end for a moment, because more can still come in.
    if (atEnd < 8 && Date.now() - began < most) return setTimeout(down, 100);
    scroller.scrollTop = start;
    setTimeout(() => {
      try {
        tell({ ready: wants, url: location.href, title: tidy(document.title), lines: wants === 'notes' ? read() : [] });
      } catch {
        tell({ ready: wants, url: location.href, title: '', lines: [] });
      }
    }, 300);
  };
  down();
}`;

export type PageWish = 'notes' | 'file';
/** The script for a page that is open. `true` is what iOS wants at the end. */
export const readScript = (wants: PageWish, most = loadForMs): string =>
  `(${onPage})(${JSON.stringify(wants)},${most});true;`;
