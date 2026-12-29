/** Puts the picked choice first in a row. */

import { useState } from 'react';

/**
 * Options with what was already picked in front, so it never waits at the end of the row. The order is
 * set when the row first shows and stays that way, or a tap would move chips from under the finger.
 */
export function usePickedFirst(picked: readonly string[]) {
  const [first] = useState(picked);
  return <Option extends { id: string }>(options: readonly Option[]): Option[] => [
    ...options.filter(({ id }) => first.includes(id)),
    ...options.filter(({ id }) => !first.includes(id)),
  ];
}
