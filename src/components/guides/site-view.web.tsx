/** A browser can't look into another website, so there the guide opens in a tab of its own. */

import { NoGuide } from './no-guide';
import type { GuideViewProps } from './guide-view';

export const canReadSites = false;
export const SiteView = ({ onOutside }: GuideViewProps) => (
  <NoGuide words="In a browser, this website opens in a tab of its own." onOutside={onOutside} />
);
