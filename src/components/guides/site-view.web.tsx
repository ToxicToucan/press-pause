/**
 * The website of a guide on a PC. A page can't look into another website, so the Windows app lays the website
 * over the spot that this leaves free: desktop/app/src/guides.rs. In a browser it opens in a tab of its own.
 */

import { useEffect, useImperativeHandle, useRef, useState } from 'react';

import { desktop, isDesktop } from '@/config/desktop';
import { ValidationError } from '@/domain/basics/errors';
import { toPageLines, type PageLine } from '@/domain/journal/guide-parts';
import { isOnSameSite, toPlace } from '@/domain/journal/reading-place';
import { useTheme } from '@/theme';

import { AppText } from '@/components/ui/app-text';
import type { GuideViewProps } from './guide-view';
import { NoGuide } from './no-guide';
import { loadForMs, readScript, type PageWish } from './read-script';
import { siteScript } from './site-script';
import { openGuide } from './guide-routes';

/** The page that is open, once all of it has loaded. */
export type OpenSite = { address: string; title: string; lines: PageLine[] };
/** What the page around the website can ask it for. */
export type SiteTools = { ready: (wants: PageWish) => Promise<OpenSite> };
type Asked = { wants: PageWish; give: (site: OpenSite) => void };
type Heard = { url: string; said: string[] } | null;

/** Whether the app can look into the website. */
export const canReadSites = isDesktop;

const hearEveryMs = 500;
const lookEveryMs = 120;
const noAnswer = 'The website didn’t answer. Wait until it has loaded, and try again.';

/**
 * The same in the PC app. In a plain browser one website can't show another, so there it only offers a
 * link.
 */
export function SiteView(props: GuideViewProps) {
  if (!desktop) {
    return (
      <NoGuide words="In a browser, this website opens in a tab of its own." onOutside={props.onOutside} />
    );
  }
  // The website lies on top of everything, so in a box that scrolls it would cover the rest of the page.
  if (props.header === undefined) {
    const { gameId, id } = props.link;
    return (
      <NoGuide
        words="On a PC, a website opens on the whole page."
        label="Open it"
        onOutside={() => openGuide(gameId, id)}
      />
    );
  }
  return <SiteOnPc {...props} />;
}

type Spot = { x: number; y: number; width: number; height: number };

/**
 * Where the website may lie, in dots of the screen. A message at the bottom takes its room away. Null while a
 * menu of the app is over it, because the website would cover that.
 */
function spotOf(box: HTMLElement): Spot | null {
  const { left, top, width, height } = box.getBoundingClientRect();
  const over = (x: number, y: number) => {
    const there = document.elementFromPoint(x, y);
    return there && !box.contains(there) ? there : null;
  };
  if (width < 1 || height < 1 || over(left + width / 2, top + height / 2)) return null;
  let bottom = top + height;
  let message: Element | null = over(left + width / 2, bottom - 24);
  // From the word that was found up to the whole message.
  while (message && !message.contains(box)) {
    const edge = message.getBoundingClientRect().top;
    if (edge > top + height / 2) bottom = Math.min(bottom, edge);
    message = message.parentElement;
  }
  // The size of a dot, with the zoom of Ctrl and plus in it.
  const dot = window.devicePixelRatio;
  return { x: left * dot, y: top * dot, width: width * dot, height: (bottom - top) * dot };
}

/**
 * On the PC the website is a window of its own that lies over this page. So the program is told again and
 * again where it should be, and is asked what the website said.
 */
function SiteOnPc({ link, onPlace, onOutside, tools }: GuideViewProps) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const asked = useRef<Asked | null>(null);
  /** The name the program gave the website. Null until it is open. */
  const label = useRef<string | null>(null);
  /** Where the player is. When the website of another page took its turn, this one opens there again. */
  const place = useRef(link.place?.in === 'site' ? link.place : null);
  /** The newest one, for a listener that stays the same. */
  const tell = useRef(onPlace);
  useEffect(() => {
    tell.current = onPlace;
  }, [onPlace]);

  useImperativeHandle(tools, () => ({
    ready: async (wish) => {
      if (asked.current || !label.current) throw new ValidationError(noAnswer);
      setNote(`Loading the whole page to ${wish === 'file' ? 'save' : 'read'} it...`);
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        return await new Promise<OpenSite>((give, refuse) => {
          const stop = () => refuse(new ValidationError(noAnswer));
          asked.current = { wants: wish, give };
          timer = setTimeout(stop, loadForMs + 8000);
          desktop!.ask('site_run', { label: label.current, script: readScript(wish) }).catch(stop);
        });
      } finally {
        clearTimeout(timer);
        asked.current = null;
        setNote(null);
      }
    },
  }));

  useEffect(() => {
    const { ask } = desktop!;
    let isGone = false;
    let isOpening = false;
    let last = '';

    function hear(address: string, words: string) {
      let said: unknown;
      try {
        said = JSON.parse(words);
      } catch {
        return;
      }
      if (said && typeof said === 'object' && ('looks' in said || 'found' in said)) {
        return setNote('looks' in said ? 'Finding your place. A click stops it.' : null);
      }
      // While it goes down the page by itself, that isn't where the player reads.
      if (asked.current) {
        const { ready, title, lines } = (said ?? {}) as { ready?: unknown; title?: unknown; lines?: unknown };
        if (ready !== asked.current.wants) return;
        return asked.current.give({
          address,
          title: typeof title === 'string' ? title.slice(0, 200) : '',
          lines: toPageLines(lines) ?? [],
        });
      }
      // The page can say anything, so its address comes from the browser and the rest is checked.
      const now = toPlace(said);
      if (now?.in !== 'site' || !isOnSameSite(link.url, address)) return;
      place.current = { ...now, url: address };
      // A page that sent the player on never said that it was done looking.
      setNote(null);
      tell.current(place.current);
    }
    // Asks for news until the page is gone or another website took its turn.
    async function listen(site: string) {
      while (!isGone && label.current === site) {
        await new Promise((done) => setTimeout(done, hearEveryMs));
        const heard = JSON.parse(
          await ask<string>('site_hear', { label: site }).catch(() => 'null'),
        ) as Heard;
        if (isGone || !heard) continue;
        // What the browser of Windows shows when there is no page.
        if (heard.url.startsWith('chrome-error:')) return setFailed(true);
        for (const words of Array.isArray(heard.said) ? heard.said : []) hear(heard.url, String(words));
      }
    }
    // Opens the website over the empty box on this page.
    async function open(spot: Spot) {
      isOpening = true;
      last = JSON.stringify(spot);
      const from = place.current;
      try {
        const url = from?.url ?? link.url;
        const site = await ask<string>('site_open', { url, script: siteScript(from), spot });
        if (isGone) return void ask('site_close', { label: site });
        label.current = site;
        void listen(site);
      } catch {
        if (!isGone) setFailed(true);
      } finally {
        isOpening = false;
      }
    }
    // Looks where the box is now and moves the website along with it.
    const look = setInterval(() => {
      if (isOpening) return;
      const spot = box.current && spotOf(box.current);
      if (!label.current) {
        // Another page may still be sliding away over it.
        if (spot) void open(spot);
        return;
      }
      const now = JSON.stringify(spot);
      if (now === last) return;
      last = now;
      ask('site_place', { label: label.current, spot }).catch(() => {
        // Another website took its turn, so this one opens anew when it is seen again.
        label.current = null;
      });
    }, lookEveryMs);
    return () => {
      isGone = true;
      clearInterval(look);
      if (label.current) void ask('site_close', { label: label.current });
      label.current = null;
    };
  }, [link.url]);

  if (failed) return <NoGuide words="That page didn’t open." onOutside={onOutside} />;
  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
      <div ref={box} style={{ flex: 1, background: '#ffffff' }} />
      {note && (
        <div style={{ padding: 8, textAlign: 'center', background: colors.surface }}>
          <AppText variant="small" accessibilityLiveRegion="polite">
            {note}
          </AppText>
        </div>
      )}
    </div>
  );
}
