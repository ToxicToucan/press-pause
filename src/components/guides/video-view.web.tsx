/** The browser and the Windows app show YouTube's player as a frame, and listen to it the same way. */

import { useEffect, useRef, useState } from 'react';

import { youtubeVideoIn } from '@/domain/journal/link-address';

import { NoGuide } from './no-guide';
import type { GuideViewProps } from './guide-view';
import { cantPlay, startAt } from './video-page';

const youtube = 'https://www.youtube.com';

/** The same in a browser, where YouTube's player sends its news as messages between the two pages. */
export function VideoView({ link, onPlace, onOutside }: GuideViewProps) {
  const [start] = useState(() =>
    link.place?.in === 'video' ? startAt(link.place.seconds, link.place.of) : (link.start ?? 0),
  );
  const [failed, setFailed] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    let of = 0;
    const hear = ({ origin, source, data }: MessageEvent) => {
      if (origin !== youtube || source !== frame.current?.contentWindow || typeof data !== 'string') return;
      try {
        const { event, info } = JSON.parse(data) as {
          event?: string;
          info?: number | { currentTime?: number; duration?: number };
        };
        if (event === 'onError' && cantPlay.includes(Number(info))) setFailed(true);
        if (typeof info !== 'object' || info === null) return;
        of = Math.floor(info.duration ?? of);
        const seconds = Math.floor(info.currentTime ?? 0);
        if (seconds > 0) onPlace({ in: 'video', seconds, of });
      } catch {
        // Not for us.
      }
    };
    window.addEventListener('message', hear);
    return () => window.removeEventListener('message', hear);
  }, [onPlace]);
  const video = youtubeVideoIn(link.url);
  if (!video || failed) {
    return (
      <NoGuide
        words="This video only plays on YouTube itself."
        label="Open in YouTube"
        onOutside={onOutside}
      />
    );
  }
  return (
    <iframe
      ref={frame}
      title="YouTube"
      src={`${youtube}/embed/${video}?enablejsapi=1&playsinline=1&rel=0&start=${Math.floor(start)}&origin=${encodeURIComponent(window.location.origin)}`}
      allow="fullscreen; encrypted-media; picture-in-picture"
      referrerPolicy="strict-origin-when-cross-origin"
      onLoad={() =>
        frame.current?.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1 }), youtube)
      }
      style={{ flex: 1, width: '100%', height: '100%', border: 0, background: '#000' }}
    />
  );
}
