/** The first page of a PDF as a picture, for its window and for the case of its game. */

import { useEffect, useState } from 'react';

import type { Link } from '@/domain/journal/link';
import { pdfIn } from '@/domain/journal/link-address';
import { coverOfPdf } from '@/state/files/guide-files';

/** The first page of a PDF, as soon as it is drawn. */
export function useGuideCover(link: Link | undefined): string | null {
  const url = link && pdfIn(link.url) ? link.url : null;
  const [cover, setCover] = useState<{ url: string; uri: string } | null>(null);
  useEffect(() => {
    if (!url) return;
    let isGone = false;
    coverOfPdf(url).then(
      (uri) => !isGone && uri && setCover({ url, uri }),
      () => undefined,
    );
    return () => {
      isGone = true;
    };
  }, [url]);
  return cover && cover.url === url ? cover.uri : null;
}
