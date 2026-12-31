/** Opens a guide outside of the app: in a browser over it, or in another app for a PDF. */

import { openBrowserAsync } from 'expo-web-browser';
import { useCallback, useState } from 'react';

import { addressOf, nameOfLink, type Link } from '@/domain/journal/link';
import { pdfIn } from '@/domain/journal/link-address';
import { sharePdf } from '@/state/files/guide-files';

/** Opens a guide outside the app: a website in the browser, and a PDF in the share sheet. */
export function useOpenOutside() {
  const [failed, setFailed] = useState(false);
  const open = useCallback((link: Link) => {
    setFailed(false);
    const opens = pdfIn(link.url) ? sharePdf(link.url, nameOfLink(link)) : openBrowserAsync(addressOf(link));
    opens.catch(() => setFailed(true));
  }, []);
  return { open, failed };
}
