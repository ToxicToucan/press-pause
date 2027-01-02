/** One guide while it is read: a PDF, a website or a video. It fills the room it gets. */

import { useState, type ReactNode, type Ref } from 'react';

import type { ReadingPlace } from '@/domain/journal/reading-place';
import { mediumOf, type Link } from '@/domain/journal/link';

import type { MadeOfPdf } from './use-marks';
import { PdfView } from './pdf-view';
import { newestPlace, usePlaceKeeper } from './place-keeper';
import { ReadingFrame } from './reading-frame';
import { SiteView, type SiteTools } from './site-view';
import { useOpenOutside } from './open-outside';
import { VideoView } from './video-view';

export type GuideViewProps = {
  /** Read when it opens. Its place then doesn't move the page again. */
  link: Link;
  onPlace: (place: ReadingPlace) => void;
  /** Opens it in a browser or another app. */
  onOutside: () => void;
  /** What is on top of it on the whole page. Left out in the small window. */
  header?: ReactNode;
  /** Only a website has them. */
  tools?: Ref<SiteTools>;
  /** A website came to a PDF, or left it again. */
  onPdf?: (address: string | null) => void;
  /** Makes a note of something in a PDF. Left out where that can't be done. */
  onNote?: (made: MadeOfPdf) => void;
  /** Large arrows under it, for Focus Mode. `arrows` leaves out the smaller buttons between them. */
  keys?: 'all' | 'arrows';
};

type Props = { link: Link; startsOver?: boolean } & Pick<
  GuideViewProps,
  'header' | 'tools' | 'onPdf' | 'onNote' | 'keys'
>;

/** Give it the id and the address of the link as its `key`, or it goes on with the page it had. */
export function GuideView({ link: saved, startsOver, header, tools, onPdf, onNote, keys }: Props) {
  const keep = usePlaceKeeper(saved);
  const [start] = useState(() => (startsOver ? null : newestPlace(saved)));
  const link = { ...saved, place: start };
  const { open } = useOpenOutside();
  const props = { link, header, keys, onPlace: keep, onOutside: () => open(link) };
  const medium = mediumOf(link.url);
  if (medium === 'pdf') return <PdfView {...props} onNote={onNote} />;
  return (
    <ReadingFrame header={header}>
      {medium === 'video' ? <VideoView {...props} /> : <SiteView {...props} tools={tools} onPdf={onPdf} />}
    </ReadingFrame>
  );
}
