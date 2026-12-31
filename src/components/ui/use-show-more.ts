/** Shows a long list a piece at a time. */

import { useState } from 'react';

const step = 100;

/** The start of a long list, and a button for more of it. Drawing thousands of rows at once would stop the phone. */
export function useShowMore(atFirst: number) {
  const [count, setCount] = useState(atFirst);
  return <T>(all: T[]) => {
    const left = all.length - count;
    return {
      shown: all.slice(0, count),
      /** Undefined when everything shows. */
      moreLabel: left <= 0 ? undefined : left > step ? `Show ${step} more` : `Show all ${all.length}`,
      showMore: () => setCount(left > step ? count + step : Infinity),
    };
  };
}
