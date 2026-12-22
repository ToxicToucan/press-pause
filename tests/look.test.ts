import { coverArt, coverScenes, sceneFor } from '@/components/cover-art';
import { describeDay } from '@/domain/dates';
import { defaultLook, toLookId } from '@/theme';
import { layoutFor } from '@/theme/layout';

it('gives a game the same cover every time and uses every scene', () => {
  const ids = Array.from({ length: 60 }, (_, index) => `game-${index}`);
  expect(ids.map(sceneFor)).toEqual(ids.map(sceneFor));
  expect(new Set(ids.map(sceneFor)).size).toBe(coverScenes.length);
  for (const scene of coverScenes) expect(coverArt(scene).layers.length).toBeGreaterThan(1);
});

it('counts calendar days, not hours', () => {
  const now = new Date(2026, 11, 22, 0, 30);
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();
  expect(describeDay(at(22, 0), now)).toBe('Today');
  expect(describeDay(at(21, 23), now)).toBe('Yesterday');
  expect(describeDay(at(1, 12), now)).toBe('21 days ago');
});

describe('layout', () => {
  it.each([
    ['iPhone upright', 393, 852, { rail: false, twoPane: false, columns: 2 }],
    ['iPhone Duo folded', 466, 678, { rail: false, twoPane: false, columns: 2 }],
    ['iPhone Duo open, upright', 669, 951, { rail: false, twoPane: true, columns: 3 }],
    ['iPhone Duo open, sideways', 951, 669, { rail: true, twoPane: true, columns: 4 }],
    ['iPhone sideways', 852, 393, { rail: true, twoPane: true, columns: 3 }],
  ])('%s', (_, width, height, expected) => {
    expect(layoutFor({ width, height })).toMatchObject(expected);
  });

  it('leaves room for the status column on the side of an open Duo', () => {
    const plain = layoutFor({ width: 951, height: 669 });
    const inset = layoutFor({ width: 951, height: 669 }, { left: 0, right: 84 });
    expect(plain.contentWidth - inset.contentWidth).toBe(84);
  });
});

it('falls back to the default look when the saved one is gone', () => {
  expect(toLookId('desktop-dark')).toBe('desktop-dark');
  expect(toLookId('removed-look')).toBe(defaultLook);
  expect(toLookId(null)).toBe(defaultLook);
});
