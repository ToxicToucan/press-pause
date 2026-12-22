import { coverArt, coverScenes, sceneFor } from '@/components/cover-art';
import { describeDay } from '@/domain/dates';
import { resolveTheme, themes, toThemeChoice } from '@/theme';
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

it('follows the phone until a theme is picked', () => {
  expect(resolveTheme(toThemeChoice(null), false)).toBe(themes.beige);
  expect(resolveTheme(toThemeChoice(null), true)).toBe(themes.brown);
  expect(resolveTheme(toThemeChoice('brown'), false)).toBe(themes.brown);
  expect(toThemeChoice('removed-theme')).toBe('auto');
});

describe.each(Object.values(themes))('$name is readable', ({ colors, titleBar }) => {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((at) => {
      const value = parseInt(hex.slice(at, at + 2), 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => {
    const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
    return (light + 0.05) / (dark + 0.05);
  };

  it('main title on its bar', () => {
    const bar = titleBar === 'solid' ? colors.mainStripe : colors.surface;
    expect(contrast(colors.mainTitle, bar)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['text', 'surface'],
    ['textMuted', 'surface'],
    ['text', 'box'],
    ['textMuted', 'box'],
    ['onBackground', 'background'],
    ['onBackgroundMuted', 'background'],
    ['link', 'background'],
    ['onHeader', 'header'],
    ['onTabBar', 'tabBar'],
    ['onSurfaceRaised', 'surfaceRaised'],
    ['onAccent', 'accent'],
    ['danger', 'surface'],
    ['onUnresolved', 'unresolved'],
    ['onSelected', 'selected'],
  ] as const)('%s on %s', (front, back) => {
    // 4.5 is the WCAG AA minimum for normal text.
    expect(contrast(colors[front], colors[back])).toBeGreaterThanOrEqual(4.5);
  });
});
