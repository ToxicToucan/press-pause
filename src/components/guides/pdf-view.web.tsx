/** A PDF in the browser's own reader, which doesn't say which page is open. */

import { useEffect, useState } from 'react';

import { findPdf } from '@/state/files/guide-files';

import { NoGuide } from './no-guide';
import type { GuideViewProps } from './guide-view';
import { ReadingFrame } from './reading-frame';

const gone = 'This PDF isn’t on this computer. Edit it and pick the file again.';

export const PdfView = ({ header, ...props }: GuideViewProps) => (
  <ReadingFrame header={header}>
    <Pdf {...props} />
  </ReadingFrame>
);

function Pdf({ link }: Pick<GuideViewProps, 'link'>) {
  const [file, setFile] = useState<string | null>();
  useEffect(() => {
    let isGone = false;
    findPdf(link.url).then(
      (found) => isGone || setFile(found),
      () => isGone || setFile(null),
    );
    return () => {
      isGone = true;
    };
  }, [link.url]);
  if (file === undefined) return null;
  if (file === null) return <NoGuide words={gone} />;
  const page = link.place?.in === 'pdf' ? link.place.page : 1;
  return (
    <iframe
      title="PDF"
      src={`${file}#page=${page}`}
      style={{ flex: 1, width: '100%', height: '100%', border: 0 }}
    />
  );
}
