import type { Theme } from './theme';

/** Border colors for something that stands out (`raised`) or is set in (`sunken`). */
export function edges({ bevel }: Theme, kind: 'raised' | 'sunken', line: string) {
  if (!bevel) return { borderColor: line };
  const [topLeft, bottomRight] = kind === 'raised' ? [bevel.light, bevel.dark] : [bevel.dark, bevel.light];
  return {
    borderTopColor: topLeft,
    borderLeftColor: topLeft,
    borderBottomColor: bottomRight,
    borderRightColor: bottomRight,
  };
}
