/** One guide while it is read: a PDF, a website or a video. It fills the room it gets. */

import { useState, type ReactNode } from 'react';

import type { ReadingPlace } from '@/domain/journal/reading-place';
import { mediumOf, type Link } from '@/domain/journal/link';

import { PdfView } from './pdf-view';
import { newestPlace, usePlaceKeeper } from './place-keeper';
import { ReadingFrame } from './reading-frame';
import { SiteView } from './site-view';
import { useOutside } from './outside';
import { VideoView } from './video-view';

export type GuideViewProps = {
  /** Read when it opens. Its place then doesn't move the page again. */
  link: Link;
  onPlace: (place: ReadingPlace) => void;
  /** Opens it in a browser or another app. */
  onOutside: () => void;
  /** What is on top of it on the whole page. Left out in the small window. */
  header?: ReactNode;
};

type Props = { link: Link; startsOver?: boolean; header?: ReactNode };

/** Give it the id of the link as its `key`. */
export function GuideView({ link: saved, startsOver, header }: Props) {
  const keep = usePlaceKeeper(saved);
  const [start] = useState(() => (startsOver ? null : newestPlace(saved)));
  const link = { ...saved, place: start };
  const { open } = useOutside();
  const props = { link, header, onPlace: keep, onOutside: () => open(link) };
  const medium = mediumOf(link.url);
  if (medium === 'pdf') return <PdfView {...props} />;
  return (
    <ReadingFrame header={header}>
      {medium === 'video' ? <VideoView {...props} /> : <SiteView {...props} />}
    </ReadingFrame>
  );
}
